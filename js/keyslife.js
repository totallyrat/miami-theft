// Life in the Keys and in Fuera Streets (keys.js and fuerahood.js build the places and say who stands where): people at the bars, on the piers, round the camp
// fires and in front of the southernmost buoy; everybody claps when the sun goes down at the Sunset Pier; the way up the
// lighthouse; the small deer of Big Pine, and the roosters that own Key West. Only what's near you exists.
import * as THREE from './three.js';
import { G, rand, clamp, angDiff } from './game.js';
import { GeoBuilder, F } from './models.js';
import { MAT } from './render.js';
import { Character, randomPedLook, fueraLook } from './characters.js';
import { KEYS_LIFE, KEYS_DO } from './keys.js';
import { HOOD_LIFE } from './fuerahood.js';
import { DOCK_LIFE } from './docks.js';
import { rod } from './bridges.js';

const PI = Math.PI, _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _up = new THREE.Vector3(0, 1, 0), _rt = new THREE.Vector3(1, 0, 0);
const road = (x, z) => G.map.roadRects.some((r) => r.road.keys && x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1);
const POSE = { sing: 'celebrate', keeper: null, work: 'kneel' };

// one of the people on a spot: does their thing until something scares them off
class Idler {
  constructor(c, s) { this.c = c; this.s = s; this.t = rand(0, 20); this.run = 0; this.home = true; }
  scare(x, z, t = 8) { if (this.s.act === 'keeper') { this.duck = 5; return; } this.run = Math.max(this.run, t); this.from = [x, z]; this.home = false; }
  update(dt) {
    const c = this.c, s = this.s, p = c.pose; if (c.dead) return; this.t += dt;
    if (p.state === 'ragdoll') { p.activity = null; c.knockT -= dt; c.physics(dt, 0, 0, 3); if (c.knockT <= 0) { p.state = 'stand'; p.fall = 0; this.scare(c.x, c.z, 9); } return; }
    if (this.run > 0) { this.run -= dt; p.activity = null; const f = this.from || [s.x, s.z]; let dx = c.x - f[0], dz = c.z - f[1], l = Math.hypot(dx, dz); if (l < 0.5) { dx = Math.sin(c.yaw); dz = Math.cos(c.yaw); l = 1; } if (!G.map.onLand(c.x + dx / l * 3, c.z + dz / l * 3)) { const t = dx; dx = -dz; dz = t; } c.yaw += angDiff(Math.atan2(dx, dz), c.yaw) * Math.min(1, dt * 8); c.physics(dt, dx / l * 5, dz / l * 5, 10); return; }
    if (!this.home) { c.physics(dt, 0, 0, 10); return; }
    const pc = G.player.char, d = Math.hypot(pc.x - s.x, pc.z - s.z); let yaw = s.yaw;
    if (s.act === 'keeper') { if (this.duck > 0) { this.duck -= dt; p.activity = 'kneel'; } else p.activity = null; if (d < 8) yaw = s.yaw + clamp(angDiff(Math.atan2(pc.x - s.x, pc.z - s.z), s.yaw), -0.9, 0.9); }
    else { const h = G.R.hour, sun = s.sun && h > 18.2 && h < 19.2; p.activity = sun ? 'celebrate' : s.act in POSE ? POSE[s.act] : s.act; p.actT = this.t; p.style = s.style || 0; if (s.act === 'fish') p.fishK = 0; if (s.act === 'phone' && d < 2.2) yaw = Math.atan2(pc.x - s.x, pc.z - s.z); }
    c.vx = c.vz = 0; c.x = s.x; c.z = s.z; c.y = s.y || 0; c.grounded = true; c.yaw += angDiff(yaw, c.yaw) * Math.min(1, dt * 3);
  }
}

