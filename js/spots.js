// The mission places in the city (SPOTS in map.js): Salazar's warehouse, La Brisa and the four Equalix safe houses.
// Each one is rebuilt on the footprint of the real city building it claimed, with its door on that building's street
// front, so it sits in its block like everything else. Local frame: x along the front wall, +z out of it (the front
// wall is at z = D/2), y up.
import * as THREE from './three.js';
import { F } from './models.js';
import { poiToWorld } from './map.js';
import { text, textPx } from './archi.js';

const Y0 = 0.15, ROOF = 0x6b6e73;

export function buildSpot(city, bd) {
  const S = bd.spot;
  const M = new THREE.Matrix4().makeTranslation(S.cx, 0, S.cz).multiply(new THREE.Matrix4().makeRotationY(S.yaw));
  const c = { city, S, b: city.B(S.cx, S.cz), d: city.D(S.cx, S.cz), hw: S.W / 2, hd: S.D / 2, H: S.H, dx: S.doorLx, walk: S.walk, top: S.H };
  c.b.push(M); c.d.push(M);
  LOOKS[S.look](c);
  c.b.pop(); c.d.pop();
  city.collider(bd.x0, bd.z0, bd.x1, bd.z1, c.top + 3, 'building');
  bd.top = c.top;
}

const B = (c, x0, y0, z0, x1, y1, z1, col, flag = 255, o) => c.b.boxMM(x0, y0, z0, x1, y1, z1, col, flag, o);
const D = (c, x0, y0, z0, x1, y1, z1, col, flag = 255, o) => c.d.boxMM(x0, y0, z0, x1, y1, z1, col, flag, o);
// the block itself (nobody goes inside these) with a parapet round the roof
function body(c, col, cap = col, parapet = 0.5) {
  const { hw, hd, H } = c;
  B(c, -hw, Y0, -hd, hw, H, hd, col, 255, { topCol: ROOF });
  if (!parapet) return;
  B(c, -hw - 0.05, H, hd - 0.3, hw + 0.05, H + parapet, hd + 0.05, cap); B(c, -hw - 0.05, H, -hd - 0.05, hw + 0.05, H + parapet, -hd + 0.3, cap);
  B(c, -hw - 0.05, H, -hd, -hw + 0.3, H + parapet, hd, cap); B(c, hw - 0.3, H, -hd, hw + 0.05, H + parapet, hd, cap);
  c.top = H + parapet;
}
// lettering on the front wall: centred, fitted into w x h, standing proud by z
function letters(c, str, y, w, h, col, flag = F.EMIT, z = 0.33) {
  const px = textPx(str, w, h);
  c.d.push(new THREE.Matrix4().makeTranslation(0, 0, c.hd + z));
  text(c.d, str, 0, y + (h - px * 5) / 2, 0, px, col, flag);
  c.d.pop();
}
function door(c, x, w, h, col, frame) {
  D(c, x - w / 2, Y0, c.hd, x + w / 2, h, c.hd + 0.1, col, F.METAL);
  if (frame !== undefined) { D(c, x - w / 2 - 0.12, Y0, c.hd, x - w / 2, h + 0.12, c.hd + 0.14, frame); D(c, x + w / 2, Y0, c.hd, x + w / 2 + 0.12, h + 0.12, c.hd + 0.14, frame); D(c, x - w / 2 - 0.12, h, c.hd, x + w / 2 + 0.12, h + 0.12, c.hd + 0.14, frame); }
  D(c, x + w / 2 - 0.22, Y0 + 1.0, c.hd + 0.1, x + w / 2 - 0.1, Y0 + 1.08, c.hd + 0.17, 0xc9a75a, F.METAL); // the handle
}
function roller(c, x0, x1, h, col) {
  D(c, x0, Y0, c.hd, x1, h, c.hd + 0.1, col, F.METAL);
  for (let y = Y0 + 0.3; y < h - 0.1; y += 0.32) D(c, x0, y, c.hd + 0.1, x1, y + 0.04, c.hd + 0.13, 0x50565c);
  D(c, x0 - 0.2, h, c.hd, x1 + 0.2, h + 0.5, c.hd + 0.35, 0x2a2d33);
}
// window positions along the front, every `step` metres, kept clear of the door
function slots(c, step, clear, margin = 1.2) {
  const out = [], n = Math.floor((c.hw * 2 - margin * 2) / step);
  for (let i = 0; i <= n; i++) { const x = -c.hw + margin + (c.hw * 2 - margin * 2 - n * step) / 2 + i * step; if (Math.abs(x - c.dx) >= clear) out.push(x); }
  return out;
}
const at = (c, lx, lz) => { const [x, z] = poiToWorld(c.S, lx, lz); return { x, z }; };

