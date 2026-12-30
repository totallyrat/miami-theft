// Isla Aurelia, drawn: the shore, the golf course and its hills, the streets, sixteen mansions in five styles (yours is in
// aureliamansion.js), the country club with its three courts, the harbour and the two ferry landings. Everything goes into
// the city's chunk builders, so it is only there while you are near (stream.js). The plan itself is in aurelia.js.
import * as THREE from './three.js';
import { G } from './game.js';
import { F, NATURE, palm, tree } from './models.js';
import { shape } from './stream.js';
import { text, textPx } from './archi.js';
import { inset, clip } from './shores.js';
import { loft } from './craft.js';
import * as A from './aurelia.js';
import * as KT from './keykit.js';
import * as MS from './mainstreet.js';
import * as FN from './furniture.js';
import { homeOutside } from './aureliamansion.js';
import { STYLES, balustrade, columnAt, mv } from './aureliahouses.js';

const { Site, sub, N, rod, rn, pickn, shade, at, rbox, win, door, hip, walls, railing } = KT;
const PI = Math.PI, M = F.METAL, E = F.EMIT, WD = F.WOOD, GL = F.GLASS, ST = F.STONE, SC = F.STUCCO, BT = { bottom: true }, NT = { top: false, bottom: false };
const LAWN = 0x5f8f42, SAND = 0xf0dfb6, WET = 0xd2bd8a, ASPH = 0x4b4946, PAVE = 0xd8cdb8, KERB = 0xeee6d6, WHITE = 0xfbf8f0, BRONZE = 0x3a3028, WARM = 0xffe2b0, IRON = 0x23242a;
const { AUR, BEACH, LOW, SHORE_IN, ZF, ROADS, PLOTS } = A;
// where expensive cars stand, where people are, what you can do (aurelialife.js)
export const CARS = [], LIFE = [], SPOTS = {};
export const life = (S, lx, lz, a, act, o = {}) => { const [x, z] = S.W(lx, lz); LIFE.push(Object.assign({ x, z, yaw: S.yaw + a, act }, o)); };
export const car = (S, lx, lz, a) => { const [x, z] = S.W(lx, lz); CARS.push({ x, z, yaw: S.yaw + a }); };
const mat = (x, y, z, a = 0) => new THREE.Matrix4().makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeRotationY(a));

// ------------------------------------------------------------------ the golf course: one square of the hills (note 2)
const ROUGH = [0x577f3b, 0x59823c, 0x557d3a], FAIR = [0x74ab4b, 0x69a044], GRN = [0x8cc864, 0x83c05c], TEE = [0x7fb956, 0x78b150], FRINGE = 0x71a448, BUNK = 0xf4e7c4, BANK = 0x8d8152;
const vert = (i, j) => { const h = A.gridY, x = A.GX + i * A.CELL, z = A.GZ + j * A.CELL; return { x, y: h(i, j), z, n: [h(i - 1, j) - h(i + 1, j), 2 * A.CELL, h(i, j - 1) - h(i, j + 1)], s: null }; };
function layers(v) { // how far inside each kind of ground this corner is
  let bun = -9, g = -9, t = -9, f = -9; for (const B of A.BUNKERS) if (Math.abs(v.x - B[0]) < 16 && Math.abs(v.z - B[1]) < 16) bun = Math.max(bun, A.bunkSd(B, v.x, v.z));
  for (const H of A.HOLES) { if (v.x < H.box.x0 || v.x > H.box.x1 || v.z < H.box.z0 || v.z > H.box.z1) continue; g = Math.max(g, A.greenSd(H, v.x, v.z)); t = Math.max(t, A.teeSd(H, v.x, v.z)); f = Math.max(f, A.fairSd(H, v.x, v.z)); }
  v.s = [A.AUR.sd(v.x, v.z) - SHORE_IN, bun, t, g, g + 2.2, f, -0.72 - v.y]; return v;
}
const cut = (P, k, sg) => { // the part of a polygon where layer k is on (sg 1) or off (-1)
  const out = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], p = a.s[k] * sg, q = b.s[k] * sg; if (p > 0) out.push(a); if ((p > 0) !== (q > 0)) { const t = p / (p - q), m = (u, w) => u + (w - u) * t; out.push({ x: m(a.x, b.x), y: m(a.y, b.y), z: m(a.z, b.z), n: a.n.map((u, c) => m(u, b.n[c])), s: a.s.map((u, c) => m(u, b.s[c])) }); } }
  return out;
};
const fan = (b, P, c, f = F.GRASS) => { for (let i = 1; i + 1 < P.length; i++) { const [p, q, r] = [P[0], P[i], P[i + 1]]; if (Math.abs((q.x - p.x) * (r.z - p.z) - (q.z - p.z) * (r.x - p.x)) > 1e-3) b.triN([p.x, p.y, p.z], [q.x, q.y, q.z], [r.x, r.y, r.z], p.n, q.n, r.n, c, f); } };
function square(b, ti, tj) {
  const i0 = ti * 4, j0 = tj * 4, kind = A.tileKind(ti, tj);
  if (kind === 2) { const [p, q, r, s] = [[0, 0], [4, 0], [4, 4], [0, 4]].map(([u, w]) => { const v = vert(i0 + u, j0 + w), h = A.gridY; v.n = [h(i0 + u - 4, j0 + w) - h(i0 + u + 4, j0 + w), 8 * A.CELL, h(i0 + u, j0 + w - 4) - h(i0 + u, j0 + w + 4)]; return v; }); const c = ROUGH[(ti * 7 + tj * 5) % 3]; fan(b, [p, s, r], c); fan(b, [p, r, q], c); return; }
  const V = []; for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) V.push(layers(vert(i0 + i, j0 + j)));
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
    const p = V[j * 5 + i], q = V[j * 5 + i + 1], r = V[j * 5 + i + 6], s = V[j * 5 + i + 5], ck = (i0 + i >> 1) + (j0 + j >> 1) & 1;
    for (let P of [[p, s, r], [p, r, q]]) {
      if (P.every((v) => v.s[0] <= 0)) continue; if (P.some((v) => v.s[0] < 0)) P = cut(P, 0, 1);
      for (const [k, c, f] of [[1, BUNK, F.SAND], [2, TEE[i0 + i & 1], 252], [3, GRN[i0 + i & 1], 252], [4, FRINGE, 252], [5, FAIR[ck], 252], [6, BANK, F.SAND]]) { if (P.length < 3 || P.every((v) => v.s[k] <= 0)) continue; if (P.every((v) => v.s[k] >= 0)) { fan(b, P, c, f); P = []; break; } fan(b, cut(P, k, 1), c, f); P = cut(P, k, -1); }
      if (P.length > 2) fan(b, P, ROUGH[(ti * 7 + tj * 5) % 3]);
    }
  }
}
shape(2, 2, (b, V, i) => square(b, V[i], V[i + 1]));

