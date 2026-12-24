// The car factory: every road car is built from a page of measurements (carspecs.js), not from an imported model.
// The body is one smooth skin: a plan outline (seen from above) with a side profile swept round it, wheel arches cut
// out, a glasshouse on top with real window openings, and doors that are separate panels on hinges. Behind them there
// is a proper cabin: shaped seats, a dash with instruments, a console, door cards, pedals, a wheel that turns.
//   car(model) -> { spec, body(mask), glass(mask), lod, doors[4], wheels[4], steer, seat, floor ... }
// mask: which doors are missing from the body because they are open and drawn on their own (bit 0 driver, 1 front
// passenger, 2 rear on the driver's side, 3 rear on the passenger's side). Left = +X = the driver's side, front = +Z.
import * as THREE from './three.js';
import { GeoBuilder, F, CARS } from './models.js';
import { SPECS } from './carspecs.js';

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const M4 = THREE.Matrix4;
export const T = (x, y, z) => new M4().makeTranslation(x, y, z), RX = (a) => new M4().makeRotationX(a), RY = (a) => new M4().makeRotationY(a), RZ = (a) => new M4().makeRotationZ(a);
const BLACK = 0x0c0c0e, TRIM = 0x17171a, CHROME = 0xd6d8dc, HEAD = 0xfff4d6, TAIL = 0xe0141a, AMBER = 0xff8a00;

// a smooth curve through [x, y] points that never overshoots them (monotone cubic)
export function spline(p) {
  const n = p.length;
  if (n === 1) return () => p[0][1];
  const d = [], m = [];
  for (let i = 0; i < n - 1; i++) d[i] = (p[i + 1][1] - p[i][1]) / (p[i + 1][0] - p[i][0] || 1e-6);
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]);
  return (x) => {
    if (x <= p[0][0]) return p[0][1];
    if (x >= p[n - 1][0]) return p[n - 1][1];
    let i = 0; while (x > p[i + 1][0]) i++;
    const h = p[i + 1][0] - p[i][0], t = (x - p[i][0]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * p[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * p[i + 1][1] + (t3 - t2) * h * m[i + 1];
  };
}

// ---------------------------------------------------------------- lettering for doors, plates and badges: strokes on a 4 x 6 grid
const O6 = [[1.2, 0], [0, 1.2], [0, 4.8], [1.2, 6], [2.8, 6], [4, 4.8], [4, 1.2], [2.8, 0], [1.2, 0]], S6 = [[4, 4.9], [2.8, 6], [1.2, 6], [0, 4.9], [0, 4.1], [1, 3.2], [3, 2.8], [4, 1.9], [4, 1.1], [2.8, 0], [1.2, 0], [0, 1.1]], P6 = [[0, 0], [0, 6], [2.8, 6], [4, 5], [4, 3.7], [2.8, 2.7], [0, 2.7]];
const LET = {
  A: [[[0, 0], [0, 4.6], [1.4, 6], [2.6, 6], [4, 4.6], [4, 0]], [[0, 2.4], [4, 2.4]]], B: [[[0, 0], [0, 6], [3, 6], [4, 5.2], [4, 3.8], [3.2, 3], [0, 3]], [[3.2, 3], [4, 2.2], [4, 0.8], [3, 0], [0, 0]]],
  C: [[[4, 4.8], [2.8, 6], [1.2, 6], [0, 4.8], [0, 1.2], [1.2, 0], [2.8, 0], [4, 1.2]]], D: [[[0, 0], [0, 6], [2.6, 6], [4, 4.6], [4, 1.4], [2.6, 0], [0, 0]]], E: [[[4, 6], [0, 6], [0, 0], [4, 0]], [[0, 3], [3.2, 3]]], F: [[[4, 6], [0, 6], [0, 0]], [[0, 3], [3.2, 3]]],
  G: [[[4, 4.8], [2.8, 6], [1.2, 6], [0, 4.8], [0, 1.2], [1.2, 0], [2.8, 0], [4, 1.2], [4, 2.8], [2.2, 2.8]]], H: [[[0, 0], [0, 6]], [[4, 0], [4, 6]], [[0, 3], [4, 3]]], I: [[[0.6, 0], [0.6, 6]]], J: [[[4, 6], [4, 1.2], [2.8, 0], [1.2, 0], [0, 1.2]]],
  K: [[[0, 0], [0, 6]], [[4, 6], [0.3, 2.8]], [[1.5, 3.8], [4, 0]]], L: [[[0, 6], [0, 0], [3.8, 0]]], M: [[[0, 0], [0, 6], [2.2, 2.8], [4.4, 6], [4.4, 0]]], N: [[[0, 0], [0, 6], [4, 0], [4, 6]]], O: [O6], 0: [O6], P: [P6], Q: [O6, [[2.4, 1.6], [4.2, -0.2]]], R: [P6, [[2, 2.7], [4, 0]]], S: [S6],
  T: [[[0, 6], [4, 6]], [[2, 6], [2, 0]]], U: [[[0, 6], [0, 1.2], [1.2, 0], [2.8, 0], [4, 1.2], [4, 6]]], V: [[[0, 6], [2, 0], [4, 6]]], W: [[[0, 6], [1.1, 0], [2.4, 4], [3.7, 0], [4.8, 6]]], X: [[[0, 0], [4, 6]], [[0, 6], [4, 0]]], Y: [[[0, 6], [2, 3], [4, 6]], [[2, 3], [2, 0]]], Z: [[[0, 6], [4, 6], [0, 0], [4, 0]]],
  1: [[[0.2, 4.8], [1.6, 6], [1.6, 0]]], 2: [[[0, 4.9], [1.2, 6], [2.8, 6], [4, 4.9], [4, 3.8], [0, 0], [4, 0]]], 3: [[[0, 5], [1.2, 6], [2.8, 6], [4, 5], [4, 3.9], [3, 3.1], [1.4, 3.1]], [[3, 3.1], [4, 2.2], [4, 1], [2.8, 0], [1.2, 0], [0, 1]]], 4: [[[3, 0], [3, 6], [0, 2], [4.2, 2]]],
  5: [[[3.8, 6], [0.3, 6], [0, 3.2], [1.2, 3.8], [2.8, 3.8], [4, 2.7], [4, 1.1], [2.8, 0], [1.2, 0], [0, 1]]], 6: [[[3.6, 6], [1.6, 6], [0, 4], [0, 1.2], [1.2, 0], [2.8, 0], [4, 1.2], [4, 2.4], [2.8, 3.4], [0, 3.2]]], 7: [[[0, 6], [4, 6], [1.6, 0]]],
  8: [[[1.2, 3.1], [0, 4], [0, 5], [1.2, 6], [2.8, 6], [4, 5], [4, 4], [2.8, 3.1], [1.2, 3.1], [0, 2.2], [0, 1.1], [1.2, 0], [2.8, 0], [4, 1.1], [4, 2.2], [2.8, 3.1]]], 9: [[[0.4, 0], [2.4, 0], [4, 2], [4, 4.8], [2.8, 6], [1.2, 6], [0, 4.8], [0, 3.6], [1.2, 2.6], [4, 2.8]]],
  $: [S6, [[2, -0.9], [2, 6.9]]], '-': [[[0.6, 3], [3.4, 3]]], '.': [[[0.3, 0], [0.3, 0.7]]],
};
const lw = (c) => (LET[c] ? Math.max(...LET[c].flat().map((p) => p[0])) : 2);
// px = a fifth of the height (the same call as archi.js text)
export function text(b, str, cx, y, z, px, col, flag = 255) {
  const t = 1.12, u = (px * 5) / (6 + t), gap = 2.1; let w = -gap; for (const c of str) w += lw(c) + gap;
  let x = cx - (w * u) / 2; y += (t / 2) * u;
  for (const c of str) {
    for (const L of LET[c] || []) {
      const n = L.length, shut = n > 3 && L[0][0] === L[n - 1][0] && L[0][1] === L[n - 1][1], A = [], B = [];
      for (let i = 0; i < n; i++) {
        const a = L[i ? i - 1 : shut ? n - 2 : 0], p = L[i], q = L[i < n - 1 ? i + 1 : shut ? 1 : n - 1], d0 = [p[0] - a[0], p[1] - a[1]], d1 = [q[0] - p[0], q[1] - p[1]], l0 = Math.hypot(...d0), l1 = Math.hypot(...d1);
        const e0 = l0 ? [d0[0] / l0, d0[1] / l0] : [d1[0] / l1, d1[1] / l1], e1 = l1 ? [d1[0] / l1, d1[1] / l1] : e0; let nx = -(e0[1] + e1[1]), ny = e0[0] + e1[0]; const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
        const m = Math.min(1.7, 1 / Math.max(0.2, nx * -e0[1] + ny * e0[0])) * t / 2, ex = !shut && (i === 0 || i === n - 1) ? (i ? t / 2 : -t / 2) : 0, px0 = p[0] + e1[0] * ex, py0 = p[1] + e1[1] * ex;
        A.push([x + (px0 + nx * m) * u, y + (py0 + ny * m) * u, z]); B.push([x + (px0 - nx * m) * u, y + (py0 - ny * m) * u, z]);
      }
      for (let i = 0; i < n - 1; i++) b.quad(B[i], B[i + 1], A[i + 1], A[i], col, flag);
    }
    x += (lw(c) + gap) * u;
  }
}

// ---------------------------------------------------------------- mesh helpers
// a smooth patch from a grid of points P[i][j]. pick(i, j) -> [builder, colour, flag] for each cell (null = a hole).
// Faces look towards dj x di; flip turns them round. wrap: the j direction closes on itself (tyres, rings)
export function patch(P, pick, flip = false, wrap = false) {
  const ni = P.length, nj = P[0].length, S = flip ? -1 : 1;
  const cell = [];
  for (let i = 0; i < ni - 1; i++) {
    cell[i] = [];
    for (let j = 0; j < nj - 1; j++) {
      const a = P[i][j], c = P[i + 1][j + 1], b = P[i][j + 1], d = P[i + 1][j];
      const ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], vx = d[0] - b[0], vy = d[1] - b[1], vz = d[2] - b[2];
      cell[i][j] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    }
  }
  const N = P.map((row, i) => row.map((p, j) => {
    let x = 0, y = 0, z = 0;
    for (const ii of [i - 1, i]) for (let jj of [j - 1, j]) {
      if (wrap) jj = (jj + nj - 1) % (nj - 1);
      const c = cell[ii] && cell[ii][jj]; if (c) { x += c[0]; y += c[1]; z += c[2]; }
    }
    if (Math.abs(p[0]) < 1e-4 && !wrap) x = 0; // the two halves meet here: no crease down the middle
    const l = S / (Math.hypot(x, y, z) || 1);
    return [x * l, y * l, z * l];
  }));
  for (let i = 0; i < ni - 1; i++) for (let j = 0; j < nj - 1; j++) {
    const k = pick(i, j);
    if (!k) continue;
    const [b, col, flag] = k;
    if (flip) b.quadN(P[i][j], P[i + 1][j], P[i + 1][j + 1], P[i][j + 1], N[i][j], N[i + 1][j], N[i + 1][j + 1], N[i][j + 1], col, flag);
    else b.quadN(P[i][j], P[i][j + 1], P[i + 1][j + 1], P[i + 1][j], N[i][j], N[i][j + 1], N[i + 1][j + 1], N[i + 1][j], col, flag);
  }
}
// a ribbon between two lines of points, seen from both sides
export function strip2(b, A, B, col, flag = 255) {
  for (let i = 0; i < A.length - 1; i++) { b.quad(A[i], B[i], B[i + 1], A[i + 1], col, flag); b.quad(A[i], A[i + 1], B[i + 1], B[i], col, flag); }
}
function quad2(b, a, c, d, e, col, flag = 255) { b.quad(a, c, d, e, col, flag); b.quad(a, e, d, c, col, flag); }
// the same builder on the other side of the car
export function mirror(src) {
  const b = new GeoBuilder();
  if (!src.n) return b;
  b._grow(src.n); b.n = src.n;
  for (let t = 0; t < src.n; t += 3) for (let k = 0; k < 3; k++) {
    const s = t + k, d = t + (k === 0 ? 0 : 3 - k);
    b.P[d * 3] = -src.P[s * 3]; b.P[d * 3 + 1] = src.P[s * 3 + 1]; b.P[d * 3 + 2] = src.P[s * 3 + 2];
    b.N[d * 3] = -src.N[s * 3]; b.N[d * 3 + 1] = src.N[s * 3 + 1]; b.N[d * 3 + 2] = src.N[s * 3 + 2];
    for (let q = 0; q < 4; q++) b.C[d * 4 + q] = src.C[s * 4 + q];
  }
  return b;
}
export function geoOf(list) {
  const b = new GeoBuilder();
  for (const s of list) if (s && s.n) b.merge(s);
  return b.build();
}
// a box with bevelled edges and soft normals: cushions, handles, housings
export function rbox(b, x0, y0, z0, x1, y1, z1, r, col, flag = 255, soft = 0.45) {
  const lo = [x0, y0, z0], hi = [x1, y1, z1], c = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2];
  const pt = (s, ax) => [0, 1, 2].map((k) => { const v = s[k] > 0 ? hi[k] : lo[k]; return k === ax ? v : v - s[k] * r; });
  const nr = (s, ax) => { const n = [s[0] * soft * 0.58, s[1] * soft * 0.58, s[2] * soft * 0.58]; n[ax] += s[ax]; return n; };
  const face = (pts, ns) => {
    const [a, p, q] = pts, ux = p[0] - a[0], uy = p[1] - a[1], uz = p[2] - a[2], vx = q[0] - a[0], vy = q[1] - a[1], vz = q[2] - a[2];
    const d = (uy * vz - uz * vy) * (a[0] - c[0]) + (uz * vx - ux * vz) * (a[1] - c[1]) + (ux * vy - uy * vx) * (a[2] - c[2]);
    if (d < 0) { pts = pts.slice().reverse(); ns = ns.slice().reverse(); }
    if (pts.length === 4) b.quadN(pts[0], pts[1], pts[2], pts[3], ns[0], ns[1], ns[2], ns[3], col, flag); else b.triN(pts[0], pts[1], pts[2], ns[0], ns[1], ns[2], col, flag);
  };
  for (let ax = 0; ax < 3; ax++) {
    const u = (ax + 1) % 3, v = (ax + 2) % 3;
    for (const s of [-1, 1]) {
      const cs = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, q]) => { const k = [0, 0, 0]; k[ax] = s; k[u] = p; k[v] = q; return k; });
      face(cs.map((k) => pt(k, ax)), cs.map((k) => nr(k, ax)));
    }
    for (const p of [-1, 1]) for (const q of [-1, 1]) { // the four edges that run along this axis
      const a = [0, 0, 0], d = [0, 0, 0]; a[ax] = -1; d[ax] = 1; a[u] = d[u] = p; a[v] = d[v] = q;
      face([pt(a, u), pt(d, u), pt(d, v), pt(a, v)], [nr(a, u), nr(d, u), nr(d, v), nr(a, v)]);
    }
  }
  for (const i of [-1, 1]) for (const j of [-1, 1]) for (const k of [-1, 1]) { const s = [i, j, k]; face([pt(s, 0), pt(s, 1), pt(s, 2)], [nr(s, 0), nr(s, 1), nr(s, 2)]); }
}
// a thin square bar from a to c
export function bar(b, a, c, t, col, flag = 255) {
  const y = new THREE.Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2]), L = y.length(); if (L < 1e-4) return;
  y.multiplyScalar(1 / L);
  const x = new THREE.Vector3(Math.abs(y.y) > 0.9 ? 1 : 0, Math.abs(y.y) > 0.9 ? 0 : 1, 0).cross(y).normalize(), z = new THREE.Vector3().crossVectors(x, y);
  b.push(new M4().makeBasis(x, y, z).setPosition(a[0], a[1], a[2])); b.box(0, 0, 0, t, L, t, col, flag, { bottom: true }); b.pop();
}
// a round pipe through points (roll bars, exhausts)
export function pipe(b, pts, r, sides, col, flag = 255) {
  const P = pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], c = pts[Math.min(pts.length - 1, i + 1)], d = new THREE.Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2]).normalize();
    const u = new THREE.Vector3(Math.abs(d.y) > 0.9 ? 1 : 0, Math.abs(d.y) > 0.9 ? 0 : 1, 0).cross(d).normalize(), v = new THREE.Vector3().crossVectors(d, u);
    return Array.from({ length: sides + 1 }, (_, k) => { const t = (k / sides) * Math.PI * 2, cc = Math.cos(t) * r, s = Math.sin(t) * r; return [p[0] + u.x * cc + v.x * s, p[1] + u.y * cc + v.y * s, p[2] + u.z * cc + v.z * s]; });
  });
  patch(P, () => [b, col, flag], false, true);
}
// spun around the X axis: [x, radius] outline, colour per ring from colOf(i)
export function lathe(b, prof, n, colOf) {
  const P = prof.map(([x, r]) => Array.from({ length: n + 1 }, (_, k) => { const t = (k / n) * Math.PI * 2; return [x, r * Math.cos(t), r * Math.sin(t)]; }));
  patch(P, (i) => { const c = colOf(i); return c && [b, c[0], c[1]]; }, false, true);
}
export function disc(b, x, r, n, col, flag, out = 1) {
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2, c = ((k + 1) / n) * Math.PI * 2, p = [x, r * Math.cos(a), r * Math.sin(a)], q = [x, r * Math.cos(c), r * Math.sin(c)];
    if (out > 0) b.tri([x, 0, 0], p, q, col, flag); else b.tri([x, 0, 0], q, p, col, flag);
  }
}
// corners of a [z, y] outline rounded off (first/last points of an open path stay put)
export function round(pts, r, closed = true) {
  const n = pts.length, out = [];
  for (let i = 0; i < n; i++) {
    const p = pts[i], a = pts[(i + n - 1) % n], c = pts[(i + 1) % n];
    if (!closed && (i === 0 || i === n - 1)) { out.push(p); continue; }
    const ax = a[0] - p[0], ay = a[1] - p[1], cx = c[0] - p[0], cy = c[1] - p[1], la = Math.hypot(ax, ay), lc = Math.hypot(cx, cy);
    const dot = (ax * cx + ay * cy) / (la * lc || 1);
    if (dot < -0.94 || la < 1e-4 || lc < 1e-4) { out.push(p); continue; }
    const k = Math.min(r, la * 0.45, lc * 0.45), s = [p[0] + (ax / la) * k, p[1] + (ay / la) * k], e = [p[0] + (cx / lc) * k, p[1] + (cy / lc) * k];
    for (const t of [0, 0.33, 0.67, 1]) out.push([(1 - t) * (1 - t) * s[0] + 2 * t * (1 - t) * p[0] + t * t * e[0], (1 - t) * (1 - t) * s[1] + 2 * t * (1 - t) * p[1] + t * t * e[1]]);
  }
  return out;
}

