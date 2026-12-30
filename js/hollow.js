// The Hollow: Jeffery Equalix's Cold War bunker in the middle of the Everglades (Equalix Part Two).
// Up top: a clearing in the cypress, a decoy hunting shack, floodlights, and two square lids in the ground: the big
// helicopter pad and the lift beside it. Both sink into their shafts (blast doors slide shut over them) and come down
// through the ceiling of B1, the hangar. An elevator links the three floors: B1 Hangar, B2 the Planning Room
// (planning.js: a model of the city, one big screen) and B3 Quarters (your engraved bunk, a kitchen, the armory, servers and
// Jeffery's private office). From chapter 11 on it's your safe house: sleep in your bunk, restock in the armory, and
// if an Equalix job gets you killed you wake up down here. Jeffery's gold helicopter lives on the pad.
// How you get here the first time: chapter 11, "Margin Call" (margin.js, marginscenes.js).
import * as THREE from './three.js';
import { G, bus, dist, rand, clamp, angDiff } from './game.js';
import { GeoBuilder, F } from './models.js';
import { MAT, U } from './render.js';
import { HOLLOW } from './map.js';
import { Character } from './characters.js';
import { box, wall, solid, sign } from './casinobh.js';
import { text, textPx } from './archi.js';
import { WEAPONS } from './weapons.js';
import { glowMat } from './vossbunker.js';
import * as FN from './furniture.js';
import * as K from './inkit.js';
import { buildPlanning, PlanningRoom, SCR } from './planning.js';

const GOLD = 0xd4af37, GOLDS = '#d4af37', HAZ = 0xffc21a, CONC = 0x8d8a82, DARKC = 0x2a2b2e;
const JEFF = { model: 'cit06', paint: [0.93, 0.9, 0.82], paint2: [0.93, 0.9, 0.82], skin: [0.86, 0.66, 0.5] };
const FEDS = ['cit01', 'cit03', 'cit05', 'cit07', 'cit02', 'cit04'];
const fed = (i) => ({ paint: [0.06, 0.08, 0.16], paint2: [0.17, 0.17, 0.19], skin: [[0.86, 0.66, 0.5], [0.55, 0.37, 0.25], [0.93, 0.76, 0.62], [0.7, 0.5, 0.35]][i % 4] });
const you = () => G.save.data.name || 'You';
const J = 'Jeffery Equalix', JP = 'Jeffery Equalix (phone)';
const ease = (k) => k * k * (3 - 2 * k), easeIn = (k) => k * k, easeOut = (k) => 1 - (1 - k) * (1 - k);
const HX = HOLLOW.x, HZ = HOLLOW.z;
const PADC = [HX + HOLLOW.pad[0], HZ + HOLLOW.pad[1]], PADH = HOLLOW.pad[2], PADTOP = 0.04;
const LIFTC = [HX + HOLLOW.lift[0], HZ + HOLLOW.lift[1]], LIFTH = HOLLOW.lift[2];
const DEEP = 10;                                    // how far the lids sink before the cut to the hangar
const UP = 14;                                      // how high above the hangar floor they start coming down
// the three floors, far away from everything (like every interior)
const B1 = { id: 'HOLLOW_B1', label: 'The Hollow · B1 Hangar', ox: 33000, oz: 33000, W: 64, D: 44, H: 12, floor: 0x6e727a, wall: 0xb8b4aa, wf: F.STUCCO, camMax: 9, mood: { sky: 0xf4ead8, amb: 1.25, lamp: 0xffe6c0, pow: 1.8, tint: [1.02, 0.98, 0.94] } };
const B2 = { id: 'HOLLOW_B2', label: 'The Hollow · B2 Planning Room', ox: 33400, oz: 33000, W: 38, D: 28, H: 9, floor: 0x23483d, wall: 0xe4dac4, wf: F.STUCCO, camMax: 6.3, mood: { sky: 0xfff0d6, amb: 1.2, lamp: 0xffdca4, pow: 1.9, tint: [1.02, 0.99, 0.93] } };
const B3 = { id: 'HOLLOW_B3', label: 'The Hollow · B3 Quarters', ox: 33800, oz: 33000, W: 32, D: 24, H: 3.6, floor: 0x9a7452, wall: 0xe6ddcc, wf: F.STUCCO, camMax: 2.9, mood: { sky: 0xffeeda, amb: 1.25, lamp: 0xffd9a8, pow: 1.3, tint: [1.03, 0.98, 0.93] } };
// in the hangar the pad and the lift sit under their shafts, as far apart as up top
const HPAD = [-14, -4], HLIFT = [HPAD[0] + HOLLOW.lift[0] - HOLLOW.pad[0], HPAD[1] + HOLLOW.lift[1] - HOLLOW.pad[1]];
const ELEV = { b1: [30.2, 14, -Math.PI / 2], b2: [0, 12.4, Math.PI], b3: [-14.4, 0, Math.PI / 2] }; // where you step out, facing
const FLOORS = [['b1', '🚁 B1 · Hangar'], ['b2', '🗺️ B2 · Planning Room'], ['b3', '🛏️ B3 · Quarters']];
const SW = 1024, SH = 292;  // the big screen (B2, north wall; where it hangs: planning.js)
const BUNK = [-14.6, -8.6], ARMORY = [-11, 8.4], JSPOT = [-1.4, 3.0];
const lw = (L, x, z) => [L.ox + x, L.oz + z];
const OPEN_ALL = false;  // true = open to everyone (testing), false = it opens with chapter 11

// ---------------------------------------------------------------- little geometry helpers
// a rect minus a rect -> up to 4 rects
function minus(r, h) {
  if (h.x1 <= r.x0 || h.x0 >= r.x1 || h.z1 <= r.z0 || h.z0 >= r.z1) return [r];
  const out = [], zx0 = Math.max(r.z0, h.z0), zx1 = Math.min(r.z1, h.z1);
  if (h.z0 > r.z0) out.push({ x0: r.x0, x1: r.x1, z0: r.z0, z1: h.z0 });
  if (h.z1 < r.z1) out.push({ x0: r.x0, x1: r.x1, z0: h.z1, z1: r.z1 });
  if (h.x0 > r.x0) out.push({ x0: r.x0, x1: h.x0, z0: zx0, z1: zx1 });
  if (h.x1 < r.x1) out.push({ x0: h.x1, x1: r.x1, z0: zx0, z1: zx1 });
  return out;
}
const sq = (c, h) => ({ x0: c[0] - h, x1: c[0] + h, z0: c[1] - h, z1: c[1] + h });
// a lid: the moving square slab (helipad or lift platform), built around its own centre
function lidGeo(h, heli) {
  const b = new GeoBuilder(), w = h * 2 - 0.08;
  b.box(0, -0.5, 0, w, 0.5 + PADTOP, w, heli ? 0x4b4e53 : 0x5a5d62);
  b.box(0, -0.9, 0, w - 0.6, 0.4, w - 0.6, 0x2a2b2e);                          // its underside (seen from below)
  // hazard border
  for (let i = 0; i < 4; i++) {
    const n = Math.floor(w / 1.2);
    for (let k = 0; k < n; k++) {
      const t = -w / 2 + 0.6 + k * 1.2, col = k % 2 ? 0x1a1a1a : HAZ;
      if (i === 0) b.box(t, PADTOP, -w / 2 + 0.25, 1.2, 0.01, 0.5, col); else if (i === 1) b.box(t, PADTOP, w / 2 - 0.25, 1.2, 0.01, 0.5, col);
      else if (i === 2) b.box(-w / 2 + 0.25, PADTOP, t, 0.5, 0.01, 1.2, col); else b.box(w / 2 - 0.25, PADTOP, t, 0.5, 0.01, 1.2, col);
    }
  }
  if (heli) {
    b.cyl(0, PADTOP + 0.002, 0, 6.4, 0.01, 28, 0xf2f2ee); b.cyl(0, PADTOP + 0.004, 0, 5.9, 0.01, 28, 0x3a3c40);
    b.box(-1.6, PADTOP + 0.006, 0, 0.7, 0.01, 4.6, GOLD); b.box(1.6, PADTOP + 0.006, 0, 0.7, 0.01, 4.6, GOLD); b.box(0, PADTOP + 0.006, 0, 2.6, 0.01, 0.7, GOLD);
  } else {
    b.box(0, PADTOP + 0.002, 0, w - 1.8, 0.01, w - 1.8, 0x6a6d72);
    for (let k = -3; k <= 3; k++) b.box(k * 1.1, PADTOP + 0.004, 0, 0.08, 0.01, w - 2.2, 0x55585d);  // tread plate
  }
  return b.build();
}
// the lights round a lid's edge, one mesh per side (they come on one side after another)
function edgeLights(h) {
  const out = [];
  for (let i = 0; i < 4; i++) {
    const b = new GeoBuilder(), w = h * 2 - 0.5;
    for (let k = 0; k <= 6; k++) {
      const t = -w / 2 + k * w / 6;
      const [x, z] = i === 0 ? [t, -w / 2] : i === 1 ? [w / 2, t] : i === 2 ? [-t, w / 2] : [-w / 2, -t];
      b.box(x, PADTOP, z, 0.22, 0.07, 0.22, i % 2 ? 0x7dff9a : 0xfff1b0, F.EMIT);
    }
    const m = new THREE.Mesh(b.build(), MAT.lite); m.visible = true; out.push(m);
  }
  return out;
}
// a blast door half (slides north or south over the shaft)
function doorGeo(h) {
  const b = new GeoBuilder(), w = h * 2;
  b.box(0, 0.0, 0, w - 0.06, 0.08, h - 0.04, 0x4a4c50);
  for (let k = -2; k <= 2; k++) b.box(k * w / 5, 0.08, 0, 0.12, 0.012, h - 0.3, 0x3a3c40);
  b.box(0, 0.08, 0, w - 0.4, 0.012, 0.3, HAZ);
  return b.build();
}

