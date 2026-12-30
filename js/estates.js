// The mansions on the bay islands. One floor plan (hall with a staircase, living room, library, kitchen, office,
// garage; upstairs a master suite, a lounge, a guest room, a balcony over the garden), mirrored, stretched and dressed
// in four styles for the 32 plots in bay.js. The outside is part of the city; the inside is built when you come close.
// estateraid.js puts the guards, the alarm and the loot in.
//   plan space: px along the house (the garage is on the +px side), pz towards the street, both from the house's centre
import * as THREE from './three.js';
import { G } from './game.js';
import { GeoBuilder, F } from './models.js';
import { MAT } from './render.js';
import { shade } from './archi.js';
import * as K from './inkit.js';
import * as FN from './furniture.js';
import * as N from './nature.js';
import { rod } from './bridges.js';
import { ESTATES, estateWorld } from './bay.js';

export const GF = 0.3, UF = 3.8, RF = 7.1, GAR = 6.2;
const TER = 4.6, BAL = 2.4;                      // how deep the terrace and the balcony are
export const rn = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const PAL = [
  { wall: 0xf4f3ef, acc: 0x8a5f3c, trim: 0x2a2c31, stone: 0xc9c3b8, roof: 0xe9e7e1, door: 'bronze', fl: [0xdcd3c4, 0xb58a5e], in: 0xf1ede4, sofa: 0xd9d3c6, col: 0xf4f3ef },
  { wall: 0xf2dcb4, acc: 0xc4623e, trim: 0x5a3d28, stone: 0xe3cfa6, roof: 0xb5573a, door: 'bronze', fl: [0xd8b48a, 0x8a5a38], in: 0xf6ead2, sofa: 0x8a4a3a, col: 0xf6ecd6 },
  { wall: 0xf7c9d0, acc: 0x3fb8b0, trim: 0xffffff, stone: 0xf1e6da, roof: 0xf4efe6, door: 'white', fl: [0xe9e2ea, 0xc99a6a], in: 0xfdf3ee, sofa: 0x3fa8a0, col: 0xffffff },
  { wall: 0xefe6d6, acc: 0x7a4f30, trim: 0x4a3424, stone: 0x9d9284, roof: 0x4a4644, door: 'bronze', fl: [0xb98f62, 0x7a5233], in: 0xf3ecdf, sofa: 0x4f6a56, col: 0x7a4f30 },
];
const DECO = [0xf7c9d0, 0xbfe6df, 0xf8e3a8, 0xc9d8f2];

// ------------------------------------------------------------------ the plan
export function plan(E) {
  if (E.P) return E.P;
  const g = -E.mir, t = E.tier, hz = E.d / 2, H = Math.min((E.w - 6 - GAR) / 2, [12, 13.4, 15][t - 1]), Q = [6.5, 6.8, 7.2][t - 1];
  const front = 8.6 + (E.d - 36.5) * 0.16, zc = hz - front - Q, hx = -g * GAR / 2, S = (px) => g * px + hx;
  const L = -(H + 4) / 2, R = (H + 4) / 2, W = H - 4, pal = Object.assign({}, PAL[E.style], E.style === 2 ? { wall: DECO[E.seed % 4] } : {});
  const at = (px, pz) => estateWorld(E, S(px), zc + pz);
  const rect = (a, b, c, d) => { const [x0, z0] = at(a, b), [x1, z1] = at(c, d); return { x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1) }; };
  // back from the world to plan space
  const inv = (x, z) => { const c = Math.cos(E.yaw), s = Math.sin(E.yaw), dx = x - E.cx, dz = z - E.cz; return [g * (dx * c - dz * s - hx), dx * s + dz * c - zc]; };
  const o = (c, w, y, h, k) => ({ c, w, y, h, k }), ext = [], int = [];
  const X = (list, ax, a, a0, a1, y0, y1, th, ops) => list.push({ ax, at: a, a0, a1, y0, y1, t: th, ops });
  X(ext, 'x', Q, -H, H, 0, UF, 0.3, [o(0, 2.4, GF, 2.6, 'door'), o(L, Math.min(W - 2.4, 5), GF + 0.5, 2.1, 'win'), o(R, Math.min(W - 2.4, 5), GF + 0.5, 2.1, 'win')]);
  X(ext, 'x', Q, -H, H, UF, RF, 0.3, [o(0, 3.2, UF, 2.6, 'win'), o(-H + 5.4, 1.4, UF + 0.9, 1.5, 'win'), o(R, W - 3, UF + 0.6, 2, 'win')]);
  X(ext, 'x', -Q, -H, H, 0, UF, 0.3, [o(0, 2.4, GF, 2.7, 'door'), o(-2.5, 1.6, GF, 2.7, 'win'), o(2.5, 1.6, GF, 2.7, 'win'), o(L, W - 1.6, GF, 2.7, 'win'), o(R, W - 1.6, GF, 2.7, 'win')]);
  X(ext, 'x', -Q, -H, H, UF, RF, 0.3, [o(0, 1.8, UF, 2.5, 'door'), o(-2.3, 1.4, UF, 2.5, 'win'), o(2.3, 1.4, UF, 2.5, 'win'), o(L, W - 2, UF, 2.5, 'win'), o(R, W - 2, UF, 2.5, 'win')]);
  X(ext, 'z', -H, -Q + 0.15, Q - 0.15, 0, UF, 0.3, [o(-3, 2.2, GF + 0.8, 1.8, 'win')]);
  X(ext, 'z', -H, -Q + 0.15, Q - 0.15, UF, RF, 0.3, [o(0.2, 1.4, UF + 0.6, 1.8, 'win'), o(4.4, 0.9, UF + 1.4, 0.8, 'win')]);
  X(ext, 'z', H, -Q + 0.15, Q - 0.15, 0, UF, 0.3, [o(-1, 1, GF, 2.2, 'gap')]);
  X(ext, 'z', H, -Q + 0.15, Q - 0.15, UF, RF, 0.3, [o(-3.5, 1.8, UF + 0.6, 1.9, 'win')]);
  // the garage
  const g0 = Q - 9.4, g1 = Q - 0.5, GX = H + GAR;
  X(ext, 'x', g0, H + 0.15, GX, 0, 3.6, 0.3, [o(H + GAR / 2, 1.1, 0, 2.2, 'door')]);
  X(ext, 'x', g1, H + 0.15, GX, 0, 3.6, 0.3, [o(H + GAR / 2, 4.4, 0, 2.7, 'roll')]);
  X(ext, 'z', GX, g0 + 0.15, g1 - 0.15, 0, 3.6, 0.3, [o(g0 + 3, 1.6, 1.5, 0.8, 'win')]);
  // inside: ground floor, then upstairs
  const c0 = UF - 0.35, c1 = RF - 0.35;
  X(int, 'z', -4, -Q + 0.15, Q - 0.15, GF, c0, 0.14, [o(-3.4, 3, GF, 2.6, 'gap'), o(4.2, 1, GF, 2.2, 'idoor')]);
  X(int, 'z', 4, -Q + 0.15, Q - 0.15, GF, c0, 0.14, [o(-3.4, 2.6, GF, 2.6, 'gap')]);
  X(int, 'x', 1.6, -H + 0.15, -4.07, GF, c0, 0.14, []);
  X(int, 'x', 0.5, 4.07, H - 0.15, GF, c0, 0.14, [o(5.4, 1, GF, 2.2, 'idoor')]);
  X(int, 'z', -4, -Q + 0.15, Q - 0.15, c0, c1, 0.14, [o(-3.4, 1, UF, 2.2, 'idoor')]);
  X(int, 'z', 4, -Q + 0.15, Q - 0.15, c0, c1, 0.14, [o(-3.4, 1, UF, 2.2, 'idoor')]);
  X(int, 'x', 1.6, -H + 0.15, -4.07, UF, c1, 0.14, [o(-5.5, 1, UF, 2.2, 'gap')]);
  X(int, 'z', -H + 3.2, 1.67, Q - 0.15, UF, c1, 0.14, [o(2.6, 0.9, UF, 2.2, 'idoor')]);
  X(int, 'x', 0.5, 4.07, H - 0.15, UF, c1, 0.14, [o(5.4, 1, UF, 2.2, 'idoor')]);
  const pw = [10, 12, 13][t - 1], room = zc - Q + hz - TER, pd = Math.min(room - 4.6, 5 + (E.d - 36.5) * 0.14), pz1 = -Q - TER - 1.5;
  E.P = { E, g, H, Q, zc, hx, hz, hw: E.w / 2, S, L, R, W, pal, at, rect, inv, ext, int, g0, g1, GX, front, pool: [-pw / 2, pz1 - pd, pw / 2, pz1], ter: -Q - TER, bal: -Q - BAL, trel: -H + 1.3, gate: H + GAR / 2, sea: -hz - zc, street: hz - zc };
  return E.P;
}
const segs = (w, solid) => { // the solid pieces of a wall (solid: windows count as wall)
  const out = []; let p = w.a0;
  for (const q of [...w.ops].filter((k) => !solid || (k.k !== 'win' && k.k !== 'roll')).sort((a, b) => a.c - b.c)) {
    const l = q.c - q.w / 2, r = q.c + q.w / 2;
    if (l > p + 0.01) out.push([p, l, w.y0, w.y1]);
    if (q.y > w.y0 + 0.01) out.push([l, r, w.y0, q.y]);
    if (q.y + q.h < w.y1 - 0.01) out.push([l, r, q.y + q.h, w.y1]);
    p = r;
  }
  if (p < w.a1 - 0.01) out.push([p, w.a1, w.y0, w.y1]);
  return out;
};
const M = new THREE.Matrix4();
const frame = (E) => new THREE.Matrix4().makeTranslation(E.cx, 0, E.cz).multiply(M.clone().makeRotationY(E.yaw));
// a box in plan space (whichever way round the house is)
const boxer = (P) => (b, x0, y0, z0, x1, y1, z1, c, f = 255, o) => { const a = P.S(x0), e = P.S(x1); b.boxMM(Math.min(a, e), y0, P.zc + Math.min(z0, z1), Math.max(a, e), y1, P.zc + Math.max(z0, z1), c, f, o); };
const BT = { bottom: true };
const NUL = new Proxy({}, { get: () => () => NUL }); // a builder that draws nothing (gardens are drawn later, when you're near)
const onW = (w, a, e, lo, hi) => (w.ax === 'x' ? [a, lo, e, hi] : [lo, a, hi, e]); // along the wall a..e, across it lo..hi -> x0, z0, x1, z1

