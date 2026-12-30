// What Margin Call (margin.js) adds to Equalix Tower: the trading floor under the penthouse, the window cleaners' lift that
// hangs outside it, the ropes the agents come down on, the ticker over the middle aisle and the water out of the aquarium.
import * as THREE from './three.js';
import { G } from './game.js';
import { GeoBuilder, F } from './models.js';
import { MAT } from './render.js';
import { frameOf, walls, box2, xz } from './buildings.js';
import { poiToWorld } from './map.js';
import { local } from './venues.js';
import { glowMat } from './vossbunker.js';
import * as FN from './furniture.js';
import * as K from './inkit.js';

// the tower, and a point in its own frame (0, 0 = the middle, +z = the front) in the world
export const tower = () => (G.map.homes || []).find((h) => h.eqx);
export const T = (lx, lz) => poiToWorld(frameOf(tower()), lx, lz);
export const T3 = (lx, y, lz) => { const [x, z] = T(lx, lz); return [x, y, z]; };

const PI = Math.PI, GOLD = 0xd4af37, INK = 0x17161b, RED = 0xff3b30;
// desk rows on the trading floor: z of each, two blocks of desks per row with the aisle between them
export const ROWS = [12.4, 8.2, 4.0, -0.2, -4.4, -12.2], BLOCK = [1.9, 8.9], HATCH = -8.2, RING = [0, 1.9];
export const DOOR = [9.6, 18.2];               // the stairs down from the penthouse come out here

