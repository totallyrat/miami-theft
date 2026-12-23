// Inside an underground base. One round hangar with one huge lift in the middle of it: aircraft stand around the lift on
// the floor, the cars live one deck up on a gallery behind it (a curved ramp goes up there). A blast door leads to the
// security checkpoint, then the lobby with the front desk, then a corridor with the rooms you've bought on both sides,
// and at the very end the planning room. bases.js runs the place.
// Local coordinates: the hangar's centre is (HX, 0), the corridor runs along +x.
import * as THREE from './three.js';
import { G } from './game.js';
import { GeoBuilder, F } from './models.js';
import { MAT } from './render.js';
import * as FN from './furniture.js';
import * as K from './inkit.js';
import { gymRoom } from './gymkit.js';
import { SignBuilder } from './signs.js';

export const LIFT_R = 13, SHAFT_R = LIFT_R + 0.12, S = 9, LT = 17, LD = S + LT; // the lift, its shaft, how far it goes above / below the join
export const HX = -44, R1 = 36, R2 = 48, CH = 13, GH = 5;                        // hangar: floor radius, gallery's outer wall, ceiling, gallery height
const PI = Math.PI, D2R = PI / 180;
const A_IN = 58, A_RAMP = 72, A_GAL = 120, A_END = 254;                          // the ring round the back (degrees, 0 = the door, clockwise from above)
const ORANGE = 0xff9a3c, WARM = 0xffe9c8, STEEL = 0x5a616c, YEL = 0xf2b51d;
export const CAP = 10;
const BAY_A = (i) => (141 + i * 10.2) * D2R;
export const PLANES = [{ type: 'stunt', a: 30 }, { type: 'cessna', a: 101 }, { type: 'jet', a: 145 }];
const MINE = [191, 236, 284];
const RM = { sec: [-7.4, -8, 8, 8, 4.4], lob: [8.4, -11, 30, 11, 6.2], hall: [30, -3, 84, 3, 4], living: [33, -19.4, 55, -3.4, 3.8], drone: [59, -19.4, 80, -3.4, 4.6], gym: [33, 3.4, 55, 19, 4], tunnel: [59, 3.4, 80, 19, 5], plan: [84.4, -13.6, 112, 13.6, 7] };
export const TUN = { track: 16.5, cart: [66, 16.5], end: 150, T: 4.2 };
const HALL_DOORS = { living: [44, -3.2, PI], drone: [69.5, -3.2, PI], gym: [44, 3.2, 0], tunnel: [69.5, 3.2, 0] };
const LABEL = { living: 'LIVING AREA', gym: 'GYM', drone: 'DRONE ROOM', tunnel: 'TUNNELS' };

// how high the floor is: flat, except the gallery and the ramp up to it
export function floorAt(x, z) {
  const dx = x - HX, r = Math.hypot(dx, z);
  if (r < R1) return 0;
  let a = Math.atan2(z, dx) / D2R; if (a < 0) a += 360;
  if (a >= A_GAL && a <= A_END) return GH;
  if (a > A_RAMP && a < A_GAL) return GH * (a - A_RAMP) / (A_GAL - A_RAMP);
  return 0;
}
// what's over your head there (for the camera)
export function ceilAt(x, z) {
  if (x < -7.6) return CH;
  for (const k in RM) { const r = RM[k]; if (x > r[0] - 0.3 && x < r[2] + 0.3 && z > r[1] - 0.3 && z < r[3] + 0.3) return r[4]; }
  return 4;
}
// the shaft both ends share: a dark tube with rings of light every few metres down from yt
export function shaft(b, cx, cz, yt, yb) {
  const N = 48, Q = (a, r, y) => [cx + Math.cos(a) * r, y, cz + Math.sin(a) * r];
  for (let k = 0; k < N; k++) {
    const a0 = k / N * PI * 2, a1 = (k + 1) / N * PI * 2;
    b.quad(Q(a0, SHAFT_R, yt), Q(a0, SHAFT_R, yb), Q(a1, SHAFT_R, yb), Q(a1, SHAFT_R, yt), k % 6 ? 0x3f434b : 0x2c2f36, F.METAL);
    for (let y = yt - 2.6; y > yb + 0.6; y -= 3.2) b.quad(Q(a0, SHAFT_R - 0.04, y + 0.22), Q(a0, SHAFT_R - 0.04, y), Q(a1, SHAFT_R - 0.04, y), Q(a1, SHAFT_R - 0.04, y + 0.22), k % 6 ? 0xfff0d8 : ORANGE, F.EMIT);
  }
}
// the platform: checker plate, a lit ring, a helicopter circle with the base's wings on it
export function liftDisc() {
  const b = new GeoBuilder(), N = 48, r = LIFT_R, P = (a, q, y) => [Math.cos(a) * q, y, Math.sin(a) * q];
  const ring = (r0, r1, y, col, f = 255, on = () => true) => { for (let k = 0; k < N; k++) { if (!on(k)) continue; const a0 = k / N * PI * 2, a1 = (k + 1) / N * PI * 2; b.quad(P(a1, r0, y), P(a1, r1, y), P(a0, r1, y), P(a0, r0, y), typeof col === 'function' ? col(k) : col, f); } };
  ring(0.01, r - 1.1, 0.1, 0x787e88, F.METAL); ring(r - 1.1, r, 0.1, (k) => (k % 2 ? 0x17171b : YEL)); ring(r - 1.45, r - 1.25, 0.11, 0xffb24d, F.EMIT, (k) => k % 4 !== 0);
  ring(5.6, 6.1, 0.108, 0xf4f1ea); ring(9.4, 9.5, 0.106, 0x4a4f58); for (let k = 0; k < 12; k++) { const a = k / 12 * PI * 2; b.push(new THREE.Matrix4().makeRotationY(a)); b.boxMM(-0.03, 0.1, 6.4, 0.03, 0.104, 11.4, 0x4a4f58); b.boxMM(-0.32, 0.1, 10.3, 0.32, 0.16, 10.7, 0x2d3037, F.METAL); b.pop(); }
  for (const s of [-1, 1]) b.boxMM(s * 1.7 - 0.45, 0.1, -2.9, s * 1.7 + 0.45, 0.112, 2.9, 0xf4f1ea); b.boxMM(-1.7, 0.1, -0.45, 1.7, 0.112, 0.45, 0xf4f1ea);
  for (let k = 0; k < N; k++) { const a0 = k / N * PI * 2, a1 = (k + 1) / N * PI * 2; b.quad(P(a1, r, 0.1), P(a1, r, -1.6), P(a0, r, -1.6), P(a0, r, 0.1), k % 4 ? 0x4a4f58 : 0x2d3037, F.METAL); b.tri([0, -1.6, 0], P(a0, r, -1.6), P(a1, r, -1.6), 0x2a2d34); }
  for (let k = 0; k < 6; k++) { b.push(new THREE.Matrix4().makeRotationY(k / 6 * PI * 2)); b.boxMM(-0.3, -2.3, 0, 0.3, -1.6, r - 0.4, 0x4a4f58, F.METAL, { bottom: true }); b.pop(); }
  return b.build();
}
// one of the two blast-door leaves over the shaft
export function hatchLeaf(side) {
  const b = new GeoBuilder(), L = LIFT_R + 0.7, Z = L, bx = (x0, y0, z0, x1, y1, z1, c, f = 255) => b.boxMM(Math.min(x0, x1), y0, z0, Math.max(x0, x1), y1, z1, c, f, { bottom: true });
  bx(0, -0.4, -Z, side * L, -0.06, Z, 0x4a4e55, F.METAL);
  for (let k = 0; k < 26; k++) bx(side * 0.02, -0.06, -Z + k * Z / 13, side * 0.9, -0.03, -Z + (k + 1) * Z / 13, k % 2 ? 0x17171b : YEL);
  for (const x of [3.4, 6.8, 10.2]) bx(side * (x - 0.1), -0.06, -Z + 0.4, side * (x + 0.1), -0.03, Z - 0.4, 0x3a3d42);
  bx(side * 0.02, -0.43, -Z, side * 0.35, -0.4, Z, 0xff8a1f, F.EMIT); bx(side * 0.35, -0.42, -Z, side * L, -0.4, Z, 0x22252a);
  return b.build();
}

