// Boats you can walk on. Every boat has a deck plan in its own coordinates (x: + is port, z: + is the bow, y 0 the
// waterline): floors to stand on, things in the way, seats, the wheel, places to dive from. Someone aboard carries
// `deck` = { v, x, y, z, yaw }: their spot on the boat. They walk in the boat's frame and the boat takes them along,
// whoever is at the wheel. F next to a boat climbs aboard, F at the wheel drives, F while driving gets you up again.
// Online your boat stays in the world while you walk around on it, and friends stand and sit on it with you.
import * as THREE from './three.js';
import { G, bus, clamp, angDiff, smooth } from './game.js';

const PI = Math.PI;
// floors: [z0, z1, half width at z0, at z1, y at z0, y at z1, x centre, ceiling]
// walls:  [x0, x1, z0, z1, y0, y1]
// seats:  [x, floor y, z, yaw, label?]   ('lie' as the label = a sunbed)
// ladders: [x, z, y0, y1, x at the top, z at the top]
export const DECKS = {
  skiff: {
    helm: [0, 0.24, -0.72], floors: [[-2.35, 0.95, 0.86, 0.86, 0.24, 0.24], [0.95, 2.35, 0.84, 0.42, 0.56, 0.62]],
    walls: [[-0.4, 0.4, -0.25, 0.4, 0.2, 1.3], [-0.44, 0.44, -1.05, -0.55, 0.2, 0.76]],
    seats: [[0, 0.32, -0.8, 0], [0.4, 0.2, 1.2, 0]], cooler: 12,
  },
  speedboat: {
    helm: [0.52, 0.36, -1.0], floors: [[-3.2, 0.75, 1.02, 1.08, 0.36, 0.36], [0.6, 1.25, 0.26, 0.26, 0.36, 0.95, -0.09], [1.25, 3.3, 0.92, 0.36, 0.98, 1.04], [-4.5, -3.85, 1.0, 1.0, 0.18, 0.18], [-3.95, -3.1, 0.24, 0.24, 0.18, 0.36, -0.86]],
    walls: [[0.18, 0.98, -0.55, 0.62, 0.3, 1.5], [-0.98, -0.36, -0.55, 0.62, 0.3, 1.5], [-0.6, 1.1, -3.3, -2.86, 0.3, 1.2]],
    seats: [[0.52, 0.36, -1.32, 0], [-0.62, 0.36, -1.32, 0], [0.7, 0.36, -2.72, 0], [0, 0.36, -2.72, 0]], cooler: 10,
  },
  sportfish: {
    helm: [0, 3.02, -0.86], helmTop: true,
    floors: [[-5.6, -2.5, 1.55, 1.6, 0.6, 0.6], [-6.4, -5.7, 1.5, 1.5, 0.1, 0.1], [2.9, 5.2, 1.4, 0.55, 1.5, 1.9], [-2.6, 1.0, 1.36, 1.3, 3.02, 3.02]],
    walls: [[-1.62, 1.62, -2.46, 3.0, 0.5, 2.9], [-0.36, 0.36, -4.4, -3.75, 0.6, 1.9], [-0.8, 0.8, 0.4, 0.95, 3, 3.7], [-0.7, 0.7, -0.6, -0.08, 3, 3.5]],
    ladders: [[1.1, -2.72, 0.6, 3.02, 1.1, -2.2]], links: [[[1.35, 0.6, -2.7], [1.2, 1.55, 3.2], 'Go forward'], [[0.9, 0.6, -5.4], [0.9, 0.1, -6.0], 'Down to the swim step']],
    seats: [[0, 0.76, -4.05, PI], [-0.42, 3.0, -0.28, 0], [0.42, 3.0, -0.28, 0]], cooler: 30,
  },
};
// (a ship with a ramp and a car in it has a plan of its own: emperor.js)
export const planOf = (v) => v.plan || DECKS[v.type];
export const deckOf = (v) => (v && (v.kind === 'boat' || v.def.vtol) && !v.destroyed ? planOf(v) : null);

