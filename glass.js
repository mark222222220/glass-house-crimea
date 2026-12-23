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
   float power=clamp(.44+.35*R.y+.28*sin(s*13.)+.28*sky,.18,.98);
   vec3 metal=vec3(.84,.9,.95)*power+vec3(.048,.06,.085)+line*.36;
   float stripe=step(.02,abs(vLocal.z))*step(.045,abs(vLocal.z));
   float holes=step(.54,fract((vLocal.x+vLocal.y)*54.))*band(abs(vLocal.z),.012,.006);
   metal*=1.-.63*holes-.17*stripe;
   metal+=.25*band(abs(vLocal.z),.035,.004);
   metal=mix(metal,vec3(.87,.9,.93)*(.89+.1*cos(16.*s)),step(.99,abs(vLocal.z)*20.));
   color=part>1.5 ? vec3(.012,.026,.037)+.07*power+.09*line : metal;
   color=mix(color,vec3(.04,.64,.85)+metal*.39,illum*.9);
  } else {
   float edge=1.-smoothstep(.012,.01695,abs(vLocal.z));
   vec2 rim=min(f,1.-f);
   float d=min(rim.x*1.72,rim.y*2.18);
   float pixel=max(.00001,fwidth(d));
   float border=1.-smoothstep(.002,.003+pixel*1.16,d);
   float inside=band(d,.009,pixel*.85+.0012);
   float fres=pow(1.-facing,3.);
   float y=f.y+f.x*.48+shine+.12*index;
   float x=f.x-.15*f.y-.5*shine;
   // Mildly blue angle-dependent reflection and the back face of a solid plate.
   float aa=clamp(pixel,.0002,.03);
   
   vec2 shift=vec2(-n.x*.033,n.y*.06)+(index-1.)*vec2(.014,.028);
   vec2 skyUV=clamp((uv+vec2(0.,offsetY)+shift-.5)*crop+.5,.001,.999);
   vec3 landscape=texture2D(environment,skyUV).rgb;
   vec2 refUV=clamp((vec2(.47-.6*f.x,.36+f.y*.5)+R.xy*.19-.5)*crop+.5,.002,.998);
   vec3 reflected=texture2D(environment,refUV).rgb;
   float soft=band(y,1.3,.46)+.45*band(y,.41,.13);
   float sweep=band(y,1.24,.037)+.35*band(y,1.19,.01);
   float silver=band(x,.18,.13)+.6*band(x,.67,.015);
   float fresnel=.041+.959*pow(1.-facing,5.);
   float horiz=smoothstep(.22,.96,f.y+.13*f.x);
   float pattern=clamp(.53+.45*sin(R.y*8.-.1)+.14*cos(3.*s),0.,1.);
   vec3 studio=mix(vec3(.29,.50,.55),vec3(.87,.975,.99),horiz);
   studio=mix(studio,vec3(.02,.13,.17)+.18*env+.19*soft,dark);
   vec3 base=mix(studio,landscape,sea);
   vec3 coating=mix(vec3(.72,.955,.977),vec3(.38,.75,.93),tint);
   base*=coating;
   // Index-dependent absorption makes overlapping edges and coatings readable.
   base*=1.-.17*index*(1.-horiz*.55);
   color=mix(base,reflected*vec3(.73,.97,1.08),.09+.21*fresnel+.13*mode);
   color=mix(color,env,.04+.3*fresnel);
   color+=vec3(.84,.97,1.)*(.105*soft+.023*sweep+.085*silver+.09*line);
   color+=vec3(.5,.8,1.)*illum*.075;
   color+=vec3(.35,.38,.39)*smoothstep(.87,1.,f.y)*(.63+f.x*.3);
   color*=1.-.18*band(y,.63+shine,.24);
   color=mix(color,vec3(.015,.085,.12),.20*smoothstep(.91,1.,f.x));
   opacity=clamp(.43+.28*fres+.035*index+.13*dark+.095*sea,0.,.98);
   if(mode>.1){
    float windowLight=smoothstep(.39,.42,R.y+.63*f.y-.15*f.x+shine*.7)-smoothstep(.61,.67,R.y+.63*f.y-.15*f.x+shine*.7);
    vec3 shineColor=mix(vec3(.13,.25,.32),vec3(.65,.82,.86),pattern)+.15*windowLight;
    shineColor=mix(shineColor,reflected*.72,.32);
    color=mix(color,shineColor,mode*.34);
    color+=vec3(.78,.93,1.)*(.11*windowLight+.15*soft+.06*sweep);
    opacity-=.14*mode;
   }
   
   float e=(vLocal.z/.034+.5);
   float raw=sin(e*7.9+R.y*4.+R.z*2.+index+.3*sin(f.y*8.));
   float edgeR=clamp(.43+.46*raw+.11*sin(26.*e-12.*s),0.,1.);
   vec3 wall=mix(vec3(.002,.033,.039),vec3(.13,.70,.65),edgeR*.84);
   wall+=vec3(.89,.97,1.)*(.76*band(e,.12,.08)+.54*band(e,.89,.06)+.16*line+.42*band(s,.83,.08));
   wall*=.75+.32*abs(n.y);
   // Front and rear bevels. A thin internal reflection close to the rim follows
   // the viewing angle. The polished edge catches the studio strip light.
   float thick=.011+.017*(1.-facing)+.004*sea;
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
   m.scale.z=1+.56*p.sea+.28*p.dark;show(m,(i-1)*half,a*p.visible,p.part===0?p.detail:0)
   m.renderOrder=(back?i:2-i)*5
  })
  frames.forEach(([rail,seal,left,right],i)=>{
    let a=(i===1?p.two:1)*p.frame*p.visible,z=i?p.gap/2:-p.gap/2*(p.two)
    show(rail,z,a,p.part===1?p.detail:0)
    show(seal,z,a,p.part===2?p.detail:0)
    rail.scale.z=.94
    show(left,z-.05,a,p.part===2?p.detail:0)
    show(right,z+.05,a,p.part===2?p.detail:0)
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
