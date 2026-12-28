// Conversation state is separate from the dispatch form. Only an explicit
// preview button can copy a suggestion into that form.
function rideAdvisor(city, engine, lookup = rideGuide()) {
  const { places, drivers, vehicles, profiles } = city
  const name = (i) => places[i][0]
  const clean = (s) =>
    s
      .toLowerCase()
      .replace(/['’]/g, '')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim()
  const aliases = new Map(places.map(([s], i) => [clean(s), i]))
  for (const [i, names] of Object.entries({
    0: 'pes|pesu|pes university|pes university ec campus|pes ec|pesu ec|pesu e city|pesu electronic city',
    1: 'e city|electronic city phase 1|ecity|electronics city',
    3: 'silkboard|central silk board',
    4: 'hsr',
    5: 'kormangala|koramangla',
    6: 'kempegowda bus station',
    7: 'indira nagar',
    8: 'jaya nagar',
    9: 'bsk',
    10: 'lal bagh',
    12: 'btm',
    13: 'j p nagar|jpnagar',
    15: 'm g road|mg rd|mahatma gandhi road',
    18: 'shivaji nagar',
    21: 'malleswaram',
    22: 'rajaji nagar',
    23: 'vijaya nagar',
    26: 'marathalli',
    27: 'white field',
    28: 'kr puram|k r puram|krpuram',
    30: 'yeshwanthpur|yeshwantpur|yesvantpur',
    31: 'bannerghatta rd',
  }))
    for (const alias of names.split('|')) aliases.set(alias, Number(i))
  const stops = new RegExp(
    '\\b(' +
      [...aliases.keys()].sort((a, b) => b.length - a.length).join('|') +
      ')\\b',
    'g',
  )
  const mins = (t) => Math.max(0, Math.ceil(t / 60)) + ' min'
  const distance = (t) => (t.metres / 1000).toFixed(1) + ' km'
  const rideName = (t) => name(t.a) + ' → ' + name(t.b)
  const label = (t) => 'BLR-' + String(t.id).padStart(3, '0')
  const tip = ['Compare cars', 'Who’s nearest?', 'Compare routes']
  const starters = [
    'How do I book?',
    'Fare breakdown',
    'Compare routes',
    'My trip status',
  ]
  const say = (text, chips = tip, view, preview) => ({
    text,
    chips,
    view,
    preview,
  })
  let last, pending, tracking, form, lastTopic
  function reset() {
    last = pending = tracking = form = lastTopic = null
  }
  function status(t, state) {
    tracking = t.id
    const left = t.start + t.pickup.time - state.clock
    const info =
      t.status === 'cancelled'
        ? 'Cancelled. No fare was collected.'
        : t.status === 'completed'
          ? 'Completed. Simulated fare ₹' + t.price + '.'
          : (left > 0
              ? 'Heading to pickup. ' + mins(left) + ' until pickup.'
              : 'Passenger on board.') +
            ' ' +
            mins(t.end - state.clock) +
            ' until drop-off. Booked fare ₹' +
            t.price +
            '.'
    return say(
      `${label(t)} · ${rideName(t)}\n${drivers[t.driver][0]} · ${vehicles[t.kind][0]}\n${info}`,
      t.status === 'active'
        ? ['Trip status', 'How do I cancel?', 'Speed up the simulation']
        : ['Show my stats', 'How do I book?'],
      'Trips',
    )
  }
  function answer(
    raw,
    { state, request, chosen = -1, queue = [], batch = false, spotlight },
  ) {
    let q = clean(raw).replace(/\braining\b/g, 'rain')
    const has = (r) => r.test(q)
    if (
      has(
        /^(why|how so|why is that|tell me more|explain|explain more|why so|why is it so|how come|why though)$/,
      ) &&
      lastTopic
    ) {
      q = lastTopic
    }
    const match = Array.from(q.matchAll(stops))
    const ids = match.map((m) => aliases.get(m[0]))
    engine.setup(state.traffic, state.closed)
    const signature = JSON.stringify(request)
    if (form !== signature) {
      last = pending = null
      form = signature
    }
    if (
      has(
        /^(hey|hello|hi|hii|yo|good morning|good evening|help|who are you|what is your name|whats your name|what can you do|what can i ask|tell me about yourself|what do you do|what is your purpose|help me|i have a doubt|can you help me|how to use milo|how (will|can) (you|u) help( me)?)( milo| bro| there)?$/,
      )
    )
      return say(
        'Hi! I’m Milo. I can estimate a ride, compare routes or explain the controls. Try “PESU to Silk Board” or ask about the ride on screen.',
        starters,
      )
    if (
      has(/^(thanks|ty|thank you|thx|awesome|ok|okay|cool|great|bye)\b/) &&
      q.split(' ').length <= 3
    )
      return say(
        'Anytime! I’m here if you want to check another ride.',
        starters,
      )
    if (
      has(
        /\b(are you (an )?ai|are you (a )?bot|are you (a )?human|chatgpt|are you real|powered by)\b/,
      )
    )
      return say(
        'I’m Milo, the guide built into Bengaluru-Ride-Dispatch. I use the simulator for trip answers and a local help index for app questions. Optional AI mode can also use a language model on your computer.',
        starters,
      )
    if (
      has(
        /\b(which app is this|what is (this$|this app|bengaluru ride dispatch|ridedispatch|ride dispatch)|how (does|do) (this|the simulation|it|bengaluru ride dispatch|ridedispatch|ride dispatch) work|this project|features|how to use (it|this|application))\b/,
      )
    )
      return say(
        'Bengaluru-Ride-Dispatch lets you test a cab service on a simulated map of Bengaluru. Plan a trip, compare prices, dispatch a driver and track the ride in Trips. You can also change traffic or assign several cabs together.',
        ['How do I book?', 'Compare batch', 'How do I change traffic?'],
        'Dispatch',
      )
    if (
      has(/\b(change|edit|set|switch|choose|select)\b/) &&
      !ids.length &&
      has(/\b(route|pickup|destination|drop off|vehicle|car type)\b/)
    )
      return say(
        'In Dispatch, select the pickup or drop-off to search for a landmark. Tap a vehicle below them. Open Route details to switch between Fastest and Shortest. Changes apply to new rides.',
        ['Compare routes', 'Compare cars'],
        'Dispatch',
      )
    if (
      has(/\b(how|why|what)\b/) &&
      has(/\b(drivers?|cab)\b/) &&
      has(
        /\b(assign|match|find|decide|decided|selected|offline|busy|assigned|picked|chosen|matched|choose|chooses)\b/,
      ) &&
      !has(/\b(change|another|different|pick my|choose my)\b/)
    )
      return say(
        'The planner checks who is on duty, free, driving the right vehicle and connected to your pickup. It compares travel time along open roads, so the closest car on the map can still be slower.',
        ['Who’s nearest?', 'Compare cars', 'Fleet availability'],
        'Fleet',
      )
    if (
      has(/\b(cancel|cancelled|canceled|cancellation)\b/) &&
      !has(/\b(how many|stats|status)\b/)
    )
      return say(
        lookup('cancel').text,
        ['My trip status', 'Show my stats'],
        'Trips',
      )
    if (
      has(
        /\b(book|dispatch|need|request)\b.*\b([2-9]|two|three|four|five|six|several|multiple) (cars|cabs|rides|taxis)\b/,
      )
    )
      return say(
        lookup('how do i use batch mode').text,
        ['Compare batch'],
        'Dispatch',
      )
    const help = lookup(
      q === 'cpp' || raw.toLowerCase().includes('c++') ? raw : q,
    )
    const guide = () =>
      say(
        help.text,
        starters.filter((s) => clean(s) !== q).slice(0, 3),
        help.view,
      )
    // Similarity is a ranking hint. Require a matching intent before giving
    // instructions, especially when the user asks for a live estimate.
    const topics = {
      privacy:
        /\b(private|privacy|internet|messages|information|chat|stored|data|offline mode)\b/,
      export: /\b(download|csv|export|excel|spreadsheet|receipts)\b/,
      save: /\b(reload|disappear|storage|progress|save)\b/,
      theme: /\b(dark|daylight|light|appearance|theme|night)\b/,
      built: /\b(tech|stack|built|wasm|webassembly|technology|cpp)\b/,
      close: /\b(close|closure|closures|reopen|block|diversion|remove)\b/,
      change: /\b(choose|select|another|change|switch|different)\b/,
      weather: /\b(change|set|switch|turn on|simulate|simulating|enable)\b/,
      routing:
        /\b(route|routes|routing|dijkstra|dijkstras|algorithm|graph|path)\b/,
      reset: /\b(reset|clear|delete|erase|restart|again)\b/,
      book: /\b(booking|book|order|first|get started|start|app|dispatch|request)\b/,
      fleet: /\b(manage|disable|enable|change|put|take|set)\b/,
      batch: /\b(add|load|use|book|multiple|mode|sample)\b/,
      time: /\b(pause|skip|speed|car|timer|clock|forward|moving|resume|playback)\b/,
      locations: /\b(supported|areas)\b/,
      payment:
        /\b(cash|upi|payment|pay|gps|real|live traffic|actual|location)\b/,
      map: /\b(line|pin|pins|dashed|dotted|colour|colors|green|zoom|legend|map)\b/,
    }
    if (
      help &&
      (!topics[help.key] || has(topics[help.key])) &&
      !has(
        /\b(compare|nearest|optimal|greedy|how many|status|closed roads)\b/,
      ) &&
      !(ids.length && help.key === 'book')
    )
      return guide()
    if (
      has(/\b(places|locations|landmarks|stops)\b/) &&
      !ids.length &&
      !has(/\b(route|via)\b/)
    )
      return say(
        'Here are the ' +
          places.length +
          ' supported stops.\n' +
          places.map((p) => p[0]).join(' · '),
        ['PESU to MG Road', 'HSR to Whitefield'],
        'Dispatch',
      )
    const tid = q.match(/\b(?:blr|trip|ride) *(\d+)\b/)
    const active = state.trips.filter((t) => t.status === 'active')
    const wantQuote = has(
      /\b(estimate|how much|fare|price|cost|cheaper|expensive|charge)\b/,
    )
    if (
      !ids.length &&
      (tid ||
        (!(wantQuote && !active.length) &&
          has(
            /\b(status|track|tracking|remaining|left|my ride|my trip|my cab|where is my driver|where is the driver|my booking|my taxi|my driver|arrive|arriving|when will i reach)\b/,
          )) ||
        (tracking &&
          has(
            /^(and )?(what about now|how long|eta|where is he|where is she|now)$/,
          )))
    ) {
      const trip = tid
        ? state.trips.find((t) => t.id === Number(tid[1]))
        : active.find((t) => t.id === (spotlight ?? tracking)) ||
          active[0] ||
          state.trips.find((t) => t.id === tracking) ||
          state.trips[0]
      if (!trip)
        return say(
          tid
            ? 'I couldn’t find that ride in this browser. Check the ID in Trips.'
            : 'No rides yet. Pick a route and press Dispatch ride. I can then check the driver, pickup and time remaining.',
          ['How do I book?', 'Estimate fare'],
          tid ? 'Trips' : 'Dispatch',
        )
      lastTopic = 'trip status'
      return status(trip, state)
    }
    if (
      !ids.length &&
      has(
        /\b(stats|spend|spent|analytics|earnings|revenue|how many rides|total trips|how many trips|summary|my history)\b/,
      )
    ) {
      const done = state.trips.filter((t) => t.status === 'completed')
      return say(
        `${done.length} completed · ${active.length} active · ${state.trips.length - done.length - active.length} cancelled.\nTotal simulated fares are ₹${done.reduce((n, t) => n + t.price, 0)} from completed rides only.`,
        ['Export CSV', 'My trip status'],
        'Analytics',
      )
    }
    if (
      has(
        /\b(batch|optimizer|optimized|optimised|optimal|greedy|nearest first|matching algorithm)\b/,
      )
    ) {
      lastTopic = 'how do i use batch mode'
      const current = batch && queue.length
      const jobs = current
        ? queue
        : [
            [8, 7],
            [13, 15],
            [0, 5],
          ].map(([a, b]) => ({ a, b, kind: 0, mode: 0 }))
      const calc = (optimal) => {
        const p = engine.plan(jobs, state.fleet, optimal)
        return `${p.count}/${jobs.length} matched · ${mins(p.wait)} total wait`
      }
      return say(
        `${current ? 'Your batch' : 'Sample batch'} with the current fleet\nNearest first   ${calc(false)}\nOptimized   ${calc(true)}\n\nNearest first picks one driver at a time. The optimizer considers all rides together, serves as many as possible, then minimizes total pickup time.`,
        ['How do I use batch mode?', 'Fleet availability'],
        'Dispatch',
      )
    }
    if (
      !ids.length &&
      has(
        /\b(fleet|off duty|drivers are free|available drivers|drivers available|how many drivers|how many cars|how many cabs|cars available)\b/,
      )
    ) {
      const free = (i) =>
        state.fleet.filter((d, j) => d.active && !d.busy && drivers[j][2] === i)
          .length
      const busy = state.fleet.filter((f) => f.busy).length
      const online = state.fleet.filter((f) => f.active && !f.busy).length
      return say(
        `${online} of ${drivers.length} drivers available. ${busy} busy, ${drivers.length - busy - online} off duty.\n${vehicles.map(([v], i) => v + ' ' + free(i)).join('  ·  ')}`,
        ['Who’s nearest?', 'Manage fleet'],
        'Fleet',
      )
    }
    if (
      has(/\b(roads closed|closed roads|how many closures|blocked roads)\b/)
    ) {
      return say(
        state.closed.length
          ? state.closed
              .map((id) => city.roads[id].slice(0, 2).map(name).join(' ↔ '))
              .join('\n')
          : 'All ' + city.roads.length + ' roads are open.',
        ['How do I close a road?', 'Compare routes'],
      )
    }
    // A missing endpoint asks for clarification. Never quote an unrelated default ride.
    const unknown = () =>
      say(
        'I can only route between the 32 landmarks on this map. Try “Jayanagar to Indiranagar” or pick a stop in Dispatch.',
        ['List landmarks', 'PESU to Silk Board'],
        'Dispatch',
      )
    if (ids.length > 2)
      return say(
        'I can price one pickup and one destination at a time. Which two stops should I use?',
        ['How do I use batch mode?'],
      )
    if (
      has(
        /\b(airport|bengaluru international|mysore|mysuru|chennai|mumbai|delhi)\b/,
      )
    )
      return unknown()
    const model = vehicles.findIndex(([v]) =>
      q.split(' ').includes(v.toLowerCase()),
    )
    const size = q.match(
      /\b(\d+) *(people|passengers|seats|riders|persons|friends)\b/,
    )
    const quoting = has(
      /\b(costs?|fares?|breakdown|expensive|price|cheaper|cheapest|cheap|affordable|budget|much|money|charge|charged|pricing|calculated|rupees|estimate|distance|duration|eta|long|far|minutes|time|pickup|dropoff|destination|closest|nearest|driver|wait|arrive|fastest|faster|shortest|shorter|quickest|path|route|routes|via|compare|cars|vehicles|cab|ride|costly|drivers|reverse|return|swap|traffic|rainy|rain|rains|rush|normal|seats|xl|sedan|mini)\b/,
    )
    if (!ids.length && !size && !quoting) {
      if (
        pending ||
        has(/\bfrom .+ to \w+|^(?!how |need |want |where )\w+ to \w+/)
      )
        return unknown()
      return null
    }
    if (
      !ids.length &&
      has(/\bfrom .+ to \w+|^\w+ to \w+$/) &&
      !has(/^(how|want|need) to/)
    )
      return unknown()
    const r = { ...(pending?.r || last || request) }
    if (has(/\b(current|on screen|selected route|current route|reset route)\b/))
      Object.assign(r, request)
    if (model >= 0) r.kind = model
    if (size) {
      if (+size[1] > 6 || +size[1] < 1)
        return say(
          'One car can carry 1–6 riders. For larger groups, split the party into separate requests in Batch mode.',
          ['How do I use batch mode?'],
        )
      r.kind = +size[1] > 4 ? 2 : 0
    }
    const compareRoutes = has(
      /\b(routes|paths|fastest .*shortest|shortest .*fastest)\b/,
    )
    if (!compareRoutes) {
      if (has(/\b(shortest|shorter|least distance)\b/)) r.mode = 1
      if (has(/\b(fastest|faster|quickest)\b/)) r.mode = 0
    }
    if (ids.length === 2) {
      ;[r.a, r.b] = ids
      if (
        /\bto $/.test(q.slice(0, match[0].index)) &&
        q.slice(match[0].index, match[1].index).includes(' from ')
      )
        [r.a, r.b] = [r.b, r.a]
    } else if (ids.length === 1) {
      const before = q.slice(0, match[0].index),
        after = q.slice(match[0].index + match[0][0].length)
      if (
        /\bfrom .+ to $/.test(before) ||
        /^ to .+/.test(after) ||
        (/\bto $/.test(before) &&
          !/^(|.*\b(?:fare|price|cost|ride|cab|go|take me|travel|drive|route|trip|going|change|destination|drop|drop off|how much|how long|how far|what about|get|reach|directions|distance|time|heading|head|way|pickup|from|from here) )to $/.test(
            before,
          ))
      )
        return unknown()
      const from = /\b(from|starting at|pickup|pick me up at) $/.test(before)
      const to = /\b(to|destination|drop|towards|reach|going to) $/.test(before)
      const field = from ? 'a' : to ? 'b' : pending?.missing || 'a'
      r[field] = ids[0]
      if (
        (!pending || pending.missing !== field) &&
        !(last && has(/\b(instead|change|what about|switch|replace)\b/))
      ) {
        const missing = field === 'a' ? 'b' : 'a'
        pending = { r, missing }
        return say(
          field === 'a'
            ? `Starting at ${name(r.a)}. Where are you heading?`
            : `Going to ${name(r.b)}. Where should I pick you up?`,
          ['Silk Board', 'Koramangala', 'Indiranagar'].filter(
            (s) => s !== name(ids[0]),
          ),
        )
      }
    } else if (pending) {
      pending.r = r
      return say(
        'Which landmark should I use for the ' +
          (pending.missing === 'a' ? 'pickup' : 'destination') +
          '?',
        ['PESU', 'MG Road', 'Indiranagar'],
      )
    }
    pending = null
    if (has(/\b(reverse|swap|return|other way)\b/)) [r.a, r.b] = [r.b, r.a]
    if (r.a === r.b)
      return say(
        'Both stops are ' +
          name(r.a) +
          '. Pick a different destination for a ride.',
        ['List landmarks'],
        'Dispatch',
      )
    tracking = null
    last = r
    const title = rideName(r)
    const { trip, price, candidates } = engine.plan([r], state.fleet).rows[0]
    if (!trip)
      return say(
        `${title} has no open path. Try reopening a road in Closures, or choose another stop.`,
        ['How do I reopen roads?', 'Closed roads'],
      )
    const vehicle = vehicles[r.kind],
      v = vehicle[0]
    const quote = (text, options = tip) =>
      say(`${title}\n${text}`, options, null, r)
    const manual =
      r.a === request.a &&
      r.kind === request.kind &&
      candidates.find((c) => c.driver === chosen)
    const nearest = candidates[0]
    const describe = (c) => {
      const d = drivers[c.driver]
      return `${d[0]} · ${d[4]} · ★ ${d[3]}\n${c.pickup.time ? mins(c.pickup.time) + ' to pickup from ' + name(state.fleet[c.driver].at) : 'Already at pickup'}`
    }
    const missing = `No available ${v} can reach you. Check Fleet or try another car.`
    lastTopic = 'fare breakdown'
    if (
      has(/\b(why|explain|how|difference)\b/) &&
      has(/\b(fastest|shortest|slower|longer)\b/)
    ) {
      lastTopic = 'compare routes'
      return quote(
        'Shortest minimizes kilometres. Fastest minimizes time. A shorter road can be slower, and the fare includes both minutes and kilometres. Try Compare routes to see the difference.',
        ['Compare routes', 'Fare breakdown'],
      )
    }
    if (compareRoutes) {
      lastTopic = 'why is shortest slower'
      return quote(
        ['Fastest', 'Shortest']
          .map((n, i) => {
            const p = engine.route(r.a, r.b, i)
            return `${n}   ${mins(p.time)} · ${distance(p)} · ₹${engine.fare(p, r.kind)}`
          })
          .join('\n') +
          `\n${v} in ${profiles[state.traffic].toLowerCase()} traffic. Pickup time is separate.`,
        ['Fastest route', 'Shortest route', 'Compare traffic'],
      )
    }
    if (has(/\b(rain|rains|rainy|weather|rush|traffic|normal)\b/)) {
      lastTopic = 'compare routes'
      try {
        const lines = profiles.map((p, i) => {
          engine.setup(i, state.closed)
          const path = engine.route(r.a, r.b, r.mode)
          return `${p}   ${mins(path.time)} · ₹${engine.fare(path, r.kind)}`
        })
        return quote(
          `${v} · ${r.mode ? 'shortest' : 'fastest'} route\n${lines.join('\n')}\nYour map stays on ${profiles[state.traffic]}. Change the traffic menu to try another scenario.`,
          ['Compare cars', 'Compare routes'],
        )
      } finally {
        engine.setup(state.traffic, state.closed)
      }
    }
    if (
      has(
        /\b(cheaper|cheapest|cheap|budget|compare|affordable|options|cars|vehicles|vs|seats|capacity)\b/,
      ) &&
      !size
    ) {
      const lines = vehicles.map(([car, n], i) => {
        const best = engine.plan([{ ...r, kind: i }], state.fleet).rows[0]
          .chosen
        return `${car} · ${n} seats · ₹${engine.fare(trip, i)} · ${best ? (best.pickup.time ? mins(best.pickup.time) + ' wait' : 'here') : 'unavailable'}`
      })
      return quote(
        lines.join('\n') + '\nWait estimates use the nearest available driver.',
        ['Mini', 'Sedan', 'XL'],
      )
    }
    if (
      has(
        /\b(closest|nearest|drivers?|pickup|wait|available|availability|who)\b/,
      ) &&
      !size
    ) {
      lastTopic = 'how do you find a driver'
      return quote(
        nearest
          ? `Nearest ${v} of ${candidates.length} available\n${describe(nearest)}.${manual && manual.driver !== nearest.driver ? '\nYour selected driver is ' + drivers[chosen][0] + '.' : ''}`
          : missing,
        ['Compare cars', 'Estimate fare', 'Manage fleet'],
      )
    }
    if (has(/\b(why|taking|slow)\b/) && has(/\b(long|time|slow|delay)\b/)) {
      return quote(
        `The ride takes ${mins(trip.time)} in ${profiles[state.traffic].toLowerCase()} traffic, plus pickup time. ${state.closed.length ? 'Closed roads can cause detours. ' : ''}${r.mode ? 'Try Fastest to minimize the time on the road.' : 'This is the fastest open route for these conditions.'}`,
        ['Compare traffic', 'Fastest route'],
      )
    }
    if (
      has(
        /\b(breakdown|charged|calculate|calculated|pricing|formula|expensive|costly|costs|per km)\b/,
      ) ||
      (wantQuote && has(/\b(how is|why|explain|work|how do)\b/))
    ) {
      const [, , base, km, minute] = vehicle
      return quote(
        `${v} · ₹${price}\n₹${base} base + ₹${((trip.metres * km) / 1000).toFixed(2)} for distance + ₹${((trip.time * minute) / 60).toFixed(2)} for time.\nRates are ₹${km}/km and ₹${minute}/min. We round the total once. Pickup is free.`,
        ['Compare cars', 'Compare traffic', 'What about an XL?'],
      )
    }
    const selected = manual || nearest
    const path = has(/\b(via|route|path|fastest|shortest|directions)\b/)
      ? '\n' + trip.nodes.map(name).join(' → ')
      : ''
    return quote(
      `${has(/\b(book|dispatch|send)\b/) ? 'Preview only. Start the ride in Dispatch.\n' : ''}${v} · ${vehicle[1]} seats · ₹${price}\n${distance(trip)} · ${mins(trip.time)} ride · ${r.mode ? 'shortest' : 'fastest'}${path}\n${selected ? (selected.pickup.time ? drivers[selected.driver][0] + ' can reach you in ' + mins(selected.pickup.time) : drivers[selected.driver][0] + ' is at pickup') + '. ' + mins(selected.pickup.time + trip.time) + ' total.' : missing}`,
      ['Fare breakdown', 'Compare cars', 'Compare routes'],
    )
  }
  return { answer, reset }
}
if (typeof module !== 'undefined') module.exports = rideAdvisor
