"""
Sketchfab models -> assets/models_sf.bin, without Blender (numpy + Pillow only):

  python3 tools/sketchfab_convert.py <downloads dir>

<downloads dir> holds dl_<uid>/model.glb for every model listed in MODELS below (Sketchfab's "Download 3D model",
glTF binary). Every model here is CC Attribution; the credits are in the README and in assets/models_sf.json.

What it does, the same tricks as convert_models.py:
  * Bakes material colours + texture samples into per-vertex colours (no textures at runtime).
  * Finds the body paint (a named material, or the dominant colour of a textured body) so cars can be resprayed;
    dark glass, rubber and lights get their shader flags.
  * Pulls the wheels out as their own parts (by node name, or as the round loose pieces at the four corners), with
    the far-distance LOD keeping them baked in.
  * Splits a person into the game's 9 rigid parts (torso, upper/fore arms, thighs, shins) by measuring where the
    arms leave the body, so they animate like everybody else.
  * Quantises positions to int16, normals to int8, colours to uint8 (same MTM1 format as models.bin).
"""
import sys, os, json, struct, io, colorsys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT = os.environ.get('SF_OUT') or os.path.join(ROOT, 'assets', 'models_sf.bin')

PAINT, TINT, RUBBER, EMIT, METAL, WIN, GLASS, NORMAL = 0, 64, 96, 128, 160, 192, 224, 255
GLASSC = (.07, .09, .12)

# name -> where it comes from and how to fit it into the game
MODELS = {
    # a boxy 80s four-door: named wheels, a "Chassis" paint material
    'sf_sedan': dict(uid='aeb2699532b4402e8b75ec8888b800b9', kind='car', rotY=0, length=4.1, wheels='named',
                     wheelNames={'FL_Wheel': 'wheelFL', 'FR_Wheel': 'wheelFR', 'RL_Wheel': 'wheelRL', 'RR_Wheel': 'wheelRR'},
                     mats={'Chassis': dict(flag=PAINT), 'Bumpers': dict(flag=NORMAL), 'Brake_lights': dict(flag=EMIT, color=(.9, .08, .06)),
                           'Turn_lights': dict(flag=EMIT, color=(1, .55, 0)), 'Front_lights': dict(flag=EMIT, color=(1, .96, .85)),
                           'Windows': dict(flag=GLASS, color=GLASSC), 'Tire': dict(flag=RUBBER), 'material': dict(flag=METAL),
                           'Mirror': dict(flag=METAL), 'Handler': dict(flag=METAL)}),
    # four textured cars in one file (one node each)
    'sf_car1': dict(uid='a6052152abde4da1bb103f09eb1b8b7c', node='car1', kind='car', rotY=180, length=4.45, wheels='loose', paint='grey', wheelColor='radial'),
    'sf_car2': dict(uid='a6052152abde4da1bb103f09eb1b8b7c', node='car2', kind='car', rotY=180, length=5.1, wheels='loose', paint='grey', wheelColor='radial'),
    'sf_car4': dict(uid='a6052152abde4da1bb103f09eb1b8b7c', node='car4', kind='car', rotY=180, length=4.75, wheels='loose', paint='grey', wheelColor='radial'),
    # the Highway Hog's new look (keeps the procedural chopper's seat + bars)
    'chopper': dict(uid='38a3b1f8cdb24a049d2430520eb9882a', kind='bike', rotY=-90, length=2.45, wheels='loose', paint='tank',
                    meta=dict(bike=dict(seatY=0.72, seatZ=-0.4, barY=1.23, barZ=0.18, fz=0.883, rz=-0.844, r=0.34))),
    # the Riptide 32's new look: waterline at y 0, the blue hull takes the colour you pick at the moon pool
    'speedboat': dict(uid='b14f55c6133447b483a96730f3f61a24', kind='boat', rotY=0, length=7.4, draft=0.42, paint='hull',
                      meta=dict(seat=[0.45, 0.66, -0.8])),
    # a man in a suit (Little Havana's lawyers, Brickell's bankers)
    'cit15': dict(uid='7668c90721144544b3a929edf9eeac9c', kind='char', height=1.8, skipMats=['floor__0']),
}


