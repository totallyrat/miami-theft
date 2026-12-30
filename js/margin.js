// Equalix Part Two, chapter 11: "Margin Call". Jeffery asks you up to his penthouse because there are cars outside. By the
// time you get there the FBI is in the lobby.
//   the penthouse: keep the agents off him while his safe opens (shoot the aquarium: forty thousand litres of help)
//   the trading floor below it: across the whole floor to the window hatch, with a ticker over the aisle that comes down
//   the window cleaners' lift: 250 metres down the outside of the tower, a helicopter on you, agents on ropes, a winch that
//   jams, and the only way to go on is to shoot the thing that holds you up
//   his gold car, the causeway, the roadblock, his helicopter on the beach, and out to the Hollow (scenes: marginscenes.js)
// Die on the way and you start again at the lift or at the car, not at the front door.
import { G, bus, dist, rand, clamp, angDiff, pick } from './game.js';
import { Character } from './characters.js';
import { placePassenger } from './crew.js';
import { ChaseBrain } from './aitakedown.js';
import { Squad } from './squad.js';
import { Rig } from './rig.js';
import { P2 } from './hollow.js';
import { tower, T, buildTrade, ticker, liftMesh, liftPlan, LIFT, rope, flood, safeProp, trestle, ROWS, HATCH, RING } from './margintower.js';
import { openScene, safeScene, boardScene, fallScene, flightScene, planScene } from './marginscenes.js';

const J = 'Jeffery Equalix', HOLT = 'Agent Holt', BEACH = [1110, 212], ROOF = 262;
const { JEFF, FEDS, fed, GOLD, GOLDS } = P2;

export class Margin {
  constructor(scene) {
    this.scene = scene; this.run = null; this.called = false; this.callT = 0; this.tidy = false;
    bus.on('missionFailed', (def, why) => { if (def && def.id === 'eqx11') this.end(false, why); });
    bus.on('missionComplete', (def) => { if (def && def.id === 'eqx11') { delete G.save.data.p2cp; G.save.dirty(); this.end(true); } });
    bus.on('playerRespawn', () => { if (this.tidy) { this.tidy = false; this.offTower(); } });
  }
  get PY() { return G.homes.unitY(tower(), { floor: 'top' }) - 2.2; }
  get FY() { return this.PY - 6.4; }
  // nobody down in the street hears a thing up there (police.js)
  get quiet() { const r = this.run; return !!r && r.stage !== 'car' && r.stage !== 'drive'; }

  // ---------------------------------------------------------------- how it starts
  phone() {
    const d = G.save.data; if ((d.eqxStory || 0) !== 10) return; clearTimeout(this._ct);
    if (G.facetime.active || G.missions.active || G.cutscene.active || G.player.state !== 'alive') { this._ct = setTimeout(() => this.phone(), 12000); return; }
    d.eqxP2 = 1; G.save.dirty(); const w = MARGIN_CALL.where(); G.ui.toast('Equalix, Part Two. Jeffery is calling', 3000);
    G.facetime.call('jeffery', [
      "It's me. Obviously it's me, nobody else has this lighting.",
      "There's a black car outside my tower. It's been there since eleven. Two people, and they've had lunch in it. Nobody stays in a car through lunch in this city. Not by choice.",
      "Come up, would you? I'd make coffee. I don't know how, but I'd make it.",
    ], () => G.minimap.setRoute(w.x, w.z, w.label));
  }
  meet(ch, done) {
    const P = G.player, cp = G.save.data.p2cp; if (!tower()) { done(); return; }
    if (P.char.vehicle) P.exitVehicle(false); this.end(false, '', true); G.police.clear(); G.R.hour = 18.3;
    this.run = { stage: 'call', chars: [], vehs: [], tgs: [], q: [], qt: 0, n: 0, t: 0, cp: cp || null, j: null, down: 0 }; this.jeff(); this.gear();
    if (cp) { G.ui.toast(cp === 'lift' ? 'Back to the window lift' : 'Back to the gold car', 2600); done(); } else openScene(this, done);
  }
  gear() {
    const inv = G.save.data.inv; for (const [id, m, r] of [['smg', 30, 180], ['pistol', 12, 48]]) { const w = inv.weapons[id] = inv.weapons[id] || { mag: m, reserve: 0 }; w.mag = Math.max(w.mag, m); w.reserve = Math.max(w.reserve, r); }
    G.player.char.armor = 100; bus.emit('invChanged'); G.save.dirty();
  }
  jeff() {
    const r = this.run, [x, z] = T(0, tower().D / 2 + 4), j = r.j = new Character(JEFF.model, x, z, 0);
    Object.assign(j, { keep: true, noCash: true, invulnerable: true, mission: true, friendly: true, noCrime: true, voice: 'jeffery', paint: JEFF.paint, paint2: JEFF.paint2, skin: JEFF.skin, brain: null }); G.npc.add(j); return j;
  }
  // put him somewhere (on a tower floor: fl)
  put(c, x, z, yaw, fl) { Object.assign(c, { x, z, y: fl ? fl.y : Math.max(0, G.map.groundY(x, z)), floorRef: fl ? fl.floorRef : null, yaw, hidden: false, vx: 0, vz: 0, vy: 0, sneaking: false }); c.pose.state = 'stand'; c.pose.sitBlend = 0; c.pose.activity = null; c.pose.aim = false; return c; }
  agent(x, z, yaw, o = {}) {
    const r = this.run, i = r.n++, c = new Character(o.swat ? 'swat' : FEDS[i % FEDS.length], x, z, yaw); if (!o.swat) Object.assign(c, fed(i));
    Object.assign(c, { hostile: true, mission: true, keep: true, noCash: true, noCrime: true, gun: o.gun || (o.swat ? 'smg' : 'pistol'), health: o.hp || (o.swat ? 92 : 58) }); if (o.fl) { c.y = o.fl.y; c.floorRef = o.fl.floorRef; } else c.y = Math.max(0, G.map.groundY(x, z)); G.npc.add(c); r.chars.push(c); return c;
  }
  target(o) { const t = Object.assign({ isTarget: true, assist: true, on: true, r: 0.6, x: 0, y: -99, z: 0 }, o); G.weapons.targets.push(t); this.run.tgs.push(t); return t; }
  say(...L) { const r = this.run; if (!r) return; r.q = L.map((l) => (Array.isArray(l) ? l : ['j', l])); r.qt = 0; }
  more(...L) { const r = this.run; if (r) r.q.push(...L.map((l) => (Array.isArray(l) ? l : ['j', l]))); }
  // in s seconds (the game's own, not the clock's)
  later(s, fn) { const r = this.run; (r.jobs = r.jobs || []).push({ s, fn }); }
  chat(dt) {
    const r = this.run; if (r.jobs) for (const q of [...r.jobs]) if ((q.s -= dt) <= 0) { r.jobs.splice(r.jobs.indexOf(q), 1); q.fn(); }
    if (!r.q.length || G.cutscene.active || (r.qt -= dt) > 0 || (G.voice && G.voice.busy())) return;
    const [w, l, g] = r.q.shift(); G.scenes.chatter(w === 'you' ? 'you' : w === 'j' ? J : w, l); r.qt = (g || 0.5) + (G.voice && G.voice.on ? 0.7 : 1 + l.length * 0.05);
  }

