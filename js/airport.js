// Miami International Airport. Landside: roads, parking, a hotel and cargo sheds. The Central Terminal is
// walk-in (check-in hall, departure boards, security, gate lounges). Behind the fence: two runways, a taxiway,
// aprons with airliners at the gates, a control tower and five hangars you can buy on Zamazama Estates.
// Getting onto the airfield without a hangar is trespassing; hangar owners get the gates opened for them.
import * as THREE from './three.js';
import { G, bus, smooth } from './game.js';
import { F, GeoBuilder } from './models.js';
import { AIRPORT, WHANGAR } from './map.js';
import { MAT } from './render.js';
import { text, textPx, buildArch, buildPlaza } from './archi.js';

const A = AIRPORT, T = A.terminal, FZ = A.fenceZ;
const GRASS = 0x6f9a4e, APRON = 0xaaa79f, TWY = 0x43464b, RWY = 0x35383d, YEL = 0xf2c230, WHITE = 0xf0f0ea;
const Y_GRASS = 0.02, Y_APRON = 0.05, Y_TWY = 0.08, Y_RWY = 0.11, Y_MARK = 0.14;
const TH = 14;                // terminal wall height
const GATE_X = [-830, -770, -710, -650, -590];
const AIRLINES = ['SUNJET', 'VICE AIR', 'GATOR EXP', 'PALMAIR', 'FLAMINGO', 'TROPICANA', 'CORAL AIR', 'BAYWAY'];
const FLIGHTS = [
  ['SJ 305', 'NEW YORK', '14:20', 'ON TIME'], ['VA 707', 'HAVANA', '14:45', 'BOARDING'], ['GX 101', 'ORLANDO', '15:05', 'DELAYED'],
  ['PA 220', 'LOS ANGELES', '15:30', 'ON TIME'], ['FL 88', 'BOGOTA', '15:55', 'ON TIME'], ['TR 12', 'NASSAU', '16:10', 'GATE D4'],
  ['SJ 990', 'MADRID', '16:40', 'ON TIME'], ['CA 31', 'CANCUN', '17:00', 'CANCELLED'],
];

// horizontal quads (facing up / down)
const uq = (b, x0, z0, x1, z1, y, col, flag = 255) => b.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], col, flag);
const dq = (b, x0, z0, x1, z1, y, col, flag = 255) => b.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], col, flag);
// vertical quad in the x-y plane facing +z (sgn = -1: facing -z)
function zq(b, x0, y0, x1, y1, z, col, flag = 255, sgn = 1) {
  if (sgn > 0) b.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], col, flag);
  else b.quad([x1, y0, z], [x0, y0, z], [x0, y1, z], [x1, y1, z], col, flag);
}
// ground quad split into chunk tiles
function ground(city, x0, z0, x1, z1, y, col) { city.groundRect(x0, z0, x1, z1, y, col); }
// text lying flat on the ground; up = reading direction
function flatText(b, str, x, z, px, yaw, col) {
  b.push(new THREE.Matrix4().makeTranslation(x, Y_MARK + 0.005, z).multiply(new THREE.Matrix4().makeRotationY(yaw)).multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2)));
  text(b, str, 0, 0, 0, px, col, 255);
  b.pop();
}

// =================================================================== static geometry
export function buildAirport(city) {
  const refs = city.airportRefs = { gates: [], doors: [], lights: [] };
  surfaces(city);
  fences(city, refs);
  terminal(city, refs);
  for (const h of A.hangars) hangar(city, h, refs);
  hangar(city, WHANGAR, refs);
  tower(city, -362, -1100);
  extras(city);
  landside(city);
}

function surfaces(city) {
  const L = A.land;
  ground(city, L.x0, L.z0, L.x1, FZ, Y_GRASS, GRASS);
  ground(city, A.apron.x0, A.taxiway.z1, A.apron.x1, FZ, Y_APRON, APRON);
  const tw = A.taxiway;
  ground(city, tw.x0, tw.z0, tw.x1, tw.z1, Y_TWY, TWY);
  const r1 = A.runways[A.runways.length - 1];
  for (const x of A.links) ground(city, x - 11, r1.z - r1.w / 2 - 6, x + 11, tw.z1, Y_TWY, TWY);
  for (const r of A.runways) {
    ground(city, r.x0 - 6, r.z - r.w / 2 - 5, r.x1 + 6, r.z + r.w / 2 + 5, Y_TWY - 0.01, 0x6b6e70); // shoulders
    ground(city, r.x0, r.z - r.w / 2, r.x1, r.z + r.w / 2, Y_RWY, RWY);
    runwayMarks(city, r);
  }
  // taxiway centre line + hold-short bars where the links meet each runway
  for (let x = tw.x0; x < tw.x1; x += 150) uq(city.B(x + 75, tw.z0), x, (tw.z0 + tw.z1) / 2 - 0.2, Math.min(tw.x1, x + 150), (tw.z0 + tw.z1) / 2 + 0.2, Y_MARK, YEL);
  for (const x of A.links) {
    const b = city.B(x, -1400);
    uq(b, x - 0.2, r1.z - r1.w / 2, x + 0.2, tw.z0, Y_MARK, YEL);
    for (const r of A.runways) for (const zz of [r.z + r.w / 2 + 8, r.z - r.w / 2 - 8]) {
      if (zz < r1.z - r1.w / 2) continue;
      uq(b, x - 10, zz - 0.25, x + 10, zz + 0.25, Y_MARK, YEL); uq(b, x - 10, zz + 0.6, x + 10, zz + 1.1, Y_MARK, YEL);
    }
  }
  // apron: lead-in lines to every gate and the GA ramp
  for (const gx of GATE_X) { const b = city.B(gx, -1100); uq(b, gx - 0.2, -1180, gx + 0.2, -1066, Y_MARK, YEL); uq(b, gx - 3, -1072.5, gx + 3, -1072, Y_MARK, 0xd94b4b); }
  for (const h of A.hangars) { const b = city.B(h.x, h.z); uq(b, h.x - 0.2, A.taxiway.z1, h.x + 0.2, h.z - h.d / 2, Y_MARK, YEL); }
  // edge lights (detail mesh): runways white with green/red ends, taxiway blue
  for (const r of A.runways) {
    for (let x = r.x0; x <= r.x1; x += 60) for (const s of [-1, 1]) { const d = city.D(x, r.z); d.box(x, Y_RWY, r.z + s * (r.w / 2 + 1.5), 0.3, 0.35, 0.3, 0xfff6d8, F.EMIT, { bottom: false }); }
    for (let z = r.z - r.w / 2; z <= r.z + r.w / 2; z += 3) {
      city.D(r.x0, z).box(r.x0 - 2, Y_RWY, z, 0.3, 0.3, 0.3, 0x30ff60, F.EMIT, { bottom: false });
      city.D(r.x1, z).box(r.x1 + 2, Y_RWY, z, 0.3, 0.3, 0.3, 0xff3030, F.EMIT, { bottom: false });
    }
    // approach light bars beyond each end
    for (const [ex, dir] of [[r.x0, -1], [r.x1, 1]]) for (let k = 1; k <= 6; k++) { const x = ex + dir * (k * 25 + 10); if (x < A.land.x0 + 8 || x > A.land.x1 - 8) continue; const d = city.D(x, r.z); d.box(x, 0, r.z, 0.25, 1.2, 0.25, 0x555555, 255, { top: false, bottom: false }); d.box(x, 1.2, r.z, 0.4, 0.25, 9, 0xfff6d8, F.EMIT); }
  }
  for (let x = tw.x0; x <= tw.x1; x += 40) for (const z of [tw.z0 - 1, tw.z1 + 1]) city.D(x, z).box(x, Y_TWY, z, 0.25, 0.3, 0.25, 0x3a6bff, F.EMIT, { bottom: false });
}

