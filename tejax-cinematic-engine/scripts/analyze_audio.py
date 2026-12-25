#!/usr/bin/env python3
"""TEJAX audio intelligence: one command -> machine-readable analysis.json (+ human report).

Usage:
  python analyze_audio.py AUDIO --out analysis.json [--bpm N] [--offset S] [--no-speech] [--speech-json speech.json]

Everything in the output is measured from the actual file. Nothing is fabricated; uncertain values
carry confidence fields and warnings. The source audio is never modified.
"""
from __future__ import annotations
import argparse, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from tejax_common import find_binary, load_audio, load_json, rnd, run, save_json
from detect_beats import detect_beats
from analyze_energy import analyze_energy
from transcribe_audio import transcribe


def probe(path: str) -> dict:
    fp = find_binary("ffprobe")
    if not fp:
        return {}
    import json
    r = run([fp, "-v", "error", "-print_format", "json", "-show_format", "-show_streams", path], check=False)
    try:
        d = json.loads(r.stdout)
        a = next((s for s in d.get("streams", []) if s.get("codec_type") == "audio"), {})
        return {"codec": a.get("codec_name"), "sample_rate": a.get("sample_rate"), "channels": a.get("channels"), "container_duration": d.get("format", {}).get("duration")}
    except Exception:
        return {}