export function buildTrade(H, Y) {
  const fr = frameOf(H), b = K.begin(new GeoBuilder()), g = new GeoBuilder(), cols = [], CH = 5.0;
  const x1 = H.W / 2 - 0.65, z1 = H.D / 2 - 0.65, x0 = -x1, z0 = -z1, zc = z0 + 3.2, lights = [];
  for (let x = x0 + 4; x < x1; x += 8) for (let z = z0 + 5; z < z1; z += 8) { const p = xz(fr, x, z); lights.push(p.x, Y + CH - 0.8, p.z); }
  walls(b, g, fr, cols, x0, z0, x1, z1, Y, CH, { front: 'window', back: 'window', left: 'window', right: 'window' }, 0x17161c);
  cols.push(box2(fr, -4.6, z0, -1.05, zc + 0.1, Y - 0.6, Y + CH), box2(fr, 1.05, z0, 4.6, zc + 0.1, Y - 0.6, Y + CH), box2(fr, -1.05, z0, 1.05, z0 + 0.4, Y - 0.6, Y + CH));
  cols.push(box2(fr, DOOR[0] - 1.9, z1 - 1.6, DOOR[0] + 1.9, z1, Y - 0.6, Y + CH));
  for (const z of ROWS) for (const s of [-1, 1]) cols.push(box2(fr, s > 0 ? BLOCK[0] : -BLOCK[1], z - 0.8, s > 0 ? BLOCK[1] : -BLOCK[0], z + 0.8, Y - 0.6, Y + 1.16));
  cols.push(box2(fr, x1 - 1.0, -6, x1, 3, Y - 0.6, Y + 1.1));
  local(b, fr, () => FN.at(b, 0, Y, 0, 0, () => {
    // carpet in graphite squares, a gold line down the aisle, exit arrows in it that point at the window
    K.floor(b, x0, z0, x1, z1, 0.01, 0x2b2a31, F.CARPET); K.checker(b, x0, z0, x1, z1, 1.6, 0x302f37, 0x292830, F.CARPET, 0.014);
    for (const s of [-1, 1]) K.floor(b, s * 1.72 - 0.03, zc + 0.4, s * 1.72 + 0.03, z1 - 0.4, 0.02, GOLD, F.METAL);
    K.floor(b, x0 + 0.1, HATCH - 1.5, -1.7, HATCH + 1.5, 0.018, 0x3a3630, F.CARPET); for (let k = 0; k < 4; k++) { const x = -3.4 - k * 2.1; b.tri([x, 0.024, HATCH - 0.42], [x - 0.6, 0.024, HATCH], [x, 0.024, HATCH + 0.42], 0xffd77a, F.EMIT); b.tri([x, 0.024, HATCH + 0.42], [x - 0.6, 0.024, HATCH], [x, 0.024, HATCH - 0.42], 0xffd77a, F.EMIT); }
    // the ceiling: black, long gold troughs of light, and the red alarm line all the way round
    b.quad([x0, CH, z0], [x1, CH, z0], [x1, CH, z1], [x0, CH, z1], 0x201f26, F.STUCCO); K.beams(b, x0, z0, x1, z1, CH, 4.2, 'x', 0x2a2830, 0.32, 0.24);
    for (const x of [-9.4, -5.4, 5.4, 9.4]) for (let z = z0 + 5; z < z1 - 1; z += 4.2) { b.boxMM(x - 0.09, CH - 0.5, z - 1.4, x + 0.09, CH - 0.4, z + 1.4, GOLD, F.METAL); b.boxMM(x - 0.06, CH - 0.53, z - 1.36, x + 0.06, CH - 0.5, z + 1.36, 0xffe2b0, F.EMIT, { bottom: true }); }
    for (const [ax, az, bx, bz] of [[x0, z0, x1, z0 + 0.06], [x0, z1 - 0.06, x1, z1], [x0, z0, x0 + 0.06, z1], [x1 - 0.06, z0, x1, z1]]) b.boxMM(ax, CH - 0.95, az, bx, CH - 0.86, bz, RED, F.EMIT);
    // the core: black stone and gold fins, the elevator in it, EQUALIX CAPITAL above
    for (const s of [-1, 1]) { b.boxMM(s > 0 ? 1.05 : -4.6, 0, z0, s > 0 ? 4.6 : -1.05, CH, zc, INK, F.STONE); for (let k = 0; k < 7; k++) FN.rbox(b, s * (1.5 + k * 0.48) - 0.05, 0, zc, s * (1.5 + k * 0.48) + 0.05, CH, zc + 0.08, 0.02, k % 2 ? GOLD : 0x3a3640, F.METAL); }
    b.boxMM(-1.05, 2.9, z0, 1.05, CH, zc, INK, F.STONE, { bottom: true }); K.onWall(b, 0, z0 + 0.26, 0, () => K.elevator(b, { w: 1.9, h: 2.5, at: '60', col: GOLD, frame: 0x2a262e, lit: 0xffd77a }));
    FN.rbox(b, -4.3, 3.2, zc + 0.04, 4.3, 4.3, zc + 0.16, 0.04, 0x0f0e12, F.METAL); K.onWall(b, 0, zc + 0.16, 0, () => { K.word(b, 'EQUALIX CAPITAL', 0, 3.72, 0.01, 7.8, 0.42, 0xffd77a, true, 2); K.word(b, 'THE HOUSE ALWAYS WHISPERS', 0, 3.38, 0.01, 5.4, 0.15, 0xc9a75a, true); });
    // the stairs down from upstairs
    b.boxMM(DOOR[0] - 1.9, 0, z1 - 1.6, DOOR[0] + 1.9, CH, z1, INK, F.STONE); K.onWall(b, DOOR[0], z1 - 1.6, PI, () => { K.doorSet(b, { w: 1.5, h: 2.35, col: 0x3a3640, frame: GOLD, bar: true }); K.exitSign(b, 2.62, 'STAIRS', 1.1); });
    // six rows of desks: black tops with a gold edge, screens on both sides, every last one of them in the red
    ROWS.forEach((z, r) => {
      for (const s of [-1, 1]) {
        const a = s > 0 ? BLOCK[0] : -BLOCK[1], c = s > 0 ? BLOCK[1] : -BLOCK[0], n = 4, w = (c - a) / n;
        FN.rbox(b, a, 0.72, z - 0.8, c, 0.78, z + 0.8, 0.02, 0x1d1c22, F.WOOD); b.boxMM(a, 0.735, z - 0.81, c, 0.765, z + 0.81, GOLD, F.METAL); b.boxMM(a, 0.1, z - 0.04, c, 1.12, z + 0.04, 0x3a3944, F.CARPET); b.boxMM(a, 1.12, z - 0.05, c, 1.16, z + 0.05, GOLD, F.METAL);
        for (const e of [a + 0.04, c - 0.04, a + (c - a) / 2]) b.boxMM(e - 0.04, 0, z - 0.76, e + 0.04, 0.72, z + 0.76, 0x26252c, F.METAL);
        for (let i = 0; i < n; i++) for (const q of [-1, 1]) {
          const x = a + (i + 0.5) * w, k = r * 11 + i * 5 + (q > 0 ? 3 : 0) + (s > 0 ? 7 : 0);
          FN.at(b, x, 0, z + q * 0.1, q > 0 ? 0 : PI, () => { for (const m of [-0.36, 0.36]) chart(b, m, 0.8, 0.02, 0.66, 0.4, k + (m > 0 ? 1 : 0)); b.boxMM(-0.24, 0.78, 0.36, 0.2, 0.795, 0.5, 0x101014); b.boxMM(0.42, 0.78, 0.3, 0.56, 0.84, 0.48, 0x24242c); if (k % 3 === 0) b.cyl(-0.6, 0.78, 0.45, 0.036, 0.09, 12, [0xf4f0e6, 0xd4af37, 0xc4232b][k % 3]); if (k % 4 === 1) b.boxMM(-0.66, 0.78, 0.34, -0.42, 0.8 + (k % 3) * 0.02, 0.62, 0xf4f0e6); });
          const cz = z + q * (1.35 + ((k * 7) % 5) * 0.09), turn = ((k * 13) % 9 - 4) * 0.16; if (k % 5) FN.officeChair(b, x + ((k * 3) % 5 - 2) * 0.1, 0, cz, (q > 0 ? PI : 0) + turn, 0x26252c);
        }
      }
    });
    // paper everywhere: forty people left in a hurry
    for (let i = 0; i < 90; i++) { const x = ((i * 7.31) % 22) - 11, z = ((i * 11.7) % 36) - 17.5, a = i * 1.7, c = Math.cos(a) * 0.14, s = Math.sin(a) * 0.14; if (Math.abs(x) < 9 && Math.abs(x) > 1.9 && ROWS.some((r) => Math.abs(r - z) < 0.9)) continue; b.quad([x - c + s * 1.4, 0.026, z - s - c * 1.4], [x - c - s * 1.4, 0.026, z - s + c * 1.4], [x + c - s * 1.4, 0.026, z + s + c * 1.4], [x + c + s * 1.4, 0.026, z + s - c * 1.4], i % 6 ? 0xf0ebdf : 0xffd9d4); }
    // the east side: a coffee counter nobody has time for, a wall of prices, boxes already packed
    FN.rbox(b, x1 - 1.0, 0, -6, x1 - 0.1, 1.06, 3, 0.04, 0x26252c, F.WOOD); FN.rbox(b, x1 - 1.06, 1.06, -6.05, x1 - 0.06, 1.1, 3.05, 0.02, 0xefe9dc, F.STONE); for (let k = 0; k < 6; k++) b.cyl(x1 - 0.5, 1.1, -5.4 + k * 0.32, 0.04, 0.1, 12, 0xf4f0e6); FN.rbox(b, x1 - 0.85, 1.1, -2.6, x1 - 0.3, 1.62, -1.9, 0.05, 0xc4232b, F.METAL); FN.at(b, x1 - 0.55, 1.1, 1.6, 0, () => { for (let k = 0; k < 7; k++) b.sphere(Math.cos(k) * 0.12, 0.08 + (k > 4 ? 0.1 : 0), Math.sin(k) * 0.12, 0.075, 0.075, 0.075, 12, 8, [0xff9a3d, 0x9bd35a, 0xd8433b][k % 3]); });
    for (const [x, z, n] of [[-11.2, 14.4, 3], [-10.5, 16.8, 2], [11.0, 10.2, 2], [-11.4, 2.6, 2]]) for (let k = 0; k < n; k++) { b.boxMM(x - 0.26, k * 0.32, z - 0.2, x + 0.26, 0.29 + k * 0.32, z + 0.2, 0xc49a6c); b.boxMM(x - 0.28, 0.22 + k * 0.32, z - 0.22, x + 0.28, 0.31 + k * 0.32, z + 0.22, 0xb98a56); b.boxMM(x - 0.12, 0.08 + k * 0.32, z + 0.2, x + 0.12, 0.18 + k * 0.32, z + 0.205, 0xf6f2ea); }
    for (const [x, z] of [[-11.2, z1 - 1.3], [11.2, z0 + 1.6], [-11.2, z0 + 1.6]]) K.planter(b, x, z, 0.9, 0.62, GOLD, 2.4);
    // the hatch: one pane of the west side in a yellow frame. It opens
    FN.at(b, x0 + 0.12, 0, HATCH, PI / 2, () => { for (const s of [-1, 1]) { b.boxMM(s * 1.36 - 0.12, 0, -0.06, s * 1.36 + 0.12, 3.0, 0.16, 0xf2b51d, F.METAL); for (let k = 0; k < 6; k++) b.boxMM(s * 1.36 - 0.121, 0.1 + k * 0.5, 0.16, s * 1.36 + 0.121, 0.32 + k * 0.5, 0.164, INK); } b.boxMM(-1.48, 2.75, -0.06, 1.48, 3.05, 0.16, 0xf2b51d, F.METAL); K.word(b, 'WINDOW CLEANERS', 0, 2.83, 0.166, 2.5, 0.15, INK, false); b.boxMM(-1.24, 0.7, 0, 1.24, 0.8, 0.14, 0xf2b51d, F.METAL); b.boxMM(-0.16, 1.5, 0.02, 0.16, 1.58, 0.12, 0xc4232b, F.METAL); });
  }));
  const [ax, az] = poiToWorld(fr, x0, z0), [bx, bz] = poiToWorld(fr, x1, z1);
  return { b, glassGeo: g.build(), cols, spots: [], lights, y: Y, H: CH, spawn: poiToWorld(fr, DOOR[0], DOOR[1] - 0.6), spawnYaw: H.yaw + PI, mood: { sky: 0xffd9cc, amb: 0.8, lamp: 0xffd8b0, pow: 1.0, tint: [1.0, 0.82, 0.75] }, floorRef: { y: Y, x0: Math.min(ax, bx), x1: Math.max(ax, bx), z0: Math.min(az, bz), z1: Math.max(az, bz) } };
}
// a price falling off a cliff: 0..n decides how steep
function chart(b, x, y, z, w, h, k) {
  FN.rbox(b, x - w / 2, y, z, x + w / 2, y + h, z + 0.03, 0.01, 0x0c0c10, F.METAL); b.boxMM(x - 0.03, y - 0.08, z - 0.01, x + 0.03, y, z + 0.02, 0x15151a); const X = (q) => x - w / 2 + 0.03 + q * (w - 0.06), V = (q) => y + 0.04 + q * (h - 0.08), zz = z + 0.032;
  b.quad([X(0), V(0), zz], [X(1), V(0), zz], [X(1), V(1), zz], [X(0), V(1), zz], 0x2a0a0c, F.EMIT); let p = 0.86; for (let i = 0; i < 7; i++) { const q = Math.max(0.06, p - (((k * 7 + i * 13) % 10) - 1.5) * 0.03); b.quad([X(i / 7), V(q) - 0.008, zz + 0.002], [X((i + 1) / 7), V(q) - 0.008 - 0.0, zz + 0.002], [X((i + 1) / 7), V(q) + 0.008, zz + 0.002], [X(i / 7), V(p) + 0.008, zz + 0.002], RED, F.EMIT); p = q; } b.quad([X(0.03), V(0.06), zz + 0.002], [X(0.34), V(0.06), zz + 0.002], [X(0.34), V(0.2), zz + 0.002], [X(0.03), V(0.2), zz + 0.002], 0xff8a80, F.EMIT);
}

