import React, { useMemo } from 'react';
import { AbsoluteFill } from 'remotion';
import { useScene } from '../lib/scene-context';
import { BRAND, rgba } from '../lib/brand';
import { clamp, easeOutCubic, easeOutExpo, pf, springVal } from '../lib/easing';
import { rng } from '../lib/rand';
import {
  CharReveal,
  HighlightSweep,
  KineticExit,
  MarqueeRule,
  MaskClipGradient,
  MaskReveal,
  ScaleSlam,
  SplitFlapText,
  UnderlineWipe,
  VerticalStack,
  displayStyle,
  fitFont,
  monoStyle,
} from '../typography/Typography';
import { Particles, sampleTextPoints } from '../motion/Particles';
import { Flash, SceneBackdrop, SpotlightMask } from '../motion/Effects';
import { Kicker, SafeBox } from './common';

/** 0-3s: kinetic first-frame hook with ScaleSlam + CharReveal + shockwave + red accent slash. */
export const HookScene: React.FC = () => {
  const s = useScene();
  const { frame, fps, width: w, height: h, safe, spec, isLight, pal, exitFactor, combinedEnergy } = s;
  const fScale = fps / 30;
  const t30 = frame / fScale;
  const lines = spec.lines?.length ? spec.lines : (spec.headline ?? 'TEJAX').split('\n');
  const maxW = w - safe.left - safe.right;
  const fs = Math.min(...lines.map((l) => fitFont(l, maxW, w * 0.27)));
  const R = rng(Math.floor(t30) * 13 + 5);
  const sh = Math.pow(Math.max(0, 1 - t30 / 12), 2) * 20 + s.strong(0.12) * 4;
  const slashP = easeOutExpo(pf(t30, 0, 12));
  const ringP = easeOutExpo(pf(t30, 0, 26));
  const kickerF = s.speechFrame(['frontier', 'anthropic', 'everyday', 'driver'], Math.round(16 * fScale));
  return (
    <AbsoluteFill>
      <SceneBackdrop glow={0.14} y={46} light={isLight} energy={combinedEnergy} />
      <Particles mode="explosion" count={160} seed={3} startFrame={0} size={3.2} additive={!isLight} color={BRAND.red} ink={pal.ink} />
      <Particles mode="dust" count={42} seed={9} opacity={isLight ? 0.42 : 0.65} speed={1 + combinedEnergy * 0.5} additive={!isLight} color={isLight ? BRAND.black : BRAND.red} ink={pal.ink} />
      <AbsoluteFill style={{ transform: `translate(${(R() - 0.5) * sh}px, ${(R() - 0.5) * sh}px)` }}>
        <svg width={w} height={h} style={{ position: 'absolute', left: 0, top: 0 }}>
          <circle cx={w / 2} cy={h * 0.48} r={ringP * w * 0.95} fill="none" stroke={pal.ink} strokeWidth={3.5} opacity={(1 - ringP) * 0.85} />
        </svg>
        <div style={{ position: 'absolute', left: -w * 0.3, top: h * 0.562, width: w * 1.6, height: 5, background: BRAND.red, transform: `translateX(${(1 - slashP) * -w}px) rotate(-6deg)`, boxShadow: `0 0 36px ${pal.glow}`, opacity: 0.85 * Math.pow(1 - clamp(t30 / 32), 1.3) }} />
        <SafeBox style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center' }}>
          <KineticExit exitFactor={exitFactor} styleType={spec.exitStyle ?? 'scale-down'}>
            <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', height: '100%' }}>
              {lines.map((l, i) => {
                const isLast = i === lines.length - 1 && lines.length > 1;
                if (i === 0) {
                  return <ScaleSlam key={i} text={l} startFrame={0} size={fs} color={pal.ink} />;
                }
                return (
                  <div key={i} style={{ marginTop: 6 }}>
                    <CharReveal text={l} startFrame={Math.round(i * 4 * fScale)} size={fs} stagger={1.1} mode="rise" color={isLast ? BRAND.red : pal.ink} />
                  </div>
                );
              })}
              {spec.kicker ? <div style={{ marginTop: 42 }}><Kicker text={spec.kicker} startFrame={kickerF} /></div> : null}
            </div>
          </KineticExit>
        </SafeBox>
      </AbsoluteFill>
      <Flash opacity={0.26 * (1 - t30 / 6)} color={isLight ? BRAND.red : BRAND.white} />
    </AbsoluteFill>
  );
};

