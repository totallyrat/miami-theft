// What makes each apartment and office tower its own building: waves of white balconies, a white diagrid, bronze fins
// with gardens in the sky, planted terraces, sun shades, gold ribs. buildings.js draws the plain shell (the windows)
// and calls dressHome(); everything here hangs off that shell in the building's own frame (front = +z).
import * as THREE from './three.js';
import { F } from './models.js';
import { local } from './venues.js';
import { text, textPx } from './archi.js';
import * as FN from './furniture.js';
import * as K from './inkit.js';
import * as N from './nature.js';

const BASE = 5.15, FH = 3.5, PI = Math.PI, GOLD = 0xc9a75a, UP = new THREE.Vector3(0, 1, 0);
// the windows each one is built with (the shell)
export const FACE = { icon: F.CURTAIN + 3, palmera: F.CURTAIN, bayfront: F.WIN + 5, startower: F.CURTAIN + 3, faena: F.WIN + 1, equalix: F.CURTAIN + 1, tores: F.CURTAIN + 3, towah: F.WIN + 5, 'off-midtown': F.WIN + 2, 'off-brickell': F.CURTAIN + 3, 'off-crown': F.CURTAIN };

// the outline of the building walked clockwise from the front left corner: points with the way out and how far along
function outline(H, step) {
  const L = -H.W / 2, R = H.W / 2, k = -H.D / 2, f = H.D / 2, P = [];
  const C = [[L, f, R, f, 0, 1], [R, f, R, k, 1, 0], [R, k, L, k, 0, -1], [L, k, L, f, -1, 0]];
  C.forEach(([ax, az, bx, bz, nx, nz], side) => {
    const len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(len / step));
    for (let i = 0; i <= n; i++) P.push({ x: ax + (bx - ax) * i / n, z: az + (bz - az) * i / n, nx, nz, side, u: i / n, s: len * i / n, len });
    const [, , , , mx, mz] = C[(side + 1) % 4]; // round the corner
    for (const q of [1, 2, 3]) { const a = q * PI / 8, c = Math.cos(a), s = Math.sin(a); P.push({ x: bx, z: bz, nx: nx * c + mx * s, nz: nz * c + mz * s, side, u: 1, s: len, len, corner: q }); }
  });
  P.push(P[0]);
  return P;
}
// a slab round the building: off(p) says how far it sticks out there. rail = a glass balustrade (seen from outside only,
// so the flats keep their view)
function band(b, d, P, y, t, off, col, o = {}) {
  const O = P.map((p) => { const q = Math.max(0, off(p)); return [p.x + p.nx * q, p.z + p.nz * q, q]; });
  for (let i = 1; i < P.length; i++) {
    const a = O[i - 1], e = O[i], p = P[i - 1], q = P[i];
    if (a[2] < 0.02 && e[2] < 0.02) continue;
    b.quad([a[0], y, a[1]], [e[0], y, e[1]], [q.x, y, q.z], [p.x, y, p.z], o.top || col); b.quad([p.x, y - t, p.z], [q.x, y - t, q.z], [e[0], y - t, e[1]], [a[0], y - t, a[1]], o.under || col); b.quad([a[0], y - t, a[1]], [e[0], y - t, e[1]], [e[0], y, e[1]], [a[0], y, a[1]], col, o.flag);
    if (o.rail && a[2] > 0.25 && e[2] > 0.25) { d.quad([a[0], y, a[1]], [e[0], y, e[1]], [e[0], y + 1.02, e[1]], [a[0], y + 1.02, a[1]], o.rail, F.GLASS); for (const s of [0, 1]) { const u = s ? [e, a] : [a, e]; d.quad([u[0][0], y + 1.0, u[0][1]], [u[1][0], y + 1.0, u[1][1]], [u[1][0], y + 1.07, u[1][1]], [u[0][0], y + 1.07, u[0][1]], o.hand || 0xf4f6f8, F.METAL); } }
    if (o.light) b.quad([a[0], y - t - 0.07, a[1]], [e[0], y - t - 0.07, e[1]], [e[0], y - t, e[1]], [a[0], y - t, a[1]], o.light, F.EMIT);
  }
}
const DIR = new THREE.Vector3(), Q = new THREE.Quaternion();
function beam(b, p, q, w, col, flag = 255, dep = w) {
  DIR.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]); const L = DIR.length(); Q.setFromUnitVectors(UP, DIR.normalize());
  b.push(new THREE.Matrix4().makeTranslation(...p).multiply(new THREE.Matrix4().makeRotationFromQuaternion(Q))); b.boxMM(-w / 2, 0, -dep / 2, w / 2, L, dep / 2, col, flag, { bottom: true }); b.pop();
}
// the four faces, one at a time: fn(w) draws on a wall w wide, x along it, +z out
function faces(b, H, fn, which = [0, 1, 2, 3]) { for (const s of which) K.onWall(b, [0, H.W / 2, 0, -H.W / 2][s], [H.D / 2, 0, -H.D / 2, 0][s], s * PI / 2, () => fn(s % 2 ? H.D : H.W, s)); }
const fins = (b, H, step, dep, w, y0, y1, col, flag, sides, skip) => faces(b, H, (W, s) => { const n = Math.round(W / step); for (let i = 0; i <= n; i++) { const x = -W / 2 + i * W / n; if (skip && skip(x, s, W)) continue; const top = typeof y1 === 'function' ? y1(i, n, s) : y1; b.boxMM(x - w / 2, y0, 0, x + w / 2, top, dep, col, flag, { bottom: true }); } }, sides);
const floorsOf = (H) => Math.floor((H.h - BASE - 1) / FH);

