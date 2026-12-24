// Cutler Point Port (Estates → Offices, or the sales desk at the port office): a private port on the South Dade
// coast with a submarine, the Moray, in a covered pen. In the Island Raid she's the quiet way onto Cayo Negro and
// back (islandraid.js drives her in cutscenes, from the pen).
// She doesn't have to stay in the pen: call Captain Ruiz (or ask him on the bridge) and pick an anchorage out on the
// water (ANCHORS). She sails out of the pen, dives, and waits there submerged, coming up as you get near and going
// back down when you leave. Her hull is solid: you can stand on the deck, climb aboard from the water or from a boat,
// and go below through the deck hatch. Aft of the sail there's a hangar: two roof doors over the heli platform (the
// lift from the moon bay, moray.js), and a boat bay door in her starboard side (the moon pool's speedboat).
// Calling the helicopter or the boat near her plays it all out in the world: the doors open, the platform comes up
// with the Halcyon on it, the rotors wind up and it goes; the bay door drops and the Riptide slides out.
import * as THREE from './three.js';
import { G, bus, dist, fmtMoney, escapeHtml, clamp, angDiff } from './game.js';
import { PORT } from './map.js';
import { subMesh } from './island.js';
import { GeoBuilder, F } from './models.js';
import { MAT } from './render.js';
import { VEH } from './vehicles.js';
import { Character } from './characters.js';

// where she can wait (yaw: bow direction; multiples of 90° so her hull collider stays a box)
export const ANCHORS = [
  { id: 'home', name: 'Cutler Point', where: 'her pen at the port', x: PORT.sub.x, z: PORT.sub.z, yaw: Math.PI / 2 },
  { id: 'bay', name: 'Biscayne Bay', where: 'off Downtown, between the Julia Tuttle and the Venetian', x: 420, z: -470, yaw: Math.PI / 2 },
  { id: 'cut', name: 'Government Cut', where: 'south of the Port of Miami', x: 600, z: 640, yaw: Math.PI / 2 },
  { id: 'haulover', name: 'Haulover', where: 'the open water off North Beach', x: 880, z: -1250, yaw: 0 },
  { id: 'stilts', name: 'Stiltsville', where: 'out in the south bay', x: 980, z: 1300, yaw: 0 },
];
export const DECK_Y = 2.06, HATCH_Z = 12;            // (also in moray.js) the top of her hull, the deck hatch, sub-local
export const HZ0 = -17.4, HZ1 = -5.1, HW = 1.6;     // the hangar opening (sub-local)
export const HELI_Z = -9.0;                          // the helicopter's origin on the platform (its body spans -16..-6.4)
export const PLAT_LO = -1.4, PLAT_HI = 2.7;          // the platform's y, down in the hull / up flush with the roof (top +0.2)
export const BAY_Z = -11.5, BAY_IN = 0.6, BAY_OUT = 6.4; // the boat bay (starboard, +x): the boat's local x inside / outside
const HC = 0x23272c, DK = 0x07090b, YEL = 0xffc21f;
const NEAR = 170, FAR = 330;
const ease = (k) => k * k * (3 - 2 * k);

export class Port {
  constructor(scene) {
    this.scene = scene;
    this.sub = subMesh();
    this.buildHangar();
    this.sub.position.set(PORT.sub.x, -8, PORT.sub.z); this.sub.rotation.y = Math.PI / 2; // bow out to sea
    this.sub.visible = false;
    scene.add(this.sub);
    this.subY = -8;     // where it sits (cutscenes move it; the bob is added on top)
    this.away = false;  // out on a raid (islandraid / bunkerraid move her)
    this.t = 0;
    this.surf = 1;      // at an anchorage: 0 waiting under, 1 up
    this.surfWant = 1;
    this.hold = 0;      // seconds she has to stay up (a launch, a delivery, a landing)
    this.trip = null;
    this.doors = 0; this.plat = 0; this.bayDoor = 0; this.want = { doors: 0, plat: 0, bay: 0 };
    this.cols = []; this.colKey = '';
    this.seq = null; this.delivery = null; this.bayCloseT = 0;
    bus.on('boatArrived', (v) => this.boatHere(v));
    this.sync();
  }
  owned() { return !!G.save.data.port; }
  get anchor() { const m = G.save.data.moray, id = (m && m.at) || 'home'; return ANCHORS.find((a) => a.id === id) || ANCHORS[0]; }
  atHome() { return this.anchor.id === 'home' && !this.trip; }
  setAt(id) { const d = G.save.data; d.moray = Object.assign({}, d.moray, { at: id }); G.save.dirty(); }
  sync() {
    const own = this.owned();
    if (!this.away) { this.place(); if (this.anchor.id === 'home') this.subY = own ? 0 : -8; this.sub.position.y = this.subY; }
    this.sub.visible = own;
  }
  // the sub's resting pose at the berth (the raids bring her home, and end with her there)
  home() {
    this.away = false; this.trip = null; this.seq = null;
    if (this.owned() && this.anchor.id !== 'home') this.setAt('home');
    this.surf = 1; this.subY = 0;
    this.sub.position.set(PORT.sub.x, 0, PORT.sub.z); this.sub.rotation.y = Math.PI / 2; this.sub.rotation.z = 0; this.sub.visible = this.owned();
  }

