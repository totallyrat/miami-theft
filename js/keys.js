// The Keys (map.js KEYS, shores.js): islands with beaches, capes and mangrove coves; the Overseas Highway; canals with a boat
// behind every house in Key Largo; motels, a fishing pier and a very big lobster in Islamorada; Marathon's boatyard and
// turtle hospital; Bahia Honda's beach under the old railway bridge; pines, a pond and small deer on Big Pine; and Key
// West: Duval Street's bars and balconies, conch houses, the lighthouse, the fort, the harbour and the Sunset Pier.
// Built into the city's chunk builders like the outskirts (culled + rendered with the rest of the map).
import * as THREE from './three.js';
import { Rng } from './game.js';
import { F, NATURE } from './models.js';
import { KEYS, KEYS_DOCKS, KEYS_SHOPS, AIRFIELDS } from './map.js';
import { airfield } from './airfields.js';
import { text, textPx } from './archi.js';
import { clip, inset, BEACH, LOW } from './shores.js';
import * as KT from './keykit.js';
import * as MS from './mainstreet.js';
import * as FN from './furniture.js';
import { stall } from './piers.js';

const { Site, N, rod, rn, pickn, shade, at, rbox, PASTEL } = KT;
const PI = Math.PI, M = F.METAL, E = F.EMIT, WD = F.WOOD, BT = { bottom: true }, NT = { top: false, bottom: false };
const GRASS = 0x5d7d43, SAND = 0xead6a4, WET = 0xcdb57f, MUD = 0x75704f, ASPH = 0x42413e, WALK = 0xc9c1b2, ROCK = 0xbdb39a, PLANK = 0xb08d64, WHITE = 0xfbf9f2;
const inR = (r, x, z, m = 0) => x > r.x0 - m && x < r.x1 + m && z > r.z0 - m && z < r.z1 + m;
const hit = (a, b, m = 0) => a.x0 < b.x1 + m && a.x1 > b.x0 - m && a.z0 < b.z1 + m && a.z1 > b.z0 - m;
// Lou's Bait & Ice (Marathon)
export const LOUS = { x: -1420, z: 3468, w: 16, d: 12, door: [-1420, 3461.4] };
// people to fill the place with (keyslife.js): { x, z, yaw, act, look?, y? }, and the things you can do
export const KEYS_LIFE = [], KEYS_DO = {};
const life = (S, lx, lz, a, act, o = {}) => { const [x, z] = S.W(lx, lz); KEYS_LIFE.push(Object.assign({ x, z, yaw: S.yaw + a, act }, o)); };

// somebody in a folding lawn chair (the chair stays when they get up)
const sitter = (S, x, z, a, o = {}) => { const { d } = S, c = pickn([0x2aa6a4, 0xf0568f, 0xf2c230, 0x3f6fb8], S.n + x); at(d, x, 0, z, a, () => { for (const s of [-1, 1]) { rod(d, [s * 0.29, 0, 0.26], [s * 0.29, 0.6, -0.26], 0.03, 0xd8dcde, M); rod(d, [s * 0.29, 0, -0.3], [s * 0.29, 0.6, 0.22], 0.03, 0xd8dcde, M); d.boxMM(s * 0.29 - 0.03, 0.6, -0.28, s * 0.29 + 0.03, 0.64, 0.24, WHITE); rod(d, [s * 0.29, 0.38, -0.22], [s * 0.29, 0.95, -0.42], 0.03, 0xd8dcde, M); } for (let k = 0; k < 4; k++) d.boxMM(-0.28, 0.39, -0.22 + k * 0.12, 0.28, 0.41, -0.13 + k * 0.12, k % 2 ? WHITE : c, F.CLOTH, BT); for (let k = 0; k < 4; k++) d.boxMM(-0.28, 0.47 + k * 0.12, -0.27 - k * 0.043, 0.28, 0.56 + k * 0.12, -0.25 - k * 0.043, k % 2 ? WHITE : c, F.CLOTH, BT); }); life(S, x, z, a, 'sit', o); };

// ------------------------------------------------------------------ the ground
// what the coast is like along the way: 0 sand, 1 mangrove, 2 rock. [x, z, radius, kind, beach width]
const COAST = {
  largo: [[-600, 2620, 260, 1, 2], [-600, 2470, 40, 0, 12], [-600, 2561, 34, 0, 8], [-600, 2930, 90, 1, 2], [-490, 2280, 70, 1, 2], [-388, 2420, 90, 0, 12], [-384, 2560, 50, 2, 3], [-384, 2740, 150, 2, 3], [-440, 3020, 90, 0, 16]],
  islamorada: [[-900, 2880, 230, 1, 3], [-1020, 2880, 40, 0, 11], [-780, 2880, 60, 0, 8], [-860, 3046, 60, 2, 4], [-780, 3050, 90, 0, 14], [-1000, 3046, 80, 0, 9]],
  longkey: [[-1080, 3400, 110, 1, 3], [-930, 3400, 80, 0, 15], [-1000, 3490, 70, 0, 9]],
  marathon: [[-1500, 3190, 330, 1, 3], [-1770, 3300, 130, 1, 3], [-1500, 3510, 60, 2, 3], [-1300, 3520, 100, 0, 14], [-1640, 3520, 90, 2, 4]],
  bahia: [[-1720, 3870, 60, 2, 4], [-1720, 4020, 150, 0, 26], [-1620, 3930, 70, 0, 18]],
  bigpine: [[-2150, 3840, 300, 1, 3], [-2060, 4100, 70, 0, 9]],
  sugarloaf: [[-2320, 4180, 130, 1, 3], [-2250, 4300, 80, 0, 9]],
  keywest: [[-2700, 4185, 160, 2, 3], [-2870, 4300, 110, 2, 4], [-2875, 4500, 45, 2, 3], [-2875, 4600, 80, 0, 13], [-2466, 4420, 90, 0, 17], [-2650, 4720, 260, 2, 4]],
};
const coast = (K, x, z) => { let best = [0, 7], bd = 1; for (const [cx, cz, r, k, w] of COAST[K.id] || []) { const d = Math.hypot(x - cx, z - cz) / r; if (d < bd) { bd = d; best = [k, w]; } } return best; };
const tri2 = (b, P, y, col, flag) => { if (P.length < 3) return; if (P.length === 4 && P.every((p, i) => p[0] === P[(i + 1) % 4][0] || p[1] === P[(i + 1) % 4][1])) { const X0 = Math.min(...P.map((p) => p[0])), X1 = Math.max(...P.map((p) => p[0])), Z0 = Math.min(...P.map((p) => p[1])), Z1 = Math.max(...P.map((p) => p[1])); b.quad([X0, y, Z1], [X1, y, Z1], [X1, y, Z0], [X0, y, Z0], col, flag); return; }
  const V = P.map((p) => new THREE.Vector2(p[0], p[1])); for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(V, [])) { const A = P[i], B = P[j], C = P[k], s = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]); if (Math.abs(s) < 1e-3) continue; const q = (p) => [p[0], y, p[1]]; if (s > 0) b.tri(q(A), q(C), q(B), col, flag); else b.tri(q(A), q(B), q(C), col, flag); } };
function island(city, K, blocked) {
  const n = K.pts.length, holes = (city.holes || []).filter((h) => K.has((h.x0 + h.x1) / 2, (h.z0 + h.z1) / 2)), cuts = K.cuts || [], C = K.pts.map((p) => coast(K, p[0], p[1]));
  const bw = C.map((_, i) => { let w = 0; for (let k = -4; k <= 4; k++) w += C[(i + k + n) % n][1]; return w / 9 * (0.85 + 0.3 * rn(i * 0.13 + K.seed)); }); // the beach gets wider and narrower
  // rings from under the water up to the grass
  const ring = (i, a, e) => { const f = (m) => (typeof m === 'function' ? m(i % n) : m), g = (m) => (typeof m === 'function' ? m((i + 1) % n) : m); return [inset(K, i + 1, g(a)), inset(K, i, f(a)), inset(K, i, f(e)), inset(K, i + 1, g(e))]; }, Y = (x, z) => { const d = K.sd(x, z); return d >= BEACH ? 0.004 : d > 0 ? LOW * (1 - d / BEACH) : LOW + d * 0.18; };
  const sandC = (k) => (k === 1 ? MUD : k === 2 ? 0xc4b48f : SAND), wetC = (k) => (k === 1 ? 0x5a5a40 : k === 2 ? 0x9d9374 : WET), g0 = (i) => BEACH + bw[i], g1 = (i) => BEACH + bw[i] + 3.5;
  for (let i = 0; i < n; i++) for (const [a, e, ya, ye, c, f] of [[-12, 0, -3.1, LOW, wetC(C[i][0]), F.SAND], [0, 2.6, LOW, LOW * 0.63, wetC(C[i][0]), F.SAND], [2.6, BEACH, LOW * 0.63, 0.004, sandC(C[i][0]), F.SAND], [BEACH, g0, 0.004, 0.004, sandC(C[i][0]), F.SAND], [g0, g1, 0.004, 0.004, C[i][0] === 1 ? 0x5d7440 : 0xa6a468, F.GRASS]]) {
    const q = ring(i, a, e), X0 = Math.min(...q.map((p) => p[0])), X1 = Math.max(...q.map((p) => p[0])), Z0 = Math.min(...q.map((p) => p[1])), Z1 = Math.max(...q.map((p) => p[1])), b = city.B((X0 + X1) / 2, (Z0 + Z1) / 2), cut = cuts.find((t) => hit(t, { x0: X0, x1: X1, z0: Z0, z1: Z1 }));
    if (!cut) { b.quad([q[0][0], ya, q[0][1]], [q[1][0], ya, q[1][1]], [q[2][0], ye, q[2][1]], [q[3][0], ye, q[3][1]], c, f); continue; }
    if (a < 0) continue; for (const P of [clip(q, -1e5, -1e5, 1e5, cut.z0), clip(q, -1e5, cut.z1, 1e5, 1e5), clip(q, -1e5, cut.z0, cut.x0, cut.z1)]) for (let k = 1; k + 1 < P.length; k++) { const p = (v) => [v[0], Y(v[0], v[1]), v[1]]; b.tri(p(P[0]), p(P[k]), p(P[k + 1]), c, f); }
  }
  // the green in the middle, cut round canals and pools
  const P = K.pts.map((_, i) => inset(K, i, g1(i))), xs = new Set(), zs = new Set(), S = 100; for (let x = Math.floor(K.bx0 / S) * S; x <= K.bx1 + S; x += S) xs.add(x); for (let z = Math.floor(K.bz0 / S) * S; z <= K.bz1 + S; z += S) zs.add(z);
  for (const r of [...holes, ...cuts]) { xs.add(r.x0).add(r.x1); zs.add(r.z0).add(r.z1); } const X = [...xs].sort((a, b) => a - b), Z = [...zs].sort((a, b) => a - b);
  for (let i = 0; i < X.length - 1; i++) for (let j = 0; j < Z.length - 1; j++) { const cx = (X[i] + X[i + 1]) / 2, cz = (Z[j] + Z[j + 1]) / 2; if (holes.some((h) => inR(h, cx, cz)) || cuts.some((h) => inR(h, cx, cz))) continue; tri2(city.B(cx, cz), clip(P, X[i], Z[j], X[i + 1], Z[j + 1]), 0, GRASS, F.GRASS); }
  // canal walls with a kerb you can sit on
  for (const c of cuts) { let xe = c.x0; while (xe < c.x1 && K.sd(xe, (c.z0 + c.z1) / 2) > -1) xe += 2; for (const [ax, az, bx, bz, nx, nz] of [[c.x0, c.z0, xe, c.z0, 0, 1], [c.x0, c.z1, xe, c.z1, 0, -1], [c.x0, c.z0, c.x0, c.z1, 1, 0]]) { const b = city.B((ax + bx) / 2, (az + bz) / 2), t = 0.5; const q = [[ax, -3, az], [bx, -3, bz], [bx, 0.05, bz], [ax, 0.05, az]]; if (-(bz - az) * nx + (bx - ax) * nz > 0) b.quad(q[0], q[1], q[2], q[3], 0xb3aa98, F.STONE); else b.quad(q[1], q[0], q[3], q[2], 0xb3aa98, F.STONE); b.boxMM(Math.min(ax, bx) - (nx ? t : 0), -0.6, Math.min(az, bz) - (nz > 0 ? t : 0), Math.max(ax, bx), 0.07, Math.max(az, bz) + (nz < 0 ? t : 0), 0xd8cfbc, F.STONE); } }
  // patches: drier, greener, sandy
  const area = (K.x1 - K.x0) * (K.z1 - K.z0), r = new Rng(K.seed * 977 + 5), dens = city.ultra ? 1 : city.low ? 0.35 : 0.7;
  for (let i = 0; i < area / 420 * dens; i++) { const x = r.range(K.x0, K.x1), z = r.range(K.z0, K.z1), R = r.range(3, 10), c = [0x5b7f3d, 0x7a944e, 0x8f9a5c, 0x54783a, 0xb0a873][r.int(0, 4)]; if (K.sd(x, z) < R + 13 || blocked(x, z, R + 1) || holes.some((h) => inR(h, x, z, R)) || cuts.some((h) => inR(h, x, z, R))) continue; const b = city.D(x, z), y = 0.004 + (i % 5) * 0.0012, m = 9, p = (k) => { const a = k / m * PI * 2, q = R * (0.7 + 0.4 * rn(i * 3.1 + k % m)); return [x + Math.cos(a) * q, y, z + Math.sin(a) * q]; }; for (let k = 0; k < m; k++) b.tri([x, y, z], p(k + 1), p(k), c, F.GRASS); }
  // what grows and lies on the shore
  for (let i = 0; i < n; i++) { const [k] = C[i], p = K.pts[i], q = rn(i * 7.7 + K.seed), near = cuts.some((c) => inR(c, p[0], p[1], 7)); if (near) continue;
    if (k === 1) { if (q < 0.75 * dens + 0.15) { const [x, z] = inset(K, i, -1.5 + q * 5); if (!blocked(x, z, 5)) KT.mangrove(city, x, z, 2.2 + rn(i + 3) * 1.9, i + K.seed); } if (q > 0.62 && dens > 0.5) { const [x, z] = inset(K, i, -6 - q * 3); if (!blocked(x, z, 7) && !city.map.onLand(x, z)) KT.mangrove(city, x, z, 1.8 + q * 1.4, i * 3 + K.seed); } }
    else if (k === 2) { for (let j = 0; j < (dens > 0.5 ? 3 : 1); j++) { const [x, z] = inset(K, i, -2.5 + rn(i + j * 5) * 6), s = 0.5 + rn(i * 3 + j) * 0.9; if (!blocked(x, z, 2)) N.rock(city.D(x, z), x + rn(j + i) * 2, LOW * 0.8, z, s * 1.3, s, s * 1.2, i * 5 + j, ROCK, 7, 5); } }
    else if (dens > 0.4) { const w = bw[i]; if (q < 0.7) { const [x, z] = inset(K, i, BEACH + w + 1 + rn(i) * 2); if (!blocked(x, z, 2)) KT.grassClump(city.D(x, z), x, z, 1.1, i); } if (q > 0.86) { const [x, z] = inset(K, i, BEACH + w * 0.6); if (!blocked(x, z, 5)) city.palmAt(x, z, 7 + q * 4); } } }
}

// ------------------------------------------------------------------ building it
export function buildKeys(city) {
  const m = city.map, rng = new Rng(88123), low = city.low;
  city.holes = city.holes || []; KEYS_LIFE.length = 0;
  const roads = m.roadRects.filter((r) => r.road.keys), pad = (r) => (r.road.town ? 3.4 : 2.5);
  const fields = AIRFIELDS.filter((A) => A.z > 2200).flatMap((A) => [{ x0: A.x0 - 25, x1: A.x1 + 25, z0: A.z - A.w / 2 - 10, z1: A.z + A.w / 2 + 10 }, A.lot, A.drive]);
  const taken = [...fields, ...Object.values(KEYS_SHOPS).map((s) => ({ x0: s.x - 17, x1: s.x + 17, z0: s.z - 14, z1: s.z + 14 })), { x0: LOUS.x - 13, x1: LOUS.x + 13, z0: LOUS.z - 11, z1: LOUS.z + 12 }, ...KEYS_DOCKS.map((r) => ({ x0: r.x0 - 1.5, x1: r.x1 + 1.5, z0: r.z0 - 1.5, z1: r.z1 + 1.5 }))];
  const cuts = KEYS.flatMap((K) => K.cuts || []);
  const nearRoad = (x, z, p) => roads.some((r) => inR(r, x, z, p));
  const blocked = (x, z, p) => nearRoad(x, z, p) || taken.some((r) => inR(r, x, z, p)) || cuts.some((r) => inR(r, x, z, p));
  const miss = []; if (typeof window !== 'undefined') window.KEYS_MISS = miss;
  // claim a footprint (w along the front, d deep), then build on it. front: how much of the yard towards the street comes with it
  const put = (name, x, z, yaw, w, d, fn, o = {}) => {
    const c = Math.abs(Math.cos(yaw)) > 0.7, W = (c ? w : d) / 2, D = (c ? d : w) / 2, r = { x0: x - W, x1: x + W, z0: z - D, z1: z + D };
    const why = roads.find((q) => hit(r, q, o.near === undefined ? 1 : o.near)) ? 'road' : taken.find((q) => hit(r, q, 0)) ? 'taken' : cuts.some((q) => hit(r, q, 0)) ? 'canal' : [[r.x0, r.z0], [r.x1, r.z0], [r.x1, r.z1], [r.x0, r.z1]].some(([a, b]) => !m.onKey(a, b, -(o.shore === undefined ? 5 : o.shore))) ? 'shore' : null;
    if (why && !o.force) { if (!o.quiet) miss.push([name, x, z, why]); return null; }
    taken.push(r); const S = new Site(city, x, z, yaw); const out = fn(S); S.end(); return out || S;
  };
  const face = { S: 0, E: PI / 2, N: PI, W: -PI / 2 };
  const C = { city, m, rng, low, put, blocked, taken, roads, nearRoad, face, cuts };

  streets(city, C);
  largo(C); islamorada(C); longkey(C); marathon(C); bahia(C); bigpine(C); sugarloaf(C); keywest(C);
  tackle(city, KEYS_SHOPS.tackle); dive(city, KEYS_SHOPS.dive); lous(city);
  for (const A of AIRFIELDS) if (A.z > 2200) airfield(city, A);
  docks(city);
  for (const K of KEYS) island(city, K, blocked);
  greens(C);
  city.holes.length = 0;
}

