// The city, kept small. Every district at full detail is about a gigabyte of triangles, and a phone's browser throws a
// page out long before that. So the city is written down as what it was built from (a box here, a pillar there:
// Recorder), which is a small fraction of the size, and only the pieces around you are turned into triangles (make).
// They go to the graphics chip and out of memory, and pieces you've left behind are let go of again (Stream).
import * as THREE from './three.js';
import { GeoBuilder, NATURE, palm } from './models.js';

const TRI = 1, TRIN = 2, QUAD = 3, QUADN = 4, BOX = 5, HEXA = 6, CYL = 7, SPH = 8, MAT = 9, NOMAT = 10, CALL = 11;
// things there are thousands of (palms, rods) go down as one line and are built by their own function again: its
// number, how many words the line has after the first, and how to read it
const SHAPES = [];
export const shape = (id, words, run) => { SHAPES[id] = { words, run }; };
shape(0, 5, (b, N, i) => palm(b, N[i], N[i + 1], N[i + 2], N[i + 3], N[i + 4]));
const cf = (c, f) => { let r, g, b; if (Array.isArray(c)) { r = c[0] & 255; g = c[1] & 255; b = c[2] & 255; } else { r = (c >> 16) & 255; g = (c >> 8) & 255; b = c & 255; } return ((f & 255) << 24 | b << 16 | g << 8 | r) >>> 0; };
const sn = (v) => { const l = 511 / (Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1), q = (x) => { const k = Math.round(x * l); return (k >= -511 && k <= 511 ? k : 0) + 512; }; return (q(v[0]) | q(v[1]) << 10 | q(v[2]) << 20) >>> 0; };

