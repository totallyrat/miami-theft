// Every sound in the game, built from nothing: no recordings, nothing to download. Each one is calculated once, in layers
// (a gunshot is a crack, a blast, a thump, the metal of the slide and the echo of the street), and kept in memory; playing
// it afterwards costs next to nothing. This file knows no browser things, so it runs in a worker (synthworker.js) beside
// the game. render('pistol', 2) gives { ch: [left, right?], sr, loop?: [from, to] }.
export const SR = 32000;
const TAU = Math.PI * 2, { sin, cos, exp, tanh, abs, max, min, floor, pow, sqrt, round } = Math;
let seed = 1;
const reseed = (s) => { let h = 11; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 2147483646; seed = h + 1; };
const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647, N = () => R() * 2 - 1, rr = (a, b) => a + R() * (b - a);
const B = (s) => new Float32Array(max(1, round(s * SR)));

// ---------------------------------------------------------------- the workshop
class Bq {
  constructor(t, f, q = 0.7, db = 0) { this.t = t; this.x1 = this.x2 = this.y1 = this.y2 = 0; this.q = q; this.db = db; this.set(f); }
  set(f) {
    const w = TAU * max(10, min(f, SR * 0.46)) / SR, c = cos(w), s = sin(w), al = s / (2 * this.q); let b0, b1, b2, a0 = 1 + al, a2 = 1 - al;
    if (this.t === 'lp') { b1 = 1 - c; b0 = b2 = b1 / 2; } else if (this.t === 'hp') { b1 = -(1 + c); b0 = b2 = -b1 / 2; } else if (this.t === 'bp') { b0 = al; b1 = 0; b2 = -al; }
    else { const A = pow(10, this.db / 40); b0 = 1 + al * A; b1 = -2 * c; b2 = 1 - al * A; a0 = 1 + al / A; a2 = 1 - al / A; }
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = -2 * c / a0; this.a2 = a2 / a0;
  }
  run(x) { const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2; this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y; return y; }
}
const fl = (b, t, f, q, db) => { const fn = typeof f === 'function', F = new Bq(t, fn ? f(0) : f, q, db); for (let i = 0; i < b.length; i++) { if (fn && !(i & 31)) F.set(f(i / SR)); b[i] = F.run(b[i]); } return b; };
const mix = (d, s, g = 1, at = 0) => { const o = round(at * SR), n = min(s.length, d.length - o); for (let i = max(0, -o); i < n; i++) d[o + i] += s[i] * g; return d; };
const env = (b, f) => { for (let i = 0; i < b.length; i++) b[i] *= f(i / SR); return b; };
const gain = (b, g) => { for (let i = 0; i < b.length; i++) b[i] *= g; return b; };
const drive = (b, k) => { const m = 1 / tanh(k); for (let i = 0; i < b.length; i++) b[i] = tanh(b[i] * k) * m; return b; };
const nz = (len, tau = 1e9, atk = 0) => { const b = B(len); for (let i = 0; i < b.length; i++) { const t = i / SR; b[i] = N() * exp(-t / tau) * (atk ? min(1, t / atk) : 1); } return b; };
const brown = (len) => { const b = B(len); let y = 0; for (let i = 0; i < b.length; i++) { y = y * 0.992 + N() * 0.09; b[i] = y; } return b; };
const sw = (len, f0, f1, tf, ta, atk = 0.0008) => { const b = B(len); let p = 0; for (let i = 0; i < b.length; i++) { const t = i / SR; p += TAU * (f1 + (f0 - f1) * exp(-t / tf)) / SR; b[i] = sin(p) * exp(-t / ta) * min(1, t / atk); } return b; };
const modal = (len, M, atk = 0.0004) => { const b = B(len); for (const [f, tau, a] of M) { if (f > SR * 0.46) continue; const w = TAU * f / SR, d = exp(-1 / (tau * SR)); let g = a, p = 0; for (let i = 0; i < b.length; i++) { b[i] += sin(p) * g * min(1, i / (atk * SR)); p += w; g *= d; } } return b; };
const peak = (b) => { let m = 0; for (let i = 0; i < b.length; i++) { const v = abs(b[i]); if (v > m) m = v; } return m || 1; };
const fin = (b, p = 0.9, fade = 0.012) => { fl(b, 'hp', 22, 0.7); const g = p / peak(b), n = min(b.length, round(fade * SR)); for (let i = 0; i < b.length; i++) b[i] *= g; for (let i = 0; i < n; i++) b[b.length - 1 - i] *= i / n; return b; };
const fin2 = (l, r, p = 0.9, fade = 0.02) => { const k = max(peak(l), peak(r)); fin(l, p * peak(l) / k, fade); fin(r, p * peak(r) / k, fade); return [l, r]; };
// make [a, b) of a buffer go round without a seam: the end melts into what comes just before a
const seam = (b, a, e, x) => { const A = round(a * SR), E = min(b.length, round(e * SR)), X = min(round(x * SR), A); for (let i = 0; i < X; i++) { const k = i / X; b[E - X + i] = b[E - X + i] * sqrt(1 - k) + b[A - X + i] * sqrt(k); } return b.subarray(0, E); };
const looped = (ch, a, e, x) => ({ ch: ch.map((b) => new Float32Array(seam(b, a, e, x))), loop: [a, e] });
// waves without the harsh ringing of naive ones: as many harmonics as fit
const TB = new Map();
const table = (kind, f) => {
  const h = max(1, min(70, floor(SR * 0.42 / f))), k = kind + h; let t = TB.get(k); if (t) return t;
  t = new Float32Array(2049); for (let n = 1; n <= h; n++) { const s = n === 1 ? 1 : sin(Math.PI * n / (h + 1)) / (Math.PI * n / (h + 1)), a = kind === 'saw' ? s / n : kind === 'sq' ? (n % 2 ? s / n : 0) : kind === 'tri' ? (n % 2 ? (n % 4 === 1 ? 1 : -1) / (n * n) : 0) : s / n * sin(Math.PI * n * 0.22); if (a) for (let i = 0; i < 2049; i++) t[i] += a * sin(TAU * n * i / 2048); }
  const m = peak(t); for (let i = 0; i < 2049; i++) t[i] /= m; TB.set(k, t); return t;
};
// o: { g, vib, rate, late (when the vibrato comes in), drift, ph }
const osc = (b, kind, f, o = {}) => {
  const t = table(kind, f), g = o.g === undefined ? 1 : o.g, rate = o.rate || 5.2, vp = R() * TAU, dr = o.drift || 0; let p = (o.ph === undefined ? R() : o.ph) * 2048, inc = f * 2048 / SR, d = 0;
  for (let i = 0; i < b.length; i++) { if (!(i & 63)) { d += (N() * dr - d) * 0.02; const s = i / SR; inc = f * 2048 / SR * (1 + d + (o.vib || 0) * min(1, s / (o.late || 0.01)) * sin(vp + TAU * rate * s) + (o.bend ? o.bend(s) : 0)); } const q = floor(p), fr = p - q; b[i] += (t[q] + (t[q + 1] - t[q]) * fr) * g; p += inc; while (p >= 2048) p -= 2048; }
  return b;
};
const hz = (m) => 440 * pow(2, (m - 69) / 12), cents = (c) => pow(2, c / 1200);
// a plucked string: a loop of noise that dulls as it goes round
const string = (len, f, o = {}) => {
  const b = B(len), P = SR / f, n = floor(P - 0.5), fr = P - 0.5 - n, L = new Float32Array(n + 2), dec = pow(0.001, 1 / (f * (o.t60 || 3))); let lp = 0, y1 = 0, x1 = 0;
  for (let i = 0; i < L.length; i++) { lp += (N() - lp) * (o.pick || 0.6); L[i] = lp; } const pp = floor(n * (o.pos || 0.2)); for (let i = L.length - 1; i >= pp; i--) L[i] -= L[i - pp] * 0.8; // (where you pluck it)
  const c = (1 - fr) / (1 + fr), S = o.soft === undefined ? 0.5 : o.soft; let k = 0, z = 0; const len2 = n + 1;
  for (let i = 0; i < b.length; i++) { const x = L[k], a = x * (1 - S) + z * S; z = x; const y = c * a + x1 - c * y1; x1 = a; y1 = y; L[k] = y * dec; b[i] = x; k = (k + 1) % len2; }
  return b;
};
// somebody's voice: a buzzing throat through the shape of a mouth
const voice = (len, f0, F, o = {}) => { const s = osc(B(len), 'saw', f0, { vib: o.vib || 0.012, rate: 6.5, drift: 0.05, bend: o.bend }), b = B(len); mix(s, nz(len), o.air || 0.12); for (const [f, q, g] of F) mix(b, fl(new Float32Array(s), 'bp', f, q), g); return b; };
const AH = [[780, 7, 1], [1250, 9, 0.6], [2750, 10, 0.28]], OH = [[480, 7, 1], [860, 8, 0.6], [2500, 10, 0.12]], EH = [[560, 7, 1], [1800, 10, 0.5], [2600, 10, 0.3]];
const chirp = (len, f0, f1, a = 0.004) => { const b = B(len); let p = 0; for (let i = 0; i < b.length; i++) { const k = i / b.length; p += TAU * (f0 + (f1 - f0) * k) / SR; b[i] = sin(p) * min(1, i / (a * SR)) * (1 - k); } return b; };
const pan2 = (L, Q, s, g, p, at = 0) => { mix(L, s, g * cos((p + 1) * Math.PI / 4), at); mix(Q, s, g * sin((p + 1) * Math.PI / 4), at); };

// ---------------------------------------------------------------- guns
// ck: the crack (s) · bt/hi/lo/ft: the blast, how long and how bright · f0/f1/th: the thump · dr: how hard it's pushed
const gun = (o) => () => {
  const len = o.len || 0.4, b = B(len), j = rr(0.93, 1.07);
  mix(b, fl(nz(0.03, o.ck), 'hp', 1700), o.cg || 1.1); mix(b, fl(nz(len, o.bt * j), 'lp', (t) => o.lo + (o.hi * j - o.lo) * exp(-t / o.ft), 0.9), o.bg || 1); mix(b, sw(0.32, o.f0 * j, o.f1, 0.02, o.th), o.tg || 1);
  drive(b, o.dr || 2.6); fl(b, 'pk', 2600, 0.8, 4);
  for (const [at, f, g] of o.mech || []) { const m = modal(0.07, [[f * j, 0.012, 1], [f * 1.51, 0.009, 0.8], [f * 2.27, 0.006, 0.6], [f * 3.1, 0.004, 0.5]]); mix(m, fl(nz(0.02, 0.003), 'hp', 2500), 0.6); mix(b, m, g, at * j); }
  return [fin(b)];
};
// what the street gives back: a slap off the nearest walls, then further and duller, then a long breath
const echo = (o) => () => {
  const L = B(o.len), Q = B(o.len), src = fl(nz(0.09, 0.018), 'lp', o.f, 0.7);
  for (const S of [L, Q]) { for (let i = 0, t = o.first; t < o.len * 0.75; i++, t *= rr(1.28, 1.55)) { const s = fl(new Float32Array(src), 'lp', o.f * pow(0.72, i), 0.7); mix(S, s, pow(o.k, i) * rr(0.7, 1), t); } mix(S, env(fl(nz(o.len, o.tau), 'lp', (t) => o.f * 0.5 * exp(-t * 1.6) + 160, 0.6), (t) => min(1, t / 0.03)), o.wash); }
  return fin2(L, Q, 0.8, 0.1);
};
const click = (f, tau, g = 1) => { const b = modal(0.09, [[f, tau, 1], [f * 1.47, tau * 0.7, 0.7], [f * 2.09, tau * 0.5, 0.5], [f * 2.93, tau * 0.35, 0.4]]); mix(b, fl(nz(0.03, 0.003), 'hp', 1800), 0.8); return gain(b, g); };
const crunch = (len, hits, lo, hi, glass) => { // bent metal: a lot of small hits on odd-shaped plates over one big shove
  const b = B(len); mix(b, sw(0.4, 130, 42, 0.03, 0.09), 1.2); mix(b, fl(nz(len, 0.06), 'lp', (t) => 2600 * exp(-t * 14) + 260), 1);
  for (let i = 0; i < hits; i++) { const at = pow(R(), 1.8) * len * 0.5, f = rr(lo, hi); mix(b, modal(0.22, [[f, rr(0.02, 0.07), 1], [f * rr(1.3, 1.6), rr(0.01, 0.05), 0.7], [f * rr(2.1, 2.7), 0.02, 0.5]]), rr(0.1, 0.4), at); mix(b, fl(nz(0.05, 0.01), 'bp', f * 2.2, 0.8), rr(0.1, 0.45), at); }
  drive(b, 1.8); for (let i = 0; i < glass; i++) mix(b, modal(0.12, [[rr(3200, 8200), rr(0.015, 0.05), 1]]), rr(0.03, 0.1), 0.04 + pow(R(), 1.4) * (len - 0.2)); return [fin(b)];
};
const step = (f) => () => { const b = B(0.22); f(b, rr(0.88, 1.14)); return [fin(b, 0.8)]; };
const grains = (b, n, len, make, g0, g1) => { for (let i = 0; i < n; i++) mix(b, make(), rr(g0, g1), R() * len); return b; };
const boom = (len, f, sub, debris) => () => {
  const L = B(len), Q = B(len), core = B(len); mix(core, fl(nz(0.05, 0.004), 'hp', 900), 1.2); mix(core, sw(len, 105, 27, 0.09, sub), 1.5); drive(core, 1.6);
  for (const S of [L, Q]) { mix(S, core); mix(S, drive(fl(nz(len, len * 0.2), 'lp', (t) => f * exp(-t * 5) + 90, 0.7), 2.4), 0.95); mix(S, fl(nz(len, len * 0.33, 0.05), 'lp', (t) => 700 * exp(-t * 1.4) + 60, 0.6), 0.8); grains(S, debris, len * 0.7, () => { const q = B(0.1); mix(q, fl(nz(0.08, rr(0.004, 0.02)), 'bp', rr(500, 3800), 1.2)); return q; }, 0.05, 0.3); }
  return fin2(L, Q, 0.95, 0.2);
};

