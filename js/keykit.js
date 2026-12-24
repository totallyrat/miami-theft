// The small-town kit: conch houses with porches and tin roofs, stilt houses, trailers, shop fronts under a balcony,
// open-air bars, motels with a pool, boats at their moorings, mangroves, picket fences, signs. Everything is drawn in a
// local frame (Site): the origin is the middle of the building, +z is the street side. Used by the Keys (keys.js), Fuera
// Streets (fuerahood.js) and South Dade (backcountry.js).
import * as THREE from './three.js';
import { G } from './game.js';
import { F, NATURE, tree } from './models.js';
import { shade, text, textPx } from './archi.js';
import * as FN from './furniture.js';
import * as N from './nature.js';
import { rod } from './bridges.js';
import { loft } from './craft.js';

const M = F.METAL, E = F.EMIT, WD = F.WOOD, GL = F.GLASS, PI = Math.PI, BT = { bottom: true }, NT = { top: false, bottom: false };
export const { at, rbox } = FN;
export { N, rod, shade, text, textPx, F };
export const rn = (n) => { const s = Math.sin(n * 63.31 + 17.93) * 43758.5453; return s - Math.floor(s); };
export const pickn = (a, n) => a[Math.floor(rn(n) * a.length) % a.length];
export const PASTEL = [0xf3b8a8, 0xa9d8cc, 0xf6dc96, 0xb4cbea, 0xe6bfe0, 0xc7dfa4, 0xf7f3e8, 0xf3cfa0, 0x9ad0df, 0xf0a7a0, 0xfaf0d2];
export const SHUT = [0x2f6f5e, 0x33567f, 0x7a3a34, 0x274c43, 0xd8693f, 0x3f8f9a, 0x4a4a55];
export const TIN = [0xd3d8d9, 0xc4cbcd, 0xb9a99a, 0x9fb3ad, 0xdcdcd6];
const WHITE = 0xfbf9f2, DK = 0x24262c, PLANK = 0xb08d64, WARM = 0xffe0a8;

export class Site {
  constructor(city, x, z, yaw = 0, y = 0) { // (y: how high the ground is here: city blocks stand 15 cm up)
    this.city = city; this.x = x; this.z = z; this.y = y; this.yaw = yaw; this.c = Math.round(Math.cos(yaw) * 1e6) / 1e6; this.s = Math.round(Math.sin(yaw) * 1e6) / 1e6;
    this.b = city.B(x, z); this.d = city.D(x, z); const m = new THREE.Matrix4().makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeRotationY(yaw)); this.b.push(m); this.d.push(m); this.m = m; this.n = x * 1.37 + z * 2.11;
  }
  W(lx, lz) { return [this.x + lx * this.c + lz * this.s, this.z - lx * this.s + lz * this.c]; }
  box(x0, z0, x1, z1) { const [a, b] = this.W(x0, z0), [c, d] = this.W(x1, z1); return { x0: Math.min(a, c), x1: Math.max(a, c), z0: Math.min(b, d), z1: Math.max(b, d) }; }
  col(x0, z0, x1, z1, h, kind = 'wall', y0 = -5) { const r = this.box(x0, z0, x1, z1); return this.city.collider(r.x0, r.z0, r.x1, r.z1, h, kind, y0); }
  plat(x0, z0, x1, z1, y) { this.city.map.plats.add(Object.assign(this.box(x0, z0, x1, z1), { y: y + this.y })); }
  ramp(x0, za, ya, x1, zb, yb) { // a slope along local z
    ya += this.y; yb += this.y; const r = this.box(x0, za, x1, zb), p = this.W(0, za), q = this.W(0, zb), ax = Math.abs(q[0] - p[0]) > Math.abs(q[1] - p[1]) ? 'x' : 'z', i = ax === 'x' ? 0 : 1; this.city.map.plats.add(Object.assign(r, { ax, y0: p[i] < q[i] ? ya : yb, y1: p[i] < q[i] ? yb : ya }));
  }
  rampX(xa, ya, z0, xb, yb, z1) { ya += this.y; yb += this.y; const r = this.box(xa, z0, xb, z1), p = this.W(xa, 0), q = this.W(xb, 0), ax = Math.abs(q[0] - p[0]) > Math.abs(q[1] - p[1]) ? 'x' : 'z', i = ax === 'x' ? 0 : 1; this.city.map.plats.add(Object.assign(r, { ax, y0: p[i] < q[i] ? ya : yb, y1: p[i] < q[i] ? yb : ya })); }
  out(fn) { this.b.pop(); this.d.pop(); fn(); this.b.push(this.m); this.d.push(this.m); } // draw something in world coordinates (the same chunk builders carry this plot's frame)
  palm(lx, lz, h) { const [x, z] = this.W(lx, lz); this.out(() => this.city.palmAt(x, z, h)); }
  tree(lx, lz, h, col = 0x4c8f3e) { const [x, z] = this.W(lx, lz); this.out(() => tree(this.city.D(x, z), x, z, h, col)); this.city.collider(x - 0.3, z - 0.3, x + 0.3, z + 0.3, h, 'pole'); }
  light(lx, y, lz) { const [x, z] = this.W(lx, lz); this.city.lampPos.push(x, y + this.y, z); }
  end() { this.b.pop(); this.d.pop(); }
}
export const lod = () => NATURE.lod;
// a second frame inside a Site (end() it before you go on with the first)
export function sub(S, lx, lz, a = 0) { const [x, z] = S.W(lx, lz); S.end(); const T = new Site(S.city, x, z, S.yaw + a, S.y), end = T.end.bind(T); T.end = () => { end(); S.b.push(S.m); S.d.push(S.m); }; return T; }

