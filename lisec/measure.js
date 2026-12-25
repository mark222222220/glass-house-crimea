/* Local four-point photo measurement. All points live in normalized image space. */
(() => {
  'use strict'
  const corners = ['левый верхний', 'правый верхний', 'правый нижний', 'левый нижний']
  const dist = (a,b) => Math.hypot(a.x-b.x,a.y-b.y)
  const clamp = (x,lo,hi) => Math.max(lo,Math.min(x,hi))

  function validQuad(points) {
    if (points.length !== 4) return false
    const [a,b,c,d]=points
    if (a.x+d.x >= b.x+c.x || a.y+b.y >= c.y+d.y) return false
    return points.every((p,i)=>{
      const q=points[(i+1)%4],r=points[(i+2)%4]
      return (q.x-p.x)*(r.y-p.y)-(q.y-p.y)*(r.x-p.x)>1e-5
    })
  }
  // Solve the projective transform on the reference rectangle, then
  // invert it at each corner of the glass, in the same physical plane.
  function rectify([p,q,r,s],width,height) {
    const x1=q.x-r.x, x2=s.x-r.x, y1=q.y-r.y, y2=s.y-r.y
    const dx=p.x-q.x+r.x-s.x,dy=p.y-q.y+r.y-s.y
    const den=x1*y2-x2*y1
    const g=(dx*y2-x2*dy)/den, h=(x1*dy-dx*y1)/den
    return ({x,y})=>{
      const a=q.x*(1+g)-p.x-x*g, b=s.x*(1+h)-p.x-x*h
      const d=q.y*(1+g)-p.y-y*g, e=s.y*(1+h)-p.y-y*h
      const det=a*e-b*d
      if (!(det>1e-9)) return {x:NaN,y:NaN}
      return {x:width*((x-p.x)*e-(y-p.y)*b)/det,y:height*((y-p.y)*a-(x-p.x)*d)/det}
    }
  }
  function estimate(ref,glass,width,height) {
    const plane=glass.map(rectify(ref,width,height))
    if(!validQuad(plane))return null
    const edges=plane.map((p,i)=>dist(p,plane[(i+1)%4]))
    const w=(edges[0]+edges[2])/2,h=(edges[1]+edges[3])/2
    const mismatch=Math.max(Math.abs(edges[0]-edges[2])/w,Math.abs(edges[1]-edges[3])/h)
    const skew=Math.max(...plane.map((p,i)=>{
      const a=plane[(i+1)%4], b=plane[(i+3)%4]
      return Math.abs((a.x-p.x)*(b.x-p.x)+(a.y-p.y)*(b.y-p.y))/(dist(p,a)*dist(p,b))
    }))
    if(!(w>=1&&h>=1&&w<=99999&&h<=99999&&mismatch<0.28&&skew<0.35))return null
    return {width:Math.round(w),height:Math.round(h),check:mismatch>.09||skew>.13}
  }
  function icon(path){
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+path+'"/></svg>'
  }
  function openMeasure(apply){
    if(document.getElementById('gh-measure'))return
    const d=document.createElement('dialog')
    d.id='gh-measure'
    d.setAttribute('aria-labelledby','ghm-title')
    d.innerHTML=`
      <div class="ghm-head"><h2 id="ghm-title">Замер по фото</h2>
      <button class="ghm-icon ghm-exit" aria-label="Закрыть замер">${icon('M6 6l12 12M6 18 18 6')}</button></div>
      <div class="ghm-intro">
        <p>Приложите лист А4 или прямоугольный предмет известного размера к стеклу. Сфотографируйте стекло целиком, по возможности прямо перед собой.</p>
        <div class="ghm-pick">
          <svg viewBox="0 0 252 126" aria-hidden="true">
            <g stroke="#235dee" stroke-width="1.3">
              <path d="M66 19h120v92H66z" fill="#d8ff46"/>
              <path d="M71 24h110v82H71zM73 87l35-61m-37 47 28-49m24 82 48-82m-36 82 46-78" stroke="#ffffff" stroke-width="2.5"/>
              <path d="M64 12V6h124v6M59 19h-6v92h6" stroke-dasharray="3 3"/>
              <path d="M110 42h32v45h-32z" fill="white"/>
            </g>
            <text x="126" y="69" fill="#101820" font-size="12" text-anchor="middle" stroke="none">А4</text>
            <g stroke="#101820" stroke-width="1.8"><path d="M105 48V37h11m20 0h11v11m0 33v11h-11m-20 0h-11V81"/></g>
          </svg>
          <div class="ghm-row">
            <button class="ghm-action ghm-browse">${icon('M12 16V3m-5 5 5-5 5 5M4 14v6h16v-6')}Выбрать фото</button>
            <button class="ghm-action ghm-secondary ghm-shoot">${icon('M3 7h5l2-3h4l2 3h5v13H3z M16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0')}Камера</button>
          </div>
          <small class="ghm-drop">Или перетащите снимок сюда</small>
          <input hidden type="file" accept="image/*" class="ghm-file">
          <input hidden type="file" accept="image/*" capture="environment" class="ghm-camera">
        </div>
        <p class="ghm-load" role="status"></p>
        <button class="ghm-return ghm-action" hidden>Вернуться к снимку</button>
        <small>Фото остаётся на устройстве. Полученные размеры подходят для предварительного расчёта.</small>
      </div>
      <div class="ghm-editor" hidden>
        <div class="ghm-reference">
          <label>Предмет на фото<select aria-label="Предмет на фото">
            <option value="vertical">Лист А4 вертикально · 210 × 297 мм</option>
            <option value="horizontal">Лист А4 горизонтально · 297 × 210 мм</option>
            <option value="custom">Свой прямоугольник</option>
          </select></label>
          <div class="ghm-custom" hidden>
            <label>Ширина, мм<input type="number" step="any" min="1" max="99999" inputmode="decimal" placeholder="Например, 300" required></label>
            <label>Высота, мм<input type="number" step="any" min="1" max="99999" inputmode="decimal" placeholder="200" required></label>
          </div>
        </div>
        <p class="ghm-guide" aria-live="polite"></p>
        <canvas aria-label="Фотография для замера. Укажите углы по часовой стрелке. Клавиши со стрелками перемещают курсор, Enter ставит точку." tabindex="0"></canvas>
        <div class="ghm-tools">
          <button class="ghm-undo">${icon('M9 5 3 11l6 6M3 11h11a6 6 0 0 1 6 6v2')}Убрать точку</button>
          <button class="ghm-icon ghm-minus" aria-label="Уменьшить">${icon('M5 12h14')}</button>
          <button class="ghm-scale" aria-label="Вернуть исходный масштаб">1×</button>
          <button class="ghm-icon ghm-plus" aria-label="Увеличить">${icon('M5 12h14M12 5v14')}</button>
        </div>
        <div class="ghm-info" role="status"><strong></strong><small></small></div>
        <div class="ghm-row">
          <button class="ghm-action ghm-secondary ghm-prev">Назад</button>
          <button class="ghm-action ghm-next">К стеклу</button>
        </div>
      </div>`
    document.body.appendChild(d)
    const $=q=>d.querySelector(q), canvas=$('canvas'), ctx=canvas.getContext('2d')
    const ref=$('select'),[refWidth,refHeight]=d.querySelectorAll('.ghm-custom input')
    const info=$('.ghm-info'),next=$('.ghm-next'),undo=$('.ghm-undo')
    let picture=null,step=0,sets=[[],[]],result=null,loadId=0
    let W=0,H=0,dpr=1,zoom=1,ox=0,oy=0,iw=0,ih=0
    let drag=null,cursor=null,pinch=null
    const pointers=new Map()
    const active=()=>sets[step]
    const screen=p=>({x:ox+p.x*iw,y:oy+p.y*ih})
    const point=p=>({x:clamp((p.x-ox)/iw,0,1),y:clamp((p.y-oy)/ih,0,1)})
    const local=e=>{const r=canvas.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top}}
    const fit=(size,offset)=>size>=offset-24
    const bound=(origin,size,total)=>fit(size,total)?clamp(origin,total-12-size,12):(total-size)/2
    function position(scale=1,midpoint={x:.5,y:.5},focus={x:W/2,y:H/2}){
      if(!picture||!W||!H)return
      zoom=clamp(scale,1,10)
      const ratio=Math.min((W-24)/picture.naturalWidth,(H-24)/picture.naturalHeight)*zoom
      iw=picture.naturalWidth*ratio;ih=picture.naturalHeight*ratio
      ox=bound(focus.x-midpoint.x*iw,iw,W)
      oy=bound(focus.y-midpoint.y*ih,ih,H)
      $('.ghm-minus').disabled=zoom<=1
      $('.ghm-plus').disabled=zoom>=10
      $('.ghm-scale').textContent=Number(zoom.toFixed(1))+'×'
      canvas.classList.toggle('ghm-pan',zoom>1)
      draw()
    }
    function resize(){
      if(!picture||!canvas.clientWidth)return
      const focus=iw?point({x:W/2,y:H/2}):{x:.5,y:.5}
      W=canvas.clientWidth;H=canvas.clientHeight
      dpr=Math.min(2.5,devicePixelRatio||1)
      canvas.width=Math.round(W*dpr);canvas.height=Math.round(H*dpr)
      ctx.setTransform(dpr,0,0,dpr,0,0)
      position(zoom,focus)
    }
    const observer=new ResizeObserver(resize)
    observer.observe(canvas)
    function outline(points,live){
      if(!points.length)return
      const color=live?'#101820':'#235dee'
      ctx.save()
      ctx.beginPath()
      points.map(screen).forEach(({x,y},i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y))
      if(points.length===4)ctx.closePath()
      ctx.fillStyle=live?'#235dee27':'#d8ff4636'
      if(points.length===4)ctx.fill()
      if(!live)ctx.setLineDash([6,5])
      ctx.strokeStyle='#ffffff';ctx.lineWidth=4;ctx.stroke()
      ctx.strokeStyle=color;ctx.lineWidth=2;ctx.stroke()
      if(live)points.map(screen).forEach(({x,y},i)=>{
        ctx.beginPath();ctx.arc(x,y,10,0,2*Math.PI)
        ctx.fillStyle=color;ctx.fill();ctx.strokeStyle='#ffffff';ctx.lineWidth=2;ctx.stroke()
        ctx.font='600 12px Onest, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle'
        ctx.fillStyle='#ffffff';ctx.fillText(String(i+1),x,y+.6)
      })
      ctx.restore()
    }
    function draw(){
      if(!picture||!W)return
      ctx.clearRect(0,0,W,H)
      ctx.drawImage(picture,ox,oy,iw,ih)
      if(step===1)outline(sets[0],false)
      outline(active(),true)
      const magnify=drag&&!drag.pan?drag.location:cursor
      if(!magnify)return
      const spot=screen(magnify)
      const cx=spot.x<W/2?W-58:58,cy=58
      ctx.save()
      ctx.beginPath();ctx.arc(cx,cy,45,0,2*Math.PI)
      ctx.fillStyle='#101820';ctx.fill();ctx.strokeStyle='#ffffff';ctx.lineWidth=4;ctx.stroke()
      ctx.clip()
      ctx.drawImage(picture,cx-magnify.x*iw*3,cy-magnify.y*ih*3,iw*3,ih*3)
      crosshair(cx,cy)
      ctx.restore()
      crosshair(spot.x,spot.y)
    }
    function crosshair(x,y){
      ctx.beginPath()
      for(const dir of [-1,1]){
        ctx.moveTo(x+2*dir,y);ctx.lineTo(x+16*dir,y)
        ctx.moveTo(x,y+2*dir);ctx.lineTo(x,y+16*dir)
      }
      ctx.strokeStyle='#ffffff';ctx.lineWidth=3;ctx.stroke()
      ctx.strokeStyle='#101820';ctx.lineWidth=1.5;ctx.stroke()
    }
    function dimensions(){
      if(ref.value==='vertical')return [210,297]
      if(ref.value==='horizontal')return [297,210]
      return [refWidth.valueAsNumber,refHeight.valueAsNumber]
    }
    function update(){
      result=null
      const pts=active(),label=step?'стекла':(ref.value==='custom'?'предмета':'листа')
      $('.ghm-guide').textContent=pts.length===4?'Проверьте углы '+label+'. Точки можно двигать.':'Укажите '+corners[pts.length]+' угол '+label+' ('+(pts.length+1)+' из 4).'
      undo.disabled=!pts.length
      next.disabled=true
      info.querySelector('strong').textContent=''
      let error=false,msg=''
      if(!dimensions().every(n=>n>=1&&n<=99999)){
        msg='Введите ширину и высоту предмета в миллиметрах.';error=true
      }else if(pts.length<4){
        msg=step?'Отмечайте только стекло, без рамы.':'Начните слева сверху и двигайтесь по часовой стрелке. Для точности увеличьте фото.'
      }else if(!validQuad(pts)){
        msg='Уточните углы. Отметьте их от левого верхнего по часовой стрелке.';error=true
      }else if(step===0){
        const scale=Math.min(...pts.map((p,i)=>dist(p,pts[(i+1)%4])))
        if(scale<.025){
          msg='Предмет слишком мал. Возьмите предмет побольше или снимите ближе.';error=true
        }else{
          msg='Сверьте размер и расположение предмета на снимке.'
          next.disabled=false
        }
      }else{
        result=estimate(...sets,...dimensions())
        if(!result){
          msg='Стороны не сходятся. Проверьте углы стекла и предмета либо сделайте снимок ровнее.';error=true
        }else{
          info.querySelector('strong').textContent='≈ '+result.width+' × '+result.height+' мм'
          msg=result.check?'Стороны различаются. Уточните точки. Перед заказом нужен точный замер.':'Ширина × высота. Для оценки стоимости. Перед заказом нужен точный замер.'
          next.disabled=false
        }
      }
      info.querySelector('small').textContent=msg
      info.classList.toggle('ghm-invalid',error)
      draw()
    }
    function stage(index){
      drag=cursor=pinch=null;pointers.clear()
      step=index
      $('#ghm-title').textContent=index===0?'Размер предмета':index===1?'Размер стекла':'Замер по фото'
      $('.ghm-intro').hidden=index!==-1
      $('.ghm-editor').hidden=index===-1
      $('.ghm-reference').hidden=index!==0
      $('.ghm-return').hidden=!picture
      if(index!==-1){
        next.textContent=index?'Вставить размеры':'К стеклу'
        zoom=1;resize();position();update()
      }
      d.scrollTop=0
    }
    async function read(file){
      if(!file)return
      const token=++loadId
      const message=$('.ghm-load')
      if(/svg/i.test(file.type)||/\.svgz?$/i.test(file.name)){message.textContent='Выберите фотографию, например JPEG или PNG.';return}
      const url=URL.createObjectURL(file)
      message.textContent='Открываем снимок…'
      const image=new Image()
      try{
        image.src=url
        await image.decode()
        if(token!==loadId||!d.open)return
        if(!image.naturalWidth||!image.naturalHeight)throw Error()
        picture=image;sets=[[],[]]
        message.textContent=''
        stage(0)
      }catch{
        if(token===loadId)message.textContent='Не удалось открыть снимок. Попробуйте JPEG, PNG или WebP.'
      }finally{URL.revokeObjectURL(url)}
    }
    $('.ghm-exit').onclick=()=>d.close()
    d.addEventListener('close',()=>{loadId++;observer.disconnect();picture=null;d.remove()},{once:true})
    d.addEventListener('click',e=>{
      if(e.target!==d)return
      const b=d.getBoundingClientRect()
      if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)d.close()
    })
    for(const [btn,input] of [['.ghm-browse','.ghm-file'],['.ghm-shoot','.ghm-camera']]){
      $(btn).onclick=()=>$(input).click()
      $(input).onchange=e=>{read(e.target.files[0]);e.target.value=''}
    }
    const drop=$('.ghm-pick')
    drop.ondragover=e=>{e.preventDefault();drop.classList.add('ghm-over')}
    drop.ondragleave=()=>drop.classList.remove('ghm-over')
    drop.ondrop=e=>{e.preventDefault();drop.classList.remove('ghm-over');read(e.dataTransfer.files[0])}
    $('.ghm-return').onclick=()=>{loadId++;$('.ghm-load').textContent='';stage(0)}
    ref.onchange=()=>{$('.ghm-custom').hidden=ref.value!=='custom';update()}
    refWidth.oninput=refHeight.oninput=update
    $('.ghm-prev').onclick=()=>stage(step-1)
    next.onclick=()=>{
      update()
      if(next.disabled||drag||pinch)return
      if(step===0)stage(1)
      else if(result){d.close();apply(result.width,result.height)}
    }
    undo.onclick=()=>{active().pop();update()}
    $('.ghm-plus').onclick=()=>position(zoom*1.6,point({x:W/2,y:H/2}))
    $('.ghm-minus').onclick=()=>position(zoom/1.6,point({x:W/2,y:H/2}))
    $('.ghm-scale').onclick=()=>position()
    const middle=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2})
    canvas.addEventListener('pointerdown',e=>{
      if(e.button!==0||pointers.size>=2)return
      const pos=local(e)
      pointers.set(e.pointerId,pos)
      canvas.setPointerCapture(e.pointerId)
      cursor=null
      if(pointers.size===2){
        drag=null
        const [a,b]=pointers.values()
        pinch={zoom,origin:point(middle(a,b)),span:Math.max(1,dist(a,b))}
        update();return
      }
      let idx=-1,near=e.pointerType==='touch'?23:15
      active().forEach((q,i)=>{const r=dist(pos,screen(q));if(r<near){idx=i;near=r}})
      const outside=dist(pos,screen(point(pos)))>9
      const isPoint=idx!==-1
      drag={id:e.pointerId,pos,ox,oy,idx,location:isPoint?active()[idx]:point(pos),pan:!isPoint&&(outside||active().length===4)}
      draw()
    })
    canvas.addEventListener('pointermove',e=>{
      if(!pointers.has(e.pointerId))return
      const pos=local(e)
      pointers.set(e.pointerId,pos)
      if(pinch&&pointers.size===2){
        const [a,b]=pointers.values()
        position(pinch.zoom*dist(a,b)/pinch.span,pinch.origin,middle(a,b))
        return
      }
      if(!drag||drag.id!==e.pointerId)return
      if(drag.idx<0&&zoom>1&&dist(pos,drag.pos)>6)drag.pan=true
      if(drag.pan){
        ox=bound(drag.ox+pos.x-drag.pos.x,iw,W);oy=bound(drag.oy+pos.y-drag.pos.y,ih,H)
      }else{
        drag.location=point(pos)
        if(drag.idx>=0)active()[drag.idx]=drag.location
      }
      draw()
    })
    function release(e){
      if(!pointers.delete(e.pointerId))return
      if(drag&&drag.id===e.pointerId){
        if(!drag.pan&&drag.idx===-1&&e.type==='pointerup'&&active().length<4)active().push(drag.location)
        drag=null;update()
      }
      pinch=null
    }
    for(const name of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(name,release)
    canvas.onkeydown=e=>{
      if(!['ArrowDown','ArrowUp','ArrowLeft','ArrowRight','Enter','Backspace','Delete'].includes(e.key))return
      e.preventDefault()
      if(!cursor)cursor=point({x:W/2,y:H/2})
      if(e.key==='Enter'){if(active().length<4)active().push(cursor);update();return}
      if(e.key==='Backspace'||e.key==='Delete'){undo.click();return}
      const pos=screen(cursor),amount=e.shiftKey?10:1
      pos.x+=amount*((e.key==='ArrowRight')-(e.key==='ArrowLeft'))
      pos.y+=amount*((e.key==='ArrowDown')-(e.key==='ArrowUp'))
      cursor=point(pos);draw()
    }
    canvas.onblur=()=>{cursor=null;draw()}
    stage(-1)
    d.showModal()
  }
  window.openMeasure=openMeasure
})()
