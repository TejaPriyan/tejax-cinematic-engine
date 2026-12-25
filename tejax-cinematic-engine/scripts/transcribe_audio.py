#!/usr/bin/env python3
"""Speech detection + transcription with graceful fallbacks.

Order: faster-whisper (local) -> openai-whisper (local) -> ffmpeg libwhisper (when model exists)
       -> heuristic speech-candidate detector (no text).
Notice: `av>=14` breaks older `faster-whisper` calls with `TypeError` on `metadata_errors`;
any ASR runtime error falls through cleanly to downstream engines instead of crashing.

Usage: python transcribe_audio.py AUDIO [--model base] [--out speech.json] [--language en]
"""
from __future__ import annotations
import argparse, json, os, re, sys, tempfile
from collections import Counter
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from tejax_common import find_binary, load_audio, rnd, require, run, save_json

STOP = set("the a an and or but if then of to in on at for with as by is are was were be been it this that these those i you he she we they my your our their from not no so do does did have has had will would can could just very".split())


def keywords(text: str, n: int = 8) -> list[str]:
    words = re.findall(r"[A-Za-z][A-Za-z0-9\-']{2,}", text)
    cnt = Counter(w.lower() for w in words if w.lower() not in STOP)
    caps = {w.lower() for w in words if w[0].isupper()}
    scored = sorted(cnt.items(), key=lambda kv: -(kv[1] + (1.5 if kv[0] in caps else 0) + len(kv[0]) / 20))
    return [w for w, _ in scored[:n]]


def _ffmpeg_whisper_asr(path: str, language: str | None) -> tuple[list[dict] | None, str | None]:
    """Use FFmpeg's libwhisper filter if a ggml model path is configured or cached."""
    ff = find_binary("ffmpeg")
    if not ff:
        return None, None
    cands = [
        os.environ.get("TEJAX_WHISPER_MODEL", ""),
        str(Path.home() / ".cache" / "whisper" / "ggml-base.bin"),
        str(Path.home() / ".cache" / "whisper" / "ggml-tiny.bin"),
    ]
    model_file = next((p for p in cands if p and Path(p).is_file()), None)
    if not model_file:
        return None, None
    tmp = Path(tempfile.mkdtemp(prefix="tejax_asr_"))
    out_json = tmp / "transcript.json"
    lang = language or "auto"
    flt = f"whisper=model='{Path(model_file).name}':language={lang}:format=json:destination='{out_json.name}'"
    try:
        shutil_copy = Path(tmp) / Path(model_file).name
        if not shutil_copy.exists():
            import shutil
            shutil.copyfile(model_file, shutil_copy)
        run([ff, "-y", "-i", str(Path(path).resolve()), "-vn", "-af", flt, "-f", "null", "-"], cwd=str(tmp), check=True)
        if out_json.exists():
            data = json.loads(out_json.read_text(encoding="utf-8"))
            segs = []
            for item in data.get("transcription", data.get("segments", [])):
                st = float(item.get("offsets", {}).get("from", 0)) / 1000.0 if "offsets" in item else float(item.get("start", 0))
                en = float(item.get("offsets", {}).get("to", 0)) / 1000.0 if "offsets" in item else float(item.get("end", 0))
                txt = str(item.get("text", "")).strip()
                if txt:
                    segs.append({"start": rnd(st), "end": rnd(en), "text": txt, "words": []})
            return segs, "ffmpeg-whisper"
    except Exception:
        pass
    finally:
        import shutil
        shutil.rmtree(tmp, ignore_errors=True)
    return None, None


