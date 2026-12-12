// The Keys (map.js KEYS): sand-rimmed islands with seawalls, the Overseas Highway's asphalt and lights, little towns
// of pastel conch houses with tin roofs, mangroves on the bay side, palms and slash pines, the marinas, Reel Deal
// Tackle in Islamorada, Doubloon Dive & Salvage in Key West, Lou's Bait & Ice in Marathon, and the airfields.
// Built into the city's chunk builders like the outskirts (culled + rendered with the rest of the map).
import * as THREE from './three.js';
import { Rng } from './game.js';
import { F } from './models.js';
import { KEYS, KEYS_DOCKS, KEYS_SHOPS, AIRFIELDS } from './map.js';
import { text, textPx } from './archi.js';

const GRASS = [0x6f9a4e, 0x739d50, 0x6a964b, 0x78a055], SAND = 0xeedcaa, ASPH = 0x3a3d42, ROCK = 0xbdb39a;
const PASTEL = [0xf6c6c6, 0xbfe3d8, 0xfbe3a8, 0xc9d8f2, 0xf3d2e8, 0xd9efc0, 0xffffff, 0xf7d9b5, 0xa9dbe6];
const ROOF = [0xdfe3e6, 0xc9ced3, 0xb8bec5], TRIM = 0xffffff, WOOD = 0x9a7550, PLANK = 0xb59068;
const inR = (r, x, z, m = 0) => x > r.x0 - m && x < r.x1 + m && z > r.z0 - m && z < r.z1 + m;
// Lou's Bait & Ice (Marathon): a fence works out of its back room (fences.js)
export const LOUS = { x: -1420, z: 3468, w: 16, d: 12, door: [-1420, 3461.4] };

