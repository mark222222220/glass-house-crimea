"""Rebuild the bent spacer, secondary seal and butyl, after profile.py.
Run through the project's Blender MCP. Coordinates are Blender XYZ. The mesh exporter
maps the viewing direction from -Y to +Z. One millimetre corresponds to .005 model units.
"""
import bpy, bmesh, math, json, os
from pathlib import Path
base=Path.cwd()
bpy.ops.wm.open_mainfile(filepath=str(base/'source/Glass-House.blend'))
scene=bpy.context.scene
bpy.context.preferences.filepaths.save_version=0
src=(base/'source/model.py').read_text()
exec(src[src.index('def geo('):src.index('def c_settings')])
js=json.loads((base/'source/geometry.json').read_text())
W,H,_=js['size']
mm=.005
T=4*mm
air=16*mm
depthScale=air/.106
bondOffset=.050*depthScale
js['size']=[W,H,T]
js['igu']={'glass':T,'single':air,'double':10*mm,'unitPerMm':mm,'bondOffset':round(bondOffset,6)}
exec(src[src.index('def bevel('):src.index('def frame(')])
glass=bpy.data.materials['Полированное стекло']
edge=bpy.data.materials['Торец']
# Four millimetre float glass, arrised on the perimeter only.
blank=box('Листовое стекло',W,T,H,glass,None,.19*mm)
blank.data.name='Стекло 4 мм'
js['plate']=geo(blank)
for i in [1,2,3]:
    pane=bpy.data.objects['Лист %d'%i]
    pane.data=blank.data
    pane.scale=(1,1,1)
bpy.data.objects.remove(blank,do_unlink=True)
metal=bpy.data.materials['Дистанционная рамка']
seal=bpy.data.materials['Герметик']
butyl=bpy.data.materials.get('Бутил') or seal.copy()
butyl.name='Бутил'
def set_material(mat,col,r,m):
    shader=mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value=(*col,1)
    shader.inputs['Roughness'].default_value=r
    shader.inputs['Metallic'].default_value=m
    mat.diffuse_color=(*col,1)
for name,col,density in [('Полированное стекло',(.58,.88,.78),1.85),('Торец',(.30,.75,.59),3.7)]:
    mat=bpy.data.materials[name]
    set_material(mat,(.986,.999,.995),.018 if density<2 else .057,0)
    for node in mat.node_tree.nodes:
        if node.type=='VOLUME_ABSORPTION':
            node.inputs['Color'].default_value=(*col,1)
            node.inputs['Density'].default_value=density
set_material(metal,(.72,.736,.724),.245,.91)
set_material(seal,(.022,.025,.025),.51,.03)
set_material(butyl,(.009,.012,.014),.3,0)

# Form the profile from a 16 mm channel. The same cross-section narrows to
# 10 mm on the second sample. The sightline including sealant is 11.18 mm.
rail_profile=[
 (.031,-.032),(.032,-.036),(.040,-.0465),(.043,-.047),
 (.056,-.047),(.062,-.042),(.065,-.035),(.065,-.028),
 (.063,-.025),(.063,-.022),(.065,-.020),(.065,.020),
 (.063,.022),(.063,.025),(.065,.028),(.065,.035),
 (.062,.042),(.056,.047),(.043,.047),(.040,.0465),(.032,.036),(.031,.032)]
perimeter=[(.004,-.046,.009),(.0045,-.050,.01),(.008,-.053,.014),
           (.038,-.053),(.038,-.045),(.032,-.036),(.031,-.032),
           (.031,.032),(.032,.036),(.038,.045),(.038,.053),
           (.008,.053,.014),(.0045,.050,.01),(.004,.046,.009)]
beads=[(.038,-.002),(.04,-.003),(.057,-.003),(.061,-.002),(.061,.002),
       (.057,.003),(.04,.003),(.038,.002)]
