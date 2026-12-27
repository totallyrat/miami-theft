// The big FaceTime calls: whoever is on the other end is really there. The whole person, in a room of their own, walking
// about with the phone in their hand, putting it down, sitting, pointing at you. Smaller calls keep the bust in front of a
// backdrop (facetime.js). The people you play with look like this too, dressed the way they are and doing what they do.
//
// A little scene of its own with plain materials and its own light, so it looks the same on Low and on Ultra, day or night.
import * as THREE from './three.js';
import { G, clamp, smooth, angDiff } from './game.js';
import { GeoBuilder, F, MODELS } from './models.js';
import { MAT, U } from './render.js';
import { Character, CharRenderer } from './characters.js';
import * as FN from './furniture.js';
import * as K from './inkit.js';

const R = 3.2, H = 3.0, PI = Math.PI, HALF = PI / 2, ease = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
const SPOT = [0, -0.2], RING = [0, 0.85, 0.85];             // where they stand when the phone is propped up; the lap they walk
const seat = (b, z, c) => FN.sofa(b, 0, 0, z, 0, { w: 2.2, col: c });

// ---------------------------------------------------------------- the rooms
const wallN = (b, fn) => FN.at(b, 0, 0, -R, 0, fn), wallE = (b, fn) => FN.at(b, R, 0, 0, -HALF, fn), wallW = (b, fn) => FN.at(b, -R, 0, 0, HALF, fn), wallS = (b, fn) => FN.at(b, 0, 0, R, PI, fn);
function shell(b, wall, floor, o = {}) {
  b.boxMM(-R, -0.1, -R, R, 0, R, floor, o.ff || 255);
  if (o.tiles) K.checker(b, -R, -R, R, R, 0.8, floor, o.tiles, 255, 0.004);
  for (const f of [wallN, wallE, wallW, wallS]) f(b, () => { b.boxMM(-R, 0, -0.1, R, H, 0, wall); K.skirt(b, R * 2, o.skirt || K.shade(wall, 0.62)); if (o.band) b.boxMM(-R, 1.05, 0, R, 1.1, 0.02, o.band); });
  b.boxMM(-R, H, -R, R, H + 0.1, R, o.ceil || 0xf2eef0, 255, { bottom: true });
  for (const z of [-1.4, 1.2]) b.boxMM(-0.9, H - 0.04, z - 0.14, 0.9, H, z + 0.14, o.lamp || 0xfff2dc, F.EMIT, { bottom: true });
}
// the view out of a window: a dusk sky, the sun, towers and a palm
function view(b, w, y0, y1, top = 0x7a4a9a, low = 0xffa070) {
  const n = 7, c = (k) => [0, 8, 16].reduce((s, q) => s | Math.round(((low >> q) & 255) + (((top >> q) & 255) - ((low >> q) & 255)) * k) << q, 0);
  for (let i = 0; i < n; i++) b.boxMM(-w / 2, y0 + (y1 - y0) * i / n, 0.005, w / 2, y0 + (y1 - y0) * (i + 1) / n, 0.01, c(i / (n - 1)), F.EMIT);
  for (let i = 0, x = -w / 2; x < w / 2 - 0.05; i++) { const q = Math.min(w / 2 - x, 0.13 + (i * 7 % 5) * 0.035), h = (y1 - y0) * (0.2 + (i * 5 % 7) * 0.055); b.boxMM(x, y0, 0.01, x + q, y0 + h, 0.016, 0x3a2a58, F.EMIT); for (let y = y0 + 0.06; y < y0 + h - 0.05; y += 0.09) if ((i * 3 + Math.round(y * 50)) % 3) b.boxMM(x + 0.025, y, 0.016, x + q - 0.03, y + 0.035, 0.018, 0xffd98a, F.EMIT); x += q + 0.02; }
}
const windowWall = (b, xs, w, y0, y1, frame, top, low) => { for (const x of xs) FN.at(b, x, 0, 0, 0, () => { view(b, w, y0, y1, top, low); for (const s of [-1, 0, 1]) b.boxMM(s * w / 2 - 0.03, y0, 0, s * w / 2 + 0.03, y1, 0.06, frame); for (const y of [y0, y1, y0 + (y1 - y0) * 0.72]) b.boxMM(-w / 2 - 0.04, y - 0.03, 0, w / 2 + 0.04, y + 0.03, 0.07, frame); }); };
// outside: ground, a ring of sky, a skyline all the way round
function outside(b, ground, o = {}) {
  b.boxMM(-14, -0.1, -14, 14, 0, 14, ground); const n = 28, S = [[0, 0xff9a72], [2.2, 0xf4749a], [4.6, 0xb45aa8], [7.6, 0x6a4a9a], [12, 0x3a2f6a]];
  for (let i = 0; i < n; i++) { const a = i / n * PI * 2, e = (i + 1) / n * PI * 2, p = (t, y) => [Math.sin(t) * 13.6, y, Math.cos(t) * 13.6]; for (let j = 0; j < S.length - 1; j++) b.quad(p(a, S[j][0]), p(e, S[j][0]), p(e, S[j + 1][0]), p(a, S[j + 1][0]), S[j][1], F.EMIT), b.quad(p(a, S[j + 1][0]), p(e, S[j + 1][0]), p(e, S[j][0]), p(a, S[j][0]), S[j][1], F.EMIT); }
  for (let i = 0; i < 40; i++) { const a = i / 40 * PI * 2 + (i % 3) * 0.03, h = 1.4 + (i * 7 % 9) * 0.45, w = 0.7 + (i % 4) * 0.16; if (o.gap && Math.abs(angDiff(a, o.gap)) < 0.9) continue; FN.at(b, Math.sin(a) * 12.6, 0, Math.cos(a) * 12.6, a + PI, () => { b.boxMM(-w / 2, 0, -0.3, w / 2, h, 0.3, [0x4a3a68, 0x5a3f70, 0x3f3560][i % 3]); for (let y = 0.4; y < h - 0.2; y += 0.34) for (let x = -w / 2 + 0.12; x < w / 2 - 0.1; x += 0.2) if ((i * 5 + Math.round(x * 31 + y * 17)) % 3) b.boxMM(x, y, 0.3, x + 0.09, y + 0.16, 0.31, 0xffdf9a, F.EMIT); }); }
}
const palm = (b, x, z, h) => { for (let i = 0; i < 7; i++) b.cyl(x + Math.sin(i * 0.25) * 0.12, i * h / 7, z, 0.1 - i * 0.006, h / 7 + 0.02, 7, i % 2 ? 0x8a6a50 : 0x7a5c44); for (let i = 0; i < 9; i++) { const a = i / 9 * PI * 2, s = Math.sin(a), c = Math.cos(a), P = (r, y, w) => [x + 0.18 + s * r + c * w, h + y, z + c * r - s * w]; for (const [r0, y0, r1, y1, w] of [[0, 0, 0.75, 0.22, 0.17], [0.75, 0.22, 1.5, -0.32, 0.1]]) { b.quad(P(r0, y0, -w), P(r0, y0, w), P(r1, y1, w * 0.7), P(r1, y1, -w * 0.7), i % 2 ? 0x2f8a4a : 0x3aa05a); b.quad(P(r1, y1, -w * 0.7), P(r1, y1, w * 0.7), P(r0, y0, w), P(r0, y0, -w), 0x2a7a42); } } };
const lamp = (b, x, z) => { b.cyl(x, 0, z, 0.06, 3.1, 8, 0x2a2a34, F.METAL); b.sphere(x, 3.2, z, 0.2, 0.2, 0.2, 10, 7, 0xfff0c8, F.EMIT); };
const boxes = (b, w, seed = 0) => { for (let r = 0; r < 3; r++) { b.boxMM(-w / 2, 0.12 + r * 0.95, 0.05, w / 2, 0.2 + r * 0.95, 0.85, 0xd87a1d, F.METAL); for (let i = 0, x = -w / 2 + 0.1; x < w / 2 - 0.4; i++) { const q = 0.42 + ((i + r + seed) % 3) * 0.1, h = 0.36 + ((i * 3 + r + seed) % 4) * 0.09; if ((i * 3 + r + seed) % 6) { b.boxMM(x, 0.2 + r * 0.95, 0.12, x + q, 0.2 + r * 0.95 + h, 0.74, [0xb98a5a, 0xa87848, 0xc79a68, 0x7d8a5c][(i + r) % 4]); b.boxMM(x + q * 0.42, 0.2 + r * 0.95, 0.74, x + q * 0.58, 0.2 + r * 0.95 + h, 0.745, 0xe6d2a8); } x += q + 0.05; } } for (const s of [-1, 0, 1]) for (const z of [0.07, 0.83]) b.boxMM(s * (w / 2 - 0.03) - 0.03, 0, z - 0.03, s * (w / 2 - 0.03) + 0.03, 2.7, z + 0.03, 0x24508a, F.METAL); };
const neon = (b, pts, c, r = 0.022) => { for (let i = 0; i + 1 < pts.length; i++) { const [x, y] = pts[i], [p, q] = pts[i + 1], l = Math.hypot(p - x, q - y), n = Math.max(1, Math.round(l / 0.07)); for (let j = 0; j <= n; j++) b.sphere(x + (p - x) * j / n, y + (q - y) * j / n, 0.07, r, r, r, 6, 4, c, F.EMIT); } };

