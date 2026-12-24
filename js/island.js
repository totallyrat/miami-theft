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
import { G, Rng } from './game.js';
import { GeoBuilder, F } from './models.js';
import { MAT } from './render.js';
import { PORT, ISLAND } from './map.js';
import { text, textPx } from './archi.js';
import { box, wall, sign } from './casinobh.js';
import * as FN from './furniture.js';
import * as K from './inkit.js';
import * as N from './nature.js';

const SANDC = 0xe8d39c, GRASS = 0x5f9649, PAVE = 0xd9d2c2, ASPH = 0x3d3c39, WOOD = 0x8a6a48;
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
// A black-and-white villa on a white-sand island: palms down the avenue from the dock, a pool terrace, a lily garden, a
// shark tank (Andresk's idea of a joke), a tennis court, the guards' quarters, two watchtowers and jungle in between.
// Where the guards walk (islandraid.js OUT_GUARDS) nothing solid may stand.
const BASALT = 0x3b3a40, TIMBER = 0xa06c42, SLAB = 0xf4f1ea, BRASS = 0xc9a75a, WARM = 0xffdca0, DKW = 0x4a2c1c;
export function buildIsland(city) {
  const I = ISLAND, H = I.house, r = new Rng(9077), PI = Math.PI, on = (b, x, y, z, a, fn) => FN.at(b, x, y, z, a, fn);
  const col = (x0, z0, x1, z1, h, k = 'wall') => city.collider(x0, z0, x1, z1, h, k);
  shoreline(city, I);
  dock(city, I);
  // ---- paths of big stone slabs with grass between them
  const path = (x0, z0, x1, z1, w) => { const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 60); for (let k = 0; k < n; k++) { const a = k / n, e = (k + 1) / n, X = (q) => x0 + (x1 - x0) * q, Z = (q) => z0 + (z1 - z0) * q; N.slabs(city.B(X((a + e) / 2), Z((a + e) / 2)), X(a), Z(a), X(e), Z(e), w, 0.04, 0xdcd3c0, k + x0); } };
  path(722, 1522, 722, 1644, 7); path(792, 1652, 835, 1652, 6); path(655, 1618, 718, 1618, 5); path(704, 1621, 704, 1690, 4.5); path(704, 1690, 704, 1735, 3); path(744, 1720, 744, 1752, 4); path(726, 1600, 742, 1604, 3);
  for (const [x, z] of [[717.4, 1534], [726.6, 1534], [717.4, 1566], [726.6, 1562], [717.4, 1606], [726.6, 1606], [717.4, 1630], [726.6, 1630], [701, 1640], [707, 1660], [701, 1680], [800, 1648.4], [814, 1655.6], [826, 1648.4], [676, 1615], [690, 1621.4], [741.5, 1734], [746.5, 1744]]) N.gardenLight(city.D(x, z), x, z);
  // the avenue: royal palms either side (set back where the patrol cuts across)
  for (const z of [1527, 1537, 1589.5, 1600, 1611, 1622, 1633]) for (const x of [714.2, 729.8]) if (!(x > 720 && z === 1537)) city.palmAt(x, z, 11 + (z % 3));
  for (const [x, z] of [[731, 1562], [712.6, 1562], [712.6, 1574]]) city.palmAt(x, z, 11);
  terrace(city, H); villa(city, H, on, col); garden(city, on, col); quarters(city, on, col); pad(city, I, on, col);
  for (const [tx, tz] of I.towers) tower(city, tx, tz, on);
  grotto(city, I);
  // ---- the shark tank: a round glass pool with a deck, east of the villa
  { const x = 815, z = 1690, b = city.B(x, z); K.disc(b, x, 0.03, z, 8.2, 0xa88860, F.WOOD, 48); for (let k = 0; k < 40; k++) { const a = k / 40 * PI * 2, e = (k + 1) / 40 * PI * 2, c = Math.cos(a), s = Math.sin(a), c1 = Math.cos(e), s1 = Math.sin(e), q = (R, y, u, v) => [x + u * R, y, z + v * R]; b.quad(q(6, 0, c, s), q(6, 1.1, c, s), q(6, 1.1, c1, s1), q(6, 0, c1, s1), k % 5 ? 0x2f8fb0 : BASALT, k % 5 ? F.GLASS : F.STONE); b.quad(q(5.7, 1.1, c, s), q(5.7, 1.1, c1, s1), q(6.15, 1.1, c1, s1), q(6.15, 1.1, c, s), SLAB); b.quad(q(6.15, 0.95, c, s), q(6.15, 1.1, c, s), q(6.15, 1.1, c1, s1), q(6.15, 0.95, c1, s1), SLAB); } K.disc(b, x, 0.98, z, 5.75, 0x1f7f9e, F.GLASS, 40); for (const [dx, dz, a] of [[-2, 1.5, 0.6], [2.4, -0.6, 2.6], [0.2, -3, 4.2]]) on(b, x + dx, 0.98, z + dz, a, () => { for (const s of [0, 1]) { const T = [[-0.45, 0, 0], [0.4, 0, 0], [-0.4, 0.7, 0]]; b.tri(...(s ? T : [T[0], T[2], T[1]]), 0x4a5560); } }); on(b, x, 0, z - 6.3, PI, () => { FN.rbox(b, -1.1, 0.3, 0.02, 1.1, 0.85, 0.08, 0.02, 0x8a2020); K.word(b, 'DO NOT FEED', 0, 0.48, 0.09, 1.9, 0.2, 0xffffff, false); }); col(x - 5.6, z - 5.6, x + 5.6, z + 5.6, 1.1); for (const [dx, dz] of [[-9.5, -6], [9.5, 6], [8, -8]]) N.agave(city.D(x, z), x + dx, z + dz, 1.5, dx); }
  // ---- the tennis court by the north shore
  { const x = 783, z = 1549, b = city.B(x, z); K.floor(b, x - 17, z - 8.5, x + 17, z + 8.5, 0.03, 0x2f6f8a, F.WALK); K.floor(b, x - 11.9, z - 5.5, x + 11.9, z + 5.5, 0.036, 0x3a8aa8, F.WALK); K.border(b, x - 11.9, z - 5.5, x + 11.9, z + 5.5, 0.07, 0xffffff, 255, 0.042); for (const s of [-1, 1]) { K.floor(b, x - 11.9, z + s * 4.12 - 0.04, x + 11.9, z + s * 4.12 + 0.04, 0.042, 0xffffff); K.floor(b, x + s * 6.4 - 0.04, z - 4.12, x + s * 6.4 + 0.04, z + 4.12, 0.042, 0xffffff); b.cyl(x, 0, z + s * 6.2, 0.05, 1.1, 10, 0x2a2622, F.METAL); } K.floor(b, x - 6.4, z - 0.04, x + 6.4, z + 0.04, 0.042, 0xffffff); for (let k = 0; k < 62; k++) b.boxMM(x - 0.008, 0.08, z - 6.2 + k * 0.2, x + 0.008, 1.0, z - 6.18 + k * 0.2, 0x1c1c20); for (let y = 0.1; y < 1; y += 0.15) b.boxMM(x - 0.008, y, z - 6.2, x + 0.008, y + 0.015, z + 6.2, 0x1c1c20); b.boxMM(x - 0.025, 0.98, z - 6.2, x + 0.025, 1.07, z + 6.2, 0xffffff); col(x - 0.1, z - 6.2, x + 0.1, z + 6.2, 1.07); for (const [dx, dz] of [[-16, -7.6], [16, -7.6], [-16, 7.6], [16, 7.6]]) { N.lantern(city.D(x, z), x + dx, z + dz, 5); col(x + dx - 0.15, z + dz - 0.15, x + dx + 0.15, z + dz + 0.15, 5, 'pole'); } on(b, x, 0, z + 7.6, PI, () => { FN.rbox(b, -1.6, 0.4, -0.25, 1.6, 0.5, 0.25, 0.03, TIMBER, F.WOOD); for (const s of [-1, 1]) b.boxMM(s * 1.3 - 0.05, 0, -0.2, s * 1.3 + 0.05, 0.4, 0.2, 0x2a2622, F.METAL); }); }
  // ---- the beaches: a bonfire in the south, parasols and a lifeguard hut in the north, driftwood, a wrecked boat
  { const b = city.B(704, 1770); for (let k = 0; k < 11; k++) N.rock(b, 704 + Math.cos(k * 0.571) * 1.3, 0.05, 1770 + Math.sin(k * 0.571) * 1.3, 0.34, 0.28, 0.34, k, 0x6d6860, 6, 4); for (let k = 0; k < 5; k++) on(b, 704, 0.1, 1770, k * 1.25, () => { b.push(new THREE.Matrix4().makeRotationX(0.9)); b.cyl(0, 0, -0.1, 0.09, 1.1, 7, 0x5a4030, F.WOOD); b.pop(); }); for (const [y, s, c] of [[0.25, 0.5, 0xff7a1a], [0.45, 0.34, 0xffb347], [0.75, 0.18, 0xffe9a0]]) b.sphere(704, y, 1770, s, s * 1.3, s, 9, 6, c, F.EMIT); for (const a of [0.4, 2.2, 4.1]) on(b, 704 + Math.sin(a) * 3.4, 0, 1770 + Math.cos(a) * 3.4, a + PI / 2, () => { b.cyl(-1.1, 0.26, 0, 0.26, 2.2, 9, 0x7a5a3e, F.WOOD, 'x'); }); }
  for (const [x, z, c] of [[748, 1525, 0xe0556a], [758, 1529, 0xf4f1ea], [768, 1532, 0x2f8fb0], [694, 1530, 0xf2b84a]]) { const b = city.D(x, z); parasol(b, x, z, c); for (const s of [-1, 1]) lounger(b, x + s * 1.3, z + 0.4, PI + s * 0.12, SLAB, c); }
  { const x = 822, z = 1590, b = city.B(x, z); on(b, x, 0, z, -PI / 2, () => { b.push(new THREE.Matrix4().makeRotationZ(0.28)); b.hexa([[-0.5, 0, -2.6], [0.5, 0, -2.6], [0.7, 0, 2.0], [-0.7, 0, 2.0], [-1.0, 0.85, -2.8], [1.0, 0.85, -2.8], [1.2, 0.85, 2.2], [-1.2, 0.85, 2.2]], 0x8a5a3a, F.WOOD, { topCol: 0x4a3424 }); for (const q of [-1.4, 0, 1.3]) b.boxMM(-1.05, 0.7, q - 0.15, 1.05, 0.76, q + 0.15, 0xb08a5a, F.WOOD); b.pop(); }); col(x - 2.8, z - 1.2, x + 2.4, z + 1.2, 0.9); }
  // ---- jungle: palms, bushes, agaves and boulders everywhere nothing else is
  const free = (x, z, m) => { const e = I.shore(z); if (z < I.z0 + 16 || z > I.z1 - 14 || x < e[0] + 7 + m || x > e[1] - 7 - m) return false; for (const [x0, z0, x1, z1] of KEEP) if (x > x0 - m && x < x1 + m && z > z0 - m && z < z1 + m) return false; for (const P of WALKS) for (let k = 0; k < P.length; k++) { const a = P[k], c = P[(k + 1) % P.length], dx = c[0] - a[0], dz = c[1] - a[1], q = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz))); if (Math.hypot(a[0] + dx * q - x, a[1] + dz * q - z) < 1.7 + m) return false; } return true; };
  const FLW = [0xff5a8a, 0xffb03a, 0xf4f1ea, 0xc04ad0]; let n = 0;
  for (let i = 0; i < 520 && n < 250; i++) {
    const z = r.range(I.z0 + 16, I.z1 - 14), e = I.shore(z), x = r.range(e[0] + 7, e[1] - 7), k = r.range(0, 1), b = city.D(x, z), s = i * 1.37;
    if (k < 0.42) { if (free(x, z, 0.4)) { city.palmAt(x, z, r.range(7, 13)); if (r.chance(0.5)) N.agave(b, x + 1, z + 0.5, 0.9, s); n++; } }
    else if (k < 0.72) { const q = r.range(1.1, 1.9); if (free(x, z, q)) { N.bush(b, x, z, q, s, r.chance(0.4) ? r.pick(FLW) : 0); col(x - q * 0.8, z - q * 0.8, x + q * 0.8, z + q * 0.8, q * 1.05); n++; } }
    else if (k < 0.92) { if (free(x, z, 0.6)) { N.agave(b, x, z, r.range(0.9, 1.7), s, r.pick([0x5d8f6a, 0x6fa05a, 0x8a9a4a, 0xa04a5a])); n++; } }
    else { const q = r.range(0.9, 2.1); if (free(x, z, q)) { N.rock(b, x, q * 0.3, z, q, q * 0.75, q * 0.85, s); col(x - q * 0.75, z - q * 0.65, x + q * 0.75, z + q * 0.65, q); n++; } }
  }
}
// nothing grows here: x0, z0, x1, z1 (+ the guards' routes, as polylines)
const KEEP = [[708, 1510, 736, 1648], [706, 1640, 796, 1726], [832, 1638, 862, 1668], [788, 1646, 842, 1658], [800, 1674, 830, 1706], [764, 1538, 802, 1560], [742, 1598, 802, 1632], [658, 1676, 712, 1754], [610, 1596, 666, 1640], [650, 1612, 720, 1625], [698, 1618, 710, 1740], [732, 1752, 756, 1776], [662, 1534, 674, 1546], [810, 1758, 822, 1770], [698, 1764, 710, 1776], [816, 1585, 828, 1595], [738, 1716, 750, 1756]];
const WALKS = [[[716, 1532], [740, 1562], [716, 1592]], [[832, 1600], [856, 1640], [832, 1704]], [[664, 1630], [700, 1630], [700, 1664]], [[690, 1760], [760, 1758], [800, 1738]], [[742, 1600], [800, 1600], [800, 1630], [742, 1630]]];

function parasol(b, x, z, c, h = 2.7, R = 1.7) { b.cyl(x, 0, z, 0.24, 0.08, 14, 0x3a3a40, F.STONE); b.cyl(x, 0.08, z, 0.035, h, 8, 0xe9e2d6); for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2, e = (k + 1) / 12 * Math.PI * 2, p = [x + Math.cos(a) * R, h - 0.42, z + Math.sin(a) * R], q = [x + Math.cos(e) * R, h - 0.42, z + Math.sin(e) * R], t = [x, h + 0.12, z], cc = k % 2 ? c : 0xffffff; b.tri(p, t, q, cc, F.CLOTH); b.tri(q, t, p, K.shade(cc, 0.75), F.CLOTH); } }
function lounger(b, x, z, a, c = 0xf4f1ea, p = 0xe0b45e) { FN.at(b, x, 0, z, a, () => { FN.rbox(b, -0.36, 0.26, -0.9, 0.36, 0.33, 0.95, 0.02, TIMBER, F.WOOD); for (const s of [-1, 1]) for (const t of [-0.75, 0.8]) b.boxMM(s * 0.32 - 0.03, 0, t - 0.03, s * 0.32 + 0.03, 0.27, t + 0.03, TIMBER, F.WOOD); FN.rbox(b, -0.33, 0.33, -0.25, 0.33, 0.44, 0.92, 0.04, c, F.CLOTH); b.push(new THREE.Matrix4().makeTranslation(0, 0.36, -0.25).multiply(new THREE.Matrix4().makeRotationX(0.75))); FN.rbox(b, -0.33, -0.02, -0.75, 0.33, 0.1, 0.02, 0.04, c, F.CLOTH); FN.rbox(b, -0.24, 0.1, -0.68, 0.24, 0.17, -0.42, 0.03, p, F.CLOTH); b.pop(); }); }
const fireBowl = (b, x, z) => { b.taper(x, 0, z, 0.5, 0.5, 0.7, 0.7, 0.7, BASALT, F.STONE); b.cyl(x, 0.7, z, 0.42, 0.22, 24, 0x2a2622, F.METAL, 'y', 0.62); b.cyl(x, 0.9, z, 0.56, 0.02, 24, 0xff7a1a, F.EMIT); for (const [dx, dz, h, c] of [[0, 0, 0.75, 0xffd27a], [0.2, 0.1, 0.5, 0xffa040], [-0.2, 0.08, 0.55, 0xffa040], [0.02, -0.2, 0.45, 0xff7a1a]]) b.sphere(x + dx, 0.95, z + dz, 0.14, h, 0.14, 8, 6, c, F.EMIT); };

