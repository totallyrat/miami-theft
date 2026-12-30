// Equalix Part Two, chapter 13: "Insider Trading". Priya Nair is on the 6:40 Airport Express with one suitcase. Meridian
// bought every other ticket. Gustavo has packed you a parachute and won't say why.
//   the roof     out of the gold helicopter onto the last carriage. The people up there have parachutes too, and use them
//   the inside   a trolley with somewhere to be, and the quiet carriage
//   the gap      somebody lets go of the back of the train, with you on it
//   first class  Priya, who hits people with nine years of paperwork; a helicopter looking in at the windows
//   the end      there's no driver and no brake. There is, however, a parachute
// The train: train.js. The scenes: expressscenes.js. Die on the way and you start again inside, or in first class.
import * as THREE from './three.js';
import { GeoBuilder, F } from './models.js';
import { MAT } from './render.js';
import * as FN from './furniture.js';
import { G, bus, rand, clamp, pick, angDiff } from './game.js';
import { P2 } from './hollow.js';
import { Op } from './op.js';
import { Train, sees, FL, RF, CEIL, REAR, FRONT, ROWS, RLEN, FLEN, HATCH, HATCH5, TROLLEY, CAR } from './train.js';
import { trainBrief, dropScene, splitScene, priyaScene, cabScene, stopScene, tableScene } from './expressscenes.js';

export const PRI = 'Priya Nair', PA = 'Airport Express';
export const PRIYA = { model: 'cit02', paint: [0.11, 0.11, 0.14], paint2: [0.11, 0.11, 0.14], skin: [0.62, 0.43, 0.31] };
export const SUIT = { paint: [0.33, 0.34, 0.37], paint2: [0.33, 0.34, 0.37], skin: [0.86, 0.66, 0.5] };   // Meridian wears grey
const SUITS = ['cit04', 'cit01', 'cit03'], SKIN = [[0.86, 0.66, 0.5], [0.55, 0.38, 0.27], [0.74, 0.55, 0.42], [0.92, 0.74, 0.6]], { GOLDS } = P2, GREY = '#c8ccd6';
export const suit = (i) => ({ ...SUIT, skin: SKIN[i % 4] });
const SAY = ['Ticket, please.', 'Meridian sends its regards!', "This carriage is reserved!", 'Mind the upholstery!', 'You are not on the list!', 'Please remain seated!'];

// one of Meridian's people, on the train: everything in the train's own coordinates
class RailBrain {
  constructor(c, E, rig, o = {}) { Object.assign(this, { char: c, E, rig, st: 'pick', t: 0, cd: rand(0.6, 1.4), wait: 0, path: [], sd: Math.random() < 0.5 ? 1 : -1, hot: false, roof: false, peeks: 0, shots: 0 }, o); }
  cool() { if (this.hot) { this.hot = false; this.E.hot--; } }
  onHurt() {
    const c = this.char; if (this.roof && !c.out) { if (9999 - c.health >= this.hp) { this.cool(); c.out = true; this.E.bail(c); } return; } if (this.st === 'peek' && Math.random() < 0.5) { this.cool(); this.st = 'hide'; this.t = rand(0.7, 1.5); }
  }
  walk(dt, lx, lz, sp) { const c = this.char, y = this.rig.yaw, l = Math.hypot(lx, lz) || 1, a = lx / l * sp, b = lz / l * sp, cs = Math.cos(y), sn = Math.sin(y); c.physics(dt, a * cs + b * sn, -a * sn + b * cs, 10); }
  turn(lx, lz, dt, k = 9) { const c = this.char; c.yaw += angDiff(this.rig.yaw + Math.atan2(lx, lz), c.yaw) * Math.min(1, dt * k); }
  update(dt) {
    const c = this.char, K = c.deck, E = this.E, P = G.player, pc = P.char, q = pc.deck; if (c.dead || c.out) { this.cool(); return; } if (!K || K.v !== this.rig || !E.run) return; c.weapon = c.gun; c.sneaking = c.low = false;
    if (G.cutscene.active || P.state !== 'alive' || !q || q.v !== this.rig) { this.cool(); c.pose.aim = false; c.physics(dt, 0, 0); return; } if (this.wait > 0) { this.wait -= dt; c.physics(dt, 0, 0); return; }
    const dx = q.x - K.x, dz = q.z - K.z, d = Math.hypot(dx, dz) || 1, same = Math.abs(q.y - K.y) < 1.6; if ((this.seeT = (this.seeT || 0) - dt) <= 0) { this.seeT = 0.25; this.sees = same && d < 34 && sees(this.rig, K.x, K.y + 1.5, K.z, q.x, q.y + (pc.sneaking ? 0.8 : 1.3), q.z); } this.cd -= dt;
    if (d < 2.6 && this.sees && this.st !== 'open') { this.cool(); this.st = 'open'; this.t = rand(1, 2); }
    if (this.st === 'pick') { const s = E.cover(this, q, K); this.spot = s; if (s) { s.c = c; this.path = [[clamp(K.x, -0.2, 0.2), K.z], [clamp(s.x, -0.2, 0.2), s.z], [s.x, s.z]]; if (this.roof) this.path = [[s.x > 0 ? 1.15 : -1.15, K.z], [s.x > 0 ? 1.15 : -1.15, s.z], [s.x, s.z]]; this.st = 'go'; this.t = 7; } else { this.st = 'open'; this.t = rand(2, 4); } }
    if (this.st === 'go') { const w = this.path[0]; this.t -= dt; if (!w) { this.st = 'hide'; this.t = rand(0.3, 0.8); return; } const ex = w[0] - K.x, ez = w[1] - K.z, e = Math.hypot(ex, ez); if (e < 0.3 || this.t < 0) { this.path.shift(); return; } this.walk(dt, ex, ez, Math.min(4.2, 1 + e * 4)); if (Math.hypot(c.vx, c.vz) < 0.7 && (this.stuck = (this.stuck || 0) + dt) > 0.6) { this.stuck = 0; this.path.shift(); } this.turn(ex, ez, dt); c.pose.aim = false; return; }
    if (this.st === 'hide') { c.sneaking = c.low = true; c.pose.aim = false; c.physics(dt, 0, 0); this.turn(dx, dz, dt, 6); if (this.spot && q.z > this.spot.z - 0.3) { this.st = 'pick'; return; } if ((this.t -= dt) > 0) return; if (this.peeks >= 3) { this.peeks = 0; this.st = 'pick'; } else if (E.hot < 2) { E.hot++; this.hot = true; this.st = 'peek'; this.peeks++; this.t = rand(1.3, 2.1); this.shots = c.gun === 'smg' ? 4 : 2; this.cd = rand(0.35, 0.6); } else this.t = rand(0.3, 0.8); return; }
    if (this.st === 'peek') { c.pose.aim = true; c.physics(dt, 0, 0); this.turn(dx, dz, dt, 12); if (this.cd <= 0 && this.sees) { this.cd = c.gun === 'smg' ? 0.16 : rand(0.35, 0.55); E.shot(c, pc.x, pc.y + 1.1, pc.z, { dmg: 0.15, spread: clamp(d / 13, 0.35, 1.1) }); if (--this.shots <= 0) this.t = 0; } if ((this.t -= dt) <= 0) { this.cool(); this.st = 'hide'; this.t = rand(0.9, 1.9); } return; }
    // no cover: sideways, now and then a shot
    c.pose.aim = this.sees; this.turn(dx, dz, dt); const lim = this.roof ? 1.1 : 0.32; if (K.x * this.sd > lim) this.sd = -this.sd; const w = !this.sees ? 1 : d > 9 ? 0.8 : d < 3.4 ? -0.8 : 0; this.walk(dt, this.sd * 0.7, Math.sign(dz) * w, this.sees ? 1.7 : 3.2); if (this.cd <= 0 && this.sees && E.hot < 2) { this.cd = rand(0.55, 1.1); E.shot(c, pc.x, pc.y + 1.1, pc.z, { dmg: 0.15, spread: clamp(d / 11, 0.4, 1.2) }); } if ((this.t -= dt) <= 0) this.st = 'pick';
  }
}