/** Identity reveal: Swiss VerticalStack + MaskClipGradient + HighlightSweep + voice-synced bullets + KineticExit. */
export const HeadlineScene: React.FC = () => {
  const s = useScene();
  const { frame, fps, width: w, height: h, safe, spec, revealF, local, isLight, pal, exitFactor, combinedEnergy } = s;
  const fScale = fps / 30;
  const headF = Math.max(0, revealF - Math.round(0.24 * fps));
  const lines = (spec.headline ?? '').split('\n');
  const maxW = w - safe.left - safe.right;
  const fs = Math.min(...lines.map((l) => fitFont(l, maxW, w * 0.19)));
  const beat = s.beat(0.2);
  return (
    <AbsoluteFill>
      <SceneBackdrop glow={0.09} x={80} y={30} light={isLight} energy={combinedEnergy} />
      <SpotlightMask x={45} y={34} light={isLight} strength={0.14} />
      <Particles mode="dust" count={36} seed={21} opacity={isLight ? 0.35 : 0.55} speed={1 + combinedEnergy * 0.4} additive={!isLight} color={isLight ? BRAND.black : BRAND.red} ink={pal.ink} />
      {spec.bgWord ? (
        <div style={{ position: 'absolute', right: -w * 0.06, top: h * 0.08 - local * 52, writingMode: 'vertical-rl', fontFamily: BRAND.font.display, fontWeight: 900, fontSize: w * 0.5, lineHeight: 0.9, color: 'transparent', WebkitTextStroke: `2px ${rgba(isLight ? BRAND.black : BRAND.silver, isLight ? 0.1 : 0.15)}`, whiteSpace: 'pre', textTransform: 'uppercase' }}>
          {spec.bgWord}
        </div>
      ) : null}
      <SafeBox>
        <KineticExit exitFactor={exitFactor} styleType={spec.exitStyle ?? 'slide-up'}>
          {spec.kicker ? <Kicker text={spec.kicker} startFrame={Math.max(0, revealF - Math.round(0.28 * fps))} /> : null}
          <div style={{ position: 'absolute', left: 0, right: 0, top: '18%' }}>
            {spec.typoStyle === 'mask-clip' ? (
              lines.map((l, i) =>
                i === lines.length - 1 && lines.length > 1 ? (
                  <div key={i} style={{ marginTop: 8 }}>
                    <HighlightSweep text={l} startFrame={headF + Math.round(i * 3 * fScale)} size={fs} baseColor={pal.ink} />
                  </div>
                ) : (
                  <MaskClipGradient key={i} text={l} startFrame={headF + Math.round(i * 3 * fScale)} size={fs} isLight={isLight} />
                ),
              )
            ) : (
              <>
                <VerticalStack lines={lines.slice(0, Math.max(1, lines.length - 1))} startFrame={headF} size={fs} color={pal.ink} accentLast={false} isLight={isLight} />
                {lines.length > 1 ? (
                  <div style={{ marginTop: 8 }}>
                    <HighlightSweep text={lines[lines.length - 1]} startFrame={headF + Math.round(3 * fScale)} size={fs} baseColor={pal.ink} />
                  </div>
                ) : null}
              </>
            )}
            <UnderlineWipe startFrame={headF + Math.round(6 * fScale)} width={`${(0.38 + 0.62 * beat) * 100}%`} />
          </div>
          {spec.lines?.length ? (
            <div style={{ position: 'absolute', left: 0, right: 0, bottom: 90, display: 'flex', flexDirection: 'column', gap: 14 }}>
              {spec.lines.map((ln, idx) => {
                const rowTokens = ln.split(/[\s·-]+/).filter((t) => t.length >= 3);
                const rf = s.speechFrame(rowTokens, revealF + Math.round((8 + idx * 5) * fScale));
                const p = springVal(frame, rf, fps, 24, 210);
                const pulse = s.keywordPulse(rowTokens);
                return (
                  <div key={idx} style={{ ...monoStyle, fontSize: 24, color: pulse > 0.2 ? BRAND.red : pal.ink, borderBottom: `1.5px solid ${pulse > 0.2 ? BRAND.red : pal.line}`, paddingBottom: 10, opacity: clamp(p * 1.4), transform: `translateX(${(1 - p) * 32}px) scale(${1 + pulse * 0.03})`, transformOrigin: 'left' }}>
                    <span style={{ color: BRAND.red }}>▸ </span>{ln}
                  </div>
                );
              })}
            </div>
          ) : null}
          <div style={{ position: 'absolute', left: 0, right: 0, bottom: 8 }}>
            <MarqueeRule text={spec.marquee ?? spec.lines?.join(' · ') ?? 'TEJAX'} color={pal.ink} borderColor={pal.line} />
          </div>
        </KineticExit>
      </SafeBox>
    </AbsoluteFill>
  );
};

