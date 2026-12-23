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
import * as FN from './furniture.js';
import * as K from './inkit.js';
import { poiToWorld } from './map.js';
import { box, wall, solid, sign, lamp, door, camBoxes, shell, rect, toW, dado, on } from './casinobh.js';

export const GLEVELS = {
  G1: { id: 'G1', label: 'Government Tower · Lobby', ox: 11000, oz: 0, W: 60, D: 44, H: 6, floor: 0xd9d4c8, ff: F.STONE, wall: 0xe8e2d6, wf: F.STONE, ceil: 0xe2dbd0, camMax: 4.5, mood: { sky: 0xfff2e2, amb: 1.15, lamp: 0xffe8c8, pow: 1.2, tint: [1.02, 0.98, 0.94] } },
  G2: { id: 'G2', label: 'Government Tower · Security floor', ox: 11000, oz: 240, W: 64, D: 48, H: 3.8, floor: 0x6d7078, ff: F.STONE, wall: 0xe0dcd4, wf: F.STUCCO, ceil: 0xd4d2ce, camMax: 3.2, mood: { sky: 0xf2f4ff, amb: 1.1, lamp: 0xf4f4ff, pow: 1.0, tint: [0.97, 0.99, 1.03] } },
  GV: { id: 'GV', label: 'Government Tower · The vault', ox: 11400, oz: 0, W: 80, D: 60, H: 6.5, floor: 0x6a6c72, ff: F.WALK, wall: 0x9a9894, wf: F.STUCCO, ceil: 0x3c3e46, camMax: 3.8, mood: { sky: 0xe6e8f0, amb: 1.3, lamp: 0xfff0d8, pow: 1.4, tint: [0.99, 0.98, 0.99] } },
};
const PI = Math.PI, NAVY = 0x14305a, GOLD = 0xc9a75a, YEL = 0xffd23f, RED = 0xff2020;
const wx = (L, x) => L.ox + x, wz = (L, z) => L.oz + z;
const col = (lv, x0, z0, x1, z1, h) => G.city.collider(wx(lv.L, Math.min(x0, x1)), wz(lv.L, Math.min(z0, z1)), wx(lv.L, Math.max(x0, x1)), wz(lv.L, Math.max(z0, z1)), h, 'wall', -1);
const CLR = 0xe9e2d4, OAK = 0x7a5236;
// the city's seal: rings, a sun, waves
function seal(b, x, y, z, r, flat) {
  b.push(new THREE.Matrix4().makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeRotationX(flat ? -PI / 2 : 0))); const d = (q, zz, c, f = 255) => b.cyl(0, 0, zz, q, 0.012, 48, c, f, 'z');
  d(r, 0, GOLD, F.METAL); d(r * 0.94, 0.01, NAVY); d(r * 0.74, 0.02, GOLD, F.METAL); d(r * 0.71, 0.03, 0x2f6a9a); b.cyl(0, r * 0.08, 0.044, r * 0.27, 0.01, 32, 0xffcf6a, 255, 'z');
  for (let k = 0; k < 12; k++) { const a = k / 12 * PI * 2, p = (q, e) => [Math.cos(a + e) * r * q, r * 0.08 + Math.sin(a + e) * r * q, 0.05]; b.tri(p(0.31, -0.09), p(0.46, 0), p(0.31, 0.09), 0xffcf6a); }
  for (let j = 0; j < 3; j++) for (let k = 0; k < 9; k++) { const x0 = (k / 9 - 0.5) * r * 1.1, w = r * 1.1 / 9, y0 = -r * (0.26 + j * 0.13); b.quad([x0, y0 - 0.02 * r, 0.054], [x0 + w / 2, y0 - 0.07 * r, 0.054], [x0 + w / 2, y0, 0.054], [x0, y0 + 0.05 * r, 0.054], 0xf4f1ea); b.quad([x0 + w / 2, y0 - 0.07 * r, 0.054], [x0 + w, y0 - 0.02 * r, 0.054], [x0 + w, y0 + 0.05 * r, 0.054], [x0 + w / 2, y0, 0.054], 0xf4f1ea); }
  for (let k = 0; k < 24; k++) { const a = k / 24 * PI * 2; b.cyl(Math.cos(a) * r * 0.84, Math.sin(a) * r * 0.84, 0.022, r * 0.03, 0.01, 8, GOLD, F.METAL, 'z'); }
  b.pop();
}
const flag = (b, x, z, a, c, c2) => FN.at(b, x, 0, z, a, () => { b.cyl(0, 0, 0, 0.2, 0.06, 20, GOLD, F.METAL); b.cyl(0, 0.06, 0, 0.028, 2.9, 10, GOLD, F.METAL); b.sphere(0, 3.02, 0, 0.07, 0.09, 0.07, 10, 8, GOLD, F.METAL); for (let k = 0; k < 5; k++) { const y0 = 2.8 - k * 0.32, w = 0.42 - k * 0.03; b.quad([-w, y0 - 0.32, 0.12], [0, y0 - 0.32, 0.2], [0, y0, 0.14], [-w * 0.94, y0, 0.08], k % 2 && c2 ? c2 : c, F.CLOTH); b.quad([0, y0 - 0.32, 0.2], [w, y0 - 0.32, 0.12], [w * 0.94, y0, 0.08], [0, y0, 0.14], K.shade(k % 2 && c2 ? c2 : c, 0.85), F.CLOTH); } });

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
  wall(lv, -30, -4.2, -2.2, -3.8); wall(lv, 2.2, -4.2, 30, -3.8); box(lv, -2.2, -4.2, 2.2, -3.8, 3.2, L.H, L.wall, L.wf, { bottom: true });
  col(lv, -6, 5, 6, 6.4, 1.1); col(lv, 3, -3.6, 6, -2.2, 1.05); for (const [x, z] of [[-24, 16], [24, 16]]) col(lv, x - 1.3, z - 1.3, x + 1.3, z + 1.3, 0.6);
  for (const x of [-22, -11, 11, 22]) for (const z of [2.4, 18.6]) if (!(Math.abs(x) > 20 && z > 10)) col(lv, x - 0.7, z - 0.7, x + 0.7, z + 0.7, L.H); for (const s of [-1, 1]) col(lv, s * 26, 6.6, s * 29.4, 11.4, 0.8);
  K.inLevel(lv, (b) => {
    const H = L.H;
    // travertine floor with inlay, the seal in the middle of the hall
    K.checker(b, -30, -3.8, 30, 22, 2.2, CLR, 0xd8cbb8, F.STONE, 0.026); K.border(b, -30, -3.8, 30, 22, 0.8, 0x5a4a42, F.STONE, 0.032); K.border(b, -28.8, -2.6, 28.8, 20.8, 0.1, GOLD, F.METAL, 0.036); K.disc(b, 0, 0.03, 12, 4.6, 0x5a4a42, F.STONE, 56); K.disc(b, 0, 0.034, 12, 4.3, CLR, F.STONE, 56); seal(b, 0, 0.045, 12, 3.4, true);
    for (const x of [-22, -11, 11, 22]) for (const z of [2.4, 18.6]) if (!(Math.abs(x) > 20 && z > 10)) K.column(b, x, z, H, 0.55, 0xf2ebde);
    // front doors: bronze and glass, revolving door look, light of the street behind
    K.onWall(b, 0, 22, PI, () => { b.boxMM(-6, 0, 0, 6, 4.8, 0.06, 0x3a2f28, F.METAL); for (let k = 0; k < 6; k++) { b.boxMM(-5.8 + k * 1.95, 0.1, 0.06, -4.05 + k * 1.95, 2.9, 0.08, 0xbfe0ff, F.EMIT); b.boxMM(-5.8 + k * 1.95, 3.1, 0.06, -4.05 + k * 1.95, 4.6, 0.08, 0xa8d0f4, F.EMIT); b.boxMM(-4.98 + k * 1.95, 0.9, 0.08, -4.87 + k * 1.95, 1.6, 0.16, GOLD, F.METAL); } K.exitSign(b, 3.0, 'EXIT', 1.2); FN.rbox(b, -5.4, 4.95, 0, 5.4, 5.5, 0.1, 0.02, NAVY, F.METAL); K.word(b, 'VISITORS REPORT TO SECURITY', 0, 5.1, 0.11, 10, 0.26, 0xffffff); });
    // reception: curved-looking stone desk with a bronze face, screens, flowers, flags
    FN.rbox(b, -6, 0, 5.1, 6, 1.02, 6.35, 0.1, 0x5a4a42, F.STONE); FN.rbox(b, -6.15, 1.02, 4.95, 6.15, 1.1, 6.5, 0.03, 0xf4eee2, F.STONE); for (let k = 0; k < 40; k++) b.boxMM(-5.9 + k * 0.295, 0.1, 6.35, -5.72 + k * 0.295, 0.95, 6.39, GOLD, F.METAL); b.boxMM(-5.9, 0.03, 6.36, 5.9, 0.08, 6.42, 0xffdcae, F.EMIT); for (const x of [-3.6, 0, 3.6]) FN.at(b, x, 1.1, 5.5, PI, () => K.monitor(b, 0, 0.1, 0, 0.55, 0.34, 3 + x)); FN.plant(b, -5.4, 1.1, 5.7, { kind: 0, h: 0.8 }); FN.plant(b, 5.4, 1.1, 5.7, { kind: 0, h: 0.8 }); for (const x of [-3, 0.6, 3]) FN.officeChair(b, x, 0, 4.2, 0.1 * x);
    // the wall with the check: a stone screen, the seal above the opening, flags either side
    K.onWall(b, 0, -3.8, 0, () => { b.boxMM(-29.6, 0, 0, -2.6, 1.3, 0.05, 0x5a4a42, F.STONE); b.boxMM(2.6, 0, 0, 29.6, 1.3, 0.05, 0x5a4a42, F.STONE); for (const s of [-1, 1]) for (let k = 0; k < 6; k++) b.boxMM(s * (4.4 + k * 4.2) - 0.35, 1.3, 0, s * (4.4 + k * 4.2) + 0.35, H, 0.22, 0xf2ebde, F.STONE); b.boxMM(-29.6, H - 0.7, 0, 29.6, H, 0.35, 0xf2ebde, F.STONE); b.boxMM(-29.6, H - 0.78, 0.2, 29.6, H - 0.7, 0.3, 0xffdcae, F.EMIT, { bottom: true }); for (const s of [-1, 1]) b.boxMM(s * 2.35 - 0.25, 0, -0.42, s * 2.35 + 0.25, 3.35, 0.12, GOLD, F.METAL); b.boxMM(-2.6, 3.2, -0.42, 2.6, 3.45, 0.12, GOLD, F.METAL); FN.rbox(b, -2.6, 3.65, 0, 2.6, 4.2, 0.1, 0.02, NAVY, F.METAL); K.word(b, 'SECURITY · BADGES OUT', 0, 3.82, 0.11, 4.8, 0.24, 0xffffff); });
    K.scanArch(b, 0, -4, 0, 3.8, 2.75); K.floor(b, -2, -1.6, 2, 1.2, 0.04, 0x3a3f4a, F.RUBBER); K.border(b, -2, -1.6, 2, 1.2, 0.1, YEL, F.EMIT, 0.046); for (const x of [-2.6, 2.75]) K.gate(b, x + (x < 0 ? -1.1 : 0), -2.6, 0.001, 0); K.xray(b, -4.4, -2.2, 0); col(lv, -6.1, -2.7, -2.7, -1.7, 1.5);
    FN.rbox(b, 3, 0, -3.6, 6, 0.98, -2.2, 0.05, 0x5a4a42, F.STONE); FN.rbox(b, 2.9, 0.98, -3.65, 6.1, 1.05, -2.1, 0.02, 0xf4eee2, F.STONE); for (const x of [3.8, 5]) FN.at(b, x, 1.05, -3.1, PI, () => K.monitor(b, 0, 0.1, 0, 0.55, 0.34, x)); for (const x of [-8.4, 8.4]) flag(b, x, -3.2, 0, x < 0 ? NAVY : 0xb8323c);
    // beyond it: the elevator hall in dark stone, bronze doors, a mural of the bay
    K.checker(b, -30, -22, 30, -4.2, 1.8, 0x8a7a6c, 0x7a6a5e, F.STONE, 0.026); K.onWall(b, 0, -22, 0, () => { b.boxMM(-30, 0, 0, 30, 4.4, 0.05, 0x4a3f3a, F.STONE); b.boxMM(-30, 4.4, 0, 30, 4.5, 0.12, GOLD, F.METAL); }); for (const x of [-14, -8, 8, 14]) FN.at(b, x, 0, -21.95, 0, () => K.elevator(b, { w: 2.4, h: 2.7, at: 'G', lit: 0xff6b6b, frame: 0x2f2826 }));
    K.onWall(b, 0, -21.95, 0, () => { b.boxMM(-4.6, 0.9, 0, 4.6, 4.0, 0.06, GOLD, F.METAL); const W = [[0x1f3f6a, 0.98, 1.7], [0x2f6a9a, 1.7, 2.1], [0xe88a5a, 2.1, 2.9], [0xf2b86a, 2.9, 3.9]]; for (const [c, y0, y1] of W) b.boxMM(-4.5, y0, 0.06, 4.5, y1, 0.07, c); b.cyl(1.2, 2.5, 0.07, 0.6, 0.004, 32, 0xffe2a0, 255, 'z'); for (let k = 0; k < 13; k++) b.boxMM(-4.3 + k * 0.67, 2.0, 0.076, -3.85 + k * 0.67, 2.3 + ((k * 37) % 9) * 0.13, 0.082, k % 2 ? 0x5a3a5e : 0x47305a); });
    for (const x of [-20, 20]) K.onWall(b, x, -22, 0, () => { FN.art(b, 0, 1.4, 0.06, 0, 2.4, 1.9, x > 0 ? 2 : 5); }); for (const x of [-11, 11]) FN.plant(b, x, 0, -21, { kind: 2, h: 2.6 });
    // waiting islands, big planters, notice stands
    for (const s of [-1, 1]) { FN.rug(b, s * 25.4, 0.03, 9, 0, 6.4, 6.4, 0x2f4a6a, 0xd8cbb8); FN.sofa(b, s * 27.8, 0, 9, -s * PI / 2, { w: 4.2, col: 0x33507a, pillow: 0xd8cbb8 }); FN.armchair(b, s * 23.6, 0, 7.6, s * PI / 2, { col: 0x7a5a42 }); FN.armchair(b, s * 23.6, 0, 10.4, s * PI / 2, { col: 0x7a5a42 }); FN.table(b, s * 25.4, 0, 9, 0, { round: true, w: 1.1, h: 0.4 }); FN.rbox(b, s * 24 - 1.3, 0, 14.7, s * 24 + 1.3, 0.55, 17.3, 0.08, 0x5a4a42, F.STONE); for (const [p, q] of [[0, 0], [-0.7, 0.6], [0.7, -0.5]]) FN.plant(b, s * 24 + p, 0.5, 16 + q, { kind: 2, h: 3 - Math.abs(p) }); K.onWall(b, s * 30, 9, -s * PI / 2, () => { K.slats(b, 9, 0, 4.2, OAK, 0.2); FN.art(b, 0, 1.5, 0.08, 0, 3.4, 2.0, s > 0 ? 1 : 3); }); K.onWall(b, s * 30, -13, -s * PI / 2, () => { if (s > 0) { K.noticeBoard(b, 3); K.extinguisher(b, 2.6); } }); }
    K.coffers(b, -30, -3.8, 30, 22, H, 8, 4, 0xd8cfc0, 0xffe2b8); K.coffers(b, -30, -22, 30, -4.2, H, 8, 3, 0xc9beb0, 0xffdcae);
    b.boxMM(-29.8, 0, 21.94, -6.4, 1.2, 21.99, 0x5a4a42, F.STONE); b.boxMM(6.4, 0, 21.94, 29.8, 1.2, 21.99, 0x5a4a42, F.STONE);
  });
  door(lv, -29.95, -18, 'E', 'STAFF STAIRS', 0x4a4f56);
  for (const [x, z] of [[-18, 12], [0, 14], [18, 12], [-18, 0], [18, 0], [-16, -14], [0, -14], [16, -14]]) lv.lights.push(wx(L, x), L.H - 1.2, wz(L, z));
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
  // the dividing wall with checkpoint B (needs clearance you don't have)
  wall(lv, -0.2, -20.4, 0.2, -3); wall(lv, -0.2, 3, 0.2, 24); box(lv, -0.2, -3, 0.2, 3, 2.75, L.H, L.wall, L.wf, { bottom: true });
  // public side: desks, the restroom with the vent, the fire-escape door to the back corridor
  for (let x = -28; x < -4; x += 6) for (const z of [-14, -4, 8]) { col(lv, x, z - 0.05, x + 4, z + 0.95, 1.3); }
  wall(lv, -32, 15.8, -14, 16.2); wall(lv, -14.2, 16.2, -13.8, 18); wall(lv, -14.2, 21, -13.8, 24); box(lv, -14.2, 18, -13.8, 21, 2.4, L.H, L.wall, L.wf, { bottom: true });
  for (let i = 0; i < 3; i++) col(lv, -30 + i * 4 - (i ? 0 : 0), 21, -28 + i * 4 - (i === 2 ? 0.2 : 0), 23.6, 1.9);
  // the back corridor (north), secure side: server room (the vent comes out here), the ops room, the stairs down to the vault
  wall(lv, -6.2, -20.8, 24, -20.4); wall(lv, 27, -20.8, 32, -20.4); wall(lv, -6.4, -24, -6, -22.6); box(lv, -6.4, -22.6, -6, -20.8, 2.3, L.H, L.wall, L.wf, { bottom: true });
  wall(lv, 4, -20.4, 4.4, -10); wall(lv, 4, -10.2, 18, -9.8); wall(lv, 17.8, -20.4, 18.2, -14); wall(lv, 17.8, -11.5, 18.2, -10); box(lv, 17.8, -14, 18.2, -11.5, 2.5, L.H, L.wall, L.wf, { bottom: true });
  for (let i = 0; i < 6; i++) col(lv, 6 + i * 2, -19.5, 7.2 + i * 2, -17, 2.2);
  wall(lv, 4, 9.8, 32, 10.2); wall(lv, 4, 10.2, 4.4, 13); wall(lv, 4, 16, 4.4, 24); box(lv, 4, 13, 4.4, 16, 2.5, L.H, L.wall, L.wf, { bottom: true }); for (const x of [10, 15.6, 24.4]) col(lv, x - 1.9, 21.2, x + 1.9, 22, 0.9);
  K.inLevel(lv, (b) => {
    const H = L.H, NV = 0x24405f;
    K.floor(b, -31.9, -23.9, -0.2, 15.8, 0.024, 0x5a6272, F.CARPET); K.floor(b, -31.9, -11, -0.2, -6.9, 0.03, 0x7a8496, F.CARPET); K.floor(b, -31.9, 2.2, -0.2, 5.6, 0.03, 0x7a8496, F.CARPET); K.gridCeil(b, -32, -24, -0.2, 24, H, 1.2, 0xb8b6b2);
    K.onWall(b, -32, -4, PI / 2, () => { b.boxMM(-19.6, 0, 0, 19.6, 1.1, 0.03, NV); b.boxMM(-19.6, 1.1, 0, 19.6, 1.16, 0.04, GOLD, F.METAL); for (let k = 0; k < 4; k++) { const x = -5.8 + k * 6; b.boxMM(x - 2, 1.4, 0, x + 2, 3.2, 0.05, 0x2a2c34, F.METAL); b.boxMM(x - 1.92, 1.48, 0.05, x + 1.92, 3.12, 0.06, 0x9fc4e8, F.EMIT); for (let q = 1; q < 12; q++) b.boxMM(x - 1.92, 1.48 + q * 0.137, 0.06, x + 1.92, 1.52 + q * 0.137, 0.075, 0xdfe2e8); } }); K.onWall(b, -16, -24, 0, () => { b.boxMM(-15.8, 0, 0, 9.4, 1.1, 0.03, NV); b.boxMM(-15.8, 1.1, 0, 9.4, 1.16, 0.04, GOLD, F.METAL); K.noticeBoard(b, 3, 1.35, 1.2); K.clock(b, 3, 2.7, 0.24); FN.shelf(b, -6, 0, 0.02, 0, { w: 3, h: 2.1, col: OAK }); FN.at(b, 7, 0, 0.45, 0, () => { FN.rbox(b, -0.5, 0, -0.4, 0.5, 1.05, 0.4, 0.04, 0xe4e4e6); b.boxMM(-0.4, 1.05, -0.3, 0.4, 1.15, 0.35, 0x3a3c42); b.boxMM(-0.3, 0.7, 0.4, 0.3, 0.76, 0.6, 0xf4f0e6); }); });
    // the open-plan office: real desks with screens, plants and paper
    let sd = 0; for (let x = -28; x < -4; x += 6) for (const z of [-14, -4, 8]) { FN.rbox(b, x, 0, z - 0.03, x + 4, 1.3, z + 0.03, 0.02, z === -4 ? 0x7a8ca4 : 0x8a9ab0, F.CLOTH); b.boxMM(x - 0.02, 1.3, z - 0.04, x + 4.02, 1.33, z + 0.04, 0xc3c8ce, F.METAL); for (const [q, k] of [[1, 0], [3, 1]]) { K.desk(b, x + q, z + 0.45, PI, { w: 1.8, seed: sd++, screens: 1 + (sd % 3 === 0), col: 0xb98a62 }); FN.officeChair(b, x + q + 0.1, 0, z + 1.35, PI + (sd % 5 - 2) * 0.25, k ? 0x33507a : 0x24252c); } if (sd % 4 === 0) FN.plant(b, x + 4.4, 0, z + 0.4, { kind: 1, h: 1.1 }); }
    for (const [x, z, k] of [[-31, 14.8, 0], [-1, 14.8, 2], [-1, -16, 0]]) FN.plant(b, x, 0, z, { kind: k, h: 1.9 });
    // checkpoint B: armoured frame, red bar, a guard window
    for (const s of [-1, 1]) FN.rbox(b, -0.45, 0, s * 3 - 0.32, 0.45, 2.9, s * 3 + 0.32, 0.05, 0x2a2c34, F.METAL); FN.rbox(b, -0.45, 2.75, -3.3, 0.45, 3.1, 3.3, 0.05, 0x2a2c34, F.METAL); b.boxMM(-0.3, 2.7, -2.7, 0.3, 2.76, 2.7, RED, F.EMIT, { bottom: true }); for (const s of [-1, 1]) b.boxMM(s * 0.46 - 0.01, 0.3, s * 0 - 2.72, s * 0.46 + 0.01, 2.6, -2.66, RED, F.EMIT); K.floor(b, -3.2, -2.8, -0.6, 2.8, 0.036, 0x33363e, F.RUBBER); K.border(b, -3.2, -2.8, -0.6, 2.8, 0.1, YEL, F.EMIT, 0.042); for (const z of [-1.4, 0, 1.4]) K.turnstile(b, -0.1, z, PI / 2); K.onWall(b, -0.2, 6.6, -PI / 2, () => { K.plate(b, 'LEVEL 3 CLEARANCE ONLY', 1.7, 3.6, 0.5, 0xffffff, 0x8a1a1a); K.panelBox(b, 3.4, 1.1); }); K.onWall(b, -0.2, 0, -PI / 2, () => K.plate(b, 'LEVEL 3', 3.16, 3, 0.44, 0xffffff, 0x8a1a1a));
    // restroom: tiles, cubicles, basins, the grate you want
    K.checker(b, -32, 16.2, -14.2, 24, 0.6, 0xdfe6e8, 0x9ab4b8, F.STONE, 0.028); for (const [x, z, a, w] of [[-23, 16.2, 0, 17.6], [-23, 24, PI, 17.6], [-32, 20.1, PI / 2, 7.6]]) K.onWall(b, x, z, a, () => { b.boxMM(-w / 2, 0, 0, w / 2, 1.8, 0.02, 0xbcd4d6, F.STONE); b.boxMM(-w / 2, 1.8, 0, w / 2, 1.86, 0.03, 0x3f7a7e); }); for (let i = 0; i < 3; i++) FN.at(b, -29 + i * 4, 0, 22.3, PI, () => { for (const s of [-1, 1]) b.boxMM(s * 0.95 - 0.03, 0.15, -1.3, s * 0.95 + 0.03, 1.95, 1.3, 0x3f7a7e); b.boxMM(-0.95, 0.15, 1.25, -0.4, 1.95, 1.3, 0x3f7a7e); b.boxMM(0.4, 0.15, 1.25, 0.95, 1.95, 1.3, 0x3f7a7e); if (i !== 1) b.boxMM(-0.38, 0.15, 1.26, 0.38, 1.95, 1.3, 0x4a8a8e); FN.rbox(b, -0.2, 0, -1.2, 0.2, 0.42, -0.6, 0.08, 0xf6f6f6); FN.rbox(b, -0.22, 0.42, -1.28, 0.22, 0.85, -1.08, 0.04, 0xf6f6f6); }); K.onWall(b, -22, 16.2, 0, () => { FN.rbox(b, -3, 0.74, 0, 3, 0.86, 0.55, 0.03, 0xf0ece4, F.STONE); b.boxMM(-3, 1.1, 0, 3, 2.2, 0.03, 0x9fb8c8, F.GLASS); for (const x of [-2, 0, 2]) { b.cyl(x, 0.86, 0.28, 0.2, 0.01, 20, 0xffffff); b.cyl(x, 0.86, 0.1, 0.02, 0.22, 8, 0xc3c8ce, F.METAL); } }); K.onWall(b, -24, 24, PI, () => K.ventGrate(b, 0, 0.4, 1.2, 0.72)); FN.at(b, -14, 0, 19.5, PI / 2, () => { for (const s of [-1, 1]) b.boxMM(s * 1.56 - 0.07, 0, -0.28, s * 1.56 + 0.07, 2.45, 0.28, OAK, F.WOOD); FN.at(b, 0, 0, 0.21, 0, () => K.plate(b, 'RESTROOMS', 2.55, 2.4, 0.42, 0xffffff, 0x3f7a7e)); });
    // fire door, the bare back corridor
    K.onWall(b, -6.4, -21.7, -PI / 2, () => { K.exitSign(b, 2.5, 'FIRE EXIT', 1.5); K.plate(b, 'ALARMED', 2.86, 1.3, 0.28, 0xffffff, 0x8a1a1a); }); K.floor(b, -6, -24, 32, -20.8, 0.026, 0x55585e, F.WALK); K.pipe(b, 'x', -5.6, 31.6, 3.4, -23.6, 0.1, 0xc4232b); K.pipe(b, 'x', -5.6, 31.6, 3.3, -23.2, 0.07); K.duct(b, 'x', -5.6, 31.6, 3.1, -21.6, 0.7, 0.36); for (let k = 0; k < 4; k++) K.onWall(b, 2 + k * 6, -24, 0, () => (k % 2 ? K.panelBox(b, 0, 1.1, 0.9, 1.3) : K.crate(b, 0, 0, 0.45, 0.1, 1, 0.7, 0.7))); K.hazard(b, 23.9, -20.9, 27.1, -20.3, 0.036);
    // server room: cold light, racks, a raised floor
    K.checker(b, 4.4, -20.4, 17.8, -10.2, 0.6, 0x3a4250, 0x333a48, F.METAL, 0.026); for (let i = 0; i < 6; i++) for (const q of [-0.0]) { K.rack(b, 6.6 + i * 2, -17.5 + q, 0, i * 3, i % 2 ? 0x38e6ff : 0x3dff8b); K.rack(b, 6.6 + i * 2, -18.9, PI, i * 5, 0x38e6ff); } K.tray(b, 'x', 4.6, 17.6, 3.1, -18.2); K.tray(b, 'x', 4.6, 17.6, 3.1, -16.8); K.onWall(b, 10, -20.4, 0, () => K.ventGrate(b, 0, 0.4, 0.9, 0.72)); K.onWall(b, 11, -10.2, PI, () => { K.panelBox(b, -4, 1.1, 1.0, 1.4); K.panelBox(b, -2.8, 1.1, 1.0, 1.4); K.extinguisher(b, 2); K.word(b, 'SERVERS', 0.2, 2.6, 0.03, 2.4, 0.3, 0x24405f, false, 1); }); b.boxMM(4.5, 3.5, -10.6, 17.7, 3.56, -10.5, 0x38e6ff, F.EMIT, { bottom: true });
    // the secure hall and the operations room behind glass-topped desks
    K.floor(b, 0.2, -20.4, 32, 9.8, 0.024, 0x7a7e88, F.STONE); K.floor(b, 6.4, -7.4, 29.6, 7.4, 0.028, 0x8a8f9a, F.STONE); K.border(b, 6.4, -7.4, 29.6, 7.4, 0.14, GOLD, F.METAL, 0.034); seal(b, 18, 0.036, 0, 2.6, true); K.onWall(b, 18, 9.8, PI, () => { b.boxMM(-13.4, 0, 0, 13.4, 1.1, 0.03, NV); b.boxMM(-13.4, 1.1, 0, 13.4, 1.16, 0.04, GOLD, F.METAL); seal(b, 0, 2.4, 0.04, 0.95); for (const x of [-7, 7]) FN.art(b, x, 1.5, 0.03, 0, 2, 1.4, x > 0 ? 2 : 0); }); for (const x of [15.4, 20.6]) flag(b, x, 9.2, PI, x < 18 ? NAVY : 0xb8323c);
    K.onWall(b, 32, -8, -PI / 2, () => { K.lockers(b, 9, 0x24405f, 1.95, true); }); K.gridCeil(b, 0.2, -20.4, 32, 24, H, 1.2, 0xb8b6b2);
    K.floor(b, 4.4, 10.2, 32, 24, 0.026, 0x2f3340, F.CARPET); K.onWall(b, 18.4, 24, PI, () => { b.boxMM(-12.8, 0.5, 0, 12.8, 3.5, 0.1, 0x15161b); FN.at(b, 0, 0, 0.1, 0, () => { K.videoWall(b, 4, 2, 1.9, 1.05, 0.9); for (const s of [-1, 1]) FN.at(b, s * 8.4, 0, 0, 0, () => K.videoWall(b, 5, 3, 1.3, 0.68, 0.9)); }); }); [10, 15.6, 24.4].forEach((x, i) => { K.desk(b, x, 21.5, 0, { w: 3.6, screens: 4, col: 0x3a3f4a, seed: i * 5 }); FN.officeChair(b, x - 0.6, 0, 20.3, 0.1); if (i) FN.officeChair(b, x + 0.9, 0, 20.4, -0.3); }); b.boxMM(5, 3.3, 14, 31, 3.36, 14.1, 0x5fb0ff, F.EMIT, { bottom: true }); FN.at(b, 4.2, 0, 14.5, PI / 2, () => { for (const s of [-1, 1]) b.boxMM(s * 1.56 - 0.07, 0, -0.28, s * 1.56 + 0.07, 2.55, 0.28, 0x2a2c34, F.METAL); }); K.onWall(b, 4, 14.5, -PI / 2, () => K.plate(b, 'OPERATIONS', 2.65, 2.6, 0.42, 0xffffff, NV)); K.onWall(b, 32, 17, -PI / 2, () => { K.noticeBoard(b, 3.4, 1, 1.4); });
  });
  door(lv, 31.95, 4, 'W', 'VAULT ACCESS', 0x2a2d33); door(lv, -31.95, -20, 'E', 'LOBBY STAIRS', 0x4a4f56);
  for (const [x, z] of [[-26, -18], [-14, -18], [-26, 0], [-14, 0], [-26, 12], [-14, 12], [10, -13.5], [10, -4], [24, -4], [24, 4], [14, 18], [24, 18], [12, -22.5], [26, -22.5], [-20, 19]]) lamp(lv, x, z);
  P.fromG1 = { x: wx(L, -28.5), z: wz(L, -20), yaw: Math.PI / 2 };
  P.fromGV = { x: wx(L, 29.5), z: wz(L, 4), yaw: -Math.PI / 2 };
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
  wall(lv, -40, 15.8, -6, 16.2); wall(lv, 6, 15.8, 35, 16.2); wall(lv, 23.8, 16.2, 24.2, 21); wall(lv, 23.8, 25, 24.2, 30); box(lv, 23.8, 21, 24.2, 25, 3, L.H, L.wall, L.wf, { bottom: true });
  wall(lv, -30.2, 16.2, -29.8, 20); wall(lv, -30.2, 23, -29.8, 30); box(lv, -30.2, 20, -29.8, 23, 2.6, L.H, L.wall, L.wf, { bottom: true });
  col(lv, 26, 26.5, 30, 27.6, 1.05); for (let i = 0; i < 4; i++) col(lv, -39 + i * 2.3, 18, -37.6 + i * 2.3, 28, 2.4);
  // the laser corridor: from the landing north, round to the antechamber's east door
  wall(lv, 34.8, -8, 35.2, 4); wall(lv, 34.8, 8, 35.2, 16); wall(lv, 35.2, -8.2, 40, -7.8); wall(lv, 24.2, 3.8, 34.8, 4.2); wall(lv, 24.2, 7.8, 34.8, 8.2);
  // the antechamber + the big double door + consoles
  wall(lv, -24.2, -8, -23.8, 15.8); wall(lv, 23.8, -8, 24.2, 4); wall(lv, 23.8, 8, 24.2, 15.8); wall(lv, -24, -8.4, -4.4, -7.6); wall(lv, 4.4, -8.4, 24, -7.6); box(lv, -4.4, -8.4, 4.4, -7.6, 5.2, L.H, L.wall, L.wf, { bottom: true });
  for (const s of [-1, 1]) { col(lv, s * 9 - 0.5, -7.6, s * 9 + 0.5, -6.8, 1.2); for (const z of [-3.4, 15]) col(lv, s * 22.6 - 0.7, z - 0.7, s * 22.6 + 0.7, z + 0.7, L.H); }
  // the vault
  wall(lv, -20.2, -30, -19.8, -8.4); wall(lv, 19.8, -30, 20.2, -8.4);
  for (const [k, x, z] of GLOOT) { if (k === 'gold') col(lv, x - 1.6, z - 1.4, x + 1.6, z + 1.4, 0.3); else if (k === 'bonds') col(lv, x - 1.3, z - 0.9, x + 1.3, z + 0.9, 0.85); else col(lv, x - 1, z - 0.7, x + 1, z + 0.7, 1.0); }
  K.inLevel(lv, (b) => {
    const H = L.H, DK = 0x4a4c54, ink = 0x24262e;
    // hall: poured concrete with joints, a yellow way, steel ribs with light
    K.floor(b, -29.8, 16.2, 40, 30, 0.024, 0x7a7c82, F.WALK); K.floor(b, -29, 21.4, 23.6, 22.6, 0.03, ink, F.RUBBER); for (const z of [21.3, 22.6]) K.floor(b, -29, z, 23.6, z + 0.1, 0.034, YEL); for (let x = -26; x <= 38; x += 6.4) { if (Math.abs(x - 24) < 2.4) continue; for (const [z, a] of [[16.2, 0], [30, PI]]) if (!(z < 20 && (Math.abs(x) < 6.4 || x > 34))) K.onWall(b, x, z, a, () => { b.taper(0, 0, 0.3, 0.9, 0.6, H, 0.6, 0.4, DK, F.METAL); b.boxMM(-0.05, 0.8, 0.52, 0.05, 3.6, 0.6, 0xffcf8a, F.EMIT); }); b.boxMM(x - 0.3, H - 0.5, 16.2, x + 0.3, H, 30, DK, F.METAL, { bottom: true }); }
    K.onWall(b, -10, 30, PI, () => { K.word(b, 'VAULT LEVEL', 0, 2.5, 0.03, 14, 1.8, 0xc9c6be, false, 1); K.word(b, '40 M BELOW GROUND', 0, 1.7, 0.03, 9, 0.5, YEL, false, 1); }); K.pipe(b, 'x', -29, 23, 5.4, 29.5, 0.14, 0xc4232b); K.duct(b, 'x', -29, 23, 5.0, 17.2, 1.0, 0.6); K.duct(b, 'x', 25, 39, 5.2, 17.2, 1.0, 0.6);
    // checkpoint C
    for (const s of [-1, 1]) FN.rbox(b, 23.5, 0, 23 + s * 2.2 - 0.3, 24.5, 3.1, 23 + s * 2.2 + 0.3, 0.06, ink, F.METAL); FN.rbox(b, 23.5, 2.95, 20.5, 24.5, 3.35, 25.5, 0.06, ink, F.METAL); b.boxMM(23.8, 2.9, 21.2, 24.2, 2.96, 24.8, RED, F.EMIT, { bottom: true }); K.hazard(b, 23.6, 21, 24.4, 25, 0.036); K.floor(b, 24.6, 21.2, 27.4, 24.8, 0.036, ink, F.RUBBER); K.border(b, 24.6, 21.2, 27.4, 24.8, 0.1, YEL, F.EMIT, 0.042); FN.rbox(b, 26, 0, 26.55, 30, 1.0, 27.55, 0.05, ink, F.METAL); FN.rbox(b, 25.9, 1.0, 26.45, 30.1, 1.07, 27.65, 0.02, 0xc3c8ce, F.METAL); for (const x of [27, 28.6]) FN.at(b, x, 1.07, 27.2, PI, () => K.monitor(b, 0, 0.1, 0, 0.6, 0.36, x)); K.onWall(b, 28, 30, PI, () => { K.plate(b, 'VAULT LEVEL · CLEARANCE 5', 2.7, 4.8, 0.55, 0xffffff, 0x8a1a1a); K.gunWall(b, 3, 1.1); }); K.onWall(b, 38.9, 30, PI, () => K.ventGrate(b, 0, 0.5, 1.6, 0.72));
    // cable room
    K.checker(b, -40, 16.2, -30.2, 30, 0.7, 0x4a4e58, 0x434751, F.METAL, 0.026); for (let i = 0; i < 4; i++) for (let k = 0; k < 9; k++) K.rack(b, -38.3 + i * 2.3, 18.7 + k * 1.08, i % 2 ? PI / 2 : -PI / 2, i * 9 + k, i % 2 ? 0xffb24d : 0x38e6ff); for (let i = 0; i < 4; i++) K.tray(b, 'z', 16.4, 29.8, 3.0, -38.3 + i * 2.3); K.onWall(b, -30.2, 26.6, -PI / 2, () => K.ventGrate(b, 0, 0.5, 1.2, 0.72)); K.onWall(b, -29.8, 21.5, PI / 2, () => K.plate(b, 'CABLES', 2.7, 2, 0.4, 0xffffff, ink));
    // laser corridor: black rubber floor, grids of emitters in both walls
    K.floor(b, 35.2, -7.8, 40, 16.2, 0.026, 0x33353d, F.RUBBER); K.floor(b, 24.2, 4.2, 35.2, 7.8, 0.027, 0x33353d, F.RUBBER); for (const [x, a] of [[35.2, PI / 2], [40, -PI / 2]]) K.onWall(b, x, 11.6, a, () => { b.boxMM(-3.6, 0, 0, 3.6, 2.2, 0.06, ink, F.METAL); for (let k = 0; k < 4; k++) for (const y of [0.41, 1.01, 1.61]) { b.cyl(-2.9 + k * 1.95, y, 0.06, 0.09, 0.05, 14, 0x5a5f66, F.METAL, 'z'); b.cyl(-2.9 + k * 1.95, y, 0.11, 0.04, 0.012, 10, RED, F.EMIT, 'z'); } }); K.hazard(b, 35.2, 7.9, 40, 8.5, 0.036); K.hazard(b, 35.2, 14.7, 40, 15.3, 0.036); K.onWall(b, 40, 3, -PI / 2, () => { K.plate(b, 'LASERS · WAIT FOR THE GAP', 2.3, 3.8, 0.44, 0xffffff, 0x8a1a1a); }); for (const z of [-6, 0, 5]) b.boxMM(35.5, H - 1.6, z - 0.06, 39.7, H - 1.54, z + 0.06, 0xff8a7a, F.EMIT, { bottom: true });
    // antechamber: pale stone against raw concrete, bronze, the seal in the floor, coffers
    K.checker(b, -23.8, -7.6, 23.8, 15.8, 1.95, CLR, 0xc9bca8, F.STONE, 0.026); K.border(b, -23.8, -7.6, 23.8, 15.8, 0.9, 0x4a423e, F.STONE, 0.032); K.disc(b, 0, 0.034, 4.4, 4.8, 0x4a423e, F.STONE, 56); K.disc(b, 0, 0.038, 4.4, 4.5, CLR, F.STONE, 56); seal(b, 0, 0.046, 4.4, 3.8, true); for (const s of [-1, 1]) { for (const z of [-3.4, 15]) K.column(b, s * 22.6, z, H, 0.55, 0xf2ebde); K.onWall(b, s * 14.2, -7.6, 0, () => { b.boxMM(-9.7, 0, 0, 9.7, 5.4, 0.05, 0x4a423e, F.STONE); for (let k = 0; k < 8; k++) b.boxMM(-9.4 + k * 2.6, 0.2, 0.05, -9.3 + k * 2.6, 5.2, 0.09, GOLD, F.METAL); }); if (s < 0) K.onWall(b, s * 23.8, 5, PI / 2, () => { K.wainscot(b, 19, 1.3, OAK, GOLD); seal(b, 0, 3.4, 0.05, 1.5); }); }
    for (const x of [-15, 15]) { flag(b, x, -6.8, 0, x < 0 ? NAVY : 0xb8323c); } K.coffers(b, -23.8, -7.6, 23.8, 15.8, H, 7, 4, 0xb8ac9a, 0xffdcae); K.onWall(b, 0, 15.8, PI, () => { for (const s of [-1, 1]) { b.boxMM(s * 15 - 8.6, 0, 0, s * 15 + 8.6, 1.3, 0.05, 0x4a423e, F.STONE); FN.art(b, s * 14, 2, 0.04, 0, 3, 2, s + 3); } });
    // the depository door's frame
    K.onWall(b, 0, -7.6, 0, () => { for (const s of [-1, 1]) { b.boxMM(s * 4.75 - 0.35, 0, 0, s * 4.75 + 0.35, 5.5, 0.3, 0xb4b9c0); b.boxMM(s * 5.15 - 0.05, 0, 0, s * 5.15 + 0.05, 5.6, 0.34, 0xffcf8a, F.EMIT); for (let k = 0; k < 9; k++) b.cyl(s * 4.75, 0.4 + k * 0.6, 0.3, 0.1, 0.06, 14, GOLD, F.METAL, 'z'); } b.boxMM(-5.1, 5.2, 0, 5.1, 5.55, 0.3, 0xb4b9c0); FN.rbox(b, -4.4, 5.68, 0, 4.4, 6.3, 0.14, 0.03, 0x24202a, F.METAL); K.word(b, 'CITY DEPOSITORY · MIAMI', 0, 5.86, 0.15, 7.6, 0.28, 0xffd27a, true, 2); });
    for (const s of [-1, 1]) FN.at(b, s * 9, 0, -7.2, 0, () => { FN.rbox(b, -0.42, 0, -0.38, 0.42, 1.0, 0.3, 0.05, ink, F.METAL); FN.rbox(b, -0.5, 1.0, -0.42, 0.5, 1.12, 0.4, 0.03, GOLD, F.METAL); b.quad([-0.38, 1.13, 0.32], [0.38, 1.13, 0.32], [0.38, 1.34, -0.3], [-0.38, 1.34, -0.3], 0x29c0e8, F.EMIT); b.boxMM(-0.3, 0.5, 0.3, 0.3, 0.56, 0.31, YEL, F.EMIT); });
    // the vault: deposit walls, cages for the gold, steel tables for the bonds, glass for the drives
    K.floor(b, -19.8, -30, 19.8, -7.6, 0.028, 0x55525a, F.STONE); K.border(b, -19.8, -30, 19.8, -8.4, 0.22, GOLD, F.METAL, 0.034); K.floor(b, -1.6, -29, 1.6, -8.4, 0.034, NAVY, F.CARPET); K.onWall(b, 0, -30, 0, () => K.safeBoxes(b, 39.4, 0.3, 5.1, 0.5)); for (const s of [-1, 1]) K.onWall(b, s * 19.8, -19.2, -s * PI / 2, () => K.safeBoxes(b, 21.4, 0.3, 5.1, 0.5)); for (const y of [5.2, 0.2]) { b.boxMM(-19.7, y, -29.9, 19.7, y + 0.07, -29.8, 0xffdcae, F.EMIT); for (const s of [-1, 1]) b.boxMM(s * 19.7 - (s > 0 ? 0.1 : 0), y, -29.8, s * 19.7 + (s > 0 ? 0 : 0.1), y + 0.07, -8.5, 0xffdcae, F.EMIT); } K.beams(b, -19.8, -30, 19.8, -8.4, H, 5.4, 'x', 0x6a6870, 0.45, 0.6); for (const x of [-12, 0, 12]) for (const z of [-24, -14]) K.troffer(b, x, H, z, 3, 0.5, 0xfff0d8);
    for (const [k, x, z] of GLOOT) FN.at(b, x, 0, z, 0, () => {
      if (k === 'gold') { for (const q of [-1.1, 0, 1.1]) b.boxMM(q - 0.12, 0.02, -1.4, q + 0.12, 0.2, 1.4, 0x7a5a3a, F.WOOD); b.boxMM(-1.6, 0.2, -1.4, 1.6, 0.3, 1.4, 0x9a7a55, F.WOOD); }
      else if (k === 'bonds') { FN.rbox(b, -1.3, 0.76, -0.9, 1.3, 0.85, 0.9, 0.03, 0xc3c8ce); for (const s of [-1, 1]) for (const q of [-1, 1]) b.boxMM(s * 1.2 - 0.05, 0, q * 0.8 - 0.05, s * 1.2 + 0.05, 0.76, q * 0.8 + 0.05, 0x5a5f66, F.METAL); b.boxMM(-1.2, 0.25, -0.8, 1.2, 0.3, 0.8, 0x8a9098); FN.rbox(b, -0.9, 0.3, -0.5, 0.1, 0.62, 0.5, 0.03, 0x2f4a3a, F.METAL); }
      else { FN.rbox(b, -1, 0, -0.7, 1, 0.92, 0.7, 0.05, ink, F.METAL); FN.rbox(b, -1.02, 0.92, -0.72, 1.02, 1.0, 0.72, 0.03, GOLD, F.METAL); K.glass(b, -0.96, 1, -0.66, 0.96, 1.6, 0.66); for (const s of [-1, 1]) for (const q of [-1, 1]) b.boxMM(s * 0.96 - 0.02, 1, q * 0.66 - 0.02, s * 0.96 + 0.02, 1.62, q * 0.66 + 0.02, 0xc3c8ce, F.METAL); b.boxMM(-0.7, 0.5, 0.7, 0.7, 0.54, 0.71, 0x38e6ff, F.EMIT); }
    });
    // dead ends: plant
    for (const s of [-1, 1]) { K.floor(b, s < 0 ? -40 : 20.2, -30, s < 0 ? -24.2 : 40, s < 0 ? 15.8 : -8.2, 0.024, 0x55575e, F.WALK); }
  });
  door(lv, 39.95, 26, 'W', 'STAIRS · G2', 0x2a2d33);
  for (const [x, z] of [[-34, 23], [-14, 23], [6, 23], [32, 23], [37.5, 2], [29, 6]]) lamp(lv, x, z);
  for (const [x, z] of [[-12, 0], [12, 0], [-12, 10], [12, 10], [0, 4], [-10, -20], [10, -20], [0, -26], [0, -12]]) lv.lights.push(wx(L, x), L.H - 1.4, wz(L, z));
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
    const lv = { L, id: k, name: L.label, b: K.begin(new GeoBuilder()), pts: {}, lights: [], camMax: L.camMax, mood: L.mood };
    builders[k](lv);
    lv.mesh = K.finish(scene, lv.b); lv.b = null;
    gbh.levels[k] = lv;
  }
  // the vault's double door (two slabs that slide apart), the fire door, the lasers
  const db = new GeoBuilder();
  db.box(0, 0, 0, 4.4, 5.2, 0.8, 0xa4aab2); FN.rbox(db, -2.1, 0.15, 0.36, 2.1, 5.05, 0.5, 0.06, 0xc3c8ce); FN.rbox(db, -1.8, 0.45, 0.48, 1.8, 4.75, 0.54, 0.04, 0x9aa0a8);
  for (let y = 0.9; y < 4.7; y += 0.9) { db.cyl(-1.7, y, 0.62, 0.09, 3.4, 14, 0xd9dde2, 255, 'x'); for (const x of [-1.2, 0, 1.2]) db.boxMM(x - 0.12, y - 0.16, 0.52, x + 0.12, y + 0.16, 0.74, 0x7d848d); }
  for (let k = 0; k < 9; k++) for (const x of [-1.95, 1.95]) db.cyl(x, 0.4 + k * 0.55, 0.5, 0.06, 0.05, 12, GOLD, F.METAL, 'z'); K.vaultWheel(db, 1.35, 2.7, 0.7, 0.62, 5);
  const dgeo = db.build(), vd = gbh.levels.GV.pts.vaultDoor;
  gbh.doors = [-1, 1].map((s) => { const m = new THREE.Mesh(dgeo, MAT.lite); m.position.set(vd.x + s * 2.2, 0, vd.z); m.rotation.y = s > 0 ? Math.PI : 0; m.visible = false; scene.add(m); return { m, s }; });
  gbh.vaultCol = G.city.collider(vd.x - 4.4, vd.z - 0.4, vd.x + 4.4, vd.z + 0.4, 5.2, 'vault', -1);
  const fl = gbh.levels.G2.pts.locks[0];
  const fb = new GeoBuilder(); fb.boxMM(fl.col.x0 + 0.12, 0, fl.col.z0, fl.col.x1 - 0.12, 2.3, fl.col.z1, 0xb0202f); K.onWall(fb, fl.col.x0 + 0.12, (fl.col.z0 + fl.col.z1) / 2, -PI / 2, () => { fb.boxMM(-0.75, 1.0, 0, 0.75, 1.08, 0.08, 0xc9ced4, F.METAL); fb.boxMM(-0.8, 0.05, 0, 0.8, 0.35, 0.01, 0xb9bec4, F.METAL); fb.boxMM(0.35, 1.4, 0, 0.6, 2.0, 0.012, 0x24384a, F.GLASS); });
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