export class Express extends Op {
  constructor(scene) {
    super(scene); this.T = null; this.hot = 0;
    bus.on('missionFailed', (def, why) => { if (def && def.id === 'eqx13') this.end(false, why); }); bus.on('missionComplete', (def) => { if (def && def.id === 'eqx13') { delete G.save.data.p2cp; G.save.dirty(); this.end(true); } });
  }
  get quiet() { return !!this.run; }
  train() { return this.T || (this.T = new Train(this.scene)); }
  meet(ch, done) {
    this.end(false, '', true); const cp = G.save.data.p2cp, P = G.player; this.begin({ stage: 'brief', cp: cp === 'inside' || cp === 'front' ? cp : null, out: 0 }); this.hot = 0; this.gear(); this.sky('fair');
    if (this.run.cp) { G.ui.toast(cp === 'inside' ? 'Back on the train' : 'Back in first class', 2600); done(); } else trainBrief(this, () => { if (this.run && P.state === 'alive') done(); });
  }
  jeff() { const r = this.run; return r.j && !r.j.removed ? r.j : (r.j = this.friend(P2.JEFF, 'jeffery')); }
  priya() { const r = this.run; return r.p && !r.p.removed ? r.p : (r.p = this.friend(PRIYA, 'priya')); }
  // onto the train, wherever you were
  ready(s, v) { const T = this.train(), P = G.player, pc = P.char; if (pc.vehicle) P.exitVehicle(false); if (P.interior) P.leaveInteriors(); G.police.clear(); G.R.hour = clamp(G.R.hour, 17.2, 17.8); T.show(true); T.lean = 0; T.v = v; T.jump(s); P.cinematic = false; return T; }
  me(rig, x, y, z, yaw = 0) { const P = G.player, pc = P.char; P.activity = null; pc.pose.activity = null; pc.pose.state = 'stand'; pc.pose.sitBlend = 0; pc.hidden = false; pc.interior = null; for (const q of [this.T.front, this.T.rear]) q.riders.delete(pc); rig.board(pc, x, y, z); pc.yaw = rig.yaw + yaw; P.camYaw = pc.yaw; P.camPitch = 0.12; pc.floorRef = null; this.arm(); pc.weapon = P.equipped; }
  // Meridian's people. o: { gun, hp, roof, wait, swat }
  man(rig, x, y, z, o = {}) { const r = this.run, c = this.foe(SUITS[r.n % 3], suit(r.n), 0, 0, 0, { y: 20, hp: o.roof ? 9999 : o.hp || 56, gun: o.gun || (r.n % 3 === 1 ? 'smg' : 'pistol') }); if (o.roof) { c.health = c.maxHealth = 9999; } rig.board(c, x, y, z); c.yaw = rig.yaw + Math.PI; c.brain = new RailBrain(c, this, rig, { roof: !!o.roof, hp: o.hp || 56, wait: o.wait || 0 }); return c; }
  get left() { const r = this.run; return r.chars.filter((c) => c.foe && !c.dead && !c.out && !c.removed).length; }
  // off the roof they go
  bail(c) { const r = this.run; r.out++; this.T.eject(c, c.deck && Math.abs(c.deck.x) > 0.1 ? Math.sign(c.deck.x) : 0); bus.emit('sound', 'whoosh', c.x, c.z); G.ui.speech(c, pick(['I have a parachute!', 'This was in the brochure!', "I'm taking the scenic route!", 'Wheee-- I mean, retreat!'])); if (r.out === 1) this.say(['you', "They've all got parachutes.", 0.2], ['j', 'Of COURSE they have. Do you know what the insurance is on a train?']); if (r.out === 3) G.ui.bigText('ALL CHANGE', GREY, 'Three passengers left early'); }
  spotsOf(rig) { // what you can crouch behind, in the rig's coordinates
    if (rig._sp) return rig._sp; const S = []; const add = (zc, L) => { for (const [z, x] of L) for (const s of [-1, 1]) S.push({ x: s * x, z: zc + z, c: null }); }; if (rig === this.T.rear) for (const zc of [REAR[1], REAR[2], REAR[3]]) add(zc, ROWS.map((z) => [z + 0.56, 1.1])); else { add(FRONT[0], [[-4.0, 1.1], [-1.75, 1.15], [1.3, 1.1], [3.5, 1.1]]); add(FRONT[1], [[-5.9 + 2.55, 1.3], [1.4, 1.3], [2.95, 1.3]]); } return (rig._sp = S);
  }
  roofSpots(rig) { return rig._rs || (rig._rs = (rig === this.T.rear ? REAR : FRONT).flatMap((z) => [{ x: -0.35, z: z + 3.55, c: null }, { x: 0.35, z: z + 3.55, c: null }])); }
  cover(b, q, K) { const S = b.roof ? this.roofSpots(b.rig) : this.spotsOf(b.rig), c = b.char; let best = null, bs = 1e9; for (const s of S) { if (s.c === c) s.c = null; if (s.c && !s.c.dead && !s.c.out && !s.c.removed) continue; const d = s.z - q.z; if (d < 2.6 || d > 17) continue; const sc = Math.abs(d - 7) + Math.abs(s.z - K.z) * 0.7 + rand(0, 4); if (sc < bs) { bs = sc; best = s; } } return best; }
  move(dt) { if (this.run && this.T) this.T.move(dt); }
  pa(line, gap = 0.6) { this.more([PA, line, gap]); }
  streaks(dt) { const T = this.T, pc = G.player.char, [fx, fz] = T.dir; if (Math.random() < dt * 26) G.weapons.emit(pc.x + fx * 9 + rand(-5, 5) * fz, pc.y + rand(0.2, 3), pc.z + fz * 9 - rand(-5, 5) * fx, -fx * 10, 0, -fz * 10, 0.55, 0.03, 1, 1, 1, 0.35, 0, 0); if ((this.run.clk = (this.run.clk || 0) - dt) < 0) { this.run.clk = 13 / Math.max(4, T.v); bus.emit('sound', 'thud', pc.x + fx * 14, pc.z + fz * 14); } }
  // off the side? Not on this train
  hold(rig, x, y, z) { const P = G.player, pc = P.char; if (P.state !== 'alive' || G.decks.hop || rig.has(pc)) return; this.me(rig, x, y, z); pc.pose.aim = false; P.hurt(12); G.ui.toast('Hold on to something', 1800); bus.emit('sound', 'thud', pc.x, pc.z); }
  // out of road? The lights flicker, and there's more of it
  loop() { const T = this.T; if (T.s > T.lo + 12) return; G.ui.fade(); bus.emit('sound', 'rattle', G.player.char.x, G.player.char.z); T.jump(1910); }