// ------------------------------------------------------------------ animals: a body, a head that dips, legs that swing
const deerGeo = (part) => { // Key deer: the size of a big dog
  const b = new GeoBuilder(), C = 0xa8794e, L = 0xe8d6b8, D = 0x6a4a30;
  if (part === 0) { b.sphere(0, 0.66, 0, 0.17, 0.19, 0.4, 14, 9, C); b.sphere(0, 0.62, 0.22, 0.16, 0.2, 0.2, 12, 8, C); b.sphere(0, 0.69, -0.24, 0.165, 0.19, 0.2, 12, 8, C); b.sphere(0, 0.55, 0, 0.13, 0.11, 0.34, 12, 6, L); b.sphere(0, 0.74, -0.43, 0.05, 0.09, 0.05, 8, 6, 0xffffff); }
  else if (part === 1) { // (pivot at the shoulder)
    rod(b, [0, 0, 0], [0, 0.32, 0.16], 0.13, C, 255); b.sphere(0, 0.38, 0.23, 0.075, 0.08, 0.12, 12, 8, C); rod(b, [0, 0.37, 0.28], [0, 0.32, 0.41], 0.075, 0xb98a5e, 255); b.sphere(0, 0.32, 0.42, 0.035, 0.03, 0.03, 8, 6, 0x1c1714); for (const s of [-1, 1]) { b.sphere(s * 0.1, 0.48, 0.18, 0.035, 0.085, 0.02, 8, 6, C); b.sphere(s * 0.068, 0.4, 0.27, 0.016, 0.018, 0.018, 6, 5, 0x14100c); }
  } else if (part === 3) for (const s of [-1, 1]) { rod(b, [s * 0.04, 0.45, 0.17], [s * 0.13, 0.62, 0.1], 0.022, 0xd8c4a0, 255); rod(b, [s * 0.13, 0.62, 0.1], [s * 0.14, 0.76, 0.17], 0.018, 0xd8c4a0, 255); rod(b, [s * 0.11, 0.58, 0.12], [s * 0.07, 0.7, 0.19], 0.016, 0xd8c4a0, 255); }
  else { rod(b, [0, 0, 0], [0, -0.3, 0.02], 0.075, C, 255); rod(b, [0, -0.3, 0.02], [0, -0.58, -0.01], 0.045, C, 255); b.boxMM(-0.03, -0.62, -0.03, 0.03, -0.56, 0.05, D); }
  return b.build();
};
const roosterGeo = (part) => { const b = new GeoBuilder(), R = 0xb8462a;
  if (part === 0) { b.sphere(0, 0.3, 0, 0.12, 0.13, 0.19, 12, 8, 0x3a2420); b.sphere(0, 0.36, 0.1, 0.11, 0.13, 0.12, 12, 8, 0xc87a2c); for (const s of [-1, 1]) b.sphere(s * 0.11, 0.31, -0.02, 0.03, 0.09, 0.14, 9, 6, R); for (let k = -2; k <= 2; k++) { const y = 0.62 - Math.abs(k) * 0.05; rod(b, [k * 0.015, 0.36, -0.14], [k * 0.05, y, -0.27], 0.045, [0x1f3a34, 0x24504a, 0x16282a][Math.abs(k)], 255); rod(b, [k * 0.05, y, -0.27], [k * 0.07, y - 0.14, -0.4], 0.035, 0x1f3a34, 255); } }
  else if (part === 1) { rod(b, [0, 0, 0], [0, 0.13, 0.05], 0.09, 0xd8923a, 255); b.sphere(0, 0.17, 0.07, 0.05, 0.055, 0.055, 9, 7, 0xc8662a); for (let k = 0; k < 4; k++) b.sphere(0, 0.235 - Math.abs(k - 1.4) * 0.012, 0.03 + k * 0.03, 0.012, 0.03, 0.02, 6, 5, 0xe02a24); b.sphere(0, 0.12, 0.12, 0.016, 0.035, 0.016, 6, 5, 0xe02a24); b.cyl(0, 0.165, 0.11, 0.018, 0.06, 6, 0xf2c23a, 255, 'z', 0.003); for (const s of [-1, 1]) b.sphere(s * 0.04, 0.185, 0.09, 0.01, 0.01, 0.01, 5, 4, 0x14100c); }
  else { rod(b, [0, 0, 0], [0, -0.18, 0.01], 0.022, 0xe0a83a, 255); for (const a of [-0.5, 0, 0.5]) rod(b, [0, -0.185, 0.01], [Math.sin(a) * 0.07, -0.19, 0.01 + Math.cos(a) * 0.07], 0.014, 0xe0a83a, 255); }
  return b.build(); };
