// Equalix Part Two, chapters 12 and 13. The Hollow is home now: Jeffery briefs you in the war room (or, if you call
// him from out in the city, Gustavo flies you in), and the giant screen carries the story between jobs.
// 12 · Cold Storage: the FBI's evidence warehouse in the Allapattah Docks. Cut the cameras, stay out of the agents'
//      sight, cut the lock on cage 3 and take Jeffery's six gold hard drives home. On the screen: who paid the bail.
// 13 · Insider Trading: Priya Nair is leaving Miami on the Metrorail. Be on a platform when her train pulls in (or
//      beat it to MIA Airport), have it out with her, keep her alive when Meridian sends people to tidy up, and fly
//      her home to explain herself.
import * as THREE from './three.js';
import { G, bus, dist, rand, angDiff, fmtMoney } from './game.js';
import { GeoBuilder, F } from './models.js';
import { MAT } from './render.js';
import { Character } from './characters.js';
import { box, wall, sign } from './casinobh.js';
import { IronBrain } from './aitakedown.js';
import { glowMat } from './vossbunker.js';
import * as FN from './furniture.js';
import * as K from './inkit.js';
import { WEAPONS } from './weapons.js';
import { HOLLOW } from './map.js';
import { railPath, stationName, PLAT_Y } from './metro.js';
import { P2, SLIDES } from './hollow.js';

const J = 'Jeffery Equalix', PRI = 'Priya Nair';
const you = () => G.save.data.name || 'You';
const PRIYA = { model: 'cit02', paint: [0.11, 0.11, 0.14], paint2: [0.11, 0.11, 0.14], skin: [0.62, 0.43, 0.31] };
const SUIT = { paint: [0.07, 0.07, 0.08], paint2: [0.07, 0.07, 0.08], skin: [0.86, 0.66, 0.5] };
const GOLD = 0xd4af37, GOLDS = '#d4af37';
// the evidence warehouse inside (an interior far from everything, like the rest); its street door is the 'fbiev' spot
const EV = { id: 'FBI_EVIDENCE', label: 'Federal Evidence Storage', ox: 34400, oz: 33600, W: 40, D: 30, H: 8, floor: 0x8a8d92, wall: 0xcfd2d4, wf: F.STUCCO, camMax: 5.5, mood: { sky: 0xe8f0f6, amb: 1.2, lamp: 0xf4f6ff, pow: 1.5, tint: [0.97, 0.99, 1.03] } };
const ew = (x, z) => [EV.ox + x, EV.oz + z];
const CZ = -9.5, CAGES = [[-19, -13], [-12, -6], [-5, 1]], GATE3 = (CAGES[2][0] + CAGES[2][1]) / 2; // cage fronts; cage 3's gate
const SHELF = [-2, -13.7], JBOX = [19.0, 10], BED = [17.4, 3], DOOR = [0, 13.4];
// security cameras: where they hang, which way they look, how far they sweep
const CAMS = [{ x: -19.5, y: 5.6, z: 12.5, yaw: Math.PI * 0.62, sweep: 0.55, ph: 0 }, { x: 19.5, y: 5.6, z: -3, yaw: -Math.PI / 2, sweep: 0.6, ph: 2 }, { x: -9, y: 5.8, z: -14.6, yaw: 0, sweep: 0.5, ph: 4 }];
const CAM_PITCH = 0.42, CAM_FOV = 0.4, CAM_RANGE = 17;
// the agents: two on patrol, one watching the camera feeds in the booth
const GUARDS = [
  { route: [[6, 11], [6, -7.2]], gun: 'pistol' },
  { route: [[-18, -7.6], [10, -7.6]], gun: 'pistol' },
  { route: [[16.3, -11.0, Math.PI, 'type']], gun: 'pistol' },
];
const los = (ax, ay, az, bx, by, bz) => { const dx = bx - ax, dy = by - ay, dz = bz - az, l = Math.hypot(dx, dy, dz) || 1; return G.city.raycast(ax, ay, az, dx / l, dy / l, dz / l, l) >= l - 0.6; };
const hollowWhere = () => ({ x: P2.LIFTC[0], z: P2.LIFTC[1] + 6, label: 'The Hollow' });
let H = null; // P2's helpers (bound once hollow.js has finished loading)