// ------------------------------------------------------------------ roofs
// a thick sheet through four points (seen from above, anticlockwise)
export function sheet(b, A, B, C, D, t, col, flag = 255) {
  const lo = (p) => [p[0], p[1] - t, p[2]], u = shade(col, 0.62), e = shade(col, 0.86);
  b.quad(A, B, C, D, col, flag); b.quad(lo(D), lo(C), lo(B), lo(A), u);
  for (const [p, q] of [[A, B], [B, C], [C, D], [D, A]]) if (Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]) > 0.02) b.quad(lo(p), lo(q), q, p, e);
}
const lerp3 = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
// standing seams from the eave (A-B) to the ridge (D-C)
function seams(d, A, B, C, D, col, step) { const L = Math.hypot(B[0] - A[0], B[2] - A[2]), n = Math.max(2, Math.round(L / step)); for (let i = 1; i < n; i++) { const p = lerp3(A, B, i / n), q = lerp3(D, C, i / n); rod(d, [p[0], p[1] + 0.02, p[2]], [q[0], q[1] + 0.02, q[2]], 0.022, col, 255); } }
// o: { over (past the gables), eave, col, wall (gable colour), wflag, tin, t }
export function gable(S, w, dp, y, rise, o = {}) {
  const { b, d } = S, ov = o.over === undefined ? 0.4 : o.over, ev = o.eave === undefined ? 0.6 : o.eave, X = w / 2 + ov, Z = dp / 2 + ev, yl = y - rise * ev / (dp / 2), col = o.col || TIN[0], t = o.t || 0.12, fl = o.flag || 255;
  for (const s of [1, -1]) { const A = [-X * s, yl, Z * s], B = [X * s, yl, Z * s], C = [X * s, y + rise, 0], D = [-X * s, y + rise, 0]; sheet(b, A, B, C, D, t, col, fl); if (o.tin !== false && lod()) seams(d, A, B, C, D, shade(col, 0.9), lod() > 1 ? 0.55 : 1.1); }
  if (o.wall !== null) { const c = o.wall || 0xffffff, f = o.wflag === undefined ? WD : o.wflag; b.tri([w / 2, y, dp / 2], [w / 2, y, -dp / 2], [w / 2, y + rise, 0], c, f); b.tri([-w / 2, y, -dp / 2], [-w / 2, y, dp / 2], [-w / 2, y + rise, 0], c, f); }
  b.boxMM(-X, y + rise - 0.03, -0.12, X, y + rise + 0.05, 0.12, shade(col, 0.88));
  return y + rise;
}
export function gableZ(S, w, dp, y, rise, o) { // the ridge runs front to back
  const T = { b: S.b, d: S.d }; at(S.b, 0, 0, 0, PI / 2, () => { S.d.push(new THREE.Matrix4().makeRotationY(PI / 2)); gable(T, dp, w, y, rise, o); S.d.pop(); });
}
export function hip(S, w, dp, y, rise, o = {}) {
  const { b, d } = S, ev = o.eave === undefined ? 0.6 : o.eave, X = w / 2 + ev, Z = dp / 2 + ev, r = Math.min(w, dp) / 2, rx = Math.max(0.01, w / 2 - r) + (o.ridge || 0), rz = Math.max(0.01, dp / 2 - r), k = rise * ev / r, yl = y - k, yh = y + rise, col = o.col || TIN[0], t = o.t || 0.12, fl = o.flag || 255;
  const P = [[-X, yl, Z], [X, yl, Z], [X, yl, -Z], [-X, yl, -Z]], R = [[-rx, yh, rz], [rx, yh, rz], [rx, yh, -rz], [-rx, yh, -rz]];
  for (const [a, e] of [[0, 1], [1, 2], [2, 3], [3, 0]]) { sheet(b, P[a], P[e], R[e], R[a], t, col, fl); if (o.tin !== false && lod()) seams(d, P[a], P[e], R[e], R[a], shade(col, 0.9), lod() > 1 ? 0.6 : 1.2); rod(d, [P[a][0], P[a][1] + 0.03, P[a][2]], [R[a][0], R[a][1] + 0.03, R[a][2]], 0.05, shade(col, 0.85), 255); }
  if (rz < 0.05) b.boxMM(-rx, yh - 0.03, -0.1, rx, yh + 0.05, 0.1, shade(col, 0.88)); else if (rx < 0.05) b.boxMM(-0.1, yh - 0.03, -rz, 0.1, yh + 0.05, rz, shade(col, 0.88));
  return yh;
}
// ------------------------------------------------------------------ walls: windows, doors, rails. Drawn on a wall frame (x along it, +z out)
// the four walls of a box: fn(half length, side) in the wall's own frame. side: 0 front, 1 +x, 2 back, 3 -x
export function walls(S, w, dp, fn, which = [0, 1, 2, 3]) {
  for (const k of which) { const m = k === 0 ? [0, dp / 2, 0, w] : k === 1 ? [w / 2, 0, PI / 2, dp] : k === 2 ? [0, -dp / 2, PI, w] : [-w / 2, 0, -PI / 2, dp], T = new THREE.Matrix4().makeTranslation(m[0], 0, m[1]).multiply(new THREE.Matrix4().makeRotationY(m[2])); S.b.push(T); S.d.push(T); fn(m[3] / 2, k); S.b.pop(); S.d.pop(); }
}
export function win(S, x, y, w, h, o = {}) { // o: { trim, shut, lit, z, bars }
  const { b, d } = S, z = o.z || 0, tr = o.trim === undefined ? WHITE : o.trim, L = lod(), lit = o.lit === undefined ? rn(S.n + x * 3.1 + y * 1.7) < 0.42 : o.lit;
  b.boxMM(x - w / 2 - 0.09, y - 0.09, z, x + w / 2 + 0.09, y + h + 0.1, z + 0.04, tr, 255); b.quad([x - w / 2, y, z + 0.046], [x + w / 2, y, z + 0.046], [x + w / 2, y + h, z + 0.046], [x - w / 2, y + h, z + 0.046], lit ? 0x8a6c3e : 0x22323e, lit ? E : GL);
  if (L) { d.boxMM(x - w / 2, y + h * 0.5 - 0.02, z + 0.046, x + w / 2, y + h * 0.5 + 0.02, z + 0.075, tr); d.boxMM(x - 0.018, y, z + 0.046, x + 0.018, y + h, z + 0.066, tr); d.boxMM(x - w / 2 - 0.14, y - 0.14, z, x + w / 2 + 0.14, y - 0.07, z + 0.11, tr); }
  if (o.shut) for (const s of [-1, 1]) { const sw = Math.min(0.5, w * 0.46), cx = x + s * (w / 2 + 0.1 + sw / 2); b.boxMM(cx - sw / 2, y - 0.05, z, cx + sw / 2, y + h + 0.05, z + 0.05, o.shut); if (L > 1) for (let k = 0; k < 7; k++) d.boxMM(cx - sw / 2 + 0.05, y + 0.05 + k * h / 7, z + 0.05, cx + sw / 2 - 0.05, y + 0.05 + (k + 0.55) * h / 7, z + 0.064, shade(o.shut, 0.8)); }
  if (o.bars) for (let k = -2; k <= 2; k++) d.boxMM(x + k * w / 5 - 0.012, y - 0.04, z + 0.09, x + k * w / 5 + 0.012, y + h + 0.04, z + 0.115, o.bars, M);
}
export function door(S, x, y, o = {}) { // o: { col, w, h, trim, glass }
  const { b, d } = S, w = o.w || 0.95, h = o.h || 2.15, z = o.z || 0, tr = o.trim === undefined ? WHITE : o.trim, c = o.col || 0x7a3a34;
  b.boxMM(x - w / 2 - 0.11, y, z, x + w / 2 + 0.11, y + h + 0.13, z + 0.045, tr); b.boxMM(x - w / 2, y, z + 0.02, x + w / 2, y + h, z + 0.06, c, WD);
  if (o.glass) b.quad([x - w / 2 + 0.12, y + 0.9, z + 0.064], [x + w / 2 - 0.12, y + 0.9, z + 0.064], [x + w / 2 - 0.12, y + h - 0.14, z + 0.064], [x - w / 2 + 0.12, y + h - 0.14, z + 0.064], 0x8a6c3e, E);
  if (lod()) { for (const [q0, q1] of o.glass ? [[0.14, 0.76]] : [[0.14, 0.9], [1.05, h - 0.15]]) for (const s of [-1, 1]) d.boxMM(x + s * w * 0.23 - w * 0.17, y + q0, z + 0.06, x + s * w * 0.23 + w * 0.17, y + q1, z + 0.074, shade(c, 0.85), WD); d.sphere(x + w / 2 - 0.09, y + 1.02, z + 0.1, 0.03, 0.03, 0.03, 7, 5, 0xd8b35a, M); }
}
// a white rail with balusters between two points (y = the floor it stands on)
export function railing(S, x0, z0, x1, z1, y, o = {}) {
  const { b, d } = S, h = o.h || 0.92, c = o.col || WHITE, L = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / L, uz = (z1 - z0) / L, t = 0.035, bx = (g, a, e, y0, y1, w) => g.boxMM(Math.min(x0 + ux * a, x0 + ux * e) - (uz ? w : 0), y0, Math.min(z0 + uz * a, z0 + uz * e) - (ux ? w : 0), Math.max(x0 + ux * a, x0 + ux * e) + (uz ? w : 0), y1, Math.max(z0 + uz * a, z0 + uz * e) + (ux ? w : 0), c, 255, BT);
  bx(b, 0, L, y + h - 0.06, y + h, 0.05); bx(d, 0, L, y + 0.1, y + 0.15, t); const st = lod() > 1 ? 0.15 : lod() ? 0.3 : 0.9; for (let a = st / 2; a < L; a += st) { const px = x0 + ux * a, pz = z0 + uz * a; d.boxMM(px - 0.016, y + 0.15, pz - 0.016, px + 0.016, y + h - 0.06, pz + 0.016, c, 255, NT); }
  S.col(x0 - (uz ? 0.06 : 0), z0 - (ux ? 0.06 : 0), x1 + (uz ? 0.06 : 0), z1 + (ux ? 0.06 : 0), y + h, 'wall', o.y0 === undefined ? -5 : o.y0);
}
const post = (S, x, z, y0, y1, c = WHITE, t = 0.08) => { S.b.boxMM(x - t, y0, z - t, x + t, y1, z + t, c); if (lod()) { S.d.boxMM(x - t * 1.5, y0, z - t * 1.5, x + t * 1.5, y0 + 0.14, z + t * 1.5, c); S.d.boxMM(x - t * 1.4, y1 - 0.12, z - t * 1.4, x + t * 1.4, y1, z + t * 1.4, c); } };
// gingerbread: brackets at the posts and a lace of little diamonds under the beam
function lace(S, x0, x1, z, y, c = WHITE) { if (!lod()) return; const { d } = S, L = x1 - x0; for (const [p, s] of [[x0, 1], [x1, -1]]) { const A = [p, y, z], B = [p + s * 0.55, y, z], C = [p, y - 0.55, z]; if (s > 0) { d.tri(A, C, B, c); d.tri(A, B, C, c); } else { d.tri(A, B, C, c); d.tri(A, C, B, c); } } if (lod() > 1) for (let x = 0.68; x < L - 0.6; x += 0.19) { const u = x0 + x; d.quad([u - 0.07, y - 0.09, z], [u, y - 0.2, z], [u + 0.07, y - 0.09, z], [u, y, z], c); d.quad([u, y, z], [u + 0.07, y - 0.09, z], [u, y - 0.2, z], [u - 0.07, y - 0.09, z], c); } }
export function steps(S, x, z, y, w, n = 4, c = 0xd8d0be) { const run = n * 0.3; for (let i = 0; i < n; i++) S.b.boxMM(x - w / 2, 0, z + i * 0.3, x + w / 2, y * (n - i) / n, z + (i + 1) * 0.3, c); S.ramp(x - w / 2, z, y, x + w / 2, z + run, 0); }

