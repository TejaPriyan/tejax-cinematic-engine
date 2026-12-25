---
name: tejax-cinematic-engine
description: Create premium cinematic Instagram Reels / short-form tech videos in the TEJAX brand (black, red, white). Analyzes an uploaded audio file (BPM, beats, drops, energy, silence, speech), researches and verifies the subject, writes a storyboard, builds beat-synchronized motion graphics, 2D/3D scenes and seamless transitions with Remotion, renders an MP4 and runs QA. Use when the user asks for a TEJAX reel, a cinematic tech/AI-model/product launch video, music-synced motion graphics, or mentions "TEJAX Cinematic Engine".
---

# TEJAX Cinematic Engine

Brand: **TEJAX**. Output: 1080x1920, 30 fps, H.264 + AAC 48 kHz MP4 (Instagram Reel).

## Golden rules
1. **Never claim a render that did not happen.** Only say "rendered" after `final.mp4` exists and `inspect_video.py` ran on it. If you cannot render, deliver the project + exact commands and say so.
2. **Measure, don't guess.** Beats/BPM/energy come from `scripts/analyze_audio.py` on the real file. If analysis is impossible, say so and use the fallback (below).
3. **Never invent facts.** Every claim/number on screen must be in `facts[]` with a source URL (primary source preferred) and `verified: true`. Stats without `source` fail validation.
4. **Do not modify or replace the user's audio.** SFX (optional) go on a separate low-level track.
5. **Check before you use**: verify each tool/dependency exists (`node -v`, `python3 -c "import librosa"`, `ffmpeg -version`) - never assume.
6. Not a slideshow: every scene has purpose, layers, camera movement; every boundary has a seamless transition (no plain fades).

## Tool requirements and fallbacks
| Capability | Needed for | Fallback if missing |
|---|---|---|
| Terminal + filesystem | everything | produce files + commands for the user to run |
| Node >= 18 + npm | Remotion render | storyboard + project.json only; say "not rendered" |
| Python 3.9+, numpy, scipy, librosa | audio analysis | native audio understanding (if the model can hear audio) -> hand-write `analysis.json` following `references/audio-analysis.md`, flag `"source":"manual"`; else ask for BPM and use `--bpm` grid via `detect_beats.py` once librosa is installed |
| ffmpeg/ffprobe | inspection | `npm i` in the starter installs `ffmpeg-static`; Remotion bundles ffprobe |
| Chrome libs (Linux) | Remotion | `sudo apt-get install -y libnss3 libnspr4 libatk1.0-0 libatk-bridge2.0-0 libcups2 libgbm1 libasound2` |
| Web search / fetch | research | ask the user for facts or use only user-supplied facts; mark `verified:false` |
| faster-whisper / whisper | speech transcription | skip; speech segments stay empty (heuristic candidates are NOT trusted) |

## Workflow (follow in order)
**Stage 1 - Input validation.** Locate the audio (`ffprobe`), note duration/format, decide target duration (user's; default 45 s, must be <= audio length), confirm output profile (`presets/render-settings.json`, default `instagram_reel`). Install deps: `pip install numpy scipy librosa soundfile`; `cd templates/remotion-starter && npm install`.

**Stage 2 - Analysis + research.**
```bash
python scripts/analyze_audio.py AUDIO --out work/analysis.json      # add --bpm N if BPM is wrong
```
Read `work/analysis.md`. Check `bpm_confidence`, `warnings`, sections, risers, silence, speech. Research the subject (web search/fetch; primary sources). Write `work/brief.json` (schema: `examples/ai-model-launch/brief.json`) with only verified facts. Read `references/cinematic-storytelling.md`.

**Stage 3 - Creative planning.**
```bash
python scripts/generate_storyboard.py --analysis work/analysis.json --brief work/brief.json --out-dir work --duration 45 --audio-file audio/<name>
python scripts/validate_project.py work/project.json --analysis work/analysis.json
```
Review `work/storyboard.md`. Adjust scene order/text/transitions by editing `project.json` (scene types: hook, headline, chip, neural, tunnel, core, stats, timeline, terminal, outro; transitions: `presets/transitions.json`, only ids with status implemented/approximated are renderable). Timeline rule: `next.start = start + duration - transitionOut.duration`; transitions should end on strong beats; `revealAt` on beats.

**Stage 4/5 - Production + render.**
```bash
python scripts/render_video.py --project work/project.json --audio AUDIO --analysis work/analysis.json --out-dir delivery/ [--sfx]
```
Use `--draft` for a half-res preview and `--frames 0-120` for partial checks. To iterate visually: `cd templates/remotion-starter && npx remotion studio src/index.ts` or `npx remotion still ... --frame=N`.
New scene/transition/component? Add it to `templates/remotion-starter/src/` (see `references/*.md`), register it (`scenes/index.ts` / `transitions/library.tsx`), add to presets.

**Stage 6 - QA (mandatory).** `render_video.py` runs `inspect_video.py` + `quality_check.py`. Then **look at the frames** (`delivery/qa/frames/*.png`, `contact_sheet_*.png`): check hook frame, text clipping/safe area, every transition mid-frame, last frame. If defects or score < 90: fix the specific scene, re-render, re-inspect. Report the real score and real defects. Never round up.

**Stage 7 - Delivery.** `final.mp4`, `project.json` (editable source) + `templates/remotion-starter`, `storyboard.md`, `analysis.json/.md`, `delivery_manifest.json`, `quality_report.json`, `video_report.json`, QA frames. Final message: what was rendered, score, known limitations.

## Reference index (read when relevant)
`references/brand-system.md` - palette/typography/logo - `motion-design-principles.md` - `transition-library.md` (all 52 entries + status) - `audio-analysis.md` (schema, sync rules) - `cinematic-storytelling.md` - `3d-visual-design.md` - `typography-system.md` - `sound-design.md` - `rendering-guide.md` - `quality-control.md`.

## Sync rules (summary)
Major reveals on strong beats; camera impacts on bass impacts; scene boundaries on phrase starts (strong beats); riser = anticipation; quiet section = controlled movement; narration has priority (no loud SFX/impacts under speech); not every beat gets an animation.
