import React, {createContext, useContext} from 'react';
import {useCurrentFrame, useVideoConfig} from 'remotion';
import type {AudioAnalysis, ProjectSpec, SceneSpec} from './types';
import {beatEnv, beatPhase, combinedEnergyAt, energyAt, findSpeechWordTime, isKeywordSpokenNow, voiceEnergyAt} from '../audio/sync';
import {clamp, easeInCubic} from './easing';
import {paletteFor} from './brand';

export type SceneCtxValue = { spec: SceneSpec; durF: number; analysis: AudioAnalysis; project: ProjectSpec };
export const SceneContext = createContext<SceneCtxValue | null>(null);

/** One hook gives a scene everything it needs: local/absolute time, beat envelopes, word sync, exit factor, safe area, theme palette. */
export const useScene = () => {
  const ctx = useContext(SceneContext);
  if (!ctx) throw new Error('useScene() must be used inside a scene');
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const {spec, analysis, project, durF} = ctx;
  const time = spec.start + frame / fps;
  const revealF = Math.max(0, Math.round(((spec.revealAt ?? spec.start + 0.25) - spec.start) * fps));
  const theme = project.meta.theme ?? 'dark';
  const pal = paletteFor(theme);

  // Start graceful exit choreography into the first ~65% of the outgoing transition overlap so visuals stay crisp as transitions sweep them away
  const outDur = spec.transitionOut?.duration ?? 0;
  const exitLead = spec.type === 'outro' ? 0 : 0.45;
  const exitEnd = spec.start + spec.duration - outDur * 0.3;
  const remToExitEnd = exitEnd - time;
  const exitFactor = exitLead > 0 ? easeInCubic(clamp(1 - remToExitEnd / exitLead)) : 0;

  return {
    spec, project, analysis, durF, frame, fps, width, height, time, revealF, theme, isLight: pal.isLight, pal,
    local: frame / fps,
    p: frame / Math.max(1, durF),
    exitFactor,
    safe: project.meta.safeArea,
    beat: (decay = 0.16) => beatEnv(time, analysis.beats, decay),
    strong: (decay = 0.3) => beatEnv(time, analysis.strong_beats, decay),
    energy: energyAt(time, analysis),
    voiceEnergy: voiceEnergyAt(time, analysis),
    combinedEnergy: combinedEnergyAt(time, analysis),
    phase: () => beatPhase(time, analysis.beats),
    speechTime: (keywords: string[] | undefined, fallbackAbsTime: number) =>
      findSpeechWordTime(analysis, spec.start, spec.start + spec.duration, keywords, fallbackAbsTime),
    speechFrame: (keywords: string[] | undefined, fallbackFrame: number) => {
      const absT = findSpeechWordTime(analysis, spec.start, spec.start + spec.duration, keywords, spec.start + fallbackFrame / fps);
      return Math.max(0, Math.round((absT - spec.start) * fps));
    },
    keywordPulse: (keywords: string[] | undefined) =>
      isKeywordSpokenNow(analysis, time, spec.start, spec.start + spec.duration, keywords),
  };
};
