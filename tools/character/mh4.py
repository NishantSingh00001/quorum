import sys, random, pickle; sys.path.insert(0,'/tmp/bl')
import bpy
from mathutils import Vector as V
random.seed(2)
bpy.ops.wm.open_mainfile(filepath='/tmp/bl/mh_dressed.blend')
PV=int(__import__('os').environ.get('PV','0'))
arm=bpy.data.objects['Armature']; P=pickle.load(open('/tmp/bl/parts.pkl','rb'))
BASE={'skin':(0.78,0.58,0.44),'inner':(0.88,0.86,0.80),'hair':(0.06,0.05,0.05),'hat':(0.80,0.62,0.28),'cape':(0.80,0.62,0.28),'hatRing':(0.55,0.40,0.18),'robe':(0.075,0.09,0.17),'dark':(0.11,0.12,0.15),'accent':(0.62,0.10,0.09),'sole':(0.82,0.78,0.66),'saya':(0.45,0.07,0.06),'tsuka':(0.08,0.07,0.08),'gold':(0.78,0.60,0.20)}
TINT=('skin','hair','robe','accent','hat','cape')
def paint(o,g):
    me=o.data
    for a in list(me.color_attributes): me.color_attributes.remove(a)
    ca=me.color_attributes.new('Col','FLOAT_COLOR','CORNER')
    base=BASE.get(g) or BASE.get(g[:-1])
    col=(1,1,1) if (g in TINT and not PV) else base
    for pl in me.polygons:
        n=pl.normal; k=1.0 if g=='skin' else (0.88+0.12*max(0,n.z)+random.uniform(-0.03,0.03))
        c=pl.center
        for li in pl.loop_indices:
            if g=='robe': k=0.88+0.12*max(0,me.vertices[me.loops[li].vertex_index].normal.z)
            cc=col
            if g=='skin':
                # lips and cheeks: tint reddish near mouth/cheeks front of head
                v=me.vertices[me.loops[li].vertex_index].co
                if 1.50<v.z<1.75 and v.y<-0.04:
                    d=((v.x)**2+((v.z-1.575)*1.3)**2)**0.5
                    if d<0.022 and 1.560<v.z<1.592: cc=(1.0,0.82,0.78)
                    elif abs(abs(v.x)-0.055)<0.025 and 1.58<v.z<1.63: cc=(1.0,0.90,0.88)
            elif g=='inner' and False: pass
            ca.data[li].color=(cc[0]*k,cc[1]*k,cc[2]*k,1)
        pl.use_smooth=(g in('skin','robe'))
out=[]
for g,names in P.items():
    objs=[bpy.data.objects[n] for n in names]
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active=objs[0]
    if len(objs)>1: bpy.ops.object.join()
    o=bpy.context.active_object; o.name=g; o.data.name=g
    for m in list(o.modifiers): o.modifiers.remove(m)
    paint(o,g)
    o.parent=arm; md=o.modifiers.new('Arm','ARMATURE'); md.object=arm
    # clean: keep only the 17 vertex groups, drop zero
    out.append(o)
bpy.ops.object.select_all(action='DESELECT')
for o in out+[arm]: o.select_set(True)
bpy.context.view_layer.objects.active=arm
fn='/tmp/bl/mh_pv.glb' if PV else '/tmp/bl/human.glb'
bpy.ops.export_scene.gltf(filepath=fn,export_format='GLB',use_selection=True,export_attributes=False,export_texcoords=False,export_normals=True,export_vertex_color='ACTIVE',export_materials='NONE',export_skins=True,export_animations=False,export_apply=False)
print('tris',sum(len(o.data.polygons) for o in out),[o.name for o in out])
