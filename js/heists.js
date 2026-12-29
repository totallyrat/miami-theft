// Heists. Buy a Warehouse (Zamazama Estates → Warehouses) and plan jobs at the board inside.
//  * The Flamingo Casino Heist, two floors under the casino's delivery garage. Two approaches:
//      Stealthy: casino staff uniforms + a QuickBuck van. Drive into the casino parking, down to P2 (deliveries),
//                then walk through three security checks (stand on the pad, keep your gun away, don't run)
//                down to the vault on B2. Both panels are held together (on your own: a relay holds one), then you have 2 minutes:
//                get out and close the door in time and no alarm ever goes off.
//      Loud:     big guns from the lockers, in through the front doors, shoot your way through the casino,
//                the STAFF ONLY door and two floors of security. Reinforcements arrive when the 2 minutes are up.
//  * Store Spree: hit four stores in a row with your crew, then get back to the warehouse.
// Crews: solo (quickest to set up), a bot crew (several line-ups; you pick everyone up first) or your
// online friends (everyone in the session can join, nobody gets a fixed role).
import { fitsOf } from './garments.js';
import * as THREE from './three.js';
import { G, bus, dist, clamp, rand, pick, angDiff, fmtMoney, escapeHtml, noKeys } from './game.js';
import { Character } from './characters.js';
import { GeoBuilder, F } from './models.js';
import { MAT } from './render.js';
import { WAREHOUSES } from './map.js';
import * as FN from './furniture.js';
import { LEVELS, levelAt, buildBOH, showLevel } from './casinobh.js';
import { HeistLobby } from './lobby.js';
import { openHeistBoard } from './heistboard.js';
import { IdChecks } from './idcheck.js';
import { Beacon, leadOf, radio, spotOf } from './heistlead.js';
import { ico } from './icons.js';
import { VaultPanels, RELAY, alone, relayOn, front } from './vaultpanels.js';
import { GLEVELS, buildGovBH, showGovLevel } from './govbh.js';

const TEAM_LIVES = 3;
const BAG = 350000, BOT_BAG = 300000, VAULT_TIME = 120, GOV_BAG = 600000, GOV_BOT_BAG = 500000, GOV_VAULT_TIME = 150, LOOT_TIME = 2.6, SHUT_HOLD = 0.9, SPREE_N = 4, SPREE_TIME = 480;
const STAFF_SHIRT = [0.95, 0.95, 0.97], STAFF_PANTS = [0.07, 0.07, 0.09], SUIT_SHIRT = [0.1, 0.12, 0.18], SUIT_PANTS = [0.08, 0.09, 0.13];

export const LINEUPS = [
  { id: 'pros', name: 'The Professionals', icon: '🎩', desc: 'Best shots, fastest hands. They take the biggest cut.', cut: 0.12, speed: 1.35,
    members: [{ id: 'viktor', name: 'Viktor', model: 'crew', gun: 'rifle', at: [-640, -300] }, { id: 'sasha', name: 'Sasha', model: 'female', gun: 'smg', at: [-130, 140] }, { id: 'dom', name: 'Dom', model: 'gangster', gun: 'shotgun', at: [790, 110] }] },
  { id: 'street', name: 'Street Crew', icon: '🧢', desc: 'Two hungry kids from Allapattah. Cheap, a bit slow with the bags.', cut: 0.06, speed: 0.8,
    members: [{ id: 'tico', name: 'Lil Tico', model: 'homie1', gun: 'pistol', at: [-1000, -430] }, { id: 'ramona', name: 'Ramona', model: 'female', gun: 'smg', at: [-780, 360] }] },
  { id: 'reba', name: "Reba's People", icon: '💎', desc: 'Knuckles and Pixel, on loan from Reba McReba. Solid all round.', cut: 0.09, speed: 1.0,
    members: [{ id: 'knuckles', name: 'Knuckles', model: 'crew', gun: 'shotgun', at: [470, 380] }, { id: 'pixel', name: 'Pixel', model: 'homie3', gun: 'pistol', at: [-300, -650] }] },
];
const JOBS = { casino: 'The Flamingo Casino Heist', spree: 'Store Spree', gov: 'The Government Raid', mil: 'Military Ops', ai: 'The AI Takedown', island: 'The Island Raid', van: 'Security Van Takedown', eotr: 'End of the Road', mia: 'The MIA Infiltration', bunker: 'The Billionaire Bunker Raid' };
const OFFICE_JOBS = ['island', 'van']; // run by islandraid.js / secvan.js, planned on the screen in your office
const CREW4 = ['island', 'van', 'bunker', 'eotr', 'mia']; // crews of up to 4 that run their own copies and keep each other in step (+ bunkerraid.js, planned aboard the Moray)
export const MIA_HQ = { id: 'miaplan', name: "Pixel's planning room", office: true }; // (under every airfield hangar, miaplan.js)
export const MORAY_HQ = { id: 'moray', name: 'The Moray', office: true };
export const TONY_HQ = { id: 'tony', name: "Tony's Hideout", office: true }; // (End of the Road is planned on the screen in Tony's hideout, endroad.js) // (no warehouse: the Bunker Raid starts aboard the host's sub)
export { JOBS };
const fmtT = (t) => `${Math.floor(Math.max(0, t) / 60)}:${String(Math.floor(Math.max(0, t) % 60)).padStart(2, '0')}`;
const inRect = (r, x, z, m = 0) => x > r.x0 - m && x < r.x1 + m && z > r.z0 - m && z < r.z1 + m;

// ---------------------------------------------------------------- casino security
class SecBrain {
  constructor(mgr, c, spec) { this.mgr = mgr; this.char = c; this.spec = spec; this.i = 0; this.wait = 0; this.fireCd = rand(0.6, 1.4); }
  onHurt() { this.mgr.expose('A guard got hurt'); }
  update(dt) {
    const c = this.char, M = this.mgr;
    if (c.dead) return;
    if (c.pose.state === 'ragdoll') { c.knockT -= dt; c.physics(dt, 0, 0, 3); if (c.knockT <= 0) { c.pose.state = 'stand'; c.pose.fall = 0; } return; }
    if (c.hostile) return this.fight(dt);
    const sp = this.spec;
    c.pose.aim = false; c.weapon = null;
    if (sp.path) {
      const [tx, tz] = sp.path[this.i], dx = tx - c.x, dz = tz - c.z, d = Math.hypot(dx, dz);
      if (d < 0.5) { this.wait += dt; c.physics(dt, 0, 0); if (this.wait > (sp.slow ? 3 : 1.6)) { this.wait = 0; this.i = (this.i + 1) % sp.path.length; } return; }
      const v = sp.slow ? 1.0 : 1.35;
      c.physics(dt, dx / d * v, dz / d * v, 6);
      c.yaw += angDiff(Math.atan2(dx, dz), c.yaw) * Math.min(1, dt * 5);
    } else {
      const p = sp.post, dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz);
      if (d > 0.3) { c.physics(dt, dx / d * 1.4, dz / d * 1.4, 6); c.yaw += angDiff(Math.atan2(dx, dz), c.yaw) * Math.min(1, dt * 5); }
      else { c.physics(dt, 0, 0); c.yaw += angDiff(p.yaw, c.yaw) * Math.min(1, dt * 4); }
    }
  }
  fight(dt) {
    const c = this.char, pc = G.player.char;
    if (G.player.state !== 'alive') { c.physics(dt, 0, 0); return; }
    const dx = pc.x - c.x, dz = pc.z - c.z, d = Math.hypot(dx, dz);
    if (d > 70) { c.physics(dt, 0, 0); return; }
    c.yaw += angDiff(Math.atan2(dx, dz), c.yaw) * Math.min(1, dt * 8);
    c.pose.aim = true; c.weapon = c.gun || 'pistol';
    const want = d > 14 ? 1 : d < 6 ? -0.5 : 0;
    c.physics(dt, dx / d * want * 3.6, dz / d * want * 3.6);
    this.fireCd -= dt;
    if (this.fireCd <= 0 && d < 45) {
      this.fireCd = rand(0.7, 1.4) * (c.gun === 'rifle' ? 0.7 : 1);
      const ox = c.x, oy = c.y + 1.45, oz = c.z, ex = pc.x + rand(-1.5, 1.5), ey = pc.y + 1.1, ez = pc.z + rand(-1.5, 1.5);
      const l = Math.hypot(ex - ox, ey - oy, ez - oz);
      if (G.city.raycast(ox, oy, oz, (ex - ox) / l, (ey - oy) / l, (ez - oz) / l, l) < l - 1) return;
      G.weapons.fire(c, c.gun || 'pistol', ox + (ex - ox) / l * 0.6, oy, oz + (ez - oz) / l * 0.6, (ex - ox) / l, (ey - oy) / l, (ez - oz) / l, { dmgMul: 0.32 });
      bus.emit('sound', c.gun || 'pistol', ox, oz);
    }
  }
}

// ---------------------------------------------------------------- the manager
export class Heists {
  constructor(scene) {
    this.scene = scene;
    this.whs = G.map.pois.filter((p) => p.type === 'warehouse');
    this.casino = G.map.poi('casino');
    this.tower = G.map.poi('govtower');
    this.job = null;
    this.boh = null; this.level = null;
    this.portalCd = 0;
    this.hud = document.createElement('div'); this.hud.id = 'heisthud'; this.hud.style.display = 'none';
    document.getElementById('hud').appendChild(this.hud);
    G.phone.ensureThread('heist', 'Heist Crew', '🦹', '#ff2fa0');
    // team lives: the crew shares TEAM_LIVES. Dying with one left puts you back on your feet next to the van; dying
    // with none left calls the job off for everybody
    G.player.reviveHooks.push(() => this.reviveHook());
    bus.on('playerWasted', (revived) => { const J = this.job; if (J && !revived) this.fail(J.outOfLives ? 'The crew is out of lives' : 'You got knocked out', false, !!J.outOfLives); });
    bus.on('playerBusted', () => this.job && this.fail('You got busted'));
    bus.on('robbed', (s) => this.onRobbed(s));
    bus.on('gunshot', (c, x, z, w) => { const J = this.job; if (J && w !== 'fist' && c === G.player.char && this.level && !J.loud && !J.exposed && this.level !== 'P1') this.expose('Shots fired'); });
    this.v3 = new THREE.Vector3();
    this.lobby = new HeistLobby(this, scene);
    this.ids = new IdChecks(this, scene); this.beacon = new Beacon(scene); this.panels = new VaultPanels(scene);
    this.invites = new Map();      // leaderId -> invite we received (shown in the Jobs app)
    this.invitedOut = new Set();   // who we invited to our lobby
    this.host = null; this.member = null;
  }
  get active() { return !!this.job; }
  owned() { return (G.save.data.warehouses || []).map((id) => this.whs.find((w) => w.id === id)).filter(Boolean); }
  // a warehouse you can plan in: yours, or the one Qubebe lends you (no AI Takedown on that one)
  loaned(id) { const q = G.save.data.qubebe; return !!(q && q.loan && q.loan === id && !(G.save.data.warehouses || []).includes(id)); }
  usable(id) { return (G.save.data.warehouses || []).includes(id) || this.loaned(id); }
  lineups() { return LINEUPS; }
  boardKinds(w) { return !this.loaned(w.id) && G.aitakedown && G.aitakedown.available() ? ['casino', 'spree', 'ai'] : ['casino', 'spree']; }
  whById(id) { if (id === 'moray') return MORAY_HQ; if (id === 'tony') return TONY_HQ; if (id === 'miaplan') return MIA_HQ; return this.whs.find((w) => w.id === id) || (G.bases ? G.bases.sites().find((b) => b.id === id) : null) || (G.offices && G.offices.hqById ? G.offices.hqById(id) : null); }
  // the casino's levels and the tower's live in two builders; ids never clash
  lvl(id) { return GLEVELS[id] ? this.ensureGov().levels[id] : this.ensureBOH().levels[id]; }
  ensureGov() {
    if (!this.gbh) {
      this.gbh = buildGovBH(this.scene);
      const T = this.tower, a = T && (T.entry || [T.cx, T.cz]);
      if (a) for (const lv of Object.values(this.gbh.levels)) lv.anchor = a;
    }
    return this.gbh;
  }
  vaultId(J = this.job) { return J && J.kind === 'gov' ? 'GV' : 'B2'; }
  site(J = this.job) { return J && J.kind === 'gov' ? this.ensureGov() : this.ensureBOH(); }
  bagCap(J = this.job) { return J && J.kind === 'gov' ? GOV_BAG : BAG; }
  showAll(id) { if (this.boh) showLevel(this.boh, LEVELS[id] ? id : null); if (this.gbh) showGovLevel(this.gbh, GLEVELS[id] ? id : null); this.ids.show(id); }
  isHeist(J = this.job) { return !!J && (J.kind === 'casino' || J.kind === 'gov'); }
  say(text, link, from) { const L = leadOf(this.job); if (L && (!from || from === L.name)) G.phone.message(L.id, text, link); else G.phone.message('heist', text, link, from || 'Crew'); }