// ---------------------------------------------------------------- up top: the clearing
function buildSurface(scene) {
  const b = new GeoBuilder(), cols = [];
  const W = (lx, lz) => [HX + lx, HZ + lz];
  // the clearing: packed dirt, gravel round the pads
  // (in 1 m strips with the two shafts cut out of them: open holes in the ground, you can look straight down them)
  const R = HOLLOW.r, shafts = [sq(PADC, PADH), sq(LIFTC, LIFTH)], Y0 = 0.018;
  for (let z = -R; z < R; z += 1) {
    const zm = Math.min(Math.abs(z), Math.abs(z + 1)), w = Math.sqrt(Math.max(0, R * R - zm * zm)) * (0.95 + 0.05 * Math.sin(z * 0.7));
    if (w < 0.5) continue;
    let pcs = [{ x0: HX - w, x1: HX + w, z0: HZ + z, z1: HZ + z + 1 }];
    for (const h of shafts) pcs = pcs.flatMap((q) => minus(q, h));
    for (const q of pcs) { b.tri([q.x0, Y0, q.z0], [q.x0, Y0, q.z1], [q.x1, Y0, q.z1], 0x6c6250); b.tri([q.x0, Y0, q.z0], [q.x1, Y0, q.z1], [q.x1, Y0, q.z0], 0x6c6250); }
  }
  // concrete aprons round both shafts (wide enough to hide the doors when they're open)
  for (const [c, h] of [[PADC, PADH], [LIFTC, LIFTH]]) {
    const ap = { x0: c[0] - h - 1.2, x1: c[0] + h + 1.2, z0: c[1] - h * 2 - 0.6, z1: c[1] + h * 2 + 0.6 };
    for (const r of minus(ap, sq(c, h))) b.boxMM(r.x0, 0.02, r.z0, r.x1, 0.1, r.z1, CONC);
    // the shaft below: walls, a band of hazard paint at the top, darkness at the bottom
    const d = DEEP + 4;
    b.boxMM(c[0] - h, -d, c[1] - h - 0.3, c[0] + h, 0.02, c[1] - h, 0x3a3b3e); b.boxMM(c[0] - h, -d, c[1] + h, c[0] + h, 0.02, c[1] + h + 0.3, 0x3a3b3e);
    b.boxMM(c[0] - h - 0.3, -d, c[1] - h, c[0] - h, 0.02, c[1] + h, 0x3a3b3e); b.boxMM(c[0] + h, -d, c[1] - h, c[0] + h + 0.3, 0.02, c[1] + h, 0x3a3b3e);
    for (let y = -1.2; y > -d; y -= 3) { b.boxMM(c[0] - h + 0.01, y - 0.25, c[1] - h + 0.01, c[0] + h - 0.01, y, c[1] - h + 0.03, 0xffe9b0, F.EMIT); b.boxMM(c[0] - h + 0.01, y - 0.25, c[1] + h - 0.03, c[0] + h - 0.01, y, c[1] + h - 0.01, 0xffe9b0, F.EMIT); }
    b.boxMM(c[0] - h, -d - 0.3, c[1] - h, c[0] + h, -d, c[1] + h, 0x0c0c0d);
    // orange beacons on the corners
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const x = c[0] + sx * (h + 0.7), z = c[1] + sz * (h + 0.7); b.cyl(x, 0.1, z, 0.18, 0.5, 8, 0x333333); }
  }
  // the decoy: a rusty hunting shack with a tin roof and a sign
  const [sx, sz] = W(3, -22);
  b.boxMM(sx - 3, 0, sz - 2.3, sx + 3, 2.9, sz + 2.3, 0x6b4a32);
  b.boxMM(sx - 3.4, 2.9, sz - 2.7, sx + 3.4, 3.15, sz + 2.7, 0x7d7b72);
  b.boxMM(sx - 0.6, 0, sz + 2.3, sx + 0.6, 2.1, sz + 2.36, 0x2a1a10); b.boxMM(sx + 1.4, 1.2, sz + 2.3, sx + 2.4, 2.0, sz + 2.36, 0x16242a);
  b.boxMM(sx - 3.2, 0, sz + 2.6, sx - 2.2, 0.5, sz + 3.2, 0x7a6a48); b.boxMM(sx + 2.4, 0, sz + 2.6, sx + 3.4, 0.5, sz + 3.0, 0x7a6a48);
  cols.push([sx - 3, sz - 2.3, sx + 3, sz + 2.3, 3.15]);
  b.push(new THREE.Matrix4().makeTranslation(sx, 0, sz + 2.37));
  b.box(0, 2.25, 0, 4.4, 0.5, 0.05, 0x3a2a18);
  const px = textPx('GLADESTONE HUNTING CLUB', 4.1, 0.34);
  text(b, 'GLADESTONE HUNTING CLUB', 0, 2.33, 0.03, px, 0xe8d8b0, 255);
  b.pop();
  // floodlight masts on the corners of the clearing, an antenna mast, a camo net over the generator and fuel
  const lamps = [];
  for (const [lx, lz] of [[-25, -19], [25, -17], [25, 19], [-24, 20]]) {
    const [x, z] = W(lx, lz);
    b.cyl(x, 0, z, 0.16, 9, 6, 0x5a5d62); b.boxMM(x - 0.7, 8.6, z - 0.4, x + 0.7, 9.3, z + 0.4, 0x2a2b2e); b.boxMM(x - 0.6, 8.55, z - 0.35, x + 0.6, 8.62, z + 0.35, 0xfff3d0, F.EMIT);
    cols.push([x - 0.2, z - 0.2, x + 0.2, z + 0.2, 9]); lamps.push(x, 8.4, z);
  }
  const [ax, az] = W(23, -25);
  b.cyl(ax, 0, az, 0.3, 21, 4, 0x8a8d92, 255, 'y', 0.08); b.boxMM(ax - 1.4, 0, az - 1.4, ax + 1.4, 0.3, az + 1.4, CONC);
  for (let y = 4; y < 20; y += 4) b.boxMM(ax - 0.9, y, az - 0.05, ax + 0.9, y + 0.08, az + 0.05, 0x8a8d92);
  cols.push([ax - 0.4, az - 0.4, ax + 0.4, az + 0.4, 21]);
  const [nx, nz] = W(-27, 15);
  for (const [dx, dz] of [[-5, -5], [5, -5], [5, 5], [-5, 5]]) { b.cyl(nx + dx, 0, nz + dz, 0.08, 3.2, 5, 0x4a3a28); cols.push([nx + dx - 0.12, nz + dz - 0.12, nx + dx + 0.12, nz + dz + 0.12, 3.2]); }
  b.boxMM(nx - 5.6, 3.05, nz - 5.6, nx + 5.6, 3.12, nz + 5.6, 0x4a5a32);
  for (let k = -5; k <= 5; k += 2) b.boxMM(nx + k - 0.4, 2.9, nz - 5.4, nx + k + 0.4, 3.05, nz + 5.4, 0x3d4a2a);
  b.boxMM(nx - 3.4, 0, nz - 1.6, nx - 0.6, 1.5, nz + 0.4, 0x3a4a3a); b.boxMM(nx - 3.2, 1.5, nz - 1.2, nx - 2.6, 2.1, nz - 0.6, 0x2a2a2a);
  b.cyl(nx + 2.2, 0.9, nz + 1.5, 0.9, 4.2, 10, 0x2a2e2a, 255, 'x');
  cols.push([nx - 3.4, nz - 1.6, nx - 0.6, nz + 0.4, 1.5]);
  // sandbags along the shack and a few crates
  for (let k = 0; k < 6; k++) { const [x, z] = W(-6 + k * 1.1, -17.5); b.boxMM(x - 0.5, 0, z - 0.3, x + 0.5, 0.35 + (k % 2) * 0.05, z + 0.3, 0x8a7a58); }
  for (const [lx, lz, s] of [[14, -20, 1.2], [15.4, -20.2, 0.9], [14.4, -18.8, 0.8]]) { const [x, z] = W(lx, lz); b.boxMM(x - s / 2, 0, z - s / 2, x + s / 2, s, z + s / 2, 0x5a4a2a); }
  const mesh = new THREE.Mesh(b.build(), MAT.city); mesh.matrixAutoUpdate = false; mesh.updateMatrix();
  scene.add(mesh);
  for (const [x0, z0, x1, z1, h] of cols) G.city.collider(x0, z0, x1, z1, h, 'wall');
  if (G.city.lampPos) G.city.lampPos.push(...lamps);
  // the shafts go below sea level: keep the sea plane (under the whole map) out of them, like the bases do
  // (the last two slots: bases.js fills them from the front)
  [[PADC, PADH], [LIFTC, LIFTH]].forEach(([c, h], i) => U.uHoles.value[U.uHoles.value.length - 1 - i].set(c[0], c[1], h * 1.45, 0));
  // the moving bits
  const mk = (geo, x, y, z, mat = MAT.city) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); scene.add(m); return m; };
  const S = {};
  S.pad = mk(lidGeo(PADH, true), PADC[0], 0, PADC[1]);
  S.padLights = edgeLights(PADH); for (const m of S.padLights) S.pad.add(m);
  S.lift = mk(lidGeo(LIFTH, false), LIFTC[0], 0, LIFTC[1]);
  S.padDoors = [mk(doorGeo(PADH), PADC[0], 0.0, PADC[1] - PADH * 1.5), mk(doorGeo(PADH), PADC[0], 0.0, PADC[1] + PADH * 1.5)];
  S.liftDoors = [mk(doorGeo(LIFTH), LIFTC[0], 0.0, LIFTC[1] - LIFTH * 1.5), mk(doorGeo(LIFTH), LIFTC[0], 0.0, LIFTC[1] + LIFTH * 1.5)];
  // the beacons' lamps (they flash while a lid moves)
  const bb = new GeoBuilder();
  for (const [c, h] of [[PADC, PADH], [LIFTC, LIFTH]]) for (const [sx2, sz2] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) bb.cyl(c[0] + sx2 * (h + 0.7), 0.6, c[1] + sz2 * (h + 0.7), 0.2, 0.28, 8, 0xff8a1f, F.EMIT);
  S.beacons = mk(bb.build(), 0, 0, 0, MAT.lite); S.beacons.visible = false;
  // a red light on top of the antenna
  const rb = new GeoBuilder(); rb.cyl(ax, 21, az, 0.25, 0.35, 8, 0xff2020, F.EMIT);
  S.red = mk(rb.build(), 0, 0, 0, MAT.lite);
  return S;
}
// where a door half sits: 0 = open (tucked under the apron), 1 = shut over the shaft
function setDoors(doors, c, h, shut) {
  const off = h * 1.5 - shut * h;
  doors[0].position.z = c[1] - off + (shut ? 0 : 0); doors[1].position.z = c[1] + off;
  doors[0].position.y = doors[1].position.y = shut > 0.02 ? 0.03 : 0.0;
}

