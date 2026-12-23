// The Flamingo Casino back of house, built far outside the map (like the UNDR club) and only shown while
// you're down there:
//   P1  public parking garage (enter from the street ramp next to the casino doors, park like anywhere)
//   P2  deliveries: the loading bay, a security booth and the staff stairs        (heists only)
//   B1  staff & security floor: lockers, the security office, an ID check         (heists only)
//   B2  the vault: a last check, two consoles either side of the vault door, the vault room
// Every level is plain data + geometry: the heist logic (guards, checks, loot) lives in heists.js.
import * as THREE from './three.js';
import { G } from './game.js';
import { GeoBuilder, F } from './models.js';
import { MAT } from './render.js';
import { text, textPx } from './archi.js';

export const LEVELS = {
  P1: { id: 'P1', label: 'P1 · Parking', ox: 8600, oz: 0, W: 64, D: 40, H: 4.4, floor: 0x55585d, wall: 0xb9b5ac, camMax: 6.5 },
  P2: { id: 'P2', label: 'P2 · Deliveries', ox: 8600, oz: 240, W: 64, D: 40, H: 4.4, floor: 0x4d5055, wall: 0xa9a59c, camMax: 6.5 },
  B1: { id: 'B1', label: 'B1 · Staff & Security', ox: 8900, oz: 0, W: 60, D: 40, H: 3.6, floor: 0x3a3f46, wall: 0xd8d4cc, camMax: 3.2 },
  B2: { id: 'B2', label: 'B2 · Vault', ox: 8900, oz: 240, W: 70, D: 56, H: 6.2, floor: 0x2a2c30, wall: 0x8a8f96, camMax: 3.6 },
};
export function levelAt(x, z) {
  for (const k in LEVELS) { const L = LEVELS[k]; if (Math.abs(x - L.ox) < L.W / 2 + 3 && Math.abs(z - L.oz) < L.D / 2 + 3) return L; }
  return null;
}
const YEL = 0xffd23f, PINK = 0xff2fa0, DARK = 0x1c1d21, GOLD = 0xc9a75a;

// local (level) coordinates -> world
const wx = (L, x) => L.ox + x, wz = (L, z) => L.oz + z;
export const toW = (L, x, z) => [L.ox + x, L.oz + z];
const rect = (L, x0, z0, x1, z1) => ({ x0: L.ox + Math.min(x0, x1), x1: L.ox + Math.max(x0, x1), z0: L.oz + Math.min(z0, z1), z1: L.oz + Math.max(z0, z1) });

