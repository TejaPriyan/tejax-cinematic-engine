import React, {useMemo} from 'react';
import {AbsoluteFill} from 'remotion';
import {useScene} from '../lib/scene-context';
import {Canvas2D} from '../lib/Canvas2D';
import {BRAND, rgba} from '../lib/brand';
import {clamp, easeInOutCubic, easeOutExpo, lerp, pf} from '../lib/easing';
import {rng} from '../lib/rand';
import {Cam, V3, dot, lerp3, lookAt, norm, poly, project, rotX, rotY, rotZ, sub, v3} from '../lib/proj3d';
import {MaskReveal, CharReveal, KineticExit, displayStyle, fitFont, monoStyle} from '../typography/Typography';
import {CornerBrackets, TechLabel} from '../motion/HUD';
import {Particles} from '../motion/Particles';
import {Flash, SceneBackdrop, SpotlightMask} from '../motion/Effects';
import {Kicker, SafeBox} from './common';
import {beatPhase} from '../audio/sync';

/* ======================= AI CHIP (processor reveal + camera dive) ======================= */
const LIGHT = norm(v3(-0.45, 0.85, 0.35));
type Face = {pts: V3[]; n: V3};
function boxFaces(cx: number, cy: number, cz: number, sx: number, sy: number, sz: number): Face[] {
  const x0 = cx - sx / 2, x1 = cx + sx / 2, y0 = cy - sy / 2, y1 = cy + sy / 2, z0 = cz - sz / 2, z1 = cz + sz / 2;
  return [
    {pts: [v3(x0, y1, z0), v3(x1, y1, z0), v3(x1, y1, z1), v3(x0, y1, z1)], n: v3(0, 1, 0)},
    {pts: [v3(x0, y0, z1), v3(x1, y0, z1), v3(x1, y1, z1), v3(x0, y1, z1)], n: v3(0, 0, 1)},
    {pts: [v3(x0, y0, z0), v3(x1, y0, z0), v3(x1, y1, z0), v3(x0, y1, z0)], n: v3(0, 0, -1)},
    {pts: [v3(x1, y0, z0), v3(x1, y0, z1), v3(x1, y1, z1), v3(x1, y1, z0)], n: v3(1, 0, 0)},
    {pts: [v3(x0, y0, z0), v3(x0, y0, z1), v3(x0, y1, z1), v3(x0, y1, z0)], n: v3(-1, 0, 0)},
  ];
}
function drawFaces(ctx: CanvasRenderingContext2D, faces: Face[], cam: Cam, base: [number, number, number], edge: string) {
  const items = faces
    .map((f) => {
      const c = f.pts.reduce((a, p) => v3(a.x + p.x / 4, a.y + p.y / 4, a.z + p.z / 4), v3(0, 0, 0));
      const to = sub(cam.pos, c);
      return {f, vis: dot(f.n, to) > 0, d: Math.hypot(to.x, to.y, to.z)};
    })
    .filter((i) => i.vis)
    .sort((a, b) => b.d - a.d);
  for (const it of items) {
    const l = 0.26 + 0.74 * Math.max(0, dot(it.f.n, LIGHT));
    if (poly(ctx, it.f.pts, cam)) {
      ctx.fillStyle = `rgb(${(base[0] * l) | 0},${(base[1] * l) | 0},${(base[2] * l) | 0})`;
      ctx.fill();
      ctx.strokeStyle = edge;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  }
}
const TRACES: V3[][] = (() => {
  const out: V3[][] = [];
  for (let side = 0; side < 4; side++)
    for (let k = 0; k < 8; k++) {
      const o = (k - 3.5) * 0.42, jog = ((k % 3) - 1) * 0.2;
      const base: [number, number][] = [[2.4, o], [3.1, o], [3.5, o + jog], [4.1, o + jog]];
      out.push(base.map(([u, v]) => rotY(v3(u, 0.012, v), (side * Math.PI) / 2)));
    }
  return out;
})();
const pathPoint = (pts: V3[], f: number): V3 => {
  const segs = pts.length - 1, x = clamp(f) * segs, i = Math.min(segs - 1, Math.floor(x));
  return lerp3(pts[i], pts[i + 1], x - i);
};
const chipCam = (p: number, w: number, h: number): Cam => {
  const e = easeInOutCubic(p);
  const a = lerp(-0.75, 0.85, e), r = lerp(14.5, 9.5, e), hg = lerp(8, 5.6, p);
  let pos = v3(Math.sin(a) * r, hg, Math.cos(a) * r);
  let target = v3(0, 0, 0);
  const d = easeInOutCubic(clamp((p - 0.74) / 0.26));
  pos = lerp3(pos, v3(0.15, 1.55, 1.3), d);
  target = lerp3(target, v3(0, 0.5, 0), d);
  return lookAt(pos, target, w * lerp(1.2, 1.35, d), w / 2, h * 0.42, d * 0.25);
};

export const ChipScene: React.FC = () => {
  const s = useScene();
  const {width: w, height: h, p, frame, fps, spec, safe, revealF, time, isLight, pal} = s;
  const fScale = fps / 30;
  const headF = Math.max(0, revealF - Math.round(0.22 * fps));
  const beat = s.beat(0.2);
  const cam = chipCam(p, w, h);
  const dive = easeInOutCubic(clamp((p - 0.74) / 0.26));
  const labels = (spec.lines ?? []).slice(0, 3);
  const anchors: {a: V3; dx: number; dy: number; align: 'left' | 'right'}[] = [
    {a: v3(0, 0.56, 0), dx: -30, dy: -330, align: 'right'},
    {a: v3(4.3, -0.25, 1.4), dx: -60, dy: 260, align: 'left'},
    {a: v3(-2.2, 0.56, -2.2), dx: -40, dy: -250, align: 'left'},
  ];
  const lines = (spec.headline ?? '').split('\n');
  const fs = Math.min(...lines.map((l) => fitFont(l, w - safe.left - safe.right, w * 0.12)), w * 0.12);
  return (
    <AbsoluteFill>
      <SceneBackdrop glow={0.1} y={42} light={isLight} energy={s.combinedEnergy} />
      <SpotlightMask x={50} y={42} light={isLight} strength={0.16} />
      <Canvas2D
        width={w}
        height={h}
        draw={(ctx) => {
          // plate
          const plate = boxFaces(0, -0.3, 0, 8.6, 0.6, 8.6);
          drawFaces(ctx, plate, cam, [46, 48, 55], 'rgba(201,205,210,0.5)');
          // plate circuit grid
          ctx.strokeStyle = 'rgba(201,205,210,0.10)';
          ctx.lineWidth = 1;
          for (let i = -4; i <= 4; i++) {
            if (poly(ctx, [v3(i, 0.004, -4.3), v3(i, 0.004, 4.3)], cam, false)) ctx.stroke();
            if (poly(ctx, [v3(-4.3, 0.004, i), v3(4.3, 0.004, i)], cam, false)) ctx.stroke();
          }
          // traces + data pulses flowing toward the core
          TRACES.forEach((t, i) => {
            if (poly(ctx, t, cam, false)) {
              ctx.strokeStyle = 'rgba(201,205,210,0.34)';
              ctx.lineWidth = 2.2;
              ctx.stroke();
            }
            const f = (time * 0.55 + i * 0.137 + beat * 0.0) % 1;
            const seg: V3[] = [];
            for (let k = 0; k <= 8; k++) seg.push(pathPoint(t, 1 - clamp(f - 0.2 + (k / 8) * 0.2)));
            if (poly(ctx, seg, cam, false)) {
              ctx.strokeStyle = `rgba(255,48,48,${0.55 + beat * 0.45})`;
              ctx.lineWidth = 3.6;
              ctx.shadowColor = BRAND.red;
              ctx.shadowBlur = 16;
              ctx.stroke();
              ctx.shadowBlur = 0;
            }
          });
          // pins
          ctx.strokeStyle = 'rgba(201,205,210,0.75)';
          ctx.lineWidth = 3;
          for (let side = 0; side < 4; side++)
            for (let k = 0; k < 26; k++) {
              const u = -4.1 + (k / 25) * 8.2;
              const a = rotY(v3(4.3, -0.28, u), (side * Math.PI) / 2), b = rotY(v3(4.78, -0.28, u), (side * Math.PI) / 2);
              if (poly(ctx, [a, b], cam, false)) ctx.stroke();
            }
          // heat spreader
          drawFaces(ctx, boxFaces(0, 0.28, 0, 4.6, 0.56, 4.6), cam, [132, 137, 146], 'rgba(255,255,255,0.7)');
          // core die
          const top = 0.575, cs = 2.5;
          const core = [v3(-cs / 2, top, -cs / 2), v3(cs / 2, top, -cs / 2), v3(cs / 2, top, cs / 2), v3(-cs / 2, top, cs / 2)];
          const cp = project(v3(0, top, 0), cam);
          if (cp) {
            const g = ctx.createRadialGradient(cp.x, cp.y, 0, cp.x, cp.y, cp.s * 3.4 * (1 + beat * 0.25 + dive));
            g.addColorStop(0, `rgba(255,48,48,${0.5 + beat * 0.3})`);
            g.addColorStop(1, 'rgba(255,48,48,0)');
            ctx.fillStyle = g;
            ctx.fillRect(0, 0, w, h);
          }
          if (poly(ctx, core, cam)) {
            ctx.fillStyle = '#1b0505';
            ctx.fill();
            ctx.strokeStyle = BRAND.red;
            ctx.lineWidth = 3;
            ctx.shadowColor = BRAND.red;
            ctx.shadowBlur = 24 + beat * 30;
            ctx.stroke();
            ctx.shadowBlur = 0;
          }
          const n = 6, cell = cs / n;
          for (let i = 0; i < n; i++)
            for (let j = 0; j < n; j++) {
              const x0 = -cs / 2 + i * cell + cell * 0.12, z0 = -cs / 2 + j * cell + cell * 0.12, c2 = cell * 0.76;
              const br = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(time * 3.2 + i * 1.7 + j * 2.3)) + beat * 0.4;
              if (poly(ctx, [v3(x0, top + 0.005, z0), v3(x0 + c2, top + 0.005, z0), v3(x0 + c2, top + 0.005, z0 + c2), v3(x0, top + 0.005, z0 + c2)], cam)) {
                ctx.fillStyle = (i + j) % 5 === 0 ? `rgba(255,255,255,${clamp(br) * 0.9})` : `rgba(255,48,48,${clamp(br)})`;
                ctx.fill();
              }
            }
          // dive: whiteout glow
          if (dive > 0) {
            ctx.fillStyle = `rgba(255,255,255,${Math.pow(dive, 3) * 0.55})`;
            ctx.fillRect(0, 0, w, h);
          }
        }}
      />
      <Particles mode="dust" count={30} seed={31} opacity={isLight ? 0.35 : 0.5} size={2.4} additive={!isLight} color={isLight ? BRAND.black : BRAND.red} ink={pal.ink} />
      {labels.map((txt, i) => {
        const q = project(anchors[i].a, cam);
        if (!q) return null;
        return <TechLabel key={i} x={q.x} y={q.y} dx={anchors[i].dx} dy={anchors[i].dy} text={txt} startFrame={headF + Math.round((4 + i * 8) * fScale)} size={26} align={anchors[i].align} opacity={1 - easeOutExpo(pf(frame, s.durF * 0.7, 8 * fScale))} />;
      })}
      <SafeBox>
        <KineticExit exitFactor={s.exitFactor} styleType={spec.exitStyle ?? 'scale-down'}>
          {spec.kicker ? <Kicker text={spec.kicker} startFrame={Math.max(0, revealF - Math.round(0.28 * fps))} /> : null}
          <div style={{position: 'absolute', left: 0, right: 0, bottom: 0, opacity: 1 - easeOutExpo(pf(frame, s.durF * 0.68, 10 * fScale))}}>
            {lines.map((l, i) => <MaskReveal key={i} text={l} size={fs} startFrame={headF + Math.round(i * 4 * fScale)} color={i === lines.length - 1 && lines.length > 1 ? BRAND.red : pal.ink} />)}
          </div>
        </KineticExit>
      </SafeBox>
      <CornerBrackets left={safe.left - 20} right={safe.right - 20} top={safe.top - 70} bottom={safe.bottom - 60} startFrame={2} color={pal.sub} />
      <Flash opacity={Math.pow(dive, 4) * 0.35} />
    </AbsoluteFill>
  );
};

