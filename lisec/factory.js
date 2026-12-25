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
  const net=navigator.connection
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
  // The small WebP stream covers every chapter first. Higher density frames arrive
  // progressively. A gesture never waits for an individual HTTP range response.
  let orientation='',full='',still=false,always=false,range=0,pos=0,raf=0,initialized=false
  let active=-1,lastMode='',selected=-1,drawn=-1,drawnRank=0,painting=null,revision=0
  let settle=0,detail=null,detailJob=null
  let playing=false,sequence=false,playFrame=0,origin=0,clockStart=0,run=0
  let pausedTime=0,pausedAt=-1,lastTick=0,lastTime=0,disposeMovie=null,profile=''
  let transfer=null,startedMoving=false,rate=0,tier=0,packs=[],retry=0
  const fps=60,lead=30,hold=72,movieOffsets=[0]
  for(const chapter of film)movieOffsets.push(movieOffsets.at(-1)+chapter.count)
  const duration=(lead+movieOffsets.at(-1)+hold)/fps
  const ticks=[],items=[],cache=new Map()
  const limited=()=>!!(net?.saveData || reduce.matches)
  const slow=()=>!!net?.saveData||/2g|3g/.test(net?.effectiveType)||(rate?rate<490000:net?.downlink>0&&net.downlink<4)
  function scale(){
    const tall=portrait.matches,next=tall?'tall':'wide'
    quality.hidden=still
    play.hidden=false
    if(still)playLabel.textContent='Смотреть фильм'
    quality.setAttribute('aria-pressed',String(always))
    quality.querySelector('span').textContent=always?'Всегда':'Авто'
    quality.title=always?'Автоматическое качество фильма':'Фильм и стоп-кадры в 4K'
    full=tall?'portrait4k':'uhd'
    canvas.dataset.quality=always?full:tall?'vertical':'flow'
    if(orientation===next)return
    stopPacks()
    flush()
    orientation=next
    startedMoving=false
    rate=tier=0
    packs=new Array(movieOffsets.at(-1))
  }
  function free(image){image?.close?.()}
  function stopPacks(){
    clearTimeout(retry)
    transfer?.abort()
    transfer=null
  }
  function stopDetail(){
    clearTimeout(settle)
    detailJob?.abort()
    detailJob=null
  }
  function releaseDetail(){
    detail?.remove()
    detail=null
  }
  function flush(){
    stopDetail()
    releaseDetail()
    for(const image of cache.values())free(image)
    cache.clear()
    revision++
    selected=drawn=-1
    drawnRank=0
    painting=null
  }
  function readBatch(bytes,offset,rank){
    const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
    let added=false
    while(bytes.length-offset>=6){
      const n=view.getUint16(offset),length=view.getUint32(offset+2)
      if(n>=packs.length||length>1000000||!length)throw Error('Invalid frame stream')
      if(bytes.length-offset<6+length)break
      if(!packs[n]||packs[n].rank<rank){
        packs[n]={blob:new Blob([bytes.subarray(offset+6,offset+6+length)],{type:'image/webp'}),rank}
        added=true
      }
      offset+=6+length
    }
    if(added&&selected>=0&&(drawn!==selected||drawnRank<3))schedule()
    return offset
  }
  async function loadPack(){
    if(transfer||still||tier>2||document.hidden||playing&&!sequence)return
    if((-root.getBoundingClientRect().top>range+innerHeight)||(!startedMoving&&tier>0))return
    if(tier>0&&net?.saveData)return
    const id=tier,job=transfer=new AbortController(),begin=performance.now()
    let total=0
    try{
      const res=await fetch('media/auto/drag-'+orientation+'-'+id+'.bin',
        {signal:job.signal,priority:id===0?'high':'low'})
      if(!res.ok)throw Error(res.status)
      if(res.body?.getReader){
        const reader=res.body.getReader()
        let buffer=new Uint8Array(0)
        for(;;){
          const {done,value}=await reader.read()
          if(job!==transfer)return
          if(done)break
          total+=value.length
          const next=new Uint8Array(buffer.length+value.length)
          next.set(buffer);next.set(value,buffer.length)
          buffer=next.slice(readBatch(next,0,id?2:1))
        }
        if(buffer.length)throw Error('Truncated frame stream')
      }else{
        const bytes=new Uint8Array(await res.arrayBuffer())
        if(job!==transfer)return
        total=bytes.length
        readBatch(bytes,0,id?2:1)
      }
      if(job!==transfer)return
      if(!id)rate=total*1000/Math.max(1,performance.now()-begin)
      tier++
      transfer=null
      schedule()
      if(!id&&!startedMoving)warmFilm()
      if(startedMoving)loadPack()
    }catch{
      if(job!==transfer)return
      transfer=null
      retry=setTimeout(loadPack,2500)
    }
  }
  function refine(id){
    if(playing||still||document.hidden||selected!==id)return
    const chapter=active,n=id-movieOffsets[active]
    const image=new Image(),job=detailJob=new AbortController()
    image.alt=''
    image.id='film-detail'
    image.dataset.chapter=pad(chapter+1)
    image.dataset.frame=n
    image.decoding='async'
    frameImage(image,path(full,chapter,n),job.signal).then(()=>{
      if(detailJob!==job||selected!==id||still||playing)return
      releaseDetail()
      detail=image
      canvas.after(detail)
      canvas.dataset.chapter=pad(chapter+1)
      canvas.dataset.frame=n
      canvas.dataset.display=full
      canvas.hidden=always
      drawn=id
      drawnRank=3
      video.hidden=true
    }).catch(()=>{}).finally(()=>{if(detailJob===job)detailJob=null})
  }
  function request(id){
    stopDetail()
    selected=id
    if(!playing){
      if(id>0){startedMoving=true;if(!transfer)loadPack()}
      if(!net?.saveData||always){
        const holdingVideo=!video.hidden&&id===locate(pausedTime).id
        settle=setTimeout(()=>refine(id),holdingVideo?50:always?110:id?320:1500)
      }
    }
  }
  function nearest(){
    if(selected<0||active<0)return -1
    const a=movieOffsets[active],b=movieOffsets[active+1]
    for(let d=0;d<b-a;d++){
      if(selected-d>=a&&packs[selected-d])return selected-d
      if(selected+d<b&&packs[selected+d])return selected+d
    }
    return -1
  }
  function draw(id,image,rank){
    if(id<0||image.width===0||!context)return
    if(canvas.width!==image.width)canvas.width=image.width
    if(canvas.height!==image.height)canvas.height=image.height
    context.drawImage(image,0,0)
    releaseDetail()
    canvas.hidden=false
    video.hidden=true
    canvas.dataset.chapter=pad(active+1)
    canvas.dataset.frame=id-movieOffsets[active]
    canvas.dataset.display=rank===1?'preview':'motion'
    drawn=id
    drawnRank=rank
  }
  async function bitmap(blob){
    if(window.createImageBitmap){
      try{return await createImageBitmap(blob)}catch{}
    }
    const img=new Image(),src=URL.createObjectURL(blob)
    img.src=src
    try{await img.decode();return img}
    finally{URL.revokeObjectURL(src)}
  }
  function paint(){
    if(selected<0||drawn===selected&&drawnRank===3)return
    if(selected===0){
      releaseDetail()
      canvas.hidden=video.hidden=true
      canvas.dataset.chapter='01';canvas.dataset.frame='0';canvas.dataset.display='poster'
      drawn=drawnRank=0
      return
    }
    const id=nearest()
    if(id<0)return
    const {blob,rank}=packs[id]
    if(drawn===id&&drawnRank>=rank&&video.hidden)return
    const key=id+'-'+rank
    if(cache.has(key))return draw(id,cache.get(key),rank)
    if(painting)return
    const generation=revision
    painting=key
    bitmap(blob).then(image=>{
      if(revision!==generation||playing&&!sequence||still)return free(image)
      cache.set(key,image)
      if(cache.size>14){
        const first=cache.keys().next().value
        free(cache.get(first));cache.delete(first)
      }
      if(drawn===selected&&drawnRank===3)return
      if(id>=movieOffsets[active]&&id<movieOffsets[active+1]&&selected>0&&
         (Math.abs(id-selected)<=Math.abs(drawn-selected)||drawn<movieOffsets[active]||drawn>=movieOffsets[active+1])){
        draw(id,image,rank)
      }
    }).catch(()=>{if(packs[id]?.blob===blob)packs[id]=null}).finally(()=>{
      if(revision!==generation)return
      painting=null
      if(nearest()!==id||packs[id]?.rank!==rank)schedule()
    })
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
    if(playing)return
    pos=Math.max(0,Math.min(100,-top/range*100))
    const i=pos>=100?10:film.findIndex(c=>pos<c.end)
    const {start,end,count}=film[i],t=(pos-start)/(end-start)
    mark(i);explain(i,t)
    if(pausedAt!==scrollY)pausedAt=-1
    const label=pos>=99.99?'Повторить':pos>0||pausedAt===0?'Продолжить':'Смотреть фильм'
    if(playLabel.textContent!==label)playLabel.textContent=label
    if(-top>range+innerHeight){
      if(selected>=0){stopPacks();flush()}
      return
    }
    if(tier===0&&!transfer&&!net?.saveData)loadPack()
    const id=movieOffsets[i]+Math.round(t*(count-1))
    if(selected!==id)request(id)
    if(video.hidden||id!==locate(pausedTime).id)paint()
  }
  function schedule(){if(!raf)raf=requestAnimationFrame(render)}
  function timeAt(u){
    if(u<=0||u>=99.99)return 0
    const i=film.findIndex(c=>u<c.end),c=film[i]
    return (lead+movieOffsets[i]+(c.count-1)*(u-c.start)/(c.end-c.start))/fps
  }
  function locate(seconds){
    const frame=Math.max(0,Math.min(movieOffsets.at(-1)-1,seconds*fps-lead))
    const i=movieOffsets.findIndex(n=>n>frame)-1,c=film[i]
    const t=Math.min(1,(frame-movieOffsets[i])/(c.count-1))
    return {i,t,id:Math.round(frame),u:c.start+t*(c.end-c.start)}
  }
  function follow(seconds){
    const y=origin+range*locate(seconds).u/100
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
    if(!sequence&&!video.hidden&&!video.seeking&&video.readyState>=2)lastTime=video.currentTime
    pausedTime=lastTime
    // Only synchronise the page on a handoff. The player is native video throughout.
    follow(finished?duration:lastTime)
    pausedAt=finished?-1:scrollY
    play.setAttribute('aria-pressed','false')
    lastMode=''
    selected=-1
    schedule()
    if(!finished&&startedMoving)loadPack()
  }
  function useFrames(){
    if(!playing||sequence)return
    sequence=true
    profile='frames'
    video.pause()
    disposeMovie?.();disposeMovie=null
    if(video.hasAttribute('src')){video.removeAttribute('src');video.load()}
    clockStart=performance.now()-lastTime*1000
    startedMoving=true
    loadPack()
  }
  function mediaURL(which){return 'media/auto/'+which+'-'+orientation+'.mp4'}
  function preferred(){
    if(slow()||net?.saveData)return 'lite'
    return (rate?rate>=560000:net?.downlink>=5)?'hd':'lite'
  }
  function warmFilm(){
    if(playing||still||always||limited()||startedMoving||document.hidden||video.hasAttribute('src'))return
    if(!video.canPlayType('video/mp4'))return
    video.muted=true
    video.preload='auto'
    video.src=mediaURL(preferred())
  }
  function autoMovie(which,at,session){
    if(run!==session||!playing)return
    disposeMovie?.();disposeMovie=null
    profile=which
    lastTick=performance.now()
    const controller=new AbortController()
    disposeMovie=()=>controller.abort()
    const url=mediaURL(profile)
    video.muted=true
    video.playsInline=true
    video.preload='auto'
    const fail=()=>{
      if(controller.signal.aborted||run!==session||!playing)return
      if(which==='hd')autoMovie('lite',lastTime,session)
      else useFrames()
    }
    video.addEventListener('error',fail,{signal:controller.signal,once:true})
    try{
      if(video.getAttribute('src')!==url||video.error)video.src=url
      if(Math.abs(video.currentTime-at)>.025||video.ended)video.currentTime=at
      video.play().catch(fail)
    }catch{fail()}
  }
  function tick(now){
    if(!playing)return
    if(sequence){
      lastTime=(now-clockStart)/1000
      if(lastTime>=duration)return pauseFilm(true)
    }else if(video.ended)return pauseFilm(true)
    else if(video.readyState>=2&&!video.paused&&!video.seeking&&video.currentTime!==lastTime){
      if(video.hidden)video.hidden=false
      lastTime=video.currentTime
      lastTick=now
    }else if(now-lastTick>(profile==='4k'?120000:profile==='hd'?4500:30000)){
      if(profile==='hd')autoMovie('lite',lastTime,run)
      else useFrames()
    }
    const waiting=!sequence&&now-lastTick>400
    if(play.classList.contains('buffering')!==waiting){
      play.classList.toggle('buffering',waiting)
      playLabel.textContent=waiting?(profile==='4k'?'Загрузка 4K…':'Загрузка…'):'Пауза'
      play.title=waiting?'Поставить на паузу':''
    }
    const {i,t,id}=locate(lastTime)
    mark(i);explain(i,t)
    if(sequence){
      if(id!==selected)request(id)
      paint()
    }
    playFrame=requestAnimationFrame(tick)
  }
  function startFilm(){
    if(playing)return
    if(still)mode(false)
    origin=root.getBoundingClientRect().top+scrollY
    const u=Math.min(100,Math.max(0,(scrollY-origin)*100/range))
    const at=pausedAt===scrollY&&u<99.99?pausedTime:timeAt(u)
    const session=++run
    playing=true
    lastMode=''
    lastTime=at
    lastTick=performance.now()
    play.setAttribute('aria-pressed','true')
    playLabel.textContent='Пауза'
    stopDetail()
    stopPacks()
    if(!at)follow(0)
    sequence=false
    disposeMovie?.();disposeMovie=null
    playFrame=requestAnimationFrame(tick)
    if(!video.canPlayType('video/mp4'))return useFrames()
    if(!always){
      const which=video.getAttribute('src')===mediaURL('lite')&&video.readyState>=2?'lite':preferred()
      return autoMovie(which,at,session)
    }
    profile='4k'
    disposeMovie=window.startMovie(video,'media/play-'+orientation+'/',at,()=>{
      if(run===session)autoMovie(preferred(),lastTime,session)
    })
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
      const compact=slow()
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
      stopPacks();flush();canvas.hidden=true;explain(0,0)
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
  quality.onclick=()=>{always=!always;selected=-1;resize()}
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
  net?.addEventListener('change',()=>{if(net.saveData&&!still&&!playing)mode(true)})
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
    if(document.hidden){interrupt();stopDetail();stopPacks()}
    else if(!still){if(selected>=0&&!detail)request(selected);loadPack();schedule()}
  })
  addEventListener('pagehide',()=>{interrupt();stopPacks();flush()})
  addEventListener('pageshow',resize)
  mode(limited()||!context,!context)
})()
