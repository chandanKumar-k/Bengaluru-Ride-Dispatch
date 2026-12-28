const fs = require('node:fs')
const assert = require('node:assert/strict')
const city = require('../web/city.json')
const wasm = fs.readFileSync('web/dispatch.wasm')
const html = fs.readFileSync('index.html', 'utf8')
assert(html.includes(wasm.toString('base64')))
for (const source of ['app', 'engine', 'map', 'compat'])
  assert(html.includes(fs.readFileSync('web/' + source + '.js', 'utf8')))
const core = new WebAssembly.Instance(new WebAssembly.Module(wasm)).exports
const engine = require('../web/engine.js')(core, city)
const fallback = require('../web/engine.js')(
  require('../web/compat.js')(),
  city,
)
const path = (p) =>
  p ? { seconds: p.time, metres: p.metres, nodes: p.nodes } : null
function check(batch) {
  engine.setup(batch.scenario, batch.closed)
  const fleet = city.drivers.map(([, at], j) => ({
    at,
    active: !batch.offline.includes(j),
    busy: false,
  }))
  const reqs = batch.rides.map((x) => ({
    a: x.pickup,
    b: x.drop,
    kind: x.vehicle,
    mode: x.mode,
    maxWait: batch.max_pickup_s,
  }))
  const summary = (r) => ({
    served: r.count,
    total_pickup_s: r.wait,
    driver_ids: r.rows.map((row) => row.chosen?.driver ?? -1),
  })
  const g = engine.plan(reqs, fleet, false),
    o = engine.plan(reqs, fleet, true)
  if (reqs.length <= 6) {
    fallback.setup(batch.scenario, batch.closed)
    const refG = fallback.plan(reqs, fleet, false)
    const refO = fallback.plan(reqs, fleet)
    assert.deepEqual(summary(refG), summary(g))
    assert.deepEqual([refO.count, refO.wait], [o.count, o.wait])
    const ids = refO.rows.filter((r) => r.chosen).map((r) => r.chosen.driver)
    assert.equal(new Set(ids).size, refO.count)
    assert.deepEqual(
      refO.rows.map((r) => r.trip),
      o.rows.map((r) => r.trip),
    )
  }
  return {
    greedy: summary(g),
    optimized: summary(o),
    rides: o.rows.map((r) => ({
      driver: r.chosen?.driver ?? null,
      trip: path(r.trip),
      pickup: path(r.chosen?.pickup),
    })),
  }
}
process.stdout.write(
  JSON.stringify(JSON.parse(fs.readFileSync(0, 'utf8')).map(check)),
)