function box(lv, x0, z0, x1, z1, y0, y1, col, flag = 255, o) { const L = lv.L; lv.b.boxMM(wx(L, Math.min(x0, x1)), y0, wz(L, Math.min(z0, z1)), wx(L, Math.max(x0, x1)), y1, wz(L, Math.max(z0, z1)), col, flag, o); }
function wall(lv, x0, z0, x1, z1, col, h) {
  const L = lv.L;
  box(lv, x0, z0, x1, z1, 0, h || L.H, col || L.wall);
  (lv.plan || (lv.plan = [])).push([Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1)]); // (the blueprint in the planning room)
  G.city.collider(wx(L, Math.min(x0, x1)), wz(L, Math.min(z0, z1)), wx(L, Math.max(x0, x1)), wz(L, Math.max(z0, z1)), h || L.H, 'wall', -1);
}
function solid(lv, x0, z0, x1, z1, h, col, flag) { box(lv, x0, z0, x1, z1, 0, h, col, flag); G.city.collider(wx(lv.L, Math.min(x0, x1)), wz(lv.L, Math.min(z0, z1)), wx(lv.L, Math.max(x0, x1)), wz(lv.L, Math.max(z0, z1)), h, 'wall', -1); }
// a sign: text on a plate, facing +z / -z / +x / -x ('S','N','E','W' = the way it faces)
function sign(lv, str, x, y, z, faces, w, col = 0xffffff, plate = DARK, h = 0.7) {
  const L = lv.L, yaw = { S: 0, N: Math.PI, E: Math.PI / 2, W: -Math.PI / 2 }[faces];
  lv.b.push(new THREE.Matrix4().makeTranslation(wx(L, x), 0, wz(L, z)).multiply(new THREE.Matrix4().makeRotationY(yaw)));
  lv.b.box(0, y, -0.04, w, h, 0.06, plate);
  const px = textPx(str, w - 0.3, h - 0.2);
  text(lv.b, str, 0, y + (h - px * 5) / 2, 0.0, px, col, F.EMIT);
  lv.b.pop();
}
// little security cameras on the walls (red light on), drawn where the heist logic expects them
function camBoxes(lv) {
  for (const c of lv.pts.cams || []) {
    lv.b.push(new THREE.Matrix4().makeTranslation(c.x, c.y, c.z).multiply(new THREE.Matrix4().makeRotationY(c.yaw)));
    lv.b.box(0, -0.12, 0.15, 0.22, 0.22, 0.45, 0xe8e8e8); lv.b.box(0, -0.06, 0.4, 0.12, 0.12, 0.05, 0x111111); lv.b.box(0.08, 0.05, 0.38, 0.05, 0.05, 0.05, 0xff2020, F.EMIT);
    lv.b.pop();
  }
}
function lamp(lv, x, z) { const L = lv.L; box(lv, x - 0.9, z - 0.15, x + 0.9, z + 0.15, L.H - 0.12, L.H - 0.02, 0xfff6e0, F.EMIT, { bottom: true }); lv.lights.push(wx(L, x), L.H - 0.5, wz(L, z)); }
function shell(lv) {
  const L = lv.L, hw = L.W / 2, hd = L.D / 2;
  box(lv, -hw, -hd, hw, hd, 0, 0.02, L.floor);
  box(lv, -hw, -hd, hw, hd, L.H, L.H + 0.3, 0x5a5d62, 255, { top: false, bottom: true });
  wall(lv, -hw - 0.4, -hd - 0.4, hw + 0.4, -hd); wall(lv, -hw - 0.4, hd, hw + 0.4, hd + 0.4);
  wall(lv, -hw - 0.4, -hd, -hw, hd); wall(lv, hw, -hd, hw + 0.4, hd);
}
// a door in a wall (drawn on its face) — for stairwells and elevators; faces = the side you approach from
function door(lv, x, z, faces, label, col = 0x6a7078) {
  const L = lv.L, dx = faces === 'E' || faces === 'W' ? 0 : 1, dz = 1 - dx, o = { S: 0.05, N: -0.05, E: 0.05, W: -0.05 }[faces];
  if (dx) box(lv, x - 0.75, z + o - 0.04, x + 0.75, z + o + 0.04, 0, 2.3, col, F.METAL); else box(lv, x + o - 0.04, z - 0.75, x + o + 0.04, z + 0.75, 0, 2.3, col, F.METAL);
  if (dx) box(lv, x - 0.9, z + o - 0.05, x + 0.9, z + o + 0.05, 2.3, 2.42, YEL, F.EMIT); else box(lv, x + o - 0.05, z - 0.9, x + o + 0.05, z + 0.9, 2.3, 2.42, YEL, F.EMIT);
  const so = { S: 0.12, N: -0.12, E: 0.12, W: -0.12 }[faces];
  sign(lv, label, x + (dz ? so : 0), 2.55, z + (dx ? so : 0), faces, Math.max(2.4, label.length * 0.22), 0xffffff, 0x2a6b3a, 0.55);
}

