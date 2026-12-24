// The piers and marinas along the bay (where they are: bay.js; what happens on them: marina.js): plank decks on pilings,
// lit rails, moorings, and on the bigger ones a small row of shops under awnings. All of it is part of the city's mesh.
import * as THREE from './three.js';
import { F } from './models.js';
import { shade } from './archi.js';
import * as K from './inkit.js';
import * as FN from './furniture.js';
import * as N from './nature.js';
import { rod } from './bridges.js';
import { loft } from './craft.js';
import { MARINAS } from './bay.js';

const M = F.METAL, E = F.EMIT, WD = F.WOOD, CL = F.CLOTH, PI = Math.PI, BT = { bottom: true }, NT = { top: false, bottom: true };
const PLANK = 0xb28e63, PLANK2 = 0x9f8a6c, PILE = 0x6a4d33, SS = 0xc8ced2, DK = 0x24262c, WHITE = 0xf6f3ec, CREAM = 0xf1e8d8, WARM = 0xffe0a8, TEAL = 0x2aa6a4, PINK = 0xf0568f;
const rn = (n) => { const s = Math.sin(n * 91.7 + 47.3) * 43758.5453; return s - Math.floor(s); };
const { rbox } = FN;
const inR = (r, x, z, m = 0) => x > r.x0 - m && x < r.x1 + m && z > r.z0 - m && z < r.z1 + m;
export const onIt = (Q, x, z, m = 0) => Q.rects.some((r) => inR(r, x, z, m));
const ashore = (Q, x) => (Q.side > 0 ? x < 140.3 : x > 659.7);

// where a boat of a certain width lies when it's tied up at a berth: right alongside the planks
export function alongside(Q, B, wid) {
  const ew = Math.abs(Math.sin(B.yaw)) > 0.7; let best = 1e9, at = ew ? B.z : B.x;
  for (const r of Q.rects) {
    if (ew ? B.x < r.x0 - 1 || B.x > r.x1 + 1 : B.z < r.z0 - 1 || B.z > r.z1 + 1) continue;
    for (const [e, s] of ew ? [[r.z1, 1], [r.z0, -1]] : [[r.x1, 1], [r.x0, -1]]) { const d = ((ew ? B.z : B.x) - e) * s; if (d > 0 && d < best) { best = d; at = e + s * (wid / 2 + 0.42); } }
  }
  return ew ? { x: B.x, z: at, yaw: B.yaw } : { x: at, z: B.z, yaw: B.yaw };
}
// the outline of the planks where there's water beyond it: straight runs { ax, at, a0, a1, s } (s = which way is out)
export function outline(Q) {
  const out = [];
  for (const r of Q.rects) for (const [ax, at, a0, a1, s] of [['x', r.z0, r.x0, r.x1, -1], ['x', r.z1, r.x0, r.x1, 1], ['z', r.x0, r.z0, r.z1, -1], ['z', r.x1, r.z0, r.z1, 1]]) {
    let run = null; const n = Math.round((a1 - a0) * 2);
    for (let i = 0; i < n; i++) {
      const m = a0 + (i + 0.5) / 2, x = ax === 'x' ? m : at + s * 0.3, z = ax === 'x' ? at + s * 0.3 : m, wet = !onIt(Q, x, z) && !ashore(Q, x);
      if (wet) { if (!run) out.push(run = { ax, at, a0: a0 + i / 2, a1: 0, s }); run.a1 = a0 + (i + 1) / 2; } else run = null;
    }
  }
  return out.filter((e) => e.a1 - e.a0 > 0.9);
}
// no rail where a boat ties up
const berthed = (Q, x, z) => [...Q.berths, ...Q.call].some((B) => { const ew = Math.abs(Math.sin(B.yaw)) > 0.7, L = Math.min(B.len, 24) / 2 - 1, W = 9; return Math.abs((ew ? x : z) - (ew ? B.x : B.z)) < L && Math.abs((ew ? z : x) - (ew ? B.z : B.x)) < W; });