const DAY = { amb: [0.94, 0.9, 0.98], sun: [1.0, 0.88, 0.78] }, NIGHT = { amb: [0.72, 0.7, 0.95], sun: [1.0, 0.78, 0.72] };
const SETS = {
  mansion: { light: DAY, seat: -2.35, make(b) {
    shell(b, 0xf0b4c8, 0xf6efe8, { tiles: 0xe7b9c6, skirt: 0xfff6f0, band: 0xd9a441 });
    wallN(b, () => { windowWall(b, [-1.7, 0, 1.7], 1.25, 0.5, 2.7, 0xfff6f0, 0x8a5aa8, 0xffab78); for (const s of [-1, 1]) for (let i = 0; i < 5; i++) b.boxMM(s * (0.74 + i * 0.05) - 0.02, 0.05, 0.06, s * (0.74 + i * 0.05) + 0.02, 2.85, 0.12, i % 2 ? 0xffe3ec : 0xf7cfdc); }); seat(b, -2.35, 0xfdf8f4);
    wallE(b, () => { FN.art(b, 0, 1.0, 0.02, 0, 1.6, 1.2, 3); K.flamingo(b, 1.9, 1.1, 0.08, 1.1); FN.barCart(b, -1.9, 0, 0.45, 0); }); wallW(b, () => { FN.art(b, 0.9, 1.0, 0.02, 0, 1.1, 1.4, 5); FN.shelf(b, -1.4, 0, 0.2, 0); }); wallS(b, () => { FN.art(b, 0, 0.9, 0.02, 0, 2.2, 1.3, 9); });
    FN.plant(b, -2.5, 0, -2.4, { kind: 2, h: 2.2, pot: 0xffffff }); FN.plant(b, 2.5, 0, -2.4, { kind: 2, h: 2.2, pot: 0xffffff }); FN.floorLamp(b, 2.4, 0, 2.3, 0); FN.rug(b, 0, 0.01, -1.5, 0, 3, 2, 0xc2477a, 0xf6d9e2);
  } },
  office: { light: DAY, seat: -2.05, desk: true, make(b) {
    shell(b, 0x5a4438, 0x8a6246, { ff: F.WOOD, skirt: 0x33231a, ceil: 0xe9e2da }); wallN(b, () => { windowWall(b, [-1.55, 1.55], 2.2, 0.7, 2.6, 0x2a1e18, 0x5a78b0, 0xffd0a0); K.slats(b, 0.7, 0, H, 0x8a6246); });
    FN.at(b, 0, 0, -1.35, PI, () => { b.boxMM(-1.0, 0.72, -0.4, 1.0, 0.78, 0.4, 0x3a281e, F.WOOD); for (const s of [-1, 1]) b.boxMM(s * 0.94 - 0.04, 0, -0.38, s * 0.94 + 0.04, 0.72, 0.38, 0x2a1c14, F.WOOD); }); FN.officeChair(b, 0, 0, -2.12, 0); FN.tableLamp(b, -0.8, 0.78, -1.45); for (let i = 0; i < 4; i++) b.boxMM(0.62 + (i % 2) * 0.01, 0.78 + i * 0.03, -1.5, 0.88, 0.81 + i * 0.03, -1.2, [0xf4efe6, 0x2f6fde, 0xf4efe6, 0xc4232b][i]);
    wallE(b, () => { for (const x of [-1.9, -0.5, 0.9]) FN.shelf(b, x, 0, 0.2, 0); }); wallW(b, () => { FN.art(b, 0, 1.0, 0.02, 0, 1.8, 1.2, 7); FN.plant(b, 2.3, 0, 0.5, { kind: 0 }); K.clock(b, -1.6, 1.9); }); wallS(b, () => { FN.shelf(b, -1.4, 0, 0.2, 0); FN.art(b, 0.9, 1.0, 0.02, 0, 1.2, 1.2, 2); }); FN.rug(b, 0, 0.01, 0.6, 0, 3.4, 2.4, 0x7a2f3a, 0xc79a68);
  } },
  warehouse: { light: DAY, seat: -1.5, make(b) {
    shell(b, 0x3f5a58, 0x8d8a86, { skirt: 0x2a2c30, ceil: 0x3a3c42, band: 0xffc21c }); wallN(b, () => { FN.at(b, -1.75, 0, 0, 0, () => boxes(b, 2.5)); FN.at(b, 1.0, 0, 0, 0, () => { b.boxMM(-0.62, 0.75, 0.05, 2.05, 2.55, 0.1, 0x1f3f7a); b.boxMM(-0.66, 0.71, 0.03, 2.09, 2.59, 0.07, 0xd8c8a8, F.WOOD); const C = 0xbfe0ff; for (let i = 0; i < 64; i++) { const a = i / 64 * PI * 2; for (const r of [0.66, 0.42]) b.boxMM(0.7 + Math.cos(a) * r - 0.012, 1.65 + Math.sin(a) * r - 0.012, 0.1, 0.7 + Math.cos(a) * r + 0.012, 1.65 + Math.sin(a) * r + 0.012, 0.106, C, F.EMIT); if (i % 8 === 0) for (let q = 0.12; q < 0.66; q += 0.05) b.boxMM(0.7 + Math.cos(a) * q - 0.01, 1.65 + Math.sin(a) * q - 0.01, 0.1, 0.7 + Math.cos(a) * q + 0.01, 1.65 + Math.sin(a) * q + 0.01, 0.106, C, F.EMIT); } for (let i = 0; i < 5; i++) b.boxMM(1.55, 2.3 - i * 0.12, 0.1, 1.95 - (i % 3) * 0.08, 2.32 - i * 0.12, 0.106, C, F.EMIT); }); });
    K.crate(b, 0, 0, -1.55, 0, 1.0, 0.45, 0.6, 0x8a6a42); wallE(b, () => { FN.at(b, 0.4, 0, 0, 0, () => boxes(b, 3.6, 2)); }); wallW(b, () => { FN.at(b, 0.4, 0, 0, 0, () => K.rollerDoor(b, 3.0, 2.6, 0xb9bec4)); K.extinguisher(b, 2.4); }); wallS(b, () => { K.lockers(b, 6, 0xc8562a); }); K.pallet(b, 2.3, -2.2, 0.2, 0);
  } },
  garage: { light: DAY, seat: -1.5, make(b) {
    shell(b, 0x2f4a50, 0x77787c, { ceil: 0x33363c, band: 0xff8a00 }); wallN(b, () => { FN.at(b, -1.5, 0, 0, 0, () => { b.boxMM(-1.3, 0.95, 0, 1.3, 2.35, 0.03, 0xc98a3a, F.WOOD); for (let i = 0; i < 11; i++) { b.boxMM(-1.15 + i * 0.22, 1.9 - (i % 3) * 0.12, 0.03, -1.1 + i * 0.22, 2.2, 0.06, 0xc9ced4, F.METAL); b.boxMM(-1.17 + i * 0.22, 1.75 - (i % 3) * 0.12, 0.03, -1.08 + i * 0.22, 1.9 - (i % 3) * 0.12, 0.07, [0xc4232b, 0x2f6fde, 0x1c1d22][i % 3]); b.cyl(-1.1 + i * 0.22, 1.2, 0.05, 0.05 + (i % 3) * 0.015, 0.03, 14, 0x9aa0a8, F.METAL, 'z'); } }); });
    K.coverCar(b, 1.2, -2.0, HALF, 0x8a92b0); b.boxMM(-2.9, 0, -3.1, -1.5, 0.9, -2.55, 0xc4232b); for (let i = 0; i < 4; i++) b.boxMM(-2.85, 0.14 + i * 0.2, -2.55, -1.55, 0.16 + i * 0.2, -2.53, 0xe9e9e9, F.METAL); FN.stool(b, 0, 0, -1.5, 0.5, 0xc4232b, 0x9aa0a8);
    wallE(b, () => { for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { b.cyl(-1.6 + i * 1.0, 0.4 + j * 0.8, 0.02, 0.36, 0.24, 18, 0x17171a, F.RUBBER, 'z'); b.cyl(-1.6 + i * 1.0, 0.4 + j * 0.8, 0.2, 0.2, 0.08, 14, 0xb9bec4, F.METAL, 'z'); } }); wallW(b, () => K.rollerDoor(b, 4.0, 2.7, 0xc3c8ce)); wallS(b, () => { K.lockers(b, 5, 0x24508a); K.clock(b, 2, 2.1); });
  } },
  bikes: { light: NIGHT, seat: -2.35, make(b) {
    shell(b, 0x241f30, 0x4a4450, { ceil: 0x17151f, skirt: 0x111017, lamp: 0xffb0d8 }); wallN(b, () => { const ring = (x, y, r, c) => neon(b, Array.from({ length: 25 }, (_, i) => [x + Math.cos(i / 24 * PI * 2) * r, y + Math.sin(i / 24 * PI * 2) * r]), c); ring(-1.1, 1.9, 0.42, 0x29f0ff); ring(0.7, 1.9, 0.42, 0x29f0ff); neon(b, [[-1.1, 1.9], [-0.6, 2.4], [0.35, 2.4], [0.7, 1.9]], 0xff3f9e); neon(b, [[-0.6, 2.4], [-0.15, 1.85], [0.35, 2.4]], 0xff3f9e); neon(b, [[0.35, 2.4], [0.25, 2.62], [0.0, 2.62]], 0xffcf5c); }); seat(b, -2.35, 0x2a2226);
    wallE(b, () => { FN.shelf(b, 0, 0, 0.2, 0); neon(b, [[-2, 2.3], [2, 2.3]], 0xff3f9e); }); wallW(b, () => { FN.art(b, 0, 1, 0.02, 0, 1.6, 1.2, 4); neon(b, [[-2, 2.5], [2, 2.5]], 0x7d42ff); }); wallS(b, () => K.lockers(b, 6, 0x3a3444)); FN.rug(b, 0, 0.01, 0.4, 0, 3.2, 2.6, 0x7a2f3a, 0x2a2226);
  } },
  club: { light: NIGHT, seat: -2.35, make(b) {
    shell(b, 0x1a0e2a, 0x33244a, { tiles: 0x4a2f6a, ceil: 0x120a1c, skirt: 0xff3f9e, lamp: 0xc890ff }); wallN(b, () => { for (let i = 0; i < 13; i++) { const h = 0.7 + Math.abs(Math.sin(i * 1.3)) * 1.5; b.boxMM(-2.7 + i * 0.43, 0.4, 0, -2.45 + i * 0.43, 0.4 + h, 0.06, [0xff3f9e, 0xb93bea, 0x7d42ff, 0x35c8ff][i % 4], F.EMIT); } }); seat(b, -2.35, 0x8a2f7a);
    for (const f of [wallE, wallW]) f(b, () => { for (const s of [-1, 1]) { b.boxMM(s * 1.9 - 0.45, 0, 0.05, s * 1.9 + 0.45, 2.1, 0.7, 0x14121a); for (const y of [0.5, 1.35]) { b.cyl(s * 1.9, y, 0.7, 0.33, 0.03, 20, 0x3a3444, 255, 'z'); b.cyl(s * 1.9, y, 0.73, 0.12, 0.03, 14, 0xb93bea, F.EMIT, 'z'); } } neon(b, [[-1.0, 1.4], [-0.5, 2.1], [0, 1.4], [0.5, 2.1], [1.0, 1.4]], 0x35c8ff); }); wallS(b, () => { neon(b, [[-2, 2.2], [2, 2.2]], 0xffcf5c); b.boxMM(-1.4, 0, 0.1, 1.4, 1.1, 0.7, 0x2a1a3a); });
  } },
  street: { light: DAY, seat: -1.75, make(b) {
    outside(b, 0x8f8a92); b.boxMM(-5, 0, -3.4, 5, 3.4, -3.1, 0xe9d8c8); for (let i = 0; i < 9; i++) { b.sphere(-2.6 + i * 0.65, 1.55 + (i % 2) * 0.35, -3.1, 0.55, 0.62, 0.03, 14, 9, [0xff3f9e, 0x35c8ff, 0xffcf5c, 0x62e6a4, 0xff7b3a][i % 5]); b.sphere(-2.3 + i * 0.65, 1.75 - (i % 2) * 0.4, -3.08, 0.26, 0.3, 0.03, 12, 8, [0x7d42ff, 0xfff3e0, 0xc2477a][i % 3]); } b.boxMM(-5.1, 3.4, -3.5, 5.1, 3.55, -3.0, 0xb3a392);
    b.boxMM(-1.6, 0, -2.1, 1.6, 0.45, -1.6, 0xc9bfb4); lamp(b, 2.6, -2.2); palm(b, -3.0, -2.0, 4.2); palm(b, 3.8, 2.6, 3.8); palm(b, -3.6, 3.0, 4.4); lamp(b, -2.8, 2.6);
  } },
  docks: { light: NIGHT, seat: -1.65, make(b) {
    outside(b, 0x5c5a62, { gap: HALF }); b.boxMM(4.2, -0.05, -14, 14, 0.02, 14, 0x2f5f86); const c = [0xb5342b, 0x24639a, 0xc79a1e, 0x23854c, 0x6a4a8a];
    for (let r = 0; r < 2; r++) for (let i = 0; i < 3; i++) FN.at(b, -3.2 + i * 2.7 + r * 0.6, r * 2.05, -3.9, 0, () => { b.boxMM(-1.3, 0, -0.9, 1.3, 2.0, 0.9, c[(i * 2 + r * 3) % 5]); for (let k = 0; k < 13; k++) b.boxMM(-1.22 + k * 0.2, 0.1, 0.9, -1.13 + k * 0.2, 1.9, 0.94, K.shade(c[(i * 2 + r * 3) % 5], 0.8)); });
    K.crate(b, 0, 0, -1.7, 0.1, 1.1, 0.45, 0.6, 0x8a6a42); lamp(b, 2.2, -2.3); lamp(b, -2.7, 2.4); for (const z of [-2, 1.5]) { b.cyl(3.9, 0, z, 0.2, 0.5, 12, 0x24252b, F.METAL); b.cyl(3.9, 0.5, z, 0.27, 0.1, 12, 0x24252b, F.METAL); } FN.at(b, 9, 0, 4, 0.4, () => { for (const x of [-1, 1]) b.boxMM(x - 0.1, 0, -0.1, x + 0.1, 6, 0.1, 0xd8562a, F.METAL); b.boxMM(-4.5, 5.8, -0.15, 2.4, 6.2, 0.15, 0xd8562a, F.METAL); }); FN.at(b, -4.6, 0, 1.5, HALF, () => { b.boxMM(-1.8, 0, -0.9, 1.8, 2.2, 0.9, 0x24639a); });
  } },
  out: { light: DAY, seat: 0, make(b) { // wherever the people you play with happen to be
    outside(b, 0xd8cdbb, { gap: PI }); b.boxMM(-14, -0.05, -14, 14, 0.02, -5.5, 0x3f8fb0); b.boxMM(-14, 0, -5.6, 14, 0.5, -5.3, 0xf4efe6); for (const [x, z, h] of [[-2.8, -3.6, 4.6], [2.6, -4.2, 4.0], [3.9, 1.4, 4.4], [-4.0, 2.2, 4.0], [0.6, 4.6, 4.4]]) palm(b, x, z, h); lamp(b, -1.6, -4.6); lamp(b, 3.2, 3.6); lamp(b, -3.0, 4.0);
  } },
  inside: { light: DAY, seat: -2.35, make(b) { SETS.mansion.make(b); } },
  car: { light: DAY, seat: 0, make(b) {
    const T = 0x2a2630; for (const x of [0, 0.86]) { FN.rbox(b, x - 0.3, 0.12, -0.42, x + 0.3, 0.42, 0.22, 0.05, T); FN.rbox(b, x - 0.29, 0.36, -0.5, x + 0.29, 1.12, -0.3, 0.05, T); FN.rbox(b, x - 0.15, 1.14, -0.47, x + 0.15, 1.36, -0.35, 0.04, T); } FN.rbox(b, -0.4, 0.12, -1.5, 1.26, 0.45, -0.95, 0.05, 0x3a3444); FN.rbox(b, -0.4, 0.4, -1.65, 1.26, 1.02, -1.45, 0.05, 0x3a3444);
    b.boxMM(-0.56, 1.56, -1.7, 1.42, 1.62, 0.5, 0xe6e0da, 255, { bottom: true }); for (const x of [-0.56, 1.36]) { b.boxMM(x, 0, -1.9, x + 0.06, 0.86, 0.9, 0x4a4252); for (const z of [-1.72, -0.55, 0.62]) b.boxMM(x, 0.86, z - 0.05, x + 0.06, 1.58, z + 0.05, 0x24202a); } b.boxMM(-0.56, 0, -1.95, 1.42, 1.0, -1.8, 0x4a4252);
  } },
};