// ---------------------------------------------------------------- P1: the public garage
function buildP1(lv) {
  const L = lv.L, P = lv.pts;
  shell(lv);
  for (const x of [-20, -10, 0, 10, 20]) for (const z of [-7, 7]) { solid(lv, x - 0.4, z - 0.4, x + 0.4, z + 0.4, L.H, 0x9a968d); box(lv, x - 0.42, z - 0.42, x + 0.42, z + 0.42, 0, 1.0, YEL, 255, { top: false, bottom: false }); }
  // bays both sides, numbers, a lane arrow
  for (const zs of [-1, 1]) for (let x = -28; x <= 28; x += 2.8) { if (Math.abs(x) < 3 && zs < 0) continue; box(lv, x - 0.05, zs * 13, x + 0.05, zs * 19.6, 0.03, 0.04, 0xf2f2f2); }
  for (let x = -24; x <= 24; x += 8) box(lv, x - 2, -0.1, x + 2, 0.1, 0.03, 0.04, 0xf2f2f2);
  // the street ramp (west) and the delivery ramp down (east, staff only)
  for (let k = 0; k < 6; k++) box(lv, -32 + k * 0.9, -5, -31.1 + k * 0.9, 5, 0, 0.6 - k * 0.1, 0x6a6c70);
  sign(lv, '↑ EXIT · STREET', -26, 3.2, -5.2, 'S', 4.2, 0xffffff, 0x1d4fd8);
  for (let k = 0; k < 6; k++) box(lv, 26.5 + k * 0.92, -5, 27.42 + k * 0.92, 5, -0.02 - k * 0.12, 0.02, 0x3a3c40);
  sign(lv, 'P2 ↓ DELIVERIES · STAFF ONLY', 26, 3.2, -5.2, 'S', 6, 0xffffff, 0xb0101f);
  for (const s of [-1, 1]) box(lv, 25.6, s * 5.1 - 0.2, 26, s * 5.1 + 0.2, 0, 1.1, 0x333333);
  // the elevator up to the casino lobby
  door(lv, 0, -19.95, 'S', '↑ CASINO LOBBY', 0xc9a75a);
  box(lv, -2, -19.95, 2, -19.9, 0.03, 3.6, PINK, F.EMIT, { bottom: false });
  for (let x = -24; x <= 24; x += 12) for (const z of [-12, 0, 12]) lamp(lv, x, z);
  sign(lv, 'FLAMINGO CASINO PARKING · P1', 0, 3.4, 19.9, 'N', 8, PINK);
  P.fromStreet = { x: wx(L, -24), z: wz(L, 0), yaw: Math.PI / 2 };
  P.fromP2 = { x: wx(L, 23), z: wz(L, 2.2), yaw: -Math.PI / 2 };
  P.fromLobby = { x: wx(L, 0), z: wz(L, -17.8), yaw: 0 };
  P.exitZone = rect(L, -33, -5, -28, 5);
  P.downZone = rect(L, 27.5, -5, 33, 5);
  P.lobbyDoor = toW(L, 0, -18.6);
  P.barrier = { x: wx(L, 25.8), z: wz(L, -5.1) };
}

