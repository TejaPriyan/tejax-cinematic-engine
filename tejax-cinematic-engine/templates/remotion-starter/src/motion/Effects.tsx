import React from 'react';
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
import { Canvas2D } from '../lib/Canvas2D';
import { rng } from '../lib/rand';
import { BRAND } from '../lib/brand';
import type { ColorGrade } from '../lib/types';

export const Vignette: React.FC<{ strength?: number; light?: boolean }> = ({ strength = 0.55, light = false }) => (
  <AbsoluteFill
    style={{
      background: light
        ? 'radial-gradient(ellipse at 50% 45%, rgba(255,255,255,0) 58%, rgba(5,5,5,0.08) 100%)'
        : `radial-gradient(ellipse at 50% 45%, rgba(0,0,0,0) 45%, rgba(0,0,0,${strength}) 100%)`,
      pointerEvents: 'none',
    }}
  />
);

/** Animated film grain: cached deterministic noise tile shifted cleanly per frame */
export const FilmGrain: React.FC<{ opacity?: number; light?: boolean }> = ({ opacity = 0.09, light = false }) => {
  const { width, height, fps } = useVideoConfig();
  const gw = Math.round(width / 3), gh = Math.round(height / 3);
  const tile = React.useMemo(() => {
    if (typeof document === 'undefined') return null;
    const S = 192;
    const c = document.createElement('canvas');
    c.width = S; c.height = S;
    const g = c.getContext('2d');
    if (!g) return null;
    const R = rng(7331);
    const img = g.createImageData(S, S);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = light ? 225 - R() * 80 : R() * 255;
      img.data[i] = v; img.data[i + 1] = v; img.data[i + 2] = v; img.data[i + 3] = R() * 90;
    }
    g.putImageData(img, 0, 0);
    return c;
  }, [light]);
  return (
    <Canvas2D
      width={gw}
      height={gh}
      displayWidth={width}
      displayHeight={height}
      useDpr={false}
      style={{ opacity, mixBlendMode: light ? 'multiply' : 'screen', pointerEvents: 'none' }}
      draw={(ctx, frame) => {
        if (!tile) return;
        const f30 = Math.floor((frame * 30) / fps);
        const pat = ctx.createPattern(tile, 'repeat');
        if (!pat) return;
        const ox = -((f30 * 53) % 192);
        const oy = -((f30 * 97) % 192);
        ctx.save();
        ctx.translate(ox, oy);
        ctx.fillStyle = pat;
        ctx.fillRect(-ox, -oy, gw, gh);
        ctx.restore();
      }}
    />
  );
};

export const Scanlines: React.FC<{ opacity?: number }> = ({ opacity = 0.12 }) => (
  <AbsoluteFill style={{ background: 'repeating-linear-gradient(0deg, rgba(255,255,255,0.5) 0px, rgba(255,255,255,0.5) 1px, transparent 1px, transparent 4px)', opacity, mixBlendMode: 'overlay', pointerEvents: 'none' }} />
);

export const Flash: React.FC<{ opacity: number; color?: string }> = ({ opacity, color = BRAND.white }) => (
  <AbsoluteFill style={{ background: color, opacity: Math.max(0, Math.min(1, opacity)), pointerEvents: 'none' }} />
);

/** Controlled red light leak, e.g. along one edge */
export const LightLeak: React.FC<{ opacity: number; x?: number; y?: number }> = ({ opacity, x = 100, y = 20 }) => (
  <AbsoluteFill style={{ background: `radial-gradient(ellipse at ${x}% ${y}%, rgba(255,48,48,0.55), rgba(255,48,48,0) 55%)`, opacity, mixBlendMode: 'screen', pointerEvents: 'none' }} />
);

/** Organic gradient mesh background subtly reacting to audio energy */
export const SceneBackdrop: React.FC<{
  glow?: number; x?: number; y?: number; light?: boolean; energy?: number;
}> = ({ glow = 0.12, x = 50, y = 40, light = false, energy = 0 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = (frame / fps) * 0.85;
  const ax = x + Math.sin(t) * 8;
  const ay = y + Math.cos(t * 0.8) * 7;
  const bx = (100 - x) + Math.cos(t * 0.7) * 9;
  const by = (100 - y) + Math.sin(t * 0.6) * 8;
  const gA = glow + energy * (light ? 0.05 : 0.08);
  return (
    <AbsoluteFill
      style={{
        backgroundColor: light ? '#FAFAFC' : BRAND.black,
        backgroundImage: light
          ? [
              `radial-gradient(ellipse at ${ax}% ${ay}%, rgba(255,48,48,${(gA * 0.52).toFixed(3)}), rgba(250,250,252,0) 60%)`,
              `radial-gradient(ellipse at ${bx}% ${by}%, rgba(20,24,32,${(0.045 + energy * 0.025).toFixed(3)}), rgba(250,250,252,0) 58%)`,
            ].join(',')
          : [
              `radial-gradient(ellipse at ${ax}% ${ay}%, rgba(255,48,48,${gA.toFixed(3)}), rgba(5,5,5,0) 58%)`,
              `radial-gradient(ellipse at ${bx}% ${by}%, rgba(201,205,210,${(0.06 + energy * 0.04).toFixed(3)}), rgba(5,5,5,0) 55%)`,
            ].join(','),
      }}
    />
  );
};

/** Subtle editorial spotlight mask following active focal coordinates */
export const SpotlightMask: React.FC<{ x?: number; y?: number; light?: boolean; strength?: number }> = ({
  x = 50, y = 50, light = false, strength = 0.18,
}) => (
  <AbsoluteFill
    style={{
      background: light
        ? `radial-gradient(circle at ${x}% ${y}%, rgba(255,255,255,0) 32%, rgba(5,5,5,${(strength * 0.35).toFixed(3)}) 100%)`
        : `radial-gradient(circle at ${x}% ${y}%, rgba(255,48,48,0.06) 10%, rgba(0,0,0,0) 45%, rgba(0,0,0,${strength.toFixed(3)}) 100%)`,
      pointerEvents: 'none',
    }}
  />
);

/** Crisp bottom reel progress indicator inside viewport edge */
export const ReelProgressBar: React.FC<{ progress: number; light?: boolean }> = ({ progress, light = false }) => (
  <div
    style={{
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      height: 5,
      background: light ? 'rgba(5,5,5,0.08)' : 'rgba(255,255,255,0.10)',
      pointerEvents: 'none',
    }}
  >
    <div
      style={{
        height: '100%',
        width: `${Math.max(0, Math.min(100, progress * 100))}%`,
        background: BRAND.red,
        boxShadow: `0 0 12px ${BRAND.redGlow}`,
      }}
    />
  </div>
);

export function colorGradeFilter(grade?: ColorGrade): string | undefined {
  switch (grade) {
    case 'warm-editorial':
      return 'contrast(1.04) saturate(1.08) sepia(0.08)';
    case 'cool-tech':
      return 'contrast(1.06) saturate(0.92) hue-rotate(-6deg)';
    case 'obsidian-contrast':
      return 'contrast(1.12) brightness(0.98) saturate(1.06)';
    default:
      return undefined;
  }
}