// ---------------------------------------------------------------- B1: the hangar
const PIH = Math.PI / 2;
const colOf = (L) => (x0, z0, x1, z1, h) => G.city.collider(L.ox + Math.min(x0, x1), L.oz + Math.min(z0, z1), L.ox + Math.max(x0, x1), L.oz + Math.max(z0, z1), h, 'wall', -1);
const FACES = { S: 0, N: Math.PI, E: PIH, W: -PIH };
// the elevator doors, brushed gold in a stone frame, with the floor over them
const liftDoors = (b, x, z, faces, at) => { K.onWall(b, x, z, FACES[faces], () => { K.elevator(b, { w: 2.0, h: 2.45, at, col: 0xd9b45a, frame: 0x2f2a2c, lit: 0xffd77a }); }); };
function buildB1(lv) {
  const L = lv.L, hw = L.W / 2, hd = L.D / 2, H = L.H, col = colOf(L);
  box(lv, -hw, -hd, hw, hd, -0.1, 0.01, L.floor, F.WALK);
  // the ceiling, with the two shafts cut out of it, and the shafts going up to their (shut) tops
  const holes = [sq(HPAD, PADH), sq(HLIFT, LIFTH)];
  let ceil = [{ x0: -hw, x1: hw, z0: -hd, z1: hd }];
  for (const h of holes) ceil = ceil.flatMap((r) => minus(r, h));
  for (const r of ceil) box(lv, r.x0, r.z0, r.x1, r.z1, H, H + 0.3, 0x5a5c64, 255, { bottom: true });
  for (const [c, h] of [[HPAD, PADH], [HLIFT, LIFTH]]) {
    const S = 0x7a7c84;
    box(lv, c[0] - h - 0.3, c[1] - h - 0.3, c[0] + h + 0.3, c[1] - h, H, H + UP + 2, S, F.STUCCO); box(lv, c[0] - h - 0.3, c[1] + h, c[0] + h + 0.3, c[1] + h + 0.3, H, H + UP + 2, S, F.STUCCO);
    box(lv, c[0] - h - 0.3, c[1] - h, c[0] - h, c[1] + h, H, H + UP + 2, S, F.STUCCO); box(lv, c[0] + h, c[1] - h, c[0] + h + 0.3, c[1] + h, H, H + UP + 2, S, F.STUCCO);
    box(lv, c[0] - h, c[1] - h, c[0] + h, c[1] + h, H + UP + 2, H + UP + 2.3, 0x2a2b2e, 255, { bottom: true });
  }
  wall(lv, -hw - 0.4, -hd - 0.4, hw + 0.4, -hd); wall(lv, -hw - 0.4, hd, hw + 0.4, hd + 0.4); wall(lv, -hw - 0.4, -hd, -hw, hd); wall(lv, hw, -hd, hw + 0.4, hd);
  for (let x = 6; x < 26; x += 5) col(x, -hd + 0.4, x + 3.6, -hd + 1.4, 0.95); for (const x of [3.6, 27.5]) col(x - 0.6, -hd + 0.4, x + 0.6, -hd + 1.2, 1.4); for (const z of [-6, -2.4]) col(hw - 2.9, z - 1.3, hw, z + 1.3, 4.6);
  K.inLevel(lv, (b) => {
    const NVY = 0x24384a, STEELC = 0x4a4f5a, inHole = (x, m) => holes.some((h) => x > h.x0 - m && x < h.x1 + m);
    // poured concrete ribs carrying steel trusses, a navy band with a gold line all the way round
    for (let x = -hw + 4; x < hw; x += 8) { for (const s of [-1, 1]) K.onWall(b, x, s * hd, s < 0 ? 0 : Math.PI, () => b.taper(0, 0, 0.4, 1.2, 0.8, H, 0.9, 1.6, 0xcac6ba, F.STUCCO, 0.4)); if (!inHole(x, 0.7)) { b.boxMM(x - 0.12, H - 0.2, -hd, x + 0.12, H, hd, STEELC, F.METAL, { bottom: true }); b.boxMM(x - 0.12, H - 1.4, -hd + 1, x + 0.12, H - 1.25, hd - 1, STEELC, F.METAL, { bottom: true }); for (let z = -hd + 1, k = 0; z < hd - 2; z += 2, k++) { const p = [x, H - 1.32, k % 2 ? z : z + 2], q = [x, H - 0.1, k % 2 ? z + 2 : z], w = 0.05; b.quad([x - w, p[1], p[2]], [x + w, p[1], p[2]], [x + w, q[1], q[2]], [x - w, q[1], q[2]], STEELC, F.METAL); b.quad([x - w, q[1], q[2]], [x + w, q[1], q[2]], [x + w, p[1], p[2]], [x - w, p[1], p[2]], STEELC, F.METAL); } } }
    for (const s of [-1, 1]) { for (const [x, z, a, w] of [[0, s * hd, s < 0 ? 0 : Math.PI, L.W], [s * hw, 0, -s * PIH, L.D]]) K.onWall(b, x, z, a, () => { b.boxMM(-w / 2, 0, 0, w / 2, 2.6, 0.03, NVY, F.STUCCO); b.boxMM(-w / 2, 2.6, 0, w / 2, 2.72, 0.05, GOLD, F.METAL); b.boxMM(-w / 2, 0, 0, w / 2, 0.24, 0.06, 0x1a1c22); }); for (let z = -hd + 5; z < hd; z += 8.6) K.onWall(b, s * hw, z, -s * PIH, () => b.taper(0, 0, 0.4, 1.2, 0.8, H, 0.9, 1.6, 0xcac6ba, F.STUCCO, 0.4)); }
    // the two shafts: rails in the corners, ladders, rings of light going up
    for (const [c, h] of [[HPAD, PADH], [HLIFT, LIFTH]]) { for (const sx of [-1, 1]) for (const sz of [-1, 1]) { b.boxMM(c[0] + sx * h - (sx > 0 ? 0.35 : 0), H - 0.3, c[1] + sz * h - (sz > 0 ? 0.35 : 0), c[0] + sx * h + (sx > 0 ? 0 : 0.35), H + UP + 2, c[1] + sz * h + (sz > 0 ? 0 : 0.35), 0x5a5f6a, F.METAL, { bottom: true }); }
      for (let y = H + 1.5; y < H + UP; y += 3) for (const [x0, z0, x1, z1] of [[-h, -h, h, -h + 0.05], [-h, h - 0.05, h, h], [-h, -h, -h + 0.05, h], [h - 0.05, -h, h, h]]) b.boxMM(c[0] + x0, y, c[1] + z0, c[0] + x1, y + 0.16, c[1] + z1, 0xffe0a0, F.EMIT);
      for (const [x0, z0, x1, z1] of [[-h - 0.35, -h - 0.35, h + 0.35, -h], [-h - 0.35, h, h + 0.35, h + 0.35], [-h - 0.35, -h, -h, h], [h, -h, h + 0.35, h]]) b.boxMM(c[0] + x0, H - 0.35, c[1] + z0, c[0] + x1, H + 0.05, c[1] + z1, HAZ, 255, { bottom: true });
      K.hazard(b, c[0] - h - 0.8, c[1] - h - 0.8, c[0] + h + 0.8, c[1] - h - 0.05, 0.02); K.hazard(b, c[0] - h - 0.8, c[1] + h + 0.05, c[0] + h + 0.8, c[1] + h + 0.8, 0.02); for (const s of [-1, 1]) K.floor(b, c[0] + s * (h + 0.42) - 0.38, c[1] - h - 0.05, c[0] + s * (h + 0.42) + 0.38, c[1] + h + 0.05, 0.02, HAZ); }
    // taxi lines, the parking bays with their numbers, the floor letters
    K.floor(b, -28, 6.2, 28, 6.5, 0.022, HAZ); K.floor(b, -28, 9.0, 28, hd - 0.6, 0.014, 0x565a64, F.ASPH); for (let k = 0; k <= 7; k++) K.floor(b, -28 + k * 8 - 0.09, 9, -28 + k * 8 + 0.09, hd - 0.6, 0.022, 0xf4f1ea); K.floor(b, -28, 8.9, 28, 9.08, 0.022, 0xf4f1ea);
    for (let k = 0; k < 7; k++) { K.onWall(b, -24 + k * 8, hd, Math.PI, () => { K.word(b, `${7 - k}`.replace(/^/, '0'), 0, 1.2, 0.05, 1.4, 0.9, 0xf4f1ea, false, 1); b.boxMM(-1.1, 0.35, 0.03, 1.1, 0.6, 0.18, HAZ, F.RUBBER); b.boxMM(-2.4, 3.3, 0.02, 2.4, 3.38, 0.1, 0xffe6b8, F.EMIT); }); for (const s of [-1, 1]) FN.rbox(b, -24 + k * 8 + s * 1.1 - 0.4, 0, 19.9, -24 + k * 8 + s * 1.1 + 0.4, 0.12, 20.15, 0.03, HAZ, F.RUBBER); }
    // the north wall: the name in gold, a mural of a sun coming up over the cypress
    K.onWall(b, 0, -hd, 0, () => { b.boxMM(-29, 3.2, 0, -7, 9.8, 0.06, 0x2a4a5a); for (let k = 0; k < 14; k++) { const a = k / 14 * Math.PI, c = Math.cos(a), s = Math.sin(a), r0 = 2.2, r1 = 4.6; b.quad([-18 + c * r0 + s * 0.12, 4.2 + s * r0 - c * 0.12, 0.08], [-18 + c * r1 + s * 0.3, 4.2 + s * r1 - c * 0.3, 0.08], [-18 + c * r1 - s * 0.3, 4.2 + s * r1 + c * 0.3, 0.08], [-18 + c * r0 - s * 0.12, 4.2 + s * r0 + c * 0.12, 0.08], k % 2 ? 0xe8a04a : 0xd9b45a); } b.cyl(-18, 4.2, 0.06, 2.0, 0.03, 48, 0xf2b85a, 255, 'z'); b.boxMM(-29, 3.2, 0.09, -7, 4.2, 0.11, 0x1f3a34); for (let k = 0; k < 15; k++) { const x = -28.2 + k * 1.48, h = 1.4 + ((k * 7) % 5) * 0.42; b.boxMM(x - 0.07, 4.1, 0.09, x + 0.07, 4.2 + h, 0.12, 0x16302c); b.sphere(x, 4.3 + h, 0.1, 0.62, 0.4, 0.03, 12, 8, 0x1f4a3c); } K.word(b, 'THE HOLLOW', 7.5, 6.6, 0.12, 22, 2.0, GOLD, false, 2); b.boxMM(-3, 6.1, 0.03, 18.4, 6.2, 0.1, 0xffd77a, F.EMIT); K.word(b, 'B1 · HANGAR', 7.5, 5.2, 0.05, 9, 0.6, 0x3a3f4a, false, 1); K.word(b, 'NOBODY KNOWS WE ARE HERE', 7.5, 4.35, 0.05, 11, 0.36, 0x6a6c74, false, 1); });
    // the workshop: benches under tool boards, red chests, a two-post lift, tyres, a compressor
    for (let x = 6, k = 0; x < 26; x += 5, k++) K.onWall(b, x + 1.8, -hd, 0, () => { FN.rbox(b, -1.8, 0.86, 0.4, 1.8, 0.96, 1.4, 0.02, 0x9a7048, F.WOOD); for (const s of [-1.7, 0, 1.7]) for (const z of [0.5, 1.3]) b.boxMM(s - 0.05, 0, z - 0.05, s + 0.05, 0.86, z + 0.05, STEELC, F.METAL); b.boxMM(-1.75, 0.3, 0.45, 1.75, 0.35, 1.35, STEELC, F.METAL); b.boxMM(-1.75, 1.2, 0.03, 1.75, 2.5, 0.08, 0x3a3f4a); for (let i = 0; i < 9; i++) { const q = -1.55 + i * 0.38, h = 0.24 + ((i * 5 + k * 3) % 4) * 0.12; b.boxMM(q, 2.3 - h, 0.08, q + 0.06, 2.3, 0.12, [0xc3c8ce, 0xc4232b, 0x2f6fde][(i + k) % 3], F.METAL); b.boxMM(q - 0.05, 2.22, 0.08, q + 0.11, 2.32, 0.13, 0xb4b9c0, F.METAL); } if (k % 2) { FN.rbox(b, -0.9, 0.96, 0.6, -0.1, 1.3, 1.1, 0.06, 0x7a828c, F.METAL); b.cyl(-0.5, 1.3, 0.85, 0.16, 0.18, 16, 0x5a5f6a, F.METAL); } else { FN.rbox(b, 0.3, 0.96, 0.6, 1.0, 1.14, 1.05, 0.04, 0xc4232b, F.METAL); b.cyl(-0.8, 0.96, 0.85, 0.12, 0.2, 14, 0x2a6a9a); } b.boxMM(-1.6, 2.66, 0.2, 1.6, 2.7, 0.3, 0xfff1d8, F.EMIT, { bottom: true }); });
    for (const x of [3.6, 27.5]) K.onWall(b, x, -hd, 0, () => { FN.rbox(b, -0.6, 0.1, 0.4, 0.6, 1.4, 1.2, 0.05, 0xc4332b, F.METAL); for (let k = 0; k < 5; k++) { b.boxMM(-0.54, 0.16 + k * 0.24, 1.2, 0.54, 0.37 + k * 0.24, 1.225, 0xd9453a, F.METAL); b.boxMM(-0.4, 0.3 + k * 0.24, 1.225, 0.4, 0.33 + k * 0.24, 1.25, 0xc3c8ce, F.METAL); } });
    for (let k = 0; k < 4; k++) { b.cyl(30, k * 0.27, -15, 0.42, 0.25, 26, 0x17171b, F.RUBBER); b.cyl(30, k * 0.27 + 0.02, -15, 0.22, 0.24, 18, 0x9aa0a8, F.METAL); } K.floor(b, 18.6, -18.6, 24.6, -11.4, 0.02, 0x4a4f5a, F.ASPH); for (const x of [20.1, 23.1]) { FN.rbox(b, x - 0.16, 0, -14.9, x + 0.16, 3.5, -14.1, 0.04, 0x2f6a9a, F.METAL); b.boxMM(x - 0.4, 0, -15.1, x + 0.4, 0.06, -13.9, 0x2f6a9a, F.METAL); for (const s of [-1, 1]) b.boxMM(Math.min(x, x + (21.6 - x) * 0.7), 0.16, -14.5 + s * 0.8 - 0.06, Math.max(x, x + (21.6 - x) * 0.7), 0.26, -14.5 + s * 0.8 + 0.06, HAZ, F.METAL); } b.boxMM(20.1, 3.4, -14.7, 23.1, 3.6, -14.3, 0x2f6a9a, F.METAL);
    // the fuel: two polished tanks in a bund, pipes to a pump
    for (const z of [-6, -2.4]) { const x = hw - 1.6; b.cyl(x, 0.3, z, 1.25, 3.9, 40, 0xe9e5da, 255); b.sphere(x, 4.2, z, 1.25, 0.45, 1.25, 28, 10, 0xe9e5da); for (const y of [0.9, 2.2, 3.6]) b.cyl(x, y, z, 1.28, 0.08, 40, 0xb4b9c0, F.METAL); for (let k = 0; k < 4; k++) b.boxMM(x - 1.05 + k * 0.62, 0, z - 0.1, x - 0.9 + k * 0.62, 0.3, z + 0.1, STEELC, F.METAL); b.boxMM(x - 1.3, 2.5, z - 0.5, x - 1.22, 3.3, z + 0.5, HAZ); K.onWall(b, x - 1.31, z, -PIH, () => { K.word(b, 'JET A-1', 0, 2.78, 0.02, 0.9, 0.24, 0x1a1a1e, false, 1); }); } K.pipe(b, 'z', -7.4, 1, 0.6, hw - 0.4, 0.1, 0xc4232b); FN.rbox(b, hw - 1.1, 0, 0.0, hw - 0.4, 1.5, 0.9, 0.05, 0xc4332b, F.METAL); K.onWall(b, hw - 1.11, 0.45, -PIH, () => { b.boxMM(-0.3, 0.95, 0, 0.3, 1.35, 0.02, 0x14161a); K.word(b, '0420', 0, 1.06, 0.025, 0.5, 0.18, 0x7dff9a); });
    // the watch room up on the west wall, behind glass, lamps on, and a catwalk under it
    K.onWall(b, -hw, -6, PIH, () => { FN.rbox(b, -8, 4.6, 0, 8, 5.0, 2.4, 0.05, STEELC, F.METAL); FN.rbox(b, -8, 8.2, 0, 8, 8.6, 2.4, 0.05, STEELC, F.METAL); b.boxMM(-7.9, 5, 0.03, 7.9, 8.2, 0.08, 0x3a5a6a); K.glass(b, -8, 5.0, 2.34, 8, 8.2, 2.4); for (let k = 0; k <= 8; k++) b.boxMM(-8 + k * 2 - 0.05, 5, 2.3, -8 + k * 2 + 0.05, 8.2, 2.44, STEELC, F.METAL); for (let k = 0; k < 6; k++) K.monitor(b, -6 + k * 2.4, 6.0, 0.12, 1.9, 1.1, k); b.boxMM(-7.6, 8.12, 1, 7.6, 8.18, 1.2, 0xfff1d8, F.EMIT, { bottom: true }); K.word(b, 'WATCH', 0, 4.68, 2.42, 2, 0.24, 0xffd77a); b.boxMM(-10, 4.4, 2.4, 10, 4.52, 3.6, 0x6a6f7a, F.METAL); K.rail(b, -10, 3.55, 10, 3.55, 5.5, 5.56, 0.03, HAZ, F.METAL); for (let k = 0; k <= 10; k++) b.boxMM(-10 + k * 2 - 0.03, 4.52, 3.52, -10 + k * 2 + 0.03, 5.5, 3.58, HAZ, F.METAL); for (const x of [-9, -3, 3, 9]) b.boxMM(x - 0.1, 0, 3.0, x + 0.1, 4.4, 3.2, STEELC, F.METAL); });
    for (const z of [-7, 5]) K.pallet(b, 28.6, z + 16.6, 0.1, 1); K.duct(b, 'x', -31, 31, 9.6, -18.6, 1.3, 0.9); K.duct(b, 'x', -31, 31, 9.6, 18.6, 1.3, 0.9); K.pipe(b, 'x', -31, 31, 8.8, -20.9, 0.14, 0xc4232b); K.pipe(b, 'x', -31, 31, 8.8, 20.9, 0.1, 0x4a7ac8); K.onWall(b, hw, 8, -PIH, () => { K.extinguisher(b, -2); K.noticeBoard(b, 1.8, 1.2, 1.1); }); K.onWall(b, hw, 14, -PIH, () => K.plate(b, 'ELEVATOR', 3.3, 2.6, 0.44, 0xffd77a, 0x1a1c22));
    liftDoors(b, hw, 14, 'W', 'B1');
    for (const x of [-26, 14, 26]) for (const z of [-12, 10]) { b.cyl(x, H - 2.2, z, 0.9, 0.55, 28, 0x2a2d34, F.METAL, 'y', 0.25); b.cyl(x, H - 2.22, z, 0.8, 0.03, 28, 0xfff1d8, F.EMIT); b.cyl(x, H - 1.65, z, 0.03, 1.65, 8, 0x2a2d34, F.METAL); lv.lights.push(L.ox + x, H - 2.6, L.oz + z); }
    lv.lights.push(L.ox - 14, H - 3, L.oz + 12, L.ox - 2, H - 3, L.oz + 12, L.ox - 14, H - 2, L.oz - 4, L.ox + 3.5, H - 2, L.oz - 14);
  });
}

