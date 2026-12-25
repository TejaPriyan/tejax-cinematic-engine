import React, {useMemo} from 'react';
import {AbsoluteFill} from 'remotion';
import {useScene} from '../lib/scene-context';
import {Canvas2D} from '../lib/Canvas2D';
import {BRAND, rgba} from '../lib/brand';
import {clamp, easeInOutCubic, easeOutExpo, lerp, pf, springVal} from '../lib/easing';
import {rng} from '../lib/rand';
import {
  KineticExit,
  MarqueeRule,
  MaskReveal,
  SplitFlapText,
  StatCounter,
  TerminalType,
  displayStyle,
  fitFont,
  monoStyle,
} from '../typography/Typography';
import {Particles} from '../motion/Particles';
import {SceneBackdrop, SpotlightMask} from '../motion/Effects';
import {Kicker, SafeBox} from './common';

/** Editorial metric comparison board with Glassmorphism cards & voice-synced CounterRoll */
export const StatsScene: React.FC = () => {
  const s = useScene();
  const {width: w, fps, spec, safe, revealF, frame, isLight, pal, exitFactor, combinedEnergy} = s;
  const stats = spec.stats ?? [];
  const maxW = w - safe.left - safe.right;
  const fScale = fps / 30;
  const headF = Math.max(0, revealF - Math.round(0.24 * fps));
  const bs = Math.min(w * 0.16, 175);
  return (
    <AbsoluteFill>
      <SceneBackdrop glow={0.08} x={20} y={60} light={isLight} energy={combinedEnergy} />
      <SpotlightMask x={45} y={48} light={isLight} strength={0.14} />
      <Particles mode="dust" count={24} seed={12} opacity={isLight ? 0.25 : 0.35} size={2.2} additive={!isLight} color={isLight ? BRAND.black : BRAND.red} ink={pal.ink} />
      <SafeBox>
        <KineticExit exitFactor={exitFactor} styleType={spec.exitStyle ?? 'slide-up'}>
          {spec.kicker ? <Kicker text={spec.kicker} startFrame={Math.max(0, revealF - Math.round(0.28 * fps))} /> : null}
          {spec.headline ? <div style={{position: 'absolute', top: 64, left: 0, right: 0}}><MaskReveal text={spec.headline.replace('\n', ' ')} size={fitFont(spec.headline, maxW, 74)} startFrame={headF} color={pal.ink} /></div> : null}
          <div style={{position: 'absolute', left: 0, right: 0, top: '21%', display: 'flex', flexDirection: 'column', gap: 26}}>
            {stats.map((st, i) => {
              const fallbackS = i === 0 ? Math.max(0, revealF - Math.round(0.12 * fps)) : revealF + Math.round((4 + i * 8) * fScale);
              const start = s.speechFrame(st.syncKeywords, fallbackS);
              const cardAnim = springVal(frame, Math.max(0, start - Math.round(2 * fScale)), fps, 22, 220);
              const barP = easeOutExpo(pf(frame, start, (26 * fps) / 30));
              const pulse = s.keywordPulse(st.syncKeywords);
              return (
                <div
                  key={i}
                  style={{
                    borderRadius: 22,
                    padding: '22px 26px',
                    backdropFilter: 'blur(18px)',
                    background: isLight ? 'rgba(255,255,255,0.85)' : 'rgba(19,19,26,0.78)',
                    border: `1.5px solid ${pulse > 0.18 || i === 0 ? BRAND.red : pal.line}`,
                    boxShadow: pulse > 0.18
                      ? `0 20px 44px ${rgba(BRAND.red, isLight ? 0.18 : 0.35)}`
                      : isLight
                        ? '0 14px 36px rgba(5,5,5,0.06)'
                        : '0 16px 40px rgba(0,0,0,0.4)',
                    opacity: clamp(cardAnim * 1.45),
                    transform: `translateY(${(1 - cardAnim) * 40}px) scale(${1 + pulse * 0.035})`,
                  }}
                >
                  <div style={{...monoStyle, fontSize: 21, color: BRAND.red, marginBottom: 4}}>{String(i + 1).padStart(2, '0')} / {st.label}</div>
                  <StatCounter value={st.value} startFrame={start} dur={26} decimals={st.decimals} prefix={st.prefix} suffix={st.suffix} color={pal.ink} size={Math.min(bs, maxW / (((st.prefix ?? '').length + String(st.value).length + (st.suffix ?? '').length + 1) * 0.7))} />
                  <div style={{marginTop: 12, height: 6, background: pal.line, borderRadius: 4, overflow: 'hidden'}}>
                    <div style={{height: 6, width: `${(0.45 + 0.22 * i) * barP * 100}%`, background: BRAND.red}} />
                  </div>
                  {st.source ? <div style={{...monoStyle, fontSize: 17, color: pal.muted, marginTop: 8}}>SRC · {st.source}</div> : null}
                </div>
              );
            })}
          </div>
          <div style={{position: 'absolute', left: 0, right: 0, bottom: 8}}>
            <MarqueeRule text={stats.map((x) => x.label).join('  ·  ')} color={pal.ink} borderColor={pal.line} />
          </div>
        </KineticExit>
      </SafeBox>
    </AbsoluteFill>
  );
};

