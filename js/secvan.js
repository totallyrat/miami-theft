// The Security Van Takedown (the planning screen in your office): a Sentinel armored truck loads cash at one bank
// and drives it across town to another. Take it down on the way and empty the back.
//   Three ways: shoot the driver through the windscreen (cars have interiors: you can see who's driving, and a dead
//   driver means nobody's steering), ram it until it crashes, or put a rocket in it (the back doors blow open, but a
//   truck that burns out burns some of the cash with it).
//   Get too close for too long, shoot near it or hit it, and they know: the driver floors it, the guard riding
//   shotgun shoots back and the cops get a call. Let it reach the other bank and it's over.
//   When it stops, the two guards riding in the back come out shooting. Get the cases ($300k–$600k), lose the cops.
// Crews of up to 4 through the heist lobby: the leader's game drives the truck and streams where it is ('svan'
// messages); everyone else gets a copy that follows it. Hits on the copy (the driver, rams, rockets) go to the leader.
// Everyone grabs their own cases and gets paid their own take.
import { G, bus, dist, clamp, rand, pick, fmtMoney, escapeHtml } from './game.js';
import { crewLead } from './crewkeep.js';
import { Character } from './characters.js';
import { LeaderBrain, routePath } from './crew.js';
import { HostileBrain } from './missions.js';

const BANKS = ['bank1', 'bank2', 'bank3', 'reserve'];
const MIN_TAKE = 300000, MAX_TAKE = 600000, DEPART_T = 150, DEPART_R = 160, RAM_NEED = 34, CALM = 11, FLEE = 19;
const GUARD = 'cop', SENTINEL = [0.2, 0.24, 0.3], SENTINEL2 = [0.12, 0.13, 0.16];
const fmtT = (t) => `${Math.floor(Math.max(0, t) / 60)}:${String(Math.floor(Math.max(0, t) % 60)).padStart(2, '0')}`;

// the guard riding shotgun: shoots back out of the window once they know
class ShotgunBrain {
  constructor(mgr, c) { this.mgr = mgr; this.char = c; this.cd = rand(1, 2); }
  onHurt() { this.mgr.spook('They\'re shooting at the truck'); }
  update(dt) {
    const c = this.char, r = this.mgr.run, pc = G.player.char;
    if (c.dead || !r || !r.spooked || G.player.state !== 'alive' || pc.hidden) return;
    const d = dist(c.x, c.z, pc.x, pc.z);
    this.cd -= dt;
    if (this.cd > 0 || d > 55) return;
    this.cd = rand(0.9, 1.7);
    const ox = c.x, oy = c.y + 1.5, oz = c.z, ex = pc.x + rand(-2, 2), ey = pc.y + 1.1, ez = pc.z + rand(-2, 2);
    const l = Math.hypot(ex - ox, ey - oy, ez - oz) || 1;
    G.weapons.fire(c, 'pistol', ox + (ex - ox) / l * 1.4, oy, oz + (ez - oz) / l * 1.4, (ex - ox) / l, (ey - oy) / l, (ez - oz) / l, { dmgMul: 0.15 });
  }
}