// ---------------------------------------------------------------- the ring over the aisle: EQX and where it's going
export function ticker(scene) {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 64; const c = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv); tex.wrapS = THREE.RepeatWrapping; tex.repeat.x = 2;
  const g = new THREE.Group(), b = new GeoBuilder(), R = 2.7;
  for (const y of [-0.06, 0.8]) for (let k = 0; k < 40; k++) { const a = k / 40 * PI * 2, e = (k + 1) / 40 * PI * 2, p = (q, r, h) => [Math.cos(q) * r, h, Math.sin(q) * r]; b.quad(p(a, R + 0.08, y + 0.07), p(e, R + 0.08, y + 0.07), p(e, R - 0.08, y + 0.07), p(a, R - 0.08, y + 0.07), GOLD, F.METAL); b.quad(p(a, R + 0.08, y), p(e, R + 0.08, y), p(e, R + 0.08, y + 0.07), p(a, R + 0.08, y + 0.07), GOLD, F.METAL); b.quad(p(e, R + 0.08, y), p(a, R + 0.08, y), p(a, R + 0.08, y + 0.07), p(e, R + 0.08, y + 0.07), GOLD, F.METAL); b.quad(p(a, R - 0.08, y), p(e, R - 0.08, y), p(e, R + 0.08, y), p(a, R + 0.08, y), GOLD, F.METAL); }
  for (const s of [-1, 1]) { b.boxMM(s * R - 0.16, 0.84, -0.16, s * R + 0.16, 1.14, 0.16, 0x3a3640, F.METAL); b.boxMM(s * R - 0.09, 0.94, 0.16, s * R + 0.09, 1.04, 0.18, RED, F.EMIT); b.boxMM(s * R - 0.09, 0.94, -0.18, s * R + 0.09, 1.04, -0.16, RED, F.EMIT); }
  g.add(new THREE.Mesh(b.build(), MAT.city)); const band = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.78, 48, 1, true), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, toneMapped: false })); band.position.y = 0.42; g.add(band);
  const cb = new GeoBuilder(); for (const s of [-1, 1]) cb.cyl(s * R, 1.14, 0, 0.018, 1.0, 6, 0xb7bcc2, F.METAL); const cab = new THREE.Mesh(cb.build(), MAT.city); g.add(cab); g.visible = false; scene.add(g);
  const draw = (v) => { c.fillStyle = '#12060a'; c.fillRect(0, 0, 1024, 64); c.font = '700 40px Oswald, sans-serif'; c.textBaseline = 'middle'; c.fillStyle = '#ff4a3f'; c.fillText(`EQX  ▼ ${v.toFixed(2)}`, 24, 34); c.fillStyle = '#ffd77a'; c.fillText('EQUALIX CAPITAL', 330, 34); c.fillStyle = '#ff4a3f'; c.fillText('TRADING HALTED', 700, 34); tex.needsUpdate = true; };
  draw(118.4); return { g, tex, cab, draw, R };
}

