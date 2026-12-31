// The Sky Emperor, as a model: one shell from the nose to the tail boom with the windows cut out of it, a lining you see
// from inside, four rotors in pods on the wing tips that tilt, a ramp under the tail, three gun turrets, and the rooms:
// the bay for a car, the ops cabin with the Master Terminal and the gunners' seats, the cockpit. Nose = +z, + x is the
// left side, y 0 is the ground under its wheels. What it does is in emperor.js, how it flies in vtol.js.
import * as THREE from './three.js';
import { F, KIT, vehicleGeo } from './models.js';
import { patch, rbox, pipe, text, T, RX, RY, RZ } from './cars.js';
import { loft } from './craft.js';
import { DECKS } from './decks.js';
import { G } from './game.js';
import { MAT } from './render.js';

const M = F.METAL, E = F.EMIT, CL = F.CLOTH, PI = Math.PI, BT = { bottom: true };
const WHITE = 0xffffff, DK = 0x15171c, TRIM = 0x24272e, STEEL = 0x8a919b, SS = 0xc8ced4, GL = 0x6f97ad, GOLD = 0xd9b45c, LINER = 0xb3a794, LINER2 = 0x666d7a, PANEL = 0x2b2e36, FLOOR = 0x3b3f47, CARPET = 0x2a2733, LEATHER = 0x8a5a3a, CYAN = 0x35d6ff, AMBER = 0xffb040, GREEN = 0x3dff8b, RED = 0xff3a3a;

export const FY = 1.2, HINGE = [FY, -8.2], RAMP = 4.15;                          // the floor, the ramp's hinge, its length
export const SHUT = 0.555, DOWN = -0.285;                                          // the ramp's two angles
export const PODS = [[7.7, 4.42, -4.6], [-7.7, 4.42, -4.6], [6.7, 4.12, 5.2], [-6.7, 4.12, 5.2]]; // where the rotors sit and tilt
export const PROP = 1.62, REACH = 3.45;                                           // the hub in front of that point; a blade
// the turrets: where they sit, how far they turn (null: all the way round), how low and how high they look
export const TURRETS = [
  { key: 'nose', name: 'Nose', at: [0, 0.6, 9.7], yaw: 1.9, lo: -1.1, hi: 0.35, up: -1 },
  { key: 'top', name: 'Top', at: [0, 4.6, 0.2], yaw: null, lo: -0.12, hi: 1.35, up: 1 },
  { key: 'belly', name: 'Belly', at: [0, 0.66, 1.9], yaw: null, lo: -1.45, hi: 0.1, up: -1 },
];
export const BAY = [0, FY + 0.03, -3.6];                                          // where the car stands

// ---------------------------------------------------------------- the shell: [z, half width, bottom, top, roundness]
const KEYS = [[-13.4, 0.42, 3.62, 4.02, 0.9], [-12.4, 0.95, 3.35, 4.1, 0.75], [-11.6, 1.5, 3.0, 4.16, 0.6], [-10.2, 2.02, 2.16, 4.22, 0.46], [-8.8, 2.36, 1.24, 4.26, 0.4], [-8.2, 2.44, 0.84, 4.27, 0.4], [-6.5, 2.5, 0.7, 4.28, 0.4], [-2, 2.5, 0.7, 4.28, 0.4], [3, 2.5, 0.7, 4.28, 0.4], [6.6, 2.48, 0.7, 4.26, 0.42], [8.2, 2.34, 0.74, 4.12, 0.5], [9.6, 2.0, 0.84, 3.62, 0.64], [10.8, 1.45, 1.0, 2.92, 0.8], [11.8, 0.82, 1.22, 2.3, 0.95], [12.5, 0.12, 1.6, 1.86, 1]];
export function at(z) {
  let i = 0; while (i < KEYS.length - 2 && z > KEYS[i + 1][0]) i++;
  const a = KEYS[Math.max(0, i - 1)], b = KEYS[i], c = KEYS[i + 1], d = KEYS[Math.min(KEYS.length - 1, i + 2)], u = Math.min(1, Math.max(0, (z - b[0]) / (c[0] - b[0]))), u2 = u * u, u3 = u2 * u;
  return [1, 2, 3, 4].map((k) => { const m0 = (c[k] - a[k]) / (c[0] - a[0] || 1) * (c[0] - b[0]), m1 = (d[k] - b[k]) / (d[0] - b[0] || 1) * (c[0] - b[0]); return b[k] * (2 * u3 - 3 * u2 + 1) + m0 * (u3 - 2 * u2 + u) + c[k] * (3 * u2 - 2 * u3) + m1 * (u3 - u2); });
}
// half of a section, belly to roof: 3 steps along the bottom, 4 round the corner, 8 up the side, 4 round, 3 to the middle
const HALF = 22, FULL = HALF * 2;
export function ring(z, k = 1) {
  const [w0, y0, y1, rr] = at(z), m = (y0 + y1) / 2, w = w0 * k, h = (y1 - y0) / 2 * k, r = rr * Math.min(w, h) * 1.0, H = [];
  for (let i = 0; i < 3; i++) H.push([(w - r) * i / 3, m - h]);
  for (let i = 0; i <= 4; i++) { const a = -PI / 2 + i / 4 * PI / 2; H.push([w - r + Math.cos(a) * r, m - h + r + Math.sin(a) * r]); }
  for (let i = 1; i < 8; i++) H.push([w, m - h + r + (2 * h - 2 * r) * i / 8]);
  for (let i = 0; i <= 4; i++) { const a = i / 4 * PI / 2; H.push([w - r + Math.cos(a) * r, m + h - r + Math.sin(a) * r]); }
  for (let i = 1; i <= 3; i++) H.push([(w - r) * (1 - i / 3), m + h]);
  const out = H.map(([x, y]) => [x, y, z]); for (let i = HALF - 1; i >= 0; i--) out.push([-H[i][0], H[i][1], z]);
  return out;
}
const half = (j) => (j < HALF ? j : FULL - 2 - j);            // both sides alike: 0 belly .. 21 roof
// windows: [z0, z1, first step, last step]
const WINS = [[7.35, 8.25, 11, 14], [1.75, 2.55, 11, 13], [3.35, 4.15, 11, 13], [4.95, 5.75, 11, 13], [-1.9, -1.2, 12, 13], [-4.2, -3.5, 12, 13], [-6.5, -5.8, 12, 13]];
const SCREEN = [8.55, 11.35], CHIN = [9.95, 10.95];
const glassAt = (z, h) => (z > SCREEN[0] && z < SCREEN[1] && h >= (z > 10.2 ? 10 : 11)) || (z > CHIN[0] && z < CHIN[1] && h >= 4 && h <= 6) || WINS.some(([a, b, p, q]) => z > a && z < b && h >= p && h <= q);
const OPEN = (z, h) => z < -8.2 && z > -11.75 && h < 7;       // the hole under the tail that the ramp fills