// ------------------------------------------------------------------ bits
// a striped awning: high at the back (z0, y1), low at the front (z1, y0), with a scalloped valance
function awning(b, x0, x1, z0, z1, y0, y1, c1, c2 = WHITE, w = 0.46, drop = 0.26) {
  const n = Math.max(2, Math.round((x1 - x0) / w));
  for (let i = 0; i < n; i++) {
    const a = x0 + (x1 - x0) * i / n, c = x0 + (x1 - x0) * (i + 1) / n, col = i % 2 ? c2 : c1, m = (a + c) / 2, dk = shade(col, 0.72);
    b.quad([a, y0, z1], [c, y0, z1], [c, y1, z0], [a, y1, z0], col, CL); b.quad([a, y1 - 0.02, z0], [c, y1 - 0.02, z0], [c, y0 - 0.02, z1], [a, y0 - 0.02, z1], dk, CL);
    const P = [[a, y0, z1], [a, y0 - drop * 0.6, z1], [a + (m - a) * 0.4, y0 - drop * 0.92, z1], [m, y0 - drop, z1], [c - (c - m) * 0.4, y0 - drop * 0.92, z1], [c, y0 - drop * 0.6, z1], [c, y0, z1]];
    for (let k = 1; k < P.length - 1; k++) { b.tri(P[0], P[k], P[k + 1], col, CL); b.tri(P[0], P[k + 1], P[k], dk, CL); }
  }
  rod(b, [x0, y0 - 0.02, z1 - 0.02], [x1, y0 - 0.02, z1 - 0.02], 0.035, SS); for (const x of [x0 + 0.05, x1 - 0.05]) rod(b, [x, y0 - 0.02, z1 - 0.02], [x, y1 - 0.45, z0], 0.03, SS);
}
const bulb = (b, x, y, z, r = 0.055, c = 0xffe6b0) => b.sphere(x, y, z, r, r * 1.2, r, 6, 5, c, E);
// a string of bulbs sagging between two points
export function festoon(b, a, c, sag = 0.7, step = 0.85) {
  const L = Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]), n = Math.max(4, Math.round(L / step)), P = (t) => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t - Math.sin(t * PI) * sag, a[2] + (c[2] - a[2]) * t];
  for (let i = 0; i < n; i++) { const p = P(i / n), q = P((i + 1) / n); rod(b, p, q, 0.016, DK, 255); if (i) { b.cyl(p[0], p[1] - 0.09, p[2], 0.02, 0.08, 5, DK); bulb(b, p[0], p[1] - 0.14, p[2]); } }
}
const cleat = (b, x, z, ns, y = 0) => { const h = ns ? [0.04, 0.17] : [0.17, 0.04]; b.boxMM(x - h[0], y + 0.075, z - h[1], x + h[0], y + 0.11, z + h[1], 0xaab0b5, M, BT); for (const s of [-1, 1]) b.cyl(x + (ns ? 0 : s * 0.06), y, z + (ns ? s * 0.06 : 0), 0.022, 0.08, 6, 0xaab0b5, M); };
const lifeRing = (b, x, z, a) => FN.at(b, x, 0, z, a, () => { b.boxMM(-0.05, 0, -0.05, 0.05, 1.75, 0.05, WHITE, WD); b.boxMM(-0.4, 0.95, 0.04, 0.4, 1.75, 0.08, 0xd6392f, WD, BT); for (let i = 0; i < 16; i++) { const p = i / 16 * PI * 2, q = (i + 1) / 16 * PI * 2, c = i % 4 === 0 ? 0xd6392f : WHITE; rod(b, [Math.cos(p) * 0.26, 1.35 + Math.sin(p) * 0.26, 0.14], [Math.cos(q) * 0.26, 1.35 + Math.sin(q) * 0.26, 0.14], 0.1, c, 255); } });
const pedestal = (b, x, z) => { b.cyl(x, 0, z, 0.13, 0.85, 12, WHITE, 255, 'y', 0.11); b.cyl(x, 0.85, z, 0.11, 0.09, 12, 0x6fe0ff, E); b.cyl(x, 0.94, z, 0.13, 0.04, 12, WHITE); };
const dockBox = (b, x, z, a) => FN.at(b, x, 0, z, a, () => { rbox(b, -0.62, 0.05, -0.3, 0.62, 0.52, 0.3, 0.04, WHITE); rbox(b, -0.65, 0.52, -0.33, 0.65, 0.61, 0.33, 0.04, 0xe6e2d8); b.boxMM(-0.08, 0.44, 0.3, 0.08, 0.5, 0.33, SS, M); });
const telescope = (b, x, z, a) => FN.at(b, x, 0, z, a, () => { b.cyl(0, 0, 0, 0.16, 0.05, 14, DK, M); b.cyl(0, 0.05, 0, 0.055, 1.15, 10, 0x3f7f8a, M); rbox(b, -0.16, 1.2, -0.24, 0.16, 1.48, 0.26, 0.06, 0x3f7f8a, M); for (const s of [-1, 1]) b.cyl(s * 0.075, 1.35, 0.26, 0.055, 0.1, 12, DK, M, 'z'); b.boxMM(-0.05, 1.05, 0.05, 0.05, 1.2, 0.1, 0xd8b35a, M); });
export function woodBench(b, x, z, a, c = PLANK) { FN.at(b, x, 0, z, a, () => { for (const s of [-0.75, 0.75]) { b.boxMM(s - 0.03, 0, -0.24, s + 0.03, 0.42, 0.24, DK, M); rod(b, [s, 0.42, -0.2], [s, 0.92, -0.34], 0.05, DK); } for (let k = 0; k < 4; k++) b.boxMM(-0.95, 0.42, -0.23 + k * 0.125, 0.95, 0.455, -0.13 + k * 0.125, c, WD, BT); for (let k = 0; k < 3; k++) b.boxMM(-0.95, 0.55 + k * 0.13, -0.27 - k * 0.036, 0.95, 0.65 + k * 0.13, -0.235 - k * 0.036, c, WD, BT); }); }
const bin = (b, x, z) => { b.cyl(x, 0, z, 0.24, 0.82, 14, 0x3f7f8a, M); b.cyl(x, 0.82, z, 0.27, 0.05, 14, DK, M); };
const lampPost = (city, b, x, z, h = 4) => { b.cyl(x, 0, z, 0.15, 0.3, 12, DK, M, 'y', 0.1); b.cyl(x, 0.3, z, 0.055, h - 0.3, 10, DK, M); b.cyl(x, h, z, 0.2, 0.05, 14, DK, M); b.sphere(x, h + 0.25, z, 0.2, 0.22, 0.2, 14, 10, 0xffe4b8, E); b.cyl(x, h + 0.43, z, 0.14, 0.05, 12, DK, M, 'y', 0.02); city.collider(x - 0.12, z - 0.12, x + 0.12, z + 0.12, h, 'pole', -0.5); city.lampPos.push(x, h + 0.2, z); };
const flag = (b, x, z, h, c, c2, s = 1) => { b.cyl(x, 0, z, 0.04, h, 8, WHITE, M); b.sphere(x, h, z, 0.07, 0.07, 0.07, 8, 6, 0xd8b35a, M); const n = 5, w = 1.5 * s; for (let i = 0; i < n; i++) { const a = i / n, e = (i + 1) / n, X = (t) => x + 0.05 + t * w, Z = (t) => z + Math.sin(t * 5) * 0.09 * t; for (const [y0, y1, q] of [[h - 0.95 * s, h - 0.5 * s, c2], [h - 0.5 * s, h - 0.06, c]]) { b.quad([X(a), y0, Z(a)], [X(e), y0, Z(e)], [X(e), y1, Z(e)], [X(a), y1, Z(a)], q, CL); b.quad([X(e), y0, Z(e)], [X(a), y0, Z(a)], [X(a), y1, Z(a)], [X(e), y1, Z(e)], q, CL); } } };
// a surfboard standing on its tail
const surfboard = (b, x, y, z, h, c1, c2, lean = 0.12) => { b.push(new THREE.Matrix4().makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeRotationX(-lean))); const n = 12, W = (t) => 0.27 * Math.pow(Math.sin(Math.min(1, t * 0.93 + 0.07) * PI), 0.55) * (1 - t * 0.12); for (let i = 0; i < n; i++) { const a = i / n, e = (i + 1) / n, wa = W(a), we = i === n - 1 ? 0.01 : W(e), ya = a * h, ye = e * h, c = i === 3 || i === 4 || i === 8 ? c2 : c1; b.quad([-wa, ya, 0.035], [wa, ya, 0.035], [we, ye, 0.035], [-we, ye, 0.035], c); b.quad([wa, ya, -0.03], [-wa, ya, -0.03], [-we, ye, -0.03], [we, ye, -0.03], shade(c, 0.8)); for (const s of [-1, 1]) { const p = [s * wa, ya, -0.03], q = [s * we, ye, -0.03], r = [s * we, ye, 0.035], t = [s * wa, ya, 0.035]; if (s > 0) b.quad(t, p, q, r, c2); else b.quad(p, t, r, q, c2); } } b.boxMM(-0.006, 0, 0.036, 0.006, h * 0.97, 0.042, 0x5a4030); b.pop(); };
const crateOf = (b, x, y, z, c, r = 0.075, seed = 1, w = 0.62, d = 0.46) => { b.boxMM(x - w / 2, y, z - d / 2, x + w / 2, y + 0.03, z + d / 2, 0xc09a68, WD); for (const s of [-1, 1]) { b.boxMM(x - w / 2, y, z + s * d / 2 - 0.015, x + w / 2, y + 0.2, z + s * d / 2 + 0.015, 0xc09a68, WD); b.boxMM(x + s * w / 2 - 0.015, y, z - d / 2, x + s * w / 2 + 0.015, y + 0.2, z + d / 2, 0xc09a68, WD); } for (let i = 0, k = 0; i < Math.floor(w / (r * 2.1)); i++) for (let j = 0; j < Math.floor(d / (r * 2.1)); j++, k++) b.sphere(x - w / 2 + r * 1.3 + i * r * 2.05, y + 0.17 + rn(seed + k) * 0.05, z - d / 2 + r * 1.3 + j * r * 2.05, r, r, r, 7, 5, shade(c, 0.86 + rn(seed + k * 3) * 0.26)); };
const bottle = (b, x, y, z, c, h = 0.3) => { b.cyl(x, y, z, 0.038, h * 0.62, 8, c); b.cyl(x, y + h * 0.62, z, 0.038, h * 0.14, 8, c, 255, 'y', 0.014); b.cyl(x, y + h * 0.76, z, 0.014, h * 0.24, 6, shade(c, 0.6)); };
function fishOn(b, x, y, z, L, c, belly = 0xe9eef0) { // a mounted fish, nose to +x, against a wall behind it
  const n = 12, H = (t) => 0.16 * L * Math.pow(Math.sin(Math.min(1, t * 0.86 + 0.14) * PI), 0.8);
  for (let i = 0; i < n; i++) { const a = i / n, e = (i + 1) / n, p = H(a), q = H(e), xa = x + L / 2 - a * L * 0.84, xe = x + L / 2 - e * L * 0.84; b.quad([xe, y, z + 0.06], [xa, y, z + 0.06], [xa, y + p, z + 0.01], [xe, y + q, z + 0.01], c); b.quad([xe, y - q * 0.8, z + 0.01], [xa, y - p * 0.8, z + 0.01], [xa, y, z + 0.06], [xe, y, z + 0.06], belly); }
  const t = x - L / 2 + L * 0.16; for (const s of [-1, 1]) { const A = [t + 0.03, y, z + 0.03], B = [t - L * 0.17, y + s * L * 0.17, z + 0.03], C = [t - L * 0.1, y, z + 0.03]; b.tri(A, B, C, shade(c, 0.8)); b.tri(A, C, B, shade(c, 0.8)); }
  { const A = [x + L * 0.12, y + 0.13 * L, z + 0.025], B = [x + L * 0.02, y + 0.27 * L, z + 0.025], C = [x - L * 0.16, y + 0.11 * L, z + 0.025]; b.tri(A, B, C, shade(c, 0.7)); b.tri(A, C, B, shade(c, 0.7)); } b.sphere(x + L * 0.39, y + 0.025 * L, z + 0.055, 0.02, 0.02, 0.02, 6, 5, 0x101010);
}

