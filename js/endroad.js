// End of the Road: Tony's big heist, his first job for you outside the story, and his last one ever (he only says so
// at the end). You ride the Tony Towah elevator up to his office; when the doors open Tony barges in, shoves you
// aside, leans on the wall and lays out the plan on the way down to his hideout in the basement, where a giant screen
// runs the slideshow. Walk up to the screen to plan (crew, loadout, ride) right on the screen; online, the crew lines
// up in front of it and invites go out from there. Then Tony comes back down, runs it one more time and sends you off:
// Salazar's warehouse (guards, his ledger), his lunch table at La Brisa (he runs), the chase to the Flamingo Casino,
// the shootout inside while he tears the place up, Tony's bullet, Tony's helicopter home, Tony's retirement. $3M each.
// Crews of up to 4 each run their own copy, kept in step over the network (ev 'eotr'); the host drives the chase car.
import * as THREE from './three.js';
import { G, bus, dist, rand, angDiff, clamp, fmtMoney } from './game.js';
import { crewLead } from './crewkeep.js';
import { GeoBuilder, F } from './models.js';
import { MAT } from './render.js';
import { Character } from './characters.js';
import { box, wall, solid, sign } from './casinobh.js';
import { IronBrain } from './aitakedown.js';
import { frameOf } from './buildings.js';
import { poiToWorld } from './map.js';
import { dolly, tween } from './moray.js';
import { towah, eotrSave } from './tonytower.js';
import * as FN from './furniture.js';
import * as K from './inkit.js';
import { PANEL, RIDE_VIEW, cabinShell, cabinMat, doorLeaf, rideScreen, THEMES } from './elevator.js';

const HQ = { id: 'EOTR', label: "Tony's Hideout", ox: 30000, oz: 30000, W: 36, D: 30, H: 7, floor: 0x5a4a52, wall: 0x6a3a52, wf: F.STUCCO, camMax: 5, mood: { sky: 0xffd2e4, amb: 1.3, lamp: 0xffcfa8, pow: 1.8, tint: [1.05, 0.95, 0.99] } };
const WH = { id: 'BARRACUDA', label: "Salazar's warehouse", ox: 30000, oz: 30700, W: 48, D: 36, H: 9, floor: 0x7d7c78, wall: 0xa8a69c, wf: F.STUCCO, camMax: 6, mood: { sky: 0xdce8f4, amb: 1.15, lamp: 0xffe8c4, pow: 1.7, tint: [0.98, 0.99, 1.0] } };
const KX = HQ.ox, KZ = HQ.oz - HQ.D / 2 - 1.28;            // the elevator cabin behind the north wall (built like elevator.js's)
const SCR = { w: 14, h: 5.6, y: 3.7, z: 14.42 }, SW = 1280, SH = 512;
const PAY = 3000000, COOLDOWN = 30 * 60;
const SLOTS = [0, -2.2, 2.2, -4.4], LINE_Z = 11.4, SIDE = { x: -7.6, z: 13.5 };
const PINK = 0xff2f8a, GOLD = 0xc9a75a, CREAM = 0xfff3e6;
const SAL_LOOK = { paint: [0.95, 0.95, 0.92], paint2: [0.93, 0.93, 0.9], skin: [0.78, 0.56, 0.4] };
const CUDA = { paint: [0.1, 0.23, 0.36], paint2: [0.08, 0.08, 0.1] };
const LOADOUTS = [
  { id: 'rifle', label: 'RIFLE + VEST', guns: [['rifle', 30, 240], ['pistol', 12, 48]], armor: true },
  { id: 'cqb', label: 'SHOTGUN + SMG', guns: [['shotgun', 6, 48], ['smg', 30, 240]], armor: true },
  { id: 'light', label: 'PISTOL + SMG', guns: [['pistol', 12, 96], ['smg', 30, 300]], armor: false },
];
const RIDES = [{ id: 'supercar', label: 'NEON DIABLO', paint: 0xff5fa2 }, { id: 'challenger', label: 'VIGILANTE 392', paint: 0x15151a }, { id: 'superbike', label: 'HYPERION R1', paint: 0xff2f8a }];
const WH_AT = [-760, -470], BRISA_AT = [-240, -520];       // Salazar's warehouse (Allapattah), La Brisa (his lunch table)
const WH_GUARDS = [[-14, 8, Math.PI], [-6, 2, Math.PI / 2], [6, 6, -Math.PI / 2], [14, 10, Math.PI], [-18, -4, 0], [0, -6, Math.PI], [10, -2, Math.PI], [-10, -12, Math.PI / 2], [18, -8, -Math.PI / 2], [4, -14, 0], [-20, 12, Math.PI / 2], [20, 14, Math.PI]];
const CA_GUARDS = [[-9, -10], [9, -10], [0, -6], [-7, -2], [12, -10], [-12, -6], [2, -16], [14, -2], [-1, 3], [7, 2]];
const fmtT = (t) => `${Math.floor(Math.max(0, t) / 60)}:${String(Math.floor(Math.max(0, t) % 60)).padStart(2, '0')}`;
const hq = (x, z) => [HQ.ox + x, HQ.oz + z];
const los = (ax, ay, az, bx, by, bz) => { const dx = bx - ax, dy = by - ay, dz = bz - az, l = Math.hypot(dx, dy, dz) || 1; return G.city.raycast(ax, ay, az, dx / l, dy / l, dz / l, l) >= l - 0.6; };
const ease = (k) => k * k * (3 - 2 * k);
const casinoFr = () => { const p = G.map.poi('casino'); return p && { cx: p.cx, cz: p.cz, yaw: p.yaw }; };
const cw = (lx, lz) => poiToWorld(casinoFr(), lx, lz);

function buildLevel(L, fn) {
  const lv = { L, id: L.id, name: L.label, b: K.begin(new GeoBuilder()), pts: {}, lights: [], camMax: L.camMax, mood: L.mood, anchor: null };
  fn(lv);
  lv.mesh = K.finish(G.R.scene, lv.b); lv.b = null;
  return lv;
}
const colOf = (L) => (x0, z0, x1, z1, h) => G.city.collider(L.ox + Math.min(x0, x1), L.oz + Math.min(z0, z1), L.ox + Math.max(x0, x1), L.oz + Math.max(z0, z1), h, 'wall', -1);

