import React from 'react';
import {AbsoluteFill} from 'remotion';
import {useScene} from '../lib/scene-context';
import type {BentoCard} from '../lib/types';
import {BRAND, rgba} from '../lib/brand';
import {clamp, lerp, springVal} from '../lib/easing';
import {
  HighlightSweep,
  KineticExit,
  MarqueeRule,
  MaskReveal,
  SplitFlapText,
  SplitWords,
  StatCounter,
  UnderlineWipe,
  displayStyle,
  fitFont,
  monoStyle,
} from '../typography/Typography';
import {SceneBackdrop, SpotlightMask} from '../motion/Effects';
import {Kicker, SafeBox} from './common';

/**
 * Apple Keynote-style Asymmetric Bento Grid: frosted Glassmorphism cards with word-synced spring physics,
 * rolling StatCounter metrics, keyword-reactive borders, moving specular sheen, and KineticExit.
 */
export const BentoScene: React.FC = () => {
  const s = useScene();
  const {width: w, fps, safe, spec, revealF, frame, p, isLight, pal, exitFactor, combinedEnergy} = s;
  const maxW = w - safe.left - safe.right;
  const lines = (spec.headline ?? '').split('\n').filter(Boolean);
  const fs = lines.length ? Math.min(...lines.map((l) => fitFont(l, maxW, w * 0.14)), w * 0.14) : 76;
  const cards: BentoCard[] =
    spec.cards ??
    (spec.lines ?? []).map((ln, i) => {
      const [tag, title] = ln.includes('·') ? ln.split('·').map((x) => x.trim()) : [`0${i + 1}`, ln];
      return {tag, title, accent: i === 0};
    });
  const beat = s.beat(0.2);
  const fScale = fps / 30;
  const headF = Math.max(0, revealF - Math.round(0.26 * fps));
  const camScale = lerp(1.045, 1.0, clamp(p * 1.4));

  return (
    <AbsoluteFill style={{transform: `scale(${camScale})`}}>
      <SceneBackdrop glow={0.08} x={78} y={24} light={isLight} energy={combinedEnergy} />
      <SpotlightMask x={65} y={38} light={isLight} strength={0.14} />
      <SafeBox>
        <KineticExit exitFactor={exitFactor} styleType={spec.exitStyle ?? 'slide-up'}>
          {spec.kicker ? <Kicker text={spec.kicker} startFrame={Math.max(0, revealF - Math.round(0.28 * fps))} /> : null}
          <div style={{marginTop: 26}}>
            {lines.map((l, i) => (
              <MaskReveal
                key={i}
                text={l}
                size={fs}
                startFrame={headF + Math.round(i * 3 * fScale)}
                color={i === lines.length - 1 && lines.length > 1 ? BRAND.red : pal.ink}
                breath={beat}
              />
            ))}
          </div>

          <div style={{marginTop: 38, display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 18}}>
            {cards.slice(0, 4).map((card, i) => {
              const t30 = frame / fScale;
              const fallbackF = i === 0 ? Math.max(0, revealF - Math.round(0.14 * fps)) : revealF + Math.round((3 + i * 7) * fScale);
              const cardF = s.speechFrame(card.syncKeywords, fallbackF);
              const anim = springVal(frame, cardF, fps, 22, 225);
              const pulse = s.keywordPulse(card.syncKeywords);
              const sheenX = ((t30 * 3 + i * 90) % 240) - 60;
              const isHero = i === 0 && cards.length === 3;
              const activeBorder = pulse > 0.18 || card.accent;
              return (
                <div
                  key={i}
                  style={{
                    gridColumn: isHero ? 'span 2' : undefined,
                    borderRadius: 24,
                    padding: '26px 24px',
                    backdropFilter: 'blur(18px)',
                    background: card.accent
                      ? isLight
                        ? 'rgba(255,244,244,0.88)'
                        : 'rgba(255,48,48,0.12)'
                      : isLight
                        ? 'rgba(255,255,255,0.84)'
                        : 'rgba(19,19,26,0.78)',
                    border: `1.5px solid ${activeBorder ? BRAND.red : pal.line}`,
                    boxShadow: pulse > 0.18
                      ? `0 20px 48px ${rgba(BRAND.red, isLight ? 0.18 : 0.35)}`
                      : isLight
                        ? '0 16px 40px rgba(5,5,5,0.06)'
                        : '0 18px 42px rgba(0,0,0,0.45)',
                    transform: `translateY(${(1 - anim) * 56}px) scale(${(0.95 + 0.05 * anim) * (1 + pulse * 0.045)})`,
                    opacity: clamp(anim * 1.5),
                    position: 'relative',
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      position: 'absolute',
                      inset: 0,
                      background: `radial-gradient(circle at ${sheenX}% 20%, ${rgba(BRAND.red, isLight ? 0.09 : 0.16 + pulse * 0.12)}, transparent 58%)`,
                      pointerEvents: 'none',
                    }}
                  />
                  <div style={{...monoStyle, fontSize: 19, color: activeBorder ? BRAND.red : pal.muted}}>{card.tag}</div>
                  {card.numericValue !== undefined ? (
                    <div style={{marginTop: 8}}>
                      <StatCounter
                        value={card.numericValue}
                        startFrame={cardF}
                        dur={22}
                        decimals={card.decimals ?? 0}
                        prefix={card.prefix ?? ''}
                        suffix={card.suffix ?? ''}
                        size={isHero ? 86 : 64}
                        color={pal.ink}
                      />
                    </div>
                  ) : card.value ? (
                    <div style={{...displayStyle, fontSize: isHero ? 86 : 64, color: pal.ink, marginTop: 8, textShadow: isLight ? '0 8px 18px rgba(5,5,5,0.06)' : '0 8px 24px rgba(0,0,0,0.5)'}}>{card.value}</div>
                  ) : null}
                  <div style={{...displayStyle, fontSize: card.value || card.numericValue !== undefined ? 28 : 38, color: card.value || card.numericValue !== undefined ? pal.sub : pal.ink, marginTop: 8, whiteSpace: 'normal', lineHeight: 1.05}}>
                    {card.title}
                  </div>
                  {card.sub ? <div style={{...monoStyle, fontSize: 17, color: pal.muted, marginTop: 8}}>{card.sub}</div> : null}
                </div>
              );
            })}
          </div>

          <div style={{position: 'absolute', left: 0, right: 0, bottom: 8}}>
            <MarqueeRule
              text={spec.marquee ?? `${spec.kicker ?? 'TEJAX'} · ${lines.join(' ')}`}
              color={pal.ink}
              borderColor={pal.line}
            />
          </div>
        </KineticExit>
      </SafeBox>
    </AbsoluteFill>
  );
};

