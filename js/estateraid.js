// Raiding the mansions on the bay islands, any time you like: no mission, no lobby. Climb the fence or the garden
// trellis, pick a lock, keep out of the guards' sight, cut the alarm, crack the safes, fill your pockets and get off the
// property. Or shoot your way in: then the alarm goes, and the police with it. What you take is yours once you're out
// and nobody's after you (loot.js). A house that was hit restocks after a while.
// Online: whoever wakes a house up runs its guards, everybody near sees the same ones, and a thing taken is gone for all.
import * as THREE from './three.js';
import { G, bus, rand, pick, dist, clamp, angDiff, fmtMoney, escapeHtml } from './game.js';
import { GeoBuilder, F } from './models.js';
import { MAT } from './render.js';
import { Character } from './characters.js';
import * as FN from './furniture.js';
import { ESTATES, ISLES, estateLocal, inEstate } from './bay.js';
import { plan, navOf, buildInside, buildGarden, inHouse, rn, UF, RF } from './estates.js';

const RESTOCK = 25 * 60 * 1000, KEEP_RUN = 240, STATES = ['stand', 'sit', 'bike', 'swim', 'ragdoll', 'dead'], GUNS = [null, 'pistol', 'smg', 'shotgun', 'rifle', 'rpg'];
const f2 = (n) => Math.round(n * 100) / 100;
const los = (ax, ay, az, bx, by, bz) => { const dx = bx - ax, dy = by - ay, dz = bz - az, l = Math.hypot(dx, dy, dz) || 1; return G.city.raycast(ax, ay, az, dx / l, dy / l, dz / l, l) >= l - 0.4; };

// ------------------------------------------------------------------ what's worth taking: name, from, to
const LOOT = {
  cash: ['the cash', 1800, 5200], gold: ['the gold bars', 11000, 22000], watch: ['the watch', 2600, 9000], jewel: ['the necklace', 5200, 14000], laptop: ['the laptop', 900, 1700], vase: ['the vase', 1800, 6000],
  statue: ['the golden flamingo', 4200, 9500], bag: ['the handbag', 1900, 5200], painting: ['the painting', 7000, 30000], camera: ['the camera', 1000, 2400], egg: ['the jewelled egg', 16000, 34000], guitar: ['the signed guitar', 3000, 7500],
};
const GEO = {};
function itemGeo(kind) {
  if (GEO[kind]) return GEO[kind];
  const b = new GeoBuilder(), GOLD = 0xf2c14e, M = F.METAL, BT = { bottom: true };
  switch (kind) {
    case 'cash': for (let i = 0; i < 6; i++) { const x = (i % 3 - 1) * 0.11, y = (i / 3 | 0) * 0.055; b.boxMM(x - 0.05, y, -0.11, x + 0.05, y + 0.05, 0.11, 0x6f9a6a); b.boxMM(x - 0.052, y + 0.002, -0.025, x + 0.052, y + 0.052, 0.025, 0xf4efe0); } break;
    case 'gold': for (let i = 0; i < 6; i++) { const r = i < 3 ? 0 : i < 5 ? 1 : 2, k = i < 3 ? i - 1 : i < 5 ? i - 3.5 : 0; b.taper(k * 0.1, r * 0.055, 0, 0.09, 0.24, 0.05, 0.065, 0.21, GOLD, M); } break;
    case 'watch': FN.rbox(b, -0.09, 0, -0.08, 0.09, 0.07, 0.08, 0.01, 0x1f3a2c, F.CLOTH); b.cyl(0, 0.075, 0, 0.05, 0.02, 20, GOLD, M); b.cyl(0, 0.096, 0, 0.041, 0.003, 20, 0x16304a); b.boxMM(-0.018, 0.074, -0.08, 0.018, 0.084, 0.08, GOLD, M); b.boxMM(-0.09, 0.05, -0.09, 0.09, 0.2, -0.08, 0x1f3a2c, F.CLOTH, BT); break;
    case 'jewel': b.cyl(0, 0, 0, 0.07, 0.02, 16, 0x1c1a20); b.cyl(0, 0.02, 0, 0.05, 0.14, 12, 0x1c1a20, F.CLOTH, 'y', 0.06); b.sphere(0, 0.19, 0, 0.075, 0.06, 0.05, 12, 8, 0x1c1a20, F.CLOTH); for (let k = 0; k < 11; k++) { const a = Math.PI * (0.05 + k / 10 * 0.9); b.sphere(Math.cos(a) * 0.075, 0.2 - Math.sin(a) * 0.09, 0.055, 0.011, 0.011, 0.011, 6, 5, k === 5 ? 0x35c6ff : 0xf4faff, k === 5 ? F.EMIT : M); } break;
    case 'laptop': FN.rbox(b, -0.17, 0, -0.12, 0.17, 0.018, 0.12, 0.006, 0xb9bec4, M); b.push(new THREE.Matrix4().makeTranslation(0, 0.015, -0.12).multiply(new THREE.Matrix4().makeRotationX(-0.3))); b.boxMM(-0.17, 0, -0.012, 0.17, 0.23, 0, 0xb9bec4, M, BT); b.boxMM(-0.158, 0.012, 0, 0.158, 0.22, 0.002, 0x35c6e0, F.EMIT, BT); b.pop(); break;
    case 'vase': b.cyl(0, 0, 0, 0.05, 0.1, 18, 0x2f5fb0, 255, 'y', 0.1); b.cyl(0, 0.1, 0, 0.1, 0.12, 18, 0xf4f4f8, 255, 'y', 0.09); b.cyl(0, 0.22, 0, 0.09, 0.08, 18, 0x2f5fb0, 255, 'y', 0.035); b.cyl(0, 0.3, 0, 0.035, 0.06, 18, 0xf4f4f8, 255, 'y', 0.055); break;
    case 'statue': b.cyl(0, 0, 0, 0.09, 0.05, 18, 0x1c1a20, F.STONE); for (const x of [-0.018, 0.018]) b.cyl(x, 0.05, 0, 0.007, 0.16, 6, GOLD, M); b.sphere(0, 0.25, 0, 0.055, 0.055, 0.09, 12, 8, GOLD, M); b.cyl(0, 0.27, 0.07, 0.014, 0.12, 8, GOLD, M, 'y', 0.011); b.sphere(0, 0.4, 0.085, 0.024, 0.022, 0.028, 8, 6, GOLD, M); b.boxMM(-0.008, 0.375, 0.1, 0.008, 0.395, 0.135, 0x1c1a20, M, BT); break;
    case 'bag': FN.rbox(b, -0.17, 0, -0.07, 0.17, 0.22, 0.07, 0.03, 0xc4425a, F.CLOTH); b.boxMM(-0.03, 0.13, 0.07, 0.03, 0.17, 0.078, GOLD, M, BT); for (const s of [-1, 1]) b.boxMM(s * 0.09 - 0.008, 0.2, -0.008, s * 0.09 + 0.008, 0.34, 0.008, 0x8a2a3e, 255, BT); b.boxMM(-0.098, 0.33, -0.008, 0.098, 0.35, 0.008, 0x8a2a3e, 255, BT); break;
    case 'camera': FN.rbox(b, -0.075, 0, -0.035, 0.075, 0.1, 0.035, 0.01, 0x1c1c20); b.cyl(0, 0.05, 0.035, 0.036, 0.06, 16, 0x26262c, M, 'z'); b.cyl(0, 0.05, 0.095, 0.028, 0.002, 16, 0x6a8ab0, F.GLASS, 'z'); b.boxMM(-0.03, 0.1, -0.02, 0.03, 0.125, 0.025, 0x26262c); break;
    case 'egg': b.cyl(0, 0, 0, 0.06, 0.015, 18, GOLD, M); b.cyl(0, 0.015, 0, 0.012, 0.05, 8, GOLD, M, 'y', 0.035); b.sphere(0, 0.15, 0, 0.062, 0.088, 0.062, 18, 12, 0x1f9a8a, M); for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283; b.sphere(Math.cos(a) * 0.062, 0.15, Math.sin(a) * 0.062, 0.009, 0.009, 0.009, 6, 4, 0xfff2f6, F.EMIT); } b.cyl(0, 0.142, 0, 0.063, 0.016, 18, GOLD, M); b.sphere(0, 0.245, 0, 0.012, 0.014, 0.012, 7, 5, 0xff3f6a, F.EMIT); break;
    case 'guitar': b.cyl(0, 0.35, 0.02, 0.17, 0.06, 20, 0xb5341e, F.WOOD, 'z'); b.cyl(0, 0.58, 0.02, 0.13, 0.06, 20, 0xb5341e, F.WOOD, 'z'); b.boxMM(-0.025, 0.6, 0.06, 0.025, 1.1, 0.085, 0x3a2418, F.WOOD, BT); b.boxMM(-0.035, 1.1, 0.055, 0.035, 1.24, 0.08, 0xb5341e, F.WOOD, BT); b.boxMM(-0.05, 0.36, 0.08, 0.05, 0.5, 0.09, 0xf4f1ea, 255, BT); b.boxMM(-0.09, 0, -0.06, 0.09, 0.03, 0.12, 0x1c1a20, M); b.boxMM(-0.015, 0, -0.04, 0.015, 0.6, -0.02, 0x1c1a20, M); break;
    default: break;
  }
  return (GEO[kind] = b.build());
}
const artGeo = (k) => { const id = 'art' + k; if (!GEO[id]) { const b = new GeoBuilder(); FN.art(b, 0, 0, 0, 0, 1.25, 0.85, k); GEO[id] = b.build(); } return GEO[id]; };
const safeGeo = () => { if (GEO.safe) return GEO.safe; const b = new GeoBuilder(), M = F.METAL; b.boxMM(0, -0.335, -0.03, 0.67, 0.335, 0.03, 0x4a4e57, M, { bottom: true }); b.boxMM(0.04, -0.29, 0.03, 0.63, 0.29, 0.036, 0x5b6069, M, { bottom: true }); b.cyl(0.33, 0.06, 0.036, 0.11, 0.03, 26, 0x1c1d21, M, 'z'); b.cyl(0.33, 0.06, 0.066, 0.05, 0.03, 20, 0xc3c9ce, M, 'z'); b.boxMM(0.325, 0.12, 0.066, 0.335, 0.165, 0.068, 0xff5fa2, F.EMIT, { bottom: true }); for (let k = 0; k < 3; k++) { b.push(new THREE.Matrix4().makeTranslation(0.33, -0.17, 0.05).multiply(new THREE.Matrix4().makeRotationZ(k * 2.094))); b.boxMM(-0.012, 0, 0, 0.012, 0.09, 0.02, 0xc3c9ce, M, { bottom: true }); b.pop(); } return (GEO.safe = b.build()); };
const camGeo = () => { if (GEO.cam) return GEO.cam; const b = new GeoBuilder(); FN.rbox(b, -0.07, -0.07, -0.16, 0.07, 0.07, 0.14, 0.015, 0xe9ebee); b.cyl(0, 0, 0.14, 0.05, 0.03, 14, 0x111115, F.GLASS, 'z'); b.boxMM(0.03, 0.035, 0.141, 0.05, 0.055, 0.146, 0xff3030, F.EMIT, { bottom: true }); b.boxMM(-0.02, 0.06, -0.12, 0.02, 0.22, -0.08, 0x8a9096, F.METAL); return (GEO.cam = b.build()); };

