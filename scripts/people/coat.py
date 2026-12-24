# Makes a raincoat of the jacket the hunter has on: buttoned up, longer, a hood with a rim and room in it, worn oilskin
# with reflecting bands. Reads and writes the finished figure, so nothing has to be downloaded: blender -b --python coat.py -- <in.glb> <out.glb>
import bpy,sys,math,os
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree
SRC,OUT=sys.argv[sys.argv.index('--')+1:][:2]
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene; sc.render.fps=30
bpy.ops.import_scene.gltf(filepath=SRC)
O=bpy.data.objects; rig=[o for o in O if o.type=='ARMATURE'][0]; body=[o for o in O if o.type=='MESH' and o.vertex_groups][0]
for o in list(O):
    if o not in (rig,body): O.remove(o,do_unlink=True)
rig.data.pose_position='REST'; bpy.context.view_layer.update()
me=body.data; mw=body.matrix_world; names=[g.name for g in body.vertex_groups]
co=np.array([mw@v.co for v in me.vertices]); uvl=me.uv_layers.active.data
W=[{names[g.group]:g.weight for g in v.groups} for v in me.vertices]
arm=np.array([sum(w for n,w in d.items() if n[:-2].startswith(('upperarm','lowerarm','hand','index','middle','ring','pinky','thumb'))) for d in W])
fuv=np.array([np.mean([uvl[l].uv[:] for l in p.loop_indices],0) for p in me.polygons]); fv=[list(p.vertices) for p in me.polygons]
im=[i for i in bpy.data.images if i.size[0]][0]; N=im.size[0]; px=np.array(im.pixels[:],np.float32).reshape(N,N,4)
suit=(fuv[:,0]<.5)&(fuv[:,1]<.5)
tex=px[np.clip((fuv[:,1]*N).astype(int),0,N-1),np.clip((fuv[:,0]*N).astype(int),0,N-1)]
hd=lambda n: rig.matrix_world@rig.data.bones[n].head_local
neck=hd('neck_01'); hip=hd('pelvis')
# --- the old hood goes: what hangs wholly on the head and is made of cloth
hood=[i for i in range(len(fv)) if suit[i] and all(W[v].get('head',0)>.98 for v in fv[i])]
gone=set(hood); print('old hood',len(hood))
jacket=[i for i in range(len(fv)) if suit[i] and i not in gone and tex[i][0]>.45 and tex[i][1]>.35 and tex[i][2]<.35]
hem=np.percentile([co[v][2] for i in jacket for v in fv[i] if arm[v]<.05],1.0); print('hem',hem,'neck',neck[:],'hip',hip[:])
trunk=[i for i in range(len(fv)) if suit[i] and i not in gone and all(arm[v]<.35 for v in fv[i])]
tree=BVHTree.FromPolygons([Vector(c) for c in co],[fv[i] for i in trunk])
tv=sorted({v for i in trunk for v in fv[i]}); kd=KDTree(len(tv)); [kd.insert(Vector(co[v]),v) for v in tv]; kd.balance()
def near(p,k=6):
    out={}
    for _,v,d in kd.find_n(Vector(p),k):
        for n,w in W[v].items():
            if not n.startswith(('upperarm','lowerarm','hand')): out[n]=out.get(n,0)+w/(d+.01)
    s=sum(out.values()) or 1; return {n:w/s for n,w in out.items()}
V=[];F=[];UV=[];WT=[]
def sheet(pts,wts,rect,wrap=False):
    """Rows of points as one sheet, laid out in a part of the picture nobody uses."""
    b=len(V); r,c=len(pts),len(pts[0]); u0,v0,u1,v1=rect
    for i in range(r):
        for j in range(c): V.append(pts[i][j]); UV.append((u0+(u1-u0)*j/(c-1),v1-(v1-v0)*i/(r-1))); WT.append(wts[i][j])
    for i in range(r-1):
        for j in range(c-1): F.append((b+i*c+j,b+(i+1)*c+j,b+(i+1)*c+j+1,b+i*c+j+1))
