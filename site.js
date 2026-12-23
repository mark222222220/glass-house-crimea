(()=>{
'use strict'
const $=q=>document.querySelector(q), all=q=>Array.from(document.querySelectorAll(q))
const demo=new URLSearchParams(location.search).has('preview')
if(demo)document.documentElement.classList.add('demo')
const quiet=matchMedia('(prefers-reduced-motion: reduce)').matches&&!demo
const useMobile=matchMedia('(max-width:900px),(max-aspect-ratio:4/5)')
const portrait=matchMedia('(max-aspect-ratio:4/5)')
const panorama=$(".landscape")
const scene=makeGlass(),photo=$('#coast'),layer=$('#glass'),views=all('.view')
let mobile,anchors=[],w=0,h=0,poses=[],progress={value:0},timeline,trigger
let shift=0,drawing=false,drag=false
const controls={two:1,part:0,tint:0,sx:1,sy:1,rotate:0,pulse:0}
const mix=(a,b,t)=>a+(b-a)*t,clamp=x=>Math.min(1,Math.max(0,x)),smooth=t=>clamp(t)**2*(3-2*clamp(t))
const yPage=el=>el.getBoundingClientRect().top+scrollY
function drawSoon(){
 if(drawing)return
 drawing=true
 requestAnimationFrame(()=>{drawing=false;draw()})
}
function pose(view,i){
 const r=view.getBoundingClientRect(),width=r.width,height=r.height
 let x=r.left+width*.5,y=r.top+scrollY+height*.5
 // The mobile rig crosses the construction through its top edge. The desktop
 // rig unfolds sideways, following the negative space opposite the text.
 const states=mobile?[
  [Math.min(height*.77,width*.78),-14,-42,-3,.59,0],
  [Math.min((height-34)*.71,width*.65),-14,-49,7,.76,1],
  [Math.min(height*.76,width*.69),-13,-40,4,.142,1],
  [Math.min(height*.70,width*.67),-22,-64,33,.113,0],
  [Math.min(height*.71,width*.39),-9,-33,-3,.142,1],
  [Math.min(height*.78,width*.56),-15,-46,0,.49,0]
 ]:[
  [Math.min(height*.68,width*.82),-14,-42,-3,.62,0],
  [Math.min(height*.73,width*.76),14,47,-6,.77,1],
  [Math.min(height*.79,width*.9),-12,-36,3,.142,1],
  [Math.min(height*1.14,width*.98),23,62,-34,.125,0],
  [Math.min(height*.69,width*.78),-11,-38,-2,.142,1],
  [Math.min(height*.75,width*.71),-15,-47,0,.5,0]
 ]
 if(i===0){x+=mobile?0:width*.008;y-=mobile?0:height*.014}
 if(i===1)y-=mobile?14:18
 if(i===3&&!mobile)x-=width*.08
 if(i===4){if(mobile)x-=width*.24;else y-=height*.06}
 const [size,rx,ry,rz,gap,frame]=states[i]
 return {start:yPage(view.closest("section")),x,y,h:size,rx,ry,rz,gap,frame,sea:i===0||i===5?1:0,dark:i===3?1:0,extra:i===3?1:0}
}
function resize(){
 const oldMob=mobile
 w=layer.clientWidth;h=layer.clientHeight;mobile=useMobile.matches
 const src=portrait.matches?coastImages.tall:coastImages.wide
 if(photo.getAttribute('src')!==src)photo.src=src
 scene.size(w,h,mobile)
 poses=views.map(pose)
 let end=Math.max(1,document.documentElement.scrollHeight-innerHeight)
 anchors=views.map((v,i)=>{
  if(i===0)return 0
  if(i===5)return end
  const sec=v.closest('section')
  return Math.min(end-1,yPage(sec)+Math.max(0,(sec.offsetHeight-innerHeight)*.43))
 })
 if(oldMob!==mobile)controls.rotate=0
 if(trigger)trigger.kill()
 if(timeline)timeline.kill()
 progress.value=0
 timeline=gsap.timeline({paused:true,defaults:{ease:'none'}})
 anchors.slice(1).forEach((a,i)=>timeline.to(progress,{value:i+1,duration:Math.max(1,a-anchors[i])}))
 trigger=ScrollTrigger.create({animation:timeline,trigger:document.body,start:0,end:()=>Math.max(1,document.documentElement.scrollHeight-innerHeight),scrub:true,onUpdate:drawSoon,onRefresh:drawSoon})
 trigger.refresh()
 draw()
}
function draw(){
 if(!poses.length)return
 let now=Math.max(0,Math.min(progress.value,5))
 if(quiet)now=Math.round(now)
 const i=Math.min(4,Math.floor(now)),t=now-i
 let a=poses[i],b=poses[i+1],p={}
 let offset=0
 if(!quiet){
   if(i===0)offset=-Math.max(0,scrollY)*.76
   else if(i===4)offset=Math.max(0,anchors[5]-scrollY)*.72
 }
 panorama.style.transform='translate3d(0,'+offset+'px,0)'
 p.shift=offset/h
 let travel=smooth((t-.18)/.64),mid=Math.sin(Math.PI*travel)
 let at0=1-smooth((t-.13)/.72),at1=smooth((t-.2)/.67)
 for(let key of Object.keys(a))p[key]=mix(a[key],b[key],travel)
 p.cy=p.y-scrollY
 p.cx=p.x
 // Camera deviations in the five joins. Scale is continuous at both ends.
 if(!mobile){
   const z=smooth((t-.14)/.72)
   p.cy=mix(a.y,b.y,z)-scrollY
   if(i===0){p.cx=mix(a.x,b.x,smooth((t-.10)/.68));p.cy=mix(a.y,b.y,smooth((t-.24)/.61))-scrollY}
   if(i===2){p.cx=mix(a.x,b.x,smooth((t-.13)/.60));p.cy=mix(a.y,b.y,smooth((t-.24)/.6))-scrollY}
   if(i===4)p.cx-=mid*.105*w
   p.cx+=mid*w*[.016,-.024,.02,-.025,.035][i]
   p.h*=1-mid*[.55,.38,.54,.49,.42][i]
   p.ry+=mid*[28,91,-78,83,-47][i]
   p.rz+=mid*[-12,14,30,-15,14][i]
   p.extra*=1-.92*mid
   if(i===1)p.cy-=mid*h*.08
   if(i===3)p.cx-=mid*w*.055
   if(i===4)p.cx-=mid*w*.035
 }else{
   // Fold to a polished edge, travel beside the text, cross the gutter
   // horizontally, and unfold in the following composition.
   const departing=t<.5, stop=departing?a:b
   const u=departing?t:1-t
   const dir=([1,1,-1,1,-1][i])*(departing?1:-1)
   const inward=smooth((u-.425)/.075),travelY=smooth((u-.319)/.102)
   const narrow=smooth((u-.174)/.145)
   const edge=dir>0?w-Math.min(w*.028,12):Math.min(w*.028,12)
   p.cx=mix(mix(stop.x,edge,narrow),w*(.5+.04*dir*(1-inward)),inward)
   const targetY=b.start+(i===0?17:i===4?4:0)
   p.cy=mix(stop.y,targetY,travelY)-scrollY
   const slim=Math.min(122,w*.28)
   p.h=mix(mix(stop.h,slim,narrow),Math.min(w*.49,206),inward**2)
   p.ry=mix(stop.ry,Math.sign(stop.ry)*(89-inward*[13,19,17,14,18][i]),narrow)
   p.rz=mix(stop.rz,0,narrow)+inward*90*(i%2?1:-1)
   p.rx=mix(stop.rx,0,narrow)
   p.extra=stop.extra*(1-narrow)
   p.gap=mix(stop.gap,.05+.017*inward,narrow)
   p.frame=stop.frame*(1-narrow)
   if(i===4&&departing)p.cx=mix(mix(stop.x,12,narrow),w*.5,inward)
 }
 if(quiet){p.cy=p.y-scrollY;p.cx=p.x}
 p.extra=smooth(p.extra);p.dark=smooth(p.dark)
 p.frame=smooth(p.frame)
 if(!mobile){
  const transit=mid*mid
  p.gap=mix(p.gap,.19,transit*.74)
 }
 p.shine=mid*(i%2?.28:-.25)+shift*.045+controls.pulse*.4
 p.ry+=(((controls.rotate%360)+540)%360-180)*(1-smooth(mid*1.6))+controls.pulse*11
 p.rx+=shift*1.8
 p.visible=1
 p.tint=controls.tint
 p.detail=i===0?at1:i===1?at0:0
 p.part=controls.part
 const twoInfluence=clamp(Math.min(now/.89,(3-now)*1.6)+Math.max(0,1-Math.abs(4-now)*1.5))
 p.two=mix(1,controls.two,twoInfluence)
 const order=smooth(1-Math.abs(now-4)*1.6)
 p.sx=mix(1,controls.sx,order);p.sy=mix(1,controls.sy,order)
 if(!mobile&&i===0){
   const f=$('.hero-foot')
   f.style.opacity=1-smooth((now-.175)/.10)
   f.style.pointerEvents=now>.275?'none':'auto'
 }else if(!mobile||quiet){
   $('.hero-foot').style.opacity=now<.28?1:0;$('.hero-foot').style.pointerEvents=now<.28?'auto':'none'
 }else{
   $('.hero-foot').style.opacity=1;$('.hero-foot').style.pointerEvents='auto'
 }
 const button=$('.turn')
 const fade=mobile?1:smooth((.31-Math.abs(1-now))/.14)
 button.style.opacity=fade;button.style.pointerEvents=fade<.2?'none':'auto'
 scene.draw(p)
 layer.dataset.stage=now.toFixed(3)
}
function update(values,duration=.65){
 gsap.to(controls,{...values,duration:quiet?0:duration,ease:'power2.inOut',overwrite:'auto',onUpdate:drawSoon})
}
function turn(){
 if(!quiet)update({rotate:controls.rotate+360},1.6)
 else update({rotate:controls.rotate+45})
}
$('.turn').onclick=turn
views.forEach((v,index)=>{
 v.addEventListener('pointerdown',e=>{
  if(e.target.closest('button')||e.button!==0||!e.isPrimary)return
  gsap.killTweensOf(controls,'rotate');drag={id:e.pointerId,x:e.clientX,y:e.clientY,start:controls.rotate,active:false}
  v.setPointerCapture(e.pointerId)
 })
 v.addEventListener('pointermove',e=>{
  if(!drag||drag.id!==e.pointerId)return
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y
  if(!drag.active&&Math.abs(dx)<Math.max(5,Math.abs(dy)))return
  drag.active=true;v.classList.add('drag')
  controls.rotate=drag.start+dx*(mobile?.76:.43)
  shift=Math.max(-2,Math.min(2,dy/40))
  drawSoon()
 })
 function end(e){
   if(!drag||e.pointerId!==drag.id)return
   if(!drag.active&&e.type==='pointerup'&&Math.abs(e.clientY-drag.y)<6)update({rotate:controls.rotate+45})
   v.classList.remove('drag');drag=false;shift=0;drawSoon()
 }
 v.addEventListener('pointerup',end);v.addEventListener('lostpointercapture',end);v.addEventListener('pointercancel',end)
})
window.addEventListener('scroll',()=>{
 if(!drag&&Math.abs(controls.rotate%360)>.001&&!gsap.isTweening(controls))update({rotate:Math.round(controls.rotate/360)*360},.55)
 drawSoon()
},{passive:true})
const menu=$('.menu')
function setMenu(open){menu.setAttribute('aria-expanded',open);menu.setAttribute('aria-label',open?'Закрыть меню':'Открыть меню')}
menu.onclick=()=>setMenu(menu.getAttribute('aria-expanded')!=='true')
document.addEventListener('click',e=>{if(!menu.contains(e.target))setMenu(false)})
document.addEventListener('keydown',e=>{if(e.key==='Escape'){setMenu(false)}})
let current=0
const select=$('#type'),chambers=$('#chambers')
function product(n){
 current=(n+3)%3
 $('#current').textContent=select.options[current].text
 select.selectedIndex=current
 all('.choices button').forEach((b,j)=>{
  b.setAttribute('aria-expanded',j===current)
  b.nextElementSibling.hidden=j!==current
 })
 update({tint:[.05,1,.46][current]})
 if(!quiet)gsap.fromTo(controls,{pulse:0},{pulse:1,duration:.36,ease:'sine.inOut',yoyo:true,repeat:1,onUpdate:drawSoon,overwrite:'auto'})
}
$('.next').onclick=()=>product(current+1)
$('.prev').onclick=()=>product(current-1)
$('.sample-link').onclick=()=>$('#types').scrollIntoView()
all('.choices button').forEach((b,i)=>b.onclick=()=>product(i))
select.onchange=()=>{if(select.selectedIndex<3)product(select.selectedIndex)}
function setChambers(n){
 chambers.value=n
 all('[data-chambers]').forEach(b=>b.setAttribute('aria-pressed',Number(b.dataset.chambers)===n))
 $('#unit-text').textContent=n===2?'Три стекла образуют две герметичные камеры. Дополнительная камера помогает удерживать тепло.':'Два стекла образуют одну герметичную камеру. Такая конструкция легче двухкамерной при равной толщине стекла.'
 update({two:n-1})
}
all('[data-chambers]').forEach(b=>b.onclick=()=>setChambers(Number(b.dataset.chambers)))
chambers.onchange=()=>setChambers(Number(chambers.value))
const parts=[$('#description').textContent,'Дистанционная рамка разделяет листы стекла. Её ширина задаёт размер воздушной камеры.','Герметик закрывает стык рамки и стекла по всему периметру и защищает камеру от влаги.']
all('[data-part]').forEach((b,n)=>b.onclick=()=>{
 controls.part=n;$('#description').textContent=parts[n]
 all('[data-part]').forEach((other,i)=>other.setAttribute('aria-pressed',i===n))
 drawSoon()
})
all('.steps details').forEach(d=>d.addEventListener('toggle',()=>{
 if(d.open)all('.steps details').filter(o=>o!==d).forEach(o=>o.open=false)
}))
const width=$('#width'),height=$('#height'),quantity=$('#quantity'),area=$('#area')
function dimensions(){
 const ok=[width,height,quantity].every(x=>x.validity.valid)
 let num=Number(width.value)*Number(height.value)*Number(quantity.value)/1e6
 area.textContent=ok?num.toLocaleString('ru-RU',{maximumFractionDigits:6,minimumFractionDigits:2})+' м²':'—'
 if(!ok)return
 const ratio=Math.max(.22,Math.min(4,Number(width.value)/Number(height.value)*2.18/1.72))
 update({sx:Math.min(1.17,ratio),sy:Math.min(1,1.17/ratio)},.25)
}
;[width,height,quantity].forEach(input=>input.oninput=dimensions)
$('#measure').onclick=()=>window.openMeasure((wm,hm)=>{
  width.value=Math.round(wm);height.value=Math.round(hm);dimensions()
  $('#measured').hidden=false
  $('#measured').textContent='Размеры по фото приблизительные. Перед изготовлением проверьте замер.'
  width.scrollIntoView({block:'center',behavior:quiet?'instant':'smooth'})
})
;[width,height].forEach(field=>field.addEventListener('input',()=>$('#measured').hidden=true))
const dialog=$('#draft'),text=$('#message'),mail=$('#email'),copy=$('#copy')
function link(){mail.href='mailto:glashouse2014@gmail.com?subject='+encodeURIComponent('Запрос стоимости стеклопакетов')+'&body='+encodeURIComponent(text.value)}
text.oninput=link
$('#request-form').onsubmit=e=>{
 e.preventDefault();dimensions()
 text.value=['Здравствуйте! Прошу рассчитать стоимость стеклопакетов.','','Тип — '+select.value.toLowerCase(), 'Количество камер — '+chambers.value,($('#measured').hidden?'Размер':'Примерный размер по фото')+' — '+width.value+' × '+height.value+' мм','Количество — '+quantity.value+' шт.','Общая площадь — '+area.textContent,'','Подскажите, пожалуйста, сроки изготовления.'].join('\n')
 copy.textContent='Скопировать текст';link();dialog.showModal()
}
$('.close').onclick=()=>dialog.close()
dialog.addEventListener('click',e=>{if(e.target===dialog&&e.target.getBoundingClientRect().top>e.clientY)dialog.close()})
copy.onclick=async()=>{
 let ok=false
 try{await navigator.clipboard.writeText(text.value);ok=true}catch{ text.focus();text.select();try{ok=document.execCommand('copy')}catch{} }
 copy.textContent=ok?'Текст скопирован':'Текст выделен для копирования'
}
gsap.registerPlugin(ScrollTrigger)
ScrollTrigger.config({ignoreMobileResize:true})
let resizeFrame=0
function measure(){cancelAnimationFrame(resizeFrame);resizeFrame=requestAnimationFrame(resize)}
const observer=new ResizeObserver(measure)
all('section').forEach(s=>observer.observe(s))
photo.addEventListener('load',measure)
window.addEventListener('glassready',measure)
window.addEventListener('resize',()=>{if(!mobile||Math.abs(innerWidth-w)>2||Math.abs(h-innerHeight)>190)measure()},{passive:true})
window.addEventListener('pageshow',measure)
document.fonts.ready.then(measure)
resize()
dimensions()
layer.dataset.engine=scene.webgl?'webgl':'svg'
})()