  // ------------------------------------------------------------ her deck furniture: the hangar + the boat bay
  buildHangar() {
    const S = this.sub, b = new GeoBuilder();
    b.boxMM(-2.0, 1.75, HZ0 - 0.4, -HW, 2.9, HZ1 + 0.4, HC, F.METAL); b.boxMM(HW, 1.75, HZ0 - 0.4, 2.0, 2.9, HZ1 + 0.4, HC, F.METAL);
    b.boxMM(-HW, 1.75, HZ0 - 0.4, HW, 2.9, HZ0, HC, F.METAL); b.boxMM(-HW, 1.75, HZ1, HW, 2.9, HZ1 + 0.4, HC, F.METAL);
    b.boxMM(-HW, 2.12, HZ0, HW, 2.14, HZ1, DK);                                         // the well under the doors
    for (let k = 0; k < 12; k++) { const z = HZ0 - 0.4 + k * 1.1; b.boxMM(-2.02, 2.9, z, -1.98, 2.92, z + 0.55, k % 2 ? DK : YEL); b.boxMM(1.98, 2.9, z, 2.02, 2.92, z + 0.55, k % 2 ? DK : YEL); }
    b.boxMM(2.2, -0.95, BAY_Z - 4.9, 2.86, 1.0, BAY_Z + 4.9, HC, F.METAL);              // the boat bay blister
    b.boxMM(2.86, -0.9, BAY_Z - 4.6, 2.88, 0.95, BAY_Z + 4.6, DK);                       // dark behind its door
    S.add(new THREE.Mesh(b.build(), MAT.lite));
    // the roof doors: two leaves hinged on the long edges, folding up and out
    this.leaves = [1, -1].map((s) => {
      const g = new THREE.Group(), lb = new GeoBuilder();
      g.position.set(s * HW, 2.9, 0);
      lb.boxMM(s > 0 ? -HW : 0, -0.1, HZ0, s > 0 ? 0 : HW, 0, HZ1, 0x343940, F.METAL);
      lb.boxMM(s > 0 ? -HW : HW - 0.09, 0, HZ0, s > 0 ? -HW + 0.09 : HW, 0.02, HZ1, YEL, F.EMIT);
      for (let k = 0; k < 4; k++) lb.boxMM(s > 0 ? -HW + 0.3 : 0.3, 0, HZ0 + 1.2 + k * 2.8, s > 0 ? -0.3 : HW - 0.3, 0.03, HZ0 + 1.35 + k * 2.8, 0x4a5058, F.METAL);
      g.add(new THREE.Mesh(lb.build(), MAT.lite)); g.userData.s = s;
      S.add(g); return g;
    });
    // the platform the helicopter rides up on
    const pb = new GeoBuilder();
    pb.boxMM(-HW + 0.05, -0.3, HZ0 + 0.05, HW - 0.05, 0.2, HZ1 - 0.05, 0x3a3f46, F.METAL);
    pb.boxMM(-0.6, 0.2, HELI_Z - 2.6, 0.6, 0.21, HELI_Z - 2.3, 0xf2f2ee, F.EMIT); pb.boxMM(-0.6, 0.2, HELI_Z + 0.3, 0.6, 0.21, HELI_Z + 0.6, 0xf2f2ee, F.EMIT);
    pb.boxMM(-0.15, 0.2, HELI_Z - 2.3, 0.15, 0.21, HELI_Z + 0.3, 0xf2f2ee, F.EMIT);
    this.platM = new THREE.Mesh(pb.build(), MAT.lite); this.platM.visible = false; S.add(this.platM);
    // the boat bay door: hinged at the bottom, it drops out flat onto the water
    const db = new GeoBuilder();
    db.boxMM(0, 0, BAY_Z - 4.7, 0.12, 1.9, BAY_Z + 4.7, HC, F.METAL); db.boxMM(0.12, 0.2, BAY_Z - 4.5, 0.14, 0.32, BAY_Z + 4.5, YEL, F.EMIT);
    this.bayM = new THREE.Group(); this.bayM.position.set(2.86, -0.92, 0);
    const dm = new THREE.Mesh(db.build(), MAT.lite); this.bayM.add(dm); S.add(this.bayM);
    // amber beacons on the hangar corners (flash while anything moves)
    const bb = new GeoBuilder();
    for (const [x, z] of [[-2.0, HZ0 - 0.4], [2.0, HZ0 - 0.4], [-2.0, HZ1 + 0.4], [2.0, HZ1 + 0.4]]) bb.box(x, 2.92, z, 0.22, 0.16, 0.22, 0xffa01f, F.EMIT);
    this.beacon = new THREE.Mesh(bb.build(), MAT.lite); this.beacon.visible = false; S.add(this.beacon);
  }
  // sub-local → world (no bob)
  toWorld(lx, ly, lz) {
    const S = this.sub, a = S.rotation.y, c = Math.cos(a), s = Math.sin(a);
    return { x: S.position.x + lx * c + lz * s, y: this.subY + ly, z: S.position.z - lx * s + lz * c };
  }
  toLocal(x, z) { const S = this.sub, a = S.rotation.y, c = Math.cos(a), s = Math.sin(a), dx = x - S.position.x, dz = z - S.position.z; return { x: dx * c - dz * s, z: dx * s + dz * c }; }
  deckY() { return this.subY + DECK_Y; }
  surfaced() { return this.sub.visible && !this.away && !this.trip && this.subY > -0.3; }
  // she's parked somewhere (not under way, not on a raid) within r of x, z
  near(x, z, r) { return this.owned() && !this.away && !this.trip && dist(x, z, this.sub.position.x, this.sub.position.z) < r; }

