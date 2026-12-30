// Equalix Part Two, chapter 12: "Cold Storage". The FBI found Jeffery's six gold hard drives in the mail. They're in an old
// fish freezer in the Allapattah Docks, and Gustavo has arranged a vehicle.
//   the door     an ice cream truck, a run-up, and a loading door that isn't as solid as it looks
//   the hall     five drives in five odd places. Shoot the brake and the tuna come down the rail; shoot the valve and the
//                floor turns to ice; one drive is on its way to a shredder; one is in a room you can stand for ten seconds
//   Agent Holt   has the sixth. Holt has read all of them, and would like to know the same thing you would
//   the road     the horn sells ice cream. What's behind you drives through it
//   the way out  up (scenes: coldscenes.js)
// Die on the way and you start again in the hall or in the truck.
import * as THREE from './three.js';
import { G, bus, dist, rand, clamp, pick, how } from './game.js';
import { poiToWorld } from './map.js';
import { placePassenger } from './crew.js';
import { Squad } from './squad.js';
import { P2 } from './hollow.js';
import { Op, Grid, Route } from './op.js';
import { buildHall, HALL, w2, w3, BAY, DOORS, RAIL, VALVE, ICE, BELT, BOX, VAULT, scoopMesh, puddleMesh, holeMesh, driveGeo } from './coldhall.js';
import { coldBrief, crashScene, holtScene, leaveScene, liftScene, drivesScene } from './coldscenes.js';
import { MAT } from './render.js';

const J = 'Jeffery Equalix', HOLT = 'Agent Holt', { FEDS, fed, GOLDS } = P2, ICEB = '#9ad9f5';
// what Jeffery has to say about each of them
const ABOUT = {
  stop: [['you', 'They were holding a door open with this one.'], ['j', "That's nineteen ninety-four to two thousand and one! That's my whole early period!"], ['you', 'It held the door very well.']],
  dog: [['you', 'This one was in a dog bed.'], ['j', 'Is there a dog?'], ['you', 'No dog.'], ['j', "There's never a dog. They put the bed out to make people nervous. It works on me every time."]],
  belt: [['j', "Oh, that's the tax one. Be gentle with the tax one."], ['you', 'Is it important?'], ['j', "It's the only one that's fiction."]],
  frost: [['j', "That one's nothing but photographs of boats."], ['you', 'Your boats?'], ['j', "That's the question, isn't it?"]],
  top: [['j', 'That one has all my passwords on it.'], ['you', 'How many have you got?'], ['j', 'Equalix one. Equalix two. There\'s a system.']],
};
const FEDSAY = ['Is that an ice cream truck?', 'They came through the WALL!', 'I just alphabetised that!', 'Put the evidence down!', "I'm not signing for this!", 'Can we do this somewhere warmer?', 'Mind the exhibits!'];

export class Cold extends Op {
  constructor(scene) {
    super(scene); this.lv = null; this.hz = 0;
    bus.on('missionFailed', (def, why) => { if (def && def.id === 'eqx12') this.end(false, why); }); bus.on('missionComplete', (def) => { if (def && def.id === 'eqx12') { delete G.save.data.p2cp; G.save.dirty(); this.end(true); } });
    bus.on('horn', (v) => { const r = this.run; if (r && r.stage === 'drive' && v === r.truck && v.driver === G.player.char) this.scoop(); });
  }
  // (nobody outside hears a thing until you leave: police.js)
  get quiet() { const r = this.run; return !!r && r.stage !== 'drive'; }
  spot() { const s = G.map.spot('fbiev'), hw = s.W / 2, r0 = -hw + 2.2, r1 = Math.min(r0 + 6, s.doorLx - 3), lx = (r0 + r1) / 2, [x, z] = poiToWorld(s, lx, s.D / 2), n = [Math.sin(s.yaw), Math.cos(s.yaw)]; return { x, z, n, w: r1 - r0, h: 4.6, yaw: s.yaw, label: 'Federal Evidence Storage' }; }
  hall() { return this.lv || (this.lv = buildHall(this.scene)); }
  nav() { this.hall(); return this.grid || (this.grid = new Grid(HALL.ox - HALL.W / 2, HALL.oz - HALL.D / 2, HALL.ox + HALL.W / 2, HALL.oz + HALL.D / 2)); }

  // ---------------------------------------------------------------- the briefing (hollow2.js), and where you left off
  meet(ch, done) {
    this.end(false, '', true); const cp = G.save.data.p2cp, P = G.player; this.begin({ stage: 'brief', cp: cp === 'hall' || cp === 'truck' ? cp : null }); this.gear(); this.sky('fair');
    if (this.run.cp) { G.ui.toast(cp === 'hall' ? 'Back to the freezer' : 'Back to the ice cream truck', 2600); done(); } else coldBrief(this, () => { if (this.run && P.state === 'alive') done(); });
  }
  jeff() { const r = this.run; return r.j && !r.j.removed ? r.j : (r.j = this.friend(P2.JEFF, 'jeffery')); }
  truck() {
    const r = this.run; if (r.truck && !r.truck.removed) return r.truck; const v = r.truck = G.vehicles.spawn('icecream', 0, 0, 0, 0xffc9de); Object.assign(v, { keep: true, mission: true, noSync: true, maxHealth: 4200, health: 4200 }); v.tune = { engine: 3, turbo: 2, tires: 3, brakes: 2, weight: 2, v: 1 }; r.vehs.push(v); return v;
  }
  room(on = true) { const P = G.player, lv = this.hall(); P.interior = on ? lv : null; lv.group.visible = on; if (on) { const s = this.spot(); lv.anchor = [s.x, s.z]; } }

