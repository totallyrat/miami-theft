// MIA's north field and everything that flies. The third runway (10/28), two more taxiways, Concourse N with 26 gates,
// the cargo terminal (somebody's way in, see miaheist.js), a fire station and the tall new tower. And live traffic:
// sixteen airliners come in over the Everglades, land on 10/28, taxi to their gate, wait, push back, taxi to 08 and
// take off over the bay. Where each one is follows from the clock alone, so online everybody sees the same planes.
import * as THREE from './three.js';
import { G, clamp, angDiff } from './game.js';
import { F, GeoBuilder, planeWhole } from './models.js';
import { AIRPORT } from './map.js';
import { MAT, U } from './render.js';
import { text, textPx, shade } from './archi.js';
import * as FN from './furniture.js';
import * as K from './inkit.js';

const hash = (a, b) => { let h = Math.imul(a, 374761393) + Math.imul(b, 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return (h ^ (h >>> 16)) >>> 0; };
const PI = Math.PI, A = AIRPORT, N = A.north, C = N.concourse;
const GRASS = 0x6f9a4e, APRON = 0xaaa79f, TWY = 0x43464b, RWY = 0x35383d, YEL = 0xf2c230, WHITE = 0xf0f0ea;
const Y = { ap: 0.05, tw: 0.08, rw: 0.11, mk: 0.145 };
export const GATE_X = [-875, -820, -765, -710, -655, -600, -545]; // Concourse D, on the Central Terminal
const LIV = [0x1d6fd8, 0xff7b1a, 0x2bb24c, 0xd62828, 0x6b2d8a, 0x0fb5ae, 0xff4f9a, 0x20324f, 0xf2b51d];
export const gateX = (k) => N.gate0 + k * N.gateStep;

const uq = (b, x0, z0, x1, z1, y, col, flag = 255) => b.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], col, flag);
const flat = (city, str, x, z, px, yaw, col, sy = 1) => { const b = city.D(x, z); b.push(new THREE.Matrix4().makeTranslation(x, Y.mk + 0.004, z).multiply(new THREE.Matrix4().makeRotationY(yaw)).multiply(new THREE.Matrix4().makeRotationX(-PI / 2)).multiply(new THREE.Matrix4().makeScale(1, sy, 1))); text(b, str, 0, -px * 2.5, 0, px, col, 255); b.pop(); };
const strip = (city, x0, z0, x1, z1, y, col) => { const L = Math.max(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(L / 120)), h = x1 - x0 > z1 - z0; for (let i = 0; i < n; i++) { const a = i / n, e = (i + 1) / n, X0 = h ? x0 + (x1 - x0) * a : x0, X1 = h ? x0 + (x1 - x0) * e : x1, Z0 = h ? z0 : z0 + (z1 - z0) * a, Z1 = h ? z1 : z0 + (z1 - z0) * e; uq(city.B((X0 + X1) / 2, (Z0 + Z1) / 2), X0, Z0, X1, Z1, y, col); } };

export function buildNorth(city) {
  const gr = (r, y, c) => city.groundRect(r.x0, r.z0, r.x1, r.z1, y, c), R = N.runway, hw = R.w / 2;
  // ---- paving
  gr(N.apron, Y.ap, APRON); gr(N.cargoApron, Y.ap, 0x9f9c94); gr(N.twyS, Y.tw, TWY); gr(N.twyN, Y.tw, TWY);
  for (const x of [-1640, -440]) { gr({ x0: x - 13, x1: x + 13, z0: N.twyN.z0, z1: -1583 }, Y.tw, TWY); gr({ x0: x - 13, x1: x + 13, z0: R.z + hw - 1, z1: N.twyN.z0 + 1 }, Y.tw, TWY); strip(city, x - 0.2, R.z + hw, x + 0.2, -1583, Y.mk, YEL); }
  gr({ x0: -1010, x1: -990, z0: R.z + hw - 1, z1: N.twyN.z0 + 1 }, Y.tw, TWY); strip(city, -1000.2, R.z + hw, -999.8, N.twyN.z0 + 13, Y.mk, YEL);
  for (const x of [N.in, N.out]) for (const [a, e] of [[N.twyN.z1 - 1, N.apron.z0], [N.apron.z1, N.twyS.z0 + 1]]) if (e > a) gr({ x0: x - 14, x1: x + 14, z0: a, z1: e }, Y.tw, TWY);
  for (const z of [(N.twyS.z0 + N.twyS.z1) / 2, (N.twyN.z0 + N.twyN.z1) / 2]) strip(city, N.twyS.x0 + 13, z - 0.2, N.twyS.x1 - 13, z + 0.2, Y.mk, YEL);
  for (const z of [N.laneN, N.laneNin, N.laneS, N.laneSin]) strip(city, N.out, z - 0.15, N.in, z + 0.15, Y.mk, YEL);
  for (const x of [N.in, N.out]) strip(city, x - 0.15, -2030, x + 0.15, -1650, Y.mk, YEL);
  for (let x = N.twyS.x0; x <= N.twyS.x1; x += 40) for (const t of [N.twyS, N.twyN]) for (const z of [t.z0 - 1, t.z1 + 1]) city.D(x, z).box(x, Y.tw, z, 0.25, 0.3, 0.25, 0x3a6bff, F.EMIT, { bottom: false });
  // ---- the third runway
  gr({ x0: R.x0 - 8, x1: R.x1 + 8, z0: R.z - hw - 7, z1: R.z + hw + 7 }, Y.tw - 0.01, 0x6b6e70); gr({ x0: R.x0, x1: R.x1, z0: R.z - hw, z1: R.z + hw }, Y.rw, RWY);
  for (let x = R.x0 + 130; x < R.x1 - 130; x += 55) uq(city.B(x, R.z), x, R.z - 0.45, x + 30, R.z + 0.45, Y.mk, WHITE); for (const s of [-1, 1]) strip(city, R.x0, R.z + s * (hw - 1.6) - 0.45, R.x1, R.z + s * (hw - 1.6) + 0.45, Y.mk, WHITE);
  for (const [ex, q, num, yaw] of [[R.x0, 1, '10', -PI / 2], [R.x1, -1, '28', PI / 2]]) {
    const b = city.B(ex + q * 40, R.z); for (let k = 0; k < 12; k++) { const o = (k < 6 ? -1 : 1) * (2.2 + (k % 6) * 3.5); uq(b, Math.min(ex + q * 6, ex + q * 40), R.z + o - 0.9, Math.max(ex + q * 6, ex + q * 40), R.z + o + 0.9, Y.mk, WHITE); }
    flat(city, num, ex + q * 60, R.z, 2.6, yaw, WHITE, 2.2); for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { const x = ex + q * (150 + k * 150); uq(city.B(x, R.z), Math.min(x, x + q * 26), R.z + s * 8 - 1.8, Math.max(x, x + q * 26), R.z + s * 8 + 1.8, Y.mk, WHITE); }
    for (let k = 0; k < 40; k += 3) { const x = ex + q * (120 + k * 11), b2 = city.B(x, R.z); uq(b2, x, R.z - 3.4 - (k % 2), x + 26, R.z - 2.6, Y.mk - 0.01, 0x232528); uq(b2, x + 5, R.z + 2.6, x + 33, R.z + 3.5, Y.mk - 0.01, 0x232528); }
    for (let k = 1; k <= 3; k++) { const x = ex + q * -(k * 22 + 8); if (x < A.land.x0 + 6 || x > A.land.x1 - 6) continue; const d = city.D(x, R.z); d.box(x, 0, R.z, 0.25, 1, 11, 0x555555, F.METAL); for (let i = -5; i <= 5; i++) d.box(x, 1, R.z + i, 0.3, 0.2, 0.3, 0xfff6d8, F.EMIT); }
  }
  for (let x = R.x0; x <= R.x1; x += 60) for (const s of [-1, 1]) city.D(x, R.z).box(x, Y.rw, R.z + s * (hw + 1.5), 0.3, 0.35, 0.3, 0xfff6d8, F.EMIT, { bottom: false });
  // ---- Concourse N
  concourse(city);
  for (let k = 0; k < N.gates; k++) for (const s of [-1, 1]) stand(city, gateX(k), s < 0 ? N.standN : N.standS, s, `N${k * 2 + (s < 0 ? 1 : 2)}`, k);
  cargo(city); tallTower(city, N.tower[0], N.tower[1]); fire(city, N.fire[0], N.fire[1]);
  // surface radar, wind socks, a long view of grass with signs along the taxiways
  { const x = -700, z = -1600, b = city.B(x, z), d = city.D(x, z); b.cyl(x, 0, z, 1.6, 14, 10, 0xe8542f, 255, 'y', 1.2); b.cyl(x, 14, z, 3, 0.4, 14, 0xf4f4f0); d.boxMM(x - 4.5, 15, z - 0.4, x + 4.5, 17.4, z + 0.4, 0xf4f4f0, F.METAL); city.collider(x - 1.6, z - 1.6, x + 1.6, z + 1.6, 17, 'building'); }
  for (const [x, z, t] of [[-1625, -1612, 'A1'], [-425, -1612, 'A9'], [-1625, -2060, 'N1'], [-425, -2060, 'N9'], [-1010, -2060, 'N5'], [-594, -2006, 'N8'], [-1330, -1640, 'A3']]) { const d = city.D(x, z); d.boxMM(x - 1.8, 0.2, z + 6, x + 1.8, 1.4, z + 6.3, 0x16181c); for (const s of [0, PI]) { d.push(new THREE.Matrix4().makeTranslation(x, 0, z + 6.15).multiply(new THREE.Matrix4().makeRotationY(s))); d.boxMM(-1.7, 0.3, 0.15, 1.7, 1.3, 0.17, 0xffd23f, F.EMIT); text(d, t, 0, 0.45, 0.18, 0.14, 0x16181c, 255); d.pop(); } }
}