  // ================================================================ prompts (called from places.update)
  prompt() {
    const P = G.player, pc = P.char, v = pc.vehicle, J = this.job;
    if (!v) {
      for (const w of this.whs) {
        if (!w.board) continue;
        if (dist(pc.x, pc.z, w.board[0], w.board[1]) < 2.2) {
          if (this.usable(w.id)) G.places.setPrompt(J ? 'Call the job off' : 'Plan Heist', () => (J ? this.confirmCancel() : this.openBoard(w, this.boardKinds(w))), [w.board[0], w.board[1]]);
          else G.places.setPrompt(`${w.name} is for sale: Zamazama Estates, Warehouses (${fmtMoney(w.price)})`, null);
        }
        if (J && J.stage === 'gear' && J.wh === w && dist(pc.x, pc.z, w.locker[0], w.locker[1]) < 2.2) G.places.setPrompt('🔫 Grab the gear (rifle, shotgun, armor)', () => this.grabGear(), [w.locker[0], w.locker[1]]);
      }
      const T = this.tower;
      if (T && T.entry && dist(pc.x, pc.z, T.entry[0], T.entry[1]) < 2.6 && pc.y < 3) {
        if (J && J.kind === 'gov' && J.stage !== 'van' && J.stage !== 'gear' && J.stage !== 'pickup') G.places.setPrompt('🏛 Enter the Government Tower', () => this.goLevel('G1', 'fromStreet'), [T.entry[0], T.entry[1]]);
        else G.places.setPrompt('🏛 Government Tower: staff and appointments only', null);
      }
      const C = this.casino;
      if (C && C.parkElev && dist(pc.x, pc.z, C.parkElev[0], C.parkElev[1]) < 2.2 && pc.y < 3) G.places.setPrompt('Elevator ↓ Parking (P1)', () => this.goLevel('P1', 'fromLobby'), [C.parkElev[0], C.parkElev[1]]);
      if (C && C.staffDoor && dist(pc.x, pc.z, C.staffDoor[0], C.staffDoor[1]) < 2.2 && pc.y < 3) {
        if (J && J.kind === 'casino' && J.loud && J.stage !== 'drive') G.places.setPrompt('🚪 STAFF ONLY: down to the security floor (B1)', () => this.goLevel('B1', 'fromFloor'), [C.staffDoor[0], C.staffDoor[1]]);
        else G.places.setPrompt('🚪 STAFF ONLY (locked)', null);
      }
    }
    if (this.level) this.promptBOH();
  }
  promptBOH() {
    const P = G.player, pc = P.char, J = this.job, lv = this.lvl(this.level), pts = lv.pts;
    if (pc.vehicle) return;
    const near = (p, r = 2) => p && dist(pc.x, pc.z, p[0], p[1]) < r;
    const heist = J && J.kind === 'casino';
    if (GLEVELS[this.level]) { this.promptGov(pts, near); return; }
    switch (this.level) {
      case 'P1': if (near(pts.lobbyDoor, 2.2)) G.places.setPrompt('Elevator ↑ Casino lobby', () => this.leaveBOH('lobby')); break;
      case 'P2': if (near(pts.stairs)) G.places.setPrompt(heist ? 'Stairs ↓ B1 (staff & security)' : 'Staff stairs (locked)', heist ? () => this.goLevel('B1', 'fromP2') : null); break;
      case 'B1':
        if (near(pts.upStairs)) G.places.setPrompt('Stairs ↑ P2 (deliveries)', () => this.goLevel('P2', 'fromB1'));
        if (near(pts.downStairs)) G.places.setPrompt('Stairs ↓ B2 (the vault)', () => this.goLevel('B2', 'fromB1'));
        if (near(pts.staffDoor)) G.places.setPrompt('↑ Casino floor', () => this.leaveBOH('floor'));
        break;
      case 'B2':
        if (near(pts.upStairs)) G.places.setPrompt('Stairs ↑ B1', () => this.goLevel('B1', 'fromB2'));
        if (heist) this.promptVault(pts);
        break;
    }
  }

  // the Government Tower: stairs, the front door, vents to unscrew and crawl, a door to pick, the vault
  promptGov(pts, near) {
    const J = this.job, gov = J && J.kind === 'gov', dt = this.dt || 1 / 60, held = G.input.held.use;
    J && (J.busy = null);
    for (const l of pts.links || []) {
      if (!near(l.at, 2.2)) continue;
      if (l.exit) { G.places.setPrompt(l.label, () => this.leaveBOH(l.exit)); return; }
      if (l.heist && !gov) { G.places.setPrompt('Staff only (locked)', null); return; }
      G.places.setPrompt(l.label, () => this.goLevel(l.to, l.from)); return;
    }
    if (!gov) return;
    for (const v of pts.vents || []) {
      const atA = near(v.a, 1.7), atB = near(v.b, 1.7);
      if (!atA && !atB) continue;
      if (!J.opened.has(v.id)) {
        G.places.setPrompt(held ? `Unscrewing the vent… ${Math.round((J.ventT || 0) / 2.5 * 100)}%` : 'Hold E: unscrew the vent cover', null);
        if (held) { J.busy = 'vent'; J.ventT = (J.ventT || 0) + dt; if (J.ventT >= 2.5) { J.ventT = 0; J.opened.add(v.id); bus.emit('sound', 'click'); G.ui.toast('🔩 Vent open'); } } else J.ventT = 0;
      } else G.places.setPrompt('Crawl through the vent', () => this.crawl(v, atA));
      return;
    }
    for (const l of pts.locks || []) {
      if (!near(l.at, 1.8) || J.picked.has(l.id)) continue;
      G.places.setPrompt(held ? `Picking the lock… ${Math.round((J.pickT || 0) / l.secs * 100)}%` : `Hold E: pick the ${l.label}`, null);
      if (held) { J.busy = 'lock'; J.pickT = (J.pickT || 0) + dt; if (J.pickT >= l.secs) { J.pickT = 0; J.picked.add(l.id); if (l.id === 'fire') { this.gbh.fireCol.on = false; this.gbh.fireDoor.visible = false; } bus.emit('sound', 'door'); G.ui.toast(`🔓 The ${l.label} is open`); } } else J.pickT = 0;
      return;
    }
    if (pts.consoles) this.promptVault(pts);
  }
  // through the ducts: a short crawl, and the crew squeezes through behind you
  crawl(v, fromA) {
    const [x, z] = fromA ? v.b : v.a, yaw = fromA ? v.bYaw : v.aYaw, P = G.player;
    G.ui.fade(); bus.emit('sound', 'door', x, z);
    P.spawnAt(x, z, yaw);
    G.ui.toast(`🕳️ You crawl through ${v.label}`, 2200);
    const J = this.job;
    if (J) J.bots.forEach((b, i) => { if (b.picked && b.char && !b.char.dead) { b.char.x = x + Math.sin(yaw + 2) * (1.2 + i * 0.6); b.char.z = z + Math.cos(yaw + 2) * (1.2 + i * 0.6); b.char.vx = b.char.vz = 0; } });
    this.portalCd = 1;
  }

  // ================================================================ the planning board
  // the warehouses and the bases have the big screen on the wall; the offices plan at their own
  openBoard(w, kinds = ['casino', 'spree']) { if (!w.office && G.heistScreen && G.heistScreen.wallOf(w.id)) G.heistScreen.open(w, kinds); else openHeistBoard(this, w, kinds, { LINEUPS, OFFICE_JOBS, JOBS }); }
  confirmCancel() {
    G.ui.dialog(`<h2>🗂️ Call it off?</h2><p class="muted">Cancel ${escapeHtml(JOBS[this.job.kind])}? Nobody gets paid.</p><div class="row"><button class="primary" id="hcx">Cancel the job</button><button data-close>Keep going</button></div>`, (r) => {
      r.querySelector('#hcx').addEventListener('click', () => { G.ui.closeDialog(); this.fail('Job cancelled', true); });
    });
  }

  // ================================================================ start
  start(w, plan, asMember = null) {
    if (this.job) return;
    G.police.clear(); // a heist starts clean (see Police.heistLock)
    if (plan.kind === 'mil') { if (G.milops) G.milops.start(w, plan, asMember); return; }
    if (plan.kind === 'ai') { if (G.aitakedown && !asMember) G.aitakedown.start(w); return; } // solo, once
    if (plan.kind === 'island') { if (G.islandRaid) G.islandRaid.start(w, plan, asMember); return; }
    if (plan.kind === 'van') { if (G.secVan) G.secVan.start(w, plan, asMember); return; }
    if (plan.kind === 'bunker') { if (G.bunker) G.bunker.start(plan.approach === 'loud', plan, asMember); return; }
    if (plan.kind === 'eotr') { if (G.endRoad) G.endRoad.start(plan, asMember); return; }
    if (plan.kind === 'mia') { if (G.miaheist) G.miaheist.start(plan, asMember); return; }
    const d = G.save.data;
    const J = this.job = {
      kind: plan.kind, approach: plan.approach, loud: (plan.kind === 'casino' || plan.kind === 'gov') && plan.approach === 'loud', crew: plan.crew, lineup: plan.lineup, opened: new Set(), picked: new Set(),
      wh: w, t: 0, stage: 'prep', bag: 0, bots: [], checked: {}, check: null, exposed: false, sus: 0, vault: 'closed', vaultT: 0,
      looted: new Set(), member: !!asMember, leader: asMember ? asMember.leader : (G.net && G.net.connected ? G.net.myId : null),
      leaderName: asMember ? asMember.name : (d.name || 'You'), mates: new Map(), remoteHold: [0, 0], relay: null, sync: 0,
      stores: plan.stores || null, storeI: 0, spreeSum: 0, guards: [], startStars: G.police.stars,
      lives: TEAM_LIVES, vanLvl: null, vanPos: null, downIds: new Set(),
    };
    if (J.crew === 'bots') {
      const L = LINEUPS.find((x) => x.id === J.lineup) || LINEUPS[0];
      J.lineupDef = L;
      for (const m of L.members) {
        const rd = G.map.nearestRoad(m.at[0], m.at[1]), e = rd.edge, side = e.w / 2 + 1.6;
        const x = rd.x - e.dz * side, z = rd.z + e.dx * side;
        const c = new Character(m.model, x, z, Math.atan2(e.dz, -e.dx));
        Object.assign(c, { keep: true, noCash: true, invulnerable: true, friendly: true, mission: true });
        c.brain = { update: () => { c.vx = c.vz = 0; c.pose.activity = 'wave'; } };
        G.npc.add(c);
        J.bots.push({ m, char: c, at: [x, z], picked: false, bag: 0, task: null });
      }
    }
    if (J.kind === 'spree' && !J.stores) J.stores = this.pickStores(w);
    // a base's getaway car waits down in the base, by the lift (you ride it up); a warehouse's outside
    const down = w.base && G.bases ? G.bases.vanSpot(w.id) : null;
    const vs = down ? [down.x, down.z] : w.vanSpot, vyaw = down ? down.yaw : (w.yaw || 0);
    J.vanDown = !!down;
    // stealth: everyone changes into staff uniforms; the QuickBuck van waits outside the roller door
    if (J.kind === 'gov' && !J.loud) {
      this.disguise(true);
      if (!J.member) { J.van = G.vehicles.spawn('suv', vs[0], vs[1], vyaw, 0x101216); J.van.keep = true; J.van.heist = true; }
      J.stage = J.member ? 'drive' : 'van';
    } else if (J.kind === 'casino' && !J.loud) {
      this.disguise(true);
      if (!J.member) { J.van = G.vehicles.spawn('qbvan', w.vanSpot[0], w.vanSpot[1], w.yaw); J.van.keep = true; J.van.heist = true; }
      J.stage = J.member ? 'drive' : 'van';
    } else if (J.loud) {
      if (!J.member) { J.van = G.vehicles.spawn('suv', vs[0], vs[1], vyaw, 0x1a1a1a); J.van.keep = true; J.van.heist = true; }
      J.stage = 'gear';
    } else J.stage = 'rob';
    if (J.crew === 'bots' && !J.member) {
      J.afterPickup = J.stage === 'rob' ? 'rob' : 'drive';
      if (J.stage === 'rob') J.stage = 'pickup';
    }
    if (this.isHeist(J) && !J.loud && G.player.equip) G.player.equip('fist');
    bus.emit('sound', 'cash');
    G.ui.bigText(JOBS[J.kind].toUpperCase(), '#ff2fa0', this.isHeist(J) ? (J.loud ? 'Loud' : 'Stealthy') : `${SPREE_N} stores`);
    if (!J.member) {
      if (J.crew === 'online') this.net({ ev: 'start', plan: { kind: J.kind, approach: J.approach, stores: J.stores }, wh: w.id, name: J.leaderName });
      if (J.kind === 'gov') this.say(J.loud ? 'Gear\'s in the lockers. We go in the front door of the Government Tower and down to the vault. They will fight.' : `Suits on. The IDs get us past the lobby, nothing more. Vents, back doors, shadows. The SUV is ${J.vanDown ? 'down here by the lift: we ride it up' : 'up top'}.`);
      else this.say(J.kind === 'casino' ? (J.loud ? 'Gear is in the lockers. Load up, then we hit the Flamingo through the front door.' : 'Uniforms are on. The QuickBuck van is outside: it gets us into the delivery garage under the casino.') : `${SPREE_N} stores, one after another. In, out, next one. Then back here.`);
    }
    d.stats.heists = (d.stats.heists || 0) + 0;
  }
  pickStores(w) {
    const all = G.places.shops.filter((s) => !s.bank && s.sub !== 'gas' && s.cooldown <= 0);
    const near = all.filter((s) => dist(s.poi.cx, s.poi.cz, w.cx, w.cz) < 1300);
    const pool = (near.length >= SPREE_N ? near : all).slice().sort(() => Math.random() - 0.5);
    const out = [];
    let at = [w.cx, w.cz];
    const left = pool.slice(0, SPREE_N + 3);
    while (out.length < SPREE_N && left.length) { left.sort((a, b) => dist(a.poi.cx, a.poi.cz, at[0], at[1]) - dist(b.poi.cx, b.poi.cz, at[0], at[1])); const s = left.shift(); out.push(s.id); at = [s.poi.cx, s.poi.cz]; }
    return out;
  }
  grabGear() {
    const inv = G.save.data.inv;
    for (const [id, m, r] of [['rifle', 30, 240], ['shotgun', 6, 36], ['pistol', 12, 60]]) { inv.weapons[id] = inv.weapons[id] || { mag: m, reserve: 0 }; inv.weapons[id].reserve += r; inv.weapons[id].mag = m; }
    inv.armor = (inv.armor || 0) + 2;
    G.player.char.armor = 100;
    G.player.equip && G.player.equip('rifle');
    bus.emit('invChanged'); bus.emit('sound', 'reload'); G.save.dirty();
    G.ui.toast('🔫 Rifle, shotgun, ammo and two vests. Let\'s go');
    const J = this.job;
    J.stage = J.crew === 'bots' ? 'pickup' : 'drive';
    if (J.crew === 'bots') J.afterPickup = 'drive';
  }
  disguise(on) {
    const P = G.player, look = G.save.data.look, gov = this.job && this.job.kind === 'gov';
    const dl = Object.assign({}, look, { shirt: gov ? SUIT_SHIRT : STAFF_SHIRT, pants: gov ? SUIT_PANTS : STAFF_PANTS, hat: null, top: gov ? 'suit:1' : 'shirt:5', bottom: gov ? 'slacks:1' : 'slacks:2', shoes: 'loafers:0' });
    P.applyLook(on ? dl : look);
    if (G.net && G.net.connected) G.net.send({ t: 'look', look: on ? dl : look });
    if (this.job) this.job.disguised = on;
  }