  // ------------------------------------------------------------ moving her
  // where she is this frame (not on a raid: islandraid / bunkerraid move her themselves)
  place() {
    const S = this.sub, T = this.trip;
    if (T) {
      const t = T.t;
      let x, z, y, yaw;
      if (t < 8) { const k = ease(t / 8); x = T.p0[0] + (T.p1[0] - T.p0[0]) * k; z = T.p0[1] + (T.p1[1] - T.p0[1]) * k; y = T.y0 + (-10 - T.y0) * k; yaw = T.yaw0; }
      else if (t < 8 + T.L) { const k = ease((t - 8) / T.L); x = T.p1[0] + (T.p2[0] - T.p1[0]) * k; z = T.p1[1] + (T.p2[1] - T.p1[1]) * k; y = -10; yaw = Math.atan2(T.p2[0] - T.p1[0], T.p2[1] - T.p1[1]); }
      else { const k = Math.min(1, (t - 8 - T.L) / 10), e = 1 - (1 - k) * (1 - k); x = T.p2[0] + (T.A.x - T.p2[0]) * e; z = T.p2[1] + (T.A.z - T.p2[1]) * e; y = -10 + 10 * ease(k); yaw = T.A.yaw; }
      S.position.x = x; S.position.z = z; S.rotation.y = yaw; this.subY = y;
      return;
    }
    const A = this.anchor;
    S.position.x = A.x; S.position.z = A.z; S.rotation.y = A.yaw;
    this.subY = A.id === 'home' ? (this.owned() ? 0 : -8) : -8 + 8 * ease(this.surf);
  }
  // send her somewhere (you're not aboard: she goes in real time). Returns the trip time in seconds.
  move(id) {
    const A = ANCHORS.find((a) => a.id === id), S = this.sub;
    if (!A || this.away) return null;
    const fromHome = !this.trip && this.anchor.id === 'home';
    const p0 = [S.position.x, S.position.z], yaw0 = S.rotation.y, bow = [Math.sin(yaw0), Math.cos(yaw0)];
    const out = fromHome ? 48 : this.subY > -2 ? 22 : 4;
    const p1 = [p0[0] + bow[0] * out, p0[1] + bow[1] * out];
    const hb = [Math.sin(A.yaw), Math.cos(A.yaw)], toHome = A.id === 'home';
    const p2 = toHome ? [A.x + hb[0] * 60, A.z + hb[1] * 60] : [A.x, A.z];
    // (into the pen she comes in astern, bow out to sea, so she points the right way)
    const L = clamp(dist(p1[0], p1[1], p2[0], p2[1]) / 26, 12, 55);
    this.trip = { A, p0, p1, p2, y0: this.subY, yaw0, t: 0, L, T: 8 + L + (toHome ? 10 : 0) };
    this.setAt(A.id);
    this.seq = null; this.want.doors = this.want.plat = this.want.bay = 0;
    return Math.round(this.trip.T);
  }
  // she's there now (you rode along: moray.js plays the trip as a scene)
  arrive(id) {
    const A = ANCHORS.find((a) => a.id === id);
    if (!A) return;
    this.trip = null; this.setAt(A.id);
    this.surf = 1; this.surfWant = 1; this.hold = Math.max(this.hold, 20);
    this.place(); this.sub.position.y = this.subY;
  }
  eta() { return this.trip ? Math.max(0, Math.round(this.trip.T - this.trip.t)) : 0; }

