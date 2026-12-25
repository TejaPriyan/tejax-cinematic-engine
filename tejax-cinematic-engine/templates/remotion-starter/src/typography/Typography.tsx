import React, {useMemo} from 'react';
import {useCurrentFrame, useVideoConfig} from 'remotion';
import {BRAND, rgba} from '../lib/brand';
import type {AudioAnalysis, ExitStyle} from '../lib/types';
import {clamp, easeOutBack, easeOutCubic, pf, springVal} from '../lib/easing';
import {getCaptionWindow} from '../audio/sync';
import {rng} from '../lib/rand';

/** font size that makes `text` fit `maxW` cleanly across system display fonts (bold caps ~0.76em width headroom) */
export const fitFont = (text: string, maxW: number, maxSize: number, k = 0.76) =>
  Math.min(maxSize, maxW / (Math.max(1, text.length) * k));

export const displayStyle: React.CSSProperties = {
  fontFamily: BRAND.font.display,
  fontWeight: 900,
  textTransform: 'uppercase',
  lineHeight: 0.94,
  letterSpacing: '-0.025em',
  color: BRAND.white,
  whiteSpace: 'pre',
  textRendering: 'geometricPrecision',
};
export const monoStyle: React.CSSProperties = {
  fontFamily: BRAND.font.mono,
  fontWeight: 600,
  textTransform: 'uppercase',
  letterSpacing: '0.18em',
  color: BRAND.silver,
  whiteSpace: 'pre',
};

/** Exit choreography wrapper: smoothly exits text cleanly into the outgoing transition overlap without blanking out prematurely */
export const KineticExit: React.FC<{
  exitFactor: number;
  styleType?: ExitStyle;
  children: React.ReactNode;
}> = ({exitFactor, styleType = 'slide-up', children}) => {
  if (exitFactor <= 0.001) return <>{children}</>;
  const e = clamp(exitFactor);
  let transform = `translateY(${-e * 34}px)`;
  let filter: string | undefined;
  if (styleType === 'scale-down') {
    transform = `scale(${1 - e * 0.1})`;
  } else if (styleType === 'blur-away') {
    transform = `scale(${1 + e * 0.05}) translateY(${-e * 14}px)`;
    filter = `blur(${(e * 6).toFixed(1)}px)`;
  }
  return (
    <div style={{width: '100%', height: '100%', position: 'relative', opacity: clamp(1 - e * 0.85), transform, filter}}>
      {children}
    </div>
  );
};

/** Character-by-character spring reveal (rise | blur | flip) - FPS independent */
export const CharReveal: React.FC<{
  text: string; startFrame: number; size: number; stagger?: number; dur?: number;
  color?: string; mode?: 'rise' | 'blur' | 'flip'; style?: React.CSSProperties;
}> = ({text, startFrame, size, stagger = 1.1, dur = 16, color = BRAND.white, mode = 'rise', style}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  void dur;
  const fScale = fps / 30;
  return (
    <div style={{...displayStyle, fontSize: size, color, perspective: 900, display: 'inline-block', ...style}}>
      {[...text].map((ch, i) => {
        const p = springVal(frame, startFrame + i * stagger * fScale, fps, 24, 230);
        const tf = mode === 'flip' ? `rotateX(${(1 - p) * -90}deg)` : `translateY(${(1 - p) * size * 0.48}px)`;
        return (
          <span
            key={i}
            style={{
              display: 'inline-block',
              opacity: clamp(p * 1.5),
              transform: tf,
              transformOrigin: '50% 100%',
              filter: mode === 'blur' ? `blur(${Math.max(0, 1 - p) * 10}px)` : undefined,
            }}
          >
            {ch === ' ' ? '\u00A0' : ch}
          </span>
        );
      })}
    </div>
  );
};

/** Mechanical Airport Split-Flap Character Reveal - FPS independent */
const FLAP_DECK = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.+%$-/';
export const SplitFlapText: React.FC<{
  text: string; startFrame: number; size: number; color?: string; mono?: boolean; stagger?: number; style?: React.CSSProperties;
}> = ({text, startFrame, size, color = BRAND.white, mono = false, stagger = 1.4, style}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t30 = (frame * 30) / fps;
  const s30 = (startFrame * 30) / fps;
  const chars = [...text.toUpperCase()];
  return (
    <div style={{...(mono ? monoStyle : displayStyle), fontSize: size, color, display: 'inline-flex', perspective: 700, ...style}}>
      {chars.map((target, i) => {
        const u = clamp((t30 - (s30 + i * stagger)) / 10);
        if (target === ' ') return <span key={i} style={{display: 'inline-block', width: '0.32em'}} />;
        const flipAngle = u < 1 ? Math.sin(u * Math.PI * 3) * 48 : 0;
        const shown = u >= 0.99 ? target : FLAP_DECK[(Math.floor(u * 6) + i * 5) % FLAP_DECK.length];
        return (
          <span
            key={i}
            style={{
              display: 'inline-block',
              opacity: clamp(u * 2.5),
              transform: `rotateX(${flipAngle}deg) translateY(${(1 - easeOutCubic(u)) * 10}px)`,
              color: u >= 0.99 ? color : BRAND.red,
            }}
          >
            {shown}
          </span>
        );
      })}
    </div>
  );
};