  // ================================================================ 1: the roof
  roofStart() {
    const r = this.run, T = this.ready(1925, 11), P = G.player; r.stage = 'roof'; r.t = 0; r.wv = 0; r.out = 0; T.hatch.visible = T.hatch5.visible = true; T.hatch.position.set(0, RF, HATCH); T.hatch.rotation.set(0, 0, 0); T.trolley.visible = false; T.lever.visible = true; T.set(1925, 0); T.jump(1925, 0); this.me(T.rear, 0.2, RF, REAR[0] - 2.6); P.camPitch = 0.16;
    for (const [z, x, w] of [[REAR[1] - 4.5, 0.6, 1.1], [REAR[1] + 4.6, -0.6, 1.5], [REAR[1] - 1.5, -0.9, 2.1]]) this.man(T.rear, x, RF, z, { roof: true, hp: 46, wait: w }); G.ui.bigText('INSIDER TRADING', GOLDS, 'Get to the yellow hatch, two carriages on'); this.say(['j', "You're on the train! He's on the TRAIN! I'm going to be sick!", 0.8], ['j', "The next station has a roof. It's lower than you are. I'd hurry.", 3]);
  }
  roofTick(dt) {
    const r = this.run, T = this.T, R = T.rear, P = G.player, pc = P.char, q = pc.deck; r.t += dt; const room = T.s - 1574; T.v += (clamp(room / 9, 3.4, 11) - T.v) * Math.min(1, dt * 0.8); this.streaks(dt); this.hold(R, 0, RF, REAR[0]); if (!q || q.v !== R) return false; const d = HATCH - q.z, [x, y, z] = R.world(0, RF, HATCH); void y;
    if (r.wv === 0 && (q.z > REAR[0] + 6 || r.t > 9)) { r.wv = 1; for (const [a, b, w] of [[REAR[2] + 4.4, 0.7, 0.3], [REAR[2] + 5.6, -0.7, 0.8]]) this.man(R, b, RF, a, { roof: true, hp: 46, wait: w }); this.say(['j', 'Two more! Where are they KEEPING them all?']); } if (room < 130 && !r.warn) { r.warn = 1; bus.emit('sound', 'wanted'); this.say([PA, 'We are now approaching Government Center. Passengers on the roof are advised not to be.', 0.4]); }
    G.ui.objective(d > 1.4 ? `Get to the yellow hatch: ${Math.round(d)} m. The station: ${Math.max(0, Math.round(room / 10) * 10)} m` : 'Drop inside');
    if (Math.abs(q.z - HATCH) < 1.5 && q.y > RF - 0.5) G.places.setPrompt('Drop inside', () => { r.in = true; }, [x, z]); if (room <= 0 && !r.in) { r.in = true; P.hurt(30); G.weapons.shake = 0.7; G.pad.shake(1, 1, 0.5); bus.emit('sound', 'crash1', pc.x, pc.z); G.ui.bigText('MIND THE ROOF', '#ffb35a', 'You fell in through the hatch'); } if (!r.in) return false;
    for (const c of r.chars) if (c.foe && !c.out && !c.dead) { c.out = true; T.eject(c); } r.drop = true; return true;
  }

