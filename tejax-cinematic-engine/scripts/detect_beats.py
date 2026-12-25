#!/usr/bin/env python3
"""Beat / tempo / downbeat detection (librosa). Preserves uncertainty and supports manual BPM override.

Usage: python detect_beats.py AUDIO [--bpm 120] [--offset 0.0] [--out beats.json]
"""
from __future__ import annotations
import argparse, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from tejax_common import load_audio, require, rnd, save_json

HOP = 512


def detect_beats(y, sr, bpm_override: float | None = None, offset: float | None = None) -> dict:
    librosa = require("librosa")
    np = require("numpy")
    duration = float(len(y) / sr)
    onset_env = librosa.onset.onset_strength(y=y, sr=sr, hop_length=HOP)
    try:
        from librosa.feature.rhythm import tempo as _tempo  # librosa >= 0.10
    except ImportError:  # older librosa
        _tempo = librosa.beat.tempo
    per_frame = _tempo(onset_envelope=onset_env, sr=sr, hop_length=HOP, aggregate=None)
    tempo, beat_frames = librosa.beat.beat_track(onset_envelope=onset_env, sr=sr, hop_length=HOP, tightness=100)
    bpm = float(np.atleast_1d(tempo)[0])

    # confidence = share of frames whose local tempo estimate agrees with the global one (+-4%)
    agree = float(np.mean(np.abs(per_frame - bpm) / max(bpm, 1e-6) < 0.04)) if len(per_frame) else 0.0
    cand, counts = np.unique(np.round(per_frame / 2) * 2, return_counts=True)
    order = np.argsort(-counts)[:4]
    candidates = [{"bpm": float(cand[i]), "share": rnd(counts[i] / counts.sum())} for i in order]
    warnings = []
    if agree < 0.5:
        warnings.append("Low tempo agreement - BPM may be wrong (try --bpm override, or the half/double-time candidate).")

    times = librosa.frames_to_time(beat_frames, sr=sr, hop_length=HOP)
    manual = False
    grid_fitted = False
    if not bpm_override and len(times) >= 8:
        # 1) snap tracker beats to the attack (backtracked onset) of the nearest onset on a fine 5.8 ms grid
        FH = 128
        fine = librosa.onset.onset_strength(y=y, sr=sr, hop_length=FH)
        on_t = librosa.frames_to_time(librosa.onset.onset_detect(onset_envelope=fine, sr=sr, hop_length=FH, backtrack=True), sr=sr, hop_length=FH)
        if len(on_t):
            snapped = []
            for t in times:
                j = int(np.argmin(np.abs(on_t - t)))
                snapped.append(on_t[j] if abs(on_t[j] - t) < 0.08 else t)
            times = np.array(snapped)
        # 2) robust linear grid fit t = t0 + k*T (drop outliers, refit). Adopt only if >=70% inliers & tight residuals.
        period0 = float(np.median(np.diff(times)))
        k = np.round((times - times[0]) / period0)
        keep = np.ones(len(times), bool)
        T, t0 = np.polyfit(k, times, 1)
        for _ in range(3):
            resid = np.abs(times - (t0 + T * k))
            keep = resid < 0.045
            if keep.sum() < 4:
                break
            T, t0 = np.polyfit(k[keep], times[keep], 1)
        resid = np.abs(times - (t0 + T * k))
        if keep.mean() >= 0.7 and float(np.median(resid[keep])) < 0.02 and abs(60.0 / T - bpm) / bpm < 0.06:
            bpm = 60.0 / T
            first = int(np.ceil(-t0 / T - 1e-6))
            last = int(np.floor((duration - t0) / T))
            times = t0 + T * np.arange(first, last + 1)
            grid_fitted = True
            warnings.append("Beat grid regularized from a steady-tempo fit (extrapolated over the whole file). Verify if the track has tempo changes.")
        beat_frames = librosa.time_to_frames(times, sr=sr, hop_length=HOP)
    if bpm_override:
        manual = True
        bpm = float(bpm_override)
        period = 60.0 / bpm
        if offset is None:  # find grid phase that best aligns with onset energy
            best, best_s = 0.0, -1.0
            for ph in np.arange(0, period, 0.01):
                idx = librosa.time_to_frames(np.arange(ph, duration, period), sr=sr, hop_length=HOP)
                idx = idx[idx < len(onset_env)]
                sc = float(onset_env[idx].sum())
                if sc > best_s:
                    best, best_s = ph, sc
            offset = best
        times = np.arange(offset, duration, period)
        beat_frames = librosa.time_to_frames(times, sr=sr, hop_length=HOP)
        agree = 1.0
    beat_frames = np.clip(beat_frames, 0, len(onset_env) - 1)

    strength = onset_env[beat_frames] if len(beat_frames) else np.array([])
    s_norm = strength / (np.percentile(onset_env, 99) + 1e-9) if len(strength) else strength
    s_norm = np.clip(s_norm, 0, 1)

    # downbeat guess (assumes 4/4): phase whose beats carry the most low-frequency + onset energy
    S = np.abs(librosa.stft(y, n_fft=2048, hop_length=HOP))
    freqs = librosa.fft_frequencies(sr=sr, n_fft=2048)
    low = S[(freqs >= 20) & (freqs <= 150)].sum(axis=0)
    low_at = low[np.clip(beat_frames, 0, len(low) - 1)] if len(beat_frames) else np.array([])
    phase = 0
    if len(beat_frames) >= 8:
        score = [float((s_norm[p::4]).mean() + 0.5 * (low_at[p::4] / (low_at.max() + 1e-9)).mean()) for p in range(4)]
        phase = int(np.argmax(score))
    downbeats = [times[i] for i in range(len(times)) if i % 4 == phase]

    # strong beats = downbeats + top-10% accents, thinned to >= 0.9 s apart (prefer stronger)
    thr = float(np.percentile(s_norm, 90)) if len(s_norm) else 1
    cands = {round(float(t), 3): float(s_norm[i]) + (0.3 if i % 4 == phase else 0) for i, t in enumerate(times) if (i % 4 == phase or s_norm[i] >= thr)}
    strong: list[float] = []
    for t, sc in sorted(cands.items(), key=lambda kv: -kv[1]):
        if all(abs(t - u) >= 0.9 for u in strong):
            strong.append(t)
    strong.sort()

    return {
        "estimated_bpm": rnd(bpm, 2),
        "bpm_confidence": rnd(agree),
        "bpm_candidates": candidates,
        "bpm_manual_override": manual,
        "beat_grid_fitted": grid_fitted,
        "time_signature_assumed": "4/4",
        "downbeat_phase": phase,
        "beats": [rnd(t) for t in times],
        "beat_strength": [rnd(v) for v in s_norm],
        "downbeats": [rnd(t) for t in downbeats],
        "strong_beats": [rnd(t) for t in strong],
        "warnings": warnings,
    }


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("audio")
    ap.add_argument("--bpm", type=float, help="manual BPM override")
    ap.add_argument("--offset", type=float, help="beat grid offset seconds (with --bpm)")
    ap.add_argument("--out", default="-")
    a = ap.parse_args()
    y, sr = load_audio(a.audio)
    res = detect_beats(y, sr, a.bpm, a.offset)
    if a.out == "-":
        import json
        print(json.dumps(res, indent=2))
    else:
        save_json(a.out, res)
        print(f"wrote {a.out}: bpm={res['estimated_bpm']} conf={res['bpm_confidence']} beats={len(res['beats'])}")


if __name__ == "__main__":
    main()
