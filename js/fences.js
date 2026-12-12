// Fences. Robbing a bank teller or a jeweler leaves you holding hot goods: marked bills (dye-packed, serials logged)
// and jewelry. They're worth nothing until a fence takes them off your hands. Five fences around the map, some in
// their apartments, some in the back rooms of shops, each paying a different cut on cash and on jewelry (the map
// shows it). The cops take whatever you're carrying if you get busted. The Concierge app can send a courier to collect
// the lot and take it to whoever pays best for each, minus 20%.
import { G, bus, dist, pick, fmtMoney, escapeHtml } from './game.js';
import { Character } from './characters.js';
import { LOUS } from './keys.js';

// where: a home (apartment block) or a shop (POI sub, nearest to x, z) or a fixed door; cash / jewels = what they pay
const DEFS = [
  { id: 'nico', name: 'Nico "Two Phones" Barros', where: { home: 'havanawalk' }, place: 'Apt 2B, Calle Ocho Walk-up', cash: 0.70, jewels: 0.62, model: 'cit07',
    hello: 'Come in, come in, shut the door. Don\'t mind the phones, they never stop. So. What did you bring me?' },
  { id: 'esperanza', name: 'Mama Esperanza', where: { shop: 'bodega', x: -450, z: -700 }, place: 'the back room of a bodega in Wynwood', cash: 0.84, jewels: 0.40, model: 'cit10',
    hello: 'Ay, mijo, you look exhausted. Sit, sit. Cash I can wash, I have six laundromats. Jewelry? Jewelry makes me nervous.' },
  { id: 'ruben', name: 'Ruben Saltz', where: { shop: 'pawn', x: -1060, z: -240 }, place: 'behind the counter at Pawn Kings, Allapattah', cash: 0.55, jewels: 0.82, model: 'cit11',
    hello: 'Hold on, hold on, let me find my loupe. Cash I don\'t love, too many serial numbers. But stones? Stones I love.' },
  { id: 'delphine', name: 'Delphine Moreau', where: { home: 'decosuites' }, place: 'the penthouse at Deco Suites, South Beach', cash: 0.60, jewels: 0.90, model: 'female',
    hello: 'Darling. I don\'t touch money that smells like a bank vault. But diamonds? Diamonds are my love language.' },
  { id: 'lou', name: 'Captain Lou', where: { door: LOUS.door, yaw: Math.PI }, place: 'the back room of Lou\'s Bait & Ice, Marathon', cash: 0.80, jewels: 0.76, model: 'cit13',
    hello: 'Long way down here to sell an old man something. That\'s smart. Nobody in Miami\'s looking in a bait shop.' },
];
const CUT = 0.2, PAY_DELAY = 50;

export class Fences {
  constructor() {
    this.list = DEFS.map((f) => this.place(f)).filter(Boolean);
    this.npc = {}; this.tick = 0; this.courier = null; this.pending = [];
    bus.on('playerBusted', () => this.seize());
    this.hud();
  }
  // a side door a few metres along the front from the main door
  place(f) {
    const m = G.map, W = f.where;
    let x, z, yaw;
    if (W.door) { [x, z] = W.door; yaw = W.yaw; }
    else if (W.home) {
      const H = m.homes.find((h) => h.id === W.home); if (!H) return null;
      yaw = H.yaw; const rx = Math.cos(yaw), rz = -Math.sin(yaw), o = Math.min(6, H.W / 2 - 2);
      x = H.doorX - rx * o; z = H.doorZ - rz * o;
    } else {
      let best = null, bd = 1e18;
      for (const p of m.pois) if (p.sub === W.shop) { const d = (p.cx - W.x) ** 2 + (p.cz - W.z) ** 2; if (d < bd) { bd = d; best = p; } }
      if (!best) return null;
      yaw = best.yaw; const rx = Math.cos(yaw), rz = -Math.sin(yaw), o = best.W / 2 - 1.2;
      x = best.doorX + rx * o; z = best.doorZ + rz * o;
      f = Object.assign({}, f, { place: `the back room of ${best.name}${W.shop === 'bodega' ? ', Wynwood' : ', Allapattah'}` });
    }
    return Object.assign({}, f, { x, z, yaw, rates: `💵 ${Math.round(f.cash * 100)}% · 💍 ${Math.round(f.jewels * 100)}%` });
  }
  get hot() { const d = G.save.data; if (!d.hot) d.hot = { cash: 0, jewels: 0 }; return d.hot; }
  total() { const h = this.hot; return h.cash + h.jewels; }
  // loot from a robbery: kind 'cash' (marked bills) or 'jewels'
  add(kind, n) {
    if (!(n > 0)) return;
    this.hot[kind] += Math.round(n); G.save.dirty();
    bus.emit('hot');
    if (!this.told) { this.told = true; G.ui.toast(kind === 'cash' ? '💵 Marked bills: no store will take them. Find a fence (🤝 on the map) to wash them' : '💍 Hot jewelry: you need a fence (🤝 on the map) to turn it into money', 5200); }
  }
  best(kind) { return this.list.reduce((a, f) => (f[kind] > a[kind] ? f : a), this.list[0]); }
  seize() {
    const h = this.hot, n = h.cash + h.jewels;
    if (!n) return;
    h.cash = 0; h.jewels = 0; G.save.dirty(); bus.emit('hot');
    setTimeout(() => G.ui.toast(`🚔 Evidence: the cops took ${fmtMoney(n)} in marked money and jewelry off you`, 4200), 2500);
  }
  hud() {
    const m = document.getElementById('money');
    if (!m) return;
    const el = document.createElement('div'); el.id = 'hot'; m.after(el);
    const draw = () => { const h = this.hot; el.innerHTML = (h.cash ? `<span>💵 ${fmtMoney(h.cash)}</span>` : '') + (h.jewels ? `<span>💍 ${fmtMoney(h.jewels)}</span>` : ''); el.style.display = h.cash || h.jewels ? '' : 'none'; };
    bus.on('hot', draw); bus.on('money', draw); draw();
  }

