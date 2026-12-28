"""Rebuild the offline application. Only --compile requires a C++ toolchain."""

import argparse
import base64
import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "web"


def encoded(path):
    return base64.b64encode(path.read_bytes()).decode("ascii")


def build():
    css = (WEB / "style.css").read_text(encoding="utf-8")
    for name in ("inter", "space"):
        css = css.replace(
            f"{name}.woff2",
            "data:font/woff2;base64," + encoded(WEB / "fonts" / f"{name}.woff2"),
        )
    values = {"STYLES": css, "WASM": encoded(WEB / "dispatch.wasm")}
    values["CHATCSS"] = (WEB / "chat.css").read_text(encoding="utf-8")
    for name in ("city", "icons"):
        data = json.loads((WEB / f"{name}.json").read_text(encoding="utf-8"))
        values[name.upper()] = json.dumps(data, separators=(",", ":")).replace(
            "</", "<\\/"
        )
    values["CREDITS"] = "\n\n".join(
        f.read_text(encoding="utf-8") for f in sorted(WEB.rglob("*.LICENSE"))
    )
    for name in ("compat", "engine", "map", "app", "guide", "advisor", "chat"):
        values[name.upper()] = (WEB / f"{name}.js").read_text(encoding="utf-8")
    page = (WEB / "template.html").read_text(encoding="utf-8")
    for key, value in values.items():
        marker = f"/*{key}*/"
        assert page.count(marker) == 1
        page = page.replace(marker, value)
    (ROOT / "index.html").write_text(page, encoding="utf-8", newline="\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--compile", action="store_true", help="Rebuild dispatch.wasm first"
    )
    parser.add_argument("--zig", default="zig", help="Zig 0.14.1 executable")
    args = parser.parse_args()
    if args.compile:
        subprocess.run(
            [
                args.zig,
                "c++",
                "-target",
                "wasm32-freestanding",
                "-std=c++17",
                "-Oz",
                "-fno-builtin",
                "-fno-exceptions",
                "-fno-rtti",
                "-nostdlib",
                "-Wl,--no-entry",
                "-Wl,--export-dynamic",
                "-Wl,--strip-all",
                "engine/dispatch.cpp",
                "-o",
                "web/dispatch.wasm",
            ],
            cwd=ROOT,
            check=True,
        )
    build()