def smooth(a,n,axis,loop=False):
    a=np.array(a,float)
    for _ in range(n):
        if loop: a=(np.roll(a,1,axis)+2*a+np.roll(a,-1,axis))/4
        else:
            p=np.concatenate([a.take([0],axis),a,a.take([-1],axis)],axis); m=a.shape[axis]; a=(p.take(range(m),axis)+2*a+p.take(range(2,m+2),axis))/4
    return a
# --- the skirt of it, from under the pockets to the middle of the thighs
RA,RZ=49,9; top=hem+.035; low=hem-.17; cx,cy=0,hip.y+.005; ang=[2*math.pi*j/(RA-1) for j in range(RA)]
R=np.zeros((RZ,RA-1))
for i in range(RZ):
    z=top+(low-top)*i/(RZ-1)
    for j in range(RA-1):
        d=Vector((math.sin(ang[j]),-math.cos(ang[j]),0)); h=tree.ray_cast(Vector((cx,cy,z))+d*.6,-d,.6); R[i,j]=.6-h[3] if h[0] else 0
R[R<=0]=np.nan; R=np.where(np.isnan(R),np.nanmedian(R),R)
for i in range(1,RZ): R[i]=np.maximum(R[i],R[i-1]*.995+.003)
R=smooth(R,3,1,True)+.007+np.linspace(0,.018,RZ)[:,None]
R+=np.linspace(0,1,RZ)[:,None]*.007*np.sin(np.array(ang[:-1])*9)[None]
P=[];Q=[]
for i in range(RZ):
    z=top+(low-top)*i/(RZ-1); row=[];qr=[]; k=i/(RZ-1)
    for j in range(RA):
        a=ang[j]; r=R[i,j%(RA-1)]; row.append((cx+math.sin(a)*r,cy-math.cos(a)*r,z)); w=near(row[-1],10)
        # The cloth follows both legs a little and the hips the rest: it swings, and does not split.
        side=math.sin(a); legs=(.55+.42*max(0,math.cos(a)))*k**.7
        mix={n:v*(1-k) for n,v in w.items()}; mix['pelvis']=mix.get('pelvis',0)+k*(1-legs)
        for s,g in (('l',1),('r',-1)): mix['thigh_'+s]=mix.get('thigh_'+s,0)+k*legs*min(1,max(0,.5+g*side*.9))
        qr.append(mix)
    P.append(row);Q.append(qr)
sheet(P,Q,(.005,.76,.495,.875))
# --- the front, buttoned: over the shirt, from the chin to the skirt
CX,CZ=9,26; z0=neck.z+.005; z1=top-.03; Y=np.zeros((CZ,CX)); X=np.zeros((CZ,CX))
for i in range(CZ):
    k=i/(CZ-1); z=z0+(z1-z0)*k; half=.05+.032*max(0,1-k*2.6)
    for j in range(CX):
        x=half*(2*j/(CX-1)-1); X[i,j]=x; h=tree.ray_cast(Vector((x,-.6,z)),Vector((0,1,0)),.9); Y[i,j]=h[0].y if h[0] and h[0].y<neck.y else np.nan
for j in range(CX):
    ok=~np.isnan(Y[:,j]); Y[:,j]=np.interp(range(CZ),np.flatnonzero(ok),Y[ok,j])
