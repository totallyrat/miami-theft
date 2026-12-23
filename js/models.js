import * as THREE from './three.js';

// ===================================================================== GeoBuilder
// Collects flat-shaded, vertex-coloured triangles. Colour alpha = material flag:
// 0 paint, 64 paint2, 128 emissive, 192 windows/skin, 255 plain.
// colour-alpha material flags (decoded as alpha*8 in the shaders)
export const F = { PAINT: 0, CURTAIN: 32, PAINT2: 64, TINT: 64, RUBBER: 96, EMIT: 128, METAL: 160, WIN: 192, SKIN: 192, GLASS: 224, PLAIN: 255,
  // plain surfaces with a texture of their own (still 8 = "plain" once decoded, so anything that only looks at the flag is unaffected)
  ASPH: 254, WALK: 253, GRASS: 252, SAND: 251, WOOD: 250, BRICK: 249, STUCCO: 248, STONE: 247, ROOF: 246, LEAF: 245, CLOTH: 244, CARPET: 243 };
// window styles: F.WIN + 0..7 (sash, deco pairs, ribbon, shutters, factory, picture, arched, stone office) and
// curtain walls: F.CURTAIN + 0..4 (grid, blades, bands, frameless, diagrid)
const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _e1 = new THREE.Vector3(), _e2 = new THREE.Vector3();

export class GeoBuilder {
  // vertex data lives in growable typed arrays (a JS number array costs 8 bytes per value; the whole
  // city is millions of triangles, so this keeps the build from eating gigabytes)
  constructor() { this.n = 0; this.cap = 0; this.P = null; this.N = null; this.C = null; this.mat = null; this.stack = []; }
  get count() { return this.n; }
  _grow(need) {
    if (this.n + need <= this.cap) return;
    const cap = Math.max(768, this.cap * 2, this.n + need);
    const P = new Float32Array(cap * 3), N = new Int8Array(cap * 3), C = new Uint8Array(cap * 4);
    if (this.P) { P.set(this.P.subarray(0, this.n * 3)); N.set(this.N.subarray(0, this.n * 3)); C.set(this.C.subarray(0, this.n * 4)); }
    this.P = P; this.N = N; this.C = C; this.cap = cap;
  }
  push(m) { this.stack.push(this.mat); const nm = new THREE.Matrix4(); if (this.mat) nm.copy(this.mat).multiply(m); else nm.copy(m); this.mat = nm; return this; }
  pop() { this.mat = this.stack.pop() || null; return this; }
  translate(x, y, z) { return this.push(new THREE.Matrix4().makeTranslation(x, y, z)); }
  rotY(a) { return this.push(new THREE.Matrix4().makeRotationY(a)); }
  rotX(a) { return this.push(new THREE.Matrix4().makeRotationX(a)); }
  rotZ(a) { return this.push(new THREE.Matrix4().makeRotationZ(a)); }
  _c(color) {
    if (Array.isArray(color)) return color;
    return [(color >> 16) & 255, (color >> 8) & 255, color & 255];
  }
  // hot path (millions of calls while the city is built): no per-triangle allocations
  tri(a, b, c, color, flag = 255) {
    const m = this.mat;
    let ax = a[0], ay = a[1], az = a[2], bx = b[0], by = b[1], bz = b[2], cx = c[0], cy = c[1], cz = c[2];
    if (m) {
      const e = m.elements;
      let x = ax, y = ay, z = az, w = 1 / (e[3] * x + e[7] * y + e[11] * z + e[15]);
      ax = (e[0] * x + e[4] * y + e[8] * z + e[12]) * w; ay = (e[1] * x + e[5] * y + e[9] * z + e[13]) * w; az = (e[2] * x + e[6] * y + e[10] * z + e[14]) * w;
      x = bx; y = by; z = bz; w = 1 / (e[3] * x + e[7] * y + e[11] * z + e[15]);
      bx = (e[0] * x + e[4] * y + e[8] * z + e[12]) * w; by = (e[1] * x + e[5] * y + e[9] * z + e[13]) * w; bz = (e[2] * x + e[6] * y + e[10] * z + e[14]) * w;
      x = cx; y = cy; z = cz; w = 1 / (e[3] * x + e[7] * y + e[11] * z + e[15]);
      cx = (e[0] * x + e[4] * y + e[8] * z + e[12]) * w; cy = (e[1] * x + e[5] * y + e[9] * z + e[13]) * w; cz = (e[2] * x + e[6] * y + e[10] * z + e[14]) * w;
    }
    const e1x = bx - ax, e1y = by - ay, e1z = bz - az, e2x = cx - ax, e2y = cy - ay, e2z = cz - az;
    let nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
    const l2 = nx * nx + ny * ny + nz * nz;
    if (l2 < 1e-12) return;
    const il = 127 / Math.sqrt(l2);
    nx = Math.round(nx * il); ny = Math.round(ny * il); nz = Math.round(nz * il);
    let r, g, bl;
    if (Array.isArray(color)) { r = color[0]; g = color[1]; bl = color[2]; } else { r = (color >> 16) & 255; g = (color >> 8) & 255; bl = color & 255; }
    this._grow(3);
    const P = this.P, N = this.N, C = this.C;
    let k = this.n * 3, kc = this.n * 4;
    P[k] = ax; P[k + 1] = ay; P[k + 2] = az; P[k + 3] = bx; P[k + 4] = by; P[k + 5] = bz; P[k + 6] = cx; P[k + 7] = cy; P[k + 8] = cz;
    for (let i = 0; i < 3; i++, k += 3, kc += 4) {
      N[k] = nx; N[k + 1] = ny; N[k + 2] = nz;
      C[kc] = r; C[kc + 1] = g; C[kc + 2] = bl; C[kc + 3] = flag;
    }
    this.n += 3;
  }
  // a triangle with its own normals (round things look round instead of faceted)
  triN(a, b, c, na, nb, nc, color, flag = 255) {
    const k = this.n;
    this.tri(a, b, c, color, flag);
    if (this.n === k) return;
    const m = this.mat, N = this.N; let o = k * 3;
    for (const v of [na, nb, nc]) {
      let x = v[0], y = v[1], z = v[2];
      if (m) { const e = m.elements, X = e[0] * x + e[4] * y + e[8] * z, Y = e[1] * x + e[5] * y + e[9] * z, Z = e[2] * x + e[6] * y + e[10] * z; x = X; y = Y; z = Z; }
      const l = 127 / (Math.sqrt(x * x + y * y + z * z) || 1);
      N[o++] = Math.round(x * l); N[o++] = Math.round(y * l); N[o++] = Math.round(z * l);
    }
  }
  quadN(a, b, c, d, na, nb, nc, nd, color, flag) { this.triN(a, b, c, na, nb, nc, color, flag); this.triN(a, c, d, na, nc, nd, color, flag); }
  quad(a, b, c, d, color, flag) { this.tri(a, b, c, color, flag); this.tri(a, c, d, color, flag); }
  // 8 corners: bottom 0(-x,-z) 1(+x,-z) 2(+x,+z) 3(-x,+z), top 4..7 same order
  hexa(v, color, flag = 255, o) {
    const sideCol = (o && o.side !== undefined) ? o.side : color;
    const sideFlag = (o && o.sideFlag !== undefined) ? o.sideFlag : flag;
    if (!o || o.top !== false) this.quad(v[7], v[6], v[5], v[4], (o && o.topCol !== undefined) ? o.topCol : color, (o && o.topFlag !== undefined) ? o.topFlag : flag);
    if (o && o.bottom) this.quad(v[0], v[1], v[2], v[3], color, flag);
    if (!o || o.front !== false) this.quad(v[3], v[2], v[6], v[7], (o && o.frontCol !== undefined) ? o.frontCol : sideCol, (o && o.frontFlag !== undefined) ? o.frontFlag : sideFlag);
    if (!o || o.back !== false) this.quad(v[1], v[0], v[4], v[5], (o && o.backCol !== undefined) ? o.backCol : sideCol, (o && o.backFlag !== undefined) ? o.backFlag : sideFlag);
    if (!o || o.right !== false) this.quad(v[2], v[1], v[5], v[6], sideCol, sideFlag);
    if (!o || o.left !== false) this.quad(v[0], v[3], v[7], v[4], sideCol, sideFlag);
  }
  // axis-aligned box: centre x,z, bottom y0, sizes
  box(x, y0, z, sx, sy, sz, color, flag = 255, o) {
    const a = sx / 2, c = sz / 2, y1 = y0 + sy;
    this.hexa([[x - a, y0, z - c], [x + a, y0, z - c], [x + a, y0, z + c], [x - a, y0, z + c],
      [x - a, y1, z - c], [x + a, y1, z - c], [x + a, y1, z + c], [x - a, y1, z + c]], color, flag, o);
  }
  // box from min/max
  boxMM(x0, y0, z0, x1, y1, z1, color, flag, o) { this.box((x0 + x1) / 2, y0, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, color, flag, o); }
  // tapered box: bottom size (sx,sz) top size (tx,tz), top offset dz
  taper(x, y0, z, sx, sz, h, tx, tz, color, flag = 255, dz = 0, o) {
    const a = sx / 2, c = sz / 2, ta = tx / 2, tc = tz / 2, y1 = y0 + h;
    this.hexa([[x - a, y0, z - c], [x + a, y0, z - c], [x + a, y0, z + c], [x - a, y0, z + c],
      [x - ta, y1, z - tc + dz], [x + ta, y1, z - tc + dz], [x + ta, y1, z + tc + dz], [x - ta, y1, z + tc + dz]], color, flag, o);
  }
  // cylinder / cone along an axis. axis 'y' | 'x' | 'z'
  cyl(x, y, z, r, len, sides, color, flag = 255, axis = 'y', r2 = r, caps = true) {
    const P = (ang, t, rr) => {
      const ca = Math.cos(ang) * rr, sa = Math.sin(ang) * rr;
      if (axis === 'y') return [x + ca, y + t, z + sa];
      if (axis === 'x') return [x + t, y + ca, z + sa];
      return [x + ca, y + sa, z + t];
    };
    const rev = axis === 'y'; // y-axis cylinders need the opposite winding to face outward
    for (let i = 0; i < sides; i++) {
      const a0 = (i / sides) * Math.PI * 2, a1 = ((i + 1) / sides) * Math.PI * 2;
      const p0 = P(a0, 0, r), p1 = P(a1, 0, r), p2 = P(a1, len, r2), p3 = P(a0, len, r2);
      if (sides < 7) { if (rev) this.quad(p0, p3, p2, p1, color, flag); else this.quad(p0, p1, p2, p3, color, flag); }
      else {
        const sl = (r - r2) / (Math.abs(len) || 1), Q = (an) => { const c = Math.cos(an), q = Math.sin(an); return axis === 'y' ? [c, sl, q] : axis === 'x' ? [sl, c, q] : [c, q, sl]; }, n0 = Q(a0), n1 = Q(a1);
        if (rev) this.quadN(p0, p3, p2, p1, n0, n0, n1, n1, color, flag); else this.quadN(p0, p1, p2, p3, n0, n1, n1, n0, color, flag);
      }
      if (caps) {
        const cb = P(0, 0, 0), ct = P(0, len, 0);
        if (rev) { this.tri(cb, p0, p1, color, flag); if (r2 > 0) this.tri(ct, p2, p3, color, flag); }
        else { this.tri(cb, p1, p0, color, flag); if (r2 > 0) this.tri(ct, p3, p2, color, flag); }
      }
    }
  }
  // wheel = tyre + hub, axis along x
  wheel(x, y, z, r, w, tyre = 0x1a1a1a, hub = 0xb8b8b8, sides = 8) {
    if (this.wheelSink) { this.wheelSink.push({ x, y, z, r, w, tyre, hub, sides }); return; } // drawn separately so it can spin
    this.cyl(x - w / 2, y, z, r, w, sides, tyre, 96, 'x');
    this.cyl(x > 0 ? x + w / 2 : x - w / 2 - 0.012, y, z, r * 0.55, 0.012, 6, hub, 160, 'x');
  }
  // flat-shaded ellipsoid (faces, heads, hair)
  sphere(x, y, z, rx, ry, rz, su, sv, color, flag = 255, vFrom = 0, vTo = 1) {
    const P = (i, j) => { const u = (i / su) * Math.PI * 2, v = (vFrom + (j / sv) * (vTo - vFrom)) * Math.PI; return [x + Math.sin(v) * Math.cos(u) * rx, y + Math.cos(v) * ry, z + Math.sin(v) * Math.sin(u) * rz]; };
    for (let i = 0; i < su; i++) for (let j = 0; j < sv; j++) {
      const a = P(i, j), b = P(i + 1, j), c = P(i + 1, j + 1), d = P(i, j + 1);
      if (su < 7) { this.tri(a, b, c, color, flag); this.tri(a, c, d, color, flag); continue; }
      const N = (p) => [(p[0] - x) / (rx * rx), (p[1] - y) / (ry * ry), (p[2] - z) / (rz * rz)], na = N(a), nb = N(b), nc = N(c), nd = N(d);
      this.triN(a, b, c, na, nb, nc, color, flag); this.triN(a, c, d, na, nc, nd, color, flag);
    }
  }
  merge(other) {
    if (!other.n) return;
    this._grow(other.n);
    this.P.set(other.P.subarray(0, other.n * 3), this.n * 3); this.N.set(other.N.subarray(0, other.n * 3), this.n * 3); this.C.set(other.C.subarray(0, other.n * 4), this.n * 4);
    this.n += other.n;
  }
  build() {
    const g = new THREE.BufferGeometry();
    const n = this.n;
    g.setAttribute('position', new THREE.BufferAttribute(this.P ? this.P.slice(0, n * 3) : new Float32Array(0), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.N ? this.N.slice(0, n * 3) : new Int8Array(0), 3, true));
    g.setAttribute('col', new THREE.BufferAttribute(this.C ? this.C.slice(0, n * 4) : new Uint8Array(0), 4, true));
    g.computeBoundingSphere();
    return g;
  }
}

