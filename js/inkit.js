// The interior kit: what makes a room read as a real place. Ceilings with lights set into them, doors with frames and
// handles, lockers, racks, pipes, monitors, pallets. Used by the heist lobbies (planroom.js), the casino's back of house
// (casinobh.js) and the Government Tower (govbh.js).
// Wall pieces are drawn in a wall frame: use onWall(b, x, z, yaw, fn); inside it x runs along the wall and +z comes out of it.
import * as THREE from './three.js';
import { G } from './game.js';
import { F, GeoBuilder } from './models.js';
import { MAT } from './render.js';
import { SignBuilder } from './signs.js';
import { shade, text, textPx } from './archi.js';
import { at, rbox, plant } from './furniture.js';

export const GOLD = 0xc9a75a, STEEL = 0x9aa0a6, DARK = 0x1c1a20, CREAM = 0xf0e8dc, PINK = 0xff2fa0, HAZ = 0xf2b51d;
export const onWall = (b, x, z, yaw, fn) => at(b, x, 0, z, yaw, fn);
const Q = (b, x0, y0, x1, y1, z, c, f = 255) => b.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], c, f);
const flat = (b, x0, z0, x1, z1, y, c, f = 255) => b.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], c, f);
export const word = (b, str, x, y, z, w, h, col, emit = true, font = 0) => text(b, str, x, y, z, textPx(str, w, h), col, emit ? F.EMIT : 255, font);
export const disc = (b, x, y, z, r, c, f = 255, n = 28) => b.cyl(x, y, z, r, 0.006, n, c, f);

// ---------------------------------------------------------------- floors
export function checker(b, x0, z0, x1, z1, s, c1, c2, f = F.STONE, y = 0.03) {
  flat(b, x0, z0, x1, z1, y, c1, f);
  for (let i = 0, x = x0; x < x1 - 0.01; x += s, i++) for (let j = 0, z = z0; z < z1 - 0.01; z += s, j++) if ((i + j) % 2) flat(b, x, z, Math.min(x + s, x1), Math.min(z + s, z1), y + 0.004, c2, f);
}
export const floor = flat;
export function border(b, x0, z0, x1, z1, w, c, f = F.STONE, y = 0.036) { flat(b, x0, z0, x1, z0 + w, y, c, f); flat(b, x0, z1 - w, x1, z1, y, c, f); flat(b, x0, z0 + w, x0 + w, z1 - w, y, c, f); flat(b, x1 - w, z0 + w, x1, z1 - w, y, c, f); }
// a striped strip along x (or z): yellow and black
export function hazard(b, x0, z0, x1, z1, y = 0.035) {
  const alongX = x1 - x0 > z1 - z0, L = alongX ? x1 - x0 : z1 - z0, W = alongX ? z1 - z0 : x1 - x0, s = Math.max(0.2, W);
  flat(b, x0, z0, x1, z1, y, HAZ);
  for (let p = 0; p < L - s * 0.5; p += s * 2) { const e = Math.min(p + s, L), k = Math.min(s, L - e) ;
    if (alongX) b.quad([x0 + p, y + 0.003, z1], [x0 + e, y + 0.003, z1], [x0 + e + k, y + 0.003, z0], [x0 + p + k, y + 0.003, z0], 0x16151a);
    else b.quad([x0, y + 0.003, z0 + p + k], [x0, y + 0.003, z0 + e + k], [x1, y + 0.003, z0 + e], [x1, y + 0.003, z0 + p], 0x16151a); }
}
export function rail(b, x0, z0, x1, z1, y0, y1, t, c, f = 255) { b.boxMM(Math.min(x0, x1) - (x0 === x1 ? t : 0), y0, Math.min(z0, z1) - (z0 === z1 ? t : 0), Math.max(x0, x1) + (x0 === x1 ? t : 0), y1, Math.max(z0, z1) + (z0 === z1 ? t : 0), c, f); }

// ---------------------------------------------------------------- ceilings
export function troffer(b, x, y, z, w = 1.2, d = 0.6, c = 0xfff2dc) { // a light set into the ceiling (y = ceiling)
  for (const s of [-1, 1]) { b.boxMM(x - w / 2 - 0.05, y - 0.05, z + s * d / 2 - (s < 0 ? 0.05 : 0), x + w / 2 + 0.05, y, z + s * d / 2 + (s > 0 ? 0.05 : 0), 0xd8d8da, 255, { bottom: true }); b.boxMM(x + s * w / 2 - (s < 0 ? 0.05 : 0), y - 0.05, z - d / 2, x + s * w / 2 + (s > 0 ? 0.05 : 0), y, z + d / 2, 0xd8d8da, 255, { bottom: true }); }
  b.quad([x - w / 2, y - 0.02, z - d / 2], [x + w / 2, y - 0.02, z - d / 2], [x + w / 2, y - 0.02, z + d / 2], [x - w / 2, y - 0.02, z + d / 2], c, F.EMIT);
}
export function tube(b, x, y, z, len, ax = 'x', c = 0xfff2dc) { // a hanging batten
  const X = ax === 'x' ? len / 2 : 0.07, Z = ax === 'x' ? 0.07 : len / 2;
  b.boxMM(x - X, y - 0.3, z - Z, x + X, y - 0.22, z + Z, 0x3a3c42, F.METAL, { bottom: true }); b.boxMM(x - X * 0.97, y - 0.34, z - Z * (ax === 'x' ? 0.6 : 0.97), x + X * 0.97, y - 0.3, z + Z * (ax === 'x' ? 0.6 : 0.97), c, F.EMIT, { bottom: true });
  for (const s of [-1, 1]) b.boxMM(x + (ax === 'x' ? s * len * 0.4 : 0) - 0.008, y - 0.22, z + (ax === 'x' ? 0 : s * len * 0.4) - 0.008, x + (ax === 'x' ? s * len * 0.4 : 0) + 0.008, y, z + (ax === 'x' ? 0 : s * len * 0.4) + 0.008, 0x3a3c42, F.METAL);
}
export function gridCeil(b, x0, z0, x1, z1, y, s = 1.2, c = 0xcfcfd2) { for (let x = x0 + s; x < x1 - 0.1; x += s) b.boxMM(x - 0.015, y - 0.015, z0, x + 0.015, y, z1, c, 255, { bottom: true, top: false }); for (let z = z0 + s; z < z1 - 0.1; z += s) b.boxMM(x0, y - 0.015, z - 0.015, x1, y, z + 0.015, c, 255, { bottom: true, top: false }); }
export function coffers(b, x0, z0, x1, z1, y, nx, nz, c, glow) { // deep beams with a glowing panel in each field
  const w = (x1 - x0) / nx, d = (z1 - z0) / nz;
  for (let i = 0; i <= nx; i++) b.boxMM(x0 + i * w - 0.16, y - 0.38, z0, x0 + i * w + 0.16, y, z1, c, F.STUCCO, { bottom: true });
  for (let j = 0; j <= nz; j++) b.boxMM(x0, y - 0.36, z0 + j * d - 0.16, x1, y, z0 + j * d + 0.16, c, F.STUCCO, { bottom: true });
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const cx = x0 + (i + 0.5) * w, cz = z0 + (j + 0.5) * d, a = w / 2 - 0.3, e = d / 2 - 0.3;
    for (const s of [-1, 1]) { b.boxMM(cx - a, y - 0.12, cz + s * e - 0.04, cx + a, y - 0.08, cz + s * e + 0.04, glow, F.EMIT, { bottom: true }); b.boxMM(cx + s * a - 0.04, y - 0.12, cz - e, cx + s * a + 0.04, y - 0.08, cz + e, glow, F.EMIT, { bottom: true }); } }
}
export function beams(b, x0, z0, x1, z1, y, step, ax, c = 0x8a867d, h = 0.4, w = 0.35) { if (ax === 'z') for (let x = x0 + step / 2; x < x1; x += step) b.boxMM(x - w / 2, y - h, z0, x + w / 2, y, z1, c, 255, { bottom: true, top: false }); else for (let z = z0 + step / 2; z < z1; z += step) b.boxMM(x0, y - h, z - w / 2, x1, y, z + w / 2, c, 255, { bottom: true, top: false }); }
export function pipe(b, ax, a0, a1, y, o, r = 0.06, c = 0xb7bcc2, f = F.METAL) { // along x at z = o, or along z at x = o, with joints and hangers
  const L = a1 - a0;
  if (ax === 'x') b.cyl(a0, y, o, r, L, 9, c, f, 'x'); else b.cyl(o, y, a0, r, L, 9, c, f, 'z');
  for (let p = a0 + 1.2; p < a1; p += 3.6) { if (ax === 'x') { b.cyl(p, y, o, r * 1.3, 0.09, 9, shade(c, 0.8), f, 'x'); b.boxMM(p + 0.4, y, o - 0.008, p + 0.416, y + 0.5, o + 0.008, 0x5a5d62, F.METAL); } else { b.cyl(o, y, p, r * 1.3, 0.09, 9, shade(c, 0.8), f, 'z'); b.boxMM(o - 0.008, y, p + 0.4, o + 0.008, y + 0.5, p + 0.416, 0x5a5d62, F.METAL); } }
}
export function duct(b, ax, a0, a1, y, o, w = 0.6, h = 0.35, c = 0xb9bec4) { // y = underside
  const box = (p, q, g, col) => (ax === 'x' ? b.boxMM(p, y - g, o - w / 2 - g, q, y + h + g, o + w / 2 + g, col, F.METAL, { bottom: true }) : b.boxMM(o - w / 2 - g, y - g, p, o + w / 2 + g, y + h + g, q, col, F.METAL, { bottom: true }));
  box(a0, a1, 0, c); for (let p = a0; p < a1; p += 1.5) box(p, p + 0.05, 0.03, shade(c, 0.85));
  for (let p = a0 + 2; p < a1 - 0.6; p += 4.5) { if (ax === 'x') for (let k = 0; k < 4; k++) b.boxMM(p, y + 0.06 + k * 0.06, o + w / 2, p + 0.7, y + 0.085 + k * 0.06, o + w / 2 + 0.02, 0x3a3c42); else for (let k = 0; k < 4; k++) b.boxMM(o + w / 2, y + 0.06 + k * 0.06, p, o + w / 2 + 0.02, y + 0.085 + k * 0.06, p + 0.7, 0x3a3c42); }
}
export function tray(b, ax, a0, a1, y, o, cols = [0x2f6fde, 0x1a1a1e, 0xf2c14e, 0x1a1a1e]) { // cable tray
  const w = 0.36, bx = (p, q, y0, y1, o0, o1, c, f = F.METAL) => (ax === 'x' ? b.boxMM(p, y0, o + o0, q, y1, o + o1, c, f, { bottom: true }) : b.boxMM(o + o0, y0, p, o + o1, y1, q, c, f, { bottom: true }));
  bx(a0, a1, y, y + 0.09, -w / 2, -w / 2 + 0.02, 0x8a9096); bx(a0, a1, y, y + 0.09, w / 2 - 0.02, w / 2, 0x8a9096); for (let p = a0; p < a1; p += 0.5) bx(p, p + 0.04, y, y + 0.02, -w / 2, w / 2, 0x8a9096);
  cols.forEach((c, i) => bx(a0, a1, y + 0.02, y + 0.06, -w / 2 + 0.05 + i * 0.07, -w / 2 + 0.1 + i * 0.07, c, F.RUBBER));
}

