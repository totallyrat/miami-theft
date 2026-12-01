// Underground Bases: two compounds out in the Everglades and South Dade (Zamazama Estates → Bases).
// Drive or walk onto the round lift and ride it down. Underneath: the lift bay, a garage for 5 cars that opens
// straight into the rest of the bunker (same concrete, steel and orange light), a workshop, and through the
// steel frame the conference room, where you plan the biggest job yet: the Government Raid.
import * as THREE from './three.js';
import { G, bus, dist, fmtMoney, escapeHtml } from './game.js';
import { GeoBuilder, F } from './models.js';
import { MAT } from './render.js';
import { BASES } from './map.js';
import { text, textPx } from './archi.js';
import { VEH } from './vehicles.js';

const W = 72, D = 46, H = 7, LIFT = [-26, 0], LIFT_R = 7, BAYS = [-14.5, -7.75, -1, 5.75, 12.5], CAP = 5;
const ORANGE = 0xff8a1f, TEAL = 0x29f0ff, STEEL = 0x5a5f66, CONC = 0x8a877f, YEL = 0xffd23f;
const DOWN = 6;

function liftDisc(r, col) {
  const b = new GeoBuilder(), N = 28;
  for (let k = 0; k < N; k++) {
    const a0 = k / N * Math.PI * 2, a1 = (k + 1) / N * Math.PI * 2;
    b.tri([0, 0.12, 0], [Math.cos(a1) * r, 0.12, Math.sin(a1) * r], [Math.cos(a0) * r, 0.12, Math.sin(a0) * r], col);
    b.tri([0, 0.13, 0], [Math.cos(a1) * r * 0.25, 0.13, Math.sin(a1) * r * 0.25], [Math.cos(a0) * r * 0.25, 0.13, Math.sin(a0) * r * 0.25], k % 2 ? 0x111111 : YEL, F.EMIT);
    b.quad([Math.cos(a0) * r, 0.12, Math.sin(a0) * r], [Math.cos(a1) * r, 0.12, Math.sin(a1) * r], [Math.cos(a1) * r, -2, Math.sin(a1) * r], [Math.cos(a0) * r, -2, Math.sin(a0) * r], 0x3a3d42);
  }
  for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; b.box(Math.cos(a) * r * 0.62, 0.12, Math.sin(a) * r * 0.62, 0.5, 0.03, 0.5, 0x2a2d33); }
  return b.build();
}