// ---------------------------------------------------------------- the hideout under Tony Towah: a private club with a bank in it
function buildHQ(lv) {
  const L = lv.L, hw = L.W / 2, hd = L.D / 2, H = L.H, PI = Math.PI, col = colOf(L);
  box(lv, -hw, -hd, hw, hd, -0.1, 0.01, L.floor, F.STONE); box(lv, -hw, -hd, hw, hd, H, H + 0.3, 0x3a2432, 255, { top: false, bottom: true });
  wall(lv, -hw - 0.4, hd, hw + 0.4, hd + 0.4); wall(lv, -hw - 0.4, -hd, -hw, hd); wall(lv, hw, -hd, hw + 0.4, hd); wall(lv, -hw - 0.4, -hd - 0.4, -1.0, -hd); wall(lv, 0.2, -hd - 0.4, hw + 0.4, -hd); box(lv, -1.0, -hd - 0.4, 0.2, -hd, 2.25, H, L.wall, F.STUCCO, { bottom: true });
  for (const c of [[4.4, -1.5, 9.6, 1.5, 0.95], [-16.5, -7, -15.6, -1, 0.85], [-16.5, -7.9, -11.5, -7, 0.85], [-14.2, -5.2, -12.6, -3.2, 0.4], [-14.4, 4.6, -11.6, 6.0, 0.82], [-18, 8, -16.9, 13.5, 1.1], [-17.9, -11.4, -17.0, -9.8, 1.7], [6.6, -12.4, 9.4, -10.6, 0.9]]) col(...c);
  K.inLevel(lv, (b) => {
    const HOT = 0xff5fa8, BLU = 0xffb0cc, WAL = 0x6a3a2c, PLUM = 0x4a2438, neon = (x0, y0, z0, x1, y1, z1, c = PINK) => b.boxMM(x0, y0, z0, x1, y1, z1, c, F.EMIT);
    // rose terrazzo with brass seams, the pink runway from the lift to the screen
    K.checker(b, -hw, -hd, hw, hd, 3, 0x6a5660, 0x624e58, F.STONE, 0.014); for (let x = -hw + 3; x < hw; x += 6) K.floor(b, x - 0.025, -hd, x + 0.025, hd, 0.02, GOLD, F.METAL); for (let z = -hd + 3; z < hd; z += 6) K.floor(b, -hw, z - 0.025, hw, z + 0.025, 0.02, GOLD, F.METAL);
    K.floor(b, -1.7, -hd, 0.9, 10.6, 0.022, 0xa8486e, F.CARPET); for (const x of [-1.72, 0.84]) K.floor(b, x, -hd, x + 0.08, 10.6, 0.028, HOT, F.EMIT); K.disc(b, -0.4, 0.026, 0, 2.6, GOLD, F.METAL, 56); K.disc(b, -0.4, 0.028, 0, 2.5, 0x8a3a5a, F.CARPET, 56);
    // the walls: quilted plum panels between brass fins, a neon line, art deco fans
    const pan = (x, z, a, w, n) => K.onWall(b, x, z, a, () => { const d = w / n; for (let k = 0; k < n; k++) { const c = -w / 2 + (k + 0.5) * d; for (let r = 0; r < 4; r++) for (let q = 0; q < 3; q++) FN.rbox(b, c - d / 2 + 0.14 + q * (d - 0.28) / 3, 0.5 + r * 0.6, 0, c - d / 2 + 0.12 + (q + 1) * (d - 0.28) / 3, 1.08 + r * 0.6, 0.09, 0.05, (k + r + q) % 2 ? PLUM : 0x54293f, F.CLOTH); b.boxMM(c - d / 2 + 0.12, 3.1, 0, c + d / 2 - 0.12, H - 0.7, 0.03, 0x7a4058, F.STUCCO); for (let f = 0; f < 7; f++) { const g = PI * (0.12 + f * 0.76 / 6), r1 = Math.min(1.5, d * 0.4); b.quad([c + Math.cos(g + 0.03) * 0.3, 3.4 + Math.sin(g + 0.03) * 0.3, 0.04], [c + Math.cos(g - 0.03) * 0.3, 3.4 + Math.sin(g - 0.03) * 0.3, 0.04], [c + Math.cos(g - 0.03) * r1, 3.4 + Math.sin(g - 0.03) * r1 * 1.5, 0.04], [c + Math.cos(g + 0.03) * r1, 3.4 + Math.sin(g + 0.03) * r1 * 1.5, 0.04], GOLD, F.METAL); } } for (let k = 0; k <= n; k++) FN.rbox(b, -w / 2 + k * d - 0.08, 0, 0, -w / 2 + k * d + 0.08, H, 0.18, 0.02, GOLD, F.METAL); b.boxMM(-w / 2, 0, 0, w / 2, 0.4, 0.12, 0x2a1822, F.STONE); neon(-w / 2, 2.96, 0.03, w / 2, 3.02, 0.12); b.boxMM(-w / 2, H - 0.6, 0, w / 2, H - 0.4, 0.4, 0x2a1822, 255, { bottom: true }); neon(-w / 2, H - 0.4, 0.1, w / 2, H - 0.34, 0.36, 0xffb070); });
    pan(-hw, 0, PI / 2, L.D, 7); pan(hw, 0, -PI / 2, L.D, 7); pan(-9.6, -hd, 0, 16.8, 4); pan(9.2, -hd, 0, 17.6, 4); for (const s of [-1, 1]) pan(s * 12.9, hd, PI, 10.2, 3);
    // the elevator surround: gold, TONY in neon, a flamingo each side
    K.onWall(b, -0.4, -hd, 0, () => { for (const s of [-1, 1]) FN.rbox(b, s * 0.72 - 0.12, 0, 0, s * 0.72 + 0.12, 2.6, 0.2, 0.03, GOLD, F.METAL); FN.rbox(b, -0.84, 2.25, 0, 0.84, 2.6, 0.2, 0.03, GOLD, F.METAL); neon(-0.6, 2.2, 0.2, 0.6, 2.25, 0.23); FN.rbox(b, -3.4, 3.3, 0, 3.4, 5.3, 0.16, 0.08, 0x24121c, F.METAL); K.word(b, 'TONY', 0, 3.72, 0.18, 6, 1.2, HOT, true, 2); for (const s of [-1, 1]) K.flamingo(b, s * 5.4, 3.3, 0.2, 1.1); });
    // the ceiling: a pink lacquered coffer with a huge halo over the runway
    K.coffers(b, -hw, -hd, hw, hd, H, 6, 5, 0x4a2c3c, 0xff9ac4); for (const [r, y, c] of [[4.2, 0.95, 0xffc0d8], [3.0, 1.35, 0xffd9a8], [1.8, 1.75, 0xffc0d8]]) { const n = 56; for (let k = 0; k < n; k++) { const a = k / n * PI * 2, e = (k + 1) / n * PI * 2, p = (q, R, Y) => [-0.4 + Math.cos(q) * R, H - Y, Math.sin(q) * R]; b.quad(p(a, r, y), p(a, r + 0.14, y), p(e, r + 0.14, y), p(e, r, y), c, F.EMIT); b.quad(p(a, r + 0.14, y - 0.12), p(e, r + 0.14, y - 0.12), p(e, r + 0.14, y), p(a, r + 0.14, y), GOLD, F.METAL); b.quad(p(e, r, y - 0.12), p(a, r, y - 0.12), p(a, r, y), p(e, r, y), GOLD, F.METAL); } }
    // the giant screen on its stage: curtains, a gold frame, footlights
    FN.rbox(b, -SCR.w / 2 - 0.4, SCR.y - SCR.h / 2 - 0.4, hd - 0.52, SCR.w / 2 + 0.4, SCR.y + SCR.h / 2 + 0.4, hd, 0.08, 0x140b12, F.METAL); for (const [x0, y0, x1, y1] of [[-7.5, 0.42, 7.5, 0.52], [-7.5, 6.88, 7.5, 6.98], [-7.5, 0.42, -7.4, 6.98], [7.4, 0.42, 7.5, 6.98]]) b.boxMM(x0, y0, hd - 0.6, x1, y1, hd - 0.5, GOLD, F.METAL); neon(-7.4, 0.34, hd - 0.64, 7.4, 0.4, hd - 0.56); for (const s of [-1, 1]) for (let k = 0; k < 6; k++) b.cyl(s * (7.7 + k * 0.16), 0, hd - 0.35 - (k % 2) * 0.1, 0.12, H - 0.6, 10, k % 2 ? 0xa82a5a : 0x8a2048, F.CLOTH); b.boxMM(-8.8, 0.012, 12.3, 8.8, 0.03, hd - 0.6, 0x3a2430, F.WOOD); K.floor(b, -8.8, 12.3, 8.8, 12.42, 0.036, GOLD, F.METAL); for (let k = 0; k < 12; k++) b.cyl(-8.2 + k * 1.49, 0.03, 12.6, 0.07, 0.03, 14, 0xffd9a8, F.EMIT);
    for (const s of SLOTS) { K.disc(b, s, 0.03, LINE_Z, 0.5, GOLD, F.METAL, 40); K.disc(b, s, 0.034, LINE_Z, 0.44, 0x2a1822, 255, 40); K.disc(b, s, 0.038, LINE_Z, 0.1, HOT, F.EMIT, 24); }
    // the planning table: black lacquer, gold edge, the city in light under glass
    FN.rbox(b, 4.9, 0, -1.1, 9.1, 0.82, 1.1, 0.12, 0x2a1822, F.STONE); neon(4.86, 0.1, -1.14, 9.14, 0.15, 1.14); FN.rbox(b, 4.35, 0.82, -1.55, 9.65, 0.95, 1.55, 0.05, GOLD, F.METAL); b.boxMM(4.5, 0.95, -1.4, 9.5, 0.96, 1.4, 0x0f2a40, F.EMIT); for (let i = 0; i < 60; i++) { const x = 4.8 + (i % 12) * 0.38, z = -1.15 + ((i / 12) | 0) * 0.52, h = 0.04 + ((i * 17) % 13) / 13 * 0.3; if (i % 11 === 4) continue; b.boxMM(x, 0.96, z, x + 0.24, 0.96 + h, z + 0.34, i % 9 === 2 ? HOT : [0x2a6a9a, 0x3a86b8, 0x245a86][i % 3], F.EMIT); } for (let i = 0; i < 4; i++) FN.stool(b, 5.2 + i * 1.2, 0, 2.3, 0.72, 0xa8486e); FN.at(b, 7, H, 0, 0, () => { b.boxMM(-2, -2.3, -0.06, 2, -2.22, 0.06, GOLD, F.METAL); b.boxMM(-1.9, -2.33, -0.04, 1.9, -2.3, 0.04, 0xffe2b0, F.EMIT, { bottom: true }); for (const s of [-1, 1]) b.cyl(s * 1.6, -2.22, 0, 0.012, 2.22, 6, GOLD, F.METAL); });
    // west: the lounge in blush velvet, a pool table under a lamp, the bar with its lit bottles, the jukebox
    FN.rug(b, -13.2, 0.03, -4, 0, 7.6, 8, 0xa8486e, 0xe9b8c8); FN.sofa(b, -16.05, 0, -4, PI / 2, { w: 6, d: 0.95, col: 0xe07a9c, pillow: 0xffd9a8 }); FN.sofa(b, -13.6, 0, -7.45, 0, { w: 4.2, d: 0.95, col: 0xe07a9c, pillow: 0x7a2f58 }); FN.rbox(b, -14.2, 0.3, -5.2, -12.6, 0.4, -3.2, 0.04, 0xf4e6ea, F.STONE); b.boxMM(-13.9, 0, -4.9, -12.9, 0.3, -3.5, GOLD, F.METAL); b.cyl(-13.4, 0.4, -4.4, 0.1, 0.24, 16, 0x7a2f58, F.GLASS); FN.plant(b, -16.8, 0, -8.9, { kind: 2, h: 2.4 }); FN.floorLamp(b, -10.9, 0, -7.6, 2.4);
    FN.poolTable(b, -13, 0, 5.3, PI / 2, 0xa8386a); FN.at(b, -13, H, 5.3, 0, () => { FN.rbox(b, -1.1, -2.7, -0.28, 1.1, -2.45, 0.28, 0.06, GOLD, F.METAL); b.boxMM(-1.0, -2.73, -0.2, 1.0, -2.7, 0.2, 0xffe2b0, F.EMIT, { bottom: true }); for (const s of [-1, 1]) b.cyl(s * 0.8, -2.45, 0, 0.012, 2.45, 6, GOLD, F.METAL); });
    FN.rbox(b, -17.6, 0, 8, -16.95, 1.02, 13.5, 0.05, WAL, F.WOOD); for (let k = 0; k < 14; k++) b.cyl(-16.93, 0.12, 8.2 + k * 0.39, 0.09, 0.85, 12, k % 2 ? 0xa8486e : 0x8a3a5a, F.CLOTH); FN.rbox(b, -17.75, 1.02, 7.9, -16.8, 1.1, 13.6, 0.03, 0x2a1822, F.STONE); neon(-16.86, 0.96, 8, -16.82, 1.0, 13.5); for (let k = 0; k < 5; k++) FN.stool(b, -16.1, 0, 8.6 + k * 1.05, 0.76, 0xa8486e); K.onWall(b, -hw + 0.12, 10.75, PI / 2, () => { b.boxMM(-2.7, 1.2, 0, 2.7, 2.9, 0.05, 0x24121c, F.METAL); for (let r = 0; r < 3; r++) { b.boxMM(-2.6, 1.34 + r * 0.52, 0.04, 2.6, 1.38 + r * 0.52, 0.3, 0xd9b0c0, F.GLASS); neon(-2.6, 1.31 + r * 0.52, 0.05, 2.6, 1.34 + r * 0.52, 0.09, r % 2 ? 0xffb070 : HOT); for (let k = 0; k < 17; k++) { const h = 0.2 + ((k * 3 + r) % 4) * 0.035; b.cyl(-2.45 + k * 0.306, 1.38 + r * 0.52, 0.18, 0.05, h, 12, [0xb8621e, 0x3a7a5a, 0xe07a9c, 0x3a5a8a, 0xd9b45a][(k + r * 2) % 5], F.GLASS); b.cyl(-2.45 + k * 0.306, 1.38 + r * 0.52 + h, 0.18, 0.02, 0.08, 8, GOLD, F.METAL); } } });
    K.onWall(b, -hw, -10.6, PI / 2, () => { FN.rbox(b, -0.75, 0, 0.1, 0.75, 1.2, 0.95, 0.08, WAL, F.WOOD); b.cyl(0, 1.2, 0.1, 0.75, 0.85, 40, WAL, F.WOOD, 'z'); for (const [r, c] of [[0.68, HOT], [0.6, 0xffd070], [0.52, 0x35c6b4]]) K.ringZ(b, 0, 1.2, 0.95, 0.99, r - 0.05, r, c, F.EMIT, 40); b.boxMM(-0.45, 1.05, 0.94, 0.45, 1.5, 0.97, 0x24121c); for (let k = 0; k < 6; k++) b.boxMM(-0.4 + k * 0.14, 1.12, 0.97, -0.3 + k * 0.14, 1.42, 0.98, k % 2 ? 0xffe2b0 : 0xffb0cc, F.EMIT); for (let k = 0; k < 7; k++) b.boxMM(-0.5 + k * 0.16, 0.2, 0.95, -0.44 + k * 0.16, 0.85, 0.98, GOLD, F.METAL); });
    // east: the weapons wall, the money table, Tony's own bay for the cars
    K.onWall(b, hw - 0.05, 11, -PI / 2, () => { FN.rbox(b, -2.7, 0.7, 0, 2.7, 3.3, 0.1, 0.05, 0x24121c, F.METAL); for (const x of [-1.3, 1.3]) { b.push(new THREE.Matrix4().makeTranslation(x, 0, 0.1)); K.gunWall(b, 2.4, 1.1); b.pop(); } neon(-2.6, 3.2, 0.1, 2.6, 3.26, 0.16); });
    FN.rbox(b, 6.6, 0.8, -12.4, 9.4, 0.9, -10.6, 0.03, 0x2a1822, F.STONE); FN.rbox(b, 6.56, 0.76, -12.44, 9.44, 0.82, -10.56, 0.02, GOLD, F.METAL); for (const x of [6.9, 9.1]) for (const z of [-12.1, -10.9]) b.cyl(x, 0, z, 0.06, 0.78, 12, GOLD, F.METAL); for (let i = 0; i < 18; i++) { const x = 6.85 + (i % 6) * 0.2, z = -12.15 + ((i / 6) | 0) * 0.5, h = 0.1 + ((i * 5) % 4) * 0.05; b.boxMM(x, 0.9, z, x + 0.16, 0.9 + h, z + 0.36, 0x7ab07a); b.boxMM(x - 0.002, 0.9, z + 0.14, x + 0.162, 0.9 + h + 0.002, z + 0.22, 0xf4f0e6); } K.floor(b, 10.4, -9.4, 17.6, 7.4, 0.018, 0x4a3a44, F.ASPH); K.border(b, 10.4, -9.4, 17.6, 7.4, 0.1, HOT, F.EMIT, 0.026);
    for (const [x, z] of [[-12, -10], [-12, 0], [-12, 10], [0, -10], [0, 5], [12, -10], [12, 0], [12, 10]]) lv.lights.push(L.ox + x, H - 1.2, L.oz + z);
  });
  lv.pts.spawn = { x: -0.4, z: -13.6 };
}
// the foyer outside Tony's office (top floor): only ever seen from the elevator
function buildFoyer(b) {
  b.push(new THREE.Matrix4().makeTranslation(HQ.ox, 0, HQ.oz));
  const z0 = -15, z1 = -8.2, WL = 0xf6dbe4, WAL = 0x5a3424, bx = (x0, a, x1, c, y0, y1, col, flag, o) => b.boxMM(x0, y0, a, x1, y1, c, col, flag, o);
  bx(-5, z0, 5, z1, -0.1, 0.012, 0xf4e4e8, F.STONE); K.checker(b, -5, z0, 5, z1, 1, 0xf8ecee, 0xe9b8c8, F.STONE, 0.014); K.border(b, -5, z0, 5, z1, 0.14, GOLD, F.METAL, 0.02); K.disc(b, -0.4, 0.022, -11.6, 1.9, GOLD, F.METAL, 56); K.disc(b, -0.4, 0.024, -11.6, 1.8, 0xf8ecee, F.STONE, 56); K.disc(b, -0.4, 0.026, -11.6, 1.2, 0xd9638c, F.STONE, 48);
  bx(-5, z0, 5, z1, 3.2, 3.4, 0xfff3ea, 255, { top: false, bottom: true }); for (const s of [-1, 1]) { bx(s * 3.4 - 0.05, z0 + 0.4, s * 3.4 + 0.05, z1 - 0.6, 3.16, 3.2, 0xffd9b0, F.EMIT, { bottom: true }); } b.cyl(-0.4, 2.95, -11.6, 0.9, 0.08, 40, GOLD, F.METAL); b.cyl(-0.4, 2.93, -11.6, 0.82, 0.02, 40, 0xffe2c0, F.EMIT);
  bx(-5.3, z0, -5, z1, 0, 3.3, WL); bx(5, z0, 5.3, -12.2, 0, 3.3, WL); bx(5, -9.6, 5.3, z1, 0, 3.3, WL); bx(5, -12.2, 5.3, -9.6, 2.7, 3.3, WL); bx(-5, z1 - 0.3, 5, z1, 0, 3.3, WL); bx(-5, z0, -1.0, z0 + 0.1, 0, 3.3, WL); bx(0.2, z0, 5, z0 + 0.1, 0, 3.3, WL);
  // the office doors (open) in walnut, the name in neon on the far wall, a gold flamingo on a plinth
  K.onWall(b, 5.0, -10.9, -Math.PI / 2, () => { for (const s of [-1, 1]) { FN.rbox(b, s * 1.36 - 0.1, 0, -0.3, s * 1.36 + 0.1, 2.8, 0.06, 0.02, GOLD, F.METAL); FN.rbox(b, s * 1.28 - 0.04, 0, -1.3, s * 1.28 + 0.04, 2.66, -0.3, 0.02, WAL, F.WOOD); } FN.rbox(b, -1.46, 2.68, -0.3, 1.46, 2.84, 0.06, 0.02, GOLD, F.METAL); });
  K.onWall(b, 0, z1 - 0.3, Math.PI, () => { for (let k = 0; k < 25; k++) FN.rbox(b, -5 + k * 0.4 + 0.02, 0, 0, -4.64 + k * 0.4, 3.2, 0.1, 0.04, k % 2 ? 0xd9638c : 0xcf5682, F.CLOTH); FN.rbox(b, -3.4, 1.1, 0.1, 3.4, 2.7, 0.2, 0.06, 0x24121c, F.METAL); K.word(b, 'TONY', 0, 1.45, 0.215, 5.6, 0.95, 0xff5fa8, true, 2); for (const s of [-1, 1]) K.flamingo(b, s * 4.2, 1.0, 0.16, 0.7); });
  for (const x of [-4.95, 4.95]) K.onWall(b, x, x < 0 ? -11.6 : -13.6, x < 0 ? Math.PI / 2 : -Math.PI / 2, () => { const w = x < 0 ? 6.6 : 2.6; b.boxMM(-w / 2, 0, 0, w / 2, 1.05, 0.03, 0xe9b8c8, F.WOOD); b.boxMM(-w / 2, 1.05, 0, w / 2, 1.12, 0.06, GOLD, F.METAL); FN.art(b, x < 0 ? 1.6 : 0, 1.45, 0.04, 0, 1.4, 1.1, x < 0 ? 2 : 5); });
  for (const x of [-4.2, 4.2]) K.planter(b, x, -14, 0.8, 0.7, 0xf4e4e8, 1.9); K.column(b, -4.2, -10.0, 1.0, 0.26, 0xf4e4e8); FN.at(b, -4.2, 1.02, -10.0, 0.9, () => { b.cyl(0, 0, 0, 0.02, 0.6, 8, GOLD, F.METAL); b.sphere(0, 0.72, 0, 0.14, 0.12, 0.24, 18, 12, 0xff7aa8); b.cyl(0, 0.78, 0.18, 0.03, 0.34, 10, 0xff7aa8); b.sphere(0, 1.14, 0.2, 0.06, 0.06, 0.08, 12, 8, 0xff7aa8); b.taper(0, 1.08, 0.3, 0.03, 0.12, 0.05, 0.02, 0.04, 0x1c1a20); });
  b.pop();
}
// ---------------------------------------------------------------- Salazar's warehouse (Barracuda Import·Export)
function buildWH(lv) {
  const L = lv.L, hw = L.W / 2, hd = L.D / 2, H = L.H, PI = Math.PI, col = colOf(L), ox0 = 12, oz1 = -9;
  box(lv, -hw, -hd, hw, hd, -0.1, 0.01, L.floor, F.WALK); box(lv, -hw, -hd, hw, hd, H, H + 0.3, 0x4a4f58, 255, { top: false, bottom: true });
  wall(lv, -hw - 0.4, -hd - 0.4, hw + 0.4, -hd); wall(lv, -hw - 0.4, -hd, -hw, hd); wall(lv, hw, -hd, hw + 0.4, hd); wall(lv, -hw - 0.4, hd, -2, hd + 0.4); wall(lv, 2, hd, hw + 0.4, hd + 0.4); box(lv, -2, hd, 2, hd + 0.4, 3.2, H, L.wall, F.STUCCO, { bottom: true });
  const LOOSE = [[-20, 4], [20, -2], [-3, 12], [10, 14], [-12, -16], [0, 8]];
  for (const x of [-14, -6, 6, 14]) for (const z0 of [-8, 3]) col(x - 0.6, z0, x + 0.6, z0 + 6, 3.4); for (const [x, z] of LOOSE) col(x - 0.9, z - 0.9, x + 0.9, z + 0.9, 1.8);
  col(ox0, oz1 - 0.2, 17, oz1, 3.2); col(19.2, oz1 - 0.2, hw, oz1, 3.2); col(ox0 - 0.2, -hd, ox0, oz1, 3.2); col(16, -15.5, 20, -14, 0.8);
  K.inLevel(lv, (b) => {
    const BLU = 0x1f5a86, SEA = 0x7fd4ff, ORG = 0xe8762c, STL = 0x4a5562;
    // corrugated blue cladding over a concrete kerb, steel portals, high windows with morning in them
    for (const [x, z, a, w] of [[0, -hd, 0, L.W], [-hw, 0, PI / 2, L.D], [hw, 0, -PI / 2, L.D], [-13, hd, PI, 22], [13, hd, PI, 22]]) K.onWall(b, x, z, a, () => { for (let q = -w / 2; q < w / 2 - 0.05; q += 0.36) b.boxMM(q, 1.2, 0, q + 0.2, H, 0.05, BLU, F.METAL); b.boxMM(-w / 2, 0, 0, w / 2, 1.2, 0.1, 0x8a8a84, F.STUCCO); b.boxMM(-w / 2, 1.2, 0, w / 2, 1.28, 0.12, 0xf2c14e); for (let q = -w / 2 + 2.6; q < w / 2 - 2; q += 6) { FN.rbox(b, q, 6.2, 0.04, q + 3.2, 7.6, 0.12, 0.02, STL, F.METAL); for (let k = 0; k < 4; k++) b.boxMM(q + 0.1 + k * 0.76, 6.3, 0.12, q + 0.8 + k * 0.76, 7.5, 0.13, 0xbfd8ea, F.EMIT); } });
    for (let x = -18; x <= 18; x += 9) { for (const s of [-1, 1]) b.boxMM(x - 0.16, 0, s * (hd - 0.36) - 0.2, x + 0.16, H, s * (hd - 0.36) + 0.2, ORG, F.METAL); b.boxMM(x - 0.12, H - 1.2, -hd, x + 0.12, H - 1.05, hd, ORG, F.METAL, { bottom: true }); b.boxMM(x - 0.12, H - 0.2, -hd, x + 0.12, H, hd, ORG, F.METAL, { bottom: true }); for (let z = -hd + 0.5; z < hd - 1.6; z += 2) b.boxMM(x - 0.04, H - 1.05, z, x + 0.04, H - 0.2, z + 0.1, ORG, F.METAL); }
    // the floor: worn aisle, yellow lanes, dock numbers, the fish
    K.floor(b, -3, -hd, 3, hd, 0.016, 0x8a8984, F.WALK); for (const x of [-3.1, 3]) K.floor(b, x, -hd + 0.4, x + 0.1, hd - 0.4, 0.022, 0xf2c14e); for (const z of [-9.2, 1.2, 10.4]) K.floor(b, -hw + 1, z, hw - 1, z + 0.1, 0.022, 0xf2c14e); K.hazard(b, -2.6, hd - 1.6, 2.6, hd - 0.6, 0.024);
    K.onWall(b, 0, hd + 0.1, PI, () => { K.rollerDoor(b, 4, 3.2, 0x8a96a2, '1'); }); K.onWall(b, 0, hd, PI, () => { FN.rbox(b, -10.4, 4.0, 0.12, 10.4, 5.9, 0.22, 0.05, 0x10283a, F.METAL); K.word(b, 'BARRACUDA IMPORT EXPORT', 0, 4.95, 0.235, 19.6, 0.72, SEA, true, 1); K.word(b, 'SEAFOOD · FURNITURE · ASK NO QUESTIONS', 0, 4.3, 0.235, 13, 0.32, 0xf2c14e, false, 1); b.boxMM(-10.2, 3.9, 0.14, 10.2, 3.96, 0.24, SEA, F.EMIT); for (const x of [-15, 14]) { K.extinguisher(b, x); K.panelBox(b, x + 1, 1.2, 1.1, 1.4); } });
    K.onWall(b, -9, -hd, 0, () => { const c = 0x9ae0ff, P = [[-5, 3.4], [-3.4, 4.3], [0, 4.7], [3.2, 4.3], [5, 3.7], [3.2, 3.1], [0, 2.7], [-3.4, 2.9]]; for (let k = 1; k < P.length - 1; k++) b.tri([P[0][0], P[0][1], 0.12], [P[k + 1][0], P[k + 1][1], 0.12], [P[k][0], P[k][1], 0.12], c); b.tri([5.0, 3.7, 0.12], [6.6, 2.5, 0.12], [6.6, 4.9, 0.12], c); b.tri([-0.6, 4.6, 0.12], [1.6, 4.4, 0.12], [1.6, 5.4, 0.12], c); b.cyl(-3.5, 3.75, 0.13, 0.16, 0.02, 20, 0x10283a, 255, 'z'); for (let k = 0; k < 5; k++) b.tri([-4.9 + k * 0.32, 3.42, 0.14], [-4.6 + k * 0.32, 3.42, 0.14], [-4.75 + k * 0.32, 3.2, 0.14], 0xffffff); });
    // the racks: orange beams on blue uprights, shrink-wrapped pallets, drums, crates stencilled with a fish
    [-14, -6, 6, 14].forEach((x, i) => [-8, 3].forEach((z0, j) => {
      for (let k = 0; k < 4; k++) for (const s of [-1, 1]) b.boxMM(x + s * 0.55 - 0.05, 0, z0 + k * 2 - 0.05 + (k ? k === 3 ? -0.05 : 0 : 0.05), x + s * 0.55 + 0.05, 3.7, z0 + k * 2 + 0.05 + (k ? k === 3 ? -0.05 : 0 : 0.05), 0x2f6a9a, F.METAL); for (const y of [1.55, 3.35]) { b.boxMM(x - 0.6, y, z0, x + 0.6, y + 0.04, z0 + 6, 0x9aa2ac, F.METAL, { bottom: true }); for (const s of [-1, 1]) b.boxMM(x + s * 0.58 - 0.03, y - 0.1, z0, x + s * 0.58 + 0.03, y + 0.05, z0 + 6, ORG, F.METAL); }
      for (let k = 0; k < 4; k++) { const z = z0 + 0.78 + k * 1.48, n = (i * 3 + j * 5 + k) % 4; if (n === 2) { for (const s of [-1, 1]) K.barrel(b, x + s * 0.28, z, s > 0 ? BLU : 0xb8452a); } else if (n === 3) { K.crate(b, x, 0, z, PI / 2, 1.2, 0.66, 1.0, 0x9a7a4a); K.crate(b, x, 0.68, z, PI / 2, 1.1, 0.6, 0.95, 0xa8885a); } else K.pallet(b, x, z, PI / 2, n); }
      for (let k = 0; k < 4; k++) { const z = z0 + 0.8 + k * 1.48; if ((i + j + k) % 3) { K.crate(b, x, 1.6, z, PI / 2, 1.2, 0.8 + (k % 2) * 0.3, 1.0, [0x9a7a4a, 0x5a7a86, 0x8a5a3a][(i + k) % 3]); } else { FN.rbox(b, x - 0.5, 1.6, z - 0.55, x + 0.5, 2.9, z + 0.55, 0.06, 0xd4dde4, F.METAL); } if ((i + k * j) % 2) K.crate(b, x, 3.4, z, PI / 2, 1.1, 0.6, 0.9, 0xa8885a); }
    }));
    for (const [i, [x, z]] of LOOSE.entries()) { if (i % 2) { K.crate(b, x, 0, z, 0, 1.75, 0.9, 1.75, 0x9a7a4a); K.crate(b, x, 0.92, z, 0.08, 1.5, 0.8, 1.5, 0x5a7a86); } else { for (const [p, q] of [[-0.45, -0.42], [0.45, -0.42], [-0.45, 0.42], [0.45, 0.42]]) { K.barrel(b, x + p, z + q, BLU); if ((p > 0) === (q > 0)) K.barrel(b, x + p, z + q, ORG, 0.94); } } }
    K.forklift(b, 9.6, 9.4, 0.7); K.pallet(b, -20.6, -14.6, 0, 1); K.pallet(b, -18.6, -15.2, 0.1, 0); for (let k = 0; k < 5; k++) FN.at(b, -22.4, 0, -4 + k * 1.5, PI / 2, () => { FN.rbox(b, -0.6, 0, -0.5, 0.6, 0.9, 0.5, 0.05, 0xe9eef2, F.METAL); b.boxMM(-0.55, 0.9, -0.45, 0.55, 0.94, 0.45, 0xbfe0f0); for (let i = 0; i < 3; i++) { b.sphere(-0.3 + i * 0.3, 0.97, 0, 0.09, 0.05, 0.3, 12, 8, 0x8a9aa8, F.METAL); } });
    // Salazar's office: glass on two sides, a good carpet, a trophy barracuda, a desk with the ledger
    const g = (x0, z0, x1, z1) => { b.boxMM(x0, 0, z0, x1, 0.95, z1, STL, F.METAL); K.glass(b, x0 + 0.06, 0.95, z0 + 0.06, x1 - 0.06, 3.1, z1 - 0.06); b.boxMM(x0 - 0.02, 0.92, z0 - 0.02, x1 + 0.02, 1.0, z1 + 0.02, 0xc3c8ce, F.METAL); b.boxMM(x0 - 0.02, 3.08, z0 - 0.02, x1 + 0.02, 3.25, z1 + 0.02, 0xc3c8ce, F.METAL, { bottom: true }); const lx = x1 - x0 > z1 - z0, n = Math.round((lx ? x1 - x0 : z1 - z0) / 1.6); for (let k = 0; k <= n; k++) { const c = (lx ? x0 : z0) + k * (lx ? x1 - x0 : z1 - z0) / n; if (lx) b.boxMM(c - 0.04, 0.95, z0, c + 0.04, 3.1, z1, 0xc3c8ce, F.METAL); else b.boxMM(x0, 0.95, c - 0.04, x1, 3.1, c + 0.04, 0xc3c8ce, F.METAL); } };
    g(ox0, oz1 - 0.2, 17, oz1); g(19.2, oz1 - 0.2, hw, oz1); g(ox0 - 0.2, -hd, ox0, oz1); b.boxMM(ox0 - 0.2, 3.25, -hd, hw, 3.45, oz1, STL, F.METAL, { bottom: true }); K.floor(b, ox0, -hd, hw, oz1 - 0.2, 0.02, 0x5a3a2a, F.WOOD); FN.rug(b, 18, 0.024, -13.6, 0, 6.4, 5, 0x1f5a86, 0xf2c14e); for (const x of [15, 20.5]) { K.troffer(b, x, 3.25, -13.4, 1.4, 0.4); lv.lights.push(L.ox + x, 2.8, L.oz - 13.4); }
    FN.rbox(b, 16, 0.7, -15.5, 20, 0.8, -14, 0.03, 0x5a3424, F.WOOD); for (const s of [-1, 1]) FN.rbox(b, 18 + s * 1.5 - 0.42, 0, -15.4, 18 + s * 1.5 + 0.42, 0.7, -14.1, 0.03, 0x4a2a1c, F.WOOD); b.boxMM(16.2, 0.1, -14.16, 19.8, 0.62, -14.1, 0x4a2a1c, F.WOOD); FN.at(b, 18, 0, -14.9, 0.12, () => { b.boxMM(-0.34, 0.8, -0.24, 0.34, 0.86, 0.24, 0x7a1f24); b.boxMM(-0.32, 0.86, -0.22, -0.01, 0.875, 0.22, 0xf6f2e6); b.boxMM(0.01, 0.86, -0.22, 0.32, 0.875, 0.22, 0xf6f2e6); for (let k = 0; k < 7; k++) for (const s of [-0.29, 0.05]) b.boxMM(s, 0.876, -0.17 + k * 0.05, s + 0.22, 0.878, -0.16 + k * 0.05, 0x3a4a6a); }); FN.tableLamp(b, 19.5, 0.8, -15); FN.officeChair(b, 17.6, 0, -16.5, 0, 0x2a1c18); for (const x of [16.8, 19.2]) FN.chair(b, x, 0, -12.6, PI, 0x1f5a86); K.onWall(b, 18, -hd, 0, () => { b.boxMM(-5.9, 0, 0.12, 5.9, 3.24, 0.16, 0x6a4a34, F.WOOD); K.slats(b, 11.6, 0.05, 3.2, 0x7a5236, 0.3); FN.rbox(b, -1.5, 1.7, 0.16, 1.5, 2.5, 0.24, 0.05, 0x3a2418, F.WOOD); b.sphere(0, 2.1, 0.36, 1.1, 0.16, 0.12, 24, 12, 0x9ab4c4, F.METAL); b.tri([1.0, 2.1, 0.36], [1.4, 1.86, 0.36], [1.4, 2.36, 0.36], 0x7a96a8); b.sphere(-0.92, 2.14, 0.45, 0.04, 0.04, 0.03, 10, 8, 0xf2c14e); }); K.onWall(b, hw, -13.5, -PI / 2, () => { b.push(new THREE.Matrix4().makeTranslation(0, 0, 0.36)); FN.shelf(b, -2, 0, 0, 0, { w: 2, h: 2.2, col: 0x5a3424 }); b.pop(); FN.rbox(b, 0.6, 0, 0.1, 1.7, 1.3, 0.95, 0.05, 0x3a4552, F.METAL); K.vaultWheel(b, 1.15, 0.75, 0.95, 0.2, 5); }); FN.plant(b, 13, 0, -16.8, { kind: 2, h: 2 }); K.onWall(b, 14.5, oz1, 0, () => { FN.rbox(b, -1.6, 2.4, 0.02, 1.6, 2.95, 0.08, 0.03, 0x10283a); K.word(b, 'OFFICE', 0, 2.56, 0.086, 2.6, 0.25, SEA); });
    for (let x = -18; x <= 18; x += 9) for (const z of [-10, 0, 10]) { b.cyl(x + 4.5 > 22 ? x : x + 4.5, H - 1.9, z, 0.62, 0.42, 26, 0x2a323c, F.METAL, 'y', 0.18); b.cyl(x + 4.5 > 22 ? x : x + 4.5, H - 1.92, z, 0.55, 0.03, 26, 0xfff1d8, F.EMIT); b.cyl(x + 4.5 > 22 ? x : x + 4.5, H - 1.48, z, 0.02, 1.48, 6, 0x2a323c, F.METAL); lv.lights.push(L.ox + Math.min(x + 4.5, 18), H - 2.4, L.oz + z); }
    K.duct(b, 'z', -17.6, 17.6, 7.0, 0, 1.2, 0.8); K.pipe(b, 'x', -23.6, 23.6, 5.6, -17.5, 0.1, 0xc4232b);
  });
  lv.pts.desk = { x: 18, z: -13.2 };
  lv.pts.spawn = { x: 0, z: hd - 2 };
}

