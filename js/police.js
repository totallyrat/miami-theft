// Wanted level (0-6 stars) and everything with a siren. The police work in precincts (precincts.js): the one you did it
// in looks for you, the others don't care. While somebody can see you the chase follows you anywhere; get out of sight
// (the stars blink) and you can wait it out, change what you look like (headwear, clothes, another car), or slip over
// the line into the next precinct, and it's over. They know what you looked like and what you drove when they last saw
// you: a gun in your hand or a car they've seen gives you away from far off, a new hat makes you just another tourist.
import { G, clamp, rand, pick, chance, angDiff, dist, dist2, bus, smooth } from './game.js';
import { Character } from './characters.js';
import { DriverBrain, laneLine } from './npc.js';
import { PRECINCTS, precinctAt } from './precincts.js';

// units per star level
const PLAN = [
  null,
  { cars: 2, bikes: 0, swat: 0, heli: 0, tank: 0, weapon: 'pistol', acc: 0.55 },
  { cars: 3, bikes: 1, swat: 0, heli: 0, tank: 0, weapon: 'pistol', acc: 0.65 },
  { cars: 4, bikes: 1, swat: 0, heli: 0, tank: 0, weapon: 'smg', acc: 0.7 },
  { cars: 4, bikes: 1, swat: 2, heli: 0, tank: 0, weapon: 'smg', acc: 0.75 },
  { cars: 5, bikes: 1, swat: 2, heli: 0, tank: 0, weapon: 'rifle', acc: 0.8 },
  { cars: 5, bikes: 1, swat: 2, heli: 2, tank: 2, weapon: 'rifle', acc: 0.85 },
];

const tmp = [];

// who a unit is chasing: you, or (when you host Ultra) another player
export const LOCAL = {
  remote: false,
  get char() { return G.player.char; }, get stars() { return G.police.stars; },
  get alive() { return G.player.state === 'alive' && !G.player.interior; },
  get armed() { return G.police.playerArmedHostile; },
  spotted(x, z) { G.police.spotted(x, z); }, notice(d, w) { return G.police.notice(d, w); }, bust() { G.player.busted(); },
};
const RT = new Map();
export function remoteTarget(r) {
  let t = RT.get(r.id);
  if (!t) {
    t = { remote: true, id: r.id, r, get char() { return this.r.char; }, get stars() { return this.r.stars || 0; },
      get alive() { return !this.r.char.dead && !this.r.char.hidden; }, armed: true, seenT: 0,
      spotted() { if (G.t - this.seenT > 0.5) { this.seenT = G.t; G.net.send({ t: 'seen', to: this.id }); } },
      notice(d) { if (G.t - this.seenT > 0.35) { this.seenT = G.t; G.net.send({ t: 'seen', to: this.id, d: Math.round(d) }); } return true; },
      bust() { if (!this.bustSent || G.t - this.bustSent > 10) { this.bustSent = G.t; G.net.send({ t: 'busted', to: this.id }); } } };
    RT.set(r.id, t);
  }
  t.r = r;
  return t;
}
const tgt = (u) => (u && u.target) || LOCAL;

function los(ax, ay, az, bx, by, bz) {
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  const l = Math.hypot(dx, dy, dz);
  if (l < 1) return true;
  return G.city.raycast(ax, ay, az, dx / l, dy / l, dz / l, l) >= l - 0.5;
}

// somebody they can't see: look around the last place anyone saw them, wider and wider
function searchPoint(b, c, road) {
  const pol = G.police;
  if (!b.sp || G.t > b.spT || dist(b.sp.x, b.sp.z, c.x, c.z) < (road ? 9 : 2)) {
    const since = G.t - pol.lastSeen, r = since < 5 ? 4 : Math.min(road ? 170 : 60, since * (road ? 9 : 3.5)), a = rand(0, 6.28), k = Math.sqrt(Math.random()) * r;
    let x = pol.lastX + Math.cos(a) * k, z = pol.lastZ + Math.sin(a) * k;
    if (road) { const n = G.map.nodes[G.map.nearestNode(x, z)]; if (n) { x = n.x; z = n.z; } }
    b.sp = { x, z }; b.spT = G.t + (road ? 14 : 9);
  }
  return b.sp;
}
// steer round whatever is in the way (traffic, parked cars): how far to shift the aim point to the right
const avoidTmp = [];
export function dodge(v, tx, tz, ignore) {
  const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw), sp = Math.abs(v.speed), reach = 7 + sp * 0.8;
  let best = null, bd = 1e9;
  for (const o of G.vehicles.near(v.x + fx * reach * 0.6, v.z + fz * reach * 0.6, reach * 0.7 + 3, avoidTmp)) {
    if (o === v || o === ignore || o.y - v.y > 3) continue;
    const ox = o.x - v.x, oz = o.z - v.z, f = ox * fx + oz * fz, s = ox * -fz + oz * fx, need = (v.def.wid + o.def.wid) / 2 + 0.5;
    if (f < 1 || f > reach || Math.abs(s) > need || (o.vx * fx + o.vz * fz) > sp - 1) continue;
    if (f < bd) { bd = f; best = s > 0 ? s - need - 0.4 : s + need + 0.4; }
  }
  return best === null ? [tx, tz] : [v.x + fx * bd + -fz * best, v.z + fz * bd + fx * best];
}