// ---------------------------------------------------------------- the lift: an aluminium cradle on two cables, 8 m along the wall
export const LIFT = { len: 7.6, wid: 2.7 };
export function liftMesh(scene) {
  const b = new GeoBuilder(), W = LIFT.wid / 2, L = LIFT.len / 2, AL = 0xc3c8ce, Y = 0xf2b51d, DK = 0x3a3c42;
  for (let z = -L; z < L - 0.01; z += 0.475) b.boxMM(-W, -0.07, z + 0.012, W, 0, z + 0.463, z / 0.95 % 1 ? 0x9aa0a6 : 0xaab0b6, F.METAL, { bottom: true }); b.boxMM(-W - 0.03, -0.2, -L, -W + 0.05, 0.02, L, Y, F.METAL, { bottom: true }); b.boxMM(W - 0.05, -0.2, -L, W + 0.03, 0.02, L, Y, F.METAL, { bottom: true }); for (const s of [-1, 1]) b.boxMM(-W, -0.2, s * L - 0.05, W, 0.02, s * L + 0.05, Y, F.METAL, { bottom: true });
  // rails: high on the street side and the ends, low towards the building
  for (const [x0, z0, x1, z1, hs] of [[-W, -L, -W, L, [0.14, 0.55, 0.98]], [-W, -L, W, -L, [0.14, 0.55, 0.98]], [-W, L, W, L, [0.14, 0.55, 0.98]], [W, -L, W, L, [0.14, 0.7]]]) for (const h of hs) b.boxMM(Math.min(x0, x1) - 0.022, h - 0.022, Math.min(z0, z1) - 0.022, Math.max(x0, x1) + 0.022, h + 0.022, Math.max(z0, z1) + 0.022, h > 0.6 ? Y : AL, F.METAL, { bottom: true });
  for (let z = -L; z <= L + 0.01; z += L / 2) { b.boxMM(-W - 0.025, 0, z - 0.025, -W + 0.025, 1.0, z + 0.025, AL, F.METAL); b.boxMM(W - 0.025, 0, z - 0.025, W + 0.025, 0.72, z + 0.025, AL, F.METAL); }
  // the sign on the outside, for the people down there
  b.boxMM(-W - 0.07, 0.2, -L + 0.7, -W - 0.03, 0.86, L - 0.7, 0xf6f2ea); FN.at(b, -W - 0.072, 0, 0, -PI / 2, () => { K.word(b, 'SQUEAKY & SONS', 0, 0.5, 0, 5.2, 0.27, 0x1d4f8a, false); K.word(b, 'WINDOWS SINCE 1971. STILL NOT DONE.', 0, 0.28, 0, 4.8, 0.12, 0xc4232b, false); });
  // a winch at each end: a frame over the deck with the motor in it, the cable going up
  for (const s of [-1, 1]) { const z = s * (L - 0.42); for (const x of [-0.42, 0.42]) b.boxMM(x - 0.04, 0, z - 0.04, x + 0.04, 2.55, z + 0.04, Y, F.METAL); b.boxMM(-0.46, 2.5, z - 0.06, 0.46, 2.62, z + 0.06, Y, F.METAL, { bottom: true }); FN.rbox(b, -0.3, 1.62, z - 0.2, 0.3, 2.06, z + 0.2, 0.04, DK, F.METAL); b.cyl(-0.34, 1.84, z, 0.17, 0.68, 20, 0x8a9096, F.METAL, 'x'); b.boxMM(-0.24, 1.0, z - 0.1, 0.24, 1.4, z + 0.1, 0xc3c8ce, F.METAL); b.boxMM(-0.1, 1.2, z - s * 0.1 - 0.012, 0.02, 1.3, z - s * 0.1 + 0.012, 0x3dff8b, F.EMIT); b.boxMM(0.06, 1.2, z - s * 0.1 - 0.012, 0.18, 1.3, z - s * 0.1 + 0.012, RED, F.EMIT); for (let k = 0; k < 4; k++) b.boxMM(-0.421 - 0.04, 0.2 + k * 0.6, z - 0.045, -0.379, 0.45 + k * 0.6, z + 0.045, INK); }
  // buckets, squeegees, a lunch
  for (const [x, z, c] of [[0.95, -1.6, 0x2f7fb8], [0.98, 1.9, 0xc4232b], [0.7, 2.3, 0x2f7fb8]]) { b.cyl(x, 0, z, 0.16, 0.32, 16, c, 255, 'y', 0.2); b.cyl(x, 0.24, z, 0.17, 0.02, 16, 0xbfe6ff, F.GLASS); } for (const z of [-0.6, 0.5]) { b.push(new THREE.Matrix4().makeTranslation(1.16, 0.05, z).multiply(new THREE.Matrix4().makeRotationZ(-0.14))); b.cyl(0, 0, 0, 0.014, 1.35, 8, Y); b.boxMM(-0.02, 1.33, -0.2, 0.02, 1.39, 0.2, DK, F.RUBBER); b.pop(); } FN.rbox(b, 0.7, 0, -2.6, 1.05, 0.24, -2.2, 0.04, 0x2a7a5a, F.METAL);
  const g = new THREE.Group(); g.add(new THREE.Mesh(b.build(), MAT.city));
  const cb = new GeoBuilder(); cb.cyl(0, 0, 0, 0.022, 1, 6, 0x2a2c30, F.METAL); const cg = cb.build(), cables = [-1, 1].map((s) => { const m = new THREE.Mesh(cg, MAT.city); m.position.set(0, 2.6, s * (L - 0.42)); m.frustumCulled = false; g.add(m); return m; });
  // the clutch on the far winch: this is the red thing
  const rb = new GeoBuilder(); rb.cyl(-0.5, 0, 0, 0.3, 0.16, 24, 0xc4232b, F.METAL, 'x'); rb.cyl(-0.53, 0, 0, 0.2, 0.22, 20, RED, F.EMIT, 'x'); rb.cyl(0.34, 0, 0, 0.3, 0.16, 24, 0xc4232b, F.METAL, 'x'); rb.cyl(0.31, 0, 0, 0.2, 0.22, 20, RED, F.EMIT, 'x'); const clutch = new THREE.Mesh(rb.build(), MAT.city); clutch.position.set(0, 1.84, L - 0.42); g.add(clutch);
  g.visible = false; scene.add(g); return { g, cables, clutch };
}
export function liftPlan() {
  const W = LIFT.wid / 2 - 0.12, L = LIFT.len / 2 - 0.12, z = L - 0.3;
  return { floors: [[-L, L, W, W, 0, 0]], walls: [[-0.46, 0.46, -z - 0.24, -z + 0.2, 0, 2.6], [-0.46, 0.46, z - 0.2, z + 0.24, 0, 2.6]], seats: [] };
}
export function rope(scene) { const b = new GeoBuilder(); b.cyl(0, 0, 0, 0.03, 1, 6, 0x15161a, F.RUBBER); const m = new THREE.Mesh(b.build(), MAT.city); m.frustumCulled = false; m.visible = false; scene.add(m); return m; }