  // ================================================================ per frame
  update(dt) {
    this.dt = dt;
    this.portalCd -= dt;
    this.portals();
    const J = this.job;
    if (this.level) this.animateBOH(dt);
    { const B = J && this.isHeist(J) && (J.kind === 'gov' ? this.gbh : this.boh); if (B) B.vaultDoor.tick(dt, this, J); }
    this.ids.update(dt, this.level); this.beacon.update(dt, spotOf(this)); this.panels.update(dt, this);
    if (this.reach && G.t - this.reach > 0.1) { this.reach = 0; G.player.char.pose.reach = 0; }
    if (!J) { this.hud.style.display = 'none'; return; }
    J.t += dt;
    const P = G.player, pc = P.char, v = pc.vehicle;
    // bot crew: waiting at their pickup spots
    if (J.crew === 'bots' && !J.member) this.updatePickups(dt);
    switch (J.stage) {
      case 'van': if (v === J.van) J.stage = J.crew === 'bots' ? 'pickup' : 'drive'; else if (J.van && J.van.destroyed) this.fail(J.kind === 'gov' ? 'The SUV got wrecked' : 'The QuickBuck van got wrecked'); break;
      case 'pickup': if (J.bots.every((b) => b.picked)) { J.stage = J.afterPickup; this.say('Everyone\'s in. Let\'s move.'); } break;
      case 'drive':
        if (J.kind === 'casino' && J.loud && this.onCasinoFloor()) this.startAssault();
        if (J.kind === 'casino' && !J.loud && J.van && J.van.destroyed && !J.member) this.fail('The QuickBuck van got wrecked');
        break;
      case 'escape': this.updateEscape(); break;
      case 'rob': this.updateSpree(dt); break;
      case 'home': this.updateHome(); break;
    }
    if (!this.job) return; // finished / failed this frame
    this.syncCrew(dt);
    if (J.vault === 'open' && !J.wasIn && this.level === this.vaultId() && inRect(this.lvl(this.level).pts.vaultRoom, pc.x, pc.z)) J.wasIn = true;
    if (this.isHeist(J) && this.level && this.level !== 'P1') this.updateInside(dt);
    if (!this.job) return;
    if (J.vault === 'open') this.updateVaultTimer(dt);
    this.updateRoute();
    this.updateHud();
  }

  // ---------------------------------------------- bot pickups
  updatePickups(dt) {
    const J = this.job, v = G.player.char.vehicle;
    for (const b of J.bots) {
      if (b.picked) continue;
      const c = b.char;
      if (J.stage !== 'pickup') continue;
      if (v && dist(v.x, v.z, c.x, c.z) < 11 && Math.abs(v.speed) < 3) {
        b.picked = true;
        G.crew.add('h_' + b.m.id, b.m.model, { char: c, gun: b.m.gun });
        if (J.disguised) { c.fits = fitsOf(J.kind === 'gov' ? { top: 'suit:1', bottom: 'slacks:1' } : { top: 'shirt:5', bottom: 'slacks:2' }); c.paint = J.kind === 'gov' ? SUIT_SHIRT : STAFF_SHIRT; c.paint2 = J.kind === 'gov' ? SUIT_PANTS : STAFF_PANTS; }
        c.pose.activity = null;
        G.ui.toast(`🧑‍🤝‍🧑 ${b.m.name} is in`);
        bus.emit('sound', 'door', c.x, c.z);
      }
    }
    void dt;
  }

  // ---------------------------------------------- portals: street ↔ P1 ↔ P2
  portals() {
    const C = this.casino, gate = C && C.garageGate, P = G.player, pc = P.char, v = pc.vehicle;
    if (!gate || this.portalCd > 0 || P.state !== 'alive') return;
    if (G.ride && G.ride.active) return; // a passenger goes wherever the driver goes (ride.js follows them)
    const px = v ? v.x : pc.x, pz = v ? v.z : pc.z;
    if (!this.level) {
      const r = { x0: Math.min(gate.a[0], gate.b[0]), x1: Math.max(gate.a[0], gate.b[0]), z0: Math.min(gate.a[1], gate.b[1]), z1: Math.max(gate.a[1], gate.b[1]) };
      if (inRect(r, px, pz)) {
        const fx = v ? Math.sin(v.yaw) : Math.sin(pc.yaw), fz = v ? Math.cos(v.yaw) : Math.cos(pc.yaw);
        const ox = Math.sin(gate.yaw), oz = Math.cos(gate.yaw);
        if (fx * ox + fz * oz < -0.2) this.goLevel('P1', 'fromStreet');
      }
      return;
    }
    if (!LEVELS[this.level]) return;
    const lv = this.boh.levels[this.level], pts = lv.pts;
    if (this.level === 'P1') {
      if (inRect(pts.exitZone, px, pz)) this.leaveBOH('street');
      else if (inRect(pts.downZone, px, pz)) { if (this.canGoDown()) this.goLevel('P2', 'fromP1'); }
    } else if (this.level === 'P2' && inRect(pts.upZone, px, pz)) this.goLevel('P1', 'fromP2');
  }
  canGoDown() {
    const J = this.job, v = G.player.char.vehicle;
    if (!J || J.kind !== 'casino') return false;
    if (J.loud) return true;
    return J.member || (v && v === J.van) || J.stage === 'inside' || J.stage === 'escape';
  }
  ensureBOH() {
    if (!this.boh) {
      this.boh = buildBOH(this.scene);
      const C = this.casino, a = C && (C.garageGate ? C.garageGate.out : [C.cx, C.cz]);
      if (a) for (const lv of Object.values(this.boh.levels)) lv.anchor = a; // where these floors are on the map (respawns)
    }
    return this.boh;
  }
  goLevel(id, from) {
    const P = G.player, pc = P.char, v = pc.vehicle, lv = this.lvl(id), J = this.job;
    const spot = lv.pts[from];
    if (!spot) return;
    if (J && v && v === J.van) J.vanLvl = id; // where the van is parked: a team life puts you back next to it
    bus.emit('sound', from === 'fromLobby' || from === 'fromFloor' ? 'elevator' : 'door', pc.x, pc.z);
    if (v) { v.x = spot.x; v.z = spot.z; v.y = 0; v.yaw = spot.yaw; v.vx = v.vz = 0; v.vy = 0; v.speed = 0; v.yawRate = 0; P.camYaw = spot.yaw; }
    else P.spawnAt(spot.x, spot.z, spot.yaw);
    this.setLevel(id);
  }
  // load a floor without moving you: goLevel above, or riding in a friend's car that just drove in / down a ramp
  setLevel(id) {
    const P = G.player, lv = this.lvl(id);
    G.ui.fade();
    this.showAll(id);
    const prev = this.level;
    this.level = id; this.portalCd = 1.2;
    P.interior = lv;
    G.minimap.clearRoute();
    G.ui.toast(`${GLEVELS[id] ? '🏛' : '🅿️'} ${lv.name}`, 1800);
    this.onLevel(id, prev);
  }
  // out of the casino / tower floors without moving you (respawning, a friend driving you back out to the street)
  dropLevel() {
    if (!this.level) return;
    this.showAll(null);
    this.level = null; this.portalCd = 2;
    G.player.interior = null;
    const J = this.job;
    if (this.isHeist(J) && (J.vault !== 'closed' || J.bag > 0) && J.stage !== 'home') J.stage = 'escape';
  }
  // the floor a network room key names ('P2 · Deliveries'): what a driver's state says they're in
  levelByName(name) {
    if (!name || typeof name !== 'string') return null;
    for (const L of [LEVELS, GLEVELS]) for (const k in L) if (L[k].label === name) return k;
    return null;
  }
  leaveBOH(where) {
    const P = G.player, pc = P.char, v = pc.vehicle, C = this.casino;
    if (this.job && v && v === this.job.van) this.job.vanLvl = null;
    this.showAll(null);
    this.level = null; this.portalCd = 2;
    P.interior = null;
    G.ui.fade();
    if (where === 'street') {
      const [x, z] = C.garageGate.out;
      if (v) { v.x = x; v.z = z; v.y = 0; v.yaw = C.yaw; v.vx = v.vz = 0; v.speed = 0; v.yawRate = 0; P.camYaw = C.yaw; } else P.spawnAt(x, z, C.yaw);
    } else if (where === 'lobby') P.spawnAt(C.parkElev[0] + Math.sin(C.yaw) * 1.4, C.parkElev[1] + Math.cos(C.yaw) * 1.4, C.yaw);
    else if (where === 'floor') P.spawnAt(C.staffDoor[0] + Math.sin(C.yaw) * 1.2, C.staffDoor[1] + Math.cos(C.yaw) * 1.2, C.yaw);
    else if (where === 'govfront') { const T = this.tower; P.spawnAt(T.entry[0] + Math.sin(T.yaw) * 3, T.entry[1] + Math.cos(T.yaw) * 3, T.yaw); }
    const J = this.job;
    if (this.isHeist(J) && (J.vault !== 'closed' || J.bag > 0) && J.stage !== 'home') { J.stage = 'escape'; }
  }
  onLevel(id, prev) {
    const J = this.job;
    void prev;
    if (J && J.kind === 'gov') {
      if (id === 'G1' && (J.stage === 'drive' || J.stage === 'assault')) {
        J.stage = 'inside';
        if (J.loud) { G.police.set(Math.max(G.police.stars, 3)); G.ui.bigText('HIT IT!', '#ff3b3b', 'Down to the vault, three floors'); bus.emit('sound', 'wanted'); this.net({ ev: 'assault' }); }
        else radio(this, 'G1');
      }
      if (!J.guardsUp) this.spawnGuards();
      if (J.loud) radio(this, 'loud'); else if (J.vault === 'closed') radio(this, id);
      return;
    }
    if (!J || J.kind !== 'casino') return;
    if (id !== 'P1' && J.vault === 'closed') { if (J.loud) radio(this, 'loud'); else radio(this, id); }
    if (id === 'P2' && J.stage === 'drive') J.stage = 'inside';
    if (id === 'B1' && J.stage === 'assault') J.stage = 'inside';
    if (!J.guardsUp && (id === 'P2' || id === 'B1')) this.spawnGuards();
  }
  onCasinoFloor() {
    const C = this.casino, pc = G.player.char;
    return C && C.floorRect && inRect(C.floorRect, pc.x, pc.z) && !pc.vehicle;
  }