  // ================================================================ 2: inside
  insideStart() {
    const r = this.run, cp = r.cp === 'inside' && !r.drop, T = cp ? this.ready(1820, 13) : this.T, R = T.rear; r.stage = 'inside'; r.t = 0; r.wv = 0; r.tr = { z: TROLLEY, v: 0, on: false, hit: 0, w: [-0.46, 0.46, TROLLEY - 0.66, TROLLEY + 0.66, FL, FL + 1.02] }; if (cp) T.set(T.s, 0); this.clearFoes(); this.me(R, 0, FL + (cp ? 0 : 1.1), HATCH); bus.emit('sound', 'thud', G.player.char.x, G.player.char.z); G.ui.fade(); T.hatch.position.set(0.75, RF, HATCH - 0.3); T.hatch.rotation.set(0, 0.5, 0); T.lever.visible = true;
    T.trolley.visible = true; T.trolley.position.set(0, FL, TROLLEY); R.plan.walls = R.plan.walls.filter((w) => !w.tr); r.tr.w.tr = 1; R.plan.walls.push(r.tr.w); const Z = REAR[2]; for (const [z, x, w] of [[Z + 1.3, 1.1, 0.2], [Z + 3.2, -1.1, 0.5], [Z + 5.1, 0, 0.9], [Z + 6.2, 0.2, 1.4]]) this.man(R, x, FL, z, { wait: w });
    this.say([PA, 'Welcome to the Airport Express. The buffet is now open. Please do not shoot the buffet.', 0.6], ['you', "There's nobody on this train.", 0.2], ['j', 'Meridian bought every ticket. Three hundred and twelve of them. Priya bought ONE.', 4]);
  }
  kick() { const r = this.run, k = r.tr, pc = G.player.char; k.on = true; k.v = 8.6; pc.pose.reach = 0.4; bus.emit('sound', 'crash1', pc.x, pc.z); G.weapons.shake = Math.max(G.weapons.shake, 0.25); G.pad.shake(0.8, 0.4, 0.15); }
  trolley(dt) {
    const r = this.run, T = this.T, R = T.rear, k = r.tr, pc = G.player.char; if (!k || k.gone) return; if (!k.on) { const q = pc.deck; if (q && q.v === R && Math.abs(q.z - (k.z - 1.1)) < 0.9 && Math.abs(q.x) < 0.8) { const [x, , z] = R.world(0, FL, k.z); G.places.setPrompt('Kick the trolley', () => this.kick(), [x, z]); } return; }
    k.v = Math.max(3.4, k.v - dt * 0.9); k.z += k.v * dt; k.w[2] = k.z - 0.6; k.w[3] = k.z + 0.6; T.trolley.position.set(0, FL, k.z); T.trolley.rotation.y = Math.sin(k.z * 1.7) * 0.05; if (Math.random() < dt * 20) { const [x, y, z] = R.world(rand(-0.4, 0.4), FL + 1, k.z); G.weapons.emit(x, y, z, rand(-1, 1), rand(1.5, 3), rand(-1, 1), 0.8, 0.07, 0.9, 0.78, 0.5, 1, 10, 0); }
    for (const c of r.chars) { const K = c.deck; if (!c.foe || c.dead || !K || K.v !== R || c._tr || Math.abs(K.x) > 1.2 || Math.abs(K.z - k.z) > 1.05) continue; c._tr = true; k.hit++; bus.emit('sound', 'thud', c.x, c.z); const [fx, fz] = T.dir; G.npc.onHit(c, 400, pc, 'explosion', fx, fz); }
    if (k.z < REAR[3] + 5.9) return; k.gone = true; T.trolley.visible = false; R.plan.walls = R.plan.walls.filter((w) => !w.tr); const [x, y, z] = R.world(0, FL + 0.6, k.z); bus.emit('sound', 'crash2', x, z); bus.emit('sound', 'glass', x, z); G.weapons.shake = Math.max(G.weapons.shake, 0.35); for (let i = 0; i < 40; i++) { const c = [[0.91, 0.78, 0.56], [0.77, 0.28, 0.42], [0.43, 0.75, 0.54], [1, 0.82, 0.25]][i % 4]; G.weapons.emit(x, y, z, rand(-3, 3), rand(1, 5), rand(-3, 3), 1, 0.09, ...c, 1, 11, 0); } if (k.hit) G.ui.bigText('ANYTHING FROM THE TROLLEY?', GREY, k.hit > 1 ? `${k.hit} customers served` : 'One customer served'); else this.say(['you', 'Nobody was hungry.']);
  }
  insideTick(dt) {
    const r = this.run, T = this.T, R = T.rear, pc = G.player.char, q = pc.deck; r.t += dt; T.v += (13 - T.v) * Math.min(1, dt); this.loop(); this.trolley(dt); this.hold(R, 0, FL, HATCH); if (!q || q.v !== R) return false; if ((r.clk = (r.clk || 0) - dt) < 0) { r.clk = 1.1; bus.emit('sound', 'thud', pc.x, pc.z + 20); } const Z = REAR[3], left = this.left; if ((r.quip = (r.quip || 5) - dt) < 0) { r.quip = rand(6, 10); const c = pick(r.chars.filter((c) => c.foe && !c.dead)); if (c) G.ui.speech(c, pick(SAY)); }
    if (r.wv === 0 && (left <= 1 || q.z > REAR[2] + 4)) { r.wv = 1; for (const [z, x, w] of [[Z - 0.9, 1.1, 0], [Z + 1.0, -1.1, 0.3], [Z + 3.0, 1.1, 0.7], [Z + 5.0, 0, 1.0]]) this.man(R, x, FL, z, { wait: w, hp: 60 }); this.say([PA, 'You are now entering the quiet carriage. Please keep your gunfire to a minimum.', 0.5]); }
    if (r.wv === 1 && q.z > Z - 6 && (left <= 1 || r.t > 45)) { r.wv = 2; for (const [z, x, w] of [[Z + 5.4, 1.1, 0], [Z + 5.4, -1.1, 0.4], [Z + 6.2, 0, 0.9]]) this.man(R, x, FL, z, { wait: w, hp: 66, gun: 'smg' }); this.say([PA, 'This is a second and final reminder about the quiet carriage.', 0.3], ['you', 'SORRY!']); }
    const d = Z + CAR / 2 - 1.2 - q.z; G.ui.objective(!r.tr.on && q.z < TROLLEY ? 'Kick the trolley down the aisle' : left ? `Get to first class: ${Math.max(1, Math.round(d))} m. ${left} of Meridian's people` : `Get to first class: ${Math.max(1, Math.round(d))} m`); return r.wv === 2 && left <= 1 && d < 3.4 || r.wv === 2 && !left && d < 7;
  }

