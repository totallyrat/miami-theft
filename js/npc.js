// Pedestrians, traffic and the generic NPC loop (brains). Far-away NPCs use cheap kinematic updates.
import * as THREE from './three.js';
import { G, clamp, rand, pick, chance, angDiff, angWrap, smooth, bus, SpatialHash, dist2 } from './game.js';
import { MAT, U } from './render.js';
const MATL = () => MAT.inst;
import { Character, randomPedLook, fueraLook } from './characters.js';
import { islanderLook } from './islanders.js';
import { randomTrafficType, VEH } from './vehicles.js';
import { placePassenger } from './crew.js';
import { BEACH, armOf, around, carsNow, choose, clock, cornerOf, junction, pedsNow, route, wetCars, wetPeople, wetSand, zone } from './cityzones.js';

const LANE_W = 3.3;
const tmp = [], near = [], near2 = [];
// behind a building from where you're looking: somebody can appear there without anybody noticing
const unseen = (x, z, r) => !!(G.occ && G.occ.on && G.occ.ball(x, 1, z, r, 1.3));

// ------------------------------------------------------------ lane helpers
export function laneLine(e, fwd, lane) {
  const m = G.map;
  const A = m.nodes[fwd ? e.a : e.b], B = m.nodes[fwd ? e.b : e.a];
  const dx = fwd ? e.dx : -e.dx, dz = fwd ? e.dz : -e.dz;
  const rx = -dz, rz = dx; // right of travel
  const off = e.lanes === 2 ? LANE_W * (lane + 0.5) + (e.med ? 2.2 : 0.4) : 3.0;
  return { sx: A.x + rx * off, sz: A.z + rz * off, ex: B.x + rx * off, ez: B.z + rz * off, dx, dz, len: e.len, from: A, to: B };
}
function nextEdge(e, fwd) {
  const m = G.map;
  const node = m.nodes[fwd ? e.b : e.a];
  // the busier roads more often, rather straight on, and never down a road where nobody has any business (cityzones.js)
  const dx = fwd ? e.dx : -e.dx, dz = fwd ? e.dz : -e.dz, O = []; let sum = 0;
  for (const id of node.edges) { const n = m.edges[id]; if (id === e.id || n.road.ferry || n.road.landing) continue; const z = zone(n).car; if (!(z > 0) && zone(e).car > 0) continue; const f = n.a === node.id ? 1 : -1, w = Math.sqrt(z + 0.02) * ((n.dx * dx + n.dz * dz) * f > 0.9 ? 2 : 1); sum += w; O.push([n, w]); }
  if (!O.length) return { e, fwd: !fwd }; // dead end: U-turn
  let r = Math.random() * sum, ne = O[0][0]; for (const [n, w] of O) if ((r -= w) <= 0) { ne = n; break; }
  return { e: ne, fwd: ne.a === node.id };
}

