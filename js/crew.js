// Story companions. Buddies tag along on jobs (on foot, riding in your car or on the back of your bike)
// and shoot at whoever is shooting at you. Leaders walk or drive somewhere while you follow (escort)
// or shadow them without being seen (tail).
import * as THREE from './three.js';
import { G, bus, dist, clamp, angDiff, rand } from './game.js';
import { Character } from './characters.js';

const _m = new THREE.Matrix4(), _v = new THREE.Vector3();

// ---------------------------------------------------------------- paths through the street grid
export function streetPath(fx, fz, tx, tz, side = 1, drive = false) {
  const m = G.map;
  const a = m.nearestNode(fx, fz), b = m.nearestNode(tx, tz);
  const ids = m.findPath(a, b) || [a.id];
  const pts = [];
  for (let i = 0; i < ids.length; i++) {
    const n = m.nodes[ids[i]], nx = m.nodes[ids[Math.min(ids.length - 1, i + 1)]];
    const pv = m.nodes[ids[Math.max(0, i - 1)]];
    let dx = nx.x - pv.x, dz = nx.z - pv.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    const off = drive ? 3.0 : 10.5; // driving lane / sidewalk
    pts.push([n.x - dz * off * side, n.z + dx * off * side]);
  }
  pts.push([tx, tz]);
  return pts;
}

// ---------------------------------------------------------------- seats
function seatFor(v, idx) {
  if (v.kind === 'bike') return { pos: [0, (v.bike ? v.bike.seatY : 0.8) + 0.05, (v.bike ? v.bike.seatZ : 0) - 0.5], bike: true };
  const s = v.def.seat || [0.45, 0.55, 0.1];
  const seats = [[-s[0], s[1], s[2]], [s[0], s[1], s[2] - 1.0], [-s[0], s[1], s[2] - 1.0]];
  return { pos: seats[idx % seats.length], bike: false };
}
function capacity(v) { return v.kind === 'bike' ? 1 : v.kind === 'car' && !v.def.open ? 3 : v.def.open ? 1 : 0; }
export function placePassenger(c, v, idx) {
  const st = seatFor(v, idx);
  v.bodyMatrix(_m);
  _v.set(st.pos[0], st.pos[1], st.pos[2]).applyMatrix4(_m);
  const P = c.pose;
  c.x = _v.x; c.y = _v.y - c.model_hipY; c.z = _v.z; c.yaw = v.yaw; c.vx = v.vx; c.vz = v.vz;
  P.state = st.bike ? 'bike' : 'sit'; P.sitBlend = 1; P.rootX = 0; P.rootY = 0; P.rootZ = 0; P.rootPitch = v.pitch || 0; P.rootRoll = v.roll || 0;
  P.steer = 0; P.tuck = 0; P.pedal = false; P.aim = false;
  c.hidden = !st.bike && !v.def.open;
}

