import fs from "node:fs";
import path from "node:path";
import { LiveReelStudio, type RenderableTransitionInfo, type SpeechSegment, type StudioProject, type StudioReelPreset } from "@/components/LiveReelStudio";
import { TransitionTriggerButton } from "@/components/TransitionTriggerButton";

export const dynamic = "force-dynamic";

type Tr = { category: string; name: string; status: string };
type Quality = { overall: number; categories: Record<string, number>; defects: string[] };
type Analysis = {
  estimated_bpm?: number;
  beats: number[];
  strong_beats: number[];
  energy_curve: { hop_seconds: number; values: number[] };
  voice_energy?: { hop_seconds: number; values: number[] };
  speech_segments?: SpeechSegment[];
};
type Brief = { voiceover?: string[] };

const ROOT = path.join(process.cwd(), "tejax-cinematic-engine");

function readJson<T>(rel: string): T | null {
  try {
    return JSON.parse(fs.readFileSync(path.join(ROOT, rel), "utf-8")) as T;
  } catch {
    return null;
  }
}

const STATUS: Record<string, string> = {
  implemented: "bg-[#FF3030] text-black",
  approximated: "bg-white/80 text-black",
  "scene-level": "bg-white/20 text-white",
  alias: "bg-white/10 text-white/70",
  planned: "border border-white/30 text-white/50",
};

const PIPELINE = [
  ["01", "Validate", "Inspect audio, duration, tools, multi-aspect profile"],
  ["02", "Analyze", "Beats, energy, voice RMS + WordBoundary speech sync"],
  ["03", "Plan", "Word-locked 11-beat editorial storyboard in silence gaps"],
  ["04", "Produce", "Remotion scenes: ScaleSlam, SplitFlap, Bento glass, real footage, 3D"],
  ["05", "Render", "H.264 + AAC 48 kHz (9:16 / 1:1 / 16:9 / 4K @ 30 or 60 fps)"],
  ["06", "QA", "Frame count, black/frozen frames, hard cuts, audio clipping, SRT/GIF"],
  ["07", "Deliver", "MP4 + editable project + captions + reports"],
];

const WRAPPING_HIGHLIGHTS = [
  ["dof-rack", "Optical bokeh rack-focus handoff with red AF bracket reticle"],
  ["seamless-morph", "Rounded Bento container pinch across the cut into incoming layout"],
  ["card-flip-3d", "180° Y-axis perspective card flip with glowing crimson bevel edge"],
  ["ink-bleed", "7-lobe organic expanding ink bleed front revealing incoming frame"],
  ["shatter-reassemble", "4x6 polygonal tile shatter & snappy incoming lock-in"],
  ["cloth-unfold", "Interleaved perspective fabric unfold with red hem stitch"],
  ["mobius-wrap", "3D Möbius twist inversion bridged by swept quadratic crimson arc"],
  ["infinite-scroll-wrap", "Continuous vertical film-strip modulo scroll synced with blur"],
  ["parallax-tunnel-wrap", "Concentric depth tunnel frames rushing smoothly past the lens"],
  ["circular-pan-wrap", "Curved orbital 360° whip-pan connecting trailing and leading edges"],
  ["zoom-blur-swap", "Silky Apple Keynote whip-zoom punch with radial blur settle"],
  ["bento-morph", "6 rounded Bento tiles expanding sequentially across the cut"],
  ["torus-wrap", "Diagonal film-drum modulo wrap + red laser seam stitch"],
  ["ribbon-wrap", "Counter-angled kinetic typography ribbons masking the seam"],
  ["liquid-glass-wipe", "Frosted glass lens bar refracting diagonally across frames"],
  ["cylinder-wrap", "3D barrel roll with receding curvature & specular rim"],
  ["mask-pillar-wrap", "6 alternating vertical pillars with crisp hairline rules"],
  ["page-turn", "Tactile print-editorial perspective page flip (-105deg)"],
  ["curtain-wrap", "Center-out split editorial curtains with dual red hairlines"],
  ["loop-seam", "Implosion-to-shockwave bridge for unbroken infinite replay"],
];

const NON_LAYER_TYPOGRAPHY = new Set([
  "kinetic-text-wipe",
  "char-reveal",
  "split-typography",
  "mask-reveal",
  "extruded-3d-text",
  "typography-fragmentation",
  "text-glitch",
  "typography-collapse",
]);

