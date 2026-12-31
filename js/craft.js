// Bikes, boats and the tank, built with the same tools as the cars (cars.js): smooth lofted shells, round tubes,
// real wheels. A bike comes in two pieces, the frame and everything that turns with the bars, plus its wheels, and
// says where its grips and foot pegs are so the rider actually holds on (seating.js).
import * as THREE from './three.js';
import { GeoBuilder, F, KIT } from './models.js';
import { patch, mirror, lathe, rbox, bar, pipe, text, T, RX, RY, RZ, clamp } from './cars.js';

const M = F.METAL, P = F.PAINT, E = F.EMIT, RUB = F.RUBBER;
const BLACK = 0x121214, TRIM = 0x1c1c20, CHROME = 0xd6d8dc, STEEL = 0x8d9198, ALU = 0xb9bdc4, HEAD = 0xfff4d6, TAIL = 0xe0141a, AMBER = 0xff8a00, GLASS = 0x1b2633;
const mid = (a, b, t) => a + (b - a) * t;

// a shell through cross-sections, back to front: [z, half width, bottom, top, x offset]. e: 1 = oval, 0.4 = a box with
// soft corners. col is a colour or (z, y, x) => [colour, flag]
export function loft(b, secs, col, flag = P, e = 0.7, n = 16, caps = true) {
  const pw = (v) => Math.sign(v) * Math.pow(Math.abs(v), e);
  const R = secs.map(([z, w, y0, y1, xo = 0]) => Array.from({ length: n + 1 }, (_, k) => { const a = (k / n) * Math.PI * 2; return [xo + w * pw(Math.cos(a)), (y0 + y1) / 2 + ((y1 - y0) / 2) * pw(Math.sin(a)), z]; }));
  const at = typeof col === 'function' ? col : () => [col, flag];
  patch(R, (i, j) => { const a = R[i][j], c = R[i + 1][j + 1], k = at((a[2] + c[2]) / 2, (a[1] + c[1]) / 2, (a[0] + c[0]) / 2); return k && [b, k[0], k[1]]; }, false, true);
  if (caps) for (const [r, s] of [[R[0], -1], [R[R.length - 1], 1]]) {
    const c = [secs[s < 0 ? 0 : secs.length - 1][4] || 0, (r[n / 4 | 0][1] + r[(3 * n) / 4 | 0][1]) / 2, r[0][2]], k = at(c[2], c[1], c[0]); if (!k) continue;
    for (let j = 0; j < n; j++) if (s > 0) b.tri(c, r[j], r[j + 1], k[0], k[1]); else b.tri(c, r[j + 1], r[j], k[0], k[1]);
  }
}
// how far out the side of a lofted shell is at a height (for windows and stripes that lie on it)
export function loftX(secs, e, z, y) {
  let i = 0; while (i < secs.length - 2 && z > secs[i + 1][0]) i++;
  const a = secs[i], c = secs[i + 1], t = clamp((z - a[0]) / (c[0] - a[0]), 0, 1), w = mid(a[1], c[1], t), y0 = mid(a[2], c[2], t), y1 = mid(a[3], c[3], t);
  const s = clamp(Math.abs(y - (y0 + y1) / 2) / ((y1 - y0) / 2), 0, 0.999), sn = Math.pow(s, 1 / e); return w * Math.pow(Math.sqrt(1 - sn * sn), e);
}
// a patch lying on the side of a shell, z0..z1 and y0..y1, both sides
export function onSide(b, secs, e, z0, z1, y0, y1, col, flag = 255, out = 0.012, slant = 0) {
  const ny = Math.max(1, Math.round((y1 - y0) / 0.2)), cut = secs.map((s) => s[0]).filter((z) => z > z0 + 0.02 && z < z1 - 0.02), Z = [z0, ...cut, z1];
  for (let i = 0; i < Z.length - 1; i++) for (let j = 0; j < ny; j++) {
    const p = (z, k) => { const y = mid(y0, y1, k / ny), zz = z + slant * (k / ny); return [loftX(secs, e, zz, y) + out, y, zz]; }, q = [p(Z[i], j), p(Z[i], j + 1), p(Z[i + 1], j + 1), p(Z[i + 1], j)];
    b.quad(q[0], q[1], q[2], q[3], col, flag); const m = q.map((v) => [-v[0], v[1], v[2]]); b.quad(m[3], m[2], m[1], m[0], col, flag);
  }
}
// a mudguard: an arc round an axle at height y, from angle a0 to a1 (0 = straight up, + = towards the front)
function guard(b, z, y, R, w, a0, a1, col, flag = P, n = 10, drop = 0.03) {
  const prof = [[-w, -drop], [-w * 0.92, -0.004], [-w * 0.4, 0.012], [0, 0.015], [w * 0.4, 0.012], [w * 0.92, -0.004], [w, -drop]], G = [];
  for (let i = 0; i <= n; i++) { const a = mid(a0, a1, i / n), k = i === 0 || i === n ? 0.7 : 1; G.push(prof.map(([x, d]) => [x * k, y + Math.cos(a) * (R + d), z + Math.sin(a) * (R + d)])); }
  patch(G, () => [b, col, flag], false); patch(G, () => [b, BLACK, 255], true);
}

// ---------------------------------------------------------------- wheels
const WH = {};
function wheel(o) {
  const k = [o.r, o.w, o.rr || 0.72, o.style, o.rim, o.disc || 0, o.knob ? 1 : 0, o.ww ? 1 : 0].join('|'); if (WH[k]) return WH[k];
  const b = new GeoBuilder(), hw = o.w / 2, r = o.r, rr = r * (o.rr || 0.72), at = (t) => mid(rr, r, t), n = 28, rim = o.rim || ALU;
  lathe(b, [[-hw * 0.55, rr], [-hw * 0.92, at(0.3)], [-hw, at(0.58)], [-hw * 0.78, at(0.86)], [-hw * 0.4, at(0.97)], [0, r], [hw * 0.4, at(0.97)], [hw * 0.78, at(0.86)], [hw, at(0.58)], [hw * 0.92, at(0.3)], [hw * 0.55, rr]], n, (i) => (o.ww && (i === 1 || i === 8) ? [0xe9e6dc, 255] : [i > 3 && i < 6 ? 0x242428 : 0x1a1a1d, RUB]));
  lathe(b, [[hw * 0.55, rr], [hw * 0.62, rr - 0.012], [hw * 0.4, rr - 0.024], [-hw * 0.4, rr - 0.024], [-hw * 0.62, rr - 0.012], [-hw * 0.55, rr]], n, () => [rim, M]);
  if (o.knob) for (let k2 = 0; k2 < 22; k2++) { b.push(RX((k2 / 22) * Math.PI * 2)); for (const x of k2 % 2 ? [-hw * 0.62, hw * 0.62] : [0]) b.boxMM(x - hw * 0.2, r - 0.012, -0.016, x + hw * 0.2, r + 0.008, 0.016, 0x1a1a1d, RUB); b.pop(); }
  const hub = o.style === 'wire' ? 0.045 : 0.05, hx = Math.max(0.05, hw * 0.9);
  lathe(b, [[-hx, 0.001], [-hx, hub * 0.6], [-hx * 0.7, hub], [hx * 0.7, hub], [hx, hub * 0.6], [hx, 0.001]], 12, () => [o.style === 'wire' ? CHROME : rim, M]);
  if (o.style === 'wire') for (let k2 = 0; k2 < 24; k2++) { const a = (k2 / 24) * Math.PI * 2, d = k2 & 1 ? 0.5 : -0.5, s = k2 & 2 ? 1 : -1; bar(b, [s * hx * 0.75, hub * 0.8 * Math.cos(a), hub * 0.8 * Math.sin(a)], [s * 0.004, (rr - 0.02) * Math.cos(a + d), (rr - 0.02) * Math.sin(a + d)], 0.0045, CHROME, M); }
  else if (o.style === 'disc') { for (const s of [1, -1]) { lathe(b, s > 0 ? [[hw * 0.4, rr - 0.02], [hw * 0.62, rr * 0.6], [hw * 0.7, hub]] : [[-hw * 0.7, hub], [-hw * 0.62, rr * 0.6], [-hw * 0.4, rr - 0.02]], 20, () => [rim, M]); for (let i = 0; i < 8; i++) { b.push(RX((i / 8) * Math.PI * 2)); b.boxMM(s > 0 ? hw * 0.5 : -hw * 0.68, rr * 0.55, -0.014, s > 0 ? hw * 0.68 : -hw * 0.5, rr * 0.8, 0.014, 0x202024, 255); b.pop(); } } }
  else { const c = o.style === 'five' ? 5 : 6; for (let i = 0; i < c; i++) { const a = (i / c) * Math.PI * 2; for (const d of o.style === 'five' ? [0.16, -0.16] : [0]) { b.push(RX(a + d)); const w1 = o.style === 'five' ? 0.011 : 0.018, w0 = w1 * 1.5; b.hexa([[-0.014, hub * 0.8, -w0], [0.014, hub * 0.8, -w0], [0.014, hub * 0.8, w0], [-0.014, hub * 0.8, w0], [-0.012, rr - 0.018, -w1], [0.012, rr - 0.018, -w1], [0.012, rr - 0.018, w1], [-0.012, rr - 0.018, w1]], rim, M); b.pop(); } } }
  if (o.disc) for (const s of o.disc < 0 ? [-1] : [1, -1]) { // brake rotors
    const R = Math.abs(o.disc), x = s * (hx * 0.72 + 0.008), L = [[x + s * 0.003, R], [x + s * 0.003, R * 0.66]];
    lathe(b, s > 0 ? L : L.slice().reverse(), 24, () => [0xa9adb3, M]); lathe(b, s > 0 ? L.slice().reverse().map(([q, t]) => [q - 0.006, t]) : L.map(([q, t]) => [q + 0.006, t]), 24, () => [0x7d8188, M]);
    for (let i = 0; i < 5; i++) { b.push(RX((i / 5) * Math.PI * 2)); b.boxMM(x - 0.003, hub * 0.8, -0.008, x + 0.003, R * 0.7, 0.008, TRIM, M); b.pop(); }
  }
  return (WH[k] = { key: 'bw:' + k, geo: b.build() });
}