// ------------------------------------------------------------------ ground: what buildIsles paints for each plot
export function estateGround(I) {
  const out = [], drive = [0xcdc3b2, F.STONE], path = [0xe2d8c6, F.STONE];
  for (const E of ESTATES) if (E.isle === I.id) {
    const P = plan(E), [a, b, c, d] = P.pool, st = P.street;
    out.push({ ...P.rect(a, b, c, d), col: null });                                            // the pool is a hole
    out.push({ ...P.rect(P.gate - 2.6, P.g1, P.gate + 2.6, st), col: drive });
    out.push({ ...P.rect(-1.5, P.Q, 1.5, P.Q + 3.4), col: path }, { ...P.rect(-1.5, P.Q + 3.4, P.gate - 2.6, P.Q + 5.2), col: path });
    out.push({ ...P.rect(a - 1.6, b - 1.5, c + 1.6, P.ter), col: path });                       // round the pool
    const dx = P.g * (E.dockX - P.hx); out.push({ ...P.rect(dx - 1, P.sea, dx + 1, b - 1.5), col: path }, { ...P.rect(Math.min(dx, 0) - 1, b - 2.6, Math.max(dx, 0) + 1, b - 1.5), col: path });
  }
  return out;
}

// ------------------------------------------------------------------ the outside
export function buildEstates(city) {
  const map = city.map;
  for (const E of ESTATES) {
    const P = plan(E), bx = boxer(P), { pal, H, Q, S, zc, L, R } = P, s = E.style, T = frame(E), b = city.B(E.cx, E.cz), d = city.D(E.cx, E.cz);
    const col = (x0, z0, x1, z1, h, y0 = -5, kind = 'wall') => { const r = P.rect(x0, z0, x1, z1); return city.collider(r.x0, r.z0, r.x1, r.z1, h, kind, y0); };
    b.push(T); d.push(T);
    // ---- physics: floors, stairs, the pool
    const plat = (a, c, e, f, y) => map.plats.add({ ...P.rect(a, c, e, f), y });
    plat(-H, P.ter, H, Q, GF); plat(-2.4, Q, 2.4, Q + 1.7, GF); plat(H - 0.1, -1.7, H + 0.9, -0.3, GF);
    plat(-H, -Q, -4, Q, UF); plat(4, -Q, H, Q, UF); plat(-4, -Q, 4, -0.5, UF); plat(-H, P.bal, H, -Q, UF);
    { const lo = P.at(3.1, 5.4), hi = P.at(3.1, -0.5), r = P.rect(2.3, -0.5, 3.95, 5.4), ax = Math.abs(lo[0] - hi[0]) > 1 ? 'x' : 'z', k = ax === 'x' ? 0 : 1, up = hi[k] > lo[k]; map.plats.add({ ...r, ax, y0: up ? GF : UF, y1: up ? UF : GF }); }
    const [q0, q1, q2, q3] = P.pool; map.pools.push({ ...P.rect(q0, q1, q2, q3), y: -0.1 });
    // ---- walls
    for (const w of P.ext) {
      const gar = w.y1 === 3.6, c = s === 3 && w.y0 === 0 ? pal.stone : s === 0 && w.y0 > 0 && w.ax === 'z' ? pal.acc : pal.wall, f = s === 3 && w.y0 === 0 ? F.STONE : s === 0 && w.y0 > 0 && w.ax === 'z' ? F.WOOD : F.STUCCO;
      for (const [a, e, lo, hi] of segs(w)) { const [x0, z0, x1, z1] = onW(w, a, e, w.at - w.t / 2, w.at + w.t / 2); bx(b, x0, lo, z0, x1, hi, z1, gar ? shade(c, 0.97) : c, f, BT); }
      for (const [a, e, lo, hi] of segs(w, true)) { const [x0, z0, x1, z1] = onW(w, a, e, w.at - w.t / 2, w.at + w.t / 2); col(x0, z0, x1, z1, hi, lo === 0 ? -5 : lo); }
      const out = Math.sign(w.at) || 1; // which way is outside
      for (const q of w.ops) trimOpening(d, bx, P, w, q, out, s);
    }
      bx(b, H + 0.1, 0, -1.7, H + 0.9, GF, -0.3, pal.stone, F.STONE);                          // the step up from the garage
    // the plinth, the floors, the ceiling under the roof (cameras and bullets stop at them)
    bx(b, -H - 0.12, -0.2, -Q - 0.12, H + 0.12, GF - 0.01, Q + 0.12, pal.stone, F.STONE);
    bx(b, -H, -0.2, P.ter, H, GF, -Q, pal.fl[0], F.STONE); bx(b, -2.4, 0, Q, 2.4, GF, Q + 1.7, pal.fl[0], F.STONE); bx(b, -2.7, 0, Q, 2.7, GF * 0.5, Q + 2.1, shade(pal.fl[0], 0.94), F.STONE);
    for (const [a, c, e, f] of [[-H, -Q, -4, Q], [4, -Q, H, Q], [-4, -Q, 4, -0.5], [-H, P.bal, H, -Q]]) col(a, c, e, f, UF, UF - 0.35, 'deck');
    col(-H, -Q, H, Q, RF + 0.1, RF - 0.35, 'deck'); col(H, P.g0, P.GX, P.g1, 3.75, 3.4, 'deck');
    for (let k = 0; k < 8; k++) { const z1 = 5.4 - k * 5.9 / 8, y = GF + k * 3.5 / 8; if (y > GF + 0.5) col(2.3, z1 - 5.9 / 8, 3.95, z1, y - 0.3, GF - 0.3); col(2.2, z1 - 5.9 / 8, 2.32, z1, y + 1.35, y - 0.3, 'rail'); } // under the stairs, their banister
    col(-4, -0.56, 2.3, -0.44, UF + 1, UF - 0.35, 'rail');
    // ---- roof
    const hip = (x0, z0, x1, z1, y, h, o, c) => { // four slopes over a rectangle (plan space), a fascia, a soffit
      const a = Math.min(S(x0), S(x1)) - o, e = Math.max(S(x0), S(x1)) + o, m = zc + z0 - o, n = zc + z1 + o, w = Math.min(e - a, n - m) / 2, wide = e - a > n - m;
      const r0 = wide ? [a + w, y + h, (m + n) / 2] : [(a + e) / 2, y + h, m + w], r1 = wide ? [e - w, y + h, (m + n) / 2] : [(a + e) / 2, y + h, n - w], A = [a, y, n], B = [e, y, n], C = [e, y, m], D = [a, y, m];
      if (wide) { b.quad(A, B, r1, r0, c, F.ROOF); b.quad(C, D, r0, r1, shade(c, 0.94), F.ROOF); b.tri(B, C, r1, shade(c, 1.04), F.ROOF); b.tri(D, A, r0, shade(c, 0.98), F.ROOF); }
      else { b.quad(B, C, r0, r1, c, F.ROOF); b.quad(D, A, r1, r0, shade(c, 0.94), F.ROOF); b.tri(A, B, r1, shade(c, 1.04), F.ROOF); b.tri(C, D, r0, shade(c, 0.98), F.ROOF); }
      b.boxMM(a, y - 0.16, m, e, y, n, s === 1 ? pal.col : pal.trim, 255, BT);
      const k = 0.55, rr = [a + (e - a) * (1 - k) / 2, m + (n - m) * (1 - k) / 2, e - (e - a) * (1 - k) / 2, n - (n - m) * (1 - k) / 2], [ax, az] = estateWorld(E, rr[0], rr[1]), [ex, ez] = estateWorld(E, rr[2], rr[3]); city.collider(ax, az, ex, ez, y + h * 0.75, 'deck', y - 0.2);
    };
    if (s === 1 || s === 3) {
      hip(-H, -Q, H, Q, RF + 0.1, s === 1 ? 2.5 : 3.3, s === 1 ? 0.8 : 1.3, pal.roof); hip(H + 0.2, P.g0, P.GX, P.g1, 3.7, 1.4, 0.5, pal.roof);
      if (s === 1 && E.tier > 1) { bx(b, -2.6, RF, -2, 2.6, RF + 3.6, 3.2, pal.wall, F.STUCCO); for (const [x, z] of [[-1.2, 3.22], [1.2, 3.22], [-1.2, -2.02], [1.2, -2.02]]) bx(b, x - 0.45, RF + 1.6, z - 0.03, x + 0.45, RF + 3, z + 0.03, 0x26415a, F.GLASS); hip(-2.6, -2, 2.6, 3.2, RF + 3.7, 1.5, 0.6, pal.roof); } // a mirador
      if (s === 3) for (const z of [-Q - 0.9, Q + 0.9]) for (let x = -H; x <= H; x += 1.6) bx(d, x - 0.06, RF - 0.26, z - 0.45, x + 0.06, RF - 0.08, z + 0.45, pal.acc, F.WOOD, BT);
    } else {
      const o = s === 0 ? 0.9 : 0.12, pz = s === 0 ? P.bal - 0.4 : -Q - o;
      bx(b, -H - o, RF - 0.02, pz, H + o, RF + 0.3, Q + o, pal.roof, F.STUCCO, BT); if (s === 0) bx(d, -H - o + 0.3, RF - 0.05, pz + 0.3, H + o - 0.3, RF - 0.02, pz + 0.38, 0xffe2b0, F.EMIT, BT);
      for (const [a, c, e, f] of [[-H, -Q, H, -Q + 0.2], [-H, Q - 0.2, H, Q], [-H, -Q, -H + 0.2, Q], [H - 0.2, -Q, H, Q]]) { bx(b, a, RF + 0.3, c, e, RF + (s === 2 ? 1.0 : 0.62), f, s === 2 ? pal.wall : pal.roof, F.STUCCO); }
      if (s === 2) { // stepped parapet, bands round the house, a neon fin over the door
        for (const [w, h] of [[5, 1.5], [3.4, 2], [1.8, 2.5]]) bx(b, -w / 2, RF + 0.3, Q - 0.3, w / 2, RF + h, Q + 0.1, shade(pal.wall, 1.02), F.STUCCO);
        for (const y of [RF + 0.62, UF - 0.12, UF - 0.36]) bx(b, -H - 0.1, y, -Q - 0.1, H + 0.1, y + 0.12, Q + 0.1, y > RF ? pal.acc : 0xffffff, F.STUCCO, BT);
        bx(b, -0.22, RF - 0.6, Q + 0.1, 0.22, RF + 3.1, Q + 0.65, 0xffffff, F.STUCCO, BT); for (const x of [-0.24, 0.22]) bx(d, x, RF - 0.5, Q + 0.3, x + 0.02, RF + 3, Q + 0.45, E.seed % 2 ? 0xff4fb4 : 0x35e4ff, F.EMIT);
      }
      bx(d, H - 4, RF + 0.3, -2, H - 2.4, RF + 1.3, -0.6, 0xb9bec4, F.METAL); bx(d, -H + 2, RF + 0.3, 1, -H + 5, RF + 0.55, 3, 0x26415a, F.GLASS);
      bx(b, H - 0.1, 3.6, P.g0 - 0.2, P.GX + 0.25, 3.8, P.g1 + 0.25, pal.roof, F.STUCCO, BT); // the garage's flat roof, a planter along its edge
      for (let k = 0; k < 5; k++) { const x = H + 0.9 + k * 1.1; bx(d, x - 0.5, 3.8, P.g1 - 0.7, x + 0.5, 4.1, P.g1 - 0.1, pal.stone, F.STONE); d.sphere(S(x), 4.25, zc + P.g1 - 0.4, 0.5, 0.35, 0.34, 7, 5, N.GREENS[k % 4], F.LEAF); }
    }
    // ---- the balcony on its columns, the terrace under it
    bx(b, -H, UF - 0.32, P.bal, H, UF, -Q, s === 3 ? pal.acc : pal.stone, s === 3 ? F.WOOD : F.STONE, BT); bx(d, -H, UF, P.bal, H, UF + 0.02, -Q, pal.fl[1], F.WOOD);
    for (const x of [-H + 0.35, -4, 4, H - 0.35]) {
      const X = S(x), Z = zc + P.bal + 0.35;
      if (s === 0) bx(b, x - 0.1, GF, P.bal + 0.25, x + 0.1, UF - 0.3, P.bal + 0.45, pal.trim, F.METAL); else if (s === 3) bx(b, x - 0.17, GF, P.bal + 0.18, x + 0.17, UF - 0.3, P.bal + 0.52, pal.acc, F.WOOD);
      else { b.cyl(X, GF, Z, 0.24, UF - 0.32 - GF, 14, pal.col, F.STONE, 'y', 0.2); b.boxMM(X - 0.32, GF, Z - 0.32, X + 0.32, GF + 0.2, Z + 0.32, pal.col, F.STONE); b.boxMM(X - 0.3, UF - 0.52, Z - 0.3, X + 0.3, UF - 0.32, Z + 0.3, pal.col, F.STONE, BT); }
      col(x - 0.2, P.bal + 0.15, x + 0.2, P.bal + 0.55, UF - 0.3, 0, 'pole');
      if (s === 0 && RF) bx(b, x - 0.08, UF, P.bal + 0.27, x + 0.08, RF, P.bal + 0.43, pal.trim, F.METAL);
    }
    // its railing, with a gap where the trellis comes up
    const tx = P.trel, runs = [['x', P.bal + 0.08, -H, tx - 0.55], ['x', P.bal + 0.08, tx + 0.55, H], ['z', -H + 0.08, P.bal, -Q], ['z', H - 0.08, P.bal, -Q]];
    for (const [ax, k, a, e] of runs) {
      const w = { ax }, r = (lo, hi, y0, y1, c, f) => { const [x0, z0, x1, z1] = onW(w, a, e, k + lo, k + hi); bx(d, x0, y0, z0, x1, y1, z1, c, f, BT); };
      r(-0.04, 0.04, UF + 1.0, UF + 1.06, s === 1 ? 0x1c1a18 : s === 3 ? pal.acc : 0xdfe3e8, s === 3 ? F.WOOD : F.METAL);
      if (s === 0 || s === 2) r(-0.012, 0.012, UF + 0.08, UF + 0.98, 0xbfe6ff, F.GLASS);
      else for (let p = a + 0.08; p < e; p += s === 1 ? 0.16 : 0.24) { const [x0, z0, x1, z1] = onW(w, p, p + (s === 1 ? 0.025 : 0.1), k - 0.012, k + 0.012); bx(d, x0, UF, z0, x1, UF + 1, z1, s === 1 ? 0x1c1a18 : pal.acc, s === 1 ? F.METAL : F.WOOD); }
      const [x0, z0, x1, z1] = onW(w, a, e, k - 0.06, k + 0.06); col(x0, z0, x1, z1, UF + 1.05, UF - 0.3, 'rail');
    }
    // the trellis: wooden rungs with bougainvillea on it (a way up)
    for (const q of [-0.4, 0.4]) bx(d, tx + q - 0.03, GF, P.bal - 0.12, tx + q + 0.03, UF + 0.9, P.bal - 0.04, 0xf4f1ea, F.WOOD); for (let y = GF + 0.35; y < UF; y += 0.35) bx(d, tx - 0.42, y, P.bal - 0.12, tx + 0.42, y + 0.05, P.bal - 0.06, 0xf4f1ea, F.WOOD, BT);
    E.trellis = { at: P.at(tx, P.bal - 0.5), top: P.at(tx, P.bal + 0.75), look: P.at(tx, P.bal) };
    // ---- the way in: a canopy on two columns, wall lamps
    if (s === 0) { bx(b, -2.6, UF - 0.62, Q, 2.6, UF - 0.38, Q + 2.4, pal.acc, F.WOOD, BT); bx(d, -2.4, UF - 0.65, Q + 2.2, 2.4, UF - 0.62, Q + 2.3, 0xffe2b0, F.EMIT, BT); for (const x of [-2.4, 2.4]) bx(b, x - 0.06, 0, Q + 2.15, x + 0.06, UF - 0.6, Q + 2.27, pal.trim, F.METAL); }
    else { for (const x of [-2, 2]) { if (s === 3) bx(b, x - 0.2, 0, Q + 1.25, x + 0.2, UF - 0.4, Q + 1.65, pal.acc, F.WOOD); else { b.cyl(S(x), GF, zc + Q + 1.45, 0.26, UF - 0.7, 16, pal.col, F.STONE, 'y', 0.21); b.boxMM(S(x) - 0.34, GF, zc + Q + 1.1, S(x) + 0.34, GF + 0.24, zc + Q + 1.8, pal.col, F.STONE); } } bx(b, -2.7, UF - 0.42, Q, 2.7, UF - 0.08, Q + 2, s === 3 ? pal.acc : pal.col, s === 3 ? F.WOOD : F.STONE, BT); if (s !== 2) hip(-2.7, Q + 0.6, 2.7, Q + 2, UF - 0.05, 0.8, 0.15, pal.roof); }
    for (const x of [-2, 2]) col(x - 0.25, Q + 1.2, x + 0.25, Q + 1.7, UF - 0.4, 0, 'pole');
    for (const [x, y, z] of [[-1.75, GF + 1.9, Q + 0.2], [1.75, GF + 1.9, Q + 0.2], [-3.2, GF + 2.1, -Q - 0.2], [3.2, GF + 2.1, -Q - 0.2], [P.gate - 2.7, 2.4, P.g1 + 0.2], [P.gate + 2.7, 2.4, P.g1 + 0.2]]) { bx(d, x - 0.09, y, z - 0.09, x + 0.09, y + 0.34, z + 0.09, 0xffe0a8, F.EMIT, BT); bx(d, x - 0.12, y + 0.34, z - 0.12, x + 0.12, y + 0.4, z + 0.12, 0x2a2622, F.METAL, BT); }
    { const p = P.at(0, Q + 1.4), q = P.at(0, P.bal), r = P.at(P.gate, P.g1 + 2.4); city.lampPos.push(p[0], 3.1, p[1], q[0], 3.2, q[1], r[0], 3.1, r[1]); }
    // ---- the fence: wall and gate on the street, hedges between neighbours, open to the water
    const hw = P.hw, X0 = Math.min(P.inv(...estateWorld(E, -hw, 0))[0], P.inv(...estateWorld(E, hw, 0))[0]) + 0.3, X1 = X0 + E.w - 0.6, st = P.street - 0.35, fh = 2.25, gx = P.gate;
    for (const [a, e] of [[X0, gx - 2.75], [gx + 2.75, X1]]) {
      bx(b, a, 0, st - 0.16, e, fh, st + 0.16, pal.wall, F.STUCCO); bx(b, a, fh, st - 0.24, e, fh + 0.1, st + 0.24, s === 1 ? pal.roof : pal.stone, s === 1 ? F.ROOF : F.STONE, BT); col(a, st - 0.17, e, st + 0.17, fh + 0.1, -5, 'fence');
      const n = Math.max(1, Math.round((e - a) / 5.5)); for (let k = 0; k <= n; k++) { const x = a + (e - a) * k / n; bx(b, x - 0.28, 0, st - 0.28, x + 0.28, fh + 0.35, st + 0.28, s === 3 ? pal.stone : shade(pal.wall, 0.96), s === 3 ? F.STONE : F.STUCCO); bx(b, x - 0.34, fh + 0.35, st - 0.34, x + 0.34, fh + 0.45, st + 0.34, pal.stone, F.STONE, BT); if (k === 0 || k === n) d.sphere(S(x), fh + 0.66, zc + st, 0.2, 0.2, 0.2, 10, 7, 0xfff0d0, F.EMIT); if (s === 0 && k < n) for (let j = 0; j < 8; j++) { const q = x + (e - a) / n * (0.2 + j * 0.08); bx(d, q, 0.3, st + 0.16, q + 0.12, fh - 0.2, st + 0.2, pal.acc, F.WOOD); } }
    }
    for (const x of [X0, X1]) { const z0 = P.sea + 1.2; N.hedge(b, S(x) - 0.32, zc + z0, S(x) + 0.32, zc + st - 0.3, 2.1, shade(0x3f7434, 0.92 + rn(E.seed + x) * 0.16)); col(x - 0.3, z0, x + 0.3, st, 2.1, -5, 'fence'); }
    // the name and number beside the gate
    K.onWall(d, S(gx - 3.6 > X0 + 1 ? gx - 4.4 : gx + 4), zc + st + 0.17, 0, () => { d.boxMM(-1.05, 1.25, 0, 1.05, 1.75, 0.04, 0x23222a, F.METAL); K.word(d, E.name.toUpperCase(), 0, 1.42, 0.046, 1.85, 0.17, 0xffe0a8); });
    E.X = [X0, X1]; garden(city, E, P, b, NUL, bx, col, pal, X0, X1);
    b.pop(); d.pop();
    dock(city, E, P);
    // the sliding gate on the street, and where the drive starts
    const gp = P.at(gx, st), yaw = E.yaw; E.gateAt = gp;
    E.gate = { x: gp[0], z: gp[1], yaw, w: 5.4, h: 2.3, kind: 'gate' };
    // the opaque glass and closed doors you see from far away (hidden while the rooms behind them are there)
    const q = new GeoBuilder(); q.push(T);
    for (const w of P.ext) for (const o of w.ops) { if (o.k === 'gap') continue; const [x0, z0, x1, z1] = onW(w, o.c - o.w / 2, o.c + o.w / 2, w.at - 0.02, w.at + 0.02); if (o.k !== 'roll') bx(q, x0, o.y, z0, x1, o.y + o.h, z1, o.k === 'door' ? (w.y1 === 3.6 ? 0x5a616c : w.at > 0 ? pal.trim : 0x26415a) : 0x2c4a63, o.k === 'door' && w.at > 0 ? F.WOOD : F.GLASS); }
    q.pop(); E.shellGeo = q.build();
  }
}
// frames, sills, shutters, eyebrows round an opening; the garage's roller door
function trimOpening(d, bx, P, w, q, out, s) {
  const { pal } = P, l = q.c - q.w / 2, r = q.c + q.w / 2, face = w.at + out * w.t / 2, y0 = q.y, y1 = q.y + q.h;
  const bar = (a, e, lo, hi, ya, yb, c, f = F.METAL) => { const [x0, z0, x1, z1] = onW(w, a, e, lo, hi); bx(d, x0, ya, z0, x1, yb, z1, c, f, BT); };
  if (q.k === 'gap') return;
  if (q.k === 'roll') { for (let k = 0; k < 6; k++) bar(l, r, w.at - 0.06, w.at + 0.05 + (k % 2) * 0.012, y0 + k * q.h / 6 + 0.015, y0 + (k + 1) * q.h / 6, s === 3 || s === 1 ? pal.trim : 0xe3e5e8, s === 3 || s === 1 ? F.WOOD : F.METAL); return; }
  const c = s === 0 ? 0x1c1d21 : pal.trim, f = s === 1 || s === 3 ? F.WOOD : F.METAL, m = w.at - 0.05, n = w.at + 0.05;
  bar(l, l + 0.07, m, n, y0, y1, c, f); bar(r - 0.07, r, m, n, y0, y1, c, f); bar(l, r, m, n, y1 - 0.07, y1, c, f);
  if (q.k === 'win') { bar(l, r, m, n, y0, y0 + 0.07, c, f); const k = Math.max(1, Math.round(q.w / 1.5)); for (let i = 1; i < k; i++) { const x = l + q.w * i / k; bar(x - 0.03, x + 0.03, m, n, y0, y1, c, f); } if (s === 1 || s === 2) bar(l, r, m + 0.02, n - 0.02, y1 - q.h * 0.28, y1 - q.h * 0.28 + 0.05, c, f); }
  const o0 = Math.min(face, face + out * 0.12), o1 = Math.max(face, face + out * 0.12);
  if (s === 2) { const e0 = Math.min(face, face + out * 0.55), e1 = Math.max(face, face + out * 0.55); bar(l - 0.3, r + 0.3, e0, e1, y1 + 0.08, y1 + 0.22, 0xffffff, F.STUCCO); }
  else if (s === 1) { bar(l - 0.18, r + 0.18, o0, o1, y1, y1 + 0.2, pal.col, F.STONE); if (q.k === 'win' && q.w < 6 && q.y > w.y0 + 0.4) for (const e of [-1, 1]) { const x = e < 0 ? l - 0.62 : r + 0.1; bar(x, x + 0.52, Math.min(face, face + out * 0.05), Math.max(face, face + out * 0.05), y0, y1, 0x3a6a66, F.WOOD); } }
  else if (s === 3) { for (const [a, e] of [[l - 0.16, l], [r, r + 0.16]]) bar(a, e, o0, o1, y0, y1 + 0.16, pal.acc, F.WOOD); bar(l, r, o0, o1, y1, y1 + 0.16, pal.acc, F.WOOD); }
  if (q.y > w.y0 + 0.4 && q.k === 'win') bar(l - 0.1, r + 0.1, Math.min(face, face + out * 0.14), Math.max(face, face + out * 0.14), y0 - 0.1, y0, pal.stone, F.STONE);
}
function garden(city, E, P, b, d, bx, col, pal, X0, X1) {
  const { S, zc, H, Q } = P, sd = E.seed, [q0, q1, q2, q3] = P.pool, palm = (px, pz, h) => { const [x, z] = P.at(px, pz); city.palmAt(x, z, h); }, Bz = zc;
  const tx = P.trel;
  for (let k = 0; k < 16; k++) d.sphere(S(tx + (rn(E.seed + k) < 0.5 ? -0.55 : 0.55) + rn(k * 3 + E.seed) * 0.2 - 0.1), GF + 0.2 + k * 0.22, zc + P.bal - 0.05, 0.24, 0.2, 0.16, 6, 4, k % 3 ? N.GREENS[k % 4] : [0xff4f8f, 0xff8a3a, 0xc04fff][E.seed % 3], F.LEAF);
  // the pool: tiled basin, coping, steps, lights under water
  const wh = 0x8fdcec, T = 0x5cc6de; bx(b, q0, -1.8, q1, q2, -1.6, q3, T, F.STONE);
  for (const [a, c, e, f] of [[q0 - 0.3, q1 - 0.3, q0, q3 + 0.3], [q2, q1 - 0.3, q2 + 0.3, q3 + 0.3], [q0, q1 - 0.3, q2, q1], [q0, q3, q2, q3 + 0.3]]) { bx(b, a, -1.8, c, e, 0.09, f, wh, F.STONE); bx(b, a, 0.09, c, e, 0.12, f, 0xf4efe4, F.STONE); }
  for (let k = 0; k < 3; k++) bx(b, q0, -1.6, q3 - 0.9 * (3 - k), q0 + 2.4, -1.3 + k * 0.4, q3 - 0.9 * (2 - k), shade(wh, 1.03), F.STONE);
  for (let x = q0 + 1.5; x < q2; x += 3) bx(d, x - 0.12, -0.75, q1, x + 0.12, -0.51, q1 + 0.02, 0xdff8ff, F.EMIT, BT);
  // loungers and parasols on the long side, a fire pit, an outdoor bar
  for (let k = 0; k < 4; k++) { const x = q0 + 1.4 + k * (q2 - q0 - 2.8) / 3, z = q3 + 0.95; if (k === 1 || k === 2) continue; FN.at(d, S(x), 0, Bz + z - 0.1, 0, () => { FN.rbox(d, -0.36, 0.22, -0.4, 0.36, 0.34, 0.85, 0.05, 0xf4f1ea, F.CLOTH); d.hexa([[-0.36, 0.24, -0.4], [0.36, 0.24, -0.4], [0.36, 0.34, -0.3], [-0.36, 0.34, -0.3], [-0.36, 0.82, -0.86], [0.36, 0.82, -0.86], [0.36, 0.9, -0.76], [-0.36, 0.9, -0.76]], 0xf4f1ea, F.CLOTH, BT); for (const [a, c] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.75], [0.3, 0.75]]) d.boxMM(a - 0.03, 0, c - 0.03, a + 0.03, 0.24, c + 0.03, 0x7a5233, F.WOOD); }); }
  for (const x of [q0 - 0.9, q2 + 0.9]) { const X = S(x), z = Bz + (q1 + q3) / 2; d.cyl(X, 0, z, 0.3, 0.08, 14, 0x55595f, F.STONE); d.cyl(X, 0, z, 0.03, 2.5, 8, 0xf4f1ea, F.METAL); d.cyl(X, 2.2, z, 1.5, 0.5, 10, x < 0 ? 0xffffff : pal.acc, F.CLOTH, 'y', 0.05); }
  { const x = -H + 2.2, z = P.ter - 2.6; if (x < q0 - 2.4) { d.cyl(S(x), 0, Bz + z, 0.7, 0.4, 20, 0x8d8274, F.STONE); d.cyl(S(x), 0.4, Bz + z, 0.55, 0.05, 20, 0x2a2622, F.STONE); for (let k = 0; k < 5; k++) d.cyl(S(x) + Math.cos(k * 1.3) * 0.24, 0.42, Bz + z + Math.sin(k * 1.3) * 0.24, 0.12, 0.4, 7, k % 2 ? 0xff9a3a : 0xffd060, F.EMIT, 'y', 0.01); col(x - 0.6, z - 0.6, x + 0.6, z + 0.6, 0.45); } }
  // under the balcony: a dining table and a corner sofa (kept clear of the doors)
  FN.table(d, S(P.R), GF, Bz - Q - 2.6, 0, { w: 2.6, d: 1.1 }); for (const x of [-0.8, 0, 0.8]) for (const s of [-1, 1]) FN.chair(d, S(P.R + x), GF, Bz - Q - 2.6 + s * 0.85, s > 0 ? Math.PI : 0, 0xe9e2d6); col(P.R - 1.3, -Q - 3.2, P.R + 1.3, -Q - 2, GF + 0.75);
  FN.sofa(d, S(P.L), GF, Bz - Q - 1.7, Math.PI, { w: 2.8, col: 0xe4ddd0, pillow: pal.acc }); d.boxMM(S(P.L) - 0.7, GF, Bz - Q - 3.6, S(P.L) + 0.7, GF + 0.36, Bz - Q - 2.9, 0x8d8274, F.STONE); col(P.L - 1.4, -Q - 2.2, P.L + 1.4, -Q - 1.2, GF + 0.8);
  // planting: palms at the water, hedges along the terrace, flower beds by the front wall, a lawn tree or a fountain
  const dz = P.sea + 2.2; for (const x of [X0 + 2, X0 + 7, X1 - 2.4, X1 - 7.6]) if (Math.abs(S(x) - E.dockX) > 2.6 && (x < q0 - 2.2 || x > q2 + 2.2 || dz + 1 < q1 - 2.8)) palm(x, dz + (x > 0 ? 0.9 : 0), 8 + rn(sd + x) * 4);
  for (const x of [X0 + 1.6, X1 - 1.6]) { palm(x, P.ter + 1.4, 9 + rn(sd + x * 2) * 3); for (let k = 0; k < 4; k++) N.bush(d, S(x), Bz + P.ter - 1.4 - k * 1.5, 0.75, sd + k + x, k % 2 ? [0xff5fa2, 0xffc23f, 0xffffff][sd % 3] : 0); }
  const st = P.street - 1.1; for (let x = X0 + 1.2; x < X1 - 1; x += 1.7) if (Math.abs(x - P.gate) > 3.7) (k => (k % 3 ? N.bush(d, S(x), Bz + st, 0.62, sd + x, k % 3 === 1 ? [0xff5fa2, 0xffc23f, 0xffffff, 0xc08aff][sd % 4] : 0) : N.agave(d, S(x), Bz + st, 0.8, sd + x)))(Math.round((x - X0) / 1.7));
  for (const x of [-H + 1.5, -H + 5]) palm(x, Q + 5.6 - (x < -H + 3 ? 0 : 1), 9.5 + rn(sd + x) * 3); palm(P.gate - 4, P.Q + 6.4 > P.street - 1.4 ? P.street - 1.8 : P.Q + 6.4, 10);
  for (const x of [-3.6, 3.6]) { for (let k = 0; k < 2; k++) N.bush(d, S(x + (x > 0 ? k : -k) * 1.3), Bz + Q + 0.75, 0.6, sd + k * 3 + x, k ? 0xffffff : 0); N.gardenLight(d, S(x), Bz + Q + 2.4); }
  for (const z of [Q + 5.8, Q + 2.9]) N.gardenLight(d, S(P.gate - 3.0), Bz + Math.min(z, P.street - 1.4));
  if (E.tier === 3 && P.front > 9.5) { const x = S(-H / 2 - 1), z = Bz + Q + 5; b.cyl(x, 0, z, 1.9, 0.5, 24, pal.col, F.STONE); b.cyl(x, 0.5, z, 1.65, 0.02, 24, 0x35c4dd, F.EMIT); b.cyl(x, 0.5, z, 0.3, 0.9, 12, pal.col, F.STONE, 'y', 0.2); b.cyl(x, 1.4, z, 0.4, 0.2, 18, pal.col, F.STONE, 'y', 0.85); b.cyl(x, 1.55, z, 0.09, 1.1, 8, 0xdff6ff, F.EMIT, 'y', 0.02); col(-H / 2 - 2.6, Q + 3.4, -H / 2 + 0.6, Q + 6.6, 0.9, -5, 'fountain'); }
  // low lights along the way to the dock, a rail at the water with the opening for it
  const dx = P.g * (E.dockX - P.hx); for (const s of [-1, 1]) for (let z = P.sea + 1.4; z < q1 - 2.6; z += 2.6) N.gardenLight(d, S(dx + s * 1.3), Bz + z, 0.6);
}
// plants, loungers, garden furniture: one mesh per plot, made when you come near
export function buildGarden(E) {
  const P = plan(E), g = new GeoBuilder(); g.push(frame(E));
  garden({ palmAt() {}, lampPos: [] }, E, P, NUL, g, boxer(P), () => {}, P.pal, E.X[0], E.X[1]);
  g.pop(); return g.build();
}
function dock(city, E, P) {
  const b = city.B(E.cx, E.cz), d = city.D(E.cx, E.cz), x = E.dockX, z = -E.d / 2, W = 0x9a7550;
  b.push(frame(E)); d.push(frame(E));
  for (const [x0, z0, x1, z1] of [[x - 1.6, z - 9, x + 1.6, z + 0.2], [x - 7, z - 11.6, x + 7, z - 8.8]]) { b.boxMM(x0, -0.26, z0, x1, 0, z1, W, F.WOOD, BT); const ew = x1 - x0 > z1 - z0; for (let k = ew ? x0 : z0; k < (ew ? x1 : z1); k += 0.5) d.boxMM(ew ? k : x0, 0, ew ? z0 : k, ew ? k + 0.03 : x1, 0.006, ew ? z1 : k + 0.03, shade(W, 0.6)); }
  for (const [px, pz] of [[x - 1.6, z - 3], [x + 1.6, z - 3], [x - 1.6, z - 7], [x + 1.6, z - 7], [x - 7, z - 11.5], [x - 2.4, z - 11.5], [x + 2.4, z - 11.5], [x + 7, z - 11.5]]) { b.cyl(px, -4, pz, 0.17, 4.7, 9, 0x6a4d33, F.WOOD); b.cyl(px, 0.68, pz, 0.2, 0.1, 9, 0xf2f2f2, F.METAL); const [wx, wz] = estateWorld(E, px, pz); city.collider(wx - 0.16, wz - 0.16, wx + 0.16, wz + 0.16, 0.8, 'pole', -4); }
  for (const s of [-1, 1]) { N.gardenLight(d, x + s * 6.6, z - 9.1, 0.8); d.boxMM(x + s * 3 - 0.3, 0, z - 11.4, x + s * 3 + 0.3, 0.12, z - 11.2, 0x8a9096, F.METAL, BT); }
  d.cyl(x + 1.2, 0.01, z - 9.8, 0.32, 0.3, 16, 0xf4f1ea, F.CLOTH, 'y', 0.3); // a coil of rope
  { const [wx, wz] = estateWorld(E, x, z - 9); city.lampPos.push(wx, 2.4, wz); }
  b.pop(); d.pop();
}

