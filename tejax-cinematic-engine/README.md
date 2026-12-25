# TEJAX Cinematic Engine
Reusable AI-agent skill that turns **an audio file + a topic** into a premium, beat-synchronised 9:16 Instagram Reel in the TEJAX brand (black / red / white) - with real audio analysis, researched facts, storyboard, 2D/3D motion graphics, 24 seamless layer transitions, optional synthesised SFX, rendering and automated QA.
Brand: TEJAX - Licence: MIT (see LICENSE; Remotion has its own licence terms).

```
tejax-cinematic-engine/
  SKILL.md                 <- entry point for agents (workflow, rules, fallbacks)
  references/              <- 10 guides (brand, motion, transitions, audio, story, 3D, type, sound, rendering, QC)
  scripts/                 <- analyze_audio, detect_beats, analyze_energy, transcribe_audio, generate_storyboard,
                              validate_project, render_video, inspect_video, quality_check, generate_sfx, generate_test_audio
  templates/remotion-starter/  <- working Remotion project (composition + all component libraries)
  presets/                 <- brand, 52 transitions, typography, camera, particles, sfx, render profiles
  examples/                <- ai-model-launch (rendered, with verified facts), cinematic-product-reveal, technology-explainer
  tests/                   <- unittest suite
```

## Requirements
Node.js >= 18, npm; Python >= 3.9 with `numpy scipy librosa soundfile` (optional: `faster-whisper` for transcription); ~3 GB RAM; Linux needs Chrome libs: `sudo apt-get install -y libnss3 libnspr4 libatk1.0-0 libatk-bridge2.0-0 libcups2 libgbm1 libasound2`. No paid API keys required. Web access is only needed for research / first-run downloads (Remotion fetches Chrome Headless Shell).

## Install
```bash
pip install numpy scipy librosa soundfile            # audio analysis
cd templates/remotion-starter && npm install && cd ../..   # renderer (+ ffmpeg-static for QA)
python -m unittest discover -s tests -v              # optional self-test (PYTHONPATH=scripts)
```

## Activate
- **Claude Code**: copy the folder to `~/.claude/skills/tejax-cinematic-engine/` (personal) or `<project>/.claude/skills/tejax-cinematic-engine/` (project). Claude loads `SKILL.md` automatically when you ask for a TEJAX reel; or say "Use the TEJAX Cinematic Engine".
- **Claude.ai / Claude Desktop / API Skills** (code execution enabled): zip the folder so `tejax-cinematic-engine/SKILL.md` is at the zip's top level (the supplied `tejax-cinematic-engine.zip` is built that way) and upload it under Settings -> Capabilities -> Skills. Note: hosted sandboxes may lack Chrome/Node/network - the skill then degrades to analysis + storyboard + project files and says so.
- **Gemini CLI / other coding agents** (Cursor, Codex, Aider, ...): put the folder in the repo, and point the agent at `SKILL.md` (e.g. add "Follow tejax-cinematic-engine/SKILL.md for video tasks" to `GEMINI.md` / `AGENTS.md` / rules file). All logic is plain Python/Node scripts + Markdown, independent of the model.

## Use
1. Upload/provide the audio (wav/mp3/m4a/flac). 2. Prompt, e.g.: *"Use the TEJAX Cinematic Engine. Create a 45-second Instagram Reel about <subject>. Analyze the uploaded audio, research and verify the facts, storyboard it, sync every scene to the music, use seamless transitions, render and QA it."*
```bash
python scripts/analyze_audio.py song.mp3 --out work/analysis.json            # add --bpm 128 if BPM is wrong
python scripts/generate_storyboard.py --analysis work/analysis.json --brief work/brief.json --out-dir work --duration 45 --audio-file audio/song.mp3
python scripts/validate_project.py work/project.json --analysis work/analysis.json
python scripts/render_video.py --project work/project.json --audio song.mp3 --analysis work/analysis.json --out-dir delivery --sfx
python scripts/inspect_video.py delivery/final.mp4 --project work/project.json --out-dir delivery/qa
# preview: --draft (half-res) | partial: --frames 0-120 | studio: cd templates/remotion-starter && npx remotion studio src/index.ts
```
Brief format: `examples/ai-model-launch/brief.json`. Voice-over: put sentences in `brief.voiceover[]` (or pass `--speech-json`).