// ------------------------------------------------------------ driver brain (traffic + parked)
export class DriverBrain {
  constructor(char, v, edge, fwd, t) {
    this.char = char; this.v = v; this.edge = edge; this.fwd = fwd; this.t = t || 0;
    this.lane = edge.lanes === 2 ? (chance(0.5) ? 0 : 1) : 0;
    this.next = null; this.stuck = 0; this.panic = 0; this.honk = 0;
    this.cruise = Math.min(v.def.max * 0.55, edge.w >= 18 ? 17 : 13) * rand(0.85, 1.1);
  }
  update(dt) {
    const v = this.v, c = this.char;
    if (v.destroyed || v.driver !== c) return;
    if (v.kind === 'bike' && v.fallen > 0) return;
    const m = G.map, L = laneLine(this.edge, this.fwd, this.lane);
    const px = v.x - L.sx, pz = v.z - L.sz;
    const t = px * L.dx + pz * L.dz, sp = v.speed;
    if (!this.next) { this.next = nextEdge(this.edge, this.fwd); this.next.lane = this.next.e.lanes === 2 ? this.lane % 2 : 0; }
    const nx = this.next, N = laneLine(nx.e, nx.fwd, nx.lane);
    const go = () => { this.edge = nx.e; this.fwd = nx.fwd; this.lane = nx.lane; this.next = null; this.arc = null; this.cruise = Math.min(v.def.max * 0.55, this.edge.w >= 18 ? 17 : 13) * (this.rush || rand(0.85, 1.1)); if (this.trail) { this.trail.push({ e: this.edge, fwd: this.fwd, lane: this.lane }); if (this.trail.length > 40) this.trail.shift(); } };
    if (!this.arc && t >= L.len - 0.5) { go(); return; }
    const far = G.nearestPlayerD2(v.x, v.z) > (G.quality.small ? 9000 : 22500); // (95 m on the lightest levels, 150 m elsewhere)
    const turn = L.dx * N.dx + L.dz * N.dz; // 1 straight, 0 corner, -1 u-turn
    let target = this.cruise * (this.panic > 0 ? 1.5 : 1);
    if (far) {
      // AI level of detail: glide along the lane, no physics
      this.arc = null; this.shift = 0;
      if (turn < 0.7 && L.len - t < 28) target = Math.min(target, 6.5 + (L.len - t) * 0.15);
      const nt = t + Math.max(target, 4) * dt;
      v.x = L.sx + L.dx * nt; v.z = L.sz + L.dz * nt;
      v.yaw = Math.atan2(L.dx, L.dz); v.vx = L.dx * target; v.vz = L.dz * target; v.speed = target;
      v.ctrl.throttle = 0; v.ctrl.steer = 0;
      if (nt >= L.len - 0.5) go();
      v.static = true; // skip physics this frame
      return;
    }
    v.static = false;
    const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw), P = G.player;
    this.honk -= dt; this.panic -= dt;
    // backing away from something (a person with a gun, a wall)
    if (this.back > 0) {
      this.back -= dt; v.ctrl.handbrake = false; v.ctrl.steer = this.backS || 0;
      const behind = G.vehicles.near(v.x - fx * 6, v.z - fz * 6, 4, tmp).some((o) => o !== v);
      v.ctrl.throttle = behind || sp < -6 ? 0 : -1; if (behind) this.back = 0;
      return;
    }
    // ---- where to go: down the lane, or round the corner on a curve from this lane into the next one
    let tx, tz;
    if (this.arc) {
      const A = this.arc, look = 4 + Math.abs(sp) * 0.35; let bx, bz;
      for (;;) { const u = Math.min(1, A.u), k = 1 - u; bx = k * k * A.p[0] + 2 * k * u * A.p[2] + u * u * A.p[4]; bz = k * k * A.p[1] + 2 * k * u * A.p[3] + u * u * A.p[5]; if (A.u >= 1 || Math.hypot(bx - v.x, bz - v.z) > look) break; A.u += 0.05; }
      tx = bx; tz = bz; target = Math.min(target, A.v * (this.panic > 0 ? 1.3 : 1)); A.t += dt;
      if (A.u >= 1 || A.t > 9) { go(); return; }
    } else {
      const cr = L.dx * N.dz - L.dz * N.dx;
      if (turn < 0.8) { // where the two lanes cross, and how early to start turning
        let a = L.len, cxp, czp, R = cr > 0 ? 7 : 11, tv = cr > 0 ? 6 : 7.5;
        if (Math.abs(cr) > 0.25) { a = ((N.sx - L.sx) * N.dz - (N.sz - L.sz) * N.dx) / cr; cxp = L.sx + L.dx * a; czp = L.sz + L.dz * a; }
        else { cxp = (L.ex + N.sx) / 2 + L.dx * 9; czp = (L.ez + N.sz) / 2 + L.dz * 9; R = 5; tv = 3.6; }
        if (t > a - R) { const o = Math.abs(cr) > 0.25 ? [cxp + N.dx * R, czp + N.dz * R] : [N.sx + N.dx * 7, N.sz + N.dz * 7]; this.arc = { u: 0, t: 0, v: tv, p: [v.x, v.z, cxp, czp, o[0], o[1]] }; }
        target = Math.min(target, Math.sqrt(tv * tv + 2 * 2.6 * Math.max(0, a - R - t)));
      }
      const look = 5 + Math.abs(sp) * 0.55;
      if (t + look < L.len) { tx = L.sx + L.dx * (t + look); tz = L.sz + L.dz * (t + look); }
      else { const r = t + look - L.len; tx = N.sx + N.dx * r; tz = N.sz + N.dz * r; }
    }
    // ---- what's in the way: the nearest thing in the path, how far and how fast it's going
    const scan = 6 + Math.max(sp, 0) * 1.5 + v.def.len / 2, shift = this.shift || 0;
    let gap = Infinity, lead = 0, block = null;
    if (this.blind > 0) { this.blind -= dt; target = Math.max(target, 12); } // (eyes on the phone: streetlife.js)
    else for (const o of G.vehicles.near(v.x + fx * scan * 0.5, v.z + fz * scan * 0.5, scan * 0.6 + 4, tmp)) {
      if (o === v || o.kind === 'heli' && !(o.def.fly && o.y - v.y < 3)) continue; // (a helicopter parked in the road: stop for it)
      const ox = o.x - v.x, oz = o.z - v.z, f = ox * fx + oz * fz, s = ox * -fz + oz * fx, side = Math.abs(Math.sin(o.yaw - v.yaw)), w = o.def.wid / 2 * (1 - side) + o.def.len / 2 * side;
      if (f <= 0 || f > scan + o.def.len / 2 || Math.abs(s - shift * 0.8) > v.def.wid / 2 + w + 0.35) continue;
      const g = f - (o.def.len / 2 * (1 - side) + o.def.wid / 2 * side) - v.def.len / 2;
      if (g < gap) { gap = g; lead = o.vx * fx + o.vz * fz; block = o; }
    }
    for (const o of G.npc.charsNear(v.x + fx * 7, v.z + fz * 7, 11)) {
      if (o.vehicle || o.dead) continue;
      const ox = o.x - v.x, oz = o.z - v.z, f = ox * fx + oz * fz, s = ox * -fz + oz * fx, step = (o.vx * -fz + o.vz * fx) * 0.7; // (and where they'll be when we get there)
      if (f > 0 && f < 9 + Math.max(sp, 0) * 0.7 && (Math.abs(s - shift) < 1.6 || Math.abs(s + step - shift) < 1.3)) { const g = f - v.def.len / 2 - 0.6; if (g < gap) { gap = g; lead = 0; block = o; } }
    }
    const toEnd = L.len - t, node = L.to, stopAt = toEnd - (node.size || 8) - 5.5; // behind the crosswalk
    let wait = false;
    if (this.panic <= 0 && !this.arc) {
      const sig = G.lights && G.lights.state(node, this.edge.road.dir);
      if (sig) { // red lights: stop at the line
        if (sig !== 'green' && stopAt > -1 && stopAt < 6 + Math.max(sp, 0) * 1.6 && !(sig === 'yellow' && stopAt < sp * 0.6) && stopAt + 1 < gap) { gap = stopAt + 1; lead = 0; wait = true; }
      } else if (node.edges.length > 2 && stopAt > -1 && stopAt < 9 && (this.yieldT || 0) < 3) { // no lights: let whoever is already crossing go first
        for (const o of G.vehicles.near(node.x, node.z, (node.size || 8) + 2, tmp)) {
          if (o === v || o.static || Math.hypot(o.vx, o.vz) < 2) continue;
          if (Math.abs((o.vx * L.dx + o.vz * L.dz) / Math.hypot(o.vx, o.vz)) < 0.7) { if (stopAt + 1 < gap) { gap = stopAt + 1; lead = 0; wait = true; } this.yieldT = (this.yieldT || 0) + dt; break; }
        }
      }
      if (!wait && stopAt > 12) this.yieldT = 0;
      // turning left: give way to what's coming the other way
      // two lanes: go round a slow car if the other lane is free
      if (this.edge.lanes === 2 && gap < 16 && !wait && sp < this.cruise * 0.6 && toEnd > 35 && (this.laneT = (this.laneT || 0) + dt) > 1.2) {
        const other = 1 - this.lane, OL = laneLine(this.edge, this.fwd, other), ox0 = OL.sx + OL.dx * t, oz0 = OL.sz + OL.dz * t;
        if (!G.vehicles.near(ox0 + OL.dx * 4, oz0 + OL.dz * 4, 10, tmp).some((o) => o !== v && Math.abs((o.x - ox0) * -OL.dz + (o.z - oz0) * OL.dx) < 1.6)) { this.lane = other; this.laneT = 0; }
      }
    }
    // pull over for sirens coming up behind
    this.sirenT = (this.sirenT || rand(0, 0.5)) - dt;
    if (this.sirenT <= 0) {
      this.sirenT = 0.5; this.pull = 0;
      for (const o of G.vehicles.near(v.x, v.z, 45, tmp)) {
        if (!o.siren || o === v || o.kind === 'heli') continue;
        const rx = o.x - v.x, rz = o.z - v.z;
        if (rx * fx + rz * fz < -3 && Math.abs(rx * -fz + rz * fx) < 7 && o.vx * fx + o.vz * fz > 3) { this.pull = 3; break; }
      }
      // somebody with a gun, or a chase coming straight at us
      const pc = P.char, d = Math.hypot(pc.x - v.x, pc.z - v.z);
      if (d < 26 && P.state === 'alive' && !P.interior && !c.friendly) {
        const f = (pc.x - v.x) * fx + (pc.z - v.z) * fz, ahead = f > 0 && f < 16 && Math.abs((pc.x - v.x) * -fz + (pc.z - v.z) * fx) < 3.4, gun = !pc.vehicle && G.police.gunOut();
        if (gun && ahead && Math.abs(sp) < 7) { this.back = rand(1.3, 2); this.backS = chance(0.5) ? 0.5 : -0.5; this.panic = 7; if (chance(0.5)) { v.horn = 0.4; bus.emit('horn', v); } return; }
        if (gun && d < 14 && this.panic <= 0) this.panic = rand(3, 5);
        else if (G.police.stars > 1 && !G.police.flash && pc.vehicle && Math.abs(pc.vehicle.speed) > 14) this.pull = 3;
      }
    }
    if (this.pull > 0 && !this.arc) { this.pull -= dt; target = Math.min(target, 2.5); tx += -fz * 2.6; tz += fx * 2.6; }
    // something standing still in the lane (a parked car, a wreck, you): look for room on the left and drive round it
    const stuckBehind = block && !wait && lead < 0.5 && gap < 11;
    this.blockT = stuckBehind ? (this.blockT || 0) + dt : Math.max(0, (this.blockT || 0) - dt * 2);
    if (this.blockT > (this.panic > 0 ? 0.1 : 1.1) && !this.arc && !(this.shift < -0.5)) {
      const qx = v.x + fx * 11 + fz * 3.4, qz = v.z + fz * 11 - fx * 3.4;
      const clear = !G.vehicles.near(qx, qz, 11, tmp).some((o) => o !== v && o !== block && Math.abs((o.x - v.x) * -fz + (o.z - v.z) * fx + 3.4) < 2.4);
      if (clear) { this.go = 3.2; this.blockT = 0; } else this.blockT = 0.5;
    }
    if (this.go > 0) this.go -= dt;
    this.shift = smooth(shift, this.go > 0 ? -3.4 : 0, 2.4, dt);
    if (Math.abs(this.shift) > 0.05) { tx += -fz * this.shift; tz += fx * this.shift; target = Math.min(target, 7); }
    // ---- speed: settle into the pace of whatever is ahead with a proper gap, brake early instead of hard
    const v0 = Math.max(target, 0.1), s0 = 2.2, T = this.panic > 0 ? 0.35 : 1.05, u = Math.max(sp, 0);
    let acc = 3.2 * (1 - Math.pow(u / v0, u > v0 ? 2 : 4));
    if (gap < Infinity) { const want = s0 + Math.max(0, u * T + u * (u - lead) / 7.2); acc = Math.min(acc, 3.2 * (1 - Math.pow(u / v0, 4) - (want / Math.max(gap, 0.3)) ** 2)); }
    if (acc < 0 && u < 0.7) { v.ctrl.throttle = 0; v.ctrl.handbrake = gap < 4; }
    else { v.ctrl.throttle = clamp(acc > 0 ? acc / 3.2 + 0.08 : acc / 5.5, -1, 1); v.ctrl.handbrake = false; }
    if (u < 0.5 && !wait) {
      this.stuck += dt;
      if (this.stuck > 2.5 && this.honk <= 0 && block) { v.horn = 0.5; bus.emit('horn', v); this.honk = 4; }
      if (this.stuck > 6) { this.stuck = 2; this.back = 1.2; this.backS = 0.7; this.go = 3; } // wedged in: back up and go round
    } else this.stuck = Math.max(0, this.stuck - dt * 2);
    v.ctrl.steer = clamp(-angDiff(Math.atan2(tx - v.x, tz - v.z), v.yaw) * 2.3, -1, 1);
    // fell way off the lane (crash) -> re-acquire the nearest road
    const lat = Math.abs(px * -L.dz + pz * L.dx);
    if (lat > 14 && !this.arc) {
      const r = m.nearestRoad(v.x, v.z);
      if (r) { this.edge = r.edge; this.fwd = (Math.sin(v.yaw) * r.edge.dx + Math.cos(v.yaw) * r.edge.dz) > 0; this.next = null; }
    }
  }
}