/** Scale-Slam Headline: slams from 240% down onto 100% with spring punch + motion blur */
export const ScaleSlam: React.FC<{
  text: string; startFrame: number; size: number; color?: string; style?: React.CSSProperties;
}> = ({text, startFrame, size, color = BRAND.white, style}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const sp = springVal(frame, startFrame, fps, 19, 270);
  const scale = 1 + (1 - sp) * 1.4;
  const blur = Math.max(0, 1 - sp) * 12;
  return (
    <div
      style={{
        ...displayStyle,
        fontSize: size,
        color,
        opacity: clamp(sp * 2.2),
        transform: `scale(${scale})`,
        filter: blur > 0.2 ? `blur(${blur.toFixed(1)}px)` : undefined,
        textShadow: `0 ${Math.round((1 - sp) * 28 + 8)}px 30px rgba(0,0,0,0.22)`,
        ...style,
      }}
    >
      {text}
    </div>
  );
};

/** Mask-Clip Gradient Text: editorial display typography filled with a slow moving highlight shimmer */
export const MaskClipGradient: React.FC<{
  text: string; startFrame: number; size: number; isLight?: boolean; style?: React.CSSProperties;
}> = ({text, startFrame, size, isLight = false, style}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const p = springVal(frame, startFrame, fps, 24, 210);
  const t30 = (frame * 30) / fps;
  const shift = ((t30 * 2.2) % 200) - 50;
  const grad = isLight
    ? `linear-gradient(110deg, #050505 ${shift}%, #FF3030 ${shift + 22}%, #050505 ${shift + 44}%)`
    : `linear-gradient(110deg, #FFFFFF ${shift}%, #FF3030 ${shift + 24}%, #C9CDD2 ${shift + 48}%)`;
  return (
    <div style={{overflow: 'hidden', padding: '4px 0'}}>
      <div
        style={{
          ...displayStyle,
          fontSize: size,
          backgroundImage: grad,
          WebkitBackgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
          transform: `translateY(${(1 - p) * 108}%)`,
          ...style,
        }}
      >
        {text}
      </div>
    </div>
  );
};

/** Vertical Stacking Typographic Tower with depth shadows */
export const VerticalStack: React.FC<{
  lines: string[]; startFrame: number; size: number; color?: string; accentLast?: boolean; isLight?: boolean;
}> = ({lines, startFrame, size, color = BRAND.white, accentLast = true, isLight = false}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const fScale = fps / 30;
  return (
    <div style={{display: 'flex', flexDirection: 'column', gap: size * 0.08}}>
      {lines.map((ln, i) => {
        const p = springVal(frame, startFrame + i * 4 * fScale, fps, 22, 220);
        const isLast = accentLast && i === lines.length - 1 && lines.length > 1;
        return (
          <div key={i} style={{overflow: 'hidden'}}>
            <div
              style={{
                ...displayStyle,
                fontSize: size,
                color: isLast ? BRAND.red : color,
                transform: `translateY(${(1 - p) * 112}%) skewY(${(1 - p) * -4}deg)`,
                textShadow: isLight ? '0 10px 24px rgba(5,5,5,0.08)' : '0 14px 36px rgba(0,0,0,0.65)',
              }}
            >
              {ln}
            </div>
          </div>
        );
      })}
    </div>
  );
};

/** Editorial Underline Wipe underneath spoken keywords */
export const UnderlineWipe: React.FC<{
  startFrame: number; width?: string | number; color?: string; height?: number;
}> = ({startFrame, width = '100%', color = BRAND.red, height = 5}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const p = clamp(springVal(frame, startFrame, fps, 24, 210));
  return (
    <div
      style={{
        height,
        width,
        background: color,
        transformOrigin: 'left',
        transform: `scaleX(${p})`,
        borderRadius: 3,
        marginTop: 8,
      }}
    />
  );
};