// who guards what: patrols through the nodes of navOf (estates.js), * = stands there
const SHIFTS = [
  { out: [['step', 'fr', 'drive', 'fr'], ['bl', 'pl', 'gd0', 'gd1', 'pr', 'ter']], in: [['hall', 'liv0', 'liv', 'liv0', 'kit0', 'kit1']] },
  { out: [['step*'], ['fr', 'drive', 'frr', 'sr', 'br', 'sr'], ['bl', 'pl', 'gd0', 'gd1', 'pr', 'ter']], in: [['hall', 'lib0', 'lib', 'lib0', 'kit0', 'kit1', 'kit'], ['land', 'mas0', 'mas', 'mas0', 'land', 'lou']] },
  { out: [['step*'], ['drive', 'fr', 'fl', 'sl', 'bl', 'sl'], ['frr', 'sr', 'br', 'g0'], ['pl', 'gd0', 'gd1', 'pr', 'ter'], ['bal0', 'balc', 'bal1', 'balc']], in: [['hall', 'liv0', 'liv', 'liv0'], ['kit', 'off', 'off2', 'off'], ['land', 'mas0', 'mas', 'mas0'], ['g1*']] },
];
const HEY = ["Hey… who's that?", 'Hello? Somebody there?', 'You! This is private property.', '¿Quién anda ahí?', 'Did you hear that?'], LOUD = ['Intruder!', "They're on the property!", 'Contact! In the garden!', 'Call it in!'], LOST = ['Where did they go?', 'Lost them. Keep looking.', 'Check the garden!'];