const _m = new THREE.Matrix4(), _i = new THREE.Matrix4(), _p = new THREE.Vector3(), _out = { y: 0, f: null };
const lerp = (a, b, t) => a + (b - a) * t;
// the highest floor under a point that a foot at height y can be on (up: how high a step may be)
export function floorAt(D, x, z, y, up = 0.5) {
  let best = null, by = -99;
  for (const f of D.floors) {
    if (z < f[0] || z > f[1]) continue;
    const t = (z - f[0]) / (f[1] - f[0] || 1); if (Math.abs(x - (f[6] || 0)) > lerp(f[2], f[3], t)) continue;
    const fy = lerp(f[4], f[5], t); if (fy <= y + up && fy > by) { by = fy; best = f; }
  }
  if (!best) return null; _out.y = by; _out.f = best; return _out;
}
export const world = (v, x, y, z) => { v.bodyMatrix(_m); _p.set(x, y, z).applyMatrix4(_m); return [_p.x, _p.y, _p.z]; };
export const local = (v, x, y, z) => { v.bodyMatrix(_m); _i.copy(_m).invert(); _p.set(x, y, z).applyMatrix4(_i); return [_p.x, _p.y, _p.z]; };

const R = 0.19;
function walls(D, x, z, y) { // push a body out of whatever stands on the deck
  for (const w of D.walls || []) {
    if (y + 1.6 < w[4] || y + 0.35 > w[5]) continue;
    const cx = clamp(x, w[0], w[1]), cz = clamp(z, w[2], w[3]), dx = x - cx, dz = z - cz, d2 = dx * dx + dz * dz; if (d2 >= R * R) continue;
    if (d2 > 1e-6) { const d = Math.sqrt(d2); x = cx + dx / d * R; z = cz + dz / d * R; }
    else { const q = [x - w[0], w[1] - x, z - w[2], w[3] - z], m = Math.min(...q), k = q.indexOf(m); if (k === 0) x = w[0] - R; else if (k === 1) x = w[1] + R; else if (k === 2) z = w[2] - R; else z = w[3] + R; }
  }
  return [x, z];
}

// a body's step in the boat's frame. c.vx / c.vz are relative to the deck, in world directions
export function deckStep(c, dt, wx, wz, accel) {
  const K = c.deck, v = K.v, D = planOf(v); if (!D || c.rag) return;
  if (K.seat) { c.vx = c.vz = c.vy = 0; c.grounded = true; c.swimming = false; return; }
  const k = (1 - Math.exp(-accel * dt)) * (c.grounded ? 1 : 0.15); c.vx += (wx - c.vx) * k; c.vz += (wz - c.vz) * k; c.vy -= 24 * dt; c.swimming = false;
  const cs = Math.cos(v.yaw), sn = Math.sin(v.yaw), dx = (c.vx * cs - c.vz * sn) * dt, dz = (c.vx * sn + c.vz * cs) * dt;
  let x = K.x, z = K.z, y = K.y + c.vy * dt;
  [x, z] = walls(D, x + dx, z + dz, K.y);
  if (v.fence) { x = clamp(x, v.fence[0], v.fence[1]); z = clamp(z, v.fence[2], v.fence[3]); } // (rails you can't get over)
  const up = c.grounded ? 0.5 : 0.3; let f = floorAt(D, x, z, K.y, up);
  if (c.grounded && (!f || f.y < K.y - 0.62)) { // the rail: slide along it, or step across onto a dock at the same height
    if (v.def.vtol && Math.hypot(wx, wz) > 0.5 && K.z < -10 && G.emperor.stepOff(c, K, wx, wz)) return;
    if (c.isPlayer && !v.def.vtol && !v.rig && Math.hypot(wx, wz) > 0.5 && G.decks.ashore(c, K, Math.sin(Math.atan2(wx, wz)), Math.cos(Math.atan2(wx, wz)))) return;
    const ok = (q) => q && q.y >= K.y - 0.62; let [ax, az] = walls(D, K.x + dx, K.z, K.y);
    if (ok(floorAt(D, ax, az, K.y, up))) { x = ax; z = az; } else { [ax, az] = walls(D, K.x, K.z + dz, K.y); if (ok(floorAt(D, ax, az, K.y, up))) { x = ax; z = az; } else { x = K.x; z = K.z; } }
    f = floorAt(D, x, z, K.y, up);
  }
  if (f) { if (y <= f.y || c.grounded && y - f.y < 0.62 && c.vy <= 0) { y = f.y; c.vy = 0; c.grounded = true; } else c.grounded = false; K.f = f.f; }
  else { // over the side
    c.grounded = false; K.f = null;
    if (y < K.y - 0.02 && !floorAt(D, x, z, 99)) { const [X, Y, Z] = world(v, x, y, z); c.x = X; c.y = Y; c.z = Z; c.vx += v.vx; c.vz += v.vz; c.deck = null; if (c.isPlayer && !v.rig) G.decks.off = v; return; }
  }
  K.x = x; K.y = y; K.z = z; [c.x, c.y, c.z] = world(v, x, y, z); K.px = c.x; K.pz = c.z;
}