  // ================================================================ 3: the gap
  gapStart() { const r = this.run, T = this.T, R = T.rear, P = G.player; r.stage = 'gap'; r.t = 0; r.gv = 0.55; this.me(R, 0, FL, RLEN / 2 - 7.6); T.set(T.s, 0.9); P.camYaw = R.yaw; for (const [z, x] of [[REAR[3] - 9, 0], [REAR[3] - 10.5, 0.2]]) this.man(R, x, FL, z, { wait: 0.8, hp: 60 }); bus.emit('sound', 'wanted'); G.ui.bigText('JUMP', '#ff7a5a', 'Before the gap gets any wider'); }
  gapTick(dt) {
    const r = this.run, T = this.T, R = T.rear, A = T.front, P = G.player, pc = P.char, H = G.decks.hop, q = pc.deck; r.t += dt; T.gap += r.gv * dt; r.gv = Math.min(3.4, r.gv + dt * 0.36); if (!r.leap) { this.hold(R, 0, FL, RLEN / 2 - 5); if (!q || q.v !== R) return false; const d = RLEN / 2 - q.z; G.ui.objective(d < 2.4 ? 'Jump!' : `Run! The gap: ${T.gap.toFixed(1)} m`);
      if (d < 2.6 && Math.abs(q.x) < 1) { const [x, , z] = R.world(0, FL, RLEN / 2); G.places.setPrompt('Jump!', () => { if (r.leap) return; const g = T.gap; r.leap = { x: q.x * 0.4, z: RLEN / 2 - 0.3, far: g > 4.6 }; bus.emit('sound', 'whoosh', pc.x, pc.z); pc.yaw = R.yaw; R.leave(pc); G.decks.hop = { v: A, to: [r.leap.x, FL, -FLEN / 2 + 0.9], from: R.world(r.leap.x, FL, r.leap.z), t: 0, T: 0.55 + g * 0.07, up: r.leap.far ? 0.6 : 0.2, arc: 0.7 + g * 0.09 }; if (!G.net.connected) G.timeScale = 0.4; }, [x, z]); } if (T.gap > 9.5) G.missions.fail('The front of the train left without you.'); return false; }
    if (H) { // from beside the train, halfway across
      H.from = R.world(r.leap.x, FL, r.leap.z); P.cinematic = true; const c = G.camera, [cx, cy, cz] = R.world(4.6, 2.5, RLEN / 2 + T.gap * 0.5 - 2.2), k = r.leap; if (!k.cam) k.cam = [pc.x, pc.y + 1, pc.z]; for (const [i, v] of [pc.x, pc.y + 1, pc.z].entries()) k.cam[i] = v; c.position.set(cx, cy, cz); c.lookAt(...k.cam); c.updateMatrixWorld(); return false;
    } P.cinematic = false; G.timeScale = 1; if (!A.has(pc)) return false; A.riders.add(pc); bus.emit('sound', 'thud', pc.x, pc.z); G.weapons.shake = Math.max(G.weapons.shake, 0.3); G.pad.shake(0.8, 0.5, 0.2); return true;
  }