// ------------------------------------------------------------------ the guards
class EstateGuard {
  constructor(mgr, r, c, route, i, inside) {
    Object.assign(this, { mgr, r, char: c, i, inside, post: route.length === 1, route: route.map((n) => n.replace('*', '')), at: 0, path: null, wait: rand(0, 2), look: rand(0, 6), seeT: rand(0, 0.25), sees: null, d: 99, fireCd: rand(0.7, 1.4), strafe: Math.random() < 0.5 ? 1 : -1, strafeT: 2, bodyT: rand(0, 1), warned: 0, check: null, lost: 0, stuck: 0 });
  }
  onHurt(from) { const pc = from && from.x !== undefined ? from : G.player.char; this.mgr.alarm(this.r, 'A guard got hurt', pc); }
  node() { const n = navOf(this.r.E).at, c = this.char; let b = null, bd = 1e9; for (const k in n) { const [x, z, y] = n[k], d = Math.hypot(x - c.x, z - c.z) + Math.abs(y - c.y) * 5; if (d < bd) { bd = d; b = k; } } return b; }
  // walk to a node by the links between them; true once there
  goto(k, speed, dt) {
    const E = this.r.E, { at, link } = navOf(E), c = this.char;
    if (!this.path || this.path.to !== k) {
      const from = this.node(), prev = { [from]: from }, q = [from];
      while (q.length && !(k in prev)) { const a = q.shift(); for (const b of link[a]) if (!(b in prev)) { prev[b] = a; q.push(b); } }
      const p = []; let a = k; while (a !== from && a in prev) { p.unshift(a); a = prev[a]; } p.unshift(from);
      if (p.length > 1) { const [ax, az, ay] = at[p[0]], [bx, bz] = at[p[1]]; if (Math.abs(ay - c.y) < 1 && (bx - ax) * (c.x - ax) + (bz - az) * (c.z - az) > 0) p.shift(); } // (already past the first one)
      this.path = { to: k, p };
    }
    const p = this.path.p; if (!p.length) { c.physics(dt, 0, 0); return true; }
    const [x, z] = at[p[0]], dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz);
    if (d < 0.55) { p.shift(); if (!p.length) { this.path = null; c.physics(dt, 0, 0); return true; } c.physics(dt, c.vx, c.vz); return false; }
    c.physics(dt, dx / d * speed, dz / d * speed, 8); c.yaw += angDiff(Math.atan2(dx, dz), c.yaw) * Math.min(1, dt * 6);
    this.stuck = Math.hypot(c.vx, c.vz) < speed * 0.25 ? this.stuck + dt : 0;
    if (this.stuck > 1.6) { this.stuck = 0; c.x = x; c.z = z; c.y = at[p[0]][2]; } // wedged behind a chair: step round it
    return false;
  }
  update(dt) {
    const c = this.char, r = this.r;
    if (c.dead) return;
    if (c.pose.state === 'ragdoll') { c.knockT -= dt; c.physics(dt, 0, 0, 3); if (c.knockT <= 0) { c.pose.state = 'stand'; c.pose.fall = 0; } return; }
    this.sense(dt);
    if (r.alarm) { this.fight(dt); return; }
    c.pose.aim = false; c.weapon = c.gun;
    if (this.sees && r.sus > 0.3) { c.physics(dt, 0, 0); c.yaw += angDiff(Math.atan2(this.sees.x - c.x, this.sees.z - c.z), c.yaw) * Math.min(1, dt * 4); return; }
    if (this.check) { // go and look where the noise came from
      const q = this.check;
      if (!q.done) { if (this.goto(q.node, 2.3, dt)) { q.done = true; this.wait = 0; } return; }
      c.physics(dt, 0, 0); this.wait += dt; c.yaw += Math.sin(this.wait * 2.2) * dt * 1.6; if (this.wait > 4) { this.check = null; this.wait = 0; } return;
    }
    if (this.wait > 0) { this.wait -= dt; c.physics(dt, 0, 0); this.look += dt; c.yaw += Math.sin(this.look * 1.3) * dt * 0.9; return; }
    if (this.goto(this.route[this.at], 1.35, dt)) { if (this.post) { this.wait = 6; const E = r.E, s = navOf(E).at[this.route[0]]; c.yaw = Math.atan2(c.x - (inHouse(E, s[0], s[1]) ? s[0] - 0.1 : E.cx), c.z - E.cz); } else { this.at = (this.at + 1) % this.route.length; this.wait = Math.random() < 0.45 ? rand(1, 3.5) : 0; } }
  }
  // eyes and ears: everybody on the property who shouldn't be
  sense(dt) {
    this.seeT -= dt; const c = this.char, r = this.r, M = this.mgr;
    if (this.seeT <= 0) {
      this.seeT = 0.22; this.sees = null; let best = 1e9;
      for (const o of M.intruders(r)) {
        const p = o.vehicle || o, dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), sneak = o.sneaking, range = r.alarm ? 46 : this.inside ? 15 : 22;
        if (d > range || d > best || Math.abs(o.y - c.y) > 6) continue;
        const ang = Math.abs(angDiff(Math.atan2(dx, dz), c.yaw)), sp = Math.hypot(o.vx || 0, o.vz || 0);
        const hears = !r.alarm && Math.abs(o.y - c.y) < 2 && d < (sneak || sp < 0.8 ? 1.1 : sp > 5.4 ? 8.5 : 3.6);
        if (!(r.alarm || ang < 0.95 || hears)) continue;
        if (!los(c.x, c.y + 1.55, c.z, p.x, p.y + (sneak ? 0.85 : 1.25), p.z)) { if (hears && sp > 5.4 && !this.check) this.hear(o.x, o.z, o.y); continue; }
        best = d; this.sees = o; this.d = d; this.range = range;
      }
      // somebody lying on the floor
      this.bodyT -= 0.22;
      if (!r.alarm && this.bodyT <= 0) { this.bodyT = 0.9; for (const g of r.guards) { const o = g.char; if (g === this || !o.dead || Math.abs(o.y - c.y) > 2) continue; const bx = o.x - c.x, bz = o.z - c.z; if (Math.hypot(bx, bz) < 12 && Math.abs(angDiff(Math.atan2(bx, bz), c.yaw)) < 0.9 && los(c.x, c.y + 1.55, c.z, o.x, o.y + 0.35, o.z)) { G.ui.speech(c, 'Man down! MAN DOWN!'); M.alarm(r, 'They found a body', o); return; } } }
    }
    if (!this.sees || r.alarm) return;
    let k = Math.max(0.3, 1.4 - this.d / this.range); if (this.sees.vehicle) k *= 1.6; if (this.sees.sneaking) k *= 0.55; if (this.sees.weapon && this.sees.weapon !== 'fist') k *= 1.3;
    M.raise(r, k * dt, 'A guard can see you', this);
  }
  hear(x, z, y) {
    if (this.r.alarm || this.char.dead) return;
    const n = navOf(this.r.E).at; let b = null, bd = 1e9; for (const k in n) { const d = Math.hypot(n[k][0] - x, n[k][1] - z) + Math.abs(n[k][2] - y) * 4; if (d < bd) { bd = d; b = k; } }
    this.check = { node: b }; this.path = null; if (G.t > this.warned) { this.warned = G.t + 9; G.ui.speech(this.char, pick(HEY)); }
  }
  fight(dt) {
    const c = this.char, r = this.r, tg = this.sees || this.mgr.target(r, c); c.weapon = c.gun;
    if (!tg) { c.pose.aim = false; if (this.goto(this.route[this.at], 2.6, dt)) this.at = (this.at + 1) % this.route.length; return; }
    const p = tg.vehicle || tg, dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz) || 1;
    if (!this.sees) { // go after them through the house
      c.pose.aim = false; this.lost += dt; if (this.lost > 7 && Math.random() < dt * 0.1) G.ui.speech(c, pick(LOST));
      if ((this.repath = (this.repath || 0) - dt) <= 0) { this.repath = 1.4; const n = navOf(r.E).at; let b = null, bd = 1e9; for (const k in n) { const q = Math.hypot(n[k][0] - p.x, n[k][1] - p.z) + Math.abs(n[k][2] - p.y) * 5; if (q < bd) { bd = q; b = k; } } this.hunt = b; this.path = null; }
      if (this.hunt) this.goto(this.hunt, this.post && this.lost < 3 ? 0.1 : 3.6, dt); return;
    }
    this.lost = 0; this.path = null;
    c.yaw += angDiff(Math.atan2(dx, dz), c.yaw) * Math.min(1, dt * 9); c.pose.aim = true;
    if ((this.strafeT -= dt) <= 0) { this.strafeT = rand(1.2, 3); this.strafe = -this.strafe; }
    const want = d > 20 ? 0.7 : d < 5 ? -0.5 : 0, k = this.inside ? 0.2 : 0.4; c.physics(dt, (dx / d * want - dz / d * k * this.strafe) * 3, (dz / d * want + dx / d * k * this.strafe) * 3);
    if ((this.fireCd -= dt) <= 0) {
      this.fireCd = rand(0.45, 1.1) + (r.E.tier === 1 ? 0.3 : 0); const oy = c.y + 1.45, m = 0.7 + d * 0.05, ex = p.x + rand(-m, m), ey = p.y + 1.1 + rand(-0.4, 0.4), ez = p.z + rand(-m, m), l = Math.hypot(ex - c.x, ey - oy, ez - c.z);
      G.weapons.fire(c, c.gun, c.x + (ex - c.x) / l * 0.6, oy, c.z + (ez - c.z) / l * 0.6, (ex - c.x) / l, (ey - oy) / l, (ez - c.z) / l, { dmgMul: 0.26 });
    }
  }
}