// ---------------------------------------------------------------- buddy: follows you, rides along, fights
export class BuddyBrain {
  constructor(c, crew) { this.char = c; this.crew = crew; this.cd = rand(0.4, 1.0); this.lost = 0; this.stay = null; }
  target() {
    const c = this.char;
    let best = null, bd = 34;
    for (const o of G.npc.chars) {
      if (!o.hostile || o.dead || o.friendly) continue;
      const d = dist(o.x, o.z, c.x, c.z);
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  }
  update(dt) {
    const c = this.char, P = G.player, pc = P.char, v = pc.vehicle;
    if (c.dead) return;
    c.pose.activity = null;
    // riding with you
    if (c.rideIn) {
      const rv = c.rideIn;
      if (rv !== v || rv.destroyed) { // you got out (or it blew up): hop out beside it
        c.rideIn = null; c.pose.state = 'stand'; c.hidden = false; c.pose.rootPitch = 0; c.pose.rootRoll = 0;
        const sx = rv.x - Math.cos(rv.yaw) * (rv.def.wid / 2 + 0.9), sz = rv.z + Math.sin(rv.yaw) * (rv.def.wid / 2 + 0.9);
        c.x = sx; c.z = sz; c.y = Math.max(0, G.map.groundY(sx, sz)); c.vx = c.vz = 0;
      } else { placePassenger(c, rv, c.seat || 0); this.shootFrom(dt, true); return; }
    }
    if (this.stay) { // told to hold a spot (hacking, guarding)
      const [sx, sz] = this.stay, dx = sx - c.x, dz = sz - c.z, d = Math.hypot(dx, dz);
      c.physics(dt, d > 0.4 ? dx / d * 3.2 : 0, d > 0.4 ? dz / d * 3.2 : 0, 8);
      if (d > 0.4) c.yaw += angDiff(Math.atan2(dx, dz), c.yaw) * Math.min(1, dt * 8);
      else { if (this.stayYaw !== undefined) c.yaw += angDiff(this.stayYaw, c.yaw) * Math.min(1, dt * 6); c.pose.activity = this.stayAct || null; }
      this.shootFrom(dt, false);
      return;
    }
    if (v) {
      // get in: walk to the car, or catch up by magic if you drove off
      const d = dist(v.x, v.z, c.x, c.z);
      const taken = this.crew.list().filter((o) => o !== c && o.rideIn === v).length;
      if (taken < capacity(v)) {
        if (d < 4 || (d > 45 && (this.lost += dt) > 1.5)) { c.rideIn = v; c.seat = taken; this.lost = 0; return; }
        const dx = v.x - c.x, dz = v.z - c.z;
        c.physics(dt, dx / d * 6, dz / d * 6, 10); c.yaw += angDiff(Math.atan2(dx, dz), c.yaw) * Math.min(1, dt * 8);
        return;
      }
    }
    // on foot: keep 2.5-4 m behind, jog to catch up, fight
    const tgt = this.target();
    const d = dist(pc.x, pc.z, c.x, c.z);
    if (d > 70 && !v) { // stuck somewhere: reappear behind you
      const bx = pc.x - Math.sin(pc.yaw) * 2.5, bz = pc.z - Math.cos(pc.yaw) * 2.5;
      c.x = bx; c.z = bz; c.y = pc.y; c.floorRef = pc.floorRef || null;
    }
    c.floorRef = pc.floorRef || null;
    if (d > 3.2) {
      const dx = pc.x - c.x, dz = pc.z - c.z, sp = d > 9 ? 6.4 : d > 5 ? 4.2 : 2.2;
      c.physics(dt, dx / d * sp, dz / d * sp, 10);
      if (!tgt) c.yaw += angDiff(Math.atan2(dx, dz), c.yaw) * Math.min(1, dt * 8);
    } else c.physics(dt, 0, 0);
    this.shootFrom(dt, false, tgt);
  }
  shootFrom(dt, riding, tgt = this.target()) {
    const c = this.char;
    if (!tgt) { c.pose.aim = false; if (!riding) c.weapon = c.gunOut ? 'pistol' : null; return; }
    c.weapon = riding ? null : (c.gun || 'pistol'); c.pose.aim = !riding;
    if (!riding) c.yaw += angDiff(Math.atan2(tgt.x - c.x, tgt.z - c.z), c.yaw) * Math.min(1, dt * 10);
    this.cd -= dt;
    if (this.cd > 0) return;
    this.cd = rand(0.45, 0.9);
    const ox = c.x, oy = (riding ? c.y + 1.2 : c.y + 1.45), oz = c.z;
    const ex = tgt.x + rand(-0.6, 0.6), ey = tgt.y + 1.1, ez = tgt.z + rand(-0.6, 0.6);
    const l = Math.hypot(ex - ox, ey - oy, ez - oz);
    if (!G.city.raycast || G.city.raycast(ox, oy, oz, (ex - ox) / l, (ey - oy) / l, (ez - oz) / l, l) < l - 1) return; // no line of sight
    G.weapons.fire(c, c.gun || 'pistol', ox + (ex - ox) / l * 0.7, oy, oz + (ez - oz) / l * 0.7, (ex - ox) / l, (ey - oy) / l, (ez - oz) / l, { team: 'player', dmgMul: 0.75 });
    bus.emit('sound', c.gun || 'pistol', ox, oz);
  }
}

// ---------------------------------------------------------------- leaders: walk or drive a route; you follow
export class LeaderBrain {
  // opts: { pts, drive: vehicle|null, mode: 'escort'|'tail', speed, onArrive, onSpotted, onLost }
  constructor(c, opts) { Object.assign(this, opts); this.char = c; this.i = 0; this.done = false; this.closeT = 0; this.farT = 0; this.say = null; }
  update(dt) {
    const c = this.char, pc = G.player.char;
    if (c.dead || this.done) { if (!this.drive) c.physics(dt, 0, 0); return; }
    const pd = dist(c.x, c.z, pc.x, pc.z);
    // tailing: don't get too close, don't lose him
    if (this.mode === 'tail') {
      const close = this.drive ? 12 : 5;
      this.closeT = pd < close ? this.closeT + dt : Math.max(0, this.closeT - dt * 0.5);
      this.farT = pd > (this.drive ? 140 : 70) ? this.farT + dt : 0;
      if (this.closeT > 2.2 && this.onSpotted) { this.done = true; this.onSpotted(); return; }
      if (this.farT > 5 && this.onLost) { this.done = true; this.onLost(); return; }
    }
    const wait = this.mode === 'escort' && pd > (this.drive ? 75 : 22);
    if (this.drive) return this.driveStep(dt, wait);
    if (this.i >= this.pts.length) { this.done = true; c.vx = c.vz = 0; if (this.onArrive) this.onArrive(); return; }
    const [tx, tz] = this.pts[this.i], dx = tx - c.x, dz = tz - c.z, d = Math.hypot(dx, dz);
    if (d < 1.2) { this.i++; return; }
    if (wait) { c.physics(dt, 0, 0); c.pose.activity = 'wave'; c.yaw += angDiff(Math.atan2(pc.x - c.x, pc.z - c.z), c.yaw) * Math.min(1, dt * 4); return; }
    c.pose.activity = null;
    const sp = this.speed || (this.mode === 'tail' ? 1.6 : 1.9);
    c.physics(dt, dx / d * sp, dz / d * sp, 8);
    c.yaw += angDiff(Math.atan2(dx, dz), c.yaw) * Math.min(1, dt * 7);
    if (d > 30 && pd > 60) { c.x = tx; c.z = tz; } // teleport-catch-up when nobody is looking
  }
  driveStep(dt, wait) {
    const v = this.drive, c = this.char;
    if (v.destroyed) { this.done = true; return; }
    v.static = false;
    if (this.i >= this.pts.length) { v.ctrl.throttle = 0; v.ctrl.handbrake = true; if (Math.abs(v.speed) < 1) { this.done = true; if (this.onArrive) this.onArrive(); } return; }
    let [tx, tz] = this.pts[this.i];
    const d = dist(tx, tz, v.x, v.z);
    if (d < 7 && this.i < this.pts.length - 1) { this.i++; [tx, tz] = this.pts[this.i]; }
    const last = this.i >= this.pts.length - 1;
    if (last && d < 5) { this.i = this.pts.length; return; }
    // look ahead along the route for corners
    const n = this.pts[Math.min(this.pts.length - 1, this.i + 1)];
    const a1 = Math.atan2(tx - v.x, tz - v.z), a2 = Math.atan2(n[0] - tx, n[1] - tz);
    const corner = Math.abs(angDiff(a2, a1));
    let target = wait ? 0 : this.speed || (this.mode === 'tail' ? 13 : 12);
    if (corner > 0.6 && d < 22) target = Math.min(target, 6.5);
    if (last) target = Math.min(target, 2 + d * 0.5);
    // obstacles ahead
    const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
    for (const o of G.vehicles.near(v.x + fx * 8, v.z + fz * 8, 10, [])) {
      if (o === v) continue;
      const f = (o.x - v.x) * fx + (o.z - v.z) * fz, lat = Math.abs((o.x - v.x) * -fz + (o.z - v.z) * fx);
      if (f > 0 && f < 14 && lat < 2.4) target = Math.min(target, Math.max(0, f - 6) * 0.8);
    }
    v.ctrl.steer = clamp(-angDiff(a1, v.yaw) * 2.2, -1, 1);
    v.ctrl.throttle = clamp((target - v.speed) * 0.45, -1, 1);
    v.ctrl.handbrake = target < 0.3 && v.speed < 1;
    if (c.vehicle === v) v.placeDriver(c);
  }
}

// ---------------------------------------------------------------- the crew registry (used by missions)
export class Crew {
  constructor() { this.members = new Map(); bus.on('playerWasted', () => this.clear()); bus.on('playerBusted', () => this.clear()); }
  list() { return [...this.members.values()]; }
  get(id) { return this.members.get(id); }
  // add a buddy who follows you around
  add(id, model, opts = {}) {
    if (this.members.has(id)) return this.members.get(id);
    const pc = G.player.char;
    const a = opts.at || [pc.x - Math.sin(pc.yaw) * 2.5 + rand(-1, 1), pc.z - Math.cos(pc.yaw) * 2.5 + rand(-1, 1)];
    const c = opts.char || new Character(model, a[0], a[1], pc.yaw);
    if (!opts.char) { c.y = Math.max(pc.y, G.map.groundY(a[0], a[1])); G.npc.add(c); }
    c.keep = true; c.noCash = true; c.invulnerable = true; c.friendly = true; c.crewId = id; c.gun = opts.gun || 'pistol'; c.mission = true;
    c.brain = new BuddyBrain(c, this);
    this.members.set(id, c);
    return c;
  }
  remove(id, keepChar) {
    const c = this.members.get(id);
    if (!c) return;
    this.members.delete(id);
    if (c.rideIn) { c.rideIn = null; c.hidden = false; }
    if (!keepChar) G.npc.remove(c);
  }
  clear() { for (const id of [...this.members.keys()]) this.remove(id); }
  rebrain(id) { const c = this.get(id); if (c) { c.brain = new BuddyBrain(c, this); c.pose.activity = null; c.friendly = true; } }
  hold(id, at, yaw, act) { const c = this.get(id); if (c) { c.brain.stay = at; c.brain.stayYaw = yaw; c.brain.stayAct = act; } }
  release(id) { const c = this.get(id); if (c) { c.brain.stay = null; c.pose.activity = null; } }
  update(dt) { void dt; }
}