// asphalt, pavements with a kerb in the towns, lamps, the signs at both ends
function streets(city, C) {
  const { m, roads } = C;
  const minus = (list, h) => list.flatMap((r) => { if (!hit(r, h)) return [r]; const o = [], a = Math.max(r.z0, h.z0), e = Math.min(r.z1, h.z1); if (h.z0 > r.z0) o.push({ ...r, z1: h.z0 }); if (h.z1 < r.z1) o.push({ ...r, z0: h.z1 }); if (h.x0 > r.x0) o.push({ ...r, x1: h.x0, z0: a, z1: e }); if (h.x1 < r.x1) o.push({ ...r, x0: h.x1, z0: a, z1: e }); return o; });
  for (const r of roads) {
    const R = r.road, ns = R.dir === 'NS', town = R.town || (R.w >= 14 && !ns && (inR({ x0: -1090, x1: -700, z0: 2950, z1: 2970 }, r.x0 + 40, r.z0 + 7, 400) && r.z0 < 3000 || r.z0 > 3400 && r.z0 < 3430 && r.x0 < -1200 || r.z0 > 4300));
    city.groundRect(r.x0, r.z0, r.x1, r.z1, 0.012, ASPH, F.ASPH);
    if (!town) { for (const s of [-1, 1]) { const o = R.at + s * (R.w / 2 + 0.9), a = ns ? { x0: o - 0.9, x1: o + 0.9, z0: r.z0, z1: r.z1 } : { x0: r.x0, x1: r.x1, z0: o - 0.9, z1: o + 0.9 }; let P = [a]; for (const q of roads) if (q !== r) P = minus(P, q); for (const p of P) for (let t = ns ? p.z0 : p.x0; t < (ns ? p.z1 : p.x1); t += 12) { const e = Math.min(ns ? p.z1 : p.x1, t + 12), mid = (t + e) / 2; if (m.onKey(ns ? o : mid, ns ? mid : o, -BEACH)) city.groundRect(ns ? p.x0 : t, ns ? t : p.z0, ns ? p.x1 : e, ns ? e : p.z1, 0.009, 0xb7ab8a, F.SAND); } } }
    else for (const s of [-1, 1]) { const w = 3.2, a0 = R.at + s * R.w / 2, a1 = R.at + s * (R.w / 2 + w), lo = Math.min(a0, a1), hi = Math.max(a0, a1), a = ns ? { x0: lo, x1: hi, z0: r.z0, z1: r.z1 } : { x0: r.x0, x1: r.x1, z0: lo, z1: hi }; let P = [a]; for (const q of roads) if (q !== r) P = minus(P, q);
      for (const p of P) for (let t = ns ? p.z0 : p.x0; t < (ns ? p.z1 : p.x1) - 0.1; t += 10) { const e = Math.min(ns ? p.z1 : p.x1, t + 10), mid = (t + e) / 2; if (!m.onKey(ns ? R.at : mid, ns ? mid : R.at, -BEACH - 1)) continue; city.groundRect(ns ? p.x0 : t, ns ? t : p.z0, ns ? p.x1 : e, ns ? e : p.z1, 0.03, WALK, F.WALK); const k = s > 0 ? [a0, a0 + 0.22] : [a0 - 0.22, a0], b = city.D(ns ? a0 : mid, ns ? mid : a0); b.boxMM(ns ? k[0] : t, 0, ns ? t : k[0], ns ? k[1] : e, 0.07, ns ? e : k[1], 0xe2dccd, F.STONE); } }
    // lamps: tall ones on the highway, lanterns in town
    const L = ns ? r.z1 - r.z0 : r.x1 - r.x0, t0 = ns ? r.z0 : r.x0; for (let t = 14, i = 0; t < L - 8; t += R.town ? 21 : 46, i++) { const s = i % 2 ? 1 : -1, off = s * (R.w / 2 + (R.town ? 0.75 : 2.4)), x = ns ? R.at + off : t0 + t, z = ns ? t0 + t : R.at + off; if (!m.onKey(x, z, -BEACH) || roads.some((q) => q !== r && inR(q, x, z, 2)) || C.taken.some((q) => inR(q, x, z, 0.5))) continue;
      if (R.town) KT.lampKeys(city, x, z); else { const b = city.D(x, z), ax = ns ? -s * 2 : 0, az = ns ? 0 : -s * 2; b.cyl(x, 0, z, 0.13, 8.4, 9, 0x9aa3a6, M, 'y', 0.08); rod(b, [x, 8.2, z], [x + ax, 8.6, z + az], 0.09, 0x9aa3a6, M); b.boxMM(x + ax - (ns ? 0.45 : 0.16), 8.45, z + az - (ns ? 0.16 : 0.45), x + ax + (ns ? 0.45 : 0.16), 8.6, z + az + (ns ? 0.16 : 0.45), 0x9aa3a6, M); b.boxMM(x + ax - (ns ? 0.38 : 0.12), 8.42, z + az - (ns ? 0.12 : 0.38), x + ax + (ns ? 0.38 : 0.12), 8.45, z + az + (ns ? 0.12 : 0.38), 0xfff2cc, E, BT); city.lampPos.push(x + ax, 8.4, z + az); city.collider(x - 0.2, z - 0.2, x + 0.2, z + 0.2, 8.5, 'pole'); } }
  }
  sign(city, -490, 2232, PI, 14, 'OVERSEAS HIGHWAY', '↓ THE KEYS · KEY WEST');
}

// a row of plots along a street. road: { ax, at, w }, side +1 / -1, from..to; fn(S, plot width, i) builds, w = plot width, d = how deep, set = front yard
function row(C, name, road, side, from, to, w, d, fn, o = {}) {
  const n = Math.max(1, Math.floor((to - from) / w)), W = (to - from) / n, off = road.w / 2 + 3.4 + (o.set || 0) + d / 2; let k = 0;
  for (let i = 0; i < n; i++) { const t = from + (i + 0.5) * W, x = road.ax === 'x' ? t : road.at + side * off, z = road.ax === 'x' ? road.at + side * off : t, yaw = road.ax === 'x' ? (side > 0 ? PI : 0) : side > 0 ? -PI / 2 : PI / 2; if (C.put(name, x, z, yaw, W - (o.gap === undefined ? 0.4 : o.gap), d, (S) => fn(S, W, i), Object.assign({ quiet: true }, o))) k++; }
  return k;
}
// a home on its plot (w x d, the building pushed back): fence, path, letterbox, flowers, a palm, something in the yard
function home(S, w, d, kind, o = {}) {
  const q = S.n, dp = kind === 'trailer' ? 3.6 : 8.6, bw = kind === 'conch' ? Math.min(w - 4, 9.5) : kind === 'stilt' ? Math.min(w - 6, 11) : kind === 'trailer' ? Math.min(w - 2.5, 11) : Math.min(w - 5.5, 12), zc = -d / 2 + dp / 2 + (o.back || 1.5), S2 = sub(S, kind === 'stilt' ? 0.8 : 0, zc), front = d / 2;
  let ent = 0, zf = zc + dp / 2; if (kind === 'conch') { const r = KT.conch(S2, { w: bw, d: dp, fl: o.fl || (rn(q + 6) < 0.35 ? 2 : 1), seed: q }); ent = r.dx; zf += r.pd + 0.9; } else if (kind === 'stilt') { KT.stilt(S2, { w: bw, d: dp, seed: q }); zf += 2.6; ent = -bw * 0.2; } else if (kind === 'trailer') { KT.trailer(S2, { w: bw, seed: q, silver: rn(q + 8) < 0.22 }); zf += 2; ent = -1; } else { KT.bungalow(S2, { w: bw, d: dp, seed: q, drive: front - zc, carport: bw + 4 < w }); ent = 0; }
  S2.end(); const { b, d: D } = S, gap = [w / 2 - 0.4 + ent - 1, w / 2 - 0.4 + ent + 1];
  if (front - zf > 0.6) N.slabs(b, ent, zf, ent, front, 1.3, 0.02, 0xd9cdb6, q, 0.9);
  if (kind === 'conch' || (kind === 'bung' && rn(q + 11) < 0.3)) KT.pickets(S, -w / 2 + 0.4, front - 0.2, w / 2 - 0.4, front - 0.2, { gap }); else if (kind !== 'trailer' && rn(q + 12) < 0.5) { N.hedge(D, -w / 2 + 0.5, front - 0.9, ent - 1.6, front - 0.3, 0.8); N.hedge(D, ent + 1.6, front - 0.9, w / 2 - (kind === 'bung' ? 4.8 : 0.5), front - 0.3, 0.8); }
  KT.mailbox(S, ent + 1.3, front + 0.1, pickn([0x2f8f9a, 0xf0568f, 0xf6f3ec, 0xf2c230], q + 2));
  const fl = [0xff5fa2, 0xf2c230, 0xff7a4a, 0xc45fd8, 0xffffff]; for (let k = 0; k < (KT.lod() ? 5 : 2); k++) { const x = -bw / 2 + (k + 0.5) * bw / 5; if (Math.abs(x - ent) > 1.4) N.bush(D, x, zf + (kind === 'stilt' ? 0.3 : -0.4) + 0.3, 0.55 + rn(q + k) * 0.3, q + k * 3, rn(q + k * 5) < 0.6 ? pickn(fl, q + k) : 0); }
  const px = (rn(q + 3) < 0.5 ? -1 : 1) * (w / 2 - 1.8); if (kind !== 'trailer' || rn(q) < 0.4) { if (rn(q + 13) < 0.62) S.palm(px, front - 2.6, 6.5 + rn(q + 1) * 4.5); else S.tree(px * 0.92, front - 3, 5.5 + rn(q) * 2, pickn([0xd8472e, 0x4c8f3e, 0x58963f, 0xe88a2c], q + 9)); }
  if (KT.lod()) { const k = Math.floor(rn(q + 21) * 6), x = -px * 0.8, z = front - 2.2; if (k === 0) KT.bike(D, x, z, 0.8, 0xf0568f); else if (k === 1) KT.kayak(D, x, 0, z, 1.4, 0xe8662a); else if (k === 2) KT.traps(D, x - 0.6, z, 5, q); else if (k === 3) KT.banana(D, x, z, 3, q); else if (k === 4) flamingos(D, x, z, q); else D.boxMM(x - 0.35, 0, z - 0.35, x + 0.35, 1.0, z + 0.35, 0x2f6f5e); }
}
const flamingos = (d, x, z, q) => { for (let k = 0; k < 3; k++) at(d, x + k * 0.8 - 0.8, 0, z + rn(q + k) * 0.8, rn(q + k * 2) * 6, () => { d.cyl(-0.06, 0, 0, 0.012, 0.55, 5, 0x4a4a4a, M); d.cyl(0.06, 0, 0, 0.012, 0.55, 5, 0x4a4a4a, M); d.sphere(0, 0.72, 0, 0.13, 0.17, 0.27, 9, 6, 0xff6fa8); rod(d, [0, 0.8, 0.2], [0, 1.08, 0.3], 0.05, 0xff6fa8, 255); rod(d, [0, 1.08, 0.3], [0, 1.14, 0.42], 0.05, 0xff6fa8, 255); rod(d, [0, 1.13, 0.42], [0, 1.02, 0.5], 0.035, 0x2a2224, 255); }); };
// a second frame inside a Site
function sub(S, lx, lz, a = 0) { const [x, z] = S.W(lx, lz); S.end(); const T = new Site(S.city, x, z, S.yaw + a), end = T.end.bind(T); T.end = () => { end(); S.b.push(S.m); S.d.push(S.m); }; return T; }
const HWY = (at0, ax = 'x') => ({ ax, at: at0, w: 14 }), ST = (at0, ax) => ({ ax, at: at0, w: 10 });

// ------------------------------------------------------------------ KEY LARGO: the way in, a motel, the marina, canals
function largo(C) {
  const { put, face, city } = C, H = HWY(-490, 'z');
  put('welcome', -514, 2322, face.E, 16, 8, (S) => { yard(S, -8, -3, 8, 4); welcome(S); });
  put('fuel', -468, 2352, face.W, 28, 23, (S) => { MS.gasStation(S, { name: 'SUNFISH FUEL', c1: 0xe8662a, c2: 0xf2c230 }); });
  put('visitor', -516, 2352, face.E, 20, 18, (S) => { const T = sub(S, 0, -2); KT.conch(T, { w: 13, d: 8, fl: 1, col: 0xf6dc96, style: 0, shut: 0x2f6f5e }); T.end(); KT.poleSign(S, 'VISITOR CENTER', -6.5, 8, { w: 4.4, h: 1.1, y: 1.6, bg: 0x2f6f5e, col: WHITE, pole: 0x8a6a48 }); });
  put('motel', -455, 2436, face.W, 62, 44, (S) => { const T = sub(S, 0, -16); MS.motel(T, { w: 48, fl: 2, col: 0xf6b8a4, trim: 0x2f9fa0 }); T.end(); MS.pool(S, -10, -3, 6, 5, { patio: 3.4 }); KT.poleSign(S, 'CORAL COURT', -24, 19, { w: 6.4, h: 2.2, y: 4.6, sub: 'MOTEL · POOL · VACANCY', bg: 0x1f3a44, col: 0xff8fb4, subc: 0x8ff0e0, emit: true, pole: 0xf2f0e6, arrow: 0xffd24a }); parking(S, 12, 4, 30, 19, 6); lane(S, 21, 18.9, 27); yard(S, -16, -7, 11, 12); for (const x of [-27, -18, -14.5, 10]) S.palm(x, 10 + rn(x) * 4, 8 + rn(x * 2) * 4); sitter(S, -4, -5.6, 0); life(S, 9, 1, -PI / 2, 'talk'); life(S, 10.4, 1, -PI / 2 + PI, 'listen'); }, { shore: 2 });
  row(C, 'largo shops', H, -1, 2372, 2446, 12.3, 16, (S, w, i) => { const a = [['SHELL SHOCKED', 'shirts', 0x9ad0c0], ['CORAL COFFEE', 'sweets', 0xf6dc96], ['REEF ROOMS', 'art', 0xf3b8a8], ['THE BAIT JAR', 'bottles', 0xb4cbea], ['OVERSEAS HATS', 'hats', 0xf0a7a0], ['PADDLE KINGS', 'boards', 0x9ad0df]][i % 6], T = sub(S, 0, -0.5); MS.shop(T, { w: w - 0.5, d: 13, name: a[0], kind: a[1], col: a[2], top: ['step', 'gable', 'flat'][i % 3], awn: [0x2aa6a4, 0xf0568f, 0xe8662a][i % 3] }); T.end(); }, { set: 1 });
  row(C, 'bayside', H, -1, 2452, 2548, 19, 30, (S, w) => home(S, w, 30, rn(S.n) < 0.5 ? 'stilt' : 'bung', { back: 3 }), { set: 1 });
  // Marina Road: the boat barn, the harbour office, the fish house; on the bay side a restaurant out over the water
  put('boat barn', -444, 2583, face.N, 34, 22, (S) => { boatBarn(S); }); put('harbour', -444, 2536, face.S, 30, 20, (S) => { const T = sub(S, -5, -3); MS.shop(T, { w: 14, d: 12, name: 'KEY LARGO MARINA', kind: 'boards', col: 0xfbf9f2, top: 'gable', roof: 0x2f8f9a, awn: 0x2f8f9a, sub: 'FUEL · ICE · TALL TALES' }); T.end(); KT.traps(S.d, 6, -4, 12, 3); KT.traps(S.d, 9.4, -5, 9, 5); for (const [x, y] of [[7, 3], [12, 5]]) KT.cafe(S, x, y, 0x2f8f9a); life(S, 7, 1.6, 0, 'talk'); life(S, 7, 4.4, PI, 'listen'); });
  put('perch lot', -548, 2584, face.N, 44, 24, (S) => { parking(S, -20, -8, 20, 9, 9); for (const x of [-19, 0, 19]) S.palm(x, -10, 9); });
  perch(city);
  // Snug Harbor: trailers under the palms
  for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) put('trailer', -516 - i * 19, 2618 + j * 17, face.N, 16, 14, (S) => { const T = sub(S, 0, -2); KT.trailer(T, { w: 11, seed: S.n, silver: (i + j * 2) % 5 === 1 }); T.end(); if (rn(S.n) < 0.6) S.palm(6.8, 4, 7 + rn(S.n) * 3); flamingos(S.d, -5, 4.5, S.n); if ((i + j) % 3 === 0) { KT.parasol(S.d, 4, 4.4, 0xf2c230); sitter(S, 4, 5.2, 0, { rare: true }); } }, { quiet: true });
  put('snug sign', -505, 2612, face.E, 3, 9, (S) => { KT.poleSign(S, 'SNUG HARBOR', 0, 0, { w: 5, h: 1.6, y: 3.4, sub: 'TRAILER VILLAGE', bg: 0xf6e3a4, col: 0x7a3a34, pole: 0x8a6a48 }); }, { quiet: true });
  // the lanes between the canals: a boat behind every house
  for (const z of [2695, 2775, 2855]) for (const s of [-1, 1]) {
    row(C, 'canal', ST(z, 'x'), s, -480, -408, 18, 21, (S, w) => { const t = rn(S.n + 1); home(S, w, 21, t < 0.4 ? 'stilt' : t < 0.75 ? 'conch' : 'bung', { back: 3.4 }); if (z < 2850 || s < 0) canalDock(S, w); }, { shore: 1 });
  }
  row(C, 'west lane', ST(2855, 'x'), -1, -566, -502, 16, 22, (S, w) => home(S, w, 22, rn(S.n) < 0.5 ? 'conch' : 'bung')); row(C, 'west lane', ST(2855, 'x'), 1, -566, -502, 16, 22, (S, w) => home(S, w, 22, rn(S.n) < 0.5 ? 'stilt' : 'conch'));
  row(C, 'pines', H, -1, 2692, 2832, 20, 28, (S, w) => home(S, w, 28, rn(S.n) < 0.4 ? 'conch' : rn(S.n + 1) < 0.5 ? 'stilt' : 'bung'), { set: 1 });
  put('chapel', -523, 2912, face.E, 24, 27, (S) => { const T = sub(S, 0, -3); MS.chapel(T, 'STAR OF THE SEA'); T.end(); for (const x of [-10, 10]) S.tree(x, 8, 7, 0x4c8f3e); });
  put('beach park', -436, 2968, face.N, 60, 40, (S) => { beachPark(S, 60, 40); }, { shore: 6 });
}
function welcome(S) { const { b, d } = S; b.boxMM(-7, 0, -0.8, 7, 0.8, 0.8, ROCK, F.STONE); rbox(b, -6.2, 0.8, -0.3, 6.2, 3.6, 0.3, 0.12, 0x2f7f86, WD); for (const s of [1, -1]) at(b, 0, 0, 0, s > 0 ? 0 : PI, () => { text(b, 'WELCOME TO', 0, 2.85, 0.31, textPx('WELCOME TO', 5, 0.42), 0xffe9b0, E); text(b, 'THE FLORIDA KEYS', 0, 1.9, 0.31, textPx('THE FLORIDA KEYS', 11, 0.72), WHITE, E); text(b, 'SLOW DOWN. THE FISH ARE NOT GOING ANYWHERE.', 0, 1.2, 0.31, textPx('SLOW DOWN. THE FISH ARE NOT GOING ANYWHERE.', 10.4, 0.3), 0xbff0e8, E); }); S.col(-7, -0.9, 7, 0.9, 3.6);
  // a pink conch on top, as big as a car
  at(b, 0, 3.6, 0, 0.4, () => { for (let k = 0; k < 6; k++) { const r = 1.15 * Math.pow(0.68, k); b.sphere(-0.8 + k * 0.62 + (k ? 0.1 : 0), 0.9 - k * 0.02, 0, r * 0.85, r, r, 14, 9, k % 2 ? 0xf6d2b8 : 0xf0b8a0); for (let j = 0; j < 6; j++) { const a = j / 6 * PI * 2; b.cyl(-0.8 + k * 0.62, 0.9 + Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9, 0.16 * r, 0.3 * r, 7, 0xfbe8d4, 255, 'y', 0.02); } } b.sphere(-1.5, 0.75, 0.5, 0.75, 0.85, 0.5, 14, 9, 0xff8fa0); b.sphere(-1.6, 0.75, 0.72, 0.5, 0.62, 0.36, 12, 8, 0xffb8b0); }); for (const x of [-6.2, 6.2]) { N.agave(d, x, 1.6, 1.1, x, 0x5d8f6a); S.palm(x * 1.15, -2.2, 9 + x * 0.2); } for (let k = 0; k < 7; k++) N.bush(d, -4.8 + k * 1.6, 1.5, 0.6, k, [0xff5fa2, 0xf2c230, 0xff7a4a][k % 3]); }
