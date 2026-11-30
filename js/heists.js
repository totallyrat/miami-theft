// Heists. Buy a Warehouse (Zamazama Estates → Warehouses) and plan jobs at the board inside.
//  * The Flamingo Casino Heist, two floors under the casino's delivery garage. Two approaches:
//      Stealthy: casino staff uniforms + a QuickBuck van. Drive into the casino parking, down to P2 (deliveries),
//                then walk through three security checks (stand on the pad, keep your gun away, don't run)
//                down to the vault on B2. Two people press the consoles together, then you have 2 minutes:
//                get out and close the door in time and no alarm ever goes off.
//      Loud:     big guns from the lockers, in through the front doors, shoot your way through the casino,
//                the STAFF ONLY door and two floors of security. Reinforcements arrive when the 2 minutes are up.
//  * Store Spree: hit four stores in a row with your crew, then get back to the warehouse.
// Crews: solo (quickest to set up), a bot crew (several line-ups; you pick everyone up first) or your
// online friends (everyone in the session can join, nobody gets a fixed role).
import * as THREE from './three.js';
import { G, bus, dist, clamp, rand, pick, angDiff, fmtMoney, escapeHtml } from './game.js';
import { Character } from './characters.js';
import { GeoBuilder, F } from './models.js';
import { MAT } from './render.js';
import { WAREHOUSES } from './map.js';
import { LEVELS, levelAt, buildBOH, showLevel } from './casinobh.js';

const BAG = 350000, BOT_BAG = 300000, VAULT_TIME = 120, CHECK_TIME = 2.5, LOOT_TIME = 2.6, SPREE_N = 4, SPREE_TIME = 480;
const STAFF_SHIRT = [0.95, 0.95, 0.97], STAFF_PANTS = [0.07, 0.07, 0.09];