  // ---------------------------------------------- guards + cameras
  spawnGuards() {
    const J = this.job;
    J.guardsUp = true;
    for (const id of J.kind === 'gov' ? ['G1', 'G2', 'GV'] : ['P2', 'B1', 'B2']) {
      const pts = this.lvl(id).pts;
      const list = pts.guards.slice();
      if (J.loud) { // loud: more of them, and they come armed
        const L = LEVELS[id] || GLEVELS[id];
        for (let i = 0; i < (id === 'B2' || id === 'GV' ? 3 : 2) + (J.kind === 'gov' ? 2 : 0); i++) list.push({ post: { x: L.ox + rand(-12, 12), z: L.oz + rand(-8, 8), yaw: rand(0, 6.28) } });
      }
      list.forEach((sp, k) => {
        const at = sp.path ? sp.path[0] : [sp.post.x, sp.post.z];
        const c = new Character('cop', at[0], at[1], sp.post ? sp.post.yaw : 0);
        Object.assign(c, { keep: true, noCash: true, health: J.kind === 'gov' ? 140 : 110, secGuard: true, level: id, gun: J.loud ? pick(J.kind === 'gov' ? ['smg', 'rifle', 'rifle'] : ['smg', 'pistol', 'rifle']) : 'pistol' });
        c.paint = [0.12, 0.12, 0.14]; c.paint2 = [0.12, 0.12, 0.14];
        c.brain = new SecBrain(this, c, sp);
        if (J.loud || J.exposed) c.hostile = true;
        G.npc.add(c); J.guards.push({ c, spec: sp, level: id, id: id + ':' + k });
      });
    }
    // guards the crew already took down before you got here
    for (const g of J.guards) if (J.downIds.has(g.id)) this.guardDown(g);
  }
  // a guard a crew member dealt with: down on this screen too (no shot, no alarm, just a body)
  guardDown(g) {
    g.synced = true;
    if (g.c.dead) return;
    g.c.health = 0; g.c.hostile = false; g.c.die(null, 'fist');
  }
  // online crews: the van's whereabouts (respawns) and guards that went down, both ways
  syncCrew(dt) {
    const J = this.job;
    if (J.crew !== 'online') return;
    for (const g of J.guards) if (g.c.dead && !g.synced) { g.synced = true; J.downIds.add(g.id); this.net({ ev: 'gdown', id: g.id }); }
    if (!J.member && J.van && (J.vanSendT = (J.vanSendT || 0) - dt) <= 0) {
      J.vanSendT = 1.5;
      const v = J.van;
      this.net({ ev: 'vanpos', x: Math.round(v.x * 10) / 10, z: Math.round(v.z * 10) / 10, yaw: Math.round(v.yaw * 100) / 100, lvl: J.vanLvl, gone: !!(v.destroyed || v.removed) });
    }
  }
  // ---------------------------------------------- team lives
  reviveHook() {
    const J = this.job;
    if (!J) return null;
    if (J.lives <= 0) { J.outOfLives = true; return null; }
    J.lives--;
    this.net({ ev: 'life', lives: J.lives });
    G.ui.toast(`🩹 ${J.lives ? `${J.lives} team ${J.lives === 1 ? 'life' : 'lives'} left` : 'That was the last team life'}`, 3500);
    return { go: () => this.reviveAtVan() };
  }
  // back on your feet outside the van: wherever it's parked (the delivery bay under the casino included), or by the
  // warehouse if it's gone (and on a Store Spree, where there is no van)
  reviveAtVan() {
    const J = this.job, P = G.player;
    if (!J) return;
    const v = J.van, w = J.wh;
    let spot = null;
    if (v && !v.destroyed && !v.removed && (J.vanLvl || v.x < 4500)) { const [x, z] = v.doorPos(1); spot = { x, z, yaw: v.yaw, lvl: J.vanLvl }; }
    else if (!v && J.vanPos && !J.vanPos.gone && (J.vanPos.lvl || J.vanPos.x < 4500)) { const p = J.vanPos, o = 1.9; spot = { x: p.x + Math.cos(p.yaw) * o, z: p.z - Math.sin(p.yaw) * o, yaw: p.yaw, lvl: p.lvl }; }
    if (!spot) spot = { x: w.vanSpot[0] + Math.sin((w.yaw || 0) + Math.PI / 2) * 2.5, z: w.vanSpot[1] + Math.cos((w.yaw || 0) + Math.PI / 2) * 2.5, yaw: w.yaw || 0, lvl: null };
    if (spot.lvl && (LEVELS[spot.lvl] || GLEVELS[spot.lvl])) {
      P.spawnAt(spot.x, spot.z, spot.yaw);
      if (this.level !== spot.lvl) this.setLevel(spot.lvl);
    } else {
      P.leaveInteriors();
      P.spawnAt(spot.x, spot.z, spot.yaw);
    }
    G.ui.fade();
    if (J.startStars !== undefined && (J.loud || J.exposed)) G.police.set(Math.max(G.police.stars, 2));
    G.ui.bigText('BACK IN', '#ffd23f', `${J.lives} team ${J.lives === 1 ? 'life' : 'lives'} left`);
  }
  removeGuards() { const J = this.job; if (!J) return; for (const g of J.guards) G.npc.remove(g.c); J.guards = []; J.guardsUp = false; }
  sees(ox, oy, oz, yaw, range, half, tx, ty, tz) {
    const dx = tx - ox, dz = tz - oz, d = Math.hypot(dx, dz);
    if (d > range) return false;
    if (d > 1.2 && Math.abs(angDiff(Math.atan2(dx, dz), yaw)) > half) return false;
    const dy = ty - oy, l = Math.hypot(dx, dy, dz);
    return G.city.raycast(ox, oy, oz, dx / l, dy / l, dz / l, l) >= l - 0.5;
  }
  // what about you would make a guard look twice?
  suspicious() {
    const J = this.job, P = G.player, pc = P.char, lv = this.lvl(this.level), pts = lv.pts;
    if (pc.vehicle) return null; // nobody looks twice at a delivery van
    if (!J.disguised) return J.kind === 'gov' ? 'You\'re not in a suit' : 'You\'re not in uniform';
    if (P.isGun()) return 'Gun out';
    if (Math.hypot(pc.vx, pc.vz) > 4.6) return 'Running';
    if (this.level === 'P2' && lv.pts.restricted && inRect(lv.pts.restricted, pc.x, pc.z) && !J.checked.A) return 'Staff only';
    // (cameras only flag the obvious stuff above; a guard also notices you at the vault)
    if (pts.consoles && J.vault === 'closed' && G.input.held.use && pts.consoles.some((c) => dist(pc.x, pc.z, c[0], c[1]) < 1.6)) return '!Messing with the vault';
    if (pts.vaultRoom && J.vault === 'open' && inRect(pts.vaultRoom, pc.x, pc.z)) return '!In the vault';
    if (J.busy === 'vent') return '!Opening a vent';
    if (J.busy === 'lock') return '!Picking a lock';
    if (pts.secure && pts.secure.some((r) => inRect(r, pc.x, pc.z)) && !(pts.secureNeeds && J.checked[pts.secureNeeds])) return '!No clearance for this area';
    return null;
  }
  expose(why) {
    const J = this.job;
    if (!this.isHeist(J) || J.exposed) return;
    J.exposed = true; J.loud = true; J.sus = 1;
    for (const g of J.guards) if (!g.c.dead) g.c.hostile = true;
    G.ui.bigText('EXPOSED!', '#ff3b3b', why + ' · the alarm is going off');
    bus.emit('sound', 'wanted');
    G.police.set(Math.max(G.police.stars, 3));
    radio(this, 'caught');
    this.net({ ev: 'expose', why });
  }
  updateInside(dt) {
    const J = this.job, P = G.player, pc = P.char, lv = this.lvl(this.level), pts = lv.pts;
    if (this.level === 'P1') return;
    if (G.cutscene.active) return; // (a guard has your card in his hand)
    if (J.kind === 'gov' && !J.loud) { const L = lv.L; if (this.level === 'G2' && pc.x > L.ox + 3) radio(this, 'G2b'); if (this.level === 'GV') { if (pc.z < L.oz + 15 && pc.x < L.ox + 23) radio(this, 'GVb'); else if (pc.z < L.oz + 19 && pc.x > L.ox + 34) radio(this, 'laser'); } }
    if (this.level === 'B2' && !J.loud && J.checked.C && J.vault === 'closed' && pc.z < lv.L.oz + 15.8) radio(this, 'B2c');
    // the laser grid on the vault level: be out of it while it's on
    if (pts.lasers && !J.loud) {
      const L = pts.lasers, on = (J.t % (L.on + L.off)) < L.on;
      if (on && inRect(L.zone, pc.x, pc.z)) this.expose('You tripped a laser');
    }
    // being watched
    if (!J.loud) {
      const why = this.suspicious();
      let seen = 0;
      const guardOnly = why && why[0] === '!';
      if (why) {
        for (const g of J.guards) {
          if (g.level !== this.level || g.c.dead) continue;
          if (this.sees(g.c.x, g.c.y + 1.6, g.c.z, g.c.yaw, 15, 0.95, pc.x, pc.y + 1.2, pc.z)) seen = Math.max(seen, 1 - dist(g.c.x, g.c.z, pc.x, pc.z) / 22);
        }
        if (!guardOnly) for (const cam of pts.cams || []) {
          const yaw = cam.yaw + Math.sin(J.t * 0.5 + cam.x) * cam.sweep;
          if (this.sees(cam.x, cam.y, cam.z, yaw, 20, 0.55, pc.x, pc.y + 1.2, pc.z)) seen = Math.max(seen, 0.45);
        }
      }
      if (seen > 0) { J.sus = Math.min(1, J.sus + dt * (0.45 + seen * 0.6)); J.susWhy = guardOnly ? why.slice(1) : why; }
      else J.sus = Math.max(0, J.sus - dt * 0.12);
      if (J.sus > 0.35) radio(this, 'eyes');
      if (J.sus >= 1) this.expose(J.susWhy || 'Somebody noticed');
    }
    // bots on B2: one takes the other console, the rest wait; after opening they loot
    if (this.level === 'B2' && J.crew === 'bots') this.botsOnB2(dt);
    if (this.level === 'GV' && J.crew === 'bots') this.botsOnGV(dt);
  }

