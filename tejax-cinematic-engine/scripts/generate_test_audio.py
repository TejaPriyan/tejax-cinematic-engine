#!/usr/bin/env python3
"""Generate a clearly-identified SYNTHETIC test soundtrack (original, royalty-free, numpy only).

120 BPM, structure: hit -> groove -> build -> breakdown+riser -> drop -> break+riser -> climax -> tail.
Usage: python generate_test_audio.py --out test_track.wav [--duration 45] [--bpm 120]
"""
from __future__ import annotations
import argparse, wave
import numpy as np

SR = 48000


def env(n, a=0.005, d=0.1):
    t = np.arange(n) / SR
    return np.minimum(1, t / a) * np.exp(-t / d)


def kick(vol=1.0):
    n = int(0.42 * SR); t = np.arange(n) / SR
    f = 48 + 120 * np.exp(-t * 28)
    ph = 2 * np.pi * np.cumsum(f) / SR
    return vol * np.sin(ph) * np.exp(-t * 7.5) * np.minimum(1, t / 0.002)


def noise_hit(dur, hp=True, vol=1.0, decay=40, seed=0):
    n = int(dur * SR); rng = np.random.default_rng(seed)
    x = rng.standard_normal(n)
    if hp:
        x = np.diff(x, prepend=0); x = np.diff(x, prepend=0)
    return vol * x / (np.abs(x).max() + 1e-9) * np.exp(-np.arange(n) / SR * decay)


def clap(vol=1.0, seed=1):
    x = noise_hit(0.22, True, 1, 22, seed)
    x = np.convolve(x, np.ones(6) / 6, mode="same")
    return vol * x / (np.abs(x).max() + 1e-9)


def bass(freq, dur, vol=1.0):
    n = int(dur * SR); t = np.arange(n) / SR
    saw = 2 * ((t * freq) % 1) - 1
    y = np.zeros(n); a = 0.04
    for i in range(n):  # one-pole lowpass
        y[i] = (y[i - 1] if i else 0) + a * (saw[i] - (y[i - 1] if i else 0))
    return vol * (0.6 * np.sin(2 * np.pi * freq * t) + 1.8 * y) * np.minimum(1, t / 0.005) * np.minimum(1, (dur - t) / 0.03)


def pad(freqs, dur, vol=0.2):
    n = int(dur * SR); t = np.arange(n) / SR; y = np.zeros(n)
    for f in freqs:
        for det in (-0.004, 0, 0.004):
            y += np.sin(2 * np.pi * f * (1 + det) * t) + 0.3 * np.sin(4 * np.pi * f * (1 + det) * t)
    y /= len(freqs) * 3
    return vol * y * np.minimum(1, t / 0.6) * np.minimum(1, (dur - t) / 0.6)


def pluck(freq, dur=0.22, vol=0.25):
    n = int(dur * SR); t = np.arange(n) / SR
    y = np.sign(np.sin(2 * np.pi * freq * t)) * 0.5 + np.sin(2 * np.pi * freq * 2 * t) * 0.3
    return vol * y * np.exp(-t * 14)


def riser(dur, vol=0.5, seed=3):
    n = int(dur * SR); t = np.arange(n) / SR; rng = np.random.default_rng(seed)
    x = rng.standard_normal(n)
    k = np.linspace(0.02, 0.9, n)  # sweeping one-pole lowpass -> brighter
    y = np.zeros(n)
    for i in range(1, n):
        y[i] = y[i - 1] + k[i] * (x[i] - y[i - 1])
    y /= np.abs(y).max() + 1e-9
    sweep = np.sin(2 * np.pi * np.cumsum(200 + 2400 * (t / dur) ** 2) / SR) * 0.4
    return vol * (y * 0.8 + sweep) * (t / dur) ** 1.8


def impact(vol=1.0):
    n = int(1.6 * SR); t = np.arange(n) / SR
    s = np.sin(2 * np.pi * np.cumsum(70 * np.exp(-t * 3) + 28) / SR) * np.exp(-t * 2.6)
    nz = noise_hit(1.6, False, 0.6, 5, 7)
    return vol * (s + 0.4 * nz)


