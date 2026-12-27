// Clothes you really put on. Every garment is cut out of the wearer's own body, a little wider than they are, so it fits
// whoever wears it, bends where they bend, and comes in any colour.
//   * a cut decides where the cloth is (neckline, sleeves, hem), layers are painted on top of it with exact edges
//     (stripes, lapels, zips, prints), extras stand off the body (collars, hoods, pockets)
//   * arms and legs that a short sleeve or a pair of shorts leaves bare get skin, when the look underneath has long ones
//   * characters.js draws them with the same bones as the body: one draw call per garment and body
import * as THREE from './three.js';
import { GeoBuilder, F, MODELS } from './models.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t;

// ---------------------------------------------------------------- the body
const HIDE_HAIR = 34; // colour distance under which cloth next to the neck is really somebody's hair
const LONG = new Set(['female', 'cit02', 'cit09', 'cit13', 'reba']); // looks with hair over the shoulders
const bodies = {};
export function bodyOf(name) {
  if (bodies[name] !== undefined) return bodies[name];
  const m = MODELS[name], ps = m && m.parts; if (!ps || ps.length < 9) return (bodies[name] = null);
  const S = ps[1].pivot[1], H = (ps[5].pivot[1] + ps[7].pivot[1]) / 2, cx = (ps[1].pivot[0] + ps[3].pivot[0]) / 2, W = Math.max(0.12, Math.abs(ps[1].pivot[0] - ps[3].pivot[0]) / 2);
  // one normal per point, whatever triangle or part it belongs to: the cloth can't tear where they meet
  const at = new Map(), key = (x, y, z) => Math.round(x * 800) * 73856093 ^ Math.round(y * 800) * 19349663 ^ Math.round(z * 800) * 83492791;
  const parts = ps.map((p) => { const P = p.geo.attributes.position.array, N = p.geo.attributes.normal.array, k = N instanceof Int8Array ? 1 / 127 : 1, n = P.length / 3, X = new Float32Array(n * 3), K = new Int32Array(n); for (let i = 0; i < n; i++) { const x = X[i * 3] = P[i * 3] + p.pivot[0], y = X[i * 3 + 1] = P[i * 3 + 1] + p.pivot[1], z = X[i * 3 + 2] = P[i * 3 + 2] + p.pivot[2], h = K[i] = key(x, y, z); let e = at.get(h); if (!e) at.set(h, e = [0, 0, 0]); e[0] += N[i * 3] * k; e[1] += N[i * 3 + 1] * k; e[2] += N[i * 3 + 2] * k; } return { X, K, n, C: p.geo.attributes.col.array, piv: p.pivot }; });
  for (const e of at.values()) { const l = Math.hypot(e[0], e[1], e[2]) || 1; e[0] /= l; e[1] /= l; e[2] /= l; }
  for (const p of parts) { p.N = new Float32Array(p.n * 3); for (let i = 0; i < p.n; i++) { const e = at.get(p.K[i]); p.N[i * 3] = e[0]; p.N[i * 3 + 1] = e[1]; p.N[i * 3 + 2] = e[2]; } let lo = 9; for (let i = 0; i < p.n; i++) lo = Math.min(lo, p.X[i * 3 + 1]); p.lo = lo; p.len = Math.max(0.1, p.piv[1] - lo); }
  // where a part meets its neighbours: both sides of a seam have to stand off by the same amount
  const own = new Map(); parts.forEach((p, j) => { for (let i = 0; i < p.n; i++) { let e = own.get(p.K[i]); if (!e) own.set(p.K[i], e = { m: 0, x: p.X[i * 3], y: p.X[i * 3 + 1], z: p.X[i * 3 + 2] }); e.m |= 1 << j; } });
  parts.forEach((p, j) => { p.seam = []; for (const o of j ? (j % 2 ? [0, j + 1] : [j - 1]) : [1, 3, 5, 7]) { const P = []; for (const e of own.values()) if (e.m >> j & 1 && e.m >> o & 1) P.push(e.x, e.y, e.z); if (P.length > 8) p.seam.push({ k: j && o ? (Math.max(j, o) > 4 ? 'knee' : 'elbow') : (j || o) > 4 ? 'hip' : 'shoulder', P }); } });
  // which way the cloth goes at every point so that it clears all the faces that meet there (a plain normal cuts corners
  // at a crease, and the body underneath would show through)
  const fc = new Map(); for (const p of parts) for (let t = 0; t + 2 < p.n; t += 3) {
    const X = p.X, a = t * 3, e = [X[a + 3] - X[a], X[a + 4] - X[a + 1], X[a + 5] - X[a + 2]], g = [X[a + 6] - X[a], X[a + 7] - X[a + 1], X[a + 8] - X[a + 2]], n = [e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]], l = Math.hypot(n[0], n[1], n[2]); if (l < 1e-7) continue;
    const k = 1 / l, f = [n[0] * k, n[1] * k, n[2] * k]; for (let j = 0; j < 3; j++) { const q = p.K[t + j]; let o = fc.get(q); if (!o) fc.set(q, o = []); if (o.length < 14) o.push(f); }
  }
  let way = 0; for (const [k, fs] of fc) { const e = at.get(k); for (const f of fs) way += Math.sign(e[0] * f[0] + e[1] * f[1] + e[2] * f[2]); }
  if (way < 0) for (const fs of fc.values()) for (const f of fs) if (!f.t) { f.t = 1; f[0] = -f[0]; f[1] = -f[1]; f[2] = -f[2]; }
  const mt = new Map(); for (const [k, fs] of fc) {
    const e = at.get(k), d = [e[0], e[1], e[2]]; if (fs.reduce((m, f) => m + d[0] * f[0] + d[1] * f[1] + d[2] * f[2], 0) < fs.length * 0.3) { d[0] = d[1] = d[2] = 0; for (const f of fs) for (let i = 0; i < 3; i++) d[i] += f[i] / fs.length; } for (let it = 0; it < 6; it++) for (const f of fs) { const s = d[0] * f[0] + d[1] * f[1] + d[2] * f[2]; if (s < 0.85) { const w = (0.85 - s) * 0.8; d[0] += f[0] * w; d[1] += f[1] * w; d[2] += f[2] * w; } }
    const l = Math.hypot(d[0], d[1], d[2]); if (l > 2) for (let i = 0; i < 3; i++) d[i] *= 2 / l; mt.set(k, d);
  }
  for (const p of parts) { p.M = new Float32Array(p.n * 3); for (let i = 0; i < p.n; i++) { const d = mt.get(p.K[i]) || at.get(p.K[i]); p.M[i * 3] = d[0]; p.M[i * 3 + 1] = d[1]; p.M[i * 3 + 2] = d[2]; } delete p.K; }
  let top = -9; for (let i = 0; i < parts[0].n; i++) top = Math.max(top, parts[0].X[i * 3 + 1]);
  // colours: hands for the skin, the top of the head for the hair
  const mean = (p, y0, y1) => { let r = 0, g = 0, b = 0, n = 0, sk = 0; for (let i = 0; i < p.n; i++) { const y = p.X[i * 3 + 1]; if (y < y0 || y > y1) continue; if (p.C[i * 4 + 3] === F.SKIN) sk++; r += p.C[i * 4]; g += p.C[i * 4 + 1]; b += p.C[i * 4 + 2]; n++; } return n ? { c: [r / n, g / n, b / n], paint: sk > n * 0.4 } : null; };
  const far = (a, b) => (a && b ? Math.hypot(a.c[0] - b.c[0], a.c[1] - b.c[1], a.c[2] - b.c[2]) : 999), arm = parts[2], leg = parts[6];
  const hand = mean(arm, arm.lo, arm.lo + arm.len * 0.3), mid = mean(arm, arm.piv[1] - arm.len * 0.5, arm.piv[1] - arm.len * 0.2), shin = mean(leg, leg.piv[1] - leg.len * 0.6, leg.piv[1] - leg.len * 0.2), hair = mean(parts[0], top - 0.05, top);
  // the neck: how wide it is just above the shoulders
  const y13 = S + (S - H) * 0.13, chin = chinOf(parts[0], cx, y13), yN = Math.min(y13, chin - 0.055), P0 = parts[0], hc = hair && hair.c, isSkin = (p, i) => p.C[i * 4 + 3] === F.SKIN || !!(hand && !hand.paint && p.C[i * 4 + 3] !== F.PAINT && Math.hypot(p.C[i * 4] - hand.c[0], p.C[i * 4 + 1] - hand.c[1], p.C[i * 4 + 2] - hand.c[2]) < 62), isHair = (p, i) => !!hc && (LONG.has(name) || p.X[i * 3 + 1] > yN + 0.08) && Math.hypot(p.C[i * 4] - hc[0], p.C[i * 4 + 1] - hc[1], p.C[i * 4 + 2] - hc[2]) < HIDE_HAIR;
  const low = yN < y13 - 0.004; // (a short neck: measured on the outline between the shoulders and the chin)
  let nx = 0, z0 = 9, z1 = -9, k = 0, clothTop = -9; for (let i = 0; i < P0.n; i++) { const x = P0.X[i * 3] - cx, y = P0.X[i * 3 + 1], z = P0.X[i * 3 + 2]; if (y < yN - 0.02 || y > Math.min(yN + 0.085, chin - 0.012) || Math.abs(x) > 0.1) continue; if (isSkin(P0, i)) { if (y > yN + 0.055 || Math.abs(x) > 0.08) continue; nx = Math.max(nx, Math.abs(x)); if (Math.abs(x) < 0.045) { z0 = Math.min(z0, z); z1 = Math.max(z1, z); } k++; } else if (!isHair(P0, i)) clothTop = Math.max(clothTop, y); }
  if (low) { let f = 9; for (let y = yN - 0.012; y < chin - 0.012; y += 0.008) f = Math.min(f, outline(P0, cx, y)[0]); if (f < 1) { const r = clamp((z1 - z0) / 2, 0.055, 0.066); z1 = f; z0 = f - r * 2; } if (nx < 0.03) nx = 0.058; }
  if (nx < 0.03 || z1 - z0 < 0.05) { nx = 0.056; z0 = -0.07; z1 = 0.045; }
  const zc = clamp((z0 + z1) / 2, -0.07, 0.06), neck = { y: yN, dv: (yN - y13) / (S - H), chin, z: zc, rx: clamp(nx, 0.05, 0.07), rz: clamp((z1 - z0) / 2, 0.05, 0.072), cloth: clothTop > yN - 0.01 ? clothTop : 0 };
  const B = { name, parts, S, H, W, cx, top, neck, tex: !!m.tex, skin: hand && !hand.paint ? hand.c.map((v) => v / 255) : null, bareArms: !!(mid && (mid.paint || far(mid, hand) < 46)), bareLegs: !!(shin && (shin.paint || far(shin, hand) < 46)), hair: hair && hair.c, long: LONG.has(name), skirt: parts[0].lo < H - 0.16 };
  smooth(B, isSkin, isHair); return (bodies[name] = B);
}