  update(dt) {
    const P = G.player, pc = P.char;
    this.tick -= dt;
    if (this.tick <= 0) { this.tick = 1; this.manageNpcs(); }
    this.updateCourier(dt);
    for (const p of this.pending) p.t -= dt;
    while (this.pending.length && this.pending[0].t <= 0) { const p = this.pending.shift(); if (G.qb) G.qb.receive(p.n, 'Concierge', `Goods fenced: ${p.note}`); else G.save.addMoney(p.n); G.ui.toast(`🛎️ Concierge: the courier dropped your goods with ${p.note}. ${fmtMoney(p.n)} is in your QuickBuck`, 4600); bus.emit('sound', 'cash'); }
    if ((G.cutscene && G.cutscene.active) || P.interior || P.state !== 'alive' || pc.vehicle || G.uiOpen) return;
    for (const f of this.list) if (dist(pc.x, pc.z, f.x, f.z) < 2.4) { G.places.setPrompt(`🤝 Knock: ${f.name} (${f.rates})`, () => this.open(f)); return; }
  }
  manageNpcs() {
    const pc = G.player.char;
    for (const f of this.list) {
      const near = dist(pc.x, pc.z, f.x, f.z) < 70 && !G.player.interior;
      const c = this.npc[f.id];
      if (near && (!c || c.removed)) {
        const fx = Math.sin(f.yaw), fz = Math.cos(f.yaw), x = f.x - fx * 0.6, z = f.z - fz * 0.6;
        const n = new Character(f.model, x, z, f.yaw);
        Object.assign(n, { keep: true, noCash: true, invulnerable: true, friendly: true });
        n.brain = { update: (dt) => { n.vx = n.vz = 0; n.x = x; n.z = z; n.y = 0; const p = G.player.char, look = dist(p.x, p.z, x, z) < 8; const want = look ? Math.atan2(p.x - x, p.z - z) : f.yaw; n.yaw += ((want - n.yaw + Math.PI * 3) % (Math.PI * 2) - Math.PI) * Math.min(1, dt * 3); } };
        G.npc.add(n); this.npc[f.id] = n;
      } else if (!near && c) { if (!c.removed) G.npc.remove(c); this.npc[f.id] = null; }
    }
  }
  open(f) {
    const h = this.hot, cashP = Math.round(h.cash * f.cash), jewP = Math.round(h.jewels * f.jewels);
    const c = this.npc[f.id]; if (c && G.ui.speech) G.ui.speech(c, pick(['Inside, quick.', 'Were you followed?', 'Not out here. In.']));
    const row = (ic, what, have, rate, pay, act) => `<div class="kitem"><div><b>${ic} ${what}</b><small>${have ? `${fmtMoney(have)} worth · pays ${Math.round(rate * 100)}%` : 'You\'ve got none'}</small></div>${have ? `<button class="primary" data-f="${act}">${fmtMoney(pay)}</button>` : ''}</div>`;
    const tips = ['cash', 'jewels'].map((k) => { const b = this.best(k); return b.id === f.id ? `Nobody pays more for ${k === 'cash' ? 'marked cash' : 'jewelry'} than ${f.name.split(' ')[0]}.` : `${b.name} pays ${Math.round(b[k] * 100)}% for ${k === 'cash' ? 'cash' : 'jewelry'}.`; });
    G.ui.dialog(`<div class="kshop fence"><div class="khead"><span class="klogo">🤝</span><div><h2>${escapeHtml(f.name)}</h2><small>${escapeHtml(f.place)}</small></div></div>
      <p class="fquote">"${escapeHtml(f.hello)}"</p>
      <div class="kbody">${row('💵', 'Marked bills', h.cash, f.cash, cashP, 'cash')}${row('💍', 'Jewelry', h.jewels, f.jewels, jewP, 'jewels')}</div>
      ${h.cash && h.jewels ? `<div class="row"><button class="primary" data-f="both">Everything for ${fmtMoney(cashP + jewP)}</button></div>` : ''}
      <p class="muted">${tips.join(' ')}</p><div class="row"><button data-close>Leave</button></div></div>`, (root) => {
      root.querySelectorAll('[data-f]').forEach((b) => b.addEventListener('click', () => {
        const k = b.dataset.f, kinds = k === 'both' ? ['cash', 'jewels'] : [k];
        let n = 0; for (const q of kinds) { n += Math.round(h[q] * f[q]); h[q] = 0; }
        G.ui.closeDialog();
        if (!n) return;
        G.save.addMoney(n); G.ui.moneyPop(n); if (G.qb) G.qb.log(n, f.name, kinds.includes('cash') ? 'Washed cash' : 'Jewelry', 'in');
        G.save.dirty(); bus.emit('hot'); bus.emit('sound', 'cash');
        const said = { nico: 'Pleasure. Use the back stairs.', esperanza: 'Go with God, mijo. And eat something.', ruben: 'Beautiful. Bring me more like that.', delphine: 'Kisses. Don\'t call me, I\'ll call you.', lou: 'Grab a bag of ice on your way out. Looks normal.' }[f.id];
        if (c && G.ui.speech) G.ui.speech(c, said);
        G.ui.toast(`🤝 ${f.name} paid ${fmtMoney(n)}`, 3000);
      }));
    });
  }

