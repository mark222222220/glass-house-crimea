"""Refine the spacer profile in the saved project and export its separate sealing beads."""
from pathlib import Path
import math,bpy,json
base=Path.cwd()
bpy.ops.wm.open_mainfile(filepath=str(base/'source/Glass-House.blend'))
scene=bpy.context.scene
bpy.context.preferences.filepaths.save_version=0
js=json.loads((base/'source/geometry.json').read_text())
src=(base/'source/model.py').read_text()
exec(src[src.index('def bevel'):src.index('def box(')])
exec(src[src.index('def frame('):src.index('W,H,T=')])
exec(src[src.index('def geo('):src.index('def c_settings')])
W,H=1.72,2.18
black=bpy.data.materials['Герметик']
al=bpy.data.materials['Дистанционная рамка']
for i in [1,2]:
    parent=bpy.data.objects['Камера %d'%i]
    rail=bpy.data.objects['Алюминий %d'%i]
    rail.scale.y=.94
    bead1=frame('Бутил %d | передний'%i,.033,.059,.006,black,parent)
    bead1.location.y=-.050
    bead2=frame('Бутил %d | задний'%i,.033,.059,.006,black,parent)
    bead2.location.y=.050
    rim=bpy.data.objects['Уплотнение %d'%i]
    for v in rim.data.vertices:
        a=v.co
        a.x+=math.copysign(.004,a.x)
        a.z+=math.copysign(.004,a.z)
    for v in rail.data.vertices:
        a=v.co
        a.x+=math.copysign(.004,a.x)
        a.z+=math.copysign(.004,a.z)
    for v in (list(bead1.data.vertices)+list(bead2.data.vertices)):
        a=v.co
        a.x+=math.copysign(.004,a.x)
        a.z+=math.copysign(.004,a.z)
    for x in (rim,rail,bead1,bead2):x.data.update()
for index in [1,2,3]:
    pane=bpy.data.objects['Лист %s'%index]
    pane.data.materials[0].node_tree.nodes.get('Principled BSDF').inputs['IOR'].default_value=1.52
for k,obj in [('seal',rim),('spacer',rail),('bead',bead1)]:
    obj.data.update()
    js[k]=geo(obj)
(base/'source/geometry.json').write_text(json.dumps(js,separators=(',',':')))
bpy.ops.wm.save_as_mainfile(filepath=str(base/'source/Glass-House.blend'),compress=True)
result={'beads':len([o for o in bpy.data.objects if o.name.startswith('Бутил')]),'objects':len(scene.objects),'active':scene.name,'normal':js['spacer']['n'][:3]}
