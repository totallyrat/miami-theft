// Fist fights. Throw a punch at somebody and the two of you are in one: the camera comes in close, you circle each other
// with your hands up, you punch in combinations (jab, straight, hook, uppercut) and slip theirs. A slipped punch leaves
// them open for a moment, and the next one you land counts for more. They do the same to you.
//  * somebody with a gun in their hands: the first thing you do is take it off them and throw it away. From then on it's fists
//  * people off the street are too shocked to run for three seconds. Most go down on the second or third punch, and one
//    in five decides to hit back
//  * against a few at once they take turns
// Works for everybody: the player here (step), whoever they fight (drives), and people playing along online (net.js).
import * as THREE from './three.js';
import { G, bus, clamp, rand, smooth, angDiff, pick, how } from './game.js';
import { MAT } from './render.js';
import { weaponGeo } from './characters.js';

// one punch: how long it takes, when it lands (0 to 1 of that), how hard, how far they get thrown about
const PUNCH = {
  1: { d: 0.36, a: 0.34, m: 0.85, w: 0.8, zone: 'head' }, 2: { d: 0.42, a: 0.36, m: 1.1, w: 1.1, zone: 'head' }, 3: { d: 0.46, a: 0.38, m: 1.25, w: 1.3, zone: 'body' }, 5: { d: 0.46, a: 0.38, m: 1.3, w: 1.3, zone: 'head' }, 4: { d: 0.66, a: 0.4, m: 1.9, w: 2.2, zone: 'head' },
};
const COMBO = [[1, 2, 3, 4], [1, 2, 5, 4], [2, 3, 2, 4]];
const REACH = 1.62, NEAR = 2.5, GRAB = 2.9, LET_GO = 5.2, SLIP = 0.4;
const MAD = ['You picked the wrong one!', 'Oh, you want to go?', 'That\'s it!', 'Come on then!'], NOGUN = ['Hey! My gun!', 'Give that back!', 'You\'ll regret that', 'No gun? No problem'];
const alive = (t) => t && !t.dead && !t.hidden && !t.removed && !t.vehicle && (t.isPlayer ? G.player.state === 'alive' : t.health > 0);
const up = (t) => t.pose.state === 'stand' && !(t.pose.getup > 0.25);

export class Fists {
  constructor() {
    this.foe = null; this.k = 0; this.cd = 0; this.n = 0; this.nT = 0; this.set = COMBO[0]; this.sw = null; this.slipCd = 0; this.slipT = 0; this.open = 0; this.push = [0, 0]; this.guns = []; this.turn = null; this.turnT = 0; this.warn = 0; this.lastT = 0; this.slowT = 0;
    const el = (this.el = document.createElement('div')); el.id = 'foebar'; el.innerHTML = '<i></i>'; el.style.display = 'none'; (document.getElementById('hud') || document.body).appendChild(el); this.bar = el.firstChild; this.v = new THREE.Vector3();
  }
  get on() { return !!this.foe; }
  // can you use your hands right now?
  ok() { const P = G.player, c = P.char; return P.equipped === 'fist' && P.state === 'alive' && !P.limited && !P.activity && !c.vehicle && !c.swimming && !c.deck && c.pose.state === 'stand' && !(G.cutscene && G.cutscene.active); }
  armed(c) { return !!c.weapon && c.weapon !== 'drill' && c.weapon !== 'fist'; }
  // whoever is in front of you, the closest to where you're looking (or steering)
  find(max, all) {
    const P = G.player, c = P.char, mv = G.input.move, Y = P.camYaw; let a = this.foe ? Math.atan2(this.foe.x - c.x, this.foe.z - c.z) : Y;
    if (Math.hypot(mv.x, mv.y) > 0.4) a = Math.atan2(Math.sin(Y) * mv.y - Math.cos(Y) * mv.x, Math.cos(Y) * mv.y + Math.sin(Y) * mv.x);
    let best = null, bs = 1e9;
    for (const o of G.allChars()) {
      if (o === c || !alive(o) || !up(o) || o.friendly || (o.invulnerable && !all) || Math.abs(o.y - c.y) > 1.2) continue;
      const dx = o.x - c.x, dz = o.z - c.z, d = Math.hypot(dx, dz), off = Math.abs(angDiff(Math.atan2(dx, dz), a)); if (d > max || off > (d < 1.4 ? 1.5 : 0.95)) continue;
      const s = d + off * 1.3; if (s < bs) { bs = s; best = o; }
    }
    return best;
  }