// the sand, the grass on top of it and the slope that runs out under the water
function shoreline(city, I) {
  const S = 4, wob = (z, k) => 11 + Math.sin(z * 0.11 + k) * 2.6 + Math.sin(z * 0.27 + k * 3) * 1.7, tile = (za, zb, xa0, xa1, xb0, xb1, y, c, f) => { const n = Math.max(1, Math.ceil((xa1 - xa0) / 50)); for (let k = 0; k < n; k++) { const L = (p, q, u) => p + (q - p) * u, a = k / n, e = (k + 1) / n, A = L(xa0, xa1, a), B = L(xa0, xa1, e), C = L(xb0, xb1, e), D = L(xb0, xb1, a); city.B((A + C) / 2, (za + zb) / 2).quad([D, y, zb], [C, y, zb], [B, y, za], [A, y, za], c, f); } };
  for (let z = I.z0; z < I.z1; z += S) {
    const z1 = Math.min(I.z1, z + S), a = I.shore(z), b = I.shore(z1); tile(z, z1, a[0], a[1], b[0], b[1], 0, SANDC, F.SAND);
    if (z > I.z0 + 11 && z1 < I.z1 - 10) { const cap = Math.max(0, 1 - Math.min(z - I.z0 - 11, I.z1 - 10 - z1) / 14) ** 2 * 34, g = (e, q) => [e[0] + wob(q, 1) + cap, e[1] - wob(q, 5) - cap], ga = g(a, z), gb = g(b, z1); if (ga[1] - ga[0] > 4 && gb[1] - gb[0] > 4) tile(z, z1, ga[0], ga[1], gb[0], gb[1], 0.02, GRASS, F.GRASS); }
  }
  const P = []; for (let z = I.z0; z < I.z1; z += 5) P.push([I.shore(z)[1], z]); P.push([I.shore(I.z1)[1], I.z1]); for (let z = I.z1; z > I.z0; z -= 5) P.push([I.shore(z)[0], z]); P.push([I.shore(I.z0)[0], I.z0]);
  const n = P.length, NR = P.map((p, i) => { const a = P[(i + n - 2) % n], e = P[(i + 2) % n], dx = e[0] - a[0], dz = e[1] - a[1], l = Math.hypot(dx, dz) || 1; return [dz / l, -dx / l]; }), RG = [[0, 0, SANDC], [3.5, -0.4, SANDC], [8, -1.14, 0xd6bf86], [16, -2.2, 0xc4ac74], [30, -3.6, 0x9a9468]];
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; for (let k = 0; k < 4; k++) { const [d0, y0] = RG[k], [d1, y1, c] = RG[k + 1], q = (m, d, y) => [P[m][0] + NR[m][0] * d, y, P[m][1] + NR[m][1] * d]; upQuad(city.B(P[i][0], P[i][1]), q(i, d0, y0), q(j, d0, y0), q(j, d1, y1), q(i, d1, y1), c, F.SAND); } }
  // rocks along the water's edge, here and there
  for (let i = 3; i < n; i += 5) { const [x, z] = P[i], q = 0.8 + ((i * 7) % 5) * 0.35; if (Math.abs(x - 722) < 22 && z < 1545) continue; if (x < 670 && Math.abs(z - 1618) < 26) continue; N.rock(city.B(x, z), x + NR[i][0] * 8, -0.7, z + NR[i][1] * 8, q * 1.5, q, q * 1.2, i, 0x66615a); if (i % 3 === 0) N.rock(city.B(x, z), x + NR[i][0] * 9 + 2, -0.8, z + NR[i][1] * 9 + 1.4, q, q * 0.7, q, i + 40, 0x736d64); }
}

// the dock: heavy planks on piles, rope between the posts, lanterns, and the arrival gate at the land end
function dock(city, I) {
  const D = I.dock, b = city.B((D.x0 + D.x1) / 2, (D.z0 + D.z1) / 2), PI = Math.PI;
  for (let z = D.z0, k = 0; z < D.z1 + 3; z += 0.5, k++) b.boxMM(D.x0 + (k % 3) * 0.05, -0.12, z + 0.02, D.x1 - (k % 2) * 0.06, 0.05, z + 0.48, K.shade(WOOD, 0.88 + ((k * 7) % 5) * 0.06), F.WOOD);
  for (const x of [D.x0 + 0.1, D.x1 - 0.1]) { b.boxMM(x - 0.16, -0.5, D.z0, x + 0.16, -0.12, D.z1, 0x5a4432, F.WOOD); let last = null; for (let z = D.z0 + 1; z < D.z1; z += 6) { b.cyl(x, -4, z, 0.26, 5.1, 12, 0x5a4432, F.WOOD); b.cyl(x, 1.02, z, 0.28, 0.08, 12, BRASS, F.METAL); if (last !== null && !(x < 720 && z > 1481 && z < 1494)) for (let q = 0; q < 6; q++) { const u = q / 6, v = (q + 1) / 6, y = (s) => 0.85 - Math.sin(s * PI) * 0.28; b.push(new THREE.Matrix4().makeTranslation(x, y(u), last + 6 * u).multiply(new THREE.Matrix4().makeRotationX(-Math.atan2(y(v) - y(u), 1)))); b.cyl(0, 0, 0, 0.03, 1.04, 6, 0xd9c79a, F.CLOTH, 'z'); b.pop(); } last = z; } }
  for (const z of [D.z0 + 1.2, D.z0 + 19, D.z0 + 37]) for (const x of [D.x0 + 0.6, D.x1 - 0.6]) { N.lantern(city.D(x, z), x, z, 3); city.collider(x - 0.15, z - 0.15, x + 0.15, z + 0.15, 3, 'pole'); }
  // the arrival gate: two basalt pylons, a timber beam with the name in brass
  const g = city.B(722, 1524); for (const s of [-1, 1]) { const x = 722 + s * 6.4; FN.rbox(g, x - 0.8, 0, 1523.4, x + 0.8, 5.4, 1524.8, 0.06, BASALT, F.STONE); g.boxMM(x - 0.84, 4.9, 1523.36, x + 0.84, 5.0, 1524.84, BRASS, F.METAL); g.boxMM(x - 0.05, 0.6, 1523.36, x + 0.05, 4.6, 1523.42, WARM, F.EMIT); city.collider(x - 0.8, 1523.4, x + 0.8, 1524.8, 5.4); fireBowl(g, x + s * 1.9, 1523.4); city.collider(x + s * 1.9 - 0.4, 1523, x + s * 1.9 + 0.4, 1523.8, 0.9); }
  FN.rbox(g, 722 - 8, 5.4, 1523.5, 722 + 8, 6.1, 1524.7, 0.05, TIMBER, F.WOOD); K.onWall(g, 722, 1523.45, PI, () => { K.word(g, 'CAYO NEGRO', 0, 4.55, 0, 8.6, 0.72, WARM, true, 2); for (const s of [-1, 1]) for (const q of [1.4, 3.6]) g.boxMM(s * q - 0.012, 5.2, -0.05, s * q + 0.012, 5.4, -0.03, 0x2a2622, F.METAL); });
  for (const [x, z, h] of [[709, 1528, 2], [711.5, 1528, 1], [709, 1531, 1], [733, 1530, 2], [735.5, 1533, 1]]) { const cb = city.D(x, z); for (let k = 0; k < h; k++) K.crate(cb, x, k * 1.3, z, 0, 1.3, 1.25, 1.3, k ? 0xb08a5a : 0x9a7a50); city.collider(x - 0.65, z - 0.65, x + 0.65, z + 0.65, h * 1.3, 'container'); }
}

// the pool terrace in front of the villa
function terrace(city, H) {
  const b = city.B(752, 1660), PI = Math.PI, X0 = H.x0, X1 = H.x1, Z0 = 1644, Z1 = H.z0;
  for (let i = 0; i < 20; i++) for (let j = 0; j < 8; j++) { const x = X0 + i * 4, z = Z0 + j * 4; b.quad([x + 0.03, 0.05, z + 3.97], [x + 3.97, 0.05, z + 3.97], [x + 3.97, 0.05, z + 0.03], [x + 0.03, 0.05, z + 0.03], K.shade(0xe6dfd0, 0.94 + ((i * 5 + j * 3) % 7) * 0.02), F.STONE); } b.quad([X0, 0.035, Z1], [X1, 0.035, Z1], [X1, 0.035, Z0], [X0, 0.035, Z0], 0x8a8478, F.STONE);
  // the pool: dark tile edge, lit water with lane shimmer, steps at one end, a black sheer-descent wall behind it
  b.boxMM(734, 0.03, 1652, 770, 0.07, 1667, 0x27a7cc, F.GLASS); K.border(b, 733.2, 1651.2, 770.8, 1667.8, 0.8, 0x2a2a30, F.STONE, 0.075); K.border(b, 733.95, 1651.95, 770.05, 1667.05, 0.12, 0x9ff0ff, F.EMIT, 0.078); for (let k = 0; k < 4; k++) K.floor(b, 734 + k * 0.7, 1652.1, 734.6 + k * 0.7, 1666.9, 0.074, [0xbfeef6, 0x8fdcec, 0x66cade, 0x45b8d4][k], F.GLASS); for (let i = 0; i < 22; i++) { const x = 738 + (i * 13.7) % 31, z = 1653 + (i * 5.3) % 13; b.boxMM(x, 0.071, z, x + 1.4, 0.073, z + 0.06, 0xd9fbff, F.EMIT); }
  // loungers and parasols on the house side, two cabanas with curtains, an outdoor bar
  for (const x of [738, 744, 750.5, 758, 764]) lounger(b, x, 1670.6, PI, SLAB, 0x2f8fb0); for (const x of [741, 761]) parasol(b, x, 1671.4, 0x2a2a30, 2.8, 1.9);
  for (const [cx, cz] of [[722, 1660], [782, 1660]]) { for (const s of [-1, 1]) for (const t of [-1, 1]) { b.boxMM(cx + s * 2.1 - 0.08, 0, cz + t * 2.1 - 0.08, cx + s * 2.1 + 0.08, 2.9, cz + t * 2.1 + 0.08, TIMBER, F.WOOD); city.collider(cx + s * 2.1 - 0.12, cz + t * 2.1 - 0.12, cx + s * 2.1 + 0.12, cz + t * 2.1 + 0.12, 2.9, 'pole'); for (let k = 0; k < 4; k++) b.cyl(cx + s * (1.95 - k * 0.15), 0.1, cz + t * 2.08, 0.08, 2.75, 7, k % 2 ? 0xffffff : 0xece4d6, F.CLOTH); } b.boxMM(cx - 2.4, 2.9, cz - 2.4, cx + 2.4, 3.05, cz + 2.4, SLAB, 255, { bottom: true }); for (let k = 0; k < 9; k++) b.boxMM(cx - 2.2 + k * 0.52, 2.78, cz - 2.2, cx - 2.12 + k * 0.52, 2.9, cz + 2.2, TIMBER, F.WOOD, { bottom: true }); FN.rbox(b, cx - 1.6, 0.05, cz - 1.0, cx + 1.6, 0.42, cz + 1.2, 0.06, TIMBER, F.WOOD); FN.rbox(b, cx - 1.55, 0.42, cz - 0.95, cx + 1.55, 0.6, cz + 1.15, 0.07, 0xf4efe4, F.CLOTH); for (let k = 0; k < 4; k++) FN.rbox(b, cx - 1.45 + k * 0.74, 0.6, cz + 0.75, cx - 0.8 + k * 0.74, 0.98, cz + 1.05, 0.08, k % 2 ? 0x2f8fb0 : 0xe0b45e, F.CLOTH); city.collider(cx - 1.6, cz - 1.0, cx + 1.6, cz + 1.2, 0.6); }
  // hedges in basalt planters: cover along the edges
  for (const [x0, z0, x1, z1] of [[X0, 1644, X0 + 1.2, 1656], [X0, 1664, X0 + 1.2, 1674], [X1 - 1.2, 1658, X1, 1668], [X0, 1644, 717, 1645.2], [727, 1644, 744, 1645.2], [760, 1644, X1, 1645.2]]) { FN.rbox(b, x0, 0, z0, x1, 0.5, z1, 0.03, BASALT, F.STONE); N.hedge(b, x0 + 0.08, z0 + 0.08, x1 - 0.08, z1 - 0.08, 1.3); city.collider(x0, z0, x1, z1, 1.3, 'wall'); }
  for (const x of [744.4, 759.6]) { fireBowl(b, x, 1649.6); city.collider(x - 0.5, 1649.1, x + 0.5, 1650.1, 0.95); }
}