const STYLE = {
  // white waves: every floor's balcony runs further along the one below, so the whole tower ripples
  icon(b, d, H) {
    const P = outline(H, 3), n = floorsOf(H);
    for (let i = 1; i <= n; i++) band(b, d, P, BASE + i * FH, 0.26, (p) => 0.45 + (p.side === 2 ? 0.35 : 0.95) * (0.5 + 0.5 * Math.sin((p.s + p.side * 9) * 0.33 + i * 0.32)), 0xffffff, { rail: 0x9fdce6, under: 0xe9eef0 });
    faces(b, H, (W) => { for (const x of [-W / 2 + 0.4, W / 2 - 0.4]) b.boxMM(x - 0.1, 5, 0, x + 0.1, H.h, 0.1, 0x7fe9ff, F.EMIT); }, [0]); band(b, d, P, H.h + 0.1, 0.5, () => 0.9, 0xffffff, { light: 0x7fe9ff });
  },
  // dark glass, bronze fins of uneven height, three gardens cut into it
  palmera(b, d, H) {
    fins(b, H, 1.9, 0.55, 0.16, BASE, (i, n, s) => H.h + 2.4 + Math.sin(i * 0.9 + s) * 1.6, 0x9a6a3c, F.METAL);
    const P = outline(H, 4); for (const f of [0.28, 0.52, 0.76]) { const y = BASE + Math.round(floorsOf(H) * f) * FH; band(b, d, P, y, 0.5, () => 1.5, 0x1c1f26, { under: 0x8a5c3a, light: 0xffc98a }); band(b, d, P, y + FH * 2, 0.35, () => 1.2, 0x1c1f26, { light: 0xffc98a }); faces(d, H, (W, s) => { for (let k = 0; k < W / 1.5; k++) { const x = -W / 2 + 0.8 + k * 1.5, h = 0.8 + ((k * 7 + s * 3) % 5) * 0.32; d.boxMM(x - 0.75, y, 0.7, x + 0.75, y + 0.45, 1.4, 0x2a2d35); d.sphere(x, y + 0.45 + h * 0.4, 1.0, 0.8, h * 0.6, 0.55, 9, 6, N.GREENS[(k + s) % 4], F.LEAF); if (k % 3 === 1) { d.cyl(x, y + 0.4, 0.95, 0.07, 2.2, 7, 0x7a6248, F.WOOD); for (let q = 0; q < 7; q++) { const a = q / 7 * PI * 2; d.tri([x, y + 2.6, 0.95], [x + Math.cos(a) * 1.3, y + 2.15, 0.95 + Math.sin(a) * 0.9], [x + Math.cos(a + 0.4) * 1.1, y + 2.5, 0.95 + Math.sin(a + 0.4) * 0.8], 0x3f8a3c, F.LEAF); d.tri([x, y + 2.58, 0.95], [x + Math.cos(a + 0.4) * 1.1, y + 2.48, 0.95 + Math.sin(a + 0.4) * 0.8], [x + Math.cos(a) * 1.3, y + 2.13, 0.95 + Math.sin(a) * 0.9], 0x357a34, F.LEAF); } } } }); }
  },
  // cream terraces that swap sides every four floors, timber underneath, planted edges
  bayfront(b, d, H) {
    const P = outline(H, 2.6), n = floorsOf(H), CR = 0xf8f1e4;
    for (let i = 1; i <= n; i++) { const g = (i >> 2) % 2; band(b, d, P, BASE + i * FH, 0.3, (p) => { if (p.side === 2) return 0.3; const t = (p.side === 0 ? p.u : p.side === 1 ? 0.5 + p.u * 0.5 : 0.5 - p.u * 0.5), on = g ? t > 0.42 : t < 0.58; return on ? 1.55 : 0.35; }, CR, { rail: 0xcfe9e6, under: 0xa87a4e }); }
    faces(d, H, (W, s) => { for (let i = 2; i <= n; i += 2) { const g = (i >> 2) % 2; for (let k = 0; k < 4; k++) { const x = (s === 0 ? (g ? 1 : -1) : 0) * W * 0.25 + (k - 1.5) * 2.1, y = BASE + i * FH; d.boxMM(x - 0.9, y, 0.95, x + 0.9, y + 0.4, 1.4, CR); d.sphere(x, y + 0.5, 1.2, 0.95, 0.34 + ((k + i) % 3) * 0.08, 0.36, 9, 5, N.GREENS[(k + i) % 4], F.LEAF); } } }, [0, 1, 3]);
    for (const s of [-1, 1]) FN.rbox(b, s * H.W / 2 - 0.5, 0.15, H.D / 2 - 0.4, s * H.W / 2 + 0.5, H.h + 2.6, H.D / 2 + 0.5, 0.3, CR, F.STUCCO); band(b, d, P, H.h + 0.12, 0.45, () => 1.6, CR, { under: 0xa87a4e, light: 0xffd8a0 });
  },
  // a white lattice in front of blue glass, and a star of light on top
  startower(b, d, H) {
    const top = H.h + 1.2, z = 0.42; faces(b, H, (W) => { const n = Math.max(2, Math.round(W / 11)), cw = W / n, m = Math.round((top - BASE) / (cw * 1.35)), ch = (top - BASE) / m; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const x0 = -W / 2 + i * cw, y0 = BASE + j * ch; beam(b, [x0, y0, z], [x0 + cw / 2, y0 + ch / 2, z], 0.36, 0xf4f7fa, 255, 0.5); beam(b, [x0 + cw, y0, z], [x0 + cw / 2, y0 + ch / 2, z], 0.36, 0xf4f7fa, 255, 0.5); beam(b, [x0 + cw / 2, y0 + ch / 2, z], [x0, y0 + ch, z], 0.36, 0xf4f7fa, 255, 0.5); beam(b, [x0 + cw / 2, y0 + ch / 2, z], [x0 + cw, y0 + ch, z], 0.36, 0xf4f7fa, 255, 0.5); if ((i + j) % 2) d.boxMM(x0 + cw / 2 - 0.3, y0 + ch / 2 - 0.3, z + 0.25, x0 + cw / 2 + 0.3, y0 + ch / 2 + 0.3, z + 0.3, 0xbfe9ff, F.EMIT); } });
    const P = outline(H, 6); band(b, d, P, BASE + 0.1, 0.5, () => 0.8, 0xf4f7fa); band(b, d, P, top + 0.3, 0.5, () => 0.8, 0xf4f7fa, { light: 0x9fe0ff });
    K.onWall(b, 0, H.D / 2 + 0.75, 0, () => { const Y = H.h - 6; for (let k = 0; k < 5; k++) { const a = PI / 2 + k * PI * 2 / 5, e = a + PI / 5, g = a - PI / 5, p = (q, r) => [Math.cos(q) * r, Y + Math.sin(q) * r, 0.1]; b.tri(p(a, 4), [0, Y, 0.5], p(g, 1.6), 0xffffff, F.EMIT); b.tri(p(a, 4), p(e, 1.6), [0, Y, 0.5], 0xcdeeff, F.EMIT); } });
  },
  // ocean deco: eyebrows round the corners, cream ribs, a gold pylon with the word in neon
  faena(b, d, H) {
    const P = outline(H, 4), n = floorsOf(H), CR = 0xfff3e4; for (let i = 1; i <= n; i++) band(b, d, P, BASE + i * FH + 2.45, 0.2, (p) => (p.side === 2 ? 0.2 : 0.75), i % 3 ? CR : 0xff9a86, { flag: F.STUCCO }); band(b, d, P, H.h + 0.2, 0.7, () => 0.95, CR, { light: 0xff8aa0 });
    faces(b, H, (W, s) => { for (const x of s ? [-W / 2 + 1, W / 2 - 1] : [-W / 2 + 1, -W / 2 + 2, W / 2 - 2, W / 2 - 1]) b.cyl(x, BASE, 0.1, 0.38, H.h - BASE + 1.2, 12, CR, F.STUCCO); }, [0, 1, 3]);
    K.onWall(b, 0, H.D / 2, 0, () => { for (const [w, dp, t] of [[2.6, 0.9, 5], [1.8, 1.3, 8], [1.0, 1.7, 11]]) { b.boxMM(-w, BASE + 1, 0, w, H.h + t, dp, w > 2 ? CR : w > 1.2 ? 0xf0dcc0 : GOLD, w > 1.2 ? F.STUCCO : F.METAL); b.boxMM(-w - 0.08, H.h + t, 0, w + 0.08, H.h + t + 0.25, dp + 0.08, GOLD, F.METAL); } for (const x of [-1.4, 1.4]) b.boxMM(x - 0.06, BASE + 2, 1.3, x + 0.06, H.h + 7, 1.38, 0xff6a9a, F.EMIT); [...'OCEAN'].forEach((c, i) => text(b, c, 0, H.h + 1.5 - i * 2.6, 1.74, textPx(c, 1.5, 2.0), 0xfff0d8, F.EMIT, 2)); });
  },
  // gold on gold: half-round columns, a heavy band every ten floors, a crown of blades
  equalix(b, d, H) {
    faces(b, H, (W) => { const n = Math.round(W / 3.4); for (let i = 0; i <= n; i++) b.cyl(-W / 2 + i * W / n, BASE, 0.05, 0.42, H.h - BASE + 0.6, 10, i % 2 ? 0xd9b04a : 0xc49a38, F.METAL); }); const P = outline(H, 8); for (let y = BASE + 0.2; y < H.h - 8; y += FH * 10) { band(b, d, P, y + 0.9, 0.9, () => 0.95, 0xe0bc5a, { flag: F.METAL, light: 0xffe2a0 }); band(b, d, P, y + 1.5, 0.3, () => 0.7, 0xf0d480, { flag: F.METAL }); }
    band(b, d, P, H.h + 0.5, 1.2, () => 1.1, 0xe0bc5a, { flag: F.METAL, light: 0xffe2a0 }); faces(b, H, (W) => { const n = Math.round(W / 1.7); for (let i = 0; i <= n; i++) { const x = -W / 2 + i * W / n, h = 2.2 + 2.6 * (1 - Math.abs(i / n * 2 - 1)); beam(b, [x, H.h + 0.4, 0.7], [x, H.h + 0.4 + h, 1.25], 0.22, 0xf0cc66, F.METAL, 0.5); } });
  },
  // black and sharp: knife-edge ribs, red lines, corners that keep going past the roof
  tores(b, d, H) {
    fins(b, H, 2.6, 0.7, 0.14, BASE, H.h + 1, 0x101216, F.METAL); faces(b, H, (W) => { for (const x of [-W / 4, W / 4]) b.boxMM(x - 0.07, BASE, 0, x + 0.07, H.h + 1, 0.76, 0xff2a3a, F.EMIT); }); const P = outline(H, 8); for (let y = BASE + FH * 8; y < H.h - 6; y += FH * 8) band(b, d, P, y, 0.8, () => 0.8, 0x0c0d11, { flag: F.METAL }); band(b, d, P, H.h + 0.3, 1.1, () => 1.0, 0x0c0d11, { flag: F.METAL, light: 0xff2a3a });
    for (const s of [-1, 1]) for (const z of [-1, 1]) { const x = s * H.W / 2, q = z * H.D / 2; b.hexa([[x - 1, BASE, q - 1], [x + 1, BASE, q - 1], [x + 1, BASE, q + 1], [x - 1, BASE, q + 1], [x - 0.1 + s * 0.5, H.h + 15, q - 0.1 + z * 0.5], [x + 0.1 + s * 0.5, H.h + 15, q - 0.1 + z * 0.5], [x + 0.1 + s * 0.5, H.h + 15, q + 0.1 + z * 0.5], [x - 0.1 + s * 0.5, H.h + 15, q + 0.1 + z * 0.5]], 0x16181e, F.METAL); }
  },
  // pink scallops with a light under every one
  towah(b, d, H) {
    const P = outline(H, 2.1), n = floorsOf(H); for (let i = 1; i <= n; i++) band(b, d, P, BASE + i * FH, 0.24, (p) => 0.4 + (p.side === 2 ? 0.3 : 0.95) * Math.abs(Math.sin((p.s / p.len) * PI * Math.max(2, Math.round(p.len / 6.4)))) + (p.corner ? 0.3 : 0), i % 2 ? 0xffd6e2 : 0xff9fc0, { rail: 0xffc4d8, under: 0xffe9f0, hand: GOLD, light: i % 5 === 0 ? 0xff5fae : 0 }); band(b, d, P, H.h + 0.3, 0.9, () => 1.2, 0xff9fc0, { light: 0xff5fae });
    faces(b, H, (W) => { const k = Math.max(2, Math.round(W / 6.4)); for (let i = 0; i <= k; i++) { const x = -W / 2 + i * W / k; b.cyl(x, BASE, 0.05, 0.3, H.h - BASE + 1, 10, 0xffe4ec, F.STUCCO); if (i < k) for (let q = 0; q < 10; q++) { const a = q / 10 * PI, e = (q + 1) / 10 * PI, r = W / k / 2, c = x + r; beam(b, [c - Math.cos(a) * r, H.h + 0.3 + Math.sin(a) * r, 0.3], [c - Math.cos(e) * r, H.h + 0.3 + Math.sin(e) * r, 0.3], 0.3, i % 2 ? 0xff7ab4 : 0xffd6e2, 255, 0.4); } } }, [0, 1, 3]);
  },
  // the offices: raw concrete egg crate | steel sun shades | black with gold ribs and four spires
  'off-midtown'(b, d, H) {
    fins(b, H, 3.6, 0.85, 0.5, BASE, H.h + 1.4, 0xb5afa4, F.STUCCO); const P = outline(H, 12), n = floorsOf(H); for (let i = 0; i <= n; i++) band(b, d, P, BASE + i * FH + 0.35, 0.55, () => 0.7, 0xa9a398, { flag: F.STUCCO }); band(b, d, P, H.h + 1.4, 1.5, () => 1.0, 0xb5afa4, { flag: F.STUCCO });
  },
  'off-brickell'(b, d, H) {
    const P = outline(H, 10), n = floorsOf(H); for (let i = 0; i <= n; i++) { const y = BASE + i * FH; band(b, d, P, y + 0.1, 0.2, () => 0.95, 0xdfe5ea, { flag: F.METAL }); band(b, d, P, y + 2.7, 0.07, () => 0.8, 0xb9c4ce, { flag: F.METAL }); if (i % 6 === 0) band(b, d, P, y + 0.3, 0.12, () => 1.0, 0x4fc8ff, { flag: F.EMIT }); }
    for (const s of [-1, 1]) for (const z of [-1, 1]) b.cyl(s * (H.W / 2 + 0.55), 0.15, z * (H.D / 2 + 0.55), 0.45, H.h + 3, 16, 0xe9eef2, F.METAL); fins(b, H, 1.2, 0.9, 0.08, H.h - 3.4, H.h + 2.6, 0xdfe5ea, F.METAL); band(b, d, P, H.h + 2.8, 0.3, () => 1.0, 0xe9eef2, { flag: F.METAL, light: 0x4fc8ff });
  },
  'off-crown'(b, d, H) {
    fins(b, H, 3.0, 0.6, 0.2, BASE, (i, n) => H.h + 0.6 + 3.6 * Math.abs(i / n * 2 - 1), 0xd0a848, F.METAL); const P = outline(H, 10); for (let y = BASE + FH * 6; y < H.h - 4; y += FH * 6) band(b, d, P, y, 0.35, () => 0.7, 0xd0a848, { flag: F.METAL, light: 0xffd890 });
    for (const s of [-1, 1]) for (const z of [-1, 1]) { const x = s * (H.W / 2 + 0.2), q = z * (H.D / 2 + 0.2); b.cyl(x, 0.15, q, 0.85, H.h + 2, 16, 0x15161b, F.METAL); for (let y = BASE; y < H.h; y += FH * 6) b.cyl(x, y, q, 0.95, 0.5, 16, 0xd0a848, F.METAL); b.cyl(x, H.h + 2, q, 0.85, 9, 16, 0xd0a848, F.METAL, 'y', 0.05); b.sphere(x, H.h + 11.2, q, 0.22, 0.22, 0.22, 10, 8, 0xfff0c0, F.EMIT); }
  },
  // ---- the smaller ones
  brickellst(b, d, H) { // white frames and boxes of colour pushed out of the wall
    const C = [0x2fb0b8, 0xffb52e, 0xff6a5a, 0xf4f1ea, 0x5a6ad0], n = floorsOf(H); faces(b, H, (W, s) => { const m = Math.round(W / 4.2), w = W / m; for (let i = 0; i < n; i++) for (let k = 0; k < m; k++) { const h = (i * 7 + k * 13 + s * 5) % 9, x = -W / 2 + (k + 0.5) * w, y = BASE + 0.1 + i * FH; if (h > 4) continue; const c = C[h], o = 0.95; for (const [x0, y0, x1, y1] of [[-w / 2 + 0.2, 0, w / 2 - 0.2, 0.22], [-w / 2 + 0.2, FH - 0.5, w / 2 - 0.2, FH - 0.28], [-w / 2 + 0.2, 0.22, -w / 2 + 0.4, FH - 0.5], [w / 2 - 0.4, 0.22, w / 2 - 0.2, FH - 0.5]]) b.boxMM(x + x0, y + y0, 0, x + x1, y + y1, o, c, 255, { bottom: true }); d.boxMM(x - w / 2 + 0.4, y + 0.22, o - 0.08, x + w / 2 - 0.4, y + 1.1, o - 0.04, 0xbfe6ee, F.GLASS); } b.boxMM(-W / 2, H.h - 0.1, 0, W / 2, H.h + 0.5, 0.5, 0xf4f1ea, 255, { bottom: true }); }, [0, 1, 3]);
  },
  decosuites(b, d, H) { // eyebrows, three racing stripes, a fin with a neon edge
    const P = outline(H, 3), n = floorsOf(H); for (let i = 0; i <= n; i++) { band(b, d, P, BASE + i * FH + 2.4, 0.16, (p) => (p.side === 2 ? 0 : 0.7), i % 2 ? 0x7fd8d0 : 0xffb0a0, { flag: F.STUCCO }); } for (let k = 0; k < 3; k++) band(b, d, P, H.h - 0.4 + k * 0.5, 0.2, (p) => (p.side === 2 ? 0 : 0.35 + k * 0.14), [0xffb0a0, 0xfff3e4, 0x7fd8d0][k], { flag: F.STUCCO });
    K.onWall(b, 0, H.D / 2, 0, () => { b.boxMM(-1.1, BASE + 0.3, 0, 1.1, H.h + 3.4, 0.8, 0xfff3e4, F.STUCCO); b.boxMM(-0.5, BASE + 0.8, 0, 0.5, H.h + 5.2, 1.1, 0xff9a86, F.STUCCO); for (const s of [-1, 1]) b.boxMM(s * 0.9 - 0.05, BASE + 0.8, 0.8, s * 0.9 + 0.05, H.h + 3, 0.87, 0x4fe8e0, F.EMIT); [...'DECO'].forEach((c, i) => text(b, c, 0, H.h + 3.4 - i * 1.5, 1.13, textPx(c, 0.8, 1.15), 0xfff4e0, F.EMIT, 2)); });
  },
  midlofts(b, d, H) { // brick piers, stone sills, a black fire escape zigzagging down the front
    const n = floorsOf(H); fins(b, H, 4.4, 0.35, 0.9, 0.15, H.h + 0.5, 0x8a4636, F.BRICK, [0, 1, 3], (x, s) => s === 0 && Math.abs(x) < 4); faces(b, H, (W) => { for (let i = 0; i <= n; i++) b.boxMM(-W / 2, BASE + i * FH - 0.18, 0, W / 2, BASE + i * FH + 0.1, 0.42, 0xcabfa8, F.STONE, { bottom: true }); b.boxMM(-W / 2 - 0.3, H.h - 0.2, 0, W / 2 + 0.3, H.h + 0.4, 0.75, 0xcabfa8, F.STONE, { bottom: true }); for (let x = -W / 2 + 0.4; x < W / 2; x += 1) b.boxMM(x - 0.14, H.h - 0.7, 0, x + 0.14, H.h - 0.2, 0.55, 0xb5a88e, F.STONE, { bottom: true }); }, [0, 1, 3]);
    K.onWall(d, -H.W / 4, H.D / 2 + 0.4, 0, () => { const IR = 0x1b1c20; for (let i = 0; i < n; i++) { const y = BASE + 0.2 + i * FH; d.boxMM(-2.3, y, 0, 2.3, y + 0.07, 1.3, IR, F.METAL, { bottom: true }); for (const h of [0.5, 0.95]) { d.boxMM(-2.3, y + h, 1.26, 2.3, y + h + 0.05, 1.3, IR, F.METAL); for (const x of [-2.3, 2.26]) d.boxMM(x, y + h, 0, x + 0.04, y + h + 0.05, 1.3, IR, F.METAL); } for (let x = -2.3; x <= 2.3; x += 0.31) d.boxMM(x, y, 1.26, x + 0.03, y + 1, 1.3, IR, F.METAL); if (i < n - 1) { const s = i % 2 ? 1 : -1; for (const z of [0.55, 1.1]) beam(d, [-s * 1.7, y + 0.07, z], [s * 1.5, y + FH, z], 0.06, IR, F.METAL, 0.14); for (let k = 1; k < 11; k++) d.boxMM(-s * 1.7 + s * 3.2 * k / 11 - 0.12, y + 0.07 + FH * k / 11, 0.55, -s * 1.7 + s * 3.2 * k / 11 + 0.12, y + 0.1 + FH * k / 11, 1.1, IR, F.METAL, { bottom: true }); } } });
  },
  havanawalk(b, d, H) { spanish(b, d, H, 0x3f7f6a, 0xb5562f, 0xffd98a); },
  mango(b, d, H) { spanish(b, d, H, 0x2f8fa0, 0xd9693a, 0xffb52e); },
};
// timber balconies with turned rails, shutters, a tiled eave, bougainvillea up one corner
function spanish(b, d, H, SH, TILE, LAMP) {
  const n = Math.max(1, floorsOf(H)), W = H.W, WD = 0x6a4028, f = H.D / 2;
  K.onWall(b, 0, f, 0, () => { b.hexa([[-W / 2 - 0.5, H.h - 0.1, -0.4], [W / 2 + 0.5, H.h - 0.1, -0.4], [W / 2 + 0.5, H.h - 0.3, 1.3], [-W / 2 - 0.5, H.h - 0.3, 1.3], [-W / 2 - 0.5, H.h + 0.9, -0.4], [W / 2 + 0.5, H.h + 0.9, -0.4], [W / 2 + 0.5, H.h - 0.16, 1.3], [-W / 2 - 0.5, H.h - 0.16, 1.3]], TILE, F.BRICK, { bottom: true }); for (const x of [-W / 2 + 0.3, W / 2 - 0.3]) b.boxMM(x - 0.3, 0.15, 0, x + 0.3, H.h, 0.14, 0xfaf3e6, F.STUCCO); });
  K.onWall(d, 0, f, 0, () => {
    for (let x = -W / 2 - 0.3; x < W / 2 + 0.4; x += 0.42) beam(d, [x, H.h + 0.86, -0.1], [x, H.h - 0.1, 1.36], 0.16, K.shade(TILE, 0.92), F.BRICK, 0.12); for (let x = -W / 2 + 0.4; x < W / 2; x += 1.1) d.boxMM(x - 0.07, H.h - 0.42, 0, x + 0.07, H.h - 0.26, 1.15, WD, F.WOOD, { bottom: true });
    for (let i = 0; i < n; i++) { const y = BASE + 0.1 + i * FH, m = Math.max(1, Math.round((W - 2) / 5)); for (let k = 0; k < m; k++) { const x = -W / 2 + (k + 0.5) * W / m, w = Math.min(1.9, W / m / 2 - 0.4), on = (i + k) % 2 === 0 || m === 1;
      for (const s of [-1, 1]) { FN.rbox(d, x + s * 1.02 - 0.3, y + 0.15, 0.02, x + s * 1.02 + 0.3, y + 2.35, 0.1, 0.02, SH, F.WOOD); for (let q = 0; q < 12; q++) d.boxMM(x + s * 1.02 - 0.24, y + 0.28 + q * 0.168, 0.1, x + s * 1.02 + 0.24, y + 0.36 + q * 0.168, 0.13, K.shade(SH, 0.85), F.WOOD); } d.boxMM(x - 0.72, y + 0.08, 0, x + 0.72, y + 2.4, 0.04, 0xfaf3e6); d.boxMM(x - 0.62, y + 0.15, 0.04, x + 0.62, y + 2.3, 0.06, 0x2a4658, F.WIN + 5); d.boxMM(x - 0.03, y + 0.15, 0.06, x + 0.03, y + 2.3, 0.09, 0xfaf3e6);
      if (on) { d.boxMM(x - w, y - 0.16, 0, x + w, y, 1.25, WD, F.WOOD, { bottom: true }); for (const s of [-0.8, 0.8]) d.hexa([[x + s * w - 0.07, y - 0.75, 0], [x + s * w + 0.07, y - 0.75, 0], [x + s * w + 0.07, y - 0.7, 0.1], [x + s * w - 0.07, y - 0.7, 0.1], [x + s * w - 0.07, y - 0.16, 0], [x + s * w + 0.07, y - 0.16, 0], [x + s * w + 0.07, y - 0.16, 1.1], [x + s * w - 0.07, y - 0.16, 1.1]], WD, F.WOOD, { bottom: true }); d.boxMM(x - w, y + 0.92, 1.15, x + w, y + 1.0, 1.25, WD, F.WOOD, { bottom: true }); for (const s of [-1, 1]) d.boxMM(x + s * w - 0.05, y + 0.92, 0, x + s * w + 0.05, y + 1.0, 1.25, WD, F.WOOD, { bottom: true }); for (let q = -w; q <= w + 0.01; q += w / 7) d.cyl(x + q, y, 1.2, 0.035, 0.92, 7, WD, F.WOOD); for (let q = 0; q < 5; q++) d.sphere(x - w + 0.3 + q * (2 * w - 0.6) / 4, y + 0.96, 1.32, 0.24, 0.2, 0.2, 8, 6, [0xe0407a, 0x4c8a3c, 0xff8ab0][(q + i) % 3], F.LEAF); }
      else { d.boxMM(x - 0.8, y - 0.02, 0.04, x + 0.8, y + 0.3, 0.42, 0xc9774a, F.STUCCO, { bottom: true }); for (let q = 0; q < 4; q++) d.sphere(x - 0.55 + q * 0.37, y + 0.36, 0.25, 0.22, 0.18, 0.18, 8, 6, [0xffb52e, 0x4c8a3c, 0xe0407a][(q + k) % 3], F.LEAF); } } }
    FN.at(d, W / 2 - 1.1, 0.15, 0.16, 0, () => N.climber(d, 1.7, Math.min(H.h - 1, 9), 5, 0xe0407a)); for (const x of [-W / 2 + 0.9, 2.9]) { d.boxMM(x - 0.02, 3.0, 0, x + 0.02, 3.05, 0.4, 0x1c1c20, F.METAL); d.boxMM(x - 0.1, 2.62, 0.28, x + 0.1, 2.98, 0.48, LAMP, F.EMIT); d.taper(x, 2.98, 0.38, 0.3, 0.3, 0.14, 0.04, 0.04, 0x1c1c20, F.METAL); }
  });
}
export function dressHome(city, H) { const s = STYLE[H.id]; if (!s) return false; const b = city.B(H.cx, H.cz), d = city.D(H.cx, H.cz); b.push(new THREE.Matrix4().makeTranslation(H.cx, 0, H.cz).multiply(new THREE.Matrix4().makeRotationY(H.yaw))); local(d, H, () => s(b, d, H)); b.pop(); return true; }