// ---------------------------------------------------------------- cop on foot
class CopBrain {
  constructor(char, unit) { this.char = char; this.unit = unit; this.fireCd = rand(0.5, 1.5); this.seeT = 0; this.bustT = 0; this.strafe = chance(0.5) ? 1 : -1; this.burst = 0; }
  onHurt(from) { if (from && from.isPlayer) G.police.crime('assaultCop'); }
  update(dt) {
    const c = this.char, T = tgt(this.unit), pc = T.char, pol = G.police;
    if (c.dead) return;
    const wanted = T.stars;
    const dx = pc.x - c.x, dz = pc.z - c.z;
    const d = Math.hypot(dx, dz);
    c.pose.aim = false;
    if (!wanted || !T.alive) {
      // return to the car / wander off
      c.physics(dt, 0, 0);
      return;
    }
    const plan = PLAN[wanted];
    this.seeT -= dt;
    if (this.seeT <= 0) { this.seeT = 0.35; this.sees = d < 90 && los(c.x, c.y + 1.6, c.z, pc.x, pc.y + 1.2, pc.z) && T.notice(d, 0.35); }
    // nobody can see the suspect: search the area, gun down
    if (!T.remote && pol.searching && !this.sees) {
      const s = searchPoint(this, c, false), sx = s.x - c.x, sz = s.z - c.z, sd = Math.hypot(sx, sz) || 1, look = sd < 2.2;
      c.weapon = wanted >= 2 ? 'pistol' : null; this.bustT = 0;
      c.physics(dt, look ? 0 : sx / sd * 3.4, look ? 0 : sz / sd * 3.4);
      c.yaw += angDiff(look ? c.yaw + Math.sin(G.t * 1.6 + c.id) : Math.atan2(sx, sz), c.yaw) * Math.min(1, dt * 5);
      if (Math.hypot(c.vx, c.vz) < 0.6 && !look) this.spT = Math.min(this.spT, G.t + 0.8);
      return;
    }
    // get back in the car if the suspect drives off
    if (pc.vehicle && d > 35 && this.unit && this.unit.v && !this.unit.v.destroyed && this.unit.v.driver === null && dist(c.x, c.z, this.unit.v.x, this.unit.v.z) < 25) {
      const v = this.unit.v;
      const tx = v.x - c.x, tz = v.z - c.z, td = Math.hypot(tx, tz);
      if (td < 3) { c.vehicle = v; v.driver = c; c.brain = new CopDriverBrain(c, v, this.unit); this.unit.onFoot = this.unit.onFoot.filter((x) => x !== c); return; }
      c.yaw += angDiff(Math.atan2(tx, tz), c.yaw) * Math.min(1, dt * 8);
      c.physics(dt, tx / td * 6, tz / td * 6);
      return;
    }
    const shoots = wanted >= 2 || T.armed;
    c.weapon = shoots ? (this.unit && this.unit.swat ? 'rifle' : plan.weapon) : null;
    const want = shoots ? (this.unit && this.unit.swat ? 10 : 14) : 1.2;
    let mvx = 0, mvz = 0;
    // spread out around the suspect instead of queueing up behind each other
    if (this.slot === undefined) this.slot = rand(-1.1, 1.1);
    if (d > want) { const a = Math.atan2(dx, dz) + (shoots ? this.slot * clamp((d - want) / 25, 0, 0.8) : 0); mvx = Math.sin(a); mvz = Math.cos(a); }
    else if (shoots && d < want * 0.5) { mvx = -dx / d * 0.5; mvz = -dz / d * 0.5; }
    if (shoots && this.sees) { mvx += -dz / d * 0.35 * this.strafe; mvz += dx / d * 0.35 * this.strafe; if (chance(dt * 0.3)) this.strafe *= -1; }
    const run = d > want + 6 ? 5.8 : 2.4;
    c.physics(dt, mvx * run, mvz * run);
    c.yaw += angDiff(Math.atan2(dx, dz), c.yaw) * Math.min(1, dt * 10);
    // shooting
    if (shoots && this.sees && d < 65) {
      c.pose.aim = true; c.pose.aimPitch = clamp(-Math.atan2(pc.y - c.y, d) * 0.8, -0.8, 0.8);
      this.fireCd -= dt;
      if (this.fireCd <= 0) {
        const wid = this.unit && this.unit.swat ? 'rifle' : plan.weapon;
        this.fireCd = wid === 'pistol' ? rand(0.7, 1.4) : rand(0.12, 0.2);
        this.burst++;
        if (this.burst > (wid === 'pistol' ? 3 : 6)) { this.burst = 0; this.fireCd = rand(1.2, 2.2); }
        const acc = plan.acc * (d < 15 ? 1 : 15 / d * 0.8 + 0.2);
        const miss = (1 - acc) * 0.25;
        const tx = pc.x + pc.vx * 0.15 + rand(-1, 1) * miss * d, ty = pc.y + 1.1 + rand(-0.5, 0.5) * miss * d, tz = pc.z + pc.vz * 0.15 + rand(-1, 1) * miss * d;
        const ox = c.x, oy = c.y + 1.45, oz = c.z;
        const l = Math.hypot(tx - ox, ty - oy, tz - oz);
        G.weapons.fire(c, wid, ox + (tx - ox) / l * 0.6, oy, oz + (tz - oz) / l * 0.6, (tx - ox) / l, (ty - oy) / l, (tz - oz) / l, { team: 'police', dmgMul: 0.55, tracerCol: [0.6, 0.8, 1] });
      }
    }
    // arrest
    if (wanted <= 2 && !pc.vehicle && d < 1.9 && Math.hypot(pc.vx, pc.vz) < 2.2) {
      this.bustT += dt;
      c.pose.aim = false;
      if (this.bustT > 1.4) T.bust();
    } else if (wanted <= 2 && pc.vehicle && d < 3.5 && Math.abs(pc.vehicle.speed) < 0.8) {
      this.bustT += dt * 0.7;
      if (this.bustT > 2) T.bust();
    } else this.bustT = Math.max(0, this.bustT - dt);
  }
}

