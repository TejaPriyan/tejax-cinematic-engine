import React from 'react';
import {AbsoluteFill} from 'remotion';
import {useScene} from '../lib/scene-context';
import {BRAND, rgba} from '../lib/brand';
import {clamp, easeOutExpo, lerp, pf, springVal} from '../lib/easing';
import {KineticExit, MarqueeRule, MaskReveal, SplitFlapText, displayStyle, fitFont, monoStyle} from '../typography/Typography';
import {SceneBackdrop, SpotlightMask} from '../motion/Effects';
import {Kicker, SafeBox} from './common';

/**
 * Editorial Split-Screen Comparison Scene (`type: "split"`):
 * Animated center laser divider sliding across Glassmorphism comparison halves.
 */
export const SplitScene: React.FC = () => {
  const s = useScene();
  const {width: w, fps, safe, spec, revealF, frame, isLight, pal, exitFactor, combinedEnergy} = s;
  const maxW = w - safe.left - safe.right;
  const sp = spec.split ?? {
    leftLabel: 'PREVIOUS',
    leftValue: '1.0X',
    leftSub: 'BASELINE',
    rightLabel: 'UPGRADED',
    rightValue: '2.5X',
    rightSub: 'FAST MODE',
    verdict: 'REAL-WORLD JUMP',
  };
  const lines = (spec.headline ?? 'SIDE BY\nSIDE').split('\n');
  const fs = Math.min(...lines.map((l) => fitFont(l, maxW, w * 0.14)), w * 0.14);
  const fScale = fps / 30;
  const headF = Math.max(0, revealF - Math.round(0.24 * fps));
  const splitF = s.speechFrame(sp.syncKeywords, revealF + Math.round(4 * fScale));
  const leftP = springVal(frame, Math.max(0, revealF - Math.round(0.16 * fps)), fps, 24, 210);
  const rightP = springVal(frame, splitF, fps, 22, 220);
  const divP = easeOutExpo(pf(frame, headF + Math.round(3 * fScale), 20 * fScale));
  const halfW = (maxW - 18) / 2;

  return (
    <AbsoluteFill>
      <SceneBackdrop glow={0.09} x={50} y={48} light={isLight} energy={combinedEnergy} />
      <SpotlightMask x={68} y={54} light={isLight} strength={0.14} />
      <SafeBox>
        <KineticExit exitFactor={exitFactor} styleType={spec.exitStyle ?? 'slide-up'}>
          {spec.kicker ? <Kicker text={spec.kicker} startFrame={Math.max(0, revealF - Math.round(0.28 * fps))} /> : null}
          <div style={{marginTop: 28}}>
            {lines.map((l, i) => (
              <MaskReveal key={i} text={l} size={fs} startFrame={headF + Math.round(i * 3 * fScale)} color={i === lines.length - 1 && lines.length > 1 ? BRAND.red : pal.ink} />
            ))}
          </div>

          <div style={{marginTop: 48, display: 'flex', alignItems: 'stretch', gap: 18, position: 'relative'}}>
            <div
              style={{
                width: halfW,
                borderRadius: 22,
                padding: '32px 24px',
                backdropFilter: 'blur(16px)',
                background: isLight ? 'rgba(255,255,255,0.78)' : 'rgba(20,20,26,0.72)',
                border: `1.5px solid ${pal.line}`,
                opacity: clamp(leftP * 1.4),
                transform: `translateX(${(1 - leftP) * -48}px)`,
              }}
            >
              <div style={{...monoStyle, fontSize: 19, color: pal.muted}}>{sp.leftLabel}</div>
              <div style={{...displayStyle, fontSize: fitFont(sp.leftValue, halfW - 48, 84), color: pal.sub, marginTop: 18}}>{sp.leftValue}</div>
              {sp.leftSub ? <div style={{...monoStyle, fontSize: 18, color: pal.muted, marginTop: 14}}>{sp.leftSub}</div> : null}
            </div>

            <div
              style={{
                position: 'absolute',
                left: '50%',
                top: -12,
                width: 4,
                height: `${lerp(0, 108, divP)}%`,
                background: BRAND.red,
                boxShadow: `0 0 24px ${BRAND.redGlow}`,
                transform: 'translateX(-50%)',
                zIndex: 4,
              }}
            />

            <div
              style={{
                width: halfW,
                borderRadius: 22,
                padding: '32px 24px',
                backdropFilter: 'blur(16px)',
                background: isLight ? 'rgba(255,244,244,0.92)' : 'rgba(255,48,48,0.14)',
                border: `2px solid ${BRAND.red}`,
                boxShadow: `0 22px 52px ${rgba(BRAND.red, isLight ? 0.16 : 0.34)}`,
                opacity: clamp(rightP * 1.5),
                transform: `translateX(${(1 - rightP) * 48}px) scale(${0.96 + 0.04 * rightP})`,
              }}
            >
              <div style={{...monoStyle, fontSize: 19, color: BRAND.red}}>{sp.rightLabel}</div>
              <div style={{...displayStyle, fontSize: fitFont(sp.rightValue, halfW - 48, 92), color: pal.ink, marginTop: 18}}>{sp.rightValue}</div>
              {sp.rightSub ? <div style={{...monoStyle, fontSize: 18, color: pal.ink, marginTop: 14}}>{sp.rightSub}</div> : null}
            </div>
          </div>

          {sp.verdict ? (
            <div style={{marginTop: 34, display: 'flex', justifyContent: 'center'}}>
              <SplitFlapText text={sp.verdict} startFrame={splitF + 4} size={28} mono color={BRAND.red} />
            </div>
          ) : null}

          <div style={{position: 'absolute', left: 0, right: 0, bottom: 8}}>
            <MarqueeRule text={spec.marquee ?? `${sp.leftLabel} VS ${sp.rightLabel}`} color={pal.ink} borderColor={pal.line} />
          </div>
        </KineticExit>
      </SafeBox>
    </AbsoluteFill>
  );
};