function buildInterior(scene, ox, oz, name) {
  const b = new GeoBuilder();
  const bx = (x0, z0, x1, z1, y0, y1, col, flag = 255, o) => b.boxMM(ox + Math.min(x0, x1), y0, oz + Math.min(z0, z1), ox + Math.max(x0, x1), y1, oz + Math.max(z0, z1), col, flag, o);
  const wall = (x0, z0, x1, z1, col = CONC, h = H) => { bx(x0, z0, x1, z1, 0, h, col); G.city.collider(ox + Math.min(x0, x1), oz + Math.min(z0, z1), ox + Math.max(x0, x1), oz + Math.max(z0, z1), h, 'wall', -1); };
  const solid = (x0, z0, x1, z1, h, col, flag) => { bx(x0, z0, x1, z1, 0, h, col, flag); G.city.collider(ox + Math.min(x0, x1), oz + Math.min(z0, z1), ox + Math.max(x0, x1), oz + Math.max(z0, z1), h, 'wall', -1); };
  const lights = [];
  const lamp = (x, z, col = 0xfff0d8) => { bx(x - 1.6, z - 0.12, x + 1.6, z + 0.12, H - 0.25, H - 0.1, col, F.EMIT, { bottom: true }); lights.push(ox + x, H - 0.6, oz + z); };
  const sign = (str, x, y, z, yaw, w, col = 0xffffff, plate = 0x1c1d21, h = 0.7) => {
    b.push(new THREE.Matrix4().makeTranslation(ox + x, 0, oz + z).multiply(new THREE.Matrix4().makeRotationY(yaw)));
    b.box(0, y, -0.04, w, h, 0.06, plate); text(b, str, 0, y + (h - textPx(str, w - 0.3, h - 0.2) * 5) / 2, 0, textPx(str, w - 0.3, h - 0.2), col, F.EMIT);
    b.pop();
  };
  // shell: floor, ceiling with steel beams, walls
  bx(-W / 2, -D / 2, W / 2, D / 2, -0.1, 0.02, 0x4a4c50);
  bx(-W / 2, -D / 2, W / 2, D / 2, H, H + 0.3, 0x2a2c30, 255, { top: false, bottom: true });
  for (let x = -32; x <= 32; x += 8) bx(x - 0.25, -D / 2, x + 0.25, D / 2, H - 0.7, H, STEEL, F.METAL, { bottom: true });
  wall(-W / 2 - 0.4, -D / 2 - 0.4, W / 2 + 0.4, -D / 2); wall(-W / 2 - 0.4, D / 2, W / 2 + 0.4, D / 2 + 0.4);
  wall(-W / 2 - 0.4, -D / 2, -W / 2, D / 2); wall(W / 2, -D / 2, W / 2 + 0.4, D / 2);
  for (const z of [-D / 2 + 0.05, D / 2 - 0.05]) bx(-W / 2, z - 0.03, W / 2, z + 0.03, 1.2, 1.35, ORANGE, F.EMIT);
  // the lift bay: a round shaft wall open towards the garage, hazard ring, the platform (separate mesh)
  const [lx, lz] = LIFT, N = 24, R = LIFT_R + 1.2;
  for (let k = 0; k < N; k++) {
    const a0 = k / N * Math.PI * 2, a1 = (k + 1) / N * Math.PI * 2, am = (a0 + a1) / 2;
    if (Math.cos(am) > 0.55) continue; // the opening into the garage (+x)
    const x0 = lx + Math.cos(a0) * R, z0 = lz + Math.sin(a0) * R, x1 = lx + Math.cos(a1) * R, z1 = lz + Math.sin(a1) * R;
    b.quad([ox + x1, 0, oz + z1], [ox + x0, 0, oz + z0], [ox + x0, H, oz + z0], [ox + x1, H, oz + z1], 0x6a6c70);
    G.city.collider(ox + Math.min(x0, x1) - 0.2, oz + Math.min(z0, z1) - 0.2, ox + Math.max(x0, x1) + 0.2, oz + Math.max(z0, z1) + 0.2, H, 'wall', -1);
    b.quad([ox + lx + Math.cos(a1) * (R - 0.6), 0.04, oz + lz + Math.sin(a1) * (R - 0.6)], [ox + lx + Math.cos(a1) * R, 0.04, oz + lz + Math.sin(a1) * R], [ox + lx + Math.cos(a0) * R, 0.04, oz + lz + Math.sin(a0) * R], [ox + lx + Math.cos(a0) * (R - 0.6), 0.04, oz + lz + Math.sin(a0) * (R - 0.6)], k % 2 ? 0x111111 : YEL, F.EMIT);
  }
  sign('LIFT · SURFACE', lx, 5.2, lz - R + 0.2, 0, 4.2, 0xffffff, 0x1c1d21, 0.6);
  // the garage: 5 bays on the north side, numbers, lane arrows, steel columns
  for (let i = 0; i < CAP; i++) {
    const x = BAYS[i];
    for (const s of [-1, 1]) bx(x + s * 3.1 - 0.08, -D / 2 + 0.5, x + s * 3.1 + 0.08, -14, 0.02, 0.03, YEL, F.EMIT);
    sign(`BAY ${i + 1}`, x, 4.0, -D / 2 + 0.45, 0, 2.2, 0x111111, YEL, 0.55);
    bx(x - 1.2, -D / 2 + 0.3, x + 1.2, -D / 2 + 0.5, 0, 0.4, 0x3a3d42);
  }
  for (const x of [-18, -4.4, 9.1]) solid(x - 0.35, -12.6, x + 0.35, -11.9, H, STEEL, F.METAL);
  for (let x = -16; x < 14; x += 6) bx(x, -0.2, x + 3, 0.2, 0.02, 0.03, 0xf2f2f2);
  // the workshop (south): benches, a car lift, tyre stacks, tool walls
  solid(-18, D / 2 - 2, -6, D / 2 - 0.4, 0.95, 0x5a5f66, F.METAL); bx(-18, D / 2 - 0.45, -6, D / 2 - 0.4, 1.2, 3.0, 0x8a8f96, F.METAL);
  for (let i = 0; i < 6; i++) bx(-17.5 + i * 2, D / 2 - 0.5, -16.5 + i * 2, D / 2 - 0.42, 1.5 + (i % 3) * 0.4, 2.4, [ORANGE, 0xd62828, 0x1d4fd8][i % 3]);
  for (const s of [-1, 1]) solid(2 + s * 2.8 - 0.25, 15, 2 + s * 2.8 + 0.25, 15.6, 3.2, 0xd62828);
  for (let k = 0; k < 4; k++) b.cyl(ox + 10, 0.2 + k * 0.5, oz + 20, 0.4, 0.4, 10, 0x141414, 96);
  // the conference room behind a steel frame: low wall + uprights, so the whole base is one space
  wall(15.8, -D / 2, 16.2, -2.2, 0x3a3d42, 1.1); wall(15.8, 2.2, 16.2, D / 2, 0x3a3d42, 1.1);
  for (let z = -D / 2 + 2; z < D / 2; z += 4) if (Math.abs(z) > 3) solid(15.75, z - 0.15, 16.25, z + 0.15, H, STEEL, F.METAL);
  bx(15.8, -D / 2, 16.2, D / 2, H - 1.2, H - 0.9, STEEL, F.METAL);
  bx(16.2, -D / 2, W / 2, D / 2, 0.02, 0.03, 0x1c1e22);
  // the table with the holo map of Miami (the Government Tower glowing), chairs, wall screens
  solid(21, -3.2, 33, 3.2, 0.85, 0x1c1d21); bx(21, -3.2, 33, 3.2, 0.85, 0.9, ORANGE, F.EMIT, { top: false });
  bx(22, -2.4, 32, 2.4, 0.9, 0.92, 0x0c2a3a, F.EMIT);
  for (let i = 0; i < 14; i++) bx(22.3 + (i % 7) * 1.4, -2 + Math.floor(i / 7) * 2.6, 23 + (i % 7) * 1.4, -1.2 + Math.floor(i / 7) * 2.6, 0.92, 0.92 + 0.1 + (i * 37 % 9) * 0.08, TEAL, F.EMIT);
  bx(26.6, -0.4, 27.4, 0.4, 0.92, 2.2, 0x5fb0ff, F.EMIT);
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { bx(22.4 + i * 2.4, s * 4.2 - 0.3, 23 + i * 2.4, s * 4.2 + 0.3, 0, 0.5, 0x2a2d33); bx(22.4 + i * 2.4, s * 4.5 - 0.08, 23 + i * 2.4, s * 4.5 + 0.08, 0.5, 1.2, 0x2a2d33); }
  bx(W / 2 - 0.3, -8, W / 2 - 0.1, 8, 1.5, 5.2, 0x111111);
  for (let i = 0; i < 3; i++) bx(W / 2 - 0.32, -7.5 + i * 5.2, W / 2 - 0.3, -3 + i * 5.2, 1.8, 4.9, [0x3a8adf, 0x12305a, 0x3a8adf][i], F.EMIT);
  // the planning board (north wall) and the gear lockers (south wall)
  bx(20, -D / 2 + 0.4, 32, -D / 2 + 0.5, 1.2, 4.2, 0x30353c, F.METAL);
  bx(20.2, -D / 2 + 0.5, 31.8, -D / 2 + 0.52, 1.35, 4.05, 0x12305a, F.EMIT);
  for (let i = 0; i < 5; i++) bx(20.6 + i * 2.2, -D / 2 + 0.52, 21.8 + i * 2.2, -D / 2 + 0.54, 1.6 + (i % 2) * 1.1, 2.6 + (i % 2) * 1.1, [0xffffff, 0x5fb0ff][i % 2]);
  sign('GOVERNMENT RAID', 26, 4.4, -D / 2 + 0.6, 0, 8, 0xffffff, 0x8a1a1a, 0.6);
  for (let i = 0; i < 6; i++) solid(20 + i * 1.8, D / 2 - 1.1, 21.6 + i * 1.8, D / 2 - 0.4, 2.3, 0x3a4a3a, F.METAL);
  sign(escapeHtml(name).toUpperCase(), 0, 5.6, D / 2 - 0.45, Math.PI, 12, ORANGE, 0x111214, 0.8);
  for (let x = -12; x <= 10; x += 11) for (const z of [-17, -4, 9]) lamp(x, z);
  for (const [x, z] of [[24, -14], [24, 0], [24, 14], [32, -8], [32, 8]]) lamp(x, z, 0xd8ecff);
  lamp(lx, lz - 4, 0xffe0b8); lamp(lx, lz + 4, 0xffe0b8);
  const mesh = new THREE.Mesh(b.build(), MAT.city);
  mesh.matrixAutoUpdate = false; mesh.updateMatrix(); mesh.visible = false;
  scene.add(mesh);
  return {
    mesh, lights, camMax: 6.5, name,
    lift: [ox + lx, oz + lz], board: [ox + 26, oz - D / 2 + 2], locker: [ox + 25, oz + D / 2 - 2.2],
    bays: BAYS.map((x) => ({ x: ox + x, z: oz - D / 2 + 4.5, yaw: 0 })),
  };
}

