// Product tools run locally. Only an explicit choice transfers the layout to the quote.
(function () {
  'use strict'
  const copy = document.querySelector('[data-copy-address]')
  if (copy) {
    const link = copy.previousElementSibling
    copy.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(link.textContent)
        copy.textContent = 'Адрес скопирован'
      } catch {
        const range = document.createRange()
        range.selectNodeContents(link)
        const selection = window.getSelection()
        selection.removeAllRanges()
        selection.addRange(range)
        copy.textContent = 'Скопируйте выделенный адрес'
        try {
          if (document.execCommand('copy')) {
            selection.removeAllRanges()
            copy.textContent = 'Адрес скопирован'
          }
        } catch { /* Leave the address selected for manual copy. */ }
      }
    })
  }
  if (!document.querySelector('#lab')) return
  setupDecor()
  setupLab()
})()

function setupDecor() {
  const patterns = [
    { name: 'Крест', x: [150], y: [225] },
    { name: 'Решётка', x: [150], y: [150, 300] },
    { name: 'Мелкая решётка', x: [100, 200], y: [112.5, 225, 337.5] },
    { name: 'Английская', x: [57, 243], y: [57, 393] },
    { name: 'Верхняя фрамуга', x: [100, 200], y: [150], topOnly: true },
    { name: 'Арка «солнышко»', x: [150], y: [150], arch: true }
  ]
  const finishes = {
    white:     ['Белый',     '#aaaca9', '#fffefa', '#eeece4', '#d2cdc4'],
    gold:      ['Золото',    '#866123', '#fff0b5', '#e4bb64', '#b68538'],
    silver:    ['Серебро',   '#707579', '#f5f6f7', '#bcc3c8', '#8c959e'],
    brown:     ['Коричневый','#36190e', '#ac8063', '#714633', '#4b2b1d'],
    anthracite:['Антрацит',  '#181c20', '#787e85', '#3c434b', '#24272c']
  }
  const options = {8: ['white','gold','silver'], 18: ['white','brown','anthracite'], 25: ['white']}
  const state = {pattern: 5, width: 8, finish: 'silver'}
  const editor = document.querySelector("#decor")
  const get = name => editor.querySelector('.gh-decor-' + name)
  const outline = p => (p.arch ? 'M0 150A150 150 0 0 1 300 150' : 'M0 0H300') + 'V450H0Z'
  function lines(p) {
    const bars = p.x.map(x => [x, 0, x, p.topOnly ? 150 : 450])
    p.y.forEach(y => bars.push([0,y,300,y]))
    if (p.arch) bars.push([150,150,43.934,43.934], [150,150,256.066,43.934])
    return bars
  }
  function tile(p, i) {
    const path = lines(p).map(([x,y,a,b]) => 'M'+x+' '+y+'L'+a+' '+b).join(' ')
    return `<button type="button" aria-label="${p.name}" title="${p.name}" data-gh-decor-pattern="${i}">
      <svg viewBox="-12 -12 324 474" aria-hidden="true"><path d="${outline(p)}" stroke-width="16"/><path d="${path}" stroke-width="13"/></svg>
    </button>`
  }

  // Draw all the decorative profiles on one plane, between the inner spacer
  // and front sheet. The edge highlight stays parallel to each bar, even on rays.
  function drawing(p, width, finish) {
    const [ , edge, gloss, face, shade ] = finishes[finish]
    const b = width * .45
    const bars = lines(p).map(([x,y,a,c]) => {
      const length = Math.hypot(a-x, c-y)
      const angle = Math.atan2(c-y, a-x)*180/Math.PI
      return `<rect transform="translate(${x} ${y}) rotate(${angle})" y="${-b/2}" width="${length}" height="${b}" />`
    }).join('')
    const clips = p.arch
      ? '<path d="M140 150a10 10 0 1 1 20 0v3h-20Z" />'
      : p.x.map(x => p.y.map(y => `<rect x="${x-.65*b}" y="${y-.65*b}" rx=".85" width="${1.3*b}" height="${1.3*b}" />`).join('')).join('')
    const profile = outline(p)
    return `<defs>
      <linearGradient id="gh-decor-metal" x2="0" y2="1">
        <stop stop-color="${gloss}"/><stop offset=".13" stop-color="${face}"/>
        <stop offset=".76" stop-color="${face}"/><stop offset=".89" stop-color="${shade}"/>
        <stop offset="1" stop-color="${edge}"/>
      </linearGradient>
      <linearGradient id="gh-decor-spacer" x2=".95" y2=".31">
        <stop stop-color="#f9f9ee"/><stop offset=".21" stop-color="#707d79"/>
        <stop offset=".49" stop-color="#dee9e7"/><stop offset=".91" stop-color="#7c8682"/>
        <stop offset="1" stop-color="#dee1d5"/>
      </linearGradient>
      <linearGradient id="gh-decor-reflection" x1="0" y1=".04" x2=".84" y2=".57">
        <stop stop-color="#d8fbf5" stop-opacity=".5"/><stop offset=".21" stop-color="#eafffb" stop-opacity=".16"/>
        <stop offset=".215" stop-color="#dafff8" stop-opacity=".02"/><stop offset=".24" stop-color="#defff5" stop-opacity=".12"/>
        <stop offset=".27" stop-color="#e6fffe" stop-opacity=".12"/><stop offset=".275" stop-color="#d3fff2" stop-opacity=".015"/>
        <stop offset=".78" stop-color="#8ecbcc" stop-opacity=".06"/><stop offset=".79" stop-color="#ebfff8" stop-opacity=".21"/>
        <stop offset="1" stop-color="#c1eaff" stop-opacity=".04"/>
      </linearGradient>
      <linearGradient id="gh-decor-polish" x2=".25" y2="1">
        <stop stop-color="#f1ffff"/><stop offset=".32" stop-color="#184d51"/>
        <stop offset=".7" stop-color="#538e89"/><stop offset="1" stop-color="#022826"/>
      </linearGradient>
      <linearGradient id="gh-decor-cast" x2="0" y2="1">
        <stop stop-color="#18110f" stop-opacity=".58"/>
        <stop offset=".18" stop-color="#553b2c" stop-opacity=".26"/>
        <stop offset="1" stop-color="#503328" stop-opacity="0"/>
      </linearGradient>
      <path id="gh-decor-perimeter" d="${profile}"/>
      <clipPath id="gh-decor-mask"><path d="${profile}"/></clipPath>
      <g id="gh-decor-bars">${bars}</g>
    </defs>
    <path d="M-10 454H308L234 485H-89Z" fill="url(#gh-decor-cast)"/>
    <path d="M-11 454H307L291 459H-23Z" fill="#141e1b" opacity=".45"/>
    <g fill="none">
      <use href="#gh-decor-perimeter" x="-4" y="-2" stroke="#092422" stroke-width="14"/>
      <use href="#gh-decor-perimeter" x="-4" y="-2" stroke="url(#gh-decor-polish)" stroke-width="13"/>
      <use href="#gh-decor-perimeter" x="-3" y="-1" stroke="#ddfffb" stroke-width="12"/>
      <use href="#gh-decor-perimeter" x="-2" y="-1" stroke="#161d1b" stroke-width="13"/>
      <use href="#gh-decor-perimeter" stroke="url(#gh-decor-spacer)" stroke-width="8"/>
      <use href="#gh-decor-perimeter" stroke="#394a49" stroke-width="1.5" stroke-dasharray="1 2.3"/>
    </g>
    <g clip-path="url(#gh-decor-mask)">
      <use href="#gh-decor-perimeter" fill="#287e81" fill-opacity=".09"/>
      <use href="#gh-decor-bars" x="-1.2" y=".9" fill="${edge}" stroke="#161e23" stroke-width=".58" stroke-opacity=".48"/>
      <use href="#gh-decor-bars" fill="url(#gh-decor-metal)" stroke="${gloss}" stroke-width=".26"/>
      <g fill="url(#gh-decor-metal)" stroke="${edge}" stroke-width=".5">${clips}</g>
      <use href="#gh-decor-perimeter" fill="none" stroke="#172825" stroke-width="2.8"/>
    </g>
    <use href="#gh-decor-perimeter" x="2" y="1" stroke="#101c1b" stroke-width="11" fill="none"/>
    <use href="#gh-decor-perimeter" x="2" y="1" stroke="#8bd8ce" stroke-width="9.5" fill="url(#gh-decor-reflection)"/>
    <use href="#gh-decor-perimeter" x="2" y="1" stroke="url(#gh-decor-polish)" stroke-width="8.7" fill="none"/>
    <use href="#gh-decor-perimeter" x="2" y="1" stroke="#1b2727" stroke-width="6.8" fill="none"/>
    <use href="#gh-decor-perimeter" x="2" y="1" stroke="#505a5a" stroke-width="4.3" stroke-opacity=".44" fill="none"/>`
  }
  function paint() {
    const pattern = patterns[state.pattern]
    const name = finishes[state.finish][0]
    const art = get('art')
    art.innerHTML = drawing(pattern, state.width, state.finish)
    art.setAttribute('aria-label', pattern.name + ', ' + state.width + ' мм, цвет ' + name.toLowerCase())
    get('pattern').textContent = pattern.name
    get('colour').textContent = name
    editor.querySelectorAll('[data-gh-decor-pattern]').forEach((el,i) => el.setAttribute('aria-pressed', i === state.pattern))
    editor.querySelectorAll('[data-gh-decor-width]').forEach(el => el.setAttribute('aria-pressed', +el.dataset.ghDecorWidth === state.width))
    editor.querySelectorAll('[data-gh-decor-finish]').forEach(el => {
      el.hidden = !options[state.width].includes(el.dataset.ghDecorFinish)
      el.setAttribute('aria-pressed', el.dataset.ghDecorFinish === state.finish)
    })
  }
  get('layouts').innerHTML = patterns.map(tile).join('')
  get('widths').innerHTML = Object.keys(options).map(w => `<button type="button" data-gh-decor-width="${w}">${w} мм</button>`).join('')
  get('swatches').innerHTML = Object.entries(finishes).map(([key,[name,a,b,c,d]]) => `
    <button type="button" data-gh-decor-finish="${key}" aria-label="${name}" title="${name}">
      <span style="background:linear-gradient(130deg,${d},${b} 35%,${c} 59%,${a})"></span>
    </button>`).join('')
  function update() {
    paint()
    const {name, arch} = patterns[state.pattern]
    const title = arch ? name.toLowerCase() : '«' + name + '»'
    const summary = 'Раскладка ' + title + ', шпросы ' + state.width + ' мм, цвет ' + finishes[state.finish][0].toLowerCase()
    const pick = get('pick')
    pick.href = 'index.html?decor=' + encodeURIComponent(summary) + '#quote'
    pick.onclick = () => {
      try {
        sessionStorage.setItem('formula:decor', summary)
        if (location.protocol !== 'file:') pick.href = 'index.html#quote'
      } catch { /* The query string handles restricted storage. */ }
    }
  }
  editor.addEventListener('click', event => {
    const button = event.target.closest('button')
    if (!button) return
    const {ghDecorPattern, ghDecorWidth, ghDecorFinish} = button.dataset
    if (ghDecorPattern !== undefined) state.pattern = +ghDecorPattern
    if (ghDecorWidth) {
      state.width = +ghDecorWidth
      if (!options[state.width].includes(state.finish)) state.finish = 'white'
    }
    if (ghDecorFinish) state.finish = ghDecorFinish
    update()
  })
  update()
}