  // ------------------------------------------------------------ her hull: something to stand on, swim into, bump
  setCols(on) {
    const S = this.sub, key = on ? `${S.position.x.toFixed(1)},${S.position.z.toFixed(1)},${S.rotation.y.toFixed(2)},${this.subY.toFixed(1)}` : '';
    if (key === this.colKey) return;
    for (const c of this.cols) G.city.removeCollider(c);
    this.cols = []; this.colKey = key;
    if (!on || !G.city) return;
    const box = (x0, z0, x1, z1, h) => {
      const a = this.toWorld(x0, 0, z0), b = this.toWorld(x1, 0, z1);
      this.cols.push(G.city.collider(Math.min(a.x, b.x), Math.min(a.z, b.z), Math.max(a.x, b.x), Math.max(a.z, b.z), this.subY + h, 'wall', this.subY - 6));
    };
    box(-2.9, -24, 2.9, 21.5, DECK_Y);   // the hull (and the deck on top of it)
    box(-1.05, 1.4, 1.05, 8.6, 6.3);     // the sail
    box(-2.0, HZ0 - 0.4, 2.0, HZ1 + 0.4, 2.9); // the hangar casing
  }

  // ------------------------------------------------------------ per frame
  update(dt) {
    this.t += dt;
    const S = this.sub, pc = G.player.char, own = this.owned();
    if (this.hold > 0) this.hold -= dt;
    if (own && !this.away && !this.anim) {
      if (this.trip) { this.trip.t += dt; if (this.trip.t >= this.trip.T) { const A = this.trip.A; this.trip = null; this.surf = A.id === 'home' ? 1 : 0; this.surfWant = 0; } }
      else if (this.anchor.id !== 'home') {
        // out at an anchorage: up when you're near (or she's needed), back under when you're gone
        const A = this.anchor, inside = G.moray && G.moray.inside(), d = dist(pc.x, pc.z, A.x, A.z);
        if (this.hold > 0 || inside || d < NEAR) this.surfWant = 1; else if (d > FAR) this.surfWant = 0;
        const was = this.surf;
        this.surf = clamp(this.surf + (this.surfWant ? dt / 7 : -dt / 9), 0, 1);
        if (this.surf > was && was < 0.9 && d < 420 && G.weapons && Math.random() < dt * 14) { const p = this.toWorld((Math.random() - 0.5) * 6, 0, (Math.random() - 0.5) * 40); G.weapons.emit(p.x, -1.0, p.z, (Math.random() - 0.5) * 2, 2 + Math.random() * 2, (Math.random() - 0.5) * 2, 0.9, 1.1, 0.92, 0.96, 1.0, 0.6, 6, 1.4); }
        if (was < 0.02 && this.surf >= 0.02 && d < 420) bus.emit('sound', 'splash', A.x, A.z);
      } else this.surf = 1;
      this.place();
    }
    if (S.visible && !this.anim) {
      const up = clamp((this.subY + 2) / 2, 0, 1);
      S.position.y = this.subY + Math.sin(this.t * 0.7) * 0.08 * up; S.rotation.z = Math.sin(this.t * 0.5) * 0.008 * up;
    }
    this.setCols(own && S.visible && !this.away && !this.anim && !this.trip && this.subY > -0.6);
    this.animParts(dt);
    this.updateSeq(dt);
    this.updateDelivery(dt);
    this.prompts();
  }
  animParts(dt) {
    const W = this.want, step = (v, w, r) => v + clamp(w - v, -r * dt, r * dt);
    this.doors = step(this.doors, W.doors, 1 / 2.2); this.plat = step(this.plat, W.plat, 1 / 3.6); this.bayDoor = step(this.bayDoor, W.bay, 1 / 2.0);
    if (this.bayCloseT > 0) { this.bayCloseT -= dt; if (this.bayCloseT <= 0) W.bay = 0; }
    if (this.closeT > 0) { this.closeT -= dt; if (this.closeT <= 0) { W.plat = 0; this.closing = true; } }
    if (this.closing && this.plat < 0.05) { W.doors = 0; this.closing = false; }
    const a = ease(this.doors) * 1.95;
    for (const g of this.leaves) g.rotation.z = -g.userData.s * a;
    const py = PLAT_LO + (PLAT_HI - PLAT_LO) * ease(this.plat);
    this.platM.position.y = py; this.platM.visible = this.plat > 0.01 || this.doors > 0.01;
    this.bayM.rotation.z = -ease(this.bayDoor) * Math.PI / 2;
    this.beacon.visible = (this.doors > 0.01 || this.bayDoor > 0.01 || this.plat > 0.01) && Math.sin(this.t * 11) > 0;
    // whatever's riding the platform / sitting in the bay moves with her
    const h = this.platHeli;
    if (h && !h.removed && h.static) { const p = this.toWorld(0, py + 0.2, HELI_Z); h.x = p.x; h.y = this.sub.position.y + py + 0.2; h.z = p.z; h.yaw = this.sub.rotation.y; h.rotor = (h.rotor || 0) + dt * (h.spool || 0) * 30; }
    const bt = this.bayBoat;
    if (bt && !bt.removed && bt.static) { const k = this.bayK || 0, p = this.toWorld(BAY_IN + (BAY_OUT - BAY_IN) * k, 0, BAY_Z); bt.x = p.x; bt.z = p.z; bt.y = -1.1 + (1 - k) * 0.15; bt.yaw = this.sub.rotation.y; bt.pitch = 0; bt.roll = Math.sin(k * Math.PI) * 0.06; }
  }