export class Bases {
  constructor(scene) {
    this.scene = scene;
    this.list = BASES.map((B, i) => ({ ...B, i, loc: 'base:' + B.id, ox: 10200 + i * 320, oz: 800 }));
    this.at = null;                       // the base you're inside
    this.ride = null;                     // the lift in motion
    this.spawned = [];                    // cars parked in the base right now
    const geo = liftDisc(LIFT_R, 0x8a8f96);
    for (const B of this.list) {
      B.pad = new THREE.Mesh(geo, MAT.lite);
      B.pad.position.set(B.x, 0, B.z);
      scene.add(B.pad);
      // what the heist system needs to know about it (like a warehouse)
      B.site = { id: B.id, name: B.name, base: true, cx: B.x, cz: B.z, yaw: 0, price: B.price,
        rect: { x0: B.x - 34, x1: B.x + 34, z0: B.z - 34, z1: B.z + 34 }, vanSpot: [B.x + 14, B.z + 12], walkDoor: [B.x, B.z], board: null, locker: null };
    }
  }
  owned(B) { return (G.save.data.bases || []).includes(B.id); }
  sites() { return this.list.map((B) => B.site); }
  ensure(B) {
    if (!B.inside) {
      B.inside = buildInterior(this.scene, B.ox, B.oz, B.name);
      B.inPad = new THREE.Mesh(B.pad.geometry, MAT.lite); B.inPad.visible = false;
      B.inPad.position.set(B.inside.lift[0], 0, B.inside.lift[1]); this.scene.add(B.inPad);
      B.site.board = B.inside.board; B.site.locker = B.inside.locker;
    }
    return B.inside;
  }
  stored(B) { return G.save.data.garage.filter((r) => r.loc === B.loc); }

