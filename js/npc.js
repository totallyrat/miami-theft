// Pedestrians, traffic and the generic NPC loop (brains). Far-away NPCs use cheap kinematic updates.
import * as THREE from './three.js';
import { G, clamp, rand, pick, chance, angDiff, angWrap, smooth, bus, SpatialHash, dist2 } from './game.js';
import { MAT } from './render.js';
const MATL = () => MAT.inst;
import { Character, randomPedLook, fueraLook } from './characters.js';
import { randomTrafficType, VEH } from './vehicles.js';
import { placePassenger } from './crew.js';

const LANE_W = 3.3;
const tmp = [];

// ------------------------------------------------------------ lane helpers
export function laneLine(e, fwd, lane) {
  const m = G.map;
  const A = m.nodes[fwd ? e.a : e.b], B = m.nodes[fwd ? e.b : e.a];
  const dx = fwd ? e.dx : -e.dx, dz = fwd ? e.dz : -e.dz;
  const rx = -dz, rz = dx; // right of travel
  const off = e.lanes === 2 ? LANE_W * (lane + 0.5) + 0.4 : 3.0;
  return { sx: A.x + rx * off, sz: A.z + rz * off, ex: B.x + rx * off, ez: B.z + rz * off, dx, dz, len: e.len, from: A, to: B };
}
function nextEdge(e, fwd) {
  const m = G.map;
  const node = m.nodes[fwd ? e.b : e.a];
  const opts = node.edges.filter((id) => id !== e.id);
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
    const L = laneLine(this.edge, this.fwd, this.lane);
    const px = v.x - L.sx, pz = v.z - L.sz;
    let t = px * L.dx + pz * L.dz;
    const sp = v.speed;
    if (!this.next) this.next = nextEdge(this.edge, this.fwd);
    const N = laneLine(this.next.e, this.next.fwd, this.next.e.lanes === 2 ? this.lane % 2 : 0);
    if (t >= L.len - 0.5) { // advance to the next edge
      this.edge = this.next.e; this.fwd = this.next.fwd; this.next = null;
      if (this.edge.lanes !== 2) this.lane = 0;
      this.cruise = Math.min(v.def.max * 0.55, this.edge.w >= 18 ? 17 : 13) * rand(0.85, 1.1);
      return;
    }
    const far = G.nearestPlayerD2(v.x, v.z) > 150 * 150;
    const turn = L.dx * N.dx + L.dz * N.dz; // 1 straight, 0 corner, -1 u-turn
    const toEnd = L.len - t;
    let target = this.cruise * (this.panic > 0 ? 1.6 : 1);
    if (turn < 0.7 && toEnd < 28) target = Math.min(target, 6.5 + toEnd * 0.15);
    if (far) {
      // AI level of detail: glide along the lane, no physics
      const nt = t + Math.max(target, 4) * dt;
      v.x = L.sx + L.dx * nt; v.z = L.sz + L.dz * nt;
      v.yaw = Math.atan2(L.dx, L.dz); v.vx = L.dx * target; v.vz = L.dz * target; v.speed = target;
      v.ctrl.throttle = 0; v.ctrl.steer = 0;
      if (nt >= L.len - 0.5) { this.edge = this.next.e; this.fwd = this.next.fwd; this.next = null; }
      v.static = true; // skip physics this frame
      return;
    }
    v.static = false;
    // pure pursuit target
    const look = 5 + Math.abs(sp) * 0.55;
    let tx, tz;
    if (t + look < L.len) { tx = L.sx + L.dx * (t + look); tz = L.sz + L.dz * (t + look); }
    else { const r = t + look - L.len; tx = N.sx + N.dx * r; tz = N.sz + N.dz * r; }
    // obstacles ahead
    const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
    const scan = 6 + Math.max(sp, 0) * 1.3 + v.def.len / 2;
    let gap = Infinity;
    const near = G.vehicles.near(v.x + fx * scan * 0.5, v.z + fz * scan * 0.5, scan * 0.6 + 4, tmp);
    for (const o of near) {
      if (o === v || o.kind === 'heli' && !(o.def.fly && o.y - v.y < 3)) continue; // (a helicopter parked in the road: stop for it)
      const ox = o.x - v.x, oz = o.z - v.z;
      const f = ox * fx + oz * fz, lat = Math.abs(ox * -fz + oz * fx);
      if (f > 0 && f < scan + o.def.len / 2 && lat < 2.0 + o.def.wid / 2) gap = Math.min(gap, f - o.def.len / 2 - v.def.len / 2);
    }
    for (const o of G.npc.charsNear(v.x + fx * 6, v.z + fz * 6, 9)) {
      if (o.vehicle || o.dead) continue;
      const ox = o.x - v.x, oz = o.z - v.z;
      const f = ox * fx + oz * fz, lat = Math.abs(ox * -fz + oz * fx);
      if (f > 0 && f < 9 && lat < 1.6) gap = Math.min(gap, f - v.def.len / 2);
    }
    // Ultra: smarter traffic
    if (G.R.ultra && this.panic <= 0) {
      // red lights: stop at the line
      const sig = G.lights && G.lights.state(L.to, this.edge.road.dir);
      const stopAt = toEnd - L.to.size - 1.5;
      if (sig && sig !== 'green' && stopAt > -1 && stopAt < 6 + Math.max(sp, 0) * 1.6 && !(sig === 'yellow' && stopAt < sp * 0.6)) gap = Math.min(gap, stopAt + v.def.len / 2 + 2);
      // overtake on two-lane roads
      if (this.edge.lanes === 2 && gap < 14 && sp < this.cruise * 0.6 && (this.laneT = (this.laneT || 0) + dt) > 1.5) {
        const other = 1 - this.lane, OL = laneLine(this.edge, this.fwd, other);
        const ox0 = OL.sx + OL.dx * t, oz0 = OL.sz + OL.dz * t;
        if (!G.vehicles.near(ox0 + OL.dx * 6, oz0 + OL.dz * 6, 9, tmp).some((o) => o !== v)) { this.lane = other; this.laneT = 0; }
      }
      // pull over for sirens coming up behind
      this.sirenT = (this.sirenT || 0) - dt;
      if (this.sirenT <= 0) {
        this.sirenT = 0.5;
        this.pull = 0;
        for (const o of G.vehicles.near(v.x, v.z, 40, tmp)) {
          if (!o.siren || o === v || o.kind === 'heli') continue;
          const rx = o.x - v.x, rz = o.z - v.z;
          if (rx * fx + rz * fz < -3 && Math.abs(rx * -fz + rz * fx) < 6 && o.vx * fx + o.vz * fz > 3) { this.pull = 3; break; }
        }
      }
      if (this.pull > 0) { target = Math.min(target, 2); tx += -fz * -2.4; tz += fx * -2.4; }
    }
    if (this.panic <= 0 && gap < Infinity) target = Math.min(target, Math.max(0, (gap - 2) * 0.9));
    // stuck behind something (often the player)
    if (target < 0.5 && Math.abs(sp) < 0.5) {
      this.stuck += dt;
      if (this.stuck > 2.5 && this.honk <= 0) { v.horn = 0.5; bus.emit('horn', v); this.honk = 4; }
      if (this.stuck > 6) { // squeeze past
        target = 5; tx += -fz * 3; tz += fx * 3;
      }
    } else this.stuck = Math.max(0, this.stuck - dt);
    this.honk -= dt; this.panic -= dt;
    // steer + throttle
    const want = Math.atan2(tx - v.x, tz - v.z);
    v.ctrl.steer = clamp(-angDiff(want, v.yaw) * 2.2, -1, 1);
    const err = target - sp;
    v.ctrl.throttle = clamp(err * 0.45, -1, 1);
    v.ctrl.handbrake = false;
    if (target < 0.3 && sp < 1) v.ctrl.throttle = 0;
    // fell way off the lane (crash) -> re-acquire the nearest road
    const lat = Math.abs(px * -L.dz + pz * L.dx);
    if (lat > 14) {
      const r = G.map.nearestRoad(v.x, v.z);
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
    this.wait = 0;
  }
  scare(x, z, t = 6) { this.flee = t; this.fleeX = x; this.fleeZ = z; if (chance(0.3)) bus.emit('pedScream', this.char); }
  update(dt) {
    const c = this.char;
    if (c.dead) return;
    if (c.pose.state === 'ragdoll') {
      c.knockT -= dt; c.physics(dt, 0, 0, 3);
      if (c.knockT <= 0) { c.pose.state = 'stand'; c.pose.fall = 0; this.scare(c.x - c.vx, c.z - c.vz, 8); }
      return;
    }
    const far = G.nearestPlayerD2(c.x, c.z) > 75 * 75;
    if (this.flee > 0) {
      this.flee -= dt;
      let dx = c.x - this.fleeX, dz = c.z - this.fleeZ;
      const l = Math.hypot(dx, dz) || 1;
      dx /= l; dz /= l;
      c.yaw += angDiff(Math.atan2(dx, dz), c.yaw) * Math.min(1, dt * 8);
      c.physics(dt, dx * 5.8, dz * 5.8);
      if (this.flee <= 0) { const r = G.map.nearestRoad(c.x, c.z); if (r) { this.edge = r.edge; this.fwd = chance(0.5); this.t = this.fwd ? r.t : r.edge.len - r.t; } }
      return;
    }
    const e = this.edge;
    const m = G.map;
    const A = m.nodes[this.fwd ? e.a : e.b];
    const dx = this.fwd ? e.dx : -e.dx, dz = this.fwd ? e.dz : -e.dz;
    const off = (e.w / 2 + 1.5) * this.side;
    const rx = -dz, rz = dx;
    if (this.wait > 0) { this.wait -= dt; c.physics(dt, 0, 0); return; }
    this.t += this.speed * dt;
    if (this.t > e.len - 0.5) {
      const n = nextEdge(e, this.fwd);
      this.edge = n.e; this.fwd = n.fwd; this.t = 0.5;
      if (chance(0.08)) this.wait = rand(2, 6);
      return;
    }
    const tx = A.x + dx * (this.t + 1.2) + rx * off, tz = A.z + dz * (this.t + 1.2) + rz * off;
    if (far) { c.x = tx; c.z = tz; c.y = Math.max(0, m.groundY(tx, tz)); c.yaw = Math.atan2(dx, dz); c.vx = dx * this.speed; c.vz = dz * this.speed; return; }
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
    this.spawnT = 0;
    this.out = [];
    bus.on('gunshot', (shooter, x, z, wid) => this.panicAround(x, z, wid === 'fist' ? 8 : 45, shooter));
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
    if (dx || dz) c.lastDir = [dx, dz];
    c.lastKind = kind;
    if (c.isPlayer) { G.player.hurt(dmg, from); if (kind === 'explosion' && !c.vehicle && dmg > 15 && !G.save.data.settings.god) c.knock(dx * 8, dz * 8, 1.2); return; }
    if (c.remote) return; // remote players handle their own damage
    if (c.invulnerable) return;
    const wasAlive = !c.dead;
    c.damage(dmg, from);
    if (kind === 'explosion' && !c.dead && !c.vehicle) c.knock(dx * 8, dz * 8, 1.4);
    if (c.brain && c.brain.onHurt) c.brain.onHurt(from);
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
      if (!c.isCop && !c.noCash && chance(0.8)) G.places && G.places.dropCash(c.x, c.z, Math.floor(rand(5, 60)));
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
  spawnTraffic(px, pz, cam) {
    const m = G.map;
    for (let tries = 0; tries < 12; tries++) {
      const e = m.edges[(Math.random() * m.edges.length) | 0];
      if (G.races && G.races.blocks(e)) continue; // the race course is closed
      const t = rand(8, e.len - 8);
      if (t < 8) continue;
      const fwd = chance(0.5);
      const L = laneLine(e, fwd, 0);
      const x = L.sx + L.dx * t, z = L.sz + L.dz * t;
      const d = Math.hypot(x - px, z - pz);
      if (d < 110 || d > 220) continue;
      // avoid popping in right in front of the camera
      const vx = x - cam.x, vz = z - cam.z;
      if (d < 170 && (vx * cam.fx + vz * cam.fz) / (Math.hypot(vx, vz) || 1) > 0.45) continue;
      if (G.vehicles.near(x, z, 9, tmp).length) continue;
      const fu = x < -1200; // Fuera Streets: low and slow
      const type = fu && chance(0.5) ? 'lowrider' : randomTrafficType();
      const v = G.vehicles.spawn(type, x, z, Math.atan2(L.dx, L.dz));
      const look = fu ? fueraLook() : randomPedLook();
      const c = new Character(look.model, x, z, v.yaw);
      Object.assign(c, { paint: look.paint, paint2: look.paint2, skin: look.skin });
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
    const m = G.map;
    for (let tries = 0; tries < 10; tries++) {
      const e = m.edges[(Math.random() * m.edges.length) | 0];
      const t = rand(14, e.len - 14);
      if (t < 14) continue;
      const side = chance(0.5) ? 1 : -1;
      const A = m.nodes[e.a];
      const off = (e.w / 2 - 1.3) * side;
      const x = A.x + e.dx * t - e.dz * off, z = A.z + e.dz * t + e.dx * off;
      const d = Math.hypot(x - px, z - pz);
      if (d < 70 || d > 170 || !m.onLandRect(x, z)) continue;
      if (G.vehicles.near(x, z, 8, tmp).length) continue;
      const type = chance(0.18) ? pick(['dirt', 'scooter', 'naked', 'sport', 'chopper', 'bmx']) : randomTrafficType();
      const yaw = Math.atan2(e.dx * side, e.dz * side);
      const v = G.vehicles.spawn(type, x, z, yaw);
      v.parked = true; v.ctrl.handbrake = true;
      return v;
    }
    return null;
  }

  spawnPed(px, pz, cam) {
    const m = G.map;
    for (let tries = 0; tries < 10; tries++) {
      const e = m.edges[(Math.random() * m.edges.length) | 0];
      const fwd = chance(0.5);
      const t = rand(3, e.len - 3);
      const side = chance(0.5) ? 1 : -1;
      const A = m.nodes[fwd ? e.a : e.b];
      const dx = fwd ? e.dx : -e.dx, dz = fwd ? e.dz : -e.dz;
      const off = (e.w / 2 + 1.5) * side;
      const x = A.x + dx * t - dz * off, z = A.z + dz * t + dx * off;
      const d = Math.hypot(x - px, z - pz);
      if (d < 28 || d > 95 || !m.onLandRect(x, z)) continue;
      const vx = x - cam.x, vz = z - cam.z;
      if (d < 60 && (vx * cam.fx + vz * cam.fz) / (Math.hypot(vx, vz) || 1) > 0.5) continue;
      const look = x < -1200 ? fueraLook() : randomPedLook();
      const c = new Character(look.model, x, z, Math.atan2(dx, dz));
      Object.assign(c, { paint: look.paint, paint2: look.paint2, skin: look.skin });
      if (look.gang) c.gang = 'fuera';
      c.y = Math.max(0, m.groundY(x, z));
      const b = new PedBrain(c, e, fwd, t);
      b.side = side;
      c.brain = b; c.isPed = true;
      this.add(c);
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
      if (c.brain) c.brain.update(dt);
      if (c.vehicle) {
        const v = c.vehicle;
        if (v.driver === c || v.corpse === c) v.placeDriver(c);
        else if (c.seatIdx !== undefined) placePassenger(c, v, c.seatIdx); // NPC passengers (security van guards)
      }
      else if (c.dead) { c.deadT += dt; c.physics(dt, 0, 0, 3); }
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
        if (c.vehicle || c.rideIn || c === v.driver || (c.pose.carSeat && G.frame - c.pose.carSeat <= 2) || c.pose.state === 'ragdoll' && sp < 8) continue;
        if (Math.abs(c.y - v.y) > 1.8) continue;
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
      const dr = G.bases && G.bases.drone;
      let ax = dr ? dr.x : px, az = dr ? dr.z : pz;
      if (G.net && G.net.isAuthority && Math.random() < 0.6) { const rs = [...G.net.remotes.values()].filter((r) => !r.char.hidden); if (rs.length) { const r = rs[(Math.random() * rs.length) | 0]; ax = r.char.x; az = r.char.z; } }
      const cam = { x: G.camera.position.x, z: G.camera.position.z, fx: 0, fz: 0 };
      const d = G.camera.getWorldDirection(this._dir || (this._dir = new (G.THREE.Vector3)()));
      cam.fx = d.x; cam.fz = d.z;
      let traffic = 0, peds = 0, parked = 0;
      for (const v of G.vehicles.list) { if (v.traffic && v.driver && v.driver.brain instanceof DriverBrain) traffic++; if (v.parked && !v.driver) parked++; }
      for (const c of this.chars) if (c.isPed && !c.dead) peds++;
      const busy = G.player.interior && !dr ? 0 : 1;
      const mul = G.net && G.net.isAuthority ? 1 + G.net.remotes.size * 0.6 : 1;
      if (traffic < q.traffic * busy * mul) this.spawnTraffic(ax, az, cam);
      if (parked < Math.ceil(q.traffic * 0.45) * busy * mul) this.spawnParked(ax, az);
      if (peds < q.peds * busy * mul) this.spawnPed(ax, az, cam);
      // despawn
      for (let i = G.vehicles.list.length - 1; i >= 0; i--) {
        const v = G.vehicles.list[i];
        if (v.keep || v.owned || v.mission || v === p.vehicle || (v.driver && v.driver.isPlayer)) continue;
        const dd = G.nearestPlayerD2(v.x, v.z);
        if (dd > 250 * 250 || (v.destroyed && v.fireT > 25 && dd > 60 * 60) || (v.sinking && v.sinkT > 6)) {
          if (v.driver && !v.driver.isPlayer) this.remove(v.driver);
          G.vehicles.remove(v);
        }
      }
      for (let i = this.chars.length - 1; i >= 0; i--) {
        const c = this.chars[i];
        if (c.keep) continue;
        const dd = G.nearestPlayerD2(c.x, c.z);
        if (c.vehicle) continue;
        if ((c.isPed || c.dead) && (dd > 120 * 120 || (c.dead && c.deadT > 25)) || (c.dead && c.deadT > 60)) this.remove(c);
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