// ------------------------------------------------------------------ the shops
export const STALLS = {
  bait: { name: 'HOOK & SINKER', w: 5.2, wall: 0x2f6f7a, trim: 0xf1e8d8, c1: 0x1f8a96, look: 'cit03' },
  ice: { name: 'FROSTBITE GELATO', w: 4.4, wall: 0xf7cbd6, trim: 0xffffff, c1: PINK, look: 'cit02' },
  surf: { name: 'LOW TIDE SURF', w: 5.6, wall: 0xf2dfb8, trim: 0xe4743c, c1: 0xf0a23a, look: 'cit10' },
  dive: { name: 'BAY DIVE STATION', w: 5.2, wall: 0x27405c, trim: 0xe8453c, c1: 0xd6392f, look: 'cit12' },
  taco: { name: 'TACOS EL MUELLE', w: 5.0, wall: 0xf3c24a, trim: 0xc83a2c, c1: 0xc83a2c, look: 'cit07' },
  juice: { name: 'JUGOS TROPICALES', w: 4.6, wall: 0x9ed39a, trim: 0xffffff, c1: 0xf08a2c, look: 'cit04' },
  bar: { name: 'THE SALTY FLAMINGO', w: 8, wall: 0x7a5233, trim: 0xf0568f, c1: 0xf0568f, look: 'cit08' },
  broker: { name: 'SOLANA YACHTS', w: 8.4, wall: 0xf6f3ec, trim: 0x16283c, c1: 0x16283c, look: 'cit06' },
};
// the box of a kiosk in its own frame (+z = the customers), open above the counter
function kiosk(city, b, S) {
  const h = S.w / 2, H = 2.75, W = S.wall, T = S.trim, zb = -2.2, zf = 0.85;
  b.boxMM(-h - 0.08, 0, zb - 0.06, h + 0.08, 0.025, zf + 0.06, 0x8f8a80, F.STONE);
  b.boxMM(-h, 0.02, zb, h, H, zb + 0.12, W, WD); for (const s of [-1, 1]) { b.boxMM(Math.min(s * h, s * (h - 0.1)), 0.02, zb, Math.max(s * h, s * (h - 0.1)), H, 0.1, W, WD); b.boxMM(Math.min(s * h, s * (h - 0.13)), 0.02, zf - 0.14, Math.max(s * h, s * (h - 0.13)), H, zf, T, WD); }
  for (let y = 0.35; y < H; y += 0.33) for (const s of [-1, 1]) b.boxMM(s > 0 ? h : -h - 0.012, y, zb, s > 0 ? h + 0.012 : -h, y + 0.02, 0.1, shade(W, 0.82), WD); // boarding
  rbox(b, -h + 0.13, 0.02, 0.32, h - 0.13, 1.0, zf - 0.04, 0.03, W, WD); for (let x = -h + 0.3; x < h - 0.25; x += 0.3) b.boxMM(x, 0.12, zf - 0.04, x + 0.22, 0.92, zf - 0.015, shade(W, 1.06), WD);
  rbox(b, -h + 0.02, 1.0, 0.2, h - 0.02, 1.06, zf + 0.16, 0.02, 0xcaa06c, WD);
  b.boxMM(-h - 0.22, H, zb - 0.2, h + 0.22, H + 0.16, zf + 0.12, T, 255, BT); b.boxMM(-h - 0.14, H + 0.16, zb - 0.12, h + 0.14, H + 0.2, zf + 0.04, shade(T, 0.8), 255);
  b.boxMM(-h + 0.12, H - 0.045, -0.5, h - 0.12, H - 0.015, -0.38, 0xfff0d0, E, BT); b.boxMM(-h + 0.12, H - 0.05, zf - 0.22, h - 0.12, H - 0.02, zf - 0.17, 0xffe2ae, E, BT);
  // the sign on the roof
  const sw = Math.min(S.w - 0.5, 4.6); for (const s of [-1, 1]) b.boxMM(s * sw * 0.36 - 0.03, H + 0.16, zf - 0.32, s * sw * 0.36 + 0.03, H + 0.34, zf - 0.24, DK, M);
  rbox(b, -sw / 2, H + 0.3, zf - 0.33, sw / 2, H + 0.98, zf - 0.2, 0.05, shade(S.c1, 0.55)); b.boxMM(-sw / 2 + 0.06, H + 0.35, zf - 0.205, sw / 2 - 0.06, H + 0.365, zf - 0.19, S.c1, E); b.boxMM(-sw / 2 + 0.06, H + 0.915, zf - 0.205, sw / 2 - 0.06, H + 0.93, zf - 0.19, S.c1, E);
  K.word(b, S.name, 0, H + 0.51, zf - 0.19, sw - 0.5, 0.3, 0xfff4dc, true);
  awning(b, -h - 0.1, h + 0.1, zf + 0.02, zf + 1.25, H - 0.52, H - 0.06, S.c1);
}
const menu = (b, x, y, z, w, h, title, col = 0xffe6b0) => { rbox(b, x - w / 2 - 0.04, y - 0.04, z, x + w / 2 + 0.04, y + h + 0.04, z + 0.03, 0.02, 0x8a5a36, WD); b.boxMM(x - w / 2, y, z + 0.03, x + w / 2, y + h, z + 0.036, 0x1d2320); K.word(b, title, x, y + h - 0.17, z + 0.045, w * 0.8, 0.1, col, false); for (let i = 0; i < 5; i++) { b.boxMM(x - w * 0.42, y + h - 0.29 - i * 0.1, z + 0.037, x - w * 0.42 + w * (0.35 + rn(i + x) * 0.2), y + h - 0.265 - i * 0.1, z + 0.041, 0xe8e2d2); b.boxMM(x + w * 0.28, y + h - 0.29 - i * 0.1, z + 0.037, x + w * 0.42, y + h - 0.265 - i * 0.1, z + 0.041, 0xe8e2d2); } };
const DRESS = {
  bait(b, h) {
    fishOn(b, -1.1, 2.1, -2.07, 1.5, 0x2f7f9a); fishOn(b, 1.2, 2.25, -2.07, 1.0, 0xc8963a, 0xf2e6c0);
    for (let i = 0; i < 7; i++) { const x = -h + 0.45 + i * 0.13; rod(b, [x, 0.05, -1.75], [x + 0.03, 2.45, -2.05], 0.022, [0x1e3a5c, 0xc4452e, 0x2f6f5e][i % 3], 255); b.cyl(x, 0.55, -1.72, 0.045, 0.05, 8, SS, M, 'x'); }
    for (let r = 0; r < 3; r++) for (let i = 0; i < 9; i++) { const x = 0.2 + i * 0.22, y = 1.75 - r * 0.26; b.boxMM(x - 0.07, y - 0.09, -2.075, x + 0.07, y + 0.1, -2.06, 0xf3efe2); b.sphere(x, y - 0.02, -2.04, 0.022, 0.05, 0.02, 6, 5, [0xe8453c, 0xf2c230, 0x2aa6a4, 0xf0568f][(i + r) % 4], M); }
    rbox(b, 1.1, 1.06, 0.3, 1.95, 1.42, 0.75, 0.03, 0xbfe6ea); b.boxMM(1.14, 1.3, 0.34, 1.91, 1.39, 0.71, 0x4aa8b8, E); // the shrimp tank
    rbox(b, -2.3, 1.06, 0.35, -1.6, 1.4, 0.75, 0.05, 0xd6392f); rbox(b, -2.32, 1.4, 0.33, -1.58, 1.47, 0.77, 0.03, WHITE);
    for (let i = 0; i < 3; i++) { b.cyl(-0.9 + i * 0.24, 1.06, 0.5, 0.09, 0.14, 12, [0xf2c230, 0x3f8f4a, 0xe8743c][i], M); }
    for (const [x, c] of [[-h - 0.35, 0xe8453c], [-h - 0.62, WHITE], [h + 0.35, 0xf2c230]]) { b.sphere(x, 0.24, 0.45, 0.2, 0.25, 0.2, 10, 8, c); b.cyl(x, 0.46, 0.45, 0.03, 0.1, 6, DK); }
  },
  ice(b, h) {
    rbox(b, -1.6, 1.06, 0.24, 1.5, 1.3, 0.86, 0.04, WHITE); for (let i = 0; i < 8; i++) for (const r of [0, 1]) { const x = -1.42 + i * 0.38, z = 0.4 + r * 0.28; b.boxMM(x - 0.15, 1.3, z - 0.11, x + 0.15, 1.315, z + 0.11, SS, M); b.sphere(x, 1.31, z, 0.14, 0.08, 0.1, 8, 5, [0xf7c1d0, 0x8a5a3a, 0xf6eecb, 0x9ed3a0, 0xb9402f, 0xf0a94a, 0x8fbfe0, 0xc9a0dc][(i + r * 3) % 8]); }
    for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) b.cyl(1.72 + i * 0.12, 1.06 + k * 0.07, 0.6, 0.022, 0.13, 8, 0xd9a25a, 255, 'y', 0.05);
    menu(b, -0.9, 1.35, -2.08, 1.5, 0.95, 'GELATO', 0xffb7cf); menu(b, 0.9, 1.35, -2.08, 1.3, 0.95, 'SHAKES', 0xffb7cf);
    // the big cone on the roof
    b.cyl(h - 0.5, 2.95, -1.0, 0.02, 1.05, 16, 0xd99a4e, 255, 'y', 0.36); for (const [y, r, c] of [[4.12, 0.4, 0xf7a8c0], [4.5, 0.33, 0xfff3dc], [4.82, 0.24, 0x8a5a3a]]) b.sphere(h - 0.5, y, -1.0, r, r * 0.8, r, 16, 10, c); b.sphere(h - 0.5, 5.06, -1.0, 0.07, 0.07, 0.07, 8, 6, 0xd6252f);
  },
  surf(b, h) {
    for (const [x, H, a, c] of [[-h - 0.45, 2.25, 0xf4efe2, 0xe4743c], [h + 0.45, 2.4, 0x8fd0d8, 0xf4efe2], [h + 1.05, 2.1, 0xf2b84a, 0xc83a2c]]) surfboard(b, x, 0.02, 0.35, H, a, c, 0.1);
    for (let i = 0; i < 3; i++) surfboard(b, -h + 0.5 + i * 0.62, 0.2, -1.8, 2.2, [0xf4efe2, 0x2aa6a4, 0xf0568f][i], [0x16283c, 0xf4efe2, 0xf2c230][i], 0.12);
    rod(b, [-0.5, 1.95, -1.55], [h - 0.35, 1.95, -1.55], 0.03, SS); for (let i = 0; i < 12; i++) { const x = -0.4 + i * 0.25, c = [0xf0568f, 0xf4efe2, 0x2aa6a4, 0xf2c230, 0x16283c][i % 5]; b.boxMM(x - 0.02, 1.25, -1.78, x + 0.04, 1.9, -1.32, c, CL); b.boxMM(x - 0.02, 1.72, -1.9, x + 0.04, 1.9, -1.2, c, CL); }
    for (let i = 0; i < 4; i++) { const x = -1.6 + i * 0.52; b.cyl(x, 1.06, 0.5, 0.17, 0.015, 14, [0x16283c, 0xe4743c, 0xf4efe2, 0x2aa6a4][i], CL); b.sphere(x, 1.08, 0.5, 0.1, 0.1, 0.1, 10, 6, [0x16283c, 0xe4743c, 0xf4efe2, 0x2aa6a4][i], CL, 0, 0.5); }
    rbox(b, 0.9, 1.06, 0.4, 1.8, 1.3, 0.72, 0.02, 0xcaa06c, WD); for (let i = 0; i < 6; i++) b.boxMM(0.98 + i * 0.13, 1.3, 0.46, 1.05 + i * 0.13, 1.37, 0.66, [DK, 0xe4743c, 0x2aa6a4][i % 3]);
  },
  dive(b, h) {
    for (let i = 0; i < 7; i++) { const x = -h + 0.45 + i * 0.27; b.cyl(x, 0.06, -1.8, 0.095, 0.72, 12, [0xf2c230, 0xaab0b5, 0xf4efe2][i % 3], M); b.sphere(x, 0.78, -1.8, 0.095, 0.07, 0.095, 12, 6, [0xf2c230, 0xaab0b5, 0xf4efe2][i % 3], M); b.cyl(x, 0.83, -1.8, 0.03, 0.09, 8, SS, M); }
    b.boxMM(-h + 0.3, 0.42, -1.72, -h + 2.25, 0.47, -1.68, 0x8a5a36, WD);
    // the divers' flag
    b.boxMM(-1.05, 1.55, -2.075, 0.25, 2.4, -2.06, 0xd6252f); { const z = -2.05; b.quad([-1.05, 2.22, z], [0.07, 1.55, z], [0.25, 1.55, z], [0.25, 1.73, z], WHITE); b.quad([-1.05, 2.22, z], [0.25, 1.73, z], [-0.87, 2.4, z], [-1.05, 2.4, z], WHITE); }
    for (let i = 0; i < 4; i++) { const x = 0.62 + i * 0.46; for (const s of [-1, 1]) { b.taper(x + s * 0.1, 1.2, -2.0, 0.17, 0.05, 0.5, 0.1, 0.07, [0x2aa6a4, 0xf2c230, DK, 0xe8453c][i]); b.cyl(x + s * 0.1, 1.72, -1.99, 0.05, 0.12, 8, DK, 255); } }
    for (let i = 0; i < 5; i++) { const x = -1.9 + i * 0.34; rbox(b, x - 0.1, 1.08, 0.46, x + 0.1, 1.2, 0.56, 0.03, [DK, 0xf2c230, 0x2aa6a4, 0xe8453c, WHITE][i]); b.boxMM(x - 0.08, 1.1, 0.56, x + 0.08, 1.18, 0.565, 0x9fd8e8, M); }
    // a brass helmet on the counter
    b.sphere(1.45, 1.3, 0.48, 0.2, 0.22, 0.2, 16, 12, 0xc98a3a, M); b.cyl(1.45, 1.06, 0.48, 0.24, 0.1, 16, 0xc98a3a, M); b.cyl(1.45, 1.31, 0.62, 0.1, 0.07, 14, 0xe0b45e, M, 'z'); b.cyl(1.45, 1.31, 0.68, 0.075, 0.015, 14, 0x16283c, M, 'z');
  },
  taco(b, h) {
    menu(b, -1.0, 1.3, -2.08, 1.7, 1.05, 'TACOS'); menu(b, 0.95, 1.3, -2.08, 1.4, 1.05, 'BEBIDAS');
    rbox(b, -h + 0.35, 0.05, -2.0, -h + 2.2, 0.92, -1.35, 0.03, SS, M); b.boxMM(-h + 0.42, 0.92, -1.95, -h + 2.13, 0.95, -1.4, DK, M); for (let i = 0; i < 5; i++) b.sphere(-h + 0.7 + i * 0.32, 0.96, -1.65, 0.1, 0.03, 0.1, 8, 4, 0x8a4a2a); b.boxMM(-h + 0.3, 1.95, -2.05, -h + 2.25, 2.3, -1.3, SS, M, BT);
    for (let i = 0; i < 5; i++) bottle(b, -0.5 + i * 0.13, 1.06, 0.45, [0xc83a2c, 0x3f8f4a, 0xf2a02c, 0x8a1c14, 0x5a7f2a][i], 0.24);
    for (let i = 0; i < 3; i++) { const x = 0.7 + i * 0.36; b.cyl(x, 1.06, 0.55, 0.14, 0.02, 14, WHITE); for (const s of [-1, 1]) { b.cyl(x - 0.06, 1.14, 0.55 + s * 0.05, 0.07, 0.03, 10, 0xe8b04a, 255, 'z'); } b.sphere(x, 1.15, 0.55, 0.05, 0.03, 0.07, 6, 4, 0x5a9a3c); }
    // papel picado under the awning
    for (let i = 0; i < 9; i++) { const x = -h + 0.3 + i * (2 * h - 0.6) / 8, c = [PINK, TEAL, 0xf2a02c, 0x8b45ff, 0x3f8f4a][i % 5], z = 2.02; b.quad([x - 0.17, 1.86, z], [x + 0.17, 1.86, z], [x + 0.17, 2.13, z], [x - 0.17, 2.13, z], c, CL); b.quad([x + 0.17, 1.86, z], [x - 0.17, 1.86, z], [x - 0.17, 2.13, z], [x + 0.17, 2.13, z], c, CL); }
  },
  juice(b, h) {
    menu(b, 0, 1.35, -2.08, 2.0, 1.0, 'JUGOS FRESCOS', 0xffcf5c); const y = 1.06; crateOf(b, -1.75, y, 0.5, 0xf08a1c, 0.075, 1); crateOf(b, -1.05, y, 0.5, 0x6fae3a, 0.06, 2); crateOf(b, 1.75, y, 0.5, 0xe8b02c, 0.085, 3);
    for (const x of [0.75, 1.15]) { b.cyl(x, y, 0.5, 0.09, 0.14, 12, DK); b.cyl(x, y + 0.14, 0.5, 0.06, 0.24, 12, x < 1 ? 0xf0962c : 0xe05a7a, 255, 'y', 0.085); b.cyl(x, y + 0.38, 0.5, 0.088, 0.03, 12, DK); }
    for (let i = 0; i < 3; i++) { const x = -0.35 + i * 0.26; b.sphere(x, y + 0.14, 0.5, 0.09, 0.14, 0.09, 10, 8, 0xc98a2c); for (let k = 0; k < 7; k++) { const a = k / 7 * 6.28; b.tri([x + Math.cos(a) * 0.03, y + 0.26, 0.5 + Math.sin(a) * 0.03], [x + Math.cos(a + 0.8) * 0.03, y + 0.26, 0.5 + Math.sin(a + 0.8) * 0.03], [x + Math.cos(a + 0.4) * 0.1, y + 0.46, 0.5 + Math.sin(a + 0.4) * 0.1], 0x3f8a3a); b.tri([x + Math.cos(a + 0.8) * 0.03, y + 0.26, 0.5 + Math.sin(a + 0.8) * 0.03], [x + Math.cos(a) * 0.03, y + 0.26, 0.5 + Math.sin(a) * 0.03], [x + Math.cos(a + 0.4) * 0.1, y + 0.46, 0.5 + Math.sin(a + 0.4) * 0.1], 0x357a32); } }
    // half an orange on the roof
    b.cyl(-h + 0.6, 3.7, -0.9, 0.62, 0.3, 26, 0xf08a1c, 255, 'z'); b.cyl(-h + 0.6, 3.7, -0.6, 0.57, 0.02, 26, 0xfff0d0, 255, 'z'); for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283, q = 0.32, p = (r, u) => [-h + 0.6 + Math.cos(a + u) * r, 3.7 + Math.sin(a + u) * r, -0.565]; b.quad(p(0.07, 0), p(0.5, -q), p(0.5, q), p(0.07, 0.02), 0xf7a62c); }
  },
};
// a stall in the world; returns where its keeper stands
export function stall(city, kind, x, z, yaw) {
  const S = STALLS[kind], b = city.B(x, z), h = S.w / 2, c = Math.cos(yaw), s = Math.sin(yaw), W = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
  const col = (a0, b0, a1, b1, H, k = 'wall') => { const [p, q] = W(a0, b0), [u, v] = W(a1, b1); city.collider(p, q, u, v, H, k, -0.5); };
  b.push(new THREE.Matrix4().makeTranslation(x, 0, z).multiply(new THREE.Matrix4().makeRotationY(yaw)));
  if (kind === 'broker') broker(city, b, S, col); else if (kind === 'bar') tikiBar(b, S, col); else { kiosk(city, b, S); DRESS[kind](b, h); col(-h, -2.2, h, 0.9, 3.4); }
  b.pop();
  for (const lx of kind === 'broker' ? [-2, 2] : [0]) { const [px, pz] = W(lx, 1.4); city.lampPos.push(px, 2.4, pz); }
  const k = kind === 'broker' ? [0, -1.75] : kind === 'bar' ? [0.4, -0.5] : [0.55, -0.35], [kx, kz] = W(k[0], k[1]);
  return { kind, x, z, yaw, w: S.w, S, kx, kz, W };
}

