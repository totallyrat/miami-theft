// The Keys at sea. Reel Deal Tackle & Marine (Islamorada) sells rods, boats and the good fishing spots and buys your
// catch; Doubloon Dive & Salvage (Key West) sells dive gear and wreck tips and buys what you bring up.
// Fishing: sit still in a boat with a rod aboard, cast, wait for the bite, tap, then the fight (hold to lift the green
// zone, keep the fish inside it until the bar fills). Anywhere bites small stuff; your own spots bite what they're
// known for. Diving: over a wreck you have a tip for, over the side into a side-on dive (a canvas over the game):
// swim with the stick / WASD, pick up what glints, mind your air and the barracuda, come back up with the bag.
import * as THREE from './three.js';
import { G, bus, clamp, dist, rand, pick, fmtMoney, escapeHtml } from './game.js';
import { KEYS_SHOPS, FISH_SPOTS, WRECKS } from './map.js';
import { Character } from './characters.js';
import { VEH } from './vehicles.js';

export const RODS = [
  { id: 1, name: 'Spinning rod', price: 800, blurb: 'Flats, channels and bridges. Good for anything up to about 30 lb.' },
  { id: 2, name: 'Offshore rod', price: 14000, blurb: 'Heavy rod, big reel, 80 lb line: reef fish and big game. Nothing snaps it.' },
];
export const BOATS = [
  { type: 'skiff', price: 28000, cooler: 12, blurb: 'Shallow draft for the flats, a poling platform, a cooler seat. Fish box for 12.' },
  { type: 'sportfish', price: 185000, cooler: 30, blurb: 'Flybridge, tuna tower, outriggers, a fighting chair. Fish box for 30. Built for the Gulf Stream.' },
];
export const GEAR = [
  { id: 1, name: 'Dive kit', price: 18000, air: 75, blurb: 'Mask, fins, a BCD and one tank: about 75 seconds on the bottom.' },
  { id: 2, name: 'Twin tanks', price: 45000, air: 120, blurb: 'Two tanks on a band. Two full minutes down there.' },
];
const COOLER = { skiff: 12, sportfish: 30, speedboat: 10 };
// by tier: [name, min lb, max lb, $ per lb, odds]
const FISH = [
  [['Pinfish', 0.3, 1, 12, 5], ['Grunt', 0.5, 2, 14, 5], ['Mangrove snapper', 1, 5, 20, 3], ['Hardhead catfish', 1, 4, 8, 3], ['Ladyfish', 1, 4, 15, 2]],
  [['Bonefish', 3, 12, 55, 3], ['Redfish', 4, 18, 32, 3], ['Snook', 4, 22, 38, 3], ['Spotted seatrout', 2, 8, 26, 3], ['Mangrove snapper', 1, 6, 20, 2]],
  [['Tarpon', 30, 140, 20, 2], ['Permit', 10, 35, 46, 3], ['Mutton snapper', 5, 18, 40, 4], ['Gag grouper', 6, 30, 34, 3], ['Jack crevalle', 6, 25, 13, 3]],
  [['Black grouper', 12, 60, 38, 3], ['Hogfish', 4, 14, 58, 3], ['Yellowtail snapper', 2, 6, 50, 4], ['Great barracuda', 10, 45, 15, 3], ['Cobia', 15, 60, 32, 2]],
  [['Mahi-mahi', 10, 45, 44, 4], ['Sailfish', 40, 100, 58, 2], ['Wahoo', 20, 80, 50, 3], ['Yellowfin tuna', 30, 160, 40, 2], ['Blue marlin', 150, 600, 46, 1]],
];
const REGEN = 45 * 60e3; // a picked-over wreck silts back up in 45 minutes
const SKIP = 'cit09', DUTCH = 'cit12';