  // ---------------------------------------------- the vault
  promptVault(pts) {
    const J = this.job, P = G.player, pc = P.char;
    const ci = pts.consoles.findIndex((c) => dist(pc.x, pc.z, c[0], c[1]) < 1.4);
    if (ci >= 0) {
      if (J.vault === 'closed') {
        
        const held = G.input.held.use, k = pts.consoles[ci];
        G.places.setPrompt(this.consoleText(ci, held), null, [k[0] + 0.95, 1.2, k[1] - 1.1]);
        if (held) { this.holdConsole(ci); this.reach = G.t; pc.pose.reach = 0.5; pc.yaw += angDiff(Math.PI, pc.yaw) * Math.min(1, (this.dt || 1 / 60) * 10); } else { J.clipT = 0; J.sync = 0; }
        return;
      }
      if (J.vault === 'open') { if (this.canShut()) this.promptShut([pts.consoles[ci][0] + 0.95, 1.2, pts.consoles[ci][1] - 1.1]); return; }
    }
    if (J.vault !== 'open' || this.site().vaultDoor.busy) return;
    // on your way out: shut it right there, at the door
    const D = pts.vaultDoor, half = J.kind === 'gov' ? 4.6 : 2.9;
    if (this.canShut() && Math.abs(pc.x - D.x) < half + 0.6 && pc.z > D.z + 0.7 && pc.z < D.z + 4.4) { this.promptShut([D.x, 1.5, D.z + 0.5]); return; }
    const t = pts.loot.find((k) => !J.looted.has(k.i) && dist(pc.x, pc.z, k.x, k.z) < (k.reach || 1.9));
    if (!t) return;
    if (J.bag >= this.bagCap()) { G.places.setPrompt('Your bag is full', null); return; }
    const held = G.input.held.use;
    G.places.setPrompt(held ? `Grabbing the ${t.kind}… ${Math.round((J.lootT || 0) / LOOT_TIME * 100)}%` : `Hold E: grab the ${t.kind} (${fmtMoney(t.value)})`, null);
    if (held) {
      J.lootT = (J.lootT || 0) + (this.dt || 1 / 60);
      if (J.lootT >= LOOT_TIME) { J.lootT = 0; this.takeLoot(t, 'me'); this.net({ ev: 'loot', i: t.i }); }
    } else J.lootT = 0;
  }
  // you can't shut it by accident: you've been in, you've taken something (or there's nothing left), and it's a hold that
  // only counts once you've let go of the button since you got here
  canShut() { const J = this.job; return !!J && J.vault === 'open' && !!J.wasIn && (!!J.took || J.looted.size >= this.lvl(this.vaultId()).pts.loot.length) && !this.site().vaultDoor.busy; }
  promptShut(at) {
    const J = this.job, who = this.anyoneInVault(), b = who && J.bots.find((x) => x.m.name === who), pc = G.player.char, held = G.input.held.use;
    if (G.t - (J.shutAt || -9) > 0.3) J.shutArm = false; J.shutAt = G.t; if (!held) J.shutArm = true; const on = held && J.shutArm && !who; J.shutK = on ? (J.shutK || 0) + (this.dt || 1 / 60) / SHUT_HOLD : 0;
    if (on) { this.reach = G.t; pc.pose.reach = 0.5; if (J.shutK >= 1) { J.shutK = 0; this.closeVault(true); return; } }
    if (!who) G.places.setPrompt(on ? 'Holding. The door is about to shut' : 'Hold E: shut the vault door', null, at);
    else if (b && !J.recall) G.places.setPrompt(`Call ${who} out first`, () => { J.recall = true; G.ui.toast(`${who}: Coming!`); }, at);
    else G.places.setPrompt(`Wait for ${who} to come out`, null, at);
  }
  consoleText(ci, held) {
    const J = this.job, me = ci + 1, other = 2 - ci;
    if (alone(J)) {
      if (relayOn(J)) return J.relay.i === ci ? `The relay is on. Go to panel ${other}` : held ? 'Holding. The door is opening' : `Hold E: panel ${me}`;
      return held ? 'Holding. The relay is clipping on' : `Hold E: clip your relay on panel ${me}`;
    }
    if (held) return J.sync > 0 ? 'Holding. The door is opening' : `Holding panel ${me}`;
    return `Hold E: panel ${me}`;
  }
  holdConsole(ci) {
    const J = this.job, now = Date.now(), dt = this.dt || 1 / 60;
    J.holdAt = now; J.holdI = ci;
    if (!J.holdSent || now - J.holdSent > 250) { J.holdSent = now; this.net({ ev: 'hold', c: ci }); }
    if (alone(J)) {
      if (relayOn(J)) { if (J.relay.i !== ci) { J.sync += dt; J.relay.t = Math.max(J.relay.t, J.t - RELAY + 1); if (J.sync > 0.8) this.openVault(); } } // (it doesn't run out on you while you're holding)
      else { J.clipT = (J.clipT || 0) + dt; if (J.clipT > 1.2) { J.relay = { i: ci, t: J.t }; J.clipT = 0; G.ui.bigText('RELAY ON', '#3dff8b', `Now hold panel ${2 - ci}. You have ${RELAY} seconds`); bus.emit('sound', 'ping'); G.pad.shake(0.7, 0.5, 0.12); } }
      return;
    }
    if (J.crew === 'bots') {
      const other = this.lvl(this.vaultId()).pts.consoles[1 - ci];
      const helper = J.bots.find((b) => b.picked && b.char && !b.char.dead && dist(b.char.x, b.char.z, other[0], other[1]) < 1.2);
      if (helper) { J.sync += dt; if (J.sync >= 3) this.openVault(); } else J.sync = 0;
      return;
    }
    // online: someone else must be holding the other one right now
    if (now - J.remoteHold[1 - ci] < 700) { J.sync += dt; if (J.sync > 0.4) { this.openVault(); this.net({ ev: 'open' }); } }
  }
  openVault() {
    const J = this.job;
    if (!J || J.vault !== 'closed') return;
    J.vault = 'open'; J.vaultT = J.kind === 'gov' ? GOV_VAULT_TIME : VAULT_TIME; J.sync = 0; // (the door takes it from here, and the clock starts when it's open)
    this.ensureLootMeshes();
    const c = G.player.char, door = this.site().vaultDoor, id = this.vaultId();
    if (!J.loud && this.level === id && inRect(front(this.lvl(id).pts), c.x, c.z) && G.player.state === 'alive' && !G.cutscene.active) G.cutscene.play('vault', function* () { yield* door.film(this); }, (skipped) => { if (skipped) door.finish(); }, { mouse: true });
  }
  vaultOpened() {
    const J = this.job; if (!J || J.vault !== 'open') return;
    G.ui.bigText('VAULT OPEN', '#3dff8b', J.loud ? `SWAT comes in ${fmtT(J.vaultT)}, unless you shut the door again` : `Shut the door again within ${fmtT(J.vaultT)}, or the alarm goes off`); G.pad.shake(1, 0.6, 0.3);
    radio(this, 'open');
    if (J.crew === 'bots') for (const b of J.bots) if (b.picked) { b.task = null; b.navKey = null; G.crew.release('h_' + b.m.id); }
  }
  closeVault(byMe) {
    const J = this.job;
    if (!J || J.vault !== 'open' || (byMe && !this.canShut())) return;
    J.vault = 'done';
    if (byMe) this.net({ ev: 'close' });
    J.stage = 'escape';
  }
  vaultShut() { // (the slam)
    const J = this.job; if (!J || J.vault !== 'done') return;
    if (!J.loud) { G.ui.bigText('DOOR SHUT', '#3dff8b', 'No alarm. Walk out the way you came in'); radio(this, 'out'); }
    else G.ui.bigText('DOOR SHUT', '#3dff8b', 'No SWAT. Now get out of here');
  }
  anyoneInVault() {
    const J = this.job, r = this.lvl(this.vaultId()).pts.vaultRoom, pc = G.player.char;
    if (inRect(r, pc.x, pc.z)) return 'you';
    const b = J.bots.find((x) => x.picked && x.char && !x.char.dead && inRect(r, x.char.x, x.char.z)); if (b) return b.m.name;
    for (const [id, name] of J.mates) { const q = G.net && G.net.remotes.get(id); if (q && q.char && !q.char.dead && inRect(r, q.char.x, q.char.z)) return name || 'A friend'; }
    return null;
  }
  updateVaultTimer(dt) {
    const J = this.job; if (this.site().vaultDoor.busy) return;
    J.vaultT -= dt;
    if (J.vaultT > 0) return;
    J.vault = 'late';
    if (!J.loud) this.expose('The vault door was still open when the time ran out');
    else { G.ui.bigText('REINFORCEMENTS', '#ff3b3b', 'The vault stayed open. SWAT is coming down the stairs'); this.spawnSwat(); }
    G.police.set(Math.max(G.police.stars, 4));
    J.stage = 'escape';
  }
  spawnSwat() {
    const J = this.job, vid = this.vaultId(), pts = this.lvl(vid).pts;
    for (let i = 0; i < (J.kind === 'gov' ? 8 : 6); i++) {
      const c = new Character('swat', pts.swat[0] + rand(-2, 2), pts.swat[1] + rand(-2, 2), -Math.PI / 2);
      Object.assign(c, { keep: true, noCash: true, health: 140, secGuard: true, level: vid, gun: 'rifle', hostile: true });
      c.brain = new SecBrain(this, c, { post: { x: c.x, z: c.z, yaw: -Math.PI / 2 } });
      G.npc.add(c); J.guards.push({ c, spec: c.brain.spec, level: vid });
    }
  }
  takeLoot(t, who) {
    const J = this.job;
    if (J.looted.has(t.i)) return;
    J.looted.add(t.i);
    if (this.lootMeshes && this.lootMeshes[t.i]) this.lootMeshes[t.i].visible = false;
    if (who === 'me') {
      const got = Math.min(t.value, this.bagCap() - J.bag);
      J.bag += got; J.took = true;
      G.ui.toast(`💰 +${fmtMoney(got)} ${t.kind} · bag ${fmtMoney(J.bag)} / ${fmtMoney(this.bagCap())}`);
      bus.emit('sound', 'cash');
    }
  }
  ensureLootMeshes() {
    if (this.lootMeshes && this.lootFor === this.vaultId()) { this.lootMeshes.forEach((m, i) => { m.visible = !this.job.looted.has(i); }); return; }
    if (this.lootMeshes) for (const m of this.lootMeshes) this.scene.remove(m);
    this.lootFor = this.vaultId();
    const pts = this.lvl(this.vaultId()).pts, gov = this.job.kind === 'gov';
    const geo = {};
    const mk = (kind) => {
      if (geo[kind]) return geo[kind];
      const b = new GeoBuilder();
      // money in banded bricks, bars with bevels, brilliants on cushions, bonds in ribbon, drives in foam
      const brick = (x, y, z, a, c = 0x5f9a63) => FN.at(b, x, y, z, a, () => { FN.rbox(b, -0.24, 0, -0.55, 0.24, 0.24, 0.55, 0.015, c); for (let k = 0; k < 4; k++) b.boxMM(-0.243, 0.05 + k * 0.055, -0.553, 0.243, 0.058 + k * 0.055, 0.553, 0x3f6f45); for (const q of [-0.3, 0.25]) b.boxMM(-0.245, -0.002, q, 0.245, 0.245, q + 0.12, 0xf2ead6); });
      const bar = (x, y, z, a) => FN.at(b, x, y, z, a, () => { const w = 0.2, l = 0.42, h = 0.14, t = 0.05, q = (p1, p2, p3, p4, c) => b.quad(p1, p2, p3, p4, c, F.METAL), A = [[-w, 0, -l], [w, 0, -l], [w, 0, l], [-w, 0, l]], T = [[-w + t, h, -l + t], [w - t, h, -l + t], [w - t, h, l - t], [-w + t, h, l - t]]; q(T[3], T[2], T[1], T[0], 0xffd75a); q(A[3], A[2], T[2], T[3], 0xe0a92a); q(A[1], A[0], T[0], T[1], 0xe0a92a); q(A[2], A[1], T[1], T[2], 0xc98f1c); q(A[0], A[3], T[3], T[0], 0xc98f1c); b.boxMM(-0.09, h, -0.2, 0.09, h + 0.004, 0.2, 0xd49a20, F.METAL); });
      const gem = (x, y, z, r, c) => { const n = 8; for (let k = 0; k < n; k++) { const a0 = k / n * Math.PI * 2, a1 = (k + 1) / n * Math.PI * 2, p = (a, q, h) => [x + Math.cos(a) * r * q, y + h * r, z + Math.sin(a) * r * q]; b.tri(p(a0, 1, 0.9), p(a1, 1, 0.9), [x, y, z], k % 2 ? c : 0xffffff, F.EMIT); b.quad(p(a1, 1, 0.9), p(a0, 1, 0.9), p(a0, 0.6, 1.25), p(a1, 0.6, 1.25), k % 2 ? 0xffffff : c, F.EMIT); b.tri([x, y + 1.25 * r, z], p(a1, 0.6, 1.25), p(a0, 0.6, 1.25), c, F.EMIT); } };
      if (kind === 'cash') { for (let l = 0; l < 3; l++) for (let i = 0; i < 6; i++) { if (l === 2 && (i === 0 || i === 5)) continue; brick(((i % 3) - 1) * 0.56 + l * 0.02, 0.35 + l * 0.25, (((i / 3) | 0) - 0.5) * 1.2, (i * 7 % 3 - 1) * 0.05, (i + l) % 4 ? 0x5f9a63 : 0x6fa873); } }
      else if (kind === 'gold' && gov) { for (let l = 0; l < 4; l++) for (let i = 0; i < 12 - l * 2; i++) { const n = 6 - l; bar(((i % n) - (n - 1) / 2) * 0.46, 0.3 + l * 0.142, (((i / n) | 0) - 0.5) * 1.0, 0); } }
      else if (kind === 'gold') { for (let l = 0; l < 3; l++) for (let i = 0; i < 5 - l; i++) for (const z of [-0.46, 0.46]) bar((i - (4 - l) / 2) * 0.46, 0.85 + l * 0.142, z, 0); }
      else if (kind === 'bonds') { for (let i = 0; i < 6; i++) { const x = ((i % 3) - 1) * 0.72, z = ((i / 3) | 0) * 0.82 - 0.41, h = 0.14 + (i * 5 % 3) * 0.06; FN.at(b, x, 0.85, z, (i % 3 - 1) * 0.08, () => { FN.rbox(b, -0.28, 0, -0.34, 0.28, h, 0.34, 0.01, 0xf0e6cc); b.boxMM(-0.24, h, -0.3, 0.24, h + 0.004, 0.3, 0x3a6b4a); b.boxMM(-0.2, h + 0.004, -0.26, 0.2, h + 0.008, 0.26, 0xf4ecd8); b.cyl(0, h + 0.004, 0.12, 0.07, 0.01, 16, 0xc9a03a, F.METAL); b.boxMM(-0.285, 0, -0.04, 0.285, h + 0.01, 0.04, 0xa3202f, F.CLOTH); }); } }
      else if (kind === 'drives') { FN.rbox(b, -0.8, 1.0, -0.5, 0.8, 1.1, 0.5, 0.02, 0x24262e); for (let i = 0; i < 8; i++) { const x = ((i % 4) - 1.5) * 0.36, z = ((i / 4) | 0) * 0.44 - 0.22; FN.rbox(b, x - 0.13, 1.1, z - 0.17, x + 0.13, 1.18, z + 0.17, 0.015, 0xb4b9c0, F.METAL); b.boxMM(x - 0.09, 1.18, z - 0.1, x + 0.09, 1.184, z + 0.04, 0x1f3a5a); b.boxMM(x - 0.09, 1.18, z + 0.08, x - 0.02, 1.186, z + 0.11, i % 3 ? 0x38e6ff : 0xff5a5a, F.EMIT); } }
      else { FN.rbox(b, -0.86, 1.02, -0.46, 0.86, 1.08, 0.46, 0.03, 0x3a2438, F.CLOTH); for (let i = 0; i < 14; i++) gem(((i % 7) - 3) * 0.23, 1.09, ((i / 7) | 0) * 0.42 - 0.21, i === 3 ? 0.12 : 0.055 + (i % 3) * 0.014, [0xbfe6ff, 0xd8ecff, 0xffc8e6][i % 3]); }
      return (geo[kind] = b.build());
    };
    this.lootMeshes = pts.loot.map((t) => { const m = new THREE.Mesh(mk(t.kind), MAT.lite); m.position.set(t.x, 0, t.z); this.scene.add(m); m.visible = !this.job.looted.has(t.i); return m; });
  }
  // bots walk in straight lines, so on B2 they go room by room through the doorways:
  // east hall (by the stairs) → checkpoint C gate → west hall → antechamber → vault
  navB2(b, tx, tz, yaw) {
    const L = LEVELS.B2, room = (x, z) => { const lx = x - L.ox, lz = z - L.oz; return lz > 18 ? (lx > 20 ? 0 : 1) : lz < -6 ? 3 : 2; };
    const DOORS = [[[21.8, 23], [18.4, 23]], [[0, 19.8], [0, 16]], [[0, -2.6], [0, -7.8]]]; // [side of the lower room, side of the higher room]
    const c = b.char, from = room(c.x, c.z), to = room(tx, tz);
    let at = [tx, tz];
    if (from !== to) {
      const up = to > from, d = up ? from : from - 1;
      const near = DOORS[d][up ? 0 : 1], far = DOORS[d][up ? 1 : 0];
      const nw = [L.ox + near[0], L.oz + near[1]], fw = [L.ox + far[0], L.oz + far[1]];
      if (dist(c.x, c.z, nw[0], nw[1]) < 1.0) b.through = d;
      at = b.through === d ? fw : nw; if (d === 2 && up && c.x < L.ox - 2 && c.z < L.oz - 3.2) at = [L.ox - 7.4, L.oz - 2.4]; // (round the open door)
    } else b.through = null;
    const key = at[0].toFixed(1) + at[1].toFixed(1);
    if (b.navKey !== key) { b.navKey = key; G.crew.hold('h_' + b.m.id, at, yaw, null); }
  }
  // the vault level of the Government Tower is open-plan: the crew slips in beside you and works straight lines
  botsOnGV(dt) {
    const J = this.job, pts = this.gbh.levels.GV.pts, pc = G.player.char, sp = (J.lineupDef && J.lineupDef.speed) || 1;
    const bots = J.bots.filter((b) => b.picked && b.char && !b.char.dead);
    const ante = pts.secure[1];
    if (J.vault === 'closed' && bots.length && inRect(ante, pc.x, pc.z)) {
      const mine = pts.consoles.findIndex((c) => dist(pc.x, pc.z, c[0], c[1]) < 3);
      const want = mine >= 0 ? 1 - mine : 1, b = bots[0], spot = pts.consoles[want];
      if (!inRect(ante, b.char.x, b.char.z) || dist(b.char.x, b.char.z, pc.x, pc.z) > 30) { b.char.x = pc.x + 1; b.char.z = pc.z + 1; b.char.vx = b.char.vz = 0; }
      if (b.navKey !== 'c' + want) { b.navKey = 'c' + want; G.crew.hold('h_' + b.m.id, spot, Math.PI, null); }
      return;
    }
    if (J.vault !== 'open' || this.site().vaultDoor.busy) return;
    if (J.recall) { for (const b of bots) if (b.task !== 'done') { b.task = 'done'; b.navKey = null; b.tray = undefined; G.crew.release('h_' + b.m.id); } return; }
    for (const b of bots) {
      if (b.bag >= GOV_BOT_BAG) { if (b.task !== 'done') { b.task = 'done'; b.navKey = null; G.crew.release('h_' + b.m.id); } continue; }
      let t = b.tray !== undefined ? pts.loot[b.tray] : null;
      if (!t || J.looted.has(t.i)) {
        t = pts.loot.filter((k) => !J.looted.has(k.i) && !bots.some((o) => o !== b && o.tray === k.i)).sort((x, y) => dist(x.x, x.z, b.char.x, b.char.z) - dist(y.x, y.z, b.char.x, b.char.z))[0];
        if (!t) { if (b.task !== 'done') { b.task = 'done'; b.navKey = null; G.crew.release('h_' + b.m.id); } continue; }
        b.tray = t.i; b.lt = 0; b.task = 'loot';
        if (!inRect(pts.vaultRoom, b.char.x, b.char.z) && !inRect(ante, b.char.x, b.char.z)) { b.char.x = pts.vaultDoor.x; b.char.z = pts.vaultDoor.z + 2; }
      }
      const key = 'l' + t.i;
      if (b.navKey !== key) { b.navKey = key; G.crew.hold('h_' + b.m.id, [t.x + 1.4, t.z + 1.6], 0, null); }
      if (dist(b.char.x, b.char.z, t.x + 1.4, t.z + 1.6) < 1.1) {
        b.lt += dt * sp;
        b.char.pose.reach = 0.5 + Math.sin(J.t * 8) * 0.3;
        if (b.lt >= LOOT_TIME) { b.bag += Math.min(t.value, GOV_BOT_BAG - b.bag); this.takeLoot(t, 'bot'); G.ui.toast(`💰 ${b.m.name} bagged the ${t.kind}`); b.tray = undefined; }
      }
    }
  }
  botsOnB2(dt) {
    const J = this.job, pts = this.boh.levels.B2.pts, pc = G.player.char, sp = (J.lineupDef && J.lineupDef.speed) || 1;
    const bots = J.bots.filter((b) => b.picked && b.char && !b.char.dead);
    if (J.vault === 'closed' && (J.loud || J.checked.C) && bots.length) {
      // the first one takes whichever console you're not at
      const mine = pts.consoles.findIndex((c) => dist(pc.x, pc.z, c[0], c[1]) < 3);
      const want = mine >= 0 ? 1 - mine : (dist(pc.x, pc.z, pts.consoles[0][0], pts.consoles[0][1]) < dist(pc.x, pc.z, pts.consoles[1][0], pts.consoles[1][1]) ? 1 : 0);
      const b = bots[0];
      b.task = 'c' + want;
      this.navB2(b, pts.consoles[want][0], pts.consoles[want][1], Math.PI);
      return;
    }
    if (J.vault !== 'open' || this.site().vaultDoor.busy) return;
    if (J.recall) { for (const b of bots) if (b.task !== 'done') { b.task = 'done'; b.navKey = null; b.tray = undefined; G.crew.release('h_' + b.m.id); } return; }
    for (const b of bots) {
      if (b.bag >= BOT_BAG) { if (b.task !== 'done') { b.task = 'done'; b.navKey = null; G.crew.release('h_' + b.m.id); } continue; }
      let t = b.tray !== undefined ? pts.loot[b.tray] : null;
      if (!t || J.looted.has(t.i)) {
        t = pts.loot.filter((k) => !J.looted.has(k.i) && !bots.some((o) => o !== b && o.tray === k.i)).sort((x, y) => dist(x.x, x.z, b.char.x, b.char.z) - dist(y.x, y.z, b.char.x, b.char.z))[0];
        if (!t) { if (b.task !== 'done') { b.task = 'done'; b.navKey = null; G.crew.release('h_' + b.m.id); } continue; }
        b.tray = t.i; b.lt = 0; b.task = 'loot';
      }
      this.navB2(b, t.x + 1.2, t.z + 1.2, 0);
      if (dist(b.char.x, b.char.z, t.x + 1.2, t.z + 1.2) < 1.0) {
        b.lt += dt * sp;
        b.char.pose.reach = 0.5 + Math.sin(J.t * 8) * 0.3;
        if (b.lt >= LOOT_TIME) { b.bag += Math.min(t.value, BOT_BAG - b.bag); this.takeLoot(t, 'bot'); G.ui.toast(`💰 ${b.m.name} bagged the ${t.kind}`); b.tray = undefined; }
      }
    }
  }