// marked bays on crushed shell, a few cars asleep in them
const yard = (S, x0, z0, x1, z1, c = 0xd8c79c) => { const b = S.b, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = (x1 - x0) / 2, h = (z1 - z0) / 2, n = 28, p = (k) => { const a = k / n * PI * 2, C0 = Math.cos(a), S0 = Math.sin(a), q = Math.pow(Math.pow(Math.abs(C0), 4) + Math.pow(Math.abs(S0), 4), -0.25) * (0.94 + 0.08 * rn(k % n + S.n)); return [cx + C0 * w * q, 0.0115, cz + S0 * h * q]; }; for (let k = 0; k < n; k++) b.tri([cx, 0.0115, cz], p(k + 1), p(k), c, F.SAND); }; // raked sand, with an edge nobody keeps
const lane = (S, x, z0, z1, w = 6) => S.b.boxMM(x - w / 2, 0, z0, x + w / 2, 0.0145, z1, 0xb9b1a0, F.STONE);
function parking(S, x0, z0, x1, z1, n) { const { b, d } = S; b.boxMM(x0, 0, z0, x1, 0.016, z1, 0xb9b1a0, F.STONE); for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n; d.quad([x - 0.06, 0.022, z0 + 5], [x + 0.06, 0.022, z0 + 5], [x + 0.06, 0.022, z0 + 0.2], [x - 0.06, 0.022, z0 + 0.2], WHITE); } for (let i = 0; i < n; i++) { const x = x0 + (x1 - x0) * (i + 0.5) / n; d.boxMM(x - 0.85, 0.016, z0 + 0.3, x + 0.85, 0.15, z0 + 0.5, 0xd8d0be); if (rn(S.n + i * 7) < 0.45) parked(S, x, z0 + 2.9, rn(S.n + i) < 0.5 ? 0 : PI, S.n + i); } }
export function parked(S, x, z, a, q) { // a simple car (scenery: it doesn't drive)
  const { d } = S, c = pickn([0xf6f3ec, 0x2f5f8a, 0xc83a2c, 0x9ad0c0, 0x33363c, 0xe9b23a, 0xb9bec4], q), w = 0.92; at(d, x, 0, z, a, () => { rbox(d, -w, 0.32, -2.15, w, 0.88, 2.15, 0.16, c); d.taper(0, 0.86, -0.2, 1.66, 2.5, 0.56, 1.36, 1.5, 0x22303a, F.GLASS); d.boxMM(-0.68, 1.41, -0.92, 0.68, 1.45, 0.5, c); for (const s of [-1, 1]) { for (const t of [-1.32, 1.32]) { d.cyl(s * 0.86 - 0.1, 0.34, t, 0.34, 0.2, 14, 0x1a1a1c, F.RUBBER, 'x'); d.cyl(s * 0.97 - 0.01, 0.34, t, 0.2, 0.02, 10, 0xc4c9ce, M, 'x'); } d.boxMM(s * 0.62 - 0.2, 0.6, 2.12, s * 0.62 + 0.2, 0.74, 2.17, 0xfff2d8, E); d.boxMM(s * 0.66 - 0.18, 0.62, -2.17, s * 0.66 + 0.18, 0.76, -2.13, 0xc8281e, E); } }); const r = Math.abs(Math.cos(a)) > 0.7; S.col(x - (r ? 0.95 : 2.2), z - (r ? 2.2 : 0.95), x + (r ? 0.95 : 2.2), z + (r ? 2.2 : 0.95), 1.4);
}
function canalDock(S, w) { // planks along the canal wall behind the house, a boat on its lines, crab traps, a light
  const { b, d, city } = S, z = -14.1; b.boxMM(-w / 2 + 2, 0.05, z - 1.7, w / 2 - 2, 0.12, z + 0.4, PLANK, WD, BT); for (let x = -w / 2 + 2.4; x < w / 2 - 2; x += 3) b.cyl(x, -2.8, z - 1.6, 0.13, 3.6, 8, 0x6a4d33, WD); S.plat(-w / 2 + 2, z - 1.7, w / 2 - 2, z + 0.4, 0.12); N.slabs(b, 0, z + 0.6, 0, -9.6, 1.1, 0.02, 0xd9cdb6, S.n, 0.9);
  const q = rn(S.n + 5), k = q < 0.16 ? 'house' : q < 0.4 ? 'skiff' : q < 0.75 ? 'console' : 'bay', [x, y] = S.W(1, z - 1.9 - { house: 2.5, skiff: 1.15, console: 1.6, bay: 1.6 }[k]); if (q > 0.08) S.out(() => KT.moor(city, x, y, S.yaw + (q < 0.5 ? PI / 2 : -PI / 2), k, S.n)); KT.traps(d, -w / 2 + 3.6, z + 1.3, 3, S.n); N.gardenLight(d, w / 2 - 2.4, z + 0.9, 0.9);
}
function boatBarn(S) { // an open steel shed with boats asleep on racks, and a big forklift
  const { b, d } = S, w = 34, dp = 14, h = 9.5, z0 = -9; b.boxMM(-17, 0, -11, 17, 0.02, 11, 0xb3ac9c, F.STONE); b.boxMM(-w / 2, 0, z0, w / 2, h, z0 + 0.25, 0x2f7f8f, 255); S.col(-w / 2, z0, w / 2, z0 + 0.3, h); for (const s of [-1, 1]) { b.boxMM(s * w / 2 - 0.12, 0, z0, s * w / 2 + 0.12, h, z0 + dp, 0x2f7f8f); S.col(s * w / 2 - 0.15, z0, s * w / 2 + 0.15, z0 + dp, h); }
  KT.sheet(b, [-w / 2 - 0.5, h - 0.2, z0 + dp + 1], [w / 2 + 0.5, h - 0.2, z0 + dp + 1], [w / 2 + 0.5, h + 1.4, z0 - 0.4], [-w / 2 - 0.5, h + 1.4, z0 - 0.4], 0.2, 0xe6e8e4); b.boxMM(-w / 2, h - 1.5, z0 + dp - 0.1, w / 2, h - 0.1, z0 + dp + 0.05, 0xf6f3ec); text(b, 'KEY LARGO DRY STACK', 0, h - 1.15, z0 + dp + 0.06, textPx('KEY LARGO DRY STACK', 20, 0.7), 0x24405f, 255);
  for (let i = 0; i <= 6; i++) { const x = -w / 2 + 0.5 + i * (w - 1) / 6; for (const z of [z0 + 2, z0 + dp - 2]) b.boxMM(x - 0.12, 0, z - 0.12, x + 0.12, h, z + 0.12, 0xd9a02a); S.col(x - 0.2, z0 + dp - 2.2, x + 0.2, z0 + dp - 1.8, h, 'pole'); } for (let f = 0; f < 3; f++) for (const z of [z0 + 2, z0 + dp - 2]) b.boxMM(-w / 2 + 0.5, 0.3 + f * 2.9, z - 0.09, w / 2 - 0.5, 0.5 + f * 2.9, z + 0.09, 0xd9a02a);
  for (let i = 0; i < 6; i++) for (let f = 0; f < 3; f++) { const q = S.n + i * 3 + f * 7; if (rn(q) < 0.22) continue; const x = -w / 2 + 0.5 + (i + 0.5) * (w - 1) / 6; at(f ? d : b, x, 0.86 + f * 2.9, z0 + dp / 2 - 0.3, 0, () => KT.boat(f ? d : b, rn(q + 1) < 0.35 ? 'skiff' : 'bay', q)); } S.col(-w / 2, z0 + 1, w / 2, z0 + dp - 2.5, 3);
  at(d, 9, 0, 8, 2.4, () => { rbox(d, -1.1, 0.5, -2, 1.1, 1.7, 1.2, 0.12, 0xe8662a); d.boxMM(-0.8, 1.7, -1, 0.8, 3.1, 0.6, 0x24303a, F.GLASS); for (const s of [-1, 1]) { for (const t of [-1.3, 0.9]) d.cyl(s * 1.15 - 0.2, 0.62, t, 0.62, 0.4, 14, 0x1a1a1c, F.RUBBER, 'x'); d.boxMM(s * 0.7 - 0.1, 0.2, 1.3, s * 0.7 + 0.1, 6, 1.5, 0x33363c, M); d.boxMM(s * 0.7 - 0.09, 0.3, 1.5, s * 0.7 + 0.09, 0.4, 4.6, 0x33363c, M); } }); S.col(7, 5.4, 11, 11, 2);
  S.light(-8, h - 1, 2); S.light(8, h - 1, 2);
}
// The Pelican's Perch: a restaurant on stilts at the end of its own pier on the bay side
function perch(city) {
  const S = new Site(city, -659, 2561, PI / 2), { b, d } = S; // (local +z = back towards the land)
  b.boxMM(-7, 0.03, -1, 7, 3.3, 5.6, 0xf3b8a8, WD); { const t = new THREE.Matrix4().makeTranslation(0, 0, 2.3); b.push(t); d.push(t); KT.hip(S, 14, 6.6, 3.3, 2.0, { col: 0x2f8f9a, eave: 0.8 }); b.pop(); d.pop(); }
  S.col(-7, -1, 7, 5.6, 5, 'building'); b.push(new THREE.Matrix4().makeTranslation(0, 0, 5.6)); d.push(new THREE.Matrix4().makeTranslation(0, 0, 5.6)); KT.door(S, 0, 0.03, { w: 1.7, h: 2.3, glass: true, col: 0x2f6f5e }); for (const x of [-4.6, 4.6]) KT.win(S, x, 0.9, 2.4, 1.5, { lit: true }); KT.board(S, "THE PELICAN'S PERCH", 0, 2.62, 9.6, 0.6, { bg: 0x24405f, col: 0xffe2a0, emit: true, z: 0.05 }); b.pop(); d.pop();
  for (let i = 0; i < 6; i++) { const x = -8.5 + i * 3.4, z = -5.2; KT.cafe(S, x, z, i % 2 ? 0xf0568f : 0x2aa6a4); if (i % 2) life(S, x, z + 1, PI, 'talk', { rare: i > 3 }); } KT.railing(S, -11, -8.8, 11, -8.8, 0.03); KT.railing(S, -11, -8.8, -11, 9, 0.03); KT.railing(S, 11, -8.8, 11, 9, 0.03); KT.lights(d, [-11, 3.1, -8.8], [11, 3.1, -8.8], 0.6); KT.lights(d, [-11, 3.1, -8.8], [-7, 3.3, -1], 0.4); KT.lights(d, [11, 3.1, -8.8], [7, 3.3, -1], 0.4); for (const x of [-11, 11]) b.cyl(x, 0, -8.8, 0.07, 3.3, 8, 0x6a4d33, WD); S.light(0, 3, -5); S.end();
}
function beachPark(S, w, dp) { // picnic shelters, grills, kayaks to rent, a volleyball net
  const { b, d } = S; for (let k = 0; k < 3; k++) { const x = -w / 2 + 8 + k * 14; shelter(S, x, 5); if (k !== 1) life(S, x, 5.78, PI, 'sit'); } KT.kayak(d, w / 2 - 12, 0.02, -2, 0.1, 0xe8662a); KT.kayak(d, w / 2 - 11, 0.02, -2, 0.1, 0xf2c230); KT.kayak(d, w / 2 - 10, 0.02, -2, 0.1, 0x2f8fc0); KT.poleSign(S, 'KAYAKS', w / 2 - 14, 1, { w: 2.4, h: 0.9, y: 1.2, bg: 0xf6e3a4, col: 0x2f6f8a, pole: 0x8a6a48 }); volley(S, 0, -8); for (let k = 0; k < 6; k++) S.palm(-w / 2 + 4 + k * 10, 11 - rn(k) * 5, 8 + rn(k + 2) * 4); void b; void dp; }
function shelter(S, x, z) { const { b, d } = S; b.boxMM(x - 2.6, 0, z - 2.2, x + 2.6, 0.04, z + 2.2, 0xcfc8ba, F.STONE); for (const s of [-1, 1]) for (const t of [-1, 1]) { b.boxMM(x + s * 2.3 - 0.09, 0, z + t * 1.9 - 0.09, x + s * 2.3 + 0.09, 2.6, z + t * 1.9 + 0.09, 0x8a6a48, WD); S.col(x + s * 2.3 - 0.12, z + t * 1.9 - 0.12, x + s * 2.3 + 0.12, z + t * 1.9 + 0.12, 2.6, 'pole'); } const T = { b, d }; at(b, x, 0, z, 0, () => { d.push(new THREE.Matrix4().makeTranslation(x, 0, z)); KT.hip(T, 4.8, 4, 2.6, 1.3, { col: 0x9a6a48, eave: 0.7, tin: false }); d.pop(); }); at(d, x, 0, z, 0, () => { d.boxMM(-1, 0.7, -0.4, 1, 0.76, 0.4, 0xa88a62, WD); for (const s of [-1, 1]) { d.boxMM(-1, 0.42, s * 0.72 - 0.14, 1, 0.47, s * 0.72 + 0.14, 0xa88a62, WD); d.boxMM(s * 0.7 - 0.05, 0, -0.8, s * 0.7 + 0.05, 0.7, 0.8, 0x7a5a3a, WD); } }); S.col(x - 1, z - 0.8, x + 1, z + 0.8, 0.8); d.cyl(x + 3.4, 0, z, 0.05, 0.8, 8, 0x2a2c30, M); d.boxMM(x + 3.1, 0.8, z - 0.25, x + 3.7, 1.0, z + 0.25, 0x2a2c30, M); }
function volley(S, x, z) { const { d } = S; for (const s of [-1, 1]) { d.cyl(x + s * 4.6, 0, z, 0.06, 2.5, 8, 0xd8dcde, M); S.col(x + s * 4.6 - 0.1, z - 0.1, x + s * 4.6 + 0.1, z + 0.1, 2.5, 'pole'); } for (let k = 0; k <= 8; k++) d.boxMM(x - 4.6 + k * 1.15 - 0.01, 1.5, z - 0.01, x - 4.6 + k * 1.15 + 0.01, 2.4, z + 0.01, 0xf6f3ec); for (const y of [1.5, 1.72, 1.95, 2.18, 2.4]) d.boxMM(x - 4.6, y - (y > 2.3 ? 0.03 : 0.008), z - 0.012, x + 4.6, y + (y > 2.3 ? 0.03 : 0.008), z + 0.012, 0xf6f3ec); }

// ------------------------------------------------------------------ ISLAMORADA: the lobster, the tackle shop, a motel, a tiki bar on the water
function islamorada(C) {
  const { put, face } = C, H = HWY(2960);
  put('lobster', -904, 2933, face.S, 16, 18, (S) => { yard(S, -7.5, -8, 7.5, 9); lobster(S); KT.poleSign(S, 'BIG CLAWDIA', 5.5, 7.4, { w: 3.4, h: 1.1, y: 1.2, sub: 'EST. 1986 · PLEASE DO NOT CLIMB', bg: 0xf6efe0, col: 0xb3261e, pole: 0x8a6a48 }); life(S, -3, 7.6, PI, 'phone'); });
  put('seabreeze', -955, 2918, face.S, 66, 46, (S) => { const T = sub(S, 0, -4); MS.motel(T, { w: 48, fl: 1, col: 0x9ad0c0, trim: 0xf0568f }); T.end(); MS.pool(S, -8, 5, 6, 12, { patio: 2.6 }); parking(S, 12, 4, 30, 16, 6); lane(S, 21, 15.9, 35); yard(S, -14, 0, 11, 17); KT.poleSign(S, 'SEA BREEZE', -22, 17, { w: 6, h: 2.1, y: 4.4, sub: 'BUNGALOW COURT · $49', bg: 0x7a2a4a, col: 0xffe08a, subc: 0xffb8d0, emit: true, pole: 0x9ad0c0, arrow: 0xff8fb4 }); for (const x of [-30, -16, -12, 9]) S.palm(x, 13 + rn(x) * 3, 8 + rn(x) * 4); sitter(S, -2, 14.6, PI); }, { shore: 1 });
  row(C, 'isl shops', H, -1, -886, -806, 13, 16, (S, w, i) => { const a = [['MANGROVE MIKE\'S', 'shirts', 0xf6dc96], ['FLAMINGO GALLERY', 'art', 0xf3b8a8], ['KEY LIME KINGDOM', 'sweets', 0xc7dfa4], ['THE FLY SHOP', 'hats', 0xb4cbea], ['SUNBURN SUPPLY', 'boards', 0xf3cfa0], ['RUM & RIGGING', 'bottles', 0xfbf9f2]][i % 6], T = sub(S, 0, -0.5); MS.shop(T, { w: w - 0.5, d: 13, name: a[0], kind: a[1], col: a[2], fl: i % 3 === 1 ? 2 : 1, top: ['gable', 'flat', 'step'][i % 3], awn: [0xf0568f, 0x2aa6a4, 0xf2a53a][i % 3] }); T.end(); }, { set: 1 });
  row(C, 'isl north', H, -1, -800, -706, 18.8, 30, (S, w) => home(S, w, 30, rn(S.n) < 0.6 ? 'stilt' : 'conch', { back: 3 }));
  row(C, 'isl south', H, 1, -835, -704, 18.7, 32, (S, w) => home(S, w, 32, rn(S.n) < 0.45 ? 'stilt' : rn(S.n + 2) < 0.6 ? 'conch' : 'bung', { back: 3 }));
  row(C, 'isl south w', H, 1, -1000, -884, 19, 30, (S, w) => home(S, w, 30, rn(S.n) < 0.4 ? 'conch' : rn(S.n + 2) < 0.6 ? 'stilt' : 'bung', { back: 3 }));
  put('crooked rum', -1047, 2920, face.S, 40, 34, (S) => { yard(S, -19, -14, 19, 16); lane(S, 4, 12, 33, 4); const T = sub(S, 4, 4); const r = MS.openBar(T, { w: 16, d: 13, name: 'THE CROOKED RUM', col: 0xf3cfa0, neon: 0xffa83a, roof: 0xb98d5c }); T.end(); barLife(r, S.yaw); for (const [x, z] of [[-14, 8], [-15, 2], [-13, -5], [0, -9], [7, -10]]) { KT.cafe(S, x, z, 0xffa83a); } for (const x of [-18, -8, 17]) S.palm(x, -9 + rn(x) * 5, 9 + rn(x + 1) * 3); KT.lights(S.d, [-17, 3.6, 12], [-4, 3.6, 12], 0.5); KT.lights(S.d, [-17, 3.6, 12], [-17, 3.6, -8], 0.6); life(S, -14, 9, PI, 'talk'); life(S, -14, 7, 0, 'listen'); }, { shore: 1 });
  row(C, 'isl west', { ax: 'z', at: -1010, w: 14 }, -1, 2972, 3028, 18.6, 26, (S, w) => home(S, w, 26, 'conch'));
  put('pier park', -764.5, 3036, face.N, 26, 16, () => { }, { quiet: true, shore: -20 });
  for (let k = 0; k < 6; k++) { const z = 3062 + k * 7, s = k % 2 ? 1 : -1; KEYS_LIFE.push({ x: -764.5 + s * 1.1, z, yaw: s * PI / 2, act: 'fish', rare: k > 3 }); }
}
const barLife = (r, yaw) => { KEYS_LIFE.push({ x: r.behind[0], z: r.behind[1], yaw: yaw + PI / 2, act: 'keeper' }, { x: r.stage[0], z: r.stage[1], yaw, act: 'sing', y: 0.42 }, { x: r.bar[0] + 0.1, z: r.bar[1] + 1.4, yaw: yaw - PI / 2, act: 'drink' }, { x: r.bar[0] + 0.1, z: r.bar[1] - 0.9, yaw: yaw - PI / 2, act: 'drink', rare: true }); };
function lobster(S) { // Big Clawdia: nine metres from tail to feelers, reared up on a coral plinth
  const { b, d } = S, R = 0xd6452c, R2 = 0xb83420, Y = 0xf0a24a; b.boxMM(-5.2, 0, -4.6, 5.2, 0.7, 4.2, ROCK, F.STONE); b.boxMM(-5.4, 0.7, -4.8, 5.4, 0.85, 4.4, 0xe2dccd, F.STONE); S.col(-5.4, -4.8, 5.4, 4.4, 4);
  at(b, 0, 0.85, 0, 0, () => {
    // the shell: the back rears up towards the street, ringed tail behind
    const spine = [[-3.9, 0.5, 0.5], [-3.2, 0.65, 0.72], [-2.5, 0.8, 0.88], [-1.8, 1.0, 1.0], [-1.1, 1.25, 1.1], [-0.4, 1.6, 1.2]]; for (const [z, y, r] of spine) { b.sphere(0, y, z, r * 1.05, r * 0.78, r * 0.5, 18, 10, R); b.sphere(0, y - 0.1, z + 0.3, r * 0.98, r * 0.68, r * 0.32, 16, 8, R2); for (const s of [-1, 1]) b.cyl(s * r * 0.8, y - r * 0.55, z, 0.12, 0.4, 7, Y, 255, 'y', 0.02); }
    b.push(new THREE.Matrix4().makeTranslation(0, 2.2, 1.0).multiply(new THREE.Matrix4().makeRotationX(-0.55))); b.sphere(0, 0, 0, 1.28, 1.02, 1.95, 20, 12, R); b.sphere(0, 0.36, -0.2, 1.0, 0.82, 1.5, 18, 10, 0xe05a3a); for (let k = 0; k < 8; k++) b.cyl((k % 2 ? 0.42 : -0.42), 0.92, -0.9 + k * 0.28, 0.1, 0.36, 7, Y, 255, 'y', 0.015); for (const s of [-1, 1]) { b.cyl(s * 0.46, 0.55, 1.62, 0.1, 0.55, 9, R2); b.sphere(s * 0.46, 1.15, 1.62, 0.21, 0.21, 0.21, 12, 9, 0x14161a); b.sphere(s * 0.5, 1.22, 1.78, 0.06, 0.06, 0.06, 7, 5, 0xffffff); } b.pop();
    for (const s of [-1, 1]) { // feelers, legs, claws
      const F0 = [[s * 0.4, 3.4, 2.4], [s * 1.1, 4.8, 3.3], [s * 2.1, 6.4, 3.4], [s * 3.6, 7.6, 2.6], [s * 5.0, 7.9, 1.2]]; for (let k = 0; k < 4; k++) rod(b, F0[k], F0[k + 1], 0.24 - k * 0.05, k % 2 ? Y : R2, 255);
      for (let k = 0; k < 4; k++) { const z = 1.4 - k * 0.75, A = [s * 1.0, 1.7 - k * 0.12, z], B = [s * (2.5 - k * 0.12), 2.3 - k * 0.2, z + 0.35 - k * 0.3], D = [s * (3.4 - k * 0.15), 0, z + 0.7 - k * 0.6]; rod(b, A, B, 0.2, R, 255); rod(b, B, D, 0.14, Y, 255); b.sphere(B[0], B[1], B[2], 0.14, 0.14, 0.14, 8, 6, R2); }
      rod(b, [s * 1.0, 2.5, 2.2], [s * 2.2, 3.4, 3.0], 0.36, R, 255); b.sphere(s * 2.2, 3.4, 3.0, 0.27, 0.27, 0.27, 10, 7, R2); rod(b, [s * 2.2, 3.4, 3.0], [s * 2.4, 4.3, 3.3], 0.34, R, 255); b.sphere(s * 2.5, 4.95, 3.35, 0.5, 0.82, 0.34, 14, 10, R); b.cyl(s * 2.24, 5.3, 3.35, 0.2, 1.0, 10, R2, 255, 'y', 0.03); b.cyl(s * 2.8, 5.35, 3.35, 0.27, 1.2, 10, R, 255, 'y', 0.03);
    }
    for (let k = -2; k <= 2; k++) { b.push(new THREE.Matrix4().makeTranslation(0, 0.42, -4.1).multiply(new THREE.Matrix4().makeRotationY(PI + k * 0.42))); b.sphere(0, 0, 0.75, 0.36, 0.1, 0.85, 12, 6, k % 2 ? R : R2); b.pop(); }
  }); for (const x of [-4.4, 4.4]) { N.agave(d, x, 5.2, 0.9, x, 0x7a9a5a); d.cyl(x, 0.85, 3.6, 0.1, 0.16, 10, 0x24262c); d.sphere(x, 1.05, 3.6, 0.09, 0.06, 0.09, 8, 5, 0xffe0a8, E); }
}