// ---------------------------------------------------------------- the evidence warehouse
function buildEV(scene) {
  const lv = { L: EV, id: EV.id, name: EV.label, b: K.begin(new GeoBuilder()), pts: {}, lights: [], camMax: EV.camMax, mood: EV.mood, fbi: true };
  const hw = EV.W / 2, hd = EV.D / 2, HH = EV.H;
  const col = (x0, z0, x1, z1, h) => G.city.collider(EV.ox + Math.min(x0, x1), EV.oz + Math.min(z0, z1), EV.ox + Math.max(x0, x1), EV.oz + Math.max(z0, z1), h, 'wall', -1);
  const PI = Math.PI, bx0 = 12, bz1 = -8, BOOTHW = [[bx0 - 0.1, -hd, bx0 + 0.1, bz1], [bx0, bz1 - 0.1, 15.6, bz1 + 0.1], [17.6, bz1 - 0.1, hw, bz1 + 0.1]];
  box(lv, -hw, -hd, hw, hd, -0.1, 0.01, EV.floor, F.WALK); box(lv, -hw, -hd, hw, hd, HH, HH + 0.3, 0x5a5e66, 255, { top: false, bottom: true });
  wall(lv, -hw - 0.4, -hd - 0.4, hw + 0.4, -hd); wall(lv, -hw - 0.4, hd, hw + 0.4, hd + 0.4); wall(lv, -hw - 0.4, -hd, -hw, hd); wall(lv, hw, -hd, hw + 0.4, hd);
  for (const x of [-15, -9, -3, 3, 9]) col(x - 0.6, -6, x + 0.6, 8, 3.6);
  CAGES.forEach(([x0, x1], i) => { const gx = (x0 + x1) / 2; col(x0, CZ - 0.05, i < 2 ? x1 : gx - 0.65, CZ + 0.05, 3.0); if (i === 2) col(gx + 0.65, CZ - 0.05, x1, CZ + 0.05, 3.0); col(x0 - 0.05, -hd, x0 + 0.05, CZ, 3.0); col(x1 - 0.05, -hd, x1 + 0.05, CZ, 3.0); });
  col(SHELF[0] - 2.2, -hd, SHELF[0] + 2.2, -hd + 0.7, 2.2); for (const c of BOOTHW) col(...c, 2.7); col(14, -12.7, 18.6, -11.9, 0.8);
  K.inLevel(lv, (b) => {
    const NVY = 0x1f3a5a, BLUE = 0x2f6a9a, STL = 0x9aa2ac;
    // sealed concrete with painted aisles and row numbers, navy dado, a blue rail
    K.checker(b, -hw, -hd, hw, hd, 4, 0x8a8d92, 0x7f8288, F.WALK, 0.014); for (const x of [-18, -12, -6, 0, 6, 12]) K.floor(b, x - 0.05, -7, x + 0.05, 9, 0.022, 0xf2c14e); K.floor(b, -19.4, 9.6, 19.4, 9.72, 0.022, 0xf2c14e); K.floor(b, -19.4, -8.4, 11.6, -8.28, 0.022, 0xf2c14e);
    for (const [x, z, a, w] of [[0, hd, PI, EV.W], [0, -hd, 0, EV.W], [-hw, 0, PI / 2, EV.D], [hw, 0, -PI / 2, EV.D]]) K.onWall(b, x, z, a, () => { b.boxMM(-w / 2, 0, 0, w / 2, 1.5, 0.03, NVY, F.STUCCO); b.boxMM(-w / 2, 1.5, 0, w / 2, 1.58, 0.05, 0xf2c14e); b.boxMM(-w / 2, 0, 0, w / 2, 0.16, 0.05, 0x1a1c22); for (let q = -w / 2 + 5; q < w / 2; q += 5) b.boxMM(q - 0.2, 0, 0, q + 0.2, HH, 0.28, 0xdfe2e4, F.STUCCO); });
    K.onWall(b, 0, hd, PI, () => { K.doorSet(b, { w: 2.0, h: 2.45, col: 0x3a4552, win: 1, bar: true }); K.exitSign(b, 2.7); FN.rbox(b, -6, 3.5, 0.28, 6, 4.4, 0.36, 0.03, NVY, F.METAL); K.word(b, 'FEDERAL EVIDENCE CONTROL', 0, 3.92, 0.37, 11, 0.32, 0xffffff); K.word(b, 'AUTHORIZED PERSONNEL ONLY', 0, 3.62, 0.37, 7, 0.16, 0xf2c14e); });
    // five rows of evidence shelving: blue uprights, three decks, every box labelled, a letter on each end
    [-15, -9, -3, 3, 9].forEach((x, r) => {
      for (let z = -6; z <= 8.01; z += 3.5) for (const s of [-1, 1]) { b.boxMM(x + s * 0.57 - 0.05, 0, z - 0.05, x + s * 0.57 + 0.05, 3.7, z + 0.05, BLUE, F.METAL); b.boxMM(x + s * 0.57 - 0.1, 0, z - 0.1, x + s * 0.57 + 0.1, 0.02, z + 0.1, 0xf2c14e); }
      for (const y of [0.12, 1.3, 2.45, 3.6]) { b.boxMM(x - 0.6, y, -6, x + 0.6, y + 0.04, 8, STL, F.METAL, { bottom: true }); for (const s of [-1, 1]) b.boxMM(x + s * 0.6 - 0.02, y - 0.04, -6, x + s * 0.6 + 0.02, y + 0.06, 8, 0xe8762c, F.METAL); }
      for (let k = 0; k < 3; k++) for (let z = -5.7, q = 0; z < 7.5; z += 0.78, q++) { const n = (r * 13 + q * 7 + k * 5) % 9; if (n === 0) continue; const y = [0.16, 1.34, 2.49][k], h = 0.34 + (n % 3) * 0.16, w = 0.52, c = [0xc49a6c, 0xb98a56, 0xd8c8a4, 0x8a9aa8, 0xcfa678][n % 5];
        if (n === 5) { FN.rbox(b, x - w, y, z, x + w, y + 0.7, z + 0.66, 0.04, 0x3a4552, F.METAL); for (const s of [-1, 1]) b.boxMM(x + s * w - 0.015, y + 0.5, z + 0.2, x + s * w + 0.015, y + 0.56, z + 0.46, STL, F.METAL); continue; }
        b.boxMM(x - w, y, z, x + w, y + h, z + 0.68, c); b.boxMM(x - w - 0.02, y + h - 0.09, z - 0.02, x + w + 0.02, y + h + 0.02, z + 0.7, K.shade(c, 0.9)); for (const s of [-1, 1]) { b.boxMM(x + s * (w + 0.021) - 0.002, y + 0.08, z + 0.16, x + s * (w + 0.021) + 0.002, y + 0.24, z + 0.52, 0xf6f2ea); b.boxMM(x + s * (w + 0.024) - 0.002, y + 0.17, z + 0.2, x + s * (w + 0.024) + 0.002, y + 0.2, z + 0.44, n % 2 ? 0xc4232b : 0x1c1a20); } }
      for (const [z, a] of [[8.06, 0], [-6.06, PI]]) K.onWall(b, x, z, a, () => { b.boxMM(-0.62, 0, -0.02, 0.62, 3.7, 0.02, 0xdfe2e4, F.METAL); FN.rbox(b, -0.45, 2.3, 0.02, 0.45, 3.2, 0.05, 0.03, NVY); K.word(b, 'ABCDE'[r], 0, 2.48, 0.06, 0.6, 0.5, 0xffffff, false, 1); for (let k = 0; k < 6; k++) b.boxMM(-0.6, 0.06 + k * 0.16, 0.02, 0.6, 0.14 + k * 0.16, 0.03, k % 2 ? 0x1a1a1e : 0xf2c14e); });
    });
    // the cages: mesh fronts and sides on steel frames, a sign each; the first two are full of somebody's life
    CAGES.forEach(([x0, x1], i) => {
      const gx = (x0 + x1) / 2, C = 0x8a929c, mesh = (ax0, az0, ax1, az1) => { const L = Math.hypot(ax1 - ax0, az1 - az0), n = Math.round(L / 0.16); for (let k = 0; k <= n; k++) { const x = ax0 + (ax1 - ax0) * k / n, z = az0 + (az1 - az0) * k / n; b.boxMM(x - 0.008, 0.1, z - 0.008, x + 0.008, 3, z + 0.008, C, F.METAL); } for (let y = 0.1; y <= 3.01; y += 0.29) b.boxMM(Math.min(ax0, ax1) - 0.01, y - 0.008, Math.min(az0, az1) - 0.01, Math.max(ax0, ax1) + 0.01, y + 0.008, Math.max(az0, az1) + 0.01, C, F.METAL); };
      if (i < 2) { mesh(x0, CZ, x1, CZ); FN.rbox(b, gx - 0.15, 1.05, CZ, gx + 0.15, 1.4, CZ + 0.12, 0.03, 0xc8a030, F.METAL); for (const s of [-1, 1]) b.boxMM(gx + s * 0.7 - 0.04, 0, CZ - 0.04, gx + s * 0.7 + 0.04, 3, CZ + 0.04, 0x5a616c, F.METAL); } else { mesh(x0, CZ, gx - 0.66, CZ); mesh(gx + 0.66, CZ, x1, CZ); for (const s of [-1, 1]) b.boxMM(gx + s * 0.7 - 0.04, 0, CZ - 0.05, gx + s * 0.7 + 0.04, 3.06, CZ + 0.05, 0x5a616c, F.METAL); }
      for (const sx of [x0, x1]) { mesh(sx, -hd + 0.02, sx, CZ); b.boxMM(sx - 0.05, 0, CZ - 0.05, sx + 0.05, 3.06, CZ + 0.05, 0x5a616c, F.METAL); b.boxMM(sx - 0.04, 2.98, -hd, sx + 0.04, 3.06, CZ, 0x5a616c, F.METAL); } b.boxMM(x0, 2.98, CZ - 0.05, x1, 3.06, CZ + 0.05, 0x5a616c, F.METAL);
      K.onWall(b, gx, CZ + 0.05, 0, () => { FN.rbox(b, -1.3, 3.15, 0, 1.3, 3.7, 0.05, 0.03, 0xf2c14e); K.word(b, `CAGE ${i + 1}`, 0, 3.3, 0.056, 2.2, 0.26, 0x1a1a1e, false, 1); });
      if (i === 0) { K.pallet(b, x0 + 1.3, -hd + 1.1, 0, 1); K.pallet(b, x0 + 3, -hd + 1.1, 0.05, 0); K.coverCar(b, x0 + 4.8, -hd + 2.6, 0, 0x9a8f86); } if (i === 1) { FN.at(b, x0 + 1.2, 0, -hd + 1.2, 0.3, () => { b.boxMM(-0.5, 0, -0.4, 0.5, 0.9, 0.4, 0x7a5236, F.WOOD); for (let k = 0; k < 5; k++) b.boxMM(-0.42 + k * 0.18, 0.9, -0.3, -0.28 + k * 0.18, 1.02 + (k % 3) * 0.1, 0.3, 0x5a8a5a); }); K.pallet(b, x0 + 3.2, -hd + 1.0, 0, 2); FN.art(b, x0 + 4.9, 0.1, -hd + 0.05, 0, 1.3, 1.7, 4); FN.at(b, x0 + 4.4, 0, -hd + 2.6, 0.5, () => { b.cyl(0, 0, 0, 0.32, 0.8, 24, 0xe9e5da, F.STONE); b.sphere(0, 1.15, 0, 0.24, 0.32, 0.26, 20, 14, 0xe9e5da, F.STONE); }); }
    });
    for (const [x, c] of [[SHELF[0] - 2.2, BLUE], [SHELF[0] + 2.12, BLUE], [SHELF[0] - 0.04, BLUE]]) for (const z of [-hd + 0.04, -hd + 0.64]) b.boxMM(x, 0, z, x + 0.08, 2.2, z + 0.06, c, F.METAL); for (const y of [0.4, 1.1, 1.8]) b.boxMM(SHELF[0] - 2.25, y, -hd, SHELF[0] + 2.25, y + 0.05, -hd + 0.74, STL, F.METAL, { bottom: true }); for (let k = 0; k < 11; k++) if (k !== 5) for (const y of [0.45, 1.85]) b.boxMM(SHELF[0] - 2.1 + k * 0.39, y, -hd + 0.1, SHELF[0] - 1.78 + k * 0.39, y + 0.26 + (k % 3) * 0.05, -hd + 0.6, [0xc49a6c, 0xd8c8a4, 0x8a9aa8][k % 3]); K.onWall(b, SHELF[0], -hd, 0, () => K.plate(b, '14-C', 2.45, 1.3, 0.42, 0xffffff, NVY)); b.boxMM(SHELF[0] - 2.1, 1.74, -hd + 0.66, SHELF[0] + 2.1, 1.78, -hd + 0.72, 0xfff2d6, F.EMIT, { bottom: true });
    // the agents' booth: real glass, a desk, a wall of cameras
    for (const [x0, z0, x1, z1] of BOOTHW) { b.boxMM(x0, 0, z0, x1, 1.05, z1, NVY, F.METAL); b.boxMM(x0 - 0.02, 1.05, z0 - 0.02, x1 + 0.02, 1.12, z1 + 0.02, 0xc3c8ce, F.METAL); K.glass(b, x0 + 0.06, 1.12, z0 + 0.06, x1 - 0.06, 2.6, z1 - 0.06); b.boxMM(x0 - 0.02, 2.6, z0 - 0.02, x1 + 0.02, 2.75, z1 + 0.02, 0xc3c8ce, F.METAL, { bottom: true }); } b.boxMM(bx0, 2.75, -hd, hw, 2.85, bz1, 0x3a4552, F.METAL, { bottom: true }); b.boxMM(14, 2.7, -11.4, 18, 2.74, -11.1, 0xf4f8ff, F.EMIT, { bottom: true }); K.floor(b, bx0 + 0.1, -hd, hw, bz1 - 0.1, 0.02, 0x3a4552, F.CARPET);
    FN.rbox(b, 14, 0.72, -12.7, 18.6, 0.8, -11.9, 0.02, 0x7a5236, F.WOOD); for (const x of [14.1, 16.2, 18.3]) b.boxMM(x, 0, -12.6, x + 0.2, 0.72, -12.0, 0x3a4552, F.METAL); for (let i = 0; i < 3; i++) { K.onWall(b, 14.9 + i * 1.45, -12.55, 0, () => K.monitor(b, 0, 0.95, 0, 1.15, 0.64, i * 3)); b.boxMM(14.7 + i * 1.45, 0.8, -12.2, 15.1 + i * 1.45, 0.82, -12.05, 0x1c1a20); } K.onWall(b, 16.3, -hd, 0, () => { K.videoWall(b, 4, 2, 1.2, 0.68, 1.05); }); K.onWall(b, 16.6, bz1 + 0.1, 0, () => { FN.rbox(b, -1.5, 2.9, 0, 1.5, 3.4, 0.05, 0.03, NVY); K.word(b, 'SECURITY', 0, 3.04, 0.056, 2.6, 0.22, 0xffffff); }); K.onWall(b, hw, -11.5, -PI / 2, () => K.lockers(b, 5, 0x5a6a7a));
    // the camera power box, the intake desk by the door, a trolley, and Biscuit's corner (no dog)
    K.onWall(b, hw, JBOX[1], -PI / 2, () => { FN.rbox(b, -0.65, 0.95, 0, 0.65, 2.35, 0.5, 0.04, 0x9aa2ac, F.METAL); for (let k = 0; k < 7; k++) b.boxMM(-0.62 + k * 0.18, 2.12, 0.5, -0.53 + k * 0.18, 2.24, 0.51, k % 2 ? 0x1a1a1e : 0xf2c14e); b.boxMM(-0.5, 1.1, 0.5, 0.5, 1.95, 0.515, 0x7a828c, F.METAL); b.tri([-0.16, 1.4, 0.52], [0.16, 1.4, 0.52], [0, 1.72, 0.52], 0xf2c14e); K.plate(b, 'CCTV POWER', 2.55, 1.9, 0.36, 0xf2c14e, 0x1a1c22); for (const x of [-0.3, 0.3]) b.cyl(x, 2.35, 0.25, 0.06, HH - 2.4, 10, 0x9aa2ac, F.METAL); });
    K.onWall(b, hw, BED[1], -PI / 2, () => { FN.rbox(b, -0.95, 0, 1.7, 0.95, 0.24, 3.4, 0.1, 0x8a4a34, F.CLOTH); FN.rbox(b, -0.7, 0.16, 1.95, 0.7, 0.28, 3.15, 0.08, 0xe0c49a, F.CLOTH); b.cyl(1.4, 0, 2.6, 0.2, 0.09, 24, 0xc4232b, F.METAL, 'y', 0.16); b.cyl(1.4, 0.05, 2.6, 0.15, 0.02, 20, 0x8a5a34); b.sphere(-1.3, 0.09, 2.2, 0.09, 0.09, 0.09, 14, 10, 0xc6e04a); FN.rbox(b, -0.8, 1.7, 0.02, 0.8, 2.2, 0.06, 0.03, 0xc49a6c, F.WOOD); K.word(b, 'BISCUIT', 0, 1.86, 0.066, 1.4, 0.2, 0xffffff, false, 1); });
    K.desk(b, -4.6, 13.2, PI, { w: 1.8, screens: 1, seed: 2 }); col(-5.5, 12.8, -3.7, 13.6, 0.8); FN.at(b, 13, 0, 12.6, 0.4, () => { b.boxMM(-0.7, 0.3, -0.4, 0.7, 0.36, 0.4, STL, F.METAL); for (const s of [-1, 1]) { b.cyl(s * 0.68, 0.36, 0, 0.02, 0.7, 8, STL, F.METAL); for (const q of [-0.3, 0.3]) b.cyl(s * 0.55 - 0.03, 0.12, q, 0.12, 0.06, 14, 0x1a1a1e, F.RUBBER, 'x'); } b.boxMM(-0.5, 0.36, -0.3, 0.1, 0.72, 0.3, 0xc49a6c); });
    // steel, ducts, light
    K.beams(b, -hw, -hd, hw, hd, HH, 6, 'z', 0x7a808a, 0.5, 0.3); K.duct(b, 'x', -19.6, 19.6, 6.4, 11, 1.1, 0.7); K.pipe(b, 'x', -19.6, 19.6, 6.9, -7.4, 0.12, 0xc4232b); for (const x of [-18, -12, -6, 0, 6, 12]) for (const z of [-3.4, 5]) K.tube(b, x, HH - 0.6, z, 3.4, 'z', 0xf4f8ff); for (const x of [-15, -5, 5]) K.tube(b, x, HH - 0.6, -12, 3, 'x', 0xf4f8ff); for (const x of [-14, 0, 14]) K.tube(b, x, HH - 0.6, 12, 3, 'x', 0xf4f8ff);
    for (let x = -15; x <= 15; x += 10) for (const z of [-11, -1, 9]) lv.lights.push(EV.ox + x, HH - 1.2, EV.oz + z);
  });
  lv.group = new THREE.Group(); lv.group.visible = false; scene.add(lv.group); lv.mesh = K.finish(lv.group, lv.b, { show: true }); lv.b = null;
  // cage 3's gate (swings open) and its collider; the six gold drives; the cameras
  const gb = new GeoBuilder();
  for (let x = 0.05; x < 1.3; x += 0.25) gb.box(x, 0, 0, 0.05, 3.0, 0.05, 0x8a9098, F.METAL);
  gb.box(0.65, 2.9, 0, 1.3, 0.08, 0.08, 0x8a9098, F.METAL); gb.box(0.65, 1.4, 0, 1.3, 0.06, 0.06, 0x8a9098, F.METAL);
  gb.box(1.18, 1.1, 0.06, 0.14, 0.18, 0.08, 0xc8a030, F.METAL); // the padlock
  lv.gate = new THREE.Group(); lv.gate.position.set(EV.ox + GATE3 - 0.65, 0, EV.oz + CZ); lv.gate.add(new THREE.Mesh(gb.build(), MAT.city)); lv.group.add(lv.gate);
  lv.gateCol = col(GATE3 - 0.65, CZ - 0.05, GATE3 + 0.65, CZ + 0.05, 3.0);
  const db = new GeoBuilder();
  for (let i = 0; i < 6; i++) { db.box(SHELF[0] - 1.6 + i * 0.64, 1.15, -hd + 0.38, 0.42, 0.14, 0.3, GOLD, F.METAL); db.box(SHELF[0] - 1.6 + i * 0.64, 1.29, -hd + 0.38, 0.1, 0.012, 0.08, 0xfff2a8, F.EMIT); }
  lv.drives = new THREE.Mesh(db.build(), MAT.city); lv.drives.position.set(EV.ox, 0, EV.oz); lv.group.add(lv.drives);
  const hb = new GeoBuilder();
  hb.box(0, -0.12, -0.05, 0.24, 0.24, 0.5, 0xe8e8e8); hb.box(0, -0.06, 0.2, 0.14, 0.14, 0.05, 0x111111);
  const headGeo = hb.build(), lb = new GeoBuilder(); lb.box(0.09, 0.05, 0.15, 0.06, 0.06, 0.06, 0xff2020, F.EMIT); const ledGeo = lb.build();
  const coneGeo = new THREE.ConeGeometry(Math.tan(CAM_FOV) * CAM_RANGE, CAM_RANGE, 18, 1, true); coneGeo.translate(0, -CAM_RANGE / 2, 0); coneGeo.rotateX(-Math.PI / 2);
  const coneMat = glowMat(0xff3a3a, { transparent: true, additive: true }); coneMat.uniforms.uAlpha.value = 0.05;
  lv.cams = CAMS.map((c) => {
    const g = new THREE.Group(); g.position.set(EV.ox + c.x, c.y, EV.oz + c.z); g.rotation.order = 'YXZ'; g.rotation.set(CAM_PITCH, c.yaw, 0);
    const led = new THREE.Mesh(ledGeo, MAT.city), cone = new THREE.Mesh(coneGeo, coneMat);
    g.add(new THREE.Mesh(headGeo, MAT.city)); g.add(led); g.add(cone); cone.frustumCulled = false;
    lv.group.add(g);
    return { ...c, g, led, cone, sus: 0 };
  });
  return lv;
}

