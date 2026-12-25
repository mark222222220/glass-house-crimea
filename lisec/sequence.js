/* The film does not depend on WebGL. Load the interactive unit only near its own section. */
;(() => {
 const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)]
 const layer=$('.model-layer'),target=$('#target'),unit=$('#unit'),photo=$('#coast')
 const phone=matchMedia('(max-width:800px)'),motion=matchMedia('(prefers-reduced-motion: reduce)')
 const state={two:0,yaw:42,part:-1,gap:.74,zoom:0}
 let side=0,frame=0,scene
 function render(){
  frame=0
  if(!side||!scene)return
  $('.ground').style.opacity=1-state.zoom
  scene.draw({cx:side*.5,cy:side*.5,h:side*(phone.matches?.68:.685),scroll:0,shift:0,sx:1,sy:1,visible:1,
   two:state.two,detail:1,part:state.part,macro:state.zoom,macroWidth:side*.95,macroHeight:side*.83,
   gap:state.gap*(state.two?.55:.92),rx:-11,ry:state.yaw,rz:-5,tint:.05,sea:.54,dark:.76,shine:.16})
 }
 function request(){if(!frame)frame=requestAnimationFrame(render)}
 function size(){
  side=Math.max(1,layer.offsetWidth)
  scene.size(side,side,phone.matches)
  request()
 }
 function load(src){
  return new Promise((resolve,reject)=>{
    const script=document.createElement('script')
    script.onload=resolve;script.onerror=reject;script.src=src+'.js'
    document.head.append(script)
  })
 }
 async function bootModel(){
  const modules=['assets/js/three','assets/js/unit','glass']
  if(location.protocol==='file:')modules.push('assets/js/sky')
  if(!motion.matches)load('assets/js/gsap.min').catch(()=>{})
  await Promise.all(modules.map(load))
  scene=makeGlass(phone.matches)
  photo.addEventListener('load',size)
  photo.src=window.seaData||'assets/sea.webp'
  addEventListener('glassready',size)
  new ResizeObserver(size).observe(layer)
  size()
 }
 if(window.IntersectionObserver){
  const observer=new IntersectionObserver(entries=>{
   if(entries.some(entry=>entry.isIntersecting)){observer.disconnect();bootModel()}
  },{rootMargin:'0px 0px -8% 0px'})
  observer.observe(unit)
 }else bootModel()
 function move(data){
  if(motion.matches||!scene?.webgl||!window.gsap){Object.assign(state,data);request()}
  else gsap.to(state,{...data,duration:.46,ease:'power2.out',overwrite:'auto',onUpdate:request})
 }
 const press=(el,on)=>el.setAttribute('aria-pressed',String(on))
 const spread=$('#spread'),zoom=$('#enlarge')
 let rememberedGap=null
 function macro(on){
  if(on && rememberedGap===null){rememberedGap=spread.value;spread.value=0}
  if(!on && rememberedGap!==null){spread.value=rememberedGap;rememberedGap=null}
  $('#percent').textContent=spread.value+'%'
  press(zoom,on)
  $('#enlarge span').textContent=on?'Весь образец':'Кромка крупно'
  move({zoom:+on})
 }
 zoom.onclick=()=>macro(zoom.getAttribute('aria-pressed')!=='true')
 function adjust(){
  state.gap=spread.value/100
  $('#percent').textContent=spread.value+'%'
  request()
 }
 spread.oninput=()=>{if(rememberedGap!==null){rememberedGap=null;macro(false)}adjust()}
 all('[data-count]').forEach(btn=>btn.onclick=()=>{
  const two=btn.dataset.count==='2'
  all('[data-count]').forEach(el=>press(el,btn===el))
  $('#formula').textContent=two?'4–10–4–10–4':'4–16–4'
  $('#meaning').textContent=two?'Три стекла по 4 мм, две камеры по 10 мм.':'Два стекла по 4 мм, между ними камера 16 мм.'
  state.two=+two
  request()
 })
 const notes=['Два наружных листа отделяют помещение от улицы. В двухкамерном образце есть и среднее стекло.','Алюминиевая рамка удерживает стёкла на нужном расстоянии. Внутри находится влагопоглотитель.','Бутил и наружный слой герметика закрывают стык по периметру и защищают камеру от влаги.']
 const original=$('#detail-copy').textContent
 all('[data-part]').forEach(btn=>btn.onclick=()=>{
  const part=+btn.dataset.part
  state.part=state.part===part?-1:part
  all('[data-part]').forEach(el=>press(el,+el.dataset.part===state.part))
  $('#detail-copy').textContent=notes[state.part]||original
  if(state.part>=0){
   macro(part===2)
   if(part===1){spread.value=100;adjust()}
   rotate(42)
  }else macro(false)
  request()
 })
 let start=null
 function rotate(yaw){
  state.yaw=((yaw+180)%360+360)%360-180
  target.setAttribute('aria-valuenow',Math.round(state.yaw))
  target.setAttribute('aria-valuetext',Math.round(state.yaw)+'°')
  request()
 }
 target.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.button!==0)return
  start={x:e.clientX,y:e.clientY,yaw:state.yaw}
  target.setPointerCapture(e.pointerId)
 })
 target.onpointermove=e=>{
  if(!start||!e.isPrimary||!side)return
  const dx=e.clientX-start.x
  if(Math.abs(dx)>4||e.pointerType==='mouse')rotate(start.yaw+dx*205/side)
 }
 target.onlostpointercapture=target.onpointercancel=target.onpointerup=()=>start=null
 target.onkeydown=e=>{
  const val={ArrowLeft:-12,ArrowRight:12,ArrowDown:-12,ArrowUp:12,Home:-state.yaw,End:180-state.yaw}
  if(!(e.key in val))return
  e.preventDefault();rotate(state.yaw+val[e.key])
 }
 adjust()
})()