// how far forward (and back) somebody reaches on the middle line at a height, and from that where their chin starts: the
// biggest step forward above the narrowest bit of the throat
function outline(p, cx, y) {
  const X = p.X; let m = -9, b = 9;
  for (let t = 0; t + 2 < p.n; t += 3) {
    const a = t * 3, c = a + 3, d = a + 6, y1 = X[a + 1] - y, y2 = X[c + 1] - y, y3 = X[d + 1] - y; if ((y1 > 0 && y2 > 0 && y3 > 0) || (y1 < 0 && y2 < 0 && y3 < 0)) continue;
    const x1 = X[a] - cx, x2 = X[c] - cx, x3 = X[d] - cx, D = (y2 - y3) * (x1 - x3) + (x3 - x2) * (y1 - y3); if (Math.abs(D) < 1e-12) continue;
    const u = ((y3 - y2) * x3 - (x3 - x2) * y3) / D, v = ((y1 - y3) * x3 - (x1 - x3) * y3) / D, w = 1 - u - v; if (u < 0 || v < 0 || w < 0) continue;
    const z = u * X[a + 2] + v * X[c + 2] + w * X[d + 2]; m = Math.max(m, z); b = Math.min(b, z);
  }
  return [m, b];
}
function chinOf(p, cx, y0) {
  const f = []; for (let i = -6; i <= 14; i++) f.push(outline(p, cx, y0 + i * 0.01)[0]);
  let lo = 0; for (let i = 1; i <= 14; i++) if (f[i] > -5 && f[i] < f[lo]) lo = i; let best = 0.018, at = -1; for (let i = lo + 1; i < f.length; i++) if (f[i] - f[i - 1] > best) { best = f[i] - f[i - 1]; at = i; }
  return at < 0 ? y0 + 0.11 : y0 + (at - 6) * 0.01 - 0.006;
}

// A smooth shape for the cloth: people are modelled with a belt, a collar and rolled-up sleeves on. The chest becomes a
// radius per direction and height, arms and legs become even tubes, and what somebody was wearing is tucked inside (T:
// which group, the axis it shrinks to and how far; the vertex shader does it, see `aTuck` in render.js / ultra.js)
export const TUCK = { arms: 1, legs: 2, chest: 4, hips: 8 };
const ss = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
function smooth(B, isSkin, isHair) {
  const { parts, S, H, cx } = B, P0 = parts[0], A = 32, y0 = H - 0.1, dy = 0.025, R = Math.ceil((S + 0.02 - y0) / dy) + 1, L = S - H; let zc = 0, m = 0;
  for (let i = 0; i < P0.n; i++) { const v = (P0.X[i * 3 + 1] - H) / L; if (v > 0.1 && v < 0.8) { zc += P0.X[i * 3 + 2]; m++; } } zc = m ? zc / m : 0;
  let g = new Float32Array(A * R); // walk over the triangles, so big ones count everywhere they reach
  for (let t = 0; t < P0.n; t += 3) { const q = [0, 1, 2].map((j) => [P0.X[(t + j) * 3], P0.X[(t + j) * 3 + 1], P0.X[(t + j) * 3 + 2]]); if (Math.max(q[0][1], q[1][1], q[2][1]) < y0 || Math.min(q[0][1], q[1][1], q[2][1]) > S + 0.04) continue; if (B.long && isHair(P0, t)) continue;
    for (let a = 0; a <= 6; a++) for (let b = 0; a + b <= 6; b++) { const c = 6 - a - b, x = (q[0][0] * a + q[1][0] * b + q[2][0] * c) / 6 - cx, y = (q[0][1] * a + q[1][1] * b + q[2][1] * c) / 6, z = (q[0][2] * a + q[1][2] * b + q[2][2] * c) / 6 - zc, i = Math.round((Math.atan2(x, z) / Math.PI / 2 + 1) * A) % A, j = Math.round((y - y0) / dy); if (j >= 0 && j < R) g[j * A + i] = Math.max(g[j * A + i], Math.min(Math.hypot(x, z), B.W * 1.12)); } }
  for (let it = 0; it < 9; it++) { const o = new Float32Array(g); for (let j = 0; j < R; j++) for (let i = 0; i < A; i++) { let w = 0, v = 0; for (let e = -1; e <= 1; e++) for (let f = -1; f <= 1; f++) { const u = g[clamp(j + e, 0, R - 1) * A + (i + f + A) % A], h = (e ? 1 : 1.4) * (f ? (it < 3 ? 0.6 : 0.25) : 1); if (u > 0.02) { v += u * h; w += h; } } if (w) o[j * A + i] = v / w; } g = o; }
  B.zc = zc; B.env = (a, y) => { const u = ((a / Math.PI / 2 + 2) % 1) * A, w = clamp((y - y0) / dy, 0, R - 1.001), i = Math.floor(u) % A, j = Math.floor(w), fu = u - Math.floor(u), fw = w - j, at = (e, f) => g[(j + e) * A + (i + f) % A]; return mix(mix(at(0, 0), at(0, 1), fu), mix(at(1, 0), at(1, 1), fu), fw); };
  B.point = (a, y) => { const r = B.env(a, y), e = 0.04, ra = (B.env(a + e, y) - B.env(a - e, y)) / (2 * e), ry = (B.env(a, y + 0.02) - B.env(a, y - 0.02)) / 0.04, s = Math.sin(a), c = Math.cos(a), n = [s - c * ra / Math.max(0.05, r), -ry, c + s * ra / Math.max(0.05, r)], l = Math.hypot(...n); return [cx + s * r, y, zc + c * r, n[0] / l, n[1] / l, n[2] / l]; };
  // tubes: where the middle of the limb is and how thick, by height
  const tube = {}; for (const [a, b, arm] of [[1, 2, 1], [3, 4, 1], [5, 6, 0], [7, 8, 0]]) {
    const U = parts[a], D = parts[b], yw = D.piv[1] - D.len * (arm ? 0.55 : 0.78); let c = [0, 0], n = 0; const near = []; for (let i = 0; i < D.n; i++) if (Math.abs(D.X[i * 3 + 1] - yw) < D.len * (arm ? 0.05 : 0.07)) { c[0] += D.X[i * 3]; c[1] += D.X[i * 3 + 2]; n++; near.push(i); }
    c = n > 2 ? [c[0] / n, c[1] / n] : [D.piv[0], D.piv[2]]; let rw = 0; for (const i of near) rw += Math.hypot(D.X[i * 3] - c[0], D.X[i * 3 + 2] - c[1]) / n;
    const r2 = arm ? clamp(rw || 0.03, 0.026, 0.036) : clamp(rw || 0.045, 0.036, 0.05), r1 = arm ? clamp(r2 * 1.3, 0.036, 0.045) : clamp(r2 * 1.4, 0.054, 0.066), r0 = arm ? clamp(B.W * 0.33, 0.046, 0.062) : clamp(B.W * 0.5, 0.074, 0.092);
    const at = (y) => { const k = (U.piv[1] - y) / Math.max(0.05, U.piv[1] - D.piv[1]); if (k < 1) { const q = clamp(k, 0, 1); return [mix(U.piv[0], D.piv[0], k), mix(U.piv[2], D.piv[2], k), mix(r0, r1, q * (arm ? 1 : 0.9 + 0.1 * q))]; } const q = clamp((D.piv[1] - y) / Math.max(0.05, D.piv[1] - yw), 0, 1.4); return [mix(D.piv[0], c[0], q), mix(D.piv[2], c[1], q), mix(r1, r2, Math.min(1, q)) + (arm ? 0.003 : 0.008) * Math.sin(Math.min(1, q) * Math.PI)]; };
    tube[a] = tube[b] = at;
  }
  B.tube = tube; const foot = parts[6].lo + 0.105, ankle = foot + 0.02;
  parts.forEach((p, i) => {
    p.O = p.X; { p.X = new Float32Array(p.O); p.N = new Float32Array(p.N); p.M = new Float32Array(p.M); } p.T = new Float32Array(p.n * 4);
    const hip = p.seam.filter((q) => q.k === 'hip'), low = p.piv[1] - p.len * 0.57;
    for (let q = 0; q < p.n; q++) {
      const x = p.O[q * 3], y = p.O[q * 3 + 1], z = p.O[q * 3 + 2]; let t = 0, P = null;
      if (!i) {
        const v = (y - H) / L; t = ss(-0.1, 0.03, v) * (1 - ss(0.8, 0.97, v)); if (t > 0 && v < 0.3) for (const S2 of p.seam) if (S2.k === 'hip') { let d = 1; for (let e = 0; e < S2.P.length; e += 3) d = Math.min(d, (x - S2.P[e]) ** 2 + (y - S2.P[e + 1]) ** 2 + (z - S2.P[e + 2]) ** 2); t *= ss(0, 0.08, Math.sqrt(d)); } if (t > 0) P = B.point(Math.atan2(x - cx, z - zc), y);
        const lowN = B.neck.dv < -0.007, nk = v > 1.02 + B.neck.dv && Math.abs(x - cx) < (lowN ? 0.19 : 0.12), hr = v > 0.6 && B.long && isHair(p, q); if (!hr && (y < B.neck.y - 0.012 || nk && y < (lowN && p.X[q * 3 + 2] < B.neck.z + 0.02 ? B.neck.y + 0.075 : Math.max(B.neck.y + 0.05, B.neck.cloth + 0.006)) && !isSkin(p, q) && !isHair(p, q))) { p.T[q * 4] = v < 0.12 ? TUCK.hips : TUCK.chest; p.T[q * 4 + 1] = cx - p.piv[0]; p.T[q * 4 + 2] = (nk ? B.neck.z : zc) - p.piv[2]; p.T[q * 4 + 3] = nk && y >= B.neck.y - 0.012 ? -10 - (B.neck.y - 0.05 - p.piv[1]) : v < -0.06 ? -10 - (H + 0.02 - p.piv[1]) : mix(0.6, 0.66, ss(0.85, 1.02, v)); }
      } else {
        const [ax, az, r] = tube[i](y), dx = x - ax, dz = z - az, l = Math.hypot(dx, dz) || 1; t = 1; for (const S2 of hip) { let d = 1; for (let e = 0; e < S2.P.length; e += 3) d = Math.min(d, (x - S2.P[e]) ** 2 + (y - S2.P[e + 1]) ** 2 + (z - S2.P[e + 2]) ** 2); t = Math.min(t, ss(0, 0.17, Math.sqrt(d))); } if (i > 5 && !(i % 2)) t *= ss(foot - 0.035, foot + 0.035, y); if (i < 5 && !(i % 2)) t *= ss(low - 0.03, low, y);
        P = [ax + dx / l * r, y, az + dz / l * r, dx / l, 0, dz / l];
        const hide = i % 2 ? true : i < 5 ? y > low : y > ankle; if (hide) { const h = 0; p.T[q * 4] = i < 5 ? TUCK.arms : TUCK.legs; p.T[q * 4 + 1] = ax - p.piv[0]; p.T[q * 4 + 2] = az - p.piv[2]; p.T[q * 4 + 3] = h; }
      }
      if (P && t > 0) { for (let k = 0; k < 3; k++) { p.X[q * 3 + k] = mix(p.X[q * 3 + k], P[k], t); p.N[q * 3 + k] = mix(p.N[q * 3 + k], P[k + 3], t); p.M[q * 3 + k] = mix(p.M[q * 3 + k], P[k + 3], t); } const l = Math.hypot(p.N[q * 3], p.N[q * 3 + 1], p.N[q * 3 + 2]) || 1; for (let k = 0; k < 3; k++) p.N[q * 3 + k] /= l; }
    }
  });
}
// cloth woven round the body: rows of rings with their own joint weights (w: how much a point follows the next bone)
function weave(rows, other) { // rows of [x, y, z, nx, ny, nz, w]
  const X = [], N3 = [], W = [], put = (q) => { X.push(q[0], q[1], q[2]); N3.push(q[3], q[4], q[5]); W.push(q[6] || 0); };
  for (let j = 0; j + 1 < rows.length; j++) { const n = rows[j].length; for (let i = 0; i < n; i++) { const a = rows[j][i], b = rows[j][(i + 1) % n], c = rows[j + 1][(i + 1) % n], d = rows[j + 1][i]; put(a); put(b); put(c); put(a); put(c); put(d); } }
  return { X, N: N3, M: N3, W, n: W.length, other };
}
const bend = (d, L) => 0.5 * (1 - ss(0, L, Math.abs(d)));
export function limb(B, i) { // one arm or leg part as a tube; an upper arm has a round shoulder on top
  const k = 'L' + i; if (B[k]) return B[k]; const p = B.parts[i], arm = i < 5, up = i % 2, o = up ? i + 1 : i - 1, yj = up ? B.parts[o].piv[1] : p.piv[1], y1 = up ? yj : p.lo + (arm ? 0 : 0.02), n = arm ? 12 : 14, J = arm ? 0.07 : 0.08, rows = [], m = up ? 8 : 9, top = p.piv[1];
  const ring = (y, f, ny) => { const [ax, az, r] = B.tube[i](y), o2 = []; for (let a = 0; a < n; a++) { const s = Math.sin(a / n * Math.PI * 2), c = Math.cos(a / n * Math.PI * 2), h = Math.sqrt(Math.max(0, 1 - ny * ny)); o2.push([ax + s * r * f, y, az + c * r * f, s * h, ny, c * h, up && !arm && y > (top + yj) / 2 ? bend(top - y, 0.12) : bend(y - yj, J)]); } return o2; };
  if (up && arm) for (const t of [1, 0.75, 0.5, 0.25]) { const a = t * Math.PI / 2, r = B.tube[i](top)[2]; rows.push(ring(top + Math.sin(a) * r * 0.55, Math.max(0.02, Math.cos(a)), Math.sin(a))); }
  if (up && !arm) rows.push(ring(top + 0.05, 0.9, 0));
  for (let q = 0; q <= m; q++) rows.push(ring(top + (y1 - top) * q / m, 1, 0));
  const mid = (top + yj) / 2; return (B[k] = weave(rows.map((r) => r.slice().reverse()), up && !arm ? (q) => (q[1] > mid ? 0 : o) : () => o));
}
const legBy = (B) => (q) => (q[0] - B.cx) * (B.parts[5].piv[0] - B.cx) > 0 ? 5 : 7;
const hipW = (B, x, y) => bend(Math.max(0, y - (B.H - 0.05)), 0.13) * ss(0, 0.06, Math.abs(x - B.cx));
function hipsOf(B, waist) { // the seat of a pair of trousers: from the waist down between the legs
  const L = B.S - B.H, n = 28, rows = [], y0 = B.H + waist * L, T = B.tube[5](B.H - 0.05), half = Math.abs(T[0] - B.cx) + T[2] * 1.04, deep = T[2] * 1.06, z = T[1]; const ring = (y, k, sq) => { const r = []; for (let a = 0; a < n; a++) { const an = a / n * Math.PI * 2, q = B.point(an, Math.max(y, B.H - 0.01)), s = Math.sin(an), c = Math.cos(an), e = [B.cx + s * half * sq, z + c * deep * sq]; r.push([mix(q[0], e[0], k), y, mix(q[2], e[1], k), q[3], mix(q[4], -0.9, k > 0.98 && sq < 0.9 ? 1 : 0), q[5], hipW(B, mix(q[0], e[0], k), y)]); } return r; };
  for (let j = 0; j <= 4; j++) rows.push(ring(y0 + (B.H + 0.02 - y0) * j / 4, 0, 1)); rows.push(ring(B.H - 0.02, 0.45, 1), ring(B.H - 0.055, 0.85, 1), ring(B.H - 0.085, 1, 0.97), ring(B.H - 0.1, 1, 0.6), ring(B.H - 0.1, 1, 0.02)); return weave(rows.map((r) => r.slice().reverse()), legBy(B));
}
// what has to be tucked away for these clothes: bits of TUCK
export function tuckFor(fits, model) { const B = fits && bodyOf(model); if (!B) return 0; let h = 0; for (const f of fits) { if (f.g.slot === 'top') h |= TUCK.chest | TUCK.arms; if (f.g.slot === 'bottom') h |= TUCK.hips | TUCK.legs; } return h; }
export function tuckOf(model) { const B = bodyOf(model); return B ? B.parts.map((p) => p.T) : null; }