const MUST = [-11.75, -8.2, 12.5, ...SCREEN, ...CHIN, 10.2, ...WINS.flatMap((w) => [w[0], w[1]])];
function stations(lo, hi) { // where the rings go: every so often, and exactly at the edge of every window
  const s = new Set(MUST); for (let z = -13.4; z < 12.5; z += z > 7 ? 0.3 : 0.6) if (!MUST.some((m) => Math.abs(m - z) < 0.14)) s.add(+z.toFixed(2));
  return [...s].filter((z) => z >= lo - 1e-6 && z <= hi + 1e-6).sort((p, q) => p - q);
}
function shell(b) {
  const Z = stations(-13.4, 12.5), zm = (L, i) => (L[i] + L[i + 1]) / 2;
  patch(Z.map((z) => ring(z)), (i, j) => {
    const z = zm(Z, i), h = half(j); if (OPEN(z, h)) return null; if (glassAt(z, h)) return [b, GL, F.GLASS];
    if (h < 6) return [b, TRIM, 255]; if (h === 9) return z < 8.6 ? [b, GOLD, M] : [b, WHITE, F.PAINT];
    if (z > 8.2 && h > 9 && z < 11.8) return [b, DK, 255];     // the dark mask round the windscreen
    return [b, WHITE, F.PAINT];
  }, false, true);
  const k = 1.003, line = (p, r, c = DK, f = F.RUBBER) => pipe(b, p, r, 6, c, f), run = (z0, z1, j, s) => { const o = []; for (let i = 0; i <= 8; i++) o.push(ring(z0 + (z1 - z0) * i / 8, k)[s > 0 ? j : FULL - 1 - j]); return o; }, up = (z, j0, j1, s) => { const R = ring(z, k), o = []; for (let j = j0; j <= j1; j++) o.push(R[s > 0 ? j : FULL - 1 - j]); return o; };
  for (const s of [1, -1]) {
    for (const [z0, z1, p, q] of WINS) { line(run(z0, z1, p, s), 0.024); line(run(z0, z1, q + 1, s), 0.024); line(up(z0, p, q + 1, s), 0.024); line(up(z1, p, q + 1, s), 0.024); }
    line(up(SCREEN[0], 11, 22, s), 0.035); line(up(10.2, 10, 22, s), 0.028); line(run(SCREEN[0], 10.2, 11, s), 0.03); line(run(10.2, SCREEN[1], 10, s), 0.03); line(up(9.4, 11, 22, s), 0.022); line(run(8.55, 11.35, 18, s), 0.026);
    line(run(CHIN[0], CHIN[1], 4, s), 0.02); line(run(CHIN[0], CHIN[1], 7, s), 0.02); line(up(CHIN[0], 4, 7, s), 0.02); line(up(CHIN[1], 4, 7, s), 0.02);
    // panel seams, the edge of the hole under the tail, steps in the side
    for (const z of [6.6, 0.8, -8.2]) line(up(z, 7, 20, s), 0.007, TRIM, 255); line(run(-8.2, -11.75, 7, s), 0.05, TRIM, M); line(run(-7.8, 6.4, 6, s), 0.012, DK, 255);
  }
  line(run(SCREEN[0], SCREEN[1], 22, 1), 0.035);
}

