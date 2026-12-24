// Metrorail: the elevated guideway (built into the city chunks) and the trains that run on it.
// Trains shuttle between MIA Airport and Brickell, stopping at every station, one track per direction.
import * as THREE from './three.js';
import { GeoBuilder, F } from './models.js';
import { G, bus } from './game.js';
import { MAT } from './render.js';
import { RAIL, SIDEWALK } from './map.js';
import { text, textPx } from './archi.js';

const DECK = RAIL.y;          // top of the deck
const TRACK = 1.65;           // track offset from the centre line
const CAR = 14, GAPC = 1.0, CARS = 3;
const HALF = (CARS * CAR + (CARS - 1) * GAPC) / 2; // trains stop centred on the platform
export const PLAT_Y = DECK + 0.9;    // platform floor
const L = 46;                 // station length
const WAIT = 12, TWAIT = 18;  // seconds at a station / at the end of the line
const DTS = 0.1, NT = 6;      // timetable sample step, trains on the line
const CX0 = 36, CX1 = 96;     // the crossover before each end of the line (arc metres before the end station)
export const stationName = (n) => ({ 'MIA AIRPORT': 'MIA Airport', 'GOVT CENTER': 'Government Center' })[n] || n.charAt(0) + n.slice(1).toLowerCase();
const fmtWait = (n) => `${Math.floor(n / 60)}:${String(Math.floor(n % 60)).padStart(2, '0')}`;
const angD = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

// dense centre line with rounded corners, plus arc-length lookup
let PATH = null;
export function railPath() {
  if (PATH) return PATH;
  const P = RAIL.pts, R = RAIL.turn, pts = [];
  const push = (x, z) => { const l = pts[pts.length - 1]; if (!l || Math.hypot(l[0] - x, l[1] - z) > 0.01) pts.push([x, z]); };
  push(P[0][0], P[0][1]);
  for (let i = 1; i < P.length - 1; i++) {
    const [ax, az] = P[i - 1], [bx, bz] = P[i], [cx, cz] = P[i + 1];
    const l1 = Math.hypot(bx - ax, bz - az), l2 = Math.hypot(cx - bx, cz - bz);
    const d1 = [(bx - ax) / l1, (bz - az) / l1], d2 = [(cx - bx) / l2, (cz - bz) / l2];
    const s = [bx - d1[0] * R, bz - d1[1] * R], e = [bx + d2[0] * R, bz + d2[1] * R];
    // straight run with a sample every 10 m, then a quadratic curve through the corner
    const n0 = Math.ceil(Math.hypot(s[0] - pts[pts.length - 1][0], s[1] - pts[pts.length - 1][1]) / 10);
    const st = pts[pts.length - 1].slice();
    for (let k = 1; k <= n0; k++) push(st[0] + (s[0] - st[0]) * k / n0, st[1] + (s[1] - st[1]) * k / n0);
    for (let k = 1; k <= 10; k++) { const t = k / 10, u = 1 - t; push(u * u * s[0] + 2 * u * t * bx + t * t * e[0], u * u * s[1] + 2 * u * t * bz + t * t * e[1]); }
  }
  const end = P[P.length - 1], st = pts[pts.length - 1].slice();
  const n1 = Math.ceil(Math.hypot(end[0] - st[0], end[1] - st[1]) / 10);
  for (let k = 1; k <= n1; k++) push(st[0] + (end[0] - st[0]) * k / n1, st[1] + (end[1] - st[1]) * k / n1);
  const S = [0];
  for (let i = 1; i < pts.length; i++) S.push(S[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const len = S[S.length - 1];
  // position + heading at arc length s, shifted sideways by off (right of travel = +)
  const at = (s, off = 0) => {
    s = Math.max(0, Math.min(len, s));
    let lo = 0, hi = S.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S[m] <= s) lo = m; else hi = m; }
    const t = (s - S[lo]) / Math.max(1e-6, S[hi] - S[lo]);
    const dx = pts[hi][0] - pts[lo][0], dz = pts[hi][1] - pts[lo][1], l = Math.hypot(dx, dz) || 1;
    return { x: pts[lo][0] + dx * t - dz / l * off, z: pts[lo][1] + dz * t + dx / l * off, dx: dx / l, dz: dz / l };
  };
  // arc length of the point on the line closest to (x, z)
  const project = (x, z) => {
    let best = 0, bd = 1e18;
    for (let i = 1; i < pts.length; i++) {
      const [ax, az] = pts[i - 1], [bx, bz] = pts[i], vx = bx - ax, vz = bz - az, L2 = vx * vx + vz * vz || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / L2));
      const d = (ax + vx * t - x) ** 2 + (az + vz * t - z) ** 2;
      if (d < bd) { bd = d; best = S[i - 1] + Math.sqrt(L2) * t; }
    }
    return best;
  };
  const stations = RAIL.stations.map((st) => ({ ...st, s: project(st.x, st.z) })).sort((a, b) => a.s - b.s);
  PATH = { pts, S, len, at, project, stations };
  return PATH;
}

