// All visitor and model text is inserted using textContent. Only our static
// markup and bundled SVG icons are used to construct controls.
function mountChat() {
  const bot = rideAdvisor(city, engine)
  const ai = !!document.querySelector('meta[name="ride-ai"]')
  const mark = `<svg width="25" height="25" viewBox="0 0 28 28" fill="none" aria-hidden="true"><path d="M17.4 4.6a11 11 0 0 0-4-.7C6.9 3.9 2.5 8.2 2.5 14c0 2.3.8 4.3 2.3 6l-1 5.2 5.7-2a13 13 0 0 0 4.1.8c6.3 0 11-4.1 11-10 0-.9-.1-1.6-.3-2.4" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><path d="m22 0 1.6 4.1L28 6l-4.4 1.7L22 12l-1.7-4.3L16 6l4.3-1.9Z" fill="currentColor"/><path d="M10 12v2m7-2v2m-6 3.3q2.5 2.2 5 0" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/></svg>`
  const sendIcon = `<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20V4m-7 7 7-7 7 7"/></svg>`
  const launch = document.createElement('button')
  launch.id = 'miloLaunch'
  launch.title = 'Ask Milo'
  launch.setAttribute('aria-label', 'Ask Milo')
  launch.setAttribute('aria-controls', 'milo')
  launch.setAttribute('aria-expanded', 'false')
  launch.innerHTML = mark + '<span>Ask Milo</span>'
  $('tools').append(launch)
  const panel = document.createElement('section')
  panel.id = 'milo'
  panel.hidden = true
  panel.setAttribute('aria-label', 'Milo ride assistant')
  panel.innerHTML = `<div class="miloHead">
    <div class="miloMark">${mark}</div>
    <div class="miloTitle"><b>Milo</b><span>${ai ? 'Ride guide + local AI' : 'On-device ride guide'}</span></div>
    <button type="button" title="New chat" aria-label="New chat" id="miloClear">${ic('RotateCcw', 17)}</button>
    <button type="button" title="Close chat (Esc)" aria-label="Close chat" id="miloClose">${ic('X', 20)}</button>
  </div>
  <div class="miloBar">${ic('Activity', 16)}<span id="miloLive"></span></div>
  <div id="miloScroll"><div id="miloWelcome"></div><div id="miloLog" role="log" aria-label="Conversation" aria-live="polite" aria-relevant="additions"></div><div id="miloNext"></div></div>
  <div class="miloBottom">
    <form id="miloForm"><textarea id="miloInput" rows="1" aria-label="Ask about your ride" maxlength="500" placeholder="Ask about your ride…" enterkeyhint="send"></textarea><button type="submit" id="miloSend" aria-label="Send message" disabled>${sendIcon}</button></form>
    <div class="miloHint">${ai ? 'Local AI can make mistakes. Check your quote.' : 'Simulated rides only · Chat clears on reload'}</div>
  </div>`
  document.body.append(panel)
  const field = $('miloInput'),
    send = $('miloSend'),
    feed = $('miloScroll'),
    log = $('miloLog'),
    welcome = $('miloWelcome'),
    next = $('miloNext')
  const prompts = [
    ['Wallet', 'Fare breakdown'],
    ['CarFront', 'Who’s nearest?'],
    ['Route', 'Compare routes'],
    ['CircleHelp', 'How do I book?'],
  ]
  const recent = []
  let inflight = null,
    ticker = null
  function sync() {
    const first = active().find((t) => t.id === spotlight) || active()[0]
    const cars = ready()
    const context = first
      ? `${shortId(first.id)} · ${paused ? 'Paused' : speed + '×'} · ${mins(first.end - state.clock)} to drop-off`
      : `${profiles[state.traffic]}${state.traffic === 0 ? ' traffic' : ''} · ${cars} ${cars === 1 ? 'car' : 'cars'} available · ${state.closed.length} closed ${state.closed.length === 1 ? 'road' : 'roads'}`
    if ($('miloLive').textContent !== context)
      $('miloLive').textContent = context
  }
  function bottom() {
    feed.scrollTop = feed.scrollHeight
  }
  function resize() {
    field.style.height = 'auto'
    field.style.height = Math.min(field.scrollHeight, 96) + 'px'
    send.disabled = !inflight && !field.value.trim()
  }
  function quick(group, text, fn, icon) {
    const b = document.createElement('button')
    b.type = 'button'
    if (icon) b.innerHTML = ic(icon, 16)
    b.append(document.createTextNode(text))
    b.onclick = fn
    group.append(b)
    return b
  }
  function clear() {
    const old = inflight
    inflight = null
    old?.abort()
    bot.reset()
    recent.length = 0
    log.replaceChildren()
    next.replaceChildren()
    field.value = ''
    readyToSend()
    welcome.hidden = false
    welcome.innerHTML = `<h2>Hi, I’m Milo.</h2><p>Ask me about a fare, a route or your driver. Try “PESU to MG Road” and then “What if it rains?”</p><div class="miloTopics"></div>`
    if (ai)
      welcome
        .querySelector('p')
        .append(' Start a message with /ai to ask the local model directly.')
    const start = active().length
      ? [['Navigation', 'My trip status'], ...prompts.slice(0, 3)]
      : prompts
    for (const [icon, text] of start)
      quick(welcome.lastElementChild, text, () => ask(text), icon)
    feed.scrollTop = 0
  }
  function fitKeyboard() {
    const view = window.visualViewport
    if (view && !panel.hidden) {
      panel.classList.toggle('compact', view.height < 570 && innerWidth <= 800)
      panel.style.setProperty('--miloVisible', view.height + 'px')
      panel.style.setProperty('--miloTop', view.offsetTop + 'px')
    }
  }
  function show(open) {
    panel.hidden = !open
    launch.setAttribute('aria-expanded', String(open))
    clearInterval(ticker)
    if (open) {
      if (!log.childElementCount) clear()
      sync()
      ticker = setInterval(sync, 500)
      fitKeyboard()
      resize()
      bottom()
      if (matchMedia('(pointer: fine)').matches)
        field.focus({ preventScroll: true })
      else $('miloClose').focus({ preventScroll: true })
    } else launch.focus({ preventScroll: true })
  }
  function bubble(from, text) {
    const el = document.createElement('div')
    el.className = 'miloMessage ' + from
    el.textContent = text
    log.append(el)
    while (log.children.length > 48) log.firstElementChild.remove()
    bottom()
    return el
  }
  function readyToSend() {
    send.innerHTML = sendIcon
    send.setAttribute('aria-label', 'Send message')
    field.readOnly = false
    log.setAttribute('aria-busy', 'false')
    resize()
  }
  function suggestions(result, generated) {
    next.replaceChildren()
    if (result?.preview) {
      const r = result.preview
      quick(
        next,
        'Preview ride',
        () => {
          if (request.a !== r.a || request.kind !== r.kind) chosen = -1
          request = { ...r }
          batch = false
          show(false)
          clickAction('tab:0')
          mapView.fit()
          note('Preview ready. Choose Dispatch ride to start.')
        },
        'MapPinned',
      ).className = 'miloAction'
    } else if (result?.view) {
      const i = ['Dispatch', 'Fleet', 'Trips', 'Analytics'].indexOf(result.view)
      if (i >= 0)
        quick(
          next,
          'Open ' + result.view,
          () => {
            if (i === 0) batch = false
            show(false)
            clickAction('tab:' + i)
          },
          'ArrowUpRight',
        ).className = 'miloAction'
    }
    const chips = result?.chips || [
      'How do I book?',
      'Compare cars',
      'My trip status',
    ]
    for (const label of chips) quick(next, label, () => ask(label))
    if (ai && !generated)
      quick(
        next,
        'Explain more',
        () => ask('Explain that in simpler terms.', true),
        'Sparkles',
      )
    bottom()
  }
  async function generate(line, target, signal) {
    const plan = engine.plan([request], state.fleet).rows[0]
    const snapshot = {
      pickup: nameAt(request.a),
      destination: nameAt(request.b),
      vehicle: vehicles[request.kind][0],
      traffic: profiles[state.traffic],
      freeDrivers: ready(),
      activeTrips: active().length,
      quoteINR: plan.price,
      rideMinutes: plan.trip ? Math.ceil(plan.trip.time / 60) : null,
      closedRoads: state.closed.length,
    }
    const messages = [...recent.slice(-6), { role: 'user', content: line }]
    const res = await fetch('/api/chat', {
      method: 'POST',
      signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages, snapshot }),
    })
    return readMiloResponse(res, (answer) => {
      const nearEnd =
        feed.scrollHeight - feed.scrollTop - feed.clientHeight < 65
      target.textContent = answer
      if (nearEnd) bottom()
    })
  }
  async function ask(value, forceAI = false) {
    const line = value.trim()
    if (inflight || !line) return
    field.value = ''
    resize()
    welcome.hidden = true
    next.replaceChildren()
    bubble('rider', line)
    if (!panel.hidden) field.focus({ preventScroll: true })
    // A direct local-model question is available even when the guide
    // recognizes individual words in it.
    const direct = ai && /^\/ai\s+./i.test(line)
    const result =
      forceAI || direct
        ? null
        : bot.answer(line, { state, request, chosen, queue, batch, spotlight })
    let answer = result?.text,
      generated = false
    if (!answer && ai) {
      const ctrl = (inflight = new AbortController())
      const timeout = setTimeout(() => ctrl.abort('timeout'), 90000)
      send.disabled = false
      send.setAttribute('aria-label', 'Stop response')
      send.innerHTML =
        '<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><rect x="1" y="1" width="12" height="12" rx="2" fill="currentColor"/></svg>'
      field.readOnly = true
      log.setAttribute('aria-busy', 'true')
      const target = bubble('guide', 'Checking with local AI…')
      target.classList.add('fromModel')
      try {
        answer = await generate(
          direct ? line.slice(4).trim() : line,
          target,
          ctrl.signal,
        )
        generated = true
      } catch {
        target.textContent =
          ctrl.signal.reason === 'stop'
            ? 'Response stopped.'
            : 'Local AI isn’t responding. Check that Ollama is running with qwen2.5:1.5b. You can still ask me about rides, routes and fares.'
      } finally {
        clearTimeout(timeout)
        if (inflight === ctrl) {
          inflight = null
          readyToSend()
        }
      }
      if (!target.isConnected) return
    } else {
      bubble(
        'guide',
        answer ||
          'I’m a guide to this simulator. Ask about a fare, a trip or a control. For example, “How do I close a road?” or “What’s the price from HSR to Whitefield?”',
      )
    }
    if (answer) {
      recent.push(
        { role: 'user', content: line },
        { role: 'assistant', content: answer.slice(0, 1800) },
      )
      if (recent.length > 6) recent.splice(0, 2)
    }
    suggestions(result, generated)
  }
  launch.onclick = () => show(panel.hidden)
  $('miloClear').onclick = () => {
    clear()
    field.focus({ preventScroll: true })
  }
  $('miloClose').onclick = () => show(false)
  $('miloForm').onsubmit = (e) => {
    e.preventDefault()
    if (inflight) inflight.abort('stop')
    else ask(field.value)
  }
  field.oninput = resize
  field.onkeydown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault()
      if (!inflight) ask(field.value)
    }
  }
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !panel.hidden && !$('dialog').open) show(false)
  })
  window.addEventListener('simulationreset', () => {
    clear()
    if (!panel.hidden) show(false)
  })
  window.visualViewport?.addEventListener('resize', fitKeyboard)
  window.visualViewport?.addEventListener('scroll', fitKeyboard)
}

// A transport chunk may split a line or even a single UTF-8 character.
async function readMiloResponse(res, update) {
  if (!res.ok || !res.body) throw Error('Local AI unavailable')
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = '',
    answer = ''
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) throw Error('Local AI stopped')
      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split('\n')
      buffer = lines.pop()
      for (const raw of lines) {
        const part = JSON.parse(raw)
        if (part.error) throw Error('Local AI unavailable')
        if (part.text) {
          answer += part.text
          update(answer)
        }
        if (part.done && answer.trim()) return answer.trim()
      }
    }
  } finally {
    reader.releaseLock()
  }
}
if (typeof document !== 'undefined') mountChat()
if (typeof module !== 'undefined') module.exports = readMiloResponse