function runwayMarks(city, r) {
  const yaws = [-Math.PI / 2, Math.PI / 2];
  const [n0, n1] = r.name.split('/');
  for (let x = r.x0 + 120; x < r.x1 - 120; x += 55) uq(city.B(x, r.z), x, r.z - 0.45, x + 30, r.z + 0.45, Y_MARK, WHITE);
  for (const s of [-1, 1]) for (let x = r.x0; x < r.x1; x += 200) uq(city.B(x + 100, r.z), x, r.z + s * (r.w / 2 - 1.5) - 0.45, Math.min(r.x1, x + 200), r.z + s * (r.w / 2 - 1.5) + 0.45, Y_MARK, WHITE);
  for (const [ex, dir, num, yaw] of [[r.x0, 1, n0, yaws[0]], [r.x1, -1, n1, yaws[1]]]) {
    const b = city.B(ex + dir * 40, r.z);
    // threshold piano keys
    for (let k = 0; k < 8; k++) {
      const off = (k < 4 ? -1 : 1) * (3 + (k % 4) * 4.5);
      const xa = ex + dir * 6, xb = ex + dir * 36;
      uq(b, Math.min(xa, xb), r.z + off - 1.0, Math.max(xa, xb), r.z + off + 1.0, Y_MARK, WHITE);
    }
    // runway number, readable on approach
    const px = 2.3;
    flatText(b, num, ex + dir * (48 + px * 5 / 2) - dir * px * 2.5, r.z, px, yaw, WHITE);
    // touchdown zone bars
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { const x = ex + dir * (150 + k * 150); uq(city.B(x, r.z), Math.min(x, x + dir * 22), r.z + s * 7 - 1.5, Math.max(x, x + dir * 22), r.z + s * 7 + 1.5, Y_MARK, WHITE); }
  }
}

// chain-link fence with posts and barbed wire; colliders keep cars and people out
function fenceLine(city, x0, z0, x1, z1) {
  const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(len / 25));
  const H = 3.2;
  for (let i = 0; i < n; i++) {
    const ax = x0 + (x1 - x0) * i / n, az = z0 + (z1 - z0) * i / n, bx = x0 + (x1 - x0) * (i + 1) / n, bz = z0 + (z1 - z0) * (i + 1) / n;
    const b = city.B((ax + bx) / 2, (az + bz) / 2), d = city.D((ax + bx) / 2, (az + bz) / 2);
    b.quad([ax, 0, az], [bx, 0, bz], [bx, H, bz], [ax, H, az], 0x9aa0a6, F.GLASS);
    b.quad([bx, 0, bz], [ax, 0, az], [ax, H, az], [bx, H, bz], 0x9aa0a6, F.GLASS);
    const segL = Math.hypot(bx - ax, bz - az);
    for (let k = 0; k <= Math.floor(segL / 5); k++) { const t = k * 5 / segL; d.box(ax + (bx - ax) * t, 0, az + (bz - az) * t, 0.12, H + 0.5, 0.12, 0x6d7278, F.METAL, { bottom: false }); }
    // barbed wire: two strands leaning out
    d.quad([ax, H + 0.25, az], [bx, H + 0.25, bz], [bx, H + 0.3, bz], [ax, H + 0.3, az], 0x3a3a3a);
    d.quad([bx, H + 0.25, bz], [ax, H + 0.25, az], [ax, H + 0.3, az], [bx, H + 0.3, bz], 0x3a3a3a);
  }
  city.collider(Math.min(x0, x1) - 0.2, Math.min(z0, z1) - 0.2, Math.max(x0, x1) + 0.2, Math.max(z0, z1) + 0.2, H + 0.4, 'wall');
}
function fences(city, refs) {
  const L = A.land, GW = 7;
  const xs = [L.x0];
  for (const g of A.gates) xs.push(g.x - GW, g.x + GW);
  xs.push(L.x1);
  xs.sort((a, b) => a - b);
  for (let i = 0; i < xs.length; i += 2) {
    const a = xs[i], b = xs[i + 1];
    // the terminal itself is part of the perimeter
    if (a < T.x0 && b > T.x1) { fenceLine(city, a, FZ, T.x0, FZ); fenceLine(city, T.x1, FZ, b, FZ); }
    else fenceLine(city, a, FZ, b, FZ);
  }
  fenceLine(city, T.x0, FZ, T.x0, T.z0); fenceLine(city, T.x1, FZ, T.x1, T.z0);
  fenceLine(city, L.x1, FZ, L.x1, L.z0); fenceLine(city, L.x0, L.z0, L.x0, FZ); fenceLine(city, L.x0, L.z0, L.x1, L.z0);
  // gates: posts, a guard booth and the warning sign (the barrier arm itself moves: see Airport)
  for (const g of A.gates) {
    const b = city.B(g.x, g.z), d = city.D(g.x, g.z);
    for (const s of [-1, 1]) b.box(g.x + s * (GW + 0.3), 0, g.z, 0.7, 3.8, 0.7, 0xd8d2c4);
    b.box(g.x + GW + 3.2, 0, g.z + 3.5, 3.2, 3.0, 3.2, 0xe8e4dc, F.WIN);
    b.box(g.x + GW + 3.2, 3.0, g.z + 3.5, 3.8, 0.3, 3.8, 0x1d3f8a);
    d.box(g.x + GW + 3.2, 3.3, g.z + 3.5, 0.4, 0.4, 0.4, 0xffa020, F.EMIT);
    city.collider(g.x + GW + 1.6, g.z + 1.9, g.x + GW + 4.8, g.z + 5.1, 3.3, 'building');
    // sign
    d.box(g.x - GW - 3, 0, g.z + 1.2, 0.12, 1.6, 0.12, 0x555555);
    zq(d, g.x - GW - 5.4, 1.6, g.x - GW - 0.6, 3.2, g.z + 1.26, 0xd62828);
    text(d, 'AUTHORIZED', g.x - GW - 3, 2.55, g.z + 1.27, 0.09, 0xffffff, 255);
    text(d, 'HANGAR OWNERS ONLY', g.x - GW - 3, 1.95, g.z + 1.27, 0.06, 0xffffff, 255);
    refs.gates.push({ g, col: null });
  }
}