# CC BY 4.0 ("CC Attribution" on Sketchfab): title, author, link. Also in the README and assets/models_sf.json.
CREDITS = {
    'aeb2699532b4402e8b75ec8888b800b9': ('Low-Poly Sedan car', 'scailman'),
    'a6052152abde4da1bb103f09eb1b8b7c': ('low-poly Cars', 'MaX3Dd'),
    '38a3b1f8cdb24a049d2430520eb9882a': ('Low Poly Motorcycle 001', 'ROH3D (roh3d)'),
    'b14f55c6133447b483a96730f3f61a24': ('Speedboat / Racing Motor Boat - Low Poly', 'wallstreetgoat'),
    '7668c90721144544b3a929edf9eeac9c': ('Man In Suit', 'jetsu'),
}


# ---------------------------------------------------------------- GLB
CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


def qmat(q):
    x, y, z, w = q
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])


class GLB:
    def __init__(self, path):
        b = open(path, 'rb').read()
        assert b[:4] == b'glTF', path
        off = 12
        while off < len(b):
            ln, ty = struct.unpack_from('<II', b, off)
            ch = b[off + 8: off + 8 + ln]
            if ty == 0x4E4F534A: self.J = json.loads(ch)
            elif ty == 0x004E4942: self.BIN = ch
            off += 8 + ln
        self.nodes = self.J.get('nodes', [])
        self.parent = {c: i for i, n in enumerate(self.nodes) for c in n.get('children', [])}
        self.texc = {}

    def acc(self, i):
        a = self.J['accessors'][i]
        bv = self.J['bufferViews'][a['bufferView']]
        dt, nc, cnt = CT[a['componentType']], NC[a['type']], a['count']
        start, stride, isz = bv.get('byteOffset', 0) + a.get('byteOffset', 0), bv.get('byteStride', 0), np.dtype(CT[a['componentType']]).itemsize * NC[a['type']]
        if stride and stride != isz:
            raw = np.frombuffer(self.BIN, np.uint8, count=stride * (cnt - 1) + isz, offset=start)
            out = np.stack([np.frombuffer(raw[k * stride:k * stride + isz].tobytes(), dt) for k in range(cnt)])
        else:
            out = np.frombuffer(self.BIN, dt, count=cnt * nc, offset=start)
            out = out.reshape(cnt, nc) if nc > 1 else out
        out = out.astype(np.float64)
        if a.get('normalized') and dt != np.float32: out = out / np.iinfo(dt).max
        return out

    def local(self, i):
        n = self.nodes[i]
        if 'matrix' in n: return np.array(n['matrix'], dtype=np.float64).reshape(4, 4).T
        M = np.eye(4)
        M[:3, :3] = qmat(n.get('rotation', [0, 0, 0, 1])) @ np.diag(n.get('scale', [1, 1, 1]))
        M[:3, 3] = n.get('translation', [0, 0, 0])
        return M

    def world(self, i):
        M = self.local(i)
        while i in self.parent:
            i = self.parent[i]
            M = self.local(i) @ M
        return M

    def texture(self, ti):
        from PIL import Image
        if ti in self.texc: return self.texc[ti]
        t = self.J['textures'][ti]
        src = t.get('source')
        if src is None:
            for e in (t.get('extensions') or {}).values(): src = e.get('source', src)
        im = self.J['images'][src]
        bv = self.J['bufferViews'][im['bufferView']]
        data = self.BIN[bv.get('byteOffset', 0): bv.get('byteOffset', 0) + bv['byteLength']]
        arr = np.asarray(Image.open(io.BytesIO(data)).convert('RGB'), dtype=np.float64) / 255
        self.texc[ti] = arr
        return arr

    # every triangle: world-space corners, normals, colours, material name, node name
    def triangles(self, node_filter=None, skip_mats=()):
        P, N, C, M, NN = [], [], [], [], []
        for i, n in enumerate(self.nodes):
            if 'mesh' not in n: continue
            name = n.get('name', '')
            if node_filter and not name.startswith(node_filter): continue
            W = self.world(i)
            NM = np.linalg.inv(W[:3, :3]).T
            for pr in self.J['meshes'][n['mesh']]['primitives']:
                if pr.get('mode', 4) != 4: continue
                mi = pr.get('material')
                mat = self.J['materials'][mi] if mi is not None else {}
                mname = mat.get('name', '')
                if mname in skip_mats: continue
                A = pr['attributes']
                pos = self.acc(A['POSITION']) @ W[:3, :3].T + W[:3, 3]
                idx = self.acc(pr['indices']).astype(np.int64).reshape(-1, 3) if 'indices' in pr else np.arange(len(pos)).reshape(-1, 3)
                p = pos[idx]
                if 'NORMAL' in A:
                    nr = (self.acc(A['NORMAL']) @ NM.T)[idx]
                else:
                    fn = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
                    nr = np.repeat(fn[:, None, :], 3, 1)
                nr = nr / (np.linalg.norm(nr, axis=2, keepdims=True) + 1e-12)
                pb = mat.get('pbrMetallicRoughness', {})
                col = np.tile(np.array(pb.get('baseColorFactor', [1, 1, 1, 1])[:3]), (len(idx), 3, 1))
                if 'baseColorTexture' in pb and 'TEXCOORD_0' in A:
                    tex = self.texture(pb['baseColorTexture']['index'])
                    uv = self.acc(A['TEXCOORD_0'])[idx]
                    H, Wd = tex.shape[:2]
                    # each corner: the texel a third of the way in towards the middle of its triangle (keeps a
                    # triangle's colour its own instead of bleeding across a seam in the atlas)
                    uvc = uv * 0.7 + uv.mean(1, keepdims=True) * 0.3
                    u = np.clip(((uvc[..., 0] % 1) * Wd).astype(int), 0, Wd - 1)
                    v = np.clip(((uvc[..., 1] % 1) * H).astype(int), 0, H - 1)
                    col = col * tex[v, u]
                if 'COLOR_0' in A:
                    col = col * self.acc(A['COLOR_0'])[idx][..., :3]
                P.append(p); N.append(nr); C.append(col); M += [mname] * len(idx); NN += [name] * len(idx)
        return np.concatenate(P), np.concatenate(N), np.concatenate(C), np.array(M), np.array(NN)