// ---------------------------------------------------------------- bike parts
function forks(f, o) { // legs from the axle up to the yokes, brake calipers, yokes
  const { r, fz, hy, hz, x = 0.1, up = 0x2b2b30, low = ALU, t = 0.021, usd = false } = o, at = (k) => [mid(r, hy, k), mid(fz, hz, k)];
  for (const s of [1, -1]) {
    const [ym, zm] = at(0.45), [y1, z1] = at(1.04), [y0, z0] = at(-0.03);
    pipe(f, [[s * x, y0, z0], [s * x, ym, zm]], usd ? t * 0.8 : t * 1.25, 10, usd ? CHROME : low, M); pipe(f, [[s * x, ym, zm], [s * x, y1, z1]], usd ? t * 1.25 : t * 0.85, 10, usd ? up : CHROME, M);
    if (o.cal) rbox(f, s * (x + 0.012) - 0.022, r - 0.02 + o.cal * 0.45, fz - o.cal * 0.95 - 0.02, s * (x + 0.012) + 0.022, r + 0.09 + o.cal * 0.45, fz - o.cal * 0.95 + 0.04, 0.01, o.calCol || 0xc9a03a, M);
  }
  f.cyl(-x - 0.02, r, fz, 0.014, x * 2 + 0.04, 8, STEEL, M, 'x');
  for (const k of [0.99, 0.8]) { const [y, z] = at(k); f.push(T(0, y, z).multiply(RX(-Math.atan2(fz - hz, hy - r)))); rbox(f, -x - 0.035, -0.016, -0.03, x + 0.035, 0.016, 0.05, 0.012, 0x26262a, M); f.pop(); }
}
function bars(f, pts, o = {}) { // pts: right half of the bar from the middle out; grips on the last stretch
  const col = o.col || 0x1b1b1e, n = pts.length, all = [...pts.slice().reverse().filter((p) => p[0] > 0.001).map((p) => [-p[0], p[1], p[2]]), ...pts]; if (!o.clip) pipe(f, all, o.t || 0.012, 8, col, M);
  const a = pts[n - 2], e = pts[n - 1], g = [mid(a[0], e[0], 0.35), mid(a[1], e[1], 0.35), mid(a[2], e[2], 0.35)];
  for (const s of [1, -1]) {
    const m = (p, dx = 0, dy = 0, dz = 0) => [s * (p[0] + dx), p[1] + dy, p[2] + dz];
    if (o.clip) pipe(f, [m(a), m(e)], 0.012, 8, col, M);
    pipe(f, [m(g), m(e, 0.008)], 0.018, 10, o.grip || 0x141416, RUB); f.cyl(s > 0 ? e[0] + 0.006 : -e[0] - 0.022, e[1], e[2], 0.016, 0.016, 10, o.end || STEEL, M, 'x');
    if (o.lever !== false) { rbox(f, s * (g[0] - 0.02) - 0.022, g[1] - 0.02, g[2] - 0.022, s * (g[0] - 0.02) + 0.022, g[1] + 0.025, g[2] + 0.03, 0.008, 0x1b1b1e); pipe(f, [m(g, -0.02, 0, 0.03), m(g, 0.03, -0.004, 0.06), m(e, -0.01, -0.012, 0.055)], 0.005, 6, ALU, M); }
    if (o.mirror) { const q = m(g, 0.0, 0.02, 0.02), h = [s * (g[0] + (o.mx || 0.07)), g[1] + o.mirror, g[2] + 0.04]; pipe(f, [q, [mid(q[0], h[0], 0.5), mid(q[1], h[1], 0.65), h[2]], h], 0.005, 6, o.mcol || BLACK, M); f.push(T(...h).multiply(RY(s * 0.12))); f.cyl(0, 0, -0.012, o.mr || 0.052, 0.022, 14, o.mcol || BLACK, M, 'z'); f.quad([0.045, -0.032, -0.0135], [-0.045, -0.032, -0.0135], [-0.045, 0.032, -0.0135], [0.045, 0.032, -0.0135], 0x9fb4c4, M); f.pop(); }
  }
  return [mid(g[0], e[0], 0.55), mid(g[1], e[1], 0.55), mid(g[2], e[2], 0.55)];
}
function lamp(b, x, y, z, r, shell = CHROME, flag = M, deep = 0.12) { // a round headlight facing forward
  b.push(T(x, y, z)); const P0 = [[0.001, -deep], [r * 0.55, -deep * 0.92], [r * 0.88, -deep * 0.55], [r, -deep * 0.1], [r * 1.05, 0], [r * 1.02, 0.012], [r * 0.9, 0.014]];
  const G = P0.map(([q, zz]) => Array.from({ length: 19 }, (_, k) => { const a = (k / 18) * Math.PI * 2; return [q * Math.cos(a), q * Math.sin(a), zz]; }));
  patch(G, (i) => [b, i > 3 ? CHROME : shell, i > 3 ? M : flag], false, true);
  for (let k = 0; k < 18; k++) { const a = (k / 18) * Math.PI * 2, c = ((k + 1) / 18) * Math.PI * 2; b.tri([0, 0, 0.02], [r * 0.9 * Math.cos(a), r * 0.9 * Math.sin(a), 0.012], [r * 0.9 * Math.cos(c), r * 0.9 * Math.sin(c), 0.012], HEAD, E); }
  b.pop();
}
function engine(b, o) { // a crankcase with finned cylinders leaning forward, clutch and generator covers, a radiator
  const { y, z, w = 0.17, col = 0x33343a, n = 1, lean = 0.35, h = 0.24 } = o;
  rbox(b, -w, y - 0.13, z - 0.24, w, y + 0.07, z + 0.16, 0.045, col, M); rbox(b, -w * 0.86, y - 0.17, z - 0.12, w * 0.86, y - 0.11, z + 0.13, 0.03, 0x232327, M);
  for (const s of [1, -1]) { b.cyl(s > 0 ? w - 0.01 : -w - 0.022, y - 0.025, z - 0.07, 0.085, 0.032, 18, s > 0 ? ALU : 0x4a4c52, M, 'x'); b.cyl(s > 0 ? w - 0.01 : -w - 0.018, y - 0.02, z + 0.09, 0.055, 0.028, 16, s > 0 ? 0x4a4c52 : ALU, M, 'x'); }
  for (let i = 0; i < n; i++) {
    const a = n === 1 ? lean : i ? -0.38 : 0.42, zz = n === 1 ? z + 0.07 : z + (i ? -0.07 : 0.05), cw = n === 1 ? w * 0.84 : 0.075;
    b.push(T(0, y + 0.04, zz).multiply(RX(a)));
    for (let k = 0; k < 6; k++) { const yy = k * (h * 0.62) / 6; rbox(b, -cw, yy, -0.085, cw, yy + h * 0.055, 0.085, 0.012, k % 2 ? 0x55585f : 0x6a6d75, M); b.boxMM(-cw * 0.86, yy, -0.07, cw * 0.86, yy + h * 0.11, 0.07, 0x25262a, M); }
    rbox(b, -cw * 1.04, h * 0.63, -0.09, cw * 1.04, h, 0.09, 0.03, o.head || col, M); b.pop();
  }
}
function exhaust(b, pts, r, end, col = CHROME, can = 0x3a3b40) { // header pipe, then a silencer from the last point to `end`
  pipe(b, pts, r, 10, col, M); const a = pts[pts.length - 1], d = [end[0] - a[0], end[1] - a[1], end[2] - a[2]], q = (t) => [a[0] + d[0] * t, a[1] + d[1] * t, a[2] + d[2] * t];
  pipe(b, [a, q(0.08)], r * 1.25, 12, STEEL, M); pipe(b, [q(0.08), q(0.2), q(0.94)], r * 1.95, 14, can, M); pipe(b, [q(0.94), q(1)], r * 1.75, 12, CHROME, M);
  b.push(new THREE.Matrix4().lookAt(new THREE.Vector3(...end), new THREE.Vector3(...a), new THREE.Vector3(0, 1, 0)).setPosition(...end)); b.cyl(0, 0, -0.002, r * 1.3, 0.006, 12, 0x08080a, 255, 'z'); b.pop();
}
function chain(b, z0, y0, r0, z1, y1, r1, x) { for (const s of [1, -1]) bar(b, [x, y0 + s * r0, z0], [x, y1 + s * r1, z1], 0.014, 0x55524a, M); b.cyl(x - 0.008, y0, z0, r0 + 0.008, 0.016, 20, 0x8f8a7c, M, 'x'); b.cyl(x - 0.008, y1, z1, r1 + 0.006, 0.016, 12, 0x6f6c62, M, 'x'); }
function arm(b, r, rz, z, y, x = 0.1, t = 0.034, col = 0x2a2a2e) { for (const s of [1, -1]) { bar(b, [s * x, r, rz - 0.03], [s * x, y, z], t, col, M); } b.cyl(-x - 0.03, r, rz, 0.016, x * 2 + 0.06, 8, STEEL, M, 'x'); b.boxMM(-x, y - 0.03, z - 0.06, x, y + 0.03, z, col, M, { bottom: true }); }
function coil(b, a, c, r, col = 0xc01822) { pipe(b, [a, c], r * 0.4, 8, CHROME, M); for (let k = 0; k < 7; k++) { const t = 0.16 + k * 0.11, t2 = t + 0.05; pipe(b, [[mid(a[0], c[0], t), mid(a[1], c[1], t), mid(a[2], c[2], t)], [mid(a[0], c[0], t2), mid(a[1], c[1], t2), mid(a[2], c[2], t2)]], r, 10, col, 255); } }
function pegs(b, x, y, z, w = 0.12) { for (const s of [1, -1]) { b.cyl(s > 0 ? x : -x - w, y, z, 0.013, w, 8, 0x2a2a2d, RUB, 'x'); bar(b, [s * x, y, z], [s * (x - 0.05), y + 0.09, z + 0.03], 0.018, STEEL, M); } }
function plate(b, y, z, tx = 'MT 85') { b.push(T(0, y, z).multiply(RX(0.25)).multiply(RY(Math.PI))); rbox(b, -0.09, -0.055, -0.004, 0.09, 0.055, 0.004, 0.003, 0xf0ede2); text(b, tx, 0, -0.024, 0.0055, 0.01, 0x1d2a5a); b.pop(); }
const blink = (b, x, y, z, stalk = 0.05) => { for (const s of [1, -1]) { bar(b, [s * (x - stalk), y, z], [s * x, y, z], 0.008, BLACK); rbox(b, s * x - 0.022, y - 0.014, z - 0.012, s * x + 0.022, y + 0.014, z + 0.012, 0.006, AMBER, E); } };

