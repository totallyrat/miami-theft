// The Billionaire Bunker Raid (the planning table aboard the Moray, moray.js). Rian Tores built himself a bunker far
// under Tores Tower on the bay, with a secret sea gate for his own submarine. We go in the same way:
//   the dive -> his sea gate, 40 m down (Pixel hacks it open) -> the sub pen inside: guards, the keycard in the
//   security booth -> the hallway (follow the signs) -> the vault antechamber: cover Pixel while he hacks the vault,
//   waves of 3 -> the room seals, the vault swings open -> up to $3,000,000 -> the seal fails: back through the bunker
//   to the Moray, out through the sea gate, home to Cutler Point.
// Stealthy (vision, suspicion, takedowns from behind) or loud. Solo with Pixel, or an online crew of up to 4 through
// the heist lobby: they come aboard your Moray, everyone runs their own copy of the bunker, and the crew keeps each
// other in step (the alarm, the keycard + door, guards down, Pixel's hack, the vault, the loot; 3 team lives; everyone
// gets the crew's whole take). Once every 20 minutes; until then
// Tores has Ironveil (Voss's private army) watching his tower, and they come for you if you go near it.
// The sea gate set + the bunker are built far outside the map like the other heist levels.
import * as THREE from './three.js';
import { G, bus, dist, rand, pick, angDiff, fmtMoney } from './game.js';
import { GeoBuilder, F } from './models.js';
import { MAT } from './render.js';
import { Character } from './characters.js';
import { PORT } from './map.js';
import { box, wall, solid, sign } from './casinobh.js';
import * as FN from './furniture.js';
import * as K from './inkit.js';
import { glowMat } from './vossbunker.js';
import { subMesh, lootMesh } from './island.js';
import { ChaseBrain, IronBrain } from './aitakedown.js';
import { frameOf, wbox, xz } from './buildings.js';
import { DECK_Y, HATCH_Z, waterMat, dolly, follow, stroll, climb, tween, addHatch, swingLid, ease } from './moray.js';

export const BUNK = { id: 'TORES', label: 'Tores Bunker', ox: 18000, oz: 0, W: 46, D: 142, H: 6.2, floor: 0x2e2c2a, wall: 0xd6cfc2, wf: F.STUCCO, camMax: 3.4, mood: { sky: 0xf0e2d0, amb: 1.2, lamp: 0xffd8a8, pow: 1.4, tint: [1.02, 0.96, 0.9] } };
export const SEA = { id: 'SEAGATE', label: 'Biscayne Bay, 40 m down', ox: 20000, oz: 0, W: 90, D: 300, H: 46, floor: 0x1a2628, wall: 0x0a1a22, camMax: 3 };
export const COOLDOWN = 20 * 60;
const PAY_EACH = 500000, IRON_R = 170, HACK_T = 75, WAVES = 4;
const GUARD = 'cit04', SUIT = { paint: [0.07, 0.07, 0.08], paint2: [0.1, 0.1, 0.12] }, PIXEL = 'cit03', PIXEL_LOOK = { paint: [0.2, 0.75, 0.35] };
const IRON = 'swat';
const STONE = 0xd6cfc2, CONC = 0x8a8d90, DARK = 0x16181c, GOLD = 0xc9a75a, YEL = 0xffc21f, RED = 0xff2a3a;
const BX = (x, z) => [BUNK.ox + x, BUNK.oz + z];
const los = (ax, ay, az, bx, by, bz) => { const dx = bx - ax, dy = by - ay, dz = bz - az, l = Math.hypot(dx, dy, dz) || 1; return G.city.raycast(ax, ay, az, dx / l, dy / l, dz / l, l) >= l - 0.6; };
const fmtT = (t) => `${Math.floor(Math.max(0, t) / 60)}:${String(Math.floor(Math.max(0, t) % 60)).padStart(2, '0')}`;
const tower = () => (G.map.homes || []).find((h) => h.tores);

// the bunker, local coords (x across, z from the sea gate in the south to the vault in the north)
const SUB_AT = { x: -10, z: -45, y: -1.15 }, TSUB_AT = { x: -18.5, z: -47 }, IGATE = { x: -10, y: -0.8, z: -71, R: 6.4 };
const PLANK_Z = SUB_AT.z + HATCH_Z, DOCK_EDGE = -5;
const BOOTH = { x0: 15, z0: -38, x1: 23, z1: -30 }, CARD = { x: 20.6, z: -34 }, DOOR = { x: 12, z: -21 }, READER = { x: 14.1, z: -21.25 };
const ANTE = { z0: 34, z1: 58 }, VAULT = { x: 0, y: 3.0, z: 58, R: 2.85 }, CONSOLE = { x: -4.5, z: 55.7 }, PIXEL_AT = { x: -4.5, z: 54.95 };
const SHUT = [{ x: -12, z: 34, axis: 'x', w: 3.2 }, { x: 18, z: 46, axis: 'z', w: 4.2 }];
const LOOT = [
  { x: -7.4, z: 62, kind: 'cash', label: 'a pallet of hundreds' }, { x: -7.4, z: 66.5, kind: 'gold', label: 'gold bars' },
  { x: 7.4, z: 62, kind: 'gems', label: 'a case of diamonds' }, { x: 7.4, z: 66.5, kind: 'bonds', label: 'bearer bonds' },
  { x: -3, z: 69.6, kind: 'gold', label: 'more gold' }, { x: 3, z: 69.6, kind: 'cash', label: 'the emergency cash' },
];
const PEN_GUARDS = [
  { path: [[3, -66], [3, -48]] }, { post: [10, -62, 0] }, { post: [17, -24, Math.PI] }, { path: [[0, -45], [13, -45]] }, { post: [21.6, -36.4, -Math.PI / 2], boss: true },
];
const HALL_GUARDS = [{ path: [[-12, 8], [-12, 30]] }, { post: [12, 2.5, -Math.PI / 2] }];

// ---------------------------------------------------------------- geometry helpers
// half of a round gate (strips), the seam on x = 0; side +1 east half, -1 west half
function gateHalf(R, side, depth, col) {
  const b = new GeoBuilder(), n = 22;
  for (let i = 0; i < n; i++) {
    const y0 = -R + (2 * R) * i / n, y1 = -R + (2 * R) * (i + 1) / n, ym = (y0 + y1) / 2, w = Math.sqrt(Math.max(0, R * R - ym * ym));
    b.boxMM(side > 0 ? 0 : -w, y0, -depth / 2, side > 0 ? w : 0, y1, depth / 2, col, F.METAL);
    b.boxMM(side > 0 ? 0 : -0.5, y0, -depth / 2 - 0.03, side > 0 ? 0.5 : 0, y1, depth / 2 + 0.03, i % 2 ? DARK : YEL);
  }
  for (let k = 0; k < 5; k++) { const y = -R * 0.6 + k * R * 0.3; b.cyl(side * R * 0.55, y, -depth / 2 - 0.12, R * 0.05, 0.14, 8, 0x5a5f66, F.METAL, 'z'); }
  return new THREE.Mesh(b.build(), MAT.lite);
}
// a chunky ring round a gate or a lock, in the x-y plane at z
function ring(b, cx, cy, z, R, thick, depth, col, n = 24, flag = F.METAL) { K.ringZ(b, cx, cy, z - depth / 2, z + depth / 2, R - thick / 2, R + thick / 2, col, flag, Math.max(56, n)); for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2; b.cyl(cx + Math.cos(a) * R, cy + Math.sin(a) * R, z - depth / 2 - 0.05, thick * 0.16, depth + 0.1, 12, 0xc3c8ce, F.METAL, 'z'); } }
function lampAt(lv, x, z, y, w = 1.6) { const L = lv.L; if (z < -21) { FN.rbox(lv.b, L.ox + x - w / 2, y - 0.34, L.oz + z - 0.25, L.ox + x + w / 2, y - 0.16, L.oz + z + 0.25, 0.04, 0x24262c, F.METAL); lv.b.boxMM(L.ox + x - w / 2 + 0.08, y - 0.36, L.oz + z - 0.18, L.ox + x + w / 2 - 0.08, y - 0.34, L.oz + z + 0.18, 0xeaf4ff, F.EMIT, { bottom: true }); } else K.troffer(lv.b, L.ox + x, y, L.oz + z, w, 0.32, 0xffe6c2); lv.lights.push(L.ox + x, y - 0.4, L.oz + z); }
// a chevron arrow on a wall plate (dir: 'L', 'R', 'U' as you look at it), with VAULT under it
function arrowSign(lv, x, y, z, faces, dir) {
  const L = lv.L, yaw = { S: 0, N: Math.PI, E: Math.PI / 2, W: -Math.PI / 2 }[faces], b = lv.b;
  b.push(new THREE.Matrix4().makeTranslation(L.ox + x, 0, L.oz + z).multiply(new THREE.Matrix4().makeRotationY(yaw)));
  b.box(0, y - 0.55, -0.03, 1.5, 1.25, 0.05, 0x1a1712);
  b.box(0, y - 0.56, -0.035, 1.56, 1.27, 0.04, GOLD, F.METAL);
  const rot = dir === 'L' ? Math.PI : dir === 'U' ? Math.PI / 2 : 0;
  b.push(new THREE.Matrix4().makeTranslation(0, y + 0.2, 0.01).multiply(new THREE.Matrix4().makeRotationZ(rot)));
  b.box(-0.15, -0.04, 0, 0.6, 0.09, 0.02, 0xffd77a, F.EMIT);
  for (const s of [-1, 1]) { b.push(new THREE.Matrix4().makeTranslation(0.14, 0, 0).multiply(new THREE.Matrix4().makeRotationZ(s * 0.78))); b.box(-0.14, -0.045, 0, 0.32, 0.09, 0.02, 0xffd77a, F.EMIT); b.pop(); }
  b.pop();
  b.pop();
  sign(lv, 'VAULT', x + (faces === 'E' ? 0.02 : faces === 'W' ? -0.02 : 0), y - 0.45, z + (faces === 'S' ? 0.02 : faces === 'N' ? -0.02 : 0), faces, 1.2, 0xffd77a, 0x1a1712, 0.4);
}

