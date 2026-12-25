#!/usr/bin/env python3
"""OPTIONAL sound-design layer: synthesises original, royalty-free SFX aligned to the project timeline.
The uploaded music is never touched - SFX are written to a separate WAV that the composition plays on a second
audio track at low level (project.meta.sfxVolume).

Events: whoosh into each transition end, impact on the landing beat, riser before big scenes, UI clicks on reveals,
logo hit on the outro. Loud events are skipped while narration is present (analysis.speech_segments).

Usage: python generate_sfx.py --project project.json --out sfx.wav [--analysis analysis.json] [--gain-db -10]
"""
from __future__ import annotations
import argparse, sys, wave
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from tejax_common import load_json, require, save_json

SR = 48000


def whoosh(dur, np, seed=1):
    n = int(dur * SR); t = np.arange(n) / SR; rng = np.random.default_rng(seed)
    x = rng.standard_normal(n); y = np.zeros(n); k = 0.04 + 0.6 * (t / dur) ** 2
    for i in range(1, n):
        y[i] = y[i - 1] + k[i] * (x[i] - y[i - 1])
    y = np.diff(y, prepend=0)
    y /= (np.abs(y).max() + 1e-9)
    return y * np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 1.5 * 0.8


def impact(np, heavy=1.0):
    n = int(1.1 * SR); t = np.arange(n) / SR
    body = np.sin(2 * np.pi * np.cumsum(60 * np.exp(-t * 6) + 34) / SR) * np.exp(-t * 4.2)
    rng = np.random.default_rng(5); nz = rng.standard_normal(n) * np.exp(-t * 18) * 0.35
    return (body + nz) * heavy


def riser(dur, np):
    n = int(dur * SR); t = np.arange(n) / SR
    s = np.sin(2 * np.pi * np.cumsum(180 + 1800 * (t / dur) ** 2) / SR)
    return s * (t / dur) ** 2 * 0.5


def click(np):
    n = int(0.05 * SR); t = np.arange(n) / SR
    return np.sin(2 * np.pi * 2600 * t) * np.exp(-t * 120) * 0.6


def add(buf, x, t0, np):
    i = int(max(0, t0) * SR)
    if i >= len(buf): return
    j = min(len(buf), i + len(x)); buf[i:j] += x[: j - i]


def build(project: dict, analysis: dict | None, gain_db: float):
    np = require("numpy")
    D = project["meta"]["durationSeconds"]; N = int(D * SR)
    L = np.zeros(N); R = np.zeros(N); events = []
    speech = (analysis or {}).get("speech_segments", [])
    def speaking(t): return any(s["start"] <= t <= s["end"] for s in speech)
    heavy_types = {
        "portal": 1.0, "chip-dive": 1.0, "particle-front": 0.9, "rgb-split": 0.8, "type-tunnel": 0.8,
        "torus-wrap": 0.85, "cylinder-wrap": 0.8, "box-fold-wrap": 0.8, "polar-vortex-wrap": 0.8,
        "temporal-slit-scan": 0.75, "ribbon-wrap": 0.85, "glyph-portal": 0.95, "wireframe-handoff": 0.75, "loop-seam": 1.0,
        "curtain-wrap": 0.8, "bento-morph": 0.85, "page-turn": 0.75, "zoom-blur-swap": 0.95, "mask-pillar-wrap": 0.75, "liquid-glass-wipe": 0.85,
    }
    sc = project["scenes"]
    for i, s in enumerate(sc[:-1]):
        tr = s["transitionOut"]; end = s["start"] + s["duration"]; start = end - tr["duration"]
        if speaking(end):
            events.append({"time": round(end, 3), "type": "skipped_under_speech"}); continue
        w = whoosh(tr["duration"] + 0.05, np, i + 1); add(L, w, start - 0.02, np); add(R, w[::-1].copy(), start - 0.02, np)
        events.append({"time": round(start, 3), "type": "whoosh", "dur": tr["duration"], "for": tr["type"]})
        im = impact(np, heavy_types.get(tr["type"], 0.55)); add(L, im, end, np); add(R, im, end, np)
        events.append({"time": round(end, 3), "type": "impact", "for": tr["type"]})
        if sc[i + 1]["type"] in ("core", "chip", "outro"):
            r = riser(1.2, np); add(L, r, end - 1.2, np); add(R, r, end - 1.2, np)
            events.append({"time": round(end - 1.2, 3), "type": "riser", "dur": 1.2})
    for s in sc:
        ra = s.get("revealAt")
        if ra is None: continue
        if s["type"] in ("terminal", "stats", "headline", "neural"):
            for k in range(3 if s["type"] in ("stats", "terminal") else 1):
                c = click(np); add(L, c, ra + 0.08 + k * 0.33, np); add(R, c, ra + 0.08 + k * 0.33, np)
                events.append({"time": round(ra + 0.08 + k * 0.33, 3), "type": "click"})
        if s["type"] == "outro":
            im = impact(np, 1.0); add(L, im, ra, np); add(R, im, ra, np); events.append({"time": round(ra, 3), "type": "logo_hit"})
    y = np.stack([L, R], axis=1)
    peak = np.abs(y).max() + 1e-9
    y = y / peak * (10 ** (gain_db / 20))
    return y, events


def write_wav(path, y, np):
    pcm = (np.clip(y, -1, 1) * 32767).astype("<i2")
    with wave.open(path, "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--project", required=True); ap.add_argument("--out", required=True); ap.add_argument("--analysis")
    ap.add_argument("--gain-db", type=float, default=-6.0, help="peak level of the SFX file (dBFS)")
    a = ap.parse_args()
    np = require("numpy")
    y, ev = build(load_json(a.project), load_json(a.analysis) if a.analysis else None, a.gain_db)
    write_wav(a.out, y, np)
    save_json(Path(a.out).with_suffix(".json"), {"licence": "procedurally synthesised, royalty-free", "events": ev})
    print(f"wrote {a.out}: {len(ev)} events, peak {a.gain_db} dBFS")


if __name__ == "__main__":
    main()
