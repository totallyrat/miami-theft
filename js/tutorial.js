// The first ten minutes, with somebody showing you round: call your car, drive to a shop, rob it, lose the cops and
// buy a tiny studio with the money. Everything happens in the real game (no separate level), so nothing it asks for is
// faked: each step just watches for the thing to happen. It can be skipped at any time and picks up where you left it.
import { G, bus, dist, fmtMoney } from './game.js';
import { makeMarker } from './marker.js';
import { VEH } from './vehicles.js';

const touch = () => G.isTouch && !G.pad.on;
const PADKEY = { W: 'ls', A: 'ls', S: 'ls', D: 'ls', 'Hold right click': 'L2' }; // (what isn't in here pad.js knows)
const key = (...k) => (G.pad.on ? `<span class="keys">${[...new Set(k.map((x) => (/^\d$/.test(x) ? 'R1' : PADKEY[x] || x)))].map((x) => `<kbd>${G.pad.key(x)}</kbd>`).join('')}</span>` : `<span class="keys">${k.map((x) => `<kbd>${x}</kbd>`).join('')}</span>`);
const SHOP = 'sunny', HOME = 'mango';

const PHONE = () => (touch() ? '.qbar [data-q=phone]' : '#phone');
export class Tutorial {
  constructor(scene) {
    this.i = -1; this.t = 0; this.hints = [];
    this.mark = makeMarker(scene);
    bus.on('robbed', (s) => { if (this.on && this.id === 'rob' && !s.bank) this.robbed = true; });
    this.steps = [
      { id: 'move', text: () => (touch() ? 'Walk around: your left thumb moves, your right thumb looks' : G.pad.on ? 'Walk around with the left stick, look with the right one' : 'Walk around. Click the game once to look with your mouse'), foot: () => (touch() ? '' : key('W', 'A', 'S', 'D')),
        start: () => { const c = G.player.char; this.from = [c.x, c.z]; }, done: () => { const c = G.player.char; return dist(c.x, c.z, this.from[0], this.from[1]) > 7; } },
      { id: 'phone', text: () => (touch() ? 'Tap the phone button at the top right' : 'Take out your phone'), foot: () => (touch() ? '' : key('Tab')), hint: () => [PHONE()],
        done: () => G.phone.open || this.carOut() },
      { id: 'order', text: () => (!G.phone.open ? 'Open your phone again and get your car delivered' : G.phone.app === 'zcar' ? `Pick the ${this.carName()}. A drone brings it for $100` : 'Open ZZ Car: it brings your cars to you'),
        hint: () => (!G.phone.open ? [PHONE()] : G.phone.app === 'zcar' ? [`#phone [data-a=deliver][data-v="${this.car().id}"]`] : ['#phone [data-a=app][data-v=zcar]']),
        start: () => { if (G.save.data.money < 100) G.save.addMoney(100 - G.save.data.money); }, done: () => this.carOut() || this.driving() },
      { id: 'car', text: () => { const v = this.carV(); return !v || v.carried ? `Your ${this.carName()} is on its way. Look up` : `Get in your ${this.carName()}`; }, foot: () => { const v = this.carV(); return v && !v.carried && !touch() ? key('F') : ''; }, hint: () => ['.tbtn[data-act=enter]'],
        at: () => { const v = this.carV(); return v && !v.carried ? { x: v.x, z: v.z, r: 2.6 } : null; }, start: () => { if (G.phone.open) G.phone.toggle(false); }, done: () => this.driving(), back: () => (!this.carOut() && !this.driving() ? 'order' : null) },
      { id: 'drive', text: () => (this.driving() ? `Drive to ${this.shop().name}. Follow the purple line` : 'Get back in a car'), foot: () => (touch() || !this.driving() ? '' : (G.pad.on ? key('R2', 'L2', 'x') : key('W', 'S') + key('Space'))),
        at: () => this.door(this.shop().poi, 5), route: true, done: () => this.near(this.shop().poi, 17) },
      { id: 'rob', text: () => this.robText(), foot: () => this.robFoot(), hint: () => this.robHint(), at: () => (this.inShop() ? null : this.door(this.shop().poi, 1.6)),
        start: () => { this.robbed = false; const w = G.save.data.inv.weapons; if (!w.pistol) { w.pistol = { mag: 12, reserve: 36 }; G.ui.buildInv(); } else if (!w.pistol.mag && !w.pistol.reserve) w.pistol.reserve = 24; }, done: () => this.robbed },
      { id: 'lose', text: () => (this.t > 60 ? 'Nearly there. Stay out of their sight' : 'The police are coming. Get in a car, drive off and stay out of sight until the stars are gone'), hint: () => ['#stars'],
        done: () => { if (this.t > 90 && G.police.stars > 0) { G.police.clear(); G.ui.toast('They gave up looking for you'); } return G.police.stars === 0 && this.t > 2; } },
      { id: 'home', text: () => `Time to get a place of your own. Go to ${this.home().name}`, at: () => ({ x: this.home().doorX, z: this.home().doorZ, r: 3 }), route: true, done: () => dist(G.player.char.x, G.player.char.z, this.home().doorX, this.home().doorZ) < 18 || this.owns() },
      { id: 'buy', text: () => { const u = this.home().units[0]; return `Walk in and buy ${u.name} at the desk for ${fmtMoney(u.price)}`; }, foot: () => (touch() ? '' : key('E')), at: () => (G.homes.at ? null : { x: this.home().doorX, z: this.home().doorZ, r: 1.6 }), hint: () => ['.tbtn[data-act=use]', `[data-buy="${this.home().units[0].id}"]`],
        start: () => { const u = this.home().units[0], gap = u.price - G.save.data.money; if (gap > 0 && !this.owns()) { G.save.addMoney(gap); G.ui.moneyPop(gap); G.ui.toast('Zamazama Estates puts in the rest for your first home'); } }, done: () => this.owns() },
      { id: 'up', text: () => `Take the elevator up to ${this.home().units[0].name}`, foot: () => (touch() ? '' : key('E')), hint: () => ['.tbtn[data-act=use]'], done: () => !!(G.homes.at && G.homes.at.H === this.home() && G.homes.at.dest && G.homes.at.dest.k !== 'lobby') },
    ];
  }
  get on() { return this.i >= 0; }
  get id() { return this.on ? this.steps[this.i].id : null; }
  // ---- what the steps look at
  car() { const g = G.save.data.garage; return g.find((r) => r.type === 'hatch') || g.find((r) => !/scooter|bike|moped/.test(r.type)) || g[0]; }
  carName() { const c = this.car(), v = c && VEH[c.type]; return v ? v.name : 'car'; }
  carV() { const c = this.car(); return c ? G.vehicles.list.find((v) => v.ownedRec === c && !v.destroyed) : null; }
  carOut() { return !!this.carV(); }
  driving() { const v = G.player.char.vehicle; return !!v && (v.kind === 'car' || v.kind === 'bike'); }
  shop() {
    if (this._shop) return this._shop;
    const h = this.home(), S = G.places.shops.filter((s) => s.sub === SHOP), T = S.length ? S : G.places.shops.filter((s) => !s.bank);
    return (this._shop = T.sort((a, b) => dist(a.poi.doorX, a.poi.doorZ, h.doorX, h.doorZ) - dist(b.poi.doorX, b.poi.doorZ, h.doorX, h.doorZ))[0]);
  }
  home() { return this._home || (this._home = G.map.homes.find((h) => h.id === HOME)); }
  owns() { return G.save.data.homes.owned.includes(this.home().units[0].id); }
  door(p, r) { return { x: p.doorX, z: p.doorZ, r }; }
  near(p, r) { const c = G.player.char; return dist(c.x, c.z, p.doorX, p.doorZ) < r; }
  inShop() { return G.places.inside === this.shop().poi; }
  robText() {
    const s = this.shop(), P = G.player;
    if (s.cooldown > 0 && !this.robbed) { this._shop = G.places.shops.filter((q) => !q.bank && q.cooldown <= 0).sort((a, b) => dist(a.poi.doorX, a.poi.doorZ, P.char.x, P.char.z) - dist(b.poi.doorX, b.poi.doorZ, P.char.x, P.char.z))[0] || s; }
    if (P.char.vehicle) return `Park outside ${s.name} and get out`;
    if (!this.inShop()) return `Walk into ${s.name}`;
    if (!P.isGun()) return 'Take out your pistol';
    if (s.robbing) return P.aiming ? 'Keep aiming at the cashier until the bar is full' : 'Aim again, or the cashier stops';
    return 'Aim at the cashier';
  }
  robFoot() { const P = G.player; if (touch()) return ''; if (P.char.vehicle) return key('F'); if (!this.inShop()) return ''; if (!P.isGun()) return key(String(Math.max(1, G.ui.slots.findIndex((s) => s.id === 'pistol') + 1))); return key('Hold right click'); }
  robHint() { const P = G.player; if (P.char.vehicle) return ['.tbtn[data-act=enter]']; if (!this.inShop()) return []; return P.isGun() ? (P.aiming ? [] : ['.tbtn[data-act=aim]']) : [`#invbar${touch() && !G.ui.el.inv.classList.contains('open') ? ' .sel' : ` .slot[data-i="${G.ui.slots.findIndex((s) => s.id === 'pistol')}"]`}`]; }