// ---------------------------------------------------------------- the list: [how many versions, how to make one]
const bell = (f, tau, len = tau * 3) => modal(len, [[f, tau, 1], [f * 2.01, tau * 0.6, 0.45], [f * 3.02, tau * 0.3, 0.22], [f * 4.21, tau * 0.18, 0.14], [f * 5.4, tau * 0.1, 0.08]]);
const wood = (f, tau = 0.09, len = 0.5) => { const b = modal(len, [[f, tau, 1], [f * 3.93, tau * 0.35, 0.3], [f * 9.2, tau * 0.12, 0.12]]); mix(b, fl(nz(0.01, 0.002), 'lp', 3500), 0.25); return b; };
const seq = (len, list, p = 0.8) => { const L = B(len), Q = B(len); for (const [at, s, g, pn] of list) pan2(L, Q, s, g, pn || 0, at); return fin2(L, Q, p, 0.06); };
const hall = (ch, k = 0.35, tau = 0.5, f = 3200) => { const n = ch[0].length, out = ch.map((c) => new Float32Array(c)); for (let j = 0; j < ch.length; j++) { let t = rr(0.011, 0.019), g = k; while (t < tau * 3 && round(t * SR) < n) { mix(out[j], fl(new Float32Array(ch[(j + (R() > 0.5 ? 1 : 0)) % ch.length]), 'lp', f * exp(-t * 1.2) + 300), g * exp(-t / tau) * (R() > 0.5 ? 1 : -1), t); t += rr(0.03, 0.075) + t * 0.12; } } return out; };
const chordSt = (len, notes, f) => { const L = B(len), Q = B(len); notes.forEach((m, i) => { const p = notes.length > 1 ? i / (notes.length - 1) * 1.4 - 0.7 : 0; for (const d of [-7, 0, 8]) pan2(L, Q, f(hz(m) * cents(d + rr(-2, 2)), len), 0.4, p + d * 0.03); }); return [L, Q]; };
const brassy = (f, len) => { const b = osc(B(len), 'saw', f, { vib: 0.003, rate: 5, late: 0.4, drift: 0.01 }); return env(fl(b, 'lp', (t) => min(6500, f * (1.6 + 7 * min(1, t / 0.05) * exp(-t * 2.2)) + 200), 0.9), (t) => min(1, t / 0.018) * exp(-t * 1.5)); };

