// The Government Tower: the tall building by Government Center, and inside it (built far outside the map,
// shown only while you're in there) the three floors of the Government Raid:
//   G1  the public lobby: reception, the first security check (your fake ID works here), the staff stairs
//   G2  offices + security: a deep check you have NO clearance for. Go round it: the vent in the restroom,
//       or pick the fire-escape door and sneak down the back corridor past the server room
//   GV  the vault, deep underground: another deep check. The vent from the stair landing, or time the laser
//       corridor. Then the big double door (two consoles together), gold, bearer bonds and classified drives
import * as THREE from './three.js';
import { G } from './game.js';
import { GeoBuilder, F } from './models.js';
import { MAT } from './render.js';
import { text, textPx } from './archi.js';
import { poiToWorld } from './map.js';
import { box, wall, solid, sign, lamp, door, camBoxes, shell, rect, toW } from './casinobh.js';

export const GLEVELS = {
  G1: { id: 'G1', label: 'Government Tower · Lobby', ox: 11000, oz: 0, W: 60, D: 44, H: 6, floor: 0xd9d4c8, wall: 0xe8e4dc, camMax: 4.5 },
  G2: { id: 'G2', label: 'Government Tower · Security floor', ox: 11000, oz: 240, W: 64, D: 48, H: 3.8, floor: 0x5a5f66, wall: 0xd8d4cc, camMax: 3.2 },
  GV: { id: 'GV', label: 'Government Tower · The vault', ox: 11400, oz: 0, W: 80, D: 60, H: 6.5, floor: 0x2a2c30, wall: 0x8a8f96, camMax: 3.8 },
};
const NAVY = 0x14305a, GOLD = 0xc9a75a, YEL = 0xffd23f, RED = 0xff2020;
const wx = (L, x) => L.ox + x, wz = (L, z) => L.oz + z;