// ------------------------------------------------------------------ static geometry
export function buildMetro(city) {
  const P = railPath(), m = city.map;
  const nearNode = (x, z) => m.nodes.some((n) => Math.abs(n.x - x) < (n.size || 8) + 3 && Math.abs(n.z - z) < (n.size || 8) + 3);
  const CONC = 0xbdb8ae, DARK = 0x8f8a82;
  for (let i = 1; i < P.pts.length; i++) {
    const [ax, az] = P.pts[i - 1], [bx, bz] = P.pts[i];
    const mx = (ax + bx) / 2, mz = (az + bz) / 2, len = Math.hypot(bx - ax, bz - az), yaw = Math.atan2(bx - ax, bz - az);
    const b = city.B(mx, mz);
    b.push(new THREE.Matrix4().makeTranslation(mx, 0, mz).multiply(new THREE.Matrix4().makeRotationY(yaw)));
    b.box(0, DECK - 0.5, 0, 5.4, 0.5, len + 0.06, CONC);                         // deck slab
    b.box(0, DECK - 1.6, 0, 3.0, 1.1, len + 0.06, DARK, 255, { top: false });     // box girder
    b.box(-2.55, DECK, 0, 0.3, 0.75, len + 0.06, CONC, 255, { bottom: false });   // parapets
    b.box(2.55, DECK, 0, 0.3, 0.75, len + 0.06, CONC, 255, { bottom: false });
    for (const t of [-TRACK, TRACK]) for (const r of [-0.72, 0.72]) b.box(t + r, DECK, 0, 0.09, 0.16, len + 0.06, 0x6e6a66, F.METAL, { bottom: false });
    b.pop();
    // the guideway is solid for helicopters and planes, cars drive underneath
    const pad = 2.8;
    city.collider(Math.min(ax, bx) - pad, Math.min(az, bz) - pad, Math.max(ax, bx) + pad, Math.max(az, bz) + pad, DECK + 0.75, 'rail', DECK - 1.7);
  }
  // T-shaped piers in the middle of the road, never inside an intersection
  for (let s = 6; s < P.len - 2; s += 24) {
    const p = P.at(s);
    if (nearNode(p.x, p.z)) continue;
    const yaw = Math.atan2(p.dx, p.dz), b = city.B(p.x, p.z);
    b.push(new THREE.Matrix4().makeTranslation(p.x, 0, p.z).multiply(new THREE.Matrix4().makeRotationY(yaw)));
    b.box(0, 0, 0, 1.3, DECK - 2.6, 1.3, CONC);
    b.taper(0, DECK - 2.6, 0, 1.3, 1.3, 1.0, 4.6, 1.6, CONC);
    b.box(0, 0, 0, 1.7, 0.45, 1.7, 0xd8d2c4, 255, { bottom: false }); // crash barrier around the base
    b.pop();
    city.collider(p.x - 0.75, p.z - 0.75, p.x + 0.75, p.z + 0.75, DECK - 1.6, 'pole');
  }
  // stations: side platforms, a long canopy, glass wind screens and the name on both ends
  for (const st of P.stations) {
    const p = P.at(st.s), yaw = Math.atan2(p.dx, p.dz);
    const b = city.B(p.x, p.z), d = city.D(p.x, p.z);
    const M = new THREE.Matrix4().makeTranslation(p.x, 0, p.z).multiply(new THREE.Matrix4().makeRotationY(yaw));
    b.push(M); d.push(M);
    for (const sd of [-1, 1]) {
      const x = sd * 4.3;
      b.box(x, DECK - 0.5, 0, 3.4, 1.4, L, 0xd8d2c4, 255, { bottom: true });        // platform
      d.box(sd * 2.75, DECK + 0.89, 0, 0.5, 0.02, L, 0xffd23f);                     // yellow edge
      b.box(sd * 6.05, DECK + 0.9, 0, 0.1, 2.4, L, 0x9fc4d8, F.GLASS, { bottom: false }); // wind screen
      for (let z = -L / 2 + 2; z <= L / 2 - 2; z += 7) {
        d.box(x + sd * 1.2, DECK + 0.9, z, 0.25, 4.0, 0.25, 0x2a5a8a, F.METAL, { bottom: false, top: false });
        if (Math.abs(z) < L / 2 - 4) { d.box(x - sd * 0.2, DECK + 0.9, z + 3.5, 1.8, 0.45, 0.45, 0x8a5a33, 255, { bottom: false }); }
      }
    }
    // the station sits on two wide T-piers in the middle of the road (out of the traffic lanes)
    for (const z of [-L / 2 + 5, L / 2 - 5]) { b.box(0, 0, z, 1.4, DECK - 2.6, 1.4, 0xbdb8ae); b.taper(0, DECK - 2.6, z, 1.4, 1.4, 1.1, 11.5, 2.2, 0xbdb8ae); b.box(0, 0, z, 1.8, 0.45, 1.8, 0xd8d2c4, 255, { bottom: false }); }
    // canopy (white wave roof) + lights underneath
    b.hexa([[-6.6, DECK + 4.9, -L / 2], [6.6, DECK + 4.9, -L / 2], [6.6, DECK + 4.9, L / 2], [-6.6, DECK + 4.9, L / 2],
      [-6.6, DECK + 5.3, -L / 2], [6.6, DECK + 5.3, -L / 2], [6.6, DECK + 5.3, L / 2], [-6.6, DECK + 5.3, L / 2]], 0xf4f4f0, 255, { bottom: true });
    b.hexa([[-3.2, DECK + 5.3, -L / 2], [3.2, DECK + 5.3, -L / 2], [3.2, DECK + 5.3, L / 2], [-3.2, DECK + 5.3, L / 2],
      [-1.4, DECK + 6.5, -L / 2], [1.4, DECK + 6.5, -L / 2], [1.4, DECK + 6.5, L / 2], [-1.4, DECK + 6.5, L / 2]], 0xf4f4f0, 255);
    for (let z = -L / 2 + 3; z < L / 2 - 2; z += 6) d.box(0, DECK + 4.82, z, 8, 0.08, 0.6, 0xfff2d0, F.EMIT, { top: false });
    for (const ez of [-L / 2 - 0.02, L / 2 + 0.02]) {
      const sgn = ez < 0 ? -1 : 1;
      d.push(new THREE.Matrix4().makeTranslation(0, 0, ez).multiply(new THREE.Matrix4().makeRotationY(sgn < 0 ? Math.PI : 0)));
      d.box(0, DECK + 3.4, 0.05, 10, 1.3, 0.12, 0x1d4f8a, 255, { back: false });
      const px = textPx(st.name, 9, 0.8);
      text(d, st.name, 0, DECK + 3.4 + (1.3 - px * 5) / 2, 0.12, px, 0xffffff, F.EMIT);
      d.pop();
    }
    b.pop(); d.pop();
    // ---- you can walk the platforms: floors you stand on, an invisible rail along the track edge, the wind screens,
    // railings at both ends and the canopy overhead (local x = metres left of the line, z = metres along it)
    const R = (x0, x1, z0, z1) => { const a = P.at(st.s + z0, -x0), c = P.at(st.s + z1, -x1); return [Math.min(a.x, c.x), Math.min(a.z, c.z), Math.max(a.x, c.x), Math.max(a.z, c.z)]; };
    const col = (r, y0, h, kind = 'wall') => city.collider(r[0], r[1], r[2], r[3], h, kind, y0);
    for (const sd of [-1, 1]) {
      col(R(sd * 2.6, sd * 6.0, -L / 2, L / 2), DECK - 0.6, PLAT_Y, 'rail');
      col(R(sd * 2.45, sd * 2.6, -L / 2, L / 2), PLAT_Y, PLAT_Y + 1.5);
      col(R(sd * 6.0, sd * 6.15, -L / 2, L / 2), PLAT_Y, PLAT_Y + 1.7);
      for (const ez of [-L / 2, L / 2]) {
        if (st.name === 'MIA AIRPORT' && (P.at(st.s + ez).z < st.z)) continue; // (this end leads straight into the terminal)
        col(R(sd * 2.45, sd * 6.15, ez - 0.12, ez + 0.12), PLAT_Y, PLAT_Y + 1.4);
        d.push(M); d.box(sd * 4.3, PLAT_Y, ez - Math.sign(ez) * 0.05, 3.4, 1.1, 0.08, 0x9aa3aa, F.METAL, { bottom: false }); d.pop();
      }
    }
    col(R(-6.6, 6.6, -L / 2, L / 2), DECK + 4.9, DECK + 6.5, 'rail');
    // ---- the street entrance: a glass lift tower just past the sidewalk, and a covered bridge over the traffic lanes to
    // the near platform. Pick the first spot that's clear of buildings and cross streets.
    const nr = m.nearestRoad(p.x, p.z), rw = (nr && (nr.edge.w || (nr.edge.road && nr.edge.road.w))) || 20;
    const kc = rw / 2 + SIDEWALK + 1.5, KH = 1.25; // tower centre (metres off the line) + half its width
    const blocked = (r) => city.colliders.some((c) => c.on && c.y0 < 3 && c.x0 < r[2] + 0.15 && c.x1 > r[0] - 0.15 && c.z0 < r[3] + 0.15 && c.z1 > r[1] - 0.15)
      || m.roadRects.some((q) => q.x0 < r[2] && q.x1 > r[0] && q.z0 < r[3] && q.z1 > r[1]);
    const tries = [18.5, -18.5, 11.6, -11.6, 4.6, -4.6];
    for (let u = 20; u >= -20; u -= 0.5) tries.push(u); // a narrow gap between two buildings will do
    let pick = null;
    for (const ku of tries) {
      for (const side of [1, -1]) if (!blocked(R(-side * (kc - KH), -side * (kc + KH), ku - KH, ku + KH))) { pick = { ku, side }; break; }
      if (pick) break;
    }
    const { ku, side } = pick || { ku: 18.5, side: 1 }; // (nowhere clear: the tower stands in the shopfront)
    const kx = -side * kc, tw = side; // tw: local x direction from the tower towards the road
    b.push(M); d.push(M);
    b.box(kx, 0, ku, KH * 2 + 0.1, 0.3, KH * 2 + 0.1, 0xd8d2c4, 255, { bottom: false });
    b.box(kx, 0.3, ku, KH * 2 - 0.1, DECK + 3.3, KH * 2 - 0.1, 0x9fc4d8, F.GLASS, { bottom: false, top: false });
    b.box(kx, DECK + 3.6, ku, KH * 2 + 0.2, 0.35, KH * 2 + 0.2, 0xf4f4f0);
    for (const cx of [-1, 1]) for (const cz of [-1, 1]) d.box(kx + cx * (KH - 0.06), 0.3, ku + cz * (KH - 0.06), 0.16, DECK + 3.3, 0.16, 0x2a5a8a, F.METAL, { bottom: false, top: false });
    d.box(kx + tw * (KH - 0.02), 0.3, ku, 0.08, 2.4, 1.4, 0x5a6570, F.METAL);              // lift doors (street)
    d.box(kx + tw * KH, 2.85, ku, 0.06, 0.6, KH * 2 - 0.2, 0xff7b1a, 255);                 // orange sign band
    d.push(new THREE.Matrix4().makeTranslation(kx + tw * (KH + 0.04), 0, ku).multiply(new THREE.Matrix4().makeRotationY(tw * Math.PI / 2)));
    { const px = textPx('METRORAIL', KH * 2 - 0.4, 0.4); text(d, 'METRORAIL', 0, 2.85 + (0.6 - px * 5) / 2, 0, px, 0xffffff, F.EMIT); }
    d.pop();
    const blen = kc - KH + 0.1 - 6.15, bcx = -side * (6.15 + kc - KH + 0.1) / 2;
    b.box(bcx, DECK + 0.35, ku, blen, 0.55, 2.4, CONC);                                    // bridge deck
    b.box(bcx, DECK + 3.3, ku, blen, 0.25, 2.6, 0xf4f4f0);                                 // bridge roof
    for (const sz of [-1.15, 1.15]) b.box(bcx, DECK + 0.9, ku + sz, blen, 2.4, 0.08, 0x9fc4d8, F.GLASS, { bottom: false, top: false });
    for (const sd of [-1, 1]) {                                                            // lift doors on both platforms
      d.box(sd * 5.98, PLAT_Y, ku, 0.12, 2.7, 2.0, 0x2a5a8a, F.METAL, { bottom: false });
      d.box(sd * 5.9, PLAT_Y + 0.05, ku, 0.05, 2.3, 1.4, 0x8a96a0, F.METAL, { bottom: false });
      d.box(sd * 5.9, PLAT_Y + 2.45, ku, 0.05, 0.3, 1.0, 0xffd23f, F.EMIT, { bottom: false });
    }
    b.pop(); d.pop();
    col(R(kx - KH, kx + KH, ku - KH, ku + KH), -5, DECK + 3.95);
    const door = P.at(st.s + ku, side * (kc - KH - 1.0));
    st.kiosk = { ku, side, kc, door: { x: door.x, z: door.z }, out: Math.atan2(-door.dz * side, door.dx * side) + Math.PI };
    for (const z of [-L / 2 + 5, L / 2 - 5]) { const q = P.at(st.s + z); city.collider(q.x - 0.9, q.z - 0.9, q.x + 0.9, q.z + 0.9, DECK - 1.6, 'pole'); }
  }
}

