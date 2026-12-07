// The world bits of the office jobs:
//   * Cutler Point Port (South Dade coast): the apron, a port office, a shed, containers, the fence and gate, two piers
//     and the covered submarine pen between them. The submarine itself is a separate mesh (port.js).
//   * Cayo Negro, Andresk's island out in the bay: beaches, palms, the dock, the pool terrace, the house, the guard
//     barracks, two guard towers, the helipad, the radio mast and the sea grotto on the west side.
//   * The inside of Andresk's house, built far outside the map like the other interiors (MLEVEL): the hall, the
//     study (the laptop with the vault code), the kitchen, the security room, the vault and the lounge.
//   * Meshes that move: the submarine, the supply boat, the speedboat, the vault door.
// Everything here is geometry + plain data; the heist logic is in islandraid.js and port.js.
import * as THREE from './three.js';
import { Rng } from './game.js';
import { GeoBuilder, F } from './models.js';
import { MAT } from './render.js';
import { PORT, ISLAND } from './map.js';
import { text, textPx } from './archi.js';
import { box, wall, solid, sign, lamp, shell } from './casinobh.js';

const SANDC = 0xe8d39c, GRASS = 0x5f9649, PAVE = 0xd9d2c2, ASPH = 0x34373c, WOOD = 0x8a6a48;
const WHITE = 0xf1eee6, HULL = 0x1c1f24, ROCK = 0x5b554c, ROCK2 = 0x6d665b, GREENS = [0x2f5e2a, 0x3a6b30, 0x2a4f26, 0x4a7a35];

// a quad that faces up (flips its winding if it has to)
function upQuad(b, p0, p1, p2, p3, col, flag = 255) {
  const ax = p1[0] - p0[0], ay = p1[1] - p0[1], az = p1[2] - p0[2], bx = p2[0] - p0[0], by = p2[1] - p0[1], bz = p2[2] - p0[2];
  const ny = az * bx - ax * bz;
  void ay; void by;
  if (ny >= 0) b.quad(p0, p1, p2, p3, col, flag); else b.quad(p3, p2, p1, p0, col, flag);
}
const inR = (r, x, z, m = 0) => x >= r.x0 - m && x <= r.x1 + m && z >= r.z0 - m && z <= r.z1 + m;
const lampPost = (city, x, z, h = 5) => { const b = city.D(x, z); b.box(x, 0, z, 0.18, h, 0.18, 0x3a3d42, F.METAL); b.box(x, h, z, 0.6, 0.22, 0.6, 0xfff2cc, F.EMIT, { bottom: true }); city.collider(x - 0.15, z - 0.15, x + 0.15, z + 0.15, h, 'pole'); };

