// What the later Equalix missions share (cold.js, express.js): people who come after you, targets you can shoot, somebody
// talking in your ear while you're busy, the road to somewhere with cars full of agents on it, and Jeffery in the seat
// beside you. A mission has one `run` at a time; everything it puts into the world goes on a list and is gone at the end.
import { G, bus, dist, rand, clamp, angDiff } from './game.js';
import { Character } from './characters.js';
import { placePassenger } from './crew.js';
import { ChaseBrain } from './aitakedown.js';

const J = 'Jeffery Equalix';
export const los = (ax, ay, az, bx, by, bz) => { const dx = bx - ax, dy = by - ay, dz = bz - az, l = Math.hypot(dx, dy, dz) || 1; return G.city.raycast(ax, ay, az, dx / l, dy / l, dz / l, l) >= l - 0.6; };

// ---------------------------------------------------------------- ways to walk through a room full of things: a grid of
// one-metre squares over it, the shortest way from here to there, with the corners cut
export class Grid {
  constructor(x0, z0, x1, z1, s = 1, r = 0.42) { Object.assign(this, { x0, z0, s, r, w: Math.ceil((x1 - x0) / s), h: Math.ceil((z1 - z0) / s) }); this.scan(); }
  scan() { const o = { x: 0, z: 0, nx: 0, nz: 0, hit: 0 }, n = this.w * this.h; this.no = new Uint8Array(n); for (let i = 0; i < n; i++) { const [x, z] = this.at(i); this.no[i] = G.city.collideCircle(x, z, this.r, 0.05, o) ? 1 : 0; } }
  at(i) { return [this.x0 + (i % this.w + 0.5) * this.s, this.z0 + (Math.floor(i / this.w) + 0.5) * this.s]; }
  // the nearest free square
  id(x, z) { const a = clamp(Math.floor((x - this.x0) / this.s), 0, this.w - 1), b = clamp(Math.floor((z - this.z0) / this.s), 0, this.h - 1); for (let r = 0; r < 5; r++) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) { if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue; const p = a + i, q = b + j; if (p >= 0 && q >= 0 && p < this.w && q < this.h && !this.no[q * this.w + p]) return q * this.w + p; } return b * this.w + a; }
  clear(ax, az, bx, bz) { const l = Math.hypot(bx - ax, bz - az), n = Math.ceil(l / (this.s * 0.45)); for (let i = 1; i < n; i++) { const x = ax + (bx - ax) * i / n, z = az + (bz - az) * i / n, a = Math.floor((x - this.x0) / this.s), b = Math.floor((z - this.z0) / this.s); if (a < 0 || b < 0 || a >= this.w || b >= this.h || this.no[b * this.w + a]) return false; } return true; }
  path(ax, az, bx, bz) {
    if (this.clear(ax, az, bx, bz)) return [[bx, bz]]; const W = this.w, S = this.id(ax, az), E = this.id(bx, bz), g = new Float32Array(W * this.h).fill(1e9), from = new Int32Array(W * this.h).fill(-1), open = [S], ex = E % W, ez = Math.floor(E / W), f = (i) => g[i] + Math.hypot(i % W - ex, Math.floor(i / W) - ez); g[S] = 0;
    for (let guard = 0; open.length && guard < 4000; guard++) { let k = 0; for (let i = 1; i < open.length; i++) if (f(open[i]) < f(open[k])) k = i; const c = open.splice(k, 1)[0]; if (c === E) break; const cx = c % W, cz = Math.floor(c / W); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { if (!i && !j) continue; const x = cx + i, z = cz + j; if (x < 0 || z < 0 || x >= W || z >= this.h) continue; const n = z * W + x; if (this.no[n] || (i && j && (this.no[cz * W + x] || this.no[z * W + cx]))) continue; const d = g[c] + (i && j ? 1.414 : 1); if (d < g[n] - 1e-4) { if (g[n] === 1e9) open.push(n); g[n] = d; from[n] = c; } } }
    if (from[E] < 0) return [[bx, bz]]; const p = []; for (let i = E; i >= 0 && i !== S; i = from[i]) p.push(this.at(i)); p.reverse(); p[p.length - 1] = [bx, bz]; const out = []; let x = ax, z = az; for (let i = 0; i < p.length; i++) { if (i < p.length - 1 && this.clear(x, z, ...p[i + 1])) continue; out.push(p[i]); [x, z] = p[i]; } return out;
  }
}

