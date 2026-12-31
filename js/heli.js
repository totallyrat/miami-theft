// The Halcyon AH-4, built like the boats: one smooth shell from the nose to the tail boom with the windows cut out of it,
// a cabin you can see into, a cowling with the turbines, a shrouded tail fan, bent-tube skids. Paint = the body.
// The main rotor and the tail fan are their own models (they spin: vehicles.js), plus a blur disc for when they're up
// to speed. Nose = +z; the skids stand on y 0; the seats are where VEH.halcyon.seat and the passengers expect them.
import * as THREE from './three.js';
import { F, KIT } from './models.js';
import { patch, rbox, pipe, text, T, RX, RY } from './cars.js';
import { loft } from './craft.js';
import { U } from './render.js';

const M = F.METAL, E = F.EMIT, PI = Math.PI, WHITE = 0xffffff, DK = 0x191b20, TRIM = 0x24272d, SS = 0xc8ced4, GL = 0x7fa6b8, LEATHER = 0xc9b49a, CARPET = 0x3a3634, LINER = 0xe6dfd2;
export const ROTOR = [0, 3.0, -0.35], FAN = [0, 2.0, -6.5]; // where they turn
// the shell: [z, half width, bottom, top, roundness]
const KEYS = [[-6.15, 0.12, 1.82, 2.16, 1], [-5.0, 0.17, 1.62, 2.1, 0.96], [-4.0, 0.25, 1.36, 2.06, 0.92], [-3.2, 0.38, 1.08, 2.08, 0.88], [-2.5, 0.6, 0.8, 2.12, 0.82], [-1.8, 0.86, 0.56, 2.16, 0.78], [-1.0, 1.0, 0.47, 2.2, 0.76], [0, 1.05, 0.44, 2.22, 0.75], [0.9, 1.05, 0.44, 2.18, 0.76], [1.6, 0.99, 0.46, 2.03, 0.8], [2.2, 0.84, 0.51, 1.74, 0.86], [2.7, 0.61, 0.6, 1.4, 0.93], [3.0, 0.38, 0.7, 1.16, 1], [3.17, 0.05, 0.86, 0.95, 1]];
function at(z) { // smooth through the keys
  let i = 0; while (i < KEYS.length - 2 && z > KEYS[i + 1][0]) i++;
  const a = KEYS[Math.max(0, i - 1)], b = KEYS[i], c = KEYS[i + 1], d = KEYS[Math.min(KEYS.length - 1, i + 2)], u = Math.min(1, Math.max(0, (z - b[0]) / (c[0] - b[0])));
  return [1, 2, 3, 4].map((k) => { const m0 = (c[k] - a[k]) / (c[0] - a[0]) * (c[0] - b[0]), m1 = (d[k] - b[k]) / (d[0] - b[0]) * (c[0] - b[0]), u2 = u * u, u3 = u2 * u; return b[k] * (2 * u3 - 3 * u2 + 1) + m0 * (u3 - 2 * u2 + u) + c[k] * (3 * u2 - 2 * u3) + m1 * (u3 - u2); });
}
const pw = (v, e) => Math.sign(v) * Math.pow(Math.abs(v), e);
// a point on the skin: deg 0 = the right-hand side at mid height (+x), 90 = the roof, -90 = the belly
export function skin(z, deg, k = 1) { const [w, y0, y1, e] = at(z), a = deg * PI / 180, m = (y0 + y1) / 2; return [w * pw(Math.cos(a), e) * k, m + (y1 - y0) / 2 * pw(Math.sin(a), e) * k, z]; }
const N = 40, DEG = 360 / N; // 9 degrees a step: the windows start and stop on those lines
const WINDOWS = [[0.36, 1.44, 9, 63], [-1.06, 0.2, 9, 63]], SCREEN = [1.6, 2.86], CHIN = [1.95, 2.6];
const side = (d) => { d = ((d + 90) % 360 + 360) % 360 - 90; return d > 90 ? 180 - d : d; }; // both sides alike: -90 .. 90
const glassAt = (z, d) => (z > SCREEN[0] && z < SCREEN[1] && d > 9 - (z > 2.5 ? 9 : 0)) || (z > CHIN[0] && z < CHIN[1] && d > -63 && d < -27) || (z > 0.72 && z < 1.38 && d > 72 && d < 86) || WINDOWS.some(([a, b, p, q]) => z > a && z < b && d > p && d < q);

