// Natural coastlines: every key is a rounded shape with capes and coves instead of a rectangle. Pure maths, no drawing:
// map.js asks it what is land, keys.js draws the same line. `sd` is how far inside the waterline a point is (negative:
// out in the water); the last BEACH metres slope down to it.
export const BEACH = 7, LOW = -1.05;
const STEP = 2, REACH = 40;

// K: { x0, x1, z0, z1 (what has to stay dry), grow, amp, r (corner radius), seed, mods: [{ x, z, r, d }] (d > 0 a cape,
// < 0 a cove), cuts: [rects of water with straight walls] }
export function shape(K) {
  const g = K.grow === undefined ? 18 : K.grow, amp = K.amp === undefined ? 7 : K.amp, a = (K.x1 - K.x0) / 2 + g, b = (K.z1 - K.z0) / 2 + g, r = Math.min(K.r || 55, a - 1, b - 1), cx = (K.x0 + K.x1) / 2, cz = (K.z0 + K.z1) / 2, sd0 = K.seed || 1;
  // the rounded rectangle, walked round in short steps: [x, z, nx, nz]
  const base = [], ds = 6, line = (x0, z0, x1, z1, nx, nz) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / ds)); for (let i = 0; i < n; i++) base.push([x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n, nx, nz]); };
  const arc = (x, z, a0) => { const n = Math.max(3, Math.round(r * Math.PI / 2 / ds)); for (let i = 0; i < n; i++) { const q = a0 + i / n * Math.PI / 2, c = Math.cos(q), s = Math.sin(q); base.push([x + c * r, z + s * r, c, s]); } };
  line(cx + a, cz - b + r, cx + a, cz + b - r, 1, 0); arc(cx + a - r, cz + b - r, 0);
  line(cx + a - r, cz + b, cx - a + r, cz + b, 0, 1); arc(cx - a + r, cz + b - r, Math.PI / 2);
  line(cx - a, cz + b - r, cx - a, cz - b + r, -1, 0); arc(cx - a + r, cz - b + r, Math.PI);
  line(cx - a + r, cz - b, cx + a - r, cz - b, 0, -1); arc(cx + a - r, cz - b + r, Math.PI * 1.5);
  const N = base.length, L = N * ds, waves = [[260, 0.45], [120, 0.33], [62, 0.22]].map(([w, k], i) => [Math.max(1, Math.round(L / w)), k, sd0 * (1.7 + i * 2.3)]);
  const pts = base.map(([x, z, nx, nz], i) => {
    let o = 0; const t = i / N * Math.PI * 2; for (const [k, w, p] of waves) o += w * Math.sin(k * t + p); o *= amp;
    for (const m of K.mods || []) { const q = ((x - m.x) ** 2 + (z - m.z) ** 2) / (m.r * m.r); if (q < 9) o += m.d * Math.exp(-q); }
    return [x + nx * o, z + nz * o];
  });
  // normals of the finished line (pointing out)
  const nor = pts.map((p, i) => { const q = pts[(i + 1) % N], o = pts[(i + N - 1) % N], dx = q[0] - o[0], dz = q[1] - o[1], l = Math.hypot(dx, dz) || 1; return [dz / l, -dx / l]; });
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  // distance to the waterline on a 2 m grid
  const gx = x0 - 12, gz = z0 - 12, W = Math.ceil((x1 + 12 - gx) / STEP) + 1, H = Math.ceil((z1 + 12 - gz) / STEP) + 1, D = new Float32Array(W * H).fill(REACH);
  for (let i = 0; i < N; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % N], vx = bx - ax, vz = bz - az, l2 = vx * vx + vz * vz || 1;
    const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - REACH - gx) / STEP)), i1 = Math.min(W - 1, Math.ceil((Math.max(ax, bx) + REACH - gx) / STEP)), j0 = Math.max(0, Math.floor((Math.min(az, bz) - REACH - gz) / STEP)), j1 = Math.min(H - 1, Math.ceil((Math.max(az, bz) + REACH - gz) / STEP));
    for (let j = j0; j <= j1; j++) for (let k = i0; k <= i1; k++) { const px = gx + k * STEP - ax, pz = gz + j * STEP - az, t = Math.max(0, Math.min(1, (px * vx + pz * vz) / l2)), d = Math.hypot(px - vx * t, pz - vz * t), q = j * W + k; if (d < D[q]) D[q] = d; }
  }
  for (let j = 0; j < H; j++) { // outside: negative
    const z = gz + j * STEP + 0.0003, X = []; for (let i = 0; i < N; i++) { const p = pts[i], q = pts[(i + 1) % N]; if ((p[1] > z) !== (q[1] > z)) X.push(p[0] + (z - p[1]) / (q[1] - p[1]) * (q[0] - p[0])); } X.sort((u, v) => u - v);
    for (let k = 0, c = 0; k < W; k++) { const x = gx + k * STEP; while (c < X.length && X[c] < x) c++; if (c % 2 === 0) D[j * W + k] *= -1; }
  }
  const sd = (x, z) => { const u = (x - gx) / STEP, v = (z - gz) / STEP; if (u < 0 || v < 0 || u >= W - 1 || v >= H - 1) return -REACH; const i = u | 0, j = v | 0, f = u - i, h = v - j, q = j * W + i; return (D[q] * (1 - f) + D[q + 1] * f) * (1 - h) + (D[q + W] * (1 - f) + D[q + W + 1] * f) * h; };
  const cuts = K.cuts || [], inCut = (x, z, m = 0) => { for (const c of cuts) if (x > c.x0 - m && x < c.x1 + m && z > c.z0 - m && z < c.z1 + m) return true; return false; };
  return Object.assign(K, { pts, nor, bx0: x0, bx1: x1, bz0: z0, bz1: z1, sd, inCut, has: (x, z, m = 0) => x > x0 - 9 && x < x1 + 9 && z > z0 - 9 && z < z1 + 9 && sd(x, z) > m && !(cuts.length && inCut(x, z, m)) });
}
// a point on the line, pushed in by m metres (negative: out)
export const inset = (K, i, m) => { const p = K.pts[i % K.pts.length], n = K.nor[i % K.pts.length]; return [p[0] - n[0] * m, p[1] - n[1] * m]; };

// ------------------------------------------------------------------ polygons against axis-aligned boxes
export function clip(P, x0, z0, x1, z1) {
  const cut = (Q, ax, v, s) => { const out = []; for (let i = 0; i < Q.length; i++) { const p = Q[i], q = Q[(i + 1) % Q.length], a = (p[ax] - v) * s >= 0, b = (q[ax] - v) * s >= 0; if (a) out.push(p); if (a !== b) { const t = (v - p[ax]) / (q[ax] - p[ax]); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } } return out; };
  return cut(cut(cut(cut(P, 0, x0, 1), 0, x1, -1), 1, z0, 1), 1, z1, -1);
}
