// Underground Bases: two compounds out in the Everglades and South Dade (Dark Estates → Bases).
// Drive or walk onto the round lift and ride it down: the platform sinks into the shaft with you on it, the camera
// closes in and follows you all the way, the blast doors slide shut overhead, and you come down through the
// ceiling of your own base. Everyone who owns the same base has their own copy of it: friends standing on the lift (or sitting in
// your car) ride down with you and pick whose base they end up in. The lift takes you back up the same way.
// Underneath: the lift bay, a garage for 5 cars, a workshop and the conference room with the planning board
// (the Government Raid and the Military Ops storyline). Upgrades (Dark Estates) open the doors to more:
// a Living Area, a Gym, the Drone Room, the Underground Hangar (with a plane lift up to the base's own
// airstrip) and Tunnel Access (a rail cart into the old service tunnels: one-way rides to spots around Miami).
import * as THREE from './three.js';
import { G, bus, dist, clamp, fmtMoney, escapeHtml } from './game.js';
import { GeoBuilder, F } from './models.js';
import { MAT, U } from './render.js';
import { BASES } from './map.js';
import { text, textPx } from './archi.js';
import { VEH } from './vehicles.js';
import { BaseDrone } from './basedrone.js';

const W = 72, D = 46, H = 7, LIFT = [-26, 0], LIFT_R = 7, SHAFT_R = LIFT_R + 1.2, BAYS = [-14.5, -7.75, -1, 5.75, 12.5], CAP = 5;
const ORANGE = 0xff8a1f, TEAL = 0x29f0ff, STEEL = 0x5a5f66, CONC = 0x8a877f, YEL = 0xffd23f;
const S = 7, RIDE_T = 6.2, UP_H = 12.6;          // the surface half of a lift ride travels S metres; the base's shaft above its ceiling
// the main lift as one continuous drop: S metres down the surface shaft, then LT metres down the base's shaft (from
// high up above its ceiling to the floor). The two shafts are identical where they meet, so the swap is invisible
const LT = 12, LD = S + LT;
const PS = 8, PLANE_T = 6.4;                     // the plane lift: travel per half, ride time
const HG = { x0: -96.4, x1: -36.8, z0: -30, z1: 30, h: 12, lift: [-70, -10], half: 11 };
const TUN = { x0: -36, x1: -14, z0: -36, z1: -23.4, track: -31, cart: [-26, -31], end: 70, T: 4.2 };
const WING = { z0: D / 2 + 0.4, z1: D / 2 + 22.4 };
// openings in the main hall's walls: shut (a steel panel with a sign) until that upgrade is installed
const DOORS = {
  living: { wall: 'S', a: -33, b: -29, label: 'LIVING AREA' }, gym: { wall: 'S', a: -5, b: -1, label: 'GYM' }, drone: { wall: 'S', a: 31, b: 35, label: 'DRONE ROOM' },
  hangar: { wall: 'W', a: 11, b: 21, label: 'HANGAR' }, tunnel: { wall: 'N', a: -33, b: -29, label: 'TUNNELS' },
};
export const UPGRADES = [
  { id: 'living', name: 'Living Area', icon: '🛋️', price: 180000, desc: 'Bed (sleep till morning, full health), wardrobe, kitchen, a lounge with a stereo.' },
  { id: 'gym', name: 'Gym', icon: '🏋️', price: 140000, desc: 'Treadmills, benches, bags and weights: train strength and stamina for free.' },
  { id: 'drone', name: 'Drone Room', icon: '🛸', price: 350000, desc: 'Fly recon drones out of the lift shaft and all over Miami from the consoles.' },
  { id: 'hangar', name: 'Underground Hangar', icon: '🛩️', price: 900000, desc: 'Three planes and a plane lift up to the base\'s own private airstrip.' },
  { id: 'tunnel', name: 'Tunnel Access', icon: '🚇', price: 500000, desc: 'A rail cart into the old service tunnels: fast travel to spots around Miami. One way only.' },
];
const PLANES = [{ type: 'stunt', x: -88, z: 18 }, { type: 'cessna', x: -73, z: 18 }, { type: 'jet', x: -52, z: 18 }];
// two more bays for planes of your own (anything you fly down the plane lift that isn't one of the three above)
const HELI_BUY = 950000;
const MYPARK = [{ x: -89, z: -14 }, { x: -48, z: -14 }];
// what a broker pays for one of yours (the Halcyon: half what it cost)
const PLANE_SELL = { cessna: 60000, stunt: 90000, jet: 400000 };
// where the tunnels come out (snapped to the nearest sidewalk; named after the district they're in)
const STOPS = [[-160, 500], [110, 150], [1000, 60], [-325, -665], [-110, 720], [470, 410], [-640, -300], [-1000, -430], [790, 110]];

const ss = (u) => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
// where the two platforms are at time u of a ride (dir -1: down into the base, +1: up to the surface).
// Every ride moves both, so everyone sees them: the surface one sinks with the riders and comes back up empty,
// the base's one goes up its shaft to fetch them and brings them down (and the other way round going up).
export function surfY(dir, u, s = S) {
  if (dir < 0) return u <= 0.5 ? -2 * s * ss(u) : -s * (1 - ss((u - 0.75) / 0.5));
  return u <= 0.5 ? -s * ss(u * 2) : -2 * s + 2 * s * ss(u);
}
export function innY(dir, u, s = S) {
  if (dir < 0) return u <= 0.5 ? s * ss(u * 2) : 2 * s - 2 * s * ss(u);
  return u <= 0.5 ? 2 * s * ss(u) : s * (1 - ss((u - 0.75) / 0.5));
}
// the main lift: riders follow one eased curve over the whole LD-metre drop and change shafts at the depth where
// the two match (same speed either side). The empty platform at the other end fetches / goes home around them.
const invSS = (y) => { let a = 0, b = 1; for (let i = 0; i < 30; i++) { const m = (a + b) / 2; if (ss(m) < y) a = m; else b = m; } return (a + b) / 2; };
export const SWAP_DN = invSS(S / LD), SWAP_UP = invSS(LT / LD);
export function liftSurfY(dir, u) {
  if (dir < 0) return u <= SWAP_DN ? -LD * ss(u) : -S * (1 - ss((u - 0.75) / 0.5));
  return u <= SWAP_UP ? -S * ss(u / SWAP_UP) : LD * ss(u) - LD;
}
export function liftInnY(dir, u) {
  if (dir < 0) return u <= SWAP_DN ? LT * ss(u / SWAP_DN) : LD - LD * ss(u);
  return u <= SWAP_UP ? LD * ss(u) : LT * (1 - ss((u - 0.75) / 0.5));
}
// [from, to] intervals of a0..a1 that aren't in any gap
function segs(a0, a1, gaps) {
  const out = [];
  let at = a0;
  for (const [g0, g1] of gaps.slice().sort((p, q) => p[0] - q[0])) { if (g0 > at) out.push([at, g0]); at = Math.max(at, g1); }
  if (at < a1) out.push([at, a1]);
  return out;
}

function liftDisc(r, col) {
  const b = new GeoBuilder(), N = 28;
  for (let k = 0; k < N; k++) {
    const a0 = k / N * Math.PI * 2, a1 = (k + 1) / N * Math.PI * 2;
    b.tri([0, 0.12, 0], [Math.cos(a1) * r, 0.12, Math.sin(a1) * r], [Math.cos(a0) * r, 0.12, Math.sin(a0) * r], col);
    b.tri([0, 0.13, 0], [Math.cos(a1) * r * 0.25, 0.13, Math.sin(a1) * r * 0.25], [Math.cos(a0) * r * 0.25, 0.13, Math.sin(a0) * r * 0.25], k % 2 ? 0x111111 : YEL, F.EMIT);
    b.quad([Math.cos(a0) * r, 0.12, Math.sin(a0) * r], [Math.cos(a1) * r, 0.12, Math.sin(a1) * r], [Math.cos(a1) * r, -2, Math.sin(a1) * r], [Math.cos(a0) * r, -2, Math.sin(a0) * r], 0x3a3d42);
    // underside, so it reads as a platform when it's above you in the shaft
    b.tri([0, -2, 0], [Math.cos(a0) * r, -2, Math.sin(a0) * r], [Math.cos(a1) * r, -2, Math.sin(a1) * r], 0x2a2c30);
  }
  for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; b.box(Math.cos(a) * r * 0.62, 0.12, Math.sin(a) * r * 0.62, 0.5, 0.03, 0.5, 0x2a2d33); }
  return b.build();
}
// the blast doors over the lift shaft: two steel leaves that slide shut over the riders on the way down (and
// open again on the way up). side: -1 / +1, the leaf's half. Hazard stripes along the seam on top, a lit seam below.
function hatchLeaf(side) {
  const b = new GeoBuilder(), L = 7.9, Z = 7.9;
  const bx = (x0, y0, z0, x1, y1, z1, c, f = 255) => b.boxMM(Math.min(x0, x1), y0, Math.min(z0, z1), Math.max(x0, x1), y1, Math.max(z0, z1), c, f, { bottom: true });
  bx(0, -0.36, -Z, side * L, -0.06, Z, 0x4a4e55, F.METAL);
  for (let k = 0; k < 16; k++) { const z0 = -Z + k * (2 * Z / 16); bx(side * 0.02, -0.06, z0, side * 0.9, -0.03, z0 + 2 * Z / 16, k % 2 ? 0x111111 : YEL, F.EMIT); }
  for (const x of [2.6, 5.2]) bx(side * (x - 0.08), -0.06, -Z + 0.4, side * (x + 0.08), -0.04, Z - 0.4, 0x3a3d42);
  bx(side * 0.02, -0.39, -Z, side * 0.3, -0.36, Z, 0xff8a1f, F.EMIT); // the seam strip you see from under it
  bx(side * 0.3, -0.38, -Z, side * L, -0.36, Z, 0x22252a);
  return b.build();
}
// how shut the surface blast doors are at time u of a ride (0 open .. 1 shut). Down: they close over you once
// the platform is deep enough, and open again for the empty platform coming back up. Up: they close behind the
// platform going down to fetch you and open as you come up.
export function hatchShut(dir, u) {
  if (dir < 0) return u < 0.75 ? ss((u - (SWAP_DN - 0.15)) / 0.12) : 1 - ss((u - 0.78) / 0.14);
  return u < SWAP_UP ? ss((u - 0.3) / 0.2) : 1 - ss((u - (SWAP_UP + 0.03)) / 0.16);
}
// the plane lift: a big square platform with a hazard edge
export function liftSquare(h) {
  const b = new GeoBuilder();
  b.boxMM(-h, -1.6, -h, h, 0.1, h, 0x7a7f86, F.METAL, { bottom: true });
  for (let k = 0; k < 16; k++) {
    const t0 = -h + k * (2 * h / 16), t1 = t0 + 2 * h / 16, c = k % 2 ? 0x111111 : YEL;
    b.boxMM(t0, 0.1, -h, t1, 0.13, -h + 0.6, c, F.EMIT); b.boxMM(t0, 0.1, h - 0.6, t1, 0.13, h, c, F.EMIT);
    b.boxMM(-h, 0.1, t0, -h + 0.6, 0.13, t1, c, F.EMIT); b.boxMM(h - 0.6, 0.1, t0, h, 0.13, t1, c, F.EMIT);
  }
  for (const s of [-1, 1]) b.boxMM(-0.15 + s * 4, 0.1, -h + 1, 0.15 + s * 4, 0.12, h - 1, 0xf2f2f2);
  return b.build();
}

