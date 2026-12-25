#!/usr/bin/env python3
"""Energy curve, silence, bass impacts, high accents, risers, sections and spectral summary.

Usage: python analyze_energy.py AUDIO [--out energy.json]
"""
from __future__ import annotations
import argparse, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from tejax_common import load_audio, require, rnd, save_json

HOP = 512


def energy_curve(y, sr, hop_seconds: float = 0.1) -> dict:
    librosa = require("librosa"); np = require("numpy")
    rms = librosa.feature.rms(y=y, hop_length=HOP)[0]
    per_bin = max(1, int(round(hop_seconds * sr / HOP)))
    n = len(rms) // per_bin
    vals = rms[: n * per_bin].reshape(n, per_bin).mean(axis=1) if n else rms
    ref = np.percentile(vals, 98) + 1e-9
    vals = np.clip(vals / ref, 0, 1)
    return {"hop_seconds": hop_seconds, "values": [rnd(v, 3) for v in vals]}


def silence_regions(y, sr, thresh_db: float = -50.0, min_len: float = 0.35) -> list[dict]:
    librosa = require("librosa"); np = require("numpy")
    rms = librosa.feature.rms(y=y, hop_length=HOP)[0]
    db = 20 * np.log10(rms + 1e-9)
    t = librosa.frames_to_time(np.arange(len(db)), sr=sr, hop_length=HOP)
    out, start = [], None
    for i, d in enumerate(db):
        if d < thresh_db and start is None:
            start = t[i]
        elif d >= thresh_db and start is not None:
            if t[i] - start >= min_len:
                out.append({"start": rnd(start), "end": rnd(t[i])})
            start = None
    if start is not None and t[-1] - start >= min_len:
        out.append({"start": rnd(start), "end": rnd(t[-1])})
    return out


def band_events(y, sr, lo: float, hi: float, pct: float, min_gap: float = 0.25) -> list[dict]:
    librosa = require("librosa"); np = require("numpy")
    from scipy.signal import find_peaks
    S = np.abs(librosa.stft(y, n_fft=2048, hop_length=HOP))
    f = librosa.fft_frequencies(sr=sr, n_fft=2048)
    band = np.log1p(S[(f >= lo) & (f <= min(hi, sr / 2 - 1))].sum(axis=0))
    flux = np.maximum(0, np.diff(band, prepend=band[0]))
    if flux.max() <= 0:
        return []
    flux = flux / flux.max()
    dist = max(1, int(min_gap * sr / HOP))
    peaks, _ = find_peaks(flux, height=np.percentile(flux, pct), distance=dist)
    t = librosa.frames_to_time(peaks, sr=sr, hop_length=HOP)
    return [{"time": rnd(t[i]), "strength": rnd(flux[p])} for i, p in enumerate(peaks)]


def energy_peaks(curve: dict) -> list[dict]:
    np = require("numpy")
    from scipy.signal import find_peaks
    v = np.array(curve["values"])
    if len(v) < 5:
        return []
    sm = np.convolve(v, np.ones(5) / 5, mode="same")
    peaks, props = find_peaks(sm, prominence=0.1, distance=8)
    return [{"time": rnd(p * curve["hop_seconds"]), "strength": rnd(sm[p])} for p in peaks]


