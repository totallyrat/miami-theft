// Riding along with friends online. Walk up to another player's car (or bike) and press F: you take the free
// seat closest to you, that seat's own door opens (front passenger door, rear doors that swing on a car and slide
// on a van), you climb in and it shuts. F again gets you out on your side. Your state tells everyone which car
// and seat you're in, so every screen puts you there (the driver's car stays theirs to drive).
import { G, bus, dist } from './game.js';
import { placePassenger } from './crew.js';

export const SEATS = 3;                       // passenger seats in a car (0 front, 1 rear right, 2 rear left)
// where each seat's door is, in the car's frame (x: + is the driver's side)
export function seatDoor(v, seat) {
  const s = v.def.seat || [0.45, 0.55, 0.1], side = seat === 1 ? 1 : -1, back = seat === 0 ? 0 : 1.0;
  return { x: side * (v.def.wid / 2 + 0.7), z: s[2] + 0.1 - back, side };
}
const toWorld = (v, lx, lz) => { const c = Math.cos(v.yaw), s = Math.sin(v.yaw); return [v.x + lx * c + lz * s, v.z - lx * s + lz * c]; };

export class Ride {
  constructor() {
    this.cur = null; this.t = 0;
    // wasted / busted in their car: you're out of it (the respawn happens far away; never snap back into the seat)
    const out = () => { if (this.cur && this.cur.v.kind === 'car') G.vehicles.door(this.cur.v, 0, 0.3, this.cur.seat); this.cur = null; G.player.endDriveBy(); };
    bus.on('playerWasted', out); bus.on('playerBusted', out);
  }
  get active() { return !!this.cur; }
  vehicle() { return this.cur ? this.cur.v : null; }
  // every remote player's car near you with a free seat, and who's already sitting where
  taken(ownerId) {
    const used = new Set();
    if (!G.net || !G.net.connected) return used;
    for (const r of G.net.remotes.values()) if (r.ride && r.ride[0] === ownerId) used.add(r.ride[1]);
    return used;
  }
  candidate() {
    const pc = G.player.char;
    if (!G.net || !G.net.connected || pc.vehicle || this.cur) return null;
    let best = null, bd = 3.6;
    for (const r of G.net.remotes.values()) {
      const v = r.veh;
      if (!v || v.destroyed || !(v.kind === 'car' || v.kind === 'bike' || v.def.fly) || v.def.open && v.kind !== 'bike') continue;
      const n = v.kind === 'bike' ? 1 : SEATS, used = this.taken(r.id);
      for (let s = 0; s < n; s++) {
        if (used.has(s)) continue;
        const dp = v.kind === 'bike' ? { x: -0.8, z: -0.5 } : seatDoor(v, s), [dx, dz] = toWorld(v, dp.x, dp.z), d = dist(dx, dz, pc.x, pc.z);
        if (d < bd && Math.abs(v.y - pc.y) < 2.5) { bd = d; best = { r, v, seat: s, door: [dx, dz] }; }
      }
    }
    return best;
  }
  prompt() {
    if (this.cur) return;
    const c = this.candidate();
    if (c) G.places.setPrompt(`🚗 Ride with ${c.r.name} (F)`, () => this.join(c));
  }
  join(c) {
    const P = G.player;
    if (!c || P.state !== 'alive') return;
    this.cur = { r: c.r, v: c.v, seat: c.seat, phase: 'in', t: 0, from: { x: P.char.x, z: P.char.z } };
    if (c.v.kind === 'car') G.vehicles.door(c.v, 1, 0, c.seat);
    P.aiming = false; P.char.pose.aim = false;
    bus.emit('sound', 'door', c.v.x, c.v.z);
  }
  leave() {
    const R = this.cur;
    if (!R || R.phase !== 'seated') return;
    R.phase = 'out'; R.t = 0;
    if (R.v.kind === 'car') G.vehicles.door(R.v, 1, 0, R.seat);
  }
  // runs in place of the on-foot update while you're a passenger
  update(dt, input) {
    const R = this.cur, P = G.player, c = P.char;
    if (!R) return;
    R.t += dt;
    const v = R.v, gone = !v || v.removed || v.destroyed || R.r.veh !== v;
    if (gone || P.state !== 'alive') { this.drop(); return; }
    // the driver went somewhere (into the casino garage, down the ramp, back out to the street): you go too
    const room = R.r.room || 0;
    if (room !== G.net.roomKey() && !this.follow(room)) return;
    if (!room || room === G.net.roomKey()) R.last = [c.x, c.z];
    if (R.phase === 'in') {
      // step to the door, then slide into the seat
      const dp = v.kind === 'bike' ? { x: -0.8, z: -0.5 } : seatDoor(v, R.seat), [dx, dz] = toWorld(v, dp.x, dp.z);
      const k = Math.min(1, R.t / 0.55);
      if (k < 1) { c.x = R.from.x + (dx - R.from.x) * k; c.z = R.from.z + (dz - R.from.z) * k; c.yaw = Math.atan2(v.x - c.x, v.z - c.z); c.animate(dt); return; }
      placePassenger(c, v, v.kind === 'bike' ? 0 : R.seat);
      if (R.t > 0.95) { R.phase = 'seated'; if (v.kind === 'car') G.vehicles.door(v, 0, 0.05, R.seat); }
      c.animate(dt);
      return;
    }
    placePassenger(c, v, v.kind === 'bike' ? 0 : R.seat);
    c.hidden = false;
    if (R.phase === 'seated') {
      if (input.pressed.nextWeapon) P.cycleWeapon(1);
      if (input.pressed.prevWeapon) P.cycleWeapon(-1);
      if (input.slot >= 0) G.ui.useSlot(input.slot);
      P.updateDriveBy(dt, input, v); // drive-bys while they drive
    }
    if (R.phase === 'seated' && input.pressed.enter) { P.endDriveBy(); this.leave(); }
    if (R.phase === 'out' && R.t > 0.45) {
      const dp = v.kind === 'bike' ? { x: -1.0, z: -0.5 } : seatDoor(v, R.seat), [dx, dz] = toWorld(v, dp.x * 1.25, dp.z);
      this.cur = null;
      P.endDriveBy();
      c.pose.state = 'stand'; c.pose.sitBlend = 0; c.pose.rootPitch = 0; c.pose.rootRoll = 0;
      c.x = dx; c.z = dz; c.y = Math.max(0, G.map.groundY(dx, dz)); c.vx = v.vx * 0.3; c.vz = v.vz * 0.3;
      if (v.kind === 'car') G.vehicles.door(v, 0, 0.25, R.seat);
      if (Math.hypot(v.vx, v.vz) > 9) { c.knock(v.vx * 0.6, v.vz * 0.6, 1.2); P.hurt(Math.min(35, Math.hypot(v.vx, v.vz) * 1.2), null); }
    }
    c.animate(dt);
  }
  // load whatever the driver's state says they're in. false: we can't follow, so you got out
  follow(room) {
    const H = G.heists, B = G.bases, here = G.net.roomKey();
    // the base lifts carry passengers themselves (bases.js); a lift ride in progress isn't a room change
    if (B && (B.ride || B.at) || String(room).startsWith('base:') || String(here).startsWith('base:')) return true;
    const id = H && H.levelByName(room);
    if (id) { H.setLevel(id); return true; }
    if (!room && H && H.level) { H.dropLevel(); return true; }
    // somewhere we can't go (their own garage): you hop out where the car was
    const R = this.cur, c = G.player.char;
    this.drop();
    if (R && R.last) { c.x = R.last[0]; c.z = R.last[1]; c.y = Math.max(0, G.map.groundY(c.x, c.z)); }
    G.ui.toast(`🚗 ${R ? R.r.name : 'They'} drove somewhere you can't follow. You hopped out`);
    return false;
  }
  // the car vanished (driver left, crashed, logged off): you end up standing next to where it was
  drop() {
    const R = this.cur, c = G.player.char;
    this.cur = null;
    if (!R) return;
    G.player.endDriveBy();
    c.pose.state = 'stand'; c.pose.sitBlend = 0; c.hidden = false;
    c.y = Math.max(0, G.map.groundY(c.x, c.z));
  }
  // what goes into my network state
  netField() { const R = this.cur; return R ? [R.r.id, R.seat] : null; }
}
