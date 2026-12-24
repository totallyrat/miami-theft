// The airfields: Marathon, Key West, Redland and Glades (where they are: map.js AIRFIELDS). Each one has a lit runway,
// a taxiway, an apron, a little terminal, a tower, fuel, shade ports with planes in them, and one enormous hangar you
// can buy. The hangar is a real building you walk into: three aircraft stands, a workshop, a mezzanine with an office,
// a lounge and bunks, catwalks all the way round and a bridge under the roof. The glass lift at the back goes down to
// Pixel's planning room (miaplan.js).
// Two ways of placing things: at(dx, d) = metres along the runway from the hangar's middle, metres from the runway;
// inside the hangar (dx, lz): lz runs from the back wall (-28) to the big door (+28).
import * as THREE from './three.js';
import { G, bus, smooth, dist, fmtMoney, clamp } from './game.js';
import { F, GeoBuilder } from './models.js';
import { AIRFIELDS, HANGAR } from './map.js';
import { MAT } from './render.js';
import { text, textPx, shade } from './archi.js';
import * as FN from './furniture.js';
import * as K from './inkit.js';
import { openShop } from './shopui.js';
import { VEH } from './vehicles.js';

const PI = Math.PI, W = HANGAR.w / 2, D = HANGAR.d / 2, H = HANGAR.h, RISE = 6.5; // half sizes, eaves, how much the roof arches
const UP = 5, TOP = 9.6;                          // the mezzanine and the bridge under the roof
const DOOR = { w: 60, h: 12 }, SIDE = { z: -16.5, w: 7, h: 4.4 }; // the big door; the car door in the wall by the car park
const SKIN = 0xe4e8ec, STEEL = 0x8f979f, DARK = 0x2b2f36, FLOOR = 0xb4b8bd, WHITE = 0xf0f0ea, YEL = 0xf2c230;
const Y = { grass: 0.022, road: 0.026, sh: 0.03, taxi: 0.036, apron: 0.034, rw: 0.044, mark: 0.056 };
export const STANDS = [[-20, 9], [0, 5], [20, 9]];  // where planes stand inside (dx, lz)
export const LIFT = { r: 3.2, z0: -28, z1: -21.6 }; // the glass shaft at the back
export const PLANES = [
  { type: 'cessna', price: 180000, line: 'Slow, forgiving, goes anywhere. Everybody learns on one.' },
  { type: 'stunt', price: 340000, line: 'Turns on a coin and climbs like it\'s late for something.' },
  { type: 'jet', price: 2400000, line: 'Eight leather seats. End to end of the map in half a minute.' },
];
const COLS = [0xf6f4ee, 0x111318, 0xd62828, 0x1d4fd8, 0xff5fa2, 0xffd23f, 0x2bb24c, 0xff7b1a, 0x7a3fe0, 0x8f979f];