  // ------------------------------------------------------------ you: throwing one
  attack(w) {
    const P = G.player, c = P.char, S = c.pose; if (this.sw && !this.sw.done || this.cd > 0) return;
    if (G.t - this.nT > 1) this.n = 0; if (!this.n) this.set = pick(COMBO);
    const tg = this.find(NEAR) || this.find(REACH + 0.3, true), gun = this.find(GRAB), arm = gun && this.armed(gun) && !gun.remote ? gun : null, d = tg ? Math.hypot(tg.x - c.x, tg.z - c.z) : 9;
    if (arm && !(tg && tg !== arm && d < 1.2)) { this.takeGun(arm); return; }
    const kind = this.set[this.n % 4], p = PUNCH[kind], big = this.open > 0;
    S.punK = kind; S.pun = 0.001; S.punD = p.d; S.punA = p.a; S.dodge = 0; S.sneak = 0; c.sneaking = false;
    this.sw = { kind, p, tg, dmg: w.dmg * (1 + P.fit().str / 100) * p.m * (big ? 1.5 : 1), big, done: false }; this.cd = p.d * (kind === 4 ? 1.05 : 0.86); P.fireCd = 0.02; this.n++; this.nT = G.t; this.lastT = G.t;
    bus.emit('sound', 'swing', c.x, c.z);
    if (tg && !tg.invulnerable && !(tg.remote && G.net.sameGang(tg.remoteId))) { this.engage(tg); this.push = this.step1(c, tg, 1.02, p.d * p.a); this.slipFrom(tg); }
  }
  // a quick step to the right distance, there by the time it lands
  step1(c, tg, at, secs) { const dx = tg.x - c.x, dz = tg.z - c.z, d = Math.hypot(dx, dz) || 1, v = clamp((d - at) / Math.max(0.08, secs), -2, 9); return [dx / d * v, dz / d * v, secs]; }
  engage(tg) {
    if (this.foe === tg) return; const first = !this.foe; this.foe = tg; this.lost = 0; if (!first) return;
    const d = G.save.data; if ((d.fistTips || 0) < 2) { d.fistTips = (d.fistTips || 0) + 1; G.save.dirty(); G.ui.toast(how('Keep tapping the fist to punch, and dodge when they swing at you', 'Click to punch. Space dodges, with A or D to the side', 'R2 punches. Cross dodges, with the stick to the side'), 4200); }
  }
  // the gun first: both hands on it, a turn, and off it goes
  takeGun(tg) {
    const c = G.player.char, S = c.pose, id = tg.weapon; S.punK = 6; S.pun = 0.001; S.punD = 0.95; S.punA = 0.22; S.dodge = 0; c.sneaking = false;
    this.sw = { kind: 6, tg, id, grab: false, done: false }; this.cd = 0.95; this.n = 0; this.nT = this.lastT = G.t; this.engage(tg); this.push = this.step1(c, tg, 0.82, 0.2);
    if (!tg.npcProxy) { const H = G.hurt.of(tg); H.stag = Math.max(H.stag, 0.9); tg.pose.aim = false; } // (too close to do anything about it)
    bus.emit('sound', 'grab', c.x, c.z);
  }
  // does the punch land?
  land(dt) {
    const s = this.sw, c = G.player.char, S = c.pose; if (!s) return; if (!(S.pun > 0)) { if (s.id && s.grab && !s.done) this.letGo(s); this.sw = null; return; }
    const tg = s.tg, fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
    if (s.kind === 6) {
      if (!s.grab && S.pun >= S.punA) {
        s.grab = true; if (!alive(tg) || Math.hypot(tg.x - c.x, tg.z - c.z) > 1.7) { s.done = true; return; }
        tg.zone = 'gun'; bus.emit('hitChar', tg, 3, c, 'fist', fx, fz); tg.weapon = null; tg._wShown = null; c.weapon = c._wShown = s.id; bus.emit('sound', 'cuff', c.x, c.z); G.pad.shake(0.5, 0.7, 0.12);
      } else if (s.grab && !s.done && S.pun >= 0.62) this.letGo(s);
      return;
    }
    if (s.done || S.pun < S.punA) return; s.done = true;
    let o = tg; if (!alive(o) || Math.hypot(o.x - c.x, o.z - c.z) > REACH) o = this.find(REACH, true);
    if (o && !(o.pose.state === 'ragdoll') && this.reaches(c, o)) {
      if (this.slipping(o)) { bus.emit('sound', 'swing', o.x, o.z); this.sw = null; } // they saw it coming
      else {
        const y = c.y + (s.p.zone === 'head' ? 1.55 : 1.15), mx = c.x + (o.x - c.x) * 0.72, mz = c.z + (o.z - c.z) * 0.72; o.zone = s.p.zone; o.lift = s.kind === 4 ? 3.2 : 1.2; this.last = s.p; this.lastTo = o; this.bigHit = s.big; this.open = 0;
        bus.emit('hitChar', o, s.dmg, c, 'fist', fx, fz); bus.emit('sound', 'punch', o.x, o.z); if (s.kind === 4 || s.big) bus.emit('sound', 'thud', o.x, o.z);
        G.weapons.fistPuff(mx, y, mz); G.weapons.shake = Math.max(G.weapons.shake, s.kind === 4 || s.big ? 0.2 : 0.09); c.freeze = o.freeze = s.kind === 4 || s.big ? 0.075 : 0.04; if (s.kind === 4) G.pad.shake(1, 0.8, 0.2);
      }
    }
    bus.emit('gunshot', c, c.x, c.z, 'fist'); // (people around you notice)
  }
  reaches(a, b) { const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1; return d < REACH && Math.abs(b.y - a.y) < 1.4 && (dx * Math.sin(a.yaw) + dz * Math.cos(a.yaw)) / d > 0.45; }
  letGo(s) { const c = G.player.char; s.done = true; if (c._wShown === s.id) c._wShown = null; c.weapon = null; this.toss(s.id, c, c.yaw - 1.9); }