// a wing or a fin between two chords. P, Q = [x, y, z front, z back]; t, u: half as thick as it is there
function foil(b, P, Q, t, u, col, flag) {
  const flat = Math.abs(P[0] - Q[0]) > Math.abs(P[1] - Q[1]), rib = ([x, y, z0, z1], h) => { const c = z0 - z1; return [[z0, 0], [z0 - c * 0.05, h * 0.62], [z0 - c * 0.3, h * 1.1], [z0 - c * 0.62, h * 0.8], [z1, 0.012], [z1, -0.012], [z0 - c * 0.62, -h * 0.55], [z0 - c * 0.3, -h * 0.8], [z0 - c * 0.05, -h * 0.55], [z0, 0]].map(([z, q]) => (flat ? [x, y + q, z] : [x + q, y, z])); };
  const A = rib(P, t), B = rib(Q, u), n = A.length - 1, fwd = flat ? Q[0] > P[0] : Q[1] < P[1];
  for (let i = 0; i < n; i++) if (fwd) b.quad(A[i], B[i], B[i + 1], A[i + 1], col, flag); else b.quad(B[i], A[i], A[i + 1], B[i + 1], col, flag);
  for (const S of [A, B]) for (let i = 1; i < n - 1; i++) { b.tri(S[0], S[i], S[i + 1], col, flag); b.tri(S[0], S[i + 1], S[i], col, flag); }
}
function wings(b) {
  for (const s of [1, -1]) {
    foil(b, [s * 2.28, 4.2, -2.95, -6.35], [s * 7.4, 4.42, -3.7, -5.7], 0.34, 0.22, WHITE, F.PAINT); foil(b, [s * 2.32, 3.98, 6.46, 4.04], [s * 6.4, 4.12, 6.0, 4.5], 0.24, 0.17, WHITE, F.PAINT);
    // the shoulders where they go into the body, a gold line along the front edge, lamps at the tips
    loft(b, [[-7.2, 0.05, 4.13, 4.19, s * 2.3], [-6.2, 0.58, 4.13, 4.48, s * 2.4], [-4.5, 0.7, 4.13, 4.61, s * 2.42], [-3.0, 0.58, 4.13, 4.52, s * 2.4], [-1.9, 0.05, 4.13, 4.19, s * 2.3]], WHITE, F.PAINT, 0.8, 14);
    pipe(b, [[s * 2.4, 4.21, -2.93], [s * 7.1, 4.42, -3.66]], 0.03, 6, GOLD, M); pipe(b, [[s * 2.3, 3.98, 6.46], [s * 6.1, 4.11, 6.05]], 0.026, 6, GOLD, M);
    b.sphere(s * 7.5, 4.42, -5.9, 0.07, 0.07, 0.12, 8, 6, s > 0 ? 0xff2424 : 0x24ff50, E); b.sphere(s * 7.3, 4.2, -5.0, 0.05, 0.05, 0.05, 8, 6, WHITE, E);
    // the wheel houses along the belly
    loft(b, [[-7.2, 0.04, 1.2, 1.3, s * 2.45], [-6.4, 0.42, 0.74, 1.72, s * 2.45], [-4.4, 0.52, 0.66, 1.84, s * 2.45], [-2.4, 0.42, 0.74, 1.72, s * 2.45], [-1.4, 0.04, 1.2, 1.3, s * 2.45]], TRIM, 255, 0.72, 14);
    // the tail: a stabiliser with a swept fin at each end
    foil(b, [s * 0.3, 3.86, -11.4, -13.5], [s * 3.9, 3.98, -12.1, -13.6], 0.15, 0.1, WHITE, F.PAINT); foil(b, [s * 3.9, 2.9, -12.3, -13.5], [s * 3.9, 3.98, -11.7, -13.9], 0.05, 0.1, WHITE, F.PAINT); foil(b, [s * 3.9, 3.98, -11.7, -13.9], [s * 4.15, 6.5, -13.3, -14.5], 0.1, 0.045, WHITE, F.PAINT);
    pipe(b, [[s * 3.9, 4.0, -11.68], [s * 4.14, 6.46, -13.28]], 0.03, 6, GOLD, M); b.sphere(s * 4.15, 6.55, -13.95, 0.06, 0.06, 0.1, 8, 6, 0xff3030, E);
    // its name down the side, the crown on the fins
    for (const [t, z, y, u, c] of [['SKY EMPEROR', 0.28, 2.74, 0.048, GOLD], ['N1EMP', -9.5, 3.6, 0.034, 0xe8e2d0]]) { const x = at(z)[0] + (z < -8 ? 0.06 : 0.014); b.push(T(s * x, y, z).multiply(RY(s * PI / 2 + (z < -8 ? -s * 0.24 : 0)))); text(b, t, 0, 0, 0, u, c, M); b.pop(); }
    b.push(T(s * 4.02 + s * 0.09, 4.9, -13.05).multiply(RY(s * PI / 2))); crown(b, 0.62, GOLD); b.pop();
  }
  loft(b, [[-2.2, 0.04, 4.22, 4.3], [-1.6, 0.5, 4.21, 4.68], [-0.4, 0.78, 4.21, 4.56], [0.9, 0.78, 4.21, 4.56], [1.9, 0.4, 4.21, 4.44], [2.4, 0.04, 4.22, 4.3]], TRIM, 255, 0.8, 14); // under the top turret
  b.boxMM(-0.018, 4.24, 3.0, 0.018, 4.8, 3.3, DK, 255); b.cyl(0, 4.26, 4.6, 0.34, 0.16, 24, SS, M, 'y', 0.12); b.sphere(0, 4.34, -7.6, 0.09, 0.07, 0.09, 10, 8, 0xff3030, E); b.sphere(0, 0.7, -2.4, 0.09, 0.06, 0.09, 10, 8, 0xff3030, E); // aerial, satellite dome, beacons
  for (const s of [1, -1]) { b.cyl(s * 0.62, 1.3, 12.02, 0.11, 0.05, 16, 0xfff4d8, E, 'z'); pipe(b, [[s * 0.9, 1.72, 11.6], [s * 1.0, 1.66, 12.0], [s * 1.0, 1.66, 12.5]], 0.014, 6, SS, M); }
}
function crown(b, w, c) { // five points on a band
  const h = w * 0.62, n = 5, y0 = 0; b.boxMM(-w / 2, y0, -0.01, w / 2, y0 + h * 0.24, 0.01, c, M); for (let i = 0; i < n; i++) { const x = -w / 2 + (i + 0.5) / n * w, q = w / n / 2, y = y0 + h * (i % 2 ? 0.74 : 1); b.tri([x - q, y0 + h * 0.24, 0.01], [x + q, y0 + h * 0.24, 0.01], [x, y, 0.01], c, M); b.sphere(x, y + 0.02, 0.005, w * 0.035, w * 0.035, 0.012, 8, 6, c, M); }
}