// ------------------------------------------------------------------ LONG KEY: a camp ground in the trees and a lookout tower
function longkey(C) {
  const { put, face } = C;
  put('ranger', -1030, 3396, face.S, 18, 16, (S) => { const T = sub(S, 0, -1.4); KT.conch(T, { w: 9, d: 7, fl: 1, col: 0x8a9a6a, shut: 0x5a3a26, roof: 0x5f7a5a, style: 0 }); T.end(); KT.poleSign(S, 'LONG KEY STATE PARK', -6, 7, { w: 4.6, h: 1.2, y: 1.2, sub: 'CAMPING · KAYAKS · MOSQUITOES', bg: 0x5a3a26, col: 0xffe9b0, pole: 0x5a3a26 }); });
  put('tower', -972, 3448, face.N, 16, 16, (S) => { lookout(S); }, { shore: 0 });
  let i = 0; for (const [x, z, a] of [[-985, 3365, 0.3], [-968, 3352, 1.2], [-990, 3392, 2.2], [-962, 3388, 4.1], [-1046, 3362, 0.6], [-1032, 3374, 3.0], [-975, 3410, 1.0], [-1058, 3446, 2.4], [-1040, 3456, 0.9], [-990, 3442, 5.2]]) put('camp', x, z, 0, 11, 11, (S) => { const k = i++; if (k % 3 === 2) { const T = sub(S, -1, -2); KT.trailer(T, { silver: true, seed: k }); T.end(); } else tent(S, a, pickn([0xe8662a, 0x2f8fc0, 0xf2c230, 0x5a9a4a], k)); fire(S, 2.6, 2.8); sitter(S, 2.6, 4.5, PI, { rare: k > 5 }); S.d.boxMM(-3.6, 0.7, 2.8, -2.0, 0.76, 3.6, 0xa88a62, WD); }, { quiet: true, shore: 2 });
}
function tent(S, a, c) { const { d } = S; at(d, -1.4, 0, -1.6, a, () => { const w = 1.5, l = 1.5, h = 1.5, P = [[-w, 0.02, l], [w, 0.02, l], [w, 0.02, -l], [-w, 0.02, -l]], T1 = [0, h, l * 0.55], T2 = [0, h, -l * 0.55]; d.quad(P[1], P[2], T2, T1, c, F.CLOTH); d.quad(P[3], P[0], T1, T2, c, F.CLOTH); d.tri(P[0], P[1], T1, shade(c, 0.85), F.CLOTH); d.tri(P[2], P[3], T2, shade(c, 0.85), F.CLOTH); d.tri([-0.45, 0.03, l + 0.01], [0.45, 0.03, l + 0.01], [0, 1.1, l * 0.72], 0x2a2624, F.CLOTH); }); S.col(-2.7, -2.9, -0.1, -0.3, 1.3); }
function fire(S, x, z) { const { d } = S; for (let k = 0; k < 9; k++) { const a = k / 9 * PI * 2; d.sphere(x + Math.cos(a) * 0.62, 0.1, z + Math.sin(a) * 0.62, 0.17, 0.14, 0.15, 7, 5, 0x8f8a80, F.STONE); } for (let k = 0; k < 4; k++) rod(d, [x + Math.cos(k * 1.57) * 0.45, 0.06, z + Math.sin(k * 1.57) * 0.45], [x, 0.42, z], 0.12, 0x4a3322, WD); d.cyl(x, 0.1, z, 0.2, 0.55, 7, 0xffa02a, E, 'y', 0.02); S.light(x, 0.6, z); }
function lookout(S) { // wooden steps in four flights up to a deck above the trees
  const { b, d } = S, H = 11, f = 4, w = 5.4; for (const sx of [-1, 1]) for (const sz of [-1, 1]) { b.boxMM(sx * 2.7 - 0.16, 0, sz * 2.7 - 0.16, sx * 2.7 + 0.16, H + 3.2, sz * 2.7 + 0.16, 0x7a5a3a, WD); S.col(sx * 2.7 - 0.18, sz * 2.7 - 0.18, sx * 2.7 + 0.18, sz * 2.7 + 0.18, H + 3, 'pole'); }
  for (let k = 0; k < f; k++) { // flight k runs along one side, inside the frame, up H / f metres, with a landing at the end
    const y0 = H * k / f, y1 = H * (k + 1) / f, up = k % 2 === 0, x0 = up ? -2.5 : 0.1, x1 = x0 + 2.4, za = up ? 2.4 : -1.2, zb = up ? -1.2 : 2.4, n = 10; for (let i = 0; i < n; i++) { const y = y0 + (y1 - y0) * (i + 1) / n, z = za + (zb - za) * i / n, s = Math.sign(zb - za); b.boxMM(x0 + 0.1, y - 0.06, Math.min(z, z + s * 0.38), x1 - 0.1, y, Math.max(z, z + s * 0.38), 0xa88a62, WD, BT); } S.ramp(x0 + 0.05, za, y0, x1 - 0.05, zb, y1);
    const zl = up ? [-2.6, -1.2] : [2.4, 2.6]; if (up) { b.boxMM(-2.5, y1 - 0.1, zl[0], 2.5, y1, zl[1], 0xa88a62, WD, BT); S.plat(-2.5, zl[0], 2.5, zl[1] + 0.05, y1); } else if (k < f - 1) { b.boxMM(-2.5, y1 - 0.1, 2.3, 2.5, y1, 3.5, 0xa88a62, WD, BT); S.plat(-2.5, 2.35, 2.5, 3.5, y1); KT.railing(S, -2.5, 3.45, 2.5, 3.45, y1, { col: 0x8a6a48, y0: y1 - 0.3 }); }
    for (const s of [x0 + 0.05, x1 - 0.05]) rod(b, [s, y0 + 0.95, za], [s, y1 + 0.95, zb], 0.07, 0x8a6a48, WD); for (const s of [x0 + 0.05, x1 - 0.05]) rod(b, [s, y0 + 0.02, za], [s, y1 - 0.02, zb], 0.16, 0x7a5a3a, WD);
  }
  b.boxMM(-w / 2, H - 0.14, -5, w / 2, H, -1.2, 0xa88a62, WD, BT); b.boxMM(-w / 2, H - 0.14, 2.3, w / 2, H, 4.6, 0xa88a62, WD, BT); b.boxMM(-w / 2, H - 0.14, -1.2, -0.05, H, 2.3, 0xa88a62, WD, BT); S.plat(-w / 2, -5, w / 2, -1.2, H); S.plat(-w / 2, 2.3, w / 2, 4.6, H); S.plat(-w / 2, -1.2, -0.05, 2.35, H); KT.railing(S, -w / 2, -4.95, w / 2, -4.95, H, { col: 0x8a6a48, y0: H - 0.4 }); KT.railing(S, -w / 2, 4.55, w / 2, 4.55, H, { col: 0x8a6a48, y0: H - 0.4 }); for (const s of [-1, 1]) KT.railing(S, s * (w / 2 - 0.05), -4.95, s * (w / 2 - 0.05), 4.55, H, { col: 0x8a6a48, y0: H - 0.4 });
  KT.hip(S, 6, 6, H + 3.1, 1.6, { col: 0x6f8a66 }); d.cyl(0, H, -4.4, 0.05, 1.1, 8, 0x3f7f8a, M); rbox(d, -0.14, H + 1.1, -4.7, 0.14, H + 1.38, -4.2, 0.05, 0x3f7f8a, M);
}

// ------------------------------------------------------------------ MARATHON: shops on the highway, the boatyard, the turtles
function marathon(C) {
  const { put, face } = C, H = HWY(3420);
  put('market', -1684, 3466, face.N, 52, 58, (S) => { market(S); }, { shore: 3 });
  put('diner', -1579.4, 3447, face.N, 26, 24, (S) => { diner(S); });
  put('turtles', -1372, 3462, face.N, 40, 46, (S) => { turtles(S); }, { shore: 3 });
  row(C, 'mar shops', H, 1, -1562, -1512, 12.4, 16, (S, w, i) => { const a = [['KNOT NORMAL', 'boards', 0x9ad0df], ['SEVEN MILE GRILL', 'bottles', 0xf6dc96], ['FIN & FEATHER', 'hats', 0xf3b8a8], ['TIN ROOF ICE CREAM', 'sweets', 0xb4cbea]][i % 4], T = sub(S, 0, -0.5); MS.shop(T, { w: w - 0.5, d: 13, name: a[0], kind: a[1], col: a[2], top: ['gable', 'step', 'flat'][i % 3], awn: [0x2f8fc0, 0xe8662a, 0x2aa6a4][i % 3] }); T.end(); }, { set: 1 });
  row(C, 'mar shops e', H, 1, -1490, -1446, 14, 16, (S, w, i) => { const a = [['PIPER\'S PIZZA', 'bottles', 0xf0a7a0], ['HOOKED ON BOOKS', 'art', 0xc7dfa4], ['SALTY PAWS', 'shirts', 0xf7f3e8]][i % 3], T = sub(S, 0, -0.5); MS.shop(T, { w: w - 0.5, d: 13, name: a[0], kind: a[1], col: a[2], top: ['flat', 'gable', 'step'][i % 3], fl: i === 1 ? 2 : 1, awn: [0xc83a2c, 0x2f6f5e, 0xf0568f][i % 3] }); T.end(); }, { set: 1 });
  boatyard(C); for (const s of [-1, 1]) row(C, 'sombrero', ST(-1330, 'z'), s, 3432, 3496, 16, 23, (S, w) => home(S, w, 23, rn(S.n) < 0.45 ? 'conch' : rn(S.n + 1) < 0.5 ? 'stilt' : 'bung')); row(C, 'mar east', H, 1, -1296, -1228, 17, 32, (S, w) => home(S, w, 32, rn(S.n) < 0.5 ? 'stilt' : 'bung'));
}
function market(S) { const { b, d } = S, c = 0xf6f3ea; b.boxMM(-24, 0, -27, 24, 0.02, 27, 0xb3ac9c, F.STONE); b.boxMM(-22, 0, -26, 22, 6, -4, c, F.STUCCO); b.boxMM(-22.3, 5.4, -26.3, 22.3, 6.6, -3.7, 0x2f8f6a); b.boxMM(-8, 0, -4, 8, 8.4, -2.6, 0x2f8f6a, F.STUCCO); S.col(-22, -26, 22, -4, 7, 'building'); S.col(-8, -4, 8, -2.6, 8, 'building'); b.push(new THREE.Matrix4().makeTranslation(0, 0, -2.6)); d.push(new THREE.Matrix4().makeTranslation(0, 0, -2.6)); KT.board(S, 'SUNSHINE', 0, 5.6, 13, 1.9, { bg: 0x2f8f6a, col: 0xffe25a, emit: true, z: -0.05 }); text(b, 'SUPERMARKET', 0, 4.9, 0.02, textPx('SUPERMARKET', 9, 0.42), WHITE, E); for (const s of [-1.3, 1.3]) KT.door(S, s, 0.02, { w: 2.2, h: 2.8, glass: true, col: 0xc8ced2 }); b.pop(); d.pop(); b.push(new THREE.Matrix4().makeTranslation(0, 0, -4)); for (const s of [-1, 1]) { b.boxMM(s * 15 - 6, 0.6, 0, s * 15 + 6, 3.2, 0.04, 0x9a7a52, E); for (let k = 0; k <= 6; k++) b.boxMM(s * 15 - 6 + k * 2 - 0.05, 0.5, 0, s * 15 - 6 + k * 2 + 0.05, 3.3, 0.1, WHITE); [['MANGOES 2 FOR 1', 0xf2a53a], ['STONE CRAB', 0xc83a2c], ['COLD BEER', 0x2f6fb8]].forEach(([t, k], i) => { b.boxMM(s * 15 - 5.4 + i * 3.7, 1.2, 0.05, s * 15 - 2.2 + i * 3.7, 2.4, 0.07, k); text(b, t, s * 15 - 3.8 + i * 3.7, 1.65, 0.075, textPx(t, 2.8, 0.36), WHITE, 255); }); } b.pop(); parking(S, -22, 5, 22, 26, 14); for (let k = 0; k < 6; k++) at(d, 9.5 + k * 0.35, 0, -2.6, PI / 2, () => { d.boxMM(-0.28, 0.45, -0.45, 0.28, 0.95, 0.45, 0xb9bec4, M); d.boxMM(-0.28, 0.1, -0.45, 0.28, 0.14, 0.45, 0x9aa0a6, M); }); for (const x of [-20, -7, 7, 20]) S.palm(x, 3.4, 8 + rn(x) * 2); life(S, 3.4, 0.4, 0.4, 'phone'); life(S, -6, 0.6, 0.8, 'talk'); life(S, -5, 1.7, PI + 0.8, 'listen'); S.light(0, 3.2, -1.6); }
function diner(S) { // a chrome railway-car diner with a neon arrow
  const { b, d } = S; b.boxMM(-12, 0, -10, 12, 0.02, 11, 0xb3ac9c, F.STONE); rbox(b, -9, 0.4, -7, 9, 3.6, -1.6, 0.7, 0xd3d8da, M); b.boxMM(-9.02, 1.2, -7.02, 9.02, 1.36, -1.58, 0xe8322a, E, NT); b.boxMM(-9.02, 0.75, -7.02, 9.02, 0.88, -1.58, 0x2fc0c0, E, NT); b.boxMM(-9, 0, -7, 9, 0.45, -1.6, 0x9c4f3c, F.BRICK); for (let k = 0; k < 7; k++) { const x = -7.8 + k * 2.6; if (k !== 3) { b.boxMM(x - 1.1, 1.5, -1.62, x + 1.1, 2.9, -1.55, 0x24262c); b.quad([x - 1.02, 1.58, -1.54], [x + 1.02, 1.58, -1.54], [x + 1.02, 2.82, -1.54], [x - 1.02, 2.82, -1.54], 0xa8804a, E); } } b.push(new THREE.Matrix4().makeTranslation(0, 0, -1.6)); d.push(new THREE.Matrix4().makeTranslation(0, 0, -1.6)); KT.door(S, 0, 0.42, { w: 1.3, h: 2.2, glass: true, col: 0xc8ced2, trim: 0xe8322a }); b.pop(); d.pop(); KT.steps(S, 0, -1.55, 0.42, 1.8, 2, 0xcfc8ba); b.boxMM(-5, 3.6, -4.6, 5, 5.2, -4.3, 0x1c1a24); text(b, 'THE HUNGRY MANATEE', 0, 4.5, -4.28, textPx('THE HUNGRY MANATEE', 9.2, 0.62), 0xffd24a, E); text(b, 'EAT HERE. FLOAT LATER.', 0, 3.86, -4.28, textPx('EAT HERE. FLOAT LATER.', 7, 0.34), 0x7af0e0, E); S.col(-9, -7, 9, -1.6, 4, 'building'); parking(S, -11, 1, 11, 10, 7); S.light(-5, 3, -0.8); S.light(5, 3, -0.8); life(S, 2.4, -0.2, 0.5, 'talk'); life(S, 3.4, 0.6, PI + 0.5, 'listen'); }