// ================================================================ the bikes
// every one returns { wb, r, wheels: [front, rear] options, seatY/Z (hips), peg, head: [y, z] of the steering head }
const BIKES = {
  bmx(b, f) {
    const r = 0.27, fz = 0.47, rz = -0.47, C = 0xffffff, bb = [0, 0.3, -0.08], st = [0, 0.62, -0.2], hd = [0, 0.66, 0.24], hb = [0, 0.56, 0.27];
    pipe(b, [st, hd], 0.018, 10, C, P); pipe(b, [bb, hb], 0.021, 10, C, P); pipe(b, [bb, st, [0, 0.7, -0.225]], 0.016, 10, C, P); pipe(b, [hb, [0, 0.72, 0.223]], 0.026, 12, C, P);
    for (const s of [1, -1]) { pipe(b, [[s * 0.02, 0.31, -0.12], [s * 0.055, r, rz]], 0.011, 8, C, P); pipe(b, [[s * 0.016, 0.6, -0.21], [s * 0.055, r, rz]], 0.0095, 8, C, P); b.cyl(s > 0 ? 0.055 : -0.115, r, rz, 0.02, 0.06, 10, STEEL, M, 'x'); }
    pipe(b, [[0, 0.66, -0.21], [0, 0.8, -0.25]], 0.012, 8, CHROME, M); loft(b, [[-0.36, 0.055, 0.8, 0.845], [-0.29, 0.072, 0.795, 0.84], [-0.2, 0.04, 0.8, 0.835], [-0.09, 0.02, 0.805, 0.83]], BLACK, RUB, 0.8, 12);
    chain(b, rz, r, 0.035, bb[2], bb[1], 0.075, -0.048); b.cyl(-0.06, bb[1], bb[2], 0.028, 0.12, 12, STEEL, M, 'x');
    for (const s of [1, -1]) pipe(f, [[s * 0.056, r - 0.01, fz], [s * 0.056, 0.45, 0.4], [s * 0.045, 0.56, 0.33], [0, 0.575, 0.265]], 0.013, 10, C, P); pipe(f, [[0, 0.56, 0.27], [0, 0.8, 0.2]], 0.014, 8, CHROME, M); rbox(f, -0.03, 0.77, 0.18, 0.03, 0.82, 0.27, 0.01, 0x1c1c1f, M);
    const grip = bars(f, [[0, 0.8, 0.255], [0.07, 0.8, 0.255], [0.19, 1.0, 0.23], [0.34, 1.03, 0.19]], { col: CHROME, t: 0.011, lever: false, grip: 0xff2fa0 }); pipe(f, [[-0.155, 0.945, 0.24], [0.155, 0.945, 0.24]], 0.008, 8, CHROME, M); rbox(f, -0.09, 0.925, 0.228, 0.09, 0.975, 0.262, 0.012, 0xffffff, P);
    const w = { r, w: 0.052, rr: 0.86, style: 'wire', rim: 0x26262a }; return { wb: 0.94, r, wheels: [w, w], seatY: 0.88, seatZ: -0.22, head: [0.72, 0.223, 0.32], grip, peg: null, crank: [0.3, -0.08, 0.165, 0.42], lean: 0.38 };
  },
  scooter(b, f) {
    const r = 0.23, fz = 0.62, rz = -0.6, C = 0xffffff, CR = 0xf1ead8;
    loft(b, [[-0.93, 0.07, 0.6, 0.66], [-0.86, 0.14, 0.5, 0.71], [-0.68, 0.185, 0.36, 0.755], [-0.48, 0.195, 0.3, 0.765], [-0.3, 0.18, 0.27, 0.755], [-0.22, 0.165, 0.26, 0.72]], (z, y) => (y > 0.52 && y < 0.545 ? [CHROME, M] : [C, P]), P, 0.72, 20);
    loft(b, [[-0.24, 0.16, 0.24, 0.31], [-0.1, 0.19, 0.235, 0.3], [0.2, 0.19, 0.235, 0.3], [0.36, 0.16, 0.24, 0.33]], C, P, 0.45, 14); for (const x of [-0.11, -0.04, 0.04, 0.11]) rbox(b, x - 0.016, 0.296, -0.18, x + 0.016, 0.31, 0.24, 0.005, 0x1d1d20, RUB);
    // the leg shield, cream inside, with a glove box and the horn cover on its nose
    const L = [[0.27, 0.13, 0.29], [0.4, 0.2, 0.36], [0.56, 0.225, 0.41], [0.74, 0.215, 0.445], [0.88, 0.16, 0.465], [0.97, 0.07, 0.47]], G = L.map(([y, w, z]) => Array.from({ length: 9 }, (_, k) => { const t = k / 4 - 1; return [w * t, y, z - 0.055 * t * t + 0.02]; })); patch(G, () => [b, C, P], true); patch(G.map((q) => q.map((p) => [p[0], p[1], p[2] - 0.014])), () => [b, CR, 255], false);
    for (const [k0] of [[0], [8]]) pipe(b, G.map((q) => q[k0]), 0.008, 6, CHROME, M); rbox(b, -0.13, 0.52, 0.31, 0.13, 0.74, 0.42, 0.03, CR); loft(b, [[0.42, 0.03, 0.34, 0.9], [0.485, 0.05, 0.42, 0.86], [0.515, 0.03, 0.5, 0.78]], C, P, 0.9, 12);
    loft(b, [[-0.8, 0.1, 0.755, 0.8], [-0.72, 0.145, 0.75, 0.835], [-0.45, 0.15, 0.75, 0.825], [-0.2, 0.125, 0.745, 0.835], [-0.14, 0.08, 0.745, 0.79]], 0x2a1d18, 255, 0.6, 14); pipe(b, [[0.12, 0.76, -0.84], [0.13, 0.84, -0.92], [-0.13, 0.84, -0.92], [-0.12, 0.76, -0.84]], 0.009, 8, CHROME, M);
    rbox(b, -0.055, 0.57, -0.945, 0.055, 0.63, -0.905, 0.015, TAIL, E); plate(b, 0.46, -0.9); blink(b, 0.17, 0.58, -0.87, 0.04); exhaust(b, [[-0.06, 0.24, -0.3], [-0.16, 0.2, -0.45]], 0.018, [-0.17, 0.25, -0.88]); arm(b, r, rz, -0.35, 0.27, 0.075, 0.04);
    pipe(f, [[0.0, 0.3, 0.55], [0, 1.0, 0.36]], 0.03, 12, C, P); for (const s of [1, -1]) pipe(f, [[s * 0.07, r, fz], [s * 0.07, 0.42, 0.55], [0, 0.48, 0.5]], 0.014, 8, ALU, M); guard(f, fz, r, 0.255, 0.075, -1.2, 1.15, C, P, 12, 0.06);
    loft(f, [[0.26, 0.09, 0.93, 1.0], [0.32, 0.17, 0.925, 1.03], [0.42, 0.13, 0.92, 1.06], [0.49, 0.085, 0.93, 1.06]], C, P, 0.8, 16); lamp(f, 0, 0.995, 0.5, 0.068, C, P, 0.05); f.cyl(0, 1.045, 0.36, 0.045, 0.012, 16, 0xf4f1e6); f.cyl(0, 1.044, 0.36, 0.052, 0.01, 16, CHROME, M);
    const grip = bars(f, [[0.1, 0.99, 0.33], [0.2, 1.0, 0.3], [0.33, 1.0, 0.21]], { clip: true, mirror: 0.22, mcol: CHROME, mr: 0.055 }); blink(f, 0.17, 0.95, 0.39, 0.02);
    const w = { r, w: 0.095, rr: 0.6, style: 'disc', rim: 0xd8d4c8, ww: 1 }; return { wb: 1.22, r, wheels: [w, w], seatY: 0.9, seatZ: -0.3, head: [1.0, 0.36, 0.26], grip, peg: [0.11, 0.345, 0.16], lean: 0.12 };
  },
  dirt(b, f) {
    const r = 0.345, fz = 0.74, rz = -0.7, C = 0xffffff, hy = 1.06, hz = 0.44;
    pipe(b, [[0, 0.98, 0.42], [0, 0.86, 0.18], [0, 0.78, -0.12], [0, 0.46, -0.22]], 0.03, 10, 0x2b2c31, M); for (const s of [1, -1]) { pipe(b, [[0, 0.88, 0.4], [s * 0.085, 0.5, 0.26], [s * 0.09, 0.32, 0.14], [s * 0.09, 0.32, -0.16], [s * 0.07, 0.46, -0.24]], 0.016, 8, 0x2b2c31, M); pipe(b, [[s * 0.05, 0.78, -0.1], [s * 0.07, 0.86, -0.58]], 0.014, 8, 0x2b2c31, M); pipe(b, [[s * 0.06, 0.52, -0.2], [s * 0.07, 0.83, -0.5]], 0.012, 8, 0x2b2c31, M); }
    engine(b, { y: 0.47, z: 0.0, w: 0.13, h: 0.26, lean: 0.12, col: 0x3a3b41 }); arm(b, r, rz, -0.2, 0.47, 0.085, 0.04, ALU); coil(b, [0, 0.5, -0.28], [0, 0.78, -0.2], 0.034, 0xf2c230); chain(b, rz, r, 0.095, -0.18, 0.46, 0.035, 0.07);
    // tank and radiator shrouds, the long flat seat, side panels, the high tail
    loft(b, [[-0.02, 0.09, 0.8, 0.95], [0.1, 0.13, 0.76, 1.0], [0.26, 0.135, 0.74, 1.03], [0.38, 0.09, 0.82, 1.0]], C, P, 0.75, 16);
    for (const s of [1, -1]) { const q = [[s * 0.13, 0.97, 0.12], [s * 0.15, 0.98, 0.34], [s * 0.185, 0.78, 0.44], [s * 0.17, 0.56, 0.3], [s * 0.14, 0.66, 0.12]], c = [s * 0.17, 0.8, 0.27]; for (let k = 0; k < 5; k++) { const a = q[k], d = q[(k + 1) % 5]; if (s > 0) { b.tri(c, d, a, C, P); b.tri(c, a, d, BLACK); } else { b.tri(c, a, d, C, P); b.tri(c, d, a, BLACK); } } const p = [[s * 0.1, 0.84, -0.1], [s * 0.115, 0.84, -0.52], [s * 0.12, 0.62, -0.4], [s * 0.125, 0.58, -0.16]]; if (s > 0) b.quad(p[3], p[2], p[1], p[0], C, P); else b.quad(p[0], p[1], p[2], p[3], C, P); if (s < 0) b.quad(p[3], p[2], p[1], p[0], BLACK); else b.quad(p[0], p[1], p[2], p[3], BLACK); rbox(b, s * 0.12 - 0.035, 0.6, 0.26, s * 0.12 + 0.035, 0.84, 0.31, 0.008, 0x1d1e22, M); }
    loft(b, [[-0.66, 0.075, 0.88, 0.94], [-0.5, 0.095, 0.86, 0.96], [-0.2, 0.085, 0.84, 0.955], [0.08, 0.075, 0.86, 0.985], [0.2, 0.06, 0.94, 1.02]], 0x18181b, RUB, 0.55, 14);
    loft(b, [[-1.02, 0.05, 0.955, 0.975], [-0.85, 0.095, 0.9, 0.94], [-0.6, 0.1, 0.85, 0.9], [-0.42, 0.09, 0.82, 0.87]], C, P, 0.6, 12); rbox(b, -0.035, 0.9, -0.97, 0.035, 0.94, -0.95, 0.008, TAIL, E); plate(b, 0.82, -0.88); blink(b, 0.13, 0.88, -0.84);
    exhaust(b, [[0.05, 0.64, 0.14], [0.09, 0.6, 0.24], [0.15, 0.5, 0.18], [0.155, 0.56, -0.1], [0.13, 0.68, -0.28]], 0.02, [0.13, 0.86, -0.78], 0x9c8f7c, ALU); pegs(b, 0.1, 0.35, -0.14, 0.1); rbox(b, -0.09, 0.27, -0.1, 0.09, 0.3, 0.2, 0.01, 0x2a2a2e, M);
    forks(f, { r, fz, hy, hz, x: 0.105, usd: true, up: 0xd0a13a, t: 0.023, cal: 0 }); for (const s of [1, -1]) rbox(f, s * 0.13 - 0.012, 0.3, 0.68, s * 0.13 + 0.012, 0.56, 0.76, 0.01, C, P);
    loft(f, [[0.42, 0.05, 0.83, 0.86], [0.56, 0.085, 0.795, 0.83], [0.8, 0.09, 0.79, 0.82], [1.1, 0.04, 0.755, 0.775]], C, P, 0.6, 12); { const q = [[-0.11, 0.84, 0.6], [0.11, 0.84, 0.6], [0.1, 1.1, 0.48], [-0.1, 1.1, 0.48]]; f.quad(q[0], q[1], q[2], q[3], C, P); f.quad(q[3], q[2], q[1], q[0], BLACK); f.push(T(0, 0.93, 0.565).multiply(RX(-0.43))); rbox(f, -0.07, -0.05, -0.01, 0.07, 0.05, 0.012, 0.012, HEAD, E); f.pop(); }
    const grip = bars(f, [[0, 1.13, 0.42], [0.08, 1.13, 0.42], [0.18, 1.2, 0.38], [0.38, 1.2, 0.28]], { col: 0x2a2a2e, t: 0.013, end: C }); pipe(f, [[-0.13, 1.17, 0.4], [0.13, 1.17, 0.4]], 0.009, 8, 0x2a2a2e, M); rbox(f, -0.08, 1.14, 0.37, 0.08, 1.2, 0.42, 0.018, 0xffffff, P);
    for (const s of [1, -1]) { const q = [[0.25, 1.15, 0.45], [0.41, 1.14, 0.38], [0.41, 1.25, 0.37], [0.25, 1.26, 0.44]].map((p) => [s * p[0], p[1], p[2]]); if (s > 0) f.quad(q[1], q[0], q[3], q[2], C, P); else f.quad(q[0], q[1], q[2], q[3], C, P); if (s > 0) f.quad(q[0], q[1], q[2], q[3], BLACK); else f.quad(q[1], q[0], q[3], q[2], BLACK); }
    return { wb: 1.44, r, wheels: [{ r: 0.35, w: 0.085, rr: 0.78, style: 'wire', rim: 0x26262a, knob: 1, disc: -0.13 }, { r, w: 0.12, rr: 0.7, style: 'wire', rim: 0x26262a, knob: 1, disc: -0.11 }], seatY: 1.02, seatZ: -0.24, head: [hy, hz, 0.4], grip, peg: [0.16, 0.38, -0.12], lean: 0.28 };
  },
  naked(b, f, cop) {
    const r = 0.315, fz = 0.71, rz = -0.7, C = 0xffffff, hy = 0.93, hz = 0.42, GOLD = 0xc99a35;
    for (const s of [1, -1]) { pipe(b, [[s * 0.03, 0.87, 0.4], [s * 0.12, 0.72, 0.16], [s * 0.125, 0.62, -0.16], [s * 0.1, 0.42, -0.24]], 0.02, 10, cop ? 0x22242a : 0xd62828, cop ? M : 255); pipe(b, [[s * 0.03, 0.8, 0.4], [s * 0.12, 0.55, 0.2]], 0.015, 8, cop ? 0x22242a : 0xd62828, cop ? M : 255); pipe(b, [[s * 0.1, 0.66, -0.14], [s * 0.08, 0.82, -0.62]], 0.014, 8, 0x26262a, M); }
    engine(b, { y: 0.44, z: 0.04, w: 0.165, h: 0.25, lean: 0.5, col: 0x3b3c43 }); rbox(b, -0.13, 0.46, 0.29, 0.13, 0.72, 0.325, 0.01, 0x1d1e22, M); arm(b, r, rz, -0.22, 0.44, 0.1, 0.042, ALU); coil(b, [0, 0.46, -0.3], [0, 0.7, -0.2], 0.036, 0xf2c230); chain(b, rz, r, 0.095, -0.2, 0.43, 0.036, 0.085);
    loft(b, [[-0.12, 0.1, 0.72, 0.84], [-0.02, 0.15, 0.7, 0.93], [0.14, 0.185, 0.71, 1.0], [0.28, 0.17, 0.74, 1.0], [0.37, 0.09, 0.8, 0.94]], C, P, 0.72, 20); b.cyl(0, 0.995, 0.14, 0.036, 0.012, 14, STEEL, M);
    if (!cop) onSide(b, [[-0.12, 0.1, 0.72, 0.84], [-0.02, 0.15, 0.7, 0.93], [0.14, 0.185, 0.71, 1.0], [0.28, 0.17, 0.74, 1.0], [0.37, 0.09, 0.8, 0.94]], 0.72, -0.04, 0.3, 0.84, 0.862, 0xf4f2ec, 255, 0.004);
    loft(b, [[-0.62, 0.09, 0.87, 0.93], [-0.42, 0.12, 0.82, 0.885], [-0.2, 0.13, 0.78, 0.855], [-0.06, 0.1, 0.78, 0.89]], 0x161619, RUB, 0.6, 14); loft(b, [[-0.86, 0.03, 0.89, 0.93], [-0.74, 0.075, 0.84, 0.935], [-0.55, 0.11, 0.78, 0.9], [-0.35, 0.115, 0.74, 0.83], [-0.18, 0.09, 0.7, 0.8]], C, P, 0.7, 14);
    rbox(b, -0.05, 0.875, -0.885, 0.05, 0.9, -0.85, 0.008, TAIL, E); bar(b, [0, 0.84, -0.75], [0, 0.66, -0.93], 0.03, BLACK); plate(b, 0.62, -0.95); blink(b, 0.13, 0.74, -0.86);
    for (const x of [-0.09, -0.03, 0.03, 0.09]) pipe(b, [[x, 0.62, 0.2], [x, 0.56, 0.31], [x * 0.9, 0.36, 0.27], [x * 0.5, 0.25, 0.12]], 0.017, 8, 0xa79a86, M); exhaust(b, [[0, 0.25, 0.14], [-0.05, 0.24, -0.08], [-0.13, 0.28, -0.24]], 0.026, [-0.16, 0.44, -0.62], 0xa79a86, 0x34353a); pegs(b, 0.12, 0.35, -0.24, 0.1);
    forks(f, { r, fz, hy, hz, x: 0.11, usd: true, up: GOLD, t: 0.025, cal: 0.155 }); guard(f, fz, r, 0.33, 0.07, -0.75, 0.8, C, P, 10, 0.05); if (cop) { lamp(f, 0, 0.9, 0.56, 0.085); } else { loft(f, [[0.44, 0.08, 0.84, 0.99], [0.54, 0.1, 0.8, 0.98], [0.6, 0.075, 0.81, 0.93]], C, P, 0.75, 14); f.push(T(0, 0.87, 0.605)); rbox(f, -0.055, -0.035, -0.01, 0.055, 0.035, 0.008, 0.012, HEAD, E); f.pop(); }
    const grip = bars(f, [[0, 1.0, 0.41], [0.07, 1.0, 0.41], [0.16, 1.07, 0.375], [0.35, 1.06, 0.25]], { col: 0x232327, t: 0.013, mirror: 0.17 }); rbox(f, -0.055, 1.0, 0.42, 0.055, 1.06, 0.45, 0.01, 0x17171a); f.quad([-0.045, 1.01, 0.4185], [-0.045, 1.05, 0.4185], [0.045, 1.05, 0.4185], [0.045, 1.01, 0.4185], 0x29f0ff, E); blink(f, 0.17, 0.86, 0.45);
    if (cop) { // white panniers, a screen, the radio box and the crash bars
      const q = [[-0.17, 0.98, 0.57], [0.17, 0.98, 0.57], [0.13, 1.24, 0.46], [-0.13, 1.24, 0.46]]; f.quad(q[0], q[1], q[2], q[3], 0x9fc4d6, F.GLASS); f.quad(q[3], q[2], q[1], q[0], 0x9fc4d6, F.GLASS); loft(f, [[0.4, 0.14, 0.84, 1.0], [0.52, 0.2, 0.76, 1.0], [0.6, 0.16, 0.8, 0.96], [0.63, 0.09, 0.84, 0.92]], 0xf2f2ee, 255, 0.7, 16); lamp(f, 0, 0.88, 0.635, 0.062);
      for (const s of [1, -1]) { rbox(b, s * 0.23 - 0.1, 0.46, -0.94, s * 0.23 + 0.1, 0.78, -0.5, 0.045, 0xf2f2ee, 255, 0.6); b.boxMM(s * 0.33 - 0.002, 0.6, -0.9, s * 0.33 + 0.002, 0.64, -0.54, 0x1f3a8a); pipe(b, [[s * 0.14, 0.66, 0.24], [s * 0.3, 0.58, 0.24], [s * 0.3, 0.36, 0.2], [s * 0.14, 0.3, 0.16]], 0.013, 8, CHROME, M); b.push(T(s * 0.334, 0.665, -0.72).multiply(RY(s * Math.PI / 2))); text(b, 'POLICE', 0, 0, 0, 0.012, 0x1f3a8a); b.pop(); } rbox(b, -0.13, 0.88, -0.86, 0.13, 1.04, -0.6, 0.03, 0xf2f2ee); pipe(b, [[0.1, 1.0, -0.84], [0.1, 1.55, -0.86]], 0.004, 5, BLACK);
    }
    return { wb: 1.41, r, wheels: [{ r, w: 0.12, style: 'five', rim: cop ? 0x9a9ea6 : 0x1e1e22, disc: 0.155 }, { r, w: 0.18, style: 'five', rim: cop ? 0x9a9ea6 : 0x1e1e22, disc: -0.11 }], seatY: 0.925, seatZ: -0.28, head: [hy, hz, 0.4], grip, peg: [0.17, 0.38, -0.22], lean: 0.3 };
  },
  policebike(b, f) { return BIKES.naked(b, f, true); },
  sport(b, f, hyper) {
    const r = 0.31, fz = 0.7, rz = -0.7, C = 0xffffff, hy = 0.88, hz = 0.42, acc = hyper ? 0x0f1013 : 0x17171b;
    for (const s of [1, -1]) { bar(b, [s * 0.05, 0.84, 0.38], [s * 0.15, 0.6, -0.1], 0.05, ALU, M); bar(b, [s * 0.15, 0.62, -0.08], [s * 0.12, 0.38, -0.24], 0.045, ALU, M); }
    engine(b, { y: 0.4, z: 0.02, w: 0.16, h: 0.22, lean: 0.5 }); arm(b, r, rz, -0.22, 0.42, 0.1, 0.05, ALU); coil(b, [0, 0.44, -0.3], [0, 0.66, -0.2], 0.036, hyper ? 0x29f0ff : 0xf2c230); chain(b, rz, r, 0.095, -0.2, 0.41, 0.036, 0.085);
    // the fairing: nose and cheeks in one shell, a belly pan under the engine, a black intake each side
    const N = [[-0.06, 0.14, 0.52, 0.72], [0.0, 0.185, 0.46, 0.8], [0.1, 0.205, 0.42, 0.86], [0.22, 0.21, 0.42, 0.91], [0.32, 0.205, 0.5, 0.945], [0.4, 0.195, 0.62, 0.965], [0.5, 0.175, 0.7, 0.965], [0.62, 0.14, 0.745, 0.935], [0.72, 0.095, 0.77, 0.89], [0.79, 0.05, 0.785, 0.85], [0.82, 0.02, 0.8, 0.83]];
    loft(b, N, (z, y, x) => (z > 0.1 && z < 0.22 && y > 0.5 && y < 0.72 ? [0x0c0c0e, 255] : y < 0.5 && hyper ? [acc, 255] : [C, P]), P, 0.56, 28); loft(b, [[-0.3, 0.07, 0.24, 0.34], [-0.12, 0.13, 0.17, 0.42], [0.1, 0.16, 0.16, 0.48], [0.26, 0.13, 0.22, 0.52], [0.34, 0.06, 0.34, 0.5]], hyper ? acc : C, hyper ? 255 : P, 0.7, 18);
    onSide(b, N, 0.56, 0.24, 0.66, 0.8, 0.822, hyper ? 0x29f0ff : 0xf4f2ec, hyper ? E : 255, 0.004);
    { const y0 = 0.93, S = [[0.6, 0.11, 0.935], [0.54, 0.125, 0.975], [0.46, 0.13, 1.03], [0.37, 0.12, 1.08], [0.31, 0.1, 1.105]], G = S.map(([z, w, y]) => Array.from({ length: 9 }, (_, k) => { const t = k / 4 - 1; return [w * t * 1.05, y - (y - y0 + 0.02) * Math.pow(Math.abs(t), 2.4), z - 0.05 * t * t]; })); patch(G, () => [b, 0x2a3540, F.GLASS], false); patch(G, () => [b, 0x2a3540, F.GLASS], true); }
    for (const s of [1, -1]) { b.push(T(s * 0.088, 0.825, 0.715).multiply(RY(s * 0.72)).multiply(RZ(s * 0.34))); rbox(b, -0.062, -0.017, -0.02, 0.062, 0.017, 0.012, 0.008, HEAD, E); rbox(b, -0.075, 0.018, -0.02, 0.075, 0.03, 0.01, 0.005, 0x0f1013); b.pop(); pipe(b, [[s * 0.12, 0.98, 0.52], [s * 0.25, 1.05, 0.5]], 0.006, 6, BLACK); rbox(b, s * 0.29 - 0.055, 1.03, 0.485, s * 0.29 + 0.055, 1.09, 0.52, 0.014, C, P); b.quad([s * 0.29 + 0.045, 1.037, 0.4835], [s * 0.29 - 0.045, 1.037, 0.4835], [s * 0.29 - 0.045, 1.083, 0.4835], [s * 0.29 + 0.045, 1.083, 0.4835], 0x9fb4c4, M); }
    loft(b, [[-0.16, 0.09, 0.7, 0.82], [-0.06, 0.15, 0.7, 0.93], [0.1, 0.175, 0.72, 0.99], [0.24, 0.15, 0.78, 0.99], [0.34, 0.08, 0.84, 0.95]], C, P, 0.74, 20); b.cyl(0, 0.985, 0.1, 0.036, 0.012, 14, STEEL, M); loft(b, [[-0.42, 0.115, 0.8, 0.855], [-0.28, 0.125, 0.77, 0.84], [-0.1, 0.09, 0.78, 0.87]], 0x161619, RUB, 0.6, 14);
    loft(b, [[-0.94, 0.03, 0.97, 1.0], [-0.84, 0.07, 0.92, 1.01], [-0.64, 0.1, 0.84, 0.985], [-0.44, 0.115, 0.76, 0.9], [-0.22, 0.09, 0.68, 0.79]], (z, y) => (y > 0.9 && z < -0.62 && y < 0.93 ? [acc, 255] : [C, P]), P, 0.68, 16); loft(b, [[-0.74, 0.075, 0.975, 1.02], [-0.58, 0.085, 0.94, 0.98], [-0.46, 0.08, 0.88, 0.93]], 0x161619, RUB, 0.6, 12);
    rbox(b, -0.05, 0.945, -0.93, 0.05, 0.968, -0.9, 0.008, TAIL, E); bar(b, [0, 0.88, -0.78], [0, 0.68, -0.95], 0.026, BLACK); plate(b, 0.64, -0.97); blink(b, 0.12, 0.76, -0.89); if (hyper) { loft(b, [[-0.98, 0.2, 1.05, 1.06], [-0.9, 0.21, 1.045, 1.07], [-0.84, 0.2, 1.05, 1.06]], acc, 255, 0.5, 10); for (const s of [1, -1]) { bar(b, [s * 0.08, 0.98, -0.82], [s * 0.1, 1.05, -0.9], 0.014, acc); const q = [[s * 0.19, 0.74, 0.54], [s * 0.34, 0.71, 0.5], [s * 0.34, 0.715, 0.4], [s * 0.2, 0.75, 0.4]]; b.quad(q[0], q[1], q[2], q[3], acc); b.quad(q[3], q[2], q[1], q[0], acc); } }
    for (const s of hyper ? [1, -1] : [-1]) exhaust(b, [[s * 0.05, 0.24, 0.1], [s * 0.11, 0.26, -0.16], [s * 0.16, 0.36, -0.36]], 0.026, [s * 0.18, hyper ? 0.6 : 0.52, -0.76], 0xa79a86, hyper ? 0x9a8fb0 : 0x34353a); pegs(b, 0.12, 0.42, -0.3, 0.1);
    forks(f, { r, fz, hy, hz, x: 0.11, usd: true, up: hyper ? 0x17171b : 0xc99a35, t: 0.025, cal: 0.16, calCol: hyper ? 0x29f0ff : 0xd62828 }); guard(f, fz, r, 0.325, 0.07, -0.8, 0.85, C, P, 10, 0.055);
    const grip = bars(f, [[0.12, 0.9, 0.42], [0.18, 0.9, 0.4], [0.32, 0.875, 0.33]], { clip: true, col: 0x232327 }); rbox(b, -0.09, 0.95, 0.5, 0.09, 1.0, 0.54, 0.012, 0x17171a); b.quad([-0.07, 0.96, 0.4985], [-0.07, 0.995, 0.4985], [0.07, 0.995, 0.4985], [0.07, 0.96, 0.4985], 0xff8a3a, E);
    return { wb: 1.4, r, wheels: [{ r, w: 0.12, style: hyper ? 'six' : 'five', rim: hyper ? 0x29343a : 0x1e1e22, disc: 0.16 }, { r, w: 0.19, style: hyper ? 'six' : 'five', rim: hyper ? 0x29343a : 0x1e1e22, disc: -0.11 }], seatY: 0.92, seatZ: -0.3, head: [hy, hz, 0.4], grip, peg: [0.17, 0.45, -0.3], tuck: true, lean: 0.62 };
  },
  superbike(b, f) { return BIKES.sport(b, f, true); },
  chopper(b, f) { // only until the detailed one (models_sf.bin) has arrived
    const r = 0.33, fz = 0.98, rz = -0.72, hy = 1.0, hz = 0.42; engine(b, { y: 0.42, z: -0.05, w: 0.14, n: 2, h: 0.28, col: 0x8d9198, head: CHROME });
    for (const s of [1, -1]) { pipe(b, [[0, 0.92, 0.42], [s * 0.1, 0.5, 0.3], [s * 0.12, 0.28, 0.2], [s * 0.12, 0.28, -0.34], [s * 0.1, r, rz]], 0.018, 8, BLACK, M); pipe(b, [[0, 0.95, 0.4], [s * 0.08, 0.72, -0.3], [s * 0.1, r, rz]], 0.018, 8, BLACK, M); }
    loft(b, [[-0.14, 0.05, 0.78, 0.84], [0.04, 0.13, 0.78, 0.94], [0.2, 0.14, 0.82, 1.0], [0.34, 0.07, 0.88, 0.98]], 0xffffff, P, 0.8, 18); loft(b, [[-0.5, 0.12, 0.68, 0.84], [-0.3, 0.15, 0.64, 0.72], [-0.1, 0.1, 0.68, 0.78]], 0x2a1a10, 255, 0.7, 14); guard(b, rz, r, 0.36, 0.11, -1.7, 0.5, 0xffffff, P, 14, 0.06); rbox(b, -0.05, 0.66, -1.05, 0.05, 0.72, -1.02, 0.01, TAIL, E);
    forks(f, { r, fz, hy, hz, x: 0.11, low: CHROME }); lamp(f, 0, 0.9, 0.62, 0.09); const grip = bars(f, [[0, 1.02, 0.42], [0.1, 1.03, 0.42], [0.16, 1.32, 0.36], [0.38, 1.33, 0.22]], { col: CHROME, t: 0.014 }); exhaust(b, [[0.1, 0.5, 0.05], [0.17, 0.3, 0.0], [0.17, 0.28, -0.3]], 0.026, [0.17, 0.3, -0.95]); pegs(b, 0.12, 0.34, 0.36, 0.12);
    return { wb: 1.7, r, wheels: [{ r, w: 0.1, rr: 0.8, style: 'wire', rim: CHROME, disc: -0.13 }, { r, w: 0.2, rr: 0.66, style: 'wire', rim: CHROME }], seatY: 0.8, seatZ: -0.32, head: [hy, hz, 0.5], grip, peg: [0.18, 0.37, 0.36], chopper: true, lean: 0.02 };
  },
};

