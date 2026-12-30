// Isla Aurelia: a private island north of Miami Beach, with no bridge to it. You come by the car ferry (ferry.js), your own
// boat or a helicopter. This file is the plain data everybody agrees on: the coast, the streets, the plots, the golf
// course and how high its hills are. No drawing here (aureliabuild.js), so the map, the ground and the golf balls all
// ask the same functions.
import { shape, BEACH, LOW } from './shores.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), S = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const NAME = 'Isla Aurelia', CLUB = 'Aurelia Country Club';
export const AUR = shape({ id: 'aurelia', name: NAME, x0: 380, x1: 1080, z0: -1770, z1: -1200, grow: 14, amp: 6, r: 120, seed: 29,
  mods: [{ x: 745, z: -1786, r: 40, d: -62 }, { x: 560, z: -1786, r: 60, d: 14 }, { x: 366, z: -1500, r: 60, d: -10 }, { x: 1094, z: -1500, r: 70, d: 12 }, { x: 366, z: -1290, r: 50, d: 8 }] });
export const SHORE_IN = 15.5;                      // where the sand ends and the lawn begins, in from the waterline
export const ZF = -1377;                           // north of this line the ground rolls: the golf course

// ------------------------------------------------------------------ streets
export const ROADS = [
  { name: 'Harbour Way', dir: 'NS', at: 800, from: -1192, to: -1372, w: 13 },
  { name: 'Aurelia Drive', dir: 'EW', at: -1286, from: 430, to: 1050, w: 12 },
  { name: 'Club Drive', dir: 'EW', at: -1372, from: 430, to: 1050, w: 12 },
  { name: 'Banyan Row', dir: 'NS', at: 430, from: -1372, to: -1286, w: 12 },
  { name: 'Jasmine Row', dir: 'NS', at: 1050, from: -1372, to: -1286, w: 12 },
];
export const onStreet = (x, z, m = 0) => ROADS.some((r) => { const a = Math.min(r.from, r.to) - 6 - m, b = Math.max(r.from, r.to) + 6 + m, t = r.dir === 'NS' ? z : x, o = r.dir === 'NS' ? x : z; return t > a && t < b && Math.abs(o - r.at) < r.w / 2 + m; });
// the ferry: straight across along x = 800. Two landings, and where the boat lies at each (its middle)
export const FERRY = { x: 800, len: 34, wid: 13, south: -963, north: -1147,
  pier: [{ x0: 789, x1: 811, z0: -945.6, z1: -898 }, { x0: 789, x1: 811, z0: -1194, z1: -1164.4 }],
  stop: [[800, -925], [800, -1186]], price: 25 };
// the yacht pier east of the landing, and the dock behind your house
export const PIER = { x0: 868, x1: 874, z0: -1194, z1: -1136, t: { x0: 846, x1: 896, z0: -1142, z1: -1136 } };
export const HOME_DOCK = { x0: 548, x1: 552, z0: -1194, z1: -1160, t: { x0: 540, x1: 560, z0: -1164, z1: -1160 } };
export const DOCKS = [...FERRY.pier, PIER, PIER.t, HOME_DOCK, HOME_DOCK.t];
export const HELIPAD = { x: 905, z: -1404, r: 9 };