// ===================================================================== binary model loader
// the car factory (cars.js) plugs itself in here: CARS.get(model), .body(model, mask), .has(model)
export const CARS = { get: () => null, body: null, has: () => false };
export const MODELS = {}; // name -> { kind, parts:[{name,pivot,parent,geo}], ... }

// merge = true: only replace parts of models that already exist (the Ultra hi-res pack)
export async function loadModelPack(url, onProgress, merge = false) {
  const res = await fetch(url);
  if (!res.ok) throw new Error('Could not download ' + url);
  const buf = await res.arrayBuffer();
  if (onProgress) onProgress(1);
  const dv = new DataView(buf);
  const jl = dv.getUint32(4, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, jl)));
  const base = 8 + jl;
  for (const name in header.models) {
    const m = header.models[name];
    const parts = m.parts.map((p) => {
      const n = p.count;
      const pq = new Int16Array(buf, base + p.p, n * 3);
      const pos = new Float32Array(n * 3);
      const k = m.qs / 32767;
      for (let i = 0; i < n * 3; i++) pos[i] = pq[i] * k;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(buf, base + p.n, n * 3), 3, true));
      g.setAttribute('col', new THREE.BufferAttribute(new Uint8Array(buf, base + p.c, n * 4), 4, true));
      if (p.u !== undefined) g.setAttribute('aUv', new THREE.BufferAttribute(new Uint16Array(buf, base + p.u, n * 2), 2, true)); // textured people
      g.computeBoundingSphere();
      return { name: p.name, pivot: p.pivot, parent: p.parent, geo: g, count: n };
    });
    if (merge && MODELS[name]) {
      for (const p of parts) {
        const i = MODELS[name].parts.findIndex((q) => q.name === p.name);
        if (i >= 0) MODELS[name].parts[i] = p; else MODELS[name].parts.push(p);
      }
    } else if (!merge) MODELS[name] = Object.assign({}, m, { parts });
  }
  return MODELS;
}

// ===================================================================== procedural vehicles
const GLASS = 0x1b2633, DARK = 0x161616, CHROME = 0xc8c8c8, HEAD = 0xfff4d6, TAIL = 0xe0141a, ORANGE = 0xff8a00;
const GF = 224; // glass flag