export default function HomePage() {
  const tr = readJson<{ transitions: Record<string, Tr> }>("presets/transitions.json")?.transitions ?? {};
  const q = readJson<Quality>("examples/ai-model-launch/output/quality_report.json");
  const fableProject = readJson<StudioProject>("examples/fable-5-2/project.json");
  const fableAnalysis = readJson<Analysis>("examples/fable-5-2/analysis.json");
  const fableBrief = readJson<Brief>("examples/fable-5-2/brief.json");
  const opusProject = readJson<StudioProject>("examples/ai-model-launch/project.json");
  const opusAnalysis = readJson<Analysis>("examples/ai-model-launch/analysis.json");
  const opusBrief = readJson<Brief>("examples/ai-model-launch/brief.json");
  const hasMp4 = fs.existsSync(path.join(process.cwd(), "public", "tejax-opus-reel.mp4"));
  const hasFableMp4 = fs.existsSync(path.join(process.cwd(), "public", "tejax-fable-reel.mp4"));
  const hasFableVoice = fs.existsSync(path.join(process.cwd(), "public", "media", "fable-5-2", "voiceover.mp3"));
  const hasOpusVoice = fs.existsSync(path.join(process.cwd(), "public", "media", "opus-5-5", "voiceover.mp3"));
  const hasFableSrt = fs.existsSync(path.join(process.cwd(), "public", "media", "fable-5-2", "voiceover.srt"));
  const hasOpusSrt = fs.existsSync(path.join(process.cwd(), "public", "media", "opus-5-5", "voiceover.srt"));

  const presets: StudioReelPreset[] = [];
  if (fableProject && fableAnalysis) {
    presets.push({
      id: "fable-5-2",
      label: "Fable 5.2 · White",
      project: fableProject,
      beats: fableAnalysis.beats,
      strongBeats: fableAnalysis.strong_beats,
      energyValues: fableAnalysis.energy_curve.values,
      energyHop: fableAnalysis.energy_curve.hop_seconds,
      voiceEnergyValues: fableAnalysis.voice_energy?.values,
      voiceEnergyHop: fableAnalysis.voice_energy?.hop_seconds,
      speechSegments: fableAnalysis.speech_segments,
      bpm: fableAnalysis.estimated_bpm ?? 120,
      audioUrl: hasFableVoice ? "/media/fable-5-2/voiceover.mp3" : undefined,
      srtUrl: hasFableSrt ? "/media/fable-5-2/voiceover.srt" : undefined,
    });
  }
  if (opusProject && opusAnalysis) {
    presets.push({
      id: "opus-5-5",
      label: "Opus 5.5 · Obsidian",
      project: opusProject,
      beats: opusAnalysis.beats,
      strongBeats: opusAnalysis.strong_beats,
      energyValues: opusAnalysis.energy_curve.values,
      energyHop: opusAnalysis.energy_curve.hop_seconds,
      voiceEnergyValues: opusAnalysis.voice_energy?.values,
      voiceEnergyHop: opusAnalysis.voice_energy?.hop_seconds,
      speechSegments: opusAnalysis.speech_segments,
      bpm: opusAnalysis.estimated_bpm ?? 120,
      audioUrl: hasOpusVoice ? "/media/opus-5-5/voiceover.mp3" : undefined,
      srtUrl: hasOpusSrt ? "/media/opus-5-5/voiceover.srt" : undefined,
    });
  }

  const counts: Record<string, number> = {};
  Object.values(tr).forEach((t) => (counts[t.status] = (counts[t.status] ?? 0) + 1));
  const groups = ["camera", "object", "typography", "screen", "signature"];

  const renderableTransitions: RenderableTransitionInfo[] = Object.entries(tr)
    .filter(([id, t]) => t.status !== "planned" && t.status !== "scene-level" && !NON_LAYER_TYPOGRAPHY.has(id))
    .map(([id, t]) => ({ id, name: t.name, category: t.category, status: t.status }));
  const previewableIds = new Set(renderableTransitions.map((t) => t.id));

  return (
    <main className="mx-auto max-w-6xl px-6 py-14">
      <header className="flex items-center gap-3 text-xs tracking-[0.34em]">
        <span className="inline-block h-3 w-3 bg-[#FF3030] shadow-[0_0_14px_#FF3030]" />
        <span className="font-black">TEJAX</span>
        <span className="text-white/40">PRECISION MOTION ENGINE</span>
      </header>

      <section className="mt-14 grid items-center gap-12 md:grid-cols-[1fr_390px]">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.3em] text-[#FF3030]">
            Word-Synced Keynote Studio · {renderableTransitions.length} Live Transitions
          </p>
          <h1 className="mt-4 text-[clamp(2.6rem,7vw,5.5rem)] font-black uppercase leading-[0.92] tracking-tight">
            Tejax<br />Cinematic<br /><span className="text-[#FF3030]">Engine</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg text-white/70">
            Sample-accurate WordBoundary audio sync drives every card, stat counter, HighlightSweep, SplitFlap, and live caption.
            Pair real verified footage with {renderableTransitions.length} seamless wrapping &amp; optical transitions, glassmorphism layers, and multi-aspect exports.
          </p>
          <div className="mt-8 flex flex-wrap gap-3 font-mono text-xs uppercase tracking-widest">
            <a className="bg-[#FF3030] px-5 py-3 font-bold text-black" href="/tejax-cinematic-engine.zip" download>Download skill (.zip)</a>
            {hasFableSrt ? (
              <a className="border border-white/30 px-4 py-3 hover:border-[#FF3030]" href="/media/fable-5-2/voiceover.srt" download>Fable Captions (.srt)</a>
            ) : null}
            {hasOpusSrt ? (
              <a className="border border-white/30 px-4 py-3 hover:border-[#FF3030]" href="/media/opus-5-5/voiceover.srt" download>Opus Captions (.srt)</a>
            ) : null}
            {hasFableMp4 ? (
              <a className="border border-white/30 px-5 py-3 hover:border-[#FF3030]" href="/tejax-fable-reel.mp4" download>Download Fable 4K 60fps (.mp4)</a>
            ) : null}
            {hasMp4 ? (
              <a className="border border-white/30 px-5 py-3 hover:border-[#FF3030]" href="/tejax-opus-reel.mp4" download>Download Opus 4K 60fps (.mp4)</a>
            ) : null}
          </div>
        </div>
        <div>
          {presets.length ? (
            <LiveReelStudio
              presets={presets}
              renderableTransitions={renderableTransitions}
              hasMp4={hasMp4}
              hasFableMp4={hasFableMp4}
            />
          ) : null}
        </div>
      </section>

      {(fableBrief?.voiceover?.length || opusBrief?.voiceover?.length) ? (
        <section className="mt-20 space-y-10">
          <div>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-mono text-xs uppercase tracking-[0.3em] text-white/50">Word-Locked Voiceover Scripts (11 cues · silence-gap aligned)</h2>
              <span className="font-mono text-[10px] uppercase tracking-widest text-[#FF3030]">Edge Neural TTS + WordBoundary timestamps · swap custom voice anytime</span>
            </div>
          </div>
          {fableBrief?.voiceover?.length ? (
            <div>
              <h3 className="mb-3 font-mono text-xs font-bold uppercase tracking-widest text-white">01 / Claude Fable 5.2 (White Editorial + Real Footage)</h3>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {fableBrief.voiceover.map((line, i) => (
                  <div key={i} className="border border-white/10 bg-[#0A0A0A] p-3.5">
                    <div className="font-mono text-[10px] uppercase tracking-widest text-[#FF3030]">Cue {String(i + 1).padStart(2, "0")}</div>
                    <p className="mt-1 text-sm leading-relaxed text-white/85">{line}</p>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
          {opusBrief?.voiceover?.length ? (
            <div>
              <h3 className="mb-3 font-mono text-xs font-bold uppercase tracking-widest text-white">02 / Claude Opus 5.5 (Obsidian Dark Keynote)</h3>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {opusBrief.voiceover.map((line, i) => (
                  <div key={i} className="border border-white/10 bg-[#0A0A0A] p-3.5">
                    <div className="font-mono text-[10px] uppercase tracking-widest text-[#FF3030]">Cue {String(i + 1).padStart(2, "0")}</div>
                    <p className="mt-1 text-sm leading-relaxed text-white/85">{line}</p>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      <section className="mt-20">
        <h2 className="font-mono text-xs uppercase tracking-[0.3em] text-white/50">Editorial, wrapping &amp; optical pack · click to preview live</h2>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {WRAPPING_HIGHLIGHTS.map(([id, desc]) => (
            <div key={id} className="flex flex-col justify-between border border-white/10 bg-[#0A0A0A] p-4">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold uppercase text-[#FF3030]">{id}</span>
                  <TransitionTriggerButton id={id} />
                </div>
                <p className="mt-2 text-sm text-white/70">{desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-20">
        <h2 className="font-mono text-xs uppercase tracking-[0.3em] text-white/50">Pipeline</h2>
        <div className="mt-5 grid gap-px bg-white/10 sm:grid-cols-2 lg:grid-cols-4">
          {PIPELINE.map(([n, t, d]) => (
            <div key={n} className="bg-[#0A0A0A] p-5">
              <div className="font-mono text-xs text-[#FF3030]">{n}</div>
              <div className="mt-2 text-lg font-black uppercase">{t}</div>
              <div className="mt-1 text-sm text-white/60">{d}</div>
            </div>
          ))}
        </div>
      </section>

      {q ? (
        <section className="mt-20">
          <h2 className="font-mono text-xs uppercase tracking-[0.3em] text-white/50">Real QA report (last render)</h2>
          <div className="mt-5 grid gap-6 md:grid-cols-[200px_1fr]">
            <div className="bg-[#0A0A0A] p-6">
              <div className="text-6xl font-black text-[#FF3030]">{q.overall}</div>
              <div className="mt-1 font-mono text-[10px] uppercase tracking-widest text-white/50">/100 · internal checklist, not a certification</div>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {Object.entries(q.categories).map(([k, v]) => (
                <div key={k} className="bg-[#0A0A0A] p-3">
                  <div className="flex justify-between font-mono text-[11px] uppercase tracking-wider text-white/70"><span>{k.replace(/_/g, " ")}</span><span>{v}</span></div>
                  <div className="mt-2 h-1 bg-white/10"><div className="h-1 bg-[#FF3030]" style={{ width: `${v}%` }} /></div>
                </div>
              ))}
              {q.defects.length ? (
                <ul className="sm:col-span-2 font-mono text-xs text-white/60">
                  {q.defects.map((d) => <li key={d}>⚠ {d}</li>)}
                </ul>
              ) : <p className="sm:col-span-2 font-mono text-xs text-white/60">No open defects reported by the checker.</p>}
            </div>
          </div>
        </section>
      ) : null}

      <section className="mt-20">
        <h2 className="font-mono text-xs uppercase tracking-[0.3em] text-white/50">
          Transition library · {Object.keys(tr).length} entries ·{" "}
          {Object.entries(counts).map(([k, v]) => `${v} ${k}`).join(" · ")}
        </h2>
        <div className="mt-5 grid gap-8 md:grid-cols-2">
          {groups.map((g) => (
            <div key={g}>
              <h3 className="mb-2 text-sm font-black uppercase tracking-widest text-[#FF3030]">{g}</h3>
              <ul className="space-y-1">
                {Object.entries(tr).filter(([, t]) => t.category === g).map(([id, t]) => (
                  <li key={id} className="flex items-center justify-between gap-3 border-b border-white/10 py-1.5 text-sm">
                    <span>{t.name}</span>
                    <span className="flex items-center gap-2">
                      {previewableIds.has(id) ? <TransitionTriggerButton id={id} label="Test" /> : null}
                      <span className={`px-2 py-0.5 font-mono text-[10px] uppercase ${STATUS[t.status] ?? ""}`}>{t.status}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <p className="mt-4 font-mono text-xs text-white/40">Planned items are documented but not implemented - status is stated honestly per transition.</p>
      </section>

      <footer className="mt-20 border-t border-white/10 pt-6 font-mono text-[11px] uppercase tracking-widest text-white/40">
        Install: copy <span className="text-white">tejax-cinematic-engine/</span> to <span className="text-white">~/.claude/skills/</span> · entry point SKILL.md · see README for other agents
      </footer>
    </main>
  );
}