  // ---------------------------------------------------------------- how it ends
  end(ok, why, quiet) {
    const r = this.run; this.run = null; this.hide(); if (!r) return; const pc = G.player.char, pv = pc.vehicle;
    for (const t of r.tgs) { const i = G.weapons.targets.indexOf(t); if (i >= 0) G.weapons.targets.splice(i, 1); }
    if (r.rides) for (const q of r.rides) if (q.m) this.scene.remove(q.m); if (r.block) for (const b of r.block) this.scene.remove(b.m);
    if (this.L) { const on = this.L.has(pc); this.L.clear(); if (on && !ok) { pc.deck = null; if (G.player.state === 'alive') this.offTower(true); } }
    for (const v of r.vehs) if (v && !v.removed && v !== pv && !(ok && v === G.hollow.heli)) G.vehicles.remove(v); for (const c of r.chars) if (c && !c.removed) G.npc.remove(c);
    if (r.j && !r.j.removed) { if (G.crew.get('jeffery') === r.j) G.crew.remove('jeffery'); else G.npc.remove(r.j); } if (!ok && r.heli && G.hollow.heli === r.heli) G.hollow.heli = null;
    if (quiet) return; if (!ok) {
      const d = G.save.data, s = r.stage, cp = s === 'lift' || s === 'fall' ? 'lift' : s === 'car' || s === 'drive' || s === 'fly' || s === 'plan' ? 'drive' : null; if (cp) { d.p2cp = cp; G.save.dirty(); }
      if (G.homes.at && G.homes.at.H.eqx) { if (/wasted/i.test(why || '')) this.tidy = true; else this.offTower(); } G.hollow.dim(0);
      if (s === 'fly' || s === 'plan') { G.player.interior = null; G.hollow.vis(); const w = MARGIN_CALL.where(); G.player.spawnAt(w.x, w.z, 0); }
    } else setTimeout(() => G.ui.bigText('EQUALIX, PART TWO', GOLDS, 'The Hollow is your safe house now'), 4200);
  }
  offTower(force) { const H = tower(); if (!force && !(G.homes.at && G.homes.at.H === H)) return; const alive = G.player.state === 'alive'; G.homes.leaveAll(); G.player.char.deck = null; if (alive) { const [x, z] = T(0, H.D / 2 + 5); G.player.spawnAt(x, z, 0); } }
  hide() {
    if (this.safe) { this.safe.g.visible = false; this.safe.hinge.rotation.y = 0; if (this.safe.col) this.safe.col.on = false; } if (this.pool) { this.pool.g.visible = false; } if (this.tick_) this.tick_.g.visible = false; if (this.lm) this.lm.g.visible = false; if (G.hollow && G.hollow.cone) G.hollow.cone.visible = false;
    if (G.equalix && G.equalix.signMat) G.equalix.signMat.opacity = 1;
  }

  // ---------------------------------------------------------------- the tower: things that get built the first time they're needed
  props() {
    const H = tower(); if (this.safe) return; this.safe = safeProp(this.scene, H, this.PY); const [x, z] = T(...this.safe.at); this.safe.col = G.city.collider(x - 0.8, z - 0.55, x + 0.8, z + 0.55, this.PY + 1.6, 'wall', this.PY - 0.5); this.safe.col.on = false; this.pool = flood(this.scene, H, this.PY);
    this.tick_ = ticker(this.scene); const [tx, tz] = T(...RING); this.tick_.g.position.set(tx, this.FY + 2.86, tz); this.lm = liftMesh(this.scene);
    this.L = new Rig({ plan: liftPlan(), len: LIFT.len, wid: LIFT.wid, mesh: this.lm.g, name: 'the window lift' }); this.L.freeCam = true; const W = LIFT.wid / 2 - 0.16, Z = LIFT.len / 2 - 0.16; this.L.fence = [-W, W - 0.5, -Z, Z];
    this.L.keepIn = (K, cx, cy, cz, tx, ty, tz) => { const lim = this.L.x + 1.3, d = Math.hypot(cx - tx, cy - ty, cz - tz) || 1; if (cx > lim) { const k = clamp((lim - tx) / (cx - tx), Math.min(1, 1.45 / d), 1); cx = tx + (cx - tx) * k; cy = ty + (cy - ty) * k; cz = tz + (cz - tz) * k; } const o = Math.max(0, cx - lim); return [cx - o, Math.max(cy, this.L.y + 0.45), cz, tx - o, ty, tz]; }; // (the camera stays out here with you, never behind the glass: it moves over, it doesn't turn)
  }
  penthouse() { this.props(); const H = tower(); if (!(G.homes.at && G.homes.at.H === H && G.homes.at.dest.k === 'eqx')) G.homes.travel(H, { k: 'eqx' }); this.safe.g.visible = true; this.safe.col.on = true; return G.homes.at.fl; }
  trading() { this.props(); const H = tower(); if (!(G.homes.at && G.homes.at.dest.k === 'eqxtrade')) G.homes.travel(H, { k: 'eqxtrade', make: () => buildTrade(H, this.FY) }); return G.homes.at.fl; }