function turtles(S) { // the turtle hospital: round tanks under sails, a white ambulance, a very large shell
  const { b, d } = S; b.boxMM(-19, 0, -22, 19, 0.02, 22, 0xd0c6b0, F.STONE); const T = sub(S, -6, 10); MS.shop(T, { w: 20, d: 11, name: 'THE TURTLE HOSPITAL', kind: 'shirts', col: 0x9ad0c0, top: 'gable', roof: 0x3f7f6a, signBg: 0x24405f }); T.end();
  for (const [x, z, r] of [[-12, -6, 3], [-4, -8, 3.4], [5, -6, 3], [13, -9, 3.6], [-9, -15, 3.2], [2, -16, 2.8]]) { b.cyl(x, 0, z, r, 1.15, 28, 0x3f8fc0, 255); b.cyl(x, 1.02, z, r - 0.16, 0.02, 28, 0x4fd0d6, F.GLASS); b.cyl(x, 1.1, z, r + 0.07, 0.1, 28, WHITE, 255); S.col(x - r * 0.86, z - r * 0.86, x + r * 0.86, z + r * 0.86, 1.2); for (let k = 0; k < 2; k++) { const a = rn(x + k) * 6, px = x + Math.cos(a) * r * 0.45, pz = z + Math.sin(a) * r * 0.45; at(d, px, 1.06, pz, a * 2, () => { d.sphere(0, 0.03, 0, 0.42, 0.16, 0.52, 12, 6, 0x6a7a3a); d.sphere(0, 0.02, 0.62, 0.12, 0.1, 0.16, 8, 5, 0x8a9a5a); for (const s of [-1, 1]) { d.sphere(s * 0.5, 0.0, 0.28, 0.3, 0.04, 0.12, 8, 4, 0x8a9a5a); d.sphere(s * 0.36, 0, -0.42, 0.18, 0.04, 0.1, 8, 4, 0x8a9a5a); } }); } }
  for (const [x, z] of [[-8, -10], [6, -11]]) { const P = [[x - 5, 4, z - 5], [x + 5, 4.8, z - 5], [x + 5, 3.8, z + 5], [x - 5, 4.7, z + 5]]; for (const p of P) { b.cyl(p[0], 0, p[2], 0.07, p[1], 8, WHITE); } const c = 0xf6efe0; b.quad(P[3], P[2], P[1], P[0], c, F.CLOTH); b.quad(P[0], P[1], P[2], P[3], shade(c, 0.8), F.CLOTH); }
  life(S, -8, -11, 0.4, 'lean'); life(S, 1, -5, 2.4, 'talk'); life(S, 1.9, -5.9, -0.7, 'listen'); at(d, 12, 0, 13, 0, () => { rbox(d, -1.05, 0.45, -2.7, 1.05, 2.6, 1.5, 0.12, WHITE); rbox(d, -1, 0.45, 1.3, 1, 1.4, 2.7, 0.14, WHITE); d.quad([-0.92, 1.45, 1.95], [0.92, 1.45, 1.95], [0.86, 2.2, 1.5], [-0.86, 2.2, 1.5], 0x24303a, F.GLASS); d.boxMM(-1.07, 1.1, -2.6, 1.07, 1.3, 1.4, 0x3f8f6a); for (const s of [-1, 1]) for (const t of [-1.7, 1.8]) d.cyl(s * 0.95 - 0.12, 0.4, t, 0.4, 0.24, 14, 0x1a1a1c, F.RUBBER, 'x'); d.boxMM(-0.7, 2.6, 0.9, 0.7, 2.75, 1.2, 0x3fd08a, E); }); S.col(10.9, 10.2, 13.1, 15.8, 2.6); for (const x of [-17, 17]) for (const z of [-3, 18]) S.palm(x, z, 8 + rn(x + z) * 3); }
function boatyard(C) { // boats on stands, a travel lift with one in its slings, a paint shed
  const { put, face } = C; put('boatyard', -1632, 3480, face.E, 34, 48, (S) => { const { b, d } = S; b.boxMM(-17, 0, -24, 17, 0.02, 24, 0xa9a292, F.STONE); b.boxMM(-16, 0, -23, 0, 7, -13, 0x7a9aa0); b.boxMM(-16.4, 7, -23.4, 0.4, 7.3, -12.6, 0xdfe3e0); b.boxMM(-13, 0.02, -13.05, -4, 5.6, -12.95, 0x3a3d42); text(b, 'BOOT KEY BOATWORKS', -8, 6.1, -12.9, textPx('BOOT KEY BOATWORKS', 14, 0.6), WHITE, 255); S.col(-16, -23, 0, -13, 7.4, 'building');
    const stand = (x, z, k, q, a = 0) => { at(b, x, k === 'trawler' ? 1.5 : 1.2, z, a, () => KT.boat(b, k, q)); const l = k === 'trawler' ? 5 : 2.6; for (const s of [-1, 1]) for (const t of [-l, 0, l * 0.8]) { const X = a ? t : s * 1.4, Z = a ? s * 1.4 : t; rod(d, [x + X * 1.5, 0.02, z + Z * (a ? 1.5 : 1)], [x + X * (a ? 1 : 0.8), 1.5, z + Z * (a ? 0.8 : 1)], 0.07, 0xc83a2c, 255); } const w = a ? l + 1.4 : 1.7, e = a ? 1.7 : l + 1.4; S.col(x - w, z - e, x + w, z + e, 3); };
    stand(-11, -3, 'sail', 4); stand(-5, -2, 'console', 9); stand(8, -14, 'trawler', 6); stand(-12, 12, 'bay', 2); stand(-6, 13, 'sail', 12); at(b, 9, 0, 10, 0, () => { const Y = 0x2f6fb8, h = 7; for (const s of [-1, 1]) for (const t of [-3.4, 3.4]) { b.boxMM(s * 3.2 - 0.2, 0.9, t - 0.2, s * 3.2 + 0.2, h, t + 0.2, Y); b.cyl(s * 3.2 - 0.25, 0.7, t, 0.7, 0.5, 16, 0x1a1a1c, F.RUBBER, 'x'); } for (const s of [-1, 1]) { b.boxMM(s * 3.2 - 0.22, h, -3.8, s * 3.2 + 0.22, h + 0.5, 3.8, Y); b.boxMM(s * 3.2 - 0.15, 1.6, -3.4, s * 3.2 + 0.15, 1.9, 3.4, Y); } b.boxMM(-3.4, h, -3.7, 3.4, h + 0.45, -3.2, Y); for (const t of [-1.8, 1.8]) { b.boxMM(-1.6, 2.2, t - 0.18, 1.6, 2.28, t + 0.18, 0xf2c230, F.CLOTH); for (const s of [-1, 1]) rod(b, [s * 1.6, 2.24, t], [s * 3.1, h, t], 0.05, 0xf2c230, F.CLOTH); } at(b, 0, 2.9, 0, 0, () => KT.boat(b, 'console', 21)); }); for (const s of [-1, 1]) S.col(9 + s * 3.2 - 0.6, 5.8, 9 + s * 3.2 + 0.6, 14.2, 7); KT.traps(d, 1, 20, 12, 4); life(S, -8.6, 2.4, -1, 'work'); life(S, 5.6, 5, 0.8, 'guard'); }, { shore: 1 });
  put('yard homes', -1572, 3476, face.W, 34, 24, (S) => { for (const [x, k] of [[-9, 5], [8, 8]]) { const T = sub(S, x, -2); KT.trailer(T, { w: 11, seed: S.n + k }); T.end(); } S.palm(0, 6, 9); }, { quiet: true });
}

// ------------------------------------------------------------------ BAHIA HONDA: the beach, and the old railway bridge that stops in mid-air
function bahia(C) {
  const { put, face, city } = C;
  put('concession', -1686, 3950, face.S, 22, 18, (S) => { const T = sub(S, 0, -2); KT.conch(T, { w: 12, d: 8, fl: 1, col: 0xb4cbea, style: 2, shut: 0xf0568f }); T.end(); KT.poleSign(S, 'BAHIA HONDA', -8, 7, { w: 4, h: 1.2, y: 1.3, sub: 'STATE PARK · ICE CREAM', bg: 0x2f6f86, col: WHITE, pole: 0x8a6a48 }); });
  put('beach lot', -1762, 3930, face.S, 46, 20, (S) => { parking(S, -22, -9, 22, 9, 14); }); for (let k = 0; k < 6; k++) put('shelter', -1790 + k * 22, 3992, 0, 9, 7, (S) => { shelter(S, -0.6, 0); if (k % 2) life(S, -0.6, 0.78, PI, 'sit'); }, { quiet: true, shore: 12 });
  // the beach itself: umbrellas, towels, a lifeguard, nets, a catamaran pulled up on the sand
  const K = KEYS.find((q) => q.id === 'bahia'), n = K.pts.length; let q = 0; for (let i = 0; i < n; i++) { const [x, z] = inset(K, i, BEACH + 5 + rn(i) * 13); if (K.pts[i][1] < 3990 || C.blocked(x, z, 3)) continue; q++; if (q % 3 === 0) continue; const d = city.D(x, z), c = pickn([0xf0568f, 0x29a3d6, 0xf2c230, 0xe8662a, 0x2aa6a4], i); if (q % 3 === 1) { KT.parasol(d, x, z, c); KT.lounger(d, x + 1.3, z, 0.1, c); if (rn(i) < 0.5) KT.lounger(d, x - 1.3, z, -0.1, c); } else { d.boxMM(x - 0.5, 0.02, z - 0.95, x + 0.5, 0.035, z + 0.95, c, F.CLOTH); d.boxMM(x - 0.5, 0.036, z - 0.2, x + 0.5, 0.04, z + 0.2, WHITE, F.CLOTH); if (q % 4 === 0) KEYS_LIFE.push({ x: x + 1, z, yaw: rn(i) * 6, act: q % 8 ? 'think' : 'dance', beach: true, rare: q > 16 }); } }
  city.lifeguard(-1738, 4006); { const S = new Site(city, -1700, 4000, 0); volley(S, 0, 0); S.end(); }
  railbridge(city);
}
function railbridge(city) { // steel camelback trusses on stone piers, one span missing, birds and rust
  const R = 0x8a5a42, R2 = 0x74503f, z0 = 3862, x0 = -1604, y = 8.5, S = 26, pr = (x, z, h) => { const b = city.B(x, z); b.taper(x, -4, z, 4.4, 7.4, 4 + h, 3.2, 6.2, 0xa39a86, F.STONE); b.boxMM(x - 1.9, h - 0.4, z - 3.4, x + 1.9, h, z + 3.4, 0xb3aa96, F.STONE); city.collider(x - 2.2, z - 3.7, x + 2.2, z + 3.7, h, 'wall'); };
  for (let k = 0; k <= 6; k++) pr(x0 + k * S, z0, y - 0.7); // it leaves the island's north-east tip and runs out over the channel
  for (let k = 0; k < 6; k++) { if (k === 3) continue; const a = x0 + k * S + 1.6, e = a + S - 3.2, b = city.B((a + e) / 2, z0), n = 6, h = (i) => 4.4 + 2.6 * Math.sin(i / n * PI); for (const s of [-1, 1]) { const z = z0 + s * 2.7, P = (i, t) => [a + (e - a) * i / n, y + t, z]; rod(b, P(0, 0), P(n, 0), 0.34, R, 255); for (let i = 0; i <= n; i++) { rod(b, P(i, 0), P(i, h(i)), 0.2, R2, 255); if (i < n) { rod(b, P(i, h(i)), P(i + 1, h(i + 1)), 0.3, R, 255); rod(b, i < n / 2 ? P(i, h(i)) : P(i, 0), i < n / 2 ? P(i + 1, 0) : P(i + 1, h(i + 1)), 0.14, R2, 255); } } } for (let i = 0; i <= n; i++) { const x = a + (e - a) * i / n; rod(b, [x, y, z0 - 2.7], [x, y, z0 + 2.7], 0.26, R2, 255); rod(b, [x, y + h(i), z0 - 2.7], [x, y + h(i), z0 + 2.7], 0.18, R2, 255); } if (k !== 4) { b.boxMM(a, y + 0.1, z0 - 2.2, k === 2 ? e - 6 : e, y + 0.35, z0 + 2.2, 0x6a6258, WD, BT); } }
}

// ------------------------------------------------------------------ BIG PINE: a back road, pines, a pond with something in it, a pub
function bigpine(C) {
  const { put, face } = C, D = ST(-2140, 'z'), H = HWY(3960);
  put('pub', -2108, 3990, face.N, 34, 34, (S) => { yard(S, -17, -6, 17, 16); const T = sub(S, 0, 4); const r = MS.openBar(T, { w: 17, d: 13, name: 'THE LAST RESORT', col: 0x9a7650, neon: 0x7af0a0, roof: 0x8a8f7a, band: 'OPEN MIC' }); T.end(); barLife(r, S.yaw); parking(S, -16, -16, 16, -5, 9); for (const x of [-13, 13]) KT.cafe(S, x, 8, 0x5ab08a); });
  put('store', -2172, 3934, face.S, 24, 24, (S) => { const T = sub(S, 0, -3); MS.shop(T, { w: 17, d: 12, name: 'BIG PINE GENERAL', kind: 'bottles', col: 0xb4cbea, top: 'step', awn: 0x2f6f5e }); T.end(); KT.traps(S.d, 10, 2, 6, 2); });
  put('pond', -2252, 3912, face.S, 52, 40, (S) => { pond(S, 20, 13, C); });
  put('deer sign', -1924, 3950, face.E, 2, 3, (S) => { S.b.boxMM(-0.05, 0, -0.05, 0.05, 1.6, 0.05, 0x9aa3a6, M); S.b.push(new THREE.Matrix4().makeTranslation(0, 2.2, 0.06).multiply(new THREE.Matrix4().makeRotationZ(PI / 4))); S.b.boxMM(-0.55, -0.55, -0.02, 0.55, 0.55, 0.02, 0xf2c230); S.b.pop(); text(S.b, 'DEER', 0, 2.2, 0.1, 0.07, 0x1a1a1a, 255); text(S.b, 'SLOW', 0, 1.9, 0.1, 0.045, 0x1a1a1a, 255); }, { quiet: true, near: -9, shore: 0 });
  for (const s of [-1, 1]) { row(C, 'deer run n', D, s, 3876, 3950, 24, 25, (S, w) => home(S, w, 25, rn(S.n) < 0.4 ? 'bung' : rn(S.n + 1) < 0.5 ? 'stilt' : 'trailer')); row(C, 'deer run s', D, s, 3972, 4066, 24, 25, (S, w) => home(S, w, 25, rn(S.n) < 0.45 ? 'bung' : 'stilt')); }
  row(C, 'pine hwy', H, 1, -2360, -2190, 27, 30, (S, w) => home(S, w, 30, rn(S.n) < 0.4 ? 'trailer' : rn(S.n + 1) < 0.5 ? 'conch' : 'bung')); row(C, 'pine hwy e', H, -1, -2080, -1910, 28, 30, (S, w) => home(S, w, 30, rn(S.n) < 0.5 ? 'bung' : 'stilt')); row(C, 'pine hwy se', H, 1, -2070, -1910, 28, 30, (S, w) => home(S, w, 30, rn(S.n) < 0.5 ? 'conch' : 'trailer'));
}
// a freshwater pond: a dark hole in the pines with lilies, reeds, a plank walk and an alligator who is always asleep
export function pond(S, a, c, C, gator = true) { const { b, d } = S, n = 26, P = (k, r) => { const t = k / n * PI * 2, q = r * (0.9 + 0.1 * Math.sin(t * 2 + S.n) + 0.06 * Math.sin(t * 5 + S.n)); return [Math.cos(t) * a * q, Math.sin(t) * c * q]; }; for (let k = 0; k < n; k++) { const [x0, z0] = P(k, 1), [x1, z1] = P(k + 1, 1), [u0, v0] = P(k, 1.12), [u1, v1] = P(k + 1, 1.12); b.tri([0, 0.02, 0], [x1, 0.02, z1], [x0, 0.02, z0], 0x24483f, F.GLASS); b.quad([x0, 0.022, z0], [x1, 0.022, z1], [u1, 0.012, v1], [u0, 0.012, v0], 0x7a7048, F.SAND); if (rn(k + S.n) < 0.75) KT.grassClump(d, (x0 + u0) / 2, (z0 + v0) / 2, 1.5, k, 0x6b8a3e); } S.col(-a * 0.72, -c * 0.72, a * 0.72, c * 0.72, 0.35, 'wall'); for (let k = 0; k < 16; k++) { const t = rn(k * 3 + S.n) * 6.28, r = 0.3 + rn(k + S.n) * 0.55, x = Math.cos(t) * a * r, z = Math.sin(t) * c * r; d.cyl(x, 0.024, z, 0.34 + rn(k) * 0.2, 0.012, 10, 0x4f8f45); if (k % 4 === 0) d.sphere(x, 0.1, z, 0.12, 0.1, 0.12, 8, 5, 0xffd0e4); }
  if (gator) at(d, a * 0.35, 0.02, c * 0.25, 0.7, () => { const G = 0x4a5a3a; for (const [z, w, h] of [[-1.7, 0.08, 0.06], [-1.2, 0.16, 0.12], [-0.6, 0.28, 0.2], [0, 0.36, 0.24], [0.6, 0.3, 0.2], [1.05, 0.2, 0.14], [1.4, 0.15, 0.09], [1.7, 0.12, 0.07]]) { d.sphere(0, h * 0.4, z, w, h, 0.36, 9, 5, G); d.cyl(0, h * 1.2, z, 0.05, 0.08, 4, shade(G, 0.7), 255, 'y', 0.01); } for (const s of [-1, 1]) d.sphere(s * 0.1, 0.2, 1.0, 0.05, 0.06, 0.05, 7, 5, 0xe0c040); }); void C; }

// ------------------------------------------------------------------ SUGARLOAF: the bat tower, a lodge, a few houses on legs
function sugarloaf(C) {
  const { put, face } = C; put('bat tower', -2356, 4236, face.E, 16, 16, (S) => { const { b } = S, W2 = 0x7a6248; for (const sx of [-1, 1]) for (const sz of [-1, 1]) { rod(b, [sx * 3, 0, sz * 3], [sx * 2, 9, sz * 2], 0.36, W2, WD); S.col(sx * 2.7 - 0.3, sz * 2.7 - 0.3, sx * 2.7 + 0.3, sz * 2.7 + 0.3, 6, 'pole'); } for (const y of [2.6, 5.2]) for (const s of [-1, 1]) { const r = 3 - y / 9; rod(b, [-r, y, s * r], [r, y, s * r], 0.2, W2, WD); rod(b, [s * r, y, -r], [s * r, y, r], 0.2, W2, WD); } b.taper(0, 6.4, 0, 4.9, 4.9, 6.2, 3.3, 3.3, 0x94795a, WD); b.taper(0, 12.6, 0, 4.2, 4.2, 1.3, 0.2, 0.2, 0x6a5844); for (let k = 0; k < 9; k++) b.boxMM(-1.4, 7 + k * 0.55, 2.42 - k * 0.075, 1.4, 7.3 + k * 0.55, 2.5 - k * 0.075, 0x3a2e24); KT.poleSign(S, 'THE BAT TOWER', 0, 6.8, { w: 3.2, h: 0.9, y: 1.1, sub: '1929 · THE BATS NEVER CAME', bg: 0x5a3a26, col: 0xffe9b0, pole: 0x5a3a26 }); });
  row(C, 'sugar', { ax: 'z', at: -2320, w: 14 }, 1, 4190, 4318, 24, 28, (S, w) => home(S, w, 28, rn(S.n) < 0.55 ? 'stilt' : 'conch')); row(C, 'sugar w', { ax: 'z', at: -2320, w: 14 }, -1, 4252, 4318, 22, 26, (S, w) => home(S, w, 26, rn(S.n) < 0.55 ? 'stilt' : 'bung'));
  put('lodge', -2312, 4362, face.N, 50, 34, (S) => { const T = sub(S, 0, -8); MS.motel(T, { w: 40, fl: 1, col: 0xf0a7a0, trim: 0x2f6f5e }); T.end(); MS.pool(S, -6, 2, 5, 8, { patio: 2.5 }); KT.poleSign(S, 'SUGARLOAF LODGE', 16, 13, { w: 5.6, h: 1.8, y: 4, sub: 'TIKI BAR · DOLPHIN MAYBE', bg: 0x2f6f5e, col: 0xffe08a, emit: true, pole: WHITE }); for (const x of [-20, -12, 10, 21]) S.palm(x, 8 + rn(x) * 4, 9); });
}

