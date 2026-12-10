// The Island Raid (the planning screen in your office): Andresk's vault on Cayo Negro, his private island.
// Andresk sells guns to people who start wars and keeps his money in a vault under his house.
//   Approach: stealthy (guards with vision cones, a suspicion meter, searchlights on two towers, takedowns from
//             behind; gunshots, bodies and being seen set off the alarm) or loud (it's a fight from the start).
//   Ways in:  the Moray from Cutler Point Port (needs the port: the sub drops you in the sea grotto nobody guards),
//             Andresk's supply boat from the Port of Miami (crew overalls: the guards barely look at you outside),
//             or fly in yourself (Marisol sends a helicopter: land on the south beach, stay away from the house).
//   Inside:   the study laptop has the vault code (or crack the keypad, slowly); loud: a thermal charge on the door.
//             Four piles in the vault. Each one is a quarter of the take.
//   Ways out: the Moray (if anyone in the crew owns the port), the speedboat at the dock, Andresk's helicopter,
//             or anything else that gets you 700 m away. In stealth, Andresk checks the vault 90 s after you leave it.
//   Pays (each player, their own count): $2,000,000 the first time, then $600k–$1.5M, times the share of the vault.
// Crews of up to 4 through the heist lobby. Everyone runs their own copy of the island; the crew shares the alarm,
// the code, the vault door, the loot and guard takedowns ('isle' messages). Getting in and out is per person.
import * as THREE from './three.js';
import { G, bus, dist, clamp, rand, pick, angDiff, fmtMoney, escapeHtml } from './game.js';
import { Character } from './characters.js';
import { ISLAND, PORT } from './map.js';
import { MLEVEL, ML, MSPOTS, MGUARDS, buildMansion, supplyBoatMesh, speedBoatMesh, lootMesh } from './island.js';
import { glowMat } from './vossbunker.js';

const FIRST_PAY = 2000000, MIN_PAY = 600000, MAX_PAY = 1500000, ESCAPE_R = 700, DISCOVER_T = 90, CHARGE_T = 25, CRACK_T = 14;
const ANDRESK = 'cit11', GUARD_OUT = 'swat', GUARD_IN = 'gangster', CAPTAIN = 'cit06', DECKHAND = 'cit05';
const OVERALLS = { shirt: [0.95, 0.48, 0.12], pants: [0.95, 0.48, 0.12] };
const I = ISLAND, HS = ISLAND.house;
const los = (ax, ay, az, bx, by, bz) => { const dx = bx - ax, dy = by - ay, dz = bz - az, l = Math.hypot(dx, dy, dz) || 1; return G.city.raycast(ax, ay, az, dx / l, dy / l, dz / l, l) >= l - 0.6; };
const fmtT = (t) => `${Math.floor(Math.max(0, t) / 60)}:${String(Math.floor(Math.max(0, t) % 60)).padStart(2, '0')}`;
// outside guards: [x, z, yaw] posts or patrol paths; tower guards stand on the platforms. The order is the same on
// every client (takedowns are synced by index).
const OUT_GUARDS = [
  { post: [722, 1514, Math.PI] },                                   // end of the dock, looking out to sea
  { path: [[716, 1532], [740, 1562], [716, 1592]] },                 // the dock path
  { path: [[716, 1648], [788, 1648]] },                             // the terrace
  { post: [760, 1671, Math.PI] },                                   // by the front door
  { path: [[799, 1679], [799, 1713]] },                             // the east side (kitchen door)
  { post: [837, 1652, -Math.PI / 2] },                              // the helipad
  { path: [[832, 1600], [856, 1640], [832, 1704]] },                // round the pad
  { post: [679, 1684, Math.PI] },                                   // the barracks door
  { path: [[664, 1630], [700, 1630], [700, 1664]] },                // the west path (towards the grotto)
  { path: [[690, 1760], [760, 1758], [800, 1738]] },                // the south beach
  { post: [I.towers[0][0], I.towers[0][1], 0.6], tower: 6.3 },      // tower NW
  { post: [I.towers[1][0], I.towers[1][1], -2.55], tower: 6.3 },    // tower SE
  { path: [[742, 1600], [800, 1600], [800, 1630], [742, 1630]] },    // mid-island
];

// ---------------------------------------------------------------- Andresk's men
class IsleBrain {
  constructor(mgr, c, spec, i) {
    this.mgr = mgr; this.char = c; this.spec = spec; this.i = i; this.pi = 0; this.wait = 0; this.look = rand(0, 6);
    this.fireCd = rand(0.8, 1.6); this.seeT = rand(0, 0.3); this.sees = false; this.d = 99; this.range = 30; this.strafe = Math.random() < 0.5 ? 1 : -1; this.strafeT = rand(1.5, 3); this.warned = false; this.bodyT = rand(0, 1);
  }
  onHurt() { this.mgr.alarm('A guard got hurt'); }
  move(dt, vx, vz) { const c = this.char; if (this.spec.tower) { c.vx = c.vz = 0; c.physics(dt, 0, 0); return; } c.physics(dt, vx, vz, 6); }
  update(dt) {
    const c = this.char, M = this.mgr, r = M.run;
    if (c.dead || !r) return;
    if (c.pose.state === 'ragdoll') { c.knockT -= dt; c.physics(dt, 0, 0, 3); if (c.knockT <= 0) { c.pose.state = 'stand'; c.pose.fall = 0; } return; }
    if (G.cutscene.active) { this.move(dt, 0, 0); c.pose.aim = false; return; }
    if (r.alarm) { this.fight(dt); return; }
    c.weapon = c.gun; c.pose.aim = false;
    M.perceive(this, dt);
    const pc = G.player.char;
    // something's off: stop and stare
    if (this.sees && r.sus > 0.3) { this.move(dt, 0, 0); c.yaw += angDiff(Math.atan2(pc.x - c.x, pc.z - c.z), c.yaw) * Math.min(1, dt * 3); return; }
    const sp = this.spec;
    if (sp.path) {
      const [tx, tz] = sp.path[this.pi], dx = tx - c.x, dz = tz - c.z, d = Math.hypot(dx, dz);
      if (d < 0.6) { this.wait += dt; this.move(dt, 0, 0); this.look += dt; c.yaw += Math.sin(this.look * 1.3) * dt * 0.8; if (this.wait > 2.4) { this.wait = 0; this.pi = (this.pi + 1) % sp.path.length; } }
      else { this.move(dt, dx / d * 1.25, dz / d * 1.25); c.yaw += angDiff(Math.atan2(dx, dz), c.yaw) * Math.min(1, dt * 4); }
    } else {
      const [px, pz, py] = sp.post, dx = px - c.x, dz = pz - c.z, d = Math.hypot(dx, dz);
      if (d > 0.5 && !sp.tower) { this.move(dt, dx / d * 1.3, dz / d * 1.3); c.yaw += angDiff(Math.atan2(dx, dz), c.yaw) * Math.min(1, dt * 4); return; }
      this.move(dt, 0, 0);
      this.look += dt * (sp.tower ? 0.3 : 0.45);
      c.yaw += angDiff(py + Math.sin(this.look) * (sp.tower ? 1.0 : 0.7), c.yaw) * Math.min(1, dt * 2.5);
    }
  }
  fight(dt) {
    const c = this.char, P = G.player, pc = P.char, r = this.mgr.run;
    if (!!this.spec.inside !== r.inside || P.state !== 'alive' || pc.hidden) { this.move(dt, 0, 0); c.pose.aim = false; return; }
    const dx = pc.x - c.x, dz = pc.z - c.z, d = Math.hypot(dx, dz) || 1;
    this.seeT -= dt;
    if (this.seeT <= 0) { this.seeT = 0.35; this.sees = d < 80 && los(c.x, c.y + 1.5, c.z, pc.x, pc.y + 1.2, pc.z); }
    c.yaw += angDiff(Math.atan2(dx, dz), c.yaw) * Math.min(1, dt * 8);
    c.pose.aim = true; c.weapon = c.gun;
    if (this.spec.tower) this.move(dt, 0, 0);
    else {
      this.strafeT -= dt;
      if (this.strafeT <= 0) { this.strafeT = rand(1.5, 3.5); this.strafe = -this.strafe; }
      const want = !this.sees ? 1 : d > 22 ? 0.7 : d < 7 ? -0.6 : 0, k = this.sees ? 0.45 * this.strafe : 0;
      c.physics(dt, (dx / d * want - dz / d * k) * 3.4, (dz / d * want + dx / d * k) * 3.4);
    }
    this.fireCd -= dt;
    if (this.fireCd <= 0 && this.sees && d < (this.spec.tower ? 75 : 60)) {
      this.fireCd = rand(0.55, 1.2);
      const ox = c.x, oy = c.y + 1.45, oz = c.z, ex = pc.x + rand(-1.4, 1.4), ey = pc.y + 1.1, ez = pc.z + rand(-1.4, 1.4);
      const l = Math.hypot(ex - ox, ey - oy, ez - oz);
      G.weapons.fire(c, c.gun, ox + (ex - ox) / l * 0.6, oy, oz + (ez - oz) / l * 0.6, (ex - ox) / l, (ey - oy) / l, (ez - oz) / l, { dmgMul: 0.2 });
    }
  }
}

