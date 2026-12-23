/* Decorative bars fitted between the panes. The swatches and patterns
   match the factory's three widths and six standard layouts. */
(() => {
  'use strict'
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
  const state = {pattern: 5, width: 8, finish: 'gold'}
  let dialog, onPick
  const get = name => dialog.querySelector('.gh-decor-' + name)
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
    dialog.querySelectorAll('[data-gh-decor-pattern]').forEach((el,i) => el.setAttribute('aria-pressed', i === state.pattern))
    dialog.querySelectorAll('[data-gh-decor-width]').forEach(el => el.setAttribute('aria-pressed', +el.dataset.ghDecorWidth === state.width))
    dialog.querySelectorAll('[data-gh-decor-finish]').forEach(el => {
      el.hidden = !options[state.width].includes(el.dataset.ghDecorFinish)
      el.setAttribute('aria-pressed', el.dataset.ghDecorFinish === state.finish)
    })
  }
  function initialize() {
    dialog = document.createElement('dialog')
    dialog.id = 'gh-decor'
    dialog.setAttribute('aria-labelledby', 'gh-decor-title')
    const widths = Object.keys(options).map(w => `<button type="button" data-gh-decor-width="${w}">${w} мм</button>`).join('')
    const swatches = Object.entries(finishes).map(([key,[name,a,b,c,d]]) => `
      <button type="button" data-gh-decor-finish="${key}" aria-label="${name}" title="${name}">
        <span style="background:linear-gradient(130deg,${d},${b} 35%,${c} 59%,${a})"></span>
      </button>`).join('')
    dialog.innerHTML = `
      <button class="gh-decor-close" type="button" autofocus aria-label="Закрыть">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 5 14 14m0-14L5 19"/></svg>
      </button>
      <div class="gh-decor-stage">
        <img class="gh-decor-coast" alt="">
        <svg class="gh-decor-art" role="img" viewBox="-14 -12 325 475" preserveAspectRatio="xMidYMax meet"></svg>
      </div>
      <div class="gh-decor-panel">
        <h2 id="gh-decor-title">Раскладка окна</h2>
        <p>Шпросы делят окно на секции. Их устанавливают между стёклами, поэтому окно легко мыть.</p>
        <div class="gh-decor-label">Рисунок <span class="gh-decor-pattern" aria-live="polite"></span></div>
        <div class="gh-decor-layouts" role="group" aria-label="Рисунок раскладки">${patterns.map(tile).join('')}</div>
        <div class="gh-decor-label">Ширина планки</div>
        <div class="gh-decor-widths" role="group" aria-label="Ширина планки">${widths}</div>
        <div class="gh-decor-label">Цвет <span class="gh-decor-colour" aria-live="polite"></span></div>
        <div class="gh-decor-swatches" role="group" aria-label="Доступные цвета">${swatches}</div>
        <button type="button" class="gh-decor-pick">Добавить к расчёту
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12h17m-7-7 7 7-7 7"/></svg>
        </button>
      </div>`
    document.body.append(dialog)
    get('coast').src = window.ghDecorCoast || window.coastImages?.cape || 'assets/photos/cape.jpg'
    dialog.addEventListener('click', event => {
      if(event.target === dialog) {
        const r = dialog.getBoundingClientRect()
        if(event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close()
        return
      }
      const button = event.target.closest('button')
      if (!button) return
      if (button === get('close')) return dialog.close()
      if (button === get('pick')) {
        const chosen = patterns[state.pattern].name
        const title = patterns[state.pattern].arch ? chosen.toLowerCase() : '«' + chosen + '»'
        const summary = 'Раскладка ' + title + ', шпросы ' + state.width + ' мм, цвет ' + finishes[state.finish][0].toLowerCase()
        dialog.close()
        onPick?.(summary)
        return
      }
      const {ghDecorPattern, ghDecorWidth, ghDecorFinish} = button.dataset
      if (ghDecorPattern !== undefined) state.pattern = +ghDecorPattern
      if (ghDecorWidth) {
        state.width = +ghDecorWidth
        if (!options[state.width].includes(state.finish)) state.finish = 'white'
      }
      if (ghDecorFinish) state.finish = ghDecorFinish
      paint()
    })
  }
  window.openDecor = callback => {
    if (!dialog) initialize()
    onPick = callback
    paint()
    dialog.showModal()
    dialog.scrollTop = 0
    get('panel').scrollTop = 0
  }
})()