// ---------------------------------------------------------------- wheels
// outer face towards +X; the right-hand ones are mirrored. Low profile tyres on sporty cars, tall ones on trucks
const RIMS = {
  steel: { cap: 1, col: 0xb9bcc2 },
  five: { n: 5, w0: 0.2, w1: 0.24, col: 0xc3c7cf, dish: 0.02 },
  star: { n: 5, w0: 0.15, w1: 0.12, twin: 0.2, col: 0xb4b8c0, dish: 0.03 },
  multi: { n: 10, w0: 0.08, w1: 0.09, col: 0xc6cad2, dish: 0.025 },
  mesh: { n: 14, w0: 0.045, w1: 0.05, col: 0xc9b06a, dish: 0.03, lip: CHROME },
  turbine: { n: 16, w0: 0.05, w1: 0.12, col: 0xbfc4cb, dish: 0.01, skew: 0.22 },
  muscle: { n: 5, w0: 0.24, w1: 0.16, col: 0x8f959e, dish: 0.045, lip: CHROME },
  black: { n: 5, w0: 0.13, w1: 0.1, twin: 0.24, col: 0x1c1d21, dish: 0.035 },
  forged: { n: 10, w0: 0.06, w1: 0.05, twin: 0.09, col: 0x2a2c31, dish: 0.05 },
  truck: { n: 6, w0: 0.24, w1: 0.2, col: 0x9da2aa, dish: 0.03 },
  wire: { wire: 1, col: CHROME },
  work: { cap: 2, col: 0xdddddd },
};
const WHEEL = {};
function wheelGeo(S, hi) {
  const key = [S.r, S.w, S.rim, S.rimCol || 0, S.tyre || 0, S.ww || 0, hi ? 1 : 0].join('|');
  if (WHEEL[key]) return WHEEL[key];
  const b = new GeoBuilder(), R = RIMS[S.rim] || RIMS.five, r = S.r, hw = S.w / 2, rr = r * (S.tyre || 0.7), n = hi ? 26 : 10, col = S.rimCol || R.col, RUB = 0x1b1b1e;
  const at = (k) => lerp(rr, r, k);
  if (hi) {
    lathe(b, [[-hw + 0.012, rr], [-hw, at(0.4)], [-hw + 0.006, at(0.78)], [-hw + 0.03, r - 0.008], [-hw + 0.06, r], [hw - 0.06, r], [hw - 0.03, r - 0.008], [hw - 0.006, at(0.78)], [hw, at(0.5)], [hw, at(0.24)], [hw - 0.012, rr]], n,
      (i) => (S.ww && (i === 7 || i === 8) ? [0xeeeeea, 255] : [i === 4 ? 0x232326 : RUB, F.RUBBER]));
    lathe(b, [[hw - 0.012, rr], [hw - 0.002, rr - 0.006], [hw - 0.012, rr - 0.018], [hw - 0.05, rr - 0.026], [-hw + 0.02, rr - 0.034]], n, (i) => [i < 2 ? R.lip || col : i === 2 ? R.lip || col : 0x55585e, F.METAL]);
    disc(b, hw - 0.17, rr - 0.03, 14, 0x101012, 255);
    if (!R.cap) { disc(b, hw - 0.12, rr * 0.72, 20, 0x8d9096, F.METAL); disc(b, hw - 0.117, rr * 0.34, 12, 0x2a2a2d, 255); }
  } else {
    lathe(b, [[-hw, rr * 0.8], [-hw + 0.02, r], [hw - 0.02, r], [hw, at(0.45)], [hw - 0.01, rr]], n, () => [RUB, F.RUBBER]);
    if (R.cap || R.wire) disc(b, hw - 0.01, rr, n, col, F.METAL); else disc(b, hw - 0.05, rr, n, 0x161618, 255);
  }
  const xo = hw - 0.02, xh = xo - (R.dish || 0), r0 = rr * 0.16, r1 = rr - 0.012;
  if (R.cap && hi) { // pressed steel with a hubcap: a dome with slots round the edge
    disc(b, hw - 0.055, rr - 0.02, 20, 0x3a3c40, F.METAL);
    lathe(b, [[xo - 0.03, rr * 0.9], [xo - 0.004, rr * 0.82], [xo - 0.002, rr * 0.55], [xo + 0.012, rr * 0.4], [xo + 0.02, rr * 0.16], [xo + 0.021, 0.001]].map(([x, q]) => [x, q]), 20, () => [col, F.METAL]);
    for (let k = 0; k < (R.cap === 2 ? 8 : 12); k++) {
      const a = (k / (R.cap === 2 ? 8 : 12)) * Math.PI * 2; b.push(RX(a));
      b.quad([xo + 0.001, rr * 0.6, -0.013], [xo - 0.0005, rr * 0.79, -0.018], [xo - 0.0005, rr * 0.79, 0.018], [xo + 0.001, rr * 0.6, 0.013], 0x202124, 255); b.pop();
    }
  } else if (R.wire && hi) {
    for (let k = 0; k < 28; k++) {
      const a = (k / 28) * Math.PI * 2, d = k % 2 ? 0.35 : -0.35;
      bar(b, [xo, rr * 0.17 * Math.cos(a), rr * 0.17 * Math.sin(a)], [xo - 0.03, r1 * Math.cos(a + d), r1 * Math.sin(a + d)], 0.006, CHROME, F.METAL);
    }
    lathe(b, [[xo - 0.02, rr * 0.22], [xo + 0.02, rr * 0.2], [xo + 0.045, rr * 0.1], [xo + 0.046, 0.001]], 12, () => [CHROME, F.METAL]);
  } else if (R.n) {
    const one = (a, w0, w1, skew) => {
      b.push(RX(a));
      const f = (y, z, x) => [x, y, z], th = 0.03, z1 = skew * rr, A = f(r0, -w0 * rr / 2, xh), B = f(r0, w0 * rr / 2, xh), C = f(r1, z1 + w1 * rr / 2, xo), D = f(r1, z1 - w1 * rr / 2, xo), k = (p) => [p[0] - th, p[1], p[2]];
      b.quad(A, D, C, B, col, F.METAL);
      if (hi) { const dk = 0x6d7178; b.quad(k(A), k(D), D, A, R.col === 0x1c1d21 ? 0x101113 : dk, F.METAL); b.quad(B, C, k(C), k(B), R.col === 0x1c1d21 ? 0x101113 : dk, F.METAL); }
      b.pop();
    };
    for (let k = 0; k < R.n; k++) {
      const a = (k / R.n) * Math.PI * 2;
      if (!hi && R.n > 8 && k % 2) continue;
      if (R.twin) { one(a - R.twin * 0.25, R.w0, R.w1, -R.twin * 0.7); one(a + R.twin * 0.25, R.w0, R.w1, R.twin * 0.7); }
      else one(a, hi ? R.w0 : R.w0 * 1.6, hi ? R.w1 : R.w1 * 1.6, R.skew || 0);
    }
    lathe(b, [[xh - 0.02, rr * 0.24], [xh + 0.004, rr * 0.21], [xh + 0.01, rr * 0.13], [xh + 0.011, 0.001]], hi ? 14 : 6, (i) => [i === 2 ? 0x1b1c20 : col, F.METAL]);
    if (hi) for (let k = 0; k < 5; k++) { const a = (k / 5 + 0.1) * Math.PI * 2; b.push(RX(a)); b.cyl(xh, rr * 0.175, 0, 0.008, 0.012, 7, 0x909399, F.METAL, 'x'); b.pop(); }
  }
  return (WHEEL[key] = { L: b.build(), R: mirror(b).build(), key });
}

