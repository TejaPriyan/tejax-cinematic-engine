#!/usr/bin/env python3
"""Export cover thumbnail PNG and 5-second looping preview GIF from a rendered TEJAX MP4.

Usage:
  python export_media.py VIDEO --out-dir delivery/ [--gif-start 3.5] [--gif-dur 5.0] [--cover-time 1.2]
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from tejax_common import find_binary, load_json, run  # noqa: E402


def pick_cover_time(project: dict | None, fallback: float = 1.2) -> float:
    if not project:
        return fallback
    scenes = project.get("scenes") or []
    # Prefer the hook reveal hold or second scene peak
    for s in scenes:
        if s.get("type") == "hook":
            return round(float(s["start"]) + float(s["duration"]) * 0.45, 3)
    return fallback


def export_extras(
    video: str,
    out_dir: str,
    project: dict | None = None,
    cover_time: float | None = None,
    gif_start: float = 3.5,
    gif_dur: float = 5.0,
) -> dict:
    ff = find_binary("ffmpeg")
    if not ff:
        raise RuntimeError("ffmpeg not found on PATH")
    od = Path(out_dir)
    od.mkdir(parents=True, exist_ok=True)
    ct = cover_time if cover_time is not None else pick_cover_time(project)
    cover_path = od / "cover.png"
    gif_path = od / "preview.gif"

    run([ff, "-y", "-loglevel", "error", "-ss", f"{ct:.3f}", "-i", video, "-frames:v", "1", str(cover_path)])
    run(
        [
            ff,
            "-y",
            "-loglevel",
            "error",
            "-ss",
            f"{gif_start:.3f}",
            "-t",
            f"{gif_dur:.3f}",
            "-i",
            video,
            "-vf",
            "fps=15,scale=360:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=128[p];[s1][p]paletteuse=dither=bayer",
            "-loop",
            "0",
            str(gif_path),
        ]
    )
    return {"cover": str(cover_path), "cover_time": ct, "gif": str(gif_path), "gif_start": gif_start, "gif_dur": gif_dur}


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("video")
    ap.add_argument("--out-dir", required=True)
    ap.add_argument("--project")
    ap.add_argument("--cover-time", type=float)
    ap.add_argument("--gif-start", type=float, default=3.5)
    ap.add_argument("--gif-dur", type=float, default=5.0)
    a = ap.parse_args()
    proj = load_json(a.project) if a.project else None
    res = export_extras(a.video, a.out_dir, proj, a.cover_time, a.gif_start, a.gif_dur)
    print(f"exported cover ({res['cover']}) and looping preview ({res['gif']})")


if __name__ == "__main__":
    main()