// ---------------------------------------------------------------- police driver
class CopDriverBrain {
  constructor(char, v, unit) { this.char = char; this.v = v; this.unit = unit; this.path = null; this.pathT = 0; this.stuck = 0; this.reverse = 0; this.seeT = 0; this.fireCd = 2; }
  onHurt() { }
  update(dt) {
    const v = this.v, c = this.char, pol = G.police, T = tgt(this.unit), pc = T.char;
    if (v.destroyed || v.driver !== c) return;
    v.static = false;
    const wanted = T.stars;
    v.siren = wanted > 0;
    const tg = pc.vehicle || pc;
    const dx = tg.x - v.x, dz = tg.z - v.z;
    const d = Math.hypot(dx, dz);
    this.seeT -= dt;
    if (this.seeT <= 0) { this.seeT = 0.4; this.sees = d < 110 && los(v.x, v.y + 1.5, v.z, pc.x, pc.y + 1.2, pc.z) && (!wanted || T.notice(d, 0.4)); }
    if (!wanted || !T.alive) {
      // go back to patrolling
      if (!this.patrol) { const r = G.map.nearestRoad(v.x, v.z); if (r) { this.patrol = new DriverBrain(c, v, r.edge, chance(0.5), r.t); } }
      if (this.patrol) this.patrol.update(dt);
      return;
    }
    this.patrol = null;
    let tx = tg.x + (tg.vx || 0) * 0.7, tz = tg.z + (tg.vz || 0) * 0.7;
    const searching = !T.remote && pol.searching && !this.sees, S = searching ? searchPoint(this, v, true) : null;
    if (S) { tx = S.x; tz = S.z; }
    let lim = S ? 13 : 99; // (they cruise while they look, and brake for corners)
    if (!(d < 85 && this.sees)) {
      // follow the road graph toward the suspect
      this.pathT -= dt;
      if (this.pathT <= 0 || !this.path || !this.path.length) {
        this.pathT = 2;
        const a = G.map.nearestNode(v.x, v.z), b = S ? G.map.nearestNode(S.x, S.z) : G.map.nearestNode(tg.x, tg.z);
        this.path = G.map.findPath(a, b) || [];
        if (this.path.length > 1) {
          const n0 = G.map.nodes[this.path[0]], n1 = G.map.nodes[this.path[1]];
          // skip the first node if we're already past it
          if ((n1.x - n0.x) * (v.x - n0.x) + (n1.z - n0.z) * (v.z - n0.z) > 0) this.path.shift();
        }
      }
      while (this.path.length) {
        const n = G.map.nodes[this.path[0]];
        if (dist(n.x, n.z, v.x, v.z) < 10) this.path.shift(); else {
          tx = n.x; tz = n.z;
          const n2 = this.path[1] !== undefined && G.map.nodes[this.path[1]]; // slow down for the corner, and cut towards the inside of it
          if (n2) { const dn = dist(n.x, n.z, v.x, v.z), l2 = dist(n.x, n.z, n2.x, n2.z) || 1, c2 = ((n.x - v.x) * (n2.x - n.x) + (n.z - v.z) * (n2.z - n.z)) / (dn * l2); if (c2 < 0.75) { lim = Math.min(lim, Math.sqrt((c2 < 0 ? 64 : 110) + 2 * 7 * Math.max(0, dn - 9))); if (dn < 26) { tx += (n2.x - n.x) / l2 * (26 - dn) * 0.35; tz += (n2.z - n.z) / l2 * (26 - dn) * 0.35; } } }
          break;
        }
      }
    }
    // under 4 stars they follow and box you in, they don't ram: aim for a spot ~10 m short of you
    const gentle = wanted < 4;
    if (gentle && d < 45 && this.sees) { tx = tg.x - (dx / d) * 10; tz = tg.z - (dz / d) * 10; }
    // on-foot suspect nearby: pull over and get out
    const pspeed = pc.vehicle ? Math.abs(pc.vehicle.speed) : Math.hypot(pc.vx, pc.vz);
    if (!searching && d < 18 && (pspeed < 3 || !pc.vehicle) && Math.abs(v.speed) < 6 && this.unit) {
      this.unit.dismount();
      return;
    }
    // stuck? back up
    if (this.reverse > 0) {
      this.reverse -= dt;
      v.ctrl.throttle = -1; v.ctrl.steer = this.revSteer; v.ctrl.handbrake = false;
      return;
    }
    [tx, tz] = dodge(v, tx, tz, wanted >= 4 ? tg : null);
    const want = Math.atan2(tx - v.x, tz - v.z);
    const ad = angDiff(want, v.yaw);
    v.ctrl.steer = clamp(-ad * 2.4, -1, 1);
    let thr = Math.abs(ad) > 1.6 && d < 30 ? 0.4 : 1;
    if (Math.abs(v.speed) > lim) thr = Math.abs(v.speed) > lim + 5 ? -1 : -0.35;
    if (!searching && d < 14 && pspeed < 4) thr = Math.abs(v.speed) > 4 ? -1 : 0.2;
    if (gentle && !searching && d < 16) thr = Math.abs(v.speed) > 2 ? -1 : 0; // brake well before reaching you
    v.ctrl.throttle = thr;
    v.ctrl.handbrake = Math.abs(ad) > 1.2 && Math.abs(v.speed) > 14;
    if (Math.abs(v.speed) < 1.2 && thr > 0.3) { this.stuck += dt; if (this.stuck > 1.6) { this.stuck = 0; this.reverse = 1.3; this.revSteer = ad > 0 ? 1 : -1; } }
    else this.stuck = 0;
    // passenger leans out and shoots at 3+ stars
    if (wanted >= 3 && this.sees && d < 50) {
      this.fireCd -= dt;
      if (this.fireCd <= 0) {
        this.fireCd = rand(0.25, 0.6);
        const ox = v.x, oy = v.y + 1.6, oz = v.z;
        const ex = pc.x + rand(-2, 2), ey = pc.y + 1, ez = pc.z + rand(-2, 2);
        const l = Math.hypot(ex - ox, ey - oy, ez - oz);
        G.weapons.fire(c, 'smg', ox + (ex - ox) / l * 2, oy, oz + (ez - oz) / l * 2, (ex - ox) / l, (ey - oy) / l, (ez - oz) / l, { team: 'police', dmgMul: 0.4, tracerCol: [0.6, 0.8, 1] });
      }
    }
  }
}

// ---------------------------------------------------------------- helicopter
class HeliBrain {
  constructor(v, unit) { this.v = v; this.unit = unit; this.ang = rand(0, 6.28); this.fireCd = 3; this.burst = 0; }
  update(dt) {
    const v = this.v, T = tgt(this.unit), pc = T.char, pol = G.police;
    if (v.destroyed) return;
    this.ang += dt * 0.25;
    const r = 26;
    const leaving = !T.stars;
    v.ctrl.target = leaving ? { x: v.x + 50, y: 60, z: v.z + 50 } : { x: pc.x + Math.cos(this.ang) * r, y: Math.max(pc.y, 0) + 28, z: pc.z + Math.sin(this.ang) * r };
    v.ctrl.face = Math.atan2(pc.x - v.x, pc.z - v.z);
    v.siren = true;
    if (leaving) return;
    const d = Math.hypot(pc.x - v.x, pc.z - v.z);
    this.seeT = (this.seeT || 0) - dt;
    if (this.seeT <= 0) { this.seeT = 0.4; if (d < 70) T.notice(d * 0.7, 0.4); }
    this.fireCd -= dt;
    if (this.fireCd <= 0 && d < 70 && T.alive) {
      this.burst++;
      this.fireCd = this.burst % 8 === 0 ? 2.5 : 0.11;
      const ox = v.x, oy = v.y + 0.3, oz = v.z;
      const ex = pc.x + rand(-2.5, 2.5), ey = pc.y + 1, ez = pc.z + rand(-2.5, 2.5);
      const l = Math.hypot(ex - ox, ey - oy, ez - oz);
      G.weapons.fire(v, 'rifle', ox + (ex - ox) / l * 3, oy - 1, oz + (ez - oz) / l * 3, (ex - ox) / l, (ey - oy) / l, (ez - oz) / l, { team: 'police', dmgMul: 0.35, tracerCol: [1, 0.4, 0.3] });
    }
  }
}