  // ---------------------------------------------- prompts (called from places.update)
  prompt() {
    const P = G.player, pc = P.char, v = pc.vehicle;
    if (this.ride || P.state !== 'alive') return;
    const px = v ? v.x : pc.x, pz = v ? v.z : pc.z, slow = !v || Math.abs(v.speed) < 1.5;
    if (!this.at) {
      for (const B of this.list) {
        if (dist(px, pz, B.x, B.z) > LIFT_R - 0.5) continue;
        if (!this.owned(B)) { G.places.setPrompt(`⛁ ${B.name}: for sale on Zamazama Estates → Bases (${fmtMoney(B.price)})`, null); return; }
        if (v && !this.canStore(B, v)) { G.places.setPrompt(this.stored(B).length >= CAP && !(v.ownedRec && v.ownedRec.loc === B.loc) ? `⛁ The ${B.name} garage is full (${CAP}/${CAP})` : `⛁ That doesn't fit in the base garage`, null); return; }
        if (!slow) { G.places.setPrompt('⛁ Stop on the lift', null); return; }
        G.places.setPrompt(`⛁ Lift ↓ ${B.name}`, () => this.down(B));
      }
      return;
    }
    const B = this.at, I = B.inside;
    if (dist(px, pz, I.lift[0], I.lift[1]) < LIFT_R - 0.5) { if (slow) G.places.setPrompt('⛁ Lift ↑ the surface', () => this.up(B)); else G.places.setPrompt('⛁ Stop on the lift', null); return; }
    if (v) return;
    if (dist(pc.x, pc.z, I.board[0], I.board[1]) < 2.4) {
      const J = G.heists && G.heists.job;
      G.places.setPrompt(J ? '🗂️ Heist board: cancel the job' : '🗂️ Plan the Government Raid', () => (J ? G.heists.confirmCancel() : G.heists.openBoard(B.site, ['gov'])));
    }
    const J = G.heists && G.heists.job;
    if (J && J.stage === 'gear' && dist(pc.x, pc.z, I.locker[0], I.locker[1]) < 2.4) G.places.setPrompt('🔫 Grab the gear (rifle, shotgun, armor)', () => G.heists.grabGear());
  }
  canStore(B, v) {
    if (!['car', 'bike'].includes(v.kind) || v.police || v.def.len > 7.5) return false;
    if (v.ownedRec && v.ownedRec.loc === B.loc) return true;
    return this.stored(B).length < CAP;
  }