// ---------------------------------------------------------------- Salazar, in the casino: he shoots at you and at the casino
class SalBrain {
  constructor(mgr, c) { this.mgr = mgr; this.char = c; this.fireCd = 1.4; this.seeT = 0; this.sees = false; this.tearT = 2; this.moveT = 0; this.goal = null; this.lastHP = c.health; this.n = 0; }
  onHurt(from) {
    const c = this.char, lost = this.lastHP - c.health;
    this.lastHP = c.health;
    if (lost > 0 && (!from || from.isPlayer)) this.mgr.salHit(lost, false);
  }
  update(dt) {
    const c = this.char, M = this.mgr, r = M.run, P = G.player, pc = P.char;
    if (!r || c.dead) return;
    if (c.health < 5000) { c.health = 9999; this.lastHP = 9999; }
    if (G.cutscene.active || r.down) { c.physics(dt, 0, 0); c.pose.aim = false; return; }
    // from cover to cover at the back of the floor (the stage, the columns)
    this.moveT -= dt;
    if (this.moveT <= 0 || !this.goal) { this.moveT = rand(3, 5.5); const [lx, lz] = [[-6, -15.6], [0, -16.2], [6, -15.6], [2, -13.6], [-2, -14]][Math.floor(Math.random() * 5)]; this.goal = cw(lx, lz); }
    const gx = this.goal[0] - c.x, gz = this.goal[1] - c.z, gd = Math.hypot(gx, gz);
    const dx = pc.x - c.x, dz = pc.z - c.z, d = Math.hypot(dx, dz) || 1;
    this.seeT -= dt;
    if (this.seeT <= 0) { this.seeT = 0.35; this.sees = P.state === 'alive' && d < 55 && los(c.x, c.y + 1.5, c.z, pc.x, pc.y + 1.2, pc.z); }
    if (gd > 0.5) c.physics(dt, gx / gd * 3.2, gz / gd * 3.2, 8); else c.physics(dt, 0, 0);
    c.yaw += angDiff(this.sees ? Math.atan2(dx, dz) : Math.atan2(gx, gz), c.yaw) * Math.min(1, dt * 8);
    c.weapon = 'rifle'; c.pose.aim = this.sees;
    this.fireCd -= dt;
    if (this.sees && this.fireCd <= 0) {
      this.fireCd = rand(0.22, 0.4); this.n++;
      if (this.n % 6 === 0) this.fireCd = rand(1.2, 1.8);
      const ox = c.x, oy = c.y + 1.45, oz = c.z, ex = pc.x + rand(-1.2, 1.2), ey = pc.y + 1.1, ez = pc.z + rand(-1.2, 1.2), l = Math.hypot(ex - ox, ey - oy, ez - oz);
      G.weapons.fire(c, 'rifle', ox + (ex - ox) / l * 0.6, oy, oz + (ez - oz) / l * 0.6, (ex - ox) / l, (ey - oy) / l, (ez - oz) / l, { dmgMul: 0.2 });
    }
    // tearing the place up: he sprays the bar and the tables, and now and then something goes up
    this.tearT -= dt;
    const p = G.map.poi('casino');
    if (this.tearT <= 0 && p && p.spots && p.spots.length && dist(pc.x, pc.z, c.x, c.z) < 70) {
      this.tearT = rand(1.6, 3.2);
      const [sx, sz] = p.spots[Math.floor(Math.random() * p.spots.length)], g = { x: sx, z: sz }, ty = rand(0.8, 1.8);
      const ox = c.x, oy = c.y + 1.45, oz = c.z;
      for (let k = 0; k < 3; k++) G.weapons.tracer(ox, oy, oz, g.x + rand(-0.5, 0.5), ty, g.z + rand(-0.5, 0.5));
      G.weapons.muzzle(ox + Math.sin(c.yaw) * 0.6, oy, oz + Math.cos(c.yaw) * 0.6);
      G.weapons.sparks(g.x, ty, g.z, 14);
      bus.emit('sound', 'rifle', ox, oz);
      bus.emit('gunshot', c, ox, oz, 'rifle');
      if (Math.random() < 0.4) { G.weapons.fireball(g.x, ty, g.z, 0.8); G.weapons.smoke(g.x, ty + 0.5, g.z, 1.4, true); bus.emit('sound', 'explosion', g.x, g.z); if (dist(pc.x, pc.z, g.x, g.z) < 14) M.shakeCam(0.15); }
      else if (Math.random() < 0.5) G.weapons.cash(g.x, ty, g.z);
      if (Math.random() < 0.3) G.ui.speech(c, ['THIS IS MY CASINO NOW!', 'You want it, Tony? Come get it!', 'Burn it! Burn all of it!', 'Twenty years I waited for this!'][Math.floor(Math.random() * 4)]);
    }
  }
}