export class IslandRaid {
  constructor(scene) {
    this.scene = scene;
    this.run = null; this.lv = null; this.lights = null; this.lootM = []; this.t = 0; this.tidyLater = false;
    // the boats: the speedboat lives at the island dock, the supply boat too unless it's out loading
    this.supply = supplyBoatMesh(); this.speed = speedBoatMesh();
    scene.add(this.supply); scene.add(this.speed);
    this.boatsHome();
    this.hud = document.createElement('div'); this.hud.id = 'isleHud'; this.hud.style.display = 'none';
    (document.getElementById('hud') || document.body).appendChild(this.hud);
    bus.on('gunshot', (shooter) => this.onShot(shooter)); // (the bus passes three arguments: no weapon id)
    bus.on('missionFailed', (def, why) => { const r = this.run; if (r && def === r.def) { if (r.outOfLives) this.send('fail', { why: 'The crew is out of lives', team: true }); else this.send(r.lead === this.me() && !/wasted/i.test(why || '') ? 'fail' : 'out', { why }); this.end(false); } });
    // team lives: 3 for the crew. Go down on the island with one left and you're back where you came ashore
    G.player.reviveHooks.push(() => this.reviveHook());
    bus.on('missionComplete', (def) => { const r = this.run; if (r && def === r.def) this.end(true); });
  }
  me() { return G.net && G.net.connected ? G.net.myId : 'me'; }
  boatsHome() {
    this.supply.position.set(732.6, 0, 1494); this.supply.rotation.set(0, Math.PI, 0); this.supply.visible = true;
    this.speed.position.set(713.6, 0, 1486); this.speed.rotation.set(0, Math.PI, 0); this.speed.visible = true;
    this.boatAnim = false;
  }
  first() { return !(G.save.data.islandRaids > 0); }
  boardText() {
    return `Andresk's vault, under his house on Cayo Negro, his private island in the bay. Stealthy or loud, up to 4 crew. In by submarine (Cutler Point Port), on his supply boat, or by helicopter. ${this.first() ? 'Pays $2,000,000 each the first time.' : 'Pays $600k – $1.5M each this time (he restocks).'}`;
  }
  lobbyInfo(plan) {
    const entry = { sub: '🌊 The Moray (submarine)', boat: '🛥️ The supply boat', heli: '🚁 Helicopter' }[plan.entry] || 'The supply boat';
    return { title: 'The Island Raid', sub: `${plan.approach === 'loud' ? 'Loud' : 'Stealthy'} · ${entry}`, target: "Andresk's vault, Cayo Negro",
      approach: plan.approach === 'loud' ? 'Loud: gear up, it\'s a war from the beach' : 'Stealthy: vision cones, takedowns, the code', take: this.first() ? '$2,000,000 each (first time)' : '$600k – $1.5M each',
      theme: { board: 0x0f2a3a, line: 0x29f0ff, title: 'The Island Raid' } };
  }
  wantsSub() { const r = this.run; return !!(r && r.entry === 'sub' && !r.arrived); }
  subOk() { const r = this.run; return !!(G.save.data.port || (r && r.port)); }

  // ================================================================ start
  start(w, plan, asMember) {
    G.police.clear();
    const M = G.missions;
    if (this.run) return;
    if (M.active) { G.ui.toast('Finish or abandon your current job first'); return; }
    const me = this.me();
    let entry = plan.entry || 'boat';
    if (entry === 'sub' && !G.save.data.port && !plan.port) entry = 'boat';
    const r = this.run = {
      plan, w, entry, port: !!plan.port || !!G.save.data.port, loud: plan.approach === 'loud', alarm: false, member: !!asMember, lead: asMember ? asMember.leader : me,
      mates: (plan.mates || []).filter((id) => id !== me), guards: [], baseN: 0, sus: 0, seenT: 9, susWhy: '', code: false, codeStr: String(1000 + Math.floor(Math.random() * 9000)),
      vault: false, loot: new Set(), lootT: 0, hold: 0, inside: false, arrived: false, guardsUp: false, disguised: false, escaped: false, waveT: 30, charge: null,
      discover: -1, take: 0, heliAsked: false, heliRetry: 0, andresk: null, padHeli: null, t: 0, cancel: false, lives: 3,
    };
    r.def = this.makeDef();
    if (r.loud) this.gear();
    if (G.player.equip) G.player.equip(r.loud ? 'rifle' : 'fist');
    G.ui.bigText('THE ISLAND RAID', '#29f0ff', `${r.loud ? 'Loud' : 'Stealthy'} · ${{ sub: 'by submarine', boat: 'on the supply boat', heli: 'by helicopter' }[entry]}`);
    this.briefing(() => { if (this.run !== r || r.cancel || M.active) return; if (!M.start(r.def, { noCall: true })) this.run = null; });
  }
  gear() {
    const inv = G.save.data.inv;
    for (const [id, m, rs] of [['rifle', 30, 240], ['pistol', 12, 48]]) { inv.weapons[id] = inv.weapons[id] || { mag: m, reserve: 0 }; inv.weapons[id].reserve += rs; inv.weapons[id].mag = m; }
    inv.armor = (inv.armor || 0) + 1; G.player.char.armor = 100;
    bus.emit('invChanged'); bus.emit('sound', 'reload'); G.save.dirty();
    G.ui.toast('🪖 Marisol had the gear sent up: a rifle, ammo and a vest.', 4000);
  }
  makeDef() {
    const r = this.run, self = this, d = G.save.data;
    const travel = {
      sub: { text: 'Get to Cutler Point Port and board the Moray', loc: () => ({ x: PORT.board[0], z: PORT.board[1], label: '🌊 The Moray, Cutler Point' }) },
      boat: { text: "Meet Andresk's supply boat at the Port of Miami (east quay, by the cranes)", loc: () => ({ x: I.boatQuay[0], z: I.boatQuay[1], label: '🛥️ The supply boat' }) },
      heli: { text: "Get in a helicopter (Marisol's sending one: head outside) and land on Cayo Negro's south beach", loc: () => ({ x: I.lz[0], z: I.lz[1], label: '🏝 Cayo Negro, south beach' }) },
    }[r.entry];
    const house = r.loud ? 'Fight your way into the house' : 'Get into the house unseen: the front door, or the kitchen door on the east side';
    const steps = [
      { type: 'custom', text: travel.text, loc: travel.loc, onStart: () => self.travelStart(), update: (a, dt) => self.travelUpdate(dt) },
      { type: 'custom', text: house, loc: () => ({ x: HS.front[0], z: HS.front[1], label: "Andresk's house" }), update: () => r.inside || r.code || r.vault || r.loot.size > 0 },
    ];
    if (r.loud) {
      steps.push({ type: 'custom', text: 'Plant the thermal charge on the vault door (downstairs from the hall, through the corridor)', noMarker: true, update: () => !!r.charge || r.vault });
      steps.push({ type: 'custom', text: `Hold the corridor: the charge burns through in ${CHARGE_T} s`, noMarker: true, update: () => r.vault });
    } else {
      steps.push({ type: 'custom', text: "Find the vault code: Andresk's laptop is in the study, off the hall (or crack the keypad by the vault, slowly)", noMarker: true, update: () => r.code || r.vault });
      steps.push({ type: 'custom', text: 'Enter the code on the keypad by the vault door', noMarker: true, update: () => r.vault });
    }
    steps.push({ type: 'custom', text: 'Grab the loot (0/4)', noMarker: true, update: () => self.lootUpdate() });
    steps.push({ type: 'custom', text: this.exitText(), loc: () => (self.subOk() ? { x: I.grotto.ledge[0], z: I.grotto.ledge[1], label: '🌊 The grotto (the Moray)' } : { x: 720, z: 1486, label: '🛥️ The speedboat' }), onStart: () => self.escapeStart(), update: () => self.escapeUpdate() });
    void d;
    return { id: 'islandraid', contact: 'marisol', title: 'The Island Raid', pay: FIRST_PAY, desc: "Andresk's vault on Cayo Negro.", intro: '', outro: '', payout: () => self.payout(), steps };
  }
  exitText() { return `Get off the island: ${this.subOk() ? '🌊 the Moray in the grotto (west) · ' : ''}🛥️ the speedboat (dock) · 🚁 Andresk's helicopter (east pad) · or just get ${ESCAPE_R} m away`; }