// ------------------------------------------------------------------ trains
function carGeometry() {
  const b = new GeoBuilder();
  const W = 3.05, H = 3.5, L = CAR, y0 = 0.7;
  const silver = 0xd6dbe0;
  b.box(0, y0, 0, W, H, L, silver, F.METAL, { bottom: true });
  // window band, stripes, doors
  for (const s of [-1, 1]) {
    const x = s * (W / 2 + 0.01);
    const q = (z0, z1, ya, yb, col, flag = 255) => s > 0
      ? b.quad([x, ya, z1], [x, ya, z0], [x, yb, z0], [x, yb, z1], col, flag)
      : b.quad([x, ya, z0], [x, ya, z1], [x, yb, z1], [x, yb, z0], col, flag);
    q(-L / 2 + 0.6, L / 2 - 0.6, y0 + 1.75, y0 + 2.75, 0x1b2a3a, F.EMIT);
    q(-L / 2, L / 2, y0 + 1.1, y0 + 1.3, 0xff7b1a);
    q(-L / 2, L / 2, y0 + 0.85, y0 + 1.05, 0x2bb24c);
    for (const dz of [-L / 4, L / 4]) q(dz - 0.75, dz + 0.75, y0 + 0.2, y0 + 3.0, 0xaeb4ba, F.METAL);
  }
  // cab windows + lights at both ends
  for (const s of [-1, 1]) {
    const z = s * (L / 2 + 0.01);
    const q = (x0, x1, ya, yb, col, flag = 255) => s > 0
      ? b.quad([x0, ya, z], [x1, ya, z], [x1, yb, z], [x0, yb, z], col, flag)
      : b.quad([x1, ya, z], [x0, ya, z], [x0, yb, z], [x1, yb, z], col, flag);
    q(-1.3, 1.3, y0 + 1.8, y0 + 2.9, 0x1b2a3a, F.EMIT);
    q(-1.3, -0.9, y0 + 0.6, y0 + 0.85, 0xfff2c0, F.EMIT); q(0.9, 1.3, y0 + 0.6, y0 + 0.85, 0xfff2c0, F.EMIT);
  }
  // roof units + bogies
  b.box(0, y0 + H, -L / 4, 1.6, 0.4, 2.4, 0xaeb4ba, F.METAL);
  b.box(0, y0 + H, L / 4, 1.6, 0.4, 2.4, 0xaeb4ba, F.METAL);
  for (const z of [-L / 2 + 2.5, L / 2 - 2.5]) b.box(0, 0.05, z, 2.4, 0.7, 2.6, 0x2a2a2a);
  return b.build();
}

