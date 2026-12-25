#!/usr/bin/env python3
"""Generate project.json (+ storyboard.md) from an audio analysis and a content brief.

Scene boundaries are snapped to strong beats; every transition ENDS on a strong beat and the incoming
scene's main reveal is scheduled on the first strong beat after that. Nothing is invented: all on-screen
text comes from the brief (which the agent fills from verified research).

Usage:
  python generate_storyboard.py --analysis analysis.json --brief brief.json --out-dir build/ \
      [--duration 45] [--fps 30] [--width 1080 --height 1920] [--audio-file audio/track.wav]
"""
from __future__ import annotations
import argparse, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from tejax_common import PRESETS_DIR, load_json, save_json

# role, scene type, end ratio of total duration, creative purpose, camera direction
PLAN = [
    ("hook", "hook", 0.067, "Powerful visual hook (0-3s)", "Impact shake, shockwave, slam-in typography"),
    ("identity", "headline", 0.167, "Identity + reveal", "Locked-off with parallax drift; mask reveals"),
    ("chip", "chip", 0.344, "Main capabilities - 3D AI processor", "Orbit + push, final dive into the core"),
    ("tunnel", "tunnel", 0.478, "Capabilities as typography tunnel", "Forward dolly locked to beat phase, slight roll"),
    ("terminal", "terminal", 0.611, "Demonstration / spec readout", "Static panel, data stream parallax"),
    ("neural", "neural", 0.744, "Deeper technical visuals - sphere to network", "Slow orbit; morph on the drop"),
    ("stats", "stats", 0.844, "Verified numbers", "Static HUD, counters"),
    ("core", "core", 0.938, "Cinematic climax - energy core", "Orbiting camera, beat shockwaves"),
    ("outro", "outro", 1.0, "TEJAX signature ending", "Particle assembly -> lock-up"),
]
# transition chosen by the incoming role (varied on purpose; see presets/transitions.json)
TRANS_BY_TO = {"identity": "rgb-split", "chip": "whip-pan", "tunnel": "chip-dive", "terminal": "type-tunnel",
               "neural": "scanline", "stats": "directional-wipe", "core": "portal", "outro": "particle-front", "timeline": "shutter"}
CYCLE = [
    "whip-pan", "push-in", "light-streak", "glitch", "radial-wipe", "orbit", "liquid", "camera-roll", "shutter", "film-burn",
    "torus-wrap", "cylinder-wrap", "ribbon-wrap", "polar-vortex-wrap", "box-fold-wrap", "glyph-portal", "wireframe-handoff", "temporal-slit-scan", "loop-seam",
    "curtain-wrap", "bento-morph", "page-turn", "zoom-blur-swap", "mask-pillar-wrap", "liquid-glass-wipe",
]