// ------------------------------------------------------------------ KEY WEST
const DUVAL = [ // Duval Street's shops, north to south: [name, kind, width, storeys, colour, top, balcony, neon]
  // west side
  [['THE SLOPPY PELICAN', 'bar', 17, 2, 0xfbf9f2, 0xff5a4a], ['KEY LIME KINGDOM', 'sweets', 9.5, 2, 0xc7dfa4, 'flat', 1], ['CONCH & BULL TEES', 'shirts', 10, 1, 0xf6dc96, 'step', 0], ['HOTEL LA PALMERA', 'art', 14, 3, 0xf3b8a8, 'flat', 1], ['CIGARROS DON ABEL', 'bottles', 9, 2, 0xf3cfa0, 'gable', 1]],
  [['THE MANGO ROOM', 'art', 12, 2, 0xe6bfe0, 'step', 1], ['STRAW HAT WILLIE', 'hats', 9, 1, 0x9ad0c0, 'gable', 0], ['GECKO & SONS', 'shirts', 10, 2, 0xb4cbea, 'flat', 1]],
  [['LAST CALL BOOKS', 'art', 10, 2, 0x9ad0df, 'gable', 1], ['DUVAL CYCLES', 'bikes', 11, 1, 0xf0a7a0, 'step', 0], ['SOUTHERN CROSS INN', 'art', 13, 2, 0xfaf0d2, 'flat', 1]],
  // east side
  [['CAPTAIN TODDY\'S', 'bar', 15, 2, 0x8fb8a8, 0xffb03a], ['BLUE HERON GALLERY', 'art', 10, 2, 0xb4cbea, 'gable', 1], ['PINEAPPLE POST', 'shirts', 9, 1, 0xf6dc96, 'flat', 0], ['CUBAN COFFEE QUEEN', 'sweets', 9, 2, 0xf3cfa0, 'step', 1], ['TWO FRIENDS PATIO', 'bottles', 12, 1, 0xf3b8a8, 'gable', 0]],
  [['THE GREEN ROOSTER', 'bar', 15, 1, 0x7fb08a, 0x7af07a], ['SAND DOLLAR', 'hats', 9, 2, 0xfbf9f2, 'flat', 1], ['ICE ICE CONCHY', 'sweets', 9, 1, 0xf0a7c0, 'step', 0]],
  [['REEF RELIEF', 'boards', 11, 2, 0x9ad0c0, 'flat', 1], ['THE SPANISH MAIN', 'bottles', 12, 2, 0xf0a7a0, 'step', 1], ['TROPIC THUNDER RENTALS', 'bikes', 11, 1, 0xc7dfa4, 'gable', 0]],
];
function keywest(C) {
  const { put, face, city } = C, blocks = [[4259.5, 4321.5], [4339.5, 4381.3], [4398.7, 4441.3]];
  for (const s of [-1, 1]) blocks.forEach(([z0, z1], bi) => { const list = DUVAL[(s < 0 ? 0 : 3) + bi], tot = list.reduce((a, l) => a + l[2], 0), k = Math.min(1.12, (z1 - z0 - 0.6) / tot); let z = z0 + Math.max(0, (z1 - z0 - tot * k) / 2);
    for (const l of list) { const w = l[2] * k, x = -2660 + s * (8.3 + 7.5), nm = l[0]; put(nm, x, z + w / 2, s < 0 ? face.E : face.W, w - 0.05, 15, (S) => { if (l[1] === 'bar') { const T = sub(S, 0, 0); const r = MS.openBar(T, { w: w - 0.3, d: 14.6, name: nm, col: l[4], neon: l[5], fl: l[3], band: rn(z) < 0.5 ? 'LIVE TONIGHT' : 'TWO FOR ONE' }); T.end(); barLife(r, S.yaw); life(S, 1.5, 9.4, 0, 'dance'); life(S, 3, 9.2, 2, 'dance', { rare: true }); } else MS.shop(S, { w: w - 0.3, d: 14.6, fl: l[3], name: nm, kind: l[1], col: l[4], top: l[5], balcony: !!l[6], awn: l[6] ? 0 : pickn([0xf0568f, 0x2aa6a4, 0xf2a53a, 0xc83a2c], S.n), shut: undefined }); }, { near: 0.4 }); z += w; } });
  for (let z = 4264, i = 0; z < 4442; z += 11, i++) for (const s of [-1, 1]) { const x = -2660 + s * 7.35, d = city.D(x, z); if (C.nearRoad(x, z, 1.5) || rn(z + s) < 0.25) continue; const k = Math.floor(rn(z * 1.7 + s) * 4); if (k === 0) { d.cyl(x, 0.03, z, 0.34, 0.6, 14, 0xb8593a, 255, 'y', 0.42); d.push(new THREE.Matrix4().makeTranslation(0, 0.5, 0)); N.bush(d, x, z, 0.5, i, 0xff5fa2); d.pop(); } else if (k === 1) scooter(d, x - s * 0.9, z, s > 0 ? -1.2 : 1.2, pickn([0xf0568f, 0x2aa6a4, 0xf2c230, 0xf6f3ec], i)); else if (k === 2) KT.bike(d, x, z, 0.2, pickn([0xf0568f, 0x2f8fc0, 0xf2c230], i)); else { d.boxMM(x - 0.22, 0.44, z - 0.85, x + 0.22, 0.5, z + 0.85, 0x8a5a36, WD); for (const t of [-0.65, 0.65]) d.boxMM(x - 0.18, 0.03, z + t - 0.04, x + 0.18, 0.44, z + t + 0.04, 0x24262c, M); d.boxMM(x + s * 0.2 - 0.03, 0.55, z - 0.85, x + s * 0.2 + 0.03, 0.95, z + 0.85, 0x8a5a36, WD); } }
  if (KT.lod()) for (let z = 4270, i = 0; z < 4440; z += 17, i++) if (!C.nearRoad(-2670, z, 2)) KT.lights(city.D(-2660, z), [-2668.2, 6.6, z], [-2651.8, 6.6, z + 4], 0.9);
  // Whitehead Street: the lighthouse, the writer's house, conch houses
  put('lighthouse', -2783, 4364, face.E, 40, 28, (S) => { const T = sub(S, -9, -4), L = MS.lighthouse(T, { h: 23 }); T.end(); KEYS_DO.light = L; const U = sub(S, 10, -4); KT.conch(U, { w: 11, d: 8, fl: 1, col: 0xfbf9f2, style: 0, shut: 0x2f6f5e }); U.end(); N.slabs(S.b, -9, 0.6, -9, 14, 1.6, 0.02, 0xc98a6a, 3, 0.8); KT.pickets(S, -19.6, 13.8, 19.6, 13.8, { gap: [9.4, 11.8] }); KT.poleSign(S, 'KEY WEST LIGHT', -15, 11.5, { w: 3.6, h: 1.1, y: 1.1, sub: '1848 · 88 STEPS', bg: 0x24312f, col: WHITE, pole: 0x24262c }); for (const x of [-17, 1, 17]) S.tree(x, 5, 6.5, 0x58963f); life(S, -11.5, 9, PI, 'phone'); });
  put('writer', -2736, 4361, face.W, 40, 30, (S) => { writers(S); });
  put('customs', -2716, 4222, face.N, 34, 28, (S) => { customs(S); }, { shore: 0 }); put('aquarium', -2686, 4224, face.N, 22, 26, (S) => { const T = sub(S, 0, 2); MS.shop(T, { w: 20, d: 16, name: 'KEY WEST AQUARIUM', kind: 'boards', col: 0x9ad0df, top: 'flat', awn: 0x2f8fc0 }); T.end(); }, { shore: 0 });
  put('raw deal', -2632, 4229, face.N, 24, 22, (S) => { const T = sub(S, 0, 2); const r = MS.openBar(T, { w: 17, d: 12, name: 'THE RAW DEAL', col: 0xb9a68a, neon: 0x5fe0ff, roof: 0xa8958a, band: 'OYSTERS 75¢' }); T.end(); barLife(r, S.yaw); KT.traps(S.d, -11, 6, 9, 5); }, { shore: 0 });
  put('graves', -2546, 4419.5, face.S, 90, 40, (S) => { graves(S); });
  put('fort', -2782, 4590, face.N, 74, 78, (S) => { fort(S); }, { shore: 0 });
  put('southernmost', -2834, 4494, face.W, 22, 18, (S) => { southernmost(S); }, { shore: -1, near: -2 });
  put('trucks', -2512, 4362, face.W, 24, 26, (S) => { S.b.boxMM(-12, 0, -13, 12, 0.02, 13, 0xcfc4aa, F.STONE); KT.lights(S.d, [-11, 3.4, 8], [11, 3.4, 8], 0.6); for (const x of [-11, 11]) S.b.cyl(x, 0, 8, 0.05, 3.5, 7, 0x6a4d33, WD); for (const x of [-6, 0, 6]) KT.cafe(S, x, 5, pickn([0xf0568f, 0x2aa6a4, 0xf2c230], x)); }, { quiet: true });
  for (const [k, x, z] of [['taco', -2507, 4355], ['juice', -2507, 4362], ['ice', -2507, 4369]]) { stall(city, k, x, z, -PI / 2); KEYS_LIFE.push({ x: x + 0.6, z, yaw: -PI / 2, act: 'keeper' }); }
  // streets of conch houses: every plot that is still free
  const X = (a, e) => [a, e], mk = (S, w, d) => home(S, w, d, rn(S.n + 2) < 0.8 ? 'conch' : 'bung', { fl: rn(S.n + 6) < 0.45 ? 2 : 1, back: 1 });
  for (const [z, w0] of [[4250, 10], [4330, 14], [4390, 10], [4450, 10]]) for (const s of [-1, 1]) for (const [a, e] of [X(-2850, -2768.6), X(-2751.4, -2684), X(-2636, -2608.6), X(-2591.4, -2492)]) row(C, 'conch', { ax: 'x', at: z, w: w0 }, s, a, e, 14.2, 21.5, (S, w) => mk(S, w, 21.5), { shore: 2 });
  for (const s of [-1, 1]) for (const [a, e] of [[4208, 4241], [4259, 4321], [4339, 4381], [4399, 4441], [4459, 4504]]) { row(C, 'conch w', { ax: 'z', at: -2760, w: 10 }, s, a, e, 14.2, 21.5, (S, w) => mk(S, w, 21.5), { shore: 2 }); if (a > 4330 && a < 4400) row(C, 'conch s', { ax: 'z', at: -2600, w: 10 }, s, a, e, 14.2, 21, (S, w) => mk(S, w, 21)); if (a > 4450) row(C, 'conch d', { ax: 'z', at: -2660, w: 10 }, s, a, e, 14.2, 21, (S, w) => mk(S, w, 21), { shore: 2 }); }
  sunset(city); mile0(city);
  // Smathers-ish: the east beach
  { const K = KEYS.find((q) => q.id === 'keywest'); for (let i = 0; i < K.pts.length; i++) { const [x, z] = inset(K, i, BEACH + 6 + rn(i) * 6); if (x < -2520 || z < 4395 || z > 4452 || C.blocked(x, z, 3)) continue; const d = city.D(x, z), c = pickn([0xf0568f, 0x29a3d6, 0xf2c230, 0xe8662a], i); KT.parasol(d, x, z, c); KT.lounger(d, x + 1.3, z, 0.1, c); } }
  for (let k = 0; k < 9; k++) KEYS_LIFE.push({ x: -2660 + (k % 2 ? 1 : -1) * (6.6 + rn(k)), z: 4268 + k * 20 + rn(k * 3) * 6, yaw: rn(k * 7) * 6.28, act: ['phone', 'talk', 'dance', 'drink', 'smoke'][k % 5], rare: k > 5 });
  // harbour boats: shrimpers and sailing boats
  for (const [x, z, a, k] of [[-2649, 4155, 0, 'sail'], [-2656, 4154, PI, 'sail'], [-2663, 4155, 0, 'console'], [-2630, 4180, 0, 'trawler'], [-2622, 4182, PI, 'trawler'], [-2614, 4181, 0, 'house'], [-2572, 4164, 0, 'console'], [-2548, 4166, PI, 'bay'], [-2590, 4132, PI / 2, 'sail'], [-2532, 4134, PI / 2, 'trawler'], [-2770, 4180, 0, 'sail']]) if (!city.map.onLand(x, z)) KT.moor(city, x, z, a, k, x + z);
}
function scooter(d, x, z, a, c) { at(d, x, 0, z, a, () => { for (const t of [-0.6, 0.62]) d.cyl(-0.05, 0.24, t, 0.24, 0.1, 12, 0x1a1a1c, F.RUBBER, 'x'); rbox(d, -0.17, 0.28, -0.78, 0.17, 0.68, -0.1, 0.08, c); d.boxMM(-0.15, 0.22, -0.2, 0.15, 0.3, 0.4, c); d.boxMM(-0.2, 0.3, 0.38, 0.2, 0.95, 0.46, c); d.boxMM(-0.14, 0.68, -0.76, 0.14, 0.78, -0.08, 0x2a2224); rod(d, [0, 0.3, 0.6], [0, 1.05, 0.42], 0.05, 0xb9bec4, M); rod(d, [-0.32, 1.05, 0.4], [0.32, 1.05, 0.4], 0.035, 0x24262c, 255); d.sphere(0, 0.94, 0.5, 0.08, 0.08, 0.05, 8, 6, 0xfff2d8, E); }); }
function writers(S) { // the writer's house: two floors of verandas, yellow shutters, a brick wall, a pool, far too many cats
  const { b, d } = S, w = 14, dp = 12, H = 0.8, fh = 3.7, top = H + fh * 2, Y = 0xf0c84a, sh = 0x9ab04a, zf = 1; const T = sub(S, 0, zf - dp / 2 + 0.5);
  T.b.boxMM(-w / 2, 0, -dp / 2, w / 2, top, dp / 2, 0xf6e8b0, F.STUCCO); T.b.boxMM(-w / 2 - 2.6, 0, -dp / 2 - 2.6, w / 2 + 2.6, H, dp / 2 + 2.6, 0xb9ad98, F.STONE); T.plat(-w / 2 - 2.6, dp / 2, w / 2 + 2.6, dp / 2 + 2.6, H); T.plat(-w / 2 - 2.6, -dp / 2 - 2.6, -w / 2, dp / 2, H); T.plat(w / 2, -dp / 2 - 2.6, w / 2 + 2.6, dp / 2, H); T.plat(-w / 2, -dp / 2 - 2.6, w / 2, -dp / 2, H); T.b.boxMM(-w / 2 - 2.6, H + fh - 0.2, -dp / 2 - 2.6, w / 2 + 2.6, H + fh, dp / 2 + 2.6, WHITE, 255, BT);
  for (let f = 0; f < 2; f++) for (const [x0, z0, x1, z1, n] of [[-w / 2 - 2.5, dp / 2 + 2.5, w / 2 + 2.5, dp / 2 + 2.5, 7], [-w / 2 - 2.5, -dp / 2 - 2.5, w / 2 + 2.5, -dp / 2 - 2.5, 7], [-w / 2 - 2.5, -dp / 2 - 2.5, -w / 2 - 2.5, dp / 2 + 2.5, 6], [w / 2 + 2.5, -dp / 2 - 2.5, w / 2 + 2.5, dp / 2 + 2.5, 6]]) { const y = H + f * fh; for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n; T.b.boxMM(x - 0.07, y, z - 0.07, x + 0.07, y + fh - 0.2, z + 0.07, WHITE); } if (f) KT.railing(T, x0, z0, x1, z1, y, { y0: y - 0.2, col: sh }); }
  KT.walls(T, w, dp, (h) => { for (let f = 0; f < 2; f++) for (let i = 0; i < 4; i++) { const x = -h + (i + 0.5) * h / 2; KT.win(T, x, H + f * fh + 0.15, 1.15, 2.6, { shut: Y, trim: 0xe6e0c4 }); } }); KT.door(T, 0, 0, { w: 0.01, h: 0.01 }); KT.hip(T, w + 5.4, dp + 5.4, top - 0.05, 2.6, { col: 0x9aa59a, eave: 0.3 }); T.col(-w / 2, -dp / 2, w / 2, dp / 2, top + 2, 'building'); KT.steps(T, 0, dp / 2 + 2.6, H, 3, 3); T.end();
  // brick wall along the street, a gate
  for (const [a, e] of [[-19.6, -1.8], [1.8, 19.6]]) { b.boxMM(a, 0, 13.6, e, 1.7, 14, 0xa8583f, F.BRICK); b.boxMM(a - 0.05, 1.7, 13.5, e + 0.05, 1.82, 14.1, 0xc9b49a, F.STONE); S.col(a, 13.6, e, 14, 1.8); } for (const x of [-1.8, 1.8]) b.boxMM(x - 0.3, 0, 13.4, x + 0.3, 2.4, 14.2, 0xa8583f, F.BRICK); b.boxMM(-1.6, 2.9, 13.7, 1.6, 3.5, 13.85, 0x24312f); for (const x of [-1.6, 1.6]) b.boxMM(x - 0.05, 0, 13.7, x + 0.05, 3.5, 13.85, 0x24262c, M); text(b, "THE WRITER'S HOUSE", 0, 3.08, 13.86, textPx("THE WRITER'S HOUSE", 2.9, 0.26), 0xffe9b0, 255); N.slabs(b, 0, 7, 0, 13.4, 2, 0.02, 0xb8705a, 4, 0.8); MS.pool(S, 12.6, -11, 17.4, -3, { patio: 1.3, beds: false });
  for (const [x, z] of [[-15, 9], [-13, -9], [15, 9], [8, 10.5], [-8, 11]]) (rn(x) < 0.5 ? S.palm(x, z, 9 + rn(z) * 3) : S.tree(x, z, 7, 0x4c8f3e)); for (let k = 0; k < 9; k++) cat(d, -17 + rn(k * 3) * 34, 9 + rn(k * 5) * 4, rn(k) * 6, pickn([0x24262c, 0xe08a3a, 0xf2efe6, 0x8a8a8a, 0x6a4a34], k)); life(S, 3, 12, PI, 'phone'); }
export function cat(d, x, z, a, c) { at(d, x, 0, z, a, () => { d.sphere(0, 0.13, 0, 0.1, 0.11, 0.2, 9, 6, c); d.sphere(0, 0.27, 0.17, 0.085, 0.08, 0.08, 8, 6, c); for (const s of [-1, 1]) d.cyl(s * 0.05, 0.32, 0.17, 0.03, 0.07, 4, c, 255, 'y', 0.004); rod(d, [0, 0.14, -0.18], [0.12, 0.05, -0.36], 0.035, c, 255); }); }
function customs(S) { // red brick, arches, a clock over the door
  const { b, d } = S, w = 26, dp = 18, h = 11, R = 0xa5533c; b.boxMM(-w / 2, 0, -dp / 2 - 2, w / 2, 0.8, dp / 2 - 2, 0xcfc4aa, F.STONE); b.boxMM(-w / 2, 0.8, -dp / 2 - 2, w / 2, h, dp / 2 - 2, R, F.BRICK); for (const y of [5.6, h - 0.3]) b.boxMM(-w / 2 - 0.2, y, -dp / 2 - 2.2, w / 2 + 0.2, y + 0.45, dp / 2 - 1.8, 0xe6d8bc, F.STONE); const T = sub(S, 0, -2); KT.hip(T, w, dp, h + 0.1, 4, { col: 0x8a4a3a, eave: 0.9, tin: false }); T.b.boxMM(-3, h, dp / 2 - 1.2, 3, h + 4.4, dp / 2 + 0.4, R, F.BRICK); T.b.tri([3.3, h + 4.4, dp / 2 + 0.42], [0, h + 7, dp / 2 + 0.42], [-3.3, h + 4.4, dp / 2 + 0.42], R, F.BRICK); T.b.cyl(0, h + 2.4, dp / 2 + 0.4, 1.25, 0.08, 28, 0xe6d8bc, 255, 'z'); T.b.cyl(0, h + 2.4, dp / 2 + 0.47, 1.1, 0.03, 28, WHITE, E, 'z'); T.b.boxMM(-0.05, h + 2.4, dp / 2 + 0.5, 0.05, h + 3.2, dp / 2 + 0.53, 0x1a1a1c); T.b.boxMM(-0.05, h + 2.35, dp / 2 + 0.5, 0.65, h + 2.45, dp / 2 + 0.53, 0x1a1a1c);
  KT.walls(T, w, dp, (u, k) => { const n = k % 2 ? 4 : 6; for (let f = 0; f < 2; f++) for (let i = 0; i < n; i++) { const x = -u + (i + 0.5) * u * 2 / n, y = f ? 6.6 : 1.3, W2 = 1.5; if (!f && k === 0 && (i === 2 || i === 3)) continue; T.b.boxMM(x - W2 / 2 - 0.16, y - 0.15, 0, x + W2 / 2 + 0.16, y + 2.4, 0.08, 0xe6d8bc, F.STONE); T.b.cyl(x, y + 2.4, 0, W2 / 2 + 0.16, 0.08, 20, 0xe6d8bc, F.STONE, 'z'); const c = rn(i + f * 7) < 0.4 ? [0x8a6c3e, E] : [0x22323e, F.GLASS]; T.b.boxMM(x - W2 / 2, y, 0.05, x + W2 / 2, y + 2.4, 0.1, c[0], c[1]); T.b.cyl(x, y + 2.4, 0.02, W2 / 2, 0.08, 20, c[0], c[1], 'z'); T.d.boxMM(x - 0.03, y, 0.1, x + 0.03, y + 3.1, 0.14, WHITE); T.d.boxMM(x - W2 / 2, y + 1.2, 0.1, x + W2 / 2, y + 1.26, 0.14, WHITE); } }); T.b.push(new THREE.Matrix4().makeTranslation(0, 0, dp / 2)); T.d.push(new THREE.Matrix4().makeTranslation(0, 0, dp / 2)); KT.door(T, 0, 0.8, { w: 2.2, h: 3, glass: true, col: 0x4a2f22 }); text(T.b, 'CUSTOM HOUSE', 0, 4.7, 0.06, textPx('CUSTOM HOUSE', 7, 0.6), 0xf6e8c8, 255); T.b.pop(); T.d.pop(); KT.steps(T, 0, dp / 2, 0.8, 5, 4); T.col(-w / 2, -dp / 2, w / 2, dp / 2, h + 3, 'building'); T.end();
  b.boxMM(-w / 2, 0, dp / 2 - 2, w / 2, 0.02, 13.8, 0xb8705a, F.BRICK); for (const x of [-10, 10]) { S.palm(x, 10, 10); at(d, x * 0.6, 0, 10, 0, () => cannon(d)); } life(S, -4, 11, 0.4, 'phone'); life(S, 5, 11.4, 1, 'talk'); life(S, 5.9, 12, 1 + PI, 'listen'); }
