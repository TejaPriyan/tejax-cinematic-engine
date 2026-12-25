import React from 'react';
import {AbsoluteFill, useCurrentFrame, useVideoConfig} from 'remotion';
import {BRAND} from '../lib/brand';
import {Canvas2D} from '../lib/Canvas2D';
import {clamp, easeInCubic, easeInExpo, easeInOutCubic, easeInOutQuart, easeOutCubic, lerp, linear} from '../lib/easing';
import {rng} from '../lib/rand';

/**
 * TEJAX transition library.
 * A transition is NOT a crossfade: the outgoing scene ("out") and incoming scene ("in") are two live layers
 * rendered simultaneously during the overlap window. Each transition returns CSS style / SVG defs / overlay
 * for a layer as a function of eased progress p (0 -> 1). The incoming layer is always above the outgoing one.
 * Contract: at p=0 the incoming layer is fully hidden; at p=1 it fully covers the frame.
 */
export type TCtx = {w: number; h: number; seed: number; word?: string; frame: number; uid: string};
export type TOut = {style?: React.CSSProperties; overlay?: React.ReactNode; defs?: React.ReactNode};
export type TDef = {id: string; ease: (x: number) => number; fn: (p: number, role: 'in' | 'out', c: TCtx) => TOut};

const diag = (c: TCtx) => Math.hypot(c.w, c.h);
const bell = (p: number) => Math.sin(Math.PI * p);

const SvgDefs: React.FC<{children: React.ReactNode}> = ({children}) => (
  <svg width={0} height={0} style={{position: 'absolute'}}><defs>{children}</defs></svg>
);

// Brand-safe chromatic split: neutral (grayscale) image + a red ghost offset. No green/blue fringes (TEJAX = black/red/white).
const rgbFilter = (id: string, a: number) => (
  <SvgDefs>
    <filter id={id} x="-5%" y="-5%" width="110%" height="110%" colorInterpolationFilters="sRGB">
      <feColorMatrix in="SourceGraphic" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="r" />
      <feOffset in="r" dx={-a} dy={0} result="r2" />
      <feColorMatrix in="SourceGraphic" type="saturate" values="0" result="gray" />
      <feOffset in="gray" dx={a * 0.5} dy={0} result="g2" />
      <feBlend in="r2" in2="g2" mode="screen" />
    </filter>
  </SvgDefs>
);
const motionBlur = (id: string, sx: number, sy: number) => (
  <SvgDefs>
    <filter id={id} x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation={`${Math.max(0, sx)} ${Math.max(0, sy)}`} />
    </filter>
  </SvgDefs>
);
void motionBlur;
const cssBlur = (sx: number, sy = 0) => `blur(${Math.min(16, Math.hypot(sx, sy) * 0.38).toFixed(1)}px)`;
const circleClip = (r: number, x = '50%', y = '50%') => `circle(${Math.max(0, r)}px at ${x} ${y})`;

const Ring: React.FC<{c: TCtx; r: number; opacity?: number; dashed?: boolean; rot?: number; width?: number; color?: string}> = ({c, r, opacity = 1, dashed, rot = 0, width = 4, color = BRAND.red}) => (
  <svg width={c.w} height={c.h} style={{position: 'absolute', left: 0, top: 0, opacity, overflow: 'visible'}}>
    <circle
      cx={c.w / 2} cy={c.h / 2} r={Math.max(1, r)} fill="none" stroke={color} strokeWidth={width}
      strokeDasharray={dashed ? '26 14' : undefined}
      transform={`rotate(${rot} ${c.w / 2} ${c.h / 2})`}
      style={{filter: `drop-shadow(0 0 14px ${BRAND.redGlow})`}}
    />
  </svg>
);

const FrontParticles: React.FC<{p: number; c: TCtx}> = ({p, c}) => (
  <Canvas2D
    width={c.w}
    height={c.h}
    draw={(ctx) => {
      const R = rng(c.seed);
      const front = p * diag(c) * 0.5;
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 420; i++) {
        const a = R() * Math.PI * 2, o = (R() - 0.35) * 160, v = R() * 140 + 20, k = R();
        const r = front + o + v * p * 0.8;
        const x = c.w / 2 + Math.cos(a) * r, y = c.h / 2 + Math.sin(a) * r;
        ctx.globalAlpha = clamp(1 - Math.abs(o) / 170) * bell(p) * 0.95;
        ctx.fillStyle = k < 0.25 ? BRAND.white : BRAND.red;
        ctx.beginPath(); ctx.arc(x, y, 1.5 + k * 3.5, 0, Math.PI * 2); ctx.fill();
      }
    }}
  />
);

