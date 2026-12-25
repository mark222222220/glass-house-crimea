// The page owns pause, visibility and scroll. Only the video clock controls progress.
;window.startMovie = function startMovie(video, folder, at, onFail) {
  const controller = new AbortController()
  const {signal} = controller
  const base = new URL(folder, document.baseURI)
  const url = file => new URL(file, base).href
  const start = Math.max(0, Number(at) || 0)
  let blob, media, src
  function cleanup() {
    if (signal.aborted) return
    controller.abort()
    if (blob) URL.revokeObjectURL(blob)
    // Leave the last displayed frame in place until the caller replaces the source.
  }
  function fail() {
    if (signal.aborted) return
    cleanup()
    onFail()
  }
  async function get(file, json = false) {
    for (let attempt = 0; ; attempt++) {
      try {
        const response = await fetch(url(file), {signal})
        if (!response.ok) throw Error('Movie: HTTP ' + response.status)
        return await (json ? response.json() : response.arrayBuffer())
      } catch (error) {
        if (signal.aborted || attempt) throw error
      }
    }
  }
  async function stream() {
    const info = await get('index.json', true)
    if (signal.aborted) return
    const {mime, duration, segments} = info
    if (!MediaSource.isTypeSupported(mime)) throw Error('Unsupported video format')
    const from = Math.min(start, duration - 1 / info.fps)
    let next = segments.findIndex(segment => segment.end > from)
    if (next < 0) throw Error('No segment for requested time')
    const buffer = media.addSourceBuffer(mime)
    media.duration = duration
    buffer.addEventListener('error', fail, {signal})
    const update = action => new Promise((resolve, reject) => {
      if (signal.aborted) return reject(signal.reason)
      buffer.addEventListener('updateend', resolve, {once:true, signal})
      action()
    })
    const append = bytes => update(() => buffer.appendBuffer(bytes))
    async function batch(initial) {
      const first = next
      // Start with enough data even if the requested time is near a segment boundary.
      const stop = initial ? from + 1.35 : segments[first].start + 2
      while (next < segments.length && segments[next].start < stop) next++
      const parts = await Promise.all(segments.slice(first,next).map(async part => {
        const bytes = await get(part.file)
        if (bytes.byteLength !== part.bytes) throw Error('Incomplete segment')
        return bytes
      }))
      for (const part of parts) await append(part)
    }
    await append(await get(info.init))
    if (signal.aborted) return
    if (from) video.currentTime = from
    await batch(true)
    let pumping = false
    async function pump() {
      if (pumping || signal.aborted || media.readyState !== 'open') return
      pumping = true
      try {
        while (!signal.aborted && !video.paused && next < segments.length &&
               segments[next].start < video.currentTime + 4) {
          const trim = Math.floor(video.currentTime) - 2
          if (trim > 0 && buffer.buffered.length && buffer.buffered.start(0) < trim)
            await update(() => buffer.remove(0, trim))
          if (signal.aborted) return
          await batch(false)
        }
        if (!signal.aborted && next === segments.length && media.readyState === 'open')
          media.endOfStream()
      } catch { fail() }
      finally { pumping = false }
    }
    for (const event of ['timeupdate','playing','waiting','play'])
      video.addEventListener(event, pump, {signal})
    await pump()
  }
  try {
    video.muted = true
    video.playsInline = true
    const hls = video.canPlayType('application/vnd.apple.mpegurl')
    const mse = window.MediaSource && MediaSource.isTypeSupported('video/mp4; codecs="avc1.640034"')
    if (hls && (!mse || /Apple/.test(navigator.vendor))) {
      src = url('master.m3u8') + (start ? '#t=' + start : '')
      if (start) video.addEventListener('loadedmetadata', () => {
        if (Math.abs(video.currentTime - start) > .04) video.currentTime = start
      }, {once:true, signal})
    } else if (mse) {
      media = new MediaSource()
      media.addEventListener('sourceopen', () => stream().catch(fail), {once:true, signal})
      src = blob = URL.createObjectURL(media)
    } else {
      queueMicrotask(fail)
      return cleanup
    }
    video.addEventListener('error', fail, {signal})
    video.src = src
    // Request playback in the user's gesture. A pause during loading must stay paused.
    if (start) video.currentTime = start
    video.play().catch(error => {
      if (error.name !== 'AbortError' || !video.paused) fail()
    })
  } catch { queueMicrotask(fail) }
  return cleanup
}

