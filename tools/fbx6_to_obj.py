"""
Tiny converter for *old* binary FBX files (version 6.x) that Blender refuses to import.
Writes an OBJ + MTL next to the output path.  Usage:  python3 fbx6_to_obj.py in.fbx out.obj
Only what the game needs: meshes, transforms, UVs, per-polygon materials, diffuse colours + textures.
"""
import struct, zlib, sys, os, math


def read_nodes(data, off, end, ver):
    nodes = []
    while off < end:
        if ver >= 7500:
            eo, np_, pl = struct.unpack_from('<QQQ', data, off); off += 24
        else:
            eo, np_, pl = struct.unpack_from('<III', data, off); off += 12
        nl = data[off]; off += 1
        if eo == 0:
            break
        name = data[off:off + nl].decode('latin1'); off += nl
        props = []
        for _ in range(np_):
            t = chr(data[off]); off += 1
            if t == 'Y': props.append(struct.unpack_from('<h', data, off)[0]); off += 2
            elif t == 'C': props.append(bool(data[off])); off += 1
            elif t == 'I': props.append(struct.unpack_from('<i', data, off)[0]); off += 4
            elif t == 'F': props.append(struct.unpack_from('<f', data, off)[0]); off += 4
            elif t == 'D': props.append(struct.unpack_from('<d', data, off)[0]); off += 8
            elif t == 'L': props.append(struct.unpack_from('<q', data, off)[0]); off += 8
            elif t in 'fdlib':
                n, enc, cl = struct.unpack_from('<III', data, off); off += 12
                raw = data[off:off + cl]; off += cl
                if enc == 1: raw = zlib.decompress(raw)
                fmt = {'f': 'f', 'd': 'd', 'l': 'q', 'i': 'i', 'b': 'B'}[t]
                props.append(list(struct.unpack('<%d%s' % (n, fmt), raw)))
            elif t in 'SR':
                n = struct.unpack_from('<I', data, off)[0]; off += 4
                raw = data[off:off + n]; off += n
                props.append(raw.decode('latin1') if t == 'S' else raw)
            else:
                raise ValueError('bad prop type %r' % t)
        children = read_nodes(data, off, eo, ver) if off < eo else []
        nodes.append({'name': name, 'props': props, 'children': children})
        off = eo
    return nodes


def child(n, name):
    for c in n['children']:
        if c['name'] == name:
            return c
    return None


def children(n, name):
    return [c for c in n['children'] if c['name'] == name]


def arr(node):
    # FBX 7 stores arrays as one array property; FBX 6 as many scalar properties
    if node is None:
        return None
    p = node['props']
    return p[0] if len(p) == 1 and isinstance(p[0], list) else p


def props60(n):
    out = {}
    p = child(n, 'Properties60') or child(n, 'Properties70')
    if not p:
        return out
    for c in p['children']:
        if c['props']:
            out[c['props'][0]] = c['props'][3:] if len(c['props']) > 3 else c['props'][1:]
    return out


def clean(s):
    return s.split('\x00\x01')[0].replace('Model::', '').replace('Material::', '').replace('Texture::', '')


def euler_matrix(rx, ry, rz):
    rx, ry, rz = (math.radians(a) for a in (rx, ry, rz))
    cx, sx, cy, sy, cz, sz = math.cos(rx), math.sin(rx), math.cos(ry), math.sin(ry), math.cos(rz), math.sin(rz)
    # FBX default rotation order XYZ: R = Rz * Ry * Rx
    return [[cz * cy, cz * sy * sx - sz * cx, cz * sy * cx + sz * sx],
            [sz * cy, sz * sy * sx + cz * cx, sz * sy * cx - cz * sx],
            [-sy, cy * sx, cy * cx]]