// ---------------------------------------------------------------- the agents: patrol, look, and only then shoot
class FedBrain extends IronBrain {
  constructor(c, group, route, mgr) { super(c, group, null); this.route = route; this.leg = 1 % route.length; this.pause = rand(0.5, 2); this.sus = 0; this.mgr = mgr; this.said = false; this.look = 0; }
  onHurt() { this.mgr.alarm(this.char, 'hurt'); }
  update(dt) {
    const c = this.char, P = G.player, pc = P.char;
    if (c.dead) return;
    if (this.group.alert) { c.pose.activity = null; super.update(dt); return; }
    if (G.cutscene.active) { c.physics(dt, 0, 0); return; }
    c.weapon = null; c.pose.aim = false;
    const R = this.route;
    if (R.length > 1) {
      const n = R[this.leg], dx = n[0] - c.x, dz = n[1] - c.z, d = Math.hypot(dx, dz);
      if (this.pause > 0) { this.pause -= dt; c.physics(dt, 0, 0); c.yaw += angDiff(Math.atan2(dx, dz) + Math.sin(G.t * 0.9) * 0.8, c.yaw) * Math.min(1, dt * 2); }
      else if (d < 0.35) { this.leg = (this.leg + 1) % R.length; this.pause = rand(1.8, 3.4); }
      else { c.physics(dt, dx / d * 1.25, dz / d * 1.25, 6); c.yaw += angDiff(Math.atan2(dx, dz), c.yaw) * Math.min(1, dt * 5); }
    } else { c.physics(dt, 0, 0); c.yaw += angDiff(R[0][2], c.yaw) * Math.min(1, dt * 3); c.pose.activity = R[0][3] || null; }
    if (P.state !== 'alive' || P.interior !== this.mgr.ev) return;
    // what they can see: a cone in front of them, and anyone who walks right into them
    const dx = pc.x - c.x, dz = pc.z - c.z, d = Math.hypot(dx, dz);
    this.seeT -= dt;
    if (this.seeT <= 0) {
      this.seeT = 0.2;
      const ang = Math.abs(angDiff(Math.atan2(dx, dz), c.yaw)), wide = R.length > 1 ? 0.95 : 0.6;
      this.sees = d < 1.6 || (d < 13 && ang < wide && los(c.x, c.y + 1.6, c.z, pc.x, pc.y + 1.2, pc.z));
    }
    if (this.sees) {
      this.sus += dt * (d < 5 ? 2.4 : 1.15);
      if (!this.said && this.sus > 0.3) { this.said = true; G.ui.speech(c, 'Hm? Is somebody there?'); }
    } else this.sus = Math.max(0, this.sus - dt * 0.35);
    if (this.sus >= 1) this.mgr.alarm(c, 'seen');
  }
}

// ---------------------------------------------------------------- the war room's screen, chapters 12 and 13
function slideDecrypt(c, t, k) {
  const { SW, SH } = P2;
  c.fillStyle = '#05070a'; c.fillRect(0, 0, SW, SH);
  c.textAlign = 'left'; c.fillStyle = '#9a8f78'; c.font = 'bold 18px Helvetica'; c.fillText('EQUALIX ARCHIVE · 6 DRIVES MOUNTED', 40, 40);
  for (let i = 0; i < 6; i++) {
    const p = Math.max(0, Math.min(1, k * 6 - i * 0.8)), y = 74 + i * 30;
    c.fillStyle = '#d4af37'; c.font = 'bold 16px Helvetica'; c.fillText(`EQX-0${i + 1}`, 40, y + 10);
    c.fillStyle = '#1a1812'; c.fillRect(120, y, 520, 16); c.fillStyle = p >= 1 ? '#3ad46a' : '#d4af37'; c.fillRect(120, y, 520 * p, 16);
    c.fillStyle = '#e8e4d6'; c.font = '14px Helvetica'; c.fillText(p >= 1 ? 'DECRYPTED' : `${Math.floor(p * 100)}%`, 656, y + 10);
  }
  c.font = '13px monospace'; c.fillStyle = 'rgba(212,175,55,0.55)';
  for (let r = 0; r < 14; r++) { let s = ''; for (let q = 0; q < 26; q++) s += ((Math.floor(t * 20) * 7 + r * 31 + q * 17) % 16).toString(16); c.fillText(s, 760, 40 + r * 16); }
  P2.ticker(c, t, ['Mounting archive', 'Rebuilding ledgers 1994–2026', 'Searching: MERIDIAN PRIVATE TRUST', 'Gustavo says the coffee machine is broken again']);
}
function slideMeridian(c, t, k) {
  const { SW, SH } = P2, on = Math.floor(t * 3) % 2;
  c.fillStyle = '#0a0a0c'; c.fillRect(0, 0, SW, SH);
  c.textAlign = 'left'; c.fillStyle = '#ffd77a'; c.font = '900 34px Georgia, serif'; c.fillText('MERIDIAN PRIVATE TRUST', 40, 52);
  c.fillStyle = '#9a8f78'; c.font = 'bold 15px Helvetica'; c.fillText('WIRE TRANSFER · 3 DAYS BEFORE THE RAID', 40, 84);
  // the money: from Jeffery's escrow, through Meridian, to the bail bond
  const box3 = (x, label, sub, col) => { c.strokeStyle = col; c.lineWidth = 3; c.strokeRect(x, 104, 250, 74); c.fillStyle = col; c.font = 'bold 17px Helvetica'; c.fillText(label, x + 14, 132); c.fillStyle = '#c8ccd6'; c.font = '14px Helvetica'; c.fillText(sub, x + 14, 158); };
  box3(40, 'EQUALIX ESCROW 7', 'Equalix Capital (frozen)', '#d4af37');
  box3(370, 'MERIDIAN PRIVATE TRUST', 'Grand Cayman', '#ffd23f');
  box3(700, 'FED. BAIL BOND', 'Whilliam Whright', '#ff5a5a');
  c.fillStyle = '#e8e4d6'; c.font = 'bold 22px Helvetica';
  for (const x of [296, 626]) { c.fillText('→', x + 22, 142); }
  c.fillStyle = '#ffd77a'; c.font = '900 22px Helvetica'; c.fillText('$50,000,000', 300, 210);
  if (k > 0.5) {
    c.fillStyle = on ? '#ff2a2a' : '#ff6a6a'; c.font = '900 24px Helvetica'; c.fillText('AUTHORISED BY: PRIYA NAIR', 40, 250);
    c.fillStyle = '#c8ccd6'; c.font = '16px Helvetica'; c.fillText('login pnair@equalix.com · Equalix Tower, floor 61, the office with the window', 420, 250);
  }
}
function slideInsider(c, t) {
  const { SW, SH } = P2;
  c.fillStyle = '#0a0b0e'; c.fillRect(0, 0, SW, SH);
  c.strokeStyle = 'rgba(212,175,55,0.12)'; c.lineWidth = 1; for (let x = 0; x < SW; x += 32) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, SH); c.stroke(); }
  c.fillStyle = '#1a2a4a'; c.fillRect(40, 30, 200, 210);
  P2.portrait(c, 140, 96, 84, '#1c1c24', '#a8735a', '#1a1010');
  c.textAlign = 'left'; c.fillStyle = '#9a8f78'; c.font = 'bold 18px Helvetica'; c.fillText('NEXT OPERATION', 270, 44);
  c.fillStyle = '#ffd77a'; c.font = '900 52px Georgia, serif'; c.fillText('INSIDER TRADING', 270, 98);
  c.fillStyle = '#e8e4d6'; c.font = '22px Helvetica'; c.fillText('Target: Priya Nair (alive, and unhurt, please)', 270, 140);
  c.fillStyle = '#b8b2a0'; c.font = '18px Helvetica'; c.fillText('Phone last seen: Brickell Metrorail station', 270, 176); c.fillText('Heading: MIA Airport, one suitcase, no return ticket', 270, 204);
  // the line, with a blip running up it
  c.strokeStyle = '#ff8a2a'; c.lineWidth = 4; c.beginPath(); c.moveTo(980, 240); c.lineTo(980, 150); c.lineTo(900, 150); c.lineTo(900, 40); c.stroke();
  const k = (t * 0.25) % 1, bx = k < 0.45 ? 980 : k < 0.65 ? 980 - (k - 0.45) / 0.2 * 80 : 900, by = k < 0.45 ? 240 - k / 0.45 * 90 : k < 0.65 ? 150 : 150 - (k - 0.65) / 0.35 * 110;
  c.fillStyle = '#fff'; c.beginPath(); c.arc(bx, by, 7, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#ffb36b'; c.font = 'bold 12px Helvetica'; c.fillText('BRICKELL', 990, 244); c.fillText('MIA', 910, 44);
  P2.ticker(c, t, ['Priya Nair: last seen at Brickell station', 'Meridian Private Trust: still nobody has heard of it', 'EQX ▼ 44%', 'Gustavo has the chopper warm']);
}
function slideBoard(c, t) {
  const { SW, SH } = P2;
  c.fillStyle = '#07080b'; c.fillRect(0, 0, SW, SH);
  c.textAlign = 'center'; c.fillStyle = '#ffd77a'; c.font = '900 40px Georgia, serif'; c.fillText('MERIDIAN', SW / 2, 50);
  c.fillStyle = '#9a8f78'; c.font = 'bold 15px Helvetica'; c.fillText('ONE TABLE · SIX CHAIRS · OLDER THAN THE CITY', SW / 2, 82);
  c.fillStyle = '#2a2418'; c.beginPath(); c.ellipse(SW / 2, 178, 250, 48, 0, 0, Math.PI * 2); c.fill();
  const names = ['?', '?', 'WHRIGHT', '?', '?', '?'];
  for (let i = 0; i < 6; i++) {
    const a = Math.PI + (i / 5) * Math.PI, x = SW / 2 + Math.cos(a) * 330, y = 182 + Math.sin(a) * 82 + 40;
    c.fillStyle = names[i] === '?' ? '#3a3326' : '#5a1a1a'; c.fillRect(x - 26, y - 34, 52, 54);
    c.fillStyle = names[i] === '?' ? '#d4af37' : '#ff6a6a'; c.font = 'bold 13px Helvetica'; c.fillText(names[i], x, y + 36);
  }
  c.fillStyle = '#9a8f78'; c.font = 'bold 15px Helvetica'; c.fillText('PLANNING IN PROGRESS' + '.'.repeat(1 + Math.floor(t * 2) % 3), SW / 2, 160);
  P2.ticker(c, t, ['Priya Nair is in the guest room downstairs', 'She takes her coffee black, like her sense of humour', 'Meridian: six chairs, one of them empty now', 'EQX ▼ 44%']);
}