/** TEJAX signature ending: architectural stroke reveal -> particles assemble -> crisp wordmark + SplitFlap tagline. */
export const OutroScene: React.FC = () => {
  const s = useScene();
  const { frame, fps, width: w, height: h, safe, spec, isLight, pal, combinedEnergy } = s;
  const fScale = fps / 30;
  const t30 = frame / fScale;
  const maxW = w - safe.left - safe.right;
  const word = 'TEJAX';
  const fs = fitFont(word, maxW * 0.96, w * 0.3, 0.7);
  const cy = h * 0.44;
  const targets = useMemo(() => sampleTextPoints(word, w, h, fs, cy, 6, 4), [w, h, fs, cy]);
  const strokeP = easeOutExpo(pf(t30, 0, 22));
  const crisp = easeOutCubic(pf(t30, 28, 14));
  const lineP = easeOutExpo(pf(t30, 34, 16));
  const tagF = s.speechFrame(['precision', 'compromise', 'tejax', 'tayjax'], Math.round(40 * fScale));
  const glow = 20 + s.beat(0.3) * 30;
  return (
    <AbsoluteFill>
      <SceneBackdrop glow={0.11} y={44} light={isLight} energy={combinedEnergy} />
      <Particles mode="dust" count={30} seed={5} opacity={isLight ? 0.35 : 0.5} additive={!isLight} color={isLight ? BRAND.black : BRAND.red} ink={pal.ink} />
      <svg width={w} height={h} style={{ position: 'absolute', left: 0, top: 0, pointerEvents: 'none', opacity: clamp((1 - crisp) * 1.4) * 0.85 }}>
        <rect
          x={w / 2 - maxW * 0.46}
          y={cy - fs * 0.65}
          width={maxW * 0.92}
          height={fs * 1.3}
          rx={18}
          fill="none"
          stroke={BRAND.red}
          strokeWidth={3}
          strokeDasharray={2600}
          strokeDashoffset={2600 * (1 - strokeP)}
        />
      </svg>
      <AbsoluteFill style={{ opacity: 1 - crisp }}>
        <Particles mode="assemble" count={Math.min(1700, Math.max(300, targets.length))} targets={targets} startFrame={Math.round(2 * fScale)} duration={Math.round(26 * fScale)} seed={8} size={3.4} origin={{ x: w / 2, y: cy }} additive={!isLight} ink={pal.ink} />
      </AbsoluteFill>
      <div style={{ position: 'absolute', left: 0, right: 0, top: cy - fs * 0.5, height: fs, display: 'flex', justifyContent: 'center', alignItems: 'center', opacity: crisp, clipPath: `inset(0 ${(1 - crisp) * 50}% 0 ${(1 - crisp) * 50}%)` }}>
        <div style={{ ...displayStyle, fontSize: fs, letterSpacing: 0, color: pal.ink, textShadow: `0 0 ${glow}px ${pal.glow}`, lineHeight: 1 }}>{word}</div>
      </div>
      <div style={{ position: 'absolute', left: w / 2 - (maxW * 0.5 * lineP) / 2, width: maxW * 0.5 * lineP, top: cy + fs * 0.62, height: 6, background: BRAND.red }} />
      <div style={{ position: 'absolute', left: 0, right: 0, top: cy + fs * 0.62 + 44, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <SplitFlapText text={spec.kicker ?? 'PRECISION MOTION'} startFrame={tagF} size={28} mono color={pal.ink} stagger={1.0} />
        <div style={{ ...monoStyle, fontSize: 22, marginTop: 14, color: pal.muted, opacity: easeOutExpo(pf(frame, tagF + Math.round(10 * fScale), Math.round(12 * fScale))) }}>{spec.lines?.[0] ?? 'TEJAX STUDIO'}</div>
      </div>
    </AbsoluteFill>
  );
};
export { CharReveal };