function course(city) {
  for (let j = 0; j < A.TZ; j++) for (let i = 0; i < A.TX; i++) { if (A.tileKind(i, j) === 3) continue; const x = A.GX + (i + 0.5) * A.TILE, z = A.GZ + (j + 0.5) * A.TILE, b = city.B(x, z); if (!b.note(2, [i, j], x, 1, z, A.TILE / 2, 4, A.TILE / 2)) square(b, i, j); }
  // the cart path
  const PT = 0xcfc4b0, w = 1.25, L = []; for (let i = 1; i < A.PATH.length; i++) { const a = A.PATH[i - 1], c = A.PATH[i], n = Math.max(1, Math.round(Math.hypot(c[0] - a[0], c[1] - a[1]) / 5)); for (let k = 0; k < n; k++) L.push([a[0] + (c[0] - a[0]) * k / n, a[1] + (c[1] - a[1]) * k / n]); } L.push(A.PATH[A.PATH.length - 1]);
  const Q = []; for (let i = 0; i + 1 < L.length; i++) { const g = (k) => L[Math.max(0, Math.min(L.length - 1, k))], [a, c, d, e] = [g(i - 1), g(i), g(i + 1), g(i + 2)]; for (let k = 0; k < 3; k++) { const t = k / 3, f = (n) => 0.5 * (2 * c[n] + (d[n] - a[n]) * t + (2 * a[n] - 5 * c[n] + 4 * d[n] - e[n]) * t * t + (3 * c[n] - a[n] - 3 * d[n] + e[n]) * t * t * t); Q.push([f(0), f(1)]); } }
  let R = null; Q.forEach((p, i) => { const a = Q[Math.max(0, i - 1)], c = Q[Math.min(Q.length - 1, i + 1)], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, nx = -(c[1] - a[1]) / l * w, nz = (c[0] - a[0]) / l * w, r = [-1, 0, 1].map((s) => [p[0] + nx * s, A.landY(p[0] + nx * s, p[1] + nz * s) + 0.06, p[1] + nz * s]); if (R) { const b = city.B(p[0], p[1]); for (let s = 0; s < 2; s++) b.quad(R[s + 1], R[s], r[s], r[s + 1], PT, F.WALK); } R = r; });
  // tees, flags, signs, benches
  for (const H of A.HOLES) {
    const [tx, tz] = H.tee, y = A.landY(tx, tz), c = Math.cos(H.yaw), s = Math.sin(H.yaw), W = (u, v) => [tx + u * c + v * s, tz - u * s + v * c], d = city.D(tx, tz);
    for (const u of [-2.6, 2.6]) { const [x, z] = W(u, 1.6); d.sphere(x, y + 0.09, z, 0.13, 0.13, 0.13, 10, 7, 0xb0202e); }
    { const [x, z] = W(6.4, -3.6), g = A.landY(x, z), B = city.B(x, z); B.push(mat(x, g, z, H.yaw + PI)); d.push(mat(x, g, z, H.yaw + PI)); B.boxMM(-0.8, 0.5, -0.05, 0.8, 1.55, 0.05, 0x1f4a34, WD, BT); for (const q of [-0.6, 0.6]) B.boxMM(q - 0.05, 0, -0.04, q + 0.05, 1.7, 0.04, 0xe9dfc8, WD);
      text(d, 'HOLE ' + H.n, 0, 1.24, 0.06, textPx('HOLE ' + H.n, 1.2, 0.2), 0xf6e6b8, 255); text(d, H.name.toUpperCase(), 0, 1.02, 0.06, textPx(H.name, 1.3, 0.11), 0xffffff, 255); const t = `PAR ${H.par} · ${Math.round(H.len)} M`; text(d, t, 0, 0.74, 0.06, textPx(t, 1.3, 0.13), 0xf6e6b8, 255); B.pop(); d.pop(); city.collider(x - 0.6, z - 0.6, x + 0.6, z + 0.6, g + 1.7, 'pole'); }
    { const [x, z] = W(-6.6, -2.4); d.push(mat(0, A.landY(x, z), 0)); woodSeat(d, x, z, H.yaw + PI / 2); d.pop(); }
    const [px, pz] = H.pin, gy = A.landY(px, pz), e = city.D(px, pz); e.cyl(px, gy + 0.004, pz, 0.11, 0.004, 16, 0x1a1c1a); e.cyl(px, gy, pz, 0.014, 2.3, 6, 0xf6f2e6); const fx = px + 0.62, fy = gy + 2.0; for (const o of [[[px, gy + 2.28, pz], [px, gy + 1.76, pz], [fx, fy, pz + 0.12]], [[px, gy + 2.28, pz], [fx, fy, pz + 0.12], [px, gy + 1.76, pz]]]) e.tri(...o, 0xd4232f, F.CLOTH);
  }
  // reeds and lilies along the lake
  for (const K of [A.LAKE, A.POND]) for (let k = 0; k < 60; k++) { const a = k / 60 * PI * 2, dx = Math.cos(a), dz = Math.sin(a); if (rn(k * 3 + K.x) < 0.45) continue; let r = 5; while (r < 130 && A.landY(K.x + dx * r, K.z + dz * r) < -0.95) r += 1; const x = K.x + dx * (r + rn(k) * 1.5), z = K.z + dz * (r + rn(k) * 1.5), y = A.landY(x, z), d = city.D(x, z); d.push(mat(0, y, 0)); N.agave(d, x, z, 0.9 + rn(k + 2) * 0.7, k, k % 3 ? 0x6a8f45 : 0x8a9a4c, NATURE.lod ? 9 : 5); d.pop(); if (k % 4 === 0) { const X = K.x + dx * (r - 6 - rn(k) * 5), Z = K.z + dz * (r - 6 - rn(k) * 5); for (let q = 0; q < 4; q++) d.cyl(X + rn(k + q) * 2.4, -1.06, Z + rn(k + q * 3) * 2.4, 0.34 + rn(q + k) * 0.2, 0.02, 9, 0x4f8a45, F.LEAF); } }
}
const woodSeat = (d, x, z, a) => at(d, x, 0, z, a, () => { for (const s of [-0.7, 0.7]) d.boxMM(s - 0.05, 0, -0.2, s + 0.05, 0.42, 0.22, WHITE); for (let k = 0; k < 3; k++) d.boxMM(-0.9, 0.42, -0.2 + k * 0.15, 0.9, 0.46, -0.08 + k * 0.15, 0xa8794c, WD, BT); d.boxMM(-0.9, 0.62, -0.28, 0.9, 0.9, -0.24, 0xa8794c, WD, BT); for (const s of [-0.7, 0.7]) d.boxMM(s - 0.03, 0.42, -0.28, s + 0.03, 0.92, -0.22, WHITE); });
// a tree or a palm on the hills
const grow = (city, kind, x, z, h, col) => { const y = A.landY(x, z), d = city.D(x, z); d.push(mat(0, y, 0)); if (kind === 'palm') palm(d, x, z, h, 0.05 + rn(x) * 0.14, rn(z) * 6.28); else tree(d, x, z, h, col); d.pop(); city.collider(x - 0.3, z - 0.3, x + 0.3, z + 0.3, h + y, 'pole'); };
function grove(city) {
  const dens = city.ultra ? 1 : city.low ? 0.4 : 0.7, G1 = [0x3f7f38, 0x4c8f3e, 0x356f33, 0x5a9440, 0x447a3a];
  for (let x = 372, i = 0; x < 1096; x += 10.5) for (let z = -1788; z < ZF - 6; z += 10.5, i++) {
    const q = rn(i * 1.7 + 3), X = x + (rn(i) - 0.5) * 8, Z = z + (rn(i + 9) - 0.5) * 8, clump = 0.5 + 0.5 * Math.sin(X * 0.041 + 2) * Math.cos(Z * 0.047 + 1); if (q > (0.16 + 0.62 * clump) * dens || !A.offCourse(X, Z, 4)) continue; if (A.PATH.some((p, k) => k && segD(X, Z, A.PATH[k - 1], p) < 3.4)) continue;
    const sea = AUR.sd(X, Z) < 40; if (q < 0.03) { const y = A.landY(X, Z), d = city.D(X, Z); d.push(mat(0, y - 0.1, 0)); N.bush(d, X, Z, 0.9 + q * 12, i, pickn([0, 0xff5fa2, 0xffffff, 0xf2a53a, 0], i)); d.pop(); } else grow(city, (sea ? 0.8 : 0.35) > rn(i + 4) ? 'palm' : 'tree', X, Z, (sea ? 8 : 6.5) + rn(i + 7) * 5, pickn(G1, i));
  }
}
const segD = (x, z, a, b) => { const vx = b[0] - a[0], vz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * vx + (z - a[1]) * vz) / (vx * vx + vz * vz || 1))); return Math.hypot(x - a[0] - vx * t, z - a[1] - vz * t); };

