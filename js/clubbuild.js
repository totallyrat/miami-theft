// The four nightclubs, inside and out. Outside: one body with a whole roof that opens (the Sky Emperor goes down through
// it), and four fronts of their own: a crescent moon, a bolt of lightning, a halo, a sun. Inside: a round floor of light
// under three rings that swing to the beat, a disc of a screen behind the DJ, a round bar for mocktails, booths, an
// office with a window on it all, and the private lift down. One plan, four sets of colours. What you do in it: nightclubs.js.
import * as THREE from './three.js';
import { G } from './game.js';
import { F, GeoBuilder } from './models.js';
import { colL, local } from './venues.js';
import { poiToWorld } from './map.js';
import * as FN from './furniture.js';
import * as K from './inkit.js';

const Y0 = 0.15, PI = Math.PI, BLK = 0x16141c, GOLD = K.GOLD, E = F.EMIT;
// a, b: the light · wall/floor/seat: what it's made of · look: the picture on the round screen
export const KIT = {
  nc1: { a: 0xffb054, b: 0x5fd0ff, wall: 0x243350, trim: 0xe9d9b8, floor: 0x1d2436, seat: 0x7a3524, wood: 0x6a4028, look: 0, line: 'Little Havana, under a paper moon' },
  nc2: { a: 0x2cf0ff, b: 0xf2ff3a, wall: 0x1b1d22, trim: 0x3a3e48, floor: 0x17181d, seat: 0x2a5a66, wood: 0x33363e, look: 1, line: 'Wynwood, wired to the mains' },
  nc3: { a: 0xc9b8ff, b: 0x6fa8ff, wall: 0x3a3e52, trim: 0xd6dbe6, floor: 0x24273a, seat: 0x4a4478, wood: 0x5a5e72, look: 2, line: 'Downtown, one long exhale' },
  nc4: { a: 0xff5a7a, b: 0xffc24a, wall: 0xe2b7a4, trim: 0xfff0e0, floor: 0x3a2230, seat: 0xb8405a, wood: 0x9a5a3c, look: 3, line: 'South Beach, sunrise at midnight' },
};
export const ROOF = 12, HATCH = { x: 11.8, z: 11.9 };       // the roof's height; half the size of the opening