// ---------------------------------------------------------------- aircraft (+z = nose, y = 0 on the wheels)
const W_ = 0xf4f4f2;
function fuselage(b, secs, col, flag = F.PAINT) {
  // secs: [z, halfWidth, yBottom, yTop] from tail to nose; lofted as 4-sided hull segments
  for (let i = 0; i < secs.length - 1; i++) {
    const [za, wa, ba, ta] = secs[i], [zb, wb, bb, tb] = secs[i + 1];
    b.hexa([[-wa, ba, za], [wa, ba, za], [wb, bb, zb], [-wb, bb, zb], [-wa, ta, za], [wa, ta, za], [wb, tb, zb], [-wb, tb, zb]], col, flag, { bottom: true, front: i === secs.length - 2, back: i === 0 });
  }
}
function wing(b, z, y, span, root, tip, sweep, col, flag = F.PAINT, t = 0.18, dihedral = 0, main = false) {
  // two tapered panels meeting at x = 0 (main wings go to their own parts so they can break off)
  const B0 = b;
  for (const s of [1, -1]) {
    b = main && B0.parts ? (s > 0 ? B0.parts.wingL : B0.parts.wingR) : B0;
    const xr = 0, xt = s * span / 2, yt = y + dihedral;
    const P = [[xr, y, z - root / 2], [xt, yt, z - sweep - tip / 2], [xt, yt, z - sweep + tip / 2], [xr, y, z + root / 2]];
    const v = s > 0 ? [P[0], P[1], P[2], P[3]] : [P[1], P[0], P[3], P[2]];
    b.hexa([[v[0][0], v[0][1], v[0][2]], [v[1][0], v[1][1], v[1][2]], [v[2][0], v[2][1], v[2][2]], [v[3][0], v[3][1], v[3][2]],
      [v[0][0], v[0][1] + t, v[0][2]], [v[1][0], v[1][1] + t * 0.6, v[1][2]], [v[2][0], v[2][1] + t * 0.6, v[2][2]], [v[3][0], v[3][1] + t, v[3][2]]], col, flag, { bottom: true });
  }
}
function finV(b, z0, z1, y0, h, sweep, col, flag = F.PAINT, t = 0.12) {
  b.hexa([[-t, y0, z0], [t, y0, z0], [t, y0, z1], [-t, y0, z1], [-t * 0.6, y0 + h, z0 - sweep], [t * 0.6, y0 + h, z0 - sweep], [t * 0.6, y0 + h, z0 - sweep + (z1 - z0) * 0.5], [-t * 0.6, y0 + h, z0 - sweep + (z1 - z0) * 0.5]], col, flag);
}
function strut(b, a, c, t, col) {
  const y = new THREE.Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2]), L = y.length();
  y.multiplyScalar(1 / L);
  const x = new THREE.Vector3(0, 0, 1).cross(y).normalize(), z = new THREE.Vector3().crossVectors(x, y);
  b.push(new THREE.Matrix4().makeBasis(x, y, z).setPosition(a[0], a[1], a[2]));
  b.box(0, 0, 0, t, L, t, col);
  b.pop();
}
function gear(b, x, z, r, h, w = 0.18) {
  if (b.parts) { b.parts.gearTop = Math.max(b.parts.gearTop || 0, h); b = b.parts.gear; }
  b.box(x, r, z, 0.08, h - r, 0.08, 0x2a2a2a, F.METAL);
  b.cyl(x - w / 2, r, z, r, w, 8, DARK, F.RUBBER, 'x');
}
const side = (b, s) => (b.parts ? (s > 0 ? b.parts.wingL : b.parts.wingR) : b);
const PLANES = {
  cessna(b) {
    fuselage(b, [[-4.6, 0.12, 1.7, 2.15], [-1.6, 0.45, 1.15, 2.25], [0.2, 0.6, 0.85, 2.4], [2.6, 0.6, 0.85, 2.15], [3.5, 0.45, 1.05, 1.9]], W_, 255);
    // cabin glass + stripes
    for (const s of [1, -1]) {
      const x = s * 0.61;
      const q = (z0, z1, ya, yb, col, fl = 255) => s > 0 ? b.quad([x, ya, z1], [x, ya, z0], [x, yb, z0], [x, yb, z1], col, fl) : b.quad([x, ya, z0], [x, ya, z1], [x, yb, z1], [x, yb, z0], col, fl);
      q(0.4, 2.3, 1.6, 2.25, GLASS); q(-1.6, 3.4, 1.15, 1.35, 0xffffff, F.PAINT);
    }
    b.hexa([[-0.55, 2.15, 2.6], [0.55, 2.15, 2.6], [0.45, 1.85, 3.35], [-0.45, 1.85, 3.35], [-0.55, 2.4, 2.25], [0.55, 2.4, 2.25], [0.45, 2.15, 2.55], [-0.45, 2.15, 2.55]], GLASS);
    b.cyl(0, 1.5, 3.5, 0.32, 0.45, 8, 0x333333, F.METAL, 'z', 0.08);
    wing(b, 1.4, 2.4, 11, 1.6, 1.2, 0.15, W_, 255, 0.16, 0, true);
    for (const s of [1, -1]) { side(b, s).box(s * 5.3, 2.42, 1.3, 0.25, 0.14, 1.2, 0xffffff, F.PAINT); side(b, s).box(s * 5.45, 2.45, 1.3, 0.1, 0.1, 0.2, s > 0 ? 0xff2020 : 0x20ff40, F.EMIT); }
    for (const s of [1, -1]) strut(side(b, s), [s * 0.6, 1.05, 1.5], [s * 2.6, 2.4, 1.4], 0.08, W_);
    wing(b, -4.0, 1.95, 3.6, 1.0, 0.7, 0.2, W_, 255, 0.1);
    finV(b, -4.6, -3.2, 2.1, 1.5, 0.5, 0xffffff, F.PAINT);
    b.box(0, 3.15, -4.75, 0.1, 0.25, 0.25, 0xff2020, F.EMIT);
    gear(b, 1.15, 0.7, 0.32, 1.0); gear(b, -1.15, 0.7, 0.32, 1.0); gear(b, 0, 3.0, 0.26, 1.0, 0.14);
  },
  stunt(b) {
    fuselage(b, [[-3.6, 0.1, 1.2, 1.55], [-1.2, 0.42, 0.75, 1.65], [0.6, 0.5, 0.6, 1.7], [2.2, 0.5, 0.65, 1.55], [3.1, 0.38, 0.85, 1.4]], 0xffffff);
    b.hexa([[-0.38, 1.6, -0.8], [0.38, 1.6, -0.8], [0.38, 1.6, 0.9], [-0.38, 1.6, 0.9], [-0.2, 2.05, -0.5], [0.2, 2.05, -0.5], [0.22, 1.95, 0.6], [-0.22, 1.95, 0.6]], GLASS);
    b.cyl(0, 1.1, 3.1, 0.3, 0.4, 8, 0xd8d8d8, F.METAL, 'z', 0.06);
    wing(b, 0.9, 0.7, 8, 1.8, 1.0, 0.3, 0xffffff, F.PAINT, 0.16, 0, true);
    for (const s of [1, -1]) for (let k = 0; k < 3; k++) side(b, s).box(s * (1.2 + k * 1.1), 0.88, 0.9, 0.45, 0.02, 1.4, 0xffffff); // sunburst stripes
    wing(b, -3.1, 1.25, 3.0, 0.9, 0.6, 0.2, 0xffffff, F.PAINT, 0.08);
    finV(b, -3.6, -2.4, 1.5, 1.2, 0.4, 0x222222, 255);
    gear(b, 0.9, 1.2, 0.28, 0.8); gear(b, -0.9, 1.2, 0.28, 0.8); b.cyl(0, 1.05, -3.4, 0.1, 0.06, 6, DARK, F.RUBBER, 'x');
  },
  jet(b) {
    fuselage(b, [[-7.4, 0.25, 2.1, 2.6], [-4.5, 0.8, 1.2, 2.9], [3.5, 0.85, 1.15, 2.95], [5.8, 0.65, 1.3, 2.55], [7.4, 0.12, 1.85, 2.0]], 0xffffff, 255);
    for (const s of [1, -1]) {
      const x = s * 0.86;
      const q = (z0, z1, ya, yb, col, fl = 255) => s > 0 ? b.quad([x, ya, z1], [x, ya, z0], [x, yb, z0], [x, yb, z1], col, fl) : b.quad([x, ya, z0], [x, ya, z1], [x, yb, z1], [x, yb, z0], col, fl);
      for (let z = -3; z < 3.2; z += 1.1) q(z, z + 0.55, 2.1, 2.5, GLASS);
      q(-7, 6.5, 1.55, 1.75, 0xffffff, F.PAINT);
    }
    b.hexa([[-0.6, 2.35, 5.1], [0.6, 2.35, 5.1], [0.35, 2.0, 6.4], [-0.35, 2.0, 6.4], [-0.62, 2.8, 4.8], [0.62, 2.8, 4.8], [0.4, 2.3, 6.1], [-0.4, 2.3, 6.1]], GLASS);
    wing(b, 0.2, 1.25, 13.5, 3.2, 1.2, 2.3, 0xe8e8e8, 255, 0.22, 0.35, true);
    for (const s of [1, -1]) { b.cyl(s * 1.6, 2.5, -4.4, 0.55, 3.0, 10, 0xe8e8e8, F.METAL, 'z'); b.cyl(s * 1.6, 2.5, -4.42, 0.42, 0.04, 10, 0x222222, 255, 'z'); b.box(s * 1.15, 2.4, -3.3, 0.6, 0.2, 1.2, 0xffffff); }
    finV(b, -7.4, -5.0, 2.7, 3.0, 1.6, 0xffffff, F.PAINT, 0.14);
    wing(b, -8.4, 5.6, 5.0, 1.4, 0.8, 0.7, 0xffffff, 255, 0.1);
    b.box(0, 5.6, -8.6, 0.12, 0.12, 0.3, 0xff2020, F.EMIT);
    gear(b, 1.4, 0.4, 0.38, 1.2, 0.25); gear(b, -1.4, 0.4, 0.38, 1.2, 0.25); gear(b, 0, 5.2, 0.3, 1.25, 0.18);
  },
  airliner(b) {
    // round-ish fuselage: octagonal hull lofted along z
    const R = 2.0, yc = 3.6, L0 = -17, L1 = 16;
    const ring = (z, r, y) => { const p = []; for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; p.push([Math.cos(a) * r, y + Math.sin(a) * r * 1.05, z]); } return p; };
    const secs = [[L0 - 4, 0.35, yc + 1.2], [L0, 1.4, yc + 0.5], [L0 + 4, R, yc], [L1 - 3, R, yc], [L1, 1.5, yc - 0.15], [L1 + 2.2, 0.35, yc - 0.4]];
    for (let i = 0; i < secs.length - 1; i++) {
      const A = ring(...secs[i]), B = ring(...secs[i + 1]);
      for (let k = 0; k < 10; k++) { const k2 = (k + 1) % 10; b.quad(A[k], A[k2], B[k2], B[k], W_); }
    }
    { const A = ring(...secs[0]), E = ring(...secs[secs.length - 1]); for (let k = 1; k < 9; k++) { b.tri(A[0], A[k + 1], A[k], W_); b.tri(E[0], E[k], E[k + 1], W_); } }
    // windows + cheat line + cockpit
    for (const s of [1, -1]) {
      const x = s * (R + 0.02);
      const q = (z0, z1, ya, yb, col, fl = 255) => s > 0 ? b.quad([x, ya, z1], [x, ya, z0], [x, yb, z0], [x, yb, z1], col, fl) : b.quad([x, ya, z0], [x, ya, z1], [x, yb, z1], [x, yb, z0], col, fl);
      q(L0 + 4, L1 - 3, yc + 0.25, yc + 0.75, 0xffffff, F.PAINT);
      for (let z = L0 + 5; z < L1 - 4; z += 2.2) q(z, z + 1.3, yc + 0.9, yc + 1.35, GLASS, F.EMIT);
      q(L1 - 5.5, L1 - 4.4, yc - 0.9, yc + 1.2, 0xd8d8d8, F.METAL); // door
    }
    b.hexa([[-1.0, yc + 0.6, L1 - 0.2], [1.0, yc + 0.6, L1 - 0.2], [0.6, yc + 0.6, L1 + 1.0], [-0.6, yc + 0.6, L1 + 1.0], [-1.1, yc + 1.4, L1 - 0.6], [1.1, yc + 1.4, L1 - 0.6], [0.6, yc + 0.95, L1 + 0.8], [-0.6, yc + 0.95, L1 + 0.8]], GLASS);
    wing(b, 0, 2.4, 34, 7.0, 2.0, 7.5, 0xdcdfe3, F.METAL, 0.45, 1.4, true);
    for (const s of [1, -1]) {
      const w = side(b, s);
      w.cyl(s * 6.2, 1.6, -0.6, 1.25, 4.2, 12, 0xc8ccd2, F.METAL, 'z'); w.cyl(s * 6.2, 1.6, 3.58, 1.0, 0.04, 12, 0x2a2a2a, 255, 'z');
      w.box(s * 6.2, 2.4, 0.6, 0.35, 0.6, 3.0, 0xdcdfe3, F.METAL);
      w.box(s * 16.8, 3.85, -7.6, 0.25, 0.25, 0.4, s > 0 ? 0xff2020 : 0x20ff40, F.EMIT);
    }
    finV(b, L0 - 4, L0 + 2, yc + 1.0, 7.5, 4.5, W_, F.PAINT, 0.22);
    wing(b, L0 - 2, yc + 0.8, 12, 3.6, 1.4, 3.2, 0xdcdfe3, F.METAL, 0.18, 0.5);
    gear(b, 3.0, -1.0, 0.65, 2.4, 0.5); gear(b, -3.0, -1.0, 0.65, 2.4, 0.5); gear(b, 0, L1 - 2, 0.45, 2.2, 0.35);
  },
  prop(b) {
    b.box(0, -1.0, 0, 0.16, 2.0, 0.05, 0x2a2a2a);
    b.box(0, 0.85, 0.01, 0.17, 0.15, 0.05, 0xffd23f); b.box(0, -1.0, 0.01, 0.17, 0.15, 0.05, 0xffd23f);
  },
};