def lum(c): return 0.299 * c[..., 0] + 0.587 * c[..., 1] + 0.114 * c[..., 2]


def rot_y(a, deg):
    t = np.radians(deg)
    R = np.array([[np.cos(t), 0, np.sin(t)], [0, 1, 0], [-np.sin(t), 0, np.cos(t)]])
    return a @ R.T


# ---------------------------------------------------------------- loose wheels: round pieces touching the ground
def components(P):
    q = np.round(P.reshape(-1, 3) * 2000).astype(np.int64)
    _, inv = np.unique(q, axis=0, return_inverse=True)
    inv = inv.reshape(-1, 3)
    par = np.arange(inv.max() + 1)

    def find(a):
        while par[a] != a:
            par[a] = par[par[a]]
            a = par[a]
        return a
    for t in inv:
        r0 = find(t[0])
        for k in (1, 2):
            r = find(t[k])
            if r != r0: par[r] = r0
    roots = np.array([find(t[0]) for t in inv])
    return roots


def find_wheels(P, kind):
    """{name: triangle mask} for the wheels, by loose part (tyre + rim + hub, grouped round each axle)"""
    lo, hi = P.reshape(-1, 3).min(0), P.reshape(-1, 3).max(0)
    H, L = hi[1] - lo[1], hi[2] - lo[2]
    roots = components(P)
    wheels = {}
    cand = []
    for r in np.unique(roots):
        m = roots == r
        q = P[m].reshape(-1, 3)
        a, b = q.min(0), q.max(0)
        sy, sz, sx = b[1] - a[1], b[2] - a[2], b[0] - a[0]
        if a[1] > lo[1] + 0.08 * H or sy < 0.18 * H or sy > 0.75 * H: continue      # touches the ground, wheel-sized
        if abs(sz - sy) > 0.35 * sy or sx > 0.9 * sy: continue                       # round from the side, not too wide
        cand.append(((a + b) / 2, sy / 2, m))
    for c, rad, m in cand:
        if kind == 'bike': key = 'wheelF' if c[2] > 0 else 'wheelR'
        else: key = 'wheel' + ('F' if c[2] > 0 else 'R') + ('L' if c[0] > 0 else 'R')
        if key in wheels: wheels[key] = (wheels[key][0], max(wheels[key][1], rad), wheels[key][2] | m)
        else: wheels[key] = (c, rad, m)
    # the small loose bits inside each wheel (hub caps, spokes, nuts)
    C = P.mean(1)
    for key, (c, rad, m) in list(wheels.items()):
        for r in np.unique(roots):
            mm = roots == r
            if (mm & m).any(): continue
            q = P[mm].reshape(-1, 3)
            a, b = q.min(0), q.max(0)
            if (b[1] - a[1]) > rad * 2.05 or (b[2] - a[2]) > rad * 2.05: continue
            cc = (a + b) / 2
            if np.hypot(cc[1] - c[1], cc[2] - c[2]) < rad * 0.6 and abs(cc[0] - c[0]) < rad * 0.8: m = m | mm
        wheels[key] = (c, rad, m)
    want = 2 if kind == 'bike' else 4
    return {k: v[2] for k, v in wheels.items()} if len(wheels) == want else {}


