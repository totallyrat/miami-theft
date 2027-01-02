// How busy the city is. Every road belongs to a zone with its own traffic and its own people (the highways and downtown
// are full, the road to your airfield, bunker or harbor is empty), every kind of zone has its own day (rush hour, a long
// evening at the beach), and the weather joins in: rain sends people inside, a thunderstorm also keeps cars at home.
// npc.js, fartraffic.js and streetlife.js ask here.
import { G, clamp } from './game.js';
import { U } from './render.js';
import { district } from './map.js';

// how much there is at each hour, 0 to 23 o'clock
const DAY = {
  // cars
  work: [0.1, 0.07, 0.06, 0.06, 0.08, 0.2, 0.5, 0.92, 1, 0.8, 0.64, 0.64, 0.72, 0.7, 0.65, 0.75, 0.96, 1, 0.95, 0.74, 0.54, 0.4, 0.28, 0.17],
  road: [0.16, 0.12, 0.1, 0.1, 0.14, 0.3, 0.68, 1, 1, 0.84, 0.7, 0.7, 0.72, 0.72, 0.76, 0.9, 1, 1, 0.95, 0.78, 0.6, 0.45, 0.33, 0.24],
  party: [0.58, 0.42, 0.26, 0.13, 0.08, 0.08, 0.16, 0.32, 0.42, 0.5, 0.55, 0.6, 0.65, 0.65, 0.65, 0.68, 0.76, 0.86, 0.9, 0.95, 1, 1, 0.92, 0.76],
  home: [0.08, 0.05, 0.04, 0.04, 0.06, 0.2, 0.5, 0.88, 0.82, 0.5, 0.42, 0.42, 0.5, 0.48, 0.5, 0.66, 0.88, 1, 0.9, 0.68, 0.48, 0.34, 0.22, 0.13],
  // people
  pwork: [0.07, 0.04, 0.03, 0.03, 0.05, 0.12, 0.36, 0.78, 1, 0.74, 0.68, 0.8, 1, 1, 0.78, 0.74, 0.86, 1, 0.9, 0.68, 0.48, 0.34, 0.21, 0.12],
  pparty: [0.6, 0.42, 0.22, 0.09, 0.05, 0.05, 0.1, 0.2, 0.34, 0.48, 0.6, 0.7, 0.76, 0.76, 0.74, 0.76, 0.8, 0.86, 0.9, 0.95, 1, 1, 0.94, 0.82],
  phome: [0.05, 0.03, 0.02, 0.02, 0.04, 0.12, 0.35, 0.62, 0.62, 0.5, 0.5, 0.55, 0.6, 0.55, 0.55, 0.7, 0.86, 1, 0.88, 0.66, 0.46, 0.28, 0.17, 0.09],
  sand: [0.02, 0.01, 0, 0, 0.02, 0.1, 0.24, 0.34, 0.5, 0.7, 0.86, 0.95, 1, 1, 1, 0.95, 0.85, 0.7, 0.5, 0.24, 0.11, 0.07, 0.05, 0.03],
};
export const clock = (k, h = G.R.hour) => { const d = DAY[k]; h = ((h % 24) + 24) % 24; const i = Math.floor(h), t = h - i; return d[i] + (d[(i + 1) % 24] - d[i]) * t; };
const ramp = (v, K) => { let i = 0; while (i < K.length - 2 && v > K[i + 1][0]) i++; const a = K[i], b = K[i + 1]; return a[1] + (b[1] - a[1]) * clamp((v - a[0]) / (b[0] - a[0]), 0, 1); };
// people stay in when it rains, more of them the harder it comes down. Drivers don't care, until it's a thunderstorm
export const wetPeople = () => ramp(U.uRain.value || 0, [[0, 1], [0.28, 0.62], [0.68, 0.3], [1, 0.08]]) * (G.weather && G.weather.type === 'fog' ? 0.75 : 1);
export const wetCars = () => ramp(U.uRain.value || 0, [[0.74, 1], [0.95, 0.5]]);
export const wetSand = () => clamp(1 - (U.uRain.value || 0) * 5, 0, 1) * (1 - 0.45 * clamp(((U.uCloud.value || 0) - 0.5) * 2, 0, 1));

