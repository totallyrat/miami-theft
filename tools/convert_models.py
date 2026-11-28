"""
Miami Theft model converter (run with Blender 3.x):

  /Applications/Blender.app/Contents/MacOS/Blender -b -P tools/convert_models.py

What it does (all the "make it run on a potato" tricks for models):
  * Reads the zips in Models/, imports FBX / OBJ / DAE files (old FBX 6 files go through fbx6_to_obj.py).
  * Decimates every model to a triangle budget (and builds a tiny LOD for cars).
  * Bakes textures + material colours into per-vertex colours, so the game never
    has to load or sample a single texture for these models.
  * Detects the body paint in textures so every car can be resprayed.
  * Tags glass / chrome / rubber / lights so the Ultra shader can make them shine.
  * Splits characters into 9 rigid body parts (torso, arms, legs) so they can be
    animated with plain matrices + GPU instancing instead of skinning.
  * Re-poses T-pose / A-pose arms so every character shares one rest pose.
  * Quantises positions to int16, normals to int8, colours to uint8 and writes
    assets/models.bin (everyone) and assets/models_ultra.bin (hi-res, Ultra only).
"""
import bpy, bmesh, sys, os, json, struct, math, zipfile, tempfile, subprocess, colorsys
import numpy as np
import subprocess
from mathutils import Vector, Matrix, Quaternion

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
MODELS_DIR = os.path.join(ROOT, 'Models')
OUT = os.path.join(ROOT, 'assets', 'models.bin')
OUT_ULTRA = os.path.join(ROOT, 'assets', 'models_ultra.bin')
TMP = tempfile.mkdtemp(prefix='mt_models_')
sys.path.insert(0, HERE)


# ---------------------------------------------------------------- extraction
def extract_all():
    for sub in os.listdir(MODELS_DIR):
        d = os.path.join(MODELS_DIR, sub)
        if not os.path.isdir(d):
            continue
        for f in os.listdir(d):
            if f.endswith('.zip'):
                dst = os.path.join(TMP, f[:-4])
                with zipfile.ZipFile(os.path.join(d, f)) as z:
                    z.extractall(dst)
                for r, _, fs in os.walk(dst):
                    for g in fs:
                        if g.endswith('.zip'):
                            with zipfile.ZipFile(os.path.join(r, g)) as z2:
                                z2.extractall(os.path.join(r, 'inner'))
                        elif g.lower().endswith('.rar'):
                            os.makedirs(os.path.join(r, 'x'), exist_ok=True)
                            subprocess.run(['bsdtar', '-xf', os.path.join(r, g), '-C', os.path.join(r, 'x')], check=False)
    # old FBX (version < 7100) -> OBJ, Blender can't read those
    import fbx6_to_obj
    for r, _, fs in os.walk(TMP):
        for g in fs:
            if g.lower().endswith('.fbx'):
                path = os.path.join(r, g)
                with open(path, 'rb') as fh:
                    head = fh.read(27)
                if head.startswith(b'Kaydara FBX Binary') and struct.unpack_from('<I', head, 23)[0] < 7100:
                    fbx6_to_obj.main(path, path[:-4] + '_fbx6.obj')


def P(*a):
    return os.path.join(TMP, *a)


# ---------------------------------------------------------------- config
# flags stored in colour alpha (the shaders decode alpha*8):
PAINT, TINT, RUBBER, EMIT, METAL, WIN, GLASS, NORMAL = 0, 64, 96, 128, 160, 192, 224, 255
GLASSC = (.07, .09, .12)

CARS = [
    dict(name='hatch', file=('car-low-poly', 'source', 'CARRO1_2.fbx'), rotZ=0, length=3.7, tris=2400, lod=420, ultra=5000, autoAlign=True, fixNormals=True,
         mats={'principal': dict(flag=PAINT), 'farol frente': dict(color=(1, .95, .8), flag=EMIT),
               'lanterna tarseira': dict(color=(.9, .05, .05), flag=EMIT), 'seta': dict(color=(1, .5, 0), flag=EMIT),
               'vidro': dict(color=GLASSC, flag=GLASS), 'pneu': dict(color=(.05, .05, .05), flag=RUBBER),
               'calota': dict(color=(.7, .7, .72), flag=METAL), 'espelho': dict(color=(.6, .65, .7), flag=METAL)}),
    dict(name='muscle', file=('low-poly-car', 'source', 'car3.fbx'), rotZ=0, length=4.7, tris=2600, lod=420, ultra=6000,
         mats={'Carcamero_ma': dict(flag=PAINT), 'Material.030': dict(color=(.9, .05, .05), flag=EMIT),
               'Material.026': dict(color=(1, .97, .85), flag=EMIT), 'Material.029': dict(color=GLASSC, flag=GLASS),
               'Material.027': dict(color=(.05, .05, .05), flag=RUBBER), 'Material.031': dict(color=(.7, .7, .72), flag=METAL)}),
    dict(name='rotary', file=('mazda-rx7-stylised', 'source', 'LPRX7.fbx'), rotZ=90, length=4.35, tris=2800, lod=450, ultra=5600,
         drop=['Floor'],
         mats_by_index={0: dict(flag=PAINT), 1: dict(color=(.12, .12, .13)), 2: dict(color=(.85, .1, .08), flag=EMIT),
                        3: dict(color=(.1, .1, .1)), 4: dict(color=GLASSC, flag=GLASS), 5: dict(color=GLASSC, flag=GLASS),
                        6: dict(color=GLASSC, flag=GLASS), 7: dict(color=(.05, .05, .06), flag=RUBBER), 8: dict(color=(.1, .1, .1)),
                        9: dict(color=(.75, .75, .78), flag=METAL), 10: dict(color=(.3, .3, .32), flag=METAL), 11: dict(color=(.2, .2, .2)),
                        12: dict(color=(.2, .2, .2)), 13: dict(color=(1, .97, .85), flag=EMIT),
                        14: dict(color=(.9, .1, .05), flag=EMIT), 15: dict(color=(.08, .08, .08))}),
    dict(name='police', file=('police-car-low-poly', 'source', 'inner', 'police_car.obj'), rotZ=-90, length=4.9,
         tris=2600, lod=450, ultra=3900, tex=('police-car-low-poly', 'textures', 'police_car.png'), darkGlass=True),
    dict(name='challenger', file=('dodge-challenger-muscle-car-low-poly', 'source', 'inner', 'model', 'model.dae'), rotZ=180, length=5.0,
         tris=2600, lod=500, ultra=8000,
         mats={'Body_Shd': dict(tex=('dodge-challenger-muscle-car-low-poly', 'textures', 'Body_Shd_albedo.jpeg'), paintDominant=True,
                                emitTex=('dodge-challenger-muscle-car-low-poly', 'textures', 'Body_Shd_emissive.jpeg'),
                                glassTex=('dodge-challenger-muscle-car-low-poly', 'textures', 'Body_Shd_opacity.jpeg')),
               'Other_Shd': dict(tex=('dodge-challenger-muscle-car-low-poly', 'textures', 'Other_Shd_albedo.jpeg'),
                                 emitTex=('dodge-challenger-muscle-car-low-poly', 'textures', 'Other_Shd_emissive.jpeg'),
                                 glassTex=('dodge-challenger-muscle-car-low-poly', 'textures', 'Other_Shd_opacity.jpeg')),
               'Tyres_Shd': dict(tex=('dodge-challenger-muscle-car-low-poly', 'textures', 'Tyres_Shd_albedo.jpeg'), darkRubber=True)}),
    dict(name='datsun', file=('130', 'source', '130_fbx6.obj'), preRot=('X', -90), rotZ=0, length=4.6, tris=2600, lod=480, ultra=8000,
         drop=['color'],
         mats={'body_ncl1_2': dict(flag=PAINT), 'body2': dict(flag=PAINT), 'window': dict(color=GLASSC, flag=GLASS),
               'glass': dict(color=GLASSC, flag=GLASS), 'lens': dict(color=(1, .95, .82), flag=EMIT),
               'chrome': dict(color=(.78, .78, .8), flag=METAL), 'w_chrome': dict(color=(.8, .8, .82), flag=METAL),
               'w_gold': dict(color=(.85, .68, .25), flag=METAL), 'tire': dict(color=(.05, .05, .05), flag=RUBBER),
               'bk': dict(color=(.03, .03, .03)), 'bkg': dict(color=(.14, .14, .14)), 'interior': dict(color=(.12, .08, .06)),
               'line': dict(color=(.05, .05, .05)), 'logo': dict(color=(.8, .8, .8), flag=METAL), 'number': dict(color=(.95, .95, .9)),
               'duct': dict(color=(.1, .1, .1)), 'doorknob': dict(color=(.75, .75, .78), flag=METAL), 'b_pillar': dict(color=(.05, .05, .05))}),
    dict(name='copter', file=('helicopter', 'source', 'inner', 'Copter_2.obj'), rotZ=90, length=11.5, tris=2800, lod=700, ultra=9000,
         tex=('helicopter', 'textures', '1001_albedo.jpg'), emitTex=('helicopter', 'textures', '1001_emissive.jpg'), rotor=0.84),
]

