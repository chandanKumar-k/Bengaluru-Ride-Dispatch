// Original schematic city artwork. World coordinates are diagram units.
// Only the 32 landmark nodes and 70 link records participate in routing.
function cityMap(canvas, city, onPick) {
  const host = canvas.parentElement
  const pts = city.places.map((p) => [p[1], p[2]])
  let W = 0,
    H = 0,
    pixel = 1,
    scale = 1,
    x = 0,
    y = 0,
    scene = {},
    cache,
    baseDirty = true,
    hits = [],
    fitKey = ''
  // The canvas is painted from a cached background. Read CSS once when
  // the theme changes, never for each animation frame or street segment.
  const night = {
    land: '#101a23',
    neighborhood: '#14202a',
    district: '#121d27',
    garden: '#1a322f',
    block: '#17232d',
    lot: '#15212a',
    street: '#202e39',
    lane: '#22303b',
    avenue: '#2d3a45',
    crossStreet: '#293844',
    bank: '#233841',
    park: '#193c34',
    lake: '#103b56',
    rail: '#40505a',
    sleeper: '#101921',
    roadEdge: '#0e1820',
    road: '#354451',
    center: '#263441',
    mainRoad: '#465563',
    ringRoad: '#475663',
    shield: '#23354a',
    shieldBorder: '#455b70',
    shieldText: '#99abb8',
    roadName: '#71818f',
    cabShadow: '#000c',
    pinShadow: '#0009',
    outline: '#07171eea',
    arrow: '#063630',
    rush: '#e5884f8f',
    rain: '#559ada9e',
    halo: '#0c151ff2',
    major: '#c2d0dd',
    minor: '#94a6b7',
    node: '#718697',
    selectedFill: '#ffbc4d25',
    selectedEdge: '#fcbc5b',
    closure: '#ff797d',
    barrier: '#fb7777',
    open: '#163737',
    barrierStroke: '#ffb0aa',
    openStroke: '#6fdfc1',
    barrierMark: '#35181b',
  }
  const day = {
    land: '#e8edf0',
    neighborhood: '#e8eeee',
    district: '#eceff2',
    garden: '#d8e9dd',
    block: '#e3e8ec',
    lot: '#e6ebee',
    street: '#fdfdfc',
    lane: '#f8fbfb',
    avenue: '#ffffff',
    crossStreet: '#ffffff',
    bank: '#b0d7cb',
    park: '#b7e2c3',
    lake: '#a4d9f0',
    rail: '#b1b9bf',
    sleeper: '#ffffff',
    roadEdge: '#c9d2d9',
    road: '#ffffff',
    center: '#f8fafb',
    mainRoad: '#ffffff',
    ringRoad: '#fbe8b1',
    shield: '#f8fbff',
    shieldBorder: '#a2b7c9',
    shieldText: '#506984',
    roadName: '#687c8c',
    cabShadow: '#26323e59',
    pinShadow: '#05293852',
    outline: '#ffffffee',
    arrow: '#ffffff',
    rush: '#e07336b0',
    rain: '#509dd7bd',
    halo: '#fffffff5',
    major: '#334859',
    minor: '#506677',
    node: '#748d9d',
    selectedFill: '#f6a0003a',
    selectedEdge: '#b66a00',
    closure: '#dc3541',
    barrier: '#c52a36',
    open: '#e7f9f4',
    barrierStroke: '#ffffff',
    openStroke: '#008964',
    barrierMark: '#ffffff',
  }
  let colors, palette
  function readColors() {
    const style = getComputedStyle(canvas)
    const value = (key) => style.getPropertyValue('--' + key).trim()
    const isDark = document.documentElement.dataset.theme !== 'light'
    colors = {
      ...(isDark ? night : day),
      night: isDark,
      label: isDark ? '#ffffff' : '#112b38',
      pickup: value('pickup'),
      destination: value('destination'),
      pinText: value('pin-text'),
    }
    palette = Array.from({ length: 6 }, (_, i) => value('route-' + (i + 1)))
  }
  readColors()
  const ctx = canvas.getContext('2d')
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
  function prng(seed) {
    return () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return seed / 4294967296
    }
  }
  const rand = prng(458)
  const geometry = city.roads.map(([a, b], i) => {
    const A = pts[a],
      B = pts[b],
      dx = B[0] - A[0],
      dy = B[1] - A[1]
    const offset = (t, m) => {
      const [u, v] = mix(A, B, t)
      return [u - m * dy, v + m * dx]
    }
    const bends = {
      12: [
        [402, 624],
        [438, 596],
      ],
      20: [
        [535, 579],
        [577, 578],
        [604, 551],
      ],
      27: [
        [754, 443],
        [715, 454],
        [698, 490],
        [671, 502],
      ],
      28: [
        [782, 392],
        [780, 348],
        [806, 327],
      ],
      10: [
        [324, 640],
        [271, 650],
        [245, 684],
        [217, 687],
      ],
      8: [
        [565, 672],
        [478, 547],
        [337, 432],
      ],
      9: [
        [409, 360],
        [511, 366],
        [631, 378],
      ],
      7: [
        [709, 521],
        [805, 432],
        [841, 367],
      ],
      67: [
        [932, 867],
        [910, 780],
      ],
      68: [
        [976, 712],
        [903, 837],
      ],
    }
    const drift = (rand() - 0.5) * 0.4
    return [
      A,
      ...(bends[i] || [
        offset(0.24, drift),
        offset(0.47, drift * 0.78),
        offset(0.72, (rand() - 0.5) * 0.21),
      ]),
      B,
    ]
  })
  function trace(c, path, round = 0) {
    c.beginPath()
    c.moveTo(...path[0])
    for (let i = 1; i < path.length - 1; i++) {
      const p = path[i],
        a = path[i - 1],
        b = path[i + 1]
      if (!round) {
        c.lineTo(...p)
        continue
      }
      c.lineTo(...mix(p, a, Math.min(0.45, round / (dist(a, p) || 1))))
      c.quadraticCurveTo(
        ...p,
        ...mix(p, b, Math.min(0.45, round / (dist(b, p) || 1))),
      )
    }
    c.lineTo(...path.at(-1))
  }
  function stroke(c, path, color, width, round = 0, dash = []) {
    c.strokeStyle = color
    c.lineWidth = width
    c.setLineDash(dash)
    trace(c, path, round)
    c.stroke()
    c.setLineDash([])
  }
  function at(path, t) {
    let len = 0
    for (let i = 1; i < path.length; i++) len += dist(path[i - 1], path[i])
    let target = len * Math.min(1, Math.max(t, 0))
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1],
        b = path[i],
        l = dist(a, b)
      if (target <= l || i === path.length - 1)
        return [
          ...mix(a, b, Math.min(1, target / (l || 1))),
          Math.atan2(b[1] - a[1], b[0] - a[0]),
        ]
      target -= l
    }
    return [...path[0], 0]
  }
  function coords([a, b]) {
    return [(a - x) * scale + W / 2, (b - y) * scale + H / 2]
  }
  function box(c, px, py, w, h, r, fill, border) {
    c.beginPath()
    c.roundRect(px, py, w, h, r)
    c.fillStyle = fill
    c.fill()
    if (border) {
      c.strokeStyle = border
      c.lineWidth = 1
      c.stroke()
    }
  }
  function drawBase() {
    if (!cache) cache = document.createElement('canvas')
    cache.width = canvas.width
    cache.height = canvas.height
    const c = cache.getContext('2d'),
      r = prng(1290)
    c.setTransform(pixel, 0, 0, pixel, 0, 0)
    c.fillStyle = colors.land
    c.fillRect(0, 0, W, H)
    c.translate(W / 2 - x * scale, H / 2 - y * scale)
    c.scale(scale, scale)
    // Neighborhood street grids with irregular boundaries and minor roads.
    for (let j = -5; j <= 9; j++)
      for (let i = -6; i <= 11; i++) {
        const a = i * 139 + (j % 2) * 56,
          b = j * 134,
          angle = r() * 0.99 - 0.49
        const step = 10 + Math.floor(r() * 7)
        if (
          a < x - W / (2 * scale) - 150 ||
          b < y - H / (2 * scale) - 150 ||
          a > x + W / (2 * scale) + 150 ||
          b > y + H / (2 * scale) + 150
        )
          continue
        c.save()
        c.translate(a, b)
        c.rotate(angle)
        const gen = prng(Math.abs(i * 3889 + j * 37951) + 1403)
        const shape = [
          [-80, -59],
          [-22, -85],
          [75, -68],
          [89, 35],
          [53, 84],
          [-74, 78],
          [-80, -59],
        ]
        trace(c, shape)
        c.fillStyle = gen() < 0.4 ? colors.neighborhood : colors.district
        c.fill()
        c.clip()
        for (let v = -95; v < 94; v += step)
          for (let u = -92; u < 94; u += 24) {
            const t = gen()
            c.fillStyle =
              t < 0.04 ? colors.garden : t < 0.6 ? colors.block : colors.lot
            c.fillRect(u + 2, v + 2, 20, step - 4)
            stroke(
              c,
              [
                [u, v],
                [u + 24, v],
              ],
              colors.street,
              1.2,
            )
            if (t > 0.15)
              stroke(
                c,
                [
                  [u, v],
                  [u, v + step],
                ],
                colors.lane,
                1.3,
              )
          }
        for (let v = -95; v < 94; v += step * 4)
          stroke(
            c,
            [
              [-95, v],
              [98, v],
            ],
            colors.avenue,
            2.1,
          )
        stroke(
          c,
          [
            [4, -95],
            [4, 100],
          ],
          colors.crossStreet,
          2.3,
        )
        c.restore()
      }
    function nature(a, b, rx, ry, color, seed, tilt = 0) {
      const n = prng(seed),
        shape = []
      for (let i = 0; i < 46; i++) {
        const ang = (i / 46) * Math.PI * 2,
          rad = 0.71 + 0.14 * Math.sin(ang * 3) + n() * 0.21
        shape.push([rx * rad * Math.cos(ang), ry * rad * Math.sin(ang)])
      }
      shape.push(shape[0])
      c.save()
      c.translate(a, b)
      c.rotate(tilt)
      trace(c, shape, 3)
      c.fillStyle = color
      c.fill()
      c.lineWidth = 2
      c.strokeStyle = colors.bank
      c.stroke()
      c.restore()
    }
    for (const [a, b, u, v] of [
      [421, 331, 65, 46],
      [376, 453, 50, 48],
      [805, 853, 70, 46],
      [92, 150, 38, 74],
      [710, -38, 70, 45],
      [1114, 661, 105, 68],
      [1066, 296, 50, 62],
      [30, 683, 72, 74],
      [270, 884, 62, 47],
      [349, 172, 48, 25],
      [200, 389, 44, 29],
      [864, 372, 23, 31],
    ])
      nature(a, b, u, v, colors.park, a, 0.13)
    for (const [a, b, u, v, rot] of [
      [971, 510, 92, 36, -0.26],
      [784, 172, 36, 37, 0.38],
      [627, 801, 35, 23, 0.4],
      [187, 73, 35, 52, 0.34],
      [1156, 491, 46, 41, 0.7],
      [519, 6, 50, 26, 0],
      [303, 512, 12, 9, 0],
      [905, 852, 38, 28, 0],
      [826, 604, 30, 13, -0.3],
      [37, 885, 78, 29, -0.2],
      [1234, 180, 49, 21, 0.35],
    ])
      nature(a, b, u, v, colors.lake, a, rot)
    c.lineCap = 'round'
    c.lineJoin = 'round'
    const ring = [
      [-200, 445],
      [31, 342],
      [103, 124],
      [251, -26],
      [465, -32],
      [692, -22],
      [892, 22],
      [1023, 125],
      [1072, 256],
      [1069, 406],
      [940, 576],
      [803, 693],
      [652, 708],
      [527, 744],
      [367, 781],
      [193, 718],
      [82, 604],
      [31, 342],
      [-60, 300],
    ]
    const rail = [
      [98, -150],
      [145, 21],
      [212, 155],
      [265, 202],
      [270, 327],
      [202, 372],
      [-100, 398],
    ]
    stroke(c, rail, colors.rail, 3, 42)
    stroke(c, rail, colors.sleeper, 1.8, 42, [4, 4])
    const roads = [
      ...geometry,
      ring,
      [
        [-200, 790],
        [193, 718],
        [350, 690],
        [415, 673],
        [595, 654],
        [811, 571],
        [918, 468],
        [980, 233],
        [1141, -200],
      ],
      [
        [148, -50],
        [334, 228],
        [412, 245],
        [492, 242],
        [693, 166],
        [854, 110],
        [1210, 20],
      ],
      [
        [630, -150],
        [623, 115],
        [581, 193],
        [558, 258],
        [555, 388],
        [455, 510],
        [420, 783],
        [442, 1140],
      ],
    ]
    for (const path of roads) stroke(c, path, colors.roadEdge, 8, 17)
    for (const path of roads) stroke(c, path, colors.road, 5, 17)
    for (const path of roads) stroke(c, path, colors.center, 2.3, 17)
    for (const id of [
      2, 4, 6, 29, 30, 55, 57, 59, 62, 38, 48, 21, 20, 27, 28, 12, 10, 17, 43,
      36, 15, 54, 22, 1, 13,
    ])
      stroke(c, geometry[id], colors.mainRoad, 2.6, 10)
    stroke(c, ring, colors.ringRoad, 3.6, 45)
    for (const [a, b, txt] of [
      [574, 695, '44'],
      [166, 102, '75'],
      [895, 638, '44'],
      [131, 435, '275'],
      [994, 116, '75'],
      [384, 72, '7'],
      [731, 861, '44'],
      [439, 516, '48'],
    ]) {
      c.font = '600 10px Inter, sans-serif'
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      box(c, a - 12, b - 8, 24, 16, 4, colors.shield, colors.shieldBorder)
      c.fillStyle = colors.shieldText
      c.fillText(txt, a, b + 1)
    }
    for (const [a, b, t, angle] of [
      [950, 510, 'Bellandur Lake', -0.2],
      [808, 774, 'HOSUR ROAD', 1.1],
      [196, 343, 'MAGADI ROAD', -0.44],
      [1025, 510, 'OUTER RING ROAD', -1.18],
      [894, 29, 'RING ROAD', 0.18],
      [387, 94, 'BELLARY ROAD', -0.56],
      [309, 894, 'KANAKAPURA ROAD', -1],
      [305, 730, 'RING ROAD', 0.25],
      [609, 634, 'HOSUR ROAD', 0.95],
      [918, 393, 'OLD AIRPORT ROAD', -0.1],
      [581, 263, 'INFANTRY ROAD', -0.19],
      [426, 453, 'HOSUR ROAD', -0.45],
    ]) {
      c.save()
      c.translate(a, b)
      c.rotate(angle)
      c.fillStyle = colors.roadName
      c.font = '550 10px Inter, sans-serif'
      c.textAlign = 'center'
      c.fillText(t, 0, 0)
      c.restore()
    }
    baseDirty = false
  }
  function car(cx, cy, angle, chosen = false) {
    const c = ctx
    c.save()
    c.translate(cx, cy)
    c.rotate(angle)
    c.scale(chosen ? 1.12 : 0.91, chosen ? 1.12 : 0.91)
    c.shadowColor = colors.cabShadow
    c.shadowBlur = 4
    box(c, -13, -7, 26, 14, 5, '#080f16')
    c.shadowBlur = 0
    box(c, -12, -6, 24, 12, 4, chosen ? '#ffb441' : '#efad45')
    box(c, -8, -5, 15, 10, 3, '#182532')
    box(c, -5, -4, 9, 8, 1.5, chosen ? '#ffcd63' : '#f4bc5b')
    box(c, 9, -4, 2, 3, 1, '#fff4c6')
    box(c, 9, 1, 2, 3, 1, '#fff4c6')
    box(c, -12, -4, 2, 2, 1, '#ec7357')
    box(c, -12, 2, 2, 2, 1, '#ec7357')
    c.restore()
  }
  function pin(id, label, color) {
    const [a, b] = coords(pts[id]),
      c = ctx
    c.save()
    c.translate(a, b)
    c.fillStyle = color + '40'
    c.beginPath()
    c.arc(0, 0, 12, 0, 7)
    c.fill()
    c.fillStyle = '#ffffff'
    c.beginPath()
    c.arc(0, 0, 4.5, 0, 7)
    c.fill()
    c.translate(0, -24)
    c.rotate(Math.PI / 4)
    c.shadowColor = colors.pinShadow
    c.shadowBlur = 9
    c.beginPath()
    c.roundRect(-15, -15, 30, 30, [15, 15, 4, 15])
    c.fillStyle = color
    c.fill()
    c.shadowBlur = 0
    c.lineWidth = 1.8
    c.strokeStyle = '#fff'
    c.stroke()
    c.rotate(-Math.PI / 4)
    c.fillStyle = colors.pinText
    c.font = '800 15px Inter, sans-serif'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(label, 0, 1)
    c.restore()
  }
  function pathFor(r, i) {
    const g = geometry[r.legs[i]]
    return g[0] === pts[r.nodes[i]] ? g : [...g].reverse()
  }
  function line(r, color, approach = false) {
    if (!r?.legs.length) return
    const path = r.legs
        .flatMap((_, i) => pathFor(r, i).slice(i ? 1 : 0))
        .map(coords),
      c = ctx
    stroke(c, path, colors.outline, approach ? 6 : 10, 10)
    if (!approach) {
      c.shadowColor = colors.night ? color : '#00453440'
      c.shadowBlur = colors.night ? 8 : 3
    }
    stroke(c, path, color, approach ? 3.5 : 5.5, 10, approach ? [7, 7] : [])
    c.shadowBlur = 0
    if (!approach)
      for (const t of [0.18, 0.51, 0.79]) {
        const [a, b, theta] = at(path, t)
        c.save()
        c.translate(a, b)
        c.rotate(theta)
        stroke(
          c,
          [
            [-3, -3],
            [1, 0],
            [-3, 3],
          ],
          colors.arrow,
          2.1,
        )
        c.restore()
      }
  }
  function drive(r, sec) {
    if (!r.legs.length) return [...coords(pts[r.nodes[0]]), 0]
    for (let j = 0; j < r.legs.length; j++) {
      if (sec < r.weights[j] || j === r.legs.length - 1)
        return at(pathFor(r, j).map(coords), sec / r.weights[j])
      sec -= r.weights[j]
    }
  }
  function render() {
    if (!W || !H) return
    if (baseDirty) drawBase()
    const c = ctx
    c.setTransform(pixel, 0, 0, pixel, 0, 0)
    c.drawImage(cache, 0, 0, W, H)
    c.lineJoin = c.lineCap = 'round'
    hits = []
    const {
      routes = [],
      fleet = [],
      active = [],
      closed = [],
      edit = false,
      labels = true,
      traffic = 0,
    } = scene
    if (traffic)
      geometry.forEach((g, i) => {
        if (city.roads[i][4] === 3)
          stroke(
            c,
            g.map(coords),
            traffic === 1 ? colors.rush : colors.rain,
            3,
            9,
          )
      })
    const marked = new Set()
    for (const [i, r] of routes.entries()) {
      line(r.trip, palette[i % palette.length])
      marked.add(r.a)
      marked.add(r.b)
    }
    for (const r of routes) line(r.pickup, colors.pickup, true)
    if (labels) {
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      const occupied = []
      for (const id of [...marked, ...pts.keys()].filter(
        (v, i, arr) => arr.indexOf(v) === i,
      )) {
        const [a, b] = coords(pts[id]),
          isMark = marked.has(id)
        if (a < -40 || b < -30 || a > W + 40 || b > H + 40) continue
        const text = city.places[id][0]
        const major = [3, 5, 6, 7, 8, 15, 21, 25, 9, 1].includes(id)
        c.font =
          (isMark ? '700 14' : major ? '600 13' : '500 12') +
          'px Inter,sans-serif'
        const width = c.measureText(text).width,
          y0 = b + (isMark ? 20 : 21)
        if (
          !isMark &&
          (a < width * 0.45 ||
            a > W - width * 0.45 ||
            (a > W - 58 && b > H - 172) ||
            (b < H * 0.04 + 29 && a < 330))
        )
          continue
        const x0 = Math.max(6 + width / 2, Math.min(W - 6 - width / 2, a))
        const rect = [x0 - width / 2, y0 - 8, x0 + width / 2, y0 + 8]
        if (
          !isMark &&
          (occupied.some(
            (r) =>
              rect[0] < r[2] + 6 &&
              rect[2] > r[0] - 6 &&
              rect[1] < r[3] + 5 &&
              rect[3] > r[1] - 5,
          ) ||
            (!major && scale < 0.54))
        )
          continue
        occupied.push(rect)
        c.strokeStyle = colors.halo
        c.lineWidth = 4
        c.strokeText(text, x0, y0)
        c.fillStyle = isMark
          ? colors.label
          : major
            ? colors.major
            : colors.minor
        c.fillText(text, x0, y0)
        if (!isMark) {
          c.beginPath()
          c.arc(a, b, 3.4, 0, 7)
          c.fillStyle = colors.node
          c.stroke()
          c.fill()
        }
        if (!edit) hits.push([x0, y0, id, Math.max(width / 2, 18), 11])
      }
    }
    const stack = {}
    if (scene.showCabs !== false)
      fleet.forEach(({ at: id, busy, active: online }, i) => {
        if (!online || busy) return
        const [a, b] = coords(pts[id])
        const shift = stack[id] || 0
        stack[id] = shift + 1
        const selected = routes.some((r) => r.driver === i)
        if (selected || !marked.has(id)) {
          const px = a + shift * 14 + (marked.has(id) ? 26 : 0)
          if (selected) {
            c.beginPath()
            c.arc(px, b, 20, 0, 7)
            c.fillStyle = colors.selectedFill
            c.fill()
            c.strokeStyle = colors.selectedEdge
            c.lineWidth = 1.3
            c.stroke()
          }
          car(px, b, (-0.58 + i * 2.15) % Math.PI, selected)
        }
      })
    for (const r of active) {
      const t = r.elapsed,
        coming = t < r.pickup.time
      car(
        ...drive(coming ? r.pickup : r.trip, coming ? t : t - r.pickup.time),
        true,
      )
    }
    if (!edit)
      routes.forEach((r, i) => {
        pin(
          r.a,
          routes.length === 1 ? 'A' : String(i + 1),
          palette[i % palette.length],
        )
        pin(
          r.b,
          routes.length === 1 ? 'B' : String(i + 1),
          routes.length === 1
            ? colors.destination
            : palette[i % palette.length],
        )
      })
    geometry.forEach((g, i) => {
      if (!edit && !closed.includes(i)) return
      const locked = closed.includes(i),
        path = g.map(coords),
        [a, b] = at(path, 0.5)
      if (locked) stroke(c, path, colors.closure, 3.5, 8, [5, 5])
      if (edit || locked) {
        c.beginPath()
        c.arc(a, b, locked ? 9 : 6, 0, 7)
        c.fillStyle = locked ? colors.barrier : colors.open
        c.fill()
        c.lineWidth = 1.6
        c.strokeStyle = locked ? colors.barrierStroke : colors.openStroke
        c.stroke()
        if (locked)
          stroke(
            c,
            [
              [a - 4, b],
              [a + 4, b],
            ],
            colors.barrierMark,
            2,
          )
        if (edit) hits.push([a, b, i, 14, 14])
      }
    })
    if (!edit)
      pts.forEach((p, id) => {
        const [a, b] = coords(p)
        hits.push([a, b, id, 16, 16])
      })
  }
  function fit() {
    if (!W || !H) return
    const ids =
      scene.routes?.flatMap((r) => [
        r.a,
        r.b,
        ...(r.pickup?.nodes || []),
        ...(r.trip?.nodes || []),
      ]) || []
    let bounds = [550, 456, 1050, 895]
    if (ids.length && !scene.edit) {
      const xs = ids.map((i) => pts[i][0]),
        ys = ids.map((i) => pts[i][1]),
        l = Math.min(...xs),
        r = Math.max(...xs),
        t = Math.min(...ys),
        b = Math.max(...ys)
      bounds = [
        (l + r) / 2,
        (t + b) / 2,
        Math.max(500, r - l),
        Math.max(320, b - t),
      ]
    } else bounds = [636, 489, 1170, 1050]
    const [cx, cy, w, h] = bounds
    x = cx
    y = cy
    scale = Math.min(
      1.48,
      Math.max(
        0.18,
        Math.min(
          (W - Math.min(W * 0.27, 160)) / w,
          (H - Math.min(H * 0.37, 200)) / h,
        ),
      ),
    )
    if (W > 650 && H > 510) scale = Math.min(scale, 1.15)
    if (H <= 480) {
      scale = Math.min(scale, (H - 160) / h)
      y -= 12 / scale
    }
    baseDirty = true
    render()
  }
  function resize() {
    W = host.clientWidth
    H = host.clientHeight
    pixel = Math.min(window.devicePixelRatio || 1, 2)
    canvas.width = W * pixel
    canvas.height = H * pixel
    fit()
  }
  function zoom(f, a = W / 2, b = H / 2) {
    const prev = scale
    scale = Math.max(0.2, Math.min(scale * f, 3))
    x += (a - W / 2) * (1 / prev - 1 / scale)
    y += (b - H / 2) * (1 / prev - 1 / scale)
    baseDirty = true
    render()
  }
  const pointers = new Map()
  let drag = null,
    pinch = 0
  const getGap = () => dist(...Array.from(pointers.values()).slice(0, 2))
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, [e.offsetX, e.offsetY])
    if (pointers.size === 1) drag = [e.clientX, e.clientY, x, y]
    else {
      drag = null
      pinch = getGap()
    }
  }
  function hit(e) {
    return hits
      .filter(
        ([a, b, , w, h]) =>
          Math.abs(a - e.offsetX) < w && Math.abs(b - e.offsetY) < h,
      )
      .sort(
        (a, b) =>
          dist(a, [e.offsetX, e.offsetY]) - dist(b, [e.offsetX, e.offsetY]),
      )[0]
  }
  canvas.onpointermove = (e) => {
    if (pointers.has(e.pointerId))
      pointers.set(e.pointerId, [e.offsetX, e.offsetY])
    canvas.style.cursor = drag ? 'grabbing' : hit(e) ? 'pointer' : 'grab'
    if (pointers.size >= 2) {
      let d = getGap()
      if (d > 0 && pinch > 0) zoom(d / pinch)
      pinch = d
      return
    }
    if (!drag) return
    x = Math.max(-200, Math.min(1480, drag[2] - (e.clientX - drag[0]) / scale))
    y = Math.max(-200, Math.min(1200, drag[3] - (e.clientY - drag[1]) / scale))
    baseDirty = true
    render()
  }
  canvas.onpointerup = (e) => {
    pointers.delete(e.pointerId)
    if (drag && dist(drag, [e.clientX, e.clientY]) < 5) {
      const choice = hit(e)
      if (choice) onPick(choice[2], scene.edit)
    }
    drag = null
  }
  canvas.onpointercancel = (e) => {
    pointers.delete(e.pointerId)
    drag = null
  }
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      zoom(e.deltaY > 0 ? 0.87 : 1.15, e.offsetX, e.offsetY)
    },
    { passive: false },
  )
  new ResizeObserver(resize).observe(host)
  document.fonts.ready.then(() => {
    baseDirty = true
    render()
  })
  return {
    fit,
    zoom,
    recolor() {
      readColors()
      baseDirty = true
      render()
    },
    update(s, k) {
      scene = s
      if (k !== fitKey) {
        fitKey = k
        fit()
      } else render()
    },
  }
}