  // ---------------------------------------------- the lift
  down(B) { this.ride = { B, dir: -1, t: 0, v: G.player.char.vehicle || null }; if (this.ride.v) this.ride.v.frozen = true; bus.emit('sound', 'elevator'); }
  up(B) { this.ride = { B, dir: 1, t: 0, v: G.player.char.vehicle || null }; if (this.ride.v) this.ride.v.frozen = true; bus.emit('sound', 'elevator'); }
  get riding() { return !!this.ride; }
  update(dt) {
    const R = this.ride;
    if (this.at) this.animateInside(dt);
    if (!R) return;
    R.t += dt;
    const P = G.player, pc = P.char, v = R.v, B = R.B;
    const k = Math.min(1, R.t / 2.6), y = R.dir < 0 ? -DOWN * k * k : -DOWN * (1 - k) * (1 - k);
    // ride the platform: the surface pad going down, or the inside one coming up
    if (R.dir < 0) { B.pad.position.y = y; if (v) { v.y = y; v.vx = v.vz = 0; } else { pc.y = y; pc.vx = pc.vz = 0; } }
    else if (B.inPad) { const yy = -DOWN * k; B.inPad.position.y = yy * 0.4; if (v) v.y = yy * 0.4; else pc.y = yy * 0.4; }
    if (R.t < 2.6) return;
    this.ride = null;
    G.ui.fade();
    if (R.dir < 0) this.enter(B, v); else this.leave(B, v);
    if (v) v.frozen = false;
  }
  enter(B, v) {
    const I = this.ensure(B), P = G.player;
    B.pad.position.y = 0;
    this.at = B; I.mesh.visible = true; B.inPad.visible = true; B.inPad.position.y = 0;
    P.interior = I;
    const [lx, lz] = I.lift;
    if (v) {
      const rec = G.save.garageStore(v, B.loc);
      if (rec) { v.ownedRec = rec; v.owned = true; rec.out = true; }
      v.x = lx; v.z = lz; v.y = 0; v.yaw = Math.PI / 2; v.vx = v.vz = 0; v.speed = 0; P.camYaw = Math.PI / 2;
    } else P.spawnAt(lx + 2, lz, Math.PI / 2);
    this.spawnParked(B, v);
    G.ui.toast(`⛁ ${B.name} · ${this.stored(B).length}/${CAP} cars in the garage`, 2500);
    bus.emit('enterBase', B);
  }
  leave(B, v) {
    const P = G.player, I = B.inside;
    I.mesh.visible = false; B.inPad.visible = false; B.inPad.position.y = 0;
    this.at = null; P.interior = null;
    for (const s of this.spawned) if (s !== v && !s.removed) G.vehicles.remove(s);
    this.spawned = [];
    if (v) { if (v.ownedRec) v.ownedRec.out = true; v.x = B.x; v.z = B.z; v.y = 0; v.yaw = 0; v.vx = v.vz = 0; v.speed = 0; P.camYaw = 0; G.save.dirty(); }
    else P.spawnAt(B.x, B.z + 2, 0);
    bus.emit('leaveBase', B);
  }
  // the cars that live here, each in its own bay
  spawnParked(B, arriving) {
    const I = B.inside;
    for (const s of this.spawned) if (!s.removed && s !== arriving) G.vehicles.remove(s);
    this.spawned = [];
    for (const rec of this.stored(B)) {
      if (arriving && arriving.ownedRec === rec) { rec.out = false; continue; }
      const bay = I.bays[rec.spot % CAP];
      const def = VEH[rec.type];
      if (!def) continue;
      const v = G.vehicles.spawn(rec.type, bay.x, bay.z, Math.PI, rec.paint);
      v.ownedRec = rec; v.owned = true; v.keep = true;
      if (rec.tune) v.tune = rec.tune;
      rec.out = false;
      this.spawned.push(v);
    }
    if (arriving) { this.spawned.push(arriving); arriving.keep = true; }
    G.save.dirty();
  }
  animateInside(dt) { void dt; }
}