export class SecVan {
  constructor() {
    this.run = null; this.van = null; this.drv = null; this.pas = null;
    this.hud = document.createElement('div'); this.hud.id = 'vanHud'; this.hud.style.display = 'none';
    (document.getElementById('hud') || document.body).appendChild(this.hud);
    // (a rocket kills the driver before its 'explosion' event goes out: tell the two apart by what killed him)
    bus.on('driverShot', (v, c) => { const r = this.run; if (r && v === this.van) this.hit(c && /explosion|rpg|rocket/.test(c.lastKind || '') ? 'rocket' : 'driver'); });
    bus.on('vcollide', (a, b, rv) => {
      const r = this.run, v = this.van, pc = G.player.char;
      if (!r || !v || r.down || (a !== v && b !== v)) return;
      const o = a === v ? b : a;
      if (o.driver !== pc && !(G.ride && G.ride.vehicle && G.ride.vehicle() === o)) return;
      this.ram(rv);
    });
    // (the bus hands listeners three arguments: x, y, z. This fires before the blast hurts anyone, so a rocket that
    // kills the driver still counts as a rocket)
    bus.on('explosion', (x, y, z) => { const r = this.run, v = this.van; if (r && v && !r.down && dist(x, z, v.x, v.z) < 9 && Math.abs(y - v.y) < 8) this.hit('rocket'); });
    bus.on('vehicleDestroyed', (v) => { const r = this.run; if (r && v === this.van) { r.burnt = true; r.open = true; if (!r.down) this.hit('boom'); } });
    bus.on('gunshot', (shooter, x, z, w, quiet) => { const r = this.run, v = this.van; if (r && v && !quiet && !r.spooked && shooter === G.player.char && G.player.equipped !== 'fist' && dist(x, z, v.x, v.z) < 70) this.spook('Gunshots near the truck'); });
    bus.on('missionFailed', (def, why) => { const r = this.run; if (r && def === r.def) { this.send(r.auth || r.outOfLives ? 'fail' : 'out', { why: r.outOfLives ? 'The crew is out of lives' : why, team: !!r.outOfLives }); this.end(); } }); // (the truck lives on the leader's game: if they're out, everyone is)
    // team lives: 3 for the crew. Go down with one left and you're back on your feet on a street nearby, out of
    // the guards' sight
    G.player.reviveHooks.push(() => this.reviveHook());
    bus.on('missionComplete', (def) => { const r = this.run; if (r && def === r.def) this.end(); });
  }
  me() { return G.net && G.net.connected ? G.net.myId : 'me'; }
  pickRoute() { const a = pick(BANKS); return [a, pick(BANKS.filter((b) => b !== a))]; }
  rollTake() { return Math.round(rand(MIN_TAKE, MAX_TAKE) / 10000) * 10000; }
  boardText() { return 'A Sentinel armored truck runs cash between two banks. Shoot the driver, run it off the road, or put a rocket in it, then empty the back and lose the cops. Up to 4 crew. $300k – $600k each.'; }
  lobbyInfo(plan) {
    const A = G.map.poi((plan.route || [])[0]), B = G.map.poi((plan.route || [])[1]);
    return { title: 'Security Van Takedown', sub: A && B ? `${A.name} → ${B.name}` : 'Sentinel Armored', target: 'A Sentinel armored truck',
      approach: 'Shoot the driver, ram it, or a rocket', take: plan.take ? `${fmtMoney(plan.take)} each` : '$300k – $600k each',
      theme: { board: 0x2a2410, line: 0xffd23f, title: 'Security Van Takedown' } };
  }