function cannon(d) { d.cyl(0, 0.85, -1.1, 0.26, 2.7, 14, 0x2c2e33, M, 'z', 0.17); d.sphere(0, 0.85, -1.16, 0.26, 0.26, 0.16, 12, 8, 0x2c2e33, M); d.sphere(0, 0.85, -1.36, 0.08, 0.08, 0.1, 8, 6, 0x2c2e33, M); for (const s of [-1, 1]) { d.boxMM(s * 0.3 - 0.08, 0.25, -1.2, s * 0.3 + 0.08, 0.8, 0.5, 0x6a4a30, WD); for (const t of [-0.8, 0.2]) d.cyl(s * 0.46 - 0.05, 0.25, t, 0.25, 0.1, 12, 0x4a3422, WD, 'x'); } for (let k = 0; k < 6; k++) d.sphere(0.95 + (k % 3) * 0.24, 0.12 + Math.floor(k / 3) * 0.2, -0.4 + Math.floor(k / 3) * 0.1, 0.12, 0.12, 0.12, 8, 6, 0x2c2e33, M); }
function graves(S) { // white vaults above the ground, iron fence, palms, one with something to say
  const { b, d } = S, w = 90, dp = 40; for (const z of [dp / 2 - 1.2, -dp / 2 + 1.2]) { for (const [a, e] of z > 0 ? [[-w / 2 + 1, -2], [2, w / 2 - 1]] : [[-w / 2 + 1, w / 2 - 1]]) fence(S, a, z, e, z); } for (const x of [-w / 2 + 1, w / 2 - 1]) fence(S, x, -dp / 2 + 1.2, x, dp / 2 - 1.2); b.boxMM(-1.8, 0, -dp / 2 + 2, 1.8, 0.02, dp / 2, 0xc9bfa8, F.SAND); b.boxMM(-w / 2 + 3, 0, -1.2, w / 2 - 3, 0.022, 1.2, 0xc9bfa8, F.SAND);
  for (let i = 0; i < 22; i++) for (let j = 0; j < 6; j++) { const x = -w / 2 + 4.5 + i * 3.85, z = -dp / 2 + 5 + j * 5.6, q = i * 7 + j * 3.3 + 1; if (Math.abs(x) < 3.2 || Math.abs(z) < 2.6 || rn(q) < 0.16) continue; const k = rn(q + 5), c = pickn([0xf6f3ea, 0xe6e0d2, 0xd6cfbf], q); if (k < 0.55) { b.boxMM(x - 0.6, 0, z - 1.15, x + 0.6, 0.75, z + 1.15, c, F.STONE); d.boxMM(x - 0.68, 0.75, z - 1.22, x + 0.68, 0.85, z + 1.22, shade(c, 0.94), F.STONE); d.boxMM(x - 0.3, 0.25, z + 1.15, x + 0.3, 0.6, z + 1.17, 0x8a867c); } else if (k < 0.75) { b.boxMM(x - 0.95, 0, z - 1.3, x + 0.95, 1.9, z + 1.2, c, F.STUCCO); b.tri([x + 1.05, 1.9, z + 1.22], [x, 2.5, z + 1.22], [x - 1.05, 1.9, z + 1.22], c, F.STUCCO); d.boxMM(x - 0.4, 0.1, z + 1.2, x + 0.4, 1.5, z + 1.23, 0x5a6a5a, M); } else { d.boxMM(x - 0.35, 0, z - 0.08, x + 0.35, 0.9, z + 0.08, c, F.STONE); d.cyl(x, 0.9, z - 0.08, 0.35, 0.16, 14, c, F.STONE, 'z'); } if (rn(q + 9) < 0.3) d.sphere(x, 0.95, z + 0.9, 0.16, 0.12, 0.12, 7, 5, pickn([0xff5fa2, 0xf2c230, 0xff7a4a], q)); }
  at(b, 5, 0, 5, 0, () => { b.boxMM(-0.6, 0, -1.1, 0.6, 1.3, 0.2, 0xf6f3ea, F.STONE); text(b, 'I TOLD YOU', 0, 0.95, 0.21, 0.017, 0x3a3a3a, 255); text(b, 'I WAS SICK', 0, 0.78, 0.21, 0.017, 0x3a3a3a, 255); }); S.col(-w / 2 + 4, -dp / 2 + 3.5, -3.2, -2.6, 0.8); S.col(3.2, -dp / 2 + 3.5, w / 2 - 4, -2.6, 0.8); S.col(-w / 2 + 4, 2.6, -3.2, dp / 2 - 3, 0.8); S.col(3.2, 2.6, w / 2 - 4, dp / 2 - 3, 0.8); for (const [x, z] of [[-38, 0], [-20, -16], [18, 15], [36, -14], [8, -17], [-8, 16]]) S.palm(x, z, 9 + rn(x) * 4); b.boxMM(-2.4, 3.2, dp / 2 - 1.4, 2.4, 3.9, dp / 2 - 1.1, 0x24262c, M); for (const x of [-2.2, 2.2]) b.boxMM(x - 0.12, 0, dp / 2 - 1.4, x + 0.12, 3.9, dp / 2 - 1.1, 0x24262c, M); text(b, 'CITY CEMETERY', 0, 3.4, dp / 2 - 1.09, textPx('CITY CEMETERY', 4.2, 0.36), 0xe6e0d2, 255); }
function fence(S, x0, z0, x1, z1) { const { b, d } = S, L = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / L, uz = (z1 - z0) / L; for (const y of [0.25, 1.15]) b.boxMM(Math.min(x0, x1) - 0.02, y, Math.min(z0, z1) - 0.02, Math.max(x0, x1) + 0.02, y + 0.05, Math.max(z0, z1) + 0.02, 0x24262c); const st = KT.lod() > 1 ? 0.22 : KT.lod() ? 0.45 : 1.6; for (let t = 0; t <= L; t += st) { const x = x0 + ux * t, z = z0 + uz * t; d.boxMM(x - 0.013, 0.05, z - 0.013, x + 0.013, 1.42, z + 0.013, 0x24262c, 255, NT); } S.col(Math.min(x0, x1) - 0.06, Math.min(z0, z1) - 0.06, Math.max(x0, x1) + 0.06, Math.max(z0, z1) + 0.06, 1.4); }
function fort(S) { // Fort Taylor-ish: brick walls with gun rooms, a parade ground, cannons, a way up onto the walls
  const { b, d } = S, w = 60, dp = 62, h = 6.2, t = 7, R = 0x9c553f, z1 = dp / 2 - 4, z0 = z1 - dp + 6, x = w / 2; const W = (x0, a, x1, e, c = true) => { b.boxMM(x0, 0, a, x1, h, e, R, F.BRICK, { topCol: 0x8a9a5a }); if (c) S.col(x0, a, x1, e, h, 'building'); S.plat(x0, a, x1, e, h); };
  W(-x, z0, x, z0 + t); W(-x, z0 + t, -x + t, z1); W(x - t, z0 + t, x, z1); W(-x + t, z1 - t, -3, z1); W(3, z1 - t, x - t, z1); b.boxMM(-3, 4.2, z1 - t, 3, h, z1, R, F.BRICK, { topCol: 0x8a9a5a, bottom: true }); S.plat(-3, z1 - t, 3, z1, h); S.col(-3, z1 - t, 3, z1, h, 'building', 4.2);
  for (const [x0, a, x1, e] of [[-x - 0.3, z0 - 0.3, x + 0.3, z0 + 0.5], [-x - 0.3, z1 - 0.5, x + 0.3, z1 + 0.3], [-x - 0.3, z0, -x + 0.5, z1], [x - 0.5, z0, x + 0.3, z1]]) { b.boxMM(x0, h - 0.25, a, x1, h + 1.0, e, 0xb0634a, F.BRICK); S.col(x0, a, x1, e, h + 1, 'wall', h - 0.3); }
  // casemates: arched openings all round the outside, and rooms facing the parade ground
  const arch = (px, y, r, z, c = 0x1c1816) => { b.boxMM(px - r, y, 0, px + r, y + r * 1.1, z, c); b.cyl(px, y + r * 1.1, 0, r, z, 18, c, 255, 'z'); }; for (const [k, ox, oz, L] of [[0, 0, z1 + 0.02, w], [2, 0, z0 - 0.02, w], [1, x + 0.02, (z0 + z1) / 2, z1 - z0], [3, -x - 0.02, (z0 + z1) / 2, z1 - z0]]) at(b, ox, 0, oz, [0, PI / 2, PI, -PI / 2][k], () => { for (let u = -L / 2 + 4; u < L / 2 - 3; u += 5) if (k || Math.abs(u) > 4) arch(u, 2.0, 0.85, 0.03); b.boxMM(-L / 2, 0, 0, L / 2, 0.7, 0.35, 0x8a4a38, F.STONE); });
  for (const [ox, oz, a, L] of [[0, z0 + t + 0.02, 0, w - 2 * t], [-x + t + 0.02, (z0 + z1) / 2, PI / 2, z1 - z0 - 2 * t], [x - t - 0.02, (z0 + z1) / 2, -PI / 2, z1 - z0 - 2 * t]]) at(b, ox, 0, oz, a, () => { for (let u = -L / 2 + 3; u < L / 2 - 2; u += 4.6) { arch(u, 0.02, 1.4, 0.04, 0x2a221e); b.cyl(u, 1.56, 0.03, 1.62, 0.02, 20, 0xb87a5a, F.BRICK, 'z'); arch(u, 0.02, 1.38, 0.06, 0x2a221e); } });
  b.boxMM(-x + t, 0, z0 + t, x - t, 0.02, z1 - t, 0x8a9a5a, F.GRASS); b.boxMM(-1.6, 0.02, z0 + t, 1.6, 0.03, z1 + 5, 0xc9bfa8, F.SAND); { const X = x - t - 2.2, n = 16; for (let i = 0; i < n; i++) b.boxMM(X, 0, 4 - i * 0.62, X + 2.2, h * (i + 1) / n, 4 - (i + 1) * 0.62, 0xb8a48a, F.STONE); S.ramp(X, 4, 0, X + 2.2, 4 - n * 0.62, h); S.col(X - 0.15, 4 - n * 0.62, X, 2, h * 0.8); }
  for (const [px, a] of [[-18, PI], [-6, PI], [6, PI], [18, PI]]) at(d, px, h, z0 + 2.6, a, () => { d.push(new THREE.Matrix4().makeScale(1.5, 1.5, 1.5)); cannon(d); d.pop(); }); for (const px of [-9, 9]) at(d, px, 0, -2, 0.4, () => cannon(d)); b.cyl(0, 0, -4, 0.1, 15, 10, WHITE, 255, 'y', 0.06); S.col(-0.2, -4.2, 0.2, -3.8, 15, 'pole'); for (let k = 0; k < 7; k++) d.boxMM(0.08, 12.6 + k * 0.28, -4.02, 3.6, 12.88 + k * 0.28, -3.98, k % 2 ? WHITE : 0xc8281e, F.CLOTH); d.boxMM(0.08, 13.44, -4.03, 1.5, 14.56, -3.97, 0x24405f, F.CLOTH);
  KT.poleSign(S, 'FORT MARLOWE', 8, z1 + 6, { w: 4.4, h: 1.2, y: 1.2, sub: 'STATE PARK · MIND THE CANNONS', bg: 0x5a3a26, col: 0xffe9b0, pole: 0x5a3a26 }); for (const px of [-20, -12, 14, 22]) S.palm(px, z1 + 5, 9 + rn(px) * 3); life(S, 0.4, 8, PI, 'phone'); life(S, 13, 5, 0.6, 'talk'); life(S, 13.9, 6, PI + 0.6, 'listen'); }
function southernmost(S) { // the buoy everybody queues for (front = the sea)
  const { b, d } = S, cols = [[0, 0.55, 0x1a1a1a], [0.55, 1.15, 0xf2c230], [1.15, 2.6, 0xd62828], [2.6, 3.1, 0x1a1a1a]]; b.boxMM(-10, 0, -9, 10, 0.03, 8.8, 0xd8cbb2, F.STONE); b.cyl(0, 0, 3.4, 2.1, 0.35, 28, 0xb9ad98, F.STONE); const rad = (y) => 1.45 - Math.max(0, y - 0.55) * 0.12; for (const [y0, y1, c] of cols) b.cyl(0, 0.35 + y0, 3.4, rad(y0), y1 - y0, 28, c, 255, 'y', rad(y1)); b.sphere(0, 3.45, 3.4, 1.1, 0.55, 1.1, 20, 8, 0x1a1a1a); b.cyl(0, 3.9, 3.4, 0.1, 0.8, 8, 0xf2c230); S.col(-1.5, 1.9, 1.5, 4.9, 3.9);
  at(b, 0, 0, 3.4, PI, () => { text(b, 'THE CONCH REPUBLIC', 0, 2.65, 1.33, textPx('THE CONCH REPUBLIC', 1.7, 0.2), 0xf2c230, 255); text(b, '90 MILES', 0, 2.15, 1.38, textPx('90 MILES', 1.5, 0.36), WHITE, 255); text(b, 'TO CUBA', 0, 1.72, 1.42, textPx('TO CUBA', 1.4, 0.3), WHITE, 255); text(b, 'SOUTHERNMOST', 0, 1.1, 1.46, textPx('SOUTHERNMOST', 1.7, 0.22), 0x1a1a1a, 255); });
  for (const [a, e] of [[-10, 10]]) { b.boxMM(a, 0, 8.4, e, 0.8, 8.9, 0xd8cfbc, F.STONE); S.col(a, 8.3, e, 9, 0.8); } for (let k = 0; k < 4; k++) life(S, -2.6 - k * 1.1, -0.2 - k * 0.7, 0.9, ['phone', 'talk', 'lean', 'phone'][k], { rare: k > 1 }); life(S, 0.6, 1.2, PI, 'wave'); at(d, 6, 0, -2, -0.4, () => { d.boxMM(-1, 0.55, -0.45, 1, 0.95, 0.45, 0x2f8f9a, WD); for (const s of [-1, 1]) d.cyl(s * 0.6 - 0.04, 0.35, 0.5, 0.35, 0.08, 14, 0x3a2a20, WD, 'x'); for (let k = 0; k < 10; k++) d.sphere(-0.8 + k * 0.18, 1.04, (k % 2) * 0.3 - 0.15, 0.1, 0.09, 0.14, 8, 5, k % 3 ? 0xf6d2b8 : 0xff9fae); KT.parasol(d, 0, 0, 0xf0568f, 1.2, 2.2); }); S.col(5, -2.6, 7, -1.4, 1); life(S, 6.4, -3.1, 0, 'keeper'); }
function sunset(city) { // the Sunset Pier: every evening the whole town claps when the sun goes down
  const P = { x0: -2760, x1: -2700, z0: 4166, z1: 4204 }, S = new Site(city, -2730, 4185, 0), { b, d } = S; b.boxMM(-30, 0, -19, 30, 0.03, 22, 0xb8705a, F.BRICK); for (const [x0, z0, x1, z1] of [[-29.4, -18.2, 29.4, -17.6], [-29.4, 16, 29.4, 16.6]]) b.boxMM(x0, 0.03, z0, x1, 0.033, z1, 0xe0c8a8, F.STONE); b.cyl(0, 0.031, 7, 6.4, 0.002, 40, 0xe6d8bc, F.STONE); b.cyl(0, 0.032, 7, 6.0, 0.003, 40, 0x9c5844, F.BRICK); for (let k = 0; k < 16; k++) { const a = k * PI / 8, r = k % 4 === 0 ? 5.8 : k % 2 ? 2.6 : 4.2, q = (t, l) => [Math.sin(a + t) * l, 0.037 + (k % 2 ? 0 : k % 4 ? 0.001 : 0.002), 7 + Math.cos(a + t) * l]; b.tri([0, 0.039, 7], q(-0.2, r * 0.3), q(0, r), 0x24405f); b.tri([0, 0.039, 7], q(0, r), q(0.2, r * 0.3), 0xf6efe0); }
  KT.railing(S, -29.7, -18.6, 29.7, -18.6, 0.03, { col: 0x3f8f9a }); KT.railing(S, -29.7, -18.6, -29.7, 14, 0.03, { col: 0x3f8f9a }); KT.railing(S, 29.7, -18.6, 29.7, 14, 0.03, { col: 0x3f8f9a });
  for (let x = -26; x <= 26; x += 13) { const [px, pz] = S.W(x, -16.6); S.out(() => KT.lampKeys(city, px, pz)); S.d.boxMM(x + 3.4, 0.03, -17.4, x + 5.4, 0.48, -16.8, 0x8a5a36, WD); } for (const x of [-26, -13, 0, 13]) KT.lights(d, [x, 3.7, -16.6], [x + 13, 3.7, -16.6], 0.7);
  // three acts: a tightrope between two crossed poles, a fire juggler's ring, a man with a piano-sized drum kit
  for (const s of [-1, 1]) for (const t of [-1, 1]) rod(b, [-17 + s * 3.4 - t * 0.7, 0, -6], [-17 + s * 3.4 + t * 0.5, 2.6, -6], 0.09, 0xc83a2c, 255); rod(b, [-20.4, 2.2, -6], [-13.6, 2.2, -6], 0.03, 0x24262c, 255); for (const [x, c] of [[-17, 0xf2c230], [2, 0xf0568f], [19, 0x2aa6a4]]) { b.cyl(x, 0.034, -6, 4.6, 0.004, 32, c); b.cyl(x, 0.036, -6, 4.3, 0.005, 32, 0xb8705a, F.BRICK); } at(d, 19, 0.04, -7, 0, () => MS.drums(d)); d.boxMM(1, 0.04, -7.4, 3, 0.5, -6.8, 0x5a3420, WD);
  life(S, -17, -6, 0, 'think', { y: 2.24 }); life(S, 2, -6, 0, 'celebrate'); life(S, 19, -7.6, 0, 'dj'); for (let k = 0; k < 9; k++) { const c = [-17, 2, 19][k % 3], a = 0.4 + (k / 3 | 0) * 0.75 + rn(k) * 0.3; life(S, c + Math.cos(a) * 5.4, -6 + Math.sin(a) * 5.4, Math.atan2(-Math.cos(a), -Math.sin(a)), ['wave', 'phone', 'celebrate', 'listen'][k % 4], { rare: k > 4, sun: true }); } S.end();
  for (const [k, x, z, a] of [['juice', -2754, 4192, PI / 2], ['taco', -2754, 4199, PI / 2], ['ice', -2706, 4196, -PI / 2]]) { stall(city, k, x, z, a); KEYS_LIFE.push({ x: x - Math.sin(a) * 0.5, z, yaw: a, act: 'keeper' }); } void P; }
