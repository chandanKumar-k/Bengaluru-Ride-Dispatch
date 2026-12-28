// The engine owns its Wasm instance. Tree snapshots survive subsequent searches.
function dispatchEngine(core, city) {
  const { places, roads, drivers, vehicles } = city
  let cached = new Map(),
    key = ''
  function setup(profile = 0, closures = []) {
    const next = profile + '/' + [...closures].sort((a, b) => a - b).join(',')
    if (key === next) return
    key = ''
    cached.clear()
    if (!core.reset_graph(places.length)) throw Error('Map size is invalid')
    roads.forEach(([a, b, min, metres, load], id) => {
      if (closures.includes(id)) return
      // In rush hour one direction on a corridor is slower than the reverse.
      for (const [from, to] of [
        [a, b],
        [b, a],
      ]) {
        const pct =
          profile === 1
            ? 100 + load * (from === a ? 28 : 18)
            : profile === 2
              ? 120 + load * 8
              : 100
        if (
          !core.add_arc(
            from,
            to,
            Math.round((min * 60 * pct) / 100),
            metres,
            id,
          )
        )
          throw Error('Invalid road ' + id)
      }
    })
    key = next
  }
  function route(from, to, mode = 0) {
    if (
      !Number.isInteger(from) ||
      !places[from] ||
      !Number.isInteger(to) ||
      !places[to] ||
      ![0, 1].includes(mode)
    )
      return null
    const k = from * 2 + mode
    if (!cached.has(k)) {
      if (!core.route_from(from, mode)) return null
      cached.set(
        k,
        places.map((_, i) => ({
          time: core.seconds_to(i),
          length: core.metres_to(i),
          prev: core.previous(i),
          road: core.via_road(i),
        })),
      )
    }
    const tree = cached.get(k)
    if (tree[to].time < 0) return null
    const nodes = [to],
      legs = [],
      weights = []
    for (let x = to; x !== from; x = tree[x].prev) {
      legs.push(tree[x].road)
      weights.push(tree[x].time - tree[tree[x].prev].time)
      nodes.push(tree[x].prev)
    }
    return {
      time: tree[to].time,
      metres: tree[to].length,
      nodes: nodes.reverse(),
      legs: legs.reverse(),
      weights: weights.reverse(),
    }
  }
  function fare(path, kind) {
    if (!path) return null
    const [, , base, km, minute] = vehicles[kind]
    return Math.round(
      base + (km * path.metres) / 1000 + (minute * path.time) / 60,
    )
  }
  function plan(requests, fleet, optimal = true) {
    if (!core.reset_jobs(requests.length, drivers.length))
      throw Error('Batch size outside engine limits')
    const rows = requests.map(
      ({ a, b, kind, mode = 0, maxWait = 86400 }, i) => {
        const trip = a === b ? null : route(a, b, mode)
        const candidates = []
        if (trip)
          fleet.forEach(({ at, active, busy }, j) => {
            if (!active || busy || drivers[j][2] !== kind) return
            const pickup = route(at, a)
            if (!pickup || pickup.time > maxWait) return
            if (!core.set_cost(i, j, pickup.time))
              throw Error('Invalid pickup time')
            candidates.push({ driver: j, pickup })
          })
        candidates.sort(
          (a, b) => a.pickup.time - b.pickup.time || a.driver - b.driver,
        )
        return { trip, candidates, price: fare(trip, kind) }
      },
    )
    const count = core.assign_jobs(+optimal)
    let wait = 0
    rows.forEach((r, i) => {
      r.chosen = r.candidates.find((x) => x.driver === core.driver_for(i))
      if (r.chosen) wait += r.chosen.pickup.time
    })
    return { count, wait, rows }
  }
  setup()
  return { setup, route, fare, plan }
}
if (typeof module !== 'undefined') module.exports = dispatchEngine
