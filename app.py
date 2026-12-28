"""Local-only launcher. The dashboard does not need a compiler or internet."""

import argparse
import json
import threading
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import milo

ROOT = Path(__file__).resolve().parent


class Handler(BaseHTTPRequestHandler):
    def setup(self):
        super().setup()
        self.connection.settimeout(8)

    def reply(self, status, data):
        is_json = not isinstance(data, bytes)
        if is_json:
            data = json.dumps(data).encode()
        self.send_response(status)
        self.send_header(
            "Content-Type",
            ("application/json" if is_json else "text/html") + "; charset=utf-8",
        )
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.path in ("/", "/index.html"):
            page = (ROOT / "index.html").read_bytes()
            if self.server.ai:
                page = page.replace(
                    b"<head>", b'<head><meta name="ride-ai" content="local">', 1
                )
            self.reply(200, page)
        elif self.path == "/api/health":
            self.reply(200, {"native": self.server.solver is not None, "status": "ok"})
        elif self.path == "/api/city":
            self.reply(
                200,
                json.loads((ROOT / "web" / "city.json").read_text(encoding="utf-8")),
            )
        else:
            self.reply(404, {"error": "Unknown path"})

    def do_POST(self):
        if self.path == "/api/chat":
            return milo.chat(self)
        if self.path != "/api/plan":
            return self.reply(404, {"error": "Unknown path"})
        if not self.server.solver:
            return self.reply(
                503, {"error": "Start with --native to enable planning via HTTP."}
            )
        if self.headers.get_content_type() != "application/json":
            return self.reply(415, {"error": "Send application/json."})
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 1 <= size <= 32768:
                return self.reply(413, {"error": "Supply a body of 1 to 32768 bytes."})
            data = json.loads(self.rfile.read(size))
            answer = self.server.solver.plan(data)
        except (ValueError, TypeError, RecursionError):
            return self.reply(
                400,
                {
                    "error": "Invalid request. Check the fields, types and landmark IDs in README.md."
                },
            )
        self.reply(200, answer)


def server(port, solver=None, ai=False):
    httpd = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    httpd.solver = solver
    httpd.ai = ai
    httpd.model_slot = threading.BoundedSemaphore(1)
    return httpd


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8787)
    parser.add_argument(
        "--native",
        action="store_true",
        help="Also enable the optional native C++ endpoint",
    )
    parser.add_argument(
        "--ai",
        action="store_true",
        help="Let Milo use local Ollama for free-form questions",
    )
    parser.add_argument("--no-browser", action="store_true")
    args = parser.parse_args()
    engine = None
    if args.native:
        from native import Native

        engine = Native()
    try:
        httpd = server(args.port, engine, args.ai)
    except OSError as error:
        parser.exit(
            1,
            f"Cannot open port {args.port} ({error}). "
            "Stop the old server with Ctrl+C or run python app.py --port 0.\n",
        )
    with httpd as app:
        url = f"http://127.0.0.1:{app.server_port}/"
        print(f"Bengaluru-Ride-Dispatch at {url}  (Ctrl+C to stop)", flush=True)
        print(
            "Look for Ask Milo in the bottom right or the chat icon on small screens.",
            flush=True,
        )
        if not args.no_browser:
            webbrowser.open(url)
        try:
            app.serve_forever()
        except KeyboardInterrupt:
            pass