// ------------------------------------------------------------------ the shore and the lawn
const minus = (L, h) => L.flatMap((r) => { if (r.x0 >= h.x1 || r.x1 <= h.x0 || r.z0 >= h.z1 || r.z1 <= h.z0) return [r]; const o = [], a = Math.max(r.z0, h.z0), e = Math.min(r.z1, h.z1); if (h.z0 > r.z0) o.push({ ...r, z1: h.z0 }); if (h.z1 < r.z1) o.push({ ...r, z0: h.z1 }); if (h.x0 > r.x0) o.push({ x0: r.x0, x1: h.x0, z0: a, z1: e }); if (h.x1 < r.x1) o.push({ x0: h.x1, x1: r.x1, z0: a, z1: e }); return o; });
const roadRect = (r) => { const a = Math.min(r.from, r.to), b = Math.max(r.from, r.to), h = r.w / 2; return r.dir === 'NS' ? { x0: r.at - h, x1: r.at + h, z0: a - h, z1: b + (r.name === 'Harbour Way' ? 0 : h) } : { x0: a - h, x1: b + h, z0: r.at - h, z1: r.at + h }; };
function ground(city) {
  const n = AUR.pts.length, bw = AUR.pts.map((_, i) => 5.4 + 2.6 * (0.5 + 0.5 * Math.sin(i * 0.21)) * (0.7 + 0.3 * rn(i * 0.13))), holes = [...(city.holes || []), ...ROADS.map(roadRect)];
  const R = (m, i) => (typeof m === 'function' ? m(i % n) : m), g0 = (i) => BEACH + bw[i];
  for (let i = 0; i < n; i++) for (const [a, e, ya, ye, c, f] of [[-12, 0, -3.1, LOW, WET, F.SAND], [0, 2.6, LOW, LOW * 0.63, WET, F.SAND], [2.6, BEACH, LOW * 0.63, 0, SAND, F.SAND], [BEACH, g0, 0, -0.012, SAND, F.SAND], [g0, SHORE_IN + 3, -0.012, -0.05, 0x9fa35e, F.GRASS]]) {
    const q = [inset(AUR, i + 1, R(a, i + 1)), inset(AUR, i, R(a, i)), inset(AUR, i, R(e, i)), inset(AUR, i + 1, R(e, i + 1))]; city.B((q[0][0] + q[2][0]) / 2, (q[0][1] + q[2][1]) / 2).quad([q[0][0], ya, q[0][1]], [q[1][0], ya, q[1][1]], [q[2][0], ye, q[2][1]], [q[3][0], ye, q[3][1]], c, f);
  }
  // the flat part in big pieces, cut round streets and pools
  const P = AUR.pts.map((_, i) => inset(AUR, i, SHORE_IN - 0.4)), step = 50;
  for (let x = 350; x < 1110; x += step) for (let z = ZF; z < -1170; z += step) {
    const T = { x0: x, x1: x + step, z0: z, z1: z + step }; let L = [T]; for (const h of holes) L = minus(L, h);
    for (const r of L) { const Q = clip(P, r.x0, r.z0, r.x1, r.z1); if (Q.length < 3) continue; const b = city.B((r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2), whole = Q.length === 4 && Math.abs(Q.reduce((s, p, i) => { const q = Q[(i + 1) % 4]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2) > (r.x1 - r.x0) * (r.z1 - r.z0) * 0.999;
      if (whole) b.quad([r.x0, 0, r.z1], [r.x1, 0, r.z1], [r.x1, 0, r.z0], [r.x0, 0, r.z0], LAWN, F.GRASS); else { const V = Q.map((p) => new THREE.Vector2(p[0], p[1])); for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(V, [])) { const [a, c, d] = [Q[i], Q[j], Q[k]], s = (c[0] - a[0]) * (d[1] - a[1]) - (c[1] - a[1]) * (d[0] - a[0]); if (Math.abs(s) < 1e-3) continue; const u = (p) => [p[0], 0, p[1]]; b.tri(...(s > 0 ? [u(a), u(d), u(c)] : [u(a), u(c), u(d)]), LAWN, F.GRASS); } } }
  }
  // palms and flowers along the beach
  const dens = city.ultra ? 1 : city.low ? 0.4 : 0.7; for (let i = 0; i < n; i++) { const q = rn(i * 5.3 + 2), [x, z] = inset(AUR, i, BEACH + bw[i] + 1.5 + q * 2.5); if (z > ZF && A.onStreet(x, z, 4) || A.onDock(x, z) || (Math.abs(x - 800) < 14 && z > -1300) || A.HOLES.some((H) => A.greenSd(H, x, z) > -5 || A.teeSd(H, x, z) > -5 || A.fairSd(H, x, z) > -4)) continue; if (q < 0.4 * dens) city.palmAt(x, z, 7 + rn(i) * 5); else if (q > 0.72 && dens > 0.5) KT.grassClump(city.D(x, z), x, z, 1 + rn(i), i); if (q > 0.93) { const [a, c] = inset(AUR, i, 1 + rn(i + 1) * 4); N.rock(city.D(a, c), a, LOW * 0.7, c, 0.9 + q, 0.7, 0.9 + rn(i), i, 0xb9ac92, 7, 5); } }
}

// ------------------------------------------------------------------ streets: warm asphalt with a paved edge, pale pavements, lanterns, palms
function streets(city) {
  const all = ROADS.map(roadRect);
  ROADS.forEach((r, k) => {
    const R = all[k], ns = r.dir === 'NS', h = r.w / 2, own = all.filter((_, i) => i < k).reduce((L, q) => minus(L, q), [R]);
    for (const p of own) city.groundRect(p.x0, p.z0, p.x1, p.z1, 0.012, ASPH, F.ASPH);
    const t0 = ns ? R.z0 : R.x0, t1 = ns ? R.z1 : R.x1, strip = (o0, o1, y, c, f, box) => { let L = [ns ? { x0: r.at + Math.min(o0, o1), x1: r.at + Math.max(o0, o1), z0: t0, z1: t1 } : { x0: t0, x1: t1, z0: r.at + Math.min(o0, o1), z1: r.at + Math.max(o0, o1) }]; all.forEach((q, i) => { if (i !== k) L = minus(L, q); }); for (const p of L) for (let a = ns ? p.z0 : p.x0; a < (ns ? p.z1 : p.x1) - 0.05; a += 40) { const e = Math.min(ns ? p.z1 : p.x1, a + 40), B = ns ? [p.x0, a, p.x1, e] : [a, p.z0, e, p.z1]; if (box) city.B((B[0] + B[2]) / 2, (B[1] + B[3]) / 2).boxMM(B[0], 0, B[1], B[2], y, B[3], c, f); else city.groundRect(B[0], B[1], B[2], B[3], y, c, f); } };
    for (const s of [-1, 1]) { strip(s * (h - 0.75), s * h, 0.022, 0xa8795e, F.BRICK); strip(s * h, s * (h + 0.24), 0.1, KERB, ST, true); strip(s * (h + 0.24), s * (h + 2.5), 0.03, PAVE, F.WALK); }
    if (!city.plain) strip(-0.07, 0.07, 0.024, 0xe9dcc0, 255);
    // lanterns and palms take turns along both sides
    const len = t1 - t0; for (let t = 11, i = 0; t < len - 6; t += 13, i++) for (const s of [-1, 1]) { const o = r.at + s * (h + 3.1), x = ns ? o : t0 + t, z = ns ? t0 + t : o; if (all.some((q, j) => j !== k && x > q.x0 - 4 && x < q.x1 + 4 && z > q.z0 - 4 && z < q.z1 + 4) || AUR.sd(x, z) < 12 || GATES.some((g) => Math.abs(g[0] - x) < 4.4 && Math.abs(g[1] - z) < 9) || (z < -1376 && x > 780 && x < 820)) continue;
      if ((i + (s > 0 ? 1 : 0)) % 2) KT.lampKeys(city, x, z); else city.palmAt(x, z, 8.5 + rn(i + k) * 2.5); }
  });
  // name plates at the corners: a small stone with the street's name
  for (const [x, z, a, n] of [[808.6, -1278.6, 0, 'Aurelia Drive'], [791.4, -1293.6, PI, 'Harbour Way'], [808.6, -1364.4, 0, 'Club Drive'], [438.2, -1278.6, 0, 'Banyan Row'], [1041.8, -1278.6, 0, 'Jasmine Row']]) { const d = city.D(x, z); d.push(mat(x, 0, z, a)); rbox(d, -0.95, 0, -0.16, 0.95, 0.85, 0.16, 0.05, KERB, ST); for (const q of [0, PI]) { d.push(mat(0, 0, 0, q)); text(d, n.toUpperCase(), 0, 0.44, 0.17, textPx(n, 1.6, 0.2), BRONZE, 255); d.pop(); } d.pop(); city.collider(x - 0.95, z - 0.2, x + 0.95, z + 0.2, 0.9); }
}
export const GATES = []; // where driveways cross the pavement

// ------------------------------------------------------------------ a mansion on its plot: wall and gate, drive, forecourt, pool, garden
const fountain = (S, x, z, r) => { const { b, d } = S; b.cyl(x, 0, z, r, 0.5, 28, 0xe3d6bd, ST); b.cyl(x, 0.5, z, r + 0.12, 0.1, 28, 0xf0e6d2, ST); b.cyl(x, 0.61, z, r - 0.25, 0.01, 28, 0x4fb8c8, GL); b.cyl(x, 0.5, z, 0.22, 1.0, 12, 0xf0e6d2, ST, 'y', 0.16); b.cyl(x, 1.5, z, 0.35, 0.16, 20, 0xf0e6d2, ST, 'y', r * 0.42); b.cyl(x, 1.66, z, r * 0.38, 0.01, 20, 0x4fb8c8, GL); b.cyl(x, 1.66, z, 0.1, 0.6, 10, 0xf0e6d2, ST); for (let k = 0; k < 8; k++) { const a = k / 8 * PI * 2; rod(d, [x + Math.cos(a) * r * 0.36, 1.68, z + Math.sin(a) * r * 0.36], [x + Math.cos(a) * r * 0.62, 0.62, z + Math.sin(a) * r * 0.62], 0.025, 0xd8eef2, 255); } const [X, Z] = S.W(x, z); S.city.collider(X - r * 0.9, Z - r * 0.9, X + r * 0.9, Z + r * 0.9, 1.6); };
const clipped = (d, x, z, h = 1.6, k = 0) => { if (k) { d.sphere(x, h * 0.55, z, 0.55, h * 0.5, 0.55, 9, 7, 0x3a6b34, F.LEAF); return; } for (let i = 0; i < 3; i++) d.cyl(x, 0.12 + i * h * 0.3, z, 0.5 - i * 0.13, h * 0.34, 9, i % 2 ? 0x3f7434 : 0x356b30, F.LEAF, 'y', 0.34 - i * 0.13); };
// the wall along the street with its gate. o: { wall, cap, k: 0 smooth wall, 1 tiled cap, 2 railings and hedge, 3 rough stone, 4 low and rounded }
export function frontWall(S, w, z, gx, gw, o = {}) {
  const { b, d } = S, x0 = -w / 2 + 0.3, x1 = w / 2 - 0.3, k = o.k || 0, h = k === 4 ? 1.5 : k === 2 ? 0.7 : 2.0, c = o.wall || 0xf4f0e6, f = k === 3 ? ST : k === 2 ? F.BRICK : SC;
  for (const [a, e] of [[x0, gx - gw / 2 - 0.45], [gx + gw / 2 + 0.45, x1]]) { if (e - a < 0.5) continue; b.boxMM(a, 0, z - 0.18, e, h, z + 0.18, c, f); b.boxMM(a, h, z - 0.26, e, h + 0.12, z + 0.26, o.cap || shade(c, 0.94), k === 1 ? F.ROOF : ST, BT); S.col(a, z - 0.22, e, z + 0.22, k === 2 ? 2.1 : h + 0.1);
    if (k === 2) { N.hedge(d, a, z - 1.3, e, z - 0.4, 1.9); for (const y of [0.95, 2.0]) b.boxMM(a, y, z - 0.03, e, y + 0.05, z + 0.03, IRON, M); if (KT.lod()) for (let x = a + 0.1; x < e; x += KT.lod() > 1 ? 0.17 : 0.34) d.boxMM(x - 0.012, 0.8, z - 0.012, x + 0.012, 2.16, z + 0.012, IRON, M, NT); }
    else if (KT.lod()) { const n = Math.round((e - a) / 2.6); for (let i = 0; i < n; i++) { const x = a + (i + 0.5) * (e - a) / n, q = S.n + x; if (rn(q) < 0.7) N.bush(d, x, z - 0.95, 0.7 + rn(q + 2) * 0.35, q, pickn([0xff5fa2, 0xffffff, 0xf2a53a, 0xc45fd8, 0], q)); } } }
  for (const s of [-1, 1]) { const x = gx + s * (gw / 2 + 0.42); b.boxMM(x - 0.42, 0, z - 0.42, x + 0.42, 2.7, z + 0.42, k === 2 ? 0xa8543f : c, k === 2 ? F.BRICK : f); b.boxMM(x - 0.52, 2.7, z - 0.52, x + 0.52, 2.86, z + 0.52, shade(c, 0.96), ST, BT); rbox(d, x - 0.17, 2.86, z - 0.17, x + 0.17, 3.3, z + 0.17, 0.05, WARM, E); d.boxMM(x - 0.22, 3.3, z - 0.22, x + 0.22, 3.36, z + 0.22, IRON, M); S.col(x - 0.45, z - 0.45, x + 0.45, z + 0.45, 3); S.light(x, 3.2, z + 0.6); }
  if (o.name) { const x = gx - Math.sign(gx || 1) * (gw / 2 + 2.6), p = textPx(o.name, 2.6, 0.24); if (k === 2) { b.boxMM(x - 1.5, 1.0, z + 0.03, x + 1.5, 1.6, z + 0.1, 0x1f2a26); text(b, o.name.toUpperCase(), x, 1.18, z + 0.11, p, 0xf0dca8, 255); } else text(b, o.name.toUpperCase(), x, h * 0.55, z + 0.19, p, k === 3 ? 0xf6efe0 : BRONZE, 255); }
}
export const gateLeaf = (b, x0, x1, h = 2.2, c = IRON) => { b.boxMM(x0, 0.12, -0.035, x1, 0.22, 0.035, c, M); b.boxMM(x0, h - 0.4, -0.035, x1, h - 0.32, 0.035, c, M); b.boxMM(x0, h - 0.08, -0.035, x1, h, 0.035, c, M); for (let x = x0; x <= x1 + 0.01; x += 0.17) b.boxMM(x - 0.013, 0.12, -0.013, x + 0.013, h + 0.12, 0.013, c, M, NT); };
function estate(city, P) {
  const S = new Site(city, P.x, P.z, P.yaw), { b, d } = S, q = P.i * 7.3 + 2, g = rn(q) < 0.5 ? 1 : -1, sea = P.yaw !== 0, s = P.style, w = P.w, pv = [0xd9d0c0, 0xd6b98c, 0xb9604a, 0xbcae96, 0xe2d6c4][s], pf = s === 2 ? F.BRICK : ST, zc = 1;
  let R; const T = sub(S, 0, zc); R = STYLES[s](T, g, q); T.end();
  const gx = Math.max(-w / 2 + 5, Math.min(w / 2 - 5, R.drive * (w < 60 ? 0.86 : 0.9))), gz = 30.4, zf = zc + R.z1, open = rn(q + 5) < 0.62, side = Math.sign(gx) || 1, fz0 = zf + 1.2, fz1 = 25.6, X0 = Math.min(gx - 3.2, -side * 9), X1 = Math.max(gx + 3.2, -side * 9);
  // forecourt, the way to the garage, the path to the door
  b.boxMM(X0, 0, fz0 + 1.6, X1, 0.03, fz1, pv, pf); b.boxMM(R.drive - 3.4, 0, zc + 5, R.drive + 3.4, 0.031, fz0 + 1.7, pv, pf); b.boxMM(gx - 2.6, 0, fz1, gx + 2.6, 0.03, 35.7, pv, pf); b.boxMM(-1.8, 0, zf - 0.6, 1.8, 0.032, fz0 + 1.7, 0xe6dccb, ST); GATES.push([S.W(gx, 32)[0], S.W(gx, 34)[1]]);
  const fx = -side * 1.5, fr = Math.min(2.6, (fz1 - fz0 - 1.6) / 2 - 3.2); if (fr > 1.2) { fountain(S, fx, (fz0 + 1.6 + fz1) / 2, fr); for (let k = 0; k < 6; k++) { const a = k / 6 * PI * 2 + 0.5; N.bush(d, fx + Math.cos(a) * (fr + 0.7), (fz0 + 1.6 + fz1) / 2 + Math.sin(a) * (fr + 0.7), 0.42, q + k, pickn([0xffffff, 0xff5fa2, 0xf2a53a], q + k)); } }
  frontWall(S, w, gz, gx, 5.4, { k: s, wall: [0xf4f2ec, 0xf1dcb4, 0xa8543f, 0x9d9284, 0xf7ecdf][s], cap: s === 1 ? 0xb5573a : undefined, name: P.name });
  if (open) for (const k of [-1, 1]) { d.push(mat(gx + k * 2.7, 0, gz, k * PI * 0.44)); gateLeaf(d, k > 0 ? -2.6 : 0, k > 0 ? 0 : 2.6); d.pop(); S.col(gx + k * 2.5 - 0.1, gz - 2.6, gx + k * 2.5 + 0.1, gz - 0.2, 2.2); } else { d.push(mat(gx, 0, gz)); gateLeaf(d, -2.68, -0.02); gateLeaf(d, 0.02, 2.68); d.pop(); S.col(gx - 2.7, gz - 0.1, gx + 2.7, gz + 0.1, 2.2, 'gate'); }
  // hedges down the sides, a hedge or a low sea wall at the back
  const hh = 2.3, zb = -P.d / 2 + 0.6; for (const k of [-1, 1]) { N.hedge(d, k > 0 ? w / 2 - 1.1 : -w / 2 + 0.1, zb, k > 0 ? w / 2 - 0.1 : -w / 2 + 1.1, gz - 0.5, hh); S.col(k * (w / 2 - 0.6) - 0.5, zb, k * (w / 2 - 0.6) + 0.5, gz, hh); }
  if (sea) { balustrade(S, -w / 2 + 1, zb, -1.6, zb, 0.02, 0xf0e6d2); balustrade(S, 1.6, zb, w / 2 - 1, zb, 0.02, 0xf0e6d2); b.boxMM(-1.6, 0, zb - 1.2, 1.6, 0.03, zb + 2, 0xd9cdb6, ST); } else { N.hedge(d, -w / 2 + 0.1, zb - 0.5, w / 2 - 0.1, zb + 0.5, hh); S.col(-w / 2, zb - 0.5, w / 2, zb + 0.5, hh); }
  // terrace, pool, somewhere to lie down
  const tz = zc + R.z0, pw = [9, 6.5, 7, 6, 8][s], pz1 = tz - 5.4, pz0 = Math.max(zb + 5, pz1 - 8.5), px = g * (w * 0.02); b.boxMM(-R.w * 0.36, 0, tz - 4, R.w * 0.36, 0.04, tz + 0.3, pv, s === 2 ? ST : pf); MS.pool(S, px - pw, pz0, px + pw, pz1, { patio: 2.6 });
  FN.table(d, -g * R.w * 0.24, 0.04, tz - 2, 0, { w: 2.4, d: 1.1, col: 0x9c6b43 }); for (let k = 0; k < 6; k++) FN.chair(d, -g * R.w * 0.24 + (k % 3 - 1) * 0.75, 0.04, tz - 2 + (k < 3 ? 0.95 : -0.95), k < 3 ? PI : 0, 0xf2ead8, 0x9c6b43); KT.parasol(d, -g * R.w * 0.24, tz - 2, [0xffffff, 0xf0c27a, 0x2f4f6a, 0xe9dcc0, 0xe07a5a][s], 1.9, 2.7);
  at(d, g * R.w * 0.24, 0.04, tz - 2, 0, () => { FN.sofa(d, 0, 0, -0.9, 0, { w: 2.4, col: 0xefe7d8 }); FN.armchair(d, -1.7, 0, 0.4, PI / 2, { col: 0xefe7d8 }); FN.armchair(d, 1.7, 0, 0.4, -PI / 2, { col: 0xefe7d8 }); FN.table(d, 0, 0, 0.4, 0, { round: true, w: 0.9, d: 0.9, h: 0.4 }); });
  // trees: palms by the drive, big ones in the corners of the garden
  for (const [x, z, h] of [[gx - side * 4.6, 27.4, 9], [-side * (w / 2 - 4), 27, 9.6], [-side * (w / 2 - 9), 20, 8], [w / 2 - 4.2, zb + 6, 9], [-w / 2 + 4.2, zb + 7, 8.4], [px + pw + 4.4, pz0 + 1, 8]]) if (Math.abs(x) < w / 2 - 1.5 && !(z > fz0 && z < fz1 && x > X0 - 1 && x < X1 + 1)) S.palm(x, z, h + rn(q + x) * 2);
  S.tree(-g * (w / 2 - 5), tz + 2, 7.5, 0x4c8f3e); for (let k = 0; k < (KT.lod() ? 8 : 3); k++) { const x = -R.w / 2 * 0.8 + k * R.w * 0.8 / 7; if (Math.abs(x) < 3 || Math.abs(x - R.drive) < 4 || Math.abs(x) > w / 2 - 2) continue; if (s === 2 || s === 1) clipped(d, x, zf + 0.7, 1.5, k % 2); else N.bush(d, x, zf + 0.6, 0.6, q + k * 2, k % 2 ? 0xff5fa2 : 0); }
  for (let k = 0; k < 3; k++) N.gardenLight(d, gx + 3, 26.6 + k * 1.6 - 1); S.light(px, 1.2, (pz0 + pz1) / 2);
  // cars in front of the house
  const cz = (fz0 + 1.6 + fz1) / 2; car(S, gx, fz1 - 4, rn(q + 9) < 0.5 ? PI : 0); if (w > 53) car(S, -side * 6.4, cz - 0.4, side * PI / 2 * 0.86); if (rn(q + 3) < 0.55 && s !== 3) car(S, R.drive + (s === 0 ? g * 5.2 : 0), zc + 11.5, 0);
  if (rn(q + 21) < 0.6) life(S, px - pw + 2.5, pz0 - 1.6, 0, 'sit', {}); if (rn(q + 22) < 0.5) { life(S, -side * 4, cz + 3.4, PI * 0.5, 'talk'); life(S, -side * 4 + 1.2, cz + 3.4, -PI * 0.5, 'listen'); }
  S.end();
}

// ------------------------------------------------------------------ the country club
function clubhouse(city) {
  const H = A.HOUSE, S = new Site(city, H.x, H.z, 0), { b, d } = S, W = 0xfaf5e9, GR = 0x1f4a38, GD = 0xc9a75a, roof = 0x3f4a46, fl = 0.3, w = H.w / 2, zf = 8, L = KT.lod(), rf = { col: roof, flag: F.ROOF, tin: false, t: 0.22 };
  // two wings with the open hall between them: you walk straight through to the terrace
  b.boxMM(-w - 0.4, 0, -zf - 5.4, w + 0.4, fl, zf + 3.6, 0xe6dcc8, ST); S.plat(-w - 0.4, -zf - 5.4, w + 0.4, zf + 3.6, fl);
  for (const s of [-1, 1]) { const a = s * 6, e = s * w; b.boxMM(Math.min(a, e), fl, -zf, Math.max(a, e), 7.6, zf, W, WD, { top: true }); S.col(a, -zf, e, zf, 8, 'building'); b.boxMM(Math.min(a, e) - 0.08, 3.85, -zf - 0.1, Math.max(a, e) + 0.08, 4.05, zf + 0.1, 0xffffff, 255, BT); mv(S, (a + e) / 2, 0, () => hip(S, w - 6, zf * 2, 7.6, 3.0, { ...rf, eave: 0.9 })); }
  b.boxMM(-6, 7.2, -zf, 6, 7.7, zf, W, WD, BT); b.boxMM(-6, 5.2, -zf, 6, 7.2, -zf + 0.3, W, WD); b.boxMM(-6, 5.2, zf - 0.3, 6, 7.2, zf, W, WD); S.col(-6, -zf, 6, zf, 8, 'building', 5.2);
  // the middle: a tall gable over the door with the club's name, a clock tower on top
  mv(S, 0, 0, () => KT.gableZ(S, 13.4, zf * 2 + 6.4, 7.7, 3.4, { col: roof, wall: W, tin: false, flag: F.ROOF, over: 0.5, eave: 0.6 })); b.boxMM(-6.7, 7.0, zf, 6.7, 7.72, zf + 3.2, W, WD, BT); b.boxMM(-6.7, 7.0, -zf - 3.2, 6.7, 7.72, -zf, W, WD, BT);
  for (const z of [zf + 2.8, -zf - 2.8]) for (const x of [-6, -2.6, 2.6, 6]) { columnAt(b, x, z, fl, 6.7, 0.32, 0xffffff); S.col(x - 0.35, z - 0.35, x + 0.35, z + 0.35, 7, 'pole'); }
  { const Z = zf + 3.24; text(b, 'AURELIA', 0, 8.55, Z, textPx('AURELIA', 5, 0.9), GR, 255); text(b, 'COUNTRY CLUB', 0, 7.95, Z, textPx('COUNTRY CLUB', 4.4, 0.36), GD, 255); b.push(mat(0, 0, 0, PI)); text(b, 'AURELIA COUNTRY CLUB', 0, 8.2, Z, textPx('AURELIA COUNTRY CLUB', 6, 0.5), GR, 255); b.pop(); }
  b.boxMM(-1.7, 10.4, -1.7, 1.7, 13.4, 1.7, W, WD); b.boxMM(-1.9, 13.4, -1.9, 1.9, 13.6, 1.9, 0xffffff, 255, BT); walls(S, 3.4, 3.4, () => { b.cyl(0, 12.3, 0, 0.95, 0.05, 28, 0xffffff, 255, 'z'); b.cyl(0, 12.3, 0.05, 0.86, 0.02, 28, 0xfff2d8, E, 'z'); d.boxMM(-0.03, 12.3, 0.07, 0.03, 12.95, 0.09, IRON); d.boxMM(0, 12.27, 0.07, 0.45, 12.33, 0.09, IRON); }); for (const [x, z] of [[-1.3, -1.3], [1.3, -1.3], [-1.3, 1.3], [1.3, 1.3]]) b.boxMM(x - 0.12, 13.6, z - 0.12, x + 0.12, 15.4, z + 0.12, 0xffffff); mv(S, 0, 0, () => hip(S, 3, 3, 15.4, 2.2, { ...rf, col: 0x6f8f84, eave: 0.4 })); d.cyl(0, 14.3, 0, 0.34, 0.6, 14, GD, M, 'y', 0.16); d.cyl(0, 17.4, 0, 0.03, 1.2, 6, GD, M); d.boxMM(-0.5, 18.2, -0.02, 0.5, 18.3, 0.02, GD, M);
  // windows with awnings below, shutters above; verandas along both wings
  for (const s of [-1, 1]) for (const back of [0, 1]) mv(S, s * (6 + w) / 2, back ? -zf : zf, () => { const h = (w - 6) / 2; for (let i = 0; i < 5; i++) { const x = -h + (i + 0.5) * h * 2 / 5; win(S, x, 0.7, 1.7, 2.6, { trim: 0xffffff }); win(S, x, 4.75, 1.3, 1.9, { trim: 0xffffff, shut: GR }); const n = 6; for (let k = 0; k < n; k++) { const a = x - 1.1 + k * 2.2 / n, e = a + 2.2 / n, c = k % 2 ? 0xffffff : GR; b.quad([a, 3.0, 1.25], [e, 3.0, 1.25], [e, 3.62, 0.04], [a, 3.62, 0.04], c, F.CLOTH); b.quad([a, 2.78, 1.25], [e, 2.78, 1.25], [e, 3.0, 1.25], [a, 3.0, 1.25], c, F.CLOTH); } } }, back ? PI : 0);
  for (const s of [-1, 1]) { mv(S, s * w, 0, () => { for (const x of [-5, -1.7, 1.7, 5]) { win(S, x, 0.7, 1.5, 2.4, { trim: 0xffffff }); win(S, x, 4.75, 1.3, 1.9, { trim: 0xffffff, shut: GR }); } }, s * PI / 2); for (let k = 0; k < 4; k++) N.bush(d, s * (9 + k * 4), zf + 1.2, 0.62, k + s, k % 2 ? 0xffffff : 0xff8fb4); }
  // inside the hall: chequered floor, reception, the cup, the founder looking down at you, two sofas
  K2(b, -5.9, -zf, 5.9, zf, 1.0, 0xf2ead8, 0x2f4f42, fl + 0.012); for (const s of [-1, 1]) { b.boxMM(Math.min(s * 5.9, s * 6), fl, -zf, Math.max(s * 5.9, s * 6), 1.4, zf, GR, WD); mv(S, s * 5.98, 0, () => { FN.art(b, -4.5, 2.0, 0.02, 0, 1.5, 1.9, 3 + s); FN.art(b, 4.5, 2.0, 0.02, 0, 1.5, 1.9, 8 + s); }, -s * PI / 2); }
  b.boxMM(-5.9, 5.1, -zf + 0.3, 5.9, 5.2, zf - 0.3, W, 255, BT); if (L) for (const z of [-5, 0, 5]) d.boxMM(-5.9, 4.95, z - 0.15, 5.9, 5.1, z + 0.15, 0xffffff, 255, BT); d.cyl(0, 4.2, 0, 0.025, 0.9, 6, GD, M); for (let k = 0; k < 8; k++) { const a = k / 8 * PI * 2; rod(d, [0, 4.2, 0], [Math.cos(a) * 0.9, 4.3, Math.sin(a) * 0.9], 0.03, GD, M); d.cyl(Math.cos(a) * 0.9, 4.3, Math.sin(a) * 0.9, 0.06, 0.18, 8, WARM, E); }
  rbox(b, -5.2, fl, -2.4, -4.4, fl + 1.1, 2.4, 0.05, 0x5a3d28, WD); b.boxMM(-5.3, fl + 1.1, -2.5, -4.3, fl + 1.16, 2.5, 0xf2ead8, ST); S.col(-5.4, -2.5, -4.3, 2.5, 1.5); d.cyl(-4.8, fl + 1.16, 1.6, 0.08, 0.05, 12, GD, M); at(d, -4.8, fl + 1.16, -1.2, PI / 2, () => { d.boxMM(-0.28, 0.05, -0.03, 0.28, 0.42, 0, 0x1a1a20); d.boxMM(-0.26, 0.07, 0, 0.26, 0.4, 0.005, 0x8fd0ff, E); });
  FN.sofa(b, 4.7, fl, -3.2, -PI / 2, { w: 2.6, col: GR }); FN.sofa(b, 4.7, fl, 3.2, -PI / 2, { w: 2.6, col: GR }); S.col(4.2, -4.6, 5.3, -1.8, 1.1); S.col(4.2, 1.8, 5.3, 4.6, 1.1); b.boxMM(4.6, fl, -0.7, 5.8, fl + 1.0, 0.7, 0x5a3d28, WD); S.col(4.5, -0.8, 5.9, 0.8, 1.4); d.cyl(5.2, fl + 1.0, 0, 0.2, 0.1, 16, 0x2a2622); d.cyl(5.2, fl + 1.1, 0, 0.05, 0.3, 10, GD, M); d.cyl(5.2, fl + 1.4, 0, 0.1, 0.4, 16, GD, M, 'y', 0.24); for (const s of [-1, 1]) rod(d, [5.2, fl + 1.5, s * 0.14], [5.2, fl + 1.72, s * 0.34], 0.03, GD, M);
  FN.plant(d, -5.2, fl, 6.6, { kind: 2 }); FN.plant(d, 5.2, fl, 6.6, { kind: 2 }); FN.plant(d, -5.2, fl, -6.6, { kind: 2 }); FN.plant(d, 5.2, fl, -6.6, { kind: 2 }); S.light(0, 4, 0); S.light(0, 4.4, zf + 2); S.light(0, 4.4, -zf - 2); S.light(-14, 3, zf + 2); S.light(14, 3, zf + 2); S.light(-14, 3, -zf - 3); S.light(14, 3, -zf - 3);
  // steps down to the drive and down to the terrace
  for (let k = 0; k < 2; k++) { b.boxMM(-7.6 - k * 0.3, 0, zf + 3.6, 7.6 + k * 0.3, fl - 0.14 * (k + 1) + 0.0, zf + 3.95 + k * 0.35, 0xf0e6d2, ST); }
  // the terrace on the course side: tables, flower urns, the pool below it
  b.boxMM(-w, 0, -zf - 15, w, 0.04, -zf - 5.4, 0xd9cdb6, ST); for (let i = 0; i < 6; i++) { const x = -w + 4 + i * 7.4; if (Math.abs(x) < 5) continue; KT.cafe(S, x, -zf - 10, [0x1f4a38, 0xffffff][i % 2]); life(S, x + 0.72, -zf - 10, -PI / 2, i % 2 ? 'sit' : 'sittalk', { seat: 0.45 }); } MS.pool(S, -20, -zf - 25, -6, -zf - 17, { patio: 2.6 }); MS.pool(S, 9, -zf - 22, 13, -zf - 18, { patio: 2, beds: false });
  // the drive: a circle round a fountain, flags, clipped trees
  const cz = 21; for (const s of [-1, 1]) for (let k = 0; k < 4; k++) clipped(d, s * (10 + k * 4), zf + 5.4, 1.8, k % 2); for (const [x, c] of [[-15, 0xc83a3a], [15, GR]]) { d.cyl(x, 0, 15.6, 0.08, 9.5, 8, 0xe9e6dc, M, 'y', 0.05); d.sphere(x, 9.6, 15.6, 0.13, 0.13, 0.13, 8, 6, GD, M); for (const k of [0, 1]) d.quad(...(k ? [[x + 1.9, 8.1, 15.6], [x + 0.06, 8.1, 15.6], [x + 0.06, 9.3, 15.6], [x + 1.9, 9.3, 15.6]] : [[x + 0.06, 8.1, 15.6], [x + 1.9, 8.1, 15.6], [x + 1.9, 9.3, 15.6], [x + 0.06, 9.3, 15.6]]), c, F.CLOTH); S.col(x - 0.1, 15.5, x + 0.1, 15.7, 9, 'pole'); }
  void cz; life(S, -5.65, 0, PI / 2, 'idle', { look: 'staff' }); life(S, 2.4, zf + 2, 0.3, 'idle', { look: 'porter' }); life(S, 3, 2.6, 1.2, 'talk'); life(S, 3.9, 2.9, -1.9, 'listen'); S.end();
  SPOTS.desk = [H.x - 3.6, H.z];
  // the drive in front (world numbers): between Club Drive and the steps
  city.groundRect(782, -1400.2, 818, -1378, 0.02, 0xd6c6a8, ST); city.B(800, -1389).cyl(800, 0.02, -1389.4, 3.6, 0.02, 32, 0x7fae58, F.GRASS); const T = new Site(city, 800, -1389.4, 0); fountain(T, 0, 0, 2.2); T.end();
  for (const x of [785, 815]) for (let k = 0; k < 2; k++) CARS.push({ x, z: -1385 - k * 7, yaw: x < 800 ? 0 : PI });
}
const K2 = (b, x0, z0, x1, z1, s, c1, c2, y) => { const nx = Math.round((x1 - x0) / s), nz = Math.round((z1 - z0) / s), a = (x1 - x0) / nx, e = (z1 - z0) / nz; for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) b.quad([x0 + i * a, y, z0 + (j + 1) * e], [x0 + (i + 1) * a, y, z0 + (j + 1) * e], [x0 + (i + 1) * a, y, z0 + j * e], [x0 + i * a, y, z0 + j * e], (i + j) % 2 ? c1 : c2, ST); };

function courts(city) {
  const IN = 0x2f6f8f, OUT = 0x3f7f56, LN = 0xf8f6ee;
  for (const C of A.COURTS) {
    const { x, z } = C, w = C.w / 2, l = C.l / 2, b = city.B(x, z), d = city.D(x, z), R = (x0, z0, x1, z1, y, c, f = 255) => b.quad([x + x0, y, z + z1], [x + x1, y, z + z1], [x + x1, y, z + z0], [x + x0, y, z + z0], c, f);
    b.boxMM(x - w, 0, z - l, x + w, 0.03, z + l, OUT, F.WALK); R(-5.485, -11.885, 5.485, 11.885, 0.036, IN, F.WALK); const lw = 0.05; for (const X of [-5.485, -4.115, 4.115, 5.485]) R(X - lw, -11.885, X + lw, 11.885, 0.042, LN); for (const Z of [-11.885, 11.885]) R(-5.485, Z - lw, 5.485, Z + lw, 0.043, LN); for (const Z of [-6.4, 6.4]) R(-4.115, Z - lw, 4.115, Z + lw, 0.043, LN); R(-lw, -6.4, lw, 6.4, 0.043, LN); for (const Z of [-11.785, 11.785]) R(-lw, Z - 0.1, lw, Z + 0.1, 0.043, LN);
    // the net
    for (const s of [-1, 1]) { b.cyl(x + s * 6.4, 0.03, z, 0.05, 1.07, 10, GRN2, M); d.sphere(x + s * 6.4, 1.12, z, 0.07, 0.07, 0.07, 8, 6, 0xc9a75a, M); } const nn = NATURE.lod > 1 ? 46 : 22, sag = (t) => 1.07 - 0.156 * (1 - Math.abs(t)); for (let i = 0; i <= nn; i++) { const t = -1 + 2 * i / nn; d.boxMM(x + t * 6.35 - 0.006, 0.05, z - 0.006, x + t * 6.35 + 0.006, sag(t), z + 0.006, 0x2a2c30, 255, NT); } for (let k = 1; k < (NATURE.lod > 1 ? 9 : 5); k++) d.boxMM(x - 6.35, k * (NATURE.lod > 1 ? 0.105 : 0.18), z - 0.006, x + 6.35, k * (NATURE.lod > 1 ? 0.105 : 0.18) + 0.012, z + 0.006, 0x2a2c30, 255); for (let i = 0; i < 8; i++) { const a = -1 + i / 4, e = a + 0.25; for (const k of [0, 1]) { const p = [x + a * 6.35, sag(a), z + (k ? -0.02 : 0.02)], q = [x + e * 6.35, sag(e), z + (k ? -0.02 : 0.02)], lo = (v) => [v[0], v[1] - 0.09, v[2]]; b.quad(...(k ? [lo(q), lo(p), p, q] : [lo(p), lo(q), q, p]), LN); } } b.boxMM(x - 0.03, 0.03, z - 0.015, x + 0.03, 0.91, z + 0.015, LN);
    city.collider(x - 6.4, z - 0.08, x + 6.4, z + 0.08, 1.0, 'net');
    // the umpire's chair, benches, a fridge of water
    at(d, x + w - 1.1, 0.03, z, -PI / 2, () => { for (const sx of [-0.4, 0.4]) for (const sz of [-0.45, 0.45]) rod(d, [sx * 1.2, 0, sz * 1.2], [sx * 0.8, 1.9, sz * 0.8], 0.05, WHITE, WD); for (let k = 1; k < 5; k++) d.boxMM(-0.42, k * 0.38, 0.5 - k * 0.03, 0.42, k * 0.38 + 0.04, 0.58 - k * 0.03, WHITE, WD); d.boxMM(-0.38, 1.9, -0.4, 0.38, 1.96, 0.4, 0x1f4a38, WD, BT); d.boxMM(-0.38, 1.96, -0.42, 0.38, 2.7, -0.36, 0x1f4a38, WD); }); city.collider(x + w - 1.6, z - 0.5, x + w - 0.6, z + 0.5, 2, 'pole');
    for (const s of [-1, 1]) woodSeat(d, x + w - 1.0, z + s * 4.4, -PI / 2);
  }
  // one tall fence round all three, windscreens inside, gates by the path; four lights
  const x0 = A.COURTS[0].x - 8.8, x1 = A.COURTS[2].x + 8.8, z0 = -1423, z1 = -1387, f = (ax, az, bx, bz, gap) => { const ns = ax === bx, L = Math.hypot(bx - ax, bz - az), n = Math.round(L / 3); for (let i = 0; i <= n; i++) { const X = ax + (bx - ax) * i / n, Z = az + (bz - az) * i / n; if (gap && Math.abs((ns ? Z : X) - gap) < 1.3) continue; city.D(X, Z).cyl(X, 0, Z, 0.045, 3.1, 7, GRN2, M); }
    for (const [a, e] of gap ? [[ns ? az : ax, gap - 1.4], [gap + 1.4, ns ? bz : bx]] : [[ns ? az : ax, ns ? bz : bx]]) { if (e - a < 0.3) continue; const X = ns ? ax : (a + e) / 2, Z = ns ? (a + e) / 2 : az, b = city.B(X, Z), d = city.D(X, Z), B = (g, y0, y1, t, c, fl) => (ns ? g.boxMM(ax - t, y0, a, ax + t, y1, e, c, fl) : g.boxMM(a, y0, az - t, e, y1, az + t, c, fl)); B(b, 0.05, 1.9, 0.012, 0x2f6a4c, F.CLOTH); B(b, 3.04, 3.1, 0.03, GRN2, M); if (NATURE.lod) for (let y = 2.05; y < 3; y += 0.24) B(d, y, y + 0.018, 0.009, GRN2, M); city.collider(ns ? ax - 0.06 : a, ns ? a : az - 0.06, ns ? ax + 0.06 : e, ns ? e : az + 0.06, 3.1, 'fence'); } };
  f(x0, z0, x1, z0); f(x0, z0, x0, z1); f(x1, z0, x1, z1, -1405); f(x0, z1, x1, z1, 706); city.groundRect(x0, z0, x1, z1, 0.02, 0x3f7f56, F.WALK); for (const x of [694.5, 717.5]) for (const [a, e] of [[z0, z1]]) { const b = city.B(x, (a + e) / 2); for (let k = 0; k <= 12; k++) { const Z = a + (e - a) * k / 12; b.cyl(x, 0, Z, 0.035, 1.0, 6, GRN2, M); } b.boxMM(x - 0.012, 0.05, a, x + 0.012, 1.0, e, 0x2f6a4c, F.CLOTH); city.collider(x - 0.05, a, x + 0.05, e, 1.0, 'net'); }
  for (const x of [x0 + 0.4, 694.5, 717.5, x1 - 0.4]) for (const z of [-1413.5, -1396.5]) { const d = city.D(x, z); d.cyl(x, 0, z, 0.09, 8, 8, GRN2, M, 'y', 0.06); d.boxMM(x - 0.7, 7.9, z - 0.2, x + 0.7, 8.1, z + 0.2, 0x2a2c30, M); d.boxMM(x - 0.62, 7.87, z - 0.16, x + 0.62, 7.9, z + 0.16, 0xfff6e0, E, BT); city.lampPos.push(x, 7.6, z); city.collider(x - 0.1, z - 0.1, x + 0.1, z + 0.1, 8, 'pole'); }
  // the board by the gate
  { const S = new Site(city, 706, -1385.4, 0), { b, d } = S; b.boxMM(3, 0, -0.05, 3.1, 2.1, 0.05, WHITE, WD); b.boxMM(5.3, 0, -0.05, 5.4, 2.1, 0.05, WHITE, WD); b.boxMM(2.9, 0.9, -0.06, 5.5, 2.05, 0.06, 0x1f4a38, WD); text(d, 'TENNIS', 4.2, 1.55, 0.07, textPx('TENNIS', 2, 0.3), 0xf6e6b8, 255); text(d, 'THREE COURTS · COURT 1 IS YOURS', 4.2, 1.25, 0.07, textPx('THREE COURTS · COURT 1 IS YOURS', 2.3, 0.11), 0xffffff, 255); S.col(2.9, -0.1, 5.5, 0.1, 2.1); S.end(); }
  city.groundRect(700, -1387, 712, -1380.6, 0.021, PAVE, F.WALK); city.groundRect(x1, -1406.5, 776, -1403.5, 0.021, PAVE, F.WALK); SPOTS.tennis = [706, -1384];
}
const GRN2 = 0x1f4a38;

// the cart barn and golf shop, the putting green, the helicopter lawn
function golfHouse(city) {
  const B = A.BARN, S = new Site(city, B.x, B.z, 0), { b, d } = S, W = 0xfaf5e9, roof = 0x3f4a46, w = B.w / 2, zf = B.d / 2; b.boxMM(-w, 0, -zf, w, 0.12, zf + 3, 0xd9cdb6, ST); b.boxMM(-w, 0.12, -zf, 1, 3.6, zf, W, WD); S.col(-w, -zf, 1, zf, 5.4, 'building'); b.boxMM(1, 0.12, -zf, w, 3.6, -zf + 0.2, W, WD); S.col(1, -zf, w, -zf + 0.2, 4); b.boxMM(w - 0.2, 0.12, -zf, w, 3.6, zf, W, WD); S.col(w - 0.2, -zf, w, zf, 4); for (const x of [1.2, 6]) { b.boxMM(x - 0.12, 0.12, zf - 0.3, x + 0.12, 3.6, zf, 0xffffff); S.col(x - 0.15, zf - 0.3, x + 0.15, zf, 4, 'pole'); } S.col(-w, -zf, w, zf, 6, 'deck', 3.5);
  hip(S, B.w, B.d, 3.6, 2.8, { col: roof, flag: F.ROOF, tin: false, eave: 1, t: 0.2 }); b.boxMM(-1.2, 5.6, -1.2, 1.2, 7.2, 1.2, W, WD); mv(S, 0, 0, () => hip(S, 2.4, 2.4, 7.2, 1.2, { col: roof, flag: F.ROOF, tin: false, eave: 0.4 })); b.boxMM(1, 3.3, zf - 0.2, w, 3.6, zf + 0.05, 0xffffff, 255, BT);
  mv(S, 0, zf, () => { door(S, -5, 0.12, { w: 1.6, h: 2.4, col: 0x1f4a38, glass: true }); for (const x of [-8.6, -1.6]) win(S, x, 0.7, 2.2, 1.9, { trim: 0xffffff, lit: true }); text(b, 'PRO SHOP', -5, 2.95, 0.06, textPx('PRO SHOP', 4, 0.36), 0x1f4a38, 255); KT.awn(S, -w + 0.4, 0.6, 0, 3.5, 1.7, 0x1f4a38, false); }); for (const x of [2, 5, 8.4]) CARTS.push([B.x + x, B.z - 1.4, 0]);
  for (let k = 0; k < 4; k++) { d.push(mat(-w + 1.2 + k * 0.7, 0.12, zf + 0.7)); bag(d, k); d.pop(); } life(S, -2.6, zf + 1.6, 0.2, 'idle', { look: 'pro' }); S.light(-4, 3, zf + 1.4); S.light(6, 3, zf); S.end();
  SPOTS.golf = [B.x - 5, B.z + zf + 1.8]; city.groundRect(855, -1383.4, 880, -1378, 0.02, PAVE, F.WALK); city.groundRect(872, -1404, 882, -1383.4, 0.0205, 0xcfc4b0, F.WALK);
  // putting green (just to look at): a kidney of short grass with little flags
  { const b = city.B(838, -1424), d = city.D(838, -1424); for (const [r, y, c] of [[9.6, 0.012, FRINGE], [8.4, 0.02, GRN[0]]]) { const p = (k) => { const a = k / 26 * PI * 2, R = r * (1 + 0.16 * Math.sin(a * 2 + 1) + 0.07 * Math.sin(a * 3)); return [840 + Math.cos(a) * R * 1.25, y, -1425 + Math.sin(a) * R * 0.75]; }; for (let k = 0; k < 26; k++) b.tri([840, y, -1425], p(k + 1), p(k), c, F.GRASS); } for (const [x, z] of [[834, -1427], [842, -1421], [847, -1427]]) { d.cyl(x, 0.022, z, 0.07, 0.003, 12, 0x1a1c1a); d.cyl(x, 0.02, z, 0.01, 0.6, 5, WHITE); d.tri([x, 0.62, z], [x, 0.44, z], [x + 0.26, 0.53, z], 0xf2c230, F.CLOTH); d.tri([x, 0.62, z], [x + 0.26, 0.53, z], [x, 0.44, z], 0xf2c230, F.CLOTH); } LIFE.push({ x: 838, z: -1422, yaw: 2, act: 'think' }); }
  // the helicopter lawn
  { const P = A.HELIPAD, b = city.B(P.x, P.z), d = city.D(P.x, P.z); b.cyl(P.x, 0, P.z, P.r, 0.03, 40, 0x8d8f8e, F.WALK); for (let k = 0; k < 40; k++) { const a = k / 40 * PI * 2, e = (k + 1) / 40 * PI * 2, p = (r, q) => [P.x + Math.cos(q) * r, 0.036, P.z + Math.sin(q) * r]; b.quad(p(P.r - 0.5, a), p(P.r - 0.5, e), p(P.r - 0.9, e), p(P.r - 0.9, a), WHITE); } for (const [x0, x1, z0, z1] of [[-2.2, -1.5, -3, 3], [1.5, 2.2, -3, 3], [-1.5, 1.5, -0.35, 0.35]]) b.quad([P.x + x0, 0.037, P.z + z1], [P.x + x1, 0.037, P.z + z1], [P.x + x1, 0.037, P.z + z0], [P.x + x0, 0.037, P.z + z0], WHITE); for (let k = 0; k < 10; k++) { const a = k / 10 * PI * 2; d.cyl(P.x + Math.cos(a) * (P.r + 0.4), 0, P.z + Math.sin(a) * (P.r + 0.4), 0.1, 0.14, 8, 0xf2d24a, E); } }
}
export const CARTS = [];
const bag = (d, k) => { const c = [0x1f4a38, 0xb0202e, 0xf2ead8, 0x24405f][k % 4]; d.cyl(0, 0, 0, 0.14, 0.78, 12, c, F.CLOTH, 'y', 0.17); d.cyl(0, 0.78, 0, 0.175, 0.05, 12, 0x1a1a1e); d.boxMM(-0.1, 0.2, 0.13, 0.1, 0.55, 0.22, shade(c, 0.85), F.CLOTH); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28, x = Math.cos(a) * 0.09, z = Math.sin(a) * 0.09; d.cyl(x, 0.7, z, 0.012, 0.36 + (i % 3) * 0.06, 6, 0xc9ced2, M); d.boxMM(x - 0.05, 1.05 + (i % 3) * 0.06, z - 0.03, x + 0.05, 1.12 + (i % 3) * 0.06, z + 0.03, i < 2 ? 0x1a1a1e : 0xb9bec4, M); } };