// ---------------------------------------------------------------- P2: deliveries + checkpoint A
function buildP2(lv) {
  const L = lv.L, P = lv.pts;
  shell(lv);
  for (const x of [-4, 8, 20]) for (const z of [-7, 7]) { solid(lv, x - 0.4, z - 0.4, x + 0.4, z + 0.4, L.H, 0x8a867d); box(lv, x - 0.42, z - 0.42, x + 0.42, z + 0.42, 0, 1.0, YEL, 255, { top: false, bottom: false }); }
  for (let k = 0; k < 6; k++) box(lv, 26.5 + k * 0.92, -5, 27.42 + k * 0.92, 5, 0, 0.1 + k * 0.12, 0x6a6c70);
  sign(lv, '↑ P1 · EXIT', 26, 3.2, -5.2, 'S', 3.4, 0xffffff, 0x1d4fd8);
  // the delivery bay: hatched, with DELIVERIES painted on the floor
  const bay = [-16, 5, -6, 15];
  for (let x = bay[0]; x <= bay[2]; x += 1.25) box(lv, x - 0.08, bay[1], x + 0.08, bay[3], 0.03, 0.04, YEL);
  box(lv, bay[0], bay[1] - 0.1, bay[2], bay[1] + 0.1, 0.03, 0.04, YEL); box(lv, bay[0], bay[3] - 0.1, bay[2], bay[3] + 0.1, 0.03, 0.04, YEL);
  sign(lv, 'DELIVERIES', -11, 3.0, 19.9, 'N', 4.5, 0x111111, YEL);
  // loading dock clutter along the south wall
  for (let i = 0; i < 7; i++) solid(lv, -28 + i * 3.4, 17.2, -26.4 + i * 3.4, 19.8, 0.9 + (i % 3) * 0.5, [0x8a6a48, 0x6b7a8a, 0x8a6a48][i % 3]);
  for (let i = 0; i < 3; i++) { box(lv, 6 + i * 2.2, 17.5, 7.6 + i * 2.2, 19.5, 0, 0.15, 0x7a5a3a); box(lv, 6.1 + i * 2.2, 17.6, 7.5 + i * 2.2, 19.4, 0.15, 1.3, 0x2f9e44); }
  // the staff area (north-west) behind checkpoint A
  wall(lv, -32, -8.2, -16, -7.8);
  wall(lv, -16.2, -20, -15.8, -14); wall(lv, -16.2, -10, -15.8, -8.2);
  // checkpoint A: scanner arch in the gap, a booth, the pad you stand on
  box(lv, -16.3, -14.2, -15.7, -13.8, 0, 2.5, 0x8a8f96, F.METAL); box(lv, -16.3, -10.2, -15.7, -9.8, 0, 2.5, 0x8a8f96, F.METAL);
  box(lv, -16.3, -14.2, -15.7, -9.8, 2.4, 2.6, 0x8a8f96, F.METAL); box(lv, -16.25, -14, -15.75, -10, 2.3, 2.36, 0x3dff8b, F.EMIT);
  solid(lv, -14.5, -19.6, -11.5, -16.6, 1.1, 0x3a3f46);
  box(lv, -14.5, -19.6, -11.5, -16.6, 1.1, 1.16, 0x9fd8ff, F.EMIT);
  box(lv, -14.5, -16.7, -11.5, -16.6, 1.16, 2.4, 0xbfe6ff, 255);
  sign(lv, 'SECURITY · SHOW YOUR ID', -13, 2.7, -16.5, 'S', 4.0, 0xffffff, 0x1d2a44);
  box(lv, -15.4, -13.6, -12.2, -10.4, 0.03, 0.05, YEL, F.EMIT);
  for (let k = 0; k < 4; k++) box(lv, -15.2 + k * 0.85, -13.4, -14.9 + k * 0.85, -10.6, 0.05, 0.06, 0x111111);
  door(lv, -31.95, -14, 'E', 'STAIRS · B1 ↓');
  for (const [x, z] of [[-24, -14], [-8, -10], [-8, 6], [8, 0], [8, 12], [20, -12], [20, 12]]) lamp(lv, x, z);
  P.fromP1 = { x: wx(L, 23), z: wz(L, 0), yaw: -Math.PI / 2 };
  P.fromB1 = { x: wx(L, -29.5), z: wz(L, -14), yaw: Math.PI / 2 };
  P.upZone = rect(L, 27.5, -5, 33, 5);
  P.bay = rect(L, ...bay);
  P.stairs = toW(L, -30.6, -14);
  P.check = { id: 'A', pad: rect(L, -15.4, -13.6, -12.2, -10.4), gate: rect(L, -16.6, -14, -15.4, -10), side: 'x+', post: { x: wx(L, -13), z: wz(L, -15.6), yaw: 0 } };
  P.restricted = rect(L, -32, -20, -16, -8);
  P.guards = [
    { post: P.check.post, check: 'A' },
    { path: [toW(L, -20, 0), toW(L, 4, 0), toW(L, 4, 14), toW(L, -20, 14)] },
  ];
  P.cams = [{ x: wx(L, -31.5), z: wz(L, -7.5), y: 3.8, yaw: Math.PI * 0.75, sweep: 0.6 }, { x: wx(L, 31.5), z: wz(L, -19.5), y: 3.8, yaw: -Math.PI * 0.7, sweep: 0.5 }];
  camBoxes(lv);
}