PROPS = [
    dict(name='glock', file=('glock-49', 'source', 'Glock__.fbx'), rotZ=-90, length=0.2, tris=500, ultra=2400,
         tex=('glock-49', 'textures', 'Material.001_baseColor.png')),
    dict(name='sg553', file=('sg553-assault-rifle', 'source', 'sg553.fbx'), rotZ=180, length=0.95, tris=800, ultra=3200,
         tex=('sg553-assault-rifle', 'textures', 'sg553_BaseColor.tga.png')),
]

# joints given in the ORIGINAL file's coordinates (Blender space after import)
CHARS = [
    dict(name='male', file=('ready-player-me-male-avatar-vrchatgame', 'source', 'Wolf3D_readyplayerme_male_01.fbx'),
         rotZ=0, height=1.84, tris=3200, rig=True,
         tex=('ready-player-me-male-avatar-vrchatgame', 'textures', 'Wolf3D_Avatar_DIFFUSE.jpeg')),
    dict(name='female', file=('ready-player-me-female-avatar-vrchatgame', 'source', 'Wolf3D_readyplayerme_male_01.fbx'),
         rotZ=0, height=1.72, tris=3200, rig=True,
         tex=('ready-player-me-female-avatar-vrchatgame', 'textures', 'Wolf3D_Avatar_DIFFUSE.jpeg')),
    dict(name='cop', file=('police', 'source', 'inner', 'policeman.obj'), rotZ=0, height=1.85, tris=2200, rig=False,
         joints=dict(shoulderL=(0.573, 0, 2.905), shoulderR=(-0.254, 0, 2.905), elbowL=(0.695, 0, 2.29),
                     elbowR=(-0.377, 0, 2.29), wristL=(0.665, 0, 1.6), wristR=(-0.407, 0, 1.62),
                     hipL=(0.32, 0, 1.894), hipR=(-0.05, 0, 1.894), kneeL=(0.328, 0, 0.975),
                     kneeR=(-0.132, 0, 0.975), ankleL=(0.236, 0, 0.12), ankleR=(-0.193, 0, 0.12),
                     neck=(0.15, 0, 3.15), head=(0.15, 0, 3.6))),
    dict(name='swat', file=('police-02', 'source', 'police_2.obj'), rotZ=-90, height=1.86, tris=2200, rig=False,
         tex=('police-02', 'textures', 'police_2.tga.png'),
         # this one faces +X: the character's left hand is on +Y
         joints=dict(shoulderL=(0, 15.4, 150), shoulderR=(0, -18.6, 150), elbowL=(0, 38.4, 124),
                     elbowR=(0, -41.6, 124), wristL=(0, 57.4, 99), wristR=(0, -60.6, 99),
                     hipL=(0, 10.4, 95), hipR=(0, -13.6, 95), kneeL=(0, 17.4, 52), kneeR=(0, -20.6, 52),
                     ankleL=(0, 21.4, 10), ankleR=(0, -24.6, 10), neck=(0, -1.6, 160), head=(0, -1.6, 178))),
]

PARTS = ['torso', 'uarmL', 'farmL', 'uarmR', 'farmR', 'thighL', 'shinL', 'thighR', 'shinR']
PARENT = {'torso': -1, 'uarmL': 0, 'farmL': 1, 'uarmR': 0, 'farmR': 3, 'thighL': -1, 'shinL': 5, 'thighR': -1, 'shinR': 7}
BONE2PART = {}
for b in ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'HeadTop_End', 'LeftEye', 'RightEye',
          'LeftShoulder', 'RightShoulder']:
    BONE2PART[b] = 'torso'
for side, s in (('Left', 'L'), ('Right', 'R')):
    BONE2PART[side + 'Arm'] = 'uarm' + s
    BONE2PART[side + 'ForeArm'] = 'farm' + s
    BONE2PART[side + 'UpLeg'] = 'thigh' + s
    for b in ['Leg', 'Foot', 'ToeBase', 'Toe_End']:
        BONE2PART[side + b] = 'shin' + s


# ---------------------------------------------------------------- helpers
def srgb(c):
    return tuple((12.92 * x if x <= 0.0031308 else 1.055 * (x ** (1 / 2.4)) - 0.055) for x in c[:3])


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def import_file(path):
    low = path.lower()
    if low.endswith('.fbx'):
        bpy.ops.import_scene.fbx(filepath=path)
    elif low.endswith('.dae'):
        bpy.ops.wm.collada_import(filepath=path)
    else:
        bpy.ops.import_scene.obj(filepath=path)


class Tex:
    def __init__(self, path, maxdim=256):
        img = bpy.data.images.load(path)
        w, h = img.size
        a = np.empty(w * h * 4, dtype=np.float32)
        img.pixels.foreach_get(a)
        a = a.reshape(h, w, 4)[:, :, :3]
        f = max(1, max(w, h) // maxdim)
        if f > 1:  # box filter downscale = cheap blur, avoids noisy vertex colours
            h2, w2 = h // f, w // f
            a = a[:h2 * f, :w2 * f].reshape(h2, f, w2, f, 3).mean(axis=(1, 3))
        self.a = a
        self.h, self.w = a.shape[:2]

    def sample(self, u, v):
        x = int((u % 1.0) * self.w) % self.w
        y = int((v % 1.0) * self.h) % self.h
        return tuple(float(c) for c in self.a[y, x])


_TEX = {}
def tex(path):
    if path and path not in _TEX:
        _TEX[path] = Tex(path)
    return _TEX.get(path)


def material_texture(mat):
    """the colour map of a material (skips normal/roughness/metal/AO maps)"""
    if not mat or not mat.node_tree:
        return None
    best, score = None, -1
    for n in mat.node_tree.nodes:
        if n.type == 'TEX_IMAGE' and n.image:
            nm = (n.image.name + n.image.filepath).lower()
            if any(k in nm for k in ('normal', 'rough', 'metal', '_ao', 'opacity', 'emissive', 'occlusion')):
                continue
            p = bpy.path.abspath(n.image.filepath)
            if not os.path.exists(p):
                continue
            sc = 2 if any(k in nm for k in ('albedo', 'basecolor', 'diffuse', 'color')) else 1
            if sc > score:
                best, score = p, sc
    return best


def material_color(mat):
    if mat and mat.node_tree:
        for n in mat.node_tree.nodes:
            if n.type == 'BSDF_PRINCIPLED':
                return srgb(n.inputs['Base Color'].default_value)
    if mat:
        return srgb(mat.diffuse_color)
    return (.7, .7, .7)


def decimate(obj, target):
    me = obj.data
    tris = sum(len(p.vertices) - 2 for p in me.polygons)
    if tris > target:
        mod = obj.modifiers.new('dec', 'DECIMATE')
        mod.ratio = target / tris
        mod.use_collapse_triangulate = True
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier=mod.name)


def lum(c):
    return 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]


def dominant_color(cols):
    """most common saturated colour (the body paint of a textured car)"""
    hist = {}
    for c in cols:
        h, l, s = colorsys.rgb_to_hls(*c)
        if s < 0.25 or l < 0.12 or l > 0.92:
            continue
        k = (int(h * 24), int(l * 6))
        hist.setdefault(k, []).append(c)
    if not hist:
        return None
    best = max(hist.values(), key=len)
    return tuple(sum(x[i] for x in best) / len(best) for i in range(3))