/** Waveform (REAL energy curve of the uploaded audio) -> clip blocks on an editing timeline + playhead */
export const TimelineScene: React.FC = () => {
  const s = useScene();
  const {width: w, height: h, fps, spec, safe, revealF, frame, local, time, analysis, isLight, pal, exitFactor, combinedEnergy} = s;
  const fScale = fps / 30;
  const headF = Math.max(0, revealF - Math.round(0.22 * fps));
  const NB = 48;
  const m = easeInOutCubic(clamp((local - 1.0) / 1.4));
  const clips = useMemo(() => {
    const R = rng(17);
    return Array.from({length: NB / 6}, (_, c) => ({track: Math.floor(R() * 4), x0: (c / 8) * 0.98, w: 0.09 + R() * 0.05}));
  }, []);
  const {hop_seconds, values} = analysis.energy_curve;
  const tw = w - safe.left - safe.right;
  const x0 = safe.left;
  const cy = h * 0.42;
  const lines = (spec.headline ?? '').split('\n');
  const fs = Math.min(...lines.map((l) => fitFont(l, tw, w * 0.11)), w * 0.11);
  const total = analysis.duration || 45;
  const playhead = x0 + (time / total) * tw;
  return (
    <AbsoluteFill>
      <SceneBackdrop glow={0.07} y={42} light={isLight} energy={combinedEnergy} />
      <Canvas2D
        width={w}
        height={h}
        draw={(ctx) => {
          const colW = tw / NB;
          for (let i = 0; i < NB; i++) {
            const t = ((i + 0.5) / NB) * total;
            const e = values[Math.min(values.length - 1, Math.floor(t / hop_seconds))] ?? 0;
            const wvH = 30 + e * 380;
            const wx = x0 + i * colW + colW * 0.15, ww = colW * 0.7, wy = cy - wvH / 2;
            const c = Math.floor(i / 6), cl = clips[c], k = i % 6;
            const tx = x0 + cl.x0 * tw + (k / 6) * cl.w * tw;
            const tww = (cl.w * tw) / 6 - 2;
            const ty = h * 0.3 + cl.track * 120, th = 84;
            const X = lerp(wx, tx, m), Y = lerp(wy, ty, m), W = lerp(ww, Math.max(2, tww), m), H = lerp(wvH, th, m);
            const lit = Math.abs(X - playhead) < 20;
            ctx.fillStyle = m > 0.5 ? (cl.track % 2 ? rgba(BRAND.red, 0.9) : rgba(pal.ink, 0.85)) : lit ? BRAND.red : pal.sub;
            ctx.globalAlpha = lerp(0.9, 1, m);
            ctx.fillRect(X, Y, W, H);
            ctx.globalAlpha = 1;
          }
          if (m > 0.3) {
            ctx.strokeStyle = pal.line;
            for (let t = 0; t < 4; t++) { ctx.beginPath(); ctx.moveTo(x0, h * 0.3 + t * 120 + 42); ctx.lineTo(x0 + tw, h * 0.3 + t * 120 + 42); ctx.globalAlpha = (m - 0.3) * 1.4; ctx.stroke(); }
            ctx.globalAlpha = 1;
          }
          ctx.fillStyle = BRAND.red;
          ctx.fillRect(playhead - 1.5, h * 0.2, 3, h * 0.46);
        }}
      />
      <SafeBox>
        <KineticExit exitFactor={exitFactor} styleType={spec.exitStyle ?? 'slide-up'}>
          {spec.kicker ? <Kicker text={spec.kicker} startFrame={Math.max(0, revealF - Math.round(0.28 * fps))} /> : null}
          <div style={{position: 'absolute', left: 0, right: 0, bottom: 0}}>
            {lines.map((l, i) => <MaskReveal key={i} text={l} size={fs} startFrame={headF + Math.round(i * 4 * fScale)} color={i === lines.length - 1 && lines.length > 1 ? BRAND.red : pal.ink} />)}
          </div>
          <div style={{position: 'absolute', right: 0, top: 70, ...monoStyle, fontSize: 24, color: pal.muted, opacity: easeOutExpo(pf(frame, revealF + Math.round(6 * fScale), 12 * fScale))}}>
            TC {String(Math.floor(time / 60)).padStart(2, '0')}:{(time % 60).toFixed(2).padStart(5, '0')}
          </div>
        </KineticExit>
      </SafeBox>
    </AbsoluteFill>
  );
};

