(()=>{
const data=[
 ['Однокамерный','4–16–4',30,-4,2.7],
 ['Двухкамерный','4–10–4–10–4',33,-7,1.8],
 ['Двухкамерный с Low-E','4 MF NTRL S–14 Ar–4–14 Ar–И4',33,-7,.6],
 ['Однокамерный с триплексом','4 MF NTRL S–16 Ar–4.4.1',40,-6,1]
]
const lab=document.createElement('dialog')
lab.id='lab';lab.setAttribute('aria-labelledby','lab-title')
lab.innerHTML=`
 <button class="ring close" aria-label="Закрыть сравнение"><svg><use href="#x"/></svg></button>
 <h3 id="lab-title">Шум и тепло</h3>
 <label>Сравните конструкции<select id="spec">${data.map((d,i)=>'<option value="'+i+'">'+d[0]+'</option>').join('')}</select></label>
 <div id="lab-formula"></div>
 <div class="lab-grid">
   <div class="acoustics">
    <h4>Шум улицы</h4>
    <div class="soundtrack"><button id="play" aria-pressed="false" aria-label="Включить запись улицы"><svg viewBox="0 0 24 24"><path d="M7 4v16l13-8z"/></svg> <span>Включить звук</span></button><canvas id="wave" width="300" height="90" aria-hidden="true"></canvas></div>
    <div class="place"><button aria-pressed="true" id="street">На улице</button><button aria-pressed="false" id="inside">За стеклом</button></div>
    <div id="loss"></div>
    <p id="hear">Включите запись и переключайтесь между улицей и помещением.</p>
   </div>
   <div class="thermal">
    <h4 id="heat-title">Теплопотери</h4>
    <div id="watts"></div>
    <p id="metric"></p>
    <label>На улице <output for="outside"></output><input type="range" min="-25" max="40" value="0" id="outside"></label>
    <label>В комнате <output for="room"></output><input type="range" min="15" max="30" value="22" id="room"></label>
    <button id="link-area">Изменить размеры ↗</button>
   </div>
 </div>
 <p class="lab-note">Это модель. Влияние рамы, монтажа, солнца и вентиляции не учтено.</p>
 <details><summary>Как мы сравниваем</summary>
 <p>Примеры взяты из таблицы STiS Comfort «Мультифункциональные стеклопакеты», стр. 2. Они не подтверждают характеристики конкретного заказа.</p>
 <p>Для звука городского транспорта применяем поправку Ctr к индексу звукоизоляции Rw. В записи меняется только громкость. У двух обычных конструкций в примере показатель одинаковый. Фактический уровень в комнате зависит и от здания.</p>
 <p>Тепловой поток равен произведению Ug, площади из формы и разницы температур. Используется коэффициент теплопередачи для центра остекления. Значение приведено для всех указанных стеклопакетов.</p>
 <p>Звук — <a href="https://commons.wikimedia.org/wiki/File:Ambient_sound_street_traffic_Berlin_2026-05-17.oga" target="_blank" rel="noopener">Ambient sound street traffic Berlin</a>, SchlurcherBot / Panjamo, 2026, <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener">CC BY-SA 4.0</a>. MP3, зацикливание, изменение уровня.</p>
 </details>`
document.body.appendChild(lab)
const $=s=>lab.querySelector(s), get=s=>document.getElementById(s)
const spec=$('#spec'),play=$('#play'),wave=$('#wave'),ctx=wave.getContext('2d')
let audio,clip,node,gain,fft,buffer,playing=false,indoor=false,frame,first=true
const fmt=(n,d=1)=>n.toLocaleString('ru-RU',{maximumFractionDigits:d})
const transport=()=>{const d=data[spec.value];return d[2]+d[3]}
function calc(){
 const [,formula,rw,ctr,ug]=data[spec.value]
 const v=['width','height','quantity'].map(s=>get(s).validity.valid?Number(get(s).value):0)
 const area=v[0]*v[1]*v[2]/1e6, delta=Number($('#room').value)-Number($('#outside').value)
 const watts=ug*area*Math.abs(delta)
 $('#lab-formula').textContent=formula+' мм'
 $('#heat-title').textContent=delta<0?'Приток тепла':'Теплопотери'
 $('#watts').textContent=area?(watts>0&&watts<.1?'< 0,1':fmt(watts))+' Вт':'—'
 $('#metric').textContent=area?fmt(area,6)+' м² · Ug '+fmt(ug)+' Вт/(м²·К)':'Укажите размеры в форме'
 for(let id of ['room','outside']){
  const input=get(id)
  input.previousElementSibling.textContent=(Number(input.value)>0?'+':'')+input.value+' °C'
 }
 $('#loss').textContent='Ослабление на '+(rw+ctr)+' дБ'
 $('#street').setAttribute('aria-pressed',!indoor)
 $('#inside').setAttribute('aria-pressed',indoor)
 if(gain){
   const t=audio.currentTime
   gain.gain.cancelScheduledValues(t)
   gain.gain.setTargetAtTime(.72*(indoor?Math.pow(10,-transport()/20):1),t,.045)
 }
 if(!playing)paint()
}
function paint(){
 ctx.clearRect(0,0,wave.width,90)
 if(playing)fft.getByteTimeDomainData(buffer)
 ctx.fillStyle=indoor?'#f4b581':'#fcf3e8'
 for(let i=0;i<42;i++){
  const mag=playing?Math.max(3,Math.min(84,Math.abs(buffer[5*i]-128)*3)):3+Math.abs(Math.sin(i*.65)*Math.sin(i*.29))*(indoor?9:30)
  ctx.fillRect(4+i*7,45-mag/2,4,mag)
 }
 if(playing)frame=requestAnimationFrame(paint)
}
function stop(){
 playing=false;cancelAnimationFrame(frame)
 if(node){node.stop();node.disconnect();node=null}
 play.setAttribute('aria-pressed',false);play.setAttribute('aria-label','Включить запись улицы')
 play.querySelector('path').setAttribute('d','M7 4v16l13-8z');play.querySelector('span').textContent='Включить звук'
 paint()
}
play.onclick=async()=>{
 if(playing){stop();return}
 try{
   play.disabled=true
   if(!audio){
    audio=new (window.AudioContext||window.webkitAudioContext)()
    gain=audio.createGain();fft=audio.createAnalyser();fft.fftSize=512
    buffer=new Uint8Array(fft.fftSize);gain.connect(fft);fft.connect(audio.destination)
   }
   await audio.resume()
   if(!clip){
    const raw=window.roadMP3?Uint8Array.from(atob(window.roadMP3),c=>c.charCodeAt(0)).buffer:await (await fetch('assets/sound/road.mp3')).arrayBuffer()
    clip=await audio.decodeAudioData(raw)
   }
   if(!lab.open)return
   node=audio.createBufferSource();node.buffer=clip;node.loop=true;node.connect(gain);gain.gain.value=0
   calc();node.start();playing=true;paint()
   play.setAttribute('aria-pressed',true);play.setAttribute('aria-label','Остановить звук')
   play.querySelector('path').setAttribute('d','M6 4h4v16H6zM14 4h4v16h-4z');play.querySelector('span').textContent='Остановить'
   $('#hear').textContent='У первых трёх конструкций шум дороги ослабевает одинаково. Для сравнения выберите триплекс.'
 }catch(err){
   stop();$('#hear').textContent='Запись не открылась. Попробуйте ещё раз или сравните значения в дБ.'
 }finally{play.disabled=false}
}
$('#inside').onclick=()=>{indoor=true;calc()}
$('#street').onclick=()=>{indoor=false;calc()}
$('#link-area').onclick=()=>{lab.close();get('request').scrollIntoView()}
lab.oninput=calc;lab.onchange=calc
$('.close').onclick=()=>{stop();lab.close()}
lab.onclose=()=>{stop();if(audio)audio.suspend().catch(()=>{})}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing)stop()})
for(const b of document.querySelectorAll('[data-lab]'))b.onclick=()=>{
 if(first){spec.value=get('chambers').value==='2'?1:0;first=false}
 $('#hear').textContent='Включите запись и переключайтесь между улицей и помещением.'
 indoor=false;calc();lab.showModal();lab.scrollTop=0
}
})()