// ------------------------------------------------------------------ houses
// The conch house: up on piers, clapboard, a porch (or two), a tin roof. o: { w, d, fl, col, shut, roof, style, seed }
export function conch(S, o = {}) {
  const { b, d } = S, q = o.seed || S.n, w = o.w || 9, dp = o.d || 9, fl = o.fl || 1, H = 0.75, fh = 3.05, top = H + fh * fl, col = o.col || pickn(PASTEL, q), sh = o.shut || pickn(SHUT, q + 4), roof = o.roof || pickn(TIN, q + 9), pd = 2.3, L = lod();
  const zf = dp / 2, x = w / 2, style = o.style === undefined ? Math.floor(rn(q + 2) * 3) : o.style, dx = fl > 1 || style === 1 ? -w * 0.28 : 0;
  // piers, the dark underneath, a skirt of lattice
  b.boxMM(-x + 0.25, 0, -zf + 0.25, x - 0.25, H, zf - 0.1, 0x3c3a35, 255, NT); for (const px of [-x + 0.3, 0, x - 0.3]) for (const pz of [-zf + 0.3, zf - 0.3, zf + pd - 0.25]) b.boxMM(px - 0.26, 0, pz - 0.26, px + 0.26, H - 0.1, pz + 0.26, 0xb7a994, F.STONE);
  if (L) for (let k = 0; k < 3; k++) for (const s of [-1, 1]) d.boxMM(s * x - 0.03, 0.12 + k * 0.2, -zf, s * x + 0.03, 0.2 + k * 0.2, zf + pd - 0.3, WHITE);
  b.boxMM(-x, H, -zf, x, top, zf, col, WD, { top: false, bottom: true }); for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.boxMM(sx * x - 0.1, H, sz * zf - 0.1, sx * x + 0.1, top, sz * zf + 0.1, WHITE, 255, NT); b.boxMM(-x - 0.05, top - 0.26, -zf - 0.05, x + 0.05, top, zf + 0.05, WHITE, 255, NT); b.boxMM(-x - 0.04, H - 0.02, -zf - 0.04, x + 0.04, H + 0.16, zf + 0.04, WHITE, 255, NT);
  // the roof
  const rise = Math.min(w, dp) * (style === 2 ? 0.3 : 0.36), rt = style === 0 ? (gable(S, w, dp, top, rise, { col: roof, wall: col }), top + rise) : style === 1 ? (gableZ(S, w, dp, top, rise, { col: roof, wall: col, over: 0.5 }), top + rise) : hip(S, w, dp, top, rise, { col: roof });
  if (style === 1) { b.push(new THREE.Matrix4().makeTranslation(0, 0, zf)); d.push(new THREE.Matrix4().makeTranslation(0, 0, zf)); win(S, 0, top + 0.35, 0.8, 1.0, { shut: L ? sh : 0 }); b.pop(); d.pop(); }
  if (rn(q + 5) < 0.3) { b.boxMM(x * 0.35, top + rise * 0.3, -0.5, x * 0.35 + 0.8, rt + 0.7, 0.3, 0x9c4f3c, F.BRICK); b.boxMM(x * 0.35 - 0.08, rt + 0.7, -0.58, x * 0.35 + 0.88, rt + 0.82, 0.38, 0xb8b0a0); }
  if (style === 2) { b.boxMM(-0.7, rt - 0.35, -0.7, 0.7, rt + 0.7, 0.7, WHITE, WD); b.quad([-0.5, rt, 0.71], [0.5, rt, 0.71], [0.5, rt + 0.5, 0.71], [-0.5, rt + 0.5, 0.71], 0x8a6c3e, E); b.taper(0, rt + 0.7, 0, 1.9, 1.9, 0.7, 0.1, 0.1, roof); b.cyl(0, rt + 1.4, 0, 0.03, 0.6, 6, DK, M); }
  // the porches
  for (let f = 0; f < fl; f++) {
    const y = H + f * fh, yt = y + fh - 0.35, last = f === fl - 1, zo = zf + pd;
    b.boxMM(-x, y - 0.16, zf, x, y, zo, f ? WHITE : 0xa9977c, f ? 255 : WD, BT); if (!f) S.plat(-x, zf - 0.05, x, zo, y);
    const n = Math.max(3, Math.round(w / 2.6)); for (let i = 0; i < n; i++) { const px = -x + 0.12 + i * (w - 0.24) / (n - 1); post(S, px, zo - 0.12, y, yt); if (i) lace(S, -x + 0.2 + (i - 1) * (w - 0.24) / (n - 1), px - 0.08, zo - 0.12, yt); }
    b.boxMM(-x, yt, zo - 0.2, x, yt + 0.2, zo - 0.04, WHITE, 255, BT);
    if (last) { const A = [-x - 0.35, yt + 0.12, zo + 0.35], B = [x + 0.35, yt + 0.12, zo + 0.35], C = [x + 0.35, top - 0.02, zf - 0.05], D = [-x - 0.35, top - 0.02, zf - 0.05]; sheet(b, A, B, C, D, 0.09, roof); if (L) seams(d, A, B, C, D, shade(roof, 0.9), L > 1 ? 0.55 : 1.1); }
    const gap = f ? null : [dx - 0.75, dx + 0.75], z = zo - 0.12, y0 = f ? y - 0.2 : -5; if (gap) { if (gap[0] > -x + 0.3) railing(S, -x + 0.1, z, gap[0], z, y); if (gap[1] < x - 0.3) railing(S, gap[1], z, x - 0.1, z, y); } else railing(S, -x + 0.1, z, x - 0.1, z, y, { y0 });
    for (const s of [-1, 1]) railing(S, s * (x - 0.1), zf + 0.05, s * (x - 0.1), z, y, { y0 });
    d.sphere(dx + 0.9, yt - 0.25, zf + 0.25, 0.1, 0.13, 0.1, 8, 6, WARM, E);
  }
  steps(S, dx, zf + pd, H, 1.5, 3); S.light(dx, H + 2.4, zf + 0.6);
  walls(S, w, dp, (h, k) => { for (let f = 0; f < fl; f++) { const y = H + f * fh, n = Math.max(1, Math.round(h * 2 / 3)); if (k === 0) { door(S, dx, y, { col: sh, glass: rn(q + f) < 0.5 }); for (let i = 0; i < n; i++) { const px = -h + (i + 0.5) * h * 2 / n; if (Math.abs(px - dx) > 1.5) win(S, px, y + 0.7, 0.95, 1.6, { shut: sh }); } } else for (let i = 0; i < n; i++) win(S, -h + (i + 0.5) * h * 2 / n, y + 0.75, 0.9, 1.45, { shut: k !== 2 && L ? sh : 0 }); } });
  if (L) { const p = -x + 1.4 + (dx < -1 ? w * 0.55 : 0); at(d, p, H, zf + 1.0, 0, () => rocker(d, pickn([0xffffff, 0x2f6f5e, 0xd8693f], q))); if (L > 1) at(d, p + 1.2, H, zf + 1.0, -0.2, () => rocker(d, 0xffffff)); d.boxMM(-x - 0.7, 0, -1.2, -x - 0.05, 0.7, -0.3, 0xc9cdd0); }
  S.col(-x, -zf, x, zf, rt, 'building'); return { w, d: dp, pd, dx, top };
}
function rocker(d, c) { d.boxMM(-0.27, 0.4, -0.24, 0.27, 0.45, 0.26, c, WD, BT); for (let k = -2; k <= 2; k++) d.boxMM(k * 0.11 - 0.04, 0.45, -0.28, k * 0.11 + 0.04, 1.12, -0.24, c, WD); for (const s of [-1, 1]) { d.boxMM(s * 0.3 - 0.03, 0.64, -0.26, s * 0.3 + 0.03, 0.68, 0.3, c); d.boxMM(s * 0.27 - 0.025, 0.05, 0.2, s * 0.27 + 0.025, 0.66, 0.25, c); d.boxMM(s * 0.27 - 0.02, 0.02, -0.4, s * 0.27 + 0.02, 0.06, 0.42, c); } }

