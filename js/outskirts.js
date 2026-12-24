// Outside the city: the Everglades (west) and South Dade (south). Grass and dirt, cypress and hammock trees,
// palms, swamp ponds with reeds, the sand along the water, two highways with guardrails, lights and big green
// signs that end at ROAD CLOSED barriers (future expansions), and the two Underground Base compounds.
// Everything is built into the city's chunk builders so it's culled and rendered like the rest of the map.
import * as THREE from './three.js';
import { LIFT_R, SHAFT_R, shaft } from './baseinside.js';
import { gatesOf } from './bases.js';
import * as FN from './furniture.js';
import * as K from './inkit.js';
import { Rng } from './game.js';
import { F } from './models.js';
import { airfield } from './airfields.js';
import { WILD, HIGHWAYS, BASES, BASE_R, VOSS, PORT, HOLLOW, AIRFIELDS } from './map.js';
import { buildKeys } from './keys.js';
import { buildVossExterior } from './vossbunker.js';
import { buildIsland } from './island.js';
import { buildCutler } from './docks.js';
import { text, textPx } from './archi.js';

const GRASS = [0x5c9346, 0x5f9649, 0x62984a, 0x5a9044], DIRT = 0x8a7a58, SAND = 0xe8d39c, ASPH = 0x3d3c39, BARK = 0x5a4430;
const GREENS = [0x2f5e2a, 0x3a6b30, 0x2a4f26, 0x4a7a35];
// a rect with a rectangular hole cut out of it -> up to 4 rects
function rectMinus(r, h) {
  if (h.x1 <= r.x0 || h.x0 >= r.x1 || h.z1 <= r.z0 || h.z0 >= r.z1) return [r];
  const out = [], zx0 = Math.max(r.z0, h.z0), zx1 = Math.min(r.z1, h.z1);
  if (h.z0 > r.z0) out.push({ x0: r.x0, x1: r.x1, z0: r.z0, z1: h.z0 });
  if (h.z1 < r.z1) out.push({ x0: r.x0, x1: r.x1, z0: h.z1, z1: r.z1 });
  if (h.x0 > r.x0) out.push({ x0: r.x0, x1: h.x0, z0: zx0, z1: zx1 });
  if (h.x1 < r.x1) out.push({ x0: h.x1, x1: r.x1, z0: zx0, z1: zx1 });
  return out;
}
const inR = (r, x, z, m = 0) => x > r.x0 - m && x < r.x1 + m && z > r.z0 - m && z < r.z1 + m;