// ---------------------------------------------------------------- B3: quarters
function buildB3(lv, name) {
  const L = lv.L, hw = L.W / 2, hd = L.D / 2, H = L.H, col = colOf(L), PW = 0xeee4d2;
  box(lv, -hw, -hd, hw, hd, -0.1, 0.01, L.floor, F.WOOD); box(lv, -hw, -hd, hw, hd, H, H + 0.2, 0xf6f0e4, 255, { bottom: true });
  wall(lv, -hw - 0.4, -hd - 0.4, hw + 0.4, -hd); wall(lv, -hw - 0.4, hd, hw + 0.4, hd + 0.4); wall(lv, -hw - 0.4, -hd, -hw, hd); wall(lv, hw, -hd, hw + 0.4, hd);
  // partitions with doorways (a lintel over each)
  const part = (z, gaps) => { let x = -hw; for (const [g0, g1] of gaps) { wall(lv, x, z - 0.1, g0, z + 0.1, PW); box(lv, g0, z - 0.1, g1, z + 0.1, 2.4, H, PW, F.STUCCO, { bottom: true }); x = g1; } wall(lv, x, z - 0.1, hw, z + 0.1, PW); };
  part(-2, [[-11, -9.4], [5, 6.6]]); part(2, [[-12, -10.4], [-2, -0.4], [9, 10.6]]);
  wall(lv, -4.1, -hd, -3.9, -2.1, PW); wall(lv, -6.1, 2.1, -5.9, hd, PW); wall(lv, 3.9, 2.1, 4.1, hd, PW);
  for (let i = 0; i < 4; i++) col(-15.6 + i * 2.9, -11.8, -13.7 + i * 2.9, -9.6, 0.45); col(-hw + 0.1, -7.6, -hw + 0.7, -2.7, 1.9); for (const c of [[6, -11.9, 14, -11.1, 0.92], [14.4, -11.9, 15.8, -10.8, 2.0], [7.4, -7.2, 10.6, -5.8, 0.76], [-3, -5.4, 2, -4.4, 0.45], [-11.8, 9.6, -9.8, 10.6, 0.9], [-15.3, 5.6, -13.1, 7.6, 0.7], [-5.2, 5, 3.2, 6, 2.4], [-5.2, 8.6, 3.2, 9.6, 2.4], [8, 8.4, 12, 9.4, 0.78], [13, 2.3, 15.6, 3.0, 1.9]]) col(...c);
  K.inLevel(lv, (b) => {
    const WAL = 0x7a4c32, NVY = 0x2f4a5e, OX = 0x7a2f38;
    // every doorway gets a walnut frame and a brass number; every room its own floor
    for (const [x, z, n, w] of [[-10.2, -2, 'BUNKS', 1.6], [5.8, -2, 'KITCHEN', 1.6], [-11.2, 2, 'ARMORY', 1.6], [-1.2, 2, 'SERVERS', 1.6], [9.8, 2, 'J. EQUALIX', 1.6]]) for (const a of [0, Math.PI]) K.onWall(b, x, z + (a ? -0.1 : 0.1), a, () => { for (const s of [-1, 1]) FN.rbox(b, s * (w / 2 + 0.06) - 0.08, 0, -0.1, s * (w / 2 + 0.06) + 0.08, 2.44, 0.04, 0.015, WAL, F.WOOD); FN.rbox(b, -w / 2 - 0.14, 2.36, -0.1, w / 2 + 0.14, 2.5, 0.04, 0.015, WAL, F.WOOD); if (a ? z > 0 : z < 0) { b.boxMM(-0.75, 2.62, 0, 0.75, 2.94, 0.03, GOLD, F.METAL); K.word(b, n, 0, 2.71, 0.036, 1.3, 0.14, 0x1c1a20, false, 1); } });
    // the hall: a long runner, wainscot, sconces, framed charts
    K.floor(b, -hw, -1.9, hw, 1.9, 0.014, 0xcabfa8, F.STONE); FN.rug(b, 0, 0.018, 0, 0, 27, 1.9, OX, GOLD);
    for (const [z, a, runs] of [[-1.9, 0, [[-hw, -11.2], [-9.2, 4.8], [6.8, hw]]], [1.9, Math.PI, [[-hw, -12.2], [-10.2, -2.2], [-0.2, 8.8], [10.8, hw]]]]) for (const [p, q] of runs) K.onWall(b, (p + q) / 2, z, a, () => K.wainscot(b, q - p, 1.1, NVY, GOLD)); for (const [x, z, a, s] of [[-3, -1.9, 0, 2], [11, -1.9, 0, 5], [3.6, 1.9, Math.PI, 1], [-6.4, 1.9, Math.PI, 4], [1.6, -1.9, 0, 6]]) K.onWall(b, x, z, a, () => { FN.art(b, 0, 1.35, 0.04, 0, 1.5, 1.05, s); b.boxMM(-0.4, 2.5, 0.05, 0.4, 2.54, 0.16, 0xffe2b0, F.EMIT, { bottom: true }); }); K.onWall(b, hw, 0, -PIH, () => { b.boxMM(-1.9, 0, 0, 1.9, H, 0.04, NVY, F.STUCCO); K.word(b, 'B3', 0, 1.7, 0.05, 2, 1.1, GOLD, false, 2); K.word(b, 'QUARTERS', 0, 1.25, 0.05, 2.2, 0.24, 0xf6efe0, false, 1); }); for (const x of [-13.6, 14.6]) FN.plant(b, x, 0, x < 0 ? 1.3 : -1.2, { kind: 1, h: 1 });
    // the bunk room: four proper beds, lockers, a stove-warm rug
    K.floor(b, -hw, -hd, -4.1, -2.1, 0.013, 0x5a6a72, F.CARPET); FN.rug(b, -9.8, 0.018, -6.2, 0, 6, 3.4, 0x3f5a6a, 0xc9a75a); for (let i = 0; i < 4; i++) { const x = -14.65 + i * 2.9; FN.bed(b, x, 0, -10.7, 0, { w: 1.9, l: 2.2, col: i ? NVY : OX }); if (i < 3) FN.nightstand(b, x + 1.45, 0, -11.6, 0, WAL); if (i < 3) FN.tableLamp(b, x + 1.45, 0.5, -11.6); } K.onWall(b, -hw, -5.2, PIH, () => K.lockers(b, 10, 0x4a6a72, 1.95, true)); K.onWall(b, -10, -hd, 0, () => { b.boxMM(-5.9, 0, 0, 5.9, 1.4, 0.03, NVY, F.WOOD); b.boxMM(-5.9, 1.4, 0, 5.9, 1.46, 0.06, GOLD, F.METAL); }); K.onWall(b, -14.65, -hd, 0, () => { FN.rbox(b, -0.95, 1.6, 0.02, 0.95, 2.0, 0.07, 0.02, GOLD, F.METAL); K.word(b, String(name || 'YOU').toUpperCase().slice(0, 18), 0, 1.72, 0.076, 1.7, 0.18, 0x1c1408, false, 2); }); K.onWall(b, -4.1, -7, -PIH, () => { FN.art(b, 0, 1.3, 0.04, 0, 1.8, 1.2, 3); K.clock(b, -2.6, 2.3, 0.22); }); FN.chair(b, -6, 0, -4, 0.6); FN.table(b, -7.4, 0, -4.2, 0, { round: true, w: 0.9 });
    // the kitchen and lounge
    K.checker(b, 5.6, -hd, hw, -7.6, 0.6, 0xe9e2d2, 0xcfd8d2, F.STONE, 0.013); FN.kitchen(b, 10.9, 0, -11.65, 0, 9.8, { col: NVY, upper: 0xeee4d2, top: 0xe9e2d6 }); FN.table(b, 9, 0, -6.5, 0, { w: 3.2, d: 1.4, col: WAL }); for (const x of [7.9, 9, 10.1]) { FN.chair(b, x, 0, -7.6, 0, OX); FN.chair(b, x, 0, -5.4, Math.PI, OX); } FN.pendant(b, 8.1, H, -6.5, 1.3, GOLD, 0.24); FN.pendant(b, 9.9, H, -6.5, 1.3, GOLD, 0.24); FN.rug(b, -0.5, 0.018, -7.4, 0, 5.6, 4.6, 0xc8a878, 0x7a4c32); FN.sofa(b, -0.5, 0, -4.9, Math.PI, { w: 5, d: 1.0, col: 0x9a5a3a, pillow: 0xe9c88a }); FN.table(b, -0.5, 0, -7.2, 0, { w: 1.6, d: 0.7, h: 0.4, col: WAL }); FN.tvUnit(b, -0.5, 0, -hd + 0.24, 0, { w: 4, tv: 3.2, col: WAL }); FN.shelf(b, -3.7, 0, -8.6, PIH, { w: 2.4, h: 2.2, col: WAL }); FN.plant(b, 3.6, 0, -11.2, { kind: 2, h: 1.9 }); FN.floorLamp(b, 3.2, 0, -4.4, -0.8); FN.armchair(b, 3.4, 0, -8.2, -PIH, { col: NVY });
    // the armory: gun walls, a workbench in the middle, crates
    K.floor(b, -hw, 2.1, -6.1, hd, 0.013, 0x4a4c54, F.RUBBER); K.onWall(b, -11, hd, Math.PI, () => { for (const x of [-3.4, -1.13, 1.13, 3.4]) { b.push(new THREE.Matrix4().makeTranslation(x, 0, 0)); K.gunWall(b, 2.2, 0.95); b.pop(); } b.boxMM(-4.6, 2.2, 0.05, 4.6, 2.26, 0.16, 0xffe2b0, F.EMIT); K.plate(b, 'ARMORY', 2.6, 2.6, 0.42, 0xffffff, 0x8a2a22); }); FN.rbox(b, -11.8, 0.8, 9.6, -9.8, 0.9, 10.6, 0.02, WAL, F.WOOD); FN.rbox(b, -11.7, 0, 9.7, -9.9, 0.8, 10.5, 0.03, 0x3a3f4a, F.METAL); for (const [x, z, a] of [[-14.7, 6.1, 0], [-13.7, 6.3, 0.1], [-14.3, 7.1, 0.05]]) K.crate(b, x, 0, z, a, 0.95, 0.42, 0.7, 0x5a6a42); K.crate(b, -14.4, 0.43, 6.4, 0.3, 0.9, 0.36, 0.6, 0x4a5a3a); K.onWall(b, -hw, 9, PIH, () => K.lockers(b, 6, 0x4a5a42, 2.0)); K.onWall(b, -6.1, 7, -PIH, () => { K.panelBox(b, -2, 1.1); K.extinguisher(b, 2); });
    // the servers: two rows behind a glass front, cold light
    K.floor(b, -5.9, 2.1, 3.9, hd, 0.013, 0x3a4450, F.METAL); for (const z of [5.5, 9.1]) FN.at(b, -1, 0, z, PIH, () => K.rackRow(b, 0, -4.2, 4.2, 1.0, 2.4, 0x3dff8b, 0x5fb0ff, z | 0)); K.tray(b, 'x', -5.8, 3.8, 3.0, 5.5); K.tray(b, 'x', -5.8, 3.8, 3.0, 9.1); K.onWall(b, -1, hd, Math.PI, () => { for (const x of [-3, 0, 3]) K.ventGrate(b, x, 2.2, 2.2, 0.8); b.boxMM(-4.8, 1.0, 0, 4.8, 1.05, 0.05, 0x5fb0ff, F.EMIT); });
    // Jeffery's office: oxblood and gold, a desk to be feared at, a lit whisky wall, the big picture
    FN.rug(b, 10, 0.018, 7.4, 0, 8.4, 6.6, OX, GOLD); for (const [x, z, a, w] of [[hw, 7, -PIH, 9.8], [10, hd, Math.PI, 11.8], [4.1, 7, PIH, 9.8]]) K.onWall(b, x, z, a, () => { K.wainscot(b, w, 1.3, WAL, GOLD); b.boxMM(-w / 2, 1.3, 0, w / 2, H, 0.02, 0x4a5f52, F.CLOTH); }); FN.rbox(b, 8, 0.7, 8.4, 12, 0.8, 9.4, 0.03, 0x1c1a20, F.STONE); FN.rbox(b, 7.95, 0.72, 8.35, 12.05, 0.76, 9.45, 0.02, GOLD, F.METAL); for (const s of [-1, 1]) FN.rbox(b, 10 + s * 1.5 - 0.4, 0, 8.5, 10 + s * 1.5 + 0.4, 0.7, 9.3, 0.04, WAL, F.WOOD); b.boxMM(8.3, 0.1, 8.55, 11.7, 0.6, 8.62, WAL, F.WOOD); FN.officeChair(b, 10, 0, 10.2, Math.PI, 0xf2efe8); FN.tableLamp(b, 8.5, 0.8, 8.9); FN.at(b, 10.7, 0, 8.85, 0, () => K.monitor(b, 0, 0.9, 0, 0.7, 0.42, 2)); for (const x of [8.8, 11.2]) FN.armchair(b, x, 0, 6.6, 0, { col: 0xe9e2d6 }); K.onWall(b, 10, hd, Math.PI, () => { FN.art(b, 0, 1.55, 0.05, 0, 3.4, 1.7, 7); for (const s of [-1, 1]) FN.at(b, s * 3.6, 0, 0.2, 0, () => FN.shelf(b, 0, 0, 0, 0, { w: 2.2, h: 2.6, col: WAL, seed: s + 2 })); }); FN.rbox(b, 13, 0, 2.3, 15.6, 2.5, 2.62, 0.03, WAL, F.WOOD); FN.rbox(b, 13, 0, 2.3, 15.6, 0.95, 3.0, 0.03, WAL, F.WOOD); for (let r = 0; r < 3; r++) { b.boxMM(13.1, 1.15 + r * 0.42, 2.62, 15.5, 1.18 + r * 0.42, 2.9, GOLD, F.METAL); b.boxMM(13.1, 1.12 + r * 0.42, 2.63, 15.5, 1.15 + r * 0.42, 2.66, 0xffc070, F.EMIT); for (let k = 0; k < 9; k++) { const x = 13.25 + k * 0.26, h = 0.2 + ((k + r) % 3) * 0.04; b.cyl(x, 1.18 + r * 0.42, 2.78, 0.045, h, 12, [0xb8621e, 0x8a3a14, 0x2f6a4a, 0xd9b45a][(k * 3 + r) % 4], F.GLASS); b.cyl(x, 1.18 + r * 0.42 + h, 2.78, 0.018, 0.07, 8, 0x1c1a20); } } FN.plant(b, 5, 0, 11, { kind: 2, h: 2.1 }); liftDoors(b, -hw, 0, 'E', 'B3');
    for (const [x, z] of [[-13, -7], [-8, -7], [0, -8], [6, -4], [-11, 7], [-3.4, 7.3], [1.4, 7.3], [7.4, 6], [12.6, 6], [-12, 0], [-4, 0], [4, 0], [12, 0]]) K.troffer(b, x, H, z, 1.1, 0.36, 0xffecd0); for (const [x, z] of [[-10, -7], [0, -7], [9, -7], [-11, 7], [-1, 7], [10, 7], [-8, 0], [8, 0]]) lv.lights.push(L.ox + x, H - 0.5, L.oz + z);
  });
}

