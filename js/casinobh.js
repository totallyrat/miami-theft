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
import * as FN from './furniture.js';
import * as K from './inkit.js';

export const LEVELS = {
  P1: { id: 'P1', label: 'P1 · Parking', ox: 8600, oz: 0, W: 64, D: 40, H: 4.4, floor: 0x8a8790, ff: F.STONE, wall: 0xd6d0cc, wf: F.STUCCO, ceil: 0x4a4852, camMax: 6.5, mood: { sky: 0xf0e2ea, amb: 1.15, lamp: 0xffeedd, pow: 1.1, tint: [1.02, 0.96, 0.98] } },
  P2: { id: 'P2', label: 'P2 · Deliveries', ox: 8600, oz: 240, W: 64, D: 40, H: 4.4, floor: 0x6d6e72, ff: F.WALK, wall: 0xa9a59c, wf: F.BRICK, ceil: 0x3f4046, camMax: 6.5, mood: { sky: 0xe6eaf0, amb: 1.5, lamp: 0xe8f0ff, pow: 1.4, tint: [0.96, 0.98, 1.02] } },
  B1: { id: 'B1', label: 'B1 · Staff & Security', ox: 8900, oz: 0, W: 60, D: 40, H: 3.6, floor: 0x9a948c, ff: F.STONE, wall: 0xe4dccf, wf: F.STUCCO, ceil: 0xcfcac4, camMax: 3.2, mood: { sky: 0xfff0dc, amb: 1.0, lamp: 0xfff0d8, pow: 0.9, tint: [1.02, 0.98, 0.93] } },
  B2: { id: 'B2', label: 'B2 · Vault', ox: 8900, oz: 240, W: 70, D: 56, H: 6.2, floor: 0x3a3440, ff: F.STONE, wall: 0x8a7a80, wf: F.STUCCO, ceil: 0x2a242e, camMax: 3.6, mood: { sky: 0xf6e2da, amb: 1.3, lamp: 0xffd6a4, pow: 1.5, tint: [1.04, 0.93, 0.88] } },
};
export function levelAt(x, z) {
  for (const k in LEVELS) { const L = LEVELS[k]; if (Math.abs(x - L.ox) < L.W / 2 + 3 && Math.abs(z - L.oz) < L.D / 2 + 3) return L; }
  return null;
}
const YEL = 0xffd23f, PINK = 0xff2fa0, DARK = 0x1c1d21, GOLD = 0xc9a75a, PI = Math.PI;

// local (level) coordinates -> world
const wx = (L, x) => L.ox + x, wz = (L, z) => L.oz + z;
export const toW = (L, x, z) => [L.ox + x, L.oz + z];
const rect = (L, x0, z0, x1, z1) => ({ x0: L.ox + Math.min(x0, x1), x1: L.ox + Math.max(x0, x1), z0: L.oz + Math.min(z0, z1), z1: L.oz + Math.max(z0, z1) });

function box(lv, x0, z0, x1, z1, y0, y1, col, flag = 255, o) { const L = lv.L; lv.b.boxMM(wx(L, Math.min(x0, x1)), y0, wz(L, Math.min(z0, z1)), wx(L, Math.max(x0, x1)), y1, wz(L, Math.max(z0, z1)), col, flag, o); }
function wall(lv, x0, z0, x1, z1, col, h) {
  const L = lv.L;
  box(lv, x0, z0, x1, z1, 0, h || L.H, col || L.wall, L.wf || 255);
  (lv.plan || (lv.plan = [])).push([Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1)]); // (the blueprint in the planning room)
  G.city.collider(wx(L, Math.min(x0, x1)), wz(L, Math.min(z0, z1)), wx(L, Math.max(x0, x1)), wz(L, Math.max(z0, z1)), h || L.H, 'wall', -1);
}
function solid(lv, x0, z0, x1, z1, h, col, flag) { box(lv, x0, z0, x1, z1, 0, h, col, flag); G.city.collider(wx(lv.L, Math.min(x0, x1)), wz(lv.L, Math.min(z0, z1)), wx(lv.L, Math.max(x0, x1)), wz(lv.L, Math.max(z0, z1)), h, 'wall', -1); }
// a wall frame at a level position: x runs along the wall, +z comes out of it towards you ('S','N','E','W' = the way it faces)
const FACE = { S: 0, N: PI, E: PI / 2, W: -PI / 2 };
const on = (lv, x, z, faces, fn) => K.onWall(lv.b, wx(lv.L, x), wz(lv.L, z), FACE[faces], fn);
// a sign: text on a framed plate
function sign(lv, str, x, y, z, faces, w, col = 0xffffff, plate = DARK, h = 0.7) {
  on(lv, x, z, faces, (b) => { FN.rbox(b, -w / 2 - 0.05, y - 0.05, -0.07, w / 2 + 0.05, y + h + 0.05, 0.0, 0.02, K.shade(plate, 0.6), F.METAL); b.boxMM(-w / 2, y, 0, w / 2, y + h, 0.015, plate); K.word(b, str, 0, y + h * 0.3, 0.022, w - 0.3, h * 0.42, col, true); });
}
// little dome cameras on brackets (red light on), drawn where the heist logic expects them
function camBoxes(lv) {
  for (const c of lv.pts.cams || []) FN.at(lv.b, c.x, c.y, c.z, c.yaw, (b) => { b.boxMM(-0.05, 0.1, -0.1, 0.05, 0.16, 0.2, 0x3a3c42, F.METAL); FN.rbox(b, -0.11, -0.12, -0.02, 0.11, 0.1, 0.42, 0.04, 0xeceaea); b.cyl(0, 0, 0.42, 0.075, 0.05, 16, 0x101014, F.METAL, 'z'); b.boxMM(-0.14, 0.1, -0.04, 0.14, 0.13, 0.5, 0xd8d6d4); b.boxMM(0.07, 0.05, 0.42, 0.1, 0.08, 0.425, 0xff2020, F.EMIT); });
}
function lamp(lv, x, z) {
  const L = lv.L, c = L.lc || 0xfff2dc;
  if (L.lamp === 'tube') K.tube(lv.b, wx(L, x), L.H, wz(L, z), 2.6, 'x', c); else K.troffer(lv.b, wx(L, x), L.H, wz(L, z), 1.8, 0.45, c);
  lv.lights.push(wx(L, x), L.H - 0.5, wz(L, z));
}
function shell(lv) {
  const L = lv.L, hw = L.W / 2, hd = L.D / 2;
  box(lv, -hw, -hd, hw, hd, 0, 0.02, L.floor, L.ff || 255);
  box(lv, -hw, -hd, hw, hd, L.H, L.H + 0.3, L.ceil || 0x5a5d62, L.cf || 255, { top: false, bottom: true });
  wall(lv, -hw - 0.4, -hd - 0.4, hw + 0.4, -hd); wall(lv, -hw - 0.4, hd, hw + 0.4, hd + 0.4);
  wall(lv, -hw - 0.4, -hd, -hw, hd); wall(lv, hw, -hd, hw + 0.4, hd);
}
// a door in a wall, for stairwells: frame, kick plate, window, a lit sign over it; faces = the side you approach from
function door(lv, x, z, faces, label, col = 0x6a7078) {
  on(lv, x, z, faces, (b) => { K.doorSet(b, { w: 1.5, h: 2.25, col, n: 2, win: 1, push: 1 }); b.boxMM(-0.9, 2.38, 0, 0.9, 2.41, 0.14, YEL, F.EMIT); const w = Math.max(2.2, label.length * 0.17); FN.rbox(b, -w / 2, 2.52, 0, w / 2, 2.94, 0.1, 0.02, 0x12351f, F.METAL); b.boxMM(-w / 2 + 0.03, 2.55, 0.1, w / 2 - 0.03, 2.91, 0.104, 0x1c6a38); K.word(b, label, 0, 2.66, 0.11, w - 0.24, 0.17, 0xffffff); });
}
// a colour band round the foot of the outer walls, with a thin trim line on top
function dado(lv, h, col, line, emit) {
  const L = lv.L, hw = L.W / 2, hd = L.D / 2;
  for (const s of [-1, 1]) { const a = s * hd, c = a - s * 0.02, e = s * hw, f = e - s * 0.02; box(lv, -hw, a, hw, c, 0, h, col); box(lv, e, -hd, f, hd, 0, h, col); box(lv, -hw, a, hw, a - s * 0.03, h, h + 0.07, line, emit ? F.EMIT : 255); box(lv, e, -hd, e - s * 0.03, hd, h, h + 0.07, line, emit ? F.EMIT : 255); }
}

