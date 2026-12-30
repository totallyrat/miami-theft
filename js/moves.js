// Getting about on foot: over rails and low walls without stopping, up onto things, over every fence, and through the
// air: free fall and the parachute (off a roof, out of a plane or a helicopter).
//  * Space at a rail, a wall or a fence takes you over. Hold Space while you run and you flow over whatever is in the way
//  * high up and falling: Space opens the parachute. Stick or keys steer it, forward dives, back or Space brakes, F lets go
import * as THREE from './three.js';
import { G, bus, clamp, smooth, angDiff, dist, how } from './game.js';
import { GeoBuilder } from './models.js';

const HOP = 1.45, REACH = 2.65, FENCE = 4.7;      // over it in one go · hands on top and up · only what's marked climb
export const ACTS = ['over', 'haul', 'scale', 'sky', 'canopy', 'roll']; // what goes online (net.js)
const ease = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
const topOf = (k) => (k.vt !== undefined ? k.vt : k.h);   // tower roofs: the walls reach above the rail you see
const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler(), _m = new THREE.Matrix4(), _n = new THREE.Matrix4(), _w = new THREE.Color(1, 1, 1);

// through points [t, value], without overshooting
function track(K, t) {
  let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++;
  const a = K[i], b = K[i + 1]; return a[1] + (b[1] - a[1]) * ease((t - a[0]) / (b[0] - a[0]));
}

export class Moves {
  constructor() {
    this.v = null;            // going over something
    this.sky = false;         // falling from high up
    this.open = null;         // the parachute
    this.fallen = [];         // canopies you've let go of
    this.roll = 0; this.softLand = false; this.lastVy = 0; this.clearT = 0; this.near = []; this.wind = 0;
    const out = () => this.reset(); bus.on('playerWasted', out); bus.on('playerBusted', out);
  }
  get air() { return this.sky || !!this.open; }
  get busy() { return !!this.v || this.air; }
  get indoors() { const I = G.player.interior; return !!I && !I.climb; } // (rooms are too small for it, unless the room says so: the freezer hall)
  reset() {
    const P = G.player; if (this.open) this.let();
    if (P && this.busy) P.char.pose.activity = null;
    this.v = null; this.sky = false; this.roll = 0; this.softLand = false;
  }