// the thatched bar: posts, a deep counter on three sides, bottles behind, stools
function tikiBar(b, S, col) {
  const h = 4, TH = 0xc7a468, zb = -3.0, zf = 0.7;
  b.boxMM(-h - 0.2, 0, zb - 0.1, h + 0.2, 0.03, zf + 0.2, 0x8a6a48, WD);
  for (const [x, z] of [[-h, zb], [h, zb], [-h, zf], [h, zf], [0, zb]]) { b.cyl(x, 0, z, 0.11, 2.8, 10, 0x8a6238, WD); for (let y = 0.4; y < 2.8; y += 0.5) b.cyl(x, y, z, 0.125, 0.05, 10, 0xb98d5c, WD); }
  // the counter
  for (const [x0, z0, x1, z1] of [[-h + 0.1, 0.1, h - 0.1, zf], [-h + 0.1, -2.2, -h + 0.7, 0.1], [h - 0.7, -2.2, h - 0.1, 0.1]]) { b.boxMM(x0, 0.03, z0, x1, 1.04, z1, 0x7a5233, WD); rbox(b, x0 - 0.1, 1.04, z0 - 0.06, x1 + 0.1, 1.11, z1 + 0.14, 0.03, 0xb98d5c, WD); }
  for (let x = -h + 0.2; x < h - 0.1; x += 0.16) b.cyl(x, 0.06, zf + 0.02, 0.055, 0.96, 6, x * 10 % 2 < 1 ? 0xc79a5a : 0xb98a4c, WD); b.boxMM(-h + 0.1, 1.0, zf + 0.06, h - 0.1, 1.02, zf + 0.1, PINK, E, BT);
  // the back bar
  b.boxMM(-2.9, 0.03, zb + 0.1, 2.9, 0.95, zb + 0.6, 0x5a3a26, WD); b.boxMM(-2.9, 0.95, zb + 0.08, 2.9, 2.45, zb + 0.14, 0x4a2f1f, WD); for (const y of [0.96, 1.42, 1.88]) { b.boxMM(-2.8, y, zb + 0.14, 2.8, y + 0.035, zb + 0.42, 0x8a5a36, WD, BT); b.boxMM(-2.8, y - 0.015, zb + 0.15, 2.8, y, zb + 0.17, 0xffb060, E, BT); for (let i = 0; i < 22; i++) if (rn(i + y * 9) > 0.16) bottle(b, -2.65 + i * 0.252, y + 0.035, zb + 0.29, [0x3f7a3c, 0xc98a2c, 0xdfe6e4, 0x8a2a1c, 0x2f6f8a, 0xf0d9a0, 0xe05a7a][Math.floor(rn(i * 3 + y) * 7)], 0.3 + rn(i + 5) * 0.07); }
  K.flamingo(b, 0, 2.25, zb + 0.2, 0.9);
  // thatch: three shaggy tiers
  for (const [y, w, d, t] of [[2.7, h + 1.0, 3.0, 0.62], [3.2, h * 0.86, 2.2, 0.6], [3.7, h * 0.6, 1.35, 0.72]]) { const cz = (zb + zf) / 2; b.taper(0, y, cz, w * 2, d * 2, t, w * 1.3, d * 0.95, TH, CL, 0, BT); const n = Math.round(w * 9); for (let i = 0; i < n; i++) { const q = i / n * 2 - 1, L = 0.12 + rn(i + y * 7) * 0.2, x = q * w, c = shade(TH, 0.78 + rn(i * 2.3 + y) * 0.34); for (const s of [-1, 1]) { const z = cz + s * d; b.tri([x - 0.13, y + 0.04, z], [x, y - L, z + s * 0.03], [x + 0.13, y + 0.04, z], c, CL); b.tri([x + 0.13, y + 0.04, z], [x, y - L, z + s * 0.03], [x - 0.13, y + 0.04, z], c, CL); } } const m = Math.round(d * 8); for (let i = 0; i < m; i++) { const z = cz + (i / m * 2 - 1) * d, L = 0.12 + rn(i * 5 + y) * 0.2, c = shade(TH, 0.78 + rn(i * 1.7 + y) * 0.34); for (const s of [-1, 1]) { const x = s * w; b.tri([x, y + 0.04, z - 0.13], [x + s * 0.03, y - L, z], [x, y + 0.04, z + 0.13], c, CL); b.tri([x, y + 0.04, z + 0.13], [x + s * 0.03, y - L, z], [x, y + 0.04, z - 0.13], c, CL); } } }
  // the sign hangs from the eave
  rbox(b, -2.3, 2.0, 1.62, 2.3, 2.56, 1.72, 0.05, 0x4a2f1f, WD); K.word(b, S.name, 0, 2.17, 1.735, 4.1, 0.24, 0xffa8cf, true); for (const s of [-1, 1]) rod(b, [s * 1.9, 2.54, 1.67], [s * 1.9, 2.78, 1.67], 0.02, DK);
  for (let i = 0; i < 6; i++) FN.stool(b, -3.1 + i * 1.24, 0.03, 1.42, 0.74, [0xf0568f, 0x2aa6a4][i % 2], 0xb98d5c); for (const x of [-2.2, 2.2]) { b.cyl(x, 2.35, -0.4, 0.13, 0.22, 10, 0xffb060, E); b.cyl(x, 2.57, -0.4, 0.17, 0.05, 10, DK); }
  for (const x of [-1.6, 0.9, 2.6]) { b.cyl(x, 1.11, 0.45, 0.035, 0.13, 8, 0xf0962c, 255, 'y', 0.045); b.sphere(x + 0.04, 1.25, 0.45, 0.028, 0.028, 0.028, 6, 5, 0xd6252f); }
  col(-h, -3.0, h, 0.8, 3); for (let i = 0; i < 6; i++) col(-3.1 + i * 1.24 - 0.13, 1.29, -3.1 + i * 1.24 + 0.13, 1.55, 0.8, 'pole');
}