export class Sea {
  constructor(scene) {
    this.scene = scene;
    this.fish = null; this.dive = null; this.keepers = {};
    // the rod + line + bobber you see while fishing (re-used)
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.045, 2.6, 5), new THREE.MeshLambertMaterial({ color: 0x1b1d22 }));
    rod.geometry.translate(0, 1.3, 0);
    const bob = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), new THREE.MeshLambertMaterial({ color: 0xff3b2f, emissive: 0x551100 }));
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: 0xe8ecf0, transparent: true, opacity: 0.8 }));
    line.frustumCulled = false;
    this.gear = { rod, bob, line };
    for (const o of [rod, bob, line]) { o.visible = false; scene.add(o); }
    addEventListener('keydown', (e) => { if (this.fish && (e.code === 'Space' || e.code === 'KeyE')) { this.press(true); e.preventDefault(); e.stopPropagation(); } if (this.dive) this.diveKey(e.code, true); }, true);
    addEventListener('keyup', (e) => { if (this.fish && (e.code === 'Space' || e.code === 'KeyE')) this.press(false); if (this.dive) this.diveKey(e.code, false); }, true);
    bus.on('playerBusted', () => this.stopFishing());
  }
  get d() { const d = G.save.data; if (!d.sea) d.sea = {}; const s = d.sea; s.spots = s.spots || []; s.tips = s.tips || []; s.cooler = s.cooler || []; s.bag = s.bag || []; s.wrecks = s.wrecks || {}; s.rod = s.rod || 0; s.gear = s.gear || 0; return s; }
  shopsList() { return [Object.assign({ ic: '🎣' }, KEYS_SHOPS.tackle), Object.assign({ ic: '🤿' }, KEYS_SHOPS.dive)]; }
  pins() {
    const s = this.d, out = [];
    for (const sp of FISH_SPOTS) if (s.spots.includes(sp.id)) out.push({ key: 'fs:' + sp.id, sub: 'fishspots', name: sp.name, label: `${'★'.repeat(sp.tier)} fishing spot`, x: sp.x, z: sp.z });
    for (const w of WRECKS) if (s.tips.includes(w.id)) out.push({ key: 'wr:' + w.id, sub: 'wrecks', name: w.name, label: `${w.what} · ${this.left(w) > 0.85 ? 'untouched' : this.left(w) > 0.3 ? 'partly salvaged' : 'picked over'}`, x: w.x, z: w.z });
    return out;
  }
  // boats you own: the Keys boat and/or the Moray's Riptide
  hasBoat() { const d = G.save.data; return !!(this.d.boat || (d.moray && d.moray.boat)); }
  boatLive() { return G.vehicles.list.find((v) => v.keysBoat && !v.removed && !v.destroyed) || null; }
  left(w) { const r = this.d.wrecks[w.id]; return r ? Math.min(1, r.left + (Date.now() - r.t) / REGEN) : 1; }

  // ------------------------------------------------------------ the shops
  update(dt) {
    const P = G.player, pc = P.char, v = pc.vehicle;
    this.keeperTick = (this.keeperTick || 0) - dt;
    if (this.keeperTick <= 0) { this.keeperTick = 1; this.manageKeepers(); }
    if (this.dive) { this.updateDive(dt); return; }
    if (this.fish) { this.updateFish(dt); return; }
    if ((G.cutscene && G.cutscene.active) || P.interior || P.state !== 'alive' || G.uiOpen) return;
    if (!v) {
      for (const sh of this.shopsList()) {
        const k = this.keepers[sh.id], nearDoor = dist(pc.x, pc.z, sh.door[0], sh.door[1]) < 2.6;
        const inShop = Math.abs(pc.x - sh.x) < 11 && Math.abs(pc.z - sh.z) < 8;
        if (nearDoor || inShop) { G.places.setPrompt(sh.id === 'tackle' ? '🎣 Reel Deal Tackle & Marine: talk to Skip' : '🤿 Doubloon Dive & Salvage: talk to Dutch', () => (sh.id === 'tackle' ? this.tackleShop() : this.diveShop())); return; }
        // on the shop's own dock: have your Keys boat brought round
        const dk = sh.id === 'tackle' ? [-860, 3086] : [-2560, 4144];
        if (this.d.boat && dist(pc.x, pc.z, dk[0], dk[1]) < 7 && !this.boatLive()) { G.places.setPrompt(`🚤 Have your ${VEH[this.d.boat.type].name} brought to the dock`, () => this.spawnAtDock(sh.id)); return; }
      }
      return;
    }
    if (v.kind !== 'boat' || v.driver !== pc) return;
    if (Math.abs(v.speed) > 1.6) return;
    // over a wreck you know about: dive; otherwise: fish
    const w = WRECKS.find((q) => this.d.tips.includes(q.id) && dist(q.x, q.z, v.x, v.z) < 45);
    if (w) {
      if (!this.d.gear) G.places.setPrompt(`⚓ ${w.name} is right under you. Dive gear: Doubloon Dive, Key West`, null);
      else if (this.left(w) < 0.08) G.places.setPrompt(`⚓ ${w.name}: picked clean for now. Give it a while`, null);
      else G.places.setPrompt(`🤿 Dive on the ${w.name}`, () => this.startDive(w, v));
      return;
    }
    if (!this.d.rod) { G.places.setPrompt('🎣 No rod aboard: Reel Deal Tackle in Islamorada sells them', null); return; }
    const sp = this.spotAt(v.x, v.z);
    G.places.setPrompt(sp && sp.own ? `🎣 Cast a line: ${sp.s.name}` : sp ? `🎣 Cast a line (${sp.s.name} isn't yours: small fry only)` : '🎣 Cast a line', () => this.cast(v));
  }
  spotAt(x, z) { const s = FISH_SPOTS.find((q) => dist(q.x, q.z, x, z) < q.r); return s ? { s, own: this.d.spots.includes(s.id) } : null; }

  manageKeepers() {
    const pc = G.player.char;
    for (const sh of this.shopsList()) {
      const near = dist(pc.x, pc.z, sh.x, sh.z) < 220 && !G.player.interior;
      let k = this.keepers[sh.id];
      if (near && (!k || k.c.removed)) {
        const yaw = sh.id === 'tackle' ? Math.PI : 0, x = sh.x, z = sh.id === 'tackle' ? sh.z + 7.4 : sh.z - 7.4;
        const c = new Character(sh.id === 'tackle' ? SKIP : DUTCH, x, z, yaw);
        Object.assign(c, { keep: true, noCash: true, invulnerable: true, friendly: true });
        k = this.keepers[sh.id] = { c, wave: 0 };
        c.brain = { update: (dt) => {
          c.vx = c.vz = 0; c.x = x; c.z = z; c.y = 0;
          const p = G.player.char, look = dist(p.x, p.z, x, z) < 9;
          c.yaw += (((look ? Math.atan2(p.x - x, p.z - z) : yaw) - c.yaw + Math.PI * 3) % (Math.PI * 2) - Math.PI) * Math.min(1, dt * 3);
          c.pose.activity = k.wave > 0 ? 'wave' : null; if (k.wave > 0) k.wave -= dt;
        } };
        G.npc.add(c);
      } else if (!near && k) { if (!k.c.removed) G.npc.remove(k.c); this.keepers[sh.id] = null; }
    }
  }
  say(who, line) { const k = this.keepers[who]; if (k && !k.c.removed && G.ui.speech) G.ui.speech(k.c, line); }

  tackleShop(tab = 'rods') {
    if (this.keepers.tackle && !this.shopOpen) this.keepers.tackle.wave = 1.5;
    const s = this.d, d = G.save.data, cool = s.cooler.reduce((a, f) => a + f.v, 0);
    const tabs = [['rods', 'Rods'], ['boats', 'Boats'], ['spots', 'Spots'], ['sell', `Sell catch${s.cooler.length ? ` (${s.cooler.length})` : ''}`]];
    let body = '';
    if (tab === 'rods') body = RODS.map((r) => `<div class="kitem"><div><b>${r.name}</b><small>${r.blurb}</small></div>${s.rod >= r.id ? '<em>Owned</em>' : `<button class="primary" data-buy="rod:${r.id}" ${d.money < r.price ? 'disabled' : ''}>${fmtMoney(r.price)}</button>`}</div>`).join('');
    else if (tab === 'boats') {
      const own = s.boat && VEH[s.boat.type];
      body = (own ? `<div class="kitem own"><div><b>Yours: ${own.name}</b><small>${this.boatLive() ? 'Out on the water.' : 'Tied up at the dock out back.'}</small></div>${this.boatLive() ? '' : '<button data-buy="bring">Bring it round</button>'}</div>` : '')
        + BOATS.map((b) => `<div class="kitem"><div><b>${VEH[b.type].name}</b><small>${b.blurb}${own ? ' Trades in yours at half what you paid.' : ''}</small></div>${s.boat && s.boat.type === b.type ? '<em>Owned</em>' : `<button class="primary" data-buy="boat:${b.type}" ${d.money < b.price - this.tradeIn() ? 'disabled' : ''}>${fmtMoney(b.price - this.tradeIn())}</button>`}</div>`).join('')
        + `<p class="muted">Paint:</p><div class="row" id="kcols">${VEH.skiff.cols.map((c, i) => `<button class="sw${i === (this.pickCol || 0) ? ' on' : ''}" data-col="${i}" style="background:#${c.toString(16).padStart(6, '0')};width:34px;height:28px"></button>`).join('')}</div>`;
    } else if (tab === 'spots') body = `<p class="muted">Anywhere else only the small stuff bites. A spot of your own goes on your map.</p>` + FISH_SPOTS.map((sp) => `<div class="kitem"><div><b>${sp.name} <span class="stars">${'★'.repeat(sp.tier)}${'☆'.repeat(4 - sp.tier)}</span></b><small>${FISH[sp.tier].slice(0, 3).map((f) => f[0]).join(', ')}${sp.tier >= 3 ? ' · needs the offshore rod for the big ones' : ''}</small></div>${s.spots.includes(sp.id) ? '<em>Yours</em>' : `<button class="primary" data-buy="spot:${sp.id}" ${d.money < sp.price ? 'disabled' : ''}>${fmtMoney(sp.price)}</button>`}</div>`).join('');
    else body = s.cooler.length ? `<div class="klist">${s.cooler.map((f) => `<div><span>${escapeHtml(f.n)} · ${f.lb} lb</span><b>${fmtMoney(f.v)}</b></div>`).join('')}</div><div class="row"><button class="primary" data-buy="sellfish">Sell it all for ${fmtMoney(cool)}</button></div>` : '<p class="muted">Your fish box is empty. Go catch something!</p>';
    G.ui.dialog(`<div class="kshop tackle"><div class="khead"><span class="klogo">🎣</span><div><h2>Reel Deal Tackle &amp; Marine</h2><small>Islamorada · "${pick(['They\'re biting on the Hump this week.', 'Bonefish on the flats at high tide. Quiet feet.', 'Marlin came through the Stream on Tuesday. Big one.', 'You fish, I\'ll buy. Simple as that.'])}" · Skip</small></div></div>
      <div class="ktabs">${tabs.map(([id, n]) => `<button class="${id === tab ? 'on' : ''}" data-tab="${id}">${n}</button>`).join('')}</div><div class="kbody">${body}</div><p class="muted">You have ${fmtMoney(d.money)}${s.rod ? ` · ${RODS[s.rod - 1].name}` : ''}${this.hasBoat() ? '' : ' · no boat yet'}</p></div>`, (root) => {
      root.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => this.tackleShop(b.dataset.tab)));
      root.querySelectorAll('[data-col]').forEach((b) => b.addEventListener('click', () => { this.pickCol = +b.dataset.col; root.querySelectorAll('[data-col]').forEach((x) => x.classList.toggle('on', x === b)); }));
      root.querySelectorAll('[data-buy]').forEach((b) => b.addEventListener('click', () => { this.tackleBuy(b.dataset.buy); this.tackleShop(tab); }));
    }, true);
  }
  tradeIn() { const b = this.d.boat && BOATS.find((q) => q.type === this.d.boat.type); return b ? Math.round(b.price / 2) : 0; }
  tackleBuy(what) {
    const s = this.d, d = G.save.data, [k, v] = what.split(':');
    const pay = (n, label) => { if (!G.save.spend(n)) { G.ui.toast(`You need ${fmtMoney(n)}`); return false; } if (G.qb) G.qb.log(n, 'Reel Deal Tackle', label, 'out'); bus.emit('sound', 'cash'); return true; };
    if (k === 'rod') { const r = RODS[+v - 1]; if (s.rod < r.id && pay(r.price, r.name)) { s.rod = r.id; this.say('tackle', r.id === 2 ? 'Now you\'re fishing. Go find a marlin.' : 'Keep the drag loose and the tip up.'); } }
    else if (k === 'spot') { const sp = FISH_SPOTS.find((q) => q.id === v); if (sp && !s.spots.includes(sp.id) && pay(sp.price, sp.name)) { s.spots.push(sp.id); G.ui.toast(`📍 ${sp.name} is on your map. Sit still in your boat there and cast`, 4000); this.say('tackle', 'Don\'t tell anybody I gave you that one.'); } }
    else if (k === 'boat') {
      const b = BOATS.find((q) => q.type === v), cost = b.price - this.tradeIn();
      if (!b || (s.boat && s.boat.type === v)) return;
      const live = this.boatLive(); if (live && live.driver) { G.ui.toast('Bring your boat back first'); return; }
      if (!pay(cost, VEH[v].name)) return;
      if (live) G.vehicles.remove(live);
      s.boat = { type: v, paint: VEH[v].cols[this.pickCol || 0] };
      G.ui.bigText(VEH[v].name.toUpperCase(), '#29f0ff', 'Tied up at Reel Deal\'s dock');
      this.spawnAtDock('tackle');
      this.say('tackle', 'She\'s fuelled and the cooler\'s iced. Out back, on the dock.');
    } else if (k === 'bring') this.spawnAtDock('tackle');
    else if (k === 'sellfish') {
      const n = s.cooler.reduce((a, f) => a + f.v, 0);
      if (!n) return;
      s.cooler = []; G.save.addMoney(n); G.ui.moneyPop(n); if (G.qb) G.qb.log(n, 'Reel Deal Tackle', 'Your catch', 'in'); bus.emit('sound', 'cash');
      this.say('tackle', n > 5000 ? 'Now THAT is a fish box. Pleasure doing business.' : 'Good fish. Come back with more.');
    }
    G.save.dirty();
    void d;
  }
  spawnAtDock(id) {
    const b = this.d.boat;
    if (!b) return;
    const live = this.boatLive();
    if (live && live.driver) return;
    if (live) G.vehicles.remove(live);
    const [x, z, yaw] = id === 'tackle' ? [-860, 3102, 0] : [-2560, 4126, Math.PI];
    const v = G.vehicles.spawn(b.type, x, z, yaw, b.paint);
    Object.assign(v, { keep: true, owned: true, keysBoat: true }); v.y = -1.1;
    G.ui.toast(`🚤 Your ${v.def.name} is at the end of the dock`, 3000);
    G.minimap.setRoute(x, z, '🚤 Your boat');
  }
  // the Concierge / anywhere: brought round to the nearest bit of shore (the Moray's deckhand logic, port.js)
  deliver() { const b = this.d.boat; if (!b) return ['You don\'t have a boat in the Keys yet. Reel Deal in Islamorada sells them.']; return G.port.bringBoat({ type: b.type, paint: b.paint, flag: 'keysBoat' }); }

  diveShop(tab = 'gear') {
    if (this.keepers.dive) this.keepers.dive.wave = 1.5;
    const s = this.d, d = G.save.data, bagV = s.bag.reduce((a, f) => a + f.v, 0);
    const tabs = [['gear', 'Gear'], ['tips', 'Wreck tips'], ['sell', `Sell finds${s.bag.length ? ` (${s.bag.length})` : ''}`]];
    let body = '';
    if (tab === 'gear') body = GEAR.map((g) => `<div class="kitem"><div><b>${g.name}</b><small>${g.blurb}</small></div>${s.gear >= g.id ? '<em>Owned</em>' : `<button class="primary" data-buy="gear:${g.id}" ${d.money < g.price || s.gear < g.id - 1 ? 'disabled' : ''}>${fmtMoney(g.price)}</button>`}</div>`).join('') + '<p class="muted">You dive from a boat: sit right over a wreck you have a tip for, stopped, and go over the side.</p>';
    else if (tab === 'tips') body = WRECKS.map((w) => { const known = s.tips.includes(w.id), l = this.left(w); return `<div class="kitem"><div><b>${known ? escapeHtml(w.name) : 'A wreck nobody talks about'}</b><small>${known ? `${escapeHtml(w.what)} · ${l > 0.85 ? 'untouched' : l > 0.3 ? 'partly salvaged' : 'picked over, give it time'}` : `Worth maybe ${fmtMoney(Math.round(w.value * 0.8 / 1000) * 1000)}+ if you're thorough`}</small></div>${known ? '<em>On your map</em>' : `<button class="primary" data-buy="tip:${w.id}" ${d.money < w.tip ? 'disabled' : ''}>${fmtMoney(w.tip)}</button>`}</div>`; }).join('');
    else body = s.bag.length ? `<div class="klist">${s.bag.map((f) => `<div><span>${escapeHtml(f.n)}</span><b>${fmtMoney(f.v)}</b></div>`).join('')}</div><div class="row"><button class="primary" data-buy="sellbag">Sell it all for ${fmtMoney(bagV)}</button></div>` : '<p class="muted">Nothing in your salvage bag. Find a wreck.</p>';
    G.ui.dialog(`<div class="kshop dive"><div class="khead"><span class="klogo">🤿</span><div><h2>Doubloon Dive &amp; Salvage</h2><small>Key West · "${pick(['Every one of those wrecks has a story. Some of them have gold.', 'Don\'t go deeper than your air. I\'ve buried friends who did.', 'Barracuda don\'t want you. They want the shiny thing in your hand.', 'Bring it up, I\'ll weigh it, I\'ll pay you. Same day.'])}" · Dutch</small></div></div>
      <div class="ktabs">${tabs.map(([id, n]) => `<button class="${id === tab ? 'on' : ''}" data-tab="${id}">${n}</button>`).join('')}</div><div class="kbody">${body}</div><p class="muted">You have ${fmtMoney(d.money)}${s.gear ? ` · ${GEAR[s.gear - 1].name}` : ' · no gear yet'}${this.hasBoat() ? '' : ' · you\'ll need a boat (Reel Deal, Islamorada)'}</p></div>`, (root) => {
      root.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => this.diveShop(b.dataset.tab)));
      root.querySelectorAll('[data-buy]').forEach((b) => b.addEventListener('click', () => { this.diveBuy(b.dataset.buy); this.diveShop(tab); }));
    }, true);
  }
  diveBuy(what) {
    const s = this.d, [k, v] = what.split(':');
    const pay = (n, label) => { if (!G.save.spend(n)) { G.ui.toast(`You need ${fmtMoney(n)}`); return false; } if (G.qb) G.qb.log(n, 'Doubloon Dive', label, 'out'); bus.emit('sound', 'cash'); return true; };
    if (k === 'gear') { const g = GEAR[+v - 1]; if (s.gear === g.id - 1 && pay(g.price, g.name)) { s.gear = g.id; this.say('dive', g.id === 2 ? 'Twins. Now you can actually look around down there.' : 'Fits you fine. Breathe slow.'); } }
    else if (k === 'tip') { const w = WRECKS.find((q) => q.id === v); if (w && !s.tips.includes(w.id) && pay(w.tip, 'Wreck tip')) { s.tips.push(w.id); G.ui.toast(`⚓ ${w.name} (${w.what}) is on your map`, 4200); this.say('dive', `The ${w.name}. ${w.value > 200000 ? 'Half the Keys have looked for her. Don\'t make me regret it.' : 'Mind the current out there.'}`); } }
    else if (k === 'sellbag') {
      const n = s.bag.reduce((a, f) => a + f.v, 0);
      if (!n) return;
      s.bag = []; G.save.addMoney(n); G.ui.moneyPop(n); if (G.qb) G.qb.log(n, 'Doubloon Dive', 'Salvage', 'in'); bus.emit('sound', 'cash');
      G.save.data.stats.salvage = (G.save.data.stats.salvage || 0) + n;
      this.say('dive', n > 100000 ? 'Lord. Sit down, I\'ll get the big scale.' : 'Nice pieces. I\'ll clean them up.');
    }
    G.save.dirty();
  }

  // ------------------------------------------------------------ fishing
  cast(v) {
    if (this.fish || this.dive) return;
    const cap = COOLER[v.type] || 8;
    if (this.d.cooler.length >= cap) { G.ui.toast(`🧊 The fish box is full (${cap}). Sell at Reel Deal in Islamorada`, 3500); return; }
    const sp = this.spotAt(v.x, v.z), tier = sp && sp.own ? sp.s.tier : 0;
    this.fish = { v, tier, spot: sp && sp.own ? sp.s : null, stage: 'wait', t: 0, bite: rand(3, 8) - tier * 0.5, hold: false, side: Math.random() < 0.5 ? 1 : -1, ox: v.x, oz: v.z };
    this.ui(true);
    bus.emit('sound', 'click');
  }
  press(down) {
    const F = this.fish;
    if (!F) return;
    if (down && F.stage === 'bite') { this.hook(); return; }
    F.hold = down;
  }
  hook() {
    const F = this.fish, s = this.d, table = FISH[F.tier];
    let r = Math.random() * table.reduce((a, f) => a + f[4], 0), def = table[0];
    for (const f of table) { r -= f[4]; if (r <= 0) { def = f; break; } }
    const k = Math.pow(Math.random(), 1.8), lb = Math.round((def[1] + (def[2] - def[1]) * k) * 10) / 10;
    F.def = def; F.lb = lb; F.k = k;
    F.stage = 'fight'; F.t = 0; F.p = 0.3; F.f = 0.5; F.fv = 0; F.z = 0.35; F.zv = 0; F.jerk = 0;
    F.zw = s.rod >= 2 ? 0.3 : 0.24; F.wild = 0.35 + F.tier * 0.12 + k * 0.35;
    F.snap = s.rod < 2 && lb > 30;
    bus.emit('sound', 'ui');
  }
  updateFish(dt) {
    const F = this.fish, v = F.v, pc = G.player.char;
    if (v.removed || v.destroyed || pc.vehicle !== v || G.player.state !== 'alive' || dist(v.x, v.z, F.ox, F.oz) > 6 || Math.abs(v.speed) > 2.5) { this.stopFishing(F.stage === 'fight' ? '🎣 The line went slack. It got away.' : null); return; }
    F.t += dt;
    if (F.stage === 'wait' && F.t > F.bite) { F.stage = 'bite'; F.t = 0; bus.emit('sound', 'click'); }
    else if (F.stage === 'bite' && F.t > 1.4) { this.stopFishing('🎣 Too slow! It spat the hook.'); return; }
    else if (F.stage === 'fight') {
      // the fish darts about (faster + jerkier the bigger and wilder it is); your zone rises while you hold
      F.jerk -= dt;
      if (F.jerk <= 0) { F.jerk = rand(0.4, 1.4) / F.wild; F.ft = clamp(F.f + rand(-0.5, 0.5) * F.wild * 1.3, 0.04, 0.96); }
      F.fv += ((F.ft - F.f) * 6 * F.wild - F.fv * 3.2) * dt; F.f = clamp(F.f + F.fv * dt, 0.02, 0.98);
      F.zv += (F.hold ? 2.6 : -2.2) * dt; F.zv *= Math.exp(-1.6 * dt); F.z += F.zv * dt;
      if (F.z < 0) { F.z = 0; F.zv = Math.max(0, F.zv) * -0.3; } if (F.z > 1 - F.zw) { F.z = 1 - F.zw; F.zv = Math.min(0, F.zv) * -0.3; }
      const inZone = F.f > F.z && F.f < F.z + F.zw;
      F.p += (inZone ? 0.24 / (0.8 + F.k * 0.6) : -0.16) * dt;
      if (F.snap && F.p > 0.55) { this.stopFishing(`💥 Snap! Something huge (a ${F.def[0].toLowerCase()}) broke your line. The offshore rod would have held it`); return; }
      if (F.p <= 0) { this.stopFishing('🎣 It threw the hook and it\'s gone.'); return; }
      if (F.p >= 1) { this.landFish(); return; }
    }
    this.drawGear(dt);
    this.ui(false);
  }
  landFish() {
    const F = this.fish, s = this.d, d = G.save.data;
    const v = Math.max(5, Math.round(F.lb * F.def[3]));
    s.cooler.push({ n: F.def[0], lb: F.lb, v });
    d.stats.fish = (d.stats.fish || 0) + 1;
    if (!s.best || v > s.best.v) s.best = { n: F.def[0], lb: F.lb, v };
    G.save.dirty();
    bus.emit('sound', v > 2500 ? 'passed' : 'cash');
    if (v > 2500) G.ui.bigText(F.def[0].toUpperCase(), '#29f0ff', `${F.lb} lb · ${fmtMoney(v)}`);
    G.ui.toast(`🐟 ${F.def[0]} · ${F.lb} lb · worth ${fmtMoney(v)} at Reel Deal (${s.cooler.length}/${COOLER[F.v.type] || 8} in the box)`, 3600);
    this.stopFishing();
  }
  stopFishing(msg) {
    if (!this.fish) return;
    this.fish = null;
    for (const o of Object.values(this.gear)) o.visible = false;
    if (this.fishEl) this.fishEl.style.display = 'none';
    if (msg) G.ui.toast(msg, 3400);
  }
  drawGear() {
    const F = this.fish, v = F.v, { rod, bob, line } = this.gear, t = G.t || 0;
    const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw), rx = -fz * F.side, rz = fx * F.side;
    const seat = v.def.seat || [0, 0.8, 0], bx = v.x + rx * (v.def.wid / 2 - 0.2) - fx * (v.def.len * 0.2), bz = v.z + rz * (v.def.wid / 2 - 0.2) - fz * (v.def.len * 0.2);
    rod.visible = bob.visible = line.visible = true;
    rod.position.set(bx, v.y + seat[1] - 0.2, bz);
    const bend = F.stage === 'fight' ? 0.35 + Math.sin(t * 9) * 0.08 : F.stage === 'bite' ? 0.2 : 0;
    rod.rotation.set(0, 0, 0); rod.rotation.order = 'YXZ'; rod.rotation.y = Math.atan2(rx, rz); rod.rotation.x = 0.75 + bend;
    rod.updateMatrixWorld();
    const tip = new THREE.Vector3(0, 2.6, 0).applyMatrix4(rod.matrixWorld);
    const dip = F.stage === 'bite' ? -0.25 + Math.sin(t * 22) * 0.1 : F.stage === 'fight' ? -0.1 + Math.sin(t * 13) * 0.12 : Math.sin(t * 2.2) * 0.05;
    const out = F.stage === 'fight' ? 9 - F.p * 6 : 11;
    bob.position.set(v.x + rx * (v.def.wid / 2 + out), -1.55 + dip, v.z + rz * (v.def.wid / 2 + out));
    const p = line.geometry.attributes.position; p.setXYZ(0, tip.x, tip.y, tip.z); p.setXYZ(1, bob.position.x, bob.position.y, bob.position.z); p.needsUpdate = true;
  }
  ui(open) {
    let el = this.fishEl;
    if (!el) {
      el = this.fishEl = document.createElement('div'); el.id = 'fishui';
      el.innerHTML = '<div class="fhead"></div><div class="fgame"><div class="fbar"><i class="fzone"></i><i class="ffish">🐟</i></div><div class="fprog"><i></i></div></div><div class="fbtns"><button class="freel">HOLD</button><button class="fquit">Reel in</button></div>';
      document.body.appendChild(el);
      const reel = el.querySelector('.freel');
      const dn = (e) => { e.preventDefault(); this.press(true); }, up = (e) => { e.preventDefault(); this.press(false); };
      reel.addEventListener('pointerdown', dn); reel.addEventListener('pointerup', up); reel.addEventListener('pointercancel', up); reel.addEventListener('pointerleave', up);
      el.querySelector('.fquit').addEventListener('click', () => this.stopFishing('🎣 You reeled in.'));
      this.fel = { head: el.querySelector('.fhead'), game: el.querySelector('.fgame'), zone: el.querySelector('.fzone'), fish: el.querySelector('.ffish'), prog: el.querySelector('.fprog i'), reel, quit: el.querySelector('.fquit') };
    }
    const F = this.fish, E = this.fel;
    if (!F) return;
    if (open) el.style.display = '';
    el.className = 'st-' + F.stage;
    const where = F.spot ? F.spot.name : 'Open water';
    E.head.innerHTML = F.stage === 'wait' ? `🎣 Line in the water… <small>${escapeHtml(where)}${F.spot ? ' ' + '★'.repeat(F.tier) : ' · small fry'}</small>` : F.stage === 'bite' ? '❗ FISH ON! TAP NOW!' : `Hold to reel: keep the 🐟 in the green <small>${F.snap ? 'It feels heavy…' : ''}</small>`;
    E.reel.textContent = F.stage === 'bite' ? 'STRIKE!' : F.stage === 'fight' ? (F.hold ? 'REELING' : 'HOLD') : 'Waiting…';
    E.reel.disabled = F.stage === 'wait';
    E.game.style.display = F.stage === 'fight' ? '' : 'none';
    if (F.stage === 'fight') {
      E.zone.style.bottom = (F.z * 100) + '%'; E.zone.style.height = (F.zw * 100) + '%';
      E.fish.style.bottom = `calc(${F.f * 100}% - 11px)`;
      E.zone.classList.toggle('in', F.f > F.z && F.f < F.z + F.zw);
      E.prog.style.height = (clamp(F.p, 0, 1) * 100) + '%';
    }
  }

  // ------------------------------------------------------------ diving
  startDive(w, v) {
    if (this.dive || this.fish) return;
    const s = this.d, air = GEAR[s.gear - 1].air, left = this.left(w);
    // the wreck + what's left on it (a fixed layout per wreck, the values scale with what's left)
    const steel = w.what.includes('trawler') || w.what.includes('Liberty');
    const L = 70, seabed = (x) => 26 + Math.sin(x * 0.21) * 0.9 + Math.sin(x * 0.07 + 1.3) * 1.6;
    const kinds = steel
      ? [['Ship\'s bell', 1.4, '🔔'], ['Brass porthole', 0.8, '⭕'], ['Compass binnacle', 1.0, '🧭'], ['Crate of whiskey', 0.6, '📦'], ['Captain\'s safe', 3.2, '🔒'], ['Pocket watch', 0.5, '⌚'], ['Silver dollars', 0.5, '🪙']]
      : [['Gold doubloons', 1.0, '🪙'], ['Silver bar', 1.2, '▬'], ['Gold bar', 2.4, '▬'], ['Emerald', 1.6, '💎'], ['Astrolabe', 2.0, '🧭'], ['Gold chain', 1.1, '📿'], ['Treasure chest', 5.0, '🧰'], ['Pieces of eight', 0.6, '🪙']];
    let seed = w.id.split('').reduce((a, c) => a * 31 + c.charCodeAt(0), 7) >>> 0;
    const R = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    const items = [];
    const n = 14 + Math.round(R() * 5), pool = w.value * left * rand(0.85, 1.1);
    for (let i = 0; i < n; i++) {
      const kd = kinds[i === 0 ? kinds.length - (steel ? 3 : 2) : Math.floor(R() * kinds.length)];
      const x = 12 + R() * (L - 24), y = seabed(x) - 0.4 - R() * (R() < 0.3 ? 6 : 1.2);
      items.push({ x, y, n: kd[0], w: kd[1], ic: kd[2], v: 0, got: false, big: kd[1] >= 3, pry: 0 });
    }
    const tw = items.reduce((a, it) => a + it.w, 0);
    for (const it of items) it.v = Math.max(50, Math.round(pool * it.w / tw / 10) * 10);
    const D = this.dive = {
      w, v, L, seabed, steel, items, air, airMax: air, x: 8, y: 1.5, vx: 0, vy: 0, t: 0, got: 0, bagV: 0, stage: 'down', fade: 1, keys: {}, stick: null, hurt: 0,
      cuda: [{ x: 50, y: 14, d: 1, sp: 3.2 }, { x: 20, y: 20, d: -1, sp: 2.4 }].slice(0, w.value > 60000 ? 2 : 1),
      school: Array.from({ length: 22 }, () => ({ x: rand(0, L), y: rand(4, 22), d: Math.random() < 0.5 ? 1 : -1, ph: rand(0, 6) })),
      snow: Array.from({ length: 70 }, () => ({ x: rand(0, L), y: rand(0, 30), s: rand(0.5, 1.6) })),
      bubbles: [], left0: left, pos: { x: v.x, z: v.z, yaw: v.yaw },
    };
    G.input.blockKeys = true; G.uiOpen = true;
    if (G.input.unlock) G.input.unlock();
    this.diveEl(true);
    bus.emit('sound', 'splash', v.x, v.z);
    G.ui.toast(`🤿 Over the side onto the ${w.name}. ${air} seconds of air`, 3000);
    void D;
  }
  diveKey(code, down) {
    const D = this.dive; if (!D) return;
    const m = { KeyW: 'u', ArrowUp: 'u', KeyS: 'd', ArrowDown: 'd', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r', Space: 'u' }[code];
    if (m) D.keys[m] = down;
    if (down && code === 'Escape') this.surface();
  }
  diveEl(open) {
    let el = this.dEl;
    if (!el) {
      el = this.dEl = document.createElement('div'); el.id = 'diveui';
      el.innerHTML = '<canvas></canvas><div class="dhud"><div class="dair"><i></i><span></span></div><div class="dinfo"></div><button class="dup">⬆ Surface</button></div><div class="dmsg"></div>';
      document.body.appendChild(el);
      const cv = el.querySelector('canvas');
      cv.addEventListener('pointerdown', (e) => { if (!this.dive) return; cv.setPointerCapture(e.pointerId); this.dive.stick = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: 0, y: 0 }; });
      cv.addEventListener('pointermove', (e) => { const st = this.dive && this.dive.stick; if (!st || st.id !== e.pointerId) return; st.x = clamp((e.clientX - st.x0) / 60, -1, 1); st.y = clamp((e.clientY - st.y0) / 60, -1, 1); });
      const end = (e) => { const st = this.dive && this.dive.stick; if (st && st.id === e.pointerId) this.dive.stick = null; };
      cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
      el.querySelector('.dup').addEventListener('click', () => this.surface());
      this.del = { cv, ctx: cv.getContext('2d'), air: el.querySelector('.dair i'), airT: el.querySelector('.dair span'), info: el.querySelector('.dinfo'), msg: el.querySelector('.dmsg') };
    }
    el.style.display = open ? '' : 'none';
  }
  surface(lost) {
    const D = this.dive;
    if (!D || D.stage === 'up') return;
    D.stage = 'up'; D.t = 0; D.lost = !!lost;
  }
  endDive() {
    const D = this.dive, s = this.d;
    this.dive = null; this.diveEl(false);
    G.input.blockKeys = false; G.uiOpen = false;
    const got = D.items.filter((it) => it.got);
    if (D.lost || !got.length) { G.ui.toast(D.lost ? '😵 You ran out of air and bolted for the surface. The bag went to the bottom.' : '🤿 Back aboard, empty-handed.', 4200); return; }
    for (const it of got) s.bag.push({ n: it.n, v: it.v });
    const tot = got.reduce((a, it) => a + it.v, 0), all = D.items.reduce((a, it) => a + it.v, 0) || 1;
    s.wrecks[D.w.id] = { left: Math.max(0, D.left0 * (1 - tot / all)), t: Date.now() };
    G.save.dirty();
    bus.emit('sound', 'passed');
    G.ui.bigText('SALVAGE', '#f2c230', `${got.length} piece${got.length > 1 ? 's' : ''} · about ${fmtMoney(tot)}`);
    G.ui.toast('🧰 Dutch at Doubloon Dive (Key West) pays for everything in your salvage bag', 4200);
  }
  updateDive(dt) {
    const D = this.dive, v = D.v;
    if (!v.removed) { v.x = D.pos.x; v.z = D.pos.z; v.vx = v.vz = 0; v.speed = 0; }
    D.t += dt;
    if (D.stage === 'up') {
      D.vy = -6; D.y += D.vy * dt; D.fade = clamp(D.t / 1.4, 0, 1);
      if (D.t > 1.5) { this.endDive(); return; }
    } else {
      D.fade = Math.max(0, 1 - D.t / 1.2);
      // swim: stick or keys; slow, floaty, a touch of buoyancy
      let ix = (D.keys.r ? 1 : 0) - (D.keys.l ? 1 : 0), iy = (D.keys.d ? 1 : 0) - (D.keys.u ? 1 : 0);
      if (D.stick) { ix = D.stick.x; iy = D.stick.y; }
      const il = Math.hypot(ix, iy); if (il > 1) { ix /= il; iy /= il; }
      D.vx += (ix * 5.2 - D.vx) * Math.min(1, dt * 2.4); D.vy += (iy * 4.4 - D.vy - 0.25) * Math.min(1, dt * 2.4);
      D.x = clamp(D.x + D.vx * dt, 1, D.L - 1); D.y = clamp(D.y + D.vy * dt, 0.6, D.seabed(D.x) - 0.5);
      if (ix) D.face = Math.sign(ix);
      D.air -= dt * (1 + D.y / 40);
      if (D.y < 1.2 && D.t > 3 && iy < -0.2) { this.surface(); }
      if (D.air <= 0) { D.air = 0; this.surface(true); }
      // pick-ups (the chest / the safe take a second of prying)
      for (const it of D.items) {
        if (it.got || Math.hypot(it.x - D.x, it.y - D.y) > (it.big ? 1.6 : 1.1)) { it.pry = 0; continue; }
        if (it.big) { it.pry += dt; if (it.pry < 1.2) continue; }
        it.got = true; D.got++; D.bagV += it.v; D.flash = { t: 1.4, text: `${it.ic} ${it.n} +${fmtMoney(it.v)}` };
        bus.emit('sound', it.big ? 'cash' : 'click');
      }
      // the barracuda: patrols, and lunges if you swim close; a bite costs air
      for (const c of D.cuda) {
        const dx = D.x - c.x, dy = D.y - c.y, dd = Math.hypot(dx, dy);
        if (dd < 7 && D.hurt <= 0) { c.x += dx / dd * c.sp * 2.2 * dt; c.y += dy / dd * c.sp * 1.4 * dt; c.d = Math.sign(dx) || c.d; }
        else { c.x += c.d * c.sp * dt; c.y += Math.sin(D.t * 0.7 + c.x * 0.1) * 0.6 * dt; if (c.x < 4 || c.x > D.L - 4) c.d *= -1; }
        if (dd < 1.2 && D.hurt <= 0) { D.air = Math.max(0, D.air - 8); D.hurt = 1.6; D.vx -= Math.sign(dx || 1) * -6; D.flash = { t: 1.4, text: '🩸 Barracuda! -8 s air', bad: true }; bus.emit('sound', 'punch'); }
      }
      D.hurt -= dt;
      if (Math.random() < dt * 3) D.bubbles.push({ x: D.x + (D.face || 1) * 0.4, y: D.y - 0.5, r: rand(0.08, 0.2) });
    }
    for (const b of D.bubbles) { b.y -= dt * 2.4; b.x += Math.sin(b.y * 3) * dt * 0.3; }
    D.bubbles = D.bubbles.filter((b) => b.y > 0);
    if (D.flash) { D.flash.t -= dt; if (D.flash.t <= 0) D.flash = null; }
    this.drawDive();
  }
  drawDive() {
    const D = this.dive, E = this.del, cv = E.cv, x = E.ctx, dpr = Math.min(2, devicePixelRatio || 1);
    const W = innerWidth, H = innerHeight;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    const k = Math.max(W / 26, H / 17), cx = clamp(D.x, W / k / 2, D.L - W / k / 2), cy = clamp(D.y, H / k / 2 - 2, 31 - H / k / 2);
    const X = (wx) => (wx - cx) * k + W / 2, Y = (wy) => (wy - cy) * k + H / 2;
    // water: lighter up top, ink-dark at the bottom; god rays from the surface
    const g = x.createLinearGradient(0, Y(-1), 0, Y(31));
    g.addColorStop(0, '#2fb6d0'); g.addColorStop(0.35, '#0f6f96'); g.addColorStop(1, '#03203a');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.save(); x.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 6; i++) { const rx = X(i * 13 + Math.sin(D.t * 0.2 + i) * 3); x.fillStyle = 'rgba(180,240,255,0.05)'; x.beginPath(); x.moveTo(rx - 0.8 * k, Y(0)); x.lineTo(rx + 0.8 * k, Y(0)); x.lineTo(rx + 5 * k, Y(30)); x.lineTo(rx + 1 * k, Y(30)); x.fill(); }
    x.restore();
    if (Y(0) > 0) { x.fillStyle = 'rgba(220,250,255,0.55)'; x.fillRect(0, Y(0) - 3, W, 3); }
    // marine snow
    x.fillStyle = 'rgba(255,255,255,0.35)';
    for (const p of D.snow) { const sy = (p.y + D.t * 0.3 * p.s) % 30; x.fillRect(X(p.x), Y(sy), p.s * 1.2, p.s * 1.2); }
    // a school of little fish
    x.fillStyle = 'rgba(200,230,255,0.55)';
    for (const f of D.school) { f.x += f.d * 1.2 * 0.016; if (f.x < 0) f.x = D.L; if (f.x > D.L) f.x = 0; const fx = X(f.x), fy = Y(f.y + Math.sin(D.t + f.ph) * 0.3); x.beginPath(); x.ellipse(fx, fy, 0.22 * k, 0.08 * k, 0, 0, 6.29); x.fill(); x.beginPath(); x.moveTo(fx - f.d * 0.2 * k, fy); x.lineTo(fx - f.d * 0.35 * k, fy - 0.08 * k); x.lineTo(fx - f.d * 0.35 * k, fy + 0.08 * k); x.fill(); }
    // the wreck: a dark broken hull on its side, ribs, a snapped mast (or a steel hull + bridge)
    const mid = D.L / 2, by = D.seabed(mid);
    x.fillStyle = '#0b2233'; x.strokeStyle = '#123247'; x.lineWidth = Math.max(2, 0.18 * k);
    x.save(); x.translate(X(mid), Y(by)); x.rotate(D.steel ? -0.06 : 0.1);
    if (D.steel) {
      x.beginPath(); x.moveTo(-16 * k, 0); x.lineTo(-15 * k, -5 * k); x.lineTo(14 * k, -5 * k); x.lineTo(17 * k, -1.5 * k); x.lineTo(15 * k, 0); x.fill();
      x.fillRect(-6 * k, -9 * k, 7 * k, 4 * k); x.fillRect(-4 * k, -12 * k, 1.2 * k, 3 * k);
      x.fillStyle = '#16384f'; for (let i = -12; i < 12; i += 3) { x.beginPath(); x.arc(i * k, -3 * k, 0.4 * k, 0, 6.29); x.fill(); }
    } else {
      x.beginPath(); x.moveTo(-15 * k, -1 * k); x.quadraticCurveTo(-14 * k, -7 * k, -10 * k, -7.5 * k); x.lineTo(9 * k, -7 * k); x.quadraticCurveTo(13 * k, -6 * k, 15 * k, -2 * k); x.lineTo(13 * k, 0); x.lineTo(-13 * k, 0); x.fill();
      x.strokeStyle = '#0b2233'; for (let i = -9; i < 10; i += 2.2) { x.beginPath(); x.moveTo(i * k, -7 * k); x.quadraticCurveTo((i + 1) * k, -10 * k, (i + 0.4) * k, -11 * k); x.stroke(); }
      x.save(); x.rotate(-0.7); x.fillStyle = '#0b2233'; x.fillRect(-2 * k, -16 * k, 0.6 * k, 10 * k); x.restore();
      x.fillStyle = '#16384f'; for (let i = -10; i < 10; i += 4) x.fillRect(i * k, -4.6 * k, 1.1 * k, 0.8 * k);
    }
    x.restore();
    // the seabed: sand, sea fans, coral heads
    x.fillStyle = '#c9b27a';
    x.beginPath(); x.moveTo(X(0), H); for (let wx = 0; wx <= D.L; wx += 1) x.lineTo(X(wx), Y(D.seabed(wx))); x.lineTo(X(D.L), H); x.fill();
    x.fillStyle = 'rgba(3,32,58,0.45)'; x.fillRect(0, Y(29), W, H);
    for (let i = 0; i < 18; i++) { const wx = (i * 7.3 + 3) % D.L, wy = D.seabed(wx); x.fillStyle = ['#d65a7a', '#e8a33c', '#7a4fd0', '#3fbf9f'][i % 4]; x.beginPath(); x.ellipse(X(wx), Y(wy), 0.6 * k, 0.9 * k, Math.sin(D.t + i) * 0.1, Math.PI, 0); x.fill(); }
    // the loot, glinting
    for (const it of D.items) {
      if (it.got) continue;
      const ix = X(it.x), iy = Y(it.y), tw = 0.5 + 0.5 * Math.sin(D.t * 4 + it.x);
      x.fillStyle = `rgba(255,230,140,${0.18 + tw * 0.25})`; x.beginPath(); x.arc(ix, iy, (it.big ? 1.1 : 0.7) * k, 0, 6.29); x.fill();
      x.font = `${Math.round((it.big ? 0.95 : 0.7) * k)}px system-ui, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(it.ic, ix, iy);
      if (it.pry > 0) { x.strokeStyle = '#ffe14d'; x.lineWidth = 3; x.beginPath(); x.arc(ix, iy, 1.2 * k, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * it.pry / 1.2); x.stroke(); }
    }
    // the barracuda
    for (const c of D.cuda) { const bx = X(c.x), by2 = Y(c.y); x.fillStyle = '#8fa6b3'; x.beginPath(); x.ellipse(bx, by2, 1.3 * k, 0.22 * k, 0, 0, 6.29); x.fill(); x.beginPath(); x.moveTo(bx - c.d * 1.2 * k, by2); x.lineTo(bx - c.d * 1.7 * k, by2 - 0.35 * k); x.lineTo(bx - c.d * 1.7 * k, by2 + 0.35 * k); x.fill(); x.fillStyle = '#111'; x.fillRect(bx + c.d * 0.9 * k, by2 - 0.06 * k, 0.1 * k, 0.1 * k); }
    // you: a diver with a yellow tank, kicking
    { const dx = X(D.x), dy = Y(D.y), f = D.face || 1, kick = Math.sin(D.t * 7) * 0.25 * k;
      x.save(); x.translate(dx, dy); x.scale(f, 1);
      if (D.hurt > 0 && Math.floor(D.t * 12) % 2) x.globalAlpha = 0.5;
      x.fillStyle = '#ffd23f'; x.fillRect(-0.6 * k, -0.5 * k, 1.0 * k, 0.3 * k);
      x.fillStyle = '#15181c'; x.beginPath(); x.ellipse(0, 0, 0.9 * k, 0.28 * k, 0, 0, 6.29); x.fill();
      x.fillStyle = '#e8b48a'; x.beginPath(); x.arc(0.95 * k, -0.05 * k, 0.24 * k, 0, 6.29); x.fill();
      x.fillStyle = '#29f0ff'; x.fillRect(0.98 * k, -0.15 * k, 0.22 * k, 0.12 * k);
      x.fillStyle = '#15181c'; x.fillRect(-1.6 * k, -0.08 * k + kick, 0.8 * k, 0.1 * k); x.fillRect(-1.6 * k, 0.05 * k - kick, 0.8 * k, 0.1 * k);
      x.fillStyle = '#ff6a1a'; x.fillRect(-2.0 * k, -0.12 * k + kick, 0.45 * k, 0.18 * k); x.fillRect(-2.0 * k, 0.02 * k - kick, 0.45 * k, 0.18 * k);
      x.restore(); }
    x.fillStyle = 'rgba(220,250,255,0.6)'; for (const b of D.bubbles) { x.beginPath(); x.arc(X(b.x), Y(b.y), b.r * k, 0, 6.29); x.fill(); }
    // a dark vignette that closes in as the air runs out; the fade in/out
    const low = 1 - clamp(D.air / 20, 0, 1), vg = x.createRadialGradient(W / 2, H / 2, Math.min(W, H) * (0.6 - low * 0.3), W / 2, H / 2, Math.max(W, H) * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, `rgba(0,0,0,${0.55 + low * 0.35})`); x.fillStyle = vg; x.fillRect(0, 0, W, H);
    if (D.fade > 0) { x.fillStyle = `rgba(0,20,30,${D.fade})`; x.fillRect(0, 0, W, H); }
    // HUD
    E.air.style.width = (D.air / D.airMax * 100) + '%'; E.air.classList.toggle('low', D.air < 15);
    E.airT.textContent = `AIR ${Math.ceil(D.air)}s`;
    E.info.innerHTML = `${escapeHtml(D.w.name)} · ${Math.round(D.y)} m · 🧰 ${D.got} · ${fmtMoney(D.bagV)}${D.items.some((it) => it.big && !it.got) ? '<br><small>The big one takes a second to pry loose</small>' : ''}`;
    E.msg.textContent = D.flash ? D.flash.text : D.y < 3 && D.t > 3 ? '⬆ Swim up to surface' : D.t < 3 ? 'Drag (or WASD) to swim · grab whatever glints' : '';
    E.msg.className = 'dmsg' + (D.flash && D.flash.bad ? ' bad' : '');
  }
}