// ---------------------------------------------------------------- tank
class TankBrain extends CopDriverBrain {
  constructor(char, v, unit) { super(char, v, unit); this.shellCd = 4; }
  update(dt) {
    const v = this.v, T = tgt(this.unit), pc = T.char;
    if (v.destroyed) return;
    const tg = pc.vehicle || pc;
    const d = Math.hypot(tg.x - v.x, tg.z - v.z);
    // turret tracks the player
    const want = Math.atan2(tg.x - v.x, tg.z - v.z) - v.yaw;
    v.turret += angDiff(want, v.turret) * Math.min(1, dt * 1.4);
    this.shellCd -= dt;
    if (this.shellCd <= 0 && d < 90 && T.stars && T.alive && Math.abs(angDiff(want, v.turret)) < 0.12) {
      this.shellCd = rand(4, 6);
      const a = v.yaw + v.turret;
      const ox = v.x + Math.sin(a) * 4.4, oy = v.y + 1.8, oz = v.z + Math.cos(a) * 4.4;
      const ex = tg.x + rand(-1.5, 1.5), ey = (tg.y || 0) + 0.8, ez = tg.z + rand(-1.5, 1.5);
      const l = Math.hypot(ex - ox, ey - oy, ez - oz);
      G.weapons.projectiles.push({ x: ox, y: oy, z: oz, vx: (ex - ox) / l * 70, vy: (ey - oy) / l * 70, vz: (ez - oz) / l * 70, life: 3, shooter: this.char, dmg: 120, team: 'police', radius: 7 });
      if (G.net && G.net.isAuthority) G.net.send({ t: 'nshot', w: 'cannon', o: [ox, oy, oz], d: [(ex - ox) / l, (ey - oy) / l, (ez - oz) / l] });
      G.weapons.fireball(ox, oy, oz, 0.3);
      G.weapons.shake = Math.max(G.weapons.shake, 0.3);
      bus.emit('sound', 'cannon', ox, oz);
    }
    if (d < 20) { v.ctrl.throttle = 0; v.ctrl.steer = 0; return; }
    super.update(dt);
    if (this.unit) this.unit.noDismount = true;
  }
}

// ---------------------------------------------------------------- units
class Unit {
  constructor(kind, v, crew) { this.kind = kind; this.v = v; this.crew = crew; this.onFoot = []; this.swat = kind === 'swat'; }
  dismount() {
    if (this.noDismount || this.kind === 'tank') return;
    const v = this.v;
    if (!v || v.driver == null) return;
    const drv = v.driver;
    v.driver = null; v.ctrl.throttle = 0; v.ctrl.handbrake = true;
    const outs = [drv, ...this.crew];
    this.crew = [];
    outs.forEach((c, i) => {
      const [x, z] = v.doorPos(i % 2 ? -1 : 1);
      c.vehicle = null; c.hidden = false; c.pose.state = 'stand';
      c.x = x + rand(-0.5, 0.5); c.z = z + rand(-0.5, 0.5); c.y = Math.max(0, G.map.groundY(c.x, c.z));
      c.brain = new CopBrain(c, this);
      if (!G.npc.chars.includes(c)) G.npc.add(c);
      this.onFoot.push(c);
    });
  }
  alive() {
    const vAlive = this.v && !this.v.destroyed && !this.v.removed;
    return vAlive || this.onFoot.some((c) => !c.dead);
  }
}

export class Police {
  constructor() {
    this.stars = 0; this.heat = 0;
    this.lastSeen = 0; this.lastX = 0; this.lastZ = 0;
    this.units = [];
    this.spawnT = 0;
    this.patrols = [];
    this.copKills = 0;
    this.playerArmedHostile = false;
    this.flash = false;
    this.wheelieWarn = 0;
    this.zone = null; this.desc = ''; this.disguised = false; this.susp = 0; this.record = null; this.gunT = 0; this.eyeT = 0;
    bus.on('npcKilled', (c, from) => {
      if (!from || !from.isPlayer || c.noCrime || c.hush && !G.attach.seen(c)) return; // (hush: a suppressor, and nobody saw it) noCrime: private security on private land (Ironveil)
      if (c.isCop) { this.copKills++; this.crime('killCop'); }
      else this.crime('kill', c.x, c.z);
    });
    bus.on('gunshot', (shooter, x, z, wid, quiet) => { if (shooter && shooter.isPlayer && wid !== 'fist' && !(quiet && !this.copNear(x, z, 14)) && !G.nit.practice(x, z)) this.crime('shoot', x, z); });
    bus.on('carjack', (v, drv) => { if (drv.isCop) this.crime('stealCop'); else this.crime('carjack', v.x, v.z); });
    bus.on('enterVehicle', (v) => { if (v.police) this.crime('stealCop'); });
    bus.on('hitChar', (c, dmg, from) => { if (from && from.isPlayer && c.isCop && !(c.hush && c.dead && !G.attach.seen(c))) this.crime('assaultCop'); });
    bus.on('vcollide', (a, b) => {
      const pv = G.player.vehicle;
      if (pv && ((a === pv && b.police) || (b === pv && a.police))) this.crime('ramCop');
    });
    bus.on('playerWasted', (revived) => { if (!revived) this.clear(); }); // a heist life spent: the cops are still out there
    bus.on('playerBusted', () => this.clear());
  }

  // witnesses: any cop within r with line of sight
  copNear(x, z, r) {
    for (const c of G.npc.chars) {
      if (!c.isCop || c.dead) continue;
      if (dist2(c.x, c.z, x, z) < r * r) return c;
    }
    if (G.net && G.net.ultraClient) for (const c of G.net.npcChars) if (c.isCop && !c.dead && dist2(c.x, c.z, x, z) < r * r) return c;
    return null;
  }

