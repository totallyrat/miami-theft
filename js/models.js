import * as THREE from './three.js';

// ===================================================================== GeoBuilder
// Collects flat-shaded, vertex-coloured triangles. Colour alpha = material flag:
// 0 paint, 64 paint2, 128 emissive, 192 windows/skin, 255 plain.
// colour-alpha material flags (decoded as alpha*8 in the shaders)
export const F = { PAINT: 0, PAINT2: 64, TINT: 64, RUBBER: 96, EMIT: 128, METAL: 160, WIN: 192, SKIN: 192, GLASS: 224, PLAIN: 255 };
const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _e1 = new THREE.Vector3(), _e2 = new THREE.Vector3();

export class GeoBuilder {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.mat = null; this.stack = []; }
  get count() { return this.pos.length / 3; }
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
  tri(a, b, c, color, flag = 255) {
    const m = this.mat;
    const pts = [a, b, c].map((p) => { _v.set(p[0], p[1], p[2]); if (m) _v.applyMatrix4(m); return [_v.x, _v.y, _v.z]; });
    _e1.set(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1], pts[1][2] - pts[0][2]);
    _e2.set(pts[2][0] - pts[0][0], pts[2][1] - pts[0][1], pts[2][2] - pts[0][2]);
    _n.crossVectors(_e1, _e2);
    if (_n.lengthSq() < 1e-12) return;
    _n.normalize();
    const c3 = this._c(color);
    for (let i = 0; i < 3; i++) {
      this.pos.push(pts[i][0], pts[i][1], pts[i][2]);
      this.nor.push(_n.x, _n.y, _n.z);
      this.col.push(c3[0], c3[1], c3[2], flag);
    }
  }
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
      if (rev) this.quad(p0, p3, p2, p1, color, flag); else this.quad(p0, p1, p2, p3, color, flag);
      if (caps) {
        const cb = P(0, 0, 0), ct = P(0, len, 0);
        if (rev) { this.tri(cb, p0, p1, color, flag); if (r2 > 0) this.tri(ct, p2, p3, color, flag); }
        else { this.tri(cb, p1, p0, color, flag); if (r2 > 0) this.tri(ct, p3, p2, color, flag); }
      }
    }
  }
  // wheel = tyre + hub, axis along x
  wheel(x, y, z, r, w, tyre = 0x1a1a1a, hub = 0xb8b8b8, sides = 8) {
    this.cyl(x - w / 2, y, z, r, w, sides, tyre, 96, 'x');
    this.cyl(x > 0 ? x + w / 2 : x - w / 2 - 0.012, y, z, r * 0.55, 0.012, 6, hub, 160, 'x');
  }
  // flat-shaded ellipsoid (faces, heads, hair)
  sphere(x, y, z, rx, ry, rz, su, sv, color, flag = 255, vFrom = 0, vTo = 1) {
    const P = (i, j) => { const u = (i / su) * Math.PI * 2, v = (vFrom + (j / sv) * (vTo - vFrom)) * Math.PI; return [x + Math.sin(v) * Math.cos(u) * rx, y + Math.cos(v) * ry, z + Math.sin(v) * Math.sin(u) * rz]; };
    for (let i = 0; i < su; i++) for (let j = 0; j < sv; j++) {
      const a = P(i, j), b = P(i + 1, j), c = P(i + 1, j + 1), d = P(i, j + 1);
      this.tri(a, b, c, color, flag); this.tri(a, c, d, color, flag);
    }
  }
  merge(other) { this.pos.push(...other.pos); this.nor.push(...other.nor); this.col.push(...other.col); }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.pos), 3));
    const n = new Int8Array(this.nor.length);
    for (let i = 0; i < n.length; i++) n[i] = Math.round(this.nor[i] * 127);
    g.setAttribute('normal', new THREE.BufferAttribute(n, 3, true));
    g.setAttribute('col', new THREE.BufferAttribute(new Uint8Array(this.col), 4, true));
    g.computeBoundingSphere();
    return g;
  }
}

// ===================================================================== binary model loader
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