Y=np.minimum(Y,smooth(Y,6,0)); Y=smooth(np.minimum(Y,Y.min(1,keepdims=True)+.014),2,0)-.009
Y[:,[0,-1]]+=.006
P=[[(X[i,j],Y[i,j],z0+(z1-z0)*i/(CZ-1)) for j in range(CX)] for i in range(CZ)]
sheet(P,[[near(p) for p in r] for r in P],(.005,.885,.495,.995))
front=lambda z:float(np.interp(-z,[-(z0+(z1-z0)*i/(CZ-1)) for i in range(CZ)],Y[:,CX//2]))
for n in range(5):
    z=z0-.075-n*(z0-.075-z1-.03)/4; c=len(V); y=front(z)-.004; w=near((0.018,y,z))
    for m in range(8): V.append((.018+.0085*math.cos(m*math.pi/4),y,z+.0085*math.sin(m*math.pi/4))); UV.append((.992,.992)); WT.append(w)
    F.append(tuple(range(c,c+8)))
# --- the collar stands round the throat under it
hv=co[sorted({v for i in range(len(fv)) if i not in gone and fuv[i][0]>.5 and fuv[i][1]<.5 for v in fv[i] if W[v].get('head',0)>.9})]
hx=np.abs(hv[:,0]).max(); hf,hb=hv[:,1].min(),hv[:,1].max(); ht=hv[:,2].max(); print('head',hx,hf,hb,ht)
# --- the hood: arches from the rim to the seam at the back, resting on the shoulders
AS,AT=15,33; zc=ht-.105; zb=neck.z-.012; rx=hx+.034; yf=hf-.006; yb=hb+.058; P=[];Q=[]
rng=np.random.default_rng(4)
for i in range(-1,AS):
    s=max(0,i)/(AS-1); a=s*math.pi/2; y=yf+(yb-yf)*math.sin(a)**1.06; w=max(0,math.cos(a))**.5 if i<AS-1 else 0; row=[];qr=[]
    for j in range(AT):
        t=2*j/(AT-1)-1; g=abs(t); sg=1 if t>0 else -1
        if g<.62: f=g/.62*math.pi/2; x=math.sin(f)**.94*rx*w; z=zc+(ht+.05-zc)*math.cos(f)**.9*(.34+.66*max(0,math.cos(a))**.62)
        else:
            k=(g-.62)/.38; x=rx*w*(1-.10*math.sin(k*math.pi)+.20*k*k); z=zc+(zb-zc)*k
        low1=max(0,(zc-z)/(zc-zb)); up=max(0,1-g/.5)
        yy=y+.030*low1*(1-s)**2-.020*up*(1-s)**4-.040*math.sin(low1*math.pi*.8)*s*s+.012*low1**4*s
        # Under the chin the two sides come together at the button.
        if low1>.55: x*=1-(.42*(low1-.55)/.45)*(1-s)**5
        # Slack in the cloth: it sags behind the crown and gathers over the collar.
        fold=.0055*math.sin(low1*17+s*5+sg)*min(1,low1*2)*(.25+s)+.004*math.sin(s*13+g*7)*(1-low1)*min(1,s*4)
        x+=fold*min(1,w*2); z-=.010*math.sin(min(1,s*1.3)*math.pi)*(1-low1)*(1-g)
        if i<0: x*=.90; z-=.013*(1-low1); yy+=.022
        row.append((x*sg,yy,z)); 
        n=min(1,max(0,(low1-.35)/.65)); n=n*n*(3-2*n); qr.append({'head':1-n,'neck_01':n*(1-n*.75),'spine_03':n*n*.75})
    P.append(row);Q.append(qr)
sheet(P,Q,(.505,.76,.985,.995))
# --- put together
import bmesh
bm=bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table(); bmesh.ops.delete(bm,geom=[bm.faces[i] for i in hood],context='FACES'); bm.to_mesh(me); bm.free()
nm=bpy.data.meshes.new('coat'); iv=mw.inverted(); nm.from_pydata([iv@Vector(v) for v in V],[],F); l=nm.uv_layers.new(name=me.uv_layers.active.name)
for p in nm.polygons:
    for li in p.loop_indices: l.data[li].uv=UV[nm.loops[li].vertex_index]
no=O.new('coat',nm); sc.collection.objects.link(no); no.matrix_world=mw; nm.materials.append(me.materials[0])
for i,d in enumerate(WT):
    for n,w in d.items():
        if w>.001: (no.vertex_groups.get(n) or no.vertex_groups.new(name=n)).add([i],w,'REPLACE')
for p in nm.polygons: p.use_smooth=True
bpy.context.view_layer.objects.active=no; no.select_set(True); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT')
body.select_set(True); bpy.context.view_layer.objects.active=body; bpy.ops.object.join()
bpy.ops.object.vertex_group_limit_total(group_select_mode='ALL',limit=4); bpy.ops.object.vertex_group_normalize_all(group_select_mode='ALL',lock_active=False)
# --- the cloth: every texel knows where on the body it is
pos=np.full((N,N,3),np.nan,np.float32); me=body.data; me.calc_loop_triangles(); uvd=me.uv_layers.active.data; pc=[mw@v.co for v in me.vertices]; aw=np.zeros((N,N),np.float32)
gi={g.index:g.name for g in body.vertex_groups}; armw=[sum(g.weight for g in v.groups if gi[g.group].startswith(('upperarm','lowerarm'))) for v in me.vertices]
for t in me.loop_triangles:
    q=np.array([uvd[l].uv[:] for l in t.loops])*N
    if not ((q[:,0].mean()<N/2 and q[:,1].mean()<N/2) or q[:,1].mean()>N*.75): continue
    x0,y0=np.floor(q.min(0)-1).astype(int); x1,y1=np.ceil(q.max(0)+1).astype(int); x0,y0=max(0,x0),max(0,y0); x1,y1=min(N-1,x1),min(N-1,y1)
    if x1-x0>700: continue
    X_,Y_=np.meshgrid(np.arange(x0,x1+1)+.5,np.arange(y0,y1+1)+.5); (ax,ay),(bx,by),(cx_,cy_)=q; D=(by-cy_)*(ax-cx_)+(cx_-bx)*(ay-cy_)
    if abs(D)<1e-6: continue
    a=((by-cy_)*(X_-cx_)+(cx_-bx)*(Y_-cy_))/D; b=((cy_-ay)*(X_-cx_)+(ax-cx_)*(Y_-cy_))/D; c=1-a-b; m=(a>-.12)&(b>-.12)&(c>-.12)
    p=[pc[v] for v in t.vertices]; w=[armw[v] for v in t.vertices]
    for k in range(3): pos[y0:y1+1,x0:x1+1,k][m]=(a*p[0][k]+b*p[1][k]+c*p[2][k])[m]
    aw[y0:y1+1,x0:x1+1][m]=(a*w[0]+b*w[1]+c*w[2])[m]
def noise(p,f,seed):
    r=np.random.default_rng(seed).random((33,33,33)).astype(np.float32); q=np.nan_to_num(p)*f; i=np.floor(q).astype(int); u=q-i; u=u*u*(3-2*u); out=0
    for a in (0,1):
        for b in (0,1):
            for c in (0,1): out=out+r[(i[...,0]+a)%33,(i[...,1]+b)%33,(i[...,2]+c)%33]*(u[...,0] if a else 1-u[...,0])*(u[...,1] if b else 1-u[...,1])*(u[...,2] if c else 1-u[...,2])
    return out
known=~np.isnan(pos[...,0]); yy,xx=np.mgrid[0:N,0:N]; new=yy>=N*.75; old=(yy<N/2)&(xx<N/2)
r,g,b=px[...,0],px[...,1],px[...,2]; yellow=old&(r>.35)&(g>r*.62)&(b<r*.45); shirt=old&(yy>N*.18)&~yellow&(r>.12)&(yy<N*.5)
jeans=old&(yy<N*.235)&(xx<N*.3)
shade=np.clip(r/1.0,0,1)**1.35; shade[new]=.97
P3=pos; z=np.nan_to_num(P3[...,2]); n1=noise(P3,14,1); n2=noise(P3,55,2); n3=noise(P3,190,3)
fold=.86+.26*n1*(.6+.4*n2)+.05*(n3-.5)
base=np.array([.91,.76,.12],np.float32)
dirt=np.clip((hem+.06-z)/.2,0,1)*np.clip(n1*1.5-.25,0,1)+.15*np.clip(n2*n1*2.4-1.0,0,1)
cloth=base[None,None]*(shade*fold)[...,None]; cloth=cloth*(1-dirt[...,None]*.5)+np.array([.16,.12,.07])*dirt[...,None]*.5
# Bands that throw the light back: round the body, and round each arm.
elbow=[hd('lowerarm_l'),hd('lowerarm_r')]; wrist=[hd('hand_l'),hd('hand_r')]; band=np.zeros((N,N),bool)
zb0=hem+.115; band|=(aw<.4)&(np.abs(z-zb0)<.021)
for e,w in zip(elbow,wrist):
    d=(w-e); L=d.length; d/=L; al=sum((np.nan_to_num(P3[...,k])-e[k])*d[k] for k in range(3)); si=np.sign(e.x)*np.nan_to_num(P3[...,0])>0; band|=(aw>.6)&si&(np.abs(al-L*.42)<.02)
silver=np.array([.62,.64,.63])[None,None]*((.8+.25*n2)*(.55+.45*shade))[...,None]; silver*=np.where(((xx+yy)%14<2)[...,None],.86,1)
cloth=np.where((band&known)[...,None],silver,cloth)
do=(yellow|new)&(known|yellow); px[...,:3]=np.where(do[...,None],cloth,px[...,:3]); px[...,3]=np.where(new,1,px[...,3])
px[new&~known,:3]=base*.9
lum=px[...,:3].mean(-1,keepdims=True); px[...,:3]=np.where((shirt&~do)[...,None],lum*np.array([.32,.34,.38]),px[...,:3])
gold=jeans&(r>b*1.25)&(r>.18); px[gold,:3]=np.array([.14,.15,.19])
def rect(u0,v0,u1,v1): return slice(int(v0*N),int(v1*N)),slice(int(u0*N),int(u1*N))
def line(r,k,axis,w=3,c=.62):
    s=px[r]; n=s.shape[axis]; i=int(k*n); idx=[slice(None)]*3; idx[axis]=slice(max(0,i),min(n,i+w)); s[tuple(idx)][...,:3]*=c
sk=rect(.005,.76,.495,.875); line(sk,.05,0); line(sk,.09,0,2,.8); fr=rect(.005,.885,.495,.995)
for k in (.0,.12,.86,.985): line(fr,k,1,8,.7)
ho=rect(.505,.76,.985,.995); line(ho,.955,0,5,.45); line(ho,.86,0,4,.65); line(ho,.0,0,12,.6)
for k in (.33,.665): line(ho,k,1,3,.7)
b0=int(.985*N); px[b0:,b0:,:3]=(.05,.05,.05)
im2=bpy.data.images.new('mira-atlas2',N,N,alpha=True); im2.pixels.foreach_set(np.clip(px,0,1).astype(np.float32).ravel()); im2.filepath_raw=os.path.join(bpy.app.tempdir,'a.png'); im2.file_format='PNG'; im2.save(); im2.pack()
for nd in me.materials[0].node_tree.nodes:
    if nd.type=='TEX_IMAGE': nd.image=im2
# The movements begin at nought, as they did: the importer puts them a frame late.
first=min(k.co.x for a in bpy.data.actions for l in a.layers for st in l.strips for bag in st.channelbags for c in bag.fcurves for k in c.keyframe_points)
for a in bpy.data.actions:
    for l in a.layers:
        for st in l.strips:
            for bag in st.channelbags:
                for c in bag.fcurves:
                    for k in c.keyframe_points: k.co.x-=first; k.handle_left.x-=first; k.handle_right.x-=first
rig.animation_data.action=None
for t in rig.animation_data.nla_tracks:
    for st in t.strips: st.action_frame_start,st.action_frame_end=st.action.frame_range; st.frame_start,st.frame_end=st.action.frame_range
rig.data.pose_position='POSE'; me.calc_loop_triangles(); print('TRIS',len(me.loop_triangles),'verts',len(me.vertices))
bpy.ops.export_scene.gltf(filepath=OUT,export_format='GLB',export_animations=True,export_animation_mode='NLA_TRACKS',export_image_format='WEBP',export_image_quality=82,export_tangents=False,export_yup=True,export_optimize_animation_size=True,export_force_sampling=False,export_morph=False)
print('SIZE',os.path.getsize(OUT))