  // during a heist the cops only come when the job calls them (set(): loud approaches, alarms, escapes). Crimes on
  // the way don't raise your wanted level, except on the Store Spree, where the heat is the point
  heistLock() {
    const J = G.heists && G.heists.job;
    if (J) return J.kind !== 'spree';
    const a = G.missions && G.missions.active;
    return !!((G.margin && G.margin.run) || (G.cold && G.cold.quiet) || (G.express && G.express.quiet) || (G.auction && G.auction.run) || (G.meeting && G.meeting.run) || (G.islandRaid && G.islandRaid.run) || (G.secVan && G.secVan.run) || (G.bunker && G.bunker.run) || (G.miaheist && G.miaheist.run) || (G.endRoad && G.endRoad.run) || (G.aitakedown && G.aitakedown.run) || (a && a.def && a.def.mil !== undefined));
  }
  crime(kind, x, z) {
    const P = G.player.char;
    if (this.heistLock()) { if (this.stars > 0) this.spotted(P.x, P.z); return; }
    if (x === undefined) { x = P.x; z = P.z; }
    const witness = this.copNear(x, z, 70);
    switch (kind) {
      case 'shoot': if (witness) this.atLeast(1); else this.heat += 0.5; this.playerArmedHostile = true; break;
      case 'kill': this.atLeast(witness ? 2 : 1); break;
      case 'killCop': this.atLeast(2); if (this.copKills % 4 === 0) this.add(1); break;
      case 'assaultCop': this.atLeast(1); this.playerArmedHostile = true; break;
      case 'ramCop': this.atLeast(1); break;
      case 'carjack': if (witness || chance(0.25)) this.atLeast(1); break;
      case 'stealCop': this.atLeast(2); break;
      case 'trick': if (witness) { this.atLeast(1); if (this.stars >= 1) this.heat += 1; } break;
      case 'robStart': this.atLeast(1); break;
      case 'robShop': this.atLeast(2); break;
      case 'robJewel': this.atLeast(3); break;
      case 'robTeller': this.atLeast(3); break;
      case 'robVault': this.atLeast(4); break;
      case 'robBigVault': this.atLeast(5); break;
      case 'explode': this.atLeast(2); break;
      case 'trespass': this.atLeast(2); break;
      case 'mission': break;
    }
    if (this.heat >= 6 && this.stars > 0 && this.stars < 6) { this.heat = 0; this.add(1); }
  }
  atLeast(n) { if (this.stars < n) this.set(n); else this.spotted(G.player.char.x, G.player.char.z); }
  add(n) { this.set(Math.min(6, this.stars + n)); }
  set(n) {
    n = clamp(n, 0, 6);
    if (G.save.data.settings.noCops && n > 0) return;
    const prev = this.stars;
    this.stars = n;
    if (n > 0) this.spotted(G.player.char.x, G.player.char.z);
    if (n > prev) { bus.emit('wantedUp', n); bus.emit('sound', 'wanted'); }
    if (n === 6 && prev < 6) G.ui.toast('🚁 6 STARS — the army is coming. Tanks and helicopters inbound!');
    bus.emit('wanted', n);
  }
  clear() {
    this.zone = null; this.disguised = false; this.susp = 0; this.record = null;
    this.stars = 0; this.heat = 0; this.playerArmedHostile = false; this.copKills = 0;
    bus.emit('wanted', 0);
  }
  // somebody saw you (or you did something they can't miss): they know where you are, what you look like and what you drive
  spotted(x, z) {
    this.lastSeen = G.t; this.lastX = x; this.lastZ = z; this.susp = 0;
    if (!this.stars) return;
    const at = this.here();
    if (this.zone && at !== this.zone) G.ui.toast(`The chase carries on into ${PRECINCTS[at].name}`, 2600);
    this.zone = at; this.desc = this.appearance(); this.disguised = false;
    const v = G.player.vehicle; if (v) v.known = { zone: at, t: G.t + 300 };
  }
  // the precinct you're in (indoors: the one you came in from)
  here() { const c = G.player.char; if (c.x < 4500) this._here = precinctAt(c.x, c.z); return this._here || 'central'; }
  zoneName(z = this.zone) { return z && PRECINCTS[z] ? PRECINCTS[z].name : ''; }
  appearance() { const c = G.player.char; return [c.model, c.hat || '', (c.paint || []).map((v) => v.toFixed(2)), (c.paint2 || []).map((v) => v.toFixed(2)), (c.fits || []).map((f) => f.key)].join('|'); }
  get searching() { return this.stars > 0 && G.t - this.lastSeen > 2.5; }
  gunOut() { const P = G.player; return P.isGun() && (!P.char.vehicle || P.aiming) && !P.char.pose.activity; }
  carKnown(v = G.player.vehicle, z = this.zone) { return !!(v && v.known && v.known.zone === z && v.known.t > G.t); }
  // from how far a cop who has lost you would pick you out again
  reach() {
    const P = G.player, v = P.vehicle;
    let r = v ? (this.disguised ? 7 : 20) : this.disguised ? 7 : 46;
    if (!v && !this.disguised && P.char.hat && /ski|helmet/.test(P.char.hat)) r = 60; // (nobody misses a ski mask)
    if (this.carKnown()) r = 75;
    if (this.gunOut()) r = Math.max(r, 60);
    if (!v && Math.hypot(P.char.vx, P.char.vz) > 4) r *= 1.3;
    return r;
  }
  // a cop has you in view from d metres away. In a chase that's all it takes; once they've lost you they have to
  // recognise you first
  notice(d, w = 0.4) {
    const pc = G.player.char;
    if (!this.stars) return false;
    if (!this.searching) { this.spotted(pc.x, pc.z); return true; }
    const r = this.reach();
    if (d > r) return false;
    this.susp += w * (1.7 - d / r);
    if (this.susp < 0.8) return false;
    this.spotted(pc.x, pc.z);
    return true;
  }
  // new hat, new shirt: if nobody saw it happen they're looking for the wrong person
  lookChanged() {
    const other = this.appearance() !== this.desc;
    if (this.stars && this.searching) { const was = this.disguised; this.disguised = other; this.susp = 0; if (other && !was) G.ui.toast('They\'re looking for somebody who doesn\'t look like you', 3000); }
    else if (this.record && other) { this.record = null; }
  }
  // out of the precinct, out of sight: over. But the ones you ran from remember you for a few minutes
  slip() {
    const from = this.zone, rec = { zone: from, desc: this.desc, stars: this.stars, until: G.t + 240, told: false }, v = G.player.vehicle;
    this.clear(); this.record = rec; void v;
    G.ui.toast(`You got out of ${this.zoneName(from)}. Nobody is looking for you here`, 4200);
    bus.emit('lostCops');
  }