  // after a launch: the platform goes back down, then the doors shut
  closeUp(delay = 3) { this.closeT = delay; this.closing = false; }
  cancelClose() { this.closeT = 0; this.closing = false; }
  // ------------------------------------------------------------ the helicopter goes up through the roof (a call)
  // a Halcyon on the platform under the doors; the sequence opens up, lifts it, winds it up and lets it go to
  // v.autoPlan (offices.requestHeli fills it in + puts the pilot in). Returns the helicopter.
  launchHeli(paint = 0x1b2a3a) {
    if (!this.near(this.sub.position.x, this.sub.position.z, 1)) return null;
    const p = this.toWorld(0, PLAT_LO + 0.2, HELI_Z);
    const v = G.vehicles.spawn('halcyon', p.x, p.z, this.sub.rotation.y, paint);
    Object.assign(v, { keep: true, static: true, morayHeli: true, owned: true, spool: 0 });
    v.y = p.y;
    this.platHeli = v; this.plat = 0;
    this.seq = { k: 'launch', st: 'surface', t: 0, v };
    this.hold = 70;
    return v;
  }
  updateSeq(dt) {
    const Q = this.seq;
    if (!Q) return;
    Q.t += dt;
    const v = Q.v, W = this.want;
    if (Q.k !== 'launch') return;
    if (!v || v.removed || v.destroyed) { this.seq = null; this.platHeli = null; W.doors = 0; W.plat = 0; return; }
    switch (Q.st) {
      case 'surface': if (this.surfaced()) { Q.st = 'doors'; W.doors = 1; bus.emit('sound', 'elevator', v.x, v.z); } break;
      case 'doors': if (this.doors > 0.98) { Q.st = 'rise'; W.plat = 1; } break;
      case 'rise': if (this.plat > 0.995) { Q.st = 'spool'; Q.t = 0; bus.emit('sound', 'door', v.x, v.z); } break;
      case 'spool':
        v.spool = Math.min(1, Q.t / 2.4);
        if (Q.t > 2.6) {
          Q.st = 'clear'; Q.t = 0;
          v.static = false; v.grounded = true; v.spool = 1;
          if (v.autoPlan) { v.auto = v.autoPlan; v.autoPlan = null; if (this.anchor.id === 'home') { const o = this.toWorld(0, 0, 70); v.auto.via = [[o.x, 9, o.z]]; } }
          this.platHeli = null;
        }
        break;
      case 'clear':
        if (Q.t > 3 && (v.y > this.subY + 12 || Q.t > 12)) { W.plat = 0; if (this.plat < 0.05) { W.doors = 0; this.seq = null; } }
        break;
    }
  }