def main(src, dst):
    data = open(src, 'rb').read()
    ver = struct.unpack_from('<I', data, 23)[0]
    root = {'children': read_nodes(data, 27, len(data), ver)}
    objs = child(root, 'Objects')
    conns = child(root, 'Connections')
    links = []
    for c in (conns['children'] if conns else []):
        if c['name'] == 'Connect' and len(c['props']) >= 3:
            links.append((clean(c['props'][1]), clean(c['props'][2])))
    mats, texs = {}, {}
    for n in objs['children']:
        if n['name'] == 'Material':
            p = props60(n)
            col = p.get('DiffuseColor') or p.get('Diffuse') or [0.8, 0.8, 0.8]
            mats[clean(n['props'][0])] = {'col': [float(x) for x in col[:3]], 'tex': None}
        if n['name'] == 'Texture':
            fn = child(n, 'RelativeFilename') or child(n, 'FileName')
            if fn and fn['props']:
                texs[clean(n['props'][0])] = os.path.basename(fn['props'][0].replace('\\', '/'))
    for a, b in links:
        if a in texs and b in mats and not mats[b]['tex']:
            mats[b]['tex'] = texs[a]
    base = os.path.splitext(dst)[0]
    out = open(dst, 'w')
    mtl = open(base + '.mtl', 'w')
    out.write('mtllib %s\n' % os.path.basename(base + '.mtl'))
    for name, m in mats.items():
        mtl.write('newmtl %s\nKd %.4f %.4f %.4f\n' % (name.replace(' ', '_'), *m['col']))
        if m['tex']:
            mtl.write('map_Kd %s\n' % m['tex'])
    vbase, tbase = 1, 1
    for n in objs['children']:
        if n['name'] != 'Model' or len(n['props']) < 2 or n['props'][1] != 'Mesh':
            continue
        name = clean(n['props'][0])
        V = child(n, 'Vertices'); P = child(n, 'PolygonVertexIndex')
        if not V or not P:
            continue
        verts = arr(V); idx = [int(x) for x in arr(P)]
        p = props60(n)
        t = [float(x) for x in (p.get('Lcl Translation') or [0, 0, 0])[:3]]
        r = [float(x) for x in (p.get('Lcl Rotation') or [0, 0, 0])[:3]]
        s = [float(x) for x in (p.get('Lcl Scaling') or [1, 1, 1])[:3]]
        R = euler_matrix(*r)
        out.write('o %s\n' % name.replace(' ', '_'))
        for i in range(0, len(verts), 3):
            x, y, z = verts[i] * s[0], verts[i + 1] * s[1], verts[i + 2] * s[2]
            wx = R[0][0] * x + R[0][1] * y + R[0][2] * z + t[0]
            wy = R[1][0] * x + R[1][1] * y + R[1][2] * z + t[1]
            wz = R[2][0] * x + R[2][1] * y + R[2][2] * z + t[2]
            out.write('v %.5f %.5f %.5f\n' % (wx, wy, wz))
        # uvs
        uvl = child(n, 'LayerElementUV')
        uv, uvi, uvmap = None, None, None
        if uvl:
            uv = arr(child(uvl, 'UV'))
            ui = child(uvl, 'UVIndex')
            uvi = [int(x) for x in arr(ui)] if ui else None
            uvmap = child(uvl, 'MappingInformationType')['props'][0]
            for i in range(0, len(uv), 2):
                out.write('vt %.5f %.5f\n' % (uv[i], uv[i + 1]))
        # materials of this model, in connection order
        mlist = [a for a, b in links if b == name and a in mats]
        ml = child(n, 'LayerElementMaterial')
        pmat = None
        if ml:
            mm = child(ml, 'Materials')
            pmat = [int(x) for x in arr(mm)] if mm else None
            if child(ml, 'MappingInformationType')['props'][0] == 'AllSame':
                pmat = [pmat[0] if pmat else 0] * len(idx)
        poly, corner, pi, cur = [], 0, 0, None
        for k, vi in enumerate(idx):
            last = vi < 0
            if last: vi = ~vi
            ti = None
            if uv is not None:
                if uvmap == 'ByPolygonVertex': ti = uvi[k] if uvi else k
                else: ti = vi
            poly.append((vi, ti))
            if last:
                mi = pmat[pi] if pmat and pi < len(pmat) else 0
                mname = mlist[mi] if mi < len(mlist) else (mlist[0] if mlist else None)
                if mname != cur and mname:
                    out.write('usemtl %s\n' % mname.replace(' ', '_')); cur = mname
                out.write('f ' + ' '.join('%d/%d' % (a + vbase, b + tbase) if b is not None else '%d' % (a + vbase) for a, b in poly) + '\n')
                poly = []; pi += 1
        vbase += len(verts) // 3
        if uv is not None: tbase += len(uv) // 2
    out.close(); mtl.close()
    print('wrote', dst, 'materials', len(mats), 'textures', sum(1 for m in mats.values() if m['tex']))


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