export class Herd {
  constructor(scene, o) {
    this.o = o; const n = o.n; const mk = (g, k) => { const m = new THREE.InstancedMesh(g, MAT.inst, k); m.frustumCulled = false; m.visible = false; m.castShadow = true; scene.add(m); return m; };
    this.body = mk(o.geo(0), n); this.head = mk(o.geo(1), n); this.leg = mk(o.geo(2), n * o.legs.length); this.horn = o.horns ? mk(o.geo(3), Math.ceil(n / 3)) : null; this.a = [];
  }
  free(x, z) { if (this.o.ok) return this.o.ok(x, z); return G.map.onKey(x, z, -14) && !road(x, z) && (!G.city || G.city.topAt(x, z, 0.8) < 0.3); }
  start() { const o = this.o; if (this.a.length) return; for (let i = 0; i < o.n; i++) { let x = o.x, z = o.z; for (let t = 0; t < 40; t++) { x = o.x + rand(-o.r, o.r); z = o.z + rand(-o.r, o.r); if (this.free(x, z)) break; } this.a.push({ x, z, yaw: rand(0, 6.28), t: rand(0, 5), v: 0, ph: rand(0, 6), dip: 0, want: 0, k: o.size * rand(0.86, 1.12) }); } }
  update(dt, pc, on) {
    const o = this.o; for (const m of [this.body, this.head, this.leg, this.horn]) if (m) m.visible = on; if (!on) return; this.start();
    let h = 0, r = 0; for (const [i, a] of this.a.entries()) {
      const dx = a.x - pc.x, dz = a.z - pc.z, d = Math.hypot(dx, dz), sp = Math.hypot(pc.vx || 0, pc.vz || 0); a.t -= dt;
      if (d < o.shy * (sp > 4 || G.player.vehicle ? 1.8 : 1) || (a.fear || 0) > 0) { if (!(a.fear > 0)) a.fear = rand(1.5, 3); a.fear -= dt; a.want = o.run; a.dipW = 0; if (d < 30) a.to = Math.atan2(dx, dz) + Math.sin(i * 7) * 0.5; a.t = 1; }
      else if (a.t <= 0) { const w = Math.random(); a.t = rand(2, 7); a.want = w < 0.45 ? o.walk : 0; a.dipW = w >= 0.45 && w < 0.85 ? 1 : 0; a.to = Math.hypot(a.x - o.x, a.z - o.z) > o.r ? Math.atan2(o.x - a.x, o.z - a.z) : a.yaw + rand(-1.4, 1.4); }
      a.v += (a.want - a.v) * Math.min(1, dt * 4); a.dip += ((a.dipW || 0) - a.dip) * Math.min(1, dt * 3); if (a.to !== undefined) a.yaw += angDiff(a.to, a.yaw) * Math.min(1, dt * (a.want > 2 ? 6 : 1.6));
      if (a.v > 0.05) { const nx = a.x + Math.sin(a.yaw) * a.v * dt, nz = a.z + Math.cos(a.yaw) * a.v * dt; if ((o.ok ? o.ok(nx, nz) : G.map.onKey(nx, nz, -10)) && G.city.topAt(nx + Math.sin(a.yaw) * 0.5, nz + Math.cos(a.yaw) * 0.5, 0.3) < 0.35) { a.x = nx; a.z = nz; } else { a.to = a.yaw + 1.9 + Math.random(); a.yaw += dt * 5; } a.ph += dt * (4 + a.v * o.step); }
      const run = clamp(a.v / o.run, 0, 1), y = run * Math.abs(Math.sin(a.ph * 0.5)) * o.hop, sw = clamp(a.v * 0.4, 0, 0.75); _s.setScalar(a.k); _q.setFromAxisAngle(_up, a.yaw);
      this.body.setMatrixAt(i, _m.compose(_p.set(a.x, y, a.z), _q, _s));
      const put = (M, j, lx, ly, lz, rx) => { const c = Math.cos(a.yaw), s = Math.sin(a.yaw); _p.set(a.x + (lx * c + lz * s) * a.k, y + ly * a.k, a.z + (-lx * s + lz * c) * a.k); _q2.setFromAxisAngle(_rt, rx).premultiply(_q); M.setMatrixAt(j, _m.compose(_p, _q2, _s)); };
      const hx = a.dip * o.dip + (a.v > 0.1 ? Math.sin(a.ph) * 0.06 : Math.sin(a.ph + G.t) * 0.02); put(this.head, i, 0, o.neck[1], o.neck[2], hx); if (this.horn && i % 3 === 0) put(this.horn, h++, 0, o.neck[1], o.neck[2], hx);
      o.legs.forEach(([lx, ly, lz], k) => put(this.leg, r++, lx, ly, lz, Math.sin(a.ph + (k % 3 === 0 ? 0 : PI)) * sw));
    }
    for (const m of [this.body, this.head, this.leg, this.horn]) if (m) m.instanceMatrix.needsUpdate = true;
  }
}

