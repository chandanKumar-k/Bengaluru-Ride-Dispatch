// Run against the shipped Wasm module. No browser, Ollama or npm install required.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const city = require('../web/city.json')
const wasm = new WebAssembly.Module(
  fs.readFileSync(require.resolve('../web/dispatch.wasm')),
)
const engine = require('../web/engine.js')(
  new WebAssembly.Instance(wasm).exports,
  city,
)
const guide = require('../web/guide.js')()
const bot = require('../web/advisor.js')(city, engine, guide)
const scene = {
  state: {
    fleet: city.drivers.map(([, at]) => ({ at, active: true, busy: 0 })),
    trips: [],
    traffic: 0,
    closed: [],
    clock: 0,
  },
  request: { a: 8, b: 7, kind: 0, mode: 0 },
  chosen: -1,
}
const { state } = scene
const ask = (q) => bot.answer(q, scene)
const check = (q, re) => assert.match(ask(q)?.text || '', re, q)
const original = JSON.stringify(scene)
check('How much?', /₹186/)
check('Why?', /₹38 base.*₹117.60.*₹30.00/)
check('Who’s nearest?', /Arjun Nair.*\n6 min/)
check('What about an XL?', /₹331/)
check('What if it rains?', /Normal.*\nRush hour.*\nRain/)
assert.equal(engine.route(8, 7).time, 1500)
check('Compare cars', /₹186.*\n.*₹246.*\n.*₹331/)
check('Compare routes', /25 min.*\n.*36 min/)
check('Why?', /Shortest minimizes/)
check('Compare batch', /61 min.*\n.*32 min/)
assert.equal(JSON.stringify(scene), original)
bot.reset()
check('How much from PESU?', /Where are you heading/)
check('MG Road', /PESU E-City Campus → MG Road.*\n.*₹333/)
check('How about XL', /₹585/)
check('Reverse', /MG Road → PESU/)
check('From Whitefield to the airport', /32 landmarks/)
check('London to Hebbal', /32 landmarks/)
check('Jayanagar to Jayanagar', /Both stops/)
check('Can I get to Koramangala?', /pick you up/)
check('HSR', /HSR Layout → Koramangala/)
check('What if it starts raining?', /Normal.*\nRush hour.*\nRain/)
check('Can I fit 7 people?', /1–6/)
check('Cab for 5 people', /XL/)
check('What is batch mode?', /Load sample/)
check('How to book?', /Dispatch ride/)
check('How can I cancel?', /Cancel ride/)
check('How does the algorithm find the shortest path?', /Dijkstra/)
check('How do I change my driver?', /driver card/)
check('Fleet availability', /14 of 14/)
check('List landmarks', /Whitefield/)
check('My trip status', /No rides yet/)
check('What is Bengaluru-Ride-Dispatch?', /simulated map/)
check('How is the fare calculated?', /base/)
check('How do I use light mode?', /sun or moon/)
check('Is this real?', /simulation/)
check('What does the dashed line mean?', /amber line/)
check('How can I export trips?', /CSV/)
assert.equal(ask('Write me a poem about the ocean'), null)
bot.reset()
state.fleet[0].active = false
check('Nearest driver', /Kavya Rao/)
state.fleet[0].active = true
scene.chosen = 1
check("Who's nearest?", /Arjun Nair.*\n.*\nYour selected driver is Kavya Rao/)
check('Estimate fare', /Kavya Rao/)
scene.chosen = -1
state.fleet.forEach((d) => (d.active = false))
check('Who’s nearest?', /No available Mini/)
state.fleet.forEach((d) => (d.active = true))
state.closed = city.roads.flatMap(([a, b], i) =>
  a === 0 || b === 0 ? [i] : [],
)
check('PESU to Koramangala', /no open path/)
state.closed = []
state.traffic = 1
const before = JSON.stringify(state)
check('Compare traffic', /map stays on Rush hour/)
assert.equal(JSON.stringify(state), before)
assert(engine.route(8, 7).time > 1500)
state.traffic = 0
scene.request.b = 6
check('Estimate fare', /Jayanagar → Majestic/)
state.trips = [
  {
    id: 1,
    status: 'active',
    start: 0,
    end: 1860,
    driver: 0,
    a: 8,
    b: 7,
    kind: 0,
    price: 186,
    pickup: { time: 360 },
  },
]
check('where is my cab?', /6 min until pickup/)
state.clock = 720
check('BLR-001', /Passenger on board.*19 min/)
check('Track BLR-922', /couldn’t find/)
state.trips[0].status = 'completed'
check('My trip status', /Completed.*₹186/)
check('Show my stats', /₹186/)
state.trips[0].status = 'cancelled'
check('My trip status', /Cancelled.*No fare/)
check('Show my stats', /₹0/)
// Every named pair must reach the same endpoints as the dispatch form.
bot.reset()
let count = 0
for (const [a, [src]] of city.places.entries())
  for (const [b, [dst]] of city.places.entries()) {
    if (a === b) continue
    const q = `${src} to ${dst}`
    const result = ask(q)
    assert.deepEqual(result.preview, { a, b, kind: 0, mode: 0 }, q)
    assert(result.text.includes('₹' + engine.fare(engine.route(a, b), 0)), q)
    count++
  }
console.log(`Milo conversations passed including ${count} landmark pairs.`)

// Model transport in isolation. Feed tiny arbitrary chunks through the same
// decoder and callback used to paint streaming replies in the chat bubble.
async function streamTest() {
  const read = require('../web/chat.js')
  function stream(data) {
    let i = 0
    const bytes = Buffer.from(data)
    return {
      ok: true,
      body: {
        getReader: () => ({
          read: async () =>
            i < bytes.length
              ? { value: bytes.subarray(i, ++i) }
              : { done: true },
          releaseLock() {},
        }),
      },
    }
  }
  const events = []
  const ok = stream('{"text":"Estimate "}\n{"text":"₹186"}\n{"done":true}\n')
  const value = await read(ok, (answer) => events.push(answer))
  assert.deepEqual(events, ['Estimate ', 'Estimate ₹186'])
  assert.equal(value, 'Estimate ₹186')
  await assert.rejects(
    read(stream('{"text":"unfinished"}\n'), () => {}),
    /stopped/,
  )
  await assert.rejects(
    read(stream('{"error":"offline"}\n'), () => {}),
    /unavailable/,
  )
  await assert.rejects(
    read({ ok: false }, () => {}),
    /unavailable/,
  )
}
streamTest().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
