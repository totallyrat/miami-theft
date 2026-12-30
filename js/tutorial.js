// The first ten minutes, with somebody showing you round: call your car, drive to a shop, rob it and lose the cops.
// Everything happens in the real game (no separate level): steps.js runs it. Skipped or done, Qubebe calls next
// (newintown.js), who shows you the rest, and after that Tony.
import { G, bus, dist } from './game.js';
import { Steps, touch, key, bar, PHONE } from './steps.js';
import { VEH } from './vehicles.js';

const SHOP = 'sunny', HOME = 'mango';

export class Tutorial extends Steps {
  constructor(scene) {
    super(scene, { kick: 'Getting started', saveAs: 'tut', skip: 'Skip tutorial' });
    this.titles = { move: 'Welcome to Miami', phone: 'Get your car', order: 'Get your car', car: 'Get your car', drive: 'Your first robbery', rob: 'Your first robbery', lose: 'Get away' };
    bus.on('robbed', (s) => { if (this.on && this.id === 'rob' && !s.bank) this.robbed = true; });
    this.steps = [
      { id: 'move', text: () => (touch() ? 'Walk around: left thumb to move (push further to run), right thumb to look' : G.pad.on ? 'Walk around with the left stick, look with the right one' : 'Walk around. Click the game once to look with your mouse'), foot: () => (touch() ? '' : key('W', 'A', 'S', 'D')),
        start: () => { const c = G.player.char; this.from = [c.x, c.z]; }, done: () => { const c = G.player.char; return dist(c.x, c.z, this.from[0], this.from[1]) > 7; } },
      { id: 'phone', text: () => (touch() ? 'Tap the phone button at the top right' : 'Take out your phone'), foot: () => (touch() ? '' : key('Tab')), hint: () => [PHONE()],
        done: () => G.phone.open || this.carOut() },
      { id: 'order', text: () => (!G.phone.open ? 'Open your phone again and get your car delivered' : G.phone.app === 'zcar' ? `Pick the ${this.carName()}. A drone brings it for $100` : 'Open ZZ Car: it brings your cars to you'),
        hint: () => (!G.phone.open ? [PHONE()] : G.phone.app === 'zcar' ? [`#phone [data-a=deliver][data-v="${this.car().id}"]`] : ['#phone [data-a=app][data-v=zcar]']),
        start: () => { if (G.save.data.money < 100) G.save.addMoney(100 - G.save.data.money); }, done: () => this.carOut() || this.driving() },
      { id: 'car', text: () => { const v = this.carV(); return !v || v.carried ? `Your ${this.carName()} is on its way. Look up` : (touch() ? `Tap the door of your ${this.carName()} to get in` : `Get in your ${this.carName()}`); }, foot: () => { const v = this.carV(); return v && !v.carried && !touch() ? key('F') : ''; },
        at: () => { const v = this.carV(); return v && !v.carried ? { x: v.x, z: v.z, r: 2.6 } : null; }, start: () => { if (G.phone.open) G.phone.toggle(false); }, done: () => this.driving(), back: () => (!this.carOut() && !this.driving() ? 'order' : null) },
      { id: 'drive', text: () => (this.driving() ? `Drive to ${this.shop().name}. Follow the purple line` : 'Get back in a car'), foot: () => (touch() || !this.driving() ? '' : (G.pad.on ? key('R2', 'L2', 'x') : key('W', 'S') + key('Space'))),
        at: () => this.door(this.shop().poi, 5), route: () => this.shop().name, done: () => this.near(this.shop().poi, 17) },
      { id: 'rob', text: () => this.robText(), foot: () => this.robFoot(), hint: () => this.robHint(), tip: () => (this.needGun() && touch() ? bar.tip('pistol') : null), at: () => (this.inShop() ? null : this.door(this.shop().poi, 1.6)),
        start: () => { this.robbed = false; const w = G.save.data.inv.weapons; if (!w.pistol) { w.pistol = { mag: 12, reserve: 36 }; G.ui.buildInv(); } else if (!w.pistol.mag && !w.pistol.reserve) w.pistol.reserve = 24; }, done: () => this.robbed },
      { id: 'lose', text: () => (this.t > 60 ? 'Nearly there. Stay out of their sight' : 'The police are coming. Get in a car, drive off and stay out of sight until the stars are gone'), hint: () => ['#stars'],
        done: () => { if (this.t > 90 && G.police.stars > 0) { G.police.clear(); G.ui.toast('They gave up looking for you'); } return G.police.stars === 0 && this.t > 2; } },
    ];
  }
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
  door(p, r) { return { x: p.doorX, z: p.doorZ, r }; }
  near(p, r) { const c = G.player.char; return dist(c.x, c.z, p.doorX, p.doorZ) < r; }
  inShop() { return G.places.inside === this.shop().poi; }
  robText() {
    const s = this.shop(), P = G.player;
    if (s.cooldown > 0 && !this.robbed) { this._shop = G.places.shops.filter((q) => !q.bank && q.cooldown <= 0).sort((a, b) => dist(a.poi.doorX, a.poi.doorZ, P.char.x, P.char.z) - dist(b.poi.doorX, b.poi.doorZ, P.char.x, P.char.z))[0] || s; }
    if (P.char.vehicle) return `Park outside ${s.name} and get out`;
    if (!this.inShop()) return `Walk into ${s.name}`;
    if (!P.isGun()) return touch() ? bar.text('the pistol') : 'Take out your pistol';
    if (s.robbing) return P.aiming ? 'Keep aiming at the cashier until the bar is full' : 'Aim again, or the cashier stops';
    return 'Aim at the cashier';
  }
  robFoot() { const P = G.player; if (touch()) return ''; if (P.char.vehicle) return key('F'); if (!this.inShop()) return ''; if (!P.isGun()) return key(String(Math.max(1, G.ui.slots.findIndex((s) => s.id === 'pistol') + 1))); return key('Hold right click'); }
  needGun() { const P = G.player; return !P.char.vehicle && this.inShop() && !P.isGun(); }
  robHint() { const P = G.player; if (P.char.vehicle || !this.inShop()) return []; return P.isGun() ? (P.aiming ? [] : ['.tbtn[data-act=aim]']) : [touch() && !bar.open() ? '#invbar .sel' : bar.slot('pistol')]; }

  ended(done) {
    if (done) { G.ui.bigText('Clean getaway', '#ff3f9e', 'Nobody saw a thing'); bus.emit('sound', 'passed'); } else G.ui.toast('Tutorial skipped. The controls are in the pause menu');
    G.nit.after(done ? 6 : 4);
  }
}
