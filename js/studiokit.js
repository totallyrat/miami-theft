// Everything you can put down in the Photo Studio (studio.js): shapes, backdrops and signs made here, and all the
// furniture, plants, houses, tools and food the city itself is built from. Every line is one thing:
// id: [name, how it's built, { c: a colour you can change, size: how big it should be (m), text, wall: hangs on a wall }]
import * as THREE from './three.js';
import { G } from './game.js';
import { GeoBuilder, F, NATURE, palm, tree, lamp } from './models.js';
import * as FN from './furniture.js';
import * as K from './inkit.js';
import * as N from './nature.js';
import * as KK from './keykit.js';
import * as MS from './mainstreet.js';
import * as GY from './gymkit.js';
import { STALLS, stall, woodBench, festoon } from './piers.js';
import { STYLES } from './aureliahouses.js';
import { weaponGeo } from './characters.js';
import { hatGeo, HATS } from './hats.js';
import { goodsBuild, KITPIC } from './goods.js';
import { MAT } from './render.js';

const PI = Math.PI, M = F.METAL, E = F.EMIT, W = F.WOOD, C = F.CLOTH, rn = KK.rn;
const dk = (c, k = 0.75) => (Math.min(255, (c >> 16 & 255) * k) << 16) | (Math.min(255, (c >> 8 & 255) * k) << 8) | Math.min(255, (c & 255) * k);
const bills = (b, x, y, z, a = 0) => FN.at(b, x, y, z, a, () => { b.boxMM(-0.078, 0, -0.033, 0.078, 0.018, 0.033, 0x6f9a6a); b.boxMM(-0.016, -0.0004, -0.0335, 0.016, 0.0186, 0.0335, 0xf4efe2); b.boxMM(0.03, 0.0181, -0.02, 0.062, 0.0184, 0.02, 0x4f7a4e); b.boxMM(-0.062, 0.0181, -0.02, -0.03, 0.0184, 0.02, 0x4f7a4e); });
const goldBar = (b, x, y, z, a = 0) => FN.at(b, x, y, z, a, () => b.taper(0, 0, 0, 0.18, 0.08, 0.15, 0.055, 0.045, 0xf0bd3a, M));
const cone = (b, c) => { FN.rbox(b, -0.19, 0, -0.19, 0.19, 0.03, 0.19, 0.02, 0x2a2a2e, F.RUBBER); b.cyl(0, 0.03, 0, 0.13, 0.26, 20, c, 255, 'y', 0.082); b.cyl(0, 0.29, 0, 0.082, 0.12, 20, 0xf6f3ec, 255, 'y', 0.06); b.cyl(0, 0.41, 0, 0.06, 0.2, 20, c, 255, 'y', 0.024); };
// a wall that turns into the floor without an edge
const seamless = (b, w, h, d, c) => {
  const r = Math.min(3, h * 0.4), n = 10, e = 0.02, P = [[d, e]]; for (let i = 0; i <= n; i++) { const a = i / n * PI / 2; P.push([r - Math.sin(a) * r, e + r - Math.cos(a) * r]); } P.push([0, h]);
  for (let i = 0; i < P.length - 1; i++) { const [z0, y0] = P[i], [z1, y1] = P[i + 1], l = Math.hypot(z1 - z0, y1 - y0) || 1, nn = [0, (z0 - z1) / l, (y1 - y0) / l], na = i && i < P.length - 2 ? [0, 1 - P[i][1] / r, 1 - P[i][0] / r] : nn, nb = i < P.length - 3 && i >= 0 ? [0, 1 - P[i + 1][1] / r, 1 - P[i + 1][0] / r] : nn; const u = (v) => { const q = Math.hypot(v[1], v[2]) || 1; return [0, v[1] / q, v[2] / q]; }; b.quadN([-w / 2, y0, z0], [w / 2, y0, z0], [w / 2, y1, z1], [-w / 2, y1, z1], u(na), u(na), u(nb), u(nb), c); }
};
const donutRing = (b, R, r, c, f, n = 40, m = 14) => { const p = (i, j) => { const u = i / n * PI * 2, v = j / m * PI * 2; return [Math.cos(u) * (R + Math.cos(v) * r), R + r + Math.sin(u) * (R + Math.cos(v) * r), Math.sin(v) * r]; }, q = (i, j) => { const u = i / n * PI * 2, v = j / m * PI * 2; return [Math.cos(u) * Math.cos(v), Math.sin(u) * Math.cos(v), Math.sin(v)]; }; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) b.quadN(p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1), q(i, j), q(i + 1, j), q(i + 1, j + 1), q(i, j + 1), c, f); };
const wall = (fn) => (b, o, S) => fn(b, o, S);
const good = (k, a) => (b) => goodsBuild(k, b, a);