// ---------------------------------------------------------------- the giant screen
function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
function ticker(c, t, items, col = '#ffd77a') {
  c.fillStyle = '#07080a'; c.fillRect(0, SH - 30, SW, 30);
  c.fillStyle = col; c.fillRect(0, SH - 30, SW, 2);
  c.font = '600 20px "Barlow Condensed", "Arial Narrow", sans-serif'; c.fillStyle = '#e9e4d6'; c.textBaseline = 'middle';
  const s = items.join('   ◆   ') + '   ◆   ', w = c.measureText(s).width, off = (t * 70) % w;
  c.fillText(s, -off, SH - 14); c.fillText(s, w - off, SH - 14);
}
function portrait(c, x, y, s, suit, skin, hair) {
  c.fillStyle = suit; c.beginPath(); c.ellipse(x, y + s * 1.25, s * 0.95, s * 0.6, 0, Math.PI, 0); c.fill();
  c.fillStyle = '#f2f2f2'; c.beginPath(); c.moveTo(x - s * 0.16, y + s * 0.68); c.lineTo(x, y + s * 1.0); c.lineTo(x + s * 0.16, y + s * 0.68); c.fill();
  c.fillStyle = skin; c.beginPath(); c.ellipse(x, y + s * 0.25, s * 0.36, s * 0.46, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = hair; c.beginPath(); c.ellipse(x, y - s * 0.1, s * 0.38, s * 0.2, 0, Math.PI, 0); c.fill();
}
export const SLIDES = {};
function drawScreen(c, kind, t, k = 0) {
  c.save();
  c.fillStyle = '#000'; c.fillRect(0, 0, SW, SH);
  c.textAlign = 'center'; c.textBaseline = 'middle';
  if (kind === 'off') { c.restore(); return; }
  if (SLIDES[kind]) { SLIDES[kind](c, t, k); c.restore(); return; } // later chapters' slides (hollow2.js)
  if (kind === 'boot') {
    const g = c.createRadialGradient(SW / 2, SH / 2, 10, SW / 2, SH / 2, SW / 2); g.addColorStop(0, '#16120a'); g.addColorStop(1, '#000'); c.fillStyle = g; c.fillRect(0, 0, SW, SH);
    c.shadowColor = '#ffcf5a'; c.shadowBlur = 30 * k; c.fillStyle = `rgba(255,215,122,${Math.min(1, k * 1.6)})`; c.font = '900 92px Georgia, serif'; c.fillText('EQUALIX', SW / 2, SH / 2 - 26);
    c.shadowBlur = 0; c.font = '16px Helvetica, Arial, sans-serif'; c.fillStyle = '#9a8f78'; c.fillText('THE HOLLOW  ·  SECURE TERMINAL  ·  NODE 01', SW / 2, SH / 2 + 34);
    c.fillStyle = '#2a2418'; c.fillRect(SW / 2 - 180, SH / 2 + 62, 360, 6); c.fillStyle = GOLDS; c.fillRect(SW / 2 - 180, SH / 2 + 62, 360 * clamp(k, 0, 1), 6);
    if (Math.floor(t * 3) % 2 && k < 1) { c.fillStyle = '#ffd77a'; c.font = '13px Helvetica'; c.fillText('ESTABLISHING UPLINK…', SW / 2, SH / 2 + 88); }
  } else if (kind === 'news') {
    c.fillStyle = '#0b1524'; c.fillRect(0, 0, SW, SH);
    // the tower, police lights at its feet
    c.fillStyle = '#1a2436'; c.fillRect(700, 40, 120, 222); c.fillStyle = '#d4af37'; c.fillRect(700, 30, 120, 12); c.fillRect(740, 4, 40, 28);
    for (let r = 0; r < 18; r++) for (let q = 0; q < 6; q++) { c.fillStyle = (r * 7 + q * 3) % 5 ? '#2a3a56' : '#ffe9a0'; c.fillRect(706 + q * 19, 50 + r * 11.5, 12, 6); }
    for (let i = 0; i < 6; i++) { c.fillStyle = (Math.floor(t * 6) + i) % 2 ? '#ff2a2a' : '#2a6bff'; c.beginPath(); c.arc(640 + i * 50, 250, 10, 0, Math.PI * 2); c.fill(); }
    c.fillStyle = '#c4161c'; c.fillRect(0, 22, 560, 46); c.fillStyle = '#fff'; c.font = '900 30px Helvetica, Arial, sans-serif'; c.textAlign = 'left'; c.fillText('BREAKING NEWS', 22, 46);
    c.fillStyle = '#fff'; c.font = '900 44px Helvetica, Arial, sans-serif'; c.fillText('FBI RAIDS EQUALIX CAPITAL', 22, 112);
    c.font = '28px Helvetica, Arial, sans-serif'; c.fillStyle = '#ffd77a'; c.fillText('CEO Jeffery Equalix: MISSING', 22, 156);
    c.font = '19px Helvetica, Arial, sans-serif'; c.fillStyle = '#b8c4d8'; c.fillText('Agents seize servers and files at Equalix Tower', 22, 196); c.fillText('Trading in EQX halted · Assets frozen', 22, 222);
    c.fillStyle = '#c4161c'; c.fillRect(870, 22, 120, 34); c.fillStyle = '#fff'; c.font = 'bold 20px Helvetica'; c.textAlign = 'center'; c.fillText('● LIVE', 930, 40);
    ticker(c, t, ['EQX ▼ 41%', 'FBI: "the investigation is ongoing"', 'Equalix Tower sealed off, Biscayne Blvd closed', 'Witnesses report a gold car fleeing the scene', 'WHRIGHT HOLDINGS shares up 12%'], '#c4161c');
  } else if (kind === 'bail') {
    c.fillStyle = '#0a0a0c'; c.fillRect(0, 0, SW, SH);
    const on = Math.floor(t * 4) % 2;
    c.strokeStyle = on ? '#ff2a2a' : '#5a0e0e'; c.lineWidth = 10; c.strokeRect(5, 5, SW - 10, SH - 10);
    c.fillStyle = '#1a2a4a'; c.fillRect(40, 30, 220, 222);
    portrait(c, 150, 104, 92, '#16244a', '#eec39e', '#6a4a2a');
    c.save(); c.translate(150, 214); c.rotate(-0.12); c.strokeStyle = '#ff2a2a'; c.lineWidth = 5; c.strokeRect(-92, -24, 184, 48); c.fillStyle = '#ff2a2a'; c.font = '900 34px Helvetica'; c.fillText('RELEASED', 0, 2); c.restore();
    c.textAlign = 'left'; c.fillStyle = on ? '#ff2a2a' : '#ff6a6a'; c.font = '900 24px Helvetica'; c.fillText('⚠ ALERT · 3 MINUTES AGO', 300, 44);
    c.fillStyle = '#fff'; c.font = '900 50px Helvetica, Arial, sans-serif'; c.fillText('WHILLIAM WHRIGHT', 300, 98);
    c.font = '24px Helvetica, Arial, sans-serif'; c.fillStyle = '#c8ccd6'; c.fillText('Released from federal custody, 4 hours after his arrest', 300, 142);
    c.font = '900 34px Helvetica, Arial, sans-serif'; c.fillStyle = '#ffd77a'; c.fillText('BAIL: $50,000,000 · PAID IN CASH', 300, 190);
    c.fillStyle = '#1a1a1e'; c.fillRect(300, 214, 600, 42); c.fillStyle = k > 0.5 ? '#ffd23f' : '#c8ccd6'; c.font = 'bold 22px Helvetica'; c.fillText('GUARANTOR: MERIDIAN PRIVATE TRUST', 314, 236);
    if (k > 0.5 && on) { c.strokeStyle = '#ffd23f'; c.lineWidth = 3; c.strokeRect(296, 210, 608, 50); }
  } else if (kind === 'next') {
    c.fillStyle = '#0a0b0e'; c.fillRect(0, 0, SW, SH);
    c.strokeStyle = 'rgba(212,175,55,0.12)'; c.lineWidth = 1; for (let x = 0; x < SW; x += 32) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, SH); c.stroke(); } for (let y = 0; y < SH; y += 32) { c.beginPath(); c.moveTo(0, y); c.lineTo(SW, y); c.stroke(); }
    c.textAlign = 'left'; c.fillStyle = '#9a8f78'; c.font = 'bold 18px Helvetica'; c.fillText('NEXT OPERATION', 40, 44);
    c.fillStyle = '#ffd77a'; c.font = '900 58px Georgia, serif'; c.fillText('COLD STORAGE', 40, 100);
    c.fillStyle = '#e8e4d6'; c.font = '22px Helvetica, Arial, sans-serif'; c.fillText('FBI Evidence Warehouse · Allapattah Docks', 40, 146);
    c.fillStyle = '#b8b2a0'; c.font = '19px Helvetica, Arial, sans-serif'; c.fillText('Target: 6 Equalix hard drives, seized in the raid', 40, 184); c.fillText('Cage 3, shelf 14-C. Agents, cameras, a dog (probably).', 40, 212);
    // the warehouse, drawn like a blueprint
    c.strokeStyle = '#ffd77a'; c.lineWidth = 2; c.strokeRect(640, 40, 330, 200); c.strokeRect(660, 60, 120, 80); c.strokeRect(800, 60, 150, 160); c.strokeRect(660, 160, 120, 60);
    c.fillStyle = '#ff2a2a'; c.beginPath(); c.arc(875, 140, 9 + Math.sin(t * 5) * 2, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#ffd77a'; c.font = 'bold 14px Helvetica'; c.fillText('14-C', 892, 144);
    c.fillStyle = '#9a8f78'; c.font = 'bold 16px Helvetica'; c.fillText('PLANNING IN PROGRESS' + '.'.repeat(1 + Math.floor(t * 2) % 3), 40, 254);
  } else { // idle: Miami on a dark map, the tower sealed, the Hollow out west, the clocks
    c.fillStyle = '#080a0e'; c.fillRect(0, 0, SW, SH);
    c.fillStyle = '#0f2a3a'; c.fillRect(0, 0, 620, SH - 30);
    c.fillStyle = '#1a2a1e'; c.fillRect(0, 0, 330, SH - 30);                      // the Everglades
    c.fillStyle = '#26303a'; c.fillRect(330, 20, 210, 230);                       // the city
    c.fillStyle = '#2a2e26'; c.fillRect(560, 30, 26, 220);                        // the beach
    c.strokeStyle = 'rgba(255,255,255,0.08)'; for (let x = 340; x < 540; x += 22) { c.beginPath(); c.moveTo(x, 20); c.lineTo(x, 250); c.stroke(); } for (let y = 30; y < 250; y += 22) { c.beginPath(); c.moveTo(330, y); c.lineTo(540, y); c.stroke(); }
    c.fillStyle = '#ff2a2a'; c.font = 'bold 22px Helvetica'; c.fillText('✕', 478, 132); c.font = 'bold 12px Helvetica'; c.fillText('EQUALIX TOWER · SEALED', 478, 152);
    const p = 0.6 + Math.sin(t * 3) * 0.4; c.fillStyle = `rgba(255,215,122,${p})`; c.beginPath(); c.arc(110, 190, 10, 0, Math.PI * 2); c.fill(); c.fillStyle = '#ffd77a'; c.font = 'bold 13px Helvetica'; c.fillText('THE HOLLOW', 110, 214);
    c.textAlign = 'left'; c.fillStyle = '#ffd77a'; c.font = '900 30px Georgia, serif'; c.fillText('EQUALIX', 660, 46);
    c.fillStyle = '#c4161c'; c.font = 'bold 18px Helvetica'; c.fillText('EQX · TRADING HALTED', 660, 80);
    const now = new Date(), h = now.getUTCHours(), m = String(now.getUTCMinutes()).padStart(2, '0');
    [['MIAMI', -5], ['NEW YORK', -5], ['LONDON', 0], ['ZURICH', 1]].forEach(([n, o], i) => { c.fillStyle = '#9a8f78'; c.font = 'bold 14px Helvetica'; c.fillText(n, 660 + (i % 2) * 170, 128 + Math.floor(i / 2) * 64); c.fillStyle = '#fff'; c.font = 'bold 28px Helvetica'; c.fillText(`${String((h + o + 24) % 24).padStart(2, '0')}:${m}`, 660 + (i % 2) * 170, 156 + Math.floor(i / 2) * 64); });
    ticker(c, t, ['WHRIGHT out on $50M bail', 'Who is MERIDIAN PRIVATE TRUST?', 'FBI still searching for Jeffery Equalix', 'EQX ▼ 41%', 'Gustavo says the coffee machine is fixed']);
  }
  c.restore();
}