  // ---------------------------------------------- loud: the casino floor
  startAssault() {
    const J = this.job, C = this.casino;
    if (J.stage !== 'drive') return;
    J.stage = 'assault';
    G.police.set(Math.max(G.police.stars, 3));
    G.ui.bigText('HIT IT!', '#ff3b3b', 'Get to the STAFF ONLY door at the back of the casino floor');
    bus.emit('sound', 'wanted');
    const r = C.floorRect;
    for (let i = 0; i < 6; i++) {
      const c = new Character('cop', rand(r.x0 + 4, r.x1 - 4), rand(r.z0 + 4, r.z1 - 4), rand(0, 6.28));
      Object.assign(c, { keep: true, noCash: true, health: 100, secGuard: true, level: 'floor', gun: pick(['smg', 'pistol']), hostile: true });
      c.paint = [0.12, 0.12, 0.14]; c.paint2 = [0.12, 0.12, 0.14];
      c.brain = new SecBrain(this, c, { post: { x: c.x, z: c.z, yaw: c.yaw } });
      G.npc.add(c); J.guards.push({ c, spec: c.brain.spec, level: 'floor', id: 'floor:' + i });
    }
    this.net({ ev: 'assault' });
  }

  // ---------------------------------------------- getting home
  updateEscape() {
    const J = this.job, pc = G.player.char;
    if (this.level) return;
    if (this.isHeist(J)) { J.stage = 'home'; const home = J.wh.base ? 'the base' : 'the warehouse'; this.say(G.police.stars ? `We're out! Lose the cops, then back to ${home}.` : `Clean getaway. Back to ${home}.`); }
    void pc;
  }
  updateHome() {
    const J = this.job, pc = G.player.char, v = pc.vehicle, w = J.wh;
    if (this.level) return;
    const px = v ? v.x : pc.x, pz = v ? v.z : pc.z;
    const near = dist(px, pz, w.vanSpot[0], w.vanSpot[1]) < 14 || dist(px, pz, w.walkDoor[0], w.walkDoor[1]) < 10 || inRect(w.rect, px, pz);
    if (!near) return;
    if (G.police.stars > 0) { if (!J.saidCops) { J.saidCops = true; G.ui.toast(`🚨 Lose the cops before you lead them to ${J.wh.base ? 'the base' : 'the warehouse'}`); } return; }
    this.finish();
  }
  // ---------------------------------------------- Store Spree
  updateSpree(dt) {
    const J = this.job;
    if (J.crew === 'bots' && !J.member && !J.bots.every((b) => b.picked)) return;
    J.spreeT = (J.spreeT || 0) + dt;
    if (J.storeI >= J.stores.length) { J.stage = 'home'; this.say(`That's all ${SPREE_N}! ${G.police.stars ? 'Lose the heat, then' : 'Now'} back to the warehouse.`); }
  }
  onRobbed(s) {
    const J = this.job;
    if (!J || J.kind !== 'spree' || J.stage !== 'rob') return;
    const id = J.stores[J.storeI];
    if (s.id !== id) return;
    this.advanceSpree(s, true);
  }
  advanceSpree(s, mine) {
    const J = this.job;
    J.storeI++;
    const [a, b] = [300, 900];
    J.spreeSum += mine ? (s && s.lastLoot) || Math.round((a + b) / 2) : 0;
    G.ui.toast(`🛒 ${J.storeI}/${SPREE_N} hit${J.storeI < SPREE_N ? '. Next one!' : ''}`);
    if (mine) this.net({ ev: 'robbed', id: s.id });
  }

  // ---------------------------------------------- payday
  finish() {
    const J = this.job, d = G.save.data;
    let total = 0, lines = [];
    if (this.isHeist(J)) {
      const botBags = J.bots.reduce((a, b) => a + b.bag, 0);
      total = J.bag + botBags;
      if (!J.exposed && !J.loud && J.vault === 'done' && total > 0) { const bonus = Math.round(total * 0.1); total += bonus; lines.push(`Ghost bonus (never seen, door shut) +${fmtMoney(bonus)}`); }
    } else {
      const done = J.storeI;
      const bonus = done * 4000 + (J.spreeT < SPREE_TIME ? 6000 : 0);
      total = bonus;
      lines.push(`${done} stores hit${J.spreeT < SPREE_TIME ? ' inside 8 minutes' : ''}`);
    }
    let cuts = 0;
    if (J.crew === 'bots' && J.lineupDef) { cuts = Math.round(total * J.lineupDef.cut * J.bots.length); lines.push(`${J.lineupDef.name}: ${J.bots.map((b) => b.m.name).join(', ')} take ${fmtMoney(cuts)}`); }
    const keys = J.kind === 'casino' && !J.member && total > 0 && this.loaned(J.wh.id); // the first one out of the loaned warehouse: half is his, the place is yours
    if (keys) { const q = Math.round((total - cuts) / 2); cuts += q; lines.push(`Qubebe keeps half: ${fmtMoney(q)}. The ${J.wh.name} is yours now`); }
    const mine = Math.max(0, total - cuts);
    if (mine > 0) { G.save.addMoney(mine); if (G.qb) G.qb.log(mine, 'Heist payout', JOBS[J.kind]); }
    d.stats.heists = (d.stats.heists || 0) + 1;
    bus.emit('heistDone', J.kind);
    d.stats.heistTake = (d.stats.heistTake || 0) + mine;
    G.save.dirty();
    bus.emit('sound', 'passed');
    G.ui.bigText('HEIST COMPLETE', '#3dff8b', `Your cut: ${fmtMoney(mine)}`);
    this.say(`${JOBS[J.kind]}: ${this.isHeist(J) ? `took ${fmtMoney(total)}` : `${J.storeI} stores`}. ${lines.join(' · ')}. Your cut: ${fmtMoney(mine)}`);
    this.net({ ev: 'done', take: mine });
    if (keys && G.qubebe) G.qubebe.handOver(J.wh);
    G.ui.dialog(`<h2>Payday</h2><p><b>${escapeHtml(JOBS[J.kind])}</b>${this.isHeist(J) ? ` (${J.approach === 'loud' || J.exposed ? 'Loud' : 'Stealthy'})` : ''}</p>
      ${this.isHeist(J) ? `<p>Your bag: <b>${fmtMoney(J.bag)}</b>${J.bots.length ? ` · crew bags: <b>${fmtMoney(J.bots.reduce((a, b) => a + b.bag, 0))}</b>` : ''}</p>` : ''}
      ${lines.map((l) => `<p class="muted">${escapeHtml(l)}</p>`).join('')}<h3>Your cut: ${fmtMoney(mine)}</h3>`, null);
    this.end();
  }
  fail(why, quiet, team) {
    const J = this.job;
    if (!J) return;
    if (!quiet) { G.ui.bigText('HEIST FAILED', '#ff3b3b', why); bus.emit('sound', 'failed'); }
    else G.ui.toast('🗂️ ' + why);
    this.say(why + '. We walk away with nothing this time.');
    this.net({ ev: 'fail', why, team: !!team }); // team: out of lives, so it's over for everyone, not just the leader's call
    this.end();
  }
  end() {
    const J = this.job;
    if (!J) return;
    this.removeGuards();
    for (const b of J.bots) { G.crew.remove('h_' + b.m.id, true); G.npc.remove(b.char); }
    if (J.disguised) this.disguise(false);
    if (J.van && !J.van.removed) { J.van.keep = false; J.van.heist = false; }
    if (this.boh) this.boh.vaultDoor.reset();
    if (this.gbh) { this.gbh.vaultDoor.reset(); this.gbh.fireCol.on = true; }
    if (this.lootMeshes) for (const m of this.lootMeshes) m.visible = false;
    this.lootMeshes && this.lootMeshes.forEach((m) => this.scene.remove(m));
    this.lootMeshes = null;
    this.job = null;
    this.hud.style.display = 'none';
    G.minimap.clearRoute();
  }

