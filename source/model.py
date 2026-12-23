"""Generate the optical assembly, two camera rigs, and low-poly web geometry in Blender."""
import bpy, math, mathutils, json, os
from mathutils import Vector
from pathlib import Path
from math import radians
root=Path.cwd()
bpy.context.preferences.filepaths.save_version=0
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
scene=bpy.context.scene
scene.name='Glass House | 1512 × 945'
scene.render.engine='CYCLES'
scene.cycles.samples=48
scene.cycles.use_denoising=True
scene.cycles.transmission_bounces=12
scene.cycles.max_bounces=18
scene.render.resolution_percentage=100
scene.render.resolution_x=1512
scene.render.resolution_y=945
scene.world.color=(0.50,0.65,0.78)
scene.world.use_nodes=True
scene.world.node_tree.nodes.get('Background').inputs[0].default_value=(0.52,0.71,0.95,1)
def make_mat(name,col,metal,rough,t=0):
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    m.diffuse_color=(*col,1-.75*t)
    mat=m.node_tree.nodes.get('Principled BSDF')
    mat.inputs['Base Color'].default_value=(*col,1)
    mat.inputs['Metallic'].default_value=metal
    mat.inputs['Roughness'].default_value=rough
    mat.inputs['Transmission Weight'].default_value=t
    mat.inputs['IOR'].default_value=1.52
    return m
glass=make_mat('Полированное стекло',(0.89,0.987,1),0,.017,1)
edge=make_mat('Торец',(0.31,0.86,0.78),.18,.065,.66)
spacer=make_mat('Дистанционная рамка',(0.54,.59,.63),.92,.31)
seal=make_mat('Герметик',(.016,.023,.032),.11,.34)
def group(name):
    obj=bpy.data.objects.new(name,None)
    scene.collection.objects.link(obj)
    return obj
rig=group('Стеклопакет')
def bevel(obj,width,segments):
    mod=obj.modifiers.new('Радиус полировки','BEVEL')
    mod.width=width
    mod.segments=segments
    mod.limit_method='ANGLE'
    bpy.context.view_layer.objects.active=obj
    bpy.ops.object.modifier_apply(modifier=mod.name)
def box(name,w,d,h,mat,parent,bevel_size):
    bpy.ops.mesh.primitive_cube_add(size=1)
    obj=bpy.context.object
    obj.name=name
    obj.dimensions=(w,d,h)
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    obj.data.materials.append(mat)
    if mat==glass:
        obj.data.materials.append(edge)
        for f in obj.data.polygons:
            if abs(f.normal.y)<.8:f.material_index=1
    bevel(obj,bevel_size,3)
    obj.parent=parent
    return obj
def frame(name,outer,inner,depth,mat,parent):
    verts=[]; faces=[]
    for a,y in [(outer,-depth/2),(inner,-depth/2),(inner,depth/2),(outer,depth/2)]:
        w,h=W/2-a,H/2-a
        verts.extend([(-w,y,-h),(w,y,-h),(w,y,h),(-w,y,h)])
    for k in range(4):
        for i in range(4):
            j=(i+1)%4; nxt=(k+1)%4
            faces.append((4*k+i,4*k+j,4*nxt+j,4*nxt+i))
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(verts,[],faces)
    mesh.update()
    obj=bpy.data.objects.new(name,mesh)
    scene.collection.objects.link(obj)
    obj.data.materials.append(mat)
    obj.parent=parent
    bevel(obj,.0022,2)
    return obj
W,H,T=1.72,2.18,.034
panes=[]
for i in range(3):
    pane=box('Лист %d'%(i+1),W,T,H,glass,rig,.0045)
    panes.append(pane)
    for frame_no,dist in [(1,.55),(54,.81),(110,.14),(166,.47),(220,.14),(276,.53)]:
        pane.location.y=(i-1)*dist
        pane.keyframe_insert(data_path='location',frame=frame_no)