function buildInterior(scene, ox, oz, name) {
  const b = new GeoBuilder();
  const bx = (x0, z0, x1, z1, y0, y1, col, flag = 255, o, bb = b) => bb.boxMM(ox + Math.min(x0, x1), y0, oz + Math.min(z0, z1), ox + Math.max(x0, x1), y1, oz + Math.max(z0, z1), col, flag, o);
  const col = (x0, z0, x1, z1, h, y0 = -1) => G.city.collider(ox + Math.min(x0, x1), oz + Math.min(z0, z1), ox + Math.max(x0, x1), oz + Math.max(z0, z1), h, 'wall', y0);
  const wall = (x0, z0, x1, z1, c = CONC, h = H) => { bx(x0, z0, x1, z1, 0, h, c); col(x0, z0, x1, z1, h); };
  const solid = (x0, z0, x1, z1, h, c, flag) => { bx(x0, z0, x1, z1, 0, h, c, flag); col(x0, z0, x1, z1, h); };
  const lights = [], spots = [];
  const lamp = (x, z, c = 0xfff0d8, y = H) => { bx(x - 1.6, z - 0.12, x + 1.6, z + 0.12, y - 0.25, y - 0.1, c, F.EMIT, { bottom: true }); lights.push(ox + x, y - 0.6, oz + z); };
  const sign = (str, x, y, z, yaw, w, c = 0xffffff, plate = 0x1c1d21, h = 0.7, bb = b) => {
    bb.push(new THREE.Matrix4().makeTranslation(ox + x, 0, oz + z).multiply(new THREE.Matrix4().makeRotationY(yaw)));
    bb.box(0, y, -0.04, w, h, 0.06, plate); text(bb, str, 0, y + (h - textPx(str, w - 0.3, h - 0.2) * 5) / 2, 0, textPx(str, w - 0.3, h - 0.2), c, F.EMIT);
    bb.pop();
  };
  const spot = (up, k, x, z, extra = {}) => spots.push(Object.assign({ up, k, x: ox + x, z: oz + z }, extra));
  const gapsOf = (w) => Object.values(DOORS).filter((d) => d.wall === w).map((d) => [d.a, d.b]);
  // ---------------------------------------------------------------- the main hall
  bx(-W / 2, -D / 2, W / 2, D / 2, -0.1, 0.02, 0x4a4c50);
  // the ceiling, with the lift shaft cut out of it (four slabs round a square, then a ring round the circle)
  const [lx, lz] = LIFT, R = SHAFT_R, cl = { top: false, bottom: true };
  bx(lx + R, -D / 2, W / 2, D / 2, H, H + 0.3, 0x2a2c30, 255, cl); bx(-W / 2, -D / 2, lx - R, D / 2, H, H + 0.3, 0x2a2c30, 255, cl);
  bx(lx - R, -D / 2, lx + R, lz - R, H, H + 0.3, 0x2a2c30, 255, cl); bx(lx - R, lz + R, lx + R, D / 2, H, H + 0.3, 0x2a2c30, 255, cl);
  const N = 24, P = (a, r, y) => [ox + lx + Math.cos(a) * r, y, oz + lz + Math.sin(a) * r];
  for (let k = 0; k < N; k++) {
    const a0 = k / N * Math.PI * 2, a1 = (k + 1) / N * Math.PI * 2, am = (a0 + a1) / 2;
    b.quad(P(a0, R, H - 0.01), P(a0, R * 1.42, H - 0.01), P(a1, R * 1.42, H - 0.01), P(a1, R, H - 0.01), 0x2a2c30);
    // the shaft above the ceiling the platform comes down from: closed tube, light rings, a cap
    const [x0, , z0] = P(a0, R, 0), [x1, , z1] = P(a1, R, 0);
    b.quad([x1, H, z1], [x0, H, z0], [x0, H + UP_H, z0], [x1, H + UP_H, z1], 0x5a5c60);
    for (const ry of [H + 2.2, H + 5.2, H + 8.2]) { const [u0, , w0] = P(a0, R - 0.03, 0), [u1, , w1] = P(a1, R - 0.03, 0); b.quad([u1, ry, w1], [u0, ry, w0], [u0, ry + 0.14, w0], [u1, ry + 0.14, w1], k % 2 ? 0xfff0d8 : ORANGE, F.EMIT); }
    b.tri([ox + lx, H + UP_H, oz + lz], P(a0, R, H + UP_H), P(a1, R, H + UP_H), 0x1c1d21);
    // the lift bay below: a round wall open towards the garage (+x), hazard ring on the floor
    b.quad(P(a0, R - 0.6, 0.04), P(a0, R, 0.04), P(a1, R, 0.04), P(a1, R - 0.6, 0.04), k % 2 ? 0x111111 : YEL, F.EMIT);
    if (Math.cos(am) > 0.55) continue;
    b.quad([x1, 0, z1], [x0, 0, z0], [x0, H, z0], [x1, H, z1], 0x6a6c70);
    G.city.collider(Math.min(x0, x1) - 0.2, Math.min(z0, z1) - 0.2, Math.max(x0, x1) + 0.2, Math.max(z0, z1) + 0.2, H, 'wall', -1);
  }
  // the top of the shaft is a copy of the surface one: the same dark tube and light rings, and the same blast doors
  // shut overhead (see hatchLeaf). The ride swaps from one shaft to the other just after the doors close, so
  // nothing in view changes: no walls vanishing, no jump
  {
    const NS = 40, PR = 7.1, yt = LD, cx = ox + lx, cz = oz + lz, Q = (a, r, y) => [cx + Math.cos(a) * r, y, cz + Math.sin(a) * r];
    for (let k = 0; k < NS; k++) {
      const a0 = k / NS * Math.PI * 2, a1 = (k + 1) / NS * Math.PI * 2;
      b.quad(Q(a0, PR, yt), Q(a0, PR, H), Q(a1, PR, H), Q(a1, PR, yt), 0x3a3d42);
      for (const ry of [yt - 2.4, yt - 5.6, yt - 8.8]) b.quad(Q(a0, PR - 0.03, ry + 0.14), Q(a0, PR - 0.03, ry), Q(a1, PR - 0.03, ry), Q(a1, PR - 0.03, ry + 0.14), k % 2 ? 0xfff0d8 : 0xff8a1f, F.EMIT);
      b.quad(Q(a0, PR, H - 0.01), Q(a0, R, H - 0.01), Q(a1, R, H - 0.01), Q(a1, PR, H - 0.01), 0x2a2c30);
    }
  }
  lights.push(ox + lx, H + 4, oz + lz);
  for (let x = -32; x <= 32; x += 8) if (x < lx - R - 0.3 || x > lx + R + 0.3) bx(x - 0.25, -D / 2, x + 0.25, D / 2, H - 0.7, H, STEEL, F.METAL, { bottom: true });
  // walls, with door openings for the upgrades (a lintel over each)
  for (const [a, c] of segs(-W / 2 - 0.4, W / 2 + 0.4, gapsOf('S'))) wall(a, D / 2, c, D / 2 + 0.4);
  for (const [a, c] of segs(-W / 2 - 0.4, W / 2 + 0.4, gapsOf('N'))) wall(a, -D / 2 - 0.4, c, -D / 2);
  for (const [a, c] of segs(-D / 2, D / 2, gapsOf('W'))) wall(-W / 2 - 0.4, a, -W / 2, c);
  wall(W / 2, -D / 2, W / 2 + 0.4, D / 2);
  for (const d of Object.values(DOORS)) {
    const top = d.wall === 'W' ? 4.6 : 3.4;
    if (d.wall === 'W') { bx(-W / 2 - 0.4, d.a, -W / 2, d.b, top, H, CONC); bx(-W / 2 + 0.02, d.a - 0.3, -W / 2 + 0.12, d.b + 0.3, top - 0.3, top, YEL, F.EMIT); }
    else { const zw = d.wall === 'S' ? D / 2 : -D / 2 - 0.4; bx(d.a, zw, d.b, zw + 0.4, top, H, CONC); bx(d.a - 0.3, d.wall === 'S' ? D / 2 - 0.12 : -D / 2 + 0.02, d.b + 0.3, d.wall === 'S' ? D / 2 - 0.02 : -D / 2 + 0.12, top - 0.3, top, YEL, F.EMIT); }
  }
  for (const z of [-D / 2 + 0.05, D / 2 - 0.05]) for (const [a, c] of segs(-W / 2, W / 2, gapsOf(z < 0 ? 'N' : 'S').map(([p, q]) => [p - 0.3, q + 0.3]))) bx(a, z - 0.03, c, z + 0.03, 1.2, 1.35, ORANGE, F.EMIT);
  sign('LIFT · SURFACE', lx, 5.2, lz - R + 0.2, 0, 4.2, 0xffffff, 0x1c1d21, 0.6);
  // the garage: 5 bays on the north side, numbers, lane arrows, steel columns
  for (let i = 0; i < CAP; i++) {
    const x = BAYS[i];
    for (const s of [-1, 1]) bx(x + s * 3.1 - 0.08, -D / 2 + 0.5, x + s * 3.1 + 0.08, -14, 0.02, 0.03, YEL, F.EMIT);
    sign(`BAY ${i + 1}`, x, 4.0, -D / 2 + 0.45, 0, 2.2, 0x111111, YEL, 0.55);
    bx(x - 1.2, -D / 2 + 0.3, x + 1.2, -D / 2 + 0.5, 0, 0.4, 0x3a3d42);
  }
  for (const x of [-18, -4.4, 9.1]) solid(x - 0.35, -12.6, x + 0.35, -11.9, H, STEEL, F.METAL);
  for (let x = -16; x < 14; x += 6) bx(x, -0.2, x + 3, 0.2, 0.02, 0.03, 0xf2f2f2);
  // the workshop (south): benches, a car lift, tyre stacks, tool walls
  solid(-18, D / 2 - 2, -6, D / 2 - 0.4, 0.95, 0x5a5f66, F.METAL); bx(-18, D / 2 - 0.45, -6, D / 2 - 0.4, 1.2, 3.0, 0x8a8f96, F.METAL);
  for (let i = 0; i < 6; i++) bx(-17.5 + i * 2, D / 2 - 0.5, -16.5 + i * 2, D / 2 - 0.42, 1.5 + (i % 3) * 0.4, 2.4, [ORANGE, 0xd62828, 0x1d4fd8][i % 3]);
  for (const s of [-1, 1]) solid(2 + s * 2.8 - 0.25, 15, 2 + s * 2.8 + 0.25, 15.6, 3.2, 0xd62828);
  for (let k = 0; k < 4; k++) b.cyl(ox + 10, 0.2 + k * 0.5, oz + 20, 0.4, 0.4, 10, 0x141414, 96);
  // the conference room behind a steel frame: low wall + uprights, so the whole base is one space
  wall(15.8, -D / 2, 16.2, -2.2, 0x3a3d42, 1.1); wall(15.8, 2.2, 16.2, D / 2, 0x3a3d42, 1.1);
  for (let z = -D / 2 + 2; z < D / 2; z += 4) if (Math.abs(z) > 3) solid(15.75, z - 0.15, 16.25, z + 0.15, H, STEEL, F.METAL);
  bx(15.8, -D / 2, 16.2, D / 2, H - 1.2, H - 0.9, STEEL, F.METAL);
  bx(16.2, -D / 2, W / 2, D / 2, 0.02, 0.03, 0x1c1e22);
  // the table with the holo map of Miami (the Government Tower glowing), chairs, wall screens
  solid(21, -3.2, 33, 3.2, 0.85, 0x1c1d21); bx(21, -3.2, 33, 3.2, 0.85, 0.9, ORANGE, F.EMIT, { top: false });
  bx(22, -2.4, 32, 2.4, 0.9, 0.92, 0x0c2a3a, F.EMIT);
  for (let i = 0; i < 14; i++) bx(22.3 + (i % 7) * 1.4, -2 + Math.floor(i / 7) * 2.6, 23 + (i % 7) * 1.4, -1.2 + Math.floor(i / 7) * 2.6, 0.92, 0.92 + 0.1 + (i * 37 % 9) * 0.08, TEAL, F.EMIT);
  bx(26.6, -0.4, 27.4, 0.4, 0.92, 2.2, 0x5fb0ff, F.EMIT);
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { bx(22.4 + i * 2.4, s * 4.2 - 0.3, 23 + i * 2.4, s * 4.2 + 0.3, 0, 0.5, 0x2a2d33); bx(22.4 + i * 2.4, s * 4.5 - 0.08, 23 + i * 2.4, s * 4.5 + 0.08, 0.5, 1.2, 0x2a2d33); }
  bx(W / 2 - 0.3, -8, W / 2 - 0.1, 8, 1.5, 5.2, 0x111111);
  for (let i = 0; i < 3; i++) bx(W / 2 - 0.32, -7.5 + i * 5.2, W / 2 - 0.3, -3 + i * 5.2, 1.8, 4.9, [0x3a8adf, 0x12305a, 0x3a8adf][i], F.EMIT);
  // the planning board (north wall) and the gear lockers (south wall)
  bx(20, -D / 2 + 0.4, 32, -D / 2 + 0.5, 1.2, 4.2, 0x30353c, F.METAL);
  bx(20.2, -D / 2 + 0.5, 31.8, -D / 2 + 0.52, 1.35, 4.05, 0x12305a, F.EMIT);
  for (let i = 0; i < 5; i++) bx(20.6 + i * 2.2, -D / 2 + 0.52, 21.8 + i * 2.2, -D / 2 + 0.54, 1.6 + (i % 2) * 1.1, 2.6 + (i % 2) * 1.1, [0xffffff, 0x5fb0ff][i % 2]);
  sign('PLANNING', 26, 4.4, -D / 2 + 0.6, 0, 8, 0xffffff, 0x8a1a1a, 0.6);
  for (let i = 0; i < 6; i++) solid(20 + i * 1.8, D / 2 - 1.1, 21.6 + i * 1.8, D / 2 - 0.4, 2.3, 0x3a4a3a, F.METAL);
  sign(escapeHtml(name).toUpperCase(), 0, 5.6, D / 2 - 0.45, Math.PI, 12, ORANGE, 0x111214, 0.8);
  for (let x = -12; x <= 10; x += 11) for (const z of [-17, -4, 9]) lamp(x, z);
  for (const [x, z] of [[24, -14], [24, 0], [24, 14], [32, -8], [32, 8]]) lamp(x, z, 0xd8ecff);
  lamp(-31, 15, 0xffe0b8); lamp(-31, -15, 0xffe0b8);

  // ---------------------------------------------------------------- the south wing: Living Area, Gym, Drone Room
  const z0 = WING.z0, z1 = WING.z1;
  bx(-W / 2, z0, W / 2, z1, H, H + 0.3, 0x2a2c30, 255, cl);
  wall(-W / 2 - 0.4, z0, -W / 2, z1 + 0.4); wall(W / 2, z0, W / 2 + 0.4, z1 + 0.4); wall(-W / 2 - 0.4, z1, W / 2 + 0.4, z1 + 0.4);
  wall(-12.2, z0, -11.8, z1, 0x7a7670); wall(11.8, z0, 12.2, z1, 0x3a3d42);
  // Living Area: warm floor, rug, couch facing a screen, kitchen + fridge, wardrobe, a big bed
  bx(-36, z0, -12.2, z1, -0.1, 0.02, 0x6b4a32);
  bx(-29, 27.2, -21, 32.4, 0.02, 0.035, 0x8a2d3a);
  bx(-28.5, D / 2 + 0.42, -21.5, D / 2 + 0.52, 1.4, 3.6, 0x111111); bx(-28.2, D / 2 + 0.52, -21.8, D / 2 + 0.54, 1.55, 3.45, 0x2a5aa8, F.EMIT);
  solid(-28, 30, -22, 31.2, 0.45, 0x3a3a44); bx(-28, 31.2, -22, 31.8, 0, 1.05, 0x3a3a44); col(-28, 31.2, -22, 31.8, 1.05);
  for (const x of [-27.6, -25.2, -22.8]) bx(x, 30.1, x + 1.9, 31.1, 0.45, 0.62, 0x4a4a58);
  solid(-26.5, 28.2, -23.5, 29.2, 0.4, 0x5a4030);
  spot('living', 'tv', -25, 28.0);
  solid(-13.6, 25, -12.2, 33.5, 0.95, 0xd8d4cc); bx(-13.62, 25, -12.2, 33.5, 0.95, 1.0, 0x2a2a2a);
  solid(-13.9, 34.2, -12.2, 36.2, 2.1, 0xe6e8ea, F.METAL); bx(-13.92, 35.1, -13.9, 35.3, 0.9, 1.7, 0x9aa0a6, F.METAL);
  spot('living', 'fridge', -14.9, 35.2);
  solid(-36, 29.6, -35.1, 33.4, 2.4, 0x5a3a24); bx(-35.12, 31.45, -35.08, 31.55, 0.4, 2.2, 0x2a1a10);
  spot('living', 'wardrobe', -34.2, 31.5);
  solid(-35.8, 40.6, -31.2, 43.6, 0.55, 0x3a2a20); bx(-35.6, 40.8, -31.4, 43.4, 0.55, 0.7, 0xf2efe8); bx(-35.5, 41.1, -34.6, 43.1, 0.7, 0.85, 0xffffff);
  bx(-36, 40.4, -35.8, 43.8, 0, 1.6, 0x3a2a20);
  spot('living', 'bed', -30.4, 42.1, { lie: [ox - 33.6, oz + 42.1], yaw: -Math.PI / 2 });
  sign('LIVING AREA', -24, 5.4, z1 - 0.05, Math.PI, 7, 0xffd8a8, 0x2a1a10, 0.7);
  for (const [x, z] of [[-30, 30], [-18, 30], [-30, 40], [-18, 40]]) lamp(x, z, 0xffd8a8);
  // Gym: rubber floor, mirror wall, treadmills, benches, bags, weights
  bx(-11.8, z0, 11.8, z1, -0.1, 0.02, 0x26282c);
  for (let x = -10; x <= 10; x += 4) bx(x - 0.04, z0, x + 0.04, z1, 0.02, 0.025, 0x3a3c40);
  bx(-11.6, z1 - 0.12, 11.6, z1 - 0.02, 0.4, 3.2, 0x9fb8c8, F.EMIT);
  for (let i = 0; i < 3; i++) {
    const tx = -9 + i * 3, tz = 41.5;
    solid(tx - 0.45, tz - 1, tx + 0.45, tz + 0.9, 0.2, 0x1a1a1a); bx(tx - 0.35, tz - 0.9, tx + 0.35, tz + 0.8, 0.2, 0.22, 0x333333);
    for (const s2 of [-1, 1]) bx(tx + s2 * 0.42 - 0.04, tz + 0.7, tx + s2 * 0.42 + 0.04, tz + 0.8, 0, 1.3, 0x9aa0a6, F.METAL);
    bx(tx - 0.4, tz + 0.75, tx + 0.4, tz + 0.95, 1.25, 1.5, 0x111111); bx(tx - 0.3, tz + 0.74, tx + 0.3, tz + 0.75, 1.3, 1.45, 0x3dff8b, F.EMIT);
    spot('gym', 'gym', tx, tz - 0.2, { type: 'run', stat: 'sta', label: 'Run on the treadmill (stamina)', yaw: 0, lift: 0.22, r: 1 });
  }
  for (let i = 0; i < 2; i++) {
    const bx0 = 3 + i * 4, bz = 33;
    bx(bx0 - 0.25, bz - 0.9, bx0 + 0.25, bz + 0.9, 0, 0.45, 0x1a1a1a);
    for (const s2 of [-1, 1]) bx(bx0 + s2 * 0.6 - 0.04, bz - 0.95, bx0 + s2 * 0.6 + 0.04, bz - 0.85, 0, 1.2, 0x9aa0a6, F.METAL);
    bx(bx0 - 0.9, bz - 0.92, bx0 + 0.9, bz - 0.88, 1.15, 1.19, 0xc8ced6, F.METAL);
    for (const s2 of [-1, 1]) bx(bx0 + s2 * 0.8 - 0.05, bz - 1.1, bx0 + s2 * 0.8 + 0.05, bz - 0.7, 0.95, 1.39, 0x111111);
    spot('gym', 'gym', bx0 + 0.8, bz + 0.2, { type: 'bench', stat: 'str', label: 'Bench press (strength)', lie: [ox + bx0, oz + bz + 0.75], yaw: 0, lift: 0.5, r: 1.1 });
  }
  for (let i = 0; i < 2; i++) {
    const px = -8 + i * 4, pz = 29;
    bx(px - 0.05, pz - 0.05, px + 0.05, pz + 0.05, 2.3, H, 0x333333);
    b.cyl(ox + px, 0.8, oz + pz, 0.3, 1.5, 10, 0x8a1a1a);
    spot('gym', 'gym', px, pz + 0.8, { type: 'punch', stat: 'str', label: 'Hit the bag (strength)', yaw: Math.PI, r: 1 });
  }
  solid(6, 43.2, 10.5, 43.8, 0.9, 0x2b2b33);
  for (let i = 0; i < 7; i++) b.cyl(ox + 6.3 + i * 0.6 - 0.18, 0.95, oz + 43.5, 0.08, 0.36, 6, 0x111111, 255, 'x');
  spot('gym', 'gym', 8.2, 42.0, { type: 'curl', stat: 'str', label: 'Dumbbell curls (strength)', yaw: 0, r: 1.4 });
  bx(8.4, 27, 9.6, 27.2, 0, 2.4, 0x9aa0a6, F.METAL);
  spot('gym', 'gym', 9, 28.6, { type: 'squat', stat: 'sta', label: 'Squats (stamina)', yaw: Math.PI, r: 1.4 });
  sign('GYM', 0, 5.4, z1 - 0.15, Math.PI, 4, 0xffffff, 0x1d4fd8, 0.8);
  for (const [x, z] of [[-6, 30], [6, 30], [-6, 40], [6, 40]]) lamp(x, z, 0xf2f6ff);
  // Drone Room: dark, consoles under a wall of screens, drones on racks
  bx(12.2, z0, 36, z1, -0.1, 0.02, 0x1c1e24);
  bx(14, z1 - 0.12, 34, z1 - 0.02, 2.0, 5.8, 0x0a1622, F.EMIT);
  for (let i = 0; i < 9; i++) bx(14.5 + i * 2.2, z1 - 0.14, 14.56 + i * 2.2, z1 - 0.12, 2.1, 5.7, 0x1e4a6a, F.EMIT);
  for (let j = 0; j < 4; j++) bx(14.2, z1 - 0.14, 33.8, z1 - 0.12, 2.4 + j * 0.9, 2.44 + j * 0.9, 0x1e4a6a, F.EMIT);
  bx(23.5, z1 - 0.16, 24.5, z1 - 0.14, 3.6, 4.2, 0xff3b3b, F.EMIT);
  [18, 24, 30].forEach((x, i) => {
    solid(x - 2, 41.6, x + 2, 43, 0.8, 0x2a2d33, F.METAL);
    bx(x - 1.6, 42.6, x + 1.6, 42.7, 0.85, 1.9, 0x111111); bx(x - 1.45, 42.58, x + 1.45, 42.6, 0.95, 1.8, [0x29f0ff, 0x3dff8b, 0x5fb0ff][i], F.EMIT);
    bx(x - 0.3, 40, x + 0.3, 40.6, 0, 0.5, 0x2a2d33);
  });
  spot('drone', 'drone', 24, 40.9, { yaw: 0 });
  for (let i = 0; i < 3; i++) {
    solid(35, 27 + i * 4, 35.9, 29.5 + i * 4, 0.05, 0x3a3d42, F.METAL);
    for (const y of [0.9, 1.8]) { bx(35, 27 + i * 4, 35.9, 29.5 + i * 4, y, y + 0.06, 0x5a5f66, F.METAL); bx(35.2, 27.8 + i * 4, 35.7, 28.7 + i * 4, y + 0.06, y + 0.2, 0x111111); }
  }
  sign('DRONE ROOM', 24, 6.1, z0 + 0.05, 0, 6, 0x29f0ff, 0x0a1622, 0.6);
  for (const [x, z] of [[18, 32], [30, 32]]) lamp(x, z, 0x6fa8ff);

  // ---------------------------------------------------------------- the Underground Hangar (west)
  const hh = HG.h, [hlx, hlz] = HG.lift, hf = HG.half;
  bx(HG.x0, HG.z0, HG.x1, HG.z1, -0.1, 0.02, 0x55585c);
  bx(HG.x0, HG.z0, hlx - hf, HG.z1, hh, hh + 0.4, 0x2a2c30, 255, cl); bx(hlx + hf, HG.z0, HG.x1, HG.z1, hh, hh + 0.4, 0x2a2c30, 255, cl);
  bx(hlx - hf, HG.z0, hlx + hf, hlz - hf, hh, hh + 0.4, 0x2a2c30, 255, cl); bx(hlx - hf, hlz + hf, hlx + hf, HG.z1, hh, hh + 0.4, 0x2a2c30, 255, cl);
  // the shaft the plane lift rides up (walls face in), its cap
  { const a = ox + hlx - hf, c = ox + hlx + hf, e = oz + hlz - hf, f = oz + hlz + hf, y0 = hh, y1 = hh + 10;
    b.quad([a, y0, e], [c, y0, e], [c, y1, e], [a, y1, e], 0x5a5c60);
    b.quad([c, y0, f], [a, y0, f], [a, y1, f], [c, y1, f], 0x5a5c60);
    b.quad([a, y0, f], [a, y0, e], [a, y1, e], [a, y1, f], 0x5a5c60);
    b.quad([c, y0, e], [c, y0, f], [c, y1, f], [c, y1, e], 0x5a5c60);
    b.boxMM(a, y1, e, c, y1 + 0.2, f, 0x1c1d21, 255, { top: false, bottom: true }); }
  for (let x = HG.x0 + 4; x < HG.x1; x += 10) if (x < hlx - hf - 0.4 || x > hlx + hf + 0.4) bx(x - 0.3, HG.z0, x + 0.3, HG.z1, hh - 1, hh, STEEL, F.METAL, { bottom: true });
  wall(HG.x0 - 0.4, HG.z0 - 0.4, HG.x1 + 0.4, HG.z0, CONC, hh); wall(HG.x0 - 0.4, HG.z1, HG.x1 + 0.4, HG.z1 + 0.4, CONC, hh);
  wall(HG.x0 - 0.4, HG.z0, HG.x0, HG.z1, CONC, hh);
  for (const [a, c] of segs(HG.z0, HG.z1, [[DOORS.hangar.a, DOORS.hangar.b]])) wall(HG.x1, a, HG.x1 + 0.4, c, CONC, hh);
  bx(HG.x1, DOORS.hangar.a, HG.x1 + 0.4, DOORS.hangar.b, 4.6, hh, CONC);
  for (let k = 0; k < 4; k++) { const t = k * 2 * hf / 4; for (const [p, q] of [[hlx - hf + t, hlz - hf - 1.2], [hlx - hf + t, hlz + hf + 0.6]]) bx(p, q, p + hf / 4, q + 0.6, 0.02, 0.04, k % 2 ? 0x111111 : YEL, F.EMIT); }
  for (const p of [...PLANES, ...MYPARK]) bx(p.x - 0.1, p.z - 9, p.x + 0.1, p.z + 9, 0.02, 0.03, YEL, F.EMIT);
  for (const p of MYPARK) { bx(p.x - 7.5, p.z - 9.2, p.x + 7.5, p.z - 8.9, 0.02, 0.03, YEL, F.EMIT); sign('YOUR PLANE', p.x, 5.5, HG.z0 + 0.45, 0, 7, YEL, 0x1c1d21, 0.9); }
  sign('UNDERGROUND HANGAR', hlx, 8.6, HG.z1 - 0.45, Math.PI, 14, 0xffffff, 0x1c1d21, 1.0);
  for (let x = HG.x0 + 8; x < HG.x1; x += 14) for (const z of [-22, 22]) lamp(x, z, 0xfff6e0, hh);
  lights.push(ox + hlx, hh + 5, oz + hlz);

  // ---------------------------------------------------------------- Tunnel Access (north-west): a platform and a rail cart
  bx(TUN.x0, TUN.z0, TUN.x1, TUN.z1, -0.1, 0.02, 0x3c3e42);
  bx(TUN.x0, TUN.z0, TUN.x1, TUN.z1, H, H + 0.3, 0x2a2c30, 255, cl);
  wall(TUN.x0 - 0.4, TUN.z0 - 0.4, TUN.x0, TUN.z1); wall(TUN.x0 - 0.4, TUN.z0 - 0.4, TUN.x1 + 0.4, TUN.z0);
  wall(TUN.x1, TUN.z0, TUN.x1 + 0.4, -34); wall(TUN.x1, -28, TUN.x1 + 0.4, TUN.z1);
  bx(TUN.x1, -34, TUN.x1 + 0.4, -28, 4.5, H, CONC);
  // the tunnel itself (only the cart goes in: a barrier across the mouth)
  bx(TUN.x1, -34, TUN.end, -28, -0.1, 0.02, 0x2a2b2e);
  bx(TUN.x1, -34.4, TUN.end, -34, 0, 4.5, 0x45474b); bx(TUN.x1, -28, TUN.end, -27.6, 0, 4.5, 0x45474b);
  bx(TUN.x1, -34.4, TUN.end, -27.6, 4.5, 4.8, 0x2a2c30, 255, { top: false, bottom: true }); bx(TUN.end, -34.4, TUN.end + 0.4, -27.6, 0, 4.8, 0x111111);
  for (let x = TUN.x1 + 3; x < TUN.end; x += 6) { bx(x, -33.98, x + 1.4, -33.9, 3.2, 3.35, 0xfff0c8, F.EMIT); bx(x, -28.1, x + 1.4, -28.02, 3.2, 3.35, 0xfff0c8, F.EMIT); }
  for (const s of [-0.7, 0.7]) bx(TUN.x0 + 2, TUN.track + s - 0.06, TUN.end, TUN.track + s + 0.06, 0.02, 0.1, 0x9aa0a6, F.METAL);
  for (let x = TUN.x0 + 2; x < TUN.end; x += 1.2) bx(x, TUN.track - 1.1, x + 0.3, TUN.track + 1.1, 0.02, 0.05, 0x4a3a2a);
  col(TUN.x1 - 0.3, -34, TUN.x1 + 0.3, -28, 4.5);
  for (let k = 0; k < 6; k++) bx(TUN.x1 - 0.2, -34 + k, TUN.x1 - 0.1, -33 + k, 1.0, 1.2, k % 2 ? 0x111111 : YEL, F.EMIT);
  bx(TUN.x0 + 1, -27.6, TUN.x1 - 1, -27.4, 0.02, 0.04, YEL, F.EMIT);
  sign('SERVICE TUNNELS · ONE WAY', -25, 5.0, TUN.z0 + 0.05, 0, 10, 0xffffff, 0x2a2c30, 0.7);
  lamp(-30, -29, 0xffe8c0); lamp(-20, -29, 0xffe8c0);

  const mesh = new THREE.Mesh(b.build(), MAT.city);
  mesh.matrixAutoUpdate = false; mesh.updateMatrix(); mesh.visible = false;
  scene.add(mesh);
  // the closed doors: one small mesh + one collider each, hidden/switched off when the upgrade is in
  const blockers = {};
  for (const [id, d] of Object.entries(DOORS)) {
    const g = new GeoBuilder();
    const top = d.wall === 'W' ? 4.6 : 3.4;
    let c;
    if (d.wall === 'W') {
      bx(-W / 2 - 0.35, d.a, -W / 2 - 0.05, d.b, 0, top, 0x3a3d42, F.METAL, undefined, g);
      for (let z = d.a + 0.5; z < d.b; z += 1.2) bx(-W / 2 - 0.06, z, -W / 2 - 0.02, z + 0.1, 0.2, top - 0.2, 0x2a2c30, 255, undefined, g);
      sign(d.label, -W / 2 + 0.02, 2.4, (d.a + d.b) / 2, Math.PI / 2, 4.4, 0xffffff, 0x8a1a1a, 0.7, g);
      sign('DARK ESTATES UPGRADE', -W / 2 + 0.02, 1.5, (d.a + d.b) / 2, Math.PI / 2, 5.6, 0xffd23f, 0x111111, 0.5, g);
      c = col(-W / 2 - 0.4, d.a, -W / 2, d.b, top);
    } else {
      const zz = d.wall === 'S' ? D / 2 : -D / 2 - 0.4, face = d.wall === 'S' ? D / 2 - 0.02 : -D / 2 + 0.02, yaw = d.wall === 'S' ? Math.PI : 0;
      bx(d.a, zz + 0.05, d.b, zz + 0.35, 0, top, 0x3a3d42, F.METAL, undefined, g);
      sign(d.label, (d.a + d.b) / 2, 2.2, face, yaw, 3.6, 0xffffff, 0x8a1a1a, 0.6, g);
      sign('DARK ESTATES UPGRADE', (d.a + d.b) / 2, 1.4, face, yaw, 3.8, 0xffd23f, 0x111111, 0.45, g);
      c = col(d.a, zz, d.b, zz + 0.4, top);
    }
    const m = new THREE.Mesh(g.build(), MAT.city);
    m.matrixAutoUpdate = false; m.updateMatrix(); m.visible = false; scene.add(m);
    blockers[id] = { mesh: m, col: c };
  }
  // the rail cart (local +x is forward)
  const cg = new GeoBuilder();
  cg.boxMM(-1.3, 0.25, -0.8, 1.3, 0.75, 0.8, 0x2a4a3a, F.METAL); cg.boxMM(-1.3, 0.75, -0.8, 1.3, 1.1, -0.7, 0x2a4a3a); cg.boxMM(-1.3, 0.75, 0.7, 1.3, 1.1, 0.8, 0x2a4a3a);
  cg.boxMM(1.2, 0.75, -0.8, 1.3, 1.3, 0.8, 0x2a4a3a); cg.boxMM(1.31, 0.85, -0.3, 1.33, 1.05, 0.3, 0xfff0c8, F.EMIT);
  cg.boxMM(-0.9, 0.75, -0.6, 0.2, 0.95, 0.6, 0x7a2a2a);
  for (const x of [-0.9, 0.9]) for (const z of [-0.7, 0.7]) cg.cyl(x, 0.22, z, 0.2, 0.12, 8, 0x111111, 255, 'z');
  const cart = new THREE.Mesh(cg.build(), MAT.city);
  cart.visible = false; scene.add(cart);
  return {
    mesh, lights, camMax: 6.5, name, spots, blockers, cart, cartHome: [ox + TUN.cart[0], oz + TUN.cart[1]],
    lift: [ox + lx, oz + lz], board: [ox + 26, oz - D / 2 + 2], locker: [ox + 25, oz + D / 2 - 2.2],
    bays: BAYS.map((x) => ({ x: ox + x, z: oz - D / 2 + 4.5, yaw: 0 })),
    van: { x: ox - 8, z: oz + 2, yaw: -Math.PI / 2 },
    table: [ox + 27, oz], parkSpot: { x: ox + 8, z: oz + 2, yaw: Math.PI / 2 },
    hangar: { lift: [ox + hlx, oz + hlz], parks: PLANES.map((p) => ({ type: p.type, x: ox + p.x, z: oz + p.z, yaw: Math.PI })), mine: MYPARK.map((p) => ({ x: ox + p.x, z: oz + p.z, yaw: 0 })) },
    tunnelEnd: ox + TUN.end,
  };
}

