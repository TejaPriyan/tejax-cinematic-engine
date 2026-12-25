import React, { useMemo } from 'react';
import { useCurrentFrame, useVideoConfig } from 'remotion';
import { BRAND, rgba } from '../lib/brand';
import { easeOutExpo, pf } from '../lib/easing';
import { rng } from '../lib/rand';
import { monoStyle } from '../typography/Typography';

/** Corner brackets that draw themselves - frames the safe area */
export const CornerBrackets: React.FC<{ left: number; top: number; right: number; bottom: number; size?: number; startFrame?: number; color?: string }> = ({
  left, top, right, bottom, size = 54, startFrame = 0, color = BRAND.silver,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = easeOutExpo(pf(frame, startFrame, (18 * fps) / 30));
  const L = size * p;
  const s = { position: 'absolute' as const, width: size, height: size };
  const b = `2px solid ${color}`;
  return (
    <>
      <div style={{ ...s, left, top, borderTop: b, borderLeft: b, width: L, height: L, opacity: 0.7 }} />
      <div style={{ ...s, right, top, borderTop: b, borderRight: b, width: L, height: L, opacity: 0.7 }} />
      <div style={{ ...s, left, bottom, borderBottom: b, borderLeft: b, width: L, height: L, opacity: 0.7 }} />
      <div style={{ ...s, right, bottom, borderBottom: b, borderRight: b, width: L, height: L, opacity: 0.7 }} />
    </>
  );
};

/** Circular radar with sweeping wedge and blips that light up when swept */
export const RadarHUD: React.FC<{ size: number; color?: string; speed?: number; seed?: number; blips?: number; opacity?: number }> = ({
  size, color = BRAND.red, speed = 0.5, seed = 3, blips = 7, opacity = 1,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const ang = ((frame / fps) * speed * 360) % 360;
  const r = size / 2;
  const pts = useMemo(() => {
    const R = rng(seed);
    return Array.from({ length: blips }, () => ({ a: R() * 360, d: 0.22 + R() * 0.7 }));
  }, [seed, blips]);
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ opacity }}>
      {[1, 0.75, 0.5, 0.25].map((f) => (
        <circle key={f} cx={r} cy={r} r={r * f * 0.98} fill="none" stroke={BRAND.silver} strokeOpacity={0.28} strokeWidth={1.5} />
      ))}
      <line x1={r} y1={4} x2={r} y2={size - 4} stroke={BRAND.silver} strokeOpacity={0.2} />
      <line x1={4} y1={r} x2={size - 4} y2={r} stroke={BRAND.silver} strokeOpacity={0.2} />
      {Array.from({ length: 36 }, (_, i) => {
        const a = (i / 36) * Math.PI * 2;
        return <line key={i} x1={r + Math.sin(a) * r * 0.98} y1={r - Math.cos(a) * r * 0.98} x2={r + Math.sin(a) * r * (i % 3 ? 0.94 : 0.9)} y2={r - Math.cos(a) * r * (i % 3 ? 0.94 : 0.9)} stroke={BRAND.silver} strokeOpacity={0.4} />;
      })}
      <g transform={`rotate(${ang} ${r} ${r})`}>
        <path d={`M${r} ${r} L${r} 2 A${r - 2} ${r - 2} 0 0 0 ${r - Math.sin(0.7) * (r - 2)} ${r - Math.cos(0.7) * (r - 2)} Z`} fill={color} fillOpacity={0.22} />
        <line x1={r} y1={r} x2={r} y2={2} stroke={color} strokeWidth={2.5} />
      </g>
      {pts.map((b, i) => {
        const diff = (((ang - b.a) % 360) + 360) % 360;
        const br = Math.exp(-diff / 70);
        return <circle key={i} cx={r + Math.sin((b.a * Math.PI) / 180) * b.d * r} cy={r - Math.cos((b.a * Math.PI) / 180) * b.d * r} r={4 + br * 5} fill={color} fillOpacity={0.15 + br * 0.85} />;
      })}
    </svg>
  );
};