/* Scroll controls the frames. Only an explicit play request starts the movie. */
;(() => {
  const film=window.FILM
// Address the individual WebP frames on the static host with HTTP byte ranges.
// Neighbouring fast frames share a request. The full-resolution frame is fetched separately.
const frameCache=new Map()
async function frameBlob(url,signal){
  const key=url.slice(6,-10), rows=window.frameRanges[key]
  if(!rows)throw new Error('Unknown film group '+key)
  const compact=/^(low|mini)\//.test(key)
  const n=Number(url.slice(-9,-5))/(compact?2:1)
  const [part,start,length]=rows[n]
  const width=compact?9:/^(flow|vertical)\//.test(key)?6:1
  let lo=n,hi=n
  while(lo%width && rows[lo-1]?.[0]===part)lo--
  while(hi%width!==width-1 && rows[hi+1]?.[0]===part)hi++
  const a=rows[lo][1],b=rows[hi][1]+rows[hi][2]
  const tag=part+'-'+a
  if(signal?.aborted)throw signal.reason
  let request=frameCache.get(tag)
  if(!request){
    const src='media/frames/'+String(part).padStart(3,'0')+'.bin'
    request=(async()=>{
      const response=await fetch(src,{headers:{Range:'bytes='+a+'-'+(b-1)},signal:width===1?signal:undefined})
      if(!response.ok)throw Error('Film: HTTP '+response.status)
      const data=await response.blob()
      if(response.status===206&&data.size===b-a)return data
      if(response.status===200&&data.size>=b)return data.slice(a,b)
      throw Error('Incomplete frame data')
    })()
    if(width!==1){
      frameCache.set(tag,request)
      if(frameCache.size>20)frameCache.delete(frameCache.keys().next().value)
      request.catch(()=>frameCache.delete(tag))
    }
  }
  const batch=await request
  if(signal?.aborted)throw signal.reason
  return batch.slice(start-a,start-a+length,'image/webp')
}
async function frameImage(img,url,signal){
  const data=await frameBlob(url,signal)
  if(signal?.aborted)throw signal.reason
  const src=URL.createObjectURL(data)
  img.src=src
  try{await img.decode();return img}
  finally{URL.revokeObjectURL(src)}
}

  const titles=[
    ['Приёмка','Сверяем маркировку и осматриваем стекло'],
    ['Подача листа','На стол раскроя подаём один лист'],
    ['Раскрой и разлом','По карте раскроя получаем два стекла одинакового размера'],
    ['Передача на линию','Подаём стёкла на сборочную линию в нужном порядке'],
    ['Мойка, сушка и осмотр','После сборки до внутренних поверхностей уже не добраться'],
    ['Дистанционная рамка','Рамка задаёт расстояние между стёклами. Внутри профиля — осушитель'],
    ['Первый контур герметизации','Наносим бутил с обеих сторон рамки'],
    ['Сборка и прессование','Два стекла. Одна камера. Толщина пакета — 24 мм'],
    ['Второй контур герметизации','Заполняем наружный паз герметиком по всему периметру'],
    ['Контроль и отгрузка','Проверяем готовый стеклопакет и готовим его к перевозке'],
    ['Готовое окно','Подберём формулу для вашего окна']
  ]
  const $=s=>document.querySelector(s),root=$('#home'),pin=$('#factory'),canvas=$('#film')
  const intro=$('.opening'),caption=$('.caption'),final=$('.final-copy'),measure=$('.measure-line')
  const list=$('.still-list'),marks=$('.marks'),dialog=$('#chapters'),counter=$('.counter')
  const toggle=$('.motion'),hint=$('.scroll-hint'),credit=$('.disclosure')
  const portrait=matchMedia('(max-aspect-ratio: 4/5)'),reduce=matchMedia('(prefers-reduced-motion: reduce)')
  const net=navigator.connection,local=location.protocol==='file:'
  const context=canvas.getContext('2d',{alpha:false})
  const pad=(n,k=2)=>String(n).padStart(k,'0')
  const quality=$('.film-quality'),poster=$('#film-poster')
  const play=$('.film-play'),playLabel=play.querySelector('span'),video=$('#film-video')
  const path=(name,i,n,ext='webp')=>'media/'+name+'/'+pad(i+1)+'/'+pad(n,4)+'.'+ext
  if(!film || film.length!==titles.length)return
  // The light reference manifest stays reusable by the studio tools.
  for(const chapter of film){
    chapter.count=1+3*(chapter.count-1)
    chapter.poster*=3
  }
  let still=false,variant='',range=0,pos=0,raf=0,initialized=false
  let adapt=false,slowFrames=0,slowSince=0,lowBandwidth=false,always=false,compact=false,full=''
  let active=-1,previous=-1,direction=1,selected=-1,drawn=-1,lastMode=''
  let frames=[],offsets=[],capacity=10,queue=[],parallel=3
  let settle=0,detail=null,loading=null,velocity=1,lastChange=0
  const pool=new Map(),pending=new Map()
  // Same frame order, lead-in and final hold as studio/preview4k.m.
  const fps=60,lead=30,hold=72,movieOffsets=[0]
  for(const chapter of film)movieOffsets.push(movieOffsets.at(-1)+chapter.count)
  const duration=(lead+movieOffsets.at(-1)+hold)/fps
  let disposeMovie=null,detailJob=null
  let playing=false,sequence=false,playFrame=0,origin=0,clockStart=0,run=0
  let pausedTime=0,pausedAt=-1,lastTick=0,lastTime=0
  const ticks=[],items=[]
  const limited=()=>!!(net?.saveData || reduce.matches)
  const connectionSlow=()=>!local && (lowBandwidth || /2g|3g/.test(net?.effectiveType) ||
    (!net?.effectiveType && net?.downlink>0 && net.downlink<1.6))
  function scale(){
    const tall=portrait.matches
    full=tall?'portrait4k':'uhd'
    compact=!always && connectionSlow()
    quality.hidden=still
    play.hidden=still
    quality.setAttribute('aria-pressed',String(always))
    quality.querySelector('span').textContent=always?'Всегда':'Авто'
    quality.title=always?'Включить автоматический выбор качества':'Все кадры в 4K, включая быструю прокрутку'
    const next=always?full:compact?(tall?'mini':'low'):(tall?'vertical':'flow')
    if(variant===next)return
    flush(true)
    variant=next
    canvas.dataset.quality=variant
    frames=[];offsets=[]
    film.forEach(({count},i)=>{
      offsets.push(frames.length)
      for(let j=0;j<count;j+=compact?6:1){
        frames.push({i,j,url:compact?path(variant,i,j/3,'webp'):path(variant,i,j)})
      }
    })
    offsets.push(frames.length)
    capacity=always?5:compact?9:tall?16:12
    parallel=always?3:local?4:3
  }
  function free(image){image.close?.()}
  function stopDetail(){
    clearTimeout(settle)
    detailJob?.abort();detailJob=null
    if(loading){loading.removeAttribute('src');loading=null}
  }
  function releaseDetail(){
    if(detail){detail.remove();detail=null}
  }
  function flush(retain=false){
    stopDetail()
    if(retain!==true)releaseDetail()
    for(const job of pending.values())job.abort()
    pending.clear();queue=[]
    for(const image of pool.values())free(image)
    pool.clear()
    previous=drawn=selected=-1
    velocity=1
  }
  // This timeout only replaces a frame by its full-size twin. It cannot move the playhead.
  function refine(id){
    if((id && always) || compact || still || playing)return
    settle=setTimeout(async()=>{
      if(selected!==id || document.hidden || still)return
      const {i,j}=frames[id]
      const image=loading=new Image()
      image.decoding='async'
      image.alt=''
      image.id='film-detail'
      image.dataset.frame=j
      image.dataset.chapter=pad(i+1)
      detailJob=new AbortController()
      try{await frameImage(image,path(full,i,j),detailJob.signal)}catch{if(loading===image)loading=null;return}
      if(loading!==image || selected!==id || still)return
      loading=null
      releaseDetail()
      detail=image
      canvas.after(detail)
      canvas.dataset.chapter=pad(i+1)
      canvas.dataset.frame=j
      canvas.dataset.display=full
      drawn=id
      video.hidden=true
    },id===0?0:local?58:120)
  }
  // file: cannot use fetch for sibling assets in Chromium.
  async function decode(url,signal){
    if(!always && !local && window.createImageBitmap){
      const started=performance.now()
      const body=await frameBlob(url,signal)
      if(!signal.aborted && !compact && !always && body.size>4096){
        const ms=performance.now()-started
        if(ms>340 && body.size*1000/ms<250000){
          if(!slowFrames)slowSince=started
          slowFrames++
        }else slowFrames=0
        if(slowFrames>=3 && started-slowSince>600 && !lowBandwidth){
          lowBandwidth=true
          adapt=true
        }
      }
      return createImageBitmap(body)
    }
    const image=new Image()
    image.decoding='async'
    const abort=()=>image.removeAttribute('src')
    signal.addEventListener('abort',abort,{once:true})
    try{return await frameImage(image,url,signal)}
    finally{signal.removeEventListener('abort',abort)}
  }
  function pump(){
    while(queue.length && pending.size<parallel){
      const id=queue.shift()
      if(pool.has(id)||pending.has(id))continue
      const job=new AbortController()
      pending.set(id,job)
      decode(frames[id].url,job.signal).then(image=>{
        if(job.signal.aborted)return free(image)
        pool.set(id,image)
        if(pool.size>capacity){
          const oldest=pool.keys().next().value
          free(pool.get(oldest));pool.delete(oldest)
        }
        if(drawn!==selected && frames[id].i===active)schedule()
      }).catch(()=>{
        if(job.signal.aborted || selected!==id)return
        if(always){always=false;resize()}
        else mode(true,true)
      }).finally(()=>{
        if(pending.get(id)===job)pending.delete(id)
        pump()
      })
    }
  }
  function request(id){
    const oldDirection=direction,delta=id-previous,now=performance.now()
    direction=delta>=0?1:-1
    const gap=Math.abs(delta),jump=gap>32 || previous<0 || now-lastChange>92
    velocity=jump||direction!==oldDirection?1:Math.max(1,.35*velocity+.65*gap)
    previous=selected=id
    lastChange=now
    stopDetail()
    refine(id)
    // Prioritise the predicted next display position, especially on long trackpad swipes.
    const next=[id]
    const look=pos===0?2:always?(velocity>1.6?0:2):compact?5:local?7:4
    const stride=velocity>1.6?Math.round(velocity):1
    for(let d=1;d<=look;d++){
      const step=d<=3?stride*d:stride>1?(d%2?stride+1:stride-1)+Math.floor((d-4)/2)*stride:d
      next.push(id+direction*step)
    }
    if(!always && stride===1 && id>0)next.push(id-direction,id-direction*2)
    const keys=new Set(next.filter(k=>k>0 && k<frames.length))
    for(const [k,job] of pending){
      // Let in-flight nearby decodes finish so fast scrolling cannot starve the display.
      if(!keys.has(k) && (jump || oldDirection!==direction || Math.abs(k-id)>Math.max(always?12:4,(always?6:3)*stride))){
        job.abort();pending.delete(k)
      }
    }
    queue=[...keys]
    for(const k of queue)if(pool.has(k)){
      const image=pool.get(k)
      pool.delete(k);pool.set(k,image)
    }
    pump()
  }
  function paint(){
    if(selected===drawn)return
    if(selected===0){
      releaseDetail()
      canvas.hidden=true;drawn=0;canvas.dataset.chapter='01';canvas.dataset.frame='0'
      canvas.dataset.display=portrait.matches?'vertical':'flow'
      return
    }
    let nearest=-1
    if(pool.has(selected))nearest=selected
    else for(const id of pool.keys()){
      if(frames[id].i!==active)continue
      if((id-selected)*direction>0 || (drawn>=0 && frames[drawn].i===active && (id-drawn)*direction<=0))continue
      if(nearest<0||Math.abs(id-selected)<Math.abs(nearest-selected))nearest=id
    }
    if(nearest<0||nearest===drawn)return
    const image=pool.get(nearest)
    if(always){
      image.alt=''
      image.id='film-detail'
      image.dataset.chapter=pad(active+1)
      image.dataset.frame=frames[nearest].j
      if(detail)detail.replaceWith(image)
      else canvas.after(image)
      detail=image
      canvas.hidden=true
    }else{
      if(canvas.width!==image.width)canvas.width=image.width
      if(canvas.height!==image.height)canvas.height=image.height
      context.drawImage(image,0,0)
      releaseDetail()
      canvas.hidden=false
    }
    drawn=nearest
    canvas.dataset.chapter=pad(active+1)
    canvas.dataset.frame=frames[nearest].j
    canvas.dataset.display=variant
  }
  function index(i,n){
    return Math.min(offsets[i+1]-1,offsets[i]+Math.round(n/(compact?6:1)))
  }
  function mark(i){
    if(active===i)return
    active=i
    counter.querySelector('strong').textContent=pad(i+1)
    ticks.forEach((b,k)=>{
      b.setAttribute('aria-current',k===i)
      b.tabIndex=k===i?0:-1
      items[k].setAttribute('aria-current',k===i)
    })
    caption.firstElementChild.textContent=titles[i][0]
    caption.lastElementChild.textContent=titles[i][1]
  }
  function explain(i,t){
    const first=!playing&&i===0&&t<.28,last=i===10&&t>=.48
    const detail=!playing&&i===7&&t>=.9
    const macro=!playing&&((i===1&&t>=.24&&t<=.42)||(i===2&&((t>=.30&&t<=.735)||t>=.85))||
      (i===4&&t>=.3&&t<=.7)||(i===5&&t>=.53)||(i===6&&t>=.38&&t<=.75)||
      (i===7&&t>=.28)||(i===8&&t>=.46)||(i===9&&t<=.13))
    const mode=first?'opening':last?'final':detail?'ruler':macro?'detail':'stage'
    if(mode===lastMode)return
    lastMode=mode
    intro.hidden=!first;final.hidden=!last;caption.hidden=first||last||macro
    measure.hidden=!detail
    hint.hidden=!first||still||playing;credit.hidden=!hint.hidden
    pin.classList.toggle('at-end',last)
    pin.classList.toggle('watching',playing)
    pin.classList.toggle('in-scene',!first&&!last)
    pin.classList.toggle('macro',macro)
  }
  function render(){
    raf=0
    const top=root.getBoundingClientRect().top
    const pinned=-top<=range+1
    document.body.classList.toggle('on-film',pinned)
    if(still){
      if(pinned)mark(0)
      else{
        let chapter=0
        while(chapter<10 && list.children[chapter+1].getBoundingClientRect().top<innerHeight*.45)chapter++
        mark(chapter)
      }
      return
    }
    const u=Math.max(0,Math.min(100,-top/range*100))
    if(adapt&&u!==pos&&!playing){adapt=false;scale()}
    pos=u
    const i=pos>=100?10:film.findIndex(c=>pos<c.end)
    const {start,end,count}=film[i],t=(pos-start)/(end-start)
    mark(i);explain(i,t)
    if(!playing){
      if(pausedAt!==scrollY)pausedAt=-1
      const label=pos>=99.99?'Повторить':pos>0||pausedAt===0?'Продолжить':'Смотреть фильм'
      if(playLabel.textContent!==label)playLabel.textContent=label
    }else if(!sequence)return
    if(-top>range+innerHeight){
      if(selected>=0)flush()
      return
    }
    const id=index(i,Math.round(t*(count-1)))
    if(selected!==id)request(id)
    paint()
    if(!video.hidden && drawn===selected)video.hidden=true
  }
  function schedule(){if(!raf)raf=requestAnimationFrame(render)}
  function timeAt(u){
    if(u<=0||u>=99.99)return 0
    const i=film.findIndex(c=>u<c.end),c=film[i]
    return (lead+movieOffsets[i]+(c.count-1)*(u-c.start)/(c.end-c.start))/fps
  }
  function follow(seconds){
    const frame=Math.max(0,Math.min(movieOffsets.at(-1)-1,seconds*fps-lead))
    const i=movieOffsets.findIndex(n=>n>frame)-1,c=film[i]
    const t=Math.min(1,(frame-movieOffsets[i])/(c.count-1))
    const y=origin+range*(c.start+t*(c.end-c.start))/100
    if(Math.abs(scrollY-y)>.49)scrollTo({top:y,behavior:'instant'})
  }
  function pauseFilm(finished=false){
    if(!playing)return
    playing=false
    play.classList.remove('buffering')
    play.title=''
    run++
    cancelAnimationFrame(playFrame)
    video.pause()
    pausedTime=lastTime
    pausedAt=finished?-1:scrollY
    play.setAttribute('aria-pressed','false')
    lastMode=''
    if(finished)follow(duration)
    // Keep the decoded frame visible until paint or refine replaces it.
    selected=-1
    schedule()
  }
  function useFrames(){
    if(!playing||sequence)return
    sequence=true
    video.pause()
    disposeMovie?.();disposeMovie=null
    if(video.hasAttribute('src')){
      video.removeAttribute('src')
      video.load()
    }
    clockStart=performance.now()-lastTime*1000
    schedule()
  }
  function tick(now){
    if(!playing)return
    if(sequence){
      lastTime=(now-clockStart)/1000
      if(lastTime>=duration)return pauseFilm(true)
      follow(lastTime)
    }else if(video.ended)return pauseFilm(true)
    else if(video.readyState>=2&&!video.paused&&!video.seeking&&video.currentTime!==lastTime){
      video.hidden=false
      lastTime=video.currentTime
      lastTick=now
      follow(lastTime)
    }else if(now-lastTick>(always?120000:14500))useFrames()
    const waiting=!sequence&&now-lastTick>450
    if(play.classList.contains('buffering')!==waiting){
      play.classList.toggle('buffering',waiting)
      playLabel.textContent=waiting?'Загрузка 4K…':'Пауза'
      play.title=waiting?'Поставить на паузу':''
    }
    playFrame=requestAnimationFrame(tick)
  }
  function startFilm(){
    if(playing||still)return
    origin=root.getBoundingClientRect().top+scrollY
    const u=Math.min(100,Math.max(0,(scrollY-origin)*100/range))
    const at=pausedAt===scrollY&&u<99.99?pausedTime:timeAt(u)
    if(adapt){adapt=false;scale()}
    const session=++run
    playing=true
    lastMode=''
    lastTime=at
    lastTick=performance.now()
    play.setAttribute('aria-pressed','true')
    playLabel.textContent='Пауза'
    flush(true)
    if(!at)follow(0)
    schedule()
    playFrame=requestAnimationFrame(tick)
    // Avoid downloading a film on page load or on a slow connection.
    sequence=false
    disposeMovie?.();disposeMovie=null
    if(compact||!video.canPlayType('video/mp4; codecs="avc1.640034"'))return useFrames()
    const folder='media/play-'+(portrait.matches?'tall':'wide')+'/'
    disposeMovie=window.startMovie(video,folder,at,()=>{if(run===session)useFrames()})
  }
  play.onclick=()=>playing?pauseFilm():startFilm()
  video.onended=()=>{if(!sequence)pauseFilm(true)}
  const interrupt=()=>pauseFilm()
  for(const type of ['wheel','touchmove'])addEventListener(type,interrupt,{passive:true,capture:true})
  document.addEventListener('click',e=>{if(!play.contains(e.target))interrupt()},true)
  addEventListener('keydown',e=>{
    if(['PageDown','PageUp','Home','End','ArrowDown','ArrowUp','Escape'].includes(e.key) ||
      (e.key===' '&&!play.contains(e.target)))interrupt()
  })
  function seek(i,focus){
    interrupt()
    if(still){
      const card=list.children[i]
      card.scrollIntoView({behavior:'instant'})
      if(focus)card.focus({preventScroll:true})
    }else{
      const chapter=film[i]
      const at=i===0?.52:i===10?.73:.16
      const y=chapter.start+(chapter.end-chapter.start)*at
      scrollTo({top:root.getBoundingClientRect().top+scrollY+range*y/100,behavior:'instant'})
      if(focus)(ticks[i].offsetWidth?ticks[i]:counter).focus({preventScroll:true})
      schedule()
    }
  }
  window.seekFactory=seek
  function stills(){
    if(list.children.length)return
    titles.forEach(([title,desc],i)=>{
      const card=document.createElement('article')
      card.tabIndex=-1
      const poster=film[i].poster/3
      const compact=lowBandwidth || net?.saveData || /2g|3g/.test(net?.effectiveType)
      const image=compact?path('low',i,poster-poster%2,'webp'):path('flow',i,poster*3)
      card.innerHTML='<img alt=""><div><span>'+pad(i+1)+' / 11</span><h2>'+title+'</h2><p>'+desc+'</p></div>'
      card.querySelector('img').onerror=e=>{e.target.hidden=true;card.classList.add('no-image')}
      list.append(card)
      const stillImage=card.querySelector('img')
      frameImage(stillImage,image).catch(()=>stillImage.onerror({target:stillImage}))
    })
    const actions=final.cloneNode(true)
    actions.hidden=false
    actions.querySelector('h2').remove()
    actions.querySelector('.final-brand').remove()
    list.lastElementChild.lastElementChild.append(actions)
  }
  function resize(){
    const before=range
    scale()
    range=still?0:Math.max(1,root.offsetHeight-pin.offsetHeight)
    // Keep the action under the camera when turning a phone sideways.
    if(!still && before && range!==before && pos>0 && pos<100){
      scrollTo({top:root.getBoundingClientRect().top+scrollY+range*pos/100,behavior:'instant'})
    }
    schedule()
  }
  function mode(simple,failure=false){
    interrupt()
    video.hidden=true
    const remember=initialized && active>=0 && -root.getBoundingClientRect().top>0
    const after=initialized && root.getBoundingClientRect().bottom<=1
    const bottom=root.getBoundingClientRect().bottom
    const i=active
    still=simple
    root.classList.toggle('running',!still)
    lastMode=''
    if(still){
      flush();canvas.hidden=true;explain(0,0)
      stills()
    }
    list.hidden=!still
    toggle.querySelector('span').textContent=still?'С анимацией':'Без анимации'
    toggle.querySelector('path').setAttribute('d',still?'M6 4l13 8-13 8Z':'M8 5v14m8-14v14')
    toggle.hidden=failure || (still&&limited())
    resize()
    if(after)scrollBy({top:root.getBoundingClientRect().bottom-bottom,behavior:'instant'})
    else if(remember)seek(i,false)
    initialized=true
  }
  titles.forEach(([title],i)=>{
    const tick=document.createElement('button'),item=document.createElement('button')
    tick.innerHTML='<b>'+title+'</b><span>'+pad(i+1)+'</span>'
    tick.setAttribute('aria-label',pad(i+1)+' — '+title)
    item.innerHTML='<span>'+pad(i+1)+'</span>'+title
    ticks.push(tick);items.push(item)
    marks.append(tick);dialog.querySelector('nav').append(item)
    item.onclick=()=>{dialog.close();seek(i,false)}
    tick.onclick=()=>seek(i,false)
    tick.onkeydown=e=>{
      const to={ArrowUp:i-1,ArrowDown:i+1,Home:0,End:10}[e.key]
      if(to===undefined)return
      e.preventDefault();seek(Math.min(10,Math.max(0,to)),true)
    }
  })
  dialog.querySelector('button').onclick=()=>dialog.close()
  dialog.addEventListener('click',e=>{if(e.target.closest('a'))dialog.close()})
  counter.onclick=()=>{dialog.showModal();items[Math.max(0,active)].focus()}
  quality.onclick=()=>{always=!always;resize()}
  function recoverPoster(){
    if(poster.dataset.retried)return
    poster.dataset.retried='1'
    poster.parentElement.querySelectorAll('source').forEach(s=>s.remove())
    poster.src=path(portrait.matches?'tall':'wide',0,0,'webp')
  }
  poster.addEventListener('error',recoverPoster)
  if(poster.complete&&!poster.naturalWidth)recoverPoster()
  toggle.onclick=()=>mode(!still)
  reduce.addEventListener('change',()=>mode(limited()))
  net?.addEventListener('change',()=>{
    if(net.saveData&&!still)mode(true)
    else{
      if(net.effectiveType==='4g' && net.downlink>=4){slowFrames=0;lowBandwidth=false}
      adapt=true
    }
  })
  addEventListener('scroll',schedule,{passive:true})
  addEventListener('resize',resize)
  // WebKit can report the new CSS aspect ratio after the initial resize event.
  portrait.addEventListener('change',()=>{interrupt();video.hidden=true;resize()})
  if(window.ResizeObserver){
    const sections=new ResizeObserver(()=>{
      if(!still && range!==Math.max(1,root.offsetHeight-pin.offsetHeight))resize()
    })
    sections.observe(pin);sections.observe(root)
  }
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){interrupt();stopDetail()}
    else if(selected>=0&&!detail)refine(selected)
  })
  addEventListener('pagehide',()=>{interrupt();flush()})
  addEventListener('pageshow',resize)
  mode(limited()||!context,!context)
})()
