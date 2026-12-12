// Outside the city: the Everglades (west) and South Dade (south). Grass and dirt, cypress and hammock trees,
// palms, swamp ponds with reeds, the sand along the water, two highways with guardrails, lights and big green
// signs that end at ROAD CLOSED barriers (future expansions), and the two Underground Base compounds.
// Everything is built into the city's chunk builders so it's culled and rendered like the rest of the map.
import * as THREE from './three.js';
import { Rng } from './game.js';
import { F } from './models.js';
import { WILD, HIGHWAYS, BASES, VOSS, PORT, HOLLOW, AIRFIELDS } from './map.js';
import { buildKeys, airfield } from './keys.js';
import { buildVossExterior } from './vossbunker.js';
import { buildPort, buildIsland } from './island.js';
import { text, textPx } from './archi.js';

const GRASS = [0x5c9346, 0x5f9649, 0x62984a, 0x5a9044], DIRT = 0x8a7a58, SAND = 0xe8d39c, ASPH = 0x34373c, BARK = 0x5a4430;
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
  const HOLES = HH.concat(BASES.flatMap((B) => [{ x0: B.x - 34, x1: B.x + 34, z0: B.z - 34, z1: B.z + 34 }, ...(B.strip ? [{ x0: B.strip.pad[0] - PADH, x1: B.strip.pad[0] + PADH, z0: B.strip.pad[1] - PADH, z1: B.strip.pad[1] + PADH }] : [])]));
  const onStrip = (x, z, pad) => BASES.some((B) => B.strip && inR({ x0: B.strip.x0 - 14, x1: B.strip.pad[0] + PADH + 2, z0: B.strip.z0, z1: B.strip.z1 }, x, z, pad)) || AIRFIELDS.some((A) => inR({ x0: A.x0 - 30, x1: A.x1 + 30, z0: Math.min(A.z - A.w / 2, A.apron.z0) - 6, z1: Math.max(A.z + A.w / 2, A.apron.z1) + 6 }, x, z, pad));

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
  for (const B of BASES) compound(city, B);
  for (const B of BASES) if (B.strip) airstrip(city, B);
  buildVossExterior(city);
  buildPort(city);
  buildIsland(city);
  for (const A of AIRFIELDS) if (A.z < 2200) airfield(city, A);
  buildKeys(city);
}

