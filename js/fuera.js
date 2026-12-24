// Fuera Streets (the sketchy west side), El Patio (San Fuerarara HQ), Hop City Customs, Tacos El Santo,
// Reba's hideout on the docks, and the Gold Coast Federal Reserve. Geometry is merged into the city at load;
// the Fuera class adds the runtime bits (murals, hangout crews, taco stand, lowrider shop).
import * as THREE from './three.js';
import { G, bus, dist, rand, pick, fmtMoney, escapeHtml, Rng } from './game.js';
import { F } from './models.js';
import { FUERA, HIDEOUT, poiToWorld } from './map.js';
import { openShop } from './shopui.js';
import { VEH } from './vehicles.js';
import { Character, fueraLook, HOMIES } from './characters.js';

const TAG = [0xff2fa0, 0x3dff8b, 0x29f0ff, 0xffe14d, 0xb05cff, 0xff7b3a, 0xffffff, 0x151515];
const GANG_GREEN = 0x2bd46a;
const darken = (c, k) => ((((c >> 16) & 255) * k) << 16) | ((((c >> 8) & 255) * k) << 8) | ((c & 255) * k);

// a spray-painted tag: a row of chunky "letters" on a wall plane. axis 'x' = wall runs along x (normal ±z)
function tag(b, x, y, z, along, n, len, col, axis) {
  let o = 0;
  for (let i = 0; i < len; i++) {
    const w = 0.22 + ((i * 37) % 5) * 0.06, h = 0.45 + ((i * 53) % 4) * 0.12, dy = ((i * 17) % 3) * 0.05;
    if (axis === 'x') b.boxMM(x + along * o, y + dy, Math.min(z - 0.02 * n, z + 0.03 * n), x + along * (o + w), y + dy + h, Math.max(z - 0.02 * n, z + 0.03 * n), col, 255);
    else b.boxMM(Math.min(x - 0.02 * n, x + 0.03 * n), y + dy, z + along * o, Math.max(x - 0.02 * n, x + 0.03 * n), y + dy + h, z + along * (o + w), col, 255);
    o += w + 0.07;
  }
}
function fenceLine(city, x0, z0, x1, z1, h = 1.7, gap = null) {
  // chain-link: posts, rails and a dark mesh band (reads as a fence from any distance)
  const d = city.D((x0 + x1) / 2, (z0 + z1) / 2);
  const len = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / len, uz = (z1 - z0) / len;
  const seg = (a, b2) => {
    const ax = x0 + ux * a, az = z0 + uz * a, bx = x0 + ux * b2, bz = z0 + uz * b2;
    const mx0 = Math.min(ax, bx) - (uz ? 0.03 : 0), mx1 = Math.max(ax, bx) + (uz ? 0.03 : 0), mz0 = Math.min(az, bz) - (ux ? 0.03 : 0), mz1 = Math.max(az, bz) + (ux ? 0.03 : 0);
    d.boxMM(mx0, h - 0.06, mz0, mx1, h, mz1, 0x9aa0a6, F.METAL);
    d.boxMM(mx0, 0.15, mz0, mx1, h - 0.06, mz1, 0x4a4f55, 255, { top: false, bottom: false });
    for (let t = a; t <= b2 + 0.01; t += 2.5) { const px = x0 + ux * Math.min(t, b2), pz = z0 + uz * Math.min(t, b2); d.boxMM(px - 0.05, 0, pz - 0.05, px + 0.05, h + 0.05, pz + 0.05, 0x8a9096, F.METAL); }
    city.collider(mx0 - 0.08, mz0 - 0.08, mx1 + 0.08, mz1 + 0.08, h, 'wall', -1);
  };
  if (gap) { if (gap[0] > 0.5) seg(0, gap[0]); if (gap[1] < len - 0.5) seg(gap[1], len); } else seg(0, len);
}

// ================================================================= houses
export function buildFueraHouse(city, bd) {
  const { x0, x1, z0, z1 } = bd, y0 = 0.15, h = bd.h, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, dd = z1 - z0;
  const r = new Rng(Math.floor(bd.seed * 1e9));
  const b = city.B(cx, cz), d = city.D(cx, cz);
  const col = bd.col;
  b.boxMM(x0, y0, z0, x1, y0 + h, z1, col, 255, { topCol: 0x5a5856 });
  b.boxMM(x0 - 0.02, y0, z0 - 0.02, x1 + 0.02, y0 + 0.7, z1 + 0.02, darken(col, 0.62), 255, { top: false, bottom: false }); // grime
  for (const [a, c] of [[[x0, z0], [x1, z0 + 0.25]], [[x0, z1 - 0.25], [x1, z1]], [[x0, z0], [x0 + 0.25, z1]], [[x1 - 0.25, z0], [x1, z1]]]) b.boxMM(a[0], y0 + h, a[1], c[0], y0 + h + 0.45, c[1], darken(col, 0.85));
  // which way does it face? the lot edge closest to the block edge
  const bk = bd.lot ? bd : null;
  const blk = G.map.blocks.find((q) => cx > q.x0 && cx < q.x1 && cz > q.z0 && cz < q.z1);
  let face = 'S';
  if (blk) { const ds = { S: blk.z1 - z1, N: z0 - blk.z0, E: blk.x1 - x1, W: x0 - blk.x0 }; face = Object.keys(ds).reduce((a, k) => (ds[k] < ds[a] ? k : a), 'S'); }
  void bk;
  // door, barred windows (front + back), awning, porch light
  const front = { S: [z1, 1], N: [z0, -1], E: [x1, 1], W: [x0, -1] }[face];
  const alongX = face === 'S' || face === 'N';
  const wq = (a0, a1, y1, y2, c, f, off = 0.03) => {
    if (alongX) { const z = front[0] + front[1] * off; b.boxMM(Math.min(a0, a1), y1, Math.min(z, z - front[1] * 0.01), Math.max(a0, a1), y2, Math.max(z, z - front[1] * 0.01), c, f); }
    else { const x = front[0] + front[1] * off; b.boxMM(Math.min(x, x - front[1] * 0.01), y1, Math.min(a0, a1), Math.max(x, x - front[1] * 0.01), y2, Math.max(a0, a1), c, f); }
  };
  const mid = alongX ? cx : cz, span = alongX ? w : dd;
  wq(mid - 0.6, mid + 0.6, y0, y0 + 2.2, r.pick([0x5a3a22, 0x2d3a4a, 0x7a2a22, 0xe6e0d6]), 255);
  wq(mid - 1.1, mid + 1.1, y0 + 2.4, y0 + 2.55, 0x3a3f46, 255, 0.6);
  for (const s of [-1, 1]) {
    const wx = mid + s * span * 0.28;
    wq(wx - 0.6, wx + 0.6, y0 + 1.0, y0 + 2.1, 0x23303c, F.EMIT);
    for (let k = -2; k <= 2; k++) wq(wx + k * 0.25 - 0.025, wx + k * 0.25 + 0.025, y0 + 0.95, y0 + 2.15, 0x2a2a2a, F.METAL, 0.06);
    if (h > 7) wq(wx - 0.6, wx + 0.6, y0 + 4.2, y0 + 5.3, 0x23303c, F.EMIT);
  }
  // roof clutter + tags (details are distance-culled)
  d.boxMM(cx - 0.6, y0 + h, cz - 0.4, cx + 0.6, y0 + h + 0.8, cz + 0.4, 0xb0b4b8, F.METAL);
  if (r.chance(0.5)) d.cyl(x0 + 1.2, y0 + h + 0.4, z0 + 1.2, 0.45, 0.1, 8, 0xdddddd, 255, 'x');
  const nT = r.int(1, 3);
  for (let i = 0; i < nT; i++) {
    const c = r.pick(TAG);
    const side = r.int(0, 3);
    const ty = y0 + r.range(0.9, 1.8);
    if (side === 0) tag(d, x0 + r.range(0.5, Math.max(0.6, w - 3)), ty, z1, 1, 1, r.int(3, 6), c, 'x');
    else if (side === 1) tag(d, x0 + r.range(0.5, Math.max(0.6, w - 3)), ty, z0, 1, -1, r.int(3, 6), c, 'x');
    else if (side === 2) tag(d, x1, ty, z0 + r.range(0.5, Math.max(0.6, dd - 3)), 1, 1, r.int(3, 6), c, 'z');
    else tag(d, x0, ty, z0 + r.range(0.5, Math.max(0.6, dd - 3)), 1, -1, r.int(3, 6), c, 'z');
  }
  city.collider(x0, z0, x1, z1, y0 + h + 3, 'building');
  // the yard: chain-link fence with a gate on the street side, junk
  const L = bd.lot;
  if (L && r.chance(0.75)) {
    const gw = 2.6;
    const gate = (len) => [len / 2 - gw / 2, len / 2 + gw / 2];
    fenceLine(city, L.x0 + 0.3, L.z1 - 0.3, L.x1 - 0.3, L.z1 - 0.3, 1.6, face === 'S' ? gate(L.x1 - L.x0 - 0.6) : null);
    fenceLine(city, L.x0 + 0.3, L.z0 + 0.3, L.x1 - 0.3, L.z0 + 0.3, 1.6, face === 'N' ? gate(L.x1 - L.x0 - 0.6) : null);
    fenceLine(city, L.x0 + 0.3, L.z0 + 0.3, L.x0 + 0.3, L.z1 - 0.3, 1.6, face === 'W' ? gate(L.z1 - L.z0 - 0.6) : null);
    fenceLine(city, L.x1 - 0.3, L.z0 + 0.3, L.x1 - 0.3, L.z1 - 0.3, 1.6, face === 'E' ? gate(L.z1 - L.z0 - 0.6) : null);
  }
  if (L) {
    const yx = alongX ? (r.chance(0.5) ? x0 - 1.2 : x1 + 1.2) : cx, yz = alongX ? cz : (r.chance(0.5) ? z0 - 1.2 : z1 + 1.2);
    if (r.chance(0.5)) for (let k = 0; k < r.int(2, 4); k++) d.cyl(yx, 0.15 + k * 0.24, yz, 0.36, 0.22, 10, 0x151515, 96);
    else if (r.chance(0.5)) { d.boxMM(yx - 0.9, 0.15, yz - 0.4, yx + 0.9, 0.6, yz + 0.4, r.pick([0x6a4a3a, 0x3a4a6a, 0x5a5a5a])); d.boxMM(yx - 0.9, 0.6, yz + 0.25, yx + 0.9, 1.0, yz + 0.4, r.pick([0x6a4a3a, 0x3a4a6a, 0x5a5a5a])); }
    else for (let k = 0; k < 2; k++) d.boxMM(yx - 0.25 + k * 0.6, 0.15, yz - 0.25, yx + 0.25 + k * 0.6, 0.6, yz + 0.25, 0xf2f2f2);
  }
}