def corner_data(obj, mat_cfg_fn, tex_override, smooth_angle, model_cfg=None):
    """returns list of (pos(3), normal(3), color(4)) per triangle corner, in Blender world space"""
    model_cfg = model_cfg or {}
    me = obj.data
    me.use_auto_smooth = True
    me.auto_smooth_angle = math.radians(smooth_angle)
    me.calc_normals_split()
    me.calc_loop_triangles()
    uv = me.uv_layers.active.data if me.uv_layers.active else None
    mw = obj.matrix_world
    nm = mw.to_3x3().inverted().transposed()
    out = []
    dom_cache = {}
    for t in me.loop_triangles:
        mat = me.materials[t.material_index] if t.material_index < len(me.materials) else None
        cfg = mat_cfg_fn(mat, t.material_index)
        flag = cfg.get('flag', NORMAL)
        tx = None
        if 'color' not in cfg and flag != PAINT:
            tp = (P(*cfg['tex']) if cfg.get('tex') else None) or tex_override or material_texture(mat)
            tx = tex(tp)
        etx = tex(P(*(cfg.get('emitTex') or model_cfg.get('emitTex')))) if (cfg.get('emitTex') or model_cfg.get('emitTex')) else None
        gtx = tex(P(*cfg['glassTex'])) if cfg.get('glassTex') else None
        dom = None
        if cfg.get('paintDominant') and tx and uv:
            key = t.material_index
            if key not in dom_cache:
                cols = [tx.sample(*uv[li].uv) for tt in me.loop_triangles if tt.material_index == key for li in tt.loops[:1]]
                dom_cache[key] = dominant_color(cols)
            dom = dom_cache[key]
        base = cfg.get('color') or material_color(mat)
        for li in t.loops:
            vi = me.loops[li].vertex_index
            p = mw @ me.vertices[vi].co
            n = (nm @ me.loops[li].normal).normalized()
            f = flag
            if flag == PAINT:
                c = (1, 1, 1)
            elif tx and uv:
                c = tx.sample(*uv[li].uv)
            else:
                c = base
            if tx and uv:
                u_, v_ = uv[li].uv
                if gtx and lum(gtx.sample(u_, v_)) < 0.6:
                    c, f = GLASSC, GLASS
                elif etx and lum(etx.sample(u_, v_)) > 0.35:
                    e = etx.sample(u_, v_)
                    c, f = tuple(max(a, b) for a, b in zip(c, e)), EMIT
                elif dom:
                    h1, l1, s1 = colorsys.rgb_to_hls(*c)
                    h2, l2, s2 = colorsys.rgb_to_hls(*dom)
                    dh = min(abs(h1 - h2), 1 - abs(h1 - h2))
                    if dh < 0.06 and s1 > 0.2:
                        g = max(0.05, min(1.0, l1 / max(l2, 1e-3) * 0.85))
                        c, f = (g, g, g), PAINT
                if cfg.get('darkRubber') and lum(c) < 0.12:
                    f = RUBBER
            if model_cfg.get('darkGlass') and f == NORMAL and lum(c) < 0.09 and abs(c[0] - c[2]) < 0.05:
                f = GLASS
            out.append((tuple(p), tuple(n), (c[0], c[1], c[2], f / 255)))
    return out


def to_three(p):
    return (p[0], p[2], -p[1])


def selected_meshes():
    return [o for o in bpy.context.scene.objects if o.type == 'MESH' and len(o.data.polygons)]