  // ================================================================ start
  start(w, plan, asMember) {
    G.police.clear();
    if (this.run) return;
    if (G.missions.active) { G.ui.toast('Finish or abandon your current job first'); return; }
    const me = this.me();
    const route = Array.isArray(plan.route) && plan.route.length === 2 ? plan.route : this.pickRoute();
    const A = G.map.poi(route[0]), B = G.map.poi(route[1]);
    if (!A || !B) return;
    const r = this.run = {
      plan, w, A, B, take: plan.take || this.rollTake(), auth: !asMember, lead: asMember ? asMember.leader : me,
      mates: (plan.mates || []).filter((id) => id !== me), phase: 'loading', departT: DEPART_T, down: null, stopped: false,
      open: false, got: false, burnt: false, rams: 0, spooked: false, tailT: 0, hold: 0, holdKey: null, routeT: 0, sendT: 0,
      loaders: [], rear: [], tgt: null, t: 0, lives: 3,
    };
    this.spawnVan();
    r.def = this.makeDef();
    if (G.player.equip) G.player.equip(G.player.hasWeapon('rpg') ? 'rpg' : 'pistol');
    G.ui.bigText('SECURITY VAN TAKEDOWN', '#ffd23f', `${A.name} → ${B.name}`);
    this.intro(() => { if (this.run !== r) return; if (!G.missions.start(r.def, { noCall: true })) this.end(); });
  }
  // where the truck parks at a bank: the kerb of the nearest road, pointing along it
  curb(P, toward) {
    const rd = G.map.nearestRoad(P.doorX, P.doorZ), e = rd.edge;
    let dx = e.dx, dz = e.dz;
    if (toward && (toward.doorX - rd.x) * dx + (toward.doorZ - rd.z) * dz < 0) { dx = -dx; dz = -dz; }
    const o = Math.max(1.5, e.w / 2 - 1.8);
    return { x: rd.x - dz * o, z: rd.z + dx * o, yaw: Math.atan2(dx, dz) };
  }
  spawnVan() {
    const r = this.run, at = this.curb(r.A, r.B);
    const v = this.van = G.vehicles.spawn('secvan', at.x, at.z, at.yaw, 0x9aa0a6);
    Object.assign(v, { keep: true, mission: true, noSync: true, noEnter: true, secvan: true });
    v.ctrl.handbrake = true;
    if (!r.auth) { v.static = true; r.tgt = { x: at.x, z: at.z, yaw: at.yaw, s: 0 }; }
    const hurt = () => this.spook('They\'re shooting at the truck');
    const crew = (seat) => {
      const c = new Character(GUARD, at.x, at.z, at.yaw);
      Object.assign(c, { keep: true, mission: true, noCash: true, gun: 'pistol', paint: SENTINEL, paint2: SENTINEL2 });
      c.health = 90;
      c.vehicle = v;
      if (seat < 0) v.driver = c; else c.seatIdx = seat;
      G.npc.add(c);
      return c;
    };
    this.drv = crew(-1);
    this.drv.brain = { update: () => {}, onHurt: hurt };
    this.pas = crew(0);
    this.pas.brain = new ShotgunBrain(this, this.pas);
    // two more loading the back on the pavement (they ride in the back once it leaves)
    const fx = Math.sin(at.yaw), fz = Math.cos(at.yaw), bx = at.x - fx * 4.4, bz = at.z - fz * 4.4;
    for (let k = 0; k < 2; k++) {
      const c = new Character(GUARD, bx + (k ? 1 : -1) * 0.8 * fz, bz - (k ? 1 : -1) * 0.8 * fx, at.yaw);
      Object.assign(c, { keep: true, mission: true, noCash: true, gun: 'smg', paint: SENTINEL, paint2: SENTINEL2 });
      c.health = 90; c.pose.activity = k ? 'talk' : 'listen';
      c.brain = { update: (dt) => { if (!c.dead) c.physics(dt, 0, 0); }, onHurt: () => this.spook('A guard got hurt') };
      G.npc.add(c);
      r.loaders.push(c);
    }
  }
  makeDef() {
    const r = this.run, self = this;
    const steps = [
      { type: 'custom', text: `Get to ${r.A.name}: the Sentinel truck is loading there (it leaves in ${Math.round(DEPART_T / 60 * 2) / 2} minutes, or when it sees you coming)`, loc: () => ({ x: r.A.doorX, z: r.A.doorZ, label: `🚚 ${r.A.name}` }), noMarker: true, update: () => r.phase !== 'loading' || r.down },
      { type: 'custom', text: 'Take the truck down: shoot the driver, ram it off the road, or a rocket', noMarker: true, update: () => !!r.down && r.stopped },
      { type: 'custom', text: 'Empty the back of the truck', noMarker: true, update: () => r.got },
      { type: 'lose', text: 'Lose the cops' },
    ];
    return { id: 'secvan', contact: 'marisol', title: 'Security Van Takedown', pay: r.take, desc: 'A Sentinel armored truck.', intro: '', outro: '', payout: () => self.payout(), steps };
  }
  intro(done) {
    const CS = G.cutscene, r = this.run, v = this.van;
    if (CS.active) { done(); return; }
    CS.play('vanBrief', function* () {
      G.ui.black(true); yield 0.5;
      const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw), sx = -fz, sz = fx;
      CS.cut(v.x + fx * 10 + sx * 7, 3.4, v.z + fz * 10 + sz * 7, v.x, 1.2, v.z);
      G.ui.black(false);
      CS.glide(v.x + fx * 6 + sx * 6, 2.6, v.z + fz * 6 + sz * 6, v.x - fx * 2, 1.2, v.z - fz * 2, 0.4);
      CS.say('Marisol', `Sentinel Armored, truck seven. It's loading at ${r.A.name} right now, then it drives to ${r.B.name}.`);
      yield 4.4;
      CS.cut(v.x - fx * 11 - sx * 4, 2.2, v.z - fz * 11 - sz * 4, v.x - fx * 4, 1.0, v.z - fz * 4);
      CS.glide(v.x - fx * 9 - sx * 3, 2.0, v.z - fz * 9 - sz * 3, v.x - fx * 4, 1.0, v.z - fz * 4, 0.3);
      CS.say('Marisol', `About ${fmtMoney(r.take)} in cases. Two guards up front, two riding in the back.`);
      yield 4.0;
      CS.cut(v.x + fx * 3.5 + sx * 1.2, 1.7, v.z + fz * 3.5 + sz * 1.2, v.x, 1.6, v.z);
      CS.say('Marisol', 'Shoot the driver through the windscreen, run it off the road, or put a rocket in it. Then get the cases before the police turn up.');
      yield 5.0;
      G.ui.black(true); yield 0.5;
    }, () => { G.ui.black(false); CS.say(null); done(); });
  }

  // ================================================================ crew sync
  send(k, extra) {
    const r = this.run;
    if (!r || !r.mates.length || !G.net || !G.net.connected) return;
    for (const id of r.mates) G.net.send(Object.assign({ t: 'heist', to: id, ev: 'svan', k, lead: r.lead, name: G.save.data.name || 'Your crew' }, extra || {}));
  }
  reviveHook() {
    const r = this.run;
    if (!r) return null;
    if (r.lives <= 0) { r.outOfLives = true; return null; }
    r.lives--;
    this.send('life', { lives: r.lives });
    G.ui.toast(`🩹 ${r.lives ? `${r.lives} team ${r.lives === 1 ? 'life' : 'lives'} left` : 'That was the last team life'}`, 3500);
    return { go: () => {
      const P = G.player, pc = P.char, v = this.van;
      // 70 m back from the truck, on the road: close enough to get back in it, far enough not to be shot getting up
      const ox = v ? v.x : pc.x, oz = v ? v.z : pc.z;
      let dx = pc.x - ox, dz = pc.z - oz; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      const rd = G.map.nearestRoad(ox + dx * 70, oz + dz * 70);
      P.leaveInteriors();
      P.spawnAt(rd.x, rd.z, Math.atan2(ox - rd.x, oz - rd.z));
      G.ui.fade();
      G.ui.bigText('BACK IN', '#ffd23f', `${r.lives} team ${r.lives === 1 ? 'life' : 'lives'} left`);
    } };
  }
  onNet(m) {
    const r = this.run, who = m.name || 'Your crew';
    if (!r || m.lead !== r.lead) return;
    switch (m.k) {
      case 'life': if (typeof m.lives === 'number' && m.lives < r.lives) { r.lives = Math.max(0, m.lives | 0); G.ui.toast(`🩹 ${who} went down · ${r.lives} team ${r.lives === 1 ? 'life' : 'lives'} left`, 3500); } break;
      case 'pos': if (!r.auth && r.tgt) { r.tgt.x = m.x; r.tgt.z = m.z; r.tgt.yaw = m.yaw; r.tgt.s = m.s || 0; r.tgt.at = performance.now(); if (m.stop && r.down) r.stopped = true; } break;
      case 'depart': if (!r.auth && r.phase === 'loading') this.depart(true); break;
      case 'spook': this.spook(m.why || `${who} spooked the truck`, true); break;
      case 'hit': if (r.auth) this.hit(m.how, true); break;                  // a crew member hit their copy
      case 'ram': if (r.auth) this.ram(m.rv || 0, true); break;
      case 'down':
        if (!r.down) this.takedown(m.how, true);
        if (m.how === 'rocket' || m.how === 'boom') r.open = true;
        if (m.burnt) r.burnt = true;
        if (m.how === 'boom' && this.van && !this.van.destroyed) { r.burnt = true; this.van.explode(); }
        break;
      case 'out': G.ui.toast(`🚚 ${who} is out${m.why ? ` (${m.why.replace(/\.$/, '')})` : ''}`, 3500); r.mates = r.mates.filter((id) => id !== m.from); break;
      case 'done': G.ui.toast(`💰 ${who} got away with the cases`, 3500); break;
      case 'fail': if ((m.from === crewLead(r) || m.team) && G.missions.active && G.missions.active.def === r.def) G.missions.fail(m.why || 'The truck got away.'); break;
    }
  }

  // ================================================================ the truck
  depart(fromNet) {
    const r = this.run, v = this.van;
    if (!r || r.phase !== 'loading') return;
    r.phase = 'driving';
    // the loaders climb in the back (if they're still standing)
    for (const c of r.loaders) if (!c.dead) G.npc.remove(c);
    r.backN = r.loaders.filter((c) => !c.dead).length;
    r.loaders = [];
    bus.emit('sound', 'door', v.x, v.z);
    if (r.auth) { this.drive(); if (!fromNet) this.send('depart'); }
    G.ui.toast(`🚚 The truck is leaving ${r.A.name}`, 3000);
  }
  // whoever led the job is gone: the truck drives on from my game
  takeWheel() { const r = this.run, v = this.van; if (!r || r.auth || !v || v.removed) return; r.auth = true; r.tgt = null; if (r.down) return; v.static = false; if (r.phase !== 'loading') this.drive(); }
  drive() {
    const r = this.run, v = this.van;
    const to = this.curb(r.B, null);
    const pts = routePath(v.x, v.z, to.x, to.z, { drive: true });
    pts.push([to.x, to.z]);
    v.ctrl.handbrake = false;
    if (this.drv && !this.drv.dead) {
      this.drv.brain = new LeaderBrain(this.drv, { pts, drive: v, speed: r.spooked ? FLEE : CALM, onArrive: () => this.arrived() });
      this.drv.brain.onHurt = () => this.spook('They\'re shooting at the truck');
    }
  }
  arrived() {
    const r = this.run;
    if (!r || r.down || !r.auth) return;
    const M = G.missions;
    if (M.active && M.active.def === r.def) M.fail(`The truck made it to ${r.B.name}.`);
  }
  spook(why, fromNet) {
    const r = this.run;
    if (!r || r.spooked || r.down) return;
    r.spooked = true;
    if (!fromNet) this.send('spook', { why });
    if (r.phase === 'loading') {
      // the loaders draw on you, the truck goes without them
      for (const c of r.loaders) if (!c.dead) { c.brain = new HostileBrain(c); c.brain.alert = true; c.hostile = true; c.pose.activity = null; }
      r.loaders = [];
      this.depart(fromNet);
    }
    if (r.auth && this.drv && this.drv.brain && this.drv.brain.drive) this.drv.brain.speed = FLEE;
    if (G.police.stars < 1) G.police.set(1);
    G.ui.bigText('THEY MADE YOU', '#ff3b3b', why || 'The driver is flooring it');
  }
  // something hit the truck: on the leader's game it happens; on a crew member's it goes to the leader
  hit(how, fromNet) {
    const r = this.run;
    if (!r || r.down) return;
    if (!r.auth) { if (!fromNet) this.send('hit', { how }); this.takedown(how, false); return; }
    this.takedown(how, false);
  }
  ram(rv, fromNet) {
    const r = this.run;
    if (!r || r.down) return;
    if (!r.auth) { if (!fromNet) this.send('ram', { rv }); this.spook('You hit the truck', false); return; }
    r.rams += rv;
    this.spook('You hit the truck', fromNet);
    if (r.rams >= RAM_NEED || rv > 20) this.takedown('ram', false);
    else G.ui.toast(`💥 ${Math.min(99, Math.round(r.rams / RAM_NEED * 100))}%: keep hitting it`, 1400);
  }
  takedown(how, fromNet) {
    const r = this.run, v = this.van, d = this.drv, p = this.pas;
    if (!r || r.down) return;
    r.down = how || 'driver';
    if (r.phase === 'loading') { r.phase = 'driving'; for (const c of r.loaders) if (!c.dead) { c.brain = new HostileBrain(c); c.brain.alert = true; c.hostile = true; } r.loaders = []; }
    const kill = (c, kind) => { if (c && !c.dead) { c.health = 0; c.die(null, kind); } };
    if (how === 'ram') { kill(d, 'car'); if (d && v.driver === d) G.vehicles.slump(v, d); if (r.auth) v.runaway = { t: 1.3, thr: 0.9, drift: pick([-1, 1]) * rand(0.7, 1) }; }
    if (how === 'driver') { kill(d, 'pistol'); if (d && v.driver === d) G.vehicles.slump(v, d); }
    if (how === 'rocket' || how === 'boom') {
      kill(d, 'explosion'); kill(p, 'explosion');
      if (d && v.driver === d) G.vehicles.slump(v, d);
      if (p) p.pose.slump = 1;
      r.open = true; r.backN = 0;
      if (r.auth) { v.runaway = null; v.vx *= 0.25; v.vz *= 0.25; if (!v.destroyed) v.damage(1200, G.player.char); }
    }
    if (r.auth && !fromNet) this.send('down', { how: r.down, burnt: r.burnt });
    G.police.set(Math.max(G.police.stars, 2));
    G.ui.bigText('TRUCK DOWN', '#ffd23f', { driver: 'The driver is slumped over the wheel', ram: 'It\'s going off the road', rocket: 'The back doors blew open', boom: 'It\'s burning: grab what you can' }[r.down] || '');
    G.phone.message('marisol', r.down === 'boom' ? 'It went up. Some of that cash is on fire. Get what you can and go.' : 'It\'s down. Get the cases out of the back before the police get there.', null, 'Marisol');
  }
  // once it's stopped: the guard riding shotgun and the two in the back come out shooting
  stopped() {
    const r = this.run, v = this.van, p = this.pas;
    if (!r || r.stopped === 'done') return;
    r.stopped = 'done';
    if (p && !p.dead && p.vehicle === v) {
      const [dx, dz] = v.doorPos(-1);
      p.vehicle = null; p.seatIdx = undefined; p.hidden = false;
      const P = p.pose; P.state = 'stand'; P.sitBlend = 0; P.slump = 0; P.rootPitch = 0; P.rootRoll = 0; P.rootY = 0;
      p.x = dx; p.z = dz; p.y = Math.max(0, G.map.groundY(dx, dz));
      p.brain = new HostileBrain(p); p.brain.alert = true; p.hostile = true;
    }
    if (r.down !== 'rocket' && r.down !== 'boom') {
      const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw), bx = v.x - fx * (v.def.len / 2 + 1.2), bz = v.z - fz * (v.def.len / 2 + 1.2);
      for (let k = 0; k < (r.backN === undefined ? 2 : r.backN); k++) {
        const c = new Character(GUARD, bx + (k ? 1 : -1) * fz, bz - (k ? 1 : -1) * fx, v.yaw + Math.PI);
        Object.assign(c, { keep: true, mission: true, noCash: true, hostile: true, gun: 'smg', paint: SENTINEL, paint2: SENTINEL2 });
        c.health = 90; c.y = Math.max(0, G.map.groundY(c.x, c.z));
        c.brain = new HostileBrain(c); c.brain.alert = true;
        G.npc.add(c); r.rear.push(c);
      }
      if (r.rear.length) { bus.emit('sound', 'door', v.x, v.z); G.ui.toast('🚪 The back doors open: the guards inside come out shooting', 2600); }
    }
  }
  payout() {
    const r = this.run, d = G.save.data;
    const take = r ? Math.round(r.take * (r.burnt ? 0.7 : 1) / 1000) * 1000 : 0;
    d.vanJobs = (d.vanJobs || 0) + 1;
    if (d.office) { d.office.vans = (d.office.vans || 0) + 1; d.office.earned = (d.office.earned || 0) + take; }
    G.save.dirty();
    if (take > 0) { if (G.qb) G.qb.receive(take, 'Marisol · Front Desk', 'Security Van Takedown'); else { G.save.addMoney(take); G.ui.moneyPop(take); } }
    if (G.offices) G.offices.refreshScreen();
    this.send('done');
    const how = r ? { driver: 'One shot through the windscreen. Very tidy.', ram: 'You ran an armored truck off the road. Sentinel is going to need a new truck.', rocket: 'A rocket. Subtle.', boom: 'It\'s still burning on the news.' }[r.down] || '' : '';
    setTimeout(() => G.facetime.call('marisol', `${how} The cases are clean: I've sent you ${fmtMoney(take)}.${r && r.burnt ? ' Less than it could have been: some of it burned.' : ''}`, null), 2600);
  }

  // ================================================================ per frame
  update(dt) {
    const r = this.run, P = G.player, pc = P.char, v = this.van;
    if (!r || !v) { this.hud.style.display = 'none'; return; }
    r.t += dt;
    // a crew member's copy follows the leader's truck
    if (!r.auth && r.tgt) {
      const T = r.tgt, k = Math.min(1, dt * 6);
      T.x += Math.sin(T.yaw) * T.s * dt; T.z += Math.cos(T.yaw) * T.s * dt;
      const dd = dist(v.x, v.z, T.x, T.z);
      if (dd > 40) { v.x = T.x; v.z = T.z; v.yaw = T.yaw; }
      else { v.x += (T.x - v.x) * k; v.z += (T.z - v.z) * k; v.yaw += Math.atan2(Math.sin(T.yaw - v.yaw), Math.cos(T.yaw - v.yaw)) * k; }
      v.speed = T.s; v.vx = Math.sin(v.yaw) * T.s; v.vz = Math.cos(v.yaw) * T.s;
      v.y = Math.max(0, G.map.groundY(v.x, v.z));
    }
    // the leader streams the truck
    if (r.auth && r.mates.length) {
      r.sendT -= dt;
      if (r.sendT <= 0) { r.sendT = 0.15; this.send('pos', { x: +v.x.toFixed(2), z: +v.z.toFixed(2), yaw: +v.yaw.toFixed(3), s: +(v.destroyed ? 0 : v.speed || 0).toFixed(2), stop: !!(r.down && r.stopped) }); }
    }
    if (r.phase === 'loading') {
      r.departT -= dt;
      if (r.auth && (r.departT <= 0 || dist(pc.x, pc.z, v.x, v.z) < DEPART_R * (pc.vehicle ? 1 : 0.5))) this.depart();
    }
    // following it: too close for too long and they notice
    if (r.phase === 'driving' && !r.down && !r.spooked) {
      const d = dist(pc.x, pc.z, v.x, v.z);
      r.tailT = d < 13 ? r.tailT + dt : Math.max(0, r.tailT - dt * 0.4);
      if (r.tailT > 7) this.spook('The driver noticed you tailing them');
    }
    // it went into the water: so did the money
    if (r.auth && v.y < -2.2 && !r.got) { const M = G.missions; if (M.active && M.active.def === r.def) M.fail('The truck went into the water. So did the cash.'); return; }
    // down: wait for it to stop
    if (r.down && !r.stopped && r.auth && (v.destroyed || Math.abs(v.speed || 0) < 1.2)) r.stopped = true;
    if (r.down && r.stopped && r.stopped !== 'done') this.stopped();
    // keep the minimap pointed at it
    r.routeT -= dt;
    if (r.routeT <= 0 && !r.got) { r.routeT = 0.5; G.minimap.setRoute(v.x, v.z, r.down ? '🚚 The truck' : '🚚 Sentinel truck'); }
    // the back of the truck
    if (r.down && r.stopped && !r.got && P.state === 'alive' && !pc.vehicle && !G.cutscene.active) {
      const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw), bx = v.x - fx * (v.def.len / 2 + 0.6), bz = v.z - fz * (v.def.len / 2 + 0.6);
      if (dist(pc.x, pc.z, bx, bz) < 2.2) {
        if (!r.open) this.hold(dt, 'open', 3, 'Prying the back doors open', () => { r.open = true; bus.emit('sound', 'door', bx, bz); G.ui.toast('🚪 Doors open'); });
        else this.hold(dt, 'grab', 2.5, 'Grabbing the cash cases', () => this.grab());
      }
    }
    this.updateHud();
  }
  hold(dt, key, secs, text, doneFn) {
    const r = this.run, held = G.input.held.use;
    if (r.holdKey !== key) { r.holdKey = key; r.hold = 0; }
    if (held) r.hold += dt; else r.hold = 0;
    G.places.setPrompt(held ? `${text}… ${Math.min(100, Math.round(r.hold / secs * 100))}%` : `Hold E: ${text.toLowerCase()}`, null);
    if (r.hold >= secs) { r.hold = 0; r.holdKey = null; doneFn(); }
  }
  grab() {
    const r = this.run;
    if (!r || r.got) return;
    r.got = true;
    bus.emit('sound', 'cash');
    G.police.set(Math.max(G.police.stars, 3));
    G.minimap.clearRoute();
    G.ui.bigText('GOT THE CASES', '#3dff8b', r.burnt ? 'Some of it is singed' : 'Now lose the cops');
  }
  updateHud() {
    const r = this.run, M = G.missions, a = M.active;
    if (!r || !a || a.def !== r.def) { this.hud.style.display = 'none'; return; }
    this.hud.style.display = 'block';
    const v = this.van, pc = G.player.char, d = Math.round(dist(pc.x, pc.z, v.x, v.z));
    const left = r.phase === 'driving' && !r.down ? Math.round(dist(v.x, v.z, r.B.doorX, r.B.doorZ)) : 0;
    this.hud.innerHTML = `<div class="hh-t">🚚 Security Van Takedown${r.spooked && !r.down ? ' · They know' : ''}</div>
      ${r.phase === 'loading' ? `<div class="hh-v${r.departT < 30 ? ' hot' : ''}">Leaves in ${fmtT(r.departT)}</div>` : ''}
      ${left ? `<div class="hh-b">📍 ${left} m from ${escapeHtml(r.B.name)}</div>` : ''}
      ${!r.got ? `<div class="hh-b keep">🚚 ${d} m away${r.rams > 0 && !r.down ? ` · 💥 ${Math.min(99, Math.round(r.rams / RAM_NEED * 100))}%` : ''}</div>` : ''}
      <div class="hh-b">💰 ${fmtMoney(Math.round(r.take * (r.burnt ? 0.7 : 1)))}${r.got ? ' · in the bag' : ''}</div>
      <div class="hh-l">${'❤️'.repeat(Math.max(0, r.lives))}${'🖤'.repeat(Math.max(0, 3 - r.lives))} <small>team lives</small></div>
      ${r.mates.length ? `<div class="hh-m">Crew: ${r.mates.length + 1} on the job</div>` : ''}`;
  }

  // ================================================================ the end
  end() {
    const r = this.run, v = this.van;
    if (!r) return;
    this.run = null;
    const wreck = v && !v.removed && (v.destroyed || r.down) && r.auth;
    for (const c of [this.drv, this.pas, ...r.loaders, ...r.rear]) {
      if (!c || c.removed) continue;
      // the dead driver stays slumped in a wreck (the city tidies both away later); everyone else goes
      if (wreck && c === v.corpse) { c.keep = false; continue; }
      if (c.dead && !c.vehicle) { c.keep = false; c.mission = false; continue; }
      G.npc.remove(c);
    }
    if (v && !v.removed) {
      if (wreck) { v.keep = false; v.mission = false; v.noEnter = false; } // a wreck: the city tidies it up
      else G.vehicles.remove(v);
    }
    this.van = this.drv = this.pas = null;
    this.hud.style.display = 'none';
    G.minimap.clearRoute();
  }
}