/** Editorial masked line reveal with Keynote spring curve & subtle continuous tracking breath */
export const MaskReveal: React.FC<{
  text: string; startFrame: number; size: number; dur?: number; color?: string;
  mono?: boolean; style?: React.CSSProperties; direction?: 'up' | 'down'; breath?: number;
}> = ({text, startFrame, size, dur = 18, color = BRAND.white, mono = false, style, direction = 'up', breath = 0}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  void dur;
  const p = springVal(frame, startFrame, fps, 26, 200);
  const dir = direction === 'up' ? 1 : -1;
  const t30 = (frame * 30) / fps;
  const drift = Math.sin(t30 * 0.08) * 0.008 + breath * 0.012;
  return (
    <div style={{overflow: 'hidden', paddingBottom: size * 0.08, paddingTop: size * 0.04}}>
      <div
        style={{
          ...(mono ? monoStyle : displayStyle),
          fontSize: size,
          color,
          letterSpacing: mono ? `${0.18 + drift}em` : `${-0.025 + drift}em`,
          transform: `translateY(${(1 - p) * 112 * dir}%)`,
          ...style,
        }}
      >
        {text}
      </div>
    </div>
  );
};

/** Kinetic word wipe: spring-damped word-by-word choreography with subtle skew settle */
export const SplitWords: React.FC<{
  text: string; startFrame: number; size: number; color?: string; stagger?: number;
}> = ({text, startFrame, size, color = BRAND.white, stagger = 3}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const fScale = fps / 30;
  return (
    <div style={{display: 'flex', flexWrap: 'wrap', gap: size * 0.24, justifyContent: 'center'}}>
      {text.split(' ').map((w, i) => {
        const p = springVal(frame, startFrame + i * stagger * fScale, fps, 24, 220);
        const side = i % 2 === 0 ? -1 : 1;
        return (
          <span
            key={i}
            style={{
              ...displayStyle,
              fontSize: size,
              color,
              opacity: clamp(p * 1.6),
              transform: `translateY(${(1 - p) * 44}px) skewX(${(1 - p) * side * -10}deg)`,
              display: 'inline-block',
            }}
          >
            {w}
          </span>
        );
      })}
    </div>
  );
};

/** Editorial Highlight Pill: red box wipes behind keyword with synchronized clip-path ink inversion */
export const HighlightSweep: React.FC<{
  text: string; startFrame: number; size: number; baseColor?: string; pillColor?: string; activeTextColor?: string;
}> = ({text, startFrame, size, baseColor = BRAND.white, pillColor = BRAND.red, activeTextColor = BRAND.white}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const p = clamp(springVal(frame, startFrame, fps, 28, 190));
  const hideRight = Math.max(0, (1 - p) * 100);
  return (
    <div style={{position: 'relative', display: 'inline-block', padding: '8px 18px'}}>
      <div style={{...displayStyle, fontSize: size, color: baseColor, position: 'relative'}}>
        {text}
      </div>
      <div
        style={{
          position: 'absolute',
          inset: 0,
          padding: '8px 18px',
          background: pillColor,
          borderRadius: 8,
          clipPath: `inset(0 ${hideRight.toFixed(2)}% 0 0 round 8px)`,
          pointerEvents: 'none',
        }}
      >
        <div style={{...displayStyle, fontSize: size, color: activeTextColor}}>
          {text}
        </div>
      </div>
    </div>
  );
};

/** Continuous hairline-framed kinetic marquee ticker so frames never freeze like statues - FPS independent */
export const MarqueeRule: React.FC<{
  text: string; color?: string; borderColor?: string; accent?: string; speed?: number; size?: number;
}> = ({text, color = BRAND.white, borderColor = 'rgba(255,255,255,0.16)', accent = BRAND.red, speed = 2.6, size = 20}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const chunk = `${text.toUpperCase()}   ◆   `;
  const repeated = chunk.repeat(6);
  const t30 = (frame * 30) / fps;
  const shift = -((t30 * speed) % 900);
  return (
    <div style={{width: '100%', overflow: 'hidden', borderTop: `1px solid ${borderColor}`, borderBottom: `1px solid ${borderColor}`, padding: '10px 0'}}>
      <div style={{...monoStyle, fontSize: size, color, whiteSpace: 'pre', transform: `translateX(${shift}px)`}}>
        <span style={{color: accent}}>▸ </span>
        {repeated}
      </div>
    </div>
  );
};