  // ------------------------------------------------------------ what's in front of you
  // dx, dz: which way, reach: how far. Gives the near and the far face, the top, and whether you go over or up onto it
  look(x, y, z, dx, dz, reach, turned) {
    const K = this.near; K.length = 0; G.city.around(x + dx * reach * 0.5, z + dz * reach * 0.5, reach * 0.5 + 2.6, K);
    let best = null, bd = reach, nx = 0, nz = 0;
    for (const k of K) {
      if (topOf(k) < y + 0.5 || k.y0 > y + 1.05) continue;
      // where the line goes in and out of the box
      const e = 0.05; let a = -1e9, b = 1e9, ax = 0;
      if (Math.abs(dx) < 1e-6) { if (x < k.x0 - e || x > k.x1 + e) continue; } else { const p = (k.x0 - e - x) / dx, q = (k.x1 + e - x) / dx; a = Math.min(p, q); b = Math.max(p, q); ax = 1; }
      if (Math.abs(dz) < 1e-6) { if (z < k.z0 - e || z > k.z1 + e) continue; } else { const p = (k.z0 - e - z) / dz, q = (k.z1 + e - z) / dz, lo = Math.min(p, q); if (lo > a) { a = lo; ax = 0; } b = Math.min(b, Math.max(p, q)); }
      if (b < Math.max(a, 0.02) || a > bd) continue;
      bd = a; best = k; nx = ax ? -Math.sign(dx) : 0; nz = ax ? 0 : -Math.sign(dz);
    }
    if (!best) return null;
    const face = -(dx * nx + dz * nz); // 1: straight at it, 0: along it
    if (face < 0.35) return null;
    if (face < 0.8 && !turned) { const X = dx - nx * 0.9, Z = dz - nz * 0.9, l = Math.hypot(X, Z); return this.look(x, y, z, X / l, Z / l, reach, true); }
    let climb = false;
    const at = (d, r = 0.03) => { const X = x + dx * d, Z = z + dz * d; let t = -1e9; climb = false; for (const k of K) if (k.y0 < y + 2 && X + r > k.x0 && X - r < k.x1 && Z + r > k.z0 && Z - r < k.z1 && topOf(k) > t) { t = topOf(k); climb = !!k.climb; } return t; };
    const t0 = Math.max(0.04, bd + 0.05), top = at(t0 + 0.04), h = top - y, wire = climb;
    if (h < 0.5 || h > (wire ? FENCE : REACH) || best.kind === 'pole' && h > 1.3 && Math.max(best.x1 - best.x0, best.z1 - best.z0) < 0.6) return null;
    let t1 = t0 + 0.04; while (t1 < t0 + 1.3 && at(t1) > top - 0.35) t1 += 0.07;
    const thin = t1 < t0 + 1.2, end = thin ? t1 + 0.42 : t0 + 0.5;
    // nothing on top of it, or right behind it, that you'd end up in
    const full = (d, room) => { const X = x + dx * d, Z = z + dz * d, r = 0.24; for (const k of K) if (topOf(k) > top + 0.12 && k.y0 < top + room && X + r > k.x0 && X - r < k.x1 && Z + r > k.z0 && Z - r < k.z1) return true; return false; };
    if (thin ? full((t0 + t1) / 2, 0.8) || full(end, 1.2) : full(end, 1.65)) return null;
    return { t0, t1, top, h, thin, end, dx, dz, wire, roof: best.vt !== undefined };
  }
  // is there something to go over right here? held: running with the jump button down
  tryVault(input, held) {
    const P = G.player, c = P.char;
    if (P.limited || this.indoors || c.vehicle || c.deck || c.swimming && held || this.v || this.open) return false;
    const roof = c.floorRef && G.homes.at && G.homes.at.dest.k === 'roof'; if (c.floorRef && !roof) return false;
    const mv = input.move, m = Math.hypot(mv.x, mv.y); let a = G.cover.on ? G.cover.inYaw : c.yaw; // (behind cover: over it)
    if (m > 0.2) { const Y = P.camYaw; a = Math.atan2(Math.sin(Y) * mv.y - Math.cos(Y) * mv.x, Math.cos(Y) * mv.y + Math.sin(Y) * mv.x); } else if (held || !c.grounded) return false;
    const dx = Math.sin(a), dz = Math.cos(a), sp = Math.max(0, c.vx * dx + c.vz * dz);
    const o = this.look(c.x, c.y, c.z, dx, dz, !c.grounded ? 0.8 : held ? 0.7 + sp * 0.15 : 0.95 + sp * 0.16); if (!o) return false;
    this.start(o, sp); return true;
  }
  // from a prompt: up what's in that direction. False: there's no way up there
  up(dx, dz, reach = 1.7) { const c = G.player.char; if (this.v || this.open) return false; const o = this.look(c.x, c.y, c.z, dx, dz, reach); if (o) this.start(o, 0); return !!o; }
  start(o, sp) {
    G.cover.leave(); const P = G.player, c = P.char, run = sp > 5.2, kind = o.h > REACH ? 'scale' : o.thin && o.h <= HOP ? 'over' : 'haul', V = this.v = { ...o, kind, run, sp, t: 0, x: c.x, y: c.y, z: c.z, near: Math.max(0, o.t0 - 0.36), side: 1 };
    if (kind === 'over') { V.dc = (o.t0 + o.t1) / 2; V.pk = Math.max(c.y + 0.22, o.top - 0.44); V.T = Math.max(o.end / Math.max(sp, 3.2), run ? 0.26 : 0.56 + o.h * 0.08); V.s = o.end / V.T; }
    else if (kind === 'haul') V.T = o.h < 1.2 ? (run ? 0.34 : 0.6) : (run ? 0.56 : 0.86) + (o.h - 1.2) * (run ? 0.17 : 0.3);
    else { // the jump at it, hand over hand, one leg over
      V.y1 = c.y + (run ? 1.3 : 0.75); V.y2 = o.top - 1.05; V.T1 = run ? 0.24 : 0.34; V.T2 = V.T1 + Math.max(0.12, (V.y2 - V.y1) / (run ? 3.3 : 2.3)); V.T = V.T2 + (run ? 0.46 : 0.68);
    }
    c.yaw = Math.atan2(o.dx, o.dz); c.sneaking = c.swimming = false; if (c.pose.state === 'swim') c.pose.state = 'stand'; c.pose.sneak = 0; c.weapon = null; P.aiming = c.pose.aim = false; c.pose.soft = 20; c.vy = 0; this.sky = false; this.roll = 0;
    bus.emit('sound', kind === 'scale' ? 'rattle' : 'hop', c.x, c.z);
  }
  // hands and feet on it (characters.js bends the arms and legs to get there). u: along, l: to the left, y: height
  hold(limb, u, l, y, w) {
    const V = this.v, c = G.player.char, I = c.pose.ik || (c.pose.ik = { f: -1, hL: new THREE.Vector4(), hR: new THREE.Vector4(), fL: new THREE.Vector4(), fR: new THREE.Vector4(), lean: 0, twist: 0, roll: 0 });
    if (I.f !== G.frame) { I.f = G.frame; I.stand = true; I.lean = 0; I.turn = 0; I.side = 0; I.hL.w = I.hR.w = I.fL.w = I.fR.w = 0; }
    I[limb].set(V.x + V.dx * u + V.dz * l, y, V.z + V.dz * u - V.dx * l, clamp(w, 0, 1));
  }
  vaultStep(dt) {
    const V = this.v, P = G.player, c = P.char, S = c.pose; V.t += dt; const u = Math.min(1, V.t / V.T); let d, y, k = u;
    if (V.kind === 'over') {
      d = V.run || V.sp > 3 ? u * V.end : V.end * (u * 0.45 + ease(u) * 0.55); const s0 = Math.max(0, V.dc - 1.5), p = clamp((d - s0) / Math.max(0.05, V.dc - s0), 0, 1);
      y = d < V.dc ? V.y + (V.pk - V.y) * (1 - (1 - p) * (1 - p)) : V.pk - 12 * ((d - V.dc) / Math.max(V.s, 3)) ** 2; k = d < V.dc ? p * 0.5 : 0.5 + 0.5 * (d - V.dc) / (V.end - V.dc);
      this.hold('hL', (V.t0 + V.t1) / 2, 0.36, V.top + 0.02, Math.min((k - 0.12) * 7, (0.78 - k) * 7));
    } else if (V.kind === 'haul') {
      const low = V.h < 1.2; d = track([[0, 0], [low ? 0.4 : 0.26, V.near], [low ? 0.5 : 0.6, V.near + 0.05], [1, V.end]], u);
      y = low ? V.y + (V.top - V.y) * ease(u / 0.72) : track([[0, V.y], [0.3, Math.max(V.y + 0.12, V.top - 1.75)], [0.7, V.top - 0.32], [1, V.top + (V.thin ? 0.03 : 0.01)]], u);
      const w = Math.min((u - 0.06) * 9, (0.86 - u) * 9); this.hold('hL', V.t0 + 0.07, 0.27, V.top + 0.02, w); this.hold('hR', V.t0 + 0.07, -0.27, V.top + 0.02, w);
    } else {
      const f = V.t0 - 0.03;
      if (V.t < V.T1) { const q = V.t / V.T1; d = V.near * ease(q); y = V.y + (V.y1 - V.y) * (1 - (1 - q) * (1 - q)); k = 0; }
      else if (V.t < V.T2) { const q = (V.t - V.T1) / (V.T2 - V.T1); d = V.near; y = V.y1 + (V.y2 - V.y1) * q; k = 0.5 * q; if (Math.floor((y - V.y1) / 0.5) !== V.n) { V.n = Math.floor((y - V.y1) / 0.5); bus.emit('sound', 'rattle', c.x, c.z); } }
      else { const q = (V.t - V.T2) / (V.T - V.T2); d = track([[0, V.near], [0.35, V.near + 0.06], [1, V.end]], q); y = track([[0, V.y2], [0.5, V.top - 0.3], [1, V.top - 0.55]], q); k = 0.5 + 0.5 * q; }
      const g = (y - V.y1) / 0.5, step = (o) => { const a = (g + o) / 2, n = Math.floor(a); return (n + ease((a - n) * 2) - o / 2) * 1.0; }, w = Math.min((V.t - 0.05) * 7, (0.93 - k) * 12), wf = Math.min((V.t - V.T1 * 0.8) * 9, (0.62 - k) * 12);
      const cap = V.top + 0.02; this.hold('hL', f + 0.03, 0.2, Math.min(cap, V.y1 + 1.95 + step(0)), w); this.hold('hR', f + 0.03, -0.2, Math.min(cap, V.y1 + 1.95 + step(1)), w);
      this.hold('fL', f - 0.08, 0.13, V.y1 + 0.22 + step(1), wf); this.hold('fR', f - 0.08, -0.13, V.y1 + 0.22 + step(0), wf);
    }
    c.x = V.x + V.dx * d; c.z = V.z + V.dz * d; c.y = y; c.vx = V.dx * 0.01; c.vz = V.dz * 0.01; c.vy = 0; c.grounded = true; c.weapon = null; P.lastVy = 0; this.lastVy = 0;
    c.animate(dt); S.walk = S.run = 0; S.activity = V.kind; S.actT = k;
    if (u < 1) return;
    // off you go again, at the speed you came with
    this.v = null; S.activity = null; const out = V.kind === 'scale' ? 1.6 : V.run ? V.sp * 0.97 : V.thin ? 2.4 : 1.2; c.vx = V.dx * out; c.vz = V.dz * out; c.vy = V.kind === 'over' ? -24 * (V.end - V.dc) / Math.max(V.s, 3) : V.thin ? -1.2 : 0; c.grounded = !V.thin;
    if (V.thin) { if (c.floorRef) G.homes.leaveRoof(); this.softLand = V.h > 1.4 && V.h < 5; }
    this.softT = 0.22;
  }