// ================================================================= blocks: courts + empty lots
export function buildFueraBlock(city, bk) {
  const rr = new Rng(Math.floor((bk.cx * 7 + bk.cz * 13) * 1000) & 0x7fffffff);
  const b = city.B(bk.cx, bk.cz), d = city.D(bk.cx, bk.cz);
  if (bk.court) {
    const x0 = bk.x0 + 3, x1 = bk.x1 - 3, z0 = bk.z0 + 3, z1 = bk.z1 - 3, cx = bk.cx, cz = bk.cz;
    b.boxMM(x0, 0.15, z0, x1, 0.18, z1, 0x3e4248);
    const cw = Math.min(28, x1 - x0 - 4), cl = Math.min(15, z1 - z0 - 4);
    for (const [a, c] of [[[cx - cw / 2, cz - cl / 2], [cx + cw / 2, cz - cl / 2 + 0.1]], [[cx - cw / 2, cz + cl / 2 - 0.1], [cx + cw / 2, cz + cl / 2]], [[cx - cw / 2, cz - cl / 2], [cx - cw / 2 + 0.1, cz + cl / 2]], [[cx + cw / 2 - 0.1, cz - cl / 2], [cx + cw / 2, cz + cl / 2]], [[cx - 0.05, cz - cl / 2], [cx + 0.05, cz + cl / 2]]]) b.boxMM(a[0], 0.18, a[1], c[0], 0.19, c[1], 0xe8e8e8);
    b.cyl(cx, 0.185, cz, 1.8, 0.005, 16, 0xe8e8e8);
    for (const s of [-1, 1]) {
      const hx = cx + s * (cw / 2 - 0.6);
      b.boxMM(hx - 0.08, 0.15, cz - 0.08, hx + 0.08, 3.4, cz + 0.08, 0x6a6f74, F.METAL);
      b.boxMM(hx - s * 0.05 - 0.05, 3.0, cz - 0.9, hx - s * 0.05 + 0.05, 4.0, cz + 0.9, 0xf2f2f2);
      b.cyl(hx - s * 0.45, 3.05, cz, 0.23, 0.03, 10, 0xff6a00, F.METAL);
      city.collider(hx - 0.1, cz - 0.1, hx + 0.1, cz + 0.1, 3.4, 'pole');
    }
    fenceLine(city, x0, z0, x1, z0, 3.0, [(x1 - x0) / 2 - 2, (x1 - x0) / 2 + 2]);
    fenceLine(city, x0, z1, x1, z1, 3.0, [(x1 - x0) / 2 - 2, (x1 - x0) / 2 + 2]);
    fenceLine(city, x0, z0, x0, z1, 3.0); fenceLine(city, x1, z0, x1, z1, 3.0);
    for (let k = 0; k < 3; k++) d.boxMM(cx - 4 + k * 3, 0.15, z1 - 2.2, cx - 2 + k * 3, 0.6, z1 - 1.4, 0x8a8f96, F.METAL);
    tag(d, x0 + 3, 1.0, z1 - 0.1, 1, 1, 7, GANG_GREEN, 'x');
    bk.hangout = [[cx, z1 - 3], [cx + 5, cz]];
    return;
  }
  for (const L of bk.lots || []) {
    const x0 = L.x0 + 1, x1 = L.x1 - 1, z0 = L.z0 + 1, z1 = L.z1 - 1, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    b.boxMM(x0, 0.15, z0, x1, 0.17, z1, 0x6e6250);
    if (rr.chance(0.6)) { // a burnt-out car
      const yaw = rr.chance(0.5);
      const [lw, ll] = yaw ? [4.4, 1.8] : [1.8, 4.4];
      d.boxMM(cx - lw / 2, 0.25, cz - ll / 2, cx + lw / 2, 0.95, cz + ll / 2, 0x1c1a18);
      d.boxMM(cx - lw * 0.3, 0.95, cz - ll * 0.3, cx + lw * 0.3, 1.4, cz + ll * 0.3, 0x2a2622);
      d.boxMM(cx - lw / 2 - 0.02, 0.5, cz - ll / 2 - 0.02, cx + lw / 2 + 0.02, 0.7, cz + ll / 2 + 0.02, 0x7a3a1a);
      city.collider(cx - lw / 2, cz - ll / 2, cx + lw / 2, cz + ll / 2, 1.4, 'wall');
    }
    for (let k = 0; k < rr.int(2, 5); k++) { const tx = rr.range(x0 + 0.5, x1 - 0.5), tz = rr.range(z0 + 0.5, z1 - 0.5); d.boxMM(tx - 0.3, 0.15, tz - 0.3, tx + 0.3, 0.15 + rr.range(0.3, 0.6), tz + 0.3, rr.pick([0x1f3a24, 0x151515, 0x3a3226])); }
    if (rr.chance(0.4)) { const tx = x1 - 1.2, tz = z0 + 1; d.boxMM(tx - 0.4, 0.5, tz - 0.3, tx + 0.4, 1.0, tz + 0.3, 0x9aa0a6, F.METAL); }
    if (rr.chance(0.5)) { d.boxMM(x0 + 0.5, 0.15, z1 - 1.6, x0 + 2.4, 1.3, z1 - 0.6, 0x2e5a3a); city.collider(x0 + 0.5, z1 - 1.6, x0 + 2.4, z1 - 0.6, 1.3, 'wall'); } // dumpster
  }
}

