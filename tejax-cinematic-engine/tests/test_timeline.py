import json, subprocess, sys, tempfile, unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from _util import ROOT
from validate_project import validate


def synthetic_analysis(dur=45.0, bpm=120.0):
    beat = 60 / bpm
    beats = [round(i * beat, 3) for i in range(int(dur / beat))]
    return {"duration": dur, "estimated_bpm": bpm, "bpm_confidence": 0.95, "beats": beats, "strong_beats": beats[::4],
            "energy_curve": {"hop_seconds": 0.1, "values": [0.5] * int(dur * 10)}}


class TestTimeline(unittest.TestCase):
    def build(self, brief_name="ai-model-launch", dur=45):
        tmp = Path(tempfile.mkdtemp())
        (tmp / "a.json").write_text(json.dumps(synthetic_analysis(dur + 3)))
        r = subprocess.run([sys.executable, str(ROOT / "scripts/generate_storyboard.py"), "--analysis", str(tmp / "a.json"),
                            "--brief", str(ROOT / f"examples/{brief_name}/brief.json"), "--out-dir", str(tmp), "--duration", str(dur)], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr)
        return json.loads((tmp / "project.json").read_text()), json.loads((tmp / "a.json").read_text())

    def test_generated_project_is_valid_and_continuous(self):
        p, a = self.build()
        rep = validate(p, a)
        self.assertEqual(rep["errors"], [], rep)
        sc = p["scenes"]
        for s, n in zip(sc, sc[1:]):
            self.assertAlmostEqual(n["start"], s["start"] + s["duration"] - s["transitionOut"]["duration"], delta=1 / 30 + 1e-6)
        self.assertAlmostEqual(sc[-1]["start"] + sc[-1]["duration"], 45, delta=1 / 30)

    def test_transitions_land_on_strong_beats(self):
        p, a = self.build()
        for s in p["scenes"][:-1]:
            end = s["start"] + s["duration"]
            self.assertLess(min(abs(end - b) for b in a["strong_beats"]), 0.05, s["id"])

    def test_no_repeated_adjacent_transitions(self):
        p, _ = self.build()
        t = [s["transitionOut"]["type"] for s in p["scenes"][:-1]]
        self.assertTrue(all(x != y for x, y in zip(t, t[1:])))

    def test_template_example_without_stats_uses_timeline(self):
        p, _ = self.build("technology-explainer", 30)
        self.assertIn("timeline", [s["type"] for s in p["scenes"]])

    def test_validator_catches_problems(self):
        p, a = self.build()
        p["scenes"][2]["transitionOut"]["type"] = "does-not-exist"
        p["scenes"][6]["stats"][0].pop("source")
        rep = validate(p, a)
        self.assertFalse(rep["ok"])
        self.assertTrue(any("not renderable" in e for e in rep["errors"]))
        self.assertTrue(any("no source" in e for e in rep["errors"]))

    def test_validator_accepts_alias_transitions(self):
        p, a = self.build()
        for tid in ("rotational-camera", "metal-to-interface", "torus-wrap", "cylinder-wrap", "ribbon-wrap", "loop-seam"):
            p["scenes"][1]["transitionOut"]["type"] = tid
            rep = validate(p, a)
            self.assertEqual(rep["errors"], [], f"{tid}: {rep}")

    def test_fable_white_footage_example_validates(self):
        fable_dir = ROOT / "examples/fable-5-2"
        p = json.loads((fable_dir / "project.json").read_text(encoding="utf-8"))
        a = json.loads((fable_dir / "analysis.json").read_text(encoding="utf-8"))
        pub = ROOT / "templates/remotion-starter/public"
        rep = validate(p, a, str(pub))
        self.assertEqual(rep["errors"], [], rep)
        self.assertEqual(p["meta"].get("theme"), "light")
        self.assertIn("footage", [s["type"] for s in p["scenes"]])
        self.assertIn("bento", [s["type"] for s in p["scenes"]])
        self.assertIn("kinetic", [s["type"] for s in p["scenes"]])

    def test_opus_editorial_example_validates(self):
        opus_dir = ROOT / "examples/ai-model-launch"
        p = json.loads((opus_dir / "project.json").read_text(encoding="utf-8"))
        a = json.loads((opus_dir / "analysis.json").read_text(encoding="utf-8"))
        rep = validate(p, a)
        self.assertEqual(rep["errors"], [], rep)
        self.assertIn("bento", [s["type"] for s in p["scenes"]])
        self.assertIn("kinetic", [s["type"] for s in p["scenes"]])
        segs = a.get("speech_segments", [])
        self.assertTrue(segs and segs[0].get("words"), "word-level speech timestamps missing")

    def test_split_scene_and_new_presets_validate(self):
        p, a = self.build()
        p["scenes"][2]["type"] = "split"
        p["scenes"][2]["transitionOut"]["type"] = "dof-rack"
        p["scenes"][3]["transitionOut"]["type"] = "mobius-wrap"
        rep = validate(p, a)
        self.assertEqual(rep["errors"], [], rep)

    def test_caption_formatter_and_transcribe_fallback(self):
        from synthesize_voiceover import format_captions
        srt, vtt = format_captions([
            {"start": 0.1, "end": 1.0, "text": "Meet Claude Fable five", "words": [
                {"word": "Meet", "start": 0.1, "end": 0.3},
                {"word": "Claude", "start": 0.3, "end": 0.55},
                {"word": "Fable", "start": 0.55, "end": 0.8},
                {"word": "five", "start": 0.8, "end": 1.0},
            ]}
        ])
        self.assertIn("00:00:00,100 --> 00:00:01,000", srt)
        self.assertIn("WEBVTT", vtt)


if __name__ == "__main__":
    unittest.main()