const BUILDERS = {
  tank(b) {
    b.hexa([[-1.5, 0.5, -3.3], [1.5, 0.5, -3.3], [1.5, 0.5, 3.3], [-1.5, 0.5, 3.3], [-1.6, 1.4, -3.4], [1.6, 1.4, -3.4], [1.6, 1.4, 2.6], [-1.6, 1.4, 2.6]], 0x4b5a32);
    for (const s of [1, -1]) {
      b.hexa([[s * 1.15 - 0.4, 0, -3.3], [s * 1.15 + 0.4, 0, -3.3], [s * 1.15 + 0.4, 0, 3.3], [s * 1.15 - 0.4, 0, 3.3], [s * 1.15 - 0.4, 0.95, -3.6], [s * 1.15 + 0.4, 0.95, -3.6], [s * 1.15 + 0.4, 0.95, 3.6], [s * 1.15 - 0.4, 0.95, 3.6]], 0x222222);
      for (let z = -2.8; z <= 2.8; z += 0.93) b.cyl(s * 1.6, 0.42, z, 0.36, 0.05, 8, 0x3a3a3a, 255, 'x');
    }
  },
  tankTurret(b) {
    b.taper(0, 0, 0, 2.2, 2.6, 0.75, 1.8, 2.0, 0x55663a);
    b.cyl(0, 0.4, 0.9, 0.13, 3.4, 6, 0x3c4728, 255, 'z');
    b.box(0.5, 0.75, -0.5, 0.5, 0.25, 0.5, 0x3c4728);
  },
  heli(b) {
    b.hexa([[-0.9, 0.45, -1.6], [0.9, 0.45, -1.6], [0.9, 0.45, 1.4], [-0.9, 0.45, 1.4], [-0.75, 2.1, -1.5], [0.75, 2.1, -1.5], [0.6, 1.9, 0.6], [-0.6, 1.9, 0.6]], 0x16233d);
    b.hexa([[-0.88, 0.5, 1.4], [0.88, 0.5, 1.4], [0.6, 0.7, 2.5], [-0.6, 0.7, 2.5], [-0.6, 1.9, 0.6], [0.6, 1.9, 0.6], [0.35, 1.3, 2.4], [-0.35, 1.3, 2.4]], GLASS);
    b.box(0, 1.15, -4.0, 0.3, 0.4, 4.8, 0x16233d);
    b.box(0, 1.2, -6.3, 0.08, 1.3, 0.7, 0xf2f2f2);
    b.box(0, 0.45, -1.0, 1.8, 0.35, 1.0, 0xf2f2f2, 255, { top: true });
    for (const s of [1, -1]) { b.box(s * 0.9, 0, 0, 0.08, 0.08, 3.4, 0x222222); b.box(s * 0.8, 0, 0.6, 0.06, 0.5, 0.06, 0x222222); b.box(s * 0.8, 0, -0.9, 0.06, 0.5, 0.06, 0x222222); }
    b.box(0, 2.1, -0.4, 0.5, 0.35, 0.8, 0x333333);
    b.box(0.5, 2.0, -1.4, 0.15, 0.15, 0.15, 0xff2020, F.EMIT); b.box(-0.5, 2.0, -1.4, 0.15, 0.15, 0.15, 0x2060ff, F.EMIT);
    b.box(0, 0.32, 1.9, 0.25, 0.2, 0.25, 0xffffff, F.EMIT);
  },
  rotor(b) {
    b.box(0, 0, 0, 9.0, 0.05, 0.35, 0x111111);
    b.box(0, 0, 0, 0.35, 0.05, 9.0, 0x111111);
  },
  // the Riptide 32: a deep-V speedboat, the Moray's tender (bow +z, waterline at y 0). Paint = the hull band.
  // Driver at the console on the right (VEH.speedboat.seat), a bench aft, twin outboards on the transom.
  speedboat(b) {
    const P = 0xffffff, WH = 0xf4f4f2, TEAK = 0xb08a5a, DK = 0x1a1c20;
    // the hull: painted below the rub rail, white topsides, a sharp bow that lifts
    b.box(0, -0.45, -1.15, 2.6, 0.75, 5.2, P, F.PAINT);
    b.box(0, 0.3, -1.15, 2.6, 0.42, 5.2, WH);
    b.hexa([[-1.3, -0.45, 1.45], [1.3, -0.45, 1.45], [0.06, 0.0, 3.9], [-0.06, 0.0, 3.9], [-1.3, 0.3, 1.45], [1.3, 0.3, 1.45], [0.06, 0.45, 4.05], [-0.06, 0.45, 4.05]], P, F.PAINT);
    b.hexa([[-1.3, 0.3, 1.45], [1.3, 0.3, 1.45], [0.06, 0.45, 4.05], [-0.06, 0.45, 4.05], [-1.3, 0.72, 1.45], [1.3, 0.72, 1.45], [0.06, 0.8, 4.15], [-0.06, 0.8, 4.15]], WH);
    b.box(0, 0.7, -1.15, 2.66, 0.08, 5.26, DK, F.RUBBER);                                 // rub rail
    // the cockpit floor (teak), the foredeck, the transom
    b.box(0, 0.36, -1.4, 2.2, 0.04, 4.0, TEAK);
    b.hexa([[-1.25, 0.72, 0.6], [1.25, 0.72, 0.6], [0.05, 0.8, 4.1], [-0.05, 0.8, 4.1], [-1.25, 0.76, 0.6], [1.25, 0.76, 0.6], [0.05, 0.84, 4.1], [-0.05, 0.84, 4.1]], WH);
    b.box(0, 0.76, 2.0, 0.05, 0.06, 1.8, 0xc8ccd2, F.METAL);                               // bow rail
    // the console + wheel (driver's side), the windscreen, the passenger's console
    b.box(0.5, 0.38, -0.3, 0.8, 0.75, 0.7, WH);
    b.box(0.5, 1.13, -0.08, 0.8, 0.05, 0.3, DK);
    b.box(0.5, 0.95, -0.66, 0.08, 0.36, 0.06, DK);
    b.cyl(0.5, 1.15, -0.72, 0.19, 0.04, 12, DK, F.RUBBER, 'z');
    b.box(-0.55, 0.38, -0.3, 0.7, 0.62, 0.7, WH);
    b.hexa([[-1.05, 1.0, 0.05], [1.05, 1.0, 0.05], [1.05, 1.0, 0.1], [-1.05, 1.0, 0.1], [-0.95, 1.5, -0.25], [0.95, 1.5, -0.25], [0.95, 1.5, -0.2], [-0.95, 1.5, -0.2]], 0x9fc4d6, F.GLASS);
    // seats: two buckets behind the consoles, a bench across the back
    for (const x of [0.5, -0.55]) { b.box(x, 0.38, -1.35, 0.6, 0.38, 0.6, 0xe8e2d6); b.box(x, 0.76, -1.62, 0.6, 0.5, 0.12, 0xe8e2d6); }
    b.box(0, 0.38, -3.2, 2.1, 0.42, 0.6, 0xe8e2d6); b.box(0, 0.8, -3.45, 2.1, 0.45, 0.12, 0xe8e2d6);
    // twin outboards on the transom
    for (const x of [0.5, -0.5]) {
      b.box(x, 0.35, -3.98, 0.42, 0.75, 0.5, DK, F.METAL);
      b.box(x, -0.55, -4.0, 0.14, 0.95, 0.22, 0x2a2e33, F.METAL);
      b.box(x, 0.55, -3.95, 0.3, 0.06, 0.06, 0xd62828);
    }
    b.box(0, 0.95, -3.85, 1.8, 0.04, 0.04, 0xc8ccd2, F.METAL);                             // grab rail
    b.box(0, 1.7, -0.2, 0.06, 0.06, 0.06, 0xffffff, F.EMIT); b.box(0, 1.5, -0.2, 0.03, 0.2, 0.03, 0xc8ccd2, F.METAL); // the masthead light
  },
  // the Flats Skiff 18 (Reel Deal): a low flats boat, centre console, a poling platform over the outboard. Bow +z.
  skiff(b) {
    const P = 0xffffff, WH = 0xf4f4f2, DK = 0x1a1c20, MT = 0xc8ccd2;
    b.box(0, -0.42, -0.7, 2.1, 0.62, 4.0, P, F.PAINT);
    b.box(0, 0.2, -0.7, 2.1, 0.22, 4.0, WH);
    b.hexa([[-1.05, -0.42, 1.3], [1.05, -0.42, 1.3], [0.05, 0.05, 2.8], [-0.05, 0.05, 2.8], [-1.05, 0.2, 1.3], [1.05, 0.2, 1.3], [0.05, 0.3, 2.85], [-0.05, 0.3, 2.85]], P, F.PAINT);
    b.hexa([[-1.05, 0.2, 1.3], [1.05, 0.2, 1.3], [0.05, 0.3, 2.85], [-0.05, 0.3, 2.85], [-1.05, 0.42, 1.3], [1.05, 0.42, 1.3], [0.05, 0.5, 2.9], [-0.05, 0.5, 2.9]], WH);
    b.box(0, 0.26, -0.7, 1.9, 0.04, 3.8, 0xe8e6e0);
    b.box(0, 0.4, -0.7, 2.14, 0.06, 4.04, DK, F.RUBBER);
    b.box(0, 0.3, 0.1, 0.7, 0.8, 0.6, WH);                                                    // the console
    b.box(0, 1.1, 0.36, 0.66, 0.3, 0.04, 0x9fc4d6, F.GLASS);
    b.cyl(0, 1.0, -0.22, 0.16, 0.04, 12, DK, F.RUBBER, 'z');
    b.box(0, 0.3, -0.75, 0.8, 0.45, 0.5, 0xffffff); b.box(0, 0.74, -0.75, 0.82, 0.04, 0.52, 0x2f6f5e); // cooler seat
    for (const x of [-0.42, 0.42]) for (const z of [-2.15, -2.75]) b.box(x, 0.42, z, 0.05, 1.0, 0.05, MT, F.METAL);
    b.box(0, 1.4, -2.45, 1.0, 0.05, 0.75, MT, F.METAL);                                        // poling platform
    b.box(0, 0.3, -2.9, 0.4, 0.7, 0.45, DK, F.METAL); b.box(0, -0.55, -2.93, 0.12, 0.9, 0.2, 0x2a2e33, F.METAL);
    for (const x of [-0.3, 0.3]) b.box(x, 0.9, 0.42, 0.03, 1.6, 0.03, 0x222222, F.METAL);          // rods in the holders
  },
  // the Conch Republic 38 (Reel Deal): a sportfisher with a cabin, a flybridge (the helm is up top), a tuna tower,
  // outriggers and a fighting chair in the cockpit. Bow +z.
  sportfish(b) {
    const P = 0xffffff, WH = 0xf4f4f2, DK = 0x1a1c20, MT = 0xc8ccd2, TEAK = 0xb08a5a;
    b.box(0, -0.6, -1.4, 3.8, 1.1, 8.8, P, F.PAINT);
    b.box(0, 0.5, -1.4, 3.8, 0.7, 8.8, WH);
    b.hexa([[-1.9, -0.6, 3.0], [1.9, -0.6, 3.0], [0.08, 0.2, 5.8], [-0.08, 0.2, 5.8], [-1.9, 0.5, 3.0], [1.9, 0.5, 3.0], [0.08, 0.7, 5.9], [-0.08, 0.7, 5.9]], P, F.PAINT);
    b.hexa([[-1.9, 0.5, 3.0], [1.9, 0.5, 3.0], [0.08, 0.7, 5.9], [-0.08, 0.7, 5.9], [-1.9, 1.2, 3.0], [1.9, 1.2, 3.0], [0.08, 1.35, 6.0], [-0.08, 1.35, 6.0]], WH);
    b.box(0, 1.15, -1.4, 3.86, 0.08, 8.86, DK, F.RUBBER);
    b.box(0, 0.55, -4.0, 3.4, 0.05, 3.4, TEAK);                                               // the cockpit
    b.box(0, 1.2, -0.3, 3.4, 1.6, 4.4, WH);                                                   // the cabin
    b.box(0, 2.0, -0.3, 3.44, 0.5, 3.6, 0x1c2a36, F.GLASS);
    b.box(0, 2.0, 1.93, 2.6, 0.55, 0.04, 0x1c2a36, F.GLASS);
    b.box(0, 2.8, -0.6, 3.0, 0.15, 3.2, WH);                                                  // the flybridge
    b.box(0, 2.95, 0.5, 1.6, 0.6, 0.5, WH); b.cyl(0, 3.6, 0.2, 0.18, 0.04, 12, DK, F.RUBBER, 'z');
    b.box(0, 2.95, -0.3, 1.0, 0.4, 0.5, 0xe8e2d6); b.box(0, 3.35, -0.58, 1.0, 0.5, 0.1, 0xe8e2d6);
    for (const x of [-1.45, 1.45]) for (const z of [-2.1, 0.9]) b.box(x, 2.95, z, 0.06, 0.8, 0.06, MT, F.METAL); // bridge rails
    b.box(0, 3.72, -0.6, 2.96, 0.05, 3.06, MT, F.METAL);
    for (const x of [-0.9, 0.9]) for (const z of [-1.4, 0.2]) b.box(x, 3.75, z, 0.07, 2.6, 0.07, MT, F.METAL); // the tuna tower
    b.box(0, 6.35, -0.6, 2.0, 0.06, 1.8, MT, F.METAL);
    for (const s of [-1, 1]) { b.push(new THREE.Matrix4().makeTranslation(s * 1.5, 2.9, -0.8).multiply(new THREE.Matrix4().makeRotationZ(-s * 0.55))); b.cyl(0, 0, 0, 0.04, 7.5, 4, MT, F.METAL); b.pop(); }
    b.cyl(0, 0.6, -4.3, 0.12, 0.7, 8, MT, F.METAL); b.box(0, 1.3, -4.3, 0.8, 0.15, 0.7, 0xe8e2d6); b.box(0, 1.45, -4.66, 0.8, 0.6, 0.1, 0xe8e2d6); // fighting chair
    b.box(0, 0.0, -5.95, 3.4, 0.1, 0.5, TEAK);                                                // swim platform
    b.box(0, 3.2, 1.2, 0.06, 0.06, 0.06, 0xffffff, F.EMIT);
  },
  // the Halcyon AH-4: an executive helicopter you can fly (paint = the lower body + tail). +z is the nose.
  // See-through cabin with four seats (pilot front right, like VEH.halcyon.seat).
  exheli(b) {
    const P = 0xffffff, TRIM = 0x22252b, Wd = 1.0;
    // belly + cabin floor, the engine deck on top, the tail boom
    b.hexa([[-Wd, 0.45, -1.7], [Wd, 0.45, -1.7], [Wd, 0.45, 1.3], [-Wd, 0.45, 1.3], [-Wd, 1.05, -1.8], [Wd, 1.05, -1.8], [Wd, 1.0, 1.55], [-Wd, 1.0, 1.55]], P, F.PAINT, { bottom: true });
    b.hexa([[-Wd + 0.05, 1.03, 1.55], [Wd - 0.05, 1.03, 1.55], [0.55, 0.62, 2.55], [-0.55, 0.62, 2.55], [-Wd + 0.05, 1.05, 1.5], [Wd - 0.05, 1.05, 1.5], [0.5, 0.85, 2.5], [-0.5, 0.85, 2.5]], P, F.PAINT, { bottom: true });
    // the glass bubble: windscreen, side windows, a roof over the cabin
    b.hexa([[-Wd + 0.04, 1.02, -1.0], [Wd - 0.04, 1.02, -1.0], [Wd - 0.04, 1.02, 1.52], [-Wd + 0.04, 1.02, 1.52], [-0.86, 2.05, -1.0], [0.86, 2.05, -1.0], [0.8, 2.0, 0.55], [-0.8, 2.0, 0.55]], GLASS, GF, { top: false, back: false });
    b.hexa([[-0.55, 0.84, 2.48], [0.55, 0.84, 2.48], [0.55, 0.84, 2.5], [-0.55, 0.84, 2.5], [-0.8, 2.0, 0.55], [0.8, 2.0, 0.55], [0.8, 2.0, 0.57], [-0.8, 2.0, 0.57]], GLASS, GF);
    b.boxMM(-0.9, 2.0, -1.85, 0.9, 2.18, 0.6, P, F.PAINT, { bottom: true });                 // cabin roof
    b.boxMM(-Wd, 1.02, -1.85, Wd, 2.05, -1.0, P, F.PAINT);                                    // rear bulkhead
    for (const s of [1, -1]) b.boxMM(s * 0.86 - 0.05, 1.02, -0.25, s * 0.86 + 0.05, 2.02, -0.15, P, F.PAINT); // door pillar
    b.boxMM(-0.75, 2.18, -1.7, 0.75, 2.55, 0.1, TRIM, F.METAL, { bottom: true });            // engine cowling
    b.cyl(0, 2.55, -0.35, 0.12, 0.28, 8, 0x333333, F.METAL);                                  // mast
    b.hexa([[-0.32, 1.25, -1.8], [0.32, 1.25, -1.8], [0.32, 1.25, -1.8], [-0.32, 1.25, -1.8], [-0.1, 1.45, -6.6], [0.1, 1.45, -6.6], [0.1, 1.8, -6.6], [-0.1, 1.8, -6.6]], P, F.PAINT);
    b.boxMM(-0.32, 1.25, -1.9, 0.32, 2.15, -1.75, P, F.PAINT);
    b.hexa([[-0.07, 1.6, -6.0], [0.07, 1.6, -6.0], [0.07, 1.6, -6.7], [-0.07, 1.6, -6.7], [-0.05, 2.9, -6.6], [0.05, 2.9, -6.6], [0.05, 2.9, -7.0], [-0.05, 2.9, -7.0]], P, F.PAINT); // fin
    b.boxMM(-1.0, 1.55, -5.75, 1.0, 1.62, -5.35, P, F.PAINT);                                 // stabiliser
    b.box(0, 0.95, -2.2, 2.02, 0.12, 4.0, TRIM, 255, { top: false });                         // trim stripe
    // the inside: two seats up front (pilot on the right), a bench for three behind, the instrument panel
    b.boxMM(-0.85, 1.02, 1.05, 0.85, 1.35, 1.5, 0x18191c);
    b.boxMM(-0.8, 1.35, 1.1, 0.8, 1.37, 1.45, 0x29f0ff, F.EMIT);
    for (const s of [1, -1]) { b.boxMM(s * 0.45 - 0.24, 0.95, 0.38, s * 0.45 + 0.24, 1.82, 0.5, 0x2a2a2e); b.boxMM(s * 0.45 - 0.24, 0.95, 0.5, s * 0.45 + 0.24, 1.15, 0.95, 0x2a2a2e); }
    b.boxMM(-0.85, 0.95, -0.82, 0.85, 1.82, -0.7, 0x3a2a22); b.boxMM(-0.85, 0.95, -0.7, 0.85, 1.15, -0.25, 0x3a2a22);
    b.cyl(0.45, 1.05, 0.85, 0.03, 0.45, 6, 0x111111);                                         // cyclic stick
    // skids on struts
    for (const s of [1, -1]) {
      b.boxMM(s * 1.15 - 0.06, 0, -1.6, s * 1.15 + 0.06, 0.09, 1.7, TRIM, F.METAL, { bottom: true });
      b.boxMM(s * 1.15 - 0.06, 0.05, 1.7, s * 1.15 + 0.06, 0.22, 1.95, TRIM, F.METAL);
      for (const z of [-1.0, 0.9]) strut(b, [s * 1.15, 0.05, z], [s * 0.85, 0.5, z], 0.07, TRIM);
    }
    // lights: nav red / green, a white strobe on the tail, the landing light under the nose
    b.boxMM(0.98, 0.9, 0.2, 1.04, 1.0, 0.4, 0xff2020, F.EMIT); b.boxMM(-1.04, 0.9, 0.2, -0.98, 1.0, 0.4, 0x20ff40, F.EMIT);
    b.boxMM(-0.06, 2.88, -6.9, 0.06, 2.98, -6.7, 0xffffff, F.EMIT);
    b.boxMM(-0.15, 0.55, 2.2, 0.15, 0.62, 2.4, 0xfff4d6, F.EMIT, { bottom: true });
  },
  drone(b) {
    b.box(0, 0, 0, 0.55, 0.18, 0.55, 0xff8a00);
    b.box(0, 0.18, 0, 0.3, 0.08, 0.3, 0x222222);
    for (const [x, z] of [[0.5, 0.5], [-0.5, 0.5], [0.5, -0.5], [-0.5, -0.5]]) {
      b.box(x / 2, 0.05, z / 2, Math.abs(x) * 1.2 + 0.06, 0.05, 0.06, 0x333333);
      b.cyl(x, 0.12, z, 0.26, 0.02, 8, 0x999999, 255, 'y');
    }
    b.box(0, -0.12, 0.28, 0.08, 0.05, 0.02, 0x40ff60, F.EMIT);
  },
  bigdrone(b) {
    b.box(0, 0, 0, 1.6, 0.4, 1.6, 0xff8a00);
    b.box(0, 0.4, 0, 0.8, 0.2, 0.8, 0x222222);
    for (const [x, z] of [[1.7, 1.7], [-1.7, 1.7], [1.7, -1.7], [-1.7, -1.7]]) {
      b.box(x / 2, 0.15, z / 2, 0.15, 0.12, Math.hypot(x, z), 0x333333);
      b.cyl(x, 0.3, z, 0.9, 0.04, 10, 0x999999, 255, 'y');
    }
    for (const [x, z] of [[0.6, 0.6], [-0.6, 0.6], [0.6, -0.6], [-0.6, -0.6]]) b.box(x, -2.0, z, 0.03, 2.0, 0.03, 0x111111);
  },
  parcel(b) { b.box(0, 0, 0, 0.6, 0.45, 0.6, 0xc49a6c); b.box(0, 0.452, 0, 0.62, 0.02, 0.1, 0xff8a00); },
};

