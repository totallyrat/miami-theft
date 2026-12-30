// The Aurelia ferry: a small double-ended car ferry between Miami Beach and Isla Aurelia. Walk or drive on and it leaves a few
// seconds later; your car comes with you. It always waits on the side you are coming from. The deck is a piece of dry land
// for the rest of the game (map.ferry), this file moves it, and everything that stands on it.
import * as THREE from './three.js';
import { G, bus, clamp, fmtMoney } from './game.js';
import { GeoBuilder, F } from './models.js';
import { MAT } from './render.js';
import { text, textPx } from './archi.js';
import { loft } from './craft.js';
import { rod } from './bridges.js';
import { Character } from './characters.js';
import { FERRY } from './aurelia.js';
import { islanderLook } from './islanders.js';
import * as FN from './furniture.js';

const X = FERRY.x, HL = 17, TT = 36, W = 0xf8f5ec, NAVY = 0x1f3f4a, GD = 0xc9a75a, DK = 0x24262c, PI = Math.PI, BT = { bottom: true }, M = F.METAL, E = F.EMIT, GL = F.GLASS;
const ease = (t) => t * t * t * (t * (6 * t - 15) + 10), Z = [FERRY.south, FERRY.north];

function boat(b) {
  loft(b, [[-HL, 5.2, -1.2, -0.02], [-14, 6.3, -2.2, -0.02], [0, 6.5, -2.4, -0.02], [14, 6.3, -2.2, -0.02], [HL, 5.2, -1.2, -0.02]], NAVY, 255, 0.4, 20); b.boxMM(-6.5, -0.5, -15.2, 6.5, -0.32, 15.2, GD, 255); b.boxMM(-6.4, -0.05, -HL, 6.4, 0.012, HL, 0x4a5a58, F.WALK, BT);
  for (const x of [-3.35, 0, 3.35]) b.boxMM(x - 0.06, 0.012, -15, x + 0.06, 0.02, 15, 0xf2efe6); for (const z of [-15.6, 15.3]) for (let k = 0; k < 9; k++) b.boxMM(-4.3 + k * 0.96, 0.012, z, -3.8 + k * 0.96, 0.021, z + 0.3, 0xf2b51d);
  for (const s of [-1, 1]) {
    b.boxMM(s > 0 ? 6.25 : -6.45, 0, -15.6, s > 0 ? 6.45 : -6.25, 1.05, 15.6, W); b.boxMM(s > 0 ? 6.2 : -6.5, 1.05, -15.6, s > 0 ? 6.5 : -6.2, 1.13, 15.6, 0x9c6b43, F.WOOD, BT);
    // the casings: stairs and saloons on both sides, windows, a bench outside, life rings
    b.boxMM(s > 0 ? 4.7 : -6.44, 0, -9, s > 0 ? 6.44 : -4.7, 3.9, 9, W); for (let k = 0; k < 6; k++) { const z = -7.6 + k * 3.04; for (const q of [s * 6.45, s * 4.69]) b.boxMM(q - 0.012, 1.5, z - 0.9, q + 0.012, 2.7, z + 0.9, k % 2 ? 0x8f7044 : 0x22323e, k % 2 ? E : GL); } b.boxMM(s > 0 ? 6.44 : -6.47, 0.5, -9, s > 0 ? 6.47 : -6.44, 0.8, 9, GD);
    b.push(new THREE.Matrix4().makeTranslation(s * 6.47, 3.02, 0).multiply(new THREE.Matrix4().makeRotationY(s * PI / 2))); text(b, 'AURELIA', 0, 0, 0.01, textPx('AURELIA', 7, 0.62), NAVY, 255); b.pop();
    for (const z of [-4.5, 4.5]) { for (let i = 0; i < 14; i++) { const a = i / 14 * PI * 2, e = (i + 1) / 14 * PI * 2; rod(b, [s * 4.66, 1.7 + Math.sin(a) * 0.33, z + Math.cos(a) * 0.33], [s * 4.66, 1.7 + Math.sin(e) * 0.33, z + Math.cos(e) * 0.33], 0.1, i % 4 < 2 ? 0xe8432f : W, 255); } }
    for (const z of [-12.6, 12.6]) { b.boxMM(s * 5.75 - 0.35, 0.4, z - 1.4, s * 5.75 + 0.35, 0.46, z + 1.4, 0x9c6b43, F.WOOD, BT); for (const q of [-1.2, 1.2]) b.boxMM(s * 5.75 - 0.3, 0, z + q - 0.04, s * 5.75 + 0.3, 0.4, z + q + 0.04, DK); }
    // a funnel, a lifeboat under its davits, lamps under the bridge
    b.cyl(s * 5.4, 4.1, 0, 0.55, 2.7, 18, W, 255, 'y', 0.48); b.cyl(s * 5.4, 5.6, 0, 0.56, 0.7, 18, NAVY, 255, 'y', 0.535); b.cyl(s * 5.4, 6.8, 0, 0.5, 0.12, 18, DK); b.push(new THREE.Matrix4().makeTranslation(s * 5.3, 4.65, -6)); loft(b, [[-2, 0.5, 0.1, 0.7], [0, 0.72, 0, 0.62], [2, 0.08, 0.2, 0.75]], 0xf08030, 255, 0.55, 12); b.boxMM(-0.5, 0.66, -1.9, 0.5, 0.76, 1.2, W, F.CLOTH); b.pop(); for (const z of [-7.6, -4.4]) { rod(b, [s * 4.5, 4.1, z], [s * 4.6, 6.2, z], 0.09, W, 255); rod(b, [s * 4.6, 6.2, z], [s * 5.4, 6.3, z], 0.09, W, 255); }
  }
  // the bridge over the cars: a sun deck with benches, the wheelhouse with windows all round, a mast
  b.boxMM(-6.5, 3.9, -10, 6.5, 4.1, 10, W, 255, BT); b.boxMM(-6.5, 4.1, -10, 6.5, 4.11, 10, 0xb08d64, F.WOOD); for (const z of [-6, 0, 6]) b.boxMM(-2.4, 3.86, z - 0.1, 2.4, 3.9, z + 0.1, 0xfff2d8, E, BT); for (const z of [-10.02, 10.0]) { b.boxMM(-6.5, 3.55, z, 6.5, 4.12, z + 0.02, NAVY); b.push(new THREE.Matrix4().makeTranslation(0, 3.68, z + (z > 0 ? 0.03 : -0.01)).multiply(new THREE.Matrix4().makeRotationY(z > 0 ? 0 : PI))); text(b, z > 0 ? 'ISLA AURELIA' : 'MIAMI BEACH', 0, 0, 0.01, textPx('ISLA AURELIA', 5, 0.3), 0xf6e6b8, E); b.pop(); }
  for (const [a, e] of [[[-6.4, -9.9], [6.4, -9.9]], [[-6.4, 9.9], [6.4, 9.9]], [[-6.4, -9.9], [-6.4, 9.9]], [[6.4, -9.9], [6.4, 9.9]]]) for (const y of [4.55, 5.05]) rod(b, [a[0], y, a[1]], [e[0], y, e[1]], 0.045, W, 255); for (let k = 0; k <= 8; k++) for (const s of [-1, 1]) { b.cyl(s * 6.4, 4.1, -9.9 + k * 2.475, 0.03, 0.96, 6, W); if (k < 7) b.cyl(-6.4 + k * 2.13, 4.1, s * 9.9, 0.03, 0.96, 6, W); }
  b.boxMM(-2.8, 4.1, -2.6, 2.8, 5.1, 2.6, W); b.boxMM(-2.72, 5.1, -2.52, 2.72, 6.2, 2.52, 0x1a2a34, GL); for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.boxMM(sx * 2.76 - 0.07, 5.1, sz * 2.56 - 0.07, sx * 2.76 + 0.07, 6.2, sz * 2.56 + 0.07, W); for (const x of [-0.95, 0.95]) for (const z of [-2.56, 2.56]) b.boxMM(x - 0.05, 5.1, z - 0.04, x + 0.05, 6.2, z + 0.04, W); b.boxMM(-3.2, 6.2, -3, 3.2, 6.36, 3, W, 255, BT); b.boxMM(-3.22, 6.23, -3.02, 3.22, 6.3, 3.02, GD);
  b.cyl(0, 6.36, 0, 0.08, 3.6, 8, W, 255, 'y', 0.05); b.boxMM(-1.1, 8.5, -0.05, 1.1, 8.6, 0.05, W); b.boxMM(-0.7, 7.3, -0.12, 0.7, 7.45, 0.12, W); b.sphere(0, 10.05, 0, 0.11, 0.11, 0.11, 8, 6, 0xff5a4a, E); for (const s of [-1, 1]) b.sphere(s * 3.1, 5.9, 0, 0.1, 0.1, 0.1, 8, 6, s > 0 ? 0x3dff8b : 0xff3b3b, E); for (const s of [-1, 1]) FN.sofa(b, s * 1.6, 4.11, s * 6.6, s > 0 ? PI : 0, { w: 2.4, col: 0x2f5f6a });
}
// the steel flap at each end, hinged where the deck stops (it comes down on the landing)
function flap(b) { b.boxMM(-4.6, -0.1, 0, 4.6, 0.015, 2.3, 0x6a7472, F.WALK, BT); for (let k = 0; k < 7; k++) b.boxMM(-4.4, 0.015, 0.25 + k * 0.3, 4.4, 0.035, 0.31 + k * 0.3, 0x8a9492, M); b.boxMM(-4.6, 0.012, 2.12, 4.6, 0.02, 2.3, 0xf2b51d); }