  // ------------------------------------------------------------ you: your feet, while you're in one. True: this was your turn (player.js)
  step(dt, input) {
    const P = G.player, c = P.char, S = c.pose; this.cd -= dt; this.slipCd -= dt; this.open -= dt; if (this.slipT > 0) this.slipT -= dt;
    if (!this.ok()) { if (this.foe) this.leave(); if (this.sw && this.sw.id && this.sw.grab && !this.sw.done) this.letGo(this.sw); this.sw = null; return false; }
    if (input.pressed.enter && this.foe && !(this.sw && !this.sw.done)) { this.leave(); this.lastT = -9; return false; }
    this.land(dt); this.keep(dt);
    const f = this.foe; if (!f && !(this.sw && this.push[2] > 0)) return false;
    // where to: around them, in and out. Running takes you out of it
    const mv = input.move, Y = P.camYaw; let wx = Math.sin(Y) * mv.y - Math.cos(Y) * mv.x, wz = Math.cos(Y) * mv.y + Math.sin(Y) * mv.x; const m = Math.hypot(wx, wz); if (m > 1) { wx /= m; wz /= m; }
    const dx = f ? f.x - c.x : Math.sin(c.yaw), dz = f ? f.z - c.z : Math.cos(c.yaw), d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d, run = input.held.sprint && m > 0.3 && !(S.pun > 0) && wx * ux + wz * uz < 0.3;
    if (input.pressed.jump && this.slipCd <= 0 && c.grounded && (!this.sw || this.sw.kind !== 6)) this.slip(wx, wz, m, ux, uz);
    let sp = run ? 6 : S.pun > 0 ? 1 : 2.7, vx = wx * sp, vz = wz * sp;
    if (this.slipT > 0) { const q = this.slipT / SLIP; vx = this.sv[0] * q; vz = this.sv[1] * q; }
    else if (this.push[2] > 0) { this.push[2] -= dt; vx = this.push[0]; vz = this.push[1]; }
    else if (f && d < 0.9 && up(f)) { const inn = vx * ux + vz * uz, a = Math.min(0, inn) - 7 * (0.9 - d); vx += (a - inn) * ux; vz += (a - inn) * uz; } // (not through them)
    c.physics(dt, vx, vz, this.slipT > 0 || this.push[2] > 0 ? 30 : 13);
    const face = run ? Math.atan2(wx, wz) : f ? Math.atan2(dx, dz) : c.yaw; c.yaw += angDiff(face, c.yaw) * Math.min(1, dt * 14);
    S.guardTo = run ? 0 : 1; S.sneak = smooth(S.sneak || 0, 0, 12, dt); S.aim = P.aiming = false; S.drill = false; P.nearVehicle = null; P.updateAimDir(); if (!(this.sw && this.sw.id && this.sw.grab)) c.weapon = null; P.fireCd -= dt;
    if ((input.firePressed || input.fireHeld) && this.slipT < 0.12) this.attack(P.melee());
    if (input.slot >= 0) G.ui.slotKey(input.slot);
    c.animate(dt); return true;
  }
  // out of the way: sideways, or straight back. For a moment nothing can touch you
  slip(wx, wz, m, ux, uz) {
    const c = G.player.char, S = c.pose, side = m > 0.3 ? wx * uz - wz * ux : 0, s = Math.abs(side) > 0.35 ? Math.sign(side) : m > 0.3 && wx * ux + wz * uz < -0.3 ? 0 : (this.alt = -(this.alt || 1)); // (+1 is your left)
    if (this.sw && !this.sw.done) this.sw = null; S.pun = 0; S.dodge = 0.001; S.dodgeS = s; this.slipT = SLIP; this.slipCd = 0.62; const v = s ? 5.2 : 5.6; this.sv = s ? [uz * s * v - ux * 0.8, -ux * s * v - uz * 0.8] : [-ux * v, -uz * v];
    bus.emit('sound', 'swing', c.x, c.z); G.pad.shake(0, 0.35, 0.06); this.lastT = G.t;
  }
  // keep the one you're fighting, or pick up the next. Nobody left: back to normal
  keep(dt) {
    const c = G.player.char; let f = this.foe;
    if (f) {
      const d = Math.hypot(f.x - c.x, f.z - c.z), runs = !f.brawl && !f.npcProxy && !(f.hz && (f.hz.shock > 0 || f.hz.stag > 0)) && up(f) && d > 3.2, down = !up(f); this.lost = runs || d > LET_GO || down ? (this.lost || 0) + dt : 0;
      if (!alive(f) || f.invulnerable || this.lost > (down ? 1.4 : 0.4) || G.t - this.lastT > 9) f = this.foe = null;
    }
    if (!f || !up(f) || Math.hypot(f.x - c.x, f.z - c.z) > 3) { let b = null, bd = 2.8; for (const o of G.npc.chars) if (o !== f && o.brawl && o.brawl.t === c && alive(o) && up(o) && !o.invulnerable) { const d = Math.hypot(o.x - c.x, o.z - c.z); if (d < bd) { bd = d; b = o; } } if (b) { this.lastT = G.t; if (this.foe) { this.foe = b; this.lost = 0; } else this.engage(b); } }
    if (!this.foe && c.pose.guardTo) c.pose.guardTo = G.t - this.lastT < 1.2 ? 1 : 0;
  }
  leave() { this.foe = null; G.player.char.pose.guardTo = 0; }
  // somebody's fist is on its way to you: false if it hits nothing but air
  hurtMe(from, dx, dz) {
    const c = G.player.char, S = c.pose; if (G.player.state !== 'alive') return true;
    if (this.slipT > 0.06) { this.slipped(from); return false; }
    G.hurt.flinch(c, Math.random() < 0.6 ? 'head' : 'body', dx || 0, dz || 0, 0.9); if (S.punK !== 6) { if (S.pun > 0 && S.pun < S.punA) { S.pun = 0; this.sw = null; } this.n = 0; }
    if (!c.vehicle && !c.deck && c.grounded) { c.vx += (dx || 0) * 2.4; c.vz += (dz || 0) * 2.4; } c.freeze = 0.04; this.lastT = G.t; G.weapons.shake = Math.max(G.weapons.shake, 0.16); return true;
  }
  // you slipped it: they've overreached
  slipped(from) {
    this.open = 1.1; this.cd = Math.min(this.cd, 0); const d = G.save.data; if ((d.slips || 0) < 4) { d.slips = (d.slips || 0) + 1; G.save.dirty(); }
    if (from && from.brawl) { from.brawl.cd = Math.max(from.brawl.cd, 1.1); const H = G.hurt.of(from); H.stag = Math.max(H.stag, 0.55); }
    G.pad.shake(0.1, 0.8, 0.09); if (!(G.net && G.net.connected) && (G.timeScale || 1) === 1) { G.timeScale = 0.35; this.slowT = performance.now() + 190; }
  }