// a model yacht on a plinth
function miniYacht(b, x, y, z, a, s, hull) {
  b.push(new THREE.Matrix4().makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeRotationY(a)).multiply(new THREE.Matrix4().makeScale(s, s, s)));
  loft(b, [[-1, 0.2, 0, 0.2], [-0.9, 0.23, -0.03, 0.2], [0.2, 0.24, -0.05, 0.22], [0.7, 0.15, -0.02, 0.26], [1.05, 0.01, 0.16, 0.3]], hull, 255);
  loft(b, [[-0.6, 0.17, 0.2, 0.34], [-0.5, 0.18, 0.2, 0.35], [0.25, 0.17, 0.2, 0.35], [0.5, 0.1, 0.22, 0.26]], WHITE, 255); loft(b, [[-0.45, 0.14, 0.35, 0.46], [-0.35, 0.15, 0.35, 0.47], [0.05, 0.13, 0.35, 0.46], [0.22, 0.08, 0.35, 0.37]], WHITE, 255);
  b.boxMM(-0.175, 0.25, -0.4, 0.175, 0.31, 0.22, 0x1a2a38, M); b.boxMM(-0.145, 0.385, -0.25, 0.145, 0.44, 0.03, 0x1a2a38, M); b.boxMM(-0.13, 0.5, -0.4, 0.13, 0.52, 0.0, WHITE, 255, BT); b.cyl(0, 0.52, -0.2, 0.01, 0.16, 6, SS, M); b.pop();
}
// the yacht broker: a glass pavilion under one big white roof, with a desk and models inside. Open at the front
function broker(city, b, S, col) {
  const h = 4.2, H = 3.15, zb = -4.4, zf = 0.6, NAVY = 0x16283c, GOLD = 0xd8b35a;
  b.boxMM(-h, 0, zb, h, 0.03, zf, 0xe6ded0, F.STONE); for (let x = -h + 1.2; x < h; x += 1.2) b.boxMM(x - 0.008, 0.03, zb, x + 0.008, 0.033, zf, 0xb9b0a0); for (let z = zb + 1.2; z < zf; z += 1.2) b.boxMM(-h, 0.03, z - 0.008, h, 0.033, z + 0.008, 0xb9b0a0);
  b.boxMM(-h, 0.03, zb, h, H, zb + 0.14, NAVY, WD); for (let x = -h + 0.1; x < h; x += 0.21) b.boxMM(x, 0.03, zb + 0.14, x + 0.1, H, zb + 0.17, 0x20364e, WD);
  for (const [x, z] of [[-h, zf], [h, zf], [-h, -1.9], [h, -1.9]]) b.boxMM(x - 0.07, 0, z - 0.07, x + 0.07, H, z + 0.07, WHITE, M);
  for (const s of [-1, 1]) { b.boxMM(s * h - 0.03, 0.03, zb, s * h + 0.03, 0.14, zf, WHITE, M); for (let z = zb + 0.6; z < zf; z += 1.25) b.boxMM(s * h - 0.02, 0.14, z - 0.02, s * h + 0.02, H, z + 0.02, WHITE, M); }
  rbox(b, -h - 0.9, H, zb - 0.5, h + 0.9, H + 0.26, zf + 1.7, 0.08, WHITE); b.boxMM(-h - 0.85, H - 0.02, zf + 1.6, h + 0.85, H, zf + 1.64, 0xffe6bc, E, BT); b.boxMM(-h + 0.3, H - 0.03, -2.2, h - 0.3, H - 0.005, -2.05, 0xfff0d4, E, BT); b.boxMM(-h + 0.3, H - 0.03, -0.4, h - 0.3, H - 0.005, -0.25, 0xfff0d4, E, BT);
  for (const s of [-1, 1]) b.cyl(s * (h + 0.6), 0, zf + 1.4, 0.06, H, 12, WHITE, M);
  // the name: up on the roof edge and on the back wall
  for (const s of [-1, 1]) b.boxMM(s * 2.4 - 0.03, H + 0.26, zf + 1.2, s * 2.4 + 0.03, H + 0.45, zf + 1.28, DK, M); rbox(b, -3.3, H + 0.38, zf + 1.18, 3.3, H + 1.16, zf + 1.3, 0.05, NAVY); K.word(b, S.name, 0, H + 0.6, zf + 1.32, 5.8, 0.4, 0xfff0cc, true); b.boxMM(-3.1, H + 0.45, zf + 1.3, 3.1, H + 0.465, zf + 1.31, GOLD, E);
  K.word(b, 'SOLANA', 0, 2.32, zb + 0.2, 2.6, 0.34, GOLD, true); K.word(b, 'YACHTS  ·  MIAMI', 0, 2.06, zb + 0.2, 2.2, 0.12, 0xe9dfc8, false); b.boxMM(-1.4, 1.93, zb + 0.18, 1.4, 1.945, zb + 0.2, GOLD, M);
  // the desk, two chairs, a rug
  FN.rug(b, 0, 0.034, -1.2, 0, 5.4, 3.0, 0xe9e2d2, 0x9fb8c4); rbox(b, -1.25, 0.03, -1.35, 1.25, 0.74, -0.75, 0.05, WHITE); rbox(b, -1.4, 0.74, -1.45, 1.4, 0.8, -0.65, 0.03, 0x5a3a26, WD); b.boxMM(-1.15, 0.5, -0.745, 1.15, 0.515, -0.735, GOLD, M);
  rbox(b, 0.35, 0.8, -1.2, 0.95, 0.82, -0.85, 0.01, SS, M); b.push(new THREE.Matrix4().makeTranslation(0.65, 0.82, -0.86).multiply(new THREE.Matrix4().makeRotationX(0.25))); b.boxMM(-0.3, 0, -0.01, 0.3, 0.4, 0.01, SS, M); b.pop(); b.boxMM(-0.95, 0.8, -1.2, -0.65, 0.83, -0.8, NAVY); b.boxMM(-0.93, 0.83, -1.18, -0.67, 0.85, -0.82, 0xf0ece2);
  for (const s of [-1, 1]) FN.armchair(b, s * 0.75, 0.03, 0.05, PI, { c: 0xd9cdb8 }); FN.officeChair(b, 0, 0.03, -2.55, 0, 0x2a2e38);
  // models on plinths, a plant, brochures
  for (const [x, z, a, s, c] of [[-3.1, -3.3, PI / 2 + 0.3, 0.85, NAVY], [3.1, -3.3, PI / 2 - 0.3, 0.85, 0x7a1f2b], [-3.3, -0.7, 0.2, 0.62, 0xf2efe6]]) { rbox(b, x - 0.55, 0.03, z - 0.3, x + 0.55, 0.95, z + 0.3, 0.03, WHITE); b.boxMM(x - 0.5, 0.95, z - 0.26, x + 0.5, 0.965, z + 0.26, 0x2f6f8a, M); miniYacht(b, x, 1.02, z, a, s * 0.5, c); }
  FN.plant(b, 3.5, 0.03, -0.3, { kind: 2, h: 2.1 }); FN.plant(b, -3.6, 0.03, -2.0, { kind: 0, h: 1.3 });
  flag(b, -h - 1.1, zf + 1.9, 5.6, GOLD, NAVY); flag(b, h + 1.1, zf + 1.9, 5.6, NAVY, WHITE);
  col(-h, zb, h, zb + 0.2, 3.3); for (const s of [-1, 1]) col(s * h - 0.06, zb, s * h + 0.06, zf, 3.3); col(-1.4, -1.45, 1.4, -0.65, 1.0); for (const [x, z] of [[-3.1, -3.3], [3.1, -3.3], [-3.3, -0.7]]) col(x - 0.55, z - 0.3, x + 0.55, z + 0.3, 1.3); for (const s of [-1, 1]) { col(s * 0.75 - 0.4, -0.35, s * 0.75 + 0.4, 0.4, 0.7); col(s * (h + 0.6) - 0.08, zf + 1.32, s * (h + 0.6) + 0.08, zf + 1.48, 3.1, 'pole'); }
}