  // ------------------------------------------------------------ the boat: the deckhand brings it round to you
  boatLive(flag = 'morayBoat') { return G.vehicles.list.find((v) => v[flag] && !v.removed && !v.destroyed) || null; }
  // open water at the shore nearest (x, z): room for the boat, land within reach to step off onto
  shoreSpot(x, z, needShore = true, len = 7, air = 2.6) {
    const gy = (a, b) => G.map.groundY(a, b), col = { x: 0, z: 0, nx: 0, nz: 0 };
    const R = Math.max(4.5, len / 2 + 0.6), reach = [R + 2.5, R + 4, R + 5.5].map((q, i) => (len > 9 ? q - 1.4 : [7, 10, 13][i])); // (a long boat lies with her bow to the land)
    for (let r = 0; r <= 96 + len; r += 3) {
      const n = r ? Math.max(8, Math.round(r / 2)) : 1;
      for (let i = 0; i < n; i++) {
        const a = i / n * Math.PI * 2, cx = x + Math.cos(a) * r, cz = z + Math.sin(a) * r;
        if (gy(cx, cz) > -1) continue;
        let room = true, land = null, ld = 99;
        for (let k = 0; k < 12 && room; k++) {
          const b = k / 12 * Math.PI * 2, ux = Math.cos(b), uz = Math.sin(b);
          if (gy(cx + ux * R, cz + uz * R) > -1) room = false;
          else for (const s of reach) if (gy(cx + ux * s, cz + uz * s) > -1) { if (s < ld) { ld = s; land = [cx + ux * (s + 1.5), cz + uz * (s + 1.5)]; } break; }
        }
        if (!room || (needShore && !land) || G.map.headroom(cx, cz) + 1.1 < air + 0.15) continue;
        if (G.city.collideCircle(cx, cz, 3.4, -0.8, col)) continue;
        return { x: cx, z: cz, land, out: land ? [cx - (land[0] - cx), cz - (land[1] - cz)] : null };
      }
    }
    return null;
  }
  // own: another boat of yours (the Keys boat, sea.js): { type, paint, flag } instead of the Moray's Riptide
  bringBoat(own) {
    const d = G.save.data, pc = G.player.char, P = G.player, flag = own ? own.flag : 'morayBoat';
    if (!own && !(d.moray && d.moray.boat)) return ['You don\'t have a boat yet. There\'s a moon pool in the bay down below with nothing in it. Buy one down there.'];
    if (!own && G.moray && G.moray.inside()) return ['She\'s right here in the moon pool, boss. Take her out yourself.'];
    const live = this.boatLive(flag);
    if (live && live.driver === pc) return ['You\'re sitting in it!'];
    if (this.delivery) return ['She\'s already on her way to you. Watch the water.'];
    if (P.interior || G.homes.at) return ['Get yourself down to the water first, then call me.'];
    const def = VEH[own ? own.type : 'speedboat'], spot = this.shoreSpot(pc.x, pc.z, !pc.swimming, def.len, def.air || 2.6);
    if (!spot) return ['I can\'t get a boat anywhere near you. Find a bit of shore, a beach, a seawall, and call me back.'];
    if (live && !live.driver) G.vehicles.remove(live);
    else if (live) return ['Somebody\'s driving it. Not my problem who.'];
    // from the boat bay if she's close; otherwise round from open water
    let sx, sz, fromBay = false;
    if (!own && this.surfaced() && dist(this.sub.position.x, this.sub.position.z, spot.x, spot.z) < 450) { const p = this.toWorld(BAY_OUT + 4, 0, BAY_Z); sx = p.x; sz = p.z; fromBay = true; }
    else {
      const ox = spot.out ? spot.out[0] - spot.x : 1, oz = spot.out ? spot.out[1] - spot.z : 0, ol = Math.hypot(ox, oz) || 1;
      let best = 0;
      for (let s = 10; s <= 150; s += 10) { const qx = spot.x + ox / ol * s, qz = spot.z + oz / ol * s; if (G.map.groundY(qx, qz) > -1 || G.map.headroom(qx, qz) + 1.1 < (def.air || 2.6) + 0.15 || G.city.collideCircle(qx, qz, 3, -0.8, { x: 0, z: 0, nx: 0, nz: 0 })) break; best = s; }
      sx = spot.x + ox / ol * best; sz = spot.z + oz / ol * best;
    }
    const v = G.vehicles.spawn(own ? own.type : 'speedboat', sx, sz, Math.atan2(spot.x - sx, spot.z - sz), own ? own.paint : d.moray.boatPaint || 0x1d3f8a);
    Object.assign(v, { keep: true, owned: true, noEnter: true, [flag]: true, marinaBoat: !!(own && own.marina) });
    v.y = -1.1;
    const hand = new Character('cit05', v.x, v.z, v.yaw);
    Object.assign(hand, { keep: true, noCash: true, invulnerable: true, friendly: true, mission: true, paint: [0.95, 0.55, 0.1] });
    hand.vehicle = v; v.driver = hand; G.npc.add(hand);
    if (dist(sx, sz, spot.x, spot.z) > 5) v.auto = { x: spot.x, z: spot.z }; else setTimeout(() => this.boatHere(v), 50);
    if (fromBay) { this.want.bay = 1; this.bayCloseT = 7; this.hold = Math.max(this.hold, 20); }
    this.delivery = { v, hand, spot, t: 0, stage: 'coming' };
    G.minimap.setRoute(spot.x, spot.z, '🚤 Your boat');
    return [fromBay ? 'Bay door\'s open. She\'s coming straight over, look for her at the water\'s edge.' : `${own ? 'Your ' + v.def.name + '\'s' : 'Riptide\'s'} on her way round. Look for her at the water's edge, a minute or so.`];
  }
  boatHere(v) {
    const D = this.delivery;
    if (!D || D.v !== v || D.stage !== 'coming') return;
    D.stage = 'off'; D.t = 0;
    v.noEnter = false; v.auto = null;
    const c = D.hand;
    if (c && !c.removed) {
      v.driver = null; c.vehicle = null;
      const P = c.pose; P.state = 'stand'; P.sitBlend = 1; P.rootPitch = 0; P.rootRoll = 0; P.rootY = 0;
      const L = D.spot.land || v.doorPos(1);
      c.x = L[0]; c.z = L[1]; c.y = Math.max(0, G.map.groundY(L[0], L[1]));
      let t = 0;
      const away = Math.atan2(c.x - v.x, c.z - v.z);
      c.brain = { update: (dt) => { t += dt; c.yaw += angDiff(away, c.yaw) * Math.min(1, dt * 4); c.physics(dt, Math.sin(c.yaw) * (t < 0.5 ? 0 : 1.6), Math.cos(c.yaw) * (t < 0.5 ? 0 : 1.6), 10); if (t > 14) { G.npc.remove(c); D.hand = null; } } };
      if (G.ui.speech) G.ui.speech(c, 'She\'s all yours. Fuelled up.');
    }
    G.ui.toast(v.morayBoat ? '🚤 Your boat is here: climb aboard and take the wheel (park it next to the Moray to climb aboard her)' : `🚤 Your ${v.def.name} is here: climb aboard`, 4800);
    if (G.minimap.route && G.minimap.route.label === '🚤 Your boat') G.minimap.clearRoute();
  }
  updateDelivery(dt) {
    const D = this.delivery;
    if (D) {
      D.t += dt;
      if (D.v.removed || D.v.destroyed) { if (D.hand && !D.hand.removed) G.npc.remove(D.hand); this.delivery = null; }
      else if (D.stage === 'coming' && D.t > 75) { D.v.x = D.spot.x; D.v.z = D.spot.z; D.v.vx = D.v.vz = 0; this.boatHere(D.v); } // stuck on something: it's just there
      else if (D.stage === 'off' && (D.t > 16 || !D.hand)) { if (D.hand && !D.hand.removed) G.npc.remove(D.hand); this.delivery = null; }
    }
    // left behind somewhere far away: the crew brings her home to the moon pool
    if (Math.floor(this.t) !== Math.floor(this.t - dt)) {
      const pc = G.player.char;
      if (!G.sea.dive) for (const v of G.vehicles.list) if ((v.morayBoat || v.morayHeli || v.keysBoat || v.marinaBoat) && !v.removed && !v.driver && !v.auto && !v.static && (v.destroyed || dist(v.x, v.z, pc.x, pc.z) > 950) && !(this.delivery && this.delivery.v === v)) G.vehicles.remove(v);
    }
  }

