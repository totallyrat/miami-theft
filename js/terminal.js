// Miami International: the Central Terminal, inside and out. A glass hall 180 m wide under one sweeping timber-lined
// shell, a vaulted wing on either side with gardens in front of it, and a covered bridge from the Metrorail platform.
// Two floors you can walk: check-in, the garden, baggage claim, car rental and the food hall downstairs; security,
// shops, the lounge, the observation deck and gates D1 to D7 upstairs, with jet bridges you can walk down.
// This file is the building itself (walls, floors, roof, what's solid). What's inside it: terminalin.js.
// North (-z) is the airfield, south (+z) the street. Everything mirrors about x = CX.
import * as THREE from './three.js';
import { clamp } from './game.js';
import { F, GeoBuilder } from './models.js';
import { AIRPORT } from './map.js';
import { text, textPx, shade } from './archi.js';
import * as FN from './furniture.js';
import * as K from './inkit.js';

const PI = Math.PI, T = AIRPORT.terminal;
export const GATE_X = [-875, -820, -765, -710, -655, -600, -545]; // Concourse D
export const CX = -710, HW = 90, HX0 = CX - HW, HX1 = CX + HW;     // the hall
export const ZN = -1062, ZS = -1002, ZW = -1024;                   // airside wall, the hall's front, the wings' front
export const U = 6, SLAB = -1036, WSLAB = -1030, BAL = 9.9;        // upstairs, where its floor ends (hall, wings), the metro balcony
export const DOORS = [[-67.5, -58.5], [-36, -27], [-4.5, 4.5], [27, 36], [58.5, 67.5]].map(([a, b]) => [CX + a, CX + b]);
export const TREES = [-78, -50, -22, 22, 50, 78].map((o) => CX + o);
export const mir = (x) => 2 * CX - x;
export const WDOOR = [[-851, -844], [mir(-844), mir(-851)]];       // the wings' doors to the gardens
export const bridgeX = (gx) => [gx + 3.2, gx + 6];                 // the jet bridges, straight out from the wall
export const OPEN_GATE = (i) => i !== 5;                           // (nobody parked at D6: its door stays shut)
export const STAIR = { x: -874, x1: -862, l: -858, z0: -1029.4, z1: -1025.2 }; // the west wing's stairs (east: mirrored)
const WHITE = 0xf7f6f1, WOOD = 0xc99257, FIN = 0xe9ecee, STONE = 0xdcd5c7, DEEP = 0x2f5468;

// ---------------------------------------------------------------- the big roof: one shell, high in the middle, lifted at the street
export const cu = (x) => Math.max(0, Math.cos(clamp((x - CX) / 104, -1, 1) * PI / 2));
const zb = (x) => ZN - 2 - 5 * cu(x), zf = (x) => -996 + 18 * cu(x);
const roofV = (x, v) => 13 + Math.pow(cu(x), 0.85) * (13 - 2.5 * Math.sin(PI * v * 0.9) + 8 * Math.pow(v, 2.2));
export const roofAt = (x, z) => roofV(x, clamp((z - zb(x)) / (zf(x) - zb(x)), 0, 1));
const thick = (x) => 0.35 + 0.7 * Math.sqrt(cu(x));
export const under = (x, z) => roofAt(x, z) - thick(x);
// the wings: five vaults side by side, 21 m each
export const vault = (x) => { const u = x < CX ? x - T.x0 : T.x1 - x; return 9.6 + 3.2 * Math.sin(PI * clamp((u % 21) / 21, 0, 1)); };
const mix = (a, b, k) => { const q = (s) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * k); return (q(16) << 16) | (q(8) << 8) | q(0); };
export const dusk = (f) => (f < 0.34 ? mix(0xffb02e, 0xff5f8a, f / 0.34) : f < 0.67 ? mix(0xff5f8a, 0x8a4de0, (f - 0.34) / 0.33) : mix(0x8a4de0, 0x2fc6d6, (f - 0.67) / 0.33)); // gold, pink, violet, aqua
export function limb(b, a, c, r, col, flag = 255, r2 = r, n = 10) { const y = new THREE.Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2]), L = y.length(); y.multiplyScalar(1 / L); const x = new THREE.Vector3(Math.abs(y.z) > 0.9 ? 1 : 0, 0, Math.abs(y.z) > 0.9 ? 0 : 1).cross(y).normalize(), z = new THREE.Vector3().crossVectors(x, y); b.push(new THREE.Matrix4().makeBasis(x, y, z).setPosition(a[0], a[1], a[2])); b.cyl(0, 0, 0, r, L, n, col, flag, 'y', r2, false); b.pop(); }
const uq = (b, x0, z0, x1, z1, y, c, f = 255) => b.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], c, f);
const frame = (x, z, yaw) => new THREE.Matrix4().makeTranslation(x, 0, z).multiply(new THREE.Matrix4().makeRotationY(yaw));

// a glass wall in its own frame: x along it, +z = outside. see = clear glass, far = what it looks like from a distance
function curtain(R, b, M, o) {
  const { x0, x1, step, top, base = 0, open = [], rows = [], w = 0.09, deep = 0.32 } = o, xs = new Set([x0, x1]);
  for (let x = x0; x < x1; x += step) xs.add(+x.toFixed(3)); for (const q of open) for (const x of [q.x0, q.x1]) if (x > x0 && x < x1) { xs.add(x); }
  const X = [...xs].sort((p, q) => p - q); for (const q of [b, R.see, R.far]) q.push(M);
  const inOpen = (x, y) => open.some((q) => x > q.x0 + 0.01 && x < q.x1 - 0.01 && y > q.y0 - 0.01 && y < q.y1 - 0.01);
  for (let i = 0; i < X.length; i++) {
    const a = X[i], c = X[i + 1], hold = open.filter((q) => a > q.x0 + 0.01 && a < q.x1 - 0.01).sort((p, q) => p.y0 - q.y0); let y = base;
    for (const q of [...hold, { y0: top(a), y1: top(a) }]) { if (q.y0 - y > 0.05) b.boxMM(a - w, y, -deep, a + w, q.y0, deep, o.col || FIN); y = q.y1; }
    if (c === undefined) break; const m = (a + c) / 2, cut = open.filter((q) => m > q.x0 && m < q.x1).sort((p, q) => p.y0 - q.y0); y = base; const ta = top(a), tc = top(c);
    for (const q of cut) { if (q.y0 - y > 0.05) for (const g of [R.see, R.far]) g.quad([a, y, 0], [c, y, 0], [c, q.y0, 0], [a, q.y0, 0], g === R.far ? DEEP : 0xffffff, g === R.far ? F.CURTAIN : 255); y = q.y1; }
    if (Math.min(ta, tc) > y) for (const g of [R.see, R.far]) g.quad([a, y, 0], [c, y, 0], [c, tc, 0], [a, ta, 0], g === R.far ? DEEP : 0xffffff, g === R.far ? F.CURTAIN : 255);
    for (const r of rows) if (r < Math.min(ta, tc) - 0.4 && !inOpen(m, r)) b.boxMM(a, r - 0.07, -0.14, c, r + 0.07, 0.14, o.col || FIN);
  }
  for (const q of [b, R.see, R.far]) q.pop();
}

