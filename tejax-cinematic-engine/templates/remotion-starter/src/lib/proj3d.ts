// Tiny software 3D engine: perspective projection onto a 2D canvas.
// Why: renders anywhere (no WebGL / GPU needed), fully deterministic per frame.
// For GPU-grade 3D see templates/3d-scenes/r3f-optional.
export type V3 = { x: number; y: number; z: number };
export const v3 = (x: number, y: number, z: number): V3 => ({ x, y, z });
export const add = (a: V3, b: V3): V3 => v3(a.x + b.x, a.y + b.y, a.z + b.z);
export const sub = (a: V3, b: V3): V3 => v3(a.x - b.x, a.y - b.y, a.z - b.z);
export const mul = (a: V3, k: number): V3 => v3(a.x * k, a.y * k, a.z * k);
export const dot = (a: V3, b: V3) => a.x * b.x + a.y * b.y + a.z * b.z;
export const len = (a: V3) => Math.hypot(a.x, a.y, a.z);
export const norm = (a: V3): V3 => {
  const l = len(a) || 1;
  return v3(a.x / l, a.y / l, a.z / l);
};
export const lerp3 = (a: V3, b: V3, t: number): V3 =>
  v3(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t);

export const rotX = (p: V3, a: number): V3 => {
  const c = Math.cos(a), s = Math.sin(a);
  return v3(p.x, p.y * c - p.z * s, p.y * s + p.z * c);
};
export const rotY = (p: V3, a: number): V3 => {
  const c = Math.cos(a), s = Math.sin(a);
  return v3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c);
};
export const rotZ = (p: V3, a: number): V3 => {
  const c = Math.cos(a), s = Math.sin(a);
  return v3(p.x * c - p.y * s, p.x * s + p.y * c, p.z);
};

export type Cam = { pos: V3; yaw: number; pitch: number; roll: number; f: number; cx: number; cy: number };
export type P2 = { x: number; y: number; s: number; z: number };

export function lookAt(pos: V3, target: V3, f: number, cx: number, cy: number, roll = 0): Cam {
  const d = sub(target, pos);
  return { pos, yaw: Math.atan2(d.x, d.z), pitch: Math.atan2(d.y, Math.hypot(d.x, d.z)), roll, f, cx, cy };
}

export function toCam(p: V3, c: Cam): V3 {
  const rx = p.x - c.pos.x, ry = p.y - c.pos.y, rz = p.z - c.pos.z;
  const cyw = Math.cos(c.yaw), syw = Math.sin(c.yaw);
  const x1 = rx * cyw - rz * syw;
  const z1 = rx * syw + rz * cyw;
  const cp = Math.cos(c.pitch), sp = Math.sin(c.pitch);
  const y2 = ry * cp - z1 * sp;
  const z2 = ry * sp + z1 * cp;
  const cr = Math.cos(c.roll), sr = Math.sin(c.roll);
  return v3(x1 * cr - y2 * sr, x1 * sr + y2 * cr, z2);
}

export function project(p: V3, c: Cam, near = 0.05): P2 | null {
  const q = toCam(p, c);
  if (q.z < near) return null;
  const s = c.f / q.z;
  return { x: c.cx + q.x * s, y: c.cy - q.y * s, s, z: q.z };
}

/** Project a polygon with near-plane clipping (Sutherland-Hodgman) so geometry never pops when the camera is close. */
export function projPoly(pts: V3[], c: Cam, near = 0.12): P2[] | null {
  const q = pts.map((p) => toCam(p, c));
  const out: V3[] = [];
  for (let i = 0; i < q.length; i++) {
    const a = q[i], b = q[(i + 1) % q.length];
    const ain = a.z >= near, bin = b.z >= near;
    if (ain) out.push(a);
    if (ain !== bin) {
      const t = (near - a.z) / (b.z - a.z);
      out.push(v3(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, near));
    }
  }
  if (out.length < 3) return null;
  return out.map((v) => {
    const s = c.f / v.z;
    return {x: c.cx + v.x * s, y: c.cy - v.y * s, s, z: v.z};
  });
}

/** Begin a path for a projected (clipped) polygon. Returns false if nothing is visible. */
export function poly(ctx: CanvasRenderingContext2D, pts: V3[], cam: Cam, close = true): boolean {
  const pr = close ? projPoly(pts, cam) : (() => {
    const r: P2[] = [];
    for (const p of pts) { const q = project(p, cam); if (!q) return null; r.push(q); }
    return r;
  })();
  if (!pr) return false;
  ctx.beginPath();
  pr.forEach((q, i) => (i === 0 ? ctx.moveTo(q.x, q.y) : ctx.lineTo(q.x, q.y)));
  if (close) ctx.closePath();
  return true;
}