// ---------------------------------------------------------------- the scene
const V4 = () => new THREE.Vector4();
const hand = (c, x, y, z, w = 1) => { const I = c.pose.ik || (c.pose.ik = { f: -1, hL: V4(), hR: V4(), fL: V4(), fR: V4(), lean: 0, twist: 0, roll: 0 }); I.f = G.frame; I.hL.w = I.fL.w = I.fR.w = 0; I.lean = I.twist = I.roll = I.turn = I.side = 0; I.stand = true; I.hR.set(x, y, z, w); };
const copyLook = (a, b) => { if (a.model !== b.model) a.setModel(b.model); a.paint = b.paint; a.paint2 = b.paint2; a.skin = b.skin; a.hat = b.hat; a.wear = b.wear; a.fits = b.fits; };

class Actor { // one person with a phone
  constructor(dx = 0) { this.dx = dx; this.c = new Character('male', dx, 0, 0); this.c.y = 0; this.k = 0; this.a = 0; this.yaw = 0; this.pos = new THREE.Vector3(dx, 1.6, 1); this.look = new THREE.Vector3(dx, 1.5, 0); this.fov = 50; this.t = 0; this.react = null; }
  start(mode) { const c = this.c; this.mode = mode; this.t = 0; this.a = 0; this.react = null; c.vx = c.vz = 0; c.pose.activity = null; c.pose.actT = 0; c.pose.ik = null; const [x, z] = mode === 'walk' ? [RING[0], RING[1] + RING[2]] : mode === 'sit' ? [0, this.seat || SPOT[1]] : mode === 'car' ? [0, 0] : SPOT; c.x = this.dx + x; c.z = z; c.yaw = this.yaw = mode === 'walk' ? HALF : 0; this.k = mode === 'walk' || mode === 'hold' ? 0 : 1; this.snap = true; }
  // walk: a slow lap, phone held out · hold: standing still, phone held out · prop: the phone is on the table · sit · car
  step(dt, talking, act) {
    const c = this.c, dx = this.dx, m = this.react ? 'prop' : this.mode; this.t += dt; let vx = 0, vz = 0, want = null, there = true;
    if (this.react && (this.react.t -= dt) <= 0) this.react = null;
    if (m === 'walk') { const [cx, cz, r] = RING, ax = c.x - dx - cx, az = c.z - cz, d = Math.hypot(ax, az) || 1, out = (r - d) * 1.6, sp = 0.72, tx = az / d + ax / d * out, tz = -ax / d + az / d * out, l = Math.hypot(tx, tz) || 1; vx = tx / l * sp; vz = tz / l * sp; want = Math.atan2(vx, vz); }
    else if (m !== 'car') { const s = m === 'sit' ? [0, this.seat] : SPOT, ex = s[0] + dx - c.x, ez = s[1] - c.z, d = Math.hypot(ex, ez); there = d < 0.07; if (!there) { const sp = Math.min(1.15, 0.3 + d * 2.4); vx = ex / d * sp; vz = ez / d * sp; want = d > 0.25 ? Math.atan2(vx, vz) : 0; } else want = 0; }
    else want = 0;
    c.vx = vx; c.vz = vz; c.x += vx * dt; c.z += vz * dt; if (want !== null) c.yaw += angDiff(want, c.yaw) * Math.min(1, dt * 4.5); this.yaw += angDiff(c.yaw, this.yaw) * Math.min(1, dt * 7);
    const P = c.pose, still = there && m !== 'walk' && Math.abs(angDiff(0, c.yaw)) < 0.5, down = m === 'prop' || m === 'sit' || m === 'car';
    P.activity = m === 'car' ? 'sit' : !still ? null : this.react ? this.react.k : m === 'sit' ? (talking ? 'sittalk' : 'sit') : m === 'prop' ? (act || (talking ? 'talk' : 'listen')) : null; if (P.activity !== this.was) { this.was = P.activity; P.actT = 0; } P.style = this.react ? this.react.style || 0 : this.style || 0;
    c.animate(dt); if (m === 'car') P.idleT += 0;
    // the camera is the phone
    const k1 = down && (still || m === 'car') ? 1 : 0; this.k = clamp(this.k + (k1 - this.k > 0 ? 1 : -1) * dt / 0.55, 0, 1); const e = ease(this.k), s = Math.sin(this.yaw), q = Math.cos(this.yaw), bob = Math.hypot(vx, vz) * 0.022, n = (f, p) => Math.sin(this.t * f + p) * 0.006;
    // eye level: their own height, and half a metre lower on a sofa
    this.low = smooth(this.low || 0, P.activity === 'sit' || P.activity === 'sittalk' ? 0.5 : 0, 9, dt); const M = MODELS[c.model], eye = clamp((M && M.height || 1.78) - 0.14, 1.3, 1.75) - this.low;
    const hx = c.x + s * 0.68 - q * 0.17 + n(1.3, 0), hy = eye + 0.07 + Math.sin(this.t * 6.4) * bob + n(1.7, 1), hz = c.z + q * 0.68 + s * 0.17 + n(1.1, 2), top = eye - 0.03;
    const F1 = m === 'car' ? [dx + 0.3, eye + 0.04, 0.98, dx, eye - 0.16, 0, 50] : m === 'sit' ? [dx + 0.22, eye - 0.02, (this.seat || 0) + 1.85, dx, eye - 0.17, this.seat || 0, 40] : [dx + 0.26, eye - 0.22, 2.0, dx, eye - 0.3, SPOT[1], this.react ? 54 : 38];
    const mix = (a, b) => a + (b - a) * e; this.pos.set(mix(hx, F1[0]), mix(hy, F1[1]) + Math.sin(e * PI) * -0.08, mix(hz, F1[2])); this.look.set(mix(c.x + s * 0.03, F1[3]), mix(top, F1[4]), mix(c.z + q * 0.03, F1[5])); this.fov = mix(56, F1[6]);
    if (e < 0.7) hand(c, this.pos.x + s * 0.05 - q * 0.05, this.pos.y - 0.24, this.pos.z + q * 0.05 + s * 0.05, 1 - e); else P.ik = null;
  }
  aim(cam) { cam.position.copy(this.pos); cam.up.set(0, 1, 0); cam.lookAt(this.look); cam.fov = this.fov; }
}

