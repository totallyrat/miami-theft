// The Airport Express (Insider Trading, express.js): six carriages on the real Metrorail line, two rigs you can walk on,
// inside and on the roof. The rear four can be let go of; what's left has first class, a cab and no brakes.
//   rear   C0 luggage · C1 economy · C2 the buffet (a trolley, a hatch in the roof) · C3 the quiet carriage
//   front  C4 first class · C5 the lounge and the cab
// In a rig's own coordinates z + is where it's going, y 0 is the top of the guideway.
import * as THREE from './three.js';
import { G, clamp } from './game.js';
import { GeoBuilder, F } from './models.js';
import { MAT } from './render.js';
import { Rig } from './rig.js';
import { local, world } from './decks.js';
import { railPath } from './metro.js';
import { RAIL } from './map.js';
import * as FN from './furniture.js';
import * as K from './inkit.js';

const PI = Math.PI, PIH = PI / 2;
export const FL = 0.95, CEIL = 3.45, RF = 3.72, HW = 1.72, OW = 1.86, CAR = 14, GAP = 1.2, PITCH = CAR + GAP, DECK = RAIL.y;
export const REAR = [-22.8, -7.6, 7.6, 22.8], FRONT = [-7.6, 7.6], RLEN = 59.6, FLEN = 29.2, APART = RLEN / 2 + GAP + FLEN / 2;
export const ROWS = [-4.95, -3.05, -1.15, 0.75, 2.65, 4.55];
export const HATCH = REAR[2] - 4.0, TROLLEY = REAR[2] - 1.2, HATCH5 = FRONT[1] - 2.4;
const WHITE = 0xf3f1ec, DUSK = [0x4a2f7a, 0x8a3a86, 0xd24a76, 0xf47a4e, 0xffb35a], DARK = 0x23242c, STEEL = 0xaab0b8;