// ------------------------------------------------------------ pedestrian brain
export class PedBrain {
  constructor(char, edge, fwd, t) {
    this.char = char; this.edge = edge; this.fwd = fwd; this.t = t;
    this.side = chance(0.5) ? 1 : -1;
    this.speed = rand(1.2, 1.6);
    this.flee = 0; this.fleeX = 0; this.fleeZ = 0;
    this.wait = 0; this.aside = 0; this.lane = rand(-0.2, 0.25) + (fwd === this.side > 0 ? 0.75 : 0); // (keep to one side: those who come towards you are on the other)
    this.lead = null; this.stand = 0; this.mate = null; this.path = null; this.hop = null; this.keep(); this.j = rand(-0.85, 0.85);
  }
  keep() { this.lane = rand(-0.2, 0.25) + (this.fwd === this.side > 0 ? 0.75 : 0); }
  // back on the sidewalk, from wherever they are now
  rejoin() { this.path = null; const c = this.char, r = G.map.nearestRoad(c.x, c.z); if (!r) return; this.edge = r.edge; this.fwd = Math.sin(c.yaw) * r.edge.dx + Math.cos(c.yaw) * r.edge.dz > 0; this.t = this.fwd ? r.t : r.edge.len - r.t; const e = r.edge, s = (c.x - G.map.nodes[e.a].x) * -e.dz + (c.z - G.map.nodes[e.a].z) * e.dx; this.side = (s > 0) === this.fwd ? 1 : -1; this.keep(); }
  // ---- a car that's about to drive over them: out of the way, sideways. s: which side of its path they are on, t: how
  // long until it's here. Nobody is instant: a moment to notice, longer with your back to it or your eyes on a phone
  danger(v, ux, uz, s, t, walkway) {
    const c = this.char; if (this.hop || c.rag || c.pose.state !== 'stand') return;
    if (!this.seen || G.t - this.seen.t > 1.2) { const back = Math.sin(c.yaw) * ux + Math.cos(c.yaw) * uz > 0.3; this.seen = { t: G.t, at: G.t + rand(0.1, 0.3) + (c.phoneOut ? 0.25 : 0) + (back ? 0.18 : 0) + (chance(0.1) ? 0.5 : 0) }; c.gaze = { x: v.x, z: v.z, t: G.t + 2 }; return; }
    this.seen.t = G.t; if (G.t < this.seen.at) return;
    let k = s >= 0 ? 1 : -1; const free = (k) => !G.city.collideCircle(c.x - uz * k * 1.9, c.z + ux * k * 1.9, 0.35, c.y, HIT); if (!free(k) && Math.abs(s) < 1 && free(-k)) k = -k; // (not into a wall, if the other side is as close)
    const dive = t < 0.62 && chance(0.75), need = v.def.wid / 2 + 1 - s * k; c.phoneOut = false; this.stand = 0; this.mate = null; this.lead = null; if (c.pose.activity) c.pose.activity = null;
    this.hop = { x: -uz * k, z: ux * k, t: 0, for: dive ? 0.56 : clamp(need / 4.6, 0.3, 0.8), dive, fx: v.x, fz: v.z, run: walkway ? rand(3, 5.5) : chance(0.35) ? rand(1.5, 3) : 0 };
    if (dive) { c.pose.activity = 'roll'; c.pose.actT = 0; }
    if (G.t > (PedBrain.shout || 0) && chance(0.4)) { PedBrain.shout = G.t + 2.5; if (chance(0.45)) bus.emit('pedScream', c); else G.ui.speech(c, pick(walkway ? ['This is a sidewalk!', 'Are you crazy?!', 'Get off the sidewalk!', 'Run!'] : ['Watch it!', 'Whoa! Slow down!', 'Hey! I\'m walking here!', 'Learn to drive!', 'Look out!'])); }
  }
  leap(c, dt) {
    const H = this.hop, v = H.dive ? 5.4 : 5; H.t += dt; c.pose.handsUp = false; this.wary = 0; c.physics(dt, H.x * v, H.z * v, H.dive ? 40 : 22);
    c.yaw += angDiff(Math.atan2(H.x, H.z), c.yaw) * Math.min(1, dt * (H.dive ? 26 : 15)); if (H.dive) c.pose.actT = Math.min(1, H.t / H.for); if (H.t < H.for) return;
    if (H.dive) c.pose.activity = null; this.hop = null; if (H.run > 0) this.scare(H.fx, H.fz, H.run); else { this.path = null; this.rejoin(); this.wait = rand(0.6, 1.6); c.gaze = { x: H.fx, z: H.fz, t: G.t + 2 }; }
  }
  // ---- at the kerb: may they go? Lights: while the cars have red, and only if there's time to get across. No lights:
  // look both ways
  clear(w) {
    const c = this.char, mx = (w.x + w.to[0]) / 2, mz = (w.z + w.to[1]) / 2, len = Math.hypot(w.to[0] - w.x, w.to[1] - w.z), left = G.lights ? G.lights.walk(w.node, w.over.road.dir) : null; if (left !== null && left < len / 2.5) return 0;
    const ax = w.over.dx, az = w.over.dz; let near2 = left === null ? 4.2 : 1.7; if (left === null && this.held2 > 9) near2 = 1.6; // (they have waited long enough)
    for (const v of G.vehicles.near(mx, mz, 34, tmp)) { if (v.kind === 'heli') continue; const f = (v.x - mx) * ax + (v.z - mz) * az, s = v.vx * ax + v.vz * az; if (Math.abs(s) < 2 || f * s > 0 && Math.abs(f) > 3) continue; if (Math.abs(f) - v.def.len / 2 - 1.5 < Math.abs(s) * near2 && !(left !== null && Math.abs(f) > 6 && Math.abs(s) < 7)) return 0; }
    return clamp(len / (left === null ? 9 : left - 0.5), Math.max(1.35, this.speed), 2.5);
  }
  // round a corner, over the crosswalks on the way (cityzones.js)
  turn(c, dt, far) {
    const P = this.path, w = P.W[0]; if (!w) { this.edge = P.e; this.fwd = P.fwd; this.side = P.side; this.t = P.t; this.path = null; this.keep(); return false; }
    const dx = w.x - c.x, dz = w.z - c.z, l = Math.hypot(dx, dz), run = this.speed > 4; let v = P.v || this.speed;
    if (l < (w.over ? 0.35 : 0.6) || far && l < v * dt + 0.5) {
      if (w.over && !run) { // waiting, and looking where the cars come from
        if ((this.askT = (this.askT || 0) - dt) <= 0) { this.askT = rand(0.15, 0.4); w.node = P.n; const go = this.clear(w); if (go) P.v = go; else { P.v = 0; if (chance(0.25)) { const k = chance(0.5) ? 14 : -14; c.gaze = { x: w.x + w.over.dx * k, z: w.z + w.over.dz * k, t: G.t + 1.4 }; } } }
        this.held2 = (this.held2 || 0) + dt; if (!P.v) { if (far) { c.vx = c.vz = 0; return true; } c.physics(dt, 0, 0, 14); c.yaw += angDiff(Math.atan2(w.to[0] - w.x, w.to[1] - w.z), c.yaw) * Math.min(1, dt * 6); return true; }
      }
      if (w.over) { this.held2 = 0; this.askT = 0; P.on = true; } else if (P.on) { P.on = false; P.v = 0; } P.W.shift(); return true;
    }
    if (far) { const k = Math.min(1, v * dt / l); c.x += dx * k; c.z += dz * k; c.y = Math.max(0, G.map.groundY(c.x, c.z)); c.yaw = Math.atan2(dx, dz); c.vx = dx / l * v; c.vz = dz / l * v; return true; }
    if (l > 30) { this.rejoin(); return true; } v = Math.min(v, Math.max(0.5, l * 4)); const a = P.on ? 0 : this.want || 0, x = dx / l, z = dz / l, q = Math.hypot(1, a * 0.7); c.physics(dt, (x - z * a * 0.7) / q * v, (z + x * a * 0.7) / q * v, 9);
    c.yaw += angDiff(Math.atan2(dx, dz), c.yaw) * Math.min(1, dt * 7); return true;
  }