export const LINEUPS = [
  { id: 'pros', name: 'The Professionals', icon: '🎩', desc: 'Best shots, fastest hands. They take the biggest cut.', cut: 0.12, speed: 1.35,
    members: [{ id: 'viktor', name: 'Viktor', model: 'crew', gun: 'rifle', at: [-640, -300] }, { id: 'sasha', name: 'Sasha', model: 'female', gun: 'smg', at: [-130, 140] }, { id: 'dom', name: 'Dom', model: 'gangster', gun: 'shotgun', at: [790, 110] }] },
  { id: 'street', name: 'Street Crew', icon: '🧢', desc: 'Two hungry kids from Allapattah. Cheap, a bit slow with the bags.', cut: 0.06, speed: 0.8,
    members: [{ id: 'tico', name: 'Lil Tico', model: 'homie1', gun: 'pistol', at: [-1000, -430] }, { id: 'ramona', name: 'Ramona', model: 'female', gun: 'smg', at: [-780, 360] }] },
  { id: 'reba', name: "Reba's People", icon: '💎', desc: 'Knuckles and Pixel, on loan from Reba McReba. Solid all round.', cut: 0.09, speed: 1.0,
    members: [{ id: 'knuckles', name: 'Knuckles', model: 'crew', gun: 'shotgun', at: [470, 380] }, { id: 'pixel', name: 'Pixel', model: 'homie3', gun: 'pistol', at: [-300, -650] }] },
];
const JOBS = { casino: 'The Flamingo Casino Heist', spree: 'Store Spree' };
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
    this.job = null;
    this.boh = null; this.level = null;
    this.portalCd = 0;
    this.hud = document.createElement('div'); this.hud.id = 'heisthud'; this.hud.style.display = 'none';
    document.getElementById('hud').appendChild(this.hud);
    G.phone.ensureThread('heist', 'Heist Crew', '🦹', '#ff2fa0');
    bus.on('playerWasted', () => this.job && this.fail('You got wasted'));
    bus.on('playerBusted', () => this.job && this.fail('You got busted'));
    bus.on('robbed', (s) => this.onRobbed(s));
    bus.on('gunshot', (c, x, z, w) => { const J = this.job; if (J && w !== 'fist' && c === G.player.char && this.level && !J.loud && !J.exposed && this.level !== 'P1') this.expose('Shots fired'); });
    this.v3 = new THREE.Vector3();
  }
  get active() { return !!this.job; }
  owned() { return (G.save.data.warehouses || []).map((id) => this.whs.find((w) => w.id === id)).filter(Boolean); }
  whById(id) { return this.whs.find((w) => w.id === id); }
  say(text, link, from) { G.phone.message('heist', text, link, from || 'Crew'); }

  // ================================================================ prompts (called from places.update)
  prompt() {
    const P = G.player, pc = P.char, v = pc.vehicle, J = this.job;
    if (!v) {
      for (const w of this.whs) {
        if (!w.board) continue;
        if (dist(pc.x, pc.z, w.board[0], w.board[1]) < 2.2) {
          if ((G.save.data.warehouses || []).includes(w.id)) G.places.setPrompt(J ? '🗂️ Heist board: cancel the job' : '🗂️ Heist board: plan a job', () => (J ? this.confirmCancel() : this.openBoard(w)));
          else G.places.setPrompt(`🗂️ ${w.name} is for sale: Zamazama Estates → Warehouses (${fmtMoney(w.price)})`, null);
        }
        if (J && J.stage === 'gear' && J.wh === w && dist(pc.x, pc.z, w.locker[0], w.locker[1]) < 2.2) G.places.setPrompt('🔫 Grab the gear (rifle, shotgun, armor)', () => this.grabGear());
      }
      const C = this.casino;
      if (C && C.parkElev && dist(pc.x, pc.z, C.parkElev[0], C.parkElev[1]) < 2.2 && pc.y < 3) G.places.setPrompt('Elevator ↓ Parking (P1)', () => this.goLevel('P1', 'fromLobby'));
      if (C && C.staffDoor && dist(pc.x, pc.z, C.staffDoor[0], C.staffDoor[1]) < 2.2 && pc.y < 3) {
        if (J && J.kind === 'casino' && J.loud && J.stage !== 'drive') G.places.setPrompt('🚪 STAFF ONLY: down to the security floor (B1)', () => this.goLevel('B1', 'fromFloor'));
        else G.places.setPrompt('🚪 STAFF ONLY (locked)', null);
      }
    }
    if (this.level) this.promptBOH();
  }
  promptBOH() {
    const P = G.player, pc = P.char, J = this.job, lv = this.boh.levels[this.level], pts = lv.pts;
    if (pc.vehicle) return;
    const near = (p, r = 2) => p && dist(pc.x, pc.z, p[0], p[1]) < r;
    const heist = J && J.kind === 'casino';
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

  // ================================================================ the planning board
  openBoard(w) {
    const st = this.plan || (this.plan = { kind: 'casino', approach: 'stealth', crew: 'solo', lineup: 'pros' });
    const net = G.net && G.net.connected, others = net ? G.net.remoteList() : [];
    const why = G.police.stars > 0 ? 'Lose the cops first' : G.missions && G.missions.active ? 'Finish your job first' : (G.races && G.races.active) || (G.airRaces && G.airRaces.active) ? 'You are in a race' : null;
    const opt = (key, val, label, sub, dis) => `<button class="hb-o${st[key] === val ? ' on' : ''}" data-k="${key}" data-v="${val}" ${dis ? 'disabled' : ''}><b>${label}</b><small>${sub}</small></button>`;
    const L = LINEUPS.find((x) => x.id === st.lineup);
    const render = () => `<h2>🗂️ ${escapeHtml(w.name)} · Heist board</h2>
      <div class="hb-sec">The job</div><div class="hb-row">
        ${opt('kind', 'casino', '🎰 The Flamingo Casino', 'The vault, two floors under the delivery garage. Up to ~$1M in cash, gold and diamonds.')}
        ${opt('kind', 'spree', '🛒 Store Spree', `Hit ${SPREE_N} stores in a row, then get back here. Quick money, plenty of heat.`)}</div>
      ${st.kind === 'casino' ? `<div class="hb-sec">Approach</div><div class="hb-row">
        ${opt('approach', 'stealth', '🤫 Stealthy', 'Staff uniforms + a QuickBuck van. In through the delivery garage, past three security checks. Don\'t run, keep your gun away, stand on the pads.')}
        ${opt('approach', 'loud', '💥 Loud', 'Rifles and shotguns from the lockers. In the front door, shoot your way down to the vault. Expect the whole Miami PD.')}</div>` : ''}
      <div class="hb-sec">Crew</div><div class="hb-row">
        ${opt('crew', 'solo', '🙋 Solo', 'No setup. You carry one bag and work the two vault consoles yourself with a sync relay.')}
        ${opt('crew', 'bots', '🧑‍🤝‍🧑 Bot crew', 'Pick a line-up, then pick everyone up around town first. They carry bags too (and take a cut).')}
        ${opt('crew', 'online', '🌐 Online crew', net ? (others.length ? `Everyone in this session gets an invite (${others.length}). No roles: everyone does everything.` : 'Nobody else is in your session right now.') : 'Host or join a game first (Phone → Online).', !net || !others.length)}</div>
      ${st.crew === 'bots' ? `<div class="hb-row">${LINEUPS.map((l) => opt('lineup', l.id, `${l.icon} ${l.name}`, `${l.members.map((m) => m.name).join(', ')} · ${Math.round(l.cut * 100)}% each · ${escapeHtml(l.desc)}`)).join('')}</div>` : ''}
      ${why ? `<p class="ar-why">⚠ ${escapeHtml(why)}</p>` : ''}
      <div class="row"><button class="primary" id="hbgo" ${why ? 'disabled' : ''}>Start: ${escapeHtml(JOBS[st.kind])}${st.kind === 'casino' ? ` (${st.approach === 'loud' ? 'Loud' : 'Stealthy'})` : ''}</button></div>`;
    const mount = (root) => {
      root.querySelectorAll('.hb-o').forEach((b) => b.addEventListener('click', () => { st[b.dataset.k] = b.dataset.v; G.ui.dialog(render(), mount, true); }));
      const go = root.querySelector('#hbgo');
      if (go) go.addEventListener('click', () => { G.ui.closeDialog(); this.start(w, Object.assign({}, st)); });
    };
    void L;
    G.ui.dialog(render(), mount, true);
  }
  confirmCancel() {
    G.ui.dialog(`<h2>🗂️ Call it off?</h2><p class="muted">Cancel ${escapeHtml(JOBS[this.job.kind])}? Nobody gets paid.</p><div class="row"><button class="primary" id="hcx">Cancel the job</button><button data-close>Keep going</button></div>`, (r) => {
      r.querySelector('#hcx').addEventListener('click', () => { G.ui.closeDialog(); this.fail('Job cancelled', true); });
    });
  }

  // ================================================================ start
  start(w, plan, asMember = null) {
    if (this.job) return;
    const d = G.save.data;
    const J = this.job = {
      kind: plan.kind, approach: plan.approach, loud: plan.kind === 'casino' && plan.approach === 'loud', crew: plan.crew, lineup: plan.lineup,
      wh: w, t: 0, stage: 'prep', bag: 0, bots: [], checked: {}, check: null, exposed: false, sus: 0, vault: 'closed', vaultT: 0,
      looted: new Set(), member: !!asMember, leader: asMember ? asMember.leader : (G.net && G.net.connected ? G.net.myId : null),
      leaderName: asMember ? asMember.name : (d.name || 'You'), mates: new Map(), remoteHold: [0, 0], relay: null, sync: 0,
      stores: plan.stores || null, storeI: 0, spreeSum: 0, guards: [], startStars: G.police.stars,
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
    // stealth: everyone changes into staff uniforms; the QuickBuck van waits outside the roller door
    if (J.kind === 'casino' && !J.loud) {
      this.disguise(true);
      if (!J.member) { J.van = G.vehicles.spawn('qbvan', w.vanSpot[0], w.vanSpot[1], w.yaw); J.van.keep = true; J.van.heist = true; }
      J.stage = J.member ? 'drive' : 'van';
    } else if (J.loud) {
      if (!J.member) { J.van = G.vehicles.spawn('suv', w.vanSpot[0], w.vanSpot[1], w.yaw, 0x1a1a1a); J.van.keep = true; J.van.heist = true; }
      J.stage = 'gear';
    } else J.stage = 'rob';
    if (J.crew === 'bots' && !J.member) {
      J.afterPickup = J.stage === 'rob' ? 'rob' : 'drive';
      if (J.stage === 'rob') J.stage = 'pickup';
    }
    if (J.kind === 'casino' && !J.loud && G.player.equip) G.player.equip('fist');
    bus.emit('sound', 'cash');
    G.ui.bigText(JOBS[J.kind].toUpperCase(), '#ff2fa0', J.kind === 'casino' ? (J.loud ? 'Loud' : 'Stealthy') : `${SPREE_N} stores`);
    if (!J.member) {
      if (J.crew === 'online') this.net({ ev: 'start', plan: { kind: J.kind, approach: J.approach, stores: J.stores }, wh: w.id, name: J.leaderName });
      this.say(J.kind === 'casino' ? (J.loud ? 'Gear is in the lockers. Load up, then we hit the Flamingo through the front door.' : 'Uniforms are on. The QuickBuck van is outside: it gets us into the delivery garage under the casino.') : `${SPREE_N} stores, one after another. In, out, next one. Then back here.`);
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
    const P = G.player, look = G.save.data.look;
    if (on) P.applyLook(Object.assign({}, look, { shirt: STAFF_SHIRT, pants: STAFF_PANTS }));
    else P.applyLook(look);
    if (G.net && G.net.connected) G.net.send({ t: 'look', look: on ? Object.assign({}, look, { shirt: STAFF_SHIRT, pants: STAFF_PANTS }) : look });
    if (this.job) this.job.disguised = on;
  }

  // ================================================================ per frame
  update(dt) {
    this.dt = dt;
    this.portalCd -= dt;
    this.portals();
    const J = this.job;
    if (this.level && this.boh) this.animateBOH(dt);
    if (!J) { this.hud.style.display = 'none'; return; }
    J.t += dt;
    const P = G.player, pc = P.char, v = pc.vehicle;
    // bot crew: waiting at their pickup spots
    if (J.crew === 'bots' && !J.member) this.updatePickups(dt);
    switch (J.stage) {
      case 'van': if (v === J.van) J.stage = J.crew === 'bots' ? 'pickup' : 'drive'; else if (J.van && J.van.destroyed) this.fail('The QuickBuck van got wrecked'); break;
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
    if (J.kind === 'casino' && this.level && this.level !== 'P1') this.updateInside(dt);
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
        if (J.disguised) { c.paint = STAFF_SHIRT; c.paint2 = STAFF_PANTS; }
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
  ensureBOH() { if (!this.boh) this.boh = buildBOH(this.scene); return this.boh; }
  goLevel(id, from) {
    const boh = this.ensureBOH(), P = G.player, pc = P.char, v = pc.vehicle, lv = boh.levels[id];
    const spot = lv.pts[from];
    if (!spot) return;
    G.ui.fade(); bus.emit('sound', from === 'fromLobby' || from === 'fromFloor' ? 'elevator' : 'door', pc.x, pc.z);
    showLevel(boh, id);
    const prev = this.level;
    this.level = id; this.portalCd = 1.2;
    P.interior = lv;
    if (v) { v.x = spot.x; v.z = spot.z; v.y = 0; v.yaw = spot.yaw; v.vx = v.vz = 0; v.vy = 0; v.speed = 0; v.yawRate = 0; P.camYaw = spot.yaw; }
    else P.spawnAt(spot.x, spot.z, spot.yaw);
    G.minimap.clearRoute();
    G.ui.toast(`🅿️ ${lv.name}`, 1800);
    this.onLevel(id, prev);
  }
  leaveBOH(where) {
    const P = G.player, pc = P.char, v = pc.vehicle, C = this.casino;
    showLevel(this.boh, null);
    this.level = null; this.portalCd = 2;
    P.interior = null;
    G.ui.fade();
    if (where === 'street') {
      const [x, z] = C.garageGate.out;
      if (v) { v.x = x; v.z = z; v.y = 0; v.yaw = C.yaw; v.vx = v.vz = 0; v.speed = 0; v.yawRate = 0; P.camYaw = C.yaw; } else P.spawnAt(x, z, C.yaw);
    } else if (where === 'lobby') P.spawnAt(C.parkElev[0] + Math.sin(C.yaw) * 1.4, C.parkElev[1] + Math.cos(C.yaw) * 1.4, C.yaw);
    else if (where === 'floor') P.spawnAt(C.staffDoor[0] + Math.sin(C.yaw) * 1.2, C.staffDoor[1] + Math.cos(C.yaw) * 1.2, C.yaw);
    const J = this.job;
    if (J && J.kind === 'casino' && (J.vault === 'open' || J.vault === 'done' || J.bag > 0) && J.stage !== 'home') { J.stage = 'escape'; }
  }
  onLevel(id, prev) {
    const J = this.job;
    void prev;
    if (!J || J.kind !== 'casino') return;
    if (id === 'P2' && J.stage === 'drive') { J.stage = 'inside'; this.say(J.loud ? 'We\'re in the garage. Stairs are behind the security booth.' : 'Park in the delivery bay, then walk. Stand on the pad at every check. No running, no guns.'); }
    if (id === 'B1' && J.stage === 'assault') J.stage = 'inside';
    if (!J.guardsUp && (id === 'P2' || id === 'B1')) this.spawnGuards();
  }
  onCasinoFloor() {
    const C = this.casino, pc = G.player.char;
    return C && C.floorRect && inRect(C.floorRect, pc.x, pc.z) && !pc.vehicle;
  }

  // ---------------------------------------------- guards + cameras
  spawnGuards() {
    const J = this.job, boh = this.ensureBOH();
    J.guardsUp = true;
    for (const id of ['P2', 'B1', 'B2']) {
      const pts = boh.levels[id].pts;
      const list = pts.guards.slice();
      if (J.loud) { // loud: more of them, and they come armed
        const L = LEVELS[id];
        for (let i = 0; i < (id === 'B2' ? 3 : 2); i++) list.push({ post: { x: L.ox + rand(-12, 12), z: L.oz + rand(-8, 8), yaw: rand(0, 6.28) } });
      }
      for (const sp of list) {
        const at = sp.path ? sp.path[0] : [sp.post.x, sp.post.z];
        const c = new Character('cop', at[0], at[1], sp.post ? sp.post.yaw : 0);
        Object.assign(c, { keep: true, noCash: true, health: 110, secGuard: true, level: id, gun: J.loud ? pick(['smg', 'pistol', 'rifle']) : 'pistol' });
        c.paint = [0.12, 0.12, 0.14]; c.paint2 = [0.12, 0.12, 0.14];
        c.brain = new SecBrain(this, c, sp);
        if (J.loud || J.exposed) c.hostile = true;
        G.npc.add(c); J.guards.push({ c, spec: sp, level: id });
      }
    }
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
    const J = this.job, P = G.player, pc = P.char, lv = this.boh.levels[this.level];
    if (pc.vehicle) return null; // nobody looks twice at a delivery van
    if (!J.disguised) return 'You\'re not in uniform';
    if (P.isGun()) return 'Gun out';
    if (Math.hypot(pc.vx, pc.vz) > 4.6) return 'Running';
    if (this.level === 'P2' && lv.pts.restricted && inRect(lv.pts.restricted, pc.x, pc.z) && !J.checked.A) return 'Staff only';
    // (cameras only flag the obvious stuff above; a guard also notices you at the vault)
    if (this.level === 'B2' && J.vault === 'closed' && G.input.held.use && lv.pts.consoles.some((c) => dist(pc.x, pc.z, c[0], c[1]) < 1.6)) return '!Messing with the vault';
    if (this.level === 'B2' && J.vault === 'open' && inRect(lv.pts.vaultRoom, pc.x, pc.z)) return '!In the vault';
    return null;
  }
  expose(why) {
    const J = this.job;
    if (!J || J.kind !== 'casino' || J.exposed) return;
    J.exposed = true; J.loud = true; J.sus = 1;
    for (const g of J.guards) if (!g.c.dead) g.c.hostile = true;
    G.ui.bigText('EXPOSED!', '#ff3b3b', why + ' · the alarm is going off');
    bus.emit('sound', 'wanted');
    G.police.set(Math.max(G.police.stars, 3));
    this.say('They made us! Guns out, grab what you can and get OUT.');
    this.net({ ev: 'expose', why });
  }
  updateInside(dt) {
    const J = this.job, P = G.player, pc = P.char, lv = this.boh.levels[this.level], pts = lv.pts;
    if (this.level === 'P1') return;
    // checkpoints (stealth only)
    const ck = pts.check;
    J.check = null;
    if (ck && !J.loud) {
      const guard = J.guards.find((g) => g.spec.check === ck.id && !g.c.dead);
      if (!J.checked[ck.id] && inRect(ck.pad, pc.x, pc.z) && !pc.vehicle) {
        J.checkT = (J.checkT || 0) + dt;
        J.check = { id: ck.id, p: J.checkT / CHECK_TIME };
        if (!J.disguised && guard) { J.sus = Math.min(1, J.sus + dt * 0.8); }
        else if (J.checkT >= CHECK_TIME) { J.checked[ck.id] = true; J.checkT = 0; G.ui.toast(`✔ Checkpoint ${ck.id} cleared`); bus.emit('sound', 'ui'); if (guard) G.ui.speech(guard.c, pick(['Have a good shift.', 'Go ahead.', 'You\'re new? Go on.'])); }
      } else J.checkT = 0;
      if (!J.checked[ck.id] && inRect(ck.gate, pc.x, pc.z)) {
        if (!J.skipped || J.skipped !== ck.id) { J.skipped = ck.id; J.sus = Math.min(1, J.sus + 0.6); if (guard) G.ui.speech(guard.c, 'Hey! You! Check in first!'); bus.emit('sound', 'wanted'); }
      } else if (J.skipped === ck.id && !inRect(ck.gate, pc.x, pc.z, 2)) J.skipped = null;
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
      if (J.sus >= 1) this.expose(J.susWhy || 'Somebody noticed');
    }
    // bots on B2: one takes the other console, the rest wait; after opening they loot
    if (this.level === 'B2' && J.crew === 'bots') this.botsOnB2(dt);
  }

  // ---------------------------------------------- the vault
  promptVault(pts) {
    const J = this.job, P = G.player, pc = P.char;
    const ci = pts.consoles.findIndex((c) => dist(pc.x, pc.z, c[0], c[1]) < 1.4);
    if (ci >= 0) {
      if (J.vault === 'closed') {
        if (!J.loud && !J.checked.C && !J.member) { G.places.setPrompt('Get through the vault check first', null); return; }
        const held = G.input.held.use;
        G.places.setPrompt(this.consoleText(ci, held), null);
        if (held) this.holdConsole(ci);
        return;
      }
      if (J.vault === 'open') {
        const inside = this.anyoneInVault();
        if (inside) G.places.setPrompt(`Close the vault door (everyone out first: ${inside})`, null);
        else G.places.setPrompt('Close the vault door', () => this.closeVault(true));
        return;
      }
    }
    if (J.vault !== 'open') return;
    const t = pts.loot.find((k) => !J.looted.has(k.i) && dist(pc.x, pc.z, k.x, k.z) < 1.9);
    if (!t) return;
    if (J.bag >= BAG) { G.places.setPrompt('Your bag is full', null); return; }
    const held = G.input.held.use;
    G.places.setPrompt(held ? `Grabbing the ${t.kind}… ${Math.round((J.lootT || 0) / LOOT_TIME * 100)}%` : `Hold E: grab the ${t.kind} (${fmtMoney(t.value)})`, null);
    if (held) {
      J.lootT = (J.lootT || 0) + (this.dt || 1 / 60);
      if (J.lootT >= LOOT_TIME) { J.lootT = 0; this.takeLoot(t, 'me'); this.net({ ev: 'loot', i: t.i }); }
    } else J.lootT = 0;
  }
  consoleText(ci, held) {
    const J = this.job;
    if (J.crew === 'solo' || (J.crew === 'online' && !J.mates.size)) {
      if (J.relay && J.relay.i !== ci && Date.now() - J.relay.t < 6000) return held ? 'Syncing…' : 'Hold E now: the relay is clipped on the other console!';
      return held ? 'Clipping the sync relay…' : 'Hold E: clip a sync relay on this console, then hold the other one within 6 s';
    }
    if (J.crew === 'bots') return held ? (J.sync > 0 ? `Together on 3… ${Math.ceil(3 - J.sync)}` : 'Waiting for your crew at the other console…') : 'Hold E: swipe together with your crew (they take the other console)';
    return held ? 'Holding… your partner has to hold the other console at the same time' : 'Hold E together with a partner at the other console';
  }
  holdConsole(ci) {
    const J = this.job, now = Date.now(), dt = this.dt || 1 / 60;
    J.holdAt = now; J.holdI = ci;
    if (!J.holdSent || now - J.holdSent > 250) { J.holdSent = now; this.net({ ev: 'hold', c: ci }); }
    if (J.crew === 'solo' || (J.crew === 'online' && !J.mates.size)) {
      if (J.relay && J.relay.i !== ci && now - J.relay.t < 6000) { J.sync += dt; if (J.sync > 0.8) this.openVault(); }
      else if (!J.relay || J.relay.i !== ci || now - J.relay.t > 6000) { J.clipT = (J.clipT || 0) + dt; if (J.clipT > 1.2) { J.relay = { i: ci, t: now }; J.clipT = 0; G.ui.toast('🔌 Relay clipped on. Quick: hold E at the other console'); bus.emit('sound', 'ui'); } }
      return;
    }
    if (J.crew === 'bots') {
      const other = this.boh.levels.B2.pts.consoles[1 - ci];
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
    J.vault = 'open'; J.vaultT = VAULT_TIME; J.sync = 0;
    this.boh.vaultCol.on = false;
    bus.emit('sound', 'vault');
    G.ui.bigText('VAULT OPEN', '#3dff8b', '2:00 before the alarm');
    this.say(J.loud ? 'Door\'s open! Two minutes before the cavalry. Bag everything!' : 'We\'re in. Two minutes, then the time lock trips the alarm. Bag it and get out.');
    this.ensureLootMeshes();
    if (J.crew === 'bots') for (const b of J.bots) if (b.picked) { b.task = null; b.navKey = null; G.crew.release('h_' + b.m.id); }
  }
  closeVault(byMe) {
    const J = this.job;
    if (!J || J.vault !== 'open') return;
    J.vault = 'done';
    this.boh.vaultCol.on = true;
    bus.emit('sound', 'vault');
    if (!J.loud) { G.ui.bigText('DOOR CLOSED', '#3dff8b', 'No alarm. Walk out the way you came in'); this.say('Door\'s shut, nobody knows. Nice and easy back to the van.'); }
    else G.ui.toast('🚪 Vault door closed');
    if (byMe) this.net({ ev: 'close' });
    J.stage = 'escape';
  }
  anyoneInVault() {
    const J = this.job, r = this.boh.levels.B2.pts.vaultRoom, pc = G.player.char;
    if (inRect(r, pc.x, pc.z)) return 'you';
    const b = J.bots.find((x) => x.picked && x.char && inRect(r, x.char.x, x.char.z));
    return b ? b.m.name : null;
  }
  updateVaultTimer(dt) {
    const J = this.job;
    J.vaultT -= dt;
    if (J.vaultT > 0) return;
    J.vault = 'late';
    if (!J.loud) this.expose('The vault\'s time lock tripped the alarm');
    else { G.ui.bigText('REINFORCEMENTS', '#ff3b3b', 'SWAT is coming down the stairs'); this.spawnSwat(); }
    G.police.set(Math.max(G.police.stars, 4));
    J.stage = 'escape';
  }
  spawnSwat() {
    const J = this.job, pts = this.ensureBOH().levels.B2.pts;
    for (let i = 0; i < 6; i++) {
      const c = new Character('swat', pts.swat[0] + rand(-2, 2), pts.swat[1] + rand(-2, 2), -Math.PI / 2);
      Object.assign(c, { keep: true, noCash: true, health: 140, secGuard: true, level: 'B2', gun: 'rifle', hostile: true });
      c.brain = new SecBrain(this, c, { post: { x: c.x, z: c.z, yaw: -Math.PI / 2 } });
      G.npc.add(c); J.guards.push({ c, spec: c.brain.spec, level: 'B2' });
    }
  }
  takeLoot(t, who) {
    const J = this.job;
    if (J.looted.has(t.i)) return;
    J.looted.add(t.i);
    if (this.lootMeshes && this.lootMeshes[t.i]) this.lootMeshes[t.i].visible = false;
    if (who === 'me') {
      const got = Math.min(t.value, BAG - J.bag);
      J.bag += got;
      G.ui.toast(`💰 +${fmtMoney(got)} ${t.kind} · bag ${fmtMoney(J.bag)} / ${fmtMoney(BAG)}`);
      bus.emit('sound', 'cash');
    }
  }
  ensureLootMeshes() {
    if (this.lootMeshes) { this.lootMeshes.forEach((m, i) => { m.visible = !this.job.looted.has(i); }); return; }
    const pts = this.boh.levels.B2.pts;
    const geo = {};
    const mk = (kind) => {
      if (geo[kind]) return geo[kind];
      const b = new GeoBuilder();
      if (kind === 'cash') { for (let i = 0; i < 12; i++) b.box(((i % 3) - 1) * 0.55, 0.35 + Math.floor(i / 6) * 0.3, ((Math.floor(i / 3) % 2) - 0.5) * 1.3, 0.5, 0.28, 1.2, 0x2f9e44); }
      else if (kind === 'gold') { for (let i = 0; i < 10; i++) b.box(((i % 5) - 2) * 0.5, 0.85 + Math.floor(i / 5) * 0.18, 0, 0.42, 0.16, 0.9, 0xd4a017, F.METAL); }
      else { for (let i = 0; i < 8; i++) b.box(((i % 4) - 1.5) * 0.4, 1.05, ((i >> 2) - 0.5) * 0.4, 0.14, 0.14, 0.14, 0xbfe6ff, F.EMIT); }
      return (geo[kind] = b.build());
    };
    this.lootMeshes = pts.loot.map((t) => { const m = new THREE.Mesh(mk(t.kind), MAT.lite); m.position.set(t.x, 0, t.z); this.scene.add(m); m.visible = !this.job.looted.has(t.i); return m; });
  }
  // bots walk in straight lines, so on B2 they go room by room through the doorways:
  // east hall (by the stairs) → checkpoint C gate → west hall → antechamber → vault
  navB2(b, tx, tz, yaw) {
    const L = LEVELS.B2, room = (x, z) => { const lx = x - L.ox, lz = z - L.oz; return lz > 18 ? (lx > 20 ? 0 : 1) : lz < -6 ? 3 : 2; };
    const DOORS = [[[21.8, 23], [18.4, 23]], [[0, 19.8], [0, 16]], [[0, -4.2], [0, -7.8]]]; // [side of the lower room, side of the higher room]
    const c = b.char, from = room(c.x, c.z), to = room(tx, tz);
    let at = [tx, tz];
    if (from !== to) {
      const up = to > from, d = up ? from : from - 1;
      const near = DOORS[d][up ? 0 : 1], far = DOORS[d][up ? 1 : 0];
      const nw = [L.ox + near[0], L.oz + near[1]], fw = [L.ox + far[0], L.oz + far[1]];
      if (dist(c.x, c.z, nw[0], nw[1]) < 1.0) b.through = d;
      at = b.through === d ? fw : nw;
    } else b.through = null;
    const key = at[0].toFixed(1) + at[1].toFixed(1);
    if (b.navKey !== key) { b.navKey = key; G.crew.hold('h_' + b.m.id, at, yaw, null); }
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
    if (J.vault !== 'open') return;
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
      G.npc.add(c); J.guards.push({ c, spec: c.brain.spec, level: 'floor' });
    }
    this.net({ ev: 'assault' });
  }

  // ---------------------------------------------- getting home
  updateEscape() {
    const J = this.job, pc = G.player.char;
    if (this.level) return;
    if (J.kind === 'casino') { J.stage = 'home'; this.say(G.police.stars ? 'We\'re out! Lose the cops, then back to the warehouse.' : 'Clean getaway. Back to the warehouse.'); }
    void pc;
  }
  updateHome() {
    const J = this.job, pc = G.player.char, v = pc.vehicle, w = J.wh;
    if (this.level) return;
    const px = v ? v.x : pc.x, pz = v ? v.z : pc.z;
    const near = dist(px, pz, w.vanSpot[0], w.vanSpot[1]) < 14 || dist(px, pz, w.walkDoor[0], w.walkDoor[1]) < 10 || inRect(w.rect, px, pz);
    if (!near) return;
    if (G.police.stars > 0) { if (!J.saidCops) { J.saidCops = true; G.ui.toast('🚨 Lose the cops before you lead them to the warehouse'); } return; }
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
    if (J.kind === 'casino') {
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
    const mine = Math.max(0, total - cuts);
    if (mine > 0) G.save.addMoney(mine);
    d.stats.heists = (d.stats.heists || 0) + 1;
    d.stats.heistTake = (d.stats.heistTake || 0) + mine;
    G.save.dirty();
    bus.emit('sound', 'passed');
    G.ui.bigText('HEIST COMPLETE', '#3dff8b', `Your cut: ${fmtMoney(mine)}`);
    this.say(`${JOBS[J.kind]}: ${J.kind === 'casino' ? `took ${fmtMoney(total)}` : `${J.storeI} stores`}. ${lines.join(' · ')}. Your cut: ${fmtMoney(mine)} 💰`);
    this.net({ ev: 'done', take: mine });
    G.ui.dialog(`<h2>💰 Payday</h2><p><b>${escapeHtml(JOBS[J.kind])}</b>${J.kind === 'casino' ? ` (${J.approach === 'loud' || J.exposed ? 'Loud' : 'Stealthy'})` : ''}</p>
      ${J.kind === 'casino' ? `<p>Your bag: <b>${fmtMoney(J.bag)}</b>${J.bots.length ? ` · crew bags: <b>${fmtMoney(J.bots.reduce((a, b) => a + b.bag, 0))}</b>` : ''}</p>` : ''}
      ${lines.map((l) => `<p class="muted">${escapeHtml(l)}</p>`).join('')}<h3>Your cut: ${fmtMoney(mine)}</h3>`, null);
    this.end();
  }
  fail(why, quiet) {
    const J = this.job;
    if (!J) return;
    if (!quiet) { G.ui.bigText('HEIST FAILED', '#ff3b3b', why); bus.emit('sound', 'failed'); }
    else G.ui.toast('🗂️ ' + why);
    this.say(why + '. We walk away with nothing this time.');
    this.net({ ev: 'fail', why });
    this.end();
  }
  end() {
    const J = this.job;
    if (!J) return;
    this.removeGuards();
    for (const b of J.bots) { G.crew.remove('h_' + b.m.id, true); G.npc.remove(b.char); }
    if (J.disguised) this.disguise(false);
    if (J.van && !J.van.removed) { J.van.keep = false; J.van.heist = false; }
    if (this.boh) { this.boh.vaultCol.on = true; if (this.lootMeshes) for (const m of this.lootMeshes) m.visible = false; }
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
  onNet(m) {
    const J = this.job, from = m.from;
    if (m.ev === 'start') {
      if (J) return;
      const w = this.whById(m.wh), name = escapeHtml(m.name || 'A friend');
      if (!w) return;
      const kind = JOBS[m.plan.kind] + (m.plan.kind === 'casino' ? (m.plan.approach === 'loud' ? ' (Loud)' : ' (Stealthy)') : '');
      this.say(`${m.name} is starting ${kind}. Join the crew from the invite.`, null, m.name);
      G.ui.dialog(`<h2>🦹 Heist invite</h2><p><b>${name}</b> is starting <b>${escapeHtml(kind)}</b> from ${escapeHtml(w.name)}.</p><p class="muted">Everyone does everything: no roles. You get paid what you carry when you make it back to ${escapeHtml(w.name)}.</p>
        <div class="row"><button class="primary" id="hjoin">Join the crew</button><button data-close>No thanks</button></div>`, (r) => {
        r.querySelector('#hjoin').addEventListener('click', () => {
          G.ui.closeDialog();
          this.start(w, Object.assign({ crew: 'online' }, m.plan), { leader: m.lead || from, name: m.name });
          const NJ = this.job;
          if (NJ) { NJ.mates.set(from, m.name); this.net({ ev: 'join', name: G.save.data.name || 'Friend' }); if (m.plan.kind === 'casino' && m.plan.approach === 'loud') this.grabGear(); }
        });
      });
      return;
    }
    if (!J || J.crew !== 'online' || (m.lead && J.leader && m.lead !== J.leader)) return;
    switch (m.ev) {
      case 'join': J.mates.set(from, m.name || 'Friend'); G.ui.toast(`🦹 ${m.name || 'A friend'} joined the crew`); break;
      case 'hold': if (m.c === 0 || m.c === 1) J.remoteHold[m.c] = Date.now(); break;
      case 'open': if (this.boh) this.openVault(); break;
      case 'close': this.closeVault(false); break;
      case 'loot': { const t = this.boh && this.boh.levels.B2.pts.loot[m.i]; if (t) this.takeLoot(t, 'them'); break; }
      case 'expose': if (J.kind === 'casino' && !J.exposed) { this.expose(m.why || 'Your crew got spotted'); } break;
      case 'assault': if (J.kind === 'casino' && J.loud && J.stage === 'drive') J.stage = 'assault'; break;
      case 'robbed': if (J.kind === 'spree' && J.stage === 'rob' && J.stores[J.storeI] === m.id) this.advanceSpree(null, false); break;
      case 'done': G.ui.toast(`💰 ${J.mates.get(from) || 'A crew member'} made it back with ${fmtMoney(m.take || 0)}`); break;
      case 'fail': if (from === J.leader) this.fail(m.why || 'The leader called it off'); break;
    }
  }

  // ================================================================ objective, route, HUD
  objective() {
    const J = this.job, C = this.casino, pts = this.level ? this.boh.levels[this.level].pts : null;
    const w = J.wh, g = C && C.garageGate;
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
        if (vault === 'open') return { t: `Grab the loot, then get out! Bag ${fmtMoney(J.bag)} / ${fmtMoney(BAG)}` };
        if (vault === 'done' || vault === 'late' || J.stage === 'escape') {
          if (!this.level) return { t: 'Get away' };
          if (this.level === 'B2') return { t: 'Back up the stairs to B1' };
          if (this.level === 'B1') return { t: J.loud ? 'Out through the staff door (↑ casino floor) or up to the garage' : 'Back up to P2 and the van' };
          if (this.level === 'P2') return { t: J.loud ? 'Out up the ramp' : 'Get in the van and drive up the ramp' };
          return { t: 'Out to the street (exit ramp)' };
        }
        if (this.level === 'P1') return { t: 'Down the ramp to P2' };
        if (this.level === 'P2') return { t: J.loud || J.checked.A ? 'Take the staff stairs down to B1 (behind the security booth)' : (G.player.char.vehicle ? 'Park in the yellow delivery bay and get out' : 'Get checked at the security booth: stand on the yellow pad') };
        if (this.level === 'B1') return { t: J.loud || J.checked.B ? 'Find the stairs down to the vault (B2) at the end of the east hall' : 'Pass the ID check: stand on the yellow pad in the corridor' };
        if (this.level === 'B2') return { t: J.loud || J.checked.C ? (J.crew === 'solo' ? 'Hold E at a console (left or right of the vault door), then the other within 6 s' : 'Press the two consoles either side of the vault door at the same time') : 'Last check: stand on the yellow pad by the vault access desk' };
        return { t: 'Get back down to the vault' };
      }
      case 'rob': {
        if (J.crew === 'bots' && !J.member && !J.bots.every((b) => b.picked)) break;
        const s = G.places.shops.find((x) => x.id === J.stores[J.storeI]);
        return s ? { t: `Rob ${s.name} (${J.storeI + 1}/${SPREE_N}): aim at the cashier`, at: [s.poi.doorX, s.poi.doorZ], label: s.name } : { t: 'Next store' };
      }
      case 'home': return { t: G.police.stars ? 'Lose the cops, then get back to the warehouse' : `Get back to ${w.name}`, at: w.vanSpot, label: w.name };
    }
    void pts;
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
    const sus = !J.loud && J.kind === 'casino' && this.level && this.level !== 'P1';
    this.hud.innerHTML = `<div class="hh-t">🦹 ${escapeHtml(JOBS[J.kind])}${J.kind === 'casino' ? ` · ${J.loud || J.exposed ? 'Loud' : 'Stealthy'}` : ''}${this.level ? ` · ${this.level}` : ''}</div>
      <div class="hh-o">${escapeHtml(o.t)}</div>
      ${J.vault === 'open' ? `<div class="hh-v${J.vaultT < 30 ? ' hot' : ''}">VAULT ${fmtT(J.vaultT)}</div>` : ''}
      ${J.kind === 'casino' && (J.bag || J.vault === 'open') ? `<div class="hh-b">💰 ${fmtMoney(J.bag)}${J.bots.length ? ` · crew ${fmtMoney(J.bots.reduce((a, b) => a + b.bag, 0))}` : ''}</div>` : ''}
      ${J.kind === 'spree' && J.stage === 'rob' ? `<div class="hh-b">⏱ ${fmtT(SPREE_TIME - (J.spreeT || 0))}</div>` : ''}
      ${sus ? `<div class="hh-s"><span>👁</span><i><b style="width:${Math.round(J.sus * 100)}%"></b></i>${J.sus > 0.05 && J.susWhy ? `<small>${escapeHtml(J.susWhy)}</small>` : ''}</div>` : ''}
      ${J.check ? `<div class="hh-c">🪪 Showing your ID… <i><b style="width:${Math.round(J.check.p * 100)}%"></b></i></div>` : ''}
      ${J.mates.size ? `<div class="hh-m">Crew: ${[...J.mates.values()].map(escapeHtml).join(', ')}</div>` : ''}`;
  }

  // ================================================================ the underground, animated
  animateBOH(dt) {
    const boh = this.boh, J = this.job;
    if (this.level === 'B2') {
      const open = J && (J.vault === 'open' || J.vault === 'late');
      const vd = boh.levels.B2.pts.vaultDoor;
      const tx = open ? vd.x - 5.2 : vd.x, ry = open ? -1.25 : 0;
      boh.vaultDoor.position.x += (tx - boh.vaultDoor.position.x) * Math.min(1, dt * 1.2);
      boh.vaultDoor.rotation.y += (ry - boh.vaultDoor.rotation.y) * Math.min(1, dt * 1.2);
      if (J && J.vault !== 'closed' && !this.lootMeshes) this.ensureLootMeshes();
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