  // ================================================================ online crews
  net(m) {
    const J = this.job;
    if (!G.net || !G.net.connected || !J || J.crew !== 'online') return;
    G.net.send(Object.assign({ t: 'heist', lead: J.leader }, m));
  }
  // ---------------------------------------------- the pre-heist lobby (online crews)
  lookOf(id) {
    if (id === (G.net && G.net.myId)) return G.save.data.look;
    const r = G.net && G.net.remotes && G.net.remotes.get(id);
    return (r && r.look) || null;
  }
  lobbyState(host, leaderId, leaderName, plan, whName, members) {
    return Object.assign(this.lobbyInfoOf(host, leaderId, leaderName, plan, whName, members), { max: CREW4.includes(plan.kind) ? 4 : 8 });
  }
  lobbyInfoOf(host, leaderId, leaderName, plan, whName, members) {
    const casino = plan.kind === 'casino', gov = plan.kind === 'gov';
    if (plan.kind === 'mil' && G.milops) return Object.assign({ host, leaderId, leaderName, plan, whName, members }, G.milops.lobbyInfo(plan));
    if (plan.kind === 'island' && G.islandRaid) return Object.assign({ host, leaderId, leaderName, plan, whName, members }, G.islandRaid.lobbyInfo(plan));
    if (plan.kind === 'van' && G.secVan) return Object.assign({ host, leaderId, leaderName, plan, whName, members }, G.secVan.lobbyInfo(plan));
    if (plan.kind === 'bunker' && G.bunker) return Object.assign({ host, leaderId, leaderName, plan, whName, members }, G.bunker.lobbyInfo(plan));
    if (plan.kind === 'mia' && G.miaheist) return Object.assign({ host, leaderId, leaderName, plan, whName, members }, G.miaheist.lobbyInfo(plan));
    if (plan.kind === 'eotr' && G.endRoad) return Object.assign({ host, leaderId, leaderName, plan, whName, members }, G.endRoad.lobbyInfo(plan));
    return {
      host, leaderId, leaderName, plan, whName, members,
      title: JOBS[plan.kind], sub: casino || gov ? (plan.approach === 'loud' ? 'Loud' : 'Stealthy') : `${SPREE_N} stores`,
      target: casino ? 'The Flamingo Casino vault (B2)' : gov ? 'The Government Tower vault' : `${SPREE_N} stores in a row`,
      approach: casino || gov ? (plan.approach === 'loud' ? 'Loud: guns out, straight down' : 'Stealthy: blend in, stay unseen') : 'In, out, next one',
      take: casino ? 'Up to ~$1,000,000' : gov ? 'Up to ~$3,000,000' : '$16,000 + whatever the tills hold',
      theme: gov ? { board: 0x12305a, line: 0x5fb0ff, title: JOBS[plan.kind] } : casino ? { board: 0x3a0f2a, line: 0xff5fb4, title: JOBS[plan.kind] } : { board: 0x123a24, line: 0x5fff9a, title: JOBS[plan.kind] },
    };
  }
  hostLobby(w, plan) {
    const me = G.net.myId, name = G.save.data.name || 'You';
    this.host = { w, plan: Object.assign({}, plan, { crew: 'online' }), members: [{ id: me, name, look: G.save.data.look }] };
    if (plan.kind === 'spree' && !this.host.plan.stores) this.host.plan.stores = this.pickStores(w);
    this.invitedOut.clear();
    this.showHostLobby();
  }
  showHostLobby() {
    const H = this.host;
    this.lobby.show(this.lobbyState(true, G.net.myId, G.save.data.name || 'You', H.plan, H.w.name, H.members));
  }
  hostBroadcast() {
    const H = this.host;
    for (const m of H.members) if (m.id !== G.net.myId) G.net.send({ t: 'heist', to: m.id, ev: 'lobby', lead: G.net.myId, plan: H.plan, wh: H.w.id, name: G.save.data.name || 'Host', members: H.members.map((x) => ({ id: x.id, name: x.name })) });
  }
  lobbyAction(act, v) {
    const H = this.host;
    switch (act) {
      case 'invite': case 'inviteall': {
        if (!H) break;
        const ids = act === 'invite' ? [v] : G.net.remoteList().map((p) => p.id).filter((id) => !H.members.some((m) => m.id === id));
        const ups = H.w.base && G.bases ? G.bases.ups(H.w.id) : null;
        for (const id of ids) { G.net.send({ t: 'heist', to: id, ev: 'invite', lead: G.net.myId, plan: H.plan, wh: H.w.id, ups, name: G.save.data.name || 'A friend' }); this.invitedOut.add(id); }
        G.ui.toast(`📨 Invite${ids.length > 1 ? 's' : ''} sent`);
        this.showHostLobby();
        break;
      }
      case 'open': if (H && G.coop) { G.coop.setOpen(!G.coop.open); this.showHostLobby(); } break;
      case 'start': {
        if (!H) break;
        if (H.plan.kind === 'mil' || CREW4.includes(H.plan.kind)) H.plan.mates = H.members.map((m) => m.id); // the crew keeps each other in step
        for (const m of H.members) if (m.id !== G.net.myId) G.net.send({ t: 'heist', to: m.id, ev: 'go', lead: G.net.myId, plan: H.plan, wh: H.w.id, name: G.save.data.name || 'Host' });
        this.lobby.close();
        this.host = null;
        this.start(H.w, H.plan);
        if (this.job) for (const m of H.members) if (m.id !== G.net.myId) this.job.mates.set(m.id, m.name);
        break;
      }
      case 'cancel':
        if (H) for (const m of H.members) if (m.id !== G.net.myId) G.net.send({ t: 'heist', to: m.id, ev: 'disband', lead: G.net.myId });
        if (H) for (const id of this.invitedOut) G.net.send({ t: 'heist', to: id, ev: 'disband', lead: G.net.myId });
        this.host = null; this.invitedOut.clear(); this.lobby.close();
        break;
      case 'leave':
        if (this.member) G.net.send({ t: 'heist', to: this.member.leader, ev: 'leave', lead: this.member.leader });
        this.member = null; this.lobby.close();
        break;
    }
  }
  lobbyMax() { return this.host && CREW4.includes(this.host.plan.kind) ? 4 : 8; }
  // the Jobs app's "Join" button
  acceptInvite(leaderId) {
    const inv = this.invites.get(leaderId);
    if (!inv || this.job || this.host || !G.net || !G.net.connected) return;
    this.invites.delete(leaderId);
    this.member = { leader: leaderId, name: inv.name, plan: inv.plan, wh: inv.wh };
    G.net.send({ t: 'heist', to: leaderId, ev: 'accept', lead: leaderId, name: G.save.data.name || 'Friend', look: G.save.data.look });
    if (G.phone.open) G.phone.toggle(false);
    this.moveToHQ(leaderId, inv.name, inv.wh, inv.ups);
    const w = this.whById(inv.wh) || { name: 'their HQ' };
    this.lobby.show(this.lobbyState(false, leaderId, inv.name, inv.plan, w.name, [{ id: leaderId, name: inv.name, look: this.lookOf(leaderId) }, { id: G.net.myId, name: G.save.data.name || 'You', look: G.save.data.look }]));
  }
  declineInvite(leaderId) { this.invites.delete(leaderId); }
  // joining someone's lobby puts you in their warehouse / their copy of the base, so the job starts there
  moveToHQ(leaderId, leaderName, whId, ups) {
    const w = this.whById(whId), P = G.player, pc = P.char;
    if (!w || w.office) return; // office jobs start wherever you are
    if (G.ride && G.ride.active) G.ride.drop();
    if (pc.vehicle) P.exitVehicle(false);
    P.activity = null; P.aiming = false;
    this.dropLevel();
    if (G.homes && G.homes.at) G.homes.leaveAll();
    if (G.garage && G.garage.interior) G.garage.close();
    G.ui.fade();
    if (w.base && G.bases) { G.bases.visit(G.bases.byId(w.id), { owner: leaderId, name: leaderName || 'Host', ups: Array.isArray(ups) ? ups : [] }); return; }
    if (G.bases) G.bases.exitQuiet();
    P.interior = null;
    if (w.board) P.spawnAt(w.board[0] + rand(-1, 1), w.board[1] + rand(-0.6, 0.6), w.yaw || 0);
  }
  lobbyNet(m) {
    const from = m.from, me = G.net && G.net.myId;
    switch (m.ev) {
      case 'askin': { // quick join from the Online tab: an open lobby answers with an invite that lets them straight in
        const H = this.host;
        if (H && G.coop && G.coop.open && !H.members.some((x) => x.id === from) && H.members.length < this.lobbyMax()) {
          const ups = H.w.base && G.bases ? G.bases.ups(H.w.id) : null;
          this.invitedOut.add(from); G.net.send({ t: 'heist', to: from, ev: 'invite', auto: 1, lead: me, plan: H.plan, wh: H.w.id, ups });
        } else G.net.send({ t: 'coop', to: from, ev: 'no' });
        return true;
      }
      case 'invite': {
        if (this.job) return true;
        if (m.auto && this.askedIn && this.askedIn.id === from && Date.now() - this.askedIn.t < 9000) {
          this.askedIn = null; if (G.coop) G.coop.asked = null;
          if (G.minimap.isOpen) G.minimap.closeFull();
          this.invites.set(from, { leader: from, name: m.name || 'A friend', plan: m.plan, wh: m.wh, ups: m.ups || null, t: Date.now() });
          this.acceptInvite(from); return true;
        }
        this.invites.set(from, { leader: from, name: m.name || 'A friend', plan: m.plan, wh: m.wh, ups: m.ups || null, t: Date.now() });
        const title = (JOBS[m.plan.kind] || 'A job') + (m.plan.kind === 'casino' || m.plan.kind === 'gov' || m.plan.kind === 'island' || m.plan.kind === 'bunker' ? (m.plan.approach === 'loud' ? ' (Loud)' : ' (Stealthy)') : '');
        G.ui.toast(`📨 ${m.name || 'A friend'} invited you to ${title}. Open Jobs to join`, 5000, 'missions');
        bus.emit('sound', 'ping');
        G.phone.updateBadge && G.phone.updateBadge();
        if (G.phone.open && G.phone.app === 'missions') G.phone.render();
        return true;
      }
      case 'accept': {
        const H = this.host;
        if (!H || m.lead !== me) return true;
        if (!H.members.some((x) => x.id === from) && H.members.length < (CREW4.includes(H.plan.kind) ? 4 : 8)) H.members.push({ id: from, name: m.name || 'Friend', look: m.look || this.lookOf(from) });
        this.showHostLobby(); this.hostBroadcast();
        G.ui.toast(`🦹 ${m.name || 'A friend'} joined the lobby`);
        return true;
      }
      case 'leave': {
        const H = this.host;
        if (!H) return true;
        H.members = H.members.filter((x) => x.id !== from);
        this.invitedOut.delete(from);
        this.showHostLobby(); this.hostBroadcast();
        return true;
      }
      case 'lobby': {
        const M = this.member;
        if (!M || M.leader !== from) return true;
        M.plan = m.plan; M.wh = m.wh;
        const w = this.whById(m.wh) || { name: 'their HQ' };
        this.lobby.show(this.lobbyState(false, from, m.name || M.name, m.plan, w.name, m.members.map((x) => ({ id: x.id, name: x.name, look: this.lookOf(x.id) }))));
        return true;
      }
      case 'disband': {
        this.invites.delete(from);
        if (this.member && this.member.leader === from) { this.member = null; this.lobby.close(); G.ui.toast('🦹 The host called the heist off'); }
        G.phone.updateBadge && G.phone.updateBadge();
        return true;
      }
      case 'go': {
        this.invites.delete(from);
        const M = this.member;
        if (!M || M.leader !== from || this.job) return true;
        this.lobby.close(); this.member = null;
        const w = this.whById(m.wh);
        if (!w) return true;
        this.start(w, Object.assign({ crew: 'online' }, m.plan), { leader: from, name: m.name });
        if (this.job && m.plan.kind !== 'mil' && !CREW4.includes(m.plan.kind)) { this.job.mates.set(from, m.name || 'Host'); this.net({ ev: 'join', name: G.save.data.name || 'Friend' }); if (m.plan.approach === 'loud' && m.plan.kind !== 'spree') this.grabGear(); }
        return true;
      }
    }
    return false;
  }
  onNet(m) {
    const J = this.job, from = m.from;
    if (m.ev === 'isle') { if (G.islandRaid) G.islandRaid.onNet(m); return; } // Island Raid crews
    if (m.ev === 'svan') { if (G.secVan) G.secVan.onNet(m); return; }       // Security Van crews
    if (m.ev === 'xmia') { if (G.miaheist) G.miaheist.onNet(m); return; }   // MIA Infiltration crews
    if (m.ev === 'bunk') { if (G.bunker) G.bunker.onNet(m); return; }
    if (m.ev === 'eotr') { if (G.endRoad) G.endRoad.onNet(m); return; }         // End of the Road crews       // Bunker Raid crews
    if (typeof m.ev === 'string' && m.ev[0] === 'm' && m.ev !== 'members' && G.milops && G.milops.onNet(m)) return; // Military Ops crews
    if (this.lobbyNet(m)) return;
    if (!J || J.crew !== 'online' || (m.lead && J.leader && m.lead !== J.leader)) return;
    switch (m.ev) {
      case 'join': J.mates.set(from, m.name || 'Friend'); G.ui.toast(`🦹 ${m.name || 'A friend'} joined the crew`); break;
      case 'hold': if (m.c === 0 || m.c === 1) { J.remoteHold[m.c] = Date.now(); (J.holdBy = J.holdBy || [])[m.c] = from; } break;
      case 'open': this.openVault(); break;
      case 'close': this.closeVault(false); break;
      case 'loot': { const t = this.lvl(this.vaultId()).pts.loot[m.i]; if (t) this.takeLoot(t, 'them'); break; }
      case 'expose': if (this.isHeist(J) && !J.exposed) { this.expose(m.why || 'Your crew got spotted'); } break;
      case 'assault': if (this.isHeist(J) && J.loud && J.stage === 'drive') J.stage = 'assault'; break;
      case 'robbed': if (J.kind === 'spree' && J.stage === 'rob' && J.stores[J.storeI] === m.id) this.advanceSpree(null, false); break;
      case 'done': G.ui.toast(`💰 ${J.mates.get(from) || 'A crew member'} made it back with ${fmtMoney(m.take || 0)}`); break;
      case 'fail': if (from === (J.boss || J.leader) || m.team) this.fail(m.why || 'The leader called it off'); break;
      case 'life': if (typeof m.lives === 'number' && m.lives < J.lives) { J.lives = Math.max(0, m.lives | 0); G.ui.toast(`🩹 ${J.mates.get(from) || 'A crew member'} went down · ${J.lives} team ${J.lives === 1 ? 'life' : 'lives'} left`, 3500); } break;
      case 'vanpos': if (J.member && typeof m.x === 'number') J.vanPos = { x: m.x, z: m.z, yaw: m.yaw || 0, lvl: typeof m.lvl === 'string' ? m.lvl : null, gone: !!m.gone }; break;
      case 'gdown': if (typeof m.id === 'string') { J.downIds.add(m.id); const g = J.guards.find((x) => x.id === m.id); if (g) this.guardDown(g); } break;
    }
  }

