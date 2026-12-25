#!/usr/bin/env python3
"""Batch-render both Claude Fable 5.2 and Claude Opus 5.5 (or custom project pairs) in one run.

Usage:
  python batch_render.py --out-root delivery_batch/ [--profile instagram_reel] [--draft] [--frames 0-90] [--export-extras]
"""
from __future__ import annotations

import argparse
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from tejax_common import SKILL_ROOT  # noqa: E402


JOBS = [
    {
        "name": "fable-5-2",
        "project": SKILL_ROOT / "examples" / "fable-5-2" / "project.json",
        "analysis": SKILL_ROOT / "examples" / "fable-5-2" / "analysis.json",
        "audio": SKILL_ROOT / "templates" / "remotion-starter" / "public" / "audio" / "fable_voiceover.mp3",
    },
    {
        "name": "opus-5-5",
        "project": SKILL_ROOT / "examples" / "ai-model-launch" / "project.json",
        "analysis": SKILL_ROOT / "examples" / "ai-model-launch" / "analysis.json",
        "audio": SKILL_ROOT / "templates" / "remotion-starter" / "public" / "audio" / "opus_voiceover.mp3",
    },
]


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--out-root", required=True)
    ap.add_argument("--profile", default="instagram_reel")
    ap.add_argument("--draft", action="store_true")
    ap.add_argument("--sfx", action="store_true")
    ap.add_argument("--frames")
    ap.add_argument("--concurrency", type=int, default=3)
    ap.add_argument("--only", choices=["fable-5-2", "opus-5-5", "all"], default="all")
    ap.add_argument("--export-extras", action="store_true")
    a = ap.parse_args()

    render_py = SKILL_ROOT / "scripts" / "render_video.py"
    export_py = SKILL_ROOT / "scripts" / "export_media.py"

    for job in JOBS:
        if a.only != "all" and job["name"] != a.only:
            continue
        out_dir = Path(a.out_root) / job["name"]
        cmd = [
            sys.executable,
            str(render_py),
            "--project",
            str(job["project"]),
            "--audio",
            str(job["audio"]),
            "--analysis",
            str(job["analysis"]),
            "--out-dir",
            str(out_dir),
            "--profile",
            a.profile,
            "--concurrency",
            str(a.concurrency),
        ]
        if a.draft:
            cmd.append("--draft")
        if a.sfx:
            cmd.append("--sfx")
        if a.frames:
            cmd.extend(["--frames", a.frames])
        print(f"\n>>> Rendering {job['name']} -> {out_dir}")
        res = subprocess.run(cmd)
        if res.returncode != 0:
            sys.exit(res.returncode)
        mp4 = out_dir / "final.mp4"
        if a.export_extras and mp4.exists() and not a.frames:
            subprocess.run(
                [sys.executable, str(export_py), str(mp4), "--project", str(job["project"]), "--out-dir", str(out_dir)],
                check=True,
            )


if __name__ == "__main__":
    main()