// the arch you walk in under
function gateArch(city, Q) {
  const x = Q.side > 0 ? 140.9 : 659.1, z = Q.gate[1], w = Q.big ? 5.4 : 3.6, b = city.B(x, z), a = Q.side > 0 ? -PI / 2 : PI / 2, H = Q.big ? 5.0 : 3.9;
  b.push(new THREE.Matrix4().makeTranslation(x, 0, z).multiply(new THREE.Matrix4().makeRotationY(a)));
  for (const s of [-1, 1]) { rbox(b, s * w - 0.42, 0, -0.42, s * w + 0.42, 0.7, 0.42, 0.05, CREAM, F.STONE); b.boxMM(s * w - 0.2, 0.7, -0.2, s * w + 0.2, H, 0.2, Q.big ? 0xf7c9d0 : WHITE, WD); for (const k of [-1, 1]) b.boxMM(s * w + k * 0.2 - 0.012, 0.75, 0.2, s * w + k * 0.2 + 0.012, H, 0.215, Q.big ? 0xff5fae : 0x5fe0ff, E); b.sphere(s * w, H + 0.32, 0, 0.24, 0.24, 0.24, 14, 10, 0xffe4b8, E); }
  // a shallow curve across the top, the name on it
  const n = 14, Y = (t) => H - 0.5 + Math.sin(t * PI) * (Q.big ? 0.95 : 0.6); for (let i = 0; i < n; i++) { const t = i / n, e = (i + 1) / n, xa = -w + t * w * 2, xe = -w + e * w * 2, ya = Y(t), ye = Y(e), d = 0.11, c = Q.big ? 0x2aa6a4 : 0x27506a, T = 0.78; b.hexa([[xa, ya, -d], [xe, ye, -d], [xe, ye, d], [xa, ya, d], [xa, ya + T, -d], [xe, ye + T, -d], [xe, ye + T, d], [xa, ya + T, d]], c); for (const y of [0, T]) for (const f of [-1, 1]) rod(b, [xa, ya + y, f * (d + 0.02)], [xe, ye + y, f * (d + 0.02)], 0.035, Q.big ? 0xff7ab8 : 0x8fe8ff, E); }
  const name = Q.name.toUpperCase(); for (const f of [0, PI]) { b.push(new THREE.Matrix4().makeRotationY(f)); rbox(b, -w * 0.72, Y(0.5) - 0.02, 0.1, w * 0.72, Y(0.5) + 0.62, 0.17, 0.04, shade(Q.big ? 0x2aa6a4 : 0x27506a, 0.55)); K.word(b, name, 0, Y(0.5) + 0.14, 0.185, w * 1.3, 0.34, 0xfff2d6, true); b.pop(); }
  if (Q.big) for (const f of [0, PI]) { b.push(new THREE.Matrix4().makeRotationY(f)); K.flamingo(b, 0, H + 1.35, 0.03, 1.5); b.pop(); }
  b.pop();
  for (const s of [-1, 1]) { const cz = z - s * w * (Q.side > 0 ? -1 : 1); city.collider(x - 0.42, cz - 0.42, x + 0.42, cz + 0.42, H, 'wall', -0.5); city.lampPos.push(x, H + 0.2, cz); }
}