export function terminal(city, refs) {
  const R = refs.term = { see: new GeoBuilder(), far: new GeoBuilder() }, wall = (x0, z0, x1, z1, h, y0 = -5, kind = 'building') => city.collider(x0, z0, x1, z1, h, kind, y0), plat = (x0, z0, x1, z1, y) => city.map.plats.add({ x0, z0, x1, z1, y });
  const ramp = (x0, z0, x1, z1, ax, y0, y1) => city.map.plats.add({ x0, z0, x1, z1, ax, y0, y1 }), both = (fn) => { fn((x) => x, 1); fn(mir, -1); }, span = (a, b) => (a < b ? [a, b] : [b, a]);
  // ================================================================ ground
  const g = (x0, z0, x1, z1, y, c, f) => city.groundRect(x0, z0, x1, z1, y, c, f);
  g(HX0, ZN, HX1, ZS, 0.04, 0xd3c4ab, F.STONE); g(T.x0, ZN, HX0, ZW, 0.04, 0xc7b89f, F.STONE); g(HX1, ZN, T.x1, ZW, 0.04, 0xb98d5e, F.WOOD);
  g(HX0, ZS, HX1, -999.5, 0.05, 0xcfc8bb, F.STONE); g(T.x0 - 0.5, ZW, HX0, -999.5, 0.045, 0xd8cfc1, F.STONE); g(HX1, ZW, T.x1 + 0.5, -999.5, 0.045, 0xd8cfc1, F.STONE);
  shell(city); walls(city, R, wall); floors(city, { wall, plat, ramp, both, span }); wings(city, R, wall, both, span); bridges(city, wall, plat, ramp); link(city, R, wall, plat); gardens(city, wall, both); avenue(city);
  // light: two rows of lamps on each floor
  const L = (x0, x1, zs, y) => { const l = []; for (let x = x0 + 10; x < x1; x += 20) for (const z of zs) l.push(x, y(z), z); return l; }, mood = { sky: 0xfff4e4, amb: 1.5, lamp: 0xffe9cc, pow: 0.9, tint: [1.02, 1.0, 0.98] }, z = (x0, x1, z1, l) => ({ x0, x1, z0: ZN - 16, z1, h: 34, lights: l, mood, day: 0.55 });
  city.airportIndoor = [z(HX0, HX1, ZS, L(HX0, HX1, [-1055, -1041, -1020, -1008], (q) => (q < SLAB ? 10.6 : 9))), z(T.x0, HX0, ZW, L(T.x0, HX0, [-1052, -1034], () => 9.4)), z(HX1, T.x1, ZW, L(HX1, T.x1, [-1052, -1034], () => 9.4))];
}

// ---------------------------------------------------------------- the shell: white above, timber below, thirteen lens-shaped skylights
function shell(city) {
  const NZ = 18, mods = 13, lens = (j) => (j >= 3 && j <= 14 ? 0.12 + 1.5 * Math.sin((j - 3) / 11 * PI) : 0.12), cols = [];
  for (let m = 0; m < mods; m++) { const a = CX - 104 + m * 16; cols.push([a, 0, 0], [a + 4, 0, 0], [a + 8, -1, 1], [a + 8, 1, 0], [a + 12, 0, 0]); } cols.push([CX + 104, 0, 0]);
  const X = (i, j) => cols[i][0] + cols[i][1] * lens(j), P = (i, j, d) => { const x = X(i, j), v = j / NZ; return [x, roofV(x, v) - (d ? thick(x) : 0), zb(x) + (zf(x) - zb(x)) * v]; };
  for (let i = 0; i + 1 < cols.length; i++) for (let j = 0; j < NZ; j++) {
    const a = P(i, j, 0), c = P(i + 1, j, 0), e = P(i + 1, j + 1, 0), f = P(i, j + 1, 0), b = city.B((a[0] + c[0]) / 2, (a[2] + f[2]) / 2), sky = cols[i][2] && j >= 3 && j < 14 && cu(a[0]) > 0.25;
    b.quad(f, e, c, a, sky ? 0x3c6d8a : WHITE, sky ? F.CURTAIN : 255);
    b.quad(P(i, j, 1), P(i + 1, j, 1), P(i + 1, j + 1, 1), P(i, j + 1, 1), sky ? 0xeaf6ff : WOOD, sky ? F.EMIT : F.WOOD);
    if (j === NZ - 1) { const p = P(i, NZ, 1), q = P(i + 1, NZ, 1), m = (t, w) => [t[0], t[1] + (w[1] - t[1]) * 0.35, t[2] + 0.02]; b.quad(p, q, e, f, 0xffffff); city.D(a[0], f[2]).quad([p[0], p[1], p[2] + 0.04], [q[0], q[1], q[2] + 0.04], m(q, e).map((v, k) => (k === 2 ? v + 0.02 : v)), m(p, f).map((v, k) => (k === 2 ? v + 0.02 : v)), dusk((a[0] - CX + 104) / 208), F.EMIT); }
    if (j === 0) b.quad(P(i + 1, 0, 1), P(i, 0, 1), a, c, 0xffffff);
    if (i === 0) b.quad(P(0, j, 1), P(0, j + 1, 1), f, a, 0xffffff); if (i === cols.length - 2) b.quad(P(i + 1, j + 1, 1), P(i + 1, j, 1), c, e, 0xffffff);
  }
  // white ribs under the timber, following it from the airfield to the street
  for (let m = 0; m <= mods; m++) { const x = CX - 104 + m * 16; if (cu(x) < 0.1) continue; for (let j = 0; j < NZ; j++) { const v0 = j / NZ, v1 = (j + 1) / NZ, z0 = zb(x) + (zf(x) - zb(x)) * v0, z1 = zb(x) + (zf(x) - zb(x)) * v1, y0 = roofV(x, v0) - thick(x), y1 = roofV(x, v1) - thick(x), b = city.B(x, (z0 + z1) / 2), h = 0.5, w = 0.16; b.hexa([[x - w, y0 - h, z0], [x + w, y0 - h, z0], [x + w, y1 - h, z1], [x - w, y1 - h, z1], [x - w, y0 + 0.05, z0], [x + w, y0 + 0.05, z0], [x + w, y1 + 0.05, z1], [x - w, y1 + 0.05, z1]], WHITE, 255, { bottom: true }); } }
  // the trees that carry it: a trunk, then eight branches reaching out to the timber
  for (const x of TREES) for (const z of [-1016, -1050]) {
    const b = city.B(x, z), top = under(x, z) - 8.5; b.cyl(x, 0, z, 0.62, 0.5, 20, STONE, F.STONE, 'y', 0.55); b.cyl(x, 0.5, z, 0.46, top - 0.5, 18, 0xffffff, 255, 'y', 0.34);
    for (let k = 0; k < 8; k++) { const a = k / 8 * PI * 2 + 0.39, r = k % 2 ? 10.5 : 7.5, X = clamp(x + Math.cos(a) * r, CX - 99, CX + 99), Z = z + Math.sin(a) * r * 0.85; limb(b, [x, top - 0.6, z], [X, under(X, Z) + 0.1, Z], 0.26, 0xffffff, 255, 0.12); }
    city.collider(x - 0.5, z - 0.5, x + 0.5, z + 0.5, top, 'pole');
  }
  // four more out on the pavement under the canopy
  for (const x of [CX - 47, CX - 16, CX + 16, CX + 47]) { const z = -996.6, b = city.B(x, z), top = under(x, z) - 8; b.cyl(x, 0, z, 0.5, 0.45, 18, STONE, F.STONE); b.cyl(x, 0.45, z, 0.36, top - 0.45, 16, 0xffffff, 255, 'y', 0.28); for (let k = 0; k < 6; k++) { const a = k / 6 * PI * 2 + 0.5, X = x + Math.cos(a) * 8, Z = Math.min(zf(x) - 1.5, z + Math.sin(a) * 7); limb(b, [x, top - 0.5, z], [X, under(X, Z) + 0.1, Z], 0.2, 0xffffff, 255, 0.1); } city.collider(x - 0.4, z - 0.4, x + 0.4, z + 0.4, top, 'pole'); }
  city.collider(HX0, ZN - 5, HX1, -985, 34, 'building', 15.5); city.collider(HX0 - 12, ZN - 3, HX0, -1000, 15, 'building', 12.6); city.collider(HX1, ZN - 3, HX1 + 12, -1000, 15, 'building', 12.6);
}