// ======================================================================== Cutler Point Port
export function buildPort(city) {
  const P = PORT, r = new Rng(4411);
  // the apron + the road in from Dixie Highway (a dashed centre line)
  city.groundRect(P.x0, P.z0, 140, P.z1, 0.035, 0x8e9092);
  city.groundRect(-479, P.road.at - P.road.w / 2, P.x0, P.road.at + P.road.w / 2, 0.011, ASPH);
  for (let x = -470; x < P.x0 - 4; x += 9) { const b = city.D(x, P.road.at); b.box(x + 2, 0.012, P.road.at, 4, 0.005, 0.18, 0xe8c23a); }
  // yellow bay lines on the apron
  for (let x = 40; x < 98; x += 6) { const b = city.D(x, 1310); b.box(x, 0.04, 1310, 0.14, 0.005, 8, 0xe8c23a); }
  // the piers (over the water): concrete decks, edges, pilings, bollards, lights
  for (const pr of P.piers) {
    city.groundRect(pr.x0, pr.z0, pr.x1, pr.z1, 0.05, 0xa9aaa6);
    city.seawall(pr.x1, pr.z0, pr.x1, pr.z1, 1, 0); city.seawall(pr.x0, pr.z0, pr.x1, pr.z0, 0, -1); city.seawall(pr.x0, pr.z1, pr.x1, pr.z1, 0, 1);
    const berth = pr.z0 > P.sub.z ? pr.z0 : pr.z1; // the edge facing the submarine
    for (let x = pr.x0 + 6; x < pr.x1; x += 12) {
      const b = city.D(x, berth);
      b.cyl(x, 0, berth + (berth === pr.z0 ? 0.6 : -0.6), 0.3, 0.6, 8, 0x2a2d33, F.METAL);
      b.box(x, 0.05, berth, 12, 0.18, 0.3, 0xe8c23a);
      for (const z of [pr.z0, pr.z1]) b.cyl(x, -3, z, 0.4, 3, 6, 0x4a4438);
    }
    for (let x = pr.x0 + 12; x < pr.x1; x += 30) lampPost(city, x, berth === pr.z0 ? pr.z1 - 1 : pr.z0 + 1, 6);
  }
  // the submarine pen: steel columns on both piers, a roof over the berth, cladding high up on the outside
  {
    const zs = [P.piers[0].z1 - 0.6, P.piers[1].z0 + 0.6], b = city.B(P.sub.x, P.sub.z);
    for (const z of zs) for (let x = 150; x <= 230; x += 20) { b.box(x, 0, z, 0.7, 16, 0.7, 0x4a5058, F.METAL); city.collider(x - 0.35, z - 0.35, x + 0.35, z + 0.35, 16, 'pole'); }
    b.boxMM(146, 16, P.piers[0].z0, 236, 16.6, P.piers[1].z1, 0x3e434a, F.METAL, { bottom: true });
    for (const [z0, z1] of [[P.piers[0].z0, P.piers[0].z0 + 0.3], [P.piers[1].z1 - 0.3, P.piers[1].z1]]) b.boxMM(146, 9, z0, 236, 16, z1, 0x56606b, F.METAL);
    for (let x = 150; x <= 230; x += 20) b.boxMM(x - 0.2, 15.6, zs[0], x + 0.2, 16, zs[1], 0x4a5058, F.METAL);
    for (let x = 156; x <= 226; x += 14) b.box(x, 15.5, P.sub.z, 1.4, 0.12, 0.6, 0xfff2cc, F.EMIT, { bottom: true });
    // the gangway onto the sub, and a yellow sign
    b.boxMM(P.board[0] - 1, 0.3, P.piers[0].z1, P.board[0] + 1, 0.45, P.sub.z - 2.4, 0x6a6f76, F.METAL);
    const sb = city.B(150, P.piers[0].z1);
    sb.push(new THREE.Matrix4().makeTranslation(146, 0, P.sub.z).multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2)));
    sb.box(0, 11, 0, 20, 2.6, 0.2, 0x1b2430);
    text(sb, 'CUTLER POINT · PEN 1', 0, 11.6, 0.12, textPx('CUTLER POINT · PEN 1', 18, 1.5), 0xffd23f, F.EMIT);
    sb.pop();
  }
  // the port office (2 floors, door on the south side, the sales desk behind it)
  {
    const o = P.office, b = city.B(o.x, o.z), x0 = o.x - 8, x1 = o.x + 8, z0 = o.z - 12, z1 = o.z + 6;
    b.boxMM(x0, 0, z0, x1, 7.2, z1, WHITE);
    for (const y of [1.0, 4.4]) b.boxMM(x0 - 0.05, y, z1 - 0.05, x1 + 0.05, y + 1.8, z1 + 0.05, 0x2a3a4a, F.GLASS);
    b.boxMM(x0 - 0.2, 7.2, z0 - 0.2, x1 + 0.2, 7.6, z1 + 0.2, 0x1d3f8a);
    b.boxMM(o.x - 1.2, 0, z1, o.x + 1.2, 2.6, z1 + 0.08, 0x23262b, F.METAL);
    b.boxMM(o.x - 2.6, 2.8, z1, o.x + 2.6, 3.0, z1 + 1.6, 0x1d3f8a);
    b.push(new THREE.Matrix4().makeTranslation(o.x, 0, z1 + 0.25));
    b.box(0, 7.7, 0, 15, 1.4, 0.2, 0x1b2430);
    text(b, 'CUTLER POINT PORT', 0, 7.95, 0.12, textPx('CUTLER POINT PORT', 14, 0.9), 0xffffff, F.EMIT);
    b.pop();
    city.collider(x0, z0, x1, z1, 7.6);
  }
  // the shed (roller door facing the apron)
  {
    const b = city.B(68, 1365);
    b.boxMM(44, 0, 1348, 92, 10, 1384, 0x6f7f8c, F.METAL);
    b.taper(68, 10, 1366, 48, 36, 2.2, 48, 4, 0x5d6a75, F.METAL);
    b.boxMM(58, 0, 1347.9, 78, 7, 1348, 0xb8bcc0, F.METAL);
    for (let y = 0.5; y < 7; y += 0.5) b.boxMM(58, y, 1347.85, 78, y + 0.06, 1347.9, 0x8a8f96, F.METAL);
    city.collider(44, 1348, 92, 1384, 12);
  }
  // containers (cover, and colour)
  const cols = [0xd23a2a, 0x2a6bd2, 0x2aa04a, 0xe0a020, 0x8a8a8a, 0xe06a20];
  for (let x = 44; x < 90; x += 7.5) for (const z of [1270, 1278, 1294]) {
    if (r.chance(0.3)) continue;
    const st = r.int(1, 2), b = city.B(x, z);
    for (let k = 0; k < st; k++) b.box(x + 3, k * 2.6, z + 1.2, 6, 2.55, 2.4, r.pick(cols));
    city.collider(x, z, x + 6, z + 2.4, st * 2.6, 'container');
  }
  // the fence with the gate (a barrier arm + a little booth)
  const fence = (x0, z0, x1, z1) => {
    const len = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(len / 3);
    for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n; city.D(x, z).box(x, 0, z, 0.12, 2.4, 0.12, 0x6a6f76, F.METAL); }
    const b = city.D((x0 + x1) / 2, (z0 + z1) / 2);
    for (const y of [1.1, 2.3]) b.boxMM(Math.min(x0, x1) - 0.04, y, Math.min(z0, z1) - 0.04, Math.max(x0, x1) + 0.04, y + 0.06, Math.max(z0, z1) + 0.04, 0x8a8f96, F.METAL);
    b.boxMM(Math.min(x0, x1) - 0.02, 0.1, Math.min(z0, z1) - 0.02, Math.max(x0, x1) + 0.02, 2.3, Math.max(z0, z1) + 0.02, 0x9aa0a6, F.GLASS);
    city.collider(Math.min(x0, x1) - 0.1, Math.min(z0, z1) - 0.1, Math.max(x0, x1) + 0.1, Math.max(z0, z1) + 0.1, 2.4);
  };
  const gz0 = P.road.at - P.road.w / 2 - 1, gz1 = P.road.at + P.road.w / 2 + 1;
  fence(P.x0, P.z0, P.x0, gz0); fence(P.x0, gz1, P.x0, P.z1);
  fence(P.x0, P.z0, 120, P.z0); fence(P.x0, P.z1, 120, P.z1);
  {
    const b = city.B(P.x0, P.road.at);
    b.boxMM(P.x0 + 1, 0, gz1 + 0.6, P.x0 + 4, 2.8, gz1 + 3.6, WHITE); b.boxMM(P.x0 + 0.9, 1.2, gz1 + 0.5, P.x0 + 4.1, 2.2, gz1 + 3.7, 0x2a3a4a, F.GLASS);
    b.boxMM(P.x0 + 0.8, 2.8, gz1 + 0.4, P.x0 + 4.2, 3.0, gz1 + 3.8, 0x1d3f8a);
    city.collider(P.x0 + 1, gz1 + 0.6, P.x0 + 4, gz1 + 3.6, 3);
    b.push(new THREE.Matrix4().makeTranslation(P.x0, 1.1, gz1 - 0.2).multiply(new THREE.Matrix4().makeRotationX(-1.25)));
    for (let i = 0; i < 5; i++) b.box(0, 0, -0.5 - i * 1.8, 0.16, 0.16, 1.8, i % 2 ? 0xffffff : 0xd62828);
    b.pop();
    // the sign by the road
    b.push(new THREE.Matrix4().makeTranslation(P.x0 - 8, 0, gz0 - 2).multiply(new THREE.Matrix4().makeRotationY(-Math.PI / 2)));
    b.box(-2, 0, 0, 0.2, 3.4, 0.2, 0x8a8f96, F.METAL); b.box(2, 0, 0, 0.2, 3.4, 0.2, 0x8a8f96, F.METAL);
    b.box(0, 2.0, 0.1, 5.6, 1.6, 0.12, 0x1b2430);
    text(b, 'CUTLER POINT', 0, 2.75, 0.18, textPx('CUTLER POINT', 5.2, 0.55), 0xffffff, 255);
    text(b, 'PRIVATE PORT', 0, 2.2, 0.18, textPx('PRIVATE PORT', 5.2, 0.4), 0xffd23f, 255);
    b.pop();
    city.collider(P.x0 - 8.2, gz0 - 4.2, P.x0 - 7.8, gz0 + 0.2, 3.4, 'pole');
  }
  for (const [x, z] of [[60, 1330], [96, 1330], [124, 1296], [124, 1354], [60, 1300]]) lampPost(city, x, z, 7);
}

