// Furniture that looks like furniture: soft edges, legs, cushions, real proportions. Used by the apartments, the heist
// lobbies and the interiors. Every piece is drawn at (x, y, z), facing +z, turned by yaw; metres; y is the floor.
import * as THREE from './three.js';
import { F } from './models.js';
import { shade } from './archi.js';

const GOLD = 0xc9a75a, DARK = 0x1c1a20;
const M = (x, y, z, a) => new THREE.Matrix4().makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeRotationY(a || 0));
export const at = (b, x, y, z, a, fn) => { b.push(M(x, y, z, a)); fn(b); b.pop(); };

// a box with chamfered edges (r): what makes a cushion read as a cushion
export function rbox(b, x0, y0, z0, x1, y1, z1, r, col, flag = 255) {
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2, hx = (x1 - x0) / 2, hy = (y1 - y0) / 2, hz = (z1 - z0) / 2;
  r = Math.min(r, hx * 0.95, hy * 0.95, hz * 0.95);
  const V = (sx, sy, sz, k) => [cx + sx * (k === 0 ? hx : hx - r), cy + sy * (k === 1 ? hy : hy - r), cz + sz * (k === 2 ? hz : hz - r)];
  const out = (P) => {
    const [p, q, s] = P, ux = q[0] - p[0], uy = q[1] - p[1], uz = q[2] - p[2], vx = s[0] - p[0], vy = s[1] - p[1], vz = s[2] - p[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (nx * (p[0] - cx) + ny * (p[1] - cy) + nz * (p[2] - cz) < 0) P.reverse();
    if (P.length === 4) b.quad(P[0], P[1], P[2], P[3], col, flag); else b.tri(P[0], P[1], P[2], col, flag);
  };
  const S = [-1, 1];
  for (const s of S) {
    out([V(s, -1, -1, 0), V(s, 1, -1, 0), V(s, 1, 1, 0), V(s, -1, 1, 0)]);
    out([V(-1, s, -1, 1), V(1, s, -1, 1), V(1, s, 1, 1), V(-1, s, 1, 1)]);
    out([V(-1, -1, s, 2), V(1, -1, s, 2), V(1, 1, s, 2), V(-1, 1, s, 2)]);
    for (const t of S) {
      out([V(-1, s, t, 1), V(1, s, t, 1), V(1, s, t, 2), V(-1, s, t, 2)]);
      out([V(s, -1, t, 0), V(s, 1, t, 0), V(s, 1, t, 2), V(s, -1, t, 2)]);
      out([V(s, t, -1, 0), V(s, t, 1, 0), V(s, t, 1, 1), V(s, t, -1, 1)]);
      for (const u of S) out([V(s, t, u, 0), V(s, t, u, 1), V(s, t, u, 2)]);
    }
  }
}
const legs = (b, w, d, h, r, col, fl = F.METAL) => { for (const s of [-1, 1]) for (const t of [-1, 1]) b.cyl(s * (w / 2 - 0.09), 0, t * (d / 2 - 0.09), r, h, 7, col, fl, 'y', r * 1.3); };

export function sofa(b, x, y, z, a, o = {}) {
  const w = o.w || 2.3, d = o.d || 0.95, c = o.col || 0x5a5f66, n = o.n || Math.max(1, Math.round((w - 0.3) / 0.85)), c2 = shade(c, 1.1);
  at(b, x, y, z, a, () => {
    legs(b, w, d, 0.14, 0.022, o.leg || DARK);
    rbox(b, -w / 2, 0.13, -d / 2, w / 2, 0.33, d / 2, 0.05, shade(c, 0.86), F.CLOTH);
    rbox(b, -w / 2, 0.2, -d / 2, w / 2, 0.86, -d / 2 + 0.24, 0.09, c, F.CLOTH);
    for (const s of [-1, 1]) rbox(b, s > 0 ? w / 2 - 0.2 : -w / 2, 0.2, -d / 2 + 0.05, s > 0 ? w / 2 : -w / 2 + 0.2, 0.62, d / 2, 0.08, c, F.CLOTH);
    const cw = (w - 0.42) / n;
    for (let i = 0; i < n; i++) { const p = -w / 2 + 0.21 + i * cw; rbox(b, p + 0.005, 0.31, -d / 2 + 0.2, p + cw - 0.005, 0.47, d / 2 + 0.02, 0.06, c2, F.CLOTH); rbox(b, p + 0.02, 0.44, -d / 2 + 0.17, p + cw - 0.02, 0.86, -d / 2 + 0.38, 0.09, c2, F.CLOTH); }
    if (o.pillow) for (const s of n > 1 ? [-1, 1] : [1]) at(b, s * (w / 2 - 0.46), 0.62, -d / 2 + 0.47, s * -0.25, () => rbox(b, -0.2, -0.17, -0.07, 0.2, 0.19, 0.07, 0.07, o.pillow, F.CLOTH));
    if (o.chaise) { const s = o.chaise; rbox(b, s > 0 ? w / 2 - 0.95 : -w / 2, 0.13, d / 2 - 0.1, s > 0 ? w / 2 : -w / 2 + 0.95, 0.33, d / 2 + 0.85, 0.05, shade(c, 0.86), F.CLOTH); rbox(b, s > 0 ? w / 2 - 0.93 : -w / 2 + 0.02, 0.31, d / 2 - 0.08, s > 0 ? w / 2 - 0.02 : -w / 2 + 0.93, 0.47, d / 2 + 0.84, 0.06, c2, F.CLOTH); }
  });
}
export const armchair = (b, x, y, z, a, o = {}) => sofa(b, x, y, z, a, Object.assign({ w: 0.98, d: 0.9, n: 1 }, o));
export function stool(b, x, y, z, h = 0.72, col = 0x2a2a30, metal = GOLD) { at(b, x, y, z, 0, () => { b.cyl(0, 0, 0, 0.2, 0.025, 16, metal, F.METAL); b.cyl(0, 0, 0, 0.025, h - 0.08, 8, metal, F.METAL); b.cyl(0, h * 0.35, 0, 0.14, 0.02, 14, metal, F.METAL); b.cyl(0, h - 0.09, 0, 0.18, 0.1, 16, col, F.CLOTH, 'y', 0.2); }); }
export function chair(b, x, y, z, a, col = 0x33333a, leg = 0x5a4030) {
  at(b, x, y, z, a, () => {
    legs(b, 0.46, 0.46, 0.43, 0.018, leg, F.WOOD);
    rbox(b, -0.23, 0.42, -0.23, 0.23, 0.5, 0.23, 0.035, col, F.CLOTH);
    for (const s of [-1, 1]) b.cyl(s * 0.19, 0.46, -0.21, 0.016, 0.46, 6, leg, F.WOOD);
    rbox(b, -0.23, 0.64, -0.24, 0.23, 0.95, -0.19, 0.025, col, F.CLOTH);
  });
}
export function officeChair(b, x, y, z, a, col = 0x1f2025) {
  at(b, x, y, z, a, () => {
    for (let i = 0; i < 5; i++) { const q = i / 5 * Math.PI * 2; b.push(M(0, 0, 0, q)); b.boxMM(-0.02, 0.05, 0, 0.02, 0.085, 0.3, 0x3a3c42, F.METAL); b.cyl(0, 0, 0.29, 0.03, 0.06, 8, 0x111113, F.RUBBER); b.pop(); }
    b.cyl(0, 0.08, 0, 0.025, 0.36, 8, 0x8a9096, F.METAL);
    rbox(b, -0.25, 0.43, -0.23, 0.25, 0.53, 0.25, 0.045, col, F.CLOTH); rbox(b, -0.23, 0.6, -0.27, 0.23, 1.16, -0.2, 0.04, col, F.CLOTH); b.boxMM(-0.03, 0.48, -0.3, 0.03, 0.8, -0.26, 0x3a3c42, F.METAL);
    for (const s of [-1, 1]) { b.boxMM(s * 0.29 - 0.015, 0.48, -0.03, s * 0.29 + 0.015, 0.7, 0.02, 0x3a3c42, F.METAL); rbox(b, s * 0.29 - 0.03, 0.69, -0.13, s * 0.29 + 0.03, 0.73, 0.14, 0.015, 0x15161a); }
  });
}
export function table(b, x, y, z, a, o = {}) { // rectangular top on four legs; o.round for a pedestal one
  const w = o.w || 2, d = o.d || 0.95, h = o.h || 0.75, c = o.col || 0x7a5236, fl = o.flag || F.WOOD;
  at(b, x, y, z, a, () => {
    if (o.round) { b.cyl(0, 0, 0, w * 0.26, 0.03, 20, o.leg || DARK, F.METAL); b.cyl(0, 0, 0, 0.045, h - 0.04, 10, o.leg || DARK, F.METAL); b.cyl(0, h - 0.045, 0, w / 2, 0.045, 28, c, fl); return; }
    rbox(b, -w / 2, h - 0.05, -d / 2, w / 2, h, d / 2, 0.015, c, fl);
    for (const s of [-1, 1]) for (const t of [-1, 1]) b.boxMM(s * (w / 2 - 0.08) - 0.03, 0, t * (d / 2 - 0.08) - 0.03, s * (w / 2 - 0.08) + 0.03, h - 0.04, t * (d / 2 - 0.08) + 0.03, o.leg || DARK, o.legFlag || F.METAL);
  });
}
export function rug(b, x, y, z, a, w, d, c1, c2, round = false) {
  at(b, x, y, z, a, () => {
    if (round) { b.cyl(0, 0, 0, w / 2, 0.012, 32, c1, F.CARPET); b.cyl(0, 0, 0, w / 2 - 0.18, 0.016, 32, c2, F.CARPET); b.cyl(0, 0, 0, w / 4, 0.02, 24, c1, F.CARPET); return; }
    const q = (m, h, c) => b.boxMM(-w / 2 + m, 0, -d / 2 + m, w / 2 - m, h, d / 2 - m, c, F.CARPET);
    q(0, 0.012, c1); q(0.14, 0.015, c2); q(0.24, 0.018, c1); q(0.3, 0.021, c2);
  });
}
export function plant(b, x, y, z, o = {}) { // 0 monstera, 1 snake plant, 2 palm
  const h = o.h || 1.5, k = o.kind || 0, pot = o.pot || 0xe9e2d6, G1 = 0x2f7d3a, G2 = 0x4a9a4a, G3 = 0x256b34;
  at(b, x, y, z, o.yaw || 0, () => {
    b.cyl(0, 0, 0, 0.17, 0.36, 14, pot, F.STONE, 'y', 0.23); b.cyl(0, 0.33, 0, 0.21, 0.02, 14, 0x3a2a20);
    const leaf = (ang, r0, y0, r1, y1, w, c) => { const cs = Math.cos(ang), sn = Math.sin(ang), rm = (r0 + r1) / 2, ym = Math.max(y0, y1) + (r1 - r0) * 0.18, P = (r, yy, s) => [cs * r - sn * s, yy, sn * r + cs * s];
      for (const f of [0, 1]) { const T = [[P(r0, y0, 0), P(rm, ym - 0.03, -w), P(rm, ym, 0)], [P(r0, y0, 0), P(rm, ym, 0), P(rm, ym - 0.03, w)], [P(rm, ym - 0.03, -w), P(r1, y1, 0), P(rm, ym, 0)], [P(rm, ym, 0), P(r1, y1, 0), P(rm, ym - 0.03, w)]]; for (const t of T) f ? b.tri(t[0], t[2], t[1], c, F.LEAF) : b.tri(t[0], t[1], t[2], c, F.LEAF); } };
    if (k === 1) for (let i = 0; i < 9; i++) { const q = i * 2.4, r = 0.04 + (i % 3) * 0.045, hh = (h - 0.35) * (0.65 + (i % 4) * 0.12); at(b, Math.cos(q) * r, 0.33, Math.sin(q) * r, q, () => { b.cyl(0, 0, 0, 0.045, hh * 0.7, 5, i % 2 ? G1 : G3, F.LEAF, 'y', 0.055, false); b.push(new THREE.Matrix4().makeTranslation(0, hh * 0.7, 0)); b.cyl(0, 0, 0, 0.055, hh * 0.3, 5, i % 2 ? G2 : G1, F.LEAF, 'y', 0.004, false); b.pop(); }); }
    else if (k === 2) { b.cyl(0, 0.33, 0, 0.045, h - 0.75, 7, 0x7a6248, 255, 'y', 0.03); for (let i = 0; i < 11; i++) leaf(i * 0.59 + (i % 2) * 0.2, 0.02, h - 0.45, 0.62 + (i % 3) * 0.1, h - 0.62 + (i % 4) * 0.12, 0.09, i % 2 ? G1 : G2); }
    else for (let i = 0; i < 13; i++) { const q = i * 2.399, t = i / 13, yy = 0.5 + t * (h - 0.75), rr = 0.42 * (1 - t * 0.45); b.push(new THREE.Matrix4().makeTranslation(0, 0.33, 0)); b.pop(); leaf(q, 0.03, yy - 0.12, rr, yy + 0.06, 0.13 + (i % 3) * 0.02, [G1, G2, G3][i % 3]); if (i % 3 === 0) b.cyl(Math.cos(q) * 0.03, 0.33, Math.sin(q) * 0.03, 0.012, yy - 0.42, 5, G3, F.LEAF); }
  });
}
export function floorLamp(b, x, y, z, a = 0, c = GOLD) { // an arc lamp
  at(b, x, y, z, a, () => { b.cyl(0, 0, 0, 0.17, 0.03, 18, c, F.METAL); let p = [0, 0.02]; for (const q of [[0, 1.25], [0.1, 1.6], [0.35, 1.82], [0.65, 1.8]]) { const dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy); b.push(new THREE.Matrix4().makeTranslation(p[0], p[1], 0).multiply(new THREE.Matrix4().makeRotationZ(-Math.atan2(dx, dy)))); b.cyl(0, 0, 0, 0.014, L + 0.01, 7, c, F.METAL); b.pop(); p = q; } b.cyl(0.65, 1.58, 0, 0.2, 0.2, 18, c, F.METAL, 'y', 0.06, false); b.cyl(0.65, 1.6, 0, 0.12, 0.09, 14, 0xffe2b0, F.EMIT); });
}
export function tableLamp(b, x, y, z, c = GOLD) { at(b, x, y, z, 0, () => { b.cyl(0, 0, 0, 0.07, 0.02, 14, c, F.METAL); b.cyl(0, 0.02, 0, 0.05, 0.2, 12, c, F.METAL, 'y', 0.02); b.cyl(0, 0.2, 0, 0.14, 0.18, 16, 0xffe2b0, F.EMIT, 'y', 0.1); }); }
export function pendant(b, x, y, z, drop, c = DARK, r = 0.2) { at(b, x, y, z, 0, () => { b.cyl(0, -drop, 0, 0.008, drop, 5, DARK); b.cyl(0, -drop - 0.12, 0, r, 0.16, 18, c, F.METAL, 'y', 0.04, false); b.cyl(0, -drop - 0.11, 0, r * 0.62, 0.05, 14, 0xffe2b0, F.EMIT); }); }
export function bed(b, x, y, z, a, o = {}) { // head at -z
  const w = o.w || 1.9, d = o.d || 2.15, c = o.col || 0x2b4a6a, fr = o.frame || 0x5a4030;
  at(b, x, y, z, a, () => {
    rbox(b, -w / 2 - 0.05, 0.1, -d / 2, w / 2 + 0.05, 0.3, d / 2 + 0.04, 0.03, fr, F.WOOD); legs(b, w, d, 0.12, 0.03, DARK);
    rbox(b, -w / 2 - 0.08, 0.1, -d / 2 - 0.12, w / 2 + 0.08, 1.15, -d / 2 + 0.01, 0.05, o.head || shade(c, 0.8), F.CLOTH);
    rbox(b, -w / 2, 0.28, -d / 2 + 0.02, w / 2, 0.52, d / 2, 0.07, 0xf4f1ea, F.CLOTH);
    rbox(b, -w / 2 - 0.04, 0.34, -d / 2 + 0.68, w / 2 + 0.04, 0.59, d / 2 + 0.05, 0.07, c, F.CLOTH); rbox(b, -w / 2 - 0.045, 0.5, -d / 2 + 0.62, w / 2 + 0.045, 0.61, -d / 2 + 0.95, 0.05, 0xf4f1ea, F.CLOTH);
    for (const s of [-1, 1]) { at(b, s * w * 0.25, 0.6, -d / 2 + 0.36, 0, () => rbox(b, -0.36, -0.09, -0.21, 0.36, 0.1, 0.21, 0.09, 0xffffff, F.CLOTH)); at(b, s * w * 0.23, 0.68, -d / 2 + 0.5, 0, () => rbox(b, -0.24, -0.08, -0.13, 0.24, 0.14, 0.02, 0.07, shade(c, 1.2), F.CLOTH)); }
    if (o.throw) rbox(b, -w / 2 - 0.05, 0.36, d / 2 - 0.55, w / 2 + 0.05, 0.615, d / 2 - 0.1, 0.06, o.throw, F.CLOTH);
  });
}
export function nightstand(b, x, y, z, a, c = 0x5a4030) { at(b, x, y, z, a, () => { rbox(b, -0.24, 0.12, -0.2, 0.24, 0.5, 0.2, 0.02, c, F.WOOD); legs(b, 0.46, 0.38, 0.13, 0.016, DARK); b.boxMM(-0.2, 0.3, 0.2, 0.2, 0.31, 0.205, shade(c, 0.5)); b.boxMM(-0.05, 0.38, 0.2, 0.05, 0.395, 0.215, GOLD, F.METAL); }); tableLamp(b, x, y + 0.5, z); }
// a run of kitchen along the wall behind it (−z); length w; sink, hob, oven, uppers, hood, fridge at the right end
export function kitchen(b, x, y, z, a, w, o = {}) {
  const c = o.col || 0xf2efe9, top = o.top || 0x3a3a40, u = o.upper || c, n = Math.max(2, Math.round((w - 0.8) / 0.6)), cw = (w - 0.8) / n, hob = Math.floor(n * 0.6), sink = Math.max(0, hob - 2);
  at(b, x, y, z, a, () => {
    const L = -w / 2;
    b.boxMM(L, 0, -0.3, L + n * cw, 0.1, 0.24, 0x1a1a1e); b.boxMM(L, 0.1, -0.3, L + n * cw, 0.88, 0.28, shade(c, 0.8));
    for (let i = 0; i < n; i++) {
      const p = L + i * cw;
      if (i === hob) { b.boxMM(p + 0.015, 0.12, 0.28, p + cw - 0.015, 0.86, 0.3, 0x1c1d21, F.METAL); b.boxMM(p + 0.07, 0.25, 0.3, p + cw - 0.07, 0.6, 0.305, 0x2a1a10, F.GLASS); b.boxMM(p + 0.06, 0.68, 0.3, p + cw - 0.06, 0.7, 0.34, 0xc3c9ce, F.METAL); }
      else { rbox(b, p + 0.012, 0.12, 0.27, p + cw - 0.012, 0.86, 0.3, 0.008, c, o.flag || 255); b.boxMM(p + cw * 0.3, 0.8, 0.3, p + cw * 0.7, 0.815, 0.32, o.knob || GOLD, F.METAL); }
      if (i !== hob) { rbox(b, p + 0.008, 1.5, -0.3, p + cw - 0.008, 2.25, 0.04, 0.008, u, o.flag || 255); b.boxMM(p + cw * 0.3, 1.53, 0.04, p + cw * 0.7, 1.545, 0.06, o.knob || GOLD, F.METAL); }
    }
    b.boxMM(L - 0.02, 0.88, -0.3, L + n * cw + 0.02, 0.93, 0.32, top, F.STONE); b.boxMM(L, 0.93, -0.3, L + n * cw, 1.5, -0.285, o.splash || 0xe9e2d6, F.STONE); b.boxMM(L + 0.05, 1.485, -0.1, L + n * cw - 0.05, 1.5, -0.06, 0xffe2b0, F.EMIT, { bottom: true });
    const hx = L + (hob + 0.5) * cw; b.boxMM(hx - cw * 0.42, 0.93, -0.18, hx + cw * 0.42, 0.937, 0.24, 0x0b0b0d, F.GLASS); for (const s of [-1, 1]) for (const t of [-0.06, 0.13]) b.cyl(hx + s * cw * 0.2, 0.937, t, 0.07, 0.003, 14, 0x33343a);
    b.boxMM(hx - cw * 0.45, 1.62, -0.3, hx + cw * 0.45, 1.7, 0.12, 0xb9c0c7, F.METAL, { bottom: true }); b.boxMM(hx - 0.13, 1.7, -0.3, hx + 0.13, 2.6, -0.05, 0xb9c0c7, F.METAL);
    const sx = L + (sink + 0.5) * cw; b.boxMM(sx - 0.24, 0.925, -0.12, sx + 0.24, 0.935, 0.2, 0x8a9096, F.METAL); b.cyl(sx, 0.93, -0.2, 0.014, 0.28, 8, 0xc3c9ce, F.METAL); b.boxMM(sx - 0.012, 1.2, -0.2, sx + 0.012, 1.22, 0.0, 0xc3c9ce, F.METAL);
    // fridge
    const fx = w / 2 - 0.76; rbox(b, fx, 0.02, -0.3, fx + 0.76, 2.05, 0.36, 0.03, o.fridge || 0xc3c9ce, F.METAL); b.boxMM(fx + 0.02, 1.22, 0.36, fx + 0.74, 1.235, 0.365, 0x3a3c42); for (const [p, q] of [[0.7, 1.16], [1.3, 1.75]]) b.boxMM(fx + 0.07, p, 0.36, fx + 0.1, q, 0.41, 0x6a6f74, F.METAL);
    // things on the counter
    b.cyl(L + 0.22, 0.93, -0.12, 0.06, 0.2, 10, 0xf4f1ea); b.cyl(L + 0.4, 0.93, -0.16, 0.045, 0.26, 10, 0x35c6b4); rbox(b, L + (n - 0.75) * cw, 0.93, -0.2, L + (n - 0.25) * cw, 1.2, 0.02, 0.03, 0x1c1d21, F.METAL);
  });
}
export function bathroom(b, x, y, z, a) { // a 3 × 3 m room seen from the door (door at +z, right): shower, toilet, vanity
  at(b, x, y, z, a, () => {
    rbox(b, -1.42, 0, -1.38, -0.62, 0.58, 0.45, 0.1, 0xffffff); b.boxMM(-1.3, 0.5, -1.26, -0.74, 0.583, 0.33, 0xdfe8ec); b.cyl(-1.02, 0.55, -1.3, 0.016, 0.22, 8, GOLD, F.METAL);
    rbox(b, 0.75, 0.0, -1.2, 1.12, 0.4, -0.62, 0.1, 0xffffff); rbox(b, 0.72, 0.38, -1.22, 1.15, 0.45, -0.62, 0.03, 0xffffff); rbox(b, 0.75, 0.35, -1.4, 1.12, 0.85, -1.2, 0.04, 0xffffff);
    rbox(b, -0.4, 0.25, -1.42, 0.52, 0.8, -0.95, 0.02, 0x5a4030, F.WOOD); b.boxMM(-0.42, 0.8, -1.42, 0.54, 0.85, -0.93, 0xf2ece2, F.STONE); b.cyl(0.06, 0.85, -1.15, 0.19, 0.09, 18, 0xffffff, 255, 'y', 0.23); b.cyl(0.06, 0.85, -1.36, 0.014, 0.26, 8, GOLD, F.METAL);
    b.cyl(0.06, 1.6, -1.42, 0.42, 0.03, 28, GOLD, F.METAL, 'z'); b.cyl(0.06, 1.6, -1.405, 0.39, 0.03, 28, 0xd8dde3, F.METAL, 'z');
  });
}
export function tvUnit(b, x, y, z, a, o = {}) { // hangs on the wall behind it (−z)
  const w = o.w || 2.6, tw = o.tv || 1.9, th = tw * 0.565;
  at(b, x, y, z, a, () => {
    rbox(b, -w / 2, 0.22, -0.2, w / 2, 0.52, 0.22, 0.015, o.col || 0x5a4030, F.WOOD); for (let i = 1; i < 3; i++) b.boxMM(-w / 2 + w * i / 3 - 0.004, 0.24, 0.22, -w / 2 + w * i / 3 + 0.004, 0.5, 0.225, 0x15110e); b.boxMM(-w / 2 + 0.1, 0.19, -0.1, w / 2 - 0.1, 0.21, 0.1, 0xb05cff, F.EMIT, { bottom: true });
    rbox(b, -tw / 2 - 0.03, 0.85, -0.2, tw / 2 + 0.03, 0.88 + th + 0.03, -0.14, 0.012, 0x0c0c0e); b.quad([-tw / 2, 0.88, -0.138], [tw / 2, 0.88, -0.138], [tw / 2, 0.88 + th, -0.138], [-tw / 2, 0.88 + th, -0.138], 0x14233a, F.EMIT);
    // what's on: a sunset over the bay
    for (const [q, c] of [[0.42, 0x6a2a8a], [0.56, 0xc8407a], [0.7, 0xff8a4a]]) b.quad([-tw / 2, 0.88 + th * (q - 0.1), -0.137], [tw / 2, 0.88 + th * (q - 0.1), -0.137], [tw / 2, 0.88 + th * (q + 0.06), -0.137], [-tw / 2, 0.88 + th * (q + 0.06), -0.137], c, F.EMIT);
    b.cyl(tw * 0.18, 0.88 + th * 0.58, -0.137, th * 0.13, 0.004, 20, 0xffe08a, F.EMIT, 'z');
    b.boxMM(-0.45, 0.52, -0.05, 0.45, 0.6, 0.05, 0x15161a); b.cyl(-w / 2 + 0.25, 0.52, 0, 0.08, 0.2, 12, 0xe9e2d6); for (let i = 0; i < 4; i++) b.boxMM(w / 2 - 0.45 + i * 0.05, 0.52, -0.08, w / 2 - 0.41 + i * 0.05, 0.74 + (i % 2) * 0.05, 0.1, [0xc94f5a, 0x35c6b4, 0xf2c14e, 0x3a5a8a][i]);
  });
}
export function shelf(b, x, y, z, a, o = {}) { // bookcase, back at −z
  const w = o.w || 1.4, h = o.h || 2, c = o.col || 0x5a4030, n = Math.round(h / 0.38), B = [0xc94f5a, 0x35c6b4, 0xf2c14e, 0x3a5a8a, 0xe9e2d6, 0x7a4a8a, 0x2a2a30];
  at(b, x, y, z, a, () => {
    for (const s of [-1, 1]) b.boxMM(s * w / 2 - 0.02, 0, -0.17, s * w / 2 + 0.02, h, 0.15, c, F.WOOD); b.boxMM(-w / 2, 0, -0.17, w / 2, h, -0.155, shade(c, 0.6), F.WOOD);
    for (let i = 0; i <= n; i++) { const q = h * i / n; b.boxMM(-w / 2, q - 0.02, -0.16, w / 2, q + 0.01, 0.15, c, F.WOOD); if (i === n) break; let p = -w / 2 + 0.05, k = i * 5 + (o.seed || 0); while (p < w / 2 - 0.12) { k++; if (k % 9 === 4) { b.cyl(p + 0.1, q + 0.01, 0, 0.06, 0.14, 10, B[k % 7]); p += 0.24; continue; } if (k % 7 === 6) { p += 0.14; continue; } const t = 0.026 + (k % 3) * 0.01, hh = 0.2 + (k * 7 % 5) * 0.022; b.boxMM(p, q + 0.01, -0.12, p + t, q + 0.01 + hh, 0.08, B[k * 3 % 7]); p += t + 0.004; } }
  });
}
export function wardrobe(b, x, y, z, a, w = 2.2, c = 0xe9e2d6) { at(b, x, y, z, a, () => { const n = Math.round(w / 0.55); b.boxMM(-w / 2, 0, -0.32, w / 2, 2.35, 0.28, shade(c, 0.8)); for (let i = 0; i < n; i++) { const p = -w / 2 + i * w / n; rbox(b, p + 0.01, 0.06, 0.27, p + w / n - 0.01, 2.31, 0.3, 0.01, c, F.WOOD); b.boxMM(i % 2 ? p + 0.05 : p + w / n - 0.065, 0.95, 0.3, i % 2 ? p + 0.065 : p + w / n - 0.05, 1.35, 0.325, GOLD, F.METAL); } }); }
export function art(b, x, y, z, a, w, h, seed = 0) { // framed print on the wall behind it
  const P = [[0xf2e6d0, 0xff7a5a, 0x2a4a5a, 0xf2c14e], [0x1a1030, 0xff5fa2, 0xffb35a, 0x35c6e0], [0xe9f0ec, 0x35886a, 0xf2a0a0, 0x1c2a3a], [0xfff4e0, 0x3a5a8a, 0xff8a4a, 0x7a3a5a]][seed % 4];
  at(b, x, y, z, a, () => {
    rbox(b, -w / 2 - 0.04, -0.04, 0, w / 2 + 0.04, h + 0.04, 0.035, 0.01, seed % 2 ? GOLD : 0x1c1a20, seed % 2 ? F.METAL : 255); b.quad([-w / 2, 0, 0.037], [w / 2, 0, 0.037], [w / 2, h, 0.037], [-w / 2, h, 0.037], P[0]);
    const Q = (x0, y0, x1, y1, c, k = 0.039) => b.quad([x0 * w, y0 * h, k], [x1 * w, y0 * h, k], [x1 * w, y1 * h, k], [x0 * w, y1 * h, k], c);
    if (seed % 2) { Q(-0.5, 0, 0.5, 0.35, P[3]); Q(-0.5, 0.35, 0.5, 0.45, P[2]); b.cyl(0.1 * w, h * 0.62, 0.039, Math.min(w, h) * 0.2, 0.002, 24, P[1], 255, 'z'); Q(-0.38, 0.1, -0.34, 0.7, P[0], 0.041); }
    else { b.cyl(-0.12 * w, h * 0.6, 0.039, Math.min(w, h) * 0.24, 0.002, 24, P[1], 255, 'z'); Q(-0.1, 0.12, 0.34, 0.4, P[2], 0.042); Q(0.12, 0.3, 0.2, 0.85, P[3], 0.044); }
  });
}
export function piano(b, x, y, z, a) {
  at(b, x, y, z, a, () => {
    const pts = [[-0.75, 0.75], [0.75, 0.75], [0.75, -0.35], [0.5, -0.85], [0.15, -0.95], [-0.2, -0.75], [-0.4, -0.2], [-0.75, 0.0]];
    const poly = (yy, h, c, fl) => { for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; b.quad([p[0], yy, p[1]], [q[0], yy, q[1]], [q[0], yy + h, q[1]], [p[0], yy + h, p[1]], c, fl); b.quad([q[0], yy, q[1]], [p[0], yy, p[1]], [p[0], yy + h, p[1]], [q[0], yy + h, q[1]], c, fl); b.tri([0.1, yy + h, 0.1], [p[0], yy + h, p[1]], [q[0], yy + h, q[1]], c, fl); b.tri([0.1, yy + h, 0.1], [q[0], yy + h, q[1]], [p[0], yy + h, p[1]], c, fl); b.tri([0.1, yy, 0.1], [p[0], yy, p[1]], [q[0], yy, q[1]], c, fl); } };
    poly(0.68, 0.3, 0x0a0a0c, F.METAL); for (const [p, q] of [[-0.6, 0.55], [0.6, 0.55], [0.2, -0.7]]) b.cyl(p, 0, q, 0.03, 0.7, 10, 0x0a0a0c, F.METAL, 'y', 0.06);
    b.boxMM(-0.68, 0.76, 0.75, 0.68, 0.8, 0.95, 0x0a0a0c, F.METAL); b.boxMM(-0.62, 0.8, 0.78, 0.62, 0.815, 0.93, 0xf7f5ee); for (let i = 0; i < 18; i++) if (i % 7 !== 2 && i % 7 !== 6) b.boxMM(-0.6 + i * 0.068, 0.815, 0.78, -0.57 + i * 0.068, 0.828, 0.87, 0x0a0a0c);
    rbox(b, -0.4, 0.4, 1.15, 0.4, 0.5, 1.5, 0.04, 0x1a1418, F.CLOTH); b.push(M(0, 0, 1.32, 0)); legs(b, 0.74, 0.3, 0.42, 0.02, 0x0a0a0c); b.pop();
  });
}
export function poolTable(b, x, y, z, a, felt = 0x1f6b4a) {
  at(b, x, y, z, a, () => {
    rbox(b, -1.32, 0.6, -0.76, 1.32, 0.86, 0.76, 0.04, 0x4a2a1a, F.WOOD); b.boxMM(-1.15, 0.86, -0.6, 1.15, 0.865, 0.6, felt, F.CARPET); for (const s of [-1, 1]) { b.boxMM(-1.2, 0.86, s * 0.64 - 0.04, 1.2, 0.9, s * 0.64 + 0.04, shade(felt, 0.75), F.CARPET); b.boxMM(s * 1.19 - 0.04, 0.86, -0.62, s * 1.19 + 0.04, 0.9, 0.62, shade(felt, 0.75), F.CARPET); }
    for (const s of [-1, 0, 1]) for (const t of [-1, 1]) b.cyl(s * 1.17, 0.87, t * 0.62, 0.06, 0.036, 12, 0x050505); for (const s of [-1, 1]) for (const t of [-1, 1]) b.cyl(s * 1.12, 0, t * 0.56, 0.055, 0.62, 10, 0x4a2a1a, F.WOOD, 'y', 0.1);
    const C = [0xf2c14e, 0x3a5a8a, 0xc94f5a, 0x7a3a8a, 0xff8a4a, 0x2f7d3a]; for (let r = 0, k = 0; r < 4; r++) for (let i = 0; i <= r; i++, k++) b.sphere(0.5 + r * 0.055, 0.895, (i - r / 2) * 0.062, 0.03, 0.03, 0.03, 8, 6, C[k % 6]); b.sphere(-0.6, 0.895, 0.05, 0.03, 0.03, 0.03, 8, 6, 0xffffff);
  });
}
export function barCart(b, x, y, z, a) { at(b, x, y, z, a, () => { for (const h of [0.25, 0.78]) { b.boxMM(-0.42, h, -0.22, 0.42, h + 0.02, 0.22, 0x1a1a1e, F.GLASS); for (const s of [-1, 1]) { b.boxMM(-0.43, h, s * 0.22 - 0.01, 0.43, h + 0.05, s * 0.22 + 0.01, GOLD, F.METAL); b.boxMM(s * 0.42 - 0.01, h, -0.22, s * 0.42 + 0.01, h + 0.05, 0.22, GOLD, F.METAL); } } for (const s of [-1, 1]) for (const t of [-1, 1]) { b.cyl(s * 0.42, 0.06, t * 0.22, 0.012, 0.86, 7, GOLD, F.METAL); b.cyl(s * 0.42, 0, t * 0.22, 0.03, 0.06, 8, 0x111113, F.RUBBER); } const C = [0x7a3a1a, 0x2f7d3a, 0xd8c07a, 0x8a1f2e, 0xbfe6ff]; for (let i = 0; i < 6; i++) { const p = -0.32 + i * 0.12, q = i % 2 ? 0.06 : -0.06; b.cyl(p, 0.8, q, 0.036, 0.18, 9, C[i % 5], F.GLASS); b.cyl(p, 0.98, q, 0.013, 0.09, 7, C[i % 5], F.GLASS); } for (let i = 0; i < 4; i++) b.cyl(-0.3 + i * 0.15, 0.27, 0.02, 0.03, 0.09, 9, 0xd8e4ea, F.GLASS); }); }