  // ---- running it
  begin(i) {
    const d = G.save.data;
    this.i = Math.max(0, Math.min(this.steps.length - 1, i | 0)); this.enter();
    d.tut = this.i; G.save.dirty();
  }
  enter() { const s = this.steps[this.i]; this.t = 0; this._key = null; this.routed = null; if (s.start) s.start(); }
  go(i) { if (this.steps[this.i].route) G.minimap.clearRoute(); if (i >= this.steps.length) { this.finish(true); return; } this.i = i; G.save.data.tut = i; G.save.dirty(); bus.emit('sound', 'ping'); this.enter(); }
  release() { this.mark.visible = false; for (const e of this.hints) e.classList.remove('tut-hint'); this.hints = []; if (this._key !== null) { G.ui.card(null); this._key = null; } }
  finish(done) {
    if (!this.on) return;
    if (this.steps[this.i].route) G.minimap.clearRoute();
    this.release(); this.i = -1; delete G.save.data.tut; G.save.dirty();
    if (done) {
      G.ui.bigText('Welcome home', '#ff3f9e', 'Miami is yours now. Go and take it');
      bus.emit('sound', 'passed');
      setTimeout(() => G.ui.toast('This is where you change clothes, sleep and get your health back', 6000), 4200);
      setTimeout(() => G.ui.toast('Jobs are on your phone. The map menu shows your progress and who is online', 6500), 11000);
    } else G.ui.toast('Tutorial skipped. The controls are in the pause menu');
    setTimeout(() => G.story && !G.tutorial.on && G.story.introCall(), done ? 22000 : 6000);
  }
  skip() { this.finish(false); }