// ---------------------------------------------------------------- Part Two, chapters 12 and 13
export class PartTwo {
  constructor(scene) {
    this.scene = scene;
    this.ev = null;          // the evidence warehouse (built the first time you go in)
    this.run = null;         // the chapter in progress
    this.pickup = null;      // Gustavo is on his way to fly you to the Hollow (after a phone call)
    Object.assign(SLIDES, { decrypt: slideDecrypt, meridian: slideMeridian, insider: slideInsider, board: slideBoard });
    bus.on('missionFailed', (def) => { if (def && (def.id === 'eqx12' || def.id === 'eqx13')) this.endRun(false); });
    bus.on('missionComplete', (def) => { if (def && (def.id === 'eqx12' || def.id === 'eqx13')) this.endRun(true, def); });
    bus.on('gunshot', (sh, x, z, wid) => {
      const r = this.run, W = WEAPONS[wid];
      if (r && r.ch === 12 && sh === G.player.char && G.player.interior === this.ev && !(W && W.melee)) this.alarm(null, 'shot');
    });
  }
  get chapter() { return G.save.data.eqxStory || 0; }
  bind() { if (!H) H = P2; return H; }
  // what the giant screen shows between jobs
  slide() { const k = this.chapter; return k >= 13 ? 'board' : k >= 12 ? 'insider' : null; }
  jeffLines() {
    const k = this.chapter;
    if (k === 12) return [
      "I keep reading the transfer over and over, like the numbers are going to change if I stare at them long enough. They don't.",
      "She had a window office. I picked the view myself. You could see the whole bay from her desk.",
      "Find her for me. Don't hurt her. I just want to hear her say it to my face.",
    ];
    if (k >= 13) return [
      "Priya's in the guest room downstairs. Gustavo made her a sandwich. Gustavo makes everyone a sandwich.",
      "Six chairs around one table, and I never even knew the table existed. Thirty years in this city, and I was never invited.",
      "Get some rest. Meridian knows we're coming now, and I'd rather you were awake when they do.",
    ];
    return null;
  }
  // the Part Two chapter waiting to be briefed in the war room (or by the E at the Hollow)
  nextChapter() {
    const L = G.story && G.story.by.eqx, ch = L && L.current;
    if (!ch || !ch.hollowMeet || !L.unlocked || L.waitT > 0 || G.missions.active || G.cutscene.active) return null;
    return ch;
  }
  start(ch) { const L = G.story.by.eqx; L.armed = false; L.begin(ch); }
  announce() {
    const L = G.story.by.eqx, ch = L.current;
    if (!ch) return;
    const inside = G.player.interior && G.player.interior.hollow;
    G.ui.toast(`🏛️ Equalix · Part Two: "${ch.title}" is ready. Talk to Jeffery in the Planning Room.`, 4200, 'missions');
    G.phone.message('jeffery', inside ? "Come up to the Planning Room whenever you're ready. I've got something on the big screen you need to see."
      : "I've got our next move. Come back to the Hollow, or just call me and Gustavo will come and pick you up in the chopper.", hollowWhere());
  }
  // FaceTiming Jeffery: from the city, he sends Gustavo with the chopper (to brief you, or to bring the drives home)
  callLine(ch) {
    const P = G.player, a = G.missions.active, hollow = P.interior && P.interior.hollow;
    const bringing = a && a.def.id === 'eqx12' && this.run && this.run.stage === 'bring';
    if (!bringing && (a || !ch || !ch.hollowMeet || this.nextChapter() !== ch)) return null;
    if (hollow) return bringing ? null : "I'm downstairs in the Planning Room! Take the elevator to B2, I'll put the kettle on.";
    if (G.police.stars) return "Lose the police first. Gustavo is a wonderful pilot, but he won't land in the middle of a shootout.";
    if (P.char.vehicle && P.char.vehicle.def.fly && !P.char.vehicle.grounded) return 'Land first! Then call me back, and Gustavo will come and get you.';
    this.pickup = { t: 0, bring: bringing };
    return bringing ? "You have them? All six? Stay exactly where you are. Gustavo is on his way with the chopper."
      : "Stay right where you are. Gustavo's bringing the chopper, and he'll have you here before your coffee gets cold.";
  }
  doPickup() {
    const p = this.pickup, P = G.player;
    this.pickup = null;
    if (!p || P.state !== 'alive' || G.cutscene.active) return;
    G.ui.black(true);
    setTimeout(() => {
      if (P.char.vehicle) P.exitVehicle(false);
      G.hollow.toFloor('b2');
      G.ui.black(false);
      G.ui.toast('🚁 Gustavo set the chopper down right next to you, and he didn\'t say a single word the whole way back to the Hollow.', 4200);
      if (p.bring && this.run) this.run.home = true;
      else { const ch = this.nextChapter(); if (ch) setTimeout(() => { if (this.nextChapter() === ch) this.start(ch); }, 1200); }
    }, 1400);
  }
  update(dt) {
    if (this.pickup && !G.facetime.active && (this.pickup.t += dt) > 1.2) this.doPickup();
    const P = G.player, r = this.run;
    if (this.ev) this.ev.group.visible = P.interior === this.ev;
    if (!r) return;
    r.t += dt;
    if (r.ch === 12) this.tick12(dt);
    else this.tick13(dt);
  }
  endRun(ok, def) {
    const r = this.run;
    this.run = null;
    G.ui.robProgress && G.ui.robProgress(null);
    if (!r) return;
    for (const c of r.chars || []) if (c && !c.removed) G.npc.remove(c);
    for (const v of r.vehs || []) if (v && !v.removed && v !== G.player.char.vehicle) G.vehicles.remove(v);
    if (G.crew.get && G.crew.get('priya')) G.crew.remove('priya');
    if (this.ev) this.resetEV();
    if (G.player.interior === this.ev && !ok) G.player.interior = null;
    if (ok && def && def.id === 'eqx12' && r.ghost) setTimeout(() => { G.save.addMoney(25000); G.ui.toast(`👻 Ghost bonus: ${fmtMoney(25000)}. Nobody ever knew you were there.`, 3600); }, 2600);
    if (ok && def && def.id === 'eqx13') setTimeout(() => G.ui.bigText('EQUALIX · PART TWO', GOLDS, 'Six chairs, one table. To be continued.'), 3000);
    if (G.hollow.lv) G.hollow.show(G.hollow.homeSlide());
  }