export const CATS = [['shape', 'Shapes and backdrops'], ['room', 'Furniture'], ['heist', 'Money and heists'], ['street', 'Street and beach'], ['green', 'Plants and rocks'], ['house', 'Buildings'], ['sport', 'Sport and music'], ['small', 'Food and gear'], ['gun', 'Weapons'], ['hat', 'Headwear']];
export const KITS = {
  shape: {
    backdrop: ['Seamless backdrop', (b, o) => seamless(b, 9, 5, 8, o.c), { c: 0xf2efe9, two: 1 }],
    backdropb: ['Big seamless backdrop', (b, o) => seamless(b, 26, 11, 22, o.c), { c: 0xff7ab8, two: 1 }],
    wall: ['Wall', (b, o) => b.boxMM(-2.5, 0, -0.08, 2.5, 3, 0.08, o.c, F.STUCCO), { c: 0xf0e6d6 }],
    floor: ['Floor', (b, o) => b.boxMM(-4, 0, -4, 4, 0.04, 4, o.c), { c: 0xd8d2c8 }],
    checker: ['Checkered floor', (b, o) => { b.boxMM(-4, 0, -4, 4, 0.025, 4, 0xf4efe6); K.checker(b, -4, -4, 4, 4, 1, o.c, 0xf4efe6, F.STONE, 0.03); }, { c: 0x201c26 }],
    parquet: ['Wooden floor', (b, o) => b.boxMM(-4, 0, -4, 4, 0.04, 4, o.c, W), { c: 0xa3785a }],
    mirror: ['Shiny floor', (b, o) => b.boxMM(-6, 0, -6, 6, 0.03, 6, o.c, M), { c: 0x33303c }],
    cube: ['Cube', (b, o) => FN.rbox(b, -0.5, 0, -0.5, 0.5, 1, 0.5, 0.03, o.c), { c: 0xff4f9a }],
    ball: ['Ball', (b, o) => b.sphere(0, 0.5, 0, 0.5, 0.5, 0.5, 40, 24, o.c), { c: 0xffb54a }],
    drum: ['Round pedestal', (b, o) => b.cyl(0, 0, 0, 0.6, 0.5, 48, o.c), { c: 0xf6f3ec }],
    stage: ['Round stage', (b, o) => { b.cyl(0, 0, 0, 2.6, 0.3, 64, o.c); b.cyl(0, 0.24, 0, 2.62, 0.035, 64, 0xff5fae, E); }, { c: 0x2a2434 }],
    pyramid: ['Pyramid', (b, o) => b.taper(0, 0, 0, 1.4, 1.4, 1.2, 0.01, 0.01, o.c), { c: 0x8b5cff }],
    ring: ['Ring', (b, o) => donutRing(b, 0.9, 0.12, o.c, 255), { c: 0x35c6e0 }],
    glowring: ['Glowing ring', (b, o) => donutRing(b, 1.4, 0.05, o.c, E, 64, 10), { c: 0xff5fae }],
    tube: ['Neon tube', (b, o) => b.cyl(0, 0, 0, 0.035, 2, 14, o.c, E), { c: 0x35e0ff }],
    arch: ['Arch', (b, o) => { for (const s of [-1, 1]) b.boxMM(s * 1.3 - 0.3, 0, -0.3, s * 1.3 + 0.3, 2.1, 0.3, o.c, F.STUCCO); const n = 18; for (let i = 0; i < n; i++) { const a = i / n * PI, e = (i + 1) / n * PI, p = (t, r, z) => [Math.cos(t) * r, 2.1 + Math.sin(t) * r, z]; for (const s of [1, -1]) { const q = [p(a, 1, 0.3 * s), p(a, 1.6, 0.3 * s), p(e, 1.6, 0.3 * s), p(e, 1, 0.3 * s)]; b.quad(...(s > 0 ? q : q.reverse()), o.c, F.STUCCO); } b.quad(p(a, 1.6, 0.3), p(a, 1.6, -0.3), p(e, 1.6, -0.3), p(e, 1.6, 0.3), o.c, F.STUCCO); b.quad(p(a, 1, -0.3), p(a, 1, 0.3), p(e, 1, 0.3), p(e, 1, -0.3), dk(o.c, 0.85), F.STUCCO); } }, { c: 0xf3b8a8 }],
    steps: ['Steps', (b, o) => { for (let i = 0; i < 6; i++) b.boxMM(-1.4, 0, -i * 0.32 - 0.32 + 1, 1.4, 0.17 * (i + 1), -i * 0.32 + 1, o.c, F.STONE); }, { c: 0xe2d6c4 }],
    column: ['Column', (b, o) => K.column(b, 0, 0, 3.4, 0.32, o.c), { c: 0xeee6da }],
    glass: ['Pane of glass', (b) => { K.glass(b, -1, 0.1, -0.01, 1, 2.3, 0.01); b.boxMM(-1, 0, -0.03, 1, 0.1, 0.03, 0x9aa0a6, M); }, {}],
    sign: ['Glowing letters', (b, o) => K.word(b, o.t, 0, 0, 0, 40, 0.7, o.c, true, 0), { c: 0xff5fae, text: 'MIAMI' }],
    painted: ['Painted letters', (b, o) => K.word(b, o.t, 0, 0, 0, 40, 0.7, o.c, false, 0), { c: 0xffffff, text: 'MIAMI' }],
    plate: ['Sign on a board', (b, o) => { const w = Math.max(1, o.t.length * 0.27 + 0.4); FN.rbox(b, -w / 2, 0, -0.04, w / 2, 0.75, 0.02, 0.02, 0x1b1622); K.word(b, o.t, 0, 0.18, 0.03, w - 0.3, 0.4, o.c, true, 0); }, { c: 0xffd24a, text: 'OPEN' }],
    flamingo: ['Neon flamingo', (b, o) => K.flamingo(b, 0, 1.2, 0, 1, o.c), { c: 0xff5fae }],
    screen: ['Security screens', (b) => K.videoWall(b, 3, 2, 1.1, 0.62, 0.8), {}],
  },
  room: {
    sofa: ['Sofa', (b, o) => FN.sofa(b, 0, 0, 0, 0, { col: o.c }), { c: 0x5a5f66 }], longsofa: ['Long sofa', (b, o) => FN.sofa(b, 0, 0, 0, 0, { w: 3.6, n: 4, col: o.c }), { c: 0xb23a5e }], armchair: ['Armchair', (b, o) => FN.armchair(b, 0, 0, 0, 0, { col: o.c }), { c: 0xc97a4a }],
    chair: ['Chair', (b, o) => FN.chair(b, 0, 0, 0, 0, o.c), { c: 0x33333a }], stool: ['Bar stool', (b, o) => FN.stool(b, 0, 0, 0, 0.72, o.c), { c: 0x2a2a30 }], office: ['Office chair', (b, o) => FN.officeChair(b, 0, 0, 0, 0, o.c), { c: 0x1f2025 }],
    table: ['Table', (b, o) => FN.table(b, 0, 0, 0, 0, { col: o.c }), { c: 0x7a5236 }], round: ['Round table', (b, o) => FN.table(b, 0, 0, 0, 0, { round: true, w: 1.1, d: 1.1, col: o.c }), { c: 0x7a5236 }], low: ['Coffee table', (b, o) => FN.table(b, 0, 0, 0, 0, { w: 1.2, d: 0.6, h: 0.4, col: o.c }), { c: 0x5a4030 }],
    desk: ['Desk with a computer', (b) => K.desk(b, 0, 0, 0, {}), {}], bed: ['Bed', (b, o) => FN.bed(b, 0, 0, 0, 0, { col: o.c }), { c: 0x2b4a6a }], stand: ['Nightstand', (b, o) => FN.nightstand(b, 0, 0, 0, 0, o.c), { c: 0x5a4030 }], wardrobe: ['Wardrobe', (b, o) => FN.wardrobe(b, 0, 0, 0, 0, 2.2, o.c), { c: 0xe9e2d6 }],
    kitchen: ['Kitchen', (b, o) => FN.kitchen(b, 0, 0, 0, 0, 3.6, { col: o.c }), { c: 0xf2efe9 }], bath: ['Bathroom', (b) => FN.bathroom(b, 0, 0, 0, 0), {}], tv: ['TV on a wall unit', (b) => FN.tvUnit(b, 0, 0, 0, 0, {}), {}], shelf: ['Bookcase', (b, o) => FN.shelf(b, 0, 0, 0, 0, { col: o.c }), { c: 0x5a4030 }],
    art1: ['Picture, sunset', (b) => FN.art(b, 0, 0.6, 0, 0, 1.4, 1, 1), {}], art2: ['Picture, city', (b) => FN.art(b, 0, 0.6, 0, 0, 1.4, 1, 0), {}], art3: ['Picture, garden', (b) => FN.art(b, 0, 0.6, 0, 0, 1, 1.4, 2), {}], rug: ['Rug', (b, o) => FN.rug(b, 0, 0, 0, 0, 3, 2, o.c, dk(o.c, 0.7)), { c: 0xc94f5a }], roundrug: ['Round rug', (b, o) => FN.rug(b, 0, 0, 0, 0, 2.6, 2.6, o.c, dk(o.c, 0.7), true), { c: 0x35c6b4 }],
    arc: ['Arc lamp', (b) => FN.floorLamp(b, 0, 0, 0, 0), {}], tlamp: ['Table lamp', (b) => FN.tableLamp(b, 0, 0, 0), {}], pend: ['Hanging lamp', (b) => FN.pendant(b, 0, 2.4, 0, 1.2), {}], fern: ['Monstera', (b) => FN.plant(b, 0, 0, 0, { kind: 0 }), {}], snake: ['Snake plant', (b) => FN.plant(b, 0, 0, 0, { kind: 1, h: 1.1 }), {}], ppalm: ['Potted palm', (b) => FN.plant(b, 0, 0, 0, { kind: 2, h: 2 }), {}],
    planter: ['Planter', (b, o) => K.planter(b, 0, 0, 1.2, 0.6, o.c), { c: 0x3a3440 }], door: ['Double door', (b, o) => K.doorSet(b, { w: 1.9, h: 2.4, n: 2, col: o.c }), { c: 0x7a4a34 }], lift: ['Elevator doors', (b) => K.elevator(b, {}), {}], roller: ['Roller door', (b, o) => K.rollerDoor(b, 3.6, 3, o.c), { c: 0xb9bec4 }], lockers: ['Lockers', (b, o) => K.lockers(b, 5, o.c), { c: 0x4a6a7a }], notice: ['Notice board', (b) => K.noticeBoard(b), {}], clock: ['Wall clock', (b) => K.clock(b, 0, 0.3, 0, 0.3), {}],
  },
  heist: {
    cash: ['Stack of cash', (b) => { for (let i = 0; i < 6; i++) bills(b, 0, i * 0.0185, 0, (rn(i) - 0.5) * 0.12); }, {}], pile: ['Pile of cash', (b) => { for (let l = 0; l < 8; l++) { const r = 0.55 * (1 - l / 9); for (let i = 0; i < 40 * (1 - l / 8.5); i++) { const a = rn(l * 50 + i) * PI * 2, q = Math.sqrt(rn(l * 70 + i + 3)) * r; bills(b, Math.cos(a) * q, l * 0.04 + rn(i + l) * 0.03, Math.sin(a) * q, rn(i * 3 + l) * PI); } } }, {}],
    wallcash: ['Pallet of cash', (b) => { for (const z of [-0.36, 0, 0.36]) b.boxMM(-0.55, 0, z - 0.05, 0.55, 0.09, z + 0.05, 0xa3805a, W); b.boxMM(-0.58, 0.09, -0.42, 0.58, 0.12, 0.42, 0xa3805a, W); for (let y = 0; y < 26; y++) for (let x = 0; x < 6; x++) for (let z = 0; z < 10; z++) if (y === 25 || !x || x === 5 || !z || z === 9) if (y < 25 || rn(x * 7 + z) < 0.75) bills(b, -0.42 + x * 0.168, 0.12 + y * 0.0185, -0.33 + z * 0.073, 0); }, {}],
    gold: ['Gold bars', (b) => { let y = 0; for (let l = 4; l > 0; l--) { for (let i = 0; i < l; i++) goldBar(b, 0, y, (i - (l - 1) / 2) * 0.088); y += 0.045; } }, {}], goldp: ['Pallet of gold', (b) => { b.boxMM(-0.5, 0, -0.4, 0.5, 0.1, 0.4, 0xa3805a, W); for (let y = 0; y < 5; y++) for (let x = 0; x < 5 - (y > 3 ? 1 : 0); x++) for (let z = 0; z < 7 - (y > 2 ? 2 : 0); z++) goldBar(b, -0.39 + x * 0.19 + (y % 2) * 0.01, 0.1 + y * 0.046, -0.3 + z * 0.09); }, {}],
    duffel: ['Duffel bag full of cash', (b, o) => { for (let i = 0; i < 9; i++) { const t0 = i / 9, t1 = (i + 1) / 9, r = (t) => 0.17 * Math.pow(Math.sin(Math.max(0.03, Math.min(0.97, t)) * PI), 0.25); b.cyl(-0.36 + t0 * 0.72, 0.17, 0, r(t0), 0.72 / 9, 18, o.c, C, 'x', r(t1)); } b.boxMM(-0.25, 0.3, -0.07, 0.25, 0.345, 0.07, 0x14121a); for (let i = 0; i < 9; i++) bills(b, -0.2 + i * 0.05, 0.335 + rn(i) * 0.03, (rn(i + 4) - 0.5) * 0.06, rn(i + 9) * PI); for (const s of [-1, 1]) b.boxMM(s * 0.16 - 0.02, 0.02, -0.176, s * 0.16 + 0.02, 0.3, 0.176, dk(o.c, 0.6), C); }, { c: 0x2a2d33 }],
    briefcase: ['Open briefcase', (b, o) => { FN.rbox(b, -0.24, 0, -0.17, 0.24, 0.07, 0.17, 0.012, o.c, C); b.boxMM(-0.225, 0.05, -0.155, 0.225, 0.0705, 0.155, 0x3a1f24); for (let x = 0; x < 3; x++) for (let z = 0; z < 4; z++) bills(b, -0.155 + x * 0.158, 0.06, -0.115 + z * 0.076); b.push(new THREE.Matrix4().makeTranslation(0, 0.07, -0.17).multiply(new THREE.Matrix4().makeRotationX(-1.85))); FN.rbox(b, -0.24, 0, 0, 0.24, 0.05, 0.34, 0.012, o.c, C); b.pop(); b.cyl(-0.05, 0.035, 0.17, 0.006, 0.04, 8, 0xc9a75a, M, 'z'); b.cyl(0.05, 0.035, 0.17, 0.006, 0.04, 8, 0xc9a75a, M, 'z'); b.boxMM(-0.06, 0.028, 0.205, 0.06, 0.042, 0.217, 0x1a1a1e); }, { c: 0x3a2a22 }],
    diamond: ['Diamond', (b, o) => { const n = 12, r = 0.5, y0 = 0.55, y1 = 0.78, P = (a, q, y) => [Math.cos(a) * q, y, Math.sin(a) * q]; for (let i = 0; i < n; i++) { const a = i / n * PI * 2, e = (i + 1) / n * PI * 2, m = (a + e) / 2; b.tri(P(a, r, y0), P(e, r, y0), [0, 0, 0], i % 2 ? o.c : dk(o.c, 0.82), M); b.tri(P(e, r, y0), P(a, r, y0), P(m, r * 0.62, y1), i % 2 ? dk(o.c, 0.9) : o.c, M); b.tri(P(m, r * 0.62, y1), P(m + PI * 2 / n, r * 0.62, y1), P(e, r, y0), dk(o.c, 1.1), M); b.tri(P(m, r * 0.62, y1), [0, y1, 0], P(m + PI * 2 / n, r * 0.62, y1), dk(o.c, 1.15), M); } }, { c: 0xbfeaff, size: 0.35 }],
    vault: ['Round vault door', (b) => K.roundVault(b, 1.6), {}], wheel: ['Vault wheel', (b) => K.vaultWheel(b, 0, 0.6, 0, 0.55), {}], boxes: ['Deposit boxes', (b) => K.safeBoxes(b, 3.4, 0.1, 2.6), {}], guns: ['Wall of weapons', (b) => K.gunWall(b, 2.2, 0.4), {}],
    rack: ['Server rack', (b) => K.rack(b, 0, 0, 0), {}], racks: ['Row of server racks', (b) => K.rackRow(b, 0, -3, 3), {}], crate: ['Crate', (b, o) => K.crate(b, 0, 0, 0, 0, 0.9, 0.7, 0.7, o.c), { c: 0x5a6a3a }], pallet: ['Pallet of boxes', (b) => K.pallet(b, 0, 0, 0, 0), {}], wrapped: ['Wrapped pallet', (b) => K.pallet(b, 0, 0, 0, 1), {}], barrel: ['Oil drum', (b, o) => K.barrel(b, 0, 0, o.c), { c: 0x2a5a8a }],
    lift: ['Forklift', (b) => K.forklift(b, 0, 0, 0), {}], cover: ['Car under a cover', (b, o) => K.coverCar(b, 0, 0, 0, o.c), { c: 0xb9b2c4 }], laundry: ['Laundry cart', (b, o) => K.laundryCart(b, 0, 0, 0, o.c), { c: 0x2f7fb8 }], arch: ['Scanner arch', (b, o) => K.scanArch(b, 0, 0, 0, 1.2, 2.35, o.c), { c: 0x3dff8b }], xray: ['X-ray belt', (b) => K.xray(b, 0, 0, 0), {}], turnstile: ['Turnstile', (b) => K.turnstile(b, 0, 0, 0), {}], rope: ['Velvet rope', (b, o) => K.rope(b, [[-1.6, 0], [0, 0], [1.6, 0]], o.c), { c: 0xa3123f }],
  },
  street: {
    cone: ['Traffic cone', (b, o) => cone(b, o.c), { c: 0xff6a1a }], barrier: ['Road barrier', (b, o) => { for (const s of [-1, 1]) { b.boxMM(s * 0.8 - 0.03, 0, -0.3, s * 0.8 + 0.03, 0.05, 0.3, 0x3a3f48, M); b.boxMM(s * 0.8 - 0.03, 0, -0.03, s * 0.8 + 0.03, 1, 0.03, 0x3a3f48, M); } for (const y of [0.5, 0.78]) for (let i = 0; i < 8; i++) b.boxMM(-1 + i * 0.25, y, -0.045, -0.75 + i * 0.25, y + 0.2, 0.045, i % 2 ? 0xf6f3ec : o.c); }, { c: 0xe0342a }],
    lamp: ['Street lamp', (b) => lamp(b, 0, 0, 0), {}], lantern: ['Lantern', (b) => N.lantern(b, 0, 0), {}], garden: ['Garden light', (b) => N.gardenLight(b, 0, 0), {}], bench: ['Bench', (b, o) => woodBench(b, 0, 0, 0, o.c), { c: 0xa3785a }], bin: ['Trash can', (b, o) => { b.cyl(0, 0, 0, 0.26, 0.8, 24, o.c, M, 'y', 0.3); b.cyl(0, 0.8, 0, 0.32, 0.05, 24, dk(o.c), M); b.cyl(0, 0.845, 0, 0.2, 0.01, 24, 0x101014); }, { c: 0x2f6f5e }],
    skip: ['Dumpster', (b, o) => { b.taper(0, 0.12, 0, 1.7, 0.95, 1.05, 1.9, 1.15, o.c, M); for (const s of [-1, 1]) { b.boxMM(s * 0.47 - 0.45, 1.17, -0.6, s * 0.47 + 0.45, 1.23, 0.6, 0x1c1d22); for (const z of [-0.35, 0.35]) b.cyl(s * 0.7 - 0.03, 0.08, z, 0.08, 0.06, 12, 0x1c1d22, F.RUBBER, 'x'); } }, { c: 0x2f7a4a }],
    hydrant: ['Fire hydrant', (b, o) => { b.cyl(0, 0, 0, 0.17, 0.05, 20, o.c, M); b.cyl(0, 0.05, 0, 0.12, 0.5, 20, o.c, M); b.sphere(0, 0.55, 0, 0.14, 0.12, 0.14, 20, 10, o.c, M); b.cyl(0, 0.66, 0, 0.035, 0.05, 6, o.c, M); for (const s of [0, 1]) b.cyl(s ? 0.1 : -0.2, 0.4, 0, 0.055, 0.1, 14, dk(o.c, 0.9), M, 'x'); b.cyl(0, 0.38, 0.1, 0.07, 0.09, 16, dk(o.c, 0.9), M, 'z'); }, { c: 0xe0a020 }],
    lounger: ['Beach lounger', (b, o) => KK.lounger(b, 0, 0, 0, o.c), { c: 0x3fa9b8 }], parasol: ['Parasol', (b, o) => KK.parasol(b, 0, 0, o.c), { c: 0xf0568f }], cafe: ['Café table', (b, o, S) => { const s = S(); KK.cafe(s, 0, 0, o.c); s.end(); }, { c: 0xf0568f }], lawn: ['Lawn chair', (b) => KK.lawnChair(b, 0, 0, 0, 2), {}], kayak: ['Kayak', (b, o) => KK.kayak(b, 0, 0, 0, 0, o.c), { c: 0xf0a23a }], bicycle: ['Bicycle', (b, o) => KK.bike(b, 0, 0, 0, o.c), { c: 0x2aa6a4 }], traps: ['Lobster traps', (b) => KK.traps(b, 0, 0, 5), {}],
    mail: ['Mailbox', (b, o, S) => { const s = S(); KK.mailbox(s, 0, 0, o.c); s.end(); }, { c: 0x2f8f9a }], lights: ['String of lights', (b) => { for (const s of [-1, 1]) b.cyl(s * 4, 0, 0, 0.04, 3.4, 8, 0x3a3440, M); festoon(b, [-4, 3.4, 0], [4, 3.4, 0], 0.7, 0.6); }, {}], dinghy: ['Skiff', (b) => KK.boat(b, 'skiff', 2), {}], gate: ['Barrier gate', (b) => K.gate(b, 0, 0, 4), {}], pool: ['Swimming pool', (b, o, S) => { const s = S(); MS.pool(s, -4, -2.5, 4, 2.5, {}); s.end(); }, {}],
  },
  green: {
    palm: ['Palm tree', (b) => palm(b, 0, 0, 8, 0.12, 0.6), {}], palmt: ['Tall palm', (b) => palm(b, 0, 0, 12, 0.2, 2.2), {}], palms: ['Young palm', (b) => palm(b, 0, 0, 4.4, 0.06, 1.2), {}], tree: ['Tree', (b, o) => tree(b, 0, 0, 7, o.c), { c: 0x4c8f3e }], bush: ['Bush', (b) => N.bush(b, 0, 0, 0.9, 3), {}], flowers: ['Flowering bush', (b, o) => N.bush(b, 0, 0, 0.9, 5, o.c), { c: 0xff5fae }], hedge: ['Hedge', (b, o) => N.hedge(b, -1.5, -0.35, 1.5, 0.35, 1.2, o.c), { c: 0x3f7434 }],
    agave: ['Agave', (b) => N.agave(b, 0, 0, 1, 4), {}], banana: ['Banana plant', (b) => KK.banana(b, 0, 0, 3, 3), {}], grass: ['Dune grass', (b) => KK.grassClump(b, 0, 0, 1, 3), {}], climber: ['Climbing flowers', (b) => N.climber(b, 2.6, 2.4, 3, 0xd8389a), {}], rock: ['Rock', (b, o) => N.rock(b, 0, 0.3, 0, 0.9, 0.6, 0.7, 3, o.c, 14, 10), { c: 0x8a8378 }], rocks: ['Rocks', (b, o) => { for (let i = 0; i < 6; i++) N.rock(b, (rn(i) - 0.5) * 3, 0.15, (rn(i + 7) - 0.5) * 2, 0.4 + rn(i + 2) * 0.6, 0.3 + rn(i + 5) * 0.4, 0.4 + rn(i + 9) * 0.4, i + 2, o.c, 12, 8); }, { c: 0x8a8378 }],
  },
  house: {
    shop: ['Corner shop', (b, o, S) => { const s = S(); MS.shop(s, { w: 9, fl: 2, name: o.t, awn: o.c, sign: 'neon', kind: 'gifts' }); s.end(); }, { c: 0xf0568f, text: 'SUNRISE' }], bar: ['Open bar', (b, o, S) => { const s = S(); MS.openBar(s, { w: 11, d: 8, name: o.t, neon: o.c }); s.end(); }, { c: 0xff5fa2, text: 'LAGOON' }], motel: ['Motel', (b, o, S) => { const s = S(); MS.motel(s, { w: 22, fl: 2, col: o.c }); s.end(); }, { c: 0xf6dc96 }], gas: ['Gas station', (b, o, S) => { const s = S(); MS.gasStation(s, { c1: o.c, name: o.t }); s.end(); }, { c: 0xe8662a, text: 'SUNFISH FUEL' }],
    light: ['Lighthouse', (b, o, S) => { const s = S(); MS.lighthouse(s, { bands: [[0, 0.33, 0xf6f3ea], [0.33, 0.66, o.c], [0.66, 1, 0xf6f3ea]] }); s.end(); }, { c: 0xd8432c }], chapel: ['Chapel', (b, o, S) => { const s = S(); MS.chapel(s, o.t); s.end(); }, { text: 'ISLAND CHAPEL' }], conch: ['Island house', (b, o, S) => { const s = S(); KK.conch(s, { seed: 7, col: o.c }); s.end(); }, { c: 0xf3b8a8 }], conch2: ['Island house, two floors', (b, o, S) => { const s = S(); KK.conch(s, { seed: 12, fl: 2, w: 10, col: o.c }); s.end(); }, { c: 0xa9d8cc }], stilt: ['House on stilts', (b, o, S) => { const s = S(); KK.stilt(s, { seed: 5, col: o.c }); s.end(); }, { c: 0xb4cbea }], bungalow: ['Bungalow', (b, o, S) => { const s = S(); KK.bungalow(s, { seed: 9, col: o.c }); s.end(); }, { c: 0xf6dc96 }], trailer: ['Trailer', (b, o, S) => { const s = S(); KK.trailer(s, { seed: 4 }); s.end(); }, {}], silver: ['Silver trailer', (b, o, S) => { const s = S(); KK.trailer(s, { seed: 4, silver: 1 }); s.end(); }, {}],
    ...Object.fromEntries(['taco', 'ice', 'juice', 'surf', 'dive', 'bait', 'bar', 'broker'].map((k) => ['st_' + k, [{ taco: 'Taco stand', ice: 'Ice cream stand', juice: 'Juice stand', surf: 'Surf shack', dive: 'Dive shack', bait: 'Bait shack', bar: 'Beach bar', broker: 'Yacht office' }[k], (b, o, S) => { const s = S(); s.end(); stall(s.city, k, 0, 0, 0); }, {}]])),
    ...Object.fromEntries(['Glass villa', 'Palazzo', 'Villa with columns', 'Pavilion villa', 'Streamline villa'].map((n, i) => ['villa' + i, [n, (b, o, S) => { const s = S(); STYLES[i](s, 1, 3); s.end(); }, {}]])),
  },
  sport: {
    bench: ['Weight bench', (b, o) => GY.bench(b, 0, 0, o.c), { c: 0xff4f9a }], squat: ['Squat rack', (b, o) => GY.squatRack(b, 0, 0, 0, o.c), { c: 0xff4f9a }], tread: ['Treadmill', (b, o) => GY.treadmill(b, 0, 0, o.c), { c: 0xff4f9a }], bells: ['Dumbbells', (b, o) => GY.dumbbells(b, 0, 0, 0, 1.6, o.c), { c: 0xff4f9a }], bag: ['Punching bag', (b, o) => GY.bag(b, 0, 0, 3, o.c), { c: 0xc4232b }], gbike: ['Exercise bike', (b, o) => GY.bike(b, 0, 0, 0, o.c), { c: 0xff4f9a }],
    pool: ['Pool table', (b, o) => FN.poolTable(b, 0, 0, 0, 0, o.c), { c: 0x1f6b4a }], piano: ['Grand piano', (b) => FN.piano(b, 0, 0, 0, 0), {}], drums: ['Drum kit', (b) => MS.drums(b), {}], surfb: ['Surfboard', (b, o) => { const n = 24, w = (t) => 0.27 * Math.pow(Math.sin(Math.min(0.995, Math.max(0.005, t)) * PI), 0.62); for (let i = 0; i < n; i++) { const a = i / n, e = (i + 1) / n, y0 = a * 2.1, y1 = e * 2.1, c = i > 9 && i < 13 ? 0xf6f3ec : o.c; b.quad([-w(a), y0, 0.03], [w(a), y0, 0.03], [w(e), y1, 0.03], [-w(e), y1, 0.03], c); b.quad([w(a), y0, -0.03], [-w(a), y0, -0.03], [-w(e), y1, -0.03], [w(e), y1, -0.03], 0xf6f3ec); for (const s of [-1, 1]) { const q = [[s * w(a), y0, 0.03], [s * w(a), y0, -0.03], [s * w(e), y1, -0.03], [s * w(e), y1, 0.03]]; b.quad(...(s > 0 ? q : q.reverse()), 0xf6f3ec); } } b.taper(0, 0.12, -0.12, 0.02, 0.16, 0.16, 0.02, 0.04, 0x2a2d33); }, { c: 0x35c6e0 }],
    ballb: ['Beach ball', (b, o) => { const n = 12, m = 16, r = 0.28, p = (i, j) => { const a = i / n * PI * 2, t = j / m * PI; return [Math.cos(a) * Math.sin(t), Math.cos(t), Math.sin(a) * Math.sin(t)]; }; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const Q = [p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1)], c = i % 4 < 2 ? (i % 8 < 4 ? o.c : 0x35a6e0) : 0xf6f3ec; b.quadN(...Q.map((v) => [v[0] * r, v[1] * r + r, v[2] * r]), ...Q, c); } }, { c: 0xff4f6a }], racket: ['Tennis racket', (b, o) => { b.push(new THREE.Matrix4().makeTranslation(0, 0.36, 0)); donutRing(b, 0.13, 0.011, o.c, 255, 34, 8); b.pop(); b.cyl(0, 0, 0, 0.016, 0.2, 12, 0x1c1c22, F.RUBBER); b.cyl(0, 0.2, 0, 0.011, 0.17, 10, o.c); for (let i = -4; i <= 4; i++) { const h = Math.sqrt(Math.max(0, 0.0169 - (i * 0.028) ** 2)); b.boxMM(i * 0.028 - 0.0012, 0.501 - h, -0.0012, i * 0.028 + 0.0012, 0.501 + h, 0.0012, 0xf6f3ec); b.boxMM(-h, 0.501 + i * 0.028 - 0.0012, -0.0012, h, 0.501 + i * 0.028 + 0.0012, 0.0012, 0xf6f3ec); } }, { c: 0xff4f9a }],
    club: ['Golf club', (b) => { b.cyl(0, 0.03, 0, 0.0075, 0.78, 8, 0xc8ced4, M); b.cyl(0, 0.76, 0, 0.014, 0.28, 12, 0x1c1c22, F.RUBBER); FN.rbox(b, -0.015, 0, -0.02, 0.09, 0.045, 0.03, 0.012, 0x3a3f48, M); }, {}],
  },
  small: {
    medkit: ['Medkit', good('medkit'), { size: 0.42 }], fak: ['First aid pouch', good('fak'), { size: 0.24 }], armor: ['Body armor', good('armor'), { size: 0.62 }], sandwich: ['Sandwich', good('sandwich'), { size: 0.26 }], chips: ['Chips', good('chips'), { size: 0.3 }], donut: ['Donut', good('donut'), { size: 0.13 }], coffee: ['Coffee', good('coffee'), { size: 0.17 }], slice: ['Pizza slice', good('slice'), { size: 0.3 }], scoop: ['Ice cream', good('scoop'), { size: 0.22 }], shake: ['Milkshake', good('shake'), { size: 0.26 }], pastor: ['Tacos', good('pastor'), { size: 0.3 }], horchata: ['Horchata', good('horchata'), { size: 0.2 }], coco: ['Coconut water', good('coco'), { size: 0.24 }], water: ['Water bottle', good('water'), { size: 0.25 }], energy: ['Energy can', good('energy'), { size: 0.125 }],
    rod: ['Fishing rod', good('rod1'), { size: 2.1 }], tank: ['Diving gear', good('gear1'), { size: 1 }], drone: ['Drone', good('drone'), { size: 0.75 }], engine: ['Engine', good('engine'), { size: 0.9 }], turbo: ['Turbo', good('turbo'), { size: 0.35 }], tires: ['Tires', good('tires'), { size: 0.95 }], brakes: ['Brakes', good('brakes'), { size: 0.4 }],
  },
  gun: Object.fromEntries([['pistol', 'Pistol'], ['smg', 'SMG'], ['shotgun', 'Shotgun'], ['rifle', 'Rifle'], ['rpg', 'Rocket launcher'], ['drill', 'Drill'], ['phone', 'Phone']].map(([k, n]) => [k, [n, null, { geo: () => weaponGeo(k) }]])),
  hat: Object.fromEntries(HATS.map((h) => [h.id, [h.name, null, { geo: () => hatGeo(h.id), size: h.k === 'sun' ? 0.52 : h.k === 'cowboy' || h.k === 'panama' ? 0.4 : 0.27 }]])),
};
export const kitOf = (id) => { const [c, k] = id.split('.'); return KITS[c] && KITS[c][k]; };

