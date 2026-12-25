"""Render-pipeline tests. Fast checks always run; set TEJAX_RENDER_TEST=1 for a real 3-second render."""
import json, os, subprocess, sys, tempfile, unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from _util import ROOT, have
from tejax_common import find_binary, STARTER_DIR


class TestRender(unittest.TestCase):
    def test_starter_files_exist(self):
        for f in ("package.json", "src/index.ts", "src/Root.tsx", "src/TejaxReel.tsx", "src/transitions/library.tsx"):
            self.assertTrue((STARTER_DIR / f).exists(), f)

    @unittest.skipUnless(find_binary("ffmpeg") and find_binary("ffprobe"), "ffmpeg/ffprobe unavailable")
    def test_inspector_flags_bad_video_and_passes_good(self):
        from inspect_video import inspect
        ff = find_binary("ffmpeg"); tmp = Path(tempfile.mkdtemp())
        good = tmp / "good.mp4"
        subprocess.run([ff, "-y", "-loglevel", "error", "-f", "lavfi", "-i", "testsrc2=s=1080x1920:r=30:d=2", "-f", "lavfi", "-i", "sine=f=440:d=2:sample_rate=48000",
                        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", str(good)], check=True)
        r = inspect(str(good), None, None, {"width": 1080, "height": 1920, "fps": 30, "duration": 2.0})
        st = {c["name"]: c["status"] for c in r["checks"]}
        self.assertEqual(st["resolution"], "pass"); self.assertEqual(st["frame_rate"], "pass"); self.assertEqual(st["black_frames"], "pass")
        for key in ("unplanned_hard_cuts", "first_second_motion", "final_frame", "motion_continuity"):
            self.assertIn(key, st)
        bad = tmp / "bad.mp4"
        subprocess.run([ff, "-y", "-loglevel", "error", "-f", "lavfi", "-i", "color=c=black:s=720x1280:r=24:d=2", "-c:v", "libx264", "-pix_fmt", "yuv420p", str(bad)], check=True)
        r = inspect(str(bad), None, None, {"width": 1080, "height": 1920, "fps": 30, "duration": 2.0})
        st = {c["name"]: c["status"] for c in r["checks"]}
        self.assertEqual(st["resolution"], "fail"); self.assertEqual(st["black_frames"], "fail"); self.assertEqual(st["audio_stream"], "fail")

    @unittest.skipUnless(os.environ.get("TEJAX_RENDER_TEST") == "1" and (STARTER_DIR / "node_modules").exists() and have("librosa"), "set TEJAX_RENDER_TEST=1 (needs node_modules + librosa)")
    def test_real_render_two_seconds(self):
        import generate_test_audio as g
        from analyze_audio import analyze
        tmp = Path(tempfile.mkdtemp()); wav = tmp / "t.wav"; g.write_wav(str(wav), g.build(12.0, 120.0))
        a = analyze(str(wav), speech=False)
        (tmp / "a.json").write_text(json.dumps(a))
        subprocess.run([sys.executable, str(ROOT / "scripts/generate_storyboard.py"), "--analysis", str(tmp / "a.json"), "--brief", str(ROOT / "examples/technology-explainer/brief.json"),
                        "--out-dir", str(tmp), "--duration", "12"], check=True, capture_output=True)
        r = subprocess.run([sys.executable, str(ROOT / "scripts/render_video.py"), "--project", str(tmp / "project.json"), "--audio", str(wav), "--analysis", str(tmp / "a.json"),
                            "--out-dir", str(tmp / "out"), "--frames", "0-59"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout[-800:] + r.stderr[-800:])
        self.assertTrue((tmp / "out/final.mp4").exists())


if __name__ == "__main__":
    unittest.main()