function lights(b, L, W, y, front = true, back = true) {
  if (front) { b.box(W / 2 - 0.28, y, L / 2 - 0.02, 0.36, 0.14, 0.06, HEAD, F.EMIT); b.box(-W / 2 + 0.28, y, L / 2 - 0.02, 0.36, 0.14, 0.06, HEAD, F.EMIT); }
  if (back) { b.box(W / 2 - 0.25, y, -L / 2 + 0.02, 0.32, 0.12, 0.06, TAIL, F.EMIT); b.box(-W / 2 + 0.25, y, -L / 2 + 0.02, 0.32, 0.12, 0.06, TAIL, F.EMIT); }
}

function wheels4(b, L, W, r, w, fz, rz, sides = 8) {
  for (const sx of [1, -1]) for (const z of [fz, rz]) b.wheel(sx * (W / 2 - w / 2 + 0.04), r, z, r, w, 0x1a1a1a, 0xb0b0b0, sides);
}

// generic car: lower body + glass cabin + roof
function carShape(b, o) {
  const { L, W } = o;
  const y0 = o.clear || 0.28, yb = o.bodyH || 0.95, yr = o.roofH || 1.45;
  const hood = o.hood || 0.08;
  // lower body (paint), slightly lower at the nose
  b.hexa([[-W / 2, y0, -L / 2], [W / 2, y0, -L / 2], [W / 2, y0, L / 2], [-W / 2, y0, L / 2],
    [-W / 2, yb - 0.04, -L / 2 + 0.05], [W / 2, yb - 0.04, -L / 2 + 0.05], [W / 2, yb - hood, L / 2 - 0.12], [-W / 2, yb - hood, L / 2 - 0.12]], 0xffffff, F.PAINT);
  // cabin glass
  if (!o.noCabin) {
    const cf = o.cabF, cr = o.cabR, rf = o.roofF, rr = o.roofR, i1 = 0.06, i2 = o.roofInset || 0.2;
    b.hexa([[-W / 2 + i1, yb - 0.02, cr], [W / 2 - i1, yb - 0.02, cr], [W / 2 - i1, yb - 0.02, cf], [-W / 2 + i1, yb - 0.02, cf],
      [-W / 2 + i2, yr, rr], [W / 2 - i2, yr, rr], [W / 2 - i2, yr, rf], [-W / 2 + i2, yr, rf]], GLASS, GF, { top: false });
    // roof plate + pillars (paint)
    b.hexa([[-W / 2 + i2 - 0.02, yr - 0.02, rr - 0.03], [W / 2 - i2 + 0.02, yr - 0.02, rr - 0.03], [W / 2 - i2 + 0.02, yr - 0.02, rf + 0.03], [-W / 2 + i2 - 0.02, yr - 0.02, rf + 0.03],
      [-W / 2 + i2, yr + 0.05, rr], [W / 2 - i2, yr + 0.05, rr], [W / 2 - i2, yr + 0.05, rf], [-W / 2 + i2, yr + 0.05, rf]], 0xffffff, F.PAINT);
    const mid = (rf + rr) / 2;
    for (const s of [1, -1]) {
      const xo = s * (W / 2 - (i1 + i2) / 2);
      b.box(xo, yb - 0.02, (cf + rf) / 2, 0.08, yr - yb + 0.03, 0.08, 0xffffff, F.PAINT);
      b.box(xo, yb - 0.02, mid, 0.06, yr - yb + 0.03, 0.12, 0xffffff, F.PAINT);
      b.box(xo, yb - 0.02, (cr + rr) / 2, 0.08, yr - yb + 0.03, 0.08, 0xffffff, F.PAINT);
    }
  }
  // bumpers + grille
  b.box(0, y0 - 0.02, L / 2 - 0.02, W - 0.1, 0.22, 0.14, o.bumper || DARK);
  b.box(0, y0 - 0.02, -L / 2 + 0.02, W - 0.1, 0.22, 0.14, o.bumper || DARK);
  b.box(0, yb - 0.42, L / 2, W * 0.45, 0.16, 0.04, DARK);
  lights(b, L, W, yb - 0.3);
  // mirrors
  for (const s of [1, -1]) b.box(s * (W / 2 + 0.06), yb, o.cabF - 0.1, 0.14, 0.1, 0.12, 0xffffff, F.PAINT);
  wheels4(b, L, W, o.wheelR || 0.34, o.wheelW || 0.26, L / 2 - (o.axleF || 0.78), -L / 2 + (o.axleR || 0.8), o.wheelSides || 8);
}