  // ================================================================ 12 · Cold Storage
  spot() { const s = G.map.spot('fbiev'); if (s) return { x: s.out[0], z: s.out[1], yaw: s.yaw, door: s.door, label: 'Federal Evidence Storage' }; const r = G.map.nearestRoad(-1178, -799); return { x: r.x, z: r.z, yaw: 0, label: 'Federal Evidence Storage' }; }
  ensureEV() { if (!this.ev) this.ev = buildEV(this.scene); return this.ev; }
  resetEV() {
    const ev = this.ev;
    ev.gate.rotation.y = 0; if (!ev.gateCol.on) ev.gateCol = G.city.collider(EV.ox + GATE3 - 0.65, EV.oz + CZ - 0.05, EV.ox + GATE3 + 0.65, EV.oz + CZ + 0.05, 3.0, 'wall', -1);
    ev.drives.visible = true;
    for (const c of ev.cams) { c.led.visible = c.cone.visible = true; c.sus = 0; }
  }
  get coldSteps() {
    if (this._cs) return this._cs;
    const self = this, r = () => self.run || self.start12();
    return (this._cs = [
      { type: 'custom', text: 'Get to the FBI evidence warehouse in the Allapattah Docks', loc: () => self.spot(), onStart: () => r(), update: () => r().inside || r().got },
      { type: 'custom', text: 'Find cage 3, shelf 14-C', noMarker: true, update: () => r().got },
      { type: 'custom', text: 'Get out of the warehouse with the drives', noMarker: true, update: () => !r().inside },
      { type: 'custom', text: 'Lose the feds', noMarker: true, onStart: () => { if (r().alert) G.police.set(3); }, update: (a) => !G.police.stars && a.t > 0.5 },
      { type: 'custom', text: 'Bring the drives home to the Hollow', msg: "You did it! Now bring them home. Fly back, or call me and Gustavo will come and get you.", loc: hollowWhere,
        onStart: () => { r().stage = 'bring'; }, update: () => r().home || self.atHollow() },
      { type: 'custom', text: 'The Hollow', noMarker: true, onStart: () => self.decryptScene(), update: () => r().done },
    ]);
  }
  start12() {
    this.ensureEV(); this.resetEV();
    const group = { alert: false };
    this.run = { ch: 12, t: 0, chars: [], vehs: [], guards: [], group, alert: false, cams: true, got: false, inside: false, ghost: true, waves: [7, 19], stage: 'in', dog: false };
    for (const g of GUARDS) {
      const route = g.route.map((p) => [EV.ox + p[0], EV.oz + p[1], p[2], p[3]]), [x, z] = route[0], i = this.run.guards.length;
      const c = new Character(['cit01', 'cit05', 'cit03'][i % 3], x, z, route[0][2] || 0);
      Object.assign(c, P2.fed(i), { hostile: true, mission: true, keep: true, noCash: false, noCrime: true, gun: g.gun, name: 'FBI agent' });
      c.y = 0; c.health = 100; c.armor = 30;
      c.brain = new FedBrain(c, group, route, this);
      G.npc.add(c); this.run.guards.push(c); this.run.chars.push(c);
    }
    return this.run;
  }
  enterEV() {
    const r = this.run, P = G.player, ev = this.ensureEV(), s = this.spot();
    if (!r) return;
    if (P.char.vehicle) P.exitVehicle(false);
    ev.anchor = [s.x, s.z];
    P.interior = ev;
    P.spawnAt(...ew(DOOR[0], DOOR[1]), Math.PI);
    G.ui.fade(); bus.emit('sound', 'door');
    r.inside = true;
    if (!r.told) { r.told = true; G.ui.toast('🤫 Stay out of the agents\' sight. The cameras feed the booth in the corner: their power box is on the east wall.', 5200); }
  }
  exitEV() {
    const r = this.run, P = G.player, s = this.spot();
    if (P.interior === this.ev) P.interior = null;
    P.spawnAt(s.x, s.z, s.yaw); G.ui.fade(); bus.emit('sound', 'door');
    if (r) {
      r.inside = false;
      if (r.got && !r.alert) G.ui.toast('👻 In and out, and nobody saw a thing. Jeffery is going to love this.', 3600);
      if (r.alert) G.police.set(3);
    }
  }
  alarm(c, why) {
    const r = this.run;
    if (!r || r.ch !== 12 || r.alert) return;
    r.alert = true; r.ghost = false; r.group.alert = true; r.alertT = 0;
    const g = c || r.guards.find((q) => !q.dead);
    if (g) G.ui.speech(g, why === 'cam' ? "Movement on camera! Somebody's in the cages! Lock it down!" : "FBI! Don't move! Hands where I can see them!");
    bus.emit('sound', 'wanted');
    G.ui.toast("🚨 You've been spotted! The alarm is going off, and backup is on its way.", 3800);
  }
  reinforce() {
    const r = this.run;
    for (let i = 0; i < 3; i++) {
      const [x, z] = ew(DOOR[0] + (i - 1) * 1.4, DOOR[1] - 0.6), c = new Character('swat', x, z, Math.PI);
      Object.assign(c, { hostile: true, mission: true, keep: true, noCash: false, noCrime: true, gun: i ? 'smg' : 'rifle', name: 'FBI tactical' });
      c.y = 0; c.health = 110; c.armor = 50;
      c.brain = new IronBrain(c, r.group, null);
      G.npc.add(c); r.chars.push(c);
    }
    G.ui.toast('🚔 FBI tactical team through the front door!', 2400);
  }
  tick12(dt) {
    const r = this.run, P = G.player, pc = P.char, ev = this.ev;
    if (!ev) return;
    // the cameras sweep, and while the power's on they watch
    for (const c of ev.cams) {
      if (!r.cams) continue;
      const yaw = c.yaw + Math.sin(G.t * 0.45 + c.ph) * c.sweep;
      c.g.rotation.y = yaw;
      c.led.visible = c.sus > 0.05 ? Math.floor(G.t * 8) % 2 === 0 : Math.floor(G.t * 1.5) % 2 === 0;
      if (r.alert || P.interior !== ev || P.state !== 'alive') continue;
      const cx = EV.ox + c.x, cz = EV.oz + c.z, tx = pc.x - cx, ty = pc.y + 1.1 - c.y, tz = pc.z - cz, d = Math.hypot(tx, ty, tz);
      const fx = Math.sin(yaw) * Math.cos(CAM_PITCH), fy = -Math.sin(CAM_PITCH), fz = Math.cos(yaw) * Math.cos(CAM_PITCH);
      const seen = d < CAM_RANGE && (tx * fx + ty * fy + tz * fz) / d > Math.cos(CAM_FOV) && los(cx, c.y - 0.3, cz, pc.x, pc.y + 1.1, pc.z);
      c.sus = seen ? c.sus + dt * 1.25 : Math.max(0, c.sus - dt * 0.5);
      if (c.sus >= 1) this.alarm(r.guards[2] && !r.guards[2].dead ? r.guards[2] : null, 'cam');
    }
    if (r.alert) {
      r.alertT += dt;
      while (r.waves.length && r.alertT > r.waves[0] && P.interior === ev) { r.waves.shift(); this.reinforce(); }
    }
    const a = G.missions.active;
    if (!a || a.def.id !== 'eqx12' || P.state !== 'alive' || G.cutscene.active) return;
    // outside: the door
    if (!P.interior) {
      const s = this.spot();
      if (!r.got && !pc.vehicle && dist(pc.x, pc.z, s.x, s.z) < 3) G.places.setPrompt('🚪 Slip inside (Federal Evidence Storage)', () => this.enterEV(), [s.x, s.z]);
      return;
    }
    if (P.interior !== ev) return;
    // the objective line keeps you posted
    if ((r.objT = (r.objT || 0) - dt) <= 0) {
      r.objT = 0.25;
      const watch = !r.alert && r.cams && ev.cams.some((c) => c.sus > 0.05), hunt = !r.alert && r.guards.some((g) => !g.dead && g.brain.sus > 0.05);
      const what = r.got ? 'Get out of the warehouse with the drives' : r.gateOpen ? 'Take the drives from shelf 14-C' : 'Find cage 3, shelf 14-C';
      G.ui.objective(r.alert ? `${what} · 🚨 ALARM` : watch ? `${what} · 📹 a camera has you!` : hunt ? `${what} · 👀 someone's looking your way` : `${what}${r.cams ? ' · 📹 cameras on' : ' · cameras off'}`);
    }
    const lx = pc.x - EV.ox, lz = pc.z - EV.oz, near = (p, rad) => Math.hypot(lx - p[0], lz - p[1]) < rad;
    if (!r.dog && near(BED, 2.4)) { r.dog = true; G.ui.toast('🐕 A dog bed, a bowl, and a sign that says BISCUIT. No dog anywhere. Jeffery did say "probably".', 4200); }
    if (P.activity) return;
    if (near(DOOR, 1.8)) { G.places.setPrompt(r.got ? '🚪 Leave' : '🚪 Leave (the drives are still in here)', () => this.exitEV()); return; }
    if (r.cams && near(JBOX, 1.8)) {
      G.places.setPrompt('✂️ Cut the camera power', () => { P.activity = { type: 'type', t: 0, dur: 2.2, progress: true, label: 'Cutting the CCTV feed', onDone: () => {
        r.cams = false; bus.emit('sound', 'click');
        for (const c of ev.cams) { c.led.visible = c.cone.visible = false; c.sus = 0; }
        G.ui.toast('📹 The cameras are dark. The agent in the booth thinks his monitors are broken again.', 3600);
      } }; });
      return;
    }
    if (!r.gateOpen && near([GATE3, CZ + 0.9], 1.7)) {
      G.places.setPrompt('✂️ Cut the padlock on cage 3', () => { P.activity = { type: 'kneel', t: 0, dur: 3, progress: true, label: 'Cutting the padlock', onDone: () => {
        r.gateOpen = true; bus.emit('sound', 'click');
        G.city.removeCollider(ev.gateCol); ev.gate.rotation.y = -1.9;
        G.ui.toast('🔓 Cage 3 is open.', 2000);
      } }; });
      return;
    }
    if (r.gateOpen && !r.got && near(SHELF, 2.0)) {
      G.places.setPrompt("💾 Take Jeffery's hard drives", () => { P.activity = { type: 'grab', t: 0, dur: 1.4, progress: true, label: 'Taking the drives', onDone: () => {
        r.got = true; ev.drives.visible = false; bus.emit('sound', 'cash');
        G.ui.toast('💾 Six hard drives in solid gold cases. He really did have them made in gold.', 3600);
      } }; });
    }
  }
  atHollow() {
    const P = G.player, pc = P.char, v = pc.vehicle;
    if (P.interior && P.interior.hollow) return true;
    return dist(pc.x, pc.z, P2.HX, P2.HZ) < HOLLOW.r + 14 && (!v || !v.def.fly || v.grounded || v.y < 3);
  }
  // back at the Hollow: the drives on the big screen, and the name nobody wanted to see
  decryptScene() {
    const r = this.run, P = G.player, pc = P.char, self = this, Hh = this.bind(), hl = G.hollow;
    if (!r) return;
    if (pc.vehicle) P.exitVehicle(false);
    if (G.metro) G.metro.leave();
    hl.toFloor('b2');
    const lv = hl.ensure(), b2 = lv.b2, B2 = { ox: Hh.B2.ox - 5.6, oz: Hh.B2.oz }, A3 = (x, y, z) => [B2.ox + x + (z < -11 ? 5.6 : 0), y, B2.oz + z], at = (x, z) => [B2.ox + x, B2.oz + z];
    const face = (c, x, z) => { c.yaw = Math.atan2(B2.ox + x - c.x, B2.oz + z - c.z); };
    const { cut, glide, dolly, talk, go, tw8, until, ease, easeOut } = Hh;
    hl.dropJeff();
    hl.lightsOn(b2, 4); hl.show('next');
    G.cutscene.play('eqxdecrypt', function* () {
      const CS = this;
      const j = CS.spawnChar(Hh.JEFF.model, ...at(1.4, -3.2), Math.PI, Hh.JEFF); j.y = 0; j.voice = 'jeffery';
      Object.assign(pc, { x: B2.ox + 0.2, z: B2.oz + 11.4, y: 0, yaw: Math.PI, hidden: false }); pc.pose.state = 'stand'; pc.pose.activity = 'carry';
      bus.emit('sound', 'elevator');
      // 1. out of the elevator with the case; Jeffery turns round and hurries over
      cut(CS, ...A3(-2.6, 1.7, 3.2), ...A3(0.2, 1.3, 9.6));
      const wp = go(CS, pc, ...at(0.2, 3.4), 1.5, 7);
      yield 1.0;
      face(j, 0.2, 3.4); j.pose.activity = 'wave';
      yield* talk(CS, J, 'Is that them? Tell me that\'s them!', 0.1);
      j.pose.activity = null;
      const wj = go(CS, j, ...at(0.4, 1.9), 3.6, 4);
      yield until(() => wp() && wj(), 6);
      face(pc, 0.4, 1.9); face(j, 0.2, 3.4); pc.pose.activity = 'grab';
      cut(CS, ...A3(2.6, 1.75, 2.0), ...A3(0.3, 1.45, 2.7)); glide(CS, ...A3(2.3, 1.7, 2.4), ...A3(0.3, 1.45, 2.7), 0.3);
      j.pose.activity = 'talk'; j.pose.style = 0;
      yield* talk(CS, J, 'All six! Oh, look at them. I know it\'s silly, but I actually missed them. Thirty years of my life, in six little gold boxes.');
      pc.pose.activity = null;
      yield* talk(CS, you(), 'The FBI kept them in a cage next to a dog bed. There was no dog.');
      j.pose.activity = 'shrug';
      yield* talk(CS, J, 'There\'s never a dog. They just put the bed out to make people nervous. It works on me every time.');
      // 2. the drives on the screen
      const wj2 = go(CS, j, ...at(-0.8, -4.6), 1.5, 5), wp2 = go(CS, pc, ...at(1.6, -3.2), 1.4, 6);
      dolly(CS, [...A3(0, 2.2, 6.8), ...A3(0, 3.6, -13.8)], [...A3(0, 2.8, 2.8), ...A3(0, 4.4, -13.8)], 6, ease);
      yield until(() => wj2() && wp2(), 6);
      face(j, 0, -13.8); face(pc, 0, -13.8); j.pose.activity = 'type';
      bus.emit('sound', 'ping');
      const dk = tw8(CS, 0, 1, 5.5, (k) => hl.show('decrypt', k));
      yield* talk(CS, J, 'Let\'s see who\'s been reading my mail. Meridian Private Trust. Come on, come on, show me who you are...', 0.2);
      yield dk;
      hl.show('meridian', 0); bus.emit('sound', 'ping');
      cut(CS, ...A3(-3.4, 1.9, -1.2), ...A3(-1.5, 3.9, -13.8));
      yield 1.6;
      j.pose.activity = 'think';
      cut(CS, ...A3(-1.9, 1.72, -2.6), ...A3(-0.8, 1.6, -4.6)); glide(CS, ...A3(-1.7, 1.7, -3.0), ...A3(-0.8, 1.6, -4.6), 0.25);
      yield* talk(CS, J, 'Escrow seven. That\'s... that\'s my money. That\'s my own account. Whilliam walked out of jail on fifty million dollars of MY money?', 0.4);
      tw8(CS, 0, 1, 0.6, (k) => hl.show('meridian', 0.5 + k * 0.5));
      bus.emit('sound', 'wanted');
      cut(CS, ...A3(2.4, 2.4, -2.0), ...A3(-2.0, 3.0, -13.8));
      yield 1.8;
      cut(CS, ...A3(2.6, 1.74, -1.6), ...A3(1.6, 1.56, -3.2));
      face(pc, -0.8, -4.6);
      yield* talk(CS, you(), 'Authorised by Priya Nair. Your inside man.');
      // 3. Jeffery takes it badly, quietly
      face(j, 1.6, -3.2); j.pose.activity = 'facepalm';
      dolly(CS, [...A3(0.3, 1.7, -2.2), ...A3(-0.8, 1.6, -4.6)], [...A3(-0.1, 1.68, -3.1), ...A3(-0.8, 1.62, -4.6)], 7, easeOut);
      yield* talk(CS, J, 'I gave her an office. With a window! I told her she was the smartest person in either of our companies, and I meant every single word of it.', 0.5);
      j.pose.activity = 'listen';
      yield* talk(CS, J, 'She never left Whilliam at all, did she? She just found a richer man to rob. And the richer man was me.');
      cut(CS, ...A3(0.6, 1.75, -0.4), ...A3(1.6, 1.55, -3.2));
      pc.pose.activity = 'shrug';
      yield* talk(CS, you(), 'So Meridian is her?');
      pc.pose.activity = null;
      j.pose.activity = 'talk'; j.pose.style = 2;
      cut(CS, ...A3(1.4, 1.75, -2.0), ...A3(-0.8, 1.6, -4.6));
      yield* talk(CS, J, 'No. Priya is far too careful to be doing this on her own. Meridian is whoever she\'s working for. She\'s just the one who signs the paperwork.');
      j.pose.style = 3;
      yield* talk(CS, J, 'Find her for me. I don\'t want her hurt. I want her sitting right here, in this room, explaining herself to my face.', 0.4);
      // 4. her file on the screen, the two of them in front of it
      hl.show('insider'); bus.emit('sound', 'ping');
      face(j, 0, -13.8); face(pc, 0, -13.8); j.pose.activity = 'point';
      CS.say(null);
      dolly(CS, [...A3(0.4, 1.9, 2.6), ...A3(0, 4.0, -13.8)], [...A3(0, 6.4, 11.6), ...A3(0, 3.4, -12)], 6.5, ease);
      yield 6.2;
    }, () => {
      hl.lightsOn(b2, 4); hl.show('insider');
      P.interior = b2; hl.vis();
      P.spawnAt(...at(1.6, -1.2), Math.PI);
      hl.jeffAt = [-0.8, -4.6];
      if (self.run) self.run.done = true;
      G.save.dirty();
    });
  }

