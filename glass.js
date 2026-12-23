/* A single scene shared by the six document positions. The indexed meshes, normals
   and vertical fields of view are exported by source/model.py from Blender. */
function makeGlass(){
 const T=THREE,U=UNIT, canvas=document.getElementById('model'),photo=document.getElementById('coast')
 const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,premultipliedAlpha:true,powerPreference:'low-power'})
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(),rig=new T.Group()
 const renderer=gl?new T.WebGLRenderer({canvas,context:gl,alpha:true,antialias:true}):null
 const picture=new Image()
 picture.src=photo.src
 let tex=new T.Texture(picture)
 picture.onload=()=>{
   tex.dispose()
   tex=new T.Texture(picture);tex.minFilter=T.LinearFilter;tex.generateMipmaps=false
   glob.environment.value=tex;tex.needsUpdate=true
   window.dispatchEvent(new Event('glassready'))
 }
 tex.minFilter=T.LinearFilter;tex.generateMipmaps=false
 let width=1,height=1,dpr=1,mobile=false
 scene.add(rig)
 const geometry=data=>{
   const geo=new T.BufferGeometry()
   geo.setAttribute('position',new T.BufferAttribute(new Float32Array(data.v),3))
   geo.setAttribute('normal',new T.BufferAttribute(new Float32Array(data.n),3))
   geo.setIndex(data.i)
   return geo
 }
 const plate=geometry(U.plate),rail=geometry(U.spacer),seal=geometry(U.seal),gasket=geometry(U.bead)
 const vShader=`
 varying vec3 vN,vP,vLocal;
 void main(){
   vec4 p=modelViewMatrix*vec4(position,1.);
   vN=normalize(normalMatrix*normal);
   vP=p.xyz;
   vLocal=position;
   gl_Position=projectionMatrix*p;
 }`
 const fShader=`
 uniform sampler2D environment;
 uniform vec2 res,crop;
 uniform float offsetY,index,part,sea,dark,tint,illum,mode,alpha,shine;
 varying vec3 vN,vP,vLocal;
 float band(float q,float x,float r){return 1.-smoothstep(0.,r,abs(q-x));}
 void main(){
  vec3 n=normalize(vN);
  vec3 V=normalize(-vP);
  vec3 R=reflect(-V,n);
  float facing=clamp(dot(n,V),0.,1.);
  vec2 uv=gl_FragCoord.xy/res;
  vec2 f=vLocal.xy/vec2(1.72,2.18)+.5;
  float sky=clamp(R.y*.48+.54,0.,1.);
  float s=R.x*.85+R.y*.72+f.x*.42+f.y*.21;
  float line=band(s,.25,.068)+.4*band(s,-.51,.05)+band(s,-1.12,.02);
  vec3 env=mix(vec3(.045,.15,.25),vec3(.86,.95,1.),smoothstep(.17,.8,sky));
  env+=vec3(line*.35)+vec3(.2,.19,.16)*band(s,.85,.25);
  vec3 color;
  float opacity=1.;
  if(part>.5){
   float fineZ=abs(vLocal.z);
   float shininess=.5+.5*cos(s*10.+R.z*3.);
   float roll=clamp(.24+.64*sky+.39*shininess+.22*line,.12,1.1);
   float brushing=fract(sin(dot(floor(f*vec2(260.,580.)),vec2(53.11,14.4)))*23731.);
   vec3 metal=vec3(.87,.914,.936)*roll+.05*brushing;
   // Recesses in the perforated strip on the inside of the folded spacer.
   float track=vLocal.x+vLocal.y;
   float x=fract(track*46.);
   float cells=1.-smoothstep(.2,.48,abs(x-.5));
   float holes=cells*band(fineZ,.011,.008)*(1.-smoothstep(.002,.012,fwidth(vLocal.z)));
   metal*=1.-.84*holes-.27*band(fineZ,.028,.004);
   metal+=.19*band(fineZ,.039,.006);
   metal*=.73+.27*smoothstep(.002,.047,fineZ);
   float seam=band(fineZ,.048,.005)+.55*band(fineZ,.035,.0031);
   float brush=.025*brushing+.016*sin(fineZ*1660.);
   vec3 rubber=vec3(.028,.046,.054)+.081*roll+brush+.04*line+.09*seam;
   rubber+=vec3(.30,.34,.36)*pow(1.-facing,3.);
   metal+=.05*brushing+band(fineZ,.036,.004)*.20;
   metal*=.83+.28*sky;
   color=part>1.5 ? rubber : metal;
   color=mix(color,vec3(.05,.70,.54)+metal*.33,illum*.84);
  } else {
   float edge=1.-smoothstep(.0141,.01697,abs(vLocal.z));
   vec2 rim=min(f,1.-f);
   float d=min(rim.x*1.72,rim.y*2.18);
   float pixel=max(.00001,fwidth(d));
   float border=1.-smoothstep(.0012,.0016+pixel*1.2,d);
   float aa=clamp(pixel,.0002,.028);
   // Schlick reflectance with two air/glass interfaces; the offset of a
   // parallel-sided slab comes from the internal refracted ray at n=1.52.
   float fresnel=.0426+.9574*pow(1.-facing,5.);
   vec3 refracted=refract(-V,n,1./1.52);
   float insideCos=max(.15,abs(dot(refracted,n)));
   vec2 delta=(refracted.xy/insideCos+V.xy/max(.14,facing))*.019;
   vec2 uv0=uv+vec2(0.,offsetY);
   vec2 skyUV=clamp((uv0+delta*(3.-index)-.5)*crop+.5,.001,.999);
   vec3 sampleLight=texture2D(environment,skyUV).rgb;
   vec2 refUV=vec2(.5-.41*R.x-.31*(f.x-.5),.49+.54*R.y+.33*(f.y-.5));
   vec3 reflected=texture2D(environment,clamp((refUV-.5)*crop+.5,.001,.999)).rgb;
   float y=f.y-.46*f.x+.73*shine+.65*R.y+.08*index;
   float x=f.x-.22*f.y+.8*shine+.44*R.x;
   float bright=band(y,.41,.26)+.69*band(x,.51,.28);
   float sweep=band(y,.315,.019)+.44*band(y,.345,.004);
   float silver=band(x,.1,.036)+.7*band(x,.15,.008);
   float broad=smoothstep(.285,.302,y)-smoothstep(.304,.83,y);
   float horizon=smoothstep(.13,.96,f.y+.08*f.x);
   float warm=smoothstep(-.19,.25,R.y+.08*sin(s*4.8));
   float water=band(y,-.123,.13);
   vec3 studio=mix(vec3(.35,.52,.52),vec3(.97,.982,.91),horizon);
   studio=mix(studio,vec3(.015,.09,.13)+env*.23,dark);
   vec3 base=mix(studio,sampleLight,sea);
   vec3 coating=mix(vec3(.82,.987,.97),vec3(.42,.82,.98),tint);
   base*=pow(coating,vec3((.8+.18*index)/insideCos));
   vec3 reflectLight=reflected*vec3(.9,1.11,1.16);
   vec3 studioLight=mix(vec3(.074,.21,.23),vec3(.63,.82,.91),warm);
   studioLight+=.32*bright+.17*water+.12*env;
   reflectLight=mix(studioLight,reflectLight,.43+.47*sea);
   color=mix(base,reflectLight,.17+.56*fresnel+.13*mode);
   float film=(.55+.45*step(1.5,index));
   color+=vec3(.99,.995,1.)*film*(.09*bright+.17*broad+.088*sweep+.16*silver+.05*line);
   color+=vec3(.68,.92,1.)*illum*.10;
   color+=vec3(.25,.33,.32)*smoothstep(.92,1.,f.y)*warm;
   color*=1.-.19*band(x,-.2,.25)-.13*band(y,-.29,.21);
   float absorption=1.-smoothstep(.008,.048,d);
   color=mix(color,color*vec3(.47,.84,.83),absorption*.67);
   opacity=clamp(.36+.51*fresnel+.06*index+.07*dark+.06*sea+.13*broad,.19,.96);
   if(mode>.1&&sea<.985){
    float windowLight=smoothstep(.3,.315,y)-smoothstep(.58,.93,y);
    vec3 shineColor=mix(vec3(.075,.19,.25),vec3(.65,.82,.86),warm)+.14*windowLight;
    shineColor=mix(shineColor,reflected*vec3(.9,1.06,1.16),.45);
    color=mix(color,shineColor,mode*.36*(1.-sea));
    color+=vec3(.87,.95,1.)*(.105*windowLight+.085*silver)*(1.-sea);
    opacity-=.14*mode*(1.-sea);
   }
   float e=(vLocal.z/.034+.5);
   float raw=sin(e*7.9+R.y*4.+R.z*2.+index+.3*sin(f.y*8.));
   float edgeR=clamp(.43+.46*raw+.11*sin(26.*e-12.*s),0.,1.);
   vec3 wall=mix(vec3(.002,.033,.039),vec3(.13,.70,.65),edgeR*.84);
   wall+=vec3(.89,.97,1.)*(.76*band(e,.12,.08)+.54*band(e,.89,.06)+.16*line+.42*band(s,.83,.08));
   wall*=.75+.32*abs(n.y);
   // Front and rear bevels. A thin internal reflection close to the rim follows
   // the viewing angle. The polished edge catches the studio strip light.
   float thick=.006+.015*(1.-facing)+.002*sea;
   float bevel=(1.-smoothstep(thick-aa,thick+aa,d))*(1.-edge);
   float edgeLight=clamp(.45+.5*sin(s*7.+f.y*5.)+.3*R.y,0.,1.);
   vec3 fold=mix(vec3(.01,.105,.122),vec3(.5,.93,.92),edgeLight);
   color=mix(color,fold,.60*bevel);
   color=mix(color,wall,edge);
   float track=band(d,thick,aa+.002)*(1.-edge);
   color=mix(color,vec3(.01,.06,.085),track*.65);
   vec3 glint=mix(vec3(.47,.80,.85),vec3(1.),.63+.37*cos(6.*s));
   color=mix(color,glint,border*(1.-edge));
   opacity=max(opacity,.91*bevel);
   opacity=mix(opacity,1.,max(edge,border));
  }
  gl_FragColor=vec4(color,opacity*alpha);
 }`
 const glob={offsetY:{value:0},environment:{value:tex},res:{value:new T.Vector2()},crop:{value:new T.Vector2()},sea:{value:1},dark:{value:0},tint:{value:0},mode:{value:0},shine:{value:0}}
 function element(geometry,part,index){
  const mat=new T.ShaderMaterial({vertexShader:vShader,fragmentShader:fShader,uniforms:{...glob,part:{value:part},index:{value:index},alpha:{value:1},illum:{value:0}},transparent:true,side:T.FrontSide,depthWrite:false})
  const mesh=new T.Mesh(geometry,mat);rig.add(mesh);return mesh
 }
 const panes=[0,1,2].map(n=>element(plate,0,n))
 const frames=[0,1].map(n=>[element(rail,1,n),element(seal,2,n),element(gasket,3,n),element(gasket,3,n)])
 const stack=Array.from({length:10},(_,i)=>element(plate,0,i%3))
 function size(w,h,isMobile){
   width=w;height=h;mobile=isMobile
   dpr=Math.min(window.devicePixelRatio||1,mobile?1.55:1.75,Math.sqrt(3300000/(w*h)))
   if(renderer){renderer.setPixelRatio(dpr);renderer.setSize(w,h,false)}
   glob.res.value.set(canvas.width,canvas.height)
   const cam=mobile?U.mobile:U.desktop
   camera.fov=cam.fov;camera.position.z=cam.distance
   camera.aspect=w/h;camera.updateProjectionMatrix();camera.updateMatrixWorld()
   const ratio=(photo.naturalWidth||w)/(photo.naturalHeight||h)/(w/h)
   glob.crop.value.set(Math.min(1,1/ratio),Math.min(1,ratio))
   if(picture.src!==photo.src)picture.src=photo.src

 }
 function show(mesh,z,a,lit=0){
  mesh.visible=a>.003
  mesh.position.z=z
  mesh.material.uniforms.alpha.value=a
  mesh.material.depthWrite=mesh.material.uniforms.part.value>0&&a>.8
  mesh.material.uniforms.illum.value=lit
 }
 function draw(p){
  let toRad=Math.PI/180
  const proj=camera.projectionMatrix.elements
  proj[8]=1-2*p.cx/width;proj[9]=2*p.cy/height-1
  const k=p.h/height*2*camera.position.z/proj[5]/U.size[1]
  rig.scale.set(k*p.sx,k*p.sy,k)
  rig.rotation.set(p.rx*toRad,p.ry*toRad,p.rz*toRad,'ZXY')
  rig.updateMatrixWorld()
  const back=rig.matrixWorld.elements[10]>0
  const half=p.gap*(.5+.5*p.two)
  panes.forEach((m,i)=>{
   let a=i===1?p.two:1
   m.scale.z=1+.14*p.sea+.10*p.dark;show(m,(i-1)*half,a*p.visible,p.part===0?p.detail:0)
   m.renderOrder=(back?i:2-i)*5
  })
  frames.forEach(([rail,seal,left,right],i)=>{
    let a=(i===1?p.two:1)*p.frame*p.visible,z=i?p.gap/2:-p.gap/2*(p.two)
    show(rail,z,a,p.part===1?p.detail:0)
    show(seal,z,a*(1-(p.part===1?p.detail*.86:0)),p.part===2?p.detail:0)
    rail.scale.z=1
    show(left,z-.05,a*(1-(p.part===1?p.detail*.92:0)),p.part===2?p.detail:0)
    show(right,z+.05,a*(1-(p.part===1?p.detail*.92:0)),p.part===2?p.detail:0)
    rail.renderOrder=(back?i:1-i)*5+2
    seal.renderOrder=rail.renderOrder+1
    left.renderOrder=rail.renderOrder+(back?-1:2)
    right.renderOrder=rail.renderOrder+(back?2:-1)
  })
  stack.forEach((m,i)=>{
    const dir=i<5?-1:1,depth=dir*(2+i%5)
    show(m,depth*p.gap,p.extra*p.visible)
    m.renderOrder=(back?depth:-depth)*5+5
  })
  glob.offsetY.value=p.shift;glob.sea.value=p.sea;glob.dark.value=p.dark;glob.shine.value=p.shine;glob.mode.value=p.frame;glob.tint.value=p.tint
  if(renderer)renderer.render(scene,camera)
  else fallback(p)
  if(p.sea>.5){
   const pin=new T.Vector3(.70,-.31,half).applyMatrix4(rig.matrixWorld).project(camera)
   return {x:(pin.x+1)*width/2,y:(1-pin.y)*height/2}
  }
 }
 // Same projected construction for browsers where hardware acceleration is disabled.
 let svg
 function fallback(p){
  if(!svg){canvas.hidden=true;svg=document.createElementNS('http://www.w3.org/2000/svg','svg');canvas.after(svg)}
  svg.setAttribute('viewBox','0 0 '+width+' '+height)
  let shapes='<defs><linearGradient id="t" x1="0" x2="1" y1="0" y2="1"><stop stop-color="#defdff" stop-opacity=".85"/><stop offset=".29" stop-color="#3497c8" stop-opacity=".5"/><stop offset=".45" stop-color="#f8ffff" stop-opacity=".75"/><stop offset=".57" stop-color="#80dffb" stop-opacity=".32"/><stop offset="1" stop-color="#004255" stop-opacity=".84"/></linearGradient></defs>'
  rig.children.filter(x=>x.visible).sort((a,b)=>a.renderOrder-b.renderOrder).forEach(m=>{
    const corners=[[-.86,-1.09],[.86,-1.09],[.86,1.09],[-.86,1.09]].map(([x,y])=>{
     const v=new T.Vector3(x,y,m.position.z).applyMatrix4(rig.matrixWorld).project(camera)
     return [(1+v.x)*width/2,(1-v.y)*height/2].map(k=>k.toFixed(2)).join(',')
    }).join(' ')
    const part=m.material.uniforms.part.value
    shapes+='<polygon opacity="'+m.material.uniforms.alpha.value+'" points="'+corners+'" fill="'+(part?'none':'url(#t)')+'" stroke="'+(part?'#213849':'#064455')+'" stroke-width="'+(part?7:4)+'"/><polygon points="'+corners+'" stroke="#dafffc" fill="none" stroke-width="1.5"/>'
  });svg.innerHTML=shapes
 }
 return {draw,size,webgl:!!renderer}
}
