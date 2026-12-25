"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";

export type StudioMedia = {
  src: string;
  caption?: string;
  source?: string;
  badge?: string;
};

export type StudioBentoCard = {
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

export type StudioSplitSpec = {
  leftLabel: string;
  leftValue: string;
  leftSub?: string;
  rightLabel: string;
  rightValue: string;
  rightSub?: string;
  verdict?: string;
  syncKeywords?: string[];
};

export type StudioScene = {
  id: string;
  type: string;
  start: number;
  duration: number;
  kicker?: string;
  headline?: string;
  highlight?: string;
  marquee?: string;
  lines?: string[];
  stats?: { label: string; value: number; prefix?: string; suffix?: string; decimals?: number; source?: string; syncKeywords?: string[] }[];
  cards?: StudioBentoCard[];
  terminal?: string[];
  media?: StudioMedia;
  split?: StudioSplitSpec;
  bgWord?: string;
  typoStyle?: string;
  exitStyle?: string;
  syncKeywords?: string[];
  revealAt?: number;
  transitionOut?: { type: string; duration: number; word?: string };
};

export type WordTiming = { word: string; start: number; end: number };
export type SpeechSegment = { start: number; end: number; text?: string; words?: WordTiming[] };

export type StudioProject = {
  meta: {
    title: string;
    subject: string;
    brand: string;
    creator: string;
    handle?: string;
    theme?: "dark" | "light";
    showCaptions?: boolean;
    colorGrade?: string;
    fps: number;
    width: number;
    height: number;
    durationSeconds: number;
    safeArea: { top: number; bottom: number; left: number; right: number };
  };
  scenes: StudioScene[];
};

export type StudioReelPreset = {
  id: string;
  label: string;
  project: StudioProject;
  beats: number[];
  strongBeats: number[];
  energyValues: number[];
  energyHop: number;
  voiceEnergyValues?: number[];
  voiceEnergyHop?: number;
  speechSegments?: SpeechSegment[];
  bpm: number;
  audioUrl?: string;
  srtUrl?: string;
};

export type RenderableTransitionInfo = {
  id: string;
  name: string;
  category: string;
  status: string;
};

type ColorGrade = "natural" | "warm-editorial" | "cool-tech" | "obsidian-contrast";
type AspectPreset = "9:16" | "1:1" | "16:9";

type Props = {
  presets: StudioReelPreset[];
  renderableTransitions: RenderableTransitionInfo[];
  hasMp4: boolean;
  hasFableMp4?: boolean;
};

const W = 540;
const H = 960;
const BRAND = {
  black: "#09090B",
  cardDark: "#111116",
  deep: "#0A0A0C",
  red: "#FF3030",
  white: "#FFFFFF",
  paper: "#FAFAFC",
  silver: "#C9CDD2",
  grey: "#6B6F76",
  display: '"Inter","Helvetica Neue","Liberation Sans",Arial,sans-serif',
  mono: '"JetBrains Mono","SF Mono","DejaVu Sans Mono",monospace',
};

const ALIAS_MAP: Record<string, string> = {
  "rotational-camera": "camera-roll",
  "distortion-displacement": "liquid",
  "digital-interference": "glitch",
  "motion-blur": "whip-pan",
  "metal-to-interface": "wireframe-handoff",
  "liquid-metal": "liquid",
  "chip-transform": "chip-dive",
  "energy-core": "portal",
};

const FEATURED_WRAP_IDS = [
  "zoom-blur-swap",
  "bento-morph",
  "dof-rack",
  "seamless-morph",
  "card-flip-3d",
  "circular-pan-wrap",
  "torus-wrap",
  "ribbon-wrap",
  "liquid-glass-wipe",
  "cylinder-wrap",
  "mobius-wrap",
  "ink-bleed",
  "shatter-reassemble",
  "infinite-scroll-wrap",
  "parallax-tunnel-wrap",
  "loop-seam",
];

const FLAP_DECK = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.+%$-/";

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const easeOutCubic = (x: number) => 1 - Math.pow(1 - x, 3);
const easeInCubic = (x: number) => x * x * x;
const easeOutExpo = (x: number) => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * x));
const easeInOutCubic = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const easeInOutQuart = (x: number) => (x < 0.5 ? 8 * x * x * x * x : 1 - Math.pow(-2 * x + 2, 4) / 2);
const easeOutBack = (x: number) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};
const bell = (p: number) => Math.sin(Math.PI * clamp(p));