// ------------------------------------------------------------------ the Central Terminal
function terminal(city, refs) {
  const { x0, x1, z0, z1 } = T, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const b = city.B(cx, cz), d = city.D(cx, cz), gl = city.extra ? city.Gl(cx, cz) : null;
  const STONE = 0xd8d2c4, MET = 0xc8ccd2, FLOOR = 0xe8e2d6;
  // floor (terrazzo with a darker walkway down the middle)
  uq(b, x0, z0, x1, z1, 0.04, FLOOR);
  uq(d, x0 + 2, z0 + 10, x1 - 2, z0 + 14, 0.045, 0x8a8f96);
  // side walls
  for (const x of [x0, x1]) b.boxMM(x - 0.3, 0, z0, x + 0.3, TH, z1, STONE);
  city.collider(x0 - 0.3, z0, x0 + 0.3, z1, TH, 'building'); city.collider(x1 - 0.3, z0, x1 + 0.3, z1, TH, 'building');
  // glass walls: landside (with 5 entrances) and airside (the view of the apron)
  const doors = GATE_X.map((x) => [x - 2.6, x + 2.6]);
  for (const [z, sgn, open] of [[z1, 1, true], [z0, -1, false]]) {
    for (let x = x0 + 3; x < x1 - 1; x += 3) {
      const inDoor = open && doors.some(([a, c]) => x > a - 0.2 && x < c + 0.2);
      b.boxMM(x - 0.12, inDoor ? 3.4 : 0, z - 0.25, x + 0.12, TH - 2, z + 0.25, MET, F.METAL);
    }
    for (const y of [3.4, 7.2]) b.boxMM(x0, y - 0.1, z - 0.2, x1, y + 0.1, z + 0.2, MET, F.METAL);
    b.boxMM(x0, TH - 2, z - 0.3, x1, TH, z + 0.3, 0xe8e8ea, 255, { bottom: true });
    // panes (see-through on Ultra)
    const runs = [];
    let a = x0;
    if (open) for (const [p, q] of doors) { runs.push([a, p, 0]); runs.push([p, q, 3.4]); a = q; }
    runs.push([a, x1, 0]);
    for (const [xa, xb, ya] of runs) {
      if (gl) zq(gl, xa, ya, xb, TH - 2, z, 0xbfe6ff, 255, sgn);
      else { zq(b, xa, ya, xb, TH - 2, z + sgn * 0.02, 0x5f8fa8, F.CURTAIN, sgn); zq(b, xa, ya, xb, TH - 2, z - sgn * 0.02, 0x3a5468, F.GLASS, -sgn); }
    }
    // colliders, leaving the doors open on the landside
    let cxs = x0;
    if (open) for (const [p, q] of doors) { city.collider(cxs, z - 0.3, p, z + 0.3, TH, 'building'); cxs = q; }
    city.collider(cxs, z - 0.3, x1, z + 0.3, TH, 'building');
    if (open) for (const [p, q] of doors) city.collider(p, z - 0.3, q, z + 0.3, TH, 'building', 3.4);
  }
  // big name over the entrances
  const nm = 'MIAMI INTERNATIONAL AIRPORT', px = 0.34;
  text(b, nm, cx, TH - 1.7 + (1.4 - px * 5) / 2, z1 + 0.32, px, 0xffffff, F.EMIT);
  // wave roof: outer skin + ceiling underneath, with light strips
  const N = 10, rz0 = z0 - 2, rz1 = z1 + 3;
  const hy = (t) => TH + Math.sin(t * Math.PI) * 3.2;
  for (let i = 0; i < N; i++) {
    const ta = i / N, tb = (i + 1) / N, za = rz0 + (rz1 - rz0) * ta, zb = rz0 + (rz1 - rz0) * tb;
    const ya = hy(ta), yb = hy(tb);
    b.quad([x0 - 1.5, ya, za], [x0 - 1.5, yb, zb], [x1 + 1.5, yb, zb], [x1 + 1.5, ya, za], 0xf4f4f0);
    b.quad([x0 - 1.5, ya - 0.4, za], [x1 + 1.5, ya - 0.4, za], [x1 + 1.5, yb - 0.4, zb], [x0 - 1.5, yb - 0.4, zb], 0xdcdad4);
    if (i > 0 && i < N - 1 && i % 2 === 0) d.boxMM(x0 + 2, ya - 0.55, za - 0.3, x1 - 2, ya - 0.4, za + 0.3, 0xfff6e0, F.EMIT, { top: false });
  }
  for (const x of [x0 - 1.5, x1 + 1.5]) for (let i = 0; i < N; i++) {
    const ta = i / N, tb = (i + 1) / N, za = rz0 + (rz1 - rz0) * ta, zb = rz0 + (rz1 - rz0) * tb;
    const s = x < cx ? -1 : 1;
    const ia = Math.max(TH, hy(ta) - 0.4), ib = Math.max(TH, hy(tb) - 0.4);
    if (s < 0) { b.quad([x, TH, za], [x, TH, zb], [x, hy(tb), zb], [x, hy(ta), za], 0xf4f4f0); b.quad([x + 0.3, TH, zb], [x + 0.3, TH, za], [x + 0.3, ia, za], [x + 0.3, ib, zb], 0xdcdad4); }
    else { b.quad([x, TH, zb], [x, TH, za], [x, hy(ta), za], [x, hy(tb), zb], 0xf4f4f0); b.quad([x - 0.3, TH, za], [x - 0.3, TH, zb], [x - 0.3, ib, zb], [x - 0.3, ia, za], 0xdcdad4); }
  }
  city.collider(x0 - 1.5, rz0, x1 + 1.5, rz1, TH + 3.2, 'building', TH - 0.5);
  // curbside canopy + columns
  b.boxMM(x0, 5.6, z1, x1, 5.9, z1 + 7.5, 0xe8e8ea, 255, { bottom: true });
  for (let x = x0 + 10; x < x1; x += 20) { b.box(x, 0, z1 + 7, 0.6, 5.6, 0.6, MET, F.METAL); city.collider(x - 0.3, z1 + 6.7, x + 0.3, z1 + 7.3, 5.6, 'pole'); }
  for (let x = x0 + 5; x < x1; x += 10) d.box(x, 5.5, z1 + 3.5, 3, 0.1, 0.5, 0xfff6e0, F.EMIT, { top: false });

  // ---- check-in hall (landside half)
  const islands = [-830, -790, -750, -670, -630, -590];
  islands.forEach((ix, n) => {
    const za = z1 - 24, zb = z1 - 8;
    b.boxMM(ix - 0.25, 0, za, ix + 0.25, 2.8, zb, 0x2a5a8a);                 // back wall
    for (const s of [-1, 1]) {
      for (let z = za + 1; z < zb - 1; z += 2.6) {
        d.boxMM(ix + s * 0.3, 0, z, ix + s * 1.2, 1.05, z + 2.0, 0x8a7a6a, 255, { bottom: false });         // desk
        d.boxMM(ix + s * 1.2, 0, z + 0.2, ix + s * 2.0, 0.45, z + 1.6, 0x333333, 255, { bottom: false });  // bag belt
        if (city.extra) d.box(ix + s * 0.8, 1.05, z + 1.0, 0.45, 0.4, 0.06, 0x111111, F.EMIT);           // screen
      }
      // airline board
      const name = AIRLINES[(n * 2 + (s > 0 ? 1 : 0)) % AIRLINES.length];
      const col = [0x1d6fd8, 0xff7b1a, 0x2bb24c, 0xd62828, 0x6b2d8a, 0x2a9d8f][(n + (s > 0 ? 3 : 0)) % 6];
      d.push(new THREE.Matrix4().makeTranslation(ix + s * 0.26, 0, (za + zb) / 2).multiply(new THREE.Matrix4().makeRotationY(s * Math.PI / 2)));
      d.box(0, 2.9, 0, zb - za - 1, 1.2, 0.08, col, F.EMIT);
      text(d, name, 0, 3.05, 0.05, textPx(name, zb - za - 3, 0.9), 0xffffff, F.EMIT);
      d.pop();
    }
    city.collider(ix - 2.0, za, ix + 2.0, zb, 1.1, 'wall');
    // queue lines (Ultra)
    if (city.extra) for (let k = 0; k < 4; k++) { const qz = zb + 1.2 + k * 1.2; for (const s of [-1, 1]) d.box(ix + s * 1.6, 0, qz, 0.06, 0.95, 0.06, 0xc8ccd2, F.METAL, { bottom: false }); d.boxMM(ix - 1.6, 0.85, qz - 0.02, ix + 1.6, 0.9, qz + 0.02, 0x1d3f8a); }
  });
  // departure boards over the hall
  for (const bx of [-760, -660]) {
    const by = 5.6, bz = z1 - 26, w = 13, h = FLIGHTS.length * 0.62 + 1.2;
    b.boxMM(bx - w / 2, by, bz - 0.2, bx + w / 2, by + h, bz + 0.2, 0x111316);
    for (const s of [-1, 1]) d.box(bx + s * (w / 2 - 1), by + h, bz, 0.08, TH + 2 - by - h, 0.08, 0x555555);
    if (!city.low) {
      text(d, 'DEPARTURES', bx - w / 2 + 2.6, by + h - 0.75, bz + 0.22, 0.1, 0xffffff, F.EMIT);
      FLIGHTS.forEach(([fl, dest, tm, st], i) => {
        const y = by + h - 1.45 - i * 0.62;
        const c = st === 'DELAYED' || st === 'CANCELLED' ? 0xff5040 : st === 'BOARDING' ? 0x40ff70 : 0xffc040;
        text(d, fl, bx - w / 2 + 1.0, y, bz + 0.22, 0.08, 0xffc040, F.EMIT);
        text(d, dest, bx - w / 2 + 4.2, y, bz + 0.22, 0.08, 0xffc040, F.EMIT);
        text(d, tm, bx + 1.6, y, bz + 0.22, 0.08, 0xffc040, F.EMIT);
        text(d, st, bx + 4.6, y, bz + 0.22, 0.08, c, F.EMIT);
      });
    }
  }
  // ---- security: lanes with scanners, metal detectors and a glass screen across the hall
  const sz = z0 + 26;
  b.boxMM(x0, 0, sz - 0.1, -800, 3, sz + 0.1, 0x9fc4d8, F.GLASS); b.boxMM(-620, 0, sz - 0.1, x1, 3, sz + 0.1, 0x9fc4d8, F.GLASS);
  city.collider(x0, sz - 0.15, -800, sz + 0.15, 3, 'wall'); city.collider(-620, sz - 0.15, x1, sz + 0.15, 3, 'wall');
  for (let x = -796; x < -622; x += 6) {
    b.boxMM(x, 0, sz - 3, x + 1.0, 0.9, sz + 3, 0x2a2d33);                             // conveyor
    b.boxMM(x - 0.1, 0.9, sz - 1.2, x + 1.1, 2.4, sz + 0.6, 0xb8bcc2, F.METAL);          // x-ray tunnel
    d.boxMM(x + 0.05, 0.92, sz - 3, x + 0.95, 0.95, sz - 1.2, 0x111111);
    city.collider(x - 0.1, sz - 3, x + 1.1, sz + 3, 2.4, 'wall');
    // walk-through detector + a screen wall to the next lane
    const wx = x + 3.0;
    for (const s of [-1, 1]) d.box(wx + s * 0.55, 0, sz, 0.15, 2.2, 0.5, 0xd8d8d8);
    d.box(wx, 2.2, sz, 1.25, 0.2, 0.5, 0xd8d8d8);
    b.boxMM(x + 4.2, 0, sz - 0.1, x + 6, 2.4, sz + 0.1, 0x9fc4d8, F.GLASS);
    city.collider(x + 4.2, sz - 0.15, x + 6, sz + 0.15, 2.4, 'wall');
    if (city.extra) d.box(x + 0.5, 0.95, sz + 2, 0.5, 0.12, 0.6, 0x6a6a6a);
  }
  // ---- airside: gate lounges along the windows, shops down the middle
  GATE_X.forEach((gx, i) => {
    const name = 'D' + (i + 1);
    d.boxMM(gx + 6, 0, z0 + 3, gx + 9, 1.1, z0 + 4, 0x2a5a8a, 255, { bottom: false });           // gate desk
    city.collider(gx + 6, z0 + 3, gx + 9, z0 + 4, 1.1, 'wall');
    d.boxMM(gx + 5.5, 4.0, z0 + 3.3, gx + 9.5, 5.4, z0 + 3.5, 0x111316);
    text(d, name, gx + 6.3, 4.25, z0 + 3.51, 0.18, 0xffc040, F.EMIT);
    text(d, FLIGHTS[i][1].slice(0, 8), gx + 8.4, 4.4, z0 + 3.51, 0.07, 0xffffff, F.EMIT);
    for (let row = 0; row < 3; row++) {
      const rz = z0 + 6.5 + row * 2.4;
      for (const s of [-1, 1]) {
        const xa = gx + s * 2, xb = gx + s * 12;
        const lo = Math.min(xa, xb), hi = Math.max(xa, xb);
        d.boxMM(lo, 0, rz, hi, 0.45, rz + 0.55, 0x1d3f8a, 255, { bottom: false });
        d.boxMM(lo, 0.45, rz + 0.45, hi, 0.95, rz + 0.6, 0x1d3f8a, 255, { bottom: false });
        city.collider(lo, rz, hi, rz + 0.6, 0.9, 'wall');
      }
    }
    // jet bridge out to the airliner's door
    const dx = gx + 2.3, dz = -1081, sx = gx + 5;
    const len = Math.hypot(dx - sx, dz - z0), yaw = Math.atan2(dx - sx, dz - z0);
    const bb = city.B(sx, z0 - 8);
    bb.push(new THREE.Matrix4().makeTranslation((sx + dx) / 2, 0, (z0 + dz) / 2).multiply(new THREE.Matrix4().makeRotationY(yaw)));
    bb.box(0, 2.55, 0, 2.8, 2.7, len, 0xd8dce2, F.METAL, { bottom: true });
    bb.box(1.42, 3.4, 0, 0.02, 0.6, len - 1, 0x2b3d4f, F.EMIT);
    bb.box(-1.42, 3.4, 0, 0.02, 0.6, len - 1, 0x2b3d4f, F.EMIT);
    bb.box(0, 0, len / 2 - 3, 0.5, 2.55, 0.5, 0x8a8f96, F.METAL); bb.box(0, 0, len / 2 - 3, 2.2, 0.5, 1.2, 0x333333);
    bb.pop();
    city.collider(Math.min(sx, dx) - 1.5, Math.min(z0, dz), Math.max(sx, dx) + 1.5, Math.max(z0, dz), 5.3, 'building', 2.5);
  });
  const shops = [['DUTY FREE', 0x8a4ad9], ['CAFE CUBANO', 0x6b4a2e], ['NEWS', 0x1d6fd8], ['SUNGLASSES', 0xff7b1a], ['SOUVENIRS', 0x2bb24c], ['BURGERS', 0xd62828]];
  shops.forEach(([nm, col], i) => {
    const kx = -840 + i * 50 + 25, kz = z0 + 18;
    b.boxMM(kx - 4, 0, kz - 2.5, kx + 4, 3.2, kz + 2.5, 0xf2f0ea, 255, { bottom: false });
    zq(b, kx - 4, 2.4, kx + 4, 3.2, kz + 2.52, col); zq(b, kx - 4, 2.4, kx + 4, 3.2, kz - 2.52, col, 255, -1);
    text(d, nm, kx, 2.55, kz + 2.54, textPx(nm, 7, 0.5), 0xffffff, F.EMIT);
    zq(b, kx - 3.4, 0.3, kx + 3.4, 2.2, kz + 2.52, 0x2b3d4f, F.GLASS);
    d.boxMM(kx - 4.6, 0, kz + 2.5, kx + 4.6, 1.0, kz + 3.2, 0xffffff, 255, { bottom: false });
    city.collider(kx - 4.6, kz - 2.5, kx + 4.6, kz + 3.2, 3.2, 'wall');
    // palms in planters between shops
    const px = kx + 25;
    if (i < shops.length - 1) { d.box(px, 0, kz, 1.6, 0.7, 1.6, 0xd8d2c4, 255, { bottom: false }); d.cyl(px, 0.7, kz, 0.15, 3.2, 5, 0x7a5a3a); d.cyl(px, 3.6, kz, 1.4, 1.2, 6, 0x3f8f3a, 255, 'y', 0.2); city.collider(px - 0.8, kz - 0.8, px + 0.8, kz + 0.8, 0.7, 'pole'); }
  });
  // lights for the indoor-lighting zone
  const lights = [];
  for (const x of [-820, -760, -700, -640, -580]) lights.push(x, 10, z1 - 15, x, 10, z0 + 12);
  city.airportIndoor = { x0, x1, z0, z1, lights, h: TH };
  refs.lights = lights;
}

