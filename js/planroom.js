// The rooms heists get planned in: one per job, each with its own walls, light and things lying around, the plan on the
// wall and a model of the target on the table. The lobby (lobby.js) puts the crew in it.
import * as THREE from './three.js';
import { G } from './game.js';
import { GeoBuilder, F } from './models.js';
import { MAT } from './render.js';
import { SignBuilder } from './signs.js';
import { WORLD } from './map.js';
import { at, rbox, sofa, armchair, officeChair, table, rug, plant, floorLamp, pendant, shelf, barCart } from './furniture.js';
import * as K from './inkit.js';

export const OX = 9700, OZ = 0;                            // far outside the map, like the other interiors
const X0 = -6.4, X1 = 6.4, Z0 = -4.6, Z1 = 7.6;
// where the crew ends up: [x, z, yaw, what they do, their style, how they walk there]
export const SPOTS = [
  [0.5, -2.35, 0, 'talk', 3, [[2.9, 0.9], [2.9, -2.35]]],
  [2.5, -1.25, -1.0, 'listen', 1, [[3.2, 0.6]]],
  [-1.4, -1.0, 0.95, 'think', 0, [[1.4, 1.2], [-1.5, 0.4]]],
  [5.4, -2.7, -Math.PI / 2, 'sit', 1, [[4.3, 0], [4.4, -2.7]]],
  [2.0, -3.5, -0.2, 'listen', 0, [[3.5, 0.4], [3.3, -3.2]]],
  [5.4, -1.75, -Math.PI / 2, 'sittalk', 0, [[4.3, 0], [4.5, -1.75]]],
  [-0.35, 0.75, 0.35, 'smoke', 0, [[1.4, 1.4]]],
  [3.4, 0.1, -0.85, 'guard', 0, []],
];
export const DOOR = [6.0, 1.9];

const ROOMS = {
  casino: 'loft', spree: 'garage', gov: 'ops', mil: 'bunker', island: 'office', van: 'office', bunker: 'sub', ai: 'ops', mia: 'ops',
};
const MOOD = {
  loft: { sky: 0xffb9a6, amb: 0.85, lamp: 0xffa877, pow: 0.85, tint: [1.0, 0.82, 0.86] },
  garage: { sky: 0xffe2bd, amb: 1.0, lamp: 0xffc98a, pow: 0.9, tint: [1.0, 0.95, 0.86] },
  ops: { sky: 0xb9d2f2, amb: 0.85, lamp: 0xd6e6ff, pow: 0.75, tint: [0.78, 0.9, 1.08] },
  bunker: { sky: 0xd9dcb4, amb: 0.8, lamp: 0xffd9a0, pow: 0.8, tint: [0.92, 0.94, 0.76] },
  office: { sky: 0xd9c4f2, amb: 0.9, lamp: 0xffc9a0, pow: 0.8, tint: [0.94, 0.86, 1.02] },
  sub: { sky: 0x9ccbe0, amb: 0.75, lamp: 0xff9a7a, pow: 0.75, tint: [0.72, 0.88, 1.0] },
};

// ---------------------------------------------------------------- the shells
function shell(b, H, o) {
  K.floor(b, X0, Z0, X1, Z1, 0.02, o.floor, o.floorF);
  b.boxMM(X0 - 0.3, H, Z0 - 0.3, X1 + 0.3, H + 0.25, Z1 + 0.3, o.ceil, 255, { bottom: true });
  b.boxMM(X0 - 0.3, 0, Z0 - 0.3, X1 + 0.3, H, Z0, o.wall, o.wallF); b.boxMM(X0 - 0.3, 0, Z1, X1 + 0.3, H, Z1 + 0.3, o.wall, o.wallF);
  b.boxMM(X0 - 0.3, 0, Z0, X0, H, Z1, o.wall, o.wallF); b.boxMM(X1, 0, Z0, X1 + 0.3, H, Z1, o.wall, o.wallF);
}
const BACK = (b, x, fn) => K.onWall(b, x, Z0, 0, fn), RIGHT = (b, z, fn) => K.onWall(b, X1, z, -Math.PI / 2, fn), LEFT = (b, z, fn) => K.onWall(b, X0, z, Math.PI / 2, fn);
// steel-framed factory windows with the city behind them (the picture is hung behind by build())
function factoryWindow(b, w, y0, y1, nx, ny, c = 0x1c1a20) { for (let i = 0; i <= nx; i++) b.boxMM(-w / 2 + i * w / nx - 0.025, y0, 0, -w / 2 + i * w / nx + 0.025, y1, 0.07, c, F.METAL); for (let j = 0; j <= ny; j++) b.boxMM(-w / 2, y0 + j * (y1 - y0) / ny - 0.025, 0, w / 2, y0 + j * (y1 - y0) / ny + 0.025, 0.07, c, F.METAL); b.boxMM(-w / 2 - 0.12, y0 - 0.12, 0, w / 2 + 0.12, y0 - 0.03, 0.22, 0xb9a48c, F.STONE); }
const duffel = (b, x, y, z, a, c = 0x24242c) => at(b, x, y, z, a, () => { rbox(b, -0.36, 0, -0.17, 0.36, 0.34, 0.17, 0.12, c, F.CLOTH); for (const s of [-1, 1]) b.boxMM(s * 0.16 - 0.02, 0.02, -0.176, s * 0.16 + 0.02, 0.36, 0.176, K.shade(c, 1.6), F.CLOTH); b.boxMM(-0.3, 0.335, -0.008, 0.3, 0.35, 0.008, 0xc9ced4, F.METAL); });
const cash = (b, x, y, z, a, n = 6) => at(b, x, y, z, a, () => { for (let i = 0; i < n; i++) { const c = 0x6fae7c; b.boxMM(-0.24 + (i % 3) * 0.165, ((i / 3) | 0) * 0.035, -0.035, -0.09 + (i % 3) * 0.165, ((i / 3) | 0) * 0.035 + 0.032, 0.035, c); b.boxMM(-0.185 + (i % 3) * 0.165, ((i / 3) | 0) * 0.035, -0.036, -0.145 + (i % 3) * 0.165, ((i / 3) | 0) * 0.035 + 0.033, 0.036, 0xf4f0e6); } });
const laptop = (b, x, y, z, a) => at(b, x, y, z, a, () => { b.boxMM(-0.17, 0, -0.12, 0.17, 0.015, 0.12, 0x9aa0a8, F.METAL); b.push(new THREE.Matrix4().makeTranslation(0, 0.012, -0.12).multiply(new THREE.Matrix4().makeRotationX(-0.28))); b.boxMM(-0.17, 0, -0.01, 0.17, 0.23, 0, 0x9aa0a8, F.METAL); b.quad([-0.155, 0.015, 0.002], [0.155, 0.015, 0.002], [0.155, 0.215, 0.002], [-0.155, 0.215, 0.002], 0x3a4f8a, F.EMIT); b.pop(); });
const mug = (b, x, y, z, c) => { b.cyl(x, y, z, 0.038, 0.09, 12, c); b.cyl(x, y + 0.08, z, 0.033, 0.004, 12, 0x2a1810); };
const papers = (b, x, y, z, n, s = 1) => { for (let i = 0; i < n; i++) at(b, x + ((i * 7) % 5 - 2) * 0.1 * s, y + i * 0.0015, z + ((i * 3) % 4 - 1.5) * 0.09 * s, i * 0.7, () => { b.quad([-0.105, 0, 0.148], [0.105, 0, 0.148], [0.105, 0, -0.148], [-0.105, 0, -0.148], i % 3 === 1 ? 0xbfd4ea : 0xf6f2ea); }); };