// ===================================================================== writing it down
// Takes the same calls as a GeoBuilder, but notes them instead of making triangles. One word (4 bytes) per number
export class Recorder extends GeoBuilder {
  constructor() { super(); this.k = 0; this.F = null; this.U = null; this.lm = null; this.lk = -1; this.lh = 0; this.lq = new Float64Array(12); this.x0 = this.y0 = this.z0 = 1e9; this.x1 = this.y1 = this.z1 = -1e9; }
  _room(n) {
    if (this.F && this.k + n <= this.F.length) return;
    const F = new Float32Array(Math.max(256, this.k + n, this.F ? Math.ceil(this.F.length * 1.6) : 0)); if (this.F) F.set(this.F.subarray(0, this.k));
    this.F = F; this.U = new Uint32Array(F.buffer);
  }
  // an op with n numbers behind it: where they go. The matrix is only written when it's another one than last time
  _op(head, n) {
    const m = this.mat; this._room(n + 14);
    if (m !== this.lm) {
      this.lm = m;
      if (!m) this.U[this.k++] = NOMAT; else { const e = m.elements, F = this.F; this.U[this.k++] = MAT; F[this.k++] = e[0]; F[this.k++] = e[1]; F[this.k++] = e[2]; F[this.k++] = e[4]; F[this.k++] = e[5]; F[this.k++] = e[6]; F[this.k++] = e[8]; F[this.k++] = e[9]; F[this.k++] = e[10]; F[this.k++] = e[12]; F[this.k++] = e[13]; F[this.k++] = e[14]; }
    }
    this.U[this.k] = head; const at = this.k + 1; this.k = at + n; return at;
  }
  // how far it reaches: a box round a middle point. False if it isn't anywhere (one bad number would spoil the whole piece)
  _ext(x, y, z, a, b, c) {
    const m = this.mat;
    if (m) {
      const e = m.elements, X = e[0] * x + e[4] * y + e[8] * z + e[12], Y = e[1] * x + e[5] * y + e[9] * z + e[13], Z = e[2] * x + e[6] * y + e[10] * z + e[14];
      const A = Math.abs(e[0]) * a + Math.abs(e[4]) * b + Math.abs(e[8]) * c, B = Math.abs(e[1]) * a + Math.abs(e[5]) * b + Math.abs(e[9]) * c, C = Math.abs(e[2]) * a + Math.abs(e[6]) * b + Math.abs(e[10]) * c;
      x = X; y = Y; z = Z; a = A; b = B; c = C;
    }
    if (!(Math.abs(x) + Math.abs(y) + Math.abs(z) + a + b + c < 1e8)) return false;
    if (x - a < this.x0) this.x0 = x - a; if (x + a > this.x1) this.x1 = x + a; if (y - b < this.y0) this.y0 = y - b; if (y + b > this.y1) this.y1 = y + b; if (z - c < this.z0) this.z0 = z - c; if (z + c > this.z1) this.z1 = z + c;
    return true;
  }
  _pts(ps) {
    let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9;
    for (const p of ps) { const x = p[0], y = p[1], z = p[2]; if (!(Math.abs(x) + Math.abs(y) + Math.abs(z) < 1e8)) return false; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    return this._ext((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2);
  }
  _put(at, ps) { const F = this.F; for (const p of ps) { F[at++] = p[0]; F[at++] = p[1]; F[at++] = p[2]; } return at; }

  tri(a, b, c, color, flag = 255) { const p = [a, b, c]; if (!this._pts(p)) return; const at = this._put(this._op(TRI, 10), p); this.U[at] = cf(color, flag); this.n += 3; }
  triN(a, b, c, na, nb, nc, color, flag = 255) { const p = [a, b, c]; if (!this._pts(p)) return; const at = this._put(this._op(TRIN, 13), p), U = this.U; U[at] = sn(na); U[at + 1] = sn(nb); U[at + 2] = sn(nc); U[at + 3] = cf(color, flag); this.n += 3; }
  // (a quad with its back right behind it, like the wires of a fence, is one entry; and three corners say where the fourth is)
  quad(a, b, c, d, color, flag = 255) {
    const p = [a, b, c, d], q = this.lq, f = cf(color, flag); if (!this._pts(p)) return; this.n += 6;
    if (this.k === this.lk && this.mat === this.lm && this.U[this.k - 1] === f) { let same = !(this.U[this.lh] & 16); for (let i = 0; i < 3 && same; i++) same = q[i + 3] === a[i] && q[i] === b[i] && q[i + 9] === c[i] && q[i + 6] === d[i]; if (same) { this.U[this.lh] |= 16; return; } }
    const three = Math.abs(a[0] + c[0] - b[0] - d[0]) + Math.abs(a[1] + c[1] - b[1] - d[1]) + Math.abs(a[2] + c[2] - b[2] - d[2]) < 3e-4, at = this._put(this._op(three ? QUAD | 32 : QUAD, three ? 10 : 13), three ? [a, b, c] : p);
    this.U[at] = f; this.lk = this.k; this.lh = this.k - (three ? 11 : 14); for (let i = 0; i < 3; i++) { q[i] = a[i]; q[i + 3] = b[i]; q[i + 6] = c[i]; q[i + 9] = d[i]; }
  }
  note(id, v, x, y, z, a, b, c, color, flag) {
    if (!this._ext(x, y, z, a, b, c)) return true; const w = SHAPES[id].words; let at = this._op(CALL | id << 4 | NATURE.lod << 8, w); for (const q of v) this.F[at++] = q; if (color !== undefined) this.U[at] = cf(color, flag); this.n += 24; return true;
  }
  quadN(a, b, c, d, na, nb, nc, nd, color, flag = 255) { const p = [a, b, c, d]; if (!this._pts(p)) return; const at = this._put(this._op(QUADN, 17), p), U = this.U; U[at] = sn(na); U[at + 1] = sn(nb); U[at + 2] = sn(nc); U[at + 3] = sn(nd); U[at + 4] = cf(color, flag); this.n += 6; }
  // the six sides of a box: which are there, and which have a colour of their own
  _sides(color, flag, o) {
    const S = this._s || (this._s = { head: 0, n: 0, c: new Uint32Array(5) }), C = S.c; C[0] = cf(color, flag); S.n = 1; S.head = 0;
    if (!o) { S.head = 0b111101 << 4; this.n += 30; return S; }
    const has = (v, d) => (v !== undefined ? v : d), sc = has(o.side, color), sf = has(o.sideFlag, flag), top = cf(has(o.topCol, color), has(o.topFlag, flag)), side = cf(sc, sf), front = cf(has(o.frontCol, sc), has(o.frontFlag, sf)), back = cf(has(o.backCol, sc), has(o.backFlag, sf));
    let h = 0, n = 0; if (o.top !== false) { h |= 1; n++; } if (o.bottom) { h |= 2; n++; } if (o.front !== false) { h |= 4; n++; } if (o.back !== false) { h |= 8; n++; } if (o.right !== false) { h |= 16; n++; } if (o.left !== false) { h |= 32; n++; }
    if (top !== C[0]) { h |= 64; C[S.n++] = top; } if (side !== C[0]) { h |= 128; C[S.n++] = side; } if (front !== side) { h |= 256; C[S.n++] = front; } if (back !== side) { h |= 512; C[S.n++] = back; }
    S.head = h << 4; this.n += n * 6; return S;
  }
  hexa(v, color, flag = 255, o) { if (!this._pts(v)) return; const S = this._sides(color, flag, o); let at = this._put(this._op(HEXA | S.head, 24 + S.n), v); for (let i = 0; i < S.n; i++) this.U[at++] = S.c[i]; }
  box(x, y0, z, sx, sy, sz, color, flag = 255, o) {
    if (!this._ext(x, y0 + sy / 2, z, Math.abs(sx) / 2, Math.abs(sy) / 2, Math.abs(sz) / 2)) return;
    const S = this._sides(color, flag, o); let at = this._op(BOX | S.head, 6 + S.n); const F = this.F; F[at++] = x; F[at++] = y0; F[at++] = z; F[at++] = sx; F[at++] = sy; F[at++] = sz; for (let i = 0; i < S.n; i++) this.U[at++] = S.c[i];
  }
  cyl(x, y, z, r, len, sides, color, flag = 255, axis = 'y', r2 = r, caps = true) {
    if (!(sides > 0)) return; sides = Math.ceil(sides); const q = Math.max(Math.abs(r), Math.abs(r2)), h = Math.abs(len) / 2, m = len / 2, a = axis === 'y' ? 0 : axis === 'x' ? 1 : 2;
    if (!(a === 0 ? this._ext(x, y + m, z, q, h, q) : a === 1 ? this._ext(x + m, y, z, h, q, q) : this._ext(x, y, z + m, q, q, h))) return;
    let at = this._op(CYL | a << 4 | (caps ? 64 : 0) | Math.min(255, sides) << 8, 7); const F = this.F; F[at++] = x; F[at++] = y; F[at++] = z; F[at++] = r; F[at++] = len; F[at++] = r2; this.U[at] = cf(color, flag); this.n += sides * (caps ? 12 : 6);
  }
  sphere(x, y, z, rx, ry, rz, su, sv, color, flag = 255, vFrom = 0, vTo = 1) {
    if (!(su > 0 && sv > 0)) return; su = Math.ceil(su); sv = Math.ceil(sv); if (!this._ext(x, y, z, Math.abs(rx), Math.abs(ry), Math.abs(rz))) return;
    let at = this._op(SPH | Math.min(255, su) << 8 | Math.min(255, sv) << 16, 9); const F = this.F; F[at++] = x; F[at++] = y; F[at++] = z; F[at++] = rx; F[at++] = ry; F[at++] = rz; F[at++] = vFrom; F[at++] = vTo; this.U[at] = cf(color, flag); this.n += su * sv * 6;
  }
  merge(o) { const m = this.mat, P = o.P, C = o.C; this.mat = null; for (let i = 0; i < o.n; i += 3) { const p = (k) => [P[k * 3], P[k * 3 + 1], P[k * 3 + 2]]; this.tri(p(i), p(i + 1), p(i + 2), [C[i * 4], C[i * 4 + 1], C[i * 4 + 2]], C[i * 4 + 3]); } this.mat = m; }
  // done: exactly as long as it needs to be, without the tools
  close() { const F = this.F ? this.F.slice(0, this.k) : new Float32Array(0), r = { F, U: new Uint32Array(F.buffer), x0: this.x0, y0: this.y0, z0: this.z0, x1: this.x1, y1: this.y1, z1: this.z1 }; this.F = this.U = this.lm = this.lq = null; this.stack.length = 0; return r; }
}

// ===================================================================== and turning it back into triangles
// Corners that are shared are stored once (an index says which three make a triangle): a third less to keep and to draw
let P = new Float32Array(3 * 65536), N = new Int8Array(4 * 65536), C = new Uint32Array(65536), I = new Uint32Array(131072), nv = 0, ni = 0;
let M = false, m0 = 1, m1 = 0, m2 = 0, m4 = 0, m5 = 1, m6 = 0, m8 = 0, m9 = 0, m10 = 1, m12 = 0, m13 = 0, m14 = 0, col = 0;
const Q = new Float64Array(24), T = new Float64Array(24), un = new Float64Array(3);
const bigger = (A, n) => { const B = new A.constructor(Math.max(n, A.length * 2)); B.set(A); return B; };
const space = (v, i) => { if (nv + v > C.length) { P = bigger(P, (nv + v) * 3); N = bigger(N, (nv + v) * 4); C = bigger(C, nv + v); } if (ni + i > I.length) I = bigger(I, ni + i); };
// corner k of T from corner (x, y, z), through the matrix
const pt = (k, x, y, z) => { k *= 3; if (M) { T[k] = m0 * x + m4 * y + m8 * z + m12; T[k + 1] = m1 * x + m5 * y + m9 * z + m13; T[k + 2] = m2 * x + m6 * y + m10 * z + m14; } else { T[k] = x; T[k + 1] = y; T[k + 2] = z; } };
let nx = 0, ny = 0, nz = 0;
// which way the triangle of corners a, b, c faces. False when it has no surface
const face = (a, b, c) => {
  a *= 3; b *= 3; c *= 3; const ax = T[a], ay = T[a + 1], az = T[a + 2], x1 = T[b] - ax, y1 = T[b + 1] - ay, z1 = T[b + 2] - az, x2 = T[c] - ax, y2 = T[c + 1] - ay, z2 = T[c + 2] - az, X = y1 * z2 - z1 * y2, Y = z1 * x2 - x1 * z2, Z = x1 * y2 - y1 * x2, l = X * X + Y * Y + Z * Z;
  if (!(l >= 1e-12)) return false; const q = 127 / Math.sqrt(l); nx = Math.round(X * q); ny = Math.round(Y * q); nz = Math.round(Z * q); return true;
};
const vert = (k) => { k *= 3; const o = nv * 3, n = nv * 4; P[o] = T[k]; P[o + 1] = T[k + 1]; P[o + 2] = T[k + 2]; N[n] = nx; N[n + 1] = ny; N[n + 2] = nz; C[nv] = col; return nv++; };
const smooth = (x, y, z) => { if (M) { const X = m0 * x + m4 * y + m8 * z, Y = m1 * x + m5 * y + m9 * z, Z = m2 * x + m6 * y + m10 * z; x = X; y = Y; z = Z; } const l = 127 / (Math.sqrt(x * x + y * y + z * z) || 1); nx = Math.round(x * l) || 0; ny = Math.round(y * l) || 0; nz = Math.round(z * l) || 0; };
const packed = (u) => { un[0] = (u & 1023) - 512; un[1] = (u >>> 10 & 1023) - 512; un[2] = (u >>> 20 & 1023) - 512; smooth(un[0], un[1], un[2]); };
const flat3 = (a, b, c) => { if (!face(a, b, c)) return; space(3, 3); const i = vert(a); vert(b); vert(c); I[ni++] = i; I[ni++] = i + 1; I[ni++] = i + 2; };
const flat4 = (a, b, c, d) => {
  const ok = face(a, b, c), x = nx, y = ny, z = nz;
  if (!ok) { flat3(a, c, d); return; } if (!face(a, c, d)) { flat3(a, b, c); return; }
  if (nx !== x || ny !== y || nz !== z) { flat3(a, b, c); flat3(a, c, d); return; } // (a bent one)
  space(4, 6); const i = vert(a); vert(b); vert(c); vert(d); I[ni++] = i; I[ni++] = i + 1; I[ni++] = i + 2; I[ni++] = i; I[ni++] = i + 2; I[ni++] = i + 3;
};
const quadI = (a, b, c, d) => { I[ni++] = a; I[ni++] = b; I[ni++] = c; I[ni++] = a; I[ni++] = c; I[ni++] = d; };

function sides(h, U, at) { // the corners are in T, 0..3 the bottom and 4..7 the top
  h >>= 4; const main = U[at++], top = h & 64 ? U[at++] : main, side = h & 128 ? U[at++] : main, front = h & 256 ? U[at++] : side, back = h & 512 ? U[at++] : side;
  if (h & 1) { col = top; flat4(7, 6, 5, 4); } if (h & 2) { col = main; flat4(0, 1, 2, 3); } if (h & 4) { col = front; flat4(3, 2, 6, 7); } if (h & 8) { col = back; flat4(1, 0, 4, 5); } col = side; if (h & 16) flat4(2, 1, 5, 6); if (h & 32) flat4(0, 3, 7, 4);
  return at;
}
function round(h, x, y, z, r, len, r2) {
  const ax = h >> 4 & 3, caps = h & 64, n = h >> 8 & 255, rev = ax === 0, TAU = Math.PI * 2;
  const put = (k, ca, sa, t, rr) => { if (ax === 0) pt(k, x + ca * rr, y + t, z + sa * rr); else if (ax === 1) pt(k, x + t, y + ca * rr, z + sa * rr); else pt(k, x + ca * rr, y + sa * rr, z + t); };
  if (n < 7) {
    for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b); put(0, ca, sa, 0, r); put(1, cb, sb, 0, r); put(2, cb, sb, len, r2); put(3, ca, sa, len, r2); if (rev) flat4(0, 3, 2, 1); else flat4(0, 1, 2, 3); }
  } else {
    space(n * 2 + 2, n * 6); const s = nv, sl = (r - r2) / (Math.abs(len) || 1);
    for (let i = 0; i <= n; i++) { const a = i / n * TAU, ca = Math.cos(a), sa = Math.sin(a); if (ax === 0) smooth(ca, sl, sa); else if (ax === 1) smooth(sl, ca, sa); else smooth(ca, sa, sl); put(0, ca, sa, 0, r); vert(0); put(0, ca, sa, len, r2); vert(0); }
    for (let i = 0; i < n; i++) { const b = s + i * 2; if (rev) quadI(b, b + 1, b + 3, b + 2); else quadI(b, b + 2, b + 3, b + 1); }
  }
  if (caps) for (let e = 0; e < 2; e++) { // (a cone's tip has none)
    const t = e ? len : 0, rr = e ? r2 : r; if (!(rr > 0) && (e || !rr)) continue; const up = rev === !e; // which way round the corners go
    put(0, 0, 0, t, 0); put(1, 1, 0, t, rr); put(2, Math.cos(TAU / n), Math.sin(TAU / n), t, rr); if (!(up ? face(0, 1, 2) : face(0, 2, 1))) continue;
    space(n + 1, n * 3); const s = vert(0); for (let i = 0; i < n; i++) { const a = i / n * TAU; put(1, Math.cos(a), Math.sin(a), t, rr); vert(1); }
    for (let i = 0; i < n; i++) { const a = s + 1 + i, b = s + 1 + (i + 1) % n; I[ni++] = s; I[ni++] = up ? a : b; I[ni++] = up ? b : a; }
  }
}
function ball(h, x, y, z, rx, ry, rz, v0, v1) {
  const su = h >> 8 & 255, sv = h >> 16 & 255, TAU = Math.PI * 2, at = (k, i, j) => { const u = i / su * TAU, v = (v0 + j / sv * (v1 - v0)) * Math.PI, s = Math.sin(v); Q[0] = s * Math.cos(u); Q[1] = Math.cos(v); Q[2] = s * Math.sin(u); pt(k, x + Q[0] * rx, y + Q[1] * ry, z + Q[2] * rz); };
  if (su < 7) { for (let i = 0; i < su; i++) for (let j = 0; j < sv; j++) { at(0, i, j); at(1, i + 1, j); at(2, i + 1, j + 1); at(3, i, j + 1); flat4(0, 1, 2, 3); } return; }
  space((su + 1) * (sv + 1), su * sv * 6); const s = nv, w = sv + 1;
  for (let i = 0; i <= su; i++) for (let j = 0; j <= sv; j++) { at(0, i, j); smooth(Q[0] / rx, Q[1] / ry, Q[2] / rz); vert(0); }
  for (let i = 0; i < su; i++) for (let j = 0; j < sv; j++) { const a = s + i * w + j; quadI(a, a + w, a + w + 1, a + 1); }
}