// ---------------------------------------------------------------- bikes
function bikeBase(b, o) {
  const wb = o.wb || 1.4, r = o.r || 0.33, w = o.tw || 0.12;
  const fz = wb / 2, rz = -wb / 2;
  if (b.bikeWheels) { // drawn separately so they can spin (and the front one steer)
    b.bikeWheels.push({ z: fz, r, w, front: true }, { z: rz, r, w: w + 0.04, front: false });
    return { fz, rz, r };
  }
  b.cyl(-w / 2, r, fz, r, w, 10, 0x151515, 255, 'x'); b.cyl(-w / 2 - 0.01, r, fz, r * 0.55, w + 0.02, 6, 0x9a9a9a, 255, 'x');
  b.cyl(-w / 2, r, rz, r, w + 0.04, 10, 0x151515, 255, 'x'); b.cyl(-w / 2 - 0.01, r, rz, r * 0.55, w + 0.06, 6, 0x9a9a9a, 255, 'x');
  return { fz, rz, r };
}
// one bike wheel about its own axle (axis x): tyre, hub, and spokes on both sides so you can see it turn
function bikeWheelGeo(r, w) {
  const b = new GeoBuilder();
  b.cyl(-w / 2, 0, 0, r, w, 12, 0x151515, F.RUBBER, 'x');
  b.cyl(-w / 2 - 0.01, 0, 0, r * 0.58, w + 0.02, 8, 0x9a9a9a, F.METAL, 'x');
  for (const s of [1, -1]) {
    const xs = s * (w / 2 + 0.014);
    for (let k = 0; k < 3; k++) {
      b.push(new THREE.Matrix4().makeRotationX(k * Math.PI / 3));
      b.box(xs, -r * 0.55, -r * 0.05, 0.006, r * 1.1, r * 0.1, 0x2a2a2a, F.METAL);
      b.pop();
    }
  }
  return b.build();
}
const BIKES = {
  scooter(b) {
    const { fz, rz, r } = bikeBase(b, { wb: 1.25, r: 0.25, tw: 0.11 });
    b.box(0, 0.32, -0.15, 0.36, 0.1, 0.8, 0xffffff, F.PAINT); // floor
    b.hexa([[-0.22, 0.25, -0.75], [0.22, 0.25, -0.75], [0.22, 0.25, -0.15], [-0.22, 0.25, -0.15], [-0.2, 0.75, -0.8], [0.2, 0.75, -0.8], [0.2, 0.7, -0.2], [-0.2, 0.7, -0.2]], 0xffffff, F.PAINT);
    b.box(0, 0.75, -0.45, 0.3, 0.1, 0.6, 0x222222);
    b.hexa([[-0.2, 0.25, 0.25], [0.2, 0.25, 0.25], [0.2, 0.25, 0.45], [-0.2, 0.25, 0.45], [-0.18, 1.0, 0.38], [0.18, 1.0, 0.38], [0.18, 1.0, 0.52], [-0.18, 1.0, 0.52]], 0xffffff, F.PAINT);
    b.box(0, 1.0, 0.45, 0.62, 0.05, 0.05, 0x333333);
    b.box(0, 0.92, 0.55, 0.14, 0.1, 0.04, HEAD, F.EMIT);
    b.box(0, 0.55, -0.82, 0.12, 0.08, 0.04, TAIL, F.EMIT);
    return { seatY: 0.8, seatZ: -0.45, barY: 1.0, barZ: 0.42, fz, rz, r };
  },
  dirt(b) {
    const { fz, rz, r } = bikeBase(b, { wb: 1.45, r: 0.36, tw: 0.11 });
    b.box(0, 0.45, -0.05, 0.16, 0.3, 0.9, 0x333333);
    b.hexa([[-0.15, 0.7, -0.75], [0.15, 0.7, -0.75], [0.15, 0.75, 0.3], [-0.15, 0.75, 0.3], [-0.14, 0.92, -0.75], [0.14, 0.92, -0.75], [0.16, 1.0, 0.25], [-0.16, 1.0, 0.25]], 0xffffff, F.PAINT);
    b.box(0, 0.9, -0.95, 0.18, 0.05, 0.5, 0xffffff, F.PAINT);
    b.hexa([[-0.06, 0.4, 0.66], [0.06, 0.4, 0.66], [0.06, 0.4, 0.74], [-0.06, 0.4, 0.74], [-0.06, 1.15, 0.38], [0.06, 1.15, 0.38], [0.06, 1.15, 0.46], [-0.06, 1.15, 0.46]], 0xb0b0b0);
    b.box(0, 0.75, 0.72, 0.18, 0.04, 0.35, 0xffffff, F.PAINT);
    b.box(0, 1.15, 0.4, 0.75, 0.04, 0.04, 0x222222);
    b.box(0.12, 0.45, -0.6, 0.07, 0.07, 0.55, 0x888888);
    return { seatY: 0.98, seatZ: -0.3, barY: 1.15, barZ: 0.4, fz, rz, r };
  },
  sport(b) {
    const { fz, rz, r } = bikeBase(b, { wb: 1.42, r: 0.32, tw: 0.16 });
    b.box(0, 0.35, 0, 0.22, 0.35, 0.9, 0x2a2a2a);
    b.hexa([[-0.24, 0.35, -0.2], [0.24, 0.35, -0.2], [0.24, 0.35, 0.75], [-0.24, 0.35, 0.75], [-0.18, 0.85, -0.15], [0.18, 0.85, -0.15], [0.12, 1.12, 0.55], [-0.12, 1.12, 0.55]], 0xffffff, F.PAINT);
    b.hexa([[-0.12, 1.05, 0.5], [0.12, 1.05, 0.5], [0.12, 1.05, 0.62], [-0.12, 1.05, 0.62], [-0.1, 1.22, 0.38], [0.1, 1.22, 0.38], [0.1, 1.22, 0.45], [-0.1, 1.22, 0.45]], GLASS);
    b.hexa([[-0.15, 0.75, -0.85], [0.15, 0.75, -0.85], [0.15, 0.75, -0.15], [-0.15, 0.75, -0.15], [-0.1, 0.95, -0.85], [0.1, 0.95, -0.85], [0.15, 0.88, -0.15], [-0.15, 0.88, -0.15]], 0xffffff, F.PAINT);
    b.box(0, 0.88, -0.35, 0.26, 0.06, 0.4, 0x111111);
    b.box(0, 0.75, 0.75, 0.2, 0.08, 0.04, HEAD, F.EMIT);
    b.box(0, 0.85, -0.87, 0.14, 0.06, 0.03, TAIL, F.EMIT);
    b.box(0.14, 0.5, -0.65, 0.1, 0.1, 0.45, 0x999999);
    return { seatY: 0.95, seatZ: -0.35, barY: 1.0, barZ: 0.35, fz, rz, r, tuck: true };
  },
  naked(b) {
    const { fz, rz, r } = bikeBase(b, { wb: 1.4, r: 0.32, tw: 0.15 });
    b.box(0, 0.35, 0, 0.24, 0.38, 0.75, 0x444444);
    b.hexa([[-0.2, 0.72, -0.15], [0.2, 0.72, -0.15], [0.2, 0.72, 0.45], [-0.2, 0.72, 0.45], [-0.17, 1.0, -0.1], [0.17, 1.0, -0.1], [0.15, 1.02, 0.4], [-0.15, 1.02, 0.4]], 0xffffff, F.PAINT);
    b.box(0, 0.86, -0.45, 0.24, 0.08, 0.5, 0x111111);
    b.box(0, 0.86, -0.8, 0.16, 0.05, 0.3, 0xffffff, F.PAINT);
    b.hexa([[-0.06, 0.35, 0.63], [0.06, 0.35, 0.63], [0.06, 0.35, 0.72], [-0.06, 0.35, 0.72], [-0.06, 1.05, 0.42], [0.06, 1.05, 0.42], [0.06, 1.05, 0.5], [-0.06, 1.05, 0.5]], 0xffcc00);
    b.box(0, 1.08, 0.42, 0.72, 0.04, 0.04, 0x222222);
    b.cyl(0, 0.95, 0.56, 0.1, 0.05, 8, HEAD, F.EMIT, 'z');
    b.box(0.13, 0.4, -0.6, 0.09, 0.09, 0.6, 0x999999);
    return { seatY: 0.95, seatZ: -0.4, barY: 1.08, barZ: 0.42, fz, rz, r };
  },
  chopper(b) {
    const { fz, rz, r } = bikeBase(b, { wb: 1.85, r: 0.34, tw: 0.16 });
    b.box(0, 0.32, -0.25, 0.3, 0.45, 0.6, 0x9a9a9a);
    b.hexa([[-0.18, 0.75, -0.05], [0.18, 0.75, -0.05], [0.18, 0.75, 0.5], [-0.18, 0.75, 0.5], [-0.16, 0.95, 0.0], [0.16, 0.95, 0.0], [0.14, 0.98, 0.45], [-0.14, 0.98, 0.45]], 0xffffff, F.PAINT);
    b.box(0, 0.68, -0.45, 0.34, 0.1, 0.45, 0x2a1a10);
    b.box(0, 0.75, -0.72, 0.3, 0.45, 0.06, 0x2a1a10);
    b.hexa([[-0.05, 0.3, 0.88], [0.05, 0.3, 0.88], [0.05, 0.3, 0.96], [-0.05, 0.3, 0.96], [-0.05, 1.2, 0.45], [0.05, 1.2, 0.45], [0.05, 1.2, 0.53], [-0.05, 1.2, 0.53]], 0xd0d0d0);
    b.box(0, 1.35, 0.42, 0.8, 0.05, 0.05, 0xd0d0d0);
    for (const s of [1, -1]) b.box(s * 0.38, 1.18, 0.42, 0.05, 0.22, 0.05, 0xd0d0d0);
    b.cyl(0, 1.05, 0.6, 0.12, 0.06, 8, HEAD, F.EMIT, 'z');
    b.box(0.16, 0.35, -0.75, 0.08, 0.08, 0.8, 0xd0d0d0);
    return { seatY: 0.75, seatZ: -0.45, barY: 1.35, barZ: 0.42, fz, rz, r, chopper: true };
  },
  superbike(b) {
    const s = BIKES.sport(b);
    b.box(0, 1.0, -0.7, 0.36, 0.04, 0.12, 0xffffff, F.PAINT);
    for (const x of [0.14, -0.14]) b.box(x, 0.52, -0.55, 0.1, 0.1, 0.5, 0x333333);
    b.box(0, 0.6, 0.2, 0.5, 0.03, 0.7, 0x00e5ff, F.EMIT, { top: false });
    return s;
  },
  bmx(b) {
    const { fz, rz, r } = bikeBase(b, { wb: 1.0, r: 0.3, tw: 0.06 });
    b.hexa([[-0.03, 0.3, -0.5], [0.03, 0.3, -0.5], [0.03, 0.3, -0.42], [-0.03, 0.3, -0.42], [-0.03, 0.8, -0.2], [0.03, 0.8, -0.2], [0.03, 0.8, -0.12], [-0.03, 0.8, -0.12]], 0xffffff, F.PAINT);
    b.box(0, 0.72, 0.0, 0.05, 0.05, 0.45, 0xffffff, F.PAINT);
    b.box(0, 0.4, 0.0, 0.05, 0.05, 0.45, 0xffffff, F.PAINT);
    b.hexa([[-0.03, 0.3, 0.46], [0.03, 0.3, 0.46], [0.03, 0.3, 0.52], [-0.03, 0.3, 0.52], [-0.03, 1.0, 0.25], [0.03, 1.0, 0.25], [0.03, 1.0, 0.31], [-0.03, 1.0, 0.31]], 0x777777);
    b.box(0, 1.0, 0.25, 0.6, 0.04, 0.04, 0x222222);
    b.box(0, 0.82, -0.2, 0.12, 0.05, 0.25, 0x111111);
    return { seatY: 0.85, seatZ: -0.25, barY: 1.0, barZ: 0.27, fz, rz, r, pedal: true };
  },
  policebike(b) {
    const s = BIKES.naked(b);
    b.box(0, 1.15, 0.3, 0.36, 0.08, 0.06, 0x2060ff, F.EMIT);
    b.box(0.2, 0.55, -0.75, 0.22, 0.32, 0.4, 0xf2f2f2);
    b.box(-0.2, 0.55, -0.75, 0.22, 0.32, 0.4, 0xf2f2f2);
    return s;
  },
};