export function buildInterior(scene, ox, oz, name) {
  const T0 = new THREE.Matrix4().makeTranslation(ox, 0, oz), mk = () => { const g = new GeoBuilder(); g.push(T0); return g; };
  const h = mk(), b = mk(); // the hangar, and everything behind its door
  h.sg = new SignBuilder(); b.sg = new SignBuilder(); h.gl = mk(); b.gl = mk();
  const cols = [], col = (x0, z0, x1, z1, top, y0 = -1) => { const c = G.city.collider(ox + Math.min(x0, x1), oz + Math.min(z0, z1), ox + Math.max(x0, x1), oz + Math.max(z0, z1), top, 'wall', y0); cols.push(c); return c; };
  const lights = [], lit = (x, y, z) => lights.push(ox + x, y, oz + z), spots = [], spot = (up, k, x, z, e = {}) => spots.push(Object.assign({ up, k, x: ox + x, z: oz + z }, e));
  hangar(h, { col, lit, name }); rooms(b, { col, lit, spot, ox, oz, name });

  const mesh = new THREE.Group(), add = (g) => { const m = new THREE.Mesh(g.build(), MAT.city); m.matrixAutoUpdate = false; m.receiveShadow = true; mesh.add(m); const s = g.sg.mesh(!!G.R.ultra); if (s) { m.sign = s; mesh.add(s); } const q = new THREE.Mesh(g.gl.build(), K.glassMat()); q.matrixAutoUpdate = false; q.renderOrder = 3; m.glass = q; mesh.add(q); return m; };
  const parts = { hangar: add(h), rooms: add(b) };
  mesh.visible = false; scene.add(mesh);
  // the rooms you haven't bought: a steel shutter and a sign
  const blockers = {};
  for (const [id, [x, z, yaw]] of Object.entries(HALL_DOORS)) {
    const g = mk(); K.onWall(g, x, z - Math.cos(yaw) * -0.12, yaw + PI, () => { K.rollerDoor(g, 2.6, 2.7, 0x7a818c); K.plate(g, LABEL[id], 1.55, 2.3, 0.42, 0xffffff, 0x8a1a2a); K.plate(g, 'BUY IT ON DARK ESTATES', 1.1, 2.3, 0.3, 0xffd27a, 0x17171b); });
    const m = new THREE.Mesh(g.build(), MAT.city); m.matrixAutoUpdate = false; m.visible = false; scene.add(m);
    blockers[id] = { mesh: m, col: col(x - 1.4, z - 0.2, x + 1.4, z + 0.2, 3) };
  }
  // the rail cart (local +x is forward)
  const cg = new GeoBuilder(); FN.rbox(cg, -1.4, 0.3, -0.8, 1.4, 1.02, 0.8, 0.1, 0x2f6a5e, F.METAL); FN.rbox(cg, -1.2, 0.72, -0.66, 1.15, 1.06, 0.66, 0.06, 0x1c1d22); FN.rbox(cg, -0.9, 0.62, -0.56, -0.2, 0.86, 0.56, 0.05, 0xa8434a, F.CLOTH); FN.rbox(cg, -1.08, 0.8, -0.56, -0.9, 1.3, 0.56, 0.05, 0xa8434a, F.CLOTH);
  cg.boxMM(1.4, 0.62, -0.5, 1.43, 0.8, -0.25, 0xfff0c8, F.EMIT); cg.boxMM(1.4, 0.62, 0.25, 1.43, 0.8, 0.5, 0xfff0c8, F.EMIT); cg.boxMM(-1.42, 0.5, -0.81, 1.42, 0.56, 0.81, YEL);
  for (const x of [-0.9, 0.9]) for (const z of [-0.76, 0.64]) cg.cyl(x, 0.24, z, 0.22, 0.12, 16, 0x24252b, F.METAL, 'z');
  const cart = new THREE.Mesh(cg.build(), MAT.city); cart.visible = false; scene.add(cart);

  const at = (deg, r, y = 0) => { const a = deg * D2R; return { x: ox + HX + Math.cos(a) * r, z: oz + Math.sin(a) * r, y, yaw: Math.atan2(-Math.cos(a), -Math.sin(a)) }; };
  const I = {
    mesh, parts, lights, camMax: 9, name, spots, blockers, cart, cartHome: [ox + TUN.cart[0], oz + TUN.cart[1]], tunnelEnd: ox + TUN.end, ox, oz, cols,
    lift: [ox + HX, oz], board: [ox + 97, oz - 11.6], locker: [ox + 104, oz + 11.4], table: [ox + 97, oz], door: [ox + 82.5, oz],
    bays: Array.from({ length: CAP }, (_, i) => { const a = BAY_A(i); return { x: ox + HX + Math.cos(a) * 44.6, z: oz + Math.sin(a) * 44.6, yaw: Math.atan2(-Math.cos(a), -Math.sin(a)) }; }),
    van: at(-38, 20), parkSpot: { x: ox + HX + 24, z: oz + 5, yaw: PI / 2 },
    hangar: { parks: PLANES.map((p) => Object.assign({ type: p.type }, at(p.a, 25.2))), mine: MINE.map((a) => at(a, 25.2)) },
    ceil: (x, z) => ceilAt(x - ox, z - oz), desk: { x: ox + 19, z: oz - 8.1, yaw: 0 }, guard: { x: ox - 3.6, z: oz - 5.4, yaw: 0.5 },
    where: (wx, wz) => { const x = wx - ox, z = wz - oz; return x < -7.7 ? 'hangar' : x < 8.2 ? 'sec' : x < 30 ? 'lob' : z < -3.3 && x < 57 ? 'living' : z < -3.3 && x < 82 ? 'drone' : z > 3.3 && x < 57 ? 'gym' : z > 3.3 && x < 82 || x > 113 ? 'tunnel' : x < 84.2 ? 'hall' : 'plan'; },
  };
  // the doors that slide open for you
  const D = (o) => G.doors.add(Object.assign({ zone: I, x: 0, z: 0 }, o, { x: ox + o.x, z: oz + o.z }));
  D({ x: -7.85, z: 0, yaw: -PI / 2, w: 4, h: 3.2, kind: 'blast', reach: 4.6 }); D({ x: 8.2, z: 0, yaw: PI / 2, w: 3, h: 2.7, kind: 'steel' }); D({ x: 84.2, z: 0, yaw: -PI / 2, w: 3.4, h: 2.9, kind: 'blast', reach: 3.8, sp: 1.8 });
  for (const [id, [x, z, yaw]] of Object.entries(HALL_DOORS)) D({ x, z, yaw: yaw + PI, w: 2.6, h: 2.6, kind: 'steel', hidden: () => blockers[id].col.on });
  (G.map.inFloors = G.map.inFloors || []).push({ x0: ox + HX - R2, x1: ox - 7, z0: oz - R2, z1: oz + R2, fn: (x, z) => floorAt(x - ox, z - oz) });
  return I;
}