// a long glass hall under a rolling roof, gates down both sides
function concourse(city) {
  const { x0, x1, z0, z1 } = C, cz = (z0 + z1) / 2, H = 9.5, seg = 25, NR = 10, rise = (x) => 3.2 + Math.sin((x - x0) / 33) * 1.1;
  for (let x = x0; x < x1 - 1; x += seg) {
    const xb = Math.min(x1, x + seg), b = city.B((x + xb) / 2, cz), d = city.D((x + xb) / 2, cz);
    b.boxMM(x, 0, z0, xb, 3.6, z1, 0xe2ddd2, F.STONE, { top: false }); b.boxMM(x, 3.6, z0 + 0.4, xb, H, z1 - 0.4, 0x4c7a96, F.CURTAIN, { top: false }); b.boxMM(x, 3.55, z0 - 0.5, xb, 3.95, z1 + 0.5, 0xffffff);
    for (let k = 0; k < NR; k++) { const za = z0 - 3 + (z1 - z0 + 6) * k / NR, zb = z0 - 3 + (z1 - z0 + 6) * (k + 1) / NR, ya = H + Math.sin(k / NR * PI) * rise(x), yb = H + Math.sin((k + 1) / NR * PI) * rise(x), yc = H + Math.sin(k / NR * PI) * rise(xb), ye = H + Math.sin((k + 1) / NR * PI) * rise(xb), sk = k === 4 || k === 5; b.quad([x, yb, zb], [xb, ye, zb], [xb, yc, za], [x, ya, za], sk ? 0x35566c : 0xf6f5f0, sk ? F.CURTAIN : 255); if (k === 0 || k === NR - 1) b.quad([x, ya - 0.35, za], [xb, yc - 0.35, za], [xb, ye - 0.35, zb], [x, yb - 0.35, zb], 0xd9d6ce); }
    for (const [z, s] of [[z0 - 3, -1], [z1 + 3, 1]]) { if (s > 0) b.quad([x, H - 0.4, z], [xb, H - 0.4, z], [xb, H + 0.02, z], [x, H + 0.02, z], 0xffffff); else b.quad([xb, H - 0.4, z], [x, H - 0.4, z], [x, H + 0.02, z], [xb, H + 0.02, z], 0xffffff); }
    for (let q = x + 2.5; q < xb; q += 5) for (const [z, s] of [[z0, -1], [z1, 1]]) { d.boxMM(q - 0.1, 3.9, z + (s > 0 ? -0.1 : -1.4), q + 0.1, H, z + (s > 0 ? 1.4 : 0.1), 0xffffff); }
    for (let q = x + 6; q < xb; q += 12.5) for (const [z, s] of [[z0, -1], [z1, 1]]) d.boxMM(q - 1.6, 0, z + (s > 0 ? 0 : -0.06), q + 1.6, 2.8, z + (s > 0 ? 0.06 : 0), 0x8f979f, F.METAL);
  }
  for (const [x, s] of [[x0, -1], [x1, 1]]) { const b = city.B(x, cz), d = city.D(x, cz); b.boxMM(Math.min(x, x + s * 0.4), 0, z0, Math.max(x, x + s * 0.4), H, z1, 0x4c7a96, F.CURTAIN); d.push(new THREE.Matrix4().makeTranslation(x + s * 0.45, 0, cz).multiply(new THREE.Matrix4().makeRotationY(s * PI / 2))); d.boxMM(-9, 5.2, 0, 9, 8.2, 0.2, 0x14203a); text(d, 'CONCOURSE N', 0, 6, 0.22, textPx('CONCOURSE N', 16, 1.5), 0xffffff, F.EMIT); d.pop();
    for (let k = 0; k < NR; k++) { const za = z0 - 3 + (z1 - z0 + 6) * k / NR, zb = z0 - 3 + (z1 - z0 + 6) * (k + 1) / NR, ya = H + Math.sin(k / NR * PI) * rise(x), yb = H + Math.sin((k + 1) / NR * PI) * rise(x); if (s < 0) b.quad([x, H - 0.4, za], [x, H - 0.4, zb], [x, yb, zb], [x, ya, za], 0xf0efe9); else b.quad([x, H - 0.4, zb], [x, H - 0.4, za], [x, ya, za], [x, yb, zb], 0xf0efe9); } }
  city.collider(x0, z0, x1, z1, H + 4.4, 'building');
  // the big name along the roof line, both sides
  for (const [z, a] of [[z1 + 3.05, 0], [z0 - 3.05, PI]]) for (const x of [-1100, -840]) { const b = city.B(x, z); b.push(new THREE.Matrix4().makeTranslation(x, 0, z).multiply(new THREE.Matrix4().makeRotationY(a))); b.boxMM(-38, H - 1.6, -0.05, 38, H + 0.3, 0.05, 0x14203a); text(b, 'MIAMI INTERNATIONAL · BIENVENIDOS', 0, H - 1.25, 0.08, textPx('MIAMI INTERNATIONAL · BIENVENIDOS', 70, 1.2), 0xffffff, F.EMIT); b.pop(); }
}

