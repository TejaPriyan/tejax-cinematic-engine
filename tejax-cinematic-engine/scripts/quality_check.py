#!/usr/bin/env python3
"""TEJAX quality gate. Scores the project against a checklist using measured evidence
(project timeline, audio analysis, rendered-video inspection). It is an internal checklist, NOT an objective
certification, and it never awards points it cannot support: missing evidence lowers the score.

Usage: python quality_check.py --project project.json --analysis analysis.json [--video-report report.json] [--json out.json] [--min 90]
Exit 1 if overall < --min.
"""
from __future__ import annotations
import argparse, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from tejax_common import load_json, save_json
from validate_project import validate, THREE_D


def nearest(t, arr):
    return min((abs(t - x) for x in arr), default=9.0)


def score(project, analysis, vrep=None, review=None):
    defects: list[str] = []
    cats: dict[str, float] = {}
    val = validate(project, analysis)
    sc = project["scenes"]; n = len(sc)
    fps = project["meta"]["fps"]
    beats = analysis.get("beats", []); strong = analysis.get("strong_beats", [])

    # technical rendering
    t = 100.0
    if vrep is None:
        t = 60.0; defects.append("no rendered-video inspection report - technical score capped at 60")
    else:
        for c in vrep["checks"]:
            if c["status"] == "fail": t -= 20; defects.append(f"video check failed: {c['name']} - {c['detail']}")
            elif c["status"] == "warn": t -= 5; defects.append(f"video warning: {c['name']} - {c['detail']}")
    if val["errors"]: t -= 15 * len(val["errors"])
    cats["technical_rendering"] = max(0, t)

    # audio synchronisation
    reveal_ok = [nearest(s["revealAt"], beats) <= 0.06 for s in sc if s.get("revealAt") is not None]
    land_ok = [nearest(s["start"] + s["duration"], strong or beats) <= 0.06 for s in sc[:-1]]
    r = sum(reveal_ok) / max(1, len(reveal_ok)); l = sum(land_ok) / max(1, len(land_ok))
    for s, ok in zip([s for s in sc if s.get("revealAt") is not None], reveal_ok):
        if not ok: defects.append(f"{s['id']}: reveal {s['revealAt']}s is not on a detected beat")
    for s, ok in zip(sc[:-1], land_ok):
        if not ok: defects.append(f"{s['id']}: transition does not land on a strong beat")
    a = 100 * (0.5 * r + 0.5 * l)
    if analysis.get("bpm_confidence", 1) < 0.6: a -= 10; defects.append("low BPM confidence reduces sync certainty")
    cats["audio_synchronization"] = max(0, a)

    # transition continuity
    c = 100.0
    c -= 20 * sum(1 for e in val["errors"] if "transition" in e or "->" in e or "overlap" in e)
    types = [s["transitionOut"]["type"] for s in sc[:-1] if s.get("transitionOut")]
    if types and len(set(types)) / len(types) < 0.8: c -= 15; defects.append("transitions are repetitive (<80% unique)")
    if len(types) < n - 1: c -= 25; defects.append("some boundaries have no transition")
    if vrep:
        un = [x for x in vrep["checks"] if x["name"] == "unplanned_hard_cuts" and x["status"] == "fail"]
        if un: c -= 20; defects.append("unplanned hard cuts detected in video")
    cats["transition_continuity"] = max(0, c)

    # typography
    ty = 100.0 - 6 * sum(1 for w in val["warnings"] if any(k in w for k in ("headline", "kicker", "readout", "label", "clipped")))
    cats["typography_quality"] = max(0, ty)

    # storytelling
    s_ = 100.0
    if sc[0]["type"] != "hook": s_ -= 20; defects.append("first scene is not a hook")
    if sc[-1]["type"] != "outro": s_ -= 20; defects.append("last scene is not the TEJAX outro")
    if len({s["type"] for s in sc}) < 6: s_ -= 10; defects.append("fewer than 6 distinct scene types")
    unver = [f for f in project.get("facts", []) if not f.get("verified")]
    if unver or not project.get("facts"): s_ -= 15; defects.append("unverified or missing facts")
    if any("stat" in e for e in val["errors"]): s_ -= 20
    cats["storytelling"] = max(0, s_)

    # visual quality (proxy: structure; the real judgement is by looking at the extracted frames)
    v = 100.0
    if not any(s["type"] in THREE_D for s in sc): v -= 15; defects.append("no 3D scene")
    if vrep:
        for x in vrep["checks"]:
            if x["name"] in ("frozen_video", "black_frames") and x["status"] != "pass": v -= 15
    cats["visual_quality"] = max(0, v)

    # motion consistency
    m = 100.0
    durs = [s["duration"] for s in sc]
    if max(durs) / max(0.1, min(durs)) > 4: m -= 5; defects.append("scene durations vary > 4x - check pacing")
    if vrep:
        for x in vrep["checks"]:
            if x["name"] in ("first_second_motion", "motion_continuity") and x["status"] != "pass": m -= 10; defects.append(f"{x['name']}: {x['detail']}")
    cats["motion_consistency"] = max(0, m)

    # brand consistency
    b = 100.0
    if project["meta"].get("brand") != "TEJAX": b -= 30; defects.append("brand is not TEJAX")
    if project["meta"]["safeArea"]["bottom"] < 300: b -= 10; defects.append("bottom safe area < 300px (Instagram UI)")
    cats["brand_consistency"] = b

    # Proxies cannot judge taste: without a visual review of the extracted frames, cap the perception-based categories at 90.
    if review is None:
        for k in ("visual_quality", "typography_quality", "brand_consistency"):
            cats[k] = min(cats[k], 90.0)
        defects.append("no visual review supplied (--visual-review): visual/typography/brand scores capped at 90 - inspect qa/frames and record issues")
    else:
        cmap = {"visual": "visual_quality", "typography": "typography_quality", "brand": "brand_consistency", "motion": "motion_consistency", "story": "storytelling", "audio": "audio_synchronization", "transition": "transition_continuity"}
        for it in review.get("issues", []):
            k = cmap.get(it.get("category", "visual"), "visual_quality")
            cats[k] = max(0, cats[k] - (8 if it.get("severity") == "major" else 3))
            defects.append(f"review[{it.get('severity', 'minor')}] {it.get('note')}")
    warn_pen = min(8, len(val["warnings"]))
    cats["overall_polish"] = max(0, sum(cats.values()) / len(cats) - warn_pen)
    overall = round(sum(cats.values()) / len(cats), 1)
    return {"overall": overall, "categories": {k: round(v, 1) for k, v in cats.items()}, "defects": defects, "validation": val}


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--project", required=True); ap.add_argument("--analysis", required=True)
    ap.add_argument("--video-report"); ap.add_argument("--visual-review"); ap.add_argument("--json"); ap.add_argument("--min", type=float, default=90.0)
    a = ap.parse_args()
    rep = score(load_json(a.project), load_json(a.analysis), load_json(a.video_report) if a.video_report else None, load_json(a.visual_review) if a.visual_review else None)
    print(f"OVERALL {rep['overall']}/100 (gate {a.min})")
    for k, v in rep["categories"].items(): print(f"  {k:24} {v}")
    for d in rep["defects"]: print("  defect:", d)
    for w in rep["validation"]["warnings"]: print("  warning:", w)
    if a.json: save_json(a.json, rep)
    sys.exit(0 if rep["overall"] >= a.min else 1)


if __name__ == "__main__":
    main()
