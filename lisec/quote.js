/* A static site can prepare a message, never confirm that it reached the plant. */
(() => {
  'use strict'
  const section = document.getElementById('quote')
  if (!section) return
  const get = selector => section.querySelector(selector)
  const form = get('form')
  const width = get('#width'), height = get('#height'), quantity = get('#quantity')
  const unknown = get('#unknown'), city = get('#city'), contact = get('#contact')
  const supply = get('#supply'), comment = get('#comment'), area = get('#area')
  const email = get('.q-mail a'), address = email.textContent.trim()
  const modes = [...form.querySelectorAll('[data-request]')]
  const error = get('#q-error')
  const savedFields = [width, height, quantity, supply, city, contact, comment]
  const storageKey = 'formula:quote'
  const decorKey = 'formula:decor'
  function read(key) {
    try { return sessionStorage.getItem(key) || '' } catch { return '' }
  }
  function save(key, value) {
    try {
      if (value) sessionStorage.setItem(key, value)
      else sessionStorage.removeItem(key)
    } catch { /* Private tabs may disable persistent browser APIs. */ }
  }
  let draft = {}
  try { draft = JSON.parse(read(storageKey)) || {} } catch {}
  for (const field of savedFields) {
    if (typeof draft[field.name] === 'string') field.value = draft[field.name]
  }
  unknown.checked = !!draft.unknown
  let measured = !!draft.measured, spec = draft.mode === 'spec'
  let choice = draft.choice || '', decor = read(decorKey)
  const url = new URL(location.href)
  if (url.searchParams.has('decor')) {
    decor = url.searchParams.get('decor').slice(0,250)
    save(decorKey, decor)
    spec = false
    url.searchParams.delete('decor')
    try { history.replaceState(history.state, '', url.href) } catch {}
  }

  function storeDraft() {
    const data = { measured, mode: spec ? 'spec' : 'size', choice, unknown: unknown.checked }
    for (const field of savedFields) data[field.name] = field.value
    save(storageKey, JSON.stringify(data))
  }
  function sizeReady() {
    return !spec && !unknown.checked && [width,height,quantity].every(field => field.validity.valid)
  }
  const format = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 6 })
  function renderLetter() {
    const known = sizeReady()
    const total = known ? format.format(width.valueAsNumber * height.valueAsNumber * quantity.valueAsNumber / 1e6) + ' м²' : ''
    area.textContent = total ? 'Общая площадь — ' + total : ''
    get('#measured').hidden = !measured || !known
    const subject = spec ? 'Расчёт партии стеклопакетов по спецификации' :
      unknown.checked ? 'Подбор стеклопакета без размеров' : 'Расчёт стоимости стеклопакетов'
    const lines = ['Здравствуйте!', '']
    if (spec) {
      lines.push('Прошу рассчитать партию стеклопакетов по спецификации и уточнить срок поставки.')
      if (supply.value) lines.push('Желаемая дата поставки — ' + supply.value.split('-').reverse().join('.'))
    } else {
      lines.push(unknown.checked ? 'Помогите подобрать стеклопакет. Размеров пока нет.' :
        'Прошу рассчитать стоимость стеклопакетов и уточнить сроки изготовления.')
      if (known) {
        lines.push((measured ? 'Примерный размер по фото' : 'Ширина × высота') + ' — ' +
                   width.value + ' × ' + height.value + ' мм')
        lines.push('Количество — ' + quantity.value + ' шт.', 'Общая площадь — ' + total)
      }
    }
    if (choice) lines.push('Задача — ' + choice)
    if (decor) lines.push(decor)
    if (city.value.trim()) lines.push('Город — ' + city.value.trim())
    if (comment.value.trim()) lines.push('', comment.value.trim())
    if (contact.value.trim()) lines.push('', 'Для связи — ' + contact.value.trim())
    get('.q-subject').textContent = subject
    get('.q-message').textContent = lines.join('\n')
    email.href = 'mailto:' + address + '?subject=' + encodeURIComponent(subject) +
      '&body=' + encodeURIComponent(lines.join('\r\n'))
    storeDraft()
  }
  function clearErrors() {
    error.textContent = ''
    form.querySelectorAll('[aria-invalid]').forEach(field => {
      field.removeAttribute('aria-invalid')
      field.removeAttribute('aria-describedby')
    })
  }
  function update() {
    clearErrors()
    modes.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.request === (spec ? 'spec' : 'size'))))
    get('#q-size').hidden = spec
    get('#q-spec').hidden = !spec
    get('.q-dims').hidden = unknown.checked
    width.disabled = height.disabled = quantity.disabled = spec || unknown.checked
    supply.disabled = !spec
    unknown.disabled = spec
    for (const [selector, value] of [['#q-choice', choice], ['#q-decor', decor]]) {
      const field = get(selector)
      field.textContent = value
      field.parentElement.hidden = !value
    }
    get('button[type=submit] span').textContent = spec ? 'Подготовить письмо' : 'Открыть письмо'
    get('#q-tip').textContent = spec ? 'Прикрепите файл в почтовом приложении. Проверьте и отправьте письмо.' :
      'Проверьте и отправьте письмо в почтовом приложении.'
    renderLetter()
  }
  window.quote = {
    mode(value) { spec = value === 'spec'; update() },
    choice(value) { choice = value || ''; update() },
    unknown(value) { unknown.checked = Boolean(value); update() },
    decor(value) { decor = value || ''; save(decorKey, decor); update() },
    focus() { get('[aria-pressed=true]').focus({ preventScroll: true }) }
  }
  modes.forEach(button => button.addEventListener('click', () => window.quote.mode(button.dataset.request)))
  for (const item of ['choice','decor']) {
    get('#q-' + item).nextElementSibling.addEventListener('click', () => {
      window.quote[item]('')
      comment.focus({ preventScroll: true })
    })
  }
  form.addEventListener('input', event => {
    if (event.target === unknown) return
    if (event.target === width || event.target === height) measured = false
    clearErrors()
    renderLetter()
  })
  unknown.addEventListener('change', update)
  get('#measure').addEventListener('click', () => {
    window.openMeasure((w,h) => {
      width.value = w
      height.value = h
      unknown.checked = false
      measured = true
      update()
    })
  })

  function validate() {
    const invalid = (field, message) => {
      field.setAttribute('aria-invalid', 'true')
      field.setAttribute('aria-describedby', 'q-error')
      field.closest('.q-dims, .q-fields, #q-spec').after(error)
      error.textContent = message
      field.focus()
      return false
    }
    if (!spec && !unknown.checked) {
      for (const [field, name] of [[width,'ширину в мм'], [height,'высоту в мм'], [quantity,'количество']]) {
        if (!field.validity.valid) return invalid(field, 'Укажите ' + name + ' целым числом от 1 до 99 999.')
      }
    }
    if (spec && !supply.validity.valid) return invalid(supply, 'Укажите дату поставки полностью или оставьте поле пустым.')
    if (!city.value.trim()) return invalid(city, 'Укажите город доставки.')
    const value = contact.value.trim()
    const isPhone = /^\+?[\d\s()–-]+$/.test(value) && /^\d{7,15}$/.test(value.replace(/\D/g,''))
    const isEmail = /^[^@\s]+@[^@\s.]+(?:\.[^@\s.]+)+$/.test(value)
    if (!isPhone && !isEmail) return invalid(contact, 'Укажите номер телефона или адрес электронной почты.')
    return true
  }
  form.addEventListener('submit', event => {
    event.preventDefault()
    clearErrors()
    if (validate()) {
      renderLetter()
      location.href = email.href
    }
  })
  function copyButton(button, target, status, message) {
    let timer
    button.addEventListener('click', async () => {
      clearTimeout(timer)
      try {
        await navigator.clipboard.writeText(target.textContent)
        status.textContent = message
      } catch {
        const range = document.createRange()
        range.selectNodeContents(target)
        const selection = window.getSelection()
        selection.removeAllRanges()
        selection.addRange(range)
        let copied = false
        try { copied = document.execCommand('copy') } catch {}
        if (copied) selection.removeAllRanges()
        status.textContent = copied ? message : 'Скопируйте выделенный текст вручную.'
      }
      timer = setTimeout(() => { status.textContent = '' }, 3800)
    })
  }
  copyButton(get('.q-mail .q-copy'), email, get('#contacts small'), 'Адрес скопирован')
  copyButton(get('.q-draft .q-copy'), get('.q-message'), get('.q-draft small'), 'Текст скопирован')
  window.addEventListener('pageshow', event => {
    if (!event.persisted) return
    const saved = read(decorKey)
    if (saved && saved !== decor) decor = saved
    update()
  })
  update()
  get('button[type=submit]').disabled = false
})()