// ------------------------------------------------------------------ the village green, the shops, the harbour
function village(city) {
  const R = A.GREEN, cx = (R.x0 + R.x1) / 2, cz = (R.z0 + R.z1) / 2, S = new Site(city, cx, cz, 0), { b, d } = S; for (const [x0, z0, x1, z1] of [[-1.4, -33, 1.4, 33], [-29, -1.4, 29, 1.4]]) b.boxMM(x0, 0, z0, x1, 0.025, z1, 0xe2d6bf, ST); b.cyl(0, 0, 0, 7.4, 0.028, 40, 0xe2d6bf, ST);
  b.cyl(0, 0, 0, 3.6, 0.5, 8, 0xf0e6d2, ST); for (let k = 0; k < 8; k++) { const a = (k + 0.5) / 8 * PI * 2; b.cyl(Math.cos(a) * 3.1, 0.5, Math.sin(a) * 3.1, 0.09, 2.7, 9, WHITE); if (k !== 1 && k !== 5) { const e = a + PI / 4; rod(d, [Math.cos(a) * 3.1, 1.35, Math.sin(a) * 3.1], [Math.cos(e) * 3.1, 1.35, Math.sin(e) * 3.1], 0.06, WHITE, 255); rod(d, [Math.cos(a) * 3.1, 0.75, Math.sin(a) * 3.1], [Math.cos(e) * 3.1, 0.75, Math.sin(e) * 3.1], 0.05, WHITE, 255); } } b.cyl(0, 3.2, 0, 3.9, 0.16, 8, WHITE); b.cyl(0, 3.36, 0, 3.9, 1.7, 8, 0x6f8f84, F.ROOF, 'y', 0.3); d.sphere(0, 5.2, 0, 0.22, 0.22, 0.22, 10, 7, 0xc9a75a, M); S.col(-2.6, -2.6, 2.6, 2.6, 0.5); S.plat(-2.9, -2.9, 2.9, 2.9, 0.5); S.light(0, 2.8, 0);
  for (let k = 0; k < 8; k++) { const a = k / 8 * PI * 2 + 0.2, x = Math.cos(a) * 9.6, z = Math.sin(a) * 9.6; if (k % 2) woodSeat(d, x, z, Math.atan2(-x, -z)); else for (let i = 0; i < 4; i++) N.bush(d, x + (rn(k + i) - 0.5) * 3, z + (rn(k + i * 3) - 0.5) * 3, 0.5 + rn(i) * 0.3, k + i, pickn([0xff5fa2, 0xffffff, 0xf2a53a, 0xc45fd8], k + i)); }
  for (const [x, z, h, c] of [[-20, -20, 9, 0x3f7f38], [18, -22, 8, 0x4c8f3e], [-19, 20, 8.4, 0x447a3a], [20, 19, 9.4, 0x3f7f38], [-10, -26, 7, 0xd8472e], [11, 26, 7, 0xd8472e]]) S.tree(x, z, h, c); life(S, 6, 5, 2.4, 'talk'); life(S, 7, 4, -0.7, 'listen'); life(S, -8, -8, 0.8, 'phone'); S.end();
  // the shops face Aurelia Drive... and each other's prices
  const K = A.MARKET, mx = (K.x0 + K.x1) / 2, Q = new Site(city, mx, (K.z0 + K.z1) / 2, 0); Q.b.boxMM(-26, 0, 6, 26, 0.03, 33, 0xe2d6bf, ST);
  [['AURELIA MARKET', 'sweets', 0xf6e7cb, 0x1f4a38], ['MAISON VERELLE', 'shirts', 0xf4efe6, 0x2a2622], ['CORAL & CO.', 'art', 0xf3d3c4, 0xc9a75a], ['GELATO BLU', 'bottles', 0xd6e6ee, 0x3f6fa0]].forEach(([n, k, c, a], i) => { const T = sub(Q, -18.6 + i * 12.4, -3); MS.shop(T, { w: 11.8, d: 13, name: n, kind: k, col: c, top: ['step', 'gable', 'flat', 'gable'][i], awn: a }); T.end(); }); for (const x of [-20, -9, 9, 20]) KT.cafe(Q, x, 15, [0xffffff, 0x1f4a38][x > 0 ? 1 : 0]); for (const [x, z] of [[-14, 24], [14, 24], [0, 27]]) Q.palm(x, z, 9); fountain(Q, 0, 18, 2); for (const [x, z] of [[-22.5, 29], [22.5, 29]]) { Q.b.boxMM(x - 2.4, 0.03, z - 3, x + 2.4, 0.036, z + 3, 0x5a5854, F.ASPH); car(Q, x, z, 0); } life(Q, -9.3, 15, PI / 2, 'sit', { seat: 0.45 }); life(Q, 8.2, 14.3, 0.6, 'sit', { seat: 0.45 }); life(Q, 3, 9, 2.8, 'talk'); life(Q, 3.8, 8, -0.4, 'listen'); Q.end();
  N.hedge(city.D(mx, K.z0 + 6), K.x0 + 1, K.z0 + 3, K.x1 - 1, K.z0 + 4, 1.6);
}
function pier(city, r, o = {}) { // a deck on piles, its top at 0
  const W = r.x1 - r.x0, L = r.z1 - r.z0; for (let z = r.z0; z < r.z1 - 0.05; z += 20) { const e = Math.min(r.z1, z + 20), b = city.B((r.x0 + r.x1) / 2, (z + e) / 2); b.boxMM(r.x0, o.wood ? -0.22 : -0.75, z, r.x1, 0.012, e, o.wood ? 0xb08d64 : 0xb9b4a8, o.wood ? WD : ST, BT); }
  for (let z = r.z0 + 1; z < r.z1; z += o.wood ? 5 : 8) for (let x = r.x0 + 0.5; x < r.x1; x += Math.max(2, (W - 1) / Math.max(1, Math.round(W / 6)))) city.D(x, z).cyl(x, -4, z, o.wood ? 0.15 : 0.32, 4 - (o.wood ? 0.1 : 0.6), 8, o.wood ? 0x7a6248 : 0x9a958a, o.wood ? WD : ST); void L;
}
function landing(city, north) {
  // north: the island's end (the boat comes from the south); otherwise the one in Miami Beach
  const P = A.FERRY.pier[north ? 1 : 0], z = north ? P.z1 : P.z0, s = north ? 1 : -1, X = 800, b = city.B(X, z - s * 6), d = city.D(X, z - s * 6); // s: towards the water
  pier(city, P); city.groundRect(794, P.z0, 806, P.z1, 0.02, 0x5a5751, F.ASPH); for (const x of [797, 803]) for (let k = 0; k < 6; k++) { const a = z - s * (4 + k * 4); city.groundRect(x - 0.08, Math.min(a, a - s * 2), x + 0.08, Math.max(a, a - s * 2), 0.03, WHITE); }
  b.boxMM(793.5, 0.012, Math.min(z, z - s * 1.4), 806.5, 0.03, Math.max(z, z - s * 1.4), 0xe9b23a, 255, BT); // the steel lip the boat lies against
  for (const q of [-1, 1]) { for (let k = 0; k < 4; k++) { const Z = z + s * (1 + k * 5), Xp = X + q * (7.6 + k * 0.5); d.cyl(Xp, -4, Z, 0.34, 6.2, 10, 0x5a4a3a, WD); d.cyl(Xp, 2.2, Z, 0.37, 0.14, 10, 0xe9e4d8); } b.boxMM(X + q * 9.4 - 0.12, 0, Math.min(z, z - s * 27), X + q * 9.4 + 0.12, 0.3, Math.max(z, z - s * 27), 0xd8d2c4, ST); city.collider(X + q * 9.4 - 0.15, Math.min(z, z - s * 27), X + q * 9.4 + 0.15, Math.max(z, z - s * 27), 0.9, 'rail'); for (let k = 0; k < 10; k++) d.cyl(X + q * 9.4, 0.3, z - s * (0.3 + k * 2.9), 0.03, 0.72, 6, IRON, M); rod(d, [X + q * 9.4, 1.0, z], [X + q * 9.4, 1.0, z - s * 26.6], 0.05, IRON, M); }
  // a portal over the road, a kiosk, a shelter with a bench
  const pz = z - s * 21; for (const q of [-1, 1]) { b.boxMM(X + q * 7.6 - 0.45, 0, pz - 0.45, X + q * 7.6 + 0.45, 5.6, pz + 0.45, 0xf4ecd8, SC); b.boxMM(X + q * 7.6 - 0.6, 5.6, pz - 0.6, X + q * 7.6 + 0.6, 5.8, pz + 0.6, 0xffffff, ST, BT); rbox(d, X + q * 7.6 - 0.2, 5.8, pz - 0.2, X + q * 7.6 + 0.2, 6.3, pz + 0.2, 0.06, WARM, E); city.collider(X + q * 7.6 - 0.45, pz - 0.45, X + q * 7.6 + 0.45, pz + 0.45, 6, 'wall'); city.lampPos.push(X + q * 7.6, 5.4, pz + 1); } b.boxMM(X - 7.6, 4.6, pz - 0.2, X + 7.6, 5.5, pz + 0.2, 0x1f3f4a, 255, BT); b.boxMM(X - 7.7, 5.5, pz - 0.28, X + 7.7, 5.62, pz + 0.28, 0xc9a75a, M, BT);
  const front = north ? 'ISLA AURELIA' : 'AURELIA FERRY', back = north ? 'FERRY TO MIAMI BEACH' : 'MIAMI BEACH'; for (const [t, a] of [[front, north ? 0 : 0], [back, PI]]) { b.push(mat(X, 0, pz, a)); text(b, t, 0, 4.82, 0.21, textPx(t, 11, 0.46), 0xf6e6b8, E); b.pop(); }
  const S = new Site(city, X + 7.4, z - s * 12, -PI / 2); S.b.boxMM(-2, 0, -1.1, 2, 2.7, 1.1, 0xf4ecd8, WD); S.b.boxMM(-2.3, 2.7, -1.5, 2.3, 2.88, 1.7, 0x1f3f4a, 255, BT); S.b.boxMM(-1.4, 1.0, 1.1, 1.4, 2.2, 1.14, 0x8f7044, E); S.b.boxMM(-1.6, 0.95, 1.1, 1.6, 1.02, 1.4, 0x9c6b43, WD, BT); text(S.b, 'TICKETS', 0, 2.38, 1.13, textPx('TICKETS', 1.8, 0.2), 0x1f3f4a, 255); S.col(-2, -1.1, 2, 1.1, 2.9); S.light(0, 2.5, 1.6); S.end();
  { const x = X - 7.8, Z = z - s * 10; d.push(mat(x, 0, Z, PI / 2)); d.boxMM(-3.4, 2.5, -0.9, 3.4, 2.62, 1.1, 0x1f3f4a, 255, BT); for (const q of [-3.2, 3.2]) d.boxMM(q - 0.05, 0, -0.75, q + 0.05, 2.5, -0.65, WHITE); d.boxMM(-3.2, 0.3, -0.74, 3.2, 2.3, -0.7, 0x9fc4cc, GL); d.pop(); woodSeat(d, x - 0.3, Z - 1.4, PI / 2); woodSeat(d, x - 0.3, Z + 1.4, PI / 2); }
  SPOTS[north ? 'ferryN' : 'ferryS'] = [X, z - s * 6];
}
// a big white boat for people who already have a house
function superyacht(b, d, q) {
  const W = 0xf8f7f3, H = pickn([0xf8f7f3, 0x1d2c44, 0x3a3f46], q); loft(b, [[-19, 3.6, -1.0, 1.9], [-10, 4.1, -1.3, 1.9], [4, 3.9, -1.2, 2.2], [12, 2.6, -0.8, 2.7], [17.5, 0.9, 0.2, 3.1], [20, 0.05, 1.8, 3.3]], H, 255, 0.55, 22); b.boxMM(-3.5, 1.9, -18.6, 3.5, 1.98, 5, 0xb98f62, WD);
  const deck = (y, z0, z1, w, h) => { rbox(b, -w, y, z0, w, y + h, z1, 0.5, W); b.boxMM(-w - 0.02, y + 0.8, z0 + 0.6, w + 0.02, y + 1.75, z1 - 0.7, 0x18242e, GL); b.boxMM(-w + 0.5, y + 0.9, z1 - 0.5, w - 0.5, y + 1.8, z1 + 0.03, 0x18242e, GL); b.boxMM(-w - 0.3, y + h, z0 - 2.6, w + 0.3, y + h + 0.16, z1 - 0.6, W, 255, BT); }; deck(1.95, -9, 9.5, 3.1, 2.4); deck(4.5, -7, 5.5, 2.7, 2.2); deck(6.85, -5, 1.5, 2.1, 1.9);
  for (const s of [-1, 1]) for (const y of [4.6, 7.0]) rod(d, [s * 2.9, y + 0.95, -9.4], [s * 2.9, y + 0.95, -5], 0.04, 0xd8dcde, M); b.cyl(0, 8.9, -2.4, 0.12, 3.4, 8, W, 255, 'y', 0.06); b.boxMM(-1.4, 10.4, -2.6, 1.4, 10.55, -2.2, W); d.sphere(0, 9.3, -4, 0.7, 0.7, 0.7, 12, 8, W); FN.sofa(d, 0, 1.98, -13.6, 0, { w: 3.4, col: 0xefe7d8 }); FN.table(d, 0, 1.98, -11.8, 0, { round: true, w: 1.1, d: 1.1 }); for (const s of [-1, 1]) KT.lounger(d, s * 1.4, -16.4, PI, 0xffffff);
}
function harbour(city) {
  for (const n of [false, true]) landing(city, n);
  pier(city, A.PIER, { wood: true }); pier(city, A.PIER.t, { wood: true }); const x = 871; for (let z = -1190; z < -1140; z += 11) { const d = city.D(x, z); for (const s of [-1, 1]) { d.cyl(x + s * 2.7, 0, z, 0.06, 0.9, 8, 0xe9e4d8); d.sphere(x + s * 2.7, 1.0, z, 0.12, 0.12, 0.12, 8, 6, WARM, E); } city.lampPos.push(x, 1.6, z); }
  for (const [X, Z, a, q] of [[856, -1161, 0, 1], [887, -1160, PI, 2], [871, -1128.6, PI / 2, 3]]) { const b = city.B(X, Z), d = city.D(X, Z), m = mat(X, -1.1, Z, a); b.push(m); d.push(m); superyacht(b, d, q); b.pop(); d.pop(); const ns = Math.abs(Math.cos(a)) > 0.7; city.collider(X - (ns ? 4 : 19), Z - (ns ? 19 : 4), X + (ns ? 4 : 19), Z + (ns ? 19 : 4), 3.4, 'boat', -3); }
  LIFE.push({ x: 862, z: -1139, yaw: 0, act: 'lean' }, { x: 880, z: -1139, yaw: PI, act: 'phone' });
}

// ------------------------------------------------------------------ all of it
export function buildAurelia(city) {
  city.holes = city.holes || []; const kept = city.holes; city.holes = []; CARS.length = LIFE.length = GATES.length = CARTS.length = 0;
  for (const P of PLOTS) if (P.style === 9) homeOutside(city, P); else estate(city, P);
  clubhouse(city); courts(city); golfHouse(city); village(city); harbour(city); streets(city); ground(city); course(city); grove(city); city.holes = kept;
}