def recommend(a: dict, min_gap: float = 0.4) -> list[dict]:
    """Visual event suggestions. Deliberately sparse: not every beat gets an animation."""
    ev: list[dict] = []
    sp = a.get("speech_segments") or []
    def speaking(t): return any(s["start"] <= t <= s["end"] for s in sp)
    for t in a.get("strong_beats", []):
        ev.append({"time": t, "type": "text_reveal", "strength": 0.8, "reason": "downbeat / strong accent"})
    for b in a.get("bass_impacts", []):
        if b["strength"] >= 0.55:
            ev.append({"time": b["time"], "type": "camera_impact", "strength": b["strength"], "reason": "bass impact"})
    vals, hop = a["energy_curve"]["values"], a["energy_curve"]["hop_seconds"]
    step = int(round(1 / hop))
    for i in range(step, len(vals) - step):
        if vals[i + step // 2] - vals[i - step // 2] > 0.35 and (not ev or True):
            ev.append({"time": rnd(i * hop), "type": "transformation", "strength": rnd(min(1, vals[i + step // 2] - vals[i - step // 2])), "reason": "energy jump (drop/section change)"})
    for r in a.get("risers", []):
        ev.append({"time": r["start"], "type": "anticipation_build", "end": r["end"], "strength": 0.7, "reason": "riser: rising centroid + energy"})
    for s in a.get("silence_regions", []):
        ev.append({"time": s["start"], "type": "hold_or_cut_to_black", "end": s["end"], "strength": 0.6, "reason": "silence/pause"})
    for h in a.get("high_frequency_accents", []):
        if h["strength"] >= 0.7:
            ev.append({"time": h["time"], "type": "micro_accent", "strength": h["strength"], "reason": "high-frequency accent (use for small UI/glint only)"})
    pri = {"transformation": 0, "anticipation_build": 1, "camera_impact": 2, "text_reveal": 3, "hold_or_cut_to_black": 4, "micro_accent": 5}
    ev.sort(key=lambda e: (pri.get(e["type"], 9), -e["strength"]))
    kept: list[dict] = []
    for e in ev:
        if e["type"] == "micro_accent" and sum(1 for k in kept if k["type"] == "micro_accent") >= 12:
            continue
        if any(abs(k["time"] - e["time"]) < min_gap and k["type"] != "anticipation_build" and e["type"] != "anticipation_build" for k in kept):
            continue
        if speaking(e["time"]) and e["type"] in ("camera_impact", "micro_accent", "transformation"):
            e = {**e, "note": "overlaps narration - keep subtle / avoid loud SFX"}
        kept.append(e)
    kept.sort(key=lambda e: e["time"])
    return kept


def analyze(path: str, bpm: float | None = None, offset: float | None = None, speech: bool = True, speech_json: str | None = None) -> dict:
    y, sr = load_audio(path)
    duration = len(y) / sr
    meta = probe(path)
    b = detect_beats(y, sr, bpm, offset)
    e = analyze_energy(y, sr, b["beats"])
    out: dict = {
        "schema": "tejax.audio-analysis/1",
        "source": {"file": Path(path).name, **meta},
        "duration": rnd(duration),
        "estimated_bpm": b["estimated_bpm"], "bpm_confidence": b["bpm_confidence"], "bpm_candidates": b["bpm_candidates"],
        "bpm_manual_override": b["bpm_manual_override"], "beat_grid_fitted": b["beat_grid_fitted"], "time_signature_assumed": b["time_signature_assumed"],
        "beats": b["beats"], "beat_strength": b["beat_strength"], "downbeats": b["downbeats"], "strong_beats": b["strong_beats"],
        **e,
    }
    warnings = list(b["warnings"])
    if speech_json:
        sj = load_json(speech_json)
        out["speech_segments"] = sj.get("speech_segments", [])
        out["speech"] = {"engine": "external-file", "keywords": sj.get("keywords", [])}
    elif speech:
        try:
            t = transcribe(path, y=y, sr=sr)
            out["speech_segments"] = t["speech_segments"]
            out["speech"] = {k: t[k] for k in t if k not in ("speech_segments", "words")}
            out["speech"]["word_count"] = len(t.get("words", []))
            if t.get("words"):
                out["speech"]["words"] = t["words"]
            if not t["transcript_available"]:
                warnings.append("No ASR engine available: speech_segments empty. Heuristic candidates in speech.speech_candidates are unreliable.")
        except Exception as ex:  # never let optional speech analysis break the pipeline
            out["speech_segments"] = []
            warnings.append(f"speech analysis failed: {ex}")
    else:
        out["speech_segments"] = []
    if e["spectral"]["peak_dbfs"] > -0.5:
        warnings.append("Source audio peaks near 0 dBFS - watch for clipping when mixing SFX.")
    out["warnings"] = warnings
    out["recommended_visual_events"] = recommend(out)
    return out


def report(a: dict) -> str:
    L = [f"# Audio analysis - {a['source']['file']}", "",
         f"- Duration: **{a['duration']} s**", f"- BPM estimate: **{a['estimated_bpm']}** (confidence {a['bpm_confidence']}, candidates {a['bpm_candidates']})",
         f"- Beats: {len(a['beats'])}, strong beats: {len(a['strong_beats'])}, bass impacts: {len(a['bass_impacts'])}",
         f"- Peak: {a['spectral']['peak_dbfs']} dBFS, mean RMS: {a['spectral']['mean_rms_dbfs']} dBFS", "", "## Sections (heuristic labels)"]
    for s in a["sections"]:
        L.append(f"- {s['start']:.1f}-{s['end']:.1f}s  {s['label']}  (energy {s['energy']}, trend {s['trend']})")
    L += ["", "## Risers"] + [f"- {r['start']}-{r['end']} s" for r in a["risers"]] + ["", "## Silence"] + [f"- {r['start']}-{r['end']} s" for r in a["silence_regions"]]
    L += ["", f"## Speech: {len(a['speech_segments'])} confirmed segments"]
    L += ["", "## Warnings"] + [f"- {w}" for w in a["warnings"]] if a["warnings"] else []
    L += ["", f"## Recommended visual events ({len(a['recommended_visual_events'])})"]
    L += [f"- {e['time']:.2f}s  {e['type']} ({e['strength']}) - {e['reason']}" for e in a["recommended_visual_events"][:60]]
    return "\n".join(L) + "\n"


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("audio"); ap.add_argument("--out", default="analysis.json")
    ap.add_argument("--bpm", type=float); ap.add_argument("--offset", type=float)
    ap.add_argument("--no-speech", action="store_true"); ap.add_argument("--speech-json")
    a = ap.parse_args()
    res = analyze(a.audio, a.bpm, a.offset, not a.no_speech, a.speech_json)
    save_json(a.out, res)
    rp = Path(a.out).with_suffix(".md")
    rp.write_text(report(res), encoding="utf-8")
    print(f"wrote {a.out} and {rp.name}: {res['duration']}s, bpm {res['estimated_bpm']} (conf {res['bpm_confidence']}), "
          f"{len(res['beats'])} beats, {len(res['strong_beats'])} strong, {len(res['sections'])} sections, {len(res['recommended_visual_events'])} events")
    for w in res["warnings"]:
        print("  warning:", w)


if __name__ == "__main__":
    main()