// ---- the Underground Hangar's private airstrip: asphalt, markings, edge lights, a windsock, the plane-lift shaft
const PADH = 11;
function airstrip(city, B) {
  const st = B.strip, [px, pz] = st.pad, b = city.B(px, pz), D = 12;
  const zc = (st.z0 + st.z1) / 2;
  city.groundRect(st.x0, st.z0, st.x1, st.z1, 0.015, ASPH);
  for (let x = st.x0 + 20; x < st.x1 - 30; x += 24) city.groundRect(x, zc - 0.25, x + 12, zc + 0.25, 0.02, 0xf2f2f2);
  for (const z of [st.z0 + 0.8, st.z1 - 1.3]) city.groundRect(st.x0 + 6, z, st.x1 - 4, z + 0.5, 0.02, 0xf2f2f2);
  for (let k = 0; k < 6; k++) { const z = st.z0 + 3 + k * 3.6; city.groundRect(st.x0 + 6, z, st.x0 + 26, z + 1.6, 0.02, 0xf2f2f2); }
  for (let x = st.x0 + 4; x < st.x1; x += 30) for (const z of [st.z0 - 0.6, st.z1 + 0.6]) { const d = city.D(x, z); d.box(x, 0, z, 0.3, 0.35, 0.3, 0x222222); d.box(x, 0.35, z, 0.25, 0.15, 0.25, 0x3dff8b, F.EMIT); }
  // the windsock by the lift
  { const wx = px + 4, wz = st.z1 + 8, d = city.D(wx, wz); d.box(wx, 0, wz, 0.15, 6, 0.15, 0x9aa0a6, F.METAL); d.cyl(wx - 0.2, 5.6, wz, 0.35, 2.2, 8, 0xff6a1a, F.EMIT, 'x', 0.15); city.collider(wx - 0.1, wz - 0.1, wx + 0.1, wz + 0.1, 6, 'pole'); }
  // the square shaft under the plane lift (walls face in), hazard frame round the hole
  const x0 = px - PADH, x1 = px + PADH, z0 = pz - PADH, z1 = pz + PADH;
  b.quad([x0, 0, z0], [x0, -D, z0], [x1, -D, z0], [x1, 0, z0], 0x3a3d42);
  b.quad([x1, 0, z1], [x1, -D, z1], [x0, -D, z1], [x0, 0, z1], 0x3a3d42);
  b.quad([x0, 0, z1], [x0, -D, z1], [x0, -D, z0], [x0, 0, z0], 0x3a3d42);
  b.quad([x1, 0, z0], [x1, -D, z0], [x1, -D, z1], [x1, 0, z1], 0x3a3d42);
  b.quad([x0, -D, z1], [x1, -D, z1], [x1, -D, z0], [x0, -D, z0], 0x15161a);
  for (const y of [-3, -6.5, -10]) { b.boxMM(x0 + 0.02, y, z0 + 0.02, x1 - 0.02, y + 0.15, z0 + 0.06, 0xfff0d8, F.EMIT); b.boxMM(x0 + 0.02, y, z1 - 0.06, x1 - 0.02, y + 0.15, z1 - 0.02, 0xfff0d8, F.EMIT); }
  for (let k = 0; k < 22; k++) {
    const t0 = x0 - 1 + k * (2 * PADH + 2) / 22, t1 = t0 + (2 * PADH + 2) / 22, c = k % 2 ? 0x111111 : 0xffd23f;
    b.boxMM(t0, 0.02, z0 - 1, t1, 0.05, z0, c, F.EMIT); b.boxMM(t0, 0.02, z1, t1, 0.05, z1 + 1, c, F.EMIT);
    const s0 = z0 - 1 + k * (2 * PADH + 2) / 22, s1 = s0 + (2 * PADH + 2) / 22;
    b.boxMM(x0 - 1, 0.02, s0, x0, 0.05, s1, c, F.EMIT); b.boxMM(x1, 0.02, s0, x1 + 1, 0.05, s1, c, F.EMIT);
  }
  city.groundRect(x1 + 1, pz - 6, B.x - 34, pz + 6, 0.012, 0x8a7a58);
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
function serviceRoad(city, r) {
  if (r.dir === 'NS') city.groundRect(r.at - r.w / 2, Math.min(r.from, r.to) - 2, r.at + r.w / 2, Math.max(r.from, r.to) - 11, 0.011, ASPH);
  else city.groundRect(Math.min(r.from, r.to) - 2, r.at - r.w / 2, Math.max(r.from, r.to) - 11, r.at + r.w / 2, 0.011, ASPH);
}
// the compound: a fenced clearing, the round lift in a concrete ring, a control hut, a mast, floodlights, camo nets
function compound(city, B) {
  const { x, z } = B, b = city.B(x, z), d = city.D(x, z), R = 34, S = 9.6, PAD = 7.1, GND = 0x7a7466;
  // compound ground around the lift shaft: four slabs, then the corners of the square filled round the circle
  for (const r of rectMinus({ x0: x - R, z0: z - R, x1: x + R, z1: z + R }, { x0: x - S, z0: z - S, x1: x + S, z1: z + S })) city.groundRect(r.x0, r.z0, r.x1, r.z1, 0, GND);
  const NS = 40;
  for (let k = 0; k < NS; k++) {
    const a0 = k / NS * Math.PI * 2, a1 = (k + 1) / NS * Math.PI * 2;
    const sq = (a) => { const c = Math.cos(a), s2 = Math.sin(a), m = S / Math.max(Math.abs(c), Math.abs(s2)); return [x + c * m, 0, z + s2 * m]; };
    const ci = (a, y = 0) => [x + Math.cos(a) * PAD, y, z + Math.sin(a) * PAD];
    b.quad(ci(a1), sq(a1), sq(a0), ci(a0), GND);
    // the shaft below the pad (walls face inwards), dark at the bottom
    b.quad(ci(a0, 0), ci(a0, -12), ci(a1, -12), ci(a1, 0), 0x3a3d42);
    b.tri([x, -12, z], ci(a1, -12), ci(a0, -12), 0x15161a);
    const cr = (a, y) => [x + Math.cos(a) * (PAD - 0.03), y, z + Math.sin(a) * (PAD - 0.03)];
    for (const ry of [-2.4, -5.6, -8.8]) b.quad(cr(a0, ry + 0.14), cr(a0, ry), cr(a1, ry), cr(a1, ry + 0.14), k % 2 ? 0xfff0d8 : 0xff8a1f, F.EMIT);
  }
  // the lift ring: concrete with a yellow/black edge
  const N = 32;
  for (let k = 0; k < N; k++) {
    const a0 = k / N * Math.PI * 2, a1 = (k + 1) / N * Math.PI * 2, P = (a, r, y) => [x + Math.cos(a) * r, y, z + Math.sin(a) * r];
    b.quad(P(a1, 7.6, 0.05), P(a1, 9.5, 0.05), P(a0, 9.5, 0.05), P(a0, 7.6, 0.05), 0x9a968d);
    b.quad(P(a1, 7.1, 0.06), P(a1, 7.6, 0.06), P(a0, 7.6, 0.06), P(a0, 7.1, 0.06), k % 2 ? 0x111111 : 0xffd23f, F.EMIT);
  }
  // fence with a gate where the service road comes in
  const r = B.road, gateSide = r.dir === 'NS' ? (r.to > z ? 'S' : 'N') : (r.to > x ? 'E' : 'W');
  const fence = (x0, z0, x1, z1, side) => {
    const len = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(len / 3);
    for (let k = 0; k <= n; k++) {
      const t = k / n, px = x0 + (x1 - x0) * t, pz = z0 + (z1 - z0) * t;
      if (side === gateSide && Math.abs((side === 'N' || side === 'S' ? px - x : pz - z)) < 7) continue;
      d.box(px, 0, pz, 0.12, 2.6, 0.12, 0x6a6f74, F.METAL);
    }
    const seg = (ax, az, bx, bz) => { d.boxMM(Math.min(ax, bx) - 0.03, 0.2, Math.min(az, bz) - 0.03, Math.max(ax, bx) + 0.03, 2.5, Math.max(az, bz) + 0.03, 0x9aa0a6, F.METAL); city.collider(Math.min(ax, bx) - 0.1, Math.min(az, bz) - 0.1, Math.max(ax, bx) + 0.1, Math.max(az, bz) + 0.1, 2.6, 'wall'); };
    if (side !== gateSide) seg(x0, z0, x1, z1);
    else if (side === 'N' || side === 'S') { seg(x0, z0, x - 7, z1); seg(x + 7, z0, x1, z1); }
    else { seg(x0, z0, x1, z - 7); seg(x0, z + 7, x1, z1); }
  };
  fence(x - R, z - R, x + R, z - R, 'N'); fence(x - R, z + R, x + R, z + R, 'S'); fence(x - R, z - R, x - R, z + R, 'W'); fence(x + R, z - R, x + R, z + R, 'E');
  // gate posts + RESTRICTED sign
  const gx = gateSide === 'E' ? x + R : gateSide === 'W' ? x - R : x, gz = gateSide === 'S' ? z + R : gateSide === 'N' ? z - R : z;
  for (const s of [-1, 1]) { const px = gateSide === 'N' || gateSide === 'S' ? gx + s * 7 : gx, pz = gateSide === 'N' || gateSide === 'S' ? gz : gz + s * 7; b.box(px, 0, pz, 0.6, 3.2, 0.6, 0x3a3f46); city.collider(px - 0.3, pz - 0.3, px + 0.3, pz + 0.3, 3.2, 'pole'); }
  {
    const yaw = { S: 0, N: Math.PI, E: Math.PI / 2, W: -Math.PI / 2 }[gateSide];
    b.push(new THREE.Matrix4().makeTranslation(gx, 0, gz).multiply(new THREE.Matrix4().makeRotationY(yaw)));
    b.box(-9.5, 1.2, 0.2, 4.2, 1.1, 0.08, 0xffffff);
    text(b, 'RESTRICTED', -9.5, 1.55, 0.25, textPx('RESTRICTED', 3.8, 0.5), 0xd62828, 255);
    b.pop();
  }
  // control hut, mast, floodlights, crates under camo nets
  const hx = x + 18, hz = z - 16;
  b.boxMM(hx - 4, 0, hz - 3, hx + 4, 3.2, hz + 3, 0x6b6e66); city.collider(hx - 4, hz - 3, hx + 4, hz + 3, 3.2, 'building');
  b.boxMM(hx - 4.2, 3.2, hz - 3.2, hx + 4.2, 3.45, hz + 3.2, 0x4a4d46);
  d.boxMM(hx - 2, 1.2, hz + 3, hx + 2, 2.2, hz + 3.05, 0x9fd8ff, F.EMIT);
  b.box(x - 22, 0, z - 22, 0.5, 24, 0.5, 0x8a8f96, F.METAL); d.box(x - 22, 24, z - 22, 0.5, 0.5, 0.5, 0xff2020, F.EMIT); city.collider(x - 22.3, z - 22.3, x - 21.7, z - 21.7, 24, 'pole');
  for (const [fx, fz] of [[x - 28, z + 28], [x + 28, z + 28], [x + 28, z - 28]]) { d.box(fx, 0, fz, 0.3, 8, 0.3, 0x8a8f96, F.METAL); d.box(fx, 8, fz, 1.4, 0.5, 0.8, 0xfff6e0, F.EMIT); }
  for (const [cx, cz] of [[x - 20, z + 16], [x - 14, z + 22]]) { b.boxMM(cx - 3, 0, cz - 2, cx + 3, 2.2, cz + 2, 0x5a6a3a); city.collider(cx - 3, cz - 2, cx + 3, cz + 2, 2.2, 'wall'); d.boxMM(cx - 3.5, 2.25, cz - 2.5, cx + 3.5, 2.35, cz + 2.5, 0x4a5a2e); }
}
