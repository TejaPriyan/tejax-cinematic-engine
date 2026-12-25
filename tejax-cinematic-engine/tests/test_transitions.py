import re, sys, unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from _util import ROOT
from tejax_common import load_json, layer_transition_ids

REQUIRED = ("category", "name", "status", "start_state", "end_state", "direction", "easing", "camera", "motion_blur")
BRIEF_NAMES = ["push-in", "pull-out", "whip-pan", "orbit", "camera-roll", "dolly-zoom", "perspective-warp", "match-motion", "parallax-slide",
               "directional-wipe", "radial-wipe", "liquid", "rgb-split", "chromatic-aberration", "film-burn", "scanline", "light-streak", "shutter",
               "chip-dive", "portal", "type-tunnel", "sphere-to-network", "waveform-to-timeline", "particle-front"]


class TestTransitions(unittest.TestCase):
    def setUp(self):
        self.p = load_json(ROOT / "presets/transitions.json")["transitions"]
        self.ids = layer_transition_ids()

    def test_fields_complete(self):
        for k, v in self.p.items():
            for f in REQUIRED:
                self.assertIn(f, v, f"{k} missing {f}")

    def test_every_implemented_layer_transition_is_registered_in_code(self):
        for k, v in self.p.items():
            if v["status"] in ("implemented", "approximated") and v["category"] in ("camera", "screen") and "alias_of" not in v and "impl" not in v:
                self.assertIn(k, self.ids, f"{k} claims status {v['status']} but is not in library.tsx")

    def test_every_registered_transition_is_documented(self):
        for k in self.ids:
            self.assertIn(k, self.p, f"{k} registered but missing in presets")

    def test_aliases_resolve(self):
        for k, v in self.p.items():
            if v["status"] == "alias":
                self.assertIn(v["alias_of"], self.ids)

    def test_requested_transitions_present(self):
        for n in BRIEF_NAMES:
            self.assertIn(n, self.p)

    def test_planned_items_are_not_pretending(self):
        for k, v in self.p.items():
            if v["status"] == "planned":
                self.assertNotIn(k, self.ids)

    def test_wrapping_and_seamless_transitions_registered(self):
        new_ids = (
            "torus-wrap", "cylinder-wrap", "box-fold-wrap", "polar-vortex-wrap",
            "temporal-slit-scan", "ribbon-wrap", "glyph-portal", "wireframe-handoff", "loop-seam",
            "curtain-wrap", "bento-morph", "page-turn", "zoom-blur-swap", "mask-pillar-wrap", "liquid-glass-wipe",
            "ink-bleed", "cloth-unfold", "shatter-reassemble", "dof-rack", "horizontal-blinds",
            "radial-iris", "glitch-datamosh", "gravity-drop", "card-flip-3d", "seamless-morph",
            "infinite-scroll-wrap", "mobius-wrap", "parallax-tunnel-wrap", "circular-pan-wrap",
        )
        for tid in new_ids:
            self.assertIn(tid, self.ids, f"{tid} missing from library.tsx")
            self.assertEqual(self.p[tid]["status"], "implemented")
        self.assertEqual(self.p["metal-to-interface"]["status"], "alias")
        self.assertEqual(self.p["metal-to-interface"]["alias_of"], "wireframe-handoff")


if __name__ == "__main__":
    unittest.main()
