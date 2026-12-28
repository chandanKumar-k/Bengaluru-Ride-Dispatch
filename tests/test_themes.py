"""Check the shared colour tokens used by the dashboard and map canvas."""

import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CSS = (ROOT / "web/style.css").read_text(encoding="utf-8")
HTML = (ROOT / "index.html").read_text(encoding="utf-8")


def luminance(hex_rgb):
    def linear(i):
        x = int(hex_rgb[i : i + 2], 16) / 255
        return x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4

    return 0.2126 * linear(0) + 0.7152 * linear(2) + 0.0722 * linear(4)


class ThemeTests(unittest.TestCase):
    def test_readable_palettes(self):
        pairs = [
            ("ink", "page"),
            ("muted", "surface"),
            ("bright", "picked"),
            ("bright", "on-primary"),
            ("busy-ink", "busy"),
            ("alert", "page"),
            ("pin-text", "destination"),
            *(("pin-text", f"route-{i}") for i in range(1, 7)),
        ]
        for mode in ("dark", "light"):
            block = CSS.split(f"color-scheme: {mode};", 1)[1].split("}", 1)[0]
            palette = dict(re.findall(r"--([\w-]+): #([\da-f]{6});", block))
            for foreground, background in pairs:
                with self.subTest(mode=mode, pair=(foreground, background)):
                    a, b = sorted(
                        luminance(palette[k]) for k in (foreground, background)
                    )
                    self.assertGreaterEqual((b + 0.05) / (a + 0.05), 4.5)

    def test_bundled_theme_styles(self):
        # The bundle inlines font URLs. Everything else should match the source.
        bundled = HTML.split("<style>", 1)[1].split("</style>", 1)[0]
        strip_fonts = r"url\([^)]*\)"
        self.assertEqual(re.sub(strip_fonts, "", CSS), re.sub(strip_fonts, "", bundled))
        self.assertIn('data-theme="dark"', HTML)
        self.assertIn("Switch to light mode", HTML)
        self.assertIn("Switch to dark mode", HTML)