function mile0(city) { const x = -2836, z = 4342.5, b = city.B(x, z); b.box(x, 0, z, 0.12, 2.6, 0.12, 0x8a8f96, M); for (const s of [1, -1]) at(b, x, 0, z, s > 0 ? PI / 2 : -PI / 2, () => { b.boxMM(-0.55, 1.7, 0.07, 0.55, 3.0, 0.1, 0x0f6b3a); text(b, 'MILE', 0, 2.62, 0.105, 0.05, 0xffffff, 255); text(b, '0', 0, 1.9, 0.105, 0.12, 0xffffff, 255); b.boxMM(-0.45, 1.25, 0.07, 0.45, 1.6, 0.1, 0x0f6b3a); text(b, 'END', 0, 1.36, 0.105, 0.035, 0xffffff, 255); }); city.collider(x - 0.1, z - 0.1, x + 0.1, z + 0.1, 2.6, 'pole'); }

// ------------------------------------------------------------------ docks and trees
// a brown pelican on a post, chin on its chest
function pelican(d, x, y, z, a) { at(d, x, y, z, a, () => { const C = 0x7a6a58; for (const s of [-1, 1]) d.cyl(s * 0.07, 0, 0.02, 0.018, 0.16, 5, 0x3a3630); d.sphere(0, 0.32, -0.04, 0.17, 0.19, 0.28, 12, 8, C); for (const s of [-1, 1]) d.sphere(s * 0.15, 0.34, -0.1, 0.05, 0.15, 0.27, 9, 6, 0x5f5348); d.boxMM(-0.07, 0.26, -0.42, 0.07, 0.3, -0.24, 0x4f453c); rod(d, [0, 0.42, 0.14], [0, 0.66, 0.24], 0.09, 0xe8dcc0, 255); rod(d, [0, 0.66, 0.24], [0, 0.82, 0.16], 0.08, 0xf4ecd8, 255); d.sphere(0, 0.86, 0.19, 0.08, 0.075, 0.1, 10, 7, 0xf6eed8); rod(d, [0, 0.84, 0.26], [0, 0.6, 0.5], 0.05, 0xc9a25e, 255); d.sphere(0, 0.68, 0.36, 0.035, 0.1, 0.12, 8, 6, 0xa88652); }); }
function docks(city) {
  const plank = [0xb08d64, 0xa9855c, 0xb7966e, 0x9f7d56];
  for (const r of KEYS_DOCKS) {
    const ns = r.z1 - r.z0 > r.x1 - r.x0, L = ns ? r.z1 - r.z0 : r.x1 - r.x0, b = city.B((r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2); b.boxMM(r.x0, -0.32, r.z0, r.x1, r.deck ? 0 : 0.01, r.z1, 0x8a6a48, r.deck ? F.STONE : 255);
    if (!r.deck && KT.lod()) { const st = KT.lod() > 1 ? 0.3 : 0.8; for (let t = 0, i = 0; t < L - 0.05; t += st, i++) { const x = ns ? (r.x0 + r.x1) / 2 : r.x0 + t, z = ns ? r.z0 + t : (r.z0 + r.z1) / 2, d = city.D(x, z), c = plank[Math.floor(rn(i + r.x0) * 4)], y = 0.03; if (ns) d.quad([r.x0, y, z + st * 0.93], [r.x1, y, z + st * 0.93], [r.x1, y, z], [r.x0, y, z], c); else d.quad([x, y, r.z1], [x + st * 0.93, y, r.z1], [x + st * 0.93, y, r.z0], [x, y, r.z0], c); } }
    const W = ns ? r.x1 - r.x0 : r.z1 - r.z0; for (let t = 0.6; t <= L; t += r.deck ? 7 : 5) for (const s of [0, 1]) { const x = ns ? (s ? r.x1 : r.x0) : r.x0 + t, z = ns ? r.z0 + t : (s ? r.z1 : r.z0); if (city.map.onKey(x, z, -3) || KEYS_DOCKS.some((q) => q !== r && inR(q, x, z, 0.2))) continue; b.cyl(x, -3.2, z, 0.17, r.deck ? 3.1 : 4.0, 9, 0x6a4d33, WD); if (r.deck) continue; b.cyl(x, 0.78, z, 0.19, 0.06, 9, 0xe6e0d2); if (rn(x * 3 + z) < 0.14 && KT.lod()) pelican(city.D(x, z), x, 0.84, z, rn(x + z) * 6.28); city.collider(x - 0.18, z - 0.18, x + 0.18, z + 0.18, 0.85, 'pole'); if (KT.lod() && W > 3.5 && (t / 5 | 0) % 4 === 1 && s) KT.lampKeys(city, x + (ns ? -0.7 : 0), z + (ns ? 0 : -0.7)); }
  }
  // what's tied up at them
  for (const [x, z, a, k] of [[-852.5, 3052, 0, 'console'], [-867.6, 3064, PI, 'bay'], [-852.5, 3070, 0, 'skiff'], [-337.6, 2532, 0, 'console'], [-337.6, 2546, 0, 'bay'], [-337.4, 2576, 0, 'sail'], [-337.6, 2592, PI, 'console'], [-352, 2530, 0, 'house'], [-351.4, 2592, 0, 'console'], [-1530, 3563.6, PI / 2, 'trawler'], [-1512, 3562.4, PI / 2, 'console'], [-1488, 3562.6, -PI / 2, 'sail'], [-1472, 3562.4, PI / 2, 'bay'], [-1506.4, 3528, 0, 'skiff'], [-1493.4, 3536, PI, 'bay'], [-1015, 2846.6, PI / 2, 'console'], [-1028, 2846.6, -PI / 2, 'skiff'], [-650, 2548, PI / 2, 'skiff'], [-632, 2566.6, PI / 2, 'console'], [-1780.8, 4048, 0, 'sail']]) if (!city.map.onLand(x, z)) KT.moor(city, x, z, a, k, x * 1.3 + z);
}
function greens(C) { // trees where there's still room: palms by the water, pines on Big Pine, hammock everywhere else
  const { city, rng } = C, dens = city.ultra ? 1 : (city.q.palms || 0.45) > 0.6 ? 0.7 : 0.45, used = [];
  for (const K of KEYS) {
    const n = Math.round((K.x1 - K.x0) * (K.z1 - K.z0) / 165 * dens * (K.id === 'bigpine' ? 1.5 : K.id === 'bahia' ? 0.6 : 1));
    for (let i = 0; i < n; i++) {
      const x = rng.range(K.bx0 + 8, K.bx1 - 8), z = rng.range(K.bz0 + 8, K.bz1 - 8), k = rng.next(), a = rng.next(), s = K.sd(x, z); if (s < BEACH + 3 || C.blocked(x, z, 4.4) || city.topAt(x, z, 2.5) > 0.4 || used.some((u) => (u[0] - x) ** 2 + (u[1] - z) ** 2 < 14)) continue; used.push([x, z]);
      if (K.id === 'bigpine' ? k < 0.7 : k < 0.06 && K.id !== 'keywest') { KT.pine(city, x, z, 9 + a * 7, i); if (a < 0.4) N.bush(city.D(x, z), x + 1.4, z + 0.6, 0.7 + a, i); }
      else if (k < 0.46) city.palmAt(x, z, 6.5 + a * 6); else if (k < 0.74) { const h = 5 + a * 4; if (i % 11 === 0) { const S = new Site(city, x, z, 0); S.tree(0, 0, h, 0xd8472e); S.end(); } else city.treeAt(x, z, h); } else if (k < 0.9) N.bush(city.D(x, z), x, z, 0.9 + a * 1.1, i, a < 0.3 ? 0xff5fa2 : 0); else KT.grassClump(city.D(x, z), x, z, 1.3, i, 0x7f9a4a);
    }
  }
}

// a big green overhead sign across the road (NS roads only), facing the traffic coming from the north
function sign(city, x, z, yaw, w, l1, l2) {
  const b = city.B(x, z);
  b.push(new THREE.Matrix4().makeTranslation(x, 0, z).multiply(new THREE.Matrix4().makeRotationY(yaw)));
  for (const s of [-1, 1]) b.box(s * (w / 2 + 1.5), 0, 0, 0.5, 8.4, 0.5, 0x8a8f96, F.METAL);
  b.box(0, 7.6, 0, w + 3, 0.4, 0.4, 0x8a8f96, F.METAL);
  b.box(0, 5.6, 0.25, w, 3.4, 0.2, 0x0f6b3a);
  text(b, l1, 0, 7.0, 0.36, textPx(l1, w - 1.5, 1.1), 0xffffff, 255);
  text(b, l2, 0, 6.0, 0.36, textPx(l2, w - 1.5, 0.8), 0xffffff, 255);
  b.pop();
  for (const s of [-1, 1]) city.collider(x + s * (w / 2 + 1.5) - 0.3, z - 0.3, x + s * (w / 2 + 1.5) + 0.3, z + 0.3, 8.4, 'pole');
}

// a shop shell, built in local coordinates (door on local -z, yaw 0 = the door faces north, PI = south): walls with a
// door gap, a roof, shop windows, a counter at the back. Returns the builder (pushed: pop it) + a collider helper.
function shell(city, s, w, d, h, wall, roofCol, yaw = 0) {
  const b = city.B(s.x, s.z), x0 = -w / 2, x1 = w / 2, z0 = -d / 2, z1 = d / 2, t = 0.3, dw = 1.6;
  const W = (lx, lz) => (yaw ? [s.x - lx, s.z - lz] : [s.x + lx, s.z + lz]);
  const C = (lx0, lz0, lx1, lz1, hh, kind = 'wall') => { const [ax, az] = W(lx0, lz0), [bx, bz] = W(lx1, lz1); city.collider(Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz), hh, kind); };
  b.push(new THREE.Matrix4().makeTranslation(s.x, 0, s.z).multiply(new THREE.Matrix4().makeRotationY(yaw)));
  b.boxMM(x0, 0, z0, x1, 0.12, z1, 0xcfc6b4);
  b.boxMM(x0, 0, z1 - t, x1, h, z1, wall); b.boxMM(x0, 0, z0, x0 + t, h, z1, wall); b.boxMM(x1 - t, 0, z0, x1, h, z1, wall);
  b.boxMM(x0, 0, z0, -dw, h, z0 + t, wall); b.boxMM(dw, 0, z0, x1, h, z0 + t, wall); b.boxMM(-dw, 2.6, z0, dw, h, z0 + t, wall);
  b.boxMM(x0 - 0.8, h, z0 - 0.8, x1 + 0.8, h + 0.35, z1 + 0.8, roofCol, F.METAL);
  b.boxMM(x0 + 0.4, h - 0.12, z0 + 0.4, x1 - 0.4, h - 0.02, z1 - 0.4, 0xfff4dc, F.EMIT);        // the ceiling lights
  for (const sx of [-1, 1]) b.boxMM(sx > 0 ? dw + 1 : -dw - 4.2, 1.0, z0 - 0.03, sx > 0 ? dw + 4.2 : -dw - 1, 2.4, z0 + 0.02, 0xffe2a8, F.WIN);
  C(x0, z1 - t, x1, z1, h); C(x0, z0, x0 + t, z1, h); C(x1 - t, z0, x1, z1, h); C(x0, z0, -dw, z0 + t, h); C(dw, z0, x1, z0 + t, h);
  b.boxMM(-3.5, 0, z1 - 3.2, 3.5, 1.05, z1 - 2.4, 0x6b4a32); C(-3.5, z1 - 3.2, 3.5, z1 - 2.4, 1.05);
  return { b, x0, x1, z0, z1, C };
}
function tackle(city, s) {
  const { b, x0, x1, z0, C } = shell(city, s, 24, 18, 5, 0x3f8f8c, 0xd8dde2, 0);
  b.boxMM(-9, 5.4, z0 - 0.2, 9, 7.4, z0 + 0.1, 0xf6efe0);
  text(b, 'REEL DEAL', 0, 6.55, z0 - 0.24, textPx('REEL DEAL', 16, 0.8), 0x1d5f8a, 255);
  text(b, 'TACKLE & MARINE', 0, 5.75, z0 - 0.24, textPx('TACKLE & MARINE', 16, 0.45), 0x1d5f8a, 255);
  // a big leaping marlin on the roof
  { const y = 8.6, x = 0, z = 0, B = 0x1f4f9a;
    b.hexa([[x - 3.2, y - 0.7, z - 0.25], [x + 2.4, y - 0.4, z - 0.25], [x + 2.4, y - 0.4, z + 0.25], [x - 3.2, y - 0.7, z + 0.25], [x - 3.2, y + 0.4, z - 0.25], [x + 2.4, y + 0.6, z - 0.25], [x + 2.4, y + 0.6, z + 0.25], [x - 3.2, y + 0.4, z + 0.25]], B);
    b.hexa([[x + 2.4, y - 0.4, z - 0.2], [x + 5.2, y + 0.05, z - 0.04], [x + 5.2, y + 0.05, z + 0.04], [x + 2.4, y - 0.4, z + 0.2], [x + 2.4, y + 0.6, z - 0.2], [x + 5.2, y + 0.15, z - 0.04], [x + 5.2, y + 0.15, z + 0.04], [x + 2.4, y + 0.6, z + 0.2]], B);
    b.hexa([[x - 3.2, y - 0.3, z - 0.1], [x - 5, y - 1.5, z - 0.05], [x - 5, y - 1.5, z + 0.05], [x - 3.2, y - 0.3, z + 0.1], [x - 3.2, y + 0.1, z - 0.1], [x - 5, y + 1.4, z - 0.05], [x - 5, y + 1.4, z + 0.05], [x - 3.2, y + 0.1, z + 0.1]], B);
    b.hexa([[x - 1.5, y + 0.45, z - 0.05], [x + 1.2, y + 0.55, z - 0.05], [x + 1.2, y + 0.55, z + 0.05], [x - 1.5, y + 0.45, z + 0.05], [x - 1.2, y + 1.9, z - 0.05], [x - 0.6, y + 1.9, z - 0.05], [x - 0.6, y + 1.9, z + 0.05], [x - 1.2, y + 1.9, z + 0.05]], B);
    b.box(x, 5.35, z, 0.3, y - 5.9, 0.3, 0x8a8f96, F.METAL); }
  // rods in a rack out front, an ice chest, lobster traps stacked by the wall; rods + reels on the walls inside
  for (let k = 0; k < 6; k++) b.cyl(x0 + 2 + k * 0.35, 0.2, z0 - 1.2, 0.025, 2.8, 4, 0x222222, F.METAL);
  b.boxMM(x0 + 1.5, 0, z0 - 1.5, x0 + 4, 0.6, z0 - 1.0, 0x6b4a32);
  b.boxMM(x1 - 4.5, 0, z0 - 2.2, x1 - 1.5, 1.1, z0 - 0.6, 0xffffff); text(b, 'ICE', x1 - 3, 0.7, z0 - 2.24, 0.08, 0x1d5f8a, 255);
  for (let k = 0; k < 5; k++) b.boxMM(x1 + 0.4, k * 0.5, z0 + 2 + (k % 2) * 0.3, x1 + 1.6, k * 0.5 + 0.48, z0 + 3.0 + (k % 2) * 0.3, 0xc9a34a);
  for (let k = 0; k < 14; k++) b.cyl(x0 + 0.6, 0.3, z0 + 2 + k * 0.5, 0.02, 3.2, 4, k % 3 ? 0x222222 : 0x1d5f8a, F.METAL);
  C(x1 - 4.5, z0 - 2.2, x1 - 1.5, z0 - 0.6, 1.1);
  b.pop();
}
function dive(city, s) {
  const { b, x0, x1, z0, C } = shell(city, s, 24, 18, 5.5, 0xf2e6c8, 0x8a3a2a, Math.PI);
  b.boxMM(-9, 5.9, z0 - 0.2, 9, 7.9, z0 + 0.1, 0x14233a);
  text(b, 'DOUBLOON', 0, 7.05, z0 - 0.24, textPx('DOUBLOON', 16, 0.8), 0xf2c230, 255);
  text(b, 'DIVE & SALVAGE', 0, 6.25, z0 - 0.24, textPx('DIVE & SALVAGE', 16, 0.45), 0xf2c230, 255);
  // the diver-down flag on a pole: red with a white diagonal stripe
  { const fx = x1 + 2, fz = z0 - 2; b.box(fx, 0, fz, 0.12, 7, 0.12, 0xc8ccd2, F.METAL);
    b.boxMM(fx + 0.06, 5.2, fz - 0.03, fx + 2.4, 6.8, fz + 0.03, 0xd62828);
    b.hexa([[fx + 0.06, 6.55, fz - 0.05], [fx + 0.3, 6.8, fz - 0.05], [fx + 0.3, 6.8, fz + 0.05], [fx + 0.06, 6.55, fz + 0.05], [fx + 2.4, 5.45, fz - 0.05], [fx + 2.15, 5.2, fz - 0.05], [fx + 2.15, 5.2, fz + 0.05], [fx + 2.4, 5.45, fz + 0.05]], 0xffffff);
    C(fx - 0.1, fz - 0.1, fx + 0.1, fz + 0.1, 7, 'pole'); }
  // an old bronze cannon on blocks + a barnacled anchor by the door
  { const cx = x0 + 3.5, cz = z0 - 2.2; b.boxMM(cx - 1.2, 0, cz - 0.4, cx - 0.6, 0.45, cz + 0.4, 0x6b4a32); b.boxMM(cx + 0.6, 0, cz - 0.4, cx + 1.2, 0.45, cz + 0.4, 0x6b4a32);
    b.cyl(cx - 1.6, 0.75, cz, 0.32, 3.4, 10, 0x5d4a2a, F.METAL, 'x', 0.2); C(cx - 1.7, cz - 0.4, cx + 1.8, cz + 0.4, 1); }
  { const ax = 4, az = z0 - 1.6; b.box(ax, 0, az, 0.2, 2.6, 0.2, 0x4a4038, F.METAL); b.box(ax, 2.5, az, 1.0, 0.18, 0.18, 0x4a4038, F.METAL); b.box(ax, 0.1, az, 1.8, 0.2, 0.2, 0x4a4038, F.METAL); for (const s2 of [-1, 1]) b.box(ax + s2 * 0.9, 0.1, az, 0.2, 0.6, 0.2, 0x4a4038, F.METAL); }
  // tanks lined up against the wall, a glass case of coins on the counter
  for (let k = 0; k < 8; k++) b.cyl(x0 + 1 + k * 0.45, 0, z0 + 1.2, 0.17, 1.6, 8, [0xf2c230, 0xd8dde2][k % 2], F.METAL);
  b.boxMM(-1.5, 1.05, 9 - 3.1, 1.5, 1.12, 9 - 2.5, 0xf2c230, F.METAL);
  b.pop();
}
function lous(city) {
  const s = LOUS, b = city.B(s.x, s.z), x0 = s.x - s.w / 2, x1 = s.x + s.w / 2, z0 = s.z - s.d / 2, z1 = s.z + s.d / 2, h = 4.2;
  b.boxMM(x0, 0, z0, x1, h, z1, 0xd9c7a0); b.boxMM(x0 - 0.6, h, z0 - 0.6, x1 + 0.6, h + 0.3, z1 + 0.6, 0x8a8f96, F.METAL);
  b.boxMM(s.x - 5, 3.0, z0 - 0.12, s.x + 5, 4.0, z0 + 0.02, 0xf6efe0);
  text(b, "LOU'S BAIT & ICE", s.x, 3.3, z0 - 0.14, textPx("LOU'S BAIT & ICE", 9.4, 0.5), 0xb3261e, 255);
  b.boxMM(s.x - 0.8, 0, z0 - 0.06, s.x + 0.8, 2.2, z0, 0x5a3a22);
  for (const sx of [-4, 3]) b.boxMM(s.x + sx, 1.0, z0 - 0.05, s.x + sx + 1.6, 2.2, z0, 0xffe2a8, F.WIN);
  b.boxMM(x1 - 3, 0, z0 - 1.6, x1 - 0.6, 1.1, z0 - 0.3, 0xffffff);
  city.collider(x0, z0, x1, z1, h, 'wall');
}