class Plain extends Recorder { note() { return false; } }
const tmp = new Plain();
function call(h, F, U, a) {
  const S = SHAPES[h >> 4 & 15], lod = NATURE.lod; NATURE.lod = h >> 8 & 3; tmp.k = 0; tmp.lk = -1; S.run(tmp, F, a, U[a + S.words - 1]); NATURE.lod = lod;
  make({ rec: { F: tmp.F.subarray(0, tmp.k), U: tmp.U }, at: 0 }); return a + S.words;
}

// one piece at a time, for as long as it's allowed to take: { rec, at, m } remembers where it was
export function begin(rec) { nv = ni = 0; M = false; return { rec, at: 0 }; }
export function make(job, until = Infinity) {
  const { F, U } = job.rec, end = F.length; let a = job.at, n = 0;
  while (a < end) {
    if (++n > 96) { n = 0; if (performance.now() > until) { job.at = a; return false; } }
    const h = U[a++];
    switch (h & 15) {
      case MAT: M = true; m0 = F[a]; m1 = F[a + 1]; m2 = F[a + 2]; m4 = F[a + 3]; m5 = F[a + 4]; m6 = F[a + 5]; m8 = F[a + 6]; m9 = F[a + 7]; m10 = F[a + 8]; m12 = F[a + 9]; m13 = F[a + 10]; m14 = F[a + 11]; a += 12; break;
      case NOMAT: M = false; break;
      case BOX: {
        const x = F[a], y0 = F[a + 1], z = F[a + 2], hx = F[a + 3] / 2, y1 = y0 + F[a + 4], hz = F[a + 5] / 2, x0 = x - hx, x1 = x + hx, z0 = z - hz, z1 = z + hz;
        pt(0, x0, y0, z0); pt(1, x1, y0, z0); pt(2, x1, y0, z1); pt(3, x0, y0, z1); pt(4, x0, y1, z0); pt(5, x1, y1, z0); pt(6, x1, y1, z1); pt(7, x0, y1, z1); a = sides(h, U, a + 6); break;
      }
      case HEXA: for (let i = 0; i < 8; i++, a += 3) pt(i, F[a], F[a + 1], F[a + 2]); a = sides(h, U, a); break;
      case QUAD: for (let i = 0; i < (h & 32 ? 3 : 4); i++, a += 3) pt(i, F[a], F[a + 1], F[a + 2]); if (h & 32) for (let i = 0; i < 3; i++) T[9 + i] = T[i] + T[6 + i] - T[3 + i]; col = U[a++]; flat4(0, 1, 2, 3); if (h & 16) flat4(1, 0, 3, 2); break;
      case CALL: a = call(h, F, U, a); break;
      case TRI: for (let i = 0; i < 3; i++, a += 3) pt(i, F[a], F[a + 1], F[a + 2]); col = U[a++]; flat3(0, 1, 2); break;
      case QUADN: { for (let i = 0; i < 4; i++, a += 3) pt(i, F[a], F[a + 1], F[a + 2]); col = U[a + 4]; space(4, 6); const i = nv; for (let k = 0; k < 4; k++) { packed(U[a + k]); vert(k); } a += 5; quadI(i, i + 1, i + 2, i + 3); break; }
      case TRIN: { for (let i = 0; i < 3; i++, a += 3) pt(i, F[a], F[a + 1], F[a + 2]); col = U[a + 3]; space(3, 3); const i = nv; for (let k = 0; k < 3; k++) { packed(U[a + k]); vert(k); } a += 4; I[ni++] = i; I[ni++] = i + 1; I[ni++] = i + 2; break; }
      case CYL: col = U[a + 6]; round(h, F[a], F[a + 1], F[a + 2], F[a + 3], F[a + 4], F[a + 5]); a += 7; break;
      case SPH: col = U[a + 8]; ball(h, F[a], F[a + 1], F[a + 2], F[a + 3], F[a + 4], F[a + 5], F[a + 6], F[a + 7]); a += 9; break;
      default: console.error('stream: lost its place', a, h); a = end;
    }
  }
  return true;
}
const drop = function () { this.array = null; }; // (the graphics chip has it now)
export function finish(rec) {
  const g = new THREE.BufferGeometry(), at = (n, a, s, norm) => { const b = new THREE.BufferAttribute(a, s, norm); b.onUpload(drop); g.setAttribute(n, b); return a.byteLength; };
  let bytes = at('position', P.slice(0, nv * 3), 3, false) + at('normal', N.slice(0, nv * 4), 4, true) + at('col', new Uint8Array(C.buffer.slice(0, nv * 4)), 4, true);
  const ix = nv > 65535 ? I.slice(0, ni) : Uint16Array.from(I.subarray(0, ni)); g.setIndex(new THREE.BufferAttribute(ix, 1)); g.index.onUpload(drop); bytes += ix.byteLength;
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3((rec.x0 + rec.x1) / 2, (rec.y0 + rec.y1) / 2, (rec.z0 + rec.z1) / 2), Math.hypot(rec.x1 - rec.x0, rec.y1 - rec.y0, rec.z1 - rec.z0) / 2);
  return { g, bytes };
}