// ---------------------------------------------------------------- one carriage
function carriage(kind, first, last) {
  const b = K.begin(new GeoBuilder()), L = CAR / 2, W0 = FL + 0.82, W1 = FL + 1.98, seats = { eco: 0x2f6a9a, buffet: 0xc4486a, quiet: 0x4a5a78, first: 0x7a5236, lounge: 0x23483d, bag: 0x5a6270 }[kind];
  // outside: white, with an evening painted along the bottom
  b.boxMM(-OW + 0.06, 0.62, -L, OW - 0.06, FL - 0.04, L, DARK, F.METAL, { bottom: true }); b.boxMM(-HW, FL - 0.04, -L, HW, FL, L, kind === 'first' || kind === 'lounge' ? 0x5a2f3f : 0x6a7078, kind === 'first' || kind === 'lounge' ? F.CARPET : F.RUBBER);
  for (const s of [-1, 1]) {
    const a = s > 0 ? HW : -OW, c = s > 0 ? OW : -HW; b.boxMM(a, 0.62, -L, c, W0, L, WHITE, F.METAL); b.boxMM(a, W1, -L, c, CEIL + 0.06, L, WHITE, F.METAL, { bottom: true }); for (let k = 0; k < 5; k++) b.boxMM(s > 0 ? OW : -OW - 0.012, 0.66 + k * 0.11, -L, s > 0 ? OW + 0.012 : -OW, 0.77 + k * 0.11, L, DUSK[k], F.METAL);
    for (let i = 0; i <= 7; i++) { const z = -L + i * CAR / 7, w = i === 0 || i === 7 ? 0.5 : 0.16, z0 = i === 0 ? z : i === 7 ? z - w : z - w / 2; b.boxMM(a, W0, z0, c, W1, z0 + w, WHITE, F.METAL); } b.boxMM(s > 0 ? HW - 0.02 : -HW, W0 - 0.04, -L, s > 0 ? HW : -HW + 0.02, W0, L, STEEL, F.METAL);
    K.onWall(b, s * (OW + 0.012), 0, s * PIH, () => { K.word(b, kind === 'quiet' ? 'QUIET CARRIAGE' : kind === 'buffet' ? 'BUFFET' : kind === 'first' ? 'FIRST CLASS' : 'AIRPORT EXPRESS', 0, W1 + 0.16, 0.006, kind === 'buffet' ? 2.2 : 5.2, 0.26, DUSK[0], false, 1); for (const q of [-5.6, 5.6]) { b.boxMM(q - 0.62, 0.72, 0, q + 0.62, W1 + 0.1, 0.012, 0xdfe2e6, F.METAL); b.boxMM(q - 0.008, 0.72, 0.012, q + 0.008, W1 + 0.1, 0.02, DARK); } });
  }
  // the roof, what's on it, the bogies
  b.boxMM(-OW + 0.04, CEIL + 0.03, -L, OW - 0.04, RF, L, 0xd9dbe0, F.METAL); for (const s of [-1, 1]) b.boxMM(s > 0 ? 1.66 : -1.72, RF, -L, s > 0 ? 1.72 : -1.66, RF + 0.07, L, DUSK[3], F.METAL); FN.rbox(b, -0.72, RF, 0.6, 0.72, RF + 0.55, 3.2, 0.06, 0xc3c8ce, F.METAL); for (let k = 0; k < 6; k++) b.boxMM(-0.62, RF + 0.55, 0.8 + k * 0.4, 0.62, RF + 0.57, 0.98 + k * 0.4, DARK, F.METAL); if (last) for (const z of [-L + 0.4, -L + 1.2]) b.boxMM(-1.5, RF, z, 1.5, RF + 0.015, z + 0.3, 0xf2c14e);
  for (const z of [-L + 2.6, L - 2.6]) { FN.rbox(b, -1.25, 0.2, z - 1.3, 1.25, 0.62, z + 1.3, 0.05, 0x2a2c32, F.METAL); for (const s of [-1, 1]) for (const q of [-0.8, 0.8]) b.cyl(s * 0.93, 0.42, z + q, 0.4, 0.16, 22, 0x4a4e56, F.METAL, 'x'); }
  // both ends: a wall with a doorway, unless it's the nose
  for (const e of [-1, 1]) { if (e > 0 && first) continue; const z0 = e > 0 ? L - 0.12 : -L, z1 = z0 + 0.12; for (const s of [-1, 1]) b.boxMM(s > 0 ? 0.62 : -OW, 0.7, z0, s > 0 ? OW : -0.62, RF, z1, WHITE, F.METAL); b.boxMM(-0.62, FL + 2.12, z0, 0.62, RF, z1, WHITE, F.METAL, { bottom: true }); b.boxMM(-0.62, 0.7, z0, 0.62, FL, z1, DARK, F.METAL); for (const s of [-1, 1]) b.boxMM(s * 0.65 - 0.035, FL, z0 - 0.02, s * 0.65 + 0.035, FL + 2.15, z1 + 0.02, 0xf2c14e, F.METAL); }
  // light, luggage racks, handrails
  for (const s of [-1, 1]) { b.boxMM(s * 0.95 - 0.09, CEIL - 0.03, -L + 0.4, s * 0.95 + 0.09, CEIL, L - 0.4, 0xfff0d4, F.EMIT, { bottom: true }); b.boxMM(s > 0 ? 1.22 : -HW, W1 + 0.06, -L + 0.4, s > 0 ? HW : -1.22, W1 + 0.09, L - 0.4, STEEL, F.METAL, { bottom: true }); b.cyl(s * 1.2, W1 + 0.14, 0, 0.02, CAR - 1, 8, STEEL, F.METAL, 'z'); } b.boxMM(-HW, CEIL, -L + 0.12, HW, CEIL + 0.02, L - 0.12, 0xf7f3ea, 255, { bottom: true });
  const seat = (s, z, dir) => { const x0 = s > 0 ? 0.64 : -1.68, x1 = s > 0 ? 1.68 : -0.64, back = dir > 0 ? z - 0.3 : z + 0.18; FN.rbox(b, x0, FL + 0.32, z - 0.28, x1, FL + 0.48, z + 0.3, 0.05, seats, F.CLOTH); FN.rbox(b, x0, FL + 0.42, back, x1, FL + 1.18, back + 0.13, 0.05, seats, F.CLOTH); b.boxMM(x0 + 0.1, FL, z - 0.18, x1 - 0.1, FL + 0.32, z + 0.18, DARK, F.METAL); FN.rbox(b, x0 + 0.06, FL + 1.0, back - 0.012, x1 - 0.06, FL + 1.2, back + 0.142, 0.03, 0xf7f3ea, F.CLOTH); };
  const table = (s, z) => { b.boxMM(s > 0 ? 0.78 : -HW, FL + 0.7, z - 0.3, s > 0 ? HW : -0.78, FL + 0.75, z + 0.3, 0xe9dcc4, F.WOOD); b.cyl(s * 1.25, FL, z, 0.05, 0.7, 10, STEEL, F.METAL); };
  if (kind === 'eco' || kind === 'quiet') ROWS.forEach((z) => { for (const s of [-1, 1]) seat(s, z, 1); });
  if (kind === 'quiet') for (const [z, a] of [[-L + 0.13, 0], [L - 0.13, PI]]) K.onWall(b, 0, z, a, () => { for (const s of [-1, 1]) { FN.rbox(b, s * 1.17 - 0.46, FL + 1.3, 0, s * 1.17 + 0.46, FL + 1.95, 0.03, 0.02, 0x2f4a7a); K.word(b, s < 0 ? 'SHH' : 'QUIET', s * 1.17, FL + 1.54, 0.034, 0.76, 0.2, 0xffffff, true, 1); } });
  if (kind === 'buffet') { ROWS.forEach((z, i) => { for (const s of [-1, 1]) if (i % 2 === 0) { seat(s, z, 1); table(s, z + 0.95); } else seat(s, z, -1); }); for (const [s, i] of [[-1, 0], [1, 2], [-1, 4], [1, 4]]) { const z = ROWS[i] + 0.95; b.cyl(s * 1.1, FL + 0.75, z, 0.05, 0.11, 12, 0xffffff); b.cyl(s * 1.4, FL + 0.75, z + 0.1, 0.14, 0.014, 18, 0xffffff); b.boxMM(s * 1.4 - 0.09, FL + 0.764, z + 0.03, s * 1.4 + 0.09, FL + 0.83, z + 0.17, 0xe8c890); } }
  if (kind === 'bag') for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { const z = -5.8 + i * 1.35, h = 0.4 + ((i * 7 + (s > 0 ? 3 : 0)) % 5) * 0.17; FN.rbox(b, s * 1.2 - 0.36, FL, z - 0.3, s * 1.2 + 0.36, FL + h, z + 0.3, 0.05, [0x9a2f3f, 0x2f6a9a, 0x3a3f48, 0xd8a33f, 0x4a7a5a][(i + (s > 0 ? 2 : 0)) % 5], F.CLOTH); b.boxMM(s * 1.2 - 0.12, FL + h, z - 0.03, s * 1.2 + 0.12, FL + h + 0.05, z + 0.03, DARK); }
  if (kind === 'first') [[-4.6, 1], [-2.5, -1], [0.7, 1], [2.8, -1]].forEach(([z, d], i) => { for (const s of [-1, 1]) { const x = s * 1.18, bz = d > 0 ? z - 0.42 : z + 0.24; FN.rbox(b, x - 0.46, FL + 0.26, z - 0.36, x + 0.46, FL + 0.5, z + 0.36, 0.07, 0x7a3f4a, F.CLOTH); FN.rbox(b, x - 0.46, FL + 0.4, bz, x + 0.46, FL + 1.22, bz + 0.18, 0.07, 0x7a3f4a, F.CLOTH); for (const q of [-0.46, 0.36]) FN.rbox(b, x + q, FL + 0.4, z - 0.34, x + q + 0.1, FL + 0.7, z + 0.34, 0.03, 0x7a5236, F.WOOD); b.boxMM(x - 0.36, FL, z - 0.26, x + 0.36, FL + 0.26, z + 0.26, DARK, F.METAL); } if (d > 0) for (const s of [-1, 1]) { FN.rbox(b, s * 1.22 - 0.44, FL + 0.66, z + 0.72, s * 1.22 + 0.44, FL + 0.72, z + 1.38, 0.02, 0x7a5236, F.WOOD); b.cyl(s * 1.22, FL, z + 1.05, 0.04, 0.66, 10, 0xc9a24a, F.METAL); b.cyl(s * 1.4, FL + 0.72, z + 1.05, 0.05, 0.05, 12, 0xc9a24a, F.METAL); b.cyl(s * 1.4, FL + 0.77, z + 1.05, 0.1, 0.16, 14, 0xffe2a8, F.EMIT, 'y', 0.06); } void i; });
  if (kind === 'lounge') {
    for (const [s, z0, z1] of [[-1, -6.2, -3.8], [1, -6.2, -3.8], [-1, -1.6, 1.0], [1, -1.6, 1.0]]) { FN.rbox(b, s > 0 ? 1.0 : -HW, FL, z0, s > 0 ? HW : -1.0, FL + 0.46, z1, 0.06, 0x23483d, F.CLOTH); FN.rbox(b, s > 0 ? 1.5 : -HW, FL + 0.4, z0, s > 0 ? HW : -1.5, FL + 0.95, z1, 0.06, 0x23483d, F.CLOTH); } for (const s of [-1, 1]) { FN.rbox(b, s > 0 ? 0.95 : -HW, FL, 2.0, s > 0 ? HW : -0.95, FL + 1.12, 2.5, 0.04, 0x7a5236, F.WOOD); b.boxMM(s > 0 ? 0.92 : -HW, FL + 1.12, 1.96, s > 0 ? HW : -0.92, FL + 1.16, 2.54, 0xe9dcc4, F.STONE); }
    // the cab: a glass wall, a desk of dials, and a lever that used to do something
    const z = 3.6; for (const s of [-1, 1]) b.boxMM(s > 0 ? 0.55 : -HW, FL, z, s > 0 ? HW : -0.55, CEIL, z + 0.1, 0xe9e4da, F.METAL); b.boxMM(-0.55, FL + 2.12, z, 0.55, CEIL, z + 0.1, 0xe9e4da, F.METAL, { bottom: true }); K.onWall(b, 1.12, z, PI, () => { FN.rbox(b, -0.42, FL + 1.4, 0, 0.42, FL + 1.75, 0.03, 0.02, 0xc4232b); K.word(b, 'DRIVER', 0, FL + 1.51, 0.034, 0.66, 0.14, 0xffffff, true, 1); });
    FN.rbox(b, -1.5, FL, 5.0, 1.5, FL + 0.82, 5.8, 0.05, 0x3a3f48, F.METAL); b.quad([-1.5, FL + 0.84, 5.0], [1.5, FL + 0.84, 5.0], [1.5, FL + 1.06, 5.8], [-1.5, FL + 1.06, 5.8], 0x1c1e24, F.METAL); b.quad([1.5, FL + 0.84, 5.0], [-1.5, FL + 0.84, 5.0], [-1.5, FL + 1.06, 5.8], [1.5, FL + 1.06, 5.8], 0x1c1e24, F.METAL); for (let k = 0; k < 7; k++) { const x = -1.2 + k * 0.4; b.cyl(x, FL + 0.96, 5.42, 0.1, 0.04, 18, [0x3dff8b, 0xffd23f, 0xff5a4a][k % 3], F.EMIT); b.cyl(x, FL + 0.95, 5.42, 0.13, 0.04, 18, STEEL, F.METAL); } FN.chair(b, 0.55, FL, 4.35, 0, 0x2a2c32, STEEL);
    // the nose
    const n = 6.0, p = [[-OW, n], [-1.5, L - 0.25], [-0.8, L], [0.8, L], [1.5, L - 0.25], [OW, n]]; for (let i = 0; i < 5; i++) { const [ax, az] = p[i], [cx, cz] = p[i + 1]; const q = (y0, y1, c, f = F.METAL) => { b.quad([cx, y0, cz], [ax, y0, az], [ax, y1, az], [cx, y1, cz], c, f); b.quad([ax, y0, az], [cx, y0, cz], [cx, y1, cz], [ax, y1, az], c, f); }; for (let k = 0; k < 5; k++) q(0.62 + k * 0.17, 0.79 + k * 0.17, DUSK[k]); q(1.47, 1.95, WHITE); q(3.1, RF, DARK); b.quad([ax, RF, az], [cx, RF, cz], [cx * 0.6, RF, n], [ax * 0.6, RF, n], 0xd9dbe0, F.METAL); b.quad([cx, RF, cz], [ax, RF, az], [ax * 0.6, RF, n], [cx * 0.6, RF, n], 0xd9dbe0, F.METAL); }
    for (const s of [-1, 1]) { b.sphere(s * 1.05, 1.68, L - 0.1, 0.17, 0.13, 0.08, 16, 10, 0xfff6e0, F.EMIT); b.boxMM(s > 0 ? 1.44 : -1.56, 1.9, L - 0.3, s > 0 ? 1.56 : -1.44, 3.15, L - 0.2, DARK, F.METAL); } b.push(new THREE.Matrix4().makeTranslation(0, 0, L + 0.012)); FN.rbox(b, -0.74, 3.16, -0.03, 0.74, 3.56, 0.0, 0.02, 0x101114); K.word(b, 'MIA AIRPORT', 0, 3.27, 0.005, 1.36, 0.18, 0xffb23f, true, 1); b.pop();
  }
  return b.build();
}
function bellows() { const b = new GeoBuilder(); for (let k = 0; k < 6; k++) { const z = -GAP / 2 + k * GAP / 6, w = k % 2 ? 0.86 : 0.96; for (const s of [-1, 1]) b.boxMM(s > 0 ? w - 0.05 : -w, FL - 0.1, z, s > 0 ? w : -w + 0.05, FL + 2.3, z + GAP / 6, k % 2 ? 0x2a2c32 : 0x3a3f48, F.RUBBER); b.boxMM(-w, FL + 2.3, z, w, RF - 0.3, z + GAP / 6, k % 2 ? 0x2a2c32 : 0x3a3f48, F.RUBBER, { bottom: true }); } b.boxMM(-0.86, FL - 0.1, -GAP / 2, 0.86, FL, GAP / 2, 0x8a929c, F.METAL, { bottom: true }); b.cyl(0, 0.55, 0, 0.12, GAP + 0.6, 12, 0x4a4e56, F.METAL, 'z'); return b.build(); }

