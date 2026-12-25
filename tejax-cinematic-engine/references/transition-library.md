# Transition library
Authoritative list: `presets/transitions.json` (81 entries, each with start/end state, direction, easing, camera, motion blur, continuity, **status**). Implementation: `templates/remotion-starter/src/transitions/library.tsx`.

**Mechanics** - Outgoing and incoming scenes are rendered simultaneously for the overlap window (`transitionOut.duration`, typically 1 beat = 0.4-0.8 s). Each transition is a function `(p, role, ctx) -> {style, overlay, defs}`; the incoming layer sits on top. Contract: p=0 incoming hidden; p=1 incoming covers the frame. Timeline: `next.start = start + duration - overlap`, and the overlap should END on a strong beat.

**Status legend** - implemented (53 layer transitions + kinetic/split-flap/scale-slam typography + editorial Bento/Kinetic/Split/Footage scene templates), approximated (2D stand-ins: dolly-zoom, liquid-metal, particle-front), alias (5 aliases: rotational-camera, distortion-displacement, digital-interference, motion-blur, metal-to-interface), scene-level (NeuralScene sphere->network, TimelineScene waveform->timeline, OutroScene particles->logo), planned (NOT implemented: text-to-particle, object-to-text, shape-morph, metallic-sphere, typography-rotation, giant-word-to-object, data-to-architecture). Do not promise planned items; propose an implemented alternative.

**Editorial, Wrapping & Seamless Pack** -
- `torus-wrap`, `cylinder-wrap`, `box-fold-wrap`, `polar-vortex-wrap`, `temporal-slit-scan`
- `ribbon-wrap`, `glyph-portal`, `wireframe-handoff` (alias `metal-to-interface`), `loop-seam`
- `curtain-wrap`, `bento-morph`, `page-turn`, `zoom-blur-swap`, `mask-pillar-wrap`, `liquid-glass-wipe`
- **Next-Gen & Wrapping Additions**: `ink-bleed`, `cloth-unfold`, `shatter-reassemble`, `dof-rack`, `horizontal-blinds`, `radial-iris`, `glitch-datamosh`, `gravity-drop`, `card-flip-3d`, `seamless-morph`, `infinite-scroll-wrap`, `mobius-wrap`, `parallax-tunnel-wrap`, `circular-pan-wrap`

**Adding one** - `reg({id, ease, fn})` in `library.tsx`; add a row to `transitions.json` (all fields); `tests/test_transitions.py` checks the registry matches the presets.
