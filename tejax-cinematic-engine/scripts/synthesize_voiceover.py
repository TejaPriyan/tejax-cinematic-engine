#!/usr/bin/env python3
"""Generate beat-locked TEJAX voiceover audio + word-boundary timestamps from script + project.json.

Uses Microsoft Edge Neural TTS (`edge_tts` with WordBoundary events — not voice cloning) and FFmpeg
to time-align each cue into non-transition speech windows without overlaps or clipping, writing:
  - crisp 48 kHz voiceover WAV/MP3 (loudnorm -16 LUFS)
  - plain narration script (.txt)
  - SRT + WebVTT captions (--out-srt / --out-vtt)
  - word-level `speech_segments` (`start`, `end`, `text`, `words[]`) + `voice_energy` envelope in analysis.json

Usage:
  python synthesize_voiceover.py --project examples/fable-5-2/project.json \\
      --script examples/fable-5-2/voiceover-script.md \\
      --out-wav templates/remotion-starter/public/audio/fable_voiceover.wav \\
      --out-mp3 ../public/media/fable-5-2/voiceover.mp3 \\
      --out-srt ../public/media/fable-5-2/voiceover.srt \\
      --analysis examples/fable-5-2/analysis.json
"""
from __future__ import annotations

import argparse
import array
import asyncio
import hashlib
import json
import math
import re
import shutil
import subprocess
import sys
import tempfile
import wave
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from tejax_common import find_binary, load_json, rnd, run, save_json  # noqa: E402


ROW_RE = re.compile(r"^\|\s*\*\*[^*]+\*\*\s*\|\s*`([^`]+)`\s*\|\s*(.+?)\s*\|$")

VOICE_PRESETS: dict[str, str] = {
    "brian-en": "en-US-BrianNeural",
    "andrew-en": "en-US-AndrewNeural",
    "guy-en": "en-US-GuyNeural",
    "ava-en": "en-US-AvaNeural",
    "sonia-uk": "en-GB-SoniaNeural",
    "ryan-uk": "en-GB-RyanNeural",
    "madhur-hi": "hi-IN-MadhurNeural",
    "swara-hi": "hi-IN-SwaraNeural",
    "mohan-te": "te-IN-MohanNeural",
    "shruti-te": "te-IN-ShrutiNeural",
    "alvaro-es": "es-ES-AlvaroNeural",
    "henri-fr": "fr-FR-HenriNeural",
}


def resolve_voice(voice: str) -> str:
    return VOICE_PRESETS.get(voice.lower(), voice)


def clean_tts_text(line: str) -> str:
    txt = line.strip().strip("*").strip()
    if (txt.startswith('"') and txt.endswith('"')) or (txt.startswith("'") and txt.endswith("'")):
        txt = txt[1:-1].strip()
    txt = txt.replace("claude-opus-five-five", "Claude Opus five five")
    txt = txt.replace("five-point-two", "five point two")
    txt = txt.replace("five-point-five", "five point five")
    txt = txt.replace("two-point-five", "two point five")
    txt = txt.replace("FrontierSWE. Eighty-nine", "Frontier S W E, eighty-nine")
    txt = txt.replace("FrontierSWE", "Frontier S W E")
    txt = txt.replace("OSWorld. Eighteen", "O S World, eighteen")
    txt = txt.replace("OSWorld", "O S World")
    txt = txt.replace("four dollars per million", "at four dollars per million")
    txt = txt.replace("three real working", "three working")
    txt = txt.replace("Tejax.", "Tayjax.")
    txt = txt.replace("—", ", ")
    return txt


def parse_script(script_path: Path | None, brief_path: Path | None, scenes: list[dict]) -> list[tuple[str, str]]:
    by_id: dict[str, str] = {}
    ordered: list[str] = []
    if script_path and script_path.exists():
        for raw in script_path.read_text(encoding="utf-8").splitlines():
            m = ROW_RE.match(raw.strip())
            if m:
                sid, line = m.group(1).strip(), clean_tts_text(m.group(2))
                by_id[sid] = line
                ordered.append(line)
    elif brief_path and brief_path.exists():
        brief = load_json(brief_path)
        ordered = [clean_tts_text(x) for x in brief.get("voiceover", [])]

    cues: list[tuple[str, str]] = []
    for idx, sc in enumerate(scenes):
        sid = sc["id"]
        if sid in by_id:
            cues.append((sid, by_id[sid]))
        elif idx < len(ordered):
            cues.append((sid, ordered[idx]))
    return cues