/** Sleek Linear/Apple-style terminal spec sheet card with SplitFlap header & KineticExit */
export const TerminalScene: React.FC = () => {
  const s = useScene();
  const {width: w, fps, spec, safe, revealF, frame, isLight, pal, exitFactor, combinedEnergy} = s;
  const fScale = fps / 30;
  const headF = Math.max(0, revealF - Math.round(0.24 * fps));
  const tw = w - safe.left - safe.right;
  const pP = springVal(frame, Math.max(0, revealF - Math.round(0.2 * fps)), fps, 26, 200);
  const lines = (spec.headline ?? '').split('\n');
  const fs = Math.min(...lines.map((l) => fitFont(l, tw, w * 0.12)), w * 0.12);
  return (
    <AbsoluteFill>
      <SceneBackdrop glow={0.08} x={70} y={60} light={isLight} energy={combinedEnergy} />
      <SpotlightMask x={50} y={50} light={isLight} strength={0.14} />
      <SafeBox>
        <KineticExit exitFactor={exitFactor} styleType={spec.exitStyle ?? 'blur-away'}>
          {spec.kicker ? <Kicker text={spec.kicker} startFrame={Math.max(0, revealF - Math.round(0.28 * fps))} /> : null}
          <div style={{position: 'absolute', top: 68, left: 0, right: 0}}>
            {lines.map((l, i) =>
              i === 0 ? (
                <div key={i}><SplitFlapText text={l} startFrame={headF} size={fs} color={pal.ink} stagger={1.0} /></div>
              ) : (
                <MaskReveal key={i} text={l} size={fs} startFrame={headF + Math.round(i * 3 * fScale)} color={BRAND.red} />
              ),
            )}
          </div>
          <div
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              top: '31%',
              borderRadius: 22,
              overflow: 'hidden',
              border: `1.5px solid ${isLight ? 'rgba(5,5,5,0.22)' : 'rgba(201,205,210,0.28)'}`,
              background: 'rgba(12,12,16,0.92)',
              backdropFilter: 'blur(18px)',
              opacity: clamp(pP * 1.4),
              transform: `translateY(${(1 - pP) * 44}px) scale(${0.96 + 0.04 * pP})`,
              boxShadow: isLight ? '0 24px 60px rgba(5,5,5,0.16)' : '0 24px 60px rgba(0,0,0,0.65)',
            }}
          >
            <div style={{display: 'flex', gap: 10, padding: '18px 22px', borderBottom: '1px solid rgba(255,255,255,0.12)', alignItems: 'center'}}>
              {[BRAND.red, BRAND.grey, BRAND.grey].map((c, i) => <div key={i} style={{width: 12, height: 12, borderRadius: 6, background: c}} />)}
              <div style={{...monoStyle, fontSize: 18, marginLeft: 14, color: BRAND.grey}}>tejax://specs</div>
            </div>
            <div style={{padding: '28px 28px', minHeight: 360}}>
              <TerminalType lines={spec.terminal ?? ['$ tejax --ready']} startFrame={revealF} size={Math.min(32, tw / 26)} charsPerFrame={2.4} />
            </div>
          </div>
          <div style={{position: 'absolute', left: 0, right: 0, bottom: 8}}>
            <MarqueeRule text={spec.marquee ?? 'VERIFIED MODEL SPECIFICATION'} color={pal.ink} borderColor={pal.line} />
          </div>
        </KineticExit>
      </SafeBox>
    </AbsoluteFill>
  );
};
export {displayStyle};