// ---------------------------------------------------------------- outside
export function buildNightclub(city, p) {
  const W = p.W, D = p.D, hw = W / 2, hd = D / 2, H = ROOF, C = KIT[p.id] || KIT.nc1, b = city.B(p.cx, p.cz), d = city.D(p.cx, p.cz), f = hd, dark = K.shade(C.wall, 0.62), nm = p.name.toUpperCase();
  colL(city, p, -hw, -hd, hw, hd, H, undefined, 'building');
  local(b, p, () => {
    b.boxMM(-hw, 0, -hd, hw, H, hd, C.wall, p.id === 'nc2' ? F.BRICK : F.STUCCO, { topCol: 0x2c2d33, topFlag: F.ROOF });
    b.boxMM(-hw - 0.05, 0, -hd - 0.05, hw + 0.05, 0.9, hd + 0.05, dark, F.STONE, { top: false });
    for (const [x0, z0, x1, z1] of [[-hw, -hd, hw, -hd + 0.5], [-hw, hd - 0.6, hw, hd], [-hw, -hd, -hw + 0.6, hd], [hw - 0.6, -hd, hw, hd]]) b.boxMM(x0, H, z0, x1, H + 0.55, z1, C.trim, F.STONE);
    // the roof is two steel leaves: tread plate, ribs, hazard edges (drawn shut; nightclubs.js swings its own copy open)
    b.boxMM(-HATCH.x, H + 0.01, -HATCH.z, HATCH.x, H + 0.1, HATCH.z, 0x4b4f58, F.METAL);
  });
  local(d, p, () => {
    const y = H + 0.1; for (const s of [-1, 1]) { for (let k = 0; k < 5; k++) d.boxMM(s > 0 ? 0.4 : -HATCH.x + 0.4, y, -9.8 + k * 4.7, s > 0 ? HATCH.x - 0.4 : -0.4, y + 0.09, -9.3 + k * 4.7, 0x5d626c, F.METAL); K.floor(d, s > 0 ? HATCH.x - 0.5 : -HATCH.x, -HATCH.z, s > 0 ? HATCH.x : -HATCH.x + 0.5, HATCH.z, y + 0.012, 0xf2b51d); }
    d.boxMM(-0.09, y, -HATCH.z, 0.09, y + 0.05, HATCH.z, 0x101014); K.border(d, -6.4, -6.4, 6.4, 6.4, 0.35, C.a, E, y + 0.1); for (const x of [-hw + 0.3, hw - 0.3]) for (const z of [-hd + 0.3, hd - 0.4]) { d.cyl(x, H + 0.55, z, 0.09, 0.5, 8, BLK, F.METAL); d.sphere(x, H + 1.1, z, 0.12, 0.12, 0.12, 10, 8, 0xff3040, E); }
    // sides and back: pilasters, a strip of light under the eaves, a loading door, pipes, a fan
    for (const s of [-1, 1]) K.onWall(d, s * hw, 0, s * PI / 2, () => { for (let k = 0; k < 6; k++) FN.rbox(d, -hd + 1.2 + k * 4.6, 0.9, 0, -hd + 2.2 + k * 4.6, H - 0.7, 0.18, 0.04, dark, F.STUCCO); d.boxMM(-hd + 0.4, H - 0.55, 0, hd - 0.4, H - 0.45, 0.1, C.a, E); for (let k = 0; k < 5; k++) FN.rbox(d, -hd + 2.9 + k * 4.6, 6.4, 0.02, -hd + 5.1 + k * 4.6, 9.2, 0.1, 0.05, k % 2 ? C.b : C.a, F.WIN + 5); });
    K.onWall(d, 0, -hd, PI, () => { FN.at(d, -7, 0.12, 0.02, 0, () => K.rollerDoor(d, 5, 4, 0x8a9096, 'LOADING')); FN.at(d, 5, 0.15, 0.02, 0, () => K.doorSet(d, { w: 1.2, h: 2.3, col: 0x4a4d55 })); K.pipe(d, 'x', -hw + 0.6, hw - 0.6, 5.2, 0.2, 0.08); for (const x of [2, 9]) { FN.rbox(d, x - 0.9, 6.4, 0, x + 0.9, 8, 0.8, 0.05, 0xb9bec4, F.METAL); d.cyl(x, 7.2, 0.8, 0.6, 0.04, 24, BLK, F.METAL, 'z'); } });
    // the way in: a deep frame of light, two doors, a canopy, a runner, ropes
    K.onWall(d, 0, f, 0, () => {
      FN.rbox(d, -2.6, Y0, 0, 2.6, 4.5, 0.5, 0.05, BLK); for (let k = 0; k < 4; k++) { const w = 2.35 - k * 0.27, h = 4.25 - k * 0.27, z = 0.51 + k * 0.004, c = k % 2 ? C.b : C.a; d.boxMM(-w, Y0, z - 0.03, -w + 0.07, h, z + 0.03, c, E); d.boxMM(w - 0.07, Y0, z - 0.03, w, h, z + 0.03, c, E); d.boxMM(-w, h - 0.07, z - 0.03, w, h, z + 0.03, c, E); }
      for (const s of [-1, 1]) { FN.rbox(d, s > 0 ? 0.03 : -1.25, Y0, 0.5, s > 0 ? 1.25 : -0.03, 2.95, 0.58, 0.03, C.wood, F.WOOD); d.cyl(s * 0.18, 1.0, 0.66, 0.025, 1.1, 8, GOLD, F.METAL); d.cyl(s * 0.64, 2.1, 0.58, 0.3, 0.02, 26, K.shade(C.a, 0.8), E, 'z'); }
      FN.rbox(d, -3.9, 4.5, 0, 3.9, 4.78, 3.0, 0.08, BLK); d.boxMM(-3.92, 4.58, 0.1, 3.92, 4.68, 3.03, C.a, E, { top: false }); for (let k = 0; k < 7; k++) d.cyl(-3 + k, 4.47, 1.6, 0.11, 0.03, 14, 0xfff0d0, E);
      K.floor(d, -1.4, 0.6, 1.4, 4.2, 0.17, K.shade(C.seat, 0.9), F.CARPET); K.border(d, -1.4, 0.6, 1.4, 4.2, 0.08, GOLD, F.METAL, 0.176);
      K.word(d, nm, 0, 5.15, 0.24, 11, 1.25, C.trim === 0x3a3e48 ? C.a : 0xfff4e4, true, 2);
      for (const s of [-1, 1]) { K.rope(d, [[s * 1.75, 0.9], [s * 1.75, 2.5], [s * 1.75, 4.1]], K.shade(C.seat, 0.9)); FN.rbox(d, s * 8.6 - 3.2, 1.2, 0.02, s * 8.6 + 3.2, 4.4, 0.14, 0.05, BLK); d.boxMM(s * 8.6 - 3.0, 1.4, 0.14, s * 8.6 + 3.0, 4.2, 0.15, K.shade(C.a, 0.35), E); K.word(d, s < 0 ? 'TONIGHT' : 'ALL NIGHT', s * 8.6, 2.5, 0.16, 5, 0.75, C.b, true, 3); FN.plant(d, s * 4.4, Y0, 1.1, { h: 1.7 }); }
    });
    FRONT[C.look](d, C, f, hw, H);
  });
  const c = poiToWorld(p, 0, hd + 2.4); p.clubDoor = c; p.hatch = { x: p.cx, z: p.cz, y: H }; p.lights = [];
}
const ring = (d, x, y, z, r, t, c, n = 48, a0 = 0, a1 = PI * 2) => { for (let k = 0; k < n; k++) { const a = a0 + (a1 - a0) * (k + 0.5) / n, l = (a1 - a0) * r / n * 0.52; FN.at(d, 0, 0, 0, 0, () => { d.push(new THREE.Matrix4().makeTranslation(x + Math.cos(a) * r, y + Math.sin(a) * r, z).multiply(new THREE.Matrix4().makeRotationZ(a + PI / 2))); d.boxMM(-l, -t, -0.05, l, t, 0.05, c, E); d.pop(); }); } };
const bar = (d, x0, y0, x1, y1, z, t, c, f = E) => { const l = Math.hypot(x1 - x0, y1 - y0); d.push(new THREE.Matrix4().makeTranslation((x0 + x1) / 2, (y0 + y1) / 2, z).multiply(new THREE.Matrix4().makeRotationZ(Math.atan2(y1 - y0, x1 - x0)))); d.boxMM(-l / 2, -t, -0.06, l / 2, t, 0.06, c, f); d.pop(); };
const FRONT = [
  // Paper Moon: a crescent as tall as a truck, stars on wires, scalloped cream trim
  (d, C, f, hw, H) => {
    const z = f + 0.35, cy = 9.6; for (let k = 0; k < 40; k++) { const a = PI * 0.32 + k / 40 * PI * 1.36, a2 = PI * 0.32 + (k + 1) / 40 * PI * 1.36, o = (q) => [Math.cos(q) * 3.1, cy + Math.sin(q) * 3.1], q = (t) => { const u = (t - PI) / (PI * 0.68), w = 1.45 * Math.cos(u * PI / 2); return [Math.cos(t) * (3.1 - w), cy + Math.sin(t) * (3.1 - w)]; }, A = o(a), B = o(a2), X = q(a2), Y = q(a); d.quad([Y[0], Y[1], z], [X[0], X[1], z], [B[0], B[1], z], [A[0], A[1], z], C.a, E); d.quad([A[0], A[1], z], [B[0], B[1], z], [X[0], X[1], z], [Y[0], Y[1], z], C.a, E); }
    ring(d, 0, cy, z + 0.02, 3.1, 0.05, 0xfff0c8, 40, PI * 0.32, PI * 1.68); for (const [x, y, r] of [[1.4, 10.9, 0.34], [2.3, 9.3, 0.24], [0.9, 8.6, 0.2], [-6, 10.4, 0.3], [-9.5, 9.2, 0.22], [6.4, 10.6, 0.3], [10, 9.3, 0.22], [-12, 10.7, 0.18], [12.6, 10.8, 0.18]]) { d.cyl(x, y + r, z - 0.1, 0.012, H - y - r, 4, GOLD, F.METAL); for (const a of [0, PI / 4, PI / 2, PI * 0.75]) bar(d, x - Math.cos(a) * r, y - Math.sin(a) * r, x + Math.cos(a) * r, y + Math.sin(a) * r, z, a % (PI / 2) ? 0.02 : 0.045, a % (PI / 2) ? C.b : 0xfff0c8); }
    for (let x = -hw + 0.75; x < hw; x += 1.5) d.cyl(x, H + 0.05, f + 0.02, 0.75, 0.12, 20, C.trim, F.STONE, 'z'); d.boxMM(-hw, H + 0.5, f - 0.5, hw, H + 0.9, f + 0.2, C.trim, F.STONE);
  },
  // Voltage: a bolt from the roof to the door, insulators, cables, a panel of switches
  (d, C, f, hw, H) => {
    const z = f + 0.3, P = [[-4.6, 13.8], [0.4, 10.2], [-1.6, 9.7], [4.9, 6.5], [1.3, 8.9], [3.2, 9.4], [-4.6, 13.8]]; for (let k = 1; k < P.length; k++) bar(d, ...P[k - 1], ...P[k], z, 0.12, C.b); for (let k = 1; k < P.length; k++) bar(d, P[k - 1][0] + 0.1, P[k - 1][1] - 0.12, P[k][0] + 0.1, P[k][1] - 0.12, z - 0.16, 0.2, C.a);
    for (const s of [-1, 1]) for (let k = 0; k < 5; k++) { let x = s * (6 + k * 1.75); let y = H - 0.4; for (let q = 0; q < 6; q++) { const nx = s * (6 + k * 1.75 + ((q + k) % 2 ? 0.55 : -0.1)), ny = y - 0.95; bar(d, x, y, nx, ny, f + 0.12, 0.045, k % 2 ? C.b : C.a); x = nx; y = ny; } }
    for (const x of [-13.6, 13.6]) for (let q = 0; q < 4; q++) d.cyl(x, H + 0.6 + q * 0.4, f - 0.3, 0.32, 0.22, 16, q % 2 ? 0x6a3a2a : 0x8a4c36, F.STONE); bar(d, -13.6, H + 2.2, 13.6, H + 2.2, f - 0.3, 0.03, BLK, F.METAL); d.boxMM(-hw, H, f - 0.4, hw, H + 1.0, f + 0.05, 0x24262c, F.METAL);
  },
  // Halcyon: thin fins that lean, a ring standing on the roof line
  (d, C, f, hw, H) => {
    ring(d, 0, 10.6, f + 0.5, 3.3, 0.11, 0xffffff, 60); ring(d, 0, 10.6, f + 0.44, 3.7, 0.05, C.b, 60); ring(d, 0, 10.6, f + 0.44, 2.9, 0.05, C.a, 60); for (const s of [-1, 1]) FN.rbox(d, s * 3.3 - 0.2, 6.6, f, s * 3.3 + 0.2, 10.6, f + 0.5, 0.05, C.trim, F.METAL);
    for (let k = -13; k <= 13; k++) { if (Math.abs(k) < 4) continue; const x = k * 1.08; FN.rbox(d, x - 0.1, 5.0 + Math.abs(k) * 0.12, f, x + 0.1, H + 0.9 + Math.sin(k * 0.7) * 0.5, f + 0.7 + Math.cos(k * 0.55) * 0.25, 0.04, C.trim, F.METAL); if (k % 2) d.boxMM(x - 0.03, 5.2 + Math.abs(k) * 0.12, f + 0.02, x + 0.55, H + 0.2, f + 0.05, k % 3 ? C.b : C.a, E); }
  },
  // Solstice: half a sun with its rays along the whole front, stepped pink curves
  (d, C, f, hw, H) => {
    const z = f + 0.3, cy = 7.4; for (let k = 0; k < 28; k++) { const a = k / 28 * PI, a2 = (k + 1) / 28 * PI; d.tri([0, cy, z], [Math.cos(a) * 2.6, cy + Math.sin(a) * 2.6, z], [Math.cos(a2) * 2.6, cy + Math.sin(a2) * 2.6, z], C.b, E); } ring(d, 0, cy, z + 0.03, 2.75, 0.08, 0xfff0d0, 30, 0, PI);
    for (let k = 1; k < 18; k++) { const a = k / 18 * PI, r = k % 2 ? 1 : 0.62, c = Math.cos(a), s = Math.sin(a), L = Math.min(3.2 + 9.5 * r * Math.abs(c) + 2.4 * r, s > 0.05 ? 5.6 / s : 13); bar(d, c * 3.2, cy + s * 3.2, c * L, cy + s * L, z - 0.1, 0.07, k % 2 ? C.a : C.b); }
    for (const [w, h] of [[12, 0.7], [8.5, 1.4], [5, 2.1]]) { FN.rbox(d, -w, H, f - 0.6, w, H + h, f + 0.12, 0.12, C.trim, F.STUCCO); d.boxMM(-w + 0.3, H + h - 0.16, f + 0.12, w - 0.3, H + h - 0.1, f + 0.16, C.a, E); }
  },
];