/** Word-level Kinetic Voice Captions synced directly to WordBoundary timestamps */
export const SyncCaptionBar: React.FC<{
  analysis: AudioAnalysis;
  time: number;
  isLight: boolean;
  safeLeft: number;
  safeRight: number;
  safeBottom: number;
}> = ({analysis, time, isLight, safeLeft, safeRight, safeBottom}) => {
  const win = getCaptionWindow(analysis, time, 4);
  if (!win.words.length) return null;
  const bgPill = isLight ? 'rgba(255,255,255,0.88)' : 'rgba(12,12,16,0.86)';
  const borderCol = isLight ? 'rgba(5,5,5,0.14)' : 'rgba(255,255,255,0.18)';
  const pastInk = isLight ? '#050505' : '#FFFFFF';
  const futureInk = isLight ? 'rgba(5,5,5,0.38)' : 'rgba(255,255,255,0.42)';
  return (
    <div
      style={{
        position: 'absolute',
        left: safeLeft,
        right: safeRight,
        bottom: Math.max(40, safeBottom - 118),
        display: 'flex',
        justifyContent: 'center',
        pointerEvents: 'none',
      }}
    >
      <div
        style={{
          display: 'inline-flex',
          flexWrap: 'wrap',
          justifyContent: 'center',
          alignItems: 'center',
          gap: 12,
          padding: '12px 24px',
          borderRadius: 16,
          background: bgPill,
          border: `1.5px solid ${borderCol}`,
          backdropFilter: 'blur(14px)',
          boxShadow: isLight ? '0 12px 32px rgba(5,5,5,0.1)' : '0 12px 36px rgba(0,0,0,0.6)',
        }}
      >
        {win.words.map((w, idx) => {
          const isAct = w.state === 'active';
          const pop = isAct ? 1 + 0.08 * easeOutBack(clamp(w.progress * 2.2)) : 1;
          return (
            <span
              key={`${w.start}-${idx}`}
              style={{
                fontFamily: BRAND.font.display,
                fontWeight: 900,
                fontSize: 32,
                letterSpacing: '-0.015em',
                textTransform: 'uppercase',
                padding: isAct ? '2px 10px' : '2px 2px',
                borderRadius: 8,
                background: isAct ? BRAND.red : 'transparent',
                color: isAct ? BRAND.white : w.state === 'past' ? pastInk : futureInk,
                transform: `scale(${pop})`,
                transition: 'none',
              }}
            >
              {w.word}
            </span>
          );
        })}
      </div>
    </div>
  );
};

/** Pseudo-3D extruded text (stacked shadows) */
export const Extruded3D: React.FC<{
  text: string; size: number; depth?: number; angle?: number; face?: string; side?: string;
  rotateY?: number; rotateX?: number;
}> = ({text, size, depth = 22, angle = 40, face = BRAND.white, side = '#8a1414', rotateY = 0, rotateX = 0}) => {
  const dx = Math.cos((angle * Math.PI) / 180), dy = Math.sin((angle * Math.PI) / 180);
  const shadows = Array.from({length: depth}, (_, i) => {
    const k = i + 1;
    const shade = Math.round(160 - (k / depth) * 110);
    return `${(dx * k).toFixed(1)}px ${(dy * k).toFixed(1)}px 0 rgb(${shade},${Math.round(shade * 0.15)},${Math.round(shade * 0.15)})`;
  }).join(',');
  return (
    <div style={{perspective: 1200}}>
      <div
        style={{
          ...displayStyle, fontSize: size, color: face, textShadow: shadows + `,0 0 ${size * 0.4}px ${rgba(BRAND.red, 0.35)}`,
          transform: `rotateY(${rotateY}deg) rotateX(${rotateX}deg)`, transformStyle: 'preserve-3d', display: 'inline-block',
        }}
        data-side={side}
      >
        {text}
      </div>
    </div>
  );
};

/** Glitch text: red/white channel split + sliced bands, intensity 0..1 (deterministic & FPS independent) */
export const GlitchText: React.FC<{text: string; size: number; intensity: number; color?: string}> = ({
  text, size, intensity, color = BRAND.white,
}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const f30 = Math.floor((frame * 30) / fps);
  const R = rng(f30 * 977 + 13);
  const off = intensity * size * 0.08 * (R() > 0.5 ? 1 : -1);
  const bands = Array.from({length: 5}, () => ({top: R() * 90, h: 4 + R() * 12, dx: (R() - 0.5) * size * 0.6 * intensity}));
  const layer = (c: string, dx: number, op: number, key: string, clip?: string) => (
    <div
      key={key}
      style={{
        ...displayStyle, fontSize: size, color: c, position: 'absolute', left: 0, top: 0, opacity: op,
        transform: `translateX(${dx}px)`, clipPath: clip, mixBlendMode: c === BRAND.red ? 'screen' : undefined,
      }}
    >
      {text}
    </div>
  );
  return (
    <div style={{position: 'relative', display: 'inline-block'}}>
      <div style={{...displayStyle, fontSize: size, color, opacity: 0}}>{text}</div>
      {layer(BRAND.red, -off, intensity > 0.02 ? 0.9 : 0, 'r')}
      {layer(color, 0, 1, 'w')}
      {bands.map((b, i) => (intensity > 0.05 ? layer(i % 2 ? BRAND.red : color, b.dx, 1, 'b' + i, `inset(${b.top}% 0 ${100 - b.top - b.h}% 0)`) : null))}
    </div>
  );
};