// ---------------------------------------------------------------- camera moves for the scenes
// a dolly: the camera travels exactly from a to b ([px,py,pz, lx,ly,lz]) over secs
function dolly(CS, a, b, secs, curve = ease) {
  let t = 0;
  const c = CS.cam;
  const set = (k) => { c.tPos.set(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k); c.tLook.set(a[3] + (b[3] - a[3]) * k, a[4] + (b[4] - a[4]) * k, a[5] + (b[5] - a[5]) * k); c.pos.copy(c.tPos); c.look.copy(c.tLook); c.lerp = 99; };
  camStop(CS);
  set(0);
  const job = { on: true }; CS._hj = job;
  CS.tasks.push((dt) => { if (!job.on) return true; t = Math.min(secs, t + dt); set(curve(t / secs)); return t >= secs; });
  return job;
}
// a tracking shot: fn(dt, t) -> [px,py,pz, lx,ly,lz] every frame; softness: 0 = locked on, higher = lazier
function track(CS, fn, soft = 0) {
  camStop(CS);
  const c = CS.cam, job = { on: true }; CS._hj = job;
  let t = 0;
  const step = (dt) => { t += dt; const r = fn(dt, t); c.tPos.set(r[0], r[1], r[2]); c.tLook.set(r[3], r[4], r[5]); if (soft) c.lerp = soft; else { c.pos.copy(c.tPos); c.look.copy(c.tLook); c.lerp = 99; } };
  step(0); if (soft) { c.pos.copy(c.tPos); c.look.copy(c.tLook); }
  CS.tasks.push((dt) => { if (!job.on || dt > 50) return true; step(dt); return false; });
  return job;
}
const hand = (t, a = 1) => [Math.sin(t * 1.3) * 0.05 * a, Math.sin(t * 1.9 + 1) * 0.035 * a, Math.sin(t * 1.1 + 2) * 0.05 * a];

// ---------------------------------------------------------------- chapter 11 helpers
// one camera move at a time: a new cut, glide, dolly or tracking shot stops the one before it
function camStop(CS) { if (CS._hj) { CS._hj.on = false; CS._hj = null; } }
const cut = (CS, ...a) => { camStop(CS); CS.cut(...a); };
const glide = (CS, ...a) => { camStop(CS); CS.glide(...a); };
// a spoken line: subtitles + voice, then wait until it's been said (or long enough to read it)
function* talk(CS, who, text, after = 0.3) {
  CS.say(who, text);
  const t0 = G.t, est = 1.1 + text.length * 0.052, vo = !!(G.voice && G.voice.on);
  yield () => { const e = G.t - t0; return e > est + 4 || (vo ? e > 0.9 && !G.voice.busy() : e > est); };
  if (after) yield after;
}
// done when f() is, or after secs whatever happens
const until = (f, secs) => { const t0 = G.t; return () => f() || G.t - t0 > secs; };
// a number from a to b over secs (set(k) every frame); returns "done?"
function tw8(CS, a, b, secs, set) {
  let t = 0, done = false;
  CS.tasks.push((dt) => { t = dt > 50 ? secs : Math.min(secs, t + dt); set(a + (b - a) * (t / secs)); if (t >= secs) { done = true; return true; } return false; });
  return () => done;
}
// walk / run somewhere; if something's in the way, they get there anyway after maxT
function go(CS, c, x, z, sp, maxT = 6) {
  let t = 0, done = false;
  CS.tasks.push((dt) => {
    t += dt;
    const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz);
    if (d < 0.25 || dt > 50 || t > maxT) { if (d >= 0.25) { c.x = x; c.z = z; } c.vx = c.vz = 0; done = true; return true; }
    c.yaw += angDiff(Math.atan2(dx, dz), c.yaw) * Math.min(1, dt * 9);
    const s = Math.min(sp, 0.8 + d * 2.5);
    c.physics(dt, dx / d * s, dz / d * s, 10);
    return false;
  });
  return () => done;
}
// an agent sprinting into the lobby (gone once they're through the door)
const stagger = (c, delay, x, z, sp = 5.4) => {
  let t = 0;
  return (dt) => {
    if (dt > 50) { c.hidden = true; return true; }
    t += dt;
    if (t < delay) return false;
    const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz);
    if (d < 0.7 || t > delay + 6) { c.hidden = true; c.vx = c.vz = 0; return true; }
    c.yaw += angDiff(Math.atan2(dx, dz), c.yaw) * Math.min(1, dt * 8);
    c.physics(dt, dx / d * sp, dz / d * sp, 10);
    return false;
  };
};
// a point in a vehicle's own frame (x right, y up, z forward) -> the world
const _hm = new THREE.Matrix4(), _hv = new THREE.Vector3(), _bv = new THREE.Vector3(), DOWN = new THREE.Vector3(0, -1, 0);
const local = (v, x, y, z) => { v.bodyMatrix(_hm); _hv.set(x, y, z).applyMatrix4(_hm); return [_hv.x, _hv.y, _hv.z]; };
// fly a helicopter along pts ([x,y,z], ...) in secs: it eases in and out, turns into the direction it's going, dips its
// nose with speed and banks into turns. cam(v) -> [px,py,pz, lx,ly,lz, lerp?] runs right after it moves (no lag)
function fly(CS, v, pts, secs, { cam, ei = true, eo = true } = {}) {
  const L = [0];
  for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]));
  const total = L[L.length - 1] || 1, curve = (k) => (ei && eo ? ease(k) : ei ? easeIn(k) : eo ? easeOut(k) : k);
  const at = (s) => { let i = 1; while (i < L.length - 1 && L[i] < s) i++; const a = pts[i - 1], b = pts[i], k = clamp((s - L[i - 1]) / Math.max(1e-3, L[i] - L[i - 1]), 0, 1); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; };
  let t = 0, done = false;
  const job = { on: true };
  if (cam) { camStop(CS); CS._hj = job; }
  CS.tasks.push((dt) => {
    const skip = dt > 50;
    if (skip) dt = 0.016;
    t = skip ? secs : Math.min(secs, t + dt);
    const s = curve(t / secs) * total, p = at(s), ox = v.x, oz = v.z;
    v.x = p[0]; v.y = p[1]; v.z = p[2];
    const sp = Math.hypot(v.x - ox, v.z - oz) / dt;
    const q = at(Math.min(total, s + 8)), qx = q[0] - p[0], qz = q[2] - p[2];
    let rate = 0;
    if (qx * qx + qz * qz > 0.5) { const dy = angDiff(Math.atan2(qx, qz), v.yaw) * Math.min(1, dt * 2.2); v.yaw += dy; rate = dy / dt; }
    const k = Math.min(1, dt * 2.5);
    v.pitch = (v.pitch || 0) + (clamp(sp / 46, 0, 1) * 0.2 - (v.pitch || 0)) * k;
    v.roll = (v.roll || 0) + (clamp(-rate * 0.45, -0.4, 0.4) - (v.roll || 0)) * k;
    if (cam && job.on && !skip) { const c = cam(v), C = CS.cam; C.tPos.set(c[0], c[1], c[2]); C.tLook.set(c[3], c[4], c[5]); if (c[6]) C.lerp = c[6]; else { C.pos.copy(C.tPos); C.look.copy(C.tLook); C.lerp = 99; } }
    if (t >= secs) { done = true; return true; }
    return false;
  });
  return () => done;
}
// ---------------------------------------------------------------- the Hollow
export class Hollow {
  constructor(scene) {
    this.scene = scene;
    this.S = buildSurface(scene);
    this.lv = null;              // the three floors, built the first time you go down
    this.heli = null;            // Jeffery's gold chopper
    this.jeff = null;            // Jeffery in the planning room between chapters
    this.slide = 'idle'; this.slideT = 0; this.slideK = 0;
    this.restCd = 0; this.armCd = 0; this.wake = false; this.blink = 0;
    this.dimEl = document.createElement('div');
    this.dimEl.style.cssText = 'position:fixed;inset:0;background:#000;opacity:0;pointer-events:none;z-index:4;display:none;transition:opacity .12s';
    document.body.appendChild(this.dimEl);
    setDoors(this.S.padDoors, PADC, PADH, 0); setDoors(this.S.liftDoors, LIFTC, LIFTH, 0);
    bus.on('missionFailed', (def, reason) => {
      if (def && def.line === 'eqx' && this.home && /wasted/i.test(reason || '')) this.wake = true;
    });
    bus.on('playerRespawn', (busted) => {
      if (this.wake && !busted && G.player.state === 'alive') { this.toFloor('b3', BUNK); G.ui.toast("🏛️ Jeffery's people carried you back to the Hollow. Your bunk, your name on it.", 3800); }
      this.wake = false;
    });
  }
  get home() { return (G.save.data.eqxStory || 0) >= 11; }   // it's really your safe house (chapter 11 done)
  get open() { return OPEN_ALL || this.home; }
  save() { const d = G.save.data; return d.hollow || (d.hollow = { heli: 'hangar' }); }
  dim(a) { this.dimEl.style.display = a > 0.005 ? 'block' : 'none'; this.dimEl.style.opacity = a.toFixed(3); }