// ---------------------------------------------------------------- P1: the public garage
function buildP1(lv) {
  const L = lv.L, P = lv.pts;
  shell(lv); dado(lv, 1.05, 0x7a3a5e, PINK, true);
  for (const x of [-20, -10, 0, 10, 20]) for (const z of [-7, 7]) G.city.collider(wx(L, x - 0.45), wz(L, z - 0.45), wx(L, x + 0.45), wz(L, z + 0.45), L.H, 'wall', -1);
  // the elevator lobby: a glass box with a warm ceiling
  for (const s of [-1, 1]) G.city.collider(wx(L, s * 3.6 - 0.08), wz(L, -20), wx(L, s * 3.6 + 0.08), wz(L, -15.4), 3, 'wall', -1);
  K.inLevel(lv, (b) => {
    [-20, -10, 0, 10, 20].forEach((x, i) => [-7, 7].forEach((z, j) => K.wallColumn(b, x, z, L.H, 0.9, j ? 0x3f8f9a : PINK, 'ABCDE'[i] + (j + 1))));
    // the driving lane: darker, a pink line each side, arrows, a crossing to the elevator
    K.floor(b, -26, -5.4, 26, 5.4, 0.024, 0x4a4852, F.ASPH); for (const z of [-5.4, 5.3]) K.floor(b, -26, z, 26, z + 0.1, 0.03, PINK);
    for (let x = -22; x <= 22; x += 11) for (const s of [-1, 1]) { const y = 0.032, z = s * 2.7, d = s; b.boxMM(x - 1.2, 0.024, z - 0.09, x + 0.7, y, z + 0.09, 0xf2f2f2); const A = [x + (d > 0 ? 1.7 : -1.7), y, z], B = [x + (d > 0 ? 0.7 : -0.7), y, z - 0.42], C = [x + (d > 0 ? 0.7 : -0.7), y, z + 0.42]; if (d > 0) b.tri(A, B, C, 0xf2f2f2); else b.tri(A, C, B, 0xf2f2f2); }
    for (let k = 0; k < 6; k++) K.floor(b, -2.7 + k * 0.95, -13.2, -2.2 + k * 0.95, -8.4, 0.03, 0xf2f2f2);
    // bays: numbers, wheel stops, chargers for the electric ones
    let n = 1;
    for (const zs of [-1, 1]) for (let x = -28; x <= 27.9; x += 2.8) { if (zs < 0 && Math.abs(x) < 5) continue; b.boxMM(x - 0.05, 0.024, zs < 0 ? -19.6 : 13, x + 0.05, 0.034, zs < 0 ? -13 : 19.6, 0xf2f2f2); if (x + 2.8 > 28.1 || (zs < 0 && x > -8.4 && x < 5)) continue; const cx = x + 1.4; FN.rbox(b, cx - 0.8, 0.02, zs * 18.9 - 0.1, cx + 0.8, 0.15, zs * 18.9 + 0.1, 0.03, YEL, F.RUBBER); K.onWall(b, cx, zs * 20, zs < 0 ? 0 : PI, () => K.word(b, String(n).padStart(3, '0'), 0, 1.5, 0.04, 1.2, 0.36, 0x3a3440, false, 1)); n++; }
    for (const x of [14, 16.8, 19.6, 22.4]) { K.floor(b, x + 0.06, 13, x + 2.74, 18.6, 0.028, 0x1f7a5a); FN.at(b, x + 1.4, 0, 19.6, PI, () => { FN.rbox(b, -0.22, 0, -0.14, 0.22, 1.65, 0.14, 0.05, 0xf4f1ea); b.boxMM(-0.15, 1.1, 0.14, 0.15, 1.45, 0.146, 0x3dff8b, F.EMIT); b.cyl(0.26, 0.5, 0.05, 0.03, 0.6, 8, 0x1a1a1e, F.RUBBER); K.word(b, 'EV', 0, 0.75, 0.147, 0.3, 0.16, 0x1f7a5a, false, 1); }); }
    for (const [x, z, c] of [[-26.6, -16.4, 0xb9b2c4], [-23.8, 16.4, 0xd86a94], [26.6, -16.4, 0x8a92a4]]) K.coverCar(b, x, z, z > 0 ? PI : 0, c);
    // ramps: street (west), deliveries (east)
    for (let k = 0; k < 12; k++) { b.boxMM(-32 + k * 0.46, 0, -5, -31.54 + k * 0.46, 0.62 - k * 0.05, 5, 0x6a6c70, F.WALK); } for (const z of [-5.2, 5]) b.boxMM(-32, 0, z, -26.4, 0.8, z + 0.2, 0xf2b51d);
    K.floor(b, 26.2, -5, 32, 5, 0.03, 0x3a3c40, F.WALK); K.hazard(b, 25.4, -5, 26, 5, 0.034); K.onWall(b, 32, 0, -PI / 2, () => { K.rollerDoor(b, 9, 3.4, 0x8a8f9a); K.plate(b, 'P2 · STAFF AND DELIVERIES', 3.86, 7, 0.44, 0xffffff, 0xa3202f); });
    K.onWall(b, -32, 0, PI / 2, () => { b.boxMM(-4.9, 0, 0, 4.9, 3.7, 0.05, 0x141418); for (const s of [-1, 1]) b.boxMM(s * 5 - 0.15, 0, 0, s * 5 + 0.15, 3.9, 0.3, 0xf2b51d); b.boxMM(-5.15, 3.7, 0, 5.15, 4.2, 0.3, 0x1d4fb8); K.word(b, 'STREET EXIT', 0, 3.82, 0.31, 5, 0.26, 0xffffff); b.quad([-4.8, 3.6, 0.06], [-4.8, 0.7, 0.06], [4.8, 0.7, 0.06], [4.8, 3.6, 0.06], 0x2a2432); });
    // overhead: signs, ducts, sprinkler pipes, light rows
    for (const [x, s, c] of [[-14, 'EXIT', 0x1d4fb8], [14, 'STAFF ONLY', 0xa3202f]]) { b.boxMM(x - 1.6, 3.35, -0.05, x + 1.6, 3.85, 0.05, c, F.METAL, { bottom: true }); for (const a of [0, PI]) FN.at(b, x, 0, 0, a, () => K.word(b, s, 0, 3.5, 0.056, 2.8, 0.22, 0xffffff)); for (const q of [-1.2, 1.2]) b.boxMM(x + q - 0.01, 3.85, -0.01, x + q + 0.01, 4.4, 0.01, 0x3a3c42); }
    K.duct(b, 'x', -30, 30, 3.75, -10.4, 0.9, 0.42); K.pipe(b, 'x', -31, 31, 4.1, 10.2, 0.07, 0xc4232b); K.pipe(b, 'x', -31, 31, 4.05, 9.8, 0.05); K.tray(b, 'x', -31, 31, 4.1, 5.9); K.beams(b, -32, -20, 32, 20, L.H, 8, 'z', 0x5a5862, 0.32, 0.4);
    // the lobby itself
    b.boxMM(-3.6, 3, -20, 3.6, 3.25, -15.4, 0x2a2430, F.METAL, { bottom: true }); b.boxMM(-3.3, 2.96, -19.6, 3.3, 3.0, -15.7, 0xffdcae, F.EMIT, { bottom: true }); K.floor(b, -3.5, -20, 3.5, -15.4, 0.034, 0xe9ddd4, F.STONE); K.border(b, -3.5, -20, 3.5, -15.4, 0.16, GOLD, F.METAL, 0.04);
    for (const s of [-1, 1]) { K.glass(b, s * 3.6 - 0.03, 0.1, -20, s * 3.6 + 0.03, 3, -15.4); for (const z of [-19.9, -17.7, -15.5]) b.boxMM(s * 3.6 - 0.06, 0, z - 0.05, s * 3.6 + 0.06, 3, z + 0.05, 0x2a2430, F.METAL); b.boxMM(s * 3.6 - 0.06, 0, -20, s * 3.6 + 0.06, 0.12, -15.4, 0x2a2430, F.METAL); FN.plant(b, s * 3.0, 0.03, -16.1, { kind: 2, h: 1.9 }); }
    K.onWall(b, 0, -20, 0, () => { b.boxMM(-3.5, 0, 0, 3.5, 3, 0.03, 0x5a2b45, F.STONE); K.elevator(b, { w: 2.2, h: 2.35, at: 'P1' }); }); K.onWall(b, 0, -15.4, 0, () => { K.word(b, 'CASINO', 0, 3.42, 0.1, 4, 0.62, 0xff8ac4, true, 1); });
    K.onWall(b, 9.8, 20, PI, () => { K.flamingo(b, -3.2, 1.35, 0.05, 1.5); K.word(b, 'FLAMINGO PARKING', 1.1, 2.0, 0.05, 6.4, 0.7, 0xff8ac4, true, 1); });
    FN.at(b, -12, 0, 19.55, PI, () => { FN.rbox(b, -0.45, 0, -0.35, 0.45, 1.95, 0.35, 0.06, 0x2a2430, F.METAL); b.boxMM(-0.3, 1.1, 0.35, 0.3, 1.6, 0.356, 0x29b0d8, F.EMIT); K.word(b, 'PAY HERE', 0, 1.72, 0.357, 0.7, 0.12, 0xffffff); }); for (const x of [-15, 2]) K.onWall(b, x, 20, PI, () => K.extinguisher(b, 0));
  });
  for (let x = -24; x <= 24; x += 12) for (const z of [-12, 0, 12]) { K.tube(lv.b, wx(L, x), L.H, wz(L, z), 3.4, 'x', 0xfff2e6); lv.lights.push(wx(L, x), L.H - 0.6, wz(L, z)); }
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
  const L = lv.L, P = lv.pts, col = (x0, z0, x1, z1, h) => G.city.collider(wx(L, Math.min(x0, x1)), wz(L, Math.min(z0, z1)), wx(L, Math.max(x0, x1)), wz(L, Math.max(z0, z1)), h, 'wall', -1);
  shell(lv); dado(lv, 1.2, 0x3f4a56, YEL);
  for (const x of [-4, 8, 20]) for (const z of [-7, 7]) col(x - 0.45, z - 0.45, x + 0.45, z + 0.45, L.H);
  const bay = [-16, 5, -6, 15];
  // the staff area (north-west) behind checkpoint A
  wall(lv, -32, -8.2, -16, -7.8); wall(lv, -16.2, -20, -15.8, -14); wall(lv, -16.2, -10, -15.8, -8.2);
  for (const [x0, z0, x1, z1, h] of [[-14.5, -19.6, -11.5, -16.6, 2.8], [-29, 17.4, -20.4, 19.8, 1.4], [5, 17.4, 14.6, 19.8, 1.6], [16.4, 13.6, 18.4, 17.2, 2], [23, 16.8, 31.6, 19.8, 1.6]]) col(x0, z0, x1, z1, h);
  K.inLevel(lv, (b) => {
    for (const x of [-4, 8, 20]) for (const z of [-7, 7]) K.wallColumn(b, x, z, L.H, 0.9, YEL);
    K.floor(b, -15, -4.6, 26, 3.6, 0.024, 0x4c4d52, F.ASPH); for (const z of [-4.6, 3.5]) K.floor(b, -15, z, 26, z + 0.1, 0.03, YEL);
    for (let k = 0; k < 12; k++) b.boxMM(26.5 + k * 0.46, 0, -5, 26.96 + k * 0.46, 0.05 + k * 0.05, 5, 0x6a6c70, F.WALK); K.onWall(b, 32, 0, -PI / 2, () => { b.boxMM(-4.9, 0.6, 0, 4.9, 3.7, 0.05, 0x141418); for (const s of [-1, 1]) b.boxMM(s * 5 - 0.15, 0, 0, s * 5 + 0.15, 3.9, 0.3, YEL); K.plate(b, 'RAMP UP · P1 · EXIT', 3.8, 7, 0.44, 0xffffff, 0x1d4fb8); });
    // the delivery bay: a painted box with a lit edge, dock doors behind it
    K.floor(b, bay[0], bay[1], bay[2], bay[3], 0.028, 0x5a5644, F.WALK); K.border(b, bay[0], bay[1], bay[2], bay[3], 0.22, YEL, 255, 0.036); for (let k = 0; k < 7; k++) { const x = bay[0] + 0.6 + k * 1.35; b.quad([x + 0.6, 0.034, bay[1] + 0.3], [x, 0.034, bay[1] + 0.3], [x + 0, 0.034, bay[1] + 0.3], [x + 0.6, 0.034, bay[1] + 0.3], YEL); }
    b.push(new THREE.Matrix4().makeTranslation(-11, 0.04, 10.6).multiply(new THREE.Matrix4().makeRotationX(-PI / 2))); K.word(b, 'DELIVERIES', 0, 0, 0, 8.4, 1.1, YEL, false, 1); K.word(b, 'KEEP CLEAR', 0, -1.5, 0, 5, 0.6, 0xf2f2f2, false, 1); b.pop();
    for (const [x, n] of [[-24.8, '1'], [-11, '2'], [1.6, '3'], [27, '4']]) K.onWall(b, x, 20, PI, () => { K.rollerDoor(b, 4.4, 3.3, n === '2' ? 0xc9ced4 : 0x9aa0a8, n); for (const s of [-1, 1]) { FN.rbox(b, s * 2.55 - 0.16, 0.25, 0, s * 2.55 + 0.16, 0.95, 0.3, 0.04, 0x17171b, F.RUBBER); b.cyl(s * 2.55, 3.5, 0.1, 0.09, 0.12, 12, n === '2' ? 0x3dff8b : 0xff3a3a, F.EMIT, 'z'); } });
    // freight: pallets, a forklift, slot machines still in their wrapping, chip crates
    K.pallet(b, -28, 18.6, 0.05, 0); K.pallet(b, -26.2, 18.5, -0.06, 1); K.pallet(b, -22.6, 18.6, 0.03, 2); K.pallet(b, -21.1, 18.5, 0.1, 3); K.pallet(b, 6.2, 18.6, 0, 1); K.pallet(b, 8, 18.5, 0.08, 0); for (let i = 0; i < 4; i++) FN.at(b, 10 + i * 1.25, 0, 18.9, PI, () => { b.boxMM(-0.5, 0, -0.45, 0.5, 0.14, 0.45, 0x8a6a48, F.WOOD); FN.rbox(b, -0.38, 0.14, -0.36, 0.38, 1.0, 0.32, 0.04, [0x8a2a5a, 0x2a5a8a][i % 2], F.METAL); FN.rbox(b, -0.38, 1.0, -0.36, 0.38, 1.85, 0.1, 0.04, 0x24222c, F.METAL); b.boxMM(-0.3, 1.12, 0.1, 0.3, 1.6, 0.106, [0xff8ac4, 0x5fd0ff, 0xffd27a, 0x7ae0a0][i], F.EMIT); });
    K.forklift(b, 17.4, 15.2, 0.4); K.pallet(b, 24.2, 18.4, 0, 0); K.crate(b, 29.6, 0, 18.6, 0.1, 1.4, 0.8, 1, 0x7a3a4e); K.crate(b, 29.7, 0.82, 18.6, -0.1, 1.1, 0.6, 0.8, 0x7a3a4e); K.laundryCart(b, -18.4, 16.6, 0.4);
    // checkpoint A: the arch, a glass booth with screens, the pad you stand on
    K.scanArch(b, -16, -12, PI / 2, 3.6, 2.5); K.floor(b, -15.4, -13.6, -12.2, -10.4, 0.03, 0x3a3440, F.RUBBER); K.border(b, -15.4, -13.6, -12.2, -10.4, 0.12, YEL, F.EMIT, 0.04); for (const s of [-0.5, 0.5]) FN.rbox(b, -13.9, 0.03, -12 + s - 0.12, -13.5, 0.045, -12 + s + 0.12, 0.05, YEL);
    FN.rbox(b, -14.5, 0, -19.6, -11.5, 1.05, -16.6, 0.05, 0x3f4a56, F.METAL); b.boxMM(-14.55, 1.05, -19.65, -11.45, 1.12, -16.55, 0xc3c8ce, F.METAL); K.glass(b, -14.5, 1.12, -16.62, -11.5, 2.6, -16.58); K.glass(b, -14.52, 1.12, -19.6, -14.48, 2.6, -16.6); K.glass(b, -11.52, 1.12, -19.6, -11.48, 2.6, -16.6); for (const x of [-14.5, -11.5]) for (const z of [-19.55, -16.6]) b.boxMM(x - 0.05, 1.1, z - 0.05, x + 0.05, 2.6, z + 0.05, 0x2a2c34, F.METAL); FN.rbox(b, -14.7, 2.6, -19.8, -11.3, 2.82, -16.4, 0.04, 0x2a2c34, F.METAL); b.boxMM(-14.3, 2.58, -19.4, -11.7, 2.6, -16.8, 0xdff0ff, F.EMIT, { bottom: true }); for (const x of [-13.7, -12.4]) FN.at(b, x, 1.12, -17.4, PI, () => K.monitor(b, 0, 0.12, 0, 0.6, 0.36, 3 + x)); K.onWall(b, -13, -16.4, 0, () => K.plate(b, 'SHOW YOUR ID', 2.86, 3.2, 0.42, 0xffffff, 0x1d2a44));
    // beyond it: staff notices, time clock, lockers
    K.onWall(b, -24, -20, 0, () => { K.noticeBoard(b, 2.4); K.clock(b, 2, 2.4, 0.22); K.panelBox(b, 3, 1.2); K.extinguisher(b, -2.2); }); K.onWall(b, -24, -8.2, PI, () => { K.lockers(b, 10, 0x3f6a7a, 1.95, true); }); K.floor(b, -31.8, -19.8, -16.4, -8.4, 0.024, 0x8a8f8a, F.STONE);
    K.duct(b, 'x', -30, 30, 3.6, -10.4, 1.1, 0.5); K.pipe(b, 'x', -31, 31, 4.05, 11.4, 0.09, 0xc4232b); K.pipe(b, 'x', -31, 31, 3.95, 12, 0.06, 0x4a8a5a); K.pipe(b, 'z', -19, 19, 3.9, 30.6, 0.1); K.tray(b, 'x', -15, 31, 4.0, -5.6); K.beams(b, -32, -20, 32, 20, L.H, 8, 'z', 0x55565e, 0.34, 0.4);
    K.onWall(b, 6, -20, 0, () => { K.panelBox(b, -6, 1.1, 0.9, 1.3); K.panelBox(b, -4.8, 1.1, 0.9, 1.3); K.ventGrate(b, 2, 2.9, 1.8, 0.8); K.word(b, 'P2', 8, 1.5, 0.02, 3, 1.6, YEL, false, 1); });
  });
  door(lv, -31.95, -14, 'E', 'STAIRS · B1');
  for (const [x, z] of [[-24, -14], [-8, -10], [-8, 6], [8, 0], [8, 12], [20, -12], [20, 12]]) { K.tube(lv.b, wx(L, x), L.H, wz(L, z), 3, 'x', 0xeaf2ff); lv.lights.push(wx(L, x), L.H - 0.6, wz(L, z)); }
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
  const L = lv.L, P = lv.pts, col = (x0, z0, x1, z1, h) => G.city.collider(wx(L, Math.min(x0, x1)), wz(L, Math.min(z0, z1)), wx(L, Math.max(x0, x1)), wz(L, Math.max(z0, z1)), h, 'wall', -1);
  shell(lv); dado(lv, 1.15, 0x7a4a5e, GOLD);
  // the north corridor (z -20..-12) with doors into the dressing room and the security office
  wall(lv, -30, -12.2, -19.5, -11.8); wall(lv, -16.5, -12.2, 2.5, -11.8); wall(lv, 5.5, -12.2, 16, -11.8);
  wall(lv, -10.2, -11.8, -9.8, 20); wall(lv, 15.8, -11.8, 16.2, 20);
  for (const [x0, x1] of [[-19.5, -16.5], [2.5, 5.5]]) box(lv, x0, -12.2, x1, -11.8, 2.4, L.H, L.wall, L.wf, { bottom: true });
  // checkpoint B: turnstiles across the corridor + an ID desk
  for (const [z0, z1] of [[-20, -18], [-15.5, -12.2]]) col(-4.2, z0, -3.8, z1, 1.1); col(-8, -20, -5.2, -19.1, 1.05);
  for (const [x0, z0, x1, z1, h] of [[-28.4, 1.9, -11.6, 2.7, 2], [-28, 6, -12, 6.6, 0.45], [-29.9, -10.4, -29.3, 0, 2.1], [-6, 14, -2, 16, 0.9], [1, 14, 5, 16, 0.9], [8, 14, 12, 16, 0.9], [14.2, -10.4, 15.8, -5, 1.6], [-9.6, -11.6, -7.4, -9.8, 0.9]]) col(x0, z0, x1, z1, h);
  K.inLevel(lv, (b) => {
    // staff corridor: runner, two-tone walls, posters, laundry
    K.floor(b, -30, -20, 30, -12.2, 0.024, 0xb8aea2, F.STONE); K.floor(b, -29, -17.6, 29.4, -14.6, 0.03, 0x7a2f4e, F.CARPET); for (const z of [-17.6, -14.7]) K.floor(b, -29, z, 29.4, z + 0.1, 0.034, GOLD);
    for (const [a, c] of [[-30, -19.5], [-16.5, 2.5], [5.5, 16]]) { K.onWall(b, (a + c) / 2, -12.2, PI, () => { b.boxMM(-(c - a) / 2, 0, 0, (c - a) / 2, 1.15, 0.02, 0x7a4a5e); b.boxMM(-(c - a) / 2, 1.15, 0, (c - a) / 2, 1.22, 0.03, GOLD); }); }
    K.onWall(b, -18, -12.2, PI, () => { for (const s of [-1, 1]) b.boxMM(s * 1.56 - 0.07, 0, -0.42, s * 1.56 + 0.07, 2.5, 0.05, 0x3a2430, F.WOOD); b.boxMM(-1.63, 2.4, 0, 1.63, 2.52, 0.05, 0x3a2430, F.WOOD); K.plate(b, 'DRESSING ROOM', 2.62, 2.8, 0.42, 0xffffff, 0x3a2430); }); K.onWall(b, 4, -12.2, PI, () => { for (const s of [-1, 1]) b.boxMM(s * 1.56 - 0.07, 0, -0.42, s * 1.56 + 0.07, 2.5, 0.05, 0x24303c, F.METAL); b.boxMM(-1.63, 2.4, 0, 1.63, 2.52, 0.05, 0x24303c, F.METAL); K.plate(b, 'SECURITY', 2.62, 2.4, 0.42, 0xffffff, 0x24303c); });
    K.onWall(b, -16, -20, 0, () => { K.noticeBoard(b, 2.6); K.word(b, 'SMILE, THEY\'RE PAYING', 6.4, 1.7, 0.03, 4.6, 0.34, 0x7a2f4e, false, 1); K.clock(b, 2.2, 2.4, 0.2); }); K.onWall(b, 8, -20, 0, () => { FN.art(b, -3, 1.3, 0.03, 0, 1.5, 1.1, 1); FN.art(b, 0, 1.3, 0.03, 0, 1.5, 1.1, 4); FN.art(b, 3, 1.3, 0.03, 0, 1.5, 1.1, 6); K.extinguisher(b, 6); }); K.laundryCart(b, 21, -18.9, 0.1); K.laundryCart(b, 23, -18.8, -0.2, 0xa8436a); K.onWall(b, -29.95, -16, PI / 2, () => { K.doorSet(b, { w: 1.5, h: 2.25, col: 0x6a7078, win: 1, push: 1 }); K.plate(b, 'P2 · DELIVERIES', 2.5, 2.6, 0.4, 0xffffff, 0x1c6a38); });
    // the check: a long desk, waist-high glass, four turnstiles
    FN.rbox(b, -8, 0, -20, -5.2, 1.0, -19.15, 0.04, 0x4a3038, F.WOOD); FN.rbox(b, -8.1, 1.0, -20, -5.1, 1.06, -19.05, 0.02, 0xe9ddd4, F.STONE); FN.at(b, -7.2, 1.06, -19.5, 0, () => K.monitor(b, 0, 0.1, 0, 0.5, 0.3, 2)); FN.tableLamp(b, -5.6, 1.06, -19.5); K.onWall(b, -6.6, -20, 0, () => K.plate(b, 'ID CHECK · ALL STAFF', 2.35, 3.6, 0.46, 0xffffff, 0x1d2a44));
    for (const [z0, z1] of [[-20, -18], [-15.5, -12.2]]) { b.boxMM(-4.06, 0, z0, -3.94, 0.1, z1, 0x2a2c34, F.METAL); K.glass(b, -4.02, 0.1, z0, -3.98, 1.06, z1); b.boxMM(-4.05, 1.04, z0, -3.95, 1.1, z1, 0xc3c8ce, F.METAL); } for (const z of [-18.1, -15.4]) K.turnstile(b, -4, z, PI / 2); b.boxMM(-4.2, 3.0, -20, -3.8, 3.2, -12.2, 0x2a2c34, F.METAL, { bottom: true }); b.boxMM(-4.05, 2.96, -19, -3.95, 3.0, -13, 0x3dff8b, F.EMIT, { bottom: true });
    K.floor(b, -7.2, -18, -4.5, -15.5, 0.036, 0x3a3440, F.RUBBER); K.border(b, -7.2, -18, -4.5, -15.5, 0.1, YEL, F.EMIT, 0.042);
    // dressing room: lit mirrors, costume rails with feathers, lockers down the middle
    K.checker(b, -30, -11.8, -10.2, 20, 1.2, 0x3a2f3c, 0xe4d8cc, F.STONE, 0.026); FN.at(b, -20, 0, 2.3, 0, () => { K.lockers(b, 20, 0xa8436a, 1.95, true); FN.at(b, 0, 0, -0.02, PI, () => K.lockers(b, 20, 0xa8436a, 1.95, true)); });
    for (const x of [-25, -20, -15]) FN.at(b, x, 0, 6.3, 0, () => { FN.rbox(b, -1.6, 0.4, -0.22, 1.6, 0.48, 0.22, 0.02, 0x9a6a48, F.WOOD); for (const s of [-1.3, 1.3]) b.boxMM(s - 0.04, 0, -0.18, s + 0.04, 0.4, 0.18, 0x2a2a30, F.METAL); });
    K.onWall(b, -30, -5.2, PI / 2, () => { for (let i = 0; i < 4; i++) { const x = -3.9 + i * 2.6; FN.rbox(b, x - 1.1, 0.68, 0.02, x + 1.1, 0.76, 0.55, 0.02, 0xe9ddd4, F.STONE); b.boxMM(x - 0.8, 0.95, 0.02, x + 0.8, 2.05, 0.05, 0x9fb8c8, F.GLASS); for (let k = 0; k < 7; k++) { b.sphere(x - 0.72 + k * 0.24, 2.12, 0.07, 0.045, 0.045, 0.045, 8, 6, 0xffe2b0, F.EMIT); } for (const s of [-1, 1]) for (let k = 0; k < 4; k++) b.sphere(x + s * 0.87, 1.05 + k * 0.28, 0.07, 0.045, 0.045, 0.045, 8, 6, 0xffe2b0, F.EMIT); b.cyl(x - 0.4, 0.76, 0.3, 0.04, 0.14, 8, 0xff5fa2); b.cyl(x - 0.25, 0.76, 0.35, 0.03, 0.1, 8, 0x35c6b4); FN.stool(b, x, 0, 0.95, 0.5, 0xa8436a); } });
    for (const [z, a] of [[10.6, 0], [12.6, 1]]) FN.at(b, -13.4, 0, z, 0, () => { for (const s of [-1.8, 1.8]) { b.cyl(s, 0, 0, 0.03, 1.75, 8, 0xc3c8ce, F.METAL); b.boxMM(s - 0.03, 0.04, -0.3, s + 0.03, 0.08, 0.3, 0xc3c8ce, F.METAL); } b.cyl(-1.8, 1.72, 0, 0.022, 3.6, 8, 0xc3c8ce, F.METAL, 'x'); for (let i = 0; i < 12; i++) { const c = [0xff5fa2, 0xf2c14e, 0x35c6b4, 0xf4f0e6, 0x8a4ac8][(i + a) % 5]; FN.rbox(b, -1.66 + i * 0.29, 0.55 + (i % 3) * 0.12, -0.2, -1.5 + i * 0.29, 1.66, 0.2, 0.05, c, F.CLOTH); if (i % 4 === 1) b.sphere(-1.58 + i * 0.29, 1.98, 0, 0.12, 0.3, 0.26, 8, 6, c, F.LEAF); } });
    K.onWall(b, -20, 20, PI, () => { K.word(b, 'BREAK A LEG', 0, 2.2, 0.04, 6, 0.6, 0xff8ac4, true, 1); FN.at(b, 0, 0, 0.5, 0, () => FN.sofa(b, 0, 0, 0, 0, { w: 2.8, col: 0xa8436a, pillow: 0xf2c14e })); }); FN.rug(b, -20, 0.03, 16.4, 0, 5, 3, 0x7a2f4e, 0xd8a07a);
    // security: a cinema of camera pictures, three desks, a gun cabinet, coffee
    K.floor(b, -9.8, -11.8, 15.8, 20, 0.026, 0x33363e, F.CARPET); K.onWall(b, 3, 20, PI, () => { b.boxMM(-12.6, 0.6, 0, 12.6, 3.3, 0.1, 0x15161b); FN.at(b, 0, 0, 0.1, 0, () => K.videoWall(b, 12, 3, 1.9, 0.72, 0.85)); }); b.boxMM(-9.6, 0, 17.2, 15.6, 0.16, 17.3, 0x29b0d8, F.EMIT);
    [-4, 3, 10].forEach((x, i) => { K.desk(b, x, 15, 0, { w: 3.6, screens: 4, col: 0x3a3440, seed: i * 3 }); FN.officeChair(b, x - 0.7, 0, 13.8, 0.2 * (i - 1)); if (i !== 1) FN.officeChair(b, x + 0.9, 0, 13.7, -0.3); });
    K.onWall(b, 15.8, -7.7, -PI / 2, () => { FN.rbox(b, -2.6, 0, 0, 2.6, 0.85, 0.5, 0.03, 0x33363e, F.METAL); K.gunWall(b, 4.6, 1.0); K.plate(b, 'ARMOURY', 2.4, 2.4, 0.4, 0xffffff, 0xa3202f); }); K.onWall(b, 15.8, 2, -PI / 2, () => { K.noticeBoard(b, 3, 1, 1.4); K.panelBox(b, 3, 1.1); }); FN.at(b, -8.5, 0, -11.3, 0, () => { FN.rbox(b, -1, 0, -0.4, 1, 0.88, 0.3, 0.02, 0x4a3038, F.WOOD); FN.rbox(b, -0.7, 0.88, -0.3, -0.2, 1.32, 0.1, 0.04, 0xa3202f, F.METAL); for (let k = 0; k < 4; k++) b.cyl(0.1 + k * 0.16, 0.88, -0.1, 0.045, 0.1, 10, 0xf4f0e6); }); FN.table(b, 3, 0, 1, 0, { round: true, w: 2.2 }); for (let k = 0; k < 5; k++) { const a = k / 5 * PI * 2; FN.officeChair(b, 3 + Math.sin(a) * 1.7, 0, 1 + Math.cos(a) * 1.7, a + PI); }
    for (const x of [-6, 0, 6, 12]) for (const z of [-7, 7]) b.boxMM(x - 1.5, 3.3, z - 0.04, x + 1.5, 3.36, z + 0.04, 0x9fd0ff, F.EMIT, { bottom: true });
    // the last hall: harder, colder, a red line on the floor to the stairs down
    K.floor(b, 16.2, -12, 30, 20, 0.026, 0x6d6e76, F.STONE); K.floor(b, 22.9, -14, 23.1, 16.1, 0.032, 0xa3202f); K.floor(b, 23, 15.9, 29, 16.1, 0.032, 0xa3202f); K.onWall(b, 23, -11.9, 0, () => { b.boxMM(-6.8, 3.0, 0, 6.8, 3.5, 0.06, 0x2a2c34, F.METAL, { bottom: true }); K.word(b, 'AUTHORISED PERSONNEL ONLY', 0, 3.14, 0.07, 8, 0.24, 0xff8a7a); }); for (const z of [-6, 0, 6, 12]) for (const [x, a] of [[16.2, PI / 2], [30, -PI / 2]]) if (!(x === 30 && z === 12)) K.onWall(b, x, z, a, () => { b.boxMM(-0.3, 0, 0, 0.3, L.H, 0.22, 0x9a948c, F.STUCCO); b.boxMM(-0.04, 0.6, 0.22, 0.04, 3.0, 0.24, 0xffc890, F.EMIT); });
    K.pipe(b, 'z', -11, 19.6, 3.2, 29.4, 0.09); K.tray(b, 'z', -11, 19.6, 3.3, 17);
    K.gridCeil(b, -30, -20, 30, -12.2, L.H, 1.2, 0xb0aaa4); K.gridCeil(b, -30, -11.8, 30, 20, L.H, 1.2, 0xb0aaa4);
  });
  door(lv, -29.95, 14, 'E', 'CASINO FLOOR', 0xb0101f); door(lv, 29.95, 16, 'W', 'VAULT · B2', 0x4a4f56);
  for (const [x, z] of [[-24, -16], [-12, -16], [0, -16], [12, -16], [24, -16], [23, -4], [23, 8], [-20, 4], [-20, 14], [3, 4], [3, 14]]) lamp(lv, x, z);
  P.fromP2 = { x: wx(L, -27.5), z: wz(L, -16), yaw: Math.PI / 2 };
  P.fromB2 = { x: wx(L, 28.3), z: wz(L, 16), yaw: -Math.PI / 2 };
  P.fromFloor = { x: wx(L, -28.3), z: wz(L, 14), yaw: Math.PI / 2 };
  P.upStairs = toW(L, -29.2, -16);
  P.downStairs = toW(L, 29.2, 16);
  P.staffDoor = toW(L, -29.2, 14);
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
  const L = lv.L, P = lv.pts, col = (x0, z0, x1, z1, h) => G.city.collider(wx(L, Math.min(x0, x1)), wz(L, Math.min(z0, z1)), wx(L, Math.max(x0, x1)), wz(L, Math.max(z0, z1)), h, 'wall', -1);
  shell(lv);
  // the entry corridor (south) with checkpoint C; the antechamber; the vault
  wall(lv, -35, 17.8, -8, 18.2); wall(lv, 8, 17.8, 35, 18.2); wall(lv, 19.8, 18.2, 20.2, 21.5); wall(lv, 19.8, 24.5, 20.2, 28); box(lv, 19.8, 21.5, 20.2, 24.5, 2.8, L.H, L.wall, L.wf, { bottom: true });
  wall(lv, -20.2, -6, -19.8, 17.8); wall(lv, 19.8, -6, 20.2, 17.8); wall(lv, -20, -6.4, -2.6, -5.6); wall(lv, 2.6, -6.4, 20, -5.6); box(lv, -2.6, -6.4, 2.6, -5.6, 4.9, L.H, L.wall, L.wf, { bottom: true });
  wall(lv, -14.2, -28, -13.8, -6.4); wall(lv, 13.8, -28, 14.2, -6.4);
  col(23.5, 26.6, 27, 27.6, 1.05); for (const s of [-1, 1]) { col(s * 7.5 - 0.5, -5.6, s * 7.5 + 0.5, -4.8, 1.2); for (const z of [-3.6, 4.2, 15.6]) col(s * 18.6 - 0.6, z - 0.6, s * 18.6 + 0.6, z + 0.6, L.H); }
  for (const [k, x, z] of LOOT) { if (k === 'cash') col(x - 1, z - 1.6, x + 1, z + 1.6, 0.35); else if (k === 'gold') col(x - 1.4, z - 1, x + 1.4, z + 1, 0.85); else col(x - 1, z - 0.6, x + 1, z + 0.6, 1.0); }
  K.inLevel(lv, (b) => {
    const MAR = 0xe9ddd4, PLUM = 0x5a2b45, H = L.H;
    // corridor: plum panels, brass, a runner
    K.floor(b, -35, 18.2, 35, 28, 0.024, 0x6a5a66, F.STONE); K.floor(b, -34, 21.8, 34, 24.2, 0.03, 0x7a2f4e, F.CARPET); for (const z of [21.8, 24.1]) K.floor(b, -34, z, 34, z + 0.1, 0.034, GOLD);
    for (const [c, w] of [[-21.5, 26], [21.5, 26]]) K.onWall(b, c, 18.2, 0, () => K.wainscot(b, w, 1.5, 0x6a3a44, GOLD)); K.onWall(b, 0, 28, PI, () => { K.wainscot(b, 69, 1.5, 0x6a3a44, GOLD); for (let k = 0; k < 6; k++) FN.art(b, -30 + k * 11.4, 1.9, 0.05, 0, 2.2, 1.5, k); }); for (let x = -30; x <= 34; x += 8) { if (Math.abs(x - 20) < 2) continue; b.boxMM(x - 0.2, 0, 27.7, x + 0.2, H, 28, 0x4a3038, F.WOOD); FN.at(b, x, 0, 27.7, PI, () => { b.boxMM(-0.09, 2.2, 0, 0.09, 2.75, 0.14, GOLD, F.METAL); b.boxMM(-0.06, 2.75, 0.02, 0.06, 2.95, 0.12, 0xffd6a0, F.EMIT); }); }
    b.boxMM(-35, H - 0.5, 18.2, 35, H, 18.5, 0x3a2f38, 255, { bottom: true }); b.boxMM(-34.8, H - 0.52, 18.55, 34.8, H - 0.46, 18.62, 0xffcf9a, F.EMIT, { bottom: true });
    // checkpoint C
    K.scanArch(b, 20, 23, PI / 2, 2.7, 2.45); K.floor(b, 20.6, 21.5, 23.6, 24.5, 0.036, 0x2a242e, F.RUBBER); K.border(b, 20.6, 21.5, 23.6, 24.5, 0.1, YEL, F.EMIT, 0.042); FN.rbox(b, 23.5, 0, 26.65, 27, 1.0, 27.55, 0.05, 0x4a3038, F.WOOD); FN.rbox(b, 23.4, 1.0, 26.55, 27.1, 1.06, 27.65, 0.02, MAR, F.STONE); FN.at(b, 24.4, 1.06, 27.1, PI, () => K.monitor(b, 0, 0.1, 0, 0.55, 0.34, 7)); FN.tableLamp(b, 26.4, 1.06, 27.1); K.onWall(b, 25, 28, PI, () => K.plate(b, 'VAULT ACCESS · CHECK IN', 2.7, 4.2, 0.5, 0xffffff, 0x1d2a44)); K.onWall(b, 30, 28, PI, () => K.gunWall(b, 2.4, 1.0));
    // the antechamber: inlaid marble, fat columns, coffers, a fan of brass in front of the door
    K.checker(b, -19.8, -5.6, 19.8, 17.8, 1.8, MAR, 0xcdbcae, F.STONE, 0.026); K.border(b, -19.8, -5.6, 19.8, 17.8, 0.9, 0x3a2f38, F.STONE, 0.032); K.border(b, -18.7, -4.5, 18.7, 16.7, 0.12, GOLD, F.METAL, 0.036);
    for (const [r, c] of [[4.4, 0x3a2f38], [4.2, MAR], [3.6, GOLD], [3.45, PLUM], [1.6, GOLD], [1.5, MAR]]) K.disc(b, 0, 0.034 + (4.4 - r) * 0.0018, 6, r, c, r === 3.6 || r === 1.6 ? F.METAL : F.STONE, 48); for (let k = 0; k < 16; k++) { b.push(new THREE.Matrix4().makeTranslation(0, 0.042, 6).multiply(new THREE.Matrix4().makeRotationY(k / 16 * PI * 2))); b.tri([0, 0, 3.3], [0.28, 0, 1.7], [-0.28, 0, 1.7], GOLD, F.METAL); b.pop(); }
    for (const s of [-1, 1]) for (const z of [-3.6, 4.2, 15.6]) K.column(b, s * 18.6, z, H, 0.46, MAR); K.coffers(b, -19.8, -5.6, 19.8, 17.8, H, 6, 4, 0x4a3a44, 0xffc890);
    for (const s of [-1, 1]) { K.onWall(b, s * 19.8, 6, -s * PI / 2, () => { K.wainscot(b, 23.4, 1.3, 0x6a3a44, GOLD); for (const x of [-6, 6]) { b.boxMM(x - 2.4, 1.6, 0, x + 2.4, 4.6, 0.06, GOLD, F.METAL); b.boxMM(x - 2.3, 1.7, 0.06, x + 2.3, 4.5, 0.08, PLUM, F.CLOTH); K.flamingo(b, x, 2.2, 0.1, 1.7); } }); K.onWall(b, s * 11.3, -5.6, 0, () => { b.boxMM(-8.5, 0, 0, 8.5, 4.9, 0.05, 0x3a2f38, F.STONE); for (let k = 0; k < 9; k++) b.boxMM(-8.4 + k * 2.1, 0, 0.05, -8.32 + k * 2.1, 4.9, 0.08, GOLD, F.METAL); }); }
    for (const s of [-1, 1]) for (const z of [16.2, 17.2]) { FN.rbox(b, s * 7.85 - 0.12, 0, z - 0.12, s * 7.85 + 0.12, 2.2, z + 0.12, 0.03, 0x24202a, F.METAL); for (const y of [0.35, 0.85, 1.35, 1.85]) b.boxMM(s * 7.72 - 0.03, y - 0.03, z - 0.05, s * 7.72 + 0.03, y + 0.06, z + 0.05, 0xff5a5a, F.EMIT); } K.hazard(b, -7.7, 15.9, 7.7, 16.05, 0.05); K.hazard(b, -7.7, 17.55, 7.7, 17.7, 0.05);
    K.rope(b, [[-5.2, 9.4], [-5.2, 6.6], [-5.2, 3.8]]); K.rope(b, [[5.2, 9.4], [5.2, 6.6], [5.2, 3.8]]);
    // the mouth of the vault: a steel collar of bolts, a halo of light, the name above
    b.push(new THREE.Matrix4().makeTranslation(0, 2.45, -5.6)); for (let k = 0; k < 48; k++) { const a0 = k / 48 * PI * 2, a1 = (k + 1) / 48 * PI * 2, p = (a, r, z) => [Math.cos(a) * r, Math.sin(a) * r, z]; b.quad(p(a0, 3.0, 0.12), p(a0, 3.35, 0.12), p(a1, 3.35, 0.12), p(a1, 3.0, 0.12), GOLD, F.METAL); b.quad(p(a0, 2.6, 0.2), p(a0, 3.0, 0.2), p(a1, 3.0, 0.2), p(a1, 2.6, 0.2), 0x8a9098, F.METAL); b.quad(p(a0, 3.35, 0.06), p(a0, 3.42, 0.06), p(a1, 3.42, 0.06), p(a1, 3.35, 0.06), 0xffcf9a, F.EMIT); b.quad(p(a0, 3.35, 0.12), p(a0, 3.35, 0), p(a1, 3.35, 0), p(a1, 3.35, 0.12), GOLD, F.METAL); if (k % 3 === 0) { b.push(new THREE.Matrix4().makeRotationZ(a0)); b.cyl(2.82, 0, 0.2, 0.08, 0.07, 12, 0xc3c8ce, F.METAL, 'z'); b.pop(); } } b.pop();
    K.onWall(b, 0, -5.5, 0, () => { FN.rbox(b, -3.2, 5.62, 0, 3.2, 6.12, 0.1, 0.03, 0x24202a, F.METAL); K.word(b, 'FLAMINGO VAULT', 0, 5.75, 0.11, 5.4, 0.26, 0xffd27a, true, 2); });
    for (const s of [-1, 1]) FN.at(b, s * 7.5, 0, -5.2, 0, () => { FN.rbox(b, -0.42, 0, -0.38, 0.42, 1.0, 0.3, 0.05, 0x2a242e, F.METAL); FN.rbox(b, -0.5, 1.0, -0.42, 0.5, 1.12, 0.4, 0.03, GOLD, F.METAL); b.quad([-0.38, 1.13, 0.32], [0.38, 1.13, 0.32], [0.38, 1.34, -0.3], [-0.38, 1.34, -0.3], 0x29c0e8, F.EMIT); b.quad([0.5, 1.34, -0.32], [-0.5, 1.34, -0.32], [-0.5, 1.12, -0.4], [0.5, 1.12, -0.4], 0x2a242e, F.METAL); b.boxMM(-0.3, 0.5, 0.3, 0.3, 0.56, 0.31, YEL, F.EMIT); });
    // inside: walls of deposit boxes, a mirror-black floor with gold inlay, cages, lit ceiling ring
    K.floor(b, -13.8, -28, 13.8, -5.6, 0.028, 0x4a3f4e, F.STONE); K.border(b, -13.8, -28, 13.8, -6.4, 0.2, GOLD, F.METAL, 0.034); K.floor(b, -0.8, -27.4, 0.8, -6.4, 0.034, PLUM, F.CARPET); for (const x of [-0.92, 0.8]) K.floor(b, x, -27.4, x + 0.12, -6.4, 0.038, GOLD, F.METAL);
    K.onWall(b, 0, -28, 0, () => K.safeBoxes(b, 27.4, 0.3, 4.3)); for (const s of [-1, 1]) K.onWall(b, s * 13.8, -17.2, -s * PI / 2, () => K.safeBoxes(b, 21.4, 0.3, 4.3)); for (const s of [-1, 1]) K.onWall(b, s * 8.2, -6.4, PI, () => { b.boxMM(-5.6, 0, 0, 5.6, 4.9, 0.05, 0x5f656d, F.METAL); for (let k = 0; k < 10; k++) for (const y of [0.4, 2.4, 4.4]) b.cyl(-5.2 + k * 1.15, y, 0.05, 0.05, 0.03, 10, 0xc3c8ce, F.METAL, 'z'); });
    for (const y of [4.42, 0.2]) { b.boxMM(-13.7, y, -27.9, 13.7, y + 0.06, -27.82, 0xffcf9a, F.EMIT); for (const s of [-1, 1]) b.boxMM(s * 13.7 - (s > 0 ? 0.08 : 0), y, -27.8, s * 13.7 + (s > 0 ? 0 : 0.08), y + 0.06, -6.5, 0xffcf9a, F.EMIT); } K.beams(b, -13.8, -28, 13.8, -6.4, H, 4.6, 'x', 0x4a4650, 0.4, 0.5);
    for (const [k, x, z] of LOOT) FN.at(b, x, 0, z, 0, () => {
      if (k === 'cash') { b.boxMM(-1, 0.1, -1.6, 1, 0.16, 1.6, 0x8a6a48, F.WOOD); b.boxMM(-1, 0.28, -1.6, 1, 0.35, 1.6, 0x9a7a55, F.WOOD); for (const s of [-0.85, 0, 0.85]) b.boxMM(s - 0.1, 0.02, -1.6, s + 0.1, 0.28, 1.6, 0x7a5a3a, F.WOOD); for (const s of [-1, 1]) for (const q of [-1.6, 1.6]) b.cyl(s * 1.0, 0, q, 0.03, 1.9, 8, 0xc3c8ce, F.METAL); }
      else if (k === 'gold') { FN.rbox(b, -1.4, 0, -1, 1.4, 0.72, 1, 0.06, 0x3a2f38, F.STONE); FN.rbox(b, -1.45, 0.72, -1.05, 1.45, 0.85, 1.05, 0.04, PLUM, F.CLOTH); b.boxMM(-1.42, 0.62, -1.02, 1.42, 0.66, 1.02, GOLD, F.METAL); b.boxMM(-1.3, 0.05, -1.02, 1.3, 0.1, 1.02, 0xffcf9a, F.EMIT); }
      else { FN.rbox(b, -1, 0, -0.6, 1, 0.92, 0.6, 0.05, 0x241f2a, F.STONE); FN.rbox(b, -1.02, 0.92, -0.62, 1.02, 1.0, 0.62, 0.03, GOLD, F.METAL); K.glass(b, -0.96, 1.0, -0.56, 0.96, 1.52, 0.56); for (const s of [-1, 1]) for (const q of [-1, 1]) b.boxMM(s * 0.96 - 0.02, 1, q * 0.56 - 0.02, s * 0.96 + 0.02, 1.54, q * 0.56 + 0.02, GOLD, F.METAL); b.boxMM(-0.9, 1.0, -0.5, 0.9, 1.02, 0.5, PLUM, F.CLOTH); }
    });
    // the dead ends either side: plant rooms behind mesh
    for (const s of [-1, 1]) { K.floor(b, s * 20.2, -28, s * 35, 17.8, 0.024, 0x4a4650, F.WALK); for (let k = 0; k < 3; k++) K.rack(b, s * 27, -10 + k * 6, s * PI / 2, k, 0xff8ac4); }
  });
  for (const [x, z] of [[-24, 23], [-10, 23], [4, 23], [27, 23]]) lamp(lv, x, z);
  for (const [x, z] of [[-12, 2], [12, 2], [-12, 12], [12, 12], [0, 6], [-8, -16], [8, -16], [0, -24], [0, -10]]) lv.lights.push(wx(L, x), L.H - 1.4, wz(L, z));
  door(lv, 34.95, 23, 'W', 'STAIRS · B1', 0x4a4f56);
  P.fromB1 = { x: wx(L, 32.5), z: wz(L, 23), yaw: -Math.PI / 2 };
  P.upStairs = toW(L, 34.2, 23);
  P.check = { id: 'C', pad: rect(L, 20.6, 21.5, 23.6, 24.5), gate: rect(L, 19.6, 21.5, 20.4, 24.5), side: 'x+', post: { x: wx(L, 22.1), z: wz(L, 26.2), yaw: Math.PI } };
  P.consoles = [toW(L, -7.5, -4.0), toW(L, 7.5, -4.0)];
  P.vaultDoor = { x: wx(L, 0), z: wz(L, -6), y: 2.45 };
  P.vaultRoom = rect(L, -13.8, -28, 13.8, -6.4);
  P.antechamber = rect(L, -19.8, -5.6, 19.8, 17.8);
  P.loot = LOOT.map(([kind, x, z], i) => ({ i, kind, x: wx(L, x), z: wz(L, z), value: LOOT_VALUE[kind] }));
  P.swat = toW(L, 30, 23);
  P.lasers = { zone: rect(L, -8, 15.9, 8, 17.7), on: 2.4, off: 2.6 };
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
    const lv = { L, id: k, name: L.label, b: K.begin(new GeoBuilder()), pts: {}, lights: [], camMax: L.camMax, mood: L.mood };
    builders[k](lv);
    lv.mesh = K.finish(scene, lv.b); lv.b = null;
    boh.levels[k] = lv;
  }
  // the vault door (round, swings open) + the delivery barrier arm
  const vb = new GeoBuilder(); K.roundVault(vb, 2.42);
  const vd = boh.levels.B2.pts.vaultDoor;
  boh.vaultDoor = new THREE.Mesh(vb.build(), MAT.lite);
  boh.vaultDoor.position.set(vd.x, vd.y, vd.z); boh.vaultDoor.visible = false;
  scene.add(boh.vaultDoor);
  boh.vaultCol = G.city.collider(vd.x - 2.7, vd.z - 0.4, vd.x + 2.7, vd.z + 0.4, 5, 'vault', -1);
  // the beams across the way into the antechamber, between two posts
  { const z = boh.levels.B2.pts.lasers.zone, lb = new GeoBuilder(); for (const q of [z.z0 + 0.3, z.z1 - 0.5]) for (const y of [0.35, 0.85, 1.35, 1.85]) lb.boxMM(z.x0, y, q, z.x1, y + 0.03, q + 0.03, 0xff2020, F.EMIT, { bottom: true }); boh.lasers = new THREE.Mesh(lb.build(), MAT.lite); boh.lasers.visible = false; scene.add(boh.lasers); }
  const ab = new GeoBuilder();
  for (let i = 0; i < 10; i++) FN.rbox(ab, 0.1 + i, -0.09, -0.05, 1.1 + i, 0.09, 0.05, 0.02, i % 2 ? 0xffffff : 0xd62828); for (let i = 0; i < 5; i++) ab.boxMM(1 + i * 2, -0.02, 0.05, 1.12 + i * 2, 0.04, 0.07, 0xff3a3a, F.EMIT); FN.rbox(ab, -0.35, -1.0, -0.25, 0.25, 0.25, 0.25, 0.05, 0xf2b51d, F.METAL);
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
  boh.barrier.visible = id === 'P1'; boh.lasers.visible = id === 'B2';
}

// shared with the Government Tower (govbh.js)
export { box, wall, solid, sign, lamp, door, camBoxes, shell, rect, dado, on };