// ---------------------------------------------------------------- B1: staff + security, checkpoint B
function buildB1(lv) {
  const L = lv.L, P = lv.pts;
  shell(lv);
  // the north corridor (z -20..-12) with doors into the locker room and the security office
  wall(lv, -30, -12.2, -19.5, -11.8); wall(lv, -16.5, -12.2, 2.5, -11.8); wall(lv, 5.5, -12.2, 16, -11.8);
  wall(lv, -10.2, -11.8, -9.8, 20);
  wall(lv, 15.8, -11.8, 16.2, 20);
  box(lv, -30, -20, 30, -12, 0.02, 0.03, 0x6b1a22);                                   // corridor carpet
  for (const [x0, x1] of [[-19.5, -16.5], [2.5, 5.5]]) box(lv, x0, -12.2, x1, -11.8, 2.4, L.H, L.wall);
  sign(lv, 'LOCKERS', -18, 2.55, -12.4, 'N', 2.2, 0xffffff, 0x3a3f46, 0.45);
  sign(lv, 'SECURITY', 4, 2.55, -12.4, 'N', 2.4, 0xffffff, 0x3a3f46, 0.45);
  // checkpoint B: turnstiles across the corridor + an ID desk
  wall(lv, -4.2, -20, -3.8, -18, 0x8a8f96, 1.1); wall(lv, -4.2, -15.5, -3.8, -12.2, 0x8a8f96, 1.1);
  box(lv, -4.25, -18, -3.75, -15.5, 1.05, 1.15, 0x3dff8b, F.EMIT);
  solid(lv, -8, -20, -5.2, -19.1, 1.05, 0x3a2a20); box(lv, -8, -20, -5.2, -19.1, 1.05, 1.1, 0xc9a75a, F.METAL);
  sign(lv, 'ID CHECK · ALL STAFF', -6.6, 2.4, -19.95, 'S', 3.6, 0xffffff, 0x1d2a44, 0.5);
  box(lv, -7.2, -18, -4.5, -15.5, 0.03, 0.05, YEL, F.EMIT);
  // locker room: rows of lockers, benches, the staff door up to the casino floor
  for (let i = 0; i < 5; i++) { solid(lv, -28 + i * 3.6, 2, -26.4 + i * 3.6, 2.6, 2.1, 0x5a6068); box(lv, -28 + i * 3.6, 2.6, -26.4 + i * 3.6, 2.62, 1.8, 0.2, 0x2a2d33); solid(lv, -28 + i * 3.6, 6, -26.6 + i * 3.6, 6.5, 0.45, 0x6b4a33); }
  for (let i = 0; i < 9; i++) solid(lv, -29.6, -10 + i * 1.1, -29, -9 + i * 1.1, 2.1, 0x5a6068);
  door(lv, -29.95, 14, 'E', '↑ CASINO FLOOR', 0xb0101f);
  // the security office: a wall of monitors, desks, a coffee machine
  box(lv, -9.6, 19.4, 15.6, 19.8, 0.8, 3.0, 0x111111);
  for (let i = 0; i < 12; i++) for (let j = 0; j < 3; j++) box(lv, -9 + i * 2.05, 19.35, -7.3 + i * 2.05, 19.4, 0.95 + j * 0.68, 1.5 + j * 0.68, [0x3a8adf, 0x3dff8b, 0x29f0ff][(i + j) % 3], F.EMIT);
  for (let i = 0; i < 3; i++) solid(lv, -6 + i * 7, 14, -2 + i * 7, 16, 0.78, 0x3a2a20);
  solid(lv, 14.4, -10, 15.6, -9, 1.6, 0x2a2d33);
  // the east hall down to the vault stairs
  box(lv, 16.2, -12, 30, 20, 0.02, 0.03, 0x4a4f56);
  door(lv, 29.95, 16, 'W', 'VAULT · B2 ↓', 0x4a4f56);
  sign(lv, 'AUTHORISED PERSONNEL ONLY', 23, 2.8, -11.8, 'S', 5.4, 0xffffff, 0xb0101f, 0.5);
  for (const [x, z] of [[-24, -16], [-12, -16], [0, -16], [12, -16], [24, -16], [23, -4], [23, 8], [-20, 4], [-20, 14], [3, 4], [3, 14]]) lamp(lv, x, z);
  P.fromP2 = { x: wx(L, -27.5), z: wz(L, -16), yaw: Math.PI / 2 };
  P.fromB2 = { x: wx(L, 28.3), z: wz(L, 16), yaw: -Math.PI / 2 };
  P.fromFloor = { x: wx(L, -28.3), z: wz(L, 14), yaw: Math.PI / 2 };
  P.upStairs = toW(L, -29.2, -16);
  P.downStairs = toW(L, 29.2, 16);
  P.staffDoor = toW(L, -29.2, 14);
  box(lv, -29.95, -16.75, -29.9, -15.25, 0, 2.3, 0x6a7078, F.METAL);
  sign(lv, '↑ P2 · DELIVERIES', -29.85, 2.55, -16, 'E', 2.8, 0xffffff, 0x2a6b3a, 0.5);
  P.check = { id: 'B', pad: rect(L, -7.2, -18, -4.5, -15.5), gate: rect(L, -4.4, -18, -3.6, -15.5), side: 'x-', post: { x: wx(L, -6.6), z: wz(L, -19.4), yaw: 0 } };
  P.guards = [
    { post: P.check.post, check: 'B' },
    { path: [toW(L, 2, -16), toW(L, 13, -16)] },
    { path: [toW(L, 20, -8), toW(L, 26, -8), toW(L, 26, 12), toW(L, 20, 12)] },
    { post: { x: wx(L, -1), z: wz(L, 13), yaw: Math.PI }, sit: true },
  ];
  P.cams = [{ x: wx(L, 29.5), z: wz(L, -19.5), y: 3.1, yaw: -Math.PI / 2, sweep: 0.5 }, { x: wx(L, 16.6), z: wz(L, 19.5), y: 3.1, yaw: Math.PI * 0.8, sweep: 0.4 }];
  camBoxes(lv);
}