# ---------------------------------------------------------------- paint: the dominant body colour
def dominant(C, P, mask):
    area = np.linalg.norm(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]), axis=1)
    cc = C.mean(1)
    l = lum(cc)
    ok = mask & (l > 0.08) & (l < 0.96)
    bins = np.clip((cc * 8).astype(int), 0, 7)
    key = bins[:, 0] * 64 + bins[:, 1] * 8 + bins[:, 2]
    w = np.bincount(key[ok], weights=area[ok], minlength=512)
    k = int(w.argmax())
    sel = ok & (key == k)
    return (cc[sel] * area[sel, None]).sum(0) / area[sel].sum()


# ---------------------------------------------------------------- a person: 9 rigid parts
PARTS = ['torso', 'uarmL', 'farmL', 'uarmR', 'farmR', 'thighL', 'shinL', 'thighR', 'shinR']


def split_char(P, H):
    C = P.mean(1)
    V = P.reshape(-1, 3)
    hipY, kneeY, elbowY, shY = 0.49 * H, 0.275 * H, 0.63 * H, 0.80 * H
    # where the arms leave the body: the widest gap in |x| at each height between the hips and the armpits
    ys, xs = [], []
    for y in np.arange(0.40 * H, 0.76 * H, 0.02 * H):
        band = np.sort(np.abs(V[(V[:, 1] >= y) & (V[:, 1] < y + 0.02 * H), 0]))
        band = band[(band > 0.055 * H) & (band < 0.19 * H)]
        if len(band) < 2: continue
        g = np.diff(band)
        i = int(g.argmax())
        if g[i] > 0.012 * H:
            ys.append(y + 0.01 * H); xs.append((band[i] + band[i + 1]) / 2)
    ys, xs = np.array(ys), np.array(xs)
    split = lambda y: np.interp(y, ys, xs) if len(ys) else 0.1 * H
    ax = np.abs(C[:, 0])
    arm = (ax > np.where(C[:, 1] > ys.max() if len(ys) else shY, 0.085 * H, split(C[:, 1]))) & (C[:, 1] < shY + 0.02 * H) & (C[:, 1] > 0.38 * H)
    part = np.zeros(len(P), dtype=int)
    left = C[:, 0] > 0
    part[arm & left & (C[:, 1] >= elbowY)] = 1
    part[arm & left & (C[:, 1] < elbowY)] = 2
    part[arm & ~left & (C[:, 1] >= elbowY)] = 3
    part[arm & ~left & (C[:, 1] < elbowY)] = 4
    legs = ~arm & (C[:, 1] < hipY)
    part[legs & left & (C[:, 1] >= kneeY)] = 5
    part[legs & left & (C[:, 1] < kneeY)] = 6
    part[legs & ~left & (C[:, 1] >= kneeY)] = 7
    part[legs & ~left & (C[:, 1] < kneeY)] = 8

    def mx(mask, y0, y1):
        q = C[mask & (C[:, 1] >= y0) & (C[:, 1] < y1)]
        return q.mean(0) if len(q) else None
    piv = {}
    for s, (u, f, th, sh) in (('L', (1, 2, 5, 6)), ('R', (3, 4, 7, 8))):
        sg = 1 if s == 'L' else -1
        a = mx(part == u, shY - 0.08 * H, shY + 0.02 * H)
        piv['uarm' + s] = [a[0] if a is not None else sg * 0.089 * H, 0.783 * H, a[2] if a is not None else 0]
        e = mx((part == u) | (part == f), elbowY - 0.02 * H, elbowY + 0.02 * H)
        piv['farm' + s] = [e[0] if e is not None else sg * 0.106 * H, elbowY, e[2] if e is not None else 0]
        t = mx(part == th, hipY - 0.06 * H, hipY)
        piv['thigh' + s] = [t[0] if t is not None else sg * 0.057 * H, hipY, 0]
        k = mx((part == th) | (part == sh), kneeY - 0.02 * H, kneeY + 0.02 * H)
        piv['shin' + s] = [k[0] if k is not None else sg * 0.067 * H, kneeY, k[2] if k is not None else 0]
    piv['torso'] = [0, hipY, 0]
    wrist = []
    for f, sg in ((2, 1), (4, -1)):
        w = mx(part == f, 0.50 * H, 0.56 * H)
        wrist.append([float(x) for x in (w if w is not None else [sg * 0.115 * H, 0.53 * H, 0])])
    return part, piv, wrist, hipY