const SFX = {
  pistol: [4, gun({ ck: 0.0011, bt: 0.028, hi: 9500, lo: 700, ft: 0.018, f0: 210, f1: 62, th: 0.045, dr: 3, mech: [[0.038, 2100, 0.1], [0.071, 1650, 0.08]] })],
  smg: [4, gun({ len: 0.24, ck: 0.0008, bt: 0.017, hi: 10500, lo: 1100, ft: 0.012, f0: 240, f1: 88, th: 0.026, tg: 0.7, dr: 2.6, mech: [[0.028, 2700, 0.12]] })],
  rifle: [4, gun({ len: 0.34, ck: 0.0016, cg: 1.5, bt: 0.032, hi: 11000, lo: 620, ft: 0.016, f0: 185, f1: 52, th: 0.05, tg: 1.2, dr: 3.6, mech: [[0.034, 1900, 0.1], [0.058, 2500, 0.07]] })],
  shotgun: [3, gun({ len: 0.62, ck: 0.0014, bt: 0.07, hi: 7200, lo: 420, ft: 0.04, f0: 150, f1: 38, th: 0.095, tg: 1.5, bg: 1.2, dr: 3.8 })],
  cannon: [2, () => { const b = gun({ len: 1.1, ck: 0.002, bt: 0.13, hi: 4200, lo: 200, ft: 0.07, f0: 110, f1: 28, th: 0.24, tg: 1.8, dr: 3.6 })(); return b; }],
  // with a suppressor: hardly a crack, a breath of gas, and mostly the gun's own working
  hush: [3, gun({ len: 0.22, ck: 0.0005, cg: 0.28, bt: 0.022, bg: 0.75, hi: 2600, lo: 420, ft: 0.02, f0: 150, f1: 70, th: 0.02, tg: 0.3, dr: 1.3, mech: [[0.024, 2300, 0.34], [0.052, 1750, 0.26]] })],
  hush2: [3, gun({ len: 0.28, ck: 0.0006, cg: 0.34, bt: 0.034, bg: 0.85, hi: 2100, lo: 320, ft: 0.03, f0: 130, f1: 52, th: 0.032, tg: 0.45, dr: 1.4, mech: [[0.03, 1900, 0.3], [0.062, 2400, 0.22]] })],
  rocket: [2, () => { const b = B(1.5); mix(b, gun({ ck: 0.002, bt: 0.05, hi: 3600, lo: 300, ft: 0.05, f0: 120, f1: 40, th: 0.08 })()[0], 0.7); mix(b, env(fl(nz(1.5), 'bp', (t) => 520 + 1500 * exp(-t * 2.6), 0.7), (t) => min(1, t / 0.05) * exp(-t * 2.3)), 1.4); return [fin(drive(b, 1.6))]; }],
  gunfar: [3, () => { const L = B(1.4), Q = B(1.4), s = fl(mix(nz(0.3, 0.03), sw(0.3, 150, 60, 0.02, 0.06), 1.2), 'lp', 1100); for (const S of [L, Q]) { mix(S, s); mix(S, env(fl(nz(1.4, 0.32), 'lp', (t) => 900 * exp(-t * 2) + 140), (t) => min(1, t / 0.02)), 0.5); mix(S, s, 0.35, rr(0.16, 0.24)); mix(S, s, 0.18, rr(0.36, 0.5)); } return fin2(L, Q, 0.8, 0.2); }],
  tailcity: [3, echo({ len: 1.5, first: 0.055, f: 3400, k: 0.66, tau: 0.3, wash: 0.55 })],
  tailroom: [2, echo({ len: 0.55, first: 0.009, f: 4600, k: 0.76, tau: 0.1, wash: 0.9 })],
  tailopen: [2, echo({ len: 1.9, first: 0.21, f: 1500, k: 0.6, tau: 0.5, wash: 0.5 })],
  explosion: [3, boom(2.8, 5200, 0.5, 60)], explofar: [2, () => { const [L, Q] = boom(2.6, 900, 0.6, 0)(); fl(L, 'lp', 420); fl(Q, 'lp', 420); return fin2(L, Q, 0.8, 0.3); }],
  shell: [4, () => { const b = B(0.55), f = rr(3300, 4300); let t = 0, g = 1; for (let i = 0; i < 5; i++) { mix(b, modal(0.12, [[f, 0.03, 1], [f * 1.62, 0.02, 0.7], [f * 2.3, 0.012, 0.5]]), g, t); t += rr(0.06, 0.11) * pow(0.8, i); g *= 0.55; } return [fin(b, 0.6)]; }],
  dry: [1, () => [fin(mix(B(0.12), click(1500, 0.01)), 0.6)]],
  magout: [2, () => { const b = B(0.24); mix(b, click(900, 0.014), 0.8); mix(b, fl(nz(0.1, 0.03), 'bp', 2400, 1.2), 0.4, 0.03); mix(b, click(620, 0.02), 0.5, 0.11); return [fin(b, 0.7)]; }],
  magin: [2, () => { const b = B(0.24); mix(b, fl(nz(0.06, 0.02), 'bp', 1900, 1), 0.35); mix(b, click(760, 0.018), 1, 0.055); mix(b, sw(0.08, 190, 90, 0.02, 0.02), 0.7, 0.055); return [fin(b, 0.8)]; }],
  slide: [2, () => { const b = B(0.3); mix(b, click(1500, 0.012), 0.7); mix(b, fl(nz(0.07, 0.025), 'bp', 3100, 1.5), 0.35, 0.015); mix(b, click(1150, 0.02), 1, 0.1); return [fin(b, 0.8)]; }],
  pump: [2, () => { const b = B(0.42); mix(b, fl(nz(0.09, 0.03), 'bp', 1300, 1), 0.5); mix(b, click(700, 0.022), 0.9, 0.05); mix(b, fl(nz(0.09, 0.03), 'bp', 1700, 1), 0.5, 0.17); mix(b, click(860, 0.024), 1, 0.22); return [fin(b, 0.85)]; }],
  hitmetal: [4, () => { const f = rr(700, 1600), b = modal(0.4, [[f, 0.07, 1], [f * 1.48, 0.05, 0.8], [f * 2.31, 0.035, 0.6], [f * 3.67, 0.02, 0.5]]); mix(b, nz(0.03, 0.004), 1.2); return [fin(b, 0.8)]; }],
  hitstone: [4, () => { const b = B(0.3); mix(b, fl(nz(0.3, 0.018), 'lp', rr(2400, 4200)), 1); grains(b, 9, 0.2, () => fl(nz(0.03, 0.004), 'hp', 2500), 0.05, 0.3); return [fin(b, 0.75)]; }],
  hitbody: [3, () => { const b = B(0.2); mix(b, sw(0.2, 170, 70, 0.02, 0.035), 1); mix(b, fl(nz(0.1, 0.014), 'lp', 900), 0.8); return [fin(b, 0.8)]; }],
  ricochet: [3, () => { const b = B(0.5), f = rr(2300, 3400); let p = 0; for (let i = 0; i < b.length; i++) { const t = i / SR; p += TAU * (f * exp(-t * rr(2.1, 2.2)) + 500) / SR; b[i] = (sin(p) + 0.4 * sin(p * 2.02)) * exp(-t * 9) * min(1, t / 0.004); } mix(b, nz(0.02, 0.003), 0.7); return [fin(b, 0.6)]; }],
  whiz: [3, () => [fin(env(fl(nz(0.24), 'bp', (t) => 4200 * exp(-t * 7) + 700, 2.4), (t) => pow(sin(Math.PI * min(1, t / 0.24)), 3)), 0.8)]],
  punch: [4, () => { const b = B(0.26), j = rr(0.85, 1.15); mix(b, sw(0.26, 190 * j, 58, 0.022, 0.05), 1.2); mix(b, fl(nz(0.12, 0.016), 'lp', 1500 * j), 1); mix(b, fl(nz(0.04, 0.004), 'bp', 2700, 0.8), 0.4); return [fin(drive(b, 2))]; }],
  swing: [2, () => [fin(env(fl(nz(0.22), 'bp', (t) => 500 + 1700 * sin(min(1, t / 0.2) * Math.PI), 1.1), (t) => pow(sin(Math.PI * min(1, t / 0.22)), 2)), 0.7)]],
  gundrop: [3, () => { const b = B(0.42), j = rr(0.9, 1.12); mix(b, modal(0.3, [[830 * j, 0.03, 1], [1490 * j, 0.024, 0.8], [2380 * j, 0.018, 0.5], [3670 * j, 0.012, 0.35]]), 0.8); mix(b, fl(nz(0.05, 0.006), 'lp', 1700), 0.9); mix(b, modal(0.2, [[960 * j, 0.02, 1], [2120 * j, 0.014, 0.6]]), 0.35, 0.09 + R() * 0.05); return [fin(b)]; }],
  thud: [3, () => { const b = B(0.3); mix(b, sw(0.3, 120, 46, 0.03, 0.06)); mix(b, fl(nz(0.2, 0.03), 'lp', 420), 0.9); return [fin(b)]; }],
  // ---- feet
  f_stone: [5, step((b, j) => { mix(b, fl(nz(0.06, 0.009), 'lp', 1500 * j), 1); mix(b, sw(0.07, 150 * j, 80, 0.01, 0.016), 0.6); mix(b, fl(nz(0.03, 0.004), 'hp', 2600), 0.2); mix(b, fl(nz(0.05, 0.008), 'lp', 2200 * j), 0.35, 0.052); })],
  f_grass: [5, step((b, j) => { grains(b, 16, 0.12, () => fl(nz(0.03, 0.007), 'bp', rr(1800, 5200) * j, 0.9), 0.1, 0.5); mix(b, fl(nz(0.05, 0.014), 'lp', 420), 0.7); })],
  f_sand: [5, step((b, j) => { mix(b, env(fl(nz(0.18), 'bp', 1500 * j, 0.5), (t) => sin(Math.PI * min(1, t / 0.17))), 0.8); mix(b, fl(nz(0.08, 0.02), 'lp', 300), 0.8); })],
  f_wood: [5, step((b, j) => { mix(b, modal(0.2, [[118 * j, 0.03, 1], [232 * j, 0.022, 0.7], [391 * j, 0.014, 0.4]]), 1); mix(b, fl(nz(0.03, 0.005), 'lp', 2400), 0.5); mix(b, modal(0.1, [[270 * j, 0.012, 1]]), 0.3, 0.055); })],
  f_metal: [5, step((b, j) => { mix(b, modal(0.22, [[212 * j, 0.05, 1], [534 * j, 0.05, 0.7], [1210 * j, 0.03, 0.4], [2050 * j, 0.02, 0.25]]), 0.8); mix(b, fl(nz(0.03, 0.005), 'lp', 3000), 0.5); })],
  f_water: [4, step((b, j) => { mix(b, env(fl(nz(0.2, 0.05), 'bp', 1100 * j, 0.6), (t) => min(1, t / 0.02)), 1); grains(b, 5, 0.12, () => { const f = rr(500, 1100); return chirp(0.04, f, f * 1.7); }, 0.1, 0.3); })],
  jump: [2, () => { const b = B(0.24); mix(b, env(fl(nz(0.24), 'bp', 900, 0.7), (t) => sin(Math.PI * min(1, t / 0.2)) * 0.6)); mix(b, fl(nz(0.05, 0.01), 'lp', 900), 0.9); return [fin(b, 0.6)]; }],
  land: [3, () => { const b = B(0.28); mix(b, sw(0.28, 130, 55, 0.02, 0.045), 1); mix(b, fl(nz(0.16, 0.022), 'lp', 1300), 0.9); mix(b, fl(nz(0.1, 0.02), 'bp', 2100, 0.8), 0.2, 0.03); return [fin(b)]; }],
  cloth: [3, () => [fin(grains(B(0.26), 10, 0.2, () => env(fl(nz(0.06), 'bp', rr(1500, 3600), 0.8), (t) => sin(Math.PI * min(1, t / 0.06))), 0.2, 0.7), 0.5)]],
  // ---- people
  scream: [6, () => { const hi = R() > 0.45, f = hi ? rr(380, 520) : rr(210, 280), len = rr(0.4, 0.62); return [fin(env(voice(len, f, R() > 0.5 ? AH : EH, { vib: 0.02, bend: (t) => 0.16 * sin(min(1, t / len) * 2.6) }), (t) => min(1, t / 0.03) * pow(max(0, 1 - t / len), 0.7)), 0.8)]; }],
  grunt: [4, () => { const f = rr(105, 135); return [fin(env(voice(0.26, f, OH, { air: 0.4, bend: (t) => -0.5 * t }), (t) => min(1, t / 0.012) * exp(-t * 11)), 0.8)]; }],
  breath: [2, () => { const b = env(fl(nz(1.7), 'bp', 900, 0.8), (t) => (t < 0.85 ? sin(Math.PI * t / 0.85) : 0) * 0.6); grains(b, 9, 0.5, () => { const f = rr(180, 460); return chirp(0.07, f, f * 1.8); }, 0, 0); for (let i = 0; i < 10; i++) { const f = rr(180, 480); mix(b, chirp(0.07, f, f * 1.8), rr(0.2, 0.5), 0.92 + i * 0.07 + R() * 0.03); } return [fin(b, 0.6)]; }],
  // ---- vehicles
  cardoor: [3, () => { const b = B(0.4), j = rr(0.9, 1.1); mix(b, sw(0.3, 135 * j, 58, 0.02, 0.05), 1.3); mix(b, fl(nz(0.2, 0.02), 'lp', 1200), 0.8); mix(b, click(820 * j, 0.012), 0.35, 0.012); mix(b, click(1250 * j, 0.008), 0.2, 0.045); return [fin(b)]; }],
  crash1: [3, () => crunch(0.4, 9, 300, 1700, 0)], crash2: [3, () => crunch(0.75, 26, 220, 1900, 10)], crash3: [3, () => crunch(1.3, 60, 160, 2100, 34)],
  starter: [2, () => { const b = B(1.05), n = 5; for (let i = 0; i < n; i++) { const t = 0.03 + i * 0.13; mix(b, env(fl(osc(B(0.12), 'saw', 88 + i * 3, { drift: 0.03 }), 'lp', 900), (q) => sin(Math.PI * min(1, q / 0.12))), 0.5, t); mix(b, sw(0.1, 120, 70, 0.02, 0.03), 0.6, t); } mix(b, fl(nz(0.35, 0.08), 'lp', 1100), 1, 0.68); mix(b, sw(0.35, 150, 62, 0.05, 0.1), 1.1, 0.68); return [fin(drive(b, 1.6), 0.8, 0.08)]; }],
  shift: [2, () => { const b = B(0.14); mix(b, click(520, 0.012), 0.8); mix(b, sw(0.1, 140, 70, 0.015, 0.02), 0.8); return [fin(b, 0.7)]; }],
  blowoff: [3, () => [fin(env(fl(nz(0.55), 'bp', (t) => 3800 * exp(-t * 3) + 1400, 1.3), (t) => min(1, t / 0.006) * exp(-t * 7) * (1 + 0.5 * sin(TAU * 26 * t))), 0.8)]],
  pop: [4, () => { const b = B(0.16); mix(b, fl(nz(0.12, 0.012), 'lp', rr(1400, 2600)), 1); mix(b, sw(0.12, rr(150, 220), 70, 0.012, 0.02), 1); return [fin(drive(b, 2.6))]; }],
  horncar: [1, () => [fin(env(fl(mix(osc(osc(B(0.55), 'saw', 415, {}), 'saw', 522, {}), osc(B(0.55), 'sq', 415, {}), 0.4), 'pk', 1700, 1.2, 9), (t) => min(1, t / 0.012) * min(1, (0.55 - t) / 0.05)), 0.8)]],
  horntruck: [1, () => [fin(env(fl(osc(osc(osc(B(0.95), 'saw', 185, {}), 'saw', 233, {}), 'saw', 277, {}), 'pk', 900, 1, 8), (t) => min(1, t / 0.03) * min(1, (0.95 - t) / 0.1)), 0.85)]],
  hornbike: [1, () => [fin(env(fl(osc(B(0.4), 'sq', 498, { drift: 0.01 }), 'bp', 1900, 0.8), (t) => min(1, t / 0.01) * min(1, (0.4 - t) / 0.03)), 0.7)]],
  hornboat: [1, () => { const b = env(fl(osc(osc(osc(B(1.9), 'saw', 116, { drift: 0.004 }), 'saw', 146, {}), 'saw', 174, {}), 'lp', 1500), (t) => min(1, t / 0.08) * min(1, (1.9 - t) / 0.35)); return [fin(b, 0.85, 0.1)]; }],
  icecream: [1, () => seq(2.6, [79, 76, 79, 84, 81, 79, 76, 74, 76].map((m, i) => [i * 0.2, bell(hz(m), 0.22, 0.8), 0.6, i % 2 ? 0.3 : -0.3]), 0.7)],
  glass: [3, () => { const b = B(0.8); mix(b, fl(nz(0.12, 0.012), 'hp', 2400), 1); grains(b, 40, 0.45, () => modal(0.16, [[rr(2600, 9000), rr(0.012, 0.06), 1]]), 0.05, 0.28); mix(b, fl(nz(0.1, 0.02), 'lp', 900), 0.4); return [fin(b)]; }],
  // ---- things
  door: [3, () => { const b = B(0.62), j = rr(0.92, 1.08); mix(b, click(980 * j, 0.01), 0.4); mix(b, env(fl(nz(0.34), 'bp', 300, 0.8), (t) => sin(Math.PI * min(1, t / 0.34)) * 0.25), 1, 0.05); mix(b, modal(0.25, [[92 * j, 0.045, 1], [171 * j, 0.035, 0.8], [318 * j, 0.02, 0.5]]), 1, 0.36); mix(b, click(740 * j, 0.012), 0.35, 0.38); return [fin(b, 0.8)]; }],
  gatemotor: [1, () => { const b = osc(B(2.2), 'saw', 74, { drift: 0.02 }); fl(b, 'lp', 520); mix(b, fl(nz(2.2), 'bp', 900, 0.7), 0.35); for (let t = 0.1; t < 1.9; t += 0.115) mix(b, click(rr(500, 900), 0.012), 0.25, t); env(b, (t) => min(1, t / 0.12) * min(1, (2.0 - min(2, t)) / 0.15)); mix(b, sw(0.3, 110, 42, 0.03, 0.08), 3, 1.88); return [fin(b, 0.8, 0.05)]; }],
  elevator: [1, () => seq(1.8, [[0, bell(1046.5, 0.38, 1.6), 0.8, -0.2], [0.24, bell(784, 0.5, 1.5), 0.8, 0.2]], 0.6)],
  vwheel: [1, () => { const b = B(1.6); let t = 0.02; for (let i = 0; i < 30 && t < 1.45; i++) { const k = i / 29; mix(b, click(rr(1300, 1900), 0.016), 0.3 + 0.3 * sin(Math.PI * k), t); if (i % 5 === 0) mix(b, click(rr(330, 420), 0.05), 0.5, t); t += 0.03 + 0.09 * pow(abs(k - 0.45) * 1.6, 1.6); } mix(b, env(fl(nz(1.5), 'bp', (q) => 500 + 500 * sin(Math.PI * min(1, q / 1.5)), 2), (q) => 0.35 * sin(Math.PI * min(1, q / 1.5)))); return [fin(b, 0.7, 0.05)]; }],
  vbolt: [3, () => { const L = B(0.9), Q = B(0.9); for (const S of [L, Q]) { mix(S, env(fl(nz(0.12), 'bp', 900, 1.4), (t) => min(1, t / 0.05) * exp(-t / 0.05)), 0.5); mix(S, click(rr(190, 260), 0.06), 0.9, 0.08); mix(S, modal(0.7, [[rr(74, 84), 0.13, 1], [rr(148, 172), 0.09, 0.7], [rr(395, 450), 0.07, 0.35], [rr(980, 1150), 0.04, 0.16]]), 1.7, 0.085); } return fin2(...hall([L, Q], 0.25, 0.3), 0.9, 0.1); }],
  vhiss: [1, () => { const L = B(1.9), Q = B(1.9); for (const S of [L, Q]) { mix(S, env(fl(nz(1.9), 'bp', (t) => 5200 * exp(-t / 0.7) + 900, 0.6), (t) => min(1, t / 0.02) * exp(-t / 0.45))); mix(S, env(fl(nz(1.9), 'lp', 420), (t) => min(1, t / 0.08) * exp(-t / 0.5)), 1.6); } return fin2(L, Q, 0.8, 0.2); }],
  vroll: [1, () => { const L = B(2.0), Q = B(2.0), up = (t) => sin(Math.PI * pow(min(1, t / 1.9), 0.8)); for (const S of [L, Q]) { mix(S, env(fl(brown(2.0), 'lp', 190), up), 1.5); mix(S, env(fl(osc(B(2.0), 'saw', 37, { drift: 0.04 }), 'lp', 260), up), 0.55); mix(S, env(fl(nz(2.0), 'bp', 620, 3), (t) => up(t) * (0.6 + 0.4 * sin(t * 40))), 0.22); for (let t = 0.12, k = 0; t < 1.75; k++) { mix(S, click(rr(120, 190), 0.05), 0.35 * up(t), t); t += 0.1 + 0.12 * pow(abs(t / 1.8 - 0.5) * 2, 2); } } return fin2(L, Q, 0.9, 0.12); }],
  vslam: [1, () => { const L = B(2.8), Q = B(2.8); for (const S of [L, Q]) { mix(S, sw(1.2, 120, 34, 0.05, 0.32), 1.9); mix(S, env(fl(nz(0.3), 'lp', 1700), (t) => exp(-t / 0.05)), 1.3); mix(S, modal(2.2, [[52, 0.42, 1], [79, 0.36, 0.8], [131, 0.25, 0.6], [223, 0.18, 0.35], [417, 0.12, 0.2], [860, 0.06, 0.1]]), 1.6, 0.004); mix(S, click(320, 0.05), 0.6); } return fin2(...hall([L, Q], 0.4, 0.65), 0.98, 0.3); }],
  vault: [1, () => { const L = B(2.6), Q = B(2.6); for (const S of [L, Q]) { for (let i = 0; i < 4; i++) mix(S, click(rr(240, 420), 0.05), 0.5, 0.08 + i * 0.13 + R() * 0.01); mix(S, env(fl(osc(brown(1.5), 'saw', 41, { g: 0.4, drift: 0.03 }), 'lp', 420), (t) => sin(Math.PI * min(1, t / 1.5))), 1.2, 0.6); mix(S, modal(1.2, [[58, 0.3, 1], [93, 0.24, 0.8], [171, 0.14, 0.5], [402, 0.07, 0.3]]), 1.8, 1.7); } return fin2(...hall([L, Q], 0.3, 0.5), 0.95, 0.2); }],
  drill: [4, () => { const f = rr(820, 1080), b = osc(osc(B(0.24), 'saw', f, { drift: 0.06 }), 'sq', f * 0.5, { g: 0.6, drift: 0.05 }); mix(b, fl(nz(0.24), 'bp', 4600, 1), 0.9); return [fin(env(fl(b, 'hp', 500), (t) => min(1, t / 0.02) * min(1, (0.24 - t) / 0.05)), 0.7)]; }],
  spray: [1, () => { const b = B(1.3); for (let i = 0; i < 4; i++) mix(b, click(1700, 0.008), 0.5, i * 0.07); mix(b, env(fl(nz(0.95), 'bp', 5600, 0.6), (t) => min(1, t / 0.03) * min(1, (0.95 - t) / 0.12)), 0.9, 0.32); return [fin(b, 0.7)]; }],
  splash: [3, () => { const b = B(1.1); mix(b, env(fl(nz(1.1, 0.2), 'lp', (t) => 4600 * exp(-t * 5) + 420, 0.6), (t) => min(1, t / 0.012)), 1); mix(b, sw(0.3, 95, 45, 0.04, 0.07), 1); grains(b, 22, 0.8, () => { const f = rr(320, 1300); return chirp(rr(0.03, 0.08), f, f * rr(1.4, 2)); }, 0.05, 0.25); return [fin(b)]; }],
  bubbles: [3, () => [fin(grains(B(0.75), 15, 0.6, () => { const f = rr(230, 800); return chirp(rr(0.03, 0.09), f, f * rr(1.5, 2.1)); }, 0.15, 0.6), 0.6)]],
  alarm: [1, () => { const b = B(0.52); mix(b, env(osc(B(0.24), 'sq', 1180, {}), (t) => min(1, t / 0.005) * min(1, (0.24 - t) / 0.02))); mix(b, env(osc(B(0.24), 'sq', 890, {}), (t) => min(1, t / 0.005) * min(1, (0.24 - t) / 0.02)), 1, 0.26); return [fin(fl(b, 'bp', 1500, 0.7), 0.7)]; }],
  thunder: [3, () => { const L = B(5), Q = B(5); for (const S of [L, Q]) { for (let i = 0, t = 0; i < 7; i++) { mix(S, fl(nz(1.6, rr(0.12, 0.4), 0.01), 'lp', rr(180, 900) / (1 + i * 0.4)), rr(0.4, 1) * pow(0.8, i), t); t += rr(0.12, 0.6); } mix(S, env(brown(5), (t) => min(1, t / 0.3) * exp(-t * 0.8)), 1.3); } return fin2(L, Q, 0.95, 0.6); }],
  pick: [4, () => [fin(mix(B(0.08), click(rr(2100, 3100), 0.006)), 0.5)]],
  grab: [3, () => { const b = B(0.4); grains(b, 12, 0.2, () => env(fl(nz(0.05), 'bp', rr(900, 2600), 0.8), (t) => sin(Math.PI * min(1, t / 0.05))), 0.2, 0.6); mix(b, sw(0.1, 130, 70, 0.02, 0.03), 0.6, 0.1); return [fin(b, 0.6)]; }],
  golfhit: [3, () => { const b = B(0.22); mix(b, modal(0.12, [[rr(2300, 2700), 0.016, 1], [3900, 0.009, 0.6], [1180, 0.02, 0.5]]), 1); mix(b, fl(nz(0.05, 0.004), 'bp', 3000, 0.9), 0.8); mix(b, fl(nz(0.18, 0.05), 'bp', 900, 0.8), 0.25, 0.01); return [fin(b, 0.85)]; }],
  putt: [3, () => [fin(mix(mix(B(0.12), modal(0.1, [[rr(1500, 1750), 0.018, 1], [2800, 0.008, 0.4]])), fl(nz(0.03, 0.004), 'bp', 2100, 1), 0.4), 0.6)]],
  gland: [3, () => { const b = B(0.16); mix(b, sw(0.12, 190, 90, 0.02, 0.03), 0.9); mix(b, fl(nz(0.1, 0.018), 'lp', 1500), 0.7); return [fin(b, 0.6)]; }],
  cup: [1, () => { const b = B(0.75); [0, 0.085, 0.16, 0.225, 0.28].forEach((t, i) => mix(b, modal(0.12, [[760 + i * 40, 0.02, 1], [1900, 0.01, 0.5], [310, 0.03, 0.6]]), 1 - i * 0.17, t)); return [fin(b, 0.85)]; }],
  racket: [4, () => { const b = B(0.2); mix(b, modal(0.16, [[rr(460, 540), 0.028, 1], [1040, 0.016, 0.6], [2300, 0.006, 0.4]]), 1); mix(b, sw(0.08, 320, 150, 0.012, 0.02), 0.8); mix(b, fl(nz(0.04, 0.005), 'bp', 2600, 0.8), 0.5); return [fin(b, 0.9)]; }],
  tbounce: [3, () => { const b = B(0.13); mix(b, sw(0.1, 330, 170, 0.014, 0.022), 1); mix(b, fl(nz(0.04, 0.006), 'bp', 1600, 0.8), 0.4); return [fin(b, 0.6)]; }],
  hornship: [1, () => { const b = env(fl(osc(osc(osc(osc(B(3.4), 'saw', 73.4, { drift: 0.003 }), 'saw', 110, { drift: 0.002 }), 'saw', 146.8, {}), 'saw', 184.997, {}), 'lp', 900), (t) => min(1, t / 0.18) * min(1, (3.4 - t) / 0.9)); return [fin(b, 0.9, 0.1)]; }],
  hop: [3, () => { const b = B(0.28); mix(b, modal(0.2, [[150, 0.03, 1], [330, 0.02, 0.5]]), 0.9); mix(b, fl(nz(0.1, 0.02), 'lp', 1700), 0.7); grains(b, 6, 0.18, () => fl(nz(0.04, 0.012), 'bp', rr(1500, 3200), 0.9), 0.1, 0.3); return [fin(b, 0.75)]; }],
  rattle: [3, () => { const b = B(0.55); for (let i = 0; i < 11; i++) mix(b, modal(0.09, [[rr(1700, 2500), 0.016, 1], [rr(3300, 5200), 0.01, 0.8]]), rr(0.2, 0.7) * pow(0.88, i), i * 0.034 + R() * 0.02); mix(b, fl(nz(0.1, 0.02), 'lp', 600), 0.6); return [fin(b, 0.7)]; }],
  bark: [3, () => { const f = rr(330, 390), one = (k) => env(voice(0.19, f * k, AH, { air: 0.5, bend: (t) => 0.5 * sin(min(1, t / 0.15) * Math.PI) - 0.12 }), (t) => min(1, t / 0.007) * exp(-t * 15)), b = B(0.66); mix(b, one(1), 1); mix(b, one(1.06), 0.85, 0.31); return [fin(drive(b, 1.6), 0.85)]; }],
  clap: [3, () => { const b = B(0.16); mix(b, fl(nz(0.1, 0.007), 'bp', rr(1300, 1800), 0.8), 1); mix(b, fl(nz(0.14, 0.024), 'bp', 1000, 0.8), 0.5, 0.004); return [fin(b)]; }],
  snap: [3, () => { const b = B(0.12); mix(b, modal(0.06, [[rr(1500, 1900), 0.008, 1], [2900, 0.005, 0.6]]), 1); mix(b, fl(nz(0.05, 0.006), 'bp', 2400, 1), 0.7); return [fin(b, 0.8)]; }],
  cuff: [1, () => { const b = B(0.5); for (let i = 0; i < 6; i++) mix(b, click(2300 + i * 60, 0.007), 0.4, i * 0.022); mix(b, click(1500, 0.02), 1, 0.15); mix(b, click(1650, 0.02), 0.8, 0.29); return [fin(b, 0.7)]; }],
  chute: [1, () => { const b = B(1.3); mix(b, env(fl(nz(0.6), 'bp', (t) => 2400 * exp(-t * 4) + 300, 0.7), (t) => sin(Math.PI * min(1, t / 0.6))), 0.9); mix(b, sw(0.5, 120, 40, 0.05, 0.1), 1.6, 0.3); mix(b, fl(nz(0.4, 0.06), 'lp', 1400), 1.3, 0.3); grains(b, 14, 1, () => env(fl(nz(0.08), 'bp', rr(700, 1900), 0.8), (t) => sin(Math.PI * min(1, t / 0.08))), 0.1, 0.3); return [fin(drive(b, 1.5), 0.9, 0.05)]; }],
  plane: [1, () => { const L = B(3.4), Q = B(3.4), s = fl(nz(3.4), 'bp', (t) => 1500 - 900 * min(1, t / 3.4), 0.6); mix(s, brown(3.4), 1.6); env(s, (t) => pow(sin(Math.PI * min(1, t / 3.4)), 1.6)); for (let i = 0; i < s.length; i++) { const k = i / s.length; L[i] = s[i] * (1 - k * 0.8); Q[i] = s[i] * (0.2 + k * 0.8); } return fin2(L, Q, 0.85, 0.1); }],
  heartbeat: [1, () => { const b = B(0.7); mix(b, sw(0.3, 74, 40, 0.03, 0.06)); mix(b, sw(0.3, 62, 36, 0.03, 0.07), 0.75, 0.24); return [fin(b)]; }],
  gull: [3, () => { const b = B(1.2); let t = 0; for (let i = 0; i < 4; i++) { const l = rr(0.16, 0.26), f = rr(1300, 1700); mix(b, env(fl(osc(B(l), 'saw', f, { bend: (s) => 0.25 * sin(Math.PI * min(1, s / l)) - s }), 'bp', 2300, 1), (s) => sin(Math.PI * min(1, s / l))), 1 - i * 0.18, t); t += l + rr(0.02, 0.09); } return [fin(b, 0.6)]; }],
  // ---- the phone, the menus, the small signs. All in D minor / F, like most of the music
  ui: [1, () => [fin(mix(modal(0.09, [[1175, 0.014, 1], [2350, 0.007, 0.5]]), fl(nz(0.02, 0.002), 'hp', 3000), 0.15), 0.6)]],
  click: [1, () => [fin(mix(modal(0.06, [[1760, 0.007, 1], [3300, 0.004, 0.6]]), fl(nz(0.02, 0.002), 'hp', 2500), 0.35), 0.6)]],
  ping: [1, () => seq(1.1, [[0, bell(hz(81), 0.2, 0.8), 0.7, -0.25], [0.11, bell(hz(86), 0.3, 0.95), 0.8, 0.25]], 0.6)],
  cash: [2, () => { const L = []; for (let i = 0; i < 9; i++) L.push([0.02 + R() * 0.12, modal(0.2, [[rr(3800, 7600), rr(0.02, 0.05), 1]]), 0.12, N() * 0.7]); L.push([0, click(900, 0.02), 0.35, 0], [0.07, bell(hz(88), 0.28, 1), 0.5, -0.15], [0.13, bell(hz(93), 0.34, 1), 0.55, 0.15]); return seq(1.2, L, 0.6); }],
  ring: [1, () => seq(1.5, [[74, 0], [81, 0.11], [77, 0.22], [84, 0.33], [81, 0.55], [86, 0.66], [84, 0.77], [81, 0.88]].map(([m, t], i) => [t, wood(hz(m), 0.13, 0.5), 0.8, i % 2 ? 0.35 : -0.35]), 0.65)],
  heal: [1, () => seq(1.4, [65, 69, 72, 77].map((m, i) => [i * 0.075, bell(hz(m), 0.34, 1), 0.6, i * 0.3 - 0.45]), 0.6)],
  drop: [1, () => [fin(sw(0.3, 520, 170, 0.06, 0.09), 0.6)]],
  posup: [1, () => seq(0.7, [[0, bell(hz(74), 0.12, 0.5), 0.7, 0], [0.07, bell(hz(81), 0.18, 0.6), 0.8, 0]], 0.6)], posdown: [1, () => seq(0.7, [[0, bell(hz(72), 0.12, 0.5), 0.7, 0], [0.08, bell(hz(65), 0.2, 0.6), 0.8, 0]], 0.6)],
  gate: [1, () => seq(0.7, [[0, bell(hz(86), 0.09, 0.4), 0.6, -0.2], [0.06, bell(hz(93), 0.16, 0.6), 0.7, 0.2]], 0.6)],
  racebeep: [1, () => [fin(env(mix(osc(B(0.24), 'sq', hz(74), {}), osc(B(0.24), 'saw', hz(62), {}), 0.6), (t) => min(1, t / 0.004) * exp(-t * 9)), 0.7)]],
  racego: [1, () => { const c = chordSt(1.1, [62, 69, 74, 81, 86], brassy), n = env(fl(nz(1.1), 'hp', 3000), (t) => exp(-t * 6)); mix(c[0], n, 0.3); mix(c[1], n, 0.3); return fin2(...hall(c, 0.3, 0.4), 0.8, 0.1); }],
  wanted: [1, () => { const c = chordSt(1.3, [38, 50, 51, 56], brassy); for (const S of c) mix(S, sw(0.8, 90, 36, 0.05, 0.2), 1.6); return fin2(...hall(c, 0.35, 0.5), 0.85, 0.2); }],
  busted: [1, () => { const a = chordSt(1.9, [38, 45, 50, 53], brassy), b = chordSt(1.5, [36, 43, 48, 51], brassy); mix(a[0], b[0], 1.1, 0.34); mix(a[1], b[1], 1.1, 0.34); for (let i = 0; i < 2; i++) mix(a[i], click(1500, 0.02), 0.6, 0.02 + i * 0.02); return fin2(...hall(a, 0.35, 0.6), 0.85, 0.3); }],
  wasted: [1, () => { const L = B(3.6), Q = B(3.6); for (const S of [L, Q]) { mix(S, sw(3.6, 130, 26, 0.7, 1.3), 1.5); for (const m of [38, 41, 44, 50]) mix(S, env(fl(osc(B(3.6), 'saw', hz(m) * cents(rr(-9, 9)), { bend: (t) => -0.05 * t * t * 0.4 }), 'lp', (t) => 1300 * exp(-t * 1.1) + 110), (t) => min(1, t / 0.02) * exp(-t * 0.9)), 0.35); mix(S, fl(nz(0.8, 0.12), 'lp', 700), 0.8); } return fin2(...hall([L, Q], 0.35, 0.9), 0.9, 0.6); }],
  passed: [1, () => { const L = B(3.4), Q = B(3.4); [[0, [50, 57, 62, 65]], [0.24, [48, 55, 60, 64]], [0.48, [53, 60, 65, 69, 72, 77]]].forEach(([t, n], i) => { const c = chordSt(i === 2 ? 2.6 : 0.5, n, brassy); mix(L, c[0], 1, t); mix(Q, c[1], 1, t); const k = sw(0.3, 120, 48, 0.02, 0.07); mix(L, k, 2.4, t); mix(Q, k, 2.4, t); }); [77, 81, 84, 89].forEach((m, i) => pan2(L, Q, bell(hz(m), 0.5, 1.6), 0.5, i * 0.4 - 0.6, 0.5 + i * 0.07)); return fin2(...hall([L, Q], 0.35, 0.7), 0.85, 0.5); }],
  failed: [1, () => { const L = B(2.6), Q = B(2.6); [[0, [50, 53, 57]], [0.3, [49, 53, 56]], [0.6, [38, 45, 48, 53]]].forEach(([t, n], i) => { const c = chordSt(i === 2 ? 1.9 : 0.5, n, brassy); fl(c[0], 'lp', 1500); fl(c[1], 'lp', 1500); mix(L, c[0], 1, t); mix(Q, c[1], 1, t); }); return fin2(...hall([L, Q], 0.35, 0.7), 0.8, 0.4); }],
  whoosh: [2, () => { const L = B(1.2), Q = B(1.2), s = env(fl(nz(1.2), 'bp', (t) => 260 + 2700 * pow(sin(Math.PI * min(1, t / 1.05)), 2), 0.8), (t) => pow(sin(Math.PI * min(1, t / 1.2)), 1.5)); for (let i = 0; i < s.length; i++) { const k = i / s.length; L[i] = s[i] * (1 - k); Q[i] = s[i] * k; } const u = sw(1.2, 60, 170, 0.5, 0.6, 0.2); mix(L, u, 0.35); mix(Q, u, 0.35); return fin2(L, Q, 0.8, 0.1); }],
  cut: [2, () => [fin(env(fl(nz(0.2), 'bp', (t) => 3000 * exp(-t * 9) + 900, 0.8), (t) => sin(Math.PI * min(1, t / 0.2))), 0.6)]],
  stamp: [1, () => { const b = B(0.3); mix(b, sw(0.2, 160, 70, 0.02, 0.04)); mix(b, fl(nz(0.1, 0.012), 'lp', 2200), 0.9); return [fin(b)]; }],
  // ---- things that go on: they loop
  ocean: [1, () => { const b = nz(9.2); fl(b, 'lp', (t) => 520 + 900 * pow(0.5 + 0.5 * sin(TAU * t / 4.6 - 1.4), 2), 0.6); env(b, (t) => 0.3 + 0.7 * pow(0.5 + 0.5 * sin(TAU * t / 4.6 - 1.7), 1.6)); mix(b, brown(9.2), 0.25); fin(b, 0.8, 0); return looped([b], 1.2, 9.2 - 0.0, 1.1); }],
  city: [1, () => { const b = gain(fl(brown(8), 'lp', 420), 1); mix(b, fl(nz(8), 'bp', 700, 0.5), 0.05); for (let i = 0; i < 7; i++) { const l = rr(1.4, 2.6); mix(b, env(fl(nz(l), 'bp', rr(420, 900), 0.8), (t) => pow(sin(Math.PI * min(1, t / l)), 2)), rr(0.08, 0.2), rr(0, 5.2)); } fin(b, 0.7, 0); return looped([b], 1, 8, 0.9); }],
  birds: [1, () => { const b = B(9); for (let i = 0; i < 15; i++) { const f = rr(2300, 4900), n = 1 + floor(R() * 5), at = rr(0, 8), up = N() * 0.35, l = rr(0.05, 0.13), g = rr(0.1, 0.6); for (let k = 0; k < n; k++) mix(b, chirp(l, f, f * (1 + up)), g, at + k * l * 1.35); } fin(b, 0.6, 0); return { ch: [b], loop: [0, 9] }; }],
  crickets: [1, () => { const b = B(4); for (const [f, r, g, o] of [[4150, 0.5, 0.6, 0], [4620, 0.8, 0.35, 0.2], [3650, 4 / 7, 0.3, 0.33]]) for (let t = o; t < 3.8; t += r) for (let k = 0; k < 4; k++) mix(b, env(modal(0.05, [[f, 1, 1]]), (s) => sin(Math.PI * min(1, s / 0.022)) * (s < 0.022 ? 1 : 0)), g, t + k * 0.034); fin(b, 0.45, 0); return { ch: [b], loop: [0, 4] }; }],
  frogs: [1, () => { const b = B(6); for (let i = 0; i < 9; i++) { const f = rr(120, 260), at = rr(0, 5.4), n = 2 + floor(R() * 4); for (let k = 0; k < n; k++) mix(b, env(fl(osc(B(0.1), 'saw', f, {}), 'bp', f * 5, 2), (t) => sin(Math.PI * min(1, t / 0.1))), rr(0.2, 0.7), at + k * 0.13); } fin(b, 0.5, 0); return { ch: [b], loop: [0, 6] }; }],
  wind: [1, () => { const b = fl(nz(7), 'bp', (t) => 420 + 210 * sin(TAU * t / 6 * 2) + 90 * sin(TAU * t / 6 * 5), 0.7); env(b, (t) => 0.7 + 0.3 * sin(TAU * t / 6 * 3)); fin(b, 0.8, 0); return looped([b], 1, 7, 0.9); }],
  rain: [1, () => { const b = gain(fl(nz(5), 'bp', 3300, 0.4), 0.3); grains(b, 620, 4.95, () => { const f = rr(900, 4200); return modal(0.02, [[f, rr(0.001, 0.004), 1]]); }, 0.05, 0.5); fin(b, 0.7, 0); return looped([b], 0.7, 5, 0.6); }],
  room: [1, () => { const b = gain(fl(brown(5), 'lp', 260), 0.8); mix(b, modal(5, [[60, 1e6, 0.12], [120, 1e6, 0.08], [180, 1e6, 0.03]])); mix(b, fl(nz(5), 'bp', 1400, 0.4), 0.02); fin(b, 0.5, 0); return looped([b], 1, 5, 0.8); }],
  crowd: [1, () => { const b = B(7); for (let i = 0; i < 16; i++) { const s = fl(nz(7), 'bp', rr(260, 900), 2.4), r1 = rr(1.8, 4.5), p = R() * TAU, r2 = rr(0.1, 0.4); env(s, (t) => pow(max(0, sin(TAU * r1 * t + p)), 1.5) * (0.4 + 0.6 * max(0, sin(TAU * r2 * t + p * 2)))); mix(b, s, rr(0.4, 1)); } mix(b, fl(nz(7), 'lp', 500), 0.15); fin(b, 0.6, 0); return looped([b], 1, 7, 0.9); }],
  under: [1, () => { const b = gain(fl(brown(8), 'lp', 190), 1.2); for (let i = 0; i < 26; i++) { const f = rr(160, 620); mix(b, chirp(rr(0.05, 0.12), f, f * rr(1.3, 1.9)), rr(0.02, 0.1), rr(0, 7.6)); } mix(b, env(fl(nz(8), 'bp', 420, 3), (t) => 0.5 + 0.5 * sin(TAU * t / 7 * 2)), 0.2); fin(b, 0.7, 0); return looped([b], 1, 8, 0.9); }],
  skid: [1, () => { const b = B(2.4); for (const [f, q, g] of [[870, 9, 1], [1320, 11, 0.8], [2140, 9, 0.45], [3300, 5, 0.2]]) mix(b, fl(nz(2.4), 'bp', (t) => f * (1 + 0.03 * sin(TAU * 5 * t + f) + 0.02 * sin(TAU * 11 * t)), q), g); mix(b, fl(osc(B(2.4), 'saw', 872, { drift: 0.09 }), 'bp', 1300, 1), 0.1); env(b, (t) => 0.8 + 0.2 * sin(TAU * 17 * t)); fin(b, 0.8, 0); return looped([b], 0.4, 2.4, 0.35); }],
  tyres: [1, () => { const b = fl(nz(3), 'bp', 520, 0.5); mix(b, fl(brown(3), 'lp', 200), 0.6); fin(b, 0.7, 0); return looped([b], 0.6, 3, 0.5); }],
  wash: [1, () => { const b = fl(nz(3.4), 'bp', (t) => 950 + 260 * sin(TAU * 1.67 * t), 0.5); env(b, (t) => 0.65 + 0.35 * sin(TAU * 3.33 * t + 1)); mix(b, brown(3.4), 0.3); fin(b, 0.75, 0); return looped([b], 0.4, 3.4, 0.35); }],
  wail: [1, () => sirenLoop(4, (k) => 640 + 760 * pow(0.5 - 0.5 * cos(TAU * k), 0.8))], yelp: [1, () => sirenLoop(3.2, (k) => { const q = (k * 10) % 1; return 660 + 800 * (q < 0.55 ? q / 0.55 : (1 - q) / 0.45); })],
  fire: [1, () => { const b = gain(fl(brown(4), 'lp', 300), 0.7); grains(b, 70, 3.9, () => fl(nz(0.03, rr(0.002, 0.008)), 'bp', rr(900, 4200), 1), 0.1, 0.7); fin(b, 0.7, 0); return looped([b], 0.6, 4, 0.5); }],
  drone: [1, () => { const b = osc(osc(osc(osc(B(2), 'saw', 196, { ph: 0 }), 'saw', 201, { ph: 0.3 }), 'saw', 208, { ph: 0.6 }), 'sq', 392, { ph: 0, g: 0.3 }); fl(b, 'bp', 900, 0.5); fin(b, 0.6, 0); return looped([b], 0.4, 2, 0.35); }],
};
// a siren: the pitch goes round, and round again without a jump (the wave has to end where it began)
function sirenLoop(len, f) { const b = B(len), n = b.length; let tot = 0; for (let i = 0; i < n; i++) tot += f(i / n) / SR; const k = round(tot) / tot; let p = 0; for (let i = 0; i < n; i++) { const q = p - floor(p); b[i] = (q < 0.5 ? 1 : -1) * 0.5 + (1 - 2 * q) * 0.5; p += f(i / n) / SR * k; } const F1 = new Bq('bp', 1250, 0.9), F2 = new Bq('lp', 3400); for (let r = 0; r < 2; r++) for (let i = 0; i < n; i++) { const y = F2.run(F1.run(b[i])); if (r) b[i] = y; } const m = 0.8 / peak(b); for (let i = 0; i < n; i++) b[i] *= m; return { ch: [b], loop: [0, len] }; }