function loft(b) { // an old print works in Wynwood: brick, a factory window, pink neon, a poker table
  const H = 4.0; shell(b, H, { floor: 0x7a5236, floorF: F.WOOD, wall: 0x9a5a48, wallF: F.BRICK, ceil: 0x2a2228 });
  K.beams(b, X0, Z0, X1, Z1, H, 2.55, 'z', 0x4a3226, 0.32, 0.24); K.duct(b, 'x', X0, X1, H - 0.52, -4.0, 0.5, 0.32, 0xa8644a); K.pipe(b, 'x', X0, X1, H - 0.4, -3.3, 0.045, 0xb5653f);
  BACK(b, 0, () => { K.skirt(b, 12.8, 0x241c22, 0.18); });
  BACK(b, 5.15, () => { K.flamingo(b, -0.1, 1.3, 0.06, 0.95); });
  RIGHT(b, -2.2, () => { factoryWindow(b, 3.6, 1.0, 3.0, 6, 4); });
  LEFT(b, -1, () => { factoryWindow(b, 5, 1.0, 3.0, 8, 4); });
  sofa(b, 5.62, 0, -2.22, -Math.PI / 2, { w: 2.1, col: 0x7d2348, pillow: 0xf2a35a }); rug(b, 1.6, 0.02, -1.2, 0, 6.6, 3.6, 0x5a1f3c, 0x7d2f52); rug(b, 4.7, 0.024, -2.2, 0, 1.5, 2.6, 0x2a1a2c, 0x4a2a4a);
  floorLamp(b, 5.9, 0, -3.75, 2.3); barCart(b, 4.9, 0, -4.25, 0); plant(b, 5.9, 0, 0.35, { kind: 0, h: 1.5, pot: 0x2a2228 });
  duffel(b, -2.6, 0, -0.1, 0.4, 0x1f1c26); duffel(b, -3.0, 0, 0.5, 1.2, 0x5a1f3c); K.crate(b, -1.35, 0, 1.6, 0.2, 0.9, 0.5, 0.55, 0x6a4a34); mug(b, -1.15, 0.5, 1.55, 0xff5fa2);
  shelf(b, -3.6, 0, -4.4, 0, { w: 1.7, h: 2.1, col: 0x3a2822 });
  return { H, top: 0x4a2e22, win: [[1, -2.2, 3.6, 1.0, 3.0], [-1, -1, 5, 1.0, 3.0]], lamp: 0x1c1a20 };
}
function garage(b) { // a lock-up: roller door, tool chests, tyres, a work light
  const H = 3.7; shell(b, H, { floor: 0x6a6a6e, floorF: F.STONE, wall: 0x8f8a80, wallF: F.STUCCO, ceil: 0x3a3c42 });
  b.boxMM(X0, 0, Z0, X1, 1.15, Z0 + 0.02, 0x2f6a5e); b.boxMM(X0, 1.15, Z0, X1, 1.23, Z0 + 0.025, 0xf2c14e); b.boxMM(X1 - 0.02, 0, Z0, X1, 1.15, Z1, 0x2f6a5e); b.boxMM(X1 - 0.025, 1.15, Z0, X1, 1.23, Z1, 0xf2c14e);
  K.beams(b, X0, Z0, X1, Z1, H, 3.2, 'z', 0x5a5d66, 0.28, 0.16); K.tube(b, -3.4, H, -1.6, 2.4); K.tube(b, 4.4, H, -1.6, 2.4); K.pipe(b, 'x', X0, X1, H - 0.2, -4.2, 0.05, 0xc4232b); K.tray(b, 'x', X0, X1, H - 0.3, -3.5);
  BACK(b, 5.05, () => { K.gunWall(b, 2.0, 1.15); b.boxMM(-0.95, 0, 0, 0.95, 0.95, 0.62, 0xc4232b, F.METAL); b.boxMM(-0.98, 0.95, 0, 0.98, 0.99, 0.66, 0x2a2a30, F.METAL); for (let r = 0; r < 4; r++) for (const s of [-0.48, 0.48]) { b.boxMM(s - 0.44, 0.08 + r * 0.215, 0.62, s + 0.44, 0.27 + r * 0.215, 0.635, 0xd23a3a, F.METAL); b.boxMM(s - 0.3, 0.21 + r * 0.215, 0.635, s + 0.3, 0.232 + r * 0.215, 0.66, 0xd0d4d8, F.METAL); } });
  LEFT(b, -1.4, () => K.rollerDoor(b, 4.2, 2.9, 0xa8adb3, '2'));
  for (let i = 0; i < 4; i++) b.cyl(-3.4, 0.02 + i * 0.23, -3.9, 0.34, 0.21, 22, 0x17171b, F.RUBBER); for (let i = 0; i < 2; i++) b.cyl(-2.65, 0.02 + i * 0.23, -4.05, 0.34, 0.21, 22, 0x17171b, F.RUBBER);
  sofa(b, 5.62, 0, -2.22, -Math.PI / 2, { w: 2.1, col: 0x4a5a5e, pillow: 0xf2c14e }); rug(b, 4.6, 0.02, -2.2, 0, 1.7, 2.6, 0x8a3a2a, 0xc9a24a);
  K.pallet(b, -4.9, -3.6, 0.1, 0); K.crate(b, -1.35, 0, 1.6, 0.25, 0.9, 0.5, 0.55, 0x3a5a7a); duffel(b, -2.6, 0, -0.1, 0.4, 0x2f6a5e); duffel(b, 4.2, 0, 1.0, 1.9, 0x24242c); b.cyl(5.95, 0, 0.1, 0.3, 0.88, 18, 0x2f6fde, F.METAL); for (const y of [0.28, 0.58]) b.cyl(5.95, y, 0.1, 0.312, 0.03, 18, 0x2458b4, F.METAL);
  return { H, top: 0x8a6248, lamp: 0x2f6a5e };
}
function ops(b) { // a rented basement office turned operations room: racks, screens, suits on a rail
  const H = 3.2; shell(b, H, { floor: 0x3a4452, floorF: F.CARPET, wall: 0x4c5868, wallF: F.STUCCO, ceil: 0xb4bac2 });
  K.gridCeil(b, X0, Z0, X1, Z1, H, 1.2, 0x8f969e); for (const [x, z] of [[-3.6, -1.8], [3.9, -1.8], [-3.6, 2.4], [3.9, 2.4]]) K.troffer(b, x, H, z, 1.16, 1.16, 0xcfe0ff);
  b.boxMM(X0, 0, Z0, X1, 1.0, Z0 + 0.02, 0x28323f); b.boxMM(X0, 1.0, Z0, X1, 1.05, Z0 + 0.04, 0x9fc4ff, F.EMIT);
  for (let i = 0; i < 3; i++) K.rack(b, 4.4 + i * 0.64, -4.1, 0, i * 3, 0x5fb0ff);
  RIGHT(b, -2.2, () => { K.videoWall(b, 3, 2, 0.8, 0.48, 1.3); }); LEFT(b, -2.6, () => K.noticeBoard(b, 2.2, 1.1, 1.2));
  // suits and white shirts on a rail
  at(b, -3.5, 0, -3.8, 0.15, () => { for (const s of [-0.9, 0.9]) { b.cyl(s, 0, 0, 0.02, 1.75, 8, 0xc3c8ce, F.METAL); b.boxMM(s - 0.015, 0.02, -0.25, s + 0.015, 0.05, 0.25, 0xc3c8ce, F.METAL); } b.cyl(-0.92, 1.75, 0, 0.018, 1.84, 8, 0xc3c8ce, F.METAL, 'x'); for (let i = 0; i < 8; i++) { const x = -0.76 + i * 0.215, c = [0x161a26, 0x1c2233, 0xf0f2f6, 0x161a26][i % 4]; rbox(b, x - 0.045, 0.78, -0.24, x + 0.045, 1.62, 0.24, 0.04, c, F.CLOTH); b.boxMM(x - 0.005, 1.6, -0.005, x + 0.005, 1.78, 0.005, 0xc3c8ce, F.METAL); if (i % 4 !== 2) b.boxMM(x - 0.05, 1.1, 0.02, x + 0.05, 1.56, 0.26, 0xf0f2f6, F.CLOTH); } });
  sofa(b, 5.62, 0, -2.22, -Math.PI / 2, { w: 2.1, col: 0x2a3444, pillow: 0x5fb0ff }); rug(b, 1.2, 0.02, -1.2, 0, 6, 3.4, 0x2a3442, 0x34414f);
  officeChair(b, -2.7, 0, 0.3, 2.4); K.crate(b, -1.35, 0, 1.6, 0.2, 0.9, 0.5, 0.55, 0x2a3444); duffel(b, 3.0, 0, -3.9, 0.3, 0x161a26); plant(b, 5.9, 0, 0.35, { kind: 1, h: 1.3, pot: 0xe9ecf2 });
  return { H, top: 0x5a6676, topF: F.METAL, lamp: 0x1c2233 };
}
function bunker(b) { // down in the base: ribbed steel, amber light, a map table
  const H = 3.3; shell(b, H, { floor: 0x53564e, floorF: F.WALK, wall: 0x59604e, wallF: 255, ceil: 0x3c4036 });
  for (let x = X0 + 0.4; x < X1; x += 1.05) b.boxMM(x - 0.09, 0, Z0, x + 0.09, H, Z0 + 0.12, 0x49503f, F.METAL); for (const wx of [X0, X1]) for (let z = Z0 + 0.6; z < Z1; z += 1.05) b.boxMM(wx - 0.12, 0, z - 0.09, wx + 0.12, H, z + 0.09, 0x49503f, F.METAL);
  K.beams(b, X0, Z0, X1, Z1, H, 2.1, 'z', 0x3a3f33, 0.24, 0.18); K.pipe(b, 'x', X0, X1, H - 0.12, -4.1, 0.07, 0x7a4a34); K.pipe(b, 'x', X0, X1, H - 0.12, -3.9, 0.045, 0x8a9096); K.tray(b, 'x', X0, X1, H - 0.2, -3.3, [0x24242a, 0x3a5a2a, 0x24242a, 0x8a2a2a]);
  K.hazard(b, X0, Z0, X1, Z0 + 0.25, 0.03);
  BACK(b, 5.0, () => { K.lockers(b, 5, 0x5a6a44, 1.95, true); }); RIGHT(b, 0.5, () => { K.panelBox(b, 0.4, 1.2); }); LEFT(b, -2.6, () => { K.doorSet(b, { w: 1.6, h: 2.2, col: 0x6a7358, n: 2, win: true }); K.plate(b, 'ARMORY', 2.42, 1.4, 0.3, 0xf2e6b0, 0x2a2e22); });
  K.crate(b, -3.4, 0, -4.0, 0, 1.1, 0.55, 0.6); K.crate(b, -3.4, 0.56, -4.0, 0.08, 1.0, 0.5, 0.55, 0x6a7350); K.crate(b, -2.4, 0, -4.05, -0.1, 0.7, 0.45, 0.5, 0x4a5a34); K.crate(b, -1.35, 0, 1.6, 0.2, 0.9, 0.5, 0.55);
  sofa(b, 5.62, 0, -2.22, -Math.PI / 2, { w: 2.1, col: 0x5a6048, pillow: 0x8a5a34 }); duffel(b, 4.2, 0, 1.0, 1.9, 0x3a4030); duffel(b, -2.6, 0, -0.1, 0.4, 0x3a4030);
  return { H, top: 0x4a5040, topF: F.METAL, lamp: 0x3a4030 };
}
function office(b) { // up in the tower: glass, the bay at night, walnut
  const H = 3.3; shell(b, H, { floor: 0x3a3340, floorF: F.STONE, wall: 0x453a4c, wallF: F.STUCCO, ceil: 0x2c2633 });
  BACK(b, 0, () => K.slats(b, 12.8, 0.1, H, 0x5a4030, 0.17)); b.boxMM(X0, H - 0.1, Z0 + 0.06, X1, H - 0.06, Z0 + 0.12, 0xd070ff, F.EMIT, { bottom: true });
  RIGHT(b, 0, () => { factoryWindow(b, 9, 0.12, 3.2, 6, 1, 0x15131a); }); LEFT(b, 0, () => { factoryWindow(b, 9, 0.12, 3.2, 6, 1, 0x15131a); });
  sofa(b, 5.45, 0, -2.22, -Math.PI / 2, { w: 2.1, col: 0xd9cfc4, pillow: 0x8b45ff }); rug(b, 1.5, 0.02, -1.2, 0, 6.8, 3.8, 0x4a3a5c, 0x6a4f80); plant(b, 5.75, 0, -3.9, { kind: 2, h: 2.1, pot: 0x15131a }); barCart(b, 4.55, 0, -4.2, 0); plant(b, 5.8, 0, 0.45, { kind: 0, h: 1.3, pot: 0xe9e2d6 });
  armchair(b, -2.9, 0, 0.2, 1.1, { col: 0x5a4030 }); K.crate(b, -1.35, 0, 1.6, 0.2, 0.9, 0.5, 0.55, 0x24202c); shelf(b, -3.7, 0, -4.35, 0, { w: 1.9, h: 2.3, col: 0x2a2028 }); for (const x of [-3.6, 4.1]) K.troffer(b, x, H, -1.5, 1.8, 0.2, 0xffe0c4);
  return { H, top: 0x5a4030, win: [[1, 0, 9, 0.12, 3.2], [-1, 0, 9, 0.12, 3.2]], lamp: 0xc9a75a };
}
function sub(b) { // aboard the Moray: ribs, portholes, pipes, a sonar screen
  const H = 2.9; shell(b, H, { floor: 0x3a4650, floorF: F.RUBBER, wall: 0x54707c, wallF: 255, ceil: 0x3a4c56 });
  for (let x = X0 + 0.5; x < X1; x += 1.5) { b.boxMM(x - 0.1, 0, Z0, x + 0.1, H, Z0 + 0.22, 0x42606c, F.METAL); b.boxMM(x - 0.1, H - 0.24, Z0, x + 0.1, H, Z1, 0x42606c, F.METAL, { bottom: true }); b.quad([x - 0.1, H - 0.7, Z0 + 0.22], [x + 0.1, H - 0.7, Z0 + 0.22], [x + 0.1, H - 0.24, Z0 + 0.7], [x - 0.1, H - 0.24, Z0 + 0.7], 0x42606c, F.METAL); }
  K.pipe(b, 'x', X0, X1, H - 0.36, -3.4, 0.09, 0xd08a3a); K.pipe(b, 'x', X0, X1, H - 0.34, -3.05, 0.05, 0xb7bcc2); K.pipe(b, 'x', X0, X1, H - 0.4, -2.75, 0.06, 0x8a2a2a);
  for (let i = 0; i < 40; i++) b.quad([X0 + 0.5 + (i % 10) * 1.28 - 0.4, 0.024, Z0 + 1 + ((i / 10) | 0) * 1.6], [X0 + 0.5 + (i % 10) * 1.28 + 0.4, 0.024, Z0 + 1 + ((i / 10) | 0) * 1.6], [X0 + 0.5 + (i % 10) * 1.28 + 0.4, 0.024, Z0 + 0.96 + ((i / 10) | 0) * 1.6], [X0 + 0.5 + (i % 10) * 1.28 - 0.4, 0.024, Z0 + 0.96 + ((i / 10) | 0) * 1.6], 0x24303a);
  const port = (z, side) => (side > 0 ? RIGHT : LEFT)(b, z, () => { b.cyl(0, 1.7, 0, 0.44, 0.1, 28, K.GOLD, F.METAL, 'z'); b.cyl(0, 1.7, 0.1, 0.35, 0.01, 28, 0x0f4a66, F.EMIT, 'z'); b.cyl(-0.08, 1.78, 0.111, 0.2, 0.004, 20, 0x1c6f90, F.EMIT, 'z'); for (let i = 0; i < 8; i++) b.cyl(Math.cos(i * 0.785) * 0.4, 1.7 + Math.sin(i * 0.785) * 0.4, 0.1, 0.022, 0.02, 8, 0x8a7038, F.METAL, 'z'); });
  port(-3.6, 1); port(-0.9, 1); port(-3, -1); port(-0.6, -1); port(2, 1);
  BACK(b, 5.0, () => { b.boxMM(-1.1, 0, 0, 1.1, 0.95, 0.7, 0x2c3f4a, F.METAL); b.boxMM(-1.1, 0.95, 0, 1.1, 2.0, 0.24, 0x24343e, F.METAL); b.cyl(-0.5, 1.5, 0.24, 0.36, 0.02, 32, 0x0a2a24, F.EMIT, 'z'); for (const r of [0.33, 0.22, 0.11]) b.cyl(-0.5, 1.5, 0.255, r, 0.002, 32, r === 0.22 ? 0x0d3a30 : 0x135a48, F.EMIT, 'z'); b.sphere(-0.38, 1.62, 0.262, 0.022, 0.022, 0.006, 8, 5, 0x8affd0, F.EMIT); K.monitor(b, 0.45, 1.25, 0.24, 0.85, 0.52, 4); for (let i = 0; i < 16; i++) b.boxMM(-0.95 + (i % 8) * 0.25, 0.955, 0.36 + ((i / 8) | 0) * 0.16, -0.87 + (i % 8) * 0.25, 0.975, 0.42 + ((i / 8) | 0) * 0.16, [0xff4040, 0x3dff8b, 0xffc040, 0x9fd8ff][i % 4], F.EMIT); });
  rbox(b, 5.1, 0.12, -3.3, 6.2, 0.47, -1.1, 0.06, 0x2a5668, F.CLOTH); rbox(b, 6.0, 0.4, -3.3, 6.3, 1.05, -1.1, 0.08, 0x2a5668, F.CLOTH);
  K.crate(b, -1.35, 0, 1.6, 0.2, 0.9, 0.5, 0.55, 0x3a5a6a); K.crate(b, -3.5, 0, -3.9, 0, 1.0, 0.6, 0.6, 0x3a5a6a); duffel(b, -2.6, 0, -0.1, 0.4, 0x15232c); b.cyl(-2.4, 0, -4.0, 0.12, 0.8, 14, 0xf2b51d, F.METAL); b.cyl(-2.1, 0, -4.05, 0.12, 0.8, 14, 0xf2b51d, F.METAL);
  return { H, top: 0x2c3f4a, topF: F.METAL, lamp: 0x24343e };
}
const SHELLS = { loft, garage, ops, bunker, office, sub };