  // ------------------------------------------------------------ in the air
  height(c) { const g = G.map.groundY(c.x, c.z, c.y); return c.y - Math.max(g < -1 ? -1.3 : g, G.city.topAt(c.x, c.z, 0.15, c.y + 0.3)); }
  // runs first when you're on foot (player.js); true: it's taken care of
  step(dt, input) {
    const P = G.player, c = P.char, S = c.pose;
    if (this.v) { this.vaultStep(dt); return true; }
    if (this.softT > 0) { this.softT -= dt; if (this.softT <= 0) S.soft = 0; }
    if (this.open) { this.glide(dt, input); return true; }
    if (c.swimming && !P.limited && input.pressed.jump && this.tryVault(input, false)) { this.vaultStep(dt); return true; } // up out of the water
    if (P.limited || c.swimming || c.deck || this.indoors) { this.sky = false; return false; }
    if ((input.pressed.jump || input.held.jump && (!c.grounded || input.held.sprint && Math.hypot(c.vx, c.vz) > 4.5)) && this.tryVault(input, !input.pressed.jump)) { this.vaultStep(dt); return true; }
    if (c.grounded || P.interior) { this.sky = false; return false; }
    G.homes.landRoof(c); const h = c.floorRef ? c.y - c.floorRef.y : this.height(c); this.h = h;
    if (input.pressed.jump && h > 6) { this.pull(); this.glide(dt, input); return true; }
    if (this.sky ? h > 0.4 : c.vy < -8.5 && h > 7) { this.fall(dt, input, h); return true; }
    this.sky = false; if (S.activity === 'sky') { S.activity = null; this.softT = 0.2; }
    return false;
  }
  wish(input) { const Y = G.player.camYaw, mv = input.move; return [Math.sin(Y) * mv.y - Math.cos(Y) * mv.x, Math.cos(Y) * mv.y + Math.sin(Y) * mv.x]; }
  fall(dt, input, h) {
    const P = G.player, c = P.char, S = c.pose, [wx, wz] = this.wish(input);
    if (!this.sky) { this.sky = true; S.soft = 7; P.aiming = S.aim = false; }
    c.weapon = null; P.nearVehicle = null; const vy = c.vy; c.physics(dt, wx * 17, wz * 17, 6); if (c.vy < -52) c.vy = -52;
    const sp = Math.hypot(c.vx, c.vz), to = Math.hypot(wx, wz) > 0.2 ? Math.atan2(wx, wz) : sp > 4 ? Math.atan2(c.vx, c.vz) : c.yaw, df = angDiff(to, c.yaw); c.yaw += df * Math.min(1, dt * 2.6);
    c.animate(dt); S.activity = 'sky'; S.mA = smooth(S.mA || 0, clamp(df * 1.4, -1, 1), 5, dt); S.mB = smooth(S.mB || 0, clamp(sp / 15, 0, 1), 3, dt); S.walk = S.run = 0; this.h = h;
    if (c.grounded || c.swimming || c.deck) { // (the water is kinder, but not from up there)
      this.sky = false; S.activity = null; this.softT = 0.1; const hit = -vy - (c.swimming ? 26 : 13); if (hit > 0) P.hurt(hit * (c.swimming ? 4 : 9), null); if (c.swimming) bus.emit('sound', 'splash', c.x, c.z); P.lastVy = 0;
    }
  }
  pull() {
    const c = G.player.char, S = c.pose; this.sky = false; S.soft = 9; this.softT = 0; S.mA = S.mB = 0;
    this.open = { t: 0, sp: Math.hypot(c.vx, c.vz), yaw: Math.hypot(c.vx, c.vz) > 4 ? Math.atan2(c.vx, c.vz) : c.yaw, turn: 0, bounce: 0, to: 0 };
    G.player.aiming = S.aim = false; bus.emit('sound', 'chute'); G.weapons.shake = Math.max(G.weapons.shake, 0.18);
    const d = G.save.data; if (!d.chuteTip) { d.chuteTip = 1; G.save.dirty(); G.ui.toast(how('🪂 Steer with the stick. Forward dives, back brakes', '🪂 A and D steer, W dives, S brakes before you land', '🪂 Steer with the left stick. Forward dives, back brakes before you land')); }
  }
  glide(dt, input) {
    const P = G.player, c = P.char, S = c.pose, O = this.open, mv = input.move; O.t += dt; const k = clamp((O.t - 0.15) / 0.75, 0, 1);
    if (S.state === 'ragdoll' || P.state !== 'alive') { this.let(); return; }
    const dive = Math.max(0, mv.y), brake = clamp(Math.max(-mv.y, input.held.jump && O.t > 0.6 ? 1 : 0), 0, 1), h = this.h = c.floorRef ? c.y - c.floorRef.y : this.height(c);
    O.turn = smooth(O.turn, clamp(mv.x, -1, 1), 3.2, dt); O.yaw -= O.turn * 1.25 * k * dt; O.brake = smooth(O.brake || 0, brake, 4, dt); O.dive = smooth(O.dive || 0, dive, 2.5, dt);
    if (O.bounce > 0) { O.bounce -= dt; O.yaw += angDiff(O.to, O.yaw) * Math.min(1, dt * 6); }
    O.sp = smooth(O.sp, 10.5 + O.dive * 6 - O.brake * 6.5, k < 1 ? 1.2 : 1.7, dt);
    const sink = 4.3 + O.dive * 4.4 - O.brake * 2.3 + Math.abs(O.turn) * 1.5, vy = smooth(c.vy, -sink, 0.4 + k * 5, dt);
    c.yaw = O.yaw; c.vx = Math.sin(O.yaw) * O.sp; c.vz = Math.cos(O.yaw) * O.sp; c.vy = vy + 24 * dt; c.grounded = false; c.weapon = null; P.nearVehicle = null; G.homes.landRoof(c);
    const x = c.x, z = c.z; c.physics(dt, c.vx, c.vz, 0); P.lastVy = this.lastVy = 0;
    // into a wall: it turns you away from it
    if (!c.grounded && O.sp > 3 && Math.hypot(c.x - x, c.z - z) < O.sp * dt * 0.55 && O.bounce <= 0) {
      const o = { x: 0, z: 0, nx: 0, nz: 0, hit: 0 }, fx = Math.sin(O.yaw), fz = Math.cos(O.yaw); G.city.collideCircle(c.x + fx * 0.5, c.z + fz * 0.5, 0.6, c.y, o); const q = fx * o.nx + fz * o.nz;
      O.to = o.hit && q < 0 ? Math.atan2(fx - 2 * q * o.nx, fz - 2 * q * o.nz) : O.yaw + Math.PI; O.bounce = 0.8; O.sp = 3; bus.emit('sound', 'hop', c.x, c.z);
    }
    c.animate(dt); S.walk = S.run = 0; S.activity = 'canopy'; S.mA = O.turn; S.mB = O.dive - O.brake;
    if (c.grounded || c.swimming || c.deck) { const hard = vy < -6.3 && !c.swimming; this.let(); if (hard) this.startRoll(); else if (!c.swimming) bus.emit('sound', 'hop', c.x, c.z); return; }
    if (input.pressed.enter && O.t > 0.5) { this.let(); this.sky = h > 7; c.vy = Math.min(c.vy, -1); }
  }
  // the canopy goes its own way
  let() {
    const c = G.player.char, O = this.open; this.open = null; c.pose.activity = null; this.softT = 0.25; c.pose.soft = Math.max(c.pose.soft || 0, 9);
    this.fallen.push({ x: c.x, y: c.y, z: c.z, yaw: O.yaw, vx: Math.sin(O.yaw) * O.sp * 0.4, vz: Math.cos(O.yaw) * O.sp * 0.4, t: 0, low: c.grounded || c.swimming, k: this.size(O.t) }); if (this.fallen.length > 3) this.fallen.shift();
  }
  startRoll() { this.roll = 1e-4; const S = G.player.char.pose; S.soft = 26; this.softT = 0; bus.emit('sound', 'hop'); }
  // the end of the on-foot update: how you come down, and the roll out of it
  land(dt) {
    const P = G.player, c = P.char, S = c.pose, v = P.lastVy || 0;
    if (c.grounded && v < -6 && !c.swimming) {
      const run = Math.hypot(c.vx, c.vz) > 3.4 && !P.aiming, from = this.softLand ? 16 : run ? 15.5 : 13; if (v < -from) P.hurt((-v - from) * 9, null); if (run && v < -8.6 && !c.dead && S.state === 'stand') this.startRoll();
      this.softLand = false; S.squat = clamp((-v - 5) / 9, 0, 1);
    }
    if (c.grounded) this.softLand = false;
    P.lastVy = c.vy;
    S.airT = smooth(S.airT || 0, c.grounded || c.swimming || c.deck ? 0 : 1, c.grounded ? 14 : 7, dt); S.squat = Math.max(0, (S.squat || 0) - dt * 3.4);
    if (this.roll > 0) {
      this.roll += dt / 0.56; const f = Math.max(5.2, Math.hypot(c.vx, c.vz)) * (this.roll < 0.85 ? 1 : 0.9); c.vx = Math.sin(c.yaw) * f; c.vz = Math.cos(c.yaw) * f; S.activity = 'roll'; S.actT = this.roll;
      if (this.roll >= 1 || S.state !== 'stand' || !c.grounded) { this.roll = 0; S.activity = null; this.softT = 0.16; if (S.softA) S.softA[27] -= Math.PI * 2; }
    }
  }