// ------------------------------------------------------------------ geometry
export function airfield(city, A) {
  const s = A.side, at = (dx, d) => [A.hx + dx, A.z + s * d], yaw = A.hangar.yaw;
  const G0 = (dx0, d0, dx1, d1, y, c, f) => { const [ax, az] = at(dx0, d0), [bx, bz] = at(dx1, d1); city.groundRect(Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz), y, c, f); };
  const X0 = A.x0 - A.hx, X1 = A.x1 - A.hx, hw = A.w / 2, a0 = A.apron.x0 - A.hx, a1 = A.apron.x1 - A.hx;
  // paint lies in the near-only chunks
  const line = (dx0, d0, dx1, d1, c, y = Y.mark) => { const [ax, az] = at(dx0, d0), [bx, bz] = at(dx1, d1), x0 = Math.min(ax, bx), x1 = Math.max(ax, bx), z0 = Math.min(az, bz), z1 = Math.max(az, bz); city.D((x0 + x1) / 2, (z0 + z1) / 2).quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], c); };
  const obj = (dx, d, a, fn, far = false) => { const [x, z] = at(dx, d), b = far ? city.B(x, z) : city.D(x, z); b.push(new THREE.Matrix4().makeTranslation(x, 0, z).multiply(new THREE.Matrix4().makeRotationY(yaw + a))); fn(b); b.pop(); };
  const wall = (dx, d, rx, rd, h, kind = 'wall', y0 = 0) => { const [x, z] = at(dx, d); return city.collider(x - rx, z - rd, x + rx, z + rd, h, kind, y0); };
  // ---- the ground
  G0(X0 - 18, -hw - 9, X1 + 18, hw + 9, Y.grass, 0x86a05c, F.GRASS);
  G0(a0 - 4, hw + 9, a1 + 4, 92 + HANGAR.d + 8, Y.grass, 0x7f9a58, F.GRASS);
  G0(X0 - 4, -hw - 3, X1 + 4, hw + 3, Y.sh, 0x77756e, F.ASPH);
  G0(X0, -hw, X1, hw, Y.rw, 0x36383c, F.ASPH);
  { const L = X1 - X0; for (let x = X0 + 74; x < X1 - 74; x += 36) line(x, -0.35, x + 20, 0.35, WHITE);
    for (const e of [-1, 1]) line(X0 + 2, e * (hw - 1.1) - 0.35, X1 - 2, e * (hw - 1.1) + 0.35, WHITE);
    for (const [ex, q, num] of [[X0, 1, '09'], [X1, -1, '27']]) {
      for (let k = 0; k < 8; k++) { const o = (k < 4 ? -1 : 1) * (2.2 + (k % 4) * 3.4); line(ex + q * 5, o - 0.9, ex + q * 27, o + 0.9, WHITE); }
      flat(city, num, ...at(ex + q * 44, 0), q > 0 ? -PI / 2 : PI / 2, 1.9, WHITE);
      for (const e of [-1, 1]) for (let k = 0; k < 2; k++) line(ex + q * (92 + k * 40), e * 6 - 1.1, ex + q * (108 + k * 40), e * 6 + 1.1, WHITE);
      for (let k = 0; k < 9; k++) { const [x, z] = at(ex - q * 2, -hw + 1 + k * (A.w - 2) / 8), d = city.D(x, z); d.box(x, 0, z, 0.28, 0.34, 0.28, q > 0 ? 0x30ff60 : 0xff3030, F.EMIT); }
      for (let k = 1; k <= 3; k++) { const [x, z] = at(ex - q * (k * 5 + 2), 0); if (!(x > A.x0 - 22 && x < A.x1 + 22)) continue; const d = city.D(x, z); d.box(x, 0, z, 0.2, 0.6, 7, 0x4a4f56, F.METAL); for (let i = -3; i <= 3; i++) d.box(x, 0.6, z + i, 0.24, 0.18, 0.24, 0xfff6d8, F.EMIT); } }
    for (let x = X0; x <= X1 + 1; x += L / Math.round(L / 34)) for (const e of [-1, 1]) { const [px, pz] = at(x, e * (hw + 1.6)), d = city.D(px, pz); d.cyl(px, 0, pz, 0.1, 0.22, 8, 0x22242a); d.sphere(px, 0.3, pz, 0.14, 0.12, 0.14, 8, 5, 0xfff2cc, F.EMIT); }
    for (let k = 0; k < 4; k++) obj(X0 + 70, -hw - 6 - k * 1.8, 0, (b) => { b.boxMM(-0.5, 0.35, -0.5, 0.5, 0.75, 0.5, 0xe8542f); b.boxMM(-0.52, 0.45, -0.35, -0.5, 0.65, 0.35, k < 2 ? 0xffffff : 0xff3030, F.EMIT); b.box(0, 0, 0, 0.1, 0.35, 0.1, DARK); }); }
  // ---- taxiway, links, the apron with its slab joints
  G0(X0 + 12, 35, X1 - 12, 49, Y.taxi, 0x45484c, F.ASPH); line(X0 + 19, 41.85, X1 - 19, 42.15, YEL);
  for (const lx of [X0 + 19, 0, X1 - 19]) { G0(lx - 7, hw, lx + 7, 35.2, Y.taxi, 0x45484c, F.ASPH); line(lx - 0.15, 0, lx + 0.15, 42, YEL, Y.mark - 0.004); for (const q of [0, 0.7]) line(lx - 7, hw + 6 + q, lx + 7, hw + 6.35 + q, YEL); }
  for (let x = X0 + 14; x < X1 - 12; x += 22) for (const d0 of [34.4, 49.6]) { if (d0 > 40 && x > a0 && x < a1) continue; const [px, pz] = at(x, d0), d = city.D(px, pz); d.box(px, 0, pz, 0.18, 0.28, 0.18, 0x3a6bff, F.EMIT); }
  G0(a0, 48.8, a1, 92, Y.apron, 0xb0ada5, F.WALK); G0(-W - 2, 92, W + 2, 92 + HANGAR.d, Y.apron, 0xa7a59e, F.WALK);
  for (let x = a0 + 9; x < a1; x += 9) line(x - 0.04, 49, x + 0.04, 92, 0x8b8880, Y.apron + 0.006); for (let d = 58; d < 92; d += 9) line(a0, d - 0.04, a1, d + 0.04, 0x8b8880, Y.apron + 0.006);
  for (const [dx] of STANDS) { line(dx - 0.12, 42, dx + 0.12, 92, YEL); }
  // ---- the terminal: glass front to the apron, a wing of a roof, its name
  const TX = 58, TD = 104;
  obj(TX, TD, 0, (b) => {
    b.boxMM(-13, 0, -7.5, 13, 0.25, 7.5, 0xcfcac0, F.STONE); b.boxMM(-12.5, 0.25, -7, 12.5, 4.6, 5.4, 0xf2efe8, F.STUCCO); b.boxMM(-12.5, 0.7, 5.41, 12.5, 4.1, 5.5, 0x35566c, F.CURTAIN); for (let x = -12.5; x <= 12.6; x += 2.5) b.boxMM(x - 0.07, 0.25, 5.4, x + 0.07, 4.6, 5.62, 0xd9dde2, F.METAL);
    b.hexa([[-15, 4.7, -8.6], [15, 4.7, -8.6], [15, 5.7, 9.4], [-15, 5.7, 9.4], [-15, 5.1, -8.6], [15, 5.1, -8.6], [15, 6.0, 9.4], [-15, 6.0, 9.4]], 0xfafaf6); b.boxMM(-15, 5.68, 9.38, 15, 6.02, 9.46, A.accent, F.EMIT);
    for (const x of [-13.6, -4.6, 4.6, 13.6]) b.cyl(x, 0.2, 8.4, 0.13, 5.35, 10, 0xd9dde2, F.METAL);
    text(b, A.name.toUpperCase(), 0, 6.5, 8.9, textPx(A.name.toUpperCase(), 26, 1.5), A.accent, F.EMIT); b.boxMM(-13, 6.35, 8.75, 13, 6.42, 8.85, 0xd9dde2, F.METAL);
    b.boxMM(-1.4, 0.25, 5.5, 1.4, 2.9, 5.66, 0x24303a, F.GLASS); b.boxMM(-2, 0, 7.5, 2, 0.12, 9, 0xcfcac0, F.STONE); K.word(b, 'ARRIVALS', 0, 3.05, 5.68, 2.4, 0.3, 0xffffff);
    for (const x of [-9, 9]) { FN.plant(b, x, 0.25, 6.6, { h: 1.5, kind: 2 }); b.boxMM(x > 0 ? 4 : -7.6, 0.25, 6.3, x > 0 ? 7.6 : -4, 0.7, 6.8, 0x8a5c3c, F.WOOD); }
  }, true); wall(TX, TD - 0.8, 12.6, 6.3, 5, 'building');
  // ---- the tower: a slim shaft, a cab with leaning glass, a beacon on top
  obj(88, TD, 0, (b) => {
    b.boxMM(-3.6, 0, -3.4, 3.6, 3.4, 3.4, 0xf2efe8, F.STUCCO); b.boxMM(-3.7, 3.4, -3.5, 3.7, 3.65, 3.5, A.accent); b.boxMM(-1.9, 3.6, -1.9, 1.9, 17, 1.9, 0xf2efe8, F.STUCCO); for (const q of [-1, 1]) { b.boxMM(q * 1.95 - 0.05, 4, -0.5, q * 1.95 + 0.05, 16.4, 0.5, 0x35566c, F.CURTAIN); b.boxMM(-0.5, 4, q * 1.95 - 0.05, 0.5, 16.4, q * 1.95 + 0.05, 0x35566c, F.CURTAIN); }
    b.cyl(0, 16.6, 0, 3.0, 0.7, 8, 0xd9dde2, F.METAL, 'y', 4.1); b.cyl(0, 17.3, 0, 4.1, 0.9, 8, 0xf2efe8, 255); b.cyl(0, 18.2, 0, 3.9, 2.5, 8, 0x28485c, F.CURTAIN, 'y', 4.5); b.cyl(0, 20.7, 0, 4.9, 0.4, 8, 0xfafaf6); b.cyl(0, 21.1, 0, 4.4, 0.25, 8, A.accent);
    b.cyl(0, 17.3, 0, 4.9, 0.08, 16, STEEL, F.METAL); for (let i = 0; i < 16; i++) { const q = i / 16 * PI * 2; b.box(Math.cos(q) * 4.8, 17.3, Math.sin(q) * 4.8, 0.05, 1, 0.05, STEEL, F.METAL); }
    b.cyl(1.4, 21.3, 0, 0.04, 4.6, 6, 0xb0b5bb, F.METAL); b.cyl(-1.2, 21.3, 0.6, 0.05, 2.2, 6, 0xb0b5bb, F.METAL); b.box(0, 21.3, 0, 0.7, 0.7, 0.7, 0x30ff80, F.EMIT); b.box(1.4, 25.9, 0, 0.22, 0.22, 0.22, 0xff2020, F.EMIT);
    b.boxMM(-0.6, 0, 3.4, 0.6, 2.2, 3.46, 0x4a5058, F.METAL); K.word(b, A.code + ' TWR', 0, 2.45, 3.47, 2, 0.34, 0xffffff);
  }, true); wall(88, TD, 3.6, 3.4, 3.6, 'building'); wall(88, TD, 1.95, 1.95, 21, 'building');
  // ---- shade ports for the little planes
  for (const dx of [-54, -70]) {
    obj(dx, 104, 0, (b) => { for (const px of [-7, 7]) for (const pz of [-5.5, 5.5]) b.cyl(px, 0, pz, 0.13, 4.2 + (pz > 0 ? 0.6 : 0), 10, 0xd9dde2, F.METAL); b.hexa([[-7.6, 4.2, -6.4], [7.6, 4.2, -6.4], [7.6, 4.9, 6.4], [-7.6, 4.9, 6.4], [-7.6, 4.34, -6.4], [7.6, 4.34, -6.4], [7.6, 5.04, 6.4], [-7.6, 5.04, 6.4]], 0xf6f4ee, F.METAL); b.boxMM(-7.6, 4.86, 6.36, 7.6, 5.08, 6.44, A.accent); }, true);
    for (const px of [-7, 7]) for (const pz of [-5.5, 5.5]) wall(dx + px, 104 + pz, 0.16, 0.16, 4.2, 'pole'); G0(dx - 7.5, 91, dx + 7.5, 111, Y.apron, 0xa7a59e, F.WALK);
  }
  // ---- fuel: a tank on cradles behind a bund, a pump, hoses
  obj(-60, 126, 0, (b) => { b.boxMM(-6, 0, -3, 6, 0.5, 3, 0xb9b4aa, F.STONE); b.cyl(-4.6, 1.9, 0, 1.4, 9.2, 24, 0xf4f4f0, F.METAL, 'x'); for (const x of [-3, 3]) b.boxMM(x - 0.25, 0.5, -1.2, x + 0.25, 1.2, 1.2, STEEL, F.METAL); b.boxMM(-4, 1.5, 1.38, 4, 2.3, 1.43, A.accent); K.word(b, 'AVGAS 100LL', 0, 1.72, 1.44, 5, 0.42, 0xffffff, false);
    FN.rbox(b, 4.6, 0, 3.6, 5.5, 1.7, 4.3, 0.05, 0xd62828, F.METAL); b.boxMM(4.7, 1.0, 4.3, 5.4, 1.45, 4.33, 0x0c1a14, F.EMIT); K.word(b, 'FUEL', 5.05, 1.5, 4.32, 0.6, 0.12, 0xffffff, false); }, true); wall(-60, 126, 6.1, 3.1, 3.4, 'building');
  // ---- windsock, floodlights, the fence with its gate sign, the car park
  obj(X1 - 60, hw + 15, 0, (b) => { b.cyl(0, 0, 0, 0.09, 6.4, 8, 0xd9dde2, F.METAL); for (let k = 0; k < 5; k++) b.cyl(0.1 + k * 0.55, 6.1 - k * 0.1, 0, 0.42 - k * 0.055, 0.55, 12, k % 2 ? 0xf6f2ea : 0xff6a1a, F.CLOTH, 'x', 0.365 - k * 0.055); });
  for (const dx of [a0 + 3, -W - 5, W + 6.5, a1 - 3]) obj(dx, 92.5, 0, (b) => { b.cyl(0, 0, 0, 0.16, 11, 10, STEEL, F.METAL, 'y', 0.1); b.boxMM(-1.1, 10.8, -0.12, 1.1, 11, 0.12, STEEL, F.METAL); for (const x of [-0.75, 0, 0.75]) { b.boxMM(x - 0.28, 11, 0.02, x + 0.28, 11.5, 0.3, 0xdfe3e6, F.METAL); b.boxMM(x - 0.24, 11.04, 0.3, x + 0.24, 11.46, 0.33, 0xfff6d8, F.EMIT); } }), wall(dx, 92.5, 0.2, 0.2, 11, 'pole');
  G0(40, 118, 100, 152, Y.road, 0x47494d, F.ASPH); G0(63, 150, 77, Math.abs((A.side > 0 ? A.drive.z1 : A.drive.z0) - A.z), Y.road, 0x47494d, F.ASPH); G0(W, 128, 41, 145, Y.road, 0x47494d, F.ASPH);
  for (const [d0, d1] of [[119, 124.5], [145.5, 151]]) for (let x = 46; x <= 97; x += 3) if (!(d0 > 130 && x > 61 && x < 79)) line(x - 0.06, d0, x + 0.06, d1, WHITE, Y.road + 0.01);
  const fence = (dx0, d0, dx1, d1) => { const [ax, az] = at(dx0, d0), [bx, bz] = at(dx1, d1), L = Math.hypot(bx - ax, bz - az), n = Math.ceil(L / 4), b = city.D((ax + bx) / 2, (az + bz) / 2); for (let i = 0; i <= n; i++) b.cyl(ax + (bx - ax) * i / n, 0, az + (bz - az) * i / n, 0.05, 2.2, 6, STEEL, F.METAL);
    for (const y of [0.15, 0.55, 0.95, 1.35, 1.75, 2.1]) b.boxMM(Math.min(ax, bx) - 0.025, y, Math.min(az, bz) - 0.025, Math.max(ax, bx) + 0.025, y + 0.05, Math.max(az, bz) + 0.025, STEEL, F.METAL); city.collider(Math.min(ax, bx) - 0.1, Math.min(az, bz) - 0.1, Math.max(ax, bx) + 0.1, Math.max(az, bz) + 0.1, 2.3, 'wall'); };
  const back = 92 + HANGAR.d + 5; fence(a0 - 4, 96, a0 - 4, back); fence(a0 - 4, back, 60, back); fence(80, back, a1 + 3, back); fence(a1 + 3, 96, a1 + 3, back);
  obj(82, back + 1.5, PI, (b) => { b.boxMM(-3.4, 0, -0.35, 3.4, 0.5, 0.35, 0xcfcac0, F.STONE); b.boxMM(-3.2, 0.5, -0.12, 3.2, 2.1, 0.12, DARK); b.boxMM(-3.2, 2.1, -0.14, 3.2, 2.2, 0.14, A.accent, F.EMIT); K.word(b, A.name.toUpperCase(), 0, 1.25, 0.14, 5.8, 0.52, 0xffffff); K.word(b, 'HANGAR · FUEL · FLYING SCHOOL', 0, 0.8, 0.14, 5, 0.22, 0xc9ced6, false); });
  for (const [dx, d] of [[42, 116], [100, 116], [102, 150], [44, 99], [74, 114]]) { const [x, z] = at(dx, d); city.palmAt(x, z, 8 + (dx % 3)); }
  hangar(city, A);
}
function flat(city, str, x, z, yaw, px, col) { const b = city.D(x, z); b.push(new THREE.Matrix4().makeTranslation(x, Y.mark, z).multiply(new THREE.Matrix4().makeRotationY(yaw)).multiply(new THREE.Matrix4().makeRotationX(-PI / 2)).multiply(new THREE.Matrix4().makeScale(1, 2.4, 1))); text(b, str, 0, -px * 2.5, 0, px, col, 255); b.pop(); }