export class Decks {
  constructor() {
    this.hop = null; this.mine = null; this.off = null; this.tick = 0; this.boats = [];
    const clear = () => { const c = G.player && G.player.char; if (c) { c.deck = null; if (c.pose.activity === 'sit') c.pose.activity = null; } this.hop = null; };
    bus.on('playerWasted', clear); bus.on('playerBusted', clear);
    bus.on('enterVehicle', (v) => { if (v.kind === 'boat' || v.def.vtol) this.mine = v; const c = G.player.char; c.deck = null; });
  }
  get on() { const c = G.player.char; return c.deck ? c.deck.v : null; }
  // the boat of mine other people still need to see while nobody drives it
  shared() { const e = G.emperor && G.emperor.shared(); if (e) return e; const v = this.mine; if (!v || v.removed || v.remote || v.destroyed) return null; const c = G.player.char; if (v.driver && v.driver !== c) return null; return Math.hypot(c.x - v.x, c.z - v.z) < 260 || G.sea && G.sea.dive && G.sea.dive.from.v === v ? v : null; }
  owner(v) { return v.remote && G.net ? G.net.remotes.get(v.remoteId) : null; }

  // ------------------------------------------------------------ getting on, getting off
  spot(v, x, y, z) { // the place on deck nearest to a point in the world
    const D = planOf(v), [lx, ly, lz] = local(v, x, y, z); let best = null, bd = 1e9;
    for (const f of D.floors) for (let k = 0; k < 7; k++) {
      const z0 = clamp(lz, f[0] + 0.3, f[1] - 0.3), q = clamp(z0 + (k - 3) * 0.45, f[0] + 0.2, f[1] - 0.2), t = (q - f[0]) / (f[1] - f[0] || 1), w = Math.max(0.05, lerp(f[2], f[3], t) - 0.22), cx = f[6] || 0, px = clamp(lx, cx - w, cx + w), py = lerp(f[4], f[5], t), [ax, az] = walls(D, px, q, py), fl = floorAt(D, ax, az, py, 0.1);
      if (!fl || Math.abs(fl.y - py) > 0.1) continue; const d = Math.hypot(ax - lx, az - lz) + Math.abs(py - ly) * 0.7 + (py - ly > 2.2 ? 6 : 0); if (d < bd) { bd = d; best = [ax, py, az, f]; }
    }
    return best;
  }
  climb(v) {
    const c = G.player.char, s = this.spot(v, c.x, c.y, c.z); if (!s || this.hop) return false;
    const [x, y, z] = world(v, s[0], s[1], s[2]), d = Math.hypot(x - c.x, z - c.z);
    this.hop = { v, to: s, from: [c.x, c.y, c.z], t: 0, T: 0.35 + d * 0.09 + Math.max(0, y - c.y) * 0.16, up: y - c.y, wet: c.swimming }; c.deck = null; c.vx = c.vz = c.vy = 0; c.sneaking = false; G.player.aiming = false; c.pose.aim = false; if (this.hop.wet) bus.emit('sound', 'splash', c.x, c.z);
    return true;
  }
  ashore(c, K, dx, dz) { // is there a dock (or a beach) right there?
    const v = K.v, M = G.map;
    for (const r of [0.55, 0.9, 1.3]) { const x = c.x + dx * r, z = c.z + dz * r, g = M.groundY(x, z, c.y + 0.75); if (g < -1 || Math.abs(g - c.y) > 0.95 || G.city.collideCircle(x, z, 0.25, g + 0.05, {})) continue; const [lx, , lz] = local(v, x, c.y, z); if (floorAt(planOf(v), lx, lz, K.y, 0.4)) continue; this.hop = { v: null, at: [x + dx * 0.15, g, z + dz * 0.15], from: [c.x, c.y, c.z], t: 0, T: 0.24 + r * 0.12, up: g - c.y }; c.deck = null; return true; }
    return false;
  }
  step(dt) { // the hop itself (the player's update hands over to this)
    const H = this.hop, P = G.player, c = P.char; H.t += dt; const u = Math.min(1, H.t / H.T), s = u * u * (3 - 2 * u);
    if (H.v && (H.v.removed || H.v.destroyed)) { this.hop = null; c.pose.activity = null; return; }
    const [x, y, z] = H.v ? world(H.v, H.to[0], H.to[1], H.to[2]) : H.at; if (H.jump) return this.jumpStep(dt, H, u);
    c.x = lerp(H.from[0], x, s); c.z = lerp(H.from[2], z, s); c.y = lerp(H.from[1], y, H.up > 0 ? Math.min(1, s * 1.35) : s * s) + Math.sin(u * PI) * (H.link ? 0 : H.arc || 0.22); c.yaw += angDiff(Math.atan2(x - H.from[0], z - H.from[2]), c.yaw) * Math.min(1, dt * 12); c.vx = c.vz = c.vy = 0; c.grounded = true; c.swimming = false; c.weapon = null; P.lastVy = 0; if (c.pose.state === 'swim') c.pose.state = 'stand';
    c.animate(dt); if (!H.link) { c.pose.activity = H.up > 1.1 ? 'climb' : 'vault'; c.pose.actT = H.up > 1.1 ? H.t * 1.6 : u; } else if (H.link === 'ladder') { c.pose.activity = 'climb'; c.pose.actT = H.t; } else { c.pose.walk = 1; }
    if (u >= 1) { c.pose.activity = null; this.hop = null; if (H.v) this.put(c, H.v, H.to[0], H.to[1], H.to[2]); else { c.y = H.at[1]; } }
  }
  // off the edge, head first: a step up to it, a crouch, over and in. then(from) says what happens under the water
  dive(then) {
    const e = this.edge(1.6), c = G.player.char, K = c.deck; if (!e || this.hop) return false;
    const v = K.v, [lx, , lz] = local(v, e.x - Math.sin(e.yaw) * 0.24, c.y, e.z - Math.cos(e.yaw) * 0.24);
    this.hop = { v, jump: true, to: [lx, K.y, lz], from: [K.x, K.y, K.z], ry: angDiff(c.yaw, v.yaw), t: 0, T: 9, then, walk: Math.max(0.12, Math.hypot(lx - K.x, lz - K.z) / 2.6) };
    c.deck = null; c.vx = c.vz = c.vy = 0; c.sneaking = false; G.player.aiming = false; c.pose.aim = false; this.off = v; return true;
  }
  jumpStep(dt, H) {
    const P = G.player, c = P.char, p = c.pose, v = H.v, yaw = v.yaw + H.ry, fx = Math.sin(yaw), fz = Math.cos(yaw), A = H.walk, B = A + 0.46; c.yaw = yaw; c.vx = c.vz = c.vy = 0; c.grounded = true; c.swimming = false; c.weapon = null; P.lastVy = 0; if (p.state === 'swim') p.state = 'stand';
    if (H.t < B || !H.s) { // to the edge, and down into the crouch
      const k = clamp(H.t / A, 0, 1), q = clamp((H.t - A) / 0.34, 0, 1); [c.x, c.y, c.z] = world(v, lerp(H.from[0], H.to[0], k), H.to[1], lerp(H.from[2], H.to[2], k)); c.animate(dt); p.walk = k < 1 ? 0.7 : 0; p.activity = k < 1 ? null : 'leap'; p.leap = 0; p.leapA = 0; p.leapIn = q * q * (3 - 2 * q); if (H.t >= B) { H.s = [c.x, c.y, c.z]; H.t0 = H.t; } return;
    }
    const t = H.t - H.t0, vu = 3.3, vf = 3.5, g = 12.5, [x0, y0, z0] = H.s, cy = y0 + 0.95 + vu * t - g / 2 * t * t, d = 0.1 + vf * t, vy = vu - g * t, h = y0 + 1.1, tf = (vu + Math.sqrt(vu * vu + 2 * g * (h + 0.95))) / g, m = clamp(t / (tf * 0.62), 0, 1), a = lerp(0.16, PI / 2 + Math.atan2(-vy, vf), m * m * (3 - 2 * m));
    c.animate(dt); p.walk = 0; p.activity = 'leap'; p.leapIn = 1; p.leap = clamp(t / 0.24, 0, 1); p.leap *= p.leap * (3 - 2 * p.leap); p.leapA = a; const s = d - Math.sin(a) * 0.95; c.x = x0 + fx * s; c.z = z0 + fz * s; c.y = cy - Math.cos(a) * 0.95;
    if (!H.wet && cy + Math.cos(a) * 1.2 < -1.1) { H.wet = H.t; const hx = x0 + fx * (d + Math.sin(a) * 1.1), hz = z0 + fz * (d + Math.sin(a) * 1.1); this.splash(hx, hz); if (H.then) G.ui.black(true); }
    if (H.wet && H.t > H.wet + (H.then ? 0.34 : 0.22) || t > 4) { this.hop = null; p.activity = null; p.leapA = 0; p.rootPitch = p.rootY = 0; if (H.then) H.then({ v, spot: H.to, ry: H.ry, yaw, x: c.x, z: c.z, owner: v.remote ? v.remoteId : undefined }); else { c.x += fx * 1.4; c.z += fz * 1.4; c.y = -1.3; c.swimming = true; c.vx = fx * 2.2; c.vz = fz * 2.2; } }
  }
  splash(x, z) { bus.emit('sound', 'splash', x, z); const W = G.weapons; if (!W) return; for (let i = 0; i < 46; i++) { const a = Math.random() * 6.28, r = Math.random(), c = i < 12; W.emit(x + Math.cos(a) * 0.3 * r, -1.0, z + Math.sin(a) * 0.3 * r, Math.cos(a) * (0.5 + r * 2.4), (c ? 0.8 : 2) + Math.random() * 3.4 * (1 - r * 0.6), Math.sin(a) * (0.5 + r * 2.4), 0.45 + Math.random() * 0.5, c ? 0.3 : 0.05 + Math.random() * 0.09, 0.86, 0.95, 1, c ? 0.28 : 0.8, 9.8, c ? 0.7 : 0.05); } }
  put(c, v, x, y, z) { c.pose.sitBlend = 1; c.deck = { v, x, y, z, yaw: v.yaw, f: null, seat: null }; c.vx = c.vz = c.vy = 0; c.grounded = true; c.swimming = false; [c.x, c.y, c.z] = world(v, x, y, z); c.deck.px = c.x; c.deck.pz = c.z; const f = floorAt(planOf(v), x, z, y, 0.4); c.deck.f = f && f.f; }
  // up from the wheel (the boat drifts to a stop), and back to it
  stand() {
    const P = G.player, c = P.char, v = c.vehicle, D = deckOf(v); if (!D) return false;
    v.driver = null; c.vehicle = null; for (const k of ['throttle', 'steer', 'pitch']) v.ctrl[k] = 0; const p = c.pose; p.state = 'stand'; p.sitBlend = 1; p.rootPitch = p.rootRoll = p.rootY = p.rootX = p.rootZ = p.mount = 0; c.hidden = false; P.endDriveBy(); P.trans = null; this.mine = v;
    const [hx, hy, hz] = D.helm; this.put(c, v, hx, hy, hz); c.yaw = v.yaw; const f = floorAt(D, hx, hz, hy, 0.4), [x, z] = walls(D, hx, hz, hy); if (f) { c.deck.x = x; c.deck.z = z; } bus.emit('exitVehicle', v); bus.emit('invChanged'); return true;
  }
  leave(b, v, at) { const P = G.player, c = P.char, p = c.pose; if (c.vehicle !== b) return false; b.driver = null; c.vehicle = null; for (const k of ['throttle', 'steer', 'pitch']) b.ctrl[k] = 0; p.state = 'stand'; p.sitBlend = 1; p.rootPitch = p.rootRoll = p.rootY = p.rootX = p.rootZ = p.mount = 0; c.hidden = false; P.endDriveBy(); P.trans = null; this.put(c, v, at[0], at[1], at[2]); bus.emit('exitVehicle', b); bus.emit('invChanged'); return true; }
  drive(v) { const P = G.player, o = this.owner(v); if (o && v.def.vtol) { G.emperor.askHelm(v, o); return; } if (o) { G.ui.toast(`It's ${o.name}'s boat: they drive`); return; } if (v.driver && v.driver !== P.char) return; if (v.moored && !G.marina.helm(v)) return; P.char.pose.activity = null; P.char.deck = null; P.enterVehicle(v); }
  sit(s) { const c = G.player.char, K = c.deck; if (!K) return; K.seat = s; K.x = s[0]; K.y = s[1]; K.z = s[2]; c.vx = c.vz = 0; c.yaw = K.v.yaw + s[3]; c.pose.activity = s[4] === 'lie' ? 'sleep' : 'sit'; c.pose.style = 1; if (K.v.def.vtol) G.emperor.sat(K.v, s[4] || ''); }
  up() { const c = G.player.char, K = c.deck; if (!K || !K.seat) return; if (K.v.def.vtol) G.emperor.rose(); const s = K.seat, D = planOf(K.v); K.seat = null; c.pose.activity = null; c.pose.rootY = c.pose.rootPitch = 0; const x = s[0] + Math.sin(s[3]) * 0.62, z = s[2] + Math.cos(s[3]) * 0.62, f = floorAt(D, x, z, s[1], 0.4); if (f) { K.x = x; K.z = z; K.y = f.y; } }