/* ======================= NEURAL NETWORK (sphere -> layered network) ======================= */
const NN = 150, LAYERS = 5;
const buildNeural = () => {
  const GA = 2.399963;
  const sphere: V3[] = [], net: V3[] = [], layer: number[] = [];
  const per = NN / LAYERS;
  for (let i = 0; i < NN; i++) {
    const y = 1 - (2 * (i + 0.5)) / NN, rad = Math.sqrt(1 - y * y), th = i * GA;
    sphere.push(v3(Math.cos(th) * rad * 4.2, y * 4.2, Math.sin(th) * rad * 4.2));
    const l = i % LAYERS, j = Math.floor(i / LAYERS), rr = Math.sqrt((j + 0.5) / per) * 3.2, a = j * GA;
    net.push(v3((l - (LAYERS - 1) / 2) * 2.3, Math.cos(a) * rr, Math.sin(a) * rr));
    layer.push(l);
  }
  const sphereEdges: [number, number][] = [];
  const seen = new Set<string>();
  for (let i = 0; i < NN; i++) {
    const ds = sphere.map((q, j) => ({j, d: j === i ? 1e9 : Math.hypot(q.x - sphere[i].x, q.y - sphere[i].y, q.z - sphere[i].z)})).sort((a, b) => a.d - b.d).slice(0, 3);
    for (const {j} of ds) {
      const key = i < j ? `${i}-${j}` : `${j}-${i}`;
      if (!seen.has(key)) { seen.add(key); sphereEdges.push([i, j]); }
    }
  }
  const netEdges: [number, number][] = [];
  for (let i = 0; i < NN; i++) {
    const l = layer[i], j = Math.floor(i / LAYERS);
    if (l < LAYERS - 1) for (let e = 0; e < 3; e++) netEdges.push([i, ((j * 7 + e * 11) % per) * LAYERS + l + 1]);
  }
  return {sphere, net, layer, sphereEdges, netEdges};
};