// ---------------------------------------------------------------- a drive from here to there along the roads, as one long line
export class Route {
  constructor(ax, az, bx, bz) { const M = G.map, ids = M.findPath(M.nearestNode(ax, az), M.nearestNode(bx, bz)) || []; this.p = ids.map((i) => [M.nodes[i].x, M.nodes[i].z]); const L = this.L = [0]; for (let i = 1; i < this.p.length; i++) L.push(L[i - 1] + dist(...this.p[i], ...this.p[i - 1])); this.len = L[L.length - 1] || 0; }
  along(s) { const { p, L } = this; s = clamp(s, 0, this.len); let i = 1; while (i < p.length - 1 && L[i] < s) i++; const a = p[i - 1], b = p[i]; if (!a || !b) return null; const l = L[i] - L[i - 1] || 1, k = clamp((s - L[i - 1]) / l, 0, 1), x = a[0] + (b[0] - a[0]) * k, z = a[1] + (b[1] - a[1]) * k; return { x, z, dx: (b[0] - a[0]) / l, dz: (b[1] - a[1]) / l, end: Math.min(s - L[i - 1], L[i] - s) }; }
  where(x, z) { const { p, L } = this; let best = 0, bd = 1e9; for (let i = 1; i < p.length; i++) { const [ax, az] = p[i - 1], [bx, bz] = p[i], l = L[i] - L[i - 1] || 1, dx = (bx - ax) / l, dz = (bz - az) / l, t = clamp((x - ax) * dx + (z - az) * dz, 0, l), d = Math.hypot(ax + dx * t - x, az + dz * t - z); if (d < bd) { bd = d; best = L[i - 1] + t; } } return best; }
  // the right-hand lane there: [x, z, yaw]
  lane(s) { const a = this.along(s), e = G.map.nearestRoad(a.x, a.z).edge, o = Math.max(1.8, e.w / 4); return [a.x - a.dz * o, a.z + a.dx * o, Math.atan2(a.dx, a.dz)]; }
}