export function buildOutskirts(city) {
  const m = city.map, rng = new Rng(77001);
  const dens = city.ultra ? 1 : (city.q.palms || 0.45) > 0.6 ? 0.7 : 0.5;
  const roadRects = m.roadRects.filter((r) => r.road.highway);
  const nearRoad = (x, z, pad) => roadRects.some((r) => inR(r, x, z, pad));
  const nearBase = (x, z, r) => BASES.some((b) => Math.hypot(b.x - x, b.z - z) < r) || (x > PORT.x0 - 10 && z > PORT.z0 - 10 && z < PORT.z1 + 10) || (x > VOSS.track.x0 - 6 && x < VOSS.x1 + r * 0.4 && z > VOSS.z0 - r * 0.4 && z < VOSS.z1 + r * 0.4) || (x > VOSS.track.x0 - 6 && x < VOSS.x0 && Math.abs(z - VOSS.z) < 14);
  const inCity = (x, z) => m.onLandRect(x, z);
  // the base compounds and the plane-lift shafts at the airstrips get their own ground
  // the Hollow's two shafts are holes in the ground too (their lids are hollow.js's)
  const HH = [HOLLOW.pad, HOLLOW.lift].map(([ox, oz, h]) => ({ x0: HOLLOW.x + ox - h, x1: HOLLOW.x + ox + h, z0: HOLLOW.z + oz - h, z1: HOLLOW.z + oz + h }));
  const inHollow = (x, z, m = 0) => Math.hypot(x - HOLLOW.x, z - HOLLOW.z) < HOLLOW.r + m;
  const HOLES = HH.concat(BASES.map((B) => ({ x0: B.x - BASE_R, x1: B.x + BASE_R, z0: B.z - BASE_R, z1: B.z + BASE_R })));
  const onStrip = (x, z, pad) => BASES.some((B) => B.strip && inR({ x0: B.strip.x0 - 14, x1: B.strip.x1, z0: B.strip.z0, z1: B.strip.z1 }, x, z, pad)) || AIRFIELDS.some((A) => inR({ x0: A.x0 - 40, x1: A.x1 + 40, z0: Math.min(A.z - A.w / 2 - 8, A.lot.z0), z1: Math.max(A.z + A.w / 2 + 8, A.lot.z1) }, x, z, pad));

  // ---- ground: a patchwork of greens and dirt, sand along the water
  for (const W of WILD) {
    for (let x = W.x0; x < W.x1; x += 100) for (let z = W.z0; z < W.z1; z += 100) {
      const x1 = Math.min(W.x1, x + 100), z1 = Math.min(W.z1, z + 100);
      const col = GRASS[(Math.abs(Math.floor(x / 100) * 7 + Math.floor(z / 100) * 13)) % GRASS.length];
      // the base compounds get their own ground (with the lift shaft cut into it)
      for (const r of HOLES.reduce((pcs, h) => pcs.flatMap((q) => rectMinus(q, h)), [{ x0: x, z0: z, x1, z1 }])) city.groundRect(r.x0, r.z0, r.x1, r.z1, 0, col);
    }
    city.seawall(W.x0, W.z0, W.x1, W.z0, 0, -1); city.seawall(W.x1, W.z0, W.x1, W.z1, 1, 0);
    city.seawall(W.x0, W.z1, W.x1, W.z1, 0, 1); city.seawall(W.x0, W.z0, W.x0, W.z1, -1, 0);
  }
  // beaches where the land meets open water: the far west, the south coast, the bay side of South Dade
  const beach = (x0, z0, x1, z1) => city.groundRect(x0, z0, x1, z1, 0.02, SAND);
  beach(-2900, -1720, -2880, 900); beach(-1740, 2180, -503, 2200); beach(-477, 2180, 140, 2200); // (the highway crosses it to the Keys) beach(120, 900, 140, 2180);
  // dirt patches
  for (let i = 0; i < 120; i++) {
    const W = WILD[i % 2], x = rng.range(W.x0 + 30, W.x1 - 60), z = rng.range(W.z0 + 30, W.z1 - 60), w = rng.range(12, 40), d = rng.range(12, 40);
    if (nearRoad(x + w / 2, z + d / 2, 20) || nearBase(x, z, 60) || onStrip(x + w / 2, z + d / 2, 25) || inHollow(x + w / 2, z + d / 2, 20)) continue;
    city.groundRect(x, z, x + w, z + d, 0.012, DIRT);
  }

  // ---- swamp ponds (Everglades) with reeds around them
  const ponds = [];
  for (let i = 0; i < 16; i++) {
    const x = rng.range(-2850, -1800), z = rng.range(-1650, 850), r = rng.range(14, 34);
    if (nearRoad(x, z, r + 15) || nearBase(x, z, r + 70) || onStrip(x, z, r + 20)) continue;
    ponds.push([x, z, r]);
    const b = city.D(x, z), N = 18;
    for (let k = 0; k < N; k++) {
      const a0 = k / N * Math.PI * 2, a1 = (k + 1) / N * Math.PI * 2, wob = (a) => r * (0.9 + 0.1 * Math.sin(a * 2 + i));
      b.tri([x, 0.03, z], [x + Math.cos(a1) * wob(a1), 0.03, z + Math.sin(a1) * wob(a1)], [x + Math.cos(a0) * wob(a0), 0.03, z + Math.sin(a0) * wob(a0)], 0x2d4a3e);
    }
    for (let k = 0; k < 26 * dens; k++) { const a = rng.range(0, 6.28), rr = r * rng.range(0.9, 1.15), rx = x + Math.cos(a) * rr, rz = z + Math.sin(a) * rr; b.box(rx, 0, rz, 0.12, rng.range(0.8, 1.6), 0.12, 0x6b7a3a); }
  }
  const inPond = (x, z) => ponds.some(([px, pz, r]) => Math.hypot(px - x, pz - z) < r + 4);

  // ---- trees: cypress, hammock oaks, palms and bushes in clumps
  const noise = (x, z) => Math.sin(x * 0.011 + 1.3) * Math.cos(z * 0.013 - 0.7) + Math.sin((x + z) * 0.006) * 0.6;
  const STEP = 24;
  for (const W of WILD) {
    for (let x = W.x0 + 10; x < W.x1 - 10; x += STEP) for (let z = W.z0 + 10; z < W.z1 - 10; z += STEP) {
      const n = noise(x, z);
      if (n < -0.2 || rng.next() > dens * (0.45 + n * 0.4)) continue;
      const tx = x + rng.range(-9, 9), tz = z + rng.range(-9, 9);
      if (inCity(tx, tz) || nearRoad(tx, tz, 9) || nearBase(tx, tz, 52) || onStrip(tx, tz, 16) || inPond(tx, tz) || tx < -2880 || tz > 2170 || tx > 115) continue;
      const kind = W.name === 'glades' ? (rng.chance(0.6) ? 'cypress' : rng.chance(0.5) ? 'oak' : 'palm') : rng.chance(0.45) ? 'oak' : rng.chance(0.5) ? 'palm' : 'cypress';
      const clear = inHollow(tx, tz, 4);
      tree(clear ? NOWHERE : city, kind, tx, tz, rng);
      if (rng.chance(0.35)) { const b = clear ? NOB : city.D(tx, tz); b.box(tx + rng.range(-4, 4), 0, tz + rng.range(-4, 4), rng.range(1.2, 2.4), rng.range(0.6, 1.1), rng.range(1.2, 2.4), GREENS[rng.int(0, 3)]); }
    }
  }

  // ---- highways
  for (const h of HIGHWAYS) highway(city, h, rng);
  for (const B of BASES) serviceRoad(city, B.road);
  for (const A of AIRFIELDS) if (A.road) countryRoad(city, A.road);
  for (const B of BASES) compound(city, B);
  for (const B of BASES) if (B.strip) airstrip(city, B);
  buildVossExterior(city);
  buildCutler(city);
  buildIsland(city);
  for (const A of AIRFIELDS) if (A.z < 2200) airfield(city, A);
  buildKeys(city);
}