def asr(path: str, model: str, language: str | None) -> tuple[list[dict] | None, str | None, str | None]:
    errors: list[str] = []
    try:
        from faster_whisper import WhisperModel  # type: ignore
        m = WhisperModel(model, device="cpu", compute_type="int8")
        segs, _info = m.transcribe(path, language=language, word_timestamps=True, vad_filter=True)
        out = []
        for s in segs:
            out.append({"start": rnd(s.start), "end": rnd(s.end), "text": s.text.strip(),
                        "words": [{"word": w.word.strip(), "start": rnd(w.start), "end": rnd(w.end)} for w in (s.words or [])]})
        return out, "faster-whisper", None
    except Exception as exc:
        errors.append(f"faster-whisper skipped ({exc.__class__.__name__}: {exc})")

    try:
        import whisper  # type: ignore
        m = whisper.load_model(model)
        r = m.transcribe(path, language=language, word_timestamps=True)
        out = [{"start": rnd(s["start"]), "end": rnd(s["end"]), "text": s["text"].strip(),
                "words": [{"word": w["word"].strip(), "start": rnd(w["start"]), "end": rnd(w["end"])} for w in s.get("words", [])]} for s in r["segments"]]
        return out, "openai-whisper", None
    except Exception as exc:
        errors.append(f"openai-whisper skipped ({exc.__class__.__name__})")

    segs, eng = _ffmpeg_whisper_asr(path, language)
    if segs is not None:
        return segs, eng, None

    return None, None, "; ".join(errors)


def heuristic_candidates(y, sr) -> dict:
    """Voice-band dominance + 2-8 Hz syllabic modulation per 0.5 s window. Low reliability."""
    librosa = require("librosa"); np = require("numpy")
    S = np.abs(librosa.stft(y, n_fft=1024, hop_length=256)) ** 2
    f = librosa.fft_frequencies(sr=sr, n_fft=1024)
    voice = S[(f >= 300) & (f <= 3400)].sum(axis=0)
    total = S.sum(axis=0) + 1e-12
    low = S[(f < 150)].sum(axis=0)
    ratio = voice / total
    env = np.sqrt(S.sum(axis=0))
    fps = sr / 256
    win = int(0.5 * fps)
    flags = []
    for i in range(0, len(ratio) - win, win):
        seg = env[i:i + win]
        mod = seg.std() / (seg.mean() + 1e-9)
        bassy = low[i:i + win].sum() / total[i:i + win].sum()
        flags.append(bool(ratio[i:i + win].mean() > 0.6 and 0.25 < mod < 1.2 and bassy < 0.15))
    segs, st = [], None
    for k, fl in enumerate(flags + [False]):
        if fl and st is None:
            st = k
        elif not fl and st is not None:
            if (k - st) * 0.5 >= 1.0:
                segs.append({"start": rnd(st * 0.5), "end": rnd(k * 0.5)})
            st = None
    return {"method": "heuristic", "reliable": False, "speech_likelihood": rnd(sum(flags) / max(1, len(flags))), "speech_candidates": segs}


def transcribe(path: str, model: str = "base", language: str | None = None, y=None, sr=None) -> dict:
    segs, engine, diag = asr(path, model, language)
    if segs is not None:
        text = " ".join(s["text"] for s in segs)
        sentences = [{"start": s["start"], "end": s["end"], "text": s["text"]} for s in segs]
        return {"engine": engine, "transcript_available": True, "speech_segments": [{"start": s["start"], "end": s["end"], "text": s["text"]} for s in segs],
                "sentences": sentences, "keywords": keywords(text), "words": [w for s in segs for w in s.get("words", [])]}
    if y is None:
        y, sr = load_audio(path)
    h = heuristic_candidates(y, sr)
    h.update({"engine": "none", "transcript_available": False, "speech_segments": [], "keywords": [],
              "note": f"No runnable local ASR ({diag or 'not installed'}). Speech segments left empty; edge-tts WordBoundary or external speech.json supplies exact timings."})
    return h


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("audio"); ap.add_argument("--model", default="base"); ap.add_argument("--language")
    ap.add_argument("--out", default="-")
    a = ap.parse_args()
    res = transcribe(a.audio, a.model, a.language)
    if a.out == "-":
        print(json.dumps(res, indent=2))
    else:
        save_json(a.out, res); print(f"wrote {a.out} (engine={res['engine']})")


if __name__ == "__main__":
    main()