  // walking next to somebody, or standing together for a talk
  along(c, dt) {
    const L = this.lead, b = L.brain;
    if (L.removed || L.dead || !b || b.flee > 0 || !(b instanceof PedBrain) || Math.hypot(L.x - c.x, L.z - c.z) > 30) { this.lead = null; this.rejoin(); return false; }
    const s = this.side, tx = L.x - Math.cos(L.yaw) * 0.78 * s + L.vx * 0.5, tz = L.z + Math.sin(L.yaw) * 0.78 * s + L.vz * 0.5, dx = tx - c.x, dz = tz - c.z, l = Math.hypot(dx, dz), v = Math.hypot(L.vx, L.vz);
    if (v < 0.25 && l < 0.5) { c.physics(dt, 0, 0); c.yaw += angDiff(Math.atan2(L.x - c.x, L.z - c.z), c.yaw) * Math.min(1, dt * 4); }
    else { const k = Math.min(v + 1.2, l * 2.2) / (l || 1); c.physics(dt, dx * k, dz * k, 7); if (Math.hypot(c.vx, c.vz) > 0.3) c.yaw += angDiff(Math.atan2(c.vx, c.vz), c.yaw) * Math.min(1, dt * 6); }
    // one talks, the other looks over
    if ((this.talkT = (this.talkT || rand(0, 4)) - dt) <= 0) { this.talkT = rand(2.5, 6); const a = chance(0.5) ? c : L, o = a === c ? L : c; if (!a.phoneOut && !a.pose.handsUp) { a.pose.activity = 'talk'; a.pose.actT = 0; a.pose.style = (Math.random() * 4) | 0; } if (o.pose.activity === 'talk') o.pose.activity = null; c.gaze = { x: L.x, z: L.z, t: G.t + 2 }; L.gaze = { x: c.x, z: c.z, t: G.t + 2 }; }
    return true;
  }
  // not run into whoever is in front
  room(c) {
    const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw); let a = 0;
    for (const o of G.npc.hash.query(c.x + fx, c.z + fz, 1.6, near)) { if (o === c || o === this.lead || o.brain && o.brain.lead === c || o.vehicle) continue; const dx = o.x - c.x, dz = o.z - c.z, f = dx * fx + dz * fz, s = dx * -fz + dz * fx; if (f > 0.1 && f < 2.2 && Math.abs(s) < 0.62) a = s > 0 ? -0.62 : 0.62; }
    this.want = a;
  }
  // somebody walking around with a gun, or running from the cops: keep an eye on them and get out of the way. Point it
  // at them and they put their hands up, then run
  watch(c) {
    const P = G.player, pc = P.char, d = Math.hypot(pc.x - c.x, pc.z - c.z);
    if (d > 24 || P.state !== 'alive' || P.interior || c.friendly || c.mission || (G.cutscene && G.cutscene.active)) return;
    const gun = G.police.gunOut(), chased = G.police.stars > 0 && !G.police.flash;
    if (gun && P.aiming && d < 13 && (pc.x - c.x) * P.aimDir.x + (pc.z - c.z) * P.aimDir.z < -d * 0.94) { this.wary = 1.1; this.held = (this.held || 0) + 0.35; if (this.held > 1.8) { this.held = 0; this.scare(pc.x, pc.z, 7); } return; }
    this.held = 0; if (d > 3.2 || c.vehicle) this.room(c); else this.want = 0;
    if ((gun && d < 13) || (chased && d < 15)) { if (!(this.wary > 0)) { this.nerve = Math.random(); if (d < 7 && chance(0.25)) G.ui.speech(c, pick(gun ? ['Whoa, is that a gun?', 'I don\'t want any trouble', 'Okay... okay...', 'Somebody call the police!'] : ['Is that one with the cops after them?', 'Get away from me!', 'Oh no, no, no', 'Officer! Over here!'])); } this.wary = rand(1.6, 2.8); }
  }
  shy(c, dt) {
    const pc = G.player.char; this.wary -= dt;
    let dx = c.x - pc.x, dz = c.z - pc.z; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
    if (this.held > 0) { c.pose.handsUp = true; c.physics(dt, 0, 0); c.yaw += angDiff(Math.atan2(-dx, -dz), c.yaw) * Math.min(1, dt * 7); return; }
    c.pose.handsUp = false;
    if (this.nerve < 0.35 && d > 5) { c.physics(dt, dx * 0.9, dz * 0.9); c.yaw += angDiff(Math.atan2(-dx, -dz), c.yaw) * Math.min(1, dt * 5); } // backs off, eyes on you
    else { c.physics(dt, dx * 3.2, dz * 3.2); c.yaw += angDiff(Math.atan2(dx, dz), c.yaw) * Math.min(1, dt * 6); } // hurries away
    if (this.wary <= 0) { const r = G.map.nearestRoad(c.x, c.z); if (r) { this.edge = r.edge; this.fwd = Math.sin(c.yaw) * r.edge.dx + Math.cos(c.yaw) * r.edge.dz > 0; this.t = this.fwd ? r.t : r.edge.len - r.t; } }
  }
  scare(x, z, t = 6) { const c = this.char; if (this.stand > 0 || this.lead || c.phoneOut) { c.phoneOut = false; this.stand = 0; this.lead = null; } if (c.pose.activity) c.pose.activity = null; this.flee = t; this.fleeX = x; this.fleeZ = z; if (chance(0.3)) bus.emit('pedScream', this.char); }
  update(dt) {
    const c = this.char;
    if (c.dead) return;
    const far = G.nearestPlayerD2(c.x, c.z) > (G.quality.small ? 2000 : 5600); // (45 m on the lightest levels, 75 m elsewhere)
    if (this.hop) { this.leap(c, dt); return; }
    if (!far && this.flee <= 0) { if ((this.eyeT = (this.eyeT || rand(0, 0.4)) - dt) <= 0) { this.eyeT = 0.35; this.watch(c); } if (this.wary > 0) { this.shy(c, dt); return; } }
    if (this.flee > 0) {
      c.pose.handsUp = false; this.wary = 0;
      this.flee -= dt;
      let dx = c.x - this.fleeX, dz = c.z - this.fleeZ;
      const l = Math.hypot(dx, dz) || 1;
      dx /= l; dz /= l; if (this.beach && c.x > 1100 && dx > 0) { dx = -0.15; dz = dz < 0 ? -1 : 1; } // (not into the water)
      c.yaw += angDiff(Math.atan2(dx, dz), c.yaw) * Math.min(1, dt * 8);
      c.physics(dt, dx * 5.8, dz * 5.8);
      if (this.flee <= 0) this.rejoin();
      return;
    }
    if (this.lead && this.along(c, dt)) return;
    if (this.stand > 0) { // stopped for a while: on the phone, or talking with somebody
      c.physics(dt, 0, 0); const o = this.mate; if (o && (o.removed || o.dead)) this.mate = null; else if (o) c.yaw += angDiff(Math.atan2(o.x - c.x, o.z - c.z), c.yaw) * Math.min(1, dt * 3);
      if ((this.stand -= dt) <= 0) { c.phoneOut = false; c.pose.activity = null; this.mate = null; this.rejoin(); } return;
    }
    if (this.wet !== undefined || U.uRain.value > 0.2) this.hurry(c);
    if (this.path && !(this.wait > 0)) { if (this.turn(c, dt, far)) return; }
    const e = this.edge;
    const m = G.map;
    const A = m.nodes[this.fwd ? e.a : e.b];
    const dx = this.fwd ? e.dx : -e.dx, dz = this.fwd ? e.dz : -e.dz;
    this.aside = smooth(this.aside, this.want || 0, 3, dt); const off = (e.w / 2 + 1.5 + clamp(this.lane + this.aside, -0.6, 1.15)) * this.side;
    const rx = -dz, rz = dx;
    if (this.wait > 0) { this.wait -= dt; c.physics(dt, 0, 0); if (this.wait <= 0 && this.look) { this.look = false; c.phoneOut = false; } return; }
    if (!(this.lag > 4)) this.t += this.speed * dt;
    const end = m.nodes[this.fwd ? e.b : e.a]; if (this.t > e.len - Math.min(junction(end).at, e.len * 0.45) - 1.2) {
      const own = armOf(-dx, -dz), R = route(end, cornerOf(-dx + rx * this.side, -dz + rz * this.side), own, this.j, this.lane); this.lag = 0;
      if (R) { R.n = end; R.v = 0; this.path = R; } else { this.fwd = !this.fwd; this.side = -this.side; this.t = e.len - this.t + 1; this.keep(); } // (nowhere to go: back the same way)
      if (chance(0.08)) { this.wait = rand(2, 6); if (!c.phoneOut && !c.pose.activity && chance(0.5)) this.look = c.phoneOut = true; }
      return;
    }
    const tx = A.x + dx * (this.t + 1.2) + rx * off, tz = A.z + dz * (this.t + 1.2) + rz * off;
    if (far) { c.x = tx; c.z = tz; c.y = Math.max(0, m.groundY(tx, tz, c.keepY ? c.y : undefined)); c.yaw = Math.atan2(dx, dz); c.vx = dx * this.speed; c.vz = dz * this.speed; return; }
    let wx = tx - c.x, wz = tz - c.z;
    const l = this.lag = Math.hypot(wx, wz);
    if (l > 0.01) { wx /= l; wz /= l; }
    const s = l > 3 ? this.speed * 1.5 : this.speed;
    c.physics(dt, wx * s, wz * s, 9);
    if (l > 0.05) c.yaw += angDiff(Math.atan2(wx, wz), c.yaw) * Math.min(1, dt * 6);
    if (l > 25) { c.x = tx; c.z = tz; } // got shoved far away: snap back
  }
  // rain: nobody strolls
  hurry(c) { const r = U.uRain.value, k = r > 0.2 ? 1.25 + 0.45 * Math.min(1, r) : 1; if (this.wet === k) return; this.speed = Math.min(4.2, this.speed / (this.wet || 1) * k); this.wet = k === 1 ? undefined : k; }
}
const HIT = { x: 0, z: 0, nx: 0, nz: 0 };

