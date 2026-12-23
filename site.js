(()=>{
'use strict'
const $=q=>document.querySelector(q), all=q=>Array.from(document.querySelectorAll(q))
const demo=new URLSearchParams(location.search).has('preview')
if(demo)document.documentElement.classList.add('demo')
const quiet=matchMedia('(prefers-reduced-motion: reduce)').matches&&!demo
const useMobile=matchMedia('(max-width:900px),(max-aspect-ratio:4/5)')
const portrait=useMobile
const panorama=$(".landscape")
const scene=makeGlass(useMobile.matches),photo=$('#coast'),layer=$('#glass'),views=all('.view')
let mobile,anchors=[],w=0,h=0,poses=[],progress={value:0},timeline,trigger
let shift=0,drawing=false,drag=false
let vista="sea",hasScrolled=false, lastNav=""
const mast=$(".mast"),explore=$(".explore"),heroView=views[0],navLinks=all("#nav a[href^='#']")
const heroText=$('.hero-text'),heroFoot=$('.hero-foot')
const rowElements=[$('#applications'),$('.production'),$('#faq')]
const sections=all('section')
let viewportY=0, hotspots=[], zones=[], storyRows=[], faqTop=0
let previousFooter=-1,previousOffset=NaN,previousHero=NaN,previousStage=""
let maxScroll=0,partnerTop=0,macroSize=[0,0]
const cast=$('.cast')
const controls={intro:0,tiltX:0,tiltY:0,spread:0,macro:0,two:0,part:0,tint:0,sx:1,sy:1,rotate:0,pulse:0}
const mix=(a,b,t)=>a+(b-a)*t,clamp=x=>Math.min(1,Math.max(0,x)),smooth=t=>clamp(t)**2*(3-2*clamp(t))
// Ease only the ends of the interval. This bounds speed during the long
// transfers between the text blocks, including fast swipes in reverse.
function glide(x){
 const u=clamp(x),r=.18
 if(u<r)return .5*u*u/(r*(1-r))
 if(u>1-r)return 1-.5*(1-u)*(1-u)/(r*(1-r))
 return (u-.5*r)/(1-r)
}
const yPage=el=>el.getBoundingClientRect().top+scrollY
function drawSoon(){
 if(drawing)return
 drawing=true
 requestAnimationFrame(()=>{drawing=false;draw()})
}
function pose(view,i){
 const r=view.getBoundingClientRect(),width=r.width,height=r.height
 let x=r.left+width*.5,y=r.top+scrollY+height*.5
 const states=mobile?[
  [Math.min(h*.289,width*.74),0,-36,0],
  [Math.min((height-78)*.78,width*.695),-7,-41,0],
  [Math.min((height-41)*.8,width*.75),-4,-32,0],
  [Math.min(height*.68,width*.60),-12,-48,8],
  [Math.min(height*.75,width*.375),-6,-37,0],
  [Math.min(height*.72,width*.57),0,-33,0]
 ]:[
  [Math.min(height*.8,width*.94),0,-36,0],
  [Math.min((height-70)*.81,width*.765),-7,-41,0],
  [Math.min((height-38)*.81,width*.875),-4,-32,0],
  [Math.min(height*.73,width*.76),-12,-48,8],
  [Math.min(height*.72,width*.75),-6,-37,0],
  [Math.min(height*.73,width*.72),0,-33,0]
 ]
 if(i===0){
   x=w*(mobile?.5:.747)
   y=h*(mobile?.700:.54)+(h*(mobile?.289:.55)-states[0][0])*.55
 }
 if(i===1){
   y-=mobile?40:48
   macroSize=[width*.97,height-(mobile?87:117)]
 }
 if(i===2)y-=mobile?22:31
 if(i===4){if(mobile)x-=width*.27;else y-=height*.065}
 if(i===5&&mobile)y=yPage($('footer'))-20-states[i][0]*.5
 if(i===5&&!mobile){
   x=w*.747
   y=document.documentElement.scrollHeight-innerHeight+h*.83-states[i][0]*.54
 }
 const [size,rx,ry,rz]=states[i]
 return {start:yPage(view.closest("section")),x,y,h:size,rx,ry,rz,sea:i===0||i===5?1:0,dark:i===3?1:0}
}
function resize(){
 const oldMob=mobile
 w=panorama.clientWidth;h=panorama.clientHeight;mobile=useMobile.matches
 if(!w||!h)return
 const src=vista==='sea'?(portrait.matches?coastImages.tall:coastImages.wide):coastImages[vista]
 if(photo.getAttribute('src')!==src)photo.src=src
 scene.size(w,h,mobile)
 poses=views.map(pose)
 let end=Math.max(1,document.documentElement.scrollHeight-innerHeight)
 const dock=mobile?65:76
 const heroBox=heroView.getBoundingClientRect()
 hotspots=[heroBox.left,heroBox.top+scrollY,heroBox.width,heroBox.height]
 viewportY=innerHeight
 const extras=rowElements
 // Interpolate across the join between scenes, and continue the page's
 // native movement while reading longer articles in each section.
 zones=sections.map((s,i)=>{
   const top=yPage(s)
   const extra=extras[i-2]
   const height=extra?yPage(extra)-top:s.offsetHeight
   return {top,base:i===5?end:i===0?0:Math.min(end-1,top+Math.max(0,Math.min((height-innerHeight)*.34,36))-dock*.32),end:top+height,bottom:top+s.offsetHeight}
 })
 anchors=zones.map(z=>z.base)
 storyRows=rowElements.map(el=>({el,top:yPage(el),height:el.offsetHeight,shown:-1}))
 faqTop=yPage($('#faq'));partnerTop=yPage($('#partners'))
 if(oldMob!==mobile)controls.rotate=0
 maxScroll=end
 if(timeline)timeline.clear()
 else timeline=gsap.timeline({paused:true,defaults:{ease:'none'}})
 progress.value=0
 anchors.slice(1).forEach((a,i)=>timeline.fromTo(progress,{value:i},{value:i+1,duration:Math.max(1,a-anchors[i]),immediateRender:false}))
 if(!trigger)trigger=ScrollTrigger.create({animation:timeline,trigger:document.body,start:0,end:()=>maxScroll,scrub:true,onUpdate:drawSoon,onRefresh:drawSoon})
 trigger.refresh()
 drawSoon()
}
function draw(){
 if(!poses.length)return
 // Use the same scroll sample for camera, object and DOM. Safari can
 // composite a scroll before ScrollTrigger has delivered the next tick.
 const y=Math.max(0,Math.min(maxScroll,window.scrollY))
 if(Math.abs(timeline.time()-y)>.01)timeline.time(y,true)
 let now=Math.max(0,Math.min(progress.value,5))
 if(quiet)now=Math.round(now)
 const i=Math.min(4,Math.floor(now))
 let t=now-i
 let a=poses[i],b=poses[i+1],p={}
 let offset=0
 if(!quiet){
   if(i===0)offset=-Math.max(0,y)*(mobile?1:.84)
   else if(i===4)offset=Math.max(0,anchors[5]-y)*.72
 }
 // Keep the bottom of the sample on the stone ledge until the footer.
 if(mobile&&i===4){
   const ledge=b.y+b.h*.5-y-h*.844
   offset=mix(offset,ledge,smooth((t-.58)/.19))
 }
 if(previousOffset!==offset){
   panorama.style.transform='translate3d(0,'+offset+'px,0)'
   previousOffset=offset
 }
 p.scroll=y
 p.shift=offset/h
 const linger=i>=2
 let travel=smooth((t-.18)/.64),mid=Math.sin(Math.PI*travel)
 let at0=1-smooth((t-.13)/.72),at1=smooth((t-.2)/.67)
 for(let key of Object.keys(a))p[key]=mix(a[key],b[key],travel)
 p.cy=p.y-y
 p.cx=p.x
 // Camera deviations in the five joins. Scale is continuous at both ends.
 if(mobile&&!quiet){
   // Fold at the outer edge, travel along the margin, then cross the
   // section boundary horizontally. Times are relative to the anchor pair.
   const dir=i===3?-1:1,edge=Math.min(w*.026,30)
   const startX=dir>0?w-edge:edge,finishX=w-startX
   const seam=b.start+(i===0?32:i===4?66:0)
   const center=linger?Math.max(.5,Math.min(.80,(seam-h*.48-anchors[i])/(anchors[i+1]-anchors[i]))):.5
   const width=linger?Math.min(.104,(1-center)*.31):.128
   const span=anchors[i+1]-anchors[i]
   const wait=i===0?.025:Math.min(i===4?.22:.15,Math.max(58,a.y-anchors[i]-h*(i===4?.185:.35))/span)
   const depart=wait+(linger?Math.min(.155,248/span):.183)
   const arrive=linger?center+(1-center)*.33:.719
   const landed=Math.max(arrive+.08,Math.min(.965,(b.start-71-anchors[i])/span))
   const folded=smooth((t-wait)/(depart-wait)),open=smooth((t-arrive)/(landed-arrive))
   const cross=glide((t-center+width)/(2*width))
   const blade=Math.min(112,w*.265),line=Math.min(w*.426,188)
   const roll=smooth(1-Math.abs(t-center)/(width*1.17))
   const swell=smooth(1-Math.abs(t-center)/(width*.68))
   const rise=glide((t-depart*.84)/(center-width*.83-depart*.84))
   const fall=glide((t-center-width*.83)/(arrive+(landed-arrive)*.22-center-width*.83))
   const from=1-folded,between=folded-open
   p.cx=a.x*from+mix(startX,finishX,cross)*between+b.x*open
   p.cy=a.y+(seam-a.y)*rise+(b.y-seam)*fall-y
   p.h=a.h*from+mix(blade,line,swell)*between+b.h*open
   p.rx=a.rx*from+b.rx*open
   p.ry=a.ry*from+(-89+11*roll)*between+b.ry*open
   p.rz=a.rz*from+(i%2?-1:1)*90*roll+b.rz*open
   p.dark=a.dark*from+b.dark*open
   p.sea=a.sea*from+b.sea*open
   p.visible=linger?1-.72*smooth((t-depart)/.09)*(1-smooth((t-center+.14)/.09)):1
   // Reuse the raster when the thin edge only translates.
   mid=between
   p.detail=i===0?open:i===1?from:0
 }else if(!quiet){
   // During the two short crossings the assembled unit turns just above
   // the seam. Longer articles keep the edge in the outside margin.
   const span=anchors[i+1]-anchors[i],seam=b.start,dir=i%2?-1:1
   const middle=linger?Math.min(.82,Math.max(.5,(seam-.49*h-anchors[i])/span)):.50
   const start=linger?Math.min(.21,h*.50/span):.36
   const end=linger?middle+.30*(1-middle):.645
   const folded=smooth((t-.06)/(start-.06)),open=smooth((t-end)/Math.max(.06,1-end-Math.min(.105,104/span)))
   const from=1-folded,between=folded-open
   const half=linger?.095:.155
   const cross=glide((t-middle+half)/(2*half))
   const roll=smooth(1-Math.abs(t-middle)/(half*1.52))
   const edge=i%2?.027*w:.973*w
   const x1=linger||i===1?edge:a.x
   const x2=i===4?b.x:linger||i===0?(w-edge):b.x
   p.cx=a.x*from+mix(x1,x2,cross)*between+b.x*open
   const lift=glide((t-.111)/(middle-.18)),drop=glide((t-middle-.045)/(.88-middle))
   p.cy=a.y+(seam-a.y)*lift+(b.y-seam)*drop-y
   const line=Math.min(w*.18,h*.31)
   p.h=a.h*from+line*(.65+.35*roll)*between+b.h*open
   p.rx=a.rx*from+b.rx*open
   p.ry=a.ry*from+(-89+14*roll)*between+b.ry*open
   p.rz=a.rz*from+dir*90*roll*between+b.rz*open
   p.dark=a.dark*from+b.dark*open
   p.sea=a.sea*from+b.sea*open
   p.visible=linger?1-.68*smooth((t-start)/.07)*(1-smooth((t-middle+.155)/.06)):1
   mid=between
   p.detail=i===0?open:i===1?from:0
 }
 if(quiet){p.cy=p.y-y;p.cx=p.x}
 p.dark=smooth(p.dark)
 const entrance=controls.intro*(1-smooth(now*4))
 const hover=(1-smooth(now*3))
 p.ry+=entrance*17+controls.tiltX*hover
 p.rx+=entrance*4+controls.tiltY*hover
 p.rz+=entrance*2
 p.shine=-entrance*.95+controls.tiltX*hover*.018+mid*(i%2?.28:-.25)+shift*.045+controls.pulse*.4
 p.ry+=controls.rotate*(returning?1-smooth(Math.abs(y-rotationOrigin)/(w*.47)):1)+controls.pulse*11
 p.rx+=shift*1.8
 p.visible=p.visible??1
 p.tint=controls.tint
 p.detail??=i===0?at1:i===1?at0:0
 p.part=controls.part
 // The sample is sealed in every chapter. Only the section slider
 // moves the sheets apart. A macro inspection always shows the joint.
 p.gap=controls.spread*(controls.two?.48:.76)*p.detail
 p.ry-=p.detail*controls.spread*7
 p.macro=controls.macro*smooth((p.detail-.5)/.43)
 p.macroWidth=macroSize[0];p.macroHeight=macroSize[1]
 p.two=controls.two
 const order=smooth(1-Math.abs(now-4)*1.6)
 p.sx=mix(1,controls.sx,order);p.sy=mix(1,controls.sy,order)
 const footer=mobile?1:1-smooth((now-.175)/.10)
 if(previousFooter!==footer){
   heroFoot.style.opacity=footer
   heroFoot.style.pointerEvents=footer<.02?'none':'auto'
   previousFooter=footer
 }
 const point=scene.draw(p)
 const pin=now<.17 && !!point && !drag
 // A projected contact shadow stays on the sill as the glass turns.
 if(point?.base&&(now<.25||now>4.78)&&vista==='sea'){
   const [l,r,backR,backL]=point.base
   const x=(l.x+r.x+backR.x+backL.x)*.25
   const bottom=(l.y+r.y+backR.y+backL.y)*.25
   const len=Math.max(16,Math.abs(r.x-l.x)+Math.abs(backL.x-l.x))
   const angle=Math.atan((r.y-l.y)/(r.x-l.x||1))
   cast.style.transform='translate3d('+x+'px,'+(bottom+(mobile?y:0))+'px,0) rotate('+angle+'rad) scale('+len/167+','+Math.max(.58,p.h/420)+') translate(-50%,-50%)'
   cast.style.opacity=String(1-smooth(Math.min(now,5-now)/.17))
 }else if(cast.style.opacity!=='0')cast.style.opacity='0' 
 if(explore.hidden===pin)explore.hidden=!pin
 if(pin){
  const [x0,y0,vw,vh]=hotspots
  const dx=Math.max(16,Math.min(vw-(mobile?21:25),point.x-x0))
  const dy=Math.max(28,Math.min(vh-40,point.y+y-y0))
  explore.style.transform='translate3d('+dx+'px,'+dy+'px,0) translate('+(mobile?-21:-25)+'px,-50%)'
 }
 const scrolled=y>33
 if(hasScrolled!==scrolled){mast.classList.toggle('docked',scrolled);hasScrolled=scrolled}
 let view=0;zones.forEach((z,n)=>{if(y+viewportY*.29>=z.top)view=n})
 let link=['home','unit','types','factory','request','contact'][view]
 if(view===3&&y+viewportY*.29>=partnerTop)link="partners"
 if(view===4&&y+viewportY*.29>=faqTop)link='faq'
 if(view===2&&y+viewportY*.29>=storyRows[0].top)link='applications'
 if(lastNav!==link){
  navLinks.forEach(a=>{if(a.hash==='#'+link)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current')})
  lastNav=link
 }
 if(!quiet){
   const d=smooth(clamp(now*1.83))
   if(d!==previousHero){
     heroText.style.transform='translate3d(0,'+(-d*viewportY*.12)+'px,0)'
     previousHero=d
   }
   for(const item of storyRows){
     const u=clamp((y+viewportY-item.top)/(viewportY*.66))
     if(u!==item.shown){
       item.shown=u
       item.el.style.setProperty('--reveal',smooth(u))
     }
   }
 }
 const stage=now.toFixed(3)
 if(stage!==previousStage){layer.dataset.stage=stage;previousStage=stage}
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
let returning=false,rotationOrigin=0
function beginRotation(){
 gsap.killTweensOf(controls,'rotate')
 normalizeRotation()
 returning=false
}
function normalizeRotation(){
 controls.rotate=((controls.rotate%360+540)%360)-180
}
function turn(){
 beginRotation()
 if(!quiet){gsap.to(controls,{rotate:controls.rotate+360,duration:1.95,ease:'sine.inOut',overwrite:'auto',onUpdate:drawSoon,onComplete:normalizeRotation})}
 else update({rotate:controls.rotate+45})
}
const macro=$('.macro')
function magnify(enabled){
 macro.setAttribute('aria-pressed',String(enabled))
 macro.lastChild.nodeValue=enabled?' Обычный вид':' Кромка крупно'
 update({macro:enabled?1:0},.68)
}
macro.onclick=()=>magnify(macro.getAttribute('aria-pressed')!=='true')
$('.turn').onclick=()=>{if(controls.macro) magnify(false);turn()}
views.forEach((v,index)=>{
 v.addEventListener('pointerdown',e=>{
  if(e.target.closest('button,a,input,label,.model-tools,.spec-label')||e.button!==0||!e.isPrimary)return
  beginRotation();drag={id:e.pointerId,x:e.clientX,y:e.clientY,start:controls.rotate,active:false}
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
   normalizeRotation()
   if(!drag.active&&e.type==='pointerup'&&Math.abs(e.clientY-drag.y)<6)update({rotate:controls.rotate+45})
   v.classList.remove('drag');drag=false;shift=0;drawSoon()
 }
 v.addEventListener('pointerup',end);v.addEventListener('lostpointercapture',end);v.addEventListener('pointercancel',end)
})
window.addEventListener('scroll',()=>{
 if(!drag&&!returning&&Math.abs(controls.rotate)>.001){
   beginRotation()
   rotationOrigin=window.scrollY
   returning=true
   gsap.to(controls,{rotate:0,duration:quiet?0:.46,ease:'sine.inOut',onUpdate:drawSoon,onComplete:()=>{returning=false}})
 }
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
$('#spread').oninput=e=>{
 if(macro.getAttribute('aria-pressed')==='true')magnify(false)
 controls.spread=+e.target.value/100
 drawSoon()
}
const company=$('#company')
all('.company-open').forEach(el=>el.onclick=()=>{company.showModal();company.scrollTop=0})
company.querySelector('.close').onclick=()=>company.close()
company.addEventListener('click',e=>{if(e.target===company&&e.clientX<company.getBoundingClientRect().left)company.close()})
// Scenic views remain independent of the product requested by the customer.
const scenery=$('.scenery')
const closeScenery=()=>scenery.setAttribute('aria-expanded','false')
scenery.onclick=()=>scenery.setAttribute('aria-expanded',String(scenery.getAttribute('aria-expanded')!=='true'))
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeScenery()})
document.addEventListener('click',e=>{if(!e.target.closest('.scene-choice'))closeScenery()})
let photoTicket=0
all('[data-vista]').forEach(btn=>btn.onclick=async()=>{
 closeScenery()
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
const catalogTypes=[0,1,2,5]
function product(n){
 current=(n+4)%4
 $('#sample-count').textContent='0'+(current+1)+' / 04'
 $('#current').textContent=select.options[catalogTypes[current]].text
 $('#spec-tag').textContent=['Сохраняет тепло','Защищает от солнца','Защита при ударе','Снижает нагрев'][current]
 select.selectedIndex=catalogTypes[current]
 all('.choices button').forEach((b,j)=>{
  b.setAttribute('aria-expanded',j===current)
  b.nextElementSibling.hidden=j!==current
 })
 update({tint:[.05,.68,.33,1][current]})
 if(!quiet)gsap.fromTo(controls,{pulse:0},{pulse:1,duration:.36,ease:'sine.inOut',yoyo:true,repeat:1,onUpdate:drawSoon,overwrite:'auto'})
}
$('.next').onclick=()=>product(current+1)
$('.prev').onclick=()=>product(current-1)
$('.sample-link').onclick=()=>$('#types').scrollIntoView()
all('.choices button').forEach((b,i)=>b.onclick=()=>product(i))
select.onchange=()=>{const n=catalogTypes.indexOf(select.selectedIndex);if(n>=0)product(n)}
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
 $('#unit-text').textContent=n===2?'Три стекла по 4 мм и две камеры по 10 мм. Толщина пакета — 32 мм.':'Два стекла по 4 мм, между ними герметичная камера 16 мм. Толщина пакета — 24 мм.'
 controls.two=n-1
 drawSoon()
}
all('[data-chambers]').forEach(b=>b.onclick=()=>setChambers(Number(b.dataset.chambers)))
chambers.onchange=()=>setChambers(Number(chambers.value))
const parts=[$('#description').textContent,'Алюминиевую рамку гнём по размеру стекла. Внутри профиля находится влагопоглотитель, который помогает сохранять камеру сухой.','Бутил герметизирует стык между рамкой и стеклом. Снаружи по всему периметру наносим второй слой герметика.']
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
let decor=''
const decorButton=$('#request-form [data-decor]')
function setDecor(value){
 decor=value
 $('#remove-decor').hidden=!value
 decorButton.firstChild.nodeValue=value||'Добавить раскладку '
}
all('[data-decor]').forEach(button=>button.onclick=()=>{
 setMenu(false)
 window.openDecor(value=>{
   setDecor(value)
   if(!button.closest('#request-form'))$('#request').scrollIntoView()
 })
})
$('#remove-decor').onclick=()=>setDecor('')
const dialog=$('#draft'),text=$('#message'),mail=$('#email'),copy=$('#copy')
function link(){mail.href='mailto:glass.crim@gmail.com?subject='+encodeURIComponent('Запрос стоимости стеклопакетов')+'&body='+encodeURIComponent(text.value)}
text.oninput=link
$('#request-form').onsubmit=e=>{
 e.preventDefault();dimensions()
 text.value=['Здравствуйте! Прошу рассчитать стоимость стеклопакетов.','','Объект — '+purpose.value.toLowerCase(),'Тип — '+select.value.toLowerCase(), 'Количество камер — '+chambers.value,($('#measured').hidden?'Размер':'Примерный размер по фото')+' — '+width.value+' × '+height.value+' мм','Количество — '+quantity.value+' шт.',...(decor?[decor]:[]),'Общая площадь — '+area.textContent,'','Подскажите, пожалуйста, сроки изготовления.'].join('\n')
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
window.addEventListener('resize',()=>{
 if(!mobile||Math.abs(innerWidth-w)>2||Math.abs(panorama.clientHeight-h)>2)measure()
},{passive:true})
window.addEventListener('pageshow',measure)
document.fonts.ready.then(measure)
resize()
dimensions()
layer.dataset.engine=scene.webgl?'webgl':'svg'
if(!quiet&&!scrollY&&!location.hash){
 controls.intro=1
 gsap.to(controls,{intro:0,ease:'power3.out',duration:1.55,onUpdate:drawSoon})
 gsap.from('.origin,.hero h1,.hero-text p,.hero .actions',{y:23,duration:.85,ease:'power3.out',stagger:.07,clearProps:'transform'})
 gsap.from('.hero-foot>*',{y:15,duration:.78,stagger:.08,ease:'power3.out',clearProps:'transform'})
}
})()