// ------------------------------------------------------------------ all of it. Returns { id: { stalls, posts, spots } } for marina.js
export function buildMarinas(city) {
  const out = {}, few = !city.extra, low = NATURE_LOW(city);
  for (const Q of MARINAS) {
    const R = out[Q.id] = { stalls: [], posts: [], edge: outline(Q) }, col = Q.big ? PLANK : PLANK2;
    // the planks (rects may overlap: a later one only fills what an earlier one didn't)
    const done = []; const put = (r) => {
      for (const q of done) if (r.x0 < q.x1 - 0.01 && r.x1 > q.x0 + 0.01 && r.z0 < q.z1 - 0.01 && r.z1 > q.z0 + 0.01) {
        if (r.x0 < q.x0) put({ x0: r.x0, x1: q.x0, z0: r.z0, z1: r.z1 }); if (r.x1 > q.x1) put({ x0: q.x1, x1: r.x1, z0: r.z0, z1: r.z1 });
        const x0 = Math.max(r.x0, q.x0), x1 = Math.min(r.x1, q.x1); if (r.z0 < q.z0) put({ x0, x1, z0: r.z0, z1: q.z0 }); if (r.z1 > q.z1) put({ x0, x1, z0: q.z1, z1: r.z1 }); return;
      }
      const c = col; city.groundRect(r.x0, r.z0, r.x1, r.z1, 0.002, c, WD); city.groundRect(r.x0, r.z0, r.x1, r.z1, -0.3, shade(c, 0.5), 255);
      const ew = r.x1 - r.x0 > r.z1 - r.z0; // the joints between the boards
      if (!low) for (let k = Math.ceil((ew ? r.x0 : r.z0) / 0.42) * 0.42; k < (ew ? r.x1 : r.z1); k += 0.42) { const x0 = ew ? k : r.x0, x1 = ew ? k + 0.022 : r.x1, z0 = ew ? r.z0 : k, z1 = ew ? r.z1 : k + 0.022; city.D((x0 + x1) / 2, (z0 + z1) / 2).quad([x0, 0.006, z1], [x1, 0.006, z1], [x1, 0.006, z0], [x0, 0.006, z0], shade(c, 0.55)); }
    };
    for (const r of Q.rects) { put(r); done.push(r); }
    // the rim, the pilings, the rail
    for (const e of R.edge) {
      const X = (a, o) => (e.ax === 'x' ? [a, e.at + e.s * o] : [e.at + e.s * o, a]), step = 24;
      for (let a = e.a0; a < e.a1 - 0.01; a += step) { const c = Math.min(e.a1, a + step), [x0, z0] = X(a, -0.14), [x1, z1] = X(c, 0.05), b = city.B((x0 + x1) / 2, (z0 + z1) / 2); b.boxMM(Math.min(x0, x1), -0.42, Math.min(z0, z1), Math.max(x0, x1), 0.045, Math.max(z0, z1), shade(col, 0.72), WD, BT); b.boxMM(Math.min(x0, x1), -0.2, Math.min(z0, z1), Math.max(x0, x1), -0.12, Math.max(z0, z1), 0x2a2622, 255, BT); }
      const n = Math.max(1, Math.round((e.a1 - e.a0) / 4.6)); for (let i = 0; i <= n; i++) {
        const a = e.a0 + 0.2 + (e.a1 - e.a0 - 0.4) * i / n, [x, z] = X(a, -0.02), free = berthed(Q, x, z), t = free ? 0.95 : -0.25, b = city.B(x, z); b.cyl(x, -4, z, 0.2, 4 + t, 10, PILE, WD);
        if (free) { b.cyl(x, t, z, 0.225, 0.07, 10, WHITE); b.cyl(x, t + 0.07, z, 0.225, 0.13, 10, WHITE, 255, 'y', 0.02); b.cyl(x, 0.55, z, 0.212, 0.1, 10, 0xcfd6da, CL); city.collider(x - 0.19, z - 0.19, x + 0.19, z + 0.19, 1.05, 'pole', -4); }
      }
      // cleats and power along the berths; a rail everywhere else
      let run = null; const flush = () => { if (run && run[1] - run[0] > 1.2) railing(city, e, run[0], run[1], X); run = null; };
      for (let a = e.a0; a < e.a1 - 0.01; a += 0.5) { const [x, z] = X(a + 0.25, 0); if (berthed(Q, x, z)) flush(); else { if (!run) run = [a, a]; run[1] = a + 0.5; } } flush();
      for (let a = e.a0 + 2; a < e.a1 - 1; a += 3.6) { const [x, z] = X(a, -0.3); if (berthed(Q, x, z)) { const b = city.D(x, z); cleat(b, x, z, e.ax === 'z'); if (Math.floor(a / 3.6) % 4 === 1) { const [px, pz] = X(a + 1.2, -0.45); pedestal(b, px, pz); city.collider(px - 0.12, pz - 0.12, px + 0.12, pz + 0.12, 0.95, 'pole', -0.5); city.lampPos.push(px, 1.0, pz); const [dx, dz] = X(a + 2.4, -0.62); if (!few) { dockBox(b, dx, dz, e.ax === 'x' ? 0 : PI / 2); city.collider(dx - (e.ax === 'x' ? 0.62 : 0.3), dz - (e.ax === 'x' ? 0.3 : 0.62), dx + (e.ax === 'x' ? 0.62 : 0.3), dz + (e.ax === 'x' ? 0.3 : 0.62), 0.6, 'wall', -0.5); } } } }
    }
    for (const [kind, x, z, yaw] of Q.stalls) { const s = stall(city, kind, x, z, yaw); s.id = Q.id + ':' + kind; R.stalls.push(s); }
    gateArch(city, Q); furnish(city, Q, R);
    // the call box by the visitors' berth: a bell, a board, a light on a post
    for (const B of Q.call) { const p = alongside(Q, B, 0), x = p.x - Q.side * 1.7, z = p.z - 5.2, b = city.B(x, z), a = Q.side > 0 ? PI / 2 : -PI / 2; FN.at(b, x, 0, z, a, () => { b.boxMM(-0.09, 0, -0.09, 0.09, 2.5, 0.09, 0x16283c, WD); rbox(b, -0.42, 1.12, 0.08, 0.42, 1.78, 0.2, 0.04, 0x16283c); b.boxMM(-0.36, 1.2, 0.2, 0.36, 1.7, 0.206, 0x0c2a34); K.word(b, 'CALL', 0, 1.5, 0.215, 0.6, 0.12, 0x8fe8ff, true); K.word(b, 'YOUR BOAT', 0, 1.32, 0.215, 0.62, 0.08, 0xffffff, true); b.sphere(0, 2.62, 0, 0.13, 0.15, 0.13, 12, 8, 0x8fe8ff, E); rod(b, [0, 2.1, 0.05], [0, 2.1, 0.42], 0.04, 0x16283c, WD); b.cyl(0, 1.86, 0.36, 0.13, 0.2, 14, 0xd8b35a, M, 'y', 0.05); }); city.collider(x - 0.2, z - 0.3, x + 0.2, z + 0.3, 2.5, 'pole', -0.5); city.lampPos.push(x, 2.6, z); R.call = { B, x, z, a, edge: p.x }; }
  }
  city.marinaBuilt = out; return out;
}
const NATURE_LOW = (city) => !city.ultra && !(city.detailDist > 150);

function railing(city, e, a0, a1, X) {
  const b = city.B(...X((a0 + a1) / 2, -0.1)), P = (a, y, o = -0.1) => { const [x, z] = X(a, o); return [x, y, z]; }, n = Math.max(1, Math.round((a1 - a0) / 2));
  rod(b, P(a0, 1.06), P(a1, 1.06), 0.13, 0xb98d5c, WD, 0.045); rod(b, P(a0, 1.02), P(a1, 1.02), 0.02, 0xffdc9c, E); for (const y of [0.3, 0.55, 0.8]) rod(b, P(a0, y), P(a1, y), 0.014, SS);
  for (let i = 0; i <= n; i++) { const [x, z] = X(a0 + 0.04 + (a1 - a0 - 0.08) * i / n, -0.1); b.boxMM(x - 0.03, 0, z - 0.03, x + 0.03, 1.04, z + 0.03, DK, M); }
  const [x0, z0] = X(a0, -0.16), [x1, z1] = X(a1, -0.04); city.collider(x0, z0, x1, z1, 1.08, 'wall', -0.6);
}