function shell(b, livery) {
  const zs = new Set(); for (let z = -6.15; z <= 3.171; z += z > -1.2 ? 0.16 : 0.3) zs.add(+z.toFixed(3)); for (const w of [...WINDOWS.flatMap((w) => [w[0], w[1]]), ...SCREEN, ...CHIN, 0.72, 1.38, -1.8, 3.05, 3.17]) zs.add(w);
  const Z = [...zs].sort((a, c) => a - c).filter((z, i, A) => !i || z - A[i - 1] > 0.02 || WINDOWS.flat().includes(z) || SCREEN.includes(z)), R = (k, L) => L.map((z) => Array.from({ length: N + 1 }, (_, j) => skin(z, j * DEG, k)));
  const zm = (L, i) => (L[i] + L[i + 1]) / 2, dm = (j) => side((j + 0.5) * DEG);
  patch(R(1, Z), (i, j) => { const z = zm(Z, i), d = dm(j); if (glassAt(z, d)) return [b, GL, F.GLASS]; return livery(b, z, d); }, false, true);
  // the lining: the same shape a little smaller, seen from the inside
  const I = Z.filter((z) => z > -1.2 && z < 2.95); patch(R(0.955, I), (i, j) => { const z = zm(I, i), d = dm(j); return glassAt(z, d) ? null : [b, d < -9 ? CARPET : d < 9 ? 0x6a5a4a : LINER, F.CLOTH]; }, true, true);
  // rubber round the windows, the seams of the doors
  const line = (p, r, c, f = 255) => pipe(b, p, r, 6, c, f), k = 1.004, seg = (z0, z1, d0, d1, s) => { const out = [], n = 9; for (let i = 0; i <= n; i++) out.push(skin(z0 + (z1 - z0) * i / n, s > 0 ? d0 + (d1 - d0) * i / n : 180 - d0 - (d1 - d0) * i / n, k)); return out; };
  for (const s of [1, -1]) {
    for (const [z0, z1, p, q] of WINDOWS) { line(seg(z0, z1, p, p, s), 0.017, DK, F.RUBBER); line(seg(z0, z1, q, q, s), 0.017, DK, F.RUBBER); line(seg(z0, z0, p, q, s), 0.017, DK, F.RUBBER); line(seg(z1, z1, p, q, s), 0.017, DK, F.RUBBER); line(seg(z0 - 0.06, z1 + 0.06, -36, -36, s), 0.007, TRIM); line(seg(z0 - 0.06, z0 - 0.06, -36, 68, s), 0.007, TRIM); line(seg(z1 + 0.06, z1 + 0.06, -36, 68, s), 0.007, TRIM); { const [x, y] = skin(z0 + 0.16, s > 0 ? -4 : 184, 1.012); rbox(b, x - 0.02, y - 0.02, z0 + 0.08, x + 0.02, y + 0.02, z0 + 0.26, 0.012, SS, M); } }
    line(seg(SCREEN[0], SCREEN[0], 9, 90, s), 0.02, DK, F.RUBBER); line(seg(SCREEN[0], 2.5, 9, 9, s), 0.018, DK, F.RUBBER); line(seg(CHIN[0], CHIN[1], -27, -27, s), 0.013, DK, F.RUBBER); line(seg(CHIN[0], CHIN[1], -63, -63, s), 0.013, DK, F.RUBBER); line(seg(CHIN[0], CHIN[0], -63, -27, s), 0.013, DK, F.RUBBER); line(seg(CHIN[1], CHIN[1], -63, -27, s), 0.013, DK, F.RUBBER);
    { const p = skin(2.62, s > 0 ? 34 : 146, 1.03), q = skin(1.98, s > 0 ? 58 : 122, 1.02); pipe(b, [p, q], 0.012, 6, DK, M); } // a wiper each
  }
  line(seg(SCREEN[0], SCREEN[1], 90, 90, 1), 0.026, DK, F.RUBBER);
}
const seat = (b, x, z, c = LEATHER) => { rbox(b, x - 0.25, 0.92, z - 0.24, x + 0.25, 1.13, z + 0.28, 0.06, c, F.CLOTH); b.push(T(x, 1.08, z - 0.22).multiply(RX(-0.14))); rbox(b, -0.24, 0, -0.07, 0.24, 0.62, 0.06, 0.06, c, F.CLOTH); rbox(b, -0.14, 0.66, -0.06, 0.14, 0.86, 0.04, 0.05, c, F.CLOTH); b.pop(); for (const s of [-0.1, 0.1]) b.boxMM(x + s - 0.02, 1.14, z - 0.13, x + s + 0.02, 1.66, z - 0.115, DK, F.CLOTH); };
function cabin(b) {
  b.boxMM(-0.88, 0.8, -1.2, 0.88, 0.88, 2.1, CARPET, F.CARPET); { const c = [0, 1.33, -1.18]; for (let j = 0; j < N; j++) b.tri(c, skin(-1.18, j * DEG, 0.965), skin(-1.18, (j + 1) * DEG, 0.965), LINER, F.CLOTH); }
  for (const x of [0.45, -0.45]) seat(b, x, 0.66); rbox(b, -0.86, 0.9, -0.78, 0.86, 1.12, -0.24, 0.06, LEATHER, F.CLOTH); rbox(b, -0.86, 1.1, -0.98, 0.86, 1.78, -0.8, 0.07, LEATHER, F.CLOTH); for (const x of [-0.29, 0.29]) b.boxMM(x - 0.008, 1.0, -0.86, x + 0.008, 1.76, -0.22, 0x8a765e, F.CLOTH);
  // the panel: a hood, three screens, the engine strip; the console between the seats
  rbox(b, -0.7, 1.0, 1.58, 0.7, 1.4, 1.82, 0.06, DK); rbox(b, -0.76, 1.4, 1.46, 0.76, 1.46, 1.9, 0.03, DK); rbox(b, -0.16, 0.86, 0.95, 0.16, 1.14, 1.62, 0.04, DK); for (const x of [-0.45, 0, 0.45]) { b.boxMM(x - 0.17, 1.12, 1.566, x + 0.17, 1.36, 1.578, 0x0a1c26, 255); b.boxMM(x - 0.15, 1.14, 1.56, x + 0.15, x ? 1.23 : 1.34, 1.566, x ? 0x8a5a2a : 0x1f6f8a, E); if (x) { b.boxMM(x - 0.15, 1.23, 1.56, x + 0.15, 1.34, 1.566, 0x2f8fd0, E); b.boxMM(x - 0.06, 1.228, 1.556, x + 0.06, 1.236, 1.56, 0xffd040, E); } }
  for (let i = 0; i < 9; i++) b.boxMM(-0.12 + (i % 3) * 0.09, 1.14, 1.05 + Math.floor(i / 3) * 0.12, -0.07 + (i % 3) * 0.09, 1.15, 1.1 + Math.floor(i / 3) * 0.12, [0x3dff8b, 0xffb040, 0xe8e2d2][i % 3], E);
  for (const x of [0.45, -0.45]) { pipe(b, [[x, 0.88, 1.28], [x, 1.08, 1.22], [x, 1.3, 1.1]], 0.016, 7, DK, M); rbox(b, x - 0.03, 1.28, 1.05, x + 0.03, 1.4, 1.12, 0.02, DK); pipe(b, [[x + 0.3, 0.92, 0.5], [x + 0.3, 1.06, 0.86]], 0.018, 7, DK, M); for (const q of [-0.1, 0.1]) rbox(b, x + q - 0.05, 0.92, 1.5, x + q + 0.05, 1.06, 1.53, 0.01, SS, M); }
  b.boxMM(-0.3, 2.02, -0.6, 0.3, 2.04, 0.4, 0xfff0d4, E, { bottom: true });
}
// the turbines under their cowling, the mast
function cowling(b, col, flag) {
  loft(b, [[-3.3, 0.1, 1.98, 2.1], [-2.9, 0.26, 1.94, 2.3], [-2.2, 0.44, 1.98, 2.52], [-1.3, 0.56, 2.02, 2.66], [-0.4, 0.58, 2.05, 2.7], [0.35, 0.5, 2.06, 2.62], [0.85, 0.34, 2.05, 2.42], [1.15, 0.1, 2.06, 2.16]], col, flag, 0.84, 24);
  for (const s of [1, -1]) {
    // the intake: a dark mouth with a bright lip; the grille; the exhaust, turned up and out
    b.push(T(s * 0.44, 2.4, 0.5).multiply(RY(s * 0.62))); for (let k = 0; k < 14; k++) { const a = k / 14 * PI * 2, e = (k + 1) / 14 * PI * 2, P = (r, y, z) => [Math.cos(a) * r, Math.sin(a) * y, z], Q = (r, y, z) => [Math.cos(e) * r, Math.sin(e) * y, z]; b.tri([0, 0, 0.09], P(0.15, 0.1, 0.1), Q(0.15, 0.1, 0.1), 0x08090b); b.quad(P(0.15, 0.1, 0.1), P(0.18, 0.13, 0.08), Q(0.18, 0.13, 0.08), Q(0.15, 0.1, 0.1), SS, M); } b.pop();
    for (let k = 0; k < 6; k++) { const z = -0.95 - k * 0.11; b.push(T(s * 0.555, 2.36, z).multiply(RY(s * 0.35))); b.boxMM(-0.012, -0.12, -0.035, 0.012, 0.12, 0.035, DK, M); b.pop(); }
    pipe(b, [[s * 0.3, 2.42, -1.75], [s * 0.42, 2.52, -2.15], [s * 0.52, 2.62, -2.5]], 0.125, 16, 0x8a7a6a, M); { const c = [s * 0.525, 2.625, -2.515]; b.push(T(...c).multiply(RY(s * -0.28)).multiply(RX(0.27))); b.cyl(0, 0, -0.01, 0.105, 0.012, 16, 0x0a0a0c, 255, 'z'); b.pop(); }
  }
  loft(b, [[-0.75, 0.05, 2.64, 2.72], [-0.6, 0.15, 2.62, 2.8], [-0.35, 0.18, 2.62, 2.84], [-0.05, 0.13, 2.62, 2.78], [0.12, 0.04, 2.62, 2.68]], col, flag, 0.9, 16); b.cyl(0, 2.8, -0.35, 0.085, 0.2, 16, SS, M);
}
// the tail: stabiliser with end plates, the fan in its ring, the fin above it
function tail(b, col, flag) {
  const slab = (P, Q, t, u, f = flag) => { // an aerofoil between two chords: P, Q = [x, y, zLead, zTrail]
    const ring = ([x, y, z0, z1], h) => { const c = z0 - z1, v = Math.abs(P[0] - Q[0]) > Math.abs(P[1] - Q[1]); return [[z0, 0], [z0 - c * 0.12, h], [z0 - c * 0.4, h * 1.15], [z1, 0.004], [z1, -0.004], [z0 - c * 0.4, -h * 1.15], [z0 - c * 0.12, -h], [z0, 0]].map(([z, q]) => (v ? [x, y + q, z] : [x + q, y, z])); };
    const A = ring(P, t), B = ring(Q, u), up = Math.abs(P[0] - Q[0]) > Math.abs(P[1] - Q[1]); for (let i = 0; i < 7; i++) { const fwd = up ? Q[0] > P[0] : Q[1] < P[1]; if (fwd) b.quad(A[i], B[i], B[i + 1], A[i + 1], col, f); else b.quad(B[i], A[i], A[i + 1], B[i + 1], col, f); }
    for (let i = 1; i < 6; i++) { b.tri(B[0], B[i], B[i + 1], col, f); b.tri(B[0], B[i + 1], B[i], col, f); }
  };
  for (const s of [1, -1]) { slab([s * 0.1, 1.86, -4.75, -5.35], [s * 1.18, 1.86, -4.9, -5.35], 0.045, 0.03); slab([s * 1.18, 1.86, -4.82, -5.42], [s * 1.18, 2.28, -5.12, -5.5], 0.022, 0.012); slab([s * 1.18, 1.86, -4.82, -5.42], [s * 1.18, 1.6, -5.02, -5.42], 0.022, 0.012); b.sphere(s * 1.22, 1.88, -5.0, 0.035, 0.035, 0.06, 8, 6, s > 0 ? 0xff2424 : 0x24ff50, E); }
  const [, cy, cz] = FAN, ro = 0.66, ri = 0.53, t = 0.15, n = 32; // the ring
  for (let k = 0; k < n; k++) { const a = k / n * PI * 2, e = (k + 1) / n * PI * 2, P = (r, q, x) => [x, cy + Math.sin(q) * r, cz + Math.cos(q) * r]; b.quad(P(ro, a, -t * 0.6), P(ro, e, -t * 0.6), P(ro, e, t * 0.6), P(ro, a, t * 0.6), col, flag); b.quad(P(ro, a, t * 0.6), P(ro, e, t * 0.6), P(ri + 0.03, e, t), P(ri + 0.03, a, t), col, flag); b.quad(P(ro, e, -t * 0.6), P(ro, a, -t * 0.6), P(ri + 0.03, a, -t), P(ri + 0.03, e, -t), col, flag); b.quad(P(ri + 0.03, a, t), P(ri + 0.03, e, t), P(ri, e, t * 0.8), P(ri, a, t * 0.8), SS, M); b.quad(P(ri + 0.03, e, -t), P(ri + 0.03, a, -t), P(ri, a, -t * 0.8), P(ri, e, -t * 0.8), SS, M); b.quad(P(ri, e, -t * 0.8), P(ri, a, -t * 0.8), P(ri, a, t * 0.8), P(ri, e, t * 0.8), DK); }
  for (const a of [0.5, 0.5 + PI * 2 / 3, 0.5 + PI * 4 / 3]) pipe(b, [[-0.09, cy + Math.sin(a) * 0.1, cz + Math.cos(a) * 0.1], [-0.09, cy + Math.sin(a) * ri, cz + Math.cos(a) * ri]], 0.022, 6, TRIM, M); b.cyl(-0.12, cy, cz, 0.11, 0.1, 16, TRIM, M, 'x');
  slab([0, cy + ro - 0.08, cz + 0.42, cz - 0.4], [0, 3.36, cz - 0.42, cz - 0.86], 0.075, 0.035); slab([0, cy - ro + 0.08, cz + 0.22, cz - 0.34], [0, 1.06, cz - 0.18, cz - 0.42], 0.05, 0.03); b.sphere(0, 3.4, cz - 0.66, 0.05, 0.05, 0.08, 10, 8, 0xff3030, E); pipe(b, [[0, 1.06, cz - 0.16], [0, 0.98, cz - 0.28], [0, 1.02, cz - 0.46]], 0.02, 7, TRIM, M);
}
function skids(b) {
  for (const s of [1, -1]) {
    pipe(b, [[s * 1.16, 0.045, -1.75], [s * 1.16, 0.045, -1.2], [s * 1.16, 0.045, 1.5], [s * 1.16, 0.075, 1.85], [s * 1.15, 0.2, 2.12], [s * 1.13, 0.36, 2.24]], 0.045, 10, TRIM, M); b.boxMM(s * 1.16 - 0.03, 0, -1.6, s * 1.16 + 0.03, 0.02, 1.5, DK, F.RUBBER, { bottom: true });
    b.boxMM(Math.min(s * 1.1, s * 1.34), 0.09, 0.45, Math.max(s * 1.1, s * 1.34), 0.115, 1.2, DK, F.RUBBER, { bottom: true });
  }
  for (const z of [-0.95, 1.05]) pipe(b, [[-1.16, 0.06, z], [-1.12, 0.2, z], [-0.98, 0.38, z], [-0.7, 0.47, z], [0, 0.49, z], [0.7, 0.47, z], [0.98, 0.38, z], [1.12, 0.2, z], [1.16, 0.06, z]], 0.038, 10, TRIM, M);
}
KIT.build.exheli = (b) => {
  // one colour of paint, a dark belly, a bright line along the side that runs out to the tail
  shell(b, (g, z, d) => (d < -45 ? [g, TRIM, 255] : d > -18 && d < -9 ? [g, 0xdcc48a, M] : [g, WHITE, F.PAINT])); cabin(b); cowling(b, WHITE, F.PAINT); tail(b, WHITE, F.PAINT); skids(b);
  for (const s of [1, -1]) for (const [t, z, y, k, h] of [['HALCYON', -3.15, 1.72, 0.03, 0.24], ['N84HC', -4.25, 1.8, 0.024, 0.11]]) { b.push(T(s * (at(z)[0] + 0.012), y, z).multiply(RY(s * (PI / 2 + h)))); text(b, t, 0, 0, 0, k, 0xf2ead6, 255); b.pop(); }
  // aerials, the pitot tubes, the landing light in its fairing, a beacon under the belly
  b.boxMM(-0.012, 2.1, -3.0, 0.012, 2.34, -2.86, WHITE, 255); pipe(b, [[0, 0.46, -0.4], [0, 0.3, -0.62]], 0.012, 6, DK, M); for (const s of [1, -1]) pipe(b, [skin(2.95, s > 0 ? -20 : 200), [s * 0.42, 0.72, 3.02], [s * 0.42, 0.72, 3.3]], 0.011, 6, SS, M); loft(b, [[1.7, 0.03, 0.44, 0.5], [1.85, 0.12, 0.36, 0.52], [2.05, 0.13, 0.36, 0.54], [2.12, 0.11, 0.38, 0.54]], TRIM, 255, 1, 14); b.cyl(0, 0.46, 2.115, 0.085, 0.014, 18, 0xfff4d8, E, 'z'); b.sphere(0, 0.43, 0.1, 0.06, 0.045, 0.06, 10, 6, 0xff3030, E);
};
// four blades on a bare hub; the tips swept, painted
const rotor = (b, blades) => {
  b.cyl(0, -0.07, 0, 0.17, 0.12, 18, TRIM, M); b.cyl(0, 0.05, 0, 0.11, 0.07, 18, SS, M, 'y', 0.05); b.cyl(0, -0.22, 0, 0.13, 0.04, 18, SS, M);
  for (let k = 0; k < 4; k++) {
    b.push(RY(k * PI / 2)); b.boxMM(0.12, -0.04, -0.06, 0.62, 0.03, 0.06, SS, M, { bottom: true }); b.boxMM(0.5, -0.05, -0.1, 0.85, 0.04, 0.1, TRIM, M, { bottom: true }); pipe(b, [[0.12, -0.2, 0.1], [0.34, -0.02, 0.13]], 0.012, 6, SS, M); if (!blades) { b.pop(); continue; }
    const S = [[0.8, 0.06, 0.1, 0.02], [1.2, 0.09, 0.2, 0.024], [2.6, 0.09, 0.2, 0.02], [4.0, 0.09, 0.2, 0.014], [4.3, 0.06, 0.2, 0.011], [4.5, -0.05, 0.17, 0.007]]; // [r, leading, trailing, thickness]
    for (let i = 0; i < S.length - 1; i++) { const [r0, l0, t0, h0] = S[i], [r1, l1, t1, h1] = S[i + 1], y0 = r0 * r0 * 0.004, y1 = r1 * r1 * 0.004, c = i >= 3 ? 0xf2c230 : 0x2a2c31; b.quad([r0, y0 + h0, t0], [r1, y1 + h1, t1], [r1, y1 + h1, -l1], [r0, y0 + h0, -l0], c); b.quad([r0, y0 - h0, -l0], [r1, y1 - h1, -l1], [r1, y1 - h1, t1], [r0, y0 - h0, t0], c === 0xf2c230 ? c : 0x3a3c42); b.quad([r0, y0 - h0, t0], [r1, y1 - h1, t1], [r1, y1 + h1, t1], [r0, y0 + h0, t0], c); b.quad([r1, y1 - h1, -l1], [r0, y0 - h0, -l0], [r0, y0 + h0, -l0], [r1, y1 + h1, -l1], SS, M); }
    b.pop();
  }
};
KIT.build.mainrotor = (b) => rotor(b, true); KIT.build.rotorhub = (b) => rotor(b, false); // (the hub alone goes with the blur)
KIT.build.tailfan = (b) => { // turns round the x axis
  b.cyl(-0.05, 0, 0, 0.13, 0.1, 18, SS, M, 'x'); for (let k = 0; k < 10; k++) { b.push(RX(k / 10 * PI * 2)); b.quad([-0.045, 0.12, -0.035], [0.045, 0.12, 0.035], [0.02, 0.51, 0.05], [-0.02, 0.51, -0.05], 0x3a3c42); b.quad([0.045, 0.12, 0.035], [-0.045, 0.12, -0.035], [-0.02, 0.51, -0.05], [0.02, 0.51, 0.05], 0x4a4d54); b.pop(); }
};
// the blur of a turning rotor: four blades smeared along their way round over a faint disc, thinner towards the tips,
// where the painted ends leave a breath of yellow. It is lit like everything else: next to nothing at night. (It was a
// picture of 256 dots with a bright ring round it: a thick orange hoop in the dark.) axis 'y' main, 'x' tail
let MATS = null;
export function blurDisc(axis) {
  if (!MATS) MATS = new THREE.ShaderMaterial({
    uniforms: { uNight: U.uNight, uIndoor: U.uIndoor, uFogNear: U.uFogNear, uFogFar: U.uFogFar }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      varying vec2 vQ; varying float vF; uniform float uFogNear; uniform float uFogFar;
      void main() {
        vQ = uv * 2.0 - 1.0; vec4 p = vec4(position, 1.0);
        #ifdef USE_INSTANCING
          p = instanceMatrix * p;
        #endif
        p = modelViewMatrix * p; vF = smoothstep(uFogNear, uFogFar, -p.z); gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: /* glsl */`
      varying vec2 vQ; varying float vF; uniform float uNight; uniform float uIndoor;
      void main() {
        float r = length(vQ), c = 0.5 + 0.5 * cos(atan(vQ.y, vQ.x) * 4.0), c2 = c * c, blade = mix(c2 * c2 * c2, c2, 0.22);
        float a = mix(0.82, 0.5, smoothstep(0.12, 1.0, r)) * blade + 0.05; // (the blades are as wide as at the hub, but their way round is longer)
        float tip = smoothstep(0.86, 0.95, r) * (1.0 - smoothstep(0.965, 1.0, r)), lit = mix(1.0, 0.16, max(uNight, uIndoor * 0.5));
        a *= smoothstep(0.03, 0.1, r) * (1.0 - smoothstep(0.96, 1.0, r)) * (1.0 - vF);
        gl_FragColor = vec4(mix(vec3(0.035, 0.037, 0.043), vec3(0.6, 0.36, 0.05), tip * 0.7) * lit, a);
        #include <colorspace_fragment>
      }` });
  const g = new THREE.CircleGeometry(axis === 'y' ? 4.5 : 0.52, 48); if (axis === 'y') g.rotateX(-PI / 2); else g.rotateY(PI / 2); return [g, MATS];
}
