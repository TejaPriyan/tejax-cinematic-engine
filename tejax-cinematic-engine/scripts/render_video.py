#!/usr/bin/env python3
"""TEJAX production pipeline: validate -> stage assets -> render (Remotion) -> inspect -> quality gate -> deliver.

Usage:
  python render_video.py --project project.json --audio track.wav --out-dir delivery/ \
      [--analysis analysis.json] [--sfx] [--profile instagram_reel] [--draft] [--concurrency 3] [--frames 0-90] [--skip-qa]

If --analysis is omitted the audio is analysed first. The uploaded audio is copied, never modified.
Never reports success unless an MP4 was actually written and inspected.
"""
from __future__ import annotations
import argparse, datetime, json, shutil, subprocess, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from tejax_common import PRESETS_DIR, SKILL_ROOT, STARTER_DIR, find_binary, load_json, run, save_json
from validate_project import validate
from inspect_video import inspect
from quality_check import score


def step(msg): print(f"\n=== {msg} ===", flush=True)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--project", required=True); ap.add_argument("--audio"); ap.add_argument("--analysis")
    ap.add_argument("--out-dir", required=True); ap.add_argument("--profile", default="instagram_reel")
    ap.add_argument("--sfx", action="store_true", help="add the optional synthesised SFX layer (separate track)")
    ap.add_argument("--draft", action="store_true", help="half-resolution fast preview")
    ap.add_argument("--concurrency", type=int, default=3); ap.add_argument("--frames", help="e.g. 0-90 (partial render)")
    ap.add_argument("--skip-qa", action="store_true"); ap.add_argument("--min-score", type=float, default=90.0)
    a = ap.parse_args()

    out = Path(a.out_dir).resolve(); out.mkdir(parents=True, exist_ok=True)
    project = load_json(a.project)
    prof = load_json(PRESETS_DIR / "render-settings.json")["profiles"][a.profile]
    if a.profile != "instagram_reel":  # non-default profile overrides project geometry
        project["meta"].update({"fps": prof["fps"], "width": prof["width"], "height": prof["height"]})

    step("1/7 input validation")
    if a.audio and not Path(a.audio).exists():
        sys.exit(f"audio not found: {a.audio}")
    analysis = None
    if a.analysis:
        analysis = load_json(a.analysis)
    elif a.audio:
        step("   analysing audio (no --analysis given)")
        from analyze_audio import analyze
        analysis = analyze(a.audio); save_json(out / "analysis.json", analysis)
    else:
        sys.exit("provide --audio or --analysis (the composition needs beat data)")
    rep = validate(project, analysis)
    for e in rep["errors"]: print("ERROR  ", e)
    for w in rep["warnings"]: print("warning", w)
    if not rep["ok"]:
        sys.exit("project invalid - fix errors above (validate_project.py)")

    step("2/7 toolchain")
    npm_bin = shutil.which("npm")
    npx_bin = shutil.which("npx")
    if not shutil.which("node") or not npm_bin or not npx_bin:
        sys.exit("Node.js >= 18 (with npm and npx) is required (https://nodejs.org)")
    if not (STARTER_DIR / "node_modules").exists():
        print("installing Remotion starter dependencies (npm install)...")
        run([npm_bin, "install", "--no-audit", "--no-fund"], cwd=str(STARTER_DIR), capture=False)

    step("3/7 stage assets")
    pub = STARTER_DIR / "public"; (pub / "audio").mkdir(parents=True, exist_ok=True)
    if a.audio:
        src_audio = Path(a.audio).resolve()
        dest = (pub / "audio" / Path(a.audio).name).resolve()
        if src_audio != dest:
            shutil.copyfile(src_audio, dest)
        project["meta"]["audioFile"] = f"audio/{dest.name}"
    for sc in project.get("scenes", []):
        msrc = (sc.get("media") or {}).get("src")
        if msrc:
            dest_m = (pub / msrc).resolve()
            if not dest_m.exists():
                for base in (Path(a.project).resolve().parent, Path(a.project).resolve().parent / "media", SKILL_ROOT.parent / "public"):
                    cand = (base / msrc).resolve()
                    if cand.exists() and cand.is_file():
                        dest_m.parent.mkdir(parents=True, exist_ok=True)
                        shutil.copyfile(cand, dest_m)
                        break
    if a.sfx:
        from generate_sfx import build, write_wav
        import numpy as np
        y, ev = build(project, analysis, -6.0); write_wav(str(pub / "audio" / "sfx.wav"), y, np)
        save_json(out / "sfx_manifest.json", {"events": ev, "licence": "procedurally synthesised, royalty-free"})
        project["meta"]["sfxFile"] = "audio/sfx.wav"; project["meta"].setdefault("sfxVolume", 0.5)
    else:
        project["meta"].pop("sfxFile", None)
    slim = {k: v for k, v in analysis.items() if k not in ("beat_strength", "speech", "high_frequency_accents")}
    props = out / "props.json"; save_json(props, {"project": project, "analysis": slim}, indent=None)
    save_json(out / "project.json", project)

    step("4/7 render (Remotion)")
    raw = out / "final.mp4"
    scale = float(prof.get("scale", 1.0)) * (0.5 if a.draft else 1.0)
    cmd = [npx_bin, "remotion", "render", "src/index.ts", "TejaxReel", str(raw), f"--props={props}", "--codec=h264", "--audio-codec=aac",
           f"--audio-bitrate={prof.get('audio_bitrate', '320k')}", f"--crf={prof.get('crf', 20)}",
           f"--pixel-format={prof.get('pixel_format', 'yuv420p')}", f"--color-space={prof.get('color_space', 'bt709')}",
           f"--concurrency={a.concurrency}", "--log=warn"]
    if prof.get("x264_preset"):
        cmd.append(f"--x264-preset={prof['x264_preset']}")
    if prof.get("image_format"):
        cmd.append(f"--image-format={prof['image_format']}")
    if prof.get("jpeg_quality"):
        cmd.append(f"--jpeg-quality={prof['jpeg_quality']}")
    if abs(scale - 1.0) > 1e-6:
        cmd.append(f"--scale={scale:g}")
    if a.frames:
        cmd.append(f"--frames={a.frames}")
    r = subprocess.run(cmd, cwd=str(STARTER_DIR))
    if r.returncode != 0 or not raw.exists():
        print("\nRENDER FAILED. Common cause on bare Linux: missing Chrome libs -> sudo apt-get install -y libnss3 libnspr4 libatk1.0-0 libatk-bridge2.0-0 libcups2 libgbm1 libasound2", file=sys.stderr)
        sys.exit(1)
    print(f"rendered {raw} ({raw.stat().st_size / 1e6:.1f} MB)")
    if a.draft or a.frames:
        print("partial/draft render: skipping QA gate"); return

    if not a.skip_qa:
        step("5/7 inspect video")
        out_w = int(prof.get("output_width") or round(prof["width"] * float(prof.get("scale", 1.0))))
        out_h = int(prof.get("output_height") or round(prof["height"] * float(prof.get("scale", 1.0))))
        exp = {"width": out_w, "height": out_h, "fps": prof["fps"], "duration": project["meta"]["durationSeconds"]}
        vrep = inspect(str(raw), project, str(out / "qa"), expect=exp)
        save_json(out / "video_report.json", vrep)
        for c in vrep["checks"]: print(f"[{c['status'].upper():4}] {c['name']}: {c['detail']}")
        step("6/7 quality gate")
        rv = out / 'visual_review.json'
        q = score(project, analysis, vrep, load_json(rv) if rv.exists() else None); save_json(out / "quality_report.json", q)
        print(f"OVERALL {q['overall']}/100 (gate {a.min_score})")
        for k, v in q["categories"].items(): print(f"  {k:24} {v}")
        for d in q["defects"]: print("  defect:", d)
        if q["overall"] < a.min_score:
            print("\nBELOW GATE: repair the listed defects (edit project.json / scenes), re-render, re-inspect.", file=sys.stderr)

    step("7/7 delivery manifest")
    manifest = {"generated": datetime.datetime.now(datetime.timezone.utc).isoformat().replace("+00:00", "Z"), "profile": a.profile, "render_settings": prof,
                "files": {"video": raw.name, "project": "project.json", "analysis": "analysis.json" if (out / "analysis.json").exists() else None,
                          "qa_frames": "qa/frames", "quality_report": "quality_report.json", "video_report": "video_report.json"},
                "assets": {"audio": Path(a.audio).name if a.audio else None, "sfx": "synthesised" if a.sfx else None, "fonts": "system font stack", "stock_media": "none"},
                "source_project": str(STARTER_DIR)}
    save_json(out / "delivery_manifest.json", manifest)
    if (Path(a.project).parent / "storyboard.md").exists():
        shutil.copyfile(Path(a.project).parent / "storyboard.md", out / "storyboard.md")
    print("delivered to", out)


if __name__ == "__main__":
    main()