function villa(city, H, on, col) {
  const PI = Math.PI, b = city.B(752, 1696), mx = H.front[0], GL = F.CURTAIN + 3, W = (H.x1 - H.x0) / 2;
  col(H.x0, H.z0, H.x1, H.z1, 9);
  on(b, mx, 0, H.z0, 0, () => { // 0,0 = the middle of the front wall; the house runs back along +z, the pool is at -z
    const D = H.z1 - H.z0;
    // ground floor: white render, basalt blades, glass from the floor to the slab
    b.boxMM(-W, 0, 0, W, 4.3, D, SLAB, F.STUCCO); for (const s of [-1, 1]) for (let k = 0; k < 4; k++) { const x0 = s > 0 ? 6 + k * 8.4 : -6 - (k + 1) * 8.4, x1 = x0 + 7.6; b.boxMM(x0, 0.12, -0.08, x1, 4.1, 0.02, 0x8fb0be, GL); for (let q = 1; q < 4; q++) b.boxMM(x0 + q * 1.9 - 0.03, 0.12, -0.13, x0 + q * 1.9 + 0.03, 4.1, 0, 0x24222a, F.METAL); FN.rbox(b, x0 - 0.7, 0, -0.55, x0 - 0.1, 4.2, 0.1, 0.03, BASALT, F.STONE); b.boxMM(x0 - 0.42, 0.3, -0.58, x0 - 0.38, 3.9, -0.55, WARM, F.EMIT); }
    // the portal: black stone, the big timber doors, the name in brass light
    for (const s of [-1, 1]) FN.rbox(b, s * 3.6 - 1.5, 0, -0.75, s * 3.6 + 1.5, 4.9, 0.2, 0.05, BASALT, F.STONE); FN.rbox(b, -2.2, 3.5, -0.75, 2.2, 4.9, 0.2, 0.04, BASALT, F.STONE); K.onWall(b, 0, -0.04, PI, () => { b.boxMM(-2.1, 0, -0.04, 2.1, 3.5, 0.01, 0x17151a); K.doorSet(b, { w: 3.6, h: 3.3, n: 2, col: DKW, frame: BRASS, panels: true }); }); K.onWall(b, 0, -0.76, PI, () => { K.word(b, 'CASA NEGRA', 0, 3.6, 0, 5.4, 0.5, WARM, true, 2); }); for (const s of [-1, 1]) { fireBowl(b, s * 6.6, -2.0); N.agave(b, s * 4.0, -1.5, 1.3, s); }
    K.floor(b, -5.2, -3.2, 5.2, -0.6, 0.07, 0x3a383e, F.STONE); K.border(b, -5.2, -3.2, 5.2, -0.6, 0.06, BRASS, F.METAL, 0.075);
    // the balcony slab with a timber underside and a rail of steel rods
    b.boxMM(-W - 0.6, 4.2, -1.8, W + 0.6, 4.55, 6.2, SLAB, F.STUCCO); b.quad([-W - 0.5, 4.19, -1.7], [W + 0.5, 4.19, -1.7], [W + 0.5, 4.19, 0], [-W - 0.5, 4.19, 0], TIMBER, F.WOOD); b.boxMM(-W - 0.5, 4.16, -1.74, W + 0.5, 4.2, -1.68, WARM, F.EMIT, { bottom: true }); for (const y of [4.8, 5.05, 5.3]) b.boxMM(-W - 0.4, y, -1.62, W + 0.4, y + 0.025, -1.6, 0xb9bec4, F.METAL); FN.rbox(b, -W - 0.45, 5.54, -1.68, W + 0.45, 5.62, -1.52, 0.02, TIMBER, F.WOOD); for (let x = -W; x <= W; x += 3.2) b.boxMM(x - 0.03, 4.55, -1.65, x + 0.03, 5.55, -1.57, 0x24222a, F.METAL);
    // upstairs: glass behind sliding timber screens, under a deep floating roof
    b.boxMM(-34, 4.55, 6, 34, 8.6, D, SLAB, F.STUCCO); b.boxMM(-33.4, 4.6, 5.92, 33.4, 8.5, 6.02, 0x8fb0be, GL); for (let k = 0; k < 11; k++) { const x0 = -33 + k * 6.05; b.boxMM(x0 - 0.05, 4.55, 5.8, x0 + 0.05, 8.6, 6, 0x24222a, F.METAL); if (k % 3 !== 1 && k !== 5 && k < 10) for (let q = 0; q < 14; q++) b.boxMM(x0 + 0.3 + q * 0.2, 4.6, 5.62, x0 + 0.4 + q * 0.2, 8.5, 5.74, K.shade(TIMBER, 0.92 + (q % 3) * 0.07), F.WOOD); }
    b.taper(0, 8.6, 20.4, 78, 43.4, 0.55, 76, 41.4, SLAB, F.STUCCO); b.quad([-39, 8.59, -1.3], [39, 8.59, -1.3], [39, 8.59, 6], [-39, 8.59, 6], TIMBER, F.WOOD); for (let x = -36; x <= 36; x += 4) { b.cyl(x, 8.55, 2.2, 0.12, 0.04, 14, BRASS, F.METAL); b.cyl(x, 8.54, 2.2, 0.09, 0.01, 14, 0xfff1d0, F.EMIT); } for (const s of [-1, 1]) for (const z of [0.6]) { b.cyl(s * 36.5, 4.55, z, 0.16, 4.05, 16, 0x24222a, F.METAL); }
    // the lookout on top: basalt, glass all round, its own roof; solar panels and a dish beside it
    b.boxMM(14, 9.1, 14, 34, 12.5, 33, BASALT, F.STONE); b.boxMM(15, 9.9, 13.93, 33, 12.1, 14.02, 0x8fb0be, GL); b.boxMM(13.93, 9.9, 15, 14.02, 12.1, 32, 0x8fb0be, GL); b.boxMM(33.98, 9.9, 15, 34.07, 12.1, 32, 0x8fb0be, GL); b.taper(24, 12.5, 23.5, 23, 22, 0.4, 22, 21, SLAB, F.STUCCO); b.boxMM(12.6, 12.44, 12.6, 35.4, 12.5, 12.7, WARM, F.EMIT, { bottom: true });
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) on(b, -30 + i * 5.4, 9.15, 14 + j * 6, 0, () => { b.push(new THREE.Matrix4().makeTranslation(0, 0.5, 0).multiply(new THREE.Matrix4().makeRotationX(-0.35))); FN.rbox(b, -2.4, 0, -1.6, 2.4, 0.08, 1.6, 0.02, 0x1b2f55, F.GLASS); for (let q = -2; q <= 2; q++) b.boxMM(q - 0.012, 0.08, -1.58, q + 0.012, 0.09, 1.58, 0xc3c8ce, F.METAL); b.pop(); }); on(b, 6, 9.15, 24, 2.4, () => { b.cyl(0, 0, 0, 0.16, 1.8, 12, 0xc3c8ce, F.METAL); b.push(new THREE.Matrix4().makeTranslation(0, 2.1, 0).multiply(new THREE.Matrix4().makeRotationX(0.8))); b.cyl(0, 0, 0, 0.5, 0.5, 28, 0xf4f1ea, 255, 'y', 1.7); b.cyl(0, 0.45, 0, 0.04, 1.1, 8, 0xc3c8ce, F.METAL); b.pop(); });
    // the sides: basalt cladding, slit windows, climbers; the kitchen door on the east
    for (const s of [-1, 1]) K.onWall(b, s * W, D / 2, s * PI / 2, () => { for (const [x0, x1] of [[-19.6, -13], [-3, 4], [12, 19.6]]) { for (let y = 0; y < 4; y += 0.5) for (let x = x0, k = 0; x < x1 - 0.1; x += 1.1, k++) FN.rbox(b, x + ((y * 2) % 2) * 0.1, y + 0.02, 0, Math.min(x1, x + 1.08), y + 0.48, 0.1 + ((k + y * 2) % 3) * 0.025, 0.02, K.shade(BASALT, 0.9 + ((k * 3 + y * 4) % 5) * 0.07), F.STONE); } for (const x of [-11, -5, 6, 10]) if (s < 0 || x !== 6) { b.boxMM(x - 0.5, 0.8, 0, x + 0.5, 3.8, 0.05, 0x8fb0be, GL); b.boxMM(x - 0.58, 0.72, 0, x + 0.58, 0.8, 0.14, 0x24222a, F.METAL); } }); K.onWall(b, W, 14, PI / 2, () => { K.doorSet(b, { w: 1.5, h: 2.4, n: 1, col: 0x6a7078, frame: 0x24222a, win: true }); FN.rbox(b, -1.5, 2.75, 0, 1.5, 2.88, 1.5, 0.03, 0x24222a, F.METAL); b.boxMM(-0.5, 2.72, 0.5, 0.5, 2.75, 0.8, WARM, F.EMIT, { bottom: true }); K.plate(b, 'KITCHEN', 2.44, 1.1, 0.22, 0xffffff, 0x24222a); for (const x of [2.6, 3.5]) { FN.rbox(b, x - 0.38, 0.05, 0.1, x + 0.38, 1.05, 0.85, 0.05, x > 3 ? 0x3a5a3a : 0x2a2a30); b.boxMM(x - 0.4, 1.05, 0.08, x + 0.4, 1.1, 0.9, 0x24222a); } });
    K.onWall(b, -W, 26, -PI / 2, () => N.climber(b, 9, 4, 5, 0xff5a8a));
    // the back: glass and a pergola with a long table under it
    K.onWall(b, 0, D, 0, () => { for (let k = 0; k < 8; k++) { const x0 = -31 + k * 7.8; b.boxMM(x0 + 0.5, 5.3, 0, x0 + 6.9, 7.9, 0.05, 0x8fb0be, GL); b.boxMM(x0 + 0.4, 5.2, 0, x0 + 7, 5.3, 0.2, 0x24222a, F.METAL); if (k % 2) for (let q = 0; q < 12; q++) b.boxMM(x0 + 0.6 + q * 0.2, 5.3, 0.08, x0 + 0.7 + q * 0.2, 7.9, 0.16, TIMBER, F.WOOD); } for (let k = 0; k < 6; k++) { const x0 = -24 + k * 8; b.boxMM(x0 + 0.3, 0.12, 0, x0 + 7.7, 3.9, 0.08, 0x8fb0be, GL); for (let q = 1; q < 4; q++) b.boxMM(x0 + 0.3 + q * 1.85 - 0.03, 0.12, 0.08, x0 + 0.3 + q * 1.85 + 0.03, 3.9, 0.13, 0x24222a, F.METAL); } for (let x = -24; x <= 24; x += 1.2) b.boxMM(x - 0.06, 3.6, 0, x + 0.06, 3.85, 6.4, TIMBER, F.WOOD, { bottom: true }); for (const z of [5.6]) b.boxMM(-24.4, 3.35, z - 0.12, 24.4, 3.6, z + 0.12, DKW, F.WOOD, { bottom: true }); for (let x = -24; x <= 24; x += 12) b.boxMM(x - 0.13, 0, 5.47, x + 0.13, 3.35, 5.73, DKW, F.WOOD); K.floor(b, -25, 0, 25, 7, 0.05, 0xe6dfd0, F.STONE); FN.table(b, -14, 0.05, 3, 0, { w: 6, d: 1.2, col: TIMBER }); for (let k = 0; k < 6; k++) for (const s of [-1, 1]) FN.chair(b, -16.4 + k * 0.96, 0.05, 3 + s * 0.95, s > 0 ? PI : 0, 0x2f8fb0, 0x24222a); FN.sofa(b, 14, 0.05, 1.6, 0, { w: 4.4, col: 0xf0e9dc, pillow: 0x2f8fb0 }); FN.table(b, 14, 0.05, 3.4, 0, { w: 1.8, d: 0.9, h: 0.36, col: TIMBER }); });
  });
  for (let x = 728; x <= 776; x += 12) col(x - 0.15, H.z1 + 5.45, x + 0.15, H.z1 + 5.75, 3.4, 'pole'); col(735, H.z1 + 1.9, 741, H.z1 + 4.1, 0.8); col(763.7, H.z1 + 1, 768.3, H.z1 + 2.2, 0.8);
  for (const s of [-1, 1]) { col(mx + s * 6.6 - 0.5, H.z0 - 2.5, mx + s * 6.6 + 0.5, H.z0 - 1.5, 0.95); }
}

// the lily garden in the middle of the island: a round pond with a gold statue of himself in it
function garden(city, on, col) {
  const x = 771, z = 1615, b = city.B(x, z), d = city.D(x, z), PI = Math.PI;
  K.disc(b, x, 0.03, z, 10.6, 0xdcd3c0, F.STONE, 56); K.disc(b, x, 0.034, z, 9.4, 0xc9bfa9, F.STONE, 56); for (let k = 0; k < 44; k++) { const a = k / 44 * PI * 2, e = (k + 1) / 44 * PI * 2, p = (R, y, q) => [x + Math.cos(q) * R, y, z + Math.sin(q) * R]; b.quad(p(7, 0, a), p(7, 0.55, a), p(7, 0.55, e), p(7, 0, e), BASALT, F.STONE); b.quad(p(6.3, 0.55, a), p(6.3, 0.55, e), p(7.08, 0.55, e), p(7.08, 0.55, a), 0x4a484f, F.STONE); } K.disc(b, x, 0.42, z, 6.35, 0x1f6a72, F.GLASS, 44);
  for (let k = 0; k < 22; k++) { const a = k * 2.4, R = 2.4 + (k * 1.7) % 3.6, s = 0.32 + (k % 4) * 0.08; b.cyl(x + Math.cos(a) * R, 0.43, z + Math.sin(a) * R, s, 0.012, 12, k % 3 ? 0x4c8a3c : 0x6aa04a, F.LEAF); if (k % 4 === 0) for (let q = 0; q < 6; q++) b.sphere(x + Math.cos(a) * R + Math.cos(q) * 0.1, 0.52, z + Math.sin(a) * R + Math.sin(q) * 0.1, 0.07, 0.1, 0.07, 6, 4, k % 8 ? 0xffffff : 0xff9ac0); }
  on(b, x, 0, z, PI, () => { b.taper(0, 0.4, 0, 1.7, 1.7, 1.5, 1.3, 1.3, BASALT, F.STONE); FN.rbox(b, -0.75, 1.9, -0.75, 0.75, 2.05, 0.75, 0.04, BRASS, F.METAL); K.word(b, 'ME', 0, 1.0, 0.8, 0.7, 0.36, BRASS, false, 2); const G = 0xd9a93a, M = F.METAL; for (const s of [-1, 1]) { b.cyl(s * 0.17, 2.05, 0, 0.14, 1.0, 12, G, M, 'y', 0.17); b.boxMM(s * 0.17 - 0.12, 2.05, -0.12, s * 0.17 + 0.12, 2.16, 0.3, G, M); } b.taper(0, 3.0, 0, 0.6, 0.36, 0.95, 0.82, 0.42, G, M); b.sphere(0, 3.9, 0, 0.42, 0.16, 0.22, 14, 8, G, M); b.cyl(0, 3.95, 0, 0.1, 0.2, 10, G, M); b.sphere(0, 4.35, 0.02, 0.2, 0.26, 0.22, 16, 12, G, M); b.push(new THREE.Matrix4().makeTranslation(0.42, 3.86, 0).multiply(new THREE.Matrix4().makeRotationX(1.25))); b.cyl(0, 0, 0, 0.1, 0.9, 10, G, M, 'y', 0.07); b.sphere(0, 0.95, 0, 0.1, 0.12, 0.08, 8, 6, G, M); b.pop(); b.push(new THREE.Matrix4().makeTranslation(-0.42, 3.86, 0).multiply(new THREE.Matrix4().makeRotationZ(PI - 0.35))); b.cyl(0, 0, 0, 0.1, 0.55, 10, G, M); b.pop(); b.push(new THREE.Matrix4().makeTranslation(-0.6, 3.34, 0).multiply(new THREE.Matrix4().makeRotationZ(-PI / 2 - 0.6))); b.cyl(0, 0, 0, 0.09, 0.5, 10, G, M, 'y', 0.07); b.pop(); });
  col(x - 6.4, z - 6.4, x + 6.4, z + 6.4, 0.55); col(x - 0.9, z - 0.9, x + 0.9, z + 0.9, 4);
  // benches on the ring, flower beds outside it, lanterns at the corners
  for (const a of [0, PI / 2, PI, PI * 1.5]) on(d, x + Math.sin(a) * 8.9, 0, z + Math.cos(a) * 8.9, a + PI, () => { FN.rbox(d, -1, 0.4, -0.25, 1, 0.48, 0.25, 0.03, TIMBER, F.WOOD); for (const s of [-1, 1]) FN.rbox(d, s * 0.75 - 0.12, 0, -0.22, s * 0.75 + 0.12, 0.4, 0.22, 0.03, BASALT, F.STONE); });
  for (let k = 0; k < 12; k++) { const a = k / 12 * PI * 2 + 0.26, R = 12.2; if (Math.abs(Math.sin(a)) > 0.93 || Math.abs(Math.cos(a)) > 0.97) continue; N.bush(d, x + Math.cos(a) * R, z + Math.sin(a) * R * 0.92, 0.95, k, [0xff5a8a, 0xffb03a, 0xf4f1ea][k % 3]); }
  for (const [dx, dz] of [[-15, -10], [15, -10], [-15, 10], [15, 10]]) { N.lantern(d, x + dx, z + dz); col(x + dx - 0.15, z + dz - 0.15, x + dx + 0.15, z + dz + 0.15, 3.4, 'pole'); }
}