  // ------------------------------------------------------------ out of something that's flying
  flying(v) { if (!v || v.destroyed || v.frozen || !(v.def.fly || v.kind === 'plane' || v.kind === 'heli') || v.grounded) return false; const g = G.map.groundY(v.x, v.z, v.y); return v.y - Math.max(g < -1 ? -1.3 : g, G.city.topAt(v.x, v.z, 0.3, v.y)) > 4; }
  // F at the controls
  bail(v) { if (!this.flying(v)) return false; const s = v.doorPos(1); G.player.exitVehicle(false); this.leap(v, s[0], s[1]); return true; }
  leap(v, x, z) {
    const P = G.player, c = P.char, S = c.pose; G.homes.leaveRoof(); c.x = x; c.z = z; c.y = v.y - 0.4; c.vx = v.vx * 0.9 + (x - v.x) * 0.5; c.vz = v.vz * 0.9 + (z - v.z) * 0.5; c.vy = Math.min(0, v.vy || 0) * 0.6 - 2.5; c.yaw = v.yaw; c.grounded = false; c.hidden = false; c.floorRef = null;
    S.state = 'stand'; S.sitBlend = 0; S.rootPitch = S.rootRoll = 0; this.clearT = G.t + 2.5; P.lastVy = 0; this.sky = true; S.soft = 7; this.softT = 0; bus.emit('sound', 'whoosh');
  }