  // ------------------------------------------------------------ prompts
  prompts() {
    const pc = G.player.char, P = G.player, v = pc.vehicle;
    if ((G.cutscene && G.cutscene.active) || P.interior || P.state !== 'alive' || this.away) return;
    // the port office + the pier
    if (!v && Math.abs(pc.x - 120) < 200 && Math.abs(pc.z - PORT.road.at) < 200) {
      const o = PORT.office.door;
      if (dist(pc.x, pc.z, o[0], o[1]) < 2.2) {
        if (this.owned()) G.places.setPrompt('⚓ Cutler Point Port: yours', () => G.ui.toast('⚓ The Moray is yours. Walk aboard from the south pier, or call Captain Ruiz to move her out onto the water.', 4200));
        else G.places.setPrompt(`⚓ Buy Cutler Point Port (${fmtMoney(PORT.price)})`, () => this.openSale());
        return;
      }
      if (this.owned() && dist(pc.x, pc.z, PORT.board[0], PORT.board[1]) < 2.4 && !(G.islandRaid && G.islandRaid.wantsSub())) {
        if (this.atHome() && G.moray) { G.places.setPrompt('🌊 Board the Moray', () => G.moray.board()); return; }
        if (!this.atHome()) { G.places.setPrompt(this.trip ? `⚓ The Moray is under way to ${this.anchor.name} (${this.eta()}s)` : `⚓ The Moray is out at ${this.anchor.name}. Call Captain Ruiz to bring her home`, null); return; }
      }
    }
    if (!this.owned() || !G.moray || !this.surfaced()) return;
    const S = this.sub, ref = v || pc;
    if (dist(ref.x, ref.z, S.position.x, S.position.z) > 90) return;
    const L = this.toLocal(ref.x, ref.z), onHull = Math.abs(L.x) < 2.9 && L.z > -24 && L.z < 21.5;
    if (!v) {
      if (onHull && pc.y > this.deckY() - 0.6) { // up on the deck
        if (Math.abs(L.x) < 1.6 && Math.abs(L.z - HATCH_Z) < 2.0) G.places.setPrompt('🌊 Go below (the Moray)', () => G.moray.boardFromDeck());
        return;
      }
      if (pc.swimming && Math.abs(L.x) < 6.5 && L.z > -26 && L.z < 23) G.places.setPrompt('🪜 Climb aboard the Moray', () => G.moray.climbAboard(null));
      return;
    }
    if (v.kind === 'boat' && Math.abs(L.x) < 12 && L.z > -30 && L.z < 26) {
      const bay = L.x > 0 && Math.abs(L.z - BAY_Z) < 9 && L.x < 13;
      if (bay && v.morayBoat !== false && Math.abs(v.speed) < 6 && !(G.moray && G.moray.boatInBay())) { G.places.setPrompt('⚓ Into the Moray\'s boat bay (the moon pool)', () => G.moray.dockBoat(v)); return; }
      if (Math.abs(v.speed) < 4) G.places.setPrompt('🪜 Climb aboard the Moray', () => G.moray.climbAboard(v));
      return;
    }
    if (v.def.fly && !v.grounded) {
      const hz = this.toWorld(0, 0, HELI_Z - 2.2), d = dist(v.x, v.z, hz.x, hz.z);
      if (d < 55 && v.y - this.subY < 90) {
        if (G.moray.liftBusy()) G.places.setPrompt('🚁 The Moray\'s heli lift is taken', null);
        else G.places.setPrompt('🚁 Land in the Moray (roof doors open)', () => G.moray.landHeli(v));
      }
    }
  }