// ---------------------------------------------------------------- engines: a train of explosions through a pipe. Two speeds, on and off the gas
// cyl: bangs per two turns · odd: how unevenly they come (a V8 burbles) · pipe: what the exhaust rings at · hiss: the intake
export const ENGINES = {
  i4: { cyl: 4, odd: 0.03, pipe: [[105, 0.02, 1], [240, 0.013, 0.8], [610, 0.007, 0.5], [1500, 0.003, 0.25]], hiss: 0.28, dr: 1.7 },
  i6: { cyl: 6, odd: 0.02, pipe: [[118, 0.02, 1], [310, 0.012, 0.85], [790, 0.006, 0.55], [1900, 0.003, 0.25]], hiss: 0.22, dr: 1.8 },
  v8: { cyl: 8, odd: 0.34, pipe: [[72, 0.03, 1.3], [165, 0.02, 1], [420, 0.009, 0.5], [1150, 0.004, 0.22]], hiss: 0.3, dr: 2.2 },
  v12: { cyl: 12, odd: 0.02, pipe: [[150, 0.014, 0.9], [420, 0.009, 1], [1050, 0.005, 0.7], [2600, 0.002, 0.35]], hiss: 0.2, dr: 1.9 },
  rotary: { cyl: 4, odd: 0.12, pipe: [[135, 0.013, 0.9], [480, 0.008, 1], [1300, 0.004, 0.75], [3000, 0.002, 0.35]], hiss: 0.35, dr: 2.6 },
  diesel: { cyl: 4, odd: 0.06, pipe: [[62, 0.03, 1.2], [140, 0.02, 1], [380, 0.008, 0.5], [2200, 0.002, 0.5]], hiss: 0.5, dr: 2 },
  bike: { cyl: 4, odd: 0.05, pipe: [[170, 0.012, 1], [520, 0.007, 0.9], [1400, 0.004, 0.6], [3100, 0.002, 0.3]], hiss: 0.25, dr: 2.1 },
  twin: { cyl: 2, odd: 0.42, pipe: [[66, 0.035, 1.3], [150, 0.022, 1], [390, 0.01, 0.5], [1000, 0.004, 0.25]], hiss: 0.25, dr: 2.3 },
  moped: { cyl: 1, odd: 0.05, pipe: [[230, 0.01, 1], [690, 0.006, 0.8], [1900, 0.003, 0.5]], hiss: 0.35, dr: 1.8 },
  outboard: { cyl: 6, odd: 0.08, pipe: [[92, 0.02, 1.1], [230, 0.012, 0.9], [640, 0.006, 0.4]], hiss: 0.45, dr: 1.6 },
  prop: { cyl: 6, odd: 0.05, pipe: [[78, 0.025, 1.2], [190, 0.016, 1], [520, 0.007, 0.5]], hiss: 0.5, dr: 2 },
};
export const ELO = 1500, EHI = 4800; // the two speeds they're made at
function engine(kind, hi, load) {
  const P = ENGINES[kind], rpm = hi ? EHI : ELO, cyc = hi ? 30 : 11, T = 120 / rpm, n = round(T * SR), len = n * cyc, b = new Float32Array(len), J = [];
  for (let c = 0; c < P.cyl; c++) J.push([N() * P.odd / P.cyl, 1 + N() * (P.odd * 0.9 + 0.08)]); // every cylinder has its own habits
  const res = 0.05, imp = P.pipe.map(([f, tau, a]) => modal(res, [[f, tau, a * (load ? 1 : f > 500 ? 0.3 : 0.9)]], 0.0006)), one = B(res); for (const m of imp) mix(one, m);
  for (let q = 0; q < cyc; q++) for (let c = 0; c < P.cyl; c++) { const at = round(((q + (c + 0.5) / P.cyl + J[c][0]) * n)), g = J[c][1] * (1 + N() * (load ? 0.09 : 0.22)); for (let i = 0; i < one.length; i++) b[(at + i + len) % len] += one[i] * g; const k = round(SR * 0.006), hs = P.hiss * g * (load ? 1 : 0.4); for (let i = 0; i < k; i++) b[(at + i + len) % len] += N() * hs * exp(-i / k * 4); }
  const F = new Bq('lp', load ? (hi ? 5200 : 3000) : hi ? 1500 : 900, 0.7), H = new Bq('hp', 34, 0.7), k = load ? P.dr : P.dr * 0.55, pk = peak(b); let e = 0;
  for (let r = 0; r < 2; r++) for (let i = 0; i < len; i++) { const y = H.run(F.run(tanh(b[i] / pk * k * 1.4))); if (r) { b[i] = y; e += y * y; } } // (twice round, so the filters end where they start)
  const g = 0.2 / sqrt(e / len); let m = 0; for (let i = 0; i < len; i++) { b[i] *= g; m = max(m, abs(b[i])); } if (m > 0.98) for (let i = 0; i < len; i++) b[i] *= 0.98 / m; return { ch: [b], loop: [0, len / SR] };
}
const OTHER = {
  jet: () => { const b = gain(fl(nz(3), 'bp', 700, 0.4), 1); mix(b, fl(brown(3), 'lp', 260), 1); mix(b, fl(osc(osc(B(3), 'saw', 1480, { drift: 0.002 }), 'saw', 2210, { drift: 0.002, g: 0.6 }), 'bp', 2100, 1), 0.16); fin(b, 0.7, 0); return looped([b], 0.5, 3, 0.45); },
  rotor: () => { const r = 10.5, n = 12, len = n / r, b = B(len), L = b.length, one = B(0.075); mix(one, sw(0.075, 120, 58, 0.02, 0.022), 1.4); mix(one, fl(nz(0.075, 0.016, 0.004), 'lp', 900), 1); for (let q = 0; q < n; q++) { const at = round(q / n * L), g = q % 2 ? 0.86 : 1; for (let i = 0; i < one.length; i++) b[(at + i) % L] += one[i] * g; } const m = 0.85 / peak(b); for (let i = 0; i < L; i++) b[i] *= m; return { ch: [b], loop: [0, len] }; },
  turbine: () => { const b = osc(osc(osc(B(2.6), 'saw', 690, { drift: 0.002 }), 'saw', 1034, { drift: 0.002, g: 0.6 }), 'tri', 2760, { g: 0.5 }); fl(b, 'bp', 1500, 0.6); mix(b, fl(nz(2.6), 'bp', 2400, 0.7), 0.5); fin(b, 0.6, 0); return looped([b], 0.4, 2.6, 0.35); },
  electric: () => { const b = osc(osc(B(2), 'tri', 310, { drift: 0.002 }), 'tri', 932, { g: 0.35, drift: 0.002 }); mix(b, fl(nz(2), 'bp', 1200, 0.6), 0.15); fin(b, 0.5, 0); return looped([b], 0.4, 2, 0.35); },
  tracks: () => { const n = 14, len = 1.4, b = B(len), L = b.length; for (let q = 0; q < n; q++) { const at = round(q / n * L), s = click(rr(300, 520), 0.02); for (let i = 0; i < s.length; i++) b[(at + i) % L] += s[i] * rr(0.7, 1); } const m = 0.7 / peak(b); for (let i = 0; i < L; i++) b[i] *= m; return { ch: [b], loop: [0, len] }; },
  chain: () => { const n = 16, len = 1, b = B(len), L = b.length; for (let q = 0; q < n; q++) { const at = round(q / n * L), s = click(2600, 0.004); for (let i = 0; i < s.length; i++) b[(at + i) % L] += s[i]; } const m = 0.4 / peak(b); for (let i = 0; i < L; i++) b[i] *= m; return { ch: [b], loop: [0, len] }; },
};

