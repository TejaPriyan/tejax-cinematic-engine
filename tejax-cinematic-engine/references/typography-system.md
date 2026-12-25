# Typography system
Presets: `presets/typography.json`. Components: `src/typography/Typography.tsx`.
`fitFont(text, maxWidth, maxSize)` sizes bold caps (~0.68 em per glyph). Components: `CharReveal` (rise/blur/flip), `MaskReveal`, `SplitWords` (kinetic wipe), `Extruded3D`, `GlitchText`, `FragmentText` (fragmentation/collapse), `StatCounter`, `TerminalType`. Fonts: system stack (Inter if installed). Offline-safe; to use Inter via Google Fonts add `@remotion/google-fonts` and `delayRender`-safe loading (needs network at render).
Rules: headline <= 3 lines; last line red when multi-line; kicker mono 28 px; labels >= 24 px; reveals on beats; min contrast white-on-black; never place text outside the safe area. Verify clipping by viewing frames - `validate_project.py` only estimates widths.