  // ================================================================ 4: first class
  frontStart() {
    const r = this.run, cp = r.cp === 'front' && !r.leap, T = cp ? this.ready(1905, 13) : this.T, A = T.front, p = this.priya(); r.stage = 'front'; r.t = 0; r.wv = 0; if (!cp) T.jump(1905); this.clearFoes(); T.rear.mesh.visible = false; T.trolley.visible = false; T.hatch5.visible = true; T.hatch5.position.set(0, RF, HATCH5); T.hatch5.rotation.set(0, 0, 0); T.lever.visible = false; this.me(A, -0.1, FL, FRONT[0] - 1.1); p.brain = null; A.board(p, 1.32, FL, FRONT[0] - 1.0); p.yaw = A.yaw; this.suitcase();
    const v = r.heli && !r.heli.removed ? r.heli : (r.heli = G.vehicles.spawn('heli', 0, 0, 0, 0x5a5f68)); if (!r.vehs.includes(v)) r.vehs.push(v); Object.assign(v, { static: true, keep: true, noEnter: true, noSync: true, mission: true, maxHealth: 1e7, health: 1e7 }); r.h = { a: 1, side: 1, x: 30, y: 10, z: -10, hp: 330, t: 0, cd: 2.2, b: 0, v, down: 0 }; r.ht = this.target({ r: 1.7, hit: (d, who) => { if (who === G.player.char) this.heliHit(d); } });
    G.ui.bigText('FIRST CLASS', GREY, "Meridian's helicopter wants a word"); this.say([PRI, "That's a very expensive helicopter to send for one person.", 0.4], ['you', 'Two people.'], [PRI, 'You were not in the budget.', 5], [PRI, 'Shoot the engine. It is leased. They will feel it for years.', 5]);
  }
  suitcase() { const r = this.run; if (!r.case) r.case = this.own(caseMesh()); return r.case; }
  // Priya looks after herself, up to a point
  bonk(dt) {
    const r = this.run, p = r.p, A = this.T.front, K = p.deck, m = r.case; if (!K) return; r.bk = (r.bk || 0) - dt; r.sw = Math.max(0, (r.sw || 0) - dt); let near = null, nd = 2.0; for (const c of r.chars) { const q = c.deck; if (!c.foe || c.dead || !q || q.v !== A) continue; const d = Math.hypot(q.x - K.x, q.z - K.z); if (d < nd) { nd = d; near = c; } } if (near && r.bk <= 0) { r.bk = 3.4; r.sw = 0.45; p.yaw = Math.atan2(near.x - p.x, near.z - p.z); bus.emit('sound', 'thud', near.x, near.z); G.weapons.shake = Math.max(G.weapons.shake, 0.15); G.npc.onHit(near, 400, null, 'fist', Math.sin(p.yaw), Math.cos(p.yaw)); r.bonks = (r.bonks || 0) + 1; G.ui.speech(p, pick(['Excuse me.', 'Hand luggage.', "That's 2019.", 'Filed.'])); if (r.bonks === 1) G.ui.bigText('HAND LUGGAGE', GREY, 'Nine years of paperwork, one suitcase'); }
    p.sneaking = p.low = r.sw <= 0; p.physics(dt, 0, 0); if (r.sw <= 0) p.yaw += angDiff(A.yaw, p.yaw) * Math.min(1, dt * 5); p.pose.activity = r.sw > 0 ? 'grab' : null; const f = [Math.sin(p.yaw), Math.cos(p.yaw)], u = r.sw > 0 ? Math.sin((0.45 - r.sw) / 0.45 * Math.PI) : 0; m.position.set(p.x - f[1] * 0.42 + f[0] * u * 0.8, p.y + 0.02 + u * 1.0, p.z + f[0] * 0.42 + f[1] * u * 0.8); m.rotation.set(u * 0.9, p.yaw, 0);
  }
  heliHit(d) { const r = this.run, h = r.h; if (h.down) return; h.hp -= Math.min(60, d); const v = h.v; G.weapons.sparks(r.ht.x, r.ht.y, r.ht.z, 8); bus.emit('sound', 'hitmetal', v.x, v.z); if (h.hp < 170 && !h.sm) { h.sm = 1; this.say([PRI, 'It is smoking. Good.']); } if (h.hp > 0) return; h.down = 0.001; r.ht.on = false; G.weapons.fireball(r.ht.x, r.ht.y, r.ht.z, 0.8); bus.emit('sound', 'crash2', v.x, v.z); G.ui.bigText('LEASE TERMINATED', '#ffb35a', 'The helicopter is leaving'); this.say([PRI, 'There goes the deposit.', 0.3]); for (const s of [0, 1]) { const c = this.foe(SUITS[s], suit(s + 1), v.x, v.z, 0, { y: v.y - 0.6 }); c.out = true; c.brain = null; this.T.eject(c, r.h.side); } }
  heli(dt) {
    const r = this.run, h = r.h, A = this.T.front, v = h.v, pc = G.player.char; if (!v || v.removed) return; h.t += dt; h.a += dt; v.rotor = (v.rotor || 0) + dt * 32; v.health = v.maxHealth; const q = pc.deck, pz = q && q.v === A ? q.z : 0, was = h.side; if (!h.down && Math.floor(h.t / 9.5) % 2) h.side = -1; else if (!h.down) h.side = 1; if (h.side !== was) h.over = 1.8; h.over = Math.max(0, (h.over || 0) - dt); let tx = h.side * 11.6, ty = 0.3 + Math.sin(h.a * 1.3) * 0.6 + (h.over > 0 ? 9 : 0), tz = clamp(pz, -12, 12) + Math.sin(h.a * 0.7) * 3.2; if (h.down) { h.down += dt; tx = h.side * (16 + h.down * 12); ty = 1 + h.down * 2.6; tz = -h.down * 17; if (Math.random() < dt * 30) G.weapons.smoke(v.x, v.y + 1.6, v.z, rand(0.9, 1.8), true); if (h.down > 7) { v.y = -80; v.hidden = true; return; } }
    const k = Math.min(1, dt * (h.over > 0 ? 1.7 : 1.5)); h.x += (tx - h.x) * k; h.y += (ty - h.y) * Math.min(1, dt * 2.4); h.z += (tz - h.z) * k; const [x, y, z] = A.world(h.x, h.y, h.z); v.x = x; v.y = y; v.z = z; const want = A.yaw + (h.down ? h.down * 1.6 : -h.side * 0.35); v.yaw += angDiff(want, v.yaw) * Math.min(1, dt * 2.5); v.roll = clamp((tx - h.x) * 0.03, -0.35, 0.35) + (h.down ? Math.sin(h.down * 5) * 0.2 : 0); v.pitch = 0.09; const [ex, ey, ez] = P2.local(v, 0, 2.1, -0.4); Object.assign(r.ht, { x: ex, y: ey, z: ez });
    if (h.down || G.cutscene.active || h.over > 0 || G.player.state !== 'alive' || (h.cd -= dt) > 0) return; h.cd = h.b > 1 ? 0.13 : rand(1.7, 2.7); h.b = h.b > 1 ? h.b - 1 : 5; const [gx, gy, gz] = P2.local(v, 0.2, 1.1, 1.2), ax = pc.x + rand(-1.1, 1.1), ay = pc.y + 1 + rand(-0.6, 0.5), az = pc.z + rand(-1.6, 1.6), l = Math.hypot(ax - gx, ay - gy, az - gz); this.gun = Object.assign(this.gun || {}, { x: gx, y: gy, z: gz, vehicle: v }); G.weapons.fire(this.gun, 'rifle', gx, gy, gz, (ax - gx) / l, (ay - gy) / l, (az - gz) / l, { dmgMul: 0.11, tracerCol: [1, 0.85, 0.5] }); if (Math.random() < 0.35) bus.emit('sound', 'glass', pc.x, pc.z);
  }
  drops(n, o = {}) { const A = this.T.front; if (this.T.hatch5.position.x < 0.5) { this.T.hatch5.position.set(0.8, RF, HATCH5 - 0.4); bus.emit('sound', 'crash1', ...((w) => [w[0], w[2]])(A.world(0, RF, HATCH5))); } for (let i = 0; i < n; i++) this.later(i * 0.7, () => { if (!this.run || this.run.stage !== 'front') return; const c = this.man(A, rand(-0.2, 0.2), FL + 1.3, HATCH5 + rand(-0.4, 0.4), { wait: 0.7, ...o }); bus.emit('sound', 'thud', c.x, c.z); }); }
  frontTick(dt) {
    const r = this.run, T = this.T, A = T.front, pc = G.player.char, h = r.h, left = this.left; r.t += dt; T.v += (15 - T.v) * Math.min(1, dt * 0.5); this.loop(); this.hold(A, 0, FL, FRONT[0]); this.bonk(dt); this.heli(dt); if (!A.has(pc)) return false; if ((r.clk = (r.clk || 0) - dt) < 0) { r.clk = 0.95; bus.emit('sound', 'thud', pc.x, pc.z + 20); }
    if (r.wv === 0 && r.t > 1.5) { r.wv = 1; this.drops(3); } if (r.wv === 1 && r.t > 9 && (left <= 1 || r.t > 24)) { r.wv = 2; r.w2 = r.t; this.drops(3, { hp: 64 }); this.say([PA, 'First class passengers are reminded that the roof is not included.', 0.4]); } if (r.wv === 2 && r.t > r.w2 + 8 && (left <= 1 || r.t > r.w2 + 22)) { r.wv = 3; r.w3 = r.t; this.drops(4, { hp: 64 }); this.say([PRI, 'He is paying them by the hour. You can tell.']); }
    if (h.sm && !h.down && Math.random() < dt * 14) G.weapons.smoke(h.v.x, h.v.y + 2, h.v.z, 0.8, true); G.ui.objective(h.down ? left ? `The last of them: ${left}` : 'Quiet' : `Shoot down the helicopter: ${Math.max(1, Math.ceil(h.hp / 3.3))}%`); r.end = h.down && r.wv === 3 && r.t > r.w3 + 3.5 && !left ? (r.end || 0) + dt : 0; if (h.down && r.wv < 3 && r.t > 14 && left <= 1) { r.wv = 3; r.w3 = r.t; this.drops(3, { hp: 60 }); } return r.end > 1;
  }