// A stilt house: the living floor 3 m up on concrete columns, a deck all round the front, stairs up the side, a carport
// and a boat trailer underneath. o: { w, d, col, roof, seed }
export function stilt(S, o = {}) {
  const { b, d } = S, q = o.seed || S.n, w = o.w || 11, dp = o.d || 9, H = 3.0, fh = 3.1, top = H + fh, col = o.col || pickn(PASTEL, q), roof = o.roof || pickn(TIN, q + 9), sh = pickn(SHUT, q + 3), pd = 2.6, x = w / 2, zf = dp / 2, L = lod();
  b.boxMM(-x - 0.2, 0, -zf - 0.2, x + 0.2, 0.05, zf + pd, 0xc3bcae, F.STONE); for (const px of [-x + 0.3, -x / 3, x / 3, x - 0.3]) for (const pz of [-zf + 0.3, 0.2, zf - 0.3, zf + pd - 0.25]) { b.boxMM(px - 0.2, 0, pz - 0.2, px + 0.2, H, pz + 0.2, 0xe6dfd0, F.STUCCO, NT); S.col(px - 0.2, pz - 0.2, px + 0.2, pz + 0.2, H, 'pole'); }
  b.boxMM(-x, H - 0.25, -zf, x, top, zf, col, WD, { top: false, bottom: true }); b.boxMM(-x - 0.05, H - 0.3, -zf - 0.05, x + 0.05, H + 0.02, zf + 0.05, WHITE, 255, BT); b.boxMM(-x - 0.05, top - 0.24, -zf - 0.05, x + 0.05, top, zf + 0.05, WHITE, 255, NT);
  const rise = 1.9; if (rn(q + 1) < 0.5) hip(S, w, dp, top, rise, { col: roof, eave: 0.8 }); else gable(S, w, dp, top, rise, { col: roof, wall: col, eave: 0.8 });
  b.boxMM(-x, H - 0.2, zf, x, H, zf + pd, 0xb59d7c, WD, BT); S.plat(-x, zf - 0.05, x, zf + pd, H); railing(S, -x + 0.08, zf + pd - 0.1, x - 0.08, zf + pd - 0.1, H, { y0: H - 0.3 }); railing(S, x - 0.08, zf + 0.05, x - 0.08, zf + pd - 0.1, H, { y0: H - 0.3 });
  // the stairs climb along the -x side of the house, up to the end of the deck
  { const x1 = -x - 0.15, x0 = x1 - 1.2, zt = zf + pd - 1.3, zb = zt - 5.4, n = 12; for (let i = 0; i < n; i++) { const y = H * (i + 1) / n, z = zb + (zt - zb) * i / n; b.boxMM(x0, y - 0.07, z, x1, y, z + 0.47, 0xb59d7c, WD, BT); } for (const sx of [x0, x1]) { rod(b, [sx, 0.02, zb], [sx, H - 0.05, zt], 0.07, WHITE, 255); rod(b, [sx, 0.95, zb], [sx, H + 0.9, zt], 0.035, WHITE, 255); if (L) for (let i = 0; i <= 8; i++) { const t = i / 8, z = zb + (zt - zb) * t; d.boxMM(sx - 0.02, H * t, z - 0.02, sx + 0.02, H * t + 0.92, z + 0.02, WHITE, 255, NT); } } b.boxMM(x0, H - 0.12, zt, x1 + 0.15, H, zf + pd, 0xb59d7c, WD, BT); S.ramp(x0, zb, 0, x1, zt, H); S.plat(x0, zt - 0.02, x1 + 0.2, zf + pd, H); railing(S, x0, zf + pd - 0.1, x1 + 0.2, zf + pd - 0.1, H, { y0: H - 0.3 }); railing(S, x0, zt, x0, zf + pd - 0.1, H, { y0: H - 0.3 }); }
  walls(S, w, dp, (h, k) => { if (k === 0) { door(S, -h + 1.6, H, { col: sh, glass: true }); for (let i = 0; i < 2; i++) { const px = -h + 4.4 + i * 3.6; if (px < h - 1.2) win(S, px, H + 0.12, 2.2, 2.05, { lit: rn(q + i) < 0.5 }); } } else for (let i = 0; i < Math.max(1, Math.round(h * 2 / 3.2)); i++) win(S, -h + (i + 0.5) * h * 2 / Math.max(1, Math.round(h * 2 / 3.2)), H + 0.85, 1.1, 1.3, { shut: L ? sh : 0 }); });
  // underneath: a storeroom, a surfboard or a kayak, crab traps
  b.boxMM(x - 3.4, 0.05, -zf + 0.6, x - 0.5, H - 0.25, -zf + 3.4, shade(col, 0.86), WD); S.col(x - 3.4, -zf + 0.6, x - 0.5, -zf + 3.4, H); if (L) { kayak(d, x - 4.1, 0.35, -zf + 2.2, PI / 2 * 0.98, pickn([0xe8662a, 0xf2c230, 0x2f8fc0], q)); traps(d, x - 1.2, -zf + 4.0, 5, q); }
  S.col(-x, -zf, x, zf, top + rise, 'building', H - 0.3); S.light(0, H - 0.4, 0); d.boxMM(-0.5, H - 0.36, -0.1, 0.5, H - 0.3, 0.1, WARM, E, BT); return { w, d: dp, pd, top };
}

// A concrete-block bungalow of the fifties: low hipped roof, jalousie windows, a carport on one side
export function bungalow(S, o = {}) {
  const { b, d } = S, q = o.seed || S.n, w = o.w || 12, dp = o.d || 8.5, h = 2.9, col = o.col || pickn(PASTEL, q), roof = o.roof || pickn([0xd8d4c8, 0xb96a4a, 0x8f9a94, 0xc9ced0], q + 9), tr = pickn([WHITE, 0x3f8f9a, 0xe08a5a], q + 5), x = w / 2, zf = dp / 2, cp = o.carport === false ? 0 : 3.4, side = rn(q + 7) < 0.5 ? 1 : -1, tile = o.roof ? false : roof === 0xb96a4a;
  b.boxMM(-x, 0, -zf, x, 0.18, zf, 0xcfc8ba, F.STONE); b.boxMM(-x, 0.18, -zf, x, h, zf, col, F.STUCCO, { top: false }); b.boxMM(-x - 0.03, 0.18, -zf - 0.03, x + 0.03, 0.55, zf + 0.03, shade(col, 0.82), F.STUCCO, NT);
  hip(S, w, dp, h, 1.5, { col: roof, eave: 0.8, tin: false, flag: tile ? F.BRICK : 255 }); b.boxMM(-x - 0.8, h - 0.52, -zf - 0.8, x + 0.8, h - 0.36, zf + 0.8, tr, 255, { top: false, bottom: true });
  if (cp) { const a = side * x, e = side * (x + cp), X0 = Math.min(a, e), X1 = Math.max(a, e); b.boxMM(X0, 2.45, -zf + 0.4, X1, 2.62, zf + 0.8, WHITE, 255, { bottom: true }); for (const pz of [-zf + 0.7, zf + 0.5]) { b.boxMM(e - side * 0.2 - 0.05, 0, pz - 0.05, e - side * 0.2 + 0.05, 2.45, pz + 0.05, WHITE); S.col(e - side * 0.2 - 0.1, pz - 0.1, e - side * 0.2 + 0.1, pz + 0.1, 2.5, 'pole'); } b.boxMM(X0, 0.02, -zf + 0.4, X1, 0.05, o.drive || zf + 5, 0xc6c0b2, F.STONE); }
  walls(S, w, dp, (u, k) => { if (k === 0) { const px = -side * u * 0.12; door(S, px, 0.18, { col: pickn([0x2f8f9a, 0xd8693f, 0x7a3a34, 0xe9b23a], q + 1), glass: rn(q) < 0.5 }); jalousie(S, -u + 1.9, 0.95, 2.3, 1.2, tr); jalousie(S, u - 1.9, 0.95, 2.3, 1.2, tr); b.boxMM(px - 1, 0.02, 0, px + 1, 0.16, 1.1, 0xcfc8ba, F.STONE); d.boxMM(px + 0.75, 1.7, 0.02, px + 0.9, 1.95, 0.14, WARM, E); } else if (Math.abs(k - 2) === 1 && cp && (k === 1) === (side > 0)) door(S, 0.6, 0.18, { col: WHITE }); else for (const p of u > 5 ? [-u * 0.55, 0, u * 0.55] : [-u * 0.4, u * 0.4]) jalousie(S, p, 1.1, 1.2, 1.0, tr); });
  S.col(-x, -zf, x, zf, h + 1.4, 'building'); S.light(0, 2.4, zf + 0.8); return { w, d: dp, side, cp };
}
export function jalousie(S, x, y, w, h, tr = WHITE) { const { b, d } = S, lit = rn(S.n + x * 5 + y) < 0.4; b.boxMM(x - w / 2 - 0.07, y - 0.07, 0, x + w / 2 + 0.07, y + h + 0.07, 0.05, tr); b.quad([x - w / 2, y, 0.055], [x + w / 2, y, 0.055], [x + w / 2, y + h, 0.055], [x - w / 2, y + h, 0.055], lit ? 0x86693c : 0x2a3b45, lit ? E : GL); if (lod()) { const n = Math.round(h / (lod() > 1 ? 0.11 : 0.2)); for (let k = 1; k < n; k++) d.boxMM(x - w / 2, y + k * h / n - 0.012, 0.055, x + w / 2, y + k * h / n + 0.012, 0.085, 0xc9d4d6); if (w > 1.6) d.boxMM(x - 0.03, y, 0.055, x + 0.03, y + h, 0.09, tr); } }