// the edge between Fuera Streets and the rest of Miami: an old rail line, fences, a welcome arch on Flagler
export function buildFueraEdge(city) {
  const x = FUERA.x1;
  const roadsZ = G.map.roads.filter((r) => r.dir === 'EW' && r.from < x - 10).map((r) => [r.at, r.w]).sort((a, b) => a[0] - b[0]);
  let z = FUERA.z0 + 2;
  for (const [rz, rw] of roadsZ) {
    const za = rz - rw / 2 - 1.5;
    if (za - z > 4) fenceLine(city, x, z, x, za, 2.2);
    z = rz + rw / 2 + 1.5;
  }
  if (FUERA.z1 - 2 - z > 4) fenceLine(city, x, z, x, FUERA.z1 - 2, 2.2);
  // rails along the fence
  const d = city.D(x - 2, 0);
  for (let zz = FUERA.z0 + 4; zz < FUERA.z1 - 4; zz += 40) {
    const b2 = city.D(x - 2.5, zz);
    for (const ox of [-3.2, -1.8]) b2.boxMM(x + ox - 0.05, 0.15, zz, x + ox + 0.05, 0.3, zz + 40, 0x7a6a5a, F.METAL);
    for (let k = 0; k < 40; k += 1.2) b2.boxMM(x - 3.6, 0.15, zz + k, x - 1.4, 0.22, zz + k + 0.25, 0x4a3a2a);
  }
  void d;
  // welcome arch over Flagler (z = 0)
  const a = city.B(x, 0);
  for (const s of [-1, 1]) { a.boxMM(x - 0.4, 0, s * 11 - 0.4, x + 0.4, 6.6, s * 11 + 0.4, 0x3a3f46, F.METAL); city.collider(x - 0.4, s * 11 - 0.4, x + 0.4, s * 11 + 0.4, 6.6, 'pole'); }
  a.boxMM(x - 0.3, 6.2, -11.4, x + 0.3, 7.6, 11.4, 0x1c1c22);
}

// ================================================================= El Patio: the San Fuerarara clubhouse
export function buildPatio(city, p) {
  const W = p.W, D = p.D, F_ = D / 2, B = -D / 2, Lx = -W / 2, Rx = W / 2;
  const box = (...a) => city.poiBox(p, ...a), det = (...a) => city.poiD(p, ...a);
  // compound wall with a wide gate, murals
  const wh = 2.6, gw = 7;
  box(Lx, F_ - 0.4, -gw / 2, F_, 0.15, wh, 0xc9a77a); box(gw / 2, F_ - 0.4, Rx, F_, 0.15, wh, 0xc9a77a);
  box(Lx, B, Lx + 0.4, F_, 0.15, wh, 0xc9a77a); box(Rx - 0.4, B, Rx, F_, 0.15, wh, 0xc9a77a);
  for (const lx of [-gw / 2 - 0.4, gw / 2]) box(lx, F_ - 0.6, lx + 0.4, F_ + 0.2, 0.15, 3.4, 0x3a3f46, F.METAL);
  for (let i = 0; i < 5; i++) det(Lx + 1 + i * 2.2, F_ + 0.01, Lx + 2.9 + i * 2.2, F_ + 0.04, 0.6, 1.6, [GANG_GREEN, 0xffe14d, 0xff2fa0, 0x29f0ff, GANG_GREEN][i], 255);
  // courtyard: string lights, grill, picnic table, plastic chairs
  const yz0 = B + 14;
  city.poiBox(p, Lx + 0.4, yz0, Rx - 0.4, F_ - 0.4, 0.15, 0.03, 0x8a7a66, 255, false);
  for (let lx = Lx + 2; lx < Rx - 1; lx += 2.4) det(lx - 0.1, (yz0 + F_) / 2 - 0.1, lx + 0.1, (yz0 + F_) / 2 + 0.1, 3.0, 0.15, 0xffe7a8, F.EMIT);
  box(Lx + 3, yz0 + 3, Lx + 5.2, yz0 + 3.9, 0.15, 0.9, 0x2a2a2a, F.METAL);
  box(Rx - 8, yz0 + 4, Rx - 4, yz0 + 5.2, 0.15, 0.78, 0x8a6a48);
  for (const lz of [yz0 + 3.3, yz0 + 5.9]) det(Rx - 8, lz, Rx - 4, lz + 0.35, 0.15, 0.45, 0x8a6a48);
  // the clubhouse
  const cz0 = B + 0.4, cz1 = yz0, ch = 4.2, door = [-1.6, 1.6];
  box(Lx + 0.4, cz1 - 0.3, door[0], cz1, 0.15, ch, 0xb07a52); box(door[1], cz1 - 0.3, Rx - 0.4, cz1, 0.15, ch, 0xb07a52);
  city.poiBox(p, door[0], cz1 - 0.3, door[1], cz1, 2.6, ch - 2.45, 0xb07a52, 255, false);
  box(Lx + 0.4, cz0, Rx - 0.4, cz0 + 0.3, 0.15, ch, 0xb07a52);
  city.poiBox(p, Lx + 0.4, cz0, Rx - 0.4, cz1, ch + 0.15, 0.3, 0x5a5856, 255, false, { bottom: true });
  city.poiBox(p, Lx + 0.6, cz0 + 0.3, Rx - 0.6, cz1 - 0.3, 0.16, 0.02, 0x7a6a58, 255, false);
  det(-6, cz1 + 0.01, 6, cz1 + 0.05, 3.0, 1.0, 0x151515); // sign board over the door (mural texture added at runtime)
  // inside: couches around a coffee table, TV, pool table, bar + fridge, map wall, Santo's chair, lights
  const lights = [];
  for (const lx of [-9, 0, 9]) { det(lx - 0.5, (cz0 + cz1) / 2 - 0.5, lx + 0.5, (cz0 + cz1) / 2 + 0.5, ch - 0.1, 0.1, 0xfff0c8, F.EMIT, { bottom: true }); const [x, z] = poiToWorld(p, lx, (cz0 + cz1) / 2); lights.push(x, ch - 0.5, z); }
  const sx = -8, sz = cz0 + 6;
  box(sx - 3.2, sz - 0.9, sx + 1.6, sz - 0.2, 0.15, 0.45, 0x2a4a3a); det(sx - 3.2, sz - 0.9, sx + 1.6, sz - 0.55, 0.6, 0.45, 0x2a4a3a);
  box(sx - 3.2, sz - 0.2, sx - 2.5, sz + 2.6, 0.15, 0.45, 0x2a4a3a); det(sx - 3.2, sz - 0.2, sx - 2.85, sz + 2.6, 0.6, 0.45, 0x2a4a3a);
  box(sx - 1.6, sz + 0.6, sx + 0.2, sz + 1.6, 0.15, 0.42, 0x5a3a22);
  det(sx - 1.3, sz + 0.8, sx - 0.9, sz + 1.0, 0.57, 0.25, 0x6aa84f); det(sx - 0.5, sz + 1.1, sx, sz + 1.4, 0.57, 0.08, 0xffe14d); // bottles + cash
  box(sx - 2.1, sz + 3.0, sx + 0.7, sz + 3.5, 0.15, 0.6, 0x2a2a30); det(sx - 2.0, sz + 2.95, sx + 0.6, sz + 3.0, 0.75, 1.4, 0x3a7adf, F.EMIT); // TV on a stand, facing the couch
  box(3, sz - 1, 7, sz + 1, 0.15, 0.85, 0x1f6b3a); det(2.9, sz - 1.1, 7.1, sz + 1.1, 0.95, 0.06, 0x4a2a1a); // pool table
  box(Rx - 3.2, cz0 + 0.6, Rx - 1.8, cz1 - 2, 0.15, 1.1, 0x2a2a30); det(Rx - 3.3, cz0 + 0.5, Rx - 1.7, cz1 - 1.9, 1.1, 0.08, 0xc9a75a, F.METAL);
  box(Rx - 1.3, cz0 + 0.5, Rx - 0.5, cz0 + 1.5, 0.15, 1.9, 0xc8ced6, F.METAL);
  for (let i = 0; i < 8; i++) det(Rx - 0.62, cz0 + 2.2 + i * 0.5, Rx - 0.55, cz0 + 2.5 + i * 0.5, 1.4 + (i % 3) * 0.3, 0.3, [0x3dff8b, 0xffd23f, 0xff5fa2, 0x29f0ff][i % 4], F.EMIT);
  det(-2, cz0 + 0.31, 2, cz0 + 0.36, 1.2, 2.2, 0xd9c8a0); // the map wall: Fuera Streets, pins + string
  for (let i = 0; i < 7; i++) det(-1.8 + i * 0.55, cz0 + 0.36, -1.7 + i * 0.55, cz0 + 0.4, 1.5 + (i % 3) * 0.5, 0.1, i % 2 ? 0xff2020 : GANG_GREEN, 255);
  det(-2.6, cz0 + 0.31, 2.6, cz0 + 0.34, 3.0, 0.9, GANG_GREEN); // the colors
  box(-0.6, cz0 + 1.2, 0.6, cz0 + 2.0, 0.15, 1.1, 0x3a1a1a); det(-0.6, cz0 + 1.2, 0.6, cz0 + 1.35, 1.0, 0.9, 0x3a1a1a); // Santo's chair
  // where people stand for scenes (local coords)
  const L = (lx, lz) => poiToWorld(p, lx, lz);
  p.hq = {
    gate: L(0, F_ + 1.5), yard: L(0, (yz0 + F_) / 2), door: L(0, cz1 + 1.2), inside: L(0, cz1 - 3),
    santo: L(0, cz0 + 2.6), chair: L(0, cz0 + 1.6), couch: [L(sx - 2.2, sz - 0.6), L(sx - 1.0, sz - 0.6), L(sx - 2.85, sz + 1.0)], pool: L(5, sz + 1.6), bar: L(Rx - 4, cz0 + 4),
    map: L(0, cz0 + 1.6), tv: L(sx - 0.7, sz + 3.2), grill: L(Lx + 4.1, yz0 + 5), table: L(Rx - 6, yz0 + 3), cars: [L(-6, F_ - 4), L(6, F_ - 4)],
    rect: (() => { const [a, b2] = L(Lx, cz0), [c, e] = L(Rx, cz1); return { x0: Math.min(a, c), x1: Math.max(a, c), z0: Math.min(b2, e), z1: Math.max(b2, e) }; })(),
  };
  p.lights = lights;
}