// ---------------------------------------------------------------- on the wall (use inside onWall)
export function skirt(b, w, c = 0x2a2830, h = 0.14) { b.boxMM(-w / 2, 0, 0, w / 2, h, 0.03, c); }
export function wainscot(b, w, h, c, cap = shade(c, 0.7), pw = 1.1, f = F.WOOD) {
  const n = Math.max(1, Math.round(w / pw)), s = w / n;
  b.boxMM(-w / 2, 0, 0, w / 2, h, 0.03, c, f); b.boxMM(-w / 2, 0, 0, w / 2, 0.16, 0.05, cap, f); b.boxMM(-w / 2, h - 0.06, 0, w / 2, h, 0.07, cap, f);
  for (let i = 0; i < n; i++) { const x0 = -w / 2 + i * s + 0.12, x1 = x0 + s - 0.24, y0 = 0.28, y1 = h - 0.18; if (y1 - y0 < 0.15) continue; b.boxMM(x0, y0, 0.03, x1, y1, 0.045, shade(c, 0.82), f); rbox(b, x0 + 0.05, y0 + 0.05, 0.02, x1 - 0.05, y1 - 0.05, 0.065, 0.015, shade(c, 1.08), f); }
}
export function slats(b, w, y0, y1, c, gap = 0.16) { for (let x = -w / 2 + gap / 2; x < w / 2; x += gap) b.boxMM(x - gap * 0.3, y0, 0, x + gap * 0.3, y1, 0.05, c, F.WOOD); }
export function doorSet(b, o = {}) { // two leaves (or one) in a frame: o = { w, h, col, frame, n, win, push, kick, exit, bar }
  const w = o.w || 1.6, h = o.h || 2.25, n = o.n || (w > 1.25 ? 2 : 1), c = o.col || 0x6a7078, fr = o.frame || shade(c, 0.55), f = o.flag === undefined ? 255 : o.flag;
  for (const s of [-1, 1]) b.boxMM(s > 0 ? w / 2 : -w / 2 - 0.12, 0, 0, s > 0 ? w / 2 + 0.12 : -w / 2, h + 0.12, 0.12, fr, F.METAL); b.boxMM(-w / 2 - 0.12, h, 0, w / 2 + 0.12, h + 0.12, 0.12, fr, F.METAL);
  for (let i = 0; i < n; i++) {
    const lw = w / n, x0 = -w / 2 + i * lw + 0.012, x1 = x0 + lw - 0.024, hs = n === 1 ? 1 : i ? -1 : 1, hx = hs > 0 ? x1 - 0.13 : x0 + 0.13;
    b.boxMM(x0, 0.01, 0, x1, h - 0.012, 0.06, c, f);
    if (o.kick !== false) b.boxMM(x0 + 0.04, 0.04, 0.06, x1 - 0.04, 0.3, 0.066, 0xb9bec4, F.METAL);
    if (o.win) { const wx = hx - hs * 0.02, ww = o.win === 'big' ? lw * 0.7 : 0.18, cx = o.win === 'big' ? (x0 + x1) / 2 : wx; b.boxMM(cx - ww / 2 - 0.03, o.win === 'big' ? 0.7 : 1.22, 0.06, cx + ww / 2 + 0.03, h - 0.22, 0.072, fr, F.METAL); b.boxMM(cx - ww / 2, o.win === 'big' ? 0.73 : 1.25, 0.06, cx + ww / 2, h - 0.25, 0.078, 0x24384a, F.GLASS); }
    if (o.panels) for (const [a, e] of [[0.36, 0.95], [1.12, h - 0.2]]) { b.boxMM(x0 + 0.1, a, 0.06, x1 - 0.1, e, 0.07, shade(c, 0.8), f); rbox(b, x0 + 0.14, a + 0.04, 0.05, x1 - 0.14, e - 0.04, 0.085, 0.015, shade(c, 1.1), f); }
    if (o.bar) { b.boxMM(x0 + 0.08, 0.98, 0.06, x1 - 0.08, 1.05, 0.13, 0xc9ced4, F.METAL); } else if (o.push) b.boxMM(hx - 0.05, 0.95, 0.06, hx + 0.05, 1.3, 0.068, 0xc9ced4, F.METAL);
    else { b.boxMM(hx - 0.03, 0.92, 0.06, hx + 0.03, 1.14, 0.07, 0xb9bec4, F.METAL); b.boxMM(hx - (hs > 0 ? 0.13 : 0), 1.0, 0.09, hx + (hs > 0 ? 0 : 0.13), 1.03, 0.12, 0xc9ced4, F.METAL); b.boxMM(hx - 0.012, 1.0, 0.06, hx + 0.012, 1.03, 0.12, 0xc9ced4, F.METAL); }
  }
}
export function plate(b, str, y, w, h = 0.36, col = 0xffffff, bg = 0x23222a, emit = true, f = 255) { b.boxMM(-w / 2, y, 0, w / 2, y + h, 0.04, bg, f); word(b, str, 0, y + h * 0.28, 0.046, w - 0.24, h * 0.44, col, emit); }
export function exitSign(b, y, str = 'EXIT', w = 0.9) { b.boxMM(-w / 2, y, 0.02, w / 2, y + 0.26, 0.08, 0x0c3a22, 255); b.boxMM(-w / 2 + 0.02, y + 0.02, 0.08, w / 2 - 0.02, y + 0.24, 0.084, 0x0f7a3c, F.EMIT); word(b, str, 0, y + 0.08, 0.09, w - 0.16, 0.1, 0xffffff); }
export function elevator(b, o = {}) { // a pair of brushed doors in a stone or metal surround
  const w = o.w || 1.9, h = o.h || 2.4, c = o.col || GOLD, s = o.frame || 0x2a2428;
  b.boxMM(-w / 2 - 0.45, 0, 0, -w / 2, h + 0.5, 0.14, s, F.STONE); b.boxMM(w / 2, 0, 0, w / 2 + 0.45, h + 0.5, 0.14, s, F.STONE); b.boxMM(-w / 2, h, 0, w / 2, h + 0.5, 0.14, s, F.STONE);
  for (const k of [-1, 1]) { b.boxMM(k > 0 ? 0.006 : -w / 2, 0.02, 0, k > 0 ? w / 2 : -0.006, h, 0.05, c, F.METAL); for (let i = 1; i < 4; i++) b.boxMM(k * i * w / 8 - 0.006, 0.1, 0.05, k * i * w / 8 + 0.006, h - 0.1, 0.054, shade(c, 0.6), F.METAL); }
  for (const k of [-1, 1]) b.boxMM(k * (w / 2 + 0.02) - 0.02, 0, 0.1, k * (w / 2 + 0.02) + 0.02, h + 0.03, 0.17, shade(c, 1.1), F.METAL); b.boxMM(-w / 2 - 0.04, h, 0.1, w / 2 + 0.04, h + 0.04, 0.17, shade(c, 1.1), F.METAL);
  b.boxMM(w / 2 + 0.16, 1.0, 0.14, w / 2 + 0.29, 1.28, 0.16, c, F.METAL); b.cyl(w / 2 + 0.225, 1.14, 0.16, 0.03, 0.012, 14, o.lit || 0xff8ac4, F.EMIT, 'z');
  b.boxMM(-0.3, h + 0.16, 0.14, 0.3, h + 0.36, 0.16, 0x0c0c10); word(b, o.at || 'P1', 0, h + 0.21, 0.165, 0.4, 0.1, o.lit || 0xff8ac4);
}
export function rollerDoor(b, w, h, c = 0xb9bec4, tag) { for (const s of [-1, 1]) b.boxMM(s * w / 2 - 0.1, 0, 0, s * w / 2 + 0.1, h + 0.3, 0.14, 0x3a3c42, F.METAL); b.boxMM(-w / 2, h, 0, w / 2, h + 0.42, 0.3, 0x55585e, F.METAL); for (let y = 0.04; y < h; y += 0.24) { b.boxMM(-w / 2 + 0.1, y, 0.02, w / 2 - 0.1, y + 0.2, 0.06, c, F.METAL); b.boxMM(-w / 2 + 0.1, y + 0.2, 0.02, w / 2 - 0.1, y + 0.24, 0.035, shade(c, 0.6), F.METAL); } for (const s of [-1, 1]) for (let y = 0.1; y < 1.2; y += 0.3) b.boxMM(s * w / 2 - 0.105, y, 0.14, s * w / 2 + 0.105, y + 0.15, 0.146, HAZ); if (tag) { b.cyl(0, h * 0.55, 0.06, 0.34, 0.01, 28, 0x1c1a20, 255, 'z'); word(b, tag, 0, h * 0.55 - 0.13, 0.076, 0.5, 0.28, 0xffffff, false, 1); } }
export function ventGrate(b, x, y, w = 1.2, h = 0.7) { b.boxMM(x - w / 2 - 0.05, y - 0.05, 0, x + w / 2 + 0.05, y + h + 0.05, 0.03, 0x8a9096, F.METAL); b.boxMM(x - w / 2, y, 0.028, x + w / 2, y + h, 0.032, 0x08080a); for (let k = 0; k < 7; k++) { const q = y + 0.04 + k * (h - 0.06) / 7; b.quad([x - w / 2, q, 0.055], [x + w / 2, q, 0.055], [x + w / 2, q + 0.06, 0.034], [x - w / 2, q + 0.06, 0.034], 0xa8adb3, F.METAL); } for (const s of [-1, 1]) for (const t of [0, 1]) b.cyl(x + s * (w / 2 + 0.025), y + (t ? h + 0.025 : -0.025), 0.03, 0.014, 0.012, 8, 0x55585e, F.METAL, 'z'); }
export function lockers(b, n, c = 0x4a6a7a, h = 1.95, names = false) { // a bank of n, back on the wall
  const w = 0.4; b.boxMM(-n * w / 2, 0, 0, n * w / 2, 0.1, 0.44, 0x24242a); b.boxMM(-n * w / 2, 0.1, 0, n * w / 2, h, 0.46, shade(c, 0.6)); b.boxMM(-n * w / 2 - 0.01, h, 0, n * w / 2 + 0.01, h + 0.03, 0.5, shade(c, 0.8), F.METAL);
  for (let i = 0; i < n; i++) { const x = -n * w / 2 + i * w; b.boxMM(x + 0.012, 0.13, 0.46, x + w - 0.012, h - 0.02, 0.485, i % 5 === 3 ? shade(c, 1.12) : c, F.METAL); for (let k = 0; k < 4; k++) { b.boxMM(x + 0.09, h - 0.2 - k * 0.05, 0.484, x + w - 0.09, h - 0.18 - k * 0.05, 0.49, shade(c, 0.4)); b.boxMM(x + 0.09, 0.24 + k * 0.05, 0.484, x + w - 0.09, 0.26 + k * 0.05, 0.49, shade(c, 0.4)); } b.boxMM(x + w - 0.09, 0.98, 0.485, x + w - 0.06, 1.12, 0.51, 0xd0d4d8, F.METAL); if (names) b.boxMM(x + 0.1, h - 0.42, 0.485, x + w - 0.1, h - 0.36, 0.489, 0xf4f0e6); }
}
const SCR = [0x14506a, 0x145a3a, 0x3a3f5a, 0x5a4a1c, 0x1c4a5a, 0x4a1c3a];
export function monitor(b, x, y, z, w, h, seed = 0) { // a screen with something on it (security camera pictures, mostly)
  rbox(b, x - w / 2 - 0.025, y - 0.025, z, x + w / 2 + 0.025, y + h + 0.025, z + 0.05, 0.012, 0x101014); const X = (k) => x - w / 2 + k * w, Y = (k) => y + k * h, zz = z + 0.052, k = seed % 6;
  Q(b, X(0), Y(0), X(1), Y(1), zz, SCR[k], F.EMIT);
  if (k < 3) { b.quad([X(0.05), Y(0), zz + 0.001], [X(0.95), Y(0), zz + 0.001], [X(0.62), Y(0.45), zz + 0.001], [X(0.38), Y(0.45), zz + 0.001], shade(SCR[k], 1.6), F.EMIT); for (let i = 0; i < 3; i++) Q(b, X(0.12 + ((i * 3 + seed) % 7) * 0.11), Y(0.12 + i * 0.1), X(0.17 + ((i * 3 + seed) % 7) * 0.11), Y(0.34 + i * 0.1), zz + 0.002, 0x9fe8d8, F.EMIT); }
  else for (let i = 0; i < 6; i++) Q(b, X(0.08 + i * 0.15), Y(0.12), X(0.17 + i * 0.15), Y(0.2 + ((i * 5 + seed * 3) % 7) * 0.1), zz + 0.001, shade(SCR[k], 2.4), F.EMIT);
  Q(b, X(0.88), Y(0.88), X(0.94), Y(0.95), zz + 0.002, 0xff4050, F.EMIT);
}
export function videoWall(b, nx, ny, w, h, y0) { const W = nx * (w + 0.08); b.boxMM(-W / 2 - 0.12, y0 - 0.14, 0, W / 2 + 0.12, y0 + ny * (h + 0.08) + 0.1, 0.06, 0x15151b); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) monitor(b, -W / 2 + (i + 0.5) * (w + 0.08), y0 + j * (h + 0.08), 0.06, w, h, i * 5 + j * 7 + (i & 1)); }
export function noticeBoard(b, w = 1.6, y = 1.1, h = 1.0) { b.boxMM(-w / 2, y, 0, w / 2, y + h, 0.03, 0x7a5236, F.WOOD); b.boxMM(-w / 2 + 0.05, y + 0.05, 0.03, w / 2 - 0.05, y + h - 0.05, 0.034, 0xb98a56, F.CARPET); for (let i = 0; i < 9; i++) { const x = -w / 2 + 0.16 + (i * 0.37) % (w - 0.36), yy = y + 0.12 + ((i * 7) % 5) * 0.14; Q(b, x, yy, x + 0.17 + (i % 3) * 0.03, yy + 0.22, 0.036 + i * 0.0008, [0xffffff, 0xffe9a0, 0xffd0e4, 0xd8f0ff][i % 4]); b.cyl(x + 0.09, yy + 0.2, 0.037 + i * 0.0008, 0.012, 0.012, 8, [0xd62828, 0x2f6fde, 0x2f9e44][i % 3], 255, 'z'); } }
export function extinguisher(b, x) { b.boxMM(x - 0.14, 1.42, 0, x + 0.14, 1.72, 0.02, 0xc4232b); word(b, 'FIRE', x, 1.52, 0.024, 0.22, 0.09, 0xffffff, false); b.cyl(x, 0.62, 0.12, 0.075, 0.42, 12, 0xc4232b, F.METAL); b.sphere(x, 1.04, 0.12, 0.075, 0.05, 0.075, 10, 5, 0xc4232b, F.METAL); b.boxMM(x - 0.02, 1.07, 0.08, x + 0.02, 1.15, 0.18, 0x16161a); b.boxMM(x + 0.05, 0.78, 0.17, x + 0.075, 1.1, 0.195, 0x16161a, F.RUBBER); }
export function panelBox(b, x, y, w = 0.7, h = 0.95, c = 0x8a9096) { rbox(b, x - w / 2, y, 0, x + w / 2, y + h, 0.18, 0.02, c, F.METAL); b.boxMM(x - w / 2 + 0.04, y + 0.04, 0.18, x + w / 2 - 0.04, y + h - 0.04, 0.19, shade(c, 1.1), F.METAL); b.tri([x - 0.1, y + h * 0.55, 0.193], [x + 0.1, y + h * 0.55, 0.193], [x, y + h * 0.55 + 0.18, 0.193], HAZ); b.boxMM(x + w / 2 - 0.12, y + h * 0.4, 0.19, x + w / 2 - 0.08, y + h * 0.4 + 0.14, 0.22, 0x24242a); }
export function clock(b, x, y, r = 0.18) { b.cyl(x, y, 0, r, 0.03, 24, 0x1c1a20, 255, 'z'); b.cyl(x, y, 0.03, r * 0.9, 0.004, 24, 0xf6f2ea, 255, 'z'); b.boxMM(x - 0.008, y, 0.036, x + 0.008, y + r * 0.6, 0.04, 0x16161a); b.boxMM(x, y - 0.007, 0.036, x + r * 0.45, y + 0.007, 0.04, 0x16161a); }
export function flamingo(b, x, y, z, s, c = 0xff5fae) { // a neon flamingo out of bent tube
  const P = [[0.02, 0], [0.02, 0.5], [-0.02, 0.62], [-0.2, 0.7], [-0.36, 0.84], [-0.3, 0.98], [-0.1, 1.0], [0.1, 0.92], [0.2, 0.98], [0.2, 1.14], [0.06, 1.28], [0.02, 1.44], [0.12, 1.58], [0.27, 1.56], [0.33, 1.44]], T = (p, q, w, col) => { const dx = (q[0] - p[0]) * s, dy = (q[1] - p[1]) * s, L = Math.hypot(dx, dy); b.push(new THREE.Matrix4().makeTranslation(x + p[0] * s, y + p[1] * s, z).multiply(new THREE.Matrix4().makeRotationZ(-Math.atan2(dx, dy)))); b.cyl(0, -w * 0.5, 0, w, L + w, 6, col, F.EMIT); b.pop(); };
  const r = 0.02 * s; for (let i = 1; i < P.length; i++) T(P[i - 1], P[i], r, c); T([0.33, 1.44], [0.31, 1.32], r, 0xfff0d8); for (const [p, q] of [[[-0.28, 0.86], [-0.02, 0.8]], [[-0.24, 0.93], [0.02, 0.88]], [[0.08, 0.92], [0.12, 0.55]], [[0.12, 0.55], [0.3, 0.5]], [[0.3, 0.5], [0.16, 0.42]]]) T(p, q, r * 0.8, c);
  b.sphere(x + 0.2 * s, y + 1.5 * s, z + r, r * 1.2, r * 1.2, r, 8, 5, 0xffffff, F.EMIT);
}