// A house trailer on blocks, with a little deck and an awning; or a silver caravan
export function trailer(S, o = {}) {
  const { b, d } = S, q = o.seed || S.n, w = o.w || 11, dp = 3.6, x = w / 2, zf = dp / 2, col = pickn([0xf1ece0, 0xdfe7e2, 0xe9dcc2, 0xd6e2ea], q), st = pickn([0x3f8f9a, 0xd8693f, 0x7a8f4a, 0x8a4a5a], q + 2);
  if (o.silver) { b.push(new THREE.Matrix4().makeRotationY(PI / 2)); loft(b, [[-3.5, 0.7, 0.9, 2.3], [-3.2, 1.1, 0.6, 2.7], [-2.4, 1.2, 0.5, 2.85], [2.4, 1.2, 0.5, 2.85], [3.2, 1.1, 0.6, 2.7], [3.5, 0.7, 0.9, 2.3]], 0xc9d0d4, M, 0.45, 20); b.pop(); for (const s of [-0.5, 0.5]) b.cyl(s, 0.36, 1.0, 0.36, 0.2, 14, 0x1a1a1c, F.RUBBER, 'z'); b.quad([-2.6, 1.5, 1.225], [-1.2, 1.5, 1.225], [-1.2, 2.2, 1.225], [-2.6, 2.2, 1.225], 0x22323e, GL); b.quad([0.9, 1.5, 1.225], [2.2, 1.5, 1.225], [2.2, 2.2, 1.225], [0.9, 2.2, 1.225], 0x8a6c3e, E); b.boxMM(-0.6, 0.75, 1.2, 0.2, 2.45, 1.235, 0xb4bcc2, M); S.col(-3.5, -1.2, 3.5, 1.2, 2.8); awn(S, -2.8, 2.4, 1.2, 2.6, 2.4, st); return; }
  b.boxMM(-x, 0.1, -zf, x, 0.75, zf, 0xbdb5a4, WD, NT); b.boxMM(-x, 0.7, -zf, x, 3.1, zf, col, WD); b.boxMM(-x - 0.02, 1.5, -zf - 0.02, x + 0.02, 1.7, zf + 0.02, st, 255, NT); b.boxMM(-x - 0.15, 3.1, -zf - 0.2, x + 0.15, 3.24, zf + 0.2, 0xd6d6d0, 255, BT);
  walls(S, w, dp, (h, k) => { if (k === 0) { door(S, -1, 0.75, { col: st, h: 2 }); for (const p of [-h + 1.6, 1.6, h - 1.4]) win(S, p, 1.7, 1.1, 0.85); } else if (k === 2) for (const p of [-3, 0, 3]) win(S, p, 1.7, 1.0, 0.8); else win(S, 0, 1.7, 1.2, 0.8); });
  b.boxMM(-2.8, 0.55, zf, 0.8, 0.72, zf + 2, 0xa88a62, WD, BT); S.plat(-2.8, zf - 0.05, 0.8, zf + 2, 0.72); steps(S, -1, zf + 2, 0.72, 1.4, 3, 0xa88a62); railing(S, -2.75, zf + 1.95, -1.75, zf + 1.95, 0.72); railing(S, -0.25, zf + 1.95, 0.75, zf + 1.95, 0.72); awn(S, -2.8, 0.8, zf, 3.0, 2.1, st); S.col(-x, -zf, x, zf, 3.2, 'building'); S.light(-1, 2.6, zf + 0.5);
  if (lod()) { d.cyl(x - 0.9, 0.05, -zf - 0.5, 0.28, 1.2, 12, 0xe9e9e4); d.cyl(-x + 1, 3.24, 0, 0.35, 0.05, 14, 0xd6d6d6, 255, 'y', 0.42); }
}
// a striped awning on two poles
export function awn(S, x0, x1, z, y, deep, col, poles = true) { const { b } = S, n = Math.max(3, Math.round((x1 - x0) / 0.5)); for (let i = 0; i < n; i++) { const a = x0 + (x1 - x0) * i / n, e = x0 + (x1 - x0) * (i + 1) / n, c = i % 2 ? WHITE : col; b.quad([a, y - 0.42, z + deep], [e, y - 0.42, z + deep], [e, y, z], [a, y, z], c, F.CLOTH); b.quad([a, y - 0.01, z], [e, y - 0.01, z], [e, y - 0.43, z + deep], [a, y - 0.43, z + deep], shade(c, 0.75), F.CLOTH); b.quad([a, y - 0.64, z + deep], [e, y - 0.64, z + deep], [e, y - 0.42, z + deep], [a, y - 0.42, z + deep], c, F.CLOTH); b.quad([e, y - 0.64, z + deep - 0.005], [a, y - 0.64, z + deep - 0.005], [a, y - 0.42, z + deep - 0.005], [e, y - 0.42, z + deep - 0.005], shade(c, 0.8), F.CLOTH); } if (poles) for (const px of [x0 + 0.08, x1 - 0.08]) b.boxMM(px - 0.025, 0, z + deep - 0.05, px + 0.025, y - 0.42, z + deep, 0xd8dcde, M); }

// ------------------------------------------------------------------ gardens and street furniture
export function pickets(S, x0, z0, x1, z1, o = {}) { // o: { gap: [a, b] along it, col, h }
  const { b, d } = S, h = o.h || 0.95, c = o.col || WHITE, L = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / L, uz = (z1 - z0) / L, st = lod() > 1 ? 0.15 : lod() ? 0.24 : 0;
  for (const [a, e] of o.gap ? [[0, o.gap[0]], [o.gap[1], L]] : [[0, L]]) { if (e - a < 0.3) continue; const P = (t) => [x0 + ux * t, z0 + uz * t], [ax, az] = P(a), [ex, ez] = P(e), X0 = Math.min(ax, ex), X1 = Math.max(ax, ex), Z0 = Math.min(az, ez), Z1 = Math.max(az, ez), tx = uz ? 0.02 : 0, tz = ux ? 0.02 : 0;
    for (const y of [0.25, h - 0.28]) b.boxMM(X0 - tx, y, Z0 - tz, X1 + tx, y + 0.07, Z1 + tz, shade(c, 0.92)); for (let t = a; t <= e + 0.01; t += Math.max(0.5, (e - a) / Math.max(1, Math.round((e - a) / 2.2)))) { const [px, pz] = P(t); b.boxMM(px - 0.045, 0, pz - 0.045, px + 0.045, h + 0.05, pz + 0.045, c); }
    if (st) for (let t = a + st / 2; t < e; t += st) { const [px, pz] = P(t), w = st * 0.32, A = [px - ux * w, 0.08, pz - uz * w], B = [px + ux * w, 0.08, pz + uz * w], C = [px + ux * w, h - 0.06, pz + uz * w], D = [px - ux * w, h - 0.06, pz - uz * w], T = [px, h + 0.04, pz], o1 = [uz * 0.03, 0, -ux * 0.03]; for (const s of [1, -1]) { const m = (p) => [p[0] + o1[0] * s, p[1], p[2] + o1[2] * s]; if (s < 0) { d.quad(m(A), m(B), m(C), m(D), c); d.tri(m(D), m(C), m(T), c); } else { d.quad(m(B), m(A), m(D), m(C), shade(c, 0.95)); d.tri(m(C), m(D), m(T), shade(c, 0.95)); } } } else b.boxMM(X0 - tx, 0.1, Z0 - tz, X1 + tx, h - 0.05, Z1 + tz, c);
    S.col(X0 - 0.05, Z0 - 0.05, X1 + 0.05, Z1 + 0.05, h); }
}
export function mailbox(S, x, z, c = 0x2f8f9a) { const { d } = S; d.boxMM(x - 0.04, 0, z - 0.04, x + 0.04, 1.0, z + 0.04, 0x8a6a48, WD); d.boxMM(x - 0.1, 1.0, z - 0.22, x + 0.1, 1.2, z + 0.22, c); d.cyl(x, 1.2, z - 0.22, 0.1, 0.44, 10, c, 255, 'z'); d.boxMM(x + 0.1, 1.12, z + 0.05, x + 0.12, 1.34, z + 0.09, 0xd62828); }
export function traps(d, x, z, n, q = 1) { for (let k = 0; k < n; k++) { const y = (k % 3) * 0.42, u = Math.floor(k / 3) * 0.95, c = 0xb08a4e; at(d, x + u, y, z, (rn(q + k) - 0.5) * 0.12, () => { d.boxMM(-0.44, 0, -0.32, 0.44, 0.05, 0.32, c, WD); d.boxMM(-0.44, 0.36, -0.32, 0.44, 0.4, 0.32, c, WD); for (let i = 0; i < 6; i++) for (const s of [-1, 1]) d.boxMM(-0.44 + i * 0.165, 0.03, s * 0.3 - 0.015, -0.38 + i * 0.165, 0.38, s * 0.3 + 0.015, shade(c, 0.9)); for (const s of [-1, 1]) d.boxMM(s * 0.43 - 0.015, 0.03, -0.3, s * 0.43 + 0.015, 0.38, 0.3, shade(c, 0.75)); }); } for (let k = 0; k < 3; k++) d.sphere(x - 0.6 - k * 0.24, 0.13, z + 0.1 * k, 0.12, 0.15, 0.12, 9, 6, [0xf2c230, 0xe8662a, 0xf6f3ec][k % 3]); }
export function kayak(d, x, y, z, a, c) { at(d, x, y, z, a, () => { loft(d, [[-1.9, 0.02, 0.18, 0.24], [-1.3, 0.24, 0.04, 0.3], [0, 0.34, 0, 0.3], [1.3, 0.24, 0.04, 0.3], [1.9, 0.02, 0.18, 0.26]], c, 255, 0.8, 10); d.cyl(0, 0.29, -0.3, 0.22, 0.02, 12, 0x1a1a1c); }); }
export function bike(d, x, z, a, c) { at(d, x, 0, z, a, () => { for (const s of [-0.52, 0.52]) { for (let k = 0; k < 12; k++) { const p = k / 12 * PI * 2, e = (k + 1) / 12 * PI * 2; rod(d, [0, 0.33 + Math.sin(p) * 0.31, s + Math.cos(p) * 0.31], [0, 0.33 + Math.sin(e) * 0.31, s + Math.cos(e) * 0.31], 0.018, 0x1a1a1c, 255); } } const R = (p, q) => rod(d, p, q, 0.02, c, 255); R([0, 0.33, -0.52], [0, 0.78, -0.18]); R([0, 0.33, -0.52], [0, 0.34, -0.02]); R([0, 0.34, -0.02], [0, 0.8, -0.18]); R([0, 0.34, -0.02], [0, 0.72, 0.36]); R([0, 0.78, -0.16], [0, 0.78, 0.34]); R([0, 0.33, 0.52], [0, 1.0, 0.33]); rod(d, [-0.3, 1.02, 0.24], [0.3, 1.02, 0.24], 0.014, 0xc8ccd2, M); d.boxMM(-0.07, 0.82, -0.32, 0.07, 0.88, -0.08, 0x3a2a20); d.boxMM(-0.16, 0.78, 0.44, 0.16, 0.98, 0.7, 0xb98d5c, WD); }); }
export function lounger(d, x, z, a, c = 0x3fa9b8) { at(d, x, 0, z, a, () => { d.boxMM(-0.33, 0.28, -0.4, 0.33, 0.34, 1.0, WHITE, WD, BT); d.boxMM(-0.3, 0.34, -0.38, 0.3, 0.4, 0.98, c, F.CLOTH); d.quad([-0.3, 0.38, -0.4], [0.3, 0.38, -0.4], [0.3, 0.9, -0.85], [-0.3, 0.9, -0.85], c, F.CLOTH); d.quad([0.3, 0.36, -0.42], [-0.3, 0.36, -0.42], [-0.3, 0.88, -0.87], [0.3, 0.88, -0.87], WHITE); for (const s of [-1, 1]) for (const t of [-0.3, 0.9]) d.boxMM(s * 0.28 - 0.03, 0, t - 0.03, s * 0.28 + 0.03, 0.28, t + 0.03, WHITE); }); }
export function parasol(d, x, z, c = 0xf0568f, r = 1.35, h = 2.35) { d.cyl(x, 0, z, 0.03, h, 7, WHITE); const n = 10; for (let k = 0; k < n; k++) { const a = k / n * PI * 2, e = (k + 1) / n * PI * 2, A = [x + Math.cos(a) * r, h - 0.36, z + Math.sin(a) * r], B = [x + Math.cos(e) * r, h - 0.36, z + Math.sin(e) * r], T = [x, h + 0.08, z], q = k % 2 ? WHITE : c; d.tri(T, B, A, q, F.CLOTH); d.tri(T, A, B, shade(q, 0.78), F.CLOTH); } }
export function cafe(S, x, z, c = 0xf0568f) { const { d } = S; d.cyl(x, 0, z, 0.24, 0.03, 12, DK, M); d.cyl(x, 0, z, 0.03, 0.72, 7, DK, M); d.cyl(x, 0.72, z, 0.42, 0.035, 16, WHITE); parasol(d, x, z, c, 1.25, 2.3); for (let k = 0; k < 3; k++) { const a = k * 2.1 + x, px = x + Math.cos(a) * 0.72, pz = z + Math.sin(a) * 0.72; FN.chair(d, px, 0, pz, Math.atan2(x - px, z - pz), c, 0x8a8f96); } S.col(x - 0.3, z - 0.3, x + 0.3, z + 0.3, 0.75, 'pole'); }
// strings of little lights (low sag) between two points
export function lights(d, a, c, sag = 0.5) { const L = Math.hypot(c[0] - a[0], c[2] - a[2]), n = Math.max(3, Math.round(L / (lod() > 1 ? 0.7 : 1.3))); let P = a; for (let i = 1; i <= n; i++) { const t = i / n, Q = [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t - Math.sin(t * PI) * sag, a[2] + (c[2] - a[2]) * t]; if (lod()) rod(d, P, Q, 0.008, 0x1c1a18, 255); d.sphere(Q[0], Q[1] - 0.06, Q[2], 0.05, 0.06, 0.05, 6, 4, WARM, E); P = Q; } }