// ---------------------------------------------------------------- the bunker
function buildBunker(lv) {
  const L = lv.L, hw = L.W / 2, hd = L.D / 2, b = lv.b, P = lv.pts, PI = Math.PI;
  const col = (x0, z0, x1, z1, h) => G.city.collider(L.ox + Math.min(x0, x1), L.oz + Math.min(z0, z1), L.ox + Math.max(x0, x1), L.oz + Math.max(z0, z1), h, 'wall', -1), ow = (x0, z0, x1, z1, c) => wall(lv, x0, z0, x1, z1, c), az0 = ANTE.z0, az1 = ANTE.z1, vz0 = az1 + 0.3, vz1 = hd;
  // ---- structure: outer walls, the pen's end walls, the hallway (up, a left turn, up again), the antechamber, the vault
  box(lv, DOCK_EDGE, -hd, hw, -21, 0, 0.02, 0x6a6c70, F.WALK); box(lv, -hw, -21, hw, hd, 0, 0.02, L.floor, F.STONE); box(lv, -hw, -hd, hw, hd, L.H, L.H + 0.3, 0x3a3a40, 255, { top: false, bottom: true });
  ow(-hw - 0.4, hd, hw + 0.4, hd + 0.4, STONE); ow(-hw - 0.4, -hd, -hw, hd, CONC); ow(hw, -hd, hw + 0.4, hd, CONC);
  col(-hw, -hd - 0.4, hw, -hd + 0.6, L.H); col(DOCK_EDGE - 0.3, -hd, DOCK_EDGE + 0.3, -21, 1.2);
  const glass = (x0, z0, x1, z1) => { box(lv, x0, z0, x1, z1, 0, 0.9, 0x3a3d46, F.METAL); K.glass(b, L.ox + x0, 0.9, L.oz + z0, L.ox + x1, 2.6, L.oz + z1); box(lv, x0 - 0.02, z0 - 0.02, x1 + 0.02, z1 + 0.02, 2.55, 2.8, 0x2a2c34, F.METAL, { bottom: true }); box(lv, x0 - 0.02, z0 - 0.02, x1 + 0.02, z1 + 0.02, 0.88, 0.95, 0xc3c8ce, F.METAL); col(x0, z0, x1, z1, 2.8); };
  glass(BOOTH.x0, BOOTH.z1 - 0.1, BOOTH.x1, BOOTH.z1); glass(BOOTH.x0, BOOTH.z0, BOOTH.x1, BOOTH.z0 + 0.1); glass(BOOTH.x0, BOOTH.z0, BOOTH.x0 + 0.1, -35.2); glass(BOOTH.x0, -33.0, BOOTH.x0 + 0.1, BOOTH.z1);
  ow(-hw, -21.2, DOOR.x - 1.2, -20.8, STONE); ow(DOOR.x + 1.2, -21.2, hw, -20.8, STONE); box(lv, DOOR.x - 1.2, -21.2, DOOR.x + 1.2, -20.8, 3.0, L.H, STONE, F.STUCCO, { bottom: true });
  const hwall = (x0, z0, x1, z1) => ow(x0, z0, x1, z1, STONE);
  hwall(10.2, -21, 10.5, 1); hwall(13.5, -21, 13.8, 4.3); hwall(-10.5, 4, 13.8, 4.3); hwall(-13.8, 0.7, 10.5, 1); hwall(-13.8, 0.7, -13.5, 34); hwall(-10.5, 4, -10.2, 34);
  ow(-hw, az0 - 0.3, -13.5, az0, STONE); ow(-10.5, az0 - 0.3, hw, az0, STONE); box(lv, -13.5, az0 - 0.3, -10.5, az0, 3.4, L.H, STONE, F.STUCCO, { bottom: true });
  ow(18, az0, 18.3, 44, STONE); ow(18, 48, 18.3, az1, STONE); box(lv, 18, 44, 18.3, 48, 3.4, L.H, STONE, F.STUCCO, { bottom: true }); ow(18, 43.7, hw, 44, CONC); ow(18, 48, hw, 48.3, CONC);
  col(-hw, az1 - 0.3, -VAULT.R - 0.05, az1 + 0.3, L.H); col(VAULT.R + 0.05, az1 - 0.3, hw, az1 + 0.3, L.H); ow(-10.3, vz0, -10, vz1, 0x8a8f96); ow(10, vz0, 10.3, vz1, 0x8a8f96);
  for (const [x, z] of [[-6, 41], [6, 41], [-6, 51], [6, 51]]) col(x - 0.7, z - 0.7, x + 0.7, z + 0.7, L.H); for (const [x, z] of [[-20, 37], [15, 37], [-20, 55], [15, 55]]) col(x - 0.6, z - 0.6, x + 0.6, z + 0.6, 0.9);
  for (const c of [[-17.5, 45.3, -14.5, 46.5, 0.5], [8.5, 45.3, 11.5, 46.5, 0.5], [CONSOLE.x - 0.5, CONSOLE.z - 0.25, CONSOLE.x + 0.5, CONSOLE.z + 0.25, 1.0], [-0.6, 64.4, 0.6, 65.6, 2], [19.9, -36.2, 22.6, -31.8, 0.85], [12.8, -19.8, 13.4, -19.2, 0.6], [-13.4, 32.2, -12.8, 32.8, 0.6]]) col(...c);
  const CR = [[2, -60, 1.2], [3.6, -60, 0.9], [2.6, -58.4, 1.0], [20, -66, 1.3], [20, -63.6, 1.1], [8, -48, 1.0], [9.4, -48.6, 0.8], [-2, -26, 1.0], [18, -50, 1.2]], BR = [[14, -58], [14.8, -58], [14.4, -57.2], [6, -30], [6.8, -30]];
  for (const [x, z, s] of CR) col(x - 0.6 * s, z - 0.6 * s, x + 0.6 * s, z + 0.6 * s, 1.2 * s); for (const [x, z] of BR) col(x - 0.32, z - 0.32, x + 0.32, z + 0.32, 1.0); for (const t of LOOT) col(t.x - 0.75, t.z - 0.5, t.x + 0.75, t.z + 0.5, 0.95);
  P.reader = { x: L.ox + READER.x, y: 1.45, z: L.oz - 21.34 }; P.board = { x: L.ox + DOCK_EDGE + 0.8, z: L.oz + PLANK_Z };
  K.inLevel(lv, () => {
    const NVY = 0x1f2f45, HZ = L.H, WAL = 0x5a3826;
    // ---- the sub pen: a flooded hall under concrete ribs, the round sea gate, a gantry crane
    b.boxMM(-hw, -7, -hd, DOCK_EDGE, -6.95, -21, 0x0a1416); b.boxMM(DOCK_EDGE - 0.3, -7, -hd, DOCK_EDGE, 0.02, -21, 0x5a5d60, F.STUCCO); for (let k = 0; k < 25; k++) b.boxMM(DOCK_EDGE - 0.36, 0.02, -hd + k * 2, DOCK_EDGE + 0.3, 0.1, -hd + k * 2 + 1, YEL); for (let k = 0; k < 25; k++) b.boxMM(DOCK_EDGE - 0.36, 0.02, -hd + k * 2 + 1, DOCK_EDGE + 0.3, 0.1, -hd + k * 2 + 2, DARK); b.boxMM(-hw, -7, -21.4, DOCK_EDGE, 0, -21, CONC, F.STUCCO); for (const z of [-62, -48, -34]) FN.rbox(b, DOCK_EDGE - 0.6, -1.6, z - 0.4, DOCK_EDGE - 0.3, -0.1, z + 0.4, 0.08, 0x17171b, F.RUBBER);
    K.holeWall(b, IGATE.x, IGATE.y, -hd, -hd + 0.6, IGATE.R + 0.1, -hw, hw, -7, HZ, 0x7a7d82, F.STUCCO, 0x4a4d54); ring(b, IGATE.x, IGATE.y, -hd + 0.75, IGATE.R + 0.35, 0.7, 0.5, 0x4a4f5a); K.ringZ(b, IGATE.x, IGATE.y, -hd + 0.98, -hd + 1.02, IGATE.R + 0.72, IGATE.R + 0.8, 0xffb24d, F.EMIT);
    K.onWall(b, IGATE.x, -hd + 0.68, 0, () => { K.plate(b, 'SEA GATE', 5.62, 3.4, 0.5, 0xffffff, 0x8a1a1a); }); K.onWall(b, 9, -hd + 0.6, 0, () => { K.word(b, 'DOCK 1', -7.6, 2.6, 0.03, 5, 1.1, YEL, false, 1); K.panelBox(b, 0, 1.1, 1.2, 1.5); K.panelBox(b, 1.6, 1.1, 1.2, 1.5); K.extinguisher(b, 4); K.word(b, 'NO SWIMMING', 8, 2.7, 0.03, 5, 0.5, 0xf4f1ea, false, 1); });
    const tx0 = IGATE.x - 8, tx1 = IGATE.x + 8, tz = -hd - 0.4, tl = 46, TC = 0x24292c;
    b.boxMM(tx0 - 0.3, -7, tz - tl, tx0, HZ + 1, tz, TC); b.boxMM(tx1, -7, tz - tl, tx1 + 0.3, HZ + 1, tz, TC); b.boxMM(tx0, HZ + 1, tz - tl, tx1, HZ + 1.3, tz, 0x1c2124, 255, { bottom: true }); b.boxMM(tx0, -7, tz - tl, tx1, -6.95, tz, 0x081012); b.boxMM(tx0, -7, tz - tl - 0.3, tx1, HZ + 1, tz - tl, 0x061014);
    for (let k = 0; k < 6; k++) { const z = tz - 4 - k * 7, c = k < 3 ? 0x8ff8ff : 0x2a8a9a; b.boxMM(tx0, 2, z - 1.2, tx0 + 0.05, 2.2, z, c, F.EMIT); b.boxMM(tx1 - 0.05, 2, z - 1.2, tx1, 2.2, z, c, F.EMIT); K.ringZ(b, IGATE.x, IGATE.y, z - 0.3, z, 7.4, 7.9, 0x2f353c, 255, 32); }
    for (let z = -hd + 5; z < -21; z += 7.4) { for (const s of [-1, 1]) K.onWall(b, s * hw, z, -s * PI / 2, () => { b.taper(0, s < 0 ? -7 : 0, 0.35, 1.1, 0.7, HZ + (s < 0 ? 7 : 0), 0.8, 1.3, 0x9a9890, F.STUCCO, 0.3); if (s > 0) b.boxMM(-0.05, 1.4, 0.95, 0.05, 3.4, 1.1, 0xffcf8a, F.EMIT); }); b.boxMM(-hw, HZ - 0.7, z - 0.4, hw, HZ, z + 0.4, 0x8a8880, F.STUCCO, { bottom: true }); }
    for (let z = -hd + 1; z < -21.5; z += 2.5) if (Math.abs(z - PLANK_Z) > 1) b.cyl(DOCK_EDGE + 0.19, 0, z, 0.035, 1.05, 8, 0xc8ccd2, F.METAL); for (const y of [0.55, 1.02]) for (const [a, c] of [[-hd + 0.8, PLANK_Z - 0.8], [PLANK_Z + 0.8, -21.4]]) b.cyl(DOCK_EDGE + 0.19, y, a, 0.03, c - a, 8, YEL, F.METAL, 'z');
    b.boxMM(SUB_AT.x + 1.0, 0.0, PLANK_Z - 0.6, DOCK_EDGE, 0.08, PLANK_Z + 0.6, 0x5a5f66, F.METAL); for (let x = SUB_AT.x + 1.2; x < DOCK_EDGE; x += 0.4) b.boxMM(x, 0.08, PLANK_Z - 0.55, x + 0.06, 0.1, PLANK_Z + 0.55, 0x8a8f96, F.METAL); for (const s of [-1, 1]) { b.cyl(SUB_AT.x + 1.0, 0.95, PLANK_Z + s * 0.6, 0.025, DOCK_EDGE - SUB_AT.x - 1, 8, YEL, F.METAL, 'x'); for (const x of [-9, -7, -5.1]) b.cyl(x, 0.05, PLANK_Z + s * 0.6, 0.025, 0.92, 8, YEL, F.METAL); }
    for (const [x, z, s] of CR) { K.crate(b, x, 0, z, 0, 1.2 * s, 0.62 * s, 1.2 * s, 0x6a5a3a); K.crate(b, x, 0.63 * s, z, 0.06, 1.1 * s, 0.55 * s, 1.1 * s, 0x4a5a44); } BR.forEach(([x, z], i) => K.barrel(b, x, z, [0x2a6a9a, 0xb8452a, 0x2a6a9a][i % 3])); for (const z of [-62, -52, -38, -28]) { b.cyl(DOCK_EDGE + 0.9, 0, z, 0.16, 0.42, 14, DARK, F.METAL); b.cyl(DOCK_EDGE + 0.9, 0.42, z, 0.26, 0.12, 14, DARK, F.METAL); }
    // the crane on its rails, a net of boxes hanging from it
    for (const z of [-hd + 1.8, -22.4]) b.boxMM(-hw + 1, HZ - 1.05, z - 0.14, hw - 1, HZ - 0.72, z + 0.14, 0x4a4f5a, F.METAL, { bottom: true }); FN.rbox(b, 10.6, HZ - 1.25, -hd + 1.8, 11.4, HZ - 0.75, -22.4, 0.06, YEL, F.METAL); FN.rbox(b, 10.2, HZ - 1.6, -55, 11.8, HZ - 1.2, -53.2, 0.06, DARK, F.METAL); b.cyl(11, 3.6, -54.1, 0.02, 1.1, 6, 0x9aa0a6, F.METAL); b.boxMM(10.85, 3.3, -54.25, 11.15, 3.62, -53.95, 0xc4232b, F.METAL);
    K.pipe(b, 'z', -hd + 1, -21.4, 1.5, hw - 0.4, 0.12, 0x5a7a8a); K.pipe(b, 'z', -hd + 1, -21.4, 1.9, hw - 0.4, 0.09, 0xc4232b); K.duct(b, 'z', -hd + 1, -21.4, 4.6, hw - 1, 0.9, 0.55); K.floor(b, 1.6, -69, 4.4, -24, 0.03, 0x54565c, F.ASPH); for (const x of [1.5, 4.4]) K.floor(b, x, -69, x + 0.1, -24, 0.034, YEL); K.hazard(b, DOOR.x - 2, -23.6, DOOR.x + 2, -22.8, 0.035);
    K.onWall(b, 0.6, -21.2, PI, () => { K.word(b, 'TORES', 0, 3.4, 0.03, 8.6, 1.5, 0xf4f1ea, false, 1); b.boxMM(-4.4, 3.1, 0, 4.4, 3.2, 0.03, 0xc4232b); K.lockers(b, 8, NVY, 1.95, true); K.noticeBoard(b, 2.4, 1.2, 1.1); });
    // the security booth
    b.boxMM(BOOTH.x0 - 0.1, 2.78, BOOTH.z0 - 0.1, BOOTH.x1, 2.96, BOOTH.z1 + 0.1, 0x2a2c34, F.METAL, { bottom: true }); b.boxMM(16, 2.74, -35.6, 22, 2.78, -35.3, 0xdff0ff, F.EMIT, { bottom: true }); K.floor(b, BOOTH.x0, BOOTH.z0, BOOTH.x1, BOOTH.z1, 0.03, 0x33363e, F.CARPET); FN.rbox(b, 19.9, 0.72, -36.2, 22.6, 0.85, -31.8, 0.03, WAL, F.WOOD); b.boxMM(20.1, 0, -36.1, 22.6, 0.72, -35.9, 0x24262c, F.METAL); b.boxMM(20.1, 0, -32.1, 22.6, 0.72, -31.9, 0x24262c, F.METAL); K.onWall(b, 23, -34, -PI / 2, () => K.videoWall(b, 5, 2, 0.95, 0.56, 1.15)); for (const z of [-35, -33.2]) FN.at(b, 21.9, 0, z, -PI / 2, () => K.monitor(b, 0, 0.95, 0, 0.55, 0.34, z)); FN.officeChair(b, 19.2, 0, -32.9, PI / 2); K.onWall(b, 19, BOOTH.z1 + 0.02, 0, () => K.plate(b, 'SECURITY', 3.02, 2.8, 0.46, 0xffffff, NVY)); K.onWall(b, 19, BOOTH.z0 + 0.12, 0, () => K.noticeBoard(b, 1.6, 1.2, 0.9));
    // the way in: a heavy steel portal, the reader
    K.onWall(b, DOOR.x, -21.2, PI, () => { for (const s of [-1, 1]) FN.rbox(b, s * 1.42 - 0.22, 0, 0, s * 1.42 + 0.22, 3.2, 0.24, 0.04, 0x3a3d46, F.METAL); FN.rbox(b, -1.64, 3.0, 0, 1.64, 3.42, 0.24, 0.04, 0x3a3d46, F.METAL); b.boxMM(-1.2, 3.02, 0.24, 1.2, 3.08, 0.26, 0xff5a4a, F.EMIT); K.word(b, 'PRIVATE', 0, 3.15, 0.25, 2, 0.18, 0xffffff); for (const s of [-1, 1]) for (let k = 0; k < 6; k++) b.boxMM(s * 1.42 - 0.23, 0.1 + k * 0.24, 0.2, s * 1.42 + 0.23, 0.22 + k * 0.24, 0.25, k % 2 ? DARK : YEL); }); FN.rbox(b, READER.x - 0.16, 1.12, -21.34, READER.x + 0.16, 1.6, -21.2, 0.03, DARK, F.METAL);
    // ---- the hallway: walnut, brass, low coved light, pictures with their own lamps, a runner all the way
    const runs = [[10.5, -21, 13.5, 4], [-13.5, 1, 13.5, 4], [-13.5, 1, -10.5, 34]]; for (const [x0, z0, x1, z1] of runs) { b.quad([x0, 3.4, z0], [x1, 3.4, z0], [x1, 3.4, z1], [x0, 3.4, z1], 0xe8e0d2, F.STUCCO); K.floor(b, x0, z0, x1, z1, 0.026, 0x8a7460, F.STONE); }
    K.floor(b, 11.1, -20.6, 12.9, 3.2, 0.032, 0x7a2f3a, F.CARPET); K.floor(b, -12.9, 1.7, 11.1, 3.2, 0.032, 0x7a2f3a, F.CARPET); K.floor(b, -12.9, 3.2, -11.1, 33.8, 0.032, 0x7a2f3a, F.CARPET); for (const [x0, z0, x1, z1] of [[11.1, -20.6, 11.2, 1.7], [12.8, -20.6, 12.9, 3.2], [-11.2, 3.2, -11.1, 33.8], [-12.9, 1.7, -12.8, 33.8], [-11.1, 3.1, 12.8, 3.2], [-12.8, 1.7, 11.1, 1.8]]) K.floor(b, x0, z0, x1, z1, 0.036, GOLD);
    for (const [x, z, a, w] of [[10.5, -10, PI / 2, 21.8], [13.5, -8.6, -PI / 2, 24.6], [-1.5, 1, 0, 23.8], [1.6, 4, PI, 23.6], [-13.5, 17.5, PI / 2, 32.6], [-10.5, 19, -PI / 2, 29.6]]) K.onWall(b, x, z, a, () => { K.wainscot(b, w, 1.15, WAL, GOLD); b.boxMM(-w / 2, 3.12, 0, w / 2, 3.26, 0.16, 0xe8e0d2, F.STUCCO, { bottom: true }); b.boxMM(-w / 2, 3.26, 0.04, w / 2, 3.3, 0.12, 0xffc890, F.EMIT); });
    for (const [x, z, a, s] of [[10.5, -8.6, PI / 2, 2], [13.5, -4, -PI / 2, 5], [-13.5, 12, PI / 2, 1], [-10.5, 22, -PI / 2, 3], [-13.5, 28, PI / 2, 6], [2, 4, PI, 4], [-5, 1, 0, 0]]) K.onWall(b, x, z, a, () => { FN.art(b, 0, 1.45, 0.04, 0, 1.5, 1.1, s); b.cyl(-0.35, 2.72, 0.2, 0.03, 0.7, 10, GOLD, F.METAL, 'x'); b.boxMM(-0.3, 2.68, 0.19, 0.3, 2.7, 0.22, 0xffe2b0, F.EMIT, { bottom: true }); }); for (const [x, z] of [[13.1, -19.5], [-13.1, 32.5]]) { b.cyl(x, 0, z, 0.26, 0.6, 20, 0x2f4a5a, F.STONE, 'y', 0.32); FN.plant(b, x, 0.4, z, { kind: 2, h: 1.7 }); }
    // ---- the antechamber: black marble with gold lines, fluted columns, deep coffers, two seats, the name in light
    b.boxMM(-hw, 0.02, az0, 18, 0.03, az1, 0x3a343a, F.STONE); K.checker(b, -hw, az0, 18, az1, 3, 0x3a343a, 0x453d44, F.STONE, 0.031); for (let x = -20; x < 18; x += 3) K.floor(b, x, az0, x + 0.06, az1, 0.036, GOLD, F.METAL); for (let z = az0 + 3; z < az1; z += 3) K.floor(b, -hw, z, 18, z + 0.06, 0.036, GOLD, F.METAL);
    for (const [r, c] of [[4.2, GOLD], [4.05, 0xe8e0d2], [2.6, GOLD], [2.48, 0x7a2f3a]]) K.disc(b, 0, 0.038 + (4.2 - r) * 0.002, 46, r, c, r === 4.2 || r === 2.6 ? F.METAL : F.STONE, 56); for (const [x, z] of [[-6, 41], [6, 41], [-6, 51], [6, 51]]) K.column(b, x, z, HZ, 0.62, 0xeee6da); for (const [x, z] of [[-20, 37], [15, 37], [-20, 55], [15, 55]]) K.planter(b, x, z, 1.2, 0.8, 0x2a2428, 2.4); for (const x of [-16, 10]) { FN.rug(b, x, 0.04, 46, 0, 6, 4.4, 0x7a2f3a, 0xc9a75a); FN.sofa(b, x, 0, 45.9, PI, { w: 3, col: 0xd8c8b4, pillow: 0x7a2f3a }); FN.table(b, x, 0, 44.4, 0, { w: 1.4, d: 0.6, h: 0.4 }); }
    K.coffers(b, -hw, az0, 18, az1, HZ, 7, 4, 0x5a4a44, 0xffc890); K.onWall(b, -hw, 46, PI / 2, () => { K.wainscot(b, 23.6, 1.3, WAL, GOLD); for (const [x, s] of [[-7, 1], [0, 4], [7, 2]]) FN.art(b, x, 1.9, 0.05, 0, 3.2, 2.2, s); }); K.onWall(b, 3.8, az0, 0, () => { K.wainscot(b, 28, 1.3, WAL, GOLD); for (const [x, s] of [[-10, 3], [10, 6]]) FN.art(b, x, 1.9, 0.05, 0, 2.6, 2, s); }); K.onWall(b, 18.3, 46, PI / 2, () => K.plate(b, 'STAIRS · B2', 3.46, 2.6, 0.4, 0xffffff, NVY)); K.floor(b, 18, 44, hw, 48, 0.03, 0x6a6c70, F.WALK); K.onWall(b, hw, 46, -PI / 2, () => { K.doorSet(b, { w: 1.7, h: 2.3, col: 0x5a5f6a, win: 1 }); K.exitSign(b, 2.5, 'STAIRS', 1.1); }); for (const z of [44, 48]) FN.rbox(b, 17.9, 0, z - 0.18, 18.4, 3.5, z + 0.18, 0.04, 0x3a3d46, F.METAL); FN.rbox(b, 17.9, 3.4, 43.8, 18.4, 3.75, 48.2, 0.04, 0x3a3d46, F.METAL); for (const x of [-13.5, -10.5]) FN.rbox(b, x - 0.18, 0, az0 - 0.4, x + 0.18, 3.5, az0 + 0.1, 0.04, 0x3a3d46, F.METAL); FN.rbox(b, -13.7, 3.4, az0 - 0.4, -10.3, 3.75, az0 + 0.1, 0.04, 0x3a3d46, F.METAL);
    // the vault wall: brushed steel plates, the round mouth, brass, the console
    K.holeWall(b, VAULT.x, VAULT.y, az1 - 0.3, az1 + 0.3, VAULT.R + 0.05, -hw, hw, 0, HZ, 0x9aa0a8, 255, 0x5f656d); ring(b, VAULT.x, VAULT.y, az1 - 0.42, VAULT.R + 0.34, 0.62, 0.4, 0xb9bfc6, 24, 255); K.ringZ(b, VAULT.x, VAULT.y, az1 - 0.5, az1 - 0.3, VAULT.R + 0.66, VAULT.R + 0.76, GOLD, F.METAL);
    K.onWall(b, 0, az1 - 0.3, PI, () => { for (let x = -17; x < 23; x += 2.5) if (Math.abs(x) > 4.2) { b.boxMM(x - 0.03, 0, 0, x + 0.03, HZ, 0.03, 0x5f656d); for (const y of [0.4, 2.2, 4, 5.8]) b.cyl(x + 0.18, y, 0, 0.05, 0.03, 10, 0xd9dde2, F.METAL, 'z'); } b.boxMM(-18, 0, 0, -4, 0.5, 0.1, 0x3a343a, F.STONE); b.boxMM(4, 0, 0, 23, 0.5, 0.1, 0x3a343a, F.STONE); K.word(b, 'TORES', -10.6, 3.6, 0.05, 6, 1.0, 0xffd77a, true, 2); });
    FN.at(b, CONSOLE.x, 0, CONSOLE.z, PI, () => { FN.rbox(b, -0.5, 0, -0.25, 0.5, 0.96, 0.22, 0.05, DARK, F.METAL); b.quad([-0.44, 0.97, 0.24], [0.44, 0.97, 0.24], [0.44, 1.16, -0.2], [-0.44, 1.16, -0.2], 0x3dff8b, F.EMIT); b.boxMM(-0.5, 0.94, -0.25, 0.5, 0.99, 0.26, GOLD, F.METAL); });
    // ---- the vault: walls of boxes, a red carpet, lit plinths, an armillary sphere in solid gold
    K.floor(b, -10, vz0, 10, vz1, 0.034, 0x4a4248, F.STONE); K.border(b, -10, vz0, 10, vz1, 0.2, GOLD, F.METAL, 0.04); K.floor(b, -1.4, vz0, 1.4, 69, 0.04, 0x7a2f3a, F.CARPET); K.onWall(b, 0, vz1, PI, () => K.safeBoxes(b, 19.6, 0.3, 5)); for (const s of [-1, 1]) K.onWall(b, s * 10, 64.8, -s * PI / 2, () => K.safeBoxes(b, 12, 0.3, 5)); for (const y of [5.1, 0.22]) { b.boxMM(-9.9, y, vz1 - 0.16, 9.9, y + 0.06, vz1 - 0.1, 0xffcf8a, F.EMIT); for (const s of [-1, 1]) b.boxMM(s * 9.9 - (s > 0 ? 0.06 : 0), y, vz0 + 0.2, s * 9.9 + (s > 0 ? 0 : 0.06), y + 0.06, vz1 - 0.1, 0xffcf8a, F.EMIT); } K.beams(b, -10, vz0, 10, vz1, HZ, 4.2, 'x', 0x5f656d, 0.4, 0.5);
    for (const t of LOOT) FN.at(b, t.x, 0, t.z, 0, () => { FN.rbox(b, -0.75, 0, -0.5, 0.75, 0.88, 0.5, 0.05, 0x2a2428, F.STONE); FN.rbox(b, -0.78, 0.88, -0.53, 0.78, 0.95, 0.53, 0.02, GOLD, F.METAL); b.boxMM(-0.7, 0.04, -0.52, 0.7, 0.09, 0.52, 0xffcf8a, F.EMIT); });
    FN.rbox(b, -0.6, 0, 64.4, 0.6, 1.0, 65.6, 0.06, 0x2a2428, F.STONE); b.cyl(0, 1.0, 65, 0.3, 0.06, 28, 0xffc93c, F.METAL); b.cyl(0, 1.06, 65, 0.06, 0.4, 14, 0xffc93c, F.METAL, 'y', 0.04); for (const [ax, ay] of [[0, 0], [0, PI / 2], [1.2, 0.4]]) { b.push(new THREE.Matrix4().makeTranslation(0, 1.98, 65).multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(ax, ay, 0)))); K.ringZ(b, 0, 0, -0.03, 0.03, 0.5, 0.56, 0xffc93c, F.METAL, 40); b.pop(); } b.sphere(0, 1.98, 65, 0.2, 0.2, 0.2, 20, 14, 0xffd75a, F.METAL);
  });
  for (let z = -16; z < 2; z += 6) lampAt(lv, 12, z, 3.4, 0.9); for (let x = -8; x < 12; x += 6) lampAt(lv, x, 2.5, 3.4, 0.9); for (let z = 6; z < 34; z += 6) lampAt(lv, -12, z, 3.4, 0.9);
  // (a sign facing N points 'R' toward -x; one facing E points 'L' toward +z)
  arrowSign(lv, 10.6, 2.2, -14, 'E', 'L'); arrowSign(lv, 12, 2.2, 3.92, 'N', 'R'); arrowSign(lv, -13.42, 2.2, 2.5, 'E', 'L'); arrowSign(lv, -13.42, 2.2, 20, 'E', 'L');
  for (const [x, z] of [[-16, 40], [-16, 52], [12, 40], [12, 52], [0, 38], [0, 50]]) lv.lights.push(L.ox + x, L.H - 1.3, L.oz + z); for (const [x, z] of [[-5, 61], [5, 61], [0, 66]]) lampAt(lv, x, z, L.H, 2.4); for (const [x, z] of [[4, -62], [14, -62], [4, -46], [14, -46], [4, -30], [-12, -60], [-12, -38]]) lampAt(lv, x, z, L.H, 2.6);
  P.spawnDock = { x: L.ox + DOCK_EDGE + 1.8, z: L.oz + PLANK_Z };
  P.spawnAnte = { x: L.ox - 2, z: L.oz + 38 };
}
// Tores's own sub: shorter, white, a gold stripe, a glass bubble up front
function toresSubMesh() {
  const b = new GeoBuilder(), W = 0xf2f0ea;
  b.cyl(0, -0.4, -11, 2.0, 18, 18, W, F.METAL, 'z');
  b.cyl(0, -0.4, 7, 2.0, 4, 18, W, F.METAL, 'z', 0.4);
  b.cyl(0, -0.4, -14.5, 0.4, 3.5, 18, W, F.METAL, 'z', 2.0);
  b.cyl(0, -0.4, -3, 2.04, 0.3, 18, GOLD, F.METAL, 'z');
  b.box(0, 1.4, -2, 1.4, 1.2, 5, W, F.METAL); b.box(0, 1.6, 0.2, 1.3, 0.8, 0.7, 0x1a2a3a, F.GLASS);
  b.box(0, -0.6, -15, 4.6, 0.16, 1.2, W, F.METAL); b.box(0, -2.6, -15, 0.2, 4, 1.4, W, F.METAL);
  return new THREE.Mesh(b.build(), MAT.lite);
}
// ---------------------------------------------------------------- the sea gate, 40 m down
function buildSea(lv) {
  const L = lv.L, hw = L.W / 2, hd = L.D / 2, b = lv.b, P = lv.pts;
  box(lv, -hw, -hd, hw, hd, 0, 0.05, L.floor);
  for (const [x0, z0, x1, z1] of [[-hw - 1, -hd, -hw, hd], [hw, -hd, hw + 1, hd], [-hw, -hd - 1, hw, -hd]]) box(lv, x0, z0, x1, z1, 0, L.H, L.wall);
  box(lv, -hw, -hd, hw, hd, L.H, L.H + 1, 0x0a2a36, 255, { top: false, bottom: true });
  // the seabed: rocks, kelp, a sunken anchor chain
  let s = 7;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < 70; i++) { const x = -hw + 4 + rnd() * (L.W - 8), z = -hd + 6 + rnd() * (L.D - 60), w = 1 + rnd() * 5, h = 0.6 + rnd() * 3.5; b.boxMM(L.ox + x - w / 2, 0, L.oz + z - w / 2, L.ox + x + w / 2, h, L.oz + z + w * 0.4, rnd() < 0.5 ? 0x1c2628 : 0x26302e); }
  for (let i = 0; i < 90; i++) { const x = -hw + 3 + rnd() * (L.W - 6), z = -hd + 6 + rnd() * (L.D - 50), h = 3 + rnd() * 11; b.box(L.ox + x, 0, L.oz + z, 0.18, h, 0.18, 0x1f4a2a); b.box(L.ox + x + 0.15, h * 0.4, L.oz + z, 0.5, 0.06, 0.3, 0x2a5a32); }
  // the sea wall + the gate frame, TORES lit in red over it
  const gz = 110, gy = 15, R = 9;
  K.holeWall(b, L.ox, gy, L.oz + gz - 0.8, L.oz + gz + 0.8, R + 0.1, L.ox - hw, L.ox + hw, 0, L.H, 0x3a4448, F.STUCCO, 0x24292c);
  ring(b, L.ox, gy, L.oz + gz - 1.0, R + 0.7, 1.4, 0.8, 0x4a5258, 28);
  ring(b, L.ox, gy, L.oz + gz - 1.45, R + 1.5, 0.3, 0.2, 0x7a1a1a, 28, F.EMIT);
  sign(lv, 'TORES', 0, gy + R + 4, gz - 0.85, 'N', 12, 0xff3040, 0x111417, 2.4);
  // the tunnel behind: a long box with strip lights running off into the distance
  for (const [x0, y0, x1, y1] of [[-11.5, 3, -10.5, 28], [10.5, 3, 11.5, 28], [-11.5, 3, 11.5, 4.5], [-11.5, 26.5, 11.5, 28]]) b.boxMM(L.ox + x0, y0, L.oz + gz + 0.8, L.ox + x1, y1, L.oz + hd, 0x0b1c22, F.EMIT, { bottom: true }); // (self-lit: the sky's light doesn't get down here)
  for (let z = gz + 4; z < hd; z += 5) for (const x of [-10.3, 10.3]) b.boxMM(L.ox + x - 0.1, 14, L.oz + z, L.ox + x + 0.1, 16, L.oz + z + 2, 0xbfe8ff, F.EMIT);
  b.boxMM(L.ox - 11.5, 3, L.oz + hd - 0.6, L.ox + 11.5, 28, L.oz + hd, 0x040c10, F.EMIT); // the far end: just dark water
  P.gate = { x: L.ox, y: gy, z: L.oz + gz, R };
}
function buildLevel(L, fn, anchor) {
  const lv = { L, id: L.id, name: L.label, b: K.begin(new GeoBuilder()), pts: {}, lights: [], camMax: L.camMax, mood: L.mood, anchor };
  fn(lv);
  lv.mesh = K.finish(G.R.scene, lv.b); lv.b = null;
  return lv;
}