  update(dt) {
    if (!this.on) return;
    const P = G.player;
    // somebody called, a mission or a heist is on: step aside until it's over
    const busy = G.missions.active || (G.coop && G.coop.lead) || (G.heists && (G.heists.job || G.heists.host || G.heists.member)) || (G.cutscene && G.cutscene.active) || (G.facetime && G.facetime.active);
    if (busy || P.state !== 'alive') { if (this._key !== null) this.release(); return; }
    this.t += dt;
    const s = this.steps[this.i];
    if (this.t > 0.6 && s.done()) { this.go(this.i + 1); return; }
    const b = s.back && this.t > 1 && s.back();
    if (b) { this.go(this.steps.findIndex((x) => x.id === b)); return; }
    const text = s.text(), foot = (s.foot ? s.foot() : '') + '<button>Skip tutorial</button>', k = text + foot;
    if (k !== this._key) { this._key = k; G.ui.card({ kick: 'Getting started', title: this.titleOf(s.id), text, step: this.i, of: this.steps.length, foot, onFoot: () => this.skip() }); }
    const at = s.at && s.at();
    this.mark.visible = !!at && !P.interior;
    if (this.mark.visible) { const r = at.r * (1 + Math.sin(G.t * 4) * 0.08); this.mark.position.set(at.x, Math.max(0, G.map.groundY(at.x, at.z)) + 0.05, at.z); this.mark.scale.set(r, 1, r); }
    if (s.route && at) { const rk = at.x + ':' + at.z; if (this.routed !== rk) { this.routed = rk; G.minimap.setRoute(at.x, at.z, s.id === 'home' ? this.home().name : this.shop().name); } }
    // the thing to press glows
    if ((this.hT = (this.hT || 0) - dt) <= 0) {
      this.hT = 0.25;
      const want = s.hint ? s.hint().map((q) => document.querySelector(q)).filter(Boolean) : [];
      for (const e of this.hints) if (!want.includes(e)) e.classList.remove('tut-hint');
      for (const e of want) e.classList.add('tut-hint');
      this.hints = want;
    }
  }
  titleOf(id) { return { move: 'Welcome to Miami', phone: 'Get your car', order: 'Get your car', car: 'Get your car', drive: 'Your first robbery', rob: 'Your first robbery', lose: 'Get away', home: 'Your first home', buy: 'Your first home', up: 'Your first home' }[id]; }
}