// ---- a base's private airstrip: asphalt, markings, edge lights, a windsock; it starts at the compound's west gate
function airstrip(city, B) {
  const st = B.strip, zc = (st.z0 + st.z1) / 2;
  city.groundRect(st.x0, st.z0, st.x1, st.z1, 0.015, ASPH);
  for (let x = st.x0 + 40; x < st.x1 - 44; x += 24) city.groundRect(x, zc - 0.25, x + 12, zc + 0.25, 0.02, 0xf2f2f2);
  for (const z of [st.z0 + 0.8, st.z1 - 1.3]) city.groundRect(st.x0 + 6, z, st.x1 - 34, z + 0.5, 0.02, 0xf2f2f2);
  for (const x0 of [st.x0 + 6, st.x1 - 56]) for (let k = 0; k < 6; k++) { const z = st.z0 + 3 + k * 3.6; city.groundRect(x0, z, x0 + 20, z + 1.6, 0.02, 0xf2f2f2); }
  city.groundRect(st.x1 - 30, zc - 0.12, st.x1, zc + 0.12, 0.02, 0xf2c230); for (let k = 0; k < 13; k++) city.groundRect(st.x1 - 31.5, st.z0 + 1 + k * 1.9, st.x1 - 30.5, st.z0 + 2 + k * 1.9, 0.021, 0xf2c230); // hold short of the gate
  for (let x = st.x0 + 4; x < st.x1; x += 30) for (const z of [st.z0 - 0.6, st.z1 + 0.6]) { const d = city.D(x, z); d.cyl(x, 0, z, 0.16, 0.3, 8, 0x222222); d.sphere(x, 0.36, z, 0.13, 0.13, 0.13, 8, 6, 0x3dff8b, F.EMIT); }
  { const wx = st.x1 - 12, wz = st.z1 + 8, d = city.D(wx, wz); d.cyl(wx, 0, wz, 0.09, 6, 8, 0x9aa0a6, F.METAL); for (let k = 0; k < 5; k++) d.cyl(wx + k * 0.45, 5.6, wz, 0.36 - k * 0.045, 0.45, 12, k % 2 ? 0xf6f2ea : 0xff6a1a, F.CLOTH, 'x', 0.315 - k * 0.045); city.collider(wx - 0.1, wz - 0.1, wx + 0.1, wz + 0.1, 6, 'pole'); }
}

// a tree that isn't there (the Hollow's clearing): same random numbers, no geometry, no collider
const NOB = { box() {}, cyl() {}, tri() {} };
const NOWHERE = { D: () => NOB, palmAt() {}, collider() {} };
function tree(city, kind, x, z, rng) {
  const b = city.D(x, z);
  if (kind === 'palm') { city.palmAt(x, z, rng.range(7, 11)); return; }
  if (kind === 'cypress') {
    const h = rng.range(9, 15), g = GREENS[rng.int(0, 3)];
    b.cyl(x, 0, z, 0.35, h * 0.55, 6, BARK, 255, 'y', 0.18);
    b.cyl(x, h * 0.3, z, rng.range(2.2, 3.2), h * 0.45, 7, g, 255, 'y', 0.6);
    b.cyl(x, h * 0.62, z, rng.range(1.5, 2.2), h * 0.38, 7, g, 255, 'y', 0.05);
    city.collider(x - 0.35, z - 0.35, x + 0.35, z + 0.35, h, 'pole');
  } else {
    const h = rng.range(5, 8), g = GREENS[rng.int(0, 3)], r = rng.range(3, 4.6);
    b.cyl(x, 0, z, 0.45, h * 0.7, 6, BARK, 255, 'y', 0.3);
    b.cyl(x, h * 0.55, z, r * 0.75, h * 0.25, 8, g, 255, 'y', r);
    b.cyl(x, h * 0.8, z, r, h * 0.3, 8, g, 255, 'y', r * 0.5);
    city.collider(x - 0.45, z - 0.45, x + 0.45, z + 0.45, h, 'pole');
  }
}