## Acceptance test (Claude Opus 5.5, 45 s) - actual results
Run on a **synthetic, original test track** (`scripts/generate_test_audio.py`, 120 BPM, clearly marked synthetic; no user audio was available). Facts come only from Anthropic's docs (docs.claude.com models overview, fetched during the build): `claude-opus-5-5`, 1M-token context, 128K max output, $4 input per MTok, text+image in / text out, adaptive thinking always on, positioned for long-running agentic coding and knowledge work. The release date was only found on third-party pages and is deliberately **not** shown. The terminal scene is labelled *illustrative*.
- Output: `examples/ai-model-launch/output/final.mp4` - 1080x1920, 30 fps, 1350/1350 frames, H.264 yuv420p, AAC 48 kHz, Rec.709, peak -3.2 dBFS (plus `storyboard.md`, `analysis.json/.md`, `project.json`, `quality_report.json`, `video_report.json`, `qa/` frames + contact sheets).
- Audio analysis: BPM 119.97 (conf 0.89; true 120), beat grid fitted, 25 strong beats, sections/risers/silence detected, all transitions land within 1 frame of a strong beat, every reveal on a beat.
- Demonstrated: first-frame hook (flash, slam type, shockwave, particle burst), kinetic typography, 4 software-3D scenes (AI chip with camera dive, sphere->neural network, beat-locked typography tunnel, energy core), 8 different seamless transitions (rgb-split, whip-pan, chip-dive, type-tunnel, scanline, directional-wipe, portal, particle-front), particles (explosion, dust, assemble, network, flow), HUD overlays (radar, readouts, tech labels projected from 3D points, brackets), SFX layer, particle->TEJAX signature outro.
- **QA loop that actually happened**: (1) first stills review found a clipped chip label, an empty typography tunnel (beat phase was absolute, not scene-relative), a too-slow terminal, a network cropped at the right edge and particle noise over the final logo -> fixed. (2) `inspect_video.py` on the first full render flagged **black frames 33.83-34.17 s** (incoming Stats scene was blank until its reveal; nearly empty outgoing network) and `quality_check.py` flagged an **off-beat boundary** -> brightened the network, added a wipe glow, gave Stats a ghost skeleton, and made the generator snap boundaries to eligible strong beats. (3) Re-rendered and re-inspected (see below).
- Test suite: 20 tests (audio analysis, timeline/validator, transition registry vs presets, inspector on good/bad synthetic videos), all passing; optional real-render test via `TEJAX_RENDER_TEST=1`.
(Final numbers of the last render: see `examples/ai-model-launch/output/quality_report.json` - the score is the checklist output, not a professional certification.)

## Known limitations (honest list)
- 3D is software-projected (shaded boxes, wireframes, points): no PBR materials, shadows, real depth-of-field or WebGL shaders. R3F template is provided but untested here.
- 8 listed transitions are *planned, not implemented* (text-to-particle, object-to-text, shape-morph, metallic-sphere, typography-rotation, giant-word-to-object, metal-to-interface, data-to-architecture); 3 are 2D approximations (dolly-zoom, liquid-metal, particle-front). Status is stated per id in `presets/transitions.json`.
- Beat/downbeat detection assumes steady 4/4 and can be wrong on rubato/tempo-changing music (confidence + manual `--bpm` override are provided). Section labels are heuristic. Speech detection needs faster-whisper/whisper; otherwise no speech is claimed.
- The QA score is a checklist from measurable proxies (timeline, beat alignment, frame statistics); visual taste still requires viewing `qa/frames`. Text-clipping checks are estimates.
- Fonts use a system stack (Inter if installed). Remotion needs Chrome Headless Shell + system libs; hosted agent sandboxes without them cannot render.
- Not tested with user-supplied music, speech/voice-over audio or 60 fps.

## Ideas for v2
GPU/R3F scene pack (PBR chip, holographic UI, particle universe), true particle-assembled scene transitions, shader-based liquid metal, tempo-map / downbeat model (madmom/beat_this), Whisper word-level keyword-driven reveals, automatic loudness-aware ducking when narration exists, vision-model frame critique inside the repair loop, template gallery with per-topic palettes, caption/subtitle track, A/B hook generator.