const MADE = {};
// lean forward (and slide up the seat) until the hands reach the grips: shoulders sit 0.54 m above the hips, arms reach 0.55 m
export function fit(o) {
  const g = o.grip, far = () => Math.hypot(g[0] - 0.02 - 0.16, g[1] - (o.seatY + 0.54 * Math.cos(o.lean)), g[2] - (o.seatZ + 0.54 * Math.sin(o.lean)));
  const l0 = o.lean, z0 = o.seatZ; for (let i = 0; i < 60 && far() > 0.55; i++) { if (o.lean < l0 + 0.22) o.lean += 0.01; else if (o.seatZ < z0 + 0.16) o.seatZ += 0.01; else o.lean += 0.01; }
  return o;
}
// { geo, front (the part that steers), info, wheels } — z of the axles is half the wheelbase either side
export function bike(name) {
  if (MADE[name]) return MADE[name]; if (!BIKES[name]) return null;
  const b = new GeoBuilder(), f = new GeoBuilder(), o = BIKES[name](b, f), fz = { bmx: 0.47, scooter: 0.62, dirt: 0.74, naked: 0.71, policebike: 0.71, chopper: 0.98 }[name] || 0.7, rz = fz - o.wb, wf = wheel(o.wheels[0]), wr = wheel(o.wheels[1]);
  const info = fit({ seatY: o.seatY - 0.03, seatZ: o.seatZ, barY: o.grip[1], barZ: o.grip[2], fz, rz, r: o.r, tuck: !!o.tuck, crank: o.crank, chopper: !!o.chopper, head: o.head, grip: o.grip, peg: o.peg, lean: o.lean });
  const more = []; if (o.crank) { // the cranks go round with the back wheel, geared down
    const c = new GeoBuilder(), L = o.crank[2]; for (const s of [1, -1]) { bar(c, [s * 0.062, 0, 0], [s * 0.068, s * L, 0], 0.018, CHROME, M); rbox(c, s * 0.115 - 0.048, s * L - 0.012, -0.045, s * 0.115 + 0.048, s * L + 0.012, 0.045, 0.006, 0x2b2b30); }
    more.push({ key: name + ':crank', geo: c.build(), pivot: [0, o.crank[0], o.crank[1]], front: false, left: true, r: 1, ratio: o.crank[3] });
  }
  return (MADE[name] = { geo: b.build(), front: f.build(), info, wheels: [{ key: wf.key, geo: wf.geo, pivot: [0, o.wheels[0].r, fz], front: true, left: false, r: o.wheels[0].r }, { key: wr.key, geo: wr.geo, pivot: [0, o.wheels[1].r, rz], front: false, left: false, r: o.wheels[1].r }, ...more] });
}
// turning about the steering head: [y, z, rake]
const _a = new THREE.Vector3();
export function steerMatrix(info, ang, out) { const [y, z, k] = info.head; _a.set(0, Math.cos(k), -Math.sin(k)); out.makeRotationAxis(_a, ang); const e = out.elements; e[12] = -(e[4] * y + e[8] * z); e[13] = y - (e[5] * y + e[9] * z); e[14] = z - (e[6] * y + e[10] * z); return out; }