// ---------------------------------------------------------------- standing on the floor
export function desk(b, x, z, a, o = {}) { // desk with a computer, facing +z (you sit at -z)
  const w = o.w || 1.6, c = o.col || 0x8a6248;
  at(b, x, 0, z, a, () => {
    rbox(b, -w / 2, 0.71, -0.38, w / 2, 0.75, 0.38, 0.012, c, F.WOOD); b.boxMM(-w / 2 + 0.03, 0.12, 0.3, w / 2 - 0.03, 0.71, 0.33, shade(c, 0.75), F.WOOD); for (const s of [-1, 1]) b.boxMM(s * (w / 2 - 0.03) - 0.02, 0, -0.34, s * (w / 2 - 0.03) + 0.02, 0.71, 0.34, 0x2a2a30, F.METAL);
    b.boxMM(w / 2 - 0.46, 0.12, -0.33, w / 2 - 0.06, 0.68, 0.28, 0xb9bec4, F.METAL); for (let k = 0; k < 3; k++) b.boxMM(w / 2 - 0.34, 0.24 + k * 0.17, -0.345, w / 2 - 0.18, 0.26 + k * 0.17, -0.33, 0x3a3c42);
    for (let i = 0; i < (o.screens || 1); i++) { const px = ((i + 0.5) - (o.screens || 1) / 2) * 0.56; b.cyl(px, 0.75, 0.14, 0.1, 0.012, 14, 0x16161a); b.boxMM(px - 0.02, 0.75, 0.13, px + 0.02, 0.95, 0.16, 0x16161a); at(b, px, 0, 0.12, Math.PI, () => monitor(b, 0, 0.88, 0, 0.5, 0.3, (o.seed || 0) + i * 4 + 3)); }
    b.boxMM(-0.22, 0.75, -0.2, 0.2, 0.765, -0.06, 0x24242a); b.boxMM(0.26, 0.75, -0.17, 0.32, 0.77, -0.08, 0x24242a); b.boxMM(-w / 2 + 0.1, 0.75, -0.2, -w / 2 + 0.32, 0.77 + ((o.seed || 0) % 3) * 0.02, 0.1, 0xf4f0e6); b.cyl(w / 2 - 0.2, 0.75, 0.05, 0.035, 0.09, 10, [0xff5fa2, 0xf4f0e6, 0x35c6b4][(o.seed || 0) % 3]);
  });
}
export function rack(b, x, z, a, seed = 0, led = 0x38e6ff) { // server rack, front +z
  at(b, x, 0, z, a, () => { b.boxMM(-0.3, 0, -0.45, 0.3, 2.1, 0.43, 0x15161b, F.METAL); b.boxMM(-0.27, 0.05, 0.43, 0.27, 2.05, 0.445, 0x0b0b0f); for (let k = 0; k < 18; k++) { const y = 0.1 + k * 0.107; b.boxMM(-0.25, y, 0.445, 0.25, y + 0.085, 0.455, k % 5 === 3 ? 0x2a2c34 : 0x1d1f26, F.METAL); for (let i = 0; i < 4; i++) if ((i * 3 + k * 5 + seed) % 4) b.boxMM(0.06 + i * 0.045, y + 0.035, 0.455, 0.08 + i * 0.045, y + 0.052, 0.458, (i + k + seed) % 7 === 0 ? 0xffa040 : led, F.EMIT); } });
}
export function pallet(b, x, z, a, kind = 0) { // 0 boxes, 1 shrink-wrapped, 2 crates of bottles, 3 kegs
  at(b, x, 0, z, a, () => {
    for (let i = 0; i < 5; i++) b.boxMM(-0.6, 0.11, -0.5 + i * 0.22, 0.6, 0.135, -0.38 + i * 0.22, 0xb98a56, F.WOOD); for (const s of [-0.54, 0, 0.54]) b.boxMM(s - 0.05, 0, -0.5, s + 0.05, 0.11, 0.5, 0x9a7048, F.WOOD);
    if (kind === 0) for (let l = 0; l < 3; l++) for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { if (l === 2 && i + j === 2) continue; const x0 = -0.57 + i * 0.58, z0 = -0.47 + j * 0.48, y0 = 0.14 + l * 0.4; b.boxMM(x0, y0, z0, x0 + 0.555, y0 + 0.39, z0 + 0.455, [0xc49a6c, 0xb98a56, 0xcfa678][(i + j + l) % 3]); b.boxMM(x0 + 0.24, y0 + 0.002, z0 - 0.002, x0 + 0.31, y0 + 0.393, z0 + 0.457, 0xe6d2a8); }
    else if (kind === 1) { rbox(b, -0.58, 0.14, -0.48, 0.58, 1.5, 0.48, 0.05, 0xd4dde4, F.METAL); for (let y = 0.4; y < 1.4; y += 0.32) b.boxMM(-0.585, y, -0.485, 0.585, y + 0.012, 0.485, 0xaab4bc, F.METAL); Q(b, -0.18, 0.9, 0.18, 1.2, 0.486, 0xffffff); Q(b, -0.14, 0.95, 0.14, 1.03, 0.488, 0x16161a); }
    else if (kind === 2) for (let l = 0; l < 4; l++) for (let i = 0; i < 2; i++) { const x0 = -0.57 + i * 0.58, y0 = 0.14 + l * 0.3; b.boxMM(x0, y0, -0.42, x0 + 0.55, y0 + 0.26, 0.42, [0xff4f9a, 0x2fa08a, 0xf2b51d][(l + i) % 3]); b.boxMM(x0 + 0.1, y0 + 0.15, -0.425, x0 + 0.45, y0 + 0.21, 0.425, 0x16161a); for (let k = 0; k < 10; k++) b.cyl(x0 + 0.08 + (k % 5) * 0.1, y0 + 0.24, -0.26 + ((k / 5) | 0) * 0.45, 0.025, 0.08, 6, 0x2a5a3a, F.GLASS); }
    else for (let i = 0; i < 4; i++) { const px = (i % 2 - 0.5) * 0.52, pz = ((i >> 1) - 0.5) * 0.46; b.cyl(px, 0.14, pz, 0.2, 0.58, 16, 0xc3c8ce, F.METAL); for (const y of [0.16, 0.42, 0.68]) b.cyl(px, y, pz, 0.215, 0.03, 16, 0xa8adb3, F.METAL); }
  });
}
export function crate(b, x, y, z, a, w = 0.8, h = 0.6, d = 0.6, c = 0x5a6a3a) { at(b, x, y, z, a, () => { b.boxMM(-w / 2, 0, -d / 2, w / 2, h, d / 2, c, F.WOOD); const t = shade(c, 0.7); for (const s of [-1, 1]) { b.boxMM(s * w / 2 - 0.05, 0, -d / 2 - 0.015, s * w / 2 + 0.05, h, d / 2 + 0.015, t, F.METAL); b.boxMM(-w / 2 - 0.01, s > 0 ? h - 0.05 : 0, -d / 2 - 0.01, w / 2 + 0.01, s > 0 ? h + 0.012 : 0.05, d / 2 + 0.01, t, F.METAL); b.boxMM(s * w * 0.2 - 0.04, h * 0.5, d / 2, s * w * 0.2 + 0.04, h * 0.5 + 0.12, d / 2 + 0.035, 0xb9bec4, F.METAL); } }); }
export function laundryCart(b, x, z, a, c = 0x2f7fb8) { at(b, x, 0, z, a, () => { for (const s of [-1, 1]) for (const t of [-1, 1]) b.cyl(s * 0.4 - 0.02, 0.06, t * 0.25, 0.06, 0.04, 10, 0x1a1a1e, F.RUBBER, 'x'); b.taper(0, 0.14, 0, 0.8, 0.5, 0.66, 0.98, 0.62, c, F.CLOTH); for (let i = 0; i < 5; i++) b.sphere(-0.3 + i * 0.15, 0.8, (i % 2 - 0.5) * 0.25, 0.2, 0.11, 0.18, 8, 5, i % 2 ? 0xffffff : 0xf4f0f4, F.CLOTH); b.boxMM(-0.5, 0.78, -0.32, 0.5, 0.82, -0.29, 0xb9bec4, F.METAL); b.boxMM(-0.5, 0.78, 0.29, 0.5, 0.82, 0.32, 0xb9bec4, F.METAL); }); }
export function column(b, x, z, h, r = 0.42, c = 0xeee6da, trim = GOLD) { b.boxMM(x - r * 1.35, 0, z - r * 1.35, x + r * 1.35, 0.22, z + r * 1.35, shade(c, 0.8), F.STONE); b.cyl(x, 0.22, z, r * 1.2, 0.1, 24, trim, F.METAL); b.cyl(x, 0.32, z, r, h - 0.86, 24, c, F.STONE, 'y', r * 0.92); b.cyl(x, h - 0.54, z, r * 1.08, 0.08, 24, trim, F.METAL); b.cyl(x, h - 0.46, z, r * 0.95, 0.24, 24, c, F.STONE, 'y', r * 1.3); b.boxMM(x - r * 1.4, h - 0.22, z - r * 1.4, x + r * 1.4, h, z + r * 1.4, shade(c, 0.9), F.STONE, { bottom: true }); }
export function rope(b, pts, c = 0xa3123f) { // velvet rope along posts
  pts.forEach((p) => { b.cyl(p[0], 0, p[1], 0.17, 0.03, 18, GOLD, F.METAL); b.cyl(p[0], 0.03, p[1], 0.022, 0.92, 10, GOLD, F.METAL); b.sphere(p[0], 0.98, p[1], 0.045, 0.045, 0.045, 10, 7, GOLD, F.METAL); });
  for (let i = 1; i < pts.length; i++) { const p = pts[i - 1], q = pts[i], L = Math.hypot(q[0] - p[0], q[1] - p[1]), a = Math.atan2(q[0] - p[0], q[1] - p[1]); let py = 0.88; at(b, p[0], 0, p[1], a, () => { for (let k = 0; k < 6; k++) { const ny = 0.88 - Math.sin((k + 1) / 6 * Math.PI) * 0.22, dz = L / 6, dy = ny - py; b.push(new THREE.Matrix4().makeTranslation(0, py, k * dz).multiply(new THREE.Matrix4().makeRotationX(-Math.atan2(dy, dz)))); b.cyl(0, 0, 0, 0.028, Math.hypot(dz, dy) + 0.01, 8, c, F.CLOTH, 'z'); b.pop(); py = ny; } }); }
}
export function scanArch(b, x, z, a, w = 1.2, h = 2.35, ok = 0x3dff8b) { at(b, x, 0, z, a, () => { for (const s of [-1, 1]) { rbox(b, s * w / 2 - 0.09, 0, -0.32, s * w / 2 + 0.09, h, 0.32, 0.03, 0xe4e4e6); b.boxMM(s * (w / 2 - 0.1) - 0.006, 0.2, -0.04, s * (w / 2 - 0.1) + 0.006, h - 0.1, 0.04, ok, F.EMIT); } rbox(b, -w / 2 - 0.09, h - 0.02, -0.34, w / 2 + 0.09, h + 0.28, 0.34, 0.03, 0x2a2c34); for (const s of [-1, 1]) { b.boxMM(-w / 2 + 0.05, h + 0.09, s * 0.345 - 0.003, w / 2 - 0.05, h + 0.17, s * 0.345 + 0.003, ok, F.EMIT); } }); }
export function xray(b, x, z, a) { at(b, x, 0, z, a, () => { b.boxMM(-1.7, 0.62, -0.36, 1.7, 0.72, 0.36, 0x3a3c42, F.METAL); b.boxMM(-1.65, 0.72, -0.3, 1.65, 0.735, 0.3, 0x111113, F.RUBBER); for (const s of [-1, 1]) for (const t of [-1, 1]) b.boxMM(s * 1.5 - 0.03, 0, t * 0.3 - 0.03, s * 1.5 + 0.03, 0.62, t * 0.3 + 0.03, 0x55585e, F.METAL); rbox(b, -0.7, 0.3, -0.5, 0.7, 1.5, 0.5, 0.04, 0xd8dadf); for (const s of [-1, 1]) for (let k = 0; k < 6; k++) b.boxMM(s * 0.705 - 0.006, 0.76, -0.29 + k * 0.098, s * 0.705 + 0.006, 1.16, -0.2 + k * 0.098, 0x1a1a1e, F.RUBBER); b.cyl(0, 1.5, 0, 0.02, 0.2, 8, 0x3a3c42, F.METAL); at(b, 0, 0, 0.1, 0, () => monitor(b, 0, 1.68, 0, 0.6, 0.36, 4)); b.boxMM(-1.45, 0.74, -0.2, -1.0, 0.86, 0.2, 0x8a9096, F.METAL); }); }
export function turnstile(b, x, z, a) { at(b, x, 0, z, a, () => { rbox(b, -0.13, 0, -0.6, 0.13, 0.98, 0.6, 0.04, 0xc3c8ce, F.METAL); b.boxMM(-0.11, 0.98, -0.55, 0.11, 0.995, 0.55, 0x15161b, F.GLASS); b.boxMM(-0.05, 0.996, 0.3, 0.05, 1.0, 0.45, 0x3dff8b, F.EMIT); b.boxMM(0.13, 0.55, -0.1, 0.62, 0.9, -0.08, 0x9fd8ff, F.GLASS); }); }
export function gate(b, x, z, w, a = 0) { at(b, x, 0, z, a, () => { for (const s of [-1, 1]) b.cyl(s * w / 2, 0, 0, 0.05, 1.05, 12, 0xc3c8ce, F.METAL); b.boxMM(-w / 2, 0.96, -0.02, w / 2, 1.0, 0.02, 0xc3c8ce, F.METAL); b.boxMM(-w / 2 + 0.06, 0.16, -0.012, w / 2 - 0.06, 0.92, 0.012, 0x9fd8ff, F.GLASS); }); }
export function wallColumn(b, x, z, h, w = 0.8, band = HAZ, tag) { // a concrete pillar of the garage
  rbox(b, x - w / 2, 0, z - w / 2, x + w / 2, h, z + w / 2, 0.06, 0xa8a49b); b.boxMM(x - w / 2 - 0.012, 0.12, z - w / 2 - 0.012, x + w / 2 + 0.012, 1.15, z + w / 2 + 0.012, band); for (let k = 0; k < 2; k++) b.boxMM(x - w / 2 - 0.016, 0.3 + k * 0.4, z - w / 2 - 0.016, x + w / 2 + 0.016, 0.5 + k * 0.4, z + w / 2 + 0.016, 0x1c1a20);
  if (tag) for (const s of [0, Math.PI]) at(b, x, 0, z, s, () => word(b, tag, 0, 1.6, w / 2 + 0.012, w - 0.2, 0.42, 0x2a2830, false, 1));
}
export function safeBoxes(b, w, y0, y1, s = 0.42) { // wall of deposit boxes
  const nx = Math.round(w / (s * 1.35)), sx = w / nx, ny = Math.round((y1 - y0) / s), sy = (y1 - y0) / ny; b.boxMM(-w / 2, y0, 0, w / 2, y1, 0.05, 0x3a3f46, F.METAL);
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const x = -w / 2 + i * sx, y = y0 + j * sy, open = (i * 7 + j * 13) % 41 === 5; b.boxMM(x + 0.015, y + 0.015, 0.05, x + sx - 0.015, y + sy - 0.015, open ? 0.055 : 0.085, open ? 0x0c0c10 : (i + j) % 3 ? 0xb4b9c0 : 0xa2a8b0); if (!open) { b.cyl(x + sx * 0.3, y + sy * 0.5, 0.085, 0.028, 0.012, 8, GOLD, F.METAL, 'z'); b.boxMM(x + sx * 0.55, y + sy * 0.44, 0.085, x + sx * 0.85, y + sy * 0.56, 0.089, 0x24242a); } }
}
export function coverCar(b, x, z, a, c = 0xb9b2c4) { // a car asleep under its cover
  const S = [[-2.2, 0.42, 0.6], [-2.1, 0.78, 0.84], [-1.2, 0.95, 0.92], [-0.6, 1.36, 0.74], [0.5, 1.38, 0.74], [1.15, 0.98, 0.92], [2.05, 0.8, 0.84], [2.2, 0.4, 0.6]];
  at(b, x, 0, z, a, () => { for (let i = 1; i < S.length; i++) { const [z0, h0, w0] = S[i - 1], [z1, h1, w1] = S[i], t0 = w0 * (h0 > 1 ? 0.8 : 0.94), t1 = w1 * (h1 > 1 ? 0.8 : 0.94); b.quad([-t0, h0, z0], [-t1, h1, z1], [t1, h1, z1], [t0, h0, z0], c, F.CLOTH); for (const s of [-1, 1]) { const A = [s * t0, h0, z0], B = [s * t1, h1, z1], C = [s * (w1 + 0.06), 0.08, z1], D = [s * (w0 + 0.06), 0.08, z0]; if (s > 0) b.quad(A, B, C, D, shade(c, 0.86), F.CLOTH); else b.quad(D, C, B, A, shade(c, 0.86), F.CLOTH); } } b.quad([0.6, 0.08, -2.2], [-0.6, 0.08, -2.2], [-0.56, 0.42, -2.2], [0.56, 0.42, -2.2], shade(c, 0.8), F.CLOTH); b.quad([-0.6, 0.08, 2.2], [0.6, 0.08, 2.2], [0.56, 0.4, 2.2], [-0.56, 0.4, 2.2], shade(c, 0.8), F.CLOTH); });
}
export function forklift(b, x, z, a) { at(b, x, 0, z, a, () => { const Y = 0xf2a51d, K = 0x1c1d22; rbox(b, -0.5, 0.25, -0.95, 0.5, 0.75, 0.55, 0.05, Y); rbox(b, -0.48, 0.3, -1.15, 0.48, 1.05, -0.65, 0.08, K); for (const s of [-1, 1]) { b.cyl(s * 0.5 - 0.09, 0.27, 0.35, 0.27, 0.18, 16, 0x15151a, F.RUBBER, 'x'); b.cyl(s * 0.46 - 0.08, 0.22, -0.75, 0.22, 0.16, 16, 0x15151a, F.RUBBER, 'x'); b.boxMM(s * 0.44 - 0.03, 0.75, 0.42, s * 0.44 + 0.03, 2.05, 0.48, K, F.METAL); b.boxMM(s * 0.44 - 0.03, 1.0, -0.72, s * 0.44 + 0.03, 2.05, -0.66, K, F.METAL); b.boxMM(s * 0.28 - 0.05, 0.06, 0.62, s * 0.28 + 0.05, 2.1, 0.72, 0x3a3c42, F.METAL); b.boxMM(s * 0.25 - 0.06, 0.05, 0.72, s * 0.25 + 0.06, 0.09, 1.75, 0x55585e, F.METAL); } for (let k = 0; k < 5; k++) b.boxMM(-0.46, 2.03, -0.66 + k * 0.27, 0.46, 2.07, -0.61 + k * 0.27, K, F.METAL); rbox(b, -0.22, 0.75, -0.6, 0.22, 0.88, -0.15, 0.04, 0x24242a, F.CLOTH); rbox(b, -0.22, 0.85, -0.68, 0.22, 1.3, -0.56, 0.04, 0x24242a, F.CLOTH); b.boxMM(-0.4, 0.5, 0.72, 0.4, 0.62, 0.76, 0x55585e, F.METAL); b.cyl(0, 2.07, -0.4, 0.05, 0.09, 10, 0xff8a20, F.EMIT); }); }
export function gunWall(b, w = 2.2, y = 0.95) { // a pegboard with the toys on it
  b.boxMM(-w / 2, y, 0, w / 2, y + 1.15, 0.03, 0x24242c); for (let i = 0; i < 14; i++) for (let j = 0; j < 7; j++) b.boxMM(-w / 2 + 0.08 + i * (w - 0.16) / 13, y + 0.1 + j * 0.16, 0.03, -w / 2 + 0.095 + i * (w - 0.16) / 13, y + 0.115 + j * 0.16, 0.032, 0x0c0c10);
  const rifle = (x, yy, c) => { b.boxMM(x - 0.42, yy, 0.05, x + 0.5, yy + 0.035, 0.08, 0x3a3c42, F.METAL); b.boxMM(x - 0.2, yy - 0.03, 0.04, x + 0.2, yy + 0.07, 0.09, c, F.METAL); b.boxMM(x - 0.5, yy - 0.06, 0.045, x - 0.22, yy + 0.05, 0.085, c); b.boxMM(x - 0.08, yy - 0.16, 0.05, x - 0.03, yy, 0.08, c); b.boxMM(x + 0.04, yy - 0.2, 0.05, x + 0.11, yy, 0.08, 0x24242a); b.boxMM(x - 0.1, yy + 0.08, 0.05, x + 0.1, yy + 0.11, 0.08, 0x16161a); };
  rifle(-w * 0.22, y + 0.85, 0x2f3138); rifle(-w * 0.22, y + 0.5, 0x5a4630); rifle(w * 0.25, y + 0.85, 0x3d4430);
  for (let i = 0; i < 3; i++) { const x = w * 0.1 + i * 0.3, yy = y + 0.45; b.boxMM(x, yy, 0.05, x + 0.2, yy + 0.05, 0.08, 0x3a3c42, F.METAL); b.boxMM(x, yy - 0.12, 0.05, x + 0.05, yy, 0.08, 0x1c1c22); }
  b.boxMM(-w / 2, y - 0.1, 0, w / 2, y - 0.06, 0.32, 0x5a4030, F.WOOD); for (let i = 0; i < 6; i++) b.boxMM(-w / 2 + 0.12 + i * 0.32, y - 0.06, 0.06, -w / 2 + 0.34 + i * 0.32, y + 0.06, 0.26, i % 2 ? 0x4a5a3a : 0x3a3f46);
}
export function vaultWheel(b, x, y, z, r, n = 5, c = 0xd0d4da) { b.cyl(x, y, z, r * 0.22, 0.16, 18, c, F.METAL, 'z'); for (let i = 0; i < n; i++) { b.push(new THREE.Matrix4().makeTranslation(x, y, z + 0.1).multiply(new THREE.Matrix4().makeRotationZ(i / n * Math.PI * 2))); b.boxMM(-0.028, 0, -0.028, 0.028, r, 0.028, c, F.METAL); b.sphere(0, r, 0, 0.075, 0.075, 0.075, 10, 7, GOLD, F.METAL); b.pop(); } }
export { text, textPx, shade };

