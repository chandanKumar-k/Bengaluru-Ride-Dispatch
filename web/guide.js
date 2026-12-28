// A small, local help index. Rank example questions by TF-IDF cosine similarity.
// Answers and example phrases are editable. No network or training step is needed.
function rideGuide() {
  const pages = [
    [
      'book',
      'book a ride | tell me about booking | where do i start | how do I use the app | order a taxi | start my first ride | how can i request a cab | how do i get started | dispatch a car | book uber | how do i book',
      'In Dispatch, choose a pickup and drop-off. Pick Mini, Sedan or XL, check the driver and price, then press Dispatch ride. You can follow the car in Trips.',
      'Dispatch',
    ],
    [
      'cancel',
      'cancel | can i cancel my cab | stop a ride | how do i end my trip | cancellation fee | refund',
      'Open Trips, select the active ride and choose Cancel ride. Confirm it there. The driver is released at the last landmark passed, and a cancelled ride adds ₹0 to simulated fares.',
      'Trips',
    ],
    [
      'map',
      'what do the colours mean | dotted line | broken orange line | dashed yellow line | green path | what are the pins | zoom map | how to read map | map legend',
      'The dashed amber line is the driver’s journey to you. The solid line goes from pickup A to drop-off B. In a batch, match the numbered pins to the request list. Use Fit routes to recenter the map.',
    ],
    [
      'change',
      'choose a different driver | how to change driver | can i select another driver | change my cab | switch car',
      'Before dispatch, open the driver card and select another available driver. Drivers are ranked by pickup time. To change an active booking, cancel it in Trips and plan a new one.',
      'Dispatch',
    ],
    [
      'time',
      'skip to arrival | clock speed | speed up the simulation | pause timer | why is the car not moving | resume trip | fast forward | playback',
      'While a ride is active, use the play or pause button by the clock. Click the speed to cycle between 60×, 180×, 600× and 1×. Skip to arrival in Trips advances every car. Dialogs and hidden tabs pause the clock.',
      'Trips',
    ],
    [
      'close',
      'how do i close a road | remove a closure | reopen roads | block a street | traffic diversion | road closures',
      'Choose Closures above the map. Tap a road dot, or choose Road list and turn the connection on or off. Reopen all restores the network. Existing bookings keep their original routes.',
    ],
    [
      'theme',
      'switch light dark mode | change theme | day night | appearance | daylight | turn dark mode on',
      'Use the sun or moon beside the help icon in the header. Your choice survives a refresh if the browser allows storage.',
    ],
    [
      'export',
      'export my trips | download csv | save history | spreadsheet excel | download data | receipts',
      'Open Trips or Analytics and choose CSV. There must be at least one trip. The file contains simulated rides from this browser.',
      'Analytics',
    ],
    [
      'reset',
      'clear data | reset simulation | delete my history | start again | erase trips | restart',
      'Export any trips you want to keep first. Then choose Analytics → Reset simulation and confirm. This clears trips, closes the current chat and restores the fleet and roads. Your theme is preserved.',
      'Analytics',
    ],
    [
      'fleet',
      'take driver off duty | manage fleet | put cars online | how to disable drivers | how to change driver availability',
      'Open Fleet, select an available driver and choose Take off duty. Use Put on duty to bring them back. Busy drivers must finish their current ride first.',
      'Fleet',
    ],
    [
      'batch',
      'how do i use batch mode | how do i add another request | load sample rides | can i book multiple rides | multiple requests',
      'Choose Dispatch → Batch mode → Load sample to compare three rides. Use Add request for up to six. Dispatch matched rides sends the optimized plan. Unmatched requests stay in the queue.',
      'Dispatch',
    ],
    [
      'routing',
      'what is dijkstra | how is routing done | routing algorithm | how does shortest path work | graph algorithm | how are routes calculated | how does routing work | how do you find the fastest route',
      'Each landmark is a graph node. Each open road has a cost in time and metres. Dijkstra’s algorithm explores the lowest-cost reachable stop first. Fastest prioritizes time, shortest prioritizes distance. Pickup always prioritizes time.',
    ],
    [
      'payment',
      'pay online | payment methods | cash upi | real money | real cab | use real gps | live traffic data | is this real | actual booking | my location | real taxi',
      'This is a local simulation. Locations use a schematic map, and traffic, prices and driver details are fictional. There is no payment, GPS tracking or real booking.',
    ],
    [
      'privacy',
      'who sees my messages | save chat | chat history | where is data stored | is this private | offline mode | does it use internet',
      'The basic guide runs inside this page. Trip data stays in browser storage where supported. Chat resets on reload. Optional AI mode uses a local model with recent messages and simulation context. Keep personal information out of chat.',
    ],
    [
      'weather',
      'how do i change traffic | how to set traffic | switch to rain | turn on rush hour | simulating weather',
      'Open the traffic selector on the map and choose Normal traffic, Rush hour or Rain. New quotes update immediately. Rides underway keep their booked times and prices.',
    ],
    [
      'locations',
      'what areas are supported | all places | list of stops | which locations are available | show landmarks | supported locations | show places',
      'Tap either pickup or drop-off to search the 32 landmarks. Try PESU E-City Campus, Silk Board, Koramangala, Majestic, Whitefield or Indiranagar. You can also tap the map.',
      'Dispatch',
    ],
    [
      'built',
      'what tech stack | how was this built | technology | cpp | c++ | what is wasm | webassembly',
      'The map and controls run in JavaScript. A C++17 engine compiled to WebAssembly finds routes and matches cars, with a JavaScript backup. The Python launcher is optional.',
    ],
    [
      'save',
      'what happens if i reload | why did my ride disappear | how to save progress | browser storage',
      'Use the same browser, address and one tab. The app saves the fleet, trips, traffic and closures locally when allowed. Chat and draft requests reset on reload. Moving the file may start a separate session.',
    ],
  ]
  const tokenize = (s) =>
    s
      .toLowerCase()
      .replace(/\bc\+\+/g, 'cpp')
      .split(/[^a-z0-9]+/)
      .filter(
        (t) =>
          t.length > 1 &&
          !/^(a|an|the|is|it|are|can|will|do|does|what|why|where|for|this|how|my|you|your|me|that|which|get|please|in|of|to|on|from|there|with|use|any|should|tell|about|and|want|need|would|show|am|if|have|help)$/.test(
            t,
          ),
      )
      .map((t) => (t.length > 4 ? t.replace(/s$/, '') : t))
  const examples = pages.flatMap(([key, phrases, text, view]) =>
    phrases
      .split('|')
      .map((q) => ({ key, text, view, words: new Set(tokenize(q)) })),
  )
  const freq = new Map()
  for (const item of examples)
    for (const word of item.words) freq.set(word, 1 + (freq.get(word) || 0))
  const weight = (word) =>
    (1 + Math.log((examples.length + 1) / (1 + (freq.get(word) || 0)))) ** 2
  const norm = (words) =>
    Math.sqrt([...words].reduce((n, w) => n + weight(w), 0))
  for (const item of examples) item.norm = norm(item.words)
  return (query) => {
    const words = new Set(tokenize(query)),
      size = norm(words)
    if (!size) return null
    let best = null,
      score = 0.46
    for (const item of examples) {
      let dot = 0
      for (const w of item.words) if (words.has(w)) dot += weight(w)
      const value = dot / (size * item.norm)
      if (value > score) {
        best = item
        score = value
      }
    }
    return best
  }
}
if (typeof module !== 'undefined') module.exports = rideGuide
