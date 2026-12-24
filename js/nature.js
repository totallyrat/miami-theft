// Garden and shore pieces used on Cayo Negro and around the bigger properties: rocks with real facets, rounded bushes,
// agaves, hedges, garden lights, stone paths. All of them draw into a GeoBuilder and take a seed, so they never repeat.
import { F, NATURE } from './models.js';
import { rbox } from './furniture.js';
import { shade } from './archi.js';

const rn = (s) => { const q = Math.sin(s * 127.1 + 311.7) * 43758.5453; return q - Math.floor(q); };
export const GREENS = [0x3f7a34, 0x4c8a3c, 0x356b30, 0x5d9444];
// a boulder: a sphere pulled about and shaded flat, so every face catches the light differently
export function rock(b, x, y, z, rx, ry, rz, seed = 1, col = 0x6f6a62, su = 9, sv = 6) {
  const P = (i, j) => { i = (i + su) % su; const a = i / su * Math.PI * 2 + j * 0.13, e = -Math.PI / 2 + j / sv * Math.PI, k = j === 0 || j === sv ? 0.92 : 0.78 + rn(seed + i * 7.3 + j * 3.1) * 0.42; return [x + Math.cos(a) * Math.cos(e) * rx * k, y + Math.sin(e) * ry * k, z + Math.sin(a) * Math.cos(e) * rz * k]; };
  for (let j = 0; j < sv; j++) for (let i = 0; i < su; i++) { const c = shade(col, 0.82 + rn(seed + i * 3.7 + j * 9.1) * 0.34), a = P(i, j), d = P(i + 1, j), e = P(i + 1, j + 1), f = P(i, j + 1); if (j > 0) b.tri(a, e, d, c, F.STONE); if (j < sv - 1) b.tri(a, f, e, c, F.STONE); else if (j > 0) b.tri(a, f, d, c, F.STONE); }
}
export function bush(b, x, z, r = 1, seed = 1, flower = 0) {
  const n = 3 + (rn(seed) * 3 | 0), c = GREENS[(rn(seed + 4) * 4) | 0];
  for (let k = 0; k < n; k++) { const a = k * 2.4 + rn(seed + k) * 2, d = k ? r * 0.52 : 0, q = r * (0.62 + rn(seed + k * 3) * 0.28); b.sphere(x + Math.cos(a) * d, q * 0.62, z + Math.sin(a) * d, q, q * 0.85, q, NATURE.lod ? 8 : 5, NATURE.lod ? 5 : 3, shade(c, 0.86 + rn(seed + k * 5) * 0.3), F.LEAF); }
  if (flower) for (let k = 0; k < (NATURE.lod ? 9 : 3); k++) { const a = rn(seed + k * 11) * 6.28, e = 0.3 + rn(seed + k * 13) * 0.9; b.sphere(x + Math.cos(a) * Math.cos(e) * r * 1.0, r * 0.55 + Math.sin(e) * r * 0.62, z + Math.sin(a) * Math.cos(e) * r * 1.0, 0.09, 0.08, 0.09, 6, 4, flower); }
}
// a rosette of long blades (agave, bromeliad, young palm): each blade rises, bends over and points down
export function agave(b, x, z, s = 1, seed = 1, col = 0x5d8f6a, n = 11, y0 = 0) {
  for (let k = 0; k < n; k++) {
    const a = k / n * Math.PI * 2 + rn(seed) * 3, l = s * (0.8 + rn(seed + k) * 0.4), up = 0.55 + rn(seed + k * 2) * 0.6, c = Math.cos(a), q = Math.sin(a), w = s * 0.1, col2 = shade(col, 0.82 + rn(seed + k * 4) * 0.36);
    const at = (d, h, o) => [x + c * d * l - q * o, y0 + h * l, z + q * d * l + c * o], p = [[0.02, 0.04, w * 0.8], [0.42, up * 0.85, w], [0.86, up * 0.92, w * 0.62], [1.12, up * 0.6, 0.004]];
    for (let i = 0; i < 3; i++) { const [d0, h0, w0] = p[i], [d1, h1, w1] = p[i + 1], A = at(d0, h0, -w0), B = at(d0, h0, w0), C = at(d1, h1, w1), D = at(d1, h1, -w1); b.quad(A, B, C, D, col2, F.LEAF); b.quad(D, C, B, A, shade(col2, 0.8), F.LEAF); }
  }
}
export const hedge = (b, x0, z0, x1, z1, h = 1.2, col = 0x3f7434) => { rbox(b, x0, 0, z0, x1, h, z1, 0.14, col, F.LEAF); };
// a low garden light: a bronze post with a glowing collar
export const gardenLight = (b, x, z, h = 0.75, c = 0xffdca0) => { b.cyl(x, 0, z, 0.05, h, 8, 0x2a2622, F.METAL); b.cyl(x, h - 0.2, z, 0.075, 0.12, 10, c, F.EMIT); b.cyl(x, h - 0.08, z, 0.13, 0.05, 10, 0x2a2622, F.METAL); };
// a taller lantern on a tapered post
export const lantern = (b, x, z, h = 3.4, c = 0xffe2b0) => { b.cyl(x, 0, z, 0.16, 0.18, 10, 0x2a2622, F.STONE); b.cyl(x, 0.18, z, 0.07, h - 0.2, 10, 0x2a2622, F.METAL, 'y', 0.045); rbox(b, x - 0.17, h, z - 0.17, x + 0.17, h + 0.42, z + 0.17, 0.04, c, F.EMIT); b.taper(x, h + 0.42, z, 0.5, 0.5, 0.22, 0.08, 0.08, 0x2a2622, F.METAL); b.boxMM(x - 0.2, h - 0.05, z - 0.2, x + 0.2, h, z + 0.2, 0x2a2622, F.METAL); };
// stepping stones / big slabs with grass joints along a line
export function slabs(b, x0, z0, x1, z1, w = 3, y = 0.03, col = 0xd6cdba, seed = 3, step = 1.6) {
  const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / step)), dx = (x1 - x0) / L, dz = (z1 - z0) / L;
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const m = (i + 0.5) * L / n, cut = (rn(seed + i) - 0.5) * w * 0.3, a = s < 0 ? -w / 2 : cut + 0.05, e = s < 0 ? cut - 0.05 : w / 2, hl = L / n / 2 - 0.05, c = shade(col, 0.9 + rn(seed + i * 5 + s) * 0.16), p = (u, v) => [x0 + dx * u - dz * v, y, z0 + dz * u + dx * v], q = [p(m - hl, a), p(m + hl, a), p(m + hl, e), p(m - hl, e)], up = (q[1][2] - q[0][2]) * (q[2][0] - q[0][0]) - (q[1][0] - q[0][0]) * (q[2][2] - q[0][2]); b.quad(...(up > 0 ? q : q.reverse()), c, F.STONE); }
}
// a wall-sized climber: leaves in clumps over a flat face (call inside K.onWall)
export function climber(b, w, h, seed = 1, flower = 0) { for (let k = 0; k < w * h * 1.3; k++) { const x = (rn(seed + k) - 0.5) * w, y = rn(seed + k * 3.3) * h; if (rn(seed + k * 7) < y / h * 0.55) continue; b.sphere(x, y, 0.05, 0.42, 0.36, 0.2, 7, 4, shade(GREENS[k % 4], 0.85 + rn(seed + k * 9) * 0.3), F.LEAF); if (flower && k % 3 === 0) b.sphere(x + 0.1, y + 0.1, 0.24, 0.1, 0.1, 0.06, 6, 4, flower); } }