// ------------------------------------------------------------------ a neon or painted sign on a wall or a pole (drawn on a wall frame)
export function board(S, str, x, y, w, h, o = {}) { // o: { bg, col, emit, sub, z, frame }
  const { b } = S, z = o.z || 0, bg = o.bg === undefined ? 0xf6efe0 : o.bg; if (o.frame) rbox(b, x - w / 2 - 0.08, y - 0.08, z, x + w / 2 + 0.08, y + h + 0.08, z + 0.09, 0.04, o.frame, WD); b.boxMM(x - w / 2, y, z + 0.02, x + w / 2, y + h, z + 0.12, bg, o.flag || 255, BT);
  const f = o.emit ? E : 255, px = textPx(str, w - 0.3, o.sub ? h * 0.46 : h * 0.62); text(b, str, x, y + (o.sub ? h * 0.4 : (h - px * 5) / 2), z + 0.13, px, o.col || 0x1d5f8a, f, o.font || 0); if (o.sub) text(b, o.sub, x, y + h * 0.1, z + 0.13, textPx(o.sub, w - 0.4, h * 0.2), o.subc || o.col || 0x1d5f8a, f);
}
export function poleSign(S, str, x, z, o = {}) { // a roadside sign: { w, h, y, sub, bg, col, arrow, n }
  const { b } = S, w = o.w || 5, h = o.h || 1.8, y = o.y || 4.4, p = o.pole || 0x3f8f9a; for (const s of o.one ? [0] : [-1, 1]) { b.boxMM(x + s * w * 0.32 - 0.1, 0, z - 0.1, x + s * w * 0.32 + 0.1, y + h * (o.one ? 0 : 1) + 0.3, z + 0.1, p); S.col(x + s * w * 0.32 - 0.15, z - 0.15, x + s * w * 0.32 + 0.15, z + 0.15, y, 'pole'); }
  for (const a of [0, PI]) { b.push(new THREE.Matrix4().makeTranslation(x, 0, z).multiply(new THREE.Matrix4().makeRotationY(a))); board({ b }, str, 0, y, w, h, Object.assign({ z: 0.02, frame: p }, o)); b.pop(); }
  if (o.arrow) { const c = o.arrow, X = x + w / 2 + 0.3; for (let k = 0; k < 9; k++) { const t = k / 8 * PI * 0.9; S.d.sphere(X + Math.sin(t) * 0.9 - 0.1, y + h + 0.5 - (1 - Math.cos(t)) * 1.1, z, 0.1, 0.1, 0.1, 7, 5, c, E); } }
}