// lamps, strings of lights, benches, planters: what stands about on each pier
function furnish(city, Q, R) {
  R.spots = []; const S = R.spots, D = (x, z) => city.D(x, z), few = !city.extra;
  const bench = (x, z, a) => { woodBench(D(x, z), x, z, a); const ns = Math.abs(Math.sin(a)) > 0.7; city.collider(x - (ns ? 0.3 : 0.95), z - (ns ? 0.95 : 0.3), x + (ns ? 0.3 : 0.95), z + (ns ? 0.95 : 0.3), 0.6, 'wall', -0.5); S.push({ act: 'sit', x: x + Math.sin(a) * 0.06 + (rn(x + z) - 0.5) * (ns ? 0 : 0.8), z: z + Math.cos(a) * 0.06 + (rn(x + z) - 0.5) * (ns ? 0.8 : 0), yaw: a, y: 0 }); };
  const tub = (x, z, h = 7) => { const b = city.B(x, z); rbox(b, x - 1.05, 0, z - 1.05, x + 1.05, 0.62, z + 1.05, 0.07, WHITE, F.STONE); b.boxMM(x - 0.94, 0.62, z - 0.94, x + 0.94, 0.63, z + 0.94, 0x3a2a20, F.CARPET); b.boxMM(x - 1.07, 0.06, z - 1.07, x + 1.07, 0.09, z + 1.07, 0xffd9a0, E); if (h) city.palmAt(x, z, h); for (let k = 0; k < (few ? 2 : 4); k++) N.bush(D(x, z), x + [0.55, -0.55, 0.5, -0.5][k], z + [0.5, -0.5, -0.55, 0.55][k], 0.34, k + x, k % 2 ? PINK : 0); city.collider(x - 1.05, z - 1.05, x + 1.05, z + 1.05, 0.65, 'wall', -0.5); };
  if (Q.id === 'bayside') {
    const xs = [147, 166, 180, 196]; for (const x of xs) for (const z of [38.4, 49.6]) lampPost(city, D(x, z), x, z, 4.2);
    for (let i = 0; i < xs.length; i++) { festoon(D(xs[i], 44), [xs[i], 4.35, 38.4], [xs[i], 4.35, 49.6], 0.8); if (i < xs.length - 1) { festoon(D((xs[i] + xs[i + 1]) / 2, 44), [xs[i], 4.35, 38.4], [xs[i + 1], 4.35, 49.6], 1.0); festoon(D((xs[i] + xs[i + 1]) / 2, 44), [xs[i], 4.35, 49.6], [xs[i + 1], 4.35, 38.4], 1.0); } }
    for (const x of [153, 173, 188, 201]) { tub(x, 44, x === 188 ? 0 : 6.5 + rn(x)); bench(x, 42.35, PI); bench(x, 45.65, 0); }
    // tables outside the taco stall
    for (const [x, z] of [[178.6, 36.2], [178.8, 39.4], [194.5, 36.4], [181, 52.2]]) { const b = D(x, z); FN.table(b, x, 0, z, 0, { round: true, w: 0.8, h: 0.74, c: WHITE }); for (const s of [-1, 1]) FN.chair(b, x + s * 0.8, 0, z, s > 0 ? -PI / 2 : PI / 2, [0x2aa6a4, 0xf0568f][s > 0 ? 1 : 0]); b.cyl(x, 0, z, 0.03, 2.5, 8, WHITE, M); for (let k = 0; k < 10; k++) { const a = k / 10 * 6.283, e = (k + 1) / 10 * 6.283, c = k % 2 ? 0xf0568f : WHITE, p = [x + Math.cos(a) * 1.35, 2.1, z + Math.sin(a) * 1.35], q = [x + Math.cos(e) * 1.35, 2.1, z + Math.sin(e) * 1.35], t = [x, 2.62, z]; b.tri(p, t, q, c, CL); b.tri(q, t, p, shade(c, 0.75), CL); } city.collider(x - 0.38, z - 0.38, x + 0.38, z + 0.38, 0.8, 'pole', -0.5); S.push({ act: 'sit', x: x - 0.8, z, yaw: PI / 2, y: 0 }, { act: 'sit', x: x + 0.8, z, yaw: -PI / 2, y: 0 }); }
    for (const [x, z] of [[208.5, 27.5], [233.5, 27.5], [208.5, 60.5], [233.5, 60.5]]) lampPost(city, D(x, z), x, z, 4.6);
    for (const z of [30.5, 57.5]) { telescope(D(235, z), 235, z, PI / 2); city.collider(234.8, z - 0.2, 235.2, z + 0.2, 1.4, 'pole', -0.5); } telescope(D(218, 26), 218, 26, PI); telescope(D(230, 62), 230, 62, 0);
    { const b = city.B(219, 44), y = 0.012, x = 219, z = 44; b.cyl(x, 0.003, z, 4.2, 0.006, 40, 0x27506a); b.cyl(x, 0.005, z, 3.85, 0.006, 40, CREAM); for (let k = 0; k < 16; k++) { const a = k / 16 * 6.283, L = k % 4 === 0 ? 3.7 : k % 2 === 0 ? 2.7 : 1.7, w = 0.2 / (k % 4 === 0 ? 1 : 1.3), p = (r, u) => [x + Math.cos(a + u) * r, y, z + Math.sin(a + u) * r]; b.tri(p(L, 0), p(0.75, -w * 1.6), [x, y, z], k % 4 === 0 ? 0xf0568f : 0x2aa6a4); b.tri(p(L, 0), [x, y, z], p(0.75, w * 1.6), k % 4 === 0 ? 0xb03a68 : 0x1f7a7c); } } // a compass set in the boards
    bench(214.2, 58, PI / 2); bench(212, 30, PI / 2); lifeRing(D(144, 34.4), 144, 34.4, 0); lifeRing(D(204, 53.6), 204, 53.6, PI); bin(D(158, 48.4), 156.5, 48.6); bin(D(190, 39.4), 190.5, 39.3);
    for (const [x, z] of [[150, -24], [185, -24], [215, -24], [150, 100], [180, 100], [214, 100]]) lampPost(city, D(x, z), x, z, 3.2);
    S.push({ act: 'fish', x: 209, z: 54.55 + 7.9, yaw: 0 }, { act: 'fish', x: 172, z: 33.55, yaw: PI }, { act: 'lean', x: 235.4, z: 60.4, yaw: -PI / 2 }, { act: 'talk', x: 193.5, z: 41.2, yaw: 0.4 }, { act: 'listen', x: 194, z: 42.7, yaw: 0.4 + PI }, { act: 'phone', x: 167, z: 41.5, yaw: 1.2 }, { act: 'talk', x: 163.6, z: 47.6, yaw: 1.9 }, { act: 'listen', x: 165, z: 47.1, yaw: 1.9 + PI }, { act: 'drink', x: 218.4, z: 34.2, yaw: PI }, { act: 'phone', x: 212, z: 47, yaw: -2 }, { act: 'wave', x: 221.4, z: -12, yaw: PI / 2, rare: true });
  } else if (Q.id === 'sunset') {
    for (const [x, z] of [[655, -6.4], [655, 6.4], [636, -6.4], [622, 6.4], [611, -24.5], [611, 24.8], [599.4, -24.5]]) lampPost(city, D(x, z), x, z, 4.2);
    festoon(D(646, 0), [655, 4.35, -6.4], [636, 4.35, -6.4], 0.9); festoon(D(646, 0), [655, 4.35, 6.4], [622, 4.35, 6.4], 1.4); festoon(D(646, 0), [655, 4.35, -6.4], [655, 4.35, 6.4], 0.8); festoon(D(636, 0), [636, 4.35, -6.4], [622, 4.35, 6.4], 1.0);
    tub(649, 0, 6.8); tub(622, -2.6, 0); bench(649, 1.65, 0); bench(649, -1.65, PI); bench(615, 6.6, PI); bench(610.6, -10, -PI / 2); lifeRing(D(618, -7.4), 618, -7.4, 0); bin(D(638, 2), 638.6, 7.2); telescope(D(599, -12), 599, -12, -PI / 2);
    S.push({ act: 'fish', x: 598.6, z: -20, yaw: -PI / 2 }, { act: 'fish', x: 604, z: -25.4, yaw: PI }, { act: 'talk', x: 626, z: 0.6, yaw: 1.2 }, { act: 'listen', x: 627.3, z: 1.1, yaw: 1.2 + PI }, { act: 'phone', x: 643, z: -1.6, yaw: 0.6 }, { act: 'lean', x: 617, z: -7.2, yaw: 0 });
  } else {
    const [r, t] = Q.rects, z0 = r.z0, z1 = r.z1, zc = (z0 + z1) / 2, cap = (t.x0 + t.x1) / 2;
    for (let x = 148; x < r.x1 - 4; x += 15) lampPost(city, D(x, z0 + 0.7), x, z0 + 0.7, 3.8); for (const z of [t.z0 + 1, t.z1 - 1]) lampPost(city, D(cap, z), cap, z, 3.8);
    for (let x = 148; x < r.x1 - 19; x += 15) festoon(D(x + 7, z0 + 0.7), [x, 4.0, z0 + 0.7], [x + 15, 4.0, z0 + 0.7], 0.8);
    bench(158, z0 + 1.0, 0); bench(171, z0 + 1.0, 0); bench(t.x0 + 1.0, t.z1 - 6, PI / 2); lifeRing(D(143, z0 + 0.8), 143, z0 + 0.8, 0); bin(D(170, z1), 171, z1 - 0.8);
    S.push({ act: 'fish', x: cap, z: t.z0 + 0.55, yaw: PI }, { act: 'fish', x: cap + 1, z: t.z1 - 0.55, yaw: 0 }, { act: 'talk', x: 185, z: zc - 1, yaw: 1.6 }, { act: 'listen', x: 186.4, z: zc - 1.05, yaw: 1.6 + PI });
  }
}