// ------------------------------------------------------------------ hangars (barrel roof, door to the taxiway side)
function hangar(city, h, refs) {
  const x0 = h.x - h.w / 2, x1 = h.x + h.w / 2, z0 = h.z - h.d / 2, z1 = h.z + h.d / 2;
  const b = city.B(h.x, h.z), d = city.D(h.x, h.z);
  const WH = 7 + h.w * 0.06, RH = h.w * 0.22, col = 0xb8bfc6, inner = 0xd8dce0;
  uq(b, x0, z0, x1, z1, Y_APRON + 0.03, 0x9a9a95);
  // walls (inside + outside faces)
  b.boxMM(x0, 0, z0, x0 + 0.4, WH, z1, col); b.boxMM(x1 - 0.4, 0, z0, x1, WH, z1, col); b.boxMM(x0, 0, z1 - 0.4, x1, WH, z1, col);
  const dw = h.w - 3; // door opening
  b.boxMM(x0, WH - 1.2, z0, x1, WH, z0 + 0.4, col);
  for (const [a, c] of [[x0, h.x - dw / 2], [h.x + dw / 2, x1]]) if (c - a > 0.1) b.boxMM(a, 0, z0, c, WH, z0 + 0.4, col);
  city.collider(x0, z0, x0 + 0.4, z1, WH, 'building'); city.collider(x1 - 0.4, z0, x1, z1, WH, 'building'); city.collider(x0, z1 - 0.4, x1, z1, WH, 'building');
  // barrel roof: corrugated look via alternating shades, ceiling underneath
  const N = 12, yA = (t) => WH + Math.sin(t * Math.PI) * RH;
  for (let i = 0; i < N; i++) {
    const ta = i / N, tb = (i + 1) / N, xa = x0 + h.w * ta, xb = x0 + h.w * tb, ya = yA(ta), yb = yA(tb);
    b.quad([xa, ya, z1 + 0.6], [xb, yb, z1 + 0.6], [xb, yb, z0 - 0.6], [xa, ya, z0 - 0.6], i % 2 ? 0xa9b0b8 : 0xb6bdc4, F.METAL);
    b.quad([xa, ya - 0.3, z0], [xb, yb - 0.3, z0], [xb, yb - 0.3, z1], [xa, ya - 0.3, z1], inner);
    // gable ends: front (over the door) and back
    for (const [z, s] of [[z0, -1], [z1, 1]]) {
      if (s > 0) b.quad([xa, WH, z], [xb, WH, z], [xb, yb, z], [xa, ya, z], col); else b.quad([xb, WH, z], [xa, WH, z], [xa, ya, z], [xb, yb, z], col);
      const ia = Math.max(WH, ya - 0.3), ib = Math.max(WH, yb - 0.3);
      if (s > 0) b.quad([xb, WH, z - 0.3], [xa, WH, z - 0.3], [xa, ia, z - 0.3], [xb, ib, z - 0.3], inner); else b.quad([xa, WH, z + 0.3], [xb, WH, z + 0.3], [xb, ib, z + 0.3], [xa, ia, z + 0.3], inner);
    }
  }
  city.collider(x0, z0 - 0.6, x1, z1 + 0.6, WH + RH, 'building', WH - 0.2);
  // name over the door, light strips, workshop corner
  const nm = h.name.split(' (')[0].toUpperCase();
  b.push(new THREE.Matrix4().makeTranslation(h.x, 0, z0 - 0.03).multiply(new THREE.Matrix4().makeRotationY(Math.PI)));
  text(b, nm, 0, WH + 0.4, 0, Math.min(0.32, textPx(nm, h.w * 0.5, 1.6)), 0x1d3f8a, 255);
  b.pop();
  for (let x = x0 + 4; x < x1 - 3; x += 6) d.boxMM(x - 0.2, WH + RH * 0.6, z0 + 2, x + 0.2, WH + RH * 0.6 + 0.1, z1 - 2, 0xfff6e0, F.EMIT, { top: false });
  for (const s of [0, 1]) uq(d, x0 + 2, z0 + 2 + s * (h.d - 4.4), x1 - 2, z0 + 2.4 + s * (h.d - 4.4), Y_APRON + 0.06, YEL);
  d.boxMM(x0 + 1, 0, z1 - 1.6, x0 + 7, 0.95, z1 - 0.5, 0x6a6a6a, 255, { bottom: false });
  d.boxMM(x0 + 1, 0.95, z1 - 0.6, x0 + 7, 2.8, z1 - 0.45, 0x8a8f96);
  for (let k = 0; k < 2; k++) d.boxMM(x0 + 8 + k * 1.6, 0, z1 - 1.4, x0 + 9.3 + k * 1.6, 1.4, z1 - 0.5, 0xd62828, 255, { bottom: false });
  d.cyl(x1 - 3, 0, z1 - 2, 0.6, 0.8, 8, 0x1a1a1a, 96); d.cyl(x1 - 3, 0.8, z1 - 2, 0.6, 0.8, 8, 0x1a1a1a, 96);
  // office box in the back corner
  b.boxMM(x1 - 9, 0, z1 - 7, x1 - 0.4, 6.8, z1 - 0.4, 0xe8e4dc, F.WIN);
  city.collider(x1 - 9, z1 - 7, x1 - 0.4, z1 - 0.4, 6.8, 'building');
  city.collider(x0 + 1, z1 - 1.6, x0 + 12, z1 - 0.4, 1.4, 'wall');
  if (h.private) return; // Whright's: always open, no planning board
  planningBoard(city, h);
  // the door: a collider that switches off when you own the hangar (panels animated in Airport)
  const dc = city.collider(h.x - dw / 2, z0 - 0.3, h.x + dw / 2, z0 + 0.3, WH - 1.2, 'wall');
  refs.doors.push({ h, col: dc, dw, WH, z0 });
}