// ------------------------------------------------------------------ all the estates
export class Estates {
  constructor(scene) {
    this.scene = scene; this.runs = new Map(); this.open = null; this.inside = null; this.foes = []; this.prox = new Map(); this.t = 0; this.gardens = new Map(); this.crack = null; this.holdKey = null; this.holdT = 0; this.climb = null;
    G.save.data.estates = G.save.data.estates || {};
    for (const E of ESTATES) {
      const m = new THREE.Mesh(E.shellGeo, MAT.city); m.matrixAutoUpdate = false; m.updateMatrix(); m.receiveShadow = true; scene.add(m); E.shell = m;
      E.door = G.doors.add(Object.assign({}, E.gate, { locked: () => !this.unlocked(E, 'gate') && 'Locked. Go over the fence, or open it from inside', sp: 0.7 }));
      const P = plan(E), r = P.rect(-P.H, -P.Q, P.GX, P.Q), L = []; for (const [x, y, z] of [[-1, UF - 0.8, 2.5], [P.L, UF - 0.8, -2], [P.R, UF - 0.8, -3], [P.L, RF - 0.8, -3], [P.R, RF - 0.8, -3], [0, RF - 0.8, -3], [P.gate, 3, P.g0 + 4], [P.R, UF - 0.8, 3.6]]) { const q = P.at(x, z); L.push(q[0], y, q[1]); }
      E.zone = { x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z1, h: RF, lights: L, estate: E, test: (x, z) => inHouse(E, x, z) };
    }
    const hud = this.hud = document.createElement('div'); hud.id = 'estHud'; hud.style.display = 'none'; (document.getElementById('hud') || document.body).appendChild(hud);
    const cv = this.dial = document.createElement('canvas'); cv.id = 'safedial'; cv.width = cv.height = 320; cv.style.display = 'none'; (document.getElementById('hud') || document.body).appendChild(cv);
    bus.on('gunshot', (who, x, z, w) => { if (w === 'fist' || w === 'knife' || w === 'bat') return; for (const r of this.runs.values()) if (r.mine && !r.alarm && who && (who.isPlayer || who.remote) && dist(x, z, r.E.cx, r.E.cz) < 60) { if (inEstate(r.E, x, z, 6)) this.alarm(r, 'Gunshots!', { x, z, y: who.y || 0 }); else for (const g of r.guards) g.hear(x, z, 0); } });
    bus.on('playerWasted', () => this.stopCrack());
    bus.on('playerBusted', () => this.stopCrack());
    bus.on('netChanged', () => { if (!G.net.connected) { this.prox.clear(); this.foes.length = 0; for (const r of [...this.runs.values()]) if (!r.mine) this.drop(r); } });
  }
  // one pin per island on the map
  pins() { return ISLES.map((I) => { const L = ESTATES.filter((E) => E.isle === I.id), hard = L.filter((E) => E.tier > 2).length; return { key: 'isle:' + I.id, sub: 'mansions', name: I.name, label: `${L.length} mansions with safes and valuables${hard ? `, ${hard} of them heavily guarded` : ''}`, x: I.x, z: I.z + (I.kind === 'star' ? 0 : -64) }; }); }
  get zones() { return ESTATES.map((E) => E.zone); } // (main.js lights these like any other indoors)
  unlocked(E, k) { const r = this.runs.get(E.i); return !!(r && r.keys.has(k)); }
  run(E) { return this.runs.get(E.i); }

  // ================================================================ coming and going
  wake(E) { // somebody's near: the guards are on their rounds
    let r = this.runs.get(E.i); if (r) return r;
    r = { E, mine: true, alarm: false, sus: 0, seenT: 9, why: '', guards: [], keys: new Set(), panel: false, police: -1, t: 0, bag: 0, n: 0, cams: [], away: 0, body: null };
    this.runs.set(E.i, r); this.stock(r);
    if (E.tier < 2) r.keys.add('back'); if (E.tier < 3) r.keys.add('garage'); r.keys.add('balcony');
    const p = this.prox.get(E.i); if (p) { r.mine = false; r.owner = p.id; } else this.spawn(r);
    return r;
  }
  spawn(r) {
    const E = r.E, S = SHIFTS[E.tier - 1], n = navOf(E).at; let i = 0;
    for (const [list, inside] of [[S.out, false], [S.in, true]]) for (const route of list) {
      const at = n[route[0].replace('*', '')], c = new Character(pick(inside ? ['gangster', 'cit11'] : ['swat', 'gangster']), at[0], at[1], rand(0, 6));
      Object.assign(c, { y: at[2], hostile: true, mission: true, estate: true, keep: true, noCash: true, noCrime: true, gun: E.tier === 1 ? 'pistol' : E.tier === 2 ? (i % 2 ? 'smg' : 'pistol') : (i % 3 ? 'smg' : 'rifle') });
      c.health = [70, 85, 100][E.tier - 1]; c.armor = E.tier > 2 ? 25 : 0; c.weapon = c.gun; c.paint = [0.1, 0.1, 0.13]; c.paint2 = [0.08, 0.08, 0.1];
      c.brain = new EstateGuard(this, r, c, route, i++, inside); G.npc.add(c); r.guards.push(c.brain);
    }
  }
  // what's in the house this time
  stock(r) {
    const E = r.E, d = G.save.data.estates[E.id], fresh = !d || Date.now() - d.t > RESTOCK; if (d && fresh) { delete G.save.data.estates[E.id]; G.save.dirty(); }
    r.gone = new Set(fresh ? [] : d.n); r.day = fresh ? Math.floor(Date.now() / RESTOCK) : d.d; r.items = null;
  }
  note(r) { const r0 = G.save.data.estates[r.E.id]; G.save.data.estates[r.E.id] = { t: r0 ? r0.t : Date.now(), d: r.day, n: [...r.gone] }; G.save.dirty(); }
  value(E, kind, k) { const [, a, b] = LOOT[kind]; return Math.round((a + (b - a) * rn(k)) * [0.7, 1, 1.5][E.tier - 1] / 50) * 50; }
  show(E) { // the rooms, the doors, the things lying around
    if (this.open) this.hide();
    const r = this.wake(E), I = r.I = buildInside(E, this.scene), sd = E.seed + r.day * 17; this.open = r; E.shell.visible = false; r.items = [];
    for (const k in I.at) I.at[k].locked = () => !r.keys.has(k) && !r.alarm && (k === 'front' ? 'Locked. Pick it, or find another way in' : 'Locked');
    const order = I.spots.map((s, i) => i).sort((a, b) => rn(sd + a * 3.1) - rn(sd + b * 3.1)), want = [9, 13, 18][E.tier - 1]; let painted = 0;
    order.slice(0, want).forEach((i) => { const s = I.spots[i], kind = s.kinds[Math.floor(rn(sd + i * 7.7) * s.kinds.length)]; if (kind === 'painting' && painted++ > E.tier) return; this.item(r, i, kind, s.x, s.y, s.z, s.yaw, this.value(E, kind, sd + i * 1.3)); });
    I.safes.forEach((q, k) => {
      const S = q.S = { ...q, k, open: r.gone.has(100 + k), a: 0 }, g = new THREE.Group(); g.position.set(q.x, q.y, q.z); g.rotation.y = q.yaw; this.scene.add(g); S.g = g;
      const dr = S.door = new THREE.Mesh(safeGeo(), MAT.city); dr.position.set(-0.335, 0, 0.19); g.add(dr); if (S.open) { S.a = 1.9; dr.rotation.y = -1.9; }
      if (q.art) { const a = S.art = new THREE.Mesh(artGeo(E.seed % 4), MAT.city); a.position.set(-0.68, -0.42, 0.24); a.geometry = a.geometry.clone().translate(0.625, 0, 0); g.add(a); S.moved = S.open; if (S.open) a.rotation.y = -1.7; }
      if (S.open) this.fill(r, S);
    });
    if (!I.cams && E.tier > 1) this.cameras(r);
  }
  item(r, id, kind, x, y, z, yaw, v) {
    if (r.gone.has(id)) return; const m = new THREE.Mesh(kind === 'painting' ? artGeo((r.E.seed + id) % 4) : itemGeo(kind), MAT.city); m.position.set(x, y, z); m.rotation.y = yaw; m.castShadow = true; this.scene.add(m); r.items.push({ id, kind, x, y, z, v, m });
  }
  fill(r, S) { // what was behind the door: things you still have to grab
    const E = r.E, sd = E.seed + r.day * 17 + S.k * 50, set = E.tier === 1 ? ['cash', 'cash'] : E.tier === 2 ? ['gold', 'cash', 'jewel'] : ['gold', 'gold', 'cash', S.k ? 'jewel' : 'egg'];
    set.forEach((kind, i) => { const lx = -0.2 + (i % 2) * 0.4, ly = i < 2 ? -0.33 : 0.0, c = Math.cos(S.yaw), s = Math.sin(S.yaw); this.item(r, 200 + S.k * 10 + i, kind, S.x + lx * c + 0.1 * s, S.y + ly, S.z - lx * s + 0.1 * c, S.yaw, Math.round(this.value(E, kind, sd + i) * (kind === 'cash' ? 3 : 1.15) / 50) * 50); });
  }
  cameras(r) {
    const E = r.E, P = plan(E), list = [[P.H + 0.4, 3.0, P.Q + 0.3, 0.4, 0], [-P.H + 0.3, 3.1, -P.Q - 2.6, Math.PI, 1], ...(E.tier > 2 ? [[3.6, 3.2, -P.Q + 0.5, -0.5, 2], [-3.6, UF + 2.9, -P.Q + 0.4, 0.7, 3]] : [])];
    r.cams = list.map(([px, y, pz, a, k]) => { const [x, z] = P.at(px, pz), m = new THREE.Mesh(camGeo(), MAT.city); m.position.set(x, y, z); this.scene.add(m); const c = { x, y, z, yaw: E.yaw + P.g * a, m, k, hp: 20, dead: r.deadCams && r.deadCams.has(k), sees: false, t: k };
      c.tg = { cam: true, isTarget: true, assist: true, on: !c.dead, r: 0.3, x, y, z, hit: (dmg, who) => { if (c.dead || who !== G.player.char) return; if ((c.hp -= dmg) <= 0) { c.dead = true; c.tg.on = false; (r.deadCams = r.deadCams || new Set()).add(k); G.weapons.sparks(x, y, z, 14); bus.emit('sound', 'crash', x, z); m.rotation.x = 0.9; } } }; G.weapons.targets.push(c.tg); return c; });
  }
  hide() {
    const r = this.open, I = r && r.I; if (!r) return; this.open = null; this.stopCrack();
    if (I) { this.scene.remove(I.mesh); I.mesh.traverse((o) => { if (o.geometry && o.geometry.dispose) o.geometry.dispose(); }); for (const c of I.cols) G.city.removeCollider(c); for (const d of I.doors) G.doors.remove(d); for (const q of I.safes) if (q.S) this.scene.remove(q.S.g); }
    for (const it of r.items || []) this.scene.remove(it.m); r.items = null; r.I = null; r.E.shell.visible = true;
    for (const c of r.cams) { this.scene.remove(c.m); const i = G.weapons.targets.indexOf(c.tg); if (i >= 0) G.weapons.targets.splice(i, 1); } r.cams = [];
  }
  drop(r) { if (this.open === r) this.hide(); for (const g of r.guards) G.npc.remove(g.char); this.runs.delete(r.E.i); }