function setupLab() {
  // Formula, Rw, Ctr, Ug. Source: STiS Comfort, p. 2 (see THIRD_PARTY.md).
  const examples = [
    ['4–16–4', 30, -4, 2.7],
    ['4–10–4–10–4', 33, -7, 1.8],
    ['4 MF NTRL S–14 Ar–4–14 Ar–И4', 33, -7, 0.6],
    ['4 MF NTRL S–16 Ar–4.4.1', 40, -6, 1]
  ]
  const lab = document.getElementById('lab')
  const get = id => lab.querySelector('#' + id)
  const spec = get('lab-type'), play = get('play'), wave = get('wave')
  const ctx = wave.getContext('2d')
  const areaInput = get('lab-area')
  try {
    const draft = JSON.parse(sessionStorage.getItem('formula:quote') || '{}')
    const area = draft.width * draft.height * draft.quantity / 1e6
    if (!draft.unknown && Number.isFinite(area) && area >= .01) {
      if (area > 30) areaInput.max = Math.ceil(area)
      areaInput.value = area.toFixed(2)
    }
  } catch { /* No draft; the labelled sample is independent of the order. */ }

  let audio, clip, node, gain, fft, buffer, frame
  let indoor = false, playing = false, run = 0
  const fmt = (n, d = 1) => n.toLocaleString('ru-RU', {maximumFractionDigits: d})
  function calculate() {
    const [formula, rw, ctr, ug] = examples[spec.value]
    const area = Number(areaInput.value)
    const delta = Number(get('room').value) - Number(get('outside').value)
    const watts = ug * area * Math.abs(delta)
    get('lab-formula').textContent = formula
    get('heat-title').textContent = delta < 0 ? 'Приток тепла' : 'Теплопотери'
    get('watts').textContent = (watts > 0 && watts < .1 ? '< 0,1' : fmt(watts)) + ' Вт'
    get('metric').textContent = 'Для центра стеклопакета Ug ' + fmt(ug) + ' Вт/(м²·К)'
    for (const id of ['room', 'outside', 'lab-area']) {
      const field = get(id)
      const value = Number(field.value)
      const text = field === areaInput ? fmt(value, 2) + ' м²' : (value > 0 ? '+' : '') + value + ' °C'
      field.previousElementSibling.textContent = text
      field.setAttribute('aria-valuetext', text)
    }
    get('loss').textContent = '−' + (rw + ctr) + ' дБ'
    get('street').setAttribute('aria-pressed', !indoor)
    get('inside').setAttribute('aria-pressed', indoor)
    if (gain) {
      const t = audio.currentTime
      gain.gain.cancelScheduledValues(t)
      gain.gain.setTargetAtTime(.72 * (indoor ? Math.pow(10, -(rw + ctr) / 20) : 1), t, .045)
    }
    if (!playing) paint()
  }
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  function paint() {
    ctx.clearRect(0, 0, wave.width, wave.height)
    if (playing) fft.getByteTimeDomainData(buffer)
    ctx.fillStyle = indoor ? '#d8ff46' : '#f3f6f7'
    for (let i = 0; i < 60; i++) {
      const mag = playing ? Math.max(3, Math.min(84, Math.abs(buffer[4*i] - 128) * 3))
                          : 3 + Math.abs(Math.sin(i*.65)*Math.sin(i*.29)) * (indoor ? 12 : 72)
      ctx.fillRect(1 + i * 7, 45 - mag / 2, 3.5, mag)
    }
    if (playing && !motion.matches) frame = requestAnimationFrame(paint)
  }
  function stop() {
    ++run
    playing = false
    cancelAnimationFrame(frame)
    if (node) { node.stop(); node.disconnect(); node = null }
    play.setAttribute('aria-pressed', false)
    play.setAttribute('aria-label', 'Включить запись улицы')
    play.querySelector('path').setAttribute('d','M7 4v16l13-8z')
    if (audio) audio.suspend().catch(() => {})
    paint()
  }
  play.onclick = async () => {
    if (playing) return stop()
    const request = ++run
    try {
      play.disabled = true
      if (!audio) {
        audio = new (window.AudioContext || window.webkitAudioContext)()
        gain = audio.createGain()
        fft = audio.createAnalyser()
        fft.fftSize = 512
        buffer = new Uint8Array(fft.fftSize)
        gain.connect(fft)
        fft.connect(audio.destination)
      }
      await audio.resume()
      if (!clip) {
        const raw = window.roadMP3 ? Uint8Array.from(atob(window.roadMP3), c => c.charCodeAt(0)).buffer
                                    : await (await fetch('assets/sound/road.mp3')).arrayBuffer()
        clip = await audio.decodeAudioData(raw)
      }
      if (request !== run || document.hidden) return
      node = audio.createBufferSource()
      node.buffer = clip
      node.loop = true
      node.connect(gain)
      gain.gain.value = 0
      calculate()
      node.start()
      playing = true
      paint()
      play.setAttribute('aria-pressed', true)
      play.setAttribute('aria-label', 'Остановить звук')
      play.querySelector('path').setAttribute('d','M6 4h4v16H6zM14 4h4v16h-4z')
      get('hear').textContent = 'Для сравнения выберите вариант с триплексом. У первых трёх примеров ослабление шума одинаковое.'
    } catch {
      stop()
      get('hear').textContent = 'Запись не открылась. Попробуйте ещё раз или сравните значения в дБ.'
    } finally { play.disabled = false }
  }
  get('inside').onclick = () => { indoor = true; calculate() }
  get('street').onclick = () => { indoor = false; calculate() }
  lab.addEventListener('input', calculate)
  lab.addEventListener('change', calculate)
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop() })
  window.addEventListener('pagehide', stop)
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting && (playing || play.disabled)) stop()
    }).observe(lab)
  }
  calculate()
}