def probe_duration(ffprobe_bin: str, path: Path) -> float:
    r = run([ffprobe_bin, "-v", "error", "-show_entries", "format=duration", "-of", "json", str(path)])
    return float(json.loads(r.stdout)["format"]["duration"])


async def _synth_edge_tts_async(text: str, voice: str, rate: str, pitch: str, out_mp3: Path) -> list[dict]:
    import edge_tts

    comm = edge_tts.Communicate(text, voice, rate=rate, pitch=pitch, boundary="WordBoundary")
    audio_chunks: list[bytes] = []
    words: list[dict] = []
    async for ch in comm.stream():
        ctype = ch.get("type")
        if ctype == "audio" and ch.get("data"):
            audio_chunks.append(ch["data"])
        elif ctype == "WordBoundary":
            off_s = float(ch.get("offset", 0)) / 10_000_000.0
            dur_s = float(ch.get("duration", 0)) / 10_000_000.0
            word = str(ch.get("text", "")).strip()
            if word:
                words.append({"word": word, "raw_start": off_s, "raw_end": off_s + max(0.06, dur_s)})
    out_mp3.write_bytes(b"".join(audio_chunks))
    return words


def synth_cue_with_words(
    text: str,
    voice: str,
    rate: str,
    pitch: str,
    raw_mp3: Path,
    cache_dir: Path,
    sid: str,
) -> list[dict]:
    key = hashlib.sha256(f"v2|{voice}|{rate}|{pitch}|{text}".encode("utf-8")).hexdigest()[:24]
    cached_mp3 = cache_dir / f"{key}.mp3"
    cached_words = cache_dir / f"{key}.words.json"

    if cached_mp3.exists() and cached_mp3.stat().st_size > 512 and cached_words.exists():
        shutil.copyfile(cached_mp3, raw_mp3)
        return json.loads(cached_words.read_text(encoding="utf-8"))

    async def _run():
        return await asyncio.wait_for(_synth_edge_tts_async(text, voice, rate, pitch, raw_mp3), timeout=18.0)

    err_msg = "timeout"
    for attempt in range(6):
        try:
            words = asyncio.run(_run())
            if raw_mp3.exists() and raw_mp3.stat().st_size > 512 and words:
                shutil.copyfile(raw_mp3, cached_mp3)
                cached_words.write_text(json.dumps(words), encoding="utf-8")
                return words
            err_msg = "empty audio or word boundaries"
        except Exception as exc:
            err_msg = str(exc) or exc.__class__.__name__
        import time

        time.sleep(0.8 * (attempt + 1))

    sys.exit(f"edge-tts failed on {sid}: {err_msg}")


def measure_voice_energy(wav_path: Path, hop_seconds: float = 0.05) -> dict:
    """Measure normalized RMS envelope of the final master voiceover WAV (stdlib only)."""
    with wave.open(str(wav_path), "rb") as w:
        sr = w.getframerate()
        nch = w.getnchannels()
        frames = w.getnframes()
        raw = w.readframes(frames)
    samples = array.array("h")
    samples.frombytes(raw)
    if nch > 1:
        samples = array.array("h", samples[::nch])
    hop = max(1, int(round(sr * hop_seconds)))
    rms_vals: list[float] = []
    for i in range(0, len(samples), hop):
        blk = samples[i : i + hop]
        if not blk:
            break
        sq = sum(s * s for s in blk)
        rms_vals.append(math.sqrt(sq / len(blk)) / 32768.0)
    if not rms_vals:
        return {"hop_seconds": hop_seconds, "values": []}
    s_sorted = sorted(rms_vals)
    ref = max(1e-4, s_sorted[min(len(s_sorted) - 1, int(len(s_sorted) * 0.98))])
    norm = [rnd(min(1.0, v / ref), 3) for v in rms_vals]
    return {"hop_seconds": hop_seconds, "values": norm}


