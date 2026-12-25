import React from 'react';
import {AbsoluteFill, OffthreadVideo, staticFile} from 'remotion';
import {useScene} from '../lib/scene-context';
import {BRAND, rgba} from '../lib/brand';
import {clamp, lerp, springVal} from '../lib/easing';
import {CharReveal, HighlightSweep, KineticExit, MarqueeRule, UnderlineWipe, fitFont, monoStyle} from '../typography/Typography';
import {Kicker, SafeBox} from './common';
import {SceneBackdrop, SpotlightMask} from '../motion/Effects';

/**
 * Editorial real-footage showcase: frames real web/studio MP4 clips inside an Apple/Swiss Glassmorphic bezel
 * with word-synced CharReveal/HighlightSweep, audio-energy zoom breath, continuous MarqueeRule, and KineticExit.
 */
export const FootageScene: React.FC = () => {
  const s = useScene();
  const {width: w, fps, safe, spec, revealF, frame, p, isLight, pal, exitFactor, combinedEnergy} = s;
  const maxW = w - safe.left - safe.right;
  const lines = (spec.headline ?? '').split('\n').filter(Boolean);
  const fs = lines.length ? Math.min(...lines.map((l) => fitFont(l, maxW, w * 0.145)), w * 0.145) : 72;
  const fScale = fps / 30;
  const cardP = springVal(frame, Math.max(0, revealF - Math.round(0.26 * fps)), fps, 24, 210);
  const headF = Math.max(0, revealF - Math.round(0.18 * fps));
  const videoScale = lerp(1.0, 1.07, clamp(p)) + combinedEnergy * 0.02;
  const frameH = Math.round(maxW * (9 / 16));
  const pulse = s.keywordPulse(spec.syncKeywords ?? lines[0]?.split(/\s+/));

  return (
    <AbsoluteFill>
      <SceneBackdrop glow={0.08} x={72} y={32} light={isLight} energy={combinedEnergy} />
      <SpotlightMask x={50} y={36} light={isLight} strength={0.14} />
      <SafeBox>
        <KineticExit exitFactor={exitFactor} styleType={spec.exitStyle ?? 'slide-up'}>
          {spec.kicker ? <Kicker text={spec.kicker} startFrame={Math.max(0, revealF - Math.round(0.28 * fps))} /> : null}

          <div
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              top: 72,
              opacity: clamp(cardP * 1.45),
              transform: `translateY(${(1 - cardP) * 44}px) scale(${0.96 + 0.04 * cardP})`,
            }}
          >
            <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, ...monoStyle, fontSize: 17, color: pal.muted}}>
              <span
                style={{
                  color: BRAND.red,
                  padding: '4px 10px',
                  borderRadius: 8,
                  background: isLight ? 'rgba(255,48,48,0.08)' : 'rgba(255,48,48,0.14)',
                  border: `1px solid ${rgba(BRAND.red, 0.35)}`,
                }}
              >
                {spec.media?.badge ?? 'VERIFIED DEMO'}
              </span>
              <span>{spec.media?.source ?? 'ANTHROPIC.COM'}</span>
            </div>

            <div
              style={{
                width: maxW,
                height: frameH,
                position: 'relative',
                overflow: 'hidden',
                borderRadius: 22,
                background: pal.surface,
                border: `1.5px solid ${pulse > 0.2 ? BRAND.red : pal.line}`,
                boxShadow: isLight ? '0 24px 64px rgba(5,5,5,0.12)' : '0 24px 64px rgba(0,0,0,0.65)',
              }}
            >
              {spec.media?.src ? (
                <OffthreadVideo
                  src={staticFile(spec.media.src)}
                  muted
                  volume={0}
                  style={{
                    width: '100%',
                    height: '100%',
                    objectFit: 'cover',
                    transform: `scale(${videoScale})`,
                  }}
                />
              ) : null}
            </div>

            {spec.media?.caption ? (
              <div style={{...monoStyle, fontSize: 18, color: pal.muted, marginTop: 12}}>{spec.media.caption}</div>
            ) : null}
          </div>

          <div style={{position: 'absolute', left: 0, right: 0, top: 72 + frameH + 74}}>
            {lines.map((l, i) => {
              const tokens = l.split(/\s+/).filter((t) => t.length >= 4);
              const lf = i === 0 ? headF : s.speechFrame(tokens, revealF + Math.round(i * 4 * fScale));
              return i === lines.length - 1 && lines.length > 1 ? (
                <div key={i} style={{marginTop: 8}}>
                  <HighlightSweep text={l} startFrame={lf} size={fs} baseColor={pal.ink} />
                </div>
              ) : (
                <div key={i}>
                  <CharReveal text={l} size={fs} startFrame={lf} stagger={1.1} color={pal.ink} />
                  <UnderlineWipe startFrame={lf + Math.round(5 * fScale)} width="45%" height={4} />
                </div>
              );
            })}
          </div>

          <div style={{position: 'absolute', left: 0, right: 0, bottom: 8}}>
            <MarqueeRule
              text={spec.lines?.join('  ·  ') ?? spec.media?.caption ?? 'CLAUDE FABLE 5.2'}
              color={pal.ink}
              borderColor={pal.line}
            />
          </div>
        </KineticExit>
      </SafeBox>
    </AbsoluteFill>
  );
};
