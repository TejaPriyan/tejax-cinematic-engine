export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const invLerp = (a: number, b: number, x: number) => clamp((x - a) / (b - a));
export const linear = (x: number) => x;
export const smoothstep = (x: number) => x * x * (3 - 2 * x);
export const easeOutCubic = (x: number) => 1 - Math.pow(1 - x, 3);
export const easeInCubic = (x: number) => x * x * x;
export const easeOutQuart = (x: number) => 1 - Math.pow(1 - x, 4);
export const easeOutQuint = (x: number) => 1 - Math.pow(1 - x, 5);
export const easeOutExpo = (x: number) => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * x));
export const easeInExpo = (x: number) => (x <= 0 ? 0 : Math.pow(2, 10 * x - 10));
export const easeInOutCubic = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
export const easeInOutQuart = (x: number) => (x < 0.5 ? 8 * x * x * x * x : 1 - Math.pow(-2 * x + 2, 4) / 2);
export const easeOutBack = (x: number) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};
export const easeInOutBack = (x: number) => {
  const c1 = 1.70158;
  const c2 = c1 * 1.525;
  return x < 0.5
    ? (Math.pow(2 * x, 2) * ((c2 + 1) * 2 * x - c2)) / 2
    : (Math.pow(2 * x - 2, 2) * ((c2 + 1) * (x * 2 - 2) + c2) + 2) / 2;
};
export const anticipate = (x: number) => {
  const u = clamp(x);
  return u < 0.25 ? -Math.sin((u / 0.25) * Math.PI) * 0.14 : smoothstep((u - 0.2) / 0.8);
};
/** progress 0..1 of `frame` through [start, start+dur] */
export const pf = (frame: number, start: number, dur: number) => clamp((frame - start) / Math.max(1, dur));

/** Critically/lightly damped Apple Keynote spring (0 -> 1, frame-deterministic). */
export function springVal(frame: number, startFrame = 0, fps = 30, damping = 22, stiffness = 190, mass = 1): number {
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

export const EASINGS: Record<string, (x: number) => number> = {
  linear, smoothstep, easeOutCubic, easeInCubic, easeOutQuart, easeOutQuint, easeOutExpo, easeInExpo,
  easeInOutCubic, easeInOutQuart, easeOutBack, easeInOutBack, anticipate,
};