// geometry cache
const GEO = {};
const BIKE_INFO = {};
// plane wings + landing gear (drawn separately: wings break off, gear retracts)
const PLANEPARTS = {};
export function planeParts(name) { if (!PLANEPARTS[name]) vehicleGeo(name); return PLANEPARTS[name]; }

// wheels that spin + steer: [{key, pivot:[x,y,z], front, left, r, geo}] for imported (wheel* parts) and procedural cars
const WHEELSETS = {};
export function wheelSet(model) {
  if (CARS.has(model)) return CARS.get(model).wheels;
  const M = MODELS[model];
  if (!M && WHEELSETS[model]) return WHEELSETS[model];
  if (M) {
    // cached per body part: the Ultra pack swaps the part objects when it arrives
    const c = WHEELSETS['_m:' + model];
    if (c && c.body === M.parts[0]) return c.list;
    const list = M.parts.filter((p) => p.name.startsWith('wheel')).map((p) => ({ key: model + ':' + p.name, pivot: p.pivot, front: p.name[5] === 'F', left: p.name[6] === 'L', r: p.pivot[1], geo: p.geo }));
    WHEELSETS['_m:' + model] = { body: M.parts[0], list };
    return list;
  }
  try { vehicleGeo(model); } catch (e) { /* not a buildable model */ }
  return WHEELSETS[model] || (WHEELSETS[model] = []);
}
function wheelGeo(wd, left) {
  const b = new GeoBuilder();
  const { r, w, tyre, hub, sides } = wd;
  b.cyl(-w / 2, 0, 0, r, w, Math.max(10, sides), tyre, 96, 'x');
  const xo = left ? w / 2 : -w / 2 - 0.012;
  b.cyl(xo, 0, 0, r * 0.58, 0.012, 8, hub, 160, 'x');
  // spokes, so you can see it turn
  const xs = left ? w / 2 + 0.013 : -w / 2 - 0.016;
  for (let k = 0; k < 3; k++) {
    b.push(new THREE.Matrix4().makeRotationX(k * Math.PI / 3));
    b.box(xs + (left ? 0.0015 : -0.0015), -r * 0.52, -r * 0.05, 0.004, r * 1.04, r * 0.1, 0x2a2a2a, 160);
    b.pop();
  }
  return b.build();
}

