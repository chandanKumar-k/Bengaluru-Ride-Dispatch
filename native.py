"""Native bridge for repeatable experiments and the optional local JSON endpoint."""

import ctypes
import json
import os
import shutil
import subprocess
import sys
import threading
from pathlib import Path

ROOT = Path(__file__).resolve().parent
CITY = json.loads((ROOT / "web" / "city.json").read_text(encoding="utf-8"))
_LOCK = threading.Lock()  # all handles to one library share its C++ arrays


def build_native():
    output = ROOT / "build"
    output.mkdir(exist_ok=True)
    suffix = (
        ".dll" if os.name == "nt" else ".dylib" if sys.platform == "darwin" else ".so"
    )
    target = output / ("dispatch" + suffix)
    sources = [ROOT / "engine" / ("dispatch." + ext) for ext in ("cpp", "h")]
    if not target.exists() or any(
        p.stat().st_mtime > target.stat().st_mtime for p in sources
    ):
        compiler = shutil.which("g++") or shutil.which("clang++")
        if not compiler:
            raise RuntimeError(
                "Native mode needs g++ or clang++. Open index.html to run without a compiler."
            )
        flags = ["-std=c++17", "-O2", "-shared"]
        if os.name != "nt":
            flags.append("-fPIC")
        subprocess.run(
            [compiler, *flags, str(sources[0]), "-o", str(target)], check=True
        )
    return target


def index(n, items, field):
    if type(n) is not int or n < 0 or n >= len(items):
        raise ValueError(
            f"Invalid {field}. Expected an integer from 0 to {len(items) - 1}."
        )
    return n


def validate(body):
    if not isinstance(body, dict) or set(body) - {
        "rides",
        "scenario",
        "closed",
        "offline",
        "max_pickup_s",
    }:
        raise ValueError("Expected a dispatch request object with documented fields.")
    scenario = index(body.get("scenario", 0), CITY["profiles"], "scenario")
    limit = body.get("max_pickup_s", 86400)
    if type(limit) is not int or not 0 <= limit <= 86400:
        raise ValueError("max_pickup_s must be an integer between 0 and 86400.")
    filters = []
    for name, table in (("closed", "roads"), ("offline", "drivers")):
        values = body.get(name, [])
        if not isinstance(values, list):
            raise TypeError(f"{name} must be an array.")
        filters.append({index(n, CITY[table], name) for n in values})
    rides = body.get("rides")
    if not isinstance(rides, list) or not 1 <= len(rides) <= 32:
        raise ValueError("Supply 1 to 32 rides.")
    parsed = []
    for r in rides:
        if not isinstance(r, dict) or set(r) - {"pickup", "drop", "vehicle", "mode"}:
            raise ValueError("Unexpected ride fields.")
        a = index(r.get("pickup"), CITY["places"], "pickup")
        b = index(r.get("drop"), CITY["places"], "drop")
        kind = index(r.get("vehicle", 0), CITY["vehicles"], "vehicle")
        mode = index(r.get("mode", 0), [0, 1], "mode")
        if a == b:
            raise ValueError("Pickup and destination must be different.")
        parsed.append((a, b, kind, mode))
    return parsed, scenario, limit, *filters


class Native:
    def __init__(self, path=None):
        self.core = ctypes.CDLL(str(path or build_native()))
        for key, size in {
            "reset_graph": 1,
            "add_arc": 5,
            "route_from": 2,
            "seconds_to": 1,
            "metres_to": 1,
            "previous": 1,
            "via_road": 1,
            "reset_jobs": 2,
            "set_cost": 3,
            "assign_jobs": 1,
            "driver_for": 1,
        }.items():
            fn = getattr(self.core, key)
            fn.argtypes = [ctypes.c_int] * size
            fn.restype = ctypes.c_int

    def load_graph(self, scenario, closed):
        c = self.core
        if not c.reset_graph(len(CITY["places"])):
            raise RuntimeError("Map exceeds vertex capacity.")
        for i, (a, b, minutes, metres, load) in enumerate(CITY["roads"]):
            if i in closed:
                continue
            for start, end, direction in ((a, b, 28), (b, a, 18)):
                pct = [100, 100 + load * direction, 120 + load * 8][scenario]
                if not c.add_arc(
                    start, end, (minutes * 60 * pct + 50) // 100, metres, i
                ):
                    raise RuntimeError("Invalid road record.")

    def path(self, destination):
        c = self.core
        seconds = c.seconds_to(destination)
        if seconds < 0:
            return None
        nodes = [destination]
        while (v := c.previous(nodes[-1])) != -1:
            nodes.append(v)
        return {
            "seconds": seconds,
            "metres": c.metres_to(destination),
            "nodes": nodes[::-1],
        }

    def plan(self, body):
        """Stateless quote. One search per unique origin and criterion, reused across riders."""
        rides, profile, limit, closed, offline = validate(body)
        fleet = CITY["drivers"]
        with _LOCK:
            self.load_graph(profile, closed)
            c = self.core
            if not c.reset_jobs(len(rides), len(fleet)):
                raise RuntimeError("Job table exceeds engine capacity.")
            paths = {}

            def route(start, end, mode=0):
                if (start, mode) not in paths:
                    if not c.route_from(start, mode):
                        raise RuntimeError("Invalid search origin.")
                    paths[start, mode] = [
                        self.path(i) for i in range(len(CITY["places"]))
                    ]
                return paths[start, mode][end]

            results = []
            for i, (a, b, kind, mode) in enumerate(rides):
                trip = route(a, b, mode)
                results.append({"trip": trip, "driver": None, "pickup": None})
                if not trip:
                    continue
                for j, (_, at, vehicle, *_) in enumerate(fleet):
                    if vehicle != kind or j in offline:
                        continue
                    p = route(at, a)
                    if (
                        p
                        and p["seconds"] <= limit
                        and not c.set_cost(i, j, p["seconds"])
                    ):
                        raise RuntimeError("Invalid cost.")
            report = {}
            for optimal, key in ((0, "greedy"), (1, "optimized")):
                served = c.assign_jobs(optimal)
                picks = [c.driver_for(i) for i in range(len(rides))]
                wait = 0
                for i, j in enumerate(picks):
                    if j < 0:
                        continue
                    pickup = route(fleet[j][1], rides[i][0])
                    wait += pickup["seconds"]
                    if optimal:
                        results[i].update({"driver": j, "pickup": pickup})
                report[key] = {
                    "served": served,
                    "total_pickup_s": wait,
                    "driver_ids": picks,
                }
            report["rides"] = results
            return report
