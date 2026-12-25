#!/usr/bin/env python3
"""Validate a TEJAX project.json before rendering (timeline math, transitions, text fit, facts, assets).

Usage: python validate_project.py project.json [--analysis analysis.json] [--public-dir DIR] [--json report.json]
Exit code 1 when errors exist.
"""
from __future__ import annotations
import argparse, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from tejax_common import PRESETS_DIR, load_json, save_json

SCENE_TYPES = {"hook", "headline", "bento", "kinetic", "split", "chip", "neural", "tunnel", "core", "stats", "timeline", "terminal", "footage", "outro"}
THREE_D = {"chip", "neural", "tunnel", "core"}


def renderable_transitions() -> set[str]:
    from tejax_common import layer_transition_ids
    ids = set(layer_transition_ids())
    presets = load_json(PRESETS_DIR / "transitions.json").get("transitions", {})
    for k, v in presets.items():
        if v.get("status") == "alias" and v.get("alias_of") in ids:
            ids.add(k)
    return ids


def fit_px(text: str, max_w: float, max_size: float, k: float = 0.68) -> float:
    return min(max_size, max_w / (max(1, len(text)) * k))


def validate(project: dict, analysis: dict | None = None, public_dir: str | None = None) -> dict:
    E: list[str] = []; W: list[str] = []
    m = project.get("meta", {}); sc = project.get("scenes", [])
    for k in ("title", "fps", "width", "height", "durationSeconds", "safeArea", "brand", "creator"):
        if k not in m:
            E.append(f"meta.{k} missing")
    if E:
        return {"errors": E, "warnings": W, "ok": False}
    fps, D = m["fps"], m["durationSeconds"]
    frame = 1.0 / fps
    if fps not in (24, 25, 30, 50, 60):
        W.append(f"unusual fps {fps}")
    if m.get("theme") and m["theme"] not in ("dark", "light"):
        W.append(f"unknown theme '{m['theme']}' (expected 'dark' or 'light')")
    if (m["width"], m["height"]) != (1080, 1920):
        W.append(f"resolution {m['width']}x{m['height']} is not the Instagram Reel default 1080x1920")
    if not sc:
        return {"errors": ["no scenes"], "warnings": W, "ok": False}
    ids = [s["id"] for s in sc]
    if len(set(ids)) != len(ids):
        E.append("duplicate scene ids")
    rt = renderable_transitions()
    safe = m["safeArea"]; safe_w = m["width"] - safe["left"] - safe["right"]
    if abs(sc[0]["start"]) > 1e-6:
        E.append("first scene must start at 0")
    end_last = sc[-1]["start"] + sc[-1]["duration"]
    if abs(end_last - D) > frame * 1.01:
        E.append(f"last scene ends at {end_last:.3f}s but durationSeconds is {D}")
    for i, s in enumerate(sc):
        sid = s["id"]
        if s.get("type") not in SCENE_TYPES:
            E.append(f"{sid}: unknown scene type '{s.get('type')}'")
        if s["duration"] <= 0:
            E.append(f"{sid}: non-positive duration")
        if s["duration"] < 2.0 and s.get("type") != "hook":
            W.append(f"{sid}: very short scene ({s['duration']:.2f}s) - hard to read")
        if s["duration"] > 9.5:
            W.append(f"{sid}: long scene ({s['duration']:.1f}s) - consider splitting for pacing")
        tr = s.get("transitionOut")
        if i < len(sc) - 1:
            if not tr:
                E.append(f"{sid}: missing transitionOut (no hard cuts / fades by default)")
            else:
                if tr["type"] not in rt:
                    E.append(f"{sid}: transition '{tr['type']}' is not renderable (see presets/transitions.json status)")
                if not 0.2 <= tr["duration"] <= 1.6:
                    W.append(f"{sid}: transition duration {tr['duration']}s outside 0.2-1.6s")
                nxt = sc[i + 1]
                expect = s["start"] + s["duration"] - tr["duration"]
                if abs(nxt["start"] - expect) > frame * 1.01:
                    E.append(f"{sid}->{nxt['id']}: next.start {nxt['start']:.3f} != start+duration-overlap {expect:.3f}")
                if tr["duration"] >= min(s["duration"], nxt["duration"]):
                    E.append(f"{sid}: transition longer than a scene")
                if i > 0 and (sc[i - 1].get("transitionOut", {}).get("duration", 0) + tr["duration"]) > s["duration"] + 1e-6:
                    E.append(f"{sid}: incoming + outgoing transition durations exceed scene duration")
                if i > 0 and sc[i - 1].get("transitionOut", {}).get("type") == tr["type"]:
                    W.append(f"{sid}: same transition as previous boundary ({tr['type']}) - vary them")
        elif tr:
            W.append(f"{sid}: last scene has transitionOut (ignored)")
        ra = s.get("revealAt")
        if ra is not None and not (s["start"] - 1e-6 <= ra <= s["start"] + s["duration"]):
            E.append(f"{sid}: revealAt outside scene")
        # text fit (estimate; verified visually on extracted frames)
        for ln in (s.get("headline") or "").split("\n"):
            if ln and fit_px(ln, safe_w, 1000) < 60:
                W.append(f"{sid}: headline line '{ln}' fits at only {fit_px(ln, safe_w, 1000):.0f}px - shorten")
            if len(ln) > 18:
                W.append(f"{sid}: headline line '{ln}' > 18 chars")
        if s.get("kicker") and len(s["kicker"]) * (28 * 0.6 + 5) + 90 > safe_w:
            W.append(f"{sid}: kicker may exceed safe width ({len(s['kicker'])} chars)")
        for l in s.get("lines", []) or []:
            if s["type"] == "headline" and len(l) * (26 * 0.62 + 3) + 30 > safe_w:
                W.append(f"{sid}: readout line '{l}' may be clipped")
            if s["type"] == "chip" and len(l) > 24:
                W.append(f"{sid}: chip label '{l}' > 24 chars may clip near screen edge")
        for st in s.get("stats", []) or []:
            if not st.get("source"):
                E.append(f"{sid}: stat '{st.get('label')}' has no source (never invent numbers)")
    for f in project.get("facts", []):
        if not f.get("source"):
            E.append(f"fact without source: {f.get('claim')}")
        elif not f.get("verified"):
            W.append(f"unverified fact: {f.get('claim')}")
    if not project.get("facts"):
        W.append("no facts recorded - factual claims on screen must be listed with sources")
    if analysis:
        if analysis["duration"] + 0.05 < D:
            E.append(f"audio is {analysis['duration']}s, shorter than video {D}s")
        if analysis.get("bpm_confidence", 1) < 0.5:
            W.append("low BPM confidence - sync may drift; confirm BPM manually")
    if public_dir and m.get("audioFile") and not (Path(public_dir) / m["audioFile"]).exists():
        E.append(f"audio file public/{m['audioFile']} not found")
    if public_dir:
        for s in sc:
            msrc = (s.get("media") or {}).get("src")
            if msrc and not (Path(public_dir) / msrc).exists():
                E.append(f"{s['id']}: media file public/{msrc} not found")
    return {"errors": E, "warnings": W, "ok": not E, "scene_count": len(sc)}


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("project"); ap.add_argument("--analysis"); ap.add_argument("--public-dir"); ap.add_argument("--json")
    a = ap.parse_args()
    rep = validate(load_json(a.project), load_json(a.analysis) if a.analysis else None, a.public_dir)
    for e in rep["errors"]:
        print("ERROR  ", e)
    for w in rep["warnings"]:
        print("warning", w)
    print("VALID" if rep["ok"] else "INVALID", f"({len(rep['errors'])} errors, {len(rep['warnings'])} warnings)")
    if a.json:
        save_json(a.json, rep)
    sys.exit(0 if rep["ok"] else 1)


if __name__ == "__main__":
    main()