export function buildTaco(city, p) {
  const box = (...a) => city.poiBox(p, ...a), det = (...a) => city.poiD(p, ...a);
  box(-3.2, -2, 3.2, 1, 0.15, 3.0, 0xffffff); // food truck
  det(-3.2, 1.0, 3.2, 1.02, 0.6, 0.5, GANG_GREEN); det(-2.4, 1.0, 2.4, 1.03, 1.4, 1.1, 0x2b3d4f, F.EMIT);
  det(-2.8, 1.0, 2.8, 2.4, 2.55, 0.08, 0xff2fa0);
  for (const lx of [-2, 2]) { det(lx - 0.3, -2.05, lx + 0.3, -1.95, 0.15, 0.6, 0x151515); }
  for (const lx of [-4.5, 0, 4.5]) { det(lx - 0.7, 3.6, lx + 0.7, 4.8, 0.85, 0.06, 0xff7b3a); det(lx - 0.06, 4.14, lx + 0.06, 4.26, 0.15, 0.7, 0x333333); }
  det(-1.2, 1.4, 1.2, 1.5, 3.2, 0.7, 0xffe14d, F.EMIT);
  p.counter = poiToWorld(p, 0, 2.3);
}

export function buildHopCity(city, p) {
  const W = p.W, D = p.D, box = (...a) => city.poiBox(p, ...a), det = (...a) => city.poiD(p, ...a);
  box(-W / 2, -D / 2, W / 2, -D / 2 + 0.4, 0.15, 6, 0x2a2a30); box(-W / 2, -D / 2, -W / 2 + 0.4, D / 2, 0.15, 6, 0x2a2a30); box(W / 2 - 0.4, -D / 2, W / 2, D / 2, 0.15, 6, 0x2a2a30);
  box(-W / 2, D / 2 - 0.4, -6, D / 2, 0.15, 6, 0x2a2a30); box(6, D / 2 - 0.4, W / 2, D / 2, 0.15, 6, 0x2a2a30);
  city.poiBox(p, -6, D / 2 - 0.4, 6, D / 2, 4.6, 1.4, 0x2a2a30, 255, false);
  city.poiBox(p, -W / 2, -D / 2, W / 2, D / 2, 6.15, 0.3, 0x3a3f46, 255, false, { bottom: true });
  city.poiBox(p, -W / 2 + 0.4, -D / 2 + 0.4, W / 2 - 0.4, D / 2 - 0.4, 0.16, 0.02, 0x5a5f66, 255, false);
  det(-5, D / 2 + 0.01, 5, D / 2 + 0.06, 4.7, 1.2, 0xff2fa0, F.EMIT);
  // a lowrider up on the hydraulic lift, tool wall, tyre stacks
  det(-2.6, -3, 2.6, 3, 0.15, 0.2, 0xffc107); det(-0.2, -0.2, 0.2, 0.2, 0.35, 1.2, 0x9aa0a6, F.METAL);
  for (let i = 0; i < 8; i++) det(-W / 2 + 0.45, -6 + i * 1.4, -W / 2 + 0.5, -5.2 + i * 1.4, 1.6 + (i % 3) * 0.4, 0.5, 0x8a9096, F.METAL);
  for (let k = 0; k < 4; k++) det(W / 2 - 2.2, -D / 2 + 1, W / 2 - 1.2, -D / 2 + 2, 0.15 + k * 0.26, 0.24, 0x151515, 96);
  const lights = [];
  for (const lx of [-6, 6]) { det(lx - 1.5, -0.2, lx + 1.5, 0.2, 6.0, 0.1, 0xffffff, F.EMIT, { bottom: true }); const [x, z] = poiToWorld(p, lx, 0); lights.push(x, 5.6, z); }
  p.lights = lights; p.interior = { W, D, H: 6 };
  p.lift = poiToWorld(p, 0, 0); p.desk = poiToWorld(p, -W / 2 + 4, -D / 2 + 3);
  box(-W / 2 + 2.5, -D / 2 + 1.8, -W / 2 + 5.5, -D / 2 + 2.6, 0.15, 1.05, 0x5a3a22);
}