// ------------------------------------------------------------ people on the beach
// Along the water and up by the grass they walk and run, in between they lie on their towels, sit, or look at the sea.
// Rain or the evening: they pack up and go back to the street
const SUMMER = ['cit03', 'cit07', 'cit09', 'cit10', 'cit11', 'cit12', 'cit14'], SPORTY = ['cit03', 'cit10', 'cit12']; // (nobody lies in the sand in a suit)
export class BeachBrain extends PedBrain {
  constructor(char, mode) {
    const r = G.map.nearestRoad(1000, char.z); super(char, r.edge, true, r.t); this.beach = true; this.mode = mode; this.dir = chance(0.5) ? 1 : -1; this.low = mode === 'run' || chance(0.6); this.line = this.low ? rand(1107, 1115) : rand(1031.5, 1040);
    if (mode === 'run') this.speed = rand(2.7, 3.3); if (mode === 'lie' || mode === 'sit') { char.pose.activity = mode === 'lie' ? 'sleep' : 'sand'; char.pose.sandK = 1; }
  }
  rejoin() { this.stand = 0; this.path = null; if (this.char.x < 1018) { const b = this.char.brain = new PedBrain(this.char, this.edge, true, 0); b.rejoin(); } else if (!this.home) this.mode = 'walk'; }
  // up from the sand first, then everything else
  up(c, dt) { const P = c.pose; if (P.activity === 'sleep') { P.activity = 'sand'; P.sandK = 1; } if (P.activity !== 'sand') return false; P.sandK -= dt / 0.5; c.physics(dt, 0, 0, 20); if (P.sandK <= 0) { P.activity = null; P.sandK = 1; } return true; }
  scare(x, z, t = 6) { const P = this.char.pose, a = P.activity; super.scare(x, z, t); if (a === 'sleep' || a === 'sand') P.activity = a; this.mode = 'walk'; }
  danger(v, ux, uz, s, t, w) { const P = this.char.pose; if (P.activity === 'sleep' || P.activity === 'sand') { if (t < 1.6 && !(this.flee > 0)) { this.scare(this.char.x - (-uz * (s >= 0 ? 1 : -1)), this.char.z - ux * (s >= 0 ? 1 : -1), 3); } return; } super.danger(v, ux, uz, s, t, w); }
  update(dt) {
    const c = this.char; if (c.dead) return; const low = c.pose.activity === 'sleep' || c.pose.activity === 'sand';
    if (low && (this.flee > 0 || this.wary > 0 || this.mode === 'walk')) { if (this.up(c, dt)) return; }
    if ((this.skyT = (this.skyT || rand(1, 5)) - dt) <= 0) { this.skyT = 3; if (clock('sand') * wetSand() < 0.2 && !this.home && chance(0.5)) { this.home = true; this.mode = 'walk'; this.stand = 0; if (!low) c.pose.activity = null; c.phoneOut = false; } }
    if (this.hop || this.flee > 0 || this.wary > 0 || this.lead || this.stand > 0) { super.update(dt); return; }
    const far = G.nearestPlayerD2(c.x, c.z) > (G.quality.small ? 2000 : 5600); if (!far && (this.eyeT = (this.eyeT || rand(0, 0.4)) - dt) <= 0) { this.eyeT = 0.35; if (!low) this.watch(c); else this.want = 0; }
    if (this.mode === 'lie' || this.mode === 'sit') { if (!far) c.physics(dt, 0, 0, 20); return; }
    if (this.mode === 'look') { c.physics(dt, 0, 0, 12); c.yaw += angDiff(Math.PI / 2, c.yaw) * Math.min(1, dt * 3); if (chance(dt / 25)) this.mode = 'walk'; return; }
    // walking: along their line; home: across the grass to the street
    if (this.home) { if (c.x < 1009) { const b = c.brain = new PedBrain(c, this.edge, true, 0); b.rejoin(); return; } } else { if (c.z > BEACH.z1 - 8) this.dir = -1; else if (c.z < BEACH.z0 + 8) this.dir = 1; if (chance(dt / 60) && this.mode !== 'run') this.mode = 'look'; }
    let dx = this.home ? 1004 - c.x : clamp((this.line - c.x) * 0.35, -1, 1), dz = this.home ? 0 : this.dir; const l = Math.hypot(dx, dz) || 1, v = this.home ? Math.max(1.7, this.speed) : this.speed; dx /= l; dz /= l; const a = (this.want || 0) * 0.6, x = dx - dz * a, z = dz + dx * a;
    if (far) { c.x += dx * v * dt; c.z += dz * v * dt; c.y = Math.max(0, G.map.groundY(c.x, c.z)); c.vx = dx * v; c.vz = dz * v; c.yaw = Math.atan2(dx, dz); return; }
    c.physics(dt, x * v, z * v, 9); c.yaw += angDiff(Math.atan2(x, z), c.yaw) * Math.min(1, dt * 6);
    if (Math.hypot(c.vx, c.vz) < 0.3) { if ((this.stuck2 = (this.stuck2 || 0) + dt) > 1.2) { this.stuck2 = 0; this.line = rand(1031.5, 1040); this.dir = -this.dir; } } else this.stuck2 = 0;
  }
}

// ------------------------------------------------------------ manager
export class NPCs {
  constructor() {
    this.chars = [];     // every NPC character
    this.hash = new SpatialHash(10);
    this.spawnT = 0; this.bodies = []; this.cars = []; // (people and cars that left the street, waiting to be somebody else)
    this.out = [];
    bus.on('gunshot', (shooter, x, z, wid, quiet) => G.nit && G.nit.practice(x, z) || this.panicAround(x, z, wid === 'fist' || quiet ? 8 : 45, shooter));
    bus.on('explosion', (x, y, z, r) => this.panicAround(x, z, r * 5, null));
    bus.on('hitChar', (c, dmg, from, kind, dx, dz) => this.onHit(c, dmg, from, kind, dx, dz));
    bus.on('carjack', (v, drv) => this.onCarjack(v, drv));
  }
  add(c) { this.chars.push(c); return c; }
  // drop all ambient NPCs (an Ultra host takes over the world)
  clearWorld() {
    for (const v of [...G.vehicles.list]) if ((v.traffic || v.parked || v.patrol || v.police) && !v.owned && v !== G.player.vehicle) { if (v.driver && !v.driver.isPlayer) this.remove(v.driver); G.vehicles.remove(v); }
    for (const c of [...this.chars]) if (c.isPed || c.isCop) this.remove(c);
    if (G.police) { G.police.units = []; G.police.patrols = []; }
  }
  remove(c) {
    const i = this.chars.indexOf(c);
    if (i >= 0) this.chars.splice(i, 1);
    c.removed = true;
  }
  // out of sight and never anybody in particular: keep the body for the next one. Not right away, something may still
  // be looking at it
  rest(c) { this.remove(c); if (!c.hz && !c.rag && !c.brawl && !c.dead && !c.mission && !c.isCop && this.bodies.length < 120) { c.freeT = G.t + 12; this.bodies.push(c); } }
  garage(v) { G.vehicles.remove(v); if (!v.touched && !v.destroyed && !v.corpse && !v.police && !(v.dents && v.dents.length) && (v.traffic || v.parked) && this.cars.length < 80) { v.freeT = G.t + 12; this.cars.push(v); } }
  body(model, x, z, yaw) { const B = this.bodies; if (!B.length || B[0].freeT > G.t) return new Character(model, x, z, yaw); this.used = (this.used || 0) + 1; return B.shift().again(model, x, z, yaw); }
  auto(type, x, z, yaw) { const C = this.cars; return G.vehicles.spawn(type, x, z, yaw, undefined, C.length && C[0].freeT < G.t ? C.shift() : null); }
  // nobody's gone for good: people off the street come round after a few seconds and get out of there
  wake(c) {
    c.dead = false; c.health = 60; c.deadT = 0; G.hurt.clear(c); c.pose.getRate = 0.36; G.hurt.of(c).sore = 9; c.pose.state = 'stand'; c.pose.fall = 0; c.pose.slump = 0; c.isPed = true; c.wakes = false;
    if (!c.brain || !c.brain.scare) c.brain = new PedBrain(c, G.map.nearestRoad(c.x, c.z).edge, true, 0);
    if (c.brain.scare) c.brain.scare(G.player.x, G.player.z, 12);
  }
  charsNear(x, z, r) { return this.hash.query(x, z, r, this.out); }

  panicAround(x, z, r, shooter) {
    for (const c of this.chars) {
      if (c.dead || c === shooter) continue;
      if (dist2(c.x, c.z, x, z) < r * r) {
        if (c.brain && c.brain.scare) c.brain.scare(x, z);
        if (c.brain instanceof DriverBrain && chance(0.7)) c.brain.panic = 8;
      }
    }
  }

  onHit(c, dmg, from, kind, dx, dz) {
    const zone = c.zone; c.zone = null; // (which part of them: said by whoever hit them, just before)
    if (dx || dz) c.lastDir = [dx, dz];
    c.lastKind = kind;
    if (c.isPlayer) { if (G.cover.saves(from, kind)) return; if (kind === 'fist' && !G.fists.hurtMe(from, dx, dz)) return; G.player.hurt(dmg, from); if (kind === 'explosion' && !c.vehicle && dmg > 15 && !G.save.data.settings.god) c.knock(dx * 8, dz * 8, 1.2); return; }
    if (c.remote) return; // remote players handle their own damage
    if (c.invulnerable) return;
    const wasAlive = !c.dead;
    if (wasAlive) { dmg = G.hurt.before(c, dmg, from, kind, zone || 'body'); if (dmg < 0) return; } // (dodged it)
    c.damage(dmg, from);
    if (kind === 'explosion' && !c.dead && !c.vehicle) c.knock(dx * 8, dz * 8, 1.4);
    if (c.brain && c.brain.onHurt && !(c.hush && c.dead)) c.brain.onHurt(from); // (out cold before they could say a word: nobody raises the alarm)
    if (wasAlive) G.hurt.after(c, dmg, from, kind, zone || 'body', dx, dz);
    if (c.brain && c.brain.scare && !c.dead) c.brain.scare(from ? from.x : c.x - dx, from ? from.z : c.z - dz, 10);
    if (wasAlive && c.dead) {
      if (c.vehicle) {
        const v = c.vehicle;
        // shot through the window: the driver slumps at the wheel and the car runs away; passengers slump in place
        if (v.kind === 'car' && !v.destroyed && !v.removed && v.driver === c) G.vehicles.slump(v, c);
        else if (v.kind === 'car' && !v.destroyed && !v.removed && c.seatIdx !== undefined) { c.pose.slump = 1; c.brain = null; }
        else { if (v.driver === c) { v.driver = null; v.ctrl.throttle = 0; v.ctrl.handbrake = true; } c.vehicle = null; c.hidden = false; c.pose.state = 'dead'; }
      }
      bus.emit('npcKilled', c, from);
      if (!c.isCop && !c.noCash && !c.isPed && !c.vehicle && !c.wakes && chance(0.8)) G.places && G.places.dropCash(c.x, c.z, Math.floor(rand(5, 60)));
    }
  }

  onCarjack(v, drv) {
    drv.hidden = false;
    const [x, z] = v.doorPos(1);
    if (v.kind !== 'car' || Math.hypot(drv.x - x, drv.z - z) > 1.4) { drv.x = x; drv.z = z; } // (dragged out: already beside the car)
    drv.y = v.y; drv.vehicle = null; drv.pose.rootPitch = drv.pose.rootRoll = 0;
    drv.pose.state = 'stand';
    drv.knock(Math.cos(v.yaw) * 3, -Math.sin(v.yaw) * 3, 1.3);
    if (!drv.isCop) drv.brain = new PedBrain(drv, v.brainEdge || G.map.nearestRoad(x, z).edge, true, 0);
    if (drv.brain && drv.brain.scare) drv.brain.scare(G.player.x, G.player.z, 10);
    v.brain = null;
  }