  // ------------------------------------------------------------ the Concierge's courier
  // returns lines for the phone (or toasts if lines is false)
  requestPickup(lines) {
    const say = (t) => (lines ? [t] : (G.ui.toast('🛎️ ' + t, 4200), null));
    const h = this.hot;
    if (!h.cash && !h.jewels) return say('You\'re not carrying anything that needs a fence.');
    if (this.courier) return say('The courier is already on the way to you.');
    const P = G.player, pc = P.char;
    if (G.homes.at || P.interior || pc.vehicle) return say(pc.vehicle ? 'Pull over and step out, and I\'ll send the courier.' : 'Come down to the street and I\'ll send the courier.');
    const path = G.cutscene.approachPath(pc.x, pc.z, 70);
    if (!path) return say('A car can\'t get to you there. Walk to a street and ask again.');
    const [sx, sz] = path.pts[0];
    const car = G.vehicles.spawn('suv', sx, sz, Math.atan2(path.dir[0], path.dir[1]), 0x14161c);
    Object.assign(car, { keep: true, noEnter: true, static: true, service: true });
    const drv = new Character('cit04', car.x, car.z, car.yaw);
    Object.assign(drv, { keep: true, noCash: true, invulnerable: true, friendly: true, mission: true });
    drv.vehicle = car; car.driver = drv; G.npc.add(drv);
    this.courier = { car, drv, path, s: 0, stage: 'coming', t: 0 };
    const est = this.quote();
    return say(`A black SUV is on its way. Hand the goods through the window and they'll go to whoever pays best. About ${fmtMoney(est)} to you after the 20% cut.`);
  }
  quote() { const h = this.hot; return Math.round((h.cash * this.best('cash').cash + h.jewels * this.best('jewels').jewels) * (1 - CUT)); }
  updateCourier(dt) {
    const C = this.courier;
    if (!C) return;
    const car = C.car, pc = G.player.char, P = G.player;
    if (car.removed || car.destroyed) { this.endCourier(); return; }
    C.t += dt;
    if (C.stage === 'coming') { if (G.offices.follow(C, C.path.pts, 13, dt)) { C.stage = 'wait'; C.t = 0; G.ui.toast('📦 The courier is here: hand the goods through the window', 3500); } }
    else if (C.stage === 'wait') {
      const [dx, dz] = car.doorPos(-1);
      if (dist(dx, dz, pc.x, pc.z) < 3.5 && !pc.vehicle && P.state === 'alive') G.places.setPrompt(`📦 Hand over the goods (about ${fmtMoney(this.quote())} after the cut)`, () => this.handOver());
      if (C.t > 120 || dist(car.x, car.z, pc.x, pc.z) > 160) { C.stage = 'leave'; C.t = 0; }
    } else if (C.stage === 'leave') { if (G.offices.follow(C, C.path.leave, 14, dt, false) || C.t > 12) this.endCourier(); }
  }
  handOver() {
    const C = this.courier, h = this.hot;
    if (!C || C.stage !== 'wait') return;
    const bc = this.best('cash'), bj = this.best('jewels');
    const n = this.quote(), who = [h.cash ? bc.name : null, h.jewels && bj.id !== bc.id ? bj.name : null].filter(Boolean).join(' and ');
    h.cash = 0; h.jewels = 0; G.save.dirty(); bus.emit('hot');
    if (n > 0) this.pending.push({ n, note: who || 'a fence', t: PAY_DELAY });
    if (G.ui.speech && C.drv) G.ui.speech(C.drv, 'Got it. You\'ll hear from us within the hour.');
    bus.emit('sound', 'door', C.car.x, C.car.z);
    C.stage = 'leave'; C.t = 0;
  }
  endCourier() {
    const C = this.courier;
    if (!C) return;
    if (C.drv && !C.drv.removed) G.npc.remove(C.drv);
    if (C.car && !C.car.removed) G.vehicles.remove(C.car);
    this.courier = null;
  }
}