// ---------------------------------------------------------------- the tower in the city
export function buildGovTowerExterior(city, p) {
  const fr = { cx: p.cx, cz: p.cz, yaw: p.yaw }, W = p.W, D = p.D, b = city.B(p.cx, p.cz), d = city.D(p.cx, p.cz);
  const box2 = (bb, lx0, lz0, lx1, lz1, y0, y1, col, flag = 255, o) => { const [ax, az] = poiToWorld(fr, lx0, lz0), [cx, cz] = poiToWorld(fr, lx1, lz1); bb.boxMM(Math.min(ax, cx), y0, Math.min(az, cz), Math.max(ax, cx), y1, Math.max(az, cz), col, flag, o); };
  const col = (lx0, lz0, lx1, lz1, h) => { const [ax, az] = poiToWorld(fr, lx0, lz0), [cx, cz] = poiToWorld(fr, lx1, lz1); city.collider(Math.min(ax, cx), Math.min(az, cz), Math.max(ax, cx), Math.max(az, cz), h, 'building'); };
  // plaza, a wide stone podium with columns, then the tower: limestone + blue glass bands, a crown
  box2(b, -W / 2, -D / 2, W / 2, D / 2, 0, 0.18, 0xd8d2c4);
  box2(b, -W / 2 + 3, -D / 2 + 3, W / 2 - 3, D / 2 - 8, 0, 14, 0xe8e2d4, F.WIN); col(-W / 2 + 3, -D / 2 + 3, W / 2 - 3, D / 2 - 8, 14);
  for (let i = 0; i < 8; i++) { const lx = -W / 2 + 5 + i * (W - 10) / 7; box2(b, lx - 0.7, D / 2 - 8, lx + 0.7, D / 2 - 6.6, 0, 13, 0xf4efe4); col(lx - 0.7, D / 2 - 8, lx + 0.7, D / 2 - 6.6, 13); }
  box2(b, -W / 2 + 2, D / 2 - 8.5, W / 2 - 2, D / 2 - 6, 13, 15, 0xf4efe4);
  const T = 150;
  box2(b, -14, -15, 14, 13, 14, T, 0xd9d4c8, F.WIN); col(-14, -15, 14, 13, T);
  for (let y = 22; y < T - 6; y += 12) box2(d, -14.1, -15.1, 14.1, 13.1, y, y + 3.5, 0x2f5d8a, F.CURTAIN, { top: false, bottom: false });
  box2(b, -11, -12, 11, 10, T, T + 8, 0xc9c3b6); box2(b, -6, -7, 6, 5, T + 8, T + 18, 0xb9b3a6);
  box2(d, -0.15, -1.15, 0.15, -0.85, T + 18, T + 34, 0x8a8f96, F.METAL); box2(d, -0.3, -1.3, 0.3, -0.7, T + 34, T + 34.6, RED, F.EMIT);
  // the seal over the doors, flags, the name, the doors (dark glass)
  box2(b, -4, D / 2 - 8.05, 4, D / 2 - 7.95, 0, 4.5, 0x101418, F.EMIT);
  { const [sx, sz] = poiToWorld(fr, 0, D / 2 - 6); b.push(new THREE.Matrix4().makeTranslation(sx, 9.6, sz).multiply(new THREE.Matrix4().makeRotationY(p.yaw))); b.cyl(0, 0, 0, 2.2, 0.15, 24, GOLD, F.METAL, 'z'); b.cyl(0, 0, 0.15, 1.7, 0.05, 24, NAVY, F.EMIT, 'z'); b.pop(); }
  { const [sx, sz] = poiToWorld(fr, 0, D / 2 - 5.95); const nm = 'GOVERNMENT TOWER'; b.push(new THREE.Matrix4().makeTranslation(sx, 0, sz).multiply(new THREE.Matrix4().makeRotationY(p.yaw))); text(b, nm, 0, 13.35, 0, textPx(nm, W - 10, 1.2), NAVY, 255); b.pop(); }
  for (const lx of [-12, -6, 6, 12]) { box2(d, lx - 0.1, D / 2 - 2, lx + 0.1, D / 2 - 1.8, 0, 12, 0xd0d0d0, F.METAL); box2(d, lx + 0.1, D / 2 - 1.95, lx + 2.4, D / 2 - 1.85, 10, 11.4, lx % 12 ? 0xd62828 : NAVY); col(lx - 0.15, D / 2 - 2.05, lx + 0.15, D / 2 - 1.75, 12); }
  for (const lx of [-8, 8]) { box2(d, lx - 2.5, D / 2 - 4.5, lx + 2.5, D / 2 - 2.5, 0.18, 0.7, 0xc8c4bc); box2(d, lx - 2.3, D / 2 - 4.3, lx + 2.3, D / 2 - 2.7, 0.7, 1.1, 0x3f8f3a); col(lx - 2.5, D / 2 - 4.5, lx + 2.5, D / 2 - 2.5, 0.7); }
  p.entry = poiToWorld(fr, 0, D / 2 - 5.6);
  p.lights = [];
}