// ---------------------------------------------------------------- steering wheels (their own mesh, so they turn)
const STEER = {};
export function steerGeo(style) {
  if (STEER[style]) return STEER[style];
  const b = new GeoBuilder(), R = style === 'truck' ? 0.215 : style === 'classic' ? 0.195 : 0.178, t = style === 'classic' ? 0.011 : 0.0155, col = style === 'classic' ? 0x3a2418 : 0x151517, n = 26;
  const P = Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * Math.PI * 2; return Array.from({ length: 8 }, (_, j) => { const p = (j / 7) * Math.PI * 2, q = R + t * Math.cos(p); return [q * Math.cos(a), q * Math.sin(a) * (style === 'sport' && Math.sin(a) < -0.8 ? 0.93 : 1), t * Math.sin(p)]; }); });
  patch(P, () => [b, col, 255], false, true);
  if (style === 'classic') {
    for (const a of [0, Math.PI, -Math.PI / 2]) { b.push(RZ(a)); b.boxMM(0.03, -0.012, -0.004, R, 0.012, 0.004, CHROME, F.METAL, { bottom: true }); b.pop(); }
    b.cyl(0, 0, -0.022, 0.045, 0.03, 14, CHROME, F.METAL, 'z'); b.cyl(0, 0, -0.03, 0.026, 0.01, 12, 0x7a1f2b, 255, 'z');
  } else {
    rbox(b, -0.062, -0.05, -0.03, 0.062, 0.05, 0.02, 0.018, col);
    for (const s of [1, -1]) rbox(b, s > 0 ? 0.05 : -R, -0.022, -0.01, s > 0 ? R : -0.05, 0.022, 0.01, 0.006, 0x26272b);
    rbox(b, -0.02, -R * 0.94, -0.01, 0.02, -0.04, 0.01, 0.006, style === 'sport' ? 0x9a9da3 : 0x26272b, style === 'sport' ? F.METAL : 255);
    b.boxMM(-0.012, -0.012, -0.033, 0.012, 0.012, -0.03, 0xc9ccd2, F.METAL, { bottom: true });
    for (const s of [1, -1]) b.boxMM(s * 0.09 - 0.016, -0.012, -0.013, s * 0.09 + 0.016, 0.012, -0.01, 0x4a4c52, 255, { bottom: true });
    if (style === 'sport') b.boxMM(-0.012, R - 0.02, -0.018, 0.012, R + 0.018, 0.018, 0xc01822, 255, { bottom: true });
  }
  const g = b.build(); g.userData = { R };
  return (STEER[style] = g);
}
export const steerR = (style) => (style === 'truck' ? 0.215 : style === 'classic' ? 0.195 : 0.178);

// ================================================================ the car itself
const SP = [[0, 0.075], [0.06, 0.03], [0.2, 0.004], [0.42, 0], [0.62, 0.006], [0.72, 0.004], [0.76, 0.02], [0.9, 0.04], [0.965, 0.062], [1, 0.1]];
const FP = [[0, 0.12], [0.08, 0.04], [0.25, 0], [0.45, 0.004], [0.6, 0.03], [0.85, 0.085], [0.95, 0.13], [1, 0.19]];
const RP = [[0, 0.12], [0.1, 0.03], [0.3, 0], [0.5, 0.01], [0.62, 0.035], [0.9, 0.05], [0.97, 0.075], [1, 0.12]];
const ROWS = [0, 0.05, 0.13, 0.142, 0.27, 0.42, 0.56, 0.66, 0.72, 0.76, 0.83, 0.9, 0.95, 0.98, 1], JD = 3; // JD: the door's bottom edge
const ROWSM = [0, 0.06, 0.25, 0.5, 0.7, 0.76, 0.9, 0.97, 1];
const ROWSL = [0, 0.1, 0.45, 0.72, 0.78, 0.94, 1];
const G2 = 0.0045; // half a panel gap