  // ------------------------------------------------------------ spawning
  // the streets around here with something going on (cityzones.js), the busier ones more often: streetlife.js picks from these
  roads(px, pz, r, kind = 'ped') {
    const k = 'near' + kind, N = this[k]; if (N && N.r === r && G.t - N.t < 2 && Math.hypot(N.x - px, N.z - pz) < 25) return N.l;
    const l = []; for (const a of around(px, pz, r, kind).l) if (!a.e.beach && (kind === 'car' ? carsNow(a.e) : pedsNow(a.e)) > 0.12) for (let n = Math.ceil((a.hi - a.lo) / 70); n > 0; n--) l.push(a.e);
    this[k] = { l, r, t: G.t, x: px, z: pz }; return l;
  }
  // (fresh: you only just got here, so it may also happen in plain sight, a bit away. Otherwise only far off, behind you
  // or behind a building. The first tries are for places you're looking towards: that's where a full street counts)
  spawnTraffic(px, pz, cam, fresh) {
    const m = G.map, isle = m.nearAurelia(px, pz, 30), N = around(px, pz, this.reach || 220, 'car'); if (!N.l.length) return null; // Isla Aurelia: golf carts, and only those
    for (let tries = 0; tries < 24; tries++) {
      const { e, lo, hi } = choose(N);
      if (G.races && G.races.blocks(e)) continue; // the race course is closed
      const fwd = chance(0.5), u = rand(lo, hi), t = fwd ? u : e.len - u;
      if (t < 8 || t > e.len - 8) continue;
      const L = laneLine(e, fwd, 0);
      const x = L.sx + L.dx * t, z = L.sz + L.dz * t;
      const d = Math.hypot(x - px, z - pz);
      if (d < (fresh ? 45 : isle ? 70 : 110) || d > (fresh ? 170 : this.reach || 220)) continue;
      // avoid popping in right in front of the camera
      const vx = x - cam.x, vz = z - cam.z, k = (vx * cam.fx + vz * cam.fz) / (Math.hypot(vx, vz) || 1);
      if (tries < 14 && k < 0.3 || !fresh && d < 170 && k > 0.45 && !unseen(x, z, 3)) continue;
      if (G.vehicles.near(x, z, 9, tmp).length) continue;
      const fu = x < -1200; // Fuera Streets: low and slow
      const type = isle ? 'golfcart' : fu && chance(0.5) ? 'lowrider' : randomTrafficType();
      const v = this.auto(type, x, z, Math.atan2(L.dx, L.dz));
      const look = isle ? islanderLook() : fu ? fueraLook() : randomPedLook();
      const c = this.body(look.model, x, z, v.yaw);
      Object.assign(c, { paint: look.paint, paint2: look.paint2, skin: look.skin, hat: look.hat, fits: look.fits || null });
      c.vehicle = v; v.driver = c;
      c.brain = new DriverBrain(c, v, e, fwd, t);
      v.brain = c.brain; v.traffic = true;
      v.vx = L.dx * 8; v.vz = L.dz * 8;
      this.add(c);
      return v;
    }
    return null;
  }

  spawnParked(px, pz) {
    const m = G.map, N = around(px, pz, 170, 'park'); if (!N.l.length) return null;
    for (let tries = 0; tries < 10; tries++) {
      const { e, lo, hi } = choose(N), t = rand(lo, hi);
      if (t < 14 || t > e.len - 14) continue;
      const side = chance(0.5) ? 1 : -1;
      const A = m.nodes[e.a];
      const off = (e.w / 2 - 1.3) * side;
      const x = A.x + e.dx * t - e.dz * off, z = A.z + e.dz * t + e.dx * off;
      const d = Math.hypot(x - px, z - pz);
      if (d < 70 || d > 170 || !(m.onLandRect(x, z) || m.keysTown(x, z))) continue;
      if (G.vehicles.near(x, z, 8, tmp).length) continue;
      const type = chance(0.18) ? pick(['dirt', 'scooter', 'naked', 'sport', 'chopper', 'bmx']) : randomTrafficType();
      const yaw = Math.atan2(e.dx * side, e.dz * side);
      const v = this.auto(type, x, z, yaw);
      v.parked = true; v.ctrl.handbrake = true;
      return v;
    }
    return null;
  }

  spawnPed(px, pz, cam, fresh) {
    const m = G.map, isle = m.nearAurelia(px, pz, 20), N = around(px, pz, this.crowd || 95, 'ped'); if (!N.l.length) return null;
    for (let tries = 0; tries < 24; tries++) {
      const { e, lo, hi } = choose(N); if (e.beach) { const c = this.spawnBeach(px, pz, rand(lo, hi), cam, fresh, tries); if (c) return c; continue; }
      const fwd = chance(0.5), u = rand(lo, hi), t = fwd ? u : e.len - u;
      if (t < 3 || t > e.len - 3) continue;
      const side = chance(0.5) ? 1 : -1;
      const A = m.nodes[fwd ? e.a : e.b];
      const dx = fwd ? e.dx : -e.dx, dz = fwd ? e.dz : -e.dz;
      const off = (e.w / 2 + 1.6) * side;
      const x = A.x + dx * t - dz * off, z = A.z + dz * t + dx * off;
      const d = Math.hypot(x - px, z - pz);
      if (d < (fresh ? 14 : 28) || d > (this.crowd || 95) * (fresh ? 0.8 : 1) || !(m.onLandRect(x, z) || m.keysTown(x, z) || (isle && m.onLand(x, z)))) continue;
      const vx = x - cam.x, vz = z - cam.z, k = (vx * cam.fx + vz * cam.fz) / (Math.hypot(vx, vz) || 1);
      if (tries < 15 && k < 0.4 || !fresh && d < (this.crowd || 95) * 0.66 && k > 0.5 && !unseen(x, z, 1.1)) continue;
      const look = isle ? islanderLook() : x < -1200 && z < 2000 ? fueraLook() : randomPedLook();
      const one = (look, x, z) => {
        const c = this.body(look.model, x, z, Math.atan2(dx, dz)); Object.assign(c, { paint: look.paint, paint2: look.paint2, skin: look.skin, hat: look.hat, fits: look.fits || null }); if (look.gang) c.gang = 'fuera';
        c.y = Math.max(0, m.groundY(x, z)); c.brain = new PedBrain(c, e, fwd, t); c.brain.side = side; c.brain.lane = rand(-0.2, 0.25) + (fwd === side > 0 ? 0.75 : 0); c.isPed = true; this.add(c); return c;
      }, c = one(look, x, z), b = c.brain, r = Math.random();
      if (chance(0.1)) c.bag = chance(0.5) ? 'shopbag' : 'bag'; if (r >= 0.37 && r < 0.49 && U.uRain.value > 0.3) return c; // (nobody strolls along with a phone in the rain)
      // not everybody is just on their way: two together, somebody on the phone, a talk on the corner, a runner
      const other = () => { for (let k = 0; k < 4; k++) { const l = isle ? islanderLook() : x < -1200 && z < 2000 ? fueraLook() : randomPedLook(); if (l.model !== look.model) return l; } return look; };
      if (r < 0.2) { const o = one(other(), x - dz * 0.8 * side, z + dx * 0.8 * side); o.brain.lead = c; o.brain.side = side; b.speed = rand(1.1, 1.35); b.lane = Math.min(b.lane, 0.1); }
      else if (r < 0.3) { const o = one(other(), x + dx * 1.15 - dz * 0.7 * side, z + dz * 1.15 + dx * 0.7 * side), s = rand(20, 70); c.x = x - dz * 0.7 * side; c.z = z + dx * 0.7 * side; for (const [p, q, a] of [[c, o, 'talk'], [o, c, 'listen']]) { p.brain.stand = s; p.brain.mate = q; p.pose.activity = a; p.pose.style = (Math.random() * 4) | 0; p.yaw = Math.atan2(q.x - p.x, q.z - p.z); } }
      else if (r < 0.37) { b.stand = rand(10, 45); c.phoneOut = true; c.x = x - dz * 0.8 * side; c.z = z + dx * 0.8 * side; c.yaw = Math.atan2(dz * side, -dx * side); }
      else if (r < 0.49) { c.phoneOut = true; b.speed = rand(0.95, 1.2); }
      else if (r < 0.54) b.speed = rand(2.7, 3.2);
      return c;
    }
    return null;
  }
  // somebody on the sand: on a towel, sitting, looking at the sea, or walking and running along the water
  spawnBeach(px, pz, z, cam, fresh, tries) {
    const r = Math.random(), T = G.city.towels; let x, mode = r < 0.28 ? 'lie' : r < 0.46 ? 'sit' : r < 0.58 ? 'look' : r < 0.72 ? 'run' : 'walk';
    if (mode === 'lie') { const q = T && pick(T.filter((q) => Math.abs(q[1] - pz) < (this.crowd || 95))); if (!q) return null; x = q[0]; z = q[1]; } else x = mode === 'sit' ? rand(1060, 1106) : mode === 'look' ? rand(1100, 1114) : chance(0.62) ? rand(1107, 1115) : rand(1031.5, 1040);
    const d = Math.hypot(x - px, z - pz), R = this.crowd || 95, vx = x - cam.x, vz = z - cam.z, k = (vx * cam.fx + vz * cam.fz) / (Math.hypot(vx, vz) || 1); if (d < (fresh ? 14 : 28) || d > R) return null;
    if (tries < 15 && k < 0.4 || !fresh && d < R * 0.66 && k > 0.5 && !unseen(x, z, 1.1)) return null;
    for (const o of this.hash.query(x, z, 2.6, near)) if (Math.hypot(o.x - x, o.z - z) < 2.4) return null; if (mode !== 'lie' && G.city.collideCircle(x, z, 0.5, 0.3, HIT)) return null;
    const one = (x, z, yaw, mode, not) => { const l = randomPedLook(), F = (mode === 'run' ? SPORTY : SUMMER).filter((k) => k !== not); if (/^cit/.test(l.model)) l.model = pick(F); const c = this.body(l.model, x, z, yaw); Object.assign(c, { paint: l.paint, paint2: l.paint2, skin: l.skin, hat: l.hat, fits: l.fits || null }); c.y = Math.max(0, G.map.groundY(x, z)); c.brain = new BeachBrain(c, mode); c.isPed = true; this.add(c); return c; };
    if (mode === 'lie') { const up = chance(0.7) ? 1 : -1; return one(x, z + 0.86 * up, up > 0 ? 0 : Math.PI, 'lie'); } // (feet where they stand, the head lies behind them)
    const c = one(x, z, mode === 'sit' || mode === 'look' ? Math.PI / 2 + rand(-0.4, 0.4) : 0, mode), b = c.brain; if (mode === 'walk' || mode === 'run') { c.yaw = b.dir > 0 ? 0 : Math.PI; b.line = x; }
    if (mode === 'sit' && chance(0.5)) one(x + rand(-0.15, 0.15), z + 1.15, c.yaw + rand(-0.2, 0.1), 'sit', c.model); // two of them
    else if (mode === 'walk' && chance(0.35)) { const o = one(x - 0.8, z, c.yaw, 'walk', c.model); o.brain.lead = c; o.brain.side = b.side; b.speed = rand(1, 1.25); }
    else if (mode === 'look' && chance(0.4)) c.phoneOut = true;
    return c;
  }