def mix(buf, x, t0):
    i = int(t0 * SR)
    if i >= len(buf):
        return
    j = min(len(buf), i + len(x))
    buf[i:j] += x[: j - i]


def build(duration=45.0, bpm=120.0, seed=0):
    N = int(duration * SR)
    L = np.zeros(N); R = np.zeros(N)
    beat = 60.0 / bpm
    bar = beat * 4
    roots = [55.0, 55.0, 43.65, 49.0]  # A1 A1 F1 G1
    chords = [[220, 261.6, 329.6], [220, 261.6, 329.6], [174.6, 220, 261.6], [196, 246.9, 293.7]]
    sections = [(0, 4, "hit"), (4, 8, "groove"), (8, 16, "build"), (16, 20, "break"), (20, 36, "drop"), (36, 40, "break"), (40, 44, "climax"), (44, duration, "tail")]
    def sec(t):
        for a, b, name in sections:
            if a <= t < b:
                return name
        return "tail"
    nbeats = int(duration / beat)
    for b in range(nbeats):
        t = b * beat; s = sec(t); bi = b % 4; bar_i = (b // 4) % 4
        mono = np.zeros(1)
        if s in ("groove", "build", "drop", "climax"):
            mix(L, kick(1.0), t); mix(R, kick(1.0), t)
        if s in ("build", "drop", "climax") and bi in (1, 3):
            mix(L, clap(0.55, b), t); mix(R, clap(0.55, b + 1), t)
        if s in ("groove", "build", "drop", "climax"):
            for h in (0.5,):
                x = noise_hit(0.05, True, 0.22 if s != "groove" else 0.14, 90, b); mix(L, x, t + beat * h); mix(R, x, t + beat * h)
        if s in ("drop", "climax", "build"):
            f = roots[bar_i]
            for q in range(2):
                x = bass(f * (2 if q else 1), beat * 0.45, 0.55 if s != "build" else 0.4); mix(L, x, t + q * beat * 0.5); mix(R, x, t + q * beat * 0.5)
        if s in ("drop", "climax"):
            ch = chords[bar_i]
            for q in range(4):
                fr = ch[(b * 4 + q) % 3] * (2 if q % 2 else 1)
                x = pluck(fr, 0.2, 0.2); mix(L, x, t + q * beat * 0.25); mix(R, x * 0.8, t + q * beat * 0.25 + 0.012)
    # pads per bar
    for k in range(int(duration / bar)):
        t = k * bar; s = sec(t)
        if s in ("hit", "break", "tail", "groove", "build"):
            x = pad(chords[k % 4], bar * 1.05, 0.22 if s in ("break", "tail", "hit") else 0.13); mix(L, x, t); mix(R, x, t)
    for t0, dur in ((6.0, 2.0), (14.0, 2.0), (18.0, 2.0), (34.0, 2.0), (38.0, 2.0)):
        x = riser(dur, 0.55); mix(L, x, t0); mix(R, x, t0)
    for t0, v in ((0.0, 1.0), (8.0, 0.0), (20.0, 1.0), (36.0, 0.6), (40.0, 1.0)):
        if v > 0:
            x = impact(v * 0.9); mix(L, x, t0); mix(R, x, t0)
    y = np.stack([L, R], axis=1)
    peak = np.abs(y).max()
    y = y / peak * 0.7  # about -3 dBFS
    fade = int(0.6 * SR); y[-fade:] *= np.linspace(1, 0, fade)[:, None]
    return y


def write_wav(path, y):
    pcm = (np.clip(y, -1, 1) * 32767).astype("<i2")
    with wave.open(path, "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--out", default="test_track.wav"); ap.add_argument("--duration", type=float, default=45.0); ap.add_argument("--bpm", type=float, default=120.0)
    a = ap.parse_args()
    write_wav(a.out, build(a.duration, a.bpm))
    print(f"wrote {a.out} ({a.duration}s, {a.bpm} BPM) - SYNTHETIC test track generated by TEJAX, free to use")