// detail 2: everything · 1: a few car lengths away (one piece, simple cabin) · 0: far away (dark windows, no cabin)
function buildCar(name, detail) {
  const hi = detail > 0, full = detail > 1;
  const S = Object.assign({ sill: 0.2, r: 0.33, w: 0.22, rim: 'five', noseD: 0.62, noseN: 5, tailD: 0.4, tailN: 6, tf: 0.04, tr: 0.03, rc: 0.045, hc: 0.05, dc: 0.03, wb: 0.12, wt: 0.05, rwb: 0.08, rwt: 0.03, ap: 0.07, cp: 0.12,
    adF: 0.03, adR: 0.035, frame: 0.028, rail: 0.05, rec: 0.2, sx: 0.4, int: [0x26262a, 0x3a3a40, 0x19191c], tint: 0x1b2633, gap: 0.075, flare: 0.012, bot: 0.1 }, SPECS[name]);
  const W2 = S.W / 2, L2 = S.L / 2, Wf = W2 * (1 - S.tf), Wr = W2 * (1 - S.tr);
  const sp = spline(S.sp || SP), fp = spline(S.fp || FP), rp = spline(S.rp || RP), belt = spline(S.belt);
  const B = new GeoBuilder(), A = new GeoBuilder(), GL = new GeoBuilder();        // half body, whole-car extras, half glass
  const D = [0, 1].map(() => ({ b: new GeoBuilder(), g: new GeoBuilder() }));    // front + rear door on the driver's side
  const labels = [], glassTo = (g) => (hi ? g : B), GF = F.GLASS;

  // ---- plan: from the middle of the nose, round the front corner, down the side, round the tail
  const loop = [];
  const N1 = full ? 30 : hi ? 20 : 12;
  for (let i = 0; i <= N1; i++) { const a = (i / N1) * Math.PI / 2; loop.push([Wf * Math.sin(a) ** (2 / S.noseN), L2 - S.noseD + S.noseD * Math.cos(a)]); }
  const zF = L2 - S.noseD, zR = -(L2 - S.tailD), waist = S.waist || 0;
  const half = (z) => W2 * (1 - S.tf * ss(S.fz, zF, z) - S.tr * ss(S.rz, zR, z) - waist * Math.exp(-(((z - (S.fz + S.rz) / 2) / 0.7) ** 2)));
  for (let i = 1; i < 40; i++) { const z = lerp(zF, zR, i / 40); loop.push([half(z), z]); }
  for (let i = N1; i >= 0; i--) { const a = (i / N1) * Math.PI / 2; loop.push([Wr * Math.sin(a) ** (2 / S.tailN), -(L2 - S.tailD + S.tailD * Math.cos(a))]); }
  const Q = [0];
  for (let i = 1; i < loop.length; i++) Q[i] = Q[i - 1] + Math.hypot(loop[i][0] - loop[i - 1][0], loop[i][1] - loop[i - 1][1]);
  const QL = Q[Q.length - 1];
  const nrm = loop.map((p, i) => {
    if (i === 0) return [0, 1]; if (i === loop.length - 1) return [0, -1];
    const a = loop[i - 1], c = loop[i + 1], tx = c[0] - a[0], tz = c[1] - a[1], l = Math.hypot(tx, tz) || 1;
    return [-tz / l, tx / l]; // walking nose -> tail down the +X side, outwards is to the right
  });
  const plan = (q) => {
    q = clamp(q, 0, QL); let i = 0, j = Q.length - 1; while (j - i > 1) { const m = (i + j) >> 1; if (Q[m] <= q) i = m; else j = m; }
    const t = (q - Q[i]) / (Q[j] - Q[i] || 1); let nx = lerp(nrm[i][0], nrm[j][0], t), nz = lerp(nrm[i][1], nrm[j][1], t); const l = Math.hypot(nx, nz) || 1;
    return { x: lerp(loop[i][0], loop[j][0], t), z: lerp(loop[i][1], loop[j][1], t), nx: nx / l, nz: nz / l };
  };
  const iF = N1, iR = loop.length - 1 - N1;                                       // where the straight side starts and ends
  const qz = (z) => { let i = 0, j = loop.length - 1; while (j - i > 1) { const m = (i + j) >> 1; if (loop[m][1] >= z) i = m; else j = m; } const t = clamp((loop[i][1] - z) / (loop[i][1] - loop[j][1] || 1), 0, 1); return lerp(Q[i], Q[j], t); };
  const sillAt = (n) => (n.nz > 0 ? lerp(S.sill, S.sillF || S.sill, n.nz * n.nz) : lerp(S.sill, S.sillR || S.sill + 0.06, n.nz * n.nz));
  const RA = (z) => { // height of the wheel arch over z (0 = no arch here)
    let y = 0;
    for (const [az, k] of [[S.fz, S.archF || 1], [S.rz, S.archR || 1]]) {
      const R = (S.r + S.gap) * 1.02, u = Math.abs(z - az) / R;
      if (u < 1) y = Math.max(y, S.sill + (S.r + (S.r + S.gap) * k - S.sill) * (1 - u ** 2.5) ** (1 / 2.2));
    }
    return Math.min(y, belt(z) - 0.07);
  };
  const skin = (q, y, off = 0) => {
    const n = plan(q), sl = sillAt(n), t = clamp((y - sl) / (belt(n.z) - sl), 0, 1), w = ss(0.25, 0.95, Math.abs(n.nz));
    let ins = lerp(sp(t), n.nz > 0 ? fp(t) : rp(t), w);
    if (w < 0.6 && S.flare) for (const az of [S.fz, S.rz]) { const d = Math.hypot(n.z - az, (y - S.r) * 0.95) - (S.r + S.gap); if (d > -0.02) ins -= S.flare * Math.exp(-((d / 0.07) ** 2)); }
    if (S.hip && w < 0.6) ins -= S.hip * Math.exp(-(((n.z - S.rz) / 0.55) ** 2)) * ss(0.35, 0.8, t) * (1 - ss(0.86, 1, t));
    ins -= off;
    return [Math.max(0, n.x - n.nx * ins), y, n.z - n.nz * ins];
  };

  // ---- the glasshouse: side glass leans in from the belt line to the roof edge
  const zm = (S.rf + S.rr) / 2, hr = Math.max(0.05, (S.rf - S.rr) / 2);
  const yRail = (z) => S.yr - (z > zm ? S.adF * ((z - zm) / hr) ** 2 : S.adR * ((z - zm) / hr) ** 2);
  const xb = (z) => skin(qz(z), belt(z))[0];
  const xg = (z, y) => { const v = clamp((y - belt(z)) / (S.yr - belt(z)), 0, 1.05); return lerp(xb(z), S.xr - (S.xt || 0) * Math.max(0, (Math.abs(z - zm) - hr * 0.4) / hr) ** 2, v ** 1.12); };
  const wsz = (v) => lerp(S.cf, S.rf, v), wsy = (v) => lerp(belt(S.cf), yRail(S.rf), v) + (S.wsBow === undefined ? 0.025 : S.wsBow) * Math.sin(Math.PI * v);
  const rwz = (v) => lerp(S.cr, S.rr, v), rwy = (v) => lerp(belt(S.cr), yRail(S.rr), v) + (S.rwBow === undefined ? 0.025 : S.rwBow) * Math.sin(Math.PI * v);
  const topLine = (z) => (z > S.rf ? wsy(clamp((S.cf - z) / (S.cf - S.rf), 0, 1)) : z < S.rr ? rwy(clamp((z - S.cr) / (S.rr - S.cr || 1e-3), 0, 1)) : yRail(z));
  const slope = (z) => clamp(Math.abs(topLine(z + 0.01) - topLine(z - 0.01)) / 0.02, 0, 3.2);
  const under = (z, ins) => topLine(z) - ins * Math.sqrt(1 + slope(z) ** 2);
  const seg = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => lerp(a, b, i / n));
  const opening = (z0, z1, ins, y0, r) => { // the outline of a window opening from z0 to z1, corners rounded, as a path from its bottom rear corner round to its bottom front corner
    const ok = (z) => under(z, ins) - belt(z) - y0 > 0.09;
    let a = z0, c = z1; while (c > a && !ok(c)) c -= 0.02; while (a < c && !ok(a)) a += 0.02;
    if (c - a < 0.08) return null;
    const zs = seg(a, c, full ? 12 : hi ? 7 : 5); for (const k of [S.rf, S.rr]) if (k > a + 0.03 && k < c - 0.03) zs.push(k);
    zs.sort((p, q) => p - q);
    return round([[a, belt(a) + y0], ...zs.map((z) => [z, under(z, ins)]), [c, belt(c) + y0]], r, false);
  };
  const g3 = (p, off = 0) => { const e = 0.01, z = p[0], y = p[1], x = xg(z, y), fy = (xg(z, y + e) - x) / e, fz = (xg(z + e, y) - x) / e, l = Math.hypot(1, fy, fz), n = [1 / l, -fy / l, -fz / l]; return { p: [x + n[0] * off, y + n[1] * off, z + n[2] * off], n }; };
  const sheet = (b, outline, holes, off, col, flag, inside = false) => { // a flat cut-out laid on the side of the glasshouse
    const V = (l) => l.map((p) => new THREE.Vector2(p[0], p[1])), pts = outline.concat(...holes), tris = THREE.ShapeUtils.triangulateShape(V(outline), holes.map(V));
    const P = pts.map((p) => g3(p, off));
    for (let [i, j, k] of tris) {
      const c = (pts[j][0] - pts[i][0]) * (pts[k][1] - pts[i][1]) - (pts[j][1] - pts[i][1]) * (pts[k][0] - pts[i][0]); // > 0: anticlockwise in (z, y) = facing -x
      if ((c > 0) !== inside) [j, k] = [k, j];
      const s = (n) => (inside ? [-n[0], -n[1], -n[2]] : n);
      b.triN(P[i].p, P[j].p, P[k].p, s(P[i].n), s(P[j].n), s(P[k].n), col, flag);
    }
  };

  // ---- side stations: evenly spaced, plus the arches and both edges of every panel gap
  const four = S.e0 !== undefined, st = new Set();
  const addZ = (z) => { if (z < zF - 0.005 && z > zR + 0.005) st.add(+qz(z).toFixed(4)); };
  for (const f of full ? [0, 0.18, 0.36, 0.52, 0.66, 0.77, 0.86, 0.93, 0.975, 1] : hi ? [0, 0.35, 0.65, 0.82, 0.93, 1] : [0, 0.45, 0.8, 0.95, 1]) {
    const q = (i0, i1, W) => { let a = i0, b = i1; for (let k = 0; k < 30; k++) { const m = (a + b) / 2; if (plan(m).x < f * W) a = m; else b = m; } return (a + b) / 2; };
    st.add(+q(0, Q[iF], Wf).toFixed(4)); st.add(+q(QL, Q[iR], Wr).toFixed(4));
  }
  st.add(+Q[iF].toFixed(4)); st.add(+Q[iR].toFixed(4)); st.add(0); st.add(+QL.toFixed(4));
  const keep = new Set();
  for (const az of [S.fz, S.rz]) {
    const R = (S.r + S.gap) * 1.02, n = full ? 14 : hi ? 9 : 6;
    for (let i = 0; i <= n; i++) { const u = Math.cos((i / n) * Math.PI), z = az + R * Math.sign(u) * Math.abs(u) ** 0.8; addZ(z); }
    for (const s of [1, -1]) { addZ(az + s * (R + 0.002)); addZ(az + s * (R - 0.0005)); }
  }
  const lines = full && S.d1 !== undefined ? (four ? [S.d1, S.d0, S.e0] : [S.d1, S.d0]) : [];
  for (const z of lines) for (const s of [1, -1]) { const q = +qz(z + s * G2).toFixed(4); st.add(q); keep.add(q); }
  for (const z of seg(zR + 0.15, zF - 0.15, full ? 16 : hi ? 8 : 5)) addZ(z);
  let qs = [...st].sort((a, b) => a - b);
  qs = qs.filter((q, i) => keep.has(q) || i === 0 || i === qs.length - 1 || !(hi && [...keep].some((k) => Math.abs(k - q) < 0.02)));
  const rows = full ? ROWS : hi ? ROWSM : ROWSL, nI = qs.length, nJ = rows.length;
  const zq = qs.map((q) => plan(q)), yb = zq.map((n) => (Math.abs(n.nx) > 0.75 ? Math.max(sillAt(n), RA(n.z)) : sillAt(n)));
  const pt = (i, j, off) => skin(qs[i], lerp(yb[i], belt(zq[i].z), rows[j]), off);
  const P = qs.map((_, i) => rows.map((__, j) => pt(i, j, 0)));
  const doorOf = (z) => (!lines.length ? -1 : z > S.d0 + G2 && z < S.d1 - G2 ? 0 : four && z > S.e0 + G2 && z < S.d0 - G2 ? 1 : -1);
  const inGap = (z) => lines.some((l) => Math.abs(z - l) <= G2);
  const mid = (i) => (zq[i].z + zq[i + 1].z) / 2, side = (i) => Math.abs(zq[i].nx) > 0.75;
  const doorBottom = (z) => { const n = plan(qz(z)), b0 = Math.max(sillAt(n), RA(z)); return lerp(b0, belt(z), ROWS[JD]); };
  const colOf = S.paintOf || (() => [0xffffff, F.PAINT]);
  patch(P, (i, j) => {
    const z = mid(i), sd = side(i), d = sd ? doorOf(z) : -1, c = colOf(z, rows[j], sd ? 'S' : zq[i].nz > 0 ? 'F' : 'R');
    const low = S.clad && rows[j + 1] <= S.clad;                                       // unpainted lower cladding
    const col = low ? 0x222226 : c[0], fl = low ? 255 : c[1];
    if (full && sd && lines.length && z > lines[lines.length - 1] - G2 && z < S.d1 + G2) {
      if (j === JD - 1 && (d >= 0 || inGap(z))) return null;
      if (j >= JD && inGap(z)) return null;
      if (j >= JD && d >= 0) return [D[d].b, col, fl];
    }
    return [B, col, fl];
  }, true);

  // ---- wheel arches: a rolled lip, then the dark well behind it
  for (const az of [S.fz, S.rz]) {
    const R = (S.r + S.gap) * 1.02, id = []; for (let i = 0; i < nI; i++) if (side(i) && Math.abs(zq[i].z - az) < R + 0.003) id.push(i);
    const e = id.map((i) => P[i][0]), lip = e.map((p) => [p[0] - 0.03, p[1], p[2]]), deep = e.map((p) => [Math.max(0.1, W2 - S.w - 0.17), p[1] + 0.03, p[2]]);
    { const c = colOf(az, 0.5, 'S')[0], dk = ((c >> 17) & 0x7f) << 16 | ((c >> 9) & 0x7f) << 8 | ((c >> 1) & 0x7f); strip2(B, e, lip, S.arch || dk, S.arch ? 255 : F.PAINT); } strip2(B, lip, deep, 0x0b0b0c);
    for (let i = 1; i < deep.length - 1; i++) quad2(B, [deep[0][0], S.sill, az], deep[i], deep[i + 1], [deep[0][0], S.sill, az], 0x09090a);
    if (S.arch) { // black plastic arch extensions
      const o = id.map((i) => skin(qs[i], yb[i] + 0.055, 0.016)), o2 = id.map((i) => skin(qs[i], yb[i], 0.024)); strip2(B, o, o2, S.arch); strip2(B, o2, e, S.arch);
    }
  }
  // the underside, held clear of the wheels
  for (let i = 0; i < nI - 1; i++) {
    const u = (k) => { const p = P[k][0], n = zq[k], w = side(k) && RA(n.z) > 0 ? Math.min(p[0], W2 - S.w - 0.17) : p[0]; return [w, sillAt(n) + 0.012, p[2]]; }, a = u(i), c = u(i + 1);
    if (Math.abs(a[2] - c[2]) > 1e-4) quad2(B, [0, a[1], a[2]], a, c, [0, c[1], c[2]], 0x0d0d0e);
  }

  // ---- windscreen, back window, roof (half of each)
  const us = full ? [0, 0.22, 0.44, 0.64, 0.8] : hi ? [0, 0.35, 0.7] : [0, 0.5];
  const screen = (front) => {
    const zz = front ? wsz : rwz, yy = front ? wsy : rwy, zb = front ? S.cf : S.cr, zt = front ? S.rf : S.rr, s = front ? 1 : -1, bow = front ? S.wb : S.rwb, bt = front ? S.wt : S.rwt, cr = front ? S.hc : S.dc, ap = front ? S.ap : S.cp;
    const uA = 1 - ap / xg(zb, belt(zb)), U = [...us.map((u) => u * uA), uA, 1], V = full ? [0, 0.045, 0.2, 0.4, 0.6, 0.8, 0.95, 1] : [0, 0.045, 0.5, 0.95, 1];
    const at = (u, v) => [u * xg(zz(v), yy(v)), yy(v) + lerp(cr * (1 - u * u), S.rc * (1 - Math.abs(u) ** 2.6), v), zz(v) + s * lerp(bow, bt, v) * (1 - u * u)];
    const G = U.map((u) => V.map((v) => at(u, v)));
    const solid = !front && S.rearPanel;
    patch(G, (i, j) => {
      if (!solid && i < U.length - 2 && j > 0 && j < V.length - 2) return [glassTo(GL), front ? S.tint : S.tintR || S.tint, GF];
      if (j === 0 && !solid) return [B, BLACK, 255];
      return front && S.blackA ? [B, 0x101012, F.PAINT] : [B, ...colOf(zz(0.5), 1, front ? 'A' : 'C')];
    }, front);
    if (hi) { const I = U.map((u) => V.map((v) => { const p = at(u, v); return [p[0] * 0.97, p[1] - 0.02, p[2] - s * 0.03]; })); patch(I, (i, j) => (!solid && i < U.length - 2 && j < V.length - 2 ? null : [B, 0x232326, 255]), !front); }
    return at;
  };
  const wsAt = screen(true), rwAt = screen(false);
  const roofAt = (u, w) => { const z0 = lerp(S.rr, S.rf, w), z = z0 + lerp(-S.rwt, S.wt, w) * (1 - u * u); return [u * xg(z0, yRail(z0)), yRail(z0) + S.rc * (1 - Math.abs(u) ** 2.6), z]; };
  const RU = full ? [0, 0.25, 0.5, 0.7, 0.85, 0.94, 1] : hi ? [0, 0.35, 0.7, 0.9, 1] : [0, 0.6, 0.9, 1], RW = seg(0, 1, full ? 8 : hi ? 5 : 3);
  const pano = S.pano;
  patch(RU.map((u) => RW.map((w) => roofAt(u, w))), (i, j) => (pano && RU[i + 1] <= 0.71 && RW[j] >= pano[0] - 0.001 && RW[j + 1] <= pano[1] + 0.001 ? [B, 0x0c0d11, F.METAL] : [B, ...(S.roofCol || colOf(zm, 1, 'T'))]), false);
  if (hi) patch(RU.map((u) => RW.map((w) => { const p = roofAt(u, w); return [p[0] * 0.965, p[1] - 0.035, p[2]]; })), () => [B, S.liner || 0x3b3a3c, 255], true);

  // ---- the sides of the glasshouse
  {
    const zs0 = [];
    for (let i = 0; i <= 8; i++) zs0.push([rwz(i / 8), rwy(i / 8)]);
    for (const z of seg(S.rr, S.rf, 8).slice(1)) zs0.push([z, yRail(z)]);
    for (let i = 7; i >= 0; i--) zs0.push([wsz(i / 8), wsy(i / 8)]);
    const holes = [], notches = [], black = S.chromeTrim ? [CHROME, F.METAL] : [0x0e0e10, 255], fr = S.frame;
    const win = (z0, z1, b, g, y0 = 0, solid = false) => { // a window in its frame: black (or chrome) surround, then the glass
      const o = opening(z0, z1, S.rail, y0, 0.045), h = o && opening(z0 + fr, z1 - fr, S.rail + fr, y0 + 0.014, 0.04);
      if (solid && o) { sheet(b, o, [], 0.001, 0xffffff, F.PAINT); if (full) sheet(b, o, [], -0.04, 0x232428, 255, true); return o; }
      if (!o || !h) return o;
      sheet(b, o, [h], hi ? 0.001 : 0.004, ...black); if (hi) sheet(b, o, [h], -0.028, 0x0e0e10, 255, true);
      sheet(glassTo(g), h, [], hi ? -0.006 : 0.004, S.tintS || S.tint, GF);
      return o;
    };
    if (S.d1 !== undefined) {
      const bp = S.bp === undefined ? 0.04 : S.bp;
      const o = win(S.d0 + bp, S.d1 + 0.02, full ? D[0].b : B, full ? D[0].g : GL); if (o) notches.push(o);
      if (four) { const o2 = win(Math.max(S.e0 + 0.02, S.wz0 === undefined ? -99 : S.wz0), S.d0 - bp, full ? D[1].b : B, full ? D[1].g : GL, 0, S.panelDoor); if (o2) notches.push(o2); }
    }
    for (const [z0, z1] of S.wins || []) { const o = win(z0, z1, B, GL, 0.022); if (o) holes.push(o); }
    const base = []; // the belt line from front to back, stepping up round every door opening
    notches.sort((a, b) => b[0][0] - a[0][0]);
    base.push([S.cf, belt(S.cf)]);
    for (const n of notches) base.push(...n.slice().reverse());
    base.push([S.cr, belt(S.cr)]);
    // points along the belt between the notches so the edge follows it
    const out = [];
    for (let i = 0; i < base.length; i++) { out.push(base[i]); const a = base[i], c = base[i + 1]; if (c && a[0] - c[0] > 0.12 && Math.abs(a[1] - belt(a[0])) < 1e-3 && Math.abs(c[1] - belt(c[0])) < 1e-3) for (const z of seg(a[0], c[0], 4).slice(1, -1)) out.push([z, belt(z)]); }
    const outline = zs0.concat(out.slice(1, -1));
    sheet(B, outline, holes, 0, ...(S.pillar || colOf(zm, 1, 'P')));
    if (hi) {
      sheet(B, outline, holes, -0.05, S.liner || 0x3b3a3c, 255, true);
      for (const o of notches.concat(holes)) strip2(B, o.map((p) => g3(p).p), o.map((p) => g3(p, -0.05).p), 0x18181a);
    }
  }

  // ---- bonnet and boot lid: filled in between the belt line, the glass and the middle of the car
  const lid = (front) => {
    const zb = front ? S.cf : S.cr, at = front ? wsAt : rwAt, qA = qz(zb), qE = front ? 0 : QL;
    let qC = front ? Q[iF] : Q[iR]; for (let k = 0; k < 60; k++) { if (Math.abs(plan(qC).nz) > 0.62) break; qC += (front ? -1 : 1) * 0.02; }
    const edge = (q) => { const p = plan(q); return skin(q, belt(p.z)); }, c0 = (u) => at(u, 0), c1 = (u) => edge(lerp(qE, qC, u)), d1 = (v) => edge(lerp(qA, qC, v));
    const a0 = c0(0), a1 = c1(0), crown = front ? S.crown || 0.035 : S.crownR || 0.015, d0 = (v) => [0, lerp(a0[1], a1[1], v) + crown * Math.sin(Math.PI * v ** 0.9), lerp(a0[2], a1[2], v)];
    const p00 = c0(0), p10 = c0(1), p01 = c1(0), p11 = c1(1);
    return (u, v) => {
      const o = [0, 1, 2].map((k) => (1 - v) * c0(u)[k] + v * c1(u)[k] + (1 - u) * d0(v)[k] + u * d1(v)[k] - ((1 - u) * (1 - v) * p00[k] + u * (1 - v) * p10[k] + (1 - u) * v * p01[k] + u * v * p11[k]));
      const bump = front ? S.bulge : S.bulgeR; if (bump) o[1] += bump(u, v);
      return o;
    };
  };
  const hood = lid(true), deck = S.bed ? null : lid(false);
  const LU = full ? [0, 0.12, 0.24, 0.36, 0.5, 0.64, 0.78, 0.9, 1] : hi ? [0, 0.25, 0.5, 0.78, 1] : [0, 0.4, 0.75, 1], LV = full ? [0, 0.04, 0.12, 0.25, 0.4, 0.55, 0.7, 0.82, 0.91, 0.97, 1] : hi ? [0, 0.04, 0.25, 0.5, 0.75, 0.92, 1] : [0, 0.25, 0.6, 0.9, 1];
  patch(LU.map((u) => LV.map((v) => hood(u, v))), (i, j) => (j === 0 && hi ? [B, BLACK, 255] : [B, ...(S.hoodCol || colOf(S.fz, 1, 'H'))]), false);
  if (deck) patch(LU.map((u) => LV.map((v) => deck(u, v))), () => [B, ...colOf(S.rz, 1, 'D')], true);
  const lidStrip = (f, pts, w, col, flag, up = 0.004) => { // a line drawn on the bonnet or boot: pts = [[u, v], ...]
    for (let i = 0; i < pts.length - 1; i++) {
      const [u0, v0] = pts[i], [u1, v1] = pts[i + 1], n = Math.max(1, Math.round(Math.hypot(u1 - u0, v1 - v0) * 9)), A0 = [], B0 = [];
      for (let k = 0; k <= n; k++) { const u = lerp(u0, u1, k / n), v = lerp(v0, v1, k / n), across = Math.abs(v1 - v0) > Math.abs(u1 - u0), p = f(across ? u - w / 2 : u, across ? v : v - w / 2), q = f(across ? u + w / 2 : u, across ? v : v + w / 2); p[1] += up; q[1] += up; A0.push(p); B0.push(q); }
      strip2(B, A0, B0, col, flag);
    }
  };

  // ---- things laid on the skin: lights, grilles, trims. face 'F' / 'R': [metres from the middle, y0, y1], 'S': [z, y0, y1]
  const toQ = (face, p) => (face === 'F' ? p : face === 'R' ? QL - p : qz(p));
  const onSkin = (face, shape, off, col, flag = 255, o = {}) => {
    if (o.hi && !full) return;
    const pts = shape.map(([p, a, c]) => [toQ(face, p), a, c]).sort((a, b) => a[0] - b[0]); if (!full) off = off * 2 + 0.012;
    const list = new Set(pts.map((p) => p[0])), step = full ? 0.07 : hi ? 0.13 : 0.3;
    for (let i = 0; i < pts.length - 1; i++) { const n = Math.max(1, Math.ceil((pts[i + 1][0] - pts[i][0]) / step)); for (let k = 1; k < n; k++) list.add(lerp(pts[i][0], pts[i + 1][0], k / n)); }
    if (face === 'S') for (const az of [S.fz, S.rz]) { const R = (S.r + S.gap) * 1.02, n = full ? 16 : 6; for (let i = 0; i <= n; i++) { const u = Math.cos((i / n) * Math.PI), q = qz(az + (R + 0.001) * Math.sign(u) * Math.abs(u) ** 0.8); if (q > pts[0][0] && q < pts[pts.length - 1][0]) list.add(q); } }
    if (face === 'S') for (const z of lines) for (const s of [1, -1]) { const q = qz(z + s * G2); if (q > pts[0][0] && q < pts[pts.length - 1][0]) list.add(q); }
    const ql = [...list].sort((a, b) => a - b), yr = (q) => { let i = 0; while (i < pts.length - 2 && q > pts[i + 1][0]) i++; const t = clamp((q - pts[i][0]) / (pts[i + 1][0] - pts[i][0] || 1), 0, 1); return [lerp(pts[i][1], pts[i + 1][1], t), lerp(pts[i][2], pts[i + 1][2], t)]; };
    let mh = 0; for (const p of pts) mh = Math.max(mh, p[2] - p[1]);
    const nj = Math.max(1, Math.ceil(mh / (full ? 0.05 : 0.2)));
    off += full ? 0.004 : 0;
    const cutA = (q, y) => { if (face !== 'S') return y; const a = RA(plan(q).z); return a ? Math.max(y, a + 0.004) : y; };
    const g = ql.map((q) => { const [y0, y1] = yr(q), a = cutA(q, y0); return seg(a, Math.max(a, y1), nj).map((y) => skin(q, y, off)); });
    const to = (i) => { if (face !== 'S') return B; const z = plan((ql[i] + ql[i + 1]) / 2).z; if (inGap(z)) return null; const d = doorOf(z); return d >= 0 && g[i][0][1] > doorBottom(z) - 0.03 ? D[d].b : B; };
    const thin = (i) => g[i][nj][1] - g[i][0][1] < 0.002 && g[i + 1][nj][1] - g[i + 1][0][1] < 0.002;
    patch(g, (i) => { const b = to(i); return b && !thin(i) && [b, col, flag]; }, true);
    if (o.thick) { // give it depth: a moulding, a bumper bar, a splitter
      for (const [j, fl] of [[nj, false], [0, true]]) patch(g.map((r, i) => [skin(ql[i], r[j][1], -0.01), r[j]]), (i) => { const b = to(i); return b && !thin(i) && [b, col, flag]; }, fl);
      for (const i of [0, ql.length - 1]) quad2(B, g[i][0], g[i][nj], skin(ql[i], g[i][nj][1], -0.01), skin(ql[i], g[i][0][1], -0.01), col, flag);
    }
  };
  const frameOn = (face, p, y, fwd = 0.35) => { // a local frame on the skin, z pointing out of it
    const q = toQ(face, p), n = plan(q), c = skin(q, y), z = new THREE.Vector3(n.nx, 0, n.nz); if (face !== 'S') z.lerp(new THREE.Vector3(0, 0, face === 'F' ? 1 : -1), fwd).normalize();
    const y1 = new THREE.Vector3(0, 1, 0), x = new THREE.Vector3().crossVectors(y1, z);
    return new M4().makeBasis(x, y1, z).setPosition(c[0], c[1], c[2]);
  };
  const lamp = (face, p, y, r, o = {}) => { // a round light: bezel, reflector, lens
    B.push(frameOn(face, p, y, o.fwd)); const n = full ? 18 : 8, d = o.d || 0.02;
    if (o.ring !== 0 && full) { B.cyl(0, 0, d - 0.05, r + 0.012, 0.05, n, o.ring || CHROME, F.METAL, 'z'); B.cyl(0, 0, d - 0.001, r + 0.001, 0.003, n, 0x1a1b1f, F.METAL, 'z'); }
    B.cyl(0, 0, d - 0.03, r * (o.k || 0.82), 0.034, n, o.col || HEAD, o.flag || F.EMIT, 'z'); if (o.core && full) B.cyl(0, 0, d - 0.01, r * 0.35, 0.018, 10, o.core, F.EMIT, 'z');
    B.pop();
  };
  const label = (z, y, str, h, col, flag = 255, door = -1, off = 0.014) => labels.push({ z, y, str, h, col, flag, door, off });
  const K = { S, B, A, GL, D, hi: full, skin, plan, qz, belt, xg, xb, hood, deck, roofAt, wsAt, rwAt, onSkin, lamp, lidStrip, label, frameOn, rbox, bar, pipe, lerp, seg, text, L2, W2, yRail, g3, F, CHROME, HEAD, TAIL, AMBER, BLACK, TRIM, T, RX, RY, RZ, toQ, QL };

  // ---- shut lines on the bonnet and boot
  if (full) {
    lidStrip(hood, [[0.9, 0.05], [0.87, 0.5], [0.8, 0.9], [0, 0.93]], 0.009, 0x08080a, 255, 0.0025);
    if (deck && S.cr > -L2 + 0.35) lidStrip(deck, [[0.86, 0.05], [0.84, 0.6], [0.8, 0.97]], 0.009, 0x08080a, 255, 0.0025);
    for (const s of [0.08, 0.6]) bar(A, wsAt(s === 0.08 ? 0.05 : -0.62, 0.03).map((v, k) => v + (k === 1 ? 0.012 : 0)), wsAt(s === 0.08 ? 0.72 : -0.03, 0.12).map((v, k) => v + (k === 1 ? 0.012 : k === 2 ? 0.012 : 0)), 0.011, 0x0a0a0b); // wipers
  }
  // number plate (Florida: only at the back)
  if (S.plate !== false) {
    const y = S.plateY || 0.52; A.push(frameOn('R', 0, y)); A.box(0, -0.012, 0.0, 0.34, 0.176, 0.016, 0x2a2a2d); A.boxMM(-0.155, 0, 0.012, 0.155, 0.152, 0.02, 0xf4f4ee);
    if (full) { text(A, S.plateText || 'MIA 305', 0, 0.045, 0.0215, 0.0105, 0x1c6b45, 255); A.boxMM(-0.15, 0.118, 0.02, 0.15, 0.146, 0.021, 0xf08a3c); A.boxMM(-0.15, 0.006, 0.02, 0.15, 0.026, 0.021, 0x2a9d8f); }
    A.pop();
  }
  // door mirrors and handles
  if (S.d1 !== undefined && S.mirror !== false) {
    const z = S.mz || Math.min(S.d1 - 0.04, S.cf - 0.18), y = belt(z), x = xg(z, y), b = full ? D[0].b : B, k = S.mk || 1;
    if (full) { bar(b, [x - 0.02, y + 0.03, z], [x + 0.08 * k, y + 0.05 * k, z - 0.02], 0.03, 0x111113); rbox(b, x + 0.05, y + 0.02, z - 0.06, x + 0.05 + 0.2 * k, y + 0.02 + 0.135 * k, z + 0.055, 0.035, S.mirCol || 0xffffff, S.mirCol ? F.METAL : F.PAINT, 0.8); b.quad([x + 0.075, y + 0.045, z - 0.062], [x + 0.075, y + 0.135 * k, z - 0.062], [x + 0.025 + 0.2 * k, y + 0.135 * k, z - 0.062], [x + 0.025 + 0.2 * k, y + 0.045, z - 0.062], 0xa9bccb, F.METAL); }
    else b.box(x + 0.15 * k, y + 0.02, z, 0.2 * k, 0.13 * k, 0.1, 0xffffff, F.PAINT);
    if (full) for (const [d, z0] of four ? [[0, S.d0], [1, S.e0]] : [[0, S.d0]]) {
      const hz = Math.max(z0 + 0.17, d ? S.rz + (S.handleR || 0.22) : -9), hy = belt(hz) - (S.handleY || 0.13), p = skin(qz(hz), hy), bb = D[d].b, chrome = S.handle || 0xffffff;
      rbox(bb, p[0] - 0.008, hy - 0.014, hz - 0.085, p[0] + 0.024, hy + 0.012, hz + 0.075, 0.009, chrome, chrome === 0xffffff ? F.PAINT : F.METAL, 0.7);
      bb.boxMM(p[0] - 0.006, hy - 0.03, hz - 0.05, p[0] + 0.004, hy + 0.028, hz + 0.05, 0x141416);
    }
  }

  // ================================================================ inside
  const sx = S.sx, sy = S.sy, sz = S.sz, fl = S.sill + 0.05, xin = (z, y) => skin(qz(z), y)[0] - 0.1;
  const zw = sz + (S.reach || 0.47), yw = sy + (S.wheelY || 0.31), zf = zw + 0.14, zfw = Math.max(S.cf + 0.2, sz + 1.0);
  if (hi && !full) { // from a few car lengths away: the shape of a cabin is enough
    const [SEAT, , DASH] = S.int, w = xin(sz, sy), yd = Math.min(belt(zf) + 0.035, yw + 0.2);
    B.boxMM(0, fl, Math.max(S.cr + 0.1, sz - 1.3), w, fl + 0.02, zfw, 0x141416); B.boxMM(0, yw - 0.2, zf, w, yd, S.cf, DASH);
    for (const z of S.rear ? [sz, sz - 1] : [sz]) { if (sx > 0.15) { B.boxMM(sx - 0.24, fl, z - 0.12, sx + 0.24, sy - 0.1, z + 0.36, SEAT); B.boxMM(sx - 0.24, fl, z - 0.32, sx + 0.24, Math.min(sy + 0.5, S.yr - 0.24), z - 0.18, SEAT); B.boxMM(sx - 0.12, sy + 0.5, z - 0.3, sx + 0.12, Math.min(sy + 0.7, S.yr - 0.08), z - 0.2, SEAT); } }
    patch(qs.map((_, i) => i).filter((i) => side(i) && zq[i].z > S.cr && zq[i].z < S.cf + 0.1).map((i) => [0, 1].map((t) => { const p = skin(qs[i], lerp(Math.max(fl, yb[i]), belt(zq[i].z), t), -0.08); return p; })), () => [B, DASH, 255], false);
  }
  if (full) {
    const [SEAT, ACC, DASH] = S.int, zb = S.zb !== undefined ? S.zb : S.rear ? sz - 1.24 : Math.max(S.cr + 0.1, sz - 0.42);
    // door frames, door backs and door cards
    for (let d = 0; d < (lines.length ? (four ? 2 : 1) : 0); d++) {
      const lo = d ? S.e0 : S.d0, hiZ = d ? S.d0 : S.d1, id = []; for (let i = 0; i < nI; i++) if (side(i) && zq[i].z > lo + G2 * 0.5 && zq[i].z < hiZ - G2 * 0.5) id.push(i);
      const b = D[d].b, IN = 0.085, inn = (i, j, o = IN) => { const p = P[i][j]; return [p[0] - o, p[1], p[2]]; };
      const f = id[0], r = id[id.length - 1]; // f = towards the nose
      for (const i of [f, r]) {
        const col = rows.map((_, j) => j).filter((j) => j >= JD), q = i === f ? f - 1 : r + 1;
        strip2(b, col.map((j) => P[i][j]), col.map((j) => inn(i, j)), 0x808080, F.PAINT);
        strip2(B, col.map((j) => P[q][j].map((v, k) => (k === 0 ? v - 0.006 : v))), col.map((j) => inn(q, j, 0.03)), 0x0a0a0b); strip2(B, col.map((j) => inn(q, j, 0.03)), col.map((j) => inn(q, j, 0.13)), 0x7a7a7a, F.PAINT);
        if (i === r) for (const dy of [0.35, 0.55]) { const p = inn(q, JD, 0.05), y = lerp(P[q][JD][1], P[q][nJ - 1][1], dy); B.box(p[0], y, p[2] + 0.004, 0.03, 0.05, 0.012, 0x9a9da3, F.METAL); }
      }
      strip2(b, id.map((i) => P[i][JD]), id.map((i) => inn(i, JD)), 0x808080, F.PAINT);
      strip2(B, id.map((i) => inn(i, JD - 1, 0.004)), id.map((i) => inn(i, JD - 1, 0.13)), 0x5a5a5a, F.PAINT);
      strip2(B, id.map((i) => inn(i, JD - 1, 0.13)), id.map((i) => { const p = inn(i, JD - 1, 0.13); return [p[0], Math.min(p[1], fl), p[2]]; }), DASH);
      strip2(b, id.map((i) => inn(i, nJ - 1, 0.0)), id.map((i) => inn(i, nJ - 1)), 0x101012);
      patch(id.map((i) => rows.map((_, j) => (j < JD ? inn(i, JD) : inn(i, j)))), (i, j) => (j < JD ? null : [b, rows[j] < 0.4 ? DASH : rows[j] < 0.75 ? ACC : SEAT, 255]), false);
      // armrest, pull, speaker, latch
      const sz1 = d ? sz - 1.0 : sz, az0 = Math.max(lo + 0.12, sz1 - 0.12), az1 = Math.min(hiZ - 0.16, sz1 + 0.42), ay = Math.min(sy + 0.13, belt(sz1) - 0.2), ax = skin(qz((az0 + az1) / 2), ay)[0] - IN;
      if (az1 - az0 > 0.2) {
        rbox(b, ax - 0.065, ay - 0.05, az0, ax + 0.03, ay + 0.012, az1, 0.02, SEAT); b.boxMM(ax - 0.045, ay + 0.011, az1 - 0.16, ax - 0.012, ay + 0.017, az1 - 0.05, 0x2e3036);
        rbox(b, ax - 0.03, ay + 0.1, az1 - 0.12, ax + 0.005, ay + 0.125, az1 - 0.02, 0.008, 0xb6b9bf, F.METAL);
        const syk = (doorBottom(az1) + ay) / 2 - 0.02, sxk = skin(qz(az1 - 0.06), syk)[0] - IN; b.cyl(sxk - 0.008, syk, az1 - 0.06, 0.075, 0.012, 16, 0x0d0d0f, 255, 'x'); b.cyl(sxk - 0.01, syk, az1 - 0.06, 0.022, 0.004, 10, 0x8a8d93, F.METAL, 'x');
      }
    }
    // inner side trim where there is no door, floor, firewall, bulkhead
    const cab = []; for (let i = 0; i < nI; i++) if (side(i) && zq[i].z > Math.max(zb - 0.1, S.cr) && zq[i].z < S.cf + 0.1) cab.push(i);
    patch(cab.map((i) => rows.map((_, j) => { const p = pt(i, j, -0.1); return [p[0], Math.max(p[1], fl), p[2]]; })), (i, j) => { const z = (zq[cab[i]].z + zq[cab[i + 1]].z) / 2; return doorOf(z) >= 0 && j >= JD - 1 || inGap(z) ? null : [B, rows[j] > 0.7 ? DASH : ACC, 255]; }, false);
    const xf = (z) => Math.max(0.3, xin(clamp(z, S.rz + S.r + 0.1, S.fz - S.r - 0.1), S.sill + 0.12) - 0.02);
    for (const [a, c] of [[zb - 0.1, sz], [sz, zfw]]) { const w0 = a < S.rz + S.r + 0.12 ? Math.min(xf(a), W2 - S.w - 0.2) : xf(a), w1 = c > S.fz - S.r - 0.12 ? Math.min(xf(c), W2 - S.w - 0.17) : xf(c); B.quad([0, fl, a], [0, fl, c], [w1, fl, c], [w0, fl, a], 0x1d1d20, F.CARPET); }
    { const w = Math.min(xf(zfw), W2 - S.w - 0.17), y1 = belt(S.cf) - 0.02; B.quad([0, fl, zfw], [0, y1, zfw], [w, y1, zfw], [w, fl, zfw], 0x101012, 255); quad2(B, [w, fl, zfw], [w, y1, zfw], [w, y1, zf], [w, fl, zf], 0x141416); }
    quad2(B, [0, fl, zb - 0.1], [xf(zb), fl, zb - 0.1], [xin(zb - 0.1, belt(zb) - 0.05), belt(zb), zb - 0.1], [0, belt(zb), zb - 0.1], 0x1a1a1d);
    if (zb - 0.1 > S.cr + 0.05 && !S.bed) { const xs = (z) => xb(z) - 0.04; quad2(B, [0, belt(zb), zb - 0.08], [xs(zb - 0.08), belt(zb), zb - 0.08], [xs(S.cr), belt(S.cr) + 0.004, S.cr], [0, belt(S.cr) + 0.01, S.cr - S.rwb * 0.6], 0x1f1f22, F.CARPET); }
    // the dash: one moulded piece across the car
    const yd = S.dashY || Math.min(belt(zf) + 0.035, yw + 0.2), dw = xin(zf, belt(zf) - 0.05) + 0.02;
    const prof = [[S.cf + 0.06, yd - 0.035], [lerp(zf, S.cf, 0.6), yd - 0.004], [zf + 0.08, yd], [zf + 0.025, yd - 0.012], [zf, yd - 0.05], [zf + 0.012, yd - 0.12], [zf + 0.045, yw - 0.06], [zf + 0.05, yw - 0.14], [zf + 0.13, yw - 0.2], [zf + 0.4, yw - 0.22]];
    patch([0, dw * 0.55, dw].map((x) => prof.map(([z, y]) => [x, y, z])), (i, j) => [B, j < 4 ? DASH : j < 6 ? (S.dashAcc || ACC) : DASH, 255], true);
    for (let j = 1; j < prof.length - 1; j++) quad2(B, [dw, prof[0][1], prof[0][0]], [dw, prof[j][1], prof[j][0]], [dw, prof[j + 1][1], prof[j + 1][0]], [dw, prof[0][1], prof[0][0]], DASH);
    if (S.wood) B.boxMM(0, yd - 0.115, zf - 0.002, dw - 0.02, yd - 0.06, zf + 0.012, S.wood, F.WOOD, { bottom: true });
    const vent = (b, x, y, w = 0.13) => { rbox(b, x - w / 2, y - 0.028, zf - 0.012, x + w / 2, y + 0.028, zf + 0.03, 0.008, 0x0b0b0c); b.boxMM(x - w / 2 + 0.008, y - 0.005, zf - 0.015, x + w / 2 - 0.008, y + 0.004, zf - 0.011, 0x9a9da3, F.METAL, { bottom: true }); };
    vent(B, dw - 0.09, yd - 0.055); if (S.dash !== 'classic') vent(B, 0.075, yd - 0.055, 0.1);
    // instruments in front of the driver
    rbox(A, sx - 0.19, yd - 0.035, zf - 0.035, sx + 0.19, yd + 0.055, zf + 0.15, 0.03, DASH);
    const cy = yd - 0.0, cz = zf - 0.0365;
    if (S.dash === 'classic') for (const [x, r] of [[-0.09, 0.052], [0.09, 0.052], [0, 0.034]]) { A.cyl(sx + x, cy - 0.01, cz - 0.004, r, 0.01, 18, CHROME, F.METAL, 'z'); A.cyl(sx + x, cy - 0.01, cz - 0.006, r * 0.86, 0.004, 18, 0x0b0b0d, 255, 'z'); A.push(T(sx + x, cy - 0.01, cz - 0.008).multiply(RZ(0.7))); A.boxMM(-0.002, 0, 0, 0.002, r * 0.7, 0.002, 0xff6a2a, F.EMIT, { bottom: true }); A.pop(); for (let k = 0; k < 7; k++) { A.push(T(sx + x, cy - 0.01, cz - 0.0075).multiply(RZ(-2 + k * 0.66))); A.boxMM(-0.002, r * 0.62, 0, 0.002, r * 0.8, 0.001, 0xd8efe4, F.EMIT, { bottom: true }); A.pop(); } }
    else {
      A.boxMM(sx - 0.165, cy - 0.045, cz - 0.002, sx + 0.165, cy + 0.032, cz + 0.002, 0x08090c, F.METAL, { bottom: true });
      const c1 = S.glow || 0x59d8ff;
      for (const x of [-0.095, 0.095]) for (let k = 0; k < 9; k++) { A.push(T(sx + x, cy - 0.008, cz - 0.003).multiply(RZ(2.1 - k * 0.52))); A.boxMM(-0.0025, 0.021, -0.001, 0.0025, 0.031, 0, k > 6 && x < 0 ? 0xff3050 : c1, F.EMIT, { bottom: true }); A.pop(); }
      A.boxMM(sx - 0.035, cy - 0.028, cz - 0.004, sx + 0.035, cy + 0.02, cz - 0.003, 0x16324a, F.EMIT, { bottom: true }); A.boxMM(sx - 0.02, cy - 0.005, cz - 0.005, sx + 0.02, cy + 0.008, cz - 0.004, 0xe8f6ff, F.EMIT, { bottom: true });
    }
    pipe(A, [[sx, yw, zw + 0.01], [sx, yw - 0.05, zf + 0.06]], 0.032, 8, 0x111113); for (const s of [1, -1]) bar(A, [sx + s * 0.03, yw - 0.02, zw + 0.045], [sx + s * 0.15, yw + 0.005, zw + 0.03], 0.012, 0x151517);
    // middle of the dash: a touchscreen with a map on it, or a radio with knobs
    if (S.dash === 'classic') { A.boxMM(-0.1, yd - 0.11, zf - 0.008, 0.1, yd - 0.055, zf + 0.01, 0x151517); A.boxMM(-0.055, yd - 0.095, zf - 0.01, 0.055, yd - 0.075, zf - 0.007, 0xffb14a, F.EMIT, { bottom: true }); for (const s of [1, -1]) A.cyl(s * 0.08, yd - 0.085, zf - 0.022, 0.012, 0.016, 10, CHROME, F.METAL, 'z'); }
    else {
      const w = S.screen || 0.125, sy0 = yd - 0.02, sy1 = sy0 + 0.13, z = zf - 0.02; rbox(A, -w - 0.008, sy0 - 0.006, z, w + 0.008, sy1 + 0.006, z + 0.02, 0.006, 0x0a0a0c);
      A.boxMM(-w, sy0, z - 0.002, w, sy1, z + 0.001, 0x101c2e, F.EMIT, { bottom: true });
      const m = (x0, y0, x1, y1, c) => A.boxMM(lerp(-w, w, x0), lerp(sy0, sy1, y0), z - 0.0035, lerp(-w, w, x1), lerp(sy0, sy1, y1), z - 0.002, c, F.EMIT, { bottom: true });
      m(0.05, 0.1, 0.12, 0.9, 0x2b4a72); m(0.25, 0.42, 0.95, 0.47, 0x3f6ea8); m(0.55, 0.1, 0.58, 0.92, 0x3f6ea8); m(0.58, 0.42, 0.61, 0.8, 0xff4fa3); m(0.36, 0.76, 0.61, 0.8, 0xff4fa3); m(0.75, 0.6, 0.93, 0.85, 0x244f46);
      vent(A, 0, yd - 0.09, 0.22); for (const s of [-1, 0, 1]) A.cyl(s * 0.06, yw - 0.055, zf + 0.022, 0.017, 0.02, 12, 0x9ea1a8, F.METAL, 'z');
    }
    A.boxMM(-dw * 0.86, yw - 0.13, zf + 0.0355, -0.2, yw - 0.128, zf + 0.06, 0x050506); // glovebox line
    // console, gear lever, cup holders, armrest
    if (S.console !== false) {
      const cyT = Math.min(sy + 0.02, yw - 0.2), z0 = sz - 0.38; rbox(B, -0.02, fl, z0, 0.11, cyT, zf + 0.14, 0.02, DASH); B.boxMM(0, cyT - 0.002, z0 + 0.36, 0.085, cyT + 0.004, zf + 0.1, S.wood || 0x2a2b30, S.wood ? F.WOOD : F.METAL);
      rbox(B, -0.02, cyT - 0.02, z0 + 0.01, 0.095, cyT + 0.06, z0 + 0.32, 0.025, SEAT); for (const z of [sz + 0.09, sz + 0.18]) B.cyl(0.045, cyT + 0.0, z, 0.0, 0.001, 3, 0x050506);
      for (const s of [1]) { A.cyl(-0.045, cyT, sz + 0.05, 0.036, 0.007, 14, 0x08080a); A.cyl(-0.045, cyT, sz + 0.14, 0.036, 0.007, 14, 0x08080a); }
      const gz = Math.min(sz + 0.3, zf - 0.05); rbox(A, -0.05, cyT, gz - 0.06, 0.05, cyT + 0.018, gz + 0.06, 0.012, 0x111113);
      if (S.stick) { bar(A, [0, cyT, gz], [0.01, cyT + 0.13, gz - 0.03], 0.012, CHROME, F.METAL); A.sphere(0.01, cyT + 0.145, gz - 0.032, 0.022, 0.024, 0.022, 10, 7, S.dash === 'classic' ? 0xf1efe8 : 0x141416); }
      else { bar(A, [0, cyT, gz], [0, cyT + 0.07, gz - 0.015], 0.014, CHROME, F.METAL); rbox(A, -0.026, cyT + 0.06, gz - 0.055, 0.026, cyT + 0.1, gz + 0.03, 0.014, 0x18181b); }
    }
    // pedals
    for (const [x, h, w] of [[sx + 0.08, 0.13, 0.045], [sx - 0.08, 0.17, 0.035]]) { A.push(T(x, fl + 0.05, Math.min(zfw - 0.06, sz + 0.93)).multiply(RX(-0.5))); A.box(0, 0, 0, w * 2, h, 0.015, 0x9a9da3, F.METAL, { bottom: true }); A.pop(); }
    // seats
    const seat = (b, x, z, rec, w = 0.25) => {
      b.push(T(x, sy, z));
      rbox(b, -w * 0.8, fl - sy + 0.01, -0.08, w * 0.8, -0.2, 0.36, 0.02, 0x121214);
      b.push(T(0, -0.1, -0.13).multiply(RX(-0.09)));
      rbox(b, -w, -0.12, 0, w, 0, 0.5, 0.045, SEAT); rbox(b, -w * 0.6, -0.02, 0.05, w * 0.6, 0.016, 0.47, 0.02, ACC);
      for (const s of [1, -1]) rbox(b, s > 0 ? w * 0.62 : -w * 1.06, -0.1, 0.02, s > 0 ? w * 1.06 : -w * 0.62, S.sport ? 0.07 : 0.045, 0.46, 0.036, SEAT);
      b.pop(); b.push(T(0, -0.09, -0.14).multiply(RX(-rec)));
      const h = S.bucket ? 0.8 : 0.58; rbox(b, -w * 0.96, 0, -0.12, w * 0.96, h, 0, 0.05, SEAT); rbox(b, -w * 0.58, 0.04, -0.03, w * 0.58, h - 0.05, 0.016, 0.02, ACC);
      for (const s of [1, -1]) rbox(b, s > 0 ? w * 0.6 : -w * 1.04, 0.05, -0.1, s > 0 ? w * 1.04 : -w * 0.6, h * 0.82, S.sport ? 0.085 : 0.05, 0.036, SEAT);
      if (!S.bucket) { for (const s of [1, -1]) b.box(s * 0.05, h - 0.02, -0.06, 0.014, 0.09, 0.014, CHROME, F.METAL); rbox(b, -0.13, h + 0.05, -0.105, 0.13, h + 0.22, -0.015, 0.035, SEAT); rbox(b, -0.09, h + 0.075, -0.02, 0.09, h + 0.195, -0.008, 0.01, ACC); }
      b.pop(); b.pop();
    };
    if (S.sx > 0.15) seat(B, sx, sz, S.rec);
    if (S.rear) { // the back bench
      const z = sz - 1.0, w = Math.min(xin(z + 0.1, sy) + 0.0, W2 - S.w * 0.4 - 0.06), wb = z < S.rz + S.r + 0.15 ? Math.min(w, W2 - S.w - 0.1) : w;
      B.push(T(0, sy, z)); rbox(B, -0.03, fl - sy, -0.12, wb, -0.1, 0.36, 0.045, SEAT); rbox(B, sx - 0.16, -0.12, 0.0, sx + 0.16, -0.083, 0.33, 0.02, ACC);
      B.push(T(0, -0.1, -0.14).multiply(RX(-0.22))); rbox(B, -0.03, 0, -0.13, wb, 0.58, 0, 0.05, SEAT); rbox(B, sx - 0.16, 0.05, -0.03, sx + 0.16, 0.52, 0.016, 0.02, ACC); if (S.yr - sy > 0.8) rbox(B, sx - 0.13, 0.6, -0.11, sx + 0.13, 0.75, -0.02, 0.035, SEAT);
      B.pop(); B.pop();
    }
    // rear-view mirror, sun visors, grab handles
    { const p = wsAt(0, 0.9); rbox(A, -0.11, p[1] - 0.12, p[2] - 0.13, 0.11, p[1] - 0.055, p[2] - 0.1, 0.012, 0x121214); A.quad([-0.1, p[1] - 0.11, p[2] - 0.131], [-0.1, p[1] - 0.065, p[2] - 0.131], [0.1, p[1] - 0.065, p[2] - 0.131], [0.1, p[1] - 0.11, p[2] - 0.131], 0xa9bccb, F.METAL); bar(A, [0, p[1] - 0.09, p[2] - 0.1], [0, p[1] - 0.03, p[2] - 0.04], 0.014, 0x121214); }
    { const p = roofAt(0.55, 0.95); rbox(B, p[0] - 0.15, p[1] - 0.065, p[2] - 0.17, p[0] + 0.15, p[1] - 0.045, p[2] - 0.02, 0.008, S.liner || 0x4a494b); }
    // underneath the wheel arches: brake calipers peeping through the front wheels
    if (S.caliper) for (const z of [S.fz, S.rz]) rbox(B, W2 - S.w + 0.03, S.r - 0.05, z - S.r * 0.52 - 0.03, W2 - 0.07, S.r + 0.1, z - S.r * 0.52 + 0.045, 0.015, S.caliper);
  }

  // ---- pickup bed
  if (S.bed) {
    const id = []; for (let i = 0; i < nI; i++) if (zq[i].z < S.cr - 0.01) id.push(i);
    const top = id.map((i) => P[i][nJ - 1]), inr = id.map((i) => { const p = skin(qs[i], belt(zq[i].z), -0.075); return [Math.min(p[0], W2 - 0.12), belt(zq[i].z) + 0.004, Math.max(p[2], -L2 + 0.14)]; }), bot = inr.map((p) => [p[0], S.bed, p[2]]);
    strip2(B, top, inr, S.bedCap || 0x1a1a1c); strip2(B, inr, bot, 0x202124);
    for (let i = 0; i < bot.length - 1; i++) B.quad([0, S.bed, bot[i + 1][2]], [0, S.bed, bot[i][2]], bot[i], bot[i + 1], 0x1b1c1f, 255);
    const zc = S.cr - 0.012, w = xb(S.cr); B.quad([w, S.bed, zc], [0, S.bed, zc], [0, belt(S.cr), zc], [w, belt(S.cr), zc], 0xffffff, F.PAINT);
    if (full) for (let x = 0.12; x < W2 - 0.3; x += 0.16) B.boxMM(x, S.bed, -L2 + 0.16, x + 0.05, S.bed + 0.012, zc, 0x2a2b2f);
    rbox(B, W2 - S.w - 0.16, S.bed, S.rz - S.r - 0.05, W2 - 0.1, Math.min(belt(S.rz) - 0.08, S.r * 2 + 0.1), S.rz + S.r + 0.05, 0.05, 0x202124);
  }

  if (S.deco) S.deco(K);

  // ================================================================ put it together
  const half2 = (b) => [b, mirror(b)];
  const [Bl, Br] = half2(B), [Gl, Gr] = half2(GL);
  const doors = []; // driver, front passenger, rear on the driver's side, rear on the other
  for (let d = 0; d < 2; d++) {
    if (!lines.length || (d && !four)) { doors[d * 2] = doors[d * 2 + 1] = null; continue; }
    const hz = (d ? S.d0 : S.d1) - G2, hy = (S.sill + belt(hz)) / 2, hx = skin(qz(hz), hy)[0] - 0.01, lo = d ? S.e0 : S.d0;
    for (const s of [1, -1]) {
      const b = s > 0 ? D[d].b : mirror(D[d].b), g = s > 0 ? D[d].g : mirror(D[d].g);
      doors[d * 2 + (s > 0 ? 0 : 1)] = { b, g, hinge: [s * hx, 0, hz], side: s, z0: lo, z1: d ? S.d0 : S.d1, y0: doorBottom((lo + hz) / 2), slide: d === 1 && S.slide, handle: [s * (skin(qz(lo + 0.17), belt(lo + 0.17) - 0.13)[0] + 0.03), belt(lo + 0.17) - 0.13, Math.max(lo + 0.17, d ? S.rz + 0.22 : -9)], pull: [s * (hx - 0.12), Math.min(sy + 0.24, belt(lo) - 0.08), lerp(lo, hz, 0.55)] };
    }
  }
  if (full) for (const l of labels) for (const s of [1, -1]) { // lettering reads the right way round on both sides
    const d = l.door >= 0 ? doors[l.door * 2 + (s > 0 ? 0 : 1)] : null, b = d ? d.b : s > 0 ? Bl : Br, y1 = l.y + l.h, high = l.y > belt(l.z), at = (y) => (high ? xg(l.z, y) : skin(qz(l.z), y)[0]), a = at(l.y), c = at(y1), tilt = Math.atan2(a - c, l.h);
    b.push(T(s * (a + l.off), l.y, l.z).multiply(RY(s * Math.PI / 2)).multiply(RX(-tilt))); text(b, l.str, 0, 0, 0, l.h / 5, l.col, l.flag); b.pop();
  }
  const wh = wheelGeo(S, true), wl = wheelGeo(S, false), track = W2 - S.w / 2 + (S.poke || -0.012);
  const wheels = [];
  for (const [z, front] of [[S.fz, true], [S.rz, false]].concat(S.dually ? [[S.dually, false]] : [])) for (const s of [1, -1]) wheels.push({ key: 'w:' + wh.key + (s > 0 ? 'L' : 'R'), lodKey: 'wl:' + wh.key + (s > 0 ? 'L' : 'R'), pivot: [s * track, S.r, z], front, left: s > 0, r: S.r, geo: s > 0 ? wh.L : wh.R, lodGeo: s > 0 ? wl.L : wl.R });
  // where the lights are (their glow at night: glow.js)
  const lp = (face, p, y) => { const c = skin(toQ(face, p), y, 0.05); return [c[0], c[1], c[2]]; }, hl = S.hl || [Wf * 0.72, 0.62], tl = S.tl || [Wr * 0.72, 0.72];
  return { spec: S, name, base: [Bl, Br, A], glassB: [Gl, Gr], doors, wheels, seat: [sx, sy, sz], rec: S.rec, floor: fl, sill: S.sill, wheelAt: [sx, yw, zw], steer: S.steer || 'plain', tilt: S.colTilt || 0.42, xDoor: W2, head: lp('F', hl[0], hl[1]), tail: lp('R', tl[0], tl[1]), pedalZ: Math.min(zfw - 0.12, sz + 0.86) };
}

