const fs=require('fs');
const out=(p,t)=>fs.writeFileSync(p,t),read=p=>fs.readFileSync(p,'utf8');
// Optional source file for regenerating the bundled global from Three.js r160.
if (process.argv[2]) {
const lib=read(process.argv[2]);
if(!lib.includes('export{')||!lib.includes('"160"'))throw Error('Use three.module.min.js from r160');
const essentials=['WebGLRenderer','BufferGeometry','BufferAttribute','ShaderMaterial','Mesh','Vector2','Vector3','Group','PerspectiveCamera','Scene','Texture','FrontSide','DoubleSide','LinearFilter'];
const binding=lib.slice(lib.lastIndexOf('export{')+7).replace(/};\s*$/,'').split(',').map(p=>p.split(' as ')).filter(a=>essentials.includes(a.at(-1))).map(a=>a.at(-1)+':'+a[0]).join(',');
out('assets/js/three.js','window.THREE=(()=>{'+lib.slice(0,lib.lastIndexOf('export{'))+'return {'+binding+'}})();');
}
out('assets/js/unit.js','window.UNIT='+read('source/geometry.json')+';');
let photo=p=>'data:image/jpeg;base64,'+fs.readFileSync('assets/photos/'+p+'.jpg').toString('base64')
out('assets/js/photos.js','window.coastImages={wide:"'+photo('horizon')+'",tall:"'+photo('bay')+'",cape:"'+photo('cape')+'"};');
out('assets/js/sound.js','window.roadMP3="'+fs.readFileSync('assets/sound/road.mp3').toString('base64')+'";');
for(const name of ['home','office']){
 const data=fs.readFileSync('assets/gallery/'+name+'.webp').toString('base64')
 out('assets/js/'+name+'.js','window.coastImages.'+name+'="data:image/webp;base64,'+data+'";')
}