  // ================================================================ who's where
  *people() { const P = G.player; if (P.state === 'alive') yield P.char; if (G.net && G.net.connected) for (const q of G.net.remotes.values()) if (!q.char.hidden && !q.char.dead) yield q.char; }
  intruders(r) { if (r.listT !== G.t) { r.listT = G.t; r.list = [...this.people()].filter((c) => !(c.isPlayer && (c.hidden || (G.admin && G.admin.ghost))) && (inEstate(r.E, c.x, c.z, r.alarm ? 25 : -0.2) || (r.alarm && dist(c.x, c.z, r.E.cx, r.E.cz) < 60))); } return r.list; }
  target(r, c) { let b = null, bd = 1e9; for (const o of this.intruders(r)) { const d = dist(o.x, o.z, c.x, c.z); if (d < bd) { bd = d; b = o; } } return b; }
  raise(r, n, why, g) {
    if (r.alarm) return; const was = r.sus; r.sus = Math.min(1, r.sus + n); r.seenT = 0; r.why = why;
    if (g && was < 0.35 && r.sus >= 0.35) G.ui.speech(g.char, pick(HEY));
    if (r.sus >= 1) this.alarm(r, g ? 'Spotted by a guard' : why, g && g.sees);
  }
  alarm(r, why, at, net) { // at: whoever or whatever set it off
    if (r.alarm) return; r.alarm = true; r.sus = 1; r.police = r.panel ? -1 : [16, 13, 10][r.E.tier - 1]; r.siren = 0; for (const k of ['front', 'back', 'garage', 'gate']) r.keys.add(k);
    if (!net) this.send({ ev: 'loud', i: r.E.i, why });
    if (this.inside === r || this.near(r, 45)) { bus.emit('sound', 'wanted'); G.ui.bigText('Alarm', '#ff3b3b', r.panel ? `${why}. The line to the police is cut` : why); }
    const g = r.guards.find((q) => !q.char.dead); if (g) G.ui.speech(g.char, pick(LOUD));
    if (at && r.mine) for (const q of r.guards) if (!q.char.dead && !q.sees) { q.path = null; q.repath = rand(0, 1); }
  }
  near(r, d) { const c = G.player.char; return inEstate(r.E, c.x, c.z, d); }

