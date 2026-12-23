// Story companions. Buddies tag along on jobs (on foot, riding in your car or on the back of your bike)
// and shoot at whoever is shooting at you. Leaders walk or drive somewhere while you follow (escort)
// or shadow them without being seen (tail).
import * as THREE from './three.js';
import { G, bus, dist, clamp, angDiff, rand } from './game.js';
import { Character } from './characters.js';
import { seatsShow } from './vehicles.js';
import { sit as sitIn, straddle } from './seating.js';

const _m = new THREE.Matrix4(), _v = new THREE.Vector3();

// ---------------------------------------------------------------- paths through the street grid
// Routes start on the road you're actually next to (not the nearest junction, which may be behind you),
// pick whichever junctions make the whole trip shortest, follow the right-hand lane or sidewalk around
// corners, and walk straight there when the destination is close and in plain view.
function edgeNear(x, z, heading) {
  const m = G.map;
  let best = null, bs = Infinity;
  for (const e of m.edges) {
    const A = m.nodes[e.a];
    const t = Math.max(0, Math.min(e.len, (x - A.x) * e.dx + (z - A.z) * e.dz));
    const px = A.x + e.dx * t, pz = A.z + e.dz * t, d = Math.hypot(px - x, pz - z);
    const sc = d - (heading ? Math.abs(e.dx * heading[0] + e.dz * heading[1]) * 6 : 0);
    if (sc < bs) { bs = sc; best = { edge: e, x: px, z: pz, t, d }; }
  }
  return best;
}
function edgeBetween(a, b) { const m = G.map; for (const id of m.nodes[a].edges) { const e = m.edges[id]; if ((e.a === a && e.b === b) || (e.a === b && e.b === a)) return e; } return null; }
function clearLine(fx, fz, tx, tz) {
  const d = Math.hypot(tx - fx, tz - fz);
  if (d < 0.5) return true;
  return G.city.raycast(fx, 1.0, fz, (tx - fx) / d, 0, (tz - fz) / d, d) >= d - 0.6;
}
const laneOff = (e, drive) => (drive ? (e.lanes === 2 ? 2.05 : 3.0) : e.w / 2 + 1.5);
// a chain of road points -> the right-hand lane / sidewalk line, cornering properly
function offsetChain(chain, ws) {
  const out = [];
  for (let i = 0; i < chain.length; i++) {
    const p = chain[i];
    const din = i > 0 ? norm(p.x - chain[i - 1].x, p.z - chain[i - 1].z) : null;
    const dout = i < chain.length - 1 ? norm(chain[i + 1].x - p.x, chain[i + 1].z - p.z) : null;
    const oin = i > 0 ? ws[i - 1] : 0, oout = i < chain.length - 1 ? ws[i] : 0;
    if (!din || !dout) { const d = din || dout, o = din ? oin : oout; if (d) out.push([p.x - d[1] * o, p.z + d[0] * o]); continue; }
    const r1 = [-din[1], din[0]], r2 = [-dout[1], dout[0]];
    const a1 = [p.x + r1[0] * oin, p.z + r1[1] * oin], a2 = [p.x + r2[0] * oout, p.z + r2[1] * oout];
    const cr = din[0] * dout[1] - din[1] * dout[0], dot = din[0] * dout[0] + din[1] * dout[1];
    if (dot < -0.5) { out.push(a1, a2); continue; }            // U-turn: two points
    if (Math.abs(cr) < 0.15) { out.push(a1); continue; }       // straight on
    const t = ((a2[0] - a1[0]) * dout[1] - (a2[1] - a1[1]) * dout[0]) / cr;
    out.push([a1[0] + din[0] * t, a1[1] + din[1] * t]);
  }
  return out;
}
function norm(x, z) { const l = Math.hypot(x, z); return l < 1e-6 ? null : [x / l, z / l]; }
function simplify(pts) {
  const out = [];
  for (const p of pts) {
    if (out.length && Math.hypot(p[0] - out[out.length - 1][0], p[1] - out[out.length - 1][1]) < 1) continue;
    if (out.length >= 2) {
      const a = out[out.length - 2], b = out[out.length - 1];
      const d1 = norm(b[0] - a[0], b[1] - a[1]), d2 = norm(p[0] - b[0], p[1] - b[1]);
      if (d1 && d2 && d1[0] * d2[0] + d1[1] * d2[1] > 0.999) out.pop(); // collinear
    }
    out.push(p);
  }
  return out;
}
function legPath(fx, fz, tx, tz, drive, heading) {
  const m = G.map;
  if (!drive && Math.hypot(tx - fx, tz - fz) < 70 && clearLine(fx, fz, tx, tz)) return [[tx, tz]];
  const from = edgeNear(fx, fz, heading), to = edgeNear(tx, tz, null);
  const fe = from.edge, te = to.edge;
  let chain, ws;
  if (fe === te) {
    chain = [{ x: from.x, z: from.z }, { x: to.x, z: to.z }]; ws = [laneOff(fe, drive)];
  } else {
    const plen = (p) => { let l = 0; for (let i = 1; i < p.length; i++) l += Math.hypot(m.nodes[p[i]].x - m.nodes[p[i - 1]].x, m.nodes[p[i]].z - m.nodes[p[i - 1]].z); return l; };
    let best = null, bc = Infinity;
    for (const sa of [fe.a, fe.b]) {
      const S = m.nodes[sa];
      const behind = heading && ((S.x - from.x) * heading[0] + (S.z - from.z) * heading[1]) < -1;
      for (const eb of [te.a, te.b]) {
        const E = m.nodes[eb];
        const p = sa === eb ? [sa] : m.findPath(S, E, true);
        if (!p) continue;
        if (p.length > 1 && p[1] === (sa === fe.a ? fe.b : fe.a)) continue;          // doubles back along the start road
        if (p.length > 1 && p[p.length - 2] === (eb === te.a ? te.b : te.a)) continue; // overshoots along the end road
        const c = Math.hypot(S.x - from.x, S.z - from.z) + plen(p) + Math.hypot(E.x - to.x, E.z - to.z) + (behind ? 150 : 0);
        if (c < bc) { bc = c; best = p; }
      }
    }
    if (!best) best = [m.nearestNode(fx, fz).id, ...(m.findPath(m.nearestNode(fx, fz), m.nearestNode(tx, tz), true) || []).slice(1)];
    chain = [{ x: from.x, z: from.z }, ...best.map((id) => m.nodes[id]), { x: to.x, z: to.z }];
    ws = [laneOff(fe, drive)];
    for (let i = 0; i < best.length - 1; i++) { const e = edgeBetween(best[i], best[i + 1]); ws.push(laneOff(e || fe, drive)); }
    ws.push(laneOff(te, drive));
  }
  const pts = offsetChain(chain, ws);
  pts.push([tx, tz]);
  return pts;
}
// opts: { drive, heading: [x, z], via: [[x, z], ...] }
export function routePath(fx, fz, tx, tz, opts = {}) {
  const out = [];
  let sx = fx, sz = fz;
  for (const v of opts.via || []) { out.push(v); sx = v[0]; sz = v[1]; }
  out.push(...legPath(sx, sz, tx, tz, !!opts.drive, opts.heading || null));
  return simplify(out);
}
export function streetPath(fx, fz, tx, tz, side = 1, drive = false) { void side; return routePath(fx, fz, tx, tz, { drive }); }