// ================================================================ the job
export class EndRoad {
  constructor(scene) {
    this.scene = scene;
    this.run = null; this.hq = null; this.wh = null; this.mode = null; this.t = 0; this.shown = null; this.sel = { crew: 'solo', load: 0, ride: 0 };
    this.slideId = 'idle'; this.slideFrom = null; this.slideK = 1; this.lobbyState = null; this.cars = []; this.tony = null; this.fans = [];
    this.hud = document.createElement('div'); this.hud.id = 'eotrHud'; this.hud.style.display = 'none';
    (document.getElementById('hud') || document.body).appendChild(this.hud);
    const tap = this.tap = document.createElement('div');
    tap.style.cssText = 'position:fixed;inset:0;z-index:40;display:none;cursor:pointer;touch-action:none';
    document.body.appendChild(tap);
    tap.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.click(e.clientX, e.clientY); });
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && this.mode === 'screen') this.closeScreen(); });
    this.ray = new THREE.Raycaster(); this.ndc = new THREE.Vector2(); this.camPos = new THREE.Vector3(); this.camLook = new THREE.Vector3(); this.v3 = new THREE.Vector3();
    bus.on('missionFailed', (def, why) => {
      const r = this.run;
      if (!r || def !== r.def) return;
      if (r.outOfLives) this.send('fail', { why: 'The crew is out of lives', team: true });
      else this.send(crewLead(r) === this.me() && !/wasted/i.test(why || '') ? 'fail' : 'out', { why });
      this.end(false);
    });
    bus.on('missionComplete', (def) => { const r = this.run; if (r && def === r.def) this.end(true); });
    G.player.reviveHooks.push(() => this.reviveHook());
  }
  coolLeft() { const t = eotrSave().t || 0; return Math.max(0, COOLDOWN - (Date.now() - t) / 1000); }
  me() { return G.net && G.net.connected ? G.net.myId : 'me'; }

  // ---------------------------------------------------------------- building (lazily, the first time you go down)
  ensure() {
    if (this.hq) return;
    this.hq = buildLevel(HQ, buildHQ);
    this.wh = buildLevel(WH, buildWH);
    this.scene.add(this.hq.mesh, this.wh.mesh);
    { const H = towah(); if (H) this.hq.anchor = [H.doorX, H.doorZ]; }
    const fb = K.begin(new GeoBuilder()); buildFoyer(fb); this.foyer = K.finish(this.scene, fb);
    // the cabin, its doors and its little floor screen
    const g = this.cabin = new THREE.Group(); g.position.set(KX, 0, KZ); g.visible = false; this.scene.add(g);
    g.add(new THREE.Mesh(cabinShell('pink'), cabinMat())); // (the same one as elevator.js's: the handoff from that cabin to this one is invisible)
    const dg = doorLeaf('pink'); this.doorL = new THREE.Mesh(dg, cabinMat()); this.doorR = new THREE.Mesh(dg, cabinMat());
    for (const d of [this.doorL, this.doorR]) { d.position.set(0, 0, 1.215); g.add(d); }
    this.pc = document.createElement('canvas'); this.pc.width = 512; this.pc.height = 720; this.pctx = this.pc.getContext('2d');
    this.ptex = new THREE.CanvasTexture(this.pc);
    const ps = new THREE.Mesh(new THREE.PlaneGeometry(PANEL.w, PANEL.h), new THREE.MeshBasicMaterial({ map: this.ptex, toneMapped: false }));
    ps.position.set(PANEL.x, PANEL.y, 1.2 - 0.035); ps.rotation.y = Math.PI; g.add(ps);
    this.doors(0); this.panel('Tony Towah', '', '');
    for (const [x0, z0, x1, z1] of [[-1.38, -1.3, -1.3, 1.2], [1.3, -1.3, 1.38, 1.2], [-1.38, -1.3, 1.38, -1.2], [0.2, 1.1, 1.38, 1.3], [-1.38, 1.1, -1.0, 1.3]]) G.city.collider(KX + x0, KZ + z0, KX + x1, KZ + z1, 3, 'wall', -1);
    // the giant screen
    this.sc = document.createElement('canvas'); this.sc.width = SW; this.sc.height = SH; this.sctx = this.sc.getContext('2d');
    this.stex = new THREE.CanvasTexture(this.sc);
    this.screen = new THREE.Mesh(new THREE.PlaneGeometry(SCR.w, SCR.h), new THREE.MeshBasicMaterial({ map: this.stex, toneMapped: false }));
    this.screen.position.set(HQ.ox, SCR.y, HQ.oz + SCR.z); this.screen.rotation.y = Math.PI; this.screen.visible = false;
    this.scene.add(this.screen);
    // ceiling fans, the money counter (bills flipping)
    for (const [x, z] of [[-12, -4], [12, 4]]) { const f = new THREE.Mesh((() => { const b = new GeoBuilder(); b.cyl(0, -0.3, 0, 0.12, 0.3, 8, GOLD, F.METAL); for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; b.box(Math.sin(a) * 0.7, -0.32, Math.cos(a) * 0.7, k % 2 ? 0.16 : 1.3, 0.03, k % 2 ? 1.3 : 0.16, 0x3a2414); } return b.build(); })(), MAT.city); f.position.set(HQ.ox + x, HQ.H, HQ.oz + z); f.visible = false; this.scene.add(f); this.fans.push(f); }
    this.bills = new THREE.Mesh((() => { const b = new GeoBuilder(); b.box(0, 0, 0, 0.3, 0.004, 0.15, 0x7ac27a); return b.build(); })(), MAT.city);
    this.bills.position.set(HQ.ox + 8.6, 1.08, HQ.oz - 11.5); this.bills.visible = false; this.scene.add(this.bills);
    const cb = new GeoBuilder(); cb.box(0, 0, 0, 0.4, 0.2, 0.3, 0x1a1a1a); cb.box(0, 0.2, -0.1, 0.3, 0.08, 0.06, 0x3dff8b, F.EMIT);
    const counter = new THREE.Mesh(cb.build(), MAT.city); counter.position.set(HQ.ox + 8.6, 0.9, HQ.oz - 11.5); this.scene.add(counter); this.counter = counter; counter.visible = false;
    this.slide('idle', true);
  }
  doors(open) { const s = 0.6 * open; this.doorL.position.x = -1.0 - s; this.doorR.position.x = -0.4 + s; this.doorOpen = open; }
  panel(a, b, arrow) { rideScreen(this.pctx, 512, 720, { title: 'Tony Towah', name: String(a), sub: String(b || ''), down: arrow === '▼', done: arrow === '●', k: arrow === '●' ? 1 : 0.5, acc: THEMES.pink.acc, t: performance.now() / 1000 }); this.ptex.needsUpdate = true; }
  // which world is showing: 'foyer' (Tony's office floor outside the doors) or 'hq' (the hideout)
  set(which) {
    this.ensure();
    this.cabin.visible = !!which; this.foyer.visible = which === 'foyer'; this.hq.mesh.visible = which === 'hq'; this.screen.visible = which === 'hq';
    for (const f of this.fans) f.visible = which === 'hq';
    this.bills.visible = this.counter.visible = which === 'hq';
    if (which === 'hq') this.spawnCars(); else this.dropCars();
    this.shown = which;
  }
  spawnCars() {
    if (this.cars.length) return;
    for (const [type, x, z, yaw, paint] of [['limo', 13.5, -6.5, Math.PI, 0xff8fb8], ['supercar', 13.5, 1.5, Math.PI, 0xffffff], ['chopper', 15.5, -12.5, -Math.PI / 2, 0xff2f8a]]) {
      const [wx, wz] = hq(x, z), v = G.vehicles.spawn(type, wx, wz, yaw, paint);
      if (!v) continue;
      Object.assign(v, { static: true, noEnter: true, keep: true, noSync: true }); v.y = 0;
      this.cars.push(v);
    }
  }
  dropCars() { for (const v of this.cars) if (!v.removed) G.vehicles.remove(v); this.cars = []; }
  enterHQ() {
    this.ensure();
    const P = G.player;
    if (G.ride && G.ride.active) G.ride.drop();
    if (P.char.vehicle) P.exitVehicle(false);
    if (G.homes && G.homes.at) G.homes.leaveAll();
    if (G.garage && G.garage.interior) G.garage.close();
    if (P.interior && P.interior !== this.hq) P.leaveInteriors();
    P.interior = this.hq;
    if (!this.hq.netKey) this.hq.netKey = `EOTR:${this.me()}`;
    this.set('hq');
  }
  leaveHQ() { const P = G.player; if (P.interior === this.hq) P.interior = null; this.set(null); this.dropTony(); }

  // ---------------------------------------------------------------- arriving from the Tony Towah elevator (handoff: doors shut)
  arrive(first) {
    this.ensure();
    const P = G.player, pc = P.char;
    this.enterHQ();
    this.set(first ? 'foyer' : 'hq');
    pc.floorRef = null; pc.x = KX - 0.2; pc.z = KZ - 0.3; pc.y = 0; pc.yaw = 0; pc.vx = pc.vz = 0; pc.weapon = null; P.aiming = false;
    this.doors(0);
    if (first) this.officeScene(); else this.rideDown();
  }
  // CS.walkTo with a time limit: if someone gets stuck on a wall, they arrive anyway (no cutscene ever hangs)
  walk(CS, c, x, z, speed = 1.5) {
    const f = CS.walkTo(c, x, z, speed), a = CS.active, t0 = a ? a.t : 0, lim = dist(c.x, c.z, x, z) / speed * 1.6 + 1.5;
    return () => { if (f()) return true; if (CS.active && CS.active.t - t0 > lim) { c.x = x; c.z = z; c.vx = c.vz = 0; return true; } return false; };
  }
  elevatorLook(CS) { const R = RIDE_VIEW; CS.cut(KX + R[0], R[1], KZ + R[2], KX + R[3], R[4], KZ + R[5]); }
  doorTask(CS, to, secs = 0.5) { const from = this.doorOpen; let t = 0; CS.tasks.push((dt) => { t = Math.min(secs, t + dt); this.doors(from + (to - from) * ease(t / secs)); return t >= secs; }); }
  floors(CS, from, to, secs, arrow) { let t = 0; CS.tasks.push((dt) => { t = Math.min(secs, t + dt); const f = Math.round(from + (to - from) * ease(t / secs)); if (f !== this._fl) { this._fl = f; this.panel(f > 0 ? f : `B${-f}`, to < from ? 'going down' : 'going up', arrow); } return t >= secs; }); }
  rideDown() {
    const CS = G.cutscene, self = this;
    CS.play('eotrDown', function* () {
      self.elevatorLook(CS);
      self.floors(CS, 1, -3, 0.9, '▼'); bus.emit('sound', 'elevator');
      yield 0.95;
      bus.emit('sound', 'ping'); self.panel('B3', "Tony's hideout", '●');
      self.doorTask(CS, 1);
      yield dolly(CS, [KX + RIDE_VIEW[0], RIDE_VIEW[1], KZ + RIDE_VIEW[2], KX + RIDE_VIEW[3], RIDE_VIEW[4], KZ + RIDE_VIEW[5]], [KX - 0.3, 1.7, KZ - 0.9, KX - 0.4, 1.5, KZ + 6], 1.2);
    }, () => { this.doors(1); const P = G.player; P.spawnAt(...hq(-0.4, -13.6), 0); P.interior = this.hq; G.ui.toast("🎬 Tony's hideout · the screen is at the far end", 3000); });
  }

  // the first time: Tony barges in on the top floor and lays it out on the way down
  officeScene() {
    const CS = G.cutscene, self = this, s = eotrSave(), storyDone = (G.save.data.story || 0) >= 5;
    CS.play('eotrOffice', function* () {
      const P = G.player, pc = P.char;
      self.elevatorLook(CS);
      self.floors(CS, 1, 66, 2.4, '▲'); bus.emit('sound', 'elevator');
      yield 2.5;
      bus.emit('sound', 'ping'); self.panel('PH', "Tony's office", '●');
      const tony = CS.spawnChar('tony', ...hq(3.6, -10.9), -Math.PI / 2); tony.y = 0;
      self.doorTask(CS, 1, 0.9);
      CS.glide(KX + 0.05, 1.72, KZ - 1.05, KX - 0.4, 1.55, KZ + 5, 1.6);
      yield 0.6;
      CS.say('Tony', 'THERE he is! My favourite thief!');
      yield self.walk(CS, tony, KX - 0.4, KZ + 2.3, 2.4);
      // he barges in and shoves you aside
      CS.cut(KX + 1.1, 2.45, KZ + 1.0, KX - 0.5, 1.2, KZ - 0.5);
      CS.say('Tony', 'Move over, move over. My elevator.');
      const walkIn = self.walk(CS, tony, KX - 0.45, KZ - 0.1, 2.2);
      let shoved = false;
      CS.tasks.push((dt) => {
        if (dt > 50) { pc.x = KX + 0.6; pc.z = KZ - 0.6; return true; }
        if (!shoved && tony.z < KZ + 0.6) { shoved = true; CS.shake(0.05, 0.3); }
        if (!shoved) return false;
        pc.x += (KX + 0.6 - pc.x) * Math.min(1, dt * 7); pc.z += (KZ - 0.6 - pc.z) * Math.min(1, dt * 7);
        pc.yaw += angDiff(-Math.PI / 2 - 0.3, pc.yaw) * Math.min(1, dt * 5);
        pc.pose.activity = 'shrug';
        return Math.abs(pc.x - KX - 0.6) < 0.02;
      });
      yield walkIn;
      pc.pose.activity = null;
      yield self.walk(CS, tony, KX - 1.0, KZ - 0.25, 1.2);
      tony.yaw = Math.PI / 2; tony.pose.activity = 'lean';
      self.doorTask(CS, 0, 0.9); bus.emit('sound', 'door');
      yield 1.0;
      self.set('foyer'); // (still the top floor outside; we're going down now)
      bus.emit('sound', 'elevator'); CS.shake(0.03, 0.5);
      self.floors(CS, 66, -3, 34, '▼');
      const onTony = () => CS.cut(KX + 0.95, 1.7, KZ - 0.85, KX - 1.0, 1.55, KZ - 0.15);
      const onYou = () => CS.cut(KX - 0.7, 1.65, KZ + 0.55, KX + 0.55, 1.45, KZ - 0.6);
      const wide = () => CS.cut(KX + 1.1, 2.45, KZ + 1.0, KX - 0.5, 1.2, KZ - 0.5);
      onTony(); tony.pose.activity = 'talk';
      CS.say('Tony', 'Walk with me. Well. Ride with me.'); yield 2.8;
      CS.say('Tony', storyDone ? "Salazar thinks he buried me under that limo. The Barracudas, Reyes, Lenny, Valentina. Every knife in my back, his fingerprints." : 'Salazar. Twenty years that snake has been in my way. The Barracudas, Reyes, my accountant. Every knife in my back, his fingerprints.'); yield 5.2;
      onYou(); CS.say('Tony', 'Tonight it ends. I call it End of the Road. Because that is where he is going.'); yield 4.2;
      wide(); tony.pose.activity = 'point';
      CS.say('Tony', 'First, his warehouse in Allapattah. Barracudas, guns, his books. He keeps a ledger. Old school. It says where he eats.'); yield 5.2;
      onTony(); tony.pose.activity = 'talk';
      CS.say('Tony', "Then you go say hello. He'll run. He always runs. You chase him and you do NOT lose him."); yield 4.8;
      CS.say('Tony', 'Wherever he runs, you finish it. All of it.'); yield 3.4;
      onYou(); CS.say('Tony', 'The details are downstairs. I never talk business in elevators.'); yield 3.4;
      onTony(); tony.pose.activity = 'shrug'; CS.say('Tony', 'Except this one. I own this one.'); yield 3.0;
      wide(); tony.pose.activity = 'lean'; CS.say(null); yield 3.0;
      // the basement
      while (CS.tasks.length) yield 0.1;
      self.set('hq');
      bus.emit('sound', 'ping'); self.panel('B3', "Tony's hideout", '●'); CS.shake(0.03, 0.4);
      self.elevatorLook(CS);
      yield 0.6;
      self.doorTask(CS, 1, 1.0);
      CS.glide(KX - 0.2, 1.7, KZ - 0.9, KX - 0.4, 2.0, KZ + 14, 0.9);
      yield 1.2;
      tony.pose.activity = null;
      CS.say('Tony', 'Welcome to the real office.');
      yield self.walk(CS, tony, KX - 0.4, KZ + 0.4, 1.4);
      const tw = self.walk(CS, tony, ...hq(-0.4, -10), 1.6);
      yield 0.6;
      yield self.walk(CS, pc, KX - 0.35, KZ + 0.5, 1.4);
      const yw = self.walk(CS, pc, ...hq(1.2, -11), 1.5);
      yield tw; yield yw;
      // the establishing shot: the whole hideout from over the elevator, then down the runway with Tony
      yield dolly(CS, [...[HQ.ox + 6, 5.6, HQ.oz - 14.3], HQ.ox - 2, 1.5, HQ.oz + 4], [HQ.ox + 4, 4.2, HQ.oz - 6, HQ.ox, 3.4, HQ.oz + 14], 3.2);
      const t2 = self.walk(CS, tony, ...hq(-3.2, 12.6), 1.7), y2 = self.walk(CS, pc, ...hq(SLOTS[0], LINE_Z), 1.6);
      yield t2; yield y2;
      tony.yaw = Math.PI - 0.5; pc.yaw = 0; tony.pose.activity = 'talk';
      yield* self.slideshow(CS, tony, false);
      // he goes back up, you look around
      tony.pose.activity = null;
      CS.say('Tony', "Look around, everything down here is mine. Don't touch the cars. When you're ready, walk up to the screen and hit Start. I'll come down.");
      CS.cut(HQ.ox + 3, 1.8, HQ.oz + 6.5, HQ.ox - 2, 1.5, HQ.oz + 12.5);
      yield 4.4;
      CS.say(null);
      CS.glide(HQ.ox + 2, 2.2, HQ.oz + 2, KX - 0.4, 1.4, KZ + 1.2, 1.2);
      yield self.walk(CS, tony, ...hq(-0.4, -13.2), 2.0);
      yield self.walk(CS, tony, KX - 0.4, KZ, 1.4);
      tony.yaw = 0;
      self.doorTask(CS, 0, 0.9); bus.emit('sound', 'door');
      yield 1.2;
    }, () => {
      s.briefed = true; G.save.dirty();
      this.set('hq'); this.doors(0); this.slide('idle', true);
      const P = G.player; P.interior = this.hq; P.spawnAt(...hq(SLOTS[0], LINE_Z - 1.4), Math.PI);
      G.ui.bigText('END OF THE ROAD', '#ff5fa2', 'Walk up to the screen to plan the heist');
    });
  }
  // Tony at the screen: the stages, slide by slide (short: the second time round)
  *slideshow(CS, tony, short) {
    const S = (id, line, secs, act) => { this.slide(id); if (act) tony.pose.activity = act; CS.say('Tony', line); return secs; };
    const scr = () => CS.cut(HQ.ox, SCR.y, HQ.oz + 1.5, HQ.ox, SCR.y, HQ.oz + SCR.z);
    const twoShot = () => CS.cut(HQ.ox + 4.5, 1.9, HQ.oz + 6.8, HQ.ox - 2.6, 2.6, HQ.oz + 13.5);
    const close = () => CS.cut(HQ.ox - 1.2, 1.75, HQ.oz + 9.6, tony.x, 1.6, tony.z);
    if (!short) { scr(); yield S('title', 'End of the Road. My masterpiece.', 3.2, 'point'); }
    twoShot(); yield S('wh', short ? 'His warehouse. Clear it, find the ledger.' : "One. His warehouse. Full of Barracudas. Salazar won't be there, he never gets his hands dirty. Clear it and find his ledger.", short ? 3 : 5.4, 'point');
    scr(); yield S('visit', short ? 'La Brisa. He sees you, he runs.' : "Two. La Brisa, in Wynwood. He has lunch there every day, same table. He'll see you coming and he'll run. Let him.", short ? 3 : 5.2);
    close(); yield S('chase', short ? "Don't lose him." : "Three. You chase him. You stay on him. He'll run to the one place he thinks is safe.", short ? 2.4 : 4.6, 'talk');
    scr(); yield S('casino', short ? 'My casino. Go in after him.' : "Four. My casino. He's been buying my pit bosses for months. He thinks it's his already. When he runs in there, you go in after him.", short ? 3 : 5.6);
    twoShot(); yield S('pay', short ? 'Three million each.' : "Five. Three million. Each. My money. Don't ask why I'm generous, just say thank you.", short ? 2.6 : 4.6, 'shrug');
    CS.say(null);
  }

  // ---------------------------------------------------------------- the screen: slides, planning, the online lobby
  slide(id, instant) {
    if (id === this.slideId && !instant) { this.drawScreen(); return; }
    this.slideFrom = instant ? null : this.slideId; this.slideId = id; this.slideK = instant ? 1 : 0;
    if (this.sc) this.drawScreen();
  }
  drawScreen() {
    const c = this.sctx;
    if (!c) return;
    const k = ease(clamp(this.slideK, 0, 1));
    c.save(); c.fillStyle = '#07060a'; c.fillRect(0, 0, SW, SH);
    if (this.slideFrom && k < 1) { c.save(); c.translate(-k * SW, 0); this.drawSlide(c, this.slideFrom); c.restore(); c.save(); c.translate((1 - k) * SW, 0); this.drawSlide(c, this.slideId); c.restore(); }
    else this.drawSlide(c, this.slideId);
    c.restore();
    this.stex.needsUpdate = true;
  }
  drawSlide(c, id) {
    const t = this.t, grad = c.createLinearGradient(0, 0, 0, SH);
    grad.addColorStop(0, '#1a0a1c'); grad.addColorStop(1, '#07060a'); c.fillStyle = grad; c.fillRect(0, 0, SW, SH);
    c.strokeStyle = 'rgba(255,47,138,0.12)'; c.lineWidth = 1;
    for (let x = 0; x < SW; x += 64) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, SH); c.stroke(); }
    for (let y = 0; y < SH; y += 64) { c.beginPath(); c.moveTo(0, y); c.lineTo(SW, y); c.stroke(); }
    c.textBaseline = 'middle'; c.textAlign = 'left';
    const big = (s, x, y, px, col = '#fff', align = 'left') => { c.textAlign = align; c.fillStyle = col; c.font = `900 ${px}px Georgia, serif`; c.fillText(s, x, y); c.textAlign = 'left'; };
    const small = (s, x, y, px = 26, col = '#d8c8d8', align = 'left') => { c.textAlign = align; c.fillStyle = col; c.font = `600 ${px}px system-ui, sans-serif`; c.fillText(s, x, y); c.textAlign = 'left'; };
    const head = (n, title, sub) => { c.fillStyle = '#ff2f8a'; c.fillRect(0, 0, 14, SH); small(n, 60, 70, 30, '#ff7ab0'); big(title, 60, 130, 76); small(sub, 60, 200, 28); };
    switch (id) {
      case 'idle': case 'title': {
        c.shadowColor = '#ff2f8a'; c.shadowBlur = 40; big('END OF THE ROAD', SW / 2, 210, 120, '#ffd1e6', 'center'); c.shadowBlur = 0;
        small(id === 'title' ? 'A TONY MORETTI PRODUCTION' : this.coolLeft() > 0 ? `Next run in ${fmtT(this.coolLeft())}` : 'Walk up to the screen to plan the heist', SW / 2, 320, 30, '#ff7ab0', 'center');
        for (let i = 0; i < 9; i++) { c.fillStyle = `rgba(255,47,138,${0.25 + 0.25 * Math.sin(t * 3 + i)})`; c.fillRect(SW / 2 - 360 + i * 80, 380, 50, 6); }
        break;
      }
      case 'wh': {
        head('1 · THE WAREHOUSE', 'Barracuda Import·Export', 'Allapattah · about a dozen Barracudas · his ledger is in the office');
        c.strokeStyle = '#7fd4ff'; c.lineWidth = 4; c.strokeRect(760, 230, 440, 230); c.strokeRect(1060, 240, 130, 70);
        for (const [x, y] of [[800, 300], [880, 420], [960, 330], [1020, 400], [1100, 420], [900, 260], [1150, 360]]) { c.fillStyle = Math.sin(t * 5 + x) > 0 ? '#ff3040' : '#7a1020'; c.beginPath(); c.arc(x, y, 10, 0, 7); c.fill(); }
        small('📒 LEDGER', 1070, 275, 20, '#ffd23f'); small('ENTRANCE ▲', 940, 485, 20, '#7fd4ff');
        break;
      }
      case 'visit': {
        head('2 · THE VISIT', 'La Brisa', 'Wynwood · he eats lunch on the terrace every day, same table');
        c.fillStyle = '#ffffff'; c.beginPath(); c.arc(960, 360, 60, 0, 7); c.fill(); c.fillStyle = '#ff2f8a'; c.fillRect(950, 240, 20, 60); c.beginPath(); c.moveTo(860, 250); c.lineTo(1060, 250); c.lineTo(960, 200); c.fill();
        small('SALAZAR', 910, 450, 24, '#ffd23f'); small('He sees you → he runs', 60, 300, 32, '#fff');
        break;
      }
      case 'chase': {
        head('3 · THE CHASE', "Don't lose him", 'He runs to the one place he thinks is safe');
        c.strokeStyle = '#ffd23f'; c.lineWidth = 8; c.setLineDash([24, 16]); c.lineDashOffset = -t * 60; c.beginPath(); c.moveTo(700, 420); c.bezierCurveTo(820, 260, 960, 480, 1080, 300); c.lineTo(1180, 260); c.stroke(); c.setLineDash([]);
        c.fillStyle = '#fff'; c.beginPath(); c.arc(1180, 260, 16, 0, 7); c.fill(); small('?', 1172, 262, 22, '#111');
        break;
      }
      case 'casino': {
        head('4 · THE FLAMINGO', 'The Flamingo Casino', "He thinks it's his. It's mine. Go in after him.");
        c.fillStyle = '#ff7ab0'; c.fillRect(780, 260, 400, 200); c.fillStyle = '#2b1520'; c.fillRect(800, 300, 360, 140); small('FLAMINGO', 980, 280, 26, '#fff', 'center');
        for (let i = 0; i < 12; i++) { c.fillStyle = Math.sin(t * 8 + i) > 0 ? '#ffd23f' : '#5a4a1a'; c.beginPath(); c.arc(800 + i * 33, 470, 6, 0, 7); c.fill(); }
        break;
      }
      case 'pay': {
        head('5 · THE PAYDAY', '$3,000,000', 'Each. Tony\'s money. Don\'t ask, just say thank you.');
        c.shadowColor = '#ffd23f'; c.shadowBlur = 30; big('$3,000,000', 980, 360, 110, '#ffd23f', 'center'); c.shadowBlur = 0; small('EACH', 980, 440, 34, '#fff', 'center');
        break;
      }
      case 'closed': {
        big('SALAZAR', SW / 2, 200, 130, '#ffffff', 'center');
        c.save(); c.translate(SW / 2 + 40, 290); c.rotate(-0.15); c.strokeStyle = '#ff3040'; c.lineWidth = 10; c.strokeRect(-230, -60, 460, 120); big('CLOSED', 0, 4, 96, '#ff3040', 'center'); c.restore();
        break;
      }
      case 'retire': {
        c.shadowColor = '#ff2f8a'; c.shadowBlur = 40; big('THE END OF THE ROAD', SW / 2, 190, 96, '#ffd1e6', 'center'); c.shadowBlur = 0;
        small("Thanks, kid. Star Island, a boat, a lot of flamingos. — T.", SW / 2, 300, 34, '#ff7ab0', 'center');
        big('$3,000,000 EACH', SW / 2, 400, 64, '#ffd23f', 'center');
        break;
      }
      case 'plan': this.drawPlan(c); break;
      case 'lobby': this.drawLobby(c); break;
    }
  }
  btn(c, id, x, y, w, h, label, on, off, sub) {
    c.fillStyle = off ? '#16121a' : on ? '#ff2f8a' : '#2a1626'; c.fillRect(x, y, w, h);
    c.strokeStyle = off ? '#2a2430' : on ? '#ffd1e6' : '#ff2f8a'; c.lineWidth = 3; c.strokeRect(x, y, w, h);
    c.fillStyle = off ? '#5a5060' : '#fff'; c.font = `800 ${sub ? 24 : 28}px system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(label, x + w / 2, y + h / 2 - (sub ? 11 : 0));
    if (sub) { c.font = '500 16px system-ui, sans-serif'; c.fillStyle = off ? '#5a5060' : '#ffd1e6'; c.fillText(sub, x + w / 2, y + h / 2 + 16); }
    c.textAlign = 'left';
    if (!off) this.btns.push({ id, x, y, w, h });
  }
  drawPlan(c) {
    this.btns = [];
    const S = this.sel, net = !!(G.net && G.net.connected), online = S.crew === 'online';
    c.fillStyle = '#ff2f8a'; c.fillRect(0, 0, SW, 64);
    c.fillStyle = '#fff'; c.font = '900 32px Georgia, serif'; c.textBaseline = 'middle'; c.fillText('HEIST PLANNING · END OF THE ROAD', 30, 34);
    c.textAlign = 'right'; c.fillText(`${fmtMoney(PAY)} EACH`, SW - 30, 34); c.textAlign = 'left';
    const row = (label, y) => { c.fillStyle = '#ff7ab0'; c.font = '800 24px system-ui, sans-serif'; c.fillText(label, 40, y + 32); };
    row('CREW', 90); this.btn(c, 'c:solo', 230, 90, 330, 64, 'SOLO', !online, false, '2 lives'); this.btn(c, 'c:online', 580, 90, 330, 64, 'ONLINE CREW', online, !net, net ? 'up to 4 · 3 team lives' : 'host or join a game first');
    row('LOADOUT', 180); LOADOUTS.forEach((l, i) => this.btn(c, 'l:' + i, 230 + i * 350, 180, 330, 64, l.label, S.load === i, false));
    row('RIDE', 270); RIDES.forEach((r2, i) => this.btn(c, 'r:' + i, 230 + i * 350, 270, 330, 64, r2.label, S.ride === i, false));
    const cool = this.coolLeft();
    if (cool > 0) { c.fillStyle = '#ff7ab0'; c.font = '700 26px system-ui, sans-serif'; c.fillText(`The heat is still on from the last run · ${fmtT(cool)}`, 230, 395); }
    else this.btn(c, 'go', 230, 370, 520, 80, online ? 'OPEN THE LOBBY' : 'START HEIST', true, false, online ? 'your crew lines up here' : 'Tony comes down for the last word');
    this.btn(c, 'back', 770, 370, 280, 80, 'BACK', false, false);
  }
  drawLobby(c) {
    this.btns = [];
    const S = this.lobbyState;
    if (!S) return;
    const inL = new Set(S.members.map((m) => m.id)), others = S.host && G.net && G.net.connected ? G.net.remoteList().filter((p) => !inL.has(p.id)) : [], inv = (G.heists && G.heists.invitedOut) || new Set();
    c.fillStyle = '#ff2f8a'; c.fillRect(0, 0, SW, 64);
    c.fillStyle = '#fff'; c.font = '900 32px Georgia, serif'; c.textBaseline = 'middle'; c.fillText(`END OF THE ROAD · CREW ${S.members.length}/4`, 30, 34);
    c.textAlign = 'right'; c.font = '700 22px system-ui, sans-serif'; c.fillText(`${S.host ? 'YOU ARE HOSTING' : 'HOST: ' + S.leaderName} · ${LOADOUTS[(S.plan.load | 0) % 3].label} · ${RIDES[(S.plan.ride | 0) % 3].label}`, SW - 30, 34); c.textAlign = 'left';
    S.members.forEach((m, i) => {
      const y = 90 + i * 70;
      c.fillStyle = '#2a1626'; c.fillRect(40, y, 560, 58); c.fillStyle = '#ff2f8a'; c.fillRect(40, y, 58, 58);
      c.fillStyle = '#fff'; c.font = '900 30px system-ui, sans-serif'; c.textAlign = 'center'; c.fillText(String(i + 1), 69, y + 30); c.textAlign = 'left';
      c.font = '800 28px system-ui, sans-serif'; c.fillText(String(m.name).slice(0, 18), 115, y + 30);
      c.fillStyle = m.id === S.leaderId ? '#ffd23f' : '#3dff8b'; c.font = '800 20px system-ui, sans-serif'; c.textAlign = 'right'; c.fillText(m.id === S.leaderId ? 'HOST' : 'READY', 585, y + 30); c.textAlign = 'left';
    });
    if (S.host) {
      c.fillStyle = '#ff7ab0'; c.font = '800 24px system-ui, sans-serif'; c.fillText('INVITE · ANYONE IN YOUR SESSION', 660, 100);
      if (!others.length) { c.fillStyle = '#9a8a9a'; c.font = '600 22px system-ui, sans-serif'; c.fillText('Nobody else is in your session right now.', 660, 150); }
      others.slice(0, 4).forEach((p, i) => {
        const y = 125 + i * 62;
        c.fillStyle = '#fff'; c.font = '700 26px system-ui, sans-serif'; c.fillText(String(p.name).slice(0, 16), 660, y + 26);
        if (inv.has(p.id)) { c.fillStyle = '#3dff8b'; c.font = '800 20px system-ui, sans-serif'; c.fillText('INVITED', 1060, y + 26); }
        else this.btn(c, 'i:' + p.id, 1020, y, 210, 52, 'INVITE', false, false);
      });
      if (others.some((p) => !inv.has(p.id))) this.btn(c, 'iall', 660, 380, 300, 60, 'INVITE EVERYONE', false, false);
      this.btn(c, 'start', 40, 400, 360, 80, 'START HEIST', true, false, `${S.members.length} in the crew`);
      this.btn(c, 'cancel', 420, 400, 200, 80, 'CANCEL', false, false);
    } else {
      c.fillStyle = '#ffd1e6'; c.font = '700 28px system-ui, sans-serif'; c.fillText(`Waiting for ${String(S.leaderName).slice(0, 16)} to start…`, 660, 200);
      this.btn(c, 'leave', 660, 400, 260, 80, 'LEAVE', false, false);
    }
  }
  click(cx, cy) {
    if (!this.mode || !this.screen) return;
    this.ndc.set(cx / innerWidth * 2 - 1, -(cy / innerHeight) * 2 + 1);
    this.ray.setFromCamera(this.ndc, G.camera);
    const hit = this.ray.intersectObject(this.screen)[0];
    if (!hit || !hit.uv || this.slideK < 1) return;
    const px = hit.uv.x * SW, py = (1 - hit.uv.y) * SH;
    const b = (this.btns || []).find((r) => px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h);
    if (!b) return;
    bus.emit('sound', 'ui');
    const [k, v] = b.id.split(':');
    const S = this.sel;
    switch (k) {
      case 'c': S.crew = v; break;
      case 'l': S.load = +v; break;
      case 'r': S.ride = +v; break;
      case 'back': this.closeScreen(); return;
      case 'go': {
        if (S.crew === 'online' && G.net && G.net.connected && G.heists) { this.mode = null; G.heists.hostLobby(G.heists.whById('tony'), { kind: 'eotr', crew: 'online', load: S.load, ride: S.ride }); }
        else { this.closeScreen(true); this.start({ kind: 'eotr', crew: 'solo', load: S.load, ride: S.ride }); }
        return;
      }
      case 'i': if (G.heists) G.heists.lobbyAction('invite', b.id.slice(2)); return;
      case 'iall': if (G.heists) G.heists.lobbyAction('inviteall'); return;
      case 'start': case 'cancel': case 'leave': if (G.heists) G.heists.lobbyAction(k); return;
    }
    this.drawScreen();
  }
  openScreen() {
    if (this.run || this.mode) return;
    if (G.missions.active) { G.ui.toast('Finish or abandon your current job first'); return; }
    if (G.police.stars) G.police.clear(); // the planning screen is a heist lobby: you come in clean
    const P = G.player;
    P.activity = null; P.aiming = false; P.char.weapon = null;
    this.mode = 'screen'; this.walkTo = { x: HQ.ox + SIDE.x, z: HQ.oz + SIDE.z, yaw: Math.PI * 0.8 };
    this.camPos.copy(G.camera.position); G.camera.getWorldDirection(this.v3); this.camLook.copy(G.camera.position).addScaledVector(this.v3, 10);
    P.cinematic = true; G.input.unlock && G.input.unlock();
    document.body.classList.add('inlobby');
    this.tap.style.display = 'block';
    this.slide('plan');
    bus.emit('sound', 'ui');
  }
  closeScreen(keep) {
    if (!this.mode) return;
    this.mode = null; this.tap.style.display = 'none';
    document.body.classList.remove('inlobby');
    G.player.cinematic = false;
    if (!keep) this.slide('idle');
  }
  // heists.js's lobby, drawn on the screen (HeistLobby.show hands eotr lobbies to us)
  lobbyInfo(plan) {
    return { title: 'End of the Road', sub: "Tony's last job", target: 'Salazar', approach: LOADOUTS[(plan.load | 0) % 3].label, take: `${fmtMoney(PAY)} each`, theme: { board: 0x2a0a1c, line: 0xff2f8a, title: 'End of the Road' } };
  }
  lobbyShow(state) {
    this.ensure();
    const first = this.mode !== 'lobby';
    this.lobbyState = state;
    if (G.player.interior !== this.hq) { this.enterHQ(); G.player.spawnAt(...hq(0, 8), 0); G.ui.fade(); }
    this.hq.netKey = `EOTR:${state.leaderId}`;
    const i = Math.max(0, state.members.findIndex((m) => m.id === this.me()));
    this.walkTo = { x: HQ.ox + SLOTS[i % 4], z: HQ.oz + LINE_Z, yaw: 0 };
    if (first) {
      if (!this.mode) { this.camPos.copy(G.camera.position); G.camera.getWorldDirection(this.v3); this.camLook.copy(G.camera.position).addScaledVector(this.v3, 10); }
      this.mode = 'lobby'; G.player.cinematic = true; G.input.unlock && G.input.unlock();
      document.body.classList.add('inlobby'); this.tap.style.display = 'block';
      this.slide('lobby');
    } else this.drawScreen();
  }
  lobbyClose() { if (this.mode === 'lobby') { this.lobbyState = null; this.closeScreen(); } }
  // the player walks to their mark / next to the screen while the screen is up (called from Player.update)
  playerStep(dt) {
    const pc = G.player.char, w = this.walkTo;
    if (!w) { pc.physics(dt, 0, 0); pc.animate(dt); return; }
    const dx = w.x - pc.x, dz = w.z - pc.z, d = Math.hypot(dx, dz);
    if (d > 0.12) { const v = Math.min(2.4, d * 2.5); pc.physics(dt, dx / d * v, dz / d * v, 10); pc.yaw += angDiff(Math.atan2(dx, dz), pc.yaw) * Math.min(1, dt * 8); }
    else { pc.physics(dt, 0, 0); pc.yaw += angDiff(w.yaw, pc.yaw) * Math.min(1, dt * 5); }
    pc.animate(dt);
  }
  // the camera zooms in on the screen (planning) or out to show the line-up (lobby); runs after the player camera
  camera(dt) {
    if (!this.mode) return;
    const cam = G.camera, lobby = this.mode === 'lobby';
    const tp = lobby ? this.v3.set(HQ.ox, 3.1, HQ.oz - 2.5) : this.v3.set(HQ.ox, SCR.y, HQ.oz + 1.0);
    const k = 1 - Math.exp(-dt * 2.6);
    this.camPos.lerp(tp, k);
    const lx = HQ.ox, ly = lobby ? 2.6 : SCR.y, lz = HQ.oz + SCR.z;
    this.camLook.x += (lx - this.camLook.x) * k; this.camLook.y += (ly - this.camLook.y) * k; this.camLook.z += (lz - this.camLook.z) * k;
    cam.position.copy(this.camPos); cam.lookAt(this.camLook);
    if (Math.abs(cam.fov - 50) > 0.5) { cam.fov = 50; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();
  }

  // ---------------------------------------------------------------- online crews
  send(k, extra) {
    const r = this.run;
    if (!r || !r.mates.length || !G.net || !G.net.connected) return;
    for (const id of r.mates) G.net.send(Object.assign({ t: 'heist', to: id, ev: 'eotr', k, lead: r.lead, name: G.save.data.name || 'Your crew' }, extra || {}));
  }
  onNet(m) {
    const r = this.run, who = m.name || 'Your crew';
    if (!r || m.lead !== r.lead) return;
    switch (m.k) {
      case 'kill': { const set = m.set === 'ca' ? r.caGuards : r.whGuards, i = m.i | 0; (m.set === 'ca' ? r.caKilled : r.whKilled).add(i); const c = set[i]; if (c && !c.dead) { c.synced = true; c.health = 0; c.die(null, 'fist'); } break; }
      case 'desk': if (!r.desk) { r.desk = true; G.ui.toast(`📒 ${who} found Salazar's ledger: La Brisa, in Wynwood`, 4200); } break;
      case 'flee': if (!r.fled) this.flee(true); break;
      case 'car': if (r.chase && typeof m.s === 'number') { r.chase.netS = m.s; r.chase.netT = 0; } break;
      case 'arrive': if (!r.arrived) this.arriveCasino(); break;
      case 'shp': if (typeof m.d === 'number') this.salHit(m.d, true); break;
      case 'fin': if (!r.down) this.finale(); break;
      case 'life': if (typeof m.lives === 'number' && m.lives < r.lives) { r.lives = Math.max(0, m.lives | 0); G.ui.toast(`🩹 ${who} went down · ${r.lives} team ${r.lives === 1 ? 'life' : 'lives'} left`, 3500); } break;
      case 'out': G.ui.toast(`🦩 ${who} is out of the job${m.why ? ` (${String(m.why).replace(/\.$/, '')})` : ''}`, 4000); r.mates = r.mates.filter((id) => id !== m.from); break;
      case 'fail':
        if (!(m.from === crewLead(r) || m.team)) break;
        if (G.missions.active && G.missions.active.def === r.def) G.missions.fail(m.team ? 'The crew is out of lives.' : `${who} called it off.`);
        else { G.ui.toast(m.team ? '🦩 The crew is out of lives' : `🦩 ${who} called it off`, 3500); r.cancel = true; if (G.cutscene.active) G.cutscene.skip(); this.end(false); }
        break;
    }
  }
  crewChars() { const out = [G.player.char]; if (this.run && G.net && G.net.connected) for (const id of this.run.mates) { const rm = G.net.remotes.get(id); if (rm && rm.char) out.push(rm.char); } return out; }

  // ---------------------------------------------------------------- go time
  start(plan, asMember) {
    G.police.clear();
    if (this.run) return;
    if (G.missions.active) { G.ui.toast('Finish or abandon your current job first'); return; }
    const me = this.me(), online = !!(plan && plan.crew === 'online' && G.net && G.net.connected);
    this.ensure();
    const r = this.run = { plan, online, member: !!asMember, lead: asMember ? asMember.leader : me, mates: online ? (plan.mates || []).filter((id) => id !== me) : [],
      lives: online ? 3 : 2, maxLives: online ? 3 : 2, stage: 'brief', t: 0, whGuards: [], caGuards: [], whKilled: new Set(), caKilled: new Set(), desk: false, fled: false, chase: null, arrived: false,
      salHP: 0, salMax: 0, down: false, done: false, cancel: false, props: [], syncT: 0, slot: 0 };
    r.slot = online ? Math.max(0, (plan.mates || []).indexOf(me)) : 0;
    this.hq.netKey = `EOTR:${r.lead}`; this.wh.netKey = `BARRACUDA:${r.lead}`;
    if (this.mode) this.closeScreen(true);
    if (G.player.interior !== this.hq) this.enterHQ();
    this.dropTony();
    r.def = this.makeDef();
    this.gear(LOADOUTS[(plan.load | 0) % 3]);
    G.ui.bigText('END OF THE ROAD', '#ff5fa2', online ? `Crew of ${r.mates.length + 1}` : 'Solo');
    this.goScene();
  }
  gear(L) {
    const inv = G.save.data.inv;
    for (const [id, m, rs] of L.guns) { inv.weapons[id] = inv.weapons[id] || { mag: m, reserve: 0 }; inv.weapons[id].reserve += rs; inv.weapons[id].mag = m; }
    if (L.armor) { inv.armor = (inv.armor || 0) + 1; G.player.char.armor = 100; }
    bus.emit('invChanged'); G.save.dirty();
  }
  // Tony comes back down, the crew steps aside, one more time through the plan, then out the door
  goScene() {
    const CS = G.cutscene, self = this, r = this.run;
    CS.play('eotrGo', function* () {
      const pc = G.player.char, sx = SLOTS[r.slot % 4];
      pc.x = HQ.ox + sx; pc.z = HQ.oz + LINE_Z; pc.yaw = 0; pc.y = 0;
      self.slide('title');
      CS.cut(HQ.ox + 0.5, 2.4, HQ.oz + 5.5, HQ.ox, 3.0, HQ.oz + 14);
      yield 1.0;
      // the camera turns around: the elevator opens and Tony walks out
      yield dolly(CS, [HQ.ox + 0.5, 2.4, HQ.oz + 5.5, HQ.ox, 3.0, HQ.oz + 14], [HQ.ox + 1.6, 2.1, HQ.oz + 7.5, KX - 0.4, 1.5, KZ + 1.3], 2.0);
      bus.emit('sound', 'ping');
      const tony = CS.spawnChar('tony', KX - 0.4, KZ + 0.1, 0); tony.y = 0;
      self.doors(0); self.doorTask(CS, 1, 0.9);
      yield 0.9;
      CS.say('Tony', 'Alright, alright. Everybody look at me.');
      const tw = self.walk(CS, tony, ...hq(-0.4, 6), 2.2);
      CS.glide(HQ.ox + 2.6, 1.9, HQ.oz + 9.5, HQ.ox - 0.4, 1.5, HQ.oz + 3, 1.0);
      // the crew steps aside to watch
      const side = sx <= 0 ? -5.2 + sx * 0.6 : 5.2 + sx * 0.6;
      yield 1.2;
      const yw = self.walk(CS, pc, HQ.ox + side, HQ.oz + LINE_Z - 1.2, 1.5);
      yield tw;
      yield self.walk(CS, tony, ...hq(0, 12.4), 1.6);
      tony.yaw = Math.PI; pc.yaw += 0;
      yield yw;
      pc.yaw = Math.atan2(HQ.ox - pc.x, HQ.oz + 12.4 - pc.z);
      self.doorTask(CS, 0, 0.9);
      tony.pose.activity = 'talk';
      CS.say('Tony', 'One more time, so nobody screws it up.'); yield 2.4;
      yield* self.slideshow(CS, tony, true);
      CS.cut(HQ.ox - 1.4, 1.75, HQ.oz + 9.2, HQ.ox, 1.6, HQ.oz + 12.4); tony.pose.activity = 'point';
      CS.say('Tony', "Now get out of my basement. Your ride's out front. And kid... come back."); yield 3.6;
      CS.say(null);
    }, () => { if (this.run === r && !r.cancel) this.depart(); });
  }
  // out the front door of Tony Towah, the ride at the curb, mission on
  depart() {
    const r = this.run, P = G.player, H = towah();
    this.slide('idle', true);
    this.leaveHQ();
    const fr = frameOf(H), [dx, dz] = poiToWorld(fr, 0, H.D / 2 + 3), rd = G.map.nearestRoad(dx, dz), e = rd.edge;
    let fx = e.dx, fz = e.dz;
    const rx = -fz, rz = fx, off = r.slot * 6.5;
    const sideK = (dx - rd.x) * rx + (dz - rd.z) * rz > 0 ? 1 : -1;            // the curb on the tower's side
    const cx = rd.x + rx * 3.2 * sideK + fx * off, cz = rd.z + rz * 3.2 * sideK + fz * off;
    if (sideK < 0) { fx = -fx; fz = -fz; }
    const R = RIDES[(r.plan.ride | 0) % 3];
    const v = G.vehicles.spawn(R.id, cx, cz, Math.atan2(fx, fz), R.paint);
    if (v) { v.keep = true; v.mission = true; r.ride = v; }
    P.spawnAt(cx - rx * 2.6 * sideK, cz - rz * 2.6 * sideK, Math.atan2(rx * sideK, rz * sideK));
    G.ui.fade();
    r.stage = 'wh';
    if (!G.missions.start(r.def, { noCall: true })) { this.end(false); return; }
    G.ui.toast('🦩 Your ride is at the curb. Salazar\'s warehouse is on the map.', 4200);
  }
  // Salazar's warehouse and La Brisa are real buildings in the city (map.js SPOTS, built by spots.js)
  whDoor() {
    const s = G.map.spot('barracuda');
    if (s) return { x: s.out[0], z: s.out[1], yaw: s.yaw, label: "Salazar's warehouse" };
    const rd = G.map.nearestRoad(WH_AT[0], WH_AT[1]); return { x: rd.x, z: rd.z, yaw: 0, label: "Salazar's warehouse" };
  }
  brisa() {
    const s = G.map.spot('brisa');
    const t = s && s.table ? s.table : { x: BRISA_AT[0], z: BRISA_AT[1] };
    const o = s ? s.out : [t.x, t.z], rd = G.map.nearestRoad(o[0], o[1]), e = rd.edge;
    const side = (o[0] - rd.x) * -e.dz + (o[1] - rd.z) * e.dx > 0 ? 1 : -1;  // which side of the road the restaurant is on
    return { x: t.x, z: t.z, seat: s && s.seat, along: s ? s.along : [e.dx, e.dz], out: s ? [Math.sin(s.yaw), Math.cos(s.yaw)] : [0, 1], rx: rd.x, rz: rd.z, ex: e.dx, ez: e.dz, w: e.w, s: side, label: 'La Brisa' };
  }
  casinoDoor() { const p = G.map.poi('casino'), [x, z] = poiToWorld(casinoFr(), 0, p.D / 2 + 3); return { x, z, label: 'The Flamingo Casino' }; }
  makeDef() {
    const r = this.run, self = this;
    const steps = [
      { type: 'custom', text: "Go to Salazar's warehouse in Allapattah", loc: () => self.whDoor(), update: () => r.inWH || r.desk },
      { type: 'custom', text: "Take out the Barracudas and find Salazar's ledger in the office", noMarker: true, onStart: () => { r.stage = 'wh'; }, update: () => r.desk },
      { type: 'custom', text: 'Get to La Brisa: Salazar is having lunch', loc: () => self.brisa(), onStart: () => { r.stage = 'visit'; self.setupBrisa(); }, update: () => r.fled },
      { type: 'custom', text: "Chase Salazar. Don't lose him", noMarker: false, loc: () => self.brisa(), onStart: () => { r.stage = 'chase'; }, update: (a) => { if (r.chase) { a.loc = { x: r.chase.car.x, z: r.chase.car.z, label: 'Salazar' }; } return r.arrived; } },
      { type: 'custom', text: 'Salazar ran into the Flamingo Casino. Go in and finish it', loc: () => self.casinoDoor(), onStart: () => { r.stage = 'casino'; }, update: () => r.done },
    ];
    return { id: 'endroad', contact: 'tony', title: 'End of the Road', pay: 0, desc: "Tony's last job: Salazar.", intro: '', outro: '', payout: () => self.payout(), steps };
  }

  // ---------------------------------------------------------------- 1 · the warehouse
  enterWH() {
    const r = this.run, P = G.player;
    if (!r) return;
    if (P.char.vehicle) P.exitVehicle(false);
    this.wh.mesh.visible = true;
    { const d = this.whDoor(); this.wh.anchor = [d.x, d.z]; }
    P.interior = this.wh;
    P.spawnAt(WH.ox + this.wh.pts.spawn.x, WH.oz + this.wh.pts.spawn.z, Math.PI);
    G.ui.fade(); bus.emit('sound', 'door');
    r.inWH = true;
    if (!r.whGuards.length) {
      const group = { alert: false };
      WH_GUARDS.forEach(([x, z, yaw], i) => r.whGuards.push(this.guard(WH.ox + x, WH.oz + z, yaw, group, i % 3 ? 'smg' : 'rifle')));
      for (const i of r.whKilled) { const c = r.whGuards[i]; if (c) { c.synced = true; c.health = 0; c.dead = true; G.npc.remove(c); } }
    }
    G.ui.toast('🔫 Barracudas everywhere. The office is in the back corner.', 3500);
  }
  exitWH() {
    const P = G.player, d = this.whDoor();
    if (P.interior === this.wh) P.interior = null;
    this.wh.mesh.visible = false;
    P.spawnAt(d.x, d.z, d.yaw); G.ui.fade(); bus.emit('sound', 'door');
  }
  guard(x, z, yaw, group, gun) {
    const c = new Character('cit04', x, z, yaw);
    Object.assign(c, CUDA, { hostile: true, mission: true, keep: true, noCash: false, noCrime: true, gun });
    c.health = 100; c.armor = 20; c.y = 0;
    c.brain = new IronBrain(c, group, [x, z, yaw]);
    G.npc.add(c);
    return c;
  }
  searchDesk() {
    const r = this.run;
    if (!r || r.desk) return;
    r.desk = true; this.send('desk');
    G.ui.toast("📒 Salazar's ledger: lunch at La Brisa, every day, same table", 4200);
    setTimeout(() => { if (this.run === r) G.facetime.call('tony', "You found it? La Brisa, in Wynwood. That snake eats lunch in public like a citizen. Go ruin his lunch.", null); }, 1500);
  }

  // ---------------------------------------------------------------- 2 · La Brisa: lunch, then he runs
  setupBrisa() {
    const r = this.run, B = this.brisa();
    if (r.sal) return;
    // his table on the terrace (the terrace itself is part of the building), Salazar in the chair facing it
    const st = B.seat || { x: B.x + B.along[0] * 0.8, z: B.z + B.along[1] * 0.8, yaw: Math.atan2(-B.along[0], -B.along[1]) };
    const sal = r.sal = new Character('cit01', st.x, st.z, st.yaw); sal.voice = 'salazar';
    Object.assign(sal, SAL_LOOK, { keep: true, mission: true, noCash: true, invulnerable: true, noCrime: true, name: 'Salazar' });
    sal.y = 0; sal.pose.activity = 'sit'; sal.brain = { update: (dt) => { if (!r.fled) { sal.physics(dt, 0, 0); sal.pose.activity = 'sit'; } } };
    G.npc.add(sal);
    // his car at the curb in front, nose along the road; two Barracudas standing on the sidewalk by his table
    const lane = Math.max(2.4, B.w / 2 - 1.8), yaw = Math.atan2(B.ex * B.s, B.ez * B.s);
    const car = G.vehicles.spawn('suv', B.rx - B.ez * lane * B.s, B.rz + B.ex * lane * B.s, yaw, 0xf4f4f4);
    if (car) { Object.assign(car, { static: true, noEnter: true, keep: true, noSync: true, mission: true }); car.health = 1e9; r.salCar = car; }
    const group = r.brisaGroup = { alert: false };
    r.brisaGuards = [-1.6, 1.6].map((k) => this.guard(B.x + B.along[0] * k * 1.4 + B.out[0] * 1.3, B.z + B.along[1] * k * 1.4 + B.out[1] * 1.3, Math.atan2(B.out[0], B.out[1]), group, 'smg'));
  }
  flee(fromNet) {
    const r = this.run;
    if (!r || r.fled) return;
    if (!r.sal) this.setupBrisa();
    r.fled = true;
    if (!fromNet) this.send('flee');
    const sal = r.sal, car = r.salCar;
    if (r.brisaGroup) r.brisaGroup.alert = true;
    G.ui.speech(sal, 'YOU?! Tony sent his DOG? Get them!');
    bus.emit('sound', 'crash');
    sal.pose.activity = null;
    let t = 0;
    sal.brain = { update: (dt) => {
      t += dt;
      if (!car || sal.hidden) { sal.physics(dt, 0, 0); return; }
      const dx = car.x - sal.x, dz = car.z - sal.z, d = Math.hypot(dx, dz);
      if (d > 1.6 && t < 6) { sal.physics(dt, dx / d * 5.5, dz / d * 5.5, 12); sal.yaw += angDiff(Math.atan2(dx, dz), sal.yaw) * Math.min(1, dt * 10); }
      else { sal.hidden = true; sal.x = car.x; sal.z = car.z; this.startChase(); }
    } };
  }
  // ---------------------------------------------------------------- 3 · the chase (the host's copy drives; the crew's follow it)
  chasePath(car) {
    const p = G.map.poi('casino'), [dx, dz] = poiToWorld(casinoFr(), 0, p.D / 2 + 9), end = G.map.nearestRoad(dx, dz);
    const ids = G.map.findPath(G.map.nearestNode(car.x, car.z), G.map.nearestNode(end.x, end.z)) || [];
    const raw = [[car.x, car.z]];
    for (const id of ids) { const n = G.map.nodes[id]; raw.push([n.x, n.z]); }
    raw.push([end.x, end.z]);
    if (raw.length > 2) { const [a, b2, c] = raw; if ((b2[0] - a[0]) * (c[0] - b2[0]) + (b2[1] - a[1]) * (c[1] - b2[1]) < 0 && Math.hypot(b2[0] - a[0], b2[1] - a[1]) < 40) raw.splice(1, 1); }
    // keep right: each corner shifted right by a lane, by the average of its two segments
    const pts = raw.map((q, i) => {
      if (i === 0 || i === raw.length - 1) return q.slice();
      const a = raw[i - 1], c = raw[i + 1], l1 = Math.hypot(q[0] - a[0], q[1] - a[1]) || 1, l2 = Math.hypot(c[0] - q[0], c[1] - q[1]) || 1;
      const fx = (q[0] - a[0]) / l1 + (c[0] - q[0]) / l2, fz = (q[1] - a[1]) / l1 + (c[1] - q[1]) / l2, fl = Math.hypot(fx, fz) || 1;
      return [q[0] - fz / fl * 2.8, q[1] + fx / fl * 2.8];
    });
    pts.push([dx, dz]);
    // the speed each corner allows
    const L = [0], vmax = [];
    for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    for (let i = 0; i < pts.length; i++) {
      if (i === 0 || i === pts.length - 1) { vmax.push(i ? 4 : 30); continue; }
      const a = pts[i - 1], q = pts[i], c = pts[i + 1], ang = Math.abs(angDiff(Math.atan2(c[0] - q[0], c[1] - q[1]), Math.atan2(q[0] - a[0], q[1] - a[1])));
      vmax.push(ang > 1.0 ? 11 : ang > 0.5 ? 17 : 30);
    }
    return { pts, L, vmax, total: L[L.length - 1] };
  }
  startChase() {
    const r = this.run;
    if (!r || r.chase || !r.salCar) return;
    r.chase = Object.assign(this.chasePath(r.salCar), { car: r.salCar, s: 0, v: 0, far: 0, fireCd: 2, netS: -1, netT: 0, routeT: 0 });
    G.ui.toast('🚗 He\'s running! Stay on him!', 3000);
  }
  chaseUpdate(dt) {
    const r = this.run, C = r.chase;
    if (!C || r.arrived) return;
    const car = C.car;
    if (!car || car.removed) return;
    // nearest of the crew: how hard he runs (he slows down when you fall behind, so it's a chase and not a race)
    let dmin = 1e9; for (const c of this.crewChars()) dmin = Math.min(dmin, dist(c.x, c.z, car.x, car.z));
    const lead = crewLead(r) === this.me();
    C.netT += dt;
    if (lead || C.netT > 5) {
      let want = dmin > 160 ? 8 : dmin > 90 ? 15 : dmin > 45 ? 22 : 27;
      let i = 1; while (i < C.L.length - 1 && C.L[i] < C.s) i++;
      const toCorner = C.L[i] - C.s; want = Math.min(want, Math.sqrt(C.vmax[i] ** 2 + 2 * 8 * Math.max(0, toCorner)));
      C.v += clamp(want - C.v, -14 * dt, 7 * dt);
      C.s = Math.min(C.total, C.s + C.v * dt);
      if (lead && (C.syncT = (C.syncT || 0) - dt) <= 0) { C.syncT = 0.25; this.send('car', { s: +C.s.toFixed(1) }); }
      // lose him and he's gone (the host decides for the crew)
      if (lead) { if (dmin > 330) { C.far += dt; if (C.far > 1 && Math.floor(C.far) !== Math.floor(C.far - dt)) G.ui.toast(`🚗 You're losing him! ${Math.ceil(12 - C.far)}`, 900); } else C.far = 0; if (C.far > 12) { G.missions.fail('Salazar got away.'); return; } }
    } else if (C.netS >= 0) { const prev = C.s; C.s += clamp(C.netS - C.s, -30 * dt, 34 * dt); C.v = Math.max(0, (C.s - prev) / Math.max(dt, 1e-3)); }
    // place the car on the path
    let i = 1; while (i < C.L.length - 1 && C.L[i] < C.s) i++;
    const a = C.pts[i - 1], b = C.pts[i], k = clamp((C.s - C.L[i - 1]) / Math.max(1e-3, C.L[i] - C.L[i - 1]), 0, 1);
    car.x = a[0] + (b[0] - a[0]) * k; car.z = a[1] + (b[1] - a[1]) * k; car.y = Math.max(0, G.map.groundY(car.x, car.z));
    car.yaw += angDiff(Math.atan2(b[0] - a[0], b[1] - a[1]), car.yaw) * Math.min(1, dt * 5);
    car.speed = C.v; car.vx = Math.sin(car.yaw) * C.v; car.vz = Math.cos(car.yaw) * C.v;
    if (car.rollWheels) car.rollWheels(dt, C.v);
    if (r.sal) { r.sal.x = car.x; r.sal.z = car.z; }
    // his man shoots out the back window
    const pc = G.player.char, d = dist(pc.x, pc.z, car.x, car.z);
    C.fireCd -= dt;
    if (C.fireCd <= 0 && d < 55 && d > 6 && r.sal) {
      C.fireCd = rand(0.9, 1.6);
      const ox = car.x - Math.sin(car.yaw) * 2.2, oz = car.z - Math.cos(car.yaw) * 2.2, oy = 1.5, ex = pc.x + rand(-1.5, 1.5), ey = pc.y + 1.0, ez = pc.z + rand(-1.5, 1.5), l = Math.hypot(ex - ox, ey - oy, ez - oz);
      G.weapons.fire(r.sal, 'smg', ox, oy, oz, (ex - ox) / l, (ey - oy) / l, (ez - oz) / l, { dmgMul: 0.12 });
    }
    if ((C.routeT -= dt) <= 0) { C.routeT = 1; G.minimap.setRoute(car.x, car.z, 'Salazar'); }
    if (C.s >= C.total - 0.5 && (lead || C.netT > 5)) { this.send('arrive'); this.arriveCasino(); }
  }
  // ---------------------------------------------------------------- 4 · the Flamingo Casino
  arriveCasino() {
    const r = this.run;
    if (!r || r.arrived) return;
    r.arrived = true;
    if (r.salCar) { r.salCar.speed = 0; r.salCar.vx = r.salCar.vz = 0; }
    if (r.sal) { G.npc.remove(r.sal); r.sal = null; }
    const p = G.map.poi('casino');
    // Salazar and his last Barracudas, already inside
    const [sx, sz] = cw(0, -15.6);
    const sal = r.boss = new Character('cit01', sx, sz, Math.PI);
    Object.assign(sal, SAL_LOOK, { hostile: true, keep: true, mission: true, noCash: true, noCrime: true, gun: 'rifle', name: 'Salazar' });
    sal.health = 9999; sal.armor = 0; sal.y = 0; sal.brain = new SalBrain(this, sal);
    G.npc.add(sal);
    r.salMax = r.salHP = 700 + 350 * r.mates.length;
    const group = { alert: false };
    CA_GUARDS.forEach(([lx, lz], i) => { const [x, z] = cw(lx, lz); r.caGuards.push(this.guard(x, z, p.yaw + Math.PI, group, i % 2 ? 'smg' : 'rifle')); });
    for (const i of r.caKilled) { const c = r.caGuards[i]; if (c) { c.synced = true; c.health = 0; c.dead = true; G.npc.remove(c); } }
    G.ui.toast('🏃 He ran into the casino. Gunfire inside!', 3500);
    bus.emit('sound', 'explosion');
  }
  shakeCam(a) { if (G.cutscene.active) G.cutscene.shake(a, 0.4); else G.weapons.shake = Math.max(G.weapons.shake || 0, a); }
  salHit(d, fromNet) {
    const r = this.run;
    if (!r || r.down || r.salHP <= 0) return;
    r.salHP = Math.max(0, r.salHP - d);
    if (!fromNet) this.send('shp', { d: +d.toFixed(1) });
    if (r.salHP <= 0) { this.send('fin'); this.finale(); }
  }

  // ---------------------------------------------------------------- 5 · Tony walks in. Then the helicopter home.
  finale() {
    const r = this.run;
    if (!r || r.down) return;
    r.down = true;
    const CS = G.cutscene, self = this, P = G.player;
    if (CS.active) CS.skip();
    if (P.char.vehicle) P.exitVehicle(false);
    for (const c of r.caGuards) if (!c.dead) { c.synced = true; G.npc.remove(c); } // (his last men run for it)
    const p = G.map.poi('casino'), fr = casinoFr(), yawIn = p.yaw + Math.PI;
    CS.play('eotrFinale', function* () {
      const pc = P.char, sal = r.boss;
      // Salazar on his knees by the stage, you standing over him
      const PX = 1.4 + r.slot * 0.9, PZ = -9.6, TX = -0.4, TZ = -11.2;
      const [kx, kz] = cw(0, -14.2), [px, pz] = cw(PX, PZ);
      sal.x = kx; sal.z = kz; sal.yaw = p.yaw; sal.vx = sal.vz = 0; sal.pose.aim = false; sal.weapon = null; sal.pose.activity = 'kneel';
      pc.x = px; pc.z = pz; pc.y = 0; pc.yaw = Math.atan2(kx - px, kz - pz); pc.weapon = 'pistol'; pc.pose.aim = true;
      const at = (lx, ly, lz) => { const [x, z] = cw(lx, lz); return [x, ly, z]; };
      CS.cut(...at(2.4, 1.3, -12.2), ...at(0, 1.1, -14.2));
      CS.say('Salazar', "Go on then. You're Tony's dog. Dogs don't pull triggers. Dogs fetch."); yield 3.8;
      CS.cut(...at(-1.6, 1.7, -12.8), ...at(PX, 1.5, PZ)); CS.say(null); yield 1.6;
      // Tony walks in through the arch
      const [tx, tz] = cw(0, 5), tony = CS.spawnChar('tony', tx, tz, yawIn); tony.y = 0;
      CS.say('Tony', 'He fetched YOU, Salazar.');
      CS.cut(...at(1.5, 1.7, -8.5), ...at(0, 1.4, 3));
      const [tx2, tz2] = cw(TX, TZ);
      yield self.walk(CS, tony, tx2, tz2, 1.5);
      CS.cut(...at(-3.4, 1.5, -11.0), ...at(-0.4, 1.3, -13.2));
      tony.yaw = Math.atan2(kx - tony.x, kz - tony.z);
      CS.say('Salazar', 'Tony. Tony, come on. Twenty years. We can talk.'); yield 3.2;
      CS.say('Tony', 'We talked. Twenty years we talked. This is the end of the road.'); tony.weapon = 'pistol'; tony.pose.aim = true; yield 3.4;
      // the shot
      CS.say(null);
      CS.cut(...at(2.2, 1.4, -13.0), ...at(-0.6, 1.3, -13.4));
      yield 0.5;
      const gx = tony.x + Math.sin(tony.yaw) * 0.7, gz = tony.z + Math.cos(tony.yaw) * 0.7;
      G.weapons.muzzle(gx, 1.45, gz); G.weapons.tracer(gx, 1.45, gz, sal.x, 1.2, sal.z); G.weapons.hitPuff(sal.x, 1.2, sal.z);
      bus.emit('sound', 'pistol', gx, gz); CS.shake(0.12, 0.5);
      sal.invulnerable = false; sal.brain = null; sal.health = 0; sal.pose.activity = null; sal.die(tony, 'pistol');
      yield 1.8;
      CS.cut(...at(-2.2, 1.65, -9.0), ...at(TX, 1.5, TZ));
      tony.pose.aim = false; tony.weapon = null; tony.pose.activity = 'shrug';
      CS.say('Tony', 'Somebody call me a helicopter.'); yield 2.6;
      tony.pose.activity = 'talk'; P.char.pose.aim = false; P.char.weapon = null;
      CS.say('Tony', "...I'm somebody. I'll call it. Yeah, it's me. The casino. Roof's too small, land out front."); yield 4.0;
      CS.say(null);
      // outside: the helicopter comes down on the plaza
      const [hx, hz] = poiToWorld(fr, 0, p.D / 2 + 14);
      const heli = CS.spawnCar('halcyon', hx, hz, p.yaw + Math.PI / 2, 0xff8fb8);
      heli.noSync = true; heli.y = 40;
      let spin = 1; CS.tasks.push((dt) => { heli.rotor = (heli.rotor || 0) + dt * spin * 30; return !CS.active; });
      const [cx, cz] = poiToWorld(fr, 16, p.D / 2 + 22);
      CS.cut(cx, 4, cz, hx, 12, hz);
      yield tween(CS, 40, 0.1, 4.2, (v) => { heli.y = v; });
      CS.cut(cx, 2.2, cz, hx, 1.6, hz);
      // Tony and the crew walk out to it and climb in
      [tony.x, tony.z] = poiToWorld(fr, -1, p.D / 2 + 2); [pc.x, pc.z] = poiToWorld(fr, 1, p.D / 2 + 2); pc.pose.activity = null;
      const w1 = self.walk(CS, tony, ...poiToWorld(fr, -1.4, p.D / 2 + 12.2), 2.4), w2 = self.walk(CS, pc, ...poiToWorld(fr, 1.4, p.D / 2 + 12.2), 2.4);
      yield w1; yield w2;
      tony.hidden = true; pc.hidden = true;
      yield 0.6;
      // up and away across the city
      CS.glide(cx, 10, cz, hx, 14, hz, 1.2);
      yield tween(CS, 0.1, 60, 3.4, (v) => { heli.y = v; heli.pitch = -v * 0.002; });
      const H = towah(), [ax, az] = H ? [H.cx, H.cz] : [hx, hz], top = H ? H.h : 120;
      const sx0 = hx, sz0 = hz, mx = (hx + ax) / 2, mz = (hz + az) / 2;
      let ft = 0;
      CS.tasks.push((dt) => {
        if (dt > 50) return true;
        ft += dt;
        const k = Math.min(1, ft / 7), kk = ease(k);
        heli.x = sx0 + (mx - sx0) * kk; heli.z = sz0 + (mz - sz0) * kk; heli.y = 60 + kk * 60;
        heli.yaw = Math.atan2(ax - sx0, az - sz0);
        CS.cam.tPos.set(heli.x - Math.sin(heli.yaw) * 22 + Math.cos(heli.yaw) * 10, heli.y + 5, heli.z - Math.cos(heli.yaw) * 22 - Math.sin(heli.yaw) * 10);
        CS.cam.tLook.set(heli.x + Math.sin(heli.yaw) * 30, heli.y - 4, heli.z + Math.cos(heli.yaw) * 30); CS.cam.lerp = 4;
        return k >= 1;
      });
      CS.say('Tony', 'Look at it. My city. Well. Our city. Mostly mine.'); yield 3.6;
      CS.say(null); yield 3.5;
      // Tony Towah, and the pink crown
      heli.x = ax + Math.sin(heli.yaw) * -60; heli.z = az + Math.cos(heli.yaw) * -60; heli.y = top + 18;
      CS.cut(ax + 40, top + 30, az + 40, ax, top - 10, az);
      yield tween(CS, 0, 1, 4.2, (k) => { heli.x = ax - Math.sin(heli.yaw) * 60 * (1 - k); heli.z = az - Math.cos(heli.yaw) * 60 * (1 - k); heli.y = top + 18 - k * 4; });
      G.ui.fade();
      yield 0.5;
      // the hideout: the last slide
      self.enterHQ();
      tony.hidden = false; pc.hidden = false;
      tony.x = HQ.ox; tony.z = HQ.oz + 12.4; tony.yaw = Math.PI; tony.y = 0; tony.pose.activity = null;
      pc.x = HQ.ox + SLOTS[r.slot % 4]; pc.z = HQ.oz + LINE_Z; pc.yaw = 0; pc.y = 0;
      self.slide('closed', true);
      CS.cut(HQ.ox + 0.5, 2.4, HQ.oz + 5.5, HQ.ox, 3.0, HQ.oz + 14);
      yield 2.2;
      CS.cut(HQ.ox - 1.4, 1.75, HQ.oz + 9.2, HQ.ox, 1.6, HQ.oz + 12.4); tony.pose.activity = 'talk';
      CS.say('Tony', "That's it. That was the last one."); yield 3.0;
      CS.say('Tony', "For me, I mean. I'm done, kid. Retired. Star Island, a boat, a lot of flamingos."); yield 4.4;
      CS.cut(HQ.ox + 2.4, 1.7, HQ.oz + 8.6, HQ.ox + SLOTS[r.slot % 4], 1.5, HQ.oz + LINE_Z); tony.pose.activity = 'shrug';
      CS.say('Tony', 'I waited twenty years to say his name in the past tense. You got me there.'); yield 4.2;
      self.slide('retire');
      CS.cut(HQ.ox, SCR.y, HQ.oz + 1.5, HQ.ox, SCR.y, HQ.oz + SCR.z);
      CS.say('Tony', 'So most of my savings go to the people who did it. Three million. Each. Don\'t spend it all in one place.'); yield 4.6;
      CS.cut(HQ.ox - 1.4, 1.75, HQ.oz + 9.2, HQ.ox, 1.6, HQ.oz + 12.4); tony.pose.activity = 'wave';
      CS.say('Tony', 'Actually, do. Spend it at my casino. Once somebody fixes it.'); yield 3.6;
      CS.say(null);
    }, () => {
      const r2 = this.run;
      if (r2 !== r) return;
      this.enterHQ(); this.slide('retire', true);
      const pc = G.player.char; pc.hidden = false;
      G.player.spawnAt(...hq(SLOTS[r.slot % 4], LINE_Z - 1.6), Math.PI);
      r.done = true;
    });
  }
  payout() {
    const r = this.run, s = eotrSave();
    s.runs = (s.runs || 0) + 1; s.t = Date.now(); G.save.dirty();
    if (G.qb) G.qb.receive(PAY, 'Tony', 'End of the Road'); else { G.save.addMoney(PAY); G.ui.moneyPop && G.ui.moneyPop(PAY); }
    G.ui.bigText('END OF THE ROAD', '#ffd23f', `${fmtMoney(PAY)}${r && r.online ? ' each' : ''}`);
  }
  reviveHook() {
    const r = this.run;
    if (!r || r.stage === 'brief' || r.down) return null;
    if (r.lives <= 0) { r.outOfLives = true; return null; }
    r.lives--;
    if (r.online) { this.send('life', { lives: r.lives }); G.ui.toast(`🩹 ${r.lives ? `${r.lives} team ${r.lives === 1 ? 'life' : 'lives'} left` : 'That was the last team life'}`, 3500); }
    else G.ui.toast(`🩹 Tony's doctor patched you up · ${r.lives ? `${r.lives} more ${r.lives === 1 ? 'time' : 'times'}` : 'that was the last time'}`, 3500);
    return { go: () => {
      const P = G.player, pc = P.char;
      if (pc.vehicle) P.exitVehicle(false);
      if (P.interior === this.wh) { P.spawnAt(WH.ox, WH.oz + this.wh.pts.spawn.z, Math.PI); }
      else if (r.stage === 'casino' && r.arrived) { const [x, z] = cw(0, 12); P.interior = null; P.spawnAt(x, z, G.map.poi('casino').yaw + Math.PI); }
      else {
        P.interior = null; P.spawnAt(pc.x + 2, pc.z + 2, pc.yaw);
        if (r.stage === 'chase' || r.stage === 'visit') { const R = RIDES[(r.plan.ride | 0) % 3], v = G.vehicles.spawn(R.id, pc.x + 3, pc.z, pc.yaw, R.paint); if (v) { v.keep = true; v.mission = true; } }
      }
      G.ui.fade();
      G.ui.bigText('BACK UP', '#ffd23f', `${r.lives} ${r.online ? 'team ' : ''}${r.lives === 1 ? 'life' : 'lives'} left`);
    } };
  }

  // ---------------------------------------------------------------- per frame
  dropTony() { if (this.tony) { G.npc.remove(this.tony); this.tony = null; } }
  update(dt) {
    this.t += dt;
    const P = G.player, pc = P.char, r = this.run, CS = G.cutscene;
    if (!this.hq) return;
    // the hideout shows while you're in it (and the warehouse while you're in that)
    const inHQ = P.interior === this.hq;
    if (!inHQ && this.shown === 'hq' && !CS.active) { this.set(null); this.dropTony(); if (this.mode) this.closeScreen(); }
    if (this.wh.mesh.visible !== (P.interior === this.wh)) this.wh.mesh.visible = P.interior === this.wh;
    if (this.shown === 'hq') {
      for (const f of this.fans) f.rotation.y += dt * 3;
      this.bills.rotation.x += dt * 14; this.bills.position.y = 1.08 + Math.abs(Math.sin(this.t * 7)) * 0.08;
      if (this.slideK < 1) { this.slideK = Math.min(1, this.slideK + dt * 1.6); this.drawScreen(); }
      else if ((this.drawT = (this.drawT || 0) - dt) <= 0) { this.drawT = this.mode || CS.active ? 0.2 : 0.5; this.drawScreen(); } // (a few frames a second: it's a big canvas)
    }
    if (inHQ && !r && !CS.active && P.state === 'alive' && !this.mode) this.hqPrompts();
    if (!r) { this.hud.style.display = 'none'; return; }
    r.t += dt;
    // guards I took out go down in the crew's copies too
    if (r.mates.length) for (const [set, list] of [['wh', r.whGuards], ['ca', r.caGuards]]) list.forEach((c, i) => { if (c.dead && !c.synced) { c.synced = true; this.send('kill', { set, i }); } });
    const a = G.missions.active;
    if (a && a.def === r.def && P.state === 'alive' && !CS.active) {
      if (P.interior === this.wh) this.whPrompts(dt);
      else if (!P.interior) {
        const d = this.whDoor();
        if (!r.desk && !pc.vehicle && dist(pc.x, pc.z, d.x, d.z) < 4) G.places.setPrompt("🚪 Go in (Salazar's warehouse)", () => this.enterWH(), [d.x, d.z]);
        if (r.stage === 'visit' && r.sal && !r.fled) { const B = this.brisa(); if (dist(pc.x, pc.z, B.x, B.z) < 42 || (r.brisaGroup && r.brisaGroup.alert)) this.flee(false); }
      }
      if (r.stage === 'chase') this.chaseUpdate(dt);
    }
    if (r.salCar && r.arrived && r.done) { r.salCar.keep = false; }
    this.updateHud();
  }
  hqPrompts() {
    const pc = G.player.char, s = eotrSave(), near = (x, z, rad) => dist(pc.x, pc.z, HQ.ox + x, HQ.oz + z) < rad;
    if (near(0, LINE_Z, 3.2) || near(SIDE.x, SIDE.z, 2.4)) { G.places.setPrompt('🎬 Start heist (the screen)', () => this.openScreen()); return; }
    if (near(-0.4, -14.0, 1.6)) { G.places.setPrompt('Elevator', () => this.hqElevator()); return; }
    if (near(17, 11, 2.2)) { G.places.setPrompt('🔫 Gear up from the weapons wall', () => { this.gear(LOADOUTS[this.sel.load]); G.ui.toast('🔫 Topped up from Tony\'s wall', 2200); }); return; }
    if (near(-16.2, 10.5, 2.0)) { G.places.setPrompt('☕ Pour yourself a coffee', () => { G.player.activity = { type: 'drink', t: 0, dur: 3, label: "Tony's good coffee" }; }); return; }
    if (near(-13, 5.3, 2.2)) { G.places.setPrompt('🎱 Shoot some pool', () => { G.player.activity = { type: 'point', t: 0, dur: 2.5, label: 'Corner pocket' }; setTimeout(() => G.ui.toast(Math.random() < 0.5 ? '🎱 Sunk it' : '🎱 Scratched', 1600), 2400); }); return; }
    // retired Tony hangs out by the bar
    if (s.runs > 0 && !this.tony) {
      const [x, z] = hq(-15.2, 6.6), c = this.tony = new Character('tony', x, z, Math.PI / 2);
      Object.assign(c, { keep: true, noCash: true, invulnerable: true, mission: true }); c.y = 0;
      c.brain = { update: (dt) => { c.physics(dt, 0, 0); c.pose.activity = 'drink'; } };
      G.npc.add(c);
    }
    if (this.tony && dist(pc.x, pc.z, this.tony.x, this.tony.z) < 2.4) G.places.setPrompt('Talk to Tony', () => G.ui.speech(this.tony, ["Retired men don't take meetings. Pour yourself something.", 'You want to run it again? Screen\'s right there. I like watching.', 'Star Island in the morning, the casino at night. This is the life, kid.', "Salazar's boys keep calling. I let it ring. It's beautiful."][Math.floor(Math.random() * 4)]), [this.tony.x, this.tony.z]);
  }
  hqElevator() {
    const H = towah(), own = G.homes.owned('towah-suite'), u = H && H.units[0];
    const opts = [{ k: 'lobby', label: '🛎️ Lobby', ok: true }];
    if (u) opts.push({ k: 'tsuite', u, label: `🏠 ${u.name}`, sub: own ? 'your home' : 'buy it at the lobby desk', ok: own });
    G.elevator.open({ title: 'Tony Towah', opts, onPick: (o) => { this.leaveHQ(); G.homes.travel(H, o); } });
  }
  whPrompts(dt) {
    const r = this.run, pc = G.player.char, L = WH, near = (x, z, rad) => dist(pc.x, pc.z, L.ox + x, L.oz + z) < rad;
    if (near(0, L.D / 2 - 0.8, 2.2)) { G.places.setPrompt(r.desk ? '🚪 Leave the warehouse' : '🚪 Leave (the ledger is still in there)', () => this.exitWH()); return; }
    const D = this.wh.pts.desk;
    if (!r.desk && near(D.x, D.z, 1.8)) {
      r.holdT = (r.holdT || 0);
      G.places.setPrompt('📒 Search Salazar\'s desk', () => { G.player.activity = { type: 'count', t: 0, dur: 1.6, progress: true, label: 'Searching the desk', onDone: () => this.searchDesk() }; });
    }
    void dt;
  }
  updateHud() {
    const r = this.run, a = G.missions.active;
    if (!r || !a || a.def !== r.def) { this.hud.style.display = 'none'; return; }
    this.hud.style.display = 'block';
    const alive = (l) => l.filter((c) => !c.dead).length;
    const stage = { wh: P_WH(r), visit: 'La Brisa', chase: 'The chase', casino: 'The Flamingo' }[r.stage] || '';
    const C = r.chase, dcar = C && C.car ? Math.round(dist(G.player.char.x, G.player.char.z, C.car.x, C.car.z)) : 0;
    this.hud.innerHTML = `<div class="hh-t">🦩 End of the Road${stage ? ` · ${stage}` : ''}${r.online ? ` · 👥 ${r.mates.length + 1}` : ''}</div>
      ${r.stage === 'wh' && r.whGuards.length ? `<div class="hh-b">🔫 Barracudas left: ${alive(r.whGuards)} · ${r.desk ? '📒 ledger found' : '📒 ledger: the office'}</div>` : ''}
      ${r.stage === 'chase' && C && !r.arrived ? `<div class="hh-v${dcar > 250 ? ' hot' : ''}">🚗 ${dcar} m</div>` : ''}
      ${r.stage === 'casino' && r.boss && !r.down ? `<div class="hh-s"><span>Salazar</span><i><b style="width:${Math.round(r.salHP / Math.max(1, r.salMax) * 100)}%;background:#ff3040"></b></i></div><div class="hh-b">🔫 Barracudas: ${alive(r.caGuards)}</div>` : ''}
      <div class="hh-l">${'❤️'.repeat(Math.max(0, r.lives))}${'🖤'.repeat(Math.max(0, r.maxLives - r.lives))} <small>${r.online ? 'team lives' : "Tony's doctor"}</small></div>`;
  }
  end(ok) {
    const r = this.run, P = G.player;
    if (!r) return;
    this.run = null; r.cancel = true;
    for (const c of [...r.whGuards, ...r.caGuards, ...(r.brisaGuards || [])]) { if (c.dead) c.keep = false; else G.npc.remove(c); }
    for (const c of [r.sal, r.boss]) if (c && !c.removed) { if (c.dead) c.keep = false; else G.npc.remove(c); }
    if (r.salCar && !r.salCar.removed) G.vehicles.remove(r.salCar);
    for (const m of r.props) { this.scene.remove(m); m.geometry.dispose(); }
    if (r.ride) { r.ride.keep = false; r.ride.mission = false; }
    this.hud.style.display = 'none';
    if (P.interior === this.wh) { P.interior = null; if (P.state === 'alive' && !G.cutscene.active) this.exitWH(); }
    this.wh.mesh.visible = false;
    if (!ok && P.interior === this.hq && G.cutscene.active) G.cutscene.skip();
    this.slide('idle', true);
    void ok;
  }
}
function P_WH(r) { return r.inWH ? "Salazar's warehouse" : 'Allapattah'; }