// ---------------------------------------------------------------- cutting
// a corner: [x, y, z, nx, ny, nz, u, v, w, r, g, b]. On the torso u = across (1 = the shoulder joint), v = up (0 = hips,
// 1 = shoulders); on a limb v = along it (0 = the joint, 1 = the end), u = front to back (metres * 20), w = outwards. Then which way it moves when it stands off, and where on the body it came from
const N = 18;
function split(poly, f) { // the half where f is positive, and the rest
  let a = 0, b = 0; const d = poly.map((p) => { const v = f(p); if (v >= 0) a++; else b++; return v; });
  if (!b) return [poly, null]; if (!a) return [null, poly];
  const I = [], O = [];
  for (let i = 0; i < poly.length; i++) { const p = poly[i], j = (i + 1) % poly.length, q = poly[j]; (d[i] >= 0 ? I : O).push(p); if ((d[i] >= 0) !== (d[j] >= 0)) { const t = d[i] / (d[i] - d[j]), m = new Array(N); for (let k = 0; k < N; k++) m[k] = p[k] + (q[k] - p[k]) * t; I.push(m); O.push(m); } }
  return [I.length > 2 ? I : null, O.length > 2 ? O : null];
}
// layers: a convex shape in u, v (any winding), on the front (1), the back (-1, drawn as you'd see it) or both (0)
const shape = (side, pts, c) => { let A = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; A += p[0] * q[1] - q[0] * p[1]; } if (side < 0) { pts = pts.map(([u, v]) => [-u, v]); A = -A; } if (A < 0) pts = pts.slice().reverse(); return { side, pts, c, u0: Math.min(...pts.map((p) => p[0])), u1: Math.max(...pts.map((p) => p[0])), v0: Math.min(...pts.map((p) => p[1])), v1: Math.max(...pts.map((p) => p[1])) }; };
const rect = (side, u0, v0, u1, v1, c) => shape(side, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], c);
const band = (v0, v1, c) => rect(0, -9, v0, 9, v1, c);
const disc = (side, u, v, ru, rv, c, n = 8, a0 = 0, a1 = Math.PI * 2) => { const P = [], full = a1 - a0 > 6.2; for (let i = 0; i < n + (full ? 0 : 1); i++) { const a = a0 + (a1 - a0) * i / n; P.push([u + Math.cos(a) * ru, v + Math.sin(a) * rv]); } return shape(side, P, c); };

