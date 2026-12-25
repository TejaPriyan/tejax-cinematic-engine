"""Shared helpers for TEJAX scripts. Standard library only (heavy deps are imported lazily and checked)."""
from __future__ import annotations
import glob, json, os, shutil, subprocess, sys, tempfile
from pathlib import Path

SKILL_ROOT = Path(__file__).resolve().parent.parent
STARTER_DIR = SKILL_ROOT / "templates" / "remotion-starter"
PRESETS_DIR = SKILL_ROOT / "presets"


def require(module: str, pip_name: str | None = None):
    """Import a module or exit with an actionable install hint (never assume a dependency exists)."""
    try:
        return __import__(module)
    except ImportError:
        print(f"[tejax] Missing Python package '{module}'. Install with: pip install {pip_name or module}", file=sys.stderr)
        sys.exit(2)


def find_binary(name: str) -> str | None:
    """Locate ffmpeg/ffprobe: PATH -> Remotion's bundled compositor -> ffmpeg-static (npm)."""
    p = shutil.which(name)
    if p:
        return p
    # NOTE: Remotion's bundled ffmpeg is a minimal build (no hstack/signalstats/blackdetect...), so prefer ffmpeg-static
    pats = [
        str(STARTER_DIR / "node_modules" / "ffmpeg-static" / (name + ".exe")),
        str(STARTER_DIR / "node_modules" / "ffmpeg-static" / name),
        str(STARTER_DIR / "node_modules" / "@remotion" / "compositor-*" / (name + ".exe")),
        str(STARTER_DIR / "node_modules" / "@remotion" / "compositor-*" / name),
    ]
    for pat in pats:
        hits = sorted(glob.glob(pat))
        if hits:
            return hits[0]
    return None


def layer_transition_ids() -> set[str]:
    """Renderable transition ids = ids registered in transitions/library.tsx (single source of truth)."""
    import re
    src = (STARTER_DIR / "src" / "transitions" / "library.tsx").read_text(encoding="utf-8")
    return set(re.findall(r"reg\(\{id: '([a-z0-9-]+)'", src))


def run(cmd: list[str], check: bool = True, capture: bool = True, cwd: str | None = None, env: dict | None = None):
    r = subprocess.run(cmd, capture_output=capture, text=True, cwd=cwd, env=env)
    if check and r.returncode != 0:
        raise RuntimeError(f"Command failed ({r.returncode}): {' '.join(cmd)}\n{(r.stderr or '')[-1500:]}")
    return r


def load_json(path):
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


def save_json(path, data, indent: int = 2):
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=indent, ensure_ascii=False)


def load_audio(path: str, sr: int = 22050):
    """Load mono audio with librosa; fall back to an ffmpeg-decoded temp WAV for formats libsndfile can't read."""
    librosa = require("librosa")
    try:
        y, sr_ = librosa.load(path, sr=sr, mono=True)
        return y, sr_
    except Exception:
        ff = find_binary("ffmpeg")
        if not ff:
            raise RuntimeError("Cannot decode audio: install ffmpeg or provide a WAV/FLAC/OGG file.")
        tmp = Path(tempfile.mkdtemp()) / "decoded.wav"
        run([ff, "-y", "-i", path, "-ac", "1", "-ar", str(sr), str(tmp)])
        y, sr_ = librosa.load(str(tmp), sr=sr, mono=True)
        return y, sr_


def rnd(x, n=3):
    return round(float(x), n)