// ---------------------------------------------------------------- the model on the table (about 1.7 × 0.9 m, y up from the table top)
const dim = (c) => K.shade(c, 0.36);
const palm = (b, x, z, s = 1) => { b.cyl(x, 0, z, 0.006 * s, 0.1 * s, 5, 0x8a6a4a); for (let i = 0; i < 6; i++) { const a = i * 1.05; b.tri([x, 0.1 * s, z], [x + Math.cos(a) * 0.045 * s, 0.085 * s, z + Math.sin(a) * 0.045 * s], [x + Math.cos(a + 0.4) * 0.03 * s, 0.1 * s, z + Math.sin(a + 0.4) * 0.03 * s], 0x3a9a4a, F.LEAF); b.tri([x, 0.1 * s, z], [x + Math.cos(a + 0.4) * 0.03 * s, 0.1 * s, z + Math.sin(a + 0.4) * 0.03 * s], [x + Math.cos(a) * 0.045 * s, 0.085 * s, z + Math.sin(a) * 0.045 * s], 0x2f8a3c, F.LEAF); } };
const block = (b, x, z, w, d, h, c, lit = 0xffd9a0) => { b.boxMM(x - w / 2, 0.012, z - d / 2, x + w / 2, h, z + d / 2, c); for (let y = 0.04; y < h - 0.02; y += 0.035) { b.boxMM(x - w / 2 + 0.01, y, z + d / 2, x + w / 2 - 0.01, y + 0.012, z + d / 2 + 0.002, dim(lit), F.EMIT); b.boxMM(x + w / 2, y, z - d / 2 + 0.01, x + w / 2 + 0.002, y + 0.012, z + d / 2 - 0.01, dim(lit), F.EMIT); } };
const flagPin = (b, x, z, c, h = 0.16) => { b.cyl(x, 0.01, z, 0.003, h, 5, 0xe0e0e4, F.METAL); b.tri([x, h, z], [x + 0.07, h - 0.02, z], [x, h - 0.045, z], dim(c), F.EMIT); b.tri([x, h, z], [x, h - 0.045, z], [x + 0.07, h - 0.02, z], dim(c), F.EMIT); };
const MODELS = {
  casino(b) { b.boxMM(-0.85, 0, -0.44, 0.85, 0.012, 0.44, 0x3a3440); b.boxMM(-0.85, 0.012, 0.24, 0.85, 0.014, 0.42, 0x1c1c22); for (let i = 0; i < 9; i++) b.boxMM(-0.8 + i * 0.19, 0.014, 0.325, -0.7 + i * 0.19, 0.016, 0.335, 0xf2c14e);
    rbox(b, -0.5, 0.012, -0.32, 0.42, 0.13, 0.16, 0.02, 0xf4c6d4); b.boxMM(-0.5, 0.125, 0.155, 0.42, 0.135, 0.17, dim(0xff3f9e), F.EMIT); b.boxMM(-0.44, 0.02, 0.16, 0.36, 0.09, 0.163, dim(0xffc98a), F.EMIT); for (let i = 0; i < 9; i++) b.cyl(-0.46 + i * 0.105, 0.012, 0.185, 0.008, 0.11, 8, 0xffffff);
    for (let i = 0; i < 9; i++) { b.cyl(-0.12, 0.13 + i * 0.045, -0.14, 0.15 - i * 0.004, 0.032, 24, 0xf4c6d4); b.cyl(-0.12, 0.162 + i * 0.045, -0.14, 0.155 - i * 0.004, 0.013, 24, dim(i % 2 ? 0xff8ac4 : 0xffd9a0), F.EMIT); } K.flamingo(b, -0.12, 0.535, -0.14, 0.13, 0xc93a7c); b.boxMM(0.5, 0.012, -0.05, 0.66, 0.014, 0.24, 0x16161a); flagPin(b, 0.58, 0.1, 0x3dff8b); flagPin(b, -0.03, 0.2, 0xffc040, 0.2); for (const x of [-0.72, -0.6, 0.72]) palm(b, x, 0.2, 1.2); palm(b, 0.75, -0.2, 1.4); palm(b, -0.7, -0.25, 1.5); },
  gov(b) { b.boxMM(-0.85, 0, -0.44, 0.85, 0.012, 0.44, 0x3c4654); b.boxMM(-0.5, 0.012, -0.3, 0.5, 0.05, 0.3, 0xd8d2c4); rbox(b, -0.36, 0.05, -0.24, 0.36, 0.2, 0.14, 0.01, 0xe8e2d4); for (let i = 0; i < 9; i++) b.cyl(-0.34 + i * 0.085, 0.05, 0.19, 0.013, 0.14, 10, 0xf6f2e8); b.boxMM(-0.37, 0.19, 0.12, 0.37, 0.22, 0.21, 0xf6f2e8); block(b, 0, -0.06, 0.24, 0.24, 0.66, 0xd9d4c8, 0x9fc4ff); b.boxMM(-0.09, 0.66, -0.15, 0.09, 0.7, 0.03, 0xc9c3b6); b.cyl(0, 0.7, -0.06, 0.004, 0.13, 6, 0xb9bec4, F.METAL); b.sphere(0, 0.835, -0.06, 0.012, 0.012, 0.012, 8, 6, dim(0xff3030), F.EMIT); block(b, -0.67, -0.15, 0.2, 0.3, 0.3, 0x7a8696); block(b, 0.68, -0.18, 0.22, 0.26, 0.38, 0x8a7a70); flagPin(b, 0, 0.27, 0xffc040, 0.18); flagPin(b, 0.42, 0.0, 0x3dff8b, 0.16); },
  spree(b) { b.boxMM(-0.85, 0, -0.44, 0.85, 0.012, 0.44, 0x46484e); b.boxMM(-0.85, 0.012, -0.05, 0.85, 0.015, 0.09, 0x1c1c22); b.boxMM(-0.06, 0.012, -0.44, 0.08, 0.0145, 0.44, 0x1c1c22); [[-0.5, -0.24, 0x2f8a7a, 0x3dffc0], [0.45, -0.24, 0xc94f5a, 0xff8a8a], [-0.45, 0.27, 0xf2b51d, 0xffe08a], [0.5, 0.27, 0x3a6fd0, 0x9fc4ff]].forEach(([x, z, c, e], i) => { rbox(b, x - 0.17, 0.012, z - 0.1, x + 0.17, 0.15, z + 0.1, 0.008, 0xece4d6); b.boxMM(x - 0.175, 0.1, z + 0.1, x + 0.175, 0.13, z + 0.135, c); b.boxMM(x - 0.15, 0.03, z + 0.1, x + 0.15, 0.09, z + 0.103, dim(e), F.EMIT); flagPin(b, x + 0.12, z + 0.04, [0xff3f9e, 0xffc040, 0x3dff8b, 0x9fd8ff][i], 0.27); }); rbox(b, 0.12, 0.02, -0.01, 0.25, 0.075, 0.05, 0.012, 0xd62828); },
  mil(b) { b.boxMM(-0.85, 0, -0.44, 0.85, 0.012, 0.44, 0x5a6048); b.boxMM(-0.8, 0.012, 0.2, 0.8, 0.015, 0.36, 0x2a2c30); for (let i = 0; i < 10; i++) b.boxMM(-0.75 + i * 0.155, 0.015, 0.275, -0.67 + i * 0.155, 0.0165, 0.285, 0xffffff); for (const x of [-0.5, -0.05, 0.4]) { b.boxMM(x - 0.18, 0.012, -0.3, x + 0.18, 0.07, 0.02, 0x7a8068); b.cyl(x, 0.06, -0.3, 0.18, 0.32, 20, 0x8a917a, F.METAL, 'z'); b.boxMM(x - 0.13, 0.014, 0.02, x + 0.13, 0.12, 0.024, dim(0xffcf80), F.EMIT); } b.cyl(0.72, 0.012, -0.2, 0.05, 0.3, 14, 0xd8d8d0, 255, 'y', 0.035); b.cyl(0.72, 0.31, -0.2, 0.075, 0.05, 14, 0x9fd8ff, F.GLASS); K.crate(b, 0.68, 0.012, 0.08, 0.2, 0.09, 0.06, 0.06); flagPin(b, -0.05, 0.1, 0xffc040, 0.22); },
  island(b) { b.boxMM(-0.85, 0, -0.44, 0.85, 0.01, 0.44, 0x145a7a, F.GLASS); b.cyl(0, 0.004, 0, 0.4, 0.02, 30, 0xf0ddb0); b.cyl(-0.3, 0.004, 0.08, 0.2, 0.02, 24, 0xf0ddb0); b.sphere(0.02, 0.012, -0.03, 0.34, 0.1, 0.26, 22, 10, 0x3f8a4a, F.LEAF, 0, 0.5); b.sphere(-0.08, 0.02, -0.1, 0.17, 0.19, 0.15, 16, 9, 0x357a40, F.LEAF, 0, 0.5); rbox(b, 0.06, 0.09, -0.05, 0.27, 0.16, 0.09, 0.01, 0xf6f0e6); b.boxMM(0.08, 0.105, 0.09, 0.25, 0.14, 0.094, dim(0xffd9a0), F.EMIT); b.boxMM(0.38, 0.018, 0.02, 0.68, 0.028, 0.06, 0x8a6a4a); rbox(b, 0.6, 0.012, 0.08, 0.72, 0.045, 0.13, 0.012, 0xffffff); for (const p of [[-0.3, 0.14], [-0.38, 0.02], [0.2, 0.24], [0.32, -0.12], [-0.12, 0.25]]) palm(b, p[0], p[1], 1.2); b.cyl(-0.72, 0.012, -0.24, 0.03, 0.2, 12, 0x24343e, F.METAL, 'x'); flagPin(b, 0.17, 0.02, 0xff3f9e, 0.3); flagPin(b, -0.6, -0.2, 0x3dff8b, 0.15); },
  van(b) { b.boxMM(-0.85, 0, -0.44, 0.85, 0.012, 0.44, 0x46484e); b.boxMM(-0.85, 0.012, -0.1, 0.85, 0.015, 0.14, 0x1c1c22); for (let i = 0; i < 9; i++) b.boxMM(-0.8 + i * 0.19, 0.015, 0.012, -0.7 + i * 0.19, 0.0165, 0.024, 0xf2c14e); rbox(b, -0.16, 0.035, 0.03, 0.14, 0.19, 0.13, 0.012, 0xd9dce0); rbox(b, 0.13, 0.035, 0.035, 0.25, 0.14, 0.125, 0.015, 0xd9dce0); b.boxMM(-0.16, 0.1, 0.129, 0.14, 0.12, 0.132, 0xf2b51d); for (const x of [-0.09, 0.18]) for (const z of [0.03, 0.13]) b.cyl(x, 0.045, z - 0.01, 0.03, 0.02, 14, 0x111114, F.RUBBER, 'z'); block(b, -0.6, -0.28, 0.24, 0.24, 0.34, 0x8a7a8a); block(b, -0.2, -0.3, 0.2, 0.2, 0.48, 0x6a7a8a); block(b, 0.25, -0.28, 0.3, 0.22, 0.26, 0x9a7a6a); block(b, 0.65, -0.3, 0.2, 0.2, 0.55, 0x5a6a8a); rbox(b, -0.62, 0.02, -0.06, -0.44, 0.075, 0.02, 0.018, 0xff3f9e); flagPin(b, 0.45, 0.2, 0xff4050, 0.18); for (const x of [-0.7, -0.3, 0.1, 0.55]) palm(b, x, 0.28, 1.2); },
  bunker(b) { b.boxMM(-0.85, 0, -0.44, 0.85, 0.012, 0.44, 0x24343e); rbox(b, -0.5, 0.012, -0.26, 0.5, 0.17, 0.22, 0.01, 0x3a3f46); for (let i = 0; i < 5; i++) b.boxMM(-0.44 + i * 0.18, 0.035, 0.22, -0.3 + i * 0.18, 0.14, 0.224, dim([0xffcf80, 0xff6a5a, 0xffcf80, 0x9fd8ff, 0xffe08a][i]), F.EMIT); b.boxMM(-0.62, 0.17, -0.34, 0.62, 0.19, 0.3, 0x5a6a52); block(b, 0, -0.05, 0.26, 0.24, 0.8, 0x23262c, 0xff8a7a); b.boxMM(-0.85, 0.19, 0.3, -0.62, 0.195, 0.44, 0x145a7a); for (const p of [[-0.42, 0.2], [0.42, 0.2], [0.5, -0.24]]) at(b, 0, 0.18, 0, 0, () => palm(b, p[0], p[1] - 0.02, 1)); b.cyl(-0.8, 0.06, 0.34, 0.035, 0.26, 14, 0x14202a, F.METAL, 'x'); flagPin(b, 0.36, 0.26, 0xffc040, 0.24); },
};
MODELS.ai = MODELS.gov;
// MIA: three runways, the terminal, the cargo shed in orange, planes at the gates
MODELS.mia = (b) => { b.boxMM(-0.85, 0, -0.44, 0.85, 0.012, 0.44, 0x4d6a44); b.boxMM(-0.78, 0.012, -0.3, 0.78, 0.014, 0.3, 0x8d8b85); for (const z of [-0.37, 0.1, 0.36]) { b.boxMM(-0.8, 0.012, z - 0.035, 0.8, 0.0155, z + 0.035, 0x26282c); for (let i = 0; i < 12; i++) b.boxMM(-0.74 + i * 0.127, 0.0155, z - 0.004, -0.68 + i * 0.127, 0.017, z + 0.004, 0xffffff); for (let i = 0; i < 16; i++) b.boxMM(-0.79 + i * 0.105, 0.0155, z + 0.036, -0.782 + i * 0.105, 0.022, z + 0.042, dim(0xffe9b0), F.EMIT); } rbox(b, -0.2, 0.014, 0.18, 0.5, 0.08, 0.27, 0.02, 0xe8ecef); b.boxMM(-0.18, 0.03, 0.271, 0.48, 0.055, 0.273, dim(0x9fd8ff), F.EMIT); b.boxMM(-0.2, 0.014, -0.16, 0.6, 0.05, -0.11, 0xe8ecef); for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { const x = -0.12 + i * 0.13, z = -0.135 + s * 0.075; b.boxMM(x - 0.007, 0.022, z - 0.035, x + 0.007, 0.036, z + 0.035, 0xffffff); b.boxMM(x - 0.036, 0.025, z - 0.008, x + 0.036, 0.028, z + 0.008, 0xdfe3e6); } rbox(b, -0.7, 0.014, -0.18, -0.38, 0.075, -0.1, 0.006, 0xff8a3a); b.boxMM(-0.7, 0.06, -0.099, -0.38, 0.066, -0.097, dim(0xffd23f), F.EMIT); b.cyl(0.7, 0.014, -0.02, 0.012, 0.24, 10, 0xf4f3ee, 255, 'y', 0.009); b.cyl(0.7, 0.24, -0.02, 0.03, 0.03, 14, dim(0x3fe0ff), F.EMIT); flagPin(b, -0.54, -0.05, 0x3dff8b, 0.2); };