// ------------------------------------------------------------------ the inside
// returns { group, cols, doors, spots, safes, panel } : spots = where valuables can lie, safes = where they're set in
export function buildInside(E, scene) {
  const P = plan(E), bx = boxer(P), { S, zc, H, Q, L, R, W, pal, g } = P, sd = E.seed, b = K.begin(new GeoBuilder()), cols = [], doors = [], spots = [], safes = [], s = E.style;
  b.push(frame(E));
  const col = (x0, z0, x1, z1, y0, h) => { const r = P.rect(x0, z0, x1, z1); cols.push(G.city.collider(r.x0, r.z0, r.x1, r.z1, h, 'furn', y0)); };
  const put = (fn, px, y, pz, a, ...o) => fn(b, S(px), y, zc + pz, g * a, ...o), lift = (y, fn) => { b.translate(0, y, 0); fn(); b.pop(); };
  const wall = (px, y, pz, a, fn) => FN.at(b, S(px), y, zc + pz, g * a, () => fn(b));
  const fl = (x0, z0, x1, z1, y, c, f) => bx(b, x0, y - 0.05, z0, x1, y, z1, c, f), ce = (x0, z0, x1, z1, y, c = 0xf6f3ec) => bx(b, x0, y, z0, x1, y + 0.05, z1, c, 255, BT);
  const spot = (kinds, px, y, pz, a = 0) => { const [x, z] = P.at(px, pz); spots.push({ kinds, x, y, z, yaw: E.yaw + g * a }); };
  const MARB = pal.fl[0], WOOD = pal.fl[1], c0 = UF - 0.35, c1 = RF - 0.35, IN = pal.in;
  // ---- floors and ceilings
  fl(-4, -Q, 4, Q, GF + 0.012, MARB, F.STONE); fl(-H, -Q, -4, Q, GF + 0.012, WOOD, F.WOOD); fl(4, -Q, H, 0.5, GF + 0.012, MARB, F.STONE); fl(4, 0.5, H, Q, GF + 0.012, WOOD, F.WOOD);
  fl(-H, -Q, -4, Q, UF + 0.012, shade(WOOD, 1.08), F.WOOD); fl(4, -Q, H, Q, UF + 0.012, shade(WOOD, 1.08), F.WOOD); fl(-4, -Q, 4, -0.5, UF + 0.012, shade(WOOD, 1.08), F.WOOD); fl(-H, 1.6, -H + 3.2, Q, UF + 0.016, 0xe9eceb, F.STONE);
  ce(-H, -Q, -4, Q, c0); ce(4, -Q, H, Q, c0); ce(-4, -Q, 4, -0.5, c0); bx(b, -4, c0, -0.5, 4, UF, -0.42, IN, 255, BT); ce(-H, -Q, H, Q, c1);
  // ---- walls: a lining on the outside ones, the partitions, skirting
  for (const w of P.ext) if (w.y1 !== 3.6) { const o = -Math.sign(w.at), k = w.at + o * (w.t / 2 + 0.01); for (const [a, e, lo, hi] of segs(w)) { if (hi <= GF) continue; const [x0, z0, x1, z1] = onW(w, a, e, Math.min(k, k - o * 0.012), Math.max(k, k - o * 0.012)); bx(b, x0, Math.max(lo, GF), z0, x1, hi, z1, IN, 255, BT); } }
  for (const w of P.int) {
    for (const [a, e, lo, hi] of segs(w)) { const [x0, z0, x1, z1] = onW(w, a, e, w.at - 0.07, w.at + 0.07); bx(b, x0, lo, z0, x1, hi, z1, IN, 255, BT); col(x0, z0, x1, z1, lo - 0.05, hi); if (lo === w.y0 && hi === w.y1 && lo !== c0) { const [p0, r0, p1, r1] = onW(w, a, e, w.at - 0.085, w.at + 0.085); bx(b, p0, lo, r0, p1, lo + 0.14, r1, shade(IN, 1.04)); } }
    for (const q of w.ops) if (q.k !== 'gap' || q.w > 2) for (const [a, e, ya, yb] of [[q.c - q.w / 2 - 0.1, q.c - q.w / 2, q.y, q.y + q.h + 0.1], [q.c + q.w / 2, q.c + q.w / 2 + 0.1, q.y, q.y + q.h + 0.1], [q.c - q.w / 2, q.c + q.w / 2, q.y + q.h, q.y + q.h + 0.1]]) { const [x0, z0, x1, z1] = onW(w, a, e, w.at - 0.09, w.at + 0.09); bx(b, x0, ya, z0, x1, yb, z1, s === 0 ? 0x2a2c31 : s === 2 ? 0xffffff : pal.trim, s === 0 || s === 2 ? 255 : F.WOOD, BT); }
    for (const q of w.ops) if (q.k === 'idoor') door(w, q, 'white', true);
  }
  // see-through glass where the far-away view has mirrors
  for (const w of P.ext) for (const q of w.ops) if (q.k === 'win') { const [x0, z0, x1, z1] = onW(w, q.c - q.w / 2, q.c + q.w / 2, w.at - 0.008, w.at + 0.008); K.glass(b, S(x0), q.y, zc + z0, S(x1), q.y + q.h, zc + z1); }
  function door(w, q, kind, one, o = {}) { // hinged doors; "out" is away from the house's middle
    const [x, z] = w.ax === 'x' ? P.at(q.c, w.at) : P.at(w.at, q.c), out = Math.sign(w.at) || 1, a = w.ax === 'x' ? (out > 0 ? 0 : Math.PI) : g * out * Math.PI / 2;
    const dd = G.doors.add(Object.assign({ x, z, y: q.y, yaw: E.yaw + a, w: q.w - 0.06, h: q.h, kind, one, swing: true, estate: E.i }, o)); doors.push(dd); return dd;
  }
  const at = {}; at.front = door(P.ext[0], P.ext[0].ops[0], pal.door, false, { key: 'front' }); at.back = door(P.ext[2], P.ext[2].ops[0], 'glass', false, { key: 'back' }); at.balcony = door(P.ext[3], P.ext[3].ops[0], 'glass', false, { key: 'balcony' }); at.garage = door(P.ext[8], P.ext[8].ops[0], 'steel', true, { key: 'garage' });
  // ---- the hall: stairs with a glass banister, a chandelier, a console with a mirror
  for (let k = 0; k < 18; k++) { const z = 5.4 - (k + 1) * 5.9 / 18, y = GF + (k + 1) * 3.5 / 18; bx(b, 2.32, y - 0.06, z, 3.93, y, z + 5.9 / 18 + 0.03, WOOD, F.WOOD, BT); bx(b, 2.32, y - 3.5 / 18, z + 0.02, 3.93, y - 0.06, z + 0.06, 0xf4f1ea); }
  for (let k = 0; k < 6; k++) { const z = 5.4 - k * 5.9 / 6, y = GF + k * 3.5 / 6; bx(b, 2.32, GF, z - 5.9 / 6, 2.4, y + 0.02, z, IN); if (k > 2) bx(b, 2.4, GF, z - 0.05, 3.93, y - 0.1, z, IN); }
  const rl = (z) => [S(2.3), GF + (5.4 - z) / 5.9 * 3.5 + 0.98, zc + z]; rod(b, rl(5.4), rl(-0.5), 0.07, s === 0 || s === 2 ? 0xdfe3e8 : WOOD, s === 0 || s === 2 ? F.METAL : F.WOOD); for (let z = 5.35; z > -0.6; z -= 0.98) { const p = rl(z); rod(b, [p[0], p[1] - 0.98, p[2]], p, 0.04, 0xdfe3e8); }
  bx(b, -4, UF + 0.98, -0.53, 2.3, UF + 1.04, -0.47, s === 0 || s === 2 ? 0xdfe3e8 : WOOD, s === 0 || s === 2 ? F.METAL : F.WOOD, BT); K.glass(b, S(-4), UF + 0.05, zc - 0.51, S(2.3), UF + 0.97, zc - 0.49); for (let x = -3.9; x < 2.4; x += 1.24) bx(b, x - 0.02, UF, -0.52, x + 0.02, UF + 1, -0.48, 0xdfe3e8, F.METAL);
  FN.at(b, S(-0.6), 0, zc + 3, 0, () => { b.cyl(0, 5.2, 0, 0.012, RF - 0.35 - 5.2, 6, 0xc9a75a, F.METAL); for (const [r, y, n] of [[0.9, 4.7, 12], [0.55, 4.95, 8]]) { b.cyl(0, y, 0, r, 0.05, 24, 0xc9a75a, F.METAL); for (let k = 0; k < n; k++) { const a = k / n * 6.283; b.cyl(Math.cos(a) * r, y - 0.3, Math.sin(a) * r, 0.035, 0.28, 7, 0xfff0d0, F.EMIT, 'y', 0.05); } } });
  put(FN.rug, -0.6, GF + 0.014, 2.6, 0, 3.4, 3.4, pal.acc, 0xf4efe4, true);
  bx(b, -3.9, GF + 0.8, 0.4, -3.5, GF + 0.86, 2.4, WOOD, F.WOOD, BT); for (const z of [0.5, 2.24]) bx(b, -3.86, GF, z, -3.54, GF + 0.8, z + 0.06, 0xc9a75a, F.METAL); col(-3.95, 0.35, -3.48, 2.45, GF, GF + 0.86);
  wall(-3.92, GF + 1.15, 1.4, Math.PI / 2, () => { b.cyl(0, 0.62, 0, 0.62, 0.03, 30, 0xc9a75a, F.METAL, 'z'); b.cyl(0, 0.62, 0.03, 0.57, 0.006, 30, 0xd8dde3, F.METAL, 'z'); });
  spot(['vase', 'statue', 'cash'], -3.7, GF + 0.86, 0.75, Math.PI / 2); spot(['bag', 'camera', 'cash'], -3.7, GF + 0.86, 2.0, Math.PI / 2);
  put(FN.plant, -3.3, GF, 5.7, 0, { kind: 2, h: 2 }); put(FN.plant, 3.2, GF, -5.6, 0, { kind: 0, h: 1.5 });
  put(FN.barCart, -3.2, GF, -5.9, 0); spot(['painting'], 3.92, GF + 1.35, -0.9 - 0.4, -Math.PI / 2);
  for (const [x, z] of [[-2, -3.4], [2, -3.4], [0, -1.4]]) K.troffer(b, S(x), c0, zc + z, 0.5, 0.5);
  // ---- living room
  put(FN.rug, L, GF + 0.014, -2.2, 0, Math.min(W - 1.6, 5), 3.6, pal.sofa, 0xefe7d8); put(FN.sofa, L, GF, -3.7, 0, { w: 3, col: pal.sofa, pillow: pal.acc }); put(FN.armchair, L - 2.3, GF, -1.9, Math.PI / 2, { col: 0xe9e2d6 }); put(FN.armchair, L + 2.3, GF, -1.9, -Math.PI / 2, { col: 0xe9e2d6 });
  put(FN.table, L, GF, -2.1, 0, { w: 1.4, d: 0.8, h: 0.42 }); put(FN.tvUnit, L, GF, 1.3, Math.PI, { w: 3, tv: 2.2 }); put(FN.floorLamp, L + 1.9, GF, -4.2, Math.PI);
  col(L - 1.5, -4.2, L + 1.5, -3.25, GF, GF + 0.8); col(L - 2.8, -2.4, L - 1.85, -1.4, GF, GF + 0.8); col(L + 1.85, -2.4, L + 2.8, -1.4, GF, GF + 0.8); col(L - 0.7, -2.5, L + 0.7, -1.7, GF, GF + 0.45); col(L - 1.5, 1.05, L + 1.5, 1.55, GF, GF + 0.6);
  spot(['watch', 'laptop', 'camera', 'cash'], L - 0.3, GF + 0.45, -2.1, 0.4); spot(['statue', 'vase', 'egg'], L + 1.15, GF + 0.53, 1.2, Math.PI); spot(['painting'], -H + 0.18, GF + 1.3, 0.3, Math.PI / 2);
  if (E.tier === 3) { put(FN.piano, -H + 2.1, GF, -5.2, 0.5); col(-H + 1.3, -6, -H + 2.9, -4.4, GF, GF + 1); } else { put(FN.plant, -H + 0.9, GF, -5.9, 0, { kind: 1, h: 1.4 }); }
  for (const z of [-4.6, -0.6]) for (const x of [L - 1.8, L + 1.8]) K.troffer(b, S(x), c0, zc + z, 0.4, 0.4);
  // ---- library
  for (let x = -H + 1.2; x < -5.6; x += 1.5) { put(FN.shelf, x, GF, 1.86, 0, { h: 2.5, seed: (x * 7) | 0, col: 0x5a3a26 }); } col(-H + 0.4, 1.67, -5.6, 2.05, GF, GF + 2.5); put(FN.armchair, L - 0.7, GF, 4.6, 0.6, { col: 0x6a3a2a }); put(FN.armchair, L + 1.4, GF, 4.6, -0.6, { col: 0x6a3a2a }); put(FN.rug, L + 0.3, GF + 0.014, 4.4, 0, 3.6, 2.6, 0x7a2f3a, 0xc9a75a); put(FN.table, L + 0.35, GF, 4.9, 0, { w: 0.6, d: 0.6, h: 0.5 }); col(L - 1.2, 4.1, L - 0.2, 5.1, GF, GF + 0.8); col(L + 0.9, 4.1, L + 1.9, 5.1, GF, GF + 0.8);
  spot(['egg', 'watch', 'cash', 'camera'], L + 0.35, GF + 0.53, 4.9, 0); K.troffer(b, S(L), c0, zc + 4.2, 0.9, 0.9);
  // a globe that opens into a bar
  FN.at(b, S(-5.2), GF, zc + 6.1 - (7.2 - Q), 0, () => { b.cyl(0, 0, 0, 0.3, 0.05, 16, 0x5a3a26, F.WOOD); b.cyl(0, 0.05, 0, 0.04, 0.4, 8, 0xc9a75a, F.METAL); b.sphere(0, 0.78, 0, 0.34, 0.34, 0.34, 16, 10, 0x2f6a7a); b.cyl(0, 0.76, 0, 0.38, 0.04, 24, 0x5a3a26, F.WOOD); });
  // ---- kitchen and dining
  const kw = Math.min(H - 6.6, 5.4), kx = H - 0.3 - kw / 2; put(FN.kitchen, kx, GF, 0.1, Math.PI, kw, { col: s === 0 ? 0x2c2f36 : s === 2 ? 0xbfe6df : 0xf2efe9, top: 0xe9e6e0, flag: s === 1 || s === 3 ? F.WOOD : 255 }); col(kx - kw / 2, -0.25, kx + kw / 2, 0.43, GF, GF + 2);
  bx(b, R - 1.4, GF, -2.55, R + 1.4, GF + 0.9, -1.75, s === 0 ? 0x3a3d45 : 0xf4f1ea); bx(b, R - 1.5, GF + 0.9, -2.75, R + 1.5, GF + 0.96, -1.65, 0xf0ece4, F.STONE, BT); col(R - 1.5, -2.75, R + 1.5, -1.65, GF, GF + 0.96); for (const x of [-0.9, 0, 0.9]) { FN.stool(b, S(R + x), GF, zc - 3.1, 0.72); put(FN.pendant, R + x, c0, -2.2, 0.85); }
  spot(['laptop', 'bag', 'cash', 'watch'], R - 0.8, GF + 0.96, -2.2, 0.3); spot(['vase', 'camera', 'bag'], R + 0.9, GF + 0.96, -2.2, -0.3);
  put(FN.table, R, GF, -5.1, 0, { w: 2.8, d: 1 }); for (const x of [-0.95, 0, 0.95]) for (const q of [-1, 1]) put(FN.chair, R + x, GF, -5.1 + q * 0.72, q > 0 ? Math.PI : 0, pal.sofa); col(R - 1.4, -5.6, R + 1.4, -4.6, GF, GF + 0.76); spot(['statue', 'vase'], R, GF + 0.76, -5.1);
  // ---- the office: desk, shelves, the painting with something behind it
  lift(GF, () => K.desk(b, S(R + 0.7), zc + 3.9, 0, { })); col(R - 0.2, 3.45, R + 1.6, 4.35, GF, GF + 0.8); put(FN.shelf, H - 0.35, GF, 3.4, -Math.PI / 2, { w: 1.6, h: 2.3, seed: sd % 7, col: 0x3a2a22 }); put(FN.shelf, H - 0.35, GF, 5.1, -Math.PI / 2, { w: 1.6, h: 2.3, seed: sd % 5, col: 0x3a2a22 }); col(H - 0.55, 2.5, H - 0.15, 6, GF, GF + 2.3); put(FN.rug, R + 0.3, GF + 0.014, 3.8, 0, 4, 3, 0x2f4a5a, 0xc9a75a); put(FN.plant, 4.7, GF, Q - 0.8, 0, { kind: 1, h: 1.5 });
  spot(['laptop', 'watch'], R + 1.25, GF + 0.77, 3.9, Math.PI); spot(['cash', 'gold'], R + 0.1, GF + 0.77, 4.0, 0.2); K.troffer(b, S(R), c0, zc + 3.6, 0.9, 0.9);
  safes.push({ px: Math.min(R + 1.9, H - 1.6), y: GF + 1.05, pz: 0.57, a: 0, art: true });
  // ---- upstairs: the landing
  put(FN.rug, 0, UF + 0.014, -3.4, 0, 5, 1.5, pal.acc, 0xefe7d8); bx(b, 2.2, UF + 0.76, -6.4 + (7.2 - Q) * 0.6, 3.6, UF + 0.8, -6 + (7.2 - Q) * 0.6, WOOD, F.WOOD, BT); for (const x of [2.26, 3.5]) bx(b, x, UF, -6.35 + (7.2 - Q) * 0.6, x + 0.05, UF + 0.76, -6.05 + (7.2 - Q) * 0.6, 0xc9a75a, F.METAL); spot(['vase', 'statue', 'egg'], 2.9, UF + 0.8, -6.2 + (7.2 - Q) * 0.6, Math.PI); spot(['painting'], -3.92, UF + 1.2, -1.6, Math.PI / 2); for (const x of [-2.4, 2.4]) K.troffer(b, S(x), c1, zc - 3.4, 0.5, 0.5);
  // the master bedroom
  put(FN.bed, -H + 1.35, UF, -2.8, Math.PI / 2, { w: 2.1, col: pal.sofa, throw: pal.acc }); col(-H + 0.15, -3.95, -H + 2.5, -1.65, UF, UF + 0.6); for (const q of [-1.5, 1.5]) { put(FN.nightstand, -H + 0.5, UF, -2.8 + q, Math.PI / 2); put(FN.tableLamp, -H + 0.42, UF + 0.5, -2.8 + q - 0.08); } spot(['watch', 'jewel', 'cash'], -H + 0.62, UF + 0.51, -4.3, Math.PI / 2); spot(['jewel', 'watch', 'bag'], -H + 0.62, UF + 0.51, -1.2, Math.PI / 2);
  put(FN.rug, L - 0.4, UF + 0.014, -2.8, 0, 4.4, 3.4, 0xe9e2d6, pal.acc); put(FN.sofa, -5.0, UF, -0.4 , -Math.PI / 2, { w: 1.7, n: 2, col: 0xe9e2d6 }); col(-5.5, -1.3, -4.5, 0.5, UF, UF + 0.8); spot(['painting'], L, UF + 1.15, 1.51, Math.PI); for (const x of [L - 1.4, L + 1.4]) K.troffer(b, S(x), c1, zc - 2.6, 0.5, 0.5);
  // the dressing room: wardrobes, an island with a glass top
  const wx = (-H + 3.2 - 4) / 2, wl = H - 7.6; if (wl > 1.6) { put(FN.wardrobe, wx, UF, Q - 0.5, Math.PI, Math.min(wl, 4)); col(wx - Math.min(wl, 4) / 2, Q - 0.85, wx + Math.min(wl, 4) / 2, Q - 0.15, UF, UF + 2.35); }
  bx(b, wx - 0.75, UF, 3.4, wx + 0.75, UF + 0.86, 4.2, 0x2c2a32, F.WOOD); bx(b, wx - 0.8, UF + 0.86, 3.35, wx + 0.8, UF + 0.92, 4.25, 0xf0ece4, F.STONE, BT); col(wx - 0.8, 3.35, wx + 0.8, 4.25, UF, UF + 0.92); spot(['jewel', 'watch'], wx - 0.4, UF + 0.92, 3.8); spot(['bag', 'jewel'], wx + 0.45, UF + 0.92, 3.8, 0.4); K.troffer(b, S(wx), c1, zc + 4, 0.9, 0.5);
  safes.push({ px: -4.09, y: UF + 0.9, pz: 4.9, a: -Math.PI / 2 }); put(FN.bathroom, -H + 1.65, UF, Q - 1.6, Math.PI); K.troffer(b, S(-H + 1.6), c1, zc + 4, 0.6, 0.6);
  // the lounge: pool table, a neon, somewhere to sit; the guest room
  put(FN.poolTable, R, UF, -3.2, 0, [0x1f6b4a, 0x7a2f5a, 0x2f4f8a][sd % 3]); col(R - 1.4, -3.95, R + 1.4, -2.45, UF, UF + 0.85); for (const x of [-0.6, 0.6]) put(FN.pendant, R + x, c1, -3.2, 1.1, 0x1c1a20, 0.24); put(FN.sofa, H - 0.75, UF, -1.2, -Math.PI / 2, { w: 1.9, col: 0x2c2f36 }); col(H - 1.3, -2.2, H - 0.2, -0.2, UF, UF + 0.8); lift(UF, () => K.onWall(b, S(R + 0.6), zc + 0.42, Math.PI, () => K.flamingo(b, 0, 1.2, 0.05, 0.55))); spot(['statue', 'camera', 'guitar'], 4.6, UF + 0.02, -5.9 + (7.2 - Q), 0); spot(['guitar'], H - 0.4, UF + 0.02, -5.6 + (7.2 - Q), -Math.PI / 2);
  put(FN.bed, H - 1.35, UF, 3.7, -Math.PI / 2, { col: 0x3a5a8a }); col(H - 2.5, 2.7, H - 0.15, 4.7, UF, UF + 0.6); put(FN.nightstand, H - 0.5, UF, 5.2, -Math.PI / 2); spot(['camera', 'watch', 'laptop'], H - 0.62, UF + 0.51, 5.2, -Math.PI / 2); K.troffer(b, S(R), c1, zc + 3.6, 0.6, 0.6);
  // ---- the garage: concrete, a car under its cover, tools, the security desk and the alarm box
  const gx = H + GAR / 2, g0 = P.g0, g1 = P.g1; fl(H + 0.15, g0 + 0.15, P.GX - 0.15, g1 - 0.15, 0.03, 0x8f9093, F.STONE); ce(H, g0, P.GX, g1, 3.4, 0xd9d9d6); for (const [a, c, e, f] of [[H + 0.15, g0 + 0.15, H + 0.17, g1 - 0.15], [P.GX - 0.17, g0 + 0.15, P.GX - 0.15, g1 - 0.15]]) bx(b, a, 2.55, c, e, 3.4, f, 0xe4e4e0);
  K.coverCar(b, S(gx + 0.2), zc + g1 - 3.1, 0, [0xb9b2c4, 0xa3b6c4, 0xc4b9a3][sd % 3]); col(gx - 0.8, g1 - 5.4, gx + 1.2, g1 - 0.9, 0, 1.4);
  for (const z of [g1 - 1.5, g1 - 4.8]) K.tube(b, S(gx), 3.3, zc + z, 1.6, 'x'); K.tube(b, S(gx), 3.3, zc + g0 + 1.4, 1.6, 'x');
  K.desk(b, S(P.GX - 0.75), zc + g0 + 2.7, g * -Math.PI / 2, {}); col(P.GX - 1.2, g0 + 1.8, P.GX - 0.15, g0 + 3.6, 0, 0.8);
  K.onWall(b, S(P.GX - 0.17), zc + g0 + 2.7, g * -Math.PI / 2, () => { for (let i = 0; i < 3; i++) K.monitor(b, -0.7 + i * 0.7, 1.35, 0.03, 0.62, 0.42, sd + i); });
  K.onWall(b, S(H + 0.17), zc + g0 + 2.6, g * Math.PI / 2, () => { K.panelBox(b, 0, 0.95, 0.62, 0.8, 0x8a9096); b.boxMM(-0.16, 1.32, 0.18, 0.16, 1.52, 0.2, 0x3dff8b, F.EMIT); b.boxMM(-0.25, 1.86, 0, 0.25, 2.02, 0.03, 0xc4232b); K.word(b, 'ALARM', 0, 1.9, 0.034, 0.42, 0.08, 0xffffff, false); });
  const pp = P.at(H + 0.7, g0 + 2.6), panel = { x: pp[0], z: pp[1], y: 0 }; spot(['cash', 'watch'], P.GX - 0.7, 0.78, g0 + 1.98, 1);
  // ---- on the walls: a feature wall per room, curtains, cornices, a few prints
  const panel2 = (x0, x1, z, y0, y1, face, c, f, step) => { const k = Math.round((x1 - x0) / step); for (let i = 0; i < k; i++) { const p0 = x0 + (x1 - x0) * i / k; bx(b, p0 + 0.02, y0, z, p0 + (x1 - x0) / k - 0.02, y1, z + face * 0.035, c, f); } };
  const side = (px, z0, z1, y0, y1, face, c, f, step) => { const k = Math.round((z1 - z0) / step); for (let i = 0; i < k; i++) { const p0 = z0 + (z1 - z0) * i / k; bx(b, px, y0, p0 + 0.02, px + face * 0.035, y1, p0 + (z1 - z0) / k - 0.02, c, f); } };
  const dark = [0x4a3a30, 0x6a4030, 0x2f7f7a, 0x5a3f2a][s], warm = [0x8a5f3c, 0xc48a5a, 0xf2a0b0, 0x7a4f30][s];
  panel2(-H + 0.2, -4.1, 1.52, GF, c0 - 0.06, -1, dark, F.WOOD, 0.3);                          // behind the television
  side(-H + 0.16, -4.6, -1.0, UF, c1 - 0.06, 1, s === 2 ? 0xf2a0b0 : warm, F.WOOD, 0.24);        // behind the bed
  for (const [z0, z1] of [[0.6, Q - 0.2]]) { side(4.08, z0, z1, GF + 0.14, GF + 1.15, 1, 0x3a2a22, F.WOOD, 0.62); bx(b, 4.08, GF + 1.15, z0, 4.14, GF + 1.2, z1, 0x3a2a22, F.WOOD); } panel2(6, H - 0.2, 0.58, GF + 0.14, GF + 0.95, 1, 0x3a2a22, F.WOOD, 0.62);
  panel2(-3.9, -2.2, Q - 0.17, GF, c0, -1, warm, F.WOOD, 0.2);                                   // beside the front door
  const cur = (x0, x1, y, z, h) => { for (const [a, e] of [[x0 - 0.35, x0 + 0.25], [x1 - 0.25, x1 + 0.35]]) for (let k = 0; k < 5; k++) { const q = a + (e - a) * k / 5; bx(b, q, y + 0.02, z + (k % 2) * 0.05, q + (e - a) / 5 + 0.005, y + h, z + 0.07 + (k % 2) * 0.05, k % 2 ? 0xf0eade : 0xe2dacb, F.CLOTH); } bx(b, x0 - 0.45, y + h, z + 0.02, x1 + 0.45, y + h + 0.05, z + 0.08, 0xc9a75a, F.METAL, BT); };
  cur(L - (W - 1.6) / 2, L + (W - 1.6) / 2, GF, -Q + 0.19, 2.85); cur(L - (W - 2) / 2, L + (W - 2) / 2, UF, -Q + 0.19, 2.65); cur(R - (W - 2) / 2, R + (W - 2) / 2, UF, -Q + 0.19, 2.65); cur(R - (W - 3) / 2, R + (W - 3) / 2, UF, Q - 0.3, 2.65);
  for (const [x0, z0, x1, z1, y] of [[-H + 0.16, -Q + 0.16, -4.08, 1.52, c0], [4.08, -Q + 0.16, H - 0.16, 0.42, c0], [4.08, 0.58, H - 0.16, Q - 0.16, c0], [-H + 0.16, -Q + 0.16, -4.08, 1.52, c1], [4.08, -Q + 0.16, H - 0.16, 0.42, c1]]) for (const [a, c, e, f] of [[x0, z0, x1, z0 + 0.09], [x0, z1 - 0.09, x1, z1], [x0, z0, x0 + 0.09, z1], [x1 - 0.09, z0, x1, z1]]) bx(b, a, y - 0.1, c, e, y, f, 0xffffff, 255, BT);
  put(FN.art, 4.1, GF + 1.25, -5.9, Math.PI / 2, 0.9, 1.1, sd % 4); put(FN.art, R + 1.2, UF + 1.2, 0.59, 0, 1.3, 0.9, (sd + 1) % 4); put(FN.art, 3.91, UF + 1.2, -5, -Math.PI / 2, 1, 1.2, (sd + 2) % 4); put(FN.art, -4.1, GF + 1.3, -0.4, -Math.PI / 2, 0.8, 1.05, (sd + 3) % 4); put(FN.plant, H - 0.8, GF, -5.9, 0, { kind: 0, h: 1.6 }); put(FN.plant, -4.7, UF, -5.9, 0, { kind: 2, h: 1.9 });
  // ---- safes: the box in the wall (its door is a mesh of its own)
  for (const q of safes) wall(q.px, q.y, q.pz, q.a, () => { b.boxMM(-0.4, -0.4, -0.02, 0.4, 0.4, 0.02, 0x2a2c31, F.METAL); b.boxMM(-0.34, -0.34, 0.02, 0.34, 0.34, 0.022, 0x0c0c0e); for (const [x0, y0, x1, y1] of [[-0.42, -0.42, 0.42, -0.34], [-0.42, 0.34, 0.42, 0.42], [-0.42, -0.34, -0.34, 0.34], [0.34, -0.34, 0.42, 0.34]]) b.boxMM(x0, y0, 0, x1, y1, 0.2, 0x3a3d44, F.METAL, BT); });
  b.pop();
  const mesh = K.finish(scene, b, { show: true, mat: MAT.city });
  return { mesh, cols, doors, at, spots, safes: safes.slice(0, E.tier === 1 ? 1 : 2).map((q) => { const [x, z] = P.at(q.px, q.pz); return { x, y: q.y, z, yaw: E.yaw + g * q.a, art: !!q.art }; }), panel };
}