  openSale() {
    const d = G.save.data;
    G.ui.dialog(`<h2>⚓ ${escapeHtml(PORT.name)}</h2><p class="muted">A private port on the South Dade coast, off the Dixie Highway. Two piers and a covered pen with a submarine in it: the <b>Moray</b>. Captain Ruiz will take her anywhere on the bay for you (four anchorages), and in the <b>Island Raid</b> she's the quiet way onto Andresk's island and back (in through a sea grotto on the side nobody guards).</p>
      <div class="dealer"><div class="vcard"><div class="vhead"><b>Cutler Point Port</b><span class="etier">${fmtMoney(PORT.price)}</span></div><div class="stats">🌊 The Moray: a submarine base you can move around the bay<br>⚓ Two piers, a shed, the port office</div></div></div>
      <p class="muted">You have ${fmtMoney(d.money)}.</p><div class="row"><button class="primary" id="pbuy" ${d.money < PORT.price ? 'disabled' : ''}>Buy for ${fmtMoney(PORT.price)}</button><button data-close>Not now</button></div>`, (root) => {
      root.querySelector('#pbuy').addEventListener('click', () => { G.ui.closeDialog(); this.buy(); });
    });
  }
  buy() {
    const d = G.save.data;
    if (this.owned()) return;
    if (d.money < PORT.price) { G.ui.toast(`You need ${fmtMoney(PORT.price)}`); return; }
    G.save.spend(PORT.price);
    if (G.qb) G.qb.log(PORT.price, PORT.name, 'Bought the port', 'out');
    d.port = true; G.save.dirty();
    bus.emit('sound', 'cash');
    this.surfaceScene();
    G.phone.message('marisol', 'Cutler Point Port is yours. The Moray\'s fuelled and her crew says she\'s ready whenever you are. Plan the Island Raid on the screen upstairs and pick the submarine way in.', { x: PORT.board[0], z: PORT.board[1], label: '⚓ Cutler Point Port' }, 'Marisol');
  }
  // the Moray comes up in her pen
  surfaceScene() {
    const CS = G.cutscene, self = this, S = PORT.sub;
    this.home();
    this.sub.visible = true; this.subY = -8; this.sub.position.y = -8;
    if (CS.active) { this.subY = 0; return; }
    let y = -8;
    CS.play('portBuy', function* () {
      CS.cut(S.x + 46, 12, S.z + 30, S.x, 0, S.z);
      CS.glide(S.x + 30, 7, S.z + 16, S.x, 1, S.z, 0.4);
      G.ui.bigText('CUTLER POINT PORT', '#29f0ff', 'Yours');
      yield 1.0;
      self.anim = true;
      CS.tasks.push((dt) => { y = Math.min(0, y + dt * (dt > 50 ? 99 : 1.9)); self.sub.position.y = y; return y >= 0; });
      yield () => y >= -0.01;
      self.anim = false;
      CS.say('The Moray', 'Diesel-electric, 44 metres, crew of four. She doesn\'t go anywhere you don\'t send her.');
      yield 3.2;
    }, () => { this.anim = false; this.subY = 0; this.sub.position.y = 0; CS.say(null); });
  }
}