# ---------------------------------------------------------------- one model
def convert(name, cfg, dl):
    g = GLB(os.path.join(dl, 'dl_' + cfg['uid'], 'model.glb'))
    P, N, C, M, NN = g.triangles(cfg.get('node'), cfg.get('skipMats', ()))
    P = rot_y(P, cfg.get('rotY', 0)); N = rot_y(N, cfg.get('rotY', 0))
    lo, hi = P.reshape(-1, 3).min(0), P.reshape(-1, 3).max(0)
    s = cfg['height'] / (hi[1] - lo[1]) if cfg['kind'] == 'char' else cfg['length'] / (hi[2] - lo[2])
    P = P * s
    lo, hi = lo * s, hi * s
    off = np.array([-(lo[0] + hi[0]) / 2, -lo[1], -(lo[2] + hi[2]) / 2])
    if cfg['kind'] == 'boat':
        q = P.reshape(-1, 3)
        mid = q[np.abs(q[:, 2] - (lo[2] + hi[2]) / 2) < 0.3 * (hi[2] - lo[2])]
        off[1] = -mid[:, 1].min() - cfg.get('draft', 0.5)
    P = P + off
    F = np.full(len(P), NORMAL)
    # flags + colours by material
    for mname, mc in cfg.get('mats', {}).items():
        sel = M == mname
        F[sel] = mc.get('flag', NORMAL)
        if 'color' in mc: C[sel] = mc['color']
    C[F == PAINT] = 1.0
    out = dict(kind=cfg['kind'] if cfg['kind'] != 'boat' else 'car')
    parts = []
    if cfg['kind'] == 'char':
        H = cfg['height']
        part, piv, wrist, hipY = split_char(P, H)
        for i, pn in enumerate(PARTS):
            sel = part == i
            parts.append(dict(name=pn, pivot=[float(x) for x in piv[pn]], parent=[-1, 0, 1, 0, 3, -1, 5, -1, 7][i], P=P[sel], N=N[sel], C=C[sel], F=F[sel]))
        out.update(height=H, hipY=float(hipY), wrist=wrist)
        out['counts'] = {pn: int((part == i).sum()) for i, pn in enumerate(PARTS)}
    else:
        wheel = {}
        if cfg.get('wheels') == 'named':
            for pre, wn in cfg['wheelNames'].items(): wheel[wn] = np.char.startswith(NN.astype(str), pre)
        elif cfg.get('wheels') == 'loose':
            wheel = find_wheels(P, cfg['kind'])
        inw = np.zeros(len(P), bool)
        for m in wheel.values(): inw |= m
        body = ~inw
        Hh = P[..., 1].max()
        cc, cl = C.mean(1), lum(C.mean(1))
        sat = cc.max(1) - cc.min(1)
        cy = P.mean(1)[:, 1]
        if cfg['kind'] == 'car':
            # dark, grey, up top: the windows
            F[body & (cy > 0.5 * Hh) & (cl < 0.2) & (sat < 0.08) & (F == NORMAL)] = GLASS
        if cfg.get('paint') == 'grey':
            # the bodywork is a grey texture with the shading painted in: keep the shading, let the game pick the colour
            sel = body & (sat < 0.12) & (cl > 0.1) & (cl < 0.85) & (cy > 0.2 * Hh) & (cy < 0.9 * Hh) & (F == NORMAL)
            ref = np.median(cl[sel])
            C[sel] = np.clip(cl[sel] / ref * 0.8, 0.05, 1.0)[:, None, None]
            F[sel] = PAINT
            out['paint'] = 'grey %.2f' % ref
        if cfg.get('paint') == 'hull':
            # the blue below the deck line is the hull
            sel = body & (cc[:, 2] > cc[:, 0] + 0.08) & (sat > 0.08) & (cy < 0.8) & (F == NORMAL)
            ref = np.percentile(cl[sel], 75)
            C[sel] = np.clip(cl[sel] / ref * 0.85, 0.05, 1.0)[:, None, None]
            F[sel] = PAINT
            out['paint'] = 'hull %d tris' % sel.sum()
        if cfg.get('paint') == 'tank':
            # a black bike with a gold tank: the tank (the only warm colour on it) takes the paint
            sel = body & (cc[:, 0] > cc[:, 2] + 0.15) & (sat > 0.2) & (F == NORMAL)
            ref = np.percentile(cl[sel], 75)
            C[sel] = np.clip(cl[sel] / ref * 0.85, 0.05, 1.0)[:, None, None]
            F[sel] = PAINT
            out['paint'] = 'tank %d tris' % sel.sum()
        if cfg.get('wheelColor') == 'radial':
            # tyre round the outside, a silver hub in the middle (the texture's rim doesn't survive 3 samples a triangle)
            for wn, m in wheel.items():
                q = P[m].reshape(-1, 3)
                c = (q.min(0) + q.max(0)) / 2
                R = (q[:, 1].max() - q[:, 1].min()) / 2
                rr = np.hypot(P[m][..., 1] - c[1], P[m][..., 2] - c[2])
                C[m] = np.where((rr > 0.66 * R)[..., None], np.array([.07, .07, .075]), np.array([.62, .63, .66]))
                F[m] = RUBBER
        if cfg.get('paint') == 'dominant':
            dom = dominant(C, P, body & (P.mean(1)[:, 1] > 0.25 * (hi[1] - lo[1])))
            d = np.linalg.norm(C - dom, axis=2).mean(1)
            sel = body & (d < 0.13) & (F == NORMAL)
            g_ = np.clip(lum(C[sel]) / max(lum(dom), 1e-3) * 0.85, 0.05, 1.0)
            C[sel] = g_[..., None]
            F[sel] = PAINT
            out['paint'] = '#%02x%02x%02x' % tuple(int(min(1, x / 0.85) * 255) for x in dom)
        if cfg['kind'] in ('car', 'bike'):
            # dark bits of a wheel are rubber, the rest of it is metal
            cl = lum(C.mean(1))
            F[inw & (cl < 0.16) & (F == NORMAL)] = RUBBER
            F[inw & (cl >= 0.16) & (F == NORMAL)] = METAL
            # red at the back is the tail lights
            red = body & (C.mean(1)[:, 0] > 0.5) & (C.mean(1)[:, 1] < 0.3) & (C.mean(1)[:, 2] < 0.3) & (P.mean(1)[:, 2] < -0.4 * cfg['length']) & (F == NORMAL)
            F[red] = EMIT
        parts.append(dict(name='body', pivot=[0, 0, 0], parent=-1, P=P[body], N=N[body], C=C[body], F=F[body]))
        if wheel:
            parts.append(dict(name='lod', pivot=[0, 0, 0], parent=-1, P=P, N=N, C=C, F=F))
            for wn in sorted(wheel):
                m = wheel[wn]
                q = P[m].reshape(-1, 3)
                c = (q.min(0) + q.max(0)) / 2
                parts.append(dict(name=wn, pivot=[round(float(x), 4) for x in c], parent=-1, P=P[m], N=N[m], C=C[m], F=F[m]))
        q = P.reshape(-1, 3)
        out['dims'] = [float(x) for x in (q.max(0) - q.min(0))]
        out['wheels'] = sorted(wheel)
    out['parts'] = parts
    out['tris'] = int(len(P))
    out.update(cfg.get('meta', {}))   # seat / handlebar positions for the game (VEH.seat, bikeInfo)
    return out