export class LiveCall {
  constructor() {
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(50, 0.5, 0.05, 60); this.cr = new CharRenderer(this.scene, true); this.sets = {};
    this.a = new Actor(0); this.me = new Actor(60);
    const b = new GeoBuilder(); for (let i = 0; i < 6; i++) b.boxMM(50, i * 0.6, -2.4, 70, (i + 1) * 0.6, -2.3, [0xff8a7a, 0xf56a96, 0xd358a4, 0xa94cae, 0x7d42b0, 0x5a3a9a][i], F.EMIT); b.boxMM(50, -0.1, -3, 70, 0, 3, 0x6a4a8a); this.own = new THREE.Mesh(b.build(), this.mat = MAT.basicLite()); this.own.frustumCulled = false; this.scene.add(this.own);
    const s = new GeoBuilder(); for (let i = 0; i < 22; i++) for (const x of [-7, 7]) { const h = 3 + (i * 7 + (x > 0 ? 3 : 0)) % 9, w = 3.2; s.boxMM(x - 2, 0, -60 + i * 4, x + 2, h, -60 + i * 4 + w, [0xffb0a0, 0xf4d8b8, 0x9ad0c8, 0xe79ab8, 0xc8b8e0][i % 5]); for (let y = 0.8; y < h - 0.5; y += 1.1) for (let z = 0.4; z < w - 0.5; z += 0.9) s.boxMM(x - 2.02, y, -60 + i * 4 + z, x + 2.02, y + 0.6, -60 + i * 4 + z + 0.5, 0xffe9b8, F.EMIT); } s.boxMM(-30, -0.12, -70, 30, -0.02, 40, 0x5c5a62); s.boxMM(-40, 0, -72, 40, 30, -71, 0xff9a8a, F.EMIT); this.strip = new THREE.Mesh(s.build(), this.mat); this.strip.frustumCulled = false; this.strip.visible = false; this.scene.add(this.strip);
  }
  set(kind) { let S = this.sets[kind]; if (!S) { const b = new GeoBuilder(); b.sg = null; const D = SETS[kind] || SETS.warehouse; D.make(b); S = this.sets[kind] = new THREE.Mesh(b.build(), this.mat); S.frustumCulled = false; this.scene.add(S); } for (const k in this.sets) this.sets[k].visible = k === kind; this.kind = kind; this.strip.visible = kind === 'car'; this.light = (SETS[kind] || SETS.warehouse).light; this.a.seat = (SETS[kind] || SETS.warehouse).seat; }
  // who: { model, look, bg } for a contact, { peer } for somebody on your server
  open(who) {
    this.who = who; const A = this.a; this.beat = -1;
    if (who.peer) { copyLook(A.c, who.peer); this.set('out'); A.start('hold'); this.state = ''; }
    else { const c = A.c, L = who.look || {}; if (c.model !== who.model) c.setModel(who.model); c.paint = L.paint || null; c.paint2 = L.paint2 || null; c.skin = L.skin || null; c.hat = L.hat || null; c.fits = L.fits || null; c.wear = null; this.set(who.bg || 'warehouse'); A.start('walk'); }
    copyLook(this.me.c, G.player.char); this.me.start('hold'); this.own.visible = true;
  }
  react(mine, k) { const R = { wave: { k: 'wave', t: 2.6 }, dance: { k: 'dance', t: 6, style: 1 }, cheer: { k: 'celebrate', t: 2.6 } }[k]; if (R) (mine ? this.me : this.a).react = Object.assign({}, R); }
  step(dt, call) {
    const A = this.a, who = this.who; dt = Math.min(dt, 0.05);
    const line = call.lines && call.lines[call.idx], talking = !!line && call.chars < line.length;
    if (who.peer) { // what they're really doing
      const p = who.peer, v = p.vehicle, s = v ? 'car' : Math.hypot(p.vx || 0, p.vz || 0) > 0.5 || p.pose.walk > 0.4 ? 'walk' : 'hold', room = v ? 'car' : p.fits === undefined ? 'out' : Math.abs(p.x) > 6000 || Math.abs(p.z) > 6000 ? 'inside' : 'out';
      copyLook(A.c, p); if (room !== this.kind) { this.set(room); A.start(s); } this.hold = s === A.mode ? 0 : (this.hold || 0) + dt; if (this.hold > 0.5) { A.mode = s; this.hold = 0; } A.step(dt, false, null);
      if (v) this.strip.position.z = -((this.sz = (this.sz || 0) + dt * Math.min(30, Math.hypot(v.vx || 0, v.vz || 0))) % 4);
    } else {
      if (call.idx !== this.beat && line) { // a new line: a new bit of business
        this.beat = call.idx; const plan = call.acts && call.acts[call.idx], auto = ['walk', 'prop', 'sit', 'prop', 'walk', 'sit'], [m, x] = String(plan || auto[(call.idx + (call.live | 0)) % auto.length]).split(':'); A.mode = m; A.style = (call.idx * 2 + 1) % 4; this.act = x || (/\?\s*$/.test(line) ? 'shrug' : /!/.test(line) ? 'point' : null); this.actT = 1.7;
      }
      if (A.k > 0.95) this.actT -= dt; A.step(dt, talking, talking && this.actT > 0 ? this.act : null);
    }
    copyLook(this.me.c, G.player.char); this.me.mode = 'hold'; this.me.step(dt, false, null);
  }
  draw(r, scr, H, corners) {
    const L = this.light, K0 = [U.uIndoor.value, U.uNight.value, U.uFogNear.value, U.uFogFar.value, U.uFlash.value], a = U.uAmb.value.clone(), s = U.uSunCol.value.clone(), d = U.uSunDir.value.clone(), ac = r.autoClear, ql = G.quality.charDist;
    U.uIndoor.value = 0; U.uNight.value = 1; U.uFogNear.value = 500; U.uFogFar.value = 900; U.uFlash.value = 0; U.uAmb.value.setRGB(...L.amb); U.uSunCol.value.setRGB(...L.sun);
    r.autoClear = false; r.setRenderTarget(null); r.setScissorTest(true); r.setClearColor(0x000000, 1); void ql;
    const shot = (A, x, y, w, h, main) => {
      this.cam.aspect = w / h; A.aim(this.cam); this.cam.updateProjectionMatrix(); if (main) { const f = this.who && this.who.peer ? 0.74 : 1, E = this.cam.projectionMatrix.elements; E[0] *= f; E[5] *= f; E[8] += 0.17; E[9] += f < 1 ? -0.12 : 0.1; this.cam.projectionMatrixInverse.copy(this.cam.projectionMatrix).invert(); } /* a little to the left and down: you are in the top right corner */ this.cam.updateMatrixWorld(); this.cam.matrixWorldInverse.copy(this.cam.matrixWorld).invert();
      // the light comes from just beside the phone
      U.uSunDir.value.set(A.pos.x - A.c.x + 0.5, 1.0, A.pos.z - A.c.z + 0.2).normalize();
      this.cr.begin(this.cam); this.cr.push(A.c); this.cr.end(); r.setViewport(x, y, w, h); r.setScissor(x, y, w, h); if (main) corners(); else r.clear(true, true, false); r.render(this.scene, this.cam);
    };
    shot(this.a, scr.left, H - scr.bottom, scr.width, scr.height, true);
    const w = Math.round(scr.width * 0.27), h = Math.round(w * 1.42), k = scr.width / 390; shot(this.me, Math.round(scr.right - w - 14 * k), Math.round(H - scr.top - h - 104 * k), w, h);
    r.setScissorTest(false); r.setViewport(0, 0, innerWidth, innerHeight); r.autoClear = ac;
    [U.uIndoor.value, U.uNight.value, U.uFogNear.value, U.uFogFar.value, U.uFlash.value] = K0; U.uAmb.value.copy(a); U.uSunCol.value.copy(s); U.uSunDir.value.copy(d);
  }
}
