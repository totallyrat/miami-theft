// The Keys at sea. Reel Deal Tackle & Marine (Islamorada) sells rods, boats and the good fishing spots and buys your
// catch; Doubloon Dive & Salvage (Key West) sells dive gear and wreck tips and buys what you bring up.
// Fishing: stand at the edge of your deck (or on a pier) with a rod, cast, wait for the bite, tap, then the fight (hold
// to lift the green zone, keep the fish inside it until the bar fills). Anywhere bites small stuff; your own spots bite
// what they're known for. Diving: over a wreck you have a tip for, head first off the deck and down to it (dive.js).
import * as THREE from './three.js';
import { G, bus, clamp, dist, rand, pick, fmtMoney, escapeHtml } from './game.js';
import { KEYS_SHOPS, FISH_SPOTS, WRECKS } from './map.js';
import { Character } from './characters.js';
import { VEH } from './vehicles.js';
import { GeoBuilder, F as FL } from './models.js';
import { MAT } from './render.js';
import { DECKS } from './decks.js';
import { Dive } from './dive.js';
import { onPier } from './bay.js';

export const RODS = [
  { id: 1, name: 'Spinning rod', price: 800, blurb: 'Flats, channels and bridges. Good for anything up to about 30 lb.' },
  { id: 2, name: 'Offshore rod', price: 14000, blurb: 'Heavy rod, big reel, 80 lb line: reef fish and big game. Nothing snaps it.' },
];
export const BOATS = [
  { type: 'skiff', price: 28000, cooler: 12, blurb: 'Shallow draft for the flats, a poling platform, a cooler seat. Fish box for 12.' },
  { type: 'sportfish', price: 185000, cooler: 30, blurb: 'Flybridge, tuna tower, outriggers, a fighting chair. Fish box for 30. Built for the Gulf Stream.' },
];
export const GEAR = [
  { id: 1, name: 'Dive kit', price: 18000, air: 110, blurb: 'Mask, fins, a BCD and one tank: about a minute and a half down there.' },
  { id: 2, name: 'Twin tanks', price: 45000, air: 200, blurb: 'Two tanks on a band. Nearly three minutes to look around.' },
];
const BUCKET = 5; // what you can carry off a pier
// by tier: [name, min lb, max lb, $ per lb, odds]
const FISH = [
  [['Pinfish', 0.3, 1, 12, 5], ['Grunt', 0.5, 2, 14, 5], ['Mangrove snapper', 1, 5, 20, 3], ['Hardhead catfish', 1, 4, 8, 3], ['Ladyfish', 1, 4, 15, 2]],
  [['Bonefish', 3, 12, 55, 3], ['Redfish', 4, 18, 32, 3], ['Snook', 4, 22, 38, 3], ['Spotted seatrout', 2, 8, 26, 3], ['Mangrove snapper', 1, 6, 20, 2]],
  [['Tarpon', 30, 140, 20, 2], ['Permit', 10, 35, 46, 3], ['Mutton snapper', 5, 18, 40, 4], ['Gag grouper', 6, 30, 34, 3], ['Jack crevalle', 6, 25, 13, 3]],
  [['Black grouper', 12, 60, 38, 3], ['Hogfish', 4, 14, 58, 3], ['Yellowtail snapper', 2, 6, 50, 4], ['Great barracuda', 10, 45, 15, 3], ['Cobia', 15, 60, 32, 2]],
  [['Mahi-mahi', 10, 45, 44, 4], ['Sailfish', 40, 100, 58, 2], ['Wahoo', 20, 80, 50, 3], ['Yellowfin tuna', 30, 160, 40, 2], ['Blue marlin', 150, 600, 46, 1]],
];
const _tip = new THREE.Vector3();
const REGEN = 45 * 60e3; // a picked-over wreck silts back up in 45 minutes
const SKIP = 'cit09', DUTCH = 'cit12';