export function vehicleGeo(name) {
  if (CARS.has(name)) return CARS.body(name, 0);
  if (GEO[name]) return GEO[name];
  const b = new GeoBuilder();
  if (PLANES[name]) {
    if (name !== 'prop') b.parts = { wingL: new GeoBuilder(), wingR: new GeoBuilder(), gear: new GeoBuilder(), gearTop: 0 };
    PLANES[name](b);
    if (b.parts) PLANEPARTS[name] = { wingL: b.parts.wingL.build(), wingR: b.parts.wingR.build(), gear: b.parts.gear.build(), gearTop: b.parts.gearTop };
  } else if (BUILDERS[name]) {
    b.wheelSink = [];
    BUILDERS[name](b);
    const geos = {};
    WHEELSETS[name] = b.wheelSink.map((wd, i) => {
      const left = wd.x > 0;
      const k = [wd.r, wd.w, wd.tyre, wd.hub, wd.sides, left].join('|');
      if (!geos[k]) geos[k] = { key: name + ':w' + Object.keys(geos).length, geo: wheelGeo(wd, left) };
      return { key: geos[k].key, pivot: [wd.x, wd.y, wd.z], front: wd.z > 0, left, r: wd.r, geo: geos[k].geo };
    });
  }
  else if (BIKES[name]) {
    b.bikeWheels = [];
    BIKE_INFO[name] = BIKES[name](b);
    WHEELSETS[name] = b.bikeWheels.map((wd) => ({ key: name + (wd.front ? ':bwF' : ':bwR'), pivot: [0, wd.r, wd.z], front: wd.front, left: false, r: wd.r, geo: bikeWheelGeo(wd.r, wd.w) }));
  }
  else throw new Error('no model ' + name);
  GEO[name] = b.build();
  return GEO[name];
}
// an imported bike (models_sf.bin) keeps the procedural one's info but brings its own seat, bars and wheels
export function bikeInfo(name) {
  vehicleGeo(name);
  const o = MODELS[name] && MODELS[name].bike;
  if (!o) return BIKE_INFO[name];
  return BIKE_INFO['_m:' + name] || (BIKE_INFO['_m:' + name] = Object.assign({}, BIKE_INFO[name], o));
}

// police light bar for the imported police car (flashing done via a second instanced mesh)
export function lightbarGeo() {
  if (GEO._lightbar) return GEO._lightbar;
  const b = new GeoBuilder();
  b.box(0.3, 0, 0, 0.55, 0.14, 0.26, 0xff1020, F.EMIT);
  b.box(-0.3, 0, 0, 0.55, 0.14, 0.26, 0x1050ff, F.EMIT);
  return (GEO._lightbar = b.build());
}

// ===================================================================== procedural people
// same 9-part layout as the converted models: torso, uarmL, farmL, uarmR, farmR, thighL, shinL, thighR, shinR
// left = +X (characters face +Z)
export const PART_NAMES = ['torso', 'uarmL', 'farmL', 'uarmR', 'farmR', 'thighL', 'shinL', 'thighR', 'shinR'];
export const PART_PARENT = [-1, 0, 1, 0, 3, -1, 5, -1, 7];

function pedModel(style) {
  const H = style.h || 1.0;
  const shirt = F.PAINT, pants = F.PAINT2, skin = F.SKIN;
  const pel = 0.95 * H;
  const piv = {
    torso: [0, pel, 0], uarmL: [0.21 * style.w + 0.06, 1.42 * H, 0], farmL: [0.21 * style.w + 0.065, 1.15 * H, 0],
    uarmR: [-0.21 * style.w - 0.06, 1.42 * H, 0], farmR: [-0.21 * style.w - 0.065, 1.15 * H, 0],
    thighL: [0.1 * style.w, 0.93 * H, 0], shinL: [0.1 * style.w, 0.5 * H, 0],
    thighR: [-0.1 * style.w, 0.93 * H, 0], shinR: [-0.1 * style.w, 0.5 * H, 0],
  };
  const parts = PART_NAMES.map((name) => ({ name, b: new GeoBuilder() }));
  const P = (n) => parts[PART_NAMES.indexOf(n)].b;
  const w = style.w, belly = style.belly || 0;
  // torso (relative to pelvis)
  const t = P('torso');
  t.taper(0, -0.08 * H, 0, 0.34 * w, 0.2 + belly * 0.5, 0.2 * H, 0.36 * w + belly * 0.3, 0.22 + belly, 0xffffff, pants);
  t.taper(0, 0.12 * H, 0.0, 0.36 * w + belly * 0.3, 0.22 + belly, 0.37 * H, 0.42 * w, 0.22, 0xffffff, shirt);
  t.box(0, 0.49 * H, 0, 0.12, 0.07 * H, 0.12, 0xffffff, skin);
  t.taper(0, 0.55 * H, 0.01, 0.2, 0.22, 0.24 * H, 0.18, 0.2, 0xffffff, skin);
  // face details
  t.box(0.045, 0.69 * H, 0.115, 0.035, 0.03, 0.01, 0x222222); t.box(-0.045, 0.69 * H, 0.115, 0.035, 0.03, 0.01, 0x222222);
  if (style.hair === 'long') { t.box(0, 0.68 * H, -0.03, 0.23, 0.15 * H, 0.2, style.hairCol); t.box(0, 0.42 * H, -0.08, 0.22, 0.28 * H, 0.08, style.hairCol); }
  else if (style.hair === 'cap') { t.box(0, 0.76 * H, 0, 0.22, 0.06, 0.23, style.capCol, F.PAINT2); t.box(0, 0.76 * H, 0.15, 0.2, 0.025, 0.12, style.capCol, F.PAINT2); }
  else if (style.hair === 'short') t.box(0, 0.76 * H, -0.01, 0.21, 0.05, 0.215, style.hairCol);
  if (style.shades) t.box(0, 0.685 * H, 0.118, 0.16, 0.04, 0.01, 0x050505);
  // arms
  for (const s of ['L', 'R']) {
    const ua = P('uarm' + s), fa = P('farm' + s);
    ua.box(0, -0.27 * H, 0, 0.11, 0.29 * H, 0.11, 0xffffff, style.sleeves ? shirt : skin);
    ua.box(0, -0.12 * H, 0, 0.12, 0.13 * H, 0.12, 0xffffff, shirt);
    fa.box(0, -0.25 * H, 0, 0.09, 0.27 * H, 0.09, 0xffffff, skin);
    fa.box(0, -0.33 * H, 0.01, 0.08, 0.09 * H, 0.1, 0xffffff, skin);
    const th = P('thigh' + s), sh = P('shin' + s);
    th.box(0, -0.44 * H, 0, 0.15 * w + belly * 0.2, 0.45 * H, 0.17, 0xffffff, pants);
    sh.box(0, -0.42 * H, 0, 0.13, 0.42 * H, 0.14, 0xffffff, style.shorts ? skin : pants);
    sh.box(0, -0.5 * H, 0.04, 0.14, 0.09 * H, 0.26, style.shoe);
  }
  return {
    kind: 'char', procedural: true, height: 1.8 * H, hipY: pel,
    parts: parts.map((p, i) => ({ name: p.name, pivot: piv[p.name], parent: PART_PARENT[i], geo: p.b.build() })),
  };
}