// ---------------------------------------------------------------- what's solid (decks.js plans)
function plan(cars, kinds) {
  const floors = [], walls = [], W = (x0, x1, z0, z1, y0, y1) => walls.push([x0, x1, z0, z1, y0, y1]), n = cars.length, L = CAR / 2;
  cars.forEach((c, i) => {
    const kind = kinds[i], z1 = kind === 'lounge' ? c + 5.0 : c + L; floors.push([c - L, z1, 1.6, 1.6, FL, FL, 0, 2.5]); floors.push([c - L, kind === 'lounge' ? c + 5.9 : c + L, 1.55, 1.55, RF, RF]); if (i < n - 1) { floors.push([c + L - 0.02, c + L + GAP + 0.02, 0.62, 0.62, FL, FL, 0, 2.3]); floors.push([c + L - 0.02, c + L + GAP + 0.02, 0.9, 0.9, RF - 0.3, RF - 0.3]); }
    for (const e of [-1, 1]) { if (e > 0 && kind === 'lounge') continue; const z = e > 0 ? c + L - 0.06 : c - L + 0.06; for (const s of [-1, 1]) W(s > 0 ? 0.62 : -HW, s > 0 ? HW : -0.62, z - 0.06, z + 0.06, FL, CEIL); } W(-0.72, 0.72, c + 0.6, c + 3.2, RF, RF + 0.55);
    if (kind === 'eco' || kind === 'quiet') for (const q of ROWS) for (const s of [-1, 1]) W(s > 0 ? 0.64 : -1.7, s > 0 ? 1.7 : -0.64, c + q - 0.3, c + q + 0.24, FL, FL + 1.18);
    if (kind === 'buffet') ROWS.forEach((q, k) => { for (const s of [-1, 1]) { W(s > 0 ? 0.64 : -1.7, s > 0 ? 1.7 : -0.64, c + q - 0.3, c + q + 0.3, FL, FL + 1.18); if (k % 2 === 0) W(s > 0 ? 0.8 : -1.7, s > 0 ? 1.7 : -0.8, c + q + 0.65, c + q + 1.25, FL, FL + 0.75); } });
    if (kind === 'first') for (const [q, d] of [[-4.6, 1], [-2.5, -1], [0.7, 1], [2.8, -1]]) for (const s of [-1, 1]) { W(s > 0 ? 0.72 : -1.7, s > 0 ? 1.7 : -0.72, c + q - 0.42, c + q + 0.42, FL, FL + 1.2); if (d > 0) W(s > 0 ? 0.8 : -1.7, s > 0 ? 1.7 : -0.8, c + q + 0.72, c + q + 1.38, FL, FL + 0.72); }
    if (kind === 'lounge') { for (const s of [-1, 1]) { for (const [a, e] of [[-6.2, -3.8], [-1.6, 1.0]]) W(s > 0 ? 1.0 : -1.72, s > 0 ? 1.72 : -1.0, c + a, c + e, FL, FL + 0.95); W(s > 0 ? 0.95 : -1.72, s > 0 ? 1.72 : -0.95, c + 1.98, c + 2.52, FL, FL + 1.16); W(s > 0 ? 0.55 : -1.72, s > 0 ? 1.72 : -0.55, c + 3.6, c + 3.7, FL, CEIL); } W(-1.5, 1.5, c + 4.95, c + 5.9, FL, FL + 1.1); }
    if (kind === 'bag') for (const s of [-1, 1]) W(s > 0 ? 0.84 : -1.7, s > 0 ? 1.7 : -0.84, c - 6.2, c + 5.4, FL, FL + 1.1);
  });
  return { floors, walls };
}
// inside a rig: the camera stays on your side of the walls
function keepIn(K, cx, cy, cz, tx, ty, tz) {
  const v = K.v; if (K.y > RF - 0.7) { const b = local(v, cx, cy, cz); if (Math.abs(b[0]) < OW + 0.2 && Math.abs(b[2]) < v.def.len / 2 + 0.2) b[1] = Math.max(b[1], RF + 0.35); else b[1] = Math.max(b[1], 1.2); return world(v, ...b); }
  const a = local(v, tx, ty, tz), b = local(v, cx, cy, cz); a[0] = clamp(a[0], -HW + 0.2, HW - 0.2); a[1] = clamp(a[1], FL + 0.4, CEIL - 0.2); const D = v.plan.walls, N = 14, bad = (x, y, z) => Math.abs(x) > HW - 0.13 || y > CEIL - 0.1 || y < FL + 0.25 || D.some((w) => w[4] < RF - 0.2 && x > w[0] - 0.1 && x < w[1] + 0.1 && y > w[4] - 0.1 && y < w[5] + 0.1 && z > w[2] - 0.12 && z < w[3] + 0.12);
  let k = 0.12; for (let i = 1; i <= N; i++) { const t = i / N; let x = a[0] + (b[0] - a[0]) * t; const y = clamp(a[1] + (b[1] - a[1]) * t, FL + 0.3, CEIL - 0.14), z = a[2] + (b[2] - a[2]) * t; x = clamp(x, -HW + 0.16, HW - 0.16); if (bad(x, y, z)) break; k = t; } const p = a.map((q, i) => q + (b[i] - q) * k); p[0] = clamp(p[0], -HW + 0.16, HW - 0.16); p[1] = clamp(p[1], FL + 0.3, CEIL - 0.14); return world(v, ...p);
}
// can you see from a to b in there? (boxes higher than the line between them)
export function sees(rig, ax, ay, az, bx, by, bz) {
  for (const w of rig.plan.walls) { let t0 = 0, t1 = 1, ok = true; for (const [p, q, lo, hi] of [[ax, bx, w[0], w[1]], [ay, by, w[4], w[5]], [az, bz, w[2], w[3]]]) { const d = q - p; if (Math.abs(d) < 1e-6) { if (p < lo || p > hi) { ok = false; break; } continue; } let a = (lo - p) / d, c = (hi - p) / d; if (a > c) [a, c] = [c, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, c); if (t0 > t1) { ok = false; break; } } if (ok) return false; } return true;
}