  // ================================================================ 5: "for later"
  chuteStart() {
    const r = this.run, T = this.T, A = T.front; r.stage = 'chute'; r.t = 0; r.thrown = 0; T.jump(534); T.v = 22; this.me(A, 0, FL, FRONT[1] + 2.9, Math.PI); this.hot = 0; const p = r.p; A.board(p, 1.2, FL, FRONT[1] - 0.3 - 2.3); for (const [z, x, w] of [[FRONT[0] - 1.6, 1.1, 0.5], [FRONT[0] + 1.4, -1.1, 0.9], [FRONT[0] - 5, 0, 1.4]]) { const c = this.man(A, x, FL, z, { wait: w, hp: 44 }); c.brain.st = 'open'; c.brain.t = 6; }
    G.ui.bigText('NO BRAKES', '#ff5a4a', 'Throw the parachute out of the back'); this.say([PA, 'We will shortly be arriving at Miami International Airport. Very shortly.', 0.3], ['j', "WHY IS IT GETTING FASTER? THAT'S A BUILDING!", 2]);
  }
  chuteTick(dt) {
    const r = this.run, T = this.T, A = T.front, pc = G.player.char, q = pc.deck, room = T.s - 70; r.t += dt; if (!r.thrown) T.v += (clamp(room / 7, 7, 22) - T.v) * Math.min(1, dt * 1.5); this.hold(A, 0, FL, 0); this.bonk(dt); T.lean = Math.sin(G.t * 13) * 0.006; G.weapons.shake = Math.max(G.weapons.shake, 0.045); if (Math.random() < dt * 22) { const s = Math.random() < 0.5 ? 1 : -1; G.weapons.sparks(...A.world(s * 1.3, 0.3, rand(-13, 13)), 3); } if (!q || q.v !== A) return false; const d = q.z + FLEN / 2;
    if (room <= 0 && !r.thrown) { G.missions.fail('The train went straight through the airport.'); return false; } G.ui.objective(d < 2.6 ? 'Throw the parachute!' : `Get to the back of the train: ${Math.round(d)} m. The airport: ${Math.max(0, Math.round((T.s - 40) / 10) * 10)} m`);
    if (d < 2.6 && !G.player.activity && !r.thrown) { const [x, , z] = A.world(0, FL, -FLEN / 2); G.places.setPrompt('Throw the parachute', () => { pc.yaw = A.yaw + Math.PI; G.player.activity = { type: 'grab', t: 0, dur: 0.75, progress: true, label: 'The parachute', onDone: () => { r.thrown = 1; bus.emit('sound', 'whoosh', x, z); } }; }, [x, z]); } return !!r.thrown;
  }