// ================================================================ the tank
const OLIVE = 0x4b5a32, OL2 = 0x55663a, OL3 = 0x3c4728, STL = 0x3a3b3d;
const BUILD = {
  tank(b) {
    // the hull: a long wedge of a nose, sloped sides, an engine deck with grilles
    b.hexa([[-1.02, 0.42, -3.1], [1.02, 0.42, -3.1], [1.02, 0.42, 2.5], [-1.02, 0.42, 2.5], [-1.02, 0.95, -3.3], [1.02, 0.95, -3.3], [1.02, 0.95, 3.35], [-1.02, 0.95, 3.35]], OLIVE, 255, { bottom: true });
    b.hexa([[-1.62, 0.95, -3.35], [1.62, 0.95, -3.35], [1.62, 0.95, 3.35], [-1.62, 0.95, 3.35], [-1.5, 1.42, -3.3], [1.5, 1.42, -3.3], [1.42, 1.42, 1.75], [-1.42, 1.42, 1.75]], OLIVE);
    for (const s of [1, -1]) {
      // track: a loop with links, sprocket at the back, idler in front, seven road wheels, skirts over the top
      const L = [[-3.25, 0.62], [-3.05, 0.95], [-2.6, 1.02], [2.7, 1.02], [3.15, 0.92], [3.32, 0.62], [3.1, 0.32], [2.5, 0.02], [-2.45, 0.02], [-3.0, 0.28], [-3.25, 0.62]], x0 = s * 1.32 - 0.3, x1 = s * 1.32 + 0.3, len = [0]; for (let i = 1; i < L.length; i++) len.push(len[i - 1] + Math.hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1]));
      const at = (d) => { let i = 1; while (i < L.length - 1 && d > len[i]) i++; const t = (d - len[i - 1]) / (len[i] - len[i - 1]); return [mid(L[i - 1][0], L[i][0], t), mid(L[i - 1][1], L[i][1], t), Math.atan2(L[i][1] - L[i - 1][1], L[i][0] - L[i - 1][0])]; }, N = 62, tot = len[len.length - 1];
      for (let k = 0; k < N; k++) { const [z, y, a] = at(((k + 0.5) / N) * tot); b.push(T(0, y, z).multiply(RX(-a))); b.boxMM(x0, -0.035, -tot / N * 0.44, x1, 0.03, tot / N * 0.44, 0x26262a, RUB, { bottom: true }); b.boxMM(x0 + 0.06, 0.03, -0.03, x1 - 0.06, 0.055, 0.03, STL, M); b.pop(); }
      const wh = (z, y, r, c = OL3) => { const X = s > 0 ? x1 - 0.02 : x0 - 0.02 + 0.0; b.cyl(X - 0.02, y, z, r, 0.06, 18, 0x1c1c1f, RUB, 'x'); b.cyl(X - 0.03, y, z, r * 0.8, 0.09, 16, c, 255, 'x'); b.cyl(X - 0.035, y, z, r * 0.3, 0.12, 10, STL, M, 'x'); for (let k = 0; k < 6; k++) { b.push(T(X, y, z).multiply(RX((k / 6) * 6.283))); b.boxMM(s > 0 ? 0.055 : -0.036, r * 0.5, -0.02, s > 0 ? 0.066 : -0.03, r * 0.58, 0.02, 0x15160f); b.pop(); } };
      for (let k = 0; k < 7; k++) wh(-2.35 + k * 0.78, 0.38, 0.33); wh(3.0, 0.6, 0.27); wh(-2.98, 0.62, 0.28, STL);
      for (let k = 0; k < 6; k++) rbox(b, s * 1.64 - 0.03, 0.66, -2.98 + k, s * 1.64 + 0.03, 1.16, -2.02 + k, 0.02, k % 2 ? OLIVE : OL2); rbox(b, s * 1.32 - 0.32, 1.08, -3.42, s * 1.32 + 0.34, 1.14, 3.42, 0.02, OL3);
      rbox(b, s * 1.22 - 0.2, 1.42, -2.7, s * 1.22 + 0.2, 1.62, -1.7, 0.03, OL2); lamp(b, s * 1.15, 1.2, 3.1, 0.085, OL3, 255); rbox(b, s * 1.35 - 0.1, 1.0, -3.4, s * 1.35 + 0.1, 1.07, -3.36, 0.01, TAIL, E); b.cyl(s * 0.78, 0.7, 3.12, 0.06, 0.22, 10, STL, M, 'z');
    }
    for (let k = 0; k < 9; k++) b.boxMM(-0.95, 1.42, -3.15 + k * 0.17, 0.95, 1.45, -3.06 + k * 0.17, 0x23271a); rbox(b, -0.34, 1.41, 1.0, 0.34, 1.5, 1.5, 0.03, OL3); for (const x of [-0.2, 0, 0.2]) rbox(b, x - 0.07, 1.46, 1.46, x + 0.07, 1.53, 1.54, 0.01, 0x1b2633); pipe(b, [[-1.5, 1.46, 0.6], [-1.5, 1.46, -1.2]], 0.035, 8, STL, M);
    b.cyl(0, 1.38, -0.3, 1.12, 0.08, 28, OL3); for (let k = 0; k < 5; k++) { b.push(T(0, 1.12 - k * 0.0, 2.6).multiply(RX(-0.62 + 0))); rbox(b, -0.7 + k * 0.3, 0.06, -0.06, -0.48 + k * 0.3, 0.1, 0.36, 0.01, 0x2a2b2d, RUB); b.pop(); }
  },
  tankTurret(b) {
    const S = [[-1.6, 0.9, 0.12, 0.62], [-1.2, 1.12, 0.05, 0.7], [-0.2, 1.26, 0.02, 0.76], [0.7, 1.1, 0.04, 0.74], [1.15, 0.62, 0.12, 0.64]]; loft(b, S, OL2, 255, 0.4, 20);
    loft(b, [[0.9, 0.36, 0.14, 0.66], [1.35, 0.24, 0.2, 0.6]], OL3, 255, 0.5, 14); b.cyl(0, 0.4, 1.3, 0.13, 0.5, 16, OL3, 255, 'z'); b.cyl(0, 0.4, 1.8, 0.088, 2.7, 14, OL3, 255, 'z'); b.cyl(0, 0.4, 2.9, 0.135, 0.5, 14, OL2, 255, 'z'); b.cyl(0, 0.4, 4.3, 0.115, 0.3, 14, STL, M, 'z'); b.cyl(0, 0.4, 4.601, 0.065, 0.004, 14, 0x060606, 255, 'z'); b.cyl(0.26, 0.42, 1.2, 0.03, 0.34, 8, STL, M, 'z');
    b.cyl(0.5, 0.72, -0.35, 0.36, 0.14, 20, OL3); b.cyl(0.5, 0.86, -0.35, 0.3, 0.05, 20, OL2); for (let k = 0; k < 7; k++) { b.push(T(0.5, 0.8, -0.35).multiply(RY((k / 7) * 6.283))); rbox(b, -0.07, -0.02, 0.33, 0.07, 0.07, 0.4, 0.01, 0x1b2633); b.pop(); } b.cyl(-0.5, 0.72, -0.25, 0.28, 0.08, 18, OL3); b.boxMM(-0.7, 0.72, 0.42, -0.42, 0.94, 0.62, OL3); b.quad([-0.68, 0.76, 0.622], [-0.44, 0.76, 0.622], [-0.44, 0.9, 0.622], [-0.68, 0.9, 0.622], 0x2b4b6a, M);
    pipe(b, [[0.5, 0.9, 0.0], [0.5, 1.06, 0.04]], 0.02, 8, STL, M); b.cyl(0.5, 1.08, 0.0, 0.035, 0.42, 10, 0x1d1e20, M, 'z'); b.cyl(0.5, 1.08, 0.4, 0.018, 0.62, 8, 0x1d1e20, M, 'z'); rbox(b, 0.56, 1.0, -0.02, 0.72, 1.16, 0.22, 0.01, OL3);
    for (const s of [1, -1]) { for (let k = 0; k < 4; k++) { b.push(T(s * (1.16 + (k % 2) * 0.03), 0.3 + (k > 1 ? 0.16 : 0), 0.62 - (k % 2) * 0.16).multiply(RY(s * 0.5)).multiply(RX(-0.45))); b.cyl(0, 0, 0, 0.05, 0.24, 10, STL, M, 'z'); b.pop(); } pipe(b, [[s * 0.9, 0.2, -1.55], [s * 0.95, 0.2, -2.0], [0, 0.2, -2.05]], 0.02, 6, STL, M); pipe(b, [[s * 0.9, 0.5, -1.55], [s * 0.95, 0.5, -2.0], [0, 0.5, -2.05]], 0.02, 6, STL, M); pipe(b, [[s * 0.85, 0.66, -1.3], [s * 0.86, 2.0, -1.45]], 0.008, 5, 0x1a1a1a); }
    rbox(b, -0.75, 0.16, -1.98, -0.1, 0.5, -1.6, 0.06, 0x6a6248); rbox(b, 0.0, 0.16, -1.98, 0.6, 0.44, -1.6, 0.06, 0x575e40); for (const s of [1, -1]) { b.push(T(s * 1.215, 0.42, -0.5).multiply(RY(s * Math.PI / 2))); text(b, '07', 0, 0, 0, 0.05, 0xe8e4d2); b.pop(); }
  },
  skiff(b) {
    const o = { L0: -2.7, L1: 2.95, B: 1.05, keel: -0.42, chine: -0.12, sheer: 0.44, rise: 0.16, rake: 0.5 }; hull(b, o, 0xf4f4f0); deck(b, o, 0.24, 1.0, 0xe9e5da, 0xf4f4f0);
    rbox(b, -0.36, 0.24, -0.22, 0.36, 1.05, 0.38, 0.06, 0xf4f4f0); b.push(T(0, 1.02, -0.02).multiply(RX(-0.5))); rbox(b, -0.34, -0.03, -0.2, 0.34, 0.03, 0.14, 0.02, 0x1b1c20); b.quad([-0.2, 0.032, 0.02], [0.1, 0.032, 0.02], [0.1, 0.032, -0.12], [-0.2, 0.032, -0.12], 0x1f7f8f, E); b.pop();
    { const q = [[-0.33, 1.05, 0.36], [0.33, 1.05, 0.36], [0.28, 1.42, 0.2], [-0.28, 1.42, 0.2]]; b.quad(q[0], q[1], q[2], q[3], 0x9fc4d6, F.GLASS); b.quad(q[3], q[2], q[1], q[0], 0x9fc4d6, F.GLASS); pipe(b, [[-0.36, 1.0, 0.3], [-0.31, 1.44, 0.2], [0.31, 1.44, 0.2], [0.36, 1.0, 0.3]], 0.014, 8, CHROME, M); }
    helm(b, 0, 1.0, -0.26, 0.15); rbox(b, -0.42, 0.26, -1.05, 0.42, 0.68, -0.55, 0.05, 0xfbfbf8); rbox(b, -0.44, 0.68, -1.07, 0.44, 0.74, -0.53, 0.02, 0x2f6f5e); rbox(b, -0.4, 0.74, -1.03, 0.4, 0.8, -0.57, 0.03, 0xf0ede2);
    for (const x of [-0.44, 0.44]) for (const z of [-2.0, -2.6]) pipe(b, [[x * 1.25, 0.44, z], [x, 1.42, z * 0.97 - 0.06]], 0.018, 8, ALU, M); rbox(b, -0.52, 1.42, -2.72, 0.52, 1.47, -1.88, 0.02, 0xe6e4dc); pipe(b, [[-0.52, 0.95, -2.3], [0.52, 0.95, -2.3]], 0.014, 8, ALU, M);
    outboard(b, 0, -2.86, 0xf4f4f0); for (const [x, c] of [[-0.3, 0xff2fa0], [0.3, 0x29f0ff], [0.0, 0xf2c230]]) { pipe(b, [[x, 0.9, 0.42], [x * 1.2, 1.7, 0.36], [x * 1.4, 2.5, 0.2]], 0.007, 6, c); b.cyl(x - 0.02, 1.05, 0.47, 0.035, 0.04, 10, 0xb0914a, M, 'x'); } pipe(b, [[-0.95, 0.52, -2.3], [-1.0, 0.54, 1.6]], 0.02, 8, 0xe2c26a); cleats(b, [[0.86, 0.46, 1.4], [0.94, 0.45, -2.2]]);
  },
  sportfish(b) {
    const W_ = 0xf6f6f2, o = { L0: -5.8, L1: 6.05, B: 1.9, keel: -0.75, chine: -0.1, sheer: 1.2, rise: 0.85, rake: 1.2 }; hull(b, o, W_); deck(b, o, 0.6, 2.4, 0xb08a5a, W_, -2.4);
    // the cabin with a raked wraparound windscreen, the bridge above it, the tower on top
    loft(b, [[-2.45, 1.55, 1.15, 2.92], [-1.0, 1.62, 1.15, 2.95], [1.2, 1.5, 1.2, 2.9], [2.3, 1.2, 1.25, 2.2], [3.1, 0.7, 1.3, 1.62]], (z, y) => (y > 1.98 && y < 2.66 && z > -2.3 && z < 2.5 ? [0x16212c, F.GLASS] : [W_, 255]), 255, 0.32, 28);
    for (const s of [1, -1]) for (const z of [-0.9, 0.3]) b.boxMM(s * 1.6 - 0.03, 1.98, z, s * 1.6 + 0.03, 2.66, z + 0.1, W_); b.boxMM(-0.4, 0.62, -2.5, 0.4, 2.5, -2.46, 0x16212c, F.GLASS);
    loft(b, [[-2.6, 1.5, 2.9, 3.02], [0.9, 1.45, 2.9, 3.02], [1.5, 1.0, 2.9, 3.0]], W_, 255, 0.4, 16); { const G = [[2.96, 0], [3.62, -0.12]].map(([y, dz]) => [[-1.42, y, -0.9], [-1.4, y, 0.4 + dz], [-1.0, y, 1.05 + dz], [0, y, 1.3 + dz], [1.0, y, 1.05 + dz], [1.4, y, 0.4 + dz], [1.42, y, -0.9]]); patch(G, () => [b, W_, 255], true); patch(G, () => [b, 0xe4e1d6, 255], false); pipe(b, G[1], 0.025, 8, CHROME, M); }
    rbox(b, -0.8, 3.0, 0.42, 0.8, 3.6, 0.9, 0.06, W_); b.push(T(0, 3.6, 0.55).multiply(RX(-0.45))); rbox(b, -0.7, -0.02, -0.2, 0.7, 0.04, 0.2, 0.02, 0x1b1c20); for (const x of [-0.45, 0.4]) b.quad([x - 0.18, 0.043, 0.12], [x + 0.18, 0.043, 0.12], [x + 0.18, 0.043, -0.12], [x - 0.18, 0.043, -0.12], 0x1f7f8f, E); b.pop(); helm(b, 0, 3.55, 0.26, 0.18);
    for (const x of [-0.42, 0.42]) { rbox(b, x - 0.27, 3.32, -0.55, x + 0.27, 3.46, -0.05, 0.04, 0xf0ede2); b.push(T(x, 3.42, -0.52).multiply(RX(-0.15))); rbox(b, -0.26, 0, -0.06, 0.26, 0.55, 0.04, 0.04, 0xf0ede2); b.pop(); b.cyl(x, 3.0, -0.3, 0.05, 0.34, 10, CHROME, M); }
    for (const s of [1, -1]) { pipe(b, [[s * 1.42, 3.0, -2.5], [s * 1.42, 3.62, -2.5], [s * 1.42, 3.62, -0.9]], 0.025, 8, CHROME, M); for (const [z, z2] of [[-1.9, -1.35], [0.7, 0.05]]) { pipe(b, [[s * 1.38, 3.0, z], [s * 1.2, 4.9, mid(z, z2, 0.6)], [s * 0.78, 6.4, z2]], 0.035, 10, CHROME, M); } for (let k = 0; k < 6; k++) pipe(b, [[s * mid(1.3, 0.85, k / 6), 3.9 + k * 0.42, mid(-1.62, -1.38, k / 6)], [s * mid(1.3, 0.85, k / 6), 3.9 + k * 0.42, mid(0.4, 0.1, k / 6)]], 0.012, 6, CHROME, M); b.push(T(s * 1.62, 2.7, -0.9).multiply(RZ(-s * 0.5)).multiply(RX(-0.12))); b.cyl(0, 0, 0, 0.03, 7.6, 8, CHROME, M, 'y', 0.01); b.pop(); }
    pipe(b, [[-1.42, 3.62, -2.5], [1.42, 3.62, -2.5]], 0.025, 8, CHROME, M); rbox(b, -1.25, 5.05, -1.75, 1.25, 5.12, 0.55, 0.03, W_); rbox(b, -0.85, 6.4, -1.5, 0.85, 6.46, 0.2, 0.03, 0xe6e4dc); pipe(b, [[-0.8, 7.1, -1.4], [0.8, 7.1, -1.4], [0.8, 7.1, 0.1], [-0.8, 7.1, 0.1], [-0.8, 7.1, -1.4]], 0.02, 8, CHROME, M); for (const s of [1, -1]) for (const z of [-1.4, 0.1]) pipe(b, [[s * 0.8, 6.46, z], [s * 0.8, 7.1, z]], 0.018, 6, CHROME, M); loft(b, [[-1.1, 0.12, 5.12, 5.2], [-0.8, 0.26, 5.12, 5.34], [-0.3, 0.26, 5.12, 5.34], [0, 0.1, 5.12, 5.2]], W_, 255, 0.8, 14);
    b.cyl(0, 0.6, -4.1, 0.09, 0.62, 12, CHROME, M); rbox(b, -0.36, 1.2, -4.4, 0.36, 1.32, -3.78, 0.04, 0x8a5a32); b.push(T(0, 1.3, -3.82).multiply(RX(0.2))); rbox(b, -0.36, 0, -0.05, 0.36, 0.7, 0.05, 0.03, 0x8a5a32); b.pop(); for (const s of [1, -1]) { pipe(b, [[s * 0.36, 1.32, -3.85], [s * 0.42, 1.6, -3.95], [s * 0.42, 1.58, -4.4]], 0.02, 8, CHROME, M); pipe(b, [[s * 0.38, 1.5, -4.35], [s * 0.5, 3.0, -5.1]], 0.014, 6, 0x1b1c20); b.cyl(s * 0.38 - 0.05, 1.62, -4.4, 0.07, 0.1, 12, 0xc9a03a, M, 'x'); }
    rbox(b, -1.6, 0.02, -6.4, 1.6, 0.1, -5.75, 0.02, 0xb08a5a); for (const s of [1, -1]) pipe(b, [[s * 1.62, 1.32, 2.2], [s * 1.55, 1.95, 2.4], [s * 0.95, 2.1, 4.6], [0, 2.18, 5.9]], 0.022, 8, CHROME, M); for (const s of [1, -1]) for (const [x, z, y] of [[1.35, 3.3, 1.45], [0.95, 4.5, 1.65]]) pipe(b, [[s * x * 0.98, y, z], [s * x, y + 0.5, z]], 0.016, 6, CHROME, M); cleats(b, [[1.7, 1.24, 1.8], [1.75, 1.22, -5.3]]);
    b.push(T(0, 0.72, -5.885).multiply(RY(Math.PI))); text(b, 'CONCH REPUBLIC', 0, 0.16, 0, 0.05, 0x1d3f5a); text(b, 'KEY WEST', 0, -0.14, 0, 0.03, 0x1d3f5a); b.pop(); b.box(0, 7.15, -0.6, 0.05, 0.08, 0.05, 0xffffff, E); b.box(1.66, 2.0, 1.2, 0.06, 0.08, 0.14, 0x20ff60, E); b.box(-1.66, 2.0, 1.2, 0.06, 0.08, 0.14, 0xff2020, E);
  },
};
// a V hull: stations from the transom to the stem, the paint below the stripe, white topsides
// half the beam at t (0 the transom, 1 the stem). It runs out to nothing at the stem, so both sides meet there in one edge
function plan(o, t) { return o.B * (t < 0.45 ? 1 - 0.05 * Math.pow(1 - t / 0.45, 2) : Math.pow(Math.max(0, 1 - Math.pow((t - 0.45) / 0.55, 2.6)), 0.7)); }
// where the ribs stand: closer together towards the stem, where the side turns in. The deck uses the same ones, or it wouldn't fit the hull
const RIBS = 28, rib = (i) => 1 - Math.pow(1 - i / RIBS, 1.5);
// how far out the topsides are at a height, and a dark window lying on them
const hullX = (o, z, y) => { const t = clamp((z - o.L0) / (o.L1 - o.L0), 0, 1), B = plan(o, t), k = Math.pow(Math.max(0, (t - 0.5) / 0.5), 2.2), sh = o.sheer + o.rise * t * t, cy = mid(o.chine, o.sheer * 0.7, k * 0.8), cb = B * mid(0.86, 0.5, k), q = clamp((y - cy) / (sh - cy), 0, 1), P = [[0, 0], [0.38, 0.55], [0.62, 0.86], [0.67, 0.89], [1, 1]]; let i = 0; while (i < 3 && q > P[i + 1][0]) i++; return mid(cb, B, mid(P[i][1], P[i + 1][1], (q - P[i][0]) / (P[i + 1][0] - P[i][0]))); };
function hullWindow(b, o, z0, z1, y0, y1, col = 0x16212c, flag = F.GLASS, out = 0.025) { const n = Math.max(1, Math.round((z1 - z0) / 0.7)), m = Math.max(1, Math.round((y1 - y0) / 0.25)); for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const p = (a, c) => { const z = mid(z0, z1, a / n), y = mid(y0, y1, c / m); return [hullX(o, z, y) + out, y, z]; }, q = [p(i, j), p(i, j + 1), p(i + 1, j + 1), p(i + 1, j)], r = q.map((v) => [-v[0], v[1], v[2]]); b.quad(q[0], q[1], q[2], q[3], col, flag); b.quad(r[3], r[2], r[1], r[0], col, flag); } }
export { hullX, hullWindow, plan, hull, deck, helm, outboard, cleats, lamp };
function hull(b, o, top) {
  const H = new GeoBuilder(), n = RIBS, S = [];
  for (let i = 0; i <= n; i++) {
    const t = rib(i), B = plan(o, t), k = Math.pow(Math.max(0, (t - 0.5) / 0.5), 2.2), z = mid(o.L0, o.L1, t), sh = o.sheer + o.rise * t * t, ky = mid(o.keel, o.sheer * 0.55, k), cy = mid(o.chine, o.sheer * 0.7, k * 0.8), cb = B * mid(0.86, 0.5, k), zz = (y) => z + (t > 0.8 ? (t - 0.8) * 1.4 * ((y - o.keel) / (sh - o.keel) - 0.6) : 0) + (o.rake && t > 0.55 ? Math.pow((t - 0.55) / 0.45, 2) * o.rake * ((y - o.keel) / (sh - o.keel) - 1) : 0), p = (x, y) => [x, y, zz(y)];
    S.push([p(0, ky), p(cb * 0.5, mid(ky, cy, 0.5)), p(cb, cy), p(cb + Math.min(0.02, B * 0.1), cy + 0.03), p(mid(cb, B, 0.55), mid(cy, sh, 0.38)), p(mid(cb, B, 0.86), mid(cy, sh, 0.62)), p(mid(cb, B, 0.89), mid(cy, sh, 0.67)), p(B, sh)]);
  }
  patch(S, (i, j) => [H, j === 5 ? 0x1a1c20 : j > 5 ? top : 0xffffff, j < 5 ? P : 255], false); const e = S[0]; for (let j = 0; j < 7; j++) H.quad([0, e[j][1], e[j][2]], [0, e[j + 1][1], e[j + 1][2]], e[j + 1], e[j], j > 5 ? top : 0xffffff, j < 5 ? P : 255);
  pipe(H, S.map((r) => [r[7][0] + (r[7][0] > 0 ? 0.005 : 0), r[7][1] - 0.03, r[7][2]]), o.B * 0.022 + 0.008, 6, 0x1a1c20, RUB); b.merge(H); b.merge(mirror(H));
}
// the inside: a rim round the edge, walls down to the sole, a foredeck closed from zf on
function deck(b, o, floor, zf, sole, top, zc = null) {
  const H = new GeoBuilder(), rim = o.B * 0.12, R = []; for (let i = 0; i <= RIBS; i++) { const t = rib(i), B = plan(o, t), z = mid(o.L0, o.L1, t) + (t > 0.8 ? (t - 0.8) * 1.4 * 0.4 : 0), sh = o.sheer + o.rise * t * t; R.push([B, sh, z, Math.max(0, B - rim)]); }
  let end = o.L0; for (let i = 0; i <= 26; i++) { const z = mid(o.L0, o.L1, i / 26); if (z < zf && (zc === null || z < zc)) end = z; } { const k = R.findIndex((r) => r[2] > end), a = R[k - 1], c = R[k], q = (end - a[2]) / (c[2] - a[2]); if (q > 0.001) R.splice(k, 0, a.map((v, j) => mid(v, c[j], q))); } const n = R.length - 1; // (a rib of its own where the cockpit ends)
  for (let i = 0; i < n; i++) {
    const a = R[i], c = R[i + 1], open = c[2] < end + 0.001;
    if (open) { H.quad([a[3], a[1] + 0.01, a[2]], [c[3], c[1] + 0.01, c[2]], [c[0], c[1], c[2]], [a[0], a[1], a[2]], top); H.quad([a[3], floor, a[2]], [c[3], floor, c[2]], [c[3], c[1] + 0.01, c[2]], [a[3], a[1] + 0.01, a[2]], 0xe9e7df); H.quad([0, floor, a[2]], [0, floor, c[2]], [c[3], floor, c[2]], [a[3], floor, a[2]], sole, sole === 0xb08a5a ? 250 : 255); if (R[i + 2] && !(R[i + 2][2] < end + 0.001)) H.quad([0, floor, c[2]], [0, c[1] + 0.05, c[2]], [c[3], c[1] + 0.01, c[2]], [c[3], floor, c[2]], 0xe9e7df); if (!i) H.quad([a[3], floor, a[2] + 0.1], [a[3], a[1] + 0.01, a[2] + 0.1], [0, a[1] + 0.01, a[2] + 0.1], [0, floor, a[2] + 0.1], 0xe9e7df); if (!i) H.quad([0, a[1] + 0.012, a[2]], [0, a[1] + 0.012, a[2] + 0.1], [a[3], a[1] + 0.012, a[2] + 0.1], [a[3], a[1] + 0.012, a[2]], top); }
    else H.quad([0, a[1] + 0.05, a[2]], [0, c[1] + 0.05, c[2]], [c[0], c[1], c[2]], [a[0], a[1], a[2]], top);
  }
  b.merge(H); b.merge(mirror(H));
}
function helm(b, x, y, z, r) { b.push(T(x, y, z).multiply(RX(-0.35))); const G = Array.from({ length: 25 }, (_, i) => { const a = (i / 24) * Math.PI * 2; return Array.from({ length: 7 }, (_, j) => { const p = (j / 6) * Math.PI * 2, q = r + 0.012 * Math.cos(p); return [q * Math.cos(a), q * Math.sin(a), 0.012 * Math.sin(p)]; }); }); patch(G, () => [b, 0x1b1c20, 255], false, true); for (let k = 0; k < 3; k++) { b.push(RZ(k * 2.094 + 0.52)); b.boxMM(0, -0.008, -0.004, r, 0.008, 0.004, CHROME, M, { bottom: true }); b.pop(); } b.cyl(0, 0, -0.012, 0.03, 0.05, 10, CHROME, M, 'z'); b.pop(); }
function outboard(b, x, z, col) { loft(b, [[z - 0.34, 0.12, 0.62, 0.98], [z - 0.24, 0.19, 0.5, 1.06], [z, 0.2, 0.46, 1.08], [z + 0.14, 0.14, 0.5, 0.98]], (q, y) => (y > 0.7 && y < 0.78 ? [0x1d2a5a, 255] : [col, 255]), 255, 0.65, 16); rbox(b, x - 0.07, -0.5, z - 0.16, x + 0.07, 0.5, z + 0.04, 0.03, 0xd9d9d4, 255); rbox(b, x - 0.16, -0.36, z - 0.26, x + 0.16, -0.33, z + 0.06, 0.01, 0xd9d9d4); b.cyl(x, -0.56, z - 0.3, 0.05, 0.4, 12, 0xd9d9d4, 255, 'z'); for (let k = 0; k < 3; k++) { b.push(T(x, -0.56, z - 0.32).multiply(RZ(k * 2.094))); b.hexa([[-0.05, 0.03, -0.02], [0.05, 0.03, 0.01], [0.05, 0.03, 0.02], [-0.05, 0.03, -0.01], [-0.06, 0.17, -0.03], [0.05, 0.17, 0.02], [0.05, 0.17, 0.03], [-0.06, 0.17, -0.02]], STEEL, M); b.pop(); } rbox(b, x - 0.16, 0.2, z + 0.02, x + 0.16, 0.5, z + 0.18, 0.02, 0x2a2b2f, M); }
function cleats(b, list) { for (const [x, y, z] of list) for (const s of [1, -1]) { b.boxMM(s * x - 0.015, y, z - 0.03, s * x + 0.015, y + 0.035, z + 0.03, CHROME, M); pipe(b, [[s * x, y + 0.04, z - 0.09], [s * x, y + 0.04, z + 0.09]], 0.012, 6, CHROME, M); } }

KIT.bike = (n) => (BIKES[n] ? bike(n) : null); KIT.build = BUILD; KIT.loft = loft; KIT.fit = fit; KIT.onSide = onSide;