// ---------------------------------------------------------------- the hall's glass, front, back and above the wings
function walls(city, R, wall) {
  const b = city.B(CX, ZS), d = city.D(CX, ZS), gates = GATE_X.filter((x) => x > HX0 && x < HX1), L = (x) => x - CX;
  curtain(R, b, frame(CX, ZS, 0), { x0: -HW, x1: HW, step: 4.5, top: (x) => under(CX + x, ZS), rows: [3.9, BAL - 0.25, 13.5, 18, 22.5], open: [...DOORS.map(([p, q]) => ({ x0: L(p), x1: L(q), y0: 0, y1: 3.9 })), { x0: -6.1, x1: -2.5, y0: BAL, y1: BAL + 3.3 }, { x0: 2.5, x1: 6.1, y0: BAL, y1: BAL + 3.3 }] });
  // the fins: a slow wave of colour across the front
  for (let k = 0; k < 40; k++) { const x = -HW + 2.25 + k * 4.5, f = (x + HW) / (2 * HW), h = under(CX + x, ZS), y0 = 5.2 + 1.6 * Math.sin(k * 0.42), y1 = Math.min(h - 0.6, y0 + 6 + 3.4 * Math.sin(k * 0.27 + 1)); if (Math.abs(x) < 9.5) continue; city.D(CX + x, ZS).boxMM(CX + x - 0.05, y0, ZS + 0.35, CX + x + 0.05, y1, ZS + 1.25, dusk(f)); }
  // what's solid at the front: everything but the doors, and upstairs the two ways to the train
  let x = HX0; for (const [p, q] of DOORS) { wall(x, ZS - 0.3, p, ZS + 0.3, Math.abs(p - CX) < 9 || Math.abs(x - CX) < 9 ? 9.6 : 34); wall(p, ZS - 0.3, q, ZS + 0.3, Math.abs(p - CX) < 9 ? 9.6 : 34, 3.9); x = q; } wall(x, ZS - 0.3, HX1, ZS + 0.3, 34);
  for (const [p, q] of [[-27, -6.1], [-2.5, 2.5], [6.1, 27]]) wall(CX + p, ZS - 0.3, CX + q, ZS + 0.3, 34, 9.7); wall(CX - 6.2, ZS - 0.3, CX + 6.2, ZS + 0.3, 34, BAL + 3.3);
  // the ways in: bronze portals that stand out from the glass
  DOORS.forEach(([p, q], i) => { const c = (p + q) / 2, D = city.D(c, ZS); FN.at(D, c, 0, ZS, 0, () => { const w = (q - p) / 2; for (const s of [-1, 1]) FN.rbox(D, s * w - 0.28, 0, -0.9, s * w + 0.28, 4.1, 2.2, 0.06, 0x7a5638, F.METAL); FN.rbox(D, -w - 0.28, 3.7, -0.9, w + 0.28, 4.35, 2.2, 0.06, 0x7a5638, F.METAL); D.boxMM(-w + 0.3, 3.66, -0.7, w - 0.3, 3.7, 2.0, 0xffe6bd, F.EMIT, { bottom: true });
    const n = `DOOR ${i + 1}`; K.word(D, n, -w + 1.5, 3.86, 2.22, 2.2, 0.34, 0xffffff); K.word(D, ['CHECK-IN A', 'CHECK-IN B', 'DEPARTURES', 'CHECK-IN C', 'CHECK-IN D'][i], w - 2.5, 3.86, 2.22, 4, 0.34, 0xffd9a0); for (const s of [-1, 1]) { D.boxMM(s * (w - 0.3) - 1.1 * (s > 0 ? 1 : 0), 0.05, -0.1, s * (w - 0.3) + 1.1 * (s < 0 ? 1 : 0), 3.6, -0.04, 0x9fc4d8, F.GLASS); } }); for (const e of [p, q]) wall(e - 0.28, ZS - 0.9, e + 0.28, ZS + 2.2, 4.3); });
  // the name, in letters a metre and a half high, hung in the glass
  { const nm = 'MIAMI INTERNATIONAL AIRPORT', y = 14.6; for (const [z, s] of [[ZS + 1.5, 1]]) { d.boxMM(CX - 31, y - 0.32, z - 0.12, CX + 31, y - 0.16, z, 0xc3c8ce, F.METAL); d.boxMM(CX - 31, y + 1.92, z - 0.12, CX + 31, y + 2.06, z, 0xc3c8ce, F.METAL); for (let q = -30; q <= 30; q += 7.5) d.boxMM(CX + q - 0.05, y - 0.2, ZS + 0.2, CX + q + 0.05, y + 2, z - 0.05, 0xc3c8ce, F.METAL); K.word(b, nm, CX, y, z + 0.06 * s, 60, 1.75, 0xffffff); } }
  // airside: solid with ribbon windows below (bags and staff), all glass above
  { const c = city.B(CX, ZN), D = city.D(CX, ZN); c.boxMM(HX0, 0, ZN - 0.3, HX1, U - 0.5, ZN + 0.3, STONE, F.STONE); c.boxMM(HX0, U - 0.6, ZN - 0.7, HX1, U + 0.02, ZN + 0.35, 0xffffff); for (let q = HX0 + 6; q < HX1 - 6; q += 15) { D.boxMM(q, 1.4, ZN - 0.34, q + 9, 3.0, ZN - 0.3, DEEP, F.CURTAIN); }
    curtain(R, c, frame(CX, ZN, PI), { x0: -HW, x1: HW, step: 4.5, base: U, top: (q) => under(CX - q, ZN), rows: [U + 2.8, 13, 18], open: gates.map((gx) => { const [p, q] = bridgeX(gx); return { x0: L(mir(q)), x1: L(mir(p)), y0: U, y1: U + 2.8 }; }) });
    for (let q = HX0 + 2.25; q < HX1; q += 9) D.boxMM(q - 0.05, U + 3.6, ZN - 1.2, q + 0.05, under(q, ZN) - 0.8, ZN - 0.3, dusk((q - HX0) / 180)); }
  // above the wings and beside the gardens
  for (const [x, yaw] of [[HX0, -PI / 2], [HX1, PI / 2]]) { const c = city.B(x + (x < CX ? -1 : 1), ZW), s = x < CX ? 1 : -1, Z = (q) => ZW + s * q; // local x runs along the wall
    const f = (lo, hi, base) => curtain(R, c, frame(x, ZW, yaw), { x0: lo, x1: hi, step: 4.4, base, top: (q) => under(x, Z(q)), rows: [3.9, 9.6] }), a = ZS - ZW, e = ZW - ZN; if (s > 0) { f(0, a, 0); f(-e, 0, 9.7); } else { f(-a, 0, 0); f(0, e, 9.7); } wall(x - 0.3, ZW, x + 0.3, ZS, 34); wall(x - 0.3, ZN, x + 0.3, ZW, 34, 9.6); }
}