// sideways offset of a car at arc length sc on a train heading d: keep right, except on the crossover before each end of
// the line, where an arriving train moves over to the track it will leave on
function offAt(d, sc) {
  const st = railPath().stations, q = ((d > 0 ? st[st.length - 1].s : st[0].s) - sc) * d;
  if (q >= CX1) return TRACK * d;
  if (q <= CX0) return -TRACK * d;
  const k = (q - CX0) / (CX1 - CX0);
  return TRACK * d * (2 * k * k * (3 - 2 * k) - 1);
}

// one full round trip, sampled every DTS seconds: [lead arc position, heading, station index while stopped (else -1)].
// Every train runs the same loop at its own phase, so they never bunch up, and every client that starts the clock from
// the wall time sees the same trains in the same places.
function timetable() {
  const st = railPath().stations, N = st.length, SUB = 5, h = DTS / SUB;
  const S = [], ev = {};
  let d = 1, s = st[0].s + HALF, v = 0, t = 0, wait = TWAIT, stop = 0, next = -1, T = 0;
  ev['0:1'] = { j: 0, d: 1, t0: 0, t1: TWAIT };
  S.push([s, d, stop]);
  for (let guard = 0; guard < 100000 && !T; guard++) {
    for (let k = 0; k < SUB; k++) {
      t += h;
      if (stop >= 0) { wait -= h; if (wait <= 0) { next = stop + d; stop = -1; } continue; }
      const target = st[next].s + d * HALF, left = (target - s) * d;
      v = Math.min(17, Math.sqrt(2 * Math.max(0, left)) + 0.3, v + 1.3 * h);
      if (v * h < left) { s += v * h * d; continue; }
      s = target; v = 0; stop = next;
      const end = (stop === N - 1 && d > 0) || (stop === 0 && d < 0);
      if (end) { d = -d; s = st[stop].s + d * HALF; } // change ends: same carriages, the other cab leads
      if (stop === 0) { T = t; break; } // back at the airport: one full cycle
      wait = end ? TWAIT : WAIT;
      ev[stop + ':' + d] = { j: stop, d, t0: t, t1: t + wait };
    }
    if (!T) S.push([s, d, stop]);
  }
  return { S, ev, T };
}

