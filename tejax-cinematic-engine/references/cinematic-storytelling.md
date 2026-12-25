# Cinematic storytelling
**Research first** (AI model/product): name, company, release info, capabilities, modalities, verified benchmarks, use-cases, differences, limitations. Primary sources (vendor docs/blog/system card) first; third-party pages only as leads. Record each claim in `facts[]` with source + `verified`. If a number cannot be verified from a primary source, leave it out (this project's example omits the release date because only secondary sources were reachable).

**Structure (flexible, audio decides timing; 45 s):** 0-3 hook (visual shock, one big phrase) - 3-8 identity/reveal - 8-17 main capabilities - 17-27 demonstration - 27-36 deeper technical visuals - 36-42 climax - 42-45 TEJAX signature. `generate_storyboard.py` maps these to scene templates and snaps boundaries to strong beats.

**Writing on-screen text** - <= 3 lines, <= 14 chars/line at hero size, verbs and nouns, no filler. Hook = the promise. Each scene has one idea. "Illustrative" visuals (e.g. a terminal readout) must be labelled as illustrative, never presented as real model output.

**Voiceover (if requested)** - 2.5 words/second, sentences aligned to phrase boundaries, keywords land on reveals; write to `brief.voiceover[]`; music ducks, SFX reduce.

**Deliverable pack** - storyboard table (time, scene, purpose, text, camera, transition, reveal beat), transition map, facts list with verification, sound plan (`presets/sound-effects.json`), timing sheet (project.json).