// ------------------------------------------------------------------ plots. Front: the side with the street (yaw: +z of the plot looks at it)
// style: 0 glass and white decks, 1 palazzo, 2 colonnade, 3 pavilions, 4 streamline
const row = (z, d, yaw, L) => L.map(([x, w, style, name]) => ({ x, z, w, d, yaw, style, name }));
export const PLOTS = [
  ...row(-1244, 64, Math.PI, [[468, 56, 1, 'Villa Serafina'], [550, 100, 9, 'Casa Aurelia'], [640, 72, 2, 'Whitlock House'], [708, 54, 0, 'Meridiana'], [763, 52, 3, 'The Tamarinds'],
    [841, 56, 0, 'Glasshouse'], [899, 56, 4, 'Ocean Liner'], [957, 56, 2, 'Magnolia Hall'], [1014, 54, 3, 'Casuarina']]),
  ...row(-1329, 66, 0, [[468, 56, 0, 'Bluewater'], [526, 56, 4, 'The Chrome'], [584, 56, 1, 'Palazzo Limone'], [642, 56, 3, 'Banyan Lodge'], [700, 56, 2, 'Pemberton'],
    [899, 56, 1, 'Villa Corallo'], [957, 56, 0, 'White Terrace'], [1014, 54, 4, 'Starling']]),
];
PLOTS.forEach((p, i) => { p.i = i; const c = Math.abs(Math.cos(p.yaw)) > 0.7; p.x0 = p.x - (c ? p.w : p.d) / 2; p.x1 = p.x + (c ? p.w : p.d) / 2; p.z0 = p.z - (c ? p.d : p.w) / 2; p.z1 = p.z + (c ? p.d : p.w) / 2; });
export const HOME = PLOTS.find((p) => p.style === 9), NEIGHBOR = PLOTS.find((p) => p.name === 'Whitlock House');
export const GREEN = { x0: 730, x1: 788, z0: -1362, z1: -1296 }, MARKET = { x0: 812, x1: 869, z0: -1362, z1: -1296 }; // the park and the market café

// ------------------------------------------------------------------ the club
export const HOUSE = { x: 800, z: -1412, w: 46, d: 18, door: [800, -1401.4] };
export const COURTS = [683, 706, 729].map((x, i) => ({ i, x, z: -1405, w: 17, l: 35 })); // (long axis along z)
export const BARN = { x: 866, z: -1393, w: 22, d: 13 };
const FLAT = { x0: 655, x1: 932, z0: -1446, z1: -1300 };

// ------------------------------------------------------------------ six holes of golf. pts: the line of the fairway; r: how big the green is
export const HOLES = [
  { n: 1, name: 'First Light', par: 4, tee: [768, -1468], pts: [[700, -1478], [610, -1470], [548, -1452]], green: [520, -1448], r: 12, hw: 15, tilt: [0.02, 0.012], cup: [-3, 2] },
  { n: 2, name: 'The Long Drop', par: 3, tee: [462, -1444], pts: [], green: [424, -1562], r: 13, hw: 12, tilt: [-0.012, 0.026], cup: [2, -4] },
  { n: 3, name: 'Coral Elbow', par: 5, tee: [418, -1604], pts: [[428, -1660], [446, -1716], [510, -1738], [600, -1738]], green: [640, -1734], r: 12, hw: 15, tilt: [0.018, -0.016], cup: [4, 1] },
  { n: 4, name: 'Widow\'s Cove', par: 3, tee: [686, -1744], pts: [], green: [806, -1738], r: 13, hw: 12, tilt: [0.024, 0.01], cup: [3, 3] },
  { n: 5, name: 'Trade Wind', par: 4, tee: [848, -1738], pts: [[910, -1738], [985, -1730], [1030, -1690], [1042, -1640]], green: [1044, -1602], r: 12, hw: 15, tilt: [-0.016, 0.02], cup: [-2, -4] },
  { n: 6, name: 'Coming Home', par: 4, tee: [1044, -1538], pts: [[1006, -1494], [950, -1474], [890, -1470]], green: [858, -1472], r: 13, hw: 15, tilt: [0.012, -0.022], cup: [-4, -2] },
];
export const BUNKERS = [ // x, z, r, how long and which way
  [536, -1466, 5.5, 1.5, 0.5], [506, -1434, 5, 1.3, 1.2], [640, -1494, 6, 1.5, 0.2], [440, -1550, 5, 1.6, 1.1], [410, -1576, 5.5, 1.3, 2.2], [432, -1580, 4.4, 1.2, 0.4],
  [470, -1712, 6.5, 1.5, 0.7], [624, -1718, 5, 1.6, 0.3], [650, -1752, 4.6, 1.4, 0.1], [820, -1722, 5.4, 1.5, 2.6], [806, -1756, 4.8, 1.5, 0], [968, -1712, 6.5, 1.6, 2.7], [1026, -1610, 5, 1.6, 1.5], [1060, -1594, 4.8, 1.3, 1.4],
  [952, -1492, 6, 1.6, 2.8], [874, -1458, 5, 1.5, 0.4], [846, -1488, 5, 1.6, 0.2], [566, -1430, 5, 1.4, 2.9],
];
// the cart path, from the barn round all six holes and back
export const PATH = [[878, -1402], [886, -1436], [832, -1448], [778, -1456], [700, -1455], [612, -1447], [574, -1417], [532, -1420], [490, -1424], [473, -1437], [481, -1470], [468, -1528], [460, -1562], [446, -1590], [431, -1600], [446, -1640], [454, -1666], [482, -1694], [532, -1714], [604, -1707], [650, -1713], [676, -1736], [702, -1720],
  [745, -1698], [790, -1703], [832, -1706], [844, -1726], [876, -1714], [936, -1699], [984, -1693], [1007, -1668], [1016, -1636], [1011, -1592], [1024, -1562], [1034, -1546], [1046, -1518], [1046, -1494], [1030, -1470], [986, -1450], [940, -1449], [892, -1440], [886, -1436]];