// ---------------------------------------------------------------- the aquarium, after: an empty tank and the water on the floor
export function flood(scene, H, Y) {
  const fr = frameOf(H), x0 = -(H.W / 2 - 0.65), ax = x0 + 1.2, g = new THREE.Group(), b = new GeoBuilder();
  local(b, fr, () => FN.at(b, 0, Y, 0, 0, () => { b.boxMM(ax - 0.53, 0.6, -8.98, ax + 0.43, 3.62, 8.98, 0x10202c, F.STONE); K.onWall(b, ax + 0.43, 0, PI / 2, () => { b.boxMM(-8.9, 0.62, 0, 8.9, 0.86, 0.06, 0xc9b98a); for (let i = 0; i < 26; i++) { const x = -8.6 + i * 0.68, h = 0.1 + ((i * 7) % 5) * 0.09; b.sphere(x, 0.86, 0.05, 0.16 + (i % 3) * 0.05, h, 0.05, 10, 7, [0xff6a8a, 0x35c6a4, 0xffb04a, 0x9a5ad8][i % 4]); } for (let i = 0; i < 18; i++) { const x = -8.8 + i, w = 0.12 + (i % 4) * 0.1; b.tri([x - w, 3.6, 0.08], [x + w, 3.6, 0.08], [x + (i % 3 - 1) * 0.2, 3.6 - 0.35 - (i % 5) * 0.16, 0.08], 0xbfe6ff, F.GLASS); b.tri([x - w, 0.64, 0.1], [x + (i % 3 - 1) * 0.16, 0.9 + (i % 4) * 0.14, 0.1], [x + w, 0.64, 0.1], 0xbfe6ff, F.GLASS); } }); }));
  g.add(new THREE.Mesh(b.build(), MAT.city)); const m = glowMat(0x3f8fc4, { transparent: true }); m.uniforms.uAlpha.value = 0.5; m.uniforms.uAmt.value = 0.55;
  const w = new THREE.Mesh(new THREE.CircleGeometry(1, 40), m); w.rotation.x = -PI / 2; const p = xz(fr, ax + 0.6, 0); w.position.set(p.x, Y + 0.045, p.z); w.scale.set(0.01, 0.01, 1); w.renderOrder = 3; g.add(w); g.visible = false; scene.add(g);
  return { g, water: w, x: p.x, z: p.z, side: ax };
}