export function buildPedModels() {
  MODELS.pedA = pedModel({ w: 1.0, h: 1.0, hair: 'short', hairCol: 0x2a1a0e, shoe: 0x202020 });
  MODELS.pedB = pedModel({ w: 0.88, h: 0.95, hair: 'long', hairCol: 0x3a2412, shoe: 0xd02060, shorts: true });
  MODELS.pedC = pedModel({ w: 1.12, h: 1.02, hair: 'cap', capCol: 0xffffff, shoe: 0xf0f0f0, belly: 0.06, shades: true });
  MODELS.pedD = pedModel({ w: 0.95, h: 0.98, hair: 'short', hairCol: 0xe8d090, shoe: 0x6a4020, shorts: true, sleeves: true, shades: true });
}

// ===================================================================== props (merged into the city)
// how much geometry trees, palms and lamps get (city.js sets it from the graphics level): 0 low, 1 high, 2 Ultra
export const NATURE = { lod: 1 };
export function palm(b, x, z, h, lean, rot) {
  const L = NATURE.lod, segs = L > 1 ? 6 : 3, sd = L > 1 ? 7 : L ? 5 : 4;
  const dx = Math.cos(rot) * lean, dz = Math.sin(rot) * lean, rnd = (n) => { const q = Math.sin(x * 12.9 + z * 78.2 + n * 37.7) * 43758.5; return q - Math.floor(q); };
  const at = (t) => [x + dx * t * t * h, t * h, z + dz * t * t * h], rad = (t) => 0.17 + 0.05 * (1 - t) + 0.16 * Math.pow(1 - t, 6);
  for (let i = 0; i < segs; i++) {
    const t0 = i / segs, t1 = (i + 1) / segs, A = at(t0), B = at(t1), ra = rad(t0), rb = rad(t1), c = i % 2 ? 0x8d7860 : 0x9c876c;
    for (let k = 0; k < sd; k++) {
      const a0 = (k / sd) * Math.PI * 2 + 0.78, a1 = ((k + 1) / sd) * Math.PI * 2 + 0.78, c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
      const p = [[A[0] + c0 * ra, A[1], A[2] + s0 * ra], [B[0] + c0 * rb, B[1], B[2] + s0 * rb], [B[0] + c1 * rb, B[1], B[2] + s1 * rb], [A[0] + c1 * ra, A[1], A[2] + s1 * ra]], n0 = [c0, 0, s0], n1 = [c1, 0, s1];
      b.quadN(p[0], p[1], p[2], p[3], n0, n0, n1, n1, c);
    }
  }
  const [px, py, pz] = at(1);
  if (L > 1) { b.cyl(px, py - 0.7, pz, 0.2, 0.75, 7, 0x6f8a3c, 255, 'y', 0.13, false); for (let i = 0; i < 3; i++) { const a = rot + i * 2.1; b.sphere(px + Math.cos(a) * 0.26, py - 0.12, pz + Math.sin(a) * 0.26, 0.14, 0.17, 0.14, 7, 4, 0x6b5a2c); } }
  // fronds: a rib that arches out and droops, with separate leaflets down both sides
  const nf = L > 1 ? 11 : L ? 8 : 6, ns = L > 1 ? 5 : L ? 3 : 2;
  for (let i = 0; i < nf; i++) {
    const a = (i / nf) * Math.PI * 2 + rot + rnd(i) * 0.4, ca = Math.cos(a), sa = Math.sin(a), tier = i % 2, len = 2.9 + rnd(i + 20) * 0.7, up = tier ? 0.95 : 0.45, dr = tier ? 1.5 : 2.3;
    const rib = (t) => [px + ca * len * t * (1 - 0.12 * t), py + up * t * 1.7 - dr * t * t, pz + sa * len * t * (1 - 0.12 * t)];
    const g = [0x3c8a3c, 0x4a9a42, 0x2f7a35][i % 3], g2 = [0x5aa94c, 0x63ae4a, 0x478f40][i % 3];
    for (let k = 0; k < ns; k++) {
      const t0 = 0.08 + 0.92 * k / ns, t1 = 0.08 + 0.92 * (k + 1) / ns, tm = (t0 + t1) / 2, P = rib(t0), Q = rib(t1), M = rib(tm), w = (0.78 * Math.sin(Math.PI * Math.min(0.92, 0.18 + tm * 0.8)) + 0.1);
      const fx = ca * len * (0.16 + 0.12 * tm), fz = sa * len * (0.16 + 0.12 * tm);
      for (const sg of [1, -1]) {
        const T = [M[0] - sa * w * sg + fx, M[1] - 0.34 * w - 0.12, M[2] + ca * w * sg + fz], n = [-sa * sg * 0.35, 0.9, ca * sg * 0.35], nn = [sa * sg * 0.3, -0.7, -ca * sg * 0.3];
        if (sg > 0) { b.triN(P, T, Q, n, n, n, g, F.LEAF); b.triN(P, Q, T, nn, nn, nn, g2, F.LEAF); } else { b.triN(P, Q, T, n, n, n, g, F.LEAF); b.triN(P, T, Q, nn, nn, nn, g2, F.LEAF); }
      }
    }
  }
}

export function tree(b, x, z, h, col) {
  const L = NATURE.lod, rnd = (n) => { const q = Math.sin(x * 3.9 + z * 58.2 + n * 17.7) * 43758.5; return q - Math.floor(q); };
  b.cyl(x, 0, z, 0.24, h * 0.5, L > 1 ? 7 : 5, 0x6b5138, 255, 'y', 0.15, false);
  const R = h * 0.27, su = L > 1 ? 9 : 7, sv = L > 1 ? 6 : 4, n = L > 1 ? 5 : L ? 3 : 2;
  const k = (c, f) => (Math.min(255, (c >> 16 & 255) * f) << 16) | (Math.min(255, (c >> 8 & 255) * f) << 8) | Math.min(255, (c & 255) * f);
  b.sphere(x, h * 0.68, z, R * 1.05, R * 0.95, R * 1.05, su, sv, col, F.LEAF);
  for (let i = 1; i < n; i++) { const a = i * 2.4 + rnd(1) * 6, r = R * (0.55 + 0.25 * rnd(i)); b.sphere(x + Math.cos(a) * R * 0.72, h * (0.56 + 0.2 * rnd(i + 9)), z + Math.sin(a) * R * 0.72, r * 1.15, r, r * 1.15, su, sv, k(col, 0.85 + 0.3 * rnd(i + 4)), F.LEAF); }
}

export function lamp(b, x, z, ang) {
  const L = NATURE.lod, c = 0x2f3238, dx = Math.cos(ang), dz = Math.sin(ang);
  if (!L) { b.box(x, 0, z, 0.16, 6.5, 0.16, c); b.box(x + dx * 0.6, 6.4, z + dz * 0.6, Math.abs(dx) * 1.2 + 0.12, 0.1, Math.abs(dz) * 1.2 + 0.12, c); }
  else {
    b.cyl(x, 0.1, z, 0.17, 0.55, 8, c); b.cyl(x, 0.6, z, 0.095, 5.5, 7, c, 255, 'y', 0.06, false);
    let P = [x, 6.0, z]; // the arm sweeps up and over
    for (const [r, y] of [[0.18, 6.28], [0.55, 6.46], [1.2, 6.44]]) { const Q = [x + dx * r, y, z + dz * r], w = 0.045; b.quad([P[0] - dz * w, P[1], P[2] + dx * w], [P[0] + dz * w, P[1], P[2] - dx * w], [Q[0] + dz * w, Q[1], Q[2] - dx * w], [Q[0] - dz * w, Q[1], Q[2] + dx * w], c); b.quad([P[0] + dz * w, P[1] - 0.08, P[2] - dx * w], [P[0] - dz * w, P[1] - 0.08, P[2] + dx * w], [Q[0] - dz * w, Q[1] - 0.08, Q[2] + dx * w], [Q[0] + dz * w, Q[1] - 0.08, Q[2] - dx * w], c); for (const s of [1, -1]) { const u = [P[0] - dz * w * s, P[1], P[2] + dx * w * s], v = [Q[0] - dz * w * s, Q[1], Q[2] + dx * w * s], u2 = [u[0], u[1] - 0.08, u[2]], v2 = [v[0], v[1] - 0.08, v[2]]; if (s > 0) b.quad(u2, v2, v, u, c); else b.quad(v2, u2, u, v, c); } P = Q; }
  }
  b.box(x + dx * 1.35, 6.3, z + dz * 1.35, 0.3 + Math.abs(dx) * 0.4, 0.1, 0.3 + Math.abs(dz) * 0.4, c);
  b.box(x + dx * 1.35, 6.24, z + dz * 1.35, 0.22 + Math.abs(dx) * 0.36, 0.06, 0.22 + Math.abs(dz) * 0.36, 0xffe3b0, 128, { bottom: true });
}