// ---------------------------------------------------------------- B2: the vault
export const LOOT = [
  // kind, local x, z, value
  ['cash', -11.5, -24], ['cash', -11.5, -19], ['cash', -11.5, -14], ['cash', 11.5, -24], ['cash', 11.5, -19], ['cash', 11.5, -14],
  ['gold', -4, -19], ['gold', 4, -19], ['gold', -4, -12], ['gold', 4, -12],
  ['diamonds', -6, -25.6], ['diamonds', 6, -25.6],
];
export const LOOT_VALUE = { cash: 48000, gold: 92000, diamonds: 155000 };
function buildB2(lv) {
  const L = lv.L, P = lv.pts;
  shell(lv);
  // the entry corridor (south) with checkpoint C
  wall(lv, -35, 17.8, -8, 18.2); wall(lv, 8, 17.8, 35, 18.2);
  wall(lv, 19.8, 18.2, 20.2, 21.5); wall(lv, 19.8, 24.5, 20.2, 28);
  box(lv, 19.75, 21.5, 20.25, 24.5, 2.4, 2.6, 0x8a8f96, F.METAL); box(lv, 19.8, 21.6, 20.2, 24.4, 2.3, 2.36, 0x3dff8b, F.EMIT);
  solid(lv, 23.5, 26.6, 27, 27.6, 1.05, 0x3a2a20);
  sign(lv, 'VAULT ACCESS · CHECK IN', 25, 2.6, 27.95, 'N', 4.2, 0xffffff, 0x1d2a44, 0.5);
  box(lv, 20.6, 21.5, 23.6, 24.5, 0.03, 0.05, YEL, F.EMIT);
  // the antechamber: marble, gold trim, the round vault door in the north wall, consoles either side
  wall(lv, -20.2, -6, -19.8, 17.8); wall(lv, 19.8, -6, 20.2, 17.8);
  wall(lv, -20, -6.4, -2.6, -5.6); wall(lv, 2.6, -6.4, 20, -5.6);
  box(lv, -2.6, -6.4, 2.6, -5.6, 4.9, L.H, L.wall);
  box(lv, -19.8, -5.6, 19.8, 17.8, 0.02, 0.03, 0xe8e2d6);
  for (let x = -18; x < 18; x += 3) for (let z = -4; z < 16; z += 3) box(lv, x, z, x + 1.5, z + 1.5, 0.03, 0.035, 0x3a3f46);
  box(lv, -2.95, -5.6, -2.6, -5.45, 0, 5.05, GOLD, F.METAL); box(lv, 2.6, -5.6, 2.95, -5.45, 0, 5.05, GOLD, F.METAL);
  box(lv, -2.95, -5.6, 2.95, -5.45, 4.85, 5.05, GOLD, F.METAL);
  sign(lv, 'FLAMINGO VAULT', 0, 5.25, -5.4, 'S', 4.6, GOLD, 0x1c1d21, 0.6);
  for (const s of [-1, 1]) {
    solid(lv, s * 7.5 - 0.5, -5.6, s * 7.5 + 0.5, -4.8, 1.2, 0x2a2d33);
    box(lv, s * 7.5 - 0.42, -4.79, s * 7.5 + 0.42, -4.78, 0.75, 1.15, 0x29f0ff, F.EMIT);
    box(lv, s * 7.5 - 0.55, -5.6, s * 7.5 + 0.55, -4.7, 1.2, 1.28, YEL, F.EMIT);
  }
  // the vault room
  wall(lv, -14.2, -28, -13.8, -6.4); wall(lv, 13.8, -28, 14.2, -6.4);
  box(lv, -13.8, -28, 13.8, -6.4, 0.02, 0.03, 0x1c1d21);
  for (let x = -13; x < 13; x += 0.9) for (let y = 0.4; y < 4; y += 0.5) box(lv, x, -27.95, x + 0.8, -27.85, y, y + 0.42, 0x9aa0a6, F.METAL);
  for (const [k, x, z] of LOOT) {
    if (k === 'cash') { solid(lv, x - 1, z - 1.6, x + 1, z + 1.6, 0.35, 0x5a5f66); }
    else if (k === 'gold') { solid(lv, x - 1.4, z - 1, x + 1.4, z + 1, 0.85, 0x3a2a20); }
    else { solid(lv, x - 1, z - 0.6, x + 1, z + 0.6, 1.0, 0x1c1d21); box(lv, x - 1, z - 0.6, x + 1, z + 0.6, 1.0, 1.5, 0xbfe6ff, 255); }
  }
  for (const [x, z] of [[-24, 23], [-10, 23], [4, 23], [27, 23], [-12, 2], [12, 2], [-12, 12], [12, 12], [0, 6], [-8, -16], [8, -16], [0, -24]]) lamp(lv, x, z);
  door(lv, 34.95, 23, 'W', '↑ B1', 0x4a4f56);
  P.fromB1 = { x: wx(L, 32.5), z: wz(L, 23), yaw: -Math.PI / 2 };
  P.upStairs = toW(L, 34.2, 23);
  P.check = { id: 'C', pad: rect(L, 20.6, 21.5, 23.6, 24.5), gate: rect(L, 19.6, 21.5, 20.4, 24.5), side: 'x+', post: { x: wx(L, 22.1), z: wz(L, 26.2), yaw: Math.PI } };
  P.consoles = [toW(L, -7.5, -4.0), toW(L, 7.5, -4.0)];
  P.vaultDoor = { x: wx(L, 0), z: wz(L, -6), y: 2.45 };
  P.vaultRoom = rect(L, -13.8, -28, 13.8, -6.4);
  P.antechamber = rect(L, -19.8, -5.6, 19.8, 17.8);
  P.loot = LOOT.map(([kind, x, z], i) => ({ i, kind, x: wx(L, x), z: wz(L, z), value: LOOT_VALUE[kind] }));
  P.swat = toW(L, 30, 23);
  P.guards = [
    { post: P.check.post, check: 'C' },
    { path: [toW(L, -16, 13), toW(L, 16, 13)], slow: true },
    { path: [toW(L, -28, 23), toW(L, 14, 23)] },
  ];
  P.cams = [{ x: wx(L, -19.5), z: wz(L, 17.4), y: 4.0, yaw: Math.PI * 0.8, sweep: 0.7 }, { x: wx(L, 19.5), z: wz(L, -5.2), y: 4.0, yaw: -Math.PI * 0.3, sweep: 0.55 }];
  camBoxes(lv);
}