// ======================================================================== Cayo Negro
export function buildIsland(city) {
  const I = ISLAND, H = I.house, r = new Rng(9077);
  const onIsle = (x, z) => I.rects.some((q) => inR(q, x, z)) || inR(I.dock, x, z);
  // sand, then grass on top (inset), then the slopes into the water where there's no more island
  for (const q of I.rects) city.groundRect(q.x0, q.z0, q.x1, q.z1, 0, SANDC);
  for (const q of I.rects) city.groundRect(q.x0 + 9, q.z0 + 9, q.x1 - 9, q.z1 - 9, 0.015, GRASS);
  for (const q of I.rects) {
    for (const [ax, az, bx, bz, nx, nz] of [[q.x0, q.z0, q.x1, q.z0, 0, -1], [q.x1, q.z0, q.x1, q.z1, 1, 0], [q.x0, q.z1, q.x1, q.z1, 0, 1], [q.x0, q.z0, q.x0, q.z1, -1, 0]]) {
      const len = Math.hypot(bx - ax, bz - az), n = Math.ceil(len / 4);
      for (let i = 0; i < n; i++) {
        const x0 = ax + (bx - ax) * i / n, z0 = az + (bz - az) * i / n, x1 = ax + (bx - ax) * (i + 1) / n, z1 = az + (bz - az) * (i + 1) / n;
        const mx = (x0 + x1) / 2 + nx * 1.2, mz = (z0 + z1) / 2 + nz * 1.2;
        if (onIsle(mx, mz) && !inR(I.dock, mx, mz)) continue;
        const b = city.B((x0 + x1) / 2, (z0 + z1) / 2);
        upQuad(b, [x0, 0, z0], [x1, 0, z1], [x1 + nx * 3.5, -1.8, z1 + nz * 3.5], [x0 + nx * 3.5, -1.8, z0 + nz * 3.5], 0xd9c48c);
      }
    }
  }
  // the dock: planks over pilings, bollards, a lamp at the end, crates at the land end
  {
    const D = I.dock, b = city.B((D.x0 + D.x1) / 2, (D.z0 + D.z1) / 2);
    city.groundRect(D.x0, D.z0, D.x1, D.z1 + 4, 0.06, WOOD);
    for (let z = D.z0 + 1; z < D.z1 + 4; z += 1.2) b.box((D.x0 + D.x1) / 2, 0.062, z, D.x1 - D.x0, 0.004, 0.06, 0x6a5038);
    for (let z = D.z0 + 2; z < D.z1; z += 6) for (const x of [D.x0 + 0.3, D.x1 - 0.3]) { b.cyl(x, -3, z, 0.3, 3.5, 6, 0x4a4438); b.cyl(x, 0, z, 0.22, 0.5, 6, 0x2a2d33, F.METAL); }
    city.seawall(D.x0, D.z0, D.x1, D.z0, 0, -1);
    lampPost(city, D.x0 + 1, D.z0 + 2, 4.5); lampPost(city, D.x1 - 1, D.z0 + 2, 4.5);
    for (const [x, z, h] of [[709, 1528, 2], [711.5, 1528, 1], [709, 1531, 1], [733, 1530, 2], [735.5, 1533, 1]]) { const cb = city.D(x, z); for (let k = 0; k < h; k++) cb.box(x, k * 1.3, z, 1.3, 1.25, 1.3, 0x9a7a50); city.collider(x - 0.65, z - 0.65, x + 0.65, z + 0.65, h * 1.3, 'container'); }
  }
  // paths: dock -> terrace, terrace -> helipad, terrace -> barracks -> the grotto
  city.groundRect(718, I.dock.z1, 726, 1646, 0.025, PAVE);
  city.groundRect(792, 1648, 838, 1656, 0.025, PAVE);
  city.groundRect(656, 1614, 712, 1622, 0.025, PAVE);
  city.groundRect(700, 1622, 708, 1690, 0.025, PAVE);
  // the terrace + the pool + loungers and umbrellas
  {
    city.groundRect(H.x0, 1644, H.x1, H.z0, 0.03, PAVE);
    const b = city.B(752, 1660);
    b.boxMM(734, 0.03, 1652, 770, 0.06, 1668, 0x2fb5d8, F.EMIT);
    for (const [x0, z0, x1, z1] of [[733, 1651, 771, 1652], [733, 1668, 771, 1669], [733, 1652, 734, 1668], [770, 1652, 771, 1668]]) b.boxMM(x0, 0, z0, x1, 0.25, z1, 0xf4f1ea);
    for (const x of [738, 744, 750, 756, 762]) { b.boxMM(x - 0.4, 0, 1670, x + 0.4, 0.4, 1672.2, WHITE); b.boxMM(x - 0.4, 0.4, 1671.6, x + 0.4, 0.9, 1672.2, WHITE); }
    for (const [x, z] of [[728, 1660], [776, 1660]]) { b.cyl(x, 0, z, 0.06, 2.6, 6, 0xdddddd); b.cyl(x, 2.4, z, 1.8, 0.6, 10, 0xc9a75a, 255, 'y', 0.05); }
    // hedges: cover along the terrace edges
    for (const [x0, z0, x1, z1] of [[H.x0, 1644, H.x0 + 1.2, 1666], [H.x1 - 1.2, 1644, H.x1, 1666], [H.x0, 1644, 740, 1645.2], [764, 1644, H.x1, 1645.2]]) { b.boxMM(x0, 0, z0, x1, 1.3, z1, GREENS[1]); city.collider(x0, z0, x1, z1, 1.3, 'wall'); }
  }
  // the house: two floors, glass across the front, a balcony, a flat roof with an overhang
  {
    const b = city.B((H.x0 + H.x1) / 2, (H.z0 + H.z1) / 2), mx = H.front[0];
    b.boxMM(H.x0, 0, H.z0, H.x1, 4.4, H.z1, WHITE);
    for (const [x0, x1] of [[H.x0 + 4, mx - 3], [mx + 3, H.x1 - 4]]) b.boxMM(x0, 0.6, H.z0 - 0.06, x1, 3.8, H.z0, 0x2a3a4a, F.GLASS);
    b.boxMM(H.x0 + 6, 4.4, H.z0 + 6, H.x1 - 6, 8.6, H.z1, WHITE);
    b.boxMM(H.x0 + 8, 5.0, H.z0 + 5.94, H.x1 - 8, 8.0, H.z0 + 6, 0x2a3a4a, F.GLASS);
    b.boxMM(H.x0, 4.4, H.z0, H.x1, 4.55, H.z0 + 6, 0xe8e4dc);
    b.boxMM(H.x0 + 0.2, 4.55, H.z0 + 0.05, H.x1 - 0.2, 5.5, H.z0 + 0.15, 0x9fc4d6, F.GLASS);
    b.boxMM(H.x0 + 4, 8.6, H.z0 + 4, H.x1 - 4, 9.0, H.z1 + 2, 0xe8e4dc, 255, { bottom: true });
    for (let x = H.x0 + 8; x < H.x1 - 6; x += 6) b.box(x, 8.5, H.z0 + 4.4, 1.2, 0.08, 0.3, 0xfff2cc, F.EMIT, { bottom: true });
    // front door (double, dark wood) + back door (kitchen, east side)
    b.boxMM(mx - 1.6, 0, H.z0 - 0.1, mx + 1.6, 3.2, H.z0, 0x3a2a1e);
    b.boxMM(mx - 2.4, 3.3, H.z0 - 2.4, mx + 2.4, 3.5, H.z0, 0xe8e4dc, 255, { bottom: true });
    b.boxMM(H.x1, 0, H.back[1] - 0.9, H.x1 + 0.1, 2.4, H.back[1] + 0.9, 0x5a5f66, F.METAL);
    b.push(new THREE.Matrix4().makeTranslation(mx, 0, H.z0 - 0.12).multiply(new THREE.Matrix4().makeRotationY(Math.PI)));
    text(b, 'CASA NEGRA', 0, 3.75, 0, textPx('CASA NEGRA', 3.2, 0.35), 0xc9a75a, F.EMIT);
    b.pop();
    city.collider(H.x0, H.z0, H.x1, H.z1, 9);
  }
  // the barracks + the generator + the radio mast
  {
    const b = city.B(679, 1696);
    b.boxMM(664, 0, 1688, 694, 3.4, 1704, 0x8a8468); b.boxMM(663.6, 3.4, 1687.6, 694.4, 3.7, 1704.4, 0x5a5a4a);
    b.boxMM(677, 0, 1687.9, 680, 2.4, 1688, 0x3a3d42, F.METAL);
    for (let x = 667; x < 692; x += 5) b.boxMM(x, 1.4, 1687.94, x + 2, 2.4, 1688, 0x2a3a4a, F.GLASS);
    city.collider(664, 1688, 694, 1704, 3.7);
    b.boxMM(700, 0, 1736, 706, 2.2, 1742, 0x6a7060, F.METAL); city.collider(700, 1736, 706, 1742, 2.2);
    for (let k = 0; k < 6; k++) b.box(713 + (k % 3) * 0.7, 0.6 * Math.floor(k / 3), 1739, 0.65, 0.55, 3, 0xb9a77a);
    b.cyl(710, 0, 1748, 0.35, 26, 6, 0xb8bcc0, F.METAL, 'y', 0.12);
    b.box(710, 26, 1748, 0.5, 0.5, 0.5, 0xff2020, F.EMIT);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) b.cyl(710 + dx * 0.4, 8, 1748 + dz * 0.4, 0.04, 14, 4, 0x888888, F.METAL);
    city.collider(709.6, 1747.6, 710.4, 1748.4, 26, 'pole');
  }
  // helipad: a concrete disc with an H and edge lights
  {
    const [px, pz] = I.pad, b = city.B(px, pz), N = 18;
    for (let k = 0; k < N; k++) {
      const a0 = k / N * Math.PI * 2, a1 = (k + 1) / N * Math.PI * 2;
      upQuad(b, [px, 0.05, pz], [px + Math.cos(a0) * 10, 0.05, pz + Math.sin(a0) * 10], [px + Math.cos(a1) * 10, 0.05, pz + Math.sin(a1) * 10], [px, 0.05, pz], 0x6a6d70);
      b.box(px + Math.cos(a0) * 9.6, 0.05, pz + Math.sin(a0) * 9.6, 0.3, 0.12, 0.3, k % 2 ? 0x3dff8b : 0xffffff, F.EMIT);
    }
    b.box(px - 2.2, 0.06, pz, 0.8, 0.01, 6, 0xffffff); b.box(px + 2.2, 0.06, pz, 0.8, 0.01, 6, 0xffffff); b.box(px, 0.06, pz, 3.6, 0.01, 0.8, 0xffffff);
  }
  // the guard towers (the searchlights are meshes in islandraid.js)
  for (const [tx, tz] of I.towers) {
    const b = city.B(tx, tz);
    for (const [dx, dz] of [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]]) { b.box(tx + dx, 0, tz + dz, 0.3, 6, 0.3, 0x6a5a44); city.collider(tx + dx - 0.15, tz + dz - 0.15, tx + dx + 0.15, tz + dz + 0.15, 6, 'pole'); }
    b.box(tx, 6, tz, 4.4, 0.3, 4.4, 0x7a6a50);
    for (const [dx, dz, w, d] of [[0, -2.1, 4.4, 0.12], [0, 2.1, 4.4, 0.12], [-2.1, 0, 0.12, 4.4], [2.1, 0, 0.12, 4.4]]) b.box(tx + dx, 6.3, tz + dz, w, 1.0, d, 0x6a5a44);
    for (const [dx, dz] of [[-1.9, -1.9], [1.9, -1.9], [-1.9, 1.9], [1.9, 1.9]]) b.box(tx + dx, 6.3, tz + dz, 0.15, 2.4, 0.15, 0x6a5a44);
    b.taper(tx, 8.7, tz, 5, 5, 1.0, 0.4, 0.4, 0x4a4438);
    for (let y = 0.4; y < 6; y += 0.5) b.box(tx + 1.6, y, tz + 2.0, 0.6, 0.06, 0.06, 0x555555, F.METAL);
  }
  // the sea grotto on the west side: rock walls and a roof over the water, a ledge inside
  {
    const G2 = I.grotto, b = city.B(G2.x + 10, G2.z), rk = new Rng(77);
    const rockBox = (x0, z0, x1, z1, y0, y1) => { b.boxMM(x0, y0, z0, x1, y1, z1, rk.chance(0.5) ? ROCK : ROCK2); };
    for (const s of [-1, 1]) {
      const zc = G2.z + s * 15;
      for (let x = G2.x - 12; x < G2.x + 30; x += 3) rockBox(x, zc - 3 - rk.range(0, 2), x + 3.2, zc + 3 + rk.range(0, 2), -3, rk.range(6, 10));
      city.collider(G2.x - 12, zc - 3, G2.x + 30, zc + 3, 8);
    }
    for (let x = G2.x - 12; x < G2.x + 30; x += 4) rockBox(x, G2.z - 13, x + 4.2, G2.z + 13, rk.range(6.5, 7.5), rk.range(9, 12));
    for (let z = G2.z - 12; z < G2.z + 12; z += 3) rockBox(G2.x + 27, z, G2.x + 33, z + 3.2, 7, rk.range(10, 13)); // the hill over the back
    b.boxMM(G2.ledge[0] - 8, 0, G2.z - 9, G2.ledge[0] + 6, 0.08, G2.z + 9, 0x77706a);
    for (const z of [G2.z - 8, G2.z + 8]) b.box(G2.ledge[0] - 4, 0.08, z, 0.5, 0.4, 0.5, 0xffb347, F.EMIT);
  }
  // palms + bushes (cover) across the island, kept off the house, the pad, the paths and the dock
  const keepOff = [{ x0: H.x0 - 4, x1: H.x1 + 4, z0: 1640, z1: H.z1 + 4 }, { x0: I.pad[0] - 13, x1: I.pad[0] + 13, z0: I.pad[1] - 13, z1: I.pad[1] + 13 },
    { x0: 714, x1: 730, z0: 1518, z1: 1650 }, { x0: 660, x1: 698, z0: 1684, z1: 1708 }, { x0: 696, x1: 718, z0: 1732, z1: 1752 }, { x0: 615, x1: 670, z0: 1596, z1: 1640 },
    { x0: 650, x1: 712, z0: 1610, z1: 1626 }, { x0: 696, x1: 712, z0: 1618, z1: 1694 }, { x0: 786, x1: 840, z0: 1644, z1: 1660 }];
  const ok = (x, z, pad) => I.rects.some((q) => inR(q, x, z, -pad)) && !keepOff.some((k) => inR(k, x, z, 1)) && !I.towers.some(([tx, tz]) => Math.hypot(tx - x, tz - z) < 5);
  for (let i = 0; i < 150; i++) {
    const q = I.rects[i % 2], x = r.range(q.x0 + 5, q.x1 - 5), z = r.range(q.z0 + 5, q.z1 - 5);
    if (!ok(x, z, 4)) continue;
    if (r.chance(0.6)) city.palmAt(x, z, r.range(7, 11));
    else { const b = city.D(x, z), w = r.range(2, 3.6), d = r.range(2, 3.6); b.box(x, 0, z, w, r.range(1.1, 1.6), d, GREENS[r.int(0, 3)]); city.collider(x - w / 2, z - d / 2, x + w / 2, z + d / 2, 1.3, 'wall'); }
  }
  for (const [x, z] of [[722, 1560], [722, 1610], [700, 1640], [812, 1652], [680, 1618], [738, 1700], [770, 1720]]) lampPost(city, x + 3, z, 4.5);
}