/** Typography fragmentation / collapse: progress 0 (intact) -> 1 (shattered) */
export const FragmentText: React.FC<{text: string; size: number; progress: number; seed?: number; color?: string}> = ({
  text, size, progress, seed = 5, color = BRAND.white,
}) => {
  const {width} = useVideoConfig();
  const bands = useMemo(() => {
    const R = rng(seed);
    return Array.from({length: 9}, (_, i) => ({i, dx: (R() - 0.5) * 2, dy: (R() - 0.5) * 0.6, rot: (R() - 0.5) * 14}));
  }, [seed]);
  const e = easeOutCubic(clamp(progress));
  return (
    <div style={{position: 'relative', display: 'inline-block'}}>
      <div style={{...displayStyle, fontSize: size, opacity: 0}}>{text}</div>
      {bands.map((b) => (
        <div
          key={b.i}
          style={{
            ...displayStyle, fontSize: size, color, position: 'absolute', left: 0, top: 0,
            clipPath: `inset(${(b.i / 9) * 100}% 0 ${100 - ((b.i + 1) / 9) * 100}% 0)`,
            transform: `translate(${b.dx * e * width * 0.45}px, ${b.dy * e * size}px) rotate(${b.rot * e}deg)`,
            opacity: 1 - e * e,
          }}
        >
          {text}
        </div>
      ))}
    </div>
  );
};

export const StatCounter: React.FC<{
  value: number; startFrame: number; dur?: number; decimals?: number; prefix?: string; suffix?: string;
  size: number; color?: string;
}> = ({value, startFrame, dur = 36, decimals = 0, prefix = '', suffix = '', size, color = BRAND.white}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const durScaled = Math.max(1, (dur * fps) / 30);
  const p = clamp((frame - startFrame) / durScaled);
  const eased = 1 - Math.pow(2, -10 * p);
  const val = p >= 1 ? 1 : eased;
  const txt = (value * val).toLocaleString('en-US', {minimumFractionDigits: decimals, maximumFractionDigits: decimals});
  const pop = 1 + 0.04 * Math.sin(Math.PI * p);
  return (
    <span style={{...displayStyle, fontSize: size, color, fontVariantNumeric: 'tabular-nums', opacity: 0.28 + 0.72 * clamp(val * 6), transform: `scale(${pop})`, display: 'inline-block'}}>
      {prefix}{txt}{suffix}
    </span>
  );
};

/** Terminal typography: types lines sequentially with a blinking caret (FPS independent) */
export const TerminalType: React.FC<{
  lines: string[]; startFrame: number; size: number; charsPerFrame?: number; maxWidthChars?: number;
}> = ({lines, startFrame, size, charsPerFrame = 1.3, maxWidthChars}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const fScale = 30 / fps;
  const typed = Math.max(0, Math.floor((frame - startFrame) * charsPerFrame * fScale));
  let remaining = typed;
  const caretOn = Math.floor((frame * fScale) / 8) % 2 === 0;
  return (
    <div style={{fontFamily: BRAND.font.mono, fontSize: size, lineHeight: 1.5, color: BRAND.white, whiteSpace: 'pre'}}>
      {lines.map((ln, i) => {
        const clipped = maxWidthChars ? ln.slice(0, maxWidthChars) : ln;
        const shown = clipped.slice(0, Math.max(0, remaining));
        const active = remaining >= 0 && remaining <= clipped.length;
        remaining -= clipped.length + 6;
        const isCmd = clipped.startsWith('$');
        return (
          <div key={i} style={{color: isCmd ? BRAND.white : BRAND.silver, opacity: shown.length ? 1 : 0}}>
            {isCmd ? <span style={{color: BRAND.red}}>{shown.slice(0, 1)}</span> : null}
            {isCmd ? shown.slice(1) : shown}
            {active && caretOn ? <span style={{color: BRAND.red}}>█</span> : null}
          </div>
        );
      })}
    </div>
  );
};