// ---------------------------------------------------------------- up on the roof
export function dressRoof(city, H) { // the deck, the pool, the bar and somewhere to lie down (buildings.js keeps the spots)
  const d = city.D(H.cx, H.cz), W = H.W, D = H.D, L = -W / 2, R = W / 2, k = -D / 2, f = D / 2, PK = 0xff4fa0, WD = 0xa8784a;
  local(d, H, () => FN.at(d, 0, H.h, 0, 0, () => {
    for (let x = L + 0.6, i = 0; x < R - 0.65; x += 0.32, i++) d.boxMM(x + 0.01, 0, k + 0.6, x + 0.31, 0.05, f - 0.6, K.shade(WD, 0.9 + ((i * 5) % 7) * 0.035), F.WOOD);
    // the way up: a timber-clad kiosk with a green roof
    FN.rbox(d, -2.4, 0, k + 0.5, 2.4, 3.2, k + 4.2, 0.08, 0x2b2f36); for (let x = -2.3; x < 2.35; x += 0.2) if (Math.abs(x) > 1.35) d.boxMM(x - 0.06, 0.1, k + 4.2, x + 0.06, 3.0, k + 4.27, 0x8a5c3a, F.WOOD); K.onWall(d, 0, k + 4.2, 0, () => K.elevator(d, { w: 1.84, h: 2.3, at: 'ROOF', col: 0xc3c9ce, frame: 0x24252b, lit: PK })); d.boxMM(-2.8, 3.2, k + 0.2, 2.8, 3.42, k + 4.9, 0xf4f1ea, 255, { bottom: true }); for (let q = 0; q < 8; q++) d.sphere(-2.2 + q * 0.63, 3.5, k + 2.4 + (q % 2) * 0.9, 0.6, 0.3, 0.7, 9, 5, N.GREENS[q % 4], F.LEAF);
    // festoon lights on posts, planters with palms and grasses round the edge
    const PX = []; for (let x = L + 2; x < R - 1; x += Math.max(4, (W - 4) / 4)) PX.push(x); for (const x of PX) for (const z of [k + 0.9, f - 0.9]) d.cyl(x, 0, z, 0.05, 3.2, 8, 0x24252b, F.METAL); for (const z of [k + 0.9, f - 0.9]) for (let x = L + 2; x < R - 2; x += 0.9) { const u = ((x - L - 2) / Math.max(4, (W - 4) / 4)) % 1; d.sphere(x, 3.1 - Math.sin(u * PI) * 0.5, z, 0.07, 0.09, 0.07, 8, 6, 0xffe2a0, F.EMIT); }
    for (const [x, z] of [[L + 1.4, k + 1.4], [R - 1.4, k + 1.4], [R - 1.4, f - 1.4]]) { FN.rbox(d, x - 0.7, 0, z - 0.7, x + 0.7, 0.7, z + 0.7, 0.06, 0xf4f1ea, F.STONE); FN.plant(d, x, 0.6, z, { kind: 2, h: 2.4, pot: 0xf4f1ea }); }
    if (H.roof === 'pool') { const x0 = L + 3, x1 = R - 3, z0 = k + 7, z1 = Math.min(f - 7, k + 21);
      for (const [a, c, e, g] of [[x0 - 0.6, z0 - 0.6, x1 + 0.6, z0], [x0 - 0.6, z1, x1 + 0.6, z1 + 0.6], [x0 - 0.6, z0, x0, z1], [x1, z0, x1 + 0.6, z1]]) d.boxMM(a, 0, c, e, 0.38, g, 0xf4f1ea, F.STONE); d.quad([x0, 0.3, z1], [x1, 0.3, z1], [x1, 0.3, z0], [x0, 0.3, z0], 0x38c8e0, F.EMIT); for (let x = x0 + 1.2; x < x1; x += 2.4) for (let z = z0 + 0.8; z < z1; z += 1.6) d.boxMM(x - 0.5, 0.302, z - 0.02, x + 0.5, 0.306, z + 0.02, 0x8fe9f4, F.EMIT); for (const [a, c, e, g] of [[x0, z0, x1, z0 + 0.06], [x0, z1 - 0.06, x1, z1]]) d.boxMM(a, 0.31, c, e, 0.35, g, 0xe9ffff, F.EMIT);
      for (let x = x0 + 1; x < x1 - 1; x += 2.6) FN.at(d, x, 0, z1 + 2.3, 0, () => { FN.rbox(d, -0.36, 0.22, -0.9, 0.36, 0.36, 0.6, 0.05, 0xffffff, F.CLOTH); d.push(new THREE.Matrix4().makeTranslation(0, 0.32, 0.55).multiply(new THREE.Matrix4().makeRotationX(-0.75))); FN.rbox(d, -0.36, -0.04, 0, 0.36, 0.08, 0.75, 0.05, 0xffffff, F.CLOTH); d.pop(); for (const s of [-1, 1]) for (const z of [-0.75, 0.45]) d.boxMM(s * 0.3 - 0.03, 0, z - 0.03, s * 0.3 + 0.03, 0.22, z + 0.03, WD, F.WOOD); FN.rbox(d, -0.24, 0.62, 0.72, 0.24, 0.76, 0.98, 0.05, PK, F.CLOTH); });
      for (let x = x0 + 2.3; x < x1 - 2; x += 5.2) { d.cyl(x, 0, z1 + 2.3, 0.04, 2.3, 8, WD, F.WOOD); d.cyl(x, 2.2, z1 + 2.3, 1.35, 0.4, 12, 0xfff4e4, F.CLOTH, 'y', 0.05); } }
    else { // two lounges, hedges between them, a big star chart of lights in the deck
      for (const z of [-D * 0.24, D * 0.24]) { N.hedge(d, -4.5, z - 0.4, Math.min(R - 1.2, 4.5), z + 0.4, 0.95, N.GREENS[1]); FN.rbox(d, -4.6, 0, z - 0.5, Math.min(R - 1.1, 4.6), 0.42, z + 0.5, 0.04, 0xf4f1ea, F.STONE); d.boxMM(-4.5, 0.05, z + 0.5, 4.5, 0.09, z + 0.53, 0xffd8a0, F.EMIT); }
      for (let q = 0; q < 40; q++) { const a = q / 40 * PI * 2, r = q % 2 ? 2.1 : 3.1; d.cyl(Math.cos(a) * r, 0.05, Math.sin(a) * r, 0.07, 0.012, 10, q % 2 ? PK : 0x7fe9ff, F.EMIT); }
      { const x = L + 5; FN.rug(d, x, 0.055, 0, 0, 6, 6, 0x35c6b4, 0xe9dcc4); FN.sofa(d, x - 2.2, 0.05, 0, PI / 2, { w: 4, col: 0x2f6f78, pillow: 0xffc23f }); FN.sofa(d, x, 0.05, 2.2, PI, { w: 3, col: 0x2f6f78, pillow: PK }); FN.table(d, x, 0.05, -0.1, 0, { round: true, w: 1.3, h: 0.4, col: 0xf4f1ea, flag: F.STONE, leg: GOLD }); }
      for (const z of [k + 6, f - 8]) FN.at(d, R - 2.2, 0.05, z, -PI / 2, () => { for (const s of [-1, 1]) for (const e of [-1, 1]) d.boxMM(s * 1.1 - 0.05, 0, e * 1.0 - 0.05, s * 1.1 + 0.05, 2.3, e * 1.0 + 0.05, 0xf4f1ea, F.WOOD); FN.rbox(d, -1.2, 2.3, -1.1, 1.2, 2.42, 1.1, 0.03, 0xf4f1ea, F.CLOTH); FN.rbox(d, -1.05, 0.2, -0.95, 1.05, 0.5, 0.95, 0.08, 0xffffff, F.CLOTH); for (const s of [-0.5, 0.5]) FN.rbox(d, s - 0.4, 0.5, -0.9, s + 0.4, 0.85, -0.62, 0.08, s < 0 ? PK : 0x35c6b4, F.CLOTH); });
      const cx = R - 5.5, cz = 0; FN.rug(d, cx, 0.055, cz, 0, 6, 6, PK, 0x2a2c36); FN.sofa(d, cx + 2.2, 0.05, cz, -PI / 2, { w: 4, col: 0xe9dcc4, pillow: PK }); FN.sofa(d, cx, 0.05, cz - 2.2, 0, { w: 3, col: 0xe9dcc4, pillow: 0x35c6b4 }); d.cyl(cx, 0.05, cz + 0.2, 0.7, 0.42, 28, 0x3a3d44, F.STONE); for (let q = 0; q < 7; q++) d.cyl(cx + Math.cos(q * 0.9) * 0.3, 0.47, cz + 0.2 + Math.sin(q * 0.9) * 0.3, 0.12, 0.35 + (q % 3) * 0.12, 8, q % 2 ? 0xffb03a : 0xff7a2a, F.EMIT, 'y', 0.01); }
    // the bar under a slatted pergola with a neon sign
    const z = f - 4; FN.rbox(d, L + 2, 0.05, z, L + 9, 1.1, z + 0.95, 0.05, 0x24303a); for (let q = 0; q < 23; q++) d.cyl(L + 2.15 + q * 0.305, 0.12, z, 0.06, 0.92, 8, q % 2 ? 0x2f8a96 : 0x2a7a86); FN.rbox(d, L + 1.85, 1.1, z - 0.15, L + 9.15, 1.18, z + 1.05, 0.03, 0xf4f0e8, F.STONE); d.boxMM(L + 2, 1.05, z - 0.12, L + 9, 1.09, z - 0.08, 0xffd8a0, F.EMIT, { bottom: true }); FN.rbox(d, L + 2, 0.05, z + 2.4, L + 9, 2.5, z + 2.9, 0.04, 0x24303a); for (let r = 0; r < 3; r++) { d.boxMM(L + 2.2, 1.02 + r * 0.48, z + 2.2, L + 8.8, 1.05 + r * 0.48, z + 2.42, GOLD, F.METAL); d.boxMM(L + 2.2, 0.99 + r * 0.48, z + 2.36, L + 8.8, 1.02 + r * 0.48, z + 2.4, 0xffb0d8, F.EMIT); for (let q = 0; q < 16; q++) d.cyl(L + 2.45 + q * 0.41, 1.05 + r * 0.48, z + 2.3, 0.05, 0.26 + ((q + r) % 3) * 0.05, 9, [0x1f5a3a, 0x8a3a14, 0xd9b45a, 0x3a7aa0][(q + r * 2) % 4], F.GLASS); }
    for (const x of [L + 1.8, L + 9.2]) for (const q of [z - 0.9, z + 3]) FN.rbox(d, x - 0.09, 0.05, q - 0.09, x + 0.09, 3.0, q + 0.09, 0.02, WD, F.WOOD); for (const q of [z - 0.9, z + 3]) FN.rbox(d, L + 1.4, 2.9, q - 0.1, L + 9.6, 3.12, q + 0.1, 0.02, WD, F.WOOD); for (let x = L + 1.6; x < L + 9.6; x += 0.42) d.boxMM(x - 0.05, 3.12, z - 1.3, x + 0.05, 3.28, z + 3.3, WD, F.WOOD, { bottom: true }); K.onWall(d, L + 5.5, z - 1.02, PI, () => K.word(d, 'SUNSET DECK', 0, 2.42, 0, 4.6, 0.4, PK, true, 2)); for (let q = 0; q < 5; q++) FN.stool(d, L + 2.8 + q * 1.4, 0.05, z - 0.75, 0.76, 0xe9dcc4, GOLD);
  }));
}