export function buildBOH(scene) {
  const boh = { levels: {} };
  const builders = { P1: buildP1, P2: buildP2, B1: buildB1, B2: buildB2 };
  for (const k in LEVELS) {
    const L = LEVELS[k];
    const lv = { L, id: k, name: L.label, b: new GeoBuilder(), pts: {}, lights: [], camMax: L.camMax };
    builders[k](lv);
    const mesh = new THREE.Mesh(lv.b.build(), MAT.city);
    mesh.matrixAutoUpdate = false; mesh.updateMatrix(); mesh.receiveShadow = true; mesh.visible = false;
    scene.add(mesh);
    lv.mesh = mesh; lv.b = null;
    boh.levels[k] = lv;
  }
  // the vault door (round, swings open) + the delivery barrier arm
  const vb = new GeoBuilder();
  vb.cyl(0, 0, 0, 2.4, 0.7, 24, 0x9aa0a6, F.METAL, 'z'); vb.cyl(0, 0, 0.7, 0.8, 0.3, 12, 0x5a5f66, F.METAL, 'z');
  for (let i = 0; i < 6; i++) { vb.rotZ(i * Math.PI / 3); vb.box(1.2, -0.1, 0.75, 1.4, 0.2, 0.2, 0x5a5f66, F.METAL); vb.pop(); }
  vb.cyl(0, 0, -0.02, 2.5, 0.06, 24, GOLD, F.METAL, 'z');
  const vd = boh.levels.B2.pts.vaultDoor;
  boh.vaultDoor = new THREE.Mesh(vb.build(), MAT.lite);
  boh.vaultDoor.position.set(vd.x, vd.y, vd.z); boh.vaultDoor.visible = false;
  scene.add(boh.vaultDoor);
  boh.vaultCol = G.city.collider(vd.x - 2.7, vd.z - 0.4, vd.x + 2.7, vd.z + 0.4, 5, 'vault', -1);
  const ab = new GeoBuilder();
  for (let i = 0; i < 5; i++) ab.box(0.5 + i * 2, -0.1, 0, 2, 0.2, 0.15, i % 2 ? 0xffffff : 0xd62828);
  const bar = boh.levels.P1.pts.barrier;
  boh.barrier = new THREE.Mesh(ab.build(), MAT.lite);
  boh.barrier.position.set(bar.x, 1.0, bar.z); boh.barrier.rotation.y = -Math.PI / 2; boh.barrier.visible = false;
  scene.add(boh.barrier);
  boh.barrierCol = G.city.collider(bar.x - 0.3, bar.z, bar.x + 0.3, bar.z + 10.2, 1.2, 'wall', -1);
  return boh;
}
export function showLevel(boh, id) {
  for (const k in boh.levels) boh.levels[k].mesh.visible = k === id;
  boh.vaultDoor.visible = id === 'B2';
  boh.barrier.visible = id === 'P1';
}

// shared with the Government Tower (govbh.js)
export { box, wall, solid, sign, lamp, door, camBoxes, shell, rect };