// [cars, people, parked cars, kind of day for the cars, for the people]
const ZONE = {
  downtown: [1, 1, 1, 'work', 'pwork'], brickell: [0.9, 0.85, 1, 'work', 'pwork'], midtown: [0.7, 0.45, 0.9, 'work', 'pwork'], wynwood: [0.65, 0.55, 0.9, 'party', 'pparty'], havana: [0.55, 0.5, 1, 'home', 'phome'],
  industrial: [0.4, 0.12, 0.5, 'work', 'pwork'], grove: [0.35, 0.3, 0.9, 'home', 'phome'], beach: [0.8, 0.85, 1, 'party', 'pparty'], fuera: [0.35, 0.35, 0.8, 'home', 'phome'], port: [0.3, 0.08, 0.3, 'work', 'pwork'],
  star: [0.07, 0.08, 0.3, 'home', 'phome'], island: [0.12, 0.1, 0.5, 'home', 'phome'], airport: [0.9, 0.25, 0.3, 'road', 'pwork'], southdade: [0.3, 0, 0, 'home', 'phome'], glades: [0.25, 0, 0, 'road', 'phome'], cutler: [0, 0, 0, 'home', 'phome'], cayo: [0, 0, 0, 'home', 'phome'], keys: [0.12, 0.1, 0.4, 'home', 'phome'], aurelia: [1, 1, 0, 'home', 'phome'],
};
const NAMED = [ // (roads that are busier or quieter than what's around them; null: as the zone has it)
  [/^Overseas Highway/, 2.4, 0, 0, 'road'], [/^(Dixie Highway|Tamiami Trail)/, 3.9, 0, 0, 'road'], [/^I-95/, 1.9, null, 0, 'road'], [/^(Brickell Avenue|Biscayne Boulevard)/, 1.35, null, 0.5], [/^(Julia Tuttle|MacArthur)/, 1.6, 0, 0, 'road'],
  [/^Venetian/, 0.4, 0, 0], [/^Collins/, 1.1, null, 0.8], [/^Calle Ocho/, 1.05, 0.8, 1, 'party', 'pparty'], [/^Port Boulevard/, 0.45, 0, 0], [/^(Dock Road|Container Row)/, 0.12, 0.04, 0.1], [/^West Gate/, 0.1, 0, 0], [/^(Airport Expressway|Le Jeune)/, 1.3, 0.1, 0, 'road'],
];
export function zoneOf(e) {
  const m = G.map, r = e.road, A = m.nodes[e.a], B = m.nodes[e.b], mx = (A.x + B.x) / 2, mz = (A.z + B.z) / 2, d = r.aur ? 'aurelia' : district(mx, mz), Z = ZONE[d] || (r.town ? [0.4, 0.6, 1, 'party', 'pparty'] : ZONE.keys);
  const z = { car: Z[0], ped: Z[1], park: Z[2], cd: Z[3], pd: Z[4], d };
  if (r.ferry || r.landing || r.service || r.country) { z.car = z.ped = z.park = 0; return z; } // nobody else has any business at your hideouts
  if (r.aur) return z;
  const N = NAMED.find((n) => n[0].test(r.name || '')); if (N) { z.car = N[1]; if (N[2] !== null && N[2] !== undefined) z.ped = N[2]; if (N[3] !== undefined) z.park = N[3]; if (N[4]) z.cd = N[4]; if (N[5]) z.pd = N[5]; }
  else if (r.highway) { z.car = 3; z.ped = z.park = 0; z.cd = 'road'; } else if (e.w >= 18 && z.car > 0.2) z.car = Math.max(0.85, z.car * 1.25);
  // people only where there is a sidewalk all the way
  if (z.ped > 0) for (const t of [A.size + 3, e.len / 2, e.len - B.size - 3]) { const x = A.x + e.dx * t, zz = A.z + e.dz * t; if (!(m.onLandRect(x, zz) || m.keysTown(x, zz))) { z.ped = z.park = 0; break; } }
  return z;
}
export const zone = (e) => e.z || (e.z = zoneOf(e));
export const carsNow = (e) => zone(e).car * Math.max(0.1, clock(e.z.cd)) * wetCars();
export const pedsNow = (e) => zone(e).ped * Math.max(0.055, clock(e.z.pd)) * wetPeople();

// the sand between the grass and the water, as something people can be on
export const BEACH = { beach: true, z0: -885, z1: 885, x0: 1030, x1: 1118 };
const CACHE = {}, TOP = { car: 5000, ped: 780, park: 1350 };
// what's within r of here: where somebody can appear, each with how likely it is, and how busy that makes the place
// (1: as full as it gets, downtown at rush hour)
export function around(px, pz, r, kind) {
  const N = CACHE[kind]; if (N && N.r === r && G.t - N.t < 1.5 && Math.hypot(N.x - px, N.z - pz) < 20) return N;
  const m = G.map, isle = m.nearAurelia(px, pz, 30), l = []; let sum = 0;
  for (const e of isle ? m.aurEdges : m.edges) {
    if (e.road.aur && !isle) continue; const A = m.nodes[e.a], ax = px - A.x, az = pz - A.z, u = ax * e.dx + az * e.dz, h = ax * -e.dz + az * e.dx; if (Math.abs(h) > r) continue;
    const q = Math.sqrt(r * r - h * h), lo = Math.max(0, u - q), hi = Math.min(e.len, u + q); if (hi - lo < 4) continue;
    const w = (hi - lo) * (kind === 'car' ? e.lanes * carsNow(e) : kind === 'ped' ? pedsNow(e) : zone(e).park); if (w > 0) { sum += w; l.push({ e, lo, hi, w }); }
  }
  if (kind === 'ped' && !isle && px > BEACH.x0 - r && Math.abs(pz) < 885 + r) { const q = Math.sqrt(Math.max(0, r * r - Math.max(0, BEACH.x0 - px) ** 2)), lo = Math.max(BEACH.z0, pz - q), hi = Math.min(BEACH.z1, pz + q), w = (hi - lo) * 1.9 * clock('sand') * wetSand(); if (hi > lo && w > 0) { sum += w; l.push({ e: BEACH, lo, hi, w }); } }
  return CACHE[kind] = { l, sum, r, t: G.t, x: px, z: pz, full: Math.min(1, sum / (TOP[kind] * (r / (kind === 'ped' ? 120 : 250)) ** 2)) };
}
export function choose(N) { let r = Math.random() * N.sum; for (const a of N.l) if ((r -= a.w) <= 0) return a; return N.l[N.l.length - 1]; }