  // who is in the way of this car within the next two seconds? They get to jump (PedBrain.danger). Only for cars that
  // won't brake for them: yours, other players', sirens, somebody fleeing or looking at their phone
  warn(v, sp) {
    const D = v.driver, B = D && D.brain; if (D && !D.isPlayer && !D.remote && !v.siren && !(B && (B.blind > 0 || B.panic > 0 || B.rush))) return;
    const ux = v.vx / sp, uz = v.vz / sp, L = v.def.len / 2, look = Math.min(70, sp * 2.1 + 3), bend = clamp((v.yawRate || 0) / sp, -0.09, 0.09), half = v.def.wid / 2 + 0.55 + Math.min(0.5, sp * 0.02);
    if (G.t > (v.walkT || 0)) { v.walkT = G.t + 0.2; const r = G.map.nearestRoad(v.x, v.z); v.walkway = !!r && r.d > r.edge.w / 2 - 0.4; } // (on the sidewalk, or across the sand)
    for (const c of this.hash.query(v.x + ux * look * 0.5, v.z + uz * look * 0.5, look * 0.5 + 3, near2)) {
      const b = c.brain; if (!b || !b.danger || b.hop || c.dead || c.vehicle || c.keep || c.stage || c.isPlayer || Math.abs(c.y - v.y) > 2) continue;
      const dx = c.x - v.x, dz = c.z - v.z, f = dx * ux + dz * uz; if (f < L * 0.5 || f > look + L) continue; const s = dx * -uz + dz * ux + 0.5 * bend * f * f, t = (f - L) / sp; if (Math.abs(s) > (v.walkway ? half + 0.9 : half) + Math.min(1, t) * 0.3 || t > (v.walkway ? 2.1 : 1.7)) continue;
      b.danger(v, ux, uz, Math.abs(s) < 0.05 ? (c.id || 0) % 2 - 0.5 : s, Math.max(0, t), v.walkway);
    }
  }

  // ------------------------------------------------------------ per frame
  update(dt) {
    const p = G.player.char;
    const px = p.x, pz = p.z;
    const q = G.quality;
    // brains
    for (let i = 0; i < this.chars.length; i++) {
      const c = this.chars[i];
      if (c.brain && !G.hurt.holds(c, dt)) c.brain.update(dt); // (down, staggering, in a fist fight: hurt.js)
      if (!c.remote && c.pose) { // crouching behind something looks like it (squad.js, op.js: low = right down)
        const S = c.pose, up = c.dead || c.vehicle || S.state !== 'stand', a = !up && (c.low || c.sneaking) ? 1 : 0, b = !up && c.low && !S.aim ? 0.6 : 0, k = 1 - Math.exp(-dt * 11); if (a || S.sneak > 0) S.sneak = up ? 0 : S.sneak > 0.004 || a ? (S.sneak || 0) + (a - (S.sneak || 0)) * k : 0; if (b || S.cov > 0) S.cov = up ? 0 : S.cov > 0.004 || b ? (S.cov || 0) + (b - (S.cov || 0)) * k : 0;
      }
      if (c.vehicle) {
        const v = c.vehicle;
        if (v.driver === c || v.corpse === c) v.placeDriver(c);
        else if (c.seatIdx !== undefined) placePassenger(c, v, c.seatIdx); // NPC passengers (security van guards)
      }
      else if (c.dead) { c.deadT += dt; c.physics(dt, 0, 0, 3); if (c.deadT > 8 && (c.isPed || c.wakes) && !c.isCop) this.wake(c); }
      c.animate(dt);
    }
    // spatial hash for chars (used by traffic + vehicle hits)
    this.hash.clear();
    for (const c of this.chars) if (!c.vehicle) this.hash.insert(c, c.x, c.z);
    if (!p.vehicle) this.hash.insert(p, p.x, p.z);
    // vehicles running people over
    for (const v of G.vehicles.list) {
      const sp = Math.hypot(v.vx, v.vz);
      if (sp < 2.5 || v.kind === 'heli' || v.static) continue;
      if (sp > 4.5 && v.kind !== 'boat' && !(v.y > 6 && v.def.fly)) this.warn(v, sp);
      const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
      const near = this.charsNear(v.x, v.z, v.def.len / 2 + 1.5);
      for (const c of near) {
        // anyone sitting in a car (yours or theirs: a buddy riding along, a passenger placed in a seat) isn't in the road.
        // (riders used to count as pedestrians inside your own car: it "hit" them every frame and pinned you at ~20 km/h)
        if (c.vehicle || c.deck || c.onDeck || c.rideIn || c === v.driver || (c.pose.carSeat && G.frame - c.pose.carSeat <= 2) || c.pose.state === 'ragdoll' && sp < 8) continue;
        if (c.stage && !(v.driver && v.driver.isPlayer)) continue; // (busy with something in the street: the traffic goes round them, streetlife.js)
        if (Math.abs(c.y - v.y) > 1.8 || c.isPlayer && G.moves.clearT > G.t) continue; // (just jumped out of it)
        const dx = c.x - v.x, dz = c.z - v.z;
        const lf = dx * fx + dz * fz, ll = dx * -fz + dz * fx;
        if (Math.abs(lf) < v.def.len / 2 + 0.3 && Math.abs(ll) < v.def.wid / 2 + 0.3) {
          if (c.isPlayer && v.driver && v.driver.isCop && G.police.stars < 4) { // cops don't run you over under 4 stars
            const push = Math.sign(ll || 1) * (v.def.wid / 2 + 0.4 - Math.abs(ll));
            c.x += -fz * push; c.z += fx * push; v.vx *= 0.5; v.vz *= 0.5;
            continue;
          }
          if (sp > 6 && c.isPlayer) { G.player.runOver(v, sp); v.vx *= 0.9; v.vz *= 0.9; continue; } // never fatal for you
          if (sp > 6) {
            let dmg = (sp - 5) * 7;
            if (c.racer) dmg = Math.min(dmg, Math.max(0, c.health - 25)); // race riders wear leathers: a spill (or the pack behind) doesn't kill them
            if (c.racer && c.pose.state === 'ragdoll' && !dmg) continue;
            bus.emit('hitChar', c, dmg, v.driver || null, 'car', v.vx / sp, v.vz / sp);
            if (!c.dead || true) c.knock(v.vx * 0.7 + rand(-2, 2), v.vz * 0.7 + rand(-2, 2), 1.8);
            bus.emit('runOver', c, v);
            v.vx *= 0.9; v.vz *= 0.9;
          } else {
            // shove aside
            const push = Math.sign(ll || 1) * (v.def.wid / 2 + 0.4 - Math.abs(ll));
            c.x += -fz * push; c.z += fx * push;
          }
        }
      }
    }
    // spawn / despawn (a few times per second only)
    this.spawnT -= dt;
    if (this.spawnT <= 0 && !(G.net && G.net.ultraClient)) {
      this.spawnT = 0.25;
      // an Ultra host keeps a world alive around every player
      const dr = G.bases && G.bases.drone, more = G.net && G.net.isAuthority ? G.net.remotes.size : 0;
      let ax = dr ? dr.x : px, az = dr ? dr.z : pz;
      if (more && Math.random() < 0.6) { const rs = [...G.net.remotes.values()].filter((r) => !r.char.hidden); if (rs.length) { const r = rs[(Math.random() * rs.length) | 0]; ax = r.char.x; az = r.char.z; } }
      const cam = { x: G.camera.position.x, z: G.camera.position.z, fx: 0, fz: 0 };
      const d = G.camera.getWorldDirection(this._dir || (this._dir = new (G.THREE.Vector3)()));
      cam.fx = d.x; cam.fz = d.z;
      let traffic = 0, peds = 0, parked = 0;
      for (const v of G.vehicles.list) { if (v.traffic && v.driver && v.driver.brain instanceof DriverBrain) traffic++; if (v.parked && !v.driver) parked++; }
      for (const c of this.chars) if (c.isPed && !c.dead) peds++;
      const busy = G.player.interior && !dr ? 0 : 1, mul = 1 + more * 0.6;
      const isle = G.map.nearAurelia(ax, az, 30); // (quiet: a handful of carts, a few people out for a stroll)
      // how busy it is right here and now: the zone, the hour and the weather (cityzones.js). The quality level says how
      // many that is when it's as full as it gets
      const big = !q.small && !q.lite; this.crowd = big ? 120 : q.small ? 74 : 100; this.reach = big ? 250 : 220;
      const T = (isle ? Math.min(9, q.traffic) * clock('home') * wetCars() : q.traffic * around(ax, az, this.reach, 'car').full) * busy * mul, K = Math.ceil(q.parked === undefined ? q.traffic * 0.45 : q.parked) * around(ax, az, 170, 'park').full * busy * mul, W = (isle ? Math.min(12, q.peds) * clock('phome') * wetPeople() : q.peds * around(ax, az, this.crowd, 'ped').full) * busy * mul;
      // (far too empty, say you just got here: several at once)
      if (peds < W * 0.35 && W - peds > 4) this.freshT = G.t + 1.5; const fresh = G.t < (this.freshT || 0);
      for (let n = traffic < T * 0.6 ? 3 : traffic < T ? 1 : 0; n-- > 0;) this.spawnTraffic(ax, az, cam, fresh);
      if (!isle) for (let n = parked < K * 0.5 ? 2 : parked < K ? 1 : 0; n-- > 0;) this.spawnParked(ax, az);
      for (let n = fresh ? 12 : peds < W * 0.85 ? 3 : peds < W ? 1 : 0; n-- > 0 && peds < W; peds++) this.spawnPed(ax, az, cam, fresh);
      // despawn. What's behind you goes earlier, so most of it is where you look
      const gone = (x, z, all, back) => { const dd = G.nearestPlayerD2(x, z); if (dd > all * all) return true; if (more || dr || dd < back * back) return false; const vx = x - cam.x, vz = z - cam.z, k = (vx * cam.fx + vz * cam.fz) / (Math.hypot(vx, vz) || 1); return k < -0.25 || k < 0.35 && dd > back * back * 1.8; };
      // (more than there should be by now, it got late or it started to rain: they go as soon as you don't see it)
      let offCars = more || dr ? 0 : traffic > T * 1.15 + 1.5 ? 1 : 0, offPeds = more || dr ? 0 : peds > W * 1.15 + 1.5 ? 2 : 0;
      const away = (x, z, min, r) => { const vx = x - cam.x, vz = z - cam.z, l = Math.hypot(vx, vz) || 1, k = (vx * cam.fx + vz * cam.fz) / l; return l > min && (k < 0.3 || unseen(x, z, r)); };
      for (let i = G.vehicles.list.length - 1; i >= 0; i--) {
        const v = G.vehicles.list[i];
        if (v.keep || v.owned || v.mission || v === p.vehicle || (v.driver && v.driver.isPlayer)) continue;
        const dd = G.nearestPlayerD2(v.x, v.z), easy = v.traffic && !v.touched;
        const over = offCars > 0 && easy && v.driver && v.driver.brain instanceof DriverBrain && !v.driver.brain.trail && away(v.x, v.z, 45, 3); if (over) offCars--;
        if (over || (easy ? gone(v.x, v.z, this.reach + 35, 175) : dd > 250 * 250) || (v.destroyed && v.fireT > 25 && dd > 60 * 60) || (v.sinking && v.sinkT > 6)) {
          if (v.driver && !v.driver.isPlayer) { if (easy) this.rest(v.driver); else this.remove(v.driver); }
          this.garage(v);
        }
      }
      for (let i = this.chars.length - 1; i >= 0; i--) {
        const c = this.chars[i];
        if (c.keep) continue;
        const dd = G.nearestPlayerD2(c.x, c.z);
        if (c.vehicle) continue;
        if (c.isPed && !c.dead) { if (gone(c.x, c.z, this.crowd + 28, 56)) this.rest(c); else if (offPeds > 0 && !c.gang && !c.bagged && away(c.x, c.z, 18, 1.1)) { offPeds--; this.rest(c); } continue; }
        if (c.dead && (dd > 120 * 120 || c.deadT > 25)) this.remove(c);
        else if (!c.isPed && !c.isCop && !c.mission && !c.cashier && dd > 160 * 160) this.remove(c);
      }
    }
  }
}