/**
 * Swiss Editorial Kinetic Typography Poster: multi-speed sliding display strips, SplitFlapText kicker,
 * HighlightSweep + UnderlineWipe keyword sync, and continuous live motion across every frame.
 */
export const KineticPosterScene: React.FC = () => {
  const s = useScene();
  const {width: w, fps, safe, spec, revealF, frame, p, isLight, pal, exitFactor, combinedEnergy} = s;
  const maxW = w - safe.left - safe.right;
  const rows = (spec.lines?.length ? spec.lines : ['PRECISION', 'SPEED', 'SCALE']).map((x) => x.toUpperCase());
  const hl = spec.highlight ?? rows[rows.length - 1];
  const heroLines = (spec.headline ?? 'BUILT FOR\nREAL WORK').split('\n');
  const fs = Math.min(...heroLines.map((l) => fitFont(l, maxW, w * 0.15)), w * 0.15);
  const beat = s.beat(0.2);
  const fScale = fps / 30;
  const headF = Math.max(0, revealF - Math.round(0.24 * fps));

  return (
    <AbsoluteFill>
      <SceneBackdrop glow={0.09} x={24} y={50} light={isLight} energy={combinedEnergy} />
      <SpotlightMask x={50} y={45} light={isLight} strength={0.14} />
      <div style={{position: 'absolute', left: 0, right: 0, top: safe.top + 110, opacity: isLight ? 0.08 : 0.14, overflow: 'hidden', pointerEvents: 'none'}}>
        {rows.slice(0, 3).map((wd, i) => {
          const dir = i % 2 === 0 ? -1 : 1;
          const t30 = (frame * 30) / fps;
          const x = dir * ((t30 * (2.5 + i * 0.9 + combinedEnergy * 1.4)) % 420);
          return (
            <div key={i} style={{...displayStyle, fontSize: 140, lineHeight: 0.88, color: pal.ink, transform: `translateX(${x}px)`}}>
              {`${wd} · `.repeat(5)}
            </div>
          );
        })}
      </div>

      <SafeBox>
        <KineticExit exitFactor={exitFactor} styleType={spec.exitStyle ?? 'scale-down'}>
          {spec.kicker ? (
            <div style={{display: 'flex', alignItems: 'center', gap: 16}}>
              <div style={{width: 54, height: 5, background: BRAND.red}} />
              <SplitFlapText text={spec.kicker} startFrame={Math.max(0, revealF - Math.round(0.28 * fps))} size={25} mono color={pal.ink} stagger={0.8} />
            </div>
          ) : null}
          <div style={{marginTop: 64}}>
            <SplitWords text={heroLines.join(' ')} startFrame={headF} size={fs} color={pal.ink} stagger={2.5} />
            <UnderlineWipe startFrame={headF + Math.round(6 * fScale)} width="55%" />
          </div>

          <div style={{marginTop: 48, display: 'flex', flexDirection: 'column', gap: 18, alignItems: 'flex-start'}}>
            {rows.map((row, i) => {
              const rowTokens = row.split(/[\s·/$]+/).filter((t) => t.length >= 2);
              const rowF = s.speechFrame(rowTokens, revealF + Math.round((6 + i * 6) * fScale));
              const anim = springVal(frame, rowF, fps, 24, 215);
              const pulse = s.keywordPulse(rowTokens);
              const rowSize = fitFont(row, maxW - 44, 62);
              const isHi = row === hl.toUpperCase();
              return (
                <div
                  key={i}
                  style={{
                    transform: `translateX(${(1 - anim) * (i % 2 ? 70 : -70)}px) scale(${1 + pulse * 0.04})`,
                    opacity: clamp(anim * 1.5),
                  }}
                >
                  {isHi ? (
                    <HighlightSweep text={row} startFrame={rowF} size={rowSize} baseColor={pal.ink} />
                  ) : (
                    <div style={{display: 'flex', alignItems: 'center', gap: 16, borderBottom: `1.5px solid ${pulse > 0.2 ? BRAND.red : pal.line}`, paddingBottom: 10}}>
                      <span style={{...monoStyle, fontSize: 22, color: BRAND.red}}>{String(i + 1).padStart(2, '0')}</span>
                      <span style={{...displayStyle, fontSize: rowSize, color: pal.ink, letterSpacing: `${-0.02 + beat * 0.015}em`}}>{row}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div style={{position: 'absolute', left: 0, right: 0, bottom: 8}}>
            <div style={{height: 4, width: `${lerp(20, 100, clamp(p))}%`, background: BRAND.red, marginBottom: 14}} />
            <MarqueeRule text={spec.marquee ?? rows.join(' · ')} color={pal.ink} borderColor={pal.line} />
          </div>
        </KineticExit>
      </SafeBox>
    </AbsoluteFill>
  );
};