// ------------------------------------------------------------ crossing the street
// A junction has up to four arms (0: towards +z, 1: -x, 2: -z, 3: +x) and four corners between them (arm i lies between
// corner i and i + 1). People walk round the corners and only cross an arm on its crosswalk.
const CX = [1, -1, -1, 1], CZ = [1, 1, -1, -1];
export const armOf = (dx, dz) => (Math.abs(dz) > Math.abs(dx) ? (dz > 0 ? 0 : 2) : dx < 0 ? 1 : 3);
export function junction(n) {
  if (n.x4) return n.x4; const m = G.map, X = n.x4 = { arm: [null, null, null, null], ns: 0, ew: 0 };
  for (const id of n.edges) { const e = m.edges[id]; if (e.road.ferry || e.road.landing) continue; const f = e.a === n.id ? 1 : -1, k = armOf(e.dx * f, e.dz * f); X.arm[k] = e; if (k & 1) X.ew = Math.max(X.ew, e.w); else X.ns = Math.max(X.ns, e.w); }
  X.cross = X.arm.filter(Boolean).length > 2; X.at = (n.size || 8) + 2.1; return X;
}
export const cornerOf = (x, z) => (z > 0 ? (x > 0 ? 0 : 1) : x > 0 ? 3 : 2);
// where the crosswalk over this arm meets that corner. j: a bit to the side, out: a bit back from the kerb
export function kerbAt(n, arm, corner, j = 0, out = 0) { const X = junction(n), w = X.arm[arm].w / 2 + 0.75 + out, d = X.at + j; return arm & 1 ? [n.x + (arm === 3 ? d : -d), n.z + CZ[corner] * w] : [n.x + CX[corner] * w, n.z + (arm === 0 ? d : -d)]; }
export function cornerAt(n, corner, off = 1.7) { const X = junction(n); return [n.x + CX[corner] * (X.ns / 2 + off), n.z + CZ[corner] * (X.ew / 2 + off)]; }
// from this corner to one of the other roads: which way round, over which crosswalks
export function route(n, corner, own, j, lane) {
  const X = junction(n), O = []; let sum = 0;
  for (let k = 0; k < 4; k++) {
    const e = X.arm[k]; if (!e || k === own) continue; const p = pedsNow(e) + (zone(e).ped > 0 ? 0.01 : 0); if (!(p > 0)) continue;
    for (const q of [k, (k + 1) & 3]) for (const dir of [1, -1]) {
      const steps = dir > 0 ? (q - corner) & 3 : (corner - q) & 3; if (steps > 2 || !steps && dir < 0) continue; let cross = 0; for (let s = 0, c = corner; s < steps; s++) { if (X.arm[dir > 0 ? c : (c + 3) & 3]) cross++; c = (c + dir) & 3; }
      const w = p * [1, 0.9, 0.1][cross] * (k === ((own + 2) & 3) ? 1.6 : 1); sum += w; O.push({ k, q, dir, steps, w });
    }
  }
  if (!O.length) return null; let r = Math.random() * sum, o = O[0]; for (const a of O) if ((r -= a.w) <= 0) { o = a; break; }
  const W = []; let c = corner;
  for (let s = 0; s < o.steps; s++) {
    const arm = o.dir > 0 ? c : (c + 3) & 3, d = (c + o.dir) & 3, e = X.arm[arm];
    if (e && X.cross) { const a = kerbAt(n, arm, c, j, Math.max(0, lane)), b = kerbAt(n, arm, d, j, 0.3); W.push({ x: a[0], z: a[1], over: e, to: b, arm }, { x: b[0], z: b[1] }); }
    else { const a = cornerAt(n, c), b = cornerAt(n, d); W.push({ x: a[0], z: a[1] }, { x: b[0], z: b[1] }); }
    c = d;
  }
  const e = X.arm[o.k], fwd = e.a === n.id, dx = fwd ? e.dx : -e.dx, dz = fwd ? e.dz : -e.dz; return { W, e, fwd, side: CX[o.q] * -dz + CZ[o.q] * dx > 0 ? 1 : -1, t: Math.min(X.at, e.len * 0.45) };
}