export class Op {
  constructor(scene) { this.scene = scene; this.run = null; }
  begin(o) { this.run = Object.assign({ chars: [], vehs: [], tgs: [], meshes: [], q: [], qt: 0, jobs: [], n: 0, t: 0, j: null, sq: null, mood: null, stage: '' }, o); return this.run; }
  gear(...w) { const inv = G.save.data.inv; for (const [id, m, r] of w.length ? w : [['smg', 30, 210], ['pistol', 12, 60]]) { const q = inv.weapons[id] = inv.weapons[id] || { mag: m, reserve: 0 }; q.mag = Math.max(q.mag, m); q.reserve = Math.max(q.reserve, r); } G.player.char.armor = 100; bus.emit('invChanged'); G.save.dirty(); }
  arm(id = 'smg') { const P = G.player; if (!P.isGun()) P.equipped = id; P.char.weapon = P.equipped; bus.emit('invChanged'); }
  friend(look, voice, x = 0, z = 0) { const c = new Character(look.model, x, z, 0); Object.assign(c, { keep: true, noCash: true, invulnerable: true, mission: true, friendly: true, noCrime: true, voice, paint: look.paint, paint2: look.paint2, skin: look.skin, brain: null }); G.npc.add(c); this.run.chars.push(c); return c; }
  put(c, x, z, yaw, y) { Object.assign(c, { x, z, y: y === undefined ? Math.max(0, G.map.groundY(x, z)) : y, floorRef: null, yaw, hidden: false, vx: 0, vz: 0, vy: 0, sneaking: false, low: false }); const p = c.pose; p.state = 'stand'; p.sitBlend = 0; p.activity = null; p.aim = false; p.handsUp = false; p.rootPitch = p.rootRoll = p.rootY = 0; return c; }
  foe(model, look, x, z, yaw, o = {}) { const c = new Character(model, x, z, yaw); if (look) Object.assign(c, look); Object.assign(c, { hostile: true, mission: true, keep: true, noCash: true, noCrime: true, gun: o.gun || 'pistol', health: o.hp || 58, foe: true }); c.y = o.y === undefined ? Math.max(0, G.map.groundY(x, z)) : o.y; G.npc.add(c); this.run.chars.push(c); this.run.n++; return c; }
  clearFoes() { const r = this.run; r.chars = r.chars.filter((c) => { if (!c.foe) return true; if (!c.removed) G.npc.remove(c); return false; }); }
  target(o) { const t = Object.assign({ isTarget: true, assist: true, on: true, r: 0.6, x: 0, y: -99, z: 0 }, o); G.weapons.targets.push(t); this.run.tgs.push(t); return t; }
  own(m) { this.scene.add(m); this.run.meshes.push(m); return m; }
  // somebody talks while you're busy: ['j' | 'you' | a name, what they say, the pause after it]
  say(...L) { const r = this.run; if (!r) return; r.q = L.map((l) => (Array.isArray(l) ? l : ['j', l])); r.qt = 0; }
  more(...L) { const r = this.run; if (r) r.q.push(...L.map((l) => (Array.isArray(l) ? l : ['j', l]))); }
  later(s, fn) { if (this.run) this.run.jobs.push({ s, fn }); }
  chat(dt) {
    const r = this.run; for (const q of [...r.jobs]) if ((q.s -= dt) <= 0) { r.jobs.splice(r.jobs.indexOf(q), 1); q.fn(); if (this.run !== r) return; }
    if (!r.q.length || G.cutscene.active || (r.qt -= dt) > 0 || (G.voice && G.voice.busy())) return; const [w, l, g] = r.q.shift(); G.scenes.chatter(w === 'you' ? 'you' : w === 'j' ? J : w, l); r.qt = (g || 0.5) + (G.voice && G.voice.on ? 0.7 : 1 + l.length * 0.05);
  }
  // everything this run put into the world is gone again. keep: a car you may stay in
  wipe(keep) {
    const r = this.run; this.run = null; if (!r) return null; const pc = G.player.char; for (const t of r.tgs) { const i = G.weapons.targets.indexOf(t); if (i >= 0) G.weapons.targets.splice(i, 1); } for (const m of r.meshes) this.scene.remove(m);
    for (const id of ['jeffery', 'priya']) if (G.crew.get(id) && r.chars.includes(G.crew.get(id))) G.crew.remove(id, true); for (const v of r.vehs) if (v && !v.removed && !(keep && v === pc.vehicle)) { if (pc.vehicle === v) G.player.exitVehicle(false); G.vehicles.remove(v); } for (const c of r.chars) if (c && !c.removed) G.npc.remove(c); return r;
  }
  // -------------------------------------------------------------- cars full of people who want to talk to you
  hunt(R, s, o) { // o: { type, paint, who() -> [model, look], siren }
    const r = this.run, q = R.lane(clamp(s, 4, R.len - 4)), a = R.along(clamp(s, 4, R.len - 4)); if (!a) return null; const v = G.vehicles.spawn(o.type || 'suv', q[0], q[1], q[2], o.paint === undefined ? 0x0b0c10 : o.paint); v.keep = v.mission = true; v.siren = !!o.siren; v.vx = a.dx * 19; v.vz = a.dz * 19; v.speed = 19; v.hunter = true; r.vehs.push(v);
    const [m1, l1] = o.who(), [m2, l2] = o.who(), d = this.foe(m1, l1, q[0], q[1], q[2], { hp: 70 }), g = this.foe(m2, l2, q[0], q[1], q[2], { hp: 58, gun: 'smg' }); g.vehicle = v; g.hidden = true; d.vehicle = v; v.driver = d; d.brain = new ChaseBrain(this, d, v, g); return v;
  }
  dismount(b) { const r = this.run, v = b.v; if (!r || !r.sq) return; v.ctrl.throttle = 0; v.ctrl.handbrake = true; [b.char, b.gunner].forEach((c, i) => { if (!c || c.dead) return; const [x, z] = v.doorPos(i ? -1 : 1); this.put(c, x, z, v.yaw); c.vehicle = null; c.gun = i ? 'smg' : 'pistol'; r.sq.add(c); c.brain.st = 'open'; c.brain.t = 999; }); b.gunner = null; if (v.driver === b.char) v.driver = null; }
  hunters() { return this.run.vehs.filter((v) => v.hunter && !v.removed && !v.destroyed && v.driver && !v.driver.dead); }
  // Jeffery in the passenger seat, whatever you drive; on foot he stays by the car
  ride(car) {
    const r = this.run, j = r.j, pc = G.player.char, pv = pc.vehicle; if (G.crew.get('jeffery') === j) return dist(j.x, j.z, pc.x, pc.z) < 200; if (car && !car.removed && !car.destroyed) placePassenger(j, car, 0);
    if (pv) { G.crew.add('jeffery', j.model, { char: j }); j.brain.shootFrom = function () { this.char.pose.aim = false; this.char.weapon = null; }; if (pv === car) { j.rideIn = pv; j.seat = 0; } else j.rideIn = null; } return dist(j.x, j.z, pc.x, pc.z) < 200 || j.rideIn === car;
  }
  // the sky this scene was written for; null = whatever it was
  sky(type) { const w = G.weather; if (type) { if (this._sky === undefined) this._sky = w.forced || null; w.force(type); w.snap(); } else if (this._sky !== undefined) { w.force(this._sky); this._sky = undefined; } }
  turnTo(c, x, z, dt, k = 6) { c.yaw += angDiff(Math.atan2(x - c.x, z - c.z), c.yaw) * Math.min(1, dt * k); }
  shot(c, tx, ty, tz, o = {}) { const ox = c.x, oy = c.y + 1.4, oz = c.z, s = o.spread === undefined ? 1 : o.spread, ex = tx + rand(-s, s), ey = ty + rand(-0.3, 0.3), ez = tz + rand(-s, s), l = Math.hypot(ex - ox, ey - oy, ez - oz) || 1; G.weapons.fire(c, c.gun || 'pistol', ox + (ex - ox) / l * 0.6, oy, oz + (ez - oz) / l * 0.6, (ex - ox) / l, (ey - oy) / l, (ez - oz) / l, { dmgMul: o.dmg || 0.16 }); }
}
