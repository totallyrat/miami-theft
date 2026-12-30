// People who fight like they've done it before: they run from cover to cover, keep their heads down, come up, shoot a
// few times and go down again, and every so often one of them moves closer while the others keep you busy. Never more
// than a few of them shoot at the same time. Used in the Equalix story (margin.js, cold.js).
import { G, rand, clamp, angDiff } from './game.js';

const los = (ax, ay, az, bx, by, bz) => { const dx = bx - ax, dy = by - ay, dz = bz - az, l = Math.hypot(dx, dy, dz) || 1; return G.city.raycast(ax, ay, az, dx / l, dy / l, dz / l, l) >= l - 0.6; };

// o.spots: [{ x, z, dx, dz }] in world coordinates; dx, dz points from the spot at the thing you hide behind
// o.lanes(c, x, z): the way there as a list of [x, z] (without it they just go straight)
// o.dmg: how much their bullets hurt (1 = like yours) · o.max: how many shoot at the same time
export class Squad {
  constructor(o = {}) { Object.assign(this, { spots: [], dmg: 0.2, max: 3, near: 6, keen: 1 }, o); this.list = []; this.hot = 0; this.alert = true; }
  add(c, o) { c.brain = new SquadBrain(c, this, o); this.list.push(c); return c; }
  get left() { return this.list.filter((c) => !c.dead && !c.removed).length; }
  free(c) { for (const s of this.spots) if (s.c === c) s.c = null; }
}