// colours: 'a' and 'b' are the garment's own two, 's' is skin, a number is what it is; ['a', 0.8] = a darker shade
const shadeOf = (c) => (Array.isArray(c) ? c : [c, 1]);
class Cut {
  constructor(B) { this.B = B; this.fade = 0.07; this.j = { shoulder: 0.014, elbow: 0.012, hip: 0.012, knee: 0.01 }; this.p = []; this.n = []; this.c = []; this.part = []; this.base = []; this.w = []; this.p2 = []; this.jw = -1; this.jp = 0; }
  corner(part, x, y, z, nx, ny, nz, c, s, bx, by, bz) {
    const q = this.B.parts[part].piv; this.p.push(x - q[0], y - q[1], z - q[2]); const l = Math.hypot(nx, ny, nz) || 1; this.n.push(Math.round(nx / l * 127), Math.round(ny / l * 127), Math.round(nz / l * 127));
    const k = clamp(s * 255, 0, 255) | 0; if (c === 'a') this.c.push(k, k, k, F.PAINT); else if (c === 'b') this.c.push(k, k, k, F.PAINT2); else if (c === 's') this.c.push(k, k, k, F.SKIN); else this.c.push(Math.min(255, (c >> 16 & 255) * s), Math.min(255, (c >> 8 & 255) * s), Math.min(255, (c & 255) * s), c === 0xfffffe ? F.EMIT : 255);
    this.part.push(part); this.base.push(bx - q[0], by - q[1], bz - q[2]); this.w.push(this.jw); this.p2.push(this.jp);
  }
  // part i: keep = functions that must all be positive, layers painted over base, grow(p) = how far it stands off
  piece(i, { base = 'a', keep = [], layers = [], grow = 0.014, limb = 0, bump, noHair, src }) {
    const B = this.B, p = B.parts[i], G = src || p, X = G.X, NN = G.N, MM = G.M, OO = G.O || G.X, gf = typeof grow === 'function' ? grow : () => grow, k = 1 / (B.S - B.H), sg = limb ? Math.sign(p.piv[0] - B.cx) || 1 : 1;
    for (let t = 0; t < G.n; t += 3) {
      if (!src && noHair && B.long && B.hair) { const o = t * 4; if (X[t * 3 + 1] > B.S - 0.2 && Math.hypot(p.C[o] - B.hair[0], p.C[o + 1] - B.hair[1], p.C[o + 2] - B.hair[2]) < HIDE_HAIR && Math.hypot(X[t * 3] - B.cx, X[t * 3 + 2] - B.neck.z) < 0.17) continue; }
      let poly = []; for (let j = 0; j < 3; j++) { const q = (t + j) * 3, x = X[q], y = X[q + 1], z = X[q + 2]; poly.push([x, y, z, NN[q], NN[q + 1], NN[q + 2], limb ? (z - p.piv[2]) * 20 : (x - B.cx) / B.W, limb ? (p.piv[1] - y) / p.len : (y - B.H) * k, limb ? (x - p.piv[0]) * sg * 20 : z, MM[q], MM[q + 1], MM[q + 2], OO[q], OO[q + 1], OO[q + 2], 1, 0, G.W ? G.W[t + j] : -1]); if (!src) for (const S of p.seam) for (const q of poly) { let d = 1; for (let e = 0; e < S.P.length; e += 3) { const a = q[12] - S.P[e], b2 = q[13] - S.P[e + 1], b3 = q[14] - S.P[e + 2], l = a * a + b2 * b2 + b3 * b3; if (l < d) d = l; } const f = clamp(Math.sqrt(d) / (S.k === 'hip' ? this.fade : 0.06), 0, 1); if (f < q[15]) { q[15] = f; q[16] = this.j[S.k]; } } }
      for (const f of keep) { poly = split(poly, f)[0]; if (!poly) break; } if (!poly) continue;
      const nz = limb ? (poly[0][3] + poly[1][3] + poly[2][3]) * sg : poly[0][5] + poly[1][5] + poly[2][5]; let fr = [[poly, base]];
      for (const L of layers) {
        if (L.side && L.side * nz <= 0.02) continue; const out = [];
        for (const f of fr) {
          let u0 = 99, u1 = -99, v0 = 99, v1 = -99; for (const q of f[0]) { u0 = Math.min(u0, q[6]); u1 = Math.max(u1, q[6]); v0 = Math.min(v0, q[7]); v1 = Math.max(v1, q[7]); }
          if (u1 < L.u0 || u0 > L.u1 || v1 < L.v0 || v0 > L.v1) { out.push(f); continue; }
          let ins = f[0]; for (let e = 0; e < L.pts.length && ins; e++) { const a = L.pts[e], b = L.pts[(e + 1) % L.pts.length], [I, O] = split(ins, (q) => (b[0] - a[0]) * (q[7] - a[1]) - (b[1] - a[1]) * (q[6] - a[0])); if (O) out.push([O, f[1]]); ins = I; } if (ins) out.push([ins, L.c]);
        }
        fr = out;
      }
      for (const [P, c0] of fr) {
        const [c, s] = shadeOf(c0), V = P.map((q) => { let g = c === 's' ? 0.005 : gf(q), f = 1; if (c !== 's' && q[15] < 1) { g = mix(q[16], g, q[15]); f = q[15]; } if (bump) g += bump(q)[0] * f; const ny = bump ? q[4] + bump(q)[1] * f : q[4]; return [q[0] + q[9] * g, q[1] + q[10] * g * (q[10] > 0 ? 1 : 0.6), q[2] + q[11] * g, q[3], ny, q[5], s * (c === 's' ? 1 : fold(q, limb)), q[12], q[13], q[14], q[17], src && src.W ? src.other(q) : 0]; });
        for (let j = 1; j + 1 < V.length; j++) for (const q of [V[0], V[j], V[j + 1]]) { this.jw = q[10]; this.jp = q[11]; this.corner(i, q[0], q[1], q[2], q[3], q[4], q[5], c, q[6], q[7], q[8], q[9]); this.jw = -1; }
      }
    }
  }
  // things that stand off the body: a grid of points with smooth normals (they move with the part they're on)
  sheet(part, rows, col, flip) {
    const [c, s] = shadeOf(col), R = rows.length, C = rows[0].length, nr = rows.map((r) => r.map(() => [0, 0, 0]));
    const acc = (a, b, d, ia, ib, id) => { const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; if (flip) for (let k = 0; k < 3; k++) n[k] = -n[k]; for (const [i, j] of [ia, ib, id]) for (let k = 0; k < 3; k++) nr[i][j][k] += n[k]; };
    for (let i = 0; i + 1 < R; i++) for (let j = 0; j + 1 < C; j++) { acc(rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], [i, j], [i, j + 1], [i + 1, j + 1]); acc(rows[i][j], rows[i + 1][j + 1], rows[i + 1][j], [i, j], [i + 1, j + 1], [i + 1, j]); }
    const put = (i, j) => { const p = rows[i][j], n = nr[i][j]; this.corner(part, p[0], p[1], p[2], n[0], n[1], n[2], c, s, p[0], p[1], p[2]); };
    for (let i = 0; i + 1 < R; i++) for (let j = 0; j + 1 < C; j++) for (const [a, b] of [[i, j], [i, j + 1], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i + 1, j]]) put(a, b);
  }
  // a collar or a rib around the neck: open at the front by `gap` radians, from (radius + r0) at y0 to (radius + r1) at y1
  collar(y0, y1, r0, r1, c, gap = 0, drop = 0, thick = 0.006) {
    const K = this.B.neck, n = 20, ring = (y, r, dy) => { const o = []; for (let i = 0; i <= n; i++) { const a = gap / 2 + (Math.PI * 2 - gap) * i / n, f = Math.cos(a); o.push([this.B.cx + Math.sin(a) * (K.rx + r), K.y + y - Math.max(0, f) * drop - f * 0.016 + dy, K.z + f * (K.rz + r)]); } return o; };
    this.sheet(0, [ring(y0, r0, 0), ring(y1, r1, 0), ring(y1, r1 + thick, 0.002), ring(y0, r0 + thick * 1.6, 0)], c, true);
  }
  // how far forward (1) or back (-1) the torso reaches at u, v
  face(u, v, side = 1) { const B = this.B, X = B.parts[0].X, x = B.cx + u * B.W, y = B.H + v * (B.S - B.H); let b = side > 0 ? -9 : 9; for (let i = 0; i < B.parts[0].n; i++) if (Math.abs(X[i * 3] - x) < 0.045 && Math.abs(X[i * 3 + 1] - y) < 0.04) b = side > 0 ? Math.max(b, X[i * 3 + 2]) : Math.min(b, X[i * 3 + 2]); if (v < 0.86) { let e = 9; for (let k = -12; k <= 12; k++) { const P = B.point((side > 0 ? 0 : Math.PI) + k * 0.1, y); if (Math.abs(P[0] - x) < e) { e = Math.abs(P[0] - x); b = P[2]; } } } return Math.abs(b) > 8 ? side * 0.12 : b; }
  block(part, x0, y0, z0, x1, y1, z1, col) { // a small box
    const [c, s] = shadeOf(col), v = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
    for (const [q, n] of [[[4, 5, 6, 7], [0, 0, 1]], [[1, 0, 3, 2], [0, 0, -1]], [[5, 1, 2, 6], [1, 0, 0]], [[0, 4, 7, 3], [-1, 0, 0]], [[3, 7, 6, 2], [0, 1, 0]], [[0, 1, 5, 4], [0, -1, 0]]]) for (const k of [0, 1, 2, 0, 2, 3]) { const p = v[q[k]]; this.corner(part, p[0], p[1], p[2], n[0], n[1], n[2], c, s, p[0], p[1], p[2]); }
  }
  done() { return { pos: new Float32Array(this.p), nor: new Int8Array(this.n), col: new Uint8Array(this.c), part: new Uint8Array(this.part), base: new Float32Array(this.base), w: new Float32Array(this.w), p2: new Uint8Array(this.p2), n: this.part.length }; }
}
// cloth hangs in soft folds: a few percent of light and dark
const fold = (q, limb) => (limb ? 0.965 + 0.035 * Math.sin(q[7] * 26 + q[6] * 2.2) * Math.sin(q[7] * 9 + 1) : 0.97 + 0.03 * Math.sin(q[6] * 7 + q[7] * 11) * Math.sin(q[7] * 17 + q[6] * 3)) - (q[4] < -0.5 ? 0.12 : 0);

// ---------------------------------------------------------------- patterns
const u1 = 1 / 0.17, v1 = 1 / 0.5; // a metre across and a metre up, on an average torso
const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' };
function digits(str, side, v, h, c) { // big block numbers
  const out = [], hu = h * u1, hv = h * v1, w = hu * 0.58, t = 0.2; [...str].forEach((d, i) => { const x = (i - (str.length - 1) / 2) * w * 1.28 - w / 2, y = v - hv / 2, R = (a, b, e, f) => out.push(rect(side, x + a * w, y + b * hv, x + e * w, y + f * hv, c)), s = SEG[d] || ''; if (s.includes('a')) R(0, 1 - t * 0.6, 1, 1); if (s.includes('g')) R(0, 0.5 - t * 0.3, 1, 0.5 + t * 0.3); if (s.includes('d')) R(0, 0, 1, t * 0.6); if (s.includes('f')) R(0, 0.5, t * 1.3, 1); if (s.includes('b')) R(1 - t * 1.3, 0.5, 1, 1); if (s.includes('e')) R(0, 0, t * 1.3, 0.5); if (s.includes('c')) R(1 - t * 1.3, 0, 1, 0.5); });
  return out;
}
let seed = 1; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
function flowers(limb, n, c, leaf, s0) { // hibiscus all over
  seed = s0; const out = [], ru = limb ? 0.55 : 0.036 * u1, rv = limb ? 0.1 : 0.036 * v1;
  for (let i = 0; i < n; i++) { const side = i % 2 ? 1 : -1, u = limb ? (rnd() - 0.5) * 1.8 : (rnd() - 0.5) * 2.1, v = limb ? 0.1 + rnd() * 0.6 : -0.05 + rnd() * 1.05, a = rnd() * 3, lz = (x, y, L, w, b, col) => { const dx = Math.cos(b), dy = Math.sin(b); return shape(side, [[x, y], [x + dx * L * ru * 0.5 - dy * w * ru, y + dy * L * rv * 0.5 + dx * w * rv], [x + dx * L * ru, y + dy * L * rv], [x + dx * L * ru * 0.5 + dy * w * ru, y + dy * L * rv * 0.5 - dx * w * rv]], col); }; out.push(lz(u, v, 1.9, 0.26, a + 0.5, leaf), lz(u, v, 1.8, 0.24, a + 3.4, leaf)); for (let k = 0; k < 5; k++) out.push(lz(u, v, 1.0, 0.36, a + k * 1.257, c)); out.push(disc(side, u, v, ru * 0.22, rv * 0.22, 0xffd23f, 5)); }
  return out;
}
const palm = (side, v, c) => { const o = [], U = (m) => m * u1, V = (m) => v + m * v1; o.push(shape(side, [[U(-0.008), V(-0.08)], [U(0.012), V(-0.08)], [U(0.02), V(0.035)], [U(0.008), V(0.035)]], c)); for (const [a, L] of [[0.2, 0.075], [0.9, 0.07], [1.7, 0.062], [2.5, 0.072], [3.2, 0.078], [-0.35, 0.06], [3.75, 0.062]]) { const x = 0.014, y = 0.036, dx = Math.cos(a), dy = Math.sin(a); o.push(shape(side, [[U(x), V(y)], [U(x + dx * L * 0.5 - dy * 0.013), V(y + dy * L * 0.5 + dx * 0.013)], [U(x + dx * L), V(y + dy * L - 0.018)], [U(x + dx * L * 0.5 + dy * 0.012), V(y + dy * L * 0.5 - dx * 0.012)]], c)); } return o; };
const sunset = (side, v) => { const r = 0.082, o = [disc(side, 0, v, r * u1, r * v1, 0xff5f6d, 16)]; o.push(disc(side, 0, v + 0.004, r * u1 * 0.98, r * v1 * 0.98, 0xffb347, 12, 0.18, Math.PI - 0.18)); for (let i = 0; i < 4; i++) o.push(rect(side, -r * u1, v - 0.012 * v1 - i * 0.019 * v1, r * u1, v - 0.012 * v1 - i * 0.019 * v1 + (0.004 + i * 0.0022) * v1, 'a')); return o; };
const buttons = (v0, v1b, n, c, u = 0) => Array.from({ length: n }, (_, i) => disc(1, u, mix(v0, v1b, n > 1 ? i / (n - 1) : 0), 0.0065 * u1, 0.0065 * v1, c, 7));
const LINE = 0.0035 * u1, dk = (s = 0.72) => ['a', s];