// ================================================================= Reba's hideout (a small port warehouse)
export function buildHideout(city) {
  const H = HIDEOUT, x0 = H.x0, x1 = H.x1, z0 = H.z0, z1 = H.z1, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, h = 6.5;
  const b = city.B(cx, cz), d = city.D(cx, cz);
  const wall = (a0, b0, a1, b1, col = 0x6f7a80) => { b.boxMM(a0, 0, b0, a1, h, b1, col); city.collider(a0, b0, a1, b1, h, 'wall', -1); };
  const dw = [H.door[0] - 4, H.door[0] + 4];
  wall(x0, z0, x1, z0 + 0.4); wall(x0, z0, x0 + 0.4, z1); wall(x1 - 0.4, z0, x1, z1);
  wall(x0, z1 - 0.4, dw[0], z1); wall(dw[1], z1 - 0.4, x1, z1);
  b.boxMM(dw[0], 4.2, z1 - 0.4, dw[1], h, z1, 0x6f7a80);
  b.boxMM(dw[0], 3.8, z1 - 0.35, dw[1], 4.2, z1 - 0.05, 0x9aa0a6, F.METAL); // rolled-up door
  for (let x = x0; x < x1; x += 1.2) { b.boxMM(x, 0, z1, x + 0.12, h, z1 + 0.08, 0x5a646a); b.boxMM(x, 0, z0 - 0.08, x + 0.12, h, z0, 0x5a646a); }
  b.boxMM(x0 - 0.3, h, z0 - 0.3, x1 + 0.3, h + 0.35, z1 + 0.3, 0x4a5258, 255, { bottom: true });
  b.boxMM(x0 + 0.4, 0.15, z0 + 0.4, x1 - 0.4, 0.17, z1 - 0.4, 0x6a6f74);
  d.boxMM(H.door[0] - 2.6, h - 1.05, z1 + 0.09, H.door[0] + 2.6, h - 0.25, z1 + 0.12, 0xd9d4c7); // sign board ("PIER 9 STORAGE")
  // lamps
  const lights = [];
  for (const [lx, lz] of [[cx - 6, cz], [cx + 4, cz - 4], [cx + 1, cz + 6]]) { d.boxMM(lx - 0.5, h - 1.3, lz - 0.5, lx + 0.5, h - 1.15, lz + 0.5, 0xfff0c8, F.EMIT, { bottom: true }); d.boxMM(lx - 0.03, h - 1.15, lz - 0.03, lx + 0.03, h, lz + 0.03, 0x222222); lights.push(lx, h - 1.7, lz); }
  // the planning board, centred on the back wall (the aisle from the door to it stays clear)
  const by = z0 + 0.45;
  d.boxMM(cx - 3.6, 0.9, by, cx + 3.6, 3.6, by + 0.1, 0x6a4a33); d.boxMM(cx - 3.4, 1.1, by + 0.1, cx + 3.4, 3.4, by + 0.12, 0xf0ead8);
  const pins = [[-2.8, 2.9, 0xc0392b], [-1.4, 2.6, 0x2471a3], [0, 3.0, 0xd4ac0d], [1.4, 2.7, 0x239b56], [2.8, 3.0, 0x8e44ad], [-2.0, 1.6, 0xffffff], [0.8, 1.5, 0xffffff], [2.4, 1.7, 0xffffff]];
  for (const [ox, oy, c] of pins) d.boxMM(cx + ox - 0.3, oy - 0.38, by + 0.12, cx + ox + 0.3, oy + 0.38, by + 0.15, c);
  for (let i = 0; i < pins.length - 1; i++) { const [ax, ay] = pins[i], [bx2, by2] = pins[i + 1]; d.boxMM(cx + Math.min(ax, bx2), (ay + by2) / 2 - 0.01, by + 0.15, cx + Math.max(ax, bx2), (ay + by2) / 2 + 0.01, by + 0.16, 0xd62828); }
  // the blueprint table: off to the left of the aisle
  const tx = cx - 5, tz = z0 + 9;
  b.boxMM(tx - 2, 0.15, tz - 1.1, tx + 2, 0.95, tz + 1.1, 0x5a3a22); city.collider(tx - 2, tz - 1.1, tx + 2, tz + 1.1, 1, 'wall');
  d.boxMM(tx - 1.8, 0.95, tz - 0.9, tx + 1.8, 0.97, tz + 0.9, 0x3a7adf, F.EMIT);
  for (let i = 0; i < 4; i++) d.boxMM(tx - 1.6 + i * 1.05, 0.97, tz - 0.8, tx - 1.55 + i * 1.05, 0.98, tz + 0.8, 0xe8f4ff);
  // Pixel's station along the left wall
  b.boxMM(x0 + 1, 0.15, cz - 2, x0 + 2.2, 0.9, cz + 2, 0x2a2a30); city.collider(x0 + 1, cz - 2, x0 + 2.2, cz + 2, 1, 'wall');
  for (let i = -1; i <= 1; i++) { d.boxMM(x0 + 1.1, 1.0, cz + i * 1.25 - 0.5, x0 + 1.2, 1.7, cz + i * 1.25 + 0.5, 0x111111); d.boxMM(x0 + 1.2, 1.05, cz + i * 1.25 - 0.45, x0 + 1.21, 1.65, cz + i * 1.25 + 0.45, [0x3dff8b, 0x29f0ff, 0x3a7adf][i + 1], F.EMIT); }
  // weapons rack (right wall), a little office (back-right), the sofa (front-left), crates (front-right)
  b.boxMM(x1 - 0.9, 0.15, cz - 2.5, x1 - 0.5, 2.5, cz + 2.5, 0x3a3f46); for (let i = 0; i < 4; i++) d.boxMM(x1 - 0.95, 1.0, cz - 1.9 + i * 1.25, x1 - 0.9, 2.1, cz - 1.7 + i * 1.25, 0x1a1a1a, F.METAL);
  city.collider(x1 - 0.9, cz - 2.5, x1 - 0.5, cz + 2.5, 2.5, 'wall');
  b.boxMM(x1 - 6, 0.15, z0 + 0.5, x1 - 0.5, 3.0, z0 + 4, 0xd9d4c7); city.collider(x1 - 6, z0 + 0.5, x1 - 0.5, z0 + 4, 3, 'wall');
  d.boxMM(x1 - 5, 1.2, z0 + 4.01, x1 - 2.5, 2.2, z0 + 4.04, 0x23303c, F.EMIT);
  b.boxMM(x0 + 1.5, 0.15, z1 - 5.6, x0 + 4.5, 0.6, z1 - 4.6, 0x6a1a22); d.boxMM(x0 + 1.5, 0.6, z1 - 4.6, x0 + 4.5, 1.1, z1 - 4.3, 0x6a1a22); city.collider(x0 + 1.5, z1 - 5.6, x0 + 4.5, z1 - 4.3, 1, 'wall');
  for (let i = 0; i < 4; i++) { const ox = x1 - 5 + (i % 2) * 2.1, oz = z1 - 5 - Math.floor(i / 2) * 2.1; b.boxMM(ox, 0.15, oz, ox + 2, 1.9, oz + 2, 0x8a6a48); city.collider(ox, oz, ox + 2, oz + 2, 1.9, 'wall'); }
  // named spots for scenes (always clear of furniture)
  city.hideout = {
    rect: { x0: x0 + 0.4, x1: x1 - 0.4, z0: z0 + 0.4, z1: z1 - 0.4 }, door: [H.door[0], z1 + 2], inside: [H.door[0], z1 - 3],
    board: [cx, by + 2.2], table: [tx, tz],
    tbFront: [tx, tz + 1.9], tbBack: [tx, tz - 1.9], tbLeft: [tx - 2.7, tz], tbRight: [tx + 2.7, tz],
    pc: [x0 + 3.0, cz], rack: [x1 - 2.2, cz], sofa: [x0 + 3, z1 - 5.1], van: [H.door[0], z1 + 6], lights,
  };
}

