# TEJAX brand system
Machine-readable: `presets/tejax-brand.json` (code mirror: `src/lib/brand.ts`).

**Colours** - Pure black `#050505`, deep black `#0A0A0A`, TEJAX red `#FF3030`, white `#FFFFFF`; secondary metallic silver `#C9CDD2`, graphite `#1A1B1E`, grey `#6B6F76`, controlled red glow `rgba(255,48,48,.45)`. Red is an *accent* (headline last line, rules, core glows, data pulses) - never a flood fill. No rainbow, no extra neon, no stock "AI brain" imagery.

**Look** - premium tech editorial: bold uppercase display type (weight 900), mono kickers (uppercase, wide tracking), generous negative space, thin silver HUD lines, depth via layers (background / midground / foreground), vignette + restrained film grain.

**Logo** - a signature, not a watermark: 30 px tracked wordmark with a red square, top-left inside the safe area, appears after 1.6 s, hidden during the outro. The outro is the full lock-up: red particles assemble into TEJAX, red rule, `PRECISION MOTION`, `TEJAX STUDIO` (+ handle only if the user supplies one).

**Safe area (1080x1920)** - top 250, bottom 380, left 72, right 130 px (configurable in `project.meta.safeArea`). Keep headlines/kickers/labels inside; decorative lines may bleed.

**Don'ts** - static slideshows, repeated zoom as a transition, the same particle background in every scene, long paragraphs, text under Instagram UI.