def _fmt_srt_time(t: float) -> str:
    ms_tot = max(0, int(round(t * 1000)))
    h = ms_tot // 3_600_000
    m = (ms_tot % 3_600_000) // 60_000
    s = (ms_tot % 60_000) // 1000
    ms = ms_tot % 1000
    return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"


def _fmt_vtt_time(t: float) -> str:
    return _fmt_srt_time(t).replace(",", ".")


def format_captions(speech_segments: list[dict], words_per_caption: int = 4) -> tuple[str, str]:
    srt_lines: list[str] = []
    vtt_lines: list[str] = ["WEBVTT", ""]
    idx = 1
    for seg in speech_segments:
        words = seg.get("words") or []
        if not words:
            st, en, txt = seg["start"], seg["end"], seg.get("text", "").strip()
            if txt:
                srt_lines.extend([str(idx), f"{_fmt_srt_time(st)} --> {_fmt_srt_time(en)}", txt, ""])
                vtt_lines.extend([f"{_fmt_vtt_time(st)} --> {_fmt_vtt_time(en)}", txt, ""])
                idx += 1
            continue
        for k in range(0, len(words), words_per_caption):
            chunk = words[k : k + words_per_caption]
            st = chunk[0]["start"]
            en = chunk[-1]["end"]
            txt = " ".join(w["word"] for w in chunk)
            srt_lines.extend([str(idx), f"{_fmt_srt_time(st)} --> {_fmt_srt_time(en)}", txt, ""])
            vtt_lines.extend([f"{_fmt_vtt_time(st)} --> {_fmt_vtt_time(en)}", txt, ""])
            idx += 1
    return "\n".join(srt_lines), "\n".join(vtt_lines)