  searchTime() { return (9 + this.stars * 4) * (this.disguised ? 0.5 : 1); }

  // ------------------------------------------------------------ spawning
  roadSpot(minD, maxD, anchor) {
    const m = G.map, P = anchor || G.player.char;
    const mine = !anchor || anchor === G.player.char ? this.zone : null; // they come from inside the precinct
    for (let i = 0; i < 40; i++) {
      const e = m.edges[(Math.random() * m.edges.length) | 0];
      const t = rand(6, Math.max(7, e.len - 6));
      const fwd = chance(0.5);
      const L = laneLine(e, fwd, 0);
      const x = L.sx + L.dx * t, z = L.sz + L.dz * t;
      const d = Math.hypot(x - P.x, z - P.z);
      if (d < minD || d > maxD || !m.onLand(x, z) || (mine && i < 25 && precinctAt(x, z) !== mine)) continue;
      if (G.vehicles.near(x, z, 7, tmp).length) continue;
      return { x, z, yaw: Math.atan2(L.dx, L.dz), e, fwd, t };
    }
    return null;
  }

  makeCop(model, x, z) {
    const c = new Character(model, x, z, 0);
    c.isCop = true; c.keep = false; c.noCash = true;
    if (model === 'swat') { c.health = 150; c.armor = 50; }
    return c;
  }

  spawnUnit(kind, target = LOCAL) {
    if (kind === 'heli') {
      const P = target.char, a = rand(0, 6.28);
      const v = G.vehicles.spawn('heli', P.x + Math.cos(a) * 160, P.z + Math.sin(a) * 160, 0);
      v.y = 50; v.keep = true;
      const u = new Unit('heli', v, []);
      u.target = target;
      v.brain = new HeliBrain(v, u);
      this.units.push(u);
      return u;
    }
    const s = this.roadSpot(kind === 'tank' ? 120 : 85, kind === 'tank' ? 220 : 170, target.char);
    if (!s) return null;
    const type = kind === 'car' ? 'police' : kind === 'bike' ? 'policebike' : kind === 'swat' ? 'swatvan' : 'tank';
    const v = G.vehicles.spawn(type, s.x, s.z, s.yaw);
    v.keep = true; v.siren = true;
    const drv = this.makeCop(kind === 'swat' || kind === 'tank' ? 'swat' : 'cop', s.x, s.z);
    drv.vehicle = v; v.driver = drv;
    const crew = [];
    const nCrew = kind === 'car' ? 1 : kind === 'swat' ? 3 : 0;
    for (let i = 0; i < nCrew; i++) { const c = this.makeCop(kind === 'swat' ? 'swat' : 'cop', s.x, s.z); c.vehicle = v; c.hidden = true; crew.push(c); }
    const u = new Unit(kind, v, crew);
    u.target = target;
    drv.brain = kind === 'tank' ? new TankBrain(drv, v, u) : new CopDriverBrain(drv, v, u);
    G.npc.add(drv);
    v.vx = Math.sin(s.yaw) * 10; v.vz = Math.cos(s.yaw) * 10;
    this.units.push(u);
    return u;
  }

  // Ultra: backup calls, roadblocks ahead of the suspect
  ultraTactics(dt) {
    const pc = G.player.char;
    this.backupT = (this.backupT || 12) - dt;
    if (this.backupT <= 0) {
      this.backupT = 18;
      const plan = PLAN[this.stars];
      const extra = this.units.filter((u) => u.backup && u.alive()).length;
      if (G.t - this.lastSeen < 6 && extra < 2) { const u = this.spawnUnit('car'); if (u) { u.backup = true; G.ui.toast('📻 "All units, requesting backup!"'); } }
      void plan;
    }
    this.blockT = (this.blockT || 20) - dt;
    if (this.stars >= 3 && this.blockT <= 0 && pc.vehicle && Math.abs(pc.vehicle.speed) > 8) {
      this.blockT = 45;
      this.roadblock(pc.vehicle);
    }
  }
  roadblock(v) {
    const m = G.map;
    const r = m.nearestRoad(v.x, v.z);
    if (!r) return;
    const e = r.edge;
    const fwd = Math.sin(v.yaw) * e.dx + Math.cos(v.yaw) * e.dz > 0;
    // walk ahead along the route ~140 m
    let node = m.nodes[fwd ? e.b : e.a], prev = e, dirx = fwd ? e.dx : -e.dx, dirz = fwd ? e.dz : -e.dz, travelled = fwd ? e.len - r.t : r.t;
    while (travelled < 120) {
      const next = node.edges.map((id) => m.edges[id]).find((x) => x !== prev && Math.abs((x.a === node.id ? x.dx : -x.dx) * dirx + (x.a === node.id ? x.dz : -x.dz) * dirz) > 0.9);
      if (!next) break;
      const f2 = next.a === node.id;
      travelled += next.len; prev = next; node = m.nodes[f2 ? next.b : next.a]; dirx = f2 ? next.dx : -next.dx; dirz = f2 ? next.dz : -next.dz;
    }
    const back = Math.min(travelled - 100, prev.len - 15);
    const bx = node.x - dirx * Math.max(15, back), bz = node.z - dirz * Math.max(15, back);
    if (!m.onLand(bx, bz) || Math.hypot(bx - v.x, bz - v.z) < 70) return;
    const px = -dirz, pz = dirx;
    const crew = [];
    for (const s2 of [-1, 1]) {
      const cx = bx + px * s2 * prev.w * 0.22, cz = bz + pz * s2 * prev.w * 0.22;
      const car = G.vehicles.spawn('police', cx, cz, Math.atan2(px, pz) + (s2 > 0 ? 0 : Math.PI));
      car.keep = true; car.siren = true; car.ctrl.handbrake = true;
      const u = new Unit('car', car, []);
      u.noDismount = true;
      for (let k = 0; k < 2; k++) {
        const c = this.makeCop('cop', cx - dirx * 3 + px * k, cz - dirz * 3 + pz * k);
        c.brain = new CopBrain(c, u); G.npc.add(c); u.onFoot.push(c); crew.push(c);
      }
      this.units.push(u);
    }
    G.ui.toast('🚧 Roadblock ahead!');
  }

