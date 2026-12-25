# Templates
Single source of truth: **`remotion-starter/`** (a complete, working Remotion project). The component libraries live in its `src/` so Remotion's bundler resolves imports and dependencies reliably - the other template folders are indexes that point to the real code (no drifting duplicates).

| Folder | Contents | Real code |
|---|---|---|
| `remotion-starter/` | data-driven composition `TejaxReel` (project.json + analysis.json -> video) | `src/TejaxReel.tsx`, `src/Root.tsx` |
| `3d-scenes/` | ChipScene, NeuralScene, TunnelScene, CoreScene (software 3D) + optional R3F | `remotion-starter/src/scenes/Scenes3D.tsx`, `lib/proj3d.ts` |
| `motion-components/` | HUD, radar, grids, particles, effects | `src/motion/*.tsx` |
| `transition-components/` | 24 seamless layer transitions + `TransitionLayer` | `src/transitions/library.tsx` |
| `typography-components/` | CharReveal, MaskReveal, SplitWords, Extruded3D, GlitchText, FragmentText, StatCounter, TerminalType | `src/typography/Typography.tsx` |
| `audio-components/` | beat envelopes/phase/energy helpers used for sync | `src/audio/sync.ts`, `src/lib/scene-context.tsx` |