// ================================================================ the round hangar
function hangar(b, { col, lit, name }) {
  const P = (a, r, y) => [HX + Math.cos(a) * r, y, Math.sin(a) * r], WALL = 0x6e6a72, LOW = 0x4b3f56, DARKW = 0x34333c, N = 120, dA = PI * 2 / N;
  const up = (r0, r1, a0, a1, y0, c, f = 255, y1 = y0) => b.quad(P(a1, r0, y1), P(a1, r1, y1), P(a0, r1, y0), P(a0, r0, y0), c, f), down = (r0, r1, a0, a1, y, c, f = 255) => b.quad(P(a0, r0, y), P(a0, r1, y), P(a1, r1, y), P(a1, r0, y), c, f);
  const inn = (r, a0, a1, y0, y1, c, f = 255, y0b = y0, y1b = y1) => b.quad(P(a0, r, y1), P(a0, r, y0), P(a1, r, y0b), P(a1, r, y1b), c, f), out = (r, a0, a1, y0, y1, c, f = 255, y0b = y0, y1b = y1) => b.quad(P(a1, r, y1b), P(a1, r, y0b), P(a0, r, y0), P(a0, r, y1), c, f);
  const deg = (a) => (((a / D2R) % 360) + 360) % 360, hAt = (a) => { const d = deg(a); return d >= A_GAL - 1e-6 && d <= A_END + 1e-6 ? GH : d > A_RAMP && d < A_GAL ? GH * (d - A_RAMP) / (A_GAL - A_RAMP) : 0; }, ring = (a) => { const d = deg(a); return d > A_IN && d < A_END; };
  const onArc = (dg, r, y, fn) => FN.at(b, HX + Math.cos(dg * D2R) * r, y, Math.sin(dg * D2R) * r, -PI / 2 - dg * D2R, fn); // a wall frame on the circle, facing the lift
  const arcCol = (r, a0, a1, top, y0 = -1, step = 2) => { const n = Math.max(1, Math.round((a1 - a0) / step)); for (let i = 0; i < n; i++) { const p = P((a0 + (a1 - a0) * i / n) * D2R, r, 0), q = P((a0 + (a1 - a0) * (i + 1) / n) * D2R, r, 0), t = typeof top === 'function' ? top((a0 + (a1 - a0) * (i + 0.5) / n) * D2R) : top; if (t > 1.2 || typeof top !== 'function') col(Math.min(p[0], q[0]) - 0.12, Math.min(p[2], q[2]) - 0.12, Math.max(p[0], q[0]) + 0.12, Math.max(p[2], q[2]) + 0.12, t, y0); } };
  const radCol = (dg, r0, r1, top) => { const n = Math.ceil((r1 - r0) / 0.8); for (let i = 0; i < n; i++) { const p = P(dg * D2R, r0 + (r1 - r0) * i / n, 0), q = P(dg * D2R, r0 + (r1 - r0) * (i + 1) / n, 0); col(Math.min(p[0], q[0]) - 0.12, Math.min(p[2], q[2]) - 0.12, Math.max(p[0], q[0]) + 0.12, Math.max(p[2], q[2]) + 0.12, top); } };
  const DOOR = 5.2; // degrees either side of the door
  for (let k = 0; k < N; k++) {
    const a0 = k * dA, a1 = a0 + dA, am = (a0 + a1) / 2, d = deg(am), rg = ring(am), h0 = hAt(a0 + 1e-7), h1 = hAt(a1 - 1e-7), rib = k % 10 === 5;
    // floor: polished concrete, a darker taxi ring, hazard edge round the shaft
    up(LIFT_R, LIFT_R + 0.7, a0, a1, 0.05, k % 2 ? 0x17171b : YEL); up(LIFT_R + 0.7, 17, a0, a1, 0.02, 0x5c5a62, F.STONE); up(17, 33.4, a0, a1, 0.02, 0x7c7880, F.STONE); up(33.4, R1, a0, a1, 0.02, 0x5c5a62, F.STONE);
    up(17, 17.14, a0, a1, 0.03, 0xf4f1ea); if (k % 4 < 2) up(33.3, 33.45, a0, a1, 0.03, 0xf2b51d);
    // ceiling: dark steel with three rings of light and the shaft's glowing collar
    down(SHAFT_R, rg ? R2 : R1, a0, a1, CH, 0x3b3945); inn(SHAFT_R + 0.02, a0, a1, CH - 0.9, CH, 0x4a4f58, F.METAL); out(SHAFT_R + 0.5, a0, a1, CH - 0.9, CH, 0x4a4f58, F.METAL); down(SHAFT_R, SHAFT_R + 0.5, a0, a1, CH - 0.9, k % 2 ? 0x17171b : YEL); out(SHAFT_R + 0.52, a0, a1, CH - 0.5, CH - 0.3, 0xff7ab8, F.EMIT);
    for (const [r, w] of [[19.5, 0.55], [29.5, 0.55]]) if (k % 10 !== 9) down(r, r + w, a0, a1, CH - 0.35, WARM, F.EMIT);
    if (rg) {
      if (k % 10 !== 9) down(42, 42.5, a0, a1, CH - 0.35, WARM, F.EMIT);
      // the deck, the wall under its edge, the glass rail on top
      up(R1, R2, a0, a1, h0 + 0.02, 0x625d6a, F.STONE, h1 + 0.02);
      if (h1 > 0.05) {
        inn(R1, a0, a1, 0, Math.max(0, h0 - 0.5), LOW, 255, 0, Math.max(0, h1 - 0.5)); inn(R1 - 0.03, a0, a1, Math.max(0, h0 - 0.5), h0 + 0.12, 0x8a8f9a, F.METAL, Math.max(0, h1 - 0.5), h1 + 0.12); inn(R1 - 0.06, a0, a1, Math.max(0, h0 - 0.3), Math.max(0.02, h0 - 0.18), ORANGE, F.EMIT, Math.max(0, h1 - 0.3), Math.max(0.02, h1 - 0.18));
        { const m = b; m.gl.quad(P(a0, R1 + 0.05, h0 + 1.02), P(a0, R1 + 0.05, h0 + 0.12), P(a1, R1 + 0.05, h1 + 0.12), P(a1, R1 + 0.05, h1 + 1.02), 0xffffff); } if (k % 2 === 0) inn(R1 + 0.02, a0, a0 + 0.0022, h0 + 0.12, h0 + 1.02, 0xc3c8ce, F.METAL); if (k % 2 === 0) out(R1 + 0.08, a0, a0 + 0.0022, h0 + 0.12, h0 + 1.02, 0xc3c8ce, F.METAL); up(R1 - 0.02, R1 + 0.12, a0, a1, h0 + 1.08, 0xc3c8ce, F.METAL, h1 + 1.08); inn(R1 - 0.02, a0, a1, h0 + 1.02, h0 + 1.08, 0xc3c8ce, F.METAL, h1 + 1.02, h1 + 1.08); out(R1 + 0.12, a0, a1, h0 + 1.02, h0 + 1.08, 0xc3c8ce, F.METAL, h1 + 1.02, h1 + 1.08);
      }
      inn(R2, a0, a1, h0, h0 + 1.15, LOW, 255, h1, h1 + 1.15); inn(R2, a0, a1, h0 + 1.15, CH, rib ? DARKW : WALL, F.STUCCO, h1 + 1.15, CH); inn(R2 - 0.04, a0, a1, h0 + 1.15, h0 + 1.24, 0xff7ab8, F.EMIT, h1 + 1.15, h1 + 1.24);
    } else {
      if (d > DOOR && d < 360 - DOOR) { inn(R1, a0, a1, 0, 2.4, LOW); inn(R1, a0, a1, 2.4, CH, WALL, F.STUCCO); inn(R1 - 0.04, a0, a1, 2.4, 2.5, 0xff7ab8, F.EMIT); }
      inn(R1 - 0.05, a0, a1, 7.6, 7.85, 0x3a3843); if (k % 5 !== 2) inn(R1 - 0.06, a0, a1, 8.3, 8.45, WARM, F.EMIT);
    }
  }
  // ends of the ring, columns and ceiling beams like the spokes of a wheel
  for (const [dg, r0, r1, y] of [[A_IN, R1, R2, 0], [A_END, R1, R2, GH]]) { const a = dg * D2R, p = P(a, r0, 0), q = P(a, r1, 0); b.quad([p[0], 0, p[2]], [q[0], 0, q[2]], [q[0], CH, q[2]], [p[0], CH, p[2]], WALL, F.STUCCO); b.quad([q[0], 0, q[2]], [p[0], 0, p[2]], [p[0], CH, p[2]], [q[0], CH, q[2]], WALL, F.STUCCO); radCol(dg, r0, r1, CH); void y; }
  for (let k = 0; k < 24; k++) { const dg = 7.5 + k * 15, rg = dg > A_IN && dg < A_END, R = rg ? R2 : R1; onArc(dg, R, 0, () => { b.boxMM(-0.2, CH - 0.7, 0, 0.2, CH - 0.05, R - SHAFT_R - 0.5, 0x4d4a58, F.METAL, { bottom: true }); const y = rg ? hAt(dg * D2R) : 0; b.boxMM(-0.38, y, 0, 0.38, CH - 0.7, 0.34, 0x4d4a58, F.METAL); b.boxMM(-0.4, y + 0.05, 0.02, 0.4, y + 0.6, 0.37, YEL); b.boxMM(-0.05, y + 1.4, 0.34, 0.05, CH - 1.4, 0.37, 0xffb24d, F.EMIT); b.boxMM(-0.7, CH - 1.7, 0, 0.7, CH - 0.7, 0.9, 0x4d4a58, F.METAL, { bottom: true }); }); }
  shaft(b, HX, 0, LD, CH - 0.05);
  // the doorway to the rest of the base
  b.boxMM(-8.5, 0, 2, -7.4, CH, 3.5, 0x8a8f9a, F.METAL); b.boxMM(-8.5, 0, -3.5, -7.4, CH, -2, 0x8a8f9a, F.METAL); b.boxMM(-8.5, 3.2, -2, -7.4, CH, 2, 0x55525f, F.METAL, { bottom: true }); col(-8.5, 2, -7.4, 3.6, CH); col(-8.5, -3.6, -7.4, -2, CH);
  K.onWall(b, -8.5, 0, -PI / 2, () => { for (const s of [-1, 1]) b.boxMM(s * 2.05 - 0.05, 0, 0, s * 2.05 + 0.05, 3.3, 0.06, 0xffb24d, F.EMIT); b.boxMM(-2.1, 3.2, 0, 2.1, 3.3, 0.06, 0xffb24d, F.EMIT); K.plate(b, 'SECURITY', 3.7, 4.2, 0.7, 0xffffff, 0x24222c); K.word(b, name.toUpperCase(), 0, 5.4, 0.05, 6.4, 0.8, 0xff8ac4, true, 1); });
  arcCol(R1, DOOR, A_IN, CH); arcCol(R1, A_END, 360 - DOOR, CH); arcCol(R2, A_IN, A_END, CH); arcCol(R1 + 0.05, A_RAMP, A_END, (a) => { const q = hAt(a); return q < 0.3 ? 0.2 : q + 1.05; });
  // painted ways: a walkway to the door, arrows up the ramp, a stand for every aircraft
  for (const s of [-1, 1]) b.boxMM(HX + LIFT_R + 0.9, 0.03, s * 1.3 - 0.06, -8.6, 0.036, s * 1.3 + 0.06, 0xf4f1ea); for (let x = HX + 15; x < -9; x += 2.4) b.boxMM(x, 0.03, -0.9, x + 1.2, 0.036, 0.9, 0x3d8a6a);
  [...PLANES.map((p) => p.a), ...MINE].forEach((dg, i) => onArc(dg, 25.2, 0, () => {
    const c = i < 3 ? 0xf2b51d : 0xff7ab8; b.boxMM(-0.08, 0.03, -7.6, 0.08, 0.036, 8.4, c); for (const [r0, r1] of [[6.5, 6.66]]) for (let k = 0; k < 40; k++) { if (k % 5 === 4) continue; const p = (a, r) => [Math.cos(a) * r, 0.036, Math.sin(a) * r], u = k / 40 * PI * 2, v = (k + 1) / 40 * PI * 2; b.quad(p(v, r0), p(v, r1), p(u, r1), p(u, r0), c); }
    b.boxMM(-1.1, 0.03, -8.4, 1.1, 0.04, -7.0, 0x24222c); b.push(new THREE.Matrix4().makeTranslation(0, 0.045, -7.35).multiply(new THREE.Matrix4().makeRotationX(-PI / 2))); K.word(b, `STAND ${i + 1}`, 0, -0.2, 0, 1.9, 0.42, 0xffffff, false); b.pop();
  }));
  for (let k = 0; k < 4; k++) onArc(76 + k * 11, 41.5, hAt((76 + k * 11) * D2R) + 0.06, () => { b.push(new THREE.Matrix4().makeRotationX(-0).multiply(new THREE.Matrix4().makeRotationZ(-GH / (48 * D2R * 41.5)))); b.tri([1.2, 0.02, 0], [-0.3, 0.02, 1.1], [-0.3, 0.02, -1.1], 0xf4f1ea); b.tri([1.2, 0.02, 0], [-0.3, 0.02, -1.1], [-0.3, 0.02, 1.1], 0xf4f1ea); b.boxMM(-1.4, 0.0, -0.35, -0.3, 0.02, 0.35, 0xf4f1ea); b.pop(); });
  // the car deck: numbered bays with a light over each, tool benches in between, a two-post lift at the far end
  for (let i = 0; i < CAP; i++) onArc(BAY_A(i) / D2R, R2, GH, () => {
    for (const s of [-1, 1]) b.boxMM(s * 1.95 - 0.06, 0.03, 0.5, s * 1.95 + 0.06, 0.036, 6.6, 0xf4f1ea); b.boxMM(-1.2, 0, 0.5, 1.2, 0.14, 0.75, YEL);
    K.plate(b, String(i + 1).padStart(2, '0'), 2.35, 1.3, 0.8, 0xffffff, 0x24222c); b.boxMM(-1.7, 3.5, 0.02, 1.7, 3.6, 0.1, WARM, F.EMIT, { bottom: true });
  });
  for (let i = 0; i < 9; i++) onArc((BAY_A(i) + BAY_A(i + 1)) / 2 / D2R, R2, GH, () => { if (i % 3 === 0) { FN.rbox(b, -1.2, 0, 0.45, 1.2, 0.92, 1.05, 0.03, 0xb3313f, F.METAL); b.boxMM(-1.24, 0.92, 0.42, 1.24, 0.96, 1.1, 0x2a2a30, F.METAL); for (let r = 0; r < 4; r++) for (const s of [-0.6, 0.6]) b.boxMM(s - 0.5, 0.1 + r * 0.2, 1.05, s + 0.5, 0.27 + r * 0.2, 1.07, 0xc9404e, F.METAL); b.boxMM(-1.2, 1.2, 0.36, 1.2, 2.2, 0.4, 0x24242c); for (let q = 0; q < 6; q++) b.boxMM(-1 + q * 0.36, 1.35 + (q % 2) * 0.1, 0.4, -0.93 + q * 0.36, 2.05, 0.43, [0xc3c8ce, YEL, 0xb3313f][q % 3], F.METAL); } else if (i % 3 === 1) for (let q = 0; q < 4; q++) b.cyl(0, 0.02 + q * 0.24, 0.95, 0.36, 0.22, 22, 0x17171b, F.RUBBER); else K.extinguisher(b, 0); });
  onArc(249, 43, GH, () => { for (const s of [-1, 1]) { b.boxMM(s * 1.5 - 0.16, 0, -0.2, s * 1.5 + 0.16, 3.4, 0.2, 0x2f6ad8, F.METAL); b.boxMM(s * 0.8 - 0.7, 0.9, -0.12, s * 0.8 + 0.7, 1.02, 0.12, 0x24242c, F.METAL); } b.boxMM(-1.6, 3.4, -0.16, 1.6, 3.6, 0.16, 0x2f6ad8, F.METAL); });
  onArc(125, R2, GH, () => { K.lockers(b, 7, 0x7a4a6a, 1.95, true); }); onArc(131, R2, GH, () => FN.at(b, 0, 0, 0.9, 0, () => { b.cyl(-0.4, 0, 0, 0.3, 0.9, 18, 0x2f6fb8, F.METAL); b.cyl(0.35, 0, 0.05, 0.3, 0.9, 18, 0xb3313f, F.METAL); }));
  // on the wall under the gallery: big letters and three store rooms
  onArc(187, R1, 0, () => { K.word(b, 'CAR DECK', 0, 1.7, 0.34, 9, 1.4, 0xf4f1ea, false, 1); }); for (const dg of [158, 214, 238]) onArc(dg, R1, 0, () => K.rollerDoor(b, 4, 3, 0x8a8f9a, 'STORE')); onArc(66, R2, 0, () => { K.word(b, 'CARS UP', 0, 4.6, 0.05, 5, 1.2, 0xffd27a, true, 1); });
  // the quiet side (between the stands and the door): fuel, a tug, crates, a work platform
  onArc(320, 31, 0, () => { FN.rbox(b, -3, 0.5, -1.1, 0.9, 2.3, 1.1, 0.5, 0xe9e4da, F.METAL); b.boxMM(-3, 1.2, -1.12, 0.9, 1.4, 1.12, 0xc4232b); FN.rbox(b, 1.1, 0.45, -1.05, 2.9, 2.2, 1.05, 0.2, 0xc4232b, F.METAL); b.boxMM(1.7, 1.35, -1.07, 2.75, 2.0, 1.07, 0x16202a, F.GLASS); b.boxMM(-3, 0.35, -0.9, 2.9, 0.55, 0.9, 0x24242c); for (const x of [-2.2, -1.2, 2.1]) for (const s of [-1, 1]) b.cyl(x, 0.42, s * 0.95 - 0.14, 0.42, 0.28, 18, 0x17171b, F.RUBBER, 'z'); for (const s of [-1, 1]) FN.at(b, -1, 0, s * 1.13, s > 0 ? 0 : PI, () => K.word(b, 'JET A-1', 0, 1.7, 0.01, 2, 0.3, 0x24242c, false)); });
  { const p = P(320 * D2R, 31, 0); col(p[0] - 2.6, p[2] - 2.6, p[0] + 2.6, p[2] + 2.6, 2.3); }
  onArc(343, 32.6, 0, () => { K.crate(b, 0, 0, 0, 0.1, 1.5, 0.9, 1.1); K.crate(b, 0.1, 0.92, 0, -0.1, 1.2, 0.7, 0.9, 0x6a7350); K.crate(b, 1.6, 0, 0.2, 0.3, 1.1, 0.8, 0.9, 0x4a5a34); K.pallet(b, -2, 0.1, 0.2, 1); }); { const p = P(343 * D2R, 32.6, 0); col(p[0] - 1.6, p[2] - 2.4, p[0] + 1.6, p[2] + 2.4, 1.6); }
  onArc(12, 32.8, 0, () => { K.pallet(b, 0, 0, 0, 0); K.pallet(b, 1.6, 0.1, 0.1, 2); }); { const p = P(12 * D2R, 32.8, 0); col(p[0] - 0.8, p[2] - 2, p[0] + 0.8, p[2] + 1.4, 1.4); }
  onArc(302, R1, 0, () => { K.videoWall(b, 4, 2, 1.1, 0.64, 3.0); K.desk(b, 0, 1.4, 0, { w: 3, screens: 3, col: 0x3a3843, seed: 2 }); }); { const p = P(302 * D2R, R1 - 1.4, 0); col(p[0] - 1.4, p[2] - 1.1, p[0] + 1.4, p[2] + 1.1, 1); }
  for (let k = 0; k < 10; k++) { const a = k * 36 * D2R; lit(HX + Math.cos(a) * 24.5, CH - 1.8, Math.sin(a) * 24.5); } for (let dg = 72; dg < 252; dg += 25) lit(HX + Math.cos(dg * D2R) * 42, 10.6, Math.sin(dg * D2R) * 42);
  lit(HX, CH + 5, 0);
}