// ---------------------------------------------------------------- the plan on the wall
const PW = 1408, PH = 704, HEX = (c) => '#' + c.toString(16).padStart(6, '0');
function floorPlan(c, lv, line, box) { // the real walls of the level, to scale
  if (!lv || !lv.plan) return null;
  const L = lv.L, k = Math.min(box.w / (L.W + 2), box.h / (L.D + 2)), X = (x) => box.x + box.w / 2 + x * k, Y = (z) => box.y + box.h / 2 + z * k;
  c.fillStyle = 'rgba(255,255,255,0.05)'; c.fillRect(X(-L.W / 2), Y(-L.D / 2), L.W * k, L.D * k);
  c.fillStyle = line; c.globalAlpha = 0.9; for (const r of lv.plan) c.fillRect(X(r[0]), Y(r[1]), Math.max(2, (r[2] - r[0]) * k), Math.max(2, (r[3] - r[1]) * k)); c.globalAlpha = 1;
  return { X, Y, k };
}
function drawPlan(c, S) {
  const plan = S.plan, kind = plan.kind, line = HEX(S.theme.line), H = G.heists;
  const bg = c.createLinearGradient(0, 0, PW, PH); bg.addColorStop(0, HEX(K.shade(S.theme.board, 1.25))); bg.addColorStop(1, HEX(K.shade(S.theme.board, 0.55))); c.fillStyle = bg; c.fillRect(0, 0, PW, PH);
  c.strokeStyle = line; c.globalAlpha = 0.13; c.lineWidth = 1; c.beginPath(); for (let x = 0; x <= PW; x += 44) { c.moveTo(x, 0); c.lineTo(x, PH); } for (let y = 0; y <= PH; y += 44) { c.moveTo(0, y); c.lineTo(PW, y); } c.stroke(); c.globalAlpha = 1;
  const T = (s, x, y, px, col = '#fff', al = 'left', w = 600, font = 'Oswald') => { c.font = `${w} ${px}px ${font}, "Arial Narrow", sans-serif`; c.fillStyle = col; c.textAlign = al; c.textBaseline = 'alphabetic'; c.fillText(s, x, y); };
  const body = '"Barlow Condensed"';
  const dash = (pts, col) => { c.strokeStyle = col; c.lineWidth = 6; c.lineJoin = 'round'; c.lineCap = 'round'; c.setLineDash([16, 14]); c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.stroke(); c.setLineDash([]); const a = pts[pts.length - 2], b = pts[pts.length - 1], g = Math.atan2(b[1] - a[1], b[0] - a[0]); c.fillStyle = col; c.beginPath(); c.moveTo(b[0] + Math.cos(g) * 16, b[1] + Math.sin(g) * 16); c.lineTo(b[0] + Math.cos(g + 2.4) * 18, b[1] + Math.sin(g + 2.4) * 18); c.lineTo(b[0] + Math.cos(g - 2.4) * 18, b[1] + Math.sin(g - 2.4) * 18); c.fill(); };
  const pin = (x, y, s, col = '#ff3f9e') => { c.fillStyle = col; c.beginPath(); c.arc(x, y, 21, 0, 7); c.fill(); c.lineWidth = 3; c.strokeStyle = '#fff'; c.stroke(); T(s, x, y + 9, 24, '#fff', 'center'); };
  const note = (x, y, w, lines, col = '#ffe9a0', rot = 0) => { c.save(); c.translate(x, y); c.rotate(rot); c.shadowColor = 'rgba(0,0,0,0.45)'; c.shadowBlur = 12; c.shadowOffsetY = 5; c.fillStyle = col; c.fillRect(0, 0, w, 22 + lines.length * 29); c.shadowColor = 'transparent'; lines.forEach((l, i) => T(l, 14, 36 + i * 29, 25, '#1c1420', 'left', i ? 500 : 700, body)); c.restore(); };
  T(S.title, 40, 74, 54); c.fillStyle = line; c.fillRect(40, 92, 120, 6); T(S.sub || '', 40, 132, 28, line, 'left', 600, body);
  const map = (x0, z0, x1, z1, bx) => { // a piece of the real city map
    const img = G.minimap && G.minimap.img; if (!img) return null; const s = img.width / (WORLD.maxX - WORLD.minX), pad = 1.35, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; let w = Math.max(420, (x1 - x0) * pad), h = w * bx.h / bx.w; if ((z1 - z0) * pad > h) { h = (z1 - z0) * pad; w = h * bx.w / bx.h; }
    c.save(); c.beginPath(); c.rect(bx.x, bx.y, bx.w, bx.h); c.clip(); c.fillStyle = '#0d3a4a'; c.fillRect(bx.x, bx.y, bx.w, bx.h); c.imageSmoothingEnabled = true; c.drawImage(img, (cx - w / 2 - WORLD.minX) * s, (cz - h / 2 - WORLD.minZ) * s, w * s, h * s, bx.x, bx.y, bx.w, bx.h); c.fillStyle = HEX(S.theme.board); c.globalAlpha = 0.34; c.fillRect(bx.x, bx.y, bx.w, bx.h); c.globalAlpha = 1; c.restore(); c.strokeStyle = line; c.lineWidth = 3; c.strokeRect(bx.x, bx.y, bx.w, bx.h);
    return { X: (wx) => bx.x + ((wx - cx) / w + 0.5) * bx.w, Y: (wz) => bx.y + ((wz - cz) / h + 0.5) * bx.h };
  };
  const loud = plan.approach === 'loud';
  try {
    if (kind === 'casino' || kind === 'gov') {
      const cas = kind === 'casino', site = cas ? H.ensureBOH() : H.ensureGov(), A = site.levels[cas ? 'B1' : 'G2'], V = site.levels[cas ? 'B2' : 'GV'];
      const p = floorPlan(c, A, line, { x: 30, y: 210, w: 560, h: 420 }), q = floorPlan(c, V, line, { x: 620, y: 40, w: 770, h: 610 }); T(cas ? 'B1  STAFF AND SECURITY' : 'G2  SECURITY FLOOR', 44, 196, 25, '#ffffffcc'); T(cas ? 'B2  THE VAULT' : 'GV  THE VAULT', 1372, 686, 25, '#ffffffcc', 'right');
      const P = (m, x, z) => [m.X(x), m.Y(z)];
      if (cas) { dash([[-27, -16], [-12, -16], [10, -16], [23, -14], [23, 14], [27, 16]].map((v) => P(p, ...v)), '#3dff8b'); dash([[32, 23], [22, 23], [0, 23], [0, 12], [0, -3]].map((v) => P(q, ...v)), '#3dff8b'); pin(...P(p, -5.8, -16.7), 'B'); pin(...P(q, 22, 23), 'C'); pin(...P(q, -7.5, -2), '1', '#8b45ff'); pin(...P(q, 7.5, -2), '2', '#8b45ff'); }
      else { dash((loud ? [[-28, -20], [-16, -9], [-3, 0], [12, 0], [28, 4]] : [[-28, -20], [-14, -21.7], [2, -22], [24, -22], [25.5, -16], [28, 2]]).map((v) => P(p, ...v)), '#3dff8b'); dash([[37, 24], [37.5, 10], [29, 6], [10, 6], [0, -5]].map((v) => P(q, ...v)), '#3dff8b'); pin(...P(p, -2, 0), 'B', '#ff4050'); pin(...P(q, 26, 23), 'C', '#ff4050'); pin(...P(q, -9, -4), '1', '#8b45ff'); pin(...P(q, 9, -4), '2', '#8b45ff'); }
      const vx = P(q, 0, cas ? -17 : -19); T('VAULT', vx[0], vx[1] + 14, 44, '#ffcf5c', 'center', 700);
      note(cas ? 40 : 40, 610, 300, loud ? ['Straight down', 'Shutters drop: move'] : ['Panel 1 and 2 together', 'Shut the door after'], '#ffd0e4', -0.03);
    } else if (kind === 'spree') {
      const st = (plan.stores || []).map((id) => G.places.shops.find((s) => s.id === id)).filter(Boolean).map((s) => [s.poi.cx, s.poi.cz]);
      if (st.length) { const xs = st.map((p) => p[0]), zs = st.map((p) => p[1]), m = map(Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs), { x: 420, y: 40, w: 948, h: 624 }); if (m) { const pts = st.map((p) => [m.X(p[0]), m.Y(p[1])]); if (pts.length > 1) dash(pts, '#ffcf5c'); pts.forEach((p, i) => pin(p[0], p[1], String(i + 1))); } }
      note(44, 210, 320, ['Four stores, one run', 'In and out in a minute', 'Lose them before home'], '#ffe9a0', -0.02);
    } else if (kind === 'van') {
      const A = G.map.poi((plan.route || [])[0]), B = G.map.poi((plan.route || [])[1]);
      if (A && B) { const m = map(Math.min(A.cx, B.cx), Math.min(A.cz, B.cz), Math.max(A.cx, B.cx), Math.max(A.cz, B.cz), { x: 420, y: 40, w: 948, h: 624 }); if (m) { dash([[m.X(A.cx), m.Y(A.cz)], [m.X(B.cx), m.Y(B.cz)]], '#ffcf5c'); pin(m.X(A.cx), m.Y(A.cz), 'A'); pin(m.X(B.cx), m.Y(B.cz), 'B', '#8b45ff'); } }
      note(44, 210, 320, ['One truck, two guards', 'Stop it on the road', 'Back doors take a minute'], '#ffe9a0', -0.02);
    } else if (kind === 'island' && G.map.island) {
      const I = G.map.island, x0 = I.x0 !== undefined ? I.x0 : I.x - 200, x1 = I.x1 !== undefined ? I.x1 : I.x + 200, z0 = I.z0 !== undefined ? I.z0 : I.z - 200, z1 = I.z1 !== undefined ? I.z1 : I.z + 200;
      const m = map(x0 - 90, z0 - 40, x1 + 40, z1 + 40, { x: 420, y: 40, w: 948, h: 624 }); if (m) { dash([[m.X(x0 - 150), m.Y(z1)], [m.X(x0 - 30), m.Y((z0 + z1) / 2 + 30)], [m.X((x0 + x1) / 2), m.Y((z0 + z1) / 2)]], '#3dff8b'); pin(m.X((x0 + x1) / 2), m.Y((z0 + z1) / 2), '$', '#ffb020'); }
      note(44, 210, 320, ['Cayo Negro', loud ? 'Hit the beach hard' : 'Stay out of the lights', 'Vault is under the villa'], '#ffe9a0', -0.02);
    } else if (kind === 'bunker') {
      c.fillStyle = 'rgba(255,255,255,0.08)'; c.fillRect(420, 250, 950, 400); c.strokeStyle = line; c.lineWidth = 4; c.strokeRect(860, 40, 170, 210); for (let i = 0; i < 6; i++) for (let j = 0; j < 7; j++) if ((i * 3 + j) % 4) { c.fillStyle = '#ffcf80'; c.fillRect(876 + i * 24, 56 + j * 27, 14, 14); }
      c.beginPath(); c.moveTo(420, 250); c.lineTo(1370, 250); c.stroke(); for (const [x, y, w, h, s] of [[470, 330, 210, 120, 'DOCK'], [680, 330, 170, 120, 'GUARDS'], [850, 330, 190, 120, 'LIFT'], [850, 450, 190, 130, 'CORRIDOR'], [1040, 450, 270, 130, 'VAULT']]) { c.strokeRect(x, y, w, h); T(s, x + w / 2, y + h / 2 + 10, 28, s === 'VAULT' ? '#ffcf5c' : '#ffffffcc', 'center'); }
      dash([[430, 420], [660, 420], [830, 420], [945, 420], [945, 550], [1080, 550]], '#3dff8b'); note(44, 210, 320, ['Under Tores Tower', 'In through the water gate', loud ? 'Rifles from the locker' : 'Take the keycard'], '#ffe9a0', -0.02);
    } else if (kind === 'mia') {
      const N = { x0: -1650, x1: -430 }, X = (x) => 440 + (x + 1700) * 0.68, Y = (z) => 60 + (z + 2260) * 0.46; c.fillStyle = 'rgba(255,255,255,0.07)'; c.fillRect(420, 40, 948, 624); for (const [z, s] of [[-2110, '10/28'], [-1560, '08/26'], [-1300, '09/27']]) { c.fillStyle = 'rgba(0,0,0,0.55)'; c.fillRect(X(N.x0), Y(z) - 13, 1220 * 0.68, 26); c.strokeStyle = '#ffffff'; c.lineWidth = 2; c.setLineDash([16, 12]); c.beginPath(); c.moveTo(X(N.x0) + 10, Y(z)); c.lineTo(X(N.x1) - 10, Y(z)); c.stroke(); c.setLineDash([]); T(s, X(-540), Y(z) - 24, 22, '#ffffff'); }
      c.fillStyle = line; c.globalAlpha = 0.5; c.fillRect(X(-1300), Y(-1845), 660 * 0.68, 20); c.fillRect(X(-900), Y(-1068), 380 * 0.68, 34); c.globalAlpha = 1; c.fillStyle = '#ff9a4a'; c.fillRect(X(-1605), Y(-1850), 200 * 0.68, 26); dash([[424, Y(-2110)], [X(-1300), Y(-2110)], [X(-1300), Y(-1690)], [X(-1500), Y(-1690)], [X(-1500), Y(-1735)]], '#3dff8b'); pin(X(-1500), Y(-1770), 'C4', '#ffb020');
      note(44, 210, 320, ['MIA. Three floors down', 'Vest, uniform, three cards', 'Five cages. On wheels!'], '#ffe9a0', -0.02);
    } else { // a map of somewhere nobody admits to: contour lines and a mark
      c.save(); c.beginPath(); c.rect(420, 40, 948, 624); c.clip(); c.strokeStyle = line; c.lineWidth = 2.5; for (let k = 0; k < 15; k++) { c.globalAlpha = k % 5 ? 0.35 : 0.8; c.beginPath(); for (let i = 0; i <= 60; i++) { const a = i / 60 * Math.PI * 2, r = 40 + k * 40 + Math.sin(a * 3 + k * 0.3) * 18 + Math.sin(a * 5 + 1) * 11; const x = 930 + Math.cos(a) * r * 1.25, y = 340 + Math.sin(a) * r * 0.85; i ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke(); } c.restore(); c.globalAlpha = 1; c.strokeStyle = line; c.strokeRect(420, 40, 948, 624);
      dash([[470, 600], [640, 520], [760, 430], [900, 350]], '#3dff8b'); pin(930, 340, 'X', '#ff4050'); note(44, 210, 320, [S.target || 'Classified', 'No names. No radios.'], '#ffe9a0', -0.02);
    }
  } catch (e) { console.warn('plan', e); }
}