  // ================================================================ objective, route, HUD
  objective() {
    const J = this.job, C = this.casino, pts = this.level ? this.lvl(this.level).pts : null, T = this.tower;
    const w = J.wh, g = C && C.garageGate, home = w.base ? 'the base' : 'the warehouse';
    if (J.kind === 'gov') return this.govObjective(J, pts, T, home);
    const gateMid = g ? [(g.a[0] + g.b[0]) / 2, (g.a[1] + g.b[1]) / 2] : null;
    switch (J.stage) {
      case 'van': return { t: 'Get in the QuickBuck van outside the warehouse', at: J.van ? [J.van.x, J.van.z] : null, label: 'QuickBuck van' };
      case 'gear': return { t: 'Grab the gear from the lockers in the warehouse', at: w.locker, label: 'Gun lockers' };
      case 'pickup': { const b = J.bots.find((x) => !x.picked); return b ? { t: `Pick up ${b.m.name} (${J.bots.filter((x) => x.picked).length}/${J.bots.length})`, at: [b.char.x, b.char.z], label: b.m.name } : { t: 'Everyone\'s in' }; }
      case 'drive':
        if (J.kind === 'casino' && J.loud) return { t: 'Get to the Flamingo Casino and walk in the front doors', at: [C.doorX, C.doorZ], label: 'Flamingo Casino' };
        if (this.level === 'P1') return { t: J.member ? 'Take the ramp down to P2 (deliveries) at the far end' : 'Drive down the ramp to P2 (deliveries) at the far end' };
        return { t: J.member ? 'Get into the Flamingo Casino parking (ramp right of the front doors)' : 'Drive the van into the Flamingo Casino parking (ramp right of the front doors)', at: gateMid, label: 'Casino parking' };
      case 'assault': return { t: 'Fight your way to the STAFF ONLY door at the back of the casino floor', at: C.staffDoor, label: 'STAFF ONLY' };
      case 'inside': case 'escape': {
        if (J.kind !== 'casino') break;
        const vault = J.vault;
        if (vault === 'open') return this.openGoal('B2');
        if (vault === 'done' || vault === 'late' || J.stage === 'escape') {
          if (!this.level) return { t: 'Get away' };
          if (this.level === 'B2') return { t: 'Back up the stairs to B1' + (J.loud || J.exposed ? '' : ' (mind the lasers)') };
          if (this.level === 'B1') return { t: J.loud ? 'Out through the staff door (↑ casino floor) or up to the garage' : 'Back up to P2 and the van' };
          if (this.level === 'P2') return { t: J.loud ? 'Out up the ramp' : 'Get in the van and drive up the ramp' };
          return { t: 'Out to the street (exit ramp)' };
        }
        if (this.level === 'P1') return { t: 'Down the ramp to P2' };
        if (this.level === 'P2') return { t: J.loud || J.checked.A ? 'Take the staff stairs down to B1 (behind the security booth)' : (G.player.char.vehicle ? 'Park in the yellow delivery bay and get out' : 'Walk onto the yellow pad: the guard checks your ID') };
        if (this.level === 'B1') return { t: J.loud || J.checked.B ? 'Find the stairs down to the vault (B2) at the end of the east hall' : 'Second ID check: walk onto the yellow pad in the corridor' };
        if (this.level === 'B2') return { t: J.loud || J.checked.C ? (!J.loud && G.player.char.z > LEVELS.B2.oz + 16 ? 'Lasers in front of the vault: wait until they go dark, then walk through' : this.panelGoal()) : 'Last ID check: walk onto the yellow pad by the vault desk' };
        return { t: 'Get back down to the vault' };
      }
      case 'rob': {
        if (J.crew === 'bots' && !J.member && !J.bots.every((b) => b.picked)) break;
        const s = G.places.shops.find((x) => x.id === J.stores[J.storeI]);
        return s ? { t: `Rob ${s.name} (${J.storeI + 1}/${SPREE_N}): aim at the cashier`, at: [s.poi.doorX, s.poi.doorZ], label: s.name } : { t: 'Next store' };
      }
      case 'home': return { t: G.police.stars ? `Lose the cops, then get back to ${home}` : `Get back to ${w.name}`, at: w.vanSpot, label: w.name };
    }
    void pts;
    return { t: '' };
  }
  // the two panels, and the door that has to be shut again
  panelGoal() { const J = this.job; if (alone(J)) return relayOn(J) ? `Hold panel ${2 - J.relay.i} before the relay runs out` : 'Clip your relay on one of the two panels beside the vault door'; return 'Hold both panels beside the vault door at the same time'; }
  openGoal(id) { const J = this.job, c = G.player.char; if (this.level !== id) return { t: 'The vault is still open! Go back and shut the door' }; return { t: inRect(this.lvl(id).pts.vaultRoom, c.x, c.z) && J.bag < this.bagCap() ? 'Fill your bag, get out and shut the vault door' : J.bag > 0 ? 'Shut the vault door behind you' : 'Into the vault. Fill your bag, then shut the door behind you' }; }
  govObjective(J, pts, T, home) {
    const L = this.level;
    switch (J.stage) {
      case 'van': return { t: J.vanDown ? 'Get in the black SUV by the lift (friends: F to ride along), then take the lift up' : 'Get in the black SUV', at: J.van ? [J.van.x, J.van.z] : null, label: 'Black SUV' };
      case 'gear': return { t: 'Grab the gear from the lockers in the conference room', at: null };
      case 'pickup': { const b = J.bots.find((x) => !x.picked); return b ? { t: `Pick up ${b.m.name} (${J.bots.filter((x) => x.picked).length}/${J.bots.length})`, at: [b.char.x, b.char.z], label: b.m.name } : { t: 'Everyone\'s in' }; }
      case 'drive': case 'assault':
        if (G.bases && G.bases.at && G.bases.at.id === J.wh.id) return { t: J.member ? 'Ride along in the SUV (F) and up the lift' : 'Drive the SUV onto the lift and take it up', at: null };
        return { t: J.loud ? 'Get to the Government Tower and storm the front doors' : 'Get to the Government Tower and walk in the front doors', at: T.entry, label: 'Government Tower' };
      case 'home': return { t: G.police.stars ? `Lose the cops, then get back to ${home}` : `Get back to ${J.wh.name}`, at: J.wh.vanSpot, label: J.wh.name };
    }
    if (J.vault === 'open') return this.openGoal('GV');
    if (J.vault !== 'closed' || J.stage === 'escape') {
      if (!L) return { t: 'Get away' };
      return { t: L === 'GV' ? 'Back up the stairs to G2, the way you came' : L === 'G2' ? 'Back to the stairs down to the lobby (west side)' : 'Out the front doors' };
    }
    if (!L) return { t: 'Back into the Government Tower' };
    if (L === 'G1') return { t: J.loud || J.checked.A ? 'Staff stairs in the far corner of the elevator hall, up to G2' : 'Walk onto the yellow pad: the guard checks your ID' };
    if (L === 'G2') return { t: J.loud ? 'Through the check and down the vault stairs (east wall)' : (G.player.char.x > GLEVELS.G2.ox + 0.5 ? 'You are past the check. Take the vault stairs on the east wall' : 'Your ID does not open the red check. Go around it: unscrew the restroom vent, or pick the fire-escape door') };
    if (L === 'GV') {
      const inAnte = pts && pts.secure && G.player.char.z < GLEVELS.GV.oz + 16;
      if (!J.loud && !inAnte) return { t: 'Your ID does not open the vault check. Take the vent by the stairs, or the laser corridor: walk through while the lasers are dark' };
      return { t: this.panelGoal() };
    }
    return { t: '' };
  }
  updateRoute() {
    const o = this.objective(), J = this.job;
    J.obj = o;
    if (this.level || !o.at) { if (J.routed) { G.minimap.clearRoute(); J.routed = null; } return; }
    const key = o.label + Math.round(o.at[0] / 8) + ',' + Math.round(o.at[1] / 8);
    if (J.routed !== key) { J.routed = key; G.minimap.setRoute(o.at[0], o.at[1], o.label || 'Heist'); }
  }
  updateHud() {
    const J = this.job, o = J.obj || { t: '' };
    this.hud.style.display = 'block';
    const sus = !J.loud && this.isHeist(J) && this.level && this.level !== 'P1';
    const near = J.nearDeep && G.t - J.nearDeep < 0.4;
    this.hud.innerHTML = `<div class="hh-t">${ico('mask')} ${escapeHtml(JOBS[J.kind])}${this.isHeist(J) ? ` · ${J.loud || J.exposed ? 'Loud' : 'Stealthy'}` : ''}${this.level ? ` · ${this.level}` : ''}</div>
      <div class="hh-o">${escapeHtml(noKeys(o.t))}</div>
      ${J.vault === 'open' && !this.panels.on ? `<div class="hh-v${J.vaultT < 30 ? ' hot' : ''}">DOOR OPEN ${fmtT(J.vaultT)}</div>` : ''}
      ${this.isHeist(J) && (J.bag || J.vault === 'open') ? `<div class="hh-b">${ico('cash')} ${fmtMoney(J.bag)} / ${fmtMoney(this.bagCap())}${J.bots.length ? ` · crew ${fmtMoney(J.bots.reduce((a, b) => a + b.bag, 0))}` : ''}</div>` : ''}
      ${J.kind === 'spree' && J.stage === 'rob' ? `<div class="hh-b">${ico('clock')} ${fmtT(SPREE_TIME - (J.spreeT || 0))}</div>` : ''}
      ${sus ? `<div class="hh-s"><span>${ico('eye')}</span><i><b style="width:${Math.round(J.sus * 100)}%"></b></i>${J.sus > 0.05 && J.susWhy ? `<small>${escapeHtml(J.susWhy)}</small>` : ''}</div>` : ''}
      ${near ? `<div class="hh-c bad">${ico('x')} Your ID does not open this check. Go around it</div>` : ''}
      <div class="hh-l">${Array.from({ length: TEAM_LIVES }, (_, i) => `<u${i < J.lives ? ' class="on"' : ''}></u>`).join('')} <small>team lives</small></div>
      ${J.mates.size ? `<div class="hh-m">Crew: ${[...J.mates.values()].map(escapeHtml).join(', ')}</div>` : ''}`;
  }

  // ================================================================ the underground, animated
  animateBOH(dt) {
    const boh = this.boh, J = this.job;
    if (GLEVELS[this.level]) {
      const gbh = this.gbh;
      if (this.level === 'GV') {
        const L = gbh.levels.GV.pts.lasers, t = J ? J.t : G.t;
        gbh.lasers.visible = !(J && J.loud) && (t % (L.on + L.off)) < L.on;
        if (J && J.vault !== 'closed' && (!this.lootMeshes || this.lootFor !== 'GV')) this.ensureLootMeshes();
      }
      if (this.level === 'G2') gbh.fireDoor.visible = gbh.fireCol.on;
      return;
    }
    if (this.level === 'B2') {
      if (J && J.vault !== 'closed' && (!this.lootMeshes || this.lootFor !== 'B2')) this.ensureLootMeshes();
      const L = boh.levels.B2.pts.lasers; boh.lasers.visible = !(J && J.loud) && ((J ? J.t : G.t) % (L.on + L.off)) < L.on;
    }
    if (this.level === 'P1') {
      const up = this.canGoDown();
      boh.barrierCol.on = !up;
      boh.barrier.rotation.z += ((up ? 1.4 : 0) - boh.barrier.rotation.z) * Math.min(1, dt * 3);
    }
  }
}

export { WAREHOUSES };
void levelAt; void clamp;