// ---------------------------------------------------------------- the inside
// a screen on a stand, facing the way you tell it. kind picks the picture
function screen(b, w, h, kind = 0) {
  rbox(b, -w / 2 - 0.03, -h / 2 - 0.03, -0.05, w / 2 + 0.03, h / 2 + 0.03, -0.002, 0.015, DK, M); b.boxMM(-w / 2, -h / 2, -0.002, w / 2, h / 2, 0.004, 0x071822, 255); const q = (x0, y0, x1, y1, c) => b.boxMM(x0 * w, y0 * h, 0.004, x1 * w, y1 * h, 0.008, c, E);
  if (kind === 0) { for (let i = 0; i < 7; i++) q(-0.44, 0.36 - i * 0.12, -0.44 + 0.2 + ((i * 7) % 5) * 0.1, 0.4 - i * 0.12, i % 3 ? 0x1f7f9a : CYAN); q(0.2, -0.4, 0.44, 0.02, 0x14506a); q(0.24, -0.36, 0.3, -0.1, AMBER); q(0.33, -0.36, 0.39, -0.02, CYAN); }
  else if (kind === 1) { for (let i = 1; i < 4; i++) { const r = i * 0.13 * h, n = 26; for (let k = 0; k < n; k++) { const a = k / n * PI * 2, e = a + PI * 2 / n; b.quad([Math.cos(a) * r, Math.sin(a) * r, 0.006], [Math.cos(a) * (r + 0.007), Math.sin(a) * (r + 0.007), 0.006], [Math.cos(e) * (r + 0.007), Math.sin(e) * (r + 0.007), 0.006], [Math.cos(e) * r, Math.sin(e) * r, 0.006], 0x2fd08a, E); } } q(-0.002, -0.42, 0.002, 0.42, 0x1f8a5c); q(-0.42 * h / w, -0.004, 0.42 * h / w, 0.004, 0x1f8a5c); q(0.1, 0.14, 0.13, 0.19, RED); q(-0.16, -0.2, -0.13, -0.15, AMBER); }
  else if (kind === 2) { q(-0.48, -0.46, 0.48, 0.0, 0x5a3d22); q(-0.48, 0.0, 0.48, 0.46, 0x1f5f92); q(-0.2, -0.01, 0.2, 0.01, AMBER); for (const y of [-0.24, -0.12, 0.12, 0.24]) q(-0.07, y - 0.006, 0.07, y + 0.006, WHITE); }
  else { q(-0.46, 0.28, 0.46, 0.42, GOLD); for (let i = 0; i < 3; i++) { q(-0.46 + i * 0.32, -0.3, -0.18 + i * 0.32, 0.18, [0x7a1f33, 0x24508a, 0x6a4a1a][i]); q(-0.43 + i * 0.32, -0.26, -0.3 + i * 0.32, -0.2, WHITE); } q(-0.46, -0.42, 0.1, -0.37, CYAN); }
}
const seat = (b, x, z, a, c = LEATHER) => { b.push(T(x, FY, z).multiply(RY(a))); b.cyl(0, 0, 0, 0.2, 0.05, 18, DK, M); b.cyl(0, 0.05, 0, 0.06, 0.34, 12, STEEL, M); rbox(b, -0.27, 0.38, -0.26, 0.27, 0.54, 0.28, 0.06, c, CL); b.push(T(0, 0.5, -0.24).multiply(RX(-0.13))); rbox(b, -0.26, 0, -0.08, 0.26, 0.72, 0.06, 0.06, c, CL); rbox(b, -0.15, 0.75, -0.07, 0.15, 0.96, 0.04, 0.05, c, CL); b.boxMM(-0.18, 0.1, 0.062, -0.13, 0.7, 0.075, DK, CL); b.boxMM(0.13, 0.1, 0.062, 0.18, 0.7, 0.075, DK, CL); b.pop(); for (const s of [-1, 1]) rbox(b, s * 0.31 - 0.035, 0.6, -0.18, s * 0.31 + 0.035, 0.66, 0.2, 0.02, DK, CL); b.pop(); };
function rooms(b) {
  // the lining: the same shell a little smaller, seen from the inside
  const Z = stations(-11.75, 11.35), zm = (i) => (Z[i] + Z[i + 1]) / 2; patch(Z.map((z) => ring(z, 0.945)), (i, j) => { const z = zm(i), h = half(j); if (OPEN(z, h) || glassAt(z, h)) return null; return [b, z > 7.4 ? (h > 15 ? DK : LINER2) : h < 7 ? (z < 0.8 ? 0x4a505c : 0x5a2c52) : h > 17 ? (z < 0.8 ? 0x9aa1ad : 0xd6cfc2) : z < 0.8 ? 0x7b828f : LINER, z > 0.8 && h > 7 ? CL : 255]; }, true, true);
  for (const s of [1, -1]) for (let i = 0; i < Z.length - 1 && Z[i + 1] <= -8.2; i++) { const A = ring(Z[i]), B = ring(Z[i + 1]), C = ring(Z[i], 0.945), D = ring(Z[i + 1], 0.945), j = s > 0 ? 7 : FULL - 8; if (s > 0) b.quad(A[j], C[j], D[j], B[j], TRIM, M); else b.quad(A[j], B[j], D[j], C[j], TRIM, M); }
  for (const s of [1, -1]) rbox(b, s * 2.2 - 0.14, FY - 0.1, -8.27, s * 2.2 + 0.14, 1.72, -8.12, 0.02, STEEL, M); // the corners by the hinge
  { // the wall at the end of the tail, over the ramp's tip
    const Q = ring(-11.7, 0.965), up = []; for (let j = 7; j <= FULL - 8; j++) up.push(Q[j]); const m = [0, (up[0][1] + Q[21][1]) / 2, -11.7]; for (let i = 0; i < up.length; i++) { const p = up[i], q = up[(i + 1) % up.length]; b.tri(m, p, q, 0x7b828f, 255); b.tri(m, q, p, 0x7b828f, 255); }
  }
  // floors: tread plate in the bay, carpet with a gold line in the cabin
  b.boxMM(-2.3, FY - 0.12, -8.2, 2.3, FY, 0.8, FLOOR, M); b.boxMM(-2.3, FY - 0.12, 0.8, 2.3, FY, 7.4, CARPET, F.CARPET); b.boxMM(-2.1, FY - 0.12, 7.4, 2.1, FY, 10.7, DK, F.CARPET);
  for (let z = -8; z < 0.6; z += 0.5) b.boxMM(-1.95, FY, z, 1.95, FY + 0.006, z + 0.03, 0x4b505a, M); for (const s of [1, -1]) { b.boxMM(s * 1.12 - 0.1, FY, -8.1, s * 1.12 + 0.1, FY + 0.012, 0.5, AMBER, 255); b.boxMM(s * 0.62 - 0.02, FY, 0.85, s * 0.62 + 0.02, FY + 0.008, 7.35, GOLD, M); for (let z = -7.4; z < 0; z += 1.5) { b.cyl(s * 1.36, FY, z, 0.07, 0.012, 14, SS, M); b.cyl(s * 1.36, FY + 0.012, z, 0.04, 0.012, 12, DK, M); } }
  for (let x = -1.8; x < 1.7; x += 0.36) b.hexa([[x, FY, -8.18], [x + 0.18, FY, -8.18], [x + 0.32, FY, -7.86], [x + 0.14, FY, -7.86], [x, FY + 0.01, -8.18], [x + 0.18, FY + 0.01, -8.18], [x + 0.32, FY + 0.01, -7.86], [x + 0.14, FY + 0.01, -7.86]], AMBER);
  // the walls between the rooms, with a doorway each
  for (const [z, hw, c] of [[0.8, 0.66, LINER2], [7.4, 0.58, LINER2]]) {
    const [w, y0, y1] = at(z), W = w * 0.95, top = y1 * 1 - 0.12; for (const s of [1, -1]) { b.boxMM(Math.min(s * hw, s * W), FY, z - 0.06, Math.max(s * hw, s * W), top - 0.35, z + 0.06, c, 255); rbox(b, s * hw - 0.05, FY, z - 0.1, s * hw + 0.05, 3.42, z + 0.1, 0.02, STEEL, M); }
    b.boxMM(-W + 0.2, 3.36, z - 0.06, W - 0.2, top, z + 0.06, c, 255, BT); rbox(b, -hw - 0.05, 3.34, z - 0.1, hw + 0.05, 3.46, z + 0.1, 0.02, STEEL, M); b.boxMM(-hw, 3.33, z - 0.03, hw, 3.342, z + 0.03, z < 2 ? AMBER : CYAN, E, BT);
  }
  // light: strips along the ceiling, a red line low in the bay
  for (const s of [1, -1]) { b.boxMM(s * 0.95 - 0.07, 4.05, -7.6, s * 0.95 + 0.07, 4.09, 0.4, 0xe6f0ff, E, BT); b.boxMM(s * 0.95 - 0.06, 4.05, 1.1, s * 0.95 + 0.06, 4.09, 7.1, 0xfff0d6, E, BT); b.boxMM(s * 2.12 - 0.02, FY + 0.12, -7.8, s * 2.12 + 0.02, FY + 0.16, 0.5, RED, E); b.boxMM(s * 2.1 - 0.02, FY + 0.1, 1.0, s * 2.1 + 0.02, FY + 0.13, 7.2, GOLD, E); }
  // ---- the bay: ribs, seats folded against the walls, nets, the box that works the ramp
  for (let z = -7.6; z < 0.5; z += 1.2) for (const s of [1, -1]) { b.boxMM(s * 2.22 - 0.05, FY, z - 0.05, s * 2.22 + 0.05, 3.7, z + 0.05, STEEL, M); b.push(T(s * 1.6, 3.98, z).multiply(RZ(s * -0.5))); b.boxMM(-0.75, -0.04, -0.05, 0.75, 0.04, 0.05, STEEL, M, BT); b.pop(); }
  for (const s of [1, -1]) for (let z = -6.9; z < -1; z += 1.2) { b.boxMM(s * 2.14 - 0.05, 1.62, z - 0.26, s * 2.14 + 0.05, 2.3, z + 0.26, 0x7a2f2a, CL); b.boxMM(s * 2.08 - 0.03, 1.6, z - 0.25, s * 2.08 + 0.03, 1.98, z + 0.25, 0x943a32, CL); b.boxMM(s * 2.05 - 0.005, 1.75, z - 0.02, s * 2.05 + 0.005, 1.86, z + 0.02, SS, M); }
  rbox(b, 1.98, 2.1, -7.75, 2.2, 2.62, -7.35, 0.03, AMBER, M); b.push(T(1.975, 2.36, -7.55).multiply(RY(-PI / 2))); b.cyl(-0.07, 0.08, 0, 0.045, 0.02, 14, GREEN, E, 'z'); b.cyl(0.07, 0.08, 0, 0.045, 0.02, 14, RED, E, 'z'); text(b, 'RAMP', 0, -0.14, 0.004, 0.018, DK); b.pop();
  // the locker: plates and rounds, right by the door to the cabin
  rbox(b, -2.22, FY, -0.75, -1.72, 3.3, 0.68, 0.04, PANEL, M); b.push(T(-1.715, FY, -0.03).multiply(RY(PI / 2))); for (const s of [-1, 1]) { b.boxMM(s * 0.34 - 0.3, 0.12, 0, s * 0.34 + 0.3, 1.94, 0.012, 0x3a3f49, M); b.boxMM(s * 0.06 - 0.015, 0.9, 0.012, s * 0.06 + 0.015, 1.2, 0.04, SS, M); } text(b, 'ARMORY', 0, 1.99, 0.012, 0.022, GOLD, E); b.pop();
  // ---- the ops cabin. Left: three gunners' desks. Right: the Master Terminal
  for (const [i, z] of GUNZ.entries()) {
    seat(b, 1.02, z, PI / 2, 0x3a4250); b.push(T(1.98, FY, z).multiply(RY(-PI / 2))); rbox(b, -0.62, 0.66, -0.2, 0.62, 0.74, 0.32, 0.03, DK, M); b.boxMM(-0.56, 0, -0.16, 0.56, 0.66, 0.06, PANEL, 255); for (const s of [-1, 1]) { b.push(T(s * 0.16, 0.76, 0.2).multiply(RX(0.35))); b.cyl(0, 0, 0, 0.028, 0.22, 10, DK, F.RUBBER); b.sphere(0, 0.23, 0, 0.034, 0.03, 0.034, 8, 6, RED, E); b.pop(); }
    b.push(T(0, 1.14, 0.02).multiply(RX(-0.12))); screen(b, 1.0, 0.56, 1); b.pop(); b.push(T(-0.02, 0.6, 0.066)); text(b, 'TURRET ' + (i + 1), 0, -0.14, 0, 0.022, AMBER, E); b.pop(); b.pop();
  }
  b.push(T(-1.98, FY, 4.1).multiply(RY(PI / 2))); // x along the wall, +z into the room
  rbox(b, -1.75, 0.7, -0.24, 1.75, 0.79, 0.44, 0.03, DK, M); b.boxMM(-1.7, 0, -0.2, 1.7, 0.7, 0.2, PANEL, 255); b.boxMM(-1.72, 0.66, 0.2, 1.72, 0.685, 0.215, GOLD, E); for (const x of [-1.6, 1.6]) b.boxMM(x - 0.04, 0, -0.15, x + 0.04, 0.7, 0.4, STEEL, M);
  b.push(T(0, 1.42, -0.04).multiply(RX(-0.08))); screen(b, 1.5, 0.86, 3); b.pop(); for (const s of [-1, 1]) { b.push(T(s * 1.25, 1.38, 0.1).multiply(RY(-s * 0.42)).multiply(RX(-0.08))); screen(b, 0.8, 0.74, s > 0 ? 0 : 1); b.pop(); }
  text(b, 'MASTER TERMINAL', 0, 1.98, 0.02, 0.026, GOLD, E); for (let r = 0; r < 3; r++) for (let k = 0; k < 12; k++) b.boxMM(-0.4 + k * 0.066, 0.79, 0.14 + r * 0.07, -0.35 + k * 0.066, 0.803, 0.19 + r * 0.07, r === 1 && k === 5 ? GOLD : 0x3a3f49); b.boxMM(0.62, 0.79, 0.16, 0.92, 0.8, 0.36, 0x0c2a3a, 255); b.boxMM(0.64, 0.8, 0.18, 0.9, 0.803, 0.34, CYAN, E); b.pop();
  seat(b, -1.02, 4.1, -PI / 2, LEATHER);
  rbox(b, -2.2, FY, 1.05, -1.72, 1.66, 2.1, 0.05, LEATHER, CL); rbox(b, -2.28, 1.66, 1.05, -2.12, 2.2, 2.1, 0.04, LEATHER, CL); rbox(b, -2.24, FY, 6.2, -1.7, 2.2, 7.2, 0.04, PANEL, M); rbox(b, -2.24, 2.2, 6.15, -1.66, 2.26, 7.25, 0.02, 0x5a3a26, F.WOOD); b.cyl(-1.95, 2.26, 6.5, 0.09, 0.3, 16, SS, M); for (const z of [6.8, 6.95, 7.08]) b.cyl(-1.95, 2.26, z, 0.045, 0.09, 12, 0xf0ece0, 255); b.boxMM(-1.698, FY + 0.2, 6.3, -1.69, 2.05, 6.98, 0x3a3f49, M);
  // ---- the cockpit
  for (const s of [1, -1]) { seat(b, s * 0.78, 8.95, 0, LEATHER); pipe(b, [[s * 0.78, FY, 9.62], [s * 0.78, 1.72, 9.5], [s * 0.78, 1.95, 9.36]], 0.022, 8, DK, M); rbox(b, s * 0.78 - 0.13, 1.92, 9.32, s * 0.78 + 0.13, 1.97, 9.38, 0.02, DK); for (const q of [-0.12, 0.12]) rbox(b, s * 0.78 + q - 0.05, FY + 0.02, 9.85, s * 0.78 + q + 0.05, FY + 0.2, 9.88, 0.01, SS, M); }
  rbox(b, -0.2, FY, 8.5, 0.2, 1.72, 9.9, 0.05, PANEL, M); for (let i = 0; i < 12; i++) b.boxMM(-0.15 + (i % 4) * 0.085, 1.72, 8.62 + Math.floor(i / 4) * 0.12, -0.1 + (i % 4) * 0.085, 1.732, 8.68 + Math.floor(i / 4) * 0.12, [GREEN, AMBER, 0xe8e2d2, CYAN][(i * 5) % 4], E); for (const s of [-1, 1]) { b.push(T(s * 0.07, 1.72, 9.2).multiply(RX(0.3))); b.cyl(0, 0, 0, 0.018, 0.16, 8, SS, M); rbox(b, -0.035, 0.15, -0.03, 0.035, 0.21, 0.03, 0.012, s > 0 ? GOLD : DK); b.pop(); }
  rbox(b, -1.5, 1.3, 9.95, 1.5, 2.02, 10.35, 0.08, DK); rbox(b, -1.58, 2.02, 9.8, 1.58, 2.1, 10.5, 0.03, DK, CL); for (const [x, w, k] of [[-0.78, 0.56, 2], [0.78, 0.56, 2], [0, 0.5, 1], [-1.24, 0.24, 0], [1.24, 0.24, 0]]) { b.push(T(x, 1.76, 9.945).multiply(RY(PI))); screen(b, w, 0.36, k); b.pop(); }
  rbox(b, -0.5, 3.5, 8.7, 0.5, 3.62, 9.5, 0.03, PANEL, M); for (let i = 0; i < 16; i++) b.boxMM(-0.4 + (i % 8) * 0.1, 3.49, 8.85 + Math.floor(i / 8) * 0.25, -0.35 + (i % 8) * 0.1, 3.502, 8.92 + Math.floor(i / 8) * 0.25, i % 5 ? GREEN : AMBER, E, BT);
}
export const GUNZ = [2.15, 3.75, 5.35];   // the gunners' desks along the left wall