  // ------------------------------------------------------------ every frame
  // F: at the wheel, on a boat, or standing near one. Returns true when it used the key
  key() {
    const P = G.player, c = P.char, K = c.deck;
    if (K && K.v.rig) return true;
    if (K) { if (K.seat) { this.up(); return true; } const D = planOf(K.v); if (this.near(K, D.helm, 1.5)) { this.drive(K.v); return true; } if (K.v.def.vtol) return G.emperor.key(K.v); G.ui.toast(D.helmTop ? 'The wheel is up on the bridge' : 'The wheel is further along'); return true; }
    const v = this.boatNear(); return v ? (v.def.vtol ? G.emperor.knock(v) : this.climb(v)) : false;
  }
  near(K, p, r) { return Math.hypot(K.x - p[0], K.z - p[2]) < r && Math.abs(K.y - p[1]) < 0.9; }
  boatNear() { // a boat I can climb onto: any with a deck, friends' boats too
    const c = G.player.char; let best = null, bd = 3.4;
    for (const v of this.boats) { if (v.removed || !deckOf(v) || v.auto || v.noEnter && !v.remote || v.def.vtol && !G.emperor.canBoard(v)) continue; const [x, y, z] = local(v, c.x, c.y, c.z), d = Math.hypot(Math.max(0, Math.abs(x) - v.def.wid / 2), Math.max(0, Math.abs(z) - v.def.len / 2)); if (d < bd && y > -1.2 && y < 6) { bd = d; best = v; } }
    return best;
  }
  // stepping or dropping onto a deck from outside
  land(c, x, y, z) {
    for (const v of this.boats) {
      const r = v.def.len / 2 + 1.5; if (v.removed || Math.abs(v.x - x) > r || Math.abs(v.z - z) > r || !deckOf(v) || this.off === v && c.swimming) continue;
      const [lx, ly, lz] = local(v, x, y, z), D = planOf(v), f = floorAt(D, lx, lz, ly, 0.45); if (!f || ly - f.y > 0.12 && !(c.grounded && ly - f.y < 0.6)) continue; if (c.vy > 0.5) continue;
      const vx = c.vx, vz = c.vz; this.put(c, v, lx, f.y, lz); c.vx = vx - v.vx; c.vz = vz - v.vz; if ((G.player.lastVy || 0) < -13) G.player.hurt((-G.player.lastVy - 13) * 9, null); G.player.lastVy = 0; return true;
    }
    return false;
  }
  // after the boats have moved: take me along
  carry(dt) {
    const c = G.player.char, K = c.deck;
    if ((this.tick -= dt) <= 0) { this.tick = 0.4; this.boats = G.vehicles.list.filter((v) => (v.kind === 'boat' || v.def.vtol) && planOf(v) && Math.abs(v.x - c.x) < 90 && Math.abs(v.z - c.z) < 90); if (this.mine && this.mine.removed) this.mine = null; if (this.off && !c.swimming) this.off = null; }
    if (!K) return; if (K.v.rig) { if (c.dead || c.vehicle || c.pose.state === 'ragdoll') K.v.leave(c); return; } // (rig.js carries its own)
    let v = K.v; if (v.removed && v.def.vtol && !c.vehicle && !c.dead) { const n = G.emperor.twin(v, dt); if (n === 0) { K.px = c.x; K.pz = c.z; return; } if (n) { v = K.v = n; K.yaw = n.yaw; K.px = undefined; } } // (somebody else flies her now)
    if (v.removed || v.destroyed || c.vehicle || c.dead || c.pose.state === 'ragdoll' || G.player.interior && !(v.def.vtol && G.player.interior.decks) || K.px !== undefined && Math.hypot(c.x - K.px, c.z - K.pz) > 3) { if (K.seat) c.pose.activity = null; c.deck = null; if (c.pose.state === 'ragdoll') { c.vx += v.vx; c.vz += v.vz; } return; }
    const dy = angDiff(v.yaw, K.yaw); K.yaw = v.yaw; c.yaw += dy; if (!(G.emperor && G.emperor.gun >= 0)) G.player.camYaw += dy; [c.x, c.y, c.z] = world(v, K.x, K.y, K.z); K.px = c.x; K.pz = c.z;
    if (K.seat) { c.pose.activity = K.seat[4] === 'lie' ? 'sleep' : 'sit'; c.pose.style = 1; }
  }
  // the edge of the deck in front of me, with water behind it: [x, z, yaw] in the world, or null
  edge(reach = 1.15) {
    const c = G.player.char, K = c.deck; if (!K || K.seat || K.v.rig) return null; const D = planOf(K.v), ry = c.yaw - K.v.yaw, dx = Math.sin(ry), dz = Math.cos(ry); let d = 0.2;
    for (; d <= reach; d += 0.15) { const f = floorAt(D, K.x + dx * d, K.z + dz * d, K.y, 0.7); if (!f || f.y < K.y - 1) break; } if (d > reach) return null;
    for (const w of D.walls || []) { const x = K.x + dx * (d + 0.3), z = K.z + dz * (d + 0.3); if (x > w[0] && x < w[1] && z > w[2] && z < w[3] && w[5] > K.y + 0.5 && w[4] < K.y + 1) return null; }
    for (const q of [2.4, 3.4]) { const X = c.x + Math.sin(c.yaw) * (d + q), Z = c.z + Math.cos(c.yaw) * (d + q); if (G.map.groundY(X, Z, -1) > -1 || floorAt(D, K.x + dx * (d + q), K.z + dz * (d + q), K.y + 0.5, 0)) return null; }
    return { d, x: c.x + Math.sin(c.yaw) * d, z: c.z + Math.cos(c.yaw) * d, yaw: c.yaw };
  }
  prompt() {
    const P = G.player, c = P.char, K = c.deck; if (P.state !== 'alive' || c.vehicle || this.hop || P.activity || G.sea && (G.sea.fish || G.sea.dive)) return;
    if (!K) { if (P.nearVehicle && !deckOf(P.nearVehicle)) return; const v = this.boatNear(); if (v && v.def.vtol) { G.emperor.doorPrompt(v); return; } if (v && !G.places.prompt) { const o = this.owner(v); G.places.setPrompt(`Climb aboard ${o ? o.name + "'s " : v.owned ? 'your ' : ''}${v.def.name} (F)`, () => this.climb(v)); } return; }
    if (K.v.rig) return; const D = planOf(K.v); if (K.v.def.vtol && G.emperor.deckPrompt(K.v, K)) return; if (K.seat) { G.places.setPrompt('Get up', () => this.up()); return; }
    if (this.near(K, D.helm, 1.25) && !this.owner(K.v)) { G.places.setPrompt(K.v.forSale ? `She's for sale: ask about the ${K.v.def.name}` : 'Take the wheel (F)', () => this.drive(K.v)); return; }
    for (const l of D.ladders || []) for (const [x, z, y0, tx, tz, y1] of [[l[0], l[1], l[2], l[4], l[5], l[3]], [l[4], l[5], l[3], l[0], l[1], l[2]]]) if (Math.hypot(K.x - x, K.z - z) < 0.8 && Math.abs(K.y - y0) < 0.5) { G.places.setPrompt(y1 > y0 ? 'Climb up' : 'Climb down', () => this.go([tx, y1, tz], 'ladder', 0.5 + Math.abs(y1 - y0) * 0.42)); return; }
    for (const [a, b, t, l4] of D.links || []) for (const [p, q] of [[a, b], [b, a]]) if (this.near(K, p, 0.8)) { G.places.setPrompt(p === a ? t : 'Go back', () => this.go(q, l4 ? null : 'walk', 0.4 + Math.hypot(p[0] - q[0], p[2] - q[2]) * 0.24)); return; }
    let s = null, sd = 1.15; for (const q of D.seats || []) { const d = Math.hypot(K.x - q[0] - Math.sin(q[3]) * 0.3, K.z - q[2] - Math.cos(q[3]) * 0.3); if (d < sd && Math.abs(K.y - q[1]) < 0.7 && !this.taken(K.v, q)) { sd = d; s = q; } }
    if (s && G.sea && G.sea.wants()) return; // facing the water with a rod or a wreck below: that first (turn round to sit)
    if (s) { G.places.setPrompt(K.v.def.vtol ? G.emperor.seatWord(s[4]) : s[4] === 'lie' ? 'Lie in the sun' : 'Sit down', () => this.sit(s)); }
  }
  taken(v, s) { for (const r of (G.net && G.net.remotes.values()) || []) { const k = r.dk; if (k && k[5] && (k[0] === v.remoteId || !v.remote && k[0] === G.net.myId) && Math.hypot(k[1] - s[0], k[3] - s[2]) < 0.3) return true; } return false; }
  go(p, link, T) { const c = G.player.char, v = c.deck.v; this.hop = { v, to: p, from: [c.x, c.y, c.z], t: 0, T, up: 0, link }; c.deck = null; }