  // ================================================================ per frame
  update(dt) {
    this.t += dt; const pc = G.player.char, v = pc.vehicle, px = v ? v.x : pc.x, pz = v ? v.z : pc.z, bay = px > 120 && px < 690 && pz > -480 && pz < 220;
    if ((this.scanT = (this.scanT || 0) - dt) <= 0) {
      this.scanT = 0.35; let best = null, bd = 1e9; const low = G.quality === 'low' || G.R.q && G.R.q.name === 'Low', gr = low ? 26 : 75; let made = false;
      if (bay || this.runs.size || this.gardens.size) for (const E of ESTATES) {
        const [lx, lz] = estateLocal(E, px, pz), d = Math.hypot(Math.max(0, Math.abs(lx) - E.w / 2), Math.max(0, Math.abs(lz) - E.d / 2)); E.far = d;
        if (d < bd || (d === bd && Math.abs(lx) < E.w / 2)) { bd = d; best = E; }
        const g = this.gardens.get(E.i); if (!g && d < gr && !made) { made = true; const m = new THREE.Mesh(buildGarden(E), MAT.city); m.matrixAutoUpdate = false; m.updateMatrix(); m.receiveShadow = true; this.scene.add(m); this.gardens.set(E.i, m); } else if (g && d > gr + 45) { this.scene.remove(g); g.geometry.dispose(); this.gardens.delete(E.i); }
        if (d < 55 && G.player.state === 'alive' && !G.player.interior) this.wake(E);
      }
      if (best && bd < 24 && !G.player.interior && (!this.open || (this.open.E !== best && !(this.inside === this.open)))) this.show(best); else if (this.open && this.open.E.far > 48) this.hide();
      for (const r of [...this.runs.values()]) { const far = Math.min(...[...this.people()].map((c) => dist(c.x, c.z, r.E.cx, r.E.cz))); if (far > 150 || (G.player.interior && !this.inside)) { r.away += 0.35; for (const g of r.guards) if (!g.char.dead && far > 170) g.char.hidden = true; if (r.away > KEEP_RUN || (far > 260 && !r.alarm && !r.n)) this.drop(r); } else { r.away = 0; for (const g of r.guards) g.char.hidden = false; } }
    }
    // whose land am I on
    let on = null; if (G.player.state === 'alive' && !G.player.interior && bay) for (const r of this.runs.values()) if (inEstate(r.E, pc.x, pc.z, -0.3)) { on = r; break; }
    if (on !== this.inside) { if (this.inside && !on) this.left(this.inside); this.inside = on; if (on && !on.met && !pc.vehicle) { on.met = true; G.ui.bigText(on.E.name, '#ffd2e6', `${on.E.isleName} · ${['Lightly guarded', 'Well guarded', 'A small army'][on.E.tier - 1]}`); if (!G.save.data.estTold) { G.save.data.estTold = 1; G.save.dirty(); setTimeout(() => G.ui.toast(G.isTouch ? 'Crouch to stay quiet, and take the guards from behind' : 'C to sneak. Take the guards from behind', 5200), 2600); } } }
    for (const r of this.runs.values()) this.tick(r, dt);
    if (this.crack) this.crackStep(dt); if (this.climb) this.climbStep(dt);
    this.sync(dt); this.drawHud(dt);
  }
  tick(r, dt) {
    r.t += dt; r.seenT += dt; if (!r.alarm && r.seenT > 0.6) r.sus = Math.max(0, r.sus - dt * 0.2);
    if (r.alarm) { // the siren, then the police
      if ((r.siren = (r.siren || 0) - dt) <= 0 && r.t < 1e9 && (r.sirenN = (r.sirenN || 0) + 1) < 40) { r.siren = 0.62; if (this.near(r, 60)) bus.emit('sound', 'alarm', r.E.cx, r.E.cz); }
      if (r.police > 0 && (r.police -= dt) <= 0) { r.police = 0; if (this.inside === r || this.near(r, 60)) { G.police.atLeast(Math.min(4, r.E.tier + 1)); G.ui.toast('The alarm company called the police', 3200); } }
      if (!this.intruders(r).length && r.mine) { r.calm = (r.calm || 0) + dt; if (r.calm > 45) { r.alarm = false; r.sus = 0; r.calm = 0; r.sirenN = 0; for (const g of r.guards) { g.path = null; g.check = null; } } } else r.calm = 0;
    }
    // the cameras turn, and watch
    for (const c of r.cams) {
      if (c.dead) continue; c.t += dt; const y = c.yaw + Math.sin(c.t * 0.5) * 0.8; c.m.rotation.set(r.panel ? 0.7 : 0.32, y, 0, 'YXZ'); if (r.panel || r.alarm) continue;
      const pc = G.player.char, dx = pc.x - c.x, dz = pc.z - c.z, d = Math.hypot(dx, dz);
      if (this.inside === r && d < 15 && !pc.hidden && Math.abs(angDiff(Math.atan2(dx, dz), y)) < 0.5 && Math.abs(pc.y - c.y) < 4.2 && (c.chk = (c.chk || 0) - dt, c.chk <= 0 ? (c.chk = 0.2, c.sees = los(c.x + Math.sin(y) * 0.3, c.y, c.z + Math.cos(y) * 0.3, pc.x, pc.y + 1.1, pc.z)) : c.sees)) this.raise(r, dt * (pc.sneaking ? 0.45 : 0.8), 'A camera can see you'); else c.sees = false;
    }
    if (r.I) for (const q of r.I.safes) { const S = q.S; if (S.open && S.a < 1.9) { S.a = Math.min(1.9, S.a + dt * 1.6); S.door.rotation.y = -S.a; } if (S.moved && S.art && S.art.rotation.y > -1.7) S.art.rotation.y = Math.max(-1.7, S.art.rotation.y - dt * 2); }
  }
  left(r) { // off the property with something in your pockets
    if (!r.bag) return; const clean = !r.alarm, bonus = clean ? Math.round(r.bag * 0.15 / 100) * 100 : 0, st = G.save.data.stats; st.mansions = (st.mansions || 0) + 1; if (bonus) G.loot.add(bonus);
    G.ui.bigText(clean ? 'Nobody saw a thing' : 'You got out', clean ? '#8dffc0' : '#ffd23f', `${r.n} thing${r.n === 1 ? '' : 's'} from ${r.E.name}: ${fmtMoney(r.bag)}${bonus ? ` · ${fmtMoney(bonus)} for a clean job` : ''}`); r.bag = 0; r.n = 0;
  }