// ---------------------------------------------------------------- seats
function seatFor(v, idx) {
  if (v.kind === 'bike') return { pos: [0, (v.bike ? v.bike.seatY : 0.8) + 0.05, (v.bike ? v.bike.seatZ : 0) - 0.5], bike: true };
  const s = v.def.seat || [0.45, 0.55, 0.1];
  const seats = [[-s[0], s[1], s[2]], [s[0], s[1], s[2] - 1.0], [-s[0], s[1], s[2] - 1.0]];
  return { pos: seats[idx % seats.length], bike: false };
}
function capacity(v) { return v.kind === 'bike' ? 1 : v.kind === 'car' && !v.def.open ? 3 : v.def.open ? 1 : 0; }
export function placePassenger(c, v, idx) {
  c.ridingAt = [v, idx, G.frame];
  if (v.kind === 'car' && !v.def.open) { // cars: hips, hands and feet each have their place (seating.js)
    c.hidden = false; c.vx = v.vx; c.vz = v.vz; Object.assign(c.pose, { steer: 0, tuck: 0, pedal: false, aim: false }); sitIn(c, v, idx); return;
  }
  if (v.kind === 'bike') { c.hidden = false; c.vx = v.vx; c.vz = v.vz; Object.assign(c.pose, { steer: 0, aim: false }); straddle(c, v, true); return; }
  const st = seatFor(v, idx);
  v.bodyMatrix(_m);
  _v.set(st.pos[0], st.pos[1], st.pos[2]).applyMatrix4(_m);
  const P = c.pose;
  c.x = _v.x; c.y = _v.y - c.model_hipY; c.z = _v.z; c.yaw = v.yaw; c.vx = v.vx; c.vz = v.vz;
  P.state = st.bike ? 'bike' : 'sit'; P.sitBlend = 1; P.rootX = 0; P.rootY = 0; P.rootZ = 0; P.rootPitch = v.pitch || 0; P.rootRoll = v.roll || 0;
  P.steer = 0; P.tuck = 0; P.pedal = false; P.aim = false; if (!st.bike) P.carSeat = G.frame;
  c.hidden = !st.bike && !seatsShow(v);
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
      if (rv !== v || rv.destroyed) { // you got out (or it blew up): hop out beside it (their own door)
        if (!rv.destroyed && rv.kind === 'car') { G.vehicles.door(rv, 1, 0, c.seat || 0); G.vehicles.door(rv, 0, 0.6, c.seat || 0); }
        c.rideIn = null; c.pose.state = 'stand'; c.hidden = false; c.pose.rootPitch = 0; c.pose.rootRoll = 0;
        const sx = rv.x - Math.cos(rv.yaw) * (rv.def.wid / 2 + 0.9), sz = rv.z + Math.sin(rv.yaw) * (rv.def.wid / 2 + 0.9);
        c.x = sx; c.z = sz; c.y = Math.max(0, G.map.groundY(sx, sz)); c.vx = c.vz = 0;
      } else { placePassenger(c, rv, c.seat || 0); this.shootFrom(dt, true); return; }
    }
    if (this.stay) { // told to hold a spot (hacking, guarding)
      const [sx, sz] = this.stay, dx = sx - c.x, dz = sz - c.z, d = Math.hypot(dx, dz);
      const sp = d > 5 ? 5.5 : 3.2; // jog to a far spot, walk the last bit
      c.physics(dt, d > 0.4 ? dx / d * sp : 0, d > 0.4 ? dz / d * sp : 0, 8);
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
        if (d < 4 || (d > 45 && (this.lost += dt) > 1.5)) { c.rideIn = v; c.seat = taken; this.lost = 0; if (d < 4 && v.kind === 'car') { G.vehicles.door(v, 1, 0, taken); G.vehicles.door(v, 0, 0.8, taken); } return; }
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
    this.advance(c.x, c.z, 1.2);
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
  // move on to the next point once we're close, or already past it along the route (no circling back)
  advance(px, pz, rad) {
    while (this.i < this.pts.length - 1) {
      const [ax, az] = this.pts[this.i], [bx, bz] = this.pts[this.i + 1];
      const near = Math.hypot(ax - px, az - pz) < rad;
      const past = (px - ax) * (bx - ax) + (pz - az) * (bz - az) > 0;
      if (near || past) this.i++; else break;
    }
  }
  driveStep(dt, wait) {
    const v = this.drive, c = this.char;
    if (v.destroyed) { this.done = true; return; }
    v.static = false;
    if (this.i >= this.pts.length) { v.ctrl.throttle = 0; v.ctrl.handbrake = true; if (Math.abs(v.speed) < 1) { this.done = true; if (this.onArrive) this.onArrive(); } return; }
    this.advance(v.x, v.z, 7);
    let [tx, tz] = this.pts[this.i];
    const d = dist(tx, tz, v.x, v.z);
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
  constructor() { this.members = new Map(); bus.on('playerWasted', (revived) => { if (!revived) this.clear(); }); bus.on('playerBusted', () => this.clear()); }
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
