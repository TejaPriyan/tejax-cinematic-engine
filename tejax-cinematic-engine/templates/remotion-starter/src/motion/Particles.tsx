import React, { useMemo } from 'react';
import { useVideoConfig } from 'remotion';
import { Canvas2D } from '../lib/Canvas2D';
import { BRAND } from '../lib/brand';
import { clamp, easeInOutCubic } from '../lib/easing';
import { rng } from '../lib/rand';

export type ParticleMode = 'dust' | 'flow' | 'explosion' | 'assemble' | 'network';
type Pt = { x: number; y: number };

/** Sample points that fill glyph pixels of `text` (for particle text / logo assembly). Browser-only. */
export function sampleTextPoints(text: string, w: number, h: number, fontPx: number, cy: number, step = 7, seed = 11): Pt[] {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return [];
  ctx.fillStyle = '#fff';
  ctx.font = `900 ${fontPx}px ${BRAND.font.display}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, cy);
  const d = ctx.getImageData(0, 0, w, h).data;
  const pts: Pt[] = [];
  for (let y = 0; y < h; y += step) for (let x = 0; x < w; x += step) if (d[(y * w + x) * 4 + 3] > 128) pts.push({ x, y });
  const R = rng(seed);
  for (let i = pts.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1));[pts[i], pts[j]] = [pts[j], pts[i]]; }
  return pts;
}

const pick = (c: number, base: string, ink: string = BRAND.white) => (c < 0.12 ? ink : c < 0.55 ? base : BRAND.silver);

/** Procedural particles: every position is an analytic function of time (no simulation state -> seekable). */
export const Particles: React.FC<{
  mode: ParticleMode; count?: number; seed?: number; color?: string; ink?: string; size?: number; opacity?: number; speed?: number;
  origin?: Pt; targets?: Pt[]; startFrame?: number; duration?: number; additive?: boolean;
}> = ({ mode, count = 120, seed = 1, color = BRAND.red, ink = BRAND.white, size = 3, opacity = 1, speed = 1, origin, targets, startFrame = 0, duration = 36, additive = true }) => {
  const { width: W, height: H, fps } = useVideoConfig();
  const P = useMemo(() => {
    const R = rng(seed * 7919);
    return Array.from({ length: count }, () => ({ a: R(), b: R(), c: R(), d: R(), e: R(), f: R() }));
  }, [seed, count]);
  return (
    <Canvas2D
      width={W}
      height={H}
      draw={(ctx, frame) => {
        const t = (frame - startFrame) / fps;
        if (additive) ctx.globalCompositeOperation = 'lighter';
        const o = origin ?? { x: W / 2, y: H / 2 };
        if (mode === 'dust') {
          P.forEach((p) => {
            const d = 0.25 + p.c * 0.75;
            const x = (((p.a * W + t * speed * (6 + 30 * d) * (p.d > 0.5 ? 1 : -1)) % W) + W) % W;
            const y = (((p.b * H - t * speed * (10 + 26 * d) + Math.sin(t * 0.7 + p.e * 6) * 18 * d) % H) + H) % H;
            ctx.globalAlpha = opacity * (0.18 + 0.6 * d) * (0.65 + 0.35 * Math.sin(t * 2 + p.f * 9));
            ctx.fillStyle = pick(p.e, color, ink);
            ctx.beginPath(); ctx.arc(x, y, size * d, 0, Math.PI * 2); ctx.fill();
          });
        } else if (mode === 'flow') {
          const pos = (p: (typeof P)[number], tt: number): Pt => {
            const bx = p.a * W, by = p.b * H, A = 90 + 260 * p.c;
            return {
              x: bx + Math.sin(tt * 0.8 * speed + by * 0.006 + p.e * 6) * A + Math.cos(tt * 0.5 + bx * 0.004) * A * 0.4,
              y: by + Math.cos(tt * 0.7 * speed + bx * 0.005 + p.f * 6) * A - tt * 20 * speed,
            };
          };
          P.forEach((p) => {
            const a = pos(p, t), b = pos(p, t - 0.14);
            ctx.globalAlpha = opacity * (0.25 + 0.6 * p.d);
            ctx.strokeStyle = pick(p.e, color, ink);
            ctx.lineWidth = size * (0.5 + p.c);
            ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(a.x, a.y); ctx.stroke();
          });
        } else if (mode === 'explosion') {
          if (t < 0) return;
          P.forEach((p) => {
            const ang = p.a * Math.PI * 2, v = (180 + p.b * 1500) * speed, k = 2.4;
            const life = 0.7 + p.c * 1.4;
            if (t > life) return;
            const at = (tt: number): Pt => {
              const dist = (v * (1 - Math.exp(-k * tt))) / k;
              return { x: o.x + Math.cos(ang) * dist, y: o.y + Math.sin(ang) * dist + 260 * tt * tt * p.d };
            };
            const a = at(t), b = at(Math.max(0, t - 0.05));
            ctx.globalAlpha = opacity * Math.pow(1 - t / life, 1.4);
            ctx.strokeStyle = pick(p.e, color, ink);
            ctx.lineWidth = size * (0.6 + p.f);
            ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(a.x, a.y); ctx.stroke();
          });
        } else if (mode === 'assemble') {
          if (t < 0 || !targets || !targets.length) return;
          P.forEach((p, i) => {
            const tg = targets[i % targets.length];
            const sx = o.x + (p.a - 0.5) * W * 1.6, sy = o.y + (p.b - 0.5) * H * 1.2;
            const k = easeInOutCubic(clamp((t - p.c * 0.45) / (duration / fps)));
            const jit = (1 - k) * 40;
            const x = sx + (tg.x - sx) * k + Math.sin(t * 9 + p.d * 20) * jit;
            const y = sy + (tg.y - sy) * k + Math.cos(t * 8 + p.e * 20) * jit;
            ctx.globalAlpha = opacity * (0.35 + 0.65 * k);
            ctx.fillStyle = k > 0.97 ? (p.e < 0.5 ? ink : color) : color;
            ctx.beginPath(); ctx.arc(x, y, size * (0.7 + 0.5 * p.f), 0, Math.PI * 2); ctx.fill();
          });
        } else if (mode === 'network') {
          const pts = P.map((p) => ({
            x: (((p.a * W + Math.sin(t * 0.4 + p.e * 6) * 70 + t * 10 * speed) % W) + W) % W,
            y: (((p.b * H + Math.cos(t * 0.35 + p.f * 6) * 70) % H) + H) % H,
          }));
          ctx.lineWidth = 1.5;
          for (let i = 0; i < pts.length; i++) {
            for (let j = i + 1; j < pts.length; j++) {
              const d = Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y);
              if (d < 240) {
                ctx.globalAlpha = opacity * (1 - d / 240) * 0.55;
                ctx.strokeStyle = BRAND.silver;
                ctx.beginPath(); ctx.moveTo(pts[i].x, pts[i].y); ctx.lineTo(pts[j].x, pts[j].y); ctx.stroke();
              }
            }
          }
          pts.forEach((q, i) => {
            ctx.globalAlpha = opacity;
            ctx.fillStyle = P[i].c > 0.8 ? color : BRAND.white;
            ctx.beginPath(); ctx.arc(q.x, q.y, size * (0.6 + P[i].d), 0, Math.PI * 2); ctx.fill();
          });
        }
      }}
    />
  );
};