KIT.build.emperor = (b) => { shell(b); wings(b); };
KIT.build.emperorIn = (b) => rooms(b);
// the ramp, lying flat behind its hinge (0, 0, 0): tread inside, paint outside
KIT.build.emperorRamp = (b) => {
  const L = RAMP, w0 = 2.12, w1 = 1.36, y = -0.1; b.hexa([[-w1, y, -L], [w1, y, -L], [w0, y, 0], [-w0, y, 0], [-w1, 0, -L], [w1, 0, -L], [w0, 0, 0], [-w0, 0, 0]], TRIM, 255, { bottom: true, topCol: FLOOR, topFlag: M });
  // the outside is the very piece of the hull that's missing under the tail, so it closes flush all the way round
  const Z = stations(-11.75, -8.2), cs = Math.cos(SHUT), sn = Math.sin(SHUT), put = ([px, py, pz]) => { const dy = py - HINGE[0], dz = pz - HINGE[1]; return [px, dy * cs + dz * sn, dz * cs - dy * sn]; }, R = Z.map((z) => ring(z).map(put));
  patch(R, (i, j) => { const h = half(j); return h < 7 ? [b, h < 6 ? TRIM : WHITE, h < 6 ? 255 : F.PAINT] : null; }, false, true);
  for (const s of [1, -1]) for (let i = 0; i < Z.length - 1; i++) { // from the tread out to that edge, both faces
    const e = (k) => R[k][s > 0 ? 7 : FULL - 8], t = (k) => { const q = Math.min(0, Math.max(-L, e(k)[2])); return [s * (w0 + (w1 - w0) * (-q / L)), 0, q]; }, a = t(i), c = t(i + 1), p = e(i), q = e(i + 1); b.quad(a, p, q, c, STEEL, M); b.quad(a, c, q, p, STEEL, M);
  }
  for (let z = -L + 0.2; z < -0.1; z += 0.3) { const w = w0 + (w1 - w0) * (-z / L) - 0.12; b.boxMM(-w, 0, z, w, 0.014, z + 0.05, 0x565c67, M); } for (const s of [1, -1]) { b.hexa([[s * 1.2 - 0.1, 0.012, -L + 0.05], [s * 1.2 + 0.1, 0.012, -L + 0.05], [s * 1.2 + 0.1, 0.012, 0], [s * 1.2 - 0.1, 0.012, 0], [s * 1.2 - 0.1, 0.02, -L + 0.05], [s * 1.2 + 0.1, 0.02, -L + 0.05], [s * 1.2 + 0.1, 0.02, 0], [s * 1.2 - 0.1, 0.02, 0]], AMBER); for (const z of [-0.6, -2.0, -3.4]) b.sphere(s * (w0 + (w1 - w0) * (-z / L) - 0.06), 0.02, z, 0.04, 0.03, 0.04, 8, 6, CYAN, E); }
  pipe(b, [[-w1, -0.07, -L], [w1, -0.07, -L]], 0.075, 8, STEEL, M);
};
// a rotor pod, drawn as it stands in plane flight (the shaft along +z); 0, 0, 0 is where it tilts
KIT.build.emperorPod = (b) => {
  loft(b, [[-1.75, 0.2, -0.24, 0.16], [-1.3, 0.42, -0.46, 0.36], [-0.4, 0.54, -0.6, 0.5], [0.5, 0.52, -0.56, 0.5], [1.15, 0.4, -0.42, 0.4], [1.45, 0.3, -0.3, 0.3]], WHITE, F.PAINT, 0.9, 20); b.cyl(0, 0, 0, 0.36, 0.5, 20, TRIM, M, 'x');
  for (const s of [1, -1]) { b.push(T(s * 0.52, -0.05, 0.55).multiply(RY(s * 0.16))); rbox(b, -0.05, -0.2, -0.36, 0.05, 0.2, 0.36, 0.03, DK, M); for (let k = 0; k < 5; k++) b.boxMM(s * 0.05 - 0.01, -0.16 + k * 0.08, -0.32, s * 0.05 + 0.01, -0.13 + k * 0.08, 0.32, STEEL, M); b.pop(); }
  b.cyl(0, -0.04, -1.82, 0.19, 0.24, 20, 0x8a7a6a, M, 'z'); b.cyl(0, -0.04, -1.85, 0.15, 0.04, 18, 0x0a0a0c, 255, 'z'); for (const z of [-0.9, 0.95]) { const k = 24; for (let i = 0; i < k; i++) { const a = i / k * PI * 2, e = a + PI * 2 / k, r = z < 0 ? 0.525 : 0.468; b.quad([Math.cos(a) * r, Math.sin(a) * r - 0.04, z], [Math.cos(e) * r, Math.sin(e) * r - 0.04, z], [Math.cos(e) * r, Math.sin(e) * r - 0.04, z + 0.05], [Math.cos(a) * r, Math.sin(a) * r - 0.04, z + 0.05], GOLD, M); } }
};
const prop = (b, blades) => { // turns round z
  loft(b, [[-0.16, 0.3, -0.3, 0.3], [0.1, 0.29, -0.29, 0.29], [0.34, 0.2, -0.2, 0.2], [0.52, 0.03, -0.03, 0.03]], GOLD, M, 1, 20); b.cyl(0, 0, -0.2, 0.33, 0.1, 22, DK, M, 'z');
  for (let k = 0; k < 5; k++) {
    b.push(RZ(k * PI * 2 / 5)); b.cyl(0.36, 0, 0, 0.08, 0.3, 12, STEEL, M, 'x'); if (!blades) { b.pop(); continue; }
    const S = [[0.5, 0.1, 0.55, 0.035], [1.0, 0.24, 0.42, 0.03], [2.0, 0.27, 0.27, 0.022], [2.9, 0.22, 0.17, 0.015], [3.2, 0.2, 0.14, 0.012], [REACH, 0.1, 0.12, 0.008]]; // [out, half the chord, twist, thickness]
    for (let i = 0; i < S.length - 1; i++) { const q = ([r, c, a, h], s, f) => [r, Math.cos(a) * c * s - Math.sin(a) * h * f, Math.sin(a) * c * s + Math.cos(a) * h * f], A = S[i], B = S[i + 1], c = i >= 3 ? GOLD : 0x2a2c33; b.quad(q(A, -1, 1), q(B, -1, 1), q(B, 1, 1), q(A, 1, 1), c); b.quad(q(A, 1, -1), q(B, 1, -1), q(B, -1, -1), q(A, -1, -1), c === GOLD ? c : 0x3c3f47); b.quad(q(A, 1, 1), q(B, 1, 1), q(B, 1, -1), q(A, 1, -1), c); b.quad(q(A, -1, -1), q(B, -1, -1), q(B, -1, 1), q(A, -1, 1), SS, M); }
    b.pop();
  }
};
KIT.build.emperorProp = (b) => prop(b, true); KIT.build.emperorHub = (b) => prop(b, false);
// wheels: under the nose and out of the houses on the sides. They go up in plane flight
KIT.build.emperorGear = (b) => {
  const wheel = (x, z, r, w) => { b.cyl(x - w / 2, r, z, r, w, 22, DK, F.RUBBER, 'x'); for (const s of [-1, 1]) b.cyl(x + s * (w / 2 + 0.005) - 0.005, r, z, r * 0.55, 0.012, 16, SS, M, 'x'); };
  for (const s of [1, -1]) { wheel(s * 0.2, 7.9, 0.3, 0.17); for (const z of [-5.2, -4.0]) wheel(s * 2.5, z, 0.4, 0.3); pipe(b, [[s * 2.5, 0.4, -5.2], [s * 2.5, 0.55, -4.6], [s * 2.5, 0.4, -4.0]], 0.07, 8, STEEL, M); b.cyl(s * 2.5, 0.5, -4.6, 0.1, 0.55, 14, SS, M); }
  b.cyl(0, 0.3, 7.9, 0.09, 0.6, 14, SS, M); b.cyl(-0.28, 0.3, 7.9, 0.05, 0.56, 10, STEEL, M, 'x'); pipe(b, [[0, 0.7, 7.3], [0, 0.42, 7.86]], 0.04, 8, STEEL, M);
};
// a turret: the ring and dome (turns), the guns (tip up and down). 0, 0, 0 is its middle
KIT.build.emperorDome = (b) => { b.cyl(0, -0.1, 0, 0.62, 0.2, 28, TRIM, M); b.sphere(0, 0, 0, 0.52, 0.46, 0.52, 24, 16, WHITE, F.PAINT); b.cyl(0, -0.03, 0, 0.64, 0.06, 28, GOLD, M); for (const s of [1, -1]) rbox(b, s * 0.36 - 0.12, -0.2, -0.2, s * 0.36 + 0.12, 0.2, 0.42, 0.05, PANEL, M); };
KIT.build.emperorGuns = (b) => { for (const s of [1, -1]) { b.cyl(s * 0.2, 0, 0.3, 0.09, 0.5, 14, DK, M, 'z'); b.cyl(s * 0.2, 0, 0.75, 0.05, 1.05, 12, STEEL, M, 'z'); b.cyl(s * 0.2, 0, 1.75, 0.075, 0.2, 12, DK, M, 'z'); for (let k = 0; k < 5; k++) b.cyl(s * 0.2, 0, 0.9 + k * 0.15, 0.066, 0.05, 12, DK, M, 'z'); } b.cyl(0, 0.12, 0.42, 0.07, 0.14, 14, DK, M, 'z'); b.cyl(0, 0.12, 0.5, 0.055, 0.03, 14, 0x2f6fd0, E, 'z'); };