# Commit soft corners to geometry so that no mitre marks appear in reflections.
def rolled(name,profile,mat,steps=4):
    verts,faces=[],[]
    for entry in profile:
        d,y=entry[0]*.86,entry[1]*depthScale
        radius=entry[2] if len(entry)==3 else .074
        for i,(cx,cz) in enumerate(((1,-1),(1,1),(-1,1),(-1,-1))):
            for j in range(steps+1):
                a=(i-1+j/steps)*math.pi*.5
                verts.append((cx*(W/2-radius)+(radius-d)*math.cos(a),y,
                              cz*(H/2-radius)+(radius-d)*math.sin(a)))
    n=4*(steps+1)
    for k in range(len(profile)):
        nk=(k+1)%len(profile)
        for i in range(n):
            j=(i+1)%n
            faces.append((k*n+i,k*n+j,nk*n+j,nk*n+i))
    obj=bpy.data.meshes.new(name)
    obj.from_pydata(verts,[],faces)
    obj.update()
    bm=bmesh.new()
    bm.from_mesh(obj)
    assert all(e.is_manifold for e in bm.edges)
    assert bm.calc_volume(signed=True)>0
    bm.free()
    obj.materials.append(mat)
    return obj
strip=rolled('Гнутая рамка | профиль',rail_profile,metal)
rim=rolled('Наружный герметик | заполнение',perimeter,seal)
bond=rolled('Бутиловый шов',beads,butyl)
for i in [1,2]:
    rail=bpy.data.objects['Алюминий %d'%i]
    rail.data=strip
    outer=bpy.data.objects['Уплотнение %d'%i]
    outer.data=rim
    for side in ['передний','задний']:
        bead=bpy.data.objects['Бутил %d | %s'%(i,side)]
        bead.data=bond
        bead.scale=(1,1,1)
        bead.location.y=-bondOffset if side=='передний' else bondOffset
    for ob in [rail,outer,bead]:
        ob.scale=(1,1,1)
for k,obj in [('seal',outer),('spacer',rail),('bead',bead)]:
    js[k]=geo(obj)

# A pair of punched rows on the channel facing the cavity, in both Blender and
# the web shader. The metal strips are swept continuously through the corners.
tree=metal.node_tree
nodes=tree.nodes
for n in list(nodes):
    if n.type not in {'OUTPUT_MATERIAL','BSDF_PRINCIPLED'}:nodes.remove(n)
def node(kind,x,y):
    n=nodes.new(kind);n.location=(x,y);return n
def op(kind,a,b,x,y):
    n=node('ShaderNodeMath',x,y);n.operation=kind
    for idx,v in enumerate([a,b]):
        if isinstance(v,(float,int)):n.inputs[idx].default_value=v
        else:tree.links.new(v,n.inputs[idx])
    return n.outputs[0]
coord=node('ShaderNodeTexCoord',-2050,0)
xyz=node('ShaderNodeSeparateXYZ',-1850,0)
tree.links.new(coord.outputs['Object'],xyz.inputs[0])
step=op('ADD',xyz.outputs['X'],xyz.outputs['Z'],-1670,100)
cycles=op('MULTIPLY',step,40,-1510,100)
slot=op('FRACT',cycles,0,-1350,100)
slot=op('LESS_THAN',slot,.36,-1190,100)
row=op('ABSOLUTE',xyz.outputs['Y'],0,-1670,-140)
row=op('SUBTRACT',row,.010*depthScale,-1510,-140)
row=op('ABSOLUTE',row,0,-1350,-140)
row=op('LESS_THAN',row,.0029*depthScale,-1190,-140)
holes=op('MULTIPLY',row,slot,-1010,0)
mask=node('ShaderNodeMixRGB',-760,35)
tree.links.new(holes,mask.inputs[0])
mask.inputs[1].default_value=(.69,.706,.7,1)
mask.inputs[2].default_value=(.025,.03,.035,1)
surface=nodes.get('Principled BSDF')
tree.links.new(mask.outputs[0],surface.inputs['Base Color'])
bump=node('ShaderNodeBump',-760,-200)
bump.invert=True
bump.inputs['Distance'].default_value=.0009
bump.inputs['Strength'].default_value=.88
tree.links.new(holes,bump.inputs['Height'])
tree.links.new(bump.outputs['Normal'],surface.inputs['Normal'])
# Two discrete, sealed specimens. No animated gaps or stacked duplicates.
rig=bpy.data.objects['Стеклопакет']
sheets=[bpy.data.objects['Лист %d'%i] for i in [1,2,3]]
voids=[bpy.data.objects['Камера %d'%i] for i in [1,2]]
for ob in [rig,*sheets,*voids]:
    ob.animation_data_clear()