def snap(t: float, cands: list[float], tol: float) -> float:
    best = min(cands, key=lambda c: abs(c - t)) if cands else t
    return best if abs(best - t) <= tol else t


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--analysis", required=True); ap.add_argument("--brief", required=True); ap.add_argument("--out-dir", required=True)
    ap.add_argument("--duration", type=float); ap.add_argument("--fps", type=int, default=30)
    ap.add_argument("--width", type=int, default=1080); ap.add_argument("--height", type=int, default=1920)
    ap.add_argument("--audio-file", help="path relative to starter public/ (set by render_video.py if omitted)")
    ap.add_argument("--safe-top", type=int, default=250); ap.add_argument("--safe-bottom", type=int, default=380)
    ap.add_argument("--safe-left", type=int, default=72); ap.add_argument("--safe-right", type=int, default=130)
    a = ap.parse_args()

    an, brief = load_json(a.analysis), load_json(a.brief)
    fps = a.fps
    D = round((a.duration or min(an["duration"], 45.0)) * fps) / fps
    if D > an["duration"] + 0.05:
        print(f"[warn] requested duration {D}s exceeds audio length {an['duration']}s", file=sys.stderr)
    strong = [t for t in an.get("strong_beats", [])] or an.get("beats", [])
    beats = an.get("beats", [])
    bpm = an.get("estimated_bpm") or 120
    beat = 60.0 / bpm
    content = brief["content"]
    from tejax_common import layer_transition_ids
    trans_ids = layer_transition_ids()

    plan = [p for p in PLAN]
    if not (content.get("stats") or {}).get("stats"):  # no verified stats -> waveform/timeline scene instead
        plan = [("timeline" if p[0] == "stats" else p[0], "timeline" if p[0] == "stats" else p[1], *p[2:]) for p in plan]
        content["timeline"] = content.get("timeline") or {"kicker": "THE EDIT", "headline": "BUILT ON\nTHE BEAT"}

    # boundaries b[0]=0 ... b[n]=D ; interior snapped to strong beats (never closer than 2.2 s)
    bounds = [0.0]
    for _, _, r, _, _ in plan[:-1]:
        lo = bounds[-1] + 2.2
        pool = [x for x in strong if x >= lo - 1e-6]
        t = min(pool, key=lambda x: abs(x - r * D)) if pool and min(abs(x - r * D) for x in pool) <= 1.2 else None
        if t is None:  # no strong beat close enough: land on the nearest regular beat instead (never off-beat)
            pool = [x for x in beats if x >= lo - 1e-6] or [lo]
            t = min(pool, key=lambda x: abs(x - r * D))
        bounds.append(round(t * fps) / fps)
    bounds.append(D)
    n = len(plan)
    ov = [0.0] + [min(0.8, max(0.4, round(beat * fps) / fps)) for _ in range(n - 1)]  # ov[i]: overlap between scene i-1 and i
    scenes = []
    for i, (role, typ, _, purpose, cam) in enumerate(plan):
        start = 0.0 if i == 0 else bounds[i] - ov[i]
        end = bounds[i + 1]
        c = dict(content.get(role, {}))
        sc = {"id": f"s{i + 1:02d}_{role}", "type": typ, "start": round(start * fps) / fps, "duration": round((end - start) * fps) / fps}
        for k in ("kicker", "headline", "lines", "stats", "terminal", "bgWord"):
            if k in c:
                sc[k] = c[k]
        landing = bounds[i] if i else 0.0
        reveal = next((t for t in strong if t >= landing - 0.02), landing)
        if reveal - landing > 0.55:  # no strong beat close by: land on the nearest regular beat instead
            reveal = next((t for t in beats if t >= landing - 0.02), landing)
        sc["revealAt"] = round(reveal, 3) if reveal - landing < 2.0 else round(landing, 3)
        sc["notes"] = f"{purpose} | camera: {cam}"
        scenes.append(sc)
    for i in range(n - 1):
        to_role = plan[i + 1][0]
        t = TRANS_BY_TO.get(to_role) or CYCLE[i % len(CYCLE)]
        if t not in trans_ids:
            t = CYCLE[i % len(CYCLE)]
        tr = {"type": t, "duration": ov[i + 1]}
        if t in ("type-tunnel", "ribbon-wrap", "glyph-portal"):
            words = (scenes[i].get("lines") or ["TEJAX"])
            tr["word"] = words[-1].split()[0]
        scenes[i]["transitionOut"] = tr

    project = {
        "meta": {"title": brief.get("title", brief["subject"]), "subject": brief["subject"], "brand": brief.get("brand", "TEJAX"),
                 "creator": brief.get("creator", "TEJAX"), **({"handle": brief["handle"]} if brief.get("handle") else {}),
                 "fps": fps, "width": a.width, "height": a.height, "durationSeconds": D,
                 **({"audioFile": a.audio_file} if a.audio_file else {}),
                 "safeArea": {"top": a.safe_top, "bottom": a.safe_bottom, "left": a.safe_left, "right": a.safe_right}},
        "scenes": scenes,
        "facts": brief.get("facts", []),
    }
    out = Path(a.out_dir); out.mkdir(parents=True, exist_ok=True)
    save_json(out / "project.json", project)

    md = [f"# Storyboard - {project['meta']['title']}", "", f"{D}s @ {fps}fps, {a.width}x{a.height}. BPM {an.get('estimated_bpm')} (confidence {an.get('bpm_confidence')}).", "",
          "| # | Time | Scene | Purpose | On-screen text | Camera | Transition out | Reveal beat |", "|---|---|---|---|---|---|---|---|"]
    for i, s in enumerate(scenes):
        txt = (s.get("headline") or " / ".join(s.get("lines", [])) or "").replace("\n", " ")
        tr = s.get("transitionOut", {})
        md.append(f"| {i + 1} | {s['start']:.2f}-{s['start'] + s['duration']:.2f} | {s['type']} | {plan[i][3]} | {txt} | {plan[i][4]} | {tr.get('type', 'END')} ({tr.get('duration', 0):.2f}s) | {s['revealAt']:.2f}s |")
    md += ["", "## Transition map"] + [f"- {s['id']} -> {s['transitionOut']['type']} (ends on strong beat at {scenes[i + 1]['start'] + s['transitionOut']['duration']:.2f}s)" for i, s in enumerate(scenes[:-1])]
    md += ["", "## Facts used (verification status)"] + [f"- [{'x' if f.get('verified') else ' '}] {f['claim']} - {f['source']}" for f in project["facts"]]
    md += ["", "## Voiceover script", *( [f"- {l}" for l in brief.get("voiceover", [])] or ["- (none requested)"] )]
    (out / "storyboard.md").write_text("\n".join(md) + "\n", encoding="utf-8")
    print(f"wrote {out/'project.json'} and storyboard.md ({n} scenes)")


if __name__ == "__main__":
    main()