  // ================================================================ 1: the door
  ramStart() {
    const r = this.run, P = G.player, pc = P.char, s = this.spot(), v = this.truck(), j = this.jeff(); r.stage = 'ram'; r.t = 0; this.room(false); G.police.clear(); G.R.hour = 14.2; if (pc.vehicle) P.exitVehicle(false);
    // three hundred metres of road that end in front of it
    let far = null, fd = 1e9; const x0 = s.x + s.n[0] * 12, z0 = s.z + s.n[1] * 12; for (const n of G.map.nodes) { const d = dist(n.x, n.z, x0, z0); if (d < 210 || d > 360) continue; const q = Math.abs(d - 260) + ((n.x - s.x) * s.n[0] + (n.z - s.z) * s.n[1] < 0 ? 200 : 0); if (q < fd) { fd = q; far = n; } }
    const R = r.route = new Route(far.x, far.z, x0, z0), [x, z, yaw] = R.lane(Math.min(R.len * 0.3, 12)); Object.assign(v, { x, z, y: Math.max(0, G.map.groundY(x, z)), yaw, vx: 0, vz: 0, speed: 0, static: false, noEnter: false });
    P.spawnAt(x + 2, z, yaw); P.enterVehicle(v); P.camYaw = yaw; this.ride(v); if (!r.hole) { const h = r.hole = this.own(holeMesh(s.w, s.h)); h.position.set(s.x + s.n[0] * 0.16, 0.12, s.z + s.n[1] * 0.16); h.rotation.y = s.yaw; h.visible = false; } r.hole.visible = false;
    G.minimap.setRoute(s.x + s.n[0] * 6, s.z + s.n[1] * 6, 'The loading door'); G.ui.bigText('COLD STORAGE', GOLDS, 'Drive it through the loading door');
    this.say(['j', "I've never been in a vehicle with a freezer before. Well. Not in the front.", 1.4], ['you', "You didn't have to come."], ['j', "They're MY drives! And there's pistachio back there."], ['you', "So where's the way in?", 1.2], ['j', "There isn't one. That's why we brought a truck."]);
  }
  ramTick(dt) {
    const r = this.run, s = this.spot(), v = r.truck, pc = G.player.char; r.t += dt; if (v.destroyed) { G.missions.fail('You broke the ice cream truck.'); return false; } this.ride(v); if (pc.vehicle !== v) { G.ui.objective('Get back in the ice cream truck'); return false; }
    const dx = v.x - s.x, dz = v.z - s.z, out = dx * s.n[0] + dz * s.n[1], side = Math.abs(dx * s.n[1] - dz * s.n[0]), sp = -(v.vx * s.n[0] + v.vz * s.n[1]), d = Math.hypot(dx, dz); G.ui.objective(d < 55 ? 'Straight through the loading door. Fast!' : `Drive to the FBI's freezer: ${Math.round(d / 10) * 10} m`); v.health = v.maxHealth;
    if (d < 70 && !r.near) { r.near = 1; this.say(['j', "That's it! The grey door! Don't slow down!", 0.2], ['j', "Why is your foot on the brake? I can SEE your foot!"]); }
    if (out < 4.9 && out > -2 && side < s.w / 2 + 0.7) { if (sp > 5.2) return true; if (sp > 0.6 && !(r.knock > 0)) { r.knock = 5; this.say(['j', pick(["That wasn't ramming. That was knocking.", "They'll think we're selling something. Go back and hit it properly!"])]); } } r.knock = (r.knock || 0) - dt; return false;
  }