  // ================================================================ 13 · Insider Trading
  get insiderSteps() {
    if (this._is) return this._is;
    const self = this, r = () => self.run || self.start13();
    return (this._is = [
      { type: 'custom', text: "Catch Priya's train: be on a platform towards MIA Airport when it pulls in, or beat it to the airport", msg: "Her train is heading for the airport. Any platform towards MIA will do, as long as you're standing on it when her train pulls in!",
        loc: () => self.miaDoor(), onStart: () => r(), update: () => r().caught },
      { type: 'custom', text: "Keep Priya alive: take out Meridian's people", noMarker: true, update: () => r().cleared },
      { type: 'custom', text: 'Take Priya down to the street (the lift by the glass bridge)', noMarker: true, loc: () => self.liftSpot(), update: () => r().street },
      { type: 'custom', text: "Get Priya to Gustavo's chopper", loc: () => self.heliSpot(), onStart: () => self.callHeli(), update: () => r().aboard },
      { type: 'custom', text: 'The Hollow', noMarker: true, onStart: () => self.tableScene(), update: () => r().done },
    ]);
  }
  miaDoor() { const st = railPath().stations[0], k = st.kiosk; return k ? { x: k.door.x, z: k.door.z, label: 'MIA Airport station' } : { x: st.x, z: st.z, label: 'MIA Airport station' }; }
  // which train she's on: the next one through Brickell that gets to the airport in four minutes or more (it's either
  // pulling into Brickell to pick her up, or has just left with her on it)
  start13() {
    const M = G.metro, T = M.tt.T, e = M.tt.ev['0:1'];
    for (const t of M.trains) M.state(t);
    let best = 0, be = 1e9;
    for (let k = 0; k < M.trains.length; k++) {
      const eta = (((e.t0 - M.trains[k].ct) % T) + T) % T;
      if (eta >= 240 && eta < be) { be = eta; best = k; }
    }
    this.run = { ch: 13, t: 0, chars: [], vehs: [], k: best, caught: false, cleared: false, street: false, aboard: false, done: false, at: null, seenMIA: false };
    return this.run;
  }
  herTrain() { const r = this.run; return r && G.metro.trains[r.k]; }
  etaMIA() { const M = G.metro, t = this.herTrain(), T = M.tt.T, e = M.tt.ev['0:1']; return (((e.t0 - t.ct) % T) + T) % T; }
  tick13(dt) {
    const r = this.run, P = G.player, pc = P.char, M = G.metro, a = G.missions.active;
    if (!a || a.def.id !== 'eqx13' || P.state !== 'alive') return;
    const st = M.P.stations, t = this.herTrain();
    if (!r.caught) {
      const open = M.doorsOpen(t), eta = this.etaMIA();
      if ((r.objT = (r.objT || 0) - dt) <= 0) {
        r.objT = 0.25;
        const where = t.stop >= 0 ? `at ${stationName(st[t.stop].name)}` : `next stop ${stationName(st[M.nextStation(t)].name)}`;
        G.ui.objective(`Catch Priya's train · ${where} · ${t.stop === 0 ? 'at the airport NOW' : 'airport in ' + Math.floor(eta / 60) + ':' + String(Math.floor(eta % 60)).padStart(2, '0')}`);
        G.ui.missionTimer(t.stop === 0 && open ? Math.max(0, open.t1 - 1.2 - t.ct) : eta + 16);
      }
      if (G.cutscene.active) return;
      // caught: she steps off where you're standing (a platform her train stops at, her own carriage, or the airport lift)
      if (open) {
        const w = M.where, onIt = M.riding && M.riding.k === r.k;
        const onPlat = w && w.f >= G.frame - 2 && w.j === t.stop && w.d === t.d;
        const atLift = t.stop === 0 && pc.y < 3 && st[0].kiosk && dist(pc.x, pc.z, st[0].kiosk.door.x, st[0].kiosk.door.z) < 8;
        if (onIt || onPlat || atLift) { r.caught = true; G.ui.missionTimer(-1); this.platformScene(t.stop, t.d); return; }
        if (t.stop === 0) r.seenMIA = true;
      } else if (r.seenMIA) { G.missions.fail("Priya's train got to the airport first. She's through security and gone."); return; }
      return;
    }
    if (r.fight && !r.cleared) {
      const alive = r.foes.filter((c) => !c.dead).length;
      G.ui.objective(`Keep Priya alive: take out Meridian's people (${alive} left)`);
      if (!alive && r.wave2) { r.cleared = true; this.afterFight(); }
      else if ((!alive || r.t - r.fightT > 14) && !r.wave2) { r.wave2 = true; this.meridianWave(3, r.wave2Lift); }
    }
    if (r.cleared && !r.street && pc.y < 3 && !M.riding) { const k = st[r.at.j].kiosk; if (k && dist(pc.x, pc.z, k.door.x, k.door.z) < 14) { r.street = true; G.ui.toast('🚁 Jeffery: "Gustavo is setting down right next to the station. Go!"', 3200); } }
    if (r.heli && !r.aboard && !pc.vehicle && dist(pc.x, pc.z, r.heli.x, r.heli.z) < 7) r.aboard = true;
  }
  liftSpot() { const r = this.run; if (!r || !r.at) return null; const st = G.metro.P.stations[r.at.j], c = G.metro.P.at(st.s + st.kiosk.ku, r.at.d * 5.0); return { x: c.x, z: c.z, label: 'Station lift' }; }
  // on the platform: Priya steps off the train, and the two of you finally talk
  platformScene(j, d) {
    const r = this.run, P = G.player, pc = P.char, M = G.metro, self = this, Hh = this.bind();
    if (M.riding) M.leave();
    r.at = { j, d };
    const st = M.P.stations[j], c0 = M.P.at(st.s), fx = c0.dx, fz = c0.dz, rx = -c0.dz, rz = c0.dx;
    const W = (u, off, y = PLAT_Y) => [c0.x + fx * u + rx * off, y, c0.z + fz * u + rz * off];
    const at2 = (u, off) => { const p = W(u, off); return [p[0], p[2]]; };
    const { cut, glide, dolly, talk, go, until, ease, easeOut } = Hh;
    const D = d;
    // she's in the middle car (the train stops centred on the platform), the doors open on our side
    const pr = r.priya = new Character(PRIYA.model, ...at2(0.5, D * 2.9), Math.atan2(rx * D, rz * D));
    Object.assign(pr, PRIYA, { keep: true, noCash: true, invulnerable: true, mission: true, friendly: true, noCrime: true, name: PRI });
    pr.y = PLAT_Y + 0.02; pr.brain = { update: (dt) => { if (!G.cutscene.active) pr.physics(dt, 0, 0); } };
    G.npc.add(pr); r.chars.push(pr);
    const face = (ch, u, off) => { const [x, z] = at2(u, off); ch.yaw = Math.atan2(x - ch.x, z - ch.z); };
    G.cutscene.play('eqxplatform', function* () {
      const CS = this;
      Object.assign(pc, { x: at2(7, D * 4.2)[0], z: at2(7, D * 4.2)[1], y: PLAT_Y + 0.02, hidden: false, vx: 0, vz: 0 }); pc.pose.state = 'stand'; pc.pose.activity = null; pc.weapon = null;
      face(pc, 0.5, D * 3.6);
      // 1. the doors open: she steps out with her suitcase, looking at her phone
      cut(CS, ...W(-6, D * 5.4, PLAT_Y + 1.6), ...W(0.5, D * 3.2, PLAT_Y + 1.3)); glide(CS, ...W(-5, D * 5.2, PLAT_Y + 1.6), ...W(0.5, D * 3.4, PLAT_Y + 1.3), 0.25);
      pr.pose.phoneOut = true;
      const ws = go(CS, pr, ...at2(1.2, D * 3.9), 1.3, 4);
      yield until(ws, 4);
      yield 0.4;
      face(pr, 7, D * 4.2); pr.pose.phoneOut = false;
      cut(CS, ...W(5.2, D * 3.0, PLAT_Y + 1.7), ...W(1.2, D * 3.9, PLAT_Y + 1.55));
      yield 0.6;
      yield* talk(CS, PRI, 'Of course it\'s you. Jeffery always did send you to do the things he couldn\'t face doing himself.');
      cut(CS, ...W(2.2, D * 3.2, PLAT_Y + 1.7), ...W(7, D * 4.2, PLAT_Y + 1.55));
      yield* talk(CS, you(), 'Meridian Private Trust. Fifty million dollars out of Jeffery\'s escrow, with your name on the transfer.');
      // 2. she doesn't deny it
      cut(CS, ...W(4.6, D * 5.3, PLAT_Y + 1.65), ...W(1.2, D * 3.9, PLAT_Y + 1.5)); glide(CS, ...W(4.0, D * 5.1, PLAT_Y + 1.62), ...W(1.2, D * 3.9, PLAT_Y + 1.5), 0.2);
      pr.pose.activity = 'shrug';
      yield* talk(CS, PRI, 'Jeffery\'s money got Whilliam out. Isn\'t that funny? I thought it was funny. I laughed for about a week.');
      pr.pose.activity = 'talk'; pr.pose.style = 1;
      yield* talk(CS, PRI, 'Do you know what it\'s like working for men like Whilliam and Jeffery? They never look at you. Not once. So after a while, you start looking at everything they own.');
      cut(CS, ...W(2.0, D * 3.0, PLAT_Y + 1.72), ...W(7, D * 4.2, PLAT_Y + 1.55));
      yield* talk(CS, you(), 'And Meridian? Who are they?');
      pr.pose.activity = 'think';
      dolly(CS, [...W(4.4, D * 3.2, PLAT_Y + 1.7), ...W(1.2, D * 3.9, PLAT_Y + 1.55)], [...W(2.9, D * 3.5, PLAT_Y + 1.66), ...W(1.2, D * 3.9, PLAT_Y + 1.58)], 9, easeOut);
      yield* talk(CS, PRI, 'Meridian isn\'t a company. It\'s a table. Six chairs, six very old families, and they owned this city before your grandparents were born.', 0.3);
      yield* talk(CS, PRI, 'Whilliam has a chair. Jeffery has spent thirty years trying to buy one, and he doesn\'t even know it exists. They offered me a seat for the price of one Equalix.', 0.3);
      // 3. the lift pings behind her: men in black suits
      bus.emit('sound', 'ping');
      const k = st.kiosk, lift = at2(k.ku, D * 5.0);
      r.foes = []; r.wave2Lift = lift; r.along = [fx, fz];
      const mk = (i) => { const c = CS.spawnChar('cit04', lift[0] + (i - 1) * 1.1 * fx, lift[1] + (i - 1) * 1.1 * fz, Math.atan2(-rx * D, -rz * D), SUIT); c.y = PLAT_Y + 0.02; c.gun = i === 1 ? 'smg' : 'pistol'; return c; };
      const suits = [mk(0), mk(1), mk(2)];
      cut(CS, ...W(k.ku - 6, D * 3.4, PLAT_Y + 1.6), ...W(k.ku, D * 5.0, PLAT_Y + 1.4));
      for (const s of suits) go(CS, s, ...at2(k.ku + (s === suits[0] ? -2.4 : s === suits[1] ? 0 : 2.4), D * 4.2), 1.4, 3);
      yield 1.6;
      face(pr, k.ku, D * 4.6); pr.pose.activity = null;
      cut(CS, ...W(-0.4, D * 3.2, PLAT_Y + 1.62), ...W(1.2, D * 3.9, PLAT_Y + 1.6));
      yield* talk(CS, PRI, 'Oh, no. No, no. Those aren\'t Jeffery\'s people.', 0.1);
      yield* talk(CS, PRI, 'They\'re not here for you. They\'re here for me. Meridian doesn\'t leave loose ends, and I just became one!', 0.1);
      suits[0].weapon = 'pistol'; suits[0].pose.aim = true;
      cut(CS, ...W(k.ku - 3, D * 3.0, PLAT_Y + 1.5), ...W(k.ku, D * 4.2, PLAT_Y + 1.5));
      yield 0.8;
      CS.say(null);
    }, (skip) => {
      // everyone where the fight starts: the suits by the lift (real ones now), Priya down behind a bench
      Object.assign(pc, { x: at2(7, D * 4.2)[0], z: at2(7, D * 4.2)[1], y: PLAT_Y + 0.02 }); pc.hidden = false;
      const [px, pz] = at2(3.5, D * 5.2); pr.x = px; pr.z = pz; pr.y = PLAT_Y + 0.02; pr.pose.activity = 'kneel';
      P.camYaw = Math.atan2(c0.dx * Math.sign(st.kiosk.ku - 7), c0.dz * Math.sign(st.kiosk.ku - 7));
      r.along = [fx, fz]; self.meridianWave(3, r.wave2Lift || at2(st.kiosk.ku, D * 5.0));
      r.fight = true; r.fightT = r.t;
      void skip;
    });
  }
  meridianWave(n, lift) {
    const r = this.run, group = r.mgroup || (r.mgroup = { alert: true });
    r.foes = r.foes || [];
    for (let i = 0; i < n; i++) {
      // they step out of the lift in a line along the platform (it's only three metres deep: no stepping off the back)
      const [ax, az] = r.along || [1, 0], c = new Character('cit04', lift[0] + ax * (i - 1) * 1.1, lift[1] + az * (i - 1) * 1.1, 0);
      Object.assign(c, SUIT, { hostile: true, mission: true, keep: true, noCash: false, noCrime: true, gun: i === 1 ? 'smg' : 'pistol', name: 'Meridian security' });
      c.y = PLAT_Y + 0.02; c.health = 110; c.armor = 40;
      c.brain = new IronBrain(c, group, null);
      G.npc.add(c); r.foes.push(c); r.chars.push(c);
    }
    if (r.wave2) G.ui.toast('🛗 The lift pings again. More of them!', 2200);
  }
  afterFight() {
    const r = this.run, pr = r.priya;
    if (!pr || pr.removed) return;
    pr.pose.activity = null;
    G.crew.add('priya', PRIYA.model, { char: pr });
    G.ui.speech(pr, "Okay. Okay. You saved my life, so I suppose I'm coming with you. Please tell me Jeffery has a car.");
    setTimeout(() => G.facetime.call('jeffery', ["Is she alright? Is she hurt? Don't answer that, just get her out of there.", "Take her down to the street. Gustavo is bringing the chopper right to the station."], null), 2600);
  }
  // Gustavo's chopper: on the nearest clear patch of ground by the station
  heliSpot() { const r = this.run; return r && r.heli ? { x: r.heli.x, z: r.heli.z, label: "Gustavo's chopper" } : null; }
  callHeli() {
    const r = this.run, st = G.metro.P.stations[r.at.j], k = st.kiosk, o = { x: 0, z: 0, nx: 0, nz: 0, hit: 0 };
    let spot = null;
    for (let rad = 16; rad < 90 && !spot; rad += 5) for (let a = 0; a < 16 && !spot; a++) {
      const x = k.door.x + Math.cos(a / 16 * Math.PI * 2) * rad, z = k.door.z + Math.sin(a / 16 * Math.PI * 2) * rad;
      if (G.map.groundY(x, z) < -0.5) continue;
      if (G.city.collideCircle(x, z, 6.5, 0.4, o)) continue;
      if ((G.map.roadRects || []).some((q) => x > q.x0 - 2 && x < q.x1 + 2 && z > q.z0 - 2 && z < q.z1 + 2)) continue;
      spot = [x, z];
    }
    spot = spot || [k.door.x + 20, k.door.z];
    const v = G.vehicles.spawn('halcyon', spot[0], spot[1], 0, GOLD);
    if (v) { Object.assign(v, { keep: true, mission: true, noEnter: true, static: true, eqx: true }); r.vehs.push(v); r.heli = v; }
    G.minimap.setRoute(spot[0], spot[1], "Gustavo's chopper");
  }
  // back at the Hollow: Priya at the table, Jeffery across from her
  tableScene() {
    const r = this.run, P = G.player, pc = P.char, self = this, Hh = this.bind(), hl = G.hollow;
    if (!r) return;
    if (pc.vehicle) P.exitVehicle(false);
    G.crew.remove('priya', true);
    hl.toFloor('b2');
    const lv = hl.ensure(), b2 = lv.b2, B2 = { ox: Hh.B2.ox - 5.6, oz: Hh.B2.oz }, A3 = (x, y, z) => [B2.ox + x + (z < -11 ? 5.6 : 0), y, B2.oz + z], at = (x, z) => [B2.ox + x, B2.oz + z];
    const face = (c, x, z) => { c.yaw = Math.atan2(B2.ox + x - c.x, B2.oz + z - c.z); };
    const { cut, glide, dolly, talk, go, until, ease, easeOut } = Hh;
    hl.dropJeff(); hl.lightsOn(b2, 4); hl.show('insider');
    G.ui.toast('🚁 Gustavo flew the three of you back over the Everglades. Priya didn\'t say a word the whole way.', 3600);
    G.cutscene.play('eqxtable', function* () {
      const CS = this;
      const pr = r.priya && !r.priya.removed ? r.priya : CS.spawnChar(PRIYA.model, 0, 0, 0, PRIYA);
      Object.assign(pr, { x: B2.ox + 0, z: B2.oz + 1.6, y: 0, yaw: Math.PI, hidden: false }); pr.brain = null; pr.pose.state = 'stand'; pr.pose.activity = 'listen';
      const j = CS.spawnChar(Hh.JEFF.model, ...at(0.2, -4.4), 0, Hh.JEFF); j.y = 0; j.voice = 'jeffery';
      Object.assign(pc, { x: B2.ox + 2.6, z: B2.oz + 2.4, y: 0, hidden: false }); pc.pose.state = 'stand'; pc.pose.activity = null; face(pc, 0, 1.6);
      // 1. Jeffery walks round the table to her
      cut(CS, ...A3(-3.2, 1.6, 4.6), ...A3(0, 1.0, 1.4));
      const wj = go(CS, j, ...at(0.2, -0.6), 1.2, 6);
      yield until(wj, 5);
      face(j, 0, 1.6); j.pose.activity = 'listen';
      cut(CS, ...A3(0.9, 1.5, 3.6), ...A3(0.2, 1.6, -0.6));
      yield* talk(CS, J, 'Hello, Priya.', 0.4);
      cut(CS, ...A3(-0.6, 1.62, -1.5), ...A3(0, 1.1, 1.6));
      yield* talk(CS, PRI, 'Jeffery. Nice bunker. It\'s very... you.');
      cut(CS, ...A3(0.6, 1.5, 3.4), ...A3(0.2, 1.62, -0.6)); glide(CS, ...A3(0.5, 1.52, 3.0), ...A3(0.2, 1.62, -0.6), 0.2);
      yield* talk(CS, J, 'Why?', 0.6);
      cut(CS, ...A3(-0.7, 1.62, -1.3), ...A3(0, 1.1, 1.6)); dolly(CS, [...A3(-0.7, 1.62, -1.3), ...A3(0, 1.1, 1.6)], [...A3(-0.4, 1.4, -0.4), ...A3(0, 1.12, 1.6)], 9, easeOut);
      pr.pose.activity = 'sittalk';
      yield* talk(CS, PRI, 'Because you were going to lose, Jeffery. You were always going to lose. I just made sure I wasn\'t standing next to you when it happened.');
      cut(CS, ...A3(1.6, 1.6, 2.6), ...A3(0.2, 1.62, -0.6));
      j.pose.activity = 'talk'; j.pose.style = 1;
      yield* talk(CS, J, 'I gave you an office with a window.', 0.5);
      cut(CS, ...A3(-0.6, 1.62, -1.5), ...A3(0, 1.1, 1.6));
      yield* talk(CS, PRI, 'You gave me a window. They offered me a chair at the table.');
      // 2. you remind her how that went
      cut(CS, ...A3(-1.8, 1.6, 0.2), ...A3(2.6, 1.6, 2.4));
      pc.pose.activity = 'shrug';
      yield* talk(CS, you(), 'And then they sent six men to make sure you never got to sit in it.');
      pc.pose.activity = null; pr.pose.activity = 'sit';
      cut(CS, ...A3(-0.4, 1.5, -0.2), ...A3(0, 1.12, 1.6));
      yield 1.0;
      yield* talk(CS, PRI, '...Yes. They did.', 0.6);
      // 3. Jeffery, softer: a common enemy
      j.pose.activity = 'talk'; j.pose.style = 3;
      dolly(CS, [...A3(1.4, 1.65, 2.8), ...A3(0.2, 1.62, -0.6)], [...A3(0.9, 1.65, 1.9), ...A3(0.2, 1.64, -0.6)], 8, ease);
      yield* talk(CS, J, 'Then it seems the three of us have the same problem. Tell me about this table, Priya. Tell me everything. Start with the chairs.');
      pr.pose.activity = 'sittalk';
      cut(CS, ...A3(-0.6, 1.62, -1.5), ...A3(0, 1.1, 1.6));
      yield* talk(CS, PRI, 'You\'re going to need a bigger screen.', 0.3);
      // 4. the table on the screen
      hl.show('board'); bus.emit('sound', 'ping');
      face(j, 0, -13.8); j.pose.activity = 'point';
      CS.say(null);
      dolly(CS, [...A3(0, 1.8, 4.6), ...A3(0, 4.0, -13.8)], [...A3(0, 6.6, 12.2), ...A3(0, 3.4, -12)], 7, ease);
      yield 6.6;
    }, () => {
      hl.lightsOn(b2, 4); hl.show('board');
      P.interior = b2; hl.vis();
      P.spawnAt(...at(2.4, 2.6), Math.PI);
      hl.jeffAt = [0.2, -0.6];
      if (r.priya && !r.priya.removed) G.npc.remove(r.priya);
      if (self.run) self.run.done = true;
      G.save.dirty();
    });
  }
}