// ---------------------------------------------------------------- guards
class TBrain {
  constructor(mgr, c, spec) {
    this.mgr = mgr; this.char = c; this.spec = spec; this.pi = 0; this.wait = 0; this.look = rand(0, 6);
    this.fireCd = rand(0.8, 1.6); this.seeT = rand(0, 0.3); this.sees = false; this.d = 99; this.range = 20; this.strafe = Math.random() < 0.5 ? 1 : -1; this.strafeT = rand(1.5, 3); this.warned = false; this.bodyT = rand(0, 1);
  }
  onHurt() { this.mgr.alarm('A guard got hurt'); }
  update(dt) {
    const c = this.char, M = this.mgr, r = M.run;
    if (c.dead || !r) return;
    if (c.pose.state === 'ragdoll') { c.knockT -= dt; c.physics(dt, 0, 0, 3); if (c.knockT <= 0) { c.pose.state = 'stand'; c.pose.fall = 0; } return; }
    if (G.cutscene.active) { c.physics(dt, 0, 0); c.pose.aim = false; return; }
    if (r.alarm || this.spec.rush) { this.fight(dt); return; }
    c.weapon = c.gun; c.pose.aim = false;
    M.perceive(this, dt);
    const pc = G.player.char, sp = this.spec;
    if (this.sees && r.sus > 0.3) { c.physics(dt, 0, 0); c.yaw += angDiff(Math.atan2(pc.x - c.x, pc.z - c.z), c.yaw) * Math.min(1, dt * 3); return; }
    if (sp.path) {
      const [tx, tz] = sp.path[this.pi], dx = tx - c.x, dz = tz - c.z, d = Math.hypot(dx, dz);
      if (d < 0.6) { this.wait += dt; c.physics(dt, 0, 0); this.look += dt; c.yaw += Math.sin(this.look * 1.3) * dt * 0.8; if (this.wait > 2.4) { this.wait = 0; this.pi = (this.pi + 1) % sp.path.length; } }
      else { c.physics(dt, dx / d * 1.25, dz / d * 1.25, 6); c.yaw += angDiff(Math.atan2(dx, dz), c.yaw) * Math.min(1, dt * 4); }
    } else {
      const [px, pz, py] = sp.post, dx = px - c.x, dz = pz - c.z, d = Math.hypot(dx, dz);
      if (d > 0.5) { c.physics(dt, dx / d * 1.3, dz / d * 1.3, 6); c.yaw += angDiff(Math.atan2(dx, dz), c.yaw) * Math.min(1, dt * 4); return; }
      c.physics(dt, 0, 0);
      this.look += dt * 0.45;
      c.yaw += angDiff(py + Math.sin(this.look) * 0.7, c.yaw) * Math.min(1, dt * 2.5);
    }
  }
  fight(dt) {
    const c = this.char, P = G.player, pc = P.char;
    if (P.state !== 'alive' || pc.hidden) { c.physics(dt, 0, 0); c.pose.aim = false; return; }
    const dx = pc.x - c.x, dz = pc.z - c.z, d = Math.hypot(dx, dz) || 1;
    this.seeT -= dt;
    if (this.seeT <= 0) { this.seeT = 0.35; this.sees = d < 60 && los(c.x, c.y + 1.5, c.z, pc.x, pc.y + 1.2, pc.z); }
    c.yaw += angDiff(Math.atan2(dx, dz), c.yaw) * Math.min(1, dt * 8);
    c.pose.aim = this.sees || this.spec.rush; c.weapon = c.gun;
    this.strafeT -= dt;
    if (this.strafeT <= 0) { this.strafeT = rand(1.5, 3.5); this.strafe = -this.strafe; }
    const want = !this.sees ? (this.spec.rush ? 1 : 0) : d > 20 ? 0.7 : d < 6 ? -0.6 : 0, k = this.sees ? 0.45 * this.strafe : 0;
    c.physics(dt, (dx / d * want - dz / d * k) * 3.4, (dz / d * want + dx / d * k) * 3.4);
    this.fireCd -= dt;
    if (this.fireCd <= 0 && this.sees && d < 50) {
      this.fireCd = rand(0.6, 1.25);
      const ox = c.x, oy = c.y + 1.45, oz = c.z, ex = pc.x + rand(-1.4, 1.4), ey = pc.y + 1.1, ez = pc.z + rand(-1.4, 1.4);
      const l = Math.hypot(ex - ox, ey - oy, ez - oz);
      G.weapons.fire(c, c.gun, ox + (ex - ox) / l * 0.6, oy, oz + (ez - oz) / l * 0.6, (ex - ox) / l, (ey - oy) / l, (ez - oz) / l, { dmgMul: 0.2 });
    }
  }
}

// ================================================================ the job
export class BunkerRaid {
  constructor(scene) {
    this.scene = scene;
    this.run = null; this.bk = null; this.sea = null; this.parts = []; this.t = 0; this.iron = null; this.ironCd = 0;
    this.hud = document.createElement('div'); this.hud.id = 'bunkerHud'; this.hud.style.display = 'none';
    (document.getElementById('hud') || document.body).appendChild(this.hud);
    this.tint = document.createElement('div'); this.tint.id = 'seaTint';
    document.body.appendChild(this.tint);
    this.buildTower();
    bus.on('gunshot', (shooter) => this.onShot(shooter));
    bus.on('missionFailed', (def, why) => {
      const r = this.run;
      if (!r || def !== r.def) return;
      if (r.outOfLives) this.send('fail', { why: 'The crew is out of lives', team: true });
      else this.send(r.lead === this.me() && !/wasted/i.test(why || '') ? 'fail' : 'out', { why });
      this.end(false);
    });
    bus.on('missionComplete', (def) => { const r = this.run; if (r && def === r.def) this.end(true); });
    G.player.reviveHooks.push(() => this.reviveHook());
  }
  coolLeft() { const t = G.save.data.bunkerT || 0; return Math.max(0, COOLDOWN - (Date.now() - t) / 1000); }