// a stand-in for the city: houses and stalls register walls and lamps with it, and here nobody needs those
const none = () => ({});
function stage(b, d) { const none2 = { add: none }; return { B: () => b, D: () => d, I: () => d, Gl: () => d.gl, S: () => d.sg, collider: none, removeCollider: none, lampPos: [], holes: [], ultra: !!(G.R && G.R.ultra), detailDist: 999, palmAt: (x, z, h) => palm(d, x, z, h, 0.1, x + z), treeAt: (x, z, h) => tree(d, x, z, h, 0x4c8f3e), map: { plats: none2, pools: [], holes: [], groundY: () => 0, onLand: () => true }, q: G.city && G.city.q }; }
// the thing itself: meshes in a group, standing on 0 with its middle at 0, 0
export function make(id, o) {
  const k = kitOf(id); if (!k) return null; const def = k[2] || {}, g = new THREE.Group(), opt = { c: o.c === undefined || o.c === null ? def.c : o.c, t: String(o.t || def.text || '').slice(0, 24) || ' ' }; let B = [];
  if (def.geo) { const s = def.geo(), q = s.index ? s.toNonIndexed() : s.clone(); B.push(q); }
  else {
    const was = NATURE.lod; NATURE.lod = G.isTouch && !(G.R && G.R.ultra) ? 1 : 2; const b = K.begin(new GeoBuilder()); let d = null;
    try { k[1](b, opt, () => { d = K.begin(new GeoBuilder()); return new KK.Site(stage(b, d), 0, 0, 0, 0); }); } finally { NATURE.lod = was; }
    const tmp = { add: (m) => g.add(m) }; for (const q of [b, d]) if (q && (q.n || q.sg.P.length || q.gl.n)) { if (q.n) K.finish(tmp, q, { show: true }); else { const s = q.sg.mesh(!!G.R.ultra); if (s) g.add(s); if (q.gl.n) { const m = new THREE.Mesh(q.gl.build(), K.glassMat()); m.renderOrder = 3; g.add(m); } } }
  }
  for (const q of B) { const m = new THREE.Mesh(q, MAT.lite); m.receiveShadow = true; g.add(m); }
  // how big it is, and onto the ground with it (goods and guns come in sizes of their own)
  const box = new THREE.Box3(), one = new THREE.Box3(); g.traverse((m) => { if (!m.geometry) return; m.geometry.computeBoundingBox(); if (!m.geometry.boundingBox.isEmpty()) box.union(one.copy(m.geometry.boundingBox)); m.castShadow = !!(G.R && G.R.ultra) && m.material !== K.glassMat() && id !== 'shape.backdropb' && id !== 'shape.backdrop'; });
  if (box.isEmpty()) box.set(new THREE.Vector3(-0.5, 0, -0.5), new THREE.Vector3(0.5, 1, 0.5));
  if (def.geo || def.size) {
    const s = box.getSize(new THREE.Vector3()), k2 = def.size ? def.size / Math.max(s.x, s.y, s.z) : 1, c = box.getCenter(new THREE.Vector3()), m = new THREE.Matrix4().makeScale(k2, k2, k2).multiply(new THREE.Matrix4().makeTranslation(-c.x, -box.min.y, -c.z));
    g.traverse((q) => { if (q.geometry) q.geometry.applyMatrix4(m); }); box.applyMatrix4(m);
  }
  return { group: g, def, box, name: k[0] };
}
KITPIC.fn = (id) => { const t = make(id, {}); if (!t) return null; const out = []; t.group.traverse((m) => { if (m.geometry && (m.material === MAT.city || m.material === MAT.lite) && m.geometry.attributes.col && m.geometry.attributes.position.count) out.push(m.geometry); }); return out; };
