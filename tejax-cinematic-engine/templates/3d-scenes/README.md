# 3D scenes
Production scenes (tested, rendered in the acceptance reel): `../remotion-starter/src/scenes/Scenes3D.tsx`
- `ChipScene` AI processor reveal + camera dive - `NeuralScene` sphere -> network - `TunnelScene` typography tunnel - `CoreScene` energy core
Engine: `../remotion-starter/src/lib/proj3d.ts` (software projection, no WebGL).

`r3f-optional/` contains a React Three Fiber scene (GPU/WebGL) for projects that need real lighting/materials. **It is a template that was NOT exercised in this build's test run** (the sandbox has no GPU). Install: `npm i three @react-three/fiber @remotion/three@4.0.546` and render with `--gl=angle` (or on a GPU machine).
Planned scenes (not built): holographic interface, technology laboratory, particle universe, floating data architecture, product showcase, infinite geometric environment.