// ---------------------------------------------------------------- the plan you walk on. emperor.js makes one of these per ship
// (the ramp's floor is only there while it's down, a car in the bay is in the way)
DECKS.emperor = {
  helm: [0.78, FY, 8.3], helmWord: 'Fly her (F)', seat: [0.78, 1.79, 8.95],
  floors: [[-8.3, 0.75, 1.92, 1.92, FY, FY, 0, 2.72], [0.6, 1.05, 0.56, 0.56, FY, FY, 0, 2.1], [0.92, 7.3, 1.88, 1.86, FY, FY, 0, 2.72], [7.1, 7.75, 0.5, 0.5, FY, FY, 0, 2.1], [7.55, 9.75, 1.78, 1.5, FY, FY, 0, 2.3]],
  walls: [
    [-2.3, -1.7, -0.8, 0.7, FY, 3.4], [-2.3, -1.7, 1.0, 2.15, FY, 2.0], [-2.3, -1.52, 2.3, 5.9, FY, 2.8], [-2.3, -1.66, 6.15, 7.3, FY, 2.4], [1.62, 2.3, 1.4, 6.1, FY, 2.8],
    [-0.24, 0.24, 8.45, 9.9, FY, 2.0], [-1.7, 1.7, 9.85, 10.5, FY, 2.2], [0.52, 1.04, 8.75, 9.2, FY, 2.6], [-1.04, -0.52, 8.75, 9.2, FY, 2.6],
  ],
  seats: [[-0.78, FY + 0.02, 8.95, 0, 'copilot'], [-1.02, FY + 0.02, 4.1, -PI / 2, 'terminal'], ...GUNZ.map((z, i) => [1.02, FY + 0.02, z, PI / 2, 'gun' + i]), [-1.92, FY - 0.02, 1.58, PI / 2]],
};
export const RAMPFLOOR = [HINGE[1] - RAMP * Math.cos(DOWN), HINGE[1] + 0.02, 1.45, 1.9, FY + RAMP * Math.sin(DOWN), FY, 0, 0, 'ramp'];
export const CARWALL = [-1.02, 1.02, BAY[2] - 2.45, BAY[2] + 2.45, FY, 2.7];

