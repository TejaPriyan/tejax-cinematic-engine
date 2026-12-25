# cinematic-product-reveal (template example)
Brief only - run the pipeline with your own audio:
```bash
python scripts/analyze_audio.py YOUR_AUDIO --out work/analysis.json
python scripts/generate_storyboard.py --analysis work/analysis.json --brief examples/cinematic-product-reveal/brief.json --out-dir work --duration 30 --audio-file audio/YOUR_AUDIO
python scripts/render_video.py --project work/project.json --audio YOUR_AUDIO --analysis work/analysis.json --out-dir delivery
```
Replace placeholder text and facts first (placeholders with `verified:false` produce validation warnings and lower the quality score). Without verified stats the generator uses the waveform->timeline scene instead of stats.