export const LAKE = { x: 712, z: -1592, a: 84, b: 34 }, POND = { x: 960, z: -1590, a: 34, b: 22 };
const lakeSd = (L, x, z) => { const u = (x - L.x) / L.a, v = (z - L.z) / L.b, q = Math.atan2(v, u), k = 1 + 0.13 * Math.sin(q * 3 + 1) + 0.07 * Math.sin(q * 5 + 2), r = Math.hypot(u, v); return (k - r) * Math.min(L.a, L.b) * (r > 0.01 ? 1 : 1); };
export const waterSd = (x, z) => Math.max(lakeSd(LAKE, x, z), lakeSd(POND, x, z));

const seg = (px, pz, a, b) => { const vx = b[0] - a[0], vz = b[1] - a[1], t = clamp(((px - a[0]) * vx + (pz - a[1]) * vz) / (vx * vx + vz * vz || 1), 0, 1); return Math.hypot(px - a[0] - vx * t, pz - a[1] - vz * t); };
for (const H of HOLES) {
  H.line = [H.tee, ...H.pts, H.green]; H.len = 0; for (let i = 1; i < H.line.length; i++) H.len += Math.hypot(H.line[i][0] - H.line[i - 1][0], H.line[i][1] - H.line[i - 1][1]);
  H.pin = [H.green[0] + H.cup[0], H.green[1] + H.cup[1]]; const a = H.line[1]; H.yaw = Math.atan2(a[0] - H.tee[0], a[1] - H.tee[1]);
  const xs = H.line.map((p) => p[0]), zs = H.line.map((p) => p[1]); H.box = { x0: Math.min(...xs) - 40, x1: Math.max(...xs) + 40, z0: Math.min(...zs) - 40, z1: Math.max(...zs) + 40 };
}
const near = (H, x, z) => x > H.box.x0 && x < H.box.x1 && z > H.box.z0 && z < H.box.z1;
export const greenSd = (H, x, z) => { const dx = x - H.green[0], dz = z - H.green[1], q = Math.atan2(dz, dx); return H.r * (1 + 0.1 * Math.sin(q * 2 + H.n) + 0.07 * Math.sin(q * 3 + H.n * 2)) - Math.hypot(dx, dz); };
export const teeSd = (H, x, z) => { const c = Math.cos(H.yaw), s = Math.sin(H.yaw), dx = x - H.tee[0], dz = z - H.tee[1], u = Math.abs(dx * c - dz * s) - 3.4, v = Math.abs(dx * s + dz * c) - 4.6; return 1 - Math.hypot(Math.max(u, 0), Math.max(v, 0)) - Math.min(Math.max(u, v), 0); };
export const bunkSd = (B, x, z) => { const c = Math.cos(B[4]), s = Math.sin(B[4]), dx = x - B[0], dz = z - B[1], u = (dx * c + dz * s) / B[3], v = -dx * s + dz * c, q = Math.atan2(v, u); return B[2] * (1 + 0.16 * Math.sin(q * 3 + B[0]) + 0.08 * Math.sin(q * 2 + B[1])) - Math.hypot(u, v); };
// the fairway: a band along the line that swells and narrows, starting a little way out from the tee
export const fairSd = (H, x, z) => { if (!H.pts.length) return Math.max(-40, H.r + 7 - Math.hypot(x - H.green[0], z - H.green[1])); let d = 1e9; for (let i = 1; i < H.line.length; i++) d = Math.min(d, seg(x, z, H.line[i - 1], H.line[i])); return Math.min(H.hw + 2.5 * Math.sin(x * 0.05 + H.n) + 2 * Math.sin(z * 0.06), Math.hypot(x - H.tee[0], z - H.tee[1]) - 30 + H.hw) - d; };