// ================================================================= the Gold Coast Federal Reserve
export function buildReserve(city, p) {
  const W = p.W, D = p.D, H = 15;
  city.room(p, W, D, H, 0xf1ebdf, 6, 0xe9e2d2, { win: false });
  const box = (...a) => city.poiBox(p, ...a), det = (...a) => city.poiD(p, ...a);
  const GOLD = 0xc9a75a, MARBLE = 0xf1ebdf, DARK = 0x2b2f36;
  // facade: 10 giant columns, steps, pediment, gold letters band
  for (let i = 0; i < 10; i++) { const lx = -W / 2 + 2.5 + i * (W - 5) / 9; if (Math.abs(lx) < 3.5) continue; box(lx - 0.8, D / 2 + 0.3, lx + 0.8, D / 2 + 1.9, 0.15, H, 0xffffff); det(lx - 1, D / 2 + 0.1, lx + 1, D / 2 + 2.1, H - 0.6, 0.6, GOLD, F.METAL); }
  city.poiBox(p, -W / 2, D / 2, W / 2, D / 2 + 2.4, H + 0.15, 1.6, 0xf4efe6, 255, false);
  city.poiBox(p, -W / 2 + 4, D / 2 + 2.3, W / 2 - 4, D / 2 + 2.45, H + 0.4, 1.0, GOLD, F.METAL, false);
  for (let k = 0; k < 3; k++) city.poiBox(p, -W / 2 + 1, D / 2 + 2.4 + k * 0.9, W / 2 - 1, D / 2 + 3.3 + k * 0.9, 0.15, 0.04, 0xe4ded2, 255, false);
  // ---- grand hall (front 22 m): checker marble, columns, chandeliers, security arches, tellers
  const hz0 = D / 2 - 22;
  for (let lx = -W / 2 + 1.4, i = 0; lx < W / 2 - 1.4; lx += 2.4, i++) for (let lz = hz0 + 1, j = 0; lz < D / 2 - 1; lz += 2.4, j++) if ((i + j) % 2) det(lx, lz, lx + 2.4, lz + 2.4, 0.17, 0.012, 0x2a2e36);
  for (const lx of [-14, -5, 5, 14]) for (const lz of [hz0 + 6, D / 2 - 7]) { box(lx - 0.7, lz - 0.7, lx + 0.7, lz + 0.7, 0.15, H, MARBLE); det(lx - 0.9, lz - 0.9, lx + 0.9, lz + 0.9, H - 0.8, 0.8, GOLD, F.METAL); }
  for (const lx of [-16, 0, 16]) { det(lx - 0.1, (hz0 + D / 2) / 2 - 0.1, lx + 0.1, (hz0 + D / 2) / 2 + 0.1, H - 3, 3, GOLD, F.METAL); det(lx - 2, (hz0 + D / 2) / 2 - 2, lx + 2, (hz0 + D / 2) / 2 + 2, H - 4.2, 1.4, 0xfff2cc, F.EMIT); }
  for (const lx of [-2.2, 2.2]) { box(lx - 0.15, D / 2 - 5, lx + 0.15, D / 2 - 4.6, 0.15, 2.4, 0x9aa0a6, F.METAL); }
  det(-2.35, D / 2 - 5, 2.35, D / 2 - 4.6, 2.4, 0.25, 0x9aa0a6, F.METAL); // metal detector arch
  // teller line across the hall + brass bars
  const tz = hz0 + 3;
  box(-W / 2 + 0.4, tz - 0.5, W / 2 - 8, tz + 0.5, 0.15, 1.2, 0x5a3a28);
  for (let lx = -W / 2 + 0.7; lx < W / 2 - 8; lx += 0.45) det(lx - 0.02, tz - 0.03, lx + 0.02, tz + 0.03, 1.35, 1.4, GOLD, F.METAL);
  for (let lx = -W / 2 + 3; lx < W / 2 - 8; lx += 4) det(lx - 0.3, tz - 0.4, lx + 0.3, tz - 0.2, 1.35, 0.12, 0x1f6b3a, F.EMIT);
  // the gold "GOLD COAST FEDERAL RESERVE" band inside
  det(-10, hz0 + 0.42, 10, hz0 + 0.46, H - 4, 1.2, GOLD, F.METAL);
  // ---- back of house: corridor, security office (Pixel's terminal), the security gate, the vault
  const cz = hz0; // wall between hall and back
  box(-W / 2, cz - 0.5, -3, cz, 0.15, H, 0xd9d2c4); box(3, cz - 0.5, W / 2, cz, 0.15, H, 0xd9d2c4);
  city.poiBox(p, -3, cz - 0.5, 3, cz, 3.4, H - 3.25, 0xd9d2c4, 255, false);
  // security gate (bars) in the doorway: closed until the crew hacks it
  const gate = (() => { const [a, b2] = poiToWorld(p, -3, cz - 0.3), [c, e] = poiToWorld(p, 3, cz - 0.1); return city.collider(Math.min(a, c), Math.min(b2, e), Math.max(a, c), Math.max(b2, e), 3.4, 'wall', -1); })();
  // security office: front-left corner of the hall (the terminal that controls the back gate)
  const so0 = -W / 2 + 0.4, so1 = -W / 2 + 8.5, sz0 = D / 2 - 7.6, sz1 = D / 2 - 0.4;
  box(so1, sz0 + 2.2, so1 + 0.3, sz1, 0.15, 4, 0xd9d2c4);
  box(so0, sz0, so1 + 0.3, sz0 + 0.3, 0.15, 4, 0xd9d2c4);
  for (let i = 0; i < 5; i++) { det(so0 + 0.1, sz0 + 1 + i * 1.2, so0 + 0.2, sz0 + 1.9 + i * 1.2, 1.4, 0.8, 0x111111); det(so0 + 0.2, sz0 + 1.05 + i * 1.2, so0 + 0.21, sz0 + 1.85 + i * 1.2, 1.45, 0.7, 0x3a8adf, F.EMIT); }
  box(so0 + 1, sz0 + 1.5, so0 + 2.2, sz0 + 6.5, 0.15, 0.85, DARK);
  det(so1 + 0.31, sz0 + 3, so1 + 0.34, sz0 + 4, 2.4, 0.4, 0xb0101f, F.EMIT); // "SECURITY" plate
  // vault room at the very back
  const vz = -D / 2 + 9;
  box(-W / 2, vz - 1, -2.6, vz, 0.15, 6, 0x8a8a8a); box(2.6, vz - 1, W / 2, vz, 0.15, 6, 0x8a8a8a);
  city.poiBox(p, -2.6, vz - 1, 2.6, vz, 4.6, 1.4, 0x8a8a8a, 255, false);
  det(-3.4, vz + 0.01, 3.4, vz + 0.05, 0.15, 5.0, 0x6a6f74, F.METAL); // vault frame
  const v0 = -D / 2 + 0.4, v1 = vz - 1;
  det(-W / 2 + 0.4, v0, W / 2 - 0.4, v1, 0.18, 0.01, 0x2a2c30);
  for (const [x0, x1] of [[-W / 2 + 0.5, -4], [4, W / 2 - 0.5]]) {
    det(x0, v0, x1, v0 + 0.12, 0.3, 4, 0xa8adb3, F.METAL);
    for (let y = 0.3; y <= 4.3; y += 0.45) det(x0, v0 + 0.12, x1, v0 + 0.15, y, 0.03, 0x5a5f66);
    for (let lx = x0; lx <= x1; lx += 0.55) det(lx, v0 + 0.12, lx + 0.03, v0 + 0.15, 0.3, 4, 0x5a5f66);
  }
  for (const lx of [-12, -6, 6, 12]) { det(lx - 1.4, -D / 2 + 3, lx + 1.4, -D / 2 + 4.4, 0.15, 0.15, 0x8a6a48); for (let row = 0; row < 4; row++) for (let i = 0; i < 5 - row; i++) det(lx - 1.2 + i * 0.5 + row * 0.25, -D / 2 + 3.2, lx - 0.8 + i * 0.5 + row * 0.25, -D / 2 + 4.2, 0.3 + row * 0.12, 0.12, 0xffc83d, F.METAL); }
  for (const lx of [-17, 17]) { det(lx - 0.7, -D / 2 + 5, lx + 0.7, -D / 2 + 6.2, 0.45, 0.7, 0x9aa0a6, F.METAL); for (let i = 0; i < 6; i++) det(lx - 0.6 + (i % 3) * 0.4, -D / 2 + 5.1 + ((i / 3) | 0) * 0.5, lx - 0.3 + (i % 3) * 0.4, -D / 2 + 5.5 + ((i / 3) | 0) * 0.5, 1.15, 0.2, 0x5fbf62); }
  p.tellers = [{ lx: -12, lz: tz - 1.6 }, { lx: -4, lz: tz - 1.6 }, { lx: 4, lz: tz - 1.6 }];
  p.vault = { lx: 0, lz: vz - 0.5, inner: { lz0: -D / 2 + 1.2, lz1: vz - 1.5 } };
  p.cashier = p.tellers[0];
  const L = (lx, lz) => poiToWorld(p, lx, lz);
  p.reserve = { gate, gateMesh: null, gateAt: L(0, cz - 0.2), terminal: L(so0 + 3.0, sz0 + 4.0), hall: L(0, D / 2 - 8), front: L(0, D / 2 + 5), vaultDoor: L(0, vz + 1.2), guardPosts: [L(-8, D / 2 - 4), L(8, D / 2 - 4), L(-10, hz0 + 8), L(10, hz0 + 8)], backHall: L(0, cz - 5) };
}