// Plane Races sign-up: a whiteboard on a stand against the left wall, with the course map drawn on it
export const boardPos = (h) => ({ x: h.x - h.w / 2 + 0.55, z: h.z + h.d / 2 - 10 });
function planningBoard(city, h) {
  const bp = boardPos(h), d = city.D(bp.x, bp.z);
  // local frame: +z points out of the wall (world +x), +x runs along the wall (world -z)
  d.push(new THREE.Matrix4().makeTranslation(bp.x, 0, bp.z).multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2)));
  for (const s of [-1, 1]) { d.box(s * 1.7, 0, 0.35, 0.1, 1.0, 0.1, 0x4a4f56, F.METAL); d.box(s * 1.7, 0, 0.35, 0.5, 0.06, 0.6, 0x4a4f56, F.METAL); }
  d.box(0, 0.95, 0.3, 3.9, 2.15, 0.1, 0x30353c, F.METAL);
  d.box(0, 1.0, 0.36, 3.7, 2.0, 0.02, 0xf4f4ef);
  // the map: bay, land, both runways
  d.box(-0.3, 1.22, 0.375, 2.7, 1.42, 0.01, 0x3d7bbf);
  d.box(-0.95, 1.22, 0.38, 1.4, 1.42, 0.01, 0x9cc77a);
  d.box(-0.95, 2.36, 0.39, 1.2, 0.06, 0.01, 0x4a4a4a); d.box(-0.9, 2.2, 0.39, 1.0, 0.06, 0.01, 0x4a4a4a);
  // the route in red marker, rings as yellow dots
  const pts = [[-1.45, 2.39], [-0.75, 2.4], [-0.4, 2.15], [-0.45, 1.7], [-0.1, 1.45], [0.45, 1.6], [0.75, 2.0], [0.4, 2.3], [-0.3, 2.5], [-1.2, 2.23]];
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i], L = Math.hypot(bx - ax, by - ay);
    d.push(new THREE.Matrix4().makeTranslation((ax + bx) / 2, (ay + by) / 2, 0.4).multiply(new THREE.Matrix4().makeRotationZ(Math.atan2(by - ay, bx - ax))));
    d.box(0, -0.018, 0, L, 0.036, 0.012, 0xd62828);
    d.pop();
    d.box(bx, by - 0.05, 0.405, 0.1, 0.1, 0.012, 0xffd23f, F.EMIT);
  }
  // polaroids + sticky notes, title
  d.box(1.35, 1.75, 0.38, 0.55, 0.45, 0.01, 0xffffff); d.box(1.35, 1.82, 0.39, 0.45, 0.32, 0.01, 0x6aa8d8);
  d.box(1.3, 1.15, 0.38, 0.45, 0.42, 0.01, 0xffe066); d.box(1.32, 2.35, 0.38, 0.4, 0.3, 0.01, 0xff9ec7);
  text(d, 'PLANE RACES', 0, 2.68, 0.4, textPx('PLANE RACES', 2.6, 0.26), 0xd62828, 255);
  d.pop();
  city.collider(bp.x - 0.1, bp.z - 2, bp.x + 0.45, bp.z + 2, 3, 'wall');
}