// one gate: painted stand, jet bridge with its number, floodlight, the usual clutter. s = +1: on the south side
function stand(city, x, z, s, name, k) {
  const wall = s > 0 ? C.z1 : C.z0, b = city.B(x, wall), d = city.D(x, z), T = new THREE.Matrix4().makeTranslation(x, 0, z).multiply(new THREE.Matrix4().makeRotationY(s > 0 ? PI : 0)); // local: the plane's own frame (+z = nose, to the building)
  for (const q of [b, d]) q.push(T);
  const zw = Math.abs(wall - z);
  uq(d, -0.18, -58, 0.18, 14, Y.mk, YEL); uq(d, -3, 14, 3, 14.5, Y.mk, 0xd94b4b); for (const e of [-1, 1]) { uq(d, e * 21 - 0.15, -20, e * 21 + 0.15, zw - 3, Y.mk, 0xd94b4b); } uq(d, -21, -20.3, 21, -20, Y.mk, 0xd94b4b);
  // the bridge: rotunda at the wall, a tunnel to the front left door, wheels under it
  const ax = 11, az = zw - 1, ex = 2.6, ez = 12.7, L = Math.hypot(ex - ax, ez - az), yaw = Math.atan2(ex - ax, ez - az);
  b.cyl(ax, 0, az, 1.1, 2.6, 12, 0xc9c4ba, F.STONE); b.cyl(ax, 2.6, az, 2.1, 3.3, 14, 0xeceae4); b.cyl(ax, 5.9, az, 2.3, 0.25, 14, 0x20324f);
  b.push(new THREE.Matrix4().makeTranslation((ax + ex) / 2, 0, (az + ez) / 2).multiply(new THREE.Matrix4().makeRotationY(yaw))); b.boxMM(-1.35, 2.85, -L / 2, 1.35, 5.4, L * 0.1, 0xe4e7ea, 255, { bottom: true }); b.boxMM(-1.2, 2.95, L * 0.1, 1.2, 5.25, L / 2 - 1.4, 0xd5d9dd, 255, { bottom: true }); b.boxMM(-1.7, 2.8, L / 2 - 1.6, 1.7, 5.5, L / 2 + 0.2, 0x20324f, 255, { bottom: true });
  for (const e of [-1, 1]) d.boxMM(e * 1.36 - 0.02, 3.7, -L / 2 + 1, e * 1.36 + 0.02, 4.7, L * 0.1 - 0.4, 0x35566c, F.EMIT); d.boxMM(-1.3, 0, L * 0.28, -0.9, 2.9, L * 0.28 + 0.4, 0x8a8f96, F.METAL); d.boxMM(0.9, 0, L * 0.28, 1.3, 2.9, L * 0.28 + 0.4, 0x8a8f96, F.METAL); d.boxMM(-1.8, 0, L * 0.28 - 0.5, 1.8, 0.7, L * 0.28 + 0.9, 0xf2b51d); b.pop();
  // number box on the wall, a light mast, carts, cones, a fuel pit
  d.push(new THREE.Matrix4().makeTranslation(0, 0, zw - 0.1).multiply(new THREE.Matrix4().makeRotationY(PI))); d.boxMM(-1.7, 5.1, 0, 1.7, 7.5, 0.4, 0xffd23f, F.EMIT); text(d, name, 0, 5.75, 0.42, textPx(name, 2.7, 1.2), 0x16181c, 255); d.pop();
  if (k % 2 === 0) { b.cyl(24, 0, zw - 2.5, 0.22, 17, 8, 0x8a8f96, F.METAL, 'y', 0.12); d.boxMM(22.6, 17, zw - 3, 25.4, 17.7, zw - 2.4, 0xfff6d8, F.EMIT); }
  if (!city.plain) { const cx = -8 - (k % 3) * 2, cz = 6 + (k % 2) * 3; for (let i = 0; i < 3; i++) { const q = cz - i * 3.4; d.boxMM(cx - 0.8, 0.35, q - 1.3, cx + 0.8, 0.5, q + 1.3, 0x6f767d); for (const e of [-0.75, 0.7]) for (const w of [-1, 1]) d.cyl(cx + e, 0.2, q + w, 0.2, 0.08, 8, 0x17181c, F.RUBBER, 'x'); for (let j = 0; j < 4; j++) d.boxMM(cx - 0.7 + (j % 2) * 0.7, 0.5, q - 1.1 + (j >> 1) * 1.1, cx - 0.1 + (j % 2) * 0.7, 0.9 + ((i + j) % 3) * 0.12, q - 0.2 + (j >> 1) * 1.1, [0x23344d, 0xc4232b, 0x2f6b3f, 0x8a5c3c, 0x5a4a7a][(i * 2 + j + k) % 5]); }
    d.boxMM(cx - 0.8, 0.3, cz + 2.2, cx + 0.8, 1.0, cz + 4.8, 0xffffff); d.boxMM(cx - 0.75, 1.0, cz + 2.4, cx + 0.75, 1.7, cz + 3.4, 0x20324f); for (const [ox, oz] of [[17.6, -6], [-17.6, -6], [0, 19.4], [0, -21.6]]) { d.cyl(ox, 0.04, oz, 0.22, 0.6, 8, 0xff6a1a, 255, 'y', 0.05); d.boxMM(ox - 0.28, 0, oz - 0.28, ox + 0.28, 0.05, oz + 0.28, 0x17181c); } }
  for (const q of [b, d]) q.pop();
  const w = (lx, lz) => (s > 0 ? [x - lx, z - lz] : [x + lx, z + lz]), [rx, rz] = w(ax, az); city.collider(rx - 2.1, rz - 2.1, rx + 2.1, rz + 2.1, 6, 'building');
}

