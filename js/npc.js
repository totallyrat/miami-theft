// Pedestrians, traffic and the generic NPC loop (brains). Far-away NPCs use cheap kinematic updates.
import * as THREE from './three.js';
import { G, clamp, rand, pick, chance, angDiff, angWrap, smooth, bus, SpatialHash, dist2 } from './game.js';
import { MAT, U } from './render.js';
const MATL = () => MAT.inst;
import { Character, randomPedLook, fueraLook } from './characters.js';
import { islanderLook } from './islanders.js';
import { randomTrafficType, VEH } from './vehicles.js';
import { placePassenger } from './crew.js';

const LANE_W = 3.3;
const tmp = [], near = [];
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
  const opts = node.edges.filter((id) => id !== e.id && !m.edges[id].road.ferry && !m.edges[id].road.landing); // (nobody drives onto the ferry by accident)
  if (!opts.length) return { e, fwd: !fwd }; // dead end: U-turn
  // avoid driving onto bridges to nowhere; mild preference to go straight
  const dx = fwd ? e.dx : -e.dx, dz = fwd ? e.dz : -e.dz;
  let pickId = pick(opts);
  for (let i = 0; i < 2; i++) {
    const cand = m.edges[pickId];
    const cf = cand.a === node.id;
    const cdx = cf ? cand.dx : -cand.dx, cdz = cf ? cand.dz : -cand.dz;
    if (cdx * dx + cdz * dz > 0.9 || chance(0.5)) break;
    pickId = pick(opts);
  }
  const ne = m.edges[pickId];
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
    this.lead = null; this.stand = 0; this.mate = null;
  }
  // back on the sidewalk, from wherever they are now
  rejoin() { const c = this.char, r = G.map.nearestRoad(c.x, c.z); if (!r) return; this.edge = r.edge; this.fwd = Math.sin(c.yaw) * r.edge.dx + Math.cos(c.yaw) * r.edge.dz > 0; this.t = this.fwd ? r.t : r.edge.len - r.t; const e = r.edge, s = (c.x - G.map.nodes[e.a].x) * -e.dz + (c.z - G.map.nodes[e.a].z) * e.dx; this.side = (s > 0) === this.fwd ? 1 : -1; }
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
    if (!far && this.flee <= 0) { if ((this.eyeT = (this.eyeT || rand(0, 0.4)) - dt) <= 0) { this.eyeT = 0.35; this.watch(c); } if (this.wary > 0) { this.shy(c, dt); return; } }
    if (this.flee > 0) {
      c.pose.handsUp = false; this.wary = 0;
      this.flee -= dt;
      let dx = c.x - this.fleeX, dz = c.z - this.fleeZ;
      const l = Math.hypot(dx, dz) || 1;
      dx /= l; dz /= l;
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
    const e = this.edge;
    const m = G.map;
    const A = m.nodes[this.fwd ? e.a : e.b];
    const dx = this.fwd ? e.dx : -e.dx, dz = this.fwd ? e.dz : -e.dz;
    this.aside = smooth(this.aside, this.want || 0, 3, dt); const off = (e.w / 2 + 1.5 + clamp(this.lane + this.aside, -0.6, 1.15)) * this.side;
    const rx = -dz, rz = dx;
    if (this.wait > 0) { this.wait -= dt; c.physics(dt, 0, 0); if (this.wait <= 0 && this.look) { this.look = false; c.phoneOut = false; } return; }
    this.t += this.speed * dt;
    if (this.t > e.len - 0.5) {
      const n = nextEdge(e, this.fwd);
      this.edge = n.e; this.fwd = n.fwd; this.t = 0.5;
      if (chance(0.1)) { this.wait = rand(2, 6); if (!c.phoneOut && !c.pose.activity && chance(0.5)) this.look = c.phoneOut = true; }
      return;
    }
    const tx = A.x + dx * (this.t + 1.2) + rx * off, tz = A.z + dz * (this.t + 1.2) + rz * off;
    if (far) { c.x = tx; c.z = tz; c.y = Math.max(0, m.groundY(tx, tz, c.keepY ? c.y : undefined)); c.yaw = Math.atan2(dx, dz); c.vx = dx * this.speed; c.vz = dz * this.speed; return; }
    let wx = tx - c.x, wz = tz - c.z;
    const l = Math.hypot(wx, wz);
    if (l > 0.01) { wx /= l; wz /= l; }
    const s = l > 3 ? this.speed * 1.5 : this.speed;
    c.physics(dt, wx * s, wz * s, 6);
    if (l > 0.05) c.yaw += angDiff(Math.atan2(wx, wz), c.yaw) * Math.min(1, dt * 6);
    if (l > 25) { c.x = tx; c.z = tz; } // got shoved far away: snap back
  }
}