const LOOKS = {
  // the FBI's evidence warehouse (Equalix chapter 12): pale concrete, one steel door, a roller door and cameras everywhere
  evidence(c) {
    const { hw, hd, H, dx } = c;
    body(c, 0xb9b6ad, 0x8f8c84, 0.5);
    for (let x = -hw + 2; x < hw - 1; x += 4) D(c, x - 0.12, Y0, hd, x + 0.12, H, hd + 0.1, 0xa5a29a);
    const r0 = -hw + 2.2, r1 = Math.min(r0 + 6, dx - 3);
    roller(c, r0, r1, 4.6, 0x7d838a);
    door(c, dx, 1.3, 2.4, 0x2f3338, 0x8f8c84);
    D(c, dx - 0.4, 2.75, hd, dx + 0.4, 2.95, hd + 0.45, 0xfff2cc, F.EMIT);
    B(c, -hw + 0.8, H - 2.3, hd, hw - 0.8, H - 0.8, hd + 0.25, 0x1b2a44);
    letters(c, 'FEDERAL EVIDENCE STORAGE', H - 2.15, c.hw * 2 - 3, 1.1, 0xf2f2f2, F.EMIT, 0.28);
    for (const x of [-hw + 0.6, hw - 0.6, dx + 1.1]) { D(c, x - 0.15, H - 3.1, hd + 0.05, x + 0.15, H - 2.9, hd + 0.5, 0xe8e8e8); D(c, x - 0.05, H - 3.06, hd + 0.5, x + 0.05, H - 2.96, hd + 0.52, 0xff3030, F.EMIT); }
    D(c, dx + 1.0, 1.2, hd, dx + 1.35, 1.6, hd + 0.08, 0x1a1a1a); D(c, dx + 1.1, 1.3, hd + 0.08, dx + 1.25, 1.45, hd + 0.09, 0x30ff60, F.EMIT); // card reader
    D(c, -hw + 2, c.top - 0.6, -hd + 2, -hw + 4.2, c.top + 0.7, -hd + 3.4, 0x9aa0a6);
  },
  // Salazar's warehouse: navy corrugated steel, a roller door, the walk-in door on the right, BARRACUDA IMPORTS in cyan
  warehouse(c) {
    const { hw, hd, H, dx } = c;
    body(c, 0x2f4d66, 0x1d3347, 0.6);
    for (let x = -hw + 0.45; x < hw - 0.2; x += 0.9) D(c, x - 0.06, Y0, hd, x + 0.06, H - 2.5, hd + 0.05, 0x264058);
    for (let z = -hd + 0.45; z < hd - 0.2; z += 0.9) for (const s of [-1, 1]) D(c, s * hw - (s > 0 ? 0 : 0.05), Y0, z - 0.06, s * hw + (s > 0 ? 0.05 : 0), H - 0.2, z + 0.06, 0x264058);
    const r1 = Math.min(dx - 2.2, -hw + 7.5), r0 = Math.max(-hw + 1.2, r1 - 6);
    roller(c, r0, r1, 4.8, 0x8a9096);
    for (const x of [r0 - 0.45, r1 + 0.45]) { c.d.cyl(x, Y0, hd + 0.5, 0.14, 1.0, 8, 0xffd23f); c.d.cyl(x, Y0 + 1.0, hd + 0.5, 0.15, 0.08, 8, 0x111111); }
    door(c, dx, 1.2, 2.4, 0x3a3f45, 0x1d3347);
    D(c, dx - 0.35, 2.75, hd, dx + 0.35, 2.95, hd + 0.45, 0xfff2cc, F.EMIT);
    // sign band + name, a camera over the door
    B(c, -hw + 0.7, H - 2.4, hd, hw - 0.7, H - 0.7, hd + 0.3, 0x10202e);
    D(c, -hw + 0.8, H - 2.35, hd + 0.3, hw - 0.8, H - 2.3, hd + 0.32, 0x29f0ff, F.EMIT);
    letters(c, 'BARRACUDA IMPORTS', H - 2.2, c.hw * 2 - 2.4, 1.2, 0x29f0ff);
    D(c, dx + 0.6, 3.3, hd + 0.05, dx + 0.9, 3.5, hd + 0.55, 0x1a1a1a); D(c, dx + 0.66, 3.32, hd + 0.55, dx + 0.84, 3.48, hd + 0.57, 0xff3030, F.EMIT);
    // drums between the doors, an AC unit and a vent on the roof
    if (dx - 0.8 - (r1 + 0.8) > 1.2) for (let k = 0; k < 2; k++) c.d.cyl(r1 + 1.3 + k * 0.7, Y0, hd + 0.45, 0.3, 0.9, 10, 0x1d4fd8);
    D(c, -hw + 2, c.top - 0.6, -hd + 2, -hw + 4.2, c.top + 0.7, -hd + 3.4, 0x9aa0a6);
    c.d.cyl(hw - 2.5, c.top - 0.6, -2, 0.45, 1.6, 8, 0x8a8f96, F.METAL);
  },

  // La Brisa: white stucco and teal, big windows, a striped awning, a terrace of tables on the sidewalk out front
  cafe(c) {
    const { hw, hd, H, dx } = c, TEAL = 0x1fb5a8;
    body(c, 0xf7f1e6, TEAL, 0.4);
    D(c, -hw, Y0, hd, hw, 0.55, hd + 0.04, 0xd8cfc0);
    for (const [x0, x1] of [[-hw + 0.7, dx - 1.0], [dx + 1.0, hw - 0.7]]) {
      if (x1 - x0 < 0.6) continue;
      D(c, x0, 0.6, hd, x1, 2.75, hd + 0.04, 0x2a3d52, F.WIN);
      for (let x = x0; x <= x1 + 0.01; x += (x1 - x0) / Math.max(1, Math.round((x1 - x0) / 1.6))) D(c, x - 0.05, 0.6, hd + 0.04, x + 0.05, 2.75, hd + 0.08, 0xffffff);
    }
    D(c, dx - 0.8, Y0, hd, dx + 0.8, 2.6, hd + 0.05, 0x203040, F.WIN); D(c, dx - 0.05, Y0, hd + 0.05, dx + 0.05, 2.6, hd + 0.08, 0xffffff);
    D(c, -hw, 2.85, hd, hw, 3.0, hd + 0.08, TEAL);
    // the awning, white and teal stripes, sloping out over the terrace
    const P = Math.max(1.2, Math.min(2.2, c.walk - 0.9)), n = Math.max(4, Math.round(hw * 2 / 0.8)), sw = (hw * 2 - 0.2) / n;
    for (let i = 0; i < n; i++) {
      const x0 = -hw + 0.1 + i * sw, x1 = x0 + sw, col = i % 2 ? TEAL : 0xffffff, ya = 3.55, yb = 3.0;
      c.d.hexa([[x0, ya, hd], [x1, ya, hd], [x1, yb, hd + P], [x0, yb, hd + P], [x0, ya + 0.06, hd], [x1, ya + 0.06, hd], [x1, yb + 0.06, hd + P], [x0, yb + 0.06, hd + P]], col, 255, { bottom: true });
      D(c, x0, yb - 0.28, hd + P, x1, yb + 0.06, hd + P + 0.03, col);
    }
    // the name in pink neon above it
    const sw2 = Math.min(hw * 2 - 1.5, 7.5);
    B(c, -sw2 / 2, 3.75, hd, sw2 / 2, 4.95, hd + 0.15, 0x16121a);
    letters(c, 'LA BRISA', 3.85, sw2 - 0.6, 1.0, 0xff5fa2, F.EMIT, 0.17);
    // the terrace: a planter rail along the curb side with a gap at the door, tables and chairs
    const T = Math.max(2.2, Math.min(4.2, c.walk - 1.3)), tz = hd + T * 0.5;
    for (const [x0, x1] of [[-hw + 0.4, dx - 1.2], [dx + 1.2, hw - 0.4]]) {
      if (x1 - x0 < 0.6) continue;
      D(c, x0, Y0, hd + T - 0.3, x1, Y0 + 0.5, hd + T, 0x8a6a48); D(c, x0 + 0.05, Y0 + 0.5, hd + T - 0.27, x1 - 0.05, Y0 + 0.78, hd + T - 0.03, 0x3c8d3a);
    }
    const tables = [];
    for (let x = -hw + 1.7; x <= hw - 1.6; x += 2.6) {
      if (Math.abs(x - c.dx) < 1.7) continue;
      c.d.cyl(x, Y0, tz, 0.06, 0.72, 6, 0x333333); c.d.cyl(x, Y0 + 0.72, tz, 0.45, 0.04, 12, 0xffffff);
      for (const s of [-1, 1]) { D(c, x + s * 0.78 - 0.22, Y0, tz - 0.22, x + s * 0.78 + 0.22, Y0 + 0.45, tz + 0.22, 0x3a2414); D(c, x + s * 1.0 - 0.04, Y0 + 0.45, tz - 0.22, x + s * 1.0 + 0.04, Y0 + 0.98, tz + 0.22, 0x3a2414); }
      tables.push(x);
    }
    // the table Salazar always takes: the one just right of the door (he likes to see who walks in)
    const tx = tables.length ? tables.reduce((a, x) => (Math.abs(x - (dx + 2.6)) < Math.abs(a - (dx + 2.6)) ? x : a), tables[0]) : dx + 2.6;
    const seat = at(c, tx + 0.78, tz), facing = at(c, tx, tz);
    c.S.table = at(c, tx, tz);
    c.S.seat = { x: seat.x, z: seat.z, yaw: Math.atan2(facing.x - seat.x, facing.z - seat.z) };
    c.S.terrace = T;
    for (const s of [-1, 1]) { const x = s * (hw - 0.45); c.d.cyl(x, Y0, hd + 0.5, 0.35, 0.6, 8, 0xc9a77a); c.d.cyl(x, Y0 + 0.6, hd + 0.5, 0.45, 0.9, 8, 0x2f8a3a, 255, 'y', 0.15); }
  },

  // Little Havana safe house: a yellow two-storey house, teal shutters, a balcony, a tiled lip on the roof
  house(c) {
    const { hw, hd, H, dx } = c;
    body(c, 0xf9e2a6, 0xf1d68c, 0.35);
    D(c, -hw, Y0, hd, hw, 0.6, hd + 0.04, 0xd9c48a);
    door(c, dx, 1.2, 2.4, 0x5a3a22, 0xffffff);
    D(c, dx - 0.9, Y0, hd, dx + 0.9, Y0 + 0.15, hd + 0.6, 0xd8cfc0);
    const win = (x, y) => { D(c, x - 0.55, y, hd, x + 0.55, y + 1.4, hd + 0.04, 0x2a3d52, F.WIN); for (const s of [-1, 1]) D(c, x + s * 0.55 - (s > 0 ? 0 : 0.45), y, hd, x + s * 0.55 + (s > 0 ? 0.45 : 0), y + 1.4, hd + 0.08, 0x2a9d8f); D(c, x - 0.7, y - 0.12, hd, x + 0.7, y, hd + 0.18, 0xffffff); };
    for (const x of slots(c, 3, 1.6)) win(x, 1.0);
    for (const x of slots(c, 3, 0)) win(x, 4.0);
    // the balcony over the door
    D(c, dx - 1.8, 3.6, hd, dx + 1.8, 3.75, hd + 0.9, 0xeeeeee);
    for (let x = dx - 1.75; x <= dx + 1.76; x += 0.35) D(c, x - 0.02, 3.75, hd + 0.84, x + 0.02, 4.7, hd + 0.88, 0x1a1a1a);
    D(c, dx - 1.8, 4.7, hd + 0.82, dx + 1.8, 4.76, hd + 0.9, 0x1a1a1a);
    c.d.hexa([[-hw - 0.2, H - 0.2, hd - 0.2], [hw + 0.2, H - 0.2, hd - 0.2], [hw + 0.2, H - 0.2, hd + 0.7], [-hw - 0.2, H - 0.2, hd + 0.7], [-hw - 0.2, H + 0.4, hd - 0.2], [hw + 0.2, H + 0.4, hd - 0.2], [hw + 0.2, H - 0.05, hd + 0.7], [-hw - 0.2, H - 0.05, hd + 0.7]], 0xb5562f, 255, { bottom: true });
  },

  // Wynwood loft: three floors of red brick, steel-framed windows, a mural on the ground floor, a water tank on top
  loft(c) {
    const { hw, hd, H, dx } = c;
    body(c, 0x9a4a3a, 0xd8cfc0, 0.5);
    door(c, dx, 1.3, 2.5, 0x2a2d33, 0x1a1a1a);
    for (const fy of [4.2, 7.9]) for (const x of slots(c, 3.2, 0, 1.6)) {
      D(c, x - 1.1, fy, hd, x + 1.1, fy + 2.3, hd + 0.04, 0x2a3d52, F.WIN);
      D(c, x - 0.04, fy, hd + 0.04, x + 0.04, fy + 2.3, hd + 0.07, 0x1a1a1a); D(c, x - 1.1, fy + 1.12, hd + 0.04, x + 1.1, fy + 1.18, hd + 0.07, 0x1a1a1a);
      D(c, x - 1.25, fy + 2.3, hd, x + 1.25, fy + 2.5, hd + 0.1, 0xd8cfc0);
    }
    D(c, -hw, 3.7, hd, hw, 3.85, hd + 0.12, 0xd8cfc0);
    // the mural, left and right of the door
    const cols = [0xff2fa0, 0xffe14d, 0x29f0ff, 0x3dff8b, 0xb05cff, 0xff7b3a];
    for (const [x0, x1] of [[-hw + 0.4, dx - 1.1], [dx + 1.1, hw - 0.4]]) {
      const w = x1 - x0; if (w < 1) continue;
      const n = Math.max(2, Math.round(w / 1.4));
      for (let i = 0; i < n; i++) D(c, x0 + i * w / n, 0.4, hd, x0 + (i + 1) * w / n, 3.4, hd + 0.03, cols[(i + Math.round(x0)) % cols.length]);
      D(c, x0, 1.6, hd + 0.03, x1, 2.0, hd + 0.05, 0x111111);
    }
    const tx = hw - 3, tz = -hd + 3;
    for (const [ox, oz] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) D(c, tx + ox - 0.06, c.top - 0.5, tz + oz - 0.06, tx + ox + 0.06, c.top + 1.4, tz + oz + 0.06, 0x3a2a20);
    c.d.cyl(tx, c.top + 1.4, tz, 1.15, 2.1, 10, 0x6a4a32); c.d.cyl(tx, c.top + 3.5, tz, 1.2, 0.6, 10, 0x4a3424, 255, 'y', 0.1);
  },

  // Coconut Grove boathouse: grey-blue boards, a gable roof facing the street, big barn doors, a life ring
  boathouse(c) {
    const { hw, hd, H, dx } = c, WOOD = 0x7f97a3, R = Math.min(2.6, hw * 0.45);
    body(c, WOOD, WOOD, 0);
    for (let y = Y0 + 0.35; y < H; y += 0.35) D(c, -hw, y, hd, hw, y + 0.04, hd + 0.03, 0x6a808c);
    c.b.hexa([[-hw - 0.35, H, -hd], [hw + 0.35, H, -hd], [hw + 0.35, H, hd + 0.3], [-hw - 0.35, H, hd + 0.3], [0, H + R, -hd], [0, H + R, -hd], [0, H + R, hd + 0.3], [0, H + R, hd + 0.3]], 0x3d4a52, 255, { bottom: true, frontCol: WOOD, backCol: WOOD });
    c.top = H + R;
    // barn doors (white X bracing) on the left, the people door on the right
    const b1 = Math.min(dx - 1.4, -hw + 6), b0 = Math.max(-hw + 0.8, b1 - 4.4), bm = (b0 + b1) / 2;
    D(c, b0, Y0, hd, b1, 3.4, hd + 0.08, 0x5d7280);
    for (const [x0, x1] of [[b0, bm], [bm, b1]]) {
      D(c, x0, Y0, hd + 0.08, x0 + 0.12, 3.4, hd + 0.12, 0xffffff); D(c, x1 - 0.12, Y0, hd + 0.08, x1, 3.4, hd + 0.12, 0xffffff);
      D(c, x0, 3.28, hd + 0.08, x1, 3.4, hd + 0.12, 0xffffff); D(c, x0, Y0, hd + 0.08, x1, Y0 + 0.12, hd + 0.12, 0xffffff);
      const m = new THREE.Matrix4().makeTranslation((x0 + x1) / 2, (Y0 + 3.4) / 2, hd + 0.1).multiply(new THREE.Matrix4().makeRotationZ(Math.atan2(3.25, x1 - x0)));
      c.d.push(m); c.d.box(0, -0.06, 0, Math.hypot(x1 - x0, 3.25) - 0.2, 0.12, 0.04, 0xffffff); c.d.pop();
    }
    door(c, dx, 1.2, 2.3, 0x3d4a52, 0xffffff);
    c.d.cyl(dx + 1.2, 1.6, hd + 0.08, 0.38, 0.06, 14, 0xff6a20, 255, 'z'); c.d.cyl(dx + 1.2, 1.6, hd + 0.1, 0.2, 0.06, 14, 0xffffff, 255, 'z');
  },

  // Allapattah garage: cinderblock, two roller doors, a faded AUTO REPAIR sign, tyres stacked by the corner
  garage(c) {
    const { hw, hd, H, dx } = c;
    body(c, 0xb5a58d, 0x9a8b74, 0.4);
    for (let y = Y0 + 0.8; y < H; y += 0.8) D(c, -hw, y, hd, hw, y + 0.03, hd + 0.02, 0x9a8b74);
    const r1 = dx - 1.4, r0 = Math.max(-hw + 0.8, r1 - 8.8), rm = (r0 + r1) / 2;
    if (r1 - r0 > 6) { roller(c, r0, rm - 0.3, 3.8, 0x6a7078); roller(c, rm + 0.3, r1, 3.8, 0x6a7078); }
    else roller(c, r0, r1, 3.8, 0x6a7078);
    door(c, dx, 1.1, 2.3, 0x3a3f45, 0x2a2d33);
    B(c, -hw + 0.6, H - 1.7, hd, hw - 0.6, H - 0.5, hd + 0.12, 0xe8e2d0);
    letters(c, 'AUTO REPAIR', H - 1.6, c.hw * 2 - 2.2, 1.0, 0x8a2a20, 255, 0.14);
    for (let k = 0; k < 4; k++) c.d.cyl(-hw + 0.6, Y0 + k * 0.25, hd + 0.6, 0.36, 0.24, 10, 0x141414);
  },
};
