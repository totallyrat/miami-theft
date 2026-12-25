// The MIA Infiltration. Pixel's plan (miaplan.js) for the vault under Miami International:
//   fly in as a cargo flight, park on stand C4 -> staff door 7 -> the cargo hall (a ramp agent's vest, the supervisor's
//   blue card) -> one floor down through the baggage hall into security (a guard's uniform, the chief's red card) ->
//   three floors down: lobby, the manager's gold card, the lasers, the vault, $5,000,000 -> up with the money lift, back
//   to the plane, and away under the radar.
// Disguises decide where you may be; supervisors know every face; whoever you knock out leaves a clean uniform, whoever
// you kill gets a call on the radio. If the alarm goes, it's a gunfight. Solo, or up to 4 online: everybody flies their
// own plane and runs their own copy, and the crew keeps each other in step (cards, guards down, alarm, vault, money).
import * as THREE from './three.js';
import { G, bus, dist, rand, pick, angDiff, fmtMoney } from './game.js';
import { crewLead } from './crewkeep.js';
import { GeoBuilder, F } from './models.js';
import { MAT } from './render.js';
import { Character } from './characters.js';
import { AIRPORT, AIRFIELDS } from './map.js';
import { initPlane } from './flight.js';
import { glowMat } from './vossbunker.js';
import { dolly, tween, ease } from './moray.js';
import * as FN from './furniture.js';
import * as K from './inkit.js';
import { place, LIFT } from './airfields.js';
import { ROOM, PIXEL, PIXEL_LOOK } from './miaplan.js';
import { LA, LB, LC, SA, SB, SC, GA, GB, GC, CAMS, buildCargo, buildBags, buildVault, cashCage } from './mialevels.js';

const PI = Math.PI, N = AIRPORT.north, STAND = N.cargo.stand, DOOR = [N.cargo.door[0], N.cargo.z1 + 1.5], EACH = 1000000, HACK = 40, COOLDOWN = 20 * 60, OUT_R = 1500, MAXR = 3;
const LV = { A: LA, B: LB, C: LC }, GUARDS = { A: GA, B: GB, C: GC }, NAMES = { A: 'Cargo hall', B: 'Level -1', C: 'Level -3' };
const RED = 0xff2a3a, GREEN = 0x3dff8b, GOLD = 0xffc14a, CORAL = 0xff7b6a;
const DO = { Taking: 'take', Putting: 'put', Letting: 'let', Switching: 'switch', Bagging: 'bag' }; // (prompts: "Hold E: take …", then "Taking … 40%")
const los = (ax, ay, az, bx, by, bz) => { const dx = bx - ax, dy = by - ay, dz = bz - az, l = Math.hypot(dx, dy, dz) || 1; return G.city.raycast(ax, ay, az, dx / l, dy / l, dz / l, l) >= l - 0.6; };
function mk(scene, L, fn) { const lv = { L, id: L.id, name: L.label, b: K.begin(new GeoBuilder()), pts: {}, lights: [], camMax: L.camMax, mood: L.mood, anchor: [N.cargo.door[0], N.cargo.door[1] - 14] }; fn(lv); lv.mesh = K.finish(scene, lv.b); lv.b = null; lv.mesh.visible = false; return lv; }

// ---------------------------------------------------------------- the people who work here
class MBrain {
  constructor(mgr, c, spec, lvl) { Object.assign(this, { mgr, char: c, spec, lvl, pi: 0, wait: 0, look: rand(0, 6), fireCd: rand(0.8, 1.6), seeT: rand(0, 0.3), sees: false, d: 99, strafe: Math.random() < 0.5 ? 1 : -1, strafeT: rand(1.5, 3), warned: 0, bodyT: rand(0, 1) }); }
  onHurt() { this.mgr.alarm('Somebody got hurt'); }
  update(dt) {
    const c = this.char, M = this.mgr, r = M.run; if (c.dead || !r || r.lvl !== this.lvl) return;
    if (c.pose.state === 'ragdoll') { c.knockT -= dt; c.physics(dt, 0, 0, 3); if (c.knockT <= 0) { c.pose.state = 'stand'; c.pose.fall = 0; } return; }
    if (G.cutscene.active) { c.physics(dt, 0, 0); c.pose.aim = false; return; }
    if (r.alarm) { if (this.spec.kind === 'ramp') { c.physics(dt, 0, 0); c.weapon = null; c.pose.activity = 'kneel'; } else this.fight(dt); return; }
    c.weapon = null; c.pose.aim = false; M.perceive(this, dt);
    const pc = G.player.char, sp = this.spec; if (this.sees && this.bad && r.sus > 0.3) { c.physics(dt, 0, 0); c.pose.activity = null; c.yaw += angDiff(Math.atan2(pc.x - c.x, pc.z - c.z), c.yaw) * Math.min(1, dt * 3); return; }
    if (sp.path) {
      const [tx, tz] = sp.path[this.pi], dx = tx - c.x, dz = tz - c.z, d = Math.hypot(dx, dz);
      if (d < 0.6) { this.wait += dt; c.physics(dt, 0, 0); this.look += dt; c.yaw += Math.sin(this.look * 1.3) * dt * 0.8; if (this.wait > (sp.kind === 'boss' ? 6 : 2.6)) { this.wait = 0; this.pi = (this.pi + 1) % sp.path.length; } }
      else { c.physics(dt, dx / d * 1.25, dz / d * 1.25, 6); c.yaw += angDiff(Math.atan2(dx, dz), c.yaw) * Math.min(1, dt * 4); }
    } else {
      const [px, pz, py] = sp.post, dx = px - c.x, dz = pz - c.z, d = Math.hypot(dx, dz); if (d > 0.5) { c.physics(dt, dx / d * 1.3, dz / d * 1.3, 6); c.yaw += angDiff(Math.atan2(dx, dz), c.yaw) * Math.min(1, dt * 4); return; }
      c.physics(dt, 0, 0); this.look += dt * 0.45; c.yaw += angDiff(py + Math.sin(this.look) * (sp.chief ? 0.35 : 0.7), c.yaw) * Math.min(1, dt * 2.5); if (sp.chief) c.pose.activity = 'type';
    }
  }
  fight(dt) {
    const c = this.char, P = G.player, pc = P.char; c.pose.activity = null; if (P.state !== 'alive' || pc.hidden) { c.physics(dt, 0, 0); c.pose.aim = false; return; }
    const dx = pc.x - c.x, dz = pc.z - c.z, d = Math.hypot(dx, dz) || 1; this.seeT -= dt; if (this.seeT <= 0) { this.seeT = 0.35; this.sees = d < 55 && los(c.x, c.y + 1.5, c.z, pc.x, pc.y + 1.2, pc.z); }
    c.yaw += angDiff(Math.atan2(dx, dz), c.yaw) * Math.min(1, dt * 8); c.pose.aim = this.sees; c.weapon = c.gun; this.strafeT -= dt; if (this.strafeT <= 0) { this.strafeT = rand(1.5, 3.5); this.strafe = -this.strafe; }
    const want = !this.sees ? 1 : d > 18 ? 0.7 : d < 6 ? -0.6 : 0, k = this.sees ? 0.45 * this.strafe : 0; c.physics(dt, (dx / d * want - dz / d * k) * 3.3, (dz / d * want + dx / d * k) * 3.3); this.fireCd -= dt;
    if (this.fireCd <= 0 && this.sees && d < 50) { this.fireCd = rand(0.6, 1.25); const ox = c.x, oy = c.y + 1.45, oz = c.z, ex = pc.x + rand(-1.4, 1.4), ey = pc.y + 1.1, ez = pc.z + rand(-1.4, 1.4), l = Math.hypot(ex - ox, ey - oy, ez - oz); G.weapons.fire(c, c.gun, ox + (ex - ox) / l * 0.6, oy, oz + (ez - oz) / l * 0.6, (ex - ox) / l, (ey - oy) / l, (ez - oz) / l, { dmgMul: 0.2 }); }
  }
}

// ----------------------------------------------------------------
export class MiaHeist {
  constructor(scene) {
    this.scene = scene; this.run = null; this.parts = []; this.t = 0; this.where = null;
    bus.on('gunshot', (s) => { const r = this.run; if (r && r.lvl && !r.alarm && s === G.player.char && !['fist', 'knife', 'bat'].includes(G.player.equipped || 'fist')) this.alarm('Gunshots'); });
    bus.on('missionFailed', (def, why) => { const r = this.run; if (!r || def !== r.def) return; if (r.outOfLives) this.send('fail', { team: true }); else this.send(crewLead(r) === this.me() && !/wasted/i.test(why || '') ? 'fail' : 'out', { why }); this.end(false); });
    bus.on('missionComplete', (def) => { const r = this.run; if (r && def === r.def) this.end(true); });
    G.player.reviveHooks.push(() => this.reviveHook());
  }
  levels() { if (!this.lvs) this.lvs = [[LA, buildCargo], [LB, buildBags], [LC, buildVault]].map(([L, f]) => mk(this.scene, L, f)); return this.lvs; }
  lv(id) { return this.levels()['ABC'.indexOf(id)]; }
  coolLeft() { return Math.max(0, COOLDOWN - (Date.now() - (G.save.data.miaT || 0)) / 1000); }