// ================================================================= runtime
export class Fuera {
  constructor(scene) {
    this.scene = scene;
    this.crews = [];        // homies hanging out (spawned near you)
    this.spots = [];
    const m = G.map;
    for (const b of m.blocks) if (b.land === 'fuera') {
      if (b.hangout) for (const h of b.hangout) this.spots.push({ x: h[0], z: h[1], crew: null });
      else if (b.roadS && Math.random() < 0.35) this.spots.push({ x: b.cx + rand(-8, 8), z: b.z1 + 1.2, crew: null });
    }
    this.patio = m.poi('patio'); this.taco = m.poi('taco'); this.hop = m.poi('hopcity');
    this.murals();
    this.reserveGate();
  }
  // big painted signs (canvas textures): the San Fuerarara mural, Hop City, Tacos, the welcome arch, Pier 9, the Reserve
  murals() {
    const sign = (w, h, draw, x, y, z, yaw, mw, mh) => {
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      draw(c.getContext('2d'), w, h);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(mw, mh), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c) }));
      m.position.set(x, y, z); m.rotation.y = yaw; this.scene.add(m); return m;
    };
    const graff = (x, txt, w, h, fill, stroke, font) => { x.fillStyle = fill; x.strokeStyle = stroke; x.lineWidth = 10; x.font = font; x.textAlign = 'center'; x.textBaseline = 'middle'; x.strokeText(txt, w / 2, h / 2 + 4); x.fillText(txt, w / 2, h / 2 + 4); };
    if (this.patio && this.patio.hq) {
      const p = this.patio;
      const [mx, mz] = poiToWorld(p, 0, -p.D / 2 + 14 + 0.06);
      sign(512, 96, (x, w, h) => { x.fillStyle = '#151515'; x.fillRect(0, 0, w, h); graff(x, 'SAN FUERARARA', w, h, '#2bd46a', '#0b3a1c', 'italic 900 64px Georgia, serif'); }, mx, 3.5, mz, p.yaw, 12, 0.95);
      const [gx, gz] = poiToWorld(p, 0, p.D / 2 + 0.06);
      sign(512, 128, (x, w, h) => { const g = x.createLinearGradient(0, 0, w, 0); g.addColorStop(0, '#ff2fa0'); g.addColorStop(0.5, '#ffe14d'); g.addColorStop(1, '#2bd46a'); x.fillStyle = '#c9a77a'; x.fillRect(0, 0, w, h); x.fillStyle = g; x.fillRect(10, 10, w - 20, h - 20); graff(x, 'EL PATIO', w, h, '#ffffff', '#111111', '900 70px Arial Black, Arial'); }, gx, 4.3, gz, p.yaw, 7.4, 1.7);
    }
    if (this.hop) { const [x, z] = poiToWorld(this.hop, 0, this.hop.D / 2 + 0.08); sign(512, 128, (c, w, h) => { c.fillStyle = '#12091f'; c.fillRect(0, 0, w, h); c.shadowColor = '#ff2fa0'; c.shadowBlur = 20; graff(c, 'HOP CITY CUSTOMS', w, h, '#ff7ac8', '#3a0a2a', 'italic 900 54px Georgia, serif'); }, x, 5.3, z, this.hop.yaw, 10, 1.2); }
    if (this.taco) { const [x, z] = poiToWorld(this.taco, 0, 1.06); sign(256, 64, (c, w, h) => { c.fillStyle = '#ffe14d'; c.fillRect(0, 0, w, h); graff(c, 'TACOS EL SANTO', w, h, '#c0392b', '#ffffff', '900 30px Arial'); }, x, 3.55, z, this.taco.yaw, 3.2, 0.8); }
    sign(1024, 128, (c, w, h) => { c.fillStyle = '#1c1c22'; c.fillRect(0, 0, w, h); graff(c, 'BIENVENIDOS A FUERA STREETS', w, h, '#2bd46a', '#000000', 'italic 900 60px Georgia, serif'); }, FUERA.x1 + 0.32, 6.9, 0, Math.PI / 2, 22, 1.3);
    sign(1024, 128, (c, w, h) => { c.fillStyle = '#1c1c22'; c.fillRect(0, 0, w, h); graff(c, 'BIENVENIDOS A FUERA STREETS', w, h, '#2bd46a', '#000000', 'italic 900 60px Georgia, serif'); }, FUERA.x1 - 0.32, 6.9, 0, -Math.PI / 2, 22, 1.3);
    if (G.city.hideout) { const hd = G.city.hideout; sign(512, 96, (c, w, h) => { c.fillStyle = '#d9d4c7'; c.fillRect(0, 0, w, h); c.fillStyle = '#2b3a4a'; c.font = '900 56px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('PIER 9 STORAGE', w / 2, h / 2 + 4); }, HIDEOUT.door[0], 5.85, HIDEOUT.z1 + 0.14, 0, 5, 0.8); void hd; }
    const res = G.map.poi('reserve');
    if (res) { const [x, z] = poiToWorld(res, 0, res.D / 2 + 2.47); sign(1024, 96, (c, w, h) => { c.fillStyle = '#c9a75a'; c.fillRect(0, 0, w, h); c.fillStyle = '#2a1d08'; c.font = 'bold 60px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('GOLD COAST FEDERAL RESERVE', w / 2, h / 2 + 4); }, x, 15.9, z, res.yaw, 46, 0.95); }
  }

  // the Reserve's security gate (opened by Pixel during the heist) + the heist state the missions flip
  reserveGate() {
    const res = G.map.poi('reserve');
    const R = res && res.reserve;
    const self = this;
    G.heist = {
      vaultOpen: false, gateOpen: false,
      openGate() { this.gateOpen = true; if (R) R.gate.on = false; bus.emit('sound', 'vault'); },
      reset() { this.vaultOpen = false; this.gateOpen = false; if (R) R.gate.on = true; },
    };
    if (!R) return;
    const b = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: 0x6a7078 });
    for (let i = 0; i < 13; i++) { const bar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 3.2, 0.06), mat); bar.position.set(-3 + i * 0.5, 1.75, 0); b.add(bar); }
    for (const y of [0.4, 1.8, 3.2]) { const rail = new THREE.Mesh(new THREE.BoxGeometry(6, 0.1, 0.1), mat); rail.position.set(0, y, 0); b.add(rail); }
    b.position.set(R.gateAt[0], 0, R.gateAt[1]); b.rotation.y = res.yaw;
    this.scene.add(b);
    this.gateMesh = b;
    void self;
  }

  get friendly() { return (G.save.data.gangStory || 0) >= 2; } // after chapter 2 the homies have your back

  update(dt) {
    const P = G.player, pc = P.char;
    if (this.gateMesh) { const want = G.heist.gateOpen ? 3.2 : 0; this.gateMesh.position.y += (want - this.gateMesh.position.y) * Math.min(1, dt * 1.5); }
    const inFuera = pc.x < FUERA.x1 + 60 && pc.x > FUERA.x0 - 60 && !P.interior;
    // hangout crews: 2-4 homies around a spot, chatting / dancing, near you only
    for (const s of this.spots) {
      const d = dist(s.x, s.z, pc.x, pc.z);
      if (!s.crew && inFuera && d < 90 && d > 25) {
        s.crew = [];
        const n = 2 + ((Math.random() * 3) | 0);
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2, x = s.x + Math.cos(a) * 1.3, z = s.z + Math.sin(a) * 1.3;
          const c = new Character(HOMIES[(Math.random() * HOMIES.length) | 0], x, z, Math.atan2(s.x - x, s.z - z));
          c.isPed = true; c.gang = 'fuera'; c.keep = true; c.y = 0.15; c.health = 90;
          const style = (Math.random() * 4) | 0, act = pick(['talk', 'talk', 'lean', 'listen', 'dance']);
          c.brain = new HangBrain(c, act, style);
          G.npc.add(c); s.crew.push(c);
        }
      } else if (s.crew && (d > 140 || !inFuera)) { for (const c of s.crew) if (!c.dead) G.npc.remove(c); else c.keep = false; s.crew = null; }
    }
    if (P.state !== 'alive' || pc.vehicle) return;
    // tacos (+HP), Hop City (buy a lowrider)
    if (this.taco && this.taco.counter && dist(this.taco.counter[0], this.taco.counter[1], pc.x, pc.z) < 3) G.places.setPrompt('Tacos al pastor ($8, +35 HP)', () => { if (!G.save.spend(8)) return G.ui.toast("You can't afford tacos"); pc.health = Math.min(P.maxHealth(), pc.health + 35); G.ui.toast('🌮 Que rico. +35 HP'); bus.emit('sound', 'heal'); });
    if (this.hop && this.hop.desk && dist(this.hop.desk[0], this.hop.desk[1], pc.x, pc.z) < 3) G.places.setPrompt('Hop City Customs: buy a lowrider', () => this.openHop());
  }
  openHop() {
    const cols = [0x7a1fa2, 0x0f7a5a, 0xc0392b, 0x1f5fbf, 0xd4ac0d, 0xe0e0e8, 0x111111], price = this.friendly ? 22000 : 28000, V = VEH.lowrider;
    openShop({ id: 'hop', name: 'Hop City Customs', line: this.friendly ? 'Familia price. Don\'t tell anybody.' : 'Candy paint, chrome wires, hydraulics.', sign: ['#4a1366', '#e04a9a'], foot: 'Goes straight to your garage. The Zamazama Car app brings it to you.',
      items: () => [{ id: 'lowrider', name: V.name, price, was: this.friendly ? 28000 : 0, pic: 'veh:lowrider:$', cols, desc: `Low, long and loud. Hold ${G.isTouch ? 'the wheelie button' : 'Shift'} to make it hop.`, specs: [['Top speed', `${Math.round(V.max * 3.6)} km/h`, V.max / 80], ['Acceleration', '', V.acc / 24], ['Turns heads', 'Always', 1]] }],
      buy: (it, h) => {
        if (!G.save.freeSpot()) { G.ui.toast('Your garage is full'); return; }
        if (!G.save.spend(price)) { G.ui.toast(`You need ${fmtMoney(price)}`); return; }
        G.save.garageAdd('lowrider', h.col); G.ui.closeDialog(); G.ui.bigText('LOW AND SLOW', '#ff7ac8', 'Your lowrider is in your garage (Zamazama Car delivers it)'); bus.emit('sound', 'cash'); return 'close';
      } });
  }
}