// ===================================================================== which pieces are there
const NONE = new THREE.BufferGeometry();
export class Stream {
  // cap: how much may stay on the graphics chip once you've left it behind. slice: ms per frame for making new pieces
  constructor(city, phone) { this.city = city; this.items = []; this.bytes = 0; this.notes = 0; this.cap = (phone ? 90 : 380) * 1e6; this.slice = phone ? 3 : 5; this.job = null; this.fresh = []; this.f = 0; this.hurry = 0; this.px = this.pz = 1e9; this.todo = []; }
  // kind: b the city itself, d small things, g glass, i what's inside
  add(mesh, rec, kind, cx, cz) { mesh.geometry = NONE; mesh.visible = false; this.notes += rec.F.byteLength; this.items.push({ mesh, rec, kind, cx, cz, g: null, bytes: 0, used: 0, d: 0 }); }
  done(it) {
    const { g, bytes } = finish(it.rec); it.g = g; it.bytes = bytes; this.bytes += bytes; it.mesh.geometry = g; it.mesh.visible = it.d <= 0;
    it.mesh.frustumCulled = false; this.fresh.push(it.mesh); // (drawn once wherever you look, so it's on the chip and out of memory)
  }
  shown() { if (this.fresh.length) { for (const m of this.fresh) m.frustumCulled = true; this.fresh.length = 0; } } // (render.js: they've been drawn)
  now(it) { if (this.job) { make(this.job); const j = this.job; this.job = null; this.done(j.it); } if (it.g) return; const j = begin(it.rec); make(j); this.done(it); }
  free(it) { it.g.dispose(); it.g = null; it.mesh.geometry = NONE; it.mesh.visible = false; this.bytes -= it.bytes; it.bytes = 0; }
  // every frame, from where the camera is. all: don't leave anything for later (behind the loading screen)
  update(cam, all) {
    const C = this.city, jump = Math.hypot(cam.x - this.px, cam.z - this.pz); this.px = cam.x; this.pz = cam.z; this.f++;
    if (jump > 90) this.hurry = 40; else if (this.hurry > 0) this.hurry--;
    const near = this.hurry ? 240 : 70, todo = this.todo, fw = this.view ? this.view.matrixWorld.elements : null; todo.length = 0;
    for (const it of this.items) {
      const r = it.rec; let d;
      if (it.kind === 'b') d = Math.hypot(Math.max(r.x0 - cam.x, 0, cam.x - r.x1), Math.max(r.z0 - cam.z, 0, cam.z - r.z1)) - C.q.draw;
      else d = Math.hypot(it.cx - cam.x, it.cz - cam.z) - (it.kind === 'i' ? C.interiorDist : C.detailDist);
      it.d = d; if (it.g) it.mesh.visible = d <= 0;
      if (d > 90) continue; it.used = this.f; if (it.g) continue;
      // the closest first, and what's in front of you before what's behind you
      const reach = it.kind === 'b' ? C.q.draw : it.kind === 'i' ? C.interiorDist : C.detailDist, away = d + reach, ahead = fw && (it.cx - cam.x) * -fw[8] + (it.cz - cam.z) * -fw[10] > -100;
      it.p = away * (ahead ? 1 : 2.2); it.must = all || (d <= 0 && away < near); todo.push(it);
    }
    if (todo.length || this.job) {
      todo.sort((a, b) => b.must - a.must || a.p - b.p); let i = 0; while (i < todo.length && todo[i].must) this.now(todo[i++]);
      const until = performance.now() + (this.hurry ? this.slice * 3 : this.slice);
      while (this.job || i < todo.length) { if (!this.job) { while (i < todo.length && todo[i].g) i++; if (i >= todo.length) break; const it = todo[i++]; this.job = begin(it.rec); this.job.it = it; } if (!make(this.job, until)) break; const j = this.job; this.job = null; this.done(j.it); if (performance.now() > until) break; }
    }
    if (this.bytes > this.cap && this.f % 20 === 0) { const old = this.items.filter((it) => it.g && it.d > 160).sort((a, b) => a.used - b.used); for (const it of old) { if (this.bytes <= this.cap) break; this.free(it); } }
  }
}
