# 3D visual design
**Engine** - default: software perspective projection (`lib/proj3d.ts`): `lookAt` cameras, near-plane polygon clipping, painter's-algorithm shaded boxes, wireframes, point clouds drawn on a deterministic canvas (`lib/Canvas2D.tsx`). Why: renders on any machine (no GPU/WebGL), identical every frame, no heavy deps.
**Upgrade path** - for real lighting/materials/shaders use React Three Fiber + `@remotion/three` (`templates/3d-scenes/r3f-optional/`, requires WebGL: render with `--gl=angle` or on a GPU machine). Not exercised by the acceptance test.

**Scene templates** (`src/scenes/Scenes3D.tsx`): ChipScene (AI processor: plate, traces with data pulses, pins, heat spreader, glowing die, orbit + dive), NeuralScene (150 nodes sphere->layered network, beat-triggered activation wave), TunnelScene (beat-phase locked dolly through rings with typography planes), CoreScene (energy core: 3 rings, wire sphere, glow, shockwaves, burst particles). Not yet built: holographic interface, laboratory, particle universe, floating data architecture, product showcase (planned, see v2).

**Every scene supports**: camera path (function of progress), lighting (LIGHT vector), colour theme (brand), background (`SceneBackdrop`), animation timeline (frame based), particle density (`spec.density`/component props), scale, transition out (via project.json).
**Composition** - hero object upper-middle (y = 0.40-0.44 of height), text in the lower safe area, labels projected from 3D anchors (`TechLabel`).