/** Perspective floor grid that scrolls toward the camera */
export const AnimatedGrid: React.FC<{ w: number; h: number; horizon: number; opacity?: number; speed?: number; color?: string }> = ({
  w, h, horizon, opacity = 0.5, speed = 0.35, color = BRAND.silver,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = (frame / fps) * speed;
  const rows = 16;
  return (
    <svg width={w} height={h} style={{ position: 'absolute', left: 0, top: 0, opacity }}>
      {Array.from({ length: 25 }, (_, k) => {
        const i = k - 12;
        return <line key={'v' + k} x1={w / 2 + i * w * 0.014} y1={horizon} x2={w / 2 + i * w * 0.2} y2={h} stroke={color} strokeOpacity={0.35} strokeWidth={1.5} />;
      })}
      {Array.from({ length: rows }, (_, k) => {
        const u = (k + (t % 1)) / rows;
        const y = horizon + (h - horizon) * Math.pow(u, 2.3);
        return <line key={'h' + k} x1={0} y1={y} x2={w} y2={y} stroke={color} strokeOpacity={0.45 * u} strokeWidth={1.5} />;
      })}
      <rect x={0} y={horizon - 2} width={w} height={2} fill={BRAND.red} fillOpacity={0.7} />
    </svg>
  );
};

/** Typed-in key/value data readout (mono) */
export const DataReadout: React.FC<{ lines: string[]; startFrame: number; size?: number; stagger?: number; color?: string }> = ({
  lines, startFrame, size = 24, stagger = 6, color = BRAND.silver,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const step = (stagger * fps) / 30;
  const span = (10 * fps) / 30;
  return (
    <div style={{ ...monoStyle, fontSize: size, lineHeight: 1.7, color, letterSpacing: '0.12em' }}>
      {lines.map((ln, i) => {
        const p = pf(frame, startFrame + i * step, span);
        const n = Math.ceil(ln.length * p);
        return (
          <div key={i} style={{ opacity: p > 0 ? 1 : 0 }}>
            <span style={{ color: BRAND.red }}>▸ </span>
            {ln.slice(0, n)}
          </div>
        );
      })}
    </div>
  );
};

/** Annotation: dot at (x,y), leader line, mono label - anchored to a 3D-projected point */
export const TechLabel: React.FC<{ x: number; y: number; dx: number; dy: number; text: string; startFrame: number; size?: number; opacity?: number; align?: 'left' | 'right' }> = ({
  x, y, dx, dy, text, startFrame, size = 24, opacity = 1, align = 'right',
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = easeOutExpo(pf(frame, startFrame, (16 * fps) / 30));
  const ex = x + dx * p, ey = y + dy * p;
  const tail = (align === 'right' ? 1 : -1) * 70 * p;
  return (
    <svg width="100%" height="100%" style={{ position: 'absolute', left: 0, top: 0, opacity: opacity * (p > 0 ? 1 : 0), overflow: 'visible' }}>
      <circle cx={x} cy={y} r={7} fill="none" stroke={BRAND.red} strokeWidth={2.5} />
      <circle cx={x} cy={y} r={2.5} fill={BRAND.red} />
      <polyline points={`${x},${y} ${ex},${ey} ${ex + tail},${ey}`} fill="none" stroke={BRAND.white} strokeOpacity={0.85} strokeWidth={2} />
      <text
        x={ex + tail + (align === 'right' ? 12 : -12)} y={ey + size * 0.35}
        textAnchor={align === 'right' ? 'start' : 'end'}
        style={{ fontFamily: BRAND.font.mono, fontSize: size, letterSpacing: '0.12em', fill: BRAND.white, fontWeight: 600 }}
      >
        {text.slice(0, Math.ceil(text.length * p))}
      </text>
    </svg>
  );
};

export const HudBar: React.FC<{ label: string; value: number; width: number; startFrame: number; right?: string }> = ({ label, value, width, startFrame, right }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = easeOutExpo(pf(frame, startFrame, fps));
  return (
    <div style={{ width }}>
      <div style={{ ...monoStyle, fontSize: 22, display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
        <span>{label}</span><span style={{ color: BRAND.red }}>{right}</span>
      </div>
      <div style={{ height: 6, background: rgba(BRAND.silver, 0.18) }}>
        <div style={{ height: 6, width: `${value * p * 100}%`, background: BRAND.red, boxShadow: `0 0 18px ${BRAND.redGlow}` }} />
      </div>
    </div>
  );
};