// ------------------------------------------------------------------ the way through the house (for the guards)
// nodes [px, pz, y]; links between nodes you can walk in a straight line
export function navOf(E) {
  if (E.nav) return E.nav;
  const { H, Q, L, R, gate, g0, GX, pool, ter } = plan(E), sx = -H - 1.9, rx = GX + 1.6, bz = ter - 0.8;
  const N0 = { step: [0, Q + 2.6, 0], door: [-0.4, Q - 1.3, GF], hall: [-1, 0.2, GF], back: [0, -Q + 1.2, GF], ter: [0, -Q - 3.6, GF], liv0: [-3, -3.4, GF], liv: [-5.3, -5.2, GF], lib0: [-3, 4.2, GF], lib: [-5.4, 4.2, GF], kit0: [3, -3.4, GF], kit1: [5, -3.6, GF], kit: [5.3, -1, GF], off: [5.4, 2.2, GF], off2: [R - 1, 2.4, GF], st0: [3.1, 6.0 - (7.2 - Q) * 0.6, GF], st1: [3.1, -1.1, UF], land: [0, -3, UF], mas0: [-5.4, -3.4, UF], mas: [L + 0.6, -5.2, UF], clo: [-5.5, 2.6, UF], lou: [5.4, -3.4, UF], lou2: [5.4, -1.2, UF], bed2: [5.4, 2, UF], balc: [0, -Q - 1.1, UF], bal0: [L, -Q - 1.1, UF], bal1: [R, -Q - 1.1, UF],
    fl: [sx, Q + 3.4, 0], sl: [sx, 0, 0], bl: [sx, bz, 0], br: [rx, bz, 0], sr: [rx, 0, 0], fr: [gate - 3.6, Q + 4.3, 0], drive: [gate, Q + 3.4, 0], pl: [pool[0] - 1, bz, 0], pr: [pool[2] + 1, bz, 0], gd0: [pool[0] - 1, pool[1] - 1.6, 0], gd1: [pool[2] + 1, pool[1] - 1.6, 0], g0: [H + GAR / 2, g0 - 1.2, 0], g1: [H + 1.6, g0 + 1.4, 0.03], g2: [H + 1.1, -1, 0.03], frr: [rx, Q + 1, 0] };
  const L0 = 'step-door door-hall hall-back back-ter hall-liv0 back-liv0 liv0-liv door-lib0 hall-lib0 lib0-lib back-kit0 hall-kit0 kit0-kit1 kit1-kit kit-off off-off2 door-st0 st0-st1 st1-land land-mas0 mas0-mas mas0-clo land-lou lou-lou2 lou2-bed2 land-balc balc-bal0 balc-bal1 step-fr step-fl fr-drive fl-sl sl-bl bl-pl pl-gd0 gd0-gd1 gd1-pr pr-br br-sr sr-frr frr-drive ter-pl ter-pr br-g0 pr-g0 g0-g1 g1-g2 g2-kit'.split(' ').map((e) => e.split('-'));
  const link = {}; for (const k in N0) link[k] = []; for (const [a, b] of L0) { link[a].push(b); link[b].push(a); }
  const P = plan(E), at = {}; for (const k in N0) { const [x, z] = P.at(N0[k][0], N0[k][1]); at[k] = [x, z, N0[k][2]]; }
  E.nav = { at, link }; return E.nav;
}
export const inHouse = (E, x, z, m = 0) => { const P = plan(E), [a, c] = P.inv(x, z); return (Math.abs(a) < P.H + m && Math.abs(c) < P.Q + m) || (a > P.H - 0.1 && a < P.GX + m && c > P.g0 - m && c < P.g1 + m); };
