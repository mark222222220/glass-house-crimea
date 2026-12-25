/* A single scene shared by the six document positions. The indexed meshes, normals
   and vertical fields of view are exported by source/model.py and source/optics.py from Blender. */
function makeGlass(phone){
 const T=THREE,U=UNIT, canvas=document.getElementById('model'),photo=document.getElementById('coast')
 const gl=canvas.getContext('webgl2',{alpha:true,antialias:!phone,premultipliedAlpha:true,powerPreference:'low-power'})
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(),rig=new T.Group()
 const renderer=gl?new T.WebGLRenderer({canvas,context:gl,alpha:true,antialias:!phone}):null
 const surface=canvas.parentElement
 const svgNS='http://www.w3.org/2000/svg'
 const output=renderer?canvas:document.createElementNS(svgNS,'svg')
 if(!renderer){canvas.hidden=true;canvas.after(output)}
 let width=1,height=1,dpr=1,mobile=false,side=1,compact=false
 let tex=new T.Texture(),imageURL='',dirty=true
 let waitingFor='',retry=0,retries=0
 const texCanvas=document.createElement('canvas')
 const values=[]
 const point=new T.Vector3()
 function updateImage(){
   if(!renderer||!photo.complete||!photo.naturalWidth||photo.src===imageURL)return
   if(photo.src!==waitingFor){
     waitingFor=photo.src;retries=0;clearTimeout(retry);retry=0
   }
   if(retry)return
   // The displayed image has CSS dimensions. Upload a separate, stable
   // source so the allocated texture and pixel dimensions always agree.
   const ratio=compact?Math.min(1,896/Math.max(photo.naturalWidth,photo.naturalHeight)):1
   texCanvas.width=Math.round(photo.naturalWidth*ratio)
   texCanvas.height=Math.round(photo.naturalHeight*ratio)
   const ctx=texCanvas.getContext('2d',{alpha:true,willReadFrequently:true})
   ctx.drawImage(photo,0,0,texCanvas.width,texCanvas.height)
   // WebKit can resolve decode() before the first drawImage has pixels.
   // Retain the last good texture until this opaque photograph is available.
   if(!ctx.getImageData(1,1,1,1).data[3]){
     if(retries++<9)retry=setTimeout(()=>{
       retry=0;updateImage()
       if(imageURL===photo.src)window.dispatchEvent(new Event('glassready'))
     },Math.min(300,24*retries))
     return
   }
   imageURL=photo.src
   tex.dispose()
   tex=new T.Texture(texCanvas);tex.minFilter=T.LinearFilter;tex.generateMipmaps=false
   glob.environment.value=tex;glob.ready.value=1;tex.needsUpdate=true
   dirty=true
 }
 scene.add(rig)
 const geometry=data=>{
   const geo=new T.BufferGeometry()
   geo.setAttribute('position',new T.BufferAttribute(new Float32Array(data.v),3))
   geo.setAttribute('normal',new T.BufferAttribute(new Float32Array(data.n),3))
   geo.setIndex(data.i)
   return geo
 }
 // A chamber is drawn in a single pass. The aluminium remains independent
 // from the two adhesive shoulders and secondary seal in the Blender source.
 function chamber(){
   const geo=new T.BufferGeometry(),v=[],n=[],indices=[],parts=[]
   for(const [d,part,offset] of [[U.spacer,1,0],[U.seal,2,0],[U.bead,3,-U.igu.bondOffset],[U.bead,3,U.igu.bondOffset]]){
     const count=v.length/3
     for(let i=0;i<d.v.length;i+=3){
       v.push(d.v[i],d.v[i+1],d.v[i+2]+offset)
       parts.push(part)
     }
     n.push(...d.n)
     for(const i of d.i)indices.push(i+count)
   }
   for(const [name,arr,size] of [['position',v,3],['normal',n,3],['component',parts,1]])
     geo.setAttribute(name,new T.BufferAttribute(new Float32Array(arr),size))
   geo.setIndex(indices)
   return geo
 }
 const plate=geometry(U.plate),rail=chamber()
 const vertex=`
 varying vec3 vLocal,vN,vFacing;
 varying vec4 vRay;
 #ifdef FRAME
 attribute float component;
 varying float vPart;
 #else
 varying vec2 vOffset;
 #endif
 void main(){
   vec4 p=modelViewMatrix*vec4(position,1.);
   vec3 N=normalize(normalMatrix*normal);
   vec3 V=normalize(-p.xyz);
   float cosine=clamp(dot(N,V),.0,1.);
   vN=N;
   vFacing=vec3(dot(V,normalMatrix[0]),dot(V,normalMatrix[1]),dot(V,normalMatrix[2]));
   vLocal=position;
   vRay=vec4(reflect(-V,N),cosine);
   #ifdef FRAME
     vPart=component;
   #else
     // A glass sheet returns the emerging ray parallel to the incident
     // ray. Only the small lateral displacement is visible at distance.
     vec3 internal=refract(-V,N,1./1.52);
     vOffset=(internal.xy/max(.4,abs(dot(internal,N)))+V.xy/max(.15,cosine))*.005;
   #endif
   gl_Position=projectionMatrix*p;
 }`
 const clipFunction=`
 varying vec3 vLocal,vN,vFacing;
 uniform vec2 cropRadius,cropCenter;
 uniform float rounding;
 // Approximate silhouette coverage from the three local edge distances,
 // in pixel units. This avoids multisampling the entire mobile canvas.
 float silhouette(vec3 halfSize){
   vec3 side=vLocal*sign(vFacing);
   vec3 extent=max(fwidth(vLocal),vec3(.000001));
   vec3 distance=(halfSize+side)/extent;
   float aa=min(min(distance.x,distance.y),distance.z);
   return smoothstep(-.075,.93,aa);
 }
 float coverage(){
   if(rounding<.01)return 1.;
   vec2 q=abs(gl_FragCoord.xy-cropCenter)-cropRadius+rounding;
   float t=min(max(q.x,q.y),0.)+length(max(q,0.))-rounding;
   return 1.-smoothstep(-.8,.8,t);
 }`
 const frameFragment=`${clipFunction}
 uniform float alpha,illum,accent;
 varying vec4 vRay;
 varying float vPart;
 float stripe(float d,float w,float aa){return 1.-smoothstep(w-aa,w+aa,abs(d));}
 void main(){
    vec3 n=normalize(vN);
    float z=abs(vLocal.z)*1.325;
    float dz=clamp(fwidth(vLocal.z)*1.325,.0001,.02);
    float ax=abs(vLocal.x)-.86,ay=abs(vLocal.y)-1.09;
    float t=vLocal.x+vLocal.y;
    float rim=max(ax,ay);
    float seam=abs(ax-ay);
    float inc=clamp(vRay.w,.0,1.);
    float edge=(1.-inc)*(1.-inc);
    float light=dot(n,vec3(-.25,.84,.48))*.5+.5;
    float bands=.5+.5*cos(vRay.x*10.+vRay.y*8.);
    float valley=stripe(z-.024,.002,dz);
    // Two rows of punched slots, filtered to their average when subpixel.
    float spacing=40.;
    float phase=fract(t*spacing);
    float dt=clamp(fwidth(t)*spacing,.01,1.);
    float punch=mix(stripe(phase-.5,.185,dt*.47),.37,smoothstep(.35,.8,dt));
    float path=stripe(z-.010,.0029,dz*.49)*smoothstep(.008,.028,seam);
    float cut=punch*path;
    float glint=stripe(z-.036,.0016,dz*.57);
    float body=.39+.33*light+.19*bands+.15*edge;
    float occlusion=smoothstep(.031,.050,z);
    vec3 aluminium=vec3(.975,.983,.992)*body*(1.-.23*occlusion);
    aluminium+=.18*glint-.21*valley-.63*cut;
    aluminium+=.038*cos(z*420.)*(1.-smoothstep(.001,.01,dz));
    aluminium+=.13*stripe(z-.020,.0012,dz*.5);
    // Broad grained elastomer and satin butyl are darker than the rail.
    float line=.109*stripe(z-.049,.0017,dz*.52);
    vec3 rubber=vec3(.055,.058,.056)+light*.128+edge*.15+bands*.065+line;
    rubber*=1.-.32*stripe(z-.043,.002,dz*.52);
    rubber+=.03*stripe(z,.018,dz);
    rubber+=.067*stripe(z-.035,.0018,dz)-.02*stripe(z-.023,.006,dz);
    float bandAlong=smoothstep(.22,.62,vLocal.x+vLocal.y);
    rubber*=.905+.122*smoothstep(-1.,1.,vLocal.y)+.109*bandAlong;
    vec3 butyl=vec3(.038,.041,.039)+edge*.17+light*.088;
    butyl+=.095*stripe(-rim-.0464,.0017,max(.0002,fwidth(rim)));
    float selected=vPart<1.5?illum:accent;
    vec3 c=vPart<1.5?aluminium:(vPart>2.5?butyl:rubber);
    c=mix(c,vec3(.80,.98,.18)*(.73+.34*light)+c*.16,selected*.88);
    float a=1.-.8*illum*step(1.5,vPart);
    float outlineAA=silhouette(vec3(.85656,1.08656,.040));
    gl_FragColor=vec4(c,alpha*a*coverage()*mix(1.,outlineAA,step(1.5,vPart)));
 }`
 const glassFragment=`${clipFunction}
 uniform sampler2D environment;
 uniform vec2 crop,uvScale,uvOrigin;
 uniform float index,sea,dark,tint,illum,alpha,shine,assembled,ready;
 varying vec4 vRay;
 varying vec2 vOffset;
 float band(float q,float x,float r){return 1.-smoothstep(.0,r,abs(q-x));}
 void main(){
   vec2 local=vLocal.xy/vec2(1.72,2.18);
   vec2 rim=vec2(.86,1.09)-abs(vLocal.xy);
   float d=min(rim.x,rim.y);
   float aa=clamp(fwidth(d),.00005,.019);
   float wall=1.-smoothstep(.00885,.00999,abs(vLocal.z));
   float wallPixels=clamp(fwidth(vLocal.z)/.020,.0,1.);
   vec3 r=vRay.xyz;
   float f=1.-clamp(vRay.w,.0,1.);
   float fres=.0426+.9574*f*f*f*f*f;
   float sky=clamp(.53+r.y*.52,.0,1.);
   float horizon=smoothstep(-.47,.5,local.y+.09*local.x);
   float n=index-1.;
   // The studio surrounds the specimen on the light surfaces, then
   // dissolves to leave the scenery visible at either end of the tour.
   vec3 room=mix(vec3(.40,.50,.52),vec3(.94,.96,.96),horizon);
   room=mix(room,vec3(.079,.139,.161)+.23*horizon,dark);
   vec3 base=room;
   if(sea>.001&&ready>.5){
     vec2 uv=gl_FragCoord.xy*uvScale+uvOrigin+vOffset*(1.-n*.4);
     vec3 coast=texture2D(environment,clamp((uv-.5)*crop+.5,.001,.999)).rgb;
     base=mix(room,coast,sea);
   }
   // The coating is nearly clear at normal incidence. Longer paths
   // within a pane increase its edge colour and visible absorption.
   vec3 filterRGB=mix(vec3(.926,.968,.956),vec3(.64,.77,.79),tint);
   base*=mix(vec3(1.),filterRGB,.70+.28*index+.3*f);
   // Reflections of the opposite opening and its stone reveals.
   float u=local.x+.065*local.y+.48*r.z+.46*r.x+.32*shine+.038*n;
   float v=local.y-.33*local.x+.62*r.y+.64*shine-.016*n;
   vec2 reflected=vec2(.56-.31*r.x-.37*local.x,.5+.58*r.y+.50*local.y);
   vec3 view=texture2D(environment,clamp((reflected-.5)*crop+.5,.001,.999)).rgb;
   vec3 facing=mix(vec3(.44,.55,.56),vec3(.94,.955,.933),smoothstep(-.54,.52,v));
   vec3 reflection=mix(facing,view,ready*(.32+.20*sea));
   float opening=smoothstep(-.03,-.02,v)*(1.-smoothstep(.14,.75,v));
   float reveal=smoothstep(-.28,-.269,u)*(1.-smoothstep(-.269,.17,u));
   float trim=band(v,-.067,.006)+.41*band(v,-.085,.003);
   float side=band(u,-.319,.008)+band(u,-.38,.004);
   float shadow=band(u,-.52,.083)+.55*band(v,-.21,.16);
   float pillar=smoothstep(-.845,-.83,u)*(1.-smoothstep(-.73,-.718,u));
   float lintel=smoothstep(.242,.254,v)*(1.-smoothstep(.275,.289,v));
   float glow=band(v,.523,.21)+.53*band(u,-.54,.23);
   float shade=smoothstep(-.19,.25,local.y);
   float plaster=smoothstep(.438,.449,v)*smoothstep(-.92,-.88,u);
   vec3 color=mix(base,reflection,.084+.74*fres+.085*(1.-sea));
   color*=1.-.043*shadow-.038*pillar-.018*lintel-.045*shade;
   color+=vec3(.983,.952,.848)*.039*glow;
   color=mix(color,vec3(.825,.74,.643),.165*plaster);
   color+=vec3(1.,.992,.96)*(.085*opening+.026*trim+.017*side+.073*reveal)*(.7+.15*index);
   color+=vec3(.14,.18,.045)*illum;
   // Light strip doubles at the internal reflection from the back surface.
   float softbox=band(v,.071,.112)*smoothstep(-.38,.25,local.x);
   float rimLight=band(u,-.142,.022)*(.36+.55*horizon);
   color+=vec3(1.,.992,.98)*(.09*softbox+.055*rimLight);
   float opacity=.26+.052*index+fres*.64+.066*opening+.07*dark;
   float ao=1.-smoothstep(.042,.071,d);
   color*=1.-ao*.26*assembled;
   // Internal reflection along cut edges. Bevel highlights have a
   // minimum projected width to avoid sparkle on small touch screens.
   float width=.0032+.0045*f;
   float thickness=1.-smoothstep(width-aa*.65,width+aa*.65,d);
   float sideLight=.5+.5*sin(dot(vLocal.xy,vec2(2.5,2.8))+r.x*4.+r.y*3.);
   float e=clamp(.5+vLocal.z/.020,0.,1.);
   float internal=.35+.26*sideLight+.17*sky+.18*cos(e*13.+r.y*4.);
   vec3 edge=mix(vec3(.01,.095,.105),vec3(.13,.53,.51),internal);
   edge*=.61+.56*band(e,.52,.43);
   edge+=vec3(.75,.922,.824)*(.25*band(e,.77,.08)+.60*band(e,.108,.085))*(1.-smoothstep(.16,.52,wallPixels));
   edge+=vec3(.24,.30,.28)*smoothstep(.16,.52,wallPixels)*.305;
   vec3 lip=mix(vec3(.013,.085,.077),vec3(.16,.396,.32),sideLight);
   color=mix(color,lip,thickness*.92);
   color=mix(color,edge,wall);
   float glint=1.-smoothstep(.0008,.0017+aa*.69,d);
   color=mix(color,vec3(.84,.985,.91),glint*(1.-wall)*(.31+.43*sideLight));
   color*=1.-.34*band(d,width+.001,.001+aa*.66)*(1.-wall);
   float outlineAA=silhouette(vec3(.86,1.09,.010));
   gl_FragColor=vec4(color,alpha*coverage()*outlineAA*clamp(max(opacity,max(max(wall,glint),thickness*.97)),.14,1.));
 }`
 const glob={ready:{value:0},cropRadius:{value:new T.Vector2()},cropCenter:{value:new T.Vector2()},rounding:{value:0},uvScale:{value:new T.Vector2()},uvOrigin:{value:new T.Vector2()},environment:{value:tex},crop:{value:new T.Vector2()},sea:{value:1},dark:{value:0},tint:{value:0},shine:{value:0},assembled:{value:0}}
 function element(geometry,part,index){
  const mat=new T.ShaderMaterial({defines:part?{FRAME:1}:{},vertexShader:vertex,fragmentShader:part?frameFragment:glassFragment,uniforms:{...glob,part:{value:part},index:{value:index},alpha:{value:1},illum:{value:0},accent:{value:0}},transparent:true,side:T.FrontSide,depthWrite:false})
  const mesh=new T.Mesh(geometry,mat);rig.add(mesh);return mesh
 }
 const panes=[0,1,2].map(n=>element(plate,0,n))
 const frames=[0,1].map(n=>element(rail,1,n))
 function size(w,h,isMobile){
   width=w;height=h;mobile=isMobile
   const small=mobile
   if(small!==compact){
     compact=small;imageURL=''
     surface.classList.toggle('compact',compact)
   }
   // The mobile canvas travels with the model in document space. Its
   // dimensions are stable when the browser toolbar appears and disappears.
   side=compact?Math.ceil(Math.min(w*.976,h*1.08)):h
   const cw=compact?side:w
   dpr=Math.min(window.devicePixelRatio||1,compact?1.7:1.75,compact?504/side:Math.sqrt(3300000/(w*h)))
   const pw=Math.round(cw*dpr),ph=Math.round(side*dpr)
   if(renderer&&(canvas.width!==pw||canvas.height!==ph))renderer.setSize(pw,ph,false)
   if(!renderer)output.setAttribute('viewBox','0 0 '+cw+' '+side)
   output.style.width=output.style.height=compact?side+'px':''
   if(!compact)output.style.transform=''
   glob.uvScale.value.set(cw/(w*canvas.width),side/(h*canvas.height))
   const cam=mobile?U.mobile:U.desktop
   const fov=cam.fov*Math.PI/180
   camera.fov=compact?Math.atan(Math.tan(fov/2)*side/h)*360/Math.PI:cam.fov
   camera.position.z=cam.distance
   camera.aspect=cw/side;camera.updateProjectionMatrix();camera.updateMatrixWorld()
   const ratio=photo.parentNode.classList.contains("alt")?(photo.naturalWidth||w)/(photo.naturalHeight||h)/(w/h):1
   glob.crop.value.set(Math.min(1,1/ratio),Math.min(1,ratio))
   updateImage()
   dirty=true
 }
 canvas.addEventListener('webglcontextrestored',()=>{
   dirty=true
   window.dispatchEvent(new Event('glassready'))
 })
 function show(mesh,z,a,lit=0){
  mesh.visible=a>.003
  mesh.position.z=z
  mesh.material.uniforms.alpha.value=a
  mesh.material.depthWrite=mesh.material.uniforms.part.value>0&&a>.8
  mesh.material.uniforms.illum.value=lit
 }
 // Rasterize once for a stationary pose. While only the position changes
 // the compositor translates the existing texture without a WebGL redraw.
 function change(i,v){
   if(values[i]!==v){values[i]=v;dirty=true}
 }
 function draw(p){
  const macro=Math.min(1,Math.max(0,p.macro||0))
  const mw=p.macroWidth||p.h*1.24,mh=p.macroHeight||p.h*1.24
  if(compact){
    const left=p.cx-side*.5,top=p.cy-side*.5
    output.style.transform='translate3d('+left+'px,'+(top+p.scroll)+'px,0)'
    const ox=left/width,oy=1-(top+side)/height+p.shift
    glob.uvOrigin.value.set(ox,oy)
    change(0,p.h);change(1,p.rx);change(2,p.ry);change(3,p.rz)
    change(4,p.gap);change(6,p.two)
    change(8,p.sea);change(9,p.dark);change(10,p.tint);change(11,p.shine)
    change(12,p.detail);change(13,p.part);change(14,p.visible)
    change(15,p.sx);change(16,p.sy)
    if(p.sea>.001){change(17,ox);change(18,oy)}
    change(19,macro)
    if(macro>0){change(20,mw);change(21,mh)}
    if(!dirty&&p.sea<=.001)return
    dirty=false
  }else glob.uvOrigin.value.set(0,p.shift)
  const toRad=Math.PI/180
  const proj=camera.projectionMatrix.elements
  proj[8]=compact?0:1-2*p.cx/width;proj[9]=compact?0:2*p.cy/height-1
  const k=p.h/side*2*camera.position.z/proj[5]/U.size[1]*(1+macro*2.35)
  // Centre-to-centre pitch. The spacer remains at full width even when
  // the user deliberately separates the pieces to inspect their surfaces.
  const space=p.two?U.igu.double:U.igu.single
  const spread=p.gap*(1-macro)
  const gap=U.igu.glass+space+spread
  // Focus the existing camera on the actual bent corner and perforations.
  // Capping the visible rectangle keeps the zoom inside the sampling area.
  rig.position.set(0,0,0)
  glob.rounding.value=0
  rig.scale.set(k*p.sx,k*p.sy,k)
  rig.rotation.set(p.rx*toRad,p.ry*toRad,p.rz*toRad,'ZXY')
  rig.updateMatrix()
  if(macro>0){
    const focus=point.set(-.68,.862,0).applyMatrix4(rig.matrix)
    rig.position.set(-focus.x*macro,-focus.y*macro,-focus.z*macro)
    rig.updateMatrix()
    glob.cropCenter.value.set(compact?canvas.width*.5:p.cx*dpr,compact?canvas.height*.5:(height-p.cy)*dpr)
    glob.cropRadius.value.set(mw*dpr*.5,mh*dpr*.5)
    glob.rounding.value=16*dpr*Math.min(1,macro*6)
  }
  const back=rig.matrix.elements[10]>0
  const half=gap*(.5+.5*p.two)
  panes.forEach((m,i)=>{
   let a=i===1?p.two:1
   show(m,(i-1)*half,a*p.visible,p.part===0?p.detail:0)
   m.renderOrder=(back?i:2-i)*5
  })
  frames.forEach((frame,i)=>{
    const a=(i===1?p.two:1)*p.visible,z=i?gap/2:-gap/2*p.two
    show(frame,z,a,p.part===1?p.detail:0)
    frame.scale.z=space/U.igu.single
    frame.material.uniforms.accent.value=p.part===2?p.detail:0
    frame.renderOrder=(back?i:1-i)*5+2
  })
  glob.assembled.value=1-Math.min(1,spread/.12);glob.sea.value=p.sea;glob.dark.value=p.dark;glob.shine.value=p.shine;glob.tint.value=p.tint
  if(renderer)renderer.render(scene,camera)
  else fallback(p)
  if(p.sea>.5){
   const project=(x,y,z)=>{
     const q=point.set(x,y,z).applyMatrix4(rig.matrix).project(camera)
     return compact?{x:p.cx+q.x*side*.5,y:p.cy-q.y*side*.5}:{x:(q.x+1)*width/2,y:(1-q.y)*height/2}
   }
   const pin=project(.7,-.31,half)
   const z=(half+U.igu.glass*.5)*(back?1:-1)
   pin.base=[project(-.86,-1.09,z),project(.86,-1.09,z),project(.86,-1.09,-z),project(-.86,-1.09,-z)]
   if(!back)pin.base=[pin.base[1],pin.base[0],pin.base[3],pin.base[2]]
   return pin
  }
 }
 // Same projected construction for browsers where hardware acceleration is disabled.
 const outlines=[]
 const corners=[[-.86,-1.09],[.86,-1.09],[.86,1.09],[-.86,1.09]]
 function fallback(p){
   // Reuse the same polygons. Updating innerHTML on every touch forces
   // parsing, layout, and gradient allocation for each intermediate pose.
   if(p.macro>0){
     const mw=p.macroWidth||p.h*1.24,mh=p.macroHeight||p.h*1.24
     const x=compact?side*.5:p.cx,y=compact?side*.5:p.cy
     const w=compact?side:width
     output.style.clipPath='inset('+(y-mh/2)+'px '+(w-x-mw/2)+'px '+(side-y-mh/2)+'px '+(x-mw/2)+'px round 16px)'
   }else output.style.clipPath=''
   if(!outlines.length){
     output.innerHTML='<defs><linearGradient id="glassTint" x1="0" x2="1" y1="0" y2="1"><stop stop-color="#f3fbf7" stop-opacity=".56"/><stop offset=".29" stop-color="#a5bcbc" stop-opacity=".35"/><stop offset=".45" stop-color="#f8ffff" stop-opacity=".65"/><stop offset=".57" stop-color="#93b3ae" stop-opacity=".27"/><stop offset="1" stop-color="#214f47" stop-opacity=".54"/></linearGradient></defs>'
     rig.children.forEach(m=>{
       const part=m.material.uniforms.part.value
       if(part>1)return
       const group=document.createElementNS(svgNS,'g')
       const face=document.createElementNS(svgNS,'polygon')
       face.setAttribute('fill',part?'none':'url(#glassTint)')
       face.setAttribute('stroke',part?'#252628':'#1f584d')
       face.setAttribute('stroke-width',part?'7':'4')
       const rim=document.createElementNS(svgNS,'polygon')
       rim.setAttribute('stroke','#dafffc');rim.setAttribute('fill','none')
       group.append(face,rim)
       outlines.push({m,group,face,rim})
     })
   }
   const w=compact?side:width
   outlines.sort((a,b)=>a.m.renderOrder-b.m.renderOrder)
   let prev=output.firstElementChild
   for(const {m,group,face,rim} of outlines){
     if(!m.visible){if(group.parentNode)group.remove();continue}
     if(prev.nextSibling!==group)output.insertBefore(group,prev.nextSibling)
     prev=group
     let shape=''
     for(const [x,y] of corners){
       const v=point.set(x,y,m.position.z).applyMatrix4(rig.matrix).project(camera)
       shape+=((1+v.x)*w/2).toFixed(2)+','+((1-v.y)*side/2).toFixed(2)+' '
     }
     group.setAttribute('opacity',m.material.uniforms.alpha.value)
     face.setAttribute('points',shape);rim.setAttribute('points',shape)
     const selected=m.material.uniforms.illum.value || m.material.uniforms.accent.value
     rim.setAttribute('stroke',selected?'#d8ff46':'#dafffc')
     rim.setAttribute('stroke-width',selected?'3':'1')
   }
 }
 return {draw,size,webgl:!!renderer}
}