  // ------------------------------------------------------------ every frame
  update(dt) {
    const P = G.player, c = P.char, S = c.pose, v = c.vehicle;
    if ((this.busy || this.roll) && (P.state !== 'alive' || S.state === 'ragdoll' || v || (G.cutscene && G.cutscene.active))) this.reset();
    if (this.v && c.floorRef && !(G.homes.at && G.homes.at.dest.k === 'roof')) this.v = null;
    // off a tower's roof some other way (you flew off, you were thrown off): you're not up there any more
    const at = G.homes.at; if (at && at.dest.k === 'roof') { const f = at.fl.floorRef; if (v && !v.grounded && v.y > f.y + 3 || c.x < f.x0 - 1.6 || c.x > f.x1 + 1.6 || c.z < f.z0 - 1.6 || c.z > f.z1 + 1.6) { G.homes.leaveRoof(); } }
    // the first time you're up there: how to get down
    const d = G.save.data; if (v && !d.jumpTip && this.flying(v) && v.y > 45 && !G.airRaces.active) { d.jumpTip = 1; G.save.dirty(); G.ui.toast(how('🪂 You can jump out up here. There\'s a parachute on your back', '🪂 F jumps out up here. There\'s a parachute on your back', '🪂 {t} jumps out up here. There\'s a parachute on your back')); }
    const sp = this.sky ? Math.hypot(c.vx, c.vy, c.vz) / 52 : this.open ? 0.12 + this.open.sp / 45 : 0; this.wind = smooth(this.wind, sp, 4, dt); if (G.audio.wind) G.audio.wind(this.wind < 0.01 ? 0 : this.wind);
    for (let i = this.fallen.length - 1; i >= 0; i--) { const f = this.fallen[i]; f.t += dt; f.x += f.vx * dt; f.z += f.vz * dt; f.vx *= Math.exp(-dt * 1.4); f.vz *= Math.exp(-dt * 1.4); if (!f.low) f.y -= 3 * dt; if (f.t > (f.low ? 1.5 : 7)) this.fallen.splice(i, 1); }
  }
  // the hint at the bottom of the screen
  tip() {
    if (this.open) return this.open.t < 5 && this.h > 9 && (!G.isTouch || G.pad.on) ? { key: 'S', text: 'Brake before you land' } : null; // (touch: the buttons say it)
    return this.sky && this.h > 7 ? { key: 'Space', text: this.h < 70 && G.player.char.vy < -14 ? 'Open the parachute now!' : 'Open your parachute' } : null;
  }
  // online: what you're doing, so everybody sees it
  field() {
    const S = G.player.char.pose, i = ACTS.indexOf(S.activity); if (i < 0) return null; const f = (n) => Math.round((n || 0) * 100) / 100;
    return [i, f(S.actT), f(S.mA), f(S.mB), this.open ? f(Math.min(9, this.open.t)) : 0];
  }