// ------------------------------------------------------------------ boats at their moorings (bow +z, y = 0 at the water)
export function boat(b, kind, q = 1) {
  const H = pickn([0xf7f6f1, 0x9fd3dd, 0xf6e3a4, 0x24405f, 0xe9f0ee, 0xf2b9a8, 0x2f6f5e], q), W2 = 0xf4f2ea;
  const outb = (x, z, s = 1) => { rbox(b, x - 0.19 * s, 0.75, z - 0.42 * s, x + 0.19 * s, 1.35, z + 0.12 * s, 0.08, 0x23262c); b.boxMM(x - 0.07, -0.3, z - 0.2, x + 0.07, 0.78, z - 0.02, 0x2c3036); };
  if (kind === 'skiff') { loft(b, [[-2.5, 0.85, -0.18, 0.55], [0, 0.9, -0.2, 0.6], [1.6, 0.68, -0.1, 0.7], [2.5, 0.08, 0.3, 0.8]], H, 255, 0.55, 14); b.boxMM(-0.68, 0.56, -2.3, 0.68, 0.63, 1.2, shade(W2, 0.9)); for (const z of [-1.5, 0]) b.boxMM(-0.7, 0.6, z - 0.16, 0.7, 0.8, z + 0.16, 0xb98d5c, WD); outb(0, -2.6, 0.8); rod(b, [0.6, 0.75, -1.8], [0.55, 0.78, 1.5], 0.02, 0xd8c9a0, 255); }
  else if (kind === 'console' || kind === 'bay') { loft(b, [[-3.7, 1.25, -0.35, 0.8], [-1, 1.32, -0.4, 0.85], [1.8, 1.12, -0.3, 1.0], [3.2, 0.55, 0, 1.15], [4.0, 0.05, 0.6, 1.25]], H, 255, 0.5, 18); b.boxMM(-1.1, 0.84, -3.4, 1.1, 0.9, 1.6, shade(W2, 0.86)); rbox(b, -0.45, 0.88, -0.6, 0.45, 1.95, 0.35, 0.08, W2); b.quad([-0.42, 1.95, 0.3], [0.42, 1.95, 0.3], [0.38, 2.35, 0.05], [-0.38, 2.35, 0.05], 0x2a3f4c, GL); b.quad([0.42, 1.95, 0.29], [-0.42, 1.95, 0.29], [-0.38, 2.35, 0.04], [0.38, 2.35, 0.04], 0x2a3f4c, GL); rbox(b, -0.5, 0.88, -1.6, 0.5, 1.4, -1.0, 0.06, W2); if (kind === 'console') { for (const sx of [-0.62, 0.62]) for (const sz of [-1.2, 0.3]) rod(b, [sx, 0.9, sz], [sx * 0.95, 2.95, sz * 0.9], 0.025, 0xc8ced2, M); rbox(b, -0.95, 2.93, -1.8, 0.95, 3.03, 0.9, 0.04, pickn([W2, 0x24405f, 0x2f8f9a], q + 3)); for (let k = 0; k < 4; k++) rod(b, [-0.6 + k * 0.4, 3.0, -1.7], [-0.6 + k * 0.4, 4.1, -2.1], 0.012, 0x1c1c20, 255); outb(-0.35, -3.85); outb(0.35, -3.85); } else outb(0, -3.85); }
  else if (kind === 'sail') { loft(b, [[-4.6, 0.95, -0.4, 0.95], [-1, 1.5, -0.6, 0.95], [2, 1.2, -0.5, 1.05], [4.2, 0.35, 0.1, 1.2], [5.0, 0.03, 0.8, 1.25]], H, 255, 0.6, 18); loft(b, [[-1.6, 0.85, 0.9, 1.5], [-1.2, 0.95, 0.9, 1.55], [1.6, 0.75, 0.95, 1.5], [2.4, 0.3, 1.0, 1.25]], W2, 255, 0.6, 14); for (const s of [-1, 1]) b.boxMM(s * 0.92 - 0.02, 1.15, -0.9, s * 0.92 + 0.02, 1.35, 1.2, 0x22323e, GL); b.boxMM(-1.0, 0.94, -4.2, 1.0, 1.0, -1.7, 0xb08d64, WD); b.cyl(0, 1.4, 0.7, 0.07, 10.5, 8, 0xd8dcde, M, 'y', 0.045); b.cyl(0, 2.1, -3.4, 0.05, 4.1, 8, 0xd8dcde, M, 'z'); loft(b, [[-3.3, 0.08, 2.12, 2.36], [-1, 0.16, 2.12, 2.5], [0.6, 0.16, 2.12, 2.6]], pickn([0x2f5f8a, 0x2f6f5e, 0x8a3a3a], q + 1), F.CLOTH, 0.8, 10); const T = [0, 11.7, 0.7]; for (const e of [[0, 1.2, 4.9], [0, 1.0, -4.5], [-1.3, 0.95, 0.6], [1.3, 0.95, 0.6]]) rod(b, T, e, 0.008, 0x9aa0a6, M); rod(b, [-0.9, 7.6, 0.7], [0.9, 7.6, 0.7], 0.02, 0xd8dcde, M); b.cyl(0, 1.0, -3.6, 0.03, 0.8, 7, 0xc8ced2, M); }
  else if (kind === 'trawler') { loft(b, [[-7.2, 2.2, -0.6, 1.3], [-3, 2.45, -0.8, 1.2], [2.5, 2.3, -0.7, 1.7], [5.6, 1.2, -0.2, 2.6], [7.6, 0.08, 1.2, 3.1]], H, 255, 0.55, 20); b.boxMM(-2.0, 1.2, -6.8, 2.0, 1.28, 0.8, 0x8f7a5c, WD); for (const s of [-1, 1]) b.boxMM(s * 2.15 - 0.05, 1.25, -7, s * 2.15 + 0.05, 1.75, 1.2, W2); rbox(b, -1.55, 1.28, 0.6, 1.55, 3.5, 3.6, 0.12, W2); b.boxMM(-1.75, 3.5, 0.3, 1.75, 3.64, 4.0, pickn([0xc83a2c, 0x2f6f5e, 0x2f5f8a], q)); for (const [x0, x1] of [[-1.3, -0.5], [-0.4, 0.4], [0.5, 1.3]]) b.quad([x0, 2.4, 3.61], [x1, 2.4, 3.61], [x1, 3.2, 3.61], [x0, 3.2, 3.61], 0x22323e, GL); for (const s of [-1, 1]) b.boxMM(s * 1.56 - 0.01, 2.4, 1.2, s * 1.56 + 0.01, 3.1, 3, 0x22323e, GL);
    b.cyl(0, 3.6, 0.5, 0.11, 6.4, 9, 0xe9e2d0, 255, 'y', 0.07); for (const s of [-1, 1]) { rod(b, [s * 1.9, 1.4, 0.2], [s * 3.4, 10.5, -0.6], 0.06, 0xe9e2d0, 255); rod(b, [0, 9.8, 0.5], [s * 3.4, 10.4, -0.6], 0.012, 0x3a3a3a, 255); for (let k = 0; k < 6; k++) { const t = k / 5, X = s * (3.3 - t * 0.9), y = 10 - t * 6.5; b.taper(X, y - 1.1, -0.55, 0.12 + t * 0.6, 0.1 + t * 0.5, 1.2, 0.1 + t * 0.5, 0.08 + t * 0.4, 0x3f7a5a, F.CLOTH); } } rod(b, [0, 5.2, 0.5], [0, 6.6, -5.6], 0.05, 0xe9e2d0, 255); b.cyl(-0.7, 1.7, -1.2, 0.34, 1.4, 14, 0x6a6f74, M, 'x'); for (let k = 0; k < 4; k++) b.boxMM(-1.6 + (k % 2) * 1.0, 1.28 + Math.floor(k / 2) * 0.42, -4.6, -0.75 + (k % 2) * 1.0, 1.66 + Math.floor(k / 2) * 0.42, -3.9, 0xd8dde0); for (const s of [-1, 1]) b.sphere(s * 0.6, 7.2, 0.6, 0.1, 0.1, 0.1, 8, 6, WARM, E); }
  else { // a houseboat: a cabin on pontoons
    const C = pickn(PASTEL, q); for (const s of [-1, 1]) b.cyl(s * 1.5, 0.05, -5, 0.5, 10, 12, 0x9aa0a6, M, 'z'); b.boxMM(-2.3, 0.45, -5.2, 2.3, 0.62, 5.2, 0xa88a62, WD, BT); b.boxMM(-1.8, 0.62, -3.6, 1.8, 3.0, 2.6, C, WD); b.boxMM(-2.3, 3.0, -4.4, 2.3, 3.16, 4.8, WHITE, 255, BT); for (const s of [-1, 1]) { b.boxMM(s * 2.1 - 0.05, 0.62, 4.5, s * 2.1 + 0.05, 3.0, 4.6, WHITE); for (const z of [-2.4, 0.6]) { b.boxMM(s * 1.8 - 0.03, 1.4, z - 0.6, s * 1.8 + 0.03, 2.4, z + 0.6, WHITE); b.boxMM(s * 1.83 - 0.02, 1.47, z - 0.53, s * 1.83 + 0.02, 2.33, z + 0.53, rn(q + z) < 0.5 ? 0x8a6c3e : 0x22323e, rn(q + z) < 0.5 ? E : GL); } } b.boxMM(-0.45, 0.62, 2.6, 0.45, 2.6, 2.64, shade(C, 0.5), WD); b.cyl(1.2, 0.62, 3.6, 0.22, 0.4, 10, 0xb5552f); b.sphere(1.2, 1.2, 3.6, 0.42, 0.4, 0.42, 8, 6, 0x4c8a3c, F.LEAF); FN.chair(b, -1.1, 0.62, 3.8, 0.3, 0xd8693f, 0x8a8f96); }
}
export const moor = (city, x, z, yaw, kind, q) => { const b = city.B(x, z); at(b, x, -1.1, z, yaw, () => boat(b, kind, q)); const [w, l] = { skiff: [0.9, 2.5], console: [1.3, 3.9], bay: [1.3, 3.9], sail: [1.5, 5], trawler: [2.4, 7.4], house: [2.3, 5.2] }[kind], ew = Math.abs(Math.sin(yaw)) > 0.7, a = ew ? l : w, e = ew ? w : l; city.collider(x - a, z - e, x + a, z + e, kind === 'trawler' || kind === 'house' ? 2 : -0.1, 'wall'); };

