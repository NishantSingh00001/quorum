import sys, random, math; sys.path.insert(0,'/tmp/bl')
import bpy, bmesh
from mathutils import Vector as V, Matrix
random.seed(4)
bpy.ops.wm.open_mainfile(filepath='/tmp/bl/mh_rig.blend')
body=bpy.data.objects['Body']; arm=bpy.data.objects['Armature']
import pickle; LM={k:V(v) for k,v in pickle.load(open('/tmp/bl/lm.pkl','rb')).items()}
PARTS={}
def reg(g,o):
    o.name=g+'_'+str(len(PARTS.get(g,[]))); PARTS.setdefault(g,[]).append(o)
def shell(keep, disp, grp, hemcut=None):
    """duplicate body, keep faces where keep(centroid)->True, move verts by disp(vertex,normal)->vector"""
    o=body.copy(); o.data=body.data.copy(); bpy.context.scene.collection.objects.link(o)
    for m in list(o.modifiers): o.modifiers.remove(m)
    bm=bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table()
    dele=[f for f in bm.faces if not keep(f.calc_center_median())]
    bmesh.ops.delete(bm,geom=dele,context='FACES')
    bm.verts.ensure_lookup_table()
    for v in bm.verts: v.normal_update() if hasattr(v,'normal_update') else None
    nv=[(v, v.co.copy(), v.normal.copy()) for v in bm.verts]
    for v,c,n in nv: v.co=c+disp(c,n)
    bm.to_mesh(o.data); bm.free()
    o.parent=None; reg(grp,o); return o
def sm(x,a,b):
    t=max(0,min(1,(x-a)/(b-a))); return t*t*(3-2*t)
def lerp(a,b,t): return a+(b-a)*t
# arm axis helper
def seg_t(p,a,b):
    ab=b-a; return max(0,min(1,(p-a).dot(ab)/ab.dot(ab)))
def arm_axis(c,sd):
    s,e,w=LM['sh'+sd],LM['el'+sd],LM['wr'+sd]
    return (s,e,w)
# ---- robe: torso + sleeves
def robe_keep(c):
    if c.z>1.50: return False
    if abs(c.x)>0.19 and c.z<1.45 and c.z>0.7 and abs(c.x)<0.25 and False: return False
    # torso zone
    if abs(c.x)<0.19 and 0.80<c.z<1.50: return True
    # arms: x beyond shoulder, to wrist
    if abs(c.x)>=0.17 and abs(c.x)<=0.50 and c.z>0.98: return True
    return False
def robe_disp(c,n):
    ax=abs(c.x)
    if ax<0.17 or c.z<1.0 and ax<0.2:
        k=0.014+0.01*sm(1.2-c.z,0,0.4)   # torso, slight flare to hem
        return n*k
    # sleeve: distance along arm
    sd='L' if c.x>0 else 'R'; s,e,w=arm_axis(c,sd)
    t=seg_t(c,s,e) if (c-e).dot(w-e)<0 else 1+seg_t(c,e,w)
    k=0.014+0.03*sm(t,0.3,1.6)    # wide sleeve toward wrist
    return n*k+V((0,0,-0.03*sm(t,0.8,2)))
robe=shell(robe_keep,robe_disp,'robe')
# ---- hakama: wide trousers hip to just above ankle
HEM=0.30
def hk_keep(c): return HEM-0.02<c.z<0.98 and c.z>HEM-0.02
def hk_disp(c,n):
    sd='L' if c.x>=0 else 'R'; ax=LM['hip'+sd]; kn=LM['kn'+sd]; an=LM['an'+sd]
    axis=V((lerp(ax.x,an.x,(ax.z-c.z)/(ax.z-an.z)),0.0,0))
    r=V((c.x-axis.x,c.y-0.0,0)); L=r.length or 1; r/=L
    t=max(0,min(1,(0.98-c.z)/(0.98-HEM)))
    out=0.02+0.075*sm(t,0.05,1.0)
    # inner thigh: push toward outside more to avoid crossing
    return V((r.x*out,r.y*out*0.9,0))+n*0.0