// ---------------------------------------------------------------- instruments: [the notes they're made at, how, stereo spread]
const ens = (f, len, n, spread, o) => { const L = B(len), Q = B(len); for (let i = 0; i < n; i++) { const p = n > 1 ? i / (n - 1) * 2 - 1 : 0, s = osc(B(len), o.w || 'saw', f * cents(p * spread + rr(-2, 2)), { vib: o.vib || 0, rate: rr(4.6, 5.8), late: o.late || 0.5, drift: o.drift || 0.012 }); pan2(L, Q, s, 1 / sqrt(n), p * (o.pan === undefined ? 0.8 : o.pan)); } return [L, Q]; };
const both = (ch, f) => { for (const c of ch) f(c); return ch; };
const nrm = (ch, rms = 0.16) => { let e = 0, m = 0, n = 0; for (const c of ch) { const k = min(c.length, SR * 2); for (let i = 0; i < k; i++) e += c[i] * c[i]; n += k; m = max(m, peak(c)); } const g = min(rms / sqrt(e / n + 1e-12), 0.95 / m); for (const c of ch) gain(c, g); return ch; };
const held = (ch, a, len, x = 0.5) => { nrm(ch); return looped(ch, a, len, x); };
const hit = (ch, p = 0.85, fade = 0.03) => ({ ch: ch.length > 1 ? fin2(ch[0], ch[1], p, fade) : [fin(ch[0], p, fade)] });
const INS = {
  // ---- bowed, blown, sung: these hold as long as the note does
  strings: [[38, 47, 56, 65, 74], (f) => { const c = ens(f, 3.9, 7, 11, { vib: 0.004, late: 0.7 }); both(c, (b) => { mix(b, fl(nz(3.9), 'bp', min(6000, f * 6), 1), 0.05); fl(b, 'lp', (t) => min(7000, f * 2 + 1900 * min(1, t / 0.5) + 300), 0.6); fl(b, 'pk', 420, 1, 3); fl(b, 'pk', 1150, 1.2, 2); env(b, (t) => 0.35 + 0.65 * min(1, t / 0.45)); }); return held(c, 1.0, 3.9, 0.7); }],
  horn: [[38, 47, 56, 65], (f) => { const c = ens(f, 3.5, 4, 6, { vib: 0.0028, late: 0.9, pan: 0.5 }); both(c, (b) => { fl(b, 'lp', (t) => f * (1.5 + 3.6 * min(1, t / 0.14) - 0.7 * min(1, t / 0.6)) + 150, 1.1); fl(b, 'pk', 460, 1.2, 4); env(b, (t) => min(1, t / 0.07)); }); return held(c, 1.0, 3.5, 0.6); }],
  brass: [[34, 43, 52, 61], (f) => { const c = ens(f, 3.2, 5, 9, { vib: 0.002, pan: 0.7 }); both(c, (b) => { fl(b, 'lp', (t) => min(8000, f * (2 + 11 * min(1, t / 0.05) * (0.55 + 0.45 * exp(-t * 4))) + 200), 1); drive(b, 1.5); env(b, (t) => min(1, t / 0.03)); }); return held(c, 0.9, 3.2, 0.5); }],
  braam: [[26, 33], (f) => { const c = ens(f, 4.6, 7, 16, { pan: 0.9 }); both(c, (b) => { osc(b, 'sq', f * 0.5, { g: 0.7 }); osc(b, 'saw', f * 1.498, { g: 0.3 }); fl(b, 'lp', (t) => 140 + 2500 * min(1, t / 0.09) * exp(-t * 0.9), 1.4); drive(b, 2.6); env(b, (t) => min(1, t / 0.05) * exp(-t * 0.55)); }); return hit(hall(c, 0.25, 0.8), 0.9, 0.6); }],
  choir: [[47, 56, 65], (f) => { const c = ens(f, 4.1, 6, 13, { vib: 0.006, late: 0.6 }); const o = c.map((b) => { mix(b, nz(4.1), 0.06); const y = B(4.1); for (const [q, k, g] of [[650, 5, 1], [1080, 7, 0.7], [2650, 8, 0.2]]) mix(y, fl(new Float32Array(b), 'bp', q, k), g); mix(y, fl(new Float32Array(b), 'lp', f * 1.6), 0.4); return env(y, (t) => min(1, t / 0.4)); }); return held(o, 1.1, 4.1, 0.8); }],
  pad: [[45, 57, 69], (f) => { const c = ens(f, 4.4, 6, 15, { drift: 0.02 }); both(c, (b) => { osc(b, 'tri', f * 0.5, { g: 0.5 }); fl(b, 'lp', (t) => min(4200, f * 3 + 500 * sin(TAU * t / 3.4) + 500), 0.8); env(b, (t) => min(1, t / 0.5)); }); return held(c, 1.0, 4.4, 0.8); }],
  glassy: [[60, 72, 84], (f) => { const L = B(4.4), Q = B(4.4); for (const [r, g, p] of [[1, 1, 0], [2.001, 0.35, -0.6], [2.997, 0.22, 0.6], [4.01, 0.1, -0.3], [5.02, 0.06, 0.4]]) { const s = osc(B(4.4), 'tri', f * r, { vib: 0.002, rate: rr(3, 5), drift: 0.004 }), q = rr(0.2, 0.5), ph = R() * TAU; env(s, (t) => 0.75 + 0.25 * sin(TAU * q * t + ph)); pan2(L, Q, s, g, p); } both([L, Q], (b) => env(b, (t) => min(1, t / 0.6))); return held([L, Q], 1.0, 4.4, 0.8); }],
  flute: [[62, 71, 80], (f) => { const b = osc(B(3), 'tri', f, { vib: 0.006, rate: 4.9, late: 0.5, drift: 0.008 }); osc(b, 'saw', f, { g: 0.12 }); mix(b, fl(nz(3), 'bp', f * 2, 2.4), 0.55); fl(b, 'lp', f * 5); env(b, (t) => min(1, t / 0.06)); mix(b, fl(nz(0.09, 0.03), 'bp', f * 3, 1), 0.5); return held([b], 0.9, 3, 0.5); }],
  mute: [[55, 64, 73], (f) => { const b = osc(B(2.8), 'saw', f, { vib: 0.007, rate: 5.4, late: 0.45, drift: 0.008, bend: (t) => -0.03 * exp(-t * 30) }); fl(b, 'bp', 1500, 1.1); fl(b, 'pk', 2300, 2, 8); env(b, (t) => min(1, t / 0.03) * (0.8 + 0.2 * exp(-t * 5))); return held([b], 0.8, 2.8, 0.45); }],
  lead: [[57, 66, 75], (f) => { const c = ens(f, 2.6, 3, 8, { vib: 0.005, late: 0.35, pan: 0.5 }); both(c, (b) => { fl(b, 'lp', (t) => min(7500, f * (3 + 5 * exp(-t * 5)) + 600), 1.3); env(b, (t) => min(1, t / 0.008)); }); return held(c, 0.8, 2.6, 0.4); }],
  reese: [[28, 37], (f) => { const c = ens(f, 3.2, 4, 18, { pan: 0.6, drift: 0.004 }); both(c, (b) => { osc(b, 'sq', f, { g: 0.4 }); fl(b, 'lp', (t) => 330 + 160 * sin(TAU * t / 2.4), 1.2); drive(b, 1.8); env(b, (t) => min(1, t / 0.02)); }); return held(c, 0.8, 3.2, 0.5); }],
  sub: [[28, 40], (f) => { const b = osc(B(1.6), 'tri', f, { ph: 0 }); for (let i = 0; i < b.length; i++) b[i] = tanh(b[i] * 1.6); env(b, (t) => min(1, t / 0.01)); return held([b], 0.5, 1.6, 0.3); }],
  deep: [[26], (f) => { const c = ens(f, 5, 5, 10, { pan: 0.8 }); both(c, (b) => { osc(b, 'tri', f * 0.5, { g: 1.1, ph: 0 }); osc(b, 'saw', f * 1.0595, { g: 0.16 }); fl(b, 'lp', (t) => 90 + 520 * min(1, t / 0.5) * exp(-t * 0.5), 1.3); mix(b, fl(brown(5), 'lp', 120), 0.25); drive(b, 1.6); env(b, (t) => min(1, t / 0.12) * exp(-t * 0.45)); }); return hit(hall(c, 0.2, 0.9, 900), 0.9, 0.8); }],
  // ---- struck and plucked: these ring out by themselves
  spic: [[43, 52, 61, 70], (f) => { const c = ens(f, 0.55, 5, 9, { pan: 0.7 }); both(c, (b) => { mix(b, fl(nz(0.05, 0.012), 'bp', 2600, 0.8), 0.7); fl(b, 'lp', (t) => min(8000, f * (2 + 9 * exp(-t * 16)) + 400), 0.8); fl(b, 'pk', 480, 1, 4); env(b, (t) => min(1, t / 0.006) * exp(-t * 11)); }); return hit(hall(c, 0.18, 0.2), 0.8); }],
  pizz: [[43, 55, 67], (f) => { const b = string(0.8, f, { t60: 0.55, pick: 0.35, pos: 0.25, soft: 0.5 }); fl(b, 'lp', 2600); fl(b, 'pk', 300, 1, 4); return hit([b], 0.8, 0.1); }],
  stab: [[43, 52, 61, 70], (f) => { const c = ens(f, 0.9, 5, 10, { pan: 0.8 }); both(c, (b) => { fl(b, 'lp', (t) => min(9000, f * (2 + 12 * min(1, t / 0.02) * exp(-t * 6)) + 300), 1); drive(b, 1.4); env(b, (t) => min(1, t / 0.008) * exp(-t * 6)); }); return hit(hall(c, 0.25, 0.3), 0.85, 0.1); }],
  piano: [[33, 45, 57, 69, 81], (f) => { const L = B(4), Q = B(4), inh = 0.00035 * (f / 200); for (let n = 1; n <= 16; n++) { const fn = f * n * sqrt(1 + inh * n * n); if (fn > 9000) break; const tau = 3.2 / (1 + n * 0.32) * pow(220 / f, 0.35), a = pow(n, -1.15) * (n % 7 === 0 ? 0.3 : 1); for (const d of [-0.6, 0.7]) pan2(L, Q, modal(4, [[fn * cents(d), tau, a]], 0.002), 0.5, d * 0.7); } const h = fl(nz(0.08, 0.016), 'lp', 900); mix(L, h, 0.5); mix(Q, h, 0.5); return hit([L, Q], 0.85, 0.5); }],
  rhodes: [[41, 53, 65, 77], (f) => { const b = B(2.8); let p = 0, m = 0; for (let i = 0; i < b.length; i++) { const t = i / SR; m += TAU * f / SR; p += TAU * f / SR; b[i] = sin(p + (1.5 * exp(-t * 5) + 0.35) * sin(m)) * exp(-t * 1.5) + 0.22 * sin(p * 7.02) * exp(-t * 22); } const L = env(new Float32Array(b), (t) => 0.75 + 0.25 * sin(TAU * 4.6 * t)), Q = env(b, (t) => 0.75 - 0.25 * sin(TAU * 4.6 * t)); return hit([L, Q], 0.75, 0.3); }],
  upright: [[31, 41], (f) => { const b = string(1.5, f, { t60: 1.5, pick: 0.28, pos: 0.32, soft: 0.45 }); mix(b, sw(0.3, f * 1.02, f, 0.05, 0.12), 0.5); mix(b, fl(nz(0.03, 0.006), 'bp', 1600, 0.8), 0.3); fl(b, 'lp', 1500); fl(b, 'pk', 110, 1, 4); return hit([b], 0.9, 0.2); }],
  ebass: [[28, 38], (f) => { const b = string(1.3, f, { t60: 2, pick: 0.6, pos: 0.18, soft: 0.42 }); mix(b, osc(B(1.3), 'tri', f, { g: 0.5, ph: 0 }), 0.6); fl(b, 'lp', 2300); drive(b, 1.4); env(b, (t) => exp(-t * 1.2)); return hit([b], 0.9, 0.2); }],
  synbass: [[28, 38, 48], (f) => { const b = osc(osc(B(0.7), 'saw', f, { ph: 0 }), 'sq', f * 0.5 * 1.003, { g: 0.6, ph: 0 }); fl(b, 'lp', (t) => 170 + min(3600, f * 26) * exp(-t * 13), 2.2); drive(b, 1.7); env(b, (t) => min(1, t / 0.003) * exp(-t * 4.2)); return hit([b], 0.9, 0.08); }],
  muted: [[40, 52, 64], (f) => { const b = string(0.4, f, { t60: 0.28, pick: 0.8, pos: 0.12, soft: 0.5 }); fl(b, 'hp', 120); drive(b, 1.6); fl(b, 'lp', 3400); return hit([b], 0.8, 0.05); }],
  nylon: [[40, 50, 60, 70], (f) => { const b = string(2.2, f, { t60: 2.2, pick: 0.42, pos: 0.28, soft: 0.48 }); fl(b, 'pk', 210, 1, 4); fl(b, 'lp', 4200); return hit([b], 0.8, 0.3); }],
  twang: [[40, 50, 60], (f) => { const b = string(3, f, { t60: 3.4, pick: 0.85, pos: 0.1, soft: 0.4 }); fl(b, 'pk', 1900, 1, 5); const L = env(new Float32Array(b), (t) => 0.62 + 0.38 * sin(TAU * 5.4 * t)), Q = env(b, (t) => 0.62 + 0.38 * sin(TAU * 5.4 * t + 0.6)); return hit(hall([L, Q], 0.3, 0.6), 0.8, 0.5); }],
  marimba: [[48, 60, 72], (f) => hit([wood(f, 0.24 * pow(262 / f, 0.5), 1)], 0.85, 0.2)],
  vibes: [[53, 65, 77], (f) => { const b = modal(3, [[f, 1.1, 1], [f * 4, 0.35, 0.3], [f * 10.2, 0.05, 0.12]], 0.001); const L = env(new Float32Array(b), (t) => 0.8 + 0.2 * sin(TAU * 5 * t)), Q = env(b, (t) => 0.8 - 0.2 * sin(TAU * 5 * t)); return hit([L, Q], 0.75, 0.5); }],
  bells: [[60, 72, 84], (f) => hit(hall([bell(f, 0.8, 2.6), bell(f * 1.001, 0.8, 2.6)], 0.25, 0.7), 0.75, 0.4)],
  toll: [[43, 55], (f) => { const M = [[0.5, 3, 0.7], [1, 2.4, 1], [1.19, 1.8, 0.8], [1.5, 1.2, 0.5], [2, 1.3, 0.7], [2.52, 0.8, 0.35], [3.01, 0.5, 0.3], [4.1, 0.3, 0.2]].map(([r, t, a]) => [f * r, t, a]); return hit(hall([modal(5, M), modal(5, M.map(([q, t, a]) => [q * 1.0009, t, a]))], 0.25, 1), 0.85, 1); }],
  arp: [[52, 64, 76], (f) => { const c = ens(f, 0.5, 3, 7, { w: 'pul', pan: 0.6 }); both(c, (b) => { fl(b, 'lp', (t) => min(8500, f * 1.5 + 5200 * exp(-t * 13)), 1.6); env(b, (t) => min(1, t / 0.002) * exp(-t * 9)); }); return hit(c, 0.75, 0.05); }],
  blip: [[64, 76, 88], (f) => { const b = modal(0.2, [[f, 0.03, 1], [f * 2, 0.02, 0.3]]); return hit([b], 0.7); }],
  chime: [[65, 77], (f) => hit(hall([bell(f, 0.55, 2.2), bell(f * 1.0007, 0.55, 2.2)], 0.4, 0.9, 2400), 0.7, 0.4)],
  // ---- drums (made at one pitch: note 60)
  kick: [[60], () => { const b = B(0.42); mix(b, sw(0.42, 210, 47, 0.022, 0.1), 1.3); mix(b, fl(nz(0.02, 0.003), 'lp', 4200), 0.5); return hit([drive(b, 1.8)], 0.95); }],
  thump: [[60], () => { const b = B(0.6); mix(b, sw(0.6, 120, 41, 0.035, 0.16), 1.2); mix(b, fl(nz(0.03, 0.006), 'lp', 1200), 0.3); return hit([b], 0.95); }],
  taiko: [[60], () => { const L = B(1.7), Q = B(1.7), s = B(1.7); mix(s, modal(1.7, [[63, 0.34, 1.3], [98, 0.22, 0.8], [141, 0.15, 0.5], [196, 0.1, 0.35], [268, 0.06, 0.2]]), 1); mix(s, sw(0.2, 170, 64, 0.02, 0.05), 1); mix(s, fl(nz(0.1, 0.014), 'lp', 1900), 0.8); drive(s, 1.5); mix(L, s); mix(Q, s); return hit(hall([L, Q], 0.4, 0.6, 1800), 0.95, 0.3); }],
  tom: [[60], () => { const b = B(0.6); mix(b, sw(0.6, 165, 92, 0.05, 0.14), 1.2); mix(b, fl(nz(0.05, 0.008), 'lp', 2500), 0.5); return hit([b], 0.9); }],
  snare: [[60], () => { const b = B(0.32); mix(b, sw(0.2, 250, 182, 0.01, 0.045), 0.9); mix(b, fl(nz(0.32, 0.062), 'bp', 3300, 0.45), 1.3); mix(b, nz(0.01, 0.002), 0.7); return hit([drive(b, 1.6)], 0.9); }],
  march: [[60], () => { const b = B(0.22); mix(b, sw(0.12, 330, 220, 0.008, 0.022), 0.7); mix(b, fl(nz(0.22, 0.036), 'bp', 4300, 0.5), 1.3); return hit([b], 0.85); }],
  brush: [[60], () => hit([env(fl(nz(0.26), 'bp', 4200, 0.5), (t) => min(1, t / 0.02) * exp(-t * 15))], 0.7)],
  clapd: [[60], () => { const b = B(0.4); for (const t of [0, 0.011, 0.021]) mix(b, fl(nz(0.03, 0.006), 'bp', 1500, 0.8), 1, t); mix(b, fl(nz(0.36, 0.065), 'bp', 1400, 0.7), 0.7, 0.028); return hit([b], 0.85); }],
  snapd: [[60], () => { const s = SFX.snap[1]()[0], b = B(0.4); mix(b, s); return hit(hall([b, new Float32Array(b)], 0.3, 0.12), 0.8, 0.1); }],
  rim: [[60], () => hit([mix(modal(0.09, [[1720, 0.008, 1], [2480, 0.006, 0.8], [510, 0.012, 0.5]]), nz(0.01, 0.002), 0.4)], 0.8)],
  hat: [[60], () => { const b = B(0.07); for (const f of [5200, 6170, 7340, 8230, 9410, 10900]) mix(b, osc(B(0.07), 'sq', f, {}), 0.2); mix(b, nz(0.07), 0.8); return hit([env(fl(b, 'hp', 7000), (t) => exp(-t * 85))], 0.75); }],
  hato: [[60], () => { const b = B(0.36); mix(b, nz(0.36)); return hit([env(fl(b, 'hp', 6500), (t) => exp(-t * 11))], 0.7, 0.04); }],
  shaker: [[60], () => hit([env(fl(nz(0.1), 'bp', 6200, 0.7), (t) => pow(sin(Math.PI * min(1, t / 0.1)), 1.6))], 0.6)],
  ride: [[60], () => { const b = B(1.1); for (const [f, a] of [[3120, 0.4], [4270, 0.5], [5480, 0.5], [6910, 0.4], [8800, 0.3]]) mix(b, modal(1.1, [[f, 0.35, a]])); mix(b, fl(nz(1.1, 0.16), 'hp', 6000), 0.6); return hit([b], 0.65, 0.1); }],
  crash: [[60], () => { const L = B(2.6), Q = B(2.6); for (const S of [L, Q]) mix(S, env(fl(nz(2.6), 'hp', (t) => 2600 + 1500 * min(1, t), 0.6), (t) => exp(-t * 1.9))); return hit([L, Q], 0.8, 0.5); }],
  rise: [[60], () => { const L = B(2), Q = B(2); for (const S of [L, Q]) mix(S, env(fl(nz(2), 'bp', (t) => 500 + 6500 * pow(t / 2, 2), 0.8), (t) => pow(t / 2, 2.4))); return hit([L, Q], 0.8, 0.004); }],
  impact: [[60], () => { const [L, Q] = boom(3, 1800, 0.7, 0)(); return { ch: fin2(...hall([L, Q], 0.4, 1, 1500), 0.95, 0.6) }; }],
  conga: [[60], () => { const b = B(0.45); mix(b, modal(0.45, [[322, 0.08, 1], [508, 0.04, 0.4], [760, 0.02, 0.25]]), 1); mix(b, fl(nz(0.03, 0.005), 'lp', 3800), 0.5); return hit([b], 0.85); }],
  slap: [[60], () => { const b = B(0.24); mix(b, modal(0.24, [[410, 0.03, 0.8], [980, 0.014, 0.6], [1890, 0.008, 0.5]])); mix(b, fl(nz(0.04, 0.007), 'bp', 2400, 0.7), 1); return hit([b], 0.85); }],
  tick: [[60], () => { const b = B(0.09); mix(b, modal(0.09, [[2350, 0.006, 1], [3900, 0.004, 0.7], [1180, 0.008, 0.4]])); return hit([b], 0.75); }],
  tock: [[60], () => { const b = B(0.1); mix(b, modal(0.1, [[1520, 0.008, 1], [2700, 0.005, 0.6], [760, 0.012, 0.5]])); return hit([b], 0.75); }],
  anvil: [[60], () => { const b = modal(1.3, [[417, 0.3, 0.7], [1093, 0.25, 1], [1871, 0.18, 0.8], [2893, 0.12, 0.6], [4391, 0.07, 0.4]]); mix(b, nz(0.02, 0.004), 0.8); return hit(hall([b, new Float32Array(b)], 0.35, 0.6), 0.8, 0.3); }],
  gated: [[60], () => { const L = B(0.34), Q = B(0.34); for (const S of [L, Q]) { mix(S, sw(0.2, 230, 160, 0.01, 0.05), 0.8); mix(S, env(fl(nz(0.34), 'bp', 1900, 0.4), (t) => (t < 0.22 ? 1 - t : exp(-(t - 0.22) * 60) * 0.78)), 0.9); } return hit([L, Q], 0.85); }],
  heart: [[60], () => { const b = B(0.45); mix(b, sw(0.45, 70, 37, 0.03, 0.09)); return hit([b], 0.95, 0.05); }],
  radar: [[60], () => { const b = B(2.4); for (let i = 0; i < 4; i++) mix(b, env(modal(0.5, [[1108, 0.12, 1], [2217, 0.05, 0.2]]), (t) => min(1, t / 0.004)), pow(0.4, i), i * 0.44); return hit([b], 0.7, 0.2); }],
  data: [[60], () => { const b = B(0.24); for (let i = 0; i < 6; i++) mix(b, env(osc(B(0.03), 'sq', 440 * pow(2, floor(R() * 24) / 12), {}), (t) => (t < 0.026 ? 1 : 0)), 0.6, i * 0.04); for (let i = 0; i < b.length; i++) b[i] = round(b[i] * 6) / 6; return hit([b], 0.55); }],
};
export const ROOTS = Object.fromEntries(Object.entries(INS).map(([k, v]) => [k, v[0]]));
export const COUNT = Object.fromEntries(Object.entries(SFX).map(([k, v]) => [k, v[0]]));

// 'pistol' + version · 'i:strings' + note · 'e:v8' + 0..3 (slow/fast, off/on the gas) · 'o:jet'
export function render(name, v = 0) {
  reseed(name + ':' + v); let r;
  if (name.startsWith('i:')) r = INS[name.slice(2)][1](hz(v)); else if (name.startsWith('e:')) r = engine(name.slice(2), v & 1, v & 2); else if (name.startsWith('o:')) r = OTHER[name.slice(2)](); else r = SFX[name][1]();
  if (Array.isArray(r)) r = { ch: r }; r.sr = SR; return r;
}
export const ALL = () => [...Object.keys(SFX).flatMap((k) => Array.from({ length: SFX[k][0] }, (_, i) => [k, i])), ...Object.keys(INS).flatMap((k) => INS[k][0].map((n) => ['i:' + k, n])), ...Object.keys(ENGINES).flatMap((k) => [0, 1, 2, 3].map((i) => ['e:' + k, i])), ...Object.keys(OTHER).map((k) => ['o:' + k, 0])];