// ---------------------------------------------------------------- open ones: no glasshouse, so they are put together by hand
const OPEN = {
  // a sand rail: welded tube, one seat, the engine out in the breeze
  buggy(b, g, full) {
    const n = full ? 8 : 5, BLK = 0x17181b, mir = (f) => { for (const s of [1, -1]) f(s); }, P0 = [0xffffff, F.PAINT];
    mir((s) => {
      pipe(b, [[s * 0.44, 0.36, 1.35], [s * 0.56, 0.36, 0.7], [s * 0.62, 0.36, -0.9], [s * 0.4, 0.5, -1.6]], 0.032, n, ...P0);
      pipe(b, [[s * 0.4, 0.5, 1.5], [s * 0.52, 0.86, 0.82], [s * 0.56, 1.04, 0.52], [s * 0.5, 1.58, 0.06], [s * 0.48, 1.62, -0.34], [s * 0.5, 1.46, -0.72], [s * 0.44, 0.72, -1.55]], 0.032, n, ...P0);
      pipe(b, [[s * 0.62, 0.36, 0.55], [s * 0.56, 1.02, 0.52]], 0.026, n, ...P0); pipe(b, [[s * 0.62, 0.36, -0.75], [s * 0.6, 0.9, -0.72], [s * 0.49, 1.48, -0.7]], 0.026, n, ...P0); pipe(b, [[s * 0.57, 0.92, 0.72], [s * 0.6, 0.86, -0.72], [s * 0.46, 0.86, -1.4]], 0.026, n, ...P0);
      rbox(b, s > 0 ? 0.5 : -0.66, 0.36, -0.66, s > 0 ? 0.66 : -0.5, 0.74, 0.5, 0.05, ...P0);
      for (const z of [1.25, -1.2]) { pipe(b, [[s * 0.44, 0.42, z + 0.16], [s * 0.86, z > 0 ? 0.38 : 0.47, z]], 0.022, 6, 0x55585e, F.METAL); pipe(b, [[s * 0.44, 0.42, z - 0.16], [s * 0.86, z > 0 ? 0.38 : 0.47, z]], 0.022, 6, 0x55585e, F.METAL); pipe(b, [[s * 0.76, z > 0 ? 0.42 : 0.5, z], [s * 0.5, 0.94, z - 0.12]], 0.045, 8, 0xffd23f); }
      b.push(T(s * 0.26, 0.62, 1.56)); b.cyl(0, 0, -0.06, 0.09, 0.08, 14, BLK, F.METAL, 'z'); b.cyl(0, 0, 0.018, 0.075, 0.008, 14, HEAD, F.EMIT, 'z'); b.pop(); b.boxMM(s * 0.36 - 0.05, 0.86, -1.62, s * 0.36 + 0.05, 0.94, -1.58, TAIL, F.EMIT, { bottom: true });
    });
    pipe(b, [[-0.48, 1.62, -0.34], [0.48, 1.62, -0.34]], 0.03, n, ...P0); pipe(b, [[-0.5, 1.58, 0.06], [0.5, 1.58, 0.06]], 0.03, n, ...P0); pipe(b, [[-0.49, 1.48, -0.7], [0.49, 1.48, -0.7]], 0.026, n, ...P0); pipe(b, [[-0.44, 0.4, 1.35], [0.44, 0.4, 1.35]], 0.03, n, ...P0);
    b.hexa([[-0.5, 0.36, 0.6], [0.5, 0.36, 0.6], [0.36, 0.42, 1.5], [-0.36, 0.42, 1.5], [-0.52, 0.94, 0.6], [0.52, 0.94, 0.6], [0.32, 0.66, 1.5], [-0.32, 0.66, 1.5]], 0xffffff, F.PAINT, { bottom: true });
    b.boxMM(-0.6, 0.34, -0.95, 0.6, 0.38, 0.65, 0x26282c, F.METAL, { bottom: true }); b.boxMM(-0.44, 1.64, 0.0, 0.44, 1.72, 0.08, BLK); for (let i = 0; i < 6; i++) b.boxMM(-0.41 + i * 0.14, 1.65, 0.08, -0.3 + i * 0.14, 1.71, 0.086, HEAD, F.EMIT, { bottom: true });
    rbox(b, -0.27, 0.4, -0.55, 0.27, 0.5, 0.05, 0.05, 0x1b1c1f); b.push(T(0, 0.46, -0.52).multiply(RX(-0.2))); rbox(b, -0.27, 0, -0.1, 0.27, 0.78, 0.02, 0.05, 0x1b1c1f); rbox(b, -0.16, 0.1, 0.0, 0.16, 0.7, 0.035, 0.02, 0xffffff, F.PAINT); for (const s of [1, -1]) rbox(b, s * 0.24 - 0.04, 0.05, -0.06, s * 0.24 + 0.04, 0.6, 0.1, 0.03, 0x1b1c1f); b.pop();
    rbox(b, -0.28, 0.48, -1.5, 0.28, 0.86, -1.0, 0.04, 0x55585e, F.METAL); for (const s of [1, -1]) { rbox(b, s * 0.2 - 0.09, 0.72, -1.46, s * 0.2 + 0.09, 0.94, -1.04, 0.03, 0x8d9096, F.METAL); pipe(b, [[s * 0.28, 0.76, -1.2], [s * 0.42, 0.66, -1.5], [s * 0.3, 0.9, -1.78]], 0.035, 8, CHROME, F.METAL); } b.cyl(0, 0.94, -1.25, 0.14, 0.1, 16, 0xc01822, 255, 'y');
    rbox(b, -0.3, 0.9, 0.34, 0.3, 1.02, 0.56, 0.04, BLK); b.cyl(-0.0, 0.98, 0.325, 0.045, 0.02, 14, 0x0b0b0d, 255, 'z'); b.boxMM(-0.003, 0.985, 0.32, 0.003, 1.02, 0.324, 0xff6a2a, F.EMIT, { bottom: true }); pipe(b, [[0, 0.86, 0.12], [0, 0.8, 0.5]], 0.025, 8, BLK);
    if (full) { pipe(b, [[-0.46, 0.9, -1.5], [-0.46, 2.5, -1.62]], 0.008, 4, BLK); b.hexa([[-0.462, 2.2, -1.6], [-0.458, 2.2, -1.6], [-0.458, 2.3, -2.0], [-0.462, 2.3, -2.0], [-0.462, 2.5, -1.62], [-0.458, 2.5, -1.62], [-0.458, 2.42, -2.0], [-0.462, 2.42, -2.0]], 0xff6a00); }
    return { L: 3.6, W: 1.9, sx: 0, sy: 0.6, sz: -0.38, rec: 0.18, fl: 0.4, wheelAt: [0, 0.88, 0.1], steer: 'sport', tilt: 0.5, head: [0.26, 0.62, 1.62], tail: [0.36, 0.9, -1.64], wheels: [{ r: 0.38, w: 0.24, x: 0.86, z: 1.25, front: true, rim: 'truck', tyre: 0.6 }, { r: 0.47, w: 0.36, x: 0.88, z: -1.2, rim: 'truck', tyre: 0.55 }] };
  },
  golfcart(b, g, full) {
    const CREAM = 0xe9e0cc, BLK = 0x1b1c1f;
    rbox(b, -0.58, 0.24, 0.42, 0.58, 0.62, 1.12, 0.09, 0xffffff, F.PAINT, 0.7); rbox(b, -0.5, 0.52, 0.42, 0.5, 0.78, 0.82, 0.08, 0xffffff, F.PAINT, 0.7); rbox(b, -0.58, 0.24, -1.12, 0.58, 0.62, -0.2, 0.08, 0xffffff, F.PAINT, 0.7); b.boxMM(-0.56, 0.22, -0.3, 0.56, 0.28, 0.5, 0x2a2b2f, 255, { bottom: true });
    rbox(b, -0.54, 0.6, -0.56, 0.54, 0.74, -0.04, 0.05, CREAM); b.push(T(0, 0.72, -0.54).multiply(RX(-0.16))); rbox(b, -0.54, 0, -0.1, 0.54, 0.46, 0, 0.04, CREAM); b.pop(); for (const s of [1, -1]) rbox(b, s * 0.55 - 0.03, 0.72, -0.5, s * 0.55 + 0.03, 0.86, -0.12, 0.02, BLK);
    for (const s of [1, -1]) { pipe(b, [[s * 0.5, 0.7, 0.72], [s * 0.52, 1.9, 0.42]], 0.02, 8, 0xe6e6e2, F.METAL); pipe(b, [[s * 0.52, 0.6, -0.86], [s * 0.54, 1.9, -0.94]], 0.02, 8, 0xe6e6e2, F.METAL); b.push(T(s * 0.38, 0.5, 1.12)); b.cyl(0, 0, -0.02, 0.06, 0.03, 12, CHROME, F.METAL, 'z'); b.cyl(0, 0, 0.005, 0.05, 0.01, 12, HEAD, F.EMIT, 'z'); b.pop(); b.boxMM(s * 0.44 - 0.06, 0.48, -1.135, s * 0.44 + 0.06, 0.55, -1.11, TAIL, F.EMIT, { bottom: true }); }
    rbox(b, -0.62, 1.88, -1.12, 0.62, 1.97, 0.62, 0.04, 0xffffff, F.PAINT, 0.7); b.boxMM(-0.56, 1.865, -1.05, 0.56, 1.885, 0.55, 0xf4f0e6, 255, { bottom: true });
    const q = [[-0.47, 0.8, 0.7], [0.47, 0.8, 0.7], [0.49, 1.84, 0.44], [-0.49, 1.84, 0.44]]; g.quad(q[0], q[1], q[2], q[3], 0x2a3b4a, F.GLASS); g.quad(q[0], q[3], q[2], q[1], 0x2a3b4a, F.GLASS);
    rbox(b, -0.48, 0.66, 0.36, 0.48, 0.84, 0.6, 0.04, BLK); for (const x of [-0.3, -0.1]) b.cyl(x, 0.83, 0.42, 0.04, 0.012, 12, 0x0b0b0d); pipe(b, [[0.28, 0.98, 0.18], [0.28, 0.72, 0.46]], 0.02, 8, BLK);
    if (full) for (const [x, c] of [[-0.24, 0xc01822], [0.24, 0x1f6b3f]]) { b.push(T(x, 0.5, -1.2).multiply(RX(-0.12))); b.cyl(0, 0, 0, 0.13, 0.72, 14, c, 255, 'y', 0.15); b.cyl(0, 0.72, 0, 0.152, 0.03, 14, 0xf4f4f0, 255, 'y'); for (let k = 0; k < 6; k++) { const a = k * 1.05, px = Math.cos(a) * 0.075, pz = Math.sin(a) * 0.075; pipe(b, [[px, 0.6, pz], [px * 1.3, 1.0 + (k % 3) * 0.05, pz * 1.3]], 0.008, 4, CHROME, F.METAL); rbox(b, px * 1.3 - 0.03, 1.0 + (k % 3) * 0.05, pz * 1.3 - 0.02, px * 1.3 + 0.03, 1.06 + (k % 3) * 0.05, pz * 1.3 + 0.05, 0.012, k % 2 ? 0x2a2b2f : 0xb9bcc2, F.METAL); } b.pop(); }
    return { L: 2.4, W: 1.24, sx: 0.27, sy: 0.83, sz: -0.34, rec: 0.12, fl: 0.29, wheelAt: [0.28, 1.0, 0.14], steer: 'plain', tilt: 0.75, head: [0.38, 0.5, 1.16], tail: [0.44, 0.52, -1.16], wheels: [{ r: 0.24, w: 0.18, x: 0.5, z: 0.8, front: true, rim: 'steel', tyre: 0.6 }, { r: 0.24, w: 0.18, x: 0.5, z: -0.78, rim: 'steel', tyre: 0.6 }] };
  },
};
function buildOpen(name, detail) {
  const b = new GeoBuilder(), g = new GeoBuilder(), full = detail > 1, o = OPEN[name](b, g, full), wheels = [];
  for (const w of o.wheels) { const h = wheelGeo(w, true), l = wheelGeo(w, false); for (const s of [1, -1]) wheels.push({ key: 'w:' + h.key + (s > 0 ? 'L' : 'R'), lodKey: 'wl:' + h.key + (s > 0 ? 'L' : 'R'), pivot: [s * w.x, w.r, w.z], front: !!w.front, left: s > 0, r: w.r, geo: s > 0 ? h.L : h.R, lodGeo: s > 0 ? l.L : l.R }); }
  if (!detail) b.merge(g);
  return { spec: Object.assign({ open: true, sill: o.fl }, o), name, base: [b], glassB: detail ? [g] : [], doors: [null, null, null, null], wheels, seat: [o.sx, o.sy, o.sz], rec: o.rec, floor: o.fl, sill: o.fl, wheelAt: o.wheelAt, steer: o.steer, tilt: o.tilt, xDoor: o.W / 2, head: o.head, tail: o.tail, pedalZ: o.sz + 0.86, open: true };
}