function tower(city, x, z) {
  const b = city.B(x, z), d = city.D(x, z);
  b.box(x, 0, z + 6, 16, 9, 10, 0xd8d2c4, F.WIN);
  b.cyl(x, 0, z, 3.4, 52, 12, 0xd8d2c4);
  const oct = (r) => { const p = []; for (let i = 0; i < 8; i++) { const a = -Math.PI * 2 * i / 8 + Math.PI / 8; p.push([x + Math.cos(a) * r, z + Math.sin(a) * r]); } return p; };
  const prism = (pts, y0, y1, c, flag) => { for (let i = 0; i < pts.length; i++) { const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length]; b.quad([ax, y0, az], [bx, y0, bz], [bx, y1, bz], [ax, y1, az], c, flag); b.tri([x, y1, z], [ax, y1, az], [bx, y1, bz], 0x8a8f96); b.tri([x, y0, z], [bx, y0, bz], [ax, y0, az], 0xc8c8c8); } };
  prism(oct(6.5), 51, 53, 0xd8d2c4, 255);
  prism(oct(7.6), 53, 58.5, 0x5f8fa8, F.CURTAIN);
  prism(oct(8.2), 58.5, 59.4, 0xe8e8ea, 255);
  d.box(x, 59.4, z, 0.2, 7, 0.2, 0xb0b0b0, F.METAL); d.box(x, 66.4, z, 0.5, 0.5, 0.5, 0xff2020, F.EMIT);
  d.cyl(x + 3, 59.4, z, 1.2, 1.4, 10, 0xffffff, 255, 'y', 1.2); // radar dome-ish
  city.collider(x - 3.6, z - 3.6, x + 3.6, z + 3.6, 60, 'building');
  city.collider(x - 8, z + 1, x + 8, z + 11, 9, 'building');
}

