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
let vista="sea",hasScrolled=false, lastNav=""
const mast=$(".mast"),explore=$(".explore"),heroView=views[0],navLinks=all("#nav a[href^='#']")
let viewportY=0, hotspots=[], zones=[], storyRows=[], faqTop=0
const controls={intro:0,tiltX:0,tiltY:0,spread:.9,two:1,part:0,tint:0,sx:1,sy:1,rotate:0,pulse:0}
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
  [Math.min((height-40)*.74,width*.84),-12,-42,-5,.49,1],
  [Math.min((height-58)*.71,width*.68),-14,-49,7,.76,1],
  [Math.min((height-38)*.75,width*.71),-13,-40,4,.142,1],
  [Math.min(height*.70,width*.67),-22,-64,33,.113,0],
  [Math.min(height*.71,width*.39),-9,-33,-3,.142,1],
  [Math.min(height*.64,width*.53),-15,-46,0,.49,0]
 ]:[
  [Math.min(height*.69,width*.83),-12,-42,-5,.49,1],
  [Math.min(height*.73,width*.76),14,47,-6,.77,1],
  [Math.min(height*.79,width*.9),-12,-36,3,.142,1],
  [Math.min(height*.84,width*.795),23,62,-34,.125,0],
  [Math.min(height*.69,width*.78),-11,-38,-2,.142,1],
  [Math.min(height*.75,width*.71),-15,-47,0,.5,0]
 ]
 if(i===0){x+=mobile?0:width*.016;y-=mobile?5:height*.007}
 if(i===2)y-=mobile?17:11
 if(i===1)y-=mobile?(w<=368?28:17):26
 if(i===3&&!mobile)x-=width*.025
 if(i===4){if(mobile)x-=width*.24;else y-=height*.06}
 const [size,rx,ry,rz,gap,frame]=states[i]
 return {start:yPage(view.closest("section")),x,y,h:size,rx,ry,rz,gap,frame,sea:i===0||i===5?1:0,dark:i===3?1:0,extra:i===3?1:0}
}
function resize(){
 const oldMob=mobile
 w=layer.clientWidth;h=layer.clientHeight;mobile=useMobile.matches
 const src=vista==='sea'?(portrait.matches?coastImages.tall:coastImages.wide):coastImages[vista]
 if(photo.getAttribute('src')!==src)photo.src=src
 scene.size(w,h,mobile)
 poses=views.map(pose)
 let end=Math.max(1,document.documentElement.scrollHeight-innerHeight)
 const dock=mobile?62:72
 const heroBox=heroView.getBoundingClientRect()
 hotspots=[heroBox.left,heroBox.top+scrollY,heroBox.width,heroBox.height]
 viewportY=innerHeight
 const sections=all('section')
 const extras=[$('#applications'),$('.production'),$('#faq')]
 // Interpolate across the join between scenes, and continue the page's
 // native movement while reading longer articles in each section.
 zones=sections.map((s,i)=>{
   const top=yPage(s)
   const extra=extras[i-2]
   const height=extra?yPage(extra)-top:s.offsetHeight
   return {top,base:i===5?end:i===0?0:Math.min(end-1,top+Math.max(0,Math.min((height-innerHeight)*.34,36))-dock*.32),end:top+height,bottom:top+s.offsetHeight}
 })
 anchors=zones.map(z=>z.base)
 storyRows=all('.applications,.production,.faq').map(el=>({el,top:yPage(el),height:el.offsetHeight}))
 faqTop=yPage($('#faq'))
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
 const i=Math.min(4,Math.floor(now))
 let t=now-i
 let a=poses[i],b=poses[i+1],p={}
 let offset=0
 if(!quiet){
   if(i===0)offset=-Math.max(0,scrollY)*.76
   else if(i===4)offset=Math.max(0,anchors[5]-scrollY)*.72
 }
 panorama.style.transform='translate3d(0,'+offset+'px,0)'
 p.shift=offset/h
 const linger=i>=2
 let travel=smooth((t-.18)/.64),mid=Math.sin(Math.PI*travel)
 let at0=1-smooth((t-.13)/.72),at1=smooth((t-.2)/.67)
 for(let key of Object.keys(a))p[key]=mix(a[key],b[key],travel)
 p.cy=p.y-scrollY
 p.cx=p.x
 // Camera deviations in the five joins. Scale is continuous at both ends.
 if(linger&&!quiet){
   // Each route has a separate intermediate pose within the article. Its
   // centre follows the document, so native scrolling still controls every frame.
   const row=storyRows[i-2],edge=Math.min(w*.026,33)
   const far=w-edge, near=edge
   const leftColumn=w*.243,rightColumn=w*.748
   const A=[0,a.x,a.y,a.h,a.rx,a.ry,a.rz,a.gap,a.frame,a.extra,a.sea,a.dark]
   const B=[1,b.x,b.y,b.h,b.rx,b.ry,b.rz,b.gap,b.frame,b.extra,b.sea,b.dark]
   let track
   if(mobile){
    const outbound=i===3?near:far, incoming=i===3?far:near
    const blade=Math.min(138,w*.34),line=Math.min(w*.45,204)
    const gap=i===4?68:0
    const seam=b.start+gap
    const factory=i===3?1:0
    const sign=i===3?-1:1
    track=[A,
      [.16,outbound,a.y,blade,0,-88,0,.056,0,0,0,factory],
      [.32,outbound,row.top-12,blade,2,-87,0,.066,0,0,0,factory],
      [.46,outbound,row.top+row.height*.43,blade,-7,-89,0,.06,0,0,0,factory],
      [.57,outbound,seam,blade,0,-87,0,.057,0,0,0,factory],
      [.66,w*.5,seam,line,0,-78,sign*90,.064,0,0,0,.4],
      [.74,incoming,seam,blade,0,-87,0,.06,0,0,0,1-factory],
      [.83,incoming,b.y,blade,0,-88,0,.054,0,0,0,b.dark],
      B]
   }else{
    const compact=Math.min(w*.172,h*.276)
    const seam=b.start
    if(i===2){
     track=[A,
       [.28,rightColumn,row.top+row.height*.186,compact,-24,-61,27,.28,1,0,0,0],
       [.47,far,row.top+row.height*.39,compact*.67,0,-87,0,.072,0,0,0,0],
       [.59,far,seam,compact*.65,0,-87,0,.064,0,0,0,.24],
       [.75,leftColumn,seam,compact,3,69,82,.08,0,.22,0,.88],
       B]
    }else if(i===3){
     track=[A,
       [.26,leftColumn,row.top+row.height*.09,compact,30,61,-56,.08,0,.55,0,1],
       [.43,near,row.top+row.height*.42,compact*.7,6,86,0,.076,0,0,0,1],
       [.57,near,seam,compact*.64,0,87,0,.062,0,0,0,1],
       [.74,rightColumn,seam,compact,3,-74,-90,.08,.28,0,0,.4],
       B]
    }else{
     const y=row.top+row.height*.705
     const m=Math.min(w*.17,row.height*.42)
     track=[A,
       [.18,rightColumn,row.top-38,compact*.68,0,-77,90,.072,0,0,0,0],
       [.33,w*.184,row.top-38,compact*.7,0,-74,90,.068,0,0,0,0],
       [.44,near,y,compact*.67,-6,-86,0,.056,0,0,0,0],
       [.58,w*.191,y,m,-19,-53,18,.53,.2,0,0,0],
       [.69,w*.242,seam,m*.8,-6,-66,78,.111,0,0,0,0],
       [.81,rightColumn,seam,m*1.05,2,-72,88,.12,0,0,.73,0],
       B]
    }
   }
   let k=1
   while(k<track.length-1&&t>track[k][0])k++
   const start=track[k-1],end=track[k],r=smooth((t-start[0])/(end[0]-start[0]))
   const v=start.map((startValue,j)=>mix(startValue,end[j],r))
   ;[,p.cx,p.cy,p.h,p.rx,p.ry,p.rz,p.gap,p.frame,p.extra,p.sea,p.dark]=v
   p.cy-=scrollY
   p.visible=1
   // Linger in the margin without obscuring body copy.
   if(mobile)p.visible=1-.59*smooth((t-.155)/.09)*(1-smooth((t-.48)/.12))
 }else if(!mobile){
   const z=smooth((t-.14)/.72)
   p.cy=mix(a.y,b.y,z)-scrollY
   if(i===0){p.cx=mix(a.x,b.x,smooth((t-.10)/.68));p.cy=mix(a.y,b.y,smooth((t-.24)/.61))-scrollY}
   p.cx+=mid*w*[.016,-.024,.02,-.025,.035][i]
   p.h*=1-mid*[.55,.38,.54,.49,.42][i]
   p.ry+=mid*[28,91,-78,83,-47][i]
   p.rz+=mid*[-12,14,30,-15,14][i]
   p.extra*=1-.92*mid
   if(i===1)p.cy-=mid*h*.08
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
 if(!mobile&&!linger){
  const transit=mid*mid
  p.gap=mix(p.gap,.19,transit*.74)
 }
 const entrance=controls.intro*(1-smooth(now*4))
 const hover=(1-smooth(now*3))
 p.ry+=entrance*38+controls.tiltX*hover
 p.rx+=entrance*8+controls.tiltY*hover
 p.rz+=entrance*6
 p.gap=mix(p.gap,.144,entrance)
 p.shine=-entrance*.95+controls.tiltX*hover*.018+mid*(i%2?.28:-.25)+shift*.045+controls.pulse*.4
 const rawAngle=(((controls.rotate%360)+540)%360-180)
 p.ry+=rawAngle*(1-smooth(mid*1.6))+controls.pulse*11
 p.rx+=shift*1.8
 p.visible=p.visible??1
 p.tint=controls.tint
 p.detail=i===0?at1:i===1?at0:0
 p.part=controls.part
 const unfold=clamp((.36-Math.abs(1-now))/.23)
 p.gap=mix(p.gap,.14+.69*controls.spread,unfold)
 p.ry+=unfold*(.9-controls.spread)*24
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
 const point=scene.draw(p)
 const pin=now<.22 && !!point && !drag
 explore.hidden=!pin
 if(pin){
  const [x,y,vw,vh]=hotspots
  explore.style.left=Math.max(16,Math.min(vw-(mobile?20:115),point.x-x))+'px'
  explore.style.top=Math.max(28,Math.min(vh-40,point.y+scrollY-y))+'px'
 }
 const scrolled=scrollY>45
 if(hasScrolled!==scrolled){mast.classList.toggle('docked',scrolled);hasScrolled=scrolled}
 let view=0;zones.forEach((z,n)=>{if(scrollY+viewportY*.29>=z.top)view=n})
 let link=['home','unit','types','factory','request','contact'][view]
 if(view===4&&scrollY+viewportY*.29>=faqTop)link='faq'
 if(view===2&&scrollY+viewportY*.29>=storyRows[0].top)link='applications'
 if(lastNav!==link){
  navLinks.forEach(a=>{if(a.hash==='#'+link)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current')})
  lastNav=link
 }
 if(!quiet){
   const d=smooth(clamp(now*1.83))
   $('.hero-text').style.transform='translate3d(0,'+(-d*viewportY*.12)+'px,0)'
   for(const item of storyRows){
     const u=clamp((scrollY+viewportY-item.top)/(viewportY*.66))
     item.el.style.setProperty('--reveal',smooth(u))
   }
 }
 layer.dataset.stage=now.toFixed(3)
}
function update(values,duration=.65){
 gsap.to(controls,{...values,duration:quiet?0:duration,ease:'power2.inOut',overwrite:'auto',onUpdate:drawSoon})
}
function aim(x,y){
 if(!quiet&&!mobile&&!drag)gsap.to(controls,{tiltX:x,tiltY:y,ease:'power2.out',overwrite:'auto',duration:.53,onUpdate:drawSoon})
}
heroView.addEventListener('pointermove',e=>{
 if(e.pointerType==='mouse'&&!drag){
  const [x,y,vw,vh]=hotspots
  aim(((e.clientX-x)/vw-.5)*12,((e.clientY+scrollY-y)/vh-.5)*8)
 }
})
heroView.addEventListener('pointerleave',()=>aim(0,0))
function turn(){
 if(!quiet)update({rotate:controls.rotate+360},1.6)
 else update({rotate:controls.rotate+45})
}
$('.turn').onclick=turn
views.forEach((v,index)=>{
 v.addEventListener('pointerdown',e=>{
  if(e.target.closest('button,a,input,label,.model-tools')||e.button!==0||!e.isPrimary)return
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
const menu=$('.menu'),catalog=$('#catalog')
function setMenu(open){
 menu.setAttribute('aria-expanded',open)
 menu.setAttribute('aria-label',open?'Закрыть меню':'Открыть меню')
 document.body.classList.toggle('menu-open',open)
 if(open)requestAnimationFrame(()=>$('#subnav a').focus({preventScroll:true}))
 if(!open)catalog.setAttribute('aria-expanded',false)
}
menu.onclick=()=>setMenu(menu.getAttribute('aria-expanded')!=='true')
catalog.onclick=()=>catalog.setAttribute('aria-expanded',catalog.getAttribute('aria-expanded')!=='true')
document.addEventListener('click',e=>{
 if(!menu.contains(e.target)&&!catalog.contains(e.target))setMenu(false)
})
document.addEventListener('keydown',e=>{
 if(e.key==='Tab'&&menu.getAttribute('aria-expanded')==='true'){
  const first=$('.wordmark')
  if(e.shiftKey&&document.activeElement===first){e.preventDefault();menu.focus()}
  else if(!e.shiftKey&&document.activeElement===menu){e.preventDefault();first.focus()}
 }
 if(e.key==='Escape'){
  if(menu.getAttribute('aria-expanded')==='true')menu.focus()
  else if(catalog.getAttribute('aria-expanded')==='true')catalog.focus()
  setMenu(false)
 }
})
mast.addEventListener('focusout',e=>{if(e.relatedTarget&&!mast.contains(e.relatedTarget))setMenu(false)})
useMobile.addEventListener('change',()=>setMenu(false))
$('#spread').oninput=e=>{controls.spread=+e.target.value/100;drawSoon()}
const company=$('#company')
all('.company-open').forEach(el=>el.onclick=()=>{company.showModal();company.scrollTop=0})
company.querySelector('.close').onclick=()=>company.close()
company.addEventListener('click',e=>{if(e.target===company&&e.clientX<company.getBoundingClientRect().left)company.close()})
// Scenic views remain independent of the product requested by the customer.
let photoTicket=0
all('[data-vista]').forEach(btn=>btn.onclick=async()=>{
 const ticket=++photoTicket
 const next=btn.dataset.vista
 if(next===vista)return
 const url=next==='sea'?(portrait.matches?coastImages.tall:coastImages.wide):coastImages[next]
 const image=new Image()
 image.src=url
 try{await image.decode()}catch{return}
 if(ticket!==photoTicket)return
 if(!quiet){
  const old=photo.cloneNode()
  old.removeAttribute('id');old.className='veil'
  old.removeAttribute('fetchpriority');photo.after(old)
  gsap.to(old,{clipPath:'inset(0 100% 0 0)',startAt:{clipPath:'inset(0 0% 0 0)'},duration:.75,ease:'power3.inOut',onComplete:()=>old.remove()})
  gsap.fromTo(controls,{pulse:0},{pulse:1,duration:.43,repeat:1,yoyo:true,ease:'sine.inOut',onUpdate:drawSoon,overwrite:'auto'})
 }
 vista=next;panorama.classList.toggle('alt',next!=='sea')
 all('[data-vista]').forEach(b=>b.setAttribute('aria-pressed',b===btn))
 photo.src=url
})
let current=0
const select=$('#type'),chambers=$('#chambers')
function product(n){
 current=(n+3)%3
 $('#current').textContent=select.options[current].text
 $('#spec-tag').textContent=['Сохраняет тепло','Защищает от солнца','Удерживает осколки'][current]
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
const uses=['для квартиры','для дома','для бизнеса']
const solutions=[
 ['Энергосберегающий стеклопакет',
  'Для жилой комнаты рассмотрите стекло с низкоэмиссионным покрытием. Оно помогает удерживать тепло со стороны комнаты. Для замены уточните толщину старого стеклопакета.',
  'У больших окон больше площадь теплообмена. Укажите высоту и ширину каждого проёма, а также отапливается ли комната зимой. Подберём вариант с энергосберегающим покрытием.',
  'Для офиса или торгового зала подойдёт стекло с низкоэмиссионным покрытием. Для партии окон пришлите размеры и количество по каждой позиции.'],
 ['Мультифункциональный стеклопакет',
  'Если днём комната перегревается, рассмотрите покрытие с защитой от солнца. Уточните, куда выходят окна и в какие часы в комнате особенно жарко.',
  'Для панорамного окна с южной стороны имеет значение и тень от террасы. Расскажите, есть ли козырёк, какова высота окон и сколько света вы хотите сохранить.',
  'Для солнечного фасада важен баланс дневного света и нагрева. Пришлите ориентацию фасада, размеры проёмов и пожелания по оттенку стекла.'],
 ['Ударостойкий стеклопакет',
  'Для нижних этажей рассмотрите стекло с защитной плёнкой. Она удерживает осколки при повреждении. Расскажите, где расположено окно и какого оно размера.',
  'Для остекления у выхода на террасу важно, как поведёт себя стекло при ударе. Укажите расположение и размеры. Уточним требования к защитной плёнке.',
  'Для витрины на первом этаже рассмотрите стекло с защитной плёнкой. Если в проекте уже указан класс защиты, добавьте его к запросу.'],
 ['Подбор шумоизоляции',
  'Укажите этаж и источник шума за окном. Для спальни у дороги сравним конструкции с разной толщиной стёкол. Число камер само по себе не определяет, насколько тихо будет в комнате.',
  'Шум со стороны дороги и со двора может отличаться. Отметьте на плане комнаты, для которых особенно важна тишина. Обсудим состав стеклопакета для каждого фасада.',
  'Для переговорной, офиса или гостиничного номера укажите источник шума и требуемую звукоизоляцию, если она есть в проекте. Подберём состав стеклопакета под задачу.']
]
const purpose=$('#purpose')
let application=0,goal=0
function useCase(i,n,activate){
 application=i;goal=n
 all('.case').forEach((el,k)=>el.setAttribute('aria-pressed',k===i))
 all('[data-goal]').forEach((el,k)=>el.setAttribute('aria-pressed',k===n))
 $('#use-title').textContent=solutions[n][0]
 $('#use-copy').textContent=solutions[n][i+1]
 $('#use-apply').firstChild.nodeValue='Подобрать '+uses[i]+' '
 purpose.selectedIndex=i
 if(activate){
   if(n<3)product(n)
   else select.selectedIndex=4
   if(!quiet)gsap.fromTo('.recommend',{y:13,opacity:.45},{y:0,opacity:1,duration:.38,ease:'power2.out',overwrite:true})
 }
}
let explicitGoal=false
all('.case').forEach((b,i)=>b.onclick=()=>useCase(i,explicitGoal?goal:i,true))
all('[data-goal]').forEach((b,i)=>b.onclick=()=>{explicitGoal=true;useCase(application,i,true)})
$('#use-apply').addEventListener('click',()=>useCase(application,goal,true))
purpose.onchange=()=>{if(purpose.selectedIndex<3)useCase(purpose.selectedIndex,goal,false)}
function setChambers(n){
 chambers.value=n
 all('[data-chambers]').forEach(b=>b.setAttribute('aria-pressed',Number(b.dataset.chambers)===n))
 $('#unit-text').textContent=n===2?'Три стекла и две герметичные камеры между ними. Такая конструкция помогает сохранить тепло в жилых комнатах зимой.':'Два стекла образуют одну герметичную камеру. Такая конструкция легче двухкамерной при равной толщине стекла.'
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
 text.value=['Здравствуйте! Прошу рассчитать стоимость стеклопакетов.','','Объект — '+purpose.value.toLowerCase(),'Тип — '+select.value.toLowerCase(), 'Количество камер — '+chambers.value,($('#measured').hidden?'Размер':'Примерный размер по фото')+' — '+width.value+' × '+height.value+' мм','Количество — '+quantity.value+' шт.','Общая площадь — '+area.textContent,'','Подскажите, пожалуйста, сроки изготовления.'].join('\n')
 copy.textContent='Скопировать текст';link();dialog.showModal()
}
dialog.querySelector('.close').onclick=()=>dialog.close()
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
if(!quiet&&!scrollY&&!location.hash){
 controls.intro=1
 gsap.to(controls,{intro:0,ease:'power3.out',duration:1.55,onUpdate:drawSoon})
 gsap.from('.origin,.hero h1,.hero-text p,.hero .actions',{y:23,duration:.85,ease:'power3.out',stagger:.07,clearProps:'transform'})
 gsap.from('.vistas button',{scale:.72,duration:.75,stagger:.08,ease:'power3.out',clearProps:'transform'})
}
})()