rig.rotation_euler=(0,0,math.radians(-36))
def show_at(ob,frame,visible):
    ob.hide_render=ob.hide_viewport=not visible
    for path in ('hide_render','hide_viewport'):
        ob.keyframe_insert(data_path=path,frame=frame)
def place(ob,frame,y,scale=1):
    ob.location=(0,y,0)
    ob.scale=(1,scale,1)
    for path in ('location','scale'):
        ob.keyframe_insert(data_path=path,frame=frame)
for frame,depth in [(1,air),(2,10*mm)]:
    pitch=T+depth
    half=pitch*frame*.5
    for i,ob in enumerate(sheets):
        place(ob,frame,(i-1)*half)
        show_at(ob,frame,i!=1 or frame==2)
    for i,space in enumerate(voids):
        place(space,frame,0 if frame==1 else (i-.5)*pitch,depth/air)
        for ob in space.children:
            if frame==1:ob.animation_data_clear()
            show_at(ob,frame,i==0 or frame==2)
for s in bpy.data.scenes:
    s.frame_start=1
    s.frame_end=2
    s.unit_settings.system='METRIC'
    s.unit_settings.length_unit='MILLIMETERS'
    s.unit_settings.scale_length=.001/mm
    s.timeline_markers.clear()
    s.timeline_markers.new('Одна камера · 4–16–4',frame=1)
    s.timeline_markers.new('Две камеры · 4–10–4–10–4',frame=2)
    s.frame_set(1)
    s.world.node_tree.nodes.get('Background').inputs['Color'].default_value=(.76,.82,.86,1)
    s.world.node_tree.nodes.get('Background').inputs['Strength'].default_value=.32
    s.camera.data.clip_start=.01
checks=[]
for frame in (2,1):
    scene.frame_set(frame)
    bpy.context.view_layer.update()
    visible=[o for o in sheets if not o.hide_render]
    assert len(visible)==frame+1
    for a,b,ch in zip(visible,visible[1:],voids):
        for sheet,sgn in ((a,-1),(b,1)):
            inner=sheet.location.y-sgn*T/2
            for part in ('seal','bead'):
                z=max(js[part]['v'][2::3])+(bondOffset if part=='bead' else 0)
                contact=ch.location.y+sgn*z*ch.scale.y
                assert abs(inner-contact)<1e-6,(frame,part,contact,inner)
    thickness=round((visible[-1].location.y-visible[0].location.y+T)/mm,3)
    assert thickness==(24 if frame==1 else 32)
    checks.append(dict(panes=len(visible),mm=thickness,contact=True))
bpy.ops.object.select_all(action='DESELECT')
bpy.context.view_layer.objects.active=rig
rig.select_set(True)
for name,color,power in [('Софтбокс',(1,.90,.76),560),('Контровой',(.82,.93,1),1020),('Линия',(1,.99,.96),190)]:
    lamp=bpy.data.objects[name].data
    lamp.color=color;lamp.energy=power
for mesh in list(bpy.data.meshes):
    if mesh.users==0:bpy.data.meshes.remove(mesh)
payload=json.dumps(js,separators=(',',':'))
(base/'source/geometry.json').write_text(payload)
(base/'assets/js/unit.js').write_text('window.UNIT='+payload+';')
bpy.ops.wm.save_as_mainfile(filepath=str(base/'source/Glass-House.blend'),compress=True)
result={'samples':checks,'triangles':{k:len(js[k]['i'])//3 for k in ['plate','spacer','bead','seal']},
        'scenes':[s.name for s in bpy.data.scenes],'bytes':len(payload),'objects':len(scene.objects)}