function springVal(frame: number, startFrame = 0, fps = 30, damping = 24, stiffness = 210, mass = 1): number {
  const t = (frame - startFrame) / Math.max(1, fps);
  if (t <= 0) return 0;
  const w0 = Math.sqrt(stiffness / mass);
  const zeta = damping / (2 * Math.sqrt(stiffness * mass));
  if (zeta < 1) {
    const wd = w0 * Math.sqrt(1 - zeta * zeta);
    const val = 1 - Math.exp(-zeta * w0 * t) * (Math.cos(wd * t) + (zeta / Math.sqrt(1 - zeta * zeta)) * Math.sin(wd * t));
    return Math.abs(1 - val) < 0.001 ? 1 : val;
  }
  const val = 1 - Math.exp(-w0 * t) * (1 + w0 * t);
  return Math.abs(1 - val) < 0.001 ? 1 : val;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function lastIndex(arr: number[], t: number): number {
  let lo = 0;
  let hi = arr.length - 1;
  let ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (arr[mid] <= t) {
      ans = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return ans;
}

function beatEnv(t: number, beats: number[], decay = 0.16): number {
  const i = lastIndex(beats, t);
  return i < 0 ? 0 : Math.exp(-(t - beats[i]) / decay);
}

function sampleCurve(values: number[], hop: number, t: number): number {
  if (!values.length) return 0;
  const x = clamp(t / Math.max(0.01, hop), 0, values.length - 1);
  const i = Math.floor(x);
  return lerp(values[i], values[Math.min(values.length - 1, i + 1)], x - i);
}

const normTok = (s: string) => s.toLowerCase().replace(/[^a-z0-9.$-]+/g, "");
const STOP_TOKS = new Set(["an", "in", "on", "at", "by", "to", "of", "it", "is", "the", "and", "for", "per", "with"]);

function tokenMatches(tok: string, key: string): boolean {
  if (!tok || !key || tok.length < 3 || key.length < 3 || STOP_TOKS.has(tok) || STOP_TOKS.has(key)) return false;
  if (tok === key) return true;
  if (Math.min(tok.length, key.length) >= 5 && (tok.includes(key) || key.includes(tok))) return true;
  return false;
}

function findSpeechWordTime(
  segs: SpeechSegment[],
  sceneStart: number,
  sceneEnd: number,
  keywords: string[] | undefined,
  fallback: number,
): number {
  if (!keywords?.length || !segs.length) return fallback;
  const keys = keywords.map(normTok).filter((k) => k.length >= 3 && !STOP_TOKS.has(k));
  if (!keys.length) return fallback;
  for (const seg of segs) {
    if (seg.end < sceneStart - 0.2 || seg.start > sceneEnd + 0.2) continue;
    for (const w of seg.words ?? []) {
      const tok = normTok(w.word);
      if (keys.some((k) => tokenMatches(tok, k))) {
        return Math.max(sceneStart, w.start - 0.06);
      }
    }
  }
  return fallback;
}

function isKeywordSpokenNow(
  segs: SpeechSegment[],
  t: number,
  sceneStart: number,
  sceneEnd: number,
  keywords: string[] | undefined,
): number {
  if (!keywords?.length || !segs.length) return 0;
  const keys = keywords.map(normTok).filter((k) => k.length >= 3 && !STOP_TOKS.has(k));
  if (!keys.length) return 0;
  let peak = 0;
  for (const seg of segs) {
    if (seg.end < sceneStart - 0.2 || seg.start > sceneEnd + 0.2) continue;
    for (const w of seg.words ?? []) {
      const tok = normTok(w.word);
      if (keys.some((k) => tokenMatches(tok, k))) {
        if (t >= w.start - 0.04 && t <= w.end + 0.35) {
          const env = Math.exp(-Math.abs(t - (w.start + w.end) * 0.5) * 4.5);
          if (env > peak) peak = env;
        }
      }
    }
  }
  return clamp(peak);
}

type V3 = { x: number; y: number; z: number };
type Cam = { pos: V3; yaw: number; pitch: number; roll: number; f: number; cx: number; cy: number };
const v3 = (x: number, y: number, z: number): V3 => ({ x, y, z });
const sub = (a: V3, b: V3): V3 => v3(a.x - b.x, a.y - b.y, a.z - b.z);
const lerp3 = (a: V3, b: V3, t: number): V3 => v3(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t);
const rotX = (p: V3, a: number): V3 => {
  const c = Math.cos(a), s = Math.sin(a);
  return v3(p.x, p.y * c - p.z * s, p.y * s + p.z * c);
};
const rotY = (p: V3, a: number): V3 => {
  const c = Math.cos(a), s = Math.sin(a);
  return v3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c);
};
const rotZ = (p: V3, a: number): V3 => {
  const c = Math.cos(a), s = Math.sin(a);
  return v3(p.x * c - p.y * s, p.x * s + p.y * c, p.z);
};

function lookAt(pos: V3, target: V3, f: number, cx: number, cy: number, roll = 0): Cam {
  const d = sub(target, pos);
  return { pos, yaw: Math.atan2(d.x, d.z), pitch: Math.atan2(d.y, Math.hypot(d.x, d.z)), roll, f, cx, cy };
}

function project3d(p: V3, c: Cam, near = 0.1): { x: number; y: number; s: number; z: number } | null {
  const rx = p.x - c.pos.x, ry = p.y - c.pos.y, rz = p.z - c.pos.z;
  const cyw = Math.cos(c.yaw), syw = Math.sin(c.yaw);
  const x1 = rx * cyw - rz * syw, z1 = rx * syw + rz * cyw;
  const cp = Math.cos(c.pitch), sp = Math.sin(c.pitch);
  const y2 = ry * cp - z1 * sp, z2 = ry * sp + z1 * cp;
  const cr = Math.cos(c.roll), sr = Math.sin(c.roll);
  const x3 = x1 * cr - y2 * sr, y3 = x1 * sr + y2 * cr;
  if (z2 < near) return null;
  const s = c.f / z2;
  return { x: c.cx + x3 * s, y: c.cy - y3 * s, s, z: z2 };
}

function drawPoly(ctx: CanvasRenderingContext2D, pts: V3[], cam: Cam, close = true): boolean {
  const pr: { x: number; y: number }[] = [];
  for (const pt of pts) {
    const q = project3d(pt, cam);
    if (!q) return false;
    pr.push(q);
  }
  ctx.beginPath();
  pr.forEach((q, i) => (i === 0 ? ctx.moveTo(q.x, q.y) : ctx.lineTo(q.x, q.y)));
  if (close) ctx.closePath();
  return true;
}

function roundBox(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

const NEURAL_DATA = (() => {
  const NN = 150;
  const LAYERS = 5;
  const GA = 2.399963;
  const sphere: V3[] = [];
  const net: V3[] = [];
  const layer: number[] = [];
  const per = NN / LAYERS;
  for (let i = 0; i < NN; i++) {
    const y = 1 - (2 * (i + 0.5)) / NN;
    const rad = Math.sqrt(1 - y * y);
    const th = i * GA;
    sphere.push(v3(Math.cos(th) * rad * 4.2, y * 4.2, Math.sin(th) * rad * 4.2));
    const l = i % LAYERS;
    const j = Math.floor(i / LAYERS);
    const rr = Math.sqrt((j + 0.5) / per) * 3.2;
    const a = j * GA;
    net.push(v3((l - (LAYERS - 1) / 2) * 2.3, Math.cos(a) * rr, Math.sin(a) * rr));
    layer.push(l);
  }
  const sphereEdges: [number, number][] = [];
  const seen = new Set<string>();
  for (let i = 0; i < NN; i++) {
    const ds = sphere
      .map((q, j) => ({ j, d: j === i ? 1e9 : Math.hypot(q.x - sphere[i].x, q.y - sphere[i].y, q.z - sphere[i].z) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, 3);
    for (const { j } of ds) {
      const key = i < j ? `${i}-${j}` : `${j}-${i}`;
      if (!seen.has(key)) {
        seen.add(key);
        sphereEdges.push([i, j]);
      }
    }
  }
  const netEdges: [number, number][] = [];
  for (let i = 0; i < NN; i++) {
    const l = layer[i];
    const j = Math.floor(i / LAYERS);
    if (l < LAYERS - 1) {
      for (let e = 0; e < 3; e++) netEdges.push([i, ((j * 7 + e * 11) % per) * LAYERS + l + 1]);
    }
  }
  return { NN, LAYERS, sphere, net, layer, sphereEdges, netEdges };
})();

const CHIP_TRACES: V3[][] = (() => {
  const out: V3[][] = [];
  for (let side = 0; side < 4; side++) {
    for (let k = 0; k < 8; k++) {
      const o = (k - 3.5) * 0.42;
      const jog = ((k % 3) - 1) * 0.2;
      const base: [number, number][] = [[2.4, o], [3.1, o], [3.5, o + jog], [4.1, o + jog]];
      out.push(base.map(([u, v]) => rotY(v3(u, 0.012, v), (side * Math.PI) / 2)));
    }
  }
  return out;
})();

function drawDust(ctx: CanvasRenderingContext2D, seed: number, t: number, count: number, opacity: number, isLight: boolean, boost = 0) {
  const R = mulberry32(seed * 7919);
  ctx.save();
  ctx.globalCompositeOperation = isLight ? "source-over" : "lighter";
  const spd = 1 + boost * 0.45;
  for (let i = 0; i < count; i++) {
    const a = R(), b = R(), c = R(), d = R(), e = R(), f = R();
    const depth = 0.25 + c * 0.75;
    const x = (((a * W + t * spd * (4 + 16 * depth) * (d > 0.5 ? 1 : -1)) % W) + W) % W;
    const y = (((b * H - t * spd * (6 + 14 * depth) + Math.sin(t * 0.7 + e * 6) * 9 * depth) % H) + H) % H;
    ctx.globalAlpha = opacity * (0.15 + 0.5 * depth) * (0.65 + 0.35 * Math.sin(t * 2 + f * 9));
    ctx.fillStyle = e < 0.2 ? (isLight ? BRAND.black : BRAND.white) : e < 0.6 ? BRAND.red : BRAND.grey;
    ctx.beginPath();
    ctx.arc(x, y, 1.3 * depth, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawFilmGrainCanvas(ctx: CanvasRenderingContext2D, frameSeed: number, isLight: boolean) {
  const R = mulberry32(frameSeed * 9137 + 7);
  ctx.save();
  ctx.globalAlpha = isLight ? 0.03 : 0.045;
  for (let i = 0; i < 160; i++) {
    const gx = R() * W;
    const gy = R() * H;
    ctx.fillStyle = R() > 0.5 ? (isLight ? "#111" : "#fff") : BRAND.red;
    ctx.fillRect(gx, gy, 1.5, 1.5);
  }
  ctx.restore();
}

function drawKicker(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, localFrame: number, startFrame: number, ink: string) {
  const p = easeOutExpo(clamp((localFrame - startFrame) / 14));
  if (p <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = p;
  ctx.fillStyle = BRAND.red;
  ctx.fillRect(x, y - 2, 28 * p, 3);
  ctx.font = `600 12px ${BRAND.mono}`;
  ctx.fillStyle = ink;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillText(text.slice(0, Math.ceil(text.length * p)), x + 36, y);
  ctx.restore();
}

function drawSplitFlap(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, fs: number, localFrame: number, startFrame: number, ink: string, mono = false, align: CanvasTextAlign = "left") {
  const chars = [...text.toUpperCase()];
  ctx.save();
  ctx.font = mono ? `600 ${fs}px ${BRAND.mono}` : `900 ${fs}px ${BRAND.display}`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  let curX = x;
  if (align === "center") {
    const totalW = ctx.measureText(text.toUpperCase()).width;
    curX = x - totalW / 2;
  }
  chars.forEach((ch, i) => {
    const u = clamp((localFrame - (startFrame + i * 0.9)) / 10);
    if (u <= 0.01) return;
    const shown = u >= 0.98 || ch === " " ? ch : FLAP_DECK[(Math.floor(u * 6) + i * 5) % FLAP_DECK.length];
    ctx.save();
    ctx.globalAlpha = clamp(u * 2.5);
    ctx.fillStyle = u >= 0.98 ? ink : BRAND.red;
    ctx.fillText(shown, curX, y + (1 - easeOutCubic(u)) * 6);
    ctx.restore();
    curX += ctx.measureText(ch).width;
  });
  ctx.restore();
}

function drawCharReveal(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, fs: number, localFrame: number, startFrame: number, fps: number, ink: string, center = false) {
  const chars = [...text];
  ctx.save();
  ctx.font = `900 ${fs}px ${BRAND.display}`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  let curX = center ? x - ctx.measureText(text).width / 2 : x;
  chars.forEach((ch, i) => {
    const p = springVal(localFrame, startFrame + i * 1.1, fps, 24, 230);
    const w = ctx.measureText(ch).width;
    if (p > 0.01) {
      ctx.save();
      ctx.globalAlpha = clamp(p * 1.5);
      ctx.fillStyle = ink;
      ctx.fillText(ch, curX, y + (1 - p) * fs * 0.45);
      ctx.restore();
    }
    curX += w;
  });
  ctx.restore();
}

function drawMarquee(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, w: number, localFrame: number, ink: string, border: string) {
  const chunk = `${text.toUpperCase()}   ◆   `;
  const repeated = chunk.repeat(6);
  const shift = -((localFrame * 1.4) % 450);
  ctx.save();
  ctx.strokeStyle = border;
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x, y + 26); ctx.lineTo(x + w, y + 26); ctx.stroke();
  ctx.beginPath(); ctx.rect(x, y, w, 26); ctx.clip();
  ctx.font = `600 10px ${BRAND.mono}`;
  ctx.textBaseline = "middle";
  ctx.fillStyle = BRAND.red;
  ctx.fillText("▸", x + shift, y + 13);
  ctx.fillStyle = ink;
  ctx.fillText(repeated, x + shift + 14, y + 13);
  ctx.restore();
}

function drawHighlightLine(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, fs: number, p: number, baseInk: string) {
  ctx.save();
  ctx.font = `900 ${fs}px ${BRAND.display}`;
  const tw = ctx.measureText(text).width + 18;
  const bh = fs * 1.15;
  roundBox(ctx, x - 6, y - bh / 2, tw * clamp(p), bh, 6);
  ctx.fillStyle = BRAND.red;
  ctx.fill();
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillStyle = p > 0.45 ? BRAND.white : baseInk;
  ctx.fillText(text, x + 3, y);
  ctx.restore();
}

function fitFont(text: string, maxW: number, maxSize: number, k = 0.76) {
  return Math.min(maxSize, maxW / (Math.max(1, text.length) * k));
}

function drawScene(
  ctx: CanvasRenderingContext2D,
  scene: StudioScene,
  absTime: number,
  project: StudioProject,
  beats: number[],
  strongBeats: number[],
  energyValues: number[],
  energyHop: number,
  voiceEnergyValues: number[],
  voiceEnergyHop: number,
  speechSegments: SpeechSegment[],
  themeOverride: "dark" | "light",
  outroTargets: { x: number; y: number }[],
  videoMap: Map<string, HTMLVideoElement>,
  isPlaying: boolean,
) {
  const isLight = themeOverride === "light";
  const bg = isLight ? BRAND.paper : BRAND.black;
  const cardBg = isLight ? "rgba(255,255,255,0.88)" : "rgba(19,19,26,0.82)";
  const ink = isLight ? BRAND.black : BRAND.white;
  const sub = isLight ? "#2A2D34" : BRAND.silver;
  const border = isLight ? "rgba(5,5,5,0.14)" : "rgba(255,255,255,0.16)";
  const fps = project.meta.fps || 30;
  const local = Math.max(0, absTime - scene.start);
  const localFrame = local * fps;
  const p = clamp(local / Math.max(0.01, scene.duration));
  const revealF = Math.max(0, ((scene.revealAt ?? scene.start + 0.25) - scene.start) * fps);
  const beat = beatEnv(absTime, beats, 0.18);
  const strong = beatEnv(absTime, strongBeats, 0.32);
  const mEnergy = sampleCurve(energyValues, energyHop, absTime);
  const vEnergy = sampleCurve(voiceEnergyValues, voiceEnergyHop, absTime);
  const cEnergy = vEnergy > 0.02 ? clamp(vEnergy * 0.72 + mEnergy * 0.28) : mEnergy;

  // Exit choreography curve in the final ~0.45s overlapping the outgoing transition
  const outDur = scene.transitionOut?.duration ?? 0;
  const exitLead = scene.type === "outro" ? 0 : Math.min(0.45, outDur > 0 ? Math.max(0.32, outDur * 0.75) : 0.35);
  const remToCut = (scene.start + scene.duration - outDur * 0.3) - absTime;
  const exitF = exitLead > 0 ? easeInCubic(clamp(1 - remToCut / exitLead)) : 0;

  const safe = {
    left: project.meta.safeArea.left * 0.5,
    right: project.meta.safeArea.right * 0.5,
    top: project.meta.safeArea.top * 0.5,
    bottom: project.meta.safeArea.bottom * 0.5,
  };
  const safeW = W - safe.left - safe.right;
  const speechF = (keywords: string[] | undefined, fallbackF: number) => {
    const absT = findSpeechWordTime(speechSegments, scene.start, scene.start + scene.duration, keywords, scene.start + fallbackF / fps);
    return Math.max(0, (absT - scene.start) * fps);
  };
  const kwPulse = (keywords: string[] | undefined) => isKeywordSpokenNow(speechSegments, absTime, scene.start, scene.start + scene.duration, keywords);

  ctx.save();
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Drifting gradient mesh blobs reacting to audio energy
  const ax = W * (0.72 + Math.sin(absTime * 0.85) * 0.08);
  const ay = H * (0.26 + Math.cos(absTime * 0.65) * 0.07);
  const glow = ctx.createRadialGradient(ax, ay, 0, ax, ay, W * 0.82);
  glow.addColorStop(0, `rgba(255,48,48,${isLight ? 0.06 + cEnergy * 0.05 : 0.1 + strong * 0.05 + cEnergy * 0.07})`);
  glow.addColorStop(1, isLight ? "rgba(250,250,252,0)" : "rgba(9,9,11,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  const bx = W * (0.25 + Math.cos(absTime * 0.55) * 0.07);
  const by = H * (0.76 + Math.sin(absTime * 0.45) * 0.06);
  const glow2 = ctx.createRadialGradient(bx, by, 0, bx, by, W * 0.72);
  glow2.addColorStop(0, isLight ? `rgba(20,24,32,${0.04 + cEnergy * 0.02})` : `rgba(201,205,210,${0.05 + cEnergy * 0.03})`);
  glow2.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, W, H);

  // Apply unified exit choreography transform to foreground text/UI when exitF > 0
  ctx.save();
  if (exitF > 0.002) {
    ctx.globalAlpha = clamp(1 - exitF * 0.85);
    if (scene.exitStyle === "scale-down") {
      ctx.translate(W / 2, H / 2);
      ctx.scale(1 - exitF * 0.12, 1 - exitF * 0.12);
      ctx.translate(-W / 2, -H / 2);
    } else if (scene.exitStyle === "blur-away") {
      ctx.filter = `blur(${(exitF * 4).toFixed(1)}px)`;
      ctx.translate(0, -exitF * 12);
    } else {
      ctx.translate(0, -exitF * 24);
    }
  }

  if (scene.type === "hook") {
    drawDust(ctx, 9, absTime, 34, isLight ? 0.35 : 0.6, isLight, cEnergy);
    const R = mulberry32(Math.floor(localFrame) * 13 + 5);
    const sh = Math.pow(Math.max(0, 1 - localFrame / 12), 2) * 10 + strong * 2.5;
    ctx.save();
    ctx.translate((R() - 0.5) * sh, (R() - 0.5) * sh);

    const expR = mulberry32(3 * 7919);
    ctx.save();
    ctx.globalCompositeOperation = isLight ? "source-over" : "lighter";
    for (let i = 0; i < 110; i++) {
      const ang = expR() * Math.PI * 2;
      const v = 90 + expR() * 700;
      const c = expR(), d = expR(), e = expR();
      const life = 0.6 + c * 1.1;
      if (local < life) {
        const dist = (v * (1 - Math.exp(-2.6 * local))) / 2.6;
        const prev = Math.max(0, dist - 20);
        ctx.globalAlpha = Math.pow(1 - local / life, 1.4);
        ctx.strokeStyle = e < 0.2 ? ink : BRAND.red;
        ctx.lineWidth = 1.4 + d * 1.2;
        ctx.beginPath();
        ctx.moveTo(W / 2 + Math.cos(ang) * prev, H * 0.48 + Math.sin(ang) * prev);
        ctx.lineTo(W / 2 + Math.cos(ang) * dist, H * 0.48 + Math.sin(ang) * dist + 90 * local * local * d);
        ctx.stroke();
      }
    }
    ctx.restore();

    const ringP = easeOutExpo(clamp(localFrame / 24));
    ctx.strokeStyle = ink;
    ctx.globalAlpha = (1 - ringP) * 0.85;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(W / 2, H * 0.48, ringP * W * 0.9, 0, Math.PI * 2);
    ctx.stroke();

    const slashP = easeOutExpo(clamp(localFrame / 12));
    ctx.save();
    ctx.translate(W / 2 + (1 - slashP) * -W, H * 0.485);
    ctx.rotate((-8 * Math.PI) / 180);
    ctx.fillStyle = BRAND.red;
    ctx.globalAlpha = 0.9 - 0.55 * clamp(localFrame / 36);
    ctx.fillRect(-W * 0.8, -3, W * 1.6, 4.5);
    ctx.restore();

    const lines = scene.lines?.length ? scene.lines : (scene.headline ?? "TEJAX").split("\n");
    const fs = Math.min(...lines.map((l) => fitFont(l, safeW, W * 0.25)));
    lines.forEach((ln, i) => {
      const yLine = H * 0.46 + (i - (lines.length - 1) / 2) * fs * 1.04;
      if (i === 0) {
        const sp = springVal(localFrame, 0, fps, 19, 270);
        const sc = (1 + (1 - sp) * 1.35) * (1 + beat * 0.02 + cEnergy * 0.015);
        ctx.save();
        ctx.translate(safe.left + safeW / 2, yLine);
        ctx.scale(sc, sc);
        ctx.globalAlpha = clamp(sp * 2.2);
        ctx.font = `900 ${fs}px ${BRAND.display}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = ink;
        ctx.fillText(ln, 0, 0);
        ctx.restore();
      } else {
        drawCharReveal(ctx, ln, safe.left + safeW / 2, yLine, fs, localFrame, i * 4, fps, i === lines.length - 1 ? BRAND.red : ink, true);
      }
    });

    if (scene.kicker) {
      const kf = speechF(["frontier", "anthropic", "everyday", "driver"], 16);
      drawKicker(ctx, scene.kicker, safe.left + 12, H * 0.62, localFrame, kf, ink);
    }
    ctx.restore();
  } else if (scene.type === "bento") {
    const camScale = lerp(1.04, 1.0, clamp(p * 1.4));
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.scale(camScale, camScale);
    ctx.translate(-W / 2, -H / 2);

    if (scene.kicker) drawKicker(ctx, scene.kicker, safe.left, safe.top + 8, localFrame, Math.max(0, revealF - 8), ink);
    const lines = (scene.headline ?? "").split("\n").filter(Boolean);
    const fs = Math.min(...lines.map((l) => fitFont(l, safeW, W * 0.135)), W * 0.135);
    lines.forEach((ln, i) => {
      const mp = springVal(localFrame, revealF + i * 4, fps, 24, 210);
      const yb = safe.top + 52 + i * fs * 1.02;
      ctx.save();
      ctx.beginPath(); ctx.rect(safe.left, yb - fs * 0.55, safeW, fs * 1.15); ctx.clip();
      ctx.font = `900 ${fs}px ${BRAND.display}`;
      ctx.textBaseline = "middle";
      ctx.fillStyle = i === lines.length - 1 && lines.length > 1 ? BRAND.red : ink;
      ctx.fillText(ln, safe.left, yb + (1 - mp) * fs * 1.15);
      ctx.restore();
    });

    const cards = (scene.cards ?? []).slice(0, 4);
    const topY = safe.top + 52 + lines.length * fs * 1.02 + 22;
    const gap = 10;
    const cw = (safeW - gap) / 2;
    const ch = 152;
    cards.forEach((card, idx) => {
      const cardF = speechF(card.syncKeywords, revealF + 6 + idx * 8);
      const anim = springVal(localFrame, cardF, fps, 22, 225);
      const pulse = kwPulse(card.syncKeywords);
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = safe.left + col * (cw + gap);
      const y = topY + row * (ch + gap) + (1 - anim) * 30;
      const sc = 1 + pulse * 0.04;
      ctx.save();
      ctx.translate(x + cw / 2, y + ch / 2);
      ctx.scale(sc, sc);
      ctx.translate(-(x + cw / 2), -(y + ch / 2));
      ctx.globalAlpha = clamp(anim * 1.5);
      if (isLight || pulse > 0.18) {
        ctx.fillStyle = pulse > 0.18 ? "rgba(255,48,48,0.16)" : "rgba(5,5,5,0.05)";
        roundBox(ctx, x + 2, y + 6, cw, ch, 12);
        ctx.fill();
      }
      roundBox(ctx, x, y, cw, ch, 12);
      ctx.fillStyle = card.accent ? (isLight ? "rgba(255,244,244,0.9)" : "rgba(255,48,48,0.12)") : cardBg;
      ctx.fill();
      ctx.strokeStyle = card.accent || pulse > 0.18 ? BRAND.red : border;
      ctx.lineWidth = pulse > 0.18 ? 1.8 : 1.2;
      ctx.stroke();

      const sheenX = x + (((localFrame * 2.5 + idx * 60) % (cw * 1.4)) - cw * 0.2);
      const sg = ctx.createRadialGradient(sheenX, y + 20, 0, sheenX, y + 20, cw * 0.7);
      sg.addColorStop(0, isLight ? "rgba(255,48,48,0.08)" : `rgba(255,255,255,${0.07 + pulse * 0.08})`);
      sg.addColorStop(1, "rgba(0,0,0,0)");
      ctx.save();
      roundBox(ctx, x, y, cw, ch, 12);
      ctx.clip();
      ctx.fillStyle = sg;
      ctx.fillRect(x, y, cw, ch);
      ctx.restore();

      ctx.font = `600 10px ${BRAND.mono}`;
      ctx.fillStyle = card.accent || pulse > 0.18 ? BRAND.red : BRAND.grey;
      ctx.fillText(card.tag, x + 14, y + 24);
      if (card.numericValue !== undefined) {
        const sp = easeOutExpo(clamp((localFrame - cardF) / 22));
        const dec = card.decimals ?? 0;
        const txt = (card.numericValue * sp).toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec });
        ctx.font = `900 40px ${BRAND.display}`;
        ctx.fillStyle = ink;
        ctx.fillText(`${card.prefix ?? ""}${txt}${card.suffix ?? ""}`, x + 14, y + 72);
      } else if (card.value) {
        ctx.font = `900 40px ${BRAND.display}`;
        ctx.fillStyle = ink;
        ctx.fillText(card.value, x + 14, y + 72);
      }
      ctx.font = `900 14px ${BRAND.display}`;
      ctx.fillStyle = card.value || card.numericValue !== undefined ? sub : ink;
      ctx.fillText(card.title, x + 14, y + (card.value || card.numericValue !== undefined ? 104 : 68));
      if (card.sub) {
        ctx.font = `500 9px ${BRAND.mono}`;
        ctx.fillStyle = BRAND.grey;
        ctx.fillText(card.sub, x + 14, y + 128);
      }
      ctx.restore();
    });

    drawMarquee(ctx, scene.marquee ?? `${scene.kicker ?? "TEJAX"} · ${lines.join(" ")}`, safe.left, H - safe.bottom - 30, safeW, localFrame, ink, border);
    ctx.restore();
  } else if (scene.type === "kinetic") {
    const rows = (scene.lines?.length ? scene.lines : ["PRECISION", "SPEED", "SCALE"]).map((x) => x.toUpperCase());
    const hl = (scene.highlight ?? rows[rows.length - 1]).toUpperCase();

    ctx.save();
    ctx.globalAlpha = isLight ? 0.06 : 0.1;
    rows.slice(0, 3).forEach((wd, i) => {
      const dir = i % 2 === 0 ? -1 : 1;
      const sx = dir * ((localFrame * (1.4 + i * 0.5 + cEnergy * 0.8)) % 220);
      ctx.font = `900 74px ${BRAND.display}`;
      ctx.fillStyle = ink;
      ctx.fillText(`${wd} · `.repeat(4), -80 + sx, safe.top + 88 + i * 64);
    });
    ctx.restore();

    if (scene.kicker) {
      drawSplitFlap(ctx, scene.kicker, safe.left + 32, safe.top + 8, 12, localFrame, Math.max(0, revealF - 10), ink, true);
      ctx.fillStyle = BRAND.red;
      ctx.fillRect(safe.left, safe.top + 6, 24, 3);
    }

    const heroWords = (scene.headline ?? "BUILT FOR\nREAL WORK").replace("\n", " ").split(" ");
    const fs = fitFont(heroWords.slice(0, 2).join(" "), safeW, W * 0.13);
    let curX = safe.left;
    let curY = safe.top + 64;
    heroWords.forEach((wd, i) => {
      const wp = springVal(localFrame, revealF + i * 3, fps, 24, 220);
      ctx.font = `900 ${fs}px ${BRAND.display}`;
      const ww = ctx.measureText(wd + " ").width;
      if (curX + ww > safe.left + safeW + 6) {
        curX = safe.left;
        curY += fs * 1.05;
      }
      ctx.save();
      ctx.globalAlpha = clamp(wp * 1.6);
      ctx.fillStyle = ink;
      ctx.fillText(wd, curX, curY + (1 - wp) * 26);
      ctx.restore();
      curX += ww;
    });

    const ulP = clamp(springVal(localFrame, revealF + 8, fps, 24, 210));
    ctx.fillStyle = BRAND.red;
    ctx.fillRect(safe.left, curY + fs * 0.55, safeW * 0.55 * ulP, 3);

    const listStart = curY + fs * 0.9 + 24;
    rows.forEach((row, i) => {
      const tokens = row.split(/[\s·/$]+/).filter((t) => t.length >= 2);
      const rowF = speechF(tokens, revealF + 10 + i * 6);
      const anim = springVal(localFrame, rowF, fps, 24, 210);
      const pulse = kwPulse(tokens);
      const rSize = fitFont(row, safeW - 26, 30);
      const y = listStart + i * 56;
      const isHi = row === hl;
      ctx.save();
      ctx.globalAlpha = clamp(anim * 1.5);
      const dx = (1 - anim) * (i % 2 ? 38 : -38);
      if (isHi) {
        const hp = springVal(localFrame, rowF, fps, 26, 200);
        drawHighlightLine(ctx, row, safe.left + dx, y, rSize, hp, ink);
      } else {
        ctx.font = `600 11px ${BRAND.mono}`;
        ctx.fillStyle = BRAND.red;
        ctx.fillText(String(i + 1).padStart(2, "0"), safe.left + dx, y - 4);
        ctx.font = `900 ${rSize}px ${BRAND.display}`;
        ctx.fillStyle = pulse > 0.2 ? BRAND.red : ink;
        ctx.fillText(row, safe.left + 26 + dx, y);
        ctx.fillStyle = pulse > 0.2 ? BRAND.red : border;
        ctx.fillRect(safe.left, y + 14, safeW * anim, 1.2);
      }
      ctx.restore();
    });

    ctx.fillStyle = BRAND.red;
    ctx.fillRect(safe.left, H - safe.bottom - 40, safeW * lerp(0.18, 1, p), 2.5);
    drawMarquee(ctx, scene.marquee ?? rows.join(" · "), safe.left, H - safe.bottom - 30, safeW, localFrame, ink, border);
  } else if (scene.type === "split") {
    const sp = scene.split ?? { leftLabel: "V1", leftValue: "1.0X", rightLabel: "V2", rightValue: "2.5X", verdict: "UPGRADED" };
    if (scene.kicker) drawKicker(ctx, scene.kicker, safe.left, safe.top + 8, localFrame, Math.max(0, revealF - 8), ink);
    const lines = (scene.headline ?? "SIDE BY\nSIDE").split("\n");
    const fs = Math.min(...lines.map((l) => fitFont(l, safeW, W * 0.14)), W * 0.14);
    lines.forEach((ln, i) => {
      const mp = springVal(localFrame, revealF + i * 4, fps, 24, 210);
      ctx.font = `900 ${fs}px ${BRAND.display}`;
      ctx.fillStyle = i === lines.length - 1 && lines.length > 1 ? BRAND.red : ink;
      ctx.fillText(ln, safe.left, safe.top + 52 + i * fs * 1.05 + (1 - mp) * 20);
    });
    const gap = 10, halfW = (safeW - gap) / 2, cardY = safe.top + 170, cardH = 220;
    const lp = springVal(localFrame, revealF + 4, fps, 24, 210);
    const rp = springVal(localFrame, revealF + 10, fps, 22, 220);
    roundBox(ctx, safe.left - (1 - lp) * 24, cardY, halfW, cardH, 12);
    ctx.fillStyle = cardBg; ctx.fill(); ctx.strokeStyle = border; ctx.stroke();
    ctx.font = `600 10px ${BRAND.mono}`; ctx.fillStyle = BRAND.grey; ctx.fillText(sp.leftLabel, safe.left + 14, cardY + 26);
    ctx.font = `900 38px ${BRAND.display}`; ctx.fillStyle = sub; ctx.fillText(sp.leftValue, safe.left + 14, cardY + 110);

    roundBox(ctx, safe.left + halfW + gap + (1 - rp) * 24, cardY, halfW, cardH, 12);
    ctx.fillStyle = isLight ? "rgba(255,244,244,0.92)" : "rgba(255,48,48,0.14)"; ctx.fill(); ctx.strokeStyle = BRAND.red; ctx.stroke();
    ctx.font = `600 10px ${BRAND.mono}`; ctx.fillStyle = BRAND.red; ctx.fillText(sp.rightLabel, safe.left + halfW + gap + 14, cardY + 26);
    ctx.font = `900 42px ${BRAND.display}`; ctx.fillStyle = ink; ctx.fillText(sp.rightValue, safe.left + halfW + gap + 14, cardY + 110);

    const divP = easeOutExpo(clamp((localFrame - revealF) / 20));
    ctx.fillStyle = BRAND.red; ctx.fillRect(safe.left + safeW / 2 - 1.5, cardY - 6, 3, (cardH + 12) * divP);
    if (sp.verdict) drawSplitFlap(ctx, sp.verdict, safe.left + safeW / 2, cardY + cardH + 34, 14, localFrame, revealF + 12, BRAND.red, true, "center");
  } else if (scene.type === "footage") {
    drawDust(ctx, 53, absTime, 20, isLight ? 0.25 : 0.45, isLight, cEnergy);
    if (scene.kicker) drawKicker(ctx, scene.kicker, safe.left, safe.top + 8, localFrame, Math.max(0, revealF - 8), ink);

    const cardP = springVal(localFrame, Math.max(0, revealF - 4), fps, 26, 200);
    const cardY = safe.top + 52 + (1 - cardP) * 20;
    const frameH = Math.round(safeW * (9 / 16));
    const fPulse = kwPulse(scene.syncKeywords);

    ctx.save();
    ctx.globalAlpha = clamp(cardP * 1.5);
    ctx.font = `600 9.5px ${BRAND.mono}`;
    ctx.fillStyle = BRAND.red;
    ctx.fillText(scene.media?.badge ?? "VERIFIED DEMO", safe.left, cardY - 8);
    ctx.textAlign = "right";
    ctx.fillStyle = BRAND.grey;
    ctx.fillText(scene.media?.source ?? "ANTHROPIC.COM", safe.left + safeW, cardY - 8);
    ctx.textAlign = "left";

    if (isLight) {
      ctx.fillStyle = "rgba(5,5,5,0.09)";
      roundBox(ctx, safe.left + 3, cardY + 7, safeW, frameH, 12);
      ctx.fill();
    }

    roundBox(ctx, safe.left, cardY, safeW, frameH, 12);
    ctx.fillStyle = isLight ? BRAND.paper : BRAND.cardDark;
    ctx.fill();

    const mSrc = scene.media?.src;
    const videoEl = mSrc ? videoMap.get(mSrc) : undefined;
    if (videoEl) {
      const vDur = Number.isFinite(videoEl.duration) && videoEl.duration > 0.2 ? videoEl.duration : 7.5;
      const targetClipTime = local % vDur;
      if (isPlaying) {
        if (videoEl.paused) void videoEl.play().catch(() => {});
        if (Math.abs(videoEl.currentTime - targetClipTime) > 0.4) {
          try { videoEl.currentTime = targetClipTime; } catch {}
        }
      } else {
        if (!videoEl.paused) videoEl.pause();
        if (Math.abs(videoEl.currentTime - targetClipTime) > 0.08) {
          try { videoEl.currentTime = targetClipTime; } catch {}
        }
      }

      if (videoEl.readyState >= 2) {
        const z = lerp(1.0, 1.07, p) + cEnergy * 0.02;
        ctx.save();
        roundBox(ctx, safe.left, cardY, safeW, frameH, 12);
        ctx.clip();
        const zw = safeW * z, zh = frameH * z;
        ctx.drawImage(videoEl, safe.left - (zw - safeW) / 2, cardY - (zh - frameH) / 2, zw, zh);
        ctx.restore();
      } else {
        ctx.font = `600 10px ${BRAND.mono}`;
        ctx.fillStyle = BRAND.grey;
        ctx.fillText("LOADING OFFICIAL FOOTAGE...", safe.left + 16, cardY + frameH / 2);
      }
    }

    roundBox(ctx, safe.left, cardY, safeW, frameH, 12);
    ctx.strokeStyle = fPulse > 0.2 ? BRAND.red : border;
    ctx.lineWidth = fPulse > 0.2 ? 2.0 : 1.5;
    ctx.stroke();

    if (scene.media?.caption) {
      ctx.font = `500 9.5px ${BRAND.mono}`;
      ctx.fillStyle = BRAND.grey;
      ctx.fillText(scene.media.caption, safe.left, cardY + frameH + 18);
    }
    ctx.restore();

    const lines = (scene.headline ?? "").split("\n").filter(Boolean);
    const fs = Math.min(...lines.map((l) => fitFont(l, safeW, W * 0.145)), W * 0.145);
    lines.forEach((ln, i) => {
      const tokens = ln.split(/\s+/).filter((t) => t.length >= 4);
      const lf = i === 0 ? revealF : speechF(tokens, revealF + i * 5);
      const mp = springVal(localFrame, lf, fps, 24, 210);
      const yBase = cardY + frameH + 56 + i * fs * 1.06;
      if (i === lines.length - 1 && lines.length > 1) {
        drawHighlightLine(ctx, ln, safe.left, yBase, fs, mp, ink);
      } else {
        drawCharReveal(ctx, ln, safe.left, yBase, fs, localFrame, lf, fps, ink, false);
        const ulP = clamp(springVal(localFrame, lf + 5, fps, 24, 210));
        ctx.fillStyle = BRAND.red;
        ctx.fillRect(safe.left, yBase + fs * 0.56, safeW * 0.45 * ulP, 2.5);
      }
    });

    drawMarquee(ctx, scene.lines?.join("  ·  ") ?? scene.media?.caption ?? "CLAUDE FABLE 5.2", safe.left, H - safe.bottom - 30, safeW, localFrame, ink, border);
  } else if (scene.type === "headline") {
    drawDust(ctx, 21, absTime, 30, isLight ? 0.3 : 0.5, isLight, cEnergy);
    if (scene.bgWord) {
      ctx.save();
      ctx.translate(W - 44, H * 0.22 - local * 28);
      ctx.rotate(Math.PI / 2);
      ctx.font = `900 ${W * 0.42}px ${BRAND.display}`;
      ctx.strokeStyle = isLight ? "rgba(5,5,5,0.1)" : "rgba(201,205,210,0.15)";
      ctx.lineWidth = 1.5;
      ctx.strokeText(scene.bgWord.toUpperCase(), 0, 0);
      ctx.restore();
    }

    if (scene.kicker) drawKicker(ctx, scene.kicker, safe.left, safe.top + 8, localFrame, Math.max(0, revealF - 8), ink);
    const lines = (scene.headline ?? "").split("\n");
    const fs = Math.min(...lines.map((l) => fitFont(l, safeW, W * 0.19)));
    lines.forEach((ln, i) => {
      const mp = springVal(localFrame, revealF + i * 4, fps, 24, 210);
      const yBase = safe.top + 112 + i * fs * 1.06;
      if (i === lines.length - 1 && lines.length > 1) {
        drawHighlightLine(ctx, ln, safe.left, yBase, fs, mp, ink);
      } else {
        ctx.save();
        ctx.beginPath(); ctx.rect(safe.left, yBase - fs * 0.55, safeW, fs * 1.15); ctx.clip();
        ctx.font = `900 ${fs}px ${BRAND.display}`;
        ctx.textBaseline = "middle";
        if (scene.typoStyle === "mask-clip") {
          const g = ctx.createLinearGradient(safe.left, yBase, safe.left + safeW, yBase);
          const off = (absTime * 0.35) % 1;
          g.addColorStop(clamp(off - 0.25), ink);
          g.addColorStop(off, BRAND.red);
          g.addColorStop(clamp(off + 0.25), ink);
          ctx.fillStyle = g;
        } else {
          ctx.fillStyle = ink;
        }
        ctx.fillText(ln, safe.left, yBase + (1 - mp) * fs * 1.15);
        ctx.restore();
      }
    });

    const ruleP = easeOutExpo(clamp((localFrame - (revealF + 10)) / 12));
    ctx.fillStyle = BRAND.red;
    ctx.globalAlpha = ruleP;
    ctx.fillRect(safe.left, safe.top + 278, safeW * (0.35 + 0.65 * beat), 2.5);
    ctx.globalAlpha = 1;

    (scene.lines ?? []).forEach((ln, i) => {
      const rowTokens = ln.split(/[\s·-]+/).filter((t) => t.length >= 3);
      const rf = speechF(rowTokens, revealF + 14 + i * 4);
      const rp = springVal(localFrame, rf, fps, 26, 200);
      const pulse = kwPulse(rowTokens);
      if (rp <= 0.01) return;
      const y = H - safe.bottom - 140 + i * 32;
      ctx.save();
      ctx.globalAlpha = clamp(rp * 1.4);
      ctx.font = `500 12px ${BRAND.mono}`;
      ctx.fillStyle = BRAND.red;
      ctx.fillText("▸", safe.left + (1 - rp) * 20, y);
      ctx.fillStyle = pulse > 0.2 ? BRAND.red : ink;
      ctx.fillText(ln, safe.left + 16 + (1 - rp) * 20, y);
      ctx.fillStyle = pulse > 0.2 ? BRAND.red : border;
      ctx.fillRect(safe.left, y + 10, safeW * rp, 1.2);
      ctx.restore();
    });

    drawMarquee(ctx, scene.marquee ?? scene.lines?.join(" · ") ?? "TEJAX", safe.left, H - safe.bottom - 30, safeW, localFrame, ink, border);
  } else if (scene.type === "chip") {
    const e = easeInOutCubic(p);
    const a = lerp(-0.75, 0.85, e);
    const r = lerp(14.5, 9.5, e);
    const hg = lerp(8, 5.6, p);
    const dive = easeInOutCubic(clamp((p - 0.74) / 0.26));
    const camPos = lerp3(v3(Math.sin(a) * r, hg, Math.cos(a) * r), v3(0.15, 1.55, 1.3), dive);
    const camTarget = lerp3(v3(0, 0, 0), v3(0, 0.5, 0), dive);
    const cam = lookAt(camPos, camTarget, W * lerp(1.2, 1.35, dive), W / 2, H * 0.42, dive * 0.25);

    const plateTop = [v3(-4.3, 0, -4.3), v3(4.3, 0, -4.3), v3(4.3, 0, 4.3), v3(-4.3, 0, 4.3)];
    if (drawPoly(ctx, plateTop, cam)) {
      ctx.fillStyle = "#22232a";
      ctx.fill();
      ctx.strokeStyle = "rgba(201,205,210,0.45)";
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    CHIP_TRACES.forEach((tr, i) => {
      if (drawPoly(ctx, tr, cam, false)) {
        ctx.strokeStyle = "rgba(201,205,210,0.3)";
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      const f = (absTime * 0.55 + i * 0.137) % 1;
      const seg: V3[] = [];
      for (let k = 0; k <= 6; k++) {
        const u = 1 - clamp(f - 0.2 + (k / 6) * 0.2);
        const idx = Math.min(tr.length - 2, Math.floor(u * (tr.length - 1)));
        seg.push(lerp3(tr[idx], tr[idx + 1], u * (tr.length - 1) - idx));
      }
      if (drawPoly(ctx, seg, cam, false)) {
        ctx.strokeStyle = `rgba(255,48,48,${0.6 + beat * 0.4})`;
        ctx.lineWidth = 2.2;
        ctx.stroke();
      }
    });
    const hs = [v3(-2.3, 0.55, -2.3), v3(2.3, 0.55, -2.3), v3(2.3, 0.55, 2.3), v3(-2.3, 0.55, 2.3)];
    if (drawPoly(ctx, hs, cam)) {
      ctx.fillStyle = "#7a7e87";
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.6)";
      ctx.stroke();
    }
    const cs = 2.5;
    const core = [v3(-cs / 2, 0.58, -cs / 2), v3(cs / 2, 0.58, -cs / 2), v3(cs / 2, 0.58, cs / 2), v3(-cs / 2, 0.58, cs / 2)];
    if (drawPoly(ctx, core, cam)) {
      ctx.fillStyle = "#1b0505";
      ctx.fill();
      ctx.strokeStyle = BRAND.red;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    const cell = cs / 6;
    for (let i = 0; i < 6; i++) {
      for (let j = 0; j < 6; j++) {
        const x0 = -cs / 2 + i * cell + cell * 0.15;
        const z0 = -cs / 2 + j * cell + cell * 0.15;
        const c2 = cell * 0.7;
        const br = clamp(0.3 + 0.7 * (0.5 + 0.5 * Math.sin(absTime * 3.2 + i * 1.7 + j * 2.3)) + beat * 0.4);
        if (drawPoly(ctx, [v3(x0, 0.59, z0), v3(x0 + c2, 0.59, z0), v3(x0 + c2, 0.59, z0 + c2), v3(x0, 0.59, z0 + c2)], cam)) {
          ctx.fillStyle = (i + j) % 5 === 0 ? `rgba(255,255,255,${br * 0.9})` : `rgba(255,48,48,${br})`;
          ctx.fill();
        }
      }
    }
    if (scene.kicker) drawKicker(ctx, scene.kicker, safe.left, safe.top + 8, localFrame, Math.max(0, revealF - 8), ink);
    const lines = (scene.headline ?? "").split("\n");
    const fs = Math.min(...lines.map((l) => fitFont(l, safeW, W * 0.12)), W * 0.12);
    lines.forEach((ln, i) => {
      const mp = springVal(localFrame, revealF + i * 4, fps, 24, 210);
      ctx.save();
      ctx.globalAlpha = clamp(mp * 1.5);
      ctx.font = `900 ${fs}px ${BRAND.display}`;
      ctx.fillStyle = i === lines.length - 1 && lines.length > 1 ? BRAND.red : ink;
      ctx.fillText(ln, safe.left, H - safe.bottom - (lines.length - 1 - i) * fs * 1.05);
      ctx.restore();
    });
  } else if (scene.type === "terminal") {
    if (scene.kicker) drawKicker(ctx, scene.kicker, safe.left, safe.top + 8, localFrame, Math.max(0, revealF - 8), ink);
    const lines = (scene.headline ?? "").split("\n");
    const fs = Math.min(...lines.map((l) => fitFont(l, safeW, W * 0.12)), W * 0.12);
    lines.forEach((ln, i) => {
      if (i === 0) {
        drawSplitFlap(ctx, ln, safe.left, safe.top + 56, fs, localFrame, revealF, ink, false);
      } else {
        const mp = springVal(localFrame, revealF + i * 4, fps, 24, 210);
        ctx.save();
        ctx.globalAlpha = clamp(mp * 1.5);
        ctx.font = `900 ${fs}px ${BRAND.display}`;
        ctx.fillStyle = BRAND.red;
        ctx.fillText(ln, safe.left, safe.top + 56 + i * fs * 1.04 + (1 - mp) * 20);
        ctx.restore();
      }
    });

    const pP = springVal(localFrame, Math.max(0, revealF - 4), fps, 26, 200);
    const py = H * 0.34 + (1 - pP) * 24;
    ctx.save();
    ctx.globalAlpha = clamp(pP * 1.5);
    if (isLight) {
      ctx.fillStyle = "rgba(5,5,5,0.1)";
      roundBox(ctx, safe.left + 3, py + 7, safeW, 250, 12);
      ctx.fill();
    }
    roundBox(ctx, safe.left, py, safeW, 250, 12);
    ctx.fillStyle = "#0D0D11";
    ctx.fill();
    ctx.strokeStyle = isLight ? "rgba(5,5,5,0.22)" : "rgba(255,255,255,0.18)";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.strokeStyle = "rgba(255,255,255,0.12)";
    ctx.beginPath(); ctx.moveTo(safe.left, py + 28); ctx.lineTo(safe.left + safeW, py + 28); ctx.stroke();
    [BRAND.red, BRAND.grey, BRAND.grey].forEach((c, idx) => {
      ctx.fillStyle = c;
      ctx.beginPath(); ctx.arc(safe.left + 16 + idx * 14, py + 14, 4, 0, Math.PI * 2); ctx.fill();
    });
    ctx.font = `500 10px ${BRAND.mono}`;
    ctx.fillStyle = BRAND.grey;
    ctx.fillText("tejax://specs", safe.left + 62, py + 17);

    const tLines = scene.terminal ?? ["$ tejax --ready"];
    let rem = Math.max(0, Math.floor((localFrame - (revealF + 8)) * 2.4));
    const caret = Math.floor(localFrame / 8) % 2 === 0;
    tLines.forEach((ln, i) => {
      const shown = ln.slice(0, Math.max(0, rem));
      const active = rem >= 0 && rem <= ln.length;
      rem -= ln.length + 6;
      if (!shown.length) return;
      ctx.font = `500 12.5px ${BRAND.mono}`;
      const isCmd = ln.startsWith("$");
      const ly = py + 54 + i * 26;
      if (isCmd) {
        ctx.fillStyle = BRAND.red;
        ctx.fillText("$", safe.left + 14, ly);
        ctx.fillStyle = BRAND.white;
        ctx.fillText(shown.slice(1) + (active && caret ? "█" : ""), safe.left + 24, ly);
      } else {
        ctx.fillStyle = BRAND.silver;
        ctx.fillText(shown + (active && caret ? "█" : ""), safe.left + 14, ly);
      }
    });
    ctx.restore();

    drawMarquee(ctx, scene.marquee ?? "VERIFIED MODEL SPECIFICATION", safe.left, H - safe.bottom - 30, safeW, localFrame, ink, border);
  } else if (scene.type === "neural") {
    const m = easeInOutCubic(clamp((local - 0.8) / 2.0));
    const lastStrong = [...strongBeats].reverse().find((b) => b <= absTime) ?? -9;
    const wavePos = clamp((absTime - lastStrong) / 0.5) * (NEURAL_DATA.LAYERS + 1) - 0.5;
    const spin = absTime * 0.35;
    const cam = lookAt(v3(Math.sin(spin * 0.4) * 1.2, 2.0, -lerp(16.5, 15, m)), v3(0, 0, 0), W * 1.2, W / 2, H * 0.4, 0);
    const pr = NEURAL_DATA.sphere.map((sp, i) => project3d(rotY(lerp3(sp, NEURAL_DATA.net[i], m), spin * lerp(1, 0.25, m) + 0.6), cam));
    const lc = (i: number) => lerp(((NEURAL_DATA.sphere[i].y / 4.2 + 1) / 2) * NEURAL_DATA.LAYERS, NEURAL_DATA.layer[i] + 0.5, m);
    const drawEdges = (edges: [number, number][], alpha: number) => {
      if (alpha < 0.02) return;
      for (const [a, b] of edges) {
        const A = pr[a], B = pr[b];
        if (!A || !B) continue;
        const lit = Math.abs((lc(a) + lc(b)) / 2 - wavePos) < 0.7;
        ctx.strokeStyle = lit ? `rgba(255,48,48,${0.9 * alpha})` : isLight ? `rgba(5,5,5,${0.25 * alpha})` : `rgba(201,205,210,${0.32 * alpha})`;
        ctx.lineWidth = lit ? 1.8 : 0.8;
        ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.stroke();
      }
    };
    ctx.save();
    ctx.globalCompositeOperation = isLight ? "source-over" : "lighter";
    drawEdges(NEURAL_DATA.sphereEdges, 1 - m);
    drawEdges(NEURAL_DATA.netEdges, m);
    pr.forEach((q, i) => {
      if (!q) return;
      const lit = Math.abs(lc(i) - wavePos) < 0.7;
      ctx.fillStyle = lit ? BRAND.red : isLight ? "rgba(5,5,5,0.8)" : "rgba(255,255,255,0.85)";
      ctx.beginPath(); ctx.arc(q.x, q.y, Math.max(1, q.s * (lit ? 0.12 : 0.07)), 0, Math.PI * 2); ctx.fill();
    });
    ctx.restore();

    if (scene.kicker) drawKicker(ctx, scene.kicker, safe.left, safe.top + 8, localFrame, Math.max(0, revealF - 8), ink);
    const lines = (scene.headline ?? "").split("\n");
    const fs = Math.min(...lines.map((l) => fitFont(l, safeW, W * 0.11)), W * 0.11);
    lines.forEach((ln, i) => {
      const mp = springVal(localFrame, revealF + i * 4, fps, 24, 210);
      ctx.save();
      ctx.globalAlpha = clamp(mp * 1.5);
      ctx.font = `900 ${fs}px ${BRAND.display}`;
      ctx.fillStyle = i === lines.length - 1 && lines.length > 1 ? BRAND.red : ink;
      ctx.fillText(ln, safe.left, H - safe.bottom - (lines.length - 1 - i) * fs * 1.05);
      ctx.restore();
    });
  } else if (scene.type === "stats") {
    drawDust(ctx, 12, absTime, 22, isLight ? 0.25 : 0.35, isLight, cEnergy);
    if (scene.kicker) drawKicker(ctx, scene.kicker, safe.left, safe.top + 8, localFrame, Math.max(0, revealF - 8), ink);
    if (scene.headline) {
      ctx.font = `900 34px ${BRAND.display}`;
      ctx.fillStyle = ink;
      ctx.fillText(scene.headline.replace("\n", " "), safe.left, safe.top + 56);
    }
    (scene.stats ?? []).forEach((st, i) => {
      const start = speechF(st.syncKeywords, revealF + 6 + i * 9);
      const cardAnim = springVal(localFrame, Math.max(0, start - 2), fps, 22, 220);
      const sp = easeOutExpo(clamp((localFrame - start) / 26));
      const pulse = kwPulse(st.syncKeywords);
      const y = safe.top + 86 + i * 140;
      const sc = 1 + pulse * 0.03;
      ctx.save();
      ctx.globalAlpha = clamp(cardAnim * 1.45);
      const cy = y + (1 - cardAnim) * 26;
      ctx.translate(safe.left + safeW / 2, cy + 61);
      ctx.scale(sc, sc);
      ctx.translate(-(safe.left + safeW / 2), -(cy + 61));
      if (isLight || pulse > 0.18) {
        ctx.fillStyle = pulse > 0.18 ? "rgba(255,48,48,0.14)" : "rgba(5,5,5,0.05)";
        roundBox(ctx, safe.left + 2, cy + 5, safeW, 122, 12);
        ctx.fill();
      }
      roundBox(ctx, safe.left, cy, safeW, 122, 12);
      ctx.fillStyle = cardBg;
      ctx.fill();
      ctx.strokeStyle = i === 0 || pulse > 0.18 ? BRAND.red : border;
      ctx.lineWidth = pulse > 0.18 ? 1.8 : 1.2;
      ctx.stroke();

      ctx.font = `600 11px ${BRAND.mono}`;
      ctx.fillStyle = BRAND.red;
      ctx.fillText(`${String(i + 1).padStart(2, "0")} / ${st.label}`, safe.left + 16, cy + 22);
      const val = (st.value * sp).toLocaleString("en-US", { minimumFractionDigits: st.decimals ?? 0, maximumFractionDigits: st.decimals ?? 0 });
      ctx.font = `900 50px ${BRAND.display}`;
      ctx.fillStyle = ink;
      ctx.fillText(`${st.prefix ?? ""}${val}${st.suffix ?? ""}`, safe.left + 16, cy + 74);
      ctx.fillStyle = border;
      ctx.fillRect(safe.left + 16, cy + 88, safeW - 32, 3);
      ctx.fillStyle = BRAND.red;
      ctx.fillRect(safe.left + 16, cy + 88, (safeW - 32) * (0.45 + 0.22 * i) * sp, 3);
      if (st.source) {
        ctx.font = `500 9.5px ${BRAND.mono}`;
        ctx.fillStyle = BRAND.grey;
        ctx.fillText(`SRC · ${st.source}`, safe.left + 16, cy + 108);
      }
      ctx.restore();
    });
    drawMarquee(ctx, (scene.stats ?? []).map((x) => x.label).join("  ·  "), safe.left, H - safe.bottom - 30, safeW, localFrame, ink, border);
  } else if (scene.type === "timeline") {
    const NB = 48;
    const m = easeInOutCubic(clamp((local - 1.0) / 1.4));
    const total = project.meta.durationSeconds || 45;
    const playhead = safe.left + (absTime / total) * safeW;
    const colW = safeW / NB;
    for (let i = 0; i < NB; i++) {
      const t = ((i + 0.5) / NB) * total;
      const idx = Math.min(energyValues.length - 1, Math.floor(t / Math.max(0.01, energyHop)));
      const e = energyValues[idx] ?? 0.3;
      const wvH = 16 + e * 190;
      const wx = safe.left + i * colW + colW * 0.15;
      const ww = colW * 0.7;
      const wy = H * 0.42 - wvH / 2;
      const track = (Math.floor(i / 6) * 3) % 4;
      const ty = H * 0.3 + track * 60;
      const X = lerp(wx, safe.left + Math.floor(i / 6) * (safeW / 8) + (i % 6) * (safeW / 48), m);
      const Y = lerp(wy, ty, m);
      const Wb = lerp(ww, safeW / 48 - 1, m);
      const Hb = lerp(wvH, 42, m);
      ctx.fillStyle = m > 0.5 ? (track % 2 ? BRAND.red : sub) : Math.abs(X - playhead) < 12 ? BRAND.red : sub;
      ctx.fillRect(X, Y, Wb, Hb);
    }
    ctx.fillStyle = BRAND.red;
    ctx.fillRect(playhead - 1, H * 0.2, 2, H * 0.46);
    if (scene.kicker) drawKicker(ctx, scene.kicker, safe.left, safe.top + 8, localFrame, Math.max(0, revealF - 8), ink);
  } else if (scene.type === "core") {
    const cy = H * 0.4;
    const cam = lookAt(v3(Math.sin(absTime * 0.35) * 3, 2.2, -lerp(12.5, 9.5, p)), v3(0, 0, 0), W * 1.1, W / 2, cy, Math.sin(absTime * 0.3) * 0.08);
    ctx.save();
    ctx.globalCompositeOperation = isLight ? "source-over" : "lighter";
    const C = project3d(v3(0, 0, 0), cam);
    if (C) {
      const rad = C.s * 1.6 * (1 + beat * 0.18 + strong * 0.1 + cEnergy * 0.08);
      const g = ctx.createRadialGradient(C.x, C.y, 0, C.x, C.y, rad * 2.4);
      g.addColorStop(0, isLight ? "rgba(255,48,48,0.95)" : "rgba(255,255,255,0.95)");
      g.addColorStop(0.2, "rgba(255,90,80,0.65)");
      g.addColorStop(0.55, "rgba(255,48,48,0.2)");
      g.addColorStop(1, "rgba(255,48,48,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }
    const circlePts = (R: number, rx: number, ry: number, rz: number) => {
      const pts: V3[] = [];
      for (let i = 0; i <= 64; i++) {
        const a = (i / 64) * Math.PI * 2;
        pts.push(rotZ(rotY(rotX(v3(Math.cos(a) * R, Math.sin(a) * R, 0), rx), ry), rz));
      }
      return pts;
    };
    const rings: [number, number, number, number, string][] = [
      [3.6, absTime * 0.6, absTime * 0.3, 0, BRAND.red],
      [3.0, 1.0, absTime * 0.5, absTime * 0.2, ink],
      [4.4, absTime * 0.25, 1.2 + absTime * 0.15, 0.4, sub],
    ];
    rings.forEach(([R, a, b, c, col], idx) => {
      if (drawPoly(ctx, circlePts(R * (1 + beat * 0.03), a, b, c), cam, false)) {
        ctx.strokeStyle = col;
        ctx.globalAlpha = 0.85;
        ctx.lineWidth = idx === 0 ? 2.8 : 1.5;
        ctx.stroke();
      }
    });
    ctx.restore();
    if (scene.kicker) drawKicker(ctx, scene.kicker, safe.left, safe.top + 8, localFrame, Math.max(0, revealF - 8), ink);
    const lines = (scene.headline ?? "").split("\n");
    const fs = Math.min(...lines.map((l) => fitFont(l, safeW, W * 0.16)), W * 0.16);
    lines.forEach((ln, i) => {
      const mp = springVal(localFrame, revealF + i * 6, fps, 24, 210);
      ctx.save();
      ctx.globalAlpha = clamp(mp * 1.5);
      ctx.font = `900 ${fs}px ${BRAND.display}`;
      ctx.textAlign = "center";
      ctx.fillStyle = i === lines.length - 1 && lines.length > 1 ? BRAND.red : ink;
      ctx.fillText(ln, W / 2, H - safe.bottom - (lines.length - 1 - i) * fs * 1.05 + (1 - mp) * 24);
      ctx.restore();
    });
  } else if (scene.type === "outro") {
    drawDust(ctx, 5, absTime, 24, isLight ? 0.3 : 0.45, isLight, cEnergy);
    const cy = H * 0.44;
    const strokeP = easeOutExpo(clamp(localFrame / 22));
    const crisp = easeOutCubic(clamp((localFrame - 28) / 14));
    const lineP = easeOutExpo(clamp((localFrame - 34) / 16));
    const fs = fitFont("TEJAX", safeW * 0.96, W * 0.3, 0.7);
    const tagF = speechF(["precision", "compromise", "tejax", "tayjax"], 40);

    // Stroke frame draw before particles assemble
    if (crisp < 0.98) {
      ctx.save();
      ctx.globalAlpha = clamp((1 - crisp) * 1.3) * 0.85;
      ctx.strokeStyle = BRAND.red;
      ctx.lineWidth = 2;
      ctx.setLineDash([700 * strokeP, 700]);
      roundBox(ctx, W / 2 - safeW * 0.46, cy - fs * 0.65, safeW * 0.92, fs * 1.3, 10);
      ctx.stroke();
      ctx.restore();
    }

    const R = mulberry32(8 * 7919);
    if (crisp < 0.99 && outroTargets.length) {
      ctx.save();
      ctx.globalCompositeOperation = isLight ? "source-over" : "lighter";
      const assembleT = Math.max(0, (localFrame - 2) / 30);
      const count = Math.min(outroTargets.length, 850);
      for (let i = 0; i < count; i++) {
        const a = R(), b = R(), c = R(), d = R(), e = R(), f = R();
        const tg = outroTargets[i % outroTargets.length];
        const sx = W / 2 + (a - 0.5) * W * 1.6;
        const sy = cy + (b - 0.5) * H * 1.2;
        const k = easeInOutCubic(clamp((assembleT - c * 0.4) / (26 / 30)));
        const jit = (1 - k) * 18;
        const px = sx + (tg.x - sx) * k + Math.sin(assembleT * 9 + d * 20) * jit;
        const py = sy + (tg.y - sy) * k + Math.cos(assembleT * 8 + e * 20) * jit;
        ctx.globalAlpha = (1 - crisp) * (0.35 + 0.65 * k);
        ctx.fillStyle = k > 0.97 && e < 0.5 ? ink : BRAND.red;
        ctx.beginPath(); ctx.arc(px, py, 1.5 + f * 1.2, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
    if (crisp > 0.01) {
      ctx.save();
      ctx.globalAlpha = crisp;
      ctx.font = `900 ${fs}px ${BRAND.display}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = ink;
      ctx.fillText("TEJAX", W / 2, cy);
      ctx.restore();
    }
    ctx.fillStyle = BRAND.red;
    ctx.fillRect(W / 2 - (safeW * 0.5 * lineP) / 2, cy + fs * 0.62, safeW * 0.5 * lineP, 3.5);
    if (localFrame >= tagF) {
      drawSplitFlap(ctx, scene.kicker ?? "PRECISION MOTION", W / 2, cy + fs * 0.62 + 32, 14, localFrame, tagF, ink, true, "center");
      const subA = easeOutExpo(clamp((localFrame - (tagF + 10)) / 12));
      ctx.save();
      ctx.globalAlpha = subA;
      ctx.textAlign = "center";
      ctx.font = `500 12px ${BRAND.mono}`;
      ctx.fillStyle = BRAND.grey;
      ctx.fillText(scene.lines?.[0] ?? "TEJAX STUDIO", W / 2, cy + fs * 0.62 + 56);
      ctx.restore();
    }
  }

  ctx.restore();
  ctx.restore();
}

function drawSyncCaptionsCanvas(
  ctx: CanvasRenderingContext2D,
  segs: SpeechSegment[],
  t: number,
  isLight: boolean,
  safeBottomPx: number,
) {
  const seg = segs.find((s) => t >= s.start - 0.05 && t <= s.end + 0.12);
  const words = seg?.words;
  if (!seg || !words?.length) return;
  let activeIdx = words.findIndex((w) => t >= w.start - 0.04 && t <= w.end + 0.08);
  if (activeIdx < 0) activeIdx = Math.max(0, lastIndex(words.map((w) => w.start), t));
  const winStart = Math.floor(activeIdx / 4) * 4;
  const chunk = words.slice(winStart, winStart + 4);
  if (!chunk.length) return;

  ctx.save();
  ctx.font = `900 16px ${BRAND.display}`;
  const widths = chunk.map((w) => ctx.measureText(w.word.toUpperCase()).width);
  const gap = 10;
  const totalW = widths.reduce((a, b) => a + b, 0) + (chunk.length - 1) * gap + 28;
  const pillH = 34;
  const px = (W - totalW) / 2;
  const py = H - Math.max(46, safeBottomPx * 0.5 - 56);

  roundBox(ctx, px, py, totalW, pillH, 9);
  ctx.fillStyle = isLight ? "rgba(255,255,255,0.9)" : "rgba(12,12,16,0.88)";
  ctx.fill();
  ctx.strokeStyle = isLight ? "rgba(5,5,5,0.14)" : "rgba(255,255,255,0.2)";
  ctx.lineWidth = 1.2;
  ctx.stroke();

  let cx = px + 14;
  const cy = py + pillH / 2 + 1;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  chunk.forEach((w, idx) => {
    const ww = widths[idx];
    const isAct = t >= w.start - 0.04 && t <= w.end + 0.08;
    const isPast = t > w.end + 0.08;
    if (isAct) {
      const pr = easeOutBack(clamp(((t - w.start) / Math.max(0.05, w.end - w.start)) * 2.2));
      roundBox(ctx, cx - 5, py + 5, ww + 10, pillH - 10, 5);
      ctx.fillStyle = BRAND.red;
      ctx.fill();
      ctx.save();
      ctx.translate(cx + ww / 2, cy);
      ctx.scale(1 + 0.05 * pr, 1 + 0.05 * pr);
      ctx.fillStyle = BRAND.white;
      ctx.fillText(w.word.toUpperCase(), -ww / 2, 0);
      ctx.restore();
    } else {
      ctx.fillStyle = isPast ? (isLight ? "#050505" : "#FFFFFF") : isLight ? "rgba(5,5,5,0.38)" : "rgba(255,255,255,0.42)";
      ctx.fillText(w.word.toUpperCase(), cx, cy);
    }
    cx += ww + gap;
  });
  ctx.restore();
}

function renderTransition(
  ctx: CanvasRenderingContext2D,
  outBuf: HTMLCanvasElement,
  inBuf: HTMLCanvasElement,
  rawType: string,
  rawP: number,
  word: string | undefined,
  seed: number,
  isLight: boolean,
) {
  const type = ALIAS_MAP[rawType] ?? rawType;
  const p = clamp(rawP);
  const e = easeInOutCubic(p);
  const eq = easeInOutQuart(p);
  const bg = isLight ? BRAND.paper : BRAND.black;
  const ink = isLight ? BRAND.black : BRAND.white;

  ctx.save();
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  if (type === "curtain-wrap") {
    ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(1 - e * 0.14, 1 - e * 0.14); ctx.drawImage(outBuf, -W / 2, -H / 2); ctx.restore();
    const x = (e * W) / 2;
    ctx.save(); ctx.beginPath(); ctx.rect(W / 2 - x, 0, x * 2, H); ctx.clip();
    const sc = lerp(1.06, 1, e); ctx.translate(W / 2, H / 2); ctx.scale(sc, sc); ctx.drawImage(inBuf, -W / 2, -H / 2); ctx.restore();
    ctx.save(); ctx.globalAlpha = bell(e); ctx.fillStyle = BRAND.red;
    ctx.fillRect(W / 2 - x - 1.5, 0, 2.5, H); ctx.fillRect(W / 2 + x - 1, 0, 2.5, H); ctx.restore();
  } else if (type === "bento-morph") {
    ctx.drawImage(outBuf, 0, 0);
    const cols = 2, rows = 3, cw = W / cols, ch = H / rows;
    ctx.save(); ctx.beginPath();
    for (let r = 0; r < rows; r++) for (let col = 0; col < cols; col++) {
      const idx = r * cols + col;
      const loc = easeInOutCubic(clamp((e - idx * 0.07) / 0.65));
      if (loc > 0.01) {
        const rw = cw * loc + 1, rh = ch * loc + 1;
        ctx.roundRect(col * cw + (cw - rw) / 2, r * ch + (ch - rh) / 2, rw, rh, 12 * (1 - e));
      }
    }
    ctx.clip(); ctx.drawImage(inBuf, 0, 0); ctx.restore();
    ctx.save(); ctx.globalAlpha = bell(e);
    for (let r = 0; r < rows; r++) for (let col = 0; col < cols; col++) {
      ctx.strokeStyle = (r + col) % 2 === 0 ? BRAND.red : ink; ctx.lineWidth = 1.2;
      roundBox(ctx, col * cw + 2, r * ch + 2, cw - 4, ch - 4, 12); ctx.stroke();
    }
    ctx.restore();
  } else if (type === "page-turn") {
    const foldX = lerp(W, 0, e);
    if (foldX > 2) ctx.drawImage(outBuf, 0, 0, W, H, 0, (H * e * 0.08) / 2, foldX, H * (1 - e * 0.08));
    ctx.save(); ctx.beginPath(); ctx.rect(foldX, 0, W - foldX, H); ctx.clip(); ctx.drawImage(inBuf, 0, 0); ctx.restore();
    const grad = ctx.createLinearGradient(foldX - 24, 0, foldX + 24, 0);
    grad.addColorStop(0, "rgba(0,0,0,0)"); grad.addColorStop(0.5, "rgba(0,0,0,0.28)"); grad.addColorStop(0.55, "rgba(255,48,48,0.45)"); grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.save(); ctx.globalAlpha = bell(e); ctx.fillStyle = grad; ctx.fillRect(foldX - 24, 0, 48, H); ctx.restore();
  } else if (type === "zoom-blur-swap") {
    if (eq < 0.65) {
      const sc = 1 + eq * 2.2;
      ctx.save(); ctx.globalAlpha = clamp((1 - eq) * 2.2); ctx.filter = `blur(${(bell(eq) * 8).toFixed(1)}px)`;
      ctx.translate(W / 2, H / 2); ctx.scale(sc, sc); ctx.drawImage(outBuf, -W / 2, -H / 2); ctx.restore();
    }
    const r = Math.pow(eq, 0.9) * Math.hypot(W, H) * 0.65;
    ctx.save(); ctx.beginPath(); ctx.arc(W / 2, H / 2, r, 0, Math.PI * 2); ctx.clip();
    const scIn = lerp(1.38, 1, eq); ctx.globalAlpha = clamp(eq * 2.4); ctx.translate(W / 2, H / 2); ctx.scale(scIn, scIn);
    ctx.drawImage(inBuf, -W / 2, -H / 2); ctx.restore();
  } else if (type === "mask-pillar-wrap") {
    ctx.drawImage(outBuf, 0, 0);
    const N = 6, sw = W / N;
    for (let i = 0; i < N; i++) {
      const loc = easeInOutCubic(clamp((e - (i / N) * 0.35) / 0.65));
      const hh = loc * H, y = i % 2 === 0 ? 0 : H - hh;
      if (hh > 1) ctx.drawImage(inBuf, i * sw, y, sw + 1, hh, i * sw, y, sw + 1, hh);
    }
    ctx.save(); ctx.globalAlpha = bell(e);
    for (let i = 1; i < N; i++) { ctx.strokeStyle = i % 2 ? BRAND.red : ink; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(i * sw, 0); ctx.lineTo(i * sw, H); ctx.stroke(); }
    ctx.restore();
  } else if (type === "liquid-glass-wipe") {
    ctx.drawImage(outBuf, -e * 16, 0);
    const skew = W * 0.22, x = lerp(0, W + skew, e);
    ctx.save(); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(x, 0); ctx.lineTo(x - skew, H); ctx.lineTo(0, H); ctx.closePath(); ctx.clip(); ctx.drawImage(inBuf, 0, 0); ctx.restore();
    ctx.save(); ctx.globalAlpha = bell(e); ctx.translate(x - skew * 0.5, H / 2); ctx.transform(1, 0, -0.22, 1, 0, 0);
    const gg = ctx.createLinearGradient(-50, 0, 50, 0);
    gg.addColorStop(0, "rgba(255,255,255,0)"); gg.addColorStop(0.5, "rgba(255,48,48,0.42)"); gg.addColorStop(0.55, "rgba(255,255,255,0.4)"); gg.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = gg; ctx.fillRect(-50, -H / 2 - 40, 100, H + 80);
    ctx.strokeStyle = BRAND.red; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(50, -H / 2 - 40); ctx.lineTo(50, H / 2 + 40); ctx.stroke(); ctx.restore();
  } else if (type === "torus-wrap") {
    const dx = -eq * W * 1.05, dy = -eq * H * 0.22;
    ctx.save(); ctx.filter = `blur(${(bell(eq) * 12).toFixed(1)}px)`; ctx.drawImage(outBuf, dx, dy); ctx.restore();
    ctx.save(); ctx.filter = `blur(${(bell(eq) * 10).toFixed(1)}px)`; ctx.drawImage(inBuf, (1 - eq) * W * 1.05, (1 - eq) * H * 0.22); ctx.restore();
    const seamX = (1 - eq) * W;
    ctx.save(); ctx.globalAlpha = bell(eq); ctx.fillStyle = BRAND.red; ctx.fillRect(seamX - 2.5, 0, 5, H); ctx.fillStyle = ink; ctx.fillRect(seamX - 1, 0, 2, H); ctx.restore();
  } else if (type === "cylinder-wrap") {
    const strips = 28, sw = W / strips;
    const drawCurved = (src: HTMLCanvasElement, rotAngle: number, alpha: number) => {
      if (alpha <= 0.01) return;
      ctx.save(); ctx.globalAlpha = alpha;
      for (let i = 0; i < strips; i++) {
        const theta = ((i + 0.5) / strips - 0.5) * Math.PI * 0.9 + rotAngle;
        const cosT = Math.cos(theta);
        if (cosT <= 0.05) continue;
        const xScreen = W / 2 + Math.sin(theta) * (W * 0.5), wScreen = sw * cosT * 1.12, hScreen = H * (0.76 + 0.24 * cosT);
        ctx.drawImage(src, i * sw, 0, sw, H, xScreen - wScreen / 2, (H - hScreen) / 2, wScreen, hScreen);
        ctx.fillStyle = isLight ? `rgba(5,5,5,${(1 - cosT) * 0.16})` : `rgba(0,0,0,${(1 - cosT) * 0.65})`;
        ctx.fillRect(xScreen - wScreen / 2, (H - hScreen) / 2, wScreen, hScreen);
      }
      ctx.restore();
    };
    drawCurved(outBuf, -e * Math.PI * 0.52, e >= 0.99 ? 0 : 1);
    drawCurved(inBuf, (1 - e) * Math.PI * 0.52, e <= 0.01 ? 0 : clamp(e * 4));
    ctx.save(); ctx.globalAlpha = bell(e);
    const seamX = lerp(W * 0.88, W * 0.12, e);
    const grad = ctx.createLinearGradient(seamX - 36, 0, seamX + 36, 0);
    grad.addColorStop(0, "rgba(255,48,48,0)"); grad.addColorStop(0.5, "rgba(255,48,48,0.85)"); grad.addColorStop(1, "rgba(255,48,48,0)");
    ctx.fillStyle = grad; ctx.fillRect(seamX - 36, 0, 72, H); ctx.restore();
  } else if (type === "box-fold-wrap") {
    const outScale = 1 - e * 0.78;
    if (e < 0.99) { ctx.save(); ctx.globalAlpha = 1 - e * 0.5; ctx.drawImage(outBuf, 0, 0, W, H, 0, (H * (1 - (0.85 + 0.15 * outScale))) / 2, W * outScale, H * (0.85 + 0.15 * outScale)); ctx.restore(); }
    if (e > 0.01) { ctx.save(); ctx.drawImage(inBuf, 0, 0, W, H, W * (1 - e), (H * (1 - (0.85 + 0.15 * e))) / 2, W * e, H * (0.85 + 0.15 * e)); ctx.restore(); }
    ctx.save(); ctx.globalAlpha = bell(e); ctx.strokeStyle = BRAND.red; ctx.lineWidth = 2; const cx = lerp(W, 0, e); ctx.beginPath(); ctx.moveTo(cx, 0); ctx.lineTo(cx, H); ctx.stroke(); ctx.restore();
  } else if (type === "polar-vortex-wrap") {
    ctx.save(); ctx.translate(W / 2, H / 2); ctx.rotate((e * 140 * Math.PI) / 180); ctx.scale(1 + e * 1.3, 1 + e * 1.3); ctx.drawImage(outBuf, -W / 2, -H / 2); ctx.restore();
    const r = Math.pow(e, 1.15) * Math.hypot(W, H) * 0.56;
    ctx.save(); ctx.beginPath(); ctx.arc(W / 2, H / 2, r, 0, Math.PI * 2); ctx.clip();
    ctx.translate(W / 2, H / 2); ctx.rotate((-(1 - e) * 140 * Math.PI) / 180); const sc = lerp(1.55, 1, e); ctx.scale(sc, sc); ctx.drawImage(inBuf, -W / 2, -H / 2); ctx.restore();
    ctx.save(); ctx.globalAlpha = bell(e);
    [0.55, 0.8, 1.0].forEach((m, idx) => { ctx.strokeStyle = idx % 2 === 0 ? BRAND.red : ink; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(W / 2, H / 2, Math.max(1, r * m), 0, Math.PI * 2); ctx.stroke(); });
    ctx.restore();
  } else if (type === "temporal-slit-scan") {
    ctx.drawImage(outBuf, 0, 0);
    const N = 18, bh = H / N;
    for (let i = 0; i < N; i++) {
      const delay = (0.5 + 0.5 * Math.sin(i * 0.55)) * 0.42;
      const wx = easeInOutCubic(clamp((e - delay) / 0.58)) * W;
      if (wx > 0.5) { ctx.drawImage(inBuf, 0, i * bh, wx, bh + 1, 0, i * bh, wx, bh + 1); if (wx < W - 1) { ctx.fillStyle = BRAND.red; ctx.fillRect(Math.max(0, wx - 16), i * bh, 16, bh + 1); } }
    }
  } else if (type === "ribbon-wrap") {
    ctx.drawImage(outBuf, 0, 0);
    const skew = W * 0.28, x = lerp(0, W + skew, e);
    ctx.save(); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(x, 0); ctx.lineTo(x - skew, H); ctx.lineTo(0, H); ctx.closePath(); ctx.clip(); ctx.drawImage(inBuf, 0, 0); ctx.restore();
    const label = `TEJAX · ${(word ?? "FABLE").toUpperCase()} · TEJAX · ${(word ?? "FABLE").toUpperCase()}`;
    const bands = [
      { top: H * 0.16, h: 36, dir: 1, rot: -14, bg: BRAND.red, fg: BRAND.black },
      { top: H * 0.34, h: 42, dir: -1, rot: 14, bg: ink, fg: bg },
      { top: H * 0.52, h: 46, dir: 1, rot: -12, bg: BRAND.deep, fg: BRAND.red },
      { top: H * 0.70, h: 40, dir: -1, rot: 14, bg: BRAND.red, fg: BRAND.white },
    ];
    ctx.save(); ctx.globalAlpha = bell(e);
    bands.forEach((b) => {
      const shift = lerp(-W * 1.15, W * 1.15, e) * b.dir;
      ctx.save(); ctx.translate(W / 2 + shift, b.top); ctx.rotate((b.rot * Math.PI) / 180);
      ctx.fillStyle = b.bg; ctx.fillRect(-W, -b.h / 2, W * 2, b.h);
      ctx.font = `900 ${b.h * 0.56}px ${BRAND.display}`; ctx.fillStyle = b.fg; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(label, 0, 0); ctx.restore();
    });
    ctx.restore();
  } else if (type === "glyph-portal") {
    const outSc = 1 + Math.pow(eq, 2.2) * 5;
    ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(outSc, outSc); ctx.drawImage(outBuf, -W / 2, -H / 2); ctx.restore();
    const r = Math.pow(eq, 1.9) * Math.hypot(W, H) * 0.62;
    ctx.save(); ctx.beginPath(); ctx.arc(W / 2, H / 2, r, 0, Math.PI * 2); ctx.clip();
    const inSc = lerp(0.52, 1, eq); ctx.translate(W / 2, H / 2); ctx.scale(inSc, inSc); ctx.drawImage(inBuf, -W / 2, -H / 2); ctx.restore();
    const gScale = Math.exp(eq * 3.4) * 0.45;
    const ch = (word?.[0] ?? "O").toUpperCase();
    const glyph = "O0ADQR".includes(ch) ? ch : "O";
    ctx.save(); ctx.globalAlpha = bell(eq); ctx.translate(W / 2, H / 2); ctx.scale(gScale, gScale);
    ctx.font = `900 ${W * 0.48}px ${BRAND.display}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.strokeStyle = BRAND.red; ctx.lineWidth = Math.max(2, 10 / Math.sqrt(gScale)); ctx.strokeText(glyph, 0, 0); ctx.restore();
  } else if (type === "wireframe-handoff") {
    ctx.save(); ctx.filter = "grayscale(1) contrast(1.3)"; ctx.drawImage(outBuf, 0, 0); ctx.restore();
    const cols = 4, rows = 3, cw = W / cols, ch = H / rows;
    ctx.save(); ctx.beginPath();
    for (let r = 0; r < rows; r++) for (let col = 0; col < cols; col++) {
      const loc = easeInOutCubic(clamp((e - ((col + r) / 5) * 0.35) / 0.65));
      if (loc > 0.01) ctx.rect(col * cw + (cw * (1 - loc)) / 2, r * ch + (ch * (1 - loc)) / 2, cw * loc + 1, ch * loc + 1);
    }
    ctx.clip(); ctx.drawImage(inBuf, 0, 0); ctx.restore();
    ctx.save(); ctx.globalAlpha = bell(e); ctx.setLineDash([12, 8]); ctx.lineDashOffset = -e * 120; ctx.strokeStyle = BRAND.red; ctx.lineWidth = 2;
    for (let r = 0; r <= rows; r++) { ctx.beginPath(); ctx.moveTo(0, r * ch); ctx.lineTo(W, r * ch); ctx.stroke(); }
    ctx.restore();
  } else if (type === "loop-seam") {
    const uOut = clamp(eq * 2);
    if (eq < 0.52) {
      const sc = 1 - easeInCubic(uOut) * 0.86;
      ctx.save(); ctx.translate(W / 2, H * 0.48); ctx.scale(sc, sc); ctx.drawImage(outBuf, -W / 2, -H * 0.48); ctx.restore();
    }
    const uIn = clamp((eq - 0.42) / 0.58);
    if (uIn > 0) {
      const eu = easeOutCubic(uIn), r = eu * Math.hypot(W, H) * 0.62;
      ctx.save(); ctx.beginPath(); ctx.arc(W / 2, H * 0.48, r, 0, Math.PI * 2); ctx.clip();
      const sc = lerp(1.24, 1, eu); ctx.translate(W / 2, H * 0.48); ctx.scale(sc, sc); ctx.drawImage(inBuf, -W / 2, -H * 0.48); ctx.restore();
    }
    const burst = clamp((eq - 0.35) / 0.65), R = mulberry32(seed + 71);
    ctx.save(); ctx.globalCompositeOperation = isLight ? "source-over" : "lighter"; ctx.globalAlpha = bell(eq);
    for (let i = 0; i < 120; i++) {
      const ang = R() * Math.PI * 2, dist = burst * (80 + R() * 440), prev = Math.max(0, dist - 20 * burst);
      ctx.strokeStyle = i % 5 === 0 ? ink : BRAND.red; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(W / 2 + Math.cos(ang) * prev, H * 0.48 + Math.sin(ang) * prev);
      ctx.lineTo(W / 2 + Math.cos(ang) * dist, H * 0.48 + Math.sin(ang) * dist); ctx.stroke();
    }
    ctx.restore();
  } else if (type === "ink-bleed") {
    ctx.drawImage(outBuf, 0, 0);
    const R = mulberry32(seed + 19), diag = Math.hypot(W, H);
    ctx.save(); ctx.beginPath();
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + R() * 0.4;
      const rad = Math.pow(clamp((e - i * 0.04) / 0.72), 1.15) * diag * (0.48 + R() * 0.25);
      if (rad > 1) ctx.arc(W * 0.5 + Math.cos(a) * rad * 0.28, H * 0.48 + Math.sin(a) * rad * 0.28, rad, 0, Math.PI * 2);
    }
    ctx.clip(); ctx.drawImage(inBuf, 0, 0); ctx.restore();
    ctx.save(); ctx.globalAlpha = bell(e); ctx.strokeStyle = BRAND.red; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(W * 0.5, H * 0.48, Math.max(1, Math.pow(e, 1.1) * diag * 0.45), 0, Math.PI * 2); ctx.stroke(); ctx.restore();
  } else if (type === "cloth-unfold") {
    ctx.save(); ctx.globalAlpha = 1 - e * 0.35; ctx.drawImage(outBuf, 0, 0, W, H, W * e * 0.06, 0, W * (1 - e * 0.12), H * (1 - e * 0.16)); ctx.restore();
    const strips = 12, sh = H / strips;
    for (let i = 0; i < strips; i++) {
      const loc = easeInOutCubic(clamp((e - (i / strips) * 0.36) / 0.64));
      const sw = loc * W, sx = i % 2 ? W - sw : 0;
      if (sw > 1) ctx.drawImage(inBuf, sx, i * sh, sw, sh + 1, sx, i * sh, sw, sh + 1);
    }
    ctx.save(); ctx.globalAlpha = bell(e); ctx.fillStyle = BRAND.red; ctx.fillRect(0, e * H, W, 2.5); ctx.restore();
  } else if (type === "shatter-reassemble") {
    ctx.drawImage(outBuf, 0, 0);
    const R = mulberry32(seed + 41), cols = 4, rows = 6, cw = W / cols, ch = H / rows;
    for (let r = 0; r < rows; r++) for (let col = 0; col < cols; col++) {
      const loc = easeOutCubic(clamp((eq - R() * 0.55) / 0.45));
      if (loc > 0.02) {
        const pad = (1 - loc) * cw * 0.35, sw = Math.max(1, cw - pad * 2 + 1), sh = Math.max(1, ch - pad * 2 + 1);
        ctx.drawImage(inBuf, col * cw + pad, r * ch + pad, sw, sh, col * cw + pad, r * ch + pad, sw, sh);
      }
    }
    ctx.save(); ctx.globalAlpha = bell(eq); ctx.strokeStyle = BRAND.red; ctx.lineWidth = 1.5;
    for (let k = 1; k < rows; k++) { ctx.beginPath(); ctx.moveTo(0, k * ch); ctx.lineTo(W, (k - 0.3) * ch); ctx.stroke(); }
    ctx.restore();
  } else if (type === "dof-rack") {
    ctx.save(); ctx.filter = `blur(${(Math.pow(e, 1.2) * 12).toFixed(1)}px)`; ctx.drawImage(outBuf, -W * e * 0.04, -H * e * 0.04, W * (1 + e * 0.08), H * (1 + e * 0.08)); ctx.restore();
    const r = Math.pow(e, 0.85) * Math.hypot(W, H) * 0.62;
    ctx.save(); ctx.beginPath(); ctx.arc(W / 2, H / 2, r, 0, Math.PI * 2); ctx.clip();
    ctx.filter = `blur(${(Math.pow(1 - e, 1.2) * 12).toFixed(1)}px)`;
    const sc = lerp(1.08, 1, e); ctx.translate(W / 2, H / 2); ctx.scale(sc, sc); ctx.drawImage(inBuf, -W / 2, -H / 2); ctx.restore();
    ctx.save(); ctx.globalAlpha = bell(e) * 0.85; ctx.strokeStyle = BRAND.red; ctx.lineWidth = 2; ctx.setLineDash([16, 120]); ctx.strokeRect(W * 0.28, H * 0.38, W * 0.44, H * 0.24); ctx.restore();
  } else if (type === "horizontal-blinds") {
    ctx.drawImage(outBuf, 0, 0);
    const N = 12, bh = H / N;
    for (let i = 0; i < N; i++) {
      const loc = easeInOutCubic(clamp((e - (i / N) * 0.35) / 0.65));
      const hh = loc * bh + 1, y0 = i * bh + (bh - hh) / 2;
      if (hh > 1) ctx.drawImage(inBuf, 0, y0, W, hh, 0, y0, W, hh);
    }
    ctx.save(); ctx.globalAlpha = bell(e) * 0.65;
    for (let i = 0; i < N; i++) { ctx.strokeStyle = i % 3 === 0 ? BRAND.red : ink; ctx.beginPath(); ctx.moveTo(0, i * bh); ctx.lineTo(W, i * bh); ctx.stroke(); }
    ctx.restore();
  } else if (type === "radial-iris") {
    ctx.drawImage(outBuf, 0, 0);
    const r = Math.pow(e, 1.05) * Math.hypot(W, H) * 0.56;
    ctx.save(); ctx.beginPath(); ctx.arc(W / 2, H / 2, r, 0, Math.PI * 2); ctx.clip();
    const sc = lerp(1.16, 1, e); ctx.translate(W / 2, H / 2); ctx.scale(sc, sc); ctx.drawImage(inBuf, -W / 2, -H / 2); ctx.restore();
    ctx.save(); ctx.globalAlpha = bell(e); ctx.strokeStyle = BRAND.red; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(W / 2, H / 2, Math.max(1, r), 0, Math.PI * 2); ctx.stroke(); ctx.restore();
  } else if (type === "glitch-datamosh") {
    const peak = Math.pow(bell(p), 1.6), sx = Math.sin(p * 40) * 24 * peak;
    ctx.drawImage(outBuf, sx, 0);
    const N = 10, bh = H / N;
    for (let i = 0; i < N; i++) if (p > (i % 3) * 0.18 + 0.15) ctx.drawImage(inBuf, 0, i * bh, W, bh + 1, -sx * 0.5, i * bh, W, bh + 1);
    ctx.save(); ctx.globalAlpha = peak * 0.8; ctx.fillStyle = BRAND.red; ctx.fillRect(0, H * 0.42, W, 8); ctx.restore();
  } else if (type === "gravity-drop") {
    ctx.save(); ctx.translate(W / 2, H / 2 + Math.pow(eq, 2) * H); ctx.rotate((eq * 4 * Math.PI) / 180); ctx.drawImage(outBuf, -W / 2, -H / 2); ctx.restore();
    ctx.save(); ctx.drawImage(inBuf, 0, -(1 - eq) * H); ctx.restore();
    ctx.save(); ctx.globalAlpha = bell(eq); ctx.fillStyle = BRAND.red; ctx.fillRect(0, 0, W, 3.5); ctx.restore();
  } else if (type === "card-flip-3d") {
    const wScale = Math.max(0.02, Math.abs(Math.cos(e * Math.PI)));
    const src = e < 0.5 ? outBuf : inBuf;
    ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(wScale, 1 - bell(e) * 0.08); ctx.drawImage(src, -W / 2, -H / 2); ctx.restore();
    ctx.save(); ctx.globalAlpha = Math.pow(bell(e), 3); ctx.fillStyle = BRAND.red; ctx.fillRect(W / 2 - 2, 0, 4, H); ctx.restore();
  } else if (type === "seamless-morph") {
    const pinch = bell(e) * 0.16, rad = Math.round(bell(e) * 70);
    ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(1 - pinch, 1 - pinch); ctx.drawImage(outBuf, -W / 2, -H / 2); ctx.restore();
    const pad = (1 - e) * 76;
    ctx.save(); roundBox(ctx, pad, pad, W - pad * 2, H - pad * 2, rad); ctx.clip();
    const sc = lerp(0.88, 1, e); ctx.translate(W / 2, H / 2); ctx.scale(sc, sc); ctx.drawImage(inBuf, -W / 2, -H / 2); ctx.restore();
    ctx.save(); ctx.globalAlpha = bell(e); ctx.strokeStyle = BRAND.red; ctx.lineWidth = 2; roundBox(ctx, pad, pad, W - pad * 2, H - pad * 2, rad); ctx.stroke(); ctx.restore();
  } else if (type === "infinite-scroll-wrap") {
    ctx.save(); ctx.filter = `blur(${(bell(eq) * 8).toFixed(1)}px)`; ctx.drawImage(outBuf, 0, -eq * H); ctx.drawImage(inBuf, 0, (1 - eq) * H); ctx.restore();
    ctx.save(); ctx.globalAlpha = bell(eq); ctx.fillStyle = BRAND.red; ctx.fillRect(0, (1 - eq) * H - 2, W, 4); ctx.restore();
  } else if (type === "mobius-wrap") {
    const hScale = Math.max(0.04, Math.abs(Math.cos(e * Math.PI)));
    ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(1 - bell(e) * 0.2, hScale); ctx.drawImage(e < 0.5 ? outBuf : inBuf, -W / 2, -H / 2); ctx.restore();
    ctx.save(); ctx.globalAlpha = bell(e); ctx.strokeStyle = BRAND.red; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, H * 0.5); ctx.quadraticCurveTo(W * 0.5, H * (0.2 + e * 0.6), W, H * 0.5); ctx.stroke(); ctx.restore();
  } else if (type === "parallax-tunnel-wrap") {
    ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(1 + eq * 2.4, 1 + eq * 2.4); ctx.drawImage(outBuf, -W / 2, -H / 2); ctx.restore();
    const r = Math.pow(eq, 1.15) * Math.hypot(W, H) * 0.62;
    ctx.save(); ctx.beginPath(); ctx.arc(W / 2, H / 2, r, 0, Math.PI * 2); ctx.clip();
    const sc = lerp(0.45, 1, eq); ctx.translate(W / 2, H / 2); ctx.scale(sc, sc); ctx.drawImage(inBuf, -W / 2, -H / 2); ctx.restore();
    ctx.save(); ctx.globalAlpha = bell(eq);
    [0.3, 0.55, 0.8].forEach((m, idx) => { const p0 = (1 - eq) * 80 * m; ctx.strokeStyle = idx === 1 ? BRAND.red : ink; ctx.lineWidth = 1.5; roundBox(ctx, p0, p0, W - p0 * 2, H - p0 * 2, 14); ctx.stroke(); });
    ctx.restore();
  } else if (type === "circular-pan-wrap") {
    const arc = Math.sin(e * Math.PI) * 18;
    ctx.drawImage(outBuf, -e * W, -arc);
    ctx.drawImage(inBuf, (1 - e) * W, arc);
    ctx.save(); ctx.globalAlpha = bell(e); ctx.fillStyle = BRAND.red; ctx.fillRect((1 - e) * W - 1.5, 0, 3, H); ctx.restore();
  } else if (type === "whip-pan" || type === "whip-pan-up") {
    const horiz = type === "whip-pan";
    ctx.save(); ctx.filter = `blur(${(bell(eq) * 12).toFixed(1)}px)`;
    ctx.drawImage(outBuf, horiz ? -eq * W : 0, horiz ? 0 : -eq * H);
    ctx.drawImage(inBuf, horiz ? (1 - eq) * W : 0, horiz ? 0 : (1 - eq) * H);
    ctx.restore();
  } else if (type === "rgb-split" || type === "chromatic-aberration") {
    const a = bell(p) * (type === "rgb-split" ? 24 : 14), src = p >= 0.5 ? inBuf : outBuf;
    ctx.save(); ctx.drawImage(src, a * 0.4, 0); ctx.globalCompositeOperation = isLight ? "multiply" : "screen"; ctx.globalAlpha = 0.65; ctx.drawImage(src, -a, 0); ctx.restore();
  } else if (type === "scanline") {
    ctx.drawImage(outBuf, 0, 0); const y = e * H; ctx.drawImage(inBuf, 0, 0, W, Math.max(1, y), 0, 0, W, Math.max(1, y)); ctx.fillStyle = ink; ctx.fillRect(0, y - 2, W, 3.5);
  } else if (type === "glitch") {
    const R = mulberry32(seed + Math.floor(p * 30) * 31), order = mulberry32(seed), bh = H / 16, jit = (R() - 0.5) * 36 * bell(p);
    for (let i = 0; i < 16; i++) { const src = p > order() * 0.8 + 0.1 ? inBuf : outBuf; ctx.drawImage(src, 0, i * bh, W, bh + 1, (src === inBuf ? -0.6 : 1) * jit, i * bh, W, bh + 1); }
  } else if (type === "shutter") {
    ctx.drawImage(outBuf, 0, 0); const sw = W / 9;
    for (let i = 0; i < 9; i++) { const hh = easeInOutCubic(clamp((e - (i / 9) * 0.4) / 0.6)) * H, y = i % 2 ? H - hh : 0; if (hh > 1) ctx.drawImage(inBuf, i * sw, y, sw + 1, hh, i * sw, y, sw + 1, hh); }
  } else {
    ctx.drawImage(outBuf, 0, 0);
    const skew = W * 0.25, x = lerp(0, W + skew, e);
    ctx.save(); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(x, 0); ctx.lineTo(x - skew, H); ctx.lineTo(0, H); ctx.closePath(); ctx.clip(); ctx.drawImage(inBuf, 0, 0); ctx.restore();
    ctx.save(); ctx.globalAlpha = bell(e); ctx.strokeStyle = BRAND.red; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x - skew, H); ctx.stroke(); ctx.restore();
  }

  ctx.restore();
}

export function LiveReelStudio({ presets, renderableTransitions, hasMp4, hasFableMp4 = false }: Props) {
  const [presetIdx, setPresetIdx] = useState(0);
  const activePreset = presets[presetIdx] ?? presets[0];
  const activeMp4Src =
    activePreset?.id === "fable-5-2" && hasFableMp4
      ? "/tejax-fable-reel.mp4"
      : hasMp4
        ? "/tejax-opus-reel.mp4"
        : hasFableMp4
          ? "/tejax-fable-reel.mp4"
          : null;
  const { project, beats, strongBeats, energyValues, energyHop, voiceEnergyValues = [], voiceEnergyHop = 0.05, speechSegments = [], bpm, audioUrl, srtUrl } = activePreset;
  const duration = project.meta.durationSeconds || 45;

  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [safeOverlay, setSafeOverlay] = useState(false);
  const [seamlessLoop, setSeamlessLoop] = useState(true);
  const [audioOn, setAudioOn] = useState(true);
  const [bedOn, setBedOn] = useState(false);
  const [captionsOn, setCaptionsOn] = useState(project.meta.showCaptions !== false);
  const [themeOverride, setThemeOverride] = useState<"auto" | "light" | "dark">("auto");
  const [targetFps, setTargetFps] = useState<30 | 60>(60);
  const [aspectRatio, setAspectRatio] = useState<AspectPreset>("9:16");
  const [colorGrade, setColorGrade] = useState<ColorGrade>("natural");
  const [speedMul, setSpeedMul] = useState(1);
  const [selectedTransition, setSelectedTransition] = useState("dof-rack");
  const [activeSceneLabel, setActiveSceneLabel] = useState(project.scenes[0]?.type ?? "hook");
  const [activeTransLabel, setActiveTransLabel] = useState("—");
  const [mode, setMode] = useState<"studio" | "mp4">("studio");

  const resolvedTheme: "light" | "dark" = themeOverride === "auto" ? (project.meta.theme ?? "dark") : themeOverride;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const offOutRef = useRef<HTMLCanvasElement | null>(null);
  const offInRef = useRef<HTMLCanvasElement | null>(null);
  const outroTargetsRef = useRef<{ x: number; y: number }[]>([]);
  const videoElsRef = useRef<Map<string, HTMLVideoElement>>(new Map());
  const voiceElRef = useRef<HTMLAudioElement | null>(null);

  const timeRef = useRef(0);
  const playingRef = useRef(false);
  const safeRef = useRef(false);
  const loopRef = useRef(true);
  const audioOnRef = useRef(true);
  const bedOnRef = useRef(false);
  const captionsOnRef = useRef(true);
  const themeRef = useRef<"light" | "dark">(resolvedTheme);
  const fpsRef = useRef<30 | 60>(30);
  const speedRef = useRef(1);
  const hasVoiceRef = useRef(false);
  const speechRef = useRef<SpeechSegment[]>(speechSegments);
  const sandboxRef = useRef<{ id: string; startMs: number; durMs: number; outIdx: number; inIdx: number } | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const lastBeatRef = useRef(-1);
  const lastTransRef = useRef(-1);

  useEffect(() => { playingRef.current = playing; }, [playing]);
  useEffect(() => { safeRef.current = safeOverlay; }, [safeOverlay]);
  useEffect(() => { loopRef.current = seamlessLoop; }, [seamlessLoop]);
  useEffect(() => { audioOnRef.current = audioOn; }, [audioOn]);
  useEffect(() => { bedOnRef.current = bedOn; }, [bedOn]);
  useEffect(() => { captionsOnRef.current = captionsOn; }, [captionsOn]);
  useEffect(() => { themeRef.current = resolvedTheme; }, [resolvedTheme]);
  useEffect(() => { fpsRef.current = targetFps; }, [targetFps]);
  useEffect(() => { speedRef.current = speedMul; }, [speedMul]);
  useEffect(() => { hasVoiceRef.current = Boolean(audioUrl); }, [audioUrl]);
  useEffect(() => { speechRef.current = speechSegments; }, [speechSegments]);

  useEffect(() => {
    if (!audioUrl) {
      voiceElRef.current = null;
      return;
    }
    const el = document.createElement("audio");
    el.src = audioUrl;
    el.preload = "auto";
    el.loop = false;
    voiceElRef.current = el;
    return () => {
      el.pause();
      el.src = "";
      if (voiceElRef.current === el) voiceElRef.current = null;
    };
  }, [audioUrl]);

  useEffect(() => {
    const el = voiceElRef.current;
    if (!el) return;
    el.playbackRate = speedMul;
    el.muted = !audioOn;
    if (playing && mode === "studio" && audioOn) {
      try {
        if (Math.abs(el.currentTime - timeRef.current) > 0.2) el.currentTime = timeRef.current;
      } catch {}
      void el.play().catch(() => {});
    } else {
      el.pause();
    }
  }, [playing, audioOn, speedMul, mode, audioUrl]);

  useEffect(() => {
    const map = videoElsRef.current;
    const sources = Array.from(new Set(project.scenes.map((s) => s.media?.src).filter((x): x is string => Boolean(x))));
    for (const src of sources) {
      if (!map.has(src)) {
        const v = document.createElement("video");
        v.src = `/${src}`;
        v.muted = true;
        v.playsInline = true;
        v.loop = true;
        v.preload = "auto";
        map.set(src, v);
      }
    }
    return () => {
      for (const v of map.values()) v.pause();
    };
  }, [project]);

  const playClickOrBeat = useCallback((isStrong: boolean, isTransition: boolean) => {
    if (!audioOnRef.current || typeof window === "undefined") return;
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      if (!audioCtxRef.current) audioCtxRef.current = new AC();
      const actx = audioCtxRef.current;
      if (actx.state === "suspended") void actx.resume();
      const now = actx.currentTime;

      const curT = timeRef.current;
      const speaking = speechRef.current.some((s) => curT >= s.start - 0.05 && curT <= s.end + 0.05);
      // Automatically duck SFX & ambient bed (-12dB equivalent) while voice speaks
      const scale = speaking && hasVoiceRef.current ? 0.25 : hasVoiceRef.current ? 0.55 : 1.0;

      const osc = actx.createOscillator();
      const gain = actx.createGain();
      osc.type = isTransition ? "triangle" : "sine";
      osc.frequency.setValueAtTime(isStrong ? 140 : 95, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + (isStrong ? 0.16 : 0.09));
      gain.gain.setValueAtTime((isStrong ? 0.24 : 0.12) * scale, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + (isStrong ? 0.18 : 0.1));
      osc.connect(gain);
      gain.connect(actx.destination);
      osc.start(now);
      osc.stop(now + 0.2);

      if (bedOnRef.current && isStrong && !isTransition) {
        // Subtle warm studio pulse pad chord that ducks under speech
        [110, 164.81, 220].forEach((freq) => {
          const pad = actx.createOscillator();
          const pGain = actx.createGain();
          pad.type = "sine";
          pad.frequency.setValueAtTime(freq, now);
          pGain.gain.setValueAtTime(0.001, now);
          pGain.gain.linearRampToValueAtTime(0.032 * scale, now + 0.08);
          pGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.85);
          pad.connect(pGain);
          pGain.connect(actx.destination);
          pad.start(now);
          pad.stop(now + 0.88);
        });
      }

      if (isTransition) {
        const whoosh = actx.createOscillator();
        const wGain = actx.createGain();
        whoosh.type = "sawtooth";
        whoosh.frequency.setValueAtTime(180, now);
        whoosh.frequency.exponentialRampToValueAtTime(640, now + 0.16);
        wGain.gain.setValueAtTime(0.06 * scale, now);
        wGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        whoosh.connect(wGain);
        wGain.connect(actx.destination);
        whoosh.start(now);
        whoosh.stop(now + 0.2);
      }
    } catch {}
  }, []);

  const jumpToTime = useCallback((t: number) => {
    const clamped = clamp(t, 0, Math.max(0.01, duration - 0.05));
    timeRef.current = clamped;
    setCurrentTime(clamped);
    if (voiceElRef.current) {
      try { voiceElRef.current.currentTime = clamped; } catch {}
    }
  }, [duration]);

  const triggerSandbox = useCallback(
    (id: string) => {
      setMode("studio");
      setSelectedTransition(id);
      const t = timeRef.current;
      const idx = Math.max(0, project.scenes.findIndex((s) => t >= s.start && t <= s.start + s.duration));
      const nextIdx = (idx + 1) % project.scenes.length;
      sandboxRef.current = { id, startMs: performance.now(), durMs: 950, outIdx: idx, inIdx: nextIdx };
      playClickOrBeat(true, true);
    },
    [playClickOrBeat, project.scenes],
  );

  useEffect(() => {
    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent<string>).detail;
      if (detail) triggerSandbox(detail);
    };
    window.addEventListener("tejax:preview-transition", handler);
    return () => window.removeEventListener("tejax:preview-transition", handler);
  }, [triggerSandbox]);

  useEffect(() => {
    if (mode !== "studio") return;
    if (!offOutRef.current) {
      const c1 = document.createElement("canvas");
      c1.width = W; c1.height = H; offOutRef.current = c1;
    }
    if (!offInRef.current) {
      const c2 = document.createElement("canvas");
      c2.width = W; c2.height = H; offInRef.current = c2;
    }
    if (!outroTargetsRef.current.length) {
      const tc = document.createElement("canvas");
      tc.width = W; tc.height = H;
      const tctx = tc.getContext("2d");
      if (tctx) {
        const fs = fitFont("TEJAX", (W - 100) * 0.96, W * 0.3, 0.7);
        tctx.fillStyle = "#fff";
        tctx.font = `900 ${fs}px ${BRAND.display}`;
        tctx.textAlign = "center";
        tctx.textBaseline = "middle";
        tctx.fillText("TEJAX", W / 2, H * 0.44);
        const data = tctx.getImageData(0, 0, W, H).data;
        const pts: { x: number; y: number }[] = [];
        for (let y = 0; y < H; y += 5) for (let x = 0; x < W; x += 5) if (data[(y * W + x) * 4 + 3] > 128) pts.push({ x, y });
        outroTargetsRef.current = pts;
      }
    }

    let rafId = 0;
    let lastTs = performance.now();
    let lastPaintTs = performance.now();

    const frameLoop = (now: number) => {
      const minStepMs = 1000 / fpsRef.current;
      if (playingRef.current && now - lastPaintTs < minStepMs * 0.72) {
        rafId = requestAnimationFrame(frameLoop);
        return;
      }
      lastPaintTs = now;

      const dt = Math.min(0.1, ((now - lastTs) / 1000) * speedRef.current);
      lastTs = now;

      if (playingRef.current) {
        let nextT = timeRef.current + dt;
        let wrapped = false;
        if (nextT >= duration) {
          if (loopRef.current) {
            nextT = nextT % duration;
            wrapped = true;
          } else {
            nextT = 0;
            playingRef.current = false;
            setPlaying(false);
          }
        }
        timeRef.current = nextT;
        setCurrentTime(nextT);

        const voice = voiceElRef.current;
        if (voice && audioOnRef.current && playingRef.current) {
          if (wrapped || Math.abs(voice.currentTime - nextT) > 0.25) {
            try { voice.currentTime = nextT; } catch {}
          }
          if (voice.paused) void voice.play().catch(() => {});
        } else if (voice && !voice.paused) {
          voice.pause();
        }

        const bIdx = lastIndex(beats, nextT);
        if (bIdx !== lastBeatRef.current && bIdx >= 0) {
          lastBeatRef.current = bIdx;
          const bTime = beats[bIdx];
          playClickOrBeat(strongBeats.some((sb) => Math.abs(sb - bTime) < 0.04), false);
        }
      }

      const canvas = canvasRef.current;
      const outBuf = offOutRef.current;
      const inBuf = offInRef.current;
      const ctx = canvas?.getContext("2d");
      const outCtx = outBuf?.getContext("2d");
      const inCtx = inBuf?.getContext("2d");
      const curTheme = themeRef.current;
      const isLight = curTheme === "light";

      if (ctx && outBuf && inBuf && outCtx && inCtx) {
        const t = timeRef.current;
        const sb = sandboxRef.current;

        if (sb) {
          const sp = (now - sb.startMs) / sb.durMs;
          if (sp >= 1) sandboxRef.current = null;
          else {
            const outScene = project.scenes[sb.outIdx] ?? project.scenes[0];
            const inScene = project.scenes[sb.inIdx] ?? project.scenes[0];
            outCtx.clearRect(0, 0, W, H); inCtx.clearRect(0, 0, W, H);
            drawScene(outCtx, outScene, outScene.start + outScene.duration * 0.55, project, beats, strongBeats, energyValues, energyHop, voiceEnergyValues, voiceEnergyHop, speechSegments, curTheme, outroTargetsRef.current, videoElsRef.current, false);
            drawScene(inCtx, inScene, inScene.start + inScene.duration * 0.45, project, beats, strongBeats, energyValues, energyHop, voiceEnergyValues, voiceEnergyHop, speechSegments, curTheme, outroTargetsRef.current, videoElsRef.current, false);
            renderTransition(ctx, outBuf, inBuf, sb.id, sp, outScene.lines?.[0] ?? "FABLE", hashStr(sb.id), isLight);
            setActiveSceneLabel(`${outScene.type} -> ${inScene.type}`);
            setActiveTransLabel(sb.id);
          }
        }

        if (!sandboxRef.current) {
          const outro = project.scenes[project.scenes.length - 1];
          const hook = project.scenes[0];
          const loopWin = 0.6;
          if (loopRef.current && outro && hook && t >= duration - loopWin) {
            const lp = clamp((t - (duration - loopWin)) / loopWin);
            outCtx.clearRect(0, 0, W, H); inCtx.clearRect(0, 0, W, H);
            drawScene(outCtx, outro, t, project, beats, strongBeats, energyValues, energyHop, voiceEnergyValues, voiceEnergyHop, speechSegments, curTheme, outroTargetsRef.current, videoElsRef.current, playingRef.current);
            drawScene(inCtx, hook, lp * 0.25, project, beats, strongBeats, energyValues, energyHop, voiceEnergyValues, voiceEnergyHop, speechSegments, curTheme, outroTargetsRef.current, videoElsRef.current, playingRef.current);
            renderTransition(ctx, outBuf, inBuf, "loop-seam", lp, "TEJAX", 99, isLight);
            setActiveSceneLabel("outro ↺ hook");
            setActiveTransLabel("loop-seam");
          } else {
            const active = project.scenes.filter((s) => t >= s.start && t < s.start + s.duration);
            if (active.length >= 2) {
              const outS = active[0], inS = active[1];
              const tr = outS.transitionOut;
              const tp = clamp((t - inS.start) / Math.max(0.01, tr?.duration ?? 0.5));
              const transIdx = project.scenes.indexOf(outS);
              if (playingRef.current && transIdx !== lastTransRef.current) {
                lastTransRef.current = transIdx;
                playClickOrBeat(true, true);
              }
              outCtx.clearRect(0, 0, W, H); inCtx.clearRect(0, 0, W, H);
              drawScene(outCtx, outS, t, project, beats, strongBeats, energyValues, energyHop, voiceEnergyValues, voiceEnergyHop, speechSegments, curTheme, outroTargetsRef.current, videoElsRef.current, playingRef.current);
              drawScene(inCtx, inS, t, project, beats, strongBeats, energyValues, energyHop, voiceEnergyValues, voiceEnergyHop, speechSegments, curTheme, outroTargetsRef.current, videoElsRef.current, playingRef.current);
              renderTransition(ctx, outBuf, inBuf, tr?.type ?? "zoom-blur-swap", tp, tr?.word ?? outS.lines?.[0], hashStr(outS.id), isLight);
              setActiveSceneLabel(`${outS.type} -> ${inS.type}`);
              setActiveTransLabel(tr?.type ?? "cut");
            } else {
              const cur = active[0] ?? project.scenes[0];
              drawScene(ctx, cur, t, project, beats, strongBeats, energyValues, energyHop, voiceEnergyValues, voiceEnergyHop, speechSegments, curTheme, outroTargetsRef.current, videoElsRef.current, playingRef.current);
              setActiveSceneLabel(cur.type);
              setActiveTransLabel("—");
            }
          }
        }

        const outroStart = project.scenes[project.scenes.length - 1]?.start ?? duration;
        if (captionsOnRef.current && t < outroStart) {
          drawSyncCaptionsCanvas(ctx, speechSegments, t, isLight, project.meta.safeArea.bottom);
        }

        if (t >= 1.6 && t < outroStart) {
          ctx.save();
          ctx.fillStyle = BRAND.red;
          ctx.fillRect(project.meta.safeArea.left * 0.5, 48, 6, 6);
          ctx.font = `900 13px ${BRAND.display}`;
          ctx.fillStyle = isLight ? "rgba(5,5,5,0.85)" : "rgba(255,255,255,0.85)";
          ctx.textBaseline = "middle";
          ctx.fillText("T E J A X", project.meta.safeArea.left * 0.5 + 14, 51);
          ctx.restore();
        }

        drawFilmGrainCanvas(ctx, Math.floor(t * 30), isLight);

        // Razor-thin reel progress indicator
        ctx.save();
        ctx.fillStyle = isLight ? "rgba(5,5,5,0.08)" : "rgba(255,255,255,0.1)";
        ctx.fillRect(0, H - 3, W, 3);
        ctx.fillStyle = BRAND.red;
        ctx.fillRect(0, H - 3, W * clamp(t / duration), 3);
        ctx.restore();

        if (safeRef.current) {
          const sa = project.meta.safeArea;
          ctx.save();
          ctx.strokeStyle = "rgba(255,48,48,0.45)";
          ctx.setLineDash([6, 6]);
          ctx.lineWidth = 1;
          ctx.strokeRect(sa.left * 0.5, sa.top * 0.5, W - (sa.left + sa.right) * 0.5, H - (sa.top + sa.bottom) * 0.5);
          ctx.restore();
        }
      }

      rafId = requestAnimationFrame(frameLoop);
    };

    rafId = requestAnimationFrame(frameLoop);
    return () => cancelAnimationFrame(rafId);
  }, [beats, duration, energyHop, energyValues, mode, playClickOrBeat, project, speechSegments, strongBeats, voiceEnergyHop, voiceEnergyValues]);

  const gradeCss =
    colorGrade === "warm-editorial"
      ? "contrast(1.04) saturate(1.08) sepia(0.08)"
      : colorGrade === "cool-tech"
        ? "contrast(1.06) saturate(0.92) hue-rotate(-6deg)"
        : colorGrade === "obsidian-contrast"
          ? "contrast(1.12) brightness(0.98) saturate(1.06)"
          : "none";

  const frameClass =
    aspectRatio === "9:16"
      ? "aspect-[9/16]"
      : aspectRatio === "1:1"
        ? "aspect-square"
        : "aspect-video";

  return (
    <div id="tejax-live-studio" className="mx-auto w-full max-w-[390px]">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-widest text-white/60">
        <span className="flex items-center gap-1.5">
          <span className={`inline-block h-2 w-2 rounded-full ${playing ? "animate-pulse bg-[#FF3030]" : "bg-white/40"}`} />
          LIVE STUDIO · {bpm.toFixed(0)} BPM · {targetFps} FPS
        </span>
        <div className="flex flex-wrap gap-1">
          {presets.map((pr, idx) => (
            <button
              key={pr.id}
              type="button"
              onClick={() => {
                setMode("studio");
                setPresetIdx(idx);
                setThemeOverride("auto");
                jumpToTime(0);
              }}
              className={`border px-2 py-0.5 transition ${
                presetIdx === idx && mode === "studio"
                  ? "border-[#FF3030] bg-[#FF3030] font-bold text-black"
                  : "border-white/20 text-white/60 hover:text-white"
              }`}
            >
              {pr.label}
            </button>
          ))}
          {activeMp4Src ? (
            <button
              type="button"
              onClick={() => { setPlaying(false); setMode("mp4"); }}
              className={`border px-2 py-0.5 ${mode === "mp4" ? "border-[#FF3030] bg-[#FF3030] font-bold text-black" : "border-white/20 text-white/60"}`}
            >
              MP4 4K
            </button>
          ) : null}
        </div>
      </div>

      {mode === "mp4" && activeMp4Src ? (
        <video key={activeMp4Src} className="aspect-[9/16] w-full border border-white/15 bg-black" src={activeMp4Src} controls playsInline preload="metadata" />
      ) : (
        <div className="border border-white/15 bg-[#0A0A0A]">
          <div className={`relative ${frameClass} w-full overflow-hidden bg-[#050505] transition-all duration-300`}>
            <canvas
              ref={canvasRef}
              width={W}
              height={H}
              style={{ filter: gradeCss }}
              className={`h-full w-full ${aspectRatio === "9:16" ? "" : "object-cover object-center"}`}
            />
            <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between bg-gradient-to-b from-black/75 to-transparent px-3 py-2 font-mono text-[10px] uppercase tracking-wider">
              <span className="text-[#FF3030]">{activeSceneLabel}</span>
              <span className="text-white/80">{activeTransLabel}</span>
            </div>
            <button
              type="button"
              aria-label={playing ? "Pause preview" : "Play preview"}
              onClick={() => { if (!playing) playClickOrBeat(true, false); setPlaying((v) => !v); }}
              className="absolute bottom-3 right-3 border border-white/30 bg-black/85 px-3 py-1.5 font-mono text-[11px] font-bold uppercase tracking-widest text-white transition hover:border-[#FF3030] hover:bg-[#FF3030] hover:text-black"
            >
              {playing ? "❚❚ Pause" : "▶ Play Reel"}
            </button>
          </div>

          <div className="space-y-2.5 border-t border-white/10 p-3">
            <div>
              <div className="relative h-5">
                {strongBeats.map((b) => (
                  <span key={b} style={{ left: `${(b / duration) * 100}%` }} className="pointer-events-none absolute top-0 h-2 w-px bg-[#FF3030]/60" />
                ))}
                <input
                  type="range"
                  min={0}
                  max={duration}
                  step={0.033}
                  value={currentTime}
                  aria-label="Reel timeline scrubber"
                  onChange={(e) => jumpToTime(Number(e.target.value))}
                  className="relative z-10 w-full accent-[#FF3030]"
                />
              </div>
              <div className="flex justify-between font-mono text-[10px] uppercase tracking-wider text-white/50">
                <span>{currentTime.toFixed(2)}s / {duration.toFixed(0)}s · {project.scenes.length} scenes</span>
                <span>{resolvedTheme === "light" ? "WHITE EDITORIAL" : "OBSIDIAN KEYNOTE"}</span>
              </div>
            </div>

            {/* Scene Quick-Jump Bar to inspect voice-to-visual sync per scene */}
            <div className="flex flex-wrap gap-1 border-t border-white/10 pt-2">
              {project.scenes.map((sc, idx) => {
                const isCur = currentTime >= sc.start && currentTime < sc.start + sc.duration;
                return (
                  <button
                    key={sc.id}
                    type="button"
                    title={`${sc.id} (${sc.type})`}
                    onClick={() => jumpToTime(sc.start + (idx === 0 ? 0.4 : 0.65))}
                    className={`border px-1.5 py-0.5 font-mono text-[9px] uppercase transition ${
                      isCur ? "border-[#FF3030] bg-[#FF3030] font-bold text-black" : "border-white/15 text-white/55 hover:text-white"
                    }`}
                  >
                    {String(idx + 1).padStart(2, "0")}
                  </button>
                );
              })}
              {srtUrl ? (
                <a
                  href={srtUrl}
                  download
                  className="ml-auto border border-white/20 px-1.5 py-0.5 font-mono text-[9px] uppercase text-[#FF3030] hover:border-[#FF3030]"
                >
                  .SRT ↓
                </a>
              ) : null}
            </div>

            <div className="space-y-1.5 border-t border-white/10 pt-2.5">
              <div className="font-mono text-[10px] uppercase tracking-widest text-white/50">
                {renderableTransitions.length} Transitions · Editorial, Wrapping &amp; Seamless
              </div>
              <div className="flex gap-1.5">
                <select
                  value={selectedTransition}
                  onChange={(e) => setSelectedTransition(e.target.value)}
                  aria-label="Select transition effect"
                  className="min-w-0 flex-1 border border-white/20 bg-[#050505] px-2 py-1 font-mono text-[11px] text-white"
                >
                  {renderableTransitions.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.id} ({t.category})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => triggerSandbox(selectedTransition)}
                  className="bg-[#FF3030] px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-black transition hover:brightness-110"
                >
                  Trigger
                </button>
              </div>
              <div className="flex flex-wrap gap-1 pt-0.5">
                {FEATURED_WRAP_IDS.map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => triggerSandbox(id)}
                    className={`border px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider transition ${
                      selectedTransition === id
                        ? "border-[#FF3030] bg-[#FF3030]/20 text-[#FF3030]"
                        : "border-white/15 text-white/60 hover:border-white/40 hover:text-white"
                    }`}
                  >
                    {id}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5 border-t border-white/10 pt-2.5 font-mono text-[9.5px] uppercase tracking-wider">
              <button
                type="button"
                onClick={() => setThemeOverride((t) => (t === "auto" ? (project.meta.theme === "light" ? "dark" : "light") : t === "light" ? "dark" : "auto"))}
                className={`border px-2 py-1 ${themeOverride !== "auto" ? "border-[#FF3030] text-[#FF3030]" : "border-white/20 text-white/60"}`}
              >
                Theme: {resolvedTheme}
              </button>
              <button
                type="button"
                onClick={() => setCaptionsOn((v) => !v)}
                className={`border px-2 py-1 ${captionsOn ? "border-[#FF3030] text-[#FF3030]" : "border-white/20 text-white/50"}`}
              >
                Captions {captionsOn ? "ON" : "OFF"}
              </button>
              <button
                type="button"
                onClick={() => setAspectRatio((a) => (a === "9:16" ? "1:1" : a === "1:1" ? "16:9" : "9:16"))}
                className={`border px-2 py-1 ${aspectRatio !== "9:16" ? "border-[#FF3030] text-[#FF3030]" : "border-white/20 text-white/50"}`}
              >
                Ratio {aspectRatio}
              </button>
              <button
                type="button"
                onClick={() => setColorGrade((g) => (g === "natural" ? "warm-editorial" : g === "warm-editorial" ? "cool-tech" : g === "cool-tech" ? "obsidian-contrast" : "natural"))}
                className={`border px-2 py-1 ${colorGrade !== "natural" ? "border-[#FF3030] text-[#FF3030]" : "border-white/20 text-white/50"}`}
              >
                LUT: {colorGrade.split("-")[0]}
              </button>
              <button
                type="button"
                onClick={() => setTargetFps((f) => (f === 30 ? 60 : 30))}
                className={`border px-2 py-1 ${targetFps === 60 ? "border-[#FF3030] text-[#FF3030]" : "border-white/20 text-white/50"}`}
              >
                {targetFps} FPS
              </button>
              <button
                type="button"
                onClick={() => setSpeedMul((v) => (v === 1 ? 1.25 : 1))}
                className={`border px-2 py-1 ${speedMul > 1 ? "border-[#FF3030] text-[#FF3030]" : "border-white/20 text-white/50"}`}
              >
                {speedMul}x
              </button>
              <button
                type="button"
                onClick={() => setSafeOverlay((v) => !v)}
                className={`border px-2 py-1 ${safeOverlay ? "border-[#FF3030] text-[#FF3030]" : "border-white/20 text-white/50"}`}
              >
                Safe {safeOverlay ? "ON" : "OFF"}
              </button>
              <button
                type="button"
                onClick={() => setSeamlessLoop((v) => !v)}
                className={`border px-2 py-1 ${seamlessLoop ? "border-[#FF3030] text-[#FF3030]" : "border-white/20 text-white/50"}`}
              >
                Loop {seamlessLoop ? "ON" : "OFF"}
              </button>
              <button
                type="button"
                onClick={() => setAudioOn((v) => !v)}
                className={`border px-2 py-1 ${audioOn ? "border-[#FF3030] text-[#FF3030]" : "border-white/20 text-white/50"}`}
              >
                {audioOn ? (audioUrl ? "Voice + SFX" : "Audio ON") : "Muted"}
              </button>
              <button
                type="button"
                onClick={() => setBedOn((v) => !v)}
                className={`border px-2 py-1 ${bedOn ? "border-[#FF3030] text-[#FF3030]" : "border-white/20 text-white/50"}`}
              >
                Bed {bedOn ? "ON" : "OFF"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