// ======================================================================== inside the house
export const MLEVEL = { id: 'CN', label: 'Casa Negra', ox: 20000, oz: 3000, W: 60, D: 40, H: 4.4, floor: 0xe6dfd2, wall: 0xf2efe8, camMax: 4.0 };
// local spots (x, z in the level; to world with ML())
export const ML = (x, z) => [MLEVEL.ox + x, MLEVEL.oz + z];
export const MSPOTS = {
  front: [0, -18.2], frontYaw: 0, back: [28.0, -10], backYaw: -Math.PI / 2,
  frontExit: [0, -19.0], backExit: [29.0, -10],
  laptop: [-21, -12.4], keypad: [7.6, 6.8], vaultDoor: [4, 8], vaultIn: [4, 11],
  loot: [{ x: -4, z: 17.4, kind: 'cash', label: 'the cash' }, { x: 1, z: 18, kind: 'gold', label: 'the gold' }, { x: 7, z: 18, kind: 'bonds', label: 'the bearer bonds' }, { x: 12, z: 17.4, kind: 'gems', label: 'the diamonds' }],
};
// guards inside: posts [x, z, yaw] or patrol paths
export const MGUARDS = [
  { post: [8, -15, -Math.PI / 2] },
  { path: [[-24, 5], [24, 5]] },
  { post: [22, -14, Math.PI] },
  { post: [-20, 14, Math.PI / 2] },
  { path: [[20, 12], [27, 17], [20, 17]] },
];
export function buildMansion(scene) {
  const L = MLEVEL, lv = { L, id: L.id, name: L.label, b: new GeoBuilder(), pts: MSPOTS, lights: [], camMax: L.camMax };
  shell(lv);
  const W = L.wall, GOLD = 0xc9a75a, DK = 0x2a2522;
  // hall | study | kitchen, the corridor, security | vault | lounge
  wall(lv, -12.2, -20, -11.8, -11, W); wall(lv, -12.2, -8, -11.8, 2, W);
  wall(lv, 11.8, -20, 12.2, -11, W); wall(lv, 11.8, -8, 12.2, 2, W);
  wall(lv, -30, 1.8, -2, 2.2, W); wall(lv, 2, 1.8, 30, 2.2, W);
  wall(lv, -30, 7.8, -22, 8.2, W); wall(lv, -19, 7.8, 2, 8.2, 0x8a8f96); wall(lv, 6, 7.8, 20, 8.2, 0x8a8f96); wall(lv, 23, 7.8, 30, 8.2, W);
  wall(lv, -8.2, 8.2, -7.8, 20, 0x8a8f96); wall(lv, 15.8, 8.2, 16.2, 20, 0x8a8f96);
  // floors: marble hall, wood study, tiles in the kitchen, steel in the vault
  box(lv, -12, -20, 12, 2, 0.02, 0.03, 0xeee8dc); box(lv, -30, -20, -12, 2, 0.02, 0.03, 0x7a5a3c); box(lv, 12, -20, 30, 2, 0.02, 0.03, 0xd0d4d6);
  box(lv, -8, 8, 16, 20, 0.02, 0.03, 0x6a6f76, F.METAL); box(lv, -30, 2, 30, 8, 0.02, 0.03, 0xd8cfbf);
  for (let x = -10; x <= 10; x += 4) for (let z = -18; z <= 0; z += 4) box(lv, x - 0.02, z - 2, x + 0.02, z + 2, 0.031, 0.032, 0xc9c0ae);
  box(lv, -4, -16, 4, -6, 0.032, 0.04, 0x7a1f2b); // the rug
  // the hall: a staircase up the back (decor), a portrait, gold trim, sofas
  for (let i = 0; i < 10; i++) solid(lv, -11.6, -1 - i * 0.5, -8.4, -0.5 - i * 0.5, 0.2 + i * 0.22, 0xf4f1ea);
  sign(lv, 'ANDRESK', 7, 1.6, 1.7, 'N', 3.6, GOLD, DK, 1.4);
  box(lv, -12, -20, 12, -19.95, 4.1, 4.2, GOLD, F.EMIT);
  for (const x of [-9, 9]) { solid(lv, x - 1, -14, x + 1, -10, 0.45, 0x2a2d33); box(lv, x - 1, x > 0 ? -10.4 : -14, x + 1, x > 0 ? -10 : -13.6, 0.45, 1.0, 0x2a2d33); }
  lamp(lv, 0, -14); lamp(lv, 0, -5); lamp(lv, -21, -10); lamp(lv, 21, -10); lamp(lv, -15, 5); lamp(lv, 15, 5); lamp(lv, -19, 14); lamp(lv, 4, 14); lamp(lv, 23, 14);
  // the study: bookshelves, the desk with the laptop, a globe bar
  for (let x = -29; x < -14; x += 3) solid(lv, x, -19.8, x + 2.6, -19.2, 3.2, 0x5a3e28);
  for (let z = -18; z < -2; z += 4) for (let k = 0; k < 4; k++) box(lv, -29.6, z + 0.2, -29.2, z + 3.6, 0.5 + k * 0.75, 0.9 + k * 0.75, [0x8a2a2a, 0x2a4a8a, 0x2a6a3a, 0xc9a75a][k]);
  solid(lv, -23.5, -14.2, -18.5, -12.8, 0.8, 0x4a3020);
  box(lv, -21.6, -13.9, -20.4, -13.2, 0.8, 0.84, 0x22252a, F.METAL); box(lv, -21.6, -13.95, -20.4, -13.9, 0.84, 1.55, 0x29f0ff, F.EMIT);
  solid(lv, -22, -16.4, -20, -15.2, 1.1, 0x2a2d33);
  solid(lv, -27, -6, -25.5, -4.5, 1.0, 0x6a4a2a); box(lv, -26.7, -5.7, -25.8, -4.8, 1.0, 1.7, 0x3a7a8a);
  sign(lv, 'STUDY', -12.3, 2.7, -9.5, 'E', 1.8, 0xffffff, DK, 0.45);
  // the kitchen: an island, counters, the back door
  solid(lv, 17, -14, 25, -11.5, 0.95, 0xf4f1ea); box(lv, 17, -14, 25, -11.5, 0.95, 1.0, 0x2a2d33);
  solid(lv, 14, -19.8, 29.8, -18.6, 0.95, 0xf4f1ea); box(lv, 14, -19.8, 29.8, -18.6, 0.95, 1.0, 0x2a2d33);
  solid(lv, 28.6, -6, 29.8, 1.6, 2.2, 0xd0d4d6);
  box(lv, 29.6, -11.2, 29.95, -8.8, 0, 2.5, 0x5a5f66, F.METAL); sign(lv, 'SERVICE', 29.5, 2.7, -10, 'W', 1.8, 0xffffff, DK, 0.45);
  box(lv, -1.6, -19.95, 1.6, -19.6, 0, 3.2, 0x3a2a1e);
  // the corridor: art on the walls
  for (const x of [-25, -12, 12, 25]) box(lv, x - 1.4, 2.25, x + 1.4, 2.3, 1.4, 3.2, [0xd23a2a, 0x2a6bd2, 0xe0a020, 0x2aa04a][(x + 25) % 4]);
  // the security room: monitors, a desk
  solid(lv, -29, 18.4, -12, 19.8, 0.9, 0x3a3d42);
  for (let x = -28; x < -13; x += 2.6) box(lv, x, 19.4, x + 2.3, 19.6, 1.3, 2.7, 0x0a2a3a, F.EMIT);
  sign(lv, 'SECURITY', -20.5, 2.9, 7.7, 'N', 2.4, 0xff4d4d, DK, 0.5);
  // the vault: a steel room behind the round door, shelves at the back (the loot meshes come from islandraid.js)
  box(lv, -7.8, 19.4, 15.8, 19.8, 0, 3.6, 0x555a62, F.METAL);
  for (let x = -7; x < 15; x += 3) box(lv, x, 19.1, x + 2.6, 19.4, 0.9, 0.98, 0x8a8f96, F.METAL);
  sign(lv, 'VAULT', 4, 3.85, 7.6, 'N', 2.0, 0xffd23f, DK, 0.45);
  for (const t of MSPOTS.loot) solid(lv, t.x - 0.8, t.z - 0.5, t.x + 0.8, t.z + 0.5, 0.92, 0x555a62);
  box(lv, 7.2, 7.55, 8.0, 7.78, 1.0, 1.9, 0x1a1d22, F.METAL); box(lv, 7.35, 7.5, 7.85, 7.56, 1.45, 1.75, 0x3dff8b, F.EMIT);
  // the lounge: sofas, a bar, a TV
  solid(lv, 18, 17.5, 28, 19.6, 1.05, 0x5a3e28); box(lv, 18, 17.5, 28, 19.6, 1.05, 1.1, 0x1a1a1a);
  for (const z of [11, 14]) solid(lv, 25, z, 29.6, z + 1.6, 0.45, 0x7a1f2b);
  box(lv, 29.6, 10, 29.8, 15, 1.2, 3.2, 0x0a0a0c, F.EMIT);
  const mesh = new THREE.Mesh(lv.b.build(), MAT.city);
  mesh.matrixAutoUpdate = false; mesh.updateMatrix(); mesh.visible = false;
  scene.add(mesh);
  lv.mesh = mesh; lv.b = null;
  // the vault door: round, steel, swings open on its east hinge
  {
    const db = new GeoBuilder();
    db.cyl(0, 1.9, -0.25, 1.9, 0.5, 20, 0x8a8f96, F.METAL, 'z');
    db.cyl(0, 1.9, 0.25, 1.2, 0.06, 20, 0x6a6f76, F.METAL, 'z');
    for (let k = 0; k < 3; k++) db.box(0, 1.9 - 0.06 + (k - 1) * 0.5, 0.3, 1.8, 0.12, 0.08, 0xc9a75a, F.METAL);
    db.cyl(0, 1.9, 0.31, 0.35, 0.2, 10, 0x2a2d33, F.METAL, 'z');
    const g = new THREE.Group(), dm = new THREE.Mesh(db.build(), MAT.lite);
    dm.position.set(-1.9, 0, 0); // pivot on the hinge (east side seen from the corridor)
    g.add(dm);
    const [hx, hz] = ML(MSPOTS.vaultDoor[0] + 1.9, MSPOTS.vaultDoor[1]);
    g.position.set(hx, 0, hz);
    g.visible = false;
    scene.add(g);
    lv.vaultDoor = g;
  }
  return lv;
}