// ---------------------------------------------------------------- the wings: five vaults, a sunset on the far wall
function wings(city, R, wall, both, span) {
  both((m, s) => {
    const X = (x) => m(x), x0 = T.x0, x1 = HX0, side = s > 0 ? 0 : 1, zf0 = ZW + 5, zb0 = ZN - 4;
    // vaults
    for (let k = 0; k < 5; k++) for (let i = 0; i < 14; i++) { const a = x0 + k * 21 + i * 1.5, c = a + 1.5, ya = 9.6 + 3.2 * Math.sin(PI * i / 14), yc = 9.6 + 3.2 * Math.sin(PI * (i + 1) / 14), sk = i === 6 || i === 7; const [p, q] = span(X(a), X(c)), yp = s > 0 ? ya : yc, yq = s > 0 ? yc : ya;
      for (const [za, zc] of [[zb0, -1043], [-1043, zf0]]) { const b = city.B((p + q) / 2, (za + zc) / 2); b.quad([p, yp + 0.3, zc], [q, yq + 0.3, zc], [q, yq + 0.3, za], [p, yp + 0.3, za], sk ? 0x3c6d8a : WHITE, sk ? F.CURTAIN : 255); b.quad([p, yp, za], [q, yq, za], [q, yq, zc], [p, yp, zc], sk ? 0xeaf6ff : WOOD, sk ? F.EMIT : F.WOOD); }
      const b = city.B((p + q) / 2, zf0), e = city.B((p + q) / 2, zb0); b.quad([p, yp, zf0], [q, yq, zf0], [q, yq + 0.3, zf0], [p, yp + 0.3, zf0], 0xffffff); e.quad([q, yq, zb0], [p, yp, zb0], [p, yp + 0.3, zb0], [q, yq + 0.3, zb0], 0xffffff); city.D((p + q) / 2, zf0).quad([p, yp + 0.02, zf0 + 0.03], [q, yq + 0.02, zf0 + 0.03], [q, yq + 0.12, zf0 + 0.03], [p, yp + 0.12, zf0 + 0.03], dusk(((p + q) / 2 - T.x0) / (T.x1 - T.x0)), F.EMIT); }
    for (let k = 0; k <= 5; k++) { const x = X(x0 + k * 21), b = city.B(clamp(x, T.x0 + 1, T.x1 - 1), ZW); b.boxMM(x - 0.35, 9.0, zb0 + 0.3, x + 0.35, 9.62, zf0 - 0.3, WHITE, 255, { bottom: true }); for (const z of [zf0 - 0.8, ZW, -1037, -1049.5, ZN]) if (k < 5 || z < ZW - 1) { b.cyl(x, 0, z, 0.36, 9.05, 18, 0xffffff, 255, 'y', 0.3); wall(x - 0.36, z - 0.36, x + 0.36, z + 0.36, 9.2, -5, 'pole'); } }
    // glass, with a round-topped pane under every vault
    const [p, q] = span(X(x0), X(x1)), c = (p + q) / 2, hw = (q - p) / 2, B = city.B(c, ZW), N = city.B(c, ZN), [d0, d1] = WDOOR[side], top = (o) => (x) => vault(c + o * x) - 0.02;
    curtain(R, B, frame(c, ZW, 0), { x0: -hw, x1: hw, step: 3.5, top: top(1), rows: [3.9, U + 0.6], open: [{ x0: d0 - c, x1: d1 - c, y0: 0, y1: 3.9 }] });
    curtain(R, N, frame(c, ZN, PI), { x0: -hw, x1: hw, step: 3.5, base: U, top: top(-1), rows: [U + 2.8], open: GATE_X.filter((g) => g > p && g < q).map((g) => { const [a, e] = bridgeX(g); return { x0: c - e, x1: c - a, y0: U, y1: U + 2.8 }; }) });
    N.boxMM(p, 0, ZN - 0.3, q, U - 0.5, ZN + 0.3, STONE, F.STONE); N.boxMM(p, U - 0.6, ZN - 0.7, q, U + 0.02, ZN + 0.35, 0xffffff); for (let z = p + 5; z < q - 8; z += 14) city.D(z, ZN).boxMM(z, 1.4, ZN - 0.34, z + 8, 3.0, ZN - 0.3, DEEP, F.CURTAIN);
    wall(p, ZW - 0.3, d0, ZW + 0.3, 13); wall(d1, ZW - 0.3, q, ZW + 0.3, 13); wall(d0, ZW - 0.3, d1, ZW + 0.3, 13, 3.9); wall(p, ZN - 4, q, ZW + 5, 13, 12.4);
    { const D = city.D((d0 + d1) / 2, ZW), w = (d1 - d0) / 2; FN.at(D, (d0 + d1) / 2, 0, ZW, 0, () => { for (const e of [-1, 1]) FN.rbox(D, e * w - 0.25, 0, -0.6, e * w + 0.25, 4.1, 1.8, 0.06, 0x7a5638, F.METAL); FN.rbox(D, -w - 0.25, 3.7, -0.6, w + 0.25, 4.3, 1.8, 0.06, 0x7a5638, F.METAL); K.word(D, s > 0 ? 'ARRIVALS · RENTAL CARS' : 'FOOD HALL', 0, 3.86, 1.82, 6, 0.32, 0xffffff); }); for (const e of [d0, d1]) wall(e - 0.25, ZW - 0.6, e + 0.25, ZW + 1.8, 4.2); }
    // the end wall: a sun going down into the sea, eight metres tall
    const ex = X(x0), W = city.B(ex + s, -1043), o = -s; W.boxMM(ex - 0.35, 0, ZN - 0.3, ex + 0.35, 9.62, ZW + 0.3, 0xfaf3e6, F.STUCCO); wall(ex - 0.35, ZN - 0.3, ex + 0.35, ZW + 0.3, 13);
    const D = city.D(ex, -1043); [[8.6, 0xffd9a8], [7.1, 0xffb347], [5.6, 0xff7d5e], [4.1, 0xff4f8a], [2.6, 0x8a4de0]].forEach(([r, col], k) => { const n = 40; for (let i = 0; i < n; i++) { const a = i / n * PI, e = (i + 1) / n * PI, x = ex + o * (0.37 + k * 0.025), P = (t, rr) => [x, 0.9 + Math.sin(t) * rr, -1043 + o * -Math.cos(t) * rr]; o < 0 ? D.tri([x, 0.9, -1043], P(a, r), P(e, r), col) : D.tri([x, 0.9, -1043], P(a, r), P(e, r), col); } }); for (let i = 0; i < 4; i++) { const y = 1.5 + i * 0.75, w = 9.5 - i * 1.6; D.boxMM(ex + o * 0.36 - 0.14, y, -1043 - w, ex + o * 0.36 + 0.14, y + 0.16 - i * 0.025, -1043 + w, 0xfaf3e6); }
  });
}