function extras(city) {
  // wind sock between the runways, fuel farm on the west apron, flood light masts along the apron
  const ws = [-1000, -1430];
  const d = city.D(ws[0], ws[1]), b = city.B(ws[0], ws[1]);
  b.box(ws[0], 0, ws[1], 0.25, 7, 0.25, 0xdddddd);
  d.cyl(ws[0], 6.6, ws[1] + 0.2, 0.55, 3.2, 8, 0xff7b1a, 255, 'z', 0.25);
  for (const [fx, fz] of [[-1715, -1100], [-1715, -1140]]) {
    const bb = city.B(fx, fz);
    bb.cyl(fx, 0, fz, 7, 9, 16, 0xe8e8e8); bb.cyl(fx, 9, fz, 7.2, 0.6, 16, 0xd0d0d0, 255, 'y', 6.5);
    city.collider(fx - 7, fz - 7, fx + 7, fz + 7, 9.6, 'building');
  }
  for (let x = -1680; x < -360; x += 90) {
    const z = FZ - 4, bb = city.B(x, z);
    bb.box(x, 0, z, 0.5, 22, 0.5, 0x8a8f96, F.METAL);
    city.D(x, z).box(x, 22, z - 0.3, 3.2, 1.0, 0.8, 0xfff6d8, F.EMIT);
    city.collider(x - 0.3, z - 0.3, x + 0.3, z + 0.3, 22, 'pole');
  }
  // GA ramp tie-down marks
  for (let x = -1300; x < -1140; x += 20) uq(city.B(x, -1155), x - 6, -1156, x + 6, -1155.6, Y_MARK, YEL);
}

// ------------------------------------------------------------------ landside: lawns, parking, cargo sheds, a hotel
function landside(city) {
  const P = (x0, z0, x1, z1, col = 0x7aa35a) => city.plate(x0, z0, x1, z1, col, true);
  P(-1740, -1060, -937, -893);
  P(-923, -1060, T.x0 - 0.5, -994);           // west of the terminal
  P(T.x1 + 0.5, -1060, -499, -994);           // east of the terminal
  P(-923, -999.5, -499, -994, 0xc9c1b2);      // curbside sidewalk
  P(-923, -976, -720, -893);                  // front lawns
  P(-700, -976, -499, -893);
  P(-481, -1060, -326, -893);
  // giant MIA letters + palms on the front lawn
  const b = city.B(-610, -935);
  text(b, 'MIA', -600, 0.15, -930, 1.6, 0xff7b1a, 255);
  for (let x = -900; x < -505; x += 22) { if (Math.abs(x + 710) < 16) continue; city.palmAt(x, -972, 8 + (Math.abs(x) % 3)); }
  for (let x = -915; x < -505; x += 28) { if (Math.abs(x + 710) < 16) continue; city.palmAt(x, -898, 7 + (Math.abs(x) % 4)); }
  // cargo + rental cars + airport hotel + parking (real buildings from archi.js)
  const lot = { S: true }, bk = [-1740, -1066, -937, -893];
  const add = (o) => buildArch(city, Object.assign({ seed: Math.abs(o.x0 * 0.0013) % 1, front: lot, bk, style: 'industrial', accent: 0x29f0ff }, o));
  add({ arch: 'warehouse', x0: -1720, x1: -1620, z0: -1058, z1: -1008, h: 12, col: 0xc2b8a3, saw: true, kind: 'warehouse' });
  add({ arch: 'warehouse', x0: -1600, x1: -1500, z0: -1058, z1: -1008, h: 11, col: 0x9aa38f, saw: false, kind: 'warehouse' });
  add({ arch: 'garage', x0: -1300, x1: -1220, z0: -1058, z1: -998, h: 15.5, col: 0xb9b5ac, kind: 'block' });
  add({ arch: 'hotel', x0: -1120, x1: -1050, z0: -1050, z1: -1015, h: 44, col: 0xf4f1ea, neon: 0x29f0ff, kind: 'deco', style: 'beach' });
  add({ arch: 'garage', x0: -470, x1: -340, z0: -1056, z1: -1004, h: 18.6, col: 0xd8d2c4, kind: 'block', bk: [-481, -1066, -326, -893] });
  buildPlaza(city, { district: 'industrial' }, { x0: -1480, z0: -1050, x1: -1320, z1: -960 });
  buildPlaza(city, { district: 'industrial' }, { x0: -1040, z0: -1050, x1: -945, z1: -960 });
  buildPlaza(city, { district: 'industrial' }, { x0: -470, z0: -990, x1: -340, z1: -905 });
}

