"""Compare two matchers on identical synthetic inputs. Run with python -m tools.benchmark."""

import json
import random

from native import CITY, Native


def compare(seed=560100, batches=1000):
    rng = random.Random(seed)
    engine = Native()
    places = range(len(CITY["places"]))
    greedy = optimized = wins = 0
    for index in range(batches):
        vehicles = [0, 0, 0, 1, 1, 2]
        rng.shuffle(vehicles)
        rides = []
        for vehicle in vehicles:
            start, end = rng.sample(places, 2)
            rides.append({"pickup": start, "drop": end, "vehicle": vehicle})
        result = engine.plan({"scenario": index % 3, "rides": rides})
        first, best = result["greedy"], result["optimized"]
        if first["served"] != len(rides) or best["served"] != len(rides):
            raise AssertionError("Both matchers must serve all six requests.")
        a, b = first["total_pickup_s"], best["total_pickup_s"]
        if b > a:
            raise AssertionError(f"Optimizer lost on batch {index}.")
        wins += b < a
        greedy += a
        optimized += b
    return {
        "seed": seed,
        "batches": batches,
        "requests": batches * 6,
        "improved_batches": wins,
        "tied_batches": batches - wins,
        "greedy_total_pickup_seconds": greedy,
        "optimized_total_pickup_seconds": optimized,
        "greedy_mean_minutes_per_rider": round(greedy / (360 * batches), 2),
        "optimized_mean_minutes_per_rider": round(optimized / (360 * batches), 2),
        "reduction_percent": round(100 * (greedy - optimized) / greedy, 2),
    }


if __name__ == "__main__":
    print(json.dumps(compare(), indent=2))