hak=shell(hk_keep,hk_disp,'robe')
# jagged hem: lower verts of hakama with sawtooth
me=hak.data
for v in me.vertices:
    if v.co.z<HEM+0.04:
        j=(math.sin(v.co.x*60+v.co.y*45)*0.5+0.5)*0.045
        v.co.z-=j*(1-(v.co.z-HEM)/0.04 if v.co.z>HEM else 1)
# ---- wrist guards (dark) and red bands
def wg_keep(c):
    return abs(c.x)>0.38 and c.z<1.20 and c.z>0.95 and False
def guard(sd):
    s,e,w=arm_axis(None,sd); 
    def keep(c):
        if (c.x>0)!=(sd=='L'): return False
        t=seg_t(c,e,w); return 0.45<t<1.0 and abs(c.x)>0.3 and c.z>0.98
    return shell(keep,lambda c,n:n*0.026,'dark')
def band(sd):
    s,e,w=arm_axis(None,sd)
    def keep(c):
        if (c.x>0)!=(sd=='L'): return False
        t=seg_t(c,e,w); return (0.38<t<0.5 or 0.93<t<1.0) and abs(c.x)>0.3 and c.z>0.98
    return shell(keep,lambda c,n:n*0.031,'accent')
for sd in 'LR': guard(sd); band(sd)
# ---- leg wraps (dark) + sandal sole
def wraps(c): return 0.07<c.z<HEM+0.03
shell(wraps,lambda c,n:n*0.012,'dark')
def sole(c): return c.z<0.045 and abs(c.x)>0.05
sl=shell(sole,lambda c,n:n*0.012+V((0,0,-0.004)),'sole')
# ---- hair: cap shell + back
def hair_keep(c): return c.z>1.66 and True
def hair_disp(c,n):
    k=0.010+0.012*sm(c.y,-0.02,0.12)+0.01*sm(c.z,1.7,1.76)*0
    return n*k
shell(lambda c:c.z>1.655 and (c.y>-0.03 or c.z>1.70),hair_disp,'hair')
# ---- primitive helpers
def mk(name,grp,bmfunc,w):
    me=bpy.data.meshes.new(name); bm=bmesh.new(); bmfunc(bm)
    if grp in ('hat','hatRing','cape','accent'):
        fs=list(bm.faces); bmesh.ops.reverse_faces(bm,faces=fs); import copy
        # double side: duplicate reversed
        dup=bmesh.ops.duplicate(bm,geom=fs)['geom']; bmesh.ops.reverse_faces(bm,faces=[f for f in dup if isinstance(f,bmesh.types.BMFace)])
    bm.to_mesh(me); bm.free()
    o=bpy.data.objects.new(name,me); bpy.context.scene.collection.objects.link(o)
    for g,(bn) in [(w,w)]: pass
    o.vertex_groups.new(name=w).add(list(range(len(me.vertices))),1.0,'REPLACE')
    reg(grp,o); return o
def cone_ring(bm,c,r0,r1,h0,h1,n,jag=0,close=True):
    top=[];bot=[]
    for i in range(n):
        a=i/n*math.tau; j=jag*(math.sin(i*5.0)*0.5+0.5)
        top.append(bm.verts.new((c.x+math.cos(a)*r0,c.y+math.sin(a)*r0,c.z+h0)))
        bot.append(bm.verts.new((c.x+math.cos(a)*r1,c.y+math.sin(a)*r1,c.z+h1-j)))
    for i in range(n): bm.faces.new((top[i],top[(i+1)%n],bot[(i+1)%n],bot[i]))
    return top,bot
# hat: wide cone
hc=V((0,LM['headh'].y+0.0,1.70))
def hat_f(bm):
    n=40
    apex=bm.verts.new((0,hc.y-0.005,1.83))
    ring=[bm.verts.new((math.cos(i/n*math.tau)*0.40,hc.y-0.005+math.sin(i/n*math.tau)*0.40,1.645+0.012*math.sin(i*3.0))) for i in range(n)]
    inner=[bm.verts.new((math.cos(i/n*math.tau)*0.10,hc.y-0.005+math.sin(i/n*math.tau)*0.10,1.745)) for i in range(n)]
    for i in range(n):
        bm.faces.new((apex,ring[(i+1)%n],ring[i]))
    return