// everybody in one part of town: `list` says who stands where; only the nearest of them exist
export class Folk {
  constructor(list, look = randomPedLook) { this.list = list; this.look = look; this.on = new Map(); this.tick = 0; }
  update(dt, pc, here) { if ((here || this.on.size) && (this.tick -= dt) <= 0) { this.tick = 0.5; this.people(pc, here); } }
  people(pc, here) {
    const q = G.R.q, low = !G.R.ultra && q.draw < 260, max = low ? 5 : G.R.ultra ? 18 : 10, far = low ? 60 : 95, want = [];
    if (here) for (const s of this.list) { const d = Math.hypot(s.x - pc.x, s.z - pc.z); if (d < far && !(low && s.rare)) want.push([d + (s.act === 'keeper' || s.act === 'sing' ? -30 : s.rare ? 25 : 0), s]); }
    want.sort((a, b) => a[0] - b[0]); const keep = new Set(want.slice(0, max).map((w) => w[1]));
    for (const [s, c] of this.on) { const d = Math.hypot(s.x - pc.x, s.z - pc.z); if (c.removed || c.dead || !c.brain.home) { if (d > 130 || !here) { if (!c.removed) G.npc.remove(c); this.on.delete(s); } } else if (!keep.has(s) && (d > far * 0.8 || !here)) { G.npc.remove(c); this.on.delete(s); } }
    if (this.on.size >= max + 4) return;
    for (const s of keep) { if (this.on.has(s)) continue; const k = this.look(s), c = new Character(k.model, s.x, s.z, s.yaw); Object.assign(c, { paint: k.paint, paint2: k.paint2, skin: k.skin, hat: k.hat, keep: true, noCash: s.act === 'keeper' }); if (k.gang) c.gang = 'fuera'; c.y = s.y || 0; if (s.style === undefined) s.style = (Math.random() * 4) | 0; c.brain = new Idler(c, s); G.npc.add(c); this.on.set(s, c); }
  }
}

export class KeysLife {
  constructor(scene) {
    this.folk = new Folk(KEYS_LIFE); this.hood = new Folk(HOOD_LIFE, fueraLook); this.dock = new Folk(DOCK_LIFE, (s) => (s.tour ? randomPedLook() : Object.assign(randomPedLook(), { paint: Math.random() < 0.5 ? [1, 0.42, 0.08] : [0.85, 0.95, 0.15], paint2: [0.16, 0.2, 0.3], hat: 'cap' })));
    this.deer = new Herd(scene, { n: 9, x: -2215, z: 3990, r: 95, geo: deerGeo, legs: [[-0.09, 0.62, 0.24], [0.09, 0.62, 0.24], [-0.09, 0.62, -0.26], [0.09, 0.62, -0.26]], neck: [0, 0.74, 0.3], horns: true, size: 1.05, shy: 6, walk: 0.7, run: 6.5, step: 1.3, hop: 0.34, dip: 1.75 });
    this.birds = new Herd(scene, { n: 12, x: -2668, z: 4352, r: 70, geo: roosterGeo, legs: [[-0.05, 0.19, 0], [0.05, 0.19, 0]], neck: [0, 0.4, 0.13], size: 1.15, shy: 2.4, walk: 0.6, run: 3.6, step: 4, hop: 0.12, dip: 1.5 });
    this.birds.free = (x, z) => G.map.onKey(x, z, -12) && !(road(x, z) && Math.abs(x + 2660) < 5) && G.city.topAt(x, z, 0.6) < 0.3;
  }
  update(dt) {
    const P = G.player, pc = P.char; if (!pc) return; const here = pc.z > 2150 && !P.interior;
    this.folk.update(dt, pc, here); this.hood.update(dt, pc, !P.interior && pc.x < -1130 && pc.x > -1810 && Math.abs(pc.z) < 680); this.dock.update(dt, pc, !P.interior && ((pc.x > 200 && pc.x < 600 && pc.z > 200 && pc.z < 520) || (pc.x > -40 && pc.x < 280 && pc.z > 1220 && pc.z < 1430)));
    this.deer.update(dt, pc, here && Math.hypot(pc.x + 2215, pc.z - 3990) < 260); this.birds.update(dt, pc, here && Math.hypot(pc.x + 2668, pc.z - 4352) < 170);
    const L = KEYS_DO.light; if (L && here && !P.vehicle && !pc.dead) {
      if (pc.y < 1 && Math.hypot(pc.x - L.foot[0], pc.z - L.foot[1]) < 1.9) G.places.setPrompt('🗼 Climb the lighthouse (88 steps)', () => this.go(L.x, L.z, L.y, L.yaw, true));
      else if (pc.y > L.y - 0.8 && pc.y < L.y + 2 && Math.hypot(pc.x - L.x, pc.z - L.z) < 1.5) G.places.setPrompt('🗼 Back down the stairs', () => this.go(L.foot[0], L.foot[1], 0, L.yaw));
    }
  }
  go(x, z, y, yaw, top) { const c = G.player.char; G.ui.fade(); setTimeout(() => { c.vx = c.vz = c.vy = 0; c.x = x; c.z = z; c.y = y; c.yaw = yaw; c.grounded = true; if (top && !this.seen) { this.seen = true; G.ui.toast('🗼 Key West from the top', 'On a clear day you can see the next island with a bar on it.'); } }, 300); }
}