// where the guards live: a corrugated half-round barracks, sandbags, camouflage nets, the generator, the radio mast
function quarters(city, on, col) {
  const b = city.B(679, 1696), PI = Math.PI, OL = 0x7a8060, d = city.D(679, 1690);
  K.floor(b, 660, 1684.5, 698, 1688, 0.035, 0xa8a49a, F.WALK); col(664, 1688, 694, 1704, 3.7);
  for (let k = 0; k < 16; k++) { const a = k / 16 * PI, e = (k + 1) / 16 * PI, y = (q) => Math.sin(q) * 5.4, z = (q) => 1696 - Math.cos(q) * 8, c = k % 2 ? OL : K.shade(OL, 0.92); b.quad([664, y(a), z(a)], [664, y(e), z(e)], [694, y(e), z(e)], [694, y(a), z(a)], c); for (let x = 664; x <= 694; x += 3) { const m = (q, R) => [Math.sin(q) * (5.4 + R), 1696 - Math.cos(q) * (8 + R)], [y0, z0] = m(a, 0.1), [y1, z1] = m(e, 0.1); b.quad([x - 0.1, y0, z0], [x - 0.1, y1, z1], [x + 0.1, y1, z1], [x + 0.1, y0, z0], K.shade(OL, 0.75)); } for (const [x, s] of [[664, -1], [694, 1]]) { const T = [[x, 0, 1696], [x, y(a), z(a)], [x, y(e), z(e)]]; b.tri(...(s < 0 ? [T[0], T[2], T[1]] : T), 0xd6cfbd, F.STUCCO); } }
  // the entrance porch on the long side (guards stand here), windows, signs
  K.onWall(b, 678.5, 1688, PI, () => { FN.rbox(b, -2.6, 0, -2.6, 2.6, 3.2, 0, 0.05, 0xd6cfbd, F.STUCCO); K.doorSet(b, { w: 1.8, h: 2.3, n: 2, col: 0x46503a, frame: 0x24261e, win: true }); K.plate(b, 'BARRACKS', 2.5, 2.4, 0.4, 0xffffff, 0x46503a); FN.rbox(b, -2.9, 3.2, -2.6, 2.9, 3.36, 0.5, 0.03, 0x46503a, F.METAL); b.boxMM(-0.4, 3.12, 0.1, 0.4, 3.16, 0.3, WARM, F.EMIT, { bottom: true }); });
  const bags = (x0, z0, n, rows) => { for (let y = 0; y < rows; y++) for (let k = 0; k < n; k++) b.sphere(x0 + (k + 0.5 + (y % 2) * 0.4) * 0.72, 0.16 + y * 0.27, z0, 0.42, 0.17, 0.27, 9, 6, K.shade(0xb8a67c, 0.88 + ((k * 3 + y) % 4) * 0.07), F.CLOTH); col(x0, z0 - 0.3, x0 + n * 0.72 + 0.3, z0 + 0.3, rows * 0.27); };
  bags(666, 1682, 7, 4); bags(686, 1682, 7, 4); bags(692, 1731, 6, 4);
  // two jeeps under a camouflage net (props: nobody left the keys)
  for (const s of [0, 1]) for (const t of [0, 1]) { b.cyl(658.6 + s * 10.5, 0, 1709 + t * 9, 0.09, 3, 8, 0x4a4a3a, F.METAL); col(658.4 + s * 10.5, 1708.8 + t * 9, 658.8 + s * 10.5, 1709.2 + t * 9, 3, 'pole'); } for (let i = 0; i < 7; i++) for (let j = 0; j < 6; j++) { const X = (u) => 658 + u * 1.67, Z = (v) => 1708.4 + v * 1.7, y = (u, v) => 3 - Math.sin(u / 7 * PI) * Math.sin(v / 6 * PI) * 0.55 + ((u * 5 + v * 3) % 3) * 0.05, q = [[X(i), y(i, j + 1), Z(j + 1)], [X(i + 1), y(i + 1, j + 1), Z(j + 1)], [X(i + 1), y(i + 1, j), Z(j)], [X(i), y(i, j), Z(j)]], c = [0x5a6a3a, 0x6f7a4a, 0x4a5a34, 0x7a7450][(i * 3 + j * 5) % 4]; b.quad(...q, c, F.CLOTH); b.quad(...q.slice().reverse(), K.shade(c, 0.6), F.CLOTH); }
  for (const x of [661.2, 666.4]) { on(b, x, 0, 1713.5, 0, () => jeep(b)); col(x - 0.95, 1711.4, x + 0.95, 1715.6, 1.7); }
  // the generator in its cage, sandbagged fuel, the mast
  FN.rbox(b, 700, 0.15, 1736, 706, 2.2, 1742, 0.08, 0x5c6a52, F.METAL); for (let k = 0; k < 9; k++) b.boxMM(700.4 + k * 0.62, 0.5, 1735.94, 700.8 + k * 0.62, 1.8, 1736, 0x2a2e26, F.METAL); b.cyl(705, 2.2, 1740.6, 0.14, 1.3, 12, 0x3a3a34, F.METAL); K.hazard(b, 699.6, 1735.2, 706.4, 1735.7); col(700, 1736, 706, 1742, 2.2); for (const [x, z] of [[708, 1737], [708.7, 1737.2], [708.2, 1737.8]]) K.barrel(b, x, z, 0xb03a2a);
  const mxx = 710, mz = 1748, leg = (k, y) => { const R = 1.1 - y / 26 * 0.85, a = k * PI * 2 / 3; return [mxx + Math.cos(a) * R, y, mz + Math.sin(a) * R]; }, bar = (p, q, R, c) => { const v = new THREE.Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]), l = v.length(); b.push(new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize()), new THREE.Vector3(1, 1, 1))); b.cyl(0, 0, 0, R, l, 5, c, F.METAL, 'y', R, false); b.pop(); };
  for (let y = 0; y < 26; y += 2) { const c = (y / 2 | 0) % 3 === 0 ? 0xd23a2a : 0xe9e9ec; for (let k = 0; k < 3; k++) { bar(leg(k, y), leg(k, y + 2), 0.055, c); bar(leg(k, y), leg((k + 1) % 3, y + 2), 0.025, c); bar(leg(k, y), leg((k + 1) % 3, y), 0.025, c); } } b.sphere(mxx, 26.3, mz, 0.22, 0.28, 0.22, 12, 8, 0xff2020, F.EMIT); b.sphere(mxx, 14.2, mz, 0.16, 0.16, 0.16, 10, 6, 0xff2020, F.EMIT); for (const [y, a] of [[18, 0.5], [20.5, 2.8]]) on(b, mxx, y, mz, a, () => { b.push(new THREE.Matrix4().makeTranslation(0, 0, 0.6).multiply(new THREE.Matrix4().makeRotationX(PI / 2))); b.cyl(0, 0, 0, 0.35, 0.35, 20, 0xf4f1ea, 255, 'y', 0.95); b.pop(); });
  col(709, 1747, 711, 1749, 26, 'pole');
  for (let k = 0; k < 3; k++) { K.crate(d, 672 + k * 1.4, 0, 1686.6, k * 0.2, 1.1, 0.7, 0.7, 0x5a6a3a); } col(671.4, 1686.2, 675.4, 1687, 0.7);
}
function jeep(b) { const C = 0x5f6a45, K2 = 0x1c1d20; FN.rbox(b, -0.85, 0.5, -2.0, 0.85, 0.95, 2.0, 0.08, C); FN.rbox(b, -0.7, 0.9, 0.75, 0.7, 1.12, 1.95, 0.08, C); b.boxMM(-0.8, 0.95, -0.7, 0.8, 1.0, 0.7, K2); for (const s of [-1, 1]) { for (const z of [-1.3, 1.3]) { b.cyl(s * 0.78 - 0.13, 0.42, z, 0.42, 0.26, 20, K2, F.RUBBER, 'x'); b.cyl(s * 0.78 + s * 0.12 - 0.02, 0.42, z, 0.2, 0.04, 14, 0x9aa0a6, F.METAL, 'x'); } b.boxMM(s * 0.8 - 0.03, 1.0, 0.66, s * 0.8 + 0.03, 1.65, 0.72, C); b.boxMM(s * 0.8 - 0.03, 1.0, -0.9, s * 0.8 + 0.03, 1.75, -0.84, C); b.cyl(s * 0.5, 0.78, 2.0, 0.12, 0.05, 14, 0xfff4d8, F.EMIT, 'z'); FN.rbox(b, s * 0.4 - 0.25, 0.95, -0.5, s * 0.4 + 0.25, 1.15, 0.0, 0.05, 0x3a3a34, F.CLOTH); FN.rbox(b, s * 0.4 - 0.25, 1.1, -0.6, s * 0.4 + 0.25, 1.6, -0.45, 0.05, 0x3a3a34, F.CLOTH); } b.boxMM(-0.8, 1.62, 0.66, 0.8, 1.67, 0.72, C); b.boxMM(-0.8, 1.7, -0.9, 0.8, 1.75, -0.84, C); b.boxMM(-0.76, 1.04, 0.68, 0.76, 1.6, 0.7, 0x8fb0be, F.GLASS); b.cyl(0, 1.0, -2.05, 0.38, 0.2, 20, K2, F.RUBBER, 'z'); for (let k = 0; k < 6; k++) b.boxMM(-0.4 + k * 0.15, 0.62, 2.0, -0.33 + k * 0.15, 0.9, 2.02, K2); }

function pad(city, I, on, col) {
  const [px, pz] = I.pad, b = city.B(px, pz), PI = Math.PI, d = city.D(px, pz);
  K.disc(b, px, 0.03, pz, 11.2, 0x4a4a50, F.WALK, 56); K.disc(b, px, 0.036, pz, 10.6, 0xe9e4d8, 255, 56); K.disc(b, px, 0.042, pz, 10.1, 0x5c5e64, F.WALK, 56); K.disc(b, px, 0.048, pz, 6.6, 0xf2b51d, 255, 48); K.disc(b, px, 0.054, pz, 6.2, 0x55575c, F.WALK, 48);
  K.floor(b, px - 2.9, pz - 3.4, px - 1.9, pz + 3.4, 0.066, 0xffffff); K.floor(b, px + 1.9, pz - 3.4, px + 2.9, pz + 3.4, 0.066, 0xffffff); K.floor(b, px - 1.9, pz - 0.5, px + 1.9, pz + 0.5, 0.066, 0xffffff);
  for (let k = 0; k < 20; k++) { const a = k / 20 * PI * 2; b.cyl(px + Math.cos(a) * 10.85, 0.03, pz + Math.sin(a) * 10.85, 0.16, 0.1, 10, k % 2 ? 0x3dff8b : 0xfff4d8, F.EMIT); }
  // a windsock, a fire point, the fuel cart
  b.cyl(859, 0, 1664, 0.06, 5, 10, 0xe9e9ec, F.METAL); on(b, 859, 4.8, 1664, 0.7, () => { for (let k = 0; k < 4; k++) b.cyl(0, 0 - k * 0.03, 0.1 + k * 0.5, 0.34 - k * 0.06, 0.5, 12, k % 2 ? 0xffffff : 0xff6a1a, F.CLOTH, 'z', 0.28 - k * 0.06, false); }); col(858.8, 1663.8, 859.2, 1664.2, 5, 'pole');
  on(b, 838.5, 0, 1666.5, 0.4, () => { b.cyl(-1.2, 0.95, 0, 0.62, 2.4, 22, 0xe9e4d8, F.METAL, 'x'); b.boxMM(-1.2, 0.4, -0.5, 1.2, 0.5, 0.5, 0x3a3a40, F.METAL); for (const x of [-0.8, 0.8]) for (const s of [-1, 1]) b.cyl(x, 0.28, s * 0.55 - 0.08, 0.28, 0.16, 16, 0x1c1d20, F.RUBBER, 'z'); K.word(b, 'JET A1', 0, 0.85, 0.64, 1.3, 0.24, 0xc4232b, false); }); col(836.8, 1665.6, 840.2, 1667.5, 1.5);
  for (const [dx, dz, s] of [[13, -6, 1.6], [12.6, 5, 1.3], [-6, -14, 1.5], [4, 14.5, 1.4]]) N.agave(d, px + dx, pz + dz, s, dx);
}

// a watchtower: raked timber legs with bracing, a plank deck, a railing, a tin roof, a ladder, the searchlight
function tower(city, tx, tz, on) {
  const b = city.B(tx, tz), PI = Math.PI, TM = 0x6e5238, bar = (p, q, R, c) => { const v = new THREE.Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]), l = v.length(); b.push(new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize()), new THREE.Vector3(1, 1, 1))); b.boxMM(-R, 0, -R, R, l, R, c, F.WOOD, { bottom: true }); b.pop(); };
  for (const [dx, dz] of [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]]) { FN.rbox(b, tx + dx - 0.35, 0, tz + dz - 0.35, tx + dx + 0.35, 0.4, tz + dz + 0.35, 0.04, 0x8a8478, F.STONE); bar([tx + dx, 0.3, tz + dz], [tx + dx, 6, tz + dz], 0.15, TM); city.collider(tx + dx - 0.15, tz + dz - 0.15, tx + dx + 0.15, tz + dz + 0.15, 6, 'pole'); b.boxMM(tx + dx * 1.18 - 0.08, 6.3, tz + dz * 1.18 - 0.08, tx + dx * 1.18 + 0.08, 8.8, tz + dz * 1.18 + 0.08, TM, F.WOOD); }
  for (const y of [0.7, 3.4]) for (const s of [-1, 1]) for (const [p, q] of [[[-1.6, s * 1.6], [1.6, s * 1.6]], [[s * 1.6, -1.6], [s * 1.6, 1.6]]]) { bar([tx + p[0], y, tz + p[1]], [tx + q[0], y + 2.4, tz + q[1]], 0.06, K.shade(TM, 0.85)); bar([tx + q[0], y, tz + q[1]], [tx + p[0], y + 2.4, tz + p[1]], 0.06, K.shade(TM, 0.92)); }
  for (let k = 0; k < 12; k++) b.boxMM(tx - 2.3 + k * 0.385, 6.1, tz - 2.3, tx - 1.935 + k * 0.385, 6.3, tz + 2.3, K.shade(0x9a7a54, 0.88 + (k % 4) * 0.06), F.WOOD, { bottom: true });
  for (const a of [0, PI / 2, PI, PI * 1.5]) on(b, tx, 0, tz, a, () => { for (let y = 0; y < 3; y++) b.boxMM(-2.15, 6.38 + y * 0.3, 2.08, 2.15, 6.62 + y * 0.3, 2.14, K.shade(0x5f6a45, 0.9 + y * 0.08), F.WOOD); b.boxMM(-2.2, 7.28, 2.02, 2.2, 7.36, 2.2, TM, F.WOOD); b.quad([-2.75, 8.65, 2.75], [2.75, 8.65, 2.75], [0.01, 9.9, 0], [-0.01, 9.9, 0], 0x4f5a42, F.METAL); b.quad([2.75, 8.64, 2.75], [-2.75, 8.64, 2.75], [-0.01, 9.88, 0], [0.01, 9.88, 0], 0x2f3228, F.METAL); for (let k = -4; k <= 4; k++) if (k) bar([k * 0.6, 8.67, 2.72], [0, 9.92 - Math.abs(k) * 0.0, 0.02 + Math.abs(k) * 0.0], 0.02, 0x3e4834); });
  on(b, tx, 0, tz + 2.45, 0, () => { for (const s of [-1, 1]) b.cyl(s * 0.3, 0, 0, 0.035, 7.3, 8, 0x8a9096, F.METAL); for (let y = 0.35; y < 7.2; y += 0.34) b.cyl(-0.3, y, 0, 0.022, 0.6, 7, 0x8a9096, F.METAL, 'x'); });
  b.cyl(tx, 7.36, tz, 0.05, 0.3, 8, 0x3a3a40, F.METAL); b.sphere(tx, 7.8, tz, 0.3, 0.3, 0.3, 14, 10, 0x3a3a40, F.METAL); b.cyl(tx, 8.55, tz, 0.09, 0.08, 10, WARM, F.EMIT);
}