mk('hat','hat',hat_f,'Head')
def hatring_f(bm):
    n=40
    top,bot=cone_ring(bm,V((0,hc.y-0.005,0)),0.405,0.405,1.645,1.635,n)
mk('hatRing','hatRing',hatring_f,'Head')
# cape: shoulder poncho, frayed
def cape_f(bm):
    n=36
    for k,(r0,z0,r1,z1,jg) in enumerate([(0.13,1.50,0.215,1.43,0.0),(0.215,1.43,0.285,1.335,0.04),(0.24,1.39,0.31,1.27,0.06)]):
        cone_ring(bm,V((0,0.0,0)),r0,r1,z0,z1,n,jag=jg)
mk('cape','cape',cape_f,'Chest')
# scarf ring + tails
def scarf_f(bm):
    cone_ring(bm,V((0,-0.015,0)),0.072,0.088,1.52,1.45,14)
    for x in (-0.03,0.04):
        z0=1.45;L=0.34
        a=[bm.verts.new((x-0.025,-0.095,z0)),bm.verts.new((x+0.025,-0.095,z0)),bm.verts.new((x+0.03,-0.115,z0-L)),bm.verts.new((x-0.03,-0.115,z0-L-0.03))]
        bm.faces.new(a)
    b=[bm.verts.new((-0.03,0.095,1.46)),bm.verts.new((0.03,0.095,1.46)),bm.verts.new((0.04,0.14,1.1)),bm.verts.new((-0.04,0.14,1.08))]
    bm.faces.new(b)
mk('accent','accent',scarf_f,'Chest')
# sash with knot and tails
def sash_f(bm):
    cone_ring(bm,V((0,0.045,0)),0.165,0.168,1.04,0.95,18)
    for x in (-0.05,0.04):
        a=[bm.verts.new((x-0.03,-0.19,0.99)),bm.verts.new((x+0.03,-0.19,0.99)),bm.verts.new((x+0.04,-0.21,0.60)),bm.verts.new((x-0.04,-0.21,0.56))]
        bm.faces.new(a)
    bmesh.ops.create_cube(bm,size=0.08,matrix=Matrix.Translation((0.0,-0.19,0.99)))
mk('accent','accent',sash_f,'Spine')
# swords
def sword(tag,a,b,w,wt):
    d=(b-a).normalized(); L=(b-a).length
    def tube(p,q,r,n=8):
        z=(q-p); h=z.length; z.normalize()
        def f(bm):
            m=Matrix.Translation((p+q)/2)@z.to_track_quat('Z','Y').to_matrix().to_4x4()
            bmesh.ops.create_cone(bm,cap_ends=True,segments=n,radius1=r,radius2=r,depth=h,matrix=m)
        return f
    mk('saya'+tag,'saya'+tag,tube(a+d*0.28*L,b,w),'Hips')
    mk('tsuka'+tag,'tsuka'+tag,tube(a,a+d*0.27*L,w*0.8),'Hips')
    mk('gold'+tag,'gold'+tag,tube(a+d*0.27*L,a+d*0.30*L,w*1.35,10),'Hips')
sword('K',V((0.17,-0.12,1.03)),V((0.40,0.52,0.50)),0.022,0)
sword('W',V((-0.16,0.12,1.02)),V((-0.30,0.32,0.80)),0.017,0)
# eyes
def eye(sd):
    p=V((0.032*(1 if sd=='L' else -1),-0.09,1.64))
    def f(bm): bmesh.ops.create_uvsphere(bm,u_segments=12,v_segments=8,radius=0.012,matrix=Matrix.Translation(p))
    return mk('inner','inner',f,'Head')
eye('L');eye('R')
bpy.context.view_layer.update()
# skin
body.name='skin_0'; PARTS['skin']=[body]
# weights for shells: copy from body via data transfer: shells already carry groups (duplicated)
for g,ob in [(g,o) for g,l in PARTS.items() for o in l]:
    pass
pickle.dump({g:[o.name for o in l] for g,l in PARTS.items()},open('/tmp/bl/parts.pkl','wb'))
print({g:sum(len(o.data.polygons) for o in l) for g,l in PARTS.items()})
bpy.ops.wm.save_as_mainfile(filepath='/tmp/bl/mh_dressed.blend')
