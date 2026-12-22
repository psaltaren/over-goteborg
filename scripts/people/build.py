# Makes one figure in Blender with the MPFB extension: body, clothes, hair, on MPFB's game rig. Run by make.sh.
import bpy,sys,os,math,json,importlib
from mathutils import Vector,Matrix,Quaternion
D=os.environ['PEOPLE_WORK']; A=D+'/assets/sys'
cfg=json.loads(sys.argv[sys.argv.index('--')+1])
from bl_ext.user_default.mpfb.services.humanservice import HumanService as H
bpy.ops.wm.read_homefile(use_empty=True)
mac={"gender":cfg.get('gender',1.0),"age":cfg['age'],"muscle":cfg['muscle'],"weight":cfg['weight'],"proportions":.6,"height":cfg['height'],"cupsize":.5,"firmness":.5,"race":{"asian":0.,"caucasian":1.,"african":0.}}
body=H.create_human(macro_detail_dict=mac)
rig=H.add_builtin_rig(body,'game_engine')
parts=[(body,'skin',cfg['skin'])]
for kind,name,typ in [('clothes',cfg['suit'],'Clothes'),('clothes',cfg['shoes'],'Clothes'),('hair',cfg['hair'],'Hair'),('eyebrows',cfg['brows'],'Eyebrows'),('eyes','low-poly','Eyes')]+([('clothes',cfg['hat'],'Clothes')] if cfg.get('hat') else []):
    f=[x for x in os.listdir(f'{A}/{kind}/{name}') if x.endswith('.mhclo')][0]
    o=H.add_mhclo_asset(f'{A}/{kind}/{name}/{f}',body,asset_type=typ,subdiv_levels=0)
    tex=cfg.get('tex',{}).get(kind) or [x for x in os.listdir(f'{A}/{kind}/{name}') if x.endswith('.png') and not any(k in x for k in('_ao','_normal','_bump','_spec'))][:1]
    parts.append((o,kind if kind!='clothes' else name,tex))
# the body's shape keys and masks become its mesh
def solid(o):
    bpy.context.view_layer.objects.active=o
    for x in bpy.context.selected_objects:x.select_set(False)
    o.select_set(True)
    if o.data.shape_keys: bpy.ops.object.shape_key_remove(all=True,apply_mix=True)
    for m in list(o.modifiers):
        if m.type!='ARMATURE':
            print('mod',o.name,m.type,m.name)
            if m.type=='SUBSURF': o.modifiers.remove(m)
            else: bpy.ops.object.modifier_apply(modifier=m.name)
for o,_,_ in parts: solid(o)
print('PARTS',[(o.name,len(o.data.polygons),t) for o,k,t in parts],'height',max((body.matrix_world@v.co).z for v in body.data.vertices))
bpy.ops.wm.save_as_mainfile(filepath=f'{D}/{cfg["name"]}.blend')
print('BONES',[b.name for b in rig.data.bones],rig.scale[:],body.scale[:])