export class Train {
  constructor(scene) {
    this.scene = scene; const mk = (cars, kinds, len, name) => { const g = new THREE.Group(); cars.forEach((z, i) => { const m = new THREE.Mesh(carriage(kinds[i], kinds[i] === 'lounge', kinds[i] === 'bag'), MAT.city); m.position.z = z; m.castShadow = true; g.add(m); if (i < cars.length - 1) { const q = new THREE.Mesh(this.bg || (this.bg = bellows()), MAT.city); q.position.z = z + PITCH / 2; g.add(q); } }); scene.add(g); g.visible = false; const r = new Rig({ plan: plan(cars, kinds), len, wid: 3.6, mesh: g, name }); r.keepIn = keepIn; return r; };
    this.rear = mk(REAR, ['bag', 'eco', 'buffet', 'quiet'], RLEN, 'the Airport Express'); this.front = mk(FRONT, ['first', 'lounge'], FLEN, 'the Airport Express');
    { const b = new GeoBuilder(); for (const s of [-1, 1]) b.boxMM(s > 0 ? 0.44 : -0.46, 0.14, -0.62, s > 0 ? 0.46 : -0.44, 1.02, 0.62, STEEL, F.METAL); for (const y of [0.16, 0.52, 0.88]) b.boxMM(-0.45, y, -0.62, 0.45, y + 0.03, 0.62, STEEL, F.METAL, { bottom: true }); for (const s of [-1, 1]) for (const z of [-0.5, 0.5]) b.cyl(s * 0.36, 0.07, z, 0.07, 0.05, 12, 0x1a1a1e, F.RUBBER, 'x'); b.boxMM(-0.47, 0.98, -0.68, 0.47, 1.03, -0.62, DUSK[3], F.METAL); for (let k = 0; k < 12; k++) { b.boxMM(-0.38 + (k % 4) * 0.21, 0.91, -0.5 + (k / 4 | 0) * 0.36, -0.22 + (k % 4) * 0.21, 1.0, -0.28 + (k / 4 | 0) * 0.36, [0xe8c890, 0xc4486a, 0x6fbf8a][k % 3]); b.cyl(-0.32 + (k % 4) * 0.21, 0.55, -0.42 + (k / 4 | 0) * 0.36, 0.05, 0.2, 10, [0xf47a4e, 0x2f6a9a, 0xffd23f][k % 3], F.METAL); } this.trolley = new THREE.Mesh(b.build(), MAT.city); this.rear.mesh.add(this.trolley); }
    // the hatches: shut until somebody opens one
    { const b = new GeoBuilder(); FN.rbox(b, -0.5, 0, -0.5, 0.5, 0.09, 0.5, 0.03, 0xf2c14e, F.METAL); b.boxMM(-0.3, 0.09, 0.2, 0.3, 0.14, 0.26, DARK, F.METAL); const g = b.build(); this.hatch = new THREE.Mesh(g, MAT.city); this.hatch.position.set(0, RF, HATCH); this.rear.mesh.add(this.hatch); this.hatch5 = new THREE.Mesh(g, MAT.city); this.hatch5.position.set(0, RF, FRONT[1] - 2.4); this.front.mesh.add(this.hatch5); }
    { const b = new GeoBuilder(); b.boxMM(-0.04, 0, -0.04, 0.04, 0.5, 0.04, STEEL, F.METAL); b.sphere(0, 0.54, 0, 0.09, 0.09, 0.09, 14, 10, 0xe0332a, F.METAL); this.lever = new THREE.Mesh(b.build(), MAT.city); this.lever.position.set(-0.55, FL + 0.9, FRONT[1] + 5.2); this.front.mesh.add(this.lever); }
    this.s = 0; this.gap = 0; this.v = 0; this.chutes = []; this.big = null;
    const P = railPath(), lo = P.project(-160, -420), hi = P.len; this.P = P; this.lo = lo + FLEN / 2; this.hi = hi - APART - RLEN / 2 - 4; this.end = P.stations[0].s;
  }
  show(on) { this.rear.mesh.visible = this.front.mesh.visible = !!on; if (G.metro) G.metro.mesh.visible = !on; if (!on) { this.rear.riders.clear(); this.front.riders.clear(); for (const c of this.chutes) this.scene.remove(c.m); this.chutes.length = 0; if (this.big) this.big.visible = false; } }
  // s: where the middle of the front half is on the line (metres from the airport)
  set(s, gap = this.gap) { this.s = s; this.gap = gap; for (const r of [this.front, this.rear]) { const q = this.P.at(r === this.front ? s : s + APART + gap); r.x = q.x; r.z = q.z; r.y = DECK; r.yaw = Math.atan2(-q.dx, -q.dz); } }
  jump(s, gap = this.gap) { this.set(s, gap); for (const r of [this.front, this.rear]) { r.ox = r.oy = r.oz = undefined; r.place(0); } }
  move(dt) { if (!this.front.mesh.visible) return; this.set(this.s - this.v * dt); const j = Math.sin(G.t * 11) * 0.0016 * Math.min(1, this.v / 10), k = Math.sin(G.t * 7.3) * 0.002; for (const r of [this.front, this.rear]) { r.roll = j + (this.lean || 0); r.pitch = k * 0.4; r.place(dt); } this.float(dt); }
  // the direction it's going
  get dir() { const y = this.front.yaw; return [Math.sin(y), Math.cos(y)]; }
  // grey parachutes for the people leaving early; a rather bigger one for the train
  canopy(r, cols) { const n = 16, geo = new THREE.SphereGeometry(r, n, 6, 0, PI * 2, 0, PI * 0.42), c = [], p = geo.attributes.position, col = new THREE.Color(); for (let i = 0; i < p.count; i++) { const u = i % (n + 1); col.set(cols[u % cols.length]).convertSRGBToLinear(); c.push(col.r, col.g, col.b); } geo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })), g = new THREE.Group(); g.add(m); const l = []; for (let k = 0; k < 8; k++) { const a = k / 8 * PI * 2, y = Math.cos(PI * 0.42) * r, q = Math.sin(PI * 0.42) * r; l.push(Math.cos(a) * q, y, Math.sin(a) * q, 0, -r * 1.1, 0); } const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(l, 3)); g.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x2a2c32 }))); return g; }
  eject(c, side) { const m = this.canopy(1.9, [0x8a8f98, 0xb4b8bf]); this.scene.add(m); const [fx, fz] = this.dir, s = side || (Math.random() < 0.5 ? 1 : -1); for (const r of [this.front, this.rear]) r.leave(c); c.deck = null; Object.assign(c, { invulnerable: true, hostile: false }); c.pose.aim = false; c.weapon = null; c.pose.activity = 'canopy'; this.chutes.push({ m, c, t: 0, vx: fz * s * 5 + fx * this.v * 0.5, vz: -fx * s * 5 + fz * this.v * 0.5, vy: 6.5 }); }
  float(dt) { for (const q of [...this.chutes]) { q.t += dt; const k = 1 - Math.exp(-dt * 0.9); q.vx -= q.vx * k; q.vz -= q.vz * k; q.vy += (-2.4 - q.vy) * (1 - Math.exp(-dt * 1.4)); const c = q.c; c.x += q.vx * dt; c.z += q.vz * dt; c.y += q.vy * dt; c.vx = c.vz = c.vy = 0; c.grounded = true; c.floorRef = null; c.pose.activity = 'canopy'; const s = clamp((q.t - 0.15) * 3, 0.05, 1); q.m.scale.setScalar(s); q.m.position.set(c.x, c.y + 1.5 + 2.1 * s, c.z); q.m.rotation.y += dt * 0.4; if (q.t > 9 || c.removed || c.y < 0.2) { this.chutes.splice(this.chutes.indexOf(q), 1); this.scene.remove(q.m); if (!c.removed) G.npc.remove(c); } } }
  brake(k) { if (!this.big) { this.big = this.canopy(5.2, [0xf4ecd8, 0x4a8a5a, 0xf4ecd8, 0xe0a24a]); this.scene.add(this.big); } this.big.visible = k > 0.01; const [x, y, z] = this.front.world(0, FL + 1.4, -FLEN / 2 - 0.3 - 9 * k), [fx, fz] = this.dir; this.big.position.set(x, y + Math.sin(G.t * 5) * 0.25 * k, z); this.big.rotation.order = 'YXZ'; this.big.rotation.set(-PIH, Math.atan2(fx, fz) , 0); this.big.scale.set(Math.max(0.05, k), Math.max(0.05, k), Math.max(0.05, k)); }
}
