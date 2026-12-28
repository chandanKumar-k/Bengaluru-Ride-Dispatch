"""Independent route, assignment, compatibility and HTTP checks."""

import itertools
import json
import math
import random
import shutil
import subprocess
import threading
import unittest
from concurrent.futures import ThreadPoolExecutor
from http.client import HTTPConnection

from app import server
from native import CITY, ROOT, Native

EXAMPLE = json.loads((ROOT / "examples/batch.json").read_text())


def floyd(n, roads, weather, closed, mode):
    # Pairwise lexicographic costs: (time, metres) or (metres, time).
    matrix = [[(math.inf, math.inf) for _ in range(n)] for _ in range(n)]
    for i in range(n):
        matrix[i][i] = (0, 0)
    for i, (u, v, minutes, metres, traffic) in enumerate(roads):
        if i in closed:
            continue
        for a, b, scale in ((u, v, 0.28), (v, u, 0.18)):
            multiplier = (1, 1 + traffic * scale, 1.2 + traffic * 0.08)[weather]
            seconds = round(60 * minutes * multiplier)
            pair = (metres, seconds) if mode else (seconds, metres)
            matrix[a][b] = min(matrix[a][b], pair)
    for k in range(n):
        for i in range(n):
            for j in range(n):
                a, b = matrix[i][k]
                c, d = matrix[k][j]
                matrix[i][j] = min(matrix[i][j], (a + c, b + d))
    return matrix


def brute(costs, i=0, used=frozenset()):
    if i == len(costs):
        return 0, 0
    best = brute(costs, i + 1, used)
    for j, price in enumerate(costs[i]):
        if j not in used and price >= 0:
            served, total = brute(costs, i + 1, used | {j})
            best = min(best, (served - 1, total + price))
    return best


class EngineTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.native = Native()
        cls.core = cls.native.core

    def test_all_pairs(self):
        n = len(CITY["places"])
        roads = CITY["roads"]
        blocked = {i for i, (u, v, *_) in enumerate(roads) if 8 in (u, v)}
        c = self.core
        for profile, closed in [
            (0, set()),
            (1, set()),
            (2, set()),
            (1, {12, 28}),
            (0, blocked),
        ]:
            self.native.load_graph(profile, closed)
            for mode in [0, 1]:
                matrix = floyd(n, roads, profile, closed, mode)
                for a in range(n):
                    self.assertTrue(c.route_from(a, mode))
                    for b in range(n):
                        ref = matrix[a][b]
                        p = self.native.path(b)
                        if ref[0] == math.inf:
                            self.assertIsNone(p)
                            continue
                        self.assertEqual(
                            (p["seconds"], p["metres"]), ref[::-1] if mode else ref
                        )
                        nodes = p["nodes"]
                        self.assertEqual((nodes[0], nodes[-1]), (a, b))
                        self.assertEqual(len(set(nodes)), len(nodes))
                        totals = [0, 0]
                        for start, end in zip(nodes, nodes[1:]):
                            road = c.via_road(end)
                            self.assertNotIn(road, closed)
                            u, v, minutes, metres, level = roads[road]
                            self.assertEqual({u, v}, {start, end})
                            mult = (
                                1,
                                1 + level * (0.28 if start == u else 0.18),
                                1.2 + 0.08 * level,
                            )[profile]
                            totals[0] += round(minutes * 60 * mult)
                            totals[1] += metres
                        self.assertEqual(tuple(totals), (p["seconds"], p["metres"]))

    def test_assignment_against_brute_force(self):
        rng = random.Random(927)
        c = self.core
        for _ in range(500):
            rows = rng.randint(1, 5)
            cols = rng.randint(0, 5)
            mat = [
                [
                    rng.choice([-1, -1, 0, 5, 5, 20, 86400, rng.randrange(200)])
                    for _ in range(cols)
                ]
                for _ in range(rows)
            ]
            self.assertTrue(c.reset_jobs(rows, cols))
            for i, row in enumerate(mat):
                for j, v in enumerate(row):
                    self.assertTrue(c.set_cost(i, j, v))
            served = c.assign_jobs(1)
            pairs = [(i, c.driver_for(i)) for i in range(rows) if c.driver_for(i) >= 0]
            self.assertEqual(served, len(pairs))
            self.assertEqual(served, len({j for _, j in pairs}))
            self.assertTrue(all(mat[i][j] >= 0 for i, j in pairs))
            self.assertEqual((-served, sum(mat[i][j] for i, j in pairs)), brute(mat))

    def test_sample(self):
        r = self.native.plan(EXAMPLE)
        self.assertEqual(r["greedy"]["total_pickup_s"], 3660)
        self.assertEqual(
            r["optimized"],
            {"served": 3, "total_pickup_s": 1920, "driver_ids": [1, 0, 2]},
        )
        self.assertEqual(r["rides"][0]["trip"]["nodes"], [8, 11, 5, 14, 7])

    def test_constraints(self):
        for field, val in [
            ("max_pickup_s", 0),
            ("offline", list(range(14))),
            ("closed", list(range(70))),
        ]:
            self.assertEqual(
                self.native.plan({**EXAMPLE, field: val})["optimized"]["served"], 0
            )
        rides = [{"pickup": 8, "drop": 7, "vehicle": 2}] * 32
        result = self.native.plan({"rides": rides})
        self.assertEqual(result["optimized"]["served"], 4)
        self.assertTrue(
            all(
                r["driver"] is None or CITY["drivers"][r["driver"]][2] == 2
                for r in result["rides"]
            )
        )

    def test_bounds_and_stale_queries(self):
        c = self.core
        self.assertFalse(c.reset_graph(129))
        self.assertTrue(c.reset_graph(128))
        self.assertFalse(c.add_arc(0, 128, 1, 1, 1))
        self.assertFalse(c.add_arc(0, 0, 1, 1, 1))
        self.assertFalse(c.add_arc(0, 1, -1, 1, 1))
        for i in range(2048):
            self.assertTrue(c.add_arc(0, 1, 2048 - i, 1, i))
        self.assertFalse(c.add_arc(0, 1, 1, 1, 1))
        self.assertTrue(c.route_from(0, 0))
        self.assertEqual(c.seconds_to(1), 1)
        self.assertFalse(c.route_from(-1, 0))
        self.assertEqual(c.seconds_to(1), -1)
        self.assertFalse(c.reset_jobs(33, 64))
        self.assertTrue(c.reset_jobs(32, 64))
        self.assertFalse(c.set_cost(32, 0, 1))
        self.assertFalse(c.set_cost(31, 64, 1))
        self.assertFalse(c.set_cost(0, 0, 86401))
        for i, j in itertools.product(range(32), range(64)):
            c.set_cost(i, j, 86400)
        self.assertEqual(c.assign_jobs(1), 32)
        self.assertTrue(c.set_cost(0, 0, 0))
        self.assertEqual(c.driver_for(0), -1)

    def test_old_protocol(self):
        exe = ROOT / "build" / "compat"
        compiler = shutil.which("g++") or shutil.which("clang++")
        subprocess.run(
            [
                compiler,
                "-std=c++17",
                "uber_api.cpp",
                "engine/dispatch.cpp",
                "-o",
                str(exe),
            ],
            cwd=ROOT,
            check=True,
        )
        if not exe.exists():
            exe = exe.with_suffix(".exe")
        roads = CITY["roads"][:10]
        ref = floyd(8, roads, 0, set(), 0)
        queries = [
            (a, b, c, d)
            for a, b, c, d in itertools.product(range(8), repeat=4)
            if a != b
        ]
        inp = "bad\n-1 1 2 3\n" + "".join(
            " ".join(map(str, row)) + "\n" for row in queries
        )
        lines = subprocess.run(
            [str(exe)], input=inp, text=True, capture_output=True, check=True
        ).stdout.splitlines()
        self.assertTrue(all(s.startswith("ERROR|") for s in lines[:2]))
        self.assertEqual(len(lines), 3586)
        for (a, b, d1, d2), line in zip(queries, lines[2:]):
            driver, pickup, trip, seq = line.split("|")
            t1, t2 = ref[d1][a][0], ref[d2][a][0]
            self.assertEqual(
                (int(driver), int(pickup) * 60, int(trip) * 60),
                (1 if t1 <= t2 else 2, min(t1, t2), ref[a][b][0]),
            )
            path = list(map(int, seq.split(",")))
            self.assertEqual((path[0], path[-1]), (a, b))
            self.assertEqual(
                sum(
                    next(r[2] for r in roads if set(r[:2]) == {u, v})
                    for u, v in zip(path, path[1:])
                ),
                int(trip),
            )

    def test_wasm_and_native_parity(self):
        rng = random.Random(25)
        inputs = []
        for _ in range(100):
            batch = {
                "rides": [],
                "scenario": rng.randrange(3),
                "offline": rng.sample(range(14), 4),
                "closed": rng.sample(range(70), 8),
                "max_pickup_s": rng.randrange(4000),
            }
            for _ in range(rng.randint(1, 12)):
                a, b = rng.sample(range(32), 2)
                batch["rides"].append(
                    {
                        "pickup": a,
                        "drop": b,
                        "vehicle": rng.randrange(3),
                        "mode": rng.randrange(2),
                    }
                )
            inputs.append(batch)
        proc = subprocess.run(
            ["node", "tests/wasm.cjs"],
            input=json.dumps(inputs),
            capture_output=True,
            text=True,
            check=True,
            cwd=ROOT,
        )
        compare = json.loads(proc.stdout)
        self.assertEqual(len(compare), len(inputs))
        for raw, wasm in zip(inputs, compare):
            self.assertEqual(self.native.plan(raw), wasm)

    def test_local_api(self):
        with server(0, self.native) as httpd:
            httpd.RequestHandlerClass.log_message = lambda *args: None
            worker = threading.Thread(target=httpd.serve_forever, daemon=True)
            worker.start()

            def request(path, body=None):
                with_conn = HTTPConnection("127.0.0.1", httpd.server_port, timeout=5)
                try:
                    with_conn.request(
                        "POST" if body is not None else "GET",
                        path,
                        json.dumps(body) if body is not None else None,
                        {"Content-Type": "application/json"},
                    )
                    resp = with_conn.getresponse()
                    return resp.status, resp.read()
                finally:
                    with_conn.close()

            try:
                self.assertEqual(request("/")[1], (ROOT / "index.html").read_bytes())
                self.assertEqual(request("/api/city")[0], 200)
                self.assertTrue(json.loads(request("/api/health")[1])["native"])
                self.assertEqual(request("/native.py")[0], 404)
                for bad in [
                    {},
                    {"rides": []},
                    {"rides": [{"pickup": 0, "drop": 0}]},
                    {"rides": [{"pickup": True, "drop": 2}]},
                    {**EXAMPLE, "closed": [-1]},
                    {**EXAMPLE, "scenario": 3},
                    {**EXAMPLE, "rides": [{}] * 33},
                ]:
                    self.assertEqual(request("/api/plan", bad)[0], 400)
                inputs = [
                    {**EXAMPLE, "scenario": i % 3, "closed": [i % 15]}
                    for i in range(24)
                ]
                expected = [self.native.plan(obj) for obj in inputs]
                with ThreadPoolExecutor(max_workers=5) as pool:
                    replies = pool.map(
                        lambda obj: json.loads(request("/api/plan", obj)[1]), inputs
                    )
                    self.assertEqual(list(replies), expected)
            finally:
                httpd.shutdown()
                worker.join()