export class Bases {
  constructor(scene) {
    this.scene = scene;
    this.UPGRADES = UPGRADES;
    this.list = BASES.map((B, i) => ({ ...B, i, loc: 'base:' + B.id, ox: 10200 + i * 320, oz: 800 }));
    this.at = null;                       // the base you're inside
    this.inst = null;                     // whose copy of it: { owner, name, ups }
    this.ride = null;                     // the lift in motion (with you on it)
    this.spawned = [];                    // cars parked in the base right now
    this.planes = [];                     // planes parked in the hangar right now
    this.outPlanes = new Map();           // your kept planes that are out flying: rec -> vehicle
    this.prid = null;                     // the plane lift in motion
    this.trip = null;                     // a tunnel ride
    this.drone = null;                    // a drone in the air
    this.camHint = null;                  // what the player camera should do while the lift moves
    const geo = liftDisc(LIFT_R, 0x8a8f96), sq = liftSquare(HG.half - 0.3);
    this.leafGeo = [hatchLeaf(-1), hatchLeaf(1)];
    // the shafts go below sea level: keep the sea plane out of them
    let hole = 0;
    const cut = (x, z, r) => { if (hole < U.uHoles.value.length) U.uHoles.value[hole++].set(x, z, r, 0); };
    for (const B of this.list) { cut(B.x, B.z, 9.6); if (B.strip) cut(B.strip.pad[0], B.strip.pad[1], 16); }
    for (const B of this.list) {
      B.pad = new THREE.Mesh(geo, MAT.lite);
      B.pad.position.set(B.x, 0, B.z);
      scene.add(B.pad);
      B.hatch = this.makeHatch(B.x, 0, B.z, 0); scene.add(B.hatch);
      if (B.strip) { B.hPad = new THREE.Mesh(sq, MAT.lite); B.hPad.position.set(B.strip.pad[0], 0, B.strip.pad[1]); scene.add(B.hPad); }
      // what the heist system needs to know about it (like a warehouse)
      B.site = { id: B.id, name: B.name, base: true, cx: B.x, cz: B.z, yaw: 0, price: B.price,
        rect: { x0: B.x - 34, x1: B.x + 34, z0: B.z - 34, z1: B.z + 34 }, vanSpot: [B.x + 14, B.z + 12], walkDoor: [B.x, B.z], board: null, locker: null };
    }
    // the shaft goes dark for a moment as the doors seal over you, then the base's lights come up
    this.dim = document.createElement('div'); this.dim.id = 'liftdim';
    this.dim.style.cssText = 'position:fixed;inset:0;background:#000;opacity:0;pointer-events:none;z-index:4;display:none';
    document.body.appendChild(this.dim);
    this.pick = document.createElement('div'); this.pick.id = 'liftpick'; this.pick.style.display = 'none';
    document.body.appendChild(this.pick);
    this.pick.addEventListener('click', (e) => { const b = e.target.closest('[data-o]'); if (b) this.choose(b.dataset.o); });
    this.pick.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
    bus.on('baseUpgrade', (bid) => { if (this.at && this.at.id === bid && this.mineHere()) { this.inst.ups = this.ups(bid); this.applyUps(this.at, this.inst.ups); } });
  }
  // the two blast-door leaves over a shaft. shut: 0 open (slid away under the ground) .. 1 shut
  makeHatch(x, y, z, shut) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    for (let i = 0; i < 2; i++) { const m = new THREE.Mesh(this.leafGeo[i], MAT.lite); m.castShadow = true; m.receiveShadow = true; g.add(m); }
    this.setHatch(g, shut);
    return g;
  }
  setHatch(g, shut) {
    const off = 8.0 * (1 - shut);
    g.children[0].position.x = -off; g.children[1].position.x = off;
    g.visible = shut > 0.001 || !!g.userData.always;
  }
  owned(B) { return (G.save.data.bases || []).includes(B.id); }
  sites() { return this.list.map((B) => B.site); }
  byId(id) { return this.list.find((B) => B.id === id) || null; }
  ups(bid) { const u = (G.save.data.baseUps || {})[bid]; return Array.isArray(u) ? u.slice() : []; }
  myId() { return G.net && G.net.connected ? G.net.myId : 'me'; }
  myInst(B) { return { owner: this.myId(), name: G.save.data.name || 'You', ups: this.ups(B.id) }; }
  mineHere() { return !!this.inst && (this.inst.owner === this.myId() || this.inst.owner === 'me'); }
  has(up) { return !!this.inst && this.inst.ups.includes(up); }
  instKey(B = this.at, inst = this.inst) { return B && inst ? `base:${B.id}:${inst.owner}` : ''; }
  get riding() { return !!(this.ride && !this.ride.pass) || !!this.prid || !!this.trip || !!this.drone; }
  ensure(B) {
    if (!B.inside) {
      B.inside = buildInterior(this.scene, B.ox, B.oz, B.name);
      B.inPad = new THREE.Mesh(B.pad.geometry, MAT.lite); B.inPad.visible = false;
      B.inPad.position.set(B.inside.lift[0], 0, B.inside.lift[1]); this.scene.add(B.inPad);
      B.inHatch = this.makeHatch(B.inside.lift[0], LD, B.inside.lift[1], 1); B.inHatch.visible = false; this.scene.add(B.inHatch);
      B.hInPad = new THREE.Mesh(liftSquare(HG.half - 0.3), MAT.lite); B.hInPad.visible = false;
      B.hInPad.position.set(B.inside.hangar.lift[0], 0, B.inside.hangar.lift[1]); this.scene.add(B.hInPad);
      B.site.board = B.inside.board; B.site.locker = B.inside.locker;
    }
    return B.inside;
  }
  stored(B) { return G.save.data.garage.filter((r) => r.loc === B.loc); }
  // where a heist's getaway car waits when the job starts in this base: down here, by the lift
  vanSpot(id) { const B = this.at; return B && B.id === id && B.inside ? B.inside.van : null; }
  // the doors of the upgrades this copy of the base has
  applyUps(B, ups) {
    const I = B.inside;
    if (!I) return;
    const here = this.at === B;
    for (const [id, bl] of Object.entries(I.blockers)) { const open = ups.includes(id); bl.mesh.visible = !open && here; bl.col.on = !open; }
    I.cart.visible = here && ups.includes('tunnel');
    if (I.cart.visible && !this.trip) { I.cart.position.set(I.cartHome[0], 0, I.cartHome[1]); I.cart.rotation.y = 0; }
    B.hInPad.visible = here && ups.includes('hangar');
    if (here && ups.includes('hangar')) this.spawnPlanes(B, this.arriving); else this.clearPlanes();
  }

  // ---------------------------------------------- prompts (called from places.update)
  prompt() {
    const P = G.player, pc = P.char, v = pc.vehicle;
    if (this.ride || this.riding || P.state !== 'alive') return;
    const px = v ? v.x : pc.x, pz = v ? v.z : pc.z, slow = !v || Math.abs(v.speed) < 1.5;
    if (!this.at) {
      if (v && (v.kind === 'plane' || v.kind === 'heli') && G.autoland && G.autoland.prompt(v)) return;
      for (const B of this.list) {
        // the plane lift at the airstrip
        if (B.strip && v && (v.kind === 'plane' || v.kind === 'heli') && dist(px, pz, B.strip.pad[0], B.strip.pad[1]) < HG.half - 1) {
          if (!this.owned(B) || !this.ups(B.id).includes('hangar')) { G.places.setPrompt(`🛩️ ${B.name}'s plane lift (Underground Hangar owners)`, null); return; }
          if (v.def.len > 20) { G.places.setPrompt(`🛩️ The ${v.def.name} is too big for the plane lift`, null); return; }
          if (!slow || !v.grounded && v.y > 1) { G.places.setPrompt('🛩️ Stop on the plane lift', null); return; }
          if (this.bayFull(B, v)) { G.places.setPrompt(`🛩️ Plane lift ↓ (hangar full: make room for the ${v.def.name})`, () => this.swapMenu(B, v)); return; }
          G.places.setPrompt('🛩️ Plane lift ↓ Underground Hangar', () => this.planeRide(B, -1, v)); return;
        }
        if (dist(px, pz, B.x, B.z) > LIFT_R - 0.5 || Math.abs(v ? v.y : pc.y) > 1.5) continue;
        if (!this.owned(B)) { G.places.setPrompt(`⛁ ${B.name}: for sale on Dark Estates (${fmtMoney(B.price)})`, null); return; }
        if (v && !this.canStore(B, v)) { G.places.setPrompt(this.stored(B).length >= CAP && !(v.ownedRec && v.ownedRec.loc === B.loc) ? `⛁ The ${B.name} garage is full (${CAP}/${CAP})` : `⛁ That doesn't fit in the base garage`, null); return; }
        if (!slow) { G.places.setPrompt('⛁ Stop on the lift', null); return; }
        G.places.setPrompt(`⛁ Lift ↓ ${B.name}`, () => this.begin(B, -1, v || null, this.myInst(B))); return;
      }
      return;
    }
    const B = this.at, I = B.inside;
    if (dist(px, pz, I.lift[0], I.lift[1]) < LIFT_R - 0.5) { if (slow) G.places.setPrompt('⛁ Lift ↑ the surface', () => this.begin(B, 1, v || null, this.inst)); else G.places.setPrompt('⛁ Stop on the lift', null); return; }
    if (v) return;
    const mine = this.mineHere();
    if (dist(pc.x, pc.z, I.board[0], I.board[1]) < 2.4) {
      const J = G.heists && G.heists.job, M = G.milops;
      if (!mine) G.places.setPrompt(`🗂️ ${this.inst.name}'s planning board`, null);
      else G.places.setPrompt(J ? '🗂️ Planning board: cancel the job' : `🗂️ Planning board: the Government Raid${M && M.available() ? ' · Military Ops' : ''}`, () => (J ? G.heists.confirmCancel() : G.heists.openBoard(B.site, M && M.available() ? ['gov', 'mil'] : ['gov'])));
    }
    const J = G.heists && G.heists.job;
    if (J && J.stage === 'gear' && dist(pc.x, pc.z, I.locker[0], I.locker[1]) < 2.4) G.places.setPrompt('🔫 Grab the gear (rifle, shotgun, armor)', () => G.heists.grabGear());
    // the upgrades
    for (const s of I.spots) {
      if (!this.has(s.up) || dist(s.x, s.z, pc.x, pc.z) > (s.r || 1.6)) continue;
      switch (s.k) {
        case 'bed': G.places.setPrompt('Sleep until morning', () => this.sleep(s)); return;
        case 'wardrobe': G.places.setPrompt('Wardrobe: change your look', () => G.homes.openWardrobe()); return;
        case 'fridge': G.places.setPrompt('Grab something from the fridge', () => { pc.health = P.maxHealth(); G.ui.toast('🥪 Full health'); bus.emit('sound', 'heal'); }); return;
        case 'tv': G.places.setPrompt(G.audio.homeRadio ? 'Turn the stereo off' : 'Turn on the stereo (Vice FM)', () => { G.audio.homeRadio = !G.audio.homeRadio; }); return;
        case 'gym': G.places.setPrompt(s.label, () => this.workout(s)); return;
        case 'drone': G.places.setPrompt(G.police.stars ? '🛸 Drone Room (lose the cops first)' : '🛸 Launch a drone', G.police.stars ? null : () => this.launchDrone(B, s)); return;
      }
    }
    if (this.has('hangar')) for (const pv of this.planes) {
      if (pv.removed || pv.driver || dist(pc.x, pc.z, pv.x, pv.z) > pv.def.len / 2 + 2.5) continue;
      // one of yours (in your own bays): fly it or sell it
      if (pv.planeRec && mine) { G.places.setPrompt(`🛩️ Your ${pv.def.name}: fly it or sell it`, () => this.bayMenu(B, pv)); return; }
      G.places.setPrompt(`🛩️ Fly the ${pv.def.name}: plane lift ↑ the airstrip`, () => this.planeRide(B, 1, pv)); return;
    }
    // an empty bay of your own: a helicopter dealer's brochure is taped to the floor marking
    if (this.has('hangar') && mine && this.myPlanes(B).length < MYPARK.length) {
      for (let i = 0; i < I.hangar.mine.length; i++) {
        const bay = I.hangar.mine[i];
        if (this.bayTaken(bay)) continue;
        if (dist(pc.x, pc.z, bay.x, bay.z) < 5) { G.places.setPrompt(`🚁 Empty bay: buy a Halcyon helicopter (${fmtMoney(HELI_BUY)})`, () => this.heliShop(B)); return; }
      }
    }
    if (this.has('tunnel') && dist(pc.x, pc.z, I.cartHome[0], I.cartHome[1]) < 2.8) G.places.setPrompt('🚇 Tunnel cart: pick a stop', () => this.tunnelMenu(B));
  }
  canStore(B, v) {
    if (!['car', 'bike'].includes(v.kind) || v.police || v.def.len > 7.5) return false;
    if (v.heist || v.mission) return true; // job cars ride the lift but never move into your garage
    if (v.ownedRec && v.ownedRec.loc === B.loc) return true;
    return this.stored(B).length < CAP;
  }
  sleep(s) {
    const P = G.player, pc = P.char;
    G.ui.fade();
    P.spawnAt(s.lie[0], s.lie[1], s.yaw); pc.y = 0.6;
    P.activity = { type: 'sleep', t: 0, dur: 3, lift: 0.6, from: [s.x, s.z], onDone: () => { G.R.hour = 8; pc.health = P.maxHealth(); G.ui.bigText('GOOD MORNING', '#ffd27a', '08:00 · fully rested'); G.save.dirty(); } };
  }
  workout(s) {
    const P = G.player, pc = P.char, d = G.save.data;
    const at = s.lie || [s.x, s.z];
    P.spawnAt(at[0], at[1], s.yaw); pc.y = s.lift || 0;
    P.activity = {
      type: s.type, t: 0, dur: 7, progress: true, label: s.label, lift: s.lift || 0, from: s.lie ? [s.x, s.z] : null,
      onDone: () => { const f = d.fitness, before = f[s.stat]; f[s.stat] = Math.min(100, f[s.stat] + 4); G.save.dirty(); G.ui.toast(`💪 ${s.stat === 'str' ? 'Strength' : 'Stamina'} ${before} → ${f[s.stat]}`); if (s.stat === 'sta') pc.health = Math.min(P.maxHealth(), pc.health + 10); },
    };
  }

  // ---------------------------------------------- the lift
  // start a ride. dir -1 goes down into the base (inst: whose copy), +1 up to the surface. o.guest: we're riding
  // along with someone else's ride (don't tell everyone again), o.pass: as a passenger in their car.
  begin(B, dir, v, inst, o = {}) {
    if (this.ride) return;
    const P = G.player;
    if (P.activity) P.activity = null;
    this.ride = { B, dir, t0: G.t, v: o.pass ? null : v, inst: Object.assign({}, inst), guest: !!o.guest, pass: !!o.pass, swapped: false };
    if (this.ride.v) { const rv = this.ride.v; rv.frozen = true; rv.vx = rv.vz = 0; rv.speed = 0; }
    B.anim = { dir, t0: G.t }; B.inAnim = { dir, t0: G.t };
    bus.emit('sound', 'elevator');
    if (!o.guest && G.net && G.net.connected) G.net.send({ t: 'blift', b: B.id, d: dir, o: inst.owner, on: inst.name, u: inst.ups });
    P.aiming = false;
  }
  // someone's lift started: the platforms move on every screen, and if you're standing on it you go with them
  onNet(m) {
    const B = this.byId(m.b);
    if (!B) return;
    const inst = { owner: String(m.o || ''), name: String(m.on || 'A friend').slice(0, 24), ups: Array.isArray(m.u) ? m.u.slice(0, 8) : [] };
    if (m.p) { if (B.hPad) B.hAnim = { dir: m.d, t0: G.t }; return; } // the plane lift: just the platform
    B.anim = { dir: m.d, t0: G.t };
    if (this.at === B && this.instKey() === this.instKey(B, inst)) B.inAnim = { dir: m.d, t0: G.t };
    const P = G.player, pc = P.char;
    if (this.ride || this.riding || P.state !== 'alive' || (G.heists && G.heists.lobby.open)) return;
    const pass = !!(G.ride && G.ride.active && G.ride.cur.r.id === m.from);
    const v = pass ? null : pc.vehicle, px = v ? v.x : pc.x, pz = v ? v.z : pc.z, py = v ? v.y : pc.y, slow = !v || Math.abs(v.speed) < 3;
    if (m.d < 0) {
      if (this.at) return;
      if (!pass && !(dist(px, pz, B.x, B.z) < LIFT_R - 0.3 && Math.abs(py) < 1.5 && slow)) return;
      this.begin(B, -1, v, inst, { guest: true, pass });
      if (!pass && this.owned(B) && inst.owner !== this.myId()) this.showPick(B, inst);
    } else {
      if (this.at !== B || this.instKey() !== this.instKey(B, inst)) return;
      const I = B.inside;
      if (!pass && !(dist(px, pz, I.lift[0], I.lift[1]) < LIFT_R - 0.3 && Math.abs(py) < 1.5 && slow)) return;
      this.begin(B, 1, v, this.inst, { guest: true, pass });
    }
  }
  // two people who both own this base: go down into theirs, or your own
  showPick(B, host) {
    this.pickFor = { B, host };
    this.pick.innerHTML = `<small>LIFT ↓ ${escapeHtml(B.name.toUpperCase())}</small><b>Whose base?</b><div><button class="on" data-o="host">${escapeHtml(host.name)}'s</button><button data-o="me">Mine</button></div>`;
    this.pick.style.display = 'block';
  }
  choose(which) {
    const R = this.ride, pf = this.pickFor;
    if (!R || !pf || R.swapped) return;
    R.inst = which === 'me' ? this.myInst(pf.B) : Object.assign({}, pf.host);
    this.pick.querySelectorAll('[data-o]').forEach((b) => b.classList.toggle('on', b.dataset.o === which));
    bus.emit('sound', 'ui');
  }
  hidePick() { this.pickFor = null; this.pick.style.display = 'none'; }

  update(dt) {
    this.animatePads();
    if (this.drone) this.drone.update(dt, G.input);
    if (this.prid) this.updatePlane();
    if (this.trip) this.updateTrip(dt);
    const R = this.ride;
    this.camHint = null;
    if (!R) return;
    const P = G.player, pc = P.char, v = R.v, B = R.B, u = (G.t - R.t0) / RIDE_T;
    if (P.state !== 'alive') { this.ride = null; this.hidePick(); if (v) v.frozen = false; this.dim.style.display = 'none'; return; }
    // halfway: from one shaft to the other (same spot on the platform, same camera angle)
    if (!R.swapped && u >= (R.dir < 0 ? SWAP_DN : SWAP_UP)) {
      R.swapped = true;
      this.hidePick();
      if (R.dir < 0) {
        const px = v ? v.x : pc.x, pz = v ? v.z : pc.z;
        this.enter(B, v, R.inst, R.pass ? null : [px - B.x, pz - B.z]);
      } else {
        const I = B.inside, px = v ? v.x : pc.x, pz = v ? v.z : pc.z;
        this.leave(B, v, R.pass ? null : [px - I.lift[0], pz - I.lift[1]]);
      }
    }
    const below = R.dir < 0 ? R.swapped : !R.swapped; // in the base's shaft (else the surface one)
    const y = u >= 1 ? 0 : below ? liftInnY(R.dir, u) : liftSurfY(R.dir, u);
    if (!R.pass) {
      if (v) { v.y = y; v.vx = v.vz = 0; v.speed = 0; v.vy = 0; }
      else { pc.y = y; pc.vx = pc.vz = 0; pc.vy = 0; }
    }
    // the camera closes in on the way, stays inside the shaft, never goes under the platform, then lets go
    const close = ss(Math.min(u, 1 - u) * 4);
    const cv = v || (R.pass && G.ride.vehicle());
    const near = cv ? cv.def.len * 0.45 + 2.8 : 2.9, far = cv ? 22 : 7;
    // under the blast doors the camera stays below them (it follows them as they slide, so it never jumps); in the
    // base's shaft, below the copy of them
    const hs = hatchShut(R.dir, u);
    const ceil = below ? LD - 0.75 : hs > 0.01 ? -0.75 + (1 - hs) * 6 : undefined;
    this.camHint = { dist: far - (far - near) * close, pitch: cv ? 0.6 : 0.55, k: close, floor: y - 0.2, center: below && B.inside ? B.inside.lift : [B.x, B.z], r: 6.4, ceil };
    const us = R.dir < 0 ? SWAP_DN : SWAP_UP, dim = 0.45 * (u < us ? ss((u - (us - 0.035)) / 0.035) : 1 - ss((u - us) / 0.14));
    // look up and watch the doors: slide shut over you on the way down, open on the way up
    const watch = R.dir < 0 ? u > us - 0.22 && u < us - 0.01 : u > us + 0.005 && u < us + 0.22;
    if (watch) { this.camHint.pitch = -0.22; this.camHint.rate = 4.5; } else if (u > us - 0.3 && u < us + 0.3) this.camHint.rate = 3.2;
    this.dim.style.display = dim > 0.005 ? 'block' : 'none'; this.dim.style.opacity = dim.toFixed(3);
    if (u >= 1) {
      this.ride = null; this.camHint = null; this.dim.style.display = 'none';
      if (v) { v.frozen = false; v.y = 0; }
      G.save.dirty();
    }
  }
  // both platforms of every base follow the last ride that moved them
  animatePads() {
    for (const B of this.list) {
      if (B.anim) { const u = (G.t - B.anim.t0) / RIDE_T; if (u > 1.3) { B.anim = null; B.pad.position.y = 0; this.setHatch(B.hatch, 0); } else { B.pad.position.y = liftSurfY(B.anim.dir, u); this.setHatch(B.hatch, hatchShut(B.anim.dir, u)); } }
      if (B.inPad && B.inAnim) { const u = (G.t - B.inAnim.t0) / RIDE_T; if (u > 1.3) { B.inAnim = null; B.inPad.position.y = 0; } else B.inPad.position.y = liftInnY(B.inAnim.dir, u); }
      if (B.hPad && B.hAnim) { const u = (G.t - B.hAnim.t0) / PLANE_T; if (u > 1.3) { B.hAnim = null; B.hPad.position.y = 0; } else B.hPad.position.y = surfY(B.hAnim.dir, u, PS); }
      if (B.hInPad && B.hInAnim) { const u = (G.t - B.hInAnim.t0) / PLANE_T; if (u > 1.3) { B.hInAnim = null; B.hInPad.position.y = 0; } else B.hInPad.position.y = innY(B.hInAnim.dir, u, PS); }
    }
  }
  // into a copy of the base. rel: where on the platform you are (kept, so the switch is seamless); null = don't move you
  enter(B, v, inst, rel) {
    const I = this.ensure(B), P = G.player, pc = P.char;
    this.at = B; this.inst = { owner: inst.owner, name: inst.name, ups: (inst.ups || []).slice() };
    I.netKey = this.instKey(B, this.inst); I.anchor = [B.x, B.z];
    I.mesh.visible = true; B.inPad.visible = true; B.inHatch.visible = true;
    P.interior = I;
    if (rel) {
      const x = I.lift[0] + rel[0], z = I.lift[1] + rel[1];
      if (v) {
        if (this.mineHere() && !v.heist && !v.mission && ['car', 'bike'].includes(v.kind)) { const rec = G.save.garageStore(v, B.loc); if (rec) { v.ownedRec = rec; v.owned = true; rec.out = true; } }
        v.x = x; v.z = z;
      } else { pc.x = x; pc.z = z; pc.vx = pc.vz = 0; }
    }
    this.applyUps(B, this.inst.ups);
    if (this.mineHere()) this.spawnParked(B, v); else this.clearParked(v);
    G.ui.toast(this.mineHere() ? `⛁ ${B.name} · ${this.stored(B).length}/${CAP} cars in the garage` : `⛁ ${this.inst.name}'s ${B.name}`, 2500);
    bus.emit('enterBase', B);
  }
  leave(B, v, rel) {
    const P = G.player, pc = P.char, I = B.inside;
    I.mesh.visible = false; B.inPad.visible = false; B.inHatch.visible = false;
    for (const bl of Object.values(I.blockers)) bl.mesh.visible = false;
    I.cart.visible = false; B.hInPad.visible = false;
    this.at = null; this.inst = null; P.interior = null;
    this.clearParked(v); this.clearPlanes(v);
    if (rel) {
      const x = B.x + rel[0], z = B.z + rel[1];
      if (v) { if (v.ownedRec) v.ownedRec.out = true; v.x = x; v.z = z; G.save.dirty(); }
      else { pc.x = x; pc.z = z; pc.vx = pc.vz = 0; }
    }
    bus.emit('leaveBase', B);
  }
  // straight into someone's copy of a base (heist lobbies): by the planning board
  visit(B, inst) {
    if (this.at) this.leave(this.at, null, null);
    this.enter(B, null, inst, null);
    const I = B.inside, P = G.player;
    P.spawnAt(I.board[0] - 1.5 + Math.random() * 3, I.board[1] + 2.4 + Math.random(), Math.PI);
  }
  // out of the base without the lift (the tunnels, a lobby somewhere else)
  exitQuiet() { if (this.at) this.leave(this.at, null, null); }
  clearParked(keep) { for (const s of this.spawned) if (s !== keep && !s.removed) G.vehicles.remove(s); this.spawned = []; }
  // the cars that live here, each in its own bay
  spawnParked(B, arriving) {
    const I = B.inside;
    this.clearParked(arriving);
    for (const rec of this.stored(B)) {
      if (arriving && arriving.ownedRec === rec) { rec.out = false; continue; }
      const bay = I.bays[rec.spot % CAP];
      if (!VEH[rec.type]) continue;
      const v = G.vehicles.spawn(rec.type, bay.x, bay.z, Math.PI, rec.paint);
      v.ownedRec = rec; v.owned = true; v.keep = true;
      if (rec.tune) v.tune = rec.tune;
      rec.out = false;
      this.spawned.push(v);
    }
    if (arriving) { this.spawned.push(arriving); arriving.keep = true; }
    G.save.dirty();
  }

  // ---------------------------------------------- the Underground Hangar
  spawnPlanes(B, arriving) {
    if (this.planes.some((p) => !p.removed)) return;
    for (const p of B.inside.hangar.parks) {
      if (arriving && arriving.housePlane === p.type) continue;
      const v = G.vehicles.spawn(p.type, p.x, p.z, p.yaw);
      v.owned = true; v.keep = true; v.basePlane = true; v.housePlane = p.type;
      this.planes.push(v);
    }
    // your own planes, in your own copy of the base (not the ones out flying right now)
    if (!this.mineHere()) return;
    this.myPlanes(B).forEach((rec, i) => {
      const bay = B.inside.hangar.mine[i], out = this.outPlanes.get(rec);
      if (!bay || !VEH[rec.type] || (arriving && arriving.planeRec === rec)) return;
      if (out && !out.removed && !out.destroyed) return;
      this.outPlanes.delete(rec);
      const v = G.vehicles.spawn(rec.type, bay.x, bay.z, bay.yaw, rec.paint);
      v.owned = true; v.keep = true; v.basePlane = true; v.planeRec = rec; v.planeBase = B.id;
      this.planes.push(v);
    });
  }
  // the planes you keep in this base's hangar: [{ type, paint }]
  myPlanes(B) { const d = G.save.data; d.basePlanes = d.basePlanes || {}; return (d.basePlanes[B.id] = d.basePlanes[B.id] || []); }
  // a plane coming down this lift that would need one of your bays (not a house plane, not already kept here)
  needsBay(B, v) { return !v.housePlane && !(v.planeRec && v.planeBase === B.id && this.myPlanes(B).includes(v.planeRec)); }
  // file it in this hangar (moving it out of another base's, if it was kept there)
  keepPlane(B, v) {
    if (!this.needsBay(B, v)) return true;
    const list = this.myPlanes(B);
    if (list.length >= MYPARK.length) return false;
    if (v.planeRec && v.planeBase) { const old = this.myPlanes({ id: v.planeBase }); const i = old.indexOf(v.planeRec); if (i >= 0) old.splice(i, 1); }
    const rec = { type: v.type, paint: v.paint.getHex() };
    list.push(rec); v.planeRec = rec; v.planeBase = B.id;
    G.save.dirty();
    G.ui.toast(`🛩️ The ${v.def.name} lives in the ${B.name} hangar now (${list.length}/${MYPARK.length} of your own)`, 3200);
    return true;
  }
  bayFull(B, v) { return this.needsBay(B, v) && this.myPlanes(B).length >= MYPARK.length; }
  // ---------------------------------------------- helicopters in the hangar
  heliShop(B) {
    const d = G.save.data, cols = VEH.halcyon.cols;
    G.ui.dialog(`<h2>🚁 Halcyon AH-4</h2><p class="muted">A light utility helicopter for your own bay in the ${escapeHtml(B.name)} hangar. Take it up the plane lift and lift straight off the strip, land it back on the lift, or have it flown out to you from the Zamazama Car app.</p>
      <div class="dealer"><div class="vcard"><div class="vhead"><b>Halcyon AH-4</b><span class="etier">${fmtMoney(HELI_BUY)}</span></div><div class="stats">🚁 Lives in your hangar bay<br>📱 Delivered by a pilot anywhere you can land</div></div></div>
      <p class="muted">Paint:</p><div class="row" id="hcols">${cols.map((c, i) => `<button class="sw${i ? '' : ' on'}" data-c="${c}" style="background:#${c.toString(16).padStart(6, '0')};width:34px;height:28px"></button>`).join('')}</div>
      <p class="muted">You have ${fmtMoney(d.money)}.</p><div class="row"><button class="primary" id="hbuy" ${d.money < HELI_BUY ? 'disabled' : ''}>Buy for ${fmtMoney(HELI_BUY)}</button><button data-close>Not now</button></div>`, (root) => {
      let paint = cols[0];
      root.querySelectorAll('[data-c]').forEach((b) => b.addEventListener('click', () => { paint = +b.dataset.c; root.querySelectorAll('[data-c]').forEach((x) => x.classList.toggle('on', x === b)); }));
      root.querySelector('#hbuy').addEventListener('click', () => { G.ui.closeDialog(); this.buyHeli(B, paint); });
    });
  }
  // a bay with a plane standing in it right now (after a sale the rest keep their spots until you next come down)
  bayTaken(bay) { return this.planes.some((p) => !p.removed && dist(p.x, p.z, bay.x, bay.z) < 8); }
  sellValue(rec) { return rec.type === 'halcyon' ? HELI_BUY / 2 : PLANE_SELL[rec.type] || 30000; }
  bayMenu(B, pv) {
    const rec = pv.planeRec, n = this.sellValue(rec);
    G.ui.dialog(`<h2>🛩️ ${escapeHtml(pv.def.name)}</h2><p class="muted">Parked in your bay in the ${escapeHtml(B.name)} hangar.</p>
      <div class="row"><button class="primary" id="bfly">🛫 Fly it (plane lift ↑)</button><button id="bsell">💰 Sell for ${fmtMoney(n)}</button><button data-close>Not now</button></div>`, (root) => {
      root.querySelector('#bfly').addEventListener('click', () => { G.ui.closeDialog(); if (!pv.removed) this.planeRide(B, 1, pv); });
      root.querySelector('#bsell').addEventListener('click', () => { G.ui.closeDialog(); this.sellPlane(B, pv); });
    });
  }
  sellPlane(B, pv) { if (!pv.removed && !pv.driver) this.sellRec(B, pv.planeRec); }
  // sell one of yours by its record: from the hangar floor, or from the phone (even if it isn't standing in its bay)
  sellRec(B, rec) {
    const list = this.myPlanes(B), i = list.indexOf(rec);
    if (i < 0) return false;
    const o = this.outPlanes.get(rec);
    if (o && !o.removed && !o.destroyed) { G.ui.toast('🛩️ That one is out flying right now', 2500); return false; }
    const pv = this.planes.find((p) => p.planeRec === rec);
    if (pv && pv.driver) return false;
    const n = this.sellValue(rec), name = (VEH[rec.type] && VEH[rec.type].name) || 'plane';
    list.splice(i, 1); this.outPlanes.delete(rec);
    if (pv) { this.planes = this.planes.filter((p) => p !== pv); G.vehicles.remove(pv); }
    G.save.addMoney(n); if (G.qb) G.qb.log(n, 'Aircraft broker', name, 'in');
    G.save.dirty(); bus.emit('sound', 'cash');
    G.ui.toast(`💰 Sold the ${name} for ${fmtMoney(n)}. The bay's free`, 3000);
    return true;
  }
  buyHeli(B, paint) {
    const d = G.save.data, list = this.myPlanes(B), i = list.length, bay = B.inside.hangar.mine.find((b) => !this.bayTaken(b));
    if (!bay || d.money < HELI_BUY) { G.ui.toast(bay ? `You need ${fmtMoney(HELI_BUY)}` : 'No bay free'); return; }
    G.save.spend(HELI_BUY);
    if (G.qb) G.qb.log(HELI_BUY, 'Halcyon Aviation', 'Halcyon AH-4', 'out');
    const rec = { type: 'halcyon', paint };
    list.push(rec); G.save.dirty();
    const v = G.vehicles.spawn('halcyon', bay.x, bay.z, bay.yaw, paint);
    v.owned = true; v.keep = true; v.basePlane = true; v.planeRec = rec; v.planeBase = B.id;
    this.planes.push(v);
    bus.emit('sound', 'cash');
    G.ui.bigText('HALCYON AH-4', '#ffc21f', `Bay ${B.inside.hangar.mine.indexOf(bay) + 1} · ${B.name} hangar`);
    G.ui.toast('🚁 Take it up the plane lift, or have it delivered from the Zamazama Car app', 4000);
  }
  // a pilot flies one of your hangar helicopters out to you (Zamazama Car app)
  deliverHeli(id, i) {
    const B = this.list.find((b) => b.id === id), rec = B && this.myPlanes(B)[i];
    if (!rec || !G.offices) return;
    const o = this.outPlanes.get(rec);
    if (o && !o.removed && !o.destroyed) { G.ui.toast('🚁 That one\'s already out.', 2500); return; }
    if (this.at === B) { G.ui.toast('🚁 You\'re in the hangar with it. Take it up the plane lift.', 3000); return; }
    const before = G.offices.drop && G.offices.drop.v;
    G.offices.requestHeli(false, true, { type: rec.type, paint: rec.paint, rec, base: B.id, from: B.strip ? B.strip.pad : [B.x, B.z] });
    const D = G.offices.drop;
    if (D && D.v && D.v !== before) this.outPlanes.set(rec, D.v);
  }
  // full: pick one of yours to let go of
  swapMenu(B, v) {
    const list = this.myPlanes(B);
    G.ui.dialog(`<h2>🛩️ The hangar is full</h2><p class="muted">Two bays for your own planes, and both are taken. Let one go to make room for the ${escapeHtml(v.def.name)}:</p>
      <div class="pick-g">${list.map((r, i) => `<button class="pick-o" data-p="${i}"><b>${escapeHtml(VEH[r.type] ? VEH[r.type].name : r.type)}</b><small>Gone for good</small></button>`).join('')}</div>`, (root) => {
      root.querySelectorAll('[data-p]').forEach((b) => b.addEventListener('click', () => {
        const rec = list[+b.dataset.p];
        G.ui.closeDialog();
        if (!rec) return;
        list.splice(list.indexOf(rec), 1); this.outPlanes.delete(rec); G.save.dirty();
        this.planeRide(B, -1, v);
      }));
    }, true);
  }
  clearPlanes(keep) { for (const p of this.planes) if (p !== keep && !p.removed && p.driver !== G.player.char) G.vehicles.remove(p); this.planes = []; }
  // up to the airstrip (dir +1, from the hangar) or down from it (-1)
  planeRide(B, dir, v) {
    const P = G.player, pc = P.char, I = this.ensure(B), st = B.strip;
    if (!st || this.prid || !v) return;
    if (dir > 0) {
      if (pc.vehicle !== v) P.enterVehicle(v);
      v.x = I.hangar.lift[0]; v.z = I.hangar.lift[1]; v.yaw = st.yaw;
    } else { v.x = st.pad[0]; v.z = st.pad[1]; v.yaw = st.yaw + Math.PI; }
    v.frozen = true; v.vx = v.vz = 0; v.speed = 0; if (v.vel) v.vel.set(0, 0, 0);
    this.prid = { B, dir, v, t0: G.t, swapped: false };
    if (dir > 0) B.hInAnim = { dir, t0: G.t }; else B.hAnim = { dir, t0: G.t };
    P.cinematic = true;
    bus.emit('sound', 'elevator');
    if (G.net && G.net.connected) G.net.send({ t: 'blift', b: B.id, d: dir, o: this.myId(), p: 1 });
  }
  updatePlane() {
    const R = this.prid, B = R.B, v = R.v, P = G.player, st = B.strip, I = B.inside, u = (G.t - R.t0) / PLANE_T;
    if (!v || v.removed || P.state !== 'alive') { this.prid = null; P.cinematic = false; if (v) v.frozen = false; return; }
    if (!R.swapped && u >= 0.5) {
      R.swapped = true;
      G.ui.fade();
      if (R.dir > 0) {
        this.planes = this.planes.filter((p) => p !== v);
        if (v.planeRec) this.outPlanes.set(v.planeRec, v);
        this.leave(B, v, null);
        B.hAnim = { dir: 1, t0: R.t0 };
        v.x = st.pad[0]; v.z = st.pad[1]; v.yaw = st.yaw;
      } else {
        if (!this.keepPlane(B, v)) G.ui.toast('🛩️ No bay free: it\'ll sit on the lift', 2500);
        if (v.planeRec) this.outPlanes.delete(v.planeRec);
        this.arriving = v;
        this.enter(B, null, this.myInst(B), null);
        this.arriving = null;
        B.hInAnim = { dir: -1, t0: R.t0 };
        v.x = I.hangar.lift[0]; v.z = I.hangar.lift[1]; v.yaw = st.yaw + Math.PI;
        this.planes.push(v); v.basePlane = true; v.keep = true; v.owned = true;
      }
    }
    const y = R.dir > 0 ? (R.swapped ? surfY(1, u, PS) : innY(1, u, PS)) : (R.swapped ? innY(-1, u, PS) : surfY(-1, u, PS));
    v.y = u >= 1 ? 0 : y; v.vx = v.vz = 0; v.speed = 0;
    if (u >= 1) {
      this.prid = null; P.cinematic = false; v.frozen = false; v.y = 0;
      P.camYaw = v.yaw;
      if (R.dir > 0) G.ui.toast(v.kind === 'heli' ? `🚁 ${v.def.name} on the ${B.name} airstrip. Hold ▲ UP to lift off` : `🛩️ ${v.def.name} on the ${B.name} airstrip. Full throttle down the runway`, 3500);
      else { P.exitVehicle(false); G.ui.toast('🛩️ Parked in the Underground Hangar', 2200); }
    }
  }

  // ---------------------------------------------- Tunnel Access
  stops() {
    if (this._stops) return this._stops;
    const seen = new Set(), out = [];
    for (const [x, z] of STOPS) {
      const r = G.map.nearestRoad(x, z);
      if (!r || r.d > 60) continue;
      const e = r.edge, side = e.w / 2 + 1.6, sx = r.x - e.dz * side, sz = r.z + e.dx * side;
      const name = G.map.districtAt(sx, sz) || 'Miami';
      if (seen.has(name)) continue;
      seen.add(name);
      out.push({ name, x: sx, z: sz, yaw: Math.atan2(e.dx, e.dz) });
    }
    return (this._stops = out);
  }
  tunnelMenu(B) {
    const list = this.stops();
    G.ui.dialog(`<h2>🚇 Service tunnels</h2><p class="muted">The cart takes you to a maintenance hatch somewhere in the city. One way only: there's no way back down from there.</p>
      <div class="pick-g">${list.map((s, i) => `<button class="pick-o" data-t="${i}"><b>${escapeHtml(s.name)}</b><small>${(dist(B.x, B.z, s.x, s.z) / 1000).toFixed(1)} km from the base</small></button>`).join('')}</div>`, (root) => {
      root.querySelectorAll('[data-t]').forEach((b) => b.addEventListener('click', () => { G.ui.closeDialog(); this.tunnel(B, list[+b.dataset.t]); }));
    }, true);
  }
  tunnel(B, stop) {
    const P = G.player, pc = P.char, I = B.inside;
    if (!stop || this.trip || !I) return;
    this.trip = { B, stop, t0: G.t, faded: false };
    P.cinematic = true; P.activity = null; P.aiming = false;
    pc.vx = pc.vz = 0; pc.weapon = null;
    I.cart.visible = true;
    bus.emit('sound', 'elevator');
  }
  updateTrip(dt) {
    const T = this.trip, B = T.B, I = B.inside, P = G.player, pc = P.char, t = G.t - T.t0;
    const s = t < 0.6 ? 0 : Math.min(1, ((t - 0.6) / (TUN.T - 0.6)) ** 2), x = I.cartHome[0] + (I.tunnelEnd - 4 - I.cartHome[0]) * s;
    I.cart.position.set(x, 0, I.cartHome[1]); I.cart.rotation.y = 0; I.cart.updateMatrix();
    pc.x = x - 0.35; pc.z = I.cartHome[1]; pc.y = 0.95 - (pc.model_hipY || 0.9); pc.yaw = Math.PI / 2;
    pc.pose.state = 'sit'; pc.pose.sitBlend = 1; pc.pose.rootPitch = 0; pc.pose.rootRoll = 0;
    void dt;
    if (!T.faded && t > TUN.T - 0.5) { T.faded = true; G.ui.fade(); }
    if (t < TUN.T) return;
    this.trip = null;
    P.cinematic = false;
    pc.pose.state = 'stand'; pc.pose.sitBlend = 0;
    this.exitQuiet();
    P.spawnAt(T.stop.x, T.stop.z, T.stop.yaw);
    P.camYaw = T.stop.yaw;
    G.ui.bigText(T.stop.name.toUpperCase(), '#ffd23f', 'Out of a maintenance hatch');
    bus.emit('sound', 'door');
  }

  // ---------------------------------------------- the Drone Room
  launchDrone(B, s) {
    const P = G.player, pc = P.char;
    if (this.drone) return;
    P.spawnAt(s.x, s.z, s.yaw || 0);
    pc.pose.activity = 'type';
    P.cinematic = true;
    this.drone = new BaseDrone(B, () => { this.drone = null; P.cinematic = false; pc.pose.activity = null; G.ui.fade(); P.camYaw = s.yaw || 0; });
  }

  // the cameras that aren't the player's: the plane lift, the tunnel cart, the drone (runs after lateUpdate)
  camera(dt) {
    const cam = G.camera;
    if (this.drone) { this.drone.camera(dt); return; }
    if (this.prid) {
      const R = this.prid, v = R.v, B = R.B, st = B.strip, up = R.swapped === (R.dir > 0);
      // on the surface: low by the runway; underground: from the hangar floor
      if (up) cam.position.set(st.pad[0] - Math.sin(st.yaw) * 26, 5, st.pad[1] - Math.cos(st.yaw) * 26 + 24);
      else cam.position.set(B.inside.hangar.lift[0] + 18, 5, B.inside.hangar.lift[1] - 14);
      cam.lookAt(v.x, v.y + 2.5, v.z);
      if (cam.fov !== 55) { cam.fov = 55; cam.updateProjectionMatrix(); }
      cam.updateMatrixWorld();
      return;
    }
    if (this.trip) {
      const I = this.trip.B.inside, x = I.cart.position.x, z = I.cart.position.z, t = G.t - this.trip.t0;
      if (t < 0.8) cam.position.set(x - 4.5, 2.6, z + 3.2); else cam.position.set(x - 4.2, 2.1, z + 1.0);
      cam.lookAt(x + 3, 1.1, z);
      if (cam.fov !== 62) { cam.fov = 62; cam.updateProjectionMatrix(); }
      cam.updateMatrixWorld();
    }
  }
}