// ------------------------------------------------------------------ how high the ground is
export const CELL = 3, GX = 357, GZ = -1809, NX = 250, NZ = 144; // (the grid ends exactly at ZF)
const raw = (x, z) => 1.7 + 1.5 * Math.sin(x * 0.0231 + 0.7) * Math.cos(z * 0.0207 + 0.4) + 0.9 * Math.sin(x * 0.041 - z * 0.033 + 2) + 0.5 * Math.sin(z * 0.071 + x * 0.013);
const rim = (x, z) => { const o = Math.max(FLAT.x0 - x, x - FLAT.x1, FLAT.z0 - z); return S(4, 46, ZF - z) * S(0, 30, o) * S(17, 38, AUR.sd(x, z)); }; // flat by the streets, the club and the sea
function height(x, z) {
  if (z >= ZF - 0.01) return 0;
  const sd = AUR.sd(x, z); if (sd < 17) return 0;
  let h = Math.max(0, raw(x, z)) * rim(x, z);
  for (const H of HOLES) { if (!near(H, x, z)) continue;
    { const d = greenSd(H, x, z); if (d > -12) { const G = H.gy === undefined ? (H.gy = Math.max(0.35, Math.max(0, raw(...H.green)) * rim(...H.green) + 0.45)) : H.gy, dx = x - H.green[0], dz = z - H.green[1], y = G + dx * H.tilt[0] + dz * H.tilt[1] + 0.07 * Math.sin(dx * 0.34 + H.n) * Math.cos(dz * 0.3); h += (y - h) * S(-12, -0.5, d); } }
    { const d = teeSd(H, x, z); if (d > -7) { const T = H.ty === undefined ? (H.ty = Math.max(0.3, Math.max(0, raw(...H.tee)) * rim(...H.tee) + 0.5)) : H.ty; h += (T - h) * S(-7, 0, d); } } }
  for (const B of BUNKERS) { if (Math.abs(x - B[0]) > 14 || Math.abs(z - B[1]) > 14) continue; const d = bunkSd(B, x, z); if (d > -3) h += 0.22 * S(-3, -0.4, d) * (1 - S(-0.4, 1, d)) - 0.75 * S(-0.3, 2.6, d); }
  const w = waterSd(x, z); if (w > -14) h += (-2.7 - h) * S(-14, 9, w);
  return h;
}
// Squares of 4 x 4 cells. Where nothing is going on (plain rough) a square is one flat piece with the same slant all over, so
// it takes two triangles instead of 32; the heights in between follow it, so neighbours always meet without a gap
export const TX = 62, TZ = 36, TILE = CELL * 4;
const KIND = new Uint8Array(TX * TZ); // 0 not known yet, 1 fine, 2 plain, 3 not there (sea and beach)
export function tileKind(i, j) {
  if (i < 0 || j < 0 || i >= TX || j >= TZ) return 2; const q = j * TX + i; if (KIND[q]) return KIND[q];
  const x = GX + (i + 0.5) * TILE, z = GZ + (j + 0.5) * TILE, sd = AUR.sd(x, z);
  const busy = sd < 25 || waterSd(x, z) > -24 || HOLES.some((H) => near(H, x, z) && (greenSd(H, x, z) > -21 || teeSd(H, x, z) > -17 || fairSd(H, x, z) > -10)) || BUNKERS.some((B) => bunkSd(B, x, z) > -13);
  return (KIND[q] = sd < 5 ? 3 : busy ? 1 : 2);
}
const HG = new Float32Array(NX * NZ).fill(NaN);
export const gridY = (i, j) => { if (i < 0 || j < 0 || i >= NX || j >= NZ) return 0; const q = j * NX + i; let v = HG[q]; if (v !== v) v = HG[q] = vertex(i, j); return v; };
function vertex(i, j) {
  const f = i & 3, g = j & 3, a = i >> 2, b = j >> 2; if (!f && !g) return height(GX + i * CELL, GZ + j * CELL);
  const P = (u, v) => gridY((a + u) * 4, (b + v) * 4), plain = (u, v) => tileKind(a + u, b + v) === 2;
  if (!g) { if (plain(0, 0) || plain(0, -1)) return P(0, 0) + (P(1, 0) - P(0, 0)) * f / 4; }
  else if (!f) { if (plain(0, 0) || plain(-1, 0)) return P(0, 0) + (P(0, 1) - P(0, 0)) * g / 4; }
  else if (plain(0, 0)) return f > g ? P(0, 0) + (P(1, 0) - P(0, 0)) * f / 4 + (P(1, 1) - P(1, 0)) * g / 4 : P(0, 0) + (P(1, 1) - P(0, 1)) * f / 4 + (P(0, 1) - P(0, 0)) * g / 4;
  return height(GX + i * CELL, GZ + j * CELL);
}
// the ground, exactly as it is drawn (two triangles a cell)
export function landY(x, z) {
  const sd = AUR.sd(x, z); if (sd < BEACH) return sd > 0 ? LOW * (1 - sd / BEACH) : LOW;
  if (z >= ZF) return 0;
  const u = (x - GX) / CELL, v = (z - GZ) / CELL, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, a = gridY(i, j), c = gridY(i + 1, j + 1);
  if (f > g) { const b = gridY(i + 1, j); return a + (b - a) * f + (c - b) * g; }
  const d = gridY(i, j + 1); return a + (c - d) * f + (d - a) * g;
}
export const slope = (x, z, e = 0.6) => [(landY(x + e, z) - landY(x - e, z)) / (2 * e), (landY(x, z + e) - landY(x, z - e)) / (2 * e)];
export const WATER = -1.1;
const inB = (x, z) => x > AUR.bx0 - 2 && x < AUR.bx1 + 2 && z > AUR.bz0 - 2 && z < AUR.bz1 + 2, inR = (r, x, z) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;
export const onDock = (x, z) => DOCKS.some((r) => inR(r, x, z));
export const inLake = (x, z) => z < -1500 && z > -1680 && inB(x, z) && waterSd(x, z) > -14 && landY(x, z) < WATER;
// dry land of the island (landings and piers included)
export const onAurelia = (x, z) => (inB(x, z) && AUR.sd(x, z) > 0 && !inLake(x, z)) || (x > 530 && x < 900 && z > -1200 && z < -890 && onDock(x, z));
export const nearAurelia = (x, z, m = 60) => x > AUR.bx0 - m && x < AUR.bx1 + m && z > AUR.bz0 - m && z < AUR.bz1 + m;
// height of what you stand on; null: not here
export const aureliaY = (x, z) => (onDock(x, z) ? 0 : landY(x, z));