// ---------------------------------------------------------------- G1: the lobby
function buildG1(lv) {
  const L = lv.L, P = lv.pts;
  shell(lv);
  box(lv, -30, -22, 30, 22, 0.02, 0.03, 0xe8e2d6);
  for (let x = -28; x < 28; x += 4) for (let z = -20; z < 20; z += 4) if ((x + z) % 8 === 0) box(lv, x, z, x + 2, z + 2, 0.03, 0.035, 0xc9c3b6);
  // the front doors (south) + the seal on the floor
  box(lv, -4, 21.9, 4, 22, 0, 4.2, 0x101418, F.EMIT);
  door(lv, 0, 21.95, 'N', '↓ EXIT', 0x2a2d33);
  lv.b.push(new THREE.Matrix4().makeTranslation(wx(L, 0), 0.04, wz(L, 12))); lv.b.cyl(0, 0, 0, 3.2, 0.02, 32, GOLD, F.METAL); lv.b.cyl(0, 0.021, 0, 2.6, 0.01, 32, NAVY); lv.b.pop();
  // reception
  solid(lv, -6, 5, 6, 6.4, 1.1, 0x5a3a28); box(lv, -6.1, 4.9, 6.1, 6.5, 1.1, 1.18, GOLD, F.METAL);
  sign(lv, 'WELCOME · ALL VISITORS REPORT TO SECURITY', 0, 4.6, 21.85, 'N', 10, 0xffffff, NAVY, 0.6);
  // the wall across the lobby with the security check (fake ID works here)
  wall(lv, -30, -4.2, -2.2, -3.8); wall(lv, 2.2, -4.2, 30, -3.8);
  box(lv, -2.2, -4.2, 2.2, -3.8, 3.2, L.H, L.wall);
  for (const s of [-1, 1]) box(lv, s * 2.2 - 0.3, -4.3, s * 2.2 + 0.3, -3.7, 0, 3.2, 0x8a8f96, F.METAL);
  box(lv, -2, -4.25, 2, -3.75, 2.9, 3.05, 0x3dff8b, F.EMIT);
  box(lv, -2, -1.6, 2, 1.2, 0.03, 0.05, YEL, F.EMIT);
  solid(lv, 3, -3.6, 6, -2.2, 1.05, 0x3a3f46); box(lv, 3, -3.6, 6, -2.2, 1.05, 1.1, 0x9fd8ff, F.EMIT);
  sign(lv, 'SECURITY · BADGES OUT', 0, 4.2, -3.6, 'S', 5, 0xffffff, NAVY, 0.6);
  // the elevator hall beyond (elevators need a better badge), the staff stairs in the corner
  for (const x of [-14, -8, 8, 14]) { box(lv, x - 1.3, -21.95, x + 1.3, -21.9, 0, 3, 0x8a8f96, F.METAL); box(lv, x - 0.3, -21.9, x + 0.3, -21.88, 3.2, 3.6, 0xff6b6b, F.EMIT); }
  door(lv, -29.95, -18, 'E', 'STAIRS · STAFF ONLY', 0x4a4f56);
  for (const [x, z] of [[-18, 12], [0, 14], [18, 12], [-18, 0], [18, 0], [-16, -14], [0, -14], [16, -14]]) lamp(lv, x, z);
  for (const [x, z] of [[-24, 16], [24, 16]]) { solid(lv, x - 1, z - 1, x + 1, z + 1, 0.6, 0x3a3f46); box(lv, x - 1.2, z - 1.2, x + 1.2, z + 1.2, 0.6, 1.9, 0x2f7d36); }
  P.fromStreet = { x: wx(L, 0), z: wz(L, 19.5), yaw: Math.PI };
  P.fromG2 = { x: wx(L, -27.8), z: wz(L, -18), yaw: Math.PI / 2 };
  P.links = [{ at: toW(L, 0, 20.8), label: 'Leave the tower', exit: 'govfront' }, { at: toW(L, -29, -18), label: 'Stairs ↑ G2 (security floor)', to: 'G2', from: 'fromG1', heist: true }];
  P.checks = [{ id: 'A', pad: rect(L, -2, -1.6, 2, 1.2), gate: rect(L, -2.2, -4.4, 2.2, -3.6), side: 'z+', post: { x: wx(L, 4.5), z: wz(L, -1.6), yaw: -Math.PI / 2 } }];
  P.secure = [rect(L, -30, -22, 30, -4.4)];
  P.secureNeeds = 'A';
  P.guards = [{ post: P.checks[0].post, check: 'A' }, { path: [toW(L, -20, -12), toW(L, 20, -12)] }, { post: { x: wx(L, -20), z: wz(L, 8), yaw: 0 } }];
  P.cams = [{ x: wx(L, -29.5), z: wz(L, -4.6), y: 5, yaw: Math.PI * 0.7, sweep: 0.5 }, { x: wx(L, 29.5), z: wz(L, 21.5), y: 5, yaw: -Math.PI * 0.75, sweep: 0.5 }];
  camBoxes(lv);
}