  spawnPatrol() {
    const s = this.roadSpot(120, 210);
    if (!s) return;
    const v = G.vehicles.spawn(chance(0.25) ? 'policebike' : 'police', s.x, s.z, s.yaw);
    v.patrol = true;
    const c = this.makeCop('cop', s.x, s.z);
    c.vehicle = v; v.driver = c;
    c.brain = new PatrolBrain(c, v, s.e, s.fwd, s.t);
    G.npc.add(c);
    this.patrols.push(v);
  }

  // cops from something that happened in the street (streetlife.js): back on patrol...
  onPatrol(v, c) {
    const r = G.map.nearestRoad(v.x, v.z), e = r.edge, fwd = Math.sin(v.yaw) * e.dx + Math.cos(v.yaw) * e.dz > 0; c.brain = new PatrolBrain(c, v, e, fwd, fwd ? r.t : e.len - r.t);
    v.brain = c.brain; v.patrol = true; v.keep = c.keep = false; v.siren = v.lights = false; v.ctrl.handbrake = false; this.patrols.push(v);
  }
  // ...or done with that and looking at you
  alert(v, cops) { const u = new Unit('car', v, []); u.target = LOCAL; v.keep = true; v.lights = false; for (const c of cops) { c.keep = false; c.brain = new CopBrain(c, u); u.onFoot.push(c); } this.units.push(u); }

  // not wanted, but a cop might still take an interest: a gun in your hand, or back where you ran from looking the same
  onlookers(dt) {
    if ((this.eyeT -= dt) > 0) return;
    this.eyeT = 0.4;
    const pc = G.player.char, R = this.record;
    if (R && G.t > R.until) this.record = null;
    if (G.player.interior || G.player.state !== 'alive' || (G.cutscene && G.cutscene.active) || this.heistLock() || G.save.data.settings.noCops) { this.gunT = 0; return; }
    const gun = this.gunOut() && !pc.vehicle, back = R && this.here() === R.zone;
    if (back && !R.told) { R.told = true; G.ui.toast(`${this.zoneName(R.zone)} police still have your description. A new hat or another car helps`, 4600); }
    const w = (gun || back) && this.copNear(pc.x, pc.z, gun ? 26 : 32);
    if (!w || !los(w.x, w.y + 1.5, w.z, pc.x, pc.y + 1.2, pc.z)) { this.gunT = Math.max(0, this.gunT - 0.4); this.susp = Math.max(0, this.susp - 0.1); return; }
    if (back && (this.carKnown(pc.vehicle, R.zone) || (!pc.vehicle && this.appearance() === R.desc))) {
      this.susp += 0.35;
      if (this.susp > 1) { const n = Math.max(1, R.stars - 1); this.record = null; this.susp = 0; G.ui.toast('A cop recognised you', 2600); this.atLeast(n); return; }
    }
    if (gun) {
      this.gunT += 0.4;
      if (this.gunT > 0.8 && !this.gunSaid) { this.gunSaid = true; G.ui.speech(w, pick(['Hey! Put that gun away!', 'Gun! Put it down, now!', 'Drop the weapon!'])); }
      if (this.gunT > 3.6) { this.gunT = 0; this.gunSaid = false; this.playerArmedHostile = true; this.atLeast(1); }
    } else if (this.gunT <= 0) this.gunSaid = false;
  }

  update(dt) {
    const P = G.player;
    const pc = P.char;
    // lose the cops: stay out of sight long enough
    if (this.stars > 0) {
      const since = G.t - this.lastSeen;
      this.flash = since > 2.5; this.susp = Math.max(0, this.susp - dt * 0.12);
      if (this.flash && this.zone && pc.x < 4500 && this.here() !== this.zone) this.slip();
      else if (since > this.searchTime()) { G.ui.toast('⭐ You lost the cops'); this.clear(); bus.emit('lostCops'); }
      this.heat = Math.max(0, this.heat - dt * 0.05);
    } else { this.flash = false; this.onlookers(dt); }
    // cops notice wheelies / stoppies
    if (P.trick && (P.trick.kind === 'WHEELIE' || P.trick.kind === 'STOPPIE') && P.trick.t > 1.0) {
      this.wheelieWarn -= dt;
      const w = this.copNear(pc.x, pc.z, 65);
      if (w && this.wheelieWarn <= 0 && los(w.x, w.y + 1.5, w.z, pc.x, pc.y + 1, pc.z)) {
        this.wheelieWarn = 4;
        const patrol = G.R.ultra && !this.stars && w.vehicle && w.brain instanceof PatrolBrain ? w.brain : null;
        if (patrol && !patrol.follow) {
          // Ultra: the patrol lights up and follows you. Stop for a ticket, or run and they call backup.
          patrol.follow = { t: 0, stopT: 0 };
          G.ui.toast('🚔 A patrol car is pulling you over — stop for a ticket, or run');
          bus.emit('sound', 'wanted');
        } else if (patrol && patrol.follow) patrol.follow.angry = true;
        else { if (!this.stars) G.ui.toast('🚨 A cop saw your ' + P.trick.kind.toLowerCase() + '!'); this.crime('trick'); }
      }
    }
    // keep the right number of units for the star level
    this.units = this.units.filter((u) => {
      if (u.alive()) return true;
      return false;
    });
    if (G.net && G.net.ultraClient) { this.flash = this.stars > 0 && G.t - this.lastSeen > 2.5; return; } // the host runs the cops
    this.spawnT -= dt;
    if (this.spawnT <= 0) {
      this.spawnT = 1.5;
      const targets = [LOCAL];
      if (G.net && G.net.isAuthority) for (const r of G.net.remotes.values()) if (r.stars > 0) targets.push(remoteTarget(r));
      for (const T of targets) {
        const plan = PLAN[T.stars];
        if (!plan || !T.alive) continue;
        const count = (k) => this.units.filter((u) => u.kind === k && tgt(u) === T && u.alive()).length;
        for (const k of ['car', 'bike', 'swat', 'heli', 'tank']) {
          const want = { car: plan.cars, bike: plan.bikes, swat: plan.swat, heli: plan.heli, tank: plan.tank }[k];
          if (count(k) < want) { this.spawnUnit(k, T); break; }
        }
      }
      // patrols
      this.patrols = this.patrols.filter((v) => !v.removed && !v.destroyed);
      if (!this.stars && this.patrols.length < 3) this.spawnPatrol();
      // when the heat is off, units drive away and get cleaned up when far
      {
        for (const u of this.units) {
          if (tgt(u).stars) continue;
          for (const c of u.onFoot) { if (!c.dead && c.brain instanceof CopBrain) { const v = u.v; if (v && !v.destroyed && !v.driver) { c.vehicle = v; v.driver = c; c.hidden = true; c.brain = new CopDriverBrain(c, v, u); } } }
        }
      }
      // cleanup far units
      for (const u of this.units) {
        const v = u.v;
        const far = v && (G.nearestPlayerD2 ? G.nearestPlayerD2(v.x, v.z) : dist2(v.x, v.z, pc.x, pc.z)) > 260 * 260;
        if (far && (!tgt(u).stars || v.destroyed)) {
          if (v.driver) G.npc.remove(v.driver);
          for (const c of u.crew) G.npc.remove(c);
          for (const c of u.onFoot) G.npc.remove(c);
          G.vehicles.remove(v);
          u.dead = true;
        }
      }
      this.units = this.units.filter((u) => !u.dead);
      for (const c of G.npc.chars) if (c.isCop && !c.vehicle && !this.stars && dist2(c.x, c.z, pc.x, pc.z) > 150 * 150) G.npc.remove(c);
    }
    if (G.R.ultra && this.stars) this.ultraTactics(dt);
    // helicopter brains (no driver character)
    for (const u of this.units) if (u.kind === 'heli' && u.v.brain) u.v.brain.update(dt);
  }
}

