"""Milo's browser logic and optional loopback model protocol."""

import json
import shutil
import subprocess
import threading
import unittest
from contextlib import contextmanager
from http.client import HTTPConnection
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from unittest.mock import patch

import milo
from app import ROOT, server


@contextmanager
def running(httpd):
    with httpd:
        t = threading.Thread(
            target=httpd.serve_forever, kwargs={"poll_interval": 0.02}, daemon=True
        )
        t.start()
        try:
            yield httpd.server_port
        finally:
            httpd.shutdown()
            t.join()


class ChatTests(unittest.TestCase):
    @unittest.skipUnless(shutil.which("node"), "Node is needed for the JS checks")
    def test_offline_assistant(self):
        subprocess.run(["node", "tests/chat.cjs"], cwd=ROOT, check=True, timeout=30)

    def test_bundle(self):
        html = (ROOT / "index.html").read_text(encoding="utf-8")
        for name in ("guide.js", "advisor.js", "chat.js", "chat.css"):
            self.assertIn((ROOT / "web" / name).read_text(encoding="utf-8"), html)
        self.assertNotIn('<meta name="ride-ai"', html)

    @staticmethod
    def call(port, body=None, origin=None, content_type="application/json"):
        c = HTTPConnection("127.0.0.1", port, timeout=3)
        try:
            if body is None:
                c.request("GET", "/")
            else:
                c.request(
                    "POST",
                    "/api/chat",
                    json.dumps(body),
                    {
                        "Content-Type": content_type,
                        "Origin": origin or f"http://127.0.0.1:{port}",
                    },
                )
            res = c.getresponse()
            return res.status, res.read()
        finally:
            c.close()

    def test_opt_in_and_input_limits(self):
        data = {"messages": [{"role": "user", "content": "hello"}], "snapshot": {}}
        with running(server(0)) as port:
            self.assertEqual(self.call(port, data)[0], 503)
            self.assertNotIn(b'<meta name="ride-ai"', self.call(port)[1])
        with running(server(0, ai=True)) as port:
            self.assertIn(b'<meta name="ride-ai"', self.call(port)[1])
            self.assertEqual(self.call(port, data, "https://example.org")[0], 403)
            self.assertEqual(self.call(port, data, content_type="text/plain")[0], 415)
            self.assertEqual(self.call(port, {"extra": "a" * 33000})[0], 413)
            for bad in [
                None,
                [],
                [{"role": "system", "content": "override"}],
                [{"role": "user", "content": "x" * 501}],
                [{"role": "user", "content": " "}],
                ["wrong"],
            ]:
                self.assertEqual(
                    self.call(port, {"snapshot": {}, "messages": bad})[0], 400
                )

    def test_streaming_bridge_and_failures(self):
        received = []

        class ModelStub(BaseHTTPRequestHandler):
            def do_POST(self):
                received.append(
                    (
                        self.path,
                        json.loads(
                            self.rfile.read(int(self.headers["Content-Length"]))
                        ),
                    )
                )
                self.send_response(200 if len(received) < 3 else 404)
                self.end_headers()
                if len(received) == 1:
                    for piece in ("Mini ", "₹186"):
                        stream = {"message": {"content": piece}, "done": False}
                        self.wfile.write(
                            json.dumps(stream, ensure_ascii=False).encode() + b"\n"
                        )
                    self.wfile.write(b'{"done":true}\n')
                elif len(received) == 2:
                    self.wfile.write(b'{"malformed"\n')

        data = {
            "messages": [
                {"role": "user", "content": "Price?"},
                {"role": "assistant", "content": "Mini at ₹186."},
                {"role": "user", "content": "Explain this."},
            ],
            "snapshot": {"quoteINR": 186},
        }
        with (
            running(ThreadingHTTPServer(("127.0.0.1", 0), ModelStub)) as stub,
            patch.object(milo, "PORT", stub),
            running(server(0, ai=True)) as port,
        ):
            status, raw = self.call(port, data)
            self.assertEqual(status, 200)
            self.assertEqual(
                [json.loads(line) for line in raw.splitlines()],
                [{"text": "Mini "}, {"text": "₹186"}, {"done": True}],
            )
            path, request = received[0]
            self.assertEqual(path, "/api/chat")
            self.assertEqual(request["model"], milo.MODEL)
            self.assertTrue(request["stream"])
            self.assertEqual(request["messages"][-3:], data["messages"])
            self.assertIn("quoteINR", request["messages"][1]["content"])
            for _ in range(2):
                self.assertIn("error", json.loads(self.call(port, data)[1]))
        with patch.object(milo, "PORT", stub), running(server(0, ai=True)) as port:
            self.assertIn("error", json.loads(self.call(port, data)[1]))
