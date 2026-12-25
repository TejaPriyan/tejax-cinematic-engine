# Motion design principles
1. **Intent**: every scene answers "what does the viewer learn/feel here?" (see storytelling).
2. **Hierarchy**: one hero element per moment (headline OR 3D object OR stat); others support at lower contrast.
3. **Depth**: foreground (text/HUD), midground (hero object), background (grid/dust/backdrop). Move layers at different speeds (parallax).
4. **Easing**: expo-out for arrivals, cubic in-out for camera moves, no linear motion except mechanical scans. Overshoot sparingly.
5. **Rhythm**: reveals on strong beats; secondary motion on weak beats; silence = stillness. Never animate everything on every beat.
6. **Continuity**: carry a shape/colour/light/camera direction across each cut (see transition-library). No fade-to-black unless justified.
7. **Variation**: do not reuse the same background, particle mode, text animation or transition in adjacent scenes.
8. **Readability first**: effects (glitch, bloom, blur) never reduce legibility of the hero text for more than ~0.3 s.
9. **Determinism**: no `Math.random()` in components - use `lib/rand.ts` seeded RNG so every frame is reproducible (required for parallel rendering).
10. **Performance**: 1-2 particle layers per scene, <= 1,700 particles, SVG filters only during transitions.