  // ---------------------------------------------------------------- Tores Tower: black glass, a red crown, his name
  buildTower() {
    const H = tower();
    if (!H) return;
    const fr = frameOf(H), b = new GeoBuilder(), top = H.h, hw = H.W / 2, hd = H.D / 2;
    for (let k = 0; k < 4; k++) wbox(b, fr, -hw - 0.25, -hd - 0.25, hw + 0.25, hd + 0.25, top - 14 + k * 3.6, top - 13.6 + k * 3.6, 0xff2a3a, F.EMIT);
    wbox(b, fr, -hw * 0.75, -hd * 0.75, hw * 0.75, hd * 0.75, top, top + 8, 0x16181c, F.METAL);
    wbox(b, fr, -hw * 0.75 - 0.2, -hd * 0.75 - 0.2, hw * 0.75 + 0.2, hd * 0.75 + 0.2, top + 8, top + 8.5, 0xff2a3a, F.EMIT);
    const c = xz(fr, 0, 0);
    b.cyl(c.x, top + 8.5, c.z, 0.6, 26, 8, 0x8a8f96, F.METAL, 'y', 0.1);
    b.cyl(c.x, top + 34.5, c.z, 0.55, 1.2, 8, 0xff3030, F.EMIT);
    wbox(b, fr, -7, hd + 0.1, 7, hd + 4.6, 5.0, 5.3, 0x16181c, F.METAL);
    for (const s of [-1, 1]) wbox(b, fr, s * 6.7 - 0.15, hd + 4.3, s * 6.7 + 0.15, hd + 4.6, 0, 5.0, 0xff2a3a, F.EMIT);
    const m = new THREE.Mesh(b.build(), MAT.city);
    m.matrixAutoUpdate = false; m.updateMatrix();
    this.scene.add(m);
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 192;
    const x = cv.getContext('2d');
    x.shadowColor = '#ff3040'; x.shadowBlur = 26; x.fillStyle = '#ffffff'; x.font = '900 136px Helvetica, Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('TORES', 512, 100);
    const tex = new THREE.CanvasTexture(cv), mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false });
    for (let k = 0; k < 4; k++) {
      const yaw = H.yaw + k * Math.PI / 2, depth = (k % 2 ? hw : hd) + 0.6, w = Math.min(H.W, H.D) * 0.8;
      const s = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.19), mat);
      s.position.set(H.cx + Math.sin(yaw) * depth, top - 20, H.cz + Math.cos(yaw) * depth); s.rotation.y = yaw;
      this.scene.add(s);
    }
  }

  // ---------------------------------------------------------------- levels
  ensure() {
    if (this.bk) return;
    const sc = this.scene, add = (m, where) => { m.visible = false; m.userData.where = where; sc.add(m); this.parts.push(m); return m; };
    this.bk = buildLevel(BUNK, buildBunker, [PORT.board[0], PORT.board[1]]);
    this.sea = buildLevel(SEA, buildSea, [PORT.board[0], PORT.board[1]]);
    sc.add(this.bk.mesh); sc.add(this.sea.mesh);
    const L = BUNK, P = this.bk.pts;
    // the Moray for the raid scenes (the one at Cutler Point stays home: she's "away"), with her own hatch + a headlight
    this.sub = add(subMesh(), 'both');
    this.subLid = addHatch(this.sub);
    const lm = glowMat(0xcfefff, { transparent: true, additive: true }); lm.uniforms.uAlpha.value = 0.07;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(7, 40, 20, 1, true), lm);
    cone.geometry.translate(0, -20, 0); cone.geometry.rotateX(-Math.PI / 2);
    cone.position.set(0, 0, 24); this.sub.add(cone); this.subLight = cone;
    this.tsub = add(toresSubMesh(), 'bunk');
    this.tsub.position.set(L.ox + TSUB_AT.x, SUB_AT.y, L.oz + TSUB_AT.z);
    // the basin water
    const pen = add(new THREE.Mesh(new THREE.PlaneGeometry(BUNK.W / 2 + DOCK_EDGE, 50), waterMat(0x0b3a46)), 'bunk');
    pen.rotation.x = -Math.PI / 2; pen.position.set(L.ox + (-BUNK.W / 2 + DOCK_EDGE) / 2, -1.2, L.oz - 46);
    const tun = add(new THREE.Mesh(new THREE.PlaneGeometry(16, 46), waterMat(0x082a33)), 'bunk');
    tun.rotation.x = -Math.PI / 2; tun.position.set(L.ox + IGATE.x, -1.2, L.oz - BUNK.D / 2 - 0.4 - 23);
    this.water = [pen, tun];
    // the inner sea gate (two halves) + the outer one, 40 m down (two halves + a lock ring + status lights)
    this.igate = [1, -1].map((s) => { const m = add(gateHalf(IGATE.R, s, 0.7, 0x5a5f66), 'bunk'); m.position.set(L.ox + IGATE.x, IGATE.y, L.oz + IGATE.z + 0.6); m.userData.s = s; return m; });
    const Gt = this.sea.pts.gate;
    this.ogate = [1, -1].map((s) => { const m = add(gateHalf(Gt.R, s, 1.2, 0x4a5258), 'sea'); m.position.set(Gt.x, Gt.y, Gt.z); m.userData.s = s; return m; });
    const rb = new GeoBuilder(); ring(rb, 0, 0, 0, Gt.R + 0.15, 0.5, 0.5, 0x8a8f96, 16);
    for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; rb.box(Math.cos(a) * (Gt.R + 0.1), Math.sin(a) * (Gt.R + 0.1) - 0.5, -0.4, 0.5, 1.0, 0.4, YEL, F.METAL); }
    this.lockRing = add(new THREE.Mesh(rb.build(), MAT.lite), 'sea'); this.lockRing.position.set(Gt.x, Gt.y, Gt.z - 0.9);
    this.gateLights = []; for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2 + Math.PI / 8; const m = add(new THREE.Mesh(new THREE.SphereGeometry(0.35, 10, 8), glowMat(RED)), 'sea'); m.position.set(Gt.x + Math.cos(a) * (Gt.R + 1.9), Gt.y + Math.sin(a) * (Gt.R + 1.9), Gt.z - 1.6); this.gateLights.push(m); }
    const sw = add(new THREE.Mesh(new THREE.PlaneGeometry(SEA.W, SEA.D), waterMat(0x2a8a9a)), 'sea');
    sw.rotation.x = Math.PI / 2; sw.position.set(SEA.ox, SEA.H - 0.2, SEA.oz); this.water.push(sw);
    // marine snow + bubbles (points)
    const snowG = new THREE.BufferGeometry(), sn = new Float32Array(900 * 3);
    for (let i = 0; i < 900; i++) { sn[i * 3] = SEA.ox + rand(-SEA.W / 2, SEA.W / 2); sn[i * 3 + 1] = rand(0, SEA.H); sn[i * 3 + 2] = SEA.oz + rand(-SEA.D / 2, SEA.D / 2 - 40); }
    snowG.setAttribute('position', new THREE.BufferAttribute(sn, 3));
    this.snow = add(new THREE.Points(snowG, new THREE.PointsMaterial({ color: 0x9fc8c8, size: 0.16, transparent: true, opacity: 0.55, depthWrite: false })), 'sea');
    const bubG = new THREE.BufferGeometry(); this.bubP = new Float32Array(160 * 3); this.bubV = new Float32Array(160);
    bubG.setAttribute('position', new THREE.BufferAttribute(this.bubP, 3));
    this.bubbles = add(new THREE.Points(bubG, new THREE.PointsMaterial({ color: 0xdff8ff, size: 0.28, transparent: true, opacity: 0.8, depthWrite: false })), 'both');
    this.bubbles.frustumCulled = false; this.bubN = 0; this.bubEmit = null;
    // the hallway door (slides up), the card reader light, the keycard, the shutters, the vault door + wheel + its lights
    const db = new GeoBuilder();
    FN.rbox(db, -1.2, 0, -0.15, 1.2, 3.0, 0.15, 0.03, 0x7d848d);
    for (let k = 0; k < 6; k++) db.boxMM(-1.15 + k * 0.4, 0.15, -0.18, -0.95 + k * 0.4, 2.85, -0.15, k % 2 ? DARK : 0x7a7f86, F.METAL);
    this.door = add(new THREE.Mesh(db.build(), MAT.lite), 'bunk'); this.door.position.set(L.ox + DOOR.x, 0, L.oz + DOOR.z);
    this.doorCol = G.city.collider(L.ox + DOOR.x - 1.2, L.oz + DOOR.z - 0.3, L.ox + DOOR.x + 1.2, L.oz + DOOR.z + 0.3, 3.2, 'wall', -1);
    this.led = add(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 0.04), glowMat(RED)), 'bunk'); this.led.position.set(P.reader.x, P.reader.y, P.reader.z);
    const cb = new GeoBuilder(); cb.box(0, 0, 0, 0.34, 0.02, 0.22, 0xf2f2ee); cb.box(-0.06, 0.021, 0, 0.12, 0.005, 0.12, GOLD, F.METAL); cb.box(0.09, 0.021, 0.06, 0.1, 0.005, 0.03, RED, F.EMIT);
    this.card = add(new THREE.Mesh(cb.build(), MAT.lite), 'bunk'); this.card.position.set(L.ox + CARD.x, 0.87, L.oz + CARD.z); this.card.rotation.y = 0.4;
    const cardGlow = glowMat(0x3dff8b, { transparent: true, additive: true }); cardGlow.uniforms.uAlpha.value = 0.25;
    this.cardHalo = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 8), cardGlow); this.card.add(this.cardHalo);
    this.shutters = SHUT.map((s) => {
      const sb = new GeoBuilder(), w = s.w;
      if (s.axis === 'x') { sb.boxMM(-w / 2, 0, -0.18, w / 2, 3.4, 0.18, 0x4a4f56, F.METAL); for (let k = 0; k < 7; k++) sb.boxMM(-w / 2 + 0.05, 0.2 + k * 0.45, -0.21, w / 2 - 0.05, 0.3 + k * 0.45, -0.18, k % 2 ? YEL : DARK); }
      else { sb.boxMM(-0.18, 0, -w / 2, 0.18, 3.4, w / 2, 0x4a4f56, F.METAL); for (let k = 0; k < 7; k++) sb.boxMM(-0.21, 0.2 + k * 0.45, -w / 2 + 0.05, -0.18, 0.3 + k * 0.45, w / 2 - 0.05, k % 2 ? YEL : DARK); }
      const m = add(new THREE.Mesh(sb.build(), MAT.lite), 'bunk'); m.position.set(L.ox + s.x, 3.45, L.oz + s.z);
      const col = s.axis === 'x' ? G.city.collider(L.ox + s.x - w / 2, L.oz + s.z - 0.3, L.ox + s.x + w / 2, L.oz + s.z + 0.3, 3.4, 'wall', -1) : G.city.collider(L.ox + s.x - 0.3, L.oz + s.z - w / 2, L.ox + s.x + 0.3, L.oz + s.z + w / 2, 3.4, 'wall', -1);
      col.on = false;
      return { m, col };
    });
    const vb = new GeoBuilder(), R = VAULT.R;
    vb.push(new THREE.Matrix4().makeTranslation(-R, 0, 0).multiply(new THREE.Matrix4().makeRotationY(Math.PI))); K.roundVault(vb, R * 0.96); vb.pop(); FN.rbox(vb, -0.2, -1.2, -0.2, 0.2, 1.2, 0.5, 0.06, 0x7d848d);
    this.vdoor = add(new THREE.Group(), 'bunk'); this.vdoor.position.set(L.ox + VAULT.x + R, VAULT.y, L.oz + VAULT.z);
    this.vdoor.add(new THREE.Mesh(vb.build(), MAT.lite));
    const wb = new GeoBuilder();
    K.ringZ(wb, 0, 0, 0.02, 0.1, 1.0, 1.1, GOLD, F.METAL, 40); wb.cyl(0, 0, -0.06, 0.24, 0.26, 24, GOLD, F.METAL, 'z'); for (let k = 0; k < 6; k++) { wb.push(new THREE.Matrix4().makeRotationZ(k * Math.PI / 3)); wb.cyl(0, 0.2, 0.06, 0.045, 0.85, 10, GOLD, F.METAL, 'y'); wb.pop(); }
    this.wheel = new THREE.Mesh(wb.build(), MAT.lite); this.wheel.position.set(-R, 0, -0.95); this.vdoor.add(this.wheel);
    this.vaultCol = G.city.collider(L.ox - R - 0.1, L.oz + VAULT.z - 0.5, L.ox + R + 0.1, L.oz + VAULT.z + 0.5, L.H, 'vault', -1);
    this.vlights = []; for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2 + Math.PI / 2; const m = add(new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), glowMat(RED)), 'bunk'); m.position.set(L.ox + Math.cos(a) * (R + 0.75), VAULT.y + Math.sin(a) * (R + 0.75), L.oz + VAULT.z - 0.7); this.vlights.push(m); }
    const vg = glowMat(0xffc860, { transparent: true, additive: true }); vg.uniforms.uAlpha.value = 0.0;
    this.vaultGlow = add(new THREE.Mesh(new THREE.PlaneGeometry(19, 6), vg), 'bunk'); this.vaultGlow.position.set(L.ox, 3.0, L.oz + 70.8); this.vaultGlow.rotation.y = Math.PI;
    this.lootM = LOOT.map((t) => { const m = add(lootMesh(t.kind), 'bunk'); m.position.set(L.ox + t.x, 0, L.oz + t.z); return m; });
    // the alarm strobes: red lamps on the walls of the antechamber + pen
    this.strobes = [[-22.6, 46], [17.6, 40], [-22.6, -50], [22.6, -50], [12, -20.9], [-12, 33.6]].map(([x, z]) => { const m = add(new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), glowMat(RED)), 'bunk'); m.position.set(L.ox + x, 3.8, L.oz + z); return m; });
  }
  show(where) {
    this.ensure();
    this.bk.mesh.visible = where === 'bunk'; this.sea.mesh.visible = where === 'sea';
    for (const m of this.parts) m.visible = !!where && (m.userData.where === where || m.userData.where === 'both');
    this.where = where;
    this.tint.classList.toggle('on', where === 'sea');
    if (G.R) G.R.fogOverride = where === 'sea' ? (this.seaFog || (this.seaFog = new THREE.Color(0x072a33))) : null; // deep water, not the sky
  }
  resetProps() {
    if (!this.bk) return;
    const L = BUNK;
    this.door.position.y = 0; this.doorCol.on = true;
    this.led.material.uniforms.uCol.value.set(RED);
    this.card.visible = true; this.card.scale.setScalar(1);
    for (const s of this.shutters) { s.m.position.y = 3.45; s.col.on = false; }
    this.vdoor.rotation.y = 0; this.wheel.rotation.z = 0; this.vaultCol.on = true;
    this.vaultGlow.material.uniforms.uAlpha.value = 0;
    for (const m of this.vlights) m.material.uniforms.uCol.value.set(RED);
    this.lootM.forEach((m) => { m.visible = true; m.scale.setScalar(1); });
    for (const m of this.igate) m.position.x = L.ox + IGATE.x;
    for (const m of this.ogate) m.position.x = this.sea.pts.gate.x;
    this.lockRing.rotation.z = 0;
    for (const m of this.gateLights) m.material.uniforms.uCol.value.set(RED);
    this.sub.position.set(L.ox + SUB_AT.x, SUB_AT.y, L.oz + SUB_AT.z); this.sub.rotation.set(0, 0, 0); this.subLid.rotation.x = 0;
    this.subLight.visible = false;
  }
  zone() {
    const pc = G.player.char, z = pc.z - BUNK.oz;
    if (!this.run || G.player.interior !== this.bk) return null;
    return z < -21 ? 'pen' : z < ANTE.z0 ? 'hall' : z < ANTE.z1 + 0.3 ? 'ante' : 'vault';
  }

  // ---------------------------------------------------------------- the planning table
  openPlan() {
    const left = this.coolLeft();
    if (this.run) return;
    if (G.missions.active) { G.ui.toast('Finish or abandon your current job first'); return; }
    if (left > 0) { G.ui.toast(`🗼 Tores is still on alert (Ironveil is guarding the tower). Try again in ${fmtT(left)}.`, 4200); return; }
    const first = !(G.save.data.bunkerRaids > 0), net = !!(G.net && G.net.connected), others = net ? G.net.remoteList().length : 0;
    if (!net && this.crew === 'online') this.crew = 'solo';
    const crew = this.crew || 'solo';
    const opt = (v, label, sub, dis) => `<button class="pick-o${crew === v ? ' on' : ''}" data-c="${v}" ${dis ? 'disabled' : ''}><b>${label}</b><small>${sub}</small></button>`;
    G.ui.dialog(`<h2>🗼 The Billionaire Bunker Raid</h2><p class="muted">Rian Tores built a bunker far under Tores Tower, with a secret sea gate for his own submarine. We go in the same way. Pixel hacks the gate, you find a keycard, follow the signs, and cover Pixel while he opens the vault. Then get everything back to the Moray.</p>
      <div class="dealer"><div class="vcard"><div class="vhead"><b>Up to ${fmtMoney(LOOT.length * PAY_EACH)}${crew === 'online' ? ' each' : ''}</b><span class="etier">${crew === 'online' ? 'Online crew · up to 4' : 'Solo · with Pixel'}</span></div><div class="stats">🌊 In and out by the Moray<br>⏱️ Once every 20 minutes. Afterwards, Ironveil guards the tower${first ? '<br>⭐ First time' : ''}</div></div></div>
      <div class="pick-s">Crew</div><div class="pick-g">
        ${opt('solo', '🙋 Solo', 'Just you, with Pixel on the laptop.')}
        ${opt('online', '🌐 Online crew', net ? `Up to 4: opens a lobby, invite anyone in your session (${others} online). They come aboard the Moray; 3 team lives; everyone gets the whole take.` : 'Host or join a game first (Phone → Online).', !net)}</div>
      <div class="row"><button class="primary" id="bq">🤫 Stealthy</button><button class="primary" id="bl">🔫 Loud</button><button data-close>Not now</button></div>`, (root) => {
      root.querySelectorAll('[data-c]').forEach((b) => b.addEventListener('click', () => { this.crew = b.dataset.c; this.openPlan(); }));
      const go = (loud) => {
        G.ui.closeDialog();
        if (this.crew === 'online' && G.net && G.net.connected && G.heists) G.heists.hostLobby(G.heists.whById('moray'), { kind: 'bunker', approach: loud ? 'loud' : 'stealth', crew: 'online' });
        else this.start(loud);
      };
      root.querySelector('#bq').addEventListener('click', () => go(false));
      root.querySelector('#bl').addEventListener('click', () => go(true));
    }, true);
  }
  lobbyInfo(plan) {
    const loud = plan.approach === 'loud';
    return { title: 'The Billionaire Bunker Raid', sub: `${loud ? 'Loud' : 'Stealthy'} · aboard the Moray`, target: "Rian Tores's vault, under Tores Tower",
      approach: loud ? 'Loud: rifles from the arms locker, straight through his guards' : 'Stealthy: vision, takedowns from behind, the keycard',
      take: `Up to ${fmtMoney(LOOT.length * PAY_EACH)} each`, theme: { board: 0x2a0a10, line: 0xff3040, title: 'Bunker Raid' } };
  }
  // ---------------------------------------------------------------- online crews: everyone's copy of the bunker, kept in step
  me() { return G.net && G.net.connected ? G.net.myId : 'me'; }
  send(k, extra) {
    const r = this.run;
    if (!r || !r.mates.length || !G.net || !G.net.connected) return;
    for (const id of r.mates) G.net.send(Object.assign({ t: 'heist', to: id, ev: 'bunk', k, lead: r.lead, name: G.save.data.name || 'Your crew' }, extra || {}));
  }
  onNet(m) {
    const r = this.run, who = m.name || 'Your crew';
    if (!r || m.lead !== r.lead) return;
    switch (m.k) {
      case 'alarm': this.alarm(m.why ? `${who}: ${m.why}` : `${who} got spotted`, true); break;
      case 'card': this.takeCard(true, who); break;
      case 'door': this.openDoor(who); break;
      case 'kill': { const i = m.i | 0; if (i >= r.baseN && r.baseN) break; r.killed.add(i); const g = r.guards[i]; if (g && !g.char.dead) { g.synced = true; g.gone = true; g.char.health = 0; g.char.die(null, 'fist'); } break; }
      case 'hack': if (!r.hackGo && r.stage !== 'hack' && !r.sealed) { r.hackGo = true; G.ui.toast(`💻 ${who} got Pixel to the vault door: he's hacking it. Get to the antechamber!`, 4200); } break;
      case 'hackp': if (typeof m.v === 'number' && r.stage === 'hack' && !r.sealed) r.hack = Math.max(r.hack, Math.min(0.985, m.v)); break;
      case 'seal': if (!r.sealed) { r.hackGo = true; r.hack = 1; this.seal(true); } break;
      case 'loot': this.take(m.i | 0, who); break;
      case 'life': if (typeof m.lives === 'number' && m.lives < r.lives) { r.lives = Math.max(0, m.lives | 0); G.ui.toast(`💀 ${who} went down · ${r.lives} team ${r.lives === 1 ? 'life' : 'lives'} left`, 3500); } break;
      case 'done': G.ui.toast(`🌊 ${who} made it back to the Moray`, 3500); break;
      case 'out': G.ui.toast(`🗼 ${who} is out of the raid${m.why ? ` (${String(m.why).replace(/\.$/, '')})` : ''}`, 4000); r.mates = r.mates.filter((id) => id !== m.from); break;
      case 'fail':
        if (!(m.from === r.lead || m.team)) break;
        if (G.missions.active && G.missions.active.def === r.def) G.missions.fail(m.team ? 'The crew is out of lives.' : `${who} called it off.`);
        else { G.ui.toast(m.team ? '🗼 The crew is out of lives' : `🗼 ${who} called it off`, 3500); r.cancel = true; if (G.cutscene.active) G.cutscene.skip(); this.end(false); }
        break;
    }
  }
  // a crew member comes aboard the host's Moray (from wherever they were) for the briefing
  aboard() {
    const M = G.moray, P = G.player, pc = P.char;
    if (!M || M.inside()) return;
    if (G.ride && G.ride.active) G.ride.drop();
    if (pc.vehicle) P.exitVehicle(false);
    P.activity = null; P.aiming = false;
    P.leaveInteriors();
    M.show(1); P.interior = M.d1;
    const T = M.d1.pts.table;
    P.spawnAt(T.x - 0.4, T.z + 1.9, Math.PI);
    G.ui.fade();
  }
  start(loud, plan, asMember) {
    G.police.clear();
    if (this.run) return;
    if (G.missions.active) { G.ui.toast('Finish or abandon your current job first'); return; }
    const me = this.me(), online = !!(plan && plan.crew === 'online' && G.net && G.net.connected);
    this.ensure(); this.resetProps();
    const r = this.run = { loud, alarm: false, sus: 0, seenT: 9, susWhy: '', guards: [], card: false, door: false, hack: 0, wave: 0, waveT: 0, waveLeft: 0, sealed: false, vault: false, loot: new Set(), take: 0, lives: online ? 3 : 2, maxLives: online ? 3 : 2, stage: 'brief', escaped: false, t: 0, reinfT: 35, pixel: null, cancel: false,
      online, member: !!asMember, lead: asMember ? asMember.leader : me, mates: online ? (plan.mates || []).filter((id) => id !== me) : [], baseN: 0, killed: new Set(), hackGo: false, syncT: 0 };
    // (crews see each other in their bunker; nobody else's raid shows up in yours)
    for (const lv of [this.bk, this.sea]) lv.netKey = `${lv.id}:${r.lead}`;
    if (asMember) this.aboard();
    r.def = this.makeDef();
    if (loud) this.gear();
    if (G.player.equip) G.player.equip(loud ? 'rifle' : 'fist');
    G.ui.bigText('BUNKER RAID', '#ff3040', `The Billionaire Bunker Raid · ${loud ? 'Loud' : 'Stealthy'}`);
    if (G.moray) G.moray.syncNpcs(G.moray.deck); // Pixel's off his desk: he's coming
    this.briefing(() => { if (this.run !== r || r.cancel) return; this.dive(() => { if (this.run !== r || r.cancel) return; this.arrive(); }); });
  }
  gear() {
    const inv = G.save.data.inv;
    for (const [id, m, rs] of [['rifle', 30, 270], ['pistol', 12, 48]]) { inv.weapons[id] = inv.weapons[id] || { mag: m, reserve: 0 }; inv.weapons[id].reserve += rs; inv.weapons[id].mag = m; }
    inv.armor = (inv.armor || 0) + 1; G.player.char.armor = 100;
    bus.emit('invChanged'); bus.emit('sound', 'reload'); G.save.dirty();
    G.ui.toast('🪖 Ruiz opened the arms locker: a rifle, ammo and a vest.', 4000);
  }
  makeDef() {
    const r = this.run, self = this;
    const steps = [
      { type: 'custom', text: r.loud ? 'Find the keycard: the security booth on the dock' : 'Find the keycard in the security booth on the dock. Stay out of sight', noMarker: true, update: () => r.card },
      { type: 'custom', text: 'Swipe the keycard at the hallway door', noMarker: true, update: () => r.door },
      { type: 'custom', text: 'Follow the signs to the vault', noMarker: true, update: () => { const z = self.zone(); return z === 'ante' || z === 'vault' || r.hackGo; } },
      { type: 'custom', text: 'Protect Pixel while he hacks the vault', noMarker: true, onStart: () => self.hackStart(), update: (a, dt) => self.hackUpdate(dt) },
      { type: 'custom', text: 'Grab the loot', noMarker: true, update: () => self.lootUpdate() },
      { type: 'custom', text: 'Get back to the Moray (the sub pen)', noMarker: true, onStart: () => self.escapeStart(), update: () => r.escaped },
    ];
    return { id: 'bunkerraid', contact: 'pixel', title: 'The Billionaire Bunker Raid', pay: 0, desc: "Rian Tores's bunker under Tores Tower.", intro: '', outro: '', payout: () => self.payout(), steps };
  }

  // ---------------------------------------------------------------- cutscenes: the briefing, the dive, the gate, the pen
  briefing(done) {
    const CS = G.cutscene, M = G.moray, self = this, r = this.run;
    if (CS.active || !M || !M.d1) { done(); return; }
    const T = M.d1.pts.table, mats = M.holoMats;
    const pulse = (m) => { let t = 0; CS.tasks.push((dt) => { t += dt; m.uniforms.uAlpha.value = 0.5 + Math.abs(Math.sin(t * 5)) * 0.5; if (t > 3.6 || dt > 50) { m.uniforms.uAlpha.value = 0.45; return true; } return false; }); };
    CS.play('bunkerBrief', function* () {
      const px = CS.spawnChar(PIXEL, T.x + 1.9, T.z + 2.4, Math.PI + 0.6, PIXEL_LOOK); px.y = 0;
      const pc = G.player.char;
      pc.x = T.x - 0.4; pc.z = T.z + 1.9; pc.yaw = Math.PI;
      yield CS.walkTo(px, T.x + 1.4, T.z + 1.5, 1.4);
      px.yaw = Math.PI + 0.7; px.pose.activity = 'talk';
      // wide from the corner, easing in; then round the table behind Pixel's shoulder
      yield dolly(CS, [T.x - 3.6, 2.55, T.z + 4.4, T.x, 1.35, T.z], [T.x - 2.8, 2.35, T.z + 3.5, T.x, 1.45, T.z], 2.6);
      CS.say('Pixel', 'Rian Tores. Real estate, crypto, two islands, one personality. Last year he dug a bunker under his tower. Way under.');
      pulse(mats.tower);
      yield dolly(CS, [T.x - 2.8, 2.35, T.z + 3.5, T.x, 1.45, T.z], [T.x + 3.1, 2.3, T.z + 3.0, T.x - 0.2, 1.5, T.z], 4.4);
      CS.say('Pixel', "And because he's Rian Tores, it has its own sea gate, so he can come and go in his own submarine. Nobody watches that door. We have a submarine.");
      pulse(mats.tunnel);
      yield 4.6;
      // down into the model: the dock, then the vault
      CS.cut(T.x + 1.6, 2.0, T.z - 2.5, T.x + 0.2, 1.25, T.z + 0.1);
      CS.glide(T.x + 1.1, 1.8, T.z - 1.9, T.x + 0.25, 1.2, T.z + 0.2, 0.5);
      CS.say('Pixel', r.loud ? 'His guards park their keycards in the security booth on the dock. Grab one, and shoot anybody who asks you why.' : 'Guards on the dock, and a keycard in the security booth. Nobody sees you, nobody gets hurt. Well. Hurt less.');
      pulse(mats.bunker);
      yield 4.6;
      CS.cut(T.x - 1.4, 1.95, T.z - 2.2, T.x + 0.3, 1.2, T.z + 0.4);
      CS.glide(T.x - 0.9, 1.8, T.z - 1.8, T.x + 0.35, 1.2, T.z + 0.45, 0.5);
      CS.say('Pixel', "Then the hallway to his vault. I'll come up behind you and hack it. It takes time and it's LOUD. They'll send everybody. Keep them off me.");
      pulse(mats.vault);
      yield 4.6;
      // the two of you, from across the table, past the hologram
      CS.cut(T.x + 2.1, 1.85, T.z - 2.6, T.x + 0.5, 1.5, T.z + 1.7);
      CS.glide(T.x + 1.9, 1.8, T.z - 2.3, T.x + 0.5, 1.5, T.z + 1.7, 0.4);
      CS.say('Pixel', 'Three million dollars, give or take a Picasso. Ruiz! Take us down.');
      px.pose.activity = 'celebrate';
      yield 2.6;
      G.ui.black(true); yield 0.5;
    }, () => { G.ui.black(false); CS.say(null); done(); });
  }
  // the bridge, the viewport going dark; then 40 m down: the sea gate opens for us; the tunnel
  dive(done) {
    const CS = G.cutscene, M = G.moray, self = this, Lp = this.sea.pts.gate, S = this.sub, P = G.player, pc = P.char;
    if (CS.active) { done(); return; }
    CS.play('bunkerDive', function* () {
      const V = M.d1.pts.view;
      M.show(1);
      // the bridge: Ruiz at the helm, you and Pixel either side of him, the sea going dark in the viewport
      pc.x = V.x - 2.1; pc.z = V.z - 4.9; pc.y = 0; pc.yaw = 0.15; pc.hidden = false; pc.pose.activity = null;
      const px = CS.spawnChar(PIXEL, V.x + 2.2, V.z - 3.5, -0.35, PIXEL_LOOK); px.y = 0;
      CS.cut(V.x + 2.7, 2.35, V.z - 7.4, V.x - 0.3, 1.5, V.z);
      G.ui.black(false);
      CS.glide(V.x + 1.9, 2.15, V.z - 5.9, V.x - 0.3, 1.55, V.z, 0.3);
      CS.say('Captain Ruiz', 'Diving. Make your depth forty metres.');
      bus.emit('sound', 'drop'); CS.shake(0.015, 5);
      yield tween(CS, 0, 1, 5.2, (v) => { M.view.material.uniforms.uDepth.value = v; });
      CS.say('Captain Ruiz', "Tores's gate is two miles out under the bay. Sit down. Touch nothing. That means you, Pixel.");
      yield 2.8;
      G.ui.black(true); yield 0.6;
      // ---- 40 m down
      M.hide(); M.view.material.uniforms.uDepth.value = 0;
      self.show('sea');
      P.interior = self.sea; pc.hidden = true; pc.x = SEA.ox; pc.z = SEA.oz - 120; pc.y = 0;
      S.position.set(SEA.ox - 4, 14, SEA.oz - 140); S.rotation.set(0, 0, 0); self.subLight.visible = true;
      self.bubEmit = { obj: S, back: -25, rate: 30 };
      CS.cut(SEA.ox + 16, 3, SEA.oz - 60, S.position.x, S.position.y, S.position.z);
      G.ui.black(false);
      CS.say(null);
      const run = tween(CS, 0, 1, 15, (k) => { S.position.z = SEA.oz - 140 + 210 * k; S.position.x = SEA.ox - 4 + 4 * k; S.rotation.z = Math.sin(k * 6) * 0.03; }, (k) => k < 0.85 ? k / 0.85 * 0.92 : 0.92 + (1 - Math.pow(1 - (k - 0.85) / 0.15, 2)) * 0.08);
      // (the pan: the camera stays put on the seabed and turns to watch her go by)
      CS.tasks.push((dt) => { if (dt > 50 || S.position.z > SEA.oz - 50) return true; CS.cam.tPos.set(SEA.ox + 16, 3, SEA.oz - 60); CS.cam.tLook.copy(S.position); CS.cam.lerp = 99; return false; });
      yield () => S.position.z > SEA.oz - 50;
      follow(CS, { position: S.position }, [7, 6, -26], [0, 2, 40], () => S.position.z > SEA.oz + 50, 3);
      CS.say('Pixel (radio)', "There it is. Tores's front door. Well. His back door. His sea door.");
      yield () => S.position.z > SEA.oz + 50;
      // ---- the gate: close up
      CS.cut(Lp.x - 13, Lp.y - 4, Lp.z - 22, Lp.x, Lp.y, Lp.z);
      CS.glide(Lp.x - 9, Lp.y - 2, Lp.z - 17, Lp.x, Lp.y, Lp.z, 0.25);
      yield run;
      self.bubEmit = null;
      CS.say('Pixel (radio)', 'Give me a second… his password is his own birthday. Billionaires.');
      for (let k = 0; k < 8; k++) { const m = self.gateLights[k]; setTimeout(() => { if (m) m.material.uniforms.uCol.value.set(0xffb020); }, k * 180); }
      yield 1.8;
      for (let k = 0; k < 8; k++) { const m = self.gateLights[k]; setTimeout(() => { if (m) m.material.uniforms.uCol.value.set(0x3dff8b); }, k * 120); }
      bus.emit('sound', 'ping');
      yield 1.0;
      bus.emit('sound', 'vault');
      yield tween(CS, 0, Math.PI / 4, 1.3, (a) => { self.lockRing.rotation.z = a; });
      CS.shake(0.18, 0.7);
      self.burst(Lp.x, Lp.y, Lp.z - 1, Lp.R, 60);
      CS.cut(Lp.x + 4, Lp.y - 6, Lp.z - 30, Lp.x, Lp.y + 1, Lp.z);
      CS.glide(Lp.x + 2, Lp.y - 3, Lp.z - 26, Lp.x, Lp.y + 1, Lp.z, 0.3);
      bus.emit('sound', 'elevator');
      yield tween(CS, 0, Lp.R * 1.15, 3.6, (o) => { for (const m of self.ogate) m.position.x = Lp.x + m.userData.s * o; });
      CS.say('Pixel (radio)', "We're in. Welcome to Tores's garage.");
      // ---- into the tunnel, the camera tucked in behind her
      const inT = tween(CS, Lp.z - 40, Lp.z + 36, 7, (z) => { S.position.z = z; S.position.x = Lp.x; S.position.y = Lp.y - 1; }, (k) => k * k);
      self.bubEmit = { obj: S, back: -25, rate: 40 };
      follow(CS, { position: S.position }, [0, 5.5, -34], [0, 1, 20], () => false, 4);
      yield 5.2;
      G.ui.black(true); yield 0.8;
      void inT;
    }, () => {
      self.bubEmit = null; CS.say(null); G.ui.black(false);
      M.view.material.uniforms.uDepth.value = 0;
      done();
    });
  }
  // the inner gate opens, the Moray noses into Tores's pen; out of the hatch, across the plank
  arrive() {
    const CS = G.cutscene, self = this, P = G.player, pc = P.char, L = BUNK, S = this.sub, r = this.run;
    if (G.moray) G.moray.hide();
    this.show('bunk');
    P.interior = this.bk;
    if (G.port) { G.port.away = true; G.port.sub.visible = false; }
    this.spawnGuards();
    const gx = L.ox + IGATE.x, gz = L.oz + IGATE.z, sx = L.ox + SUB_AT.x, sz = L.oz + SUB_AT.z, hx = sx, hz = sz + HATCH_Z;
    CS.play('bunkerArrive', function* () {
      pc.hidden = true; pc.x = L.ox + 4; pc.z = L.oz - 40; pc.y = 0;
      S.position.set(gx, SUB_AT.y - 0.4, gz - 30); S.rotation.set(0, 0, 0); self.subLight.visible = true; self.subLid.rotation.x = 0;
      CS.cut(L.ox + 3, 3.4, L.oz - 52, gx, 0.5, gz);
      G.ui.black(false);
      CS.glide(L.ox + 1, 3.0, L.oz - 56, gx, 0.2, gz, 0.3);
      bus.emit('sound', 'elevator');
      yield tween(CS, 0, IGATE.R * 1.1, 2.6, (o) => { for (const m of self.igate) m.position.x = gx + m.userData.s * o; });
      self.bubEmit = { obj: S, back: -25, rate: 50, surface: SUB_AT.y };
      const sail = tween(CS, gz - 30, sz, 7.5, (z) => { S.position.z = z; S.position.y = SUB_AT.y - 0.4 + 0.4 * Math.min(1, (z - gz + 30) / 30); S.rotation.z = Math.sin(z * 0.4) * 0.01; }, (k) => 1 - Math.pow(1 - k, 2.4));
      CS.say('Pixel (radio)', 'Tores parks right there. We park right here. Nobody screams. Good start.');
      // she noses out of the tunnel towards us, then the camera rides along above the dock railing
      CS.tasks.push((dt) => { if (dt > 50 || S.position.z > gz + 5) return true; CS.cam.tLook.set(S.position.x, S.position.y + 1, S.position.z + 4); return false; });
      yield () => S.position.z > gz + 5;
      follow(CS, { position: S.position }, [10, 5.6, 9], [0, 0.6, 2], () => S.position.z > sz - 2, 1.2);
      yield sail;
      self.bubEmit = null; S.rotation.z = 0;
      CS.shake(0.04, 0.4); bus.emit('sound', 'door');
      yield tween(CS, IGATE.R * 1.1, 0, 2.4, (o) => { for (const m of self.igate) m.position.x = gx + m.userData.s * o; });
      // out of the hatch, onto the plank, onto the dock
      CS.cut(hx + 4.2, 2.6, hz + 3.6, hx, 1.2, hz);
      yield swingLid(CS, self.subLid, true);
      pc.hidden = false; P.equip && P.equip(r.loud ? 'rifle' : 'fist');
      yield* climb(CS, pc, hx, hz, Math.PI / 2, SUB_AT.y + DECK_Y - 1.9, SUB_AT.y + DECK_Y, 1.3);
      CS.glide(L.ox + DOCK_EDGE + 3.5, 2.2, hz + 3.5, hx, 1.0, hz, 1.2);
      yield* stroll(CS, pc, hx + 1.2, hz, SUB_AT.y + DECK_Y, 1.8);
      yield* stroll(CS, pc, L.ox + DOCK_EDGE + 1.6, L.oz + PLANK_Z, 0, 2.2);
      if (r.loud) { CS.say('Tores security', 'WHO THE HELL IS THAT?!'); yield 1.4; }
      else { CS.say('Pixel (radio)', "I'll wait in the sub. Find that keycard. Don't let anybody see you."); yield 2.4; }
    }, () => {
      self.bubEmit = null; CS.say(null); G.ui.black(false);
      S.position.set(sx, SUB_AT.y, sz); S.rotation.set(0, 0, 0); self.subLid.rotation.x = 0; self.subLight.visible = false;
      for (const m of self.igate) m.position.x = gx;
      pc.hidden = false; pc.pose.activity = null;
      P.interior = self.bk;
      P.spawnAt(self.bk.pts.spawnDock.x, self.bk.pts.spawnDock.z, Math.PI / 2);
      if (self.run !== r) return;
      r.stage = 'pen';
      if (!G.missions.start(r.def, { noCall: true })) { self.end(false); return; }
      if (r.loud) self.alarm('Loud: they know you\'re here');
      else G.ui.toast('🤫 Stay out of their sight. Takedowns from behind. Gunshots set off the alarm.', 4200);
    });
  }
  burst(x, y, z, R, n) { for (let i = 0; i < n; i++) { const a = rand(0, Math.PI * 2), rr = rand(0, R); this.addBubble(x + (i % 2 ? 0.2 : -0.2) * rand(0, 1), y + Math.sin(a) * rr, z + rand(-0.5, 0.5), rand(1.5, 4)); } }
  addBubble(x, y, z, v) { const i = this.bubN++ % 160; this.bubP[i * 3] = x; this.bubP[i * 3 + 1] = y; this.bubP[i * 3 + 2] = z; this.bubV[i] = v; }

  // ---------------------------------------------------------------- guards, stealth
  addGuard(spec, x, z, yaw) {
    const r = this.run, L = BUNK;
    const c = new Character(GUARD, L.ox + x, L.oz + z, yaw || 0);
    Object.assign(c, SUIT, { hostile: true, mission: true, keep: true, noCash: false, noCrime: true, gun: spec.gun || (Math.random() < 0.5 ? 'smg' : 'pistol'), bunker: true });
    c.health = spec.hp || 90; c.armor = spec.rush ? 25 : 10; c.y = 0;
    const sp = Object.assign({}, spec);
    if (sp.post) sp.post = [L.ox + sp.post[0], L.oz + sp.post[1], sp.post[2]];
    if (sp.path) sp.path = sp.path.map(([px, pz]) => [L.ox + px, L.oz + pz]);
    c.brain = new TBrain(this, c, sp);
    G.npc.add(c);
    r.guards.push(c.brain);
    return c.brain;
  }
  spawnGuards() {
    // (a patrol starts out facing its next waypoint)
    for (const g of PEN_GUARDS.concat(HALL_GUARDS)) { const at = g.post || g.path[0], nx = g.path && g.path[1]; this.addGuard(g, at[0], at[1], g.post ? g.post[2] : Math.atan2(nx[0] - at[0], nx[1] - at[1])); }
    const r = this.run;
    r.baseN = r.guards.length;
    // the crew got here first: whoever they took out is already gone
    for (const i of r.killed) { const g = r.guards[i]; if (g) { g.synced = true; g.gone = true; g.char.health = 0; g.char.dead = true; G.npc.remove(g.char); } }
  }
  perceive(g, dt) {
    const c = g.char, r = this.run, P = G.player, pc = P.char;
    if (P.state !== 'alive' || pc.hidden || r.stage === 'brief') { g.sees = false; return; }
    g.seeT -= dt;
    if (g.seeT <= 0) {
      g.seeT = 0.25;
      const dx = pc.x - c.x, dz = pc.z - c.z, d = Math.hypot(dx, dz);
      let see = false;
      if (d < 20) { const ang = Math.abs(angDiff(Math.atan2(dx, dz), c.yaw)); if (ang < 0.9 || d < 2.0) see = los(c.x, c.y + 1.55, c.z, pc.x, pc.y + 1.2, pc.z); }
      g.sees = see; g.d = d; g.range = 20;
      g.bodyT -= 0.25;
      if (g.bodyT <= 0) {
        g.bodyT = 1;
        for (const o of r.guards) {
          if (o === g || !o.char.dead || o.gone) continue;
          const bx = o.char.x - c.x, bz = o.char.z - c.z, bd = Math.hypot(bx, bz);
          if (bd < 12 && Math.abs(angDiff(Math.atan2(bx, bz), c.yaw)) < 0.9 && los(c.x, c.y + 1.55, c.z, o.char.x, o.char.y + 0.3, o.char.z)) { G.ui.speech(c, 'Man down! MAN DOWN!'); this.alarm('They found a body'); return; }
        }
      }
    }
    if (!g.sees) return;
    let rate = Math.max(0.35, 1.35 - g.d / g.range);
    if (pc.weapon && pc.weapon !== 'fist' && (G.player.aiming || pc.pose.aim)) rate *= 2;
    this.raise(rate * dt, g, 'A guard can see you');
  }
  raise(amount, g, why) {
    const r = this.run;
    if (!r || r.alarm) return;
    r.sus = Math.min(1, r.sus + amount); r.seenT = 0; r.susWhy = why || r.susWhy;
    if (g && !g.warned && r.sus > 0.35) { g.warned = true; G.ui.speech(g.char, pick(["Hey… who's there?", 'Hello? This is a private level.', 'You! Stop right there.', 'Who let you down here?'])); }
    if (r.sus >= 1) this.alarm('Spotted by a guard');
  }
  alarm(why, fromNet) {
    const r = this.run;
    if (!r || r.alarm) return;
    r.alarm = true; r.sus = 1; r.alarmWhy = why;
    if (!fromNet) this.send('alarm', { why });
    bus.emit('sound', 'wanted');
    G.ui.bigText('ALARM', '#ff3b3b', why || "They know you're here");
    if (!r.loud) setTimeout(() => { if (this.run === r && !G.facetime.active) G.ui.toast('💻 Pixel: "Okay, so, that\'s the alarm. Plan B: everything, but faster."', 4200); }, 1200);
  }
  onShot(shooter) {
    const r = this.run, wid = G.player.equipped;
    if (!r || r.alarm || shooter !== G.player.char || G.player.interior !== this.bk) return;
    if (!wid || wid === 'fist' || wid === 'knife' || wid === 'bat') return;
    this.alarm('Gunshots!');
  }
  takedownPrompt() {
    const r = this.run, pc = G.player.char;
    if (pc.vehicle || r.alarm) return false;
    for (const g of r.guards) {
      const c = g.char;
      if (c.dead || g.spec.rush) continue;
      if (dist(pc.x, pc.z, c.x, c.z) > 1.8) continue;
      if (Math.abs(angDiff(Math.atan2(pc.x - c.x, pc.z - c.z), c.yaw)) < 1.9) continue;
      G.places.setPrompt('🤫 Takedown', () => this.takedown(g));
      return true;
    }
    return false;
  }
  takedown(g) {
    const c = g.char, pc = G.player.char;
    if (c.dead) return;
    pc.yaw = Math.atan2(c.x - pc.x, c.z - pc.z);
    pc.pose.punch = 0.01;
    c.lastDir = [Math.sin(pc.yaw) * 0.4, Math.cos(pc.yaw) * 0.4];
    c.health = 0; c.die(pc, 'fist');
    bus.emit('sound', 'punch', c.x, c.z);
  }
  reinforce() {
    const r = this.run;
    if (r.guards.filter((g) => !g.char.dead).length >= 9) return;
    const at = r.door ? [[0, 2.5], [2, 2.5]] : [[17, -24], [18, -26]];
    for (const [x, z] of at) this.addGuard({ rush: false }, x, z, Math.PI);
    G.ui.toast('🚪 More of Tores\'s security', 2200);
  }

  // ---------------------------------------------------------------- the keycard + the door
  hold(dt, key, secs, text, doneFn, act) {
    const r = this.run, held = G.input.held.use, pc = G.player.char;
    if (r.holdKey !== key) { r.holdKey = key; r.hold = 0; }
    r.holding = held;
    if (held) { r.hold += dt; if (act) pc.pose.activity = act; } else { r.hold = 0; if (pc.pose.activity === act) pc.pose.activity = null; }
    G.places.setPrompt(held ? `${text}… ${Math.min(100, Math.round(r.hold / secs * 100))}%` : `Hold E: ${text.toLowerCase()}`, null);
    if (r.hold >= secs) { r.hold = 0; r.holdKey = null; if (act) pc.pose.activity = null; doneFn(); }
  }
  takeCard(fromNet, who) {
    const r = this.run;
    if (!r || r.card) return;
    r.card = true;
    bus.emit('sound', 'ping');
    if (fromNet) G.ui.toast(`🪪 ${who} found the keycard. The hallway door is at the north end of the dock.`, 3800);
    else { G.ui.toast('🪪 Got the keycard. The hallway door is at the north end of the dock.', 3800); this.send('card'); }
    let t = 0; const c = this.card;
    const tick = () => { t += 0.016; c.scale.setScalar(Math.max(0, 1 - t * 4)); c.position.y = 0.87 + t * 1.5; if (t < 0.25) requestAnimationFrame(tick); else c.visible = false; };
    tick();
    if (typeof requestAnimationFrame !== 'function') c.visible = false;
  }
  swipe() {
    const r = this.run, CS = G.cutscene, pc = G.player.char, self = this, L = BUNK, P = this.bk.pts;
    if (!r || r.door || CS.active) return;
    CS.play('bunkerSwipe', function* () {
      // over the right shoulder: up to the reader, card out, swipe
      CS.cut(L.ox + 16.2, 1.9, L.oz - 25.2, L.ox + 13.4, 1.25, L.oz - 21.4);
      CS.glide(L.ox + 15.4, 1.7, L.oz - 23.9, L.ox + 13.7, 1.3, L.oz - 21.3, 0.7);
      yield* stroll(CS, pc, READER.x + L.ox - 0.1, L.oz - 21.95, 0, 1.2);
      yield tween(CS, pc.yaw, 0, 0.3, (y) => { pc.yaw = y; });
      pc.pose.reach = 0.01;
      CS.tasks.push((dt) => { pc.pose.reach = Math.min(1, pc.pose.reach + dt * 1.6); if (pc.pose.reach >= 1 || dt > 50) { pc.pose.reach = 0; return true; } return false; });
      yield 0.45;
      bus.emit('sound', 'ping'); self.led.material.uniforms.uCol.value.set(0x3dff8b);
      yield 0.5;
      CS.cut(L.ox + DOOR.x - 2.6, 1.4, L.oz - 25.5, L.ox + DOOR.x, 1.6, L.oz - 20);
      bus.emit('sound', 'elevator'); CS.shake(0.03, 1.4);
      yield tween(CS, 0, 2.95, 1.8, (y) => { self.door.position.y = y; });
      CS.shake(0.06, 0.3);
      yield 0.4;
    }, () => { self.door.position.y = 2.95; self.doorCol.on = false; self.led.material.uniforms.uCol.value.set(0x3dff8b); if (self.run === r && !r.door) { r.door = true; r.stage = 'hall'; self.send('door'); } pc.pose.reach = 0; });
  }
  // somebody in the crew swiped it: the door goes up on its own
  openDoor(who) {
    const r = this.run;
    if (!r || r.door) return;
    r.door = true; r.card = true;
    if (r.stage === 'pen') r.stage = 'hall';
    this.doorCol.on = false; this.doorLift = true;
    this.led.material.uniforms.uCol.value.set(0x3dff8b); this.card.visible = false;
    if (G.player.interior === this.bk) bus.emit('sound', 'elevator');
    G.ui.toast(`🚪 ${who} swiped the keycard: the hallway door is open`, 3200);
  }

  // ---------------------------------------------------------------- the vault: Pixel's hack, the waves, the seal
  hackStart() {
    const r = this.run, CS = G.cutscene, L = BUNK, self = this;
    if (r.sealed) return; // (the crew already got it open)
    r.stage = 'hack'; r.wave = 0; r.waveT = 6; r.hack = 0;
    if (r.pixel) G.npc.remove(r.pixel);
    const px = r.pixel = new Character(PIXEL, L.ox - 12, L.oz + 26, 0);
    Object.assign(px, PIXEL_LOOK, { keep: true, noCash: true, invulnerable: true, friendly: true, mission: true });
    px.y = 0; G.npc.add(px);
    if (r.hackGo) { // a crewmate got there first: he's already at the console
      px.x = L.ox + PIXEL_AT.x; px.z = L.oz + PIXEL_AT.z; px.yaw = 0; px.pose.activity = 'kneel';
      if (!r.alarm) this.alarm('Pixel tripped the vault alarm', true);
      G.ui.bigText('PROTECT PIXEL', '#ff3b3b', 'The crew is at the vault door');
      return;
    }
    this.send('hack');
    CS.play('bunkerPixel', function* () {
      // out of the hallway at a run (laptop under his arm), the camera picking him up and running alongside
      CS.cut(L.ox - 15.5, 2.4, L.oz + 44.5, L.ox - 12, 1.2, L.oz + 33);
      yield CS.walkTo(px, L.ox - 12, L.oz + 36, 4.6);
      CS.say('Pixel', 'Coming through, coming through! Okay. Okay. Wow, that is a big door.');
      follow(CS, px, [-5, 2.3, -1.5], [1.8, 1.2, 5], () => px.z > L.oz + 52.5, 2.6);
      yield CS.walkTo(px, L.ox - 10, L.oz + 53.5, 4.2);
      // the door, and him skidding up to the console
      CS.glide(L.ox - 12.5, 2.3, L.oz + 50.5, L.ox - 3, 1.4, L.oz + 56.5, 1.4);
      yield CS.walkTo(px, L.ox + PIXEL_AT.x, L.oz + PIXEL_AT.z, 2.4);
      px.yaw = 0; px.pose.activity = 'kneel';
      CS.cut(L.ox + PIXEL_AT.x - 1.6, 1.3, L.oz + PIXEL_AT.z - 1.9, L.ox + CONSOLE.x, 1.0, L.oz + CONSOLE.z);
      CS.glide(L.ox + PIXEL_AT.x - 1.2, 1.2, L.oz + PIXEL_AT.z - 1.4, L.ox + CONSOLE.x, 1.0, L.oz + CONSOLE.z, 0.5);
      CS.say('Pixel', "I'm in his system. This sets off every alarm he owns. Seventy-five seconds. Keep them OFF me.");
      yield 3.4;
    }, () => {
      CS.say(null);
      if (self.run !== r) return;
      px.x = L.ox + PIXEL_AT.x; px.z = L.oz + PIXEL_AT.z; px.yaw = 0; px.pose.activity = 'kneel';
      if (!r.alarm) self.alarm('Pixel tripped the vault alarm');
      G.ui.bigText('PROTECT PIXEL', '#ff3b3b', `${WAVES} waves of 3`);
    });
  }
  spawnWave() {
    const r = this.run;
    r.wave++;
    const fromB = r.wave % 2 === 0, base = fromB ? [21.5, 46] : [-12, 27];
    for (let k = 0; k < 3; k++) {
      const x = base[0] + (fromB ? k * 0.4 : (k - 1) * 0.9), z = base[1] + (fromB ? (k - 1) * 1.1 : -k * 1.4);
      const g = this.addGuard({ rush: true, gun: k === 0 ? 'rifle' : 'smg', hp: 100 }, x, z, fromB ? -Math.PI / 2 : 0);
      g.wave = r.wave;
    }
    r.waveT = 26;
    G.ui.bigText(`WAVE ${r.wave}/${WAVES}`, '#ff3b3b', fromB ? 'From the stairs (east)' : 'Down the hallway (west)');
    bus.emit('sound', 'wanted');
  }
  hackUpdate(dt) {
    const r = this.run, CS = G.cutscene, px = r.pixel;
    if (r.sealed) return r.vault;
    if (CS.active || !px) return false;
    const live = r.guards.filter((g) => !g.char.dead && g.wave);
    r.waveT -= dt;
    if (r.wave < WAVES && (r.waveT <= 0 || (r.wave > 0 && !live.length && r.waveT < 22))) this.spawnWave();
    const onHim = live.some((g) => dist(g.char.x, g.char.z, px.x, px.z) < 4.5);
    const allIn = r.wave >= WAVES && !live.length;
    if (!onHim) r.hack = Math.min(allIn ? 1 : 0.985, r.hack + dt / HACK_T);
    r.syncT -= dt;
    if (r.syncT <= 0 && r.mates.length) { r.syncT = 1.5; this.send('hackp', { v: Math.round(r.hack * 1000) / 1000 }); }
    if (onHim && Math.random() < dt * 0.6) G.ui.speech(px, pick(["They're ON me!", 'Help! HELP!', 'I am a very small target!']));
    // the lights round the vault door fill up green as he goes
    const n = Math.floor(r.hack * this.vlights.length);
    this.vlights.forEach((m, i) => m.material.uniforms.uCol.value.set(i < n ? 0x3dff8b : RED));
    G.ui.robProgress({ label: onHim ? '💻 Pixel can\'t work: get them off him!' : r.hack >= 0.985 && !allIn ? '💻 Almost: clear the room!' : '💻 Pixel is hacking the vault…', progress: r.hack });
    G.ui.objective(`Protect Pixel while he hacks the vault · ${Math.floor(r.hack * 100)}% · wave ${Math.max(1, r.wave)}/${WAVES}`);
    if (r.hack >= 1) this.seal();
    return false;
  }
  // done: the shutters slam, the alarm stops, the wheel spins, the door swings open
  seal(fromNet) {
    const r = this.run, CS = G.cutscene, self = this, L = BUNK, px = r.pixel;
    if (r.sealed) return;
    r.sealed = true;
    if (!fromNet) this.send('seal');
    for (const g of r.guards) if (!g.char.dead && g.wave) { g.char.health = 0; g.char.die(null, 'fist'); }
    CS.play('bunkerSeal', function* () {
      // the shutters, one slam each: the hallway door, then the stairs
      const slam = (i) => {
        const sh = self.shutters[i]; if (!sh) return;
        bus.emit('sound', 'elevator');
        let t = 0;
        CS.tasks.push((dt) => { t += dt; if (dt > 50) { sh.m.position.y = 0; return true; } const k = Math.min(1, t / 0.45); sh.m.position.y = 3.45 * (1 - k * k); if (k >= 1) { CS.shake(0.22, 0.5); bus.emit('sound', 'crash', sh.m.position.x, sh.m.position.z); return true; } return false; });
      };
      CS.cut(L.ox - 16.8, 2.5, L.oz + 41.5, L.ox - 12, 1.8, L.oz + 34);
      CS.glide(L.ox - 16.2, 2.3, L.oz + 40.5, L.ox - 12, 1.7, L.oz + 34, 0.5);
      CS.say('Pixel', "I'M IN! Sealing the room. Nobody else comes in here.");
      yield 0.9;
      slam(0);
      yield 1.0;
      CS.cut(L.ox + 12.2, 2.4, L.oz + 40.6, L.ox + 18, 1.7, L.oz + 46);
      CS.glide(L.ox + 12.8, 2.2, L.oz + 41.4, L.ox + 18, 1.7, L.oz + 46, 0.5);
      yield 0.3;
      slam(1);
      yield 1.4;
      self.alarmOff = true;
      CS.say(null);
      yield 0.6;
      // the vault door
      CS.cut(L.ox - 4.5, 1.7, L.oz + 52.5, L.ox, VAULT.y, L.oz + VAULT.z);
      CS.glide(L.ox - 3.2, 1.9, L.oz + 53.6, L.ox, VAULT.y, L.oz + VAULT.z, 0.4);
      bus.emit('sound', 'vault');
      yield tween(CS, 0, Math.PI * 3, 2.6, (a) => { self.wheel.rotation.z = a; });
      CS.shake(0.08, 0.4); bus.emit('sound', 'door');
      yield 0.4;
      // from over Pixel's shoulder (the door swings out to the east, away from him)
      CS.cut(L.ox - 6.0, 2.5, L.oz + 50.2, L.ox + 0.5, VAULT.y - 0.6, L.oz + VAULT.z + 2);
      CS.glide(L.ox - 2.6, 2.0, L.oz + 54.0, L.ox, 1.6, L.oz + VAULT.z + 6, 0.35);
      yield tween(CS, 0, -1.8, 3.4, (a) => { self.vdoor.rotation.y = a; self.vaultGlow.material.uniforms.uAlpha.value = Math.min(0.35, -a * 0.25); });
      if (px) { px.pose.activity = 'celebrate'; }
      CS.say('Pixel', 'Three million dollars. Give or take a Picasso. Take what you can carry.');
      yield dolly(CS, [L.ox - 1.4, 1.9, L.oz + 54.8, L.ox, 1.4, L.oz + 64], [L.ox - 0.3, 1.7, L.oz + 59.5, L.ox, 1.3, L.oz + 67], 3.2);
      yield 0.6;
    }, () => {
      CS.say(null);
      for (const s of self.shutters) { s.m.position.y = 0; s.col.on = true; }
      self.vdoor.rotation.y = -1.8; self.vaultCol.on = false; self.vaultGlow.material.uniforms.uAlpha.value = 0.35;
      self.alarmOff = true;
      if (px) { px.pose.activity = 'type'; px.yaw = Math.PI + 0.4; }
      if (self.run === r) {
        r.vault = true; r.stage = 'vault'; G.ui.bigText('VAULT OPEN', '#ffd23f', 'Up to $3,000,000');
        // outside the room when the shutters came down (the crew hacked it, or you wandered off): you're in with the loot
        const P = G.player, z = self.zone();
        if (P.state === 'alive' && P.interior === self.bk && z !== 'ante' && z !== 'vault') { const a = self.bk.pts.spawnAnte; P.spawnAt(a.x, a.z, 0); G.ui.fade(); }
      }
    });
  }
  lootUpdate() {
    const r = this.run, n = r.loot.size, z = this.zone();
    G.ui.objective(`Grab the loot (${fmtMoney(n * PAY_EACH)} / ${fmtMoney(LOOT.length * PAY_EACH)})${n ? ' · walk out of the vault when you\'re done' : ''}`);
    return n >= LOOT.length || (n > 0 && z === 'ante' && G.player.char.z - BUNK.oz < VAULT.z - 3);
  }
  take(i, who) {
    const r = this.run;
    if (!r || r.loot.has(i) || !LOOT[i]) return;
    r.loot.add(i);
    const m = this.lootM[i];
    this.shrink = (this.shrink || []).concat([{ m, t: 0 }]);
    bus.emit('sound', 'cash');
    G.ui.toast(`💰 ${who ? `${who} bagged ` : ''}${LOOT[i].label}: +${fmtMoney(PAY_EACH)} · ${fmtMoney(r.loot.size * PAY_EACH)} in the bags`, 2600);
    if (!who) this.send('loot', { i });
  }

  // ---------------------------------------------------------------- the escape
  escapeStart() {
    const r = this.run, CS = G.cutscene, self = this, L = BUNK, px = r.pixel;
    r.stage = 'escape';
    r.take = r.loot.size * PAY_EACH; r.def.pay = r.take;
    CS.play('bunkerBreak', function* () {
      CS.cut(L.ox - 4, 2.6, L.oz + 42, L.ox - 12, 1.4, L.oz + 34);
      CS.say('Pixel', "Uh-oh. The seal's rebooting. They're right outside. Back to the sub, back to the sub!");
      self.alarmOff = false; bus.emit('sound', 'wanted');
      yield 1.2;
      CS.shake(0.05, 1.6); bus.emit('sound', 'elevator');
      yield tween(CS, 0, 3.45, 1.6, (y) => { for (const s of self.shutters) s.m.position.y = y; });
      yield 0.4;
    }, () => {
      CS.say(null);
      for (const s of self.shutters) { s.m.position.y = 3.45; s.col.on = false; }
      if (self.run !== r) return;
      // Pixel sticks with you now; they're waiting in the hallway and the pen
      if (px && !px.removed) { G.npc.remove(px); r.pixel = null; }
      const c = G.crew.add('pixel', PIXEL, { at: [L.ox + PIXEL_AT.x, L.oz + PIXEL_AT.z - 1], gun: 'pistol' });
      Object.assign(c, PIXEL_LOOK); c.y = 0;
      r.buddy = true;
      for (const [x, z] of [[-12, 30], [-11.5, 28], [-12.5, 26]]) self.addGuard({ rush: true, gun: 'smg', hp: 90 }, x, z, 0);
      for (const [x, z] of [[2, 2.5], [5, 2.5], [12, -8]]) self.addGuard({ post: [x, z, Math.PI], gun: 'rifle', hp: 90 }, x, z, Math.PI);
      for (const [x, z] of [[4, -27], [10, -40], [0, -48], [16, -56]]) self.addGuard({ post: [x, z, Math.PI], gun: 'smg', hp: 90 }, x, z, Math.PI);
      G.ui.bigText('GET OUT', '#ff3b3b', 'Back through the bunker to the Moray');
    });
  }
  // across the plank, down the hatch, out through both gates, home
  subOut() {
    const r = this.run, CS = G.cutscene, self = this, P = G.player, pc = P.char, L = BUNK, S = this.sub, Q = PORT, PS = G.port && G.port.sub;
    if (!r || CS.active || r.escaped) return;
    const sx = L.ox + SUB_AT.x, sz = L.oz + SUB_AT.z, hx = sx, hz = sz + HATCH_Z, gx = L.ox + IGATE.x, gz = L.oz + IGATE.z, Lp = this.sea.pts.gate;
    G.crew.remove('pixel');
    CS.play('bunkerOut', function* () {
      const px = CS.spawnChar(PIXEL, L.ox + DOCK_EDGE + 1.0, L.oz + PLANK_Z + 0.8, -Math.PI / 2, PIXEL_LOOK); px.y = 0;
      CS.cut(L.ox + DOCK_EDGE + 4, 2.4, hz - 4, hx, 1.2, hz);
      CS.glide(L.ox + DOCK_EDGE + 2.5, 2.2, hz - 3.2, hx, 1.2, hz, 0.8);
      if (self.subLid.rotation.x < 1) swingLid(CS, self.subLid, true);
      const pxDone = stroll(CS, px, hx + 0.6, hz + 0.4, SUB_AT.y + DECK_Y, 3.8);
      yield* pxDone;
      px.hidden = true;
      yield* stroll(CS, pc, hx + 1.0, hz, SUB_AT.y + DECK_Y, 3.6);
      yield* climb(CS, pc, hx, hz, Math.PI / 2, SUB_AT.y + DECK_Y, SUB_AT.y + DECK_Y - 2, 0.9);
      pc.hidden = true;
      swingLid(CS, self.subLid, false, 0.6);
      if (r.alarm) for (let i = 0; i < 6; i++) setTimeout(() => bus.emit('sound', 'smg', hx + 8, hz), 200 + i * 230);
      // she sinks, the inner gate opens, she backs out
      CS.cut(L.ox + 8, 3.6, L.oz - 30, sx, -1, sz - 4);
      CS.say('Rian Tores (intercom)', r.alarm ? 'WHO IS IN MY HOUSE?! Shoot the submarine! SHOOT THE SUBMARINE!' : 'Hello? Security? Why is my vault door open?');
      self.bubEmit = { obj: S, back: 0, rate: 70, wide: 4 };
      bus.emit('sound', 'splash');
      yield tween(CS, SUB_AT.y, -6, 3.0, (y) => { S.position.y = y; });
      bus.emit('sound', 'elevator');
      tween(CS, 0, IGATE.R * 1.1, 2.2, (o) => { for (const m of self.igate) m.position.x = gx + m.userData.s * o; });
      CS.glide(L.ox + 6, 3.0, L.oz - 52, gx, -1, gz, 0.4);
      yield tween(CS, sz, gz - 30, 4.6, (z) => { S.position.z = z; }, (k) => k * k);
      self.bubEmit = null;
      G.ui.black(true); yield 0.6;
      // ---- outside: out through the sea gate and away, the gate shutting behind her
      self.show('sea');
      P.interior = self.sea; pc.x = SEA.ox; pc.z = SEA.oz - 120;
      for (const m of self.ogate) m.position.x = Lp.x + m.userData.s * Lp.R * 1.15;
      S.position.set(Lp.x, Lp.y - 1, Lp.z + 30); S.rotation.set(0, 0, 0); self.subLight.visible = true;
      CS.cut(Lp.x + 10, 2.5, Lp.z - 60, Lp.x, Lp.y, Lp.z);
      G.ui.black(false);
      CS.say(null);
      self.bubEmit = { obj: S, back: 22, rate: 40 };
      // she reverses out of the tunnel, swings round, and goes
      yield tween(CS, Lp.z + 30, Lp.z - 30, 4.4, (z) => { S.position.z = z; }, ease);
      CS.say('Pixel (radio)', r.alarm ? "Okay. Okay okay okay. We're out. My heart is doing a thing." : 'And we are out. Tores is going to be SO mad.');
      bus.emit('sound', 'elevator');
      tween(CS, Lp.R * 1.15, 0, 3.4, (o) => { for (const m of self.ogate) m.position.x = Lp.x + m.userData.s * o; });
      for (const m of self.gateLights) m.material.uniforms.uCol.value.set(RED);
      self.bubEmit = { obj: S, back: -25, rate: 40 };
      const turn = tween(CS, 0, Math.PI, 4.0, (a) => { S.rotation.y = a; S.position.z = Lp.z - 30 - Math.sin(a / 2) * 12; S.position.x = Lp.x + Math.sin(a) * 9; });
      CS.glide(Lp.x - 6, 4, Lp.z - 70, Lp.x, Lp.y - 2, Lp.z - 40, 0.5);
      yield turn;
      tween(CS, Lp.z - 42, Lp.z - 200, 6, (z) => { S.position.z = z; }, (k) => k * k);
      yield 2.6;
      G.ui.black(true); yield 0.8;
      self.bubEmit = null;
      // ---- home: Cutler Point, the Moray comes up in her pen
      self.show(null);
      P.interior = null;
      if (PS) {
        G.port.away = true; G.port.anim = true; PS.visible = true; PS.rotation.set(0, Math.PI / 2, 0);
        CS.cut(Q.board[0] - 18, 7, Q.board[1] - 12, Q.sub.x, 0, Q.sub.z);
        G.ui.black(false);
        yield tween(CS, 0, 1, 4.6, (k) => { PS.position.set(Q.sub.x + 40 * (1 - k), -7 * (1 - k), Q.sub.z); }, (k) => 1 - Math.pow(1 - k, 2.2));
        CS.shake(0.02, 0.3);
        const lid = G.moray && G.moray.lid;
        const hx2 = Q.sub.x + HATCH_Z, hz2 = Q.sub.z;
        CS.cut(hx2 + 3.4, DECK_Y + 1.4, hz2 + 2.8, hx2, DECK_Y + 0.6, hz2);
        if (lid) yield swingLid(CS, lid, true);
        pc.hidden = false;
        yield* climb(CS, pc, hx2, hz2, -Math.PI / 2, DECK_Y - 1.9, DECK_Y, 1.2);
        CS.say('Captain Ruiz', 'Home. I did not see anything, I do not want to know anything.');
        CS.glide(hx2 + 4.5, DECK_Y + 2.0, hz2 + 3.6, hx2 - 3, DECK_Y + 0.8, hz2, 1.0);
        yield* stroll(CS, pc, hx2 - 1.4, hz2, DECK_Y, 1.8);
        if (lid) swingLid(CS, lid, false, 0.7);
        yield 1.0;
      } else { G.ui.black(false); }
    }, () => {
      self.bubEmit = null; CS.say(null); G.ui.black(false);
      self.show(null);
      if (P.interior === self.bk || P.interior === self.sea) P.interior = null;
      if (G.port) { G.port.anim = false; G.port.home(); }
      if (G.moray && G.moray.lid) G.moray.lid.rotation.x = 0;
      pc.hidden = false; pc.pose.activity = null;
      P.spawnAt(Q.board[0], Q.board[1], Math.PI);
      if (self.run === r) { r.escaped = true; self.send('done'); }
    });
  }

  // ---------------------------------------------------------------- the money, Tores, Ironveil
  payout() {
    const r = this.run, d = G.save.data, take = r ? Math.max(r.take, r.loot.size * PAY_EACH) : 0; // (online: the whole crew's haul, each)
    d.bunkerRaids = (d.bunkerRaids || 0) + 1;
    d.bunkerT = Date.now();
    G.save.dirty();
    if (take > 0) { if (G.qb) G.qb.receive(take, 'Pixel', 'The Billionaire Bunker Raid'); else { G.save.addMoney(take); G.ui.moneyPop(take); } }
    const n = r ? r.loot.size : 0;
    setTimeout(() => G.facetime.call('tores', [`You. You think you can walk into MY house? Through MY door? In a SUBMARINE?`, `${n >= LOOT.length ? 'You took ALL of it.' : 'You took my money.'} I've hired Ironveil. Come anywhere near my tower and they'll put you in the bay.`], () => setTimeout(() => G.phone.message('pixel', `Your cut's in. ${fmtMoney(take)}. Also Tores hired Ironveil to sit on his tower for the next twenty minutes, so, maybe go to the beach instead.`, null, 'Pixel'), 1500)), 3000);
  }
  reviveHook() {
    const r = this.run;
    if (!r || r.stage === 'brief') return null;
    if (r.lives <= 0) { r.outOfLives = true; return null; }
    r.lives--;
    if (r.online) { this.send('life', { lives: r.lives }); G.ui.toast(`💀 ${r.lives ? `${r.lives} team ${r.lives === 1 ? 'life' : 'lives'} left` : 'That was the last team life'}`, 3500); }
    else G.ui.toast(`💀 Pixel patched you up · ${r.lives ? `${r.lives} more ${r.lives === 1 ? 'time' : 'times'}` : 'that was the last time'}`, 3500);
    return { go: () => {
      const P = G.player, pts = this.bk.pts, at = r.stage === 'hack' || r.stage === 'vault' || r.stage === 'escape' ? pts.spawnAnte : pts.spawnDock;
      if (P.vehicle) P.exitVehicle(false);
      this.show('bunk');
      P.interior = this.bk;
      P.spawnAt(at.x, at.z, 0);
      G.ui.fade();
      G.ui.bigText('BACK UP', '#ffd23f', `${r.lives} ${r.online ? 'team ' : ''}${r.lives === 1 ? 'life' : 'lives'} left`);
    } };
  }
  dismount(b) {
    const v = b.v, g = { alert: true };
    v.ctrl.throttle = 0; v.ctrl.handbrake = true;
    [b.char, b.gunner].forEach((c, i) => {
      if (!c || c.dead) return;
      const [x, z] = v.doorPos(i ? -1 : 1);
      c.vehicle = null; c.hidden = false; c.pose.state = 'stand'; c.pose.sitBlend = 1; c.x = x + rand(-0.4, 0.4); c.z = z + rand(-0.4, 0.4); c.y = Math.max(0, G.map.groundY(c.x, c.z));
      c.brain = new IronBrain(c, g, null);
      if (!G.npc.chars.includes(c)) G.npc.add(c);
    });
    b.gunner = null;
    if (v.driver === b.char) v.driver = null;
  }
  ironChar(x, z, yaw, add = true) {
    const c = new Character(IRON, x, z, yaw);
    Object.assign(c, { hostile: true, mission: true, keep: true, noCash: false, noCrime: true, gun: 'rifle' });
    c.health = 85; c.armor = 25; c.y = Math.max(0, G.map.groundY(x, z));
    if (add) G.npc.add(c);
    this.iron.chars.push(c);
    return c;
  }
  // Ironveil: two SUVs come for you, a squad on foot holds the tower's front door
  ironStart(H) {
    const pc = G.player.char, tg = pc.vehicle || pc;
    this.iron = { chars: [], vehs: [], t: 0 };
    G.ui.bigText('IRONVEIL', '#ff3040', 'Tores hired an army. Get away from his tower');
    bus.emit('sound', 'wanted');
    const fr = frameOf(H);
    for (let k = 0; k < 4; k++) { const p = xz(fr, -4.5 + k * 3, H.D / 2 + 7); const c = this.ironChar(p.x, p.z, H.yaw); c.brain = new IronBrain(c, { alert: true }, null); }
    for (let n = 0; n < 2; n++) {
      let best = null;
      for (const k of [120, 90, 150]) {
        for (const side of [0, 30, -30]) {
          const a = rand(0, Math.PI * 2), bx = tg.x + Math.cos(a) * k + side, bz = tg.z + Math.sin(a) * k;
          const rd = G.map.nearestRoad(bx, bz);
          if (!rd || rd.d > 60 || !G.map.onLand(rd.x, rd.z) || G.vehicles.near(rd.x, rd.z, 7).length || dist(rd.x, rd.z, tg.x, tg.z) < 60) continue;
          best = rd; break;
        }
        if (best) break;
      }
      if (!best) continue;
      const yaw = Math.atan2(tg.x - best.x, tg.z - best.z), v = G.vehicles.spawn('suv', best.x, best.z, yaw, 0x15171b);
      v.keep = true; v.mission = true;
      const drv = this.ironChar(best.x, best.z, yaw), gun = this.ironChar(best.x, best.z, yaw, false);
      drv.vehicle = v; v.driver = drv; gun.vehicle = v; gun.hidden = true;
      drv.brain = new ChaseBrain(this, drv, v, gun);
      this.iron.vehs.push(v);
    }
  }
  ironEnd() {
    const I = this.iron;
    if (!I) return;
    this.iron = null; this.ironCd = 60;
    for (const c of I.chars) { if (c.dead) c.keep = false; else if (!c.vehicle || c.vehicle.driver === c || c.hidden) G.npc.remove(c); }
    for (const v of I.vehs) if (!v.removed && G.player.char.vehicle !== v) G.vehicles.remove(v);
  }

  // ---------------------------------------------------------------- per frame
  update(dt) {
    this.t += dt;
    const r = this.run, P = G.player, pc = P.char, CS = G.cutscene;
    if (this.where) {
      for (const w of this.water || []) if (w.visible) w.material.uniforms.uT.value = this.t;
      this.updateBubbles(dt);
      if (this.where === 'sea' && this.snow) { const p = this.snow.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.array[i * 3 + 1] = (p.array[i * 3 + 1] - dt * 0.4 + SEA.H) % SEA.H; p.needsUpdate = true; }
      if (this.card && this.card.visible) { this.card.rotation.y += dt * 1.2; this.cardHalo.material.uniforms.uAlpha.value = 0.18 + Math.sin(this.t * 4) * 0.1; }
      const strobe = r && r.alarm && !this.alarmOff;
      for (const m of this.strobes || []) { m.material.uniforms.uAmt.value = strobe ? (Math.sin(this.t * 10) > 0 ? 1.4 : 0.1) : 0.12; m.rotation.y += dt * 6; }
      if (this.doorLift) { this.door.position.y = Math.min(2.95, this.door.position.y + dt * 1.7); if (this.door.position.y >= 2.95) this.doorLift = false; }
      if (this.shrink) this.shrink = this.shrink.filter((s) => { s.t += dt; const k = Math.min(1, s.t / 0.35); s.m.scale.setScalar(Math.max(0.001, 1 - ease(k))); s.m.position.y = k * 0.6; if (k >= 1) s.m.visible = false; return k < 1; });
    }
    this.updateIron(dt);
    if (!r) { this.hud.style.display = 'none'; return; }
    r.t += dt;
    // guards I took out go down in the crew's copies too
    if (r.mates.length) for (let i = 0; i < r.baseN; i++) { const g = r.guards[i]; if (g && g.char.dead && !g.synced) { g.synced = true; this.send('kill', { i }); } }
    if (r.stage !== 'brief' && G.missions.active && G.missions.active.def === r.def) {
      r.seenT += dt;
      if (!r.alarm && r.seenT > 0.6) r.sus = Math.max(0, r.sus - dt * 0.22);
      if (r.alarm && !r.sealed && r.stage !== 'hack' && r.stage !== 'escape') { r.reinfT -= dt; if (r.reinfT <= 0) { r.reinfT = 40; this.reinforce(); } }
      if (P.state === 'alive' && !CS.active && P.interior === this.bk) this.prompts(dt);
      if (r.holdKey && !r.holding && pc.pose.activity === 'count') pc.pose.activity = null;
      r.holding = false;
    }
    this.updateHud();
  }
  prompts(dt) {
    const r = this.run, pc = G.player.char, L = BUNK;
    const near = (x, z, rad) => dist(pc.x, pc.z, L.ox + x, L.oz + z) < rad;
    if (this.takedownPrompt()) return;
    if (!r.card && near(CARD.x - 1.2, CARD.z, 1.5)) { this.hold(dt, 'card', 1.0, 'Taking the keycard', () => this.takeCard(), 'count'); return; }
    if (!r.door && near(DOOR.x, DOOR.z - 1.2, 1.9)) { if (r.card) G.places.setPrompt('🪪 Swipe the keycard', () => this.swipe()); else G.places.setPrompt('🔒 Locked: you need a keycard (the security booth)', null); return; }
    if (r.vault && r.stage === 'vault') {
      for (let i = 0; i < LOOT.length; i++) {
        if (r.loot.has(i)) continue;
        const t = LOOT[i];
        const ex = Math.max(0, Math.abs(pc.x - L.ox - t.x) - 0.75), ez = Math.max(0, Math.abs(pc.z - L.oz - t.z) - 0.5);
        if (Math.hypot(ex, ez) < 0.9) { this.hold(dt, 'loot' + i, 1.6, `Bagging ${t.label}`, () => this.take(i), 'count'); return; }
      }
    }
    if (r.stage === 'escape' && near(DOCK_EDGE + 0.8, PLANK_Z, 1.8)) G.places.setPrompt('🌊 Board the Moray', () => this.subOut());
  }
  updateBubbles(dt) {
    if (!this.bubbles) return;
    const e = this.bubEmit;
    if (e && e.obj) {
      const o = e.obj, yaw = o.rotation.y, n = Math.min(8, Math.round(e.rate * dt + Math.random()));
      for (let i = 0; i < n; i++) { const w = e.wide || 1.2; this.addBubble(o.position.x + Math.sin(yaw) * e.back + rand(-w, w), o.position.y + rand(-1, 1) - (e.surface !== undefined ? 0 : 0), o.position.z + Math.cos(yaw) * e.back + rand(-w, w), rand(1, 3)); }
    }
    const p = this.bubP;
    for (let i = 0; i < 160; i++) { if (!this.bubV[i]) continue; p[i * 3 + 1] += this.bubV[i] * dt; p[i * 3] += Math.sin(this.t * 3 + i) * dt * 0.3; if (this.where === 'bunk' && p[i * 3 + 1] > -1.2) { this.bubV[i] = 0; p[i * 3 + 1] = -999; } if (p[i * 3 + 1] > SEA.H) { this.bubV[i] = 0; p[i * 3 + 1] = -999; } }
    this.bubbles.geometry.attributes.position.needsUpdate = true;
  }
  updateIron(dt) {
    const H = tower(), pc = G.player.char;
    this.ironCd = Math.max(0, this.ironCd - dt);
    if (this.iron) {
      this.iron.t += dt;
      const far = !H || dist(pc.x, pc.z, H.cx, H.cz) > 650, gone = this.iron.chars.every((c) => c.dead);
      if (far || gone || this.coolLeft() <= 0 || G.player.state !== 'alive' && this.iron.t > 5) { if (far && !gone) G.ui.toast('🗼 Ironveil lost you', 2600); this.ironEnd(); }
      return;
    }
    if (!H || this.run || this.ironCd > 0 || this.coolLeft() <= 0) return;
    if (G.player.interior || G.cutscene.active || G.player.state !== 'alive' || (G.homes && G.homes.at)) return;
    if (dist(pc.x, pc.z, H.cx, H.cz) < IRON_R) this.ironStart(H);
  }
  updateHud() {
    const r = this.run, M = G.missions, a = M.active;
    if (!r || !a || a.def !== r.def) { this.hud.style.display = 'none'; return; }
    this.hud.style.display = 'block';
    const sus = !r.alarm && r.sus > 0.01;
    const zone = { pen: 'Sub pen', hall: 'Hallway', ante: 'Vault antechamber', vault: 'The vault' }[this.zone()] || '';
    this.hud.innerHTML = `<div class="hh-t">🗼 Bunker Raid · ${r.alarm ? 'Loud' : 'Stealthy'}${zone ? ` · ${zone}` : ''}${r.online ? ` · 👥 ${r.mates.length + 1}` : ''}</div>
      ${r.stage === 'hack' && !r.sealed ? `<div class="hh-v${r.hack < 0.985 ? '' : ' hot'}">💻 ${Math.floor(r.hack * 100)}%</div>` : ''}
      ${r.loot.size ? `<div class="hh-v">💰 ${fmtMoney(r.loot.size * PAY_EACH)}</div>` : ''}
      <div class="hh-b">${r.card ? '🪪 Keycard' : '🔒 No keycard yet'}${r.wave ? ` · Wave ${r.wave}/${WAVES}` : ''}</div>
      ${sus ? `<div class="hh-s"><span>👁</span><i><b style="width:${Math.round(r.sus * 100)}%"></b></i>${r.susWhy ? `<small>${r.susWhy}</small>` : ''}</div>` : ''}
      <div class="hh-l">${'❤️'.repeat(Math.max(0, r.lives))}${'🖤'.repeat(Math.max(0, r.maxLives - r.lives))} <small>${r.online ? 'team lives' : "Pixel's first aid"}</small></div>`;
  }
  end(ok) {
    const r = this.run, P = G.player;
    if (!r) return;
    this.run = null; r.cancel = true;
    for (const g of r.guards) { if (g.char.dead) g.char.keep = false; else G.npc.remove(g.char); }
    if (r.pixel && !r.pixel.removed) G.npc.remove(r.pixel);
    if (G.crew.get('pixel')) G.crew.remove('pixel');
    this.hud.style.display = 'none';
    this.alarmOff = false; this.bubEmit = null; this.doorLift = false;
    if (P.interior === this.bk || P.interior === this.sea) {
      if (P.state === 'alive' && !G.cutscene.active) { P.interior = null; P.spawnAt(PORT.board[0], PORT.board[1], Math.PI); G.ui.fade(); }
      else P.interior = null;
    }
    if (!G.cutscene.active) { this.show(null); this.resetProps(); }
    else setTimeout(() => { if (!this.run) { this.show(null); this.resetProps(); } }, 400);
    if (G.port && !G.cutscene.active) { G.port.anim = false; G.port.home(); }
    if (G.moray && G.moray.deck) G.moray.syncNpcs(G.moray.deck);
    void ok;
  }
}