export const NeuralScene: React.FC = () => {
  const s = useScene();
  const {width: w, height: h, fps, spec, safe, revealF, frame, local, time, isLight, pal} = s;
  const fScale = fps / 30;
  const headF = Math.max(0, revealF - Math.round(0.22 * fps));
  const D = useMemo(buildNeural, []);
  const m = easeInOutCubic(clamp((local - 0.9) / 2.3));
  const lastStrong = [...s.analysis.strong_beats].reverse().find((b) => b <= time) ?? -9;
  const wavePos = clamp((time - lastStrong) / 0.5) * (LAYERS + 1) - 0.5;
  const lines = (spec.headline ?? '').split('\n');
  const fs = Math.min(...lines.map((l) => fitFont(l, w - safe.left - safe.right, w * 0.11)), w * 0.11);
  const spin = time * 0.32;
  return (
    <AbsoluteFill>
      <SceneBackdrop glow={0.08} y={40} light={isLight} />
      <Canvas2D
        width={w}
        height={h}
        draw={(ctx) => {
          const cam = lookAt(v3(Math.sin(spin * 0.4) * 1.2, 2.0, -lerp(16.5, 15, m)), v3(0, 0, 0), w * 1.2, w / 2, h * 0.4, 0);
          const bg = ctx.createRadialGradient(w / 2, h * 0.4, 0, w / 2, h * 0.4, w * 0.75);
          bg.addColorStop(0, isLight ? 'rgba(255,48,48,0.10)' : 'rgba(255,48,48,0.24)');
          bg.addColorStop(1, 'rgba(255,48,48,0)');
          ctx.fillStyle = bg;
          ctx.fillRect(0, 0, w, h);
          const pos = D.sphere.map((sp, i) => {
            const q = lerp3(sp, D.net[i], m);
            return rotY(q, spin * lerp(1, 0.25, m) + 0.6);
          });
          const pr = pos.map((q) => project(q, cam));
          const lc = (i: number) => lerp(((D.sphere[i].y / 4.2 + 1) / 2) * LAYERS, D.layer[i] + 0.5, m);
          ctx.globalCompositeOperation = isLight ? 'source-over' : 'lighter';
          const drawEdges = (edges: [number, number][], alpha: number) => {
            if (alpha < 0.01) return;
            for (const [a, b] of edges) {
              const A = pr[a], B = pr[b];
              if (!A || !B) continue;
              const lit = Math.abs((lc(a) + lc(b)) / 2 - wavePos) < 0.7;
              const depth = clamp(1.25 - (A.z + B.z) / 36);
              ctx.strokeStyle = lit ? `rgba(255,48,48,${0.9 * alpha})` : isLight ? `rgba(5,5,5,${0.25 * alpha * depth})` : `rgba(201,205,210,${0.34 * alpha * depth})`;
              ctx.lineWidth = lit ? 2.6 : 1.1;
              ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.stroke();
            }
          };
          drawEdges(D.sphereEdges, 1 - m);
          drawEdges(D.netEdges, m);
          pr.forEach((q, i) => {
            if (!q) return;
            const lit = Math.abs(lc(i) - wavePos) < 0.7;
            const depth = clamp(1.3 - q.z / 30);
            ctx.fillStyle = lit ? BRAND.red : isLight ? `rgba(5,5,5,${0.4 + 0.55 * depth})` : `rgba(255,255,255,${0.35 + 0.6 * depth})`;
            ctx.beginPath(); ctx.arc(q.x, q.y, Math.max(1.5, q.s * (lit ? 0.12 : 0.075)), 0, Math.PI * 2); ctx.fill();
            if (lit) { ctx.fillStyle = 'rgba(255,48,48,0.25)'; ctx.beginPath(); ctx.arc(q.x, q.y, q.s * 0.28, 0, Math.PI * 2); ctx.fill(); }
          });
        }}
      />
      <SafeBox>
        <KineticExit exitFactor={s.exitFactor} styleType={spec.exitStyle ?? 'slide-up'}>
          {spec.kicker ? <Kicker text={spec.kicker} startFrame={Math.max(0, revealF - Math.round(0.28 * fps))} /> : null}
          <div style={{position: 'absolute', right: 0, top: 60, textAlign: 'right', ...monoStyle, fontSize: 24, lineHeight: 1.8, opacity: easeOutExpo(pf(frame, revealF + Math.round(8 * fScale), 14 * fScale)), color: pal.muted}}>
            <div>NODES <span style={{color: pal.ink}}>{NN}</span></div>
            <div>LAYERS <span style={{color: pal.ink}}>{LAYERS}</span></div>
            <div>EDGES <span style={{color: pal.ink}}>{Math.round(lerp(D.sphereEdges.length, D.netEdges.length, m))}</span></div>
            <div style={{color: BRAND.red}}>{m < 0.5 ? 'FORM: SPHERE' : 'FORM: NETWORK'}</div>
          </div>
          <div style={{position: 'absolute', left: 0, right: 0, bottom: 0}}>
            {lines.map((l, i) => <MaskReveal key={i} text={l} size={fs} startFrame={headF + Math.round(i * 4 * fScale)} color={i === lines.length - 1 && lines.length > 1 ? BRAND.red : pal.ink} />)}
          </div>
        </KineticExit>
      </SafeBox>
      <CornerBrackets left={safe.left - 20} right={safe.right - 20} top={safe.top - 70} bottom={safe.bottom - 60} startFrame={2} color={pal.sub} />
    </AbsoluteFill>
  );
};