// ---------------------------------------------------------------- upstairs, the stairs, the escalators, the balcony (what you stand on and what stops you)
function floors(city, { wall, plat, ramp, both, span }) {
  const rail = (x0, z0, x1, z1, y = U) => wall(Math.min(x0, x1) - 0.06, Math.min(z0, z1) - 0.06, Math.max(x0, x1) + 0.06, Math.max(z0, z1) + 0.06, y + 1.15, y + 0.05, 'wall');
  plat(T.x0 + 0.3, ZN, T.x1 - 0.3, SLAB, U); plat(T.x0 + 0.3, SLAB, HX0, WSLAB, U); plat(HX1, SLAB, T.x1 - 0.3, WSLAB, U);
  // slabs (seen from outside through the glass, so they're always there)
  for (const [a, c, z] of [[T.x0 + 0.3, HX0, WSLAB], [HX0, CX, SLAB], [CX, HX1, SLAB], [HX1, T.x1 - 0.3, WSLAB]]) { const b = city.B((a + c) / 2, -1049); b.boxMM(a, U - 0.55, ZN + 0.3, c, U, z, 0xf2ede3, 255, { bottom: true }); b.boxMM(a, U - 0.7, z - 0.02, c, U + 0.06, z + 0.1, 0xffffff); }
  // the grand stairs in the middle, an escalator pair either side
  ramp(CX - 7.4, SLAB, CX + 7.4, -1024, 'z', U, 0.04); for (const s of [-1, 1]) { for (const o of [4.2, 5.8, 7.4]) wall(CX + s * o - 0.08, SLAB, CX + s * o + 0.08, -1023.6, U + 1, -1); rail(CX + s * 10.7, SLAB, CX + s * HW, SLAB); } wall(CX - 7.4, SLAB - 0.2, CX + 7.4, SLAB, U - 0.6, -1);
  // the balcony by the train bridge and the two long ramps down from it
  plat(CX - 16, -1009, CX + 16, ZS + 0.4, BAL); { const b = city.B(CX, -1005); b.boxMM(CX - 16, BAL - 0.45, -1009, CX + 16, BAL, ZS, 0xffffff, 255, { bottom: true }); }
  for (const s of [-1, 1]) { const [a, c] = span(CX + s * 7.5, CX + s * 10.6); ramp(a, SLAB - 0.3, c, -1009, 'z', U, BAL); for (const x of [a, c]) for (let k = 0; k < 9; k++) { const z = -1009 - k * 3, y = BAL - k * 0.433; wall(x - 0.05, z - 3, x + 0.05, z, y + 1.1, y - 1.2); } rail(CX + s * 10.7, -1009, CX + s * 16, -1009, BAL); rail(CX + s * 16, -1009, CX + s * 16, ZS, BAL); } rail(CX - 7.4, -1009, CX + 7.4, -1009, BAL);
  // the wings: a rail along the edge, stairs down
  both((m, s) => { const S = STAIR, [a, c] = span(m(S.x), m(S.x1)), [l0, l1] = span(m(S.x1), m(S.l)); ramp(a, S.z0, c, S.z1, 'x', s > 0 ? 0.04 : U, s > 0 ? U : 0.04); plat(l0, WSLAB - 0.2, l1, S.z1, U); city.B((l0 + l1) / 2, -1027).boxMM(l0, U - 0.45, WSLAB, l1, U, S.z1, 0xf2ede3, 255, { bottom: true });
    const [p, q] = span(m(T.x0 + 0.3), m(S.x1)); rail(p, WSLAB, q, WSLAB); const [e, f] = span(m(S.l), m(HX0)); rail(e, WSLAB, f, WSLAB); rail(m(S.l), WSLAB, m(S.l), S.z1); rail(l0, S.z1, l1, S.z1); rail(m(HX0), SLAB, m(HX0), WSLAB); for (const z of [S.z0, (S.z0 + S.z1) / 2, S.z1]) wall(a, z - 0.07, c, z + 0.07, U + 1, -1); wall(Math.min(m(S.x1) - 0.1, m(S.x1) + 0.1), S.z0, Math.max(m(S.x1) - 0.1, m(S.x1) + 0.1), S.z1, U - 0.6, -1); });
}