// a 4-lane highway out of town: asphalt + shoulders, guardrails, lights, a big green sign, a ROAD CLOSED end
function highway(city, h, rng) {
  const ns = h.dir === 'NS', w = h.w, a = h.at;
  // the stretch outside the city only (the first metres overlap the city's own street)
  const s0 = ns ? 905 : -1745, s1 = ns ? h.to + (h.end ? 6 : 0) : h.from - 6;
  const seg = (t0, t1, off0, off1, y, col, flag = 255) => {
    const lo = Math.min(t0, t1), hi = Math.max(t0, t1);
    if (ns) city.groundRect(a + off0, lo, a + off1, hi, y, col, flag); else city.groundRect(lo, a + off0, hi, a + off1, y, col, flag);
  };
  seg(s0, s1, -w / 2 - 2.5, w / 2 + 2.5, 0.008, 0x4a4d52);
  seg(s0, s1, -w / 2, w / 2, 0.01, ASPH);
  // guardrails both sides (gaps where the base road joins), light poles, reflector posts
  const gaps = BASES.map((B) => (ns ? (B.road.dir === 'EW' && B.road.to === a ? B.road.at : null) : (B.road.dir === 'NS' && B.road.to === a ? B.road.at : null))).filter((v) => v !== null);
  const gapsE = ns && h.id === 'dixie' ? [VOSS.z, PORT.road.at] : []; // the gravel track to Site 9 and Cutler Point Road leave on the +1 side
  const lo = Math.min(s0, s1), hi = Math.max(s0, s1);
  for (const side of [-1, 1]) {
    const off = side * (w / 2 + 2);
    for (let t = lo; t < hi; t += 30) {
      const t1 = Math.min(hi, t + 30);
      if (gaps.some((g) => g > t - 8 && g < t1 + 8 && side === -1)) continue; // both base roads join from the -1 side
      if (gapsE.some((g) => g > t - 8 && g < t1 + 8 && side === 1)) continue;
      const x0 = ns ? a + off - 0.15 : t, x1 = ns ? a + off + 0.15 : t1, z0 = ns ? t : a + off - 0.15, z1 = ns ? t1 : a + off + 0.15;
      const b = city.D((x0 + x1) / 2, (z0 + z1) / 2);
      b.boxMM(x0, 0.45, z0, x1, 0.75, z1, 0xb9bec4, F.METAL);
      for (let k = t; k < t1; k += 4) { const px = ns ? a + off : k, pz = ns ? k : a + off; b.box(px, 0, pz, 0.15, 0.6, 0.15, 0x8a8f96, F.METAL); }
      city.collider(x0, z0, x1, z1, 0.8, 'wall');
    }
  }
  for (let t = lo + 20; t < hi - 20; t += 70) {
    const side = Math.round(t / 70) % 2 ? 1 : -1, off = side * (w / 2 + 3.2), px = ns ? a + off : t, pz = ns ? t : a + off;
    const b = city.D(px, pz);
    b.box(px, 0, pz, 0.25, 10, 0.25, 0x8a8f96, F.METAL);
    const ax = ns ? -side * 2.2 : 0, az = ns ? 0 : -side * 2.2;
    b.box(px + ax / 2, 9.8, pz + az / 2, ns ? 2.4 : 0.2, 0.2, ns ? 0.2 : 2.4, 0x8a8f96, F.METAL);
    b.box(px + ax, 9.55, pz + az, 0.9, 0.25, 0.9, 0xfff2cc, F.EMIT, { bottom: true });
    city.collider(px - 0.2, pz - 0.2, px + 0.2, pz + 0.2, 10, 'pole');
  }
  // the big green sign just outside the city, facing the cars leaving town
  {
    const t = ns ? 990 : -1830, px = ns ? a : t, pz = ns ? t : a;
    const b = city.B(px, pz);
    // local +z faces the cars coming out of the city
    b.push(new THREE.Matrix4().makeTranslation(px, 0, pz).multiply(new THREE.Matrix4().makeRotationY(ns ? Math.PI : Math.PI / 2)));
    for (const s of [-1, 1]) b.box(s * (w / 2 + 1.5), 0, 0, 0.5, 8.4, 0.5, 0x8a8f96, F.METAL);
    b.box(0, 7.6, 0, w + 3, 0.4, 0.4, 0x8a8f96, F.METAL);
    b.box(0, 5.6, 0.25, 14, 3.4, 0.2, 0x0f6b3a);
    const l1 = h.name.toUpperCase(), l2 = ns ? '↓ SOUTH DADE' : '← EVERGLADES';
    text(b, l1, 0, 7.1, 0.36, textPx(l1, 12.5, 1.1), 0xffffff, 255);
    text(b, l2, 0, 6.0, 0.36, textPx(l2, 12.5, 0.9), 0xffffff, 255);
    b.pop();
    for (const s of [-1, 1]) { const sx = ns ? a + s * (w / 2 + 1.5) : px, sz = ns ? pz : a + s * (w / 2 + 1.5); city.collider(sx - 0.3, sz - 0.3, sx + 0.3, sz + 0.3, 8.4, 'pole'); }
  }
  // ROAD CLOSED: jersey barriers across both carriageways, striped boards, a sign; the asphalt just stops
  if (h.end) {
    const [ex, ez] = h.end, yaw = ns ? Math.PI : Math.PI / 2; // local +z points back towards the city
    const b = city.B(ex, ez);
    b.push(new THREE.Matrix4().makeTranslation(ex, 0, ez).multiply(new THREE.Matrix4().makeRotationY(yaw)));
    for (let x = -w / 2 - 2; x < w / 2 + 2; x += 2.1) { b.box(x, 0, 0, 2, 0.9, 0.6, 0xc8c4bc); b.box(x, 0.9, 0, 0.5, 0.15, 0.35, 0xc8c4bc); }
    for (let x = -w / 2; x < w / 2; x += 3.6) { b.box(x, 1.2, 0.4, 3.2, 0.7, 0.08, 0xff7b1a, F.EMIT); for (let k = 0; k < 4; k++) b.box(x - 1.2 + k * 0.8, 1.2, 0.45, 0.3, 0.7, 0.02, 0xffffff); b.box(x, 0, 0.4, 0.1, 1.2, 0.1, 0x555555); }
    b.box(0, 0, 2.4, 0.3, 4.2, 0.3, 0x555555);
    b.box(0, 2.6, 2.5, 7, 1.6, 0.12, 0xffffff);
    text(b, 'ROAD CLOSED', 0, 3.25, 2.58, textPx('ROAD CLOSED', 6.4, 0.75), 0xd62828, 255);
    text(b, 'FUTURE EXPANSION', 0, 2.75, 2.58, textPx('FUTURE EXPANSION', 6.4, 0.4), 0x222222, 255);
    b.pop();
    // the sign + barriers face the traffic coming from the city
    if (ns) city.collider(ex - w / 2 - 3, ez - 0.4, ex + w / 2 + 3, ez + 0.4, 1.2, 'wall');
    else city.collider(ex - 0.4, ez - w / 2 - 3, ex + 0.4, ez + w / 2 + 3, 1.2, 'wall');
    // the old road beyond, overgrown
    const [dx, dz] = ns ? [0, 1] : [-1, 0];
    for (let k = 1; k < 8; k++) city.groundRect(ex + dx * k * 6 - (ns ? w / 2 : 0) - (ns ? 0 : 3), ez + dz * k * 6 - (ns ? 3 : w / 2), ex + dx * k * 6 + (ns ? w / 2 : 0), ez + dz * k * 6 + (ns ? 0 : w / 2), 0.006, k % 2 ? 0x4a4d52 : 0x55583e);
  }
  void rng;
}
// a two-lane country road out to an airfield: asphalt, gravel shoulders, delineator posts, a sign where it leaves the highway
function countryRoad(city, r) {
  const ns = r.dir === 'NS', lo = Math.min(r.from, r.to), hi = Math.max(r.from, r.to) - 11, R = (o0, o1, y, c, f) => (ns ? city.groundRect(r.at + o0, lo, r.at + o1, hi, y, c, f) : city.groundRect(lo, r.at + o0, hi, r.at + o1, y, c, f));
  R(-r.w / 2 - 1.6, r.w / 2 + 1.6, 0.013, 0x8d8268, F.SAND); R(-r.w / 2, r.w / 2, 0.018, ASPH, F.ASPH);
  for (let t = lo + 12; t < hi - 14; t += 24) for (const s of [-1, 1]) { const o = r.at + s * (r.w / 2 + 1), x = ns ? o : t, z = ns ? t : o, d = city.D(x, z); d.box(x, 0, z, 0.1, 0.95, 0.1, 0xf0eee6); d.box(x, 0.72, z, 0.11, 0.12, 0.11, s > 0 ? 0xffb21a : 0xff4030, F.EMIT); }
}
function serviceRoad(city, r) {
  if (r.dir === 'NS') city.groundRect(r.at - r.w / 2, Math.min(r.from, r.to) - 2, r.at + r.w / 2, Math.max(r.from, r.to) - 11, 0.011, ASPH);
  else city.groundRect(Math.min(r.from, r.to) - 2, r.at - r.w / 2, Math.max(r.from, r.to) - 11, r.at + r.w / 2, 0.011, ASPH);
}
// a base's compound: concrete apron round the huge lift, a perimeter wall with wire on top, a gatehouse at the road and a
// taxi gate to the strip (the gates themselves are bases.js: they only roll open for owners and their gang), a low
// concrete blockhouse, radar, fuel, camouflage nets, floodlights
function compound(city, B) {
  const { x, z } = B, b = city.B(x, z), d = city.D(x, z), R = BASE_R, S = LIFT_R + 4.6, PAD = SHAFT_R, GND = 0x77705f, CON = 0x9d9a92, DK = 0x4a4f48;
  for (const r of rectMinus({ x0: x - R, z0: z - R, x1: x + R, z1: z + R }, { x0: x - S, z0: z - S, x1: x + S, z1: z + S })) city.groundRect(r.x0, r.z0, r.x1, r.z1, 0, GND);
  const NS = 48, P = (a, r, y = 0) => [x + Math.cos(a) * r, y, z + Math.sin(a) * r], sq = (a) => { const c = Math.cos(a), s = Math.sin(a), m = S / Math.max(Math.abs(c), Math.abs(s)); return [x + c * m, 0, z + s * m]; };
  shaft(b, x, z, 0, -14);
  for (let k = 0; k < NS; k++) {
    const a0 = k / NS * Math.PI * 2, a1 = (k + 1) / NS * Math.PI * 2, up = (r0, r1, y, c, f = 255) => b.quad(P(a1, r0, y), P(a1, r1, y), P(a0, r1, y), P(a0, r0, y), c, f);
    b.quad(P(a1, PAD), sq(a1), sq(a0), P(a0, PAD), CON, F.WALK); b.tri([x, -14, z], P(a1, PAD, -14), P(a0, PAD, -14), 0x15161a);
    up(PAD, PAD + 0.9, 0.05, k % 2 ? 0x17171b : 0xf2b51d); up(PAD + 1.2, PAD + 1.35, 0.04, 0xf4f1ea);
    if (k % 6 === 0) { const q = P(a0, PAD + 2.2); d.cyl(q[0], 0, q[2], 0.16, 0.35, 8, 0x2a2c30); d.cyl(q[0], 0.35, q[2], 0.14, 0.12, 8, 0xffa63c, F.EMIT); }
  }
  // the ways in: road to the gate, taxiway to the strip, concrete round the lift
  const gates = gatesOf(B), M = gates[0], horiz = (s) => s === 'N' || s === 'S';
  for (const g of gates) { const w = g.w / 2 + (g.side === 'W' ? 1.5 : -0.5), s = g.side === 'N' || g.side === 'W' ? -1 : 1, a = Math.min(s * S, s * R), c = Math.max(s * S, s * R); if (horiz(g.side)) city.groundRect(x - w, z + a, x + w, z + c, 0.012, ASPH); else { city.groundRect(x + a, z - w, x + c, z + w, 0.012, g.side === 'W' ? 0x5a5d62 : ASPH); if (g.side === 'W') city.groundRect(x + a, z - 0.12, x + c, z + 0.12, 0.02, 0xf2c230); } }
  // the perimeter: a concrete base, mesh, posts, three strands of wire leaning out
  const seg = (a0, a1, side) => {
    const hz = horiz(side), at = side === 'N' ? z - R : side === 'S' ? z + R : side === 'W' ? x - R : x + R, o = side === 'N' || side === 'W' ? -1 : 1, base = hz ? x : z, u0 = base + a0, u1 = base + a1;
    const bx = (g, p0, p1, y0, y1, q0, q1, c, f = 255) => (hz ? g.boxMM(p0, y0, at + Math.min(q0, q1), p1, y1, at + Math.max(q0, q1), c, f) : g.boxMM(at + Math.min(q0, q1), y0, p0, at + Math.max(q0, q1), y1, p1, c, f));
    bx(b, u0, u1, 0, 0.9, -0.16, 0.16, CON, F.STUCCO); bx(b, u0, u1, 0.9, 1.0, -0.2, 0.2, 0x7d7a72); const n = Math.max(1, Math.round((u1 - u0) / 3));
    for (let i = 0; i <= n; i++) { const p = u0 + (u1 - u0) * i / n; bx(d, p - 0.06, p + 0.06, 0.9, 2.9, -0.06, 0.06, 0x5a5f66, F.METAL); bx(d, p - 0.04, p + 0.04, 2.85, 3.3, o * 0.05, o * 0.4, 0x5a5f66, F.METAL); }
    for (let y = 1.12; y < 2.85; y += 0.28) bx(d, u0, u1, y, y + 0.018, -0.012, 0.012, 0x9aa0a6, F.METAL); for (let p = u0 + 0.3; p < u1; p += 0.5) bx(d, p, p + 0.018, 1.0, 2.85, -0.01, 0.01, 0x9aa0a6, F.METAL);
    for (let k = 0; k < 3; k++) bx(d, u0, u1, 2.98 + k * 0.13, 3.0 + k * 0.13, o * (0.12 + k * 0.12), o * (0.14 + k * 0.12), 0xb9bec4, F.METAL);
    hz ? city.collider(u0, at - 0.2, u1, at + 0.2, 3.2, 'wall') : city.collider(at - 0.2, u0, at + 0.2, u1, 3.2, 'wall');
  };
  for (const side of 'NSWE') { const g = gates.find((q) => q.side === side); if (!g) seg(-R, R, side); else { seg(-R, -g.w / 2 - 0.6, side); seg(g.w / 2 + 0.6, R, side); } }
  for (const g of gates) FN.at(b, g.x, 0, g.z, g.yaw, () => { // gate posts with lamps, the rail it rolls on, a sign
    for (const s of [-1, 1]) { FN.rbox(b, s * (g.w / 2 + 0.35) - 0.35, 0, -0.35, s * (g.w / 2 + 0.35) + 0.35, 3.5, 0.35, 0.06, CON, F.STUCCO); for (let k = 0; k < 4; k++) b.boxMM(s * (g.w / 2 + 0.35) - 0.36, 0.3 + k * 0.5, -0.36, s * (g.w / 2 + 0.35) + 0.36, 0.55 + k * 0.5, 0.36, k % 2 ? 0x17171b : 0xf2b51d); FN.rbox(b, s * (g.w / 2 + 0.35) - 0.18, 3.5, -0.18, s * (g.w / 2 + 0.35) + 0.18, 3.8, 0.18, 0.05, 0xffb45c, F.EMIT); }
    b.boxMM(-g.w / 2, 0.005, -0.1, g.w / 2, 0.03, 0.1, 0x3a3d42, F.METAL);
    if (g === M) { b.boxMM(-g.w / 2 - 6.4, 1.15, 0.22, -g.w / 2 - 1.4, 2.6, 0.3, 0x24272c, F.METAL); text(b, B.name.toUpperCase(), -g.w / 2 - 3.9, 2.05, 0.31, textPx(B.name.toUpperCase(), 4.5, 0.32), 0xffffff, 255); text(b, 'PRIVATE. NO ENTRY', -g.w / 2 - 3.9, 1.5, 0.31, textPx('PRIVATE. NO ENTRY', 4.4, 0.26), 0xffb45c, 255); b.cyl(g.w / 2 + 2.0, 0, 1.6, 0.05, 1.2, 8, 0x5a5f66, F.METAL); FN.rbox(b, g.w / 2 + 1.82, 1.1, 1.5, g.w / 2 + 2.18, 1.5, 1.72, 0.03, 0x24272c); b.boxMM(g.w / 2 + 1.88, 1.2, 1.72, g.w / 2 + 2.12, 1.42, 1.73, 0x3dff8b, F.EMIT); }
  });
  for (const g of gates) for (const s of [-1, 1]) { const o = s * (g.w / 2 + 0.35), px = g.x + Math.cos(g.yaw) * o, pz = g.z - Math.sin(g.yaw) * o; city.collider(px - 0.35, pz - 0.35, px + 0.35, pz + 0.35, 3.5, 'pole'); }
  // buildings sit in the corners away from the gates
  const box = (x0, z0, x1, z1, h) => city.collider(x0, z0, x1, z1, h, 'building');
  { const s = M.side === 'S' ? 1 : -1, hx = x + 28, hz = z + (M.side === 'S' ? 30 : -30); void s; // the gatehouse / blockhouse: battered concrete, slit windows, green light over the door, aerials
    b.taper(hx, 0, hz, 15, 11, 3.6, 13.4, 9.4, 0x8d897c, F.STUCCO); b.boxMM(hx - 7.2, 3.6, hz - 5.2, hx + 7.2, 3.95, hz + 5.2, 0x6b685e); b.boxMM(hx - 6.6, 3.95, hz - 4.6, hx + 6.6, 4.1, hz + 4.6, 0x57634a); box(hx - 7.5, hz - 5.5, hx + 7.5, hz + 5.5, 4);
    FN.at(b, hx, 0, hz, M.side === 'S' ? Math.PI : 0, () => { for (const px of [-4.4, 4.4]) { b.boxMM(px - 1.4, 1.7, 4.95, px + 1.4, 2.35, 5.42, 0x24272c, F.METAL); b.boxMM(px - 1.25, 1.8, 5.4, px + 1.25, 2.25, 5.44, 0xffd9a0, F.EMIT); } b.boxMM(-1.0, 0, 4.9, 1.0, 2.5, 5.5, 0x4a4f58, F.METAL); b.boxMM(-0.8, 0.05, 5.5, 0.8, 2.35, 5.54, 0x3a5a44, F.METAL); b.boxMM(-0.9, 2.6, 5.2, 0.9, 2.7, 5.7, 0x3dff8b, F.EMIT, { bottom: true }); text(b, 'CONTROL', 0, 3.0, 5.12, textPx('CONTROL', 2.6, 0.34), 0xf4f1ea, 255); });
    b.cyl(hx - 3, 4.1, hz, 0.5, 1.4, 12, 0x9aa0a6, F.METAL); b.push(new THREE.Matrix4().makeTranslation(hx - 3, 6.2, hz).multiply(new THREE.Matrix4().makeRotationX(-0.7))); b.cyl(0, 0, 0, 0.3, 0.7, 20, 0xe6e4de, F.METAL, 'y', 2.2); b.cyl(0, 0.7, 0, 2.2, 0.08, 20, 0xc9c6be, F.METAL); b.cyl(0, 0.7, 0, 0.05, 1.3, 8, 0x9aa0a6, F.METAL); b.pop(); for (const o of [2, 3.2, 4.4]) d.cyl(hx + o, 4.1, hz - 2, 0.03, 4 + o, 6, 0x9aa0a6, F.METAL); }
  { const mx = x - 34, mz = z - 34; for (let k = 0; k < 6; k++) for (const [p, q] of [[-0.8, -0.8], [0.8, -0.8], [0.8, 0.8], [-0.8, 0.8]]) { const t = 1 - k * 0.14, t1 = 1 - (k + 1) * 0.14; d.boxMM(mx + p * t1 - 0.06, k * 4, mz + q * t1 - 0.06, mx + p * t + 0.06 * Math.sign(p), k * 4 + 4, mz + q * t + 0.06 * Math.sign(q), k % 2 ? 0xe9e4da : 0xc4232b, F.METAL); } for (let k = 1; k < 7; k++) { const t = 0.8 * (1 - k * 0.14); d.boxMM(mx - t, k * 4 - 0.08, mz - t, mx + t, k * 4, mz + t, 0x9aa0a6, F.METAL); } d.sphere(mx, 24.3, mz, 0.3, 0.3, 0.3, 8, 6, 0xff2a2a, F.EMIT); city.collider(mx - 1, mz - 1, mx + 1, mz + 1, 24, 'pole'); }
  { const fx = x - 30, fz = z + 32; for (const o of [0, 5]) { b.cyl(fx - 3.4, 1.5, fz + o, 1.35, 6.8, 20, 0xd9d4c6, F.METAL, 'x'); for (const e of [-2.4, 2.4]) b.boxMM(fx + e - 0.25, 0, fz + o - 1.1, fx + e + 0.25, 1.0, fz + o + 1.1, CON); b.boxMM(fx - 3.45, 1.35, fz + o - 1.38, fx + 3.45, 1.65, fz + o + 1.38, 0xc4232b); } box(fx - 3.6, fz - 1.5, fx + 3.6, fz + 6.5, 3); } // fuel
  for (const [cx, cz, a] of [[x - 30, z - 16, 0], [x + 30, z + (M.side === 'S' ? -22 : 24), 1]]) { // trucks and crates asleep under camouflage nets
    const w = a ? 5 : 6, l = a ? 6 : 5; for (const [p, q] of [[-w, -l], [w, -l], [w, l], [-w, l]]) { d.cyl(cx + p, 0, cz + q, 0.07, 2.9, 8, 0x5a5f4a, F.METAL); city.collider(cx + p - 0.1, cz + q - 0.1, cx + p + 0.1, cz + q + 0.1, 2.9, 'pole'); }
    const H = (i, j) => 3.0 + (i === 1 && j === 1 ? 1.1 : (i === 1 || j === 1) ? 0.35 : 0); for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { const p = (u, v) => [cx + (u - 1) * w, H(u, v), cz + (v - 1) * l], c = (i + j) % 2 ? 0x5a6440 : 0x6a6a46; d.quad(p(i, j + 1), p(i + 1, j + 1), p(i + 1, j), p(i, j), c, F.CLOTH); d.quad(p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1), DK, F.CLOTH); }
    K.crate(b, cx - 2, 0, cz - 1, 0.2, 2.2, 1.3, 1.4); K.crate(b, cx - 1.8, 1.32, cz - 1, 0.1, 1.6, 0.9, 1.1, 0x6a7350); K.crate(b, cx + 1.4, 0, cz + 0.6, -0.3, 1.8, 1.1, 1.3, 0x4a5a34); K.pallet(b, cx + 1.6, cz - 2.4, 0.4, 1); city.collider(cx - 3.2, cz - 1.9, cx - 0.8, cz - 0.1, 2.2, 'wall'); city.collider(cx + 0.4, cz - 0.2, cx + 2.4, cz + 1.4, 1.1, 'wall'); }
  for (const [px, pz] of [[-R + 3, R - 4], [R - 3, R - 4], [R - 3, -R + 4], [-R + 9, -R + 4]]) { const ax = Math.sign(px), az = Math.sign(pz); d.cyl(x + px, 0, z + pz, 0.14, 9, 10, 0x6a7078, F.METAL, 'y', 0.09); d.boxMM(x + px - 1.1, 8.9, z + pz - 0.1, x + px + 1.1, 9.1, z + pz + 0.1, 0x6a7078, F.METAL); for (const o of [-0.8, 0, 0.8]) { FN.rbox(d, x + px + o - 0.25, 8.45, z + pz - az * 0.35 - 0.16, x + px + o + 0.25, 8.9, z + pz - az * 0.35 + 0.16, 0.04, 0x24272c); d.boxMM(x + px + o - 0.2, 8.42, z + pz - az * 0.35 - 0.12, x + px + o + 0.2, 8.45, z + pz - az * 0.35 + 0.12, 0xfff2d8, F.EMIT, { bottom: true }); } void ax; city.collider(x + px - 0.2, z + pz - 0.2, x + px + 0.2, z + pz + 0.2, 9, 'pole'); }
  for (const g of [M]) { const s = g.side === 'S' || g.side === 'E' ? 1 : -1; for (const o of [-1, 1]) for (let k = 0; k < 2; k++) { const u = o * (g.w / 2 + 1.6), v = s * (R + 6 + k * 4), px = horiz(g.side) ? x + u : x + v, pz = horiz(g.side) ? z + v : z + u; b.boxMM(px - 0.45, 0, pz - 0.45, px + 0.45, 0.95, pz + 0.45, CON); city.collider(px - 0.45, pz - 0.45, px + 0.45, pz + 0.45, 0.95, 'wall'); } }
}