// ---------------------------------------------------------------- cache
const HI = {}, LO = {}, GEO = {};
export function car(model) { return HI[model] || (SPECS[model] ? (HI[model] = buildCar(model, 2)) : OPEN[model] ? (HI[model] = buildOpen(model, 2)) : null); }
export const hasCar = (model) => !!(SPECS[model] || OPEN[model]);
const build = (model, d) => (OPEN[model] ? buildOpen : buildCar)(model, d);
// seat and size of a model without building it (the vehicle table reads these)
export const carSize = (model) => { const S = SPECS[model]; if (S) return { seat: [S.sx, S.sy, S.sz], len: S.L, wid: S.W }; if (!OPEN[model]) return null; const c = car(model); return { seat: c.seat, len: c.spec.L, wid: c.spec.W }; };
export const doorOfSeat = (c, seat) => { const d = seat + 1; return c.doors[d] ? d : d - 2; }; // two-door cars: the back seats use the front doors
export function carBody(model, mask = 0) {
  const k = model + ':' + mask; if (GEO[k]) return GEO[k];
  const c = car(model); return (GEO[k] = geoOf([...c.base, ...c.doors.map((d, i) => (d && !(mask & (1 << i)) ? d.b : null))]));
}
export function carGlass(model, mask = 0) {
  const k = model + ':g' + mask; if (GEO[k]) return GEO[k];
  const c = car(model); return (GEO[k] = geoOf([...c.glassB, ...c.doors.map((d, i) => (d && !(mask & (1 << i)) ? d.g : null))]));
}
export function carLod(model) { return LO[model] || (LO[model] = geoOf(build(model, 0).base)); }
const MID = {};
export function carMid(model) { if (MID[model]) return MID[model]; const c = build(model, 1); return (MID[model] = { body: geoOf(c.base), glass: geoOf(c.glassB) }); }
export function doorGeo(model, i, glass) { // around its hinge
  const k = model + ':d' + i + (glass ? 'g' : ''); if (GEO[k]) return GEO[k];
  const d = car(model).doors[i], g = geoOf([glass ? d.g : d.b]); g.translate(-d.hinge[0], 0, -d.hinge[2]); return (GEO[k] = g);
}
CARS.get = car; CARS.body = carBody; CARS.has = hasCar;