  // ================================================================ crew sync
  send(k, extra) {
    const r = this.run;
    if (!r || !r.mates.length || !G.net || !G.net.connected) return;
    for (const id of r.mates) G.net.send(Object.assign({ t: 'heist', to: id, ev: 'isle', k, lead: r.lead, name: G.save.data.name || 'Your crew' }, extra || {}));
  }
  reviveHook() {
    const r = this.run;
    if (!r || !r.arrived) return null; // (on the way over it's just you: the normal hospital trip)
    if (r.lives <= 0) { r.outOfLives = true; return null; }
    r.lives--;
    this.send('life', { lives: r.lives });
    G.ui.toast(`💀 ${r.lives ? `${r.lives} team ${r.lives === 1 ? 'life' : 'lives'} left` : 'That was the last team life'}`, 3500);
    return { go: () => {
      const P = G.player;
      if (r.inside) this.leaveHouse('front'); // (you're still down: this only takes the house away)
      P.leaveInteriors();
      const at = r.entry === 'sub' ? [I.grotto.ledge[0], I.grotto.ledge[1], Math.PI / 2] : r.entry === 'heli' ? [I.lz[0], I.lz[1], Math.PI] : [722, 1518, 0];
      P.spawnAt(at[0], at[1], at[2]);
      G.ui.fade();
      G.ui.bigText('BACK IN', '#ffd23f', `${r.lives} team ${r.lives === 1 ? 'life' : 'lives'} left`);
    } };
  }
  onNet(m) {
    const r = this.run, who = m.name || 'Your crew';
    if (!r || m.lead !== r.lead) return;
    switch (m.k) {
      case 'life': if (typeof m.lives === 'number' && m.lives < r.lives) { r.lives = Math.max(0, m.lives | 0); G.ui.toast(`💀 ${who} went down · ${r.lives} team ${r.lives === 1 ? 'life' : 'lives'} left`, 3500); } break;
      case 'loud': this.alarm(m.why || `${who} got spotted`, true); break;
      case 'code': if (!r.code) { r.code = true; if (m.code) r.codeStr = m.code; G.ui.toast(`💻 ${who} found the vault code: ${r.codeStr}`, 4200); } break;
      case 'charge': if (!r.charge && !r.vault) { r.charge = { t: m.t || CHARGE_T }; G.ui.toast(`🔥 ${who} planted the thermal charge`); } break;
      case 'vault': this.openVault(!!m.blast, true); break;
      case 'loot': this.take(m.i | 0, true, who); break;
      case 'kill': { const g = r.guards[m.i | 0]; if (g && (m.i | 0) < r.baseN && !g.char.dead) { g.char.health = 0; g.char.die(null, 'fist'); } break; }
      case 'out': G.ui.toast(`🏝 ${who} is out of the raid${m.why ? ` (${m.why.replace(/\.$/, '')})` : ''}`, 4000); r.mates = r.mates.filter((id) => id !== m.from); break;
      case 'done': G.ui.toast(`💰 ${who} got off the island`, 3500); break;
      case 'fail': if ((m.from === r.lead || m.team) && G.missions.active && G.missions.active.def === r.def) G.missions.fail(m.team ? 'The crew is out of lives.' : `${who} called it off.`); break;
    }
  }

  // ================================================================ cutscenes
  // the planning-screen briefing: Marisol walks you round the island
  briefing(done) {
    const CS = G.cutscene, r = this.run, self = this;
    if (CS.active) { done(); return; }
    CS.play('islandBrief', function* () {
      G.ui.black(true); yield 0.6;
      const a = CS.spawnChar(ANDRESK, 745, 1673, Math.PI); a.pose.activity = 'talk';
      CS.cut(I.x - 260, 130, I.z - 300, I.x, 0, I.z);
      G.ui.black(false);
      CS.glide(I.x - 140, 80, I.z - 190, I.x, 0, I.z, 0.3);
      CS.say('Marisol', "Cayo Negro. On paper it's a private resort. Nobody has ever booked a room.");
      yield 4.4;
      CS.cut(749.5, 2.4, 1666.5, 745, 1.6, 1673);
      CS.glide(747.6, 2.0, 1668.6, 745, 1.6, 1673, 0.5);
      CS.say('Marisol', "That's Andresk. He sells guns to people who start wars, and he doesn't trust banks. All of it goes into the vault under his house.");
      yield 5.2;
      const [tx, tz] = I.towers[0];
      CS.cut(tx + 26, 14, tz + 30, tx, 6, tz);
      CS.glide(tx + 18, 10, tz + 20, tx, 6, tz, 0.4);
      CS.say('Marisol', r.loud ? "Armed guards everywhere and two towers. You're going loud, so bring friends who can shoot." : 'Armed guards, two towers with searchlights. Get seen, or leave a body where they can find it, and he locks the whole island down.');
      yield 4.6;
      if (r.entry === 'sub') { const g = I.grotto; CS.cut(g.x - 60, 10, g.z + 30, g.x, 2, g.z); CS.glide(g.x - 40, 6, g.z + 16, g.x + 10, 2, g.z, 0.4); CS.say('Marisol', "There's a sea grotto on the west side. Nobody watches it. The Moray can put you right inside it."); }
      else if (r.entry === 'boat') { CS.cut(760, 12, 1450, 722, 1, 1500); CS.glide(748, 8, 1466, 722, 1, 1500, 0.4); CS.say('Marisol', 'His supply boat loads at the Port of Miami. Put on the overalls, carry a crate, ride in. Outside, the guards barely look at the help. Inside the house, they will.'); }
      else { CS.cut(I.lz[0] + 40, 30, I.lz[1] + 80, I.lz[0], 0, I.lz[1]); CS.glide(I.lz[0] + 20, 18, I.lz[1] + 50, I.lz[0], 0, I.lz[1], 0.4); CS.say('Marisol', 'Or fly. Come in from the south, put it down on the beach, and keep the rotors well away from the house.'); }
      yield 5.0;
      CS.cut(I.pad[0] + 30, 16, I.pad[1] - 30, I.pad[0], 1, I.pad[1]);
      CS.say('Marisol', `Ways out: his helicopter on the pad, the speedboat at the dock${self.subOk() ? ', or the Moray.' : '. Buy Cutler Point Port and the Moray can pick you up too.'}`);
      yield 4.4;
      CS.say('Marisol', self.first() ? 'Two million in that vault. Bring all of it.' : "He's restocked. Somewhere between six hundred thousand and a million and a half.");
      yield 3.2;
      G.ui.black(true); yield 0.6;
    }, () => { G.ui.black(false); CS.say(null); done(); });
  }
  // a little walk for a cutscene actor (no physics: decks over the water, the sub)
  *slideTo(c, x, z, y, secs) {
    const x0 = c.x, z0 = c.z, y0 = c.y;
    let t = 0, done = false;
    c.yaw = Math.atan2(x - x0, z - z0);
    G.cutscene.tasks.push((dt) => {
      t = Math.min(secs, t + dt);
      const k = t / secs;
      c.x = x0 + (x - x0) * k; c.z = z0 + (z - z0) * k; c.y = y0 + (y - y0) * k;
      c.vx = (x - x0) / secs; c.vz = (z - z0) / secs;
      if (t >= secs) { c.vx = c.vz = 0; done = true; return true; }
      return false;
    });
    yield () => done;
  }
  // a task that moves a mesh from A to B over secs (yaw follows the heading); returns a done flag
  sail(m, x0, z0, x1, z1, y0, y1, secs) {
    let t = 0, done = false;
    m.rotation.y = Math.atan2(x1 - x0, z1 - z0);
    G.cutscene.tasks.push((dt) => {
      t = Math.min(secs, t + dt);
      const k = t / secs, e = k * k * (3 - 2 * k);
      m.position.set(x0 + (x1 - x0) * e, y0 + (y1 - y0) * e, z0 + (z1 - z0) * e);
      if (t >= secs) { done = true; return true; }
      return false;
    });
    return () => done;
  }

