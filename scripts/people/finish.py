# Finishes a figure: one texture and one mesh, the hood, and the movements moved over from Quaternius' rig. Run by make.sh.
import bpy,sys,os,math,json,glob
import numpy as np
from mathutils import Vector,Matrix,Quaternion
D=os.environ['PEOPLE_WORK']; A=D+'/assets/sys'
cfg=json.loads(sys.argv[sys.argv.index('--')+1]); bpy.ops.wm.open_mainfile(filepath=f'{D}/{cfg["name"]}.blend')
O=bpy.data.objects; body=O['Human']; rig=[o for o in O if o.type=='ARMATURE'][0]
W=H=2048; SZ=cfg.get('atlas',2048); atlas=np.zeros((H,W,4),np.float32)
def load(p):
    im=bpy.data.images.load(p,check_existing=True); w,h=im.size; a=np.array(im.pixels[:],np.float32).reshape(h,w,4); return a
def fit(a,w,h):
    H0,W0=a.shape[:2]; ys=(np.arange(h*2)+.5)*H0/(h*2); xs=(np.arange(w*2)+.5)*W0/(w*2)
    b=a[ys.astype(int)][:,xs.astype(int)]; return b.reshape(h,2,w,2,4).mean((1,3))
def place(objs_faces,img,rect,crop=None):
    x,y,w,h=rect; cx0,cy0,cx1,cy1=crop or (0,0,1,1); ih,iw=img.shape[:2]
    sub=img[max(0,int(cy0*ih)):int(math.ceil(cy1*ih)),max(0,int(cx0*iw)):int(math.ceil(cx1*iw))]
    atlas[y:y+h,x:x+w]=fit(sub,w,h)
    for me,faces in objs_faces:
        uv=me.uv_layers.active.data
        for f in faces:
            for li in me.polygons[f].loop_indices:
                u,v=uv[li].uv; uv[li].uv=((x+1+(u-cx0)/(cx1-cx0)*(w-2))/W,(y+1+(v-cy0)/(cy1-cy0)*(h-2))/H)
def obj(n): return O['Human.'+n]
def bounds(me,faces):
    uv=me.uv_layers.active.data; p=np.array([uv[l].uv[:] for f in faces for l in me.polygons[f].loop_indices]); return p[:,0].min()-.004,p[:,1].min()-.004,p[:,0].max()+.004,p[:,1].max()+.004