// ---------------------------------------------------------------- drawing one (called by vehicles.js with the ship's matrix in r.m)
const _a = new THREE.Matrix4(), _b = new THREE.Matrix4(), _c = new THREE.Matrix4(), _w = new THREE.Color(1, 1, 1);
export function drawEmperor(r, v, near) {
  const cap = 3, m = r.m, sp = r.split('emperor', r.modelGeo('emperor', false)), col = v.broken && !v.destroyed && Math.floor((G.t || 0) * 6) % 2 ? _warn : v.paint, tilt = v.tilt || 0, go = (key, mat, c = _w, n = cap) => r.pushRaw(key, () => vehicleGeo(key), n, mat, c);
  r.pushRaw('emperor', () => sp.body, cap, m, col); r.glass('emperor:g', () => sp.glass, cap, m);
  if (near) { go('emperorIn', m); const q = r.meshes.emperorIn; if (!q.cabin) { q.cabin = true; q.material = cabin(); } }
  const ramp = v.ramp || 0, e = ramp * ramp * (3 - 2 * ramp); go('emperorRamp', _a.copy(m).multiply(_b.makeTranslation(0, HINGE[0], HINGE[1])).multiply(_c.makeRotationX(SHUT + (DOWN - SHUT) * e)), col);
  const g = v.gearT === undefined ? 1 : v.gearT; if (g > 0.03) go('emperorGear', _a.copy(m).multiply(_b.makeTranslation(0, 1.05 * (1 - g), 0)).multiply(_c.makeScale(1, g, 1)));
  const s = v.spool || 0, fast = s > 0.72; PODS.forEach(([x, y, z], i) => {
    _a.copy(m).multiply(_b.makeTranslation(x, y, z)).multiply(_c.makeRotationX(-(1 - tilt) * PI / 2)); go('emperorPod', _a, col, 12); const way = i === 0 || i === 3 ? 1 : -1;
    _a.multiply(_b.makeTranslation(0, 0, PROP)); go(fast ? 'emperorHub' : 'emperorProp', _d.copy(_a).multiply(_c.makeRotationZ(v.rotor * way)), _w, 12);
    if (fast) r.blur(_d.copy(_a).multiply(_c.makeRotationZ(v.rotor * (v.shot ? 1 : 0.21) * way)).multiply(_b.makeRotationX(PI / 2)).multiply(_c.makeScale(REACH / 4.5, 1, REACH / 4.5)), 'y');
  });
  TURRETS.forEach((t, i) => { const [ya, pi] = (v.guns && v.guns[i]) || REST; _a.copy(m).multiply(_b.makeTranslation(...t.at)).multiply(_c.makeRotationY(ya)); go('emperorDome', _a, col, 9); go('emperorGuns', _a.multiply(_c.makeRotationX(-pi)), _w, 9); });
}
const _d = new THREE.Matrix4(), REST = [0, 0], _warn = new THREE.Color(1.6, 0.25, 0.2);