  // ---------------------------------------------------------------- in: the Moray
  subIn() {
    const r = this.run, CS = G.cutscene, P = G.player, pc = P.char, self = this, S = G.port.sub, Q = PORT, g = I.grotto;
    if (!r || CS.active) return;
    G.port.away = true; S.visible = true;
    const gx = g.x - 1; // nosed up against the ledge
    CS.play('subIn', function* () {
      self.subAnim = G.port.anim = true;
      S.position.set(Q.sub.x, 0, Q.sub.z); S.rotation.set(0, Math.PI / 2, 0);
      CS.cut(Q.board[0] - 16, 5, Q.board[1] - 10, Q.board[0] + 6, 1.5, Q.sub.z);
      CS.glide(Q.board[0] - 10, 4, Q.board[1] - 6, Q.board[0] + 6, 1.5, Q.sub.z, 0.4);
      const cap = CS.spawnChar(CAPTAIN, Q.sub.x + 5, Q.sub.z, -Math.PI / 2); cap.y = 6.2;
      CS.say('Captain Ruiz', 'Welcome aboard the Moray. Hatch is open, mind your head.');
      yield* self.slideTo(pc, Q.board[0], Q.sub.z - 2.6, 1.9, 1.6);
      yield* self.slideTo(pc, Q.sub.x + 3.6, Q.sub.z, 1.9, 2.0);
      pc.hidden = true; cap.hidden = true;
      CS.cut(Q.sub.x + 44, 10, Q.sub.z + 28, Q.sub.x + 10, 0, Q.sub.z);
      self.sail(S, Q.sub.x, Q.sub.z, Q.sub.x + 40, Q.sub.z, 0, -7, 5);
      CS.say('Captain Ruiz', 'Diving. Cayo Negro in forty minutes. Get some sleep.');
      yield 3.4;
      G.ui.black(true); yield 1.0;
      CS.cut(g.ledge[0] + 3, 3.0, g.z + 7, g.x - 8, 1.0, g.z);
      G.ui.black(false);
      const up = self.sail(S, g.x - 50, g.z, gx, g.z, -7, 0, 5);
      S.rotation.y = Math.PI / 2;
      yield up;
      S.rotation.y = Math.PI / 2;
      CS.say('Captain Ruiz', "Nobody watches the grotto. We'll be right here when you come back. If you come back with company, we leave without you.");
      pc.hidden = false; pc.x = gx + 10; pc.z = g.z; pc.y = 1.9;
      yield* self.slideTo(pc, g.ledge[0], g.ledge[1], 0, 1.8);
      yield 1.6;
    }, () => {
      self.subAnim = G.port.anim = false; CS.say(null); G.ui.black(false);
      S.position.set(gx, 0, g.z); S.rotation.set(0, Math.PI / 2, 0);
      pc.hidden = false; P.spawnAt(g.ledge[0], g.ledge[1], Math.PI / 2);
      self.arrive();
    });
  }
  // ---------------------------------------------------------------- in: the supply boat
  boatIn() {
    const r = this.run, CS = G.cutscene, P = G.player, pc = P.char, self = this, B = this.supply, Q = I.boatQuay;
    if (!r || CS.active) return;
    if (!r.loud) this.disguise(true); // (no point in overalls when you're going in shooting)
    const bx = Q[0] + 7.5, bz = Q[1] + 2;
    CS.play('boatIn', function* () {
      self.boatAnim = true;
      B.position.set(bx, 0, bz); B.rotation.set(0, Math.atan2(30, 90), 0);
      const hand = CS.spawnChar(DECKHAND, bx + 1, bz - 4, -Math.PI / 2); hand.y = 1.45;
      CS.cut(bx + 16, 5, bz + 8, bx - 3, 1.5, bz);   // from the water, looking back at the quay
      CS.glide(bx + 11, 3.6, bz + 6, bx - 2, 1.5, bz, 0.4);
      CS.say('Deckhand', "You're the new guy? Grab a crate. And don't talk to anybody on the island. They don't like talking.");
      yield* self.slideTo(pc, bx - 1, bz - 1, 1.45, 2.2);
      yield 1.4;
      const k0 = { x: B.position.x, z: B.position.z };
      self.sail(B, k0.x, k0.z, k0.x + 30, k0.z + 90, 0, 0, 7);
      CS.tasks.push((dt) => { if (dt > 50) return true; pc.x = B.position.x - 1; pc.z = B.position.z - 1; pc.y = 1.45; hand.x = B.position.x + 1; hand.z = B.position.z - 4; hand.y = 1.45; return !self.boatAnim; });
      CS.glide(k0.x - 30, 10, k0.z + 30, k0.x + 30, 1, k0.z + 90, 0.5);
      yield 4.0;
      G.ui.black(true); yield 1.0;
      // the approach: the dock, the house beyond it, a guard waving you in
      const ex = 732.6, ez = 1494;
      const arrive = self.sail(B, ex + 20, ez - 120, ex, ez, 0, 0, 6.5);
      CS.cut(728, 4, 1512, ex + 10, 1.5, ez - 60);
      G.ui.black(false);
      CS.say('Deckhand', 'Crates go to the barracks. Then you come straight back. Nobody goes near the house.');
      yield arrive;
      self.boatAnim = false;
      CS.say(null);
      yield* self.slideTo(pc, 722, 1500, 0.06, 1.6);
      yield 0.6;
    }, () => {
      self.boatAnim = false; CS.say(null); G.ui.black(false);
      B.position.set(732.6, 0, 1494); B.rotation.set(0, Math.atan2(-20, 120), 0);
      P.spawnAt(722, 1500, 0);
      self.arrive();
    });
  }
  // everyone lands here: a look at the island, and loud starts the war
  arrive() {
    const r = this.run, CS = G.cutscene, pc = G.player.char;
    if (!r || r.arrived) return;
    r.arrived = true;
    this.spawnGuards();
    G.minimap.clearRoute();
    if (CS.active) { if (r.loud) this.alarm('Loud: they know you\'re here', true); return; }
    const self = this;
    CS.play('islandArrive', function* () {
      const fx = HS.front[0] - pc.x, fz = HS.front[1] - pc.z, l = Math.hypot(fx, fz) || 1;
      CS.cut(pc.x - fx / l * 4, pc.y + 2.2, pc.z - fz / l * 4, HS.front[0], 3, HS.front[1]);
      CS.glide(pc.x - fx / l * 2.5, pc.y + 1.8, pc.z - fz / l * 2.5, HS.front[0], 3, HS.front[1], 0.5);
      if (r.loud) {
        const a = CS.spawnChar(ANDRESK, HS.front[0], HS.z0 + 3, Math.PI); a.y = 4.55; a.pose.activity = 'point';
        CS.cut(HS.front[0] + 3, 5.5, HS.z0 - 8, HS.front[0], 5.6, HS.z0 + 3);
        CS.say('Andresk', 'WHO LET THESE PEOPLE ON MY ISLAND? Kill them. Kill them and throw them to the sharks!');
        yield 3.6;
      } else {
        CS.say('Marisol', r.entry === 'boat' ? "You're in. Keep the overalls on and your head down. The house is straight up the path." : "You're on Cayo Negro. The house is in the middle of the island. The vault's under it.");
        yield 3.6;
      }
    }, () => { CS.say(null); if (r.loud && self.run === r) self.alarm('Loud: they know you\'re here', true); });
  }
  // the alarm: Andresk on his balcony
  alarmScene(why) {
    const r = this.run, CS = G.cutscene;
    if (!r || r.inside || CS.active || !r.arrived) return;
    CS.play('islandAlarm', function* () {
      const a = CS.spawnChar(ANDRESK, HS.front[0], HS.z0 + 3, Math.PI); a.y = 4.55; a.pose.activity = 'point';
      CS.cut(HS.front[0] + 4, 5.4, HS.z0 - 9, HS.front[0], 5.6, HS.z0 + 3);
      CS.glide(HS.front[0] + 2, 5.6, HS.z0 - 6, HS.front[0], 5.6, HS.z0 + 3, 0.6);
      CS.say('Andresk', /vault/.test(why || '') ? 'MY VAULT! Every boat, every gun! Nobody leaves this island!' : 'Intruders! Find them! Nobody leaves this island!');
      yield 3.4;
    }, () => CS.say(null));
  }
  // ---------------------------------------------------------------- out: the Moray
  subOut() {
    const r = this.run, CS = G.cutscene, P = G.player, pc = P.char, self = this, S = G.port.sub, Q = PORT, g = I.grotto;
    if (!r || CS.active) return;
    const gx = g.x - 1, here = G.port.away && Math.abs(S.position.x - gx) < 1 && S.position.y > -1;
    G.port.away = true; S.visible = true;
    CS.play('subOut', function* () {
      self.subAnim = G.port.anim = true;
      CS.cut(g.ledge[0] + 4, 3.0, g.z + 6, g.x - 8, 1.0, g.z);
      if (!here) { CS.say('Captain Ruiz', 'Moray here. Surfacing. Thirty seconds.'); yield self.sail(S, g.x - 50, g.z, gx, g.z, -7, 0, 4.5); S.rotation.y = Math.PI / 2; }
      CS.say('Captain Ruiz', r.alarm ? 'Get in, get in! Half the island is on its way down here!' : 'Quiet night? Good. Hatch is open.');
      yield* self.slideTo(pc, gx + 10, g.z, 1.9, 1.6);
      yield* self.slideTo(pc, gx + 5, g.z, 1.9, 1.4);
      pc.hidden = true;
      CS.cut(g.x - 70, 8, g.z + 34, g.x - 20, 0, g.z);
      self.sail(S, gx, g.z, g.x - 70, g.z, 0, -7, 5);
      S.rotation.y = Math.PI / 2; // backs out of the grotto as she dives
      yield 3.4;
      G.ui.black(true); yield 1.0;
      CS.cut(Q.board[0] - 18, 7, Q.board[1] - 12, Q.sub.x, 0, Q.sub.z);
      G.ui.black(false);
      const back = self.sail(S, Q.sub.x + 40, Q.sub.z, Q.sub.x, Q.sub.z, -7, 0, 4.5);
      S.rotation.y = Math.PI / 2; // reverses into the pen, bow out to sea
      yield back;
      pc.hidden = false; pc.x = Q.sub.x + 3.6; pc.z = Q.sub.z; pc.y = 1.9;
      CS.say('Captain Ruiz', 'Home. Pleasure doing business.');
      yield* self.slideTo(pc, Q.board[0], Q.sub.z - 2.6, 1.9, 1.6);
      yield* self.slideTo(pc, Q.board[0], Q.board[1], 0.05, 1.2);
    }, () => {
      self.subAnim = G.port.anim = false; CS.say(null); G.ui.black(false);
      G.port.home();
      pc.hidden = false; P.spawnAt(Q.board[0], Q.board[1], Math.PI);
      if (self.run === r) r.escaped = true;
    });
  }
  // ---------------------------------------------------------------- out: the speedboat
  speedOut() {
    const r = this.run, CS = G.cutscene, P = G.player, pc = P.char, self = this, B = this.speed;
    if (!r || CS.active) return;
    const own = !!G.save.data.port, dest = own ? { x: 250, z: 1311, land: [233, 1311], yaw: -Math.PI / 2 } : { x: 568, z: 318, land: [I.boatQuay[0], I.boatQuay[1]], yaw: -Math.PI / 2 };
    CS.play('speedOut', function* () {
      self.boatAnim = true;
      CS.cut(722, 4.5, 1498, 713.6, 0.8, 1486);
      yield* self.slideTo(pc, 713.6, 1486.4, 0.6, 1.2);
      const s0 = { x: B.position.x, z: B.position.z };
      CS.tasks.push((dt) => { if (dt > 50) return true; pc.x = B.position.x; pc.z = B.position.z; pc.y = 0.6; pc.yaw = B.rotation.y; return !self.boatAnim; });
      self.sail(B, s0.x, s0.z, s0.x - 40, s0.z - 160, 0, 0, 6);
      CS.glide(s0.x + 10, 3, s0.z - 10, s0.x - 40, 0.5, s0.z - 160, 0.6);
      if (r.alarm) {
        CS.say('Andresk (radio)', 'They took the speedboat! SHOOT THEM! I want that boat at the bottom of the bay!');
        for (let i = 0; i < 6; i++) setTimeout(() => bus.emit('sound', 'rifle', 722, 1510), 300 + i * 260);
      } else CS.say('Marisol', 'Nice and quiet. Nobody even looked up.');
      yield 4.4;
      G.ui.black(true); yield 1.0;
      CS.say(null);
      const arrive = self.sail(B, dest.x + 120, dest.z + 60, dest.x, dest.z, 0, 0, 5);
      CS.cut(dest.land[0] - 10, 6, dest.land[1] - 14, dest.x, 0.5, dest.z);
      G.ui.black(false);
      yield arrive;
      self.boatAnim = false;
      yield* self.slideTo(pc, dest.land[0], dest.land[1], 0.05, 1.4);
    }, () => {
      self.boatAnim = false; CS.say(null); G.ui.black(false);
      B.position.set(dest.x, 0, dest.z); B.rotation.set(0, dest.yaw, 0);
      pc.hidden = false; P.spawnAt(dest.land[0], dest.land[1], Math.PI / 2);
      if (self.run === r) r.escaped = true;
    });
  }