const BUILDERS = {
  // Fuera Streets lowrider: long, low, candy paint, chrome everything, whitewalls + wire wheels
  lowrider(b) {
    const L = 5.6, W = 2.0;
    carShape(b, { L, W, clear: 0.16, bodyH: 0.8, roofH: 1.24, cabF: 0.35, cabR: -1.45, roofF: -0.15, roofR: -1.15, hood: 0.02, bumper: CHROME, wheelR: 0.3, wheelW: 0.22, axleF: 1.15, axleR: 1.05, wheelSides: 12 });
    b.box(0, 0.6, 0, W + 0.02, 0.04, L - 0.4, CHROME, F.METAL);                       // chrome belt line
    b.box(0, 0.82, L / 2 - 0.9, W * 0.7, 0.03, 1.2, CHROME, F.METAL);                 // hood ornament strip
    b.box(0, 0.3, L / 2 - 0.02, W * 0.55, 0.26, 0.06, CHROME, F.METAL);               // big grille
    for (const sx of [1, -1]) for (const z of [L / 2 - 1.15, -L / 2 + 1.05]) {
      const xo = sx > 0 ? W / 2 + 0.03 : -W / 2 - 0.05;
      b.cyl(xo, 0.3, z, 0.24, 0.02, 12, 0xf4f4f4, 255, 'x');                         // whitewall
      b.cyl(xo + (sx > 0 ? 0.005 : -0.005), 0.3, z, 0.16, 0.025, 12, CHROME, F.METAL, 'x'); // wire rim
      for (let k = 0; k < 6; k++) { b.push(new THREE.Matrix4().makeTranslation(xo + 0.012 * sx, 0.3, z).multiply(new THREE.Matrix4().makeRotationX(k * Math.PI / 6))); b.box(0, -0.15, 0, 0.012, 0.3, 0.015, 0xdedede, F.METAL); b.pop(); }
    }
    b.box(0, 1.25, -0.6, 1.3, 0.02, 0.9, 0x111111, F.PAINT);                         // vinyl roof
  },
  taxi(b) {
    carShape(b, { L: 4.6, W: 1.9, cabF: 0.75, cabR: -1.35, roofF: 0.25, roofR: -1.0 });
    b.box(0, 1.5, -0.35, 0.7, 0.22, 0.32, 0xfff36b, F.EMIT);
  },
  sedan(b) { carShape(b, { L: 4.5, W: 1.85, cabF: 0.7, cabR: -1.3, roofF: 0.2, roofR: -0.95 }); },
  coupe(b) { carShape(b, { L: 4.3, W: 1.85, bodyH: 0.85, roofH: 1.25, cabF: 0.55, cabR: -1.3, roofF: 0.0, roofR: -0.85, hood: 0.12 }); },
  supercar(b) {
    carShape(b, { L: 4.5, W: 2.0, clear: 0.18, bodyH: 0.72, roofH: 1.08, cabF: 0.6, cabR: -1.1, roofF: -0.15, roofR: -0.85, hood: 0.2, wheelR: 0.33, roofInset: 0.3 });
    b.box(0, 0.95, -2.05, 1.8, 0.05, 0.35, 0xffffff, F.PAINT); // wing
    for (const s of [1, -1]) b.box(s * 0.7, 0.72, -2.05, 0.06, 0.24, 0.2, DARK);
    for (const s of [1, -1]) b.box(s * 1.0, 0.45, -0.45, 0.04, 0.22, 0.9, DARK); // side intakes
  },
  muscle2(b) {
    carShape(b, { L: 4.8, W: 1.95, bodyH: 0.9, roofH: 1.32, cabF: 0.35, cabR: -1.35, roofF: -0.15, roofR: -0.95, hood: 0.02 });
    b.box(0, 0.88, 1.0, 0.7, 0.14, 1.0, DARK); // hood scoop
    b.box(0.25, 0.9, -1.2, 0.18, 0.02, 3.6, 0xf2f2f2); b.box(-0.25, 0.9, -1.2, 0.18, 0.02, 3.6, 0xf2f2f2);
  },
  suv(b) { carShape(b, { L: 4.8, W: 2.0, clear: 0.42, bodyH: 1.2, roofH: 1.95, cabF: 0.9, cabR: -2.3, roofF: 0.5, roofR: -2.3, wheelR: 0.42, wheelW: 0.3, roofInset: 0.12 }); b.box(0, 1.98, -0.9, 1.6, 0.06, 2.4, DARK); },
  van(b) {
    const L = 5.2, W = 2.05;
    b.box(0, 0.35, -0.35, W, 1.95, L - 0.7, 0xffffff, F.PAINT);
    b.hexa([[-W / 2, 0.35, 1.9], [W / 2, 0.35, 1.9], [W / 2, 0.35, 2.6], [-W / 2, 0.35, 2.6], [-W / 2, 1.25, 1.9], [W / 2, 1.25, 1.9], [W / 2, 1.05, 2.55], [-W / 2, 1.05, 2.55]], 0xffffff, F.PAINT);
    b.hexa([[-W / 2 + 0.04, 1.25, 1.55], [W / 2 - 0.04, 1.25, 1.55], [W / 2 - 0.04, 1.25, 1.95], [-W / 2 + 0.04, 1.25, 1.95], [-W / 2 + 0.06, 2.2, 1.3], [W / 2 - 0.06, 2.2, 1.3], [W / 2 - 0.06, 2.2, 1.45], [-W / 2 + 0.06, 2.2, 1.45]], GLASS, GF, { top: false });
    b.box(0, 1.35, -0.2, W + 0.02, 0.5, 2.4, GLASS, GF, { top: false, bottom: false, front: false, back: false });
    b.box(0, 0.3, 2.6, W - 0.1, 0.22, 0.14, DARK); b.box(0, 0.3, -2.6, W - 0.1, 0.22, 0.14, DARK);
    lights(b, L + 0.1, W, 0.75);
    wheels4(b, L, W, 0.38, 0.28, 1.75, -1.7);
  },
  icecream(b) {
    BUILDERS.van(b);
    b.cyl(0, 2.3, -0.6, 0.03, 0.9, 8, 0xd9a35b, 255, 'y', 0.38);
    b.cyl(0, 3.2, -0.6, 0.44, 0.45, 8, 0xffb6d5, 255, 'y', 0.12);
    for (const s of [1, -1]) b.box(s * 1.03, 1.0, -0.4, 0.04, 0.8, 1.6, 0xffe066, F.EMIT, { top: false, bottom: false });
  },
  pickup(b) {
    const L = 5.1, W = 2.0;
    carShape(b, { L, W, clear: 0.42, bodyH: 1.15, roofH: 1.85, cabF: 1.0, cabR: -0.35, roofF: 0.6, roofR: -0.3, wheelR: 0.42, wheelW: 0.3, axleR: 0.85, roofInset: 0.14 });
    // bed
    b.box(0, 1.05, -1.5, W - 0.2, 0.05, 2.0, DARK);
  },
  monster(b) {
    const L = 5.0, W = 2.4;
    b.box(0, 1.25, 0, 1.4, 0.35, 3.8, 0x333333);
    carShape(b, { L, W, clear: 1.45, bodyH: 2.15, roofH: 2.85, cabF: 1.0, cabR: -0.35, roofF: 0.55, roofR: -0.3, wheelR: 0, wheelW: 0, roofInset: 0.16 });
    for (const sx of [1, -1]) for (const z of [1.55, -1.55]) b.wheel(sx * 1.25, 0.82, z, 0.82, 0.6, 0x141414, 0xffd400, 10);
  },
  limo(b) {
    carShape(b, { L: 7.0, W: 1.95, cabF: 1.6, cabR: -2.5, roofF: 1.1, roofR: -2.2, axleF: 0.95, axleR: 1.0 });
    for (const s of [1, -1]) b.box(s * 0.91, 0.98, -0.5, 0.06, 0.38, 0.12, 0xffffff, F.PAINT);
  },
  bus(b) {
    const L = 11, W = 2.6;
    b.box(0, 0.35, 0, W, 2.8, L, 0xffffff, F.PAINT);
    b.box(0, 1.45, -0.5, W + 0.02, 1.05, L - 2.2, GLASS, GF, { top: false, bottom: false });
    b.box(0, 1.0, L / 2 + 0.01, W - 0.3, 2.0, 0.02, GLASS);
    b.box(0, 2.7, L / 2 + 0.02, 1.6, 0.3, 0.02, 0xffb300, F.EMIT);
    lights(b, L + 0.05, W, 0.7);
    wheels4(b, L, W, 0.5, 0.35, 3.6, -3.4, 10);
  },
  buggy(b) {
    const L = 3.6, W = 1.8;
    b.hexa([[-0.7, 0.45, -1.5], [0.7, 0.45, -1.5], [0.7, 0.45, 1.6], [-0.7, 0.45, 1.6], [-0.7, 0.8, -1.4], [0.7, 0.8, -1.4], [0.55, 0.7, 1.5], [-0.55, 0.7, 1.5]], 0xffffff, F.PAINT);
    for (const s of [1, -1]) { b.box(s * 0.6, 0.8, -0.7, 0.07, 0.95, 0.07, DARK); b.box(s * 0.6, 0.8, 0.5, 0.07, 0.85, 0.07, DARK); }
    b.box(0, 1.72, -0.1, 1.27, 0.07, 1.3, DARK);
    b.box(0, 0.8, -0.35, 0.9, 0.25, 0.6, 0x222222);
    b.box(0, 0.65, -1.7, 1.2, 0.15, 0.4, 0x555555);
    for (const sx of [1, -1]) for (const z of [1.25, -1.2]) b.wheel(sx * 0.95, 0.47, z, 0.47, 0.4, 0x151515, 0xcccccc, 10);
    lights(b, L, 1.3, 0.75, true, true);
  },
  golfcart(b) {
    b.box(0, 0.25, 0, 1.2, 0.45, 2.3, 0xffffff, F.PAINT);
    b.box(0, 0.7, -0.4, 1.1, 0.25, 0.5, 0xe8e0d0);
    b.box(0, 0.7, -0.62, 1.1, 0.6, 0.12, 0xe8e0d0);
    for (const s of [1, -1]) { b.box(s * 0.52, 0.7, 0.55, 0.05, 1.2, 0.05, 0xdddddd); b.box(s * 0.52, 0.7, -1.0, 0.05, 1.2, 0.05, 0xdddddd); }
    b.box(0, 1.9, -0.2, 1.3, 0.06, 1.9, 0xffffff, F.PAINT);
    b.box(0, 0.75, 0.62, 1.0, 0.5, 0.04, GLASS);
    for (const sx of [1, -1]) for (const z of [0.8, -0.8]) b.wheel(sx * 0.58, 0.24, z, 0.24, 0.18, 0x111111, 0xdddddd, 8);
  },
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
  b.cyl(-w / 2, r, fz, r, w, 10, 0x151515, 255, 'x'); b.cyl(-w / 2 - 0.01, r, fz, r * 0.55, w + 0.02, 6, 0x9a9a9a, 255, 'x');
  b.cyl(-w / 2, r, rz, r, w + 0.04, 10, 0x151515, 255, 'x'); b.cyl(-w / 2 - 0.01, r, rz, r * 0.55, w + 0.06, 6, 0x9a9a9a, 255, 'x');
  return { fz, rz, r };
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
export function vehicleGeo(name) {
  if (GEO[name]) return GEO[name];
  const b = new GeoBuilder();
  if (BUILDERS[name]) BUILDERS[name](b);
  else if (BIKES[name]) BIKE_INFO[name] = BIKES[name](b);
  else throw new Error('no model ' + name);
  GEO[name] = b.build();
  return GEO[name];
}
export function bikeInfo(name) { vehicleGeo(name); return BIKE_INFO[name]; }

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
export function palm(b, x, z, h, lean, rot) {
  // ~50 triangles: 3 trunk segments x 4 sides + 6 double-sided fronds
  const segs = 3, r0 = 0.26, r1 = 0.16;
  const dx = Math.cos(rot) * lean, dz = Math.sin(rot) * lean;
  let px = x, pz = z, py = 0;
  for (let i = 0; i < segs; i++) {
    const t0 = i / segs, t1 = (i + 1) / segs;
    const ax = x + dx * t0 * t0 * h, az = z + dz * t0 * t0 * h, bx = x + dx * t1 * t1 * h, bz = z + dz * t1 * t1 * h;
    const ra = r0 + (r1 - r0) * t0, rb = r0 + (r1 - r0) * t1;
    const y0 = t0 * h, y1 = t1 * h;
    const c = i % 2 ? 0x8a6a48 : 0x9a7a55;
    for (let k = 0; k < 4; k++) {
      const a0 = (k / 4) * Math.PI * 2 + 0.78, a1 = ((k + 1) / 4) * Math.PI * 2 + 0.78;
      b.quad([ax + Math.cos(a0) * ra, y0, az + Math.sin(a0) * ra], [ax + Math.cos(a1) * ra, y0, az + Math.sin(a1) * ra],
        [bx + Math.cos(a1) * rb, y1, bz + Math.sin(a1) * rb], [bx + Math.cos(a0) * rb, y1, bz + Math.sin(a0) * rb], c);
    }
    px = bx; pz = bz; py = y1;
  }
  const leaves = 6;
  for (let i = 0; i < leaves; i++) {
    const a = (i / leaves) * Math.PI * 2 + rot;
    const ca = Math.cos(a), sa = Math.sin(a), L = 3.2;
    const tip = [px + ca * L, py - 1.3, pz + sa * L];
    const mid = [px + ca * L * 0.5, py + 0.35, pz + sa * L * 0.5];
    const w = 0.6;
    const l1 = [mid[0] - sa * w, mid[1] - 0.15, mid[2] + ca * w], l2 = [mid[0] + sa * w, mid[1] - 0.15, mid[2] - ca * w];
    const top = [px, py + 0.1, pz];
    const g = i % 2 ? 0x2f8a3a : 0x3aa046;
    b.tri(top, l1, mid, g); b.tri(top, mid, l2, g); b.tri(mid, l1, tip, 0x2a7a33); b.tri(mid, tip, l2, 0x2a7a33);
    b.tri(top, mid, l1, g); b.tri(top, l2, mid, g); b.tri(mid, tip, l1, 0x2a7a33); b.tri(mid, l2, tip, 0x2a7a33);
  }
}

export function tree(b, x, z, h, col) {
  b.box(x, 0, z, 0.35, h * 0.45, 0.35, 0x6b4a2e);
  b.taper(x, h * 0.35, z, 2.6, 2.6, h * 0.45, 1.6, 1.6, col);
  b.taper(x, h * 0.8, z, 1.6, 1.6, h * 0.3, 0.4, 0.4, col);
}

export function lamp(b, x, z, ang) {
  b.box(x, 0, z, 0.16, 6.5, 0.16, 0x3a3a3f);
  const dx = Math.cos(ang) * 1.2, dz = Math.sin(ang) * 1.2;
  b.box(x + dx / 2, 6.4, z + dz / 2, Math.abs(dx) + 0.12, 0.1, Math.abs(dz) + 0.12, 0x3a3a3f);
  b.box(x + dx, 6.2, z + dz, 0.45, 0.16, 0.45, 0xfff0c0, 128);
}
