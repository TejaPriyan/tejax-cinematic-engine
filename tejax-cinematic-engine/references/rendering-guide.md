# Rendering guide
Default (presets/render-settings.json `instagram_reel`): 1080x1920, 30 fps, H.264 (yuv420p, CRF 20), AAC 320k @ 48 kHz, Rec.709, MP4. 60 fps profile available. Duration comes from `project.meta.durationSeconds` (set from the audio / user request).
Commands: studio `npx remotion studio src/index.ts`; still `npx remotion still src/index.ts TejaxReel f.png --props=props.json --frame=300`; full `python scripts/render_video.py ...`.
Environment: Node >= 18; Chrome Headless Shell is downloaded by Remotion on first run; Linux needs libnss3/libnspr4 etc. Memory: ~300 MB per concurrency worker (use `--concurrency 2-3` on 3-4 GB). The grain overlay makes files big at low CRF - use CRF 20+ for delivery; Instagram re-encodes anyway.
Remotion's bundled ffmpeg lacks many filters; the starter installs `ffmpeg-static` for QA. Remotion licence: free for individuals/small teams, company licence above thresholds.
Partial re-render of a defect: `--frames A-B` (partial output, QA skipped), then full render.