// ------------------------------------------------------------ traffic lights
// Signals at real intersections. 30 s cycle: north-south green, yellow, all-red, east-west green, yellow, all-red. Long
// enough to walk across the widest street while the other one has green.
export class TrafficLights {
  constructor() {
    this.nodes = G.map.nodes.filter((n) => n.signal);
    this.heads = null;
  }
  state(node, dir) {
    if (!node || !node.signal) return null;
    const t = (G.t + node.sigOff * 1.36) % 30;
    const ns = t < 12 ? 'green' : t < 14 ? 'yellow' : 'red';
    const ew = t >= 15 && t < 27 ? 'green' : t >= 27 && t < 29 ? 'yellow' : 'red';
    return dir === 'NS' ? ns : ew;
  }
  // crossing a road that runs this way: how many seconds until its cars get green again. 0: they have green or yellow
  // now. null: no lights here
  walk(node, dir) { if (!node || !node.signal) return null; const t = (G.t + node.sigOff * 1.36) % 30; return dir === 'NS' ? (t >= 14 ? 30 - t : 0) : t < 15 ? 15 - t : t >= 29 ? 45 - t : 0; }
  // lamp heads near the camera: instanced boxes, recoloured every frame
  render(scene) {
    if (!this.heads) {
      const g = new THREE.BoxGeometry(0.36, 0.36, 0.2);
      const col = new Uint8Array(24 * 4).fill(255); // plain flag for the PBR shader
      g.setAttribute('col', new THREE.BufferAttribute(new Uint8Array(g.attributes.position.count * 4).map((_, i) => (i % 4 === 3 ? 64 : 255)), 4, true));
      this.heads = new THREE.InstancedMesh(g, MATL(), 900);
      this.heads.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.heads.setColorAt(0, new THREE.Color());
      this.heads.frustumCulled = false;
      scene.add(this.heads);
      void col;
    }
    const cam = G.camera.position, m = this._m || (this._m = new THREE.Matrix4()), c = this._c || (this._c = new THREE.Color());
    if (this.at && Math.abs(G.t - this.at.t) < 0.15 && dist2(cam.x, cam.z, this.at.x, this.at.z) < 64) return; this.at = { t: G.t, x: cam.x, z: cam.z }; // (they don't move: ten times a second is plenty)
    let k = 0; const far = G.quality.lite ? 110 : 170;
    const COL = { green: [0.1, 1.4, 0.3], yellow: [1.6, 1.0, 0.05], red: [1.7, 0.08, 0.05] }, OFF = [0.06, 0.06, 0.06], WALK = [1.2, 1.3, 1.35], WAIT = [1.5, 0.45, 0.04];
    for (const n of this.nodes) {
      if (dist2(n.x, n.z, cam.x, cam.z) > far * far || k > 866) continue;
      // a pole on every corner, with a head for each road
      for (const [sx, sz] of n.corners) {
        for (const dir of ['NS', 'EW']) {
          const st = this.state(n, dir);
          { // for people: white to walk, orange to wait, blinking when it's about to end. It faces whoever comes from the other side
            const l = this.walk(n, dir), go = l > 4.5, x = n.x + sx * (n.wNS / 2 + 1.2), z = n.z + sz * (n.wEW / 2 + 1.2), W = go ? WALK : l > 0 && l % 0.8 < 0.4 ? OFF : WAIT, o = 0.19;
            m.makeScale(dir === 'NS' ? 0.3 : 0.72, 0.9, dir === 'NS' ? 0.72 : 0.5).setPosition(x - (dir === 'NS' ? sx * o : 0), 2.86, z - (dir === 'EW' ? sz * o : 0)); this.heads.setMatrixAt(k, m); c.setRGB(W[0], W[1], W[2]); this.heads.setColorAt(k, c); k++;
          }
          const facing = dir === 'NS' ? (sz > 0 ? Math.PI : 0) : (sx > 0 ? -Math.PI / 2 : Math.PI / 2);
          const hx = n.x + sx * (n.wNS / 2 + 1.2), hz = n.z + sz * (n.wEW / 2 + 1.2);
          const ox = Math.sin(facing) * 0.25, oz = Math.cos(facing) * 0.25;
          for (let i = 0; i < 3; i++) {
            const on = (i === 0 && st === 'red') || (i === 1 && st === 'yellow') || (i === 2 && st === 'green');
            m.makeRotationY(facing).setPosition(hx + ox + (dir === 'NS' ? 0.3 * sx : 0), 5.9 - i * 0.4, hz + oz + (dir === 'EW' ? 0.3 * sz : 0));
            this.heads.setMatrixAt(k, m);
            const cc = on ? COL[st] : OFF;
            c.setRGB(cc[0], cc[1], cc[2]);
            this.heads.setColorAt(k, c);
            k++;
          }
        }
      }
    }
    this.heads.count = k;
    this.heads.instanceMatrix.needsUpdate = true;
    if (this.heads.instanceColor) this.heads.instanceColor.needsUpdate = true;
  }
}