export function buildKeys(city) {
  const m = city.map, rng = new Rng(88123);
  const dens = city.ultra ? 1 : (city.q.palms || 0.45) > 0.6 ? 0.75 : 0.55;
  const roads = m.roadRects.filter((r) => r.road.keys);
  const nearRoad = (x, z, pad) => roads.some((r) => inR(r, x, z, pad));
  const fields = AIRFIELDS.filter((A) => A.z > 2200).map((A) => ({ x0: A.x0 - 25, x1: A.x1 + 25, z0: Math.min(A.z - A.w / 2, A.apron.z0) - 8, z1: Math.max(A.z + A.w / 2, A.apron.z1) + 8 }));
  const shops = Object.values(KEYS_SHOPS).map((s) => ({ x0: s.x - 22, x1: s.x + 22, z0: s.z - 16, z1: s.z + 16 })).concat([{ x0: LOUS.x - 16, x1: LOUS.x + 16, z0: LOUS.z - 12, z1: LOUS.z + 14 }]);
  const inSite = (x, z, pad) => fields.some((r) => inR(r, x, z, pad)) || shops.some((r) => inR(r, x, z, pad)) || KEYS_DOCKS.some((r) => inR(r, x, z, pad + 6));
  const blocked = (x, z, pad) => nearRoad(x, z, pad) || inSite(x, z, pad);

  // ---- the islands: grass patchwork, a sand rim, coral-rock seawalls
  for (const K of KEYS) {
    for (let x = K.x0; x < K.x1; x += 100) for (let z = K.z0; z < K.z1; z += 100) {
      const col = GRASS[(Math.abs(Math.floor(x / 100) * 7 + Math.floor(z / 100) * 13)) % GRASS.length];
      city.groundRect(x, z, Math.min(K.x1, x + 100), Math.min(K.z1, z + 100), 0, col);
    }
    const S = K.id === 'bahia' ? 26 : 7;
    city.groundRect(K.x0, K.z0, K.x1, K.z0 + S, 0.02, SAND); city.groundRect(K.x0, K.z1 - S, K.x1, K.z1, 0.02, SAND);
    city.groundRect(K.x0, K.z0 + S, K.x0 + S, K.z1 - S, 0.02, SAND); city.groundRect(K.x1 - S, K.z0 + S, K.x1, K.z1 - S, 0.02, SAND);
    city.seawall(K.x0, K.z0, K.x1, K.z0, 0, -1); city.seawall(K.x1, K.z0, K.x1, K.z1, 1, 0);
    city.seawall(K.x0, K.z1, K.x1, K.z1, 0, 1); city.seawall(K.x0, K.z0, K.x0, K.z1, -1, 0);
    // coral rocks along the rim, mangroves on the bay side (north + west edges)
    for (let k = 0; k < (K.x1 - K.x0 + K.z1 - K.z0) / 14 * dens; k++) {
      const side = rng.int(0, 3), t = rng.next();
      const x = side < 2 ? K.x0 + (K.x1 - K.x0) * t : side === 2 ? K.x0 + 3 : K.x1 - 3, z = side === 0 ? K.z0 + 3 : side === 1 ? K.z1 - 3 : K.z0 + (K.z1 - K.z0) * t;
      if (blocked(x, z, 6)) continue;
      const d = city.D(x, z);
      if ((side === 0 || side === 2) && K.id !== 'bahia') { // mangroves
        for (let q = 0; q < 3; q++) d.box(x + rng.range(-3, 3), 0, z + rng.range(-3, 3), rng.range(2.5, 4.5), rng.range(1.6, 3.2), rng.range(2.5, 4.5), [0x2f5a2a, 0x355f2c, 0x2a4f26][q]);
      } else d.box(x, -0.2, z, rng.range(1, 2.4), rng.range(0.5, 1.1), rng.range(1, 2.4), ROCK);
    }
  }

  // ---- roads: asphalt, a double yellow down the highway, white edge lines; street lights on land
  for (const r of roads) {
    const R = r.road, ns = R.dir === 'NS', hw = R.w >= 14;
    city.groundRect(r.x0, r.z0, r.x1, r.z1, 0.012, ASPH);
    const len = ns ? r.z1 - r.z0 : r.x1 - r.x0, a = R.at;
    const strip = (o0, o1, t0, t1, col) => (ns ? city.groundRect(a + o0, t0, a + o1, t1, 0.02, col) : city.groundRect(t0, a + o0, t1, a + o1, 0.02, col));
    const lo = ns ? r.z0 : r.x0, hi = lo + len;
    if (hw) { strip(-0.32, -0.12, lo + 4, hi - 4, 0xf2c230); strip(0.12, 0.32, lo + 4, hi - 4, 0xf2c230); for (const s of [-1, 1]) strip(s * (R.w / 2 - 0.9) - 0.1, s * (R.w / 2 - 0.9) + 0.1, lo + 4, hi - 4, 0xf0f0ea); }
    else for (let t = lo + 6; t < hi - 6; t += 9) strip(-0.1, 0.1, t, t + 4.5, 0xf0f0ea);
    if (!hw) continue;
    for (let t = lo + 30, i = 0; t < hi - 20; t += 85, i++) {
      const side = i % 2 ? 1 : -1, off = side * (R.w / 2 + 2.6), px = ns ? a + off : t, pz = ns ? t : a + off;
      if (!m.onKey(px, pz, -2) || inSite(px, pz, 1)) continue;
      const b = city.D(px, pz), ax = ns ? -side * 2 : 0, az = ns ? 0 : -side * 2;
      b.box(px, 0, pz, 0.22, 8.5, 0.22, 0x8a8f96, F.METAL);
      b.box(px + ax / 2, 8.3, pz + az / 2, ns ? 2.2 : 0.18, 0.18, ns ? 0.18 : 2.2, 0x8a8f96, F.METAL);
      b.box(px + ax, 8.05, pz + az, 0.8, 0.22, 0.8, 0xfff2cc, F.EMIT, { bottom: true });
      city.collider(px - 0.2, pz - 0.2, px + 0.2, pz + 0.2, 8.5, 'pole');
    }
  }
  // the big green sign at the bridge onto Key Largo, and MILE 0 at the far end in Key West
  sign(city, -490, 2232, Math.PI, 14, 'OVERSEAS HIGHWAY', '↓ THE KEYS · KEY WEST');
  { const x = -2836, z = 4321, b = city.D(x, z); b.box(x, 0, z, 0.15, 2.6, 0.15, 0x8a8f96, F.METAL); b.box(x, 1.9, z + 0.1, 1.1, 1.2, 0.06, 0x0f6b3a); text(b, 'MILE', x, 2.15, z + 0.14, 0.11, 0xffffff, 255); text(b, '0', x, 1.98, z + 0.14, 0.2, 0xffffff, 255); city.collider(x - 0.1, z - 0.1, x + 0.1, z + 0.1, 2.6, 'pole'); }
  // the southernmost-point buoy (Key West's south-west corner, by the water)
  { const x = -2838, z = 4500, b = city.B(x, z); const cols = [0x1a1a1a, 0xd62828, 0xf2c230, 0xd62828, 0x1a1a1a]; for (let k = 0; k < 5; k++) b.cyl(x, k * 0.7, z, 1.5 - k * 0.12, 0.7, 14, cols[k], 255, 'y', 1.5 - (k + 1) * 0.12); city.collider(x - 1.4, z - 1.4, x + 1.4, z + 1.4, 3.5, 'wall'); }

  // ---- docks: plank decks on pilings (they count as land in map.onLand, so you walk on them)
  for (const r of KEYS_DOCKS) {
    city.groundRect(r.x0, r.z0, r.x1, r.z1, 0.25, PLANK);
    const b = city.B((r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2), ns = r.z1 - r.z0 > r.x1 - r.x0;
    b.boxMM(r.x0, -0.3, r.z0, r.x1, 0.24, r.z1, 0x7d5f40);
    for (let t = 0; t <= (ns ? r.z1 - r.z0 : r.x1 - r.x0); t += 6) for (const s of [0, 1]) {
      const x = ns ? (s ? r.x1 : r.x0) : r.x0 + t, z = ns ? r.z0 + t : (s ? r.z1 : r.z0);
      b.cyl(x, -3, z, 0.2, 4.2, 6, 0x5e4630); city.collider(x - 0.22, z - 0.22, x + 0.22, z + 0.22, 1.2, 'pole');
    }
  }

  // ---- towns: conch houses in rows facing the street, a palm or two each
  const house = (x, z, w, d, face) => {
    const h = rng.chance(0.3) ? 6.4 : 3.6, col = PASTEL[rng.int(0, PASTEL.length - 1)], roof = ROOF[rng.int(0, 2)], b = city.B(x, z);
    const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2;
    b.boxMM(x0, 0, z0, x1, 0.5, z1, 0xd8d2c4);                         // the raised footing (hurricane country)
    b.boxMM(x0 + 0.2, 0.5, z0 + 0.2, x1 - 0.2, h, z1 - 0.2, col);
    // a hipped tin roof with an overhang
    const o = 0.7, rz = (z0 + z1) / 2, ins = Math.min(w, d) / 2;
    b.hexa([[x0 - o, h, z0 - o], [x1 + o, h, z0 - o], [x1 + o, h, z1 + o], [x0 - o, h, z1 + o], [x0 + ins, h + 2.2, rz], [x1 - ins, h + 2.2, rz], [x1 - ins, h + 2.2, rz], [x0 + ins, h + 2.2, rz]], roof, F.METAL);
    // the front: a porch with white posts and rail, shuttered windows (lit at night), a door
    const [fx, fz] = face, porch = 2.2;
    const fpx = fx ? (fx > 0 ? x1 : x0) : x, fpz = fz ? (fz > 0 ? z1 : z0) : z, along = fx ? d : w;
    const P = (u, v) => [fpx + (fx ? fx * v : u), fpz + (fz ? fz * v : u)];
    const pa = P(-along / 2 + 0.3, 0), pb = P(along / 2 - 0.3, porch);
    b.boxMM(Math.min(pa[0], pb[0]), 0, Math.min(pa[1], pb[1]), Math.max(pa[0], pb[0]), 0.55, Math.max(pa[1], pb[1]), 0xe9e4d8);
    for (let u = -along / 2 + 0.5; u <= along / 2 - 0.4; u += (along - 0.9) / 3) { const [px, pz] = P(u, porch - 0.15); b.box(px, 0.55, pz, 0.16, 2.6, 0.16, TRIM); }
    { const q0 = P(-along / 2 + 0.3, porch - 0.25), q1 = P(along / 2 - 0.3, porch - 0.05); b.boxMM(Math.min(q0[0], q1[0]), 3.1, Math.min(q0[1], q1[1]), Math.max(q0[0], q1[0]), 3.3, Math.max(q0[1], q1[1]), TRIM); b.boxMM(Math.min(q0[0], q1[0]), 1.4, Math.min(q0[1], q1[1]), Math.max(q0[0], q1[0]), 1.5, Math.max(q0[1], q1[1]), TRIM); }
    for (const u of [-along / 4 - 0.4, along / 4 + 0.4]) for (const y of h > 5 ? [1.5, 4.3] : [1.5]) {
      const [wx, wz] = P(u, 0.03);
      b.box(wx, y, wz, fx ? 0.06 : 1.1, 1.3, fx ? 1.1 : 0.06, 0x2b3a46, F.WIN);
      for (const s of [-1, 1]) { const [sx, sz] = P(u + s * 0.85, 0.05); b.box(sx, y, sz, fx ? 0.05 : 0.5, 1.3, fx ? 0.5 : 0.05, rng.chance(0.5) ? 0x2f6f5e : 0x4a6fa5); }
    }
    { const [dx, dz] = P(0, 0.03); b.box(dx, 0.55, dz, fx ? 0.06 : 1.0, 2.1, fx ? 1.0 : 0.06, 0x6b4a32); }
    city.collider(x0, z0, x1, z1, h + 1.5, 'wall');
    if (rng.chance(0.55)) { const [px, pz] = P(rng.chance(0.5) ? -along / 2 - 2.5 : along / 2 + 2.5, 3.5); if (!nearRoad(px, pz, 2)) city.palmAt(px, pz, rng.range(6, 9.5)); }
  };
  const town = (r, n) => {
    let placed = 0;
    for (let tries = 0; tries < n * 6 && placed < n * dens + 2; tries++) {
      const w = rng.range(8, 12), d = rng.range(8, 11), x = rng.range(r.x0 + w / 2, r.x1 - w / 2), z = rng.range(r.z0 + d / 2, r.z1 - d / 2);
      const ext = { x0: x - w / 2 - 3, x1: x + w / 2 + 3, z0: z - d / 2 - 3, z1: z + d / 2 + 3 };
      if (blocked(x, z, Math.max(w, d) / 2 + 3) || !m.onKey(ext.x0, ext.z0, -6) || !m.onKey(ext.x1, ext.z1, -6) || r.taken.some((q) => !(ext.x1 < q.x0 || ext.x0 > q.x1 || ext.z1 < q.z0 || ext.z0 > q.z1))) continue;
      r.taken.push(ext); placed++;
      const nr = m.nearestRoad(x, z), dx = nr.x - x, dz = nr.z - z;
      house(x, z, w, d, Math.abs(dx) > Math.abs(dz) ? [Math.sign(dx), 0] : [0, Math.sign(dz) || 1]);
    }
  };
  const T = (x0, x1, z0, z1, n) => town({ x0, x1, z0, z1, taken: [] }, n);
  T(-578, -500, 2380, 2930, 22); T(-480, -402, 2380, 2930, 22);                 // Key Largo
  T(-1088, -702, 2902, 2950, 16); T(-1088, -702, 2972, 3028, 14);               // Islamorada
  T(-1078, -942, 3335, 3410, 4);                                                // Long Key
  T(-1768, -1232, 3432, 3498, 22); T(-1768, -1705, 3360, 3410, 3);             // Marathon
  T(-2378, -1902, 3862, 3950, 9); T(-2378, -1902, 3972, 4078, 9);              // Big Pine (spread out)
  T(-2378, -2262, 4182, 4320, 4);                                               // Sugarloaf
  T(-2858, -2668, 4204, 4322, 18); T(-2652, -2482, 4204, 4322, 12);             // Key West, old town
  T(-2858, -2668, 4338, 4442, 16); T(-2652, -2482, 4338, 4442, 16);
  T(-2858, -2668, 4458, 4505, 7); T(-2652, -2482, 4458, 4505, 4);

  // ---- trees: palms by the water and the roads, slash pines on Big Pine, sea grapes
  for (const K of KEYS) {
    const n = Math.round((K.x1 - K.x0) * (K.z1 - K.z0) / 900 * dens * (K.id === 'bigpine' ? 1.4 : K.id === 'keywest' ? 0.35 : 0.7));
    for (let i = 0; i < n; i++) {
      const x = rng.range(K.x0 + 6, K.x1 - 6), z = rng.range(K.z0 + 6, K.z1 - 6);
      if (blocked(x, z, 7) || city.topAt(x, z, 4) > 0.6) continue;
      if (K.id === 'bigpine' && rng.chance(0.7)) {
        const h = rng.range(10, 16), b = city.D(x, z);
        b.cyl(x, 0, z, 0.22, h, 6, 0x6b4a32, 255, 'y', 0.16);
        b.cyl(x, h * 0.72, z, rng.range(1.6, 2.4), h * 0.3, 7, 0x2f5a2a, 255, 'y', 0.4);
        city.collider(x - 0.25, z - 0.25, x + 0.25, z + 0.25, h, 'pole');
      } else if (rng.chance(0.65)) city.palmAt(x, z, rng.range(7, 12));
      else { const b = city.D(x, z); b.box(x, 0, z, rng.range(2, 3.5), rng.range(1.2, 2.2), rng.range(2, 3.5), 0x3f6e33); }
    }
  }
  // Bahia Honda's beach: picnic shelters + umbrellas
  for (let k = 0; k < 4; k++) { const x = -1780 + k * 40, z = 3988, b = city.D(x, z); for (const [a, c] of [[-1.6, -1], [1.6, -1], [-1.6, 1], [1.6, 1]]) b.box(x + a, 0, z + c, 0.15, 2.6, 0.15, WOOD); b.box(x, 2.6, z, 4, 0.25, 3, 0x8a5a3a); city.collider(x - 2, z - 1.5, x + 2, z + 1.5, 0.8, 'wall'); }
  for (let k = 0; k < 7; k++) { const x = -1790 + k * 22, z = 3893, b = city.D(x, z); b.box(x, 0, z, 0.08, 2.3, 0.08, 0xffffff); b.cyl(x, 2.2, z, 1.4, 0.4, 8, [0xd62828, 0x29a3d6, 0xf2c230][k % 3], 255, 'y', 0.05); }

  // ---- the shops
  tackle(city, KEYS_SHOPS.tackle);
  dive(city, KEYS_SHOPS.dive);
  lous(city);
  for (const A of AIRFIELDS) if (A.z > 2200) airfield(city, A);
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

// an airfield: runway with markings + edge lights, an apron, a hangar, a windsock and a name board
export function airfield(city, A) {
  const z0 = A.z - A.w / 2, z1 = A.z + A.w / 2;
  city.groundRect(A.x0 - 6, z0 - 6, A.x1 + 6, z1 + 6, 0.025, 0x8f9a7a);
  city.groundRect(A.x0, z0, A.x1, z1, 0.03, 0x34373c);
  for (let x = A.x0 + 40; x < A.x1 - 40; x += 30) city.groundRect(x, A.z - 0.3, x + 15, A.z + 0.3, 0.04, 0xf0f0ea);
  for (const x of [A.x0 + 4, A.x1 - 22]) for (let k = 0; k < 6; k++) { const z = z0 + 2.5 + k * (A.w - 5) / 6; city.groundRect(x, z, x + 18, z + (A.w - 5) / 6 - 1.2, 0.04, 0xf0f0ea); }
  for (const z of [z0 + 0.6, z1 - 1.1]) city.groundRect(A.x0 + 2, z, A.x1 - 2, z + 0.5, 0.04, 0xf0f0ea);
  for (let x = A.x0; x <= A.x1; x += 40) for (const z of [z0 - 1.2, z1 + 1.2]) { const d = city.D(x, z); d.box(x, 0, z, 0.25, 0.3, 0.25, 0x222222); d.box(x, 0.3, z, 0.22, 0.14, 0.22, 0xfff2cc, F.EMIT); }
  // the apron + a taxi link to the runway
  const ap = A.apron, nz = ap.z1 < A.z ? [ap.z1, z0] : [z1, ap.z0];
  city.groundRect(ap.x0, ap.z0, ap.x1, ap.z1, 0.035, 0x9a978f);
  city.groundRect((ap.x0 + ap.x1) / 2 - 9, nz[0], (ap.x0 + ap.x1) / 2 + 9, nz[1], 0.035, 0x43464b);
  // the hangar: walls, an arched roof, an open door facing the runway
  { const H = A.hangar, b = city.B(H.x, H.z), x0 = H.x - H.w / 2, x1 = H.x + H.w / 2, hz0 = H.z - H.d / 2, hz1 = H.z + H.d / 2, h = 6.5, open = ap.z1 < A.z ? hz0 : hz1, back = open === hz0 ? hz1 : hz0;
    b.boxMM(x0, 0, Math.min(back, back + (back > open ? -0.3 : 0.3)), x1, h, Math.max(back, back + (back > open ? -0.3 : 0.3)), 0xb8bec5, F.METAL);
    b.boxMM(x0, 0, hz0, x0 + 0.3, h, hz1, 0xb8bec5, F.METAL); b.boxMM(x1 - 0.3, 0, hz0, x1, h, hz1, 0xb8bec5, F.METAL);
    b.cyl(x0, h, H.z, H.d / 2 + 0.3, H.w, 12, 0x9aa2ab, F.METAL, 'x', H.d / 2 + 0.3);
    b.boxMM(x0, h, Math.min(open, open + (open > back ? -0.3 : 0.3)), x1, h + 3.2, Math.max(open, open + (open > back ? -0.3 : 0.3)), 0xd8dde2);
    text(b, A.name.toUpperCase(), H.x, h + 1.2, open + (open > back ? 0.04 : -0.04), textPx(A.name.toUpperCase(), H.w - 3, 1.4), 0x1d3f8a, 255);
    city.collider(x0, hz0, x0 + 0.3, hz1, h, 'wall'); city.collider(x1 - 0.3, hz0, x1, hz1, h, 'wall');
    city.collider(x0, Math.min(back, back + (back > open ? -0.3 : 0.3)), x1, Math.max(back, back + (back > open ? -0.3 : 0.3)), h, 'wall');
  }
  // the windsock
  { const wx = A.x1 - 30, wz = (A.apron.z1 < A.z ? z0 - 14 : z1 + 14), d = city.D(wx, wz); d.box(wx, 0, wz, 0.15, 6, 0.15, 0x9aa0a6, F.METAL); d.cyl(wx - 0.2, 5.6, wz, 0.35, 2.2, 8, 0xff6a1a, F.EMIT, 'x', 0.15); city.collider(wx - 0.1, wz - 0.1, wx + 0.1, wz + 0.1, 6, 'pole'); }
}