def build_voiceover(
    project_path: Path,
    script_path: Path | None,
    brief_path: Path | None,
    out_wav: Path | None,
    out_mp3: Path | None,
    out_plain: Path | None,
    out_srt: Path | None,
    out_vtt: Path | None,
    analysis_path: Path | None,
    voice: str = "en-US-BrianNeural",
    rate: str = "+5%",
    pitch: str = "+0Hz",
    lock_transitions: bool = True,
) -> dict:
    ffmpeg_bin = find_binary("ffmpeg")
    ffprobe_bin = find_binary("ffprobe")
    if not ffmpeg_bin or not ffprobe_bin:
        sys.exit("ffmpeg and ffprobe are required on PATH")

    voice = resolve_voice(voice)
    project = load_json(project_path)
    scenes = project["scenes"]
    total_dur = float(project["meta"]["durationSeconds"])
    cues = parse_script(script_path, brief_path, scenes)
    if not cues:
        sys.exit("No voiceover cues found in script or brief")

    if out_plain:
        out_plain.parent.mkdir(parents=True, exist_ok=True)
        out_plain.write_text("\n".join(line for _, line in cues) + "\n", encoding="utf-8")

    scene_map = {s["id"]: i for i, s in enumerate(scenes)}

    # Calculate scene-locked cue windows that finish BEFORE outgoing transition blurs begin
    starts: list[float] = []
    max_ends: list[float] = []
    for i, (sid, _) in enumerate(cues):
        si = scene_map[sid]
        sc = scenes[si]
        if i == 0:
            st = 0.14
        elif lock_transitions and si > 0:
            prev_sc = scenes[si - 1]
            prev_end = float(prev_sc["start"]) + float(prev_sc["duration"])
            st = round(prev_end + 0.06, 3)
        else:
            st = round(float(sc["start"]) + 0.30, 3)

        if i + 1 < len(cues):
            next_si = scene_map[cues[i + 1][0]]
            next_sc = scenes[next_si]
            # Stop before outgoing transition starts on the next scene cut
            en_limit = float(next_sc["start"]) - 0.06 if lock_transitions else float(sc["start"]) + float(sc["duration"]) - 0.14
        else:
            en_limit = total_dur - 0.45
        starts.append(st)
        max_ends.append(max(st + 1.2, en_limit))

    cache_dir = Path(tempfile.gettempdir()) / "tejax_tts_cache"
    cache_dir.mkdir(parents=True, exist_ok=True)
    tmp = Path(tempfile.mkdtemp(prefix="tejax_vo_"))
    try:
        placed: list[tuple[Path, float, float, str, list[dict]]] = []
        for idx, ((sid, text), start_s, max_end) in enumerate(zip(cues, starts, max_ends)):
            max_slot = max(1.2, max_end - start_s)

            raw_mp3 = tmp / f"cue_{idx:02d}_raw.mp3"
            lead_wav = tmp / f"cue_{idx:02d}_lead.wav"
            trim_wav = tmp / f"cue_{idx:02d}_trim.wav"
            fit_wav = tmp / f"cue_{idx:02d}_fit.wav"

            raw_words = synth_cue_with_words(text, voice, rate, pitch, raw_mp3, cache_dir, sid)
            raw_dur = probe_duration(ffprobe_bin, raw_mp3)

            # Trim leading silence separately first to know exact sample offset shifted
            run(
                [
                    ffmpeg_bin,
                    "-y",
                    "-i",
                    str(raw_mp3),
                    "-af",
                    "silenceremove=start_periods=1:start_silence=0.02:start_threshold=-45dB",
                    "-ar",
                    "48000",
                    "-ac",
                    "1",
                    "-acodec",
                    "pcm_s16le",
                    str(lead_wav),
                ]
            )
            lead_dur = probe_duration(ffprobe_bin, lead_wav)
            lead_cut = max(0.0, raw_dur - lead_dur)

            # Trim trailing silence cleanly
            run(
                [
                    ffmpeg_bin,
                    "-y",
                    "-i",
                    str(lead_wav),
                    "-af",
                    "areverse,silenceremove=start_periods=1:start_silence=0.02:start_threshold=-38dB,areverse",
                    "-ar",
                    "48000",
                    "-ac",
                    "1",
                    "-acodec",
                    "pcm_s16le",
                    str(trim_wav),
                ]
            )
            dur = probe_duration(ffprobe_bin, trim_wav)

            tempo = 1.0
            if dur > max_slot:
                tempo = min(1.55, max(1.01, (dur + 0.04) / max_slot))
                run(
                    [
                        ffmpeg_bin,
                        "-y",
                        "-i",
                        str(trim_wav),
                        "-af",
                        f"atempo={tempo:.4f}",
                        "-ar",
                        "48000",
                        "-ac",
                        "1",
                        "-acodec",
                        "pcm_s16le",
                        str(fit_wav),
                    ]
                )
                dur = probe_duration(ffprobe_bin, fit_wav)
            else:
                shutil.copyfile(trim_wav, fit_wav)

            timed_words: list[dict] = []
            for w in raw_words:
                rel_st = max(0.0, (w["raw_start"] - lead_cut) / tempo)
                rel_en = max(rel_st + 0.04, min(dur, (w["raw_end"] - lead_cut) / tempo))
                timed_words.append(
                    {
                        "word": w["word"],
                        "start": rnd(start_s + rel_st, 3),
                        "end": rnd(min(total_dur, start_s + rel_en), 3),
                    }
                )

            placed.append((fit_wav, start_s, dur, text, timed_words))

        ff_cmd = [ffmpeg_bin, "-y", "-f", "lavfi", "-t", f"{total_dur:.3f}", "-i", "anullsrc=r=48000:cl=mono"]
        filters: list[str] = []
        mix_inputs = ["[0:a]"]
        for i, (wav_path, st, _, _, _) in enumerate(placed, start=1):
            ff_cmd.extend(["-i", str(wav_path)])
            delay_ms = max(0, int(round(st * 1000)))
            filters.append(f"[{i}:a]adelay={delay_ms}:all=1[d{i}]")
            mix_inputs.append(f"[d{i}]")

        filters.append(
            f"{''.join(mix_inputs)}amix=inputs={len(mix_inputs)}:duration=first:normalize=0:dropout_transition=0,"
            "highpass=f=85,equalizer=f=3000:width_type=q:width=1.2:g=1.5,"
            "loudnorm=I=-16:TP=-1.5:LRA=8[outa]"
        )

        master_wav = tmp / "master.wav"
        ff_cmd.extend(
            [
                "-filter_complex",
                ";".join(filters),
                "-map",
                "[outa]",
                "-t",
                f"{total_dur:.3f}",
                "-ar",
                "48000",
                "-ac",
                "1",
                "-acodec",
                "pcm_s16le",
                str(master_wav),
            ]
        )
        run(ff_cmd)

        if out_wav:
            out_wav.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(master_wav, out_wav)
        if out_mp3:
            out_mp3.parent.mkdir(parents=True, exist_ok=True)
            run([ffmpeg_bin, "-y", "-i", str(master_wav), "-acodec", "libmp3lame", "-b:a", "192k", str(out_mp3)])

        voice_env = measure_voice_energy(master_wav, hop_seconds=0.05)

        speech_segments = [
            {
                "start": rnd(st),
                "end": rnd(min(total_dur, st + dur)),
                "text": txt,
                "words": wlist,
            }
            for _, st, dur, txt, wlist in placed
        ]

        srt_txt, vtt_txt = format_captions(speech_segments)
        if out_srt:
            out_srt.parent.mkdir(parents=True, exist_ok=True)
            out_srt.write_text(srt_txt, encoding="utf-8")
        if out_vtt:
            out_vtt.parent.mkdir(parents=True, exist_ok=True)
            out_vtt.write_text(vtt_txt, encoding="utf-8")

        if analysis_path and analysis_path.exists():
            an = load_json(analysis_path)
            an["duration"] = rnd(total_dur)
            an["speech_segments"] = speech_segments
            an["voice_energy"] = voice_env
            an["speech"] = {
                "engine": f"edge-tts ({voice})",
                "transcript_available": True,
                "voice": voice,
                "word_count": sum(len(s["words"]) for s in speech_segments),
                "note": "Synthesized scene-locked narration via Edge neural TTS with sample-accurate WordBoundary timestamps.",
            }
            save_json(analysis_path, an)

        return {
            "voice": voice,
            "duration": total_dur,
            "cues": len(placed),
            "words": sum(len(s["words"]) for s in speech_segments),
            "speech_segments": speech_segments,
        }
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--project", required=False)
    ap.add_argument("--script")
    ap.add_argument("--brief")
    ap.add_argument("--out-wav")
    ap.add_argument("--out-mp3")
    ap.add_argument("--out-plain")
    ap.add_argument("--out-srt")
    ap.add_argument("--out-vtt")
    ap.add_argument("--analysis")
    ap.add_argument("--voice", default="en-US-BrianNeural")
    ap.add_argument("--rate", default="+5%")
    ap.add_argument("--pitch", default="+0Hz")
    ap.add_argument("--no-transition-lock", action="store_true")
    ap.add_argument("--list-presets", action="store_true")
    a = ap.parse_args()

    if a.list_presets:
        print(json.dumps(VOICE_PRESETS, indent=2))
        return
    if not a.project:
        ap.error("--project is required")

    res = build_voiceover(
        project_path=Path(a.project),
        script_path=Path(a.script) if a.script else None,
        brief_path=Path(a.brief) if a.brief else None,
        out_wav=Path(a.out_wav) if a.out_wav else None,
        out_mp3=Path(a.out_mp3) if a.out_mp3 else None,
        out_plain=Path(a.out_plain) if a.out_plain else None,
        out_srt=Path(a.out_srt) if a.out_srt else None,
        out_vtt=Path(a.out_vtt) if a.out_vtt else None,
        analysis_path=Path(a.analysis) if a.analysis else None,
        voice=a.voice,
        rate=a.rate,
        pitch=a.pitch,
        lock_transitions=not a.no_transition_lock,
    )
    print(json.dumps({"voice": res["voice"], "duration": res["duration"], "cues": res["cues"], "words": res["words"]}, indent=2))


if __name__ == "__main__":
    main()
