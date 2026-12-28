// Some embedded previews disable WebAssembly. This independent implementation
// supports the small, six-request UI using a dense Dijkstra scan and subset DP.
// It also serves as a reference implementation for the cross-engine tests.
function compatibilityCore() {
  let graph, paths, costs, picks
  const isBetter = (a, b) => a[0] < b[0] || (a[0] === b[0] && a[1] < b[1])
  function route_from(start, mode) {
    const done = new Set()
    paths = graph.map(() => ({ key: [Infinity, Infinity], prev: -1, road: -1 }))
    paths[start].key = [0, 0]
    while (true) {
      let node = -1
      for (let i = 0; i < graph.length; i++) {
        if (done.has(i) || !Number.isFinite(paths[i].key[0])) continue
        if (node < 0 || isBetter(paths[i].key, paths[node].key)) node = i
      }
      if (node < 0) break
      done.add(node)
      for (const [end, time, metres, road] of graph[node]) {
        const key = [time, metres].map((v, i) => v + paths[node].key[i])
        if (
          isBetter(
            mode ? [key[1], key[0]] : key,
            mode ? [paths[end].key[1], paths[end].key[0]] : paths[end].key,
          )
        )
          paths[end] = { key, prev: node, road }
      }
    }
    return 1
  }
  function assign_jobs(optimal) {
    picks = costs.map(() => -1)
    if (!optimal) {
      costs.forEach((row, i) => {
        let best = Infinity
        row.forEach((t, j) => {
          if (t < best && !picks.includes(j)) {
            picks[i] = j
            best = t
          }
        })
      })
    } else {
      // For each processed prefix of drivers, keep the cheapest assignment
      // for every subset of riders. Descending masks prevent driver reuse.
      const dp = new Array(1 << costs.length)
      dp[0] = { count: 0, total: 0, picks }
      for (let j = 0; j < costs[0].length; j++) {
        for (let mask = dp.length - 1; mask >= 0; mask--) {
          const old = dp[mask]
          if (!old) continue
          for (let i = 0; i < costs.length; i++) {
            const next = mask | (1 << i)
            if (mask === next || !Number.isFinite(costs[i][j])) continue
            const total = old.total + costs[i][j]
            if (!dp[next] || total < dp[next].total) {
              const ids = old.picks.slice()
              ids[i] = j
              dp[next] = { count: old.count + 1, total, picks: ids }
            }
          }
        }
      }
      const best = dp.reduce((a, b) =>
        b.count > a.count || (b.count === a.count && b.total < a.total) ? b : a,
      )
      picks = best.picks
    }
    return picks.filter((j) => j >= 0).length
  }
  const read = (i, k) =>
    Number.isFinite(paths[i].key[k]) ? paths[i].key[k] : -1
  return {
    reset_graph(n) {
      graph = Array.from({ length: n }, () => [])
      return 1
    },
    add_arc(a, b, t, m, id) {
      graph[a].push([b, t, m, id])
      return 1
    },
    route_from,
    seconds_to: (i) => read(i, 0),
    metres_to: (i) => read(i, 1),
    previous: (i) => paths[i].prev,
    via_road: (i) => paths[i].road,
    reset_jobs(r, d) {
      if (r < 1 || r > 6) return 0
      costs = Array.from({ length: r }, () => Array(d).fill(Infinity))
      return 1
    },
    set_cost(i, j, t) {
      costs[i][j] = t
      return 1
    },
    assign_jobs,
    driver_for: (i) => picks[i],
  }
}
if (typeof module !== 'undefined') module.exports = compatibilityCore
