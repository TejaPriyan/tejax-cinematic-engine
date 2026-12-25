# remotion-starter
Data-driven TEJAX composition. Inputs (Remotion props): `{project, analysis}` = `project.json` (scenes, transitions, text, safe area) + `analysis.json` (from `scripts/analyze_audio.py`). No WebGL needed.
```bash
npm install
npx remotion studio src/index.ts                       # preview (uses src/sample/*.json)
npx remotion render src/index.ts TejaxReel out.mp4 --props=props.json
```
Prefer `python ../../scripts/render_video.py ...` which validates, stages audio into `public/audio/`, renders and QA-checks.
Extend: new scene -> component in `src/scenes`, register in `scenes/index.ts`, add the type to `lib/types.ts` + `scripts/validate_project.py`. New transition -> `reg({...})` in `transitions/library.tsx` + row in `presets/transitions.json`.