  // ------------------------------------------------------------ the camera
  cam(P, dt) { // [how far away, how high, the field of view]
    if (!this.air) return null; const O = this.open;
    if (O && P.lookIdle > 0.9) { P.camYaw += angDiff(O.yaw, P.camYaw) * Math.min(1, dt * 1.9); P.camPitch = smooth(P.camPitch, 0.3 + O.dive * 0.14, 1.2, dt); } else if (this.sky && P.lookIdle > 1.2) P.camPitch = smooth(P.camPitch, 0.5, 0.8, dt);
    return O ? [11.5, 3.1, 70] : [6.4, 0.9, 72];
  }

  // ------------------------------------------------------------ drawing it
  size(t) { const k = clamp((t - 0.12) / 0.78, 0, 1), q = 1 - k; return k <= 0 ? 0 : 1 - q * q * q * (1 - 2.4 * k); } // it snaps open and gives a little
  render(r) {
    const low = G.quality && G.quality.draw < 500, geo = () => canopy(low), rig = () => lines(low), cam = G.camera.position;
    const one = (c, t, turn) => {
      if (dist(c.x, c.z, cam.x, cam.z) > 700) return; const S = c.pose, k = this.size(t); if (k < 0.02) return;
      _e.set(S.rootPitch || 0, c.yaw, S.rootRoll || 0, 'YXZ'); _m.compose(_p.set(c.x + (S.rootX || 0), c.y + (S.rootY || 0), c.z + (S.rootZ || 0)), _q.setFromEuler(_e), _s.set(1, 1, 1));
      const b = Math.sin((G.t || 0) * 5.3) * 0.012, wide = 0.1 + 0.9 * k; _e.set(-(S.mB || 0) * -0.1 + (1 - k) * -0.5, 0, (turn || 0) * 0.3, 'YXZ');
      _n.compose(_p.set(0, SHOULDER, 0), _q.setFromEuler(_e), _s.set(wide * (1 + b), 0.45 + 0.55 * k, (0.3 + 0.7 * k) * (1 - b * 1.6))); _m.multiply(_n);
      r.pushRaw('canopy', geo, 12, _m, _w); r.pushRaw('canopyRig', rig, 12, _m, _w);
    };
    if (this.open) one(G.player.char, this.open.t, this.open.turn);
    if (G.net && G.net.connected) for (const o of G.net.remotes.values()) if (o.chuteT !== undefined && !o.char.hidden && o.char.pose.activity === 'canopy') one(o.char, o.chuteT, o.char.pose.mA);
    for (const f of this.fallen) { // it sinks and folds up behind you
      const a = ease(f.t / (f.low ? 0.7 : 3)), go = 1 - ease((f.t - (f.low ? 0.75 : 6)) / 0.6); if (f.k * go < 0.03) continue; _e.set(-a * (f.low ? 1.25 : 0.7), f.yaw, Math.sin(f.t * 2.1) * 0.1 * (f.low ? 1 - a : 1), 'YXZ');
      _m.compose(_p.set(f.x, f.y + (f.low ? 0.25 : SHOULDER), f.z), _q.setFromEuler(_e), _s.set(f.k * go * (1 - a * 0.25), f.k * go * (1 - a * 0.35), f.k * go * (1 - a * 0.3))); r.pushRaw('canopy', geo, 12, _m, _w);
    }
  }
}