// ---------------------------------------------------------------- the pattern book
const neck = (d, k = 0.9) => (q) => d - q[7] - q[8] * k;                  // the neckline: lower at the front
const hem = (v) => (q) => q[7] - v;
const loose = (g, h = 0.6) => (q) => g * (1 + h * clamp(0.9 - q[7], 0, 1));
// sleeves: to = how far down the upper arm (0..1) or, above 1, the forearm; then skin to the wrist
function sleeves(K, { to = 1.56, grow = 0.012, layers = [], cuff, cuffAt = 0.05, base = 'a', skin = true, bump }) {
  const B = K.B, wrist = 0.57, was = K.j.shoulder; if (!skin) K.j.shoulder = grow; K.j.elbow = grow * 1.1;
  const g = (q) => grow * (1 + 0.5 * clamp(q[7] / Math.max(0.2, Math.min(1, to)), 0, 1) * (to < 1 ? 1 : 0.4));
  for (const [u, f] of [[1, 2], [3, 4]]) {
    if (to > 0.02) K.piece(u, { limb: 1, base, bump, src: limb(B, u), keep: to < 1 ? [(q) => to - q[7]] : [], layers: layers.concat(cuff && to < 1 ? [band(to - cuffAt, 2, cuff)] : []), grow: g });
    if (to > 1) K.piece(f, { limb: 1, base, bump, src: limb(B, f), keep: [(q) => to - 1 - q[7]], layers: cuff ? [...layers, band(to - 1 - cuffAt, 2, cuff)] : layers, grow: (q) => grow * (cuff && q[7] > to - 1 - cuffAt ? 0.8 : 1.2) });
    if (skin) { if (to < 1) K.piece(u, { limb: 1, base: 's', src: limb(B, u), keep: to > 0.02 ? [(q) => q[7] - to + 0.04] : [] }); K.piece(f, { limb: 1, base: 's', src: limb(B, f), keep: [(q) => wrist - q[7], ...(to > 1 ? [(q) => q[7] - to + 1.04] : [])] }); }
  }
  K.j.shoulder = was;
}
const torso = (K, o) => {
  const g = o.grow || loose(0.013), at = (v) => (typeof g === 'function' ? g([0, 0, 0, 0, 0, 0, 0, v, 0]) : g), h = o.hem === undefined ? -0.12 : o.hem; K.j.shoulder = at(0.95); 
  // one shape from the hem over the chest and the shoulders to the neck
  const B = K.B, L = B.S - B.H, top = 0.84, rows = Math.max(6, Math.ceil((top - h) * 13)), n = 28, P = [], k = B.neck; for (let j = 0; j <= rows; j++) { const v = h + (top - h) * j / rows, r = []; for (let i = 0; i < n; i++) { const q = B.point(i / n * Math.PI * 2, B.H + Math.max(v, -0.06) * L); q[1] = B.H + v * L; if (v < 0.02) { q[4] *= 0.3; const w = 1 + (0.02 - v) * 0.28; q[0] = B.cx + (q[0] - B.cx) * w; q[2] = B.zc + (q[2] - B.zc) * w; } q[6] = hipW(B, q[0], q[1]); r.push(q); } P.push(r); }
  const chest = P[P.length - 1], Y = [chest.map((q) => q.slice(0, 3))], y1 = B.H + top * L, sx = B.W * 0.98 + 0.012; // the yoke: straight up to the shoulder, then in along the slope of it
  for (const [t, u] of [[0.35, 0], [0.7, 0.04], [0.95, 0.14], [1, 0.3], [1, 0.5], [1, 0.72], [1, 0.9], [1, 1]]) Y.push(chest.map((q, i) => { const a = i / n * Math.PI * 2, s = Math.sin(a), c = Math.cos(a), ex = mix(q[0] - B.cx, Math.sign(s) * Math.max(Math.abs(q[0] - B.cx), sx * Math.pow(Math.abs(s), 0.6)), Math.min(1, t * 1.2)), ez = (q[2] - B.zc) * (1 - 0.12 * t), nx = s * (k.rx + 0.012), nz = c * (k.rz + 0.012), f = u * u * (3 - 2 * u) * 0.4 + u * 0.6; return [B.cx + mix(ex, nx, f), mix(y1, B.S + 0.018, t) + (k.y + 0.012 - B.S - 0.018) * Math.pow(u, 1.15) * (1 - 0.16 * Math.max(0, c) * Math.sin(u * Math.PI)), mix(B.zc + ez, k.z + nz, f)]; }));
  for (let j = 1; j < Y.length; j++) P.push(Y[j].map((q, i) => { const a = Y[j][(i + 1) % n], b = Y[j][(i + n - 1) % n], c = Y[Math.min(j + 1, Y.length - 1)][i], d = Y[j - 1][i], e = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], f = [c[0] - d[0], c[1] - d[1], c[2] - d[2]], m = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(...m) || 1, w = m[1] < 0 && Math.abs(m[1]) > Math.abs(m[0]) + Math.abs(m[2]) ? -1 : (m[0] * (q[0] - B.cx) + m[2] * (q[2] - B.zc) + m[1] * 0.05) < 0 ? -1 : 1; return [q[0], q[1], q[2], m[0] / l * w, m[1] / l * w, m[2] / l * w, 0]; }));
  K.piece(0, Object.assign({}, o, { keep: [neck((o.neck || 1.13) + (k.dv < -0.007 ? k.dv + 0.03 : k.dv), k.dv < -0.007 ? 0.4 : 0.9)], grow: g, src: weave(P, legBy(B)) }));
  // the base of the neck, and the rest of it for somebody who had a collar on
  const ring = (y, e, f = 0) => { const o2 = []; for (let i = 0; i <= 18; i++) { const a = i / 18 * Math.PI * 2; o2.push([B.cx + Math.sin(a) * (k.rx + e), y - f * Math.max(0, Math.cos(a)), k.z + Math.cos(a) * (k.rz + e)]); } return o2; };
  K.sheet(0, [ring(k.y - 0.1, 0.034), ring(k.y - 0.045, 0.02), ring(k.y - 0.012, 0.005), ...(k.cloth ? [ring(Math.min(k.cloth, k.y + 0.04) + 0.012, 0.001, 0.012), ring(Math.max(k.cloth, k.y + 0.04) + 0.012, -0.002, 0.05)] : [ring(k.y + 0.004, 0.001)])], 's', false);
};
const rib = (K, c, g = 0.01) => K.collar(-0.012, 0.004, g - 0.004, g - 0.007, c, 0, 0, 0.005);
const flap = (K, c, gap = 0.7) => { K.collar(-0.006, 0.03, 0.006, 0.01, c, gap * 0.7, 0, 0.004); K.collar(0.03, -0.012, 0.012, 0.03, c, gap, 0.012, 0.004); };
function hood(K, c) { // lying on the shoulders
  const B = K.B, k = B.neck, rows = [], n = 18, m = 7; for (let j = 0; j <= m; j++) { const t = j / m * Math.PI * 1.25 - 0.5, r = []; for (let i = 0; i <= n; i++) { const a = -2.3 + 4.6 * i / n, back = (Math.cos(a) + 1) / 2, th = 0.016 + 0.034 * back, R = 0.018 + th * 0.8; r.push([B.cx + Math.sin(a) * (k.rx + R + Math.cos(t) * th), k.y - 0.012 - (1 - back) * 0.035 - back * 0.012 + Math.sin(t) * th * 1.15, k.z - Math.cos(a) * (k.rz + R + Math.cos(t) * th)]); } rows.push(r); } K.sheet(0, rows, c, false);
}
const lapels = (c, deep, wide = 0.62) => [shape(1, [[0, deep], [0.05, deep], [wide, 0.86], [wide * 0.62, 0.92], [0.36, 1.2]], c), shape(1, [[0, deep], [-0.05, deep], [-wide, 0.86], [-wide * 0.62, 0.92], [-0.36, 1.2]], c)];
// trousers: the hips, then both legs down to `to` (thigh 0..1, shin 1..2), then skin
function legs(K, { to = 1.86, grow = 0.009, layers = [], hips = [], cuff, cuffAt = 0.05, base = 'a', belt = 0x2a1c14, waist = 0.19, flare = 0 }) {
  const B = K.B, ankle = 1 - 0.1 / B.parts[6].len, snug = Math.min(grow, 0.01); // snug where a shirt hangs over it
  K.piece(0, { base, src: hipsOf(B, waist), grow: snug, layers: [...hips, ...(belt ? [band(waist - 0.05, 9, belt), rect(1, -0.1, waist - 0.052, 0.1, 9, 0xc9b071)] : [band(waist - 0.045, 9, ['a', 0.82])])] });
  const long = to > 1.7; // (long ones get a little wider at the bottom: they fall over a shoe)
  for (const [t, w] of [[5, 6], [7, 8]]) {
    const T = limb(B, t), D = limb(B, w), g = (q) => mix(snug, grow * (1 + (to < 1 ? 0.9 * q[7] : 0)), clamp(q[7] * 3, 0, 1));
    K.piece(t, { limb: 1, base, src: T, keep: to < 1 ? [(q) => to - q[7]] : [], layers: layers.concat(cuff && to < 1 ? [band(to - cuffAt, 9, cuff)] : []), grow: g });
    if (to > 1) K.piece(w, { limb: 1, base, src: D, keep: [(q) => to - 1 - q[7]], layers: [...layers, ...(cuff ? [band(to - 1 - cuffAt, 9, cuff)] : [])], grow: (q) => grow * (1 + flare * clamp((q[7] - 0.3) / 0.6, 0, 1)) + (long ? 0.011 * clamp((q[7] - 0.4) / 0.4, 0, 1) : 0) });
    if (!long) { if (to < 1) K.piece(t, { limb: 1, base: 's', src: T, keep: [(q) => q[7] - to + 0.05] }); K.piece(w, { limb: 1, base: 's', src: D, keep: [(q) => ankle - q[7], ...(to > 1 ? [(q) => q[7] - to + 1.04] : [])] }); }
  }
}
function shoes(K, { high = 0.095, sole = 0.03, soleC = 0xf4f2ec, base = 'a', toe, layers = () => [], grow = 0.01 }) {
  for (const i of [6, 8]) { const p = K.B.parts[i], L = p.len, V = (m) => 1 - m / L; let z1 = -9; for (let k = 0; k < p.n; k++) if (p.X[k * 3 + 1] < p.lo + 0.05) z1 = Math.max(z1, p.X[k * 3 + 2]); const front = (z1 - p.piv[2]) * 20; K.piece(i, { limb: 1, base, keep: [(q) => q[7] - V(high) - clamp(front * 0.35 - q[6], -9, 0) * 0.004], layers: [...(toe ? [shape(0, [[front - 0.9, V(0.2)], [99, V(0.2)], [99, 2], [front - 0.9, 2]], toe)] : []), ...layers(V, front), band(V(sole), 3, soleC)], grow: (q) => grow + (q[7] > V(sole) ? 0.004 : 0) }); }
}

const WHITE = 0xf6f4ee, INK = 0x17171c, STEEL = 0xc4c8ce, BRASS = 0xc9a14a;
const C = { white: 0xf4f2ec, black: 0x18181d, grey: 0x7d828c, navy: 0x1d2c50, blue: 0x2f6fd0, sky: 0x8cc6ee, teal: 0x159a9c, mint: 0x9fdcc0, green: 0x2f8a4e, olive: 0x5d6440, lime: 0xb9de3c, yellow: 0xf6c935, orange: 0xf27a2a, coral: 0xff7a66, red: 0xcf2b32, wine: 0x6d1c30, pink: 0xf56aa6, blush: 0xf4b8c6, purple: 0x6a45b8, lilac: 0xb7a0e2, sand: 0xd9c49c, camel: 0xb98a52, brown: 0x5b3a25, cream: 0xefe4cc, denim: 0x3f5f90, light: 0x86a8d0, raw: 0x22304f, char: 0x35383f };
const W2 = (...l) => l.map((c) => [C[c] !== undefined ? C[c] : c, C.white]), two = (...l) => l.map(([a, b]) => [C[a], C[b]]);