// ---------------------------------------------------------------- by the window: Jeffery's safe (its door swings) and his telescope
export function safeProp(scene, H, Y) {
  const fr = frameOf(H), z1 = H.D / 2 - 0.65, at = [6.4, z1 - 1.0], g = new THREE.Group(), p = xz(fr, at[0], at[1]); g.position.set(p.x, Y, p.z); g.rotation.y = H.yaw + PI; // +z = into the room
  const b = new GeoBuilder(), W = 0.72, D = 0.46, T = 1.62, BLK = 0x1b1a20;
  FN.rbox(b, -W - 0.1, 0, -D - 0.06, W + 0.1, 0.12, D + 0.06, 0.03, GOLD, F.METAL); FN.rbox(b, -W, 0.12, -D, W, T, -D + 0.1, 0.02, BLK, F.METAL); for (const s of [-1, 1]) FN.rbox(b, s > 0 ? W - 0.12 : -W, 0.12, -D, s > 0 ? W : -W + 0.12, T, D, 0.02, BLK, F.METAL); FN.rbox(b, -W, T - 0.12, -D, W, T, D, 0.02, BLK, F.METAL); FN.rbox(b, -W, 0.12, -D, W, 0.24, D, 0.02, BLK, F.METAL); FN.rbox(b, -W - 0.04, T, -D - 0.04, W + 0.04, T + 0.07, D + 0.04, 0.02, GOLD, F.METAL);
  // inside: oxblood velvet, a light, six slots the shape of something that isn't there
  b.boxMM(-W + 0.12, 0.24, -D + 0.1, W - 0.12, T - 0.12, -D + 0.12, 0x5a1c26, F.CLOTH); b.boxMM(-W + 0.14, T - 0.15, -D + 0.14, W - 0.14, T - 0.13, D - 0.1, 0xffe2b0, F.EMIT, { bottom: true });
  for (const y of [0.42, 0.88]) { FN.rbox(b, -W + 0.12, y, -D + 0.12, W - 0.12, y + 0.05, D - 0.14, 0.01, 0x7a2f38, F.CLOTH); for (const x of [-0.36, 0, 0.36]) { b.boxMM(x - 0.14, y + 0.05, -0.2, x + 0.14, y + 0.054, 0.2, 0x2c0d13, F.CLOTH); K.onWall(b, x, 0.27, 0, () => K.word(b, String((y > 0.6 ? 1 : 4) + Math.round(x / 0.36) + 1), 0, y + 0.0, 0.055, 0.1, 0.05, 0xffd77a, true)); } }
  g.add(new THREE.Mesh(b.build(), MAT.city));
  const d = new GeoBuilder(); FN.rbox(d, 0, 0.14, -0.05, 2 * W, T - 0.02, 0.09, 0.03, BLK, F.METAL); FN.rbox(d, 0.08, 0.22, 0.09, 2 * W - 0.08, T - 0.1, 0.105, 0.01, 0x26242c, F.METAL); for (let k = 0; k < 24; k++) { const a = k / 24 * PI * 2, e = (k + 1) / 24 * PI * 2, q = (r, t) => [W + Math.cos(t) * r, 1.0 + Math.sin(t) * r, 0.112]; d.quad(q(0.3, a), q(0.3, e), q(0.27, e), q(0.27, a), GOLD, F.METAL); }
  K.word(d, 'E', W, 0.82, 0.112, 0.34, 0.36, 0xffd77a, true, 2); d.cyl(W, 0.52, 0.1, 0.09, 0.07, 24, GOLD, F.METAL, 'z'); for (let k = 0; k < 4; k++) { d.push(new THREE.Matrix4().makeTranslation(W, 0.52, 0.17).multiply(new THREE.Matrix4().makeRotationZ(k * PI / 4))); d.boxMM(-0.17, -0.014, 0, 0.17, 0.014, 0.03, GOLD, F.METAL); d.pop(); } for (const y of [0.4, 0.9, 1.3]) d.cyl(2 * W, y, 0.02, 0.03, 0.07, 12, 0xc3c8ce, F.METAL, 'x');
  const hinge = new THREE.Group(); hinge.position.set(-W, 0, D); hinge.add(new THREE.Mesh(d.build(), MAT.city)); g.add(hinge);
  const t = new GeoBuilder(), tp = [-(-2.2 - at[0]), -(z1 - 1.25 - at[1])]; for (let k = 0; k < 3; k++) { const a = k / 3 * PI * 2 + 0.5; t.push(new THREE.Matrix4().makeTranslation(tp[0], 1.12, tp[1]).multiply(new THREE.Matrix4().makeRotationY(-a)).multiply(new THREE.Matrix4().makeRotationZ(0.36))); t.cyl(0, -1.18, 0, 0.022, 1.2, 8, 0x5a3a24, F.WOOD); t.pop(); }
  t.sphere(tp[0], 1.16, tp[1], 0.07, 0.07, 0.07, 14, 10, GOLD, F.METAL); t.push(new THREE.Matrix4().makeTranslation(tp[0], 1.3, tp[1]).multiply(new THREE.Matrix4().makeRotationX(-0.16))); t.cyl(0, 0, -0.62, 0.075, 0.8, 20, GOLD, F.METAL, 'z', 0.06); t.cyl(0, 0, 0.18, 0.05, 0.34, 16, 0x5a3a24, F.WOOD, 'z'); t.cyl(0, 0, 0.5, 0.036, 0.1, 14, GOLD, F.METAL, 'z'); t.cyl(0, 0, -0.66, 0.088, 0.06, 20, 0x5a3a24, F.WOOD, 'z'); t.pop(); g.add(new THREE.Mesh(t.build(), MAT.city));
  g.visible = false; scene.add(g); return { g, hinge, at };
}
// a trestle across the road: it flies when you hit it
export function trestle() {
  const b = new GeoBuilder(); for (const s of [-1, 1]) { b.push(new THREE.Matrix4().makeTranslation(s * 0.95, 0, 0)); for (const q of [-1, 1]) { b.push(new THREE.Matrix4().makeRotationX(q * 0.26)); b.boxMM(-0.04, 0, -0.03, 0.04, 1.05, 0.03, 0xe8e4d8); b.pop(); } b.cyl(0, 1.02, 0, 0.08, 0.14, 12, 0xffa820, F.EMIT); b.pop(); }
  for (const y of [0.42, 0.78]) for (let k = 0; k < 8; k++) b.boxMM(-1.2 + k * 0.3, y, -0.03, -0.9 + k * 0.3, y + 0.2, 0.03, k % 2 ? 0xf4f0e6 : 0xf0562a, 255, { bottom: true }); return new THREE.Mesh(b.build(), MAT.city);
}
