# Audio analysis
Run: `python scripts/analyze_audio.py AUDIO --out analysis.json` (uses `detect_beats.py`, `analyze_energy.py`, `transcribe_audio.py`).

**Method** - librosa onset strength + beat tracking (hop 512), tempo candidates from per-frame tempo, beats snapped to backtracked onsets (5.8 ms grid) then a robust linear grid fit (adopted only if >=70% inliers and median residual < 20 ms; flagged `beat_grid_fitted`). Downbeat phase (assumes 4/4) from onset + 20-150 Hz energy. Strong beats = downbeats + top-10% accents, >= 0.9 s apart. RMS energy at 0.1 s bins normalised to the 98th percentile. Bass impacts: 20-150 Hz positive flux peaks; high accents: > 6 kHz. Sections: MFCC+RMS agglomerative clustering snapped to beats, labels are heuristic. Risers: rising centroid + energy for >= 1.5 s. Silence: < -50 dBFS for >= 0.35 s.

**Uncertainty** - `bpm_confidence` (share of frames agreeing with the global tempo), `bpm_candidates` (half/double time!), `warnings`. If confidence < 0.6 or beats look off against the waveform, re-run with `--bpm N [--offset S]`. Variable-tempo tracks: grid fitting is rejected automatically and raw tracker beats are kept.

**Output keys** - `duration, estimated_bpm, bpm_confidence, bpm_candidates, beats, downbeats, strong_beats, energy_curve{hop_seconds,values}, energy_peaks, bass_impacts, high_frequency_accents, risers, sections, silence_regions, spectral, speech_segments, speech, recommended_visual_events, warnings`. All values measured from the file.

**Speech** - with `faster-whisper` or `openai-whisper` installed: segments, sentences, word timestamps, keywords. Otherwise `speech_segments` stays empty; the heuristic detector's output is stored as unreliable `speech.speech_candidates`. Agents that can listen to audio natively may write `speech.json` ({speech_segments:[{start,end,text}], keywords:[]}) and pass `--speech-json`.

**Sync rules** - reveals on strong beats, camera impacts on bass impacts, scene landings on phrase starts, drops (energy jump) = big transformation, riser = build-up (tunnel/dive), quiet = slow orbit, narration first: no impacts/loud SFX while `speech_segments` are active, keep visual events sparse (`recommended_visual_events` is already thinned).

**Fallback without librosa** - install it (`pip install librosa`); otherwise native audio understanding + manual `analysis.json` marked `"source":"manual"` (needs `beats`, `strong_beats`, `energy_curve`).