// the cargo terminal: a long shed with dock doors, a glass corner, and the staff door nobody watches
function cargo(city) {
  const Q = N.cargo, cx = (Q.x0 + Q.x1) / 2, cz = (Q.z0 + Q.z1) / 2, b = city.B(cx, cz), d = city.D(cx, cz), H = 14, W = Q.x1 - Q.x0;
  b.boxMM(Q.x0, 0, Q.z0, Q.x1, H, Q.z1, 0xe6e3dc, F.STUCCO, { topCol: 0xb9b6ae, topFlag: F.ROOF }); b.boxMM(Q.x0 - 0.1, 10.4, Q.z0 - 0.1, Q.x1 + 0.1, 12, Q.z1 + 0.1, 0x20324f, 255, { top: false }); b.boxMM(Q.x0 - 0.12, 9.9, Q.z0 - 0.12, Q.x1 + 0.12, 10.3, Q.z1 + 0.12, 0xff7b1a, 255, { top: false });
  city.collider(Q.x0, Q.z0, Q.x1, Q.z1, H, 'building');
  for (const [z, a] of [[Q.z1, 0], [Q.z0, PI]]) { b.push(new THREE.Matrix4().makeTranslation(cx, 0, z).multiply(new THREE.Matrix4().makeRotationY(a))); text(b, 'MIA CARGO', 0, 10.7, 0.16, textPx('MIA CARGO', 60, 1.1), 0xffffff, F.EMIT); b.pop();
    for (let k = 0; k < 11; k++) { const x = Q.x0 + 12 + k * (W - 24) / 10; if (a === 0 && Math.abs(x - Q.door[0]) < 6) continue; d.push(new THREE.Matrix4().makeTranslation(x, 0, z).multiply(new THREE.Matrix4().makeRotationY(a))); d.boxMM(-3, 0, 0, 3, 5, 0.12, 0xb7bcc1, F.METAL); for (let y = 0.5; y < 5; y += 0.5) d.boxMM(-3, y, 0.12, 3, y + 0.06, 0.16, 0x8a9098); d.boxMM(-3.3, 0, 0, -3, 5.3, 0.3, YEL); d.boxMM(3, 0, 0, 3.3, 5.3, 0.3, YEL); K.word(d, String(k + 1), 0, 5.7, 0.05, 1.4, 1.1, 0x20324f, false); d.boxMM(-1, 6.9, 0, 1, 7.1, 0.7, 0xfff2cc, F.EMIT); d.pop(); } }
  const [sx, sz] = Q.door; d.push(new THREE.Matrix4().makeTranslation(sx, 0, Q.z1)); d.boxMM(-1.4, 0, 0, 1.4, 3.1, 0.1, 0x3a4450); d.boxMM(-0.62, 0, 0.1, 0.62, 2.3, 0.16, 0x6f7a86, F.METAL); d.boxMM(0.34, 1, 0.16, 0.46, 1.1, 0.22, 0xe8e8ea, F.METAL); d.boxMM(0.9, 1.15, 0.1, 1.15, 1.5, 0.16, 0x16181c); d.boxMM(0.96, 1.36, 0.16, 1.09, 1.44, 0.17, 0xff3030, F.EMIT); K.word(d, 'STAFF ONLY · 7', 0, 2.6, 0.12, 2.2, 0.3, 0xffffff); d.boxMM(-1.6, 3.2, 0, 1.6, 3.3, 1.3, 0x20324f); d.boxMM(-1, 3.14, 0.4, 1, 3.2, 0.9, 0xfff2cc, F.EMIT, { bottom: true }); d.pop(); void sz;
  // the stand in front of it, containers and pallets on the apron
  const [px, pz] = Q.stand; uq(d, px - 9, pz - 11, px + 9, pz - 10.7, Y.mk, YEL); uq(d, px - 9, pz + 10.7, px + 9, pz + 11, Y.mk, YEL); uq(d, px - 9.15, pz - 11, px - 8.85, pz + 11, Y.mk, YEL); uq(d, px + 8.85, pz - 11, px + 9.15, pz + 11, Y.mk, YEL); flat(city, 'C4', px, pz, 0.9, 0, YEL);
  const col = [0xd62828, 0x1d6fd8, 0xff7b1a, 0x2bb24c, 0xe8e4dc, 0x6b2d8a]; for (let k = 0; k < 16; k++) { const x = -1600 + (k % 8) * 6.4, z = -1885 - (k >> 3) * 9, h = 1 + hash(k, 5) % 2; for (let j = 0; j < h; j++) b.boxMM(x, j * 2.5, z, x + 5.8, j * 2.5 + 2.42, z + 2.4, col[(k + j * 2) % 6], F.METAL); city.collider(x, z, x + 5.8, z + 2.4, h * 2.5, 'wall'); }
  for (let k = 0; k < 6; k++) { const x = -1440 + k * 6; K.pallet(d, x, -1792, 0.1 * (k % 3), k % 4); }
}

function tallTower(city, x, z) {
  const b = city.B(x, z), d = city.D(x, z), H = 74;
  b.boxMM(x - 15, 0, z - 11, x + 15, 8, z + 11, 0x4c7a96, F.CURTAIN); b.boxMM(x - 16, 8, z - 12, x + 16, 9, z + 12, 0xf4f3ee); city.collider(x - 15, z - 11, x + 15, z + 11, 9, 'building');
  // a slim stem that flares like a palm, with fins
  const rings = [[8, 5.2], [22, 3.9], [44, 3.5], [58, 4.2], [66, 6.6]]; for (let i = 0; i < 4; i++) b.cyl(x, rings[i][0], z, rings[i][1], rings[i + 1][0] - rings[i][0], 20, 0xf4f3ee, F.STUCCO, 'y', rings[i + 1][1]);
  for (let k = 0; k < 10; k++) { const a = k / 10 * PI * 2; for (let i = 0; i < 4; i++) { const [y0, r0] = rings[i], [y1, r1] = rings[i + 1], P = (r, y) => [x + Math.cos(a) * r, y, z + Math.sin(a) * r]; const Z4 = [P(r0, y0), P(r0 + 0.7, y0), P(r1 + 0.7, y1), P(r1, y1)]; b.quad(...Z4, 0x3fc6d6); b.quad(...Z4.slice().reverse(), 0x3fc6d6); } }
  b.cyl(x, 66, z, 6.6, 1.2, 24, 0xffffff, 255, 'y', 8.2); b.cyl(x, 67.2, z, 8.0, 5, 24, 0x28485c, F.CURTAIN, 'y', 9.2); b.cyl(x, 72.2, z, 9.8, 0.9, 24, 0xffffff); b.cyl(x, 73.1, z, 7, 2.6, 24, 0xf4f3ee, 255, 'y', 5); d.cyl(x, 72.0, z, 9.7, 0.2, 24, 0x3fe0ff, F.EMIT);
  d.cyl(x, 75.7, z, 0.14, 12, 6, 0xc9ced4, F.METAL); d.box(x, 87.6, z, 0.6, 0.6, 0.6, 0xff2020, F.EMIT); d.cyl(x + 2.6, 75.7, z, 1.7, 0.4, 14, 0xffffff, 255, 'y', 0.3); d.boxMM(x - 4, 76.2, z - 0.3, x - 1, 77.6, z + 0.3, 0xe8542f);
  city.collider(x - 5, z - 5, x + 5, z + 5, 66, 'building'); city.collider(x - 9, z - 9, x + 9, z + 9, H, 'building', 66);
  b.push(new THREE.Matrix4().makeTranslation(x, 0, z + 11.1)); text(b, 'MIA TOWER', 0, 5.6, 0.1, textPx('MIA TOWER', 18, 1.5), 0xffffff, F.EMIT); b.pop();
}
function fire(city, x, z) {
  const b = city.B(x, z), d = city.D(x, z); b.boxMM(x - 22, 0, z - 10, x + 22, 7, z + 10, 0xc4382f, F.BRICK, { topCol: 0xb9b6ae, topFlag: F.ROOF }); b.boxMM(x - 22.3, 7, z - 10.3, x + 22.3, 7.8, z + 10.3, 0xf4f3ee); b.boxMM(x + 14, 7, z - 6, x + 20, 13, z, 0xc4382f, F.BRICK); city.collider(x - 22, z - 10, x + 22, z + 10, 8, 'building');
  for (let k = 0; k < 5; k++) { const q = x - 16.5 + k * 7; d.boxMM(q - 2.8, 0, z + 10, q + 2.8, 5, z + 10.1, 0xe8e6e0, F.METAL); for (let y = 1; y < 5; y++) d.boxMM(q - 2.8, y, z + 10.1, q + 2.8, y + 0.06, z + 10.14, 0x9aa0a6); d.boxMM(q - 2.4, 3.2, z + 10.12, q + 2.4, 3.9, z + 10.16, 0x28485c, F.EMIT); }
  d.push(new THREE.Matrix4().makeTranslation(x, 0, z + 10.1)); K.word(d, 'MIA FIRE RESCUE · STATION 7', 0, 5.7, 0.06, 26, 1, 0xffffff); d.pop(); city.groundRect(x - 24, z + 9, x + 24, z + 45, Y.ap, 0xa09d96);
  for (const k of [-1, 1]) { const q = x + k * 7; b.push(new THREE.Matrix4().makeTranslation(q, 0, z + 20)); FN.rbox(b, -1.45, 0.7, -5, 1.45, 3.3, 3.4, 0.12, 0xd8f23a); FN.rbox(b, -1.45, 0.7, 3.5, 1.45, 3.5, 5.4, 0.2, 0xd8f23a); b.boxMM(-1.3, 1.9, 5.36, 1.3, 3.2, 5.44, 0x1b2633); b.boxMM(-1.46, 1.5, -4.8, 1.46, 1.9, 5.2, 0xffffff); b.cyl(0, 3.4, 4.2, 0.14, 2.4, 10, 0xc4232b, F.METAL, 'z'); for (const e of [-1.35, 1]) for (const w of [-3.6, -2, 3.9]) b.cyl(e, 0.65, w, 0.65, 0.36, 16, 0x17181c, F.RUBBER, 'x'); b.boxMM(-0.9, 3.5, 3.9, 0.9, 3.66, 4.2, 0x3a6bff, F.EMIT); b.pop(); city.collider(q - 1.5, z + 15, q + 1.5, z + 25.4, 3.5, 'wall'); }
}