// what a ball lies on: 'green' 'tee' 'sand' 'fairway' 'fringe' 'rough' 'water' 'path'
export function lie(x, z) {
  if (AUR.sd(x, z) < 1 || inLake(x, z)) return 'water';
  for (const B of BUNKERS) if (Math.abs(x - B[0]) < 12 && Math.abs(z - B[1]) < 12 && bunkSd(B, x, z) > 0) return 'sand';
  for (const H of HOLES) { if (!near(H, x, z)) continue; const g = greenSd(H, x, z); if (g > 0) return 'green'; if (teeSd(H, x, z) > 0) return 'tee'; if (g > -2.2) return 'fringe'; if (fairSd(H, x, z) > 0) return 'fairway'; }
  return AUR.sd(x, z) < SHORE_IN ? 'sand' : 'rough';
}
// free of play: trees and flowers may stand here
export const offCourse = (x, z, m) => z < ZF - 4 && AUR.sd(x, z) > SHORE_IN + 2 && waterSd(x, z) < -6 && !(x > FLAT.x0 - 4 && x < FLAT.x1 + 4 && z > FLAT.z0 - 4) && !HOLES.some((H) => { if (teeSd(H, x, z) > -m - 3 || greenSd(H, x, z) > -m || fairSd(H, x, z) > -m) return true; for (let i = 1; i < H.line.length; i++) if (seg(x, z, H.line[i - 1], H.line[i]) < m + 4) return true; return false; }) && !BUNKERS.some((B) => bunkSd(B, x, z) > -3);
export { BEACH, LOW };