  // ---------------------------------------------------------------- the floors
  ensure() {
    if (this.lv) return this.lv;
    const mk = (L, build) => {
      const lv = { L, id: L.id, name: L.label, b: K.begin(new GeoBuilder()), pts: {}, lights: [], camMax: L.camMax, mood: L.mood, anchor: [HX, HZ], hollow: true };
      build(lv);
      lv.group = new THREE.Group(); lv.group.visible = false; this.scene.add(lv.group);
      lv.mesh = K.finish(lv.group, lv.b, { show: true }); lv.b = null;
      return lv;
    };
    const b1 = mk(B1, buildB1), b2 = mk(B2, buildPlanning), b3 = mk(B3, (lv) => buildB3(lv, G.save.data.name));
    // the hangar's own lids (they come down through the ceiling)
    b1.pad = new THREE.Mesh(lidGeo(PADH, true), MAT.city); b1.pad.position.set(B1.ox + HPAD[0], 0, B1.oz + HPAD[1]); b1.group.add(b1.pad);
    for (const m of edgeLights(PADH)) b1.pad.add(m);
    b1.lift = new THREE.Mesh(lidGeo(LIFTH, false), MAT.city); b1.lift.position.set(B1.ox + HLIFT[0], 0, B1.oz + HLIFT[1]); b1.group.add(b1.lift);
    // the planning room's lamps, model and corner, and the screen
    b2.room = new PlanningRoom(this, b2); this.lightsOn(b2, 4);
    this.sc = document.createElement('canvas'); this.sc.width = SW; this.sc.height = SH; this.sctx = this.sc.getContext('2d');
    this.stex = new THREE.CanvasTexture(this.sc);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(SCR.w, SCR.h), new THREE.MeshBasicMaterial({ map: this.stex, toneMapped: false }));
    scr.position.set(B2.ox, SCR.y, B2.oz + SCR.z); b2.group.add(scr);
    this.lv = { b1, b2, b3 };
    this.show(this.home ? this.homeSlide() : this.open ? 'idle' : 'off');
    return this.lv;
  }
  homeSlide() { return (G.p2 && G.p2.slide()) || 'next'; }
  lightsOn(b2, n) { b2.banks.forEach((m, i) => { m.visible = i < n; }); b2.lights.length = 0; for (let i = 0; i < n; i++) b2.lights.push(...b2.bankLights[i]); }
  show(kind, k = 0) { this.ensure(); this.slide = kind; this.slideK = k; drawScreen(this.sctx, kind, G.t || 0, k); this.stex.needsUpdate = true; }
  floorOf() { const I = G.player.interior; if (!I || !I.hollow || !this.lv) return null; return I === this.lv.b1 ? 'b1' : I === this.lv.b2 ? 'b2' : I === this.lv.b3 ? 'b3' : null; }
  // put the player on a floor (at the elevator, or at a spot)
  toFloor(k, at, yaw) {
    const lv = this.ensure()[k], P = G.player, pc = P.char;
    if (pc.vehicle) P.exitVehicle(false);
    if (G.homes && G.homes.at) G.homes.leaveAll();
    if (P.interior && !P.interior.hollow) P.leaveInteriors();
    P.interior = lv;
    const e = ELEV[k], p = at || e;
    P.spawnAt(lv.L.ox + p[0], lv.L.oz + p[1], yaw !== undefined ? yaw : at ? 0 : e[2]);
    G.ui.fade();
    this.vis();
  }
  vis() { if (!this.lv) return; const P = G.player; for (const k of ['b1', 'b2', 'b3']) this.lv[k].group.visible = P.interior === this.lv[k]; }
  elevator(from) {
    G.elevator.open({ title: 'The Hollow', opts: FLOORS.map(([k, label]) => ({ k, label, sub: k === from ? 'you are here' : k === 'b2' ? 'Jeffery Equalix' : undefined, ok: k !== from })), onPick: (o) => this.toFloor(o.k) });
  }
  pin() { if (!this.open) return null; return { x: HX, z: HZ, letter: '⌂', color: GOLDS, name: 'The Hollow', label: 'The Hollow (Everglades, no roads: fly in)' }; }

  // ---------------------------------------------------------------- the gold chopper
  heliSpot() { const s = this.save().heli; return s === 'pad' ? [PADC[0], PADTOP, PADC[1]] : [B1.ox + HPAD[0], PADTOP, B1.oz + HPAD[1]]; }
  manageHeli(dt) {
    if (!this.open) return;
    const P = G.player, pc = P.char, v = this.heli, s = this.save();
    if (v && (v.removed || v.destroyed)) {
      if (v.destroyed && !v.removed && (this.heliGone = (this.heliGone || 0) + dt) > 20) { if (pc.vehicle !== v) G.vehicles.remove(v); }
      if (v.removed || (this.heliGone || 0) > 20) { this.heli = null; this.heliGone = 0; s.heli = 'hangar'; G.save.dirty(); }
      return;
    }
    if (this.riding) return;
    const f = this.floorOf(), near = f === 'b1' || dist(pc.x, pc.z, HX, HZ) < 280;
    if (!v) {
      if (s.heli === 'out') { s.heli = 'hangar'; G.save.dirty(); }   // Jeffery's people brought it home
      if (!near) return;
      const [x, y, z] = this.heliSpot();
      const h = this.heli = G.vehicles.spawn('halcyon', x, z, Math.PI / 2, GOLD);
      h.keep = true; h.y = y; h.eqx = true; h.static = s.heli === 'hangar';
      return;
    }
    // in the hangar it's parked (no flying through the ceiling); up top it's yours to fly
    if (v.x > 20000) { v.static = true; v.vx = v.vz = 0; }
    else if (v.static) v.static = false;
    if (v.x < 20000 && dist(v.x, v.z, PADC[0], PADC[1]) > 40 && s.heli !== 'out') { s.heli = 'out'; G.save.dirty(); }
    if (v.x < 20000 && dist(v.x, v.z, PADC[0], PADC[1]) < PADH && s.heli === 'out' && v.grounded) { s.heli = 'pad'; G.save.dirty(); }
    // left somewhere far away: Jeffery's people fly it home
    if (s.heli === 'out' && pc.vehicle !== v && dist(v.x, v.z, pc.x, pc.z) > 450) { G.vehicles.remove(v); this.heli = null; s.heli = 'hangar'; G.save.dirty(); }
  }

  // ---------------------------------------------------------------- the lifts
  // which: 'pad' | 'lift', dir: -1 down / +1 up
  ride(which, dir) {
    if (this.riding || G.cutscene.active) return;
    const P = G.player, pc = P.char, v = pc.vehicle, self = this, lv = this.ensure(), S = this.S;
    const big = which === 'pad', h = big ? PADH : LIFTH, top = big ? PADC : LIFTC, low = big ? HPAD : HLIFT;
    const lid = big ? S.pad : S.lift, doors = big ? S.padDoors : S.liftDoors, inLid = big ? lv.b1.pad : lv.b1.lift;
    const hc = [B1.ox + low[0], B1.oz + low[1]], from = dir < 0 ? top : hc, to = dir < 0 ? hc : top;
    // everything standing on the lid goes with it: you (or your car), and the gold chopper if it's parked there
    const riders = [v || pc], hv = this.heli;
    if (big && hv && hv !== v && !hv.removed && !hv.destroyed && Math.abs(hv.x - from[0]) < h && Math.abs(hv.z - from[1]) < h) riders.push(hv);
    const rel = riders.map((o) => [o.x - from[0], o.z - from[1]]);
    this.riding = { which, dir, v, riders };
    for (const o of riders) if (o !== pc) { o.vx = o.vz = o.vy = 0; o.speed = 0; o.static = true; }   // the lid carries them
    P.aiming = false;
    const ride = (m, y) => { m.position.y = y; for (const o of riders) { o.y = y + PADTOP; o.vy = 0; } };
    const move = () => riders.forEach((o, i) => { o.x = to[0] + rel[i][0]; o.z = to[1] + rel[i][1]; });
    const spin = (dt) => { if (v && v.kind === 'heli') v.rotor += dt * (v.spool ? v.spool * 30 : 6); return !self.riding; };
    G.cutscene.play('hollowlift', function* () {
      const CS = this;
      CS.tasks.push(spin);
      const outer = (t) => { const k = big ? 1 : 0.6; return [top[0] + 17 * k + t * 0.3, 9 * k + 2, top[1] + 19 * k, top[0], -2 - t * 0.8, top[1]]; };
      const under = () => [B1.ox + low[0] + h + 3.5, 1.2, B1.oz + low[1] + h + 3.5, B1.ox + low[0], UP * 0.55, B1.oz + low[1]];
      bus.emit('sound', 'elevator');
      if (dir < 0) {
        S.beacons.visible = true;
        track(CS, (dt, t) => outer(t));
        let shut = 0;
        CS.tasks.push((dt) => { self.blink += dt; S.beacons.visible = Math.floor(self.blink * 5) % 2 === 0; return !self.riding; });
        let t = 0;
        yield () => { t += G.dt; ride(lid, -DEEP * easeIn(clamp(t / 3.4, 0, 1))); shut = clamp((t - 2.7) / 0.9, 0, 1); setDoors(doors, top, h, ease(shut)); return t > 3.7 || CS.active.skipping; };
        // below: down through the hangar ceiling
        P.interior = lv.b1; self.vis();
        move();
        ride(lid, 0); setDoors(doors, top, h, 0); S.beacons.visible = false;
        cut(CS, ...under());
        t = 0;
        yield () => { t += G.dt; ride(inLid, UP * (1 - easeOut(clamp(t / 3.0, 0, 1)))); return t > 3.0 || CS.active.skipping; };
        ride(inLid, 0); CS.shake(0.08, 0.4); bus.emit('sound', 'door');
        G.weapons.smoke(B1.ox + low[0] + h - 1, 0.4, B1.oz + low[1] + h - 1, 1.4, false); G.weapons.smoke(B1.ox + low[0] - h + 1, 0.4, B1.oz + low[1] - h + 1, 1.4, false);
        yield 0.6;
      } else {
        cut(CS, ...under());
        let t = 0;
        yield () => { t += G.dt; ride(inLid, UP * easeIn(clamp(t / 2.8, 0, 1))); return t > 2.9 || CS.active.skipping; };
        ride(inLid, 0);
        P.interior = null; self.vis();
        move();
        setDoors(doors, top, h, 1); ride(lid, -DEEP);
        track(CS, (dt, tt) => outer(2 - tt * 0.4));
        S.beacons.visible = true;
        CS.tasks.push((dt) => { self.blink += dt; S.beacons.visible = Math.floor(self.blink * 5) % 2 === 0; return !self.riding; });
        t = 0;
        yield () => { t += G.dt; setDoors(doors, top, h, 1 - ease(clamp(t / 0.9, 0, 1))); ride(lid, -DEEP * (1 - easeOut(clamp((t - 0.6) / 3.0, 0, 1)))); return t > 3.7 || CS.active.skipping; };
        ride(lid, 0); setDoors(doors, top, h, 0); S.beacons.visible = false; CS.shake(0.06, 0.3);
        yield 0.4;
      }
    }, () => {
      self.riding = null;
      S.beacons.visible = false; S.pad.position.y = 0; S.lift.position.y = 0; setDoors(S.padDoors, PADC, PADH, 0); setDoors(S.liftDoors, LIFTC, LIFTH, 0);
      lv.b1.pad.position.y = 0; lv.b1.lift.position.y = 0;
      // wherever the skip left us: make it right
      const down = dir < 0;
      P.interior = down ? lv.b1 : null; self.vis();
      move();
      for (const o of riders) { o.y = PADTOP; if (o !== pc) { o.static = o.kind === 'heli' && down; o.keep = true; } }
      if (riders.includes(self.heli)) { self.save().heli = down ? 'hangar' : 'pad'; G.save.dirty(); }
    });
  }

  // ---------------------------------------------------------------- every frame
  update(dt) {
    const P = G.player, pc = P.char, d = G.save.data;
    this.blink += dt;
    this.S.red.visible = Math.floor(this.blink * 1.2) % 2 === 0;
    this.manageHeli(dt);
    if (this.lv) {
      this.vis();
      const f = this.floorOf();
      if (f === 'b2') this.lv.b2.room.tick(dt);
      if (f === 'b2' && (this.slideT += dt) > 0.25) { this.slideT = 0; drawScreen(this.sctx, this.slide, G.t, this.slideK); this.stex.needsUpdate = true; }
      if (f !== 'b2' && this.jeff) this.dropJeff();
    }
    if (P.state !== 'alive' || G.cutscene.active || this.riding || (G.elevator && G.elevator.active)) return;
    this.restCd -= dt; this.armCd -= dt;
    const f = this.floorOf();
    if (!f) { if (!P.interior) this.surface(); return; }
    const L = this.lv[f].L, lx = pc.x - L.ox, lz = pc.z - L.oz, e = ELEV[f];
    if (Math.hypot(lx - e[0], lz - e[1]) < 1.6 && !pc.vehicle) { G.places.setPrompt('Elevator', () => this.elevator(f)); return; }
    if (f === 'b1') this.hangar(lx, lz);
    else if (f === 'b2') this.warRoom(dt, lx, lz);
    else this.quarters(lx, lz);
  }
  surface() {
    const P = G.player, pc = P.char, v = pc.vehicle;
    if (dist(pc.x, pc.z, HX, HZ) > HOLLOW.r + 4) return;
    const onSq = (c, h, m) => Math.abs((v || pc).x - c[0]) < h - m && Math.abs((v || pc).z - c[1]) < h - m;
    if (!this.open) { if (onSq(PADC, PADH, 0) || onSq(LIFTC, LIFTH, 0)) G.places.setPrompt('A steel lid in the ground. Locked tight.', null); return; }
    if (v && (v.kind === 'plane' || v.kind === 'tank')) return;
    if (onSq(LIFTC, LIFTH, v ? 1.6 : 0.6) && (!v || v.kind !== 'heli')) { G.places.setPrompt(v ? '⬇ Drive down to the hangar' : '⬇ The Hollow (lift)', () => this.ride('lift', -1)); return; }
    if (onSq(PADC, PADH, v ? 2.2 : 0.6)) {
      if (v && v.kind === 'heli' && !(v.grounded || v.y < 1.2)) { G.places.setPrompt('Land on the pad first', null); return; }
      if (v && Math.abs(v.speed || 0) > 3) { G.places.setPrompt('Stop on the pad', null); return; }
      G.places.setPrompt(v && v.kind === 'heli' ? '⬇ Take the chopper down' : v ? '⬇ Down to the hangar' : '⬇ The Hollow (helipad)', () => this.ride('pad', -1));
    }
  }
  hangar(lx, lz) {
    const pc = G.player.char, v = pc.vehicle, o = v || pc, ox = o.x - B1.ox, oz = o.z - B1.oz;
    if (Math.abs(ox - HLIFT[0]) < LIFTH - (v ? 1.6 : 0.6) && Math.abs(oz - HLIFT[1]) < LIFTH - (v ? 1.6 : 0.6) && (!v || v.kind !== 'heli')) { G.places.setPrompt(v ? '⬆ Drive up to the surface' : '⬆ Surface (lift)', () => this.ride('lift', 1)); return; }
    if (Math.abs(ox - HPAD[0]) < PADH - (v ? 2.2 : 0.6) && Math.abs(oz - HPAD[1]) < PADH - (v ? 2.2 : 0.6)) {
      if (v && Math.abs(v.speed || 0) > 3) { G.places.setPrompt('Stop on the pad', null); return; }
      G.places.setPrompt(v && v.kind === 'heli' ? '⬆ Take the chopper up' : '⬆ Surface (helipad)', () => this.ride('pad', 1));
    }
  }
  quarters(lx, lz) {
    const P = G.player, pc = P.char;
    if (Math.hypot(lx - BUNK[0], lz - BUNK[1]) < 1.6 && !P.activity) {
      G.places.setPrompt(this.restCd > 0 ? '🛏️ Your bunk (rested)' : '🛏️ Sleep in your bunk', this.restCd > 0 ? null : () => {
        this.restCd = 60;
        const [bx, bz] = lw(B3, -14.65, -10.6);
        P.spawnAt(bx, bz, Math.PI / 2); pc.y += 0.5;
        P.activity = { type: 'sleep', t: 0, dur: 3, lift: 0.5, from: lw(B3, BUNK[0], BUNK[1]), onDone: () => { pc.health = P.maxHealth(); if (G.police.stars) G.police.clear(); bus.emit('sound', 'heal'); G.save.dirty(); G.ui.toast('😴 Slept like a log. Health full, game saved.', 2600); } };
      });
    } else if (Math.hypot(lx - ARMORY[0], lz - ARMORY[1]) < 1.8) {
      G.places.setPrompt(this.armCd > 0 ? '🔫 Armory (restocked)' : '🔫 Restock ammo and armor', this.armCd > 0 ? null : () => {
        this.armCd = 120;
        const inv = G.save.data.inv; let n = 0;
        for (const w in inv.weapons) { const W = WEAPONS[w]; if (W && W.ammo && inv.weapons[w].reserve < W.ammo * 2) { inv.weapons[w].reserve = W.ammo * 2; n++; } }
        pc.armor = 100; bus.emit('sound', 'reload'); G.save.dirty(); bus.emit('invChanged');
        G.ui.toast(`🔫 Armor on${n ? `, ${n} gun${n > 1 ? 's' : ''} topped up` : ''}. Gustavo stocks this place well.`, 2600);
      });
    }
  }
  warRoom(dt, lx, lz) {
    const P = G.player, pc = P.char, room = this.lv.b2.room;
    if (G.missions.active || !this.jeff || dist(this.jeff.x, this.jeff.z, pc.x, pc.z) > 2.6) room.prompts(lx, lz);
    if (!this.open || G.missions.active) { this.dropJeff(); return; }
    if (!this.jeff) this.placeJeff();
    const j = this.jeff, dd = dist(j.x, j.z, pc.x, pc.z);
    const want = dd < 4.5 ? Math.atan2(pc.x - j.x, pc.z - j.z) : Math.PI;
    j.yaw += angDiff(want, j.yaw) * Math.min(1, dt * 3);
    j.pose.activity = dd < 4.5 ? 'listen' : 'think';
    const nx = G.p2 && G.p2.nextChapter();
    if (nx && dd < 2.6) { G.places.setPrompt(`Talk to Jeffery · ${nx.title}`, () => G.p2.start(nx)); return; }
    if (dd < 2.4) G.places.setPrompt('Talk to Jeffery', () => {
      const lines = this.jeffLines(), i = (this.jeffI = ((this.jeffI || 0) + 1) % lines.length);
      G.ui.speech(j, lines[i]); j.pose.activity = 'talk'; j.pose.style = i % 4;
    });
  }
  jeffLines() {
    const more = G.p2 && G.p2.jeffLines();
    if (more) return more;
    return [
      "I keep refreshing the news, and it keeps calling me 'missing'. I don't love it, but honestly? I don't hate it either.",
      "Meridian Private Trust. I've called everybody I know, and nobody has ever heard of them. Nobody! That's not normal, that's terrifying.",
      "Your bunk is downstairs. I'm still very proud of that engraving, by the way. Go and look at it!",
      "Gustavo stocked the kitchen, and Gustavo stocked the armory. Gustavo thinks of everything. I've never met him.",
      "Get some rest, okay? The moment I have our next move, you'll be the first to know. Well, the second. I'll know first.",
      "The chopper's in the hangar whenever you need it. Please bring it back in one piece. Or at least in a small number of pieces.",
    ];
  }
  placeJeff() {
    const sp = this.jeffAt || JSPOT, [x, z] = lw(B2, sp[0], sp[1]);
    const c = this.jeff = new Character(JEFF.model, x, z, Math.PI);
    Object.assign(c, { keep: true, noCash: true, invulnerable: true, mission: true, friendly: true, noCrime: true, voice: 'jeffery' });
    c.paint = JEFF.paint; c.paint2 = JEFF.paint2; c.skin = JEFF.skin; c.y = 0; c.brain = null;
    G.npc.add(c);
  }
  dropJeff() { if (this.jeff) { G.npc.remove(this.jeff); this.jeff = null; } }

  // ================================================================ chapter 11: Margin Call
  // the police helicopter's searchlight: a soft cone you can move around
  beam() {
    if (this.cone) return this.cone;
    const m = glowMat(0xfff2d2, { transparent: true, additive: true }); m.uniforms.uAlpha.value = 0.075;
    const geo = new THREE.ConeGeometry(7, 90, 20, 1, true); geo.translate(0, -45, 0);
    this.cone = new THREE.Mesh(geo, m); this.cone.visible = false; this.cone.frustumCulled = false; this.scene.add(this.cone);
    return this.cone;
  }
  aimBeam(from, at) { const c = this.beam(); c.visible = true; c.position.set(from[0], from[1] - 1.2, from[2]); _bv.set(at[0] - from[0], at[1] - from[1] + 1.2, at[2] - from[2]).normalize(); c.quaternion.setFromUnitVectors(DOWN, _bv); }
  banks(b2, on) { b2.banks.forEach((m, i) => { m.visible = on.includes(i); }); b2.lights.length = 0; for (const i of on) b2.lights.push(...b2.bankLights[i]); }
  // admin: drop the player at the edge of the clearing
  toSurface() {
    const P = G.player;
    if (P.char.vehicle) P.exitVehicle(false);
    P.leaveInteriors(); this.vis();
    P.spawnAt(HX + 4, HZ + 16, Math.PI);
    G.ui.fade();
  }
}

// what the later chapters (hollow2.js) borrow: the camera moves, the floors, the cast
export const P2 = { dolly, track, cut, glide, talk, until, tw8, go, fly, local, ticker, portrait, rr, B1, B2, B3, ELEV, JEFF, FEDS, fed, GOLD, GOLDS, J, JP, you, lw, HX, HZ, PADC, PADH, PADTOP, HPAD, UP, DEEP, setDoors, LIFTC, LIFTH, SW, SH, ease, easeIn, easeOut };