// ---------------------------------------------------------------- inside
export const ROOM = { ox: 7600, oz: 0, W: 46, D: 36, H: 9 };
const R0 = 7.4, FZ = -1.5;                                      // the dance floor
export const SPOT = { door: [0, 15.6], lift: [-17.4, -15.9], booth: [0, -12.6], power: [-10.3, -14.6], laptop: [17.6, -14.2], bar: [14.6, 3.6], floor: [0, FZ, R0], office: [11.4, 22.6, -17.6, -9.2], safe: [21.4, -10.6] };
export const BAR = { x: 14.6, z: 3.6, r: 3.1 };
let cols = false;
export function buildInside(scene, p) {
  const { ox, oz, W, D, H } = ROOM, hw = W / 2, hd = D / 2, C = KIT[p.id], b = K.begin(new GeoBuilder()), city = G.city;
  if (!cols) { // (all four share the same walls)
    cols = true; const c = (x0, z0, x1, z1, h = H, y0 = -1) => city.collider(ox + x0, oz + z0, ox + x1, oz + z1, h, 'wall', y0);
    for (const q of [[-hw, -hd, hw, -hd + 0.4], [-hw, hd - 0.4, hw, hd], [-hw, -hd, -hw + 0.4, hd], [hw - 0.4, -hd, hw, hd]]) c(...q);
    c(-7.5, -hd, 7.5, -13.6, 1.1); c(-2.6, -13.7, 2.6, -11.9, 1.25); c(-11.6, -hd, -11.2, -11.4); c(11, -hd, 11.4, -9); c(13.2, -9.2, hw, -8.8); c(11, -9.2, 11.7, -8.8); for (let k = 0; k < 12; k++) { const a = k / 12 * PI * 2, x = BAR.x + Math.cos(a) * (BAR.r - 0.35), z = BAR.z + Math.sin(a) * (BAR.r - 0.35); c(x - 0.62, z - 0.62, x + 0.62, z + 0.62, 1.15); }
    c(BAR.x - 1, BAR.z - 1, BAR.x + 1, BAR.z + 1, 3); c(15.6, -14.1, 19.8, -12.7, 0.85); for (const z of [-6, 0, 6]) c(-hw + 0.4, z - 2.3, -hw + 2.4, z + 2.3, 0.9); c(-9.6, hd - 2.2, -5.4, hd - 1, 1.1);
  }
  b.push(new THREE.Matrix4().makeTranslation(ox, 0, oz)); const wall = (x, z, a, fn) => K.onWall(b, x, z, a, fn);
  // ---- the shell: a floor with rings running out from the middle, walls in tall panels, black coffers
  b.boxMM(-hw, -0.2, -hd, hw, 0, hd, C.floor, F.STONE); K.checker(b, -hw + 0.4, -hd + 0.4, hw - 0.4, hd - 0.4, 2.4, K.shade(C.floor, 1.12), C.floor, F.STONE, 0.006); b.boxMM(-hw, H, -hd, hw, H + 0.3, hd, 0x121017, 255, { bottom: true });
  for (const [x, z, a, w] of [[0, -hd + 0.4, 0, W], [0, hd - 0.4, PI, W], [-hw + 0.4, 0, PI / 2, D], [hw - 0.4, 0, -PI / 2, D]]) wall(x, z, a, () => { b.boxMM(-w / 2, 0, -0.4, w / 2, H, 0, K.shade(C.wall, 0.7), F.STUCCO); b.boxMM(-w / 2, 0, 0, w / 2, 0.22, 0.05, BLK); for (let q = -w / 2 + 1.4, k = 0; q < w / 2 - 0.6; q += 2.4, k++) { FN.rbox(b, q - 1.02, 0.3, 0, q + 1.02, 5.2, 0.1, 0.06, k % 2 ? K.shade(C.wall, 0.92) : K.shade(C.wall, 0.8), F.CLOTH); b.boxMM(q + 1.12, 0.3, 0.01, q + 1.18, 5.2, 0.07, k % 2 ? C.a : C.b, E); } b.boxMM(-w / 2, 5.3, 0, w / 2, 5.42, 0.16, C.trim, F.METAL); b.boxMM(-w / 2, 5.43, 0.02, w / 2, 5.47, 0.12, C.a, E); });
  K.beams(b, -hw, -hd, hw, hd, H, 4.6, 'z', 0x1d1a24, 0.5, 0.3); K.beams(b, -hw, -hd, hw, hd, H, 6, 'x', 0x1d1a24, 0.35, 0.24); for (const x of [-16, 16]) { K.duct(b, 'z', -hd + 0.6, hd - 0.6, H - 1.0, x, 0.8, 0.5, 0x2a2732); }
  // the round floor's rim: brass, a step of light, a low rail with gaps to walk through
  for (let k = 0; k < 64; k++) { const a = k / 64 * PI * 2, a2 = (k + 1) / 64 * PI * 2, P = (r, q) => [Math.cos(q) * r, FZ + Math.sin(q) * r], q = (r0, r1, y, c, f) => { const A = P(r0, a), B = P(r1, a), X = P(r1, a2), Y = P(r0, a2); b.quad([A[0], y, A[1]], [Y[0], y, Y[1]], [X[0], y, X[1]], [B[0], y, B[1]], c, f); }; q(R0, R0 + 0.12, 0.02, C.a, E); q(R0 + 0.12, R0 + 0.42, 0.021, GOLD, F.METAL); q(R0 + 1.6, R0 + 1.66, 0.018, k % 4 < 2 ? C.b : C.a, E); }
  for (const a0 of [0.25, 0.75, 1.25, 1.75]) for (let k = 0; k < 7; k++) { const a = a0 * PI - 0.36 + k * 0.12, x = Math.cos(a) * (R0 + 0.9), z = FZ + Math.sin(a) * (R0 + 0.9); if (k % 2 === 0) b.cyl(x, 0, z, 0.03, 1.02, 8, GOLD, F.METAL); FN.at(b, x, 0, z, -a + PI / 2, () => FN.rbox(b, -0.53, 1.0, -0.14, 0.53, 1.08, 0.14, 0.02, C.wood, F.WOOD)); }
  // ---- the stage and the booth: a black plinth, a console bent round the DJ, speaker stacks, the frame of the disc
  FN.rbox(b, -7.5, 0, -hd + 0.4, 7.5, 1.1, -13.6, 0.06, BLK); for (let k = 0; k < 3; k++) b.boxMM(-7.5, 0.28 + k * 0.3, -13.6, 7.5, 0.33 + k * 0.3, -13.57, k % 2 ? C.b : C.a, E); for (let k = 0; k < 3; k++) for (const s of [-1, 1]) FN.rbox(b, s * 8.2 - 0.6, 0, -13.9 - k * 0.55, s * 8.2 + 0.6, 0.36 * (k + 1), -13.35 - k * 0.55, 0.03, 0x24212b);
  for (let k = -3; k <= 3; k++) { const a = k * 0.2, x = Math.sin(a) * 3.0, z = -15.6 + Math.cos(a) * 3.0; FN.at(b, x, 0, z, a, () => { FN.rbox(b, -0.33, 0, -0.4, 0.33, 1.95, 0.34, 0.04, 0x201d27); for (let q = 0; q < 6; q++) b.boxMM(-0.3, 0.3 + q * 0.26, 0.34, 0.3, 0.36 + q * 0.26, 0.36, (q + k) % 2 ? C.a : C.b, E); FN.rbox(b, -0.34, 1.95, -0.45, 0.34, 2.03, 0.36, 0.02, 0x34323c, F.METAL); if (Math.abs(k) === 1) { b.cyl(0, 2.03, -0.06, 0.25, 0.03, 28, BLK, F.METAL); b.cyl(0, 2.06, -0.06, 0.09, 0.006, 16, C.a, E); } if (!k) for (let q = 0; q < 8; q++) { b.boxMM(-0.24 + (q % 4) * 0.13, 2.03, -0.3 + (q >> 2) * 0.24, -0.16 + (q % 4) * 0.13, 2.05, -0.2 + (q >> 2) * 0.24, q % 3 ? C.b : C.a, E); } }); }
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) FN.at(b, s * 6.4, 1.1 + k * 1.25, -16.2, -s * 0.18, () => { FN.rbox(b, -0.85, 0, -0.5, 0.85, 1.2, 0.5, 0.05, 0x14131a); b.cyl(-0.4, 0.6, 0.5, 0.32, 0.03, 22, 0x2c2a34, F.RUBBER, 'z'); b.cyl(0.4, 0.6, 0.5, 0.32, 0.03, 22, 0x2c2a34, F.RUBBER, 'z'); b.cyl(-0.4, 0.6, 0.53, 0.12, 0.03, 14, C.a, F.METAL, 'z'); b.cyl(0.4, 0.6, 0.53, 0.12, 0.03, 14, C.a, F.METAL, 'z'); });
  K.ringZ(b, 0, 5.1, -hd + 0.42, -hd + 0.9, 3.5, 3.95, 0x201d27, F.METAL, 56); K.ringZ(b, 0, 5.1, -hd + 0.9, -hd + 0.94, 3.55, 3.68, C.a, E, 56);
  // ---- the round bar: a ribbed drum, a stone top, a tower of bottles of juice and syrup lit from inside
  const { x: BX, z: BZ, r: BR } = BAR; for (let k = 0; k < 40; k++) { const a = k / 40 * PI * 2; if (k > 18 && k < 21) continue; FN.at(b, BX + Math.cos(a) * BR, 0, BZ + Math.sin(a) * BR, PI / 2 - a, () => { FN.rbox(b, -0.22, 0.1, -0.5, 0.22, 1.05, 0.0, 0.05, k % 2 ? C.seat : K.shade(C.seat, 0.82), F.CLOTH); b.boxMM(-0.26, 0.02, -0.4, 0.26, 0.1, 0.03, C.b, E); FN.rbox(b, -0.3, 1.05, -0.72, 0.3, 1.14, 0.16, 0.02, C.trim, F.STONE); }); }
  for (let k = 0; k < 11; k++) { const a = (k + 0.5) / 11 * PI * 2 + 0.2; if (Math.abs(a - PI) < 0.35) continue; FN.stool(b, BX + Math.cos(a) * (BR + 0.75), 0, BZ + Math.sin(a) * (BR + 0.75), 0.74, C.seat, GOLD); }
  b.cyl(BX, 0, BZ, 1.0, 0.95, 32, C.wood, F.WOOD); b.cyl(BX, 0.95, BZ, 1.12, 0.06, 32, C.trim, F.STONE); b.cyl(BX, 1.0, BZ, 0.42, 3.4, 24, K.shade(C.a, 0.75), E); for (let q = 0; q < 4; q++) { const y = 1.4 + q * 0.72; b.cyl(BX, y, BZ, 0.95 - q * 0.06, 0.04, 36, GOLD, F.METAL); for (let k = 0; k < 14; k++) { const a = k / 14 * PI * 2 + q * 0.2, r = 0.74 - q * 0.05, c = [0xff7a4a, 0x7ad04a, 0xffc93a, 0xe0407a, 0x4ab8e0, 0xf2f0e4][(k * 5 + q) % 6]; b.cyl(BX + Math.cos(a) * r, y + 0.04, BZ + Math.sin(a) * r, 0.055, 0.3, 10, c, F.METAL); b.cyl(BX + Math.cos(a) * r, y + 0.34, BZ + Math.sin(a) * r, 0.02, 0.1, 8, 0xf4f0e6); } }
  ringY(b, BX, 5.0, BZ, 2.6, 0.09, C.a); ringY(b, BX, 5.35, BZ, 3.1, 0.06, C.b); for (const s of [0, 2.1, 4.2]) b.cyl(BX + Math.cos(s) * 2.6, 5.0, BZ + Math.sin(s) * 2.6, 0.012, H - 5, 4, BLK); wall(hw - 0.4, BZ, -PI / 2, () => { FN.rbox(b, -5, 1.1, 0.1, 5, 4.6, 0.2, 0.05, BLK); K.word(b, 'NO PROOF', 0, 3.5, 0.21, 8, 0.75, C.a, true, 2); ['CITRUS VOLT', 'GUAVA HAZE', 'SALTED LIME', 'MANGO MOON'].forEach((t, i) => K.word(b, t, 0, 2.9 - i * 0.46, 0.21, 6.4, 0.3, i % 2 ? C.b : 0xffffff, true, 0)); });
  // ---- booths down the left: high round backs, low tables with a lamp, a carpet
  b.boxMM(-hw + 0.4, 0, -9.4, -hw + 5.4, 0.018, 9.4, K.shade(C.seat, 0.55), F.CARPET); for (const z of [-6, 0, 6]) { for (let k = 0; k < 15; k++) { const a = PI / 2 + 0.12 + k / 14 * (PI - 0.24), x = -hw + 2.7 + Math.cos(a) * 2.1, zz = z + Math.sin(a) * 2.1; FN.at(b, x, 0, zz, PI / 2 - a + PI, () => { FN.rbox(b, -0.25, 0.12, -0.12, 0.25, 0.46, 0.62, 0.05, C.seat, F.CLOTH); FN.rbox(b, -0.25, 0.3, -0.32, 0.25, 1.5, -0.06, 0.07, K.shade(C.seat, k % 2 ? 1.12 : 0.96), F.CLOTH); }); } b.cyl(-hw + 3.1, 0, z, 0.06, 0.48, 10, GOLD, F.METAL); b.cyl(-hw + 3.1, 0.48, z, 0.62, 0.05, 32, C.trim, F.STONE); b.cyl(-hw + 3.1, 0.53, z, 0.07, 0.16, 14, C.a, E); for (const [q, c] of [[0.3, 0xff7a4a], [-0.28, 0x7ad04a]]) { b.cyl(-hw + 3.1 + q, 0.53, z + 0.2, 0.035, 0.16, 10, c, F.METAL); } FN.pendant(b, -hw + 3.1, H - 0.5, z, 4.7, GOLD, 0.3); }
  K.rope(b, [[-hw + 5.6, -9.2], [-hw + 5.6, -7.2]], C.seat); K.rope(b, [[-hw + 5.6, 7.2], [-hw + 5.6, 9.2]], C.seat);
  // ---- the office behind its glass: a desk with the laptop, three screens, a safe, the wall of names
  const O = SPOT.office; K.floor(b, O[0], O[2], O[1], O[3], 0.014, C.wood, F.WOOD); FN.rug(b, 17.6, 0.018, -13.4, 0, 6.4, 4.4, C.seat, GOLD); b.boxMM(11, 0, -hd, 11.4, H, -9, K.shade(C.wall, 0.8), F.STUCCO); for (const [x0, x1] of [[13.2, hw - 0.4], [11, 11.7]]) { b.boxMM(x0, 0, -9.12, x1, 0.5, -8.88, BLK, F.METAL); b.boxMM(x0, 3.4, -9.12, x1, H, -8.88, K.shade(C.wall, 0.8), F.STUCCO); K.glass(b, x0, 0.5, -9.03, x1, 3.4, -8.97); } b.boxMM(11.7, 2.5, -9.12, 13.2, H, -8.88, K.shade(C.wall, 0.8), F.STUCCO); for (const x of [11.7, 13.2, 16.3, 19.4]) b.boxMM(x - 0.05, 0, -9.14, x + 0.05, 3.4, -8.86, C.trim, F.METAL);
  wall(17.4, -8.88, 0, () => { K.word(b, p.name.toUpperCase(), 0, 4.0, 0.03, 8, 0.8, C.a, true, 2); }); K.desk(b, 17.7, -13.4, PI, { w: 4, d: 1.2, col: C.wood }); FN.at(b, 17.6, 0.79, -13.4, PI, () => { FN.rbox(b, -0.24, 0, -0.16, 0.24, 0.02, 0.18, 0.005, 0x9aa0a8, F.METAL); b.push(new THREE.Matrix4().makeTranslation(0, 0.02, 0.18).multiply(new THREE.Matrix4().makeRotationX(0.3))); FN.rbox(b, -0.24, 0, 0, 0.24, 0.32, 0.015, 0.005, 0x9aa0a8, F.METAL); b.boxMM(-0.22, 0.02, -0.004, 0.22, 0.3, 0, C.b, E); b.pop(); }); FN.officeChair(b, 17.6, 0, -15.0, 0, C.seat);
  wall(17.4, -hd + 0.4, 0, () => { FN.rbox(b, -4.6, 1.3, 0, 4.6, 3.6, 0.12, 0.04, BLK); for (let k = 0; k < 3; k++) K.monitor(b, -3 + k * 3, 1.5, 0.12, 2.7, 1.8, k * 4 + 1); }); FN.at(b, SPOT.safe[0], 0, SPOT.safe[1], -PI / 2, () => { FN.rbox(b, -0.7, 0, -0.6, 0.7, 1.5, 0.6, 0.06, 0x3a3f48, F.METAL); FN.rbox(b, -0.58, 0.12, 0.6, 0.58, 1.38, 0.66, 0.04, 0x4c525c, F.METAL); K.vaultWheel(b, 0.1, 0.8, 0.7, 0.22, 5, GOLD); b.boxMM(-0.44, 0.98, 0.665, -0.2, 1.14, 0.68, 0x3dff8b, E); });
  FN.sofa(b, 12.6, 0, -15.4, PI / 2, { w: 3, col: C.seat, pillow: C.a }); FN.plant(b, 21.8, 0, -16.6, { h: 1.9 }); FN.art(b, 11.42, 1.7, -12.4, PI / 2, 2.2, 1.4, 7);
  // ---- the private corner: a short wall, the switchboard for the night, the lift down
  b.boxMM(-11.6, 0, -hd, -11.2, H, -11.4, K.shade(C.wall, 0.8), F.STUCCO); K.floor(b, -hw + 0.4, -hd + 0.4, -11.6, -11.6, 0.014, BLK, F.STONE); K.border(b, -hw + 0.7, -hd + 0.7, -11.9, -11.9, 0.1, GOLD, F.METAL, 0.02); wall(SPOT.lift[0], -hd + 0.4, 0, () => { K.elevator(b, { w: 2.2, h: 2.7, at: 'SKY', col: 0x9aa2ae, frame: BLK, lit: C.b }); K.plate(b, 'PRIVATE', 3.5, 2.4, 0.4, 0xffffff, BLK); }); K.rope(b, [[-15.6, -12.4], [-13.2, -12.4]], C.seat); K.rope(b, [[-21.4, -12.4], [-19, -12.4]], C.seat);
  FN.at(b, -11.18, 0, -14.6, PI / 2, () => { FN.rbox(b, -0.9, 0.7, 0, 0.9, 2.3, 0.24, 0.04, 0x565c66, F.METAL); K.word(b, 'MAIN', 0, 2.0, 0.25, 0.9, 0.2, 0xffffff, false); FN.rbox(b, -0.14, 1.1, 0.24, 0.14, 1.8, 0.34, 0.03, 0xd62828, F.METAL); K.hazard(b, -0.9, 0.25, 0.9, 0.9, 0.022); });
  // ---- the door to the street: coats, a mirror, the name back to front from the inside
  wall(0, hd - 0.4, PI, () => { for (const s of [-1, 1]) FN.rbox(b, s > 0 ? 0.03 : -1.3, 0, 0, s > 0 ? 1.3 : -0.03, 2.9, 0.1, 0.03, C.wood, F.WOOD); for (let k = 0; k < 3; k++) { const w = 1.5 + k * 0.24, h = 3.1 + k * 0.24, c = k % 2 ? C.b : C.a; b.boxMM(-w, 0, 0.02, -w + 0.06, h, 0.08, c, E); b.boxMM(w - 0.06, 0, 0.02, w, h, 0.08, c, E); b.boxMM(-w, h - 0.06, 0.02, w, h, 0.08, c, E); } K.exitSign(b, 3.9); K.word(b, p.name.toUpperCase(), 0, 5.7, 0.12, 13, 1.5, C.a, true, 2); }); K.floor(b, -1.6, 9, 1.6, hd - 0.5, 0.014, C.seat, F.CARPET);
  FN.at(b, -7.5, 0, hd - 1.6, PI, () => { FN.rbox(b, -2.1, 0, -0.5, 2.1, 1.02, 0.5, 0.05, C.wood, F.WOOD); FN.rbox(b, -2.2, 1.02, -0.6, 2.2, 1.1, 0.6, 0.02, C.trim, F.STONE); b.boxMM(-2.1, 0.1, 0.5, 2.1, 0.14, 0.53, C.b, E); K.word(b, 'COATS', 0, 0.42, 0.51, 1.8, 0.36, C.a, true, 2); }); for (let k = 0; k < 9; k++) FN.rbox(b, -9.6 + k * 0.5, 0.8, hd - 0.9, -9.34 + k * 0.5, 1.9, hd - 0.5, 0.06, [0x5a2a3a, 0x2a4a5a, 0x3a3a44, 0x8a6a3a][k % 4], F.CLOTH); b.cyl(-9.8, 1.96, hd - 0.7, 0.02, 4.8, 8, GOLD, F.METAL, 'x');
  for (const [x, z] of [[7, 11], [-3.6, 12.6], [9.6, 9]]) { b.cyl(x, 0, z, 0.3, 0.03, 20, BLK, F.METAL); b.cyl(x, 0, z, 0.045, 1.06, 10, GOLD, F.METAL); b.cyl(x, 1.06, z, 0.42, 0.04, 28, C.trim, F.STONE); b.cyl(x, 1.1, z, 0.06, 0.12, 12, C.a, E); }
  b.pop(); const mesh = K.finish(scene, b);

  // ---- before opening night: sheets, crates, a ladder, tape across the booth
  const s = K.begin(new GeoBuilder()); s.push(new THREE.Matrix4().makeTranslation(ox, 0, oz)); const SH = 0xd8d2c6; FN.rbox(s, BX - 3.6, 0, BZ - 3.6, BX + 3.6, 1.35, BZ + 3.6, 0.3, SH, F.CLOTH); for (const z of [-6, 0, 6]) FN.rbox(s, -hw + 0.5, 0, z - 2.4, -hw + 4, 1.6, z + 2.4, 0.25, z ? SH : 0xc9c2b4, F.CLOTH);
  for (const [x, z, a, k] of [[-3, -4, 0.3, 0], [2.4, -3, -0.2, 1], [4.2, 0.6, 0.9, 0], [-4.6, 1.8, 0.1, 1]]) K.pallet(s, x, z, a, k); for (const [x, y, z, a] of [[0, 0, 1.4, 0.4], [0.2, 0.6, 1.4, 0.7], [-1.4, 0, 3, 0]]) K.crate(s, x, y, z, a); for (const q of [-0.3, 0.3]) { s.push(new THREE.Matrix4().makeTranslation(6 + q, 0, -7).multiply(new THREE.Matrix4().makeRotationX(-0.16))); s.boxMM(-0.03, 0, -0.03, 0.03, 4, 0.03, 0xc9a23a, F.METAL); s.pop(); } for (let k = 1; k < 11; k++) s.boxMM(5.7, k * 0.35, -7.02 - k * 0.057, 6.3, k * 0.35 + 0.04, -6.98 - k * 0.057, 0xc9a23a, F.METAL); K.hazard(s, -3, -11.6, 3, -11.3, 1.3); s.pop();
  const dust = K.finish(scene, s);

  // ---- what moves: the floor, the disc, three rings, eight beams
  const col = (n) => new THREE.Color(n), uni = { uT: { value: 0 }, uB: { value: 0 }, uP: { value: 1 }, uA: { value: col(C.a) }, uC: { value: col(C.b) } }, V = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }';
  const mk = (geo, frag, o = {}) => { const m = new THREE.Mesh(geo, new THREE.ShaderMaterial(Object.assign({ uniforms: uni, vertexShader: V, fragmentShader: 'uniform float uT,uB,uP; uniform vec3 uA,uC; varying vec2 vUv; ' + frag }, o))); m.visible = false; scene.add(m); return m; };
  const floor = mk(new THREE.CircleGeometry(R0, 64), `void main(){ vec2 p=(vUv-0.5)*2.0; float r=length(p), a=atan(p.y,p.x)/6.28318+0.5; float ri=floor(r*6.0), n=6.0+ri*6.0, s=floor(a*n+ri*0.5*floor(uT*0.5)); float fr=fract(r*6.0), fa=fract(a*n+ri*0.5*floor(uT*0.5));
    float edge=step(0.05,fr)*step(fr,0.96)*step(0.02*8.0/(ri+1.0),fa); float h=fract(sin(s*12.9+ri*78.2+floor(uT)*3.1)*43758.5); float wave=smoothstep(0.18,0.0,abs(r-fract(uT*0.5)*1.3)); vec3 c=mix(uA,uC,step(0.5,h)); float l=0.10+0.55*step(0.62,h)*(0.35+uB)+0.7*wave; gl_FragColor=vec4(c*l*edge*uP+c*0.03,1.0); }`);
  floor.rotation.x = -PI / 2; floor.position.set(ox, 0.024, oz + FZ);
  const disc = mk(new THREE.CircleGeometry(3.52, 64), PICTURE[C.look]); disc.position.set(ox, 5.1, oz - hd + 0.6);
  const halo = [[3.1, 0.07, C.a], [4.7, 0.08, C.b], [6.3, 0.09, C.a]].map(([r, t, c]) => { const m = new THREE.Mesh(new THREE.TorusGeometry(r, t, 8, 72), new THREE.MeshBasicMaterial({ color: c })); m.position.set(ox, 6.4, oz + FZ); m.userData.c = col(c); m.visible = false; scene.add(m); return m; });
  const cone = new THREE.ConeGeometry(1.25, 8, 18, 1, true); cone.translate(0, -4, 0); const beams = [];
  for (let k = 0; k < 8; k++) { const m = mk(cone, `void main(){ float f=smoothstep(0.0,1.0,vUv.y); gl_FragColor=vec4(${k % 2 ? 'uA' : 'uC'}*f*f*(0.12+0.3*uB)*uP,1.0); }`, { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }); const a = k / 8 * PI * 2; m.position.set(ox + Math.cos(a) * 9.5, H - 0.7, oz + FZ + Math.sin(a) * 8); m.userData.a = a; beams.push(m); }
  const lit = [ox - 6, 7, oz - 4, ox + 6, 7, oz - 4, ox - 17, 5, oz, ox + 15, 5, oz + 4, ox, 5, oz + 11, ox + 17, 4, oz - 13, ox - 17, 4, oz - 14];
  return { id: p.id, name: p.name, club: true, netKey: 'NC:' + p.id, anchor: [p.doorX, p.doorZ], camMax: 6.5, mesh, dust, floor, disc, halo, beams, uni, power: 1, lights: lit, npcs: [], C,
    on: { sky: K.shade(C.a, 1), amb: 0.72, lamp: C.a, pow: 1.15, tint: [1.02, 0.96, 1.06] }, off: { sky: 0x8a90a0, amb: 0.34, lamp: 0x8a90a0, pow: 0.3, tint: [0.86, 0.92, 1.0] }, mood: null };
}
function ringY(b, x, y, z, r, t, c, n = 44) { for (let k = 0; k < n; k++) { const a = (k + 0.5) / n * PI * 2, l = PI * r / n * 1.04; FN.at(b, x + Math.cos(a) * r, y, z + Math.sin(a) * r, PI / 2 - a, () => b.boxMM(-l, -t, -t, l, t, t, c, E, { bottom: true })); } }
// what runs on the disc: the moon over water, lightning, rings opening, a sun coming up
const PICTURE = [
  `void main(){ vec2 p=(vUv-0.5)*2.0; float m=smoothstep(0.50,0.48,length(p-vec2(0.0,0.18))), k=smoothstep(0.50,0.46,length(p-vec2(0.24+0.05*sin(uT*0.3),0.26))); vec3 c=mix(vec3(0.02,0.04,0.12),uC*0.22,0.5-0.5*p.y); float st=step(0.993,fract(sin(dot(floor(p*26.0),vec2(12.98,78.23)))*43758.5)); c+=st*(0.5+0.5*sin(uT*2.0+p.x*40.0))*step(-0.3,p.y);
    c=mix(c,uA*(0.9+0.5*uB),m*(1.0-k)); if(p.y<-0.34){ float d=-0.34-p.y; float w=sin(p.x*(9.0+d*20.0)+uT*2.0)*sin(d*60.0-uT*3.0); c=uC*0.12+uA*smoothstep(0.35+d*0.5,0.0,abs(p.x+w*0.12))*(0.5+0.5*w)*(0.6+uB); } gl_FragColor=vec4(c*uP,1.0); }`,
  `float n(float x){ return fract(sin(x*127.1)*43758.5); } void main(){ vec2 p=(vUv-0.5)*2.0; vec3 c=vec3(0.02,0.03,0.05); float b=floor(uT); for(int i=0;i<4;i++){ float fi=float(i); float x=0.0,y=p.y*3.0+fi; float q=floor(y*2.0); x=mix(n(q+b*7.0+fi*31.0),n(q+1.0+b*7.0+fi*31.0),fract(y*2.0))-0.5+(fi-1.5)*0.35; float d=abs(p.x-x); c+=mix(uA,uC,mod(fi,2.0))*(0.012/(d+0.01))*(0.25+1.5*uB*step(0.4,n(b+fi))); }
    c+=uA*0.08*step(0.92,fract(p.y*14.0+uT)); gl_FragColor=vec4(c*uP,1.0); }`,
  `void main(){ vec2 p=(vUv-0.5)*2.0; float r=length(p), a=atan(p.y,p.x); vec3 c=vec3(0.02,0.02,0.05); for(int i=0;i<5;i++){ float q=fract(uT*0.12+float(i)*0.2), w=0.03+0.05*q; c+=mix(uA,uC,q)*smoothstep(w,0.0,abs(r-q*1.1-0.03*sin(a*6.0+uT+float(i))))*(1.0-q)*1.3; } c+=uA*smoothstep(0.24,0.0,r)*(0.5+uB); gl_FragColor=vec4(c*uP,1.0); }`,
  `void main(){ vec2 p=(vUv-0.5)*2.0-vec2(0.0,-0.25); float r=length(p), a=atan(p.y,p.x); vec3 c=mix(uA*0.35,vec3(0.10,0.02,0.10),clamp(p.y,0.0,1.0)); float ray=step(0.5,fract(a*9.0/3.14159+uT*0.12)); c+=ray*uC*0.32*(0.5+uB)*step(0.0,p.y); float s=smoothstep(0.48,0.46,r); float bars=step(0.0,p.y+0.02)+step(0.45,fract(p.y*11.0+uT*0.3)); c=mix(c,mix(uA,uC,clamp(p.y*1.6+0.4,0.0,1.0))*(1.0+0.4*uB),s*clamp(bars,0.0,1.0)); if(p.y<0.0) c=mix(c,uA*0.12,0.5*(1.0-s)); gl_FragColor=vec4(c*uP,1.0); }`,
];
export function showInside(I, on, open) { I.mesh.visible = on; I.dust.visible = on && !open; const m = on && open; I.floor.visible = I.disc.visible = on; for (const h of I.halo) h.visible = on; for (const q of I.beams) q.visible = m; I.mood = open ? I.on : I.off; }
export function dropInside(scene, I) { for (const m of [I.mesh, I.dust, I.floor, I.disc, ...I.halo, ...I.beams]) { scene.remove(m); m.traverse((o) => { if (o.geometry && o !== m) o.geometry.dispose(); }); if (m.geometry) m.geometry.dispose(); } }
// t: beats since the music began; hit: 1 on the beat, falling to 0; p: how much power it gets
export function lightInside(I, t, hit, p) {
  const u = I.uni, a = ROOM; u.uT.value = t; u.uB.value = hit; u.uP.value = p;
  I.halo.forEach((h, i) => { const s = Math.sin(t * 0.39 + i * 1.7), c = Math.cos(t * 0.27 + i * 2.3), w = p * (i === 1 ? -1 : 1); h.rotation.set(PI / 2 + s * 0.34 * w, c * 0.34 * w, 0); h.position.y = 6.5 - i * 0.12 + Math.sin(t * 0.2 + i) * 0.35 * p; h.material.color.copy(h.userData.c).multiplyScalar(0.12 + p * (0.5 + 0.9 * hit * (((Math.floor(t) + i) % 3) ? 0.45 : 1))); });
  I.beams.forEach((m, i) => { const q = m.userData.a; m.rotation.set(Math.sin(t * 0.3 + q * 2) * 0.55, 0, Math.cos(t * 0.23 + q * 3) * 0.55); m.visible = p > 0.3 && (Math.floor(t / 4) + i) % 3 !== 0; }); void a;
}