  // ---------------------------------------------------------------- how it ends
  end(ok, why, quiet) {
    const was = this.run; if (!was) return; const s = was.stage, P = G.player, pc = P.char, T = this.T; G.timeScale = 1; if (was.leap) P.cinematic = false; if (T) { const on = T.front.has(pc) || T.rear.has(pc); T.v = 0; T.lean = 0; T.rear.plan.walls = T.rear.plan.walls.filter((w) => !w.tr); T.show(false); if (on || (G.decks.hop && G.decks.hop.v && G.decks.hop.v.rig)) { G.decks.hop = null; pc.deck = null; if (P.state === 'alive') { const n = G.map.nearestRoad(pc.x, pc.z); P.spawnAt(n.x + 9, n.z, 0); } } } this.hot = 0; this.wipe(false); this.sky(null);
    if (quiet) return; if (!ok) { const cp = s === 'inside' || s === 'gap' ? 'inside' : s === 'front' || s === 'chute' || s === 'plan' ? 'front' : null; if (cp) { G.save.data.p2cp = cp; G.save.dirty(); } } G.hollow.dim(0);
  }
  update(dt) { if (this.run) this.chat(dt); }
  music() { const r = this.run, s = r.stage; return r.mood || { roof: 'roof', inside: r.wv > 1 ? 'aisle2' : 'aisle', gap: 'gap', front: r.h && r.h.down ? 'aisle2' : 'first', chute: 'brakes' }[s] || 'plan'; }
  get steps() {
    if (this._s) return this._s; const q = { type: 'custom', quiet: true, noMarker: true }, cp = (k) => this.run.cp === k, st = (scene, start, tick) => ({ ...q, onStart: (a) => { const go = () => { start(); a.stepData.go = true; }; if (scene) scene(go); else go(); }, update: (a, dt) => !!a.stepData.go && !!this.run && tick(dt) });
    return (this._s = [
      st((go) => dropScene(this, go), () => this.roofStart(), (dt) => this.roofTick(dt)),
      st(null, () => this.insideStart(), (dt) => this.insideTick(dt)),
      st((go) => splitScene(this, go), () => this.gapStart(), (dt) => this.gapTick(dt)),
      st((go) => (cp('front') && !this.run.leap ? go() : priyaScene(this, go)), () => this.frontStart(), (dt) => this.frontTick(dt)),
      st((go) => cabScene(this, go), () => this.chuteStart(), (dt) => this.chuteTick(dt)),
      { ...q, onStart: (a) => stopScene(this, () => { a.stepData.ok = true; }), update: (a) => !!a.stepData.ok },
      { ...q, onStart: (a) => { this.run.stage = 'plan'; tableScene(this, () => { a.stepData.ok = true; }); }, update: (a) => !!a.stepData.ok },
    ]);
  }
}
export function caseMesh() { const b = new GeoBuilder(); FN.rbox(b, -0.13, 0.06, -0.27, 0.13, 0.72, 0.27, 0.05, 0x9a2f3f, F.METAL); for (const z of [-0.14, 0, 0.14]) for (const s of [-1, 1]) b.boxMM(s > 0 ? 0.13 : -0.142, 0.12, z - 0.02, s > 0 ? 0.142 : -0.13, 0.66, z + 0.02, 0x7a2332, F.METAL); b.boxMM(-0.03, 0.72, -0.12, 0.03, 0.9, -0.1, 0xaab0b8, F.METAL); b.boxMM(-0.03, 0.72, 0.1, 0.03, 0.9, 0.12, 0xaab0b8, F.METAL); b.boxMM(-0.03, 0.88, -0.12, 0.03, 0.93, 0.12, 0x23242c, F.RUBBER); for (const z of [-0.2, 0.2]) for (const s of [-1, 1]) b.cyl(s * 0.09, 0.03, z, 0.035, 0.03, 10, 0x1a1a1e, F.RUBBER, 'x'); return new THREE.Mesh(b.build(), MAT.city); }