export class Metro {
  constructor(scene) {
    this.P = railPath();
    this.tt = timetable();
    this.trains = [];
    for (let k = 0; k < NT; k++) this.trains.push({ ph: k * this.tt.T / NT, s: 0, d: 1, stop: -1, ct: 0 });
    this.clock = Date.now() / 1000;
    this.riding = null;   // { k, t, c, idle, dist }
    this.where = null;    // the platform you're standing on: { j, d, f }
    this.mesh = new THREE.InstancedMesh(carGeometry(), MAT.inst, NT * CARS);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = !!(G.R && G.R.ultra);
    scene.add(this.mesh);
    this.m4 = new THREE.Matrix4();
    for (const t of this.trains) this.state(t);
    this.place();
  }
  endName(d) { const st = this.P.stations; return (d > 0 ? st[st.length - 1] : st[0]).name; }
  state(t) {
    const { S, T } = this.tt;
    const ct = (((this.clock + t.ph) % T) + T) % T, f = ct / DTS, i = Math.min(S.length - 1, Math.floor(f));
    const a = S[i], b = S[i + 1] || S[0];
    t.ct = ct; t.d = a[1]; t.stop = a[2];
    t.s = a[0] + (b[1] === a[1] ? (b[0] - a[0]) * (f - i) : 0);
  }
  // the stop a standing train is making, while its doors are open
  doorsOpen(t) {
    if (!t || t.stop < 0) return null;
    const e = this.tt.ev[t.stop + ':' + t.d];
    return e && t.ct >= e.t0 + 1.2 && t.ct <= e.t1 - 1.2 ? e : null;
  }
  // seconds until the next train leaves station j heading d (0: one is standing there now)
  nextIn(j, d) {
    const e = this.tt.ev[j + ':' + d], T = this.tt.T;
    if (!e) return Infinity;
    let best = Infinity;
    for (const t of this.trains) {
      if (t.ct >= e.t0 && t.ct <= e.t1 - 1.2) return 0;
      best = Math.min(best, (((e.t0 - t.ct) % T) + T) % T);
    }
    return best;
  }
  nextStation(t) {
    const st = this.P.stations, mid = t.s - t.d * HALF;
    let best = t.d > 0 ? st.length - 1 : 0;
    for (let j = 0; j < st.length; j++) if ((st[j].s - mid) * t.d > 0 && Math.abs(st[j].s - mid) < Math.abs(st[best].s - mid)) best = j;
    return best;
  }
  update(dt) {
    this.clock += dt;
    // online: keep everyone's clock on the wall time so the trains match (not while you're aboard: no jumps)
    if (G.net && G.net.connected && !this.riding && (this._sync = (this._sync || 0) - dt) <= 0) {
      this._sync = 5;
      const w = Date.now() / 1000;
      if (Math.abs(w - this.clock) > 1.5) this.clock = w;
    }
    for (const t of this.trains) this.state(t);
    this.place();
    if (this.riding) this.ride();
    this.hudTick();
  }
  place() {
    const P = this.P, m4 = this.m4;
    let i = 0;
    for (const t of this.trains) {
      for (let k = 0; k < CARS; k++) {
        const sc = t.s - t.d * (CAR / 2 + k * (CAR + GAPC));
        const a = P.at(sc - 5, offAt(t.d, sc - 5)), b = P.at(sc + 5, offAt(t.d, sc + 5));
        const yaw = Math.atan2(b.x - a.x, b.z - a.z);
        m4.makeRotationY(yaw).setPosition((a.x + b.x) / 2, DECK + 0.16, (a.z + b.z) / 2);
        this.mesh.setMatrixAt(i++, m4);
      }
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  // ---------------------------------------------------------------- riding
  // aboard: you're in the middle car (hidden), the camera orbits the train (player.js hands it over)
  ride() {
    const P = G.player, pc = P.char, R = this.riding;
    if (P.state !== 'alive') { this.leave(); return; }
    const t = this.trains[R.k], mid = t.s - t.d * HALF, c = this.P.at(mid, offAt(t.d, mid));
    pc.x = c.x; pc.z = c.z; pc.y = DECK + 0.86; pc.vx = pc.vz = pc.vy = 0;
    pc.hidden = true; pc.floorRef = null; pc.weapon = null;
    pc.yaw = Math.atan2(c.dx * t.d, c.dz * t.d);
    R.t = t; R.c = c;
    const open = !!this.doorsOpen(t);
    if (open && !R.open) bus.emit('sound', 'ping');
    R.open = open;
  }
  camera(dt, look) {
    const P = G.player, cam = G.camera, R = this.riding, c = R && R.c;
    if (!c) return;
    const sens = G.save.data.settings.invertY ? -1 : 1;
    if (Math.abs(look.x) + Math.abs(look.y) > 0) R.idle = 0; else R.idle += dt;
    P.camYaw -= look.x;
    P.camPitch = Math.max(0.02, Math.min(1.0, P.camPitch + look.y * sens));
    if (R.idle > 2.5) { // drift back to a three-quarter view from behind
      P.camYaw += angD(Math.atan2(c.dx * R.t.d, c.dz * R.t.d) + 0.55, P.camYaw) * Math.min(1, dt * 0.6);
      P.camPitch += (0.22 - P.camPitch) * Math.min(1, dt * 0.8);
    }
    const tx = c.x, ty = DECK + 2.6, tz = c.z, cp = Math.cos(P.camPitch), sp = Math.sin(P.camPitch);
    const dx = -Math.sin(P.camYaw) * cp, dy = sp, dz = -Math.cos(P.camYaw) * cp;
    let dd = 19;
    const hit = G.city.raycast(tx, ty, tz, dx, dy, dz, dd + 0.4);
    if (hit < dd + 0.4) dd = Math.max(3, hit - 0.4);
    R.dist = R.dist ? R.dist + (dd - R.dist) * Math.min(1, dt * 6) : dd;
    const cx = tx + dx * R.dist, cz = tz + dz * R.dist;
    const cy = Math.max(ty + dy * R.dist, G.map.groundY(cx, cz) + 0.5);
    cam.position.set(cx, cy, cz);
    cam.lookAt(tx, ty, tz);
    if (Math.abs(cam.fov - 64) > 0.2) { cam.fov += (64 - cam.fov) * Math.min(1, dt * 4); cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();
  }
  board(t) {
    const P = G.player, pc = P.char;
    if (!t || !this.doorsOpen(t)) return;
    G.ui.fade();
    bus.emit('sound', 'door');
    this.riding = { k: this.trains.indexOf(t), t, c: null, idle: 0, dist: 0, open: true };
    P.aiming = false; pc.weapon = null;
    P.camYaw = Math.atan2(this.P.at(t.s).dx * t.d, this.P.at(t.s).dz * t.d) + 0.55; P.camPitch = 0.22;
    this.ride();
    G.ui.toast(`🚇 Aboard for ${stationName(this.endName(t.d))}. Get off at any stop while the doors are open.`);
  }
  alight() {
    const R = this.riding, t = R && R.t, e = this.doorsOpen(t);
    if (!e) return;
    this.riding = null;
    const P = G.player, pc = P.char, s = this.P.stations[e.j];
    G.ui.fade();
    bus.emit('sound', 'door');
    const c = this.P.at(s.s + (Math.random() * 14 - 7), t.d * 3.7);
    pc.x = c.x; pc.z = c.z; pc.y = PLAT_Y + 0.02; pc.vx = pc.vz = pc.vy = 0; pc.hidden = false;
    pc.yaw = Math.atan2(-c.dz * t.d, c.dx * t.d); // facing away from the train
    P.camYaw = pc.yaw; P.camPitch = 0.25;
    G.ui.toast(s.name === 'MIA AIRPORT' ? '🚇 MIA Airport. Walk off the end of the platform, straight into the terminal' : `🚇 ${stationName(s.name)}. The lift down to the street is by the glass bridge.`);
  }
  // off the train without a stop (wasted, respawned, warped somewhere)
  leave() {
    if (!this.riding) return;
    this.riding = null;
    G.player.char.hidden = false;
  }

  // ---------------------------------------------------------------- the stations
  // the station lifts: street level, and the platform for each direction a train leaves in
  lift(j, from) {
    const st = this.P.stations, s = st[j], opts = [];
    const plat = (d) => {
      const n = this.nextIn(j, d);
      return { label: `Platform · to ${stationName(this.endName(d))}`, sub: from === d ? 'You are here' : n === 0 ? 'Train boarding now' : `Next train in ${fmtWait(n)}`, ok: from !== d, to: d };
    };
    if (j < st.length - 1) opts.push(plat(1));
    if (j > 0) opts.push(plat(-1));
    opts.push({ label: 'Street level', sub: from === 0 ? 'You are here' : G.map.districtAt(s.kiosk.door.x, s.kiosk.door.z), ok: from !== 0, to: 0 });
    G.elevator.open({ title: `Metrorail · ${stationName(s.name)}`, opts, onPick: (o) => this.arrive(j, o.to) });
  }
  arrive(j, to) {
    const s = this.P.stations[j], k = s.kiosk, P = G.player, pc = P.char;
    let x, z, y, yaw;
    if (to === 0) { x = k.door.x; z = k.door.z; y = G.map.groundY(x, z); yaw = k.out; }
    else {
      const c = this.P.at(s.s + k.ku - Math.sign(k.ku) * 2.4, to * 4.2); // a couple of steps out of the lift
      x = c.x; z = c.z; y = PLAT_Y + 0.02;
      yaw = Math.atan2(c.dz * to, -c.dx * to); // facing the tracks
    }
    pc.x = x; pc.z = z; pc.y = y; pc.vx = pc.vz = pc.vy = 0; pc.yaw = yaw; pc.floorRef = null;
    P.camYaw = yaw; P.camPitch = 0.25;
    // your crew rides the lift with you: they step out just behind you
    if (G.crew) G.crew.list().forEach((c, i) => {
      if (c.dead || c.rideIn) return;
      const bx = x - Math.sin(yaw) * (1.6 + i * 0.4) + Math.cos(yaw) * (i % 2 ? 0.8 : -0.8), bz = z - Math.cos(yaw) * (1.6 + i * 0.4) - Math.sin(yaw) * (i % 2 ? 0.8 : -0.8);
      c.x = bx; c.z = bz; c.y = y; c.vx = c.vz = 0; if ('vy' in c) c.vy = 0; c.yaw = yaw; c.floorRef = null;
    });
    bus.emit('metroLift', j, to);
  }
  // E prompts (places.js asks every frame): lifts, boarding, getting off
  prompt() {
    const P = G.player, pc = P.char, pl = G.places, st = this.P.stations;
    if (this.riding) {
      const e = this.doorsOpen(this.riding.t);
      if (e) pl.prompt = { text: `Get off at ${stationName(st[e.j].name)}`, fn: () => this.alight() }; // beats anything you pass on the way
      return;
    }
    if (P.state !== 'alive' || pc.vehicle || P.activity || (G.elevator && G.elevator.active)) return;
    for (let j = 0; j < st.length; j++) {
      const s = st[j], k = s.kiosk;
      if (!k) continue;
      const c = s.c || (s.c = this.P.at(s.s));
      const ux = pc.x - c.x, uz = pc.z - c.z;
      if (Math.abs(ux) > 70 || Math.abs(uz) > 70) continue;
      if (pc.y < 3 && Math.hypot(pc.x - k.door.x, pc.z - k.door.z) < 2.2) { pl.setPrompt(`Take the lift up to ${stationName(s.name)} station`, () => this.lift(j, 0)); return; }
      if (Math.abs(pc.y - PLAT_Y) > 1.2) continue;
      const u = ux * c.dx + uz * c.dz, off = -ux * c.dz + uz * c.dx;
      if (Math.abs(u) > L / 2 + 0.5 || Math.abs(off) < 2.2 || Math.abs(off) > 6.4) continue;
      const d = off > 0 ? 1 : -1;
      this.where = { j, d, f: G.frame };
      if (Math.abs(u - k.ku) < 1.6 && Math.abs(off) > 4.4) { pl.setPrompt('Take the lift', () => this.lift(j, d)); return; }
      const t = this.trains.find((q) => q.stop === j && q.d === d && this.doorsOpen(q));
      if (t) pl.setPrompt(`Board the train to ${stationName(this.endName(d))}`, () => this.board(t));
      return;
    }
  }
  // a little line above the prompt: next train / where this one is going
  hudTick() {
    if (typeof document === 'undefined') return;
    let txt = '';
    const R = this.riding, st = this.P.stations;
    if (R && R.t) {
      const t = R.t;
      const e = t.stop >= 0 && this.tt.ev[t.stop + ':' + t.d];
      if (e) txt = `🚇 <b>${stationName(st[t.stop].name)}</b> · ${t.ct < e.t0 + 1.2 ? 'doors opening' : t.ct <= e.t1 - 1.2 ? 'doors open' : 'doors closing'} · to ${stationName(this.endName(t.d))}`;
      else txt = `🚇 To <b>${stationName(this.endName(t.d))}</b> · next stop ${stationName(st[this.nextStation(t)].name)}`;
    } else if (this.where && this.where.f >= (G.frame || 0) - 2) {
      const { j, d } = this.where, n = this.nextIn(j, d);
      txt = n === Infinity ? `🚇 No trains from this side · use the lift for the other platform`
        : `🚇 Trains to <b>${stationName(this.endName(d))}</b> · ${n === 0 ? 'boarding now' : 'next in ' + fmtWait(n)}`;
    }
    if (txt === this._txt) return;
    this._txt = txt;
    if (!this.hud) { const h = document.getElementById('hud'); if (!h) return; this.hud = document.createElement('div'); this.hud.id = 'metroHud'; h.appendChild(this.hud); }
    this.hud.innerHTML = txt;
    this.hud.style.display = txt ? '' : 'none';
  }
}