  // ================================================================ 2: five drives
  hallStart() {
    const r = this.run, lv = this.hall(), P = G.player, pc = P.char, v = this.truck(), j = this.jeff(); this.clearFoes(); if (pc.vehicle) P.exitVehicle(false); if (G.crew.get('jeffery') === j) G.crew.remove('jeffery', true); Object.assign(j, { brain: null, rideIn: null, vehicle: null }); this.room();
    Object.assign(r, { stage: 'hall', t: 0, got: 0, wave: 0, cold: 0, ice: -1, fish: { on: false, s: 0, v: 0, sw: 0 }, belt: { z: BELT.z0 - 1, on: false, jam: false }, nav: this.nav(), quip: 4, talkT: 0 }); const [bx, bz] = w2(...BAY); Object.assign(v, { x: bx, z: bz, y: 0, yaw: Math.PI, vx: 0, vz: 0, speed: 0, static: true, noEnter: true, pitch: 0, roll: 0 });
    lv.door.visible = false; lv.torn.visible = true; lv.doorCol.on = true; lv.truckCol.on = true; lv.gateCol.on = true; lv.gate.rotation.y = 0; lv.ice.scale.set(0.01, 0.01, 1); lv.wheel.rotation.z = 0; lv.alarm.visible = true; for (const d of lv.drives) { d.has = false; d.g.visible = true; d.g.position.set(...w3(...d.at)); } r.nav.scan(); lv.fish.forEach((m, i) => { m.position.z = HALL.oz + RAIL.z0 + i * 0.95; m.rotation.x = 0; });
    P.spawnAt(...w2(BAY[0] + 2.2, BAY[1] - 0.6), Math.PI); pc.floorRef = null; P.camYaw = Math.PI; this.arm(); r.sq = new Squad({ dmg: 0.17, max: 3, near: 10, spots: lv.spots, lanes: (c, x, z) => r.nav.path(c.x, c.z, x, z) }); this.frost(0);
    this.target({ x: HALL.ox + RAIL.x, y: RAIL.y + 0.05, z: HALL.oz + RAIL.brake, r: 0.5, hit: (d, who) => { if (who === pc) this.fishGo(); } }); this.target({ x: HALL.ox + VALVE[0], y: VALVE[1], z: HALL.oz + VALVE[2] + 0.2, r: 0.46, hit: (d, who) => { if (who === pc) this.iceGo(); } });
    this.wave(5, 'N'); G.ui.bigText('SIX DRIVES', GOLDS, 'Look for the gold light'); this.say([HOLT, 'Everybody stay calm. It\'s an ice cream truck.', 0.6], ['j', "I'll stay here and guard the truck!", 0.8], ['you', "You're eating."], ['j', "I'm guarding it from the INSIDE!", 3], ['j', "There's fish hanging from the ceiling! Shoot the red box, I want to see what it does!", 7]);
  }
  wave(n, k, o = {}) { const r = this.run, [x, z, yaw] = DOORS[k], out = []; bus.emit('sound', 'door', ...w2(x, z)); for (let i = 0; i < n; i++) { const swat = i < (o.swat || 0), [a, b] = w2(x + (i % 3 - 1) * 0.8, z), c = this.foe(swat ? 'swat' : FEDS[(r.n + i) % FEDS.length], swat ? null : fed(r.n + i), a, b, yaw, { y: 0, gun: swat || i % 3 === 2 ? 'smg' : 'pistol', hp: swat ? 92 : 58 }); r.sq.add(c, { wait: 0.3 + i * 0.4 }); out.push(c); } return out; }
  take(d) {
    const r = this.run, [x, y, z] = [d.g.position.x, d.g.position.y, d.g.position.z]; d.has = true; d.g.visible = false; r.got++; bus.emit('sound', 'cash', x, z); bus.emit('sound', 'ping', x, z); for (let i = 0; i < 14; i++) G.weapons.emit(x, y + 0.2, z, rand(-1.4, 1.4), rand(1, 3), rand(-1.4, 1.4), 0.7, 0.07, 1, 0.82, 0.35, 0.9, 5, 0); G.pad.shake(0.5, 0.3, 0.12);
    G.ui.bigText(`${r.got} OF 6`, GOLDS, { stop: 'The doorstop', dog: "Biscuit's bed", belt: 'Off the belt', frost: 'Minus forty', top: 'The one with the view' }[d.k]); this.say(...ABOUT[d.k]);
    if (r.got < 5) this.later(1.2, () => { if (this.run === r && r.stage === 'hall') this.wave([0, 3, 3, 4, 4][r.got], r.got % 2 ? 'S' : 'N', { swat: r.got > 2 ? 2 : r.got > 1 ? 1 : 0 }); }); if (!r.belt.on && d.k !== 'belt') this.beltGo();
  }
  beltGo() { const r = this.run; if (r.belt.on || r.belt.done) return; r.belt.on = true; bus.emit('sound', 'gatemotor', ...w2(BELT.x, 6)); this.more(['j', "What's that noise? Is that a BELT? Is one of mine on a belt?", 0.2], ['you', 'It goes into something called Mr. Crunch.'], ['j', 'NO!']); }
  fishGo() {
    const r = this.run; if (!r || r.fish.on) return; r.fish.on = true; const [x, z] = w2(RAIL.x, RAIL.brake); bus.emit('sound', 'ricochet', x, z); bus.emit('sound', 'rattle', x, z); bus.emit('sound', 'vhiss', x, z); G.weapons.sparks(x, RAIL.y, z, 24); this.lv.brake.visible = false; r.fish.hit = 0;
  }
  fishTick(dt) {
    const r = this.run, f = r.fish, lv = this.lv, pc = G.player.char; if (f.stop) { f.sw += dt; for (let i = 0; i < 9; i++) lv.fish[i].rotation.x = -Math.sin(f.sw * 4.4 + i * 0.35) * 0.55 * Math.exp(-f.sw * 0.8); return; } if (!f.on) { for (let i = 0; i < 9; i++) lv.fish[i].rotation.z = Math.sin(G.t * 0.8 + i) * 0.02; return; }
    f.v = Math.min(11.5, f.v + dt * 5.2); f.s += f.v * dt; let all = true; for (let i = 0; i < 9; i++) {
      const m = lv.fish[i], z0 = RAIL.z0 + i * 0.95, to = RAIL.end - (8 - i) * 0.5, z = Math.min(to, z0 + f.s), moving = z < to; if (moving) all = false; m.position.z = HALL.oz + z; m.rotation.x += ((moving ? 0.42 : -0.2) - m.rotation.x) * Math.min(1, dt * 6); if (!moving) continue;
      for (const c of r.chars) { if (!c.foe || c.dead || c.pose.state !== 'stand' || c._fish || Math.abs(c.x - HALL.ox - RAIL.x) > 0.95 || Math.abs(c.z - HALL.oz - z) > 0.95) continue; c._fish = true; f.hit++; bus.emit('sound', 'thud', c.x, c.z); G.weapons.shake = Math.max(G.weapons.shake, 0.18); G.npc.onHit(c, 400, pc, 'explosion', rand(-0.25, 0.25), 0.95); }
      if (!f.me && Math.abs(pc.x - HALL.ox - RAIL.x) < 0.8 && Math.abs(pc.z - HALL.oz - z) < 0.8 && pc.y < 1) { f.me = true; bus.emit('sound', 'thud', pc.x, pc.z); G.player.hurt(12); pc.vz += 6; pc.vx += pc.x > HALL.ox ? 5 : -5; this.say(['you', "I've been hit by a fish."], ['j', 'Which kind?']); }
    }
    if (Math.random() < dt * 24) G.weapons.sparks(HALL.ox, RAIL.y + 0.3, HALL.oz + Math.min(RAIL.end, RAIL.z0 + 7 + f.s), 2); if (!all) return; f.stop = true; const [x, z] = w2(RAIL.x, RAIL.end); bus.emit('sound', 'crash2', x, z); G.weapons.shake = Math.max(G.weapons.shake, 0.35); G.pad.shake(0.8, 0.5, 0.25);
    if (f.hit) { G.ui.bigText('CATCH OF THE DAY', ICEB, f.hit > 1 ? `${f.hit} agents down` : 'One agent down'); this.say(['j', 'What was THAT?'], ['you', 'Tuna.'], ['j', 'How MUCH tuna?']); } else if (!f.me) this.say(['j', 'Did you just throw a fish at nobody?'], ['you', 'Nine fish.']);
  }
  iceGo() {
    const r = this.run; if (!r || r.ice >= 0) return; r.ice = 0; const [x, z] = w2(VALVE[0], VALVE[2] + 0.3); bus.emit('sound', 'vhiss', x, z); bus.emit('sound', 'hitmetal', x, z); G.weapons.sparks(x, VALVE[1], z, 16); G.weapons.shake = Math.max(G.weapons.shake, 0.2); G.ui.toast('The floor by the truck is solid ice', 2600);
    this.say(['j', "It's getting very cold in the truck. What did you do?"], ['you', 'I improved the floor.']);
  }
  iceTick(dt) {
    const r = this.run, lv = this.lv; if (r.ice < 0) return; const [vx, vz] = w2(VALVE[0], VALVE[2] + 0.4); if (r.ice < 6) { r.ice += dt; lv.wheel.rotation.z += dt * 14 * Math.max(0, 1 - r.ice / 3); const k = 1 - (1 - Math.min(1, r.ice / 1.8)) ** 3, s = ICE[2] * k; lv.ice.scale.set(Math.max(0.01, s), Math.max(0.01, s), 1); if (Math.random() < dt * 40) G.weapons.emit(vx + rand(-0.1, 0.1), VALVE[1], vz, rand(-1.2, 1.2), rand(-0.8, 0.6), rand(4, 8), rand(0.7, 1.3), 0.35, 0.9, 0.97, 1, 0.55, 0.5, 1.8); }
    const [cx, cz] = w2(ICE[0], ICE[1]), R2 = ICE[2] * ICE[2] * 0.85; for (const c of r.chars) { if (!c.foe || c.dead || c.pose.state !== 'stand' || (c.x - cx) ** 2 + (c.z - cz) ** 2 > R2) continue; const s = Math.hypot(c.vx, c.vz); if (s > 2.6 && Math.random() < dt * 1.5) { G.hurt.down(c, c.vx / s, c.vz / s, 'legs', 3, rand(1.6, 2.6), 1.3, 1.1); if (Math.random() < 0.4) G.ui.speech(c, pick(['Whoa!', "It's ICE!", 'Who froze the floor?'])); } }
  }
  // minus forty: ten seconds is plenty
  frostTick(dt) {
    const r = this.run, pc = G.player.char, x = pc.x - HALL.ox, z = pc.z - HALL.oz, inn = x < VAULT.x1 - 0.1 && z < VAULT.z1; r.cold = clamp(r.cold + (inn ? dt / 10 : -dt / 2.5), 0, 1); this.frost(r.cold); for (let i = 0; i < this.lv.strips.length; i++) { const s = this.lv.strips[i], d = Math.hypot(pc.x - s.position.x, pc.z - s.position.z); s.rotation.z = Math.sin(G.t * 5 + i) * 0.35 * clamp(1.3 - d, 0, 1); }
    if (inn) G.ui.robProgress({ label: r.cold >= 1 ? 'Too cold. Get out!' : 'Minus forty', progress: r.cold }); if (r.cold >= 1 && (r.bite = (r.bite || 0) - dt) < 0) { r.bite = 0.5; G.player.hurt(5); } if (inn && !r.brr) { r.brr = 1; this.say(['j', "Don't lick anything!"]); }
    if ((r.puff = (r.puff || 0) - dt) < 0 && !pc.pose.aim) { r.puff = inn ? 1.1 : 2.3; const f = [Math.sin(pc.yaw), Math.cos(pc.yaw)]; for (let i = 0; i < 4; i++) G.weapons.emit(pc.x + f[0] * 0.25, pc.y + 1.55, pc.z + f[1] * 0.25, f[0] * rand(0.4, 0.8), 0.25, f[1] * rand(0.4, 0.8), 0.9, 0.09, 0.95, 0.98, 1, 0.3, -0.2, 0.5); }
  }
  frost(k) { if (!this.rime) { if (!k) return; const e = this.rime = document.createElement('div'); e.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:4;opacity:0;background:radial-gradient(ellipse at center,rgba(220,242,255,0) 42%,rgba(220,242,255,.55) 78%,rgba(255,255,255,.95) 100%)'; document.body.appendChild(e); } this.rime.style.opacity = (k * k).toFixed(3); this.rime.style.display = k > 0.01 ? 'block' : 'none'; }
  beltTick(dt) {
    const r = this.run, b = r.belt, lv = this.lv, d = lv.drives.find((q) => q.k === 'belt'); for (const [i, t] of lv.teeth.entries()) t.rotation.x += dt * (b.on && !b.jam ? 4.5 : 0) * (i ? 1 : -1); if (!b.on || b.jam) return; lv.beltTex.offset.y -= dt * 0.62 / 1.63; if (d.has) { b.z = -99; if ((b.off = (b.off || 0) + dt) > 3) b.on = false; return; }
    b.z -= dt * 0.62; d.g.position.z = HALL.oz + b.z; if (b.z < BELT.z1 + 0.35) { b.jam = true; const [x, z] = w2(BELT.x, BELT.z1); bus.emit('sound', 'crash2', x, z); G.weapons.sparks(x, 1.2, z, 50); for (let i = 0; i < 6; i++) G.weapons.smoke(x + rand(-1, 1), 1.6, z - 1, 1.2, true); G.weapons.shake = Math.max(G.weapons.shake, 0.3); this.wave(3, 'N', { swat: 1 }); this.say(['j', 'It ate it! It ATE it! ...Did it eat it?', 0.3], ['you', "It's jammed. It broke a tooth."], ['j', "It's gold, you ANIMAL!"]); }
  }
  // the drive on the container: up from any side, or by way of the crate
  boxTick() {
    const P = G.player, pc = P.char, d = this.lv.drives.find((q) => q.k === 'top'); if (d.has || P.activity || G.moves.busy || !pc.grounded || pc.y > BOX[4] - 0.4) return;
    const x = pc.x - HALL.ox, z = pc.z - HALL.oz, dx = clamp(x, BOX[0], BOX[2]) - x, dz = clamp(z, BOX[1], BOX[3]) - z, l = Math.hypot(dx, dz); if (l < 0.01 || l > 2.6) return;
    const o = G.moves.look(pc.x, pc.y, pc.z, dx / l, dz / l, 1.7); if (o) G.places.setPrompt('Climb up', () => { G.moves.up(dx / l, dz / l); }, [pc.x + dx, pc.z + dz]);
  }
  hallTick(dt) {
    const r = this.run, lv = this.lv, pc = G.player.char, j = r.j, left = r.sq.left; r.t += dt; placePassenger(j, r.truck, 0); this.fishTick(dt); this.iceTick(dt); this.beltTick(dt); this.frostTick(dt); lv.alarm.visible = Math.floor(G.t * 1.7) % 2 === 0; if (r.t > 22) this.beltGo();
    let best = null, bd = 1e9; for (const d of lv.drives) { if (d.has) continue; d.m.rotation.y += dt * 1.6; const D = dist(pc.x, pc.z, d.g.position.x, d.g.position.z); if (D < bd) { bd = D; best = d; } if (D < 1.75 && Math.abs(pc.y - d.g.position.y) < 1.7 && (d.k !== 'dog' || !lv.gateCol.on) && (d.k !== 'top' || pc.y > 1.6)) { this.take(d); break; } }
    if (lv.gateCol.on && !G.player.activity) { const [gx, gz] = w2(14.5, -13.2); if (dist(pc.x, pc.z, gx, gz) < 1.8) G.places.setPrompt('Kick the cage open', () => { pc.yaw = Math.PI; G.player.activity = { type: 'kneel', t: 0, dur: 0.8, progress: true, label: 'The lock', onDone: () => { lv.gateCol.on = false; r.nav.scan(); r.swing = 0.001; bus.emit('sound', 'crash1', gx, gz); bus.emit('sound', 'rattle', gx, gz); } }; }, [gx, gz]); } if (r.swing && r.swing < 1) { r.swing = Math.min(1, r.swing + dt * 3); lv.gate.rotation.y = 1.9 * (1 - (1 - r.swing) ** 3); }
    this.boxTick();
    if ((r.quip -= dt) < 0) { r.quip = rand(5, 9); const c = pick(r.chars.filter((q) => q.foe && !q.dead && dist(q.x, q.z, pc.x, pc.z) < 20)); if (c) G.ui.speech(c, pick(FEDSAY)); }
    const b = r.belt, dive = b.on && !b.jam && !lv.drives.find((d) => d.k === 'belt').has; if (r.got < 5) { G.ui.objective(dive ? `The drive on the belt: ${Math.max(0, Math.ceil((b.z - BELT.z1) / 0.62))} seconds` : best ? `Drive ${r.got + 1} of 6: ${Math.round(bd)} m${best.k === 'top' && bd < 9 ? ', on top of the container' : best.k === 'frost' && bd < 12 ? ', in the cold room' : ''}` : ''); r.endT = 0; return false; }
    G.ui.objective(left ? `The last agents: ${left}` : 'One more'); return (r.endT += dt) > 3 && (left <= 1 || r.endT > 16);
  }

  // ================================================================ 3: out again
  outStart() {
    const r = this.run, P = G.player; r.stage = 'out'; r.t = 0; r.got = 6; this.room(); P.camYaw = -Math.PI * 0.25; this.arm();
    this.wave(5, 'N', { swat: 2 }).forEach((c, i) => { c.brain.wait = 1.6 + i * 0.35; }); this.later(3.4, () => { if (this.run === r && r.stage === 'out') this.wave(4, 'S', { swat: 1 }); }); this.say(['you', 'Start the engine!', 0.3], ['j', "It's an ice cream truck! It doesn't have an ENGINE sound, it has a SONG!"]);
  }
  outTick(dt) {
    const r = this.run, lv = this.lv, pc = G.player.char; r.t += dt; placePassenger(r.j, r.truck, 0); this.fishTick(dt); this.iceTick(dt); this.beltTick(dt); this.frostTick(dt); lv.alarm.visible = Math.floor(G.t * 3) % 2 === 0; const [x, z] = r.truck.doorPos(1), d = dist(pc.x, pc.z, x, z); if (r.go) return true; G.ui.objective(`Back to the truck: ${Math.round(d)} m`);
    if (d < 2.4 || dist(pc.x, pc.z, r.truck.x, r.truck.z) < 2.6) G.places.setPrompt('Get in', () => { r.go = true; }, [x, z]); if ((r.jing = (r.jing || 0) - dt) < 0) { r.jing = 6; bus.emit('horn', r.truck); } return false;
  }

  // ================================================================ 4: the horn sells ice cream
  // somewhere a good kilometre off, at the end of a long straight road
  goal() {
    if (this._goal) return this._goal; const s = this.spot(), M = G.map, x0 = s.x + s.n[0] * 12, z0 = s.z + s.n[1] * 12, C = M.nodes.filter((n) => { const d = dist(n.x, n.z, x0, z0); return d > 620 && d < 1150 && M.groundY(n.x, n.z) > -0.5; }), step = Math.max(1, Math.floor(C.length / 26)); let best = null, bs = -1e9;
    for (let i = 0; i < C.length; i += step) { const R = new Route(x0, z0, C[i].x, C[i].z); if (R.p.length < 4 || R.len < 950 || R.len > 1700) continue; let run = 0, k = R.p.length - 1; const a = R.along(R.len - 1); while (k > 0) { const l = R.L[k] - R.L[k - 1] || 1, dx = (R.p[k][0] - R.p[k - 1][0]) / l, dz = (R.p[k][1] - R.p[k - 1][1]) / l; if (dx * a.dx + dz * a.dz < 0.995) break; run += l; k--; } const sc = Math.min(run, 260) - Math.abs(R.len - 1250) * 0.12; if (sc > bs) { bs = sc; best = R; } }
    return (this._goal = best || new Route(x0, z0, C[0].x, C[0].z));
  }
  driveStart() {
    const r = this.run, P = G.player, pc = P.char, v = this.truck(), j = this.jeff(), s = this.spot(); this.clearFoes(); for (const t of r.tgs) t.on = false; this.frost(0); this.room(false); r.stage = 'drive'; G.R.hour = clamp(G.R.hour, 12, 17.6); r.t = 0; r.sq = new Squad({ dmg: 0.17, max: 3, spots: [] }); r.route = this.goal(); r.ice3 = 3; r.iceT = 0; r.scoops = []; r.puds = []; r.spun = 0; r.hunt = 1.5; Object.assign(j, { brain: null, rideIn: null, vehicle: null, hidden: false });
    if (!r.hole) { const h = r.hole = this.own(holeMesh(s.w, s.h)); h.position.set(s.x + s.n[0] * 0.16, 0.12, s.z + s.n[1] * 0.16); h.rotation.y = s.yaw; } r.hole.visible = true; const at = Math.max(14, r.route.where(s.x + s.n[0] * 14, s.z + s.n[1] * 14) + 16), [x, z, yaw] = r.route.lane(at), a = r.route.along(at);
    if (pc.vehicle) P.exitVehicle(false); Object.assign(v, { x, z, y: Math.max(0, G.map.groundY(x, z)), yaw, vx: a.dx * 13, vz: a.dz * 13, speed: 13, static: false, noEnter: false, pitch: 0, roll: 0, health: v.maxHealth }); v.ctrl.handbrake = false; P.spawnAt(x + 2, z, yaw); pc.floorRef = null; P.enterVehicle(v); P.camYaw = yaw; this.ride(v); P.cinematic = false;
    const g = r.route.along(r.route.len - 70); r.end = [g.x, g.z]; G.minimap.setRoute(g.x, g.z, 'Gustavo'); G.police.set(3); this.hunter(at - 34); this.hunter(at - 62); G.ui.bigText('SOFT SERVE', '#ffb6d5', how('Tap the horn to drop a scoop behind you', 'Press H to drop a scoop behind you', '{L3} drops a scoop behind you'));
    this.say(['j', "They're behind us! They're BEHIND us!", 0.3], ['you', "What's in the back?"], ['j', 'Four hundred litres of ice cream!', 0.2], ['you', "What's connected to the horn?", 0.3], ['j', '...Oh, I LIKE Gustavo.']);
  }
  hunter(s) { const r = this.run; let i = r.n; return this.hunt(r.route, s, { type: Math.random() < 0.7 ? 'suv' : 'police', paint: undefined, siren: true, who: () => { i++; return [FEDS[i % FEDS.length], fed(i)]; } }); }
  scoop() {
    const r = this.run, v = r.truck; if (r.ice3 < 1 || r.scCd > 0) return; r.ice3--; r.scCd = 0.35; r.served = (r.served || 0) + 1; const i = r.served, m = this.own(scoopMesh(i)), [x, y, z] = P2.local(v, rand(-0.4, 0.4), 1.2, -v.def.len / 2 - 0.4), f = [Math.sin(v.yaw), Math.cos(v.yaw)]; m.position.set(x, y, z); r.scoops.push({ m, i, v: [v.vx * 0.45 - f[0] * 2 + rand(-1.6, 1.6), 3.2, v.vz * 0.45 - f[1] * 2 + rand(-1.6, 1.6)] }); bus.emit('sound', 'whoosh', x, z); G.pad.shake(0.4, 0.4, 0.1);
  }
  serve(dt) {
    const r = this.run; r.scCd = (r.scCd || 0) - dt; if (r.ice3 < 3 && (r.iceT += dt) > 2.1) { r.iceT = 0; r.ice3++; bus.emit('sound', 'click'); }
    for (const s of [...r.scoops]) { s.v[1] -= 15 * dt; const p = s.m.position; p.x += s.v[0] * dt; p.y += s.v[1] * dt; p.z += s.v[2] * dt; s.m.rotation.x += dt * 5; const g = Math.max(0, G.map.groundY(p.x, p.z, p.y)); if (p.y > g + 0.35) continue; r.scoops.splice(r.scoops.indexOf(s), 1); this.scene.remove(s.m); r.meshes.splice(r.meshes.indexOf(s.m), 1); const m = this.own(puddleMesh(s.i)); m.position.set(p.x, g + 0.03, p.z); m.rotation.y = rand(0, 6); m.scale.setScalar(0.3); r.puds.push({ m, x: p.x, z: p.z, t: 0 }); bus.emit('sound', 'splash', p.x, p.z); for (let i = 0; i < 12; i++) G.weapons.emit(p.x, g + 0.3, p.z, rand(-3, 3), rand(1.5, 4), rand(-3, 3), 0.7, 0.14, 1, 0.85, 0.9, 0.9, 11, 0); }
    for (const q of [...r.puds]) { q.t += dt; q.m.scale.setScalar(Math.min(1.25, 0.3 + q.t * 4)); if (q.t > 16) { r.puds.splice(r.puds.indexOf(q), 1); this.scene.remove(q.m); r.meshes.splice(r.meshes.indexOf(q.m), 1); } }
    for (const v of G.vehicles.list) {
      if (v === r.truck || v.kind !== 'car' || v.destroyed || v.static) continue; if (v.slide > 0) { v.slide -= dt; v.yaw += v.slideD * dt * 5.4 * Math.min(1, v.slide); v.yawRate = 0; const k = Math.exp(-dt * 1.1); v.vx *= k; v.vz *= k; v.ctrl.throttle = 0; v.ctrl.handbrake = true; continue; }
      const sp = Math.hypot(v.vx, v.vz); if (sp < 6) continue; for (const q of r.puds) if ((q.x - v.x) ** 2 + (q.z - v.z) ** 2 < 6.8) { v.slide = 2.2; v.slideD = Math.random() < 0.5 ? 1 : -1; bus.emit('sound', 'skid', v.x, v.z); if (v.hunter || v.police) { r.spun++; this.served(r.spun, v); } break; }
    }
  }
  served(n) { if (n === 1) { G.ui.bigText('SERVED', '#ffb6d5', 'One order of raspberry'); this.say(['j', 'HA! They SLIPPED! They slipped on RASPBERRY!'], ['you', 'Next customer.']); } else if (n === 3) this.say(['j', "That one was pistachio. I'm sorry, but that one HURT."]); else if (n === 5) { G.ui.bigText('SOLD OUT', '#ffb6d5', 'Five cars'); this.say(['j', 'Should we be charging for this?']); } else if (n === 8) this.say(['you', "Eight. We're a franchise."]); }
  driveTick(dt) {
    const r = this.run, P = G.player, pc = P.char, v = r.truck; r.t += dt; if (v.destroyed || v.sinking) { G.missions.fail('The truck is gone, and so are the drives.'); return false; } if (!this.ride(v)) { G.missions.fail('You left Jeffery behind.'); return false; } if (G.police.stars < 2) G.police.set(2); this.serve(dt); if (pc.vehicle !== v) { G.ui.objective('Get back in the ice cream truck'); return false; }
    const s = r.route.where(v.x, v.z), left = Math.max(0, r.route.len - 70 - s), d = dist(v.x, v.z, ...r.end); G.ui.objective(`Gustavo is waiting: ${left > 950 ? (left / 1000).toFixed(1) + ' km' : Math.round(left / 10) * 10 + ' m'}. Scoops: ${r.ice3}`);
    const L = this.hunters(); for (const q of L) if (dist(q.x, q.z, v.x, v.z) > 240) G.vehicles.remove(q); if ((r.hunt -= dt) < 0 && L.length < 4 && left > 140) { r.hunt = rand(3.6, 5.4); if (Math.abs(v.speed) > 8) this.hunter(Math.random() < 0.8 ? s - 62 : s + 130); }
    if (left < r.route.len * 0.62 && !r.m1 && !r.q.length) { r.m1 = 1; this.say(['j', 'Can you turn the music off?', 0.2], ['you', "I tried. It isn't connected to anything."], ['j', "Then where's it COMING from?"]); } if (left < r.route.len * 0.3 && !r.m2) { r.m2 = 1; this.say([HOLT, 'All units. Do not drive through the ice cream.', 0.4], [HOLT, "...I said DON'T.", 0.5]); }
    if (left < 210 && !r.m3) { r.m3 = 1; this.say(['j', "There's Gustavo! He's got a... is that a magnet?", 0.2], ['you', 'Hold on to something.']); } return d < 34 || left < 6;
  }

  // ---------------------------------------------------------------- how it ends
  end(ok, why, quiet) {
    const was = this.run; if (!was) return; const s = was.stage, P = G.player; this.wipe(false); this.sky(null); this.frost(0); const lv = this.lv; if (lv) { lv.group.visible = false; lv.truckCol.on = lv.doorCol.on = lv.gateCol.on = false; lv.brake.visible = true; } if (G.hollow.cone) G.hollow.cone.visible = false;
    if (P.interior === lv && lv) { P.interior = null; const q = this.spot(); if (P.state === 'alive') P.spawnAt(q.x + q.n[0] * 9, q.z + q.n[1] * 9, q.yaw); } if (quiet) return; if (!ok) { const cp = s === 'hall' || s === 'out' ? 'hall' : s === 'drive' || s === 'lift' || s === 'plan' ? 'truck' : null; if (cp) { G.save.data.p2cp = cp; G.save.dirty(); } } G.hollow.dim(0);
  }
  update(dt) { const lv = this.lv; if (lv) lv.group.visible = G.player.interior === lv; if (this.run) this.chat(dt); }
  music() { const r = this.run, s = r.stage; if (r.mood) return r.mood; if (s === 'ram') return 'van'; if (s === 'hall') return r.cold > 0.05 && r.got < 5 ? 'frost' : r.got >= 3 ? 'hall2' : 'hall'; if (s === 'out') return 'run'; if (s === 'drive') return r.route && r.m2 ? 'serve2' : 'serve'; return 'plan'; }
  get steps() {
    if (this._s) return this._s; const q = { type: 'custom', quiet: true, noMarker: true }, cp = (k) => this.run.cp === k;
    return (this._s = [
      { ...q, onStart: () => this.ramStart(), update: (a, dt) => this.ramTick(dt) },
      { ...q, onStart: (a) => { const go = () => { this.hallStart(); a.stepData.go = true; }; if (cp('hall')) go(); else crashScene(this, go); }, update: (a, dt) => !!a.stepData.go && this.hallTick(dt) },
      { ...q, onStart: (a) => holtScene(this, () => { this.outStart(); a.stepData.go = true; }), update: (a, dt) => !!a.stepData.go && this.outTick(dt) },
      { ...q, onStart: (a) => { const go = () => { this.driveStart(); a.stepData.go = true; }; if (cp('truck')) go(); else leaveScene(this, go); }, update: (a, dt) => !!a.stepData.go && this.driveTick(dt) },
      { ...q, onStart: (a) => { this.run.stage = 'lift'; liftScene(this, () => { a.stepData.ok = true; }); }, update: (a) => !!a.stepData.ok },
      { ...q, onStart: (a) => { this.run.stage = 'plan'; drivesScene(this, () => { a.stepData.ok = true; }); }, update: (a) => !!a.stepData.ok },
    ]);
  }
  // six of them on a table (scenes)
  stack(x, y, z, n = 6) { const g = new THREE.Group(), geo = this._dg || (this._dg = driveGeo()); for (let i = 0; i < n; i++) { const m = new THREE.Mesh(geo, MAT.city); m.position.set((i % 3 - 1) * 0.6, 0, i > 2 ? -0.42 : 0); m.rotation.y = (i * 1.7 % 0.4) - 0.2; g.add(m); } g.position.set(x, y, z); return this.own(g); }
}