// ---------------------------------------------------------------- G2: offices + the deep check (no badge for it)
function buildG2(lv) {
  const L = lv.L, P = lv.pts;
  shell(lv);
  box(lv, -32, -24, 0, 24, 0.02, 0.03, 0x4a5058);
  // the dividing wall with checkpoint B (needs clearance you don't have)
  wall(lv, -0.2, -20.4, 0.2, -3); wall(lv, -0.2, 3, 0.2, 24);
  box(lv, -0.25, -3, 0.25, 3, 2.6, L.H, L.wall);
  for (const s of [-1, 1]) box(lv, -0.3, s * 3 - 0.3, 0.3, s * 3 + 0.3, 0, 2.6, 0x8a8f96, F.METAL);
  box(lv, -0.25, -2.8, 0.25, 2.8, 2.4, 2.5, RED, F.EMIT);
  box(lv, -3.2, -2.8, -0.6, 2.8, 0.03, 0.05, YEL, F.EMIT);
  sign(lv, 'LEVEL 3 CLEARANCE ONLY', -0.35, 2.85, 0, 'W', 4.4, 0xffffff, 0x8a1a1a, 0.5);
  // public side: cubicles, the restroom with the vent, the fire-escape door to the back corridor
  for (let x = -28; x < -4; x += 6) for (const z of [-14, -4, 8]) { solid(lv, x, z, x + 4, z + 0.15, 1.3, 0x9aa0a6); box(lv, x, z + 0.15, x + 1.8, z + 1.0, 0, 0.75, 0x6b4a33); box(lv, x + 0.5, z + 0.3, x + 1.1, z + 0.35, 0.75, 1.15, 0x111111); }
  wall(lv, -32, 15.8, -14, 16.2); wall(lv, -14.2, 16.2, -13.8, 18); wall(lv, -14.2, 21, -13.8, 24);
  sign(lv, 'RESTROOMS', -15, 2.4, 16.4, 'S', 2.6, 0xffffff, 0x3a3f46, 0.45);
  for (let i = 0; i < 3; i++) { solid(lv, -30 + i * 4, 21, -28 + i * 4, 23.6, 1.9, 0xd8d4cc); }
  box(lv, -24.6, 23.55, -23.4, 23.6, 0.4, 1.1, 0x5a5f66, F.METAL);                       // the vent grate (restroom)
  for (let k = 0; k < 5; k++) box(lv, -24.5, 23.5, -23.5, 23.55, 0.5 + k * 0.12, 0.55 + k * 0.12, 0x2a2d33);
  // the back corridor (north): fire-escape door from the public side, a corridor behind the server room
  wall(lv, -6.2, -20.8, 24, -20.4); wall(lv, 27, -20.8, 32, -20.4);
  wall(lv, -6.4, -24, -6, -22.6); box(lv, -6.4, -22.6, -6, -20.8, 2.3, L.H, L.wall);
  sign(lv, 'FIRE EXIT · ALARMED', -7, 2.5, -21.7, 'W', 2.4, 0xffffff, 0x8a1a1a, 0.4);
  // secure side: server room (the vent comes out here), the ops room, the stairs down to the vault
  wall(lv, 4, -20.4, 4.4, -10); wall(lv, 4, -10.2, 18, -9.8); wall(lv, 17.8, -20.4, 18.2, -14); wall(lv, 17.8, -11.5, 18.2, -10);
  for (let i = 0; i < 6; i++) solid(lv, 6 + i * 2, -19.5, 7.2 + i * 2, -17, 2.2, 0x1c1d21);
  for (let i = 0; i < 6; i++) for (let k = 0; k < 6; k++) box(lv, 6.1 + i * 2, -17.0, 7.1 + i * 2, -16.98, 0.3 + k * 0.32, 0.36 + k * 0.32, (i + k) % 3 ? 0x3dff8b : 0x29f0ff, F.EMIT);
  box(lv, 9.6, -20.38, 10.4, -20.33, 0.4, 1.1, 0x5a5f66, F.METAL);                       // vent exit
  wall(lv, 4, 9.8, 32, 10.2); wall(lv, 4, 10.2, 4.4, 13); wall(lv, 4, 16, 4.4, 24);
  box(lv, 10, 23.4, 30, 23.8, 0.8, 3.0, 0x111111); for (let i = 0; i < 8; i++) box(lv, 10.5 + i * 2.4, 23.35, 12.4 + i * 2.4, 23.4, 1.2, 2.6, [0x3a8adf, 0x29f0ff][i % 2], F.EMIT);
  door(lv, 31.95, 4, 'W', 'VAULT ACCESS ↓', 0x2a2d33);
  for (const [x, z] of [[-26, -18], [-14, -18], [-26, 0], [-14, 0], [-26, 12], [-14, 12], [10, -16], [10, -4], [24, -4], [24, 4], [14, 18], [24, 18], [12, -22.5], [26, -22.5]]) lamp(lv, x, z);
  P.fromG1 = { x: wx(L, -28.5), z: wz(L, -20), yaw: Math.PI / 2 };
  P.fromGV = { x: wx(L, 29.5), z: wz(L, 4), yaw: -Math.PI / 2 };
  box(lv, -31.95, -20.75, -31.9, -19.25, 0, 2.3, 0x4a4f56, F.METAL);
  P.links = [{ at: toW(L, -31, -20), label: 'Stairs ↓ G1 (lobby)', to: 'G1', from: 'fromG2' }, { at: toW(L, 31, 4), label: 'Stairs ↓ the vault', to: 'GV', from: 'fromG2' }];
  P.checks = [{ id: 'B', deep: true, pad: rect(L, -3.2, -2.8, -0.6, 2.8), gate: rect(L, -0.5, -3, 0.5, 3), side: 'x-', post: { x: wx(L, 1.4), z: wz(L, -4.2), yaw: -Math.PI / 2 } }];
  P.vents = [{ id: 'g2', a: toW(L, -24, 22.8), b: toW(L, 10, -19.6), aYaw: 0, bYaw: 0, label: 'the restroom vent' }];
  P.locks = [{ id: 'fire', at: toW(L, -6.8, -21.7), secs: 4, col: rect(L, -6.4, -22.6, -6, -20.8), label: 'fire-escape door' }];
  P.secure = [rect(L, 0.5, -24, 32, 24), rect(L, -6, -24, 0.5, -20.4)];
  P.guards = [
    { post: P.checks[0].post, check: 'B' },
    { path: [toW(L, -26, -9), toW(L, -6, -9), toW(L, -6, 4), toW(L, -26, 4)] },
    { path: [toW(L, 8, -6), toW(L, 28, -6), toW(L, 28, 6), toW(L, 8, 6)], slow: true },
    { post: { x: wx(L, 20), z: wz(L, 20), yaw: 0 } },
  ];
  P.cams = [{ x: wx(L, 31.5), z: wz(L, -23.5), y: 3.3, yaw: -Math.PI / 2, sweep: 0.25 }, { x: wx(L, 4.8), z: wz(L, 9.4), y: 3.3, yaw: Math.PI * 0.75, sweep: 0.5 }];
  camBoxes(lv);
}