// the sea grotto on the west side: boulders piled into an arch over the water, a ledge inside, blue light off the sea
function grotto(city, I) {
  const G = I.grotto, b = city.B(G.x + 10, G.z), RK = 0x625d56; let s = 1;
  for (const q of [-1, 1]) { const zc = G.z + q * 15; for (let x = G.x - 11; x < G.x + 30; x += 4.2) { s++; N.rock(b, x, 1.2 + (s % 3) * 0.6, zc + q * 0.6, 3.6, 5.4 + (s % 4) * 0.7, 3.9, s, K.shade(RK, 0.9 + (s % 5) * 0.05), 11, 7); N.rock(b, x + 1.6, 5.6 + (s % 2), zc - q * 2.2, 3.4, 3.4, 3.6, s + 50, K.shade(RK, 0.86 + (s % 4) * 0.06), 10, 7); if (s % 2) N.rock(b, x - 1, 0, zc + q * 4.6, 2.6, 2.6, 2.4, s + 90, 0x716b62); } city.collider(G.x - 12, zc - 3, G.x + 30, zc + 3, 8); }
  for (let x = G.x - 9; x < G.x + 32; x += 5) for (let z = G.z - 10; z <= G.z + 10; z += 5) { s++; N.rock(b, x + (s % 3) - 1, 9.6 + (s % 4) * 0.5 + (x - G.x) * 0.05, z, 4.3, 2.8 + (s % 3) * 0.5, 4.1, s, K.shade(RK, 0.84 + (s % 5) * 0.06), 10, 6); }
  for (let z = G.z - 12; z <= G.z + 12; z += 4.8) N.rock(b, G.x + 31, 10.4, z, 3.6, 3.4, 3.4, z, RK, 10, 6);
  // stalactites, the ledge, lamps, moored things, moss and palms on top
  for (let k = 0; k < 26; k++) { const x = G.x - 6 + (k * 7.7) % 34, z = G.z - 10 + (k * 4.3) % 20, h = 0.7 + (k % 5) * 0.35; b.cyl(x, 7.4 - h, z, 0.02, h, 7, 0x8a837a, F.STONE, 'y', 0.24, false); }
  FN.rbox(b, G.ledge[0] - 8, -1.6, G.z - 9, G.ledge[0] + 6, 0.06, G.z + 9, 0.05, 0x7d766c, F.STONE); for (let k = 0; k < 16; k++) N.rock(b, G.ledge[0] - 8.2, -0.5, G.z - 8.6 + k * 1.15, 0.7, 0.6, 0.7, k + 7, 0x6a645c, 7, 5);
  for (const z of [G.z - 8, G.z + 8]) { b.cyl(G.ledge[0] - 4, 0.06, z, 0.05, 1.4, 8, 0x2a2622, F.METAL); FN.rbox(b, G.ledge[0] - 4.18, 1.45, z - 0.18, G.ledge[0] - 3.82, 1.85, z + 0.18, 0.04, 0xffb347, F.EMIT); } b.boxMM(G.ledge[0] - 8.3, -1.05, G.z - 8.8, G.ledge[0] - 8.24, -0.98, G.z + 8.8, 0x3fd0ff, F.EMIT);
  for (const [x, z] of [[G.ledge[0] + 2, G.z - 7.4], [G.ledge[0] + 3.2, G.z - 7.2]]) K.crate(b, x, 0.06, z, 0.2, 1, 0.8, 0.8, 0x7a6a4a); K.barrel(b, G.ledge[0] + 1.4, G.z + 7.6, 0x2a5a8a, 0.06);
  for (let k = 0; k < 14; k++) { const x = G.x - 8 + (k * 9.1) % 38, z = G.z - 14 + (k * 6.7) % 28, d = city.D(x, z); FN.at(d, 0, 11.6 + (k % 3) * 0.4, 0, 0, () => { if (k % 3) N.bush(d, x, z, 1.2 + (k % 4) * 0.25, k, k % 4 ? 0 : 0xffb03a); else N.agave(d, x, z, 1.8, k); }); }
}