// ------------------------------------------------------------ the parachute: nine cells of cloth in the colours of a Miami
// evening, on an arc round your shoulders (that's where 0, 0, 0 is), +z is the way it flies
const SHOULDER = 1.42, ARC = 0.68, LINE = 5.7, NOSE = 1.3, TAIL = -1.35;
const CLOTH = [0xffd35a, 0xffa23f, 0xff6a4d, 0xf23f7c, 0x7a2f93];
function shape(low) { return { cells: 9, across: low ? 2 : 5, along: low ? 5 : 10 }; }
// a point on the cloth: s -1..1 across, t 0..1 from nose to tail, top or bottom
function at(s, t, top, cells) {
  const rib = Math.abs(Math.sin((s + 1) / 2 * cells * Math.PI)), a = s * ARC, z = NOSE + (TAIL - NOSE) * t, foil = 1.48 * Math.sqrt(Math.max(0, t + 0.012)) - 1.1 * t - 0.38 * t * t;
  const h = top ? foil * (0.62 + 0.2 * Math.sqrt(rib)) : -0.05 * Math.sqrt(rib) * Math.sin(Math.min(1, t * 1.1) * Math.PI), R = LINE + Math.max(0, h) + (top ? 0 : h); return [Math.sin(a) * R, Math.cos(a) * R - 0.2 * Math.abs(s) ** 3, z + (1 - Math.cos(a)) * -0.7];
}
export function canopy(low) {
  const b = new GeoBuilder(), { cells, across, along } = shape(low), N = cells * across, mid = [0, 0, 0], sub = (p, q) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]], cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
  const nrm = (s, t, top) => { const e = 0.012, u = sub(at(Math.min(1, s + e), t, top, cells), at(Math.max(-1, s - e), t, top, cells)), v = sub(at(s, Math.min(1, t + e), top, cells), at(s, Math.max(0, t - e), top, cells)), n = cross(u, v), l = Math.hypot(...n) || 1, o = at(s, t, top, cells), up = n[0] * (o[0] - mid[0]) + n[1] * (o[1] - mid[1]) > 0 === top ? 1 : -1; return n.map((x) => x / l * up); };
  const tri = (P, C) => { const [p, q, r] = P.map((x) => x.p), n = cross(sub(q, p), sub(r, p)), m = P[0].n, o = n[0] * m[0] + n[1] * m[1] + n[2] * m[2] > 0 ? P : [P[0], P[2], P[1]]; b.triN(o[0].p, o[1].p, o[2].p, o[0].n, o[1].n, o[2].n, C, 255); };
  const dim = (c, k) => [((c >> 16) & 255) * k, ((c >> 8) & 255) * k, (c & 255) * k].map((x) => Math.min(255, Math.round(x)));
  for (let i = 0; i < N; i++) {
    const cell = Math.floor(i / across), C = CLOTH[Math.abs(cell - 4)], s0 = i / N * 2 - 1, s1 = (i + 1) / N * 2 - 1;
    for (const top of [true, false]) for (let j = 0; j < along; j++) {
      const t0 = (j / along) ** 1.35, t1 = ((j + 1) / along) ** 1.35, V = (s, t) => ({ p: at(s, t, top, cells), n: nrm(s, clamp(t, 0.01, 0.99), top) }), a = V(s0, t0), c = V(s1, t0), d = V(s1, t1), e = V(s0, t1);
      const band = top && j === Math.floor(along * 0.55) ? [255, 246, 226] : dim(C, top ? 1 : 0.86); tri([a, c, d], band); tri([a, d, e], band);
    }
    // the open mouths of the cells, and the tail
    const m0 = at(s0, 0, true, cells), m1 = at(s1, 0, true, cells), l0 = at(s0, 0, false, cells), l1 = at(s1, 0, false, cells), q0 = [m0[0], m0[1] + 0.13, m0[2] - 0.05], q1 = [m1[0], m1[1] + 0.13, m1[2] - 0.05], N1 = [0, 0, 1]; for (const T of [[l0, l1, q1], [l0, q1, q0]]) tri(T.map((p) => ({ p, n: N1 })), dim(C, 0.32));
    const e0 = at(s0, 1, true, cells), e1 = at(s1, 1, true, cells), g0 = at(s0, 1, false, cells), g1 = at(s1, 1, false, cells), N2 = [0, 0, -1]; for (const T of [[g0, g1, e1], [g0, e1, e0]]) tri(T.map((p) => ({ p, n: N2 })), dim(C, 0.7));
  }
  // the little walls at the tips that keep it flying straight
  for (const s of [-1, 1]) for (let j = 0; j < 4; j++) { const p = at(s, j / 4, false, cells), q = at(s, (j + 1) / 4, false, cells), d = (t) => 0.62 * Math.sin((0.15 + t * 0.85) * Math.PI) + 0.08, p2 = [p[0] + s * 0.05, p[1] - d(j / 4), p[2]], q2 = [q[0] + s * 0.05, q[1] - d((j + 1) / 4), q[2]]; for (const n of [[1, 0, 0], [-1, 0, 0]]) for (const T of [[p, q, q2], [p, q2, p2]]) tri(T.map((x) => ({ p: [x[0] + n[0] * 0.004, x[1], x[2]], n })), dim(CLOTH[4], 0.9)); }
  return b.build();
}
// the lines of a car's (emperor.js draws it two and a half times as big): from four corners up to the cloth
export function cargoRig(low) {
  const b = new GeoBuilder(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), M = new THREE.Matrix4(); const rod = (p, q, r, col) => { Y.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]); const L = Y.length(); Y.normalize(); X.set(0, 0, 1).cross(Y); if (X.lengthSq() < 1e-4) X.set(1, 0, 0); X.normalize(); Z.crossVectors(X, Y); M.makeBasis(X, Y, Z); M.setPosition(p[0], p[1], p[2]); b.push(M); b.cyl(0, 0, 0, r, L, 4, col); b.pop(); };
  for (const s of [-1, 1]) for (const [t, z] of [[0.08, 0.62], [0.78, -0.62]]) { const k = [s * 0.12, 1.5, z * 0.2]; rod([s * 0.34, 0.05, z], k, 0.012, 0x2a2036); for (const S of low ? [0.95, 0.45] : [0.98, 0.72, 0.46, 0.2]) rod(k, at(s * S, t, false, 9), 0.006, 0xe9e2f2); }
  return b.build();
}
// the lines, gathered at the straps over your shoulders, the two handles you steer with, and the pack on your back
export function lines(low) {
  const b = new GeoBuilder(), cells = 9, X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), M = new THREE.Matrix4();
  const rod = (p, q, r, col, n = 3) => { Y.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]); const L = Y.length(); Y.normalize(); X.set(0, 0, 1).cross(Y); if (X.lengthSq() < 1e-4) X.set(1, 0, 0); X.normalize(); Z.crossVectors(X, Y); M.makeBasis(X, Y, Z); M.setPosition(p[0], p[1], p[2]); b.push(M); b.cyl(0, 0, 0, r, L, n, col); b.pop(); };
  const LN = 0xe9e2f2, WEB = 0x2a2036;
  for (const s of [-1, 1]) {
    const f = [s * 0.27, 0.86, 0.09], k = [s * 0.27, 0.86, -0.08]; for (const e of [f, k]) rod([s * 0.19, 0.0, e[2] * 0.6], e, 0.018, WEB, 5);
    for (let i = low ? 1 : 0; i <= 4; i += low ? 2 : 1) { const S = s * (1 - i / 4.5 * 1); if (i === 4 && Math.abs(S) < 0.05) continue; for (const [t, e] of low ? [[0.08, f], [0.72, k]] : [[0.06, f], [0.3, f], [0.55, k], [0.8, k]]) rod(e, at(S, t, false, cells), 0.0075, LN); }
    const h = [s * 0.36, 0.62, -0.06]; rod(h, at(s * 0.86, 0.99, false, cells), 0.007, 0xff6a9a); if (!low) rod(h, at(s * 0.45, 0.99, false, cells), 0.007, 0xff6a9a); rod([h[0] - 0.05, h[1], h[2]], [h[0] + 0.05, h[1], h[2]], 0.015, 0xff4f8b, 5);
  }
  b.boxMM(-0.17, -0.5, -0.34, 0.17, 0.04, -0.15, 0x2a2036); b.boxMM(-0.15, -0.44, -0.365, 0.15, -0.12, -0.34, 0x3a2b4d); b.boxMM(-0.17, -0.09, -0.35, 0.17, -0.05, -0.34, 0xff4f8b);
  for (const s of [-1, 1]) b.boxMM(s * 0.15 - 0.025, -0.36, 0.13, s * 0.15 + 0.025, 0.03, 0.155, 0x2a2036);
  return b.build();
}