// ---------------------------------------------------------------- GV: the vault
export const GLOOT = [
  ['gold', -14, -26], ['gold', -14, -20], ['gold', -14, -14], ['gold', 14, -26], ['gold', 14, -20], ['gold', 14, -14],
  ['bonds', -5, -18], ['bonds', 5, -18], ['bonds', -5, -12], ['bonds', 5, -12],
  ['drives', -4, -27], ['drives', 4, -27],
];
export const GLOOT_VALUE = { gold: 180000, bonds: 250000, drives: 450000 };
function buildGV(lv) {
  const L = lv.L, P = lv.pts;
  shell(lv);
  // the hall (south) with checkpoint C, the cable room behind it (the vent comes out there)
  wall(lv, -40, 15.8, -6, 16.2); wall(lv, 6, 15.8, 35, 16.2);
  wall(lv, 23.8, 16.2, 24.2, 21); wall(lv, 23.8, 25, 24.2, 30);
  box(lv, 23.75, 21, 24.25, 25, 2.6, 2.8, 0x8a8f96, F.METAL); box(lv, 23.8, 21.2, 24.2, 24.8, 2.45, 2.55, RED, F.EMIT);
  box(lv, 24.6, 21.2, 27.4, 24.8, 0.03, 0.05, YEL, F.EMIT);
  solid(lv, 26, 26.5, 30, 27.6, 1.05, 0x3a2a20);
  sign(lv, 'VAULT LEVEL · CLEARANCE 5', 28, 2.7, 29.9, 'N', 4.6, 0xffffff, 0x8a1a1a, 0.5);
  wall(lv, -30.2, 16.2, -29.8, 20); wall(lv, -30.2, 23, -29.8, 30);
  for (let i = 0; i < 4; i++) solid(lv, -39 + i * 2.3, 18, -37.6 + i * 2.3, 28, 2.4, 0x3a3d42);
  box(lv, -30.25, 26, -30.2, 27.2, 0.5, 1.2, 0x5a5f66, F.METAL);                          // vent exit (cable room side)
  box(lv, 37.9, 28.8, 39.95, 29.95, 0.5, 1.2, 0x5a5f66, F.METAL);                         // vent entry at the stair landing
  // the laser corridor: from the landing north, round to the antechamber's east door
  wall(lv, 34.8, -8, 35.2, 4); wall(lv, 34.8, 8, 35.2, 16); wall(lv, 35.2, -8.2, 40, -7.8);
  box(lv, 35.2, -8, 40, 16, 0.02, 0.03, 0x1c1d21);
  wall(lv, 24.2, 3.8, 34.8, 4.2); wall(lv, 24.2, 7.8, 34.8, 8.2);
  // the antechamber + the big double door + consoles
  wall(lv, -24.2, -8, -23.8, 15.8); wall(lv, 23.8, -8, 24.2, 4); wall(lv, 23.8, 8, 24.2, 15.8);
  box(lv, -23.8, -7.6, 23.8, 15.8, 0.02, 0.03, 0xd8d2c4);
  wall(lv, -24, -8.4, -4.4, -7.6); wall(lv, 4.4, -8.4, 24, -7.6);
  box(lv, -4.4, -8.4, 4.4, -7.6, 5.2, L.H, L.wall);
  box(lv, -4.8, -7.6, -4.4, -7.4, 0, 5.4, GOLD, F.METAL); box(lv, 4.4, -7.6, 4.8, -7.4, 0, 5.4, GOLD, F.METAL); box(lv, -4.8, -7.6, 4.8, -7.4, 5.2, 5.4, GOLD, F.METAL);
  sign(lv, 'FEDERAL DEPOSITORY · MIAMI', 0, 5.7, -7.35, 'S', 7, GOLD, 0x101418, 0.55);
  for (const s of [-1, 1]) { solid(lv, s * 9 - 0.5, -7.6, s * 9 + 0.5, -6.8, 1.2, 0x2a2d33); box(lv, s * 9 - 0.42, -6.79, s * 9 + 0.42, -6.78, 0.75, 1.15, 0x29f0ff, F.EMIT); box(lv, s * 9 - 0.55, -7.6, s * 9 + 0.55, -6.7, 1.2, 1.28, YEL, F.EMIT); }
  // the vault: deposit walls, gold pallets, bond cases, the drives in glass
  wall(lv, -20.2, -30, -19.8, -8.4); wall(lv, 19.8, -30, 20.2, -8.4);
  box(lv, -19.8, -30, 19.8, -8.4, 0.02, 0.03, 0x1c1d21);
  for (let x = -19; x < 19; x += 0.9) for (let y = 0.4; y < 5; y += 0.5) box(lv, x, -29.95, x + 0.8, -29.85, y, y + 0.42, 0x9aa0a6, F.METAL);
  for (const [k, x, z] of GLOOT) {
    if (k === 'gold') solid(lv, x - 1.6, z - 1.4, x + 1.6, z + 1.4, 0.3, 0x5a4a3a);
    else if (k === 'bonds') solid(lv, x - 1.3, z - 0.9, x + 1.3, z + 0.9, 0.85, 0x3a2a20);
    else { solid(lv, x - 1, z - 0.7, x + 1, z + 0.7, 1.0, 0x1c1d21); box(lv, x - 1, z - 0.7, x + 1, z + 0.7, 1.0, 1.6, 0xbfe6ff, 255); }
  }
  door(lv, 39.95, 26, 'W', '↑ G2', 0x2a2d33);
  for (const [x, z] of [[-34, 23], [-14, 23], [6, 23], [32, 23], [37.5, 2], [29, 6], [-12, 0], [12, 0], [-12, 10], [12, 10], [0, 4], [-10, -20], [10, -20], [0, -26]]) lamp(lv, x, z);
  P.fromG2 = { x: wx(L, 37.5), z: wz(L, 26), yaw: -Math.PI / 2 };
  P.links = [{ at: toW(L, 39.2, 26), label: 'Stairs ↑ G2', to: 'G2', from: 'fromGV' }];
  P.checks = [{ id: 'C', deep: true, pad: rect(L, 24.6, 21.2, 27.4, 24.8), gate: rect(L, 23.4, 21, 24.6, 25), side: 'x+', post: { x: wx(L, 26), z: wz(L, 19.4), yaw: 0 } }];
  P.vents = [{ id: 'gv', a: toW(L, 38.6, 28.9), b: toW(L, -29.4, 26.6), aYaw: Math.PI, bYaw: Math.PI / 2, label: 'the vent at the stair landing' }];
  P.lasers = { zone: rect(L, 35.2, 8.6, 40, 14.6), on: 2.2, off: 2.2 };
  P.consoles = [toW(L, -9, -6.0), toW(L, 9, -6.0)];
  P.vaultDoor = { x: wx(L, 0), z: wz(L, -8), y: 0 };
  P.vaultRoom = rect(L, -19.8, -30, 19.8, -8.4);
  P.loot = GLOOT.map(([kind, x, z], i) => ({ i, kind, x: wx(L, x), z: wz(L, z), value: GLOOT_VALUE[kind], reach: 2.7 }));
  P.swat = toW(L, 34, 26);
  P.secure = [rect(L, -40, 16.2, 24, 30), rect(L, -24, -8, 24, 16), rect(L, 24, 3.8, 40, 16), P.vaultRoom];
  P.guards = [
    { post: P.checks[0].post, check: 'C' },
    { path: [toW(L, -20, 12), toW(L, 20, 12)], slow: true },
    { path: [toW(L, -26, 22), toW(L, 18, 22)] },
  ];
  P.cams = [{ x: wx(L, -23.5), z: wz(L, 15.4), y: 5.5, yaw: Math.PI * 0.8, sweep: 0.6 }, { x: wx(L, 23.5), z: wz(L, -7), y: 5.5, yaw: -Math.PI * 0.25, sweep: 0.5 }];
  camBoxes(lv);
}

