// The look of the flats: every building has its own interior style (colours, floor, the wall behind the TV, the ceiling),
// and the penthouses get the big pieces on top. buildings.js lays out the rooms and the furniture you use; this dresses
// them. Everything is drawn with the floor at y = 0.
import { F } from './models.js';
import * as FN from './furniture.js';
import * as K from './inkit.js';
import * as N from './nature.js';

const PI = Math.PI, GOLD = 0xc9a75a, WARM = 0xffdca8, INK = 0x1c1e23;
const S = {
  marina: { wall: 0xf4f5f1, floor: 0xc6a67e, wood: 0xb08a62, sofa: 0xdfe6e4, acc: 0x2fb8c4, trim: 0xc3c9ce, feat: 'flutes', f1: 0xf7f8f5, glow: 0x7fe9ff, stone: [0xe6ebea, 0xd2dcdc], curtain: 0xf4f4f0, kit: { col: 0x2f7f8c, upper: 0xf4f5f1, top: 0xf4f4f0, splash: 0xd6ecec } },
  walnut: { wall: 0xe2dccf, floor: 0x5a3b28, wood: 0x4a2e20, sofa: 0xb4693c, acc: 0x4f7a58, trim: 0xb88a4a, feat: 'slats', f1: 0x5a3826, glow: 0xffc98a, stone: [0x3a4640, 0x2f3a35], curtain: 0x4f6a58, kit: { col: 0x2b3a34, upper: 0x5a3b28, top: 0xe9e2d2, splash: 0x3f544a } },
  travertine: { wall: 0xf5eddf, floor: 0xb98f68, wood: 0x8c5e3c, sofa: 0xe8d8bf, acc: 0xd9774a, trim: GOLD, feat: 'marble', f1: 0xdcc8a6, glow: WARM, stone: [0xe6d6bc, 0xd9c6a6], curtain: 0xf0e2cc, kit: { col: 0xb0764c, upper: 0xf5eddf, top: 0xefe4d0, splash: 0xe0cba8 } },
  ice: { wall: 0xeef1f5, floor: 0x8d8a88, wood: 0x34383f, sofa: 0x35507a, acc: 0x7fc4ff, trim: 0xd3d8de, feat: 'marble', f1: 0xe9eef4, glow: 0xbfe4ff, stone: [0xf1f4f7, 0xb9c4d0], curtain: 0xdfe7ef, kit: { col: 0x2b3a54, upper: 0xf1f4f7, top: 0xf6f8fa, splash: 0xdfe8f0 } },
  coral: { wall: 0xfbeee4, floor: 0xc49a72, wood: 0x9a6a48, sofa: 0xff9a86, acc: 0x4fb8a8, trim: GOLD, feat: 'arches', f1: 0xffb8a4, glow: 0xffc8a0, stone: [0xfff3e8, 0xf4c8b8], curtain: 0xffd2c0, kit: { col: 0x5fb8a8, upper: 0xfff3e8, top: 0xfff8f0, splash: 0xffd8c8 } },
  blush: { wall: 0xfaeef0, floor: 0xd0ab8c, wood: 0x8a5a4c, sofa: 0xf2b6c6, acc: 0xff5f9e, trim: GOLD, feat: 'arches', f1: 0xf4a8bf, glow: 0xffb0d0, stone: [0xfff4f4, 0xf0ccd4], curtain: 0xf8d2dc, kit: { col: 0xd9839c, upper: 0xfff4f4, top: 0xfffaf8, splash: 0xffe0e8 } },
  loft: { wall: 0xe6dfd4, floor: 0x7a5a40, wood: 0x5a4030, sofa: 0x8a4a2c, acc: 0xffb52e, trim: INK, feat: 'brick', f1: 0x9a4c3a, glow: 0xff5fae, stone: [0x6e7074, 0x63656a], curtain: 0x4a4d54, beams: 0x2a2c31, kit: { col: 0x2a2c31, upper: 0x7a5a40, top: 0x8a6a48, splash: 0xe9e4dc } },
  pop: { wall: 0xf6f4ee, floor: 0xc8a47c, wood: 0xd9b98c, sofa: 0xffb52e, acc: 0x2fb0b8, trim: 0xf4f1ea, feat: 'blocks', f1: 0xf6f4ee, glow: WARM, stone: [0xf6f4ee, 0x2fb0b8], curtain: 0xffe2a8, kit: { col: 0xff6a5a, upper: 0xf6f4ee, top: 0xf6f4ee, splash: 0x9fdce0 } },
  casita: { wall: 0xfbf0dc, floor: 0xb5653c, floorF: F.STONE, wood: 0x6a4028, sofa: 0x2f7f8c, acc: 0xe0407a, trim: 0x6a4028, feat: 'tiles', f1: 0x2f7f8c, glow: 0xffd98a, stone: [0xf4e8d0, 0x2f7f8c], curtain: 0xf7dca8, beams: 0x5a3824, fan: true, kit: { col: 0x2f7f8c, upper: 0xfbf0dc, top: 0x8a5a38, splash: 0xffd98a } },
};
const OF = { icon: 'marina', palmera: 'walnut', bayfront: 'travertine', startower: 'ice', faena: 'coral', towah: 'blush', decosuites: 'coral', midlofts: 'loft', brickellst: 'pop', havanawalk: 'casita', mango: 'casita' };
export const flatStyle = (H) => S[OF[H.id]] || S.travertine;

