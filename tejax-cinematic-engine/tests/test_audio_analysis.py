import json, sys, tempfile, unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from _util import ROOT, have


@unittest.skipUnless(have("librosa") and have("scipy"), "librosa/scipy not installed")
class TestAudioAnalysis(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        import generate_test_audio as g, analyze_audio as an
        cls.tmp = Path(tempfile.mkdtemp())
        wav = cls.tmp / "t.wav"
        g.write_wav(str(wav), g.build(20.0, 120.0))
        cls.res = an.analyze(str(wav), speech=False)

    def test_schema_keys(self):
        for k in ("duration", "estimated_bpm", "beats", "strong_beats", "energy_curve", "sections", "silence_regions", "recommended_visual_events", "bass_impacts"):
            self.assertIn(k, self.res)

    def test_duration(self):
        self.assertAlmostEqual(self.res["duration"], 20.0, delta=0.1)

    def test_bpm_close_to_truth(self):
        bpm = self.res["estimated_bpm"]
        ok = any(abs(bpm - t) / t < 0.03 for t in (120, 60, 240))
        self.assertTrue(ok, f"bpm {bpm}")

    def test_beats_regular_and_sorted(self):
        b = self.res["beats"]; self.assertGreater(len(b), 20)
        self.assertEqual(b, sorted(b))
        d = [y - x for x, y in zip(b, b[1:])]
        self.assertLess(max(d) - min(d), 0.15)

    def test_strong_beats_subset_spacing(self):
        s = self.res["strong_beats"]; self.assertGreater(len(s), 3)
        self.assertTrue(all(y - x >= 0.89 for x, y in zip(s, s[1:])))

    def test_manual_bpm_override(self):
        import detect_beats as db, analyze_audio as an
        from tejax_common import load_audio
        wav = self.tmp / "t.wav"
        y, sr = load_audio(str(wav))
        r = db.detect_beats(y, sr, bpm_override=100.0)
        self.assertTrue(r["bpm_manual_override"]); self.assertEqual(r["estimated_bpm"], 100.0)
        self.assertAlmostEqual(r["beats"][1] - r["beats"][0], 0.6, places=2)


if __name__ == "__main__":
    unittest.main()