// ======================================================================== inside the house
export const MLEVEL = { id: 'CN', label: 'Casa Negra', ox: 20000, oz: 3000, W: 60, D: 40, H: 4.4, floor: 0xe6dfd2, ff: F.STONE, wall: 0xf2ece0, wf: F.STUCCO, ceil: 0xf6f2ea, camMax: 4.0, mood: { sky: 0xe4ecff, amb: 1.15, lamp: 0xffdcac, pow: 1.5, tint: [1.02, 0.99, 0.95] } };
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
  const L = MLEVEL, lv = { L, id: L.id, name: L.label, b: K.begin(new GeoBuilder()), pts: MSPOTS, lights: [], camMax: L.camMax, mood: L.mood };
  box(lv, -30, -20, 30, 20, -0.1, 0.004, L.floor, L.ff); box(lv, -30, -20, 30, 20, L.H, L.H + 0.3, L.ceil, 255, { top: false, bottom: true });
  wall(lv, -30.4, -20.4, 30.4, -20); wall(lv, -30.4, 20, 30.4, 20.4); wall(lv, -30.4, -20, -30, 20); wall(lv, 30, -20, 30.4, 20);
  const W = L.wall, H = L.H, PI = Math.PI, GOLD = 0xd0a850, BAS = 0x45434b, WAL = 0x6a4430, ST = 0xc3c8ce, WM = 0xffdca0;
  // hall | study | kitchen, the corridor, security | vault | lounge
  wall(lv, -12.2, -20, -11.8, -11, W); wall(lv, -12.2, -8, -11.8, 2, W);
  wall(lv, 11.8, -20, 12.2, -11, W); wall(lv, 11.8, -8, 12.2, 2, W);
  wall(lv, -30, 1.8, -2, 2.2, W); wall(lv, 2, 1.8, 30, 2.2, W);
  wall(lv, -30, 7.8, -22, 8.2, W); wall(lv, -19, 7.8, 2, 8.2, 0xb4b8be); wall(lv, 6, 7.8, 20, 8.2, 0xb4b8be); wall(lv, 23, 7.8, 30, 8.2, W);
  wall(lv, -8.2, 8.2, -7.8, 20, 0xb4b8be); wall(lv, 15.8, 8.2, 16.2, 20, 0xb4b8be);
  const col = (x0, z0, x1, z1, h) => G.city.collider(L.ox + x0, L.oz + z0, L.ox + x1, L.oz + z1, h, 'wall', -1);
  // things you can hide behind or bump into (the furniture below is drawn to fit)
  for (const c of [[-11.6, -5.8, -8.4, -0.5, 2.4], [-10, -14, -8, -10, 0.8], [8, -14, 10, -10, 0.8], [-23.5, -14.2, -18.5, -12.8, 0.8], [-22, -16.4, -20, -15.2, 1.1], [-27, -6, -25.5, -4.5, 1.0], [17, -14, 25, -11.5, 0.95], [14, -19.8, 29.8, -18.6, 0.95], [28.6, -6, 29.8, 1.6, 2.2], [-29, 18.4, -12, 19.8, 0.9], [18, 17.5, 26, 18.6, 1.1], [26.6, 9.6, 29.6, 13.8, 0.8], [-29.8, -19.8, -14, -19.3, 3.2], [-29.8, -18, -29.3, -7.5, 3.2]]) col(...c);
  for (const s of MSPOTS.loot) col(s.x - 0.8, s.z - 0.5, s.x + 0.8, s.z + 0.5, 0.92);
  for (const [x, z] of [[-7, -17], [0, -13], [7, -17], [0, -4], [-21, -10], [21, -10], [-20, 5], [0, 5], [20, 5], [-20, 14], [4, 14], [23, 14], [-24, -3], [22, -2]]) lv.lights.push(L.ox + x, H - 0.7, L.oz + z);
  K.inLevel(lv, (b) => {
    const wall2 = (x, z, a, fn) => K.onWall(b, x, z, a, fn), cove = (x0, z0, x1, z1) => { for (const [a, c, e, g] of [[x0, z0, x1, z0 + 0.5], [x0, z1 - 0.5, x1, z1], [x0, z0 + 0.5, x0 + 0.5, z1 - 0.5], [x1 - 0.5, z0 + 0.5, x1, z1 - 0.5]]) b.boxMM(a, H - 0.24, c, e, H, g, 0xf8f4ec, F.STUCCO, { bottom: true }); K.border(b, x0 + 0.5, z0 + 0.5, x1 - 0.5, z1 - 0.5, 0.05, WM, F.EMIT, H - 0.2); };
    const spots2 = (pts) => { for (const [x, z] of pts) { b.cyl(x, H - 0.03, z, 0.1, 0.025, 18, GOLD, F.METAL); b.cyl(x, H - 0.036, z, 0.08, 0.008, 18, 0xfff1d8, F.EMIT); } };
    // a wide window with the moonlit bay in it, behind thin blinds
    const seaView = (w, y0, y1) => { b.boxMM(-w / 2, y0, 0.0, w / 2, y1, 0.02, 0x0f2440, F.EMIT); b.boxMM(-w / 2, y0, 0.02, w / 2, y0 + (y1 - y0) * 0.36, 0.025, 0x0a3a52, F.EMIT); b.boxMM(-w / 2, y0 + (y1 - y0) * 0.36, 0.024, w / 2, y0 + (y1 - y0) * 0.4, 0.028, 0x4a5a80, F.EMIT); b.cyl(w * 0.28, y1 - 0.75, 0.024, 0.24, 0.006, 28, 0xf4f1dc, F.EMIT, 'z'); for (let k = 0; k < 9; k++) b.boxMM(w * 0.28 - 0.3 + ((k * 7) % 5) * 0.06, y0 + 0.1 + k * 0.1, 0.028, w * 0.28 + 0.12 + ((k * 3) % 5) * 0.06, y0 + 0.13 + k * 0.1, 0.03, 0xb9c4d0, F.EMIT); for (let x = -w / 2; x <= w / 2 + 0.01; x += w / Math.max(2, Math.round(w / 1.8))) b.boxMM(x - 0.035, y0, 0, x + 0.035, y1, 0.1, 0x24222a, F.METAL); b.boxMM(-w / 2 - 0.05, y0 - 0.08, 0, w / 2 + 0.05, y0, 0.16, 0xf6f2ea, F.STONE); b.boxMM(-w / 2 - 0.05, y1, 0, w / 2 + 0.05, y1 + 0.08, 0.12, 0x24222a, F.METAL); };
    // ---- the hall: black and white marble laid on the diagonal, a double-height feel from the light rings, basalt columns
    K.floor(b, -11.8, -20, 11.8, 1.8, 0.012, 0xf4f0e8, F.STONE); for (let i = -6; i < 6; i++) for (let j = -10; j < 1; j++) if ((i + j) % 2 === 0) { const x = i * 2 + 1, z = j * 2 + 1; b.quad([x, 0.016, z + 1], [x + 1, 0.016, z], [x, 0.016, z - 1], [x - 1, 0.016, z], 0x35333a, F.STONE); } K.border(b, -11.8, -20, 11.8, 1.8, 0.5, 0x35333a, F.STONE, 0.018); K.border(b, -11.3, -19.5, 11.3, 1.3, 0.05, GOLD, F.METAL, 0.022); FN.rug(b, 0, 0.022, -11, 0, 5, 12, GOLD, 0x7a2438); cove(-11.8, -20, 11.8, 1.8);
    for (const x of [-6, 6]) for (const z of [-16.4, -7.4]) { K.column(b, x, z, H - 0.24, 0.32, 0x4a4850, GOLD); col(x - 0.42, z - 0.42, x + 0.42, z + 0.42, H); }
    for (const [r, y] of [[2.6, 0.55], [1.7, 0.95], [0.9, 1.35]]) for (let k = 0; k < 44; k++) { const a = k / 44 * PI * 2, e = (k + 1) / 44 * PI * 2, p = (q, R, h) => [Math.cos(q) * R, H - y + h, -11 + Math.sin(q) * R]; b.quad(p(a, r, 0), p(a, r + 0.09, 0), p(e, r + 0.09, 0), p(e, r, 0), 0xffe6b0, F.EMIT); b.quad(p(a, r + 0.09, 0.1), p(e, r + 0.09, 0.1), p(e, r + 0.09, 0), p(a, r + 0.09, 0), GOLD, F.METAL); b.quad(p(e, r, 0.1), p(a, r, 0.1), p(a, r, 0), p(e, r, 0), GOLD, F.METAL); }
    wall2(0, -20, 0, () => { K.doorSet(b, { w: 3.4, h: 3.2, n: 2, col: 0x5a3422, frame: GOLD, panels: true, bar: false }); for (const s of [-1, 1]) { FN.at(b, s * 6.8, 0, 0, 0, () => seaView(5.4, 0.7, 3.5)); for (let k = 0; k < 5; k++) b.cyl(s * (3.6 + k * 0.12), 0.05, 0.16, 0.07, 3.7, 8, k % 2 ? 0x7a2438 : 0x68203a, F.CLOTH); for (let k = 0; k < 5; k++) b.cyl(s * (9.8 + k * 0.12), 0.05, 0.16, 0.07, 3.7, 8, k % 2 ? 0x7a2438 : 0x68203a, F.CLOTH); } });
    for (const [x, a] of [[-11.8, PI / 2], [11.8, -PI / 2]]) for (const [z, w] of [[-15.5, 9], [-3.1, 9.8]]) wall2(x, z, a, () => K.wainscot(b, w, 1.15, BAS, GOLD, 1.4, F.STONE)); wall2(0, 1.8, PI, () => { for (const s of [-1, 1]) FN.at(b, s * 6.9, 0, 0, 0, () => K.wainscot(b, 9.8, 1.15, BAS, GOLD, 1.4, F.STONE)); FN.at(b, -7, 0, 0, 0, () => { FN.rbox(b, -1.3, 1.45, 0, 1.3, 3.95, 0.1, 0.05, GOLD, F.METAL); b.boxMM(-1.16, 1.59, 0.1, 1.16, 3.81, 0.11, 0x2a3a4a); // his portrait: white suit, dark glasses, the sea behind
        b.boxMM(-1.16, 1.59, 0.11, 1.16, 2.5, 0.112, 0x2f6a86); b.sphere(0, 1.75, 0.112, 0.75, 0.62, 0.03, 24, 12, 0xf4f1ea); b.tri([-0.16, 2.36, 0.15], [0.16, 2.36, 0.15], [0, 1.85, 0.15], 0x7a2438); b.boxMM(-0.13, 2.28, 0.112, 0.13, 2.55, 0.125, 0xc99470); b.sphere(0, 2.8, 0.112, 0.3, 0.38, 0.04, 24, 14, 0xd9a47e); b.sphere(0, 3.03, 0.112, 0.33, 0.2, 0.05, 22, 10, 0x2a2424); for (const s of [-1, 1]) b.sphere(s * 0.13, 2.82, 0.15, 0.11, 0.08, 0.02, 14, 8, 0x15151a); b.boxMM(-0.05, 2.83, 0.16, 0.05, 2.85, 0.17, GOLD); }); });
    sign(lv.b === b ? { L: { ox: 0, oz: 0 }, b, lights: [] } : lv, 'ANDRESK', 7, 2.2, 1.79, 'N', 3.6, 0xffd77a, 0x2a2522, 0.7);
    // the marble stair (it goes up to rooms nobody shows you), two velvet benches, flowers on a plinth
    for (let i = 0; i < 11; i++) { FN.rbox(b, -11.7, 0, -1.0 - i * 0.44, -8.5, 0.2 + i * 0.21, -0.5 - i * 0.44, 0.02, i % 2 ? 0xf4f0e8 : 0xe9e3d6, F.STONE); b.boxMM(-10.9, 0.2 + i * 0.21, -1.0 - i * 0.44, -9.3, 0.215 + i * 0.21, -0.54 - i * 0.44, 0x7a2438, F.CARPET); b.boxMM(-8.56, 0.2 + i * 0.21, -0.78 - i * 0.44, -8.53, 1.15 + i * 0.21, -0.75 - i * 0.44, GOLD, F.METAL); }
    for (const s of [-1, 1]) FN.sofa(b, s * 9.0, 0, -12, -s * PI / 2, { w: 3.8, d: 1.0, col: 0x7a2438, pillow: GOLD }); for (const [x, z] of [[-10.9, -18.8], [10.9, -18.8], [10.9, 0.8]]) K.planter(b, x, z, 0.8, 0.7, BAS, 2.2);
    // ---- the study: walnut panels, a full library with a ladder, green leather, the desk with the laptop
    K.floor(b, -29.8, -19.8, -12.2, 1.8, 0.012, 0x7a5236, F.WOOD); FN.rug(b, -21, 0.018, -11, 0, 9, 7.5, GOLD, 0x24503f); K.coffers(b, -29.8, -19.8, -12.2, 1.8, H, 4, 5, 0x5a3a28, WM);
    const books = (w, seed) => { FN.rbox(b, -w / 2, 0, 0, w / 2, 3.3, 0.42, 0.03, WAL, F.WOOD); for (let r = 0; r < 7; r++) { b.boxMM(-w / 2 + 0.05, 0.28 + r * 0.43, 0.42, w / 2 - 0.05, 0.68 + r * 0.43, 0.424, 0x2c1c14); for (let x = -w / 2 + 0.12, k = r * 7 + seed; x < w / 2 - 0.16; k++) { const q = 0.045 + (k * 7 % 5) * 0.012, h = 0.25 + (k * 3 % 4) * 0.03; if (k % 11) b.boxMM(x, 0.28 + r * 0.43, 0.3, x + q, 0.28 + h + r * 0.43, 0.46, [0x8a2a2a, 0x2a4a7a, 0x2f6a44, 0xb08a3a, 0x5a3050, 0xe0d6c0][k % 6]); x += q + 0.006; } b.boxMM(-w / 2 + 0.03, 0.25 + r * 0.43, 0.02, w / 2 - 0.03, 0.28 + r * 0.43, 0.48, WAL, F.WOOD); } b.boxMM(-w / 2, 3.3, 0, w / 2, 3.42, 0.5, WAL, F.WOOD); b.boxMM(-w / 2, 3.27, 0.43, w / 2, 3.3, 0.47, WM, F.EMIT, { bottom: true }); };
    wall2(-22, -19.8, 0, () => books(15.4, 1)); wall2(-29.8, -12.8, PI / 2, () => books(10.2, 5)); wall2(-29.8, -3, PI / 2, () => seaView(7, 0.7, 3.4)); b.push(new THREE.Matrix4().makeTranslation(-18, 0, -18.7).multiply(new THREE.Matrix4().makeRotationX(-0.16))); for (const s of [-1, 1]) b.boxMM(s * 0.28 - 0.03, 0, -0.04, s * 0.28 + 0.03, 3.4, 0.04, GOLD, F.METAL); for (let y = 0.3; y < 3.3; y += 0.32) b.boxMM(-0.28, y, -0.05, 0.28, y + 0.035, 0.05, WAL, F.WOOD); b.pop();
    for (const z of [-15.5, -3.1]) wall2(-12.2, z, -PI / 2, () => { K.wainscot(b, z < -10 ? 8.6 : 9.8, 3.0, WAL, GOLD, 1.2); FN.art(b, 0, 1.5, 0.08, 0, 1.6, 1.1, z < -10 ? 5 : 1); }); wall2(-21, 1.8, PI, () => { K.wainscot(b, 17.4, 1.1, WAL, GOLD, 1.2); FN.art(b, -4, 1.6, 0.04, 0, 1.8, 1.2, 4); b.boxMM(1.4, 1.5, 0.02, 6.6, 3.2, 0.05, 0x1d3a55); K.word(b, 'CAYO NEGRO', 4, 2.95, 0.055, 2.6, 0.13, GOLD, false, 2); for (let k = 0; k < 9; k++) b.sphere(3.1 + (k % 3) * 0.55 + (k % 2) * 0.12, 2.0 + ((k / 3) | 0) * 0.26, 0.05, 0.34, 0.17, 0.006, 14, 8, k % 4 ? 0x7a9a5a : 0xd9c79a); });
    FN.rbox(b, -23.5, 0.72, -14.2, -18.5, 0.8, -12.8, 0.03, 0x5a3020, F.WOOD); for (const s of [-1, 1]) { FN.rbox(b, -21 + s * 1.85 - 0.55, 0.05, -14.1, -21 + s * 1.85 + 0.55, 0.72, -12.9, 0.03, WAL, F.WOOD); for (let k = 0; k < 3; k++) { b.boxMM(-21 + s * 1.85 - 0.46, 0.1 + k * 0.2, -12.9, -21 + s * 1.85 + 0.46, 0.27 + k * 0.2, -12.88, K.shade(WAL, 1.2), F.WOOD); b.cyl(-21 + s * 1.85, 0.18 + k * 0.2, -12.88, 0.025, 0.03, 10, GOLD, F.METAL, 'z'); } } K.floor(b, -23.1, -14.0, -18.9, -13.0, 0.803, 0x24503f, F.CLOTH); b.boxMM(-22.4, 0.1, -13.0, -19.6, 0.7, -12.94, K.shade(WAL, 1.1), F.WOOD);
    FN.at(b, -21, 0.8, -13.45, PI, () => { FN.rbox(b, -0.3, 0, -0.12, 0.3, 0.025, 0.3, 0.01, 0xb9bec4, F.METAL); b.push(new THREE.Matrix4().makeTranslation(0, 0.02, -0.12).multiply(new THREE.Matrix4().makeRotationX(-0.25))); FN.rbox(b, -0.3, 0, -0.02, 0.3, 0.4, 0.0, 0.01, 0xb9bec4, F.METAL); b.boxMM(-0.28, 0.02, 0, 0.28, 0.38, 0.004, 0x1f6f9a, F.EMIT); for (let k = 0; k < 5; k++) b.boxMM(-0.22, 0.31 - k * 0.055, 0.004, -0.22 + 0.12 + ((k * 5) % 4) * 0.08, 0.33 - k * 0.055, 0.006, 0xd9fbff, F.EMIT); b.pop(); }); FN.tableLamp(b, -23, 0.8, -13.6); b.cyl(-19.2, 0.8, -13.4, 0.1, 0.04, 20, ST, F.GLASS); FN.at(b, -21, 0, -15.8, 0, () => { b.cyl(0, 0.03, 0, 0.32, 0.04, 24, GOLD, F.METAL); b.cyl(0, 0.05, 0, 0.04, 0.4, 12, GOLD, F.METAL); FN.rbox(b, -0.42, 0.42, -0.38, 0.42, 0.56, 0.36, 0.06, 0x24503f, F.CLOTH); FN.rbox(b, -0.44, 0.5, -0.5, 0.44, 1.6, -0.32, 0.08, 0x24503f, F.CLOTH); for (const s of [-1, 1]) FN.rbox(b, s * 0.45 - 0.06, 0.66, -0.36, s * 0.45 + 0.06, 0.76, 0.28, 0.03, WAL, F.WOOD); }); for (const x of [-22.2, -19.8]) FN.armchair(b, x, 0, -10.6, PI, { col: 0x24503f });
    FN.at(b, -26.25, 0, -5.25, 0, () => { b.cyl(0, 0, 0, 0.55, 0.06, 28, WAL, F.WOOD); for (let k = 0; k < 4; k++) { const a = k * PI / 2 + 0.78; b.cyl(Math.cos(a) * 0.42, 0.05, Math.sin(a) * 0.42, 0.04, 0.72, 10, WAL, F.WOOD); } b.cyl(0, 0.76, 0, 0.62, 0.07, 32, WAL, F.WOOD); b.sphere(0, 1.02, 0, 0.55, 0.55, 0.55, 32, 20, 0xc9a56a); for (let k = 0; k < 9; k++) b.sphere(Math.cos(k * 2.1) * 0.42, 1.0 + ((k * 3) % 5) * 0.11 - 0.14, Math.sin(k * 2.1) * 0.42, 0.17, 0.13, 0.17, 12, 8, 0x7a8a4a); }); for (const z of [-6.8, -3.6]) FN.armchair(b, -23.6, 0, z, PI / 2 + (z > -5 ? 0.5 : -0.5), { col: 0x7a4a30 }); FN.floorLamp(b, -28.6, 0, -1, 0.8, GOLD); FN.plant(b, -13.2, 0, 0.8, { kind: 2, h: 2, pot: BAS });
    wall2(-11.8, -9.5, PI / 2, () => K.plate(b, 'STUDY', 3.0, 1.6, 0.36, 0xffd77a, 0x2a2522)); wall2(11.8, -9.5, -PI / 2, () => K.plate(b, 'KITCHEN', 3.0, 1.8, 0.36, 0xffd77a, 0x2a2522)); for (const x of [-12, 12]) for (const z of [-11, -8]) FN.rbox(b, x - 0.28, 0, z - 0.09, x + 0.28, 3.0, z + 0.09, 0.03, x < 0 ? WAL : 0xf6f2ea, F.WOOD); for (const x of [-12, 12]) { b.boxMM(x - 0.2, 2.9, -11, x + 0.2, H, -8, W, F.STUCCO, { bottom: true }); FN.rbox(b, x - 0.28, 2.86, -11.05, x + 0.28, 2.98, -7.95, 0.03, x < 0 ? WAL : 0xf6f2ea, F.WOOD); }
    // ---- the kitchen: a marble island under copper pans, steel along the back, the service door
    K.checker(b, 12.2, -19.8, 29.8, 1.8, 0.9, 0xf0ece4, 0xb9c4c8, F.STONE, 0.012); spots2([[15, -16], [19, -16], [23, -16], [27, -16], [15, -4], [19, -4], [23, -4], [27, -4]]); FN.rbox(b, 17.1, 0.08, -13.9, 24.9, 0.9, -11.6, 0.03, 0x2f4a55); FN.rbox(b, 16.9, 0.9, -14.1, 25.1, 0.98, -11.4, 0.02, 0xf4f0e8, F.STONE); for (let k = 0; k < 6; k++) { b.boxMM(17.25 + k * 1.28, 0.14, -11.6, 18.4 + k * 1.28, 0.84, -11.58, 0x3a5a66); b.boxMM(17.7 + k * 1.28, 0.74, -11.58, 17.95 + k * 1.28, 0.76, -11.55, GOLD, F.METAL); } for (let k = 0; k < 4; k++) FN.stool(b, 18.2 + k * 1.9, 0, -10.8, 0.68, 0xc98a5a, GOLD); b.boxMM(17.6, 2.5, -13.0, 24.4, 2.56, -12.5, 0x24222a, F.METAL); for (const x of [18, 24]) b.boxMM(x - 0.02, 2.56, -12.77, x + 0.02, H, -12.73, 0x24222a, F.METAL); for (let k = 0; k < 8; k++) { b.cyl(18.1 + k * 0.82, 1.95 - (k % 3) * 0.05, -12.75, 0.17 + (k % 3) * 0.05, 0.13, 20, 0xc9773a, F.METAL); b.boxMM(18.09 + k * 0.82, 2.06, -12.76, 18.11 + k * 0.82, 2.5, -12.74, 0xc9773a, F.METAL); } for (const x of [19, 21, 23]) FN.pendant(b, x, H, -12.1, 1.2, GOLD, 0.2); b.cyl(23.6, 0.98, -13.2, 0.24, 0.1, 24, 0xf4f1ea, 255, 'y', 0.32); for (let k = 0; k < 7; k++) b.sphere(23.6 + Math.cos(k) * 0.14, 1.1 + (k % 2) * 0.05, -13.2 + Math.sin(k) * 0.14, 0.08, 0.08, 0.08, 10, 7, [0xffa02a, 0xffd23f, 0x7ab03a][k % 3]);
    FN.kitchen(b, 21.9, 0, -19.3, 0, 15.6, { col: 0x2f4a55, top: 0xf4f0e8, upper: 0xe9e2d6, splash: 0xf0ece4 }); FN.rbox(b, 28.65, 0.04, -5.95, 29.75, 2.2, 1.55, 0.04, ST, F.METAL); for (let k = 0; k < 4; k++) { const z = -5.9 + k * 1.86; b.boxMM(28.62, 0.1, z + 0.04, 28.66, 2.14, z + 1.82, 0xd6dade, F.METAL); b.cyl(28.58, 0.9, z + (k % 2 ? 0.2 : 1.66), 0.02, 0.5, 8, 0x3a3c42, F.METAL); } for (const [x, z] of [[20.5, -4.2]]) { FN.table(b, x, 0, z, 0, { w: 3, d: 1.1, col: 0xa06c42 }); for (let k = 0; k < 3; k++) for (const s of [-1, 1]) FN.chair(b, x - 1 + k, 0, z + s * 0.85, s > 0 ? PI : 0, 0x2f4a55); } col(19, -4.8, 22, -3.6, 0.76);
    wall2(29.8, -10, -PI / 2, () => { K.doorSet(b, { w: 1.5, h: 2.4, n: 1, col: 0x6a7078, frame: 0x24222a, bar: true, win: true }); K.plate(b, 'SERVICE', 2.65, 1.5, 0.32, 0xffffff, 0x24222a); }); wall2(12.2, -15.5, PI / 2, () => { K.noticeBoard(b, 1.6, 1.2, 1.0); K.clock(b, 1.8, 2.3, 0.22); }); wall2(21, 1.8, PI, () => seaView(8, 1.1, 3.2));
    // ---- the corridor: a long runner, art under picture lights, busts on plinths
    K.floor(b, -30, 2.2, 30, 7.8, 0.012, 0xe9e2d4, F.STONE); FN.rug(b, 0, 0.018, 5, 0, 56, 2.2, GOLD, 0x7a2438); K.beams(b, -30, 2.2, 30, 7.8, H, 5, 'z', 0xf6f2ea, 0.22, 0.4); spots2([-27, -22, -17, -12, -7, -2, 3, 8, 13, 18, 23, 28].map((x) => [x + 0.5, 5])); for (const [x, k] of [[-26, 2], [-14, 5], [-7, 0], [10, 4], [16, 1], [27, 3]]) wall2(x, 2.2, 0, () => { K.wainscot(b, 5.4, 1.0, 0xf6f2ea, GOLD, 1.3, F.WOOD); FN.art(b, 0, 1.35, 0.04, 0, 1.9, 1.3, k); b.boxMM(-0.5, 2.86, 0.03, 0.5, 2.9, 0.22, GOLD, F.METAL); b.boxMM(-0.45, 2.84, 0.12, 0.45, 2.86, 0.2, 0xffe6b8, F.EMIT, { bottom: true }); });
    for (const x of [-27, 27.6]) { FN.rbox(b, x - 0.32, 0, 7.0, x + 0.32, 1.1, 7.64, 0.03, BAS, F.STONE); FN.at(b, x, 1.1, 7.32, PI, () => { b.taper(0, 0, 0, 0.36, 0.24, 0.22, 0.46, 0.26, 0xf4f0e8, F.STONE); b.cyl(0, 0.2, 0, 0.08, 0.14, 14, 0xf4f0e8, F.STONE); b.sphere(0, 0.5, 0.01, 0.14, 0.2, 0.16, 20, 14, 0xf4f0e8, F.STONE); b.sphere(0, 0.48, 0.16, 0.025, 0.05, 0.035, 8, 6, 0xf4f0e8, F.STONE); }); col(x - 0.35, 6.95, x + 0.35, 7.8, 1.6); }
    // ---- security: a wall of screens over a long console
    K.floor(b, -29.8, 8.2, -8.2, 19.8, 0.012, 0x4a4e58, F.CARPET); K.gridCeil(b, -29.8, 8.2, -8.2, 19.8, H, 1.2, 0xcfd2d6); for (const x of [-25, -19, -13]) for (const z of [11.4, 16]) K.troffer(b, x, H, z); wall2(-20.5, 19.8, PI, () => { b.boxMM(-8.5, 0, 0, 8.5, H, 0.05, 0x2a2c34); FN.rbox(b, -8.5, 0.72, 0.1, 8.5, 0.82, 1.3, 0.03, 0x3a3d46); for (let k = 0; k < 8; k++) FN.rbox(b, -8.3 + k * 2.12, 0, 0.15, -6.7 + k * 2.12, 0.72, 1.1, 0.02, 0x30323a, F.METAL); FN.at(b, 0, 0, 0.05, 0, () => K.videoWall(b, 8, 2, 1.85, 0.95, 1.35)); for (let k = 0; k < 5; k++) { b.boxMM(-6.9 + k * 3.4, 0.82, 0.75, -6.2 + k * 3.4, 0.85, 1.05, 0x17181d); K.monitor(b, -6.5 + k * 3.4, 1.05, 0.5, 0.75, 0.42, k + 3); } }); for (const x of [-26.4, -20, -13.2]) FN.officeChair(b, x, 0, 17.7, 0, 0x2a2c34); wall2(-29.8, 13.5, PI / 2, () => { K.lockers(b, 8, 0x4a5a6a, 1.95, false); }); wall2(-8.2, 14, -PI / 2, () => K.gunWall(b, 3.2, 1.0)); wall2(-20.5, 7.8, PI, () => K.plate(b, 'SECURITY', 3.1, 2.2, 0.42, 0xff6a5a, 0x2a2522)); wall2(-15, 8.2, 0, () => { K.noticeBoard(b, 2, 1.1, 1.1); K.panelBox(b, 2.4, 1.0); });
    // ---- the vault: brushed steel, deposit boxes to the ceiling, light under the shelves
    K.floor(b, -7.8, 8.2, 15.8, 19.8, 0.012, 0x7d828a, F.STONE); for (let x = -7; x < 15.5; x += 2) K.floor(b, x - 0.02, 8.2, x + 0.02, 19.8, 0.016, 0x5a5e66); K.border(b, -7.4, 8.6, 15.4, 19.4, 0.08, WM, F.EMIT, 0.02); for (const x of [-4, 1.6, 7.2, 12.6]) K.tube(b, x, H, 14, 3.4, 'z', 0xeaf4ff); for (const [x, a] of [[-7.8, PI / 2], [15.8, -PI / 2]]) wall2(x, 14, a, () => K.safeBoxes(b, 11, 0.4, 3.9, 0.46)); wall2(4, 19.8, PI, () => { K.safeBoxes(b, 23, 1.5, 3.9, 0.46); FN.rbox(b, -11.6, 0.86, 0, 11.6, 0.94, 0.62, 0.02, 0xb9bec4, F.METAL); b.boxMM(-11.5, 0.83, 0.55, 11.5, 0.86, 0.6, WM, F.EMIT, { bottom: true }); }); for (const s of MSPOTS.loot) { FN.rbox(b, s.x - 0.8, 0, s.z - 0.5, s.x + 0.8, 0.92, s.z + 0.5, 0.03, 0x5a5e68, F.METAL); b.boxMM(s.x - 0.78, 0.8, s.z - 0.515, s.x + 0.78, 0.83, s.z - 0.5, WM, F.EMIT); }
    wall2(4, 7.8, PI, () => { K.plate(b, 'VAULT', 3.98, 2.0, 0.36, 0xffd77a, 0x2a2522); for (const s of [-1, 1]) { FN.rbox(b, s * 2.18 - 0.2, 0, 0, s * 2.18 + 0.2, 3.95, 0.16, 0.04, 0x8a9098, F.METAL); b.boxMM(s * 2.18 - 0.03, 0.2, 0.16, s * 2.18 + 0.03, 3.8, 0.17, 0xffb03a, F.EMIT); } }); b.boxMM(2, 3.85, 7.8, 6, H, 8.2, 0xb4b8be, 255, { bottom: true }); K.holeWall(b, 4, 1.9, 7.8, 8.2, 1.92, 2, 6, 0, 3.85, 0xb4b8be); K.hazard(b, 1.8, 6.3, 6.2, 6.7, 0.03);
    FN.rbox(b, 7.2, 1.0, 7.58, 8.0, 1.9, 7.8, 0.03, 0x24222a, F.METAL); b.boxMM(7.35, 1.5, 7.56, 7.85, 1.8, 7.58, 0x1f9a5a, F.EMIT); for (let k = 0; k < 9; k++) b.boxMM(7.4 + (k % 3) * 0.155, 1.08 + ((k / 3) | 0) * 0.13, 7.56, 7.52 + (k % 3) * 0.155, 1.18 + ((k / 3) | 0) * 0.13, 7.58, 0x9aa0a8);
    // ---- the lounge: a curved bar with its own shark, low sofas, a pool table
    K.floor(b, 16.2, 8.2, 29.8, 19.8, 0.012, 0x7a5236, F.WOOD); FN.rug(b, 26, 0.018, 12, 0, 5.6, 5.6, GOLD, 0x1f5a6a); cove(16.2, 8.2, 29.8, 19.8); FN.rbox(b, 18, 0, 17.55, 26, 1.04, 18.5, 0.08, 0x1f4a56); for (let k = 0; k < 26; k++) b.cyl(18.15 + k * 0.308, 0.08, 17.54, 0.05, 0.9, 10, k % 2 ? 0x24606e : 0x1f5260); FN.rbox(b, 17.9, 1.04, 17.4, 26.1, 1.12, 18.6, 0.04, 0xf4f0e8, F.STONE); b.boxMM(18, 1.0, 17.42, 26, 1.03, 17.46, WM, F.EMIT, { bottom: true }); for (let k = 0; k < 4; k++) FN.stool(b, 19.4 + k * 1.7, 0, 16.9, 0.76, 0xc98a5a, GOLD); wall2(22, 19.8, PI, () => { FN.rbox(b, -4, 0, 0, 4, 0.9, 0.4, 0.03, WAL, F.WOOD); b.boxMM(-4, 0.95, 0, 4, 3.7, 0.06, 0x2c1c14, F.WOOD); for (let r = 0; r < 3; r++) for (const s of [-1, 1]) { b.boxMM(s * 2.6 - 1.3, 1.2 + r * 0.62, 0.04, s * 2.6 + 1.3, 1.24 + r * 0.62, 0.32, GOLD, F.METAL); b.boxMM(s * 2.6 - 1.28, 1.17 + r * 0.62, 0.06, s * 2.6 + 1.28, 1.2 + r * 0.62, 0.09, 0x3fd0ff, F.EMIT); for (let k = 0; k < 9; k++) { const h = 0.24 + (k * 3 + r) % 3 * 0.05; b.cyl(s * 2.6 - 1.1 + k * 0.275, 1.24 + r * 0.62, 0.18, 0.05, h, 12, [0xb8621e, 0x2f6a4a, 0xd9b45a, 0x8a3a14, 0x3a7aa0][(k + r) % 5], F.GLASS); b.cyl(s * 2.6 - 1.1 + k * 0.275, 1.24 + r * 0.62 + h, 0.18, 0.02, 0.08, 8, GOLD, F.METAL); } } b.push(new THREE.Matrix4().makeTranslation(0, 2.3, 0.12)); b.sphere(0, 0, 0, 0.95, 0.27, 0.2, 26, 14, 0x6a7a86); b.sphere(0.05, -0.1, 0.02, 0.8, 0.2, 0.18, 22, 10, 0xe6ebee); for (const T of [[[-0.1, 0.22, 0.02], [0.25, 0.22, 0.02], [-0.12, 0.62, 0.02]], [[-0.85, 0, 0.02], [-1.3, 0.5, 0.02], [-1.12, 0.02, 0.02]], [[-0.85, 0, 0.02], [-1.12, 0.02, 0.02], [-1.22, -0.35, 0.02]], [[0.3, -0.12, 0.18], [-0.02, -0.46, 0.3], [0.02, -0.14, 0.18]]]) { b.tri(...T, 0x5f6f7b); b.tri(T[0], T[2], T[1], 0x5f6f7b); } b.sphere(0.72, 0.08, 0.13, 0.03, 0.03, 0.02, 8, 6, 0x111111); b.pop(); });
    FN.sofa(b, 28.9, 0, 11.7, -PI / 2, { w: 4.0, d: 1.0, col: 0xf0e4d0, pillow: 0x1f5a6a }); FN.table(b, 26.9, 0, 11.7, 0, { w: 0.7, d: 1.6, h: 0.38, col: WAL }); wall2(29.8, 11.7, -PI / 2, () => { FN.rbox(b, -1.7, 1.4, 0, 1.7, 3.4, 0.08, 0.03, 0x15141a, F.METAL); b.boxMM(-1.62, 1.48, 0.08, 1.62, 3.32, 0.084, 0x0f3a5a, F.EMIT); b.boxMM(-1.62, 1.48, 0.084, 1.62, 2.2, 0.086, 0x1f7a5a, F.EMIT); b.cyl(0.9, 2.86, 0.084, 0.2, 0.004, 24, 0xffd77a, F.EMIT, 'z'); }); FN.poolTable(b, 19.4, 0, 12.6, PI / 2, 0x1f5a6a); col(18.7, 11.3, 20.1, 13.9, 0.8); FN.pendant(b, 19.4, H, 12, 1.3, GOLD, 0.26); FN.pendant(b, 19.4, H, 13.2, 1.3, GOLD, 0.26); FN.plant(b, 17, 0, 19, { kind: 2, h: 2, pot: BAS }); wall2(21.5, 7.8, PI, () => K.plate(b, 'LOUNGE', 3.1, 1.9, 0.38, 0xffd77a, 0x2a2522)); for (const x of [-22, -19, 20, 23]) FN.rbox(b, x - 0.1, 0, 7.74, x + 0.1, 3.05, 8.26, 0.03, x < 0 ? 0x5a5e68 : WAL, x < 0 ? F.METAL : F.WOOD); for (const [x0, x1, c] of [[-22, -19, 0xb4b8be], [20, 23, W]]) b.boxMM(x0, 3.0, 7.8, x1, H, 8.2, c, F.STUCCO, { bottom: true }); for (const s of [-1, 1]) K.column(b, s * 2.1, 2.0, H, 0.26, 0x4a4850, GOLD);
  });
  const mesh = K.finish(scene, lv.b);
  lv.mesh = mesh; lv.b = null;
  // the vault door: round, stepped steel with bolts and a wheel, swings open on its east hinge
  {
    const db = new GeoBuilder(); db.push(new THREE.Matrix4().makeTranslation(0, 1.9, 0).multiply(new THREE.Matrix4().makeRotationY(PI))); K.roundVault(db, 1.9); db.pop();
    const g = new THREE.Group(), dm = new THREE.Mesh(db.build(), MAT.city);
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
// eight corners mirrored to the other side keep their faces outwards
const mir = (s, v) => (s > 0 ? v : [1, 0, 3, 2, 5, 4, 7, 6].map((i) => v[i]));
export function subMesh() {
  const b = new GeoBuilder(), HL = 0x3a414b, RED = 0x7a2a26, PI = Math.PI;
  // a teardrop hull in rings: dark steel above, red antifouling below, a white draught line between them
  const prof = [[-25.6, 0.12], [-23.5, 0.85], [-20.5, 1.7], [-17, 2.35], [-13, 2.7], [14, 2.7], [17, 2.55], [19.4, 2.05], [21, 1.4], [21.9, 0.7], [22.2, 0.05]], N2 = 28;
  for (let k = 0; k < prof.length - 1; k++) { const [z0, r0] = prof[k], [z1, r1] = prof[k + 1], m = z1 - z0 > 10 ? 9 : 1; for (let q = 0; q < m; q++) { const za = z0 + (z1 - z0) * q / m, zb = z0 + (z1 - z0) * (q + 1) / m; for (let i = 0; i < N2; i++) { const a = i / N2 * PI * 2, e = (i + 1) / N2 * PI * 2, p = (A, R, z) => [Math.cos(A) * R, -0.6 + Math.sin(A) * R, z], y = Math.sin((a + e) / 2) * r0, c = y < -0.55 ? RED : y < -0.2 ? 0xd9dde2 : K.shade(HL, 0.97 + ((q + k) % 2) * 0.04); const nz = (r0 - r1) / (z1 - z0), nm = (A) => [Math.cos(A), Math.sin(A), nz]; b.quadN(p(a, r0, za), p(e, r0, za), p(e, r1, zb), p(a, r1, zb), nm(a), nm(e), nm(e), nm(a), c, F.METAL); } if (m > 1 && q) for (let i = 0; i < 14; i++) { const a = i / 13 * PI; b.box(Math.cos(a) * 2.71, -0.63 + Math.sin(a) * 2.71, za, 0.05, 0.05, 0.05, 0x59616c, F.METAL); } } }
  // the casing you walk on, with slots, hatches, cleats and a safety rail
  b.taper(0, 1.55, -1, 2.7, 33, 0.5, 2.1, 32, 0x2f343c, F.METAL); for (let z = -15; z < 14; z += 1.5) for (const s of [-1, 1]) b.box(s * 0.75, 2.05, z, 0.42, 0.012, 0.9, 0x23272d); for (const z of [-12, -7, 12]) { b.cyl(0, 2.05, z, 0.48, 0.1, 24, 0x59616c, F.METAL); b.cyl(0, 2.15, z, 0.4, 0.04, 24, 0xf2b51d, F.METAL); } for (const s of [-1, 1]) for (const z of [-14, -4.5, 10, 14]) b.cyl(s * 0.9 - 0.15, 2.1, z, 0.06, 0.3, 8, 0x8a9096, F.METAL, 'x');
  // the sail: a tapered fin with planes, a lit bridge, masts, the name down both sides
  b.taper(0, 1.95, 5, 2.1, 8.0, 4.4, 1.5, 6.2, HL, F.METAL, 0.45); FN.rbox(b, -0.82, 6.3, 2.6, 0.82, 6.42, 8.3, 0.04, 0x2a2e35, F.METAL); b.boxMM(-0.62, 5.6, 8.0, 0.62, 6.05, 8.62, 0x9fd0e6, F.GLASS); b.boxMM(-0.7, 5.52, 7.9, 0.7, 5.6, 8.66, 0x24282e, F.METAL);
  for (const s of [-1, 1]) { b.hexa(mir(s, [[s * 0.8, 4.5, 4.7], [s * 3.6, 4.5, 5.1], [s * 3.6, 4.5, 6.2], [s * 0.8, 4.5, 6.6], [s * 0.8, 4.72, 4.7], [s * 3.6, 4.64, 5.1], [s * 3.6, 4.64, 6.2], [s * 0.8, 4.72, 6.6]]), HL, F.METAL, { bottom: true }); b.boxMM(s * 3.55 - 0.06, 4.52, 5.1, s * 3.55 + 0.06, 4.62, 6.2, s < 0 ? 0xff2020 : 0x3dff8b, F.EMIT); }
  b.cyl(0.35, 6.4, 6.6, 0.12, 2.4, 14, 0x8a9096, F.METAL); b.cyl(0.35, 8.7, 6.6, 0.16, 0.24, 14, 0x24282e, F.METAL); b.cyl(0.35, 8.8, 6.72, 0.07, 0.08, 12, 0x9fd0e6, F.GLASS, 'z'); b.cyl(-0.35, 6.4, 5.4, 0.09, 1.7, 12, 0x8a9096, F.METAL); b.boxMM(-0.75, 8.0, 5.34, 0.05, 8.14, 5.46, 0xe9e9ec, F.METAL); b.cyl(0, 6.4, 4.2, 0.06, 2.9, 10, 0x24282e, F.METAL, 'y', 0.02); b.sphere(0, 6.55, 3.2, 0.1, 0.1, 0.1, 10, 7, 0xffffff, F.EMIT);
  // the tail: a cross of fins, a ringed propeller in bronze
  for (const [w, h, d0, d1] of [[0.26, 6.2, -24.4, -21.8]]) { b.taper(0, -3.7, (d0 + d1) / 2, w, d1 - d0 + 0.8, 3.1, w, d1 - d0, HL, F.METAL); b.taper(0, -0.6, (d0 + d1) / 2, w, d1 - d0, 3.2, w, d1 - d0 - 1, HL, F.METAL); } for (const s of [-1, 1]) b.hexa(mir(s, [[s * 0.4, -0.72, -24.4], [s * 3.8, -0.68, -24.0], [s * 3.8, -0.68, -22.6], [s * 0.6, -0.72, -21.6], [s * 0.4, -0.48, -24.4], [s * 3.8, -0.52, -24.0], [s * 3.8, -0.52, -22.6], [s * 0.6, -0.48, -21.6]]), HL, F.METAL, { bottom: true });
  b.cyl(0, -0.6, -26.2, 0.22, 0.7, 16, 0xb0883a, F.METAL, 'z', 0.3); for (let k = 0; k < 7; k++) { b.push(new THREE.Matrix4().makeTranslation(0, -0.6, -25.9).multiply(new THREE.Matrix4().makeRotationZ(k / 7 * PI * 2)).multiply(new THREE.Matrix4().makeRotationY(0.6))); b.taper(0, 0.15, 0, 0.3, 0.07, 1.25, 0.5, 0.05, 0xc99a3f, F.METAL); b.pop(); }
  for (const s of [-1, 1]) { b.push(new THREE.Matrix4().makeTranslation(s * 0.98, 0, 5.3).multiply(new THREE.Matrix4().makeRotationY(s * PI / 2))); text(b, 'MORAY', 0, 3.5, 0, textPx('MORAY', 4.2, 0.62), 0xe9edf2, 255); b.pop(); b.push(new THREE.Matrix4().makeTranslation(0, -0.6, 12).multiply(new THREE.Matrix4().makeRotationZ(s * 0.46)).multiply(new THREE.Matrix4().makeTranslation(s * 2.715, 0, 0)).multiply(new THREE.Matrix4().makeRotationY(s * PI / 2))); text(b, 'M-05', 0, -0.21, 0, textPx('M-05', 1.8, 0.42), 0xe9edf2, 255); b.pop(); }
  return new THREE.Mesh(b.build(), MAT.lite);
}
// Andresk's supply boat (bow +z): a cabin aft, crates on the foredeck
export function supplyBoatMesh() {
  const b = new GeoBuilder(), WH = 0xf4f2ec, RD = 0xb8382c, PI = Math.PI;
  // a small coaster: flared bow, red boot stripe, bulwarks, a wheelhouse aft with wrap-round glass, a derrick
  const S = [[-9.4, 2.3], [-6, 2.55], [3, 2.6], [7, 2.2], [9.8, 1.3], [12.2, 0.12]];
  for (let k = 0; k < S.length - 1; k++) { const [z0, w0] = S[k], [z1, w1] = S[k + 1]; for (const s of [-1, 1]) { const q = (y, z, w) => [s * w, y, z], face = (a, c, d, e, cc) => (s > 0 ? b.quad(a, e, d, c, cc) : b.quad(a, c, d, e, cc)); face(q(-1.4, z0, w0 * 0.78), q(-1.4, z1, w1 * 0.72), q(-0.35, z1, w1 * 0.9), q(-0.35, z0, w0 * 0.94), RD); face(q(-0.35, z0, w0 * 0.94), q(-0.35, z1, w1 * 0.9), q(1.9 + (k > 2 ? (k - 2) * 0.35 : 0), z1, w1), q(1.9 + (k > 3 ? 0.35 : 0), z0, w0), k === 4 ? K.shade(WH, 0.98) : WH); face(q(0.95, z0, w0 * 0.985), q(0.95, z1, w1 * 0.97), q(1.15, z1, w1 * 0.985), q(1.15, z0, w0 * 1.0), 0x1d3f8a); } b.quad([-w0 * 0.96, 1.4, z0], [-w1 * 0.96, 1.4, z1], [w1 * 0.96, 1.4, z1], [w0 * 0.96, 1.4, z0], 0x9a7a54, F.WOOD); }
  b.quad([2.3, 1.9, -9.4], [2.3, -1.4, -9.4], [-2.3, -1.4, -9.4], [-2.3, 1.9, -9.4], WH); b.quad([2.3, 1.4, -9.38], [2.3, 1.9, -9.38], [-2.3, 1.9, -9.38], [-2.3, 1.4, -9.38], K.shade(WH, 0.9));
  for (let k = 0; k < S.length - 1; k++) { const [z0, w0] = S[k], [z1, w1] = S[k + 1], t0 = 1.9 + (k > 3 ? 0.35 : 0), t1 = 1.9 + (k > 2 ? (k - 2) * 0.35 : 0); for (const s of [-1, 1]) { const q = [[s * (w0 - 0.05), 1.38, z0], [s * (w1 - 0.05), 1.38, z1], [s * (w1 - 0.05), t1, z1], [s * (w0 - 0.05), t0, z0]], c = K.shade(WH, 0.9); if (s > 0) b.quad(q[0], q[1], q[2], q[3], c); else b.quad(q[3], q[2], q[1], q[0], c); const u = [[s * w0, t0, z0], [s * w1, t1, z1], [s * (w1 - 0.05), t1, z1], [s * (w0 - 0.05), t0, z0]]; if (s > 0) b.quad(u[3], u[2], u[1], u[0], RD); else b.quad(u[0], u[1], u[2], u[3], RD); } }
  b.hexa([[-0.1, -1.4, 12.05], [0.1, -1.4, 12.05], [0.02, -1.4, 12.22], [-0.02, -1.4, 12.22], [-0.13, 2.62, 12.1], [0.13, 2.62, 12.1], [0.02, 2.62, 12.32], [-0.02, 2.62, 12.32]], WH); for (let x = -2.2; x < 2.3; x += 0.28) b.box(x, 1.405, -1, 0.02, 0.005, 16, 0x6a5038);
  for (const s of [-1, 1]) for (let z = -8; z < 6; z += 2.8) { b.cyl(s * 2.62, 0.7, z, 0.34, 0.2, 14, 0x17181c, F.RUBBER, 'x', 0.34); b.cyl(s * 2.6 + s * 0.02, 0.7, z, 0.16, 0.22, 12, WH, 255, 'x'); }
  FN.rbox(b, -1.9, 1.4, -8.4, 1.9, 4.0, -3.4, 0.12, WH); b.boxMM(-1.93, 2.75, -7.6, 1.93, 3.6, -3.36, 0x2a4a5a, F.GLASS); for (const x of [-1.9, -0.65, 0.65, 1.9]) b.boxMM(x - 0.05, 2.7, -3.42, x + 0.05, 3.65, -3.32, WH); FN.rbox(b, -2.2, 4.0, -8.7, 2.2, 4.2, -2.8, 0.05, 0x1d3f8a); b.cyl(0.9, 4.2, -7.4, 0.32, 1.2, 18, RD, 255, 'y', 0.26); b.cyl(0.9, 5.2, -7.4, 0.29, 0.22, 18, 0x17181c); b.cyl(-0.4, 4.2, -5.4, 0.05, 2.6, 10, 0xe9e9ec, F.METAL); b.boxMM(-1.0, 6.2, -5.44, 0.2, 6.32, -5.36, 0xe9e9ec, F.METAL); b.sphere(-0.4, 6.95, -5.4, 0.1, 0.1, 0.1, 10, 6, 0xffffff, F.EMIT); b.boxMM(-0.45, 1.45, -3.42, 0.45, 3.3, -3.38, 0x5a3a28, F.WOOD);
  b.cyl(0, 1.4, -1.8, 0.14, 4.2, 14, 0xf2b51d, F.METAL, 'y', 0.1); b.push(new THREE.Matrix4().makeTranslation(0, 2.2, -1.7).multiply(new THREE.Matrix4().makeRotationX(0.8))); b.cyl(0, 0, 0, 0.09, 5.2, 12, 0xf2b51d, F.METAL, 'y', 0.05); b.pop(); b.cyl(0, 2.6, 2.0, 0.015, 3.2, 6, 0x24282e, F.METAL);
  for (const [x, z, h] of [[-1.2, 3, 2], [1.2, 3, 1], [-1.2, 5.4, 1], [1.2, 5.4, 2], [0, 7.4, 1]]) for (let k = 0; k < h; k++) K.crate(b, x, 1.42 + k * 1.1, z, 0, 1.1, 1.05, 1.1, k ? 0xb08a5a : 0x9a7a50);
  for (const s of [-1, 1]) { b.push(new THREE.Matrix4().makeTranslation(s * 2.62, 0, 0.6).multiply(new THREE.Matrix4().makeRotationY(s * PI / 2))); text(b, 'MARISCO III', 0, 1.3, 0.03, textPx('MARISCO III', 5, 0.46), 0x1d3f8a, 255); b.pop(); }
  return new THREE.Mesh(b.build(), MAT.lite);
}
// the getaway speedboat (bow +z)
export function speedBoatMesh() {
  const b = new GeoBuilder(), WH = 0xf6f5f0, NV = 0x1b2f55, S = [[-4, 1.35, 0.8], [-1, 1.45, 0.82], [2, 1.3, 0.92], [4.2, 0.75, 1.02], [5.9, 0.04, 1.12]];
  for (let k = 0; k < S.length - 1; k++) { const [z0, w0, h0] = S[k], [z1, w1, h1] = S[k + 1]; for (const s of [-1, 1]) { const f = (a, c, d, e, cc, fl) => (s > 0 ? b.quad(a, e, d, c, cc, fl) : b.quad(a, c, d, e, cc, fl)), q = (w, y, z) => [s * w, y, z]; f(q(0.05, -0.8, z0), q(0.02, -0.6 + k * 0.12, z1), q(w1 * 0.86, 0, z1), q(w0 * 0.86, -0.12, z0), WH); f(q(w0 * 0.86, -0.12, z0), q(w1 * 0.86, 0, z1), q(w1, h1 - 0.25, z1), q(w0, h0 - 0.25, z0), NV); f(q(w0, h0 - 0.25, z0), q(w1, h1 - 0.25, z1), q(w1 * 0.99, h1, z1), q(w0 * 0.99, h0, z0), WH); } if (k > 1) b.quad([-w0 * 0.99, h0, z0], [-w1 * 0.99, h1, z1], [w1 * 0.99, h1, z1], [w0 * 0.99, h0, z0], WH); else b.quad([-w0 * 0.86, 0.3, z0], [-w1 * 0.86, 0.3, z1], [w1 * 0.86, 0.3, z1], [w0 * 0.86, 0.3, z0], 0xa87a4a, F.WOOD); }
  for (const s of [-1, 1]) { b.hexa(mir(s, [[s * 1.16, 0.3, -4], [s * 1.36, 0.3, -4], [s * 1.36, 0.3, 2], [s * 1.12, 0.3, 2], [s * 1.16, 0.84, -4], [s * 1.36, 0.84, -4], [s * 1.36, 0.92, 2], [s * 1.12, 0.92, 2]]), WH); FN.rbox(b, s * 0.55 - 0.34, 0.3, -0.6, s * 0.55 + 0.34, 0.72, 0.1, 0.07, WH, F.CLOTH); FN.rbox(b, s * 0.55 - 0.34, 0.6, -0.78, s * 0.55 + 0.34, 1.2, -0.55, 0.07, NV, F.CLOTH); } FN.rbox(b, -1.1, 0.3, -3.2, 1.1, 0.72, -2.4, 0.07, WH, F.CLOTH); FN.rbox(b, -1.1, 0.65, -3.45, 1.1, 1.1, -3.2, 0.07, NV, F.CLOTH); FN.rbox(b, -1.12, 0.3, 1.2, 1.12, 0.98, 2.0, 0.06, WH); b.quad([-1.2, 0.95, 1.95], [1.2, 0.95, 1.95], [0.95, 1.5, 1.35], [-0.95, 1.5, 1.35], 0x9fd0e6, F.GLASS); b.quad([1.2, 0.95, 1.94], [-1.2, 0.95, 1.94], [-0.95, 1.5, 1.34], [0.95, 1.5, 1.34], 0x9fd0e6, F.GLASS); b.cyl(-0.55, 0.98, 1.1, 0.17, 0.04, 18, 0x17181c, F.METAL, 'z');
  for (const s of [-1, 1]) { FN.rbox(b, s * 0.5 - 0.24, 0.45, -4.75, s * 0.5 + 0.24, 1.15, -4.05, 0.08, 0x24282e); b.boxMM(s * 0.5 - 0.09, -0.8, -4.5, s * 0.5 + 0.09, 0.5, -4.2, 0x24282e, F.METAL); b.boxMM(s * 0.5 - 0.25, 0.85, -4.76, s * 0.5 + 0.25, 0.92, -4.04, 0xb8382c); } b.sphere(0, 1.2, 5.3, 0.05, 0.05, 0.05, 8, 6, 0x3dff8b, F.EMIT);
  return new THREE.Mesh(b.build(), MAT.lite);
}
// a loot pile on the vault shelves (cash, gold, bonds, diamonds)
export function lootMesh(kind) {
  const b = new GeoBuilder();
  if (kind === 'gold') for (let k = 0, y = 0; y < 4; y++) for (let i = 0; i < 6 - y; i++, k++) for (const z of [-0.2, 0.2]) b.taper(-0.62 + y * 0.12 + i * 0.25, 0.93 + y * 0.1, z, 0.21, 0.36, 0.09, 0.16, 0.31, k % 2 ? 0xffc93c : 0xf2b82e, F.METAL);
  else if (kind === 'gems') { FN.rbox(b, -0.62, 0.93, -0.38, 0.62, 1.12, 0.38, 0.03, 0x24222a); b.boxMM(-0.56, 1.12, -0.32, 0.56, 1.14, 0.32, 0x3a1f5a, F.CLOTH); for (let k = 0; k < 24; k++) { const x = -0.48 + (k % 8) * 0.137, z = -0.22 + ((k / 8) | 0) * 0.22, s = 0.045 + (k % 3) * 0.012; b.cyl(x, 1.14, z, 0.004, s, 8, 0xbfefff, F.GLASS, 'y', s); b.cyl(x, 1.14 + s, z, s, s * 0.45, 8, 0xe9fbff, F.EMIT, 'y', s * 0.6); } }
  else if (kind === 'bonds') for (let k = 0; k < 8; k++) { const x = -0.45 + (k % 3) * 0.45, y = 0.93 + ((k / 3) | 0) * 0.13; b.boxMM(x - 0.2, y, -0.3, x + 0.2, y + 0.12, 0.3, 0xf0e9d2); b.boxMM(x - 0.205, y + 0.02, -0.05, x + 0.205, y + 0.125, 0.05, 0x2f6a44); }
  else for (let k = 0; k < 36; k++) { const x = -0.6 + (k % 6) * 0.24, z = -0.24 + (((k / 6) | 0) % 2) * 0.46, y = 0.93 + ((k / 12) | 0) * 0.1; b.boxMM(x - 0.1, y, z - 0.2, x + 0.1, y + 0.09, z + 0.2, k % 2 ? 0x7ab07a : 0x86ba84); b.boxMM(x - 0.102, y + 0.002, z - 0.04, x + 0.102, y + 0.092, z + 0.04, 0xf4f1ea); }
  return new THREE.Mesh(b.build(), MAT.lite);
}