// homies hanging out: chat, lean, dance; turn hostile if you start trouble (until you're familia)
class HangBrain {
  constructor(c, act, style) { this.char = c; this.act = act; this.style = style; this.angry = 0; this.cd = rand(0.6, 1.4); }
  scare(x, z) { if (!G.fuera.friendly) this.angry = 30; }
  onHurt(from) { if (from === G.player.char) this.angry = 60; }
  update(dt) {
    const c = this.char, pc = G.player.char;
    if (c.dead) return;
    if (c.pose.state === 'ragdoll') { c.knockT -= dt; c.physics(dt, 0, 0, 3); if (c.knockT <= 0) { c.pose.state = 'stand'; c.pose.fall = 0; } return; }
    if (this.angry > 0 && G.player.state === 'alive') {
      this.angry -= dt;
      c.pose.activity = null; c.hostile = true;
      const dx = pc.x - c.x, dz = pc.z - c.z, d = Math.hypot(dx, dz) || 1;
      c.yaw = Math.atan2(dx, dz); c.pose.aim = true; c.weapon = 'pistol';
      c.physics(dt, d > 14 ? dx / d * 4 : 0, d > 14 ? dz / d * 4 : 0);
      this.cd -= dt;
      if (this.cd <= 0 && d < 40) { this.cd = rand(0.6, 1.3); const ex = pc.x + rand(-1.3, 1.3), ey = pc.y + 1.1, ez = pc.z + rand(-1.3, 1.3), oy = c.y + 1.45, l = Math.hypot(ex - c.x, ey - oy, ez - c.z); G.weapons.fire(c, 'pistol', c.x + (ex - c.x) / l * 0.6, oy, c.z + (ez - c.z) / l * 0.6, (ex - c.x) / l, (ey - oy) / l, (ez - c.z) / l, { dmgMul: 0.4 }); }
      return;
    }
    c.hostile = false; c.pose.aim = false; c.weapon = null;
    c.physics(dt, 0, 0);
    c.pose.activity = this.act; c.pose.style = this.style;
    // greet you when you walk by
    const d = dist(c.x, c.z, pc.x, pc.z);
    if (d < 6 && !pc.vehicle) { c.yaw += ((Math.atan2(pc.x - c.x, pc.z - c.z) - c.yaw + Math.PI * 3) % (Math.PI * 2) - Math.PI) * Math.min(1, dt * 3); if (!this.said && G.fuera.friendly) { this.said = 1; c.pose.activity = 'wave'; } }
  }
}
export { HangBrain };
void escapeHtml;