// ---------------------------------------------------------------- build it
let skyTex = null;
export function buildRoom(scene, S) {
  const kind = MODELS[S.plan.kind] ? S.plan.kind : 'mil', name = ROOMS[kind] || 'bunker', b = new GeoBuilder(); b.sg = new SignBuilder();
  const grp = new THREE.Group();
  b.translate(OX, 0, OZ);
  const o = SHELLS[name](b);
  // the table they stand around: the model, paperwork, money, a laptop
  table(b, 0.5, 0, -1.2, 0, { w: 2.7, d: 1.3, h: 0.92, col: o.top, flag: o.topF || F.WOOD, leg: 0x1c1a20 }); rbox(b, -0.7, 0.3, -1.7, 1.7, 0.34, -0.7, 0.01, 0x24202a);
  at(b, 0.5, 0.92, -1.2, 0, () => MODELS[kind](b));
  laptop(b, 1.62, 0.92, -1.0, 0.5); papers(b, -0.62, 0.922, -0.95, 7); mug(b, -0.7, 0.92, -1.55, 0xff5fa2); mug(b, 1.45, 0.92, -1.62, 0xf4f0e6); cash(b, 1.6, 0.92, -1.5, 0.3, 6); duffel(b, -0.1, 0.34, -1.2, 0, 0x2a2a34); K.crate(b, 1.0, 0.34, -1.2, 0, 0.6, 0.34, 0.4, 0x4a4a54);
  for (const x of [-0.35, 1.35]) pendant(b, x, o.H, -1.2, Math.max(0.2, o.H - 2.85), o.lamp, 0.26);
  // the frame of the plan, a picture light over it
  const bh = Math.min(2.3, o.H - 1.02), bw = bh * PW / PH, by = 0.8, bx = 0.75;
  at(b, bx, 0, Z0 + 0.14, 0, () => { rbox(b, -bw / 2 - 0.08, by - 0.08, -0.12, bw / 2 + 0.08, by + bh + 0.08, 0.03, 0.02, 0x15131a, F.METAL); b.boxMM(-bw / 2 - 0.02, by - 0.1, 0.03, bw / 2 + 0.02, by - 0.085, 0.07, S.theme.line, F.EMIT); });
  // the door everybody comes in by
  K.onWall(b, X1, DOOR[1], -Math.PI / 2, () => { K.doorSet(b, { w: 1.1, h: 2.15, col: 0x3a3440, n: 1, win: true }); });
  b.pop();
  const mesh = new THREE.Mesh(b.build(), MAT.city); mesh.matrixAutoUpdate = false; mesh.castShadow = mesh.receiveShadow = true; grp.add(mesh);
  const sg = b.sg.mesh(!!G.R.ultra); if (sg) grp.add(sg);
  const cv = document.createElement('canvas'); cv.width = PW; cv.height = PH; drawPlan(cv.getContext('2d'), S);
  const tex = new THREE.CanvasTexture(cv); tex.anisotropy = 4;
  const pic = new THREE.Mesh(new THREE.PlaneGeometry(bw, bh), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, fog: false })); pic.position.set(OX + bx, by + bh / 2, OZ + Z0 + 0.175); grp.add(pic);
  // the city outside the windows
  const own = [tex];
  if (o.win) {
    if (!skyTex) { skyTex = new THREE.TextureLoader().load('assets/wall-night.jpg'); skyTex.repeat.set(1, 0.42); skyTex.offset.set(0, 0.16); }
    for (const [side, z, w, y0, y1] of o.win) { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, y1 - y0), new THREE.MeshBasicMaterial({ map: skyTex, toneMapped: false, fog: false, color: 0xd8d0e0 })); p.position.set(OX + (side > 0 ? X1 : X0) - side * 0.012, (y0 + y1) / 2, OZ + z); p.rotation.y = -side * Math.PI / 2; grp.add(p); }
  }
  scene.add(grp);
  const redraw = (s) => { drawPlan(cv.getContext('2d'), s); tex.needsUpdate = true; };
  return { mesh: grp, redraw, H: o.H, lights: [OX + 0.5, 3.1, OZ - 0.7, OX + 4.9, o.H - 0.1, OZ - 2.0, OX + 0.8, o.H - 0.1, OZ + 3.4, OX - 3.4, o.H - 0.1, OZ - 1.8], mood: MOOD[name], camMax: 9, name: 'Lobby',
    dispose() { scene.remove(grp); grp.traverse((m) => { if (m.geometry) m.geometry.dispose(); }); for (const t of own) t.dispose(); pic.material.dispose(); } };
}
