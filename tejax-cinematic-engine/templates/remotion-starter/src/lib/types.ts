export type Transition = { type: string; duration: number; word?: string };
export type StatSpec = {
  label: string;
  value: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  source?: string;
  syncKeywords?: string[];
};
export type MediaSpec = { src: string; caption?: string; source?: string; badge?: string };
export type BentoCard = {
  tag: string;
  title: string;
  value?: string;
  sub?: string;
  accent?: boolean;
  syncKeywords?: string[];
  numericValue?: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
};
export type SplitSpec = {
  leftLabel: string;
  leftValue: string;
  leftSub?: string;
  rightLabel: string;
  rightValue: string;
  rightSub?: string;
  verdict?: string;
  syncKeywords?: string[];
};
export type SceneType =
  | 'hook' | 'headline' | 'bento' | 'kinetic' | 'split' | 'chip' | 'neural' | 'tunnel' | 'core' | 'stats' | 'timeline' | 'terminal' | 'footage' | 'outro';

export type TypoStyle = 'mask' | 'stagger' | 'split-flap' | 'scale-slam' | 'vertical-stack' | 'mask-clip';
export type ExitStyle = 'slide-up' | 'scale-down' | 'blur-away';
export type ColorGrade = 'natural' | 'warm-editorial' | 'cool-tech' | 'obsidian-contrast';

export type SceneSpec = {
  id: string;
  type: SceneType;
  /** absolute start (seconds). start[i+1] = start[i] + duration[i] - transitionOut[i].duration */
  start: number;
  /** seconds, INCLUDING the outgoing transition overlap */
  duration: number;
  kicker?: string;
  headline?: string;
  highlight?: string;
  marquee?: string;
  lines?: string[];
  stats?: StatSpec[];
  cards?: BentoCard[];
  terminal?: string[];
  media?: MediaSpec;
  split?: SplitSpec;
  bgWord?: string;
  typoStyle?: TypoStyle;
  exitStyle?: ExitStyle;
  syncKeywords?: string[];
  /** absolute time (s) at which the main typographic reveal should land - snapped to a beat by the storyboard generator */
  revealAt?: number;
  density?: number;
  transitionOut?: Transition;
  notes?: string;
};

export type ProjectMeta = {
  title: string;
  subject: string;
  brand: string;
  creator: string;
  handle?: string;
  fps: number;
  width: number;
  height: number;
  durationSeconds: number;
  /** path relative to public/ */
  audioFile?: string;
  sfxFile?: string;
  sfxVolume?: number;
  theme?: 'dark' | 'light';
  showCaptions?: boolean;
  colorGrade?: ColorGrade;
  safeArea: { top: number; bottom: number; left: number; right: number };
};

export type ProjectSpec = {
  meta: ProjectMeta;
  scenes: SceneSpec[];
  facts?: { claim: string; source: string; verified?: boolean }[];
};

export type WordTiming = { word: string; start: number; end: number };

export type SpeechSegment = {
  start: number;
  end: number;
  text?: string;
  words?: WordTiming[];
};

export type AudioAnalysis = {
  duration: number;
  estimated_bpm?: number;
  beats: number[];
  strong_beats: number[];
  energy_curve: { hop_seconds: number; values: number[] };
  voice_energy?: { hop_seconds: number; values: number[] };
  bass_impacts?: { time: number; strength: number }[];
  energy_peaks?: { time: number; strength: number }[];
  sections?: { start: number; end: number; label: string; energy: number }[];
  speech_segments?: SpeechSegment[];
  silence_regions?: { start: number; end: number }[];
  [k: string]: unknown;
};

export type ReelProps = { project: ProjectSpec; analysis: AudioAnalysis };