// =================================================================== runtime
export class Airport {
  constructor(scene) {
    this.scene = scene;
    this.refs = G.city.airportRefs || { gates: [], doors: [] };
    this.t = 0;
    this.trespass = { flagged: false, outT: 0, again: 0 };
    // gate barrier arms
    const ab = new GeoBuilder();
    for (let i = 0; i < 6; i++) ab.box(0.6 + i * 2, -0.12, 0, 2, 0.24, 0.18, i % 2 ? 0xffffff : 0xd62828);
    ab.box(0, -0.4, 0, 0.6, 0.8, 0.6, 0x333333);
    const armGeo = ab.build();
    this.arms = A.gates.map((g) => {
      const m = new THREE.Mesh(armGeo, MAT.lite);
      m.position.set(g.x - 6.6, 1.1, g.z + 0.6);
      scene.add(m);
      return { g, mesh: m, a: 0, broken: false };
    });
    // hangar doors: two panels that slide apart
    this.doors = this.refs.doors.map((dr) => {
      const pb = new GeoBuilder();
      const pw = dr.dw / 2, ph = dr.WH - 1.2;
      pb.box(0, 0, 0, pw, ph, 0.3, 0xa9b0b8, F.METAL);
      for (let y = 1; y < ph; y += 1.2) pb.box(0, y, 0.16, pw, 0.08, 0.04, 0x8a9098, F.METAL);
      pb.box(0, ph - 1.6, -0.18, pw * 0.6, 1.0, 0.04, 0x1d3f8a);
      const geo = pb.build();
      const L = new THREE.Mesh(geo, MAT.lite), R = new THREE.Mesh(geo, MAT.lite);
      L.position.set(dr.h.x - pw / 2, 0, dr.z0 - 0.15); R.position.set(dr.h.x + pw / 2, 0, dr.z0 - 0.15);
      scene.add(L); scene.add(R);
      return { ...dr, L, R, pw, open: 0 };
    });
    // planes: airliners at the gates (scenery), a GA ramp and a remote stand anyone can steal
    this.planes = [];
    GATE_X.forEach((x, i) => { const v = G.vehicles.spawn('airliner', x, -1092, 0, [0x1d6fd8, 0xff7b1a, 0x2bb24c, 0xd62828, 0x6b2d8a][i]); v.static = true; v.noEnter = true; v.airport = true; });
    for (const [type, x, z, yaw] of [['cessna', -1290, -1160, Math.PI], ['cessna', -1270, -1160, Math.PI], ['stunt', -1250, -1160, Math.PI], ['airliner', -1040, -1170, -Math.PI / 2]]) {
      const v = G.vehicles.spawn(type, x, z, yaw); v.airport = true; this.planes.push({ v, type, x, z, yaw, home: true });
    }
    this.hangarPlanes = {};
    bus.on('hangarBought', (id) => { this.spawnHangarPlane(id); G.ui.toast('🛩️ ' + (A.hangars.find((h) => h.id === id) || {}).name + ' is yours — the airfield gates open for you'); });
    bus.on('enterVehicle', (v) => {
      if (v && v.kind === 'plane') G.ui.toast(G.isTouch ? 'Hold the gas and it takes off by itself. Stick left and right to turn, down to climb, up to sink. Brake to slow down and land' : '✈️ Hold W: it takes off by itself · A/D turn · Shift climb · Space sink · S slower, then land', 7000);
    });
    for (const id of this.owned()) this.spawnHangarPlane(id);
  }
  owned() { return (G.save.data.hangars || []).filter((id) => A.hangars.some((h) => h.id === id)); }
  spawnHangarPlane(id) {
    const h = A.hangars.find((q) => q.id === id);
    if (!h) return;
    const cur = this.hangarPlanes[id];
    if (cur && !cur.destroyed && !cur.removed) return;
    const v = G.vehicles.spawn(h.plane, h.x, h.z + 2, Math.PI);
    v.airport = true; v.owned = true; v.hangar = id;
    this.hangarPlanes[id] = v;
  }
  inAirfield(x, z) { return x > A.land.x0 && x < A.land.x1 && z > A.land.z0 && z < FZ - 0.5; }
  update(dt) {
    this.t += dt;
    const P = G.player, c = P.char, v = c.vehicle;
    const px = v ? v.x : c.x, pz = v ? v.z : c.z, py = v ? v.y : c.y;
    const owner = this.owned().length > 0 || !!(G.missions && G.missions.active && /^eqx(8|10)$/.test(G.missions.active.def.id)); // Equalix jobs at Whright's hangar: no trespass heat on top
    // gate arms: lift for owners, snap when someone crashes through
    for (const arm of this.arms) {
      const near = Math.hypot(px - arm.g.x, pz - arm.g.z) < 28;
      const target = arm.broken ? 1.35 : owner && near ? 1.45 : 0;
      arm.a = smooth(arm.a, target, 3, dt);
      arm.mesh.rotation.z = arm.a;
      if (!owner && !arm.broken && Math.abs(px - arm.g.x) < 7 && Math.abs(pz - arm.g.z) < 1.5 && py < 3) { arm.broken = true; bus.emit('sound', 'crash', arm.g.x, arm.g.z); }
      if (arm.broken && !near) { arm.fixT = (arm.fixT || 0) + dt; if (arm.fixT > 40) { arm.broken = false; arm.fixT = 0; } }
    }
    // hangar doors
    const own = this.owned();
    for (const dr of this.doors) {
      const isOwned = own.includes(dr.h.id);
      const near = Math.hypot(px - dr.h.x, pz - dr.h.z) < 60;
      dr.open = smooth(dr.open, isOwned && near ? 1 : 0, 1.2, dt);
      const s = dr.open * dr.pw * 0.95;
      dr.L.position.x = dr.h.x - dr.pw / 2 - s; dr.R.position.x = dr.h.x + dr.pw / 2 + s;
      if (dr.col) dr.col.on = dr.open < 0.6;
    }
    // trespassing on the airfield
    const tr = this.trespass;
    const inside = this.inAirfield(px, pz) && py < 80 && !c.dead;
    if (inside && !owner) {
      tr.outT = 0;
      tr.again -= dt;
      if (!tr.flagged || (G.police.stars === 0 && tr.again <= 0)) {
        tr.flagged = true; tr.again = 25;
        G.police.crime('trespass');
        G.ui.toast('🚨 You\'re trespassing on the MIA airfield! Buy a hangar on Zamazama Estates to get access', 5000);
      }
    } else if (!inside) { tr.outT += dt; if (tr.outT > 15) tr.flagged = false; }
    // respawn the ramp planes and hangar planes when they are gone and nobody is watching
    const far = (x, z) => Math.hypot(px - x, pz - z) > 220;
    for (const p of this.planes) {
      if ((p.v.destroyed || p.v.removed) && far(p.x, p.z)) {
        if (!p.v.removed && p.v !== (G.player.char.vehicle)) G.vehicles.remove(p.v);
        p.v = G.vehicles.spawn(p.type, p.x, p.z, p.yaw); p.v.airport = true;
      }
    }
    for (const id of own) {
      const hv = this.hangarPlanes[id], h = A.hangars.find((q) => q.id === id);
      if (hv && (hv.destroyed || hv.removed) && far(h.x, h.z)) { if (!hv.removed) G.vehicles.remove(hv); this.hangarPlanes[id] = null; this.spawnHangarPlane(id); }
    }
  }
}