def write(models, path):
    header = {'version': 2, 'models': {}}
    blobs, off = [], 0

    def push(b):
        nonlocal off
        b = b + b'\0' * ((-len(b)) % 4)
        blobs.append(b)
        o = off
        off += len(b)
        return o
    for name, m in models.items():
        qs = max(float(np.abs(p['P'] - np.array(p['pivot'])).max()) for p in m['parts'] if len(p['P'])) * 1.0001 + 1e-6
        mh = {k: v for k, v in m.items() if k not in ('parts', 'counts', 'tris', 'wheels', 'paint')}
        mh['qs'] = qs
        mh['parts'] = []
        for p in m['parts']:
            n = len(p['P']) * 3
            pos = (p['P'] - np.array(p['pivot'])).reshape(-1)
            col = np.concatenate([p['C'], np.repeat((p['F'] / 255.0)[:, None, None], 3, 1)], axis=2).reshape(-1)
            ph = dict(name=p['name'], pivot=[round(float(x), 4) for x in p['pivot']], parent=p['parent'], count=n,
                      p=push(np.clip(np.round(pos / qs * 32767), -32767, 32767).astype('<i2').tobytes()),
                      n=push(np.clip(np.round(p['N'].reshape(-1) * 127), -127, 127).astype('i1').tobytes()),
                      c=push(np.clip(np.round(col * 255), 0, 255).astype('u1').tobytes()))
            mh['parts'].append(ph)
        header['models'][name] = mh
    hj = json.dumps(header, separators=(',', ':')).encode()
    hj += b' ' * ((-len(hj)) % 4)
    with open(path, 'wb') as f:
        f.write(b'MTM1'); f.write(struct.pack('<I', len(hj))); f.write(hj)
        for b in blobs: f.write(b)
    print('wrote', path, os.path.getsize(path), 'bytes')


def main():
    dl = sys.argv[1]
    only = sys.argv[2:] or list(MODELS)
    out, info = {}, {}
    for name in only:
        m = convert(name, MODELS[name], dl)
        out[name] = m
        info[name] = dict(tris=m['tris'], dims=m.get('dims'), wheels=m.get('wheels'), paint=m.get('paint'), counts=m.get('counts'),
                          pivots={p['name']: p['pivot'] for p in m['parts']}, hipY=m.get('hipY'), wrist=m.get('wrist'))
        print(name, json.dumps(info[name]))
    write(out, OUT)
    for name in info:
        uid = MODELS[name]['uid']
        t, a = CREDITS[uid]
        info[name]['credit'] = dict(title=t, author=a, url='https://sketchfab.com/3d-models/' + uid, license='CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/)',
                                    changes='scaled, re-centred, texture colours baked into vertex colours, wheels/limbs split into parts, quantised')
    json.dump(info, open(OUT.replace('.bin', '.json'), 'w'), indent=1)


if __name__ == '__main__':
    main()