  // ------------------------------------------------------------ them: seeing it coming
  slipping(o) { return o.pose.dodge > 0.02 && o.pose.dodge < 0.75; }
  odds(o) { const H = o.hz; if (o.remote || o.npcProxy || o.choked || !up(o) || G.t < (o.slipAt || 0) || o.pose.pun > 0 || H && H.stag > 0.12) return 0; return G.hurt.civ(o) && !o.brawl ? 0.12 : o.model === 'swat' || H && H.tough ? 0.36 : o.isCop ? 0.3 : 0.26; }
  slipFrom(o) { if (this.open > 0 || Math.random() > this.odds(o)) return; this.theySlip(o); }
  theySlip(o) {
    const P = o.pose; P.dodge = 0.08; P.dodgeS = Math.random() < 0.72 ? (Math.random() < 0.5 ? 1 : -1) : 0; o.slipAt = G.t + rand(1.3, 2.4); bus.emit('sound', 'swing', o.x, o.z);
    if (o.brawl) { o.brawl.cd = Math.min(o.brawl.cd, rand(0.25, 0.5)); this.turn = o; } else if (G.hurt.civ(o)) G.hurt.shock(o, G.player.char); // (missed, but it's given them a fright all the same)
  }
  // the punch counts for this much: less than nothing if they slip it (only decided here when it comes from far away)
  before(c, dmg, from, zone) { if (from && from.remote && zone !== 'gun' && Math.random() < this.odds(c)) { this.theySlip(c); return -1; } return dmg; }
  // it landed and they're still awake
  took(c, from, zone, dx, dz) {
    const H = G.hurt.of(c), mine = from && from.isPlayer, p = mine && this.lastTo === c && this.last ? this.last : PUNCH[2], big = mine && this.bigHit; H.from = from; this.bigHit = false;
    if (from && (zone === 'gun' || this.armed(c)) && (from.isPlayer || from.remote)) { const id = c.weapon || c.gun; if (c.health < 5000) c.disarmed = true; if (!mine || zone !== 'gun') this.toss(id, c, c.yaw + 1.7); c.weapon = c._wShown = null; G.hurt.stagger(c, 'arm', dx, dz, 0.75); if (Math.random() < 0.6) G.ui.speech(c, pick(NOGUN)); this.brawl(c, from); return; }
    if (c.pose.state === 'ragdoll' || !G.hurt.canFall(c)) { if (c.pose.state !== 'ragdoll') G.hurt.flinch(c, zone, dx, dz); return; }
    const civ = !c.brawl && G.hurt.civ(c); H.hits += p.w > 2 ? 1.6 : 1;
    // off the street: seldom the first, often the second or third. The ones who came to fight take more
    const n = H.hits, fall = H.tough ? 0 : civ ? (n < 2 ? 0.14 : n < 3 ? 0.55 : n < 4 ? 0.85 : 1) : n < 3 ? (big && n > 1 ? 0.3 : 0) : clamp((n - 2) * 0.24 + (p.w > 2 ? 0.3 : 0) + (big ? 0.2 : 0) - (c.armor > 30 ? 0.15 : 0), 0, 1);
    if (Math.random() < fall) { if (civ) H.sore = 7; else H.sore = 2.5; G.hurt.down(c, dx, dz, p.zone, 1.6 + p.w * 0.7, civ ? rand(3, 4.4) : rand(1.9, 3), civ ? rand(2.3, 2.9) : rand(1.3, 1.7), p.w > 2 ? 2.6 : 0.9); return; }
    G.hurt.stagger(c, zone, dx, dz, civ ? 0.45 : H.tough ? 0.16 : 0.24 + p.w * 0.08); if (c.pose.pun > 0 && c.pose.pun < (c.pose.punA || 0.5)) { c.pose.pun = 0; if (c.brawl) c.brawl.sw = false; }
    if (civ) { if (H.brave === undefined) H.brave = !c.cashier && Math.random() < 0.2; G.hurt.shock(c, from); } else if (from && (from.isPlayer || from.remote)) this.brawl(c, from);
  }
  // this one is going to fight t
  brawl(c, t) { if (!t || c.brain && c.brain.spec && c.brain.spec.tower) return; if (c.brawl && c.brawl.t === t) { c.brawl.t0 = G.t; return; } if (c.brawl) { c.brawl.t = t; return; } c.brawl = { t, cd: rand(0.7, 1.2), side: Math.random() < 0.5 ? 1 : -1, sideT: rand(1, 2.4), t0: G.t, sw: false }; if (!c.disarmed && Math.random() < 0.6) G.ui.speech(c, pick(MAD)); }
  over(c) { const P = c.pose; c.brawl = null; P.guardTo = 0; if (this.turn === c) this.turn = null; }

