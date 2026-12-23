"""Section of the formed aluminium spacer and the polished glass arris. Run after detail.py."""
import bpy, math, json
from pathlib import Path
base=Path.cwd()
bpy.ops.wm.open_mainfile(filepath=str(base/'source/Glass-House.blend'))
scene=bpy.context.scene
bpy.context.preferences.filepaths.save_version=0
src=(base/'source/model.py').read_text()
exec(src[src.index('def bevel'):src.index('def frame(')])
exec(src[src.index('def geo('):src.index('def c_settings')])
glass=bpy.data.materials['Полированное стекло']
edge=bpy.data.materials['Торец']
js=json.loads((base/'source/geometry.json').read_text())
W,H,T=js['size']
# Section around the two adhesive shoulders, rolled edges, and recessed desiccant channel.
profile=[(.029,-.035),(.030,-.039),(.036,-.047),(.041,-.048),
 (.050,-.048),(.055,-.044),(.058,-.037),(.058,-.031),
 (.057,-.028),(.057,-.024),(.059,-.020),(.059,.020),
 (.057,.024),(.057,.028),(.058,.031),(.058,.037),
 (.055,.044),(.050,.048),(.041,.048),(.036,.047),(.030,.039),(.029,.035)]
verts=[];faces=[]
for a,y in profile:
    x,z=W/2-a,H/2-a
    verts.extend([(-x,y,-z),(x,y,-z),(x,y,z),(-x,y,z)])
for k in range(len(profile)):
    for i in range(4):
        j=(i+1)%4; nxt=(k+1)%len(profile)
        faces.append((4*k+i,4*k+j,4*nxt+j,4*nxt+i))
mesh=bpy.data.meshes.new('Профиль | Плечо под бутил')
mesh.from_pydata(verts,[],faces);mesh.update()
mesh.materials.append(bpy.data.materials['Дистанционная рамка'])
for i in [1,2]:
    rail=bpy.data.objects['Алюминий %d'%i]
    rail.data=mesh
    rail.scale.y=1
# Preserve the animated originals and replace their meshes with a finer arris.
obj=box('Шаблон кромки',W,T,H,glass,None,.0028)
for i in range(3):bpy.data.objects['Лист %s'%(i+1)].data=obj.data
js['plate']=geo(obj)
js['spacer']=geo(rail)
bpy.data.objects.remove(obj,do_unlink=True)
for mat in (glass,edge):
    nodes=mat.node_tree.nodes
    surface=nodes.get('Principled BSDF')
    surface.inputs['IOR'].default_value=1.52
    surface.inputs['Roughness'].default_value=.008 if mat==glass else .032
    surface.inputs['Transmission Weight'].default_value=1
    surface.inputs['Metallic'].default_value=0
    absorption=nodes.new('ShaderNodeVolumeAbsorption')
    absorption.inputs['Color'].default_value=(.24,.87,.7,1)
    absorption.inputs['Density'].default_value=2.1 if mat==glass else 4.65
    absorption.location=(-200,-380)
    mat.node_tree.links.new(absorption.outputs['Volume'],nodes.get('Material Output').inputs['Volume'])
# Widen the initial assembly just enough to see through the two spacer frames.
for i in range(2):
    space=bpy.data.objects['Камера %d'%(i+1)]
    space.scale=(1,1,1)
    space.location.y=(i-.5)*.49
    space.keyframe_insert(data_path='scale',frame=1)
    space.keyframe_insert(data_path='location',frame=1)
for i in range(3):
    pane=bpy.data.objects['Лист %d'%(i+1)]
    pane.location.y=(i-1)*.49
    pane.keyframe_insert(data_path='location',frame=1)
scene.frame_set(1)
portrait=bpy.data.scenes.get('Glass House | Mobile 393 × 852') or scene.copy()
portrait.name='Glass House | Mobile 393 × 852'
portrait.use_fake_user=True
portrait.render.resolution_x=393
portrait.render.resolution_y=852
portrait.camera=bpy.data.objects['Побережье | Mobile']
(base/'source/geometry.json').write_text(json.dumps(js,separators=(',',':')))
bpy.ops.wm.save_as_mainfile(filepath=str(base/'source/Glass-House.blend'),compress=True)
result={'profile':len(profile),'triangles':len(js['spacer']['i'])//3,'cameras':[(s.name,s.camera.name) for s in bpy.data.scenes],'material':glass.name}