// ======================================================================== moving meshes
// the submarine: bow along local +z, waterline at y = 0
export function subMesh() {
  const b = new GeoBuilder();
  b.cyl(0, -0.6, -18, 2.7, 34, 16, HULL, F.METAL, 'z');
  b.cyl(0, -0.6, 16, 2.7, 6, 16, HULL, F.METAL, 'z', 0.5);
  b.cyl(0, -0.6, -25, 0.5, 7, 16, HULL, F.METAL, 'z', 2.7);
  b.box(0, 1.7, -2, 2.0, 0.35, 28, 0x2a2e33, F.METAL);
  b.taper(0, 1.9, 5, 2.0, 7.5, 4.4, 1.6, 6.0, HULL, F.METAL, 0.4);
  b.box(0, 4.6, 5.6, 7, 0.2, 1.6, HULL, F.METAL);
  b.cyl(0.3, 6.2, 6.4, 0.12, 2.2, 6, 0x3a3d42, F.METAL); b.cyl(-0.3, 6.2, 5.6, 0.1, 1.6, 6, 0x3a3d42, F.METAL);
  b.box(0, 6.25, 4.4, 0.9, 0.08, 0.9, 0x111111);
  b.box(0, -3.6, -23.4, 0.3, 6.4, 2.4, HULL, F.METAL); b.box(0, -0.65, -22.6, 7.4, 0.24, 1.8, HULL, F.METAL);
  b.box(0, 6.2, 8.6, 0.12, 0.12, 0.12, 0xff2020, F.EMIT); b.box(0, 6.2, 2.4, 0.12, 0.12, 0.12, 0x3dff8b, F.EMIT);
  for (const s of [-1, 1]) {
    b.push(new THREE.Matrix4().makeTranslation(s * 0.82, 0, 5.4).multiply(new THREE.Matrix4().makeRotationY(s * Math.PI / 2)));
    text(b, 'MORAY', 0, 3.7, 0, textPx('MORAY', 4, 0.5), 0xd8dce2, 255);
    b.pop();
  }
  return new THREE.Mesh(b.build(), MAT.lite);
}
// Andresk's supply boat (bow +z): a cabin aft, crates on the foredeck
export function supplyBoatMesh() {
  const b = new GeoBuilder();
  b.box(0, -1.2, -1, 5, 2.6, 16, 0xf2f2ee);
  b.hexa([[-2.5, -1.2, 7], [2.5, -1.2, 7], [0.2, -1.2, 11], [-0.2, -1.2, 11], [-2.5, 1.4, 7], [2.5, 1.4, 7], [0.2, 1.4, 12.6], [-0.2, 1.4, 12.6]], 0xf2f2ee);
  b.box(0, 0.4, -1, 5.06, 0.4, 16.06, 0xc8382c);
  b.box(0, 1.4, 0.5, 4.6, 0.06, 18, 0x8a7a60);
  b.box(0, 1.4, -5.5, 3.8, 2.6, 5, 0xf2f2ee); b.box(0, 3.0, -3.0, 3.8, 0.8, 0.06, 0x2a3a4a, F.GLASS); b.box(0, 4.0, -5.5, 4.2, 0.2, 5.6, 0x1d3f8a);
  b.box(0, 4.2, -6.6, 0.12, 2.2, 0.12, 0xdddddd, F.METAL); b.box(0, 6.3, -6.6, 0.2, 0.2, 0.2, 0xffffff, F.EMIT);
  for (const [x, z, h] of [[-1.2, 3, 2], [1.2, 3, 1], [-1.2, 5.4, 1], [1.2, 5.4, 2], [0, 7.4, 1]]) for (let k = 0; k < h; k++) b.box(x, 1.45 + k * 1.1, z, 1.1, 1.05, 1.1, 0x9a7a50);
  for (const s of [-1, 1]) {
    b.push(new THREE.Matrix4().makeTranslation(s * 2.54, 0, 2).multiply(new THREE.Matrix4().makeRotationY(s * Math.PI / 2)));
    text(b, 'MARISCO III', 0, -0.3, 0, textPx('MARISCO III', 6, 0.55), 0x1d3f8a, 255);
    b.pop();
  }
  return new THREE.Mesh(b.build(), MAT.lite);
}
// the getaway speedboat (bow +z)
export function speedBoatMesh() {
  const b = new GeoBuilder();
  b.box(0, -0.6, -0.6, 2.8, 1.4, 6.4, 0xf4f4f2);
  b.hexa([[-1.4, -0.6, 2.6], [1.4, -0.6, 2.6], [0.1, -0.2, 5.4], [-0.1, -0.2, 5.4], [-1.4, 0.8, 2.6], [1.4, 0.8, 2.6], [0.1, 0.8, 5.8], [-0.1, 0.8, 5.8]], 0xf4f4f2);
  b.box(0, 0.05, -0.6, 2.84, 0.25, 6.44, 0x14213d);
  b.box(0, 0.8, -0.6, 2.4, 0.06, 6, 0xc8b89a);
  b.box(0, 0.8, 0.9, 2.2, 0.9, 0.08, 0x9fc4d6, F.GLASS);
  for (const x of [-0.6, 0.6]) b.box(x, 0.86, -0.4, 0.8, 0.5, 0.8, 0xffffff);
  b.box(0, 0.86, -2.6, 2.2, 0.45, 0.8, 0xffffff);
  b.box(0, -0.6, -4.1, 0.6, 1.6, 0.6, 0x1a1a1a, F.METAL);
  return new THREE.Mesh(b.build(), MAT.lite);
}
// a loot pile on the vault shelves (cash, gold, bonds, diamonds)
export function lootMesh(kind) {
  const b = new GeoBuilder();
  if (kind === 'gold') for (let k = 0; k < 14; k++) b.box(-0.6 + (k % 4) * 0.4, 0.95 + Math.floor(k / 4) * 0.14, 0, 0.34, 0.13, 0.7, 0xffc93c, F.METAL);
  else if (kind === 'gems') { b.box(0, 0.95, 0, 1.2, 0.4, 0.8, 0x1a1a1a); b.box(0, 1.35, 0, 1.1, 0.06, 0.7, 0x9fe8ff, F.EMIT); }
  else if (kind === 'bonds') for (let k = 0; k < 5; k++) b.box(0, 0.95 + k * 0.2, 0, 1.3, 0.18, 0.8, 0xe8e2c8);
  else for (let k = 0; k < 12; k++) b.box(-0.5 + (k % 3) * 0.5, 0.95 + Math.floor(k / 3) * 0.2, 0, 0.46, 0.18, 0.8, 0x3a8a4a);
  return new THREE.Mesh(b.build(), MAT.lite);
}