  // ------------------------------------------------------------ online
  field() { const c = G.player.char, K = c.deck; if (!K || K.v.rig) return null; const f = (n) => Math.round(n * 100) / 100, own = K.v.remote ? K.v.remoteId : G.net.myId; return [own, f(K.x), f(K.y), f(K.z), f(angDiff(c.yaw, K.v.yaw)), K.seat ? (K.seat[4] === 'lie' ? 3 : 1) : G.sea && G.sea.fish ? 2 : 0]; }
  place(r, k) { // another player on a boat (theirs, mine or anybody's)
    const ch = r.char, v = k[0] === G.net.myId ? this.shared() || G.player.char.vehicle : (G.net.remotes.get(k[0]) || {}).veh; if (!v || !deckOf(v) || v.removed) return;
    const K = r.dkS || (r.dkS = k.slice()); for (let i = 1; i < 4; i++) K[i] = Math.abs(k[i] - K[i]) > 3 || K[0] !== k[0] ? k[i] : smooth(K[i], k[i], 12, 1 / 60); K[0] = k[0];
    [ch.x, ch.y, ch.z] = world(v, K[1], K[2], K[3]); ch.yaw = v.yaw + k[4]; ch.onDeck = v; ch.vehicle = null; ch.pose.activity = k[5] === 1 ? 'sit' : k[5] === 2 ? 'fish' : k[5] === 3 ? 'sleep' : null; ch.pose.style = 1;
  }
}