for i in range(2):
    space=group('Камера %d'%(i+1))
    space.parent=rig
    rail=frame('Алюминий %d'%(i+1),.033,.061,.099,spacer,space)
    rim=frame('Уплотнение %d'%(i+1),.009,.033,.106,seal,space)
    for f,d,s in [(1,.55,0),(54,.81,1),(110,.14,1),(166,.47,0),(220,.14,1),(276,.53,0)]:
        space.location.y=(i-.5)*d
        space.scale=(s,s,s)
        space.keyframe_insert(data_path='location',frame=f)
        space.keyframe_insert(data_path='scale',frame=f)
for f,rx,ry,rz in [(1,-12,6,-41),(54,14,-4,52),(110,-10,5,-36),(166,4,-43,68),(220,13,-4,36),(276,0,0,-38)]:
    rig.rotation_euler=tuple(map(radians,(rx,ry,rz)))
    rig.keyframe_insert(data_path='rotation_euler',frame=f)
scene.frame_end=276
scene.frame_set(1)
def camera(name,dist,lens,shiftx,shifty):
    bpy.ops.object.camera_add(location=(0,-dist,0),rotation=(math.pi/2,0,0))
    c=bpy.context.object
    c.name=name
    c.data.lens=lens
    c.data.sensor_fit='VERTICAL'
    c.data.sensor_height=24
    c.data.shift_x=shiftx
    c.data.shift_y=shifty
    return c
cam=camera('Побережье | Desktop',7.4,39,-.345,0)
mobile=camera('Побережье | Mobile',9.75,35,0,.15)
scene.camera=cam
for name,pos,energy,size,color in [('Софтбокс',(-3,-3,5),700,4,(1,.96,.90)),('Контровой',(3,3,2),1050,3,(.76,.94,1)),('Линия',(0,1,-3),210,2,(.66,.86,1))]:
    bpy.ops.object.light_add(type='AREA',location=pos)
    a=bpy.context.object
    a.name=name
    a.data.energy=energy
    a.data.color=color
    a.data.shape='RECTANGLE'
    a.data.size=size
    a.data.size_y=size/4
    a.rotation_euler=(-Vector(pos)).to_track_quat('-Z','Y').to_euler()
mobile_scene=scene.copy()
mobile_scene.name='Glass House | Mobile 393 × 852'
mobile_scene.render.resolution_x=393
mobile_scene.render.resolution_y=852
mobile_scene.camera=mobile
def geo(obj):
    m=obj.data
    m.calc_loop_triangles()
    allv,alln,indices,unique=[],[],[],{}
    def coords(v):return [round(x,6) for x in (v.x,v.z,-v.y)]
    for tri in m.loop_triangles:
        for i in tri.vertices:
            key=(i,tuple(coords(tri.normal)))
            if key not in unique:
                unique[key]=len(allv)//3
                allv.extend(coords(m.vertices[i].co))
                alln.extend(coords(tri.normal))
            indices.append(unique[key])
    return {'v':allv,'n':alln,'i':indices}
def c_settings(c):
    return {'fov':round(math.degrees(c.data.angle_y),5),'distance':abs(c.location.y),'shift':[c.data.shift_x,c.data.shift_y]}
js={'plate':geo(panes[0]),'spacer':geo(rail),'seal':geo(rim),'desktop':c_settings(cam),'mobile':c_settings(mobile),'size':[W,H,T]}
(root/'source/geometry.json').write_text(json.dumps(js,separators=(',',':')))
bpy.ops.object.select_all(action='DESELECT')
rig.select_set(True)
bpy.context.view_layer.objects.active=rig
bpy.ops.wm.save_as_mainfile(filepath=str(root/'source/Glass-House.blend'),compress=True)
result={'scene':bpy.context.scene.name,'cameras':[js['desktop'],js['mobile']],'triangles':{k:len(js[k]['i'])//3 for k in ['plate','spacer','seal']},'file':bpy.data.filepath}