/* ======================= TYPOGRAPHY TUNNEL ======================= */
export const TunnelScene: React.FC = () => {
  const s = useScene();
  const {width: w, height: h, fps, spec, safe, revealF, time, frame, isLight, pal} = s;
  const fScale = fps / 30;
  const words = (spec.lines?.length ? spec.lines : ['CODE', 'REASON', 'BUILD']).map((x) => x.toUpperCase());
  const camZ = (s.phase() - beatPhase(spec.start, s.analysis.beats)) * 1.6;
  const NR = 26, SP = 3, TOT = NR * SP;
  const beat = s.beat(0.18);
  return (
    <AbsoluteFill>
      <SceneBackdrop glow={0.1} y={44} light={isLight} />
      <Canvas2D
        width={w}
        height={h}
        draw={(ctx) => {
          const cam = lookAt(v3(Math.sin(time * 0.7) * 0.35, Math.cos(time * 0.5) * 0.2, 0), v3(0, 0, 10), w * 1.05, w / 2, h * 0.44, Math.sin(time * 0.45) * 0.1 + beat * 0.015);
          const rings: {k: number; z: number}[] = [];
          for (let k = 0; k < NR; k++) rings.push({k, z: (((k * SP - camZ) % TOT) + TOT) % TOT});
          rings.sort((a, b) => b.z - a.z);
          ctx.globalCompositeOperation = isLight ? 'source-over' : 'lighter';
          for (const r of rings) {
            if (r.z < 0.7) continue;
            const half = 2.6, ang = r.k * 0.14 + camZ * 0.02;
            const red = r.k % 6 === 0;
            const pts = [v3(-half, -half, r.z), v3(half, -half, r.z), v3(half, half, r.z), v3(-half, half, r.z)].map((p) => {
              const c = rotZ(v3(p.x, p.y, 0), ang);
              return v3(c.x, c.y, r.z);
            });
            if (poly(ctx, pts, cam)) {
              const a = Math.pow(clamp(1 - r.z / TOT), 1.3) * clamp((r.z - 0.7) / 2);
              ctx.strokeStyle = red ? `rgba(255,48,48,${0.95 * a + beat * 0.2})` : isLight ? `rgba(5,5,5,${0.32 * a})` : `rgba(201,205,210,${0.65 * a})`;
              ctx.lineWidth = red ? 5 : 2.5;
              ctx.shadowColor = red ? BRAND.red : 'transparent';
              ctx.shadowBlur = red ? 22 : 0;
              ctx.stroke();
              ctx.shadowBlur = 0;
            }
          }
          // words as planes passing through the tunnel
          words.forEach((wd, i) => {
            const z = 5 + i * 5 - camZ;
            if (z < 0.6 || z > 40) return;
            const q = project(v3(0, 0, z), cam);
            if (!q) return;
            const hw = Math.min(0.95, 3.7 / (wd.length * 0.68));
            const px = hw * q.s;
            if (px > w * 2.4) return;
            const a = clamp((40 - z) / 14) * clamp((z - 0.6) / 1.5);
            ctx.globalCompositeOperation = 'source-over';
            ctx.font = `900 ${px}px ${BRAND.font.display}`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.save();
            ctx.translate(q.x, q.y);
            ctx.rotate(Math.sin(time * 0.45) * 0.1);
            ctx.globalAlpha = a;
            ctx.shadowColor = BRAND.red;
            ctx.shadowBlur = isLight ? 14 : 40;
            ctx.fillStyle = i % 2 ? pal.ink : BRAND.red;
            ctx.fillText(wd, 0, 0);
            ctx.shadowBlur = 0;
            ctx.restore();
            ctx.globalAlpha = 1;
          });
        }}
      />
      <SafeBox>
        {spec.kicker ? <Kicker text={spec.kicker} startFrame={Math.max(0, revealF - Math.round(0.28 * fps))} /> : null}
        {spec.headline ? (
          <div style={{position: 'absolute', left: 0, right: 0, bottom: 0, opacity: easeOutExpo(pf(frame, Math.max(0, revealF - Math.round(0.18 * fps)), 14 * fScale))}}>
            <div style={{...monoStyle, fontSize: 30, color: pal.ink}}>{spec.headline.replace('\n', ' ')}</div>
          </div>
        ) : null}
      </SafeBox>
      <CornerBrackets left={safe.left - 20} right={safe.right - 20} top={safe.top - 70} bottom={safe.bottom - 60} startFrame={2} color={pal.sub} />
    </AbsoluteFill>
  );
};