  // ================================================================ 1: the penthouse
  pentStart() {
    const r = this.run, H = tower(), z1 = H.D / 2 - 0.65, fl = this.penthouse(), P = G.player, pc = P.char; this.clearFoes(); r.stage = 'pent'; r.t = 0; r.open = 0; r.wave = 0; r.held = 0; r.grab = null; r.tank = 6; r.wet = -1; this.pool.g.visible = false; this.safe.hinge.rotation.y = 0;
    const [x, z] = T(1.6, z1 - 4.4); if (Math.abs(pc.y - fl.y) > 1 || dist(pc.x, pc.z, x, z) > 6) { P.spawnAt(x, z, Math.PI); pc.y = fl.y; pc.floorRef = fl.floorRef; } P.camYaw = Math.PI; P.camPitch = 0.12; P.equipped = 'smg'; pc.weapon = 'smg'; bus.emit('invChanged');
    const [jx, jz] = T(this.safe.at[0], z1 - 2.05); this.put(r.j, jx, jz, 0, fl); r.j.pose.activity = 'kneel';
    const S = (lx, lz, dx, dz) => { const [a, b] = T(lx, lz); return { x: a, z: b, dx, dz }; };
    r.sq = new Squad({ dmg: 0.17, max: 3, near: 11, spots: [S(5.8, -12.7, 0, 1), S(7.1, -12.7, 0, 1), S(5.0, -16.7, 0, 1), S(7.6, -16.7, 0, 1), S(5.2, 0.6, 0, 1), S(7.8, 0.6, 0, 1), S(-5.6, -7.6, 0, 1), S(-5.6, 3.9, 0, 1), S(-0.6, -9.6, 0, 1), S(0.6, -9.6, 0, 1), S(-11.3, -9.8, 0, 1), S(2.9, -2.4, 1, 0.2)],
      lanes: (c, x2, z2) => { const [cx, cz] = [H.cx, H.cz], lx = x2 - cx, lz = z2 - cz; return lx > 4.4 && lx < 9.6 && lz > -5.4 && lz < 1.6 ? [[cx + 7, cz - 7.4], [x2, z2]] : [[x2, z2]]; } });
    const ax = -(H.W / 2 - 0.65) + 1.2; for (const q of [-7.2, -3.6, 0, 3.6, 7.2]) { const [a, b] = T(ax, q); this.target({ x: a, y: fl.y + 2.1, z: b, r: 1.7, assist: false, glass: true, hit: (d, who) => { if (who === pc) this.crack(q); } }); }
    G.ui.bigText('MARGIN CALL', GOLDS, 'Keep the agents off Jeffery'); this.say(['j', "There's a machine gun in my desk. It was a gift. I wrote it down as a stapler.", 0.3], ['j', "It's a very good safe. I paid extra for it to be slow.", 5]);
  }
  clearFoes() { const r = this.run; for (const c of r.chars) if (!c.removed) G.npc.remove(c); r.chars = []; r.sq = null; }
  wave(n, o = {}) { // out of the elevator, two by two
    const r = this.run, H = tower(), fl = G.homes.at.fl, z0 = -(H.D / 2 - 0.65), out = []; bus.emit('sound', 'elevator', ...T(0, z0 + 3));
    for (let i = 0; i < n; i++) { const [x, z] = T((i % 2 ? 0.5 : -0.5), z0 + 1.2 + (i % 3) * 0.6), c = this.agent(x, z, 0, { fl, swat: i < (o.swat || 0), gun: o.gun }); r.sq.add(c, { wait: 0.5 + i * 0.55 }); out.push(c); } return out;
  }
  // one of them leaves the shooting to the others and goes for Jeffery
  runner(c) { c.brain.rush = true; c.brain.task = (b, dt) => { const r = this.run, j = r && r.j; if (!j || (r.grab && r.grab !== c)) return false; const dx = j.x - c.x, dz = j.z - c.z, d = Math.hypot(dx, dz); c.pose.aim = false; c.yaw += angDiff(Math.atan2(dx, dz), c.yaw) * Math.min(1, dt * 9); if (d > 1.15) { c.physics(dt, dx / d * 4.7, dz / d * 4.7, 10); return true; } c.physics(dt, 0, 0); if (r.grab !== c) { r.grab = c; this.say(pick(["Excuse me! I'm in the middle of something!", "He's got my sleeve! This is a very old sleeve!", 'A little help? Any time today?'])); } c.pose.activity = 'grab'; return true; }; }
  crack(lz) {
    const r = this.run; if (!r || r.wet >= 0) return; r.tank--; const ax = -(tower().W / 2 - 0.65) + 1.75, [x, z] = T(ax, lz), y = this.PY; bus.emit('sound', 'glass', x, z); for (let i = 0; i < 10; i++) G.weapons.emit(x, y + 1.9 + rand(-0.5, 0.5), z + rand(-0.6, 0.6), rand(1.5, 4), rand(0, 1.4), rand(-0.6, 0.6), 0.7, 0.12, 0.7, 0.88, 1, 0.8, 9, 0.2);
    if (r.tank > 0) { if (r.tank === 4) this.say("Careful, that's... actually, no. Keep going. Shoot it!"); return; } r.wet = 0; for (const t of r.tgs) if (t.glass) t.on = false; this.pool.g.visible = true; G.weapons.shake = Math.max(G.weapons.shake, 0.5); G.pad.shake(1, 0.7, 0.6); bus.emit('sound', 'glass', x, z); bus.emit('sound', 'splash', x, z); this.later(0.18, () => bus.emit('sound', 'splash', x, z));
    for (let i = 0; i < 90; i++) { const q = rand(-8.8, 8.8), [a, b] = T(ax, q); G.weapons.emit(a, y + rand(0.7, 3.2), b, rand(3, 9), rand(0, 3), rand(-1.4, 1.4), rand(0.6, 1.2), rand(0.14, 0.4), 0.66, 0.86, 1, 0.75, 10, 0.5); }
    let n = 0; for (const c of r.chars) { if (c.dead) continue; const lx = c.x - tower().cx, lq = c.z - tower().cz; if (lx < 5.5 && Math.abs(lq) < 11) { this.later(0.08 + (lx + 11) * 0.045, () => { if (!c.dead && !c.removed) G.hurt.down(c, 1, rand(-0.2, 0.2), 'legs', 4.4, rand(4, 5.5), 1.8, 1.6); }); n++; } }
    const pc = G.player.char; if (pc.x - tower().cx < 1 && Math.abs(pc.z - tower().cz) < 10) pc.vx += 7; if (n > 1) G.ui.bigText('FLOODED', '#6fc8ff', `${n} agents down`);
    this.say(['j', 'FORTY THOUSAND LITRES!', 0.2], ['you', 'What about the fish?'], ['j', 'They moved out on Tuesday. Gustavo had a feeling.']);
  }
  pentTick(dt) {
    const r = this.run, H = tower(), j = r.j, left = r.sq.left; r.t += dt; this.safe.hinge.rotation.y = 0;
    if (r.wave === 0 && r.t > 0.8) { r.wave = 1; this.wave(4); }
    if (r.wave === 1 && r.t > 6 && (left <= 1 || r.t > 20)) { r.wave = 2; r.w2 = r.t; const a = this.wave(5, { swat: 1 }); this.later(5, () => { const c = a.find((q) => !q.dead && !q.removed); if (c) this.runner(c); }); this.say(['j', "Left's eleven. Or right's eleven. It moves!", 4], r.wet < 0 ? ['j', "The aquarium! Shoot the aquarium! I never liked that aquarium!", 6] : ['j', 'That carpet was older than this country!', 6]); }
    if (r.wave === 2 && r.t > r.w2 + 7 && (left <= 1 || r.t > r.w2 + 22)) { r.wave = 3; const a = this.wave(6, { swat: 2 }); for (const [i, s] of [[0, 3.5], [3, 9]]) this.later(s, () => { const c = a[i]; if (!c.dead && !c.removed) this.runner(c); }); this.say(['j', 'How many of them ARE there? Who trained all these people?', 1], ['j', 'Nearly there! I can hear it thinking!']); }
    // somebody has hold of him: the safe has to wait, and not for long
    if (r.grab) { const c = r.grab; if (c.dead || c.removed || c.pose.state !== 'stand' || dist(c.x, c.z, j.x, j.z) > 2) { r.grab = null; if (!c.dead) c.brain.rush = false; } }
    if (r.grab) { r.held += dt; j.pose.activity = null; j.pose.handsUp = true; if (r.held > 11) { G.missions.fail('They arrested Jeffery.'); return false; } } else { r.held = Math.max(0, r.held - dt * 0.6); j.pose.handsUp = false; j.pose.activity = 'kneel'; j.yaw += angDiff(Math.atan2(this.safe.g.position.x - j.x, this.safe.g.position.z - j.z), j.yaw) * Math.min(1, dt * 6); r.open = Math.min(1, r.open + dt / 46); if (r.t % 0.9 < dt) bus.emit('sound', 'pick', j.x, j.z); }
    if (r.wet >= 0 && r.wet < 1) { r.wet = Math.min(1, r.wet + dt * 0.75); const k = 1 - (1 - r.wet) ** 3; this.pool.water.scale.set(0.4 + 7.4 * k, 1 + 10.5 * k, 1); }
    if (r.wet > 0.4) for (const c of r.chars) { if (c.dead || c.pose.state !== 'stand') continue; const lx = c.x - this.pool.x, lz = c.z - this.pool.z; if (lx * lx / 50 + lz * lz / 110 < 1 && Math.hypot(c.vx, c.vz) > 3 && Math.random() < dt * 0.55) { const s = Math.hypot(c.vx, c.vz); G.hurt.down(c, c.vx / s, c.vz / s, 'legs', 2.4, rand(1.6, 2.4), 1.4, 1.1); } }
    G.ui.robProgress({ label: r.grab ? `Get the agent off Jeffery: ${Math.ceil(11 - r.held)}` : r.open >= 1 ? 'The safe is open' : "Jeffery's safe", progress: r.grab ? r.held / 11 : r.open });
    G.ui.objective(r.grab ? 'Get the agent off Jeffery' : r.open >= 1 && left ? `The last agents: ${left}` : 'Keep the agents off Jeffery');
    return r.open >= 1 && r.wave >= 3 && !r.grab && (left <= 1 || r.t > 120);
  }

