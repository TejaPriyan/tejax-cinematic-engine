import {clamp, easeOutCubic, lerp} from '../lib/easing';
import type {AudioAnalysis, SpeechSegment, WordTiming} from '../lib/types';

/** index of the last element <= t, or -1 */
export function lastIndex(arr: number[], t: number): number {
  let lo = 0, hi = arr.length - 1, ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (arr[mid] <= t) { ans = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return ans;
}
/** exponential decay envelope from the most recent beat (1 on the beat, ->0) */
export function beatEnv(t: number, beats: number[], decay = 0.16): number {
  const i = lastIndex(beats, t);
  return i < 0 ? 0 : Math.exp(-(t - beats[i]) / decay);
}
/** monotonically increasing beat counter with eased steps - for camera moves locked to the groove */
export function beatPhase(t: number, beats: number[]): number {
  const i = lastIndex(beats, t);
  if (i < 0) return 0;
  if (i >= beats.length - 1) return i + 1;
  return i + easeOutCubic(clamp((t - beats[i]) / (beats[i + 1] - beats[i])));
}
export function energyAt(t: number, a: AudioAnalysis): number {
  const {hop_seconds, values} = a.energy_curve;
  if (!values.length) return 0;
  const x = clamp(t / hop_seconds, 0, values.length - 1);
  const i = Math.floor(x);
  return lerp(values[i], values[Math.min(values.length - 1, i + 1)], x - i);
}
export function voiceEnergyAt(t: number, a: AudioAnalysis): number {
  const curve = a.voice_energy;
  if (!curve || !curve.values?.length) return 0;
  const x = clamp(t / Math.max(0.01, curve.hop_seconds), 0, curve.values.length - 1);
  const i = Math.floor(x);
  return lerp(curve.values[i], curve.values[Math.min(curve.values.length - 1, i + 1)], x - i);
}
export function combinedEnergyAt(t: number, a: AudioAnalysis): number {
  const ve = voiceEnergyAt(t, a);
  const me = energyAt(t, a);
  return ve > 0.02 ? clamp(ve * 0.72 + me * 0.28) : me;
}
export const nextBeatAfter = (t: number, beats: number[]): number | undefined => beats.find((b) => b >= t);

const normToken = (s: string) => s.toLowerCase().replace(/[^a-z0-9.$-]+/g, '');
const STOP_TOKENS = new Set(['an', 'in', 'on', 'at', 'by', 'to', 'of', 'it', 'is', 'the', 'and', 'for', 'per', 'with']);

const tokenMatches = (tok: string, key: string): boolean => {
  if (!tok || !key || tok.length < 3 || key.length < 3 || STOP_TOKENS.has(key) || STOP_TOKENS.has(tok)) return false;
  if (tok === key) return true;
  if (Math.min(tok.length, key.length) >= 5 && (tok.includes(key) || key.includes(tok))) return true;
  return false;
};

export function speechSegmentAt(t: number, a: AudioAnalysis): SpeechSegment | undefined {
  const segs = a.speech_segments ?? [];
  return segs.find((s) => t >= s.start - 0.05 && t <= s.end + 0.12);
}

/**
 * Resolve exact spoken time (s) for a set of keywords within [sceneStart, sceneEnd].
 * Gives a 60ms visual anticipation lead so card/counter entrances lock crisply to narration.
 */
export function findSpeechWordTime(
  a: AudioAnalysis,
  sceneStart: number,
  sceneEnd: number,
  keywords: string[] | undefined,
  fallbackTime: number,
): number {
  if (!keywords?.length) return fallbackTime;
  const keys = keywords.map((k) => normToken(k)).filter((k) => k.length >= 3 && !STOP_TOKENS.has(k));
  if (!keys.length) return fallbackTime;
  const segs = (a.speech_segments ?? []).filter((s) => s.end >= sceneStart - 0.2 && s.start <= sceneEnd + 0.2);
  for (const seg of segs) {
    for (const w of seg.words ?? []) {
      const tok = normToken(w.word);
      if (keys.some((k) => tokenMatches(tok, k))) {
        return Math.max(sceneStart, w.start - 0.06);
      }
    }
  }
  return fallbackTime;
}

/**
 * Returns a 0..1 impulse envelope when any of `keywords` is currently being spoken inside [sceneStart, sceneEnd].
 */
export function isKeywordSpokenNow(
  a: AudioAnalysis,
  t: number,
  sceneStart: number,
  sceneEnd: number,
  keywords: string[] | undefined,
): number {
  if (!keywords?.length) return 0;
  const keys = keywords.map((k) => normToken(k)).filter((k) => k.length >= 3 && !STOP_TOKENS.has(k));
  if (!keys.length) return 0;
  let peak = 0;
  const segs = (a.speech_segments ?? []).filter((s) => s.end >= sceneStart - 0.2 && s.start <= sceneEnd + 0.2);
  for (const seg of segs) {
    for (const w of seg.words ?? []) {
      const tok = normToken(w.word);
      if (keys.some((k) => tokenMatches(tok, k))) {
        if (t >= w.start - 0.04 && t <= w.end + 0.35) {
          const center = (w.start + w.end) * 0.5;
          const dist = Math.abs(t - center);
          const env = Math.exp(-dist * 4.5);
          if (env > peak) peak = env;
        }
      }
    }
  }
  return clamp(peak);
}

export type CaptionWordState = WordTiming & {
  state: 'past' | 'active' | 'future';
  progress: number;
};

/** Groups spoken words into snappy 4-word kinetic caption phrases synced to t. */
export function getCaptionWindow(
  a: AudioAnalysis,
  t: number,
  wordsPerWindow = 4,
): { activeSeg?: SpeechSegment; words: CaptionWordState[] } {
  const seg = speechSegmentAt(t, a);
  if (!seg || !seg.words?.length) return { activeSeg: undefined, words: [] };
  const all = seg.words;
  let activeIdx = all.findIndex((w) => t >= w.start - 0.04 && t <= w.end + 0.08);
  if (activeIdx < 0) {
    activeIdx = lastIndex(all.map((w) => w.start), t);
    if (activeIdx < 0) activeIdx = 0;
  }
  const winStart = Math.floor(activeIdx / wordsPerWindow) * wordsPerWindow;
  const slice = all.slice(winStart, winStart + wordsPerWindow);
  return {
    activeSeg: seg,
    words: slice.map((w) => {
      const state: 'past' | 'active' | 'future' =
        t < w.start - 0.04 ? 'future' : t <= w.end + 0.08 ? 'active' : 'past';
      const progress = clamp((t - w.start) / Math.max(0.05, w.end - w.start));
      return { ...w, state, progress };
    }),
  };
}