// the Central Terminal's new face: a sweeping canopy over the drop-off on tree columns, sunset fins, the big letters
export function terminalFlair(city, T, TH) {
  const n = 26, hw = (T.x1 - T.x0) / 2, cx = (T.x0 + T.x1) / 2, edge = (x) => 21 - 5 * Math.pow(Math.abs(x - cx) / hw, 2), yo = (x) => 17.5 + 2.5 * Math.cos((x - cx) / hw * PI * 1.5);
  for (let i = 0; i < n; i++) {
    const xa = T.x0 + (T.x1 - T.x0) * i / n, xb = T.x0 + (T.x1 - T.x0) * (i + 1) / n, b = city.B((xa + xb) / 2, T.z1), d = city.D((xa + xb) / 2, T.z1), z0 = T.z1 + 2.5, y0 = TH + 0.4;
    for (let k = 0; k < 4; k++) { const f = k / 4, g = (k + 1) / 4, P = (x, q) => [x, y0 + (yo(x) - y0) * Math.pow(q, 1.5), z0 + edge(x) * q]; const a = P(xa, f), c = P(xb, f), e = P(xb, g), h = P(xa, g), dn = (v) => [v[0], v[1] - 0.45, v[2]]; b.quad(a, h, e, c, 0xf8f7f2); b.quad(dn(a), dn(c), dn(e), dn(h), 0xf0e6d8); if (k === 3) b.quad(dn(h), dn(e), e, h, 0xffffff); if (k > 0 && i % 2 === 0) { const y = (dn(a)[1] + dn(e)[1]) / 2 - 0.05; d.boxMM(xa + 2, y, (a[2] + e[2]) / 2 - 0.12, xb - 2, y + 0.05, (a[2] + e[2]) / 2 + 0.12, 0xfff2d8, F.EMIT, { bottom: true }); } }
    if (i % 3 === 1) { const x = xa, z = T.z1 + 6.6; b.cyl(x, 0, z, 0.42, 7.5, 14, 0xffffff, 255, 'y', 0.32); for (const [ox, oz] of [[-7, -2], [7, -2], [-6, 6.5], [6, 6.5], [0, 9]]) { const X = x + ox, Z = z + oz, q = (Z - z0) / edge(X), y = y0 + (yo(X) - y0) * Math.pow(clamp(q, 0, 1), 1.5) - 0.5; limb(b, [x, 7.3, z], [X, y, Z], 0.24, 0xffffff); } city.collider(x - 0.45, z - 0.45, x + 0.45, z + 0.45, 8, 'pole'); }
  }
  // fins that go from gold to pink to violet along the glass
  for (let x = T.x0 + 1.5, k = 0; x < T.x1; x += 3, k++) { const f = k * 3 / (T.x1 - T.x0), c = f < 0.5 ? mix(0xffb02e, 0xff4f8a, f * 2) : mix(0xff4f8a, 0x6a4de0, f * 2 - 1); city.D(x, T.z1).boxMM(x - 0.07, 6.2, T.z1 + 0.3, x + 0.07, TH - 2, T.z1 + 1.1 + 0.5 * Math.sin(k * 0.35), c); }
  // the letters on the roof
  { const b = city.B(cx, T.z1), y = TH + 3.6; b.push(new THREE.Matrix4().makeTranslation(cx, 0, T.z1 - 22)); text(b, 'MIA', 0, y, 0.4, 2.1, 0xff4f8a, F.EMIT); text(b, 'MIA', 0.35, y - 0.35, 0, 2.1, 0xffffff, 255); for (let x = -17; x <= 17; x += 4.8) b.boxMM(x - 0.12, TH + 2, -0.9, x + 0.12, y + 9, -0.7, 0x8a8f96, F.METAL); b.pop(); b.push(new THREE.Matrix4().makeTranslation(cx, 0, T.z1 - 24).multiply(new THREE.Matrix4().makeRotationY(PI))); text(b, 'MIA', 0, y, 0.4, 2.1, 0xff4f8a, F.EMIT); b.pop(); }
  // inside: a flock of paper planes over the hall, digital palms, bag carousels, a compass in the floor
  const d = city.D(cx, (T.z0 + T.z1) / 2), hz = T.z1 - 13;
  for (let k = 0; k < 90; k++) { const a = k * 0.41, r = 5 + k * 0.62, x = cx + Math.cos(a) * r * 1.5, z = hz + Math.sin(a) * r * 0.16, y = 9 + Math.sin(k * 0.3) * 2.2, h = a + PI / 2, c = mix(0xffb02e, k < 45 ? 0xff4f8a : 0x3fc6d6, (k % 45) / 45), F2 = (f, s, u) => [x + Math.sin(h) * f + Math.cos(h) * s, y + u, z + Math.cos(h) * f - Math.sin(h) * s]; const nose = F2(0.7, 0, 0), l = F2(-0.5, 0.45, 0.12), rr = F2(-0.5, -0.45, 0.12), m = F2(-0.5, 0, -0.12); for (const t of [[nose, l, m], [nose, m, rr]]) { d.tri(...t, c); d.tri(t[0], t[2], t[1], shade(c, 0.85)); } }
  for (const x of [cx - 100, cx - 20, cx + 20, cx + 100]) { d.cyl(x, 0, T.z1 - 30, 0.9, 0.5, 20, 0xf4f1ea, F.STONE); d.cyl(x, 0.5, T.z1 - 30, 0.32, 6, 16, 0x3fc6d6, F.EMIT, 'y', 0.24); for (let k = 0; k < 9; k++) { const a = k / 9 * PI * 2; limb(d, [x, 6.4, T.z1 - 30], [x + Math.cos(a) * 1.9, 7.5, T.z1 - 30 + Math.sin(a) * 1.9], 0.09, 0x2bd48a, F.EMIT); limb(d, [x + Math.cos(a) * 1.9, 7.5, T.z1 - 30 + Math.sin(a) * 1.9], [x + Math.cos(a) * 3.1, 6.3, T.z1 - 30 + Math.sin(a) * 3.1], 0.07, 0x2bd48a, F.EMIT); } city.collider(x - 0.9, T.z1 - 30.9, x + 0.9, T.z1 - 29.1, 6, 'pole'); }
  for (const x of [T.x0 + 14, T.x1 - 14]) { const z = T.z1 - 20; FN.rbox(d, x - 3, 0, z - 9, x + 3, 0.45, z + 9, 0.2, 0x2b2f36); FN.rbox(d, x - 2, 0.4, z - 8, x + 2, 1.3, z + 8, 0.2, 0xd9dde2, F.METAL); for (let k = 0; k < 11; k++) { const e = k % 2 ? 1 : -1; d.boxMM(x + e * 2.5 - 0.35, 0.45, z - 8 + k * 1.5, x + e * 2.5 + 0.35, 0.8 + (k % 3) * 0.15, z - 7.1 + k * 1.5, [0x23344d, 0xc4232b, 0x2f6b3f, 0x8a5c3c, 0xffbf3c][k % 5]); } d.boxMM(x - 1.6, 4, z - 0.1, x + 1.6, 5, z + 0.1, 0xffd23f, F.EMIT); for (const [zz, a] of [[z + 0.11, 0], [z - 0.11, PI]]) { d.push(new THREE.Matrix4().makeTranslation(x, 0, zz).multiply(new THREE.Matrix4().makeRotationY(a))); text(d, 'BAGS', 0, 4.3, 0.01, 0.12, 0x16181c, 255); d.pop(); } city.collider(x - 3, z - 9, x + 3, z + 9, 1.2, 'wall'); }
  for (let k = 0; k < 8; k++) { const a = k * PI / 4, r = k % 2 ? 2.2 : 4; d.tri([cx, 0.05, hz - 2], [cx + Math.sin(a - 0.22) * r * 0.4, 0.05, hz - 2 + Math.cos(a - 0.22) * r * 0.4], [cx + Math.sin(a) * r, 0.05, hz - 2 + Math.cos(a) * r], k % 2 ? 0xffb02e : 0xff4f8a); d.tri([cx, 0.05, hz - 2], [cx + Math.sin(a) * r, 0.05, hz - 2 + Math.cos(a) * r], [cx + Math.sin(a + 0.22) * r * 0.4, 0.05, hz - 2 + Math.cos(a + 0.22) * r * 0.4], k % 2 ? 0xd98a1e : 0xc23468); }
}
const mix = (a, b, k) => { const q = (s) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * k); return (q(16) << 16) | (q(8) << 8) | q(0); };
function limb(b, a, c, r, col, flag = 255) { const y = new THREE.Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2]), L = y.length(); y.multiplyScalar(1 / L); const x = new THREE.Vector3(Math.abs(y.z) > 0.9 ? 1 : 0, 0, Math.abs(y.z) > 0.9 ? 0 : 1).cross(y).normalize(), z = new THREE.Vector3().crossVectors(x, y); b.push(new THREE.Matrix4().makeBasis(x, y, z).setPosition(a[0], a[1], a[2])); b.cyl(0, 0, 0, r, L, 8, col, flag); b.pop(); }

