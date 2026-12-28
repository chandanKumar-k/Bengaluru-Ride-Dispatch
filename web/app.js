'use strict'
const $ = (id) => document.getElementById(id)
const { drivers, places, vehicles, roads, profiles } = city
let core, runtime
try {
  core = new WebAssembly.Instance(
    new WebAssembly.Module(
      Uint8Array.from(atob(wasm64), (c) => c.charCodeAt(0)),
    ),
  ).exports
  runtime = 'C++ via WebAssembly'
} catch {
  core = compatibilityCore()
  runtime = 'JavaScript compatibility mode'
}
const engine = dispatchEngine(core, city)
const mapView = cityMap($('chart'), city, selectMap)
const nameAt = (i) => places[i][0]
const ic = (n, size = 18) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[n]}</svg>`
const button = (act, label, icon, cls = '', attr = '') =>
  `<button class="${cls}" data-do="${act}" ${attr}>${icon ? ic(icon) : ''}${label}</button>`
const ico = (act, title, icon, cls = '') =>
  button(act, '', icon, 'ico ' + cls, `title="${title}" aria-label="${title}"`)
const mins = (t) => (t === 0 ? 'Here' : Math.ceil(t / 60) + ' min')
const km = (m) => (m / 1000).toFixed(1) + ' km'
const pad = (v) => String(v).padStart(2, '0')
const fmt = (t) =>
  `${pad(Math.floor(t / 3600) % 24)}:${pad(Math.floor(t / 60) % 60)}`
const shortId = (id) => 'BLR-' + String(id).padStart(3, '0')
const storageKey = 'blr-rides-2.0'
const blank = () => ({
  fleet: drivers.map(([, at]) => ({ at, active: true, busy: 0 })),
  trips: [],
  next: 1,
  clock: 32400,
  closed: [],
  traffic: 0,
})
// Reject stale or edited data before rehydrating a browser session.
function validSnapshot(s) {
  const num = (n) => Number.isFinite(n) && n >= 0
  const id = (n, table) => Number.isInteger(n) && n >= 0 && n < table.length
  const path = (r) =>
    r &&
    num(r.time) &&
    num(r.metres) &&
    Array.isArray(r.nodes) &&
    r.nodes.length > 0 &&
    r.nodes.length <= places.length &&
    r.nodes.every((i) => id(i, places)) &&
    Array.isArray(r.legs) &&
    r.legs.length === r.nodes.length - 1 &&
    r.legs.every((i) => id(i, roads)) &&
    Array.isArray(r.weights) &&
    r.weights.length === r.legs.length &&
    r.weights.every(num)
  if (
    !Array.isArray(s.fleet) ||
    s.fleet.length !== drivers.length ||
    !Array.isArray(s.trips) ||
    !num(s.clock) ||
    !Number.isSafeInteger(s.next) ||
    !id(s.traffic, profiles) ||
    !Array.isArray(s.closed) ||
    !s.closed.every((i) => id(i, roads))
  )
    return false
  const held = new Map()
  for (const t of s.trips) {
    if (
      !t ||
      !id(t.driver, drivers) ||
      !id(t.a, places) ||
      !id(t.b, places) ||
      !id(t.profile, profiles) ||
      !id(t.kind, vehicles) ||
      !Number.isSafeInteger(t.id) ||
      t.id <= 0 ||
      t.id >= s.next ||
      !num(t.price) ||
      !num(t.start) ||
      !num(t.end) ||
      !path(t.pickup) ||
      !path(t.trip) ||
      !['active', 'cancelled', 'completed'].includes(t.status)
    )
      return false
    if (t.status === 'active') {
      if (held.has(t.driver)) return false
      held.set(t.driver, t.id)
    }
  }
  return s.fleet.every(
    (d, j) =>
      d &&
      typeof d.active === 'boolean' &&
      id(d.at, places) &&
      d.busy === (held.get(j) || 0),
  )
}
let state = blank(),
  canSave = true
try {
  const saved = JSON.parse(localStorage.getItem(storageKey))
  if (saved && validSnapshot(saved)) state = saved
} catch {
  canSave = false
}
function save() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(state))
  } catch {
    canSave = false
  }
}
let tab = 0,
  paused = false,
  speed = 60,
  edit = false,
  labels = true,
  showCabs = true,
  batch = false,
  chosen = -1,
  filter = 'All',
  section = 'All',
  spotlight = null,
  joinIndex = null,
  toastTimer
let request = { a: 8, b: 7, kind: 0, mode: 0 },
  queue = [],
  result,
  dispatches = [],
  selectedPlace = 'a'
const active = () => state.trips.filter((t) => t.status === 'active')
const ready = () => state.fleet.filter((d) => d.active && !d.busy).length
function note(msg) {
  $('toast').textContent = msg
  $('toast').classList.add('on')
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => $('toast').classList.remove('on'), 2900)
}
function openDialog(title, inner) {
  const d = $('dialog')
  d.innerHTML = `<div class="dlg"><div class="row title"><h2 id="dlg-title">${title}</h2>${ico('close', 'Close', 'X')}</div>${inner}</div>`
  if (!d.open) d.showModal()
  d.scrollTop = 0
}
function avatar(j) {
  const bg = ['#274d54', '#514262', '#2c4357', '#554139', '#343e5c'][j % 5],
    skin = ['#cb8760', '#e4a074', '#b97a56', '#d49365'][j % 4],
    coat = ['#76c3c5', '#dc9771', '#98addb', '#e5bd71', '#bb99dd'][j % 5]
  const long = [1, 4, 6, 9, 11].includes(j)
  return `<svg class="avatar" viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="22" fill="${bg}"/>
 ${long ? '<rect x="10" y="8" width="24" height="28" rx="10" fill="#171820"/>' : ''}
 <path d="M5 43Q6 32 21 31Q37 31 39 43" fill="${coat}"/><rect x="18" y="23" width="8" height="12" rx="4" fill="${skin}"/>
 <ellipse cx="22" cy="20" rx="9.7" ry="11.5" fill="${skin}"/><path d="M12 21Q8 7 19 7 Q34 4 32 20L29 18L27 13 Q23 16 15 16L13 21Z" fill="#1d1c24"/>
 <g fill="#292129"><circle cx="18" cy="21" r="1"/><circle cx="26" cy="21" r="1"/></g>
 <path d="M19 26Q22 28 25 26" stroke="#6e3b38" fill="none" stroke-width="1.2"/>
 ${!long && j % 3 === 0 ? '<path d="M13 21Q15 25 20 25L24 25Q30 24 31 21Q29 33 22 32Q14 31 13 21" fill="#272128" opacity=".85"/><path d="M20 27h4" stroke="#f7cba2" stroke-linecap="round"/>' : ''}</svg>`
}
function vehicle(i) {
  const paint = ['#60e3bc', '#b2c5da', '#aca7e6'][i]
  return `<svg class="vehicle" viewBox="0 0 96 41" aria-hidden="true"><ellipse cx="48" cy="34" rx="43" ry="3.7" fill="#050b1166"/>
 <path d="${['M8 29L8 17L15 7L47 7Q52 7 66 18L81 21L87 25L87 30L9 30Z', 'M5 29L6 18L17 16L33 7L55 7L71 17L86 20L92 25L91 30Z', 'M5 30L5 13L10 5L60 5L74 16L87 17L91 23L91 30Z'][i]}" fill="${paint}" stroke="${paint}" stroke-width="2" stroke-linejoin="round"/>
 <path d="${['M14 17L18 9H33L33 17ZM36 9H47L61 18H36Z', 'M21 17L35 9H43V17ZM46 9H55L67 17H46Z', 'M10 16L12 8H27V16ZM30 8H44V16H30ZM47 8H59L70 16H47Z'][i]}" fill="#1e3443"/>
 <path d="M8 25H88L89 30H7Z" fill="#182c41" opacity=".28"/><path d="M10 20H72" stroke="#fff" stroke-opacity=".6" stroke-width="1.1"/><path d="M8 20h5" stroke="#ed8952" stroke-width="3"/><path d="M81 22h5" stroke="#fffcdf" stroke-width="3"/>
 ${[23, i === 0 ? 69 : 74].map((x) => `<circle cx="${x}" cy="30" r="8" fill="#0a1019"/><circle cx="${x}" cy="30" r="4.6" fill="#879ba9"/><circle cx="${x}" cy="30" r="2.8" fill="#344451"/>`).join('')}</svg>`
}
function header() {
  $('nav').innerHTML = ['Dispatch', 'Fleet', 'Trips', 'Analytics']
    .map((n, i) =>
      button(
        'tab:' + i,
        n + (i === 2 && active().length ? `<b>${active().length}</b>` : ''),
        ['Route', 'CarFront', 'History', 'ChartColumn'][i],
        i === tab ? 'current' : '',
        i === tab ? 'aria-current="page"' : '',
      ),
    )
    .join('')
}

// Keep the theme control mounted so keyboard focus survives theme changes.
$('tools').innerHTML = `<span class="city">${ic('MapPin', 16)}Bengaluru</span>
  <span class="sim"><i></i>Simulation</span>
  <button class="ico themeToggle" type="button" id="themeToggle" data-do="theme"></button>
  ${ico('help', 'How to use Bengaluru-Ride-Dispatch', 'CircleHelp')}`

function updateThemeControl() {
  const light = document.documentElement.dataset.theme === 'light'
  const control = $('themeToggle')
  const label = light ? 'Switch to dark mode' : 'Switch to light mode'
  control.title = label
  control.setAttribute('aria-label', label)
  control.innerHTML = ic(light ? 'Moon' : 'Sun', 19)
  document.querySelector('meta[name="theme-color"]').content = getComputedStyle(
    document.documentElement,
  )
    .getPropertyValue('--page')
    .trim()
}

function toggleTheme() {
  const root = document.documentElement
  // Repaint buttons and canvas together without blending the two palettes.
  root.classList.add('switching-theme')
  root.dataset.theme = root.dataset.theme === 'light' ? 'dark' : 'light'
  updateThemeControl()
  mapView.recolor()
  requestAnimationFrame(() => {
    requestAnimationFrame(() => root.classList.remove('switching-theme'))
  })
  try {
    localStorage.setItem(themeKey, root.dataset.theme)
  } catch {
    note('Theme changed for this session only')
  }
}
updateThemeControl()
function fields(r) {
  return `<div class="fields">${['a', 'b'].map((k, i) => `<button data-do="place:${k}" class="loc"><i class="symbol ${k}"></i><span><small>${i ? 'Drop-off' : 'Pickup'}</small><strong>${nameAt(r[k])}</strong></span></button>`).join('')}${ico('swap', 'Swap pickup and destination', 'ArrowDownUp', 'swap')}</div>`
}
function picker(k) {
  selectedPlace = k
  openDialog(
    k === 'a' ? 'Choose pickup' : 'Choose drop-off',
    `<input type="search" id="find" autocomplete="off" aria-label="Search landmarks" placeholder="Search 32 landmarks"><div id="places"></div>`,
  )
  $('find').oninput = placeList
  placeList()
  $('find').focus()
}
function placeList() {
  const q = $('find').value.trim().toLowerCase()
  $('places').innerHTML =
    places
      .map(([n], i) => [n, i])
      .filter(([n]) => n.toLowerCase().includes(q))
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([n, i]) =>
        button(
          'choose:' + i,
          n + (request[selectedPlace] === i ? ic('Check') : ''),
          'MapPin',
          'option',
          request[selectedPlace === 'a' ? 'b' : 'a'] === i ? 'disabled' : '',
        ),
      )
      .join('') || '<p>No matching landmarks.</p>'
}
function kindPicker(trip) {
  return `<div class="kind">${vehicles.map(([n, seats], i) => `<button data-do="kind:${i}" aria-pressed="${i === request.kind}" class="${i === request.kind ? 'picked' : ''}">${vehicle(i)}<span>${n}</span><b>${trip ? '₹' + engine.fare(trip, i) : '—'}</b></button>`).join('')}</div>`
}
function routeInfo(r) {
  const t = r.trip
  return `<div class="row choice"><h3>Trip estimate</h3><button class="smallLink" data-do="details" ${!t ? 'disabled' : ''}>${ic('Route', 15)} Route details</button></div>
 ${!t ? '<p class="alert">No connected route. Reopen a road or try a different stop.</p>' : `<div class="metric"><span><small>Distance</small>${km(t.metres)}</span><span><small>Trip time</small>${mins(t.time)}</span><span><small>Est. fare</small>₹${r.price}</span></div>`}`
}
function driverLine(c, mark = false) {
  const j = c.driver,
    d = drivers[j]
  return `<span class="person">${avatar(j)}<span><strong>${d[0]}</strong><small><span class="rating">${ic('Star', 12)}${d[3].toFixed(2)}</span> · ${d[4]} · ${vehicles[d[2]][1]} seats</small></span></span>
 <span class="eta">${mins(c.pickup.time)}<small>away</small></span>${mark ? ic('Check') : ''}`
}
function assignment(req, record, override) {
  const c =
    record.candidates.find((c) => c.driver === override) || record.chosen
  return c ? { ...req, ...c, trip: record.trip, price: record.price } : null
}
function singlePanel() {
  const r = engine.plan([request], state.fleet).rows[0]
  result = r
  const matched = assignment(request, r, chosen)
  dispatches = matched ? [matched] : []
  return `<div class="panelScroll">
 <div class="row title"><h1>New ride</h1>${button('batch', 'Batch mode', 'Layers', 'outline')}</div>
 ${fields(request)}
 <div class="row choice"><h3>Vehicle type</h3><span class="muted">${vehicles[request.kind][1]} seats</span></div>
 ${kindPicker(r.trip)}
 ${routeInfo(r)}
 <div class="row choice"><h3>${chosen >= 0 && matched && matched.driver !== r.chosen?.driver ? 'Selected driver' : 'Nearest driver'}</h3>${matched ? button('drivers', r.candidates.length + ' available', 'Users', 'smallLink') : ''}</div>
 ${matched ? `<button class="driver" data-do="drivers" aria-label="Change driver, currently ${drivers[matched.driver][0]}">${driverLine(matched)}${ic('ChevronRight', 15)}</button>` : `<div class="alert">${r.trip ? 'No available ' + vehicles[request.kind][0] + ' can reach the pickup. Try another category.' : 'Choose a reachable destination to match a driver.'}</div>`}
 </div><div class="actionFoot"><button class="primary" data-do="send" ${matched ? '' : 'disabled'}>${ic('Navigation', 19)}Dispatch ride${matched ? `<span>₹${r.price}</span>` : ''}</button></div>`
}
function batchPanel() {
  const opt = queue.length ? engine.plan(queue, state.fleet) : null
  const base = queue.length ? engine.plan(queue, state.fleet, false) : null
  dispatches = opt
    ? queue
        .map((q, i) => assignment({ ...q, index: i }, opt.rows[i]))
        .filter(Boolean)
    : []
  const savings = opt && base.count === opt.count ? base.wait - opt.wait : 0
  return `<div class="panelScroll"><div class="row title"><h1>Batch dispatch</h1>${button('single', 'Single ride', null, 'outline')}</div>
 <p>Match several riders at once. Each available driver can serve one pickup.</p>
 <div class="row choice"><h3>Requests (${queue.length}/6)</h3>${button('sample', 'Load sample', 'Sparkles', 'smallLink')}</div>
 ${queue
   .map((q, i) => {
     const c = opt.rows[i].chosen
     return `<div class="job"><span class="number" style="--hue:var(--route-${i + 1})">${i + 1}</span><span><strong>${nameAt(q.a)} to ${nameAt(q.b)}</strong><small>${vehicles[q.kind][0]} · ${c ? drivers[c.driver][0] + ' · ' + mins(c.pickup.time) : 'No match'}</small></span>${ico('remove:' + i, 'Remove request ' + (i + 1), 'X')}</div>`
   })
   .join('')}
 ${queue.length < 6 ? button('add', 'Add request', 'Plus', 'outline full') : ''}
 ${
   opt
     ? `<h3 class="choice">Pickup time comparison</h3><div class="comparison">${[
         ['Nearest first', base],
         ['Optimized', opt],
       ]
         .map(
           ([n, p]) =>
             `<div class="row"><span>${n}</span><small>${p.count}/${queue.length} matched</small><strong>${Math.round(p.wait / 60)} min</strong></div>`,
         )
         .join('')}</div>
 <p class="accent">${opt.count > base.count ? `${opt.count - base.count} more matched` : savings ? `${Math.round(savings / 60)} min saved across pickups` : 'Same total pickup time'}</p>`
     : '<p>Load the example or add a request to start a comparison.</p>'
 }
 </div><div class="actionFoot">${button('send', 'Dispatch ' + dispatches.length + ' matched ride' + (dispatches.length === 1 ? '' : 's'), 'Navigation', 'primary', dispatches.length ? '' : 'disabled')}</div>`
}
function fareDialog() {
  const { a, b, kind, mode } = request
  const [, , base, kmRate, timeRate] = vehicles[kind]
  const route = engine.route(a, b, mode)
  const modes = ['Fastest', 'Shortest']
    .map((n, i) => {
      const t = engine.route(a, b, i)
      return `<button data-do="mode:${i}" class="mode ${mode === i ? 'picked' : ''}"><strong>${n} ${mode === i ? '✓' : ''}</strong><small>${mins(t.time)} · ${km(t.metres)} · ₹${engine.fare(t, kind)}</small></button>`
    })
    .join('')
  openDialog(
    'Route details',
    `<div class="modes">${modes}</div>
 <p>Trip via ${profiles[state.traffic].toLowerCase()} traffic. Drivers always take the fastest pickup route.</p>
 ${route.nodes.map((n, i) => `<div class="stop"><b>${i + 1}</b>${nameAt(n)}<small>${i ? '+ ' + mins(route.weights[i - 1]) : 'Start'}</small></div>`).join('')}
 <p>Simulated ${vehicles[kind][0]} fare uses ₹${base} base, ₹${kmRate} per km and ₹${timeRate} per trip minute. The total is rounded to the nearest rupee. Pickup is excluded.</p>`,
  )
}
function stopEditor() {
  openDialog(
    'Add request',
    `${fields(request)}${kindPicker(engine.route(request.a, request.b, request.mode))}${button('append', 'Add to batch', 'Plus', 'primary')}`,
  )
}
function placePrompt(i) {
  const [n, , , lat, lng] = places[i]
  openDialog(
    n,
    `<p>${lat.toFixed(4)}° N, ${lng.toFixed(4)}° E · Approximate</p><a class="smallLink" href="https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=15/${lat}/${lng}" target="_blank" rel="noopener noreferrer">View on OpenStreetMap ${ic('ExternalLink', 14)}</a><div class="modes">${button('pickA:' + i, 'Set pickup', 'MapPin', 'outline', i === request.b ? 'disabled' : '')}${button('pickB:' + i, 'Set drop-off', 'Flag', 'outline', i === request.a ? 'disabled' : '')}</div>`,
  )
}
function selectMap(i, road) {
  if (road) {
    closeRoad(i)
    return
  }
  if (tab !== 0 || batch) {
    tab = 0
    batch = false
    render()
  }
  placePrompt(i)
}
function closeRoad(i) {
  const n = state.closed.indexOf(i)
  if (n === -1) state.closed.push(i)
  else state.closed.splice(n, 1)
  chosen = -1
  save()
  render()
  note(
    nameAt(roads[i][0]) +
      ' – ' +
      nameAt(roads[i][1]) +
      (n === -1 ? ' closed' : ' reopened'),
  )
}
function editList() {
  openDialog(
    'Road closures',
    `<p>Toggle a link to reroute new rides. Dispatched rides keep their original plans.</p>
 ${button('reopen', 'Reopen all', 'RotateCcw', 'outline')}<div class="roadList">${roads.map(([a, b], i) => `<button data-do="road:${i}" aria-pressed="${state.closed.includes(i)}">${nameAt(a)} – ${nameAt(b)}<span>${state.closed.includes(i) ? 'Closed' : 'Open'}</span></button>`).join('')}</div>`,
  )
}
function segment(options, current, act) {
  return `<div class="segments">${options.map((n) => button(act + ':' + n, n, null, n === current ? 'selected' : '', `aria-pressed="${current === n}"`)).join('')}</div>`
}
function fleetPanel() {
  return `<div class="panelScroll"><div class="row title"><h1>Fleet</h1><small>${ready()} of ${drivers.length} available</small></div>
 ${segment(['All', 'Available', 'Busy', 'Offline'], filter, 'filter')}
 ${
   state.fleet
     .map(({ active, busy, at }, i) => {
       const d = drivers[i],
         s = !active ? 'Offline' : busy ? 'Busy' : 'Available'
       if (filter !== 'All' && filter !== s) return ''
       return `<button class="fleetLine" data-do="person:${i}">${avatar(i)}<span><strong>${d[0]}</strong><small>${vehicles[d[2]][0]} · ${busy ? 'Ride ' + shortId(busy) : nameAt(at)}</small></span><span class="badge ${s}">${s}</span></button>`
     })
     .join('') || '<p class="empty">No drivers in this group.</p>'
 }</div>`
}
function person(id) {
  const f = state.fleet[id],
    d = drivers[id]
  openDialog(
    d[0],
    `<div class="person card">${avatar(id)}<span><strong>${d[4]} · ${vehicles[d[2]][0]}</strong><small>${d[3].toFixed(2)} rating · ${vehicles[d[2]][1]} seats</small></span></div>
 <p>${f.busy ? 'Handling ' + shortId(f.busy) : 'At ' + nameAt(f.at)} · ${state.trips.filter((t) => t.driver === id && t.status === 'completed').length} completed trips</p>
 ${f.busy ? button('view:' + f.busy, 'View active trip', 'Activity', 'primary') : button('toggle:' + id, f.active ? 'Take off duty' : 'Put on duty', 'Car', 'primary')}`,
  )
}
function tripStatus(t) {
  if (t.status !== 'active')
    return t.status === 'completed' ? 'Completed' : 'Cancelled'
  return state.clock - t.start < t.pickup.time ? 'To pickup' : 'On trip'
}
function tripsPanel() {
  const filtered = state.trips.filter(
    (t) => section === 'All' || t.status === section.toLowerCase(),
  )
  return `<div class="panelScroll"><div class="row title"><h1>Trips</h1>${button('csv', 'Export CSV', 'Download', 'outline', state.trips.length ? '' : 'disabled')}</div>
 ${segment(['All', 'Active', 'Completed', 'Cancelled'], section, 'section')}
 ${
   filtered
     .map(
       (t) => `<article class="trip ${spotlight === t.id ? 'spot' : ''}">
 <button data-do="focus:${t.id}" class="summary"><span class="row"><small>${shortId(t.id)} · ${fmt(t.start)}</small><span id="status${t.id}" class="badge ${t.status}">${tripStatus(t)}</span></span>
 <strong>${nameAt(t.a)} to ${nameAt(t.b)}</strong><small>${drivers[t.driver][0]} · ${vehicles[t.kind][0]} · ₹${t.price}</small>
 ${t.status === 'active' ? `<progress id="bar${t.id}" value="${state.clock - t.start}" max="${t.pickup.time + t.trip.time}"></progress><small id="remain${t.id}">${mins(t.end - state.clock)} to drop-off</small>` : ''}</button>
 ${
   spotlight === t.id
     ? `<div class="tripDetail"><small>${t.trip.nodes.map(nameAt).join(' · ')}</small><small>${profiles[t.profile]} · ${km(t.trip.metres)} · ${mins(t.trip.time)} trip</small>
 <small>${t.pickup.time ? mins(t.pickup.time) : 'Immediate'} pickup · ${t.status === 'cancelled' ? 'Cancelled ' + fmt(t.cancelled) : 'Drop-off ' + fmt(t.end)}</small>
 ${t.status === 'active' ? `<div class="row">${button('cancel:' + t.id, 'Cancel ride', null, 'smallLink red')}${button('finish:' + t.id, 'Skip to arrival', 'Timer', 'smallLink')}</div>` : ''}</div>`
     : ''
 }</article>`,
     )
     .join('') ||
   `<div class="empty">${ic('History', 35)}<h3>No ${section === 'All' ? '' : section.toLowerCase()} trips yet</h3><p>Dispatched rides and their progress appear here.</p>${button('tab:0', 'Plan a ride', 'Plus', 'outline')}</div>`
 }</div>
 <div class="actionFoot">${button('tab:0', 'New ride', 'Plus', 'primary')}</div>`
}
function analytics() {
  const done = state.trips.filter((t) => t.status === 'completed'),
    all = state.trips.length
  const sum = (fn) => done.reduce((s, t) => s + fn(t), 0)
  return `<div class="panelScroll"><div class="row title"><h1>Analytics</h1>${button('csv', 'CSV', 'Download', 'outline', all ? '' : 'disabled')}</div>
 <div class="stats">${[
   ['Completed', done.length, 'CircleCheck'],
   ['Simulated fares', '₹' + sum((t) => t.price), 'Wallet'],
   [
     'Avg. pickup',
     done.length
       ? (sum((t) => t.pickup.time) / done.length / 60).toFixed(1) + ' min'
       : '—',
     'Clock3',
   ],
   ['Trip distance', km(sum((t) => t.trip.metres)), 'Route'],
 ]
   .map(
     ([title, v, id]) =>
       `<div>${ic(id)}<small>${title}</small><strong>${v}</strong></div>`,
   )
   .join('')}</div>
 <h3 class="choice">Completed by category</h3>
 ${vehicles
   .map(([name], i) => {
     const n = done.filter((t) => t.kind === i).length
     return `<div class="bar"><span>${name}</span><progress max="${done.length || 1}" value="${n}"></progress><b>${n}</b></div>`
   })
   .join('')}
 <h3 class="choice">Trip outcomes</h3>
 <div class="comparison">${['active', 'completed', 'cancelled'].map((k) => `<div class="row"><span>${k[0].toUpperCase() + k.slice(1)}</span><b>${state.trips.filter((t) => t.status === k).length}</b></div>`).join('')}</div>
 <p>${all ? 'Metrics use the rides in this browser. Only completed trips count towards fares, pickup averages and distance.' : 'Dispatch a ride and let the clock run to start collecting results.'}</p>
 ${button('reset', 'Reset simulation', 'RotateCcw', 'outline full')}</div>`
}
function send() {
  const matches = dispatches
  if (
    !matches.length ||
    matches.some(
      (t) => state.fleet[t.driver].busy || !state.fleet[t.driver].active,
    )
  )
    return
  let n = 0
  for (const m of matches) {
    const id = state.next++
    state.trips.unshift({
      ...m,
      id,
      start: state.clock,
      profile: state.traffic,
      end: state.clock + m.pickup.time + m.trip.time,
      status: 'active',
    })
    state.fleet[m.driver].busy = id
    spotlight = id
    n++
  }
  if (batch) queue = queue.filter((q, i) => !matches.some((m) => m.index === i))
  batch = false
  paused = false
  section = 'All'
  tab = 2
  chosen = -1
  edit = false
  save()
  render(true)
  note(
    n === 1
      ? 'Ride dispatched to ' + drivers[matches[0].driver][0]
      : n + ' rides dispatched',
  )
}
function advance(seconds) {
  state.clock += seconds
  let dirty = 0
  for (const t of active()) {
    if (state.clock >= t.end) {
      t.status = 'completed'
      const f = state.fleet[t.driver]
      f.busy = 0
      f.at = t.b
      dirty++
    }
  }
  if (dirty) {
    save()
    render()
    note(
      dirty === 1
        ? 'Ride completed. Driver available.'
        : dirty + ' rides completed.',
    )
  } else tickUI()
}
function tickUI() {
  if ($('clock')) $('clock').textContent = fmt(state.clock)
  for (const t of active()) {
    if ($('status' + t.id)) {
      $('status' + t.id).textContent = tripStatus(t)
      $('bar' + t.id).value = state.clock - t.start
      $('remain' + t.id).textContent =
        mins(t.end - state.clock) + ' to drop-off'
    }
  }
  draw()
}
function findTrip(id) {
  return state.trips.find((t) => t.id === id)
}
function cancel(id) {
  const t = findTrip(id)
  if (t?.status !== 'active') return
  t.status = 'cancelled'
  t.cancelled = state.clock
  const f = state.fleet[t.driver]
  f.busy = 0
  // Release to the last landmark the car actually passed.
  let elapsed = state.clock - t.start
  for (const route of [t.pickup, t.trip]) {
    f.at = route.nodes[0]
    for (let i = 0; i < route.weights.length; i++) {
      elapsed -= route.weights[i]
      if (elapsed < 0) break
      f.at = route.nodes[i + 1]
    }
    if (elapsed < 0) break
  }
  save()
  render()
  note('Ride cancelled. Driver released at ' + nameAt(f.at))
}
function csv() {
  const records = [
    [
      'trip_id',
      'driver',
      'pickup',
      'dropoff',
      'vehicle',
      'scenario',
      'status',
      'start_s',
      'pickup_eta_s',
      'planned_trip_s',
      'trip_m',
      'quoted_inr',
      'earned_inr',
      'closed_s',
    ],
  ]
  for (const t of state.trips)
    records.push([
      shortId(t.id),
      drivers[t.driver][0],
      nameAt(t.a),
      nameAt(t.b),
      vehicles[t.kind][0],
      profiles[t.profile],
      t.status,
      Math.round(t.start),
      t.pickup.time,
      t.trip.time,
      t.trip.metres,
      t.price,
      t.status === 'completed' ? t.price : 0,
      t.status === 'completed'
        ? Math.round(t.end)
        : t.status === 'cancelled'
          ? Math.round(t.cancelled)
          : '',
    ])
  const file = new Blob(
    [
      records
        .map((row) =>
          row.map((v) => '"' + String(v).replaceAll('"', '""') + '"').join(','),
        )
        .join('\\r\\n'),
    ],
    { type: 'text/csv;charset=utf-8' },
  )
  const a = document.createElement('a')
  a.href = URL.createObjectURL(file)
  a.download = 'bengaluru-rides.csv'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1200)
}
function mapControls() {
  $('mapTools').innerHTML =
    `<label class="mapChip">${ic(state.traffic === 2 ? 'CloudRain' : 'TrafficCone', 17)}${profiles[state.traffic]}${state.traffic === 0 ? ' traffic' : ''}${ic('ChevronDown', 15)}<select aria-label="Traffic scenario" id="traffic">${profiles.map((n, i) => `<option value="${i}" ${state.traffic === i ? 'selected' : ''}>${n}${i === 0 ? ' traffic' : ''}</option>`).join('')}</select></label>
 ${button('edit', edit ? 'Done' : 'Closures' + (state.closed.length ? ' (' + state.closed.length + ')' : ''), edit ? 'Check' : 'Construction', 'mapChip' + (edit ? ' picked' : ''))}
 ${edit ? button('list', 'Road list', 'ListFilter', 'mapChip') : ''}
 ${ico('layers', 'Map layers', 'Layers', 'mapChip layers')}`
  $('traffic').onchange = (e) => {
    state.traffic = Number(e.target.value)
    chosen = -1
    save()
    render()
    note('Updated estimates for new rides')
  }
  $('mapZoom').innerHTML =
    ico('fit', 'Fit routes', 'Crosshair', 'mapChip') +
    `<div class="mapChip">${ico('zin', 'Zoom in', 'Plus')}${ico('zout', 'Zoom out', 'Minus')}</div>`
  $('mapInfo').innerHTML = edit
    ? `<div class="mapChip explain">Tap a road dot to close or reopen it. ${button('reopen', 'Reopen all', null, 'smallLink')}</div>`
    : `<div class="mapChip key"><span><i></i>Trip</span><span><i></i>Pickup</span><span>${ic('CarFront', 16)} ${ready()} available</span></div>
 ${active().length ? `<div class="mapChip timeline">${ico('pause', paused ? 'Resume clock' : 'Pause clock', paused ? 'Play' : 'Pause')}<b id="clock">${fmt(state.clock)}</b>${button('speed', speed + '×', null, 'smallLink')}</div>` : ''}`
}
function draw() {
  let routes = []
  const underway = active().map((t) => ({
    ...t,
    elapsed: state.clock - t.start,
  }))
  if (tab === 0)
    routes = batch
      ? dispatches
      : dispatches.length
        ? dispatches
        : [{ ...request, trip: result?.trip }]
  else if (tab === 2 && spotlight !== null && findTrip(spotlight))
    routes = [findTrip(spotlight)]
  else routes = underway
  const key = JSON.stringify([
    tab,
    batch,
    edit,
    spotlight,
    routes.map((r) => [r.a, r.b, r.driver, r.trip?.legs, r.pickup?.legs]),
  ])
  mapView.update(
    {
      routes,
      fleet: state.fleet,
      closed: state.closed,
      traffic: state.traffic,
      edit,
      labels,
      showCabs,
      active: underway,
    },
    key,
  )
}
function render(top = false) {
  engine.setup(state.traffic, state.closed)
  const scroll = $('panel').querySelector('.panelScroll')?.scrollTop || 0
  header()
  $('panel').innerHTML = [
    batch ? batchPanel : singlePanel,
    fleetPanel,
    tripsPanel,
    analytics,
  ][tab]()
  if (!top) $('panel').querySelector('.panelScroll').scrollTop = scroll
  else window.scrollTo(0, 0)
  mapControls()
  draw()
}
function help() {
  openDialog(
    'Bengaluru-Ride-Dispatch',
    `<p>Bengaluru dispatch simulator · ${runtime}. All rides, drivers, roads, prices and traffic are illustrative.</p>
 <h3>Appearance</h3><p>Use the sun or moon in the header to change themes. Your browser remembers your choice when storage is available.</p>
 <h3>Try a single ride</h3><p>Select a stop or tap a landmark. Open Route details to compare time and distance. Pick a driver, dispatch and watch the simulated car move. Change playback speed or jump to arrival in Trips.</p>
 <h3>Test a traffic change</h3><p>Choose Rush hour or Rain. Under Closures, toggle a road dot or use the road list. New requests reroute immediately. Existing rides keep their booked routes.</p>
 <h3>Compare dispatch strategies</h3><p>Choose Batch mode and load the sample. The optimizer first serves as many requests as it can, then minimizes total pickup time. Nearest first handles one request at a time in list order.</p>
 <h3>Local data</h3><p>${canSave ? 'This browser stores your simulation.' : 'Browser storage is unavailable. Changes last until reload.'} Use one tab at a time. The clock runs while rides are active with this page open. Export trips in Analytics or reset to start again.</p>`,
  )
}
function clickAction(action) {
  const [cmd, arg] = action.split(':'),
    id = Number(arg)
  const close = () => $('dialog').close()
  const update = () => {
    chosen = -1
    render()
    if (joinIndex !== null) stopEditor()
  }
  switch (cmd) {
    case 'tab':
      tab = id
      edit = false
      if (id === 2) {
        section = 'All'
        spotlight = active()[0]?.id ?? null
      }
      render(true)
      return
    case 'theme':
      return toggleTheme()
    case 'help':
      return help()
    case 'close':
      joinIndex = null
      close()
      return
    case 'place':
      return picker(arg)
    case 'choose':
      request[selectedPlace] = id
      close()
      return update()
    case 'pickA':
    case 'pickB':
      request[cmd === 'pickA' ? 'a' : 'b'] = id
      close()
      return update()
    case 'swap':
      ;[request.a, request.b] = [request.b, request.a]
      return update()
    case 'kind':
      request.kind = id
      return update()
    case 'mode':
      request.mode = id
      render()
      return fareDialog()
    case 'details':
      return fareDialog()
    case 'drivers':
      return openDialog(
        'Available drivers',
        `<p>Ranked by time to reach ${nameAt(request.a)}.</p>${result.candidates.map((c) => `<button class="driver optionDriver" data-do="select:${c.driver}">${driverLine(c, dispatches[0]?.driver === c.driver)}</button>`).join('')}`,
      )
    case 'select':
      chosen = id
      close()
      return render()
    case 'send':
      return send()
    case 'single':
      batch = false
      return render(true)
    case 'batch':
      batch = true
      if (!queue.length) queue = [{ ...request }]
      return render(true)
    case 'sample':
      queue = [
        [8, 7],
        [13, 15],
        [0, 5],
      ].map(([a, b]) => ({ a, b, kind: 0, mode: 0 }))
      return render(true)
    case 'add':
      joinIndex = queue.length
      return stopEditor()
    case 'append':
      if (queue.length < 6) queue.push({ ...request })
      joinIndex = null
      close()
      return render()
    case 'remove':
      queue.splice(id, 1)
      return render()
    case 'person':
      return person(id)
    case 'toggle':
      if (!state.fleet[id].busy)
        state.fleet[id].active = !state.fleet[id].active
      close()
      save()
      return render()
    case 'filter':
      filter = arg
      return render(true)
    case 'section':
      section = arg
      spotlight = null
      return render(true)
    case 'focus':
      spotlight = spotlight === id ? null : id
      return render()
    case 'view':
      tab = 2
      section = 'Active'
      spotlight = id
      close()
      return render(true)
    case 'cancel':
      return openDialog(
        'Cancel ' + shortId(id) + '?',
        `<p>The driver returns to the last landmark reached. No fare is collected.</p>${button('cancelYes:' + id, 'Cancel ride', 'X', 'primary danger')}`,
      )
    case 'cancelYes':
      close()
      return cancel(id)
    case 'finish': {
      const ride = findTrip(id)
      if (ride?.status === 'active')
        return openDialog(
          'Advance simulation?',
          `<p>Move the clock to ${fmt(ride.end)} for all cars. Other rides arriving by then will also finish.</p>${button('advance:' + id, 'Skip to arrival', 'Timer', 'primary')}`,
        )
      return
    }
    case 'advance':
      close()
      advance(Math.max(0, findTrip(id).end - state.clock))
      save()
      return
    case 'pause':
      paused = !paused
      return mapControls()
    case 'speed':
      speed = speed === 60 ? 180 : speed === 180 ? 600 : speed === 600 ? 1 : 60
      return mapControls()
    case 'csv':
      return csv()
    case 'reset':
      return openDialog(
        'Reset simulation?',
        `<p>This clears local history, active trips and road changes and restores the original fleet. Export your CSV first to keep a record.</p>${button('resetYes', 'Clear simulation', 'RotateCcw', 'primary danger')}`,
      )
    case 'resetYes':
      window.dispatchEvent(new Event('simulationreset'))
      state = blank()
      paused = false
      speed = 60
      chosen = -1
      queue = []
      section = filter = 'All'
      request = { a: 8, b: 7, kind: 0, mode: 0 }
      batch = edit = false
      spotlight = null
      tab = 0
      labels = showCabs = true
      close()
      save()
      return render(true)
    case 'edit':
      edit = !edit
      return render()
    case 'list':
      return editList()
    case 'road': {
      const y = $('dialog').scrollTop
      closeRoad(id)
      editList()
      $('dialog').scrollTop = y
      return
    }
    case 'reopen':
      state.closed = []
      chosen = -1
      save()
      render()
      if ($('dialog').open) editList()
      return
    case 'fit':
      return mapView.fit()
    case 'zin':
      return mapView.zoom(1.25)
    case 'zout':
      return mapView.zoom(0.8)
    case 'layers':
      openDialog(
        'Map layers',
        `<label class="setting"><input type="checkbox" id="stops" ${labels ? 'checked' : ''}>Landmark names</label><label class="setting"><input type="checkbox" id="cars" ${showCabs ? 'checked' : ''}>Available cars</label><p>This offline schematic represents 32 landmarks and 70 simulated connections. Tap a landmark to see its approximate coordinates.</p>`,
      )
      $('stops').onchange = (e) => {
        labels = e.target.checked
        draw()
      }
      $('cars').onchange = (e) => {
        showCabs = e.target.checked
        draw()
      }
      return
  }
}
$('dialog').addEventListener('cancel', () => (joinIndex = null))
document.addEventListener('click', (e) => {
  if (e.target === $('dialog')) {
    joinIndex = null
    $('dialog').close()
    return
  }
  const btn = e.target.closest('button[data-do]')
  if (btn && !btn.disabled) clickAction(btn.dataset.do)
})
let lastFrame = performance.now(),
  lastSave = 0
function frame(now) {
  const s = Math.min(0.25, (now - lastFrame) / 1000)
  lastFrame = now
  if (
    !paused &&
    active().length &&
    !$('dialog').open &&
    document.visibilityState === 'visible'
  ) {
    advance(s * speed)
    if (now - lastSave > 1500) {
      save()
      lastSave = now
    }
  }
}
window.addEventListener('pagehide', save)
render()
setInterval(() => frame(performance.now()), 80)