// the hangar's own frame: (dx, lz) → the world. dx always grows towards the car park; the big door is at lz = +28
export function place(A) {
  const g = A.hangar, s = A.side, m = s > 0 ? -1 : 1; // m: the drawing frame is turned, so its x runs the other way
  const at = (dx, lz) => [g.x + dx, g.z - s * lz];
  const rect = (x0, z0, x1, z1) => { const [ax, az] = at(x0, z0), [bx, bz] = at(x1, z1); return { x0: Math.min(ax, bx), x1: Math.max(ax, bx), z0: Math.min(az, bz), z1: Math.max(az, bz) }; };
  const inv = (x, z) => [x - g.x, (g.z - z) * s];
  return { g, s, m, at, rect, inv, yaw: g.yaw };
}
function hangar(city, A) {
  const P = place(A), { g, m, rect } = P, T = new THREE.Matrix4().makeTranslation(g.x, 0, g.z).multiply(new THREE.Matrix4().makeRotationY(g.yaw));
  const b = city.B(g.x, g.z), d = city.D(g.x, g.z), i = city.I(g.x, g.z), gl = city.extra ? city.Gl(g.x, g.z) : null, AC = A.accent; i.sg = d.sg; const deco = !city.plain;
  const see = (A.glass = new GeoBuilder()), pane = (x0, y0, z0, x1, y1, z1) => see.quad([m * x0, y0, z0], [m * x1, y0, z1], [m * x1, y1, z1], [m * x0, y1, z0], 0xffffff);
  for (const q of [b, d, i, gl, see]) if (q) q.push(T);
  const bx = (q, x0, y0, z0, x1, y1, z1, c, f = 255, o) => q.boxMM(Math.min(m * x0, m * x1), y0, Math.min(z0, z1), Math.max(m * x0, m * x1), y1, Math.max(z0, z1), c, f, o);
  const on = (q, dx, lz, yaw, fn, y = 0) => FN.at(q, m * dx, y, lz, m > 0 ? yaw : -yaw, fn); // yaw: 0 looks at the big door, π/2 at the car park side
  const col = (x0, z0, x1, z1, h, y0 = 0, kind = 'building') => { const r = rect(x0, z0, x1, z1); return city.collider(r.x0, r.z0, r.x1, r.z1, h, kind, y0); };
  const plat = (x0, z0, x1, z1, y) => city.map.plats.add({ ...rect(x0, z0, x1, z1), y });
  const ramp = (x0, z0, x1, z1, ax, ya, yb) => { // ya at the low end of ax in hangar coordinates
    const r = rect(x0, z0, x1, z1), w = ax === 'x' ? 'x' : 'z', up = ax === 'x' ? true : P.s < 0; city.map.plats.add({ ...r, ax: w, y0: up ? ya : yb, y1: up ? yb : ya }); };
  const BT = { bottom: true };
  // ---- shell: corrugated walls with a coloured band, columns, an arched roof on trusses, skylights
  const t = 0.35, wallX = (x, z0, z1, y0, y1) => { const o = Math.sign(x); bx(b, x - o * t, y0, z0, x, y1, z1, SKIN, 255, BT); };
  wallX(-W, -D, D, 0, H); wallX(W, -D, SIDE.z - SIDE.w / 2, 0, H); wallX(W, SIDE.z + SIDE.w / 2, D, 0, H); wallX(W, SIDE.z - SIDE.w / 2, SIDE.z + SIDE.w / 2, SIDE.h, H);
  bx(b, -W, 0, -D, W, H, -D + t, SKIN, 255, BT); bx(b, -W, DOOR.h, D - t, W, H, D, SKIN, 255, BT); for (const e of [-1, 1]) bx(b, e * W, 0, D - t, e * DOOR.w / 2, DOOR.h, D, SKIN, 255, BT);
  for (const e of [-1, 1]) { bx(b, e * (W + 0.02), 2.2, -D, e * (W + 0.05), 3.4, e > 0 ? SIDE.z - SIDE.w / 2 - 0.2 : D, AC); if (e > 0) bx(b, W + 0.02, 2.2, SIDE.z + SIDE.w / 2 + 0.2, W + 0.05, 3.4, D, AC); bx(b, e * (W + 0.02), 3.6, -D, e * (W + 0.05), 3.8, e > 0 ? SIDE.z - SIDE.w / 2 - 0.2 : D, 0xffffff); }
  bx(b, -W, 2.2, -D - 0.05, W, 3.4, -D - 0.02, AC);
  if (deco) for (const e of [-1, 1]) for (let z = -D + 1; z < D; z += 1.4) if (!(e > 0 && Math.abs(z - SIDE.z) < SIDE.w / 2 + 0.3)) bx(d, e * W, 0, z - 0.05, e * (W + 0.09), H, z + 0.05, shade(SKIN, 0.86), 255);
  const N = 16, yr = (k) => H + Math.sin(k * PI) * RISE, inner = 0xe9ebed;
  for (let k = 0; k < N; k++) {
    const ka = k / N, kb = (k + 1) / N, xa = -W + 2 * W * ka, xb = -W + 2 * W * kb, ya = yr(ka), yb = yr(kb), sky = k === 4 || k === 11;
    b.quad([xa, ya, D + 1.4], [xb, yb, D + 1.4], [xb, yb, -D - 1], [xa, ya, -D - 1], k % 2 ? 0xb9bfc5 : 0xc6ccd1, 255);
    b.quad([xa, ya - 0.35, -D], [xb, yb - 0.35, -D], [xb, yb - 0.35, D], [xa, ya - 0.35, D], inner);
    if (sky) for (let z = -20; z < 22; z += 14) i.quad([xa, ya - 0.37, z], [xb, yb - 0.37, z], [xb, yb - 0.37, z + 8], [xa, ya - 0.37, z + 8], 0xdff2ff, F.EMIT);
    for (const [z, e] of [[D, 1], [-D, -1]]) { const ia = Math.max(H, ya - 0.35), ib = Math.max(H, yb - 0.35); if (e > 0) { b.quad([xa, H, z], [xb, H, z], [xb, yb, z], [xa, ya, z], SKIN, 255); b.quad([xb, H, z - t], [xa, H, z - t], [xa, ia, z - t], [xb, ib, z - t], inner); } else { b.quad([xb, H, z], [xa, H, z], [xa, ya, z], [xb, yb, z], SKIN, 255); b.quad([xa, H, z + t], [xb, H, z + t], [xb, ib, z + t], [xa, ia, z + t], inner); } }
    b.quad([xa, ya - 0.35, D + 1.4], [xb, yb - 0.35, D + 1.4], [xb, yb, D + 1.4], [xa, ya, D + 1.4], AC);
  }
  for (let z = -D + 7; z < D; z += 10.5) for (let k = 0; k < N; k++) { const ka = k / N, kb = (k + 1) / N, xa = -W + 2 * W * ka, xb = -W + 2 * W * kb, ya = yr(ka) - 0.4, yb = yr(kb) - 0.4; if (Math.abs(xa) > W - 0.1 && k > 0) continue; i.hexa([[xa, ya - 0.35, z - 0.15], [xb, yb - 0.35, z - 0.15], [xb, yb - 0.35, z + 0.15], [xa, ya - 0.35, z + 0.15], [xa, ya, z - 0.15], [xb, yb, z - 0.15], [xb, yb, z + 0.15], [xa, ya, z + 0.15]], STEEL, 255); }
  for (let z = -D + 7; z < D; z += 10.5) for (const e of [-1, 1]) if (!(e > 0 && Math.abs(z - SIDE.z) < SIDE.w / 2 + 0.5)) bx(i, e * (W - t), 0, z - 0.2, e * (W - t - 0.4), H, z + 0.2, STEEL, 255);
  col(-W, -D, -W + t, D, H); col(W - t, -D, W, SIDE.z - SIDE.w / 2, H); col(W - t, SIDE.z + SIDE.w / 2, W, D, H); col(W - t, SIDE.z - SIDE.w / 2, W, SIDE.z + SIDE.w / 2, H, SIDE.h); col(-W, -D, W, -D + t, H); col(-W, D - t, W, D, H, DOOR.h); for (const e of [-1, 1]) col(e * W, D - t, e * DOOR.w / 2, D, DOOR.h);
  col(-W, -D, W, D, H + RISE, H + 0.4);
  // the name over the door, on the back and on the roof
  b.boxMM(-19, H - 1.9, D, 19, H + 1.6, D + 0.12, DARK); text(b, A.name.toUpperCase(), 0, H - 0.6, D + 0.16, textPx(A.name.toUpperCase(), 35, 1.9), 0xffffff, F.EMIT); b.boxMM(-19, H - 2.05, D, 19, H - 1.9, D + 0.2, AC, F.EMIT);
  on(b, 0, -D - 0.03, PI, (q) => { text(q, A.name.toUpperCase(), 0, 9, 0.05, textPx(A.name.toUpperCase(), 40, 2), shade(AC, 0.9), 255); });
  for (let x = -28; x <= 28; x += 8) { d.boxMM(x - 0.5, DOOR.h + 0.5, D, x + 0.5, DOOR.h + 0.7, D + 1.1, STEEL, 255); d.boxMM(x - 0.42, DOOR.h + 0.44, D + 0.3, x + 0.42, DOOR.h + 0.5, D + 1.0, 0xfff2cc, F.EMIT, BT); }
  bx(d, W, SIDE.h + 0.25, SIDE.z - 4.2, W + 1.5, SIDE.h + 0.45, SIDE.z + 4.2, AC); bx(d, W + 0.4, SIDE.h + 0.17, SIDE.z - 3, W + 1.1, SIDE.h + 0.25, SIDE.z + 3, 0xfff2cc, F.EMIT, BT);
  // ---- the floor: polished, stands painted on it, a walkway along the back
  const fl = (x0, z0, x1, z1, y, c, f = 255) => { const a = Math.min(m * x0, m * x1), e = Math.max(m * x0, m * x1); i.quad([a, y, z1], [e, y, z1], [e, y, z0], [a, y, z0], c, f); };
  fl(-W + t, -D + t, W - t, D, 0.05, FLOOR, F.STONE); fl(-W + t, -17, W - t, -15.4, 0.055, 0x4a5058, F.STONE);
  STANDS.forEach(([dx, lz], k) => { for (const e of [-1, 1]) fl(dx + e * 8.6 - 0.1, lz - 11, dx + e * 8.6 + 0.1, lz + 10, 0.056, AC); for (const e of [-11, 9.8]) fl(dx - 8.6, lz + e, dx + 8.6, lz + e + 0.2, 0.056, AC); fl(dx - 0.12, lz - 7, dx + 0.12, D + 1, 0.056, YEL); fl(dx - 1.4, lz - 7.3, dx + 1.4, lz - 7, 0.056, YEL); i.push(new THREE.Matrix4().makeTranslation(m * dx, 0.06, lz + 8.2).multiply(new THREE.Matrix4().makeRotationX(-PI / 2))); text(i, String(k + 1), m > 0 ? -6.6 : 6.6, -1, 0, 0.4, WHITE, 255); i.pop(); });
  if (deco) K.hazard(i, -30, D - 1.3, 30, D - 0.6, 0.057);
  // ---- lamps: high bays under the trusses
  const lights = []; for (const x of [-26, -13, 0, 13, 26]) for (const z of [-19, -6, 7, 20]) { const y = yr((x + W) / (2 * W)) - 1.3; i.cyl(x, y, z, 0.5, 0.35, 14, DARK, F.METAL, 'y', 0.2); i.cyl(x, y - 0.03, z, 0.46, 0.04, 14, 0xfff6e2, F.EMIT); i.cyl(x, y + 0.3, z, 0.02, 0.9, 5, DARK); if ((x === -13 || x === 13 || x === 0) && z !== -19 || Math.abs(x) === 26 && z === -19) lights.push(...P.at(m * x, z).reduce((a, v, k) => (k ? [a[0], 11.5, v] : [v]), [])); }
  // ---- the mezzanine, the side walks and the bridge under the roof
  const MZ = -17, deck = (x0, z0, x1, z1, y) => { bx(i, x0, y - 0.28, z0, x1, y, z1, 0xb7bcc1, 255, BT); bx(i, x0, y, z0, x1, y + 0.012, z1, 0x73787d, 255); plat(x0, z0, x1, z1, y + 0.01); };
  const L = LIFT; deck(-W + t, -D + t, -L.r, MZ, UP); deck(L.r, -D + t, W - t, MZ, UP); deck(-L.r, L.z1, L.r, MZ, UP);
  for (const e of [-1, 1]) deck(e * (W - t), MZ, e * 29.6, 22, UP); deck(-29.6, -5.2, 29.6, -2.6, TOP); for (const e of [-1, 1]) deck(e * (W - t), -5.2, e * 29.6, -2.6, TOP);
  // stairs: two up to the mezzanine, one each side up to the bridge
  const steps = (x0, z0, x1, z1, ax, ya, yb) => { // ax 'x' or 'z': the way it climbs (ya at the low end)
    ramp(x0, z0, x1, z1, ax, ya, yb); const lo = ax === 'x' ? Math.min(x0, x1) : Math.min(z0, z1), hi = ax === 'x' ? Math.max(x0, x1) : Math.max(z0, z1), n = Math.round(Math.abs(yb - ya) / 0.2);
    for (let k = 0; k < n; k++) { const a = lo + (hi - lo) * k / n, e = lo + (hi - lo) * (k + 1) / n, y = ya + (yb - ya) * (yb > ya ? k + 1 : k) / n; if (ax === 'x') bx(i, a, y - 0.05, z0, e, y, z1, 0x73787d, 255, BT); else bx(i, x0, y - 0.05, a, x1, y, e, 0x73787d, 255, BT); }
    const S = (p, q) => (ax === 'x' ? [m * (p ? hi : lo), 0, q ? z1 : z0] : [m * (q ? x1 : x0), 0, p ? hi : lo]); for (const q of [0, 1]) { const A0 = S(0, q), B0 = S(1, q); beam(i, [A0[0], ya - 0.12, A0[2]], [B0[0], yb - 0.12, B0[2]], 0.09, 0.3, STEEL); beam(i, [A0[0], ya + 1.05, A0[2]], [B0[0], yb + 1.05, B0[2]], 0.05, 0.05, AC); for (let k = 0; k <= 6; k++) { const f = k / 6, x = A0[0] + (B0[0] - A0[0]) * f, z = A0[2] + (B0[2] - A0[2]) * f, y = ya + (yb - ya) * f; i.box(x, y, z, 0.04, 1.05, 0.04, STEEL, 255); } } };
  steps(-24, MZ, -14, MZ + 2, 'x', UP, 0.05); deck(-26.4, MZ, -24, MZ + 2, UP);                                 // by the workshop
  steps(27.4, 2, 29.4, 12, 'z', UP, 0.05); deck(27.4, -0.4, 29.6, 2, UP);                                       // by the side wall, near the car door
  steps(32, -2.6, W - t, 7.4, 'z', TOP, UP); steps(-32, -2.6, -W + t, 7.4, 'z', TOP, UP);                       // up to the bridge
  // rails (they keep you on)
  const rail = (x0, z0, x1, z1, y) => { const L2 = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L2 / 2)); for (const h of [0.5, 1.02]) bx(i, Math.min(x0, x1) - 0.025, y + h, Math.min(z0, z1) - 0.025, Math.max(x0, x1) + 0.025, y + h + 0.05, Math.max(z0, z1) + 0.025, h > 0.6 ? AC : STEEL, 255, BT); for (let k = 0; k <= n; k++) i.box(m * (x0 + (x1 - x0) * k / n), y, z0 + (z1 - z0) * k / n, 0.05, 1.05, 0.05, STEEL, 255); bx(i, Math.min(x0, x1) - 0.015, y, Math.min(z0, z1) - 0.015, Math.max(x0, x1) + 0.015, y + 0.12, Math.max(z0, z1) + 0.015, YEL, 255); col(Math.min(x0, x1) - 0.06, Math.min(z0, z1) - 0.06, Math.max(x0, x1) + 0.06, Math.max(z0, z1) + 0.06, y + 1.05, y + 0.02, 'rail'); };
  rail(-29.6, MZ, -26.4, MZ, UP); rail(-26.4, MZ, -26.4, MZ + 2, UP); rail(-26.4, MZ + 2, -24, MZ + 2, UP); rail(-24, MZ, 29.6, MZ, UP);
  rail(-29.6, MZ, -29.6, 22, UP); rail(-29.6, 22, -W + t, 22, UP); rail(29.6, MZ, 29.6, -0.4, UP); rail(29.6, 2, 29.6, 22, UP); rail(29.6, 22, W - t, 22, UP); rail(27.4, -0.4, 29.6, -0.4, UP); rail(27.4, -0.4, 27.4, 2, UP);
  for (const e of [-1, 1]) { rail(e * 29.6, -5.2, e * 32, -5.2, TOP); rail(e * 32, -5.2, e * (W - t), -5.2, TOP); rail(e * 29.6, -2.6, e * 32, -2.6, TOP); } rail(-29.6, -5.2, 29.6, -5.2, TOP); rail(-29.6, -2.6, 29.6, -2.6, TOP);
  for (const x of [-20, -8, 8, 20]) { bx(i, x - 0.18, 0, MZ - 0.5, x + 0.18, UP - 0.28, MZ - 0.14, STEEL, 255); K.hazard(i, m * x - 0.2, MZ - 0.52, m * x + 0.2, MZ - 0.12, 0.06); col(x - 0.18, MZ - 0.5, x + 0.18, MZ - 0.14, UP - 0.3, 0, 'pole'); }
  for (const e of [-1, 1]) for (let z = -9; z < 22; z += 10) { bx(i, e * (W - t), UP - 1.4, z - 0.08, e * 29.8, UP - 0.28, z + 0.08, STEEL, 255, BT); }
  for (const x of [-20, 0, 20]) for (const z of [-5.0, -2.8]) i.cyl(m * x, TOP, z, 0.03, yr((x + W) / (2 * W)) - TOP - 0.6, 6, STEEL, 255);
  // light strips under the decks
  for (let x = -28; x <= 28; x += 7) if (Math.abs(x) > 4) K.troffer(i, x, UP - 0.28, -22.5, 2.4, 0.5); 
  // ---- the lift: a glass shaft from the floor to the roof
  { const lit = AC, r = L.r, z0 = -D + t, z1 = L.z1; for (const [x, z] of [[-r, z1], [r, z1], [-r, z0 + 0.2], [r, z0 + 0.2]]) bx(i, x - 0.16, 0, z - 0.16, x + 0.16, H + 3, z + 0.16, 0xd9dde2, F.METAL);
    for (let y = 0; y < H + 2; y += 2.5) { bx(i, -r, y, z1 - 0.06, r, y + 0.08, z1 + 0.06, 0xd9dde2, F.METAL); for (const e of [-1, 1]) bx(i, e * r - 0.06, y, z0, e * r + 0.06, y + 0.08, z1, 0xd9dde2, F.METAL); bx(i, -r - 0.05, y + 0.08, z1 + 0.02, r + 0.05, y + 0.12, z1 + 0.09, lit, F.EMIT); }
    for (const e of [-1, 1]) pane(e * r, 0.1, z0, e * r, H + 2, z1); pane(-r, 2.9, z1, r, UP, z1); pane(-r, UP + 2.9, z1, r, H + 2, z1);
    for (const y of [0, UP]) on(i, 0, z1 + 0.08, 0, (q) => { q.push(new THREE.Matrix4().makeTranslation(0, y, 0)); K.elevator(q, { w: 2.6, h: 2.5, col: 0xb9c0c8, frame: 0x23272e, lit, at: y ? '2' : '1' }); K.word(q, 'PLANNING ROOM ↓', 0, 3.2, 0.12, 3.6, 0.3, 0xffffff); q.boxMM(-r + 0.1, 0.01, 0, -1.8, 2.95, 0.05, 0x23272e, F.STONE); q.boxMM(1.8, 0.01, 0, r - 0.1, 2.95, 0.05, 0x23272e, F.STONE); q.pop(); });
    for (let k = 0; k < 4; k++) i.cyl((k % 2 ? 1 : -1) * 0.5, 0, z0 + 2 + (k > 1 ? 1 : 0), 0.03, H + 3, 6, DARK, F.METAL); col(-r - 0.1, -D, r + 0.1, z1 + 0.1, H); }
  // ---- under the mezzanine: the workshop, stores, a place for cars
  { const z = -D + t;
    on(i, -26, z, 0, (q) => { q.boxMM(-6, 1.0, 0, 6, 2.9, 0.05, 0x39424c); for (let k = 0; k < 40; k++) { const x = -5.6 + (k % 20) * 0.59, y = k < 20 ? 2.1 : 1.35, h = 0.25 + (k * 7 % 5) * 0.08; q.boxMM(x - 0.03, y, 0.05, x + 0.03, y + h, 0.09, [0xc3c8ce, 0xd62828, 0xf2b51d][k % 3], F.METAL); q.boxMM(x - 0.08, y + h, 0.05, x + 0.08, y + h + 0.1, 0.1, 0xc3c8ce, F.METAL); }
      q.boxMM(-6, 0, 0.1, 6, 0.9, 1.0, 0x3b434d, F.METAL); q.boxMM(-6.05, 0.9, 0.05, 6.05, 0.98, 1.05, 0xa9744a, F.WOOD); for (let k = 0; k < 8; k++) q.boxMM(-5.8 + k * 1.5, 0.1, 1.0, -4.5 + k * 1.5, 0.84, 1.03, k % 3 ? AC : 0xd9dde2, F.METAL); K.word(q, 'WORKSHOP', 0, 3.15, 0.06, 5, 0.42, AC); });
    col(-32, z, -20, z + 1.1, 1, 0, 'wall');
    for (const [x, zz] of [[-31.5, -21], [-30.2, -21]]) on(i, x, zz, PI / 2, (q) => { FN.rbox(q, -0.55, 0.12, -0.35, 0.55, 1.15, 0.35, 0.04, 0xc4232b, F.METAL); for (let k = 0; k < 6; k++) q.boxMM(-0.5, 0.2 + k * 0.15, 0.35, 0.5, 0.32 + k * 0.15, 0.37, 0xe4e8ec, F.METAL); }); col(-32, -21.7, -29.7, -20.3, 1.2, 0, 'wall');
    on(i, -16, -22.6, 0.4, (q) => { // a radial engine on a stand
      q.boxMM(-0.9, 0.1, -0.7, 0.9, 0.22, 0.7, YEL, 255); for (const e of [-1, 1]) q.boxMM(e * 0.7 - 0.05, 0.2, -0.1, e * 0.7 + 0.05, 1.3, 0.1, YEL, 255); q.cyl(0, 1.35, -0.35, 0.42, 0.7, 20, 0x5d646c, F.METAL, 'z'); for (let k = 0; k < 9; k++) { const a = k / 9 * PI * 2; q.push(new THREE.Matrix4().makeTranslation(0, 1.35, 0).multiply(new THREE.Matrix4().makeRotationZ(a))); q.cyl(0, 0.35, 0, 0.13, 0.42, 10, 0x8a9096, F.METAL); for (let j = 0; j < 4; j++) q.cyl(0, 0.42 + j * 0.08, 0, 0.17, 0.02, 10, 0x3a3f46, F.METAL); q.pop(); } q.cyl(0, 1.35, 0.35, 0.2, 0.3, 16, 0x9aa0a6, F.METAL, 'z', 0.1); }); col(-17, -23.5, -15, -21.7, 1.9, 0, 'wall');
    for (const x of [9, 12.4]) on(i, x, z, 0, (q) => { for (const h of [0.15, 1.3, 2.45, 3.6]) q.boxMM(-1.5, h, 0.05, 1.5, h + 0.08, 1.15, 0xe8542f, F.METAL); for (const e of [-1.5, 1.45]) for (const zz of [0.05, 1.1]) q.boxMM(e, 0, zz, e + 0.06, 4.2, zz + 0.06, 0x2f5fd0, F.METAL); for (let k = 0; k < 9; k++) { const h = [0.23, 1.38, 2.53][k / 3 | 0], xx = -1 + (k % 3); K.crate(q, xx, h, 0.6, 0, 0.8, 0.6 + (k % 2) * 0.2, 0.8, [0xb98a5a, 0x5a6a3a, 0x6f767d][k % 3]); } }); col(7.4, z, 14, z + 1.25, 4.2, 0, 'wall');
    if (deco) { K.pallet(i, m * 17.4, -25.6, 0, 1); K.barrel(i, m * 19.6, -26.4, 0x2a5a8a); K.barrel(i, m * 20.4, -26.2, 0xc4232b); col(16.4, z, 21, -24.6, 1.4, 0, 'wall'); K.forklift(i, m * 6.2, -19.5, m > 0 ? -0.5 : 0.5); col(5.4, -20.8, 7, -18.4, 2, 0, 'wall'); }
    on(i, W - t, -23.6, -PI / 2, (q) => { K.extinguisher(q, 0.6); K.panelBox(q, -0.6, 1.1); }); on(i, -W + t, -12, PI / 2, (q) => { K.extinguisher(q, 0);  });
    fl(21.6, -27.4, 21.75, -21, 0.056, WHITE); fl(25.2, -27.4, 25.35, -21, 0.056, WHITE); fl(28.8, -27.4, 28.95, -21, 0.056, WHITE); }
  // ---- on the mezzanine: office behind glass, the lounge with a bar, bunks
  { const q0 = i; q0.push(new THREE.Matrix4().makeTranslation(0, UP + 0.012, 0)); const Q = (x, z, a, fn) => on(q0, x, z, a, fn), z = -D + t, HC = 3.6;
    const glassW = (x0, z0, x1, z1) => { bx(q0, Math.min(x0, x1) - 0.03, 0, Math.min(z0, z1) - 0.03, Math.max(x0, x1) + 0.03, 0.1, Math.max(z0, z1) + 0.03, DARK, F.METAL); bx(q0, Math.min(x0, x1) - 0.03, HC - 0.1, Math.min(z0, z1) - 0.03, Math.max(x0, x1) + 0.03, HC, Math.max(z0, z1) + 0.03, DARK, F.METAL, BT); const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 1.8)); for (let k = 0; k <= n; k++) q0.box(m * (x0 + (x1 - x0) * k / n), 0, z0 + (z1 - z0) * k / n, 0.06, HC, 0.06, DARK, F.METAL); pane(x0, UP + 0.1, z0, x1, UP + HC - 0.1, z1); col(Math.min(x0, x1) - 0.06, Math.min(z0, z1) - 0.06, Math.max(x0, x1) + 0.06, Math.max(z0, z1) + 0.06, UP + HC, UP, 'wall'); };
    // the office
    glassW(-33, -19.4, -24.6, -19.4); glassW(-22.8, -19.4, -17, -19.4); glassW(-17, z, -17, -19.4); bx(q0, -W + t, 0.002, z, -17, 0.012, -19.4, 0x3a4450, F.CARPET); bx(q0, -W + t, HC, z, -17, HC + 0.12, -19.3, 0xe9ebed, 255, BT);
    for (const x of [-31, -26, -21]) K.troffer(q0, m * x, HC, -23.6, 1.6, 0.6); Q(-26, -22.6, 0, (q) => { K.desk(q, 0, 0, PI, { w: 2.6, col: 0x6b4a32 }); }); Q(-20.5, z, 0, (q) => FN.shelf(q, 0, 0, 0.2, 0, { w: 2.6 })); Q(-29, z, 0, (q) => { q.boxMM(-3.2, 0.9, 0, 3.2, 2.9, 0.05, 0x15202c); q.boxMM(-3.1, 0.96, 0.05, 3.1, 2.84, 0.06, 0x0f3a5a, F.EMIT); K.word(q, 'DEPARTURES TODAY', 0, 2.45, 0.066, 3, 0.2, 0xffd23f); for (let k = 0; k < 5; k++) { K.word(q, ['MARATHON', 'KEY WEST', 'REDLAND', 'GLADES', 'MIAMI INTL'][k], -1.6, 2.1 - k * 0.24, 0.066, 1.5, 0.14, 0xffffff); K.word(q, ['CLEAR', 'CLEAR', 'WIND 8', 'CLEAR', 'BUSY'][k], 1.8, 2.1 - k * 0.24, 0.066, 0.8, 0.14, k === 4 ? 0xff6a4a : 0x5fe08a); } });
    FN.plant(q0, m * -32.6, 0, -20.4, { h: 1.7, kind: 2 }); FN.plant(q0, m * -18, 0, -20.4, { h: 1.3, kind: 0 }); col(-27.4, -23.2, -24.6, -22, UP + 1, UP, 'wall');
    // the lounge
    Q(-10, -22.8, 0, (q) => { FN.rug(q, 0, 0.004, 0, 0, 6.4, 4.4, shade(AC, 0.8), 0xf0e8dc); }); bx(q0, -16.8, 0.002, z, -3.4, 0.01, -18.2, 0x8a6446, F.WOOD); bx(q0, 3.4, 0.002, z, 16.8, 0.01, -18.2, 0x8a6446, F.WOOD); Q(-10, z, 0, (q) => { q.boxMM(-1.5, 1.2, 0.02, 1.5, 2.9, 0.09, 0x15181c); q.boxMM(-1.44, 1.26, 0.09, 1.44, 2.84, 0.1, 0x16507a, F.EMIT); K.word(q, 'CLEAR SKIES', 0, 2.0, 0.11, 2, 0.24, 0xffffff); for (const x of [-4.6, 4.4]) FN.art(q, x, 1.3, 0.03, 0, { w: 2.2, h: 1.4 }); }); Q(-10, z, 0, (q) => FN.tvUnit(q, 0, 0, 0.02, 0, { w: 2.6 })); Q(-10, -21.3, PI, (q) => FN.sofa(q, 0, 0, 0, 0, { w: 2.8, n: 3, col: 0x8a4a2a })); Q(-13.2, -23.2, PI / 2, (q) => FN.sofa(q, 0, 0, 0, 0, { w: 1, d: 0.9, n: 1, col: 0x8a4a2a })); Q(-10, -23.2, 0, (q) => FN.table(q, 0, 0, 0, 0, { w: 1.4, d: 0.8, h: 0.42 })); col(-11.5, -21.8, -8.5, -20.8, UP + 0.8, UP, 'wall'); FN.plant(q0, m * -4.4, 0, z + 1, { h: 1.8, kind: 2 });
    Q(9, z, 0, (q) => { q.boxMM(-4, 0, 0.02, 4, 3.2, 0.1, 0x3a2a22, F.WOOD); for (const h of [1.3, 1.8, 2.3]) { q.boxMM(-3.6, h, 0.1, 3.6, h + 0.04, 0.42, 0x6b4a32, F.WOOD); q.boxMM(-3.6, h - 0.02, 0.1, 3.6, h, 0.13, AC, F.EMIT); for (let k = 0; k < 20; k++) q.cyl(-3.4 + k * 0.36, h + 0.04, 0.26, 0.045, 0.24 + (k * 5 % 3) * 0.04, 8, [0x2f6b3f, 0x8a3a1a, 0xd9c08a, 0x3a6a9a, 0xc9ced6][k % 5], F.GLASS); } q.boxMM(-3.6, 0, 1.9, 3.6, 1.05, 2.4, 0x2b2f36, F.WOOD); q.boxMM(-3.75, 1.05, 1.8, 3.75, 1.12, 2.6, 0xe9e2d6, F.STONE); q.boxMM(-3.6, 0.1, 2.4, 3.6, 0.14, 2.43, AC, F.EMIT); for (let k = 0; k < 6; k++) FN.stool(q, -3 + k * 1.2, 0, 3.1, 0.75, 0x8a4a2a); K.word(q, 'THE WHEELS-UP BAR', 0, 2.8, 0.12, 4.4, 0.3, 0xffd9a0); }); col(5.2, z, 12.8, z + 2.7, UP + 1.1, UP, 'wall');
    // bunks and lockers
    glassW(17, z, 17, -21.5); for (const x of [20, 23.4, 26.8]) Q(x, z + 1.2, 0, (q) => FN.bed(q, 0, 0, 0, 0, { w: 1.2, col: k3(x, AC) })); col(18.9, z, 28, z + 2.4, UP + 0.6, UP, 'wall'); Q(W - t, -21.6, -PI / 2, (q) => K.lockers(q, 8, 0x4a6a7a, 1.95, true)); col(W - t - 0.6, -23.8, W - t, -19.4, UP + 2, UP, 'wall');
    q0.pop(); }
  // ---- hanging things: the crane, big slow fans, flags
  bx(i, -W + 1, 12.8, 15.4, W - 1, 13.5, 16.2, YEL, 255, BT); bx(i, 5.4, 12.2, 15.1, 7.2, 12.8, 16.5, DARK, F.METAL, BT); i.cyl(m * 6.3, 9.6, 15.8, 0.025, 2.6, 6, DARK, F.METAL); bx(i, 6.1, 9.2, 15.6, 6.5, 9.65, 16, YEL, 255, BT); text(i, '5 TON', 0, 12.95, 16.22, 0.09, DARK, 255);
  for (const x of [-14, 14]) { i.cyl(x, 14.6, -9, 0.06, 3.4, 8, DARK, F.METAL); i.cyl(x, 14.4, -9, 0.4, 0.3, 14, DARK, F.METAL); for (let k = 0; k < 6; k++) { i.push(new THREE.Matrix4().makeTranslation(x, 14.45, -9).multiply(new THREE.Matrix4().makeRotationY(k * PI / 3 + 0.2))); i.boxMM(0.3, 0, -0.14, 3.6, 0.04, 0.14, 0xd9dde2, F.METAL); i.pop(); } }
  for (const [e, tx, c] of [[-1, A.short.toUpperCase(), AC], [1, 'WHEELS UP', DARK]]) on(i, e * (W - t - 0.05), 8, -e * PI / 2, (q) => { q.boxMM(-9, 7.2, 0, 9, 10.4, 0.06, c, F.CLOTH); text(q, tx, 0, 8, 0.08, textPx(tx, 16, 1.7), 0xffffff, 255); });
  for (const q of [b, d, i, gl, see]) if (q) q.pop();
  A.lights = lights;
}
const k3 = (x, c) => [c, 0x3a4a6a, 0xe9e2d6][Math.round(x) % 3];
// a straight bar from a to c: w thick, h tall
function beam(b, a, c, w, h, col) { const dx = c[0] - a[0], dz = c[2] - a[2], l = Math.hypot(dx, dz) || 1, nx = dz / l * w / 2, nz = -dx / l * w / 2, p = (q, s, y) => [q[0] + nx * s, q[1] + y, q[2] + nz * s]; for (const s of [1, -1]) { const A = [p(a, s, 0), p(c, s, 0), p(c, s, h), p(a, s, h)]; if (s < 0) A.reverse(); b.quad(...A, col); b.quad(...A.slice().reverse(), col); } for (const y of [0, h]) { const A = [p(a, 1, y), p(c, 1, y), p(c, -1, y), p(a, -1, y)]; b.quad(...A, col); b.quad(...A.slice().reverse(), col); } }