// id: name, slot, price, cols [[first, second]], text, make(K)
export const GARMENTS = {
  // ---- tees and tops
  tee: { slot: 'top', name: 'Plain tee', price: 45, d: 'Heavy cotton, straight cut.', cols: W2('white', 'black', 'grey', 'navy', 'sky', 'teal', 'mint', 'yellow', 'coral', 'red', 'pink', 'lilac', 'olive', 'sand'), make: (K) => { torso(K, {}); sleeves(K, { to: 0.62, grow: 0.014, cuff: dk(0.93) }); rib(K, dk(0.88)); } },
  sun: { slot: 'top', name: 'Sunset tee', price: 65, d: 'The one every tourist goes home with.', cols: W2('black', 'white', 'navy', 'purple', 'teal'), make: (K) => { torso(K, { layers: sunset(1, 0.7) }); sleeves(K, { to: 0.62, grow: 0.014 }); rib(K, dk(0.88)); } },
  palm: { slot: 'top', name: 'Palm tee', price: 65, d: 'One palm on the front, a big one on the back.', cols: two(['white', 'teal'], ['black', 'pink'], ['mint', 'navy'], ['coral', 'white'], ['yellow', 'black'], ['navy', 'mint']), make: (K) => { torso(K, { layers: [...palm(1, 0.7, 'b'), ...palm(-1, 0.6, 'b').map((L) => { const g = (p) => [p[0] * 1.7, 0.6 + (p[1] - 0.6) * 1.7]; return shape(0, L.pts.map(g), 'b'); }).map((L) => (L.side = -1, L))] }); sleeves(K, { to: 0.62, grow: 0.014 }); rib(K, dk(0.88)); } },
  stripe: { slot: 'top', name: 'Sailor stripes', price: 70, d: 'Long sleeves, for boats you may or may not own.', cols: two(['white', 'navy'], ['white', 'red'], ['cream', 'teal'], ['black', 'white'], ['white', 'pink']), make: (K) => { const L = []; for (let v = -0.06; v < 0.9; v += 0.105) L.push(band(v, v + 0.042, 'b')); torso(K, { layers: L, grow: loose(0.011) }); const A = []; for (let v = 0.1; v < 1; v += 0.19) A.push(band(v, v + 0.075, 'b')); sleeves(K, { layers: A, grow: 0.01, cuff: 'a' }); rib(K, 'a'); } },
  ringer: { slot: 'top', name: 'Ringer tee', price: 55, d: 'Straight out of 1984.', cols: two(['white', 'red'], ['white', 'navy'], ['yellow', 'green'], ['sky', 'navy'], ['blush', 'wine'], ['cream', 'brown']), make: (K) => { torso(K, { layers: [rect(1, -0.62, 0.62, 0.62, 0.68, 'b'), rect(1, -0.62, 0.7, 0.62, 0.72, 'b')] }); sleeves(K, { to: 0.6, grow: 0.012, cuff: 'b', cuffAt: 0.08 }); rib(K, 'b'); } },
  tank: { slot: 'top', name: 'Beach tank', price: 40, d: 'Two minutes from the water, always.', cols: two(['white', 'grey'], ['black', 'white'], ['coral', 'white'], ['teal', 'yellow'], ['yellow', 'navy'], ['pink', 'white']), make: (K) => { const S = [...[1, -1].flatMap((s) => [shape(0, [[0.78 * s, 1.3], [2.4 * s, 1.3], [2.4 * s, 0.62], [0.96 * s, 0.66]], 's')]), disc(1, 0, 1.12, 0.44, 0.24, 's', 12), disc(-1, 0, 1.14, 0.4, 0.13, 's', 12)]; torso(K, { layers: [rect(0, -9, -0.12, 9, -0.085, 'b'), ...S], neck: 1.13 }); sleeves(K, { to: 0 }); } },
  polo: { slot: 'top', name: 'Polo shirt', price: 95, d: 'For the club, or for looking like it.', cols: two(['white', 'navy'], ['navy', 'white'], ['pink', 'white'], ['green', 'cream'], ['sky', 'navy'], ['yellow', 'white'], ['black', 'red'], ['lilac', 'white']), make: (K) => { torso(K, { layers: [rect(1, -0.1, 0.78, 0.1, 1.3, dk(0.9)), ...buttons(0.82, 1.0, 3, WHITE), disc(1, 0.52, 0.76, 0.011 * u1, 0.011 * v1, 'b', 8), rect(0, -9, -0.13, 9, -0.09, dk(0.9))] }); sleeves(K, { to: 0.58, grow: 0.012, cuff: 'b', cuffAt: 0.045 }); flap(K, 'a', 0.55); } },
  aloha: { slot: 'top', name: 'Hibiscus shirt', price: 120, d: 'Loud, light and buttoned as little as possible.', cols: two(['teal', 'white'], ['red', 'cream'], ['navy', 'coral'], ['black', 'pink'], ['yellow', 'red'], ['blush', 'red'], ['green', 'yellow']), make: (K) => { torso(K, { grow: loose(0.02, 0.7), hem: -0.16, layers: [...flowers(0, 34, 'b', dk(0.62), 77), rect(1, -LINE, -1, LINE, 0.86, dk(0.7)), ...buttons(0.05, 0.74, 5, WHITE, 0.07), shape(1, [[0, 0.82], [0.3, 1.3], [-0.3, 1.3]], 's')] }); sleeves(K, { to: 0.72, grow: 0.02, layers: flowers(1, 10, 'b', dk(0.62), 31) }); flap(K, 'a', 1.05); } },
  linen: { slot: 'top', name: 'Linen shirt', price: 150, d: 'Sleeves rolled up. It creases, that is the point.', cols: W2('white', 'sky', 'sand', 'blush', 'mint', 'navy', 'coral'), make: (K) => { torso(K, { grow: loose(0.018, 0.7), hem: -0.17, layers: [rect(1, -0.08, -1, 0.08, 0.88, dk(0.94)), ...buttons(0.05, 0.78, 5, 0xe9dcc4), shape(1, [[0, 0.88], [0.24, 1.3], [-0.24, 1.3]], 's'), rect(1, 0.34, 0.66, 0.7, 0.82, dk(0.93))] }); sleeves(K, { to: 1.12, grow: 0.015, cuff: dk(0.9), cuffAt: 0.1 }); flap(K, 'a', 0.95); } },
  shirt: { slot: 'top', name: 'Dress shirt and tie', price: 180, d: 'Pressed, starched, and ready for a judge.', cols: two(['white', 'navy'], ['white', 'red'], ['sky', 'navy'], ['blush', 'wine'], ['black', 'black'], ['white', 'black'], ['lilac', 'purple']), make: (K) => { torso(K, { grow: loose(0.011, 0.4), hem: 0.1, layers: [rect(1, -0.08, -1, 0.08, 1.2, dk(0.95)), ...buttons(0.16, 0.9, 5, WHITE, 0), rect(1, 0.36, 0.64, 0.7, 0.82, dk(0.94)), shape(1, [[-0.1, 0.2], [0, 0.13], [0.1, 0.2], [0.06, 0.98], [-0.06, 0.98]], 'b'), shape(1, [[-0.06, 0.98], [0.06, 0.98], [0.1, 1.09], [-0.1, 1.09]], ['b', 0.85])] }); sleeves(K, { to: 1.57, grow: 0.011, cuff: dk(0.94), cuffAt: 0.09 }); flap(K, 'a', 0.5); } },
  // ---- sport
  jersey: { slot: 'top', name: 'Heatwave jersey', price: 140, d: 'Number 23 on both sides. Shorts to match.', cols: two(['black', 'pink'], ['white', 'red'], ['red', 'yellow'], ['teal', 'orange'], ['pink', 'sky'], ['navy', 'yellow']), make: (K) => { const S = [1, -1].flatMap((s) => [shape(0, [[0.7 * s, 1.3], [0.78 * s, 1.3], [0.98 * s, 0.6], [0.88 * s, 0.6]], 'b'), shape(0, [[0.78 * s, 1.3], [2.4 * s, 1.3], [2.4 * s, 0.58], [0.98 * s, 0.6]], 's')]); torso(K, { hem: -0.2, grow: loose(0.02, 0.5), layers: [...digits('23', 1, 0.5, 0.15, 'b'), ...digits('23', -1, 0.56, 0.2, 'b'), rect(1, -0.42, 0.76, 0.42, 0.79, 'b'), disc(1, 0, 1.12, 0.46, 0.27, 'b', 12), disc(1, 0, 1.13, 0.4, 0.24, 's', 12), disc(-1, 0, 1.14, 0.44, 0.14, 'b', 12), disc(-1, 0, 1.15, 0.38, 0.11, 's', 12), ...S] }); sleeves(K, { to: 0 }); } },
  soccer: { slot: 'top', name: 'Football shirt', price: 110, d: 'Deportivo Calle Ocho, home and away.', cols: two(['sky', 'white'], ['blush', 'black'], ['red', 'white'], ['white', 'green'], ['yellow', 'blue'], ['navy', 'red']), make: (K) => { const L = []; for (const u of [-0.72, -0.24, 0.24, 0.72]) L.push(rect(1, u - 0.12, -1, u + 0.12, 0.95, 'b')); torso(K, { layers: [...L, disc(1, 0.48, 0.8, 0.02 * u1, 0.024 * v1, BRASS, 8), rect(-1, -0.5, 0.86, 0.5, 0.92, 'b'), ...digits('10', -1, 0.56, 0.2, 'b')] }); sleeves(K, { to: 0.66, grow: 0.016, cuff: 'b', cuffAt: 0.06 }); rib(K, 'b'); } },
  track: { slot: 'top', name: 'Track top', price: 130, d: 'Three quarters of the gym never sees it sweat.', cols: two(['navy', 'white'], ['black', 'red'], ['green', 'white'], ['red', 'white'], ['purple', 'lime'], ['black', 'white'], ['teal', 'pink']), make: (K) => { torso(K, { hem: -0.13, grow: loose(0.018, 0.4), layers: [shape(0, [[-9, 0.84], [9, 0.84], [9, 1.4], [-9, 1.4]], 'b'), rect(1, -LINE * 1.6, -1, LINE * 1.6, 1.3, STEEL), rect(1, 0.32, 0.88, 0.66, 0.92, 'a'), band(-0.2, -0.085, dk(0.8)), rect(1, 0.55, 0.1, 0.58, 0.3, dk(0.6)), rect(1, -0.58, 0.1, -0.55, 0.3, dk(0.6))] }); sleeves(K, { to: 1.57, grow: 0.016, cuff: dk(0.8), layers: [rect(1, -0.5, -1, -0.18, 3, 'b'), rect(1, 0.18, -1, 0.5, 3, 'b')] }); K.collar(-0.01, 0.042, 0.008, 0.01, 'a', 0.16, 0.006, 0.005); } },
  hoodie: { slot: 'top', name: 'Hoodie', price: 90, d: 'Heavy fleece. The hood is for show, the pocket is not.', cols: W2('grey', 'black', 'navy', 'red', 'green', 'purple', 'sand', 'pink', 'yellow', 'cream'), make: (K) => { torso(K, { hem: -0.13, grow: loose(0.023, 0.5), layers: [shape(1, [[-0.62, 0.02], [0.62, 0.02], [0.62, 0.14], [0.4, 0.33], [-0.4, 0.33], [-0.62, 0.14]], dk(0.86)), band(-0.2, -0.06, dk(0.82))] }); sleeves(K, { to: 1.57, grow: 0.02, cuff: dk(0.82), cuffAt: 0.08 }); hood(K, dk(0.94)); for (const s of [1, -1]) { const x = K.B.cx + s * 0.036, y = K.B.neck.y - 0.05, z = K.face(s * 0.2, 0.92) + 0.034; K.block(0, x - 0.003, y - 0.13, z - 0.004, x + 0.003, y, z + 0.004, WHITE); K.block(0, x - 0.004, y - 0.145, z - 0.005, x + 0.004, y - 0.13, z + 0.005, STEEL); } } },
  rash: { slot: 'top', name: 'Rash guard', price: 85, d: 'Skin tight. Keeps the sun and the sand off.', cols: two(['black', 'teal'], ['navy', 'orange'], ['white', 'sky'], ['teal', 'yellow'], ['black', 'pink']), make: (K) => { torso(K, { hem: -0.1, grow: 0.007, layers: [shape(0, [[0.72, -1], [9, -1], [9, 1.3], [0.92, 1.3]], 'b'), shape(0, [[-0.72, -1], [-9, -1], [-9, 1.3], [-0.92, 1.3]], 'b'), ...[0, 1, 2].map((i) => rect(1, 0.24, 0.72 + i * 0.035, 0.6 - i * 0.08, 0.735 + i * 0.035, 'b'))] }); sleeves(K, { to: 1.57, grow: 0.007, layers: [rect(1, -0.4, -1, 0.4, 3, 'b')] }); K.collar(-0.014, 0.024, 0.003, 0.002, 'a', 0, 0, 0.004); } },
  // ---- jackets
  denimj: { slot: 'top', name: 'Denim jacket', price: 240, d: 'Copper buttons, two chest pockets, already broken in.', cols: [[C.denim, C.sand], [C.light, C.sand], [C.raw, C.camel], [C.black, C.grey], [C.white, C.sand]], make: (K) => { const L = [rect(1, -9, 0.735, 9, 0.75, dk(0.66)), rect(-1, -9, 0.76, 9, 0.775, dk(0.66)), rect(1, -0.1, -1, 0.1, 1.2, dk(0.93)), rect(1, -0.105, -1, -0.095, 1.2, dk(0.62)), band(-0.13, -0.045, dk(0.86)), ...buttons(-0.02, 0.94, 6, BRASS)]; for (const s of [1, -1]) L.push(rect(1, 0.28 * s, 0.5, 0.74 * s, 0.735, dk(0.9)), shape(1, [[0.27 * s, 0.735], [0.75 * s, 0.735], [0.75 * s, 0.685], [0.51 * s, 0.64], [0.27 * s, 0.685]], dk(0.76)), disc(1, 0.51 * s, 0.675, 0.006 * u1, 0.006 * v1, BRASS, 7), shape(1, [[0.3 * s, 0.5], [0.32 * s, 0.5], [0.46 * s, -0.04], [0.44 * s, -0.04]], dk(0.68)), shape(1, [[0.7 * s, 0.5], [0.72 * s, 0.5], [0.62 * s, -0.04], [0.6 * s, -0.04]], dk(0.68))); torso(K, { hem: -0.08, grow: loose(0.02, 0.3), layers: L }); sleeves(K, { to: 1.58, grow: 0.016, cuff: dk(0.84), cuffAt: 0.08 }); flap(K, dk(0.95), 0.75); } },
  bomber: { slot: 'top', name: 'Bomber jacket', price: 320, d: 'Satin outside, orange inside, ribs top and bottom.', cols: two(['olive', 'olive'], ['black', 'black'], ['navy', 'navy'], ['wine', 'wine'], ['pink', 'black'], ['sand', 'camel'], ['purple', 'black']), make: (K) => { torso(K, { hem: -0.11, grow: loose(0.03, 0.35), layers: [band(-0.2, -0.02, ['b', 0.72]), rect(1, -LINE * 1.9, -1, LINE * 1.9, 1.3, BRASS), shape(1, [[0.42, 0.12], [0.47, 0.11], [0.7, 0.3], [0.65, 0.31]], dk(0.6)), shape(1, [[-0.42, 0.12], [-0.47, 0.11], [-0.7, 0.3], [-0.65, 0.31]], dk(0.6))] }); sleeves(K, { to: 1.57, grow: 0.026, cuff: ['b', 0.72], cuffAt: 0.1, layers: [] }); K.collar(-0.014, 0.03, 0.01, 0.012, ['b', 0.72], 0.34, 0.008, 0.008); } },
  leather: { slot: 'top', name: 'Leather jacket', price: 680, d: 'The zip goes sideways, and so will your evening.', cols: [[C.black, C.grey], [C.brown, C.camel], [C.wine, C.grey], [0xe9e4da, C.grey]], make: (K) => { torso(K, { hem: -0.1, grow: loose(0.021, 0.25), layers: [shape(1, [[-0.02, -1], [0.03, -1], [0.3, 0.86], [0.25, 0.86]], STEEL), ...lapels(dk(1.28), 0.62, 0.7), shape(1, [[0.02, 0.63], [0.3, 1.3], [-0.3, 1.3], [-0.02, 0.63]], 0x24252b), shape(1, [[-0.66, 0.4], [-0.34, 0.5], [-0.34, 0.515], [-0.66, 0.415]], STEEL), shape(1, [[0.4, 0.12], [0.66, 0.24], [0.66, 0.255], [0.4, 0.135]], STEEL), shape(1, [[-0.4, 0.12], [-0.66, 0.24], [-0.66, 0.255], [-0.4, 0.135]], STEEL), band(-0.07, -0.02, dk(0.7)), rect(1, -0.14, -0.075, 0.06, -0.015, STEEL), rect(-1, -9, 0.82, 9, 0.828, dk(0.6))] }); sleeves(K, { to: 1.58, grow: 0.018, layers: [band(0.44, 0.47, dk(0.65))] }); flap(K, dk(1.12), 0.95); for (const s of [1, -1]) { const x = K.B.cx + s * K.B.W * 0.72, y = K.B.S + 0.045; K.block(0, x - 0.045, y, K.B.neck.z - 0.022, x + 0.045, y + 0.014, K.B.neck.z + 0.022, dk(0.8)); } } },
  puffer: { slot: 'top', name: 'Puffer jacket', price: 420, d: 'It is 31 degrees out. You bought it anyway.', cols: two(['black', 'black'], ['yellow', 'black'], ['red', 'black'], ['sky', 'navy'], ['pink', 'white'], ['lime', 'black'], ['white', 'grey']), make: (K) => { const n = 7, puff = (k) => (q) => { const t = q[7] * k, s = Math.abs(Math.sin(t * Math.PI)); return [0.02 * Math.sqrt(s), Math.cos((t % 1) * Math.PI) * 0.9 * (k < 5 ? -1 : 1)]; }; const L = []; for (let i = -2; i < n + 2; i++) L.push(band(i / n - 0.006, i / n + 0.006, dk(0.6))); torso(K, { hem: -0.12, grow: 0.03, bump: puff(n), layers: [...L, rect(1, -LINE * 2, -1, LINE * 2, 1.3, ['b', 0.9])] }); const A = [0.25, 0.5, 0.75].map((v) => band(v - 0.01, v + 0.01, dk(0.6))); sleeves(K, { to: 1.55, grow: 0.034, layers: A, cuff: ['b', 0.85], cuffAt: 0.05 }); K.collar(-0.02, 0.05, 0.016, 0.02, 'a', 0.2, 0.004, 0.02); } },
  // ---- tailored
  suit: { slot: 'top', name: 'Two-button jacket', price: 950, d: 'White shirt, silk tie, folded square. Shoulders by Moreno.', cols: two(['navy', 'red'], ['char', 'sky'], ['black', 'black'], ['cream', 'teal'], ['pink', 'white'], ['wine', 'sand'], ['camel', 'navy'], ['sky', 'yellow']), make: (K) => suit(K, 0.5, 2) },
  tux: { slot: 'top', name: 'Dinner jacket', price: 1400, d: 'Satin lapels and a bow tie. People move out of the way.', cols: two(['black', 'black'], ['white', 'black'], ['wine', 'black'], ['navy', 'black'], ['purple', 'black']), make: (K) => { suit(K, 0.42, 1, true); } },
  // ---- trousers
  jeans: { slot: 'bottom', name: 'Straight jeans', price: 110, d: 'Five pockets. Fade included.', cols: [[C.denim, C.sand], [C.light, C.sand], [C.raw, C.camel], [C.black, C.grey], [C.white, C.sand]], make: (K) => legs(K, { hips: [rect(1, -LINE, -0.5, LINE, 0.15, dk(0.7)), ...[1, -1].map((s) => shape(1, [[0.24 * s, 0.14], [0.26 * s, 0.14], [0.62 * s, 0.03], [0.62 * s, 0.018]], ['b', 0.8])), ...[1, -1].map((s) => rect(-1, 0.16 * s, -0.12, 0.62 * s, 0.05, dk(0.86)))], layers: [shape(0, [[0.2, 0.2], [1.6, 0.2], [1.6, 0.95], [0.2, 0.95]], dk(1.18)), rect(1, -0.06, -1, -0.02, 3, dk(0.74))], cuff: dk(0.8), cuffAt: 0.025 }) },
  chinos: { slot: 'bottom', name: 'Chinos', price: 95, d: 'Smart enough. Comfortable enough.', cols: W2('sand', 'navy', 'olive', 'grey', 'black', 'white', 'blush', 'camel'), make: (K) => legs(K, { grow: 0.011, hips: [rect(1, -LINE, -0.5, LINE, 0.15, dk(0.8)), ...[1, -1].map((s) => shape(1, [[0.4 * s, 0.14], [0.43 * s, 0.14], [0.66 * s, -0.06], [0.63 * s, -0.06]], dk(0.76)))] }) },
  slacks: { slot: 'bottom', name: 'Suit trousers', price: 380, d: 'A crease you could cut a cake with. Matches the jackets.', cols: W2('navy', 'char', 'black', 'cream', 'pink', 'wine', 'camel', 'sky', 'white', 'purple'), make: (K) => legs(K, { grow: 0.012, belt: 0x17120f, layers: [shape(0, [[0.99, -1], [1.1, -1], [1.1, 3], [0.99, 3]], dk(1.16)), rect(0, -1.3, -1, -1.2, 3, dk(0.84))] }) },
  cargo: { slot: 'bottom', name: 'Cargo trousers', price: 130, d: 'Six pockets. You will lose your keys in all of them.', cols: W2('olive', 'sand', 'black', 'grey', 'brown'), make: (K) => { legs(K, { grow: 0.016, hips: [rect(1, -LINE, -0.5, LINE, 0.15, dk(0.8))], cuff: dk(0.86), cuffAt: 0.05 }); if (K.B.skirt) return; for (const i of [5, 7]) { const p = K.B.parts[i], s = Math.sign(p.piv[0] - K.B.cx) || 1; let m = 0; const y = p.piv[1] - p.len * 0.72; for (let k = 0; k < p.n; k++) if (Math.abs(p.X[k * 3 + 1] - y) < 0.06) m = Math.max(m, (p.X[k * 3] - p.piv[0]) * s); const x = p.piv[0] + s * (m + 0.012), a = Math.min(x, x + s * 0.026), b = Math.max(x, x + s * 0.026); K.block(i, a, y - 0.085, p.piv[2] - 0.06, b, y + 0.06, p.piv[2] + 0.06, dk(0.94)); K.block(i, Math.min(a, a + s * 0.004), y + 0.03, p.piv[2] - 0.064, Math.max(b, b + s * 0.004), y + 0.066, p.piv[2] + 0.064, dk(0.8)); } } },
  joggers: { slot: 'bottom', name: 'Joggers', price: 85, d: 'Stripe down the side, ribs at the ankle.', cols: two(['navy', 'white'], ['black', 'red'], ['green', 'white'], ['red', 'white'], ['purple', 'lime'], ['black', 'white'], ['teal', 'pink'], ['grey', 'white']), make: (K) => legs(K, { grow: 0.017, belt: 0, hips: [rect(1, -0.1, 0.0, -0.05, 0.14, WHITE), rect(1, 0.05, 0.02, 0.1, 0.14, WHITE)], cuff: dk(0.8), cuffAt: 0.09, to: 1.84, layers: [rect(1, -0.55, -1, -0.15, 3, 'b'), rect(1, 0.15, -1, 0.55, 3, 'b')] }) },
  shorts: { slot: 'bottom', name: 'Chino shorts', price: 60, d: 'Above the knee, below suspicion.', cols: W2('sand', 'navy', 'white', 'coral', 'mint', 'olive', 'black', 'blush'), make: (K) => legs(K, { to: 0.86, grow: 0.013, cuff: dk(0.88), cuffAt: 0.05, hips: [rect(1, -LINE, -0.5, LINE, 0.15, dk(0.8)), ...[1, -1].map((s) => shape(1, [[0.4 * s, 0.14], [0.43 * s, 0.14], [0.66 * s, -0.06], [0.63 * s, -0.06]], dk(0.76)))] }) },
  jorts: { slot: 'bottom', name: 'Cut-off jeans', price: 70, d: 'Scissors were involved.', cols: [[C.light, C.white], [C.denim, C.white], [C.black, C.grey], [C.white, C.sand]], make: (K) => legs(K, { to: 0.7, grow: 0.012, cuff: 'b', cuffAt: 0.025, hips: [rect(1, -LINE, -0.5, LINE, 0.15, dk(0.7)), ...[1, -1].map((s) => rect(-1, 0.16 * s, -0.12, 0.62 * s, 0.05, dk(0.86)))] }) },
  swim: { slot: 'bottom', name: 'Swim shorts', price: 55, d: 'Dry in ten minutes. Bright in the water.', cols: two(['orange', 'white'], ['teal', 'yellow'], ['pink', 'navy'], ['navy', 'coral'], ['lime', 'purple'], ['red', 'white']), make: (K) => legs(K, { to: 0.62, grow: 0.016, belt: 0, layers: [rect(1, -0.5, -1, 0.5, 3, 'b')], cuff: 'b', cuffAt: 0.05, hips: [rect(1, -0.08, 0, -0.04, 0.15, WHITE), rect(1, 0.04, 0.03, 0.08, 0.15, WHITE)] }) },
  ball: { slot: 'bottom', name: 'Court shorts', price: 75, d: 'Long, loose, with the Heatwave stripe.', cols: two(['black', 'pink'], ['white', 'red'], ['red', 'yellow'], ['teal', 'orange'], ['pink', 'sky'], ['navy', 'yellow']), make: (K) => legs(K, { to: 1.02, grow: 0.022, belt: 0, layers: [rect(1, -0.7, -1, 0.7, 3, 'b'), rect(1, -0.35, -1, 0.35, 3, 'a')] }) },
  // ---- shoes
  sneaks: { slot: 'shoes', name: 'Court sneakers', price: 120, d: 'White sole, three stripes short of a lawsuit.', cols: two(['white', 'red'], ['white', 'navy'], ['black', 'white'], ['red', 'white'], ['pink', 'white'], ['teal', 'yellow'], ['lime', 'black']), make: (K) => shoes(K, { toe: ['a', 0.92], layers: (V, f) => [shape(1, [[f - 2.6, V(0.03)], [f - 2.1, V(0.03)], [f - 2.7, V(0.075)], [f - 3.1, V(0.075)]], 'b'), shape(-1, [[-(f - 2.6), V(0.03)], [-(f - 2.1), V(0.03)], [-(f - 2.7), V(0.075)], [-(f - 3.1), V(0.075)]], 'b')] }) },
  highs: { slot: 'shoes', name: 'Canvas high-tops', price: 95, d: 'Laced to the ankle.', cols: two(['black', 'white'], ['red', 'white'], ['navy', 'white'], ['white', 'red'], ['yellow', 'white'], ['purple', 'white']), make: (K) => shoes(K, { high: 0.15, toe: 0xf4f2ec, layers: (V) => [band(V(0.036), V(0.031), 'b')] }) },
  loafers: { slot: 'shoes', name: 'Leather loafers', price: 260, d: 'No laces, no socks, no hurry.', cols: [[C.black, C.black], [C.brown, C.black], [C.camel, C.brown], [C.wine, C.black], [C.white, C.sand]], make: (K) => shoes(K, { high: 0.07, sole: 0.02, soleC: 0x1c1512, layers: (V, f) => [rect(0, f - 2.3, V(0.2), f - 1.7, V(0.02), dk(0.75))] }) },
  boots: { slot: 'shoes', name: 'Work boots', price: 190, d: 'Steel toe. They have seen a few docks.', cols: [[C.camel, C.brown], [C.black, C.black], [C.brown, C.black], [C.olive, C.black]], make: (K) => shoes(K, { high: 0.17, sole: 0.034, soleC: 0x2a211b, toe: ['a', 0.86], grow: 0.014, layers: (V) => [band(V(0.17), V(0.15), ['b', 0.9])] }) },
};
function suit(K, deep, n, tux) {
  const lp = tux ? ['b', 1.0] : dk(0.86), shirt = shape(1, [[0, deep], [0.34, 1.3], [-0.34, 1.3]], WHITE);
  const tie = tux ? [shape(1, [[0, 1.05], [0.22, 1.1], [0.22, 1.0]], INK), shape(1, [[0, 1.05], [-0.22, 1.1], [-0.22, 1.0]], INK), ...buttons(0.55, 0.92, 4, INK)] : [shape(1, [[-0.075, deep], [0.075, deep], [0.055, 1.0], [-0.055, 1.0]], 'b'), shape(1, [[-0.055, 1.0], [0.055, 1.0], [0.09, 1.1], [-0.09, 1.1]], ['b', 0.85])];
  torso(K, { hem: -0.24, grow: loose(0.021, 0.35), layers: [rect(1, -LINE, -1, LINE, deep, dk(0.62)), rect(-1, -LINE, -1, LINE, 0.12, dk(0.6)), shirt, ...tie, ...lapels(lp, deep), ...buttons(deep - 0.24, deep - 0.06, n, 0x1a1512, 0.09), shape(1, [[0.36, 0.735], [0.68, 0.765], [0.68, 0.785], [0.36, 0.755]], dk(0.66)), shape(1, [[0.4, 0.757], [0.62, 0.775], [0.56, 0.84], [0.5, 0.79], [0.44, 0.83]], tux ? WHITE : 'b'), ...[1, -1].map((s) => rect(1, 0.36 * s, -0.02, 0.78 * s, 0.05, dk(0.8)))] });
  sleeves(K, { to: 1.55, grow: 0.018, layers: [] }); sleeves(K, { to: 1.585, grow: 0.011, base: WHITE, skin: false, cuff: WHITE }); K.collar(-0.006, 0.03, 0.005, 0.008, WHITE, 0.6, 0, 0.004); K.collar(0.014, -0.02, 0.016, 0.034, dk(0.92), 1.5, 0, 0.005);
}
for (const id in GARMENTS) GARMENTS[id].id = id;