def risers(y, sr, curve: dict) -> list[dict]:
    """Heuristic: >=1.5 s windows where spectral centroid AND energy both rise steadily."""
    librosa = require("librosa"); np = require("numpy")
    cen = librosa.feature.spectral_centroid(y=y, sr=sr, hop_length=HOP)[0]
    per = max(1, int(round(curve["hop_seconds"] * sr / HOP)))
    n = min(len(cen) // per, len(curve["values"]))
    c = cen[: n * per].reshape(n, per).mean(axis=1)
    e = np.array(curve["values"][:n])
    w = int(round(1.5 / curve["hop_seconds"]))
    out = []
    i = 0
    while i + w < n:
        x = np.arange(w)
        cc = np.corrcoef(x, c[i:i + w])[0, 1] if c[i:i + w].std() > 0 else 0
        ec = np.corrcoef(x, e[i:i + w])[0, 1] if e[i:i + w].std() > 0 else 0
        if cc > 0.85 and ec > 0.85 and e[i + w - 1] - e[i] > 0.12:
            j = i + w
            while j + 1 < n and c[j + 1] >= c[j] * 0.98 and e[j + 1] >= e[j] * 0.97:
                j += 1
            out.append({"start": rnd(i * curve["hop_seconds"]), "end": rnd(j * curve["hop_seconds"])})
            i = j + 1
        else:
            i += 2
    return out


def spectral_summary(y, sr) -> dict:
    librosa = require("librosa"); np = require("numpy")
    S = np.abs(librosa.stft(y, n_fft=2048, hop_length=HOP)) ** 2
    f = librosa.fft_frequencies(sr=sr, n_fft=2048)
    tot = S.sum() + 1e-12
    bands = {"sub_bass_20_60": (20, 60), "bass_60_250": (60, 250), "low_mid_250_2k": (250, 2000), "high_mid_2k_6k": (2000, 6000), "air_6k_plus": (6000, sr / 2)}
    return {
        "band_energy_ratio": {k: rnd(S[(f >= a) & (f < b)].sum() / tot, 4) for k, (a, b) in bands.items()},
        "spectral_centroid_hz": rnd(librosa.feature.spectral_centroid(y=y, sr=sr).mean(), 1),
        "spectral_rolloff_hz": rnd(librosa.feature.spectral_rolloff(y=y, sr=sr).mean(), 1),
        "zero_crossing_rate": rnd(librosa.feature.zero_crossing_rate(y).mean(), 4),
        "peak_dbfs": rnd(20 * np.log10(np.abs(y).max() + 1e-9), 2),
        "mean_rms_dbfs": rnd(20 * np.log10(np.sqrt((y ** 2).mean()) + 1e-9), 2),
    }


def sections(y, sr, curve: dict, beats: list[float]) -> list[dict]:
    """Structural segmentation (MFCC + RMS agglomerative clustering), snapped to beats. Labels are heuristic."""
    librosa = require("librosa"); np = require("numpy")
    dur = len(y) / sr
    k = int(max(3, min(8, round(dur / 9))))
    mf = librosa.feature.mfcc(y=y, sr=sr, n_mfcc=13, hop_length=HOP)
    rms = librosa.feature.rms(y=y, hop_length=HOP)
    feat = np.vstack([librosa.util.normalize(mf, axis=1), 3 * librosa.util.normalize(rms, axis=1)])
    feat = np.apply_along_axis(lambda r: np.convolve(r, np.ones(21) / 21, mode="same"), 1, feat)
    bounds = librosa.segment.agglomerative(feat, k)
    bt = list(librosa.frames_to_time(bounds, sr=sr, hop_length=HOP)) + [dur]
    bt[0] = 0.0
    if beats:
        arr = np.array(beats)
        snapped = [0.0]
        for t in bt[1:-1]:
            nb = float(arr[np.argmin(np.abs(arr - t))])
            snapped.append(nb if abs(nb - t) < 0.6 else float(t))
        bt = snapped + [dur]
    bt = sorted(set(round(b, 3) for b in bt))
    hop = curve["hop_seconds"]
    vals = np.array(curve["values"])
    out = []
    for i in range(len(bt) - 1):
        a, b = bt[i], bt[i + 1]
        if b - a < 1.0:
            continue
        seg = vals[int(a / hop): max(int(a / hop) + 1, int(b / hop))]
        out.append({"start": rnd(a), "end": rnd(b), "energy": rnd(seg.mean()), "trend": rnd((seg[-3:].mean() - seg[:3].mean()) if len(seg) > 6 else 0)})
    if not out:
        return []
    hi = max(s["energy"] for s in out)
    for i, s in enumerate(out):
        rel = s["energy"] / (hi + 1e-9)
        if i == 0 and rel < 0.75:
            label = "intro"
        elif i == len(out) - 1 and rel < 0.75:
            label = "outro"
        elif s["trend"] > 0.15 and rel < 0.95:
            label = "build"
        elif rel >= 0.8:
            label = "drop/peak"
        elif rel < 0.55:
            label = "breakdown"
        else:
            label = "groove"
        s["label"] = label
        s["label_confidence"] = "heuristic"
    return out


def analyze_energy(y, sr, beats: list[float] | None = None) -> dict:
    curve = energy_curve(y, sr)
    return {
        "energy_curve": curve,
        "energy_peaks": energy_peaks(curve),
        "silence_regions": silence_regions(y, sr),
        "bass_impacts": band_events(y, sr, 20, 150, 92),
        "high_frequency_accents": band_events(y, sr, 6000, 20000, 96, 0.2),
        "risers": risers(y, sr, curve),
        "sections": sections(y, sr, curve, beats or []),
        "spectral": spectral_summary(y, sr),
    }


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("audio"); ap.add_argument("--out", default="-")
    a = ap.parse_args()
    y, sr = load_audio(a.audio)
    res = analyze_energy(y, sr)
    if a.out == "-":
        import json; print(json.dumps(res, indent=2))
    else:
        save_json(a.out, res); print(f"wrote {a.out}")


if __name__ == "__main__":
    main()