  // ================================================================ what you can do here
  hold(key, secs, text, fn, tick) {
    const held = G.input.held.use, dt = G.dt; if (this.holdKey !== key) { this.holdKey = key; this.holdT = 0; }
    if (held) { this.holdT += dt; if (tick) tick(this.holdT); } else this.holdT = 0;
    G.places.setPrompt(held ? `${text}… ${Math.min(100, Math.round(this.holdT / secs * 100))}%` : `Hold E: ${text.toLowerCase()}`, null);
    if (this.holdT >= secs) { this.holdT = 0; this.holdKey = null; fn(); }
  }
  prompt() {
    const r = this.inside, P = G.player, c = P.char; if (this.crack) { G.places.setPrompt('Set the pin', () => this.press()); return; }
    if (!r || c.vehicle || P.activity || this.climb || !r.I) return; const I = r.I, E = r.E;
    const at = (x, y, z, d) => dist(c.x, c.z, x, z) < d && Math.abs(c.y - y) < 1.9;
    // a guard with their back to you
    if (!r.alarm) for (const g of this.guardsOf(r)) if (!g.dead && Math.abs(g.y - c.y) < 1.2 && dist(c.x, c.z, g.x, g.z) < 1.8 && Math.abs(angDiff(Math.atan2(c.x - g.x, c.z - g.z), g.yaw)) > 1.7) { G.places.setPrompt('Take them down', () => this.takedown(r, g)); return; }
    let best = null, bd = 1.35; for (const it of r.items) { const d = dist(c.x, c.z, it.x, it.z) + (it.kind === 'painting' ? -0.2 : 0); if (d < bd && it.y > c.y - 0.2 && it.y < c.y + 2) { bd = d; best = it; } }
    if (best) { const n = LOOT[best.kind][0]; if (best.kind === 'painting') this.hold('it' + best.id, 1.6, `Cutting ${n} out of its frame`, () => this.take(r, best)); else G.places.setPrompt(`Take ${n}`, () => this.take(r, best)); return; }
    for (const q of I.safes) { const S = q.S; if (S.open || !at(S.x, S.y - 1, S.z, 1.3)) continue; if (S.art && !S.moved) G.places.setPrompt('Look behind the painting', () => { S.moved = true; bus.emit('sound', 'click'); G.ui.toast('A safe. Of course there is', 2200); }); else G.places.setPrompt('Crack the safe', () => this.startCrack(r, S)); return; }
    if (!r.panel && at(I.panel.x, 0, I.panel.z, 1.3)) { this.hold('panel', 4, 'Cutting the alarm line', () => { r.panel = true; if (r.police > 0) r.police = -1; r.keys.add('gate'); this.send({ ev: 'panel', i: E.i }); bus.emit('sound', 'click'); G.ui.toast('Alarm line cut. The cameras are blind and nobody calls the police', 3800); }, () => { if (Math.random() < 0.06) bus.emit('sound', 'pick'); }); return; }
    if (!r.alarm) for (const k of ['front', 'back', 'garage']) { const d = I.at[k]; if (r.keys.has(k) || d.k > 0.1 || !at(d.x, d.y, d.z, 1.5) || (c.x - d.x) * d.fx + (c.z - d.z) * d.fz < 0) continue; this.hold('lock' + k, k === 'garage' ? 4 : 3, 'Picking the lock', () => { r.keys.add(k); this.send({ ev: 'key', i: E.i, k }); bus.emit('sound', 'click'); }, () => { if (Math.random() < 0.1) bus.emit('sound', 'pick'); }); return; }
    if (c.y < 1 && dist(c.x, c.z, E.trellis.at[0], E.trellis.at[1]) < 1.2) { G.places.setPrompt('Climb the trellis', () => { const [x, z] = E.trellis.at, [tx, tz] = E.trellis.top; this.climb = { t: 0, x, z, tx, tz, y: c.y }; c.yaw = Math.atan2(tx - x, tz - z); }); return; }
  }
  guardsOf(r) { return r.mine ? r.guards.map((g) => g.char) : [...((this.prox.get(r.E.i) || { m: new Map() }).m.values())]; }
  takedown(r, g) {
    const pc = G.player.char; pc.yaw = Math.atan2(g.x - pc.x, g.z - pc.z); pc.pose.punch = 1; bus.emit('sound', 'punch', g.x, g.z); g.lastDir = [Math.sin(pc.yaw) * 0.4, Math.cos(pc.yaw) * 0.4];
    if (r.mine) { g.health = 0; g.die(pc, 'fist'); } else this.send({ ev: 'hit', to: r.owner, i: r.E.i, id: g.proxyId, dmg: 999, w: 'fist', dx: f2(g.lastDir[0]), dz: f2(g.lastDir[1]) });
    if (!r.keys.has('front')) { r.keys.add('front'); r.keys.add('back'); r.keys.add('garage'); this.send({ ev: 'key', i: r.E.i, k: 'front' }); G.ui.toast('You took their keys', 2200); }
  }
  take(r, it, net) {
    const i = r.items ? r.items.indexOf(it) : -1; if (i < 0) return; r.items.splice(i, 1); this.scene.remove(it.m); r.gone.add(it.id); this.note(r); if (net) return;
    r.bag += it.v; r.n++; G.loot.add(it.v); G.player.char.pose.reach = 1; bus.emit('sound', it.kind === 'cash' || it.kind === 'gold' ? 'cash' : 'ping'); if (it.kind === 'cash') G.weapons.cash(it.x, it.y + 0.2, it.z); this.send({ ev: 'take', i: r.E.i, k: it.id });
  }
  climbStep(dt) {
    const k = this.climb, c = G.player.char, P = G.player; k.t += dt; const T = 2.1, u = Math.min(1, k.t / T); P.activity = null; if (P.state !== 'alive') { this.climb = null; return; }
    c.vx = c.vz = c.vy = 0; c.grounded = true; if (u < 0.86) { const q = u / 0.86; c.x = k.x; c.z = k.z; c.y = k.y + (UF - 0.4 - k.y) * q; } else { const q = (u - 0.86) / 0.14; c.x = k.x + (k.tx - k.x) * q; c.z = k.z + (k.tz - k.z) * q; c.y = UF - 0.4 + 0.45 * Math.min(1, q * 1.6); }
    c.pose.activity = 'climb'; c.pose.actT = k.t; if (u >= 1) { this.climb = null; c.pose.activity = null; c.y = UF; P.lastVy = 0; }
  }

  // ---------------------------------------------------------------- the safe: stop the dial on each number
  startCrack(r, S) { const P = G.player, c = P.char; c.yaw = Math.atan2(S.x - c.x, S.z - c.z); const act = { type: 'grab', t: 0, dur: 1e9 }; P.activity = act; this.crack = { r, S, act, need: r.E.tier + 2, got: 0, ang: 0, sp: 2.1, to: rand(1.5, 4.5), flash: 0, bad: 0 }; this.dial.style.display = 'block'; if (!this.told) { this.told = true; G.ui.toast(G.isTouch ? 'Tap when the needle is on the light' : 'E when the needle is on the light', 3600); } }
  stopCrack() { if (!this.crack) return; const k = this.crack; this.crack = null; this.dial.style.display = 'none'; if (G.player.activity === k.act) G.player.endActivity(false); }
  press() {
    const k = this.crack; if (!k) return; const d = Math.abs(angDiff(k.ang, k.to));
    if (d < 0.27) { k.got++; k.flash = 1; bus.emit('sound', 'pick'); bus.emit('sound', 'click'); if (k.got >= k.need) { const { r, S } = k; this.stopCrack(); this.openSafe(r, S); this.send({ ev: 'safe', i: r.E.i, k: S.k }); bus.emit('sound', 'vault'); return; } k.sp = -Math.sign(k.sp) * (2.1 + k.got * 0.45); k.to = k.ang + Math.sign(k.sp) * rand(2, 5); }
    else { k.bad = 1; k.got = Math.max(0, k.got - 1); bus.emit('sound', 'punch'); for (const g of k.r.guards) if (Math.abs(g.char.y - k.S.y) < 2.5 && dist(g.char.x, g.char.z, k.S.x, k.S.z) < 9) g.hear(k.S.x, k.S.z, k.S.y - 1); }
  }
  openSafe(r, S) { if (S.open) return; S.open = true; S.moved = true; r.gone.add(100 + S.k); this.fill(r, S); this.note(r); }
  crackStep(dt) {
    const k = this.crack, P = G.player; if (P.activity !== k.act || P.state !== 'alive' || this.inside !== k.r) { this.stopCrack(); return; }
    k.ang += k.sp * dt; k.flash = Math.max(0, k.flash - dt * 2.5); k.bad = Math.max(0, k.bad - dt * 2.5); k.act.t = 1; const x = this.dial.getContext('2d'), C = 160; x.clearRect(0, 0, 320, 320);
    x.fillStyle = 'rgba(14,7,22,.86)'; x.beginPath(); x.arc(C, C, 152, 0, 7); x.fill(); x.lineWidth = 3; x.strokeStyle = k.bad > 0 ? '#ff4d5e' : k.flash > 0 ? '#8dffc0' : '#ff5fa2'; x.stroke();
    x.save(); x.translate(C, C); for (let i = 0; i < 50; i++) { x.save(); x.rotate(i / 50 * Math.PI * 2); x.fillStyle = i % 5 ? 'rgba(255,255,255,.4)' : '#fff'; x.fillRect(-1, -140, i % 5 ? 1.5 : 2.5, i % 5 ? 9 : 16); x.restore(); }
    x.lineWidth = 18; x.lineCap = 'butt'; x.strokeStyle = 'rgba(255,210,63,.95)'; x.beginPath(); x.arc(0, 0, 108, k.to - Math.PI / 2 - 0.2, k.to - Math.PI / 2 + 0.2); x.stroke();
    x.rotate(k.ang); x.fillStyle = '#fff'; x.beginPath(); x.moveTo(-5, 0); x.lineTo(0, -124); x.lineTo(5, 0); x.fill(); x.fillStyle = '#2a1636'; x.beginPath(); x.arc(0, 0, 62, 0, 7); x.fill(); x.restore();
    const n = k.need; for (let i = 0; i < n; i++) { x.fillStyle = i < k.got ? '#8dffc0' : 'rgba(255,255,255,.25)'; x.beginPath(); x.arc(C + (i - (n - 1) / 2) * 20, C, 6.5, 0, 7); x.fill(); }
  }