// clear glass you can really see through (F.GLASS is a mirror of the city, for windows from outside)
let GM = null;
export const glassMat = () => (GM = GM || new THREE.MeshBasicMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.15, depthWrite: false, side: THREE.DoubleSide }));

// a finished room: the builder's mesh, its lettering (b.sg) and its clear glass (b.gl) in one object, hidden until needed
export function begin(g) { g.sg = new SignBuilder(); g.gl = new GeoBuilder(); return g; }
export function finish(scene, b, o = {}) {
  const m = new THREE.Mesh(b.build(), o.mat || MAT.city); m.matrixAutoUpdate = false; m.updateMatrix(); m.receiveShadow = true; m.visible = !!o.show;
  const s = b.sg && b.sg.mesh(!!G.R.ultra); if (s) m.add(s);
  if (b.gl && b.gl.n) { const q = new THREE.Mesh(b.gl.build(), glassMat()); q.matrixAutoUpdate = false; q.renderOrder = 3; m.add(q); }
  scene.add(m); return m;
}
// a level's own coordinates (0,0 = its middle): everything drawn in fn lands in the right place, glass too
export function inLevel(lv, fn) { const b = lv.b; b.push(new THREE.Matrix4().makeTranslation(lv.L.ox, 0, lv.L.oz)); fn(b); b.pop(); }
export const glass = (b, x0, y0, z0, x1, y1, z1) => { const g = b.gl; if (!g) return; g.mat = b.mat; g.boxMM(Math.min(x0, x1), y0, Math.min(z0, z1), Math.max(x0, x1), y1, Math.max(z0, z1), 0xffffff); g.mat = null; };
// a big round vault door, front +z, centre 0,0,0: stepped steel, bolts all round, a ship's wheel, gold trim
export function roundVault(b, r = 2.4) {
  const S1 = 0xd9dde2, S2 = 0xaab0b8, S3 = 0x7d848d;
  b.cyl(0, 0, -0.35, r, 0.7, 64, S2, 255, 'z'); b.cyl(0, 0, 0.35, r * 1.04, 0.16, 64, S1, 255, 'z'); b.cyl(0, 0, 0.51, r * 0.9, 0.08, 64, S2, 255, 'z'); b.cyl(0, 0, 0.59, r * 0.86, 0.02, 64, GOLD, F.METAL, 'z'); b.cyl(0, 0, 0.6, r * 0.83, 0.03, 64, S3, 255, 'z'); b.cyl(0, 0, 0.62, r * 0.5, 0.07, 48, S1, 255, 'z'); b.cyl(0, 0, 0.69, r * 0.46, 0.015, 48, GOLD, F.METAL, 'z'); b.cyl(0, 0, 0.7, r * 0.43, 0.02, 48, S2, 255, 'z');
  for (let i = 0; i < 16; i++) { b.push(new THREE.Matrix4().makeRotationZ(i / 16 * Math.PI * 2)); b.cyl(0, r * 0.95, 0.5, 0.07, 0.09, 12, S1, F.METAL, 'z'); if (i % 2 === 0) { b.boxMM(-0.09, r * 0.52, 0.62, 0.09, r * 0.8, 0.72, S1, F.METAL); b.cyl(0, r * 0.52, 0.67, 0.05, r * 0.6, 10, S2, F.METAL, 'y'); } b.cyl(0, r * 0.98, -0.1, 0.1, 0.18, 12, S1, F.METAL, 'y'); b.pop(); }
  // its back, which you see once it stands open: a steel plate, the gold ring, the works that pull the bolts
  b.cyl(0, 0, -0.39, r * 0.84, 0.05, 56, S3, 255, 'z'); b.cyl(0, 0, -0.4, r * 0.66, 0.02, 56, GOLD, F.METAL, 'z'); b.cyl(0, 0, -0.42, r * 0.62, 0.03, 56, S2, 255, 'z'); b.cyl(0, 0, -0.52, r * 0.24, 0.11, 36, S1, F.METAL, 'z'); b.cyl(0, 0, -0.55, r * 0.09, 0.04, 24, GOLD, F.METAL, 'z');
  for (let i = 0; i < 8; i++) { b.push(new THREE.Matrix4().makeRotationZ((i + 0.5) / 8 * Math.PI * 2)); b.cyl(0, r * 0.2, -0.46, 0.055, r * 0.7, 12, S1, F.METAL, 'y'); rbox(b, -0.14, r * 0.7, -0.53, 0.14, r * 0.78, -0.38, 0.02, S3, F.METAL); b.cyl(0, r * 0.92, -0.38, 0.06, 0.04, 12, S1, F.METAL, 'z'); b.pop(); }
  vaultWheel(b, 0, 0, 0.74, r * 0.4, 6); rbox(b, r * 0.56, -0.22, 0.62, r * 0.8, 0.22, 0.76, 0.03, 0x15161b, F.METAL); b.boxMM(r * 0.59, 0.02, 0.76, r * 0.77, 0.15, 0.765, 0x3dff8b, F.EMIT);
}
// smooth round work in the x-y plane: a ring with a square section, and a wall with a round hole in it
export function ringZ(b, cx, cy, z0, z1, r0, r1, c, f = 255, n = 56) {
  const p = (a, r, z) => [cx + Math.cos(a) * r, cy + Math.sin(a) * r, z];
  for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2, e = (k + 1) / n * Math.PI * 2; b.quad(p(a, r0, z1), p(a, r1, z1), p(e, r1, z1), p(e, r0, z1), c, f); b.quad(p(e, r0, z0), p(e, r1, z0), p(a, r1, z0), p(a, r0, z0), c, f); b.quad(p(a, r1, z1), p(a, r1, z0), p(e, r1, z0), p(e, r1, z1), c, f); b.quad(p(e, r0, z1), p(e, r0, z0), p(a, r0, z0), p(a, r0, z1), c, f); }
}
export function holeWall(b, cx, cy, z0, z1, R, x0, x1, y0, y1, c, f = 255, rim = c) {
  const T = Math.PI * 2, as = Array.from({ length: 64 }, (_, k) => k / 64 * T); for (const x of [x0, x1]) for (const y of [y0, y1]) as.push((Math.atan2(y - cy, x - cx) + T) % T); as.sort((p, q) => p - q);
  const edge = (a) => { const u = Math.cos(a), v = Math.sin(a), tx = u > 1e-6 ? (x1 - cx) / u : u < -1e-6 ? (x0 - cx) / u : 1e9, ty = v > 1e-6 ? (y1 - cy) / v : v < -1e-6 ? (y0 - cy) / v : 1e9; return Math.max(R, Math.min(tx, ty)); }, p = (a, r, z) => [cx + Math.cos(a) * r, cy + Math.sin(a) * r, z];
  as.forEach((a, i) => { const e = i + 1 < as.length ? as[i + 1] : T; if (e - a < 1e-6) return; const ra = edge(a + 1e-7), re = edge(e - 1e-7); b.quad(p(a, R, z1), p(a, ra, z1), p(e, re, z1), p(e, R, z1), c, f); b.quad(p(e, R, z0), p(e, re, z0), p(a, ra, z0), p(a, R, z0), c, f); b.quad(p(e, R, z1), p(e, R, z0), p(a, R, z0), p(a, R, z1), rim, 255); });
}
// a row of server cabinets along z, doors both sides: cheap enough for a whole hall of them
export function rackRow(b, x, z0, z1, w = 1.2, h = 2.4, led = 0x3dff8b, led2 = 0x29a3ff, seed = 0) {
  const n = Math.max(1, Math.round((z1 - z0) / 0.8)), d = (z1 - z0) / n; b.boxMM(x - w / 2 + 0.04, 0.06, z0, x + w / 2 - 0.04, h, z1, 0x1a1c22, F.METAL); b.boxMM(x - w / 2, 0, z0 - 0.03, x + w / 2, 0.08, z1 + 0.03, 0x2c2f38, F.METAL); b.boxMM(x - w / 2, h - 0.06, z0 - 0.03, x + w / 2, h + 0.02, z1 + 0.03, 0x2c2f38, F.METAL);
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const a = z0 + i * d, X = x + s * (w / 2 - 0.04), q = (p, r, y0, y1, o, c, f) => (s > 0 ? b.quad([X + o, y0, r], [X + o, y0, p], [X + o, y1, p], [X + o, y1, r], c, f) : b.quad([X - o, y0, p], [X - o, y0, r], [X - o, y1, r], [X - o, y1, p], c, f)); q(a + 0.03, a + d - 0.03, 0.12, h - 0.1, 0.02, 0x2a2e38, F.METAL); q(a + 0.09, a + d - 0.09, 0.2, h - 0.18, 0.026, 0x101218); for (let k = 0; k < 6; k++) { const y = 0.32 + k * (h - 0.6) / 6, r = (i * 7 + k * 13 + seed + (s > 0 ? 3 : 0)) % 11; q(a + 0.12, a + d - 0.12, y, y + 0.012, 0.03, 0x3a4050); if (r < 8) q(a + 0.14 + (r % 4) * 0.05, a + 0.17 + (r % 4) * 0.05, y + 0.08, y + 0.12, 0.032, r % 3 ? led : led2, F.EMIT); if (r % 4 === 0) q(a + d - 0.34, a + d - 0.16, y + 0.08, y + 0.105, 0.032, r % 8 ? led2 : led, F.EMIT); } }
}
export const barrel = (b, x, z, c = 0x2a5a8a, y = 0) => { b.cyl(x, y, z, 0.3, 0.92, 20, c, F.METAL); for (const k of [0, 0.3, 0.6, 0.9]) b.cyl(x, y + k, z, 0.315, 0.035, 20, shade(c, 0.8), F.METAL); b.cyl(x + 0.14, y + 0.93, z, 0.04, 0.02, 10, 0x1a1a1e); };
export const planter = (b, x, z, w = 1.2, h = 0.6, c = 0x3a3440, ph = 2) => { rbox(b, x - w / 2, 0, z - w / 2, x + w / 2, h, z + w / 2, 0.06, c, F.STONE); b.boxMM(x - w / 2 + 0.06, h, z - w / 2 + 0.06, x + w / 2 - 0.06, h + 0.01, z + w / 2 - 0.06, 0x3a2a20, F.CARPET); for (const [p, q, k] of [[0, 0, 2], [-0.3, 0.25, 0], [0.3, -0.25, 1]]) plant(b, x + p * w, h - 0.05, z + q * w, { kind: k, h: k === 2 ? ph : ph * 0.5 }); };