// ------------------------------------------------------------------ runtime: owning one, doors, planes, the lift
export class Airfields {
  constructor(scene) {
    this.scene = scene; this.out = new Map(); this.ramp = []; this.t = 0;
    this.list = AIRFIELDS.map((A) => {
      const P = place(A), F0 = { A, P, id: A.id, open: 0, side: 0 }, D0 = (w, h, c) => { const g = new GeoBuilder(), n = Math.round(w / 3); g.boxMM(-w / 2, -h, -0.12, w / 2, 0, 0.12, c); for (let k = 0; k <= n; k++) g.boxMM(-w / 2 + k * w / n - 0.08, -h, -0.18, -w / 2 + k * w / n + 0.08, 0, 0.18, 0x9aa1a8); for (let y = 1; y < h; y += 2) g.boxMM(-w / 2, -y - 0.06, -0.15, w / 2, -y + 0.06, 0.15, 0xb4bac0); g.boxMM(-w / 2, -h, -0.16, w / 2, -h + 0.5, 0.16, YEL); return new THREE.Mesh(g.build(), MAT.lite); };
      F0.big = D0(DOOR.w, DOOR.h, 0xdfe3e7); F0.car = D0(SIDE.w, SIDE.h, 0xdfe3e7);
      { const [x, z] = P.at(0, D - 0.2); F0.big.position.set(x, DOOR.h, z); F0.big.rotation.y = P.yaw; } { const [x, z] = P.at(W - 0.18, SIDE.z); F0.car.position.set(x, SIDE.h, z); F0.car.rotation.y = PI / 2; }
      const r = P.rect(-DOOR.w / 2, D - 0.4, DOOR.w / 2, D), q = P.rect(W - 0.35, SIDE.z - SIDE.w / 2, W, SIDE.z + SIDE.w / 2);
      F0.bigCol = G.city.collider(r.x0, r.z0, r.x1, r.z1, DOOR.h, 'wall'); F0.carCol = G.city.collider(q.x0, q.z0, q.x1, q.z1, SIDE.h, 'wall');
      F0.rect = P.rect(-W, -D, W, D); F0.board = saleBoard(A); const [bx, bz] = P.at(W + 3.2, SIDE.z + 7.4); F0.board.position.set(bx, 0, bz); F0.board.rotation.y = PI / 2; F0.sign = [bx, bz];
      F0.glass = new THREE.Mesh(A.glass.build(), K.glassMat()); F0.glass.matrixAutoUpdate = false; F0.glass.renderOrder = 3; scene.add(F0.glass); A.glass = null;
      for (const m of [F0.big, F0.car, F0.board]) { m.castShadow = m.receiveShadow = true; scene.add(m); }
      const l = []; for (let k = 0; k < (A.lights || []).length; k += 3) l.push(A.lights[k], A.lights[k + 1], A.lights[k + 2]); (this.zones = this.zones || []).push({ x0: F0.rect.x0, x1: F0.rect.x1, z0: F0.rect.z0, z1: F0.rect.z1, lights: l, h: H + 4, hangar: A.id });
      return F0;
    });
    // little planes in the shade ports: anybody's
    for (const { A } of this.list) for (const [dx, type] of [[-54, 'cessna'], [-70, A.id === 'keywest' || A.id === 'glades' ? 'stunt' : 'cessna']]) this.ramp.push({ type, x: A.hx + dx, z: A.z + A.side * 104, yaw: A.hangar.yaw, v: null });
    bus.on('airfieldBought', (id) => { const F0 = this.byId(id); if (F0 && dist(F0.A.hx, F0.A.z, G.player.char.x, G.player.char.z) < 700) this.spawn(F0); });
  }
  byId(id) { return this.list.find((q) => q.id === id) || null; }
  ids() { return G.save.data.airfields || (G.save.data.airfields = []); }
  owned(id) { return this.ids().includes(id); }
  any() { return this.ids().length > 0; }
  planes(id) { const d = G.save.data; d.fieldPlanes = d.fieldPlanes || {}; return (d.fieldPlanes[id] = d.fieldPlanes[id] || []); }
  give(id) { if (this.owned(id)) return false; this.ids().push(id); if (!this.planes(id).length) this.planes(id).push({ type: 'cessna', paint: AIRFIELDS.find((A) => A.id === id).accent }); G.save.dirty(); bus.emit('airfieldBought', id); return true; }
  buy(id) {
    const A = AIRFIELDS.find((q) => q.id === id); if (!A || this.owned(id)) return false;
    if (!G.save.spend(A.price)) { G.ui.toast(`The ${A.short} hangar costs ${fmtMoney(A.price)}`); return false; }
    if (G.qb) G.qb.log(A.price, 'Zamazama Estates', `Hangar · ${A.name}`, 'out'); this.give(id); bus.emit('sound', 'cash'); G.ui.bigText('HANGAR BOUGHT', '#7be0ff', A.name);
    const first = this.ids().length === 1; setTimeout(() => { if (G.phone) G.phone.message('pixel', first ? `you bought the hangar at ${A.short.toLowerCase()}?? perfect. there's a lift at the back. i may have already moved in under it. come down, i want to show you something with a vault in it` : `${A.short.toLowerCase()} too? collecting them all. the lift there goes down to my room as well`); }, 6000); return true;
  }
  // a friend who owns the place (or anyone standing in it) keeps the doors open for the others
  inside(F0, x, z, m = 0) { const r = F0.rect; return x > r.x0 - m && x < r.x1 + m && z > r.z0 - m && z < r.z1 + m; }
  at() { const c = G.player.char; if (G.player.interior || c.x > 4500) return null; return this.list.find((q) => this.inside(q, c.x, c.z)) || null; }
  spawn(F0) {
    if (!this.owned(F0.id)) return;
    this.planes(F0.id).slice(0, STANDS.length).forEach((rec, k) => { const o = this.out.get(rec); if (o && !o.removed && !o.destroyed) return; if (o && !o.removed) G.vehicles.remove(o); const [x, z] = F0.P.at(...STANDS[k]); if (G.vehicles.near(x, z, 5, []).length) return; const v = G.vehicles.spawn(rec.type, x, z, F0.P.yaw, rec.paint); v.owned = true; v.keep = true; v.airport = true; v.field = F0.id; this.out.set(rec, v); });
  }
  store(F0) { // the plane you're sitting in becomes one of the hangar's
    const v = G.player.char.vehicle, L = this.planes(F0.id); if (!v || v.kind !== 'plane' || v.type === 'airliner') return; const p = v.paint && v.paint.getHex ? v.paint.getHex() : 0xffffff; for (const [rec, o] of this.out) if (o === v && L.includes(rec)) return;
    if (L.length >= STANDS.length) { G.ui.toast('All three stands are taken'); return; } for (const [rec, o] of this.out) if (o === v) { for (const q of this.list) { const M = this.planes(q.id), i = M.indexOf(rec); if (i >= 0) M.splice(i, 1); } this.out.delete(rec); }
    const rec = { type: v.type, paint: p }; L.push(rec); v.owned = true; v.keep = true; v.field = F0.id; this.out.set(rec, v); G.save.dirty(); G.ui.toast(`${v.def.name} lives in the ${F0.A.short} hangar now`);
  }
  desk(F0) {
    const L = this.planes(F0.id);
    openShop({ id: 'field:' + F0.id, name: F0.A.short + ' Hangar', line: 'Planes delivered to a free stand, usually before you hang up.', sign: ['#0f2a3f', '#2a7fb0', '#ffffff'], tabs: [['buy', 'Order a plane'], ['mine', 'Parked here', L.length]],
      items: (tab) => (tab === 'mine' ? L.map((r, k) => ({ id: 'm' + k, name: VEH[r.type].name, desc: `On stand ${k + 1}.`, price: 0, pic: `veh:${r.type}:$`, cols: COLS, col: r.paint, own: true, more: [['paint', 'Paint it this colour'], ['sell', `Sell for ${fmtMoney(Math.round((PLANES.find((q) => q.type === r.type) || { price: 100000 }).price * 0.6))}`]] })) : PLANES.map((p) => { const d = VEH[p.type]; return { id: p.type, name: d.name, desc: p.line, price: p.price, pic: `veh:${p.type}:$`, cols: COLS, col: COLS[0], lock: L.length >= STANDS.length ? 'All three stands are taken' : null, specs: [['Top speed', Math.round(d.max * 3.6) + ' km/h', d.max / 145], ['Wingspan', d.span + ' m', d.span / 16], ['Toughness', '', d.hp / 1700]] }; })),
      none: 'Nothing parked here yet.',
      buy: (it, { act, col }) => { if (it.id[0] === 'm' && L[+it.id.slice(1)]) { const r = L[+it.id.slice(1)], o = this.out.get(r); if (act === 'paint') { r.paint = col; if (o && o.paint) o.paint.setHex(col); G.save.dirty(); G.ui.toast('Painted'); return 1; } if (act === 'sell') { if (o && o.driver) { G.ui.toast('Somebody is sitting in it'); return 1; } const p = Math.round((PLANES.find((q) => q.type === r.type) || { price: 100000 }).price * 0.6); L.splice(L.indexOf(r), 1); if (o && !o.removed) G.vehicles.remove(o); this.out.delete(r); G.save.addMoney(p); if (G.qb) G.qb.log(p, VEH[r.type].name, 'Plane sold', 'in'); G.save.dirty(); return 1; } return 1; }
        if (!G.save.spend(it.price)) return 1; if (G.qb) G.qb.log(it.price, VEH[it.id].name, 'Plane', 'out'); L.push({ type: it.id, paint: col }); G.save.dirty(); bus.emit('sound', 'cash'); this.spawn(F0); return 1; } });
  }
  update(dt) {
    this.t += dt; const c = G.player.char, v = c.vehicle, px = v ? v.x : c.x, pz = v ? v.z : c.z, away = px > 4500 || !!G.player.interior;
    for (const F0 of this.list) {
      const { A, P } = F0, dd = away ? 1e9 : Math.hypot(px - P.g.x, pz - P.g.z), show = dd < 750; F0.big.visible = F0.car.visible = show; F0.glass.visible = dd < 120; if (!show) { F0.board.visible = false; if (dd > 1000 && F0.live) { F0.live = false; for (const rec of this.planes(F0.id)) { const o = this.out.get(rec); if (o && !o.driver && !o.removed && this.inside(F0, o.x, o.z, 4)) { G.vehicles.remove(o); this.out.delete(rec); } } } continue; }
      const own = this.owned(F0.id), [lx, lz] = P.inv(px, pz), mates = !own && G.net && G.net.remotes && G.net.remotes.size ? [...G.net.remotes.values()].some((r) => r.char && this.inside(F0, r.char.x, r.char.z, 3)) : false, may = own || mates || this.inside(F0, px, pz);
      F0.board.visible = !own; if (!F0.live && dd < 700) { F0.live = true; this.spawn(F0); }
      const wantB = may && Math.abs(lx) < 44 && lz > D - 24 && lz < D + 60 && (v && v.kind === 'plane' || lz > D - 9 && lz < D + 14), wantS = may && lx > W - 9 && lx < W + 16 && Math.abs(lz - SIDE.z) < 13;
      F0.open = smooth(F0.open, wantB ? 1 : 0, 1.5, dt); F0.side = smooth(F0.side, wantS ? 1 : 0, 2.6, dt); if (wantB !== F0.wb || wantS !== F0.ws) { F0.wb = wantB; F0.ws = wantS; bus.emit('sound', 'door', px, pz); }
      F0.big.scale.y = Math.max(0.05, 1 - F0.open * 0.96); F0.car.scale.y = Math.max(0.06, 1 - F0.side * 0.95); F0.bigCol.on = F0.open < 0.55; F0.carCol.on = F0.side < 0.6;
      // prompts
      if (!v && !c.dead && dd < 90) {
        if (!own && Math.hypot(px - F0.sign[0], pz - F0.sign[1]) < 3.4) G.places.setPrompt(`Buy the ${A.short} hangar · ${fmtMoney(A.price)} (E)`, () => this.offer(F0));
        if (this.inside(F0, px, pz)) {
          const up = c.y > UP - 1, near = (x, z, r) => Math.hypot(lx - x, lz - z) < r;
          if (near(0, LIFT.z1 + 1, 2.3)) G.places.setPrompt('Ride down to the planning room (E)', () => this.ride(F0));
          if (own && up && near(-26, -21.2, 2.4)) G.places.setPrompt('Order planes, paint and sell them (E)', () => this.desk(F0));
          if (up && near(9, -24, 4.2) && lz > -24.7) G.places.setPrompt('Pour yourself something (E)', () => { G.player.buzz = Math.min(90, (G.player.buzz || 0) + 18); G.ui.toast(['Cuba libre, no lime. The lime budget went into the lift.', 'Neat. Like your landings.', 'Pixel labelled every bottle. In binary.'][(Math.random() * 3) | 0]); });
        }
      }
      if (v && own && v.kind === 'plane' && v.grounded && v.vel && v.vel.length() < 2 && this.inside(F0, v.x, v.z, -3) && !([...this.out].some(([r, o]) => o === v && this.planes(F0.id).includes(r)))) G.places.setPrompt('Keep this plane here (E)', () => this.store(F0));
    }
    // shade-port planes: there when you come by, back when they've been gone a while
    if ((this.rt = (this.rt || 0) - dt) <= 0) { this.rt = 1.5; for (const p of this.ramp) { const dd = away ? 1e9 : Math.hypot(px - p.x, pz - p.z), gone = !p.v || p.v.removed || p.v.destroyed; if (gone && dd < 650 && dd > (p.v ? 180 : 0)) { if (p.v && !p.v.removed) G.vehicles.remove(p.v); p.v = G.vehicles.spawn(p.type, p.x, p.z, p.yaw); p.v.airport = true; } else if (!gone && dd > 1000 && !p.v.driver && Math.hypot(p.v.x - p.x, p.v.z - p.z) < 8) { G.vehicles.remove(p.v); p.v = null; } } }
  }
  offer(F0) {
    const A = F0.A, m = G.save.data.money;
    G.ui.dialog(`<h2>${A.name}</h2><p class="muted">The big hangar: three aircraft stands, a workshop, an office, a lounge and bunks up on the mezzanine, catwalks all the way round and a lift going somewhere below. A Skyhawk 172 comes with it.</p><p><b>${fmtMoney(A.price)}</b> · you have ${fmtMoney(m)}</p><div class="row"><button class="btn pri" id="afBuy" ${m < A.price ? 'disabled' : ''}>Buy it</button><button class="btn" id="afNo">Not now</button></div>`, (root) => { root.querySelector('#afBuy').onclick = () => { G.ui.closeDialog(); this.buy(A.id); }; root.querySelector('#afNo').onclick = () => G.ui.closeDialog(); });
  }
  ride(F0) { if (G.miaplan) G.miaplan.enter(F0.id); else G.ui.toast('The lift is still being fitted. Come back soon'); }
}
// the board by the car door
function saleBoard(A) {
  const b = K.begin(new GeoBuilder()); for (const x of [-1.5, 1.5]) b.boxMM(x - 0.06, 0, -0.06, x + 0.06, 3, 0.06, 0xf2efe8, F.WOOD); b.boxMM(-1.7, 1.1, -0.05, 1.7, 3.0, 0.05, 0xffffff); b.boxMM(-1.7, 2.45, 0.05, 1.7, 3.0, 0.06, 0xe5383b);
  K.word(b, 'HANGAR FOR SALE', 0, 2.6, 0.065, 3, 0.3, 0xffffff, false); K.word(b, fmtMoney(A.price), 0, 1.85, 0.056, 2.8, 0.42, 0x1a1a1e, false); K.word(b, 'ZAMAZAMA ESTATES', 0, 1.35, 0.056, 2.4, 0.2, 0x5a5a62, false); const g = new THREE.Group(); K.finish(g, b, { show: true }); return g;
}