def png(d,suf): return [x for x in glob.glob(f'{A}/{d}/*.png') if x.endswith(suf)][0]
suit=load(png('clothes/'+cfg['suit'],'_diffuse.png')); aof=glob.glob(f"{A}/clothes/{cfg['suit']}/*_ao.png"); ao=load(aof[0]) if aof else np.ones_like(suit); ao=fit(ao,suit.shape[1],suit.shape[0]) if ao.shape!=suit.shape else ao
suit[...,:3]*=(.35+.65*ao[...,:1]); blue=(suit[...,2]>suit[...,0]*1.12)[...,None]
suit[...,:3]=np.where(blue,suit[...,:3]*np.array(cfg.get('legs',[1,1,1]),np.float32),suit[...,:3]*np.array(cfg.get('suitTint',[1,1,1]),np.float32)); suit=np.clip(suit,0,1)
allf=lambda o:[(o.data,range(len(o.data.polygons)))]
place(allf(obj(cfg['suit'])),suit,(0,0,1024,1024))
sk=load(glob.glob(f'{A}/skins/{cfg["skin"]}/*diffuse*.png')[0]); sk[...,3]=1
neck=(rig.matrix_world@rig.data.bones['neck_01'].head_local).z-.12
me=body.data; zs=[(body.matrix_world@p.center).z for p in me.polygons]; hx=[abs(p.center.x) for p in me.polygons]
head=[i for i,z in enumerate(zs) if z>neck and hx[i]<.25]; rest=[i for i in range(len(zs)) if i not in set(head)]
print('head',len(head),bounds(me,head),'rest',len(rest))
place([(me,head)],sk,(1024,0,1024,1024),bounds(me,head)); 
if rest: place([(me,rest)],sk,(1024,1024,512,512),bounds(me,rest))
place(allf(obj(cfg['shoes'])),load(png('clothes/'+cfg['shoes'],'_diffuse.png')),(0,1024,512,512))
hair=load(png('hair/'+cfg['hair'],'_diffuse.png')); hair[...,:3]*=np.array(cfg.get('hairTint',[1,1,1]),np.float32); place(allf(obj(cfg['hair'])),hair,(512,1024,512,512))
place(allf(obj(cfg['brows'])),load(f'{A}/eyebrows/{cfg["brows"]}/{cfg["brows"]}.png'),(1536,1024,512,256))
e=load(f'{A}/eyes/materials/{cfg.get("eyes","blue")}_eye.png'); e[...,3]=1; place(allf(obj('low-poly')),e,(1536,1280,256,256))
if cfg.get('hat'): place(allf(obj(cfg['hat'])),load(png('clothes/'+cfg['hat'],'.png')),(0,1536,512,512))
if SZ<W: k=W//SZ; atlas=atlas.reshape(SZ,k,SZ,k,4).mean((1,3))
im=bpy.data.images.new('atlas',SZ,SZ,alpha=True); im.pixels.foreach_set(np.clip(atlas,0,1).ravel()); im.filepath_raw=f'{D}/{cfg["name"]}-atlas.png'; im.file_format='PNG'; im.save(); im.pack()
mat=bpy.data.materials.new(cfg['name']); mat.use_nodes=True; nt=mat.node_tree; bs=[n for n in nt.nodes if n.type=='BSDF_PRINCIPLED'][0]; t=nt.nodes.new('ShaderNodeTexImage'); t.image=im; nt.links.new(t.outputs[0],bs.inputs['Base Color']); r=nt.nodes.new('ShaderNodeMath'); r.operation='GREATER_THAN'; r.inputs[1].default_value=.5; nt.links.new(t.outputs[1],r.inputs[0]); nt.links.new(r.outputs[0],bs.inputs['Alpha']); bs.inputs['Roughness'].default_value=.85
if cfg.get('hood'):
    import bmesh
    hv=[body.matrix_world@me.vertices[v].co for i in head for v in me.polygons[i].vertices]; top=max(v.z for v in hv); hh=[v for v in hv if v.z>top-.22]
    cx=0; cy=sum(v.y for v in hh)/len(hh); ry=(max(v.y for v in hh)-min(v.y for v in hh))/2+.035; rx=max(abs(v.x) for v in hh)+.035
    cy=(max(v.y for v in hh)+min(v.y for v in hh))/2+.012; cz=top-.125
    bm=bmesh.new(); bmesh.ops.create_uvsphere(bm,u_segments=22,v_segments=16,radius=1); kill=[]
    for f in bm.faces:
        c=f.calc_center_median()
        if (c.y<-.62 and -.95<c.z<.62) or c.z<-.93: kill.append(f)
    bmesh.ops.delete(bm,geom=kill,context='FACES')
    for v in bm.verts:
        x,y,z=v.co; low=max(0,-z)
        v.co=(cx+x*rx*(1+.25*low),cy+y*ry*(1+.1*low)+.03*max(0,y)*max(0,z)*2,cz+z*(.165 if z>0 else .20))
    hm=bpy.data.meshes.new('hood'); 
    uvl=bm.loops.layers.uv.new('UV')
    for f in bm.faces:
        for l in f.loops: l[uvl].uv=(.10+l.vert.co.x*.05,.10+l.vert.co.z*.0+.02*l.vert.co.y)
    bm.to_mesh(hm); bm.free(); ho=bpy.data.objects.new('Human.hood',hm); sc0=bpy.context.scene.collection; sc0.objects.link(ho)
    # the coat's own cloth: the texel most of the coat has
    suitob=obj(cfg['suit']); up=[p for p in suitob.data.polygons if (suitob.matrix_world@p.center).z>neck-.30 and (suitob.matrix_world@p.center).y>.05]
    p0=up[len(up)//2]; u0=suitob.data.uv_layers.active.data[p0.loop_indices[0]].uv
    for l in hm.uv_layers.active.data: l.uv=(u0[0]+(l.uv[0]-.10)*.6,u0[1]+(l.uv[1]-.10)*.6)
    vg=ho.vertex_groups.new(name='head'); vg.add(range(len(hm.vertices)),1,'REPLACE'); ho.parent=rig; m=ho.modifiers.new('Armature','ARMATURE'); m.object=rig
ms=[o for o in O if o.type=='MESH']
for o in ms:
    o.data.materials.clear(); o.data.materials.append(mat); o.data.uv_layers.active.name='UV'
    for l in [l for l in o.data.uv_layers if l!=o.data.uv_layers.active]: o.data.uv_layers.remove(l)
    r={'Human.hood':1/cfg.get('lod',1),'Human':cfg.get('dBody',.4),'Human.'+cfg['shoes']:.35,'Human.'+cfg['hair']:.8}.get(o.name,.85)
    bpy.context.view_layer.objects.active=o; m=o.modifiers.new('d','DECIMATE'); m.ratio=r*cfg.get('lod',1)
    while o.modifiers[0]!=m: bpy.ops.object.modifier_move_up(modifier='d')
    bpy.ops.object.modifier_apply(modifier='d')
for x in list(bpy.context.selected_objects): x.select_set(False)
for o in ms:o.select_set(True)
bpy.context.view_layer.objects.active=body; bpy.ops.object.join()
bpy.ops.object.shade_smooth()
names={b.name for b in rig.data.bones}
for g in list(body.vertex_groups):
    if g.name not in names: body.vertex_groups.remove(g)
bpy.ops.object.vertex_group_limit_total(group_select_mode='ALL',limit=4); bpy.ops.object.vertex_group_normalize_all(group_select_mode='ALL',lock_active=False)
body.data.calc_loop_triangles(); print('TRIS',len(body.data.loop_triangles),'verts',len(body.data.vertices))
# --- movements
bpy.ops.import_scene.gltf(filepath=glob.glob(D+'/ual/*/Godot/*.glb')[0]); src=[o for o in O if o.type=='ARMATURE' and o!=rig][0]
PAIR={'pelvis':'DEF-hips','spine_01':'DEF-spine.001','spine_02':'DEF-spine.002','spine_03':'DEF-spine.003','neck_01':'DEF-neck','head':'DEF-head'}
for s,S in (('l','L'),('r','R')):
    PAIR.update({f'clavicle_{s}':f'DEF-shoulder.{S}',f'upperarm_{s}':f'DEF-upper_arm.{S}',f'lowerarm_{s}':f'DEF-forearm.{S}',f'hand_{s}':f'DEF-hand.{S}',f'thigh_{s}':f'DEF-thigh.{S}',f'calf_{s}':f'DEF-shin.{S}',f'foot_{s}':f'DEF-foot.{S}',f'ball_{s}':f'DEF-toe.{S}'})
    for f,F in (('index','f_index'),('middle','f_middle'),('ring','f_ring'),('pinky','f_pinky'),('thumb','thumb')):
        for i in '123': PAIR[f'{f}_0{i}_{s}']=f'DEF-{F}.0{i}.{S}'
rw=rig.matrix_world.to_quaternion(); sw=src.matrix_world.to_quaternion()
def hd(o,n): return o.matrix_world@o.data.bones[n].head_local
NEXT={}
for s in 'lr':
    NEXT.update({f'clavicle_{s}':f'upperarm_{s}',f'upperarm_{s}':f'lowerarm_{s}',f'lowerarm_{s}':f'hand_{s}',f'hand_{s}':f'middle_01_{s}',f'thigh_{s}':f'calf_{s}',f'calf_{s}':f'foot_{s}'})
    for f in('index','middle','ring','pinky','thumb'):
        for i in '12': NEXT[f'{f}_0{i}_{s}']=f'{f}_0{int(i)+1}_{s}'
        NEXT[f'{f}_03_{s}']=None
off={}
for b in rig.data.bones:
    if b.name not in PAIR: continue
    tr=rw@b.matrix_local.to_quaternion(); sr=sw@src.data.bones[PAIR[b.name]].matrix_local.to_quaternion(); al=Quaternion()
    if b.name in NEXT:
        n=NEXT[b.name]
        if n is None: al=off_al
        else:
            td=(hd(rig,n)-hd(rig,b.name)).normalized(); sd=(hd(src,PAIR[n])-hd(src,PAIR[b.name])).normalized(); al=td.rotation_difference(sd)
            if b.name.startswith(('hand','index','middle','ring','pinky')) or b.name.startswith(('upperarm','lowerarm')):
                # the palm's plane, not only the finger's line
                s=b.name[-1]; side=lambda o,m:(hd(o,m(f'index_01_{s}'))-hd(o,m(f'pinky_01_{s}'))).normalized()
                ts=al@side(rig,lambda x:x); ss=side(src,lambda x:PAIR[x]); ts=(ts-sd*ts.dot(sd)).normalized(); ss=(ss-sd*ss.dot(sd)).normalized(); al=ts.rotation_difference(ss)@al if ts.dot(ss)>-.99 else al
    off_al=al; off[b.name]=sr.inverted()@al@tr
leg=lambda o,f:sum((hd(o,f(a))-hd(o,f(b))).length for a,b in(('thigh_l','calf_l'),('calf_l','foot_l')))
k=leg(rig,lambda x:x)/leg(src,lambda x:PAIR[x]); hip0=hd(src,'DEF-hips'); thip=hd(rig,'pelvis'); print('scale',k)
CL={'Idle_Loop':'idle','Walk_Loop':'walk','Jog_Fwd_Loop':'jog','Sprint_Loop':'sprint','Crouch_Idle_Loop':'hide','Crouch_Fwd_Loop':'sneak','Hit_Chest':'hit','Death01':'fall','Punch_Cross':'punch','PickUp_Table':'pick','Driving_Loop':'drive','Idle_Talking_Loop':'talk'}
if cfg.get('clips'): CL={a:b for a,b in CL.items() if b in cfg['clips']}
sc=bpy.context.scene; sc.render.fps=30; rig.animation_data_create(); order=[b.name for b in rig.data.bones]
if src.animation_data is None: src.animation_data_create()
for t in list(src.animation_data.nla_tracks): src.animation_data.nla_tracks.remove(t)
for sn,tn in CL.items():
    act=[a for a in bpy.data.actions if a.name==sn or a.name.startswith(sn+'_')][0]; src.animation_data.action=act
    if act.slots: src.animation_data.action_slot=act.slots[0]
    f0,f1=[int(round(x)) for x in act.frame_range]; na=bpy.data.actions.new(tn); na.use_fake_user=True; rig.animation_data.action=na; step=2; low=9
    for f in list(range(f0,f1,step))+[f1]:
        sc.frame_set(f); bpy.context.view_layer.update(); w={}
        for n in order:
            pb=rig.pose.bones[n]; par=pb.parent; pr=w[par.name] if par else rw; rest=pb.bone.matrix_local.to_quaternion(); prest=par.bone.matrix_local.to_quaternion() if par else Quaternion()
            base=pr@prest.inverted()@rest if par else rw@rest
            tgt=(src.matrix_world@src.pose.bones[PAIR[n]].matrix).to_quaternion()@off[n] if n in PAIR else base
            w[n]=tgt; pb.rotation_mode='QUATERNION'; q=base.inverted()@tgt; p=pb.rotation_quaternion
            if f>f0 and p.dot(q)<0:q.negate()
            pb.rotation_quaternion=q; pb.keyframe_insert('rotation_quaternion',frame=(f-f0))
            if n=='pelvis':
                h=(src.matrix_world@src.pose.bones['DEF-hips'].matrix).translation; d=(h-hip0)*k
                pb.location=(rw@rest).inverted()@d; pb.keyframe_insert('location',frame=(f-f0))
    print(tn,f1-f0,'frames')
# hands on the bars
for o in list(O):
    if o not in (body,rig): bpy.data.objects.remove(o,do_unlink=True)
for a in list(bpy.data.actions):
    if a.name not in CL.values(): bpy.data.actions.remove(a)
rig.animation_data.action=None
for a in bpy.data.actions:
    t=rig.animation_data.nla_tracks.new(); t.name=a.name; t.strips.new(a.name,0,a)
bpy.ops.wm.save_as_mainfile(filepath=f'{D}/{cfg["name"]}-klar.blend')
bpy.ops.export_scene.gltf(filepath=os.environ['PEOPLE_OUT']+f'/{cfg["name"]}.glb',export_format='GLB',export_animations=True,export_animation_mode='NLA_TRACKS',export_image_format='WEBP',export_image_quality=82,export_tangents=False,export_yup=True,export_optimize_animation_size=True,export_force_sampling=False,export_morph=False)
print('SIZE',os.path.getsize(os.environ['PEOPLE_OUT']+f'/{cfg["name"]}.glb'))