// ---------------------------------------------------------------- the chapters (EQX in equalix.js picks them up)
const brief = (ch, done) => G.p2.brief(ch, done);
export const COLD_STORAGE = {
  id: 'eqx12', title: 'Cold Storage', meet: 'custom', pay: 120000, hollowMeet: true,
  where: hollowWhere, meetFn: brief, onReady: () => G.p2.announce(),
  intro: [],
  desc: 'Equalix Part Two. Break into the FBI evidence warehouse in the Allapattah Docks and bring Jeffery\'s six gold hard drives home.',
  get steps() { return G.p2 ? G.p2.coldSteps : []; },
  outro: '',
};
export const INSIDER_TRADING = {
  id: 'eqx13', title: 'Insider Trading', meet: 'custom', pay: 140000, hollowMeet: true,
  where: hollowWhere, meetFn: brief, onReady: () => G.p2.announce(),
  intro: [],
  desc: 'Equalix Part Two. Priya Nair is leaving Miami on the Metrorail. Catch her train, keep her alive and bring her to the Hollow.',
  get steps() { return G.p2 ? G.p2.insiderSteps : []; },
  outro: '',
};

// ---------------------------------------------------------------- the briefings, in the war room
PartTwo.prototype.brief = function (ch, done) {
  const P = G.player, pc = P.char, Hh = this.bind(), hl = G.hollow;
  if (pc.vehicle) P.exitVehicle(false);
  if (!(P.interior && P.interior === (hl.lv && hl.lv.b2))) hl.toFloor('b2');
  const lv = hl.ensure(), b2 = lv.b2, B2 = { ox: Hh.B2.ox - 5.6, oz: Hh.B2.oz }, A3 = (x, y, z) => [B2.ox + x + (z < -11 ? 5.6 : 0), y, B2.oz + z], at = (x, z) => [B2.ox + x, B2.oz + z];
  const face = (c, x, z) => { c.yaw = Math.atan2(B2.ox + x - c.x, B2.oz + z - c.z); };
  const { cut, glide, dolly, talk, ease, easeOut } = Hh;
  hl.dropJeff(); hl.lightsOn(b2, 4);
  const twelve = ch.id === 'eqx12';
  hl.show(twelve ? 'next' : 'insider');
  G.cutscene.play('eqxbrief' + ch.id, function* () {
    const CS = this;
    const j = CS.spawnChar(Hh.JEFF.model, ...at(-1.2, -4.2), 0, Hh.JEFF); j.y = 0; j.voice = 'jeffery';
    Object.assign(pc, { x: B2.ox + 1.4, z: B2.oz + -1.6, y: 0, hidden: false }); pc.pose.state = 'stand'; pc.pose.activity = null;
    face(j, 1.4, -1.6); face(pc, -1.2, -4.2);
    const two = () => cut(CS, ...A3(3.4, 1.8, 0.6), ...A3(0, 1.5, -3.0));
    const onJ = (k = 0) => { cut(CS, ...A3(0.9 + k * 0.2, 1.72, -1.9), ...A3(-1.2, 1.6, -4.2)); glide(CS, ...A3(0.7 + k * 0.2, 1.7, -2.2), ...A3(-1.2, 1.6, -4.2), 0.25); };
    const onMe = () => cut(CS, ...A3(-1.0, 1.74, -3.6), ...A3(1.4, 1.55, -1.6));
    const screen = () => dolly(CS, [...A3(0, 2.0, 3.0), ...A3(0, 4.2, -13.8)], [...A3(0, 2.6, -2.0), ...A3(0, 4.4, -13.8)], 9, ease);
    if (twelve) {
      onJ(); j.pose.activity = 'wave';
      yield* talk(CS, J, 'Good morning! Well, it\'s morning somewhere. I haven\'t slept. I\'ve been staring at this blueprint for six hours, and I think it\'s started staring back.');
      face(j, 0, -13.8); j.pose.activity = 'point'; screen();
      yield* talk(CS, J, 'The FBI keeps everything they seized in an evidence warehouse down in the Allapattah Docks. My hard drives are in cage three, on shelf fourteen-C.');
      onMe();
      yield* talk(CS, you(), 'Six hard drives. What\'s on them that\'s worth breaking into the FBI for?');
      face(j, 1.4, -1.6); j.pose.activity = 'talk'; j.pose.style = 1; onJ(1);
      yield* talk(CS, J, 'Thirty years of my life. Every deal, every account, every favour anybody ever owed me. If Meridian ever touched my money, the proof is on those drives.');
      j.pose.style = 2;
      yield* talk(CS, J, 'There are agents walking the floor, and cameras feeding a booth in the corner. Cut the camera power and stay out of sight, and you\'re a ghost. Get seen, and you\'ll have the whole Bureau on top of you.');
      two(); j.pose.style = 3;
      yield* talk(CS, J, 'The chopper\'s in the hangar. Go and get my life back. Please.', 0.4);
    } else {
      onJ(); j.pose.activity = 'listen';
      yield* talk(CS, J, 'I had Gustavo watching her phone all night. Twenty minutes ago it switched on, right next to Brickell Metrorail station.');
      face(j, 0, -13.8); j.pose.activity = 'point'; screen();
      yield* talk(CS, J, 'She\'s taking the train to the airport. Of course she is. Nobody looks twice at a woman with one suitcase on the train to MIA.');
      onMe();
      yield* talk(CS, you(), 'Then I\'ll be waiting on a platform before her train gets there.');
      face(j, 1.4, -1.6); j.pose.activity = 'talk'; j.pose.style = 2; onJ(1);
      yield* talk(CS, J, 'Any platform towards the airport will do, or the airport station itself. Just be standing there when her train pulls in, because she won\'t wait for you.');
      j.pose.style = 0;
      yield* talk(CS, J, 'And be careful. Priya never goes anywhere without a plan, and she always has a second plan for when the first one goes wrong.', 0.4);
    }
    CS.say(null);
  }, () => {
    hl.lightsOn(b2, 4); hl.show(twelve ? 'next' : 'insider');
    P.interior = b2; hl.vis();
    P.spawnAt(...at(1.4, -1.2), Math.PI);
    hl.jeffAt = [-1.2, -4.2];
    if (G.player.state === 'alive') done();
  });
  void glide; void easeOut;
};