// =================================================================== live traffic
const FLN = 16, GAP = 37.5, PER = FLN * GAP, OUT = GAP * 10 + 19; // an arrival every 37.5 s; each one leaves OUT s after its landing
const TD = -1480, V0 = 70;                                        // where they touch down on 10/28, and how fast
// a path: points [x, y, z, speed], corners rounded, turned into samples every few metres with the time at each
function path(pts, r = 24) {
  const S = [], add = (x, y, z, v) => S.push([x, y, z, v]);
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i]; if (!i || i === pts.length - 1) { add(...p); continue; }
    const a = pts[i - 1], c = pts[i + 1], la = Math.hypot(a[0] - p[0], a[2] - p[2]), lc = Math.hypot(c[0] - p[0], c[2] - p[2]), q = Math.min(p[4] || r, la * 0.48, lc * 0.48), A1 = p.slice(0, 4).map((v, k) => v + (a[k] - v) * q / (la || 1)), C1 = p.slice(0, 4).map((v, k) => v + (c[k] - v) * q / (lc || 1));
    for (let k = 0; k <= 10; k++) { const t = k / 10, m = 1 - t; add(...[0, 1, 2, 3].map((j) => A1[j] * m * m + 2 * p[j] * m * t + C1[j] * t * t)); }
  }
  let t = 0; const T = [0]; for (let i = 1; i < S.length; i++) { t += Math.hypot(S[i][0] - S[i - 1][0], S[i][1] - S[i - 1][1], S[i][2] - S[i - 1][2]) / Math.max(1, (S[i][3] + S[i - 1][3]) / 2); T.push(t); }
  return { S, T, len: t };
}
function sample(P, t, o) { // position + the direction of travel
  const { S, T } = P; t = clamp(t, 0, P.len); let i = P.i || 1; if (T[i - 1] > t) i = 1; while (i < T.length - 1 && T[i] < t) i++; P.i = i; const a = S[i - 1], b = S[i], k = (t - T[i - 1]) / Math.max(1e-4, T[i] - T[i - 1]);
  o.x = a[0] + (b[0] - a[0]) * k; o.y = a[1] + (b[1] - a[1]) * k; o.z = a[2] + (b[2] - a[2]) * k; const dx = b[0] - a[0], dz = b[2] - a[2], h = Math.hypot(dx, dz); if (h > 0.01) { o.yaw = Math.atan2(dx, dz); o.slope = Math.atan2(b[1] - a[1], h); } return o;
}
const _o = {}, _p = {}, _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();

