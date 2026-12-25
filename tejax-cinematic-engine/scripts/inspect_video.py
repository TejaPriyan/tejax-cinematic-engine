#!/usr/bin/env python3
"""Inspect a rendered video: format, duration, frame count, black/frozen frames, audio levels,
hard-cut spikes (vs. planned transitions), final frame, and extract representative frames + contact sheets.

Usage: python inspect_video.py VIDEO [--project project.json] [--out-dir qa/] [--json report.json]
        [--width 1080 --height 1920 --fps 30 --duration 45]
"""
from __future__ import annotations
import argparse, json, re, statistics, sys, tempfile
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from tejax_common import find_binary, load_json, run, save_json


def probe(video: str) -> dict:
    fp = find_binary("ffprobe")
    if not fp:
        raise RuntimeError("ffprobe not found (install ffmpeg or run npm install in templates/remotion-starter)")
    return json.loads(run([fp, "-v", "error", "-print_format", "json", "-show_format", "-show_streams", video]).stdout)


def frac(s: str) -> float:
    a, _, b = s.partition("/")
    return float(a) / float(b or 1)


def inspect(video: str, project: dict | None = None, out_dir: str | None = None, expect: dict | None = None) -> dict:
    ff = find_binary("ffmpeg")
    checks: list[dict] = []
    metrics: dict = {}
    def add(name, status, detail): checks.append({"name": name, "status": status, "detail": detail})
    if not Path(video).exists() or Path(video).stat().st_size < 1000:
        add("file", "fail", "video missing or empty")
        return {"checks": checks, "metrics": metrics}
    d = probe(video)
    v = next((s for s in d["streams"] if s["codec_type"] == "video"), None)
    a = next((s for s in d["streams"] if s["codec_type"] == "audio"), None)
    exp = dict(expect or {})
    if project:
        m = project["meta"]
        exp.setdefault("width", m["width"]); exp.setdefault("height", m["height"]); exp.setdefault("fps", m["fps"]); exp.setdefault("duration", m["durationSeconds"])
    if not v:
        add("video_stream", "fail", "no video stream"); return {"checks": checks, "metrics": metrics}
    fps = frac(v["r_frame_rate"]); w, h = v["width"], v["height"]
    dur = float(d["format"]["duration"])
    metrics.update({"width": w, "height": h, "fps": fps, "duration": dur, "video_codec": v["codec_name"], "pix_fmt": v.get("pix_fmt"), "file_mb": round(Path(video).stat().st_size / 1e6, 2), "bitrate_kbps": round(int(d["format"]["bit_rate"]) / 1000) if d["format"].get("bit_rate") else None})
    add("resolution", "pass" if (w, h) == (exp.get("width", w), exp.get("height", h)) else "fail", f"{w}x{h}")
    add("frame_rate", "pass" if abs(fps - exp.get("fps", fps)) < 0.01 else "fail", f"{fps:.3f} fps")
    if "duration" in exp:
        add("duration", "pass" if abs(dur - exp["duration"]) <= 0.1 else "fail", f"{dur:.3f}s (expected {exp['duration']}s)")
    add("video_codec", "pass" if v["codec_name"] == "h264" else "warn", f"{v['codec_name']} {v.get('profile', '')}")
    add("pixel_format", "pass" if v.get("pix_fmt") == "yuv420p" else "warn", str(v.get("pix_fmt")))
    cs = v.get("color_space")
    add("color_space", "pass" if cs in ("bt709", None, "unknown") else "warn", f"{cs} (Rec.709 expected)")
    # frame count
    r = run([find_binary("ffprobe"), "-v", "error", "-count_frames", "-select_streams", "v:0", "-show_entries", "stream=nb_read_frames", "-of", "csv=p=0", video], check=False)
    try:
        nb = int(r.stdout.strip().split("\n")[0]); metrics["frames"] = nb
        want = round(exp["duration"] * exp["fps"]) if "duration" in exp and "fps" in exp else None
        if want:
            add("frame_count", "pass" if abs(nb - want) <= 1 else "fail", f"{nb} frames (expected {want}) - missing/dup frames if different")
    except Exception:
        add("frame_count", "warn", "could not count frames")
    # audio
    if not a:
        add("audio_stream", "fail", "no audio stream")
    else:
        sr = int(a.get("sample_rate", 0))
        add("audio_codec", "pass" if a["codec_name"] == "aac" else "warn", a["codec_name"])
        add("audio_sample_rate", "pass" if sr == 48000 else "warn", f"{sr} Hz")
        ad = float(a.get("duration", dur))
        add("av_sync_duration", "pass" if abs(ad - dur) < 0.1 else "warn", f"audio {ad:.2f}s vs video {dur:.2f}s")
        vd = run([ff, "-hide_banner", "-nostats", "-i", video, "-vn", "-af", "volumedetect", "-f", "null", "-"], check=False).stderr
        mx = re.search(r"max_volume: (-?[\d.]+) dB", vd); mean = re.search(r"mean_volume: (-?[\d.]+) dB", vd)
        if mx:
            metrics["audio_max_db"] = float(mx.group(1)); metrics["audio_mean_db"] = float(mean.group(1)) if mean else None
            add("audio_clipping", "fail" if float(mx.group(1)) >= -0.1 else "pass", f"peak {mx.group(1)} dBFS")
            add("audio_level", "pass" if (metrics["audio_mean_db"] or -99) > -30 else "warn", f"mean {metrics['audio_mean_db']} dBFS")
    # black / freeze
    bd = run([ff, "-hide_banner", "-nostats", "-i", video, "-an", "-vf", "blackdetect=d=0.1:pix_th=0.06", "-f", "null", "-"], check=False).stderr
    blacks = [(float(x), float(y)) for x, y in re.findall(r"black_start:([\d.]+) black_end:([\d.]+)", bd)]
    metrics["black_regions"] = blacks
    add("black_frames", "pass" if not blacks else "fail", "none" if not blacks else f"{blacks}")
    fd = run([ff, "-hide_banner", "-nostats", "-i", video, "-an", "-vf", "freezedetect=n=-55dB:d=0.8", "-f", "null", "-"], check=False).stderr
    frz = re.findall(r"freeze_start: ([\d.]+)", fd)
    add("frozen_video", "pass" if not frz else "warn", "none" if not frz else f"static segments starting at {frz}s")
    # per-frame stats (run inside tmp_dir with a relative filename so Windows drive colons/backslashes do not break FFmpeg's filtergraph parser)
    tmp_dir = Path(tempfile.mkdtemp())
    tmp = tmp_dir / "stats.txt"
    run([ff, "-hide_banner", "-nostats", "-i", str(Path(video).resolve()), "-an", "-vf", "scale=270:480,signalstats,metadata=print:file=stats.txt", "-f", "null", "-"], check=False, cwd=str(tmp_dir))
    yavg, ydif = [], []
    for line in tmp.read_text().splitlines() if tmp.exists() else []:
        if "lavfi.signalstats.YAVG=" in line: yavg.append(float(line.split("=")[1]))
        elif "lavfi.signalstats.YDIF=" in line: ydif.append(float(line.split("=")[1]))
    if ydif:
        med = statistics.median(ydif)
        spikes = [round(i / fps, 2) for i, x in enumerate(ydif) if x > max(25.0, 8 * med) and i > 0]
        windows = []
        if project:
            for i, s in enumerate(project["scenes"][:-1]):
                tr = s["transitionOut"]; end = s["start"] + s["duration"]
                windows.append((end - tr["duration"] - 0.1, end + 0.1))
        unplanned = [t for t in spikes if not any(a0 <= t <= b0 for a0, b0 in windows)]
        planned = [t for t in spikes if t not in unplanned]
        metrics["hard_cut_spikes"] = spikes; metrics["median_frame_diff"] = round(med, 3)
        add("unplanned_hard_cuts", "pass" if not unplanned else "fail", "none" if not unplanned else f"abrupt changes at {unplanned}s (outside transition windows)")
        metrics["planned_transition_spikes"] = planned
        first = ydif[: int(fps)]
        first_norm = (statistics.mean(first) * (fps / 30.0)) if first else 0.0
        add("first_second_motion", "pass" if first and first_norm > 1.5 else "warn", f"mean frame diff {statistics.mean(first):.2f} in first second" if first else "n/a")
        add("final_frame", "pass" if yavg and yavg[-1] > 2.0 else "warn", f"last-frame mean luma {yavg[-1]:.1f}" if yavg else "n/a")
        quiet = 0
        run_len = 0
        static_thr = 0.05 * (30.0 / max(1.0, fps))
        for x in ydif:
            run_len = run_len + 1 if x < static_thr else 0
            quiet = max(quiet, run_len)
        add("motion_continuity", "pass" if quiet < fps else "warn", f"longest near-static run {quiet / fps:.2f}s")
    # representative frames
    if out_dir:
        od = Path(out_dir); (od / "frames").mkdir(parents=True, exist_ok=True)
        times = []
        if project:
            for i, s in enumerate(project["scenes"]):
                times.append((f"{i + 1:02d}_{s['type']}_mid", s["start"] + s["duration"] * 0.55))
                if s.get("transitionOut"):
                    end = s["start"] + s["duration"]; times.append((f"{i + 1:02d}_{s['transitionOut']['type']}_mid", end - s["transitionOut"]["duration"] / 2))
            times.insert(0, ("00_first_frame", 0.0)); times.append(("99_last_frame", max(0, dur - 0.05)))
        else:
            times = [(f"t{int(x):03d}", x) for x in range(0, int(dur), 4)]
        files = []
        for name, t in times:
            fp = od / "frames" / f"{name}.png"
            run([ff, "-y", "-loglevel", "error", "-ss", f"{t:.3f}", "-i", video, "-frames:v", "1", str(fp)], check=False)
            if fp.exists(): files.append(fp)
        sheets = []
        for k in range(0, len(files), 6):
            grp = files[k:k + 6]
            if len(grp) < 2: continue
            sp = od / f"contact_sheet_{k // 6 + 1}.png"
            ins = sum([["-i", str(f)] for f in grp], [])
            run([ff, "-y", "-loglevel", "error", *ins, "-filter_complex", "".join(f"[{i}]" for i in range(len(grp))) + f"hstack=inputs={len(grp)},scale=2400:-1", str(sp)], check=False)
            if sp.exists(): sheets.append(str(sp))
        metrics["frames_extracted"] = len(files); metrics["contact_sheets"] = sheets
        add("frames_extracted", "pass" if files else "warn", f"{len(files)} frames -> {od / 'frames'} (inspect visually!)")
    return {"video": str(video), "checks": checks, "metrics": metrics}


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("video"); ap.add_argument("--project"); ap.add_argument("--out-dir"); ap.add_argument("--json")
    ap.add_argument("--width", type=int); ap.add_argument("--height", type=int); ap.add_argument("--fps", type=float); ap.add_argument("--duration", type=float)
    a = ap.parse_args()
    exp = {k: v for k, v in dict(width=a.width, height=a.height, fps=a.fps, duration=a.duration).items() if v}
    rep = inspect(a.video, load_json(a.project) if a.project else None, a.out_dir, exp)
    for c in rep["checks"]:
        print(f"[{c['status'].upper():4}] {c['name']}: {c['detail']}")
    if a.json:
        save_json(a.json, rep)
    sys.exit(1 if any(c["status"] == "fail" for c in rep["checks"]) else 0)


if __name__ == "__main__":
    main()
