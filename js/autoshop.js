// Auto Shops: drive an owned Race Eligible car (or any bike you own) into a bay and buy engine, turbo, gearbox,
// tyre, brake, suspension and weight upgrades. Upgrades live on the garage record (rec.tune) and feed
// carSpec() / bikeSpec().
import { G, bus, fmtMoney, escapeHtml, dist } from './game.js';
import { openShop } from './shopui.js';
import { specFor, upgradesFor, partPrice, isRaceEligible, piClass } from './tuning.js';

export class AutoShops {
  constructor() {
    this.shops = G.map.pois.filter((p) => p.type === 'autoshop');
  }
  // inside a shop's footprint?
  shopAt(x, z) {
    for (const p of this.shops) {
      const c = Math.cos(p.yaw), s = Math.sin(p.yaw), dx = x - p.cx, dz = z - p.cz;
      const lx = dx * c - dz * s, lz = dx * s + dz * c;
      if (Math.abs(lx) < p.W / 2 - 0.5 && lz > -p.D / 2 && lz < p.D / 2 + 3) return p;
    }
    return null;
  }
  update() {
    const pc = G.player.char, v = pc.vehicle;
    if (!v) {
      for (const p of this.shops) if (dist(p.doorX, p.doorZ, pc.x, pc.z) < 6) G.places.setPrompt(`🔧 ${p.name}: ride or drive in to tune it`, null, [p.doorX, p.doorZ]);
      return;
    }
    const p = this.shopAt(v.x, v.z);
    if (!p) return;
    if (v.kind !== 'car' && v.kind !== 'bike') return;
    const bike = v.kind === 'bike';
    if (!bike && !isRaceEligible(v.type)) { G.places.setPrompt(`🔧 Only Race Eligible cars (and bikes) can be tuned (check Vehicle Info)`, null); return; }
    if (!v.ownedRec) { G.places.setPrompt(`🔧 You can only tune ${bike ? 'bikes' : 'cars'} you own (park it in your garage first)`, null); return; }
    if (Math.abs(v.speed) > 2) { G.places.setPrompt(`🔧 Stop in the bay to tune your ${v.def.name}`, null); return; }
    G.places.setPrompt(`🔧 Tune your ${v.def.name}`, () => this.open(v, p));
  }

  open(v, shop) {
    const rec = v.ownedRec, tune = () => rec.tune || {}, ups = upgradesFor(v.def);
    const stats = (n) => [['Class', `${piClass(n.pi).letter} ${n.pi}`], ['Power', n.pedal ? 'Pedals' : `${n.hp} hp`], ['0-100', n.t100 >= 59 ? 'Never' : `${n.t100.toFixed(1)} s`], ['Top speed', `${Math.round(n.vmax * 3.6)} km/h`], ['Grip', `${n.grip.toFixed(2)} g`], ['Weight', `${Math.round(n.mass)} kg`]];
    openShop({ id: 'tune:' + v.def.id, name: shop.name, line: `${escapeHtml(v.def.name)} on the lift.`, sign: ['#1c1d22', '#e06a1a'], tabs: ups.map((u) => [u.id, u.name]),
      foot: `A new part replaces the one in its slot. Going back to stock is free, for the lower race classes.${v.kind === 'bike' ? ' The class counts for Bike Races.' : ''}`,
      items: (tab) => {
        const u = ups.find((x) => x.id === tab) || ups[0], cur = tune()[u.id] | 0, now = stats(specFor(v.def, tune()));
        return u.levels.map(([name], lv) => { const n = stats(specFor(v.def, Object.assign({}, tune(), { [u.id]: lv }))); return { id: `${u.id}:${lv}`, name, price: lv === cur ? undefined : lv === 0 ? 0 : partPrice(v.def, u, lv), pic: `${u.id}:${lv}`, own: lv === cur ? 'Fitted' : null, cta: lv === cur ? null : lv ? 'Fit it' : 'Back to stock', desc: lv === cur ? 'This is what\'s on it now.' : '', specs: n.map(([k, val], i) => [k, val === now[i][1] ? val : `${now[i][1]} → ${val}`]) }; });
      },
      buy: (it) => {
        const [id, l] = it.id.split(':'), u = ups.find((x) => x.id === id), lv = +l, price = lv === 0 ? 0 : partPrice(v.def, u, lv);
        if (price && !G.save.spend(price)) { G.ui.toast(`You need ${fmtMoney(price)}`); return; }
        rec.tune = Object.assign({}, tune(), { [id]: lv }); rec.tune.v = (rec.tune.v || 0) + 1; G.save.dirty(); bus.emit('sound', price ? 'cash' : 'ui'); if (price) G.ui.toast(`🔧 ${u.levels[lv][0]} fitted`);
      } });
  }
}