export class Traffic {
  constructor(scene) {
    this.scene = scene; const gy = Y.ap, gates = []; for (let k = 0; k < N.gates; k++) gates.push([k, -1], [k, 1]);
    // which gates the sixteen use (spread out), the rest have somebody parked in them
    const used = [...Array(FLN)].map((_, i) => (i * 5 + 2) % gates.length); this.f = used.map((g, i) => this.route(gates[g], i, gy));
    this.parked = gates.map((g, i) => [g, i]).filter(([, i]) => !used.includes(i) && i % 7 !== 3).map(([[k, s], i]) => ({ x: gateX(k), z: s < 0 ? N.standN : N.standS, yaw: s < 0 ? 0 : PI, c: LIV[(i * 5) % LIV.length] }));
    GATE_X.forEach((x, i) => { if (i !== 5) this.parked.push({ x, z: -1092, yaw: 0, c: LIV[(i * 2 + 1) % LIV.length] }); });
    for (const [x, z, yaw, c] of [[-1390, -1760, 0.0, 0xf2b51d], [-1560, -1925, PI / 2, 0xd62828], [-1450, -1950, PI / 2, 0xf2b51d]]) this.parked.push({ x, z, yaw, c });
    for (const p of this.parked) this.block(p.x, p.z, p.yaw);
    for (const f of this.f) f.col = this.block(f.gx, f.gz, f.gyaw);
    const n = this.f.length + this.parked.length; this.m = new THREE.InstancedMesh(planeWhole('airliner'), MAT.inst, n); this.m.setColorAt(0, _c.setHex(0xffffff)); this.m.frustumCulled = false; this.m.count = 0; this.m.castShadow = true; this.m.receiveShadow = true; scene.add(this.m);
    this.carts(); this.high(); this.near = [];
  }
  // the hull and the engines of a plane standing here
  block(x, z, yaw) { const s = Math.abs(Math.sin(yaw)) > 0.7; const h = s ? [19, 2] : [2, 19], w = s ? [3, 7.5] : [7.5, 3]; return [G.city.collider(x - h[0], z - h[1], x + h[0], z + h[1], 5.7, 'building', 1.3), G.city.collider(x - w[0], z - w[1], x + w[0], z + w[1], 3, 'building', -1)]; }
  route([k, s], i, gy) {
    const gx = gateX(k), gz = s < 0 ? N.standN : N.standS, R = N.runway.z, rz = 0.11, inL = s < 0 ? N.laneNin : N.laneSin, outL = s < 0 ? N.laneN : N.laneS, tn = (N.twyN.z0 + N.twyN.z1) / 2, ts = (N.twyS.z0 + N.twyS.z1) / 2;
    // in from the south-west over the Glades, round onto final, down, off at the far end, back along the north taxiway
    const air = path([[-2050, 560, 3300, 125], [-2500, 380, 700, 118, 300], [-3350, 230, -900, 105, 500], [-3300, 106, R - 40, 84, 560], [-2500, 53, R, 74, 200], [TD - 60, 2.2, R, V0, 40], [TD, rz, R, V0]], 200);
    const gnd = path([[TD, rz, R, V0], [TD + 60, rz, R, 66], [-800, rz, R, 26], [-440, rz, R, 13, 40], [-440, 0.09, tn, 11], [N.in, 0.09, tn, 11], [N.in, gy, inL, 10], [gx, gy, inL, 8], [gx, gy, gz + s * 30, 5], [gx, gy, gz + s * 8, 2.6], [gx, gy, gz, 0.8]], 26);
    // pushed back onto the lane, nose to the west; then round to 08 and away over the bay
    const push = path([[gx, gy, gz, 0.6], [gx, gy, gz + s * 12, 3], [gx, gy, outL, 3.2, 30], [gx + 38, gy, outL, 0.8]], 30);
    const taxi = path([[gx + 38, gy, outL, 1], [gx + 10, gy, outL, 7], [gx - 20, gy, outL, 11], [N.out, gy, outL, 10], [N.out, 0.09, ts, 10], [-1640, 0.09, ts, 10], [-1640, 0.09, -1560, 8, 20], [-1590, rz, -1560, 6]], 24);
    const off = path([[-1590, rz, -1560, 4], [-1540, rz, -1560, 26], [-1400, rz, -1560, 46], [-1100, rz, -1560, 68], [-760, rz, -1560, 82, 60], [-520, 16, -1560, 88, 120], [-60, 82, -1560, 96, 60], [520, 172, -1480, 108, 420], [760, 300, -200, 118, 600], [420, 420, 1300, 128, 500], [300, 620, 4300, 140]], 200);
    const land = i * GAP, up = OUT, push0 = up - 6 - taxi.len - push.len - 3;
    return { i, gx, gz, gyaw: s < 0 ? 0 : PI, s, air, gnd, push, taxi, off, land, up, push0, c: LIV[i % LIV.length], bank: 0, yaw: 0, on: false, gyT: 0 };
  }
  clock() { return Date.now() / 1000; }
  // where flight f is, u seconds after its landing
  at(f, u, o) {
    o.pitch = 0; o.air = false; o.show = true; o.gate = false; o.back = false;
    if (u < 0) { if (u < -f.air.len) { o.show = false; return o; } sample(f.air, f.air.len + u, o); o.air = true; o.pitch = 0.05 + 0.07 * clamp(1 + u / 4, 0, 1); return o; }
    if (u < f.gnd.len) { sample(f.gnd, u, o); o.pitch = 0.12 * clamp(1 - u / 3.5, 0, 1); return o; }
    if (u < f.push0) { o.x = f.gx; o.y = Y.ap; o.z = f.gz; o.yaw = f.gyaw; o.gate = true; return o; }
    let w = u - f.push0; if (w < f.push.len) { sample(f.push, w, o); o.yaw += PI; o.back = true; return o; }
    w -= f.push.len + 3; if (w < 0) { sample(f.push, f.push.len, o); o.yaw += PI; return o; }
    if (w < f.taxi.len) { sample(f.taxi, w, o); return o; }
    w = u - f.up; if (w < 0) { sample(f.taxi, f.taxi.len, o); return o; }
    if (w < f.off.len) { sample(f.off, w, o); o.air = o.y > 1; o.pitch = clamp((o.x + 860) / 100, 0, 1) * (o.air ? 0.14 : 0.1); if (o.x > 200) o.pitch = 0.08; return o; }
    o.show = false; return o;
  }
  update(dt) {
    const cam = G.camera.position, t = this.clock(), D = G.R.q.draw, away = G.player.interior || cam.x > 4500; this.m.visible = this.cm.visible = !away; this.hm.visible = !away; if (away) return;
    let n = 0; this.near.length = 0; const put = (x, y, z, yaw, pitch, bank, c, air) => {
      let dx = x - cam.x, dy = y - cam.y, dz = z - cam.z, d = Math.hypot(dx, dy, dz), s = 1; if (!air && d > D * 1.05 + 30) return;
      const lim = D * 0.62; if (air && d > lim) { const e = lim + (d - lim) * 0.05; s = e / d; x = cam.x + dx * s; y = cam.y + dy * s; z = cam.z + dz * s; } // far ones are drawn nearer and smaller: they look the same and don't drown in the haze
      _m.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(-pitch, yaw, bank)), _s.set(s, s, s)); this.m.setMatrixAt(n, _m); this.m.setColorAt(n, _c.setHex(c)); n++; };
    for (const p of this.parked) put(p.x, Y.ap, p.z, p.yaw, 0, 0, p.c, false);
    for (const f of this.f) {
      let u = (t - f.land) % PER; if (u > PER - f.air.len - 2) u -= PER; const o = this.at(f, u, _o); for (const q of f.col) q.on = o.gate; f.on = o.show; if (!o.show) continue;
      const w = this.at(f, u + 0.6, _p), rate = w.show && !o.back ? angDiff(w.yaw, o.yaw) / 0.6 : 0; f.bank += (clamp(o.air ? -rate * 5 : 0, -0.5, 0.5) - f.bank) * Math.min(1, dt * 2); f.x = o.x; f.y = o.y; f.z = o.z; f.yaw = o.yaw; f.gate = o.gate; f.air2 = o.air;
      put(o.x, o.y, o.z, o.yaw, o.pitch, f.bank, f.c, o.air); if (!o.gate && !o.air) this.near.push(f);
    }
    this.m.count = n; this.m.instanceMatrix.needsUpdate = true; this.m.instanceColor.needsUpdate = true; this.shove(); this.moveCarts(t, D); this.moveHigh(t, D);
  }
  // you can't walk or drive through one that's moving: it pushes you aside
  shove() {
    const c = G.player.char, v = c.vehicle, q = v || c; if (q.y > 6) return;
    for (const f of this.near) { const dx = q.x - f.x, dz = q.z - f.z; if (dx * dx + dz * dz > 900) continue; const s = Math.sin(f.yaw), k = Math.cos(f.yaw), lx = dx * k - dz * s, lz = dx * s + dz * k, r = v ? 2.2 + v.def.wid / 2 : 2.4; if (Math.abs(lx) > r || Math.abs(lz) > 19 + (v ? 2 : 0)) continue;
      const e = (lx < 0 ? -1 : 1) * (r - Math.abs(lx) + 0.05); q.x += e * k; q.z -= e * s; if (v && v.shove && v.kind === 'plane') v.shove(e * k * 2, -e * s * 2, 0.8); }
  }
  // baggage trains going round the aprons
  carts() {
    const b = new GeoBuilder(); FN.rbox(b, -0.75, 0.3, -1.3, 0.75, 1.0, 1.3, 0.1, 0xffffff, F.PAINT); b.boxMM(-0.7, 1.0, -0.4, 0.7, 1.12, 0.3, 0x1b1d22); b.boxMM(-0.06, 1.0, 0.45, 0.06, 1.45, 0.55, 0x2a2d33); FN.rbox(b, -0.24, 1.1, -0.3, 0.24, 1.7, 0.0, 0.08, 0xe8f23a); b.sphere(0, 1.86, -0.12, 0.13, 0.16, 0.14, 10, 8, 0x8a5a3a); b.boxMM(-0.16, 1.92, -0.28, 0.16, 2.04, 0.06, 0x20324f); b.boxMM(-0.7, 0.55, 1.28, -0.4, 0.75, 1.33, 0xfff6d8, F.EMIT); b.boxMM(0.4, 0.55, 1.28, 0.7, 0.75, 1.33, 0xfff6d8, F.EMIT);
    for (const e of [-0.72, 0.52]) for (const w of [-0.85, 0.85]) b.cyl(e, 0.3, w, 0.3, 0.2, 12, 0x17181c, F.RUBBER, 'x');
    const c = new GeoBuilder(); c.boxMM(-0.85, 0.42, -1.4, 0.85, 0.56, 1.4, 0x6f767d); c.boxMM(-0.05, 0.42, 1.4, 0.05, 0.5, 2.1, 0x3a3f46); c.boxMM(-0.85, 0.56, -1.4, 0.85, 1.7, -1.32, 0x8a9096); c.boxMM(-0.85, 1.7, -1.4, 0.85, 1.78, 1.4, 0xf2b51d); for (let k = 0; k < 8; k++) c.boxMM(-0.78 + (k % 2) * 0.8, 0.56 + (k >> 2) * 0.36, -1.2 + ((k >> 1) % 2) * 1.25, -0.05 + (k % 2) * 0.8, 0.88 + (k >> 2) * 0.36, -0.1 + ((k >> 1) % 2) * 1.25, [0x23344d, 0xc4232b, 0x2f6b3f, 0x8a5c3c, 0x5a4a7a, 0xffbf3c][k % 6]); for (const e of [-0.8, 0.64]) for (const w of [-0.95, 0.95]) c.cyl(e, 0.2, w, 0.2, 0.16, 10, 0x17181c, F.RUBBER, 'x');
    this.tr = [[-1290, -612, -1852, -1798, 6], [-1295, -606, -1856, -1794, 5], [-895, -525, -1078, -1069, 4]].map(([x0, x1, z0, z1, n]) => { const P = path([[x0, Y.ap, z1, 6], [x1, Y.ap, z1, 6], [x1, Y.ap, z0, 6], [x0, Y.ap, z0, 6], [x0, Y.ap, z1, 6]], 3); return { P, n }; }); const N2 = this.tr.reduce((s, r) => s + r.n, 0);
    this.tug = new THREE.InstancedMesh(b.build(), MAT.inst, N2); this.cart = new THREE.InstancedMesh(c.build(), MAT.inst, N2 * 3); this.cm = new THREE.Group(); for (const m of [this.tug, this.cart]) { m.frustumCulled = false; m.castShadow = true; m.count = 0; m.setColorAt(0, _c.setHex(0xffffff)); this.cm.add(m); } for (let i = 0; i < N2; i++) this.tug.setColorAt(i, _c.setHex([0xffffff, 0xf2b51d, 0x3fc6d6][i % 3])); this.scene.add(this.cm);
  }
  moveCarts(t, D) {
    const cam = G.camera.position; let a = 0, b = 0; const put = (m, i) => { _m.compose(_v.set(_o.x, _o.y, _o.z), _q.setFromEuler(_e.set(0, _o.yaw, 0)), _s.set(1, 1, 1)); m.setMatrixAt(i, _m); };
    for (const { P, n } of this.tr) for (let k = 0; k < n; k++) { const u = (t + k * P.len / n) % P.len; sample(P, u, _o); if ((_o.x - cam.x) ** 2 + (_o.z - cam.z) ** 2 > Math.min(D, 420) ** 2) continue; put(this.tug, a++); for (let j = 1; j < 4; j++) { P.i = 1; sample(P, (u - 0.55 - j * 0.56 + P.len) % P.len, _o); put(this.cart, b++); } P.i = 1; }
    this.tug.count = a; this.cart.count = b; this.tug.instanceMatrix.needsUpdate = this.cart.instanceMatrix.needsUpdate = true;
  }
  // airliners passing eight kilometres up, dragging their trails across the sky
  high() {
    this.hm = new THREE.Group(); this.hj = []; const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-PI / 2); g.translate(0, 0, -0.5);
    for (let k = 0; k < 3; k++) { const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, uniforms: { uA: { value: 1 } }, vertexShader: 'varying vec2 q; void main(){ q = vec2(position.x * 2.0, -position.z); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform float uA; varying vec2 q; void main(){ float w = 0.10 + q.y * 0.9, x = abs(q.x) / w; float head = step(q.y, 0.012) * step(abs(q.x), 0.16); float two = q.y < 0.25 ? smoothstep(0.0, 0.45, x) : 1.0; float a = smoothstep(1.0, 0.25, x) * mix(1.0, two, 0.7) * (1.0 - q.y) * (1.0 - q.y) * smoothstep(0.012, 0.03, q.y) * 0.75; gl_FragColor = vec4(vec3(1.0), clamp(a + head, 0.0, 1.0) * uA); }' })); m.frustumCulled = false; m.renderOrder = -1; this.hm.add(m); this.hj.push(m); }
    this.scene.add(this.hm);
  }
  moveHigh(t) {
    const cam = G.camera.position, night = G.R.hour < 6 || G.R.hour > 20, cl = U.uCloud.value;
    this.hj.forEach((m, k) => { const per = 190 + k * 47, u = ((t + k * 71) % per) / per, n = Math.floor((t + k * 71) / per), a = (hash(n, k + 9) % 628) / 100, off = ((hash(n, k + 31) % 100) / 100 - 0.5) * 260, s = -520 + u * 1200, dx = Math.sin(a), dz = Math.cos(a); m.position.set(cam.x + dx * s + dz * off, cam.y + 190, cam.z + dz * s - dx * off); m.rotation.y = a; m.scale.set(9, 1, 330); m.material.uniforms.uA.value = (night ? 0.12 : 0.8) * (1 - cl * 0.9) * Math.sin(u * PI); m.visible = m.material.uniforms.uA.value > 0.02; });
  }
}