// the rooms have their own lamps: lit the same day and night, whatever the light is like outside
let _cab = null;
function cabin() {
  if (_cab) return _cab; const m = MAT.makeLite({ physical: true }), f = m.onBeforeCompile;
  if (m.uniforms) m.uniforms.uIndoor = { value: 0.92 }; // (every level but Ultra)
  else { m.onBeforeCompile = (s, r) => { f(s, r); s.uniforms.uIndoor = { value: 1 }; s.fragmentShader = s.fragmentShader.replace('totalEmissiveRadiance = myEmis;', 'totalEmissiveRadiance = myEmis + myAlb * 0.2;'); }; m.customProgramCacheKey = () => 'ultra-cabin'; }
  return (_cab = m);
}
// all of it as [geometry, matrix], for its picture (vehicles.js): standing on its wheels, rotors up
export function emperorParts() {
  const M4 = () => new THREE.Matrix4(), t = (x, y, z) => M4().makeTranslation(x, y, z), out = [[vehicleGeo('emperorIn'), M4()], [vehicleGeo('emperorGear'), M4()], [vehicleGeo('emperorRamp'), t(0, HINGE[0], HINGE[1]).multiply(M4().makeRotationX(SHUT))]];
  for (const [i, p] of PODS.entries()) { const q = t(...p).multiply(M4().makeRotationX(-PI / 2 * (i < 2 ? 0.75 : 0.75))); out.push([vehicleGeo('emperorPod'), q], [vehicleGeo('emperorProp'), q.clone().multiply(t(0, 0, PROP)).multiply(M4().makeRotationZ(0.4 + i))]); }
  for (const u of TURRETS) out.push([vehicleGeo('emperorDome'), t(...u.at)], [vehicleGeo('emperorGuns'), t(...u.at)]); return out;
}
