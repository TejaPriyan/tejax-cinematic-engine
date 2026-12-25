import React from 'react';
import { AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame } from 'remotion';
import { SceneContext } from './lib/scene-context';
import type { ReelProps } from './lib/types';
import { SCENES } from './scenes';
import { TransitionLayer } from './transitions/library';
import { FilmGrain, ReelProgressBar, Vignette, colorGradeFilter } from './motion/Effects';
import { BRAND, paletteFor } from './lib/brand';
import { beatEnv, combinedEnergyAt } from './audio/sync';
import { hashStr } from './lib/rand';
import { SyncCaptionBar } from './typography/Typography';

const SceneWithTransitions: React.FC<{
  id: string; durF: number; inF: number; outF: number; inType?: string; outType?: string; outWord?: string; inWord?: string; children: React.ReactNode;
}> = ({ id, durF, inF, outF, inType, outType, outWord, inWord, children }) => {
  const frame = useCurrentFrame();
  let role: 'in' | 'out' | null = null, p = 0, type: string | undefined, word: string | undefined;
  if (inF > 0 && inType && frame < inF) { role = 'in'; p = (frame + 0.5) / inF; type = inType; word = inWord; }
  else if (outF > 0 && outType && frame >= durF - outF) { role = 'out'; p = (frame - (durF - outF) + 0.5) / outF; type = outType; word = outWord; }
  return <TransitionLayer sceneId={id} role={role} p={p} type={type} word={word} seed={hashStr(id) % 997}>{children}</TransitionLayer>;
};

export const TejaxReel: React.FC<ReelProps> = ({ project, analysis }) => {
  const { meta, scenes } = project;
  const fps = meta.fps;
  const frame = useCurrentFrame();
  const t = frame / fps;
  const totalF = Math.max(1, Math.round(meta.durationSeconds * fps));
  const F = scenes.map((s) => ({ startF: Math.round(s.start * fps), durF: Math.max(1, Math.round(s.duration * fps)) }));
  const outro = scenes.find((s) => s.type === 'outro');
  const hideBug = t < 1.6 || (outro ? t >= outro.start : false);
  const pulse = 1 + 0.008 * beatEnv(t, analysis.strong_beats, 0.18) + 0.014 * combinedEnergyAt(t, analysis);
  const pal = paletteFor(meta.theme);
  const grade = colorGradeFilter(meta.colorGrade);
  const showCaptions = meta.showCaptions !== false && !outro?.start ? true : meta.showCaptions !== false && t < (outro?.start ?? meta.durationSeconds);

  return (
    <AbsoluteFill style={{ backgroundColor: pal.bg, filter: grade }}>
      {meta.audioFile ? <Audio src={staticFile(meta.audioFile)} /> : null}
      {meta.sfxFile ? <Audio src={staticFile(meta.sfxFile)} volume={meta.sfxVolume ?? 0.5} /> : null}
      <AbsoluteFill style={{ transform: `scale(${pulse})` }}>
        {scenes.map((s, i) => {
          const Comp = SCENES[s.type];
          if (!Comp) return null;
          const prev = i > 0 ? scenes[i - 1] : undefined;
          const inF = prev?.transitionOut ? Math.round(prev.transitionOut.duration * fps) : 0;
          const outF = s.transitionOut ? Math.round(s.transitionOut.duration * fps) : 0;
          return (
            <Sequence key={s.id} from={F[i].startF} durationInFrames={F[i].durF} layout="none">
              <SceneContext.Provider value={{ spec: s, durF: F[i].durF, analysis, project }}>
                <AbsoluteFill>
                  <SceneWithTransitions id={s.id} durF={F[i].durF} inF={inF} outF={outF} inType={prev?.transitionOut?.type} outType={s.transitionOut?.type} outWord={s.transitionOut?.word} inWord={prev?.transitionOut?.word}>
                    <Comp />
                  </SceneWithTransitions>
                </AbsoluteFill>
              </SceneContext.Provider>
            </Sequence>
          );
        })}
      </AbsoluteFill>
      {showCaptions ? (
        <SyncCaptionBar
          analysis={analysis}
          time={t}
          isLight={pal.isLight}
          safeLeft={meta.safeArea.left}
          safeRight={meta.safeArea.right}
          safeBottom={meta.safeArea.bottom}
        />
      ) : null}
      {!hideBug ? (
        <div style={{ position: 'absolute', left: meta.safeArea.left, top: Math.max(40, meta.safeArea.top - 150), fontFamily: BRAND.font.display, fontWeight: 900, fontSize: 30, letterSpacing: '0.34em', color: pal.ink, opacity: 0.85, display: 'flex', alignItems: 'center', gap: 14 }}>
          <span style={{ width: 12, height: 12, background: BRAND.red, display: 'inline-block', boxShadow: `0 0 14px ${pal.glow}` }} />
          {meta.brand}
        </div>
      ) : null}
      <Vignette light={pal.isLight} />
      <FilmGrain light={pal.isLight} opacity={pal.isLight ? 0.035 : 0.09} />
      <ReelProgressBar progress={frame / totalF} light={pal.isLight} />
    </AbsoluteFill>
  );
};