  // ---------------------------------------------------------------- things that move: cards, lasers, cameras, the door
  ensure() {
    if (this.cards) return; this.levels(); const sc = this.scene, add = (m, w, L, x, y, z) => { m.visible = false; m.userData.w = w; m.position.set(L.ox + x, y, L.oz + z); sc.add(m); this.parts.push(m); return m; };
    const card = (c) => { const b = new GeoBuilder(); b.box(0, 0, 0, 0.36, 0.02, 0.23, c); b.box(-0.08, 0.02, 0, 0.12, 0.004, 0.13, 0xffffff); b.box(0.09, 0.02, 0.05, 0.12, 0.004, 0.025, 0xffffff); const g = new THREE.Group(); g.add(new THREE.Mesh(b.build(), MAT.lite)); const m = glowMat(c, { transparent: true, additive: true }); m.uniforms.uAlpha.value = 0.25; g.add(new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 8), m)); return g; };
    this.cards = { blue: add(card(0x3a9bff), 'A', LA, SA.blue[0], 0.88, SA.blue[1] - 0.75), gold: add(card(GOLD), 'C', LC, SC.gold[0], 0.92, SC.gold[1] + 0.5) };
    this.beams = SC.lasers.map((q) => { const g = new THREE.Group(), m = glowMat(RED, { transparent: true, additive: true }); m.uniforms.uAlpha.value = 0.9; for (let k = 0; k < 6; k++) { const e = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.035, 0.035), m); e.position.y = 0.31 + k * 0.44; g.add(e); } const s = new THREE.Mesh(new THREE.PlaneGeometry(10.5, 2.5), glowMat(RED, { transparent: true, additive: true })); s.material.uniforms.uAlpha.value = 0.06; s.material.side = THREE.DoubleSide; s.position.y = 1.4; g.add(s); g.userData.q = q; return add(g, 'C', LC, 0, 0, q.z); });
    this.cams = {}; for (const id of 'ABC') this.cams[id] = CAMS[id].map((q) => { const b = new GeoBuilder(); b.box(0, -0.1, 0.12, 0.2, 0.2, 0.42, 0xe9ebed); b.box(0, -0.06, 0.34, 0.12, 0.12, 0.05, 0x14171c); b.box(0, 0.1, 0, 0.06, 0.3, 0.06, 0x8a929a, F.METAL); const g = new THREE.Group(), cone = new THREE.Mesh(new THREE.ConeGeometry(3.3, 9, 20, 1, true), glowMat(0x8fd8ff, { transparent: true, additive: true })); cone.geometry.translate(0, -4.5, 0); cone.geometry.rotateX(-PI / 2); cone.material.uniforms.uAlpha.value = 0.07; cone.material.side = THREE.DoubleSide; cone.rotation.x = 0.34; cone.position.z = 0.3; g.add(new THREE.Mesh(b.build(), MAT.lite)); g.add(cone); g.userData = { q, cone }; return add(g, id, LV[id], q.x, q.y, q.z); }); for (const id in this.cams) for (const g of this.cams[id]) g.userData.w = id;
    const V = SC.vault, R = V.R, vb = new GeoBuilder(); vb.push(new THREE.Matrix4().makeTranslation(-R, 0, 0).multiply(new THREE.Matrix4().makeRotationY(PI))); K.roundVault(vb, R * 0.96); vb.pop(); FN.rbox(vb, -0.2, -1.2, -0.2, 0.2, 1.2, 0.5, 0.06, 0x7d848d);
    const root = add(new THREE.Group(), 'C', LC, V.x, V.y, V.z); root.rotation.y = PI; this.vdoor = new THREE.Group(); this.vdoor.position.x = R; root.add(this.vdoor); this.vdoor.add(new THREE.Mesh(vb.build(), MAT.lite)); const wb = new GeoBuilder(); K.ringZ(wb, 0, 0, 0.02, 0.1, 1.0, 1.1, 0xc9a75a, F.METAL, 40); wb.cyl(0, 0, -0.06, 0.24, 0.26, 24, 0xc9a75a, F.METAL, 'z'); for (let k = 0; k < 6; k++) { wb.push(new THREE.Matrix4().makeRotationZ(k * PI / 3)); wb.cyl(0, 0.2, 0.06, 0.045, 0.85, 10, 0xc9a75a, F.METAL, 'y'); wb.pop(); } this.wheel = new THREE.Mesh(wb.build(), MAT.lite); this.wheel.position.set(-R, 0, -0.95); this.vdoor.add(this.wheel);
    this.vcol = G.city.collider(LC.ox - R - 0.1, LC.oz + V.z - 0.5, LC.ox + R + 0.1, LC.oz + V.z + 0.5, LC.H, 'vault', -1); this.vlights = []; for (let k = 0; k < 10; k++) { const a = k / 10 * PI * 2 + PI / 2; this.vlights.push(add(new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), glowMat(RED)), 'C', LC, Math.cos(a) * (R + 0.45), V.y + Math.sin(a) * (R + 0.45), V.z + 0.7)); }
    const cg = cashCage(); this.cages = SC.loot.map(([x, z], i) => { const m = add(new THREE.Mesh(cg, MAT.lite), 'C', LC, x, 0, z); m.rotation.y = i * 0.4; m.userData.col = G.city.collider(LC.ox + x - 0.75, LC.oz + z - 0.55, LC.ox + x + 0.75, LC.oz + z + 0.55, 1.5, 'wall', -1); return m; });
    const ab = new THREE.ConeGeometry(0.2, 0.42, 4); ab.rotateX(PI); this.mark = new THREE.Mesh(ab, glowMat(0xff5fa2)); this.mark.visible = false; sc.add(this.mark);
    this.strobes = [['A', 17, 7, -21.6], ['A', -10, 7, 21.6], ['B', 12, 4, -21.6], ['B', -20, 4, -7.6], ['C', 0, 5.4, 37.6], ['C', 9, 5.4, -21.4], ['C', -9, 5.4, -21.4]].map(([w, x, y, z]) => add(new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, 0.34), glowMat(RED)), w, LV[w], x, y, z));
  }
  resetProps() { if (!this.cards) return; for (const k in this.cards) this.cards[k].userData.off = false; for (const m of this.cages) { m.userData.off = false; m.scale.setScalar(1); m.userData.col.on = true; } this.vdoor.rotation.y = 0; this.wheel.rotation.z = 0; this.vcol.on = true; for (const m of this.vlights) m.material.uniforms.uCol.value.set(RED); this.cages.forEach((m, i) => { m.position.set(LC.ox + SC.loot[i][0], 0, LC.oz + SC.loot[i][1]); m.userData.w = 'C'; }); }
  show(w) { this.ensure(); this.where = w; for (const id of 'ABC') this.lv(id).mesh.visible = w === id; for (const m of this.parts) m.visible = m.userData.w === w && !m.userData.off; this.mark.visible = false; }

  // ---------------------------------------------------------------- crews
  me() { return G.net && G.net.connected ? G.net.myId : 'me'; }
  send(k, extra) { const r = this.run; if (!r || !r.mates.length || !G.net || !G.net.connected) return; for (const id of r.mates) G.net.send(Object.assign({ t: 'heist', to: id, ev: 'xmia', k, lead: r.lead, name: G.save.data.name || 'Your crew' }, extra || {})); }
  lobbyInfo() { return { title: 'The MIA Infiltration', sub: "Pixel's planning room", target: 'The vault under Miami International', approach: 'Stealthy: uniforms, keycards, quiet hands. Loud if it goes wrong', take: `${fmtMoney(5 * EACH)} each`, theme: { board: 0x0c2233, line: 0x3fe0ff, title: 'MIA Infiltration' } }; }
  onNet(m) {
    const r = this.run, who = String(m.name || 'Your crew').slice(0, 24); if (!r || m.lead !== r.lead) return;
    switch (m.k) {
      case 'alarm': this.alarm(`${who}: ${String(m.why || 'spotted').slice(0, 60)}`, true); break;
      case 'card': if (['blue', 'red', 'gold'].includes(m.c)) this.takeCard(m.c, who); break;
      case 'cams': r.camsOff = true; G.ui.toast(`${who} switched off the cameras at the vault`, 3000); break;
      case 'down': { const L = 'ABC'.includes(m.l) ? m.l : 'A', i = m.i | 0; r.gone[L].add(i); const g = r.gs[L][i]; if (g && !g.char.dead) this.vanish(g); break; }
      case 'call': r.calls = Math.max(r.calls, Math.min(MAXR + 1, m.n | 0)); break;
      case 'hack': if (!r.hackOn && !r.vault) { r.hackOn = true; r.cards.gold = true; G.ui.toast(`${who} put the gold card in. Pixel is opening the vault`, 3600); } break;
      case 'hackp': if (typeof m.v === 'number' && r.hackOn && !r.vault) r.hack = Math.max(r.hack, Math.min(0.985, m.v)); break;
      case 'vault': if (!r.vault) this.openVault(true); break;
      case 'loot': this.take(m.i | 0, who); break;
      case 'life': if (typeof m.lives === 'number' && m.lives < r.lives) { r.lives = Math.max(0, m.lives | 0); G.ui.toast(`${who} went down · ${r.lives} team ${r.lives === 1 ? 'life' : 'lives'} left`, 3500); } break;
      case 'done': G.ui.toast(`${who} got away from MIA`, 3500); break;
      case 'out': G.ui.toast(`${who} is out of the job`, 4000); r.mates = r.mates.filter((id) => id !== m.from); break;
      case 'fail': if (!(m.from === crewLead(r) || m.team)) break; if (G.missions.active && G.missions.active.def === r.def) G.missions.fail(m.team ? 'The crew is out of lives.' : `${who} called it off.`); else { r.cancel = true; if (G.cutscene.active) G.cutscene.skip(); this.end(false); } break;
    }
  }

  // ---------------------------------------------------------------- start: the briefing, the runway
  start(plan, asMember) {
    if (this.run) return; if (G.missions.active) { G.ui.toast('Finish or abandon your current job first'); return; } G.police.clear();
    const me = this.me(), online = !!(plan && plan.crew === 'online' && G.net && G.net.connected), field = AIRFIELDS.find((a) => a.id === (plan && plan.field)) || (G.miaplan && G.miaplan.field) || AIRFIELDS[0]; this.ensure(); this.resetProps();
    const r = this.run = { field, lvl: null, stage: 'brief', alarm: false, wear: null, sus: 0, seenT: 9, why: '', cards: {}, camsOff: false, gs: { A: [], B: [], C: [] }, base: { A: 0, B: 0, C: 0 }, gone: { A: new Set(), B: new Set(), C: new Set() }, entry: {}, calls: 0, radio: null, carry: null, hackOn: false, hack: 0, vault: false, loot: new Set(), lives: online ? 3 : 2, maxLives: online ? 3 : 2, t: 0, reT: 20, syncT: 0, escaped: false, online, member: !!asMember, lead: asMember ? asMember.leader : me, mates: online ? (plan.mates || []).filter((id) => id !== me) : [], seat: online ? Math.max(0, Math.min(3, (plan.mates || []).indexOf(me))) : 0 };
    for (const id of 'ABC') this.lv(id).netKey = `${LV[id].id}:${r.lead}`; const PL = G.miaplan, P = G.player, pc = P.char;
    if (!PL.inside()) { if (G.ride && G.ride.active) G.ride.drop(); if (pc.vehicle) P.exitVehicle(false); P.activity = null; P.aiming = false; P.leaveInteriors(); PL.levels(); PL.ensure(); } PL.field = field; PL.lv.anchor = place(field).at(0, LIFT.z1 + 2); PL.show(true); P.interior = PL.lv; P.spawnAt(ROOM.ox + 0.6, ROOM.oz + 3.2, PI);
    if (P.equip) P.equip('fist'); r.def = { id: 'miaheist', contact: 'pixel', title: 'The MIA Infiltration', pay: 0, desc: 'The vault under Miami International.', intro: '', outro: '', payout: () => this.payout(), steps: [
      { type: 'custom', text: 'Fly to MIA, land, and park on stand C4 at the cargo terminal', loc: () => ({ x: STAND[0], z: STAND[1], label: 'Stand C4, MIA Cargo' }), onStart: () => 0, update: (a, dt) => this.flyIn(dt) },
      { type: 'custom', text: 'Get to the vault', noMarker: true, update: () => r.stage === 'plane' },
      { type: 'custom', text: 'Get back to the plane and leave MIA', loc: () => ({ x: STAND[0], z: STAND[1], label: 'Your plane' }), update: (a, dt) => this.flyOut(dt) }] };
    G.ui.bigText('MIA INFILTRATION', '#3fe0ff', online ? `Crew of ${r.mates.length + 1}` : 'You, and Pixel in your ear'); this.briefing(() => { if (this.run === r && !r.cancel) this.rollOut(); });
  }
  briefing(done) {
    const CS = G.cutscene, PL = G.miaplan, S = PL.screen, X = (x) => ROOM.ox + x, Z = (z) => ROOM.oz + z, pc = G.player.char; if (CS.active) { done(); return; }
    CS.play('miaBrief', function* () {
      const px = CS.spawnChar(PIXEL, X(-3.4), Z(-6.6), 0.4, PIXEL_LOOK); px.y = 0; px.pose.activity = 'talk'; pc.x = X(0.6); pc.z = Z(2.6); pc.yaw = PI; pc.y = 0; S.go(0);
      CS.say('Pixel', 'Right. Phones off. Except mine, mine is running the lights.'); yield dolly(CS, [X(7), 3.6, Z(9.5), X(-1), 2.6, Z(-6)], [X(4.2), 2.8, Z(6.4), X(-0.6), 3, Z(-9)], 4.2);
      S.go(1); bus.emit('sound', 'ui'); CS.cut(X(-2.6), 2.2, Z(-3.4), X(1), 4.2, Z(-12)); CS.say('Pixel', 'You fly in. To the tower you are Coral Air Cargo with nine hundred kilos of fish. Land, roll to stand C4, look bored.'); yield dolly(CS, [X(-2.6), 2.2, Z(-3.4), X(1), 4.2, Z(-12)], [X(-0.6), 2.6, Z(-4.4), X(0.4), 4.2, Z(-12)], 5.4);
      S.go(2); bus.emit('sound', 'ui'); CS.say('Pixel', 'Cargo hall. Put on a vest and nobody sees you, they see a vest. The blue card is in the supervisor\'s office.'); yield dolly(CS, [X(-3.2), 1.9, Z(1.4), X(0), 1.9, Z(-0.7)], [X(-1.7), 2.55, Z(1.5), X(0.1), 2.35, Z(-0.7)], 4.8);
      S.go(3); bus.emit('sound', 'ui'); CS.say('Pixel', 'Then security. Their uniform, their chief\'s red card. Get an arm round somebody\'s neck and you have three seconds to be nice or not nice.'); CS.cut(X(3), 1.9, Z(-4.8), X(-3.4), 1.5, Z(-6.6)); CS.glide(X(1.4), 1.8, Z(-5), X(-3.4), 1.5, Z(-6.6), 0.4); yield 5.4;
      S.go(4); bus.emit('sound', 'ui'); CS.cut(X(4.5), 3, Z(-3), X(0), 4, Z(-12)); CS.glide(X(2.8), 3.3, Z(-4.6), X(-0.6), 4, Z(-12), 0.35); CS.say('Pixel', 'And at the bottom: lasers, people who lift weights, and five cages with a million dollars in each.'); yield 4.8;
      CS.cut(X(2.4), 1.7, Z(4.8), X(0.4), 1.5, Z(2.4)); CS.glide(X(1.9), 1.68, Z(4.4), X(0.4), 1.52, Z(2.4), 0.4); px.x = X(-0.7); px.z = Z(2.2); px.yaw = 0.8; pc.yaw = -0.9; CS.say('Pixel', 'The plane is on the runway. I would come along, but somebody has to push the buttons. And I throw up.'); yield 4.2; G.ui.black(true); yield 0.5;
    }, () => { CS.say(null); done(); });
  }
  spawnPlane(x, z, yaw) { const r = this.run; if (r.plane && !r.plane.removed && G.player.char.vehicle !== r.plane) G.vehicles.remove(r.plane); const v = r.plane = G.vehicles.spawn('cessna', x, z, yaw, CORAL); v.keep = true; v.mission = true; v.airport = true; initPlane(v); return v; }
  sit(v) { const P = G.player, pc = P.char; if (pc.vehicle && pc.vehicle !== v) P.exitVehicle(false); pc.hidden = false; pc.x = v.x; pc.z = v.z; pc.y = v.y; P.trans = null; P.activity = null; pc.pose.activity = null; pc.pose.sitBlend = 1; pc.pose.mount = 0; P.enterVehicle(v); v.placeDriver(pc); }
  rollOut() {
    const r = this.run, A = r.field, CS = G.cutscene, P = G.player, z = A.z, x = A.x0 + 34 + r.seat * 20, s = A.side; P.interior = null; G.miaplan.show(false); const v = this.spawnPlane(x, z, PI / 2); this.sit(v); v.frozen = true; r.stage = 'fly';
    CS.play('miaRoll', function* () { CS.cut(x + 15, 1.5, z - s * 9, x, 1.6, z); G.ui.black(false); bus.emit('sound', 'reload'); CS.tasks.push((dt) => { v.thr = 0.5; v.rotor = (v.rotor || 0) + dt * 26; return dt > 50 || !CS.active; }); CS.say('Pixel (radio)', `Coral Air 214, this is, uh, ${A.short} tower. It is me. You are cleared to go do crimes.`); yield dolly(CS, [x + 15, 1.5, z - s * 9, x, 1.6, z], [x + 9, 1.1, z - s * 5.5, x + 0.5, 1.7, z], 4.4); yield dolly(CS, [x - 17, 4.6, z + s * 3, x + 20, 1.6, z], [x - 13, 3.9, z, x + 20, 1.8, z], 2.6); },
      () => { CS.say(null); G.ui.black(false); v.frozen = false; v.thr = 0; P.camYaw = PI / 2; if (this.run !== r || r.cancel) return; if (!G.missions.start(r.def, { noCall: true })) this.end(false); });
  }
  // on final for 10, wheels down: after a crash, or because you've seen the sea before
  approach(cut) {
    const r = this.run, P = G.player, CS = G.cutscene, R = N.runway; if (CS.active) return; const v = this.spawnPlane(-2300, R.z, PI / 2), set = (x, y) => { v.x = x; v.y = y; v.z = R.z; v.yaw = PI / 2; v.q.setFromEuler(new THREE.Euler(0.02, PI / 2, 0, 'YXZ')); v.vel.set(42, -2.4, 0); v.vx = 42; v.vz = 0; v.vy = -2.4; v.grounded = false; v.gearDown = true; v.gearT = 1; v.thr = 0.45; }; set(-2300, 46); this.sit(v); v.frozen = true; const q = { x: -2300 };
    CS.play('miaApproach', function* () { G.ui.black(true); CS.cut(-2324, 53, R.z + 15, -2250, 40, R.z - 4); yield 0.4; G.ui.black(false); CS.tasks.push((dt) => { if (dt > 50) return true; q.x += 42 * dt; set(q.x, 46 - (q.x + 2300) * 0.05); v.rotor = (v.rotor || 0) + dt * 40; return !CS.active; }); CS.tasks.push((dt) => { if (dt > 50) return true; CS.cam.tPos.set(v.x - 24, v.y + 7, v.z + 15); CS.cam.tLook.set(v.x + 50, v.y - 6, v.z - 4); CS.cam.lerp = 5; return !CS.active; }); CS.say('Pixel (radio)', cut ? 'There it is. Long grey thing in the middle, big number on the end. Aim for the front of it.' : 'We do not talk about the last one. New plane, same fish.'); yield 3.4; },
      () => { CS.say(null); G.ui.black(false); if (this.run !== r) return; set(q.x, 46 - (q.x + 2300) * 0.05); v.frozen = false; P.camYaw = PI / 2; });
  }
  flyIn(dt) {
    const r = this.run, P = G.player, pc = P.char, v = r.plane; if (r.stage !== 'fly' || G.cutscene.active || P.state !== 'alive') return r.stage === 'in';
    if (!v || v.destroyed || v.removed || (v.broken && pc.vehicle !== v)) { r.lostT = (r.lostT || 0) + dt; if (r.lostT > 3.2) { r.lostT = 0; this.approach(false); } return false; }
    const d = dist(pc.x, pc.z, STAND[0], STAND[1]), far = dist(pc.x, pc.z, -1040, -1900); if (pc.vehicle === v && v.y > 22 && far > 1900) G.places.setPrompt('Skip ahead to the landing', () => this.approach(true));
    if (pc.vehicle === v && v.grounded && far < 1000 && !r.told) { r.told = 1; G.ui.toast('You are down. Roll over to stand C4, the yellow box at MIA Cargo', 4200); } if (v.grounded && far < 1000) G.ui.objective('Park on stand C4 at the cargo terminal');
    if ((pc.vehicle === v && v.grounded && d < 15 && Math.hypot(v.vel.x, v.vel.z) < 3.5) || (pc.vehicle !== v && dist(pc.x, pc.z, DOOR[0], DOOR[1]) < 5)) { this.arrive(); } return r.stage === 'in';
  }
  // (a crew parks side by side)
  spot() { return [STAND[0] + (this.run ? this.run.seat : 0) * 14, STAND[1]]; }
  parkPlane() { const v = this.run.plane; [v.x, v.z] = this.spot(); v.y = 0; v.yaw = PI; v.vel.set(0, 0, 0); v.vx = v.vz = v.vy = 0; v.thr = 0; v.q.setFromEuler(new THREE.Euler(0, PI, 0, 'YXZ')); v.grounded = true; v.gearDown = true; v.gearT = 1; }
  arrive() {
    const r = this.run, CS = G.cutscene, self = this, P = G.player, pc = P.char, [sx, sz] = this.spot(), v = r.plane; r.stage = 'in'; G.police.clear(); G.minimap.clearRoute();
    CS.play('miaArrive', function* () {
      G.ui.black(true); yield 0.35; self.parkPlane(); v.frozen = true; if (pc.vehicle) P.exitVehicle(false); pc.hidden = true; const m = CS.spawnChar('cit12', sx + 4, sz - 13, 0); m.wear = 'ramp'; m.pose.activity = 'wave'; CS.cut(sx + 9, 1.5, sz - 17, sx, 1.7, sz - 2); G.ui.black(false); CS.tasks.push((dt) => { v.rotor = (v.rotor || 0) + dt * Math.max(0, 26 - CS.active.t * 6); return dt > 50 || CS.active.t > 4.3; });
      CS.say('Ramp agent', 'Coral Air? You are early. The fish people are never early.'); yield dolly(CS, [sx + 9, 1.5, sz - 17, sx, 1.7, sz - 2], [sx + 7, 1.7, sz - 14.5, sx - 0.5, 1.8, sz - 1], 3.6);
      pc.hidden = false; pc.y = 0; pc.x = sx + 2; pc.z = sz - 1.5; pc.yaw = 2.6; m.pose.activity = 'talk'; const wk = CS.walkTo(pc, sx + 5, sz - 11, 2.4); CS.cut(sx + 11, 2.2, sz - 8, sx + 3, 1.3, sz - 6); CS.glide(sx + 9.5, 1.9, sz - 15, sx + 5, 1.4, sz - 11.6, 0.8); yield wk; CS.say('Ramp agent', 'Paperwork is inside. Door seven. Push hard, it does not lock any more.'); yield 3;
      CS.cut(DOOR[0] - 5.5, 1.5, DOOR[1] + 8, DOOR[0], 1.7, DOOR[1] - 1.5); pc.x = DOOR[0] - 6; pc.z = DOOR[1] + 9; const go = CS.walkTo(pc, DOOR[0], DOOR[1] - 0.2, 2.6); CS.glide(DOOR[0] - 2.4, 1.6, DOOR[1] + 4.4, DOOR[0], 1.5, DOOR[1] - 1.5, 0.6); CS.say('Pixel (radio)', 'It does not lock any more. I love airports.'); yield go; bus.emit('sound', 'door', DOOR[0], DOOR[1]); G.ui.black(true); yield 0.6;
    }, () => { CS.say(null); pc.hidden = false; pc.pose.activity = null; if (this.run !== r) { G.ui.black(false); return; } if (pc.vehicle) P.exitVehicle(false); this.parkPlane(); v.frozen = true; v.noEnter = true; this.enter('A', SA.spawn, PI, () => this.introA()); });
  }

  // ---------------------------------------------------------------- floors
  enter(id, at, yaw, then) {
    const r = this.run, P = G.player, L = LV[id], first = !r.gs[id].length; r.lvl = id; r.stage = 'in'; r.entry[id] = [at[0], at[1], yaw]; this.show(id); P.interior = this.lv(id); P.spawnAt(L.ox + at[0], L.oz + at[1], yaw); P.char.y = 0; P.char.wear = this.wearId(); P.camYaw = yaw; if (first) this.people(id); r.sus = 0; G.ui.black(false); if (first && then) then(); else G.ui.fade();
  }
  wearId() { const w = this.run && this.run.wear; return w === 'sec' ? 'secp' : w || null; }
  introA() { const CS = G.cutscene, L = LA, X = (x) => L.ox + x, Z = (z) => L.oz + z; CS.play('miaA', function* () { CS.say('Pixel (radio)', 'Cargo. Everybody has a vest, you do not. The lockers are on your left when you come out, the glass office is far right.'); yield dolly(CS, [X(-14), 5.8, Z(19), X(4), 1, Z(-2)], [X(4), 5.2, Z(17), X(20), 0.8, Z(-8)], 5.4); yield dolly(CS, [X(14), 3, Z(-4), X(26), 1.2, Z(-18)], [X(17), 2.4, Z(-6.4), X(27.6), 1, Z(-19)], 2.6); }, () => { CS.say(null); this.tip('Walk normally and wear what they wear. Crouch behind somebody to take them down. The pink arrow shows where to go'); }); }
  introB() { const CS = G.cutscene, L = LB, X = (x) => L.ox + x, Z = (z) => L.oz + z; CS.play('miaB', function* () { CS.say('Pixel (radio)', 'Bags. Your suitcase never had a chance. The vest is good up to that red sign. Behind it they want a guard\'s uniform.'); yield dolly(CS, [X(27), 3.4, Z(3), X(0), 0.8, Z(-3)], [X(8), 2.6, Z(2.6), X(-6), 1.6, Z(0)], 6); CS.cut(X(-17), 3.3, Z(-9.6), X(-25), 1.2, Z(-19.5)); CS.glide(X(-19), 2.8, Z(-11.6), X(-25), 1.2, Z(-19.5), 0.3); CS.say('Pixel (radio)', 'And that is the chief. Red card on the belt, eyes on the screens, back to the door. Beautiful.'); yield 4; }, () => CS.say(null)); }
  introC() { const CS = G.cutscene, L = LC, X = (x) => L.ox + x, Z = (z) => L.oz + z, self = this; CS.play('miaC', function* () { CS.say('Pixel (radio)', 'Level minus three. Very expensive floor. The gold card is in the office on your left. The manager knows you do not work here.'); yield dolly(CS, [X(7), 2.6, Z(36.4), X(-3), 1.8, Z(24)], [X(5.5), 2.3, Z(33.4), X(15), 1.3, Z(33)], 4.8); self.forceBeams = true; CS.say('Pixel (radio)', 'Behind the steel door: lasers. They blink. Then the vault. Nobody is allowed in there, so do not be seen in there.'); yield dolly(CS, [X(0), 3.6, Z(20.6), X(0), 1.6, Z(0)], [X(0), 2.2, Z(4), X(0), 2.8, Z(-22)], 5.6); self.forceBeams = false; }, () => { this.forceBeams = false; CS.say(null); }); }
  ride(to, at, yaw) { const r = this.run; if (!r || r.riding || G.cutscene.active) return; if (r.carry) this.putDown(); r.riding = true; bus.emit('sound', 'elevator'); G.ui.black(true); setTimeout(() => { r.riding = false; if (this.run !== r || G.player.state !== 'alive') { G.ui.black(false); return; } this.enter(to, at, yaw, to === 'B' ? () => this.introB() : to === 'C' ? () => this.introC() : null); }, 900); }
  tip(s) { G.ui.toast(s, 5600); }

  // ---------------------------------------------------------------- who's there
  people(id) {
    const r = this.run; GUARDS[id].forEach((g) => { const a = g.post || g.path[0], n = g.path && g.path[1]; this.guard(id, g, a[0], a[1], g.post ? g.post[2] : Math.atan2(n[0] - a[0], n[1] - a[1])); }); r.base[id] = r.gs[id].length; for (const i of r.gone[id]) if (r.gs[id][i]) this.vanish(r.gs[id][i], true); if (r.alarm) return; }
  guard(id, spec, x, z, yaw) {
    const r = this.run, L = LV[id], k = spec.kind, c = new Character(k === 'ramp' ? pick(['cit10', 'cit11', 'cit12', 'cit06']) : k === 'elite' ? 'swat' : k === 'boss' ? (spec.chief ? 'cit04' : 'cit05') : 'cit04', L.ox + x, L.oz + z, yaw || 0);
    Object.assign(c, { mission: true, keep: true, noCash: true, noCrime: true, gun: k === 'elite' ? pick(['rifle', 'smg']) : k === 'ramp' ? null : pick(['pistol', 'smg']), wear: k === 'ramp' ? 'ramp' : k === 'sec' || spec.chief ? 'sec' : null }); c.health = k === 'elite' ? 130 : k === 'ramp' ? 50 : 90; c.armor = k === 'elite' ? 40 : 0; c.y = 0;
    const sp = Object.assign({}, spec); if (sp.post) sp.post = [L.ox + sp.post[0], L.oz + sp.post[1], sp.post[2]]; if (sp.path) sp.path = sp.path.map(([a, b]) => [L.ox + a, L.oz + b]); c.brain = new MBrain(this, c, sp, id); if (r.alarm && k !== 'ramp') c.hostile = true; G.npc.add(c); r.gs[id].push(c.brain); return c.brain;
  }
  vanish(g, silent) { g.synced = g.gone = true; g.char.health = 0; if (silent) { g.char.dead = true; G.npc.remove(g.char); } else g.char.die(null, 'fist'); }
  // may you be here, dressed like this?
  allowed() { const r = this.run, pc = G.player.char, L = LV[r.lvl], x = pc.x - L.ox, z = pc.z - L.oz, w = r.wear; if (r.lvl === 'A') return !!w; if (r.lvl === 'B') return x > SB.sec ? !!w : w === 'sec'; return w === 'sec' && z > SC.office.z0 && x < SC.office.x0; }
  // what somebody watching you would make of it: [how fast they get suspicious, why]
  judge(boss, d) {
    const r = this.run, P = G.player, pc = P.char; if (r.carry) return [3, 'You are carrying a body']; if (G.choke.busy) return [3, 'They can see what you are doing']; if (pc.weapon && pc.weapon !== 'fist') return [2, 'Put the weapon away'];
    if (!this.allowed()) return [1, r.wear ? 'You are not allowed in here' : 'You do not work here']; if (boss && d < 6) return [0.9, 'They know every face. Keep away from them']; if (pc.sneaking) return [0.4, 'Crouching looks odd in a uniform']; if (Math.hypot(pc.vx, pc.vz) > 5.6) return [0.3, 'Nobody runs here']; return [0, ''];
  }
  perceive(g, dt) {
    const c = g.char, r = this.run, P = G.player, pc = P.char; if (P.state !== 'alive' || pc.hidden) { g.sees = false; return; } g.seeT -= dt;
    if (g.seeT <= 0) { g.seeT = 0.25; const dx = pc.x - c.x, dz = pc.z - c.z, d = Math.hypot(dx, dz); g.d = d; g.sees = d < 19 && (Math.abs(angDiff(Math.atan2(dx, dz), c.yaw)) < 0.9 || (d < 1.8 && !pc.sneaking)) && los(c.x, c.y + 1.55, c.z, pc.x, pc.y + (pc.sneaking ? 0.85 : 1.25), pc.z);
      g.bodyT -= 0.25; if (g.bodyT <= 0) { g.bodyT = 1; for (const o of r.gs[r.lvl]) { if (o === g || !o.char.dead || o.gone || o.carried) continue; const bx = o.char.x - c.x, bz = o.char.z - c.z; if (Math.hypot(bx, bz) < 12 && Math.abs(angDiff(Math.atan2(bx, bz), c.yaw)) < 0.9 && los(c.x, c.y + 1.55, c.z, o.char.x, o.char.y + 0.3, o.char.z)) { G.ui.speech(c, o.ko ? 'Hey! Wake up! Somebody call security!' : 'Oh no. Oh no no no. SECURITY!'); this.alarm('They found a body'); return; } } } }
    if (!g.sees) { g.bad = false; return; } const [k, why] = this.judge(g.spec.kind === 'boss', g.d); g.bad = k > 0; if (k) this.raise(k * Math.max(0.3, 1.3 - g.d / 19) * (g.spec.kind === 'ramp' ? 0.7 : 1) * dt, g, why);
  }
  raise(n, g, why) { const r = this.run; if (!r || r.alarm) return; r.sus = Math.min(1, r.sus + n); r.seenT = 0; r.why = why || r.why; if (g && r.sus > 0.35 && r.t > g.warned) { g.warned = r.t + 9; G.ui.speech(g.char, pick(g.spec.kind === 'ramp' ? ['Uh, hello? Are you lost?', 'Who is that?', 'You are not on my shift.'] : g.spec.kind === 'boss' ? ['I hired everybody here. I did not hire you.', 'Stop. Name. Now.'] : ['Hey. Stand still.', 'Badge. Let me see it.', 'You. What are you doing?'])); } if (r.sus >= 1) this.alarm(why || 'Spotted'); }
  alarm(why, fromNet) {
    const r = this.run; if (!r || r.alarm) return; r.alarm = true; r.sus = 1; r.radio = null; r.reT = 14; if (r.carry) this.putDown(); if (!fromNet) this.send('alarm', { why }); bus.emit('sound', 'wanted'); G.ui.bigText('ALARM', '#ff3b3b', why); for (const id of 'ABC') for (const g of r.gs[id]) if (!g.char.dead && g.spec.kind !== 'ramp') g.char.hostile = true;
    setTimeout(() => { if (this.run === r && r.lvl) this.tip('Pixel: "Okay, everybody knows. The lasers are off, that is the good news. Cards still open doors. Keep moving."'); }, 1500);
  }
  reinforce() { const r = this.run, id = r.lvl, live = r.gs[id].filter((g) => !g.char.dead && g.spec.kind !== 'ramp').length; if (live > 7) return; const at = id === 'A' ? [[30, 8], [29, 9.4]] : id === 'B' ? (G.player.char.x - LB.ox > 6 ? [[-4, 0], [-4, 1]] : [[29.6, 8], [28.8, 6.8]]) : [[-0.8, 35.6], [0.9, 35.6]]; for (const [x, z] of at) this.guard(id, { kind: id === 'C' ? 'elite' : 'sec', post: [x, z, PI], rush: true }, x, z, PI); G.ui.toast('More security is coming', 2200); }

  // ---------------------------------------------------------------- hands on people: choke, uniform, body, radio
  down(g, mode) { const r = this.run, c = g.char; if (c.dead) return; g.ko = mode === 'ko'; c.health = 0; c.die(G.player.char, 'fist'); if (!g.ko && !r.alarm) { r.calls++; this.send('call', { n: r.calls }); if (r.calls > MAXR) setTimeout(() => this.run === r && this.alarm('Too many people stopped answering the radio'), 3000); else r.radio = { t: 16, g, wait: 4 }; } else if (g.ko && !r.saidU) { r.saidU = 1; this.tip('Out cold. Take their uniform, then carry them to a bin before somebody finds them'); } }
  wear(w, from) { const r = this.run; r.wear = w; G.player.char.wear = this.wearId(); bus.emit('sound', 'reload'); G.ui.bigText(w === 'sec' ? 'SECURITY' : 'RAMP AGENT', '#3fe0ff', w === 'sec' ? 'Good for every floor, up to the steel door' : 'Good for cargo and the baggage hall'); if (from) { from.stripped = true; from.char.wear = null; } }
  pickUp(g) { const r = this.run, c = g.char; if (g.spec.chief && !r.cards.red) this.takeCard('red'); r.carry = g; g.carried = true; c.hidden = true; const b = this.sack = new Character(c.model, c.x, c.z, 0); Object.assign(b, { paint: c.paint, paint2: c.paint2, skin: c.skin, wear: c.wear, keep: true, noCash: true, mission: true, invulnerable: true, friendly: true }); b.brain = { update() { } }; G.npc.add(b); G.player.limited = true; bus.emit('sound', 'grab'); }
  putDown(bin) { const r = this.run, g = r.carry, pc = G.player.char; r.carry = null; G.player.limited = false; if (this.sack) { G.npc.remove(this.sack); this.sack = null; } if (!g) return; const o = g.char; G.npc.remove(o); g.carried = false; if (bin) { g.gone = true; bus.emit('sound', 'thud', pc.x, pc.z); G.ui.toast(pick(['Tidy. Quiet.', 'Collection is on Thursday.', 'They will wake up with a headache and a fish.']), 2600); return; } const c = new Character(o.model, pc.x + Math.sin(pc.yaw) * 0.8, pc.z + Math.cos(pc.yaw) * 0.8, pc.yaw); Object.assign(c, { paint: o.paint, paint2: o.paint2, skin: o.skin, wear: o.wear, mission: true, keep: true, noCash: true, noCrime: true, brain: g }); c.y = 0; c.health = 0; g.char = c; G.npc.add(c); c.die(null, 'fist'); }
  hold(dt, key, secs, text, fn, act) { const r = this.run, on = G.input.held.use, pc = G.player.char; if (r.hk !== key) { r.hk = key; r.h = 0; } r.holding = on; if (on) { r.h += dt; if (act) { pc.pose.activity = act; r.act = act; } } else { r.h = 0; if (act && pc.pose.activity === act) pc.pose.activity = null; } G.places.setPrompt(on ? `${text}… ${Math.min(100, Math.round(r.h / secs * 100))}%` : `Hold E: ${text.replace(/^\w+/, (w) => DO[w] || w.toLowerCase())}`, null); if (r.h >= secs) { r.h = 0; r.hk = null; if (act) pc.pose.activity = null; fn(); } }

  // ---------------------------------------------------------------- cards, console, vault, money
  takeCard(c, who) { const r = this.run; if (!r || r.cards[c]) return; r.cards[c] = true; if (this.cards[c]) { this.cards[c].userData.off = true; this.cards[c].visible = false; } bus.emit('sound', 'ping'); const t = { blue: ['BLUE CARD', '#3a9bff', 'It calls the staff lift'], red: ['RED CARD', '#ff4d5e', 'It calls the vault lift'], gold: ['GOLD CARD', '#ffc14a', 'It goes in the vault console'] }[c]; G.ui.bigText(t[0], t[1], who ? `${who} has it. ${t[2]}` : t[2]); if (!who) this.send('card', { c }); }
  startHack() { const r = this.run; if (r.hackOn) return; r.hackOn = true; this.send('hack'); bus.emit('sound', 'ping'); this.tip(r.alarm ? 'Pixel: "I am in. Forty seconds. Stay alive, please, I am bad at goodbyes."' : 'Pixel: "I am in. Forty seconds. The lasers are off, and a patrol is coming to see why. Get out of sight."'); if (!r.alarm) for (const [x, p] of [[-1, [[-3, -9], [-15, -11], [-15, -20], [-3, -19]]], [1, [[3, -9], [15, -11], [15, -20], [3, -19]]]]) this.guard('C', { kind: 'elite', path: p }, x, 20, PI); }
  openVault(fromNet) {
    const r = this.run, CS = G.cutscene, self = this, L = LC, V = SC.vault, X = (x) => L.ox + x, Z = (z) => L.oz + z; if (r.vault) return; r.vault = r.hackOn = true; r.hack = 1; if (!fromNet) this.send('vault'); const done = () => { this.vdoor.rotation.y = -1.8; this.vcol.on = false; for (const m of this.vlights) m.material.uniforms.uCol.value.set(GREEN); }; if (r.lvl !== 'C' || CS.active) { done(); G.ui.toast('The vault is open', 3000); return; } if (r.carry) this.putDown();
    CS.play('miaVault', function* () { CS.cut(X(-3.6), 1.5, Z(-17.4), X(0), V.y, Z(V.z)); CS.glide(X(-2.4), 1.8, Z(-18), X(0), V.y, Z(V.z), 0.4); for (let k = 0; k < 10; k++) setTimeout(() => { self.vlights[k].material.uniforms.uCol.value.set(GREEN); }, k * 90); bus.emit('sound', 'vault'); CS.say('Pixel (radio)', 'Come on. Come on. Say please. There.'); yield tween(CS, 0, PI * 3, 2.6, (a) => { self.wheel.rotation.z = a; }); CS.shake(0.08, 0.4); bus.emit('sound', 'door'); yield 0.4;
      CS.cut(X(-4.6), 2.5, Z(-11.4), X(0.4), V.y - 0.4, Z(V.z)); CS.glide(X(-3.4), 2.2, Z(-14.6), X(0), V.y - 0.7, Z(V.z - 2), 0.35); yield tween(CS, 0, -1.8, 3.2, (a) => { self.vdoor.rotation.y = a; }); CS.say('Pixel (radio)', 'Five million dollars. On wheels! They put it on WHEELS for you!'); yield dolly(CS, [X(-0.8), 1.9, Z(-20.6), X(0), 1.4, Z(-30)], [X(0), 2.2, Z(-24.2), X(0.4), 0.9, Z(-33)], 3.8); }, () => { CS.say(null); done(); if (this.run === r) G.ui.bigText('VAULT OPEN', '#ffc14a', 'Five cages, a million each'); });
  }
  take(i, who) { const r = this.run, m = this.cages && this.cages[i]; if (!r || !m || r.loot.has(i)) return; r.loot.add(i); m.userData.col.on = false; bus.emit('sound', 'cash'); let t = 0; const tick = () => { t += 0.016; m.scale.setScalar(Math.max(0.001, 1 - ease(Math.min(1, t / 0.4)))); if (t < 0.4) requestAnimationFrame(tick); else { m.userData.off = true; m.visible = false; } }; tick(); G.ui.toast(`${who ? `${who} emptied a cage` : 'Bagged a cage'}: ${fmtMoney(r.loot.size * EACH)}`, 2400); if (!who) this.send('loot', { i }); }
  moneyLift() {
    const r = this.run, CS = G.cutscene, pc = G.player.char, X = (x) => LC.ox + x, Z = (z) => LC.oz + z; if (r.riding || CS.active) return; CS.play('miaUp', function* () { CS.cut(X(5.5), 2.2, Z(-26), X(11), 1.4, Z(-29)); yield CS.walkTo(pc, X(10.8), Z(-29), 2.6); pc.yaw = -PI / 2; CS.say('Pixel (radio)', r.alarm ? 'Up! Up up up! The lift does not care about the alarm, it only cares about money!' : 'The money lift. It goes straight up. Do not whistle.'); bus.emit('sound', 'elevator'); CS.glide(X(8), 1.7, Z(-28.4), X(11), 1.5, Z(-29), 0.8); yield 2.6; G.ui.black(true); yield 0.7; }, () => { CS.say(null); if (this.run !== r) { G.ui.black(false); return; } r.up = true; this.enter('A', [SA.cash[0], SA.cash[1] - 2], PI); });
  }
  apron() {
    const r = this.run, CS = G.cutscene, P = G.player, pc = P.char, v = r.plane; if (CS.active || r.stage === 'plane') return; r.stage = 'plane'; r.lvl = null; this.show(null); P.interior = null; if (!v || v.removed || v.destroyed) { this.spawnPlane(...this.spot(), PI); } this.parkPlane(); r.plane.frozen = false; r.plane.noEnter = false; P.spawnAt(DOOR[0], DOOR[1] + 0.8, 0); pc.wear = this.wearId(); if (r.alarm) { G.police.set(Math.max(G.police.stars, 3)); }
    CS.play('miaApron', function* () { CS.cut(DOOR[0] + 6, 2, DOOR[1] + 7, DOOR[0], 1.4, DOOR[1]); G.ui.black(false); bus.emit('sound', 'door', DOOR[0], DOOR[1]); const w = CS.walkTo(pc, DOOR[0] - 3, DOOR[1] + 5, r.alarm ? 5 : 2.2); CS.say(r.alarm ? 'Pixel (radio)' : 'Ramp agent', r.alarm ? 'They called the police. The real ones. Get in the plane!' : 'Those are heavy bags for fish papers. Need a hand? No? Okay.'); CS.glide(DOOR[0] + 2, 3.6, DOOR[1] + 9, STAND[0], 1, STAND[1], 0.7); yield w; yield r.alarm ? 1.2 : 2.4; }, () => { CS.say(null); P.camYaw = Math.atan2(this.spot()[0] - pc.x, STAND[1] - pc.z); });
  }
  flyOut(dt) {
    const r = this.run, P = G.player, pc = P.char, v = r.plane; if (r.escaped) return true; if (r.fin || G.cutscene.active || P.state !== 'alive') return false; const d = dist(pc.x, pc.z, -1040, -1600), inP = pc.vehicle && pc.vehicle.kind === 'plane';
    if (v && (v.destroyed || v.removed) && !inP && d < 900) { r.lostT = (r.lostT || 0) + dt; if (r.lostT > 6) { r.lostT = 0; this.spawnPlane(...this.spot(), PI); this.tip('Pixel: "That was my favourite plane. There is another one on C4."'); } }
    G.ui.objective(inP ? (pc.vehicle.grounded ? 'Take off' : `Get away from MIA · ${Math.max(0, Math.round((OUT_R - d) / 10) * 10)} m`) : 'Get to your plane on stand C4'); if (inP && !r.routed) { r.routed = 1; G.minimap.clearRoute(); } if (d > OUT_R) this.finale(); return false;
  }
  finale() {
    const r = this.run, CS = G.cutscene, self = this, P = G.player, pc = P.char, PL = G.miaplan, X = (x) => ROOM.ox + x, Z = (z) => ROOM.oz + z, n = Math.max(1, r.loot.size), v = pc.vehicle; r.fin = true;
    CS.play('miaEnd', function* () {
      if (v && v.kind === 'plane') { const h = Math.atan2(v.vx || Math.sin(v.yaw), v.vz || Math.cos(v.yaw)); CS.tasks.push((dt) => { if (dt > 50) return true; CS.cam.tPos.set(v.x + Math.sin(h) * 30 + Math.cos(h) * 12, v.y + 4, v.z + Math.cos(h) * 30 - Math.sin(h) * 12); CS.cam.tLook.set(v.x, v.y, v.z); CS.cam.lerp = 4; return !CS.active || CS.active.t > 4; }); CS.cut(v.x + Math.sin(h) * 34, v.y + 4, v.z + Math.cos(h) * 34, v.x, v.y, v.z); CS.say('Pixel (radio)', r.alarm ? 'You are off their radar. I may have bitten through my keyboard.' : 'Nobody is following you. Nobody even knows. I am crying a little.'); yield 3.8; } G.ui.black(true); yield 0.7;
      if (pc.vehicle) P.exitVehicle(false); PL.field = r.field; PL.lv.anchor = place(r.field).at(0, LIFT.z1 + 2); PL.show(true); P.interior = PL.lv; pc.hidden = false; pc.wear = null; pc.x = X(1.2); pc.z = Z(8.6); pc.y = 0; pc.yaw = PI; pc.vx = pc.vz = 0; PL.screen.go(0); const px = CS.spawnChar(PIXEL, X(-1.6), Z(3.2), 0.4, PIXEL_LOOK); px.y = 0; px.pose.activity = 'celebrate'; self.cages.forEach((m, i) => { m.scale.setScalar(1); m.visible = i < n; m.position.set(X(-5 + i * 2.5), 0, Z(5.4)); m.rotation.y = i * 0.3; });
      CS.cut(X(6.5), 2.4, Z(9.6), X(-1), 1, Z(4.6)); G.ui.black(false); const w = CS.walkTo(pc, X(0.6), Z(7), 1.6); CS.say('Pixel', `${fmtMoney(n * EACH)}. In my room! Next to my beanbag!`); yield dolly(CS, [X(6.5), 2.4, Z(9.6), X(-1), 1, Z(4.6)], [X(4.4), 1.9, Z(8.8), X(-0.8), 1.2, Z(4.6)], 4.2); yield w; pc.pose.activity = 'celebrate';
      CS.cut(X(-4.4), 1.5, Z(7.4), X(0.2), 1.3, Z(5)); CS.glide(X(-3.4), 1.7, Z(7.8), X(0.4), 1.3, Z(5), 0.4); CS.say('Pixel', r.alarm ? 'Loud, but beautiful. They will change every lock in the building. Good. I like new locks.' : 'And tomorrow somebody opens that vault and finds a room. Just a very nice room.'); yield 4.6; CS.cut(X(0), 6.6, Z(9), X(0), 0.6, Z(1)); CS.glide(X(0), 7, Z(4), X(0), 0.6, Z(1), 0.3); CS.say(null); yield 2.4; G.ui.black(true); yield 0.5;
    }, () => { CS.say(null); if (pc.vehicle) P.exitVehicle(false); PL.field = r.field; PL.lv.anchor = place(r.field).at(0, LIFT.z1 + 2); PL.show(true); P.interior = PL.lv; pc.hidden = false; pc.wear = null; pc.pose.activity = null; P.spawnAt(ROOM.ox, ROOM.oz + 7.4, PI); pc.y = 0; for (const m of self.cages) m.visible = false; G.police.clear(); G.ui.black(false); if (this.run === r) { r.escaped = true; r.def.pay = r.loot.size * EACH; this.send('done'); } });
  }
  payout() { const r = this.run, d = G.save.data, n = r ? r.loot.size * EACH : 0; d.miaRuns = (d.miaRuns || 0) + 1; d.miaT = Date.now(); G.save.dirty(); if (n) { if (G.qb) G.qb.receive(n, 'Pixel', 'The MIA Infiltration'); else G.save.addMoney(n); } setTimeout(() => G.phone.message('pixel', `Your cut is in: ${fmtMoney(n)}. MIA is changing every lock. Give it twenty minutes and they will all be new, and all be bad.`), 3000); }
  reviveHook() {
    const r = this.run; if (!r || r.stage === 'brief') return null; if (r.stage === 'fly') return { go: () => { this.approach(false); } }; if (r.lives <= 0) { r.outOfLives = true; return null; } r.lives--; if (r.carry) this.putDown(); if (r.online) this.send('life', { lives: r.lives }); G.ui.toast(r.lives ? `${r.lives} more ${r.online ? 'team ' : ''}${r.lives === 1 ? 'chance' : 'chances'} after this` : 'That was the last chance', 3500);
    return { go: () => { const P = G.player; if (P.vehicle) P.exitVehicle(false); if (r.lvl) { const e = r.entry[r.lvl]; this.show(r.lvl); P.interior = this.lv(r.lvl); P.spawnAt(LV[r.lvl].ox + e[0], LV[r.lvl].oz + e[1], e[2]); P.char.y = 0; } else P.spawnAt(DOOR[0], DOOR[1] + 0.8, 0); P.char.wear = this.wearId(); G.ui.fade(); G.ui.bigText('BACK UP', '#ffc14a', r.online ? `${r.lives} team lives left` : 'Pixel has friends in airport first aid'); } };
  }

  // ---------------------------------------------------------------- per frame
  // where to next: what it says at the top, and where the arrow hangs
  // you may leave with the money lift's load, or once your crew has emptied the vault without you
  canGo() { const r = this.run; return r.up || r.loot.size >= 5; }
  goal() {
    const r = this.run, c = r.cards, g = r.gs[r.lvl]; if (this.canGo() && r.lvl === 'A') return ['Walk out through the apron door', SA.apron]; if (this.canGo() && r.lvl === 'B') return ['The vault is empty. Take the staff lift up and walk out', SB.lift]; if (r.lvl === 'A') { if (c.blue) return ['Take the staff lift', SA.lift]; if (!r.wear && !r.alarm) return ['Get a vest: the lockers in the west, or somebody who is asleep', SA.lockers]; return ['Take the blue card from the supervisor\'s office', SA.blue]; }
    if (r.lvl === 'B') { if (c.red) return [r.wear === 'sec' || r.alarm ? 'Take the vault lift' : 'Get a guard\'s uniform for the vault lift', r.wear === 'sec' || r.alarm ? SB.vlift : SB.lockers]; if (r.wear !== 'sec' && !r.alarm) return ['Get a guard\'s uniform: their locker room, or a guard who is asleep', SB.lockers]; const ch = g.find((q) => q.spec.chief); return [ch && ch.char.dead ? 'Take the red card off the security chief' : 'Get the red card off the security chief, in the control room', ch && !ch.gone ? [ch.char.x - LB.ox, ch.char.z - LB.oz] : SB.chief]; }
    if (!c.gold) return ['Take the gold card from the vault manager\'s office', SC.gold]; if (!r.hackOn) return ['Get past the lasers, put the gold card in the vault console', SC.console]; if (!r.vault) return [`${r.alarm ? 'Hold out' : 'Stay out of sight'} while Pixel opens the vault · ${Math.floor(r.hack * 100)}%`, null]; const i = [0, 1, 2, 3, 4].find((k) => !r.loot.has(k)); return i === undefined ? ['Take the money lift', SC.cash] : [`Empty the cages (${r.loot.size}/5)${r.loot.size ? ' · or leave with the money lift' : ''}`, SC.loot[i]];
  }
  update(dt) {
    this.t += dt; const r = this.run, P = G.player, pc = P.char, CS = G.cutscene;
    if (this.where && this.cards) { for (const k in this.cards) { this.cards[k].rotation.y += dt; } for (const g of this.cams[this.where] || []) { const { q, cone } = g.userData; g.rotation.y = q.yaw + Math.sin(this.t * 0.55 + q.x) * 0.6; const off = r && this.where === 'C' && r.camsOff; cone.visible = !off; } const al = r && r.alarm; for (const m of this.strobes) { m.material.uniforms.uAmt.value = al ? (Math.sin(this.t * 10) > 0 ? 1.4 : 0.1) : 0.12; m.rotation.y += dt * 5; } if (this.where === 'C') for (const g of this.beams) g.visible = this.forceBeams || !!r && this.beamOn(g.userData.q); }
    if (!r) return; r.t += dt; const on = G.missions.active && G.missions.active.def === r.def; for (const id of 'ABC') for (let i = 0; i < r.base[id]; i++) { const g = r.gs[id][i]; if (g.char.dead && !g.synced) { g.synced = true; r.gone[id].add(i); this.send('down', { l: id, i }); } }
    if (this.sack && r.carry) { const s = this.sack, a = pc.yaw; s.yaw = a + PI / 2; s.x = pc.x - Math.sin(s.yaw) * 0.85; s.z = pc.z - Math.cos(s.yaw) * 0.85; s.y = pc.y + 1.42; s.vx = s.vz = 0; s.pose.rootPitch = 1.5; s.pose.state = 'stand'; P.limited = true; pc.sneaking = false; }
    if (on && r.lvl) {
      r.seenT += dt; if (!r.alarm && r.seenT > 0.6) r.sus = Math.max(0, r.sus - dt * 0.2); if (r.alarm && !CS.active) { r.reT -= dt; if (r.reT <= 0) { r.reT = 32; this.reinforce(); } } if (!CS.active && P.state === 'alive') { this.look(dt); this.radio(dt); if (r.hackOn && !r.vault) { r.hack = Math.min(1, r.hack + dt / HACK); r.syncT -= dt; if (r.syncT <= 0) { r.syncT = 2; this.send('hackp', { v: Math.round(r.hack * 1000) / 1000 }); } const n = Math.floor(r.hack * 10); this.vlights.forEach((m, i) => m.material.uniforms.uCol.value.set(i < n ? GREEN : RED)); if (r.hack >= 1) this.openVault(); } }
      if (P.state === 'alive' && !CS.active && !r.riding && P.interior === this.lv(r.lvl)) this.prompts(dt); if (!r.holding && r.act && pc.pose.activity === r.act) { pc.pose.activity = null; r.act = null; } r.holding = false;
      const [txt, at] = this.goal(), L = LV[r.lvl]; if (!CS.active) G.ui.objective(txt); this.mark.visible = !!at && !CS.active; if (at) { this.mark.position.set(L.ox + at[0], 2.35 + Math.sin(this.t * 3) * 0.12, L.oz + at[1]); this.mark.rotation.y += dt * 2; }
    } else if (this.mark) this.mark.visible = false; this.hudUpdate(on);
  }
  beamOn(q) { const r = this.run; return !(r && (r.alarm || r.hackOn)) && (this.t + q.p) % (q.on + q.off) < q.on; }
  // cameras and lasers
  look(dt) {
    const r = this.run, pc = G.player.char, L = LV[r.lvl]; if (r.alarm) return; if (!(r.lvl === 'C' && r.camsOff)) for (const g of this.cams[r.lvl]) { const x = g.position.x, y = g.position.y, z = g.position.z, dx = pc.x - x, dz = pc.z - z, d = Math.hypot(dx, dz), a = g.userData, see = d < 11 && Math.abs(angDiff(Math.atan2(dx, dz), g.rotation.y)) < 0.4; let bad = false; if (see) { const [k] = this.judge(false, d); if (k && los(x + dx / d * 0.5, y - 0.2, z + dz / d * 0.5, pc.x, pc.y + 1.2, pc.z)) { bad = true; this.raise(Math.min(1, k) * 0.75 * dt, null, 'A camera can see you'); } } a.cone.material.uniforms.uCol.value.set(bad ? RED : 0x8fd8ff); }
    if (r.lvl === 'C') { const x = pc.x - L.ox, z = pc.z - L.oz; for (const g of this.beams) { const q = g.userData.q; if (Math.abs(z - q.z) < 0.32 && Math.abs(x) < 5.4 && this.beamOn(q)) { G.player.hurt(12, null); this.alarm('You walked into a laser'); return; } } }
  }
  radio(dt) { const r = this.run, q = r.radio; if (!q || r.alarm) return; if (q.wait > 0) { q.wait -= dt; if (q.wait <= 0) { bus.emit('sound', 'ring'); this.tip('Control is calling their radio. Stay with the body and let Pixel answer'); } return; } q.t -= dt; if (q.t <= 0) { r.radio = null; this.alarm('Nobody answered the radio'); } }
  prompts(dt) {
    const r = this.run, P = G.player, pc = P.char, L = LV[r.lvl], X = pc.x - L.ox, Z = pc.z - L.oz, near = (p, q = 1.7) => Math.hypot(X - p[0], Z - p[1]) < q, say = (t, f) => G.places.setPrompt(t, f || null), S = r.lvl === 'A' ? SA : r.lvl === 'B' ? SB : SC, calm = !r.alarm; if (G.choke.busy) return;
    if (r.carry) { const b = S.bins.find((q) => near(q, 2.1)); say(b ? 'Put them in the bin' : 'Put them down', () => this.putDown(!!b)); return; } const q = r.radio; if (q && q.wait <= 0 && Math.hypot(pc.x - q.g.char.x, pc.z - q.g.char.z) < (q.g.gone ? 99 : 6)) { this.hold(dt, 'radio', 2, 'Letting Pixel answer the radio', () => { r.radio = null; G.ui.speech(pc, pick(['"All good here. Just, uh, coughing."', '"Post is quiet. Who won the game?"', '"Say again? Bad line. Everything fine."'])); this.tip(MAXR - r.calls > 0 ? `Pixel can fake ${MAXR - r.calls} more` : 'Pixel cannot fake another one'); }, 'phone'); return; }
    if (calm) for (const g of r.gs[r.lvl]) if (!g.char.dead && !g.spec.rush && G.choke.offer(g.char, (m) => this.down(g, m), g)) return;
    for (const g of r.gs[r.lvl]) { const c = g.char; if (!c.dead || g.gone || g.carried || Math.hypot(pc.x - c.x, pc.z - c.z) > 1.7) continue; if (g.spec.chief && !r.cards.red) { this.hold(dt, 'red', 0.8, 'Taking the red card', () => this.takeCard('red'), 'count'); return; } if (!calm) continue; const w = g.spec.kind === 'ramp' ? 'ramp' : g.spec.kind === 'sec' || g.spec.chief ? 'sec' : null; if (w && g.ko && !g.stripped && (!r.wear || (w === 'sec' && r.wear !== 'sec'))) { this.hold(dt, 'strip', 1.4, 'Putting on their uniform', () => this.wear(w, g), 'kneel'); return; } if (w && !g.ko && !r.wear && !r.saidK) { r.saidK = 1; this.tip('That uniform has holes in it now. Knock somebody out for a clean one'); } say('Pick them up', () => this.pickUp(g)); return; }
    if (r.lvl === 'A') { if (!r.wear && near(SA.lockers, 2)) return this.hold(dt, 'vest', 1.2, 'Putting on a vest', () => this.wear('ramp'), 'count'); if (!r.cards.blue && near(SA.blue, 1.9)) return this.hold(dt, 'blue', 0.8, 'Taking the blue card', () => this.takeCard('blue'), 'count'); if (near([SA.lift[0] - 1.2, SA.lift[1]], 1.8)) return say(r.cards.blue ? 'Ride down to level -1' : 'The staff lift wants a blue card', r.cards.blue ? () => this.ride('B', [SB.lift[0] - 2, SB.lift[1]], -PI / 2) : null); if (near([SA.apron[0], SA.apron[1] - 1], 1.7)) return say(this.canGo() ? 'Out to the apron' : 'The apron. You just got here', this.canGo() ? () => this.apron() : null); }
    else if (r.lvl === 'B') { if (r.wear !== 'sec' && near(SB.lockers, 2)) return this.hold(dt, 'uni', 1.4, 'Putting on a guard\'s uniform', () => this.wear('sec'), 'count'); if (!r.camsOff && near([-22.9, -19.5], 1.3)) return this.hold(dt, 'cams', 1.6, 'Switching off the vault cameras', () => { r.camsOff = true; this.send('cams'); bus.emit('sound', 'ui'); this.tip('The cameras at the vault are off'); }, 'type'); if (near([SB.lift[0] - 1.2, SB.lift[1]], 1.8)) return say('Ride up to cargo', () => this.ride('A', [SA.lift[0] - 2, SA.lift[1]], -PI / 2)); if (near([SB.vlift[0] + 1.2, 0], 1.8)) { const ok = r.cards.red && (r.wear === 'sec' || r.alarm); return say(ok ? 'Ride down to the vault' : r.cards.red ? 'You need a guard\'s uniform down there' : 'The vault lift wants a red card', ok ? () => this.ride('C', [0, 35.6], PI) : null); } }
    else { if (!r.cards.gold && near([SC.gold[0], SC.gold[1] - 0.6], 1.7)) return this.hold(dt, 'gold', 0.8, 'Taking the gold card', () => this.takeCard('gold'), 'count'); if (!r.hackOn && near([SC.console[0], SC.console[1] + 0.9], 1.6)) return r.cards.gold ? this.hold(dt, 'hack', 1.2, 'Putting in the gold card', () => this.startHack(), 'type') : say('The console wants a gold card'); if (r.vault) { for (let i = 0; i < 5; i++) if (!r.loot.has(i) && near(SC.loot[i], 1.7)) return this.hold(dt, 'cage' + i, 2.2, 'Bagging the cash', () => this.take(i), 'count'); if (near([SC.cash[0] - 1.2, SC.cash[1]], 1.8)) return say(r.loot.size ? `Ride up with ${fmtMoney(r.loot.size * EACH)}` : 'Take some money first', r.loot.size ? () => this.moneyLift() : null); } if (near([0, 36.8], 1.7)) return say('Ride up to level -1', () => this.ride('B', [SB.vlift[0] + 2, 0], PI / 2)); }
  }
  hudUpdate(on) {
    const r = this.run, h = G.bunker && G.bunker.hud; if (!h || !on || G.cutscene.active) return; h.style.display = ''; const w = r.wear === 'sec' ? 'Security uniform' : r.wear === 'ramp' ? 'Ramp agent vest' : 'Your own clothes', q = r.radio && r.radio.wait <= 0 ? r.radio : null, dot = (c, x) => `<i class="mia-c" style="background:${r.cards[c] ? x : 'rgba(255,255,255,.14)'}"></i>`; let html = `<div class="hh-t">MIA Infiltration${r.lvl ? ` · ${NAMES[r.lvl]}` : ''}${r.online ? ` · crew of ${r.mates.length + 1}` : ''}</div>`;
    if (r.lvl) { html += `<div class="hh-b">${r.alarm ? 'Alarm: fight your way through' : w}${r.alarm || this.allowed() ? '' : ' · <b class="mia-no">not allowed here</b>'}</div><div class="mia-cs">${dot('blue', '#3a9bff')}${dot('red', '#ff4d5e')}${dot('gold', '#ffc14a')}</div>`; if (q) html += `<div class="hh-v hot">Radio: ${Math.ceil(q.t)}</div>`; if (!r.alarm && r.sus > 0.01) html += `<div class="hh-s"><span>Seen</span><i><b style="width:${Math.round(r.sus * 100)}%"></b></i>${r.why ? `<small>${r.why}</small>` : ''}</div>`; } if (r.loot.size) html += `<div class="hh-v">${fmtMoney(r.loot.size * EACH)}</div>`; html += `<div class="hh-l">${'●'.repeat(Math.max(0, r.lives))}${'○'.repeat(Math.max(0, r.maxLives - r.lives))} <small>${r.online ? 'team lives' : 'second chances'}</small></div>`; if (this._h !== html) { this._h = html; h.innerHTML = html; }
  }
  end(ok) {
    const r = this.run, P = G.player, pc = P.char, inn = r && r.lvl; if (!r) return; if (r.carry) this.putDown(true); this.run = null; r.cancel = true; this._h = null; P.limited = false; pc.wear = null; for (const id of 'ABC') for (const g of r.gs[id]) if (!g.char.removed) G.npc.remove(g.char); if (G.bunker) G.bunker.hud.style.display = 'none';
    if (inn && P.interior === this.lv(inn)) { P.interior = null; if (P.state === 'alive') { P.spawnAt(DOOR[0], DOOR[1] + 2, 0); G.ui.fade(); } } const v = r.plane; if (v && !v.removed) { v.noEnter = false; v.frozen = false; if (ok && pc.vehicle !== v) G.vehicles.remove(v); else v.keep = false; }
    const tidy = () => { if (!this.run) { this.show(null); this.resetProps(); const PL = G.miaplan; if (PL && PL.inside()) PL.show(true); } }; if (G.cutscene.active) setTimeout(tidy, 500); else tidy(); G.ui.black(false);
  }
}
