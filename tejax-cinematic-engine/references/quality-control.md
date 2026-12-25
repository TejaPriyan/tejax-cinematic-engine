# Quality control
`validate_project.py` (pre-render): timeline math, renderable transitions, text fit estimate, facts/stat sources, audio length.
`inspect_video.py` (post-render): resolution, fps, duration (+-0.1 s), exact frame count, codecs, Rec.709, audio rate/clipping/level, A/V duration, black frames, frozen segments, unplanned hard cuts (frame-difference spikes outside transition windows), first-second motion, last frame, extracted frames + contact sheets.
`quality_check.py`: scores visual quality, transition continuity, audio sync (reveals/landings vs detected beats), typography, storytelling, motion consistency, brand, technical rendering, overall polish. Gate: 90. It is an internal checklist; missing evidence lowers the score; it cannot replace looking at the video.
**Mandatory human-style review** of `qa/frames`: hook frame legible? text inside safe area? each transition has no empty/black mid-frame? last frame is the lock-up? Defects found in the acceptance run are documented in README "Test report".
**Repair loop** - identify scene -> edit scene/props -> `--frames` spot render -> full render -> re-inspect -> re-score.