// patrol car: normal traffic driving, but it notices crime
class PatrolBrain extends DriverBrain {
  constructor(c, v, e, fwd, t) { super(c, v, e, fwd, t); this.cop = new CopDriverBrain(c, v, null); }
  update(dt) {
    const pol = G.police, pc = G.player.char;
    if (this.follow && !pol.stars) return this.updateFollow(dt);
    let join = pol.stars > 0 && dist2(this.v.x, this.v.z, G.player.x, G.player.z) < 160 * 160;
    if (join && !this.unit) {
      // a patrol only joins the chase if it actually sees you
      this.seeT = (this.seeT || 0) - dt;
      if (this.seeT <= 0) { this.seeT = 0.5; this.sawYou = dist2(this.v.x, this.v.z, pc.x, pc.z) < 70 * 70 && los(this.v.x, this.v.y + 1.5, this.v.z, pc.x, pc.y + 1, pc.z) && pol.notice(dist(this.v.x, this.v.z, pc.x, pc.z), 0.5); }
      join = this.sawYou;
      if (join) G.ui.toast('A patrol car joined the chase');
    }
    if (join) {
      if (!this.unit) { this.unit = new Unit('car', this.v, []); this.cop.unit = this.unit; G.police.units.push(this.unit); }
      this.cop.update(dt);
      return;
    }
    this.v.siren = false;
    super.update(dt);
  }

  // pulled you over for a wheelie: follow at a distance, give a ticket if you stop
  updateFollow(dt) {
    const f = this.follow, v = this.v, c = this.char, P = G.player, pc = P.char;
    f.t += dt;
    v.siren = true; v.static = false;
    const tgt = pc.vehicle || pc;
    const d = Math.hypot(tgt.x - v.x, tgt.z - v.z);
    const pspeed = pc.vehicle ? Math.abs(pc.vehicle.speed) : Math.hypot(pc.vx, pc.vz);
    if (f.angry || d > 85 || (P.trick && P.trick.t > 0.8 && f.t > 2) || (pspeed > 6 && f.t > 12)) {
      // they ran: one star and a backup call
      this.follow = null;
      G.police.crime('trick', pc.x, pc.z);
      G.police.atLeast(1);
      const u = G.police.spawnUnit('car'); if (u) u.backup = true;
      G.ui.toast('📻 "Suspect is fleeing, requesting backup!"');
      return;
    }
    if (f.ticket) { // walking over / back
      if (f.ticket.done) { if (Math.hypot(c.x - v.x, c.z - v.z) < 3) { c.vehicle = v; v.driver = c; c.hidden = true; c.pose.state = 'sit'; this.follow = null; v.siren = false; } else { const dx = v.x - c.x, dz = v.z - c.z, l = Math.hypot(dx, dz); c.physics(dt, dx / l * 2, dz / l * 2); c.yaw = Math.atan2(dx, dz); } return; }
      const dx = pc.x - c.x, dz = pc.z - c.z, l = Math.hypot(dx, dz);
      c.yaw = Math.atan2(dx, dz);
      if (l > 2) c.physics(dt, dx / l * 1.8, dz / l * 1.8);
      else if (!f.ticket.given) {
        f.ticket.given = true;
        G.ui.speech(c, 'Wheelies on a public road? That\'s a $150 ticket. Drive safe.');
        G.save.addMoney(-150);
        G.ui.toast('🧾 Ticket: -$150');
        setTimeout(() => { if (this.follow) this.follow.ticket.done = true; }, 3000);
      }
      return;
    }
    // shadow the player; when they've stopped, get out
    const want = Math.atan2(tgt.x - v.x, tgt.z - v.z);
    v.ctrl.steer = clamp(-angDiff(want, v.yaw) * 2.2, -1, 1);
    v.ctrl.throttle = clamp((d - 14) * 0.15, -1, 1);
    v.ctrl.handbrake = false;
    if (pspeed < 1.5 && d < 30) f.stopT += dt; else f.stopT = 0;
    if (f.stopT > 1.5 && Math.abs(v.speed) < 1) {
      v.driver = null; c.vehicle = null; c.hidden = false; c.pose.state = 'stand'; c.pose.sitBlend = 1;
      const [x, z] = v.doorPos(1); c.x = x; c.z = z; c.y = Math.max(0, G.map.groundY(x, z));
      v.ctrl.throttle = 0; v.ctrl.handbrake = true;
      f.ticket = { given: false, done: false };
    }
  }
}