export class SquadBrain {
  constructor(c, S, o = {}) { Object.assign(this, { char: c, S, spot: null, path: [], st: 'pick', t: 0, shots: 0, cd: 0, peeks: 0, stuck: 0, sees: false, seeT: rand(0, 0.3), hot: false, wait: 0, rush: false }, o); }
  onHurt() { if (this.st === 'peek' && Math.random() < 0.6) this.down(); }
  cool() { if (this.hot) { this.hot = false; this.S.hot--; } }
  down(t = rand(0.9, 2)) { this.cool(); this.st = 'hide'; this.t = t; }
  // the best free place that has something between it and you: closer than now, but not on top of you
  pick(px, pz) {
    const c = this.char, S = this.S; S.free(c); let best = null, bs = 1e9;
    for (const s of S.spots) {
      if (s.c && !s.c.dead && !s.c.removed) continue; const x = px - s.x, z = pz - s.z, d = Math.hypot(x, z); if (d < 3.2 || (x * s.dx + z * s.dz) / d < 0.25) continue;
      const mine = Math.hypot(s.x - c.x, s.z - c.z), sc = Math.abs(d - S.near) * 1.2 + mine * 0.8 + rand(0, 5) / S.keen; if (sc < bs) { bs = sc; best = s; }
    }
    if (best) best.c = c; this.spot = best; this.path = best ? (S.lanes ? S.lanes(c, best.x, best.z) : [[best.x, best.z]]) : []; this.st = best ? 'go' : 'open'; this.t = best ? 9 : rand(2, 4); this.stuck = 0;
  }
  shoot(pc, d, spread = 1.3) {
    const c = this.char, ox = c.x, oy = c.y + 1.45, oz = c.z, m = clamp(d / 14, 0.5, 1.3) * spread, ex = pc.x + rand(-m, m), ey = pc.y + (pc.sneaking ? 0.75 : 1.1) + rand(-0.25, 0.3), ez = pc.z + rand(-m, m), l = Math.hypot(ex - ox, ey - oy, ez - oz);
    G.weapons.fire(c, c.gun || 'pistol', ox + (ex - ox) / l * 0.6, oy, oz + (ez - oz) / l * 0.6, (ex - ox) / l, (ey - oy) / l, (ez - oz) / l, { dmgMul: this.S.dmg });
  }
  update(dt) {
    const c = this.char, S = this.S, P = G.player, pc = P.char; if (c.dead) { this.cool(); return; }
    c.weapon = c.gun || 'pistol'; c.sneaking = c.low = false;
    if (G.cutscene.active || P.state !== 'alive') { this.cool(); c.pose.aim = false; c.physics(dt, 0, 0); return; }
    if (this.wait > 0) { this.wait -= dt; c.physics(dt, 0, 0); return; }
    const T = this.target ? this.target() || pc : pc, dx = T.x - c.x, dz = T.z - c.z, d = Math.hypot(dx, dz) || 1, turn = (a, k = 9) => { c.yaw += angDiff(a, c.yaw) * Math.min(1, dt * k); };
    if ((this.seeT -= dt) <= 0) { this.seeT = 0.3; this.sees = d < 60 && Math.abs(T.y - c.y) < 9 && los(c.x, c.y + 1.5, c.z, T.x, T.y + (T.sneaking ? 0.85 : 1.25), T.z); }
    this.cd -= dt;
    if (this.rush && this.task) { if (this.task(this, dt)) return; }
    // you're right in front of them: forget the cover
    if (d < 3 && this.sees && this.st !== 'open') { this.st = 'open'; this.t = rand(1.2, 2.2); this.cool(); }
    if (this.st === 'pick') this.pick(T.x, T.z);
    if (this.st === 'go') {
      const w = this.path[0]; this.t -= dt; if (!w) { this.down(rand(0.3, 0.9)); return; }
      const ex = w[0] - c.x, ez = w[1] - c.z, e = Math.hypot(ex, ez); if (e < 0.4 || this.t < 0) { this.path.shift(); return; }
      const sp = 4.6; c.physics(dt, ex / e * sp, ez / e * sp, 10); if (Math.hypot(c.vx, c.vz) < 0.9 && (this.stuck += dt) > 0.7) { this.stuck = 0; this.path.shift(); if (!this.path.length) { this.st = 'open'; this.t = 2; } }
      const aim = this.sees && d < 13; c.pose.aim = aim; turn(aim ? Math.atan2(dx, dz) : Math.atan2(ex, ez)); if (aim && this.cd <= 0 && S.hot < S.max) { this.cd = rand(0.5, 0.9); this.shoot(T, d, 1.9); } return;
    }
    if (this.st === 'hide') {
      c.sneaking = c.low = true; c.pose.aim = false; c.physics(dt, 0, 0); turn(Math.atan2(dx, dz), 6); this.t -= dt; const s = this.spot;
      if (s && ((T.x - s.x) * s.dx + (T.z - s.z) * s.dz) / d < 0.1) { this.st = 'pick'; return; } // (you've come round the side)
      if (this.t <= 0) { if (this.peeks >= 2 + (Math.random() * 2 | 0)) { this.peeks = 0; this.st = 'pick'; } else if (S.hot < S.max) { S.hot++; this.hot = true; this.st = 'peek'; this.t = rand(1.4, 2.3); this.shots = 2 + (Math.random() * 3 | 0); this.cd = rand(0.35, 0.6); this.peeks++; } else this.t = rand(0.3, 0.8); }
      return;
    }
    if (this.st === 'peek') {
      this.t -= dt; c.pose.aim = true; c.physics(dt, 0, 0); turn(Math.atan2(dx, dz), 12); if (this.cd <= 0 && this.sees) { this.cd = c.gun === 'smg' ? 0.16 : rand(0.3, 0.5); this.shoot(T, d); if (--this.shots <= 0) this.down(); }
      if (this.t <= 0) { if (!this.sees) this.peeks = 9; this.down(this.sees ? undefined : 0.2); } return;
    }
    // out in the open: keep moving sideways, a shot now and then
    this.t -= dt; c.pose.aim = this.sees; turn(Math.atan2(dx, dz)); this.sd = this.sd || (Math.random() < 0.5 ? 1 : -1); if (Math.random() < dt * 0.5) this.sd = -this.sd;
    const w = !this.sees ? 1 : d > 12 ? 0.7 : d < 5 ? -0.7 : 0, k = this.sees ? 0.6 * this.sd : 0; c.physics(dt, (dx / d * w - dz / d * k) * 3.4, (dz / d * w + dx / d * k) * 3.4);
    if (this.cd <= 0 && this.sees && S.hot < S.max) { this.cd = rand(0.45, 0.95); this.shoot(T, d); } if (this.t <= 0) this.st = 'pick';
  }
}