// ------------------------------------------------------------ manager
export class NPCs {
  constructor() {
    this.chars = [];     // every NPC character
    this.hash = new SpatialHash(10);
    this.spawnT = 0; this.bodies = []; this.cars = []; // (people and cars that left the street, waiting to be somebody else)
    this.out = [];
    bus.on('gunshot', (shooter, x, z, wid) => G.nit && G.nit.practice(x, z) || this.panicAround(x, z, wid === 'fist' ? 8 : 45, shooter));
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
    if (c.brain && c.brain.onHurt) c.brain.onHurt(from);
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
  // the roads around here (longer ones more often). Somebody new picks from these: out of all the roads in the city
  // nearly every pick would be too far away, and the streets never filled up
  roads(px, pz, r) {
    const k = r > 150 ? 'nearR' : 'nearP', N = this[k]; if (N && N.r === r && G.t - N.t < 2 && Math.hypot(N.x - px, N.z - pz) < 25) return N.l;
    const m = G.map, E = m.nearAurelia(px, pz, 30) ? m.aurEdges : m.edges, l = [], R = r + 20;
    for (const e of E) { const A = m.nodes[e.a], u = clamp((px - A.x) * e.dx + (pz - A.z) * e.dz, 0, e.len), dx = A.x + e.dx * u - px, dz = A.z + e.dz * u - pz; if (dx * dx + dz * dz < R * R) for (let n = Math.ceil(Math.min(e.len, r) / 70); n > 0; n--) l.push(e); }
    this[k] = { l, r, t: G.t, x: px, z: pz }; return l;
  }
  // (fresh: you only just got here, so it may also happen in plain sight, a bit away. Otherwise only far off, behind you
  // or behind a building. The first tries are for places you're looking towards: that's where a full street counts)
  spawnTraffic(px, pz, cam, fresh) {
    const m = G.map, isle = m.nearAurelia(px, pz, 30), E = this.roads(px, pz, this.reach || 220); if (!E.length) return null; // Isla Aurelia: golf carts, and only those
    for (let tries = 0; tries < 24; tries++) {
      const e = E[(Math.random() * E.length) | 0]; if (e.road.aur && !isle) continue;
      if (G.races && G.races.blocks(e)) continue; // the race course is closed
      const t = rand(8, e.len - 8);
      if (t < 8) continue;
      const fwd = chance(0.5);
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
    const m = G.map, E = this.roads(px, pz, this.reach || 220); if (!E.length) return null;
    for (let tries = 0; tries < 10; tries++) {
      const e = E[(Math.random() * E.length) | 0]; if (e.road.aur) continue;
      const t = rand(14, e.len - 14);
      if (t < 14) continue;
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
    const m = G.map, isle = m.nearAurelia(px, pz, 20), E = this.roads(px, pz, this.crowd || 95); if (!E.length) return null;
    for (let tries = 0; tries < 24; tries++) {
      const e = E[(Math.random() * E.length) | 0];
      const fwd = chance(0.5);
      const t = rand(3, e.len - 3);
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
      if (chance(0.1)) c.bag = chance(0.5) ? 'shopbag' : 'bag';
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
      // the city has its hours: full in the daytime and the evening, quieter late at night, and rain sends people inside
      const h = G.R.hour, wet = U.uRain.value, day = h < 5 || h > 23.7 ? 0.5 : h < 7 ? 0.75 : 1, big = !q.small && !q.lite; this.crowd = big ? 120 : q.small ? 74 : 100; this.reach = big ? 250 : 220;
      const T = (isle ? Math.min(9, q.traffic) : q.traffic * day) * busy * mul, K = Math.ceil(q.parked === undefined ? q.traffic * 0.45 : q.parked) * busy * mul, W = (isle ? Math.min(12, q.peds) : q.peds * day * (1 - 0.35 * Math.min(1, wet))) * busy * mul;
      // (far too empty, say you just got here: several at once)
      if (peds < W * 0.35) this.freshT = G.t + 1.5; const fresh = G.t < (this.freshT || 0);
      for (let n = traffic < T * 0.6 ? 3 : traffic < T ? 1 : 0; n-- > 0;) this.spawnTraffic(ax, az, cam, fresh);
      if (!isle) for (let n = parked < K * 0.5 ? 2 : parked < K ? 1 : 0; n-- > 0;) this.spawnParked(ax, az);
      for (let n = fresh ? 12 : peds < W * 0.85 ? 3 : peds < W ? 1 : 0; n-- > 0 && peds < W; peds++) this.spawnPed(ax, az, cam, fresh);
      // despawn. What's behind you goes earlier, so most of it is where you look
      const gone = (x, z, all, back) => { const dd = G.nearestPlayerD2(x, z); if (dd > all * all) return true; if (more || dr || dd < back * back) return false; const vx = x - cam.x, vz = z - cam.z, k = (vx * cam.fx + vz * cam.fz) / (Math.hypot(vx, vz) || 1); return k < -0.25 || k < 0.35 && dd > back * back * 1.8; };
      for (let i = G.vehicles.list.length - 1; i >= 0; i--) {
        const v = G.vehicles.list[i];
        if (v.keep || v.owned || v.mission || v === p.vehicle || (v.driver && v.driver.isPlayer)) continue;
        const dd = G.nearestPlayerD2(v.x, v.z), easy = v.traffic && !v.touched;
        if ((easy ? gone(v.x, v.z, this.reach + 35, 175) : dd > 250 * 250) || (v.destroyed && v.fireT > 25 && dd > 60 * 60) || (v.sinking && v.sinkT > 6)) {
          if (v.driver && !v.driver.isPlayer) { if (easy) this.rest(v.driver); else this.remove(v.driver); }
          this.garage(v);
        }
      }
      for (let i = this.chars.length - 1; i >= 0; i--) {
        const c = this.chars[i];
        if (c.keep) continue;
        const dd = G.nearestPlayerD2(c.x, c.z);
        if (c.vehicle) continue;
        if (c.isPed && !c.dead) { if (gone(c.x, c.z, this.crowd + 28, 56)) this.rest(c); continue; }
        if (c.dead && (dd > 120 * 120 || c.deadT > 25)) this.remove(c);
        else if (!c.isPed && !c.isCop && !c.mission && !c.cashier && dd > 160 * 160) this.remove(c);
      }
    }
  }
}

// ------------------------------------------------------------ traffic lights (Ultra)
// Signals at real intersections. 22 s cycle: north-south green, yellow, all-red, east-west green, yellow, all-red.
export class TrafficLights {
  constructor() {
    this.nodes = G.map.nodes.filter((n) => n.signal);
    this.heads = null;
  }
  state(node, dir) {
    if (!node || !node.signal) return null;
    const t = (G.t + node.sigOff) % 22;
    const ns = t < 8 ? 'green' : t < 10 ? 'yellow' : 'red';
    const ew = t >= 11 && t < 19 ? 'green' : t >= 19 && t < 21 ? 'yellow' : 'red';
    return dir === 'NS' ? ns : ew;
  }
  // lamp heads near the camera: instanced boxes, recoloured every frame
  render(scene) {
    if (!this.heads) {
      const g = new THREE.BoxGeometry(0.36, 0.36, 0.2);
      const col = new Uint8Array(24 * 4).fill(255); // plain flag for the PBR shader
      g.setAttribute('col', new THREE.BufferAttribute(new Uint8Array(g.attributes.position.count * 4).map((_, i) => (i % 4 === 3 ? 64 : 255)), 4, true));
      this.heads = new THREE.InstancedMesh(g, MATL(), 600);
      this.heads.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.heads.setColorAt(0, new THREE.Color());
      this.heads.frustumCulled = false;
      scene.add(this.heads);
      void col;
    }
    const cam = G.camera.position, m = this._m || (this._m = new THREE.Matrix4()), c = this._c || (this._c = new THREE.Color());
    let k = 0;
    const COL = { green: [0.1, 1.4, 0.3], yellow: [1.6, 1.0, 0.05], red: [1.7, 0.08, 0.05] }, OFF = [0.06, 0.06, 0.06];
    for (const n of this.nodes) {
      if (dist2(n.x, n.z, cam.x, cam.z) > 170 * 170 || k > 575) continue;
      // a pole on every corner, with a head for each road
      for (const [sx, sz] of n.corners) {
        for (const dir of ['NS', 'EW']) {
          const st = this.state(n, dir);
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