  // ================================================================ 2: the trading floor
  floorStart() {
    const r = this.run, H = tower(), fl = this.trading(), P = G.player, pc = P.char; this.clearFoes(); for (const t of r.tgs) t.on = false; this.safe.g.visible = this.pool.g.visible = false; this.safe.col.on = false; r.stage = 'floor'; r.t = 0; r.wave = 0; r.hatch = false; r.bolts = 0; r.drop = 0; r.dv = 0;
    const [x, z] = T(9.6, 17.2), [jx, jz] = T(10.8, 17.6); P.spawnAt(x, z, Math.PI); pc.y = fl.y; pc.floorRef = fl.floorRef; P.camYaw = Math.PI + 0.35; this.put(r.j, jx, jz, Math.PI, fl); const k = this.tick_; k.g.visible = true; k.g.position.y = this.FY + 2.86; k.g.rotation.set(0, 0, 0); k.cab.visible = true; r.eqx = 118.4; k.draw(r.eqx);
    const spots = [], S = (lx, lz, dz) => { const [a, b] = T(lx, lz); spots.push({ x: a, z: b, dx: 0, dz }); }; for (const q of ROWS) for (const s of [-1, 1]) for (const u of [2.8, 5.4, 8]) { S(s * u, q - 1.3, 1); S(s * u, q + 1.3, -1); }
    r.sq = new Squad({ dmg: 0.17, max: 4, near: 7.5, spots, lanes: (c, tx, tz) => {
      const cx = c.x - H.cx, cz = c.z - H.cz, lx = tx - H.cx, lz = tz - H.cz, lo = Math.min(cz, lz), hi = Math.max(cz, lz); if (!ROWS.some((q) => q > lo && q < hi)) return [[tx, tz]];
      let best = 0, bd = 1e9; for (const q of [0, -10.4, 10.2]) { const d = Math.abs(cx - q) + Math.abs(q - lx) + rand(0, 6); if (d < bd) { bd = d; best = q; } } return [[H.cx + best, c.z], [H.cx + best, tz], [tx, tz]]; } });
    const [bx, bz] = T(...RING); for (const s of [-1, 1]) this.target({ x: bx + s * k.R, y: this.FY + 2.86 + 1.0, z: bz, r: 0.42, hit: (d, who) => { if (who === pc) this.bolt(s); } });
    for (const t of r.tgs) if (t.r === 0.42) t.bolt = true;
    this.say(['j', 'Trading floor. Forty people, and every one of them went home at five. I pay them extra to go home at five.', 2.5], ['j', "The window cleaners' hatch is on the west side. Follow the arrows. I had arrows put in!", 5], ['j', "The ticker over the aisle weighs a ton. It's held up by two bolts and my reputation.", 8], ['you', 'So, two bolts.']);
  }
  bolt(s) {
    const r = this.run; if (!r || r.stage !== 'floor' || r.drop) return; const t = r.tgs.find((q) => q.bolt && q.on && Math.sign(q.x - this.tick_.g.position.x) === s); if (!t) return; t.on = false; r.bolts++; bus.emit('sound', 'ricochet', t.x, t.z); bus.emit('sound', 'rattle', t.x, t.z); G.weapons.sparks(t.x, t.y, t.z, 26); G.weapons.shake = Math.max(G.weapons.shake, 0.2);
    if (r.bolts === 1) { r.tilt = s; this.say('One! It had two!'); } else { r.drop = 0.001; this.tick_.cab.visible = false; }
  }
  fallRing(dt) {
    const r = this.run, k = this.tick_, g = k.g, y0 = this.FY + 0.03; if (!r.drop) { if (r.bolts) { const a = -r.tilt * 0.3; r.sw = (r.sw || 0) + dt; g.rotation.z += (a * (1 + Math.sin(r.sw * 5) * 0.25 * Math.exp(-r.sw * 0.6)) - g.rotation.z) * Math.min(1, dt * 7); g.position.y += (this.FY + 2.6 - g.position.y) * Math.min(1, dt * 7); } return; }
    if (r.drop === 2) return; r.dv += 20 * dt; g.position.y -= r.dv * dt; g.rotation.z *= 1 - Math.min(1, dt * 6); if (g.position.y > y0) return; g.position.y = y0; g.rotation.set(0, 0, 0.03); r.drop = 2; const [x, z] = [g.position.x, g.position.z];
    bus.emit('sound', 'crash3', x, z); bus.emit('sound', 'glass', x, z); G.weapons.shake = Math.max(G.weapons.shake, 0.7); G.pad.shake(1, 0.8, 0.45); for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283; G.weapons.sparks(x + Math.cos(a) * 2.7, y0 + 0.3, z + Math.sin(a) * 2.7, 6); G.weapons.smoke(x + Math.cos(a) * 3, y0 + 0.3, z + Math.sin(a) * 3, 1.1, false); }
    let n = 0; for (const c of r.chars) { const dx = c.x - x, dz = c.z - z, d = Math.hypot(dx, dz) || 1; if (c.dead || d > 4.6) continue; n++; if (d < 3.4) G.npc.onHit(c, 400, G.player.char, 'explosion', dx / d, dz / d); else G.hurt.down(c, dx / d, dz / d, 'body', 3, 3.6, 1.7, 1); }
    r.eqx = 0; k.draw(0); if (n) G.ui.bigText('MARKET CRASH', '#ff4a3f', n > 1 ? `${n} agents down` : 'One agent down'); this.say(['j', "That's going to be in the newspapers."], ['you', 'You ARE going to be in the newspapers.']);
  }
  // Jeffery on his own feet: a few steps behind you, head down when they shoot
  tail(dt, lanes) {
    const r = this.run, j = r.j, pc = G.player.char, d = dist(j.x, j.z, pc.x, pc.z), hot = r.sq && r.sq.left > 0; r.jt = (r.jt || 0) - dt; if (d > 3.4 && r.jt <= 0) { r.jt = 0.6; r.jp = lanes ? lanes(j, pc.x, pc.z) : [[pc.x, pc.z]]; }
    if (d < 2.3) r.jp = null; const w = r.jp && r.jp[0]; if (!w) { j.sneaking = hot; j.pose.activity = null; j.physics(dt, 0, 0); j.yaw += angDiff(Math.atan2(pc.x - j.x, pc.z - j.z), j.yaw) * Math.min(1, dt * 5); return; }
    j.sneaking = false; const ex = w[0] - j.x, ez = w[1] - j.z, e = Math.hypot(ex, ez); if (e < 0.5) { r.jp.shift(); return; } const s = d > 8 ? 6 : 4.4; j.physics(dt, ex / e * s, ez / e * s, 10); j.yaw += angDiff(Math.atan2(ex, ez), j.yaw) * Math.min(1, dt * 9); if (d > 16) { r.stuckJ = (r.stuckJ || 0) + dt; if (r.stuckJ > 3) { r.stuckJ = 0; j.x = pc.x + 0.6; j.z = pc.z + 1; } } else r.stuckJ = 0;
  }
  floorTick(dt) {
    const r = this.run, H = tower(), fl = G.homes.at && G.homes.at.fl, pc = G.player.char, j = r.j, lz = pc.z - H.cz, left = r.sq.left, k = this.tick_; if (!fl) return false; r.t += dt;
    k.tex.offset.x = (k.tex.offset.x + dt * 0.055) % 1; if (!r.drop && (r.dt = (r.dt || 0) - dt) < 0) { r.dt = 0.5; r.eqx = Math.max(3, r.eqx - rand(0.4, 3.1)); k.draw(r.eqx); } this.fallRing(dt); this.tail(dt, r.sq.lanes);
    if (r.wave === 0 && r.t > 0.6) { r.wave = 1; const a = this.wave(6, { swat: 1 }); a.forEach((c, i) => { const [x, z] = T([-3, 5.4, 0.6, 8, -8, -0.6][i], [-2.3, -2.3, -7, 1.9, -6.6, -9][i]); c.x = x; c.z = z; c.brain.wait = 0.6 + i * 0.3; }); }
    if (r.wave === 1 && r.t > 5 && (left <= 2 || lz < 5)) { r.wave = 2; this.wave(5, { swat: 1 }); this.say(['j', "That's Linda's desk! Linda, if you're under there, stay under there!", 2], ['j', 'Will somebody answer that phone? No! Nobody answer that phone!']); bus.emit('sound', 'ring'); }
    if (r.wave === 2 && r.t > 14 && (left <= 2 || lz < -2)) { r.wave = 3; this.wave(5, { swat: 3 }); this.say(['j', 'Swat! They sent swat! I gave to that charity!', 3]); }
    const [hx, hz] = T(-11.3, HATCH), near = dist(pc.x, pc.z, hx, hz) < 1.7; G.ui.objective(near ? 'Open the window hatch' : `Get to the window hatch, west side${left ? `. ${left} agents` : ''}`);
    if (r.hatch) return true; if (near && !G.player.activity) { if (dist(j.x, j.z, pc.x, pc.z) > 9) G.places.setPrompt('Wait for Jeffery', null); else G.places.setPrompt('Open the hatch', () => { pc.yaw = -Math.PI / 2; G.player.activity = { type: 'grab', t: 0, dur: 1.5, progress: true, label: 'The hatch', onDone: () => { r.hatch = true; bus.emit('sound', 'vault', hx, hz); } }; }, [hx, hz]); }
    return false;
  }

  // ================================================================ 3: down the outside of the tower
  liftAt(y) { const L = this.L, H = tower(); L.x = H.cx - H.W / 2 - 0.28 - LIFT.wid / 2; L.z = H.cz + HATCH; L.y = y; L.yaw = L.pitch = L.roll = 0; L.ox = undefined; L.oy = undefined; L.oz = undefined; for (const c of this.lm.cables) c.scale.y = Math.max(0.1, ROOF - y - 2.6); this.lm.g.visible = true; }
  board() { // everybody onto it, at the hatch
    this.props(); const r = this.run, pc = G.player.char; if (G.homes.at) G.homes.leaveAll(); this.liftAt(this.FY - 0.05); this.L.riders.clear(); this.L.board(pc, 0.2, 0, -1.1); this.L.board(r.j, 0.35, 0, 1.4); this.L.place(0); pc.floorRef = r.j.floorRef = null; r.j.pose.state = pc.pose.state = 'stand';
  }
  liftStart() {
    const r = this.run; this.clearFoes(); for (const t of r.tgs) t.on = false; if (this.tick_) this.tick_.g.visible = false; r.stage = 'lift'; r.t = 0; r.v = 2; r.ph = 0; r.rides = r.rides || []; r.out = 0; r.sq = new Squad({ dmg: 0.16, max: 2, spots: [] }); this.board(); const P = G.player, pc = P.char; P.camYaw = -Math.PI / 2 - 0.5; P.camPitch = 0.05; pc.yaw = P.camYaw; P.equipped = P.equipped && P.isGun() ? P.equipped : 'smg'; pc.weapon = P.equipped; P.cinematic = false; bus.emit('invChanged');
    if (!r.cp5) { r.cp5 = G.vehicles.spawn('heli', this.L.x - 70, this.L.z + 60, 0, 0x16233d); Object.assign(r.cp5, { static: true, keep: true, noEnter: true, noSync: true, mission: true }); r.vehs.push(r.cp5); } const v = r.cp5; Object.assign(v, { x: this.L.x - 60, z: this.L.z + 70, y: this.L.y + 4, yaw: 0, maxHealth: 1e7, health: 1e7 }); r.h = { a: 1.3, lit: 1, hp: 4, t: 0, cd: 2.5, n: 0, gone: 0 };
    r.lamp = this.target({ r: 1.5, hit: (d, who) => { if (who === pc && r.h.lit) this.lampHit(); } }); r.clutch = this.target({ r: 0.62, on: false, hit: (d, who) => { if (who === pc) this.clutchHit(); } }); r.chp = 2; this.lm.clutch.visible = true;
    this.say([HOLT, "Mr. Equalix. You're on a window cleaning platform.", 0.4], ['j', "I KNOW what I'm on!", 1.2], ['j', "They can only shoot what they can see. That light's the size of a bus!", 5]);
  }
  lampHit() { const r = this.run, h = r.h; h.hp--; G.weapons.sparks(r.lamp.x, r.lamp.y, r.lamp.z, 14); bus.emit('sound', 'hitmetal', r.lamp.x, r.lamp.z); if (h.hp > 0) return; h.lit = 0; h.n++; h.t = 0; r.lamp.on = false; bus.emit('sound', 'glass', r.lamp.x, r.lamp.z); G.weapons.fireball(r.lamp.x, r.lamp.y, r.lamp.z, 0.5); G.ui.bigText('LIGHTS OUT', '#ffe2a0', "They can't see you"); this.say(h.n === 1 ? ['you', 'Light bulb.'] : ['j', "You're very good at light bulbs.", 1]); }
  clutchHit() { const r = this.run; if (!r || r.ph !== 4) return; const c = r.clutch; G.weapons.sparks(c.x, c.y, c.z, 24); bus.emit('sound', 'hitmetal', c.x, c.z); G.weapons.shake = Math.max(G.weapons.shake, 0.25); if (--r.chp <= 0) { c.on = false; r.ph = 5; } }
  // agents on ropes. dz: where along the lift, land: this one wants to come aboard
  roper(dz, land, x = 0.55) {
    const r = this.run, L = this.L, c = this.agent(L.x + x, L.z + dz, -Math.PI / 2, { swat: land || r.n % 3 === 0, hp: land ? 66 : 9999, gun: 'pistol' }); const q = { c, dz, x, y: 24 + Math.random() * 4, st: 'in', hits: 0, cd: rand(1.6, 2.8), land, m: rope(this.scene), v: 0, t: 0 }; q.m.visible = true; r.rides.push(q); c.y = L.y + q.y; c.grounded = false;
    c.brain = { onHurt: (from) => { if (land && q.st === 'on') return; if (from && from !== G.player.char || q.st === 'out') return; if (++q.hits >= (land ? 3 : 2) || c.dead) { q.st = 'out'; q.v = 0; r.out++; G.ui.speech(c, pick(['Up! Up! Pull me up!', 'I want to go up now!', 'Winch! WINCH!'])); bus.emit('sound', 'rattle', c.x, c.z); if (c.dead || land) c.health = 9999; } }, update: () => {} }; return q;
  }
  ropes(dt) {
    const r = this.run, L = this.L, pc = G.player.char; for (const q of r.rides) {
      const c = q.c; if (!q.m) continue; if (c.removed) { this.scene.remove(q.m); q.m = null; continue; } q.t += dt;
      if (c.dead && (q.st === 'in' || q.st === 'hang')) { q.st = 'out'; q.v = 0; r.out++; c.health = 9999; } // (one clean hit is enough: up they go)
      if (q.st === 'on') { // standing on the deck with you. Knocked out: they pull him back up
        if (c.dead && (q.dt = (q.dt || 0) + dt) > 0.7) { L.leave(c); c.deck = null; q.st = 'out'; q.v = 0; q.y = c.y - L.y; r.out++; } q.m.visible = !c.deck || q.st === 'out'; if (q.st === 'on') continue;
      }
      if (q.st === 'out') { q.v = Math.min(16, q.v + dt * 22); q.y += q.v * dt; if (!c.dead) { c.pose.activity = 'wave'; c.pose.aim = false; c.weapon = null; } }
      else { const to = q.land ? 0 : 1.1 + Math.abs(q.dz) * 0.1; q.y += (to - q.y) * Math.min(1, dt * 1.25); if (q.st === 'in' && q.y - to < 0.5) q.st = 'hang'; if (q.land && q.y < 0.7) { q.st = 'on'; L.board(c, clamp(q.x, -1, 0.9), 0, q.dz); r.sq.add(c); c.brain.st = 'open'; c.brain.t = 99; c.health = 60; G.ui.speech(c, 'Hands where I can see them!'); bus.emit('sound', 'thud', c.x, c.z); q.m.visible = false; continue; } }
      c.x = L.x + q.x + Math.sin(q.t * 1.7 + q.dz) * 0.14; c.z = L.z + q.dz + Math.sin(q.t * 1.3) * 0.22; c.y = L.y + q.y; c.vx = c.vz = c.vy = 0; c.grounded = q.st === 'out'; c.floorRef = null; if (q.st !== 'out') { c.yaw = Math.atan2(pc.x - c.x, pc.z - c.z); c.weapon = c.gun; c.pose.aim = q.y < 9; }
      const h = Math.max(1, ROOF + 1 - c.y - 1.2); q.m.position.set(c.x, c.y + 1.2, c.z); q.m.scale.set(1, h, 1);
      if (q.st === 'hang' && !G.cutscene.active && (q.cd -= dt) < 0) { q.cd = rand(0.8, 1.5); this.pop(c, pc); }
      if (q.st === 'out' && (q.y > 34 || c.y > ROOF - 2)) { G.npc.remove(c); this.scene.remove(q.m); q.m = null; }
    }
    r.rides = r.rides.filter((q) => q.m);
  }
  pop(c, pc, dmg = 0.16, sp = 1) { const ox = c.x, oy = c.y + 1.4, oz = c.z, ex = pc.x + rand(-sp, sp), ey = pc.y + 1.1 + rand(-0.3, 0.3), ez = pc.z + rand(-sp, sp), l = Math.hypot(ex - ox, ey - oy, ez - oz); G.weapons.fire(c, c.gun || 'pistol', ox + (ex - ox) / l * 0.6, oy, oz + (ez - oz) / l * 0.6, (ex - ox) / l, (ey - oy) / l, (ez - oz) / l, { dmgMul: dmg }); }
  // the helicopter: keeps level with you, its light on the lift, and somebody in the door who shoots at what's in the light
  copter(dt) {
    const r = this.run, v = r.cp5, h = r.h, L = this.L, pc = G.player.char; if (!v || v.removed) return; h.t += dt; h.a += dt * 0.22; v.rotor = (v.rotor || 0) + dt * 32; const away = h.lit ? 0 : clamp(h.t / 3, 0, 1), tx = L.x - 27 - away * 26, tz = L.z + 14 + Math.sin(h.a) * 11 + away * 40, ty = L.y + 2.5 + Math.sin(h.a * 2.3) * 2 + away * 12, k = Math.min(1, dt * 1.6), ox = v.x, oz = v.z;
    v.x += (tx - v.x) * k; v.z += (tz - v.z) * k; v.y = Math.max(9, v.y + (ty - v.y) * Math.min(1, dt * 2.6)); v.vx = (v.x - ox) / Math.max(dt, 1e-3); v.vz = (v.z - oz) / Math.max(dt, 1e-3); v.yaw += angDiff(Math.atan2(L.x - v.x, L.z - v.z) + 0.5 * (1 - away) + away * 2.2, v.yaw) * Math.min(1, dt * 2); v.roll = clamp((v.z - oz) * 0.3, -0.25, 0.25); v.pitch = 0.05; v.health = v.maxHealth;
    const [lx, ly, lz] = P2.local(v, 0, 0.35, 2.7), t = r.lamp; t.x = lx; t.y = ly; t.z = lz; t.on = !!h.lit && (r.ph < 4 || h.n < 2); if (h.lit) { h.sx = (h.sx || 0) + ((pc.x + Math.sin(h.a * 3) * 0.8) - (h.sx || pc.x)) * Math.min(1, dt * 1.8); G.hollow.aimBeam([lx, ly, lz], [pc.x, pc.y + 0.9, pc.z + Math.sin(h.a * 4) * 0.8]); } else if (G.hollow.cone) G.hollow.cone.visible = false;
    if (!h.lit && h.t > 13 && h.n < 2 && r.ph < 4 && L.y < 150) { h.lit = 1; h.hp = 4; h.t = 0; this.say([HOLT, 'We brought a spare.', 0.3], ['j', 'Of COURSE they brought a spare!']); bus.emit('sound', 'click'); }
    if (h.lit && !G.cutscene.active && (h.cd -= dt) < 0) { h.cd = h.b > 0 ? 0.14 : rand(1.5, 2.4); if (!(h.b > 0)) h.b = 4; h.b--; const [gx, gy, gz] = P2.local(v, 1.3, 1.2, 0.4), ex = pc.x + rand(-1.3, 1.3), ey = pc.y + 1 + rand(-0.5, 0.5), ez = pc.z + rand(-1.5, 1.5), l = Math.hypot(ex - gx, ey - gy, ez - gz); this.gunner = Object.assign(this.gunner || {}, { x: gx, y: gy, z: gz, vehicle: v }); G.weapons.fire(this.gunner, 'rifle', gx, gy, gz, (ex - gx) / l, (ey - gy) / l, (ez - gz) / l, { dmgMul: 0.13, tracerCol: [1, 0.85, 0.5] }); }
  }
  // moves the lift (called before anybody walks: main.js), so everyone on it is exactly where it is
  move(dt) {
    const r = this.run, L = this.L; if (!r || r.stage !== 'lift' || G.cutscene.active && r.ph < 5) return; const busy = r.rides.filter((q) => q.st !== 'out').length + r.sq.left, lit = r.h.lit; let to = 5.2;
    if (r.ph === 1) to = lit ? (L.y < 205 ? 1 : 4.6) : 5.6; else if (r.ph === 2) to = busy ? (L.y < 158 ? 0.9 : 3.2) : 6; else if (r.ph === 3) to = busy ? (L.y < 104 ? 0.6 : 3) : 5.4; else if (r.ph === 4) to = 0;
    r.v += (to - r.v) * Math.min(1, dt * (r.ph === 4 ? 9 : 1.6)); L.y -= r.v * dt; r.sway = (r.sway || 0) + dt; const jam = r.ph === 4 ? Math.min(1, (r.jt4 = (r.jt4 || 0) + dt * 2.4)) : 0; L.roll = Math.sin(r.sway * 1.1) * 0.008; L.pitch = Math.sin(r.sway * 0.8) * 0.006 + jam * 0.15 + (jam ? Math.sin(r.sway * 7) * 0.006 : 0); L.z = tower().cz + HATCH + Math.sin(r.sway * 0.7) * 0.05; for (const c of this.lm.cables) c.scale.y = Math.max(0.1, ROOF - L.y - 2.6); L.place(dt);
  }
  liftTick(dt) {
    const r = this.run, L = this.L, pc = G.player.char, j = r.j; if (r.ph === 5) return true; r.t += dt; this.copter(dt); this.ropes(dt); j.sneaking = true; j.physics(dt, 0, 0); j.yaw += angDiff(Math.atan2(pc.x - j.x, pc.z - j.z), j.yaw) * Math.min(1, dt * 4);
    if (!L.has(pc) && G.player.state === 'alive') { L.board(pc, 0, 0, 0); } // (nobody falls off this thing)
    const live = r.rides.filter((q) => q.st !== 'out').length + r.sq.left;
    if (r.ph === 0 && r.t > 1) r.ph = 1;
    if (r.ph === 1) { G.ui.objective(r.h.lit ? 'Shoot out the searchlight' : 'Hold on'); if (!r.h.lit && L.y < 208 || L.y < 196) { r.ph = 2; r.w = 0; r.wt = 0; this.say(['j', "There are people coming down my windows. On ropes!", 0.3], ['j', "They're scuffing the glass!", 4]); } }
    if (r.ph === 2) { if (!r.w) { r.w = 1; this.roper(-5.2); this.roper(5.2); } if ((r.wt += dt) > 6 && r.w === 1 && live <= 1) { r.w = 2; this.roper(-5.4); this.roper(5.4); this.roper(1.2, true); } G.ui.objective(live ? `Knock them off their ropes: ${live}` : r.h.lit ? 'Shoot out the searchlight' : 'Hold on'); if (r.w === 2 && !live && L.y < 162) { r.ph = 3; r.w = 0; r.wt = 0; } }
    if (r.ph === 3) { if (!r.w) { r.w = 1; this.roper(-1.6, true); this.roper(5.4); this.say(['j', 'This one wants to come aboard! Tell him we\'re full!']); } if ((r.wt += dt) > 7 && r.w === 1 && live <= 1) { r.w = 2; this.roper(0.4, true); this.roper(-5.3); this.roper(5.5); } G.ui.objective(live ? `Knock them off: ${live}` : 'Hold on'); if (r.w === 2 && !live && L.y < 108) this.jam(); }
    if (r.ph === 4) { r.clutch.on = true; [r.clutch.x, r.clutch.y, r.clutch.z] = L.world(0, 1.84, LIFT.len / 2 - 0.42); if (Math.random() < dt * 9) G.weapons.sparks(r.clutch.x, r.clutch.y, r.clutch.z, 3); if ((r.t4 = (r.t4 || 0) + dt) > 9 && r.t4 % 9 < dt && live < 2) this.roper(-5.3); G.ui.objective(r.t4 > 3 ? 'Shoot the red clutch' : 'The winch is stuck'); if (r.t4 > 30) r.ph = 5; }
    return false;
  }
  jam() {
    const r = this.run, L = this.L; r.ph = 4; r.t4 = 0; r.jt4 = 0; r.chp = 2; bus.emit('sound', 'crash2', L.x, L.z); bus.emit('sound', 'rattle', L.x, L.z); G.weapons.shake = Math.max(G.weapons.shake, 0.6); G.pad.shake(1, 0.9, 0.5); const [x, y, z] = L.world(0, 1.84, LIFT.len / 2 - 0.42); G.weapons.sparks(x, y, z, 40);
    this.say(['you', 'Why did we stop?', 0.2], ['j', "It's stuck. It's the clutch. The red part.", 0.3], ['you', 'And which part is holding us up?', 0.3], ['j', '...Also the red part.', 1.6], ['you', 'Hold on to something.', 0.2], ['j', "I'm holding on to YOU!", 1]);
  }

  // ================================================================ 4: his car, the causeway, the beach
  carGeo() { const [x, z] = T(-tower().W / 2 - 8, HATCH + 12), q = G.map.nearestRoad(x, z), e = q.edge; let n = [-e.dz, e.dx]; if (n[0] * (tower().cx - q.x) + n[1] * (tower().cz - q.z) < 0) n = [-n[0], -n[1]]; return { x: q.x + n[0] * (e.w / 2 - 1.5), z: q.z + n[1] * (e.w / 2 - 1.5), yaw: Math.atan2(n[1], -n[0]), n, e }; }
  coupe() { const r = this.run; if (r.coupe && !r.coupe.removed) return r.coupe; const c = this.carGeo(), v = r.coupe = G.vehicles.spawn('coupe', c.x, c.z, c.yaw, GOLD); v.keep = v.mission = true; r.vehs.push(v); return v; }
  driveStart() {
    const r = this.run, P = G.player, pc = P.char; if (G.homes.at) G.homes.leaveAll(); this.props(); this.clearFoes(); for (const t of r.tgs) t.on = false; r.stage = 'car'; r.t = 0; r.sq = new Squad({ dmg: 0.17, max: 3, spots: [] }); this.L.clear(); this.liftAt(0.32); this.lm.clutch.visible = false; this.L.pitch = 0.05; this.L.place(0);
    if (r.cp5 && !r.cp5.removed) G.vehicles.remove(r.cp5); r.cp5 = null; if (G.hollow.cone) G.hollow.cone.visible = false; for (const q of r.rides || []) { if (q.m) this.scene.remove(q.m); } r.rides = [];
    const v = this.coupe(), [dx, dz] = v.doorPos(1); this.put(r.j, dx, dz, v.yaw); placePassenger(r.j, v, 0); P.spawnAt(dx, dz, v.yaw - Math.PI / 2); pc.floorRef = null; pc.deck = null; r.route = this.path(v.x, v.z); r.block = []; r.suvT = 7; r.hitB = 0; G.police.set(3); this.blocks();
  }
  path(x, z) { const M = G.map, ids = M.findPath(M.nearestNode(x, z), M.nearestNode(BEACH[0] - 30, BEACH[1])) || [], p = ids.map((i) => [M.nodes[i].x, M.nodes[i].z]), L = [0]; for (let i = 1; i < p.length; i++) L.push(L[i - 1] + dist(p[i][0], p[i][1], p[i - 1][0], p[i - 1][1])); return { p, L, len: L[L.length - 1] || 0 }; }
  along(s) { const R = this.run.route; let i = 1; while (i < R.p.length - 1 && R.L[i] < s) i++; const a = R.p[i - 1], b = R.p[i]; if (!a || !b) return null; const l = R.L[i] - R.L[i - 1] || 1, k = clamp((s - R.L[i - 1]) / l, 0, 1); return { x: a[0] + (b[0] - a[0]) * k, z: a[1] + (b[1] - a[1]) * k, dx: (b[0] - a[0]) / l, dz: (b[1] - a[1]) / l, seg: l, end: Math.min(s - R.L[i - 1], R.L[i] - s) }; }
  // how far along it is somebody?
  where(x, z) { const R = this.run.route; let best = 0, bd = 1e9; for (let i = 1; i < R.p.length; i++) { const [ax, az] = R.p[i - 1], [bx, bz] = R.p[i], l = R.L[i] - R.L[i - 1] || 1, dx = (bx - ax) / l, dz = (bz - az) / l, t = clamp((x - ax) * dx + (z - az) * dz, 0, l), d = Math.hypot(ax + dx * t - x, az + dz * t - z); if (d < bd) { bd = d; best = R.L[i - 1] + t; } } return best; }
  // two cars nose to nose and three trestles between them, twice on the way
  blocks() {
    const r = this.run, R = r.route; for (const f of [0.36, 0.7]) {
      let s = R.len * f, a = this.along(s); for (let k = 0; k < 40 && a && a.end < 26; k++) { s += 14; a = this.along(s); } if (!a) continue; const nx = -a.dz, nz = a.dx, e = G.map.nearestRoad(a.x, a.z).edge, w = Math.max(5.4, e.w / 2 - 0.6);
      for (const q of [-1, 1]) { const v = G.vehicles.spawn('police', a.x + nx * q * w, a.z + nz * q * w, Math.atan2(nx, nz) + (q > 0 ? Math.PI : 0) + q * 0.35, 0xffffff); v.keep = v.mission = v.noEnter = true; v.siren = true; r.vehs.push(v); }
      const n = Math.max(1, Math.round((w * 2 - 5) / 2.6)); for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * 2.6, m = trestle(), x = a.x + nx * o + a.dx * (i % 2) * 0.8, z = a.z + nz * o + a.dz * (i % 2) * 0.8; m.position.set(x, 0.02, z); m.rotation.y = Math.atan2(a.dx, a.dz); this.scene.add(m); r.block.push({ m, x, z, y: 0.02, v: null, s }); }
      for (const q of [-1, 1]) { const c = this.agent(a.x + nx * q * (w + 1) + a.dx * 3, a.z + nz * q * (w + 1) + a.dz * 3, Math.atan2(-a.dx, -a.dz), { gun: 'pistol' }); r.sq.add(c); c.brain.st = 'open'; c.brain.t = 999; }
      (r.bs = r.bs || []).push(s);
    }
  }
  trestles(dt) {
    const r = this.run, pv = G.player.char.vehicle, W = G.weapons; for (const b of r.block) { const m = b.m;
      if (!b.v) { if (!pv) continue; const dx = b.x - pv.x, dz = b.z - pv.z, sp = Math.hypot(pv.vx, pv.vz); if (sp < 4 || dx * dx + dz * dz > 11) continue; b.v = [pv.vx * rand(0.7, 1.1) + rand(-3, 3), rand(4, 8), pv.vz * rand(0.7, 1.1) + rand(-3, 3)]; b.w = [rand(-7, 7), rand(-6, 6), rand(-7, 7)]; bus.emit('sound', 'crash1', b.x, b.z); W.shake = Math.max(W.shake, 0.22); G.pad.shake(0.7, 0.5, 0.16); for (let i = 0; i < 6; i++) W.dust(b.x, 0.5, b.z); if (!r.hitB) { r.hitB = 1; this.say(['j', 'HA! Did you see that? Do it again!', 0.6]); } else if (r.hitB === 1 && b.s > r.route.len * 0.5) { r.hitB = 2; this.say(['j', "I take it back. I don't want to do it again.", 0.4]); } continue; }
      if (b.v[1] === 0) continue; b.v[1] -= 18 * dt; b.x += b.v[0] * dt; b.y += b.v[1] * dt; b.z += b.v[2] * dt; m.rotation.x += b.w[0] * dt; m.rotation.y += b.w[1] * dt; m.rotation.z += b.w[2] * dt; if (b.y < 0.05) { b.y = 0.05; if (Math.abs(b.v[1]) < 2.5) { b.v = [0, 0, 0]; m.rotation.x = 1.5; m.rotation.z = 0; } else { b.v[1] *= -0.35; b.v[0] *= 0.5; b.v[2] *= 0.5; } } m.position.set(b.x, b.y, b.z);
    }
  }
  suv(s) {
    const r = this.run, a = this.along(clamp(s, 5, r.route.len - 5)); if (!a) return null; const e = G.map.nearestRoad(a.x, a.z).edge, off = e.w / 4, x = a.x - a.dz * off, z = a.z + a.dx * off, v = G.vehicles.spawn('suv', x, z, Math.atan2(a.dx, a.dz), 0x0b0c10); v.keep = v.mission = true; v.siren = true; v.vx = a.dx * 20; v.vz = a.dz * 20; v.speed = 20; r.vehs.push(v);
    const d = this.agent(x, z, v.yaw, { hp: 70 }), g = new Character(FEDS[(r.n + 1) % FEDS.length], x, z, v.yaw); Object.assign(g, fed(r.n), { hostile: true, mission: true, keep: true, noCash: true, noCrime: true, gun: 'smg', health: 58, vehicle: v, hidden: true }); r.chars.push(g); d.vehicle = v; v.driver = d; d.brain = new ChaseBrain(this, d, v, g); return v;
  }
  dismount(b) { const r = this.run, v = b.v; if (!r) return; v.ctrl.throttle = 0; v.ctrl.handbrake = true; [b.char, b.gunner].forEach((c, i) => { if (!c || c.dead) return; const [x, z] = v.doorPos(i ? -1 : 1); this.put(c, x, z, v.yaw); c.vehicle = null; c.gun = i ? 'smg' : 'pistol'; if (!G.npc.chars.includes(c)) G.npc.add(c); r.sq.add(c); c.brain.st = 'open'; c.brain.t = 999; }); b.gunner = null; if (v.driver === b.char) v.driver = null; }
  // Jeffery in the passenger seat (or on foot beside you, if you took another car)
  ride() {
    const r = this.run, j = r.j, pc = G.player.char, pv = pc.vehicle; if (G.crew.get('jeffery') === j) return dist(j.x, j.z, pc.x, pc.z) < 200; if (r.coupe && !r.coupe.removed && !r.coupe.destroyed) placePassenger(j, r.coupe, 0);
    if (pv) { G.crew.add('jeffery', JEFF.model, { char: j }); j.brain.shootFrom = function () { this.char.pose.aim = false; this.char.weapon = null; }; if (pv === r.coupe) { j.rideIn = pv; j.seat = 0; } else { const [x, z] = r.coupe.doorPos(-1); this.put(j, x, z, 0); j.rideIn = null; } } return dist(j.x, j.z, pc.x, pc.z) < 200;
  }
  driveTick(dt) {
    const r = this.run, P = G.player, pc = P.char, pv = pc.vehicle, j = r.j; r.t += dt; if (!this.ride()) { G.missions.fail('You left Jeffery behind.'); return false; } this.trestles(dt); if (G.police.stars < 2) G.police.set(2);
    if (r.stage === 'car') { G.ui.objective("Get in Jeffery's gold car"); if (r.t > 5 && !r.nag) { r.nag = 1; this.say('The gold one! It\'s always the gold one!'); } if (!pv) return false; r.stage = 'drive'; r.t = 0; r.dq = 0; G.minimap.setRoute(BEACH[0] - 4, BEACH[1] + 16, "Jeffery's helicopter"); const s = this.where(pv.x, pv.z); this.suv(s - 60); this.suv(s - 90); this.say(['j', "Go, go! My helicopter's on Miami Beach!", 0.4], ['you', "Why is your helicopter on the beach?"], ['j', 'I had brunch.', 1.2], ['you', 'You flew to brunch.'], ['j', "It's a very good brunch!"]); return false; }
    const s = this.where(pc.x, pc.z), R = r.route, d = dist(pc.x, pc.z, ...BEACH); G.ui.objective(`Get to the helicopter on Miami Beach: ${d > 950 ? (d / 1000).toFixed(1) + ' km' : Math.round(d / 10) * 10 + ' m'}`);
    r.suvT -= dt; const live = r.vehs.filter((v) => v.type === 'suv' && !v.removed && !v.destroyed && v.driver && !v.driver.dead); for (const v of live) if (dist(v.x, v.z, pc.x, pc.z) > 260) G.vehicles.remove(v); if (r.suvT <= 0 && live.length < 3 && d > 260) { r.suvT = rand(6, 9); if (pv && Math.abs(pv.speed) > 9) this.suv(Math.random() < 0.7 ? s - 75 : s + 150); }
    const bs = r.bs || []; if (bs[0] && s > bs[0] - 150 && !r.b0) { r.b0 = 1; this.say(['j', "They've closed the road! They can just do that?", 0.2], ['you', 'Seat belt.', 0.2], ['j', "It's cream leather! The belt leaves a line!"]); } if (bs[1] && s > bs[1] - 170 && !r.b1) { r.b1 = 1; this.say(['j', 'Another one! They bought TWO!', 0.4], [HOLT, 'Mr. Equalix, please ask your friend to slow down.', 0.3], ['j', "They say slow down."], ['you', 'No.'], ['j', "They said no!"]); }
    if (s > R.len * 0.52 && !r.m1 && !r.q.length) { r.m1 = 1; this.say(['j', "Thirty years I've been in that tower. I know every door. I named the plants.", 1], ['you', 'What did you call them?'], ['j', "I'm not telling you that during a car chase."]); }
    if (d < 46 && dist(j.x, j.z, pc.x, pc.z) > 24) { G.ui.objective('Wait for Jeffery'); return false; } return d < 46;
  }
  heliAt() { const r = this.run; if (r.heli && !r.heli.removed) return r.heli; const h = G.hollow; if (h.heli && !h.heli.removed) { G.vehicles.remove(h.heli); h.heli = null; } const v = r.heli = G.vehicles.spawn('halcyon', BEACH[0], BEACH[1], -Math.PI / 2, GOLD); Object.assign(v, { keep: true, noEnter: true, static: true, noSync: true, y: 0, eqx: true }); r.vehs.push(v); return v; }

  // ---------------------------------------------------------------- every frame
  update(dt) {
    const d = G.save.data; if ((d.eqxStory || 0) === 10 && !d.eqxP2 && !this.called && G.player.state === 'alive') { const free = !G.missions.active && !G.facetime.active && !G.cutscene.active && !(G.scenes && G.scenes.running); if (free && (this.callT += dt) > 30) { this.called = true; this.phone(); } }
    if (this.run) this.chat(dt);
  }
  // which part of the score (director.js)
  music() {
    const r = this.run, s = r.stage, m = r.mood; if (m) return m; if (s === 'pent') return r.wave >= 3 ? 'raid2' : 'raid'; if (s === 'floor') return r.wave >= 3 ? 'floor2' : 'floor'; if (s === 'lift') return r.ph === 4 ? 'stuck' : r.ph >= 2 ? 'lift2' : 'lift'; if (s === 'car') return 'stuck'; if (s === 'drive') return (r.bs || []).length && r.b0 ? 'chase2' : 'chase'; return 'office';
  }
  get steps() {
    if (this._s) return this._s; const q = { type: 'custom', quiet: true, noMarker: true };
    return (this._s = [
      { ...q, onStart: () => this.pentStart(), update: (a, dt) => this.pentTick(dt) },
      { ...q, onStart: (a) => safeScene(this, () => { this.floorStart(); a.stepData.go = true; }), update: (a, dt) => !!a.stepData.go && this.floorTick(dt) },
      { ...q, onStart: (a) => { const go = () => { this.liftStart(); a.stepData.go = true; }; if (this.run.cp === 'lift') go(); else boardScene(this, go); }, update: (a, dt) => !!a.stepData.go && this.liftTick(dt) },
      { ...q, onStart: (a) => { const go = () => { this.driveStart(); a.stepData.go = true; }; if (this.run.cp === 'drive') go(); else { this.run.stage = 'fall'; fallScene(this, go); } }, update: (a, dt) => !!a.stepData.go && this.driveTick(dt) },
      { ...q, onStart: (a) => { this.run.stage = 'fly'; flightScene(this, () => { a.stepData.ok = true; }); }, update: (a) => !!a.stepData.ok },
      { ...q, onStart: (a) => { this.run.stage = 'plan'; planScene(this, () => { a.stepData.ok = true; }); }, update: (a) => !!a.stepData.ok },
    ]);
  }
}

// ---------------------------------------------------------------- chapter 11 (equalix.js has the others)
export const MARGIN_CALL = {
  id: 'eqx11', title: 'Margin Call', meet: 'custom', pay: 100000, noPayout: true,
  where: () => { const [x, z] = T(0, tower().D / 2 + 3); return { x, z, label: 'Equalix Tower' }; },
  meetFn: (ch, done) => G.margin.meet(ch, done), onReady: () => G.margin.phone(), intro: [], outro: '',
  desc: 'Equalix, Part Two. The FBI is in the lobby of Equalix Tower and there is one way out: down the outside.',
  get steps() { const s = G.margin ? G.margin.steps : [], cp = G.save.data.p2cp; return cp === 'lift' ? s.slice(2) : cp === 'drive' ? s.slice(3) : s; },
};