def join_meshes(objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    return bpy.context.view_layer.objects.active


def auto_align(obj):
    pts = np.array([tuple(v.co) for v in obj.data.vertices])

    def area(a, b, ang):
        c, s = math.cos(ang), math.sin(ang)
        u = pts[:, a] * c - pts[:, b] * s
        w = pts[:, a] * s + pts[:, b] * c
        return (u.max() - u.min()) * (w.max() - w.min())

    for axis, a, b in (('Z', 0, 1), ('Y', 2, 0), ('X', 1, 2)):
        best = min((area(a, b, math.radians(d / 4)), d / 4) for d in range(-160, 161))
        R = Matrix.Rotation(math.radians(best[1]), 4, axis)
        obj.data.transform(R)
        pts = np.array([tuple(v.co) for v in obj.data.vertices])


def inward_report(name, obj):
    me = obj.data
    if not len(me.polygons):
        return
    cen = sum((v.co for v in me.vertices), Vector()) / len(me.vertices)
    inward = sum(1 for p in me.polygons if p.normal.dot(p.center - cen) < 0) / len(me.polygons)
    if inward > 0.55:
        print('  WARNING:', name, 'looks inside-out (%d%% of faces point inwards): set fixNormals=True' % round(inward * 100))


def load_and_normalise(cfg):
    reset()
    import_file(P(*cfg['file']))
    # unparent (keeping world transforms) so armatures/empties don't leave hidden transforms behind
    for o in list(bpy.context.scene.objects):
        if o.type == 'MESH':
            mw = o.matrix_world.copy(); o.parent = None; o.matrix_world = mw
            for mod in list(o.modifiers): o.modifiers.remove(mod)
    for o in list(bpy.context.scene.objects):
        if o.type != 'MESH' or o.name in cfg.get('drop', []) or not len(o.data.polygons):
            bpy.data.objects.remove(o)
    obj = join_meshes(selected_meshes())
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if cfg.get('fixNormals'):  # inside-out source mesh (the Hatch): make every face point outwards
        bm = bmesh.new(); bm.from_mesh(obj.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(obj.data); bm.free(); obj.data.update()
    inward_report(cfg['name'], obj)
    if cfg.get('autoAlign'):
        auto_align(obj)
    if cfg.get('preRot'):
        ax, deg = cfg['preRot']
        obj.data.transform(Matrix.Rotation(math.radians(deg), 4, ax))
    obj.data.transform(Matrix.Rotation(math.radians(cfg['rotZ']), 4, 'Z'))
    vs = [v.co for v in obj.data.vertices]
    mn = Vector([min(v[i] for v in vs) for i in range(3)])
    mx = Vector([max(v[i] for v in vs) for i in range(3)])
    s = cfg['length'] / (mx.y - mn.y)
    obj.data.transform(Matrix.Scale(s, 4) @ Matrix.Translation(Vector((-(mn.x + mx.x) / 2, -(mn.y + mx.y) / 2, -mn.z))))
    return obj


def matcfg_for(cfg):
    def matcfg(mat, idx):
        if 'mats_by_index' in cfg:
            return cfg['mats_by_index'].get(idx, {})
        return cfg.get('mats', {}).get(mat.name if mat else '', {})
    return matcfg


def split_top(obj, frac):
    """split faces above frac*height into a new object (helicopter main rotor)"""
    me = obj.data
    zs = [v.co.z for v in me.vertices]
    zmax = max(zs)
    cut = zmax * frac
    bm = bmesh.new(); bm.from_mesh(me)
    top = [f for f in bm.faces if f.calc_center_median().z > cut]
    bm2 = bm.copy()
    bmesh.ops.delete(bm, geom=top, context='FACES')
    keep = [f for f in bm2.faces if f.calc_center_median().z <= cut]
    bmesh.ops.delete(bm2, geom=keep, context='FACES')
    bm.to_mesh(me); bm.free()
    m2 = bpy.data.meshes.new('rotor'); bm2.to_mesh(m2); bm2.free()
    for mat in me.materials:
        m2.materials.append(mat)
    o2 = bpy.data.objects.new('rotor', m2); o2.matrix_world = obj.matrix_world
    bpy.context.scene.collection.objects.link(o2)
    return o2


def copy_obj(obj):
    o = obj.copy(); o.data = obj.data.copy(); bpy.context.scene.collection.objects.link(o)
    return o


# ---------------------------------------------------------------- wheels
def find_wheels(obj):
    """the 4 wheels: under each ground-contact patch, the largest circle tangent to the ground that the
    vertices cover well (the tyre tread; rims are smaller, fenders aren't tangent to the ground)"""
    V = np.array([tuple(v.co) for v in obj.data.vertices])
    res = []
    for sx in (1, -1):
        for sy in (1, -1):
            m = (V[:, 2] < 0.04) & (np.sign(V[:, 0]) == sx) & (np.sign(V[:, 1]) == sy)
            C = V[m]
            if len(C) < 3:
                return None
            xc = (C[:, 0].min() + C[:, 0].max()) / 2
            ya = (C[:, 1].min() + C[:, 1].max()) / 2
            near = V[(np.abs(V[:, 0] - xc) < 0.45) & (np.abs(V[:, 1] - ya) < 0.9)]
            cand = []
            for r in np.arange(0.18, 0.72, 0.003):
                d = np.sqrt((near[:, 1] - ya) ** 2 + (near[:, 2] - r) ** 2)
                on = np.abs(d - r) < max(0.012, r * 0.025)
                if on.sum() < 6:
                    continue
                ang = np.arctan2(near[on, 2] - r, near[on, 1] - ya)
                cand.append((len(set(np.floor((ang + np.pi) / (2 * np.pi) * 24).astype(int))), r, on))
            if not cand:
                return None
            top = max(c[0] for c in cand)
            bins, r, on = max((c for c in cand if c[0] >= top * 0.8), key=lambda c: c[1])
            res.append(dict(cand=cand, near=near, y=float(ya), r=float(r), on=on))
    # front and rear tyres are about the same size: refit any corner that came out much smaller
    rmax = max(w['r'] for w in res)
    for w in res:
        if w['r'] < rmax * 0.9:
            band = [c for c in w['cand'] if rmax * 0.9 <= c[1] <= rmax * 1.1]
            if band:
                top = max(c[0] for c in band)
                _, w['r'], w['on'] = max((c for c in band if c[0] >= top * 0.8), key=lambda c: c[1])
    out = []
    for w in res:
        tr = w['near'][w['on']]
        x0, x1 = np.percentile(tr[:, 0], 3), np.percentile(tr[:, 0], 97)
        out.append(dict(x=float((x0 + x1) / 2), y=w['y'], r=float(w['r']), x0=float(x0), x1=float(x1)))
    return out


def proc_wheel(w, tire, rim):
    """a clean low-poly wheel (tyre, rim disc, 5 spokes) for wheels too dense to decimate nicely"""
    out = []
    xo = w['x1'] if w['x'] > 0 else w['x0']           # outer face
    xi = w['x0'] if w['x'] > 0 else w['x1']
    so = 1 if w['x'] > 0 else -1
    cy, cz, R = w['y'], w['r'], w['r']
    N = 18

    def tri(a, b, c, col, flag):
        n = (Vector(b) - Vector(a)).cross(Vector(c) - Vector(a))
        if n.length < 1e-9:
            return
        n.normalize()
        for p in (a, b, c):
            out.append((tuple(p), tuple(n), (col[0], col[1], col[2], flag / 255)))

    def quad(a, b, c, d, col, flag):
        tri(a, b, c, col, flag); tri(a, c, d, col, flag)
    P = lambda x, ang, r: (x, cy + math.cos(ang) * r, cz + math.sin(ang) * r)
    for i in range(N):
        a0, a1 = 2 * math.pi * i / N, 2 * math.pi * (i + 1) / N
        # tread (faces out), outer + inner sidewalls (rings from the rim to the tread)
        if so > 0: quad(P(xi, a0, R), P(xi, a1, R), P(xo, a1, R), P(xo, a0, R), tire, RUBBER)
        else: quad(P(xo, a0, R), P(xo, a1, R), P(xi, a1, R), P(xi, a0, R), tire, RUBBER)
        for x, s in ((xo, so), (xi, -so)):
            A, B, C, D = P(x, a0, R * 0.66), P(x, a1, R * 0.66), P(x, a1, R), P(x, a0, R)
            if s > 0: quad(A, D, C, B, tire, RUBBER)
            else: quad(A, B, C, D, tire, RUBBER)
        # rim dish
        xr = xo - so * 0.03
        if so > 0: tri((xr, cy, cz), P(xr, a0, R * 0.66), P(xr, a1, R * 0.66), rim, METAL)
        else: tri((xr, cy, cz), P(xr, a1, R * 0.66), P(xr, a0, R * 0.66), rim, METAL)
    # spokes: raised bars so you can see the wheel turn
    dark = tuple(c * 0.45 for c in rim)
    xs = xo - so * 0.012
    for k in range(5):
        ang = 2 * math.pi * k / 5
        ca, sa = math.cos(ang), math.sin(ang)
        pa, pb = R * 0.12, R * 0.64
        wv = R * 0.07
        A = (xs, cy + ca * pa - sa * wv, cz + sa * pa + ca * wv); B = (xs, cy + ca * pb - sa * wv, cz + sa * pb + ca * wv)
        C = (xs, cy + ca * pb + sa * wv, cz + sa * pb - ca * wv); D = (xs, cy + ca * pa + sa * wv, cz + sa * pa - ca * wv)
        if so > 0: quad(A, D, C, B, dark, METAL)
        else: quad(A, B, C, D, dark, METAL)
    return out


def wheel_pred(w):
    rr = (w['r'] * 1.04 + 0.01) ** 2
    return lambda f: all(((v.co.y - w['y']) ** 2 + (v.co.z - w['r']) ** 2) <= rr and w['x0'] - 0.08 <= v.co.x <= w['x1'] + 0.08 for v in f.verts)


def keep_faces(obj, pred):
    bm = bmesh.new(); bm.from_mesh(obj.data)
    dead = [f for f in bm.faces if not pred(f)]
    bmesh.ops.delete(bm, geom=dead, context='FACES')
    bm.to_mesh(obj.data); bm.free(); obj.data.update()


# ---------------------------------------------------------------- cars
def convert_car(cfg):
    obj = load_and_normalise(cfg)
    matcfg = matcfg_for(cfg)
    tx = P(*cfg['tex']) if cfg.get('tex') else None
    rotor = split_top(obj, cfg['rotor']) if cfg.get('rotor') else None
    conv = lambda cs: [(to_three(p), to_three(n), c) for p, n, c in cs]
    # wheels become their own parts so the game can spin and steer them (the far LOD keeps them baked in)
    W = None if rotor else find_wheels(obj)
    body = obj
    wheel_objs = []
    if W:
        preds = [wheel_pred(w) for w in W]
        body = copy_obj(obj); keep_faces(body, lambda f: not any(p(f) for p in preds))
        for w, pr in zip(W, preds):
            o = copy_obj(obj); keep_faces(o, pr); wheel_objs.append((w, o))
    wk = 0.76 if W else 1.0
    variants = {}
    for key, budget, src in (('body', cfg['tris'] * wk, body), ('lod', cfg['lod'], obj), ('ultra', cfg.get('ultra', cfg['tris']) * wk, body)):
        o = copy_obj(src)
        decimate(o, int(budget))
        variants[key] = conv(corner_data(o, matcfg, tx, 30, cfg))
    parts = [dict(name='body', pivot=(0, 0, 0), parent=-1, corners=variants['body']),
             dict(name='lod', pivot=(0, 0, 0), parent=-1, corners=variants['lod'])]
    ultra_parts = [dict(name='body', pivot=(0, 0, 0), parent=-1, corners=variants['ultra'])]
    if rotor:
        vs = [rotor.matrix_world @ v.co for v in rotor.data.vertices]
        # hub = centre of the rotor's lowest vertices
        zmin = min(v.z for v in vs)
        hub = [v for v in vs if v.z < zmin + 0.4]
        piv = Vector((sum(v.x for v in hub) / len(hub), sum(v.y for v in hub) / len(hub), zmin))
        ro = copy_obj(rotor); decimate(ro, 600)
        rc = [(tuple(Vector(p) - piv), n, c) for p, n, c in corner_data(ro, matcfg, tx, 30, cfg)]
        rc = conv(rc)
        pv = to_three(piv)
        parts.append(dict(name='rotor', pivot=pv, parent=-1, corners=[(tuple(a + b for a, b in zip(p, pv)), n, c) for p, n, c in rc]))
        ultra_parts.append(parts[-1])
    for w, wo in wheel_objs:
        front = w['y'] < 0   # three.js forward (+z) is Blender -y
        name = 'wheel' + ('F' if front else 'R') + ('L' if w['x'] > 0 else 'R')
        pv = to_three((w['x'], w['y'], w['r']))
        nfaces = sum(len(p.vertices) - 2 for p in wo.data.polygons)
        if nfaces > cfg.get('ultra', cfg['tris']) * 0.06 * 2.5:
            # far too dense (wire wheels): rebuild it clean in the wheel's own colours
            cs = corner_data(wo, matcfg, tx, 30, cfg)
            avg = lambda sel: tuple(sum(c[2][i] for c in sel) / max(1, len(sel)) for i in range(3))
            tire = avg([c for c in cs if abs(c[2][3] * 255 - RUBBER) < 1]) if any(abs(c[2][3] * 255 - RUBBER) < 1 for c in cs) else (0.05, 0.05, 0.05)
            rims = [c for c in cs if abs(c[2][3] * 255 - METAL) < 1]
            rim = avg(rims) if rims else (0.75, 0.75, 0.78)
            pc = conv(proc_wheel(w, tire, rim))
            parts.append(dict(name=name, pivot=pv, parent=-1, corners=pc)); ultra_parts.append(dict(name=name, pivot=pv, parent=-1, corners=pc))
            continue
        for lst, budget in ((parts, cfg['tris'] * 0.06), (ultra_parts, cfg.get('ultra', cfg['tris']) * 0.06)):
            o = copy_obj(wo); decimate(o, max(60, int(budget)))
            lst.append(dict(name=name, pivot=pv, parent=-1, corners=conv(corner_data(o, matcfg, tx, 30, cfg))))
    if W:
        print('  wheels', cfg['name'], ' '.join('%s r=%.2f' % ('F' if w['y'] < 0 else 'R', w['r']) for w in W))
    allp = [c[0] for c in variants['lod']]
    dims = [max(p[i] for p in allp) - min(p[i] for p in allp) for i in range(3)]
    print(cfg['name'], 'tris', len(variants['body']) // 3, 'lod', len(variants['lod']) // 3, 'ultra', len(variants['ultra']) // 3, 'dims', [round(d, 2) for d in dims])
    return dict(kind='car', dims=dims, parts=parts), dict(kind='car', dims=dims, parts=ultra_parts)


def convert_prop(cfg):
    obj = load_and_normalise(cfg)
    tx = P(*cfg['tex']) if cfg.get('tex') else None
    # centre vertically too (props hang off a hand, not sit on the ground)
    zs = [v.co.z for v in obj.data.vertices]
    obj.data.transform(Matrix.Translation(Vector((0, 0, -(min(zs) + max(zs)) / 2))))
    conv = lambda cs: [(to_three(p), to_three(n), c) for p, n, c in cs]
    out = {}
    for key, budget in (('body', cfg['tris']), ('ultra', cfg['ultra'])):
        o = copy_obj(obj); decimate(o, budget)
        out[key] = conv(corner_data(o, lambda m, i: {}, tx, 40, cfg))
    allp = [c[0] for c in out['body']]
    dims = [max(p[i] for p in allp) - min(p[i] for p in allp) for i in range(3)]
    print(cfg['name'], 'tris', len(out['body']) // 3, 'ultra', len(out['ultra']) // 3, 'dims', [round(d, 3) for d in dims])
    return (dict(kind='prop', dims=dims, parts=[dict(name='body', pivot=(0, 0, 0), parent=-1, corners=out['body'])]),
            dict(kind='prop', dims=dims, parts=[dict(name='body', pivot=(0, 0, 0), parent=-1, corners=out['ultra'])]))


# ---------------------------------------------------------------- characters
def seg_dist(p, a, b):
    ab = b - a
    t = max(0.0, min(1.0, (p - a).dot(ab) / max(ab.length_squared, 1e-9)))
    return (a + ab * t - p).length


def convert_char(cfg):
    reset()
    import_file(P(*cfg['file']))
    arm = next((o for o in bpy.context.scene.objects if o.type == 'ARMATURE'), None)
    meshes = selected_meshes()
    for m in meshes:
        for mod in list(m.modifiers):
            m.modifiers.remove(mod)  # use bind pose
        m.parent = None if not arm else m.parent
    # ------------------------------------------------ joints (Blender world space)
    J = {}
    if cfg['rig']:
        mw = arm.matrix_world
        bh = lambda n: mw @ arm.data.bones[n].head_local
        for side, s in (('Left', 'L'), ('Right', 'R')):
            J['shoulder' + s] = bh(side + 'Arm')
            J['elbow' + s] = bh(side + 'ForeArm')
            J['wrist' + s] = bh(side + 'Hand')
            J['hip' + s] = bh(side + 'UpLeg')
            J['knee' + s] = bh(side + 'Leg')
            J['ankle' + s] = bh(side + 'Foot')
        J['neck'] = bh('Neck'); J['head'] = bh('HeadTop_End')
    else:
        for k, v in cfg['joints'].items():
            J[k] = Vector(v)
    # ------------------------------------------------ assign faces to parts
    obj = join_meshes(meshes)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if not cfg['rig']:
        # build a simple armature from the hand-placed joints and let Blender's bone-heat
        # auto-weighting decide which faces belong to which limb
        pelvis0 = (J['hipL'] + J['hipR']) / 2
        bpy.ops.object.armature_add(location=(0, 0, 0))
        ao = bpy.context.object
        bpy.ops.object.mode_set(mode='EDIT')
        eb = ao.data.edit_bones
        for b in list(eb):
            eb.remove(b)

        def bone(name, h, t, parent=None):
            b = eb.new(name); b.head = h; b.tail = t
            if parent: b.parent = eb[parent]
            return b
        bone('Hips', pelvis0, (pelvis0 + J['neck']) / 2)
        bone('Spine', (pelvis0 + J['neck']) / 2, J['neck'], 'Hips')
        bone('Head', J['neck'], J['head'], 'Spine')
        for side, s in (('Left', 'L'), ('Right', 'R')):
            bone(side + 'Arm', J['shoulder' + s], J['elbow' + s], 'Spine')
            bone(side + 'ForeArm', J['elbow' + s], J['wrist' + s], side + 'Arm')
            bone(side + 'Hand', J['wrist' + s], J['wrist' + s] + (J['wrist' + s] - J['elbow' + s]) * 0.4, side + 'ForeArm')
            bone(side + 'UpLeg', J['hip' + s], J['knee' + s], 'Hips')
            bone(side + 'Leg', J['knee' + s], J['ankle' + s], side + 'UpLeg')
        bpy.ops.object.mode_set(mode='OBJECT')
        bpy.ops.object.select_all(action='DESELECT')
        obj.select_set(True); ao.select_set(True)
        bpy.context.view_layer.objects.active = ao
        bpy.ops.object.parent_set(type='ARMATURE_AUTO')
        cfg = dict(cfg, rig=True, _fallback=True)
        for mod in list(obj.modifiers):
            obj.modifiers.remove(mod)
    tmp_world = obj.matrix_world.copy()
    me = obj.data
    bm = bmesh.new(); bm.from_mesh(me)
    bm.faces.ensure_lookup_table()
    part_of_face = []
    if cfg['rig']:
        gname = {g.index: g.name for g in obj.vertex_groups}
        dl = bm.verts.layers.deform.active
        pelvis = (J['hipL'] + J['hipR']) / 2
        for f in bm.faces:
            score = {}
            if dl is not None:
                for v in f.verts:
                    for gi, w in v[dl].items():
                        pn = BONE2PART.get(gname.get(gi, ''), None)
                        if pn is None:
                            nm = gname.get(gi, '')
                            if 'LeftHand' in nm: pn = 'farmL'
                            elif 'RightHand' in nm: pn = 'farmR'
                            else: pn = 'torso'
                        score[pn] = score.get(pn, 0) + w
            if not score:
                # no weights (bone heat failed on this island): nearest joint segment
                c = tmp_world @ f.calc_center_median()
                segs = [('torso', pelvis, J['head'])]
                for s in 'LR':
                    segs += [('uarm' + s, J['shoulder' + s], J['elbow' + s]), ('farm' + s, J['elbow' + s], J['wrist' + s]),
                             ('thigh' + s, J['hip' + s], J['knee' + s]), ('shin' + s, J['knee' + s], J['ankle' + s])]
                part_of_face.append(min(segs, key=lambda sg: seg_dist(c, sg[1], sg[2]))[0])
            else:
                part_of_face.append(max(score, key=score.get))
    else:
        pelvis = (J['hipL'] + J['hipR']) / 2
        H = J['head'].z
        caps = [('torso', pelvis + Vector((0, 0, -0.02 * H)), J['neck'], 0.13 * H),
                ('torso', J['neck'], J['head'], 0.06 * H)]
        for s in 'LR':
            caps += [('uarm' + s, J['shoulder' + s], J['elbow' + s], 0.035 * H),
                     ('farm' + s, J['elbow' + s], J['wrist' + s] + (J['wrist' + s] - J['elbow' + s]) * 0.45, 0.03 * H),
                     ('thigh' + s, J['hip' + s], J['knee' + s], 0.06 * H),
                     ('shin' + s, J['knee' + s], J['ankle' + s] + Vector((0, 0, -0.08 * H)), 0.05 * H)]
        for f in bm.faces:
            c = tmp_world @ f.calc_center_median()
            best, bd = 'torso', 1e9
            for name, a, b, r in caps:
                d = seg_dist(c, a, b) - r
                if d < bd:
                    best, bd = name, d
            part_of_face.append(best)
    # ------------------------------------------------ split into one object per part
    objs = {}
    for pn in PARTS:
        bm2 = bm.copy()
        bm2.faces.ensure_lookup_table()
        kill = [f for i, f in enumerate(bm2.faces) if part_of_face[i] != pn]
        bmesh.ops.delete(bm2, geom=kill, context='FACES')
        m2 = bpy.data.meshes.new(pn)
        bm2.to_mesh(m2); bm2.free()
        for mat in me.materials:
            m2.materials.append(mat)
        o2 = bpy.data.objects.new(pn, m2)
        o2.matrix_world = tmp_world
        bpy.context.scene.collection.objects.link(o2)
        objs[pn] = o2
    bm.free()
    total = sum(len(o.data.polygons) for o in objs.values())
    ratio = min(1.0, cfg['tris'] / max(1, total))
    tex = P(*cfg['tex']) if cfg.get('tex') else None
    corners = {}
    for pn, o in objs.items():
        if len(o.data.polygons) == 0:
            corners[pn] = []
            continue
        bpy.context.view_layer.objects.active = o
        if ratio < 1:
            mod = o.modifiers.new('dec', 'DECIMATE'); mod.ratio = ratio; mod.use_collapse_triangulate = True
            bpy.ops.object.select_all(action='DESELECT'); o.select_set(True)
            bpy.ops.object.modifier_apply(modifier=mod.name)
        corners[pn] = corner_data(o, lambda m, i: {}, tex, 70, cfg)
    # ------------------------------------------------ canonical pose: arms hang down (slightly out)
    rz = Matrix.Rotation(math.radians(cfg['rotZ']), 3, 'Z')
    for k in J:
        J[k] = rz @ J[k]
    for pn in corners:
        corners[pn] = [(tuple(rz @ Vector(p)), tuple(rz @ Vector(n)), c) for p, n, c in corners[pn]]
    for s, sign in (('L', 1), ('R', -1)):
        sh = J['shoulder' + s]
        cur = (J['elbow' + s] - sh).normalized()
        want = Vector((sign * math.sin(math.radians(7)), 0, -math.cos(math.radians(7))))
        q = cur.rotation_difference(want)
        R = q.to_matrix()
        for pn in ('uarm' + s, 'farm' + s):
            corners[pn] = [(tuple(R @ (Vector(p) - sh) + sh), tuple(R @ Vector(n)), c) for p, n, c in corners[pn]]
        J['elbow' + s] = R @ (J['elbow' + s] - sh) + sh
        J['wrist' + s] = R @ (J['wrist' + s] - sh) + sh
    # ------------------------------------------------ normalise height, feet at 0, pelvis centred
    allz = [p[2] for cs in corners.values() for p, _, _ in cs]
    zmin, zmax = min(allz), max(allz)
    pelvis = (J['hipL'] + J['hipR']) / 2
    s = cfg['height'] / (zmax - zmin)
    T = lambda v: Vector(((v[0] - pelvis.x) * s, (v[1] - pelvis.y) * s, (v[2] - zmin) * s))
    for pn in corners:
        corners[pn] = [(tuple(T(p)), n, c) for p, n, c in corners[pn]]
    for k in J:
        J[k] = T(J[k])
    pelvis = (J['hipL'] + J['hipR']) / 2
    piv = {'torso': pelvis, 'uarmL': J['shoulderL'], 'farmL': J['elbowL'], 'uarmR': J['shoulderR'],
           'farmR': J['elbowR'], 'thighL': J['hipL'], 'shinL': J['kneeL'], 'thighR': J['hipR'], 'shinR': J['kneeR']}
    parts = []
    for pn in PARTS:
        cs = [(to_three(p), to_three(n), c) for p, n, c in corners[pn]]
        parts.append(dict(name=pn, pivot=to_three(piv[pn]), parent=PARENT[pn], corners=cs))
    print(cfg['name'], 'tris', sum(len(p['corners']) for p in parts) // 3,
          {p['name']: len(p['corners']) // 3 for p in parts})
    return dict(kind='char', height=cfg['height'], hipY=to_three(pelvis)[1],
                wrist=[to_three(J['wristL']), to_three(J['wristR'])], parts=parts)



# ---------------------------------------------------------------- textured people (Models/NPCs)
# These are proper textured models. Most aren't rigged, so the joints are found from the geometry,
# T/A-pose arms are swung down with a smooth (blended) shoulder, faces are assigned to the 9 rigid
# parts with capsules, and every character's textures are packed into one atlas (assets/people/*.jpg).
PEOPLE_OUT = os.path.join(ROOT, 'assets', 'people.bin')
PEOPLE_TEX = os.path.join(ROOT, 'assets', 'people')
CIT = ('citizens', 'source', 'Citizen NPC.fbx')
NPCS = [
    dict(name='tony', file=('tony', 'rp_eric_rigged_001_yup_t.fbx'), height=1.84, tris=3600, hd=True),
    dict(name='reba', file=('reba', 'source', 'AnimeGirl_01_2023.fbx'), height=1.70, tris=3600, hd=True),
    dict(name='boss', file=('gangster-main', 'source', 'x', 'Gangster', 'GANGSTER.fbx'), height=1.83, tris=3600, hd=True),
    dict(name='gangster', file=('gangster', 'source', 'x', 'Gangster', 'Gangster by Propshop', 'Gangster by Propshop.obj'), height=1.84, tris=3600, hd=True),
    dict(name='crew', file=('gangster-rebasgang', 'source', 'x', 'Street Gangster by PP', 'GG.fbx'), height=1.82, tris=3600, hd=True),
] + [dict(name='homie%d' % (i + 1), file=('gangster-inbackground', 'source', 'meixcan gangster.fbx'), mesh=n, height=None, tris=1300)
     for i, n in enumerate(['unnamed', 'unnamed.001', 'unnamed.002'])] \
  + [dict(name='cit%02d' % i, file=CIT, mesh='Citizen 00amza_%03d' % i, height=None, tris=1700) for i in range(1, 15)]


def find_tex(path, root):
    """textures referenced by absolute paths from the author's machine: look for the file name in the zip instead"""
    if path and os.path.exists(path):
        return path
    if not path:
        return None
    want = os.path.basename(path.replace('\\', '/')).lower()
    for r, _, fs in os.walk(root):
        for f in fs:
            if f.lower() == want:
                return os.path.join(r, f)
    return None


def mat_tex(mat, root):
    if not mat or not mat.node_tree:
        return None
    best, score = None, -1
    for n in mat.node_tree.nodes:
        if n.type == 'TEX_IMAGE' and n.image:
            nm = (n.image.name + n.image.filepath).lower()
            if any(k in nm for k in ('normal', 'rough', 'metal', '_ao', 'opacity', 'emissive', 'occlusion', 'specular', 'gloss', 'mask')):
                continue
            p = find_tex(bpy.path.abspath(n.image.filepath), root)
            if not p:
                continue
            sc = 2 if any(k in nm for k in ('albedo', 'basecolor', 'diffuse', 'color', 'dif')) else 1
            if sc > score:
                best, score = p, sc
    return best


def load_pixels(path, w, h):
    img = bpy.data.images.load(path, check_existing=False)
    img.scale(w, h)
    a = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(a)
    bpy.data.images.remove(img)
    return a.reshape(h, w, 4)


def rot_z(deg):
    c, s_ = math.cos(math.radians(deg)), math.sin(math.radians(deg))
    return np.array([[c, -s_, 0], [s_, c, 0], [0, 0, 1]])


def rodrigues(a, b, t=1.0):
    """rotation matrix turning unit vector a towards b by fraction t"""
    a = a / np.linalg.norm(a); b = b / np.linalg.norm(b)
    ax = np.cross(a, b); sn = np.linalg.norm(ax); cs = float(np.dot(a, b))
    ang = math.atan2(sn, cs) * t
    if sn < 1e-8:
        return np.eye(3)
    k = ax / sn
    K = np.array([[0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0]])
    return np.eye(3) + math.sin(ang) * K + (1 - math.cos(ang)) * (K @ K)


def seg_dist_np(P, a, b):
    ab = b - a
    t = np.clip(((P - a) @ ab) / max(float(ab @ ab), 1e-12), 0, 1)
    return np.linalg.norm(a + t[:, None] * ab - P, axis=1)


RIG_NAMES = {
    'shoulder': ['{S}Arm', 'upperarm_{s}', 'mixamorig:{S}Arm'], 'elbow': ['{S}ForeArm', 'lowerarm_{s}', 'mixamorig:{S}ForeArm'],
    'wrist': ['{S}Hand', 'hand_{s}', 'mixamorig:{S}Hand'], 'hip': ['{S}UpLeg', 'thigh_{s}', 'mixamorig:{S}UpLeg'],
    'knee': ['{S}Leg', 'calf_{s}', 'mixamorig:{S}Leg'], 'ankle': ['{S}Foot', 'foot_{s}', 'mixamorig:{S}Foot'],
}


def rig_joints(arm):
    mw = arm.matrix_world
    bones = {b.name.lower(): b for b in arm.data.bones}
    def find(cands):
        for c in cands:
            if c.lower() in bones:
                return np.array(mw @ bones[c.lower()].head_local)
        return None
    J = {}
    for side, s in (('Left', 'l'), ('Right', 'r')):
        for k, cands in RIG_NAMES.items():
            v = find([c.format(S=side, s=s) for c in cands])
            if v is None:
                return None
            J[k + s.upper()] = v
    neck = find(['Neck', 'neck', 'neck_01'])
    top = find(['HeadTop_End', 'head_end'])
    head = find(['Head', 'head'])
    if neck is None or head is None:
        return None
    J['neck'] = neck
    J['head'] = top if top is not None else head + (head - neck) * 1.6
    return J


def estimate_joints(P, H):
    """joints of an un-rigged T/A-pose human: feet at z=0, facing -Y, left hand on +X"""
    def sl(z0, z1):
        return P[(P[:, 2] > z0 * H) & (P[:, 2] < z1 * H)]
    chest = sl(0.68, 0.74)
    xs = np.sort(np.abs(chest[:, 0]))
    cw = 0.0
    for x in xs:
        if x - cw > 0.012 * H:
            break
        cw = x
    cw = max(cw, 0.07 * H)
    yc = float(chest[:, 1].mean()) if len(chest) else 0.0
    J = {'neck': np.array([0, yc, 0.865 * H]), 'head': np.array([0, yc, H])}
    for s, sign in (('L', 1), ('R', -1)):
        S = np.array([sign * max(0.8 * cw, 0.075 * H), yc, 0.815 * H])
        arm = P[(P[:, 0] * sign > cw + 0.03 * H) & (P[:, 2] > 0.33 * H)]
        E = arm[np.argmax(arm[:, 0] * sign)] if len(arm) else np.array([sign * 0.46 * H, yc, 0.81 * H])
        d = (E - S) / max(np.linalg.norm(E - S), 1e-6)
        Wr = E - d * 0.10 * H
        J['shoulder' + s] = S; J['wrist' + s] = Wr; J['elbow' + s] = S + (Wr - S) * 0.52
        legs = sl(0.24, 0.32); legs = legs[legs[:, 0] * sign > 0]
        kx, ky = (float(legs[:, 0].mean()), float(legs[:, 1].mean())) if len(legs) else (sign * 0.06 * H, yc)
        J['knee' + s] = np.array([kx, ky, 0.285 * H])
        J['hip' + s] = np.array([sign * max(abs(kx) * 1.05, 0.05 * H), yc, 0.52 * H])
        an = sl(0.05, 0.1); an = an[an[:, 0] * sign > 0]
        ax_, ay_ = (float(an[:, 0].mean()), float(an[:, 1].mean())) if len(an) else (kx, ky)
        J['ankle' + s] = np.array([ax_, ay_, 0.045 * H])
    return J


def capsules(J, H):
    pelvis = (J['hipL'] + J['hipR']) / 2
    caps = [('torso', pelvis + np.array([0, 0, -0.02 * H]), J['neck'], 0.13 * H), ('torso', J['neck'], J['head'], 0.06 * H)]
    for s in 'LR':
        caps += [('uarm' + s, J['shoulder' + s], J['elbow' + s], 0.035 * H),
                 ('farm' + s, J['elbow' + s], J['wrist' + s] + (J['wrist' + s] - J['elbow' + s]) * 0.45, 0.03 * H),
                 ('thigh' + s, J['hip' + s], J['knee' + s], 0.06 * H),
                 ('shin' + s, J['knee' + s], J['ankle' + s] + np.array([0, 0, -0.08 * H]), 0.05 * H)]
    return caps


def part_scores(P, J, H):
    sc = {}
    for name, a, b, r in capsules(J, H):
        d = seg_dist_np(P, a, b) - r
        sc[name] = np.minimum(sc[name], d) if name in sc else d
    return sc


def convert_npc(cfg):
    reset()
    path = P(*cfg['file'])
    root = P(cfg['file'][0])
    import_file(path)
    arm = next((o for o in bpy.context.scene.objects if o.type == 'ARMATURE'), None)
    J = rig_joints(arm) if arm else None
    for o in list(bpy.context.scene.objects):
        if o.type == 'MESH':
            mw = o.matrix_world.copy(); o.parent = None; o.matrix_world = mw
            for mod in list(o.modifiers): o.modifiers.remove(mod)
    for o in list(bpy.context.scene.objects):
        if o.type != 'MESH' or not len(o.data.polygons) or (cfg.get('mesh') and o.name != cfg['mesh']):
            bpy.data.objects.remove(o)
    obj = join_meshes(selected_meshes())
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    decimate(obj, cfg['tris'])
    me = obj.data
    me.use_auto_smooth = True; me.auto_smooth_angle = math.radians(70)
    me.calc_normals_split(); me.calc_loop_triangles()
    nt = len(me.loop_triangles)
    tl = np.empty(nt * 3, dtype=np.int64); me.loop_triangles.foreach_get('loops', tl)
    tm = np.empty(nt, dtype=np.int64); me.loop_triangles.foreach_get('material_index', tm)
    lv = np.empty(len(me.loops), dtype=np.int64); me.loops.foreach_get('vertex_index', lv)
    co = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    ln = np.empty(len(me.loops) * 3); me.loops.foreach_get('normal', ln); ln = ln.reshape(-1, 3)
    uv = np.zeros(len(me.loops) * 2)
    if me.uv_layers.active:
        me.uv_layers.active.data.foreach_get('uv', uv)
    uv = uv.reshape(-1, 2)
    CP = co[lv[tl]].copy()          # corner positions (nt*3, 3)
    CN = ln[tl].copy()              # corner normals
    CU = uv[tl].copy()              # corner uvs
    CM = np.repeat(tm, 3)           # corner material
    # ------------------------------------------------ texture atlas (one image per character)
    A = 1024
    mats = list(me.materials) or [None]
    used = sorted(set(int(x) for x in tm))
    K = len(used)
    cols_, rows_ = (1, 1) if K == 1 else (2, 1) if K == 2 else (2, 2)
    cw_, ch_ = A // cols_, A // rows_
    atlas = np.zeros((A, A, 4), dtype=np.float32); atlas[:, :, 3] = 1
    for k, mi in enumerate(used):
        cx, cy = (k % cols_) * cw_, (k // cols_) * ch_
        tp = mat_tex(mats[mi] if mi < len(mats) else None, root)
        if tp:
            atlas[cy:cy + ch_, cx:cx + cw_] = load_pixels(tp, cw_, ch_)
        else:
            c = material_color(mats[mi] if mi < len(mats) else None)
            atlas[cy:cy + ch_, cx:cx + cw_, :3] = c
        sel = CM == mi
        u = CU[sel, 0]; v = CU[sel, 1]
        if u.size and (u.min() < -0.01 or u.max() > 1.01 or v.min() < -0.01 or v.max() > 1.01):
            print('  note: uvs outside 0..1 in', cfg['name'], 'mat', mi, round(float(u.min()), 2), round(float(u.max()), 2))
        u = np.mod(u, 1.0); v = np.mod(v, 1.0)
        CU[sel, 0] = (cx + 1.0 + u * (cw_ - 2)) / A
        CU[sel, 1] = (cy + 1.0 + v * (ch_ - 2)) / A
    # ------------------------------------------------ orientation: face -Y, left hand on +X
    def apply(R):
        nonlocal CP, CN, J
        CP = CP @ R.T; CN = CN @ R.T
        if J: J = {k: R @ v for k, v in J.items()}
    if J:
        if (J['shoulderL'] - J['shoulderR'])[1] ** 2 > (J['shoulderL'] - J['shoulderR'])[0] ** 2:
            apply(rot_z(90))
        if J['shoulderL'][0] < J['shoulderR'][0]:
            apply(rot_z(180))
    else:
        ext = CP.max(0) - CP.min(0)
        if ext[1] > ext[0] * 1.1:
            apply(rot_z(90))
        z0, H0 = CP[:, 2].min(), np.ptp(CP[:, 2])
        foot = CP[CP[:, 2] < z0 + 0.035 * H0]; ank = CP[(CP[:, 2] > z0 + 0.08 * H0) & (CP[:, 2] < z0 + 0.12 * H0)]
        if len(foot) and len(ank):
            ay = ank[:, 1].mean()
            if (foot[:, 1].max() - ay) > (ay - foot[:, 1].min()):  # toes point to +Y: turn around
                apply(rot_z(180))
    # feet on the ground, centred
    zmin = CP[:, 2].min()
    off = np.array([(CP[:, 0].min() + CP[:, 0].max()) / 2 if not J else (J['shoulderL'][0] + J['shoulderR'][0]) / 2, 0.0, zmin])
    CP = CP - off
    if J:
        J = {k: v - off for k, v in J.items()}
    H = float(CP[:, 2].max())
    if not J:
        J = estimate_joints(CP, H)
    # ------------------------------------------------ faces -> parts (in the original pose, limbs are well apart)
    FC = CP.reshape(-1, 3, 3).mean(axis=1)
    sc = part_scores(FC, J, H)
    names = list(sc.keys())
    S_ = np.stack([sc[n] for n in names], axis=1)
    face_part = [names[i] for i in np.argmin(S_, axis=1)]
    # ------------------------------------------------ swing the arms down (blended shoulders = no ugly seams)
    vs = part_scores(CP, J, H)
    for s, sign in (('L', 1), ('R', -1)):
        Sh, Wr = J['shoulder' + s], J['wrist' + s]
        cur = Wr - Sh
        want = np.array([sign * math.sin(math.radians(7)), 0.0, -math.cos(math.radians(7))])
        s_arm = np.minimum(vs['uarm' + s], vs['farm' + s])
        s_other = np.minimum.reduce([vs['torso'], vs['thighL'], vs['thighR'], vs['shinL'], vs['shinR'], np.minimum(vs['uarmR' if s == 'L' else 'uarmL'], vs['farmR' if s == 'L' else 'farmL'])])
        w = np.clip(0.5 + (s_other - s_arm) / (0.05 * H), 0, 1)
        w = w * w * (3 - 2 * w)
        # faces that belong to the arm move fully, so the rigid parts stay whole
        fp = np.repeat(np.array([fpn in ('uarm' + s, 'farm' + s) for fpn in face_part]), 3)
        w = np.where(fp, np.maximum(w, 0.85), np.minimum(w, 0.6))
        w = np.where(fp, 1.0, w) if True else w
        idx = np.nonzero(w > 1e-3)[0]
        for i in idx:
            R = rodrigues(cur, want, float(w[i]))
            CP[i] = Sh + R @ (CP[i] - Sh)
            CN[i] = R @ CN[i]
        R = rodrigues(cur, want)
        J['elbow' + s] = Sh + R @ (J['elbow' + s] - Sh)
        J['wrist' + s] = Sh + R @ (J['wrist' + s] - Sh)
    # ------------------------------------------------ scale + pivots + output
    sc_ = (cfg['height'] / H) if cfg.get('height') else 1.0
    pelvis = (J['hipL'] + J['hipR']) / 2
    T = lambda v: np.array([(v[0] - pelvis[0]) * sc_, (v[1] - pelvis[1]) * sc_, v[2] * sc_])
    CP = np.stack([(CP[:, 0] - pelvis[0]) * sc_, (CP[:, 1] - pelvis[1]) * sc_, CP[:, 2] * sc_], axis=1)
    J = {k: T(v) for k, v in J.items()}
    pelvis = (J['hipL'] + J['hipR']) / 2
    CN = CN / np.maximum(np.linalg.norm(CN, axis=1, keepdims=True), 1e-9)
    # vertex colour fallback (Low preset / before the texture arrives): the atlas, blurred a bit
    small = atlas.reshape(64, A // 64, 64, A // 64, 4).mean(axis=(1, 3))
    piv = {'torso': pelvis, 'uarmL': J['shoulderL'], 'farmL': J['elbowL'], 'uarmR': J['shoulderR'],
           'farmR': J['elbowR'], 'thighL': J['hipL'], 'shinL': J['kneeL'], 'thighR': J['hipR'], 'shinR': J['kneeR']}
    parts = []
    fpa = np.array(face_part)
    for pn in PARTS:
        fi = np.nonzero(fpa == pn)[0]
        ci = (fi[:, None] * 3 + np.arange(3)[None, :]).reshape(-1)
        cs, uvs = [], []
        for i in ci:
            u, v = CU[i]
            c = small[min(63, int(v * 64)), min(63, int(u * 64))]
            cs.append((to_three(tuple(CP[i])), to_three(tuple(CN[i])), (float(c[0]), float(c[1]), float(c[2]), NORMAL / 255)))
            uvs.append((float(u), float(v)))
        parts.append(dict(name=pn, pivot=to_three(tuple(piv[pn])), parent=PARENT[pn], corners=cs, uvs=uvs))
    # ------------------------------------------------ the atlas images
    os.makedirs(PEOPLE_TEX, exist_ok=True)
    sc0 = bpy.context.scene
    sc0.view_settings.view_transform = 'Standard'; sc0.view_settings.look = 'None'
    sc0.view_settings.exposure = 0; sc0.view_settings.gamma = 1
    sc0.render.image_settings.file_format = 'JPEG'; sc0.render.image_settings.quality = 80; sc0.render.image_settings.color_mode = 'RGB'
    for suffix, size in (('', 512), ('_hd', 1024)) if cfg.get('hd') else (('', 512),):
        img = bpy.data.images.new(cfg['name'] + suffix, A, A, alpha=False)
        img.pixels.foreach_set(atlas.reshape(-1))
        if size != A:
            img.scale(size, size)
        img.save_render(os.path.join(PEOPLE_TEX, cfg['name'] + suffix + '.jpg'), scene=sc0)
        bpy.data.images.remove(img)
    print(cfg['name'], 'tris', sum(len(p['corners']) for p in parts) // 3, 'H', round(H * sc_, 2),
          {p['name']: len(p['corners']) // 3 for p in parts})
    if os.environ.get('MT_DEBUG_OBJ'):
        dump_obj(cfg['name'], parts)
    return dict(kind='char', height=round(H * sc_, 3), hipY=to_three(tuple(pelvis))[1], tex=cfg['name'], hd=bool(cfg.get('hd')),
                wrist=[to_three(tuple(J['wristL'])), to_three(tuple(J['wristR']))], parts=parts)


def dump_obj(name, parts):
    d = os.environ['MT_DEBUG_OBJ']
    os.makedirs(d, exist_ok=True)
    with open(os.path.join(d, name + '.obj'), 'w') as f:
        f.write('mtllib %s.mtl\nusemtl m\n' % name)
        n = 0
        for p in parts:
            for (pp, nn, cc), (u, v) in zip(p['corners'], p['uvs']):
                f.write('v %.4f %.4f %.4f\nvt %.5f %.5f\n' % (pp[0], pp[1], pp[2], u, v))
            for i in range(0, len(p['corners']), 3):
                f.write('f %d/%d %d/%d %d/%d\n' % (n + i + 1, n + i + 1, n + i + 2, n + i + 2, n + i + 3, n + i + 3))
            n += len(p['corners'])
    with open(os.path.join(d, name + '.mtl'), 'w') as f:
        f.write('newmtl m\nmap_Kd %s\n' % os.path.join(PEOPLE_TEX, name + '.jpg'))

# ---------------------------------------------------------------- write
def write(models, path):
    header = {'version': 2, 'models': {}}
    blobs = []
    off = 0

    def push(b):
        nonlocal off
        pad = (-len(b)) % 4
        b = b + b'\0' * pad
        blobs.append(b)
        o = off
        off += len(b)
        return o

    for name, m in models.items():
        qs = 0.0
        for p in m['parts']:
            pv = p['pivot']
            for c in p['corners']:
                for i in range(3):
                    qs = max(qs, abs(c[0][i] - pv[i]))
        qs = qs * 1.0001 + 1e-6
        mh = {k: v for k, v in m.items() if k not in ('parts', 'atlas')}
        mh['qs'] = qs
        mh['parts'] = []
        for p in m['parts']:
            cs = p['corners']
            n = len(cs)
            pv = p['pivot']
            pos = np.array([[c[0][i] - pv[i] for i in range(3)] for c in cs], dtype=np.float64).reshape(-1)
            nor = np.array([c[1] for c in cs], dtype=np.float64).reshape(-1)
            col = np.array([c[2] for c in cs], dtype=np.float64).reshape(-1)
            pq = np.clip(np.round(pos / qs * 32767), -32767, 32767).astype('<i2').tobytes()
            nq = np.clip(np.round(nor * 127), -127, 127).astype('i1').tobytes()
            cq = np.clip(np.round(col * 255), 0, 255).astype('u1').tobytes()
            ph = dict(name=p['name'], pivot=[round(x, 4) for x in pv], parent=p['parent'], count=n,
                      p=push(pq), n=push(nq), c=push(cq))
            if p.get('uvs') is not None:
                uq = np.clip(np.round(np.array(p['uvs'], dtype=np.float64).reshape(-1) * 65535), 0, 65535).astype('<u2').tobytes()
                ph['u'] = push(uq)
            mh['parts'].append(ph)
        header['models'][name] = mh
    hj = json.dumps(header, separators=(',', ':')).encode()
    hj += b' ' * ((-len(hj)) % 4)
    with open(path, 'wb') as f:
        f.write(b'MTM1')
        f.write(struct.pack('<I', len(hj)))
        f.write(hj)
        for b in blobs:
            f.write(b)
    print('wrote', path, os.path.getsize(path), 'bytes')


def main():
    extract_all()
    people = {}
    for c in ([] if 'cars' in sys.argv else NPCS):
        if len(sys.argv) > 1 and sys.argv[-1] not in ('people', '--') and False:
            continue
        people[c['name']] = convert_npc(c)
    if people:
        write(people, PEOPLE_OUT)
    if 'people' in sys.argv:
        return  # blender -b -P tools/convert_models.py -- people  (only the textured characters)
    models, ultra = {}, {}
    for c in CARS:
        models[c['name']], ultra[c['name']] = convert_car(c)
    for c in PROPS:
        models[c['name']], ultra[c['name']] = convert_prop(c)
    for c in CHARS:
        models[c['name']] = convert_char(c)
    write(models, OUT)
    write(ultra, OUT_ULTRA)


main()