export function buildGovBH(scene) {
  const gbh = { levels: {} };
  const builders = { G1: buildG1, G2: buildG2, GV: buildGV };
  for (const k in GLEVELS) {
    const L = GLEVELS[k];
    const lv = { L, id: k, name: L.label, b: new GeoBuilder(), pts: {}, lights: [], camMax: L.camMax };
    builders[k](lv);
    const mesh = new THREE.Mesh(lv.b.build(), MAT.city);
    mesh.matrixAutoUpdate = false; mesh.updateMatrix(); mesh.receiveShadow = true; mesh.visible = false;
    scene.add(mesh);
    lv.mesh = mesh; lv.b = null;
    gbh.levels[k] = lv;
  }
  // the vault's double door (two slabs that slide apart), the fire door, the lasers
  const db = new GeoBuilder();
  db.box(0, 0, 0, 4.4, 5.2, 0.8, 0x9aa0a6, F.METAL);
  for (let y = 0.6; y < 5; y += 0.9) db.box(0, y, 0.42, 4, 0.12, 0.06, 0x5a5f66, F.METAL);
  db.box(-1.6, 2.3, 0.45, 0.3, 0.6, 0.1, GOLD, F.METAL);
  const dgeo = db.build(), vd = gbh.levels.GV.pts.vaultDoor;
  gbh.doors = [-1, 1].map((s) => { const m = new THREE.Mesh(dgeo, MAT.lite); m.position.set(vd.x + s * 2.2, 0, vd.z); m.rotation.y = s > 0 ? Math.PI : 0; m.visible = false; scene.add(m); return { m, s }; });
  gbh.vaultCol = G.city.collider(vd.x - 4.4, vd.z - 0.4, vd.x + 4.4, vd.z + 0.4, 5.2, 'vault', -1);
  const fl = gbh.levels.G2.pts.locks[0];
  const fb = new GeoBuilder(); fb.boxMM(fl.col.x0, 0, fl.col.z0, fl.col.x1, 2.3, fl.col.z1, 0xb0101f, F.METAL);
  gbh.fireDoor = new THREE.Mesh(fb.build(), MAT.lite); gbh.fireDoor.visible = false; scene.add(gbh.fireDoor);
  gbh.fireCol = G.city.collider(fl.col.x0, fl.col.z0, fl.col.x1, fl.col.z1, 2.3, 'wall', -1);
  const lz = gbh.levels.GV.pts.lasers.zone, lb = new GeoBuilder();
  for (let z = lz.z0 + 1; z < lz.z1; z += 2.2) for (const y of [0.4, 1.0, 1.6]) lb.boxMM(lz.x0, y, z, lz.x1, y + 0.03, z + 0.03, RED, F.EMIT);
  gbh.lasers = new THREE.Mesh(lb.build(), MAT.lite); gbh.lasers.visible = false; scene.add(gbh.lasers);
  return gbh;
}
export function showGovLevel(gbh, id) {
  for (const k in gbh.levels) gbh.levels[k].mesh.visible = k === id;
  for (const d of gbh.doors) d.m.visible = id === 'GV';
  gbh.fireDoor.visible = id === 'G2' && gbh.fireCol.on;
  gbh.lasers.visible = id === 'GV';
}