/* ======================= ENERGY CORE (climax) ======================= */
export const CoreScene: React.FC = () => {
  const s = useScene();
  const {width: w, height: h, spec, safe, revealF, time, fps, p, isLight, pal} = s;
  const beat = s.beat(0.22), strong = s.strong(0.4);
  const bursts = s.analysis.strong_beats.filter((b) => b >= spec.start && b <= spec.start + s.durF / fps).slice(0, 4);
  const lines = (spec.headline ?? '').split('\n');
  const fs = Math.min(...lines.map((l) => fitFont(l, w - safe.left - safe.right, w * 0.2)), w * 0.2);
  const cy = h * 0.4;
  return (
    <AbsoluteFill>
      <SceneBackdrop glow={0.12 + strong * 0.12} y={40} light={isLight} />
      <Canvas2D
        width={w}
        height={h}
        draw={(ctx) => {
          const cam = lookAt(v3(Math.sin(time * 0.35) * 3, 2.2, -lerp(12.5, 9.5, p)), v3(0, 0, 0), w * 1.1, w / 2, cy, Math.sin(time * 0.3) * 0.08);
          ctx.globalCompositeOperation = isLight ? 'source-over' : 'lighter';
          const C = project(v3(0, 0, 0), cam);
          if (C) {
            const rad = C.s * 1.6 * (1 + beat * 0.18 + strong * 0.1);
            const g = ctx.createRadialGradient(C.x, C.y, 0, C.x, C.y, rad * 2.4);
            g.addColorStop(0, isLight ? 'rgba(255,48,48,0.95)' : 'rgba(255,255,255,0.95)');
            g.addColorStop(0.18, 'rgba(255,90,80,0.65)');
            g.addColorStop(0.5, 'rgba(255,48,48,0.22)');
            g.addColorStop(1, 'rgba(255,48,48,0)');
            ctx.fillStyle = g;
            ctx.fillRect(0, 0, w, h);
          }
          const circle = (R: number, rx: number, ry: number, rz: number) => {
            const pts: V3[] = [];
            for (let i = 0; i <= 96; i++) { const a = (i / 96) * Math.PI * 2; pts.push(rotZ(rotY(rotX(v3(Math.cos(a) * R, Math.sin(a) * R, 0), rx), ry), rz)); }
            return pts;
          };
          const rings: [number, number, number, number, string][] = [
            [3.6, time * 0.6, time * 0.3, 0, BRAND.red], [3.0, 1.0, time * 0.5, time * 0.2, pal.ink], [4.4, time * 0.25, 1.2 + time * 0.15, 0.4, pal.sub],
          ];
          rings.forEach(([R, a, b, c, col], i) => {
            if (poly(ctx, circle(R * (1 + beat * 0.03), a, b, c), cam, false)) {
              ctx.strokeStyle = rgba(col, 0.85); ctx.lineWidth = i === 0 ? 4.5 : 2.5;
              ctx.shadowColor = col === BRAND.red ? BRAND.red : 'transparent'; ctx.shadowBlur = 18; ctx.stroke(); ctx.shadowBlur = 0;
            }
          });
          // latitude / longitude wire sphere
          const SR = 2.1;
          for (let i = 1; i < 6; i++) {
            const y = -SR + (2 * SR * i) / 6, rr = Math.sqrt(SR * SR - y * y), pts: V3[] = [];
            for (let k = 0; k <= 48; k++) { const a = (k / 48) * Math.PI * 2 + time * 0.8; pts.push(v3(Math.cos(a) * rr, y, Math.sin(a) * rr)); }
            if (poly(ctx, pts, cam, false)) { ctx.strokeStyle = isLight ? 'rgba(5,5,5,0.28)' : 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1.5; ctx.stroke(); }
          }
          for (let i = 0; i < 8; i++) {
            const pts: V3[] = [];
            for (let k = 0; k <= 48; k++) { const a = (k / 48) * Math.PI * 2; pts.push(rotY(v3(Math.cos(a) * SR, Math.sin(a) * SR, 0), (i / 8) * Math.PI + time * 0.8)); }
            if (poly(ctx, pts, cam, false)) { ctx.strokeStyle = isLight ? 'rgba(5,5,5,0.22)' : 'rgba(255,255,255,0.28)'; ctx.stroke(); }
          }
          // beat shock rings (screen space)
          s.analysis.strong_beats.filter((b) => b <= time && time - b < 1.1).forEach((b) => {
            const k = (time - b) / 1.1;
            ctx.strokeStyle = isLight ? `rgba(255,48,48,${(1 - k) * 0.8})` : `rgba(255,255,255,${(1 - k) * 0.8})`;
            ctx.lineWidth = 4 * (1 - k) + 1;
            ctx.beginPath(); ctx.arc(w / 2, cy, easeOutExpo(k) * w * 0.85, 0, Math.PI * 2); ctx.stroke();
          });
        }}
      />
      {bursts.map((b, i) => <Particles key={i} mode="explosion" count={110} seed={40 + i} origin={{x: w / 2, y: cy}} startFrame={Math.round((b - spec.start) * fps)} size={3} additive={!isLight} />)}
      <Particles mode="flow" count={60} seed={77} opacity={0.5} size={2} additive={!isLight} color={isLight ? BRAND.black : BRAND.red} />
      <SafeBox>
        <KineticExit exitFactor={s.exitFactor} styleType={spec.exitStyle ?? 'blur-away'}>
          {spec.kicker ? <Kicker text={spec.kicker} startFrame={Math.max(0, revealF - Math.round(0.28 * fps))} /> : null}
          <div style={{position: 'absolute', left: 0, right: 0, bottom: 0, textAlign: 'center'}}>
            {lines.map((l, i) => (
              <div key={i} style={{display: 'flex', justifyContent: 'center'}}>
                <CharReveal text={l} startFrame={Math.max(0, revealF - Math.round(0.22 * fps)) + Math.round((i * 6 * fps) / 30)} size={fs} stagger={1.8} mode={i % 2 ? 'blur' : 'flip'} color={i === lines.length - 1 && lines.length > 1 ? BRAND.red : pal.ink} />
              </div>
            ))}
          </div>
        </KineticExit>
      </SafeBox>
      <CornerBrackets left={safe.left - 20} right={safe.right - 20} top={safe.top - 70} bottom={safe.bottom - 60} startFrame={2} color={pal.sub} />
    </AbsoluteFill>
  );
};
export {displayStyle};