const WordTunnel: React.FC<{p: number; c: TCtx}> = ({p, c}) => {
  const word = (c.word ?? 'TEJAX').toUpperCase();
  const size = Math.min(c.w * 0.26, (c.w * 0.8) / (word.length * 0.68));
  return (
    <AbsoluteFill style={{alignItems: 'center', justifyContent: 'center', overflow: 'hidden'}}>
      {Array.from({length: 6}, (_, k) => {
        const u = (k + p * 1.0) / 6;
        const s = Math.pow(u, 2.6) * 14 + 0.05;
        return (
          <div
            key={k}
            style={{
              position: 'absolute', fontFamily: BRAND.font.display, fontWeight: 900, fontSize: size, whiteSpace: 'pre',
              color: 'transparent', WebkitTextStroke: `${Math.max(1.5, 3 / Math.sqrt(s))}px ${k % 2 ? BRAND.red : BRAND.white}`,
              transform: `scale(${s})`, opacity: clamp(u * 3) * clamp((1 - u) * 3) * 0.95,
            }}
          >
            {word}
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

const wipePoly = (x: number, c: TCtx, skew: number) =>
  `polygon(0px 0px, ${x}px 0px, ${x - skew}px ${c.h}px, 0px ${c.h}px)`;

export const TRANSITIONS: Record<string, TDef> = {};
const reg = (d: TDef) => { TRANSITIONS[d.id] = d; };

/* ---------------- Camera transitions ---------------- */
reg({id: 'whip-pan', ease: easeInOutQuart, fn: (p, role, c) => {
  const x = role === 'out' ? -p * c.w : (1 - p) * c.w;
  return {style: {transform: `translateX(${x}px)`, filter: cssBlur(bell(p) * 32, 0)}};
}});
reg({id: 'whip-pan-up', ease: easeInOutQuart, fn: (p, role, c) => {
  const y = role === 'out' ? -p * c.h : (1 - p) * c.h;
  return {style: {transform: `translateY(${y}px)`, filter: cssBlur(0, bell(p) * 34)}};
}});
reg({id: 'push-in', ease: easeInOutCubic, fn: (p, role, c) => {
  if (role === 'out') return {style: {transform: `scale(${Math.exp(p * Math.log(9))})`, filter: `blur(${p * 7}px)`}};
  return {
    style: {clipPath: circleClip(Math.pow(p, 1.15) * diag(c) * 0.55), transform: `scale(${lerp(0.4, 1, p)})`},
    overlay: <Ring c={c} r={Math.pow(p, 1.15) * diag(c) * 0.55 * lerp(0.4, 1, p)} opacity={bell(p) * 0.9} />,
  };
}});
reg({id: 'pull-out', ease: easeInOutCubic, fn: (p, role, c) => {
  if (role === 'out') return {style: {transform: `scale(${lerp(1, 0.5, p)})`, filter: `blur(${p * 5}px) brightness(${1 - p * 0.5})`}};
  return {style: {clipPath: circleClip(p * diag(c) * 0.55), transform: `scale(${lerp(2.6, 1, p)})`}, overlay: <Ring c={c} r={p * diag(c) * 0.55} opacity={bell(p) * 0.8} width={3} color={BRAND.white} />};
}});
reg({id: 'camera-roll', ease: easeInOutCubic, fn: (p, role, c) => {
  if (role === 'out') return {style: {transform: `rotate(${-p * 110}deg) scale(${1 + p * 1.4})`, filter: `blur(${bell(p) * 6}px)`}};
  return {style: {clipPath: circleClip(p * diag(c) * 0.58), transform: `rotate(${(1 - p) * 110}deg) scale(${1 + (1 - p) * 1.4})`}};
}});
reg({id: 'orbit', ease: easeInOutCubic, fn: (p, role, c) => {
  if (role === 'out') return {style: {transformOrigin: '100% 50%', transform: `perspective(2400px) translateX(${-p * c.w}px) rotateY(${-p * 90}deg)`, filter: `brightness(${1 - p * 0.6})`}};
  return {style: {transformOrigin: '0% 50%', transform: `perspective(2400px) translateX(${(1 - p) * c.w}px) rotateY(${(1 - p) * 90}deg)`}};
}});
reg({id: 'perspective-warp', ease: easeInOutCubic, fn: (p, role, c) => {
  if (role === 'out') return {style: {transformOrigin: '50% 0%', transform: `perspective(1500px) rotateX(${p * 62}deg) translateY(${-p * 30}%)`, filter: `brightness(${1 - p * 0.7})`}};
  return {style: {transformOrigin: '50% 100%', transform: `perspective(1500px) rotateX(${-(1 - p) * 62}deg) translateY(${(1 - p) * 100}%)`}};
}});
reg({id: 'parallax-slide', ease: easeInOutCubic, fn: (p, role, c) => {
  if (role === 'out') return {style: {transform: `translateX(${-p * c.w * 0.28}px) scale(${1 - p * 0.06})`, filter: `brightness(${1 - p * 0.65})`}};
  return {
    style: {transform: `translateX(${(1 - p) * c.w}px)`, boxShadow: `-40px 0 120px rgba(255,48,48,${0.35 * bell(p)})`},
    overlay: <div style={{position: 'absolute', left: (1 - p) * c.w, top: 0, width: 4, height: c.h, background: BRAND.red, opacity: bell(p), boxShadow: `0 0 40px ${BRAND.red}`}} />,
  };
}});
reg({id: 'dolly-zoom', ease: easeInOutCubic, fn: (p, role, c) => {
  // approximation: foreground pushes in while the incoming world opens from a center slit and settles back
  if (role === 'out') return {style: {transform: `scale(${1 + p * 0.9})`, filter: `blur(${p * 5}px)`}};
  return {style: {clipPath: `inset(0px ${(1 - p) * c.w * 0.5}px 0px ${(1 - p) * c.w * 0.5}px)`, transform: `scale(${lerp(1.3, 1, p)})`}};
}});
reg({id: 'match-motion', ease: easeInOutQuart, fn: (p, role, c) => {
  // environment whips vertically while a ring anchor keeps the SAME screen position (object continuity)
  const y = role === 'out' ? -p * c.h : (1 - p) * c.h;
  const cy = c.h * 0.44;
  const k = clamp(Math.min(p * 6, (1 - p) * 6));
  return {
    style: {transform: `translateY(${y}px)`, filter: cssBlur(0, bell(p) * 28)},
    overlay: (
      <svg width={c.w} height={c.h} style={{position: 'absolute', left: 0, top: 0, opacity: k, overflow: 'visible'}}>
        <circle cx={c.w / 2} cy={cy} r={170 + bell(p) * 30} fill="none" stroke={BRAND.white} strokeWidth={3} style={{filter: `drop-shadow(0 0 20px ${BRAND.redGlow})`}} />
        <circle cx={c.w / 2} cy={cy} r={120} fill="none" stroke={BRAND.red} strokeWidth={6} strokeDasharray="30 18" transform={`rotate(${p * 360} ${c.w / 2} ${cy})`} />
        <circle cx={c.w / 2} cy={cy} r={16} fill={BRAND.red} />
      </svg>
    ),
  };
}});

/* ---------------- Screen transitions ---------------- */
reg({id: 'directional-wipe', ease: easeInOutCubic, fn: (p, role, c) => {
  if (role === 'out') return {style: {transform: `translateX(${-p * c.w * 0.12}px)`, filter: `brightness(${1 - p * 0.5})`}};
  const skew = c.w * 0.32, x = lerp(0, c.w + skew, p);
  return {
    style: {clipPath: wipePoly(x, c, skew)},
    overlay: <svg width={c.w} height={c.h} style={{position: 'absolute', left: 0, top: 0}}><line x1={x - 60} y1={0} x2={x - skew - 60} y2={c.h} stroke={BRAND.red} strokeWidth={220} opacity={bell(p) * 0.2} /><line x1={x} y1={0} x2={x - skew} y2={c.h} stroke={BRAND.red} strokeWidth={8} opacity={bell(p)} style={{filter: `drop-shadow(0 0 24px ${BRAND.red})`}} /></svg>,
  };
}});
reg({id: 'radial-wipe', ease: easeInOutCubic, fn: (p, role, c) => {
  if (role === 'out') return {style: {filter: `brightness(${1 - p * 0.5})`}};
  return {style: {clipPath: circleClip(p * diag(c) * 0.65, '50%', '60%')}, overlay: <svg width={c.w} height={c.h} style={{position: 'absolute', left: 0, top: 0}}><circle cx={c.w / 2} cy={c.h * 0.6} r={Math.max(1, p * diag(c) * 0.65)} fill="none" stroke={BRAND.white} strokeWidth={3} opacity={bell(p)} /></svg>};
}});
reg({id: 'liquid', ease: easeInOutCubic, fn: (p, role, c) => {
  const id = `liq-${c.uid}`;
  const sc = bell(p) * 280;
  const defs = (
    <SvgDefs>
      <filter id={id} x="-10%" y="-10%" width="120%" height="120%">
        <feTurbulence type="fractalNoise" baseFrequency={`${0.006 + p * 0.004} ${0.014}`} numOctaves={2} seed={c.seed % 50} result="n" />
        <feDisplacementMap in="SourceGraphic" in2="n" scale={sc} xChannelSelector="R" yChannelSelector="G" />
      </filter>
    </SvgDefs>
  );
  if (role === 'out') return {defs, style: {filter: `url(#${id})`}};
  return {defs, style: {filter: `url(#${id})`, clipPath: `inset(${(1 - p) * 100}% 0px 0px 0px)`}};
}});
reg({id: 'rgb-split', ease: linear, fn: (p, role, c) => {
  const id = `rgb-${c.uid}`;
  const a = bell(p) * 90;
  const base: TOut = {defs: rgbFilter(id, a), style: {filter: `url(#${id})`}};
  if (role === 'out') return base;
  return {...base, style: {...base.style, clipPath: p >= 0.5 ? 'inset(0px)' : 'inset(0px 100% 0px 0px)'}, overlay: <AbsoluteFill style={{background: BRAND.white, opacity: Math.max(0, 0.55 - Math.abs(p - 0.5) * 6)}} />};
}});
reg({id: 'chromatic-aberration', ease: easeInOutCubic, fn: (p, role, c) => {
  const id = `ca-${c.uid}`;
  const a = bell(p) * 42;
  const defs = rgbFilter(id, a);
  if (role === 'out') return {defs, style: {filter: `url(#${id})`, transform: `scale(${1 + p * 0.14})`}};
  return {defs, style: {filter: `url(#${id})`, transform: `scale(${lerp(1.16, 1, p)})`, clipPath: circleClip(Math.pow(p, 1.4) * diag(c) * 0.58)}};
}});
reg({id: 'light-streak', ease: easeInOutCubic, fn: (p, role, c) => {
  if (role === 'out') return {style: {filter: `brightness(${1 + bell(p) * 0.6})`}};
  const skew = c.w * 0.25, x = lerp(-skew * 0.4, c.w + skew * 1.2, p);
  return {
    style: {clipPath: wipePoly(x, c, skew)},
    overlay: (
      <AbsoluteFill style={{mixBlendMode: 'screen', opacity: bell(p)}}>
        <div style={{position: 'absolute', left: x - skew * 0.5 - 150, top: -50, width: 300, height: c.h + 100, transform: 'skewX(-14deg)', background: 'linear-gradient(90deg, rgba(255,48,48,0), rgba(255,48,48,0.85) 35%, #fff 50%, rgba(255,48,48,0.85) 65%, rgba(255,48,48,0))'}} />
        <div style={{position: 'absolute', left: 0, top: c.h * 0.46, width: c.w, height: 6, background: 'linear-gradient(90deg, rgba(255,255,255,0), #fff, rgba(255,255,255,0))', opacity: bell(p)}} />
      </AbsoluteFill>
    ),
  };
}});
reg({id: 'film-burn', ease: linear, fn: (p, role, c) => {
  const burn = Math.pow(bell(p), 1.4);
  const burnEl = (
    <AbsoluteFill style={{opacity: burn, mixBlendMode: 'screen', background: `radial-gradient(ellipse at ${lerp(10, 90, p)}% 30%, #fff 0%, rgba(255,120,90,0.95) 22%, rgba(255,48,48,0.9) 45%, rgba(120,0,0,0.5) 75%)`}} />
  );
  if (role === 'out') return {style: {filter: `brightness(${1 + burn * 1.4}) contrast(${1 + burn * 0.4})`}};
  return {style: {opacity: p >= 0.5 ? 1 : 0, filter: `brightness(${1 + burn * 1.2})`}, overlay: burnEl};
}});
reg({id: 'glitch', ease: linear, fn: (p, role, c) => {
  const id = `gl-${c.uid}`;
  const R = rng(c.seed + c.frame * 31);
  const N = 16, bh = c.h / N;
  const order = rng(c.seed);
  const rects = Array.from({length: N}, (_, i) => {
    const thr = order() * 0.8 + 0.1;
    return p > thr ? <rect key={i} x={0} y={i * bh} width={c.w} height={bh + 1} /> : null;
  }).filter(Boolean);
  const defs = (
    <SvgDefs>
      <clipPath id={id} clipPathUnits="userSpaceOnUse">
        {p >= 0.97 ? <rect x={0} y={0} width={c.w} height={c.h} /> : rects.length ? rects : <rect x={0} y={0} width={0} height={0} />}
      </clipPath>
    </SvgDefs>
  );
  const jitter = (R() - 0.5) * 120 * bell(p);
  if (role === 'out') return {defs: rgbFilter(`rgb-${c.uid}`, bell(p) * 30), style: {filter: `url(#rgb-${c.uid})`, transform: `translateX(${jitter}px)`}};
  return {
    defs,
    style: {clipPath: `url(#${id})`, transform: `translateX(${-jitter * 0.6}px)`},
    overlay: (
      <AbsoluteFill style={{pointerEvents: 'none'}}>
        {Array.from({length: Math.round(bell(p) * 9)}, (_, i) => (
          <div key={i} style={{position: 'absolute', left: R() * c.w * 0.3, top: R() * c.h, width: R() * c.w * 0.7 + 60, height: 3 + R() * 10, background: R() > 0.5 ? BRAND.red : BRAND.white, opacity: 0.85}} />
        ))}
      </AbsoluteFill>
    ),
  };
}});
reg({id: 'scanline', ease: easeInOutCubic, fn: (p, role, c) => {
  if (role === 'out') return {style: {filter: `brightness(${1 - p * 0.4})`}};
  const y = p * c.h;
  return {
    style: {clipPath: `inset(0px 0px ${c.h - y}px 0px)`},
    overlay: (
      <AbsoluteFill style={{pointerEvents: 'none'}}>
        <div style={{position: 'absolute', left: 0, top: y - 3, width: c.w, height: 6, background: BRAND.white, boxShadow: `0 0 50px 14px ${BRAND.redGlow}`, opacity: bell(p) + 0.2}} />
        <div style={{position: 'absolute', left: 0, top: Math.max(0, y - 220), width: c.w, height: Math.min(220, y), background: 'linear-gradient(0deg, rgba(255,48,48,0.28), rgba(255,48,48,0))'}} />
      </AbsoluteFill>
    ),
  };
}});
reg({id: 'shutter', ease: easeInOutCubic, fn: (p, role, c) => {
  if (role === 'out') return {style: {filter: `brightness(${1 - p * 0.5})`}};
  const id = `sh-${c.uid}`;
  const N = 9, sw = c.w / N;
  const rects = Array.from({length: N}, (_, i) => {
    const local = easeInOutCubic(clamp((p - (i / N) * 0.4) / 0.6));
    const hh = local * c.h;
    const y = i % 2 ? c.h - hh : 0;
    return <rect key={i} x={i * sw} y={y} width={sw + 1} height={hh} />;
  });
  return {
    defs: <SvgDefs><clipPath id={id} clipPathUnits="userSpaceOnUse">{rects}</clipPath></SvgDefs>,
    style: {clipPath: `url(#${id})`},
  };
}});

/* ---------------- Typography / object / signature transitions ---------------- */
reg({id: 'type-tunnel', ease: easeInOutCubic, fn: (p, role, c) => {
  if (role === 'out') return {style: {transform: `scale(${1 + Math.pow(p, 2) * 7})`, filter: `blur(${p * 10}px) brightness(${1 - p * 0.6})`}};
  return {style: {clipPath: circleClip(Math.pow(p, 1.2) * diag(c) * 0.58), transform: `scale(${lerp(0.55, 1, p)})`}, overlay: <WordTunnel p={p} c={c} />};
}});
reg({id: 'portal', ease: easeInOutCubic, fn: (p, role, c) => {
  const r = Math.pow(p, 1.1) * diag(c) * 0.56;
  if (role === 'out') return {style: {transform: `scale(${1 + p * 0.3})`, filter: `brightness(${1 + bell(p) * 0.8}) blur(${p * 4}px)`}};
  return {
    style: {clipPath: circleClip(r)},
    overlay: (
      <AbsoluteFill style={{pointerEvents: 'none'}}>
        <Ring c={c} r={r} width={6} opacity={bell(p) + 0.1} />
        <Ring c={c} r={r * 0.9} width={2} dashed rot={p * 220} color={BRAND.white} opacity={bell(p)} />
        <Ring c={c} r={r * 1.08} width={3} dashed rot={-p * 160} opacity={bell(p) * 0.8} />
      </AbsoluteFill>
    ),
  };
}});
reg({id: 'particle-front', ease: easeInOutCubic, fn: (p, role, c) => {
  if (role === 'out') return {style: {filter: `brightness(${1 - p * 0.55})`}};
  return {style: {clipPath: circleClip(p * diag(c) * 0.56)}, overlay: <FrontParticles p={p} c={c} />};
}});
reg({id: 'chip-dive', ease: easeInOutCubic, fn: (p, role, c) => {
  // signature: pairs with ChipScene's built-in camera dive. Flash at the core, emerge through a glowing aperture.
  const r = Math.pow(p, 1.25) * diag(c) * 0.56;
  if (role === 'out') return {style: {transform: `scale(${1 + p * 1.5})`, filter: `brightness(${1 + p * 1.2})`}};
  return {
    style: {clipPath: circleClip(r), transform: `scale(${lerp(0.5, 1, p)})`},
    overlay: (
      <AbsoluteFill style={{pointerEvents: 'none'}}>
        <AbsoluteFill style={{background: `radial-gradient(circle at 50% 50%, rgba(255,255,255,${0.85 * Math.pow(bell(p), 3)}), rgba(255,48,48,${0.35 * bell(p)}) 30%, rgba(0,0,0,0) 62%)`}} />
        <Ring c={c} r={r} width={5} opacity={bell(p)} />
      </AbsoluteFill>
    ),
  };
}});

const RibbonWrapOverlay: React.FC<{p: number; c: TCtx}> = ({p, c}) => {
  const word = (c.word ?? 'TEJAX').toUpperCase();
  const text = `TEJAX · ${word} · TEJAX · ${word} · TEJAX · ${word}`;
  const op = bell(p);
  const bands = [
    {top: c.h * 0.14, h: 74, dir: 1, rot: -14, bg: BRAND.red, fg: BRAND.black},
    {top: c.h * 0.30, h: 86, dir: -1, rot: 14, bg: BRAND.white, fg: BRAND.black},
    {top: c.h * 0.48, h: 96, dir: 1, rot: -12, bg: BRAND.deep, fg: BRAND.red},
    {top: c.h * 0.66, h: 82, dir: -1, rot: 14, bg: BRAND.red, fg: BRAND.white},
    {top: c.h * 0.82, h: 70, dir: 1, rot: -14, bg: BRAND.white, fg: BRAND.black},
  ];
  return (
    <AbsoluteFill style={{pointerEvents: 'none', overflow: 'hidden', opacity: op}}>
      {bands.map((b, i) => {
        const shift = lerp(-c.w * 1.15, c.w * 1.15, p) * b.dir;
        return (
          <div
            key={i}
            style={{
              position: 'absolute',
              left: -c.w * 0.45,
              top: b.top,
              width: c.w * 1.9,
              height: b.h,
              background: b.bg,
              borderTop: `2px solid ${BRAND.white}`,
              borderBottom: `2px solid ${BRAND.red}`,
              boxShadow: `0 0 36px ${BRAND.redGlow}`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              transform: `translateX(${shift}px) rotate(${b.rot}deg)`,
              overflow: 'hidden',
            }}
          >
            <span
              style={{
                fontFamily: BRAND.font.display,
                fontWeight: 900,
                fontSize: b.h * 0.56,
                letterSpacing: '0.14em',
                color: b.fg,
                whiteSpace: 'pre',
              }}
            >
              {text}
            </span>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

const SlitLaserOverlay: React.FC<{widths: number[]; bh: number; p: number; c: TCtx}> = ({widths, bh, p, c}) => (
  <Canvas2D
    width={c.w}
    height={c.h}
    style={{pointerEvents: 'none', opacity: bell(p)}}
    draw={(ctx) => {
      ctx.globalCompositeOperation = 'lighter';
      widths.forEach((wx, i) => {
        if (wx <= 1 || wx >= c.w - 1) return;
        const y = i * bh;
        ctx.fillStyle = BRAND.red;
        ctx.fillRect(Math.max(0, wx - 42), y, 42, bh + 1);
        ctx.fillStyle = BRAND.white;
        ctx.fillRect(Math.max(0, wx - 5), y, 6, bh + 1);
      });
    }}
  />
);

const LoopBurstOverlay: React.FC<{p: number; c: TCtx}> = ({p, c}) => {
  const cy = c.h * 0.48;
  const burst = clamp((p - 0.35) / 0.65);
  const ringR = easeOutCubic(burst) * c.w * 0.95;
  const slashP = easeOutCubic(clamp(p * 1.6));
  return (
    <AbsoluteFill style={{pointerEvents: 'none', overflow: 'hidden'}}>
      <Canvas2D
        width={c.w}
        height={c.h}
        style={{opacity: bell(p)}}
        draw={(ctx) => {
          const R = rng(c.seed + 71);
          ctx.globalCompositeOperation = 'lighter';
          for (let i = 0; i < 200; i++) {
            const ang = R() * Math.PI * 2;
            const speed = 160 + R() * 980;
            const dist = burst * speed;
            const x = c.w / 2 + Math.cos(ang) * dist;
            const y = cy + Math.sin(ang) * dist;
            const prev = Math.max(0, dist - 34 * burst);
            ctx.globalAlpha = clamp(1 - burst) * 0.9;
            ctx.strokeStyle = i % 5 === 0 ? BRAND.white : BRAND.red;
            ctx.lineWidth = 1.5 + (i % 3);
            ctx.beginPath();
            ctx.moveTo(c.w / 2 + Math.cos(ang) * prev, cy + Math.sin(ang) * prev);
            ctx.lineTo(x, y);
            ctx.stroke();
          }
        }}
      />
      <svg width={c.w} height={c.h} style={{position: 'absolute', left: 0, top: 0, opacity: bell(p)}}>
        <circle cx={c.w / 2} cy={cy} r={Math.max(1, ringR)} fill="none" stroke={BRAND.white} strokeWidth={4} opacity={1 - burst} />
      </svg>
      <div
        style={{
          position: 'absolute',
          left: -c.w * 0.3,
          top: cy,
          width: c.w * 1.6,
          height: 8,
          background: BRAND.red,
          boxShadow: `0 0 40px ${BRAND.red}`,
          opacity: bell(p) * 0.95,
          transform: `translateX(${(1 - slashP) * -c.w}px) rotate(-8deg)`,
        }}
      />
    </AbsoluteFill>
  );
};

/* ---------------- Wrapping & seamless continuity transitions ---------------- */
reg({id: 'torus-wrap', ease: easeInOutQuart, fn: (p, role, c) => {
  const flt = cssBlur(bell(p) * 32, bell(p) * 10);
  if (role === 'out') {
    return {style: {transform: `translate(${-p * c.w * 1.05}px, ${-p * c.h * 0.22}px)`, filter: `${flt} brightness(${1 - p * 0.25})`}};
  }
  const seamX = (1 - p) * c.w;
  return {
    style: {transform: `translate(${(1 - p) * c.w * 1.05}px, ${(1 - p) * c.h * 0.22}px)`, filter: flt},
    overlay: (
      <AbsoluteFill style={{pointerEvents: 'none', opacity: bell(p)}}>
        <div style={{position: 'absolute', left: seamX - 4, top: 0, width: 8, height: c.h, background: BRAND.red, boxShadow: `0 0 46px 14px ${BRAND.red}`}} />
        <div style={{position: 'absolute', left: seamX - 1, top: 0, width: 2, height: c.h, background: BRAND.white}} />
        {Array.from({length: 10}, (_, k) => (
          <div key={k} style={{position: 'absolute', left: seamX - 24, top: (k + 0.5) * (c.h / 10), width: 48, height: 2, background: BRAND.white, opacity: 0.75}} />
        ))}
      </AbsoluteFill>
    ),
  };
}});

reg({id: 'cylinder-wrap', ease: easeInOutCubic, fn: (p, role, c) => {
  const R = c.w * 0.52;
  if (role === 'out') {
    const ang = p * Math.PI * 0.5;
    return {
      style: {
        transformOrigin: '50% 50%',
        transform: `perspective(1800px) translateX(${-Math.sin(ang) * R}px) scale(${1 - p * 0.28}) rotateY(${-p * 82}deg)`,
        filter: `brightness(${1 - p * 0.75})`,
        opacity: p >= 0.99 ? 0 : 1,
      },
    };
  }
  const ang = (1 - p) * Math.PI * 0.5;
  const seamX = lerp(c.w * 0.88, c.w * 0.12, p);
  return {
    style: {
      transformOrigin: '50% 50%',
      transform: `perspective(1800px) translateX(${Math.sin(ang) * R}px) scale(${lerp(0.72, 1, p)}) rotateY(${(1 - p) * 82}deg)`,
      opacity: p <= 0.01 ? 0 : clamp(p * 5),
    },
    overlay: (
      <AbsoluteFill style={{pointerEvents: 'none', opacity: bell(p)}}>
        <div style={{position: 'absolute', left: seamX - 70, top: 0, width: 140, height: c.h, background: `linear-gradient(90deg, rgba(255,48,48,0), rgba(255,48,48,0.55) 45%, #fff 50%, rgba(255,48,48,0.55) 55%, rgba(255,48,48,0))`}} />
        <svg width={c.w} height={c.h} style={{position: 'absolute', left: 0, top: 0}}>
          {[0.25, 0.5, 0.75].map((f, i) => (
            <ellipse key={i} cx={c.w / 2} cy={c.h * f} rx={c.w * 0.48} ry={44 * bell(p)} fill="none" stroke={i === 1 ? BRAND.red : BRAND.silver} strokeOpacity={0.55} strokeWidth={2} />
          ))}
        </svg>
      </AbsoluteFill>
    ),
  };
}});

reg({id: 'box-fold-wrap', ease: easeInOutCubic, fn: (p, role, c) => {
  if (role === 'out') {
    return {
      style: {
        transformOrigin: '0% 50%',
        transform: `perspective(1600px) scale(${1 - p * 0.22}) rotateY(${p * 88}deg) rotateZ(${-p * 5}deg)`,
        filter: `brightness(${1 - p * 0.72})`,
        opacity: p >= 0.99 ? 0 : 1,
      },
    };
  }
  return {
    style: {
      transformOrigin: '100% 50%',
      transform: `perspective(1600px) scale(${lerp(0.78, 1, p)}) rotateY(${-(1 - p) * 88}deg) rotateZ(${(1 - p) * 5}deg)`,
      opacity: p <= 0.01 ? 0 : clamp(p * 6),
    },
    overlay: (
      <svg width={c.w} height={c.h} style={{position: 'absolute', left: 0, top: 0, opacity: bell(p), pointerEvents: 'none'}}>
        <rect x={40} y={140} width={c.w - 80} height={c.h - 280} fill="none" stroke={BRAND.red} strokeWidth={3} />
        <line x1={0} y1={0} x2={40} y2={140} stroke={BRAND.white} strokeWidth={2} />
        <line x1={c.w} y1={0} x2={c.w - 40} y2={140} stroke={BRAND.white} strokeWidth={2} />
        <line x1={0} y1={c.h} x2={40} y2={c.h - 140} stroke={BRAND.white} strokeWidth={2} />
        <line x1={c.w} y1={c.h} x2={c.w - 40} y2={c.h - 140} stroke={BRAND.white} strokeWidth={2} />
      </svg>
    ),
  };
}});

reg({id: 'polar-vortex-wrap', ease: easeInOutCubic, fn: (p, role, c) => {
  if (role === 'out') {
    return {style: {transform: `rotate(${p * 140}deg) scale(${1 + p * 1.3})`, filter: `blur(${bell(p) * 8}px) brightness(${1 - p * 0.55})`}};
  }
  const r = Math.pow(p, 1.15) * diag(c) * 0.56;
  return {
    style: {clipPath: circleClip(r), transform: `rotate(${-(1 - p) * 140}deg) scale(${lerp(1.55, 1, p)})`},
    overlay: (
      <AbsoluteFill style={{pointerEvents: 'none'}}>
        <Ring c={c} r={r * 0.55} width={4} dashed rot={p * 280} color={BRAND.red} opacity={bell(p)} />
        <Ring c={c} r={r * 0.8} width={2} dashed rot={-p * 200} color={BRAND.white} opacity={bell(p) * 0.9} />
        <Ring c={c} r={r} width={5} rot={p * 140} color={BRAND.red} opacity={bell(p)} />
        <Ring c={c} r={r * 1.16} width={2} dashed rot={-p * 90} color={BRAND.silver} opacity={bell(p) * 0.7} />
      </AbsoluteFill>
    ),
  };
}});

reg({id: 'temporal-slit-scan', ease: easeInOutCubic, fn: (p, role, c) => {
  if (role === 'out') {
    return {style: {transform: `scaleX(${1 + bell(p) * 0.1})`, filter: `brightness(${1 - p * 0.5})`}};
  }
  const id = `slit-${c.uid}`;
  const N = 18;
  const bh = c.h / N;
  const widths = Array.from({length: N}, (_, i) => {
    const delay = (0.5 + 0.5 * Math.sin(i * 0.55)) * 0.42;
    return easeInOutCubic(clamp((p - delay) / 0.58)) * c.w;
  });
  const clipChild =
    p >= 0.995 ? (
      <rect x={0} y={0} width={c.w} height={c.h} />
    ) : p <= 0.001 ? (
      <rect x={0} y={0} width={0} height={0} />
    ) : (
      widths.map((wx, i) => (wx > 0.5 ? <rect key={i} x={0} y={i * bh} width={wx} height={bh + 1} /> : null))
    );
  return {
    defs: (
      <SvgDefs>
        <clipPath id={id} clipPathUnits="userSpaceOnUse">
          {clipChild}
        </clipPath>
      </SvgDefs>
    ),
    style: {clipPath: `url(#${id})`},
    overlay: <SlitLaserOverlay widths={widths} bh={bh} p={p} c={c} />,
  };
}});

reg({id: 'ribbon-wrap', ease: easeInOutCubic, fn: (p, role, c) => {
  if (role === 'out') {
    return {style: {transform: `scale(${1 - p * 0.12}) rotate(${-p * 4}deg)`, filter: `brightness(${1 - p * 0.6}) blur(${p * 4}px)`}};
  }
  const skew = c.w * 0.28;
  const x = lerp(0, c.w + skew, p);
  return {
    style: {clipPath: wipePoly(x, c, skew), transform: `scale(${lerp(1.1, 1, p)}) rotate(${(1 - p) * 4}deg)`},
    overlay: <RibbonWrapOverlay p={p} c={c} />,
  };
}});

reg({id: 'glyph-portal', ease: easeInOutQuart, fn: (p, role, c) => {
  if (role === 'out') {
    return {style: {transform: `scale(${1 + Math.pow(p, 2.2) * 6})`, filter: `blur(${p * 7}px) brightness(${1 - p * 0.65})`}};
  }
  const r = Math.pow(p, 1.9) * diag(c) * 0.62;
  const gScale = Math.exp(p * 3.5) * 0.45;
  const glyph = (c.word?.[0] ?? 'O').toUpperCase();
  const displayGlyph = 'O0ADQR'.includes(glyph) ? glyph : 'O';
  return {
    style: {clipPath: circleClip(r), transform: `scale(${lerp(0.52, 1, p)})`},
    overlay: (
      <AbsoluteFill style={{alignItems: 'center', justifyContent: 'center', pointerEvents: 'none', opacity: bell(p)}}>
        <div
          style={{
            fontFamily: BRAND.font.display,
            fontWeight: 900,
            fontSize: c.w * 0.48,
            lineHeight: 0.9,
            color: 'transparent',
            WebkitTextStroke: `${Math.max(2, 12 / Math.sqrt(gScale))}px ${BRAND.red}`,
            textShadow: `0 0 40px ${BRAND.redGlow}`,
            transform: `scale(${gScale})`,
          }}
        >
          {displayGlyph}
        </div>
      </AbsoluteFill>
    ),
  };
}});

reg({id: 'wireframe-handoff', ease: easeInOutCubic, fn: (p, role, c) => {
  if (role === 'out') {
    return {style: {filter: `saturate(0) contrast(${1 + bell(p) * 1.2}) brightness(${1 - p * 0.55})`, transform: `scale(${1 - p * 0.04})`}};
  }
  const id = `wf-${c.uid}`;
  const cols = 4, rows = 3;
  const cw = c.w / cols, ch = c.h / rows;
  const cells: React.ReactNode[] = [];
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const delay = ((col + r) / (cols + rows - 2)) * 0.35;
      const local = easeInOutCubic(clamp((p - delay) / 0.65));
      if (local > 0.01) {
        const w = cw * local + 1, h = ch * local + 1;
        cells.push(<rect key={`${col}-${r}`} x={col * cw + (cw - w) / 2} y={r * ch + (ch - h) / 2} width={w} height={h} />);
      }
    }
  }
  const clipChild =
    p >= 0.99 ? <rect x={0} y={0} width={c.w} height={c.h} /> : cells.length ? cells : <rect x={0} y={0} width={0} height={0} />;
  return {
    defs: (
      <SvgDefs>
        <clipPath id={id} clipPathUnits="userSpaceOnUse">
          {clipChild}
        </clipPath>
      </SvgDefs>
    ),
    style: {clipPath: `url(#${id})`},
    overlay: (
      <svg width={c.w} height={c.h} style={{position: 'absolute', left: 0, top: 0, opacity: bell(p), pointerEvents: 'none'}}>
        {Array.from({length: cols + 1}, (_, col) => (
          <line key={`v${col}`} x1={col * cw} y1={0} x2={col * cw} y2={c.h} stroke={BRAND.silver} strokeOpacity={0.55} strokeWidth={2} strokeDasharray="16 10" strokeDashoffset={-p * 180} />
        ))}
        {Array.from({length: rows + 1}, (_, r) => (
          <line key={`h${r}`} x1={0} y1={r * ch} x2={c.w} y2={r * ch} stroke={BRAND.red} strokeOpacity={0.85} strokeWidth={2.5} strokeDasharray="28 14" strokeDashoffset={p * 240} />
        ))}
      </svg>
    ),
  };
}});

reg({id: 'loop-seam', ease: easeInOutQuart, fn: (p, role, c) => {
  if (role === 'out') {
    const u = clamp(p * 2);
    return {
      style: {
        transform: `scale(${1 - easeInCubic(u) * 0.86})`,
        opacity: p < 0.52 ? 1 : 0,
        filter: `blur(${u * 6}px) brightness(${1 + bell(u) * 0.8})`,
      },
    };
  }
  const u = clamp((p - 0.42) / 0.58);
  const eu = easeOutCubic(u);
  const r = eu * diag(c) * 0.62;
  return {
    style: {
      clipPath: p <= 0.42 ? 'circle(0px at 50% 48%)' : circleClip(r, '50%', '48%'),
      transform: `scale(${lerp(1.24, 1, eu)})`,
    },
    overlay: <LoopBurstOverlay p={p} c={c} />,
  };
}});

/* ---------------- Editorial / Keynote seamless transitions ---------------- */
reg({id: 'curtain-wrap', ease: easeInOutCubic, fn: (p, role, c) => {
  if (role === 'out') {
    return {
      style: {
        transformOrigin: '50% 50%',
        transform: `perspective(1800px) scale(${1 - p * 0.14}) rotateX(${p * 18}deg)`,
        filter: `brightness(${1 - p * 0.55})`,
      },
    };
  }
  const x = (p * c.w) / 2;
  return {
    style: {
      clipPath: `inset(0px ${Math.max(0, c.w / 2 - x)}px 0px ${Math.max(0, c.w / 2 - x)}px)`,
      transform: `scale(${lerp(1.06, 1, p)})`,
    },
    overlay: (
      <AbsoluteFill style={{pointerEvents: 'none', opacity: bell(p)}}>
        <div style={{position: 'absolute', left: c.w / 2 - x - 2, top: 0, width: 3, height: c.h, background: BRAND.red}} />
        <div style={{position: 'absolute', left: c.w / 2 + x - 1, top: 0, width: 3, height: c.h, background: BRAND.red}} />
      </AbsoluteFill>
    ),
  };
}});

reg({id: 'bento-morph', ease: easeInOutCubic, fn: (p, role, c) => {
  const cols = 2, rows = 3;
  const cw = c.w / cols, ch = c.h / rows;
  if (role === 'out') {
    return {style: {transform: `scale(${1 - p * 0.08})`, filter: `brightness(${1 - p * 0.45})`}};
  }
  const id = `bm-${c.uid}`;
  const tiles: React.ReactNode[] = [];
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const idx = r * cols + col;
      const loc = easeInOutCubic(clamp((p - idx * 0.07) / 0.65));
      if (loc > 0.01) {
        const w = cw * loc + 2, h = ch * loc + 2;
        tiles.push(<rect key={idx} x={col * cw + (cw - w) / 2} y={r * ch + (ch - h) / 2} width={w} height={h} rx={20 * (1 - p)} />);
      }
    }
  }
  return {
    defs: (
      <SvgDefs>
        <clipPath id={id} clipPathUnits="userSpaceOnUse">
          {p >= 0.99 ? <rect x={0} y={0} width={c.w} height={c.h} /> : tiles.length ? tiles : <rect x={0} y={0} width={0} height={0} />}
        </clipPath>
      </SvgDefs>
    ),
    style: {clipPath: `url(#${id})`},
    overlay: (
      <AbsoluteFill style={{pointerEvents: 'none', opacity: bell(p), display: 'grid', gridTemplateColumns: 'repeat(2,1fr)', gridTemplateRows: 'repeat(3,1fr)'}}>
        {Array.from({length: 6}, (_, k) => (
          <div key={k} style={{border: `1.5px solid ${k % 3 === 0 ? BRAND.red : 'rgba(255,255,255,0.45)'}`, borderRadius: 20}} />
        ))}
      </AbsoluteFill>
    ),
  };
}});

reg({id: 'page-turn', ease: easeInOutCubic, fn: (p, role, c) => {
  if (role === 'out') {
    return {
      style: {
        transformOrigin: '0% 50%',
        transform: `perspective(2200px) rotateY(${-p * 105}deg)`,
        filter: `brightness(${1 - p * 0.55})`,
        opacity: p >= 0.96 ? 0 : 1,
      },
    };
  }
  const edgeX = lerp(c.w, 0, p);
  return {
    style: {transform: `scale(${lerp(0.96, 1, p)})`, clipPath: `inset(0px 0px 0px ${Math.max(0, edgeX)}px)`},
    overlay: (
      <div style={{position: 'absolute', left: edgeX - 30, top: 0, width: 60, height: c.h, opacity: bell(p), background: 'linear-gradient(90deg, rgba(0,0,0,0), rgba(0,0,0,0.35) 50%, rgba(255,48,48,0.45) 55%, rgba(0,0,0,0))', pointerEvents: 'none'}} />
    ),
  };
}});

reg({id: 'zoom-blur-swap', ease: easeInOutQuart, fn: (p, role, c) => {
  if (role === 'out') {
    return {
      style: {transform: `scale(${1 + p * 0.36})`, filter: `blur(${(p * 9).toFixed(1)}px)`, opacity: p >= 0.99 ? 0 : 1},
    };
  }
  const blurIn = (1 - p) * 9;
  return {
    style: {
      transform: `scale(${lerp(1.2, 1, p)})`,
      filter: blurIn > 0.2 ? `blur(${blurIn.toFixed(1)}px)` : undefined,
      opacity: p <= 0.01 ? 0 : clamp(p * 4),
      clipPath: circleClip(Math.pow(p, 0.52) * diag(c) * 0.68),
    },
  };
}});

reg({id: 'mask-pillar-wrap', ease: easeInOutCubic, fn: (p, role, c) => {
  if (role === 'out') return {style: {transform: `scale(${1 - p * 0.05})`, filter: `brightness(${1 - p * 0.4})`}};
  const N = 6, sw = c.w / N;
  const id = `mp-${c.uid}`;
  const rects = Array.from({length: N}, (_, i) => {
    const loc = easeInOutCubic(clamp((p - (i / N) * 0.35) / 0.65));
    const hh = loc * c.h;
    const y = i % 2 === 0 ? 0 : c.h - hh;
    return hh > 0.5 ? <rect key={i} x={i * sw} y={y} width={sw + 1} height={hh} /> : null;
  });
  return {
    defs: (
      <SvgDefs>
        <clipPath id={id} clipPathUnits="userSpaceOnUse">
          {p >= 0.99 ? <rect x={0} y={0} width={c.w} height={c.h} /> : rects.some(Boolean) ? rects : <rect x={0} y={0} width={0} height={0} />}
        </clipPath>
      </SvgDefs>
    ),
    style: {clipPath: `url(#${id})`},
    overlay: (
      <svg width={c.w} height={c.h} style={{position: 'absolute', left: 0, top: 0, opacity: bell(p), pointerEvents: 'none'}}>
        {Array.from({length: N - 1}, (_, i) => (
          <line key={i} x1={(i + 1) * sw} y1={0} x2={(i + 1) * sw} y2={c.h} stroke={i % 2 ? BRAND.red : BRAND.white} strokeWidth={2} />
        ))}
      </svg>
    ),
  };
}});

reg({id: 'liquid-glass-wipe', ease: easeInOutCubic, fn: (p, role, c) => {
  if (role === 'out') return {style: {transform: `translateX(${-p * 30}px)`, filter: `brightness(${1 - p * 0.35})`}};
  const skew = c.w * 0.22;
  const x = lerp(0, c.w + skew, p);
  return {
    style: {clipPath: wipePoly(x, c, skew)},
    overlay: (
      <div
        style={{
          position: 'absolute',
          left: x - skew * 0.5 - 90,
          top: -40,
          width: 180,
          height: c.h + 80,
          transform: 'skewX(-12deg)',
          backdropFilter: 'blur(18px)',
          background: 'linear-gradient(90deg, rgba(255,255,255,0), rgba(255,255,255,0.28) 45%, rgba(255,48,48,0.65) 52%, rgba(255,255,255,0))',
          borderRight: `2px solid ${BRAND.red}`,
          opacity: bell(p),
          pointerEvents: 'none',
        }}
      />
    ),
  };
}});

/* ---------------- Next-gen motion & seamless wrapping transitions ---------------- */
reg({id: 'ink-bleed', ease: easeInOutCubic, fn: (p, role, c) => {
  const id = `ink-${c.uid}`;
  const R = rng(c.seed + 19);
  const lobes = Array.from({length: 7}, (_, i) => {
    const a = (i / 7) * Math.PI * 2 + R() * 0.4;
    const rad = Math.pow(clamp((p - i * 0.04) / 0.72), 1.15) * diag(c) * (0.48 + R() * 0.25);
    return <circle key={i} cx={c.w * 0.5 + Math.cos(a) * rad * 0.28} cy={c.h * 0.48 + Math.sin(a) * rad * 0.28} r={Math.max(0, rad)} />;
  });
  if (role === 'out') {
    return {style: {transform: `scale(${1 + p * 0.06})`, filter: `contrast(${1 + bell(p) * 0.25}) brightness(${1 - p * 0.45})`}};
  }
  return {
    defs: (
      <SvgDefs>
        <clipPath id={id} clipPathUnits="userSpaceOnUse">
          {p >= 0.98 ? <rect x={0} y={0} width={c.w} height={c.h} /> : p <= 0.01 ? <rect x={0} y={0} width={0} height={0} /> : lobes}
        </clipPath>
      </SvgDefs>
    ),
    style: {clipPath: `url(#${id})`},
    overlay: <Ring c={c} r={Math.pow(p, 1.1) * diag(c) * 0.45} width={5} opacity={bell(p) * 0.85} />,
  };
}});

reg({id: 'cloth-unfold', ease: easeInOutCubic, fn: (p, role, c) => {
  if (role === 'out') {
    return {style: {transformOrigin: '50% 0%', transform: `perspective(1800px) rotateX(${p * 32}deg) scale(${1 - p * 0.14})`, filter: `brightness(${1 - p * 0.55})`}};
  }
  const id = `cloth-${c.uid}`;
  const strips = 12, sh = c.h / strips;
  const rects = Array.from({length: strips}, (_, i) => {
    const loc = easeInOutCubic(clamp((p - (i / strips) * 0.36) / 0.64));
    const sw = loc * c.w;
    return sw > 0.5 ? <rect key={i} x={i % 2 ? c.w - sw : 0} y={i * sh} width={sw + 1} height={sh + 1} /> : null;
  });
  return {
    defs: <SvgDefs><clipPath id={id} clipPathUnits="userSpaceOnUse">{p >= 0.99 ? <rect x={0} y={0} width={c.w} height={c.h} /> : rects.some(Boolean) ? rects : <rect x={0} y={0} width={0} height={0} />}</clipPath></SvgDefs>,
    style: {clipPath: `url(#${id})`, transformOrigin: '50% 100%', transform: `perspective(1800px) rotateX(${-(1 - p) * 24}deg)`},
    overlay: (
      <AbsoluteFill style={{pointerEvents: 'none', opacity: bell(p) * 0.85}}>
        <div style={{position: 'absolute', left: 0, top: p * c.h, width: c.w, height: 3, background: BRAND.red, boxShadow: `0 0 22px ${BRAND.red}`}} />
      </AbsoluteFill>
    ),
  };
}});

reg({id: 'shatter-reassemble', ease: easeInOutQuart, fn: (p, role, c) => {
  const id = `shat-${c.uid}`;
  const R = rng(c.seed + 41);
  const cols = 4, rows = 6, cw = c.w / cols, ch = c.h / rows;
  if (role === 'out') {
    return {style: {transform: `scale(${1 + p * 0.12})`, filter: `blur(${bell(p) * 5}px) brightness(${1 - p * 0.55})`}};
  }
  const shards: React.ReactNode[] = [];
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const thresh = R() * 0.55;
      const loc = easeOutCubic(clamp((p - thresh) / 0.45));
      if (loc > 0.02) {
        const x0 = col * cw, y0 = r * ch, pad = (1 - loc) * cw * 0.35;
        shards.push(<rect key={`${col}-${r}`} x={x0 + pad} y={y0 + pad} width={Math.max(1, cw - pad * 2 + 2)} height={Math.max(1, ch - pad * 2 + 2)} />);
      }
    }
  }
  return {
    defs: <SvgDefs><clipPath id={id} clipPathUnits="userSpaceOnUse">{p >= 0.99 ? <rect x={0} y={0} width={c.w} height={c.h} /> : shards.length ? shards : <rect x={0} y={0} width={0} height={0} />}</clipPath></SvgDefs>,
    style: {clipPath: `url(#${id})`},
    overlay: (
      <svg width={c.w} height={c.h} style={{position: 'absolute', left: 0, top: 0, opacity: bell(p), pointerEvents: 'none'}}>
        {Array.from({length: 5}, (_, k) => (
          <line key={k} x1={0} y1={(k + 1) * ch} x2={c.w} y2={(k + 0.5) * ch} stroke={BRAND.red} strokeWidth={2} strokeOpacity={0.75} />
        ))}
      </svg>
    ),
  };
}});

reg({id: 'dof-rack', ease: easeInOutCubic, fn: (p, role, c) => {
  const blurOut = Math.pow(p, 1.2) * 12;
  const blurIn = Math.pow(1 - p, 1.2) * 12;
  if (role === 'out') {
    return {style: {filter: `blur(${blurOut.toFixed(1)}px) brightness(${1 - p * 0.22})`, transform: `scale(${1 + p * 0.08})`}};
  }
  return {
    style: {clipPath: circleClip(Math.pow(p, 0.75) * diag(c) * 0.65), filter: blurIn > 0.2 ? `blur(${blurIn.toFixed(1)}px)` : undefined, transform: `scale(${lerp(1.08, 1, p)})`},
    overlay: (
      <svg width={c.w} height={c.h} style={{position: 'absolute', left: 0, top: 0, opacity: bell(p) * 0.9, pointerEvents: 'none'}}>
        <rect x={c.w * 0.28} y={c.h * 0.38} width={c.w * 0.44} height={c.h * 0.24} fill="none" stroke={BRAND.red} strokeWidth={3} strokeDasharray="30 240" />
      </svg>
    ),
  };
}});

reg({id: 'horizontal-blinds', ease: easeInOutCubic, fn: (p, role, c) => {
  if (role === 'out') return {style: {filter: `brightness(${1 - p * 0.4})`}};
  const N = 12, bh = c.h / N;
  const id = `hb-${c.uid}`;
  const slats = Array.from({length: N}, (_, i) => {
    const loc = easeInOutCubic(clamp((p - (i / N) * 0.35) / 0.65));
    const h = loc * bh + 1;
    return h > 1 ? <rect key={i} x={0} y={i * bh + (bh - h) / 2} width={c.w} height={h} /> : null;
  });
  return {
    defs: <SvgDefs><clipPath id={id} clipPathUnits="userSpaceOnUse">{p >= 0.99 ? <rect x={0} y={0} width={c.w} height={c.h} /> : slats.some(Boolean) ? slats : <rect x={0} y={0} width={0} height={0} />}</clipPath></SvgDefs>,
    style: {clipPath: `url(#${id})`},
    overlay: (
      <svg width={c.w} height={c.h} style={{position: 'absolute', left: 0, top: 0, opacity: bell(p) * 0.65, pointerEvents: 'none'}}>
        {Array.from({length: N}, (_, i) => <line key={i} x1={0} y1={i * bh} x2={c.w} y2={i * bh} stroke={i % 3 === 0 ? BRAND.red : BRAND.white} strokeWidth={1.5} />)}
      </svg>
    ),
  };
}});

reg({id: 'radial-iris', ease: easeInOutCubic, fn: (p, role, c) => {
  const r = Math.pow(p, 1.05) * diag(c) * 0.56;
  if (role === 'out') return {style: {transform: `scale(${1 - p * 0.1})`, filter: `brightness(${1 - p * 0.55})`}};
  return {
    style: {clipPath: circleClip(r), transform: `scale(${lerp(1.16, 1, p)})`},
    overlay: (
      <AbsoluteFill style={{pointerEvents: 'none', opacity: bell(p)}}>
        <Ring c={c} r={r} width={6} color={BRAND.red} />
        <Ring c={c} r={Math.max(12, r - 28)} width={2} dashed rot={p * 90} color={BRAND.white} />
      </AbsoluteFill>
    ),
  };
}});

reg({id: 'glitch-datamosh', ease: linear, fn: (p, role, c) => {
  const peak = Math.pow(bell(p), 1.6);
  const id = `dm-${c.uid}`;
  const shiftX = Math.sin(c.frame * 2.1) * 44 * peak;
  if (role === 'out') {
    return {defs: rgbFilter(id, peak * 65), style: {filter: `url(#${id}) contrast(${1 + peak * 0.5})`, transform: `translateX(${shiftX}px) skewX(${shiftX * 0.08}deg)`}};
  }
  const N = 10, bh = c.h / N;
  const rects = Array.from({length: N}, (_, i) => (p > (i % 3) * 0.18 + 0.15 ? <rect key={i} x={0} y={i * bh} width={c.w} height={bh + 1} /> : null)).filter(Boolean);
  return {
    defs: <SvgDefs><clipPath id={`${id}-c`} clipPathUnits="userSpaceOnUse">{p >= 0.95 ? <rect x={0} y={0} width={c.w} height={c.h} /> : rects.length ? rects : <rect x={0} y={0} width={0} height={0} />}</clipPath></SvgDefs>,
    style: {clipPath: `url(#${id}-c)`, transform: `translateX(${-shiftX * 0.5}px)`},
    overlay: (
      <AbsoluteFill style={{pointerEvents: 'none', opacity: peak * 0.9}}>
        <div style={{position: 'absolute', left: 0, top: c.h * 0.42, width: c.w, height: 14, background: BRAND.red, mixBlendMode: 'screen'}} />
      </AbsoluteFill>
    ),
  };
}});

reg({id: 'gravity-drop', ease: easeInOutQuart, fn: (p, role, c) => {
  if (role === 'out') {
    return {style: {transform: `translateY(${Math.pow(p, 2) * c.h}px) rotate(${p * 4}deg)`, filter: `brightness(${1 - p * 0.35})`}};
  }
  return {
    style: {transform: `translateY(${-(1 - p) * c.h}px) scale(${lerp(1.06, 1, p)})`},
    overlay: <div style={{position: 'absolute', left: 0, top: (1 - p) * 0, width: c.w, height: 5, background: BRAND.red, opacity: bell(p), boxShadow: `0 0 28px ${BRAND.red}`}} />,
  };
}});

reg({id: 'card-flip-3d', ease: easeInOutCubic, fn: (p, role, c) => {
  if (role === 'out') {
    const deg = clamp(p * 2) * 90;
    return {style: {backfaceVisibility: 'hidden', transform: `perspective(2400px) rotateY(${deg}deg)`, opacity: p < 0.5 ? 1 : 0, filter: `brightness(${1 - p * 0.4})`}};
  }
  const deg = (1 - clamp((p - 0.5) * 2)) * -90;
  return {
    style: {backfaceVisibility: 'hidden', transform: `perspective(2400px) rotateY(${deg}deg)`, opacity: p >= 0.5 ? 1 : 0},
    overlay: <div style={{position: 'absolute', left: c.w / 2 - 2, top: 0, width: 4, height: c.h, background: BRAND.red, opacity: Math.pow(bell(p), 3), pointerEvents: 'none'}} />,
  };
}});

reg({id: 'seamless-morph', ease: easeInOutCubic, fn: (p, role, c) => {
  const pinch = bell(p) * 0.04;
  const rx = Math.round(bell(p) * 140);
  if (role === 'out') {
    return {style: {transform: `scale(${1 + pinch})`, filter: `brightness(${1 - p * 0.22})`}};
  }
  const insY = (1 - p) * c.h * 0.14;
  const insX = (1 - p) * c.w * 0.14;
  return {
    style: {clipPath: p >= 0.98 ? undefined : `inset(${insY}px ${insX}px ${insY}px ${insX}px round ${rx}px)`, transform: `scale(${lerp(0.9, 1, p)})`},
    overlay: (
      <div style={{position: 'absolute', inset: Math.round((1 - p) * 40), border: `2px solid ${BRAND.red}`, borderRadius: rx, opacity: bell(p), pointerEvents: 'none'}} />
    ),
  };
}});

reg({id: 'infinite-scroll-wrap', ease: easeInOutQuart, fn: (p, role, c) => {
  const yOut = -p * c.h;
  const yIn = (1 - p) * c.h;
  const flt = cssBlur(0, bell(p) * 28);
  if (role === 'out') return {style: {transform: `translateY(${yOut}px)`, filter: flt}};
  return {
    style: {transform: `translateY(${yIn}px)`, filter: flt},
    overlay: <div style={{position: 'absolute', left: 0, top: yIn - 3, width: c.w, height: 6, background: BRAND.red, opacity: bell(p), boxShadow: `0 0 32px ${BRAND.red}`}} />,
  };
}});

reg({id: 'mobius-wrap', ease: easeInOutCubic, fn: (p, role, c) => {
  const twist = bell(p) * 18;
  if (role === 'out') {
    return {style: {transform: `perspective(1800px) rotateX(${p * 75}deg) skewY(${twist * 0.4}deg) scale(${1 - p * 0.25})`, filter: `brightness(${1 - p * 0.6})`}};
  }
  return {
    style: {transform: `perspective(1800px) rotateX(${-(1 - p) * 75}deg) skewY(${-twist * 0.4}deg) scale(${lerp(0.75, 1, p)})`, clipPath: `inset(${(1 - p) * c.h * 0.5}px 0px)`},
    overlay: (
      <svg width={c.w} height={c.h} style={{position: 'absolute', left: 0, top: 0, opacity: bell(p), pointerEvents: 'none'}}>
        <path d={`M 0 ${c.h * 0.5} Q ${c.w * 0.5} ${c.h * (0.2 + p * 0.6)} ${c.w} ${c.h * 0.5}`} fill="none" stroke={BRAND.red} strokeWidth={4} />
      </svg>
    ),
  };
}});

reg({id: 'parallax-tunnel-wrap', ease: easeInOutQuart, fn: (p, role, c) => {
  if (role === 'out') {
    return {style: {transform: `scale(${1 + p * 2.4})`, filter: `blur(${p * 8}px) brightness(${1 - p * 0.5})`}};
  }
  const r = Math.pow(p, 1.15) * diag(c) * 0.62;
  return {
    style: {clipPath: circleClip(r), transform: `scale(${lerp(0.45, 1, p)})`},
    overlay: (
      <AbsoluteFill style={{pointerEvents: 'none', opacity: bell(p)}}>
        {[0.3, 0.55, 0.8].map((m, idx) => (
          <div key={idx} style={{position: 'absolute', inset: Math.round((1 - p) * 160 * m), border: `2px solid ${idx === 1 ? BRAND.red : BRAND.white}`, borderRadius: 24, opacity: 0.7}} />
        ))}
      </AbsoluteFill>
    ),
  };
}});

reg({id: 'circular-pan-wrap', ease: easeInOutCubic, fn: (p, role, c) => {
  const arc = Math.sin(p * Math.PI) * 34;
  if (role === 'out') {
    return {style: {transform: `perspective(2200px) translateX(${-p * c.w}px) translateY(${-arc}px) rotateY(${-p * 18}deg)`, filter: `brightness(${1 - p * 0.3})`}};
  }
  return {
    style: {transform: `perspective(2200px) translateX(${(1 - p) * c.w}px) translateY(${arc}px) rotateY(${(1 - p) * 18}deg)`},
    overlay: <div style={{position: 'absolute', left: (1 - p) * c.w - 2, top: 0, width: 4, height: c.h, background: BRAND.red, opacity: bell(p), boxShadow: `0 0 26px ${BRAND.red}`}} />,
  };
}});

export const TRANSITION_IDS = Object.keys(TRANSITIONS);

export const TRANSITION_ALIASES: Record<string, string> = {
  'rotational-camera': 'camera-roll',
  'distortion-displacement': 'liquid',
  'digital-interference': 'glitch',
  'motion-blur': 'whip-pan',
  'metal-to-interface': 'wireframe-handoff',
};

/** Wraps a scene; applies the transition for its current role (or nothing). */
export const TransitionLayer: React.FC<{
  sceneId: string; role: 'in' | 'out' | null; p: number; type?: string; word?: string; seed?: number; children: React.ReactNode;
}> = ({sceneId, role, p, type, word, seed = 1, children}) => {
  const {width, height} = useVideoConfig();
  const frame = useCurrentFrame();
  const resolved = type ? (TRANSITION_ALIASES[type] ?? type) : undefined;
  const def = resolved ? TRANSITIONS[resolved] : undefined;
  if (!role || !def) return <>{children}</>;
  const e = clamp(def.ease(clamp(p)));
  const out = def.fn(e, role, {w: width, h: height, seed, word, frame, uid: `${sceneId}-${role}`});
  return (
    <>
      {out.defs}
      <AbsoluteFill style={out.style}>{children}</AbsoluteFill>
      {role === 'in' ? out.overlay : null}
    </>
  );
};
// keep tree-shaking from dropping easing imports used in presets
void [easeInCubic, easeInExpo, easeOutCubic];