// ---------------------------------------------------------------- what somebody has on
// a worn thing is written 'hoodie:3' (what, which colours); looks from other players are checked here
export const SLOTS = ['bottom', 'shoes', 'top'];
const wornCache = new Map();
export function worn(str) {
  if (typeof str !== 'string' || str.length > 20) return null; if (wornCache.has(str)) return wornCache.get(str);
  const [id, i] = str.split(':'), g = Object.prototype.hasOwnProperty.call(GARMENTS, id) ? GARMENTS[id] : null, c = g && g.cols[+i]; const f3 = (n) => [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
  const w = c ? { id, i: +i, g, a: f3(c[0]), b: f3(c[1]), key: str } : null; if (wornCache.size < 400) wornCache.set(str, w); return w;
}
export function fitsOf(look) { if (!look) return null; const l = SLOTS.map((s) => { const w = worn(look[s]); return w && w.g.slot === s ? w : null; }).filter(Boolean); return l.length ? l : null; }
// everything about how somebody looks, onto their character
export function dress(c, look) {
  const L = look || {}; if (c.model !== (L.model || 'male')) c.setModel(L.model || 'male');
  c.paint = L.shirt || [1, 0.3, 0.55]; c.paint2 = L.pants || [0.2, 0.3, 0.55]; c.skin = L.skin || [0.93, 0.74, 0.58]; c.hat = L.hat || null; c.fits = fitsOf(L); return c;
}

// the cut for one body: arrays for characters.js (kept, so the second person in the same shirt is free)
const cuts = new Map();
export function cutOf(id, model) {
  const k = id + ':' + model; if (cuts.has(k)) return cuts.get(k);
  let r = null; try { const B = bodyOf(model), g = GARMENTS[id]; if (B && g) { const K = new Cut(B); g.make(K); r = K.done(); } } catch (e) { console.warn('garment', k, e); } // (a bad cut is a missing shirt, never a game that won't start)
  if (r && !r.n) r = null; cuts.set(k, r); return r;
}

// ---------------------------------------------------------------- pictures: a garment by itself, or on you
const toGeo = (P, N3, C4) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(N3), 3, true)); g.setAttribute('col', new THREE.BufferAttribute(new Uint8Array(C4), 4, true)); return g; };
export const personStill = (model, look) => garmentStill(null, Object.assign({}, look, { model }), true);
export function garmentStill(str, look, on) {
  const w = worn(str), P = [], Q = [], C4 = [], model = look && MODELS[look.model] ? look.model : 'male', B = bodyOf(model) || bodyOf('male'); if ((!w && !on) || !B) return null;
  const sk = B.skin || (look && look.skin) || [0.93, 0.74, 0.58], add = (cut, a, b, bare) => { for (let i = 0; i < cut.n; i++) { const f = cut.col[i * 4 + 3], t = f === F.PAINT ? a : f === F.PAINT2 ? b : f === F.SKIN ? sk : null; if (f === F.SKIN && !bare) { i += 2 - i % 3; continue; } const p = B.parts[cut.part[i]].piv; P.push(cut.pos[i * 3] + p[0], cut.pos[i * 3 + 1] + p[1], cut.pos[i * 3 + 2] + p[2]); Q.push(cut.nor[i * 3], cut.nor[i * 3 + 1], cut.nor[i * 3 + 2]); for (let k = 0; k < 3; k++) C4.push(Math.min(255, cut.col[i * 4 + k] * (t ? t[k] : 1))); C4.push(255); } };
  if (on) {
    const pa = (look && look.shirt) || [1, 0.3, 0.55], pb = (look && look.pants) || [0.2, 0.3, 0.55];
    const L = Object.assign({}, look, w ? { [w.g.slot]: str } : null), fits = fitsOf(L) || [], hide = tuckFor(fits, B.name);
    for (const p of B.parts) for (let i = 0; i < p.n; i++) { const f = Math.floor(p.C[i * 4 + 3] / 255 * 8 + 0.5), t = f < 1 ? pa : f < 3 ? pb : f === 6 ? sk : null, T0 = p.T[i * 4] & hide ? p.T[i * 4 + 3] : 1, T = Math.max(0, T0), ax = p.T[i * 4 + 1] + p.piv[0], az = p.T[i * 4 + 2] + p.piv[2]; P.push(ax + (p.O[i * 3] - ax) * T, T0 < -5 ? p.piv[1] - 10 - T0 : p.O[i * 3 + 1], az + (p.O[i * 3 + 2] - az) * T); Q.push(p.N[i * 3] * 127, p.N[i * 3 + 1] * 127, p.N[i * 3 + 2] * 127); for (let k = 0; k < 3; k++) C4.push(Math.min(255, p.C[i * 4 + k] * (t ? t[k] : 1))); C4.push(255); }
    for (const f of fits) { const c = cutOf(f.id, B.name); if (c) add(c, f.a, f.b, true); }
  } else { const c = cutOf(w.id, B.name); if (!c) return null; add(c, w.a, w.b, false); }
  return toGeo(P, Q, C4);
}