// ================================================================ checkpoint, lobby, corridor, rooms
function rooms(b, { col, lit, spot, ox, oz, name }) {
  const segs = (a0, a1, gaps) => { const o = []; let at = a0; for (const g of gaps.slice().sort((p, q) => p[0] - q[0])) { if (g[0] > at) o.push([at, g[0]]); at = Math.max(at, g[1]); } if (at < a1) o.push([at, a1]); return o; };
  // a rectangular room: floor, ceiling, four walls with openings { N: [[from, to, height]] }
  const room = (k, o, gaps = {}) => {
    const [x0, z0, x1, z1, H] = RM[k], t = 0.2; K.floor(b, x0 - t, z0 - t, x1 + t, z1 + t, 0.012, o.floor, o.ff || 255); b.quad([x0, H, z0], [x1, H, z0], [x1, H, z1], [x0, H, z1], o.ceil || 0x3b3945, o.cf || 255);
    const W = (side) => { const ns = side === 'N' || side === 'S', a0 = ns ? x0 : z0, a1 = ns ? x1 : z1, p = side === 'N' ? z0 - t : side === 'S' ? z1 : side === 'W' ? x0 - t : x1, bx = (a, c, y0, y1) => (ns ? b.boxMM(a, y0, p, c, y1, p + t, o.wall, o.wf || F.STUCCO, { bottom: y0 > 0 }) : b.boxMM(p, y0, a, p + t, y1, c, o.wall, o.wf || F.STUCCO, { bottom: y0 > 0 }));
      for (const [a, c] of segs(a0 - (ns ? t : 0), a1 + (ns ? t : 0), gaps[side] || [])) { bx(a, c, 0, H); if (ns) col(a, p, c, p + t, H); else col(p, a, p + t, c, H); }
      for (const g of gaps[side] || []) if (g[2] < H) bx(g[0], g[1], g[2], H); };
    for (const s of 'NSWE') W(s);
    return { x0, z0, x1, z1, H, N: (x, fn) => K.onWall(b, x, z0, 0, fn), S: (x, fn) => K.onWall(b, x, z1, PI, fn), W: (z, fn) => K.onWall(b, x0, z, PI / 2, fn), E: (z, fn) => K.onWall(b, x1, z, -PI / 2, fn) };
  };
  const frame = (w, h2, c) => { for (const s of [-1, 1]) b.boxMM(s * (w / 2 + 0.07) - 0.07, 0, 0, s * (w / 2 + 0.07) + 0.07, h2 + 0.14, 0.05, c, F.METAL); b.boxMM(-w / 2 - 0.14, h2, 0, w / 2 + 0.14, h2 + 0.14, 0.05, c, F.METAL); };

  // ---- the checkpoint: walk through the arch, the guard's behind glass
  { const r = room('sec', { floor: 0x4a4852, ff: F.STONE, wall: 0x67636e, ceil: 0x2f2d37 }, { W: [[-2, 2, 3.2]], E: [[-1.5, 1.5, 2.7]] }), H = r.H;
    for (const s of ['N', 'S']) r[s](0.3, () => { b.boxMM(-7.7, 0, 0, 7.7, 1.2, 0.03, 0x4b3f56); b.boxMM(-7.7, 1.2, 0, 7.7, 1.26, 0.04, ORANGE, F.EMIT); });
    K.hazard(b, -7.2, -2.1, -6.8, 2.1, 0.03); K.floor(b, -6.6, -1.1, 8, 1.1, 0.022, 0x35323e, F.RUBBER); K.border(b, -6.6, -1.1, 8, 1.1, 0.08, YEL, 255, 0.026);
    K.scanArch(b, 1.2, 0, PI / 2, 1.9, 2.45); K.xray(b, 1.0, 2.7, PI / 2); col(0.4, 1.3, 1.6, 4.5, 1.5); for (const z of [-1.7, 1.25]) col(0.9, z, 1.5, z + 0.35, 2.4); K.gate(b, 1.2, -2.1, 1.0, PI / 2); K.turnstile(b, 5.2, 1.45, -PI / 2); K.turnstile(b, 5.2, -1.45, -PI / 2);
    // the glass box: desk, screens, the gun rack behind the guard
    b.boxMM(-6.4, 0, -4.3, -0.6, 1.05, -4.1, 0x55525f, F.METAL); b.gl.boxMM(-6.4, 1.05, -4.24, -0.6, 2.7, -4.18, 0xffffff); for (const x of [-6.4, -4.47, -2.53, -0.66]) b.boxMM(x, 1.05, -4.25, x + 0.06, 2.7, -4.17, 0x55525f, F.METAL); b.boxMM(-6.4, 2.7, -4.3, -0.6, 2.86, -4.1, 0x55525f, F.METAL); b.boxMM(-0.8, 0, -8, -0.6, 1.05, -4.1, 0x55525f, F.METAL); b.gl.boxMM(-0.74, 1.05, -8, -0.68, 2.7, -4.1, 0xffffff); col(-6.5, -4.4, -0.5, -4, 2.8); col(-0.9, -8, -0.5, -4, 2.8);
    K.desk(b, -3.6, -4.75, 0, { w: 2.6, screens: 3, col: 0x3a3843, seed: 5 }); FN.officeChair(b, -4.8, 0, -5.8, 0.4); r.N(-3.5, () => { K.gunWall(b, 3.4, 1.1); }); r.W(-6.2, () => K.videoWall(b, 2, 2, 0.8, 0.46, 1.5));
    r.S(-4, () => { K.lockers(b, 8, 0x5a5168, 1.95, true); }); r.S(4.6, () => { K.gunWall(b, 2.2, 1.1); K.plate(b, 'LEAVE IT HERE OR DON\'T', 2.5, 2.6, 0.3, 0xffd27a, 0x24222c); }); r.N(4, () => { K.noticeBoard(b, 2.2); K.extinguisher(b, 2); K.panelBox(b, -2, 1.2); });
    r.E(0, () => { frame(3, 2.7, 0x8a8f9a); K.exitSign(b, 3.0, 'LOBBY', 1.4); }); r.W(0, () => { frame(4, 3.2, 0x8a8f9a); K.exitSign(b, 3.5, 'HANGAR', 1.6); });
    for (const x of [-4, 1, 6]) for (const z of [-5.2, 0, 5.2]) K.troffer(b, x, H, z, 1.8, 0.4, 0xf2ecff); K.duct(b, 'x', -7.4, 8, H - 0.5, 3.4, 0.6, 0.35, 0x7a7684); K.tray(b, 'x', -7.4, 8, H - 0.2, -2.6); lit(-3, 3.8, -5); lit(1, 3.8, 1); lit(5, 3.8, 4); }

  // ---- the lobby: a stone floor, a glowing crest behind the front desk, somewhere to wait
  { const r = room('lob', { floor: 0x57505c, ff: F.STONE, wall: 0x8c8078, ceil: 0x2f2a33 }, { W: [[-1.5, 1.5, 2.7]], E: [[-2.4, 2.4, 3.1]] }), H = r.H, cx = 19;
    K.checker(b, 8.4, -11, 30, 11, 1.8, 0x5c5460, 0x6a616e, F.STONE, 0.018); K.border(b, 8.4, -11, 30, 11, 0.5, 0x2c2731, F.STONE, 0.026); for (const [rr, c] of [[3.6, K.GOLD], [3.45, 0x2c2731], [2.2, K.GOLD], [2.1, 0x8a3a62]]) K.disc(b, cx, 0.024 + (3.6 - rr) * 0.003, 1.2, rr, c, F.STONE, 48);
    for (const s of ['N', 'S']) r[s](cx, () => { K.slats(b, 21.4, 0, 3.4, 0x6a4632, 0.17); b.boxMM(-10.7, 3.4, 0, 10.7, 3.5, 0.08, ORANGE, F.EMIT); });
    r.N(cx, () => { FN.rbox(b, -3.6, 0.9, 0.04, 3.6, 4.7, 0.2, 0.05, 0x241f2a, F.STONE); K.flamingo(b, -1.75, 1.75, 0.24, 1.35, 0xff5fae); K.word(b, name.toUpperCase().replace(' BASE', ''), 1.05, 3.05, 0.22, 3.4, 0.62, 0xffe9c8, true, 1); K.word(b, 'BELOW THE CITY', 1.05, 2.5, 0.22, 3.2, 0.24, 0xff8ac4, true); b.boxMM(-3.7, 4.72, 0.02, 3.7, 4.78, 0.24, ORANGE, F.EMIT); });
    // the front desk
    FN.rbox(b, cx - 2.7, 0, -7.4, cx + 2.7, 1.08, -6.7, 0.06, 0x3a2a2a, F.WOOD); FN.rbox(b, cx - 2.8, 1.08, -7.5, cx + 2.8, 1.15, -6.6, 0.03, 0xe9e0d2, F.STONE); b.boxMM(cx - 2.6, 0.12, -6.69, cx + 2.6, 0.2, -6.67, ORANGE, F.EMIT); for (let i = 0; i < 26; i++) b.boxMM(cx - 2.6 + i * 0.205, 0.26, -6.7, cx - 2.5 + i * 0.205, 1.02, -6.66, 0x5a3d34, F.WOOD); col(cx - 2.8, -7.5, cx + 2.8, -6.6, 1.15);
    for (const s of [-1, 1]) { FN.at(b, cx + s * 1.3, 1.15, -7.1, PI, () => K.monitor(b, 0, 0.1, 0, 0.55, 0.34, s + 4)); FN.tableLamp(b, cx + s * 2.4, 1.15, -7.0); } FN.plant(b, cx - 4.4, 0, -9.8, { kind: 2, h: 2.6 }); FN.plant(b, cx + 4.4, 0, -9.8, { kind: 2, h: 2.6 });
    // waiting area on the other side
    FN.rug(b, cx, 0.03, 7.2, 0, 8.6, 4.6, 0x5a2b45, 0x7a3d5c); FN.sofa(b, cx, 0, 9.4, PI, { w: 3.2, col: 0x8a3a5a, pillow: 0xf2c14e }); FN.sofa(b, cx - 3.4, 0, 7, PI / 2, { w: 2.4, col: 0x4a4552, pillow: 0xff8ac4 }); FN.armchair(b, cx + 3.4, 0, 6.2, -PI / 2, { col: 0x4a4552 }); FN.armchair(b, cx + 3.4, 0, 8.0, -PI / 2, { col: 0x4a4552 }); FN.table(b, cx, 0, 7.1, 0, { w: 1.7, d: 0.9, h: 0.4, col: 0x3a2a2a }); col(cx - 1.7, 8.8, cx + 1.7, 10, 0.8); col(cx - 4, 5.7, cx - 2.9, 8.3, 0.8); col(cx + 2.9, 5.6, cx + 4, 8.6, 0.8); col(cx - 0.85, 6.6, cx + 0.85, 7.6, 0.4);
    r.S(cx, () => { FN.art(b, -5.6, 1.5, 0.08, 0, 1.6, 2.0, 3); FN.art(b, 5.6, 1.5, 0.08, 0, 1.6, 2.0, 5); FN.art(b, 0, 1.6, 0.08, 0, 3.0, 1.7, 1); }); for (const [x, z] of [[9.6, -9.8], [9.6, 9.8], [28.8, -9.8], [28.8, 9.8]]) K.column(b, x, z, H, 0.42, 0xd9cdbf); for (const [x, z] of [[9.6, -9.8], [9.6, 9.8], [28.8, -9.8], [28.8, 9.8]]) col(x - 0.5, z - 0.5, x + 0.5, z + 0.5, H);
    for (const rr of [1.8, 3.0, 4.2]) for (let k = 0; k < 40; k++) { const a = k / 40 * PI * 2, c = (k + 1) / 40 * PI * 2, y = H - 0.5 - (4.2 - rr) * 0.35, p = (q, R, yy) => [cx + Math.cos(q) * R, yy, 1.2 + Math.sin(q) * R]; b.quad(p(a, rr, y), p(a, rr + 0.12, y), p(c, rr + 0.12, y), p(c, rr, y), 0xffdcae, F.EMIT); b.quad(p(c, rr + 0.12, y + 0.14), p(c, rr + 0.12, y), p(a, rr + 0.12, y), p(a, rr + 0.12, y + 0.14), K.GOLD, F.METAL); b.quad(p(a, rr, y + 0.14), p(a, rr, y), p(c, rr, y), p(c, rr, y + 0.14), K.GOLD, F.METAL); }
    K.border(b, 8.9, -10.5, 29.5, 10.5, 0.01, 0x2f2a33); for (const z of [-10.4, 10.4]) b.boxMM(8.6, H - 0.12, z - 0.05, 29.8, H - 0.06, z + 0.05, 0xffb878, F.EMIT, { bottom: true });
    r.E(0, () => { frame(4.8, 3.1, K.GOLD); K.exitSign(b, 3.5, 'ROOMS · PLANNING', 3.2); }); r.W(0, () => { frame(3, 2.7, K.GOLD); K.exitSign(b, 3.0, 'SECURITY · HANGAR', 3.0); });
    lit(cx, 4.4, 1.2); lit(cx, 3, -5.4); lit(cx, 2.6, 7.4); lit(11, 4, 0); lit(27, 4, 0); }

  // ---- the corridor: ribs of light, a coloured line on the floor to every room
  { const r = room('hall', { floor: 0x4a4652, ff: F.STONE, wall: 0x6a646f, ceil: 0x2f2d37 }, { W: [[-2.4, 2.4, 3.1]], E: [[-1.7, 1.7, 2.9]], N: [[42.7, 45.3, 2.6], [68.2, 70.8, 2.6]], S: [[42.7, 45.3, 2.6], [68.2, 70.8, 2.6]] }), H = r.H;
    K.floor(b, 30, -1.5, 84, 1.5, 0.02, 0x35323e, F.CARPET); [[-1.9, 44, 0xffc27a, -3], [-2.2, 69.5, 0x5fd0ff, -3], [1.9, 44, 0xff7ab8, 3], [2.2, 69.5, 0x7ae0a0, 3]].forEach(([z, x, c, zz]) => { b.boxMM(30, 0.02, z - 0.06, x + 0.06, 0.026, z + 0.06, c); b.boxMM(x - 0.06, 0.02, Math.min(z, zz), x + 0.06, 0.026, Math.max(z, zz), c); });
    for (let x = 33; x < 84; x += 4.25) { if (Math.abs(x - 44) < 1.8 || Math.abs(x - 69.5) < 1.8) continue; for (const s of [-1, 1]) { b.boxMM(x - 0.22, 0, s * 3 - (s > 0 ? 0.24 : 0), x + 0.22, H, s * 3 + (s > 0 ? 0 : 0.24), 0x4a4552, F.METAL); b.boxMM(x - 0.04, 0.3, s * 2.76 - (s > 0 ? 0.03 : 0), x + 0.04, H, s * 2.76 + (s > 0 ? 0 : 0.03), 0xffcf9a, F.EMIT); } b.boxMM(x - 0.22, H - 0.22, -3, x + 0.22, H, 3, 0x4a4552, F.METAL, { bottom: true }); b.boxMM(x - 0.04, H - 0.25, -2.8, x + 0.04, H - 0.22, 2.8, 0xffcf9a, F.EMIT, { bottom: true }); }
    for (const [x, s, t, c] of [[44, 'N', 'LIVING AREA', 0xffc27a], [69.5, 'N', 'DRONE ROOM', 0x5fd0ff], [44, 'S', 'GYM', 0xff7ab8], [69.5, 'S', 'TUNNELS', 0x7ae0a0]]) r[s](x, () => { frame(2.6, 2.6, 0x8a8f9a); b.boxMM(-1.4, 2.76, 0, 1.4, 3.16, 0.06, 0x24222c); K.word(b, t, 0, 2.87, 0.066, 2.4, 0.2, c); b.boxMM(-1.4, 2.74, 0.02, 1.4, 2.77, 0.08, c, F.EMIT); });
    r.E(0, () => { frame(3.4, 2.9, K.GOLD); K.plate(b, 'PLANNING ROOM', 3.12, 3.4, 0.5, 0xffffff, 0x7a2648); }); r.N(56.6, () => FN.art(b, 0, 1.3, 0.02, 0, 1.6, 1.2, 2)); r.S(56.6, () => K.noticeBoard(b, 2.2)); r.N(35.6, () => K.extinguisher(b, 0)); r.S(77.5, () => FN.art(b, 0, 1.3, 0.02, 0, 1.6, 1.2, 4));
    K.pipe(b, 'x', 30, 84, H - 0.32, -2.6, 0.06, 0xa8644a); K.tray(b, 'x', 30, 84, H - 0.3, 2.5); for (let x = 35; x < 84; x += 8.5) lit(x, 3.2, 0); }

  // ---- the living area: kitchen, lounge round the screen, a bedroom behind glass blocks
  { const r = room('living', { floor: 0x8a6248, ff: F.WOOD, wall: 0xd8c8b4, ceil: 0xe6dccf }, { S: [[42.7, 45.3, 2.6]] }), H = r.H, y = 0;
    FN.kitchen(b, 37, y, -18.9, 0, 6.2, { col: 0x3f5a54, top: 0xe9e2d6 }); col(33.9, -19.4, 40.1, -18.3, 2.2); FN.rbox(b, 35, 0, -16.6, 39.2, 0.92, -15.6, 0.04, 0x3f5a54, F.WOOD); FN.rbox(b, 34.9, 0.92, -16.75, 39.3, 0.98, -15.4, 0.02, 0xe9e2d6, F.STONE); for (let i = 0; i < 4; i++) FN.stool(b, 35.6 + i * 1.05, 0, -14.8, 0.68, 0xa8605a); col(34.9, -16.75, 39.3, -15.4, 1); for (const x of [36, 38.2]) FN.pendant(b, x, H, -16.1, 1.5, 0xc9a75a, 0.2);
    FN.rbox(b, 40.4, 0, -19.3, 41.4, 2.15, -18.5, 0.04, 0xc3c8ce, F.METAL); b.boxMM(40.88, 0.1, -18.5, 40.92, 2.1, -18.49, 0x6a7078); col(40.4, -19.4, 41.4, -18.4, 2.1); spot('living', 'fridge', 40.9, -17.4);
    FN.rug(b, 37.4, 0.025, -8.6, 0, 5.8, 4.4, 0xa8605a, 0xd8a07a); FN.tvUnit(b, 33.2, y, -8.6, PI / 2, { col: 0x5a3a28, tv: 2.3, w: 3 }); FN.sofa(b, 39.6, y, -8.6, -PI / 2, { w: 3.4, col: 0x4f6a78, pillow: 0xff8a6a, chaise: 1 }); FN.armchair(b, 37, y, -5.6, PI, { col: 0xc9875a }); FN.table(b, 37.2, y, -8.6, PI / 2, { w: 1.5, d: 0.8, h: 0.4 }); FN.floorLamp(b, 40.4, 0, -11.0, 2.4); col(38.9, -10.4, 40.5, -6.8, 0.8); col(36.7, -9.4, 37.7, -7.8, 0.42); col(33, -10.2, 33.6, -7, 0.6); spot('living', 'tv', 36.0, -8.6, { r: 1.8 });
    // bedroom
    for (const [a, c] of [[-19.4, -14.6], [-11.4, -3.4]]) { b.boxMM(46.6, 0, a, 46.8, H, c, 0xd8c8b4, F.STUCCO); col(46.6, a, 46.8, c, H); } b.boxMM(46.6, 2.5, -14.6, 46.8, H, -11.4, 0xd8c8b4, F.STUCCO, { bottom: true }); K.floor(b, 46.8, -19.4, 55, -3.4, 0.02, 0x6a5a66, F.CARPET);
    FN.bed(b, 53.7, y, -13, -PI / 2, { w: 2.1, col: 0x7a3d5c, throw: 0xf2c14e, frame: 0x5a3a28 }); col(52.4, -14.2, 55, -11.8, 0.7); spot('living', 'bed', 51.6, -13, { lie: [ox + 53.8, oz - 13], yaw: PI / 2 }); for (const z of [-14.6, -11.4]) { FN.nightstand(b, 54.6, y, z, -PI / 2); FN.tableLamp(b, 54.6, 0.5, z); } r.E(-13, () => { FN.art(b, 0, 1.6, 0.02, 0, 2.2, 1.1, 6); });
    FN.wardrobe(b, 50.8, y, -19.05, 0, 4.4, 0xe9e2d6); col(48.6, -19.4, 53, -18.6, 2.4); spot('living', 'wardrobe', 50.8, -17.6); FN.rug(b, 51, 0.03, -13, 0, 3.4, 3.4, 0xe9d8c4, 0xd8a07a, true); FN.at(b, 51, 0, -4.4, PI, () => FN.shelf(b, 0, 0, 0, 0, { w: 2.6, h: 2.1, col: 0x5a3a28 })); FN.plant(b, 47.6, 0, -4.2, { kind: 0, h: 1.6 }); FN.plant(b, 33.8, 0, -12.6, { kind: 2, h: 2.2 }); FN.plant(b, 41.6, 0, -4.2, { kind: 1, h: 1.4 });
    for (const [x, z] of [[37, -13], [37, -8.6], [43.8, -9], [43.8, -15]]) K.troffer(b, x, H, z, 1.2, 0.5, 0xffe2b8); b.boxMM(46.9, H - 0.14, -19.2, 54.8, H - 0.08, -19.1, 0xffb878, F.EMIT, { bottom: true }); FN.pendant(b, 50.8, H, -9, 0.9, 0xc9a75a, 0.36); lit(37, 3, -14); lit(38, 2.8, -8.6); lit(44, 3.2, -10); lit(51, 2.7, -11); }

  // ---- the gym (its door is in the -z wall)
  { const r = room('gym', { floor: 0x2b2c32, ff: F.RUBBER, wall: 0x5a5662, ceil: 0x2a2831 }, { N: [[42.7, 45.3, 2.6]] }), g = gymRoom(b, r.x0, r.z0, r.x1, r.z1, r.H, { col: 0xff4f9a });
    for (const s of g.spots) { const e = Object.assign({}, s); delete e.k; delete e.x; delete e.z; if (e.lie) e.lie = [ox + s.lie[0], oz + s.lie[1]]; spot('gym', 'gym', s.x, s.z, e); } for (const s of g.solids) col(...s); for (const [x, z] of [[38, 8], [50, 8], [38, 15], [50, 15]]) lit(x, 3.4, z); }

  // ---- the drone room: three pilots' desks under a wall of maps, the fleet on racks
  { const r = room('drone', { floor: 0x2c2f3a, ff: F.RUBBER, wall: 0x3c4252, ceil: 0x1f222c }, { S: [[68.2, 70.8, 2.6]] }), H = r.H;
    r.N(69.5, () => { FN.rbox(b, -9, 0.9, 0, 9, 4.0, 0.12, 0.05, 0x14161d); FN.at(b, 0, 0, 0.12, 0, () => K.videoWall(b, 7, 3, 1.32, 0.78, 1.1)); }); b.boxMM(59.2, H - 0.12, -19.2, 79.8, H - 0.06, -19.1, 0x3fb8ff, F.EMIT, { bottom: true });
    b.boxMM(62, 0, -16.6, 77, 0.24, -11.4, 0x3a3f4e, F.METAL); b.boxMM(62, 0.18, -11.4, 77, 0.22, -11.36, 0x5fd0ff, F.EMIT);
    [64.5, 69.5, 74.5].forEach((x, i) => { FN.at(b, x, 0, -15.6, PI, () => { FN.rbox(b, -1.9, 0.24, -0.5, 1.9, 1.02, 0.4, 0.05, 0x24262f, F.METAL); FN.rbox(b, -2.0, 1.0, -0.6, 2.0, 1.06, 0.5, 0.02, 0x4a5162, F.METAL); }); for (const s of [-1, 0, 1]) FN.at(b, x + s * 1.2, 0, -15.75, s * -0.35, () => K.monitor(b, 0, 1.16, 0, 1.05, 0.6, i * 3 + s + 1)); FN.officeChair(b, x, 0.24, -14.1, PI, 0x2b2d36); b.boxMM(x - 0.16, 1.06, -15.2, x + 0.16, 1.12, -15.0, 0xc4232b, F.METAL); col(x - 2, -16.2, x + 2, -15, 1.1); });
    spot('drone', 'drone', 69.5, -14.2, { yaw: PI, r: 2.2 });
    for (const [x, a] of [[59.35, PI / 2], [79.65, -PI / 2]]) for (const z of [-10.4, -7]) FN.at(b, x, 0, z, a, () => { for (const s of [-1.2, 1.2]) for (const e of [0, 0.7]) b.boxMM(s - 0.03, 0, e - 0.03, s + 0.03, 2.3, e + 0.03, 0x4a5162, F.METAL); for (const yy of [0.5, 1.2, 1.9]) { b.boxMM(-1.2, yy, 0, 1.2, yy + 0.04, 0.7, 0x4a5162, F.METAL); for (const s of [-0.6, 0.6]) { FN.rbox(b, s - 0.16, yy + 0.1, 0.18, s + 0.16, yy + 0.22, 0.52, 0.04, 0x1c1d22); for (const p of [-1, 1]) for (const q of [-1, 1]) { b.boxMM(s + (p > 0 ? 0 : -0.3), yy + 0.17, 0.35 + q * 0.2 - 0.02, s + (p > 0 ? 0.3 : 0), yy + 0.19, 0.35 + q * 0.2 + 0.02, 0x3a3d46); b.cyl(s + p * 0.3, yy + 0.2, 0.35 + q * 0.2, 0.13, 0.01, 16, 0x8a92a4, F.GLASS); } b.boxMM(s - 0.04, yy + 0.12, 0.52, s + 0.04, yy + 0.18, 0.53, p3(s, yy), F.EMIT); } } });
    for (const x of [59.4, 79.6]) col(x - 0.7, -11.8, x + 0.7, -5.6, 2.3); for (const x of [64, 69.5, 75]) K.tube(b, x, H, -9, 3, 'x', 0xa8c8ff); r.S(63, () => K.noticeBoard(b, 2)); r.S(76, () => { for (let i = 0; i < 3; i++) FN.at(b, -0.7 + i * 0.66, 0, 0.5, 0, () => K.rack(b, 0, 0, 0, i * 4, 0x5fd0ff)); }); col(74.7, -4.4, 77.3, -3.4, 2.1); lit(69.5, 2.4, -16.6); lit(64, 3.8, -9); lit(75, 3.8, -9); }

  // ---- the old service tunnels
  { const r = room('tunnel', { floor: 0x5a5852, ff: F.WALK, wall: 0x8a5a48, wf: F.BRICK, ceil: 0x3a3833 }, { N: [[68.2, 70.8, 2.6]], E: [[14.4, 18.6, 4.3]] }), H = r.H, E = TUN.end;
    K.floor(b, 59, 14.3, E, 18.8, 0.016, 0x2c2a2a, F.ASPH); b.boxMM(80, 0, 14.2, E, 4.3, 14.4, 0x6a4a3e, F.BRICK); b.boxMM(80, 0, 18.6, E, 4.3, 18.8, 0x6a4a3e, F.BRICK); b.boxMM(80, 4.3, 14.2, E, 4.5, 18.8, 0x3a3833, 255, { top: false, bottom: true }); b.boxMM(E, 0, 14.2, E + 0.3, 4.5, 18.8, 0x0c0c0e);
    for (let x = 83; x < E; x += 6) for (const z of [14.42, 18.5]) b.boxMM(x, 3.1, z, x + 1.6, 3.25, z + 0.08, 0xffd9a0, F.EMIT); for (let x = 81; x < E; x += 5) { b.boxMM(x, 0, 14.4, x + 0.4, 4.3, 14.6, 0x4a3a34); b.boxMM(x, 0, 18.4, x + 0.4, 4.3, 18.6, 0x4a3a34); b.boxMM(x, 4.1, 14.4, x + 0.4, 4.3, 18.6, 0x4a3a34, 255, { bottom: true }); }
    for (const s of [-0.7, 0.7]) b.boxMM(60, 0.03, TUN.track + s - 0.05, E, 0.13, TUN.track + s + 0.05, 0xb3a89a, F.METAL); for (let x = 60; x < E; x += 0.9) b.boxMM(x, 0.016, TUN.track - 1.1, x + 0.28, 0.05, TUN.track + 1.1, 0x5a4030, F.WOOD); col(79.7, 14.4, 80.3, 18.6, 4.3);
    b.cyl(80, 1.05, 14.4, 0.05, 4.2, 12, 0xc4232b, 255, 'z'); for (let k = 0; k < 7; k++) b.cyl(80, 1.05, 14.5 + k * 0.6, 0.055, 0.3, 12, 0xf4f1ea, 255, 'z'); K.hazard(b, 59, 13.7, 80, 14.1, 0.03);
    r.S(69.5, () => { FN.rbox(b, -4.2, 2.6, 0.02, 4.2, 3.5, 0.1, 0.03, 0x1f3a34); K.word(b, 'SERVICE TUNNELS', 0, 3.04, 0.11, 7.6, 0.3, 0xffffff, true, 1); K.word(b, 'ONE WAY ONLY', 0, 2.74, 0.11, 3, 0.18, 0xffd27a); }); K.pipe(b, 'x', 59, E, H - 0.9, 18.3, 0.12, 0xa8644a); K.pipe(b, 'x', 59, E, H - 1.3, 18.35, 0.07, 0x8a9096); K.tray(b, 'x', 59, 80, H - 0.3, 5);
    for (const [x, z] of [[62, 8], [77, 8]]) { K.wallColumn(b, x, z, H, 0.8, YEL); col(x - 0.4, z - 0.4, x + 0.4, z + 0.4, H); } FN.at(b, 72.5, 0, 12.4, PI, () => { FN.rbox(b, -1.1, 0.42, -0.25, 1.1, 0.5, 0.25, 0.02, 0x7a5236, F.WOOD); for (const s of [-0.9, 0.9]) b.boxMM(s - 0.04, 0, -0.2, s + 0.04, 0.42, 0.2, 0x24242c, F.METAL); }); K.crate(b, 61, 0, 5.2, 0.2, 1.2, 0.8, 0.9); K.crate(b, 78.4, 0, 5, -0.2, 1.2, 0.8, 0.9, 0x6a4a34); r.W(10, () => { K.lockers(b, 5, 0x5a6a44); K.panelBox(b, 2, 1.2); }); FN.pendant(b, 66, H, 11.4, 1.4, 0x3a5a4a, 0.3); FN.pendant(b, 73, H, 11.4, 1.4, 0x3a5a4a, 0.3); lit(66, 3.2, 11.4); lit(73, 3.2, 11.4); lit(90, 3, 16.5); lit(110, 3, 16.5); }

  // ---- the planning room: stepped ceiling, the city glowing on the table, the job on the wall
  { const r = room('plan', { floor: 0x4a3a3c, ff: F.WOOD, wall: 0x5f5058, ceil: 0x2a232b }, { W: [[-1.7, 1.7, 2.9]] }), H = r.H, cx = 97;
    K.floor(b, 86.6, -9.6, 109, 9.6, 0.02, 0x3a2f3c, F.CARPET); K.border(b, 86.6, -9.6, 109, 9.6, 0.12, K.GOLD, F.METAL, 0.026);
    for (const [e, y] of [[0, H - 0.5], [1.3, H - 0.25]]) { for (const s of [-1, 1]) { b.boxMM(cx - 9 + e, y, s * (6 - e) - 0.1, cx + 9 - e, H, s * (6 - e) + 0.1, 0x3d333f, 255, { bottom: true }); b.boxMM(cx + s * (9 - e) - 0.1, y, -6 + e, cx + s * (9 - e) + 0.1, H, 6 - e, 0x3d333f, 255, { bottom: true }); b.boxMM(cx - 9 + e, y - 0.03, s * (5.86 - e) - 0.05, cx + 9 - e, y + 0.03, s * (5.86 - e) + 0.05, e ? 0xff8ac4 : 0xffcf9a, F.EMIT, { bottom: true }); b.boxMM(cx + s * (8.86 - e) - 0.05, y - 0.03, -6 + e, cx + s * (8.86 - e) + 0.05, y + 0.03, 6 - e, e ? 0xff8ac4 : 0xffcf9a, F.EMIT, { bottom: true }); } }
    // the table: black glass in a walnut ring, Miami in light, the tower they all want
    FN.rbox(b, cx - 5.4, 0, -2.4, cx + 5.4, 0.62, 2.4, 0.2, 0x241d26, F.WOOD); FN.rbox(b, cx - 6, 0.62, -3.2, cx + 6, 0.86, 3.2, 0.12, 0x5a3a2c, F.WOOD); FN.rbox(b, cx - 5.2, 0.84, -2.4, cx + 5.2, 0.9, 2.4, 0.05, 0x0c1420, F.GLASS); b.boxMM(cx - 5.4, 0.55, -2.46, cx + 5.4, 0.6, 2.46, 0xff8ac4, F.EMIT); col(cx - 6, -3.2, cx + 6, 3.2, 0.9);
    const wt = (x0, z0, x1, z1, h2, c) => b.boxMM(cx + x0, 0.9, z0, cx + x1, 0.9 + h2, z1, c, F.EMIT); wt(-5, -2.2, -1.2, 2.2, 0.012, 0x123c44); wt(1.2, -2.2, 3.4, 2.2, 0.012, 0x123c44); wt(-1.2, -0.7, 1.2, -0.6, 0.02, 0x2a8a9a); wt(-1.2, 1.0, 1.2, 1.1, 0.02, 0x2a8a9a); for (let i = 0; i < 90; i++) { const x = i % 3 ? -4.9 + (i * 37 % 100) / 100 * 3.5 : 1.35 + (i * 53 % 100) / 100 * 1.9, z = -2.1 + (i * 71 % 100) / 100 * 4.1, q = 0.05 + (i * 13 % 7) / 7 * (Math.abs(x + 1.9) < 0.8 ? 0.5 : 0.16); wt(x, z, x + 0.15, z + 0.15, q, i % 11 ? 0x1f7a8a : 0xb84a80); } wt(-2.05, -0.12, -1.8, 0.13, 0.95, 0x3a6ab8);
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) FN.officeChair(b, cx - 4.4 + i * 2.2, 0, s * 4.1, s > 0 ? PI : 0, 0x3a2a34);
    // the board: a steel wall with the job on it, lit from above
    r.N(cx, () => { FN.rbox(b, -6.2, 0.7, 0.02, 6.2, 4.6, 0.12, 0.05, 0x30283a, F.METAL); b.boxMM(-6, 0.85, 0.12, 6, 4.45, 0.13, 0x3d3348); b.boxMM(-6.2, 4.75, 0.1, 6.2, 4.82, 0.5, 0x24202a, F.METAL); b.boxMM(-6, 4.72, 0.3, 6, 4.75, 0.45, 0xffe2b8, F.EMIT, { bottom: true });
      b.boxMM(-2.4, 1.2, 0.13, 2.4, 4.1, 0.14, 0x1a2c4a); for (let i = 0; i <= 12; i++) b.boxMM(-2.3 + i * 0.383, 1.3, 0.14, -2.29 + i * 0.383, 4.0, 0.142, 0x35507a); for (const [x0, y0, x1, y1] of [[-1.8, 1.7, 1.6, 1.73], [-1.8, 3.5, 1.6, 3.53], [-1.8, 1.7, -1.77, 3.5], [1.57, 1.7, 1.6, 3.5], [-0.4, 1.7, -0.37, 3.5], [-0.4, 2.6, 1.6, 2.63]]) b.boxMM(x0, y0, 0.142, x1, y1, 0.146, 0xcfe4ff, F.EMIT);
      for (let i = 0; i < 10; i++) { const x = (i % 5) * 0.62 + (i < 5 ? -5.7 : 2.75), y0 = 1.3 + ((i * 7) % 4) * 0.7; b.boxMM(x, y0, 0.13, x + 0.5, y0 + 0.62, 0.137, 0xf4f0e6); b.boxMM(x + 0.04, y0 + 0.14, 0.137, x + 0.46, y0 + 0.58, 0.139, [0x5a7a9a, 0x9a6a5a, 0x5a8a6a, 0x7a6a9a][i % 4]); b.cyl(x + 0.25, y0 + 0.6, 0.137, 0.025, 0.03, 8, 0xc4232b, 255, 'z'); } K.word(b, 'THE JOB', 0, 5.2, 0.05, 5, 0.8, 0xff8ac4, true, 1); });
    r.E(0, () => { K.videoWall(b, 5, 2, 2.3, 1.32, 1.3); b.boxMM(-6.6, 0.4, 0, 6.6, 0.46, 0.1, 0xff8ac4, F.EMIT); }); FN.rbox(b, 110.6, 0, -5, 111.7, 0.85, 5, 0.05, 0x3a2a2e, F.WOOD); col(110.6, -5, 112, 5, 0.9);
    r.S(104, () => { K.lockers(b, 10, 0x6a4a5c, 2.05, true); K.plate(b, 'GEAR', 2.3, 1.6, 0.42, 0xffffff, 0x7a2648); }); r.S(98.4, () => K.gunWall(b, 4.2, 1.0)); r.S(90, () => { K.slats(b, 6, 0, 3.2, 0x5a3a2c, 0.18); }); FN.sofa(b, 90, 0, 12.4, PI, { w: 3.2, col: 0x7a2f4e, pillow: 0xf2c14e }); FN.table(b, 90, 0, 10.6, 0, { w: 1.4, d: 0.7, h: 0.4, col: 0x3a2a2e }); FN.barCart(b, 86, 0, 12.6, PI); col(88.2, 11.8, 91.8, 13.6, 0.8); col(101.8, 13, 106.2, 13.6, 2);
    for (const [x, z] of [[85.4, -12.6], [111, -12.6], [111, 12.6]]) FN.plant(b, x, 0, z, { kind: 2, h: 2.4 }); r.W(0, () => { frame(3.4, 2.9, K.GOLD); }); for (const z of [-7.6, 7.6]) r.W(z, () => { K.slats(b, 9.4, 0, 3.4, 0x5a3a2c, 0.18); FN.art(b, 0, 1.4, 0.08, 0, 2.2, 1.5, z > 0 ? 3 : 0); });
    lit(cx, 4.6, 0); lit(cx, 3.8, -9.6); lit(106, 3.6, 6); lit(90, 3, 9); lit(88, 3.6, -6); }
}
const p3 = (s, y) => (s + y > 1.4 ? 0x3dff8b : 0x5fd0ff);
