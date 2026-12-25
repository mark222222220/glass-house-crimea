(()=>{
 const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)]
 const press=(item,on)=>item.setAttribute('aria-pressed',String(on))
 const topics={
  sun:['Если окна выходят на солнечную сторону, подберём стекло с учётом нагрева комнаты и количества дневного света.','Подобрать стекло от солнца','Полуденное солнце над морем'],
  road:['Стёкла разной толщины и многослойное стекло помогают снизить уличный шум. Уточним, какие звуки мешают и насколько плотно закрывается окно.','Подобрать стекло от шума','Поток машин на городской улице'],
  winter:['Сначала выясним, откуда идёт холод. Иногда достаточно отрегулировать створку или проверить уплотнитель.','Попросить консультацию','Заснеженные крыши у моря'],
  shop:['Для витрины важны безопасность и обзор. Подберём многослойное стекло с учётом размера проёма и того, как близко к нему подходят люди.','Обсудить витрину','Пешеходы у витрины магазина']
 }
 const windText=['','Сначала проверьте прижим створки, уплотнитель и монтажный шов. Замена стеклопакета сама по себе может не устранить сквозняк.','Если нет сквозняка, а холод ощущается у самого стекла, рассмотрим низкоэмиссионное покрытие. Проверим, какая толщина подойдёт к вашей раме.','Расскажите, когда и где чувствуете холод. Поможем отличить сквозняк от охлаждения у стекла.']
 const outlook=$('.outlook'),drape=$('#drape'),wind=$('#wind')
 function reveal(){
  const landscape=$('.landscape img')
  if(landscape.dataset.src){landscape.src=landscape.dataset.src;delete landscape.dataset.src}
  outlook.classList.add('ready')
 }
 if(window.IntersectionObserver){
   const whenNear=new IntersectionObserver(entries=>{
     if(entries.some(e=>e.isIntersecting)){reveal();whenNear.disconnect()}
   },{rootMargin:'110% 0px'})
   whenNear.observe(outlook)
 }else reveal()
 function curtain(closed){
  $('.sun-scene').classList.toggle('open',!closed)
  drape.textContent=closed?'Открыть штору':'Закрыть штору'
  press(drape,closed)
 }
 function light(hour){
  outlook.dataset.light=hour
  all('button[data-light]').forEach(btn=>press(btn,btn.dataset.light===hour))
 }
 function selected(){
  const topic=outlook.dataset.topic
  return $('button[data-topic="'+topic+'"]').textContent+(topic==='winter'&&wind.value?' — '+wind.value:'')
 }
 function topic(value,explicit=true){
  outlook.dataset.topic=value
  all('button[data-topic]').forEach(btn=>press(btn,btn.dataset.topic===value))
  $('#draft-wind').hidden=value!=='winter'
  const [copy,label,alt]=topics[value]
  $('#answer').textContent=value==='winter'&&wind.value?windText[wind.selectedIndex]:copy
  $('#select-task span').textContent=label
  $('.city').setAttribute('aria-label',alt)
  $('.city').setAttribute('aria-hidden',String(value==='sun'))
  $('.landscape img').setAttribute('aria-hidden',String(value!=='sun'))
  if(value==='sun'){light('noon');curtain(true)}
  if(explicit)quote.choice(selected())
 }
 all('button[data-topic]').forEach(btn=>btn.onclick=()=>topic(btn.dataset.topic))
 wind.onchange=()=>topic('winter')
 all('button[data-light]').forEach(btn=>btn.onclick=()=>{light(btn.dataset.light);curtain(false)})
 drape.onclick=()=>curtain(drape.getAttribute('aria-pressed')!=='true')
 $('#select-task').onclick=()=>{
  quote.choice(selected())
  if(!$('#width').value&&!$('#height').value)quote.unknown(true)
 }
 const readyMail='mailto:glass.crim@gmail.com?subject='+encodeURIComponent('Расчёт партии стеклопакетов по спецификации')+'&body='+encodeURIComponent('Здравствуйте!\r\n\r\nПрошу рассчитать партию по приложенной спецификации и согласовать сроки.\r\nГород поставки — \r\nЖелаемая дата — \r\nКонтакт для ответа — ')
 $('#batch-mail').href=readyMail
 $('.mail-line a').href=readyMail
 const copyMail=$('#copy-mail')
 copyMail.onclick=async()=>{
  let copied=false
  try{await navigator.clipboard.writeText('glass.crim@gmail.com');copied=true}catch{
   const r=document.createRange(),s=getSelection();r.selectNodeContents($('.mail-line a'))
   s.removeAllRanges();s.addRange(r)
   try{copied=document.execCommand('copy')}catch{}
   if(copied)s.removeAllRanges()
  }
  copyMail.textContent=copied?'Адрес скопирован':'Скопируйте выделенный адрес'
  setTimeout(()=>copyMail.textContent='Скопировать адрес',3000)
 }
 function route(hash,instant=false,focus=false){
  if(hash==='#factory' && window.seekFactory){window.seekFactory(0,focus);return}
  if(hash==='#sun') topic('sun')
  if(hash==='#spec'||hash==='#partners') quote.mode('spec')
  if(hash==='#quote')quote.mode('size')
  const target=document.getElementById(({ '#spec':'quote','#sun':'choice' })[hash]||hash.slice(1))
  if(!target)return
  target.scrollIntoView({behavior:'instant',block:'start'})
  if(focus){
   if(target.id==='quote')quote.focus()
   else{target.tabIndex=-1;target.focus({preventScroll:true});target.addEventListener('blur',()=>target.removeAttribute('tabindex'),{once:true})}
  }
 }
 document.addEventListener('click',e=>{
  const a=e.target.closest('a[href^="#"]')
  if(!a||e.defaultPrevented||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||!a.hash||a.hash==='#top')return
  e.preventDefault()
  const hash=a.hash
  if(hash!==location.hash)history.pushState(null,'',hash)
  route(hash,false,e.detail===0)
 })
 function restore(){if(location.hash)route(location.hash,true)}
 addEventListener('hashchange',restore)
 restore()
 const initial=location.hash
 document.fonts.ready.then(()=>{if(location.hash===initial)restore()})
})()