export class Sea {
  constructor(scene) {
    this.scene = scene;
    this.fish = null; this.dive = null; this.keepers = {};
    // the rod + line + bobber you see while fishing (re-used)
    const rb = new GeoBuilder(); // butt at the hip, tip at y 2.6, the reel hanging underneath
    rb.cyl(0, -0.2, 0, 0.017, 0.05, 10, 0x15171b); rb.cyl(0, -0.16, 0, 0.0155, 0.26, 10, 0xc39a63); rb.cyl(0, 0.1, 0, 0.012, 0.14, 10, 0x24272d, FL.METAL); rb.cyl(0, 0.24, 0, 0.0155, 0.24, 10, 0xc39a63, 255, 'y', 0.011);
    rb.cyl(0, 0.48, 0, 0.0085, 1.0, 8, 0x1e3a5c, 255, 'y', 0.0055); rb.cyl(0, 1.48, 0, 0.0055, 1.12, 6, 0x1e3a5c, 255, 'y', 0.002);
    rb.boxMM(-0.006, 0.12, 0.01, 0.006, 0.21, 0.075, 0x8f979d, FL.METAL); rb.cyl(0, 0.1, 0.1, 0.036, 0.075, 14, 0xc8ced2, FL.METAL); rb.cyl(0, 0.175, 0.1, 0.03, 0.045, 14, 0xe6e2cf); rb.cyl(0, 0.22, 0.1, 0.034, 0.012, 14, 0xc8ced2, FL.METAL); rb.cyl(0.036, 0.135, 0.1, 0.005, 0.07, 6, 0x8f979d, FL.METAL, 'x'); rb.cyl(0.1, 0.11, 0.1, 0.011, 0.05, 8, 0x15171b);
    for (const [y, r] of [[0.75, 0.02], [1.15, 0.015], [1.55, 0.012], [1.95, 0.009], [2.3, 0.007]]) for (let i = 0; i < 8; i++) { const a = i / 8 * 6.2832, e = (i + 1) / 8 * 6.2832, q = r + 0.008; rb.quad([Math.cos(a) * r, y - 0.002, q + Math.sin(a) * r], [Math.cos(e) * r, y - 0.002, q + Math.sin(e) * r], [Math.cos(e) * r, y + 0.004, q + Math.sin(e) * r], [Math.cos(a) * r, y + 0.004, q + Math.sin(a) * r], 0xb8c0c6, FL.METAL); }
    const rod = new THREE.Mesh(rb.build(), MAT.liteDouble);
    const bob = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), new THREE.MeshLambertMaterial({ color: 0xff3b2f, emissive: 0x551100 }));
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: 0xe8ecf0, transparent: true, opacity: 0.8 }));
    line.frustumCulled = false;
    this.gear = { rod, bob, line }; this.rods = []; // (rods: friends fishing near you)
    for (const o of [rod, bob, line]) { o.visible = false; scene.add(o); }
    addEventListener('keydown', (e) => { if (this.fish && (e.code === 'Space' || e.code === 'KeyE')) { this.press(true); e.preventDefault(); e.stopPropagation(); } }, true);
    addEventListener('keyup', (e) => { if (this.fish && (e.code === 'Space' || e.code === 'KeyE')) this.press(false); }, true);
    const stop = () => { this.stopFishing(); }; bus.on('playerBusted', stop); bus.on('playerWasted', stop); bus.on('playerRespawn', () => { if (this.dive) this.dive.close(false); });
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
  hasBoat() { return !!(G.marina && G.marina.fleet().length); }
  boatLive() { return G.vehicles.list.find((v) => v.keysBoat && !v.removed && !v.destroyed) || null; }
  left(w) { const r = this.d.wrecks[w.id]; return r ? Math.min(1, r.left + (Date.now() - r.t) / REGEN) : 1; }

  // ------------------------------------------------------------ the shops
  update(dt) {
    const P = G.player, pc = P.char, v = pc.vehicle;
    this.keeperTick = (this.keeperTick || 0) - dt;
    if (this.keeperTick <= 0) { this.keeperTick = 1; this.manageKeepers(); }
    this.friendRods();
    if (this.dive) { this.dive.update(dt); return; }
    if (this.fish) { this.updateFish(dt); return; }
    if ((G.cutscene && G.cutscene.active) || P.interior || P.state !== 'alive' || G.uiOpen) return;
    if (!v) {
      for (const sh of this.shopsList()) {
        const k = this.keepers[sh.id], nearDoor = dist(pc.x, pc.z, sh.door[0], sh.door[1]) < 2.6;
        const inShop = Math.abs(pc.x - sh.x) < 11 && Math.abs(pc.z - sh.z) < 8;
        if (nearDoor || inShop) { G.places.setPrompt(sh.id === 'tackle' ? '🎣 Reel Deal Tackle & Marine: talk to Skip' : '🤿 Doubloon Dive & Salvage: talk to Dutch', () => (sh.id === 'tackle' ? this.tackleShop('rods', null) : this.diveShop('gear', null))); return; }
        // on the shop's own dock: have your Keys boat brought round
        const dk = sh.id === 'tackle' ? [-860, 3086] : [-2560, 4144];
        if (this.d.boat && dist(pc.x, pc.z, dk[0], dk[1]) < 7 && !this.boatLive()) { G.places.setPrompt(`🚤 Have your ${VEH[this.d.boat.type].name} brought to the dock`, () => this.spawnAtDock(sh.id)); return; }
      }
      this.atWater(pc); return;
    }
    // at the wheel, stopped over something good: a nudge to get up
    if (v.kind !== 'boat' || v.driver !== pc || !DECKS[v.type] || Math.abs(v.speed) > 1.6) return;
    const w = this.wreckAt(v.x, v.z), sp = !w && this.spotAt(v.x, v.z);
    if (w) G.places.setPrompt(`⚓ The ${w.name} is right under you. Get up to dive`, () => G.decks.stand());
    else if (sp && sp.own && this.d.rod) G.places.setPrompt(`🎣 ${sp.s.name}. Get up to fish`, () => G.decks.stand());
  }
  wreckAt(x, z) { return WRECKS.find((q) => this.d.tips.includes(q.id) && dist(q.x, q.z, x, z) < 45); }
  // on my feet with water in front of me: off a deck, or off a pier. { v, x, z, yaw } or null
  ahead() {
    const c = G.player.char, M = G.map; if (c.deck) { const e = G.decks.edge(1.35); return e && Math.abs(c.deck.v.speed) < 1.6 ? { v: c.deck.v, x: e.x, z: e.z } : null; }
    if (!c.grounded || c.swimming || c.floorRef || c.y > 3 || !(onPier(c.x, c.z) || (M.keysDocks || []).some((r) => c.x > r.x0 && c.x < r.x1 && c.z > r.z0 && c.z < r.z1))) return null;
    const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), wet = (d) => M.groundY(c.x + fx * d, c.z + fz * d, c.y) < -1; let d = 0.4; while (d < 1.7 && !wet(d)) d += 0.15; if (d >= 1.7 || !wet(d + 1.2) || !wet(d + 3)) return null;
    return { v: null, x: c.x + fx * d, z: c.z + fz * d };
  }
  wants() { const e = this.ahead(); return !!e && (this.d.rod || this.d.gear && this.wreckAt(e.v.x, e.v.z)); }
  atWater(pc) {
    const e = this.ahead(); if (!e || G.decks.hop || G.player.activity || (pc.deck && pc.deck.seat)) return; const s = this.d, v = e.v;
    if (v) { // over a wreck? With a friend at the wheel you can go down on the ones they know, too
      const x = v.x, z = v.z, w = this.wreckAt(x, z) || (v.remote && WRECKS.find((q) => dist(q.x, q.z, x, z) < 45));
      if (w) {
        if (!s.gear) G.places.setPrompt(`⚓ The ${w.name} is right under you. Dive gear: the dive station on Flamingo Pier, or Doubloon Dive in Key West`, null);
        else if (this.left(w) < 0.08) G.places.setPrompt(`⚓ ${w.name}: picked clean for now. Give it a while`, null);
        else G.places.setPrompt(`🤿 Dive down to the ${w.name}`, () => this.startDive(w));
        return;
      }
    }
    if (!s.rod) { if (v) G.places.setPrompt('🎣 No rod aboard: the bait shops on the piers sell them', null); return; }
    const sp = this.spotAt(e.x, e.z); G.places.setPrompt(sp && sp.own ? `🎣 Cast a line: ${sp.s.name}` : sp ? `🎣 Cast a line (${sp.s.name} isn't yours: small fry only)` : '🎣 Cast a line', () => this.cast());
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
  say(who, line) { if (this.at) { this.at.say(line); return; } const k = this.keepers[who]; if (k && !k.c.removed && G.ui.speech) G.ui.speech(k.c, line); }

  // at = one of the pier shops (marina.js): { name, where, say, tabs }; null = the real one in the Keys
  tackleShop(tab = 'rods', at) {
    if (at !== undefined) this.at = at; const A = this.at; if (this.keepers.tackle && !A) this.keepers.tackle.wave = 1.5;
    const s = this.d, d = G.save.data, cool = s.cooler.reduce((a, f) => a + f.v, 0);
    const tabs = [['rods', 'Rods'], ['boats', 'Boats'], ['spots', 'Spots'], ['sell', `Sell catch${s.cooler.length ? ` (${s.cooler.length})` : ''}`]].filter((q) => !A || A.tabs.includes(q[0]));
    let body = '';
    if (tab === 'rods') body = RODS.map((r) => `<div class="kitem"><div><b>${r.name}</b><small>${r.blurb}</small></div>${s.rod >= r.id ? '<em>Owned</em>' : `<button class="primary" data-buy="rod:${r.id}" ${d.money < r.price ? 'disabled' : ''}>${fmtMoney(r.price)}</button>`}</div>`).join('');
    else if (tab === 'boats') {
      const own = s.boat && VEH[s.boat.type];
      body = (own ? `<div class="kitem own"><div><b>Yours: ${own.name}</b><small>${this.boatLive() ? 'Out on the water.' : 'Tied up at the dock out back.'}</small></div>${this.boatLive() ? '' : '<button data-buy="bring">Bring it round</button>'}</div>` : '')
        + BOATS.map((b) => `<div class="kitem"><div><b>${VEH[b.type].name}</b><small>${b.blurb}${own ? ' Trades in yours at half what you paid.' : ''}</small></div>${s.boat && s.boat.type === b.type ? '<em>Owned</em>' : `<button class="primary" data-buy="boat:${b.type}" ${d.money < b.price - this.tradeIn() ? 'disabled' : ''}>${fmtMoney(b.price - this.tradeIn())}</button>`}</div>`).join('')
        + `<p class="muted">Paint:</p><div class="row" id="kcols">${VEH.skiff.cols.map((c, i) => `<button class="sw${i === (this.pickCol || 0) ? ' on' : ''}" data-col="${i}" style="background:#${c.toString(16).padStart(6, '0')};width:34px;height:28px"></button>`).join('')}</div>`;
    } else if (tab === 'spots') body = `<p class="muted">Anywhere else only the small stuff bites. A spot of your own goes on your map.</p>` + FISH_SPOTS.map((sp) => `<div class="kitem"><div><b>${sp.name} <span class="stars">${'★'.repeat(sp.tier)}${'☆'.repeat(4 - sp.tier)}</span></b><small>${FISH[sp.tier].slice(0, 3).map((f) => f[0]).join(', ')}${sp.tier >= 3 ? ' · needs the offshore rod for the big ones' : ''}</small></div>${s.spots.includes(sp.id) ? '<em>Yours</em>' : `<button class="primary" data-buy="spot:${sp.id}" ${d.money < sp.price ? 'disabled' : ''}>${fmtMoney(sp.price)}</button>`}</div>`).join('');
    else body = s.cooler.length ? `<div class="klist">${s.cooler.map((f) => `<div><span>${escapeHtml(f.n)} · ${f.lb} lb</span><b>${fmtMoney(f.v)}</b></div>`).join('')}</div><div class="row"><button class="primary" data-buy="sellfish">Sell it all for ${fmtMoney(cool)}</button></div>` : '<p class="muted">Your fish box is empty. Go catch something!</p>';
    G.ui.dialog(`<div class="kshop tackle"><div class="khead"><span class="klogo">🎣</span><div><h2>${A ? escapeHtml(A.name) : 'Reel Deal Tackle &amp; Marine'}</h2><small>${A ? escapeHtml(A.where) : 'Islamorada'} · "${pick(['They\'re biting on the Hump this week.', 'Bonefish on the flats at high tide. Quiet feet.', 'Marlin came through the Stream on Tuesday. Big one.', 'You fish, I\'ll buy. Simple as that.'])}" · Skip</small></div></div>
      <div class="ktabs">${tabs.map(([id, n]) => `<button class="${id === tab ? 'on' : ''}" data-tab="${id}">${n}</button>`).join('')}</div><div class="kbody">${body}</div><p class="muted">You have ${fmtMoney(d.money)}${s.rod ? ` · ${RODS[s.rod - 1].name}` : ''}${this.hasBoat() ? '' : ' · no boat yet'}</p></div>`, (root) => {
      root.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => this.tackleShop(b.dataset.tab)));
      root.querySelectorAll('[data-col]').forEach((b) => b.addEventListener('click', () => { this.pickCol = +b.dataset.col; root.querySelectorAll('[data-col]').forEach((x) => x.classList.toggle('on', x === b)); }));
      root.querySelectorAll('[data-buy]').forEach((b) => b.addEventListener('click', () => { this.tackleBuy(b.dataset.buy); this.tackleShop(tab); }));
    }, true);
  }
  tradeIn() { const b = this.d.boat && BOATS.find((q) => q.type === this.d.boat.type); return b ? Math.round(b.price / 2) : 0; }
  tackleBuy(what) {
    const s = this.d, d = G.save.data, [k, v] = what.split(':');
    const pay = (n, label) => { if (!G.save.spend(n)) { G.ui.toast(`You need ${fmtMoney(n)}`); return false; } if (G.qb) G.qb.log(n, this.at ? this.at.name : 'Reel Deal Tackle', label, 'out'); bus.emit('sound', 'cash'); return true; };
    if (k === 'rod') { const r = RODS[+v - 1]; if (s.rod < r.id && pay(r.price, r.name)) { s.rod = r.id; this.say('tackle', r.id === 2 ? 'Now you\'re fishing. Go find a marlin.' : 'Keep the drag loose and the tip up.'); } }
    else if (k === 'spot') { const sp = FISH_SPOTS.find((q) => q.id === v); if (sp && !s.spots.includes(sp.id) && pay(sp.price, sp.name)) { s.spots.push(sp.id); G.ui.toast(`📍 ${sp.name} is on your map. Stop your boat there, get up and cast from the edge`, 4000); this.say('tackle', 'Don\'t tell anybody I gave you that one.'); } }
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
      s.cooler = []; G.save.addMoney(n); G.ui.moneyPop(n); if (G.qb) G.qb.log(n, this.at ? this.at.name : 'Reel Deal Tackle', 'Your catch', 'in'); bus.emit('sound', 'cash');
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

  diveShop(tab = 'gear', at) {
    if (at !== undefined) this.at = at; const A = this.at; if (this.keepers.dive && !A) this.keepers.dive.wave = 1.5;
    const s = this.d, d = G.save.data, bagV = s.bag.reduce((a, f) => a + f.v, 0);
    const tabs = [['gear', 'Gear'], ['tips', 'Wreck tips'], ['sell', `Sell finds${s.bag.length ? ` (${s.bag.length})` : ''}`]];
    let body = '';
    if (tab === 'gear') body = GEAR.map((g) => `<div class="kitem"><div><b>${g.name}</b><small>${g.blurb}</small></div>${s.gear >= g.id ? '<em>Owned</em>' : `<button class="primary" data-buy="gear:${g.id}" ${d.money < g.price || s.gear < g.id - 1 ? 'disabled' : ''}>${fmtMoney(g.price)}</button>`}</div>`).join('') + '<p class="muted">You dive from a boat: stop right over a wreck you have a tip for, get up from the wheel and go off the edge of the deck.</p>';
    else if (tab === 'tips') body = WRECKS.map((w) => { const known = s.tips.includes(w.id), l = this.left(w); return `<div class="kitem"><div><b>${known ? escapeHtml(w.name) : 'A wreck nobody talks about'}</b><small>${known ? `${escapeHtml(w.what)} · ${l > 0.85 ? 'untouched' : l > 0.3 ? 'partly salvaged' : 'picked over, give it time'}` : `Worth maybe ${fmtMoney(Math.round(w.value * 0.8 / 1000) * 1000)}+ if you're thorough`}</small></div>${known ? '<em>On your map</em>' : `<button class="primary" data-buy="tip:${w.id}" ${d.money < w.tip ? 'disabled' : ''}>${fmtMoney(w.tip)}</button>`}</div>`; }).join('');
    else body = s.bag.length ? `<div class="klist">${s.bag.map((f) => `<div><span>${escapeHtml(f.n)}</span><b>${fmtMoney(f.v)}</b></div>`).join('')}</div><div class="row"><button class="primary" data-buy="sellbag">Sell it all for ${fmtMoney(bagV)}</button></div>` : '<p class="muted">Nothing in your salvage bag. Find a wreck.</p>';
    G.ui.dialog(`<div class="kshop dive"><div class="khead"><span class="klogo">🤿</span><div><h2>${A ? escapeHtml(A.name) : 'Doubloon Dive &amp; Salvage'}</h2><small>${A ? escapeHtml(A.where) : 'Key West'} · "${pick(['Every one of those wrecks has a story. Some of them have gold.', 'Don\'t go deeper than your air. I\'ve buried friends who did.', 'Barracuda don\'t want you. They want the shiny thing in your hand.', 'Bring it up, I\'ll weigh it, I\'ll pay you. Same day.'])}" · Dutch</small></div></div>
      <div class="ktabs">${tabs.map(([id, n]) => `<button class="${id === tab ? 'on' : ''}" data-tab="${id}">${n}</button>`).join('')}</div><div class="kbody">${body}</div><p class="muted">You have ${fmtMoney(d.money)}${s.gear ? ` · ${GEAR[s.gear - 1].name}` : ' · no gear yet'}${this.hasBoat() ? '' : ' · you\'ll need a boat (Solana Yachts, or Reel Deal in the Keys)'}</p></div>`, (root) => {
      root.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => this.diveShop(b.dataset.tab)));
      root.querySelectorAll('[data-buy]').forEach((b) => b.addEventListener('click', () => { this.diveBuy(b.dataset.buy); this.diveShop(tab); }));
    }, true);
  }
  diveBuy(what) {
    const s = this.d, [k, v] = what.split(':');
    const pay = (n, label) => { if (!G.save.spend(n)) { G.ui.toast(`You need ${fmtMoney(n)}`); return false; } if (G.qb) G.qb.log(n, this.at ? this.at.name : 'Doubloon Dive', label, 'out'); bus.emit('sound', 'cash'); return true; };
    if (k === 'gear') { const g = GEAR[+v - 1]; if (s.gear === g.id - 1 && pay(g.price, g.name)) { s.gear = g.id; this.say('dive', g.id === 2 ? 'Twins. Now you can actually look around down there.' : 'Fits you fine. Breathe slow.'); } }
    else if (k === 'tip') { const w = WRECKS.find((q) => q.id === v); if (w && !s.tips.includes(w.id) && pay(w.tip, 'Wreck tip')) { s.tips.push(w.id); G.ui.toast(`⚓ ${w.name} (${w.what}) is on your map`, 4200); this.say('dive', `The ${w.name}. ${w.value > 200000 ? 'Half the Keys have looked for her. Don\'t make me regret it.' : 'Mind the current out there.'}`); } }
    else if (k === 'sellbag') {
      const n = s.bag.reduce((a, f) => a + f.v, 0);
      if (!n) return;
      s.bag = []; G.save.addMoney(n); G.ui.moneyPop(n); if (G.qb) G.qb.log(n, this.at ? this.at.name : 'Doubloon Dive', 'Salvage', 'in'); bus.emit('sound', 'cash');
      G.save.data.stats.salvage = (G.save.data.stats.salvage || 0) + n;
      this.say('dive', n > 100000 ? 'Lord. Sit down, I\'ll get the big scale.' : 'Nice pieces. I\'ll clean them up.');
    }
    G.save.dirty();
  }

  // ------------------------------------------------------------ fishing
  cap(v) { return v ? (DECKS[v.type] && DECKS[v.type].cooler) || 8 : BUCKET; }
  cast() {
    const e = this.ahead(), c = G.player.char; if (this.fish || this.dive || !e) return;
    const v = e.v, cap = this.cap(v);
    if (this.d.cooler.length >= cap) { G.ui.toast(v ? `🧊 The fish box is full (${cap}). Sell at a bait shop: any pier, or Reel Deal in Islamorada` : `🪣 Your bucket is full (${cap}). Sell at a bait shop, or fish from a boat with a bigger box`, 3500); return; }
    const sp = this.spotAt(e.x, e.z), tier = sp && sp.own ? sp.s.tier : 0;
    this.fish = { v, tier, spot: sp && sp.own ? sp.s : null, stage: 'wait', t: 0, bite: rand(3, 8) - tier * 0.5, hold: false, ry: v ? c.yaw - v.yaw : c.yaw, castT: 0, still: 0 };
    this.ui(true); c.vx = c.vz = 0;
    bus.emit('sound', 'click');
  }
  // holding the rod (the player's update hands over to this): walk off, jump or get called away and it's reeled in
  stand(dt, input) {
    const F = this.fish, c = G.player.char, p = c.pose; F.still = Math.hypot(input.move.x, input.move.y) > 0.55 ? F.still + dt : 0;
    if (F.still > 0.18 || input.pressed.jump || input.pressed.enter || (F.v && (!c.deck || c.deck.v !== F.v))) { this.stopFishing(F.stage === 'fight' ? '🎣 You let go. It got away.' : null); return false; }
    G.player.aiming = false; p.aim = false; c.weapon = null; c.sneaking = false; c.physics(dt, 0, 0, 14); c.yaw = F.v ? F.v.yaw + F.ry : F.ry; c.animate(dt); p.walk = 0; p.activity = 'fish'; p.fishK = F.stage === 'fight' ? 1 : F.stage === 'bite' ? 0.6 : 0; return true;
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
    if (v && (v.removed || v.destroyed || Math.abs(v.speed) > 2.5) || pc.vehicle || pc.swimming || G.player.state !== 'alive') { this.stopFishing(F.stage === 'fight' ? '🎣 The line went slack. It got away.' : null); return; }
    F.t += dt; F.castT += dt;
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
    G.ui.toast(`🐟 ${F.def[0]} · ${F.lb} lb · worth ${fmtMoney(v)} at Reel Deal (${s.cooler.length}/${this.cap(F.v)} in the ${F.v ? 'box' : 'bucket'})`, 3600);
    this.stopFishing();
  }
  stopFishing(msg) {
    if (!this.fish) return;
    this.fish = null; const p = G.player.char.pose; if (p.activity === 'fish') p.activity = null; p.fishK = 0;
    for (const o of Object.values(this.gear)) o.visible = false;
    if (this.fishEl) this.fishEl.style.display = 'none';
    if (msg) G.ui.toast(msg, 3400);
  }
  // a rod in somebody's hands: [butt, how far it leans out]; the tip comes back
  poseRod(rod, c, bend) {
    const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), k = c.pose.fishK || 0; rod.visible = true; rod.position.set(c.x + fx * 0.2 - fz * 0.02, c.y + 0.98 - k * 0.06, c.z + fz * 0.2 + fx * 0.02);
    rod.rotation.order = 'YXZ'; rod.rotation.set(0.72 - k * 0.3 + bend, c.yaw, 0); rod.updateMatrixWorld(); return _tip.set(0, 2.6, 0).applyMatrix4(rod.matrixWorld);
  }
  drawGear() {
    const F = this.fish, c = G.player.char, { rod, bob, line } = this.gear, t = G.t || 0, fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), u = Math.min(1, F.castT / 0.9);
    const bend = u < 0.45 ? -1.1 * Math.sin(u / 0.45 * Math.PI) : F.stage === 'fight' ? 0.28 + Math.sin(t * 9) * 0.07 : F.stage === 'bite' ? 0.2 : 0, tip = this.poseRod(rod, c, bend);
    const dip = F.stage === 'bite' ? -0.25 + Math.sin(t * 22) * 0.1 : F.stage === 'fight' ? -0.1 + Math.sin(t * 13) * 0.12 : Math.sin(t * 2.2) * 0.05, out = F.stage === 'fight' ? 10.5 - F.p * 6.5 : 12, side = F.stage === 'fight' ? Math.sin(t * 0.9) * 2.2 + (F.f - 0.5) * 2 : 0;
    const k = clamp((u - 0.35) / 0.65, 0, 1), wx = c.x + fx * out + fz * side, wz = c.z + fz * out - fx * side, wy = -1.08 + dip; bob.visible = line.visible = true; // the cast: out over the water in an arc
    bob.position.set(tip.x + (wx - tip.x) * k, k < 1 ? tip.y + (wy - tip.y) * k * k + Math.sin(k * Math.PI) * 2.2 : wy, tip.z + (wz - tip.z) * k); if (k >= 1 && !F.plop) { F.plop = true; bus.emit('sound', 'click'); if (G.weapons) for (let i = 0; i < 7; i++) G.weapons.emit(wx, -1.05, wz, rand(-0.6, 0.6), rand(0.8, 1.8), rand(-0.6, 0.6), 0.45, 0.1, 0.9, 0.97, 1, 0.7, 8); }
    if (F.stage === 'fight' && G.weapons && Math.random() < 0.3) G.weapons.emit(wx + rand(-0.3, 0.3), -1.05, wz + rand(-0.3, 0.3), rand(-1, 1), rand(1, 2.6), rand(-1, 1), 0.5, 0.13, 0.9, 0.97, 1, 0.7, 8);
    const p = line.geometry.attributes.position; p.setXYZ(0, tip.x, tip.y, tip.z); p.setXYZ(1, bob.position.x, bob.position.y, bob.position.z); p.needsUpdate = true;
  }
  friendRods() { // friends with a line in the water, and the regulars on the piers
    let n = 0; const pc = G.player.char, all = this.dive ? [] : [...(G.net && G.net.remotes ? [...G.net.remotes.values()].map((r) => r.char) : []), ...(G.marina ? G.marina.folk : [])];
    for (const c of all) { if (!c || c.hidden || c.removed || c.dead || c.pose.activity !== 'fish' || dist(c.x, c.z, pc.x, pc.z) > 70) continue; let m = this.rods[n]; if (!m) { m = this.rods[n] = this.gear.rod.clone(); this.scene.add(m); } n++; this.poseRod(m, c, 0); }
    for (; n < this.rods.length; n++) this.rods[n].visible = false;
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
  startDive(w) {
    const s = this.d; if (this.dive || this.fish || !s.gear) return;
    G.decks.dive((from) => { this.dive = new Dive(this, w, from, GEAR[s.gear - 1].air, this.left(w)); setTimeout(() => G.ui.black(false), 120); });
  }
  // back on deck: what came up with you (dive.js calls this when it's over)
  salvage(D) {
    const s = this.d, got = D.items.filter((it) => it.got);
    if (D.lost || !got.length) { G.ui.toast(D.lost ? '😵 You bolted for the surface. The bag went to the bottom.' : '🤿 Back aboard, empty-handed.', 4200); return; }
    for (const it of got) s.bag.push({ n: it.n, v: it.v });
    const tot = got.reduce((a, it) => a + it.v, 0), all = D.items.reduce((a, it) => a + it.v, 0) || 1;
    s.wrecks[D.w.id] = { left: Math.max(0, D.left0 * (1 - tot / all)), t: Date.now() };
    G.save.dirty(); bus.emit('sound', 'passed');
    G.ui.bigText('SALVAGE', '#f2c230', `${got.length} piece${got.length > 1 ? 's' : ''} · about ${fmtMoney(tot)}`);
    G.ui.toast('🧰 The dive station on Flamingo Pier and Dutch in Key West pay for everything in your salvage bag', 4200);
  }
}