  // ================================================================ steps
  travelStart() {
    const r = this.run;
    if (r.entry === 'boat') { this.supply.position.set(I.boatQuay[0] + 7.5, 0, I.boatQuay[1] + 2); this.supply.rotation.set(0, Math.atan2(30, 90), 0); }
    if (r.entry === 'sub') { G.port.sub.visible = true; if (!G.save.data.port || !G.port.atHome()) G.port.home(); G.port.sub.visible = true; } // (she comes back to her pen for the job)
    G.phone.message('marisol', { sub: 'The Moray is waiting at Cutler Point. Board her from the south pier.', boat: "The supply boat loads at the Port of Miami's east quay, by the cranes. The overalls are in the wheelhouse.", heli: "Helicopter's on its way the moment you step outside. Land on the south beach, nowhere near the house." }[r.entry], null, 'Marisol');
  }
  travelUpdate(dt) {
    const r = this.run, P = G.player, pc = P.char;
    if (r.arrived) return true;
    // already on the island (swam, flew, whatever)
    if (!pc.vehicle && G.map.onIsland(pc.x, pc.z) && !G.cutscene.active) { this.arrive(); return true; }
    if (pc.vehicle && pc.vehicle.def.fly && pc.vehicle.grounded && G.map.onIsland(pc.vehicle.x, pc.vehicle.z, 4)) { this.arrive(); return true; }
    if (G.cutscene.active) return false;
    if (r.entry === 'sub' && !pc.vehicle && dist(pc.x, pc.z, PORT.board[0], PORT.board[1]) < 2.6) G.places.setPrompt('🌊 Board the Moray', () => this.subIn());
    if (r.entry === 'boat' && !pc.vehicle && dist(pc.x, pc.z, I.boatQuay[0], I.boatQuay[1]) < 3.2) G.places.setPrompt('🛥️ Overalls on, onto the supply boat', () => this.boatIn());
    if (r.entry === 'heli') {
      r.heliRetry -= dt;
      const at = G.homes && G.homes.at, roof = at && at.dest && at.dest.k === 'roof', outside = (roof || (!P.interior && !at)) && !pc.vehicle;
      if (!r.heliAsked && outside && r.heliRetry <= 0 && G.offices) {
        G.offices.dropCd = 0;
        const said = G.offices.requestHeli(true, true), line = said && said[0];
        r.heliAsked = !!(G.offices.drop && G.offices.drop.v && !G.offices.drop.v.removed && G.offices.drop.v.auto);
        if (!r.heliAsked) r.heliRetry = 6;
        if (line) G.ui.toast('🛎️ ' + line, 4200);
      }
      // stealth: rotors near the house wake everybody up
      const v = pc.vehicle;
      if (!r.loud && v && v.def.fly && dist(v.x, v.z, (HS.x0 + HS.x1) / 2, (HS.z0 + HS.z1) / 2) < 42 && v.y < 45) { if (!r.guardsUp) this.spawnGuards(); this.alarm('They heard the rotors'); }
    }
    return false;
  }
  lootUpdate() {
    const r = this.run, M = G.missions;
    if (M.active && M.active.def === r.def) G.ui.objective(`Grab the loot (${r.loot.size}/4)${r.loot.size ? ': or walk out with what you have' : ''}`);
    return r.loot.size >= 4 || (r.loot.size > 0 && !r.inside);
  }
  escapeStart() {
    const r = this.run;
    if (!r.alarm && !r.loud) { r.discover = DISCOVER_T; G.phone.message('marisol', `Andresk checks his vault around this time. You have about ${DISCOVER_T} seconds before he finds out.`, null, 'Marisol'); }
  }
  escapeUpdate() {
    const r = this.run, pc = G.player.char;
    const far = dist(pc.x, pc.z, I.x, I.z) > ESCAPE_R && !r.inside && !G.cutscene.active;
    if (r.escaped || far) {
      r.escaped = true;
      r.take = this.computeTake();
      r.def.pay = r.take;
      this.send('done');
      return true;
    }
    return false;
  }
  computeTake() {
    const r = this.run;
    const base = this.first() ? FIRST_PAY : Math.round(rand(MIN_PAY, MAX_PAY) / 10000) * 10000;
    return Math.round(base * Math.min(4, r.loot.size) / 4 / 1000) * 1000;
  }
  payout() {
    const r = this.run, d = G.save.data, take = r ? r.take : 0, first = this.first();
    d.islandRaids = (d.islandRaids || 0) + 1;
    if (d.office) { d.office.island = (d.office.island || 0) + 1; d.office.earned = (d.office.earned || 0) + take; }
    G.save.dirty();
    if (take > 0) { if (G.qb) G.qb.receive(take, 'Marisol · Front Desk', 'The Island Raid'); else { G.save.addMoney(take); G.ui.moneyPop(take); } }
    if (G.offices) G.offices.refreshScreen();
    const n = r ? r.loot.size : 0;
    setTimeout(() => G.facetime.call('marisol', `${r && r.alarm ? "Andresk is on every channel, screaming. He's offering a million for your name." : "Andresk still doesn't know how. He's had the grotto checked twice."} ${n >= 4 ? 'You cleaned him out.' : `You got ${n} of the 4.`} I've sent you ${fmtMoney(take)}.${first ? ' First people ever to walk out of that vault.' : ''}`, null), 2600);
  }