// ---------------------------------------------------------------- the jet bridges: glass-sided, down to the aircraft door
function bridges(city, wall, plat, ramp) {
  GATE_X.forEach((gx, i) => {
    const [a, c] = bridgeX(gx), b = city.B(gx, ZN - 10), d = city.D(gx, ZN - 10), y1 = 3.05, zr = ZN - 14.2, ze = ZN - 20, open = OPEN_GATE(i), y = (z) => (z > zr ? U + (y1 - U) * (ZN - z) / (ZN - zr) : y1);
    const seg = (z0, z1, lo, hi, col, f, x0 = a, x1 = c, q = b) => q.hexa([[x0, y(z1) + lo, z1], [x1, y(z1) + lo, z1], [x1, y(z0) + lo, z0], [x0, y(z0) + lo, z0], [x0, y(z1) + hi, z1], [x1, y(z1) + hi, z1], [x1, y(z0) + hi, z0], [x0, y(z0) + hi, z0]], col, f, { bottom: true });
    seg(ZN, zr, -0.35, 0, 0xc9ced4, 255); seg(zr, ze, -0.35, 0, 0xc9ced4, 255); seg(ZN, zr, 2.7, 2.95, WHITE, 255, a - 0.15, c + 0.15); seg(zr, ze, 2.7, 2.95, WHITE, 255, a - 0.15, c + 0.15); // floor and roof
    for (const x of [a, c]) { seg(ZN, zr, 0, 0.75, 0xe6e9ec, 255, x - 0.07, x + 0.07); seg(ZN, zr, 2.45, 2.72, 0xe6e9ec, 255, x - 0.07, x + 0.07); for (let z = ZN; z > zr - 0.1; z -= 2.36) seg(z, z - 0.12, 0, 2.72, 0xe6e9ec, 255, x - 0.08, x + 0.08); }
    b.boxMM(c - 0.07, y1, ze, c + 0.07, y1 + 2.7, zr, 0xe6e9ec); b.boxMM(a, y1, ze - 0.1, c, y1 + 2.7, ze, 0xe6e9ec); b.boxMM(a - 0.07, y1, zr - 1.4, a + 0.07, y1 + 2.7, zr, 0xe6e9ec);
    // the hood that closes on the aircraft
    b.boxMM(gx + 1.7, y1 - 0.35, ze, a + 0.2, y1, zr - 1.4, 0x3a4048, 255, { bottom: true }); for (const z of [ze - 0.05, zr - 1.45]) b.boxMM(gx + 1.7, y1, z, a + 0.1, y1 + 2.75, z + 0.1, 0x20324f); b.boxMM(gx + 1.6, y1 + 2.65, ze - 0.1, a + 0.2, y1 + 2.95, zr - 1.3, 0x20324f, 255, { bottom: true });
    if (open) { d.boxMM(gx + 1.62, y1, ze + 0.9, gx + 1.72, y1 + 2.3, zr - 2.2, 0xe8ecef); d.boxMM(gx + 1.73, y1 + 1.2, ze + 1.6, gx + 1.75, y1 + 1.55, ze + 2.0, 0x35566c); }
    // legs on wheels, the gate number, a light strip along the floor
    for (const x of [a - 0.1, c + 0.1]) b.boxMM(x - 0.2, 0, zr + 1.2, x + 0.2, y(zr + 1.4) - 0.3, zr + 1.6, 0x8a8f96, F.METAL); b.boxMM(a - 0.5, 0.15, zr + 0.9, c + 0.5, 0.85, zr + 1.9, 0xf2b51d); for (const x of [a - 0.2, c + 0.2]) b.cyl(x - 0.18, 0.42, zr + 1.4, 0.42, 0.36, 14, 0x17181c, F.RUBBER, 'x');
    d.push(frame((a + c) / 2, ZN - 0.75, PI)); FN.rbox(d, -1.9, U + 3.1, 0, 1.9, U + 5.2, 0.35, 0.1, dusk(i / 6)); K.word(d, `D${i + 1}`, 0, U + 3.55, 0.37, 3, 1.3, 0xffffff); d.pop(); for (const x of [a + 0.09, c - 0.13]) seg(ZN, zr, 0.02, 0.05, 0xffe6bd, F.EMIT, x, x + 0.04, d);
    if (!open) { wall(a, ZN - 0.3, c, ZN + 0.3, U + 3, U - 0.4); wall(a - 0.2, ze, c + 0.2, ZN, U + 3, 1.6); return; }
    plat(a, ze, c, zr, y1); plat(gx + 1.6, ze, a, zr - 1.4, y1); ramp(a, zr, c, ZN + 0.3, 'z', y1, U); for (const x of [a, c]) for (let k = 0; k < 5; k++) { const z = ZN - k * 2.84; wall(x - 0.08, z - 2.84, x + 0.08, z, y(z) + 2.6, y(z - 2.84) - 0.4); } wall(c - 0.08, ze, c + 0.08, zr, y1 + 2.6, y1 - 0.4); wall(gx + 1.6, ze - 0.12, c, ze, y1 + 2.6, y1 - 0.4); wall(a - 0.08, zr - 1.4, a + 0.08, zr, y1 + 2.6, y1 - 0.4); wall(gx + 1.6, zr - 1.5, a, zr - 1.38, y1 + 2.6, y1 - 0.4); wall(gx + 1.5, ze, gx + 1.72, zr - 1.4, y1 + 2.6, y1 - 0.4);
  });
  // the wall between the gates upstairs
  const cuts = GATE_X.filter((_, i) => OPEN_GATE(i)).map(bridgeX); let x = T.x0; for (const [a, c] of cuts) { wall(x, ZN - 0.3, a, ZN + 0.3, 34, U - 0.6); wall(a, ZN - 0.3, c, ZN + 0.3, 34, U + 2.75); x = c; } wall(x, ZN - 0.3, T.x1, ZN + 0.3, 34, U - 0.6); wall(T.x0, ZN - 0.3, T.x1, ZN + 0.3, U - 0.3);
}