  // ================================================================ the card in the corner
  drawHud() {
    const r = this.inside, el = this.hud; if (!r || G.player.vehicle || (G.missions.active && !r.bag && !r.alarm && r.sus < 0.02)) { if (this.hudK) { this.hudK = ''; el.style.display = 'none'; } return; }
    const left = r.items ? r.items.length + (r.I ? r.I.safes.filter((q) => !q.S.open).length : 0) : 0, k = [r.E.i, r.alarm, r.panel, r.bag, left, Math.round(r.sus * 40), r.why, Math.ceil(r.police)].join(); if (k === this.hudK) return; this.hudK = k; el.style.display = 'block';
    el.innerHTML = `<div class="hh-t">${escapeHtml(r.E.name)} · ${r.alarm ? 'Loud' : 'Quiet'}</div>${r.bag ? `<div class="hh-v">${fmtMoney(r.bag)}</div>` : ''}<div class="hh-b">${left ? `${left} thing${left === 1 ? '' : 's'} worth taking` : 'Nothing left worth taking'}${r.panel ? ' · alarm line cut' : ''}</div>${r.police > 0 ? `<div class="hh-v hot">Police called in ${Math.ceil(r.police)}</div>` : ''}${!r.alarm && r.sus > 0.02 ? `<div class="hh-s"><span class="eye"></span><i><b style="width:${Math.round(r.sus * 100)}%"></b></i><small>${escapeHtml(r.why)}</small></div>` : ''}`;
  }

  // ================================================================ online
  send(m) { if (G.net && G.net.connected) G.net.send(Object.assign({ t: 'est' }, m)); }
  hitFoe(c, dmg, w, dx, dz) { this.send({ ev: 'hit', to: c.estOwner, i: c.estI, id: c.proxyId, dmg: Math.round(dmg), w, dx: f2(dx || 0), dz: f2(dz || 0) }); }
  onNet(m) {
    const from = m.from, q = G.net.remotes.get(from); if (!q) return; const E = ESTATES[m.i | 0]; if (!E) return; const r = this.runs.get(E.i);
    switch (m.ev) {
      case 'g': {
        if (!Array.isArray(m.l)) break;
        if (r && r.mine) { if (String(from) < String(G.net.myId) || (m.a && !r.alarm)) { for (const g of r.guards) G.npc.remove(g.char); r.guards = []; r.mine = false; r.owner = from; } else break; } // two of us woke it up: one keeps it
        if (r) { r.owner = from; if (m.a && !r.alarm) this.alarm(r, 'The alarm is going', null, true); if (!m.a && r.alarm) { r.alarm = false; r.sus = 0; } if (!r.alarm && m.s > r.sus) { r.sus = Math.min(0.98, +m.s || 0); r.seenT = 0; r.why = 'A guard is suspicious'; } if (m.p) r.panel = true; }
        this.proxies(E, from, m.l); break;
      }
      case 'hit': { const g = r && r.mine && r.guards.find((x) => x.char.id === m.id); if (g && !g.char.dead) { if (m.w === 'fist' && m.dmg > 900) { g.char.lastDir = [clamp(+m.dx || 0, -1, 1), clamp(+m.dz || 0, -1, 1)]; g.char.health = 0; g.char.die(q.char, 'fist'); } else bus.emit('hitChar', g.char, clamp(+m.dmg || 0, 0, 300), q.char, m.w, clamp(+m.dx || 0, -1, 1), clamp(+m.dz || 0, -1, 1)); } break; }
      case 'loud': if (r) this.alarm(r, String(m.why || 'Alarm').slice(0, 40), null, true); break;
      case 'panel': if (r) { r.panel = true; if (r.police > 0) r.police = -1; r.keys.add('gate'); } break;
      case 'key': if (r) { r.keys.add(String(m.k).slice(0, 8)); if (m.k === 'front') { r.keys.add('back'); r.keys.add('garage'); } } break;
      case 'take': if (r) { const it = r.items && r.items.find((x) => x.id === m.k); if (it) this.take(r, it, true); else r.gone.add(m.k | 0); } break;
      case 'safe': if (r && r.I && r.I.safes[m.k | 0]) this.openSafe(r, r.I.safes[m.k | 0].S); break;
      default: break;
    }
  }
  proxies(E, from, l) {
    let p = this.prox.get(E.i); if (!p) this.prox.set(E.i, (p = { m: new Map() })); p.id = from; p.t = this.t; const seen = new Set();
    for (const e of l.slice(0, 14)) {
      const [id, model, x, y, z, yaw, st, walk, run, aim, gun] = e; if (![x, y, z, yaw].every(Number.isFinite)) continue; seen.add(id); let c = p.m.get(id);
      if (!c) { try { c = new Character(String(model).slice(0, 20), x, z, yaw); } catch (er) { continue; } Object.assign(c, { npcProxy: true, estFoe: true, estOwner: from, estI: E.i, proxyId: id, y, hostile: true, paint: [0.1, 0.1, 0.13], paint2: [0.08, 0.08, 0.1] }); p.m.set(id, c); }
      c.dead = st === 5; c.tgt = { x, y, z, yaw }; const o = c.pose; o.state = STATES[st] || 'stand'; o.walk = walk; o.run = run; o.aim = !!aim; c.weapon = GUNS[gun] || null; const down = c.dead || o.state === 'ragdoll';
      if (down && !c.rag && G.ragdolls) { c.vx = (x - c.x) * 6; c.vz = (z - c.z) * 6; G.ragdolls.start(c, [0, 1.2, 0], 'upper'); } else if (!down && c.rag) G.ragdolls.stop(c, false);
    }
    for (const id of [...p.m.keys()]) if (!seen.has(id)) p.m.delete(id);
    this.relist();
  }
  relist() { this.foes.length = 0; for (const p of this.prox.values()) for (const c of p.m.values()) this.foes.push(c); }
  sync(dt) {
    if (!G.net || !G.net.connected) return;
    for (const [i, p] of [...this.prox]) if (this.t - p.t > 3 || !G.net.remotes.has(p.id)) { this.prox.delete(i); this.relist(); const r = this.runs.get(i); if (r && !r.mine) { r.mine = true; if (r.E.far < 90) this.spawn(r); } } // whoever ran it is gone: mine now
    const k = 1 - Math.exp(-10 * dt); for (const c of this.foes) { const t = c.tgt; if (!t || c.rag) continue; const far = Math.abs(t.x - c.x) + Math.abs(t.z - c.z) > 10 ? 1 : k; c.x += (t.x - c.x) * far; c.y += (t.y - c.y) * k; c.z += (t.z - c.z) * far; c.yaw += angDiff(t.yaw, c.yaw) * k; c.vx = (t.x - c.x) * 10; c.vz = (t.z - c.z) * 10; c.animate(dt); }
    if ((this.sendT = (this.sendT || 0) - dt) > 0) return; this.sendT = 0.14;
    for (const r of this.runs.values()) {
      if (!r.mine || !r.guards.length) continue; const to = [...G.net.remotes].filter(([, q]) => !q.char.hidden && dist(q.char.x, q.char.z, r.E.cx, r.E.cz) < 110).map(([id]) => id); if (!to.length) continue;
      const l = r.guards.filter((g) => !g.char.dead || G.t - (g.char._dt = g.char._dt || G.t) < 40).map((g) => { const c = g.char, p = c.pose; return [c.id, c.model, f2(c.x), f2(c.y), f2(c.z), f2(c.yaw), c.dead ? 5 : Math.max(0, STATES.indexOf(p.state)), f2(p.walk), f2(p.run), p.aim ? 1 : 0, Math.max(0, GUNS.indexOf(c.weapon || null))]; });
      for (const id of to) this.send({ ev: 'g', to: id, i: r.E.i, l, a: r.alarm ? 1 : 0, s: f2(r.sus), p: r.panel ? 1 : 0 });
    }
  }
}