// ------------------------------------------------------------------ plants of the coast
export function mangrove(city, x, z, r, q) { // arching roots standing in the water under a low, dense crown
  const d = city.D(x, z), L = lod(), y = city.map.onLand(x, z) ? -0.2 : -1.3, h = 2.2 + r * 0.55, g = [0x3b6a35, 0x33602f, 0x477a3c][Math.floor(rn(q) * 3)];
  for (let k = 0, n = L > 1 ? 9 : L ? 6 : 3; k < n; k++) { const a = k / n * PI * 2 + q, c = Math.cos(a), s = Math.sin(a), R = r * (0.55 + rn(q + k) * 0.45), M0 = [x + c * r * 0.18, y + h * 0.62, z + s * r * 0.18], M1 = [x + c * R * 0.72, y + h * 0.42, z + s * R * 0.72], M2 = [x + c * R, y - 0.2, z + s * R]; rod(d, M0, M1, 0.05, 0x6d5a45, 255); rod(d, M1, M2, 0.04, 0x6d5a45, 255); }
  const su = L > 1 ? 9 : 6, sv = L > 1 ? 6 : 4; d.sphere(x, y + h, z, r, r * 0.52, r, su, sv, g, F.LEAF); for (let k = 0; k < (L ? 3 : 1); k++) { const a = k * 2.1 + q; d.sphere(x + Math.cos(a) * r * 0.62, y + h * (0.82 + rn(q + k * 7) * 0.24), z + Math.sin(a) * r * 0.62, r * 0.66, r * 0.42, r * 0.66, su, sv, shade(g, 0.86 + rn(q + k) * 0.3), F.LEAF); }
}
export function pine(city, x, z, h, q) { // a slash pine: a long bare trunk with a ragged, open crown
  const d = city.D(x, z), L = lod(), lean = (rn(q) - 0.5) * 0.5, top = [x + lean, h, z + (rn(q + 1) - 0.5) * 0.5]; rod(d, [x, -0.1, z], top, 0.17, 0x7a5a42, WD, 0.17);
  for (let k = 0, n = L > 1 ? 8 : L ? 6 : 4; k < n; k++) { const t = k / n, a = k * 2.4 + q, R = (1 - t * 0.55) * (1.5 + rn(q + k) * 0.9), y = h * (0.62 + t * 0.4), px = x + lean * t + Math.cos(a) * R * 0.7, pz = z + Math.sin(a) * R * 0.7; if (L > 1) rod(d, [x + lean * 0.8, y - 0.5, z], [px, y, pz], 0.04, 0x6d5040, 255); d.sphere(px, y, pz, R * 0.75, R * 0.34, R * 0.75, L > 1 ? 7 : 5, L > 1 ? 4 : 3, shade(0x3f6b3a, 0.85 + rn(q + k * 3) * 0.35), F.LEAF); }
  city.collider(x - 0.2, z - 0.2, x + 0.2, z + 0.2, h, 'pole');
}
export function grassClump(d, x, z, s, q, c = 0xb7a765, y0 = 0) { const n = lod() > 1 ? 9 : 5; for (let k = 0; k < n; k++) { const a = k * 2.4 + q, r = 0.1 * s, L = (0.55 + rn(q + k) * 0.55) * s, dx = Math.cos(a), dz = Math.sin(a), A = [x + dx * r - dz * 0.03, y0, z + dz * r + dx * 0.03], B = [x + dx * r + dz * 0.03, y0, z + dz * r - dx * 0.03], T = [x + dx * (r + L * 0.42), y0 + L, z + dz * (r + L * 0.42)]; d.tri(A, B, T, c, F.LEAF); d.tri(B, A, T, shade(c, 0.85), F.LEAF); } }
export function banana(d, x, z, h, q) { rod(d, [x, 0, z], [x, h * 0.55, z], 0.09, 0x8a9a4a, 255); for (let k = 0; k < 6; k++) { const a = k * 1.05 + q, c = Math.cos(a), s = Math.sin(a), L = h * 0.62, P = (t, w) => [x + c * L * t - s * w, h * 0.55 + Math.sin(t * 2.3) * h * 0.42, z + s * L * t + c * w]; for (let i = 0; i < 3; i++) { const t0 = i / 3, t1 = (i + 1) / 3, w0 = [0.05, 0.24, 0.26][i], w1 = [0.24, 0.26, 0.03][i]; d.quad(P(t0, w0), P(t0, -w0), P(t1, -w1), P(t1, w1), 0x5fa03f, F.LEAF); d.quad(P(t0, -w0), P(t0, w0), P(t1, w1), P(t1, -w1), 0x4c8a35, F.LEAF); } } }

export const lampKeys = (city, x, z) => { N.lantern(city.D(x, z), x, z, 3.3); city.lampPos.push(x, 3.5, z); city.collider(x - 0.12, z - 0.12, x + 0.12, z + 0.12, 3.6, 'pole'); };
export const night = () => G.R && (G.R.hour < 6.5 || G.R.hour > 19);
// a parked car, scenery only (o: { rust, blocks: no wheels, up on bricks, cover: under a tarpaulin })
export function parked(S, x, z, a, q, o = {}) { // a simple car (scenery: it doesn't drive)
  const { d } = S, c = o.rust ? pickn([0x8a5236, 0x9c6a48, 0x6f5a4a], q) : pickn([0xf6f3ec, 0x2f5f8a, 0xc83a2c, 0x9ad0c0, 0x33363c, 0xe9b23a, 0xb9bec4], q), w = 0.92; if (o.cover) { at(d, x, 0, z, a, () => loft(d, [[-2.25, 0.8, 0.1, 0.7], [-1.9, 0.98, 0.05, 0.98], [-1.0, 0.98, 0.05, 1.4], [0.5, 0.98, 0.05, 1.45], [1.2, 0.98, 0.05, 1.05], [2.25, 0.8, 0.1, 0.74]], pickn([0xb9bec4, 0x8fa8b8, 0xc9b894], q), F.CLOTH, 2, 12, true)); const r = Math.abs(Math.cos(a)) > 0.7; S.col(x - (r ? 0.95 : 2.2), z - (r ? 2.2 : 0.95), x + (r ? 0.95 : 2.2), z + (r ? 2.2 : 0.95), 1.4); return; } at(d, x, 0, z, a, () => { rbox(d, -w, 0.32, -2.15, w, 0.88, 2.15, 0.16, c); d.taper(0, 0.86, -0.2, 1.66, 2.5, 0.56, 1.36, 1.5, 0x22303a, F.GLASS); d.boxMM(-0.68, 1.41, -0.92, 0.68, 1.45, 0.5, c); for (const s of [-1, 1]) { for (const t of [-1.32, 1.32]) { if (o.blocks) { d.boxMM(s * 0.75 - 0.2, 0, t - 0.2, s * 0.75 + 0.2, 0.34, t + 0.2, 0xb9b1a0, F.STONE); continue; } d.cyl(s * 0.86 - 0.1, 0.34, t, 0.34, 0.2, lod() ? 14 : 7, 0x1a1a1c, F.RUBBER, 'x'); if (lod()) d.cyl(s * 0.97 - 0.01, 0.34, t, 0.2, 0.02, 10, 0xc4c9ce, M, 'x'); } d.boxMM(s * 0.62 - 0.2, 0.6, 2.12, s * 0.62 + 0.2, 0.74, 2.17, 0xfff2d8, E); d.boxMM(s * 0.66 - 0.18, 0.62, -2.17, s * 0.66 + 0.18, 0.76, -2.13, 0xc8281e, E); } }); const r = Math.abs(Math.cos(a)) > 0.7; S.col(x - (r ? 0.95 : 2.2), z - (r ? 2.2 : 0.95), x + (r ? 0.95 : 2.2), z + (r ? 2.2 : 0.95), 1.4);
}
export function lawnChair(d, x, z, a, q) { const c = pickn([0x2aa6a4, 0xf0568f, 0xf2c230, 0x3f6fb8], q); at(d, x, 0, z, a, () => { if (!lod()) { d.boxMM(-0.28, 0.37, -0.22, 0.28, 0.41, 0.24, c, F.CLOTH, BT); d.boxMM(-0.28, 0.41, -0.42, 0.28, 0.95, -0.36, c, F.CLOTH, BT); for (const s of [-1, 1]) d.boxMM(s * 0.29 - 0.02, 0, -0.3, s * 0.29 + 0.02, 0.6, 0.26, 0xd8dcde); return; } for (const s of [-1, 1]) { rod(d, [s * 0.29, 0, 0.26], [s * 0.29, 0.6, -0.26], 0.03, 0xd8dcde, M); rod(d, [s * 0.29, 0, -0.3], [s * 0.29, 0.6, 0.22], 0.03, 0xd8dcde, M); d.boxMM(s * 0.29 - 0.03, 0.6, -0.28, s * 0.29 + 0.03, 0.64, 0.24, WHITE); rod(d, [s * 0.29, 0.38, -0.22], [s * 0.29, 0.95, -0.42], 0.03, 0xd8dcde, M); } for (let k = 0; k < 4; k++) d.boxMM(-0.28, 0.39, -0.22 + k * 0.12, 0.28, 0.41, -0.13 + k * 0.12, k % 2 ? WHITE : c, F.CLOTH, BT); for (let k = 0; k < 4; k++) d.boxMM(-0.28, 0.47 + k * 0.12, -0.27 - k * 0.043, 0.28, 0.56 + k * 0.12, -0.25 - k * 0.043, k % 2 ? WHITE : c, F.CLOTH, BT); }); }