// ---------------------------------------------------------------- the covered bridge from the Metrorail platform
function link(city, R, wall, plat) {
  const z0 = ZS, z1 = -985, b = city.B(CX, -996), d = city.D(CX, -996);
  for (const s of [-1, 1]) { const a = CX + Math.min(s * 2.55, s * 6.05), c = CX + Math.max(s * 2.55, s * 6.05); plat(a, z0 - 0.6, c, z1 + 0.6, BAL); b.boxMM(a, BAL - 0.4, z0, c, BAL, z1, 0xffffff, 255, { bottom: true }); b.boxMM(a - 0.2, BAL + 3.1, z0, c + 0.2, BAL + 3.35, z1 + 0.6, WHITE, 255, { bottom: true }); d.boxMM(a + 0.3, BAL + 3.06, z0 + 0.4, a + 0.5, BAL + 3.1, z1, 0xffe6bd, F.EMIT, { bottom: true });
    for (const x of [a, c]) { wall(x - 0.07, z0, x + 0.07, z1, BAL + 3, BAL - 0.4); for (let z = z0; z <= z1; z += 2.83) b.boxMM(x - 0.05, BAL, z - 0.05, x + 0.05, BAL + 3.1, z + 0.05, FIN); b.boxMM(x - 0.04, BAL + 1.02, z0, x + 0.04, BAL + 1.1, z1, FIN); for (const g of [R.see, R.far]) { g.quad([x, BAL, z0], [x, BAL, z1], [x, BAL + 3.1, z1], [x, BAL + 3.1, z0], g === R.far ? DEEP : 0xffffff, g === R.far ? F.CURTAIN : 255); if (g === R.far) g.quad([x, BAL, z1], [x, BAL, z0], [x, BAL + 3.1, z0], [x, BAL + 3.1, z1], DEEP, F.CURTAIN); } } }
  for (const s of [-1, 1]) { limb(b, [CX + s * 1.2, 0, -997], [CX + s * 4.3, BAL - 0.4, -997], 0.24, 0xffffff, 255, 0.2, 14); wall(CX + s * 1.6 - 0.5, -997.4, CX + s * 1.6 + 0.5, -996.6, 4, -1, 'pole'); }
}