  // ================================================================ the island: guards, lights, Andresk's helicopter
  spawnGuards() {
    const r = this.run;
    if (!r || r.guardsUp) return;
    r.guardsUp = true;
    OUT_GUARDS.forEach((spec, i) => this.addGuard(spec, i, false));
    MGUARDS.forEach((spec, k) => this.addGuard(Object.assign({ inside: true }, spec, spec.post ? { post: [ML(spec.post[0], spec.post[1])[0], ML(spec.post[0], spec.post[1])[1], spec.post[2]] } : { path: spec.path.map(([x, z]) => ML(x, z)) }), OUT_GUARDS.length + k, true));
    r.baseN = r.guards.length;
    // Andresk's helicopter on the pad (a way out)
    const v = G.vehicles.spawn('halcyon', I.pad[0], I.pad[1], -Math.PI / 2, 0x14161c);
    v.keep = true; v.noSync = true; v.andresk = true;
    r.padHeli = v;
    this.ensureLights();
  }
  addGuard(spec, i, inside) {
    const r = this.run, at = spec.post || spec.path[0];
    const c = new Character(inside ? GUARD_IN : GUARD_OUT, at[0], at[1], spec.post ? spec.post[2] : 0);
    Object.assign(c, { hostile: true, mission: true, keep: true, noCash: false, noCrime: true, gun: inside ? 'smg' : 'rifle', island: true });
    c.health = 80; c.armor = 20;
    if (spec.tower) { c.floorRef = { y: spec.tower }; c.y = spec.tower; } else c.y = Math.max(0, G.map.groundY(at[0], at[1]));
    c.brain = new IsleBrain(this, c, spec, i);
    G.npc.add(c);
    r.guards[i] = c.brain;
    return c.brain;
  }
  reinforce() {
    const r = this.run;
    const alive = r.guards.filter((g) => g && !g.char.dead && g.i >= r.baseN).length;
    if (alive >= 8) return;
    const n = 3;
    if (r.inside) {
      for (let k = 0; k < n; k++) { const [x, z] = ML(-2 + k * 2, -18.5); this.addGuard({ inside: true, post: [x, z, 0], reinf: true }, r.guards.length, true); }
      G.ui.toast('🚪 More of them, through the front door!', 2600);
    } else {
      for (let k = 0; k < n; k++) this.addGuard({ post: [720 + k * 2, 1510 - k * 3, 0], reinf: true }, r.guards.length, false);
      G.ui.toast("🚤 Andresk's men just landed at the dock", 2600);
    }
  }
  ensureLights() {
    if (this.lights) { for (const L of this.lights) { L.cone.visible = L.disk.visible = true; } this.lightsRed(false); return; }
    this.lights = I.towers.map(([tx, tz], k) => {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(5.5, 1, 18, 1, true), glowMat(0xfff2c0, { transparent: true, additive: true }));
      cone.material.uniforms.uAlpha.value = 0.13;
      const disk = new THREE.Mesh(new THREE.CircleGeometry(5.5, 22), glowMat(0xfff2c0, { transparent: true, additive: true }));
      disk.material.uniforms.uAlpha.value = 0.32; disk.rotation.x = -Math.PI / 2;
      this.scene.add(cone); this.scene.add(disk);
      return { tx, tz, base: k ? -2.55 : 0.6, cone, disk, sx: tx, sz: tz };
    });
  }
  lightsRed(on) { if (this.lights) for (const L of this.lights) for (const m of [L.cone, L.disk]) m.material.uniforms.uCol.value.set(on ? 0xff3030 : 0xfff2c0); }
  lightsOff() { if (this.lights) for (const L of this.lights) L.cone.visible = L.disk.visible = false; }
  updateLights(dt) {
    const r = this.run;
    if (!this.lights || !r || !r.guardsUp) return;
    const up = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3();
    for (const L of this.lights) {
      const tg = r.guards.find((g) => g && g.spec.tower && g.spec.post[0] === L.tx);
      const live = tg && !tg.char.dead;
      L.cone.visible = L.disk.visible = !!live;
      if (!live) continue;
      const a = L.base + Math.sin(this.t * 0.32 + L.tx) * 1.1, D = 21;
      const sx = L.tx + Math.sin(a) * D, sz = L.tz + Math.cos(a) * D, ly = 7.4;
      L.sx = sx; L.sz = sz;
      const h = Math.hypot(sx - L.tx, ly, sz - L.tz);
      dir.set(L.tx - sx, ly, L.tz - sz).normalize();
      L.cone.scale.set(1, h, 1);
      L.cone.position.set((sx + L.tx) / 2, ly / 2, (sz + L.tz) / 2);
      L.cone.quaternion.setFromUnitVectors(up, dir);
      L.disk.position.set(sx, 0.1, sz);
      // caught in the beam
      const pc = G.player.char;
      if (!r.alarm && !r.inside && G.player.state === 'alive' && !pc.hidden && dist(pc.x, pc.z, sx, sz) < 5.2 && pc.y < 6) this.raise(dt * (r.disguised ? 0.9 : 2.4), null, 'Caught in a searchlight');
    }
  }

  // ================================================================ stealth
  perceive(g, dt) {
    const c = g.char, r = this.run, P = G.player, pc = P.char;
    if (P.state !== 'alive' || pc.hidden || !r.arrived) { g.sees = false; return; }
    if (!!g.spec.inside !== r.inside) { g.sees = false; return; }
    g.seeT -= dt;
    if (g.seeT <= 0) {
      g.seeT = 0.25;
      const dx = pc.x - c.x, dz = pc.z - c.z, d = Math.hypot(dx, dz);
      const range = g.spec.tower ? 48 : g.spec.inside ? 20 : 30;
      let see = false;
      if (d < range) {
        const ang = Math.abs(angDiff(Math.atan2(dx, dz), c.yaw));
        if (ang < (g.spec.tower ? 0.75 : 0.9) || d < 2.0) see = los(c.x, c.y + 1.55, c.z, pc.x, pc.y + 1.2, pc.z);
      }
      g.sees = see; g.d = d; g.range = range;
      // bodies
      g.bodyT -= 0.25;
      if (g.bodyT <= 0) {
        g.bodyT = 1;
        for (const o of r.guards) {
          if (!o || o === g || !o.char.dead || !!o.spec.inside !== !!g.spec.inside) continue;
          const bx = o.char.x - c.x, bz = o.char.z - c.z, bd = Math.hypot(bx, bz);
          if (bd < 14 && Math.abs(angDiff(Math.atan2(bx, bz), c.yaw)) < 0.9 && los(c.x, c.y + 1.55, c.z, o.char.x, o.char.y + 0.3, o.char.z)) { G.ui.speech(c, 'Man down! MAN DOWN!'); this.alarm('They found a body'); return; }
        }
      }
    }
    if (!g.sees) return;
    let rate = Math.max(0.35, 1.35 - g.d / g.range); // ~1 s up close, ~2 s across the terrace
    if (pc.vehicle) rate *= 2;
    if (r.disguised && !r.inside) rate *= 0.25;
    if (pc.weapon && pc.weapon !== 'fist' && (G.player.aiming || pc.pose.aim)) rate *= 2;
    this.raise(rate * dt, g, r.disguised && !r.inside ? 'A guard is looking at the new guy' : 'A guard can see you');
  }
  raise(amount, g, why) {
    const r = this.run;
    if (!r || r.alarm) return;
    r.sus = Math.min(1, r.sus + amount); r.seenT = 0; r.susWhy = why || r.susWhy;
    if (g && !g.warned && r.sus > 0.35) { g.warned = true; G.ui.speech(g.char, pick(["Hey… who's that?", 'Hello? Who is there?', 'You! Stop right there.', '¿Quién anda ahí?'])); }
    if (r.sus >= 1) this.alarm(g ? 'Spotted by a guard' : 'Caught in a searchlight');
  }
  alarm(why, fromNet) {
    const r = this.run;
    if (!r || r.alarm) return;
    r.alarm = true; r.disguised = false; r.sus = 1; r.waveT = 30; r.discover = -1;
    if (!fromNet) this.send('loud', { why });
    if (!r.guardsUp && r.arrived) this.spawnGuards();
    this.lightsRed(true);
    bus.emit('sound', 'wanted');
    G.ui.bigText('ALARM', '#ff3b3b', why || "They know you're here");
    if (!r.loud) this.alarmScene(why);
  }
  onShot(shooter) {
    const r = this.run, wid = G.player.equipped;
    if (!r || r.alarm || !r.arrived || shooter !== G.player.char) return;
    if (!wid || wid === 'fist' || wid === 'knife' || wid === 'bat') return; // punches aren't gunshots
    const pc = G.player.char;
    if (r.inside || G.map.onIsland(pc.x, pc.z, 90)) this.alarm('Gunshots!');
  }
  takedownPrompt() {
    const r = this.run, pc = G.player.char;
    if (pc.vehicle || r.alarm) return false;
    for (const g of r.guards) {
      if (!g) continue;
      const c = g.char;
      if (c.dead || g.spec.tower || !!g.spec.inside !== r.inside) continue;
      if (dist(pc.x, pc.z, c.x, c.z) > 1.8) continue;
      if (Math.abs(angDiff(Math.atan2(pc.x - c.x, pc.z - c.z), c.yaw)) < 1.9) continue; // has to be from behind
      G.places.setPrompt('🤫 Takedown', () => this.takedown(g));
      return true;
    }
    return false;
  }
  takedown(g) {
    const c = g.char, pc = G.player.char, r = this.run;
    if (c.dead || !r) return;
    pc.yaw = Math.atan2(c.x - pc.x, c.z - pc.z);
    c.lastDir = [Math.sin(pc.yaw) * 0.4, Math.cos(pc.yaw) * 0.4];
    c.health = 0; c.die(pc, 'fist');
    bus.emit('sound', 'punch', c.x, c.z);
    if (g.i < r.baseN) this.send('kill', { i: g.i });
  }
  disguise(on) {
    const r = this.run, look = G.save.data.look;
    const dl = Object.assign({}, look, OVERALLS);
    G.player.applyLook(on ? dl : look);
    if (G.net && G.net.connected) G.net.send({ t: 'look', look: on ? dl : look });
    if (r) r.disguised = on && !r.alarm;
    this.wearing = on;
  }

  // ================================================================ the house
  ensureHouse() {
    if (!this.lv) {
      this.lv = buildMansion(this.scene);
      this.lv.anchor = HS.front;
      const [x0, z0] = ML(2, 7.8), [x1, z1] = ML(6, 8.2);
      this.lv.vaultCol = G.city.collider(x0, z0, x1, z1, 4.4, 'wall', -1);
      this.lootM = MSPOTS.loot.map((t) => { const m = lootMesh(t.kind); const [x, z] = ML(t.x, t.z); m.position.set(x, 0, z); m.visible = false; this.scene.add(m); return m; });
    }
    return this.lv;
  }
  showHouse(on) {
    const lv = this.ensureHouse(), r = this.run;
    lv.mesh.visible = on; lv.vaultDoor.visible = on;
    this.lootM.forEach((m, i) => { m.visible = on && !(r && r.loot.has(i)); });
  }
  resetHouse() {
    if (!this.lv) return;
    this.lv.vaultDoor.rotation.y = 0; this.lv.vaultCol.on = true; this.doorAnim = 0;
    this.showHouse(false);
  }
  enterHouse(which) {
    const r = this.run, P = G.player, pc = P.char;
    if (!r || pc.vehicle) return;
    const lv = this.ensureHouse();
    G.ui.fade(); bus.emit('sound', 'door');
    this.showHouse(true);
    r.inside = true; P.interior = lv;
    const [x, z] = which === 'back' ? ML(MSPOTS.back[0], MSPOTS.back[1]) : ML(MSPOTS.front[0], MSPOTS.front[1]);
    P.spawnAt(x, z, which === 'back' ? MSPOTS.backYaw : MSPOTS.frontYaw);
    G.ui.toast(which === 'back' ? '🚪 The kitchen' : "🚪 Andresk's hall", 1600);
  }
  leaveHouse(which) {
    const r = this.run, P = G.player;
    const lv = this.lv;
    this.showHouse(false);
    if (r) r.inside = false;
    if (lv && P.interior === lv) P.interior = null;
    if (P.state !== 'alive') return;
    G.ui.fade(); bus.emit('sound', 'door');
    if (which === 'back') P.spawnAt(HS.back[0] + 1.6, HS.back[1], Math.PI / 2);
    else P.spawnAt(HS.front[0], HS.front[1] - 1.4, Math.PI);
  }
  openVault(blast, fromNet) {
    const r = this.run;
    if (!r || r.vault) return;
    r.vault = true; r.charge = null;
    const lv = this.ensureHouse();
    lv.vaultCol.on = false;
    this.doorAnim = 0.001;
    if (!fromNet) this.send('vault', { blast: !!blast });
    const [vx, vz] = ML(MSPOTS.vaultDoor[0], MSPOTS.vaultDoor[1]);
    if (blast) { bus.emit('sound', 'explosion', vx, vz); if (r.inside && G.weapons.fireball) G.weapons.fireball(vx, 1.9, vz - 0.6, 0.5); }
    else bus.emit('sound', 'vault', vx, vz);
    G.ui.bigText('VAULT OPEN', '#ffd23f', blast ? 'The charge burned through' : 'Four piles. Take them all.');
    if (r.inside && !fromNet && !G.cutscene.active) {
      const CS = G.cutscene;
      CS.play('islandVault', function* () {
        const [cx, cz] = ML(4, 16.5), [lx, lz] = ML(4, 8);
        CS.cut(cx, 2.4, cz, lx, 1.6, lz);
        yield 2.4;
        const [ax, az] = ML(4, 12);
        CS.glide(ax + 3, 2.0, az + 4, ax - 2, 1.0, az + 6, 0.8);
        yield 1.6;
      }, () => {});
    }
  }
  take(i, fromNet, who) {
    const r = this.run;
    if (!r || r.loot.has(i) || i < 0 || i > 3) return;
    r.loot.add(i);
    if (this.lootM[i]) this.lootM[i].visible = false;
    const t = MSPOTS.loot[i];
    bus.emit('sound', 'cash');
    G.ui.toast(fromNet ? `💰 ${who || 'Your crew'} grabbed ${t.label} (${r.loot.size}/4)` : `💰 You grabbed ${t.label} (${r.loot.size}/4)`, 2200);
    if (!fromNet) this.send('loot', { i });
  }
  // hold-E prompts inside: the laptop, the keypad, the loot
  hold(dt, key, secs, text, doneFn) {
    const r = this.run, held = G.input.held.use;
    if (r.holdKey !== key) { r.holdKey = key; r.hold = 0; }
    if (held) r.hold += dt; else r.hold = 0;
    G.places.setPrompt(held ? `${text}… ${Math.min(100, Math.round(r.hold / secs * 100))}%` : `Hold E: ${text.toLowerCase()}`, null);
    if (r.hold >= secs) { r.hold = 0; r.holdKey = null; doneFn(); }
  }
  insideUpdate(dt) {
    const r = this.run, pc = G.player.char;
    const near = (p, rad) => { const [x, z] = ML(p[0], p[1]); return dist(pc.x, pc.z, x, z) < rad; };
    if (near(MSPOTS.frontExit, 1.6)) { G.places.setPrompt('🚪 Out the front door', () => this.leaveHouse('front')); return; }
    if (near(MSPOTS.backExit, 1.6)) { G.places.setPrompt('🚪 Out the kitchen door', () => this.leaveHouse('back')); return; }
    if (!r.code && !r.vault && !r.loud && near(MSPOTS.laptop, 1.5)) { this.hold(dt, 'laptop', 3, "Hacking Andresk's laptop", () => { r.code = true; this.send('code', { code: r.codeStr }); G.ui.toast(`💻 Vault code: ${r.codeStr}. Andresk's dog's birthday.`, 5000); bus.emit('sound', 'ping'); }); return; }
    if (!r.vault && near(MSPOTS.keypad, 1.5)) {
      if (r.loud) { if (!r.charge) this.hold(dt, 'charge', 2.5, 'Planting the thermal charge', () => { r.charge = { t: CHARGE_T }; r.waveT = 6; this.send('charge', { t: CHARGE_T }); bus.emit('sound', 'drill'); G.ui.toast('🔥 Charge set. Hold the corridor!', 3000); }); else G.places.setPrompt(`🔥 Burning through… ${Math.ceil(r.charge.t)} s`, null); return; }
      if (r.code) this.hold(dt, 'code', 1.5, `Entering ${r.codeStr}`, () => this.openVault(false));
      else this.hold(dt, 'crack', CRACK_T, 'Cracking the keypad (slow)', () => { r.code = true; this.openVault(false); });
      return;
    }
    if (r.vault) {
      for (let i = 0; i < 4; i++) {
        if (r.loot.has(i)) continue;
        const t = MSPOTS.loot[i];
        if (near([t.x, t.z], 1.7)) { this.hold(dt, 'loot' + i, 2.4, `Grabbing ${t.label}`, () => this.take(i)); return; }
      }
    }
  }

  // ================================================================ per frame
  update(dt) {
    this.t += dt;
    const r = this.run, P = G.player, pc = P.char;
    // boats bob at their moorings
    if (!this.boatAnim) {
      this.supply.position.y = Math.sin(this.t * 0.8) * 0.12; this.supply.rotation.z = Math.sin(this.t * 0.6) * 0.02;
      this.speed.position.y = Math.sin(this.t * 1.1 + 1) * 0.1; this.speed.rotation.z = Math.sin(this.t * 0.9) * 0.025;
    }
    if (this.tidyLater && P.state === 'alive') { this.tidyLater = false; this.resetHouse(); if (this.lv && P.interior === this.lv) P.interior = null; }
    // the vault door swings open
    if (this.doorAnim > 0 && this.lv) { this.doorAnim = Math.min(1, this.doorAnim + dt / 2.2); this.lv.vaultDoor.rotation.y = -1.75 * this.doorAnim * this.doorAnim * (3 - 2 * this.doorAnim); if (this.doorAnim >= 1) this.doorAnim = 0; }
    if (!r) { this.hud.style.display = 'none'; return; }
    r.t += dt;
    if (!r.guardsUp && dist(pc.x, pc.z, I.x, I.z) < 480) this.spawnGuards();
    this.updateLights(dt);
    if (!r.arrived) { this.updateHud(); return; }
    // suspicion cools off when nobody's looking
    r.seenT += dt;
    if (!r.alarm && r.seenT > 0.6) r.sus = Math.max(0, r.sus - dt * 0.22);
    // the thermal charge
    if (r.charge && !r.vault) { r.charge.t -= dt; if (r.charge.t <= 0) this.openVault(true); }
    // reinforcements while it's loud
    if (r.alarm && !r.escaped) { r.waveT -= dt; if (r.waveT <= 0) { r.waveT = r.charge ? 12 : 40; this.reinforce(); } }
    // stealth: Andresk goes down to count his money
    if (r.discover > 0 && !r.alarm && !r.escaped) { r.discover -= dt; if (r.discover <= 0) this.alarm('Andresk found his vault empty'); }
    if (P.state === 'alive' && !G.cutscene.active && !pc.vehicle) {
      if (r.inside) { if (!this.takedownPrompt()) this.insideUpdate(dt); }
      else if (!this.takedownPrompt()) {
        if (dist(pc.x, pc.z, HS.front[0], HS.front[1]) < 2.4) G.places.setPrompt('🚪 Front door', () => this.enterHouse('front'));
        else if (dist(pc.x, pc.z, HS.back[0], HS.back[1]) < 2.4) G.places.setPrompt('🚪 Kitchen door', () => this.enterHouse('back'));
        const escaping = G.missions.active && G.missions.active.def === r.def && r.def.steps[G.missions.active.step] && G.missions.active.step === r.def.steps.length - 1;
        if (escaping) {
          if (this.subOk() && dist(pc.x, pc.z, I.grotto.ledge[0], I.grotto.ledge[1]) < 4) G.places.setPrompt('🌊 Back to the Moray', () => this.subOut());
          else if (dist(pc.x, pc.z, 718.6, 1486) < 3.2) G.places.setPrompt('🛥️ Take the speedboat', () => this.speedOut());
        }
      }
    }
    this.updateHud();
  }
  updateHud() {
    const r = this.run, M = G.missions, a = M.active;
    if (!r || !a || a.def !== r.def) { this.hud.style.display = 'none'; return; }
    this.hud.style.display = 'block';
    const sus = !r.alarm && r.arrived && r.sus > 0.01;
    this.hud.innerHTML = `<div class="hh-t">🏝 The Island Raid · ${r.alarm ? 'Loud' : r.disguised ? 'Undercover' : 'Stealthy'}${r.inside ? ' · Casa Negra' : ''}</div>
      ${r.charge && !r.vault ? `<div class="hh-v hot">🔥 ${fmtT(r.charge.t)}</div>` : ''}
      ${r.discover > 0 && !r.alarm ? `<div class="hh-v${r.discover < 30 ? ' hot' : ''}">Andresk checks the vault in ${fmtT(r.discover)}</div>` : ''}
      ${r.vault || r.loot.size ? `<div class="hh-b">💰 ${r.loot.size}/4 of the vault${r.code && !r.vault ? '' : ''}</div>` : r.code ? `<div class="hh-b">💻 Code: ${escapeHtml(r.codeStr)}</div>` : ''}
      ${sus ? `<div class="hh-s"><span>👁</span><i><b style="width:${Math.round(r.sus * 100)}%"></b></i>${r.susWhy ? `<small>${escapeHtml(r.susWhy)}</small>` : ''}</div>` : ''}
      <div class="hh-l">${'❤️'.repeat(Math.max(0, r.lives))}${'🖤'.repeat(Math.max(0, 3 - r.lives))} <small>team lives</small></div>
      ${r.mates.length ? `<div class="hh-m">Crew: ${r.mates.length + 1} on the job</div>` : ''}`;
  }

  // ================================================================ the end
  end(ok) {
    const r = this.run, P = G.player;
    if (!r) return;
    this.run = null;
    r.cancel = true;
    for (const g of r.guards) { if (!g) continue; if (g.char.dead) g.char.keep = false; else G.npc.remove(g.char); }
    if (r.padHeli && !r.padHeli.removed) { if (P.char.vehicle === r.padHeli) { r.padHeli.keep = false; r.padHeli.owned = true; } else G.vehicles.remove(r.padHeli); }
    this.lightsOff();
    if (this.wearing) this.disguise(false);
    if (!this.boatAnim) this.boatsHome();
    if (G.port && !this.subAnim) G.port.home();
    this.hud.style.display = 'none';
    if (this.lv) {
      if (P.interior === this.lv) {
        if (P.state === 'alive') this.leaveHouse('front');
        else this.tidyLater = true;
      }
      if (!this.tidyLater) this.resetHouse();
    }
    void ok;
  }
  // the heist board's cancel (and phone abandon) go through the mission engine; this is for the lobby
  cancel() { if (this.run && G.missions.active && G.missions.active.def === this.run.def) G.missions.abandon(); }
}
export { MLEVEL };