export class Ferry {
  constructor(scene) {
    const mk = (fn) => { const b = new GeoBuilder(); fn(b); const m = new THREE.Mesh(b.build(), MAT.city); m.castShadow = true; m.receiveShadow = true; return m; };
    this.group = new THREE.Group(); this.group.add(mk(boat)); this.flap = [1, -1].map((s) => { const f = mk(flap); f.position.set(0, 0, s * HL); f.rotation.order = 'YXZ'; f.rotation.y = s > 0 ? 0 : PI; this.group.add(f); return f; }); scene.add(this.group);
    const cv = document.createElement('canvas'); cv.width = 64; cv.height = 128; { const g = cv.getContext('2d'); for (let i = 0; i < 420; i++) { const x = Math.random() * 64, y = Math.random() * 128, e = Math.min(1, x / 14, (64 - x) / 14, y / 26, (128 - y) / 26); g.fillStyle = `rgba(255,255,255,${(0.34 * e * Math.random()).toFixed(3)})`; g.beginPath(); g.ellipse(x, y, 2 + Math.random() * 4, 4 + Math.random() * 11, 0, 0, 7); g.fill(); } } const tex = new THREE.CanvasTexture(cv);
    this.foam = [1, -1].map((s) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(13, 26).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, map: tex, transparent: true, opacity: 0, depthWrite: false })); m.position.set(0, -1.02, s * 24); scene.add(m); return m; });
    this.side = 0; this.sail = 0; this.t = 0; this.z = Z[0]; this.wait = 0; this.empty = 0; this.stay = false; this.crew = []; this.tick = 0; G.map.ferry = { x0: X - 6.4, x1: X + 6.4, z0: this.z - HL - 0.5, z1: this.z + HL + 0.5 }; this.set();
    // arms across both landings: shut while the boat is away
    const arm = () => mk((b) => { b.boxMM(-5.6, 0, -0.05, 0, 0.12, 0.05, W, 255, BT); for (let k = 0; k < 5; k++) b.boxMM(-5.4 + k * 1.12, -0.01, -0.055, -4.9 + k * 1.12, 0.13, 0.055, 0xe8432f, 255, BT); b.sphere(-5.4, 0.17, 0, 0.09, 0.09, 0.09, 8, 6, 0xff3b3b, E); }), post = () => mk((b) => { b.boxMM(-0.28, 0, -0.28, 0.28, 1.25, 0.28, NAVY); b.boxMM(-0.3, 1.25, -0.3, 0.3, 1.31, 0.3, GD, M); });
    this.gate = [-942, -1168.4].map((z) => { const g = new THREE.Group(), arms = [1, -1].map((s) => { const a = arm(), p = post(); a.position.set(X + s * 5.9, 0.95, z); if (s < 0) a.rotation.y = PI; a.rotation.order = 'YXZ'; p.position.set(X + s * 6.2, 0, z); g.add(a, p); return a; }); scene.add(g); return { g, arms, k: 0, col: G.city.collider(X - 9.4, z - 0.12, X + 9.4, z + 0.12, 1.2, 'gate', -0.4) }; });
  }
  get at() { return this.sail ? null : this.side; }
  set() { const R = G.map.ferry; R.z0 = this.z - HL - 0.5; R.z1 = this.z + HL + 0.5; this.group.position.set(X, 0, this.z); this.group.updateMatrixWorld(); }
  on(x, z, y = 0, m = 0) { return Math.abs(x - X) < 6.5 + m && Math.abs(z - this.z) < HL - 0.4 + m && y > -0.6 && y < 3; }
  me() { const p = G.player.char, v = p.vehicle; return v ? v.kind !== 'boat' && v.y < 1.5 && this.on(v.x, v.z, v.y) : this.on(p.x, p.z, p.y); }
  others() { if (!G.net || !G.net.remotes) return false; for (const r of G.net.remotes.values()) if (!r.char.hidden && this.on(r.char.x, r.char.z, r.char.y)) return true; return false; }
  update(dt) {
    const P = G.player, pc = P.char; if (!pc) return; const near = Math.abs(pc.x - X) < 420 && pc.z < -620 && pc.z > -1560; this.group.visible = Math.abs(pc.x - X) < 1100 && Math.abs(pc.z + 1050) < 1100; for (const f of this.foam) f.visible = this.group.visible && this.sail > 0;
    const boss = !(G.net && G.net.connected) || G.net.isAuthority, mine = !P.interior && this.me(), some = mine || this.others(), z0 = this.z;
    if (this.sail) {
      this.t = Math.min(1, this.t + dt / TT); const a = Z[this.side], b = Z[1 - this.side]; this.z = a + (b - a) * ease(this.t); this.carry(this.z - z0); this.set();
      if (this.t >= 1) { this.sail = 0; this.side = 1 - this.side; this.wait = 0; this.stay = some; this.empty = 0; this.tell(); if (mine) { G.ui.toast(this.side ? 'Isla Aurelia' : 'Miami Beach', 'Mind the ramp. Have a lovely day.'); this.bump(); } }
      else if (mine && !(G.net && G.net.connected) && this.t > 0.06 && this.t < 0.86) G.places.setPrompt('Skip the crossing', () => this.skip(), [pc.x, pc.z]);
    } else {
      if (!some) { this.stay = false; this.wait = 0; } else if (!this.stay) { const v = pc.vehicle; if (!(mine && v && Math.abs(v.speed || 0) > 1.2)) this.wait += dt; }
      if (mine && !this.stay && this.wait > 0.4) G.places.setPrompt(`Leaving in ${Math.max(1, Math.ceil(6 - this.wait))} · ${fmtMoney(FERRY.price)}`, null, [pc.x, pc.z]);
      else if (mine && this.stay) G.places.setPrompt(this.side ? 'Sail back to Miami Beach' : 'Sail back to Isla Aurelia', () => { this.stay = false; this.wait = 5; if (!boss) G.net.send({ t: 'fry', go: 1, toAuth: true }); }, [pc.x, pc.z]);
      if (boss && this.wait >= 6) this.leave();
      else if (boss && !some) this.fetch(dt);
    }
    this.fence(mine, pc); this.arm(dt); this.people(dt, near && this.group.visible); if (mine && this.sail) P.ferryT = G.t;
    const k = this.sail ? Math.min(1, 4 * this.t * (1 - this.t) * 1.4) : 0; this.foam.forEach((f, i) => { const s = i ? -1 : 1, dir = Z[1 - this.side] > Z[this.side] ? 1 : -1; f.position.set(X, -1.03, this.z + s * (s === dir ? 18.4 : 28)); f.scale.set(1, 1, s === dir ? 0.22 : 1); f.material.opacity = k * (s === dir ? 0.9 : 0.75); });
    if (boss && G.net && G.net.connected && (this.tick -= dt) <= 0) { this.tick = this.sail ? 1.5 : 5; this.tell(); }
  }
  // nobody aboard: come over to the side somebody is waiting on (out of sight it is simply there)
  fetch(dt) {
    const far = (s) => { let d = 1e9; const [x, z] = FERRY.stop[s], look = (c) => { if (!c.hidden) d = Math.min(d, Math.hypot(c.x - x, c.z - z)); }; look(G.player.char); if (G.net && G.net.remotes) for (const r of G.net.remotes.values()) look(r.char); return d; }, a = far(this.side), b = far(1 - this.side);
    if (b < 46 && a > 120) { this.empty += dt; if (this.empty > 1.5) this.leave(true); } else { this.empty = 0; if (b < a - 60 && a > 330 && b > 60) { this.side = 1 - this.side; this.z = Z[this.side]; this.set(); this.tell(); } }
  }
  leave() {
    if (this.sail) return; this.sail = 1; this.t = 0; this.wait = 0; this.tell(); const p = this.me(); bus.emit('sound', 'hornship', X, this.z);
    if (p) this.pay();
  }
  pay() { if (G.save.spend(FERRY.price)) G.ui.toast(`Ferry · ${fmtMoney(FERRY.price)}`, this.side ? 'Next stop: Miami Beach' : 'Next stop: Isla Aurelia'); else G.ui.toast('The mate waves you aboard anyway'); }
  skip() { G.ui.fade(); setTimeout(() => { if (!this.sail) return; const z0 = this.z, a = Z[this.side], b = Z[1 - this.side]; this.t = 0.97; this.z = a + (b - a) * ease(this.t); this.carry(this.z - z0); this.set(); }, 330); }
  bump() { G.player.shake = Math.max(G.player.shake || 0, 0.12); }
  // everything on deck comes along
  carry(dz) {
    if (!dz) return; const z = this.z - dz, on = (o, y) => Math.abs(o.x - X) < 6.6 && Math.abs(o.z - z) < HL + 0.2 && y > -0.6 && y < 3.2;
    for (const v of G.vehicles.list) if (!v.remote && !v.removed && v.kind !== 'boat' && v.kind !== 'sub' && on(v, v.y)) { v.z += dz; if (v.mesh && v.mesh.position) v.mesh.position.z += dz; }
    const p = G.player.char; if (!p.vehicle && on(p, p.y)) p.z += dz; for (const c of G.npc.chars) if (!c.vehicle && !c.ferry && !c.remote && on(c, c.y)) c.z += dz;
  }
  // rails, casings and the open end towards the water
  fence(mine, pc) {
    if (!mine) return; const v = pc.vehicle, o = v || pc, lx = o.x - X, lz = o.z - this.z, dock = this.sail ? 0 : this.side ? -1 : 1; let x = lx, z = lz; const hl = v ? v.def.len / 2 : 0.35, hw = v ? v.def.wid / 2 : 0.35, c = v ? Math.abs(Math.cos(v.yaw)) : 1, s = v ? Math.abs(Math.sin(v.yaw)) : 0, ex = v ? hl * s + hw * c : hw, ez = v ? hl * c + hw * s : hl;
    if (Math.abs(lz) < 9 + ez && Math.abs(lx) < 5.5) x = clamp(x, -(4.68 - ex), 4.68 - ex); else x = clamp(x, -(6.2 - ex), 6.2 - ex);
    if (Math.abs(lx) >= 4.7 - ex && Math.abs(lz) > 9 - 0.01 && Math.abs(lz) < 9 + ez && !v) z = Math.sign(lz) * (9 + ez); if (dock !== 1) z = Math.min(z, HL - 1 - ez); if (dock !== -1) z = Math.max(z, -(HL - 1 - ez));
    if (x !== lx) { o.x = X + x; o.vx = 0; } if (z !== lz) { o.z = this.z + z; o.vz = 0; if (v && Math.abs(lz) > HL - 2 - ez) v.speed = 0; }
  }
  arm(dt) {
    this.gate.forEach((g, i) => { const open = !this.sail && this.side === i ? 1 : 0; g.k += (open - g.k) * Math.min(1, dt * 2.6); for (const a of g.arms) a.rotation.z = -g.k * 1.45; g.col.on = g.k < 0.5; g.g.visible = this.group.visible; });
    this.flap.forEach((f, i) => { const open = !this.sail && (this.side === 0) === (i === 0) ? 1 : 0, w = open ? 0 : -1.35; f.rotation.x += (w - f.rotation.x) * Math.min(1, dt * 2.2); });
  }
  // three people who take this boat every day
  people(dt, here) {
    if (here && !this.crew.length) for (const [x, z, a, act, look] of [[5.75, -12.2, -PI / 2, 'sit'], [-5.75, 13.1, PI / 2, 'phone'], [5.6, 11.2, -PI / 2, 'idle', 'crew']]) { const k = islanderLook({ look }), c = new Character(k.model, X + x, this.z + z, a); Object.assign(c, { paint: k.paint, paint2: k.paint2, skin: k.skin, hat: k.hat, fits: k.fits || null, keep: true, ferry: [x, z, a], noCash: true }); c.pose.activity = act === 'idle' ? null : act; G.npc.add(c); this.crew.push(c); }
    if (!here && this.crew.length) { for (const c of this.crew) if (!c.removed) G.npc.remove(c); this.crew.length = 0; }
    for (const c of this.crew) { if (c.dead || c.removed) continue; const [x, z, a] = c.ferry; c.x = X + x; c.z = this.z + z; c.y = 0; c.yaw = a; c.vx = c.vz = c.vy = 0; c.grounded = true; c.pose.actT = G.t; }
  }
  tell() { if (G.net && G.net.connected && G.net.isAuthority) G.net.send({ t: 'fry', s: this.side, k: this.sail, p: Math.round(this.t * 1000) / 1000 }); }
  onNet(m) {
    if (G.net.isAuthority) { if (m.go) { this.stay = false; this.wait = 5; } return; } if (m.go) return; const s = m.s ? 1 : 0, was = this.sail; if (m.k && !was && this.me()) this.pay(); this.side = s;
    if (m.k) { this.sail = 1; const p = clamp(+m.p || 0, 0, 1); if (Math.abs(p - this.t) > 0.05 || !was) { const z0 = this.z, a = Z[s], b = Z[1 - s]; this.t = p; this.z = a + (b - a) * ease(p); this.carry(this.z - z0); this.set(); } } else if (!was || this.t > 0.9 || this.t < 0.02) { const z0 = this.z; this.sail = 0; this.t = 0; this.z = Z[s]; if (was) { this.stay = true; this.carry(this.z - z0); } this.set(); }
  }
}