// ---------------------------------------------------------------- the gardens in front of the wings, and the letters
const LET = { M: [[0, 0, 0.24, 1], [0.76, 0, 1, 1], ['/', 0.18, 1, 0.42, 1, 0.38, 0.36, 0.6, 0.36], ['/', 0.58, 1, 0.82, 1, 0.4, 0.36, 0.62, 0.36]], I: [[0.36, 0, 0.64, 1]], A: [['/', 0.36, 1, 0.62, 1, 0, 0, 0.26, 0], ['/', 0.38, 1, 0.64, 1, 0.74, 0, 1, 0], [0.24, 0.24, 0.76, 0.42]] };
export function letter(b, ch, x, y, z, w, h, d, face, side) { for (const q of LET[ch]) { if (q[0] === '/') { const [, a, ya, c, yc, e, ye, f, yf] = q, P = (u, v, k) => [x + u * w, y + v * h, z + k]; b.hexa([P(e, ye, 0), P(f, yf, 0), P(f, yf, d), P(e, ye, d), P(a, ya, 0), P(c, yc, 0), P(c, yc, d), P(a, ya, d)], side); b.quad(P(e, ye, d + 0.02), P(f, yf, d + 0.02), P(c, yc, d + 0.02), P(a, ya, d + 0.02), face, F.EMIT); } else { const [a, c, e, f] = q; b.boxMM(x + a * w, y + c * h, z, x + e * w, y + f * h, z + d, side); b.quad([x + a * w, y + c * h, z + d + 0.02], [x + e * w, y + c * h, z + d + 0.02], [x + e * w, y + f * h, z + d + 0.02], [x + a * w, y + f * h, z + d + 0.02], face, F.EMIT); } } }
function gardens(city, wall, both) {
  both((m, s) => {
    const X = (a, c) => (s > 0 ? [a, c] : [m(c), m(a)]), zb0 = -1016.5, B = city.B(m(-852), -1010), D = city.D(m(-852), -1010);
    // a long shallow pool with a stone lip, and beds either side of the path to the door
    { const [a, c] = X(-898, -856); FN.rbox(B, a, 0, -1016, c, 0.5, -1003, 0.12, 0xf4eee2, F.STONE); uq(B, a + 0.6, -1015.4, c - 0.6, -1003.6, 0.52, 0x2a8f9c, F.GLASS); wall(a, -1016, c, -1003, 0.5, -1, 'wall'); for (let k = 0; k < 9; k++) { const x = a + 4 + k * (c - a - 8) / 8; D.cyl(x, 0.52, -1004.8, 0.06, 0.12, 8, 0x8a9096, F.METAL); D.cyl(x, 0.6, -1004.8, 0.05, 1.5, 6, 0xe8f7ff, F.EMIT, 'y', 0.02); D.cyl(x, 0.53, -1004.8, 0.55, 0.012, 16, 0xbfeaf2, 255); } }
    const beds = [[-838, -1021, -808, -1012], [-838, -1008, -808, -1002.5]]; for (const [x0, z0, x1, z1] of beds) { const [a, c] = X(x0, x1); FN.rbox(B, a, 0, z0, c, 0.55, z1, 0.1, 0xf4eee2, F.STONE); uq(B, a + 0.4, z0 + 0.4, c - 0.4, z1 - 0.4, 0.57, 0x5f9e4c, F.GRASS); wall(a, z0, c, z1, 0.55, -1, 'wall'); D.boxMM(a + 0.2, 0.12, z1 + 0.005, c - 0.2, 0.18, z1 + 0.03, 0xffe0b0, F.EMIT); for (let i = 0; i < 16; i++) { const x = a + 1 + ((i * 7.3) % (c - a - 2)), z = z0 + 1 + ((i * 3.1) % (z1 - z0 - 2)), col = [0xff5f8a, 0xffb347, 0x4a9a4a, 0xd94fa8, 0x3f8f3a][i % 5]; D.sphere(x, 0.75 + (i % 3) * 0.08, z, 0.55 + (i % 4) * 0.12, 0.42, 0.5, 8, 6, col, F.LEAF); } for (let x = a + 4; x < c - 2; x += 7.4) city.palmAt(x, (z0 + z1) / 2, 8.5 + (Math.abs(x) % 3)); }
    for (const x of [-901.5, -853.6]) for (const z of [-1012, -1004]) city.palmAt(m(x), z, 8 + (Math.abs(z) % 3));
    // wave paving on the path, benches
    for (let k = 0; k < 7; k++) { const z = -1022 + k * 3.1; const [a, c] = X(-852.5, -842); uq(D, a, z, c, z + 1.2, 0.055, k % 2 ? 0xf0b6a4 : 0x8fcfca, F.STONE); }
    for (const z of [-1019, -1010.5]) { const [a, c] = X(-841, -839.4); FN.rbox(D, a, 0.35, z - 1.6, c, 0.5, z + 1.6, 0.05, 0x9a6b43, F.WOOD); }
    // a slim covered walk along the kerb
    { const [a, c] = X(T.x0, HX0 - 1); for (let x = a; x < c - 1; x += 13) { const e = Math.min(c, x + 13), b = city.B((x + e) / 2, -1000.4); b.boxMM(x, 3.9, -1001.8, e, 4.12, -996.4, WHITE, 255, { bottom: true }); city.D(x, -1000).boxMM(x, 3.86, -999.3, e, 3.9, -999.1, 0xffe6bd, F.EMIT, { bottom: true }); b.cyl(x + 1, 0, -999.0, 0.12, 3.92, 12, 0xffffff); wall(x + 0.86, -999.14, x + 1.14, -998.86, 3.9, -1, 'pole'); } }
  });
  // M I A, eight metres tall, standing in the west pool; a flock of paper planes spiralling out of the east one
  { const b = city.B(-880, -1010), y = 0.5; [['M', -893.5, 9.6, 0xff4f8a], ['I', -882.5, 6.6, 0xffb02e], ['A', -874.5, 9.6, 0x2fc6d6]].forEach(([c, x, w, col]) => { letter(b, c, x, y, -1010.6, w, 8, 1.7, col, 0xffffff); }); wall(-893.5, -1010.6, -865, -1008.8, 8.4, -1); }
  { const b = city.B(mir(-877), -1010), x0 = mir(-877); for (let k = 0; k < 70; k++) { const f = k / 70, a = f * PI * 6.2, r = 1.2 + f * 5.4, x = x0 + Math.cos(a) * r, y = 1.3 + f * 14, z = -1009.5 + Math.sin(a) * r * 0.75, h = -a, n = 0.75 + f * 0.5, P = (q, w, u) => [x + (Math.sin(h) * q + Math.cos(h) * w) * n, y + (u + q * 0.35) * n, z + (Math.cos(h) * q - Math.sin(h) * w) * n], c = dusk(f), t = [P(1.1, 0, 0), P(-0.8, 0.75, 0.25), P(-0.8, -0.75, 0.25), P(-0.8, 0, -0.2)]; for (const [i, j, l] of [[0, 1, 3], [0, 3, 2]]) { b.tri(t[i], t[j], t[l], c); b.tri(t[i], t[l], t[j], shade(c, 0.8)); } if (k % 9 === 0) limb(b, [x0, 0.5, -1009.5], [x, y, z], 0.05, 0xc9ced4, 255, 0.03, 6); } wall(x0 - 1, -1010.5, x0 + 1, -1008.5, 3, -1); }
}

// ---------------------------------------------------------------- the drive up: columns of light that rise towards the hall
function avenue(city) {
  for (const s of [-1, 1]) for (let k = 0; k < 13; k++) { const x = CX + s * (24 + k * 14.2), z = -972.5, h = 5 + 13 * Math.pow(1 - k / 13, 1.4), c = dusk((x - T.x0 + 10) / 410), b = city.B(x, z), d = city.D(x, z); if (Math.abs(x) > 922 || Math.abs(x) < 501) continue; b.cyl(x, 0.1, z, 0.62, 0.5, 18, 0xf4eee2, F.STONE); b.cyl(x, 0.6, z, 0.34, h, 14, c, F.EMIT, 'y', 0.3); b.cyl(x, 0.6 + h, z, 0.36, 0.2, 14, 0xffffff); for (let q = 2; q < h; q += 2) d.cyl(x, q, z, 0.365, 0.06, 14, 0xffffff); city.collider(x - 0.6, z - 0.6, x + 0.6, z + 0.6, h, 'pole'); }
  // the sign at the junction
  for (const s of [-1, 1]) { const x = CX + s * 34, z = -904, b = city.D(x, z); FN.at(b, x, 0, z, s * 0.25, () => { FN.rbox(b, -8, 0, -0.5, 8, 0.7, 0.5, 0.08, 0xf4eee2, F.STONE); FN.rbox(b, -7.4, 0.7, -0.22, 7.4, 3.5, 0.22, 0.08, 0xffffff); b.boxMM(-7.4, 0.72, 0.225, 7.4, 1.0, 0.24, s < 0 ? 0xff4f8a : 0x2fc6d6, F.EMIT); K.word(b, 'MIAMI INTERNATIONAL', 0, 2.1, 0.235, 13.4, 0.95, 0x20324f, false); K.word(b, s < 0 ? 'TERMINAL · DEPARTURES · METRORAIL' : 'ARRIVALS · RENTAL CARS · CONCOURSE D', 0, 1.35, 0.235, 12, 0.4, 0x5a6470, false); }); city.collider(x - 8, z - 2.4, x + 8, z + 2.4, 3.5, 'wall'); }
}