  // ------------------------------------------------------------ them: fighting. True: their own brain has to wait
  drives(c, dt) {
    const B = c.brawl; if (!B) return false; const T = B.t, P = c.pose;
    if (G.cutscene && G.cutscene.active) { P.guardTo = 0; c.physics(dt, 0, 0); return true; }
    if (c.isCop && !c.guard && T.isPlayer && !(G.police.stars > 0)) { c.disarmed = false; this.over(c); return false; }
    const dx = T.x - c.x, dz = T.z - c.z, d = Math.hypot(dx, dz) || 1, civ = !c.disarmed && !c.hostile && !c.isCop && !c.mission && !c.guard && !c.gang;
    if (!alive(T) || T.isPlayer && G.player.interior && Math.abs(T.y - c.y) > 6) { P.guardTo = 0; if (!c.disarmed || !T || T.removed) { this.over(c); return false; } c.physics(dt, 0, 0); return true; }
    // with a gun of their own still on them they'd rather use that, once there's room or you have yours out
    const out = T.isPlayer ? G.player.isGun() : !!T.weapon; if (!c.disarmed && (d > 6.5 || out && d > 2.2 || G.t - B.t0 > 25)) { this.over(c); if (civ) G.hurt.flee(c); return false; }
    c.weapon = null; P.aim = false; P.handsUp = false; P.activity = null; P.guardTo = d < 7 ? 1 : 0; c.yaw += angDiff(Math.atan2(dx, dz), c.yaw) * Math.min(1, dt * 9); if (d > 60) { c.physics(dt, 0, 0); return true; }
    const flat = Math.abs(T.y - c.y) < 1.6, down = !up(T); B.cd -= dt; if ((B.sideT -= dt) <= 0) { B.sideT = rand(1.1, 2.8); B.side = -B.side; }
    if (P.pun > 0 && B.sw) { // on its way. The first half is them winding up: that's when to move
      if (T.isPlayer && P.pun < P.punA) { this.warn = 0.12; this.lastT = G.t; }
      if (P.pun >= P.punA) {
        B.sw = false; if (d < REACH && flat && !down) { const L = B.hard ? 1.6 : 1; bus.emit('hitChar', T, (civ ? rand(4, 7) : rand(6, 10)) * L * (c.hz && c.hz.tough ? 1.2 : 1), c, 'fist', dx / d, dz / d); if (!(T.isPlayer && this.slipT > 0.06)) { bus.emit('sound', 'punch', T.x, T.z); G.weapons.fistPuff(T.x - dx / d * 0.25, T.y + 1.5, T.z - dz / d * 0.25); c.freeze = 0.04; } }
        else if (T.isPlayer && this.slipT > 0) this.slipped(c);
      }
      const v = P.pun < P.punA && d > 1.05 ? 2.6 : 0; c.physics(dt, dx / d * v, dz / d * v, 12); return true;
    }
    // one at a time: the others wait for their turn, a step further out
    const my = !this.turn || this.turn === c || !alive(this.turn) || !this.turn.brawl || !up(this.turn) || G.t > this.turnT; if (T.isPlayer && my && B.cd < 0.5 && d < 3.2) { this.turn = c; if (G.t > this.turnT) this.turnT = G.t + 3; }
    const at = T.isPlayer && !my ? 2.3 : B.cd > 0.35 ? 1.5 : 1.12, run = d > 4; let v = d > at + 0.12 ? (run ? 5.4 : 2.5) : d < at - 0.35 ? -1.9 : 0, sd = d < 3.4 ? B.side * 0.95 : 0; if (P.dodge > 0) { sd = (P.dodgeS || 0) * 2.6; v = P.dodgeS ? v * 0.3 : -3; }
    c.physics(dt, dx / d * v + dz / d * sd, dz / d * v - dx / d * sd, 9);
    if (d < 1.45 && flat && B.cd <= 0 && my && !down && !(P.dodge > 0)) {
      B.hard = Math.random() < 0.2; const kind = B.hard ? 4 : pick([1, 2, 2, 3, 5]); P.punK = kind; P.pun = 0.001; P.punD = B.hard ? 1.05 : rand(0.78, 0.9); P.punA = B.hard ? 0.56 : 0.52; B.sw = true; const again = !B.hard && Math.random() < 0.28; B.cd = P.punD + (again ? 0.05 : civ ? rand(1.1, 2) : rand(0.7, 1.5)); if (!again) this.turnT = G.t + P.punD + 0.1;
      if (Math.random() < 0.4) bus.emit('sound', 'grunt', c.x, c.z);
    }
    return true;
  }

