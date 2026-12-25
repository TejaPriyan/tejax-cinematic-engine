# TEJAX Cinematic Engine - test report (build run)
Environment: Debian 12 sandbox, Python 3.11 (librosa 0.11, numpy 2.4, scipy 1.17), Node 22, Remotion 4.0.546, Chrome Headless Shell (software rendering, no GPU), 4 cores / 3 GB RAM.

## Unit tests (`PYTHONPATH=scripts python -m unittest discover -s tests`)
20 tests, all passing, 1 skipped (opt-in real render `TEJAX_RENDER_TEST=1`):
- audio analysis: schema keys, duration, BPM within 3% of truth (120 BPM synthetic), regular sorted beats, strong-beat spacing >= 0.9 s, manual BPM override
- timeline: generated project valid; next.start = start + duration - overlap (<= 1 frame error); every transition ends within 50 ms of a strong beat; no repeated adjacent transitions; no-stats brief -> timeline scene; validator rejects unknown transitions and unsourced stats
- transitions: presets complete; every registered transition documented; every "implemented" id exists in library.tsx; aliases resolve; planned items are not secretly implemented
- render: starter files exist; inspector passes a good synthetic MP4 and fails a bad one (wrong size, black, no audio)

## Acceptance render (examples/ai-model-launch/output)
Claude Opus 5.5, 45 s, synthetic 120 BPM soundtrack, SFX layer on. Measured: BPM 119.97 (confidence 0.89), 1350/1350 frames, 1080x1920 @ 30 fps, H.264 yuv420p Rec.709, AAC 48 kHz, peak -3.2 dBFS, no black/frozen frames, no unplanned hard cuts.
Quality gate: 98.5/100 (proxies + recorded visual review `visual_review.json`; 4 minor open issues listed there).

## Defects found by testing and fixed
1. Stills review: clipped chip label; typography tunnel empty (absolute beat phase); terminal too slow; neural network cropped; particle noise over logo.
2. inspect_video: black frames 33.83-34.17 s (blank incoming Stats scene) -> ghost skeleton + brighter network + wipe glow.
3. quality_check: boundary not on strong beat -> storyboard snapping rewritten (found by test_timeline).
4. Own visual review: rainbow RGB fringes (off-brand) -> grayscale + red ghost; flat grey first frame -> lighter flash + staggered slam; checker now caps perception-based scores at 90 without a recorded review (a first run printed 100/100, which was not credible).
5. Environment: Remotion's bundled ffmpeg lacks filters -> ffmpeg-static used for QA; Chrome libs required (documented).

## Not tested
User-supplied music, voice-over/ASR path (faster-whisper not installed), 60 fps, R3F template, macOS/Windows, hosted Claude.ai skill sandbox.