// the wall behind the TV, w wide, drawn on the wall (x along it, +z into the room)
function feature(b, s, w, h) {
  const g = s.glow, hw = w / 2;
  if (s.feat === 'marble') { b.boxMM(-hw - 0.05, 0, 0, hw + 0.05, h, 0.03, g, F.EMIT); const n = Math.max(2, Math.round(w / 1.3)); for (let i = 0; i < n; i++) { const x0 = -hw + i * w / n, x1 = x0 + w / n; FN.rbox(b, x0 + 0.012, 0.02, 0.01, x1 - 0.012, h - 0.02, 0.08, 0.012, K.shade(s.f1, i % 2 ? 1 : 0.95), F.STONE); if (i) b.boxMM(x0 - 0.012, 0.02, 0.01, x0 + 0.012, h - 0.02, 0.086, s.trim, F.METAL); } }
  else if (s.feat === 'slats') { b.boxMM(-hw, 0, 0, hw, h, 0.03, K.shade(s.f1, 0.5)); for (let x = -hw + 0.06; x < hw; x += 0.13) b.boxMM(x - 0.04, 0, 0.03, x + 0.04, h, 0.085, K.shade(s.f1, 0.92 + (Math.round(x * 9) % 3) * 0.07), F.WOOD); b.boxMM(-hw, h - 0.05, 0.085, hw, h - 0.02, 0.1, g, F.EMIT, { bottom: true }); }
  else if (s.feat === 'flutes') { b.boxMM(-hw, 0, 0, hw, h, 0.02, s.f1); for (let x = -hw + 0.07; x < hw; x += 0.14) b.cyl(x, 0, 0.02, 0.065, h, 10, s.f1); for (const q of [-hw - 0.03, hw + 0.03]) b.boxMM(q - 0.02, 0, 0, q + 0.02, h, 0.05, g, F.EMIT); }
  else if (s.feat === 'arches') { b.boxMM(-hw, 0, 0, hw, h, 0.03, s.f1, F.STUCCO); for (const [c, r, y] of [[0, Math.min(1.3, hw * 0.5), 1.25], [-hw * 0.74, hw * 0.22, 1.5], [hw * 0.74, hw * 0.22, 1.5]]) { const n = 20; for (let k = 0; k < n; k++) { const a = k / n * PI, e = (k + 1) / n * PI, p = (t, q, z) => [c + Math.cos(t) * q, y + Math.sin(t) * q, z]; b.tri([c, y, 0.05], p(a, r, 0.05), p(e, r, 0.05), K.shade(s.f1, c ? 0.84 : 1.12), F.STUCCO); b.quad(p(a, r, 0.06), p(a, r + 0.05, 0.06), p(e, r + 0.05, 0.06), p(e, r, 0.06), g, F.EMIT); } b.boxMM(c - r, 0, 0.03, c + r, y, 0.05, K.shade(s.f1, c ? 0.84 : 1.12), F.STUCCO); for (const q of [-1, 1]) b.boxMM(c + q * (r + 0.025) - 0.025, 0, 0.03, c + q * (r + 0.025) + 0.025, y, 0.06, g, F.EMIT); } }
  else if (s.feat === 'brick') { b.boxMM(-hw, 0, 0, hw, h, 0.07, s.f1, F.BRICK); for (const q of [-hw, hw]) b.boxMM(q - 0.05, 0, 0, q + 0.05, h, 0.12, INK, F.METAL); K.flamingo(b, hw - 0.7, 1.35, 0.1, 1.1, g); }
  else if (s.feat === 'blocks') { b.boxMM(-hw, 0, 0, hw, h, 0.03, s.f1); const C = [0x2fb0b8, 0xffb52e, 0xff6a5a, 0x5a6ad0, 0xf2c9b0]; for (const [x0, y0, x1, y1, c] of [[0, 0.32, 0.36, 1, 0], [0.36, 0.72, 0.7, 1, 1], [0.7, 0.42, 1, 1, 2], [0, 0, 0.36, 0.32, 3], [0.36, 0, 0.7, 0.72, 4], [0.7, 0, 1, 0.42, 1]]) FN.rbox(b, -hw + x0 * w + 0.015, y0 * h + 0.015, 0.03, -hw + x1 * w - 0.015, y1 * h - 0.015, 0.075, 0.012, C[c]); }
  else { b.boxMM(-hw, 0, 0, hw, h, 0.03, K.shade(s.f1, 0.7)); const t = 0.3, nx = Math.floor(w / t), ny = Math.floor(1.8 / t), C = [s.f1, 0xf4e8d0, 0xe0a03a]; for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const x = -hw + (w - nx * t) / 2 + i * t, y = j * t; b.boxMM(x + 0.008, y + 0.008, 0.03, x + t - 0.008, y + t - 0.008, 0.045, (i + j) % 2 ? C[1] : C[0], F.STONE); const c = [x + t / 2, y + t / 2]; b.quad([c[0] - 0.09, c[1], 0.047], [c[0], c[1] - 0.09, 0.047], [c[0] + 0.09, c[1], 0.047], [c[0], c[1] + 0.09, 0.047], (i + j) % 2 ? C[0] : C[2]); } b.boxMM(-hw, ny * t, 0, hw, ny * t + 0.12, 0.09, s.wood, F.WOOD); b.boxMM(-hw, ny * t + 0.12, 0, hw, h, 0.035, s.wall, F.STUCCO); }
}
// a hanging fireplace with two sofas round it
function fireLounge(b, x, z, s, CH) {
  FN.rug(b, x, 0.014, z, 0, 6, 6, s.acc, K.shade(s.wall, 0.92), true);
  b.cyl(x, 1.35, z, 0.14, CH - 1.35, 16, INK, F.METAL); b.cyl(x, 0.95, z, 0.85, 0.5, 30, INK, F.METAL, 'y', 0.16); b.cyl(x, 0.3, z, 0.75, 0.16, 30, INK, F.METAL, 'y', 0.85); b.cyl(x, 0, z, 0.3, 0.3, 20, INK, F.METAL); b.cyl(x, 0.46, z, 0.7, 0.03, 30, 0x4a2a1a, F.STONE);
  for (let i = 0; i < 9; i++) b.cyl(x + Math.cos(i * 0.7) * 0.3, 0.48, z + Math.sin(i * 0.7) * 0.3, 0.11, 0.26 + (i % 3) * 0.1, 8, i % 2 ? 0xffb03a : 0xff7a2a, F.EMIT, 'y', 0.01);
  FN.sofa(b, x, 0, z - 2.35, 0, { w: 3.2, col: s.sofa, pillow: s.acc }); for (const q of [-1, 1]) FN.armchair(b, x + q * 2.3, 0, z + 0.3, -q * PI / 2, { col: K.shade(s.acc, 0.85) });
}
// R = the room: { x0, x1, z0, z1, CH, XL, lx, lz, kx1, kx0, bx, bz, bwx0, bwz1 }. Returns what you can bump into.
export function dressFlat(b, s, R) {
  const { x0, x1, z0, z1, CH, XL, lz, kx0, kx1, bx, bz, bwx0, solidBack } = R, w = x1 - x0, d = z1 - z0, hit = [];
  // ---- ceiling: dark beams, or a dropped edge with light washing over the middle
  if (s.beams) { K.beams(b, x0, z0, x1, z1, CH, 2.4, 'x', s.beams, 0.2, 0.18); b.boxMM(x0 + w * 0.5 - 0.1, CH - 0.3, z0, x0 + w * 0.5 + 0.1, CH - 0.2, z1, s.beams, F.WOOD, { bottom: true }); }
  else { const e = 0.75, y = CH - 0.16; for (const [a, c, g, h] of [[x0, z0, x1, z0 + e], [x0, z1 - e, x1, z1], [x0, z0 + e, x0 + e, z1 - e], [x1 - e, z0 + e, x1, z1 - e]]) b.boxMM(a, y, c, g, CH, h, 0xfafafa, 255, { bottom: true }); for (const [a, c, g, h] of [[x0 + e, z0 + e, x1 - e, z0 + e + 0.03], [x0 + e, z1 - e - 0.03, x1 - e, z1 - e], [x0 + e, z0 + e, x0 + e + 0.03, z1 - e], [x1 - e - 0.03, z0 + e, x1 - e, z1 - e]]) b.boxMM(a, y + 0.03, c, g, y + 0.09, h, s.glow, F.EMIT, { bottom: true }); }
  // ---- floors: stone in the hall and the kitchen, edged in metal
  const kz = z0 + Math.min(3.5, d * 0.32), kr = Math.min(kx1 + 0.7, bwx0 - 0.05); K.checker(b, x0 + 0.18, z0 + 0.18, kr, kz, 0.6, s.stone[0], s.stone[1], F.STONE, 0.022); K.floor(b, x0 + 0.18, kz, kr, kz + 0.04, 0.026, s.trim, F.METAL); K.floor(b, kr, z0 + 0.18, kr + 0.04, kz + 0.04, 0.026, s.trim, F.METAL);
  // ---- the wall behind the TV
  const fw = Math.min(5.2, 2 * Math.min(lz - z0 - 2.9, z1 - lz - (XL ? 0.6 : 0.9))); K.onWall(b, x0 + 0.18, lz, PI / 2, () => feature(b, s, Math.max(2.8, fw), Math.min(2.86, CH - 0.17)));
  // ---- panelling on the solid walls, window sills
  if (!XL) { const a = z0 + 2.0, c = lz - Math.max(2.8, fw) / 2 - 0.1; if (c - a > 1) K.onWall(b, x0 + 0.18, (a + c) / 2, PI / 2, () => K.wainscot(b, c - a, 1.0, K.shade(s.wall, 0.94), s.wall, 0.8, 255)); }
  if (solidBack && bwx0 - kx1 > 1.4) K.onWall(b, (kx1 + bwx0) / 2 + 0.05, z0 + 0.18, 0, () => K.wainscot(b, bwx0 - kx1 - 0.3, 1.0, K.shade(s.wall, 0.94), s.wall, 0.8, 255));
  b.boxMM(x0 + 0.18, 0.7, z1 - 0.3, x1 - 0.18, 0.76, z1 - 0.12, s.stone[0], F.STONE); b.boxMM(x1 - 0.3, 0.7, R.bwz1, x1 - 0.12, 0.76, z1 - 0.18, s.stone[0], F.STONE);
  // ---- the bedroom: light over the screen, two lamps on long cords, a glow under the bed
  b.boxMM(bx - 1.72, 2.36, bz - 1.5, x1 - 1.25, 2.39, bz - 1.44, s.glow, F.EMIT); b.boxMM(bx - 0.95, 0.03, bz - 1.2, bx + 0.95, 0.05, bz + 0.85, s.glow, F.EMIT); for (const q of d > 10 ? [-1.36, 1.36] : [-1.36]) FN.pendant(b, bx + q, CH, bz - 0.95, 1.55, s.trim, 0.1);
  if (s.fan) { const y = CH - 0.42; b.cyl(bx, y, bz + 0.2, 0.03, 0.4, 8, s.wood, F.WOOD); b.cyl(bx, y - 0.06, bz + 0.2, 0.13, 0.12, 16, s.wood, F.WOOD); for (let i = 0; i < 5; i++) FN.at(b, bx, y, bz + 0.2, i * PI * 0.4, () => FN.rbox(b, 0.14, -0.02, -0.07, 0.85, 0, 0.07, 0.008, K.shade(s.wood, 1.2), F.WOOD)); }
  if (!XL) return hit;
  // ================================ the penthouses
  const cx = (x0 + x1) / 2, pz = (z0 + z1) / 2;
  // a wall of wine between the kitchen and the bathroom
  { const a = kx1 + 1.2, c = Math.min(bwx0 - 0.7, a + 5.5), n = Math.max(1, Math.floor((c - a) / 1.1)); if (c - a > 1.6) { FN.rbox(b, a - 0.08, 0, z0 + 0.22, c + 0.08, 2.75, z0 + 0.8, 0.03, INK); b.boxMM(a, 0.12, z0 + 0.8, c, 2.62, z0 + 0.805, K.shade(s.glow, 0.45), F.EMIT); for (let r = 0; r < 8; r++) { const y = 0.2 + r * 0.305; b.boxMM(a, y - 0.03, z0 + 0.78, c, y, z0 + 0.98, s.trim, F.METAL); for (let x = a + 0.1, i = 0; x < c - 0.05; x += 0.17, i++) { b.cyl(x, y + 0.055, z0 + 0.8, 0.045, 0.2, 9, [0x1f3a26, 0x3a1016, 0x22301c, 0x4a3a18][(i * 3 + r) % 4], F.GLASS, 'z'); b.cyl(x, y + 0.055, z0 + 1.0, 0.018, 0.06, 7, (i + r) % 3 ? 0x8a1f2c : GOLD, 255, 'z'); } } for (let i = 0; i <= n; i++) { const x = a + (c - a) * i / n; b.boxMM(x - 0.025, 0.1, z0 + 0.78, x + 0.025, 2.65, z0 + 1.08, INK, F.METAL); } K.glass(b, a, 0.12, z0 + 1.09, c, 2.62, z0 + 1.1); hit.push([a - 0.1, z0, c + 0.1, z0 + 1.15, 2.75]); } }
  // a strip of garden between the front door and the living room, a slatted screen growing out of it
  { const z = z0 + d * 0.38, a = x0 + 0.5, c = x0 + Math.min(8, w * 0.28); FN.rbox(b, a, 0, z - 0.35, c, 0.55, z + 0.35, 0.04, s.stone[1], F.STONE); b.boxMM(a + 0.04, 0.02, z + 0.35, c - 0.04, 0.05, z + 0.37, s.glow, F.EMIT); for (let x = a + 0.35, i = 0; x < c - 0.2; x += 0.5, i++) { b.sphere(x, 0.62, z + (i % 2 ? 0.1 : -0.1), 0.34, 0.2 + (i % 3) * 0.07, 0.26, 9, 6, N.GREENS[i % N.GREENS.length], F.LEAF); if (i % 4 === 1) FN.plant(b, x, 0.45, z, { kind: 2, h: 1.7, pot: s.stone[1] }); } for (let x = a + 0.1; x < c; x += 0.24) b.boxMM(x - 0.025, 0.55, z - 0.04, x + 0.025, CH - 0.02, z + 0.04, s.wood, F.WOOD); hit.push([a, z - 0.4, c, z + 0.4, 2.8]); }
  // the fire, the study by the window, a sculpture, a long rug down the middle
  { const x = (R.lx + bx) / 2 + 0.6, z = z1 - 4.4; fireLounge(b, x, z, s, CH); hit.push([x - 0.8, z - 0.8, x + 0.8, z + 0.8, 1.4], [x - 1.6, z - 2.85, x + 1.6, z - 1.9, 0.9], [x - 2.7, z - 0.15, x - 1.85, z + 0.75, 0.8], [x + 1.85, z - 0.15, x + 2.7, z + 0.75, 0.8]); }
  { const x = x1 - 2.7, z = z0 + d * 0.5; FN.rug(b, x + 0.3, 0.014, z, 0, 3.4, 3.6, s.trim, K.shade(s.wall, 0.8)); K.desk(b, x, z, -PI / 2, { w: 2.0, col: s.wood }); FN.officeChair(b, x + 0.95, 0, z, -PI / 2, INK); FN.floorLamp(b, x + 1.3, 0, z - 1.5, -PI * 0.75, s.trim); hit.push([x - 0.45, z - 1.05, x + 0.45, z + 1.05, 1]); }
  { const x = bwx0 - 1.3, z = z0 + 6.8; FN.rbox(b, x - 0.4, 0, z - 0.4, x + 0.4, 0.8, z + 0.4, 0.03, s.stone[0], F.STONE); K.border(b, x - 0.4, z - 0.4, x + 0.4, z + 0.4, 0.02, s.glow, F.EMIT, 0.805); for (let i = 0; i < 26; i++) { const t = i / 26 * PI * 2; b.sphere(x + Math.cos(t) * 0.3, 1.32 + Math.sin(t * 2) * 0.3, z + Math.sin(t) * 0.18, 0.085, 0.085, 0.085, 10, 7, s.trim, F.METAL); } hit.push([x - 0.45, z - 0.45, x + 0.45, z + 0.45, 1.6]); }
  { const a = cx - 5.4, c = cx + 5.4, e = pz - 2.7, f = pz + 2.1; for (let x = a; x < c; x += 0.27) b.boxMM(x, CH - 0.2, e, x + 0.1, CH - 0.02, f, s.wood, F.WOOD, { bottom: true }); for (const z of [e, f]) { b.boxMM(a - 0.05, CH - 0.24, z - 0.06, c + 0.05, CH - 0.02, z + 0.06, s.wood, F.WOOD, { bottom: true }); b.boxMM(a, CH - 0.26, z - 0.02, c, CH - 0.24, z + 0.02, s.glow, F.EMIT, { bottom: true }); } } // a timber raft under the ceiling
  FN.sofa(b, cx - 7.2, 0, pz - 0.3, PI / 2, { w: 2.4, col: s.sofa, pillow: s.acc }); hit.push([cx - 7.7, pz - 1.6, cx - 6.7, pz + 1.0, 0.8]); FN.rug(b, cx + 2.4, 0.013, pz - 0.4, 0, 4.4, 3.4, s.acc, K.shade(s.wall, 0.86));
  for (const x of [cx - w * 0.24, cx + w * 0.24]) for (const q of [-1.2, 1.2]) FN.pendant(b, x + q * 0.2, CH, pz + q, 0.7 + (q > 0 ? 0.3 : 0), s.trim, 0.2);
  return hit;
}