  // ------------------------------------------------------------ a gun through the air, and where it ends up
  toss(id, c, yaw) {
    if (!id || typeof id !== 'string') return; if (this.guns.length > 11) this.drop1(0); let g; try { g = weaponGeo(id); } catch (e) { return; }
    const m = new THREE.Mesh(g, MAT.lite), v = rand(4.2, 5.8); m.castShadow = true; m.position.set(c.x + Math.sin(yaw) * 0.55, c.y + 1.35, c.z + Math.cos(yaw) * 0.55); G.R.scene.add(m);
    this.guns.push({ m, vx: Math.sin(yaw) * v, vy: rand(3.2, 4.4), vz: Math.cos(yaw) * v, s: rand(9, 14), t: 0, y: c.y, hits: 0, yaw: rand(0, 6), fl: c.floorRef || null }); bus.emit('sound', 'swing', c.x, c.z);
  }
  drop1(i) { const g = this.guns[i]; G.R.scene.remove(g.m); g.m.geometry.dispose(); this.guns.splice(i, 1); }
  update(dt) {
    if (this.slowT && performance.now() > this.slowT) { this.slowT = 0; if (G.timeScale === 0.35 && !(G.cutscene && G.cutscene.active)) G.timeScale = 1; }
    this.warn = Math.max(0, this.warn - dt); this.k = smooth(this.k, this.foe ? 1 : 0, this.foe ? 5 : 3.5, dt); if (this.k < 0.002) this.k = 0;
    for (let i = this.guns.length - 1; i >= 0; i--) {
      const g = this.guns[i], p = g.m.position; g.t += dt; if (g.t > 26) { this.drop1(i); continue; } if (g.still) { if (g.t > 25) g.m.scale.setScalar(Math.max(0.01, 26 - g.t)); continue; }
      g.vy -= 17 * dt; let nx = p.x + g.vx * dt, nz = p.z + g.vz * dt; const o = _hit; if (G.city.collideCircle(nx, nz, 0.12, p.y - 0.3, o)) { nx = o.x; nz = o.z; const n = g.vx * o.nx + g.vz * o.nz; if (n < 0) { g.vx -= 1.5 * n * o.nx; g.vz -= 1.5 * n * o.nz; } }
      p.x = nx; p.z = nz; p.y += g.vy * dt; const fl = g.fl ? g.fl.y : Math.max(-1.3, G.map.groundY(nx, nz, p.y + 0.5)), gy = (Math.abs(fl - g.y) < 0.4 ? g.y : fl) + 0.045;
      if (p.y < gy) { p.y = gy; if (fl < -1) { this.drop1(i); bus.emit('sound', 'splash', nx, nz); continue; } g.hits++; if (g.hits < 4) bus.emit('sound', 'gundrop', nx, nz); g.vy *= -0.32; g.vx *= 0.55; g.vz *= 0.55; g.s *= 0.5; if (Math.abs(g.vy) < 0.7) { g.still = true; g.m.rotation.set(0, g.yaw, Math.PI / 2); continue; } }
      g.yaw += g.s * dt * 0.5; g.m.rotation.set(g.t * g.s, g.yaw, g.hits ? Math.PI / 2 : g.t * 3);
    }
    this.hud();
  }
  // how much they still have in them, over their head
  hud() {
    const f = this.foe, cam = G.camera; let show = f && up(f) && !f.npcProxy && G.player.state === 'alive'; if (show) { const v = this.v.set(f.x, f.y + 2.02 - (f.pose.dodge > 0 ? 0.2 : 0), f.z).project(cam); if (v.z > 1 || Math.abs(v.x) > 0.95 || Math.abs(v.y) > 0.95) show = false; else { this.hp = Math.max(this.hpOf === f ? this.hp : 1, f.health); this.hpOf = f; this.el.style.transform = `translate(${((v.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - v.y) / 2 * innerHeight).toFixed(1)}px) translate(-50%,-50%)`; const k = clamp(f.health / Math.max(60, this.hp), 0.02, 1); if (this.w !== k) { this.w = k; this.bar.style.width = k * 100 + '%'; } this.el.classList.toggle('open', this.open > 0); } }
    if (show !== this.shown) { this.shown = show; this.el.style.display = show ? 'block' : 'none'; }
  }
  // "Dodge", the first few times one is coming (ui.js)
  tip() { return this.warn > 0 && this.on && (G.save.data.slips || 0) < 4 && !G.isTouch ? { text: 'Dodge', key: 'Space' } : null; }
}
const _hit = { x: 0, z: 0, nx: 0, nz: 0, hit: 0 };
