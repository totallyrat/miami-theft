// Auto Shops: drive an owned Race Eligible car (or any bike you own) into a bay and buy engine, turbo, gearbox,
// tyre, brake, suspension and weight upgrades. Upgrades live on the garage record (rec.tune) and feed
// carSpec() / bikeSpec().
import { G, bus, fmtMoney, escapeHtml, dist } from './game.js';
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
      for (const p of this.shops) if (dist(p.doorX, p.doorZ, pc.x, pc.z) < 6) G.places.setPrompt(`🔧 ${p.name}: ride or drive in to tune it`, null);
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
    const rec = v.ownedRec;
    const render = () => {
      const tune = rec.tune || {};
      const now = specFor(v.def, tune), pc = piClass(now.pi);
      const rows = upgradesFor(v.def).map((u) => {
        const cur = tune[u.id] | 0;
        const btns = u.levels.map(([name], lv) => {
          const price = partPrice(v.def, u, lv);
          const nt = Object.assign({}, tune, { [u.id]: lv });
          const ns = specFor(v.def, nt), dpi = ns.pi - now.pi;
          const tag = lv === cur ? '<em>fitted</em>' : lv === 0 ? 'free' : lv < cur ? `${fmtMoney(price)}` : fmtMoney(price);
          return `<button class="tu-lv${lv === cur ? ' on' : ''}" data-u="${u.id}" data-lv="${lv}" ${lv === cur ? 'disabled' : ''}><b>${escapeHtml(name)}</b><small>${tag}${lv !== cur && dpi ? ` · PI ${dpi > 0 ? '+' : ''}${dpi}` : ''}</small></button>`;
        }).join('');
        return `<div class="tu-row"><div class="tu-name">${u.icon} ${u.name}</div><div class="tu-lvs">${btns}</div></div>`;
      }).join('');
      return `<h2>🔧 ${escapeHtml(shop.name)}</h2>
        <div class="tu-car"><b>${escapeHtml(v.def.name)}</b><span class="vi-pi" style="--c:${pc.color}"><i>${pc.letter}</i>${now.pi}</span>
        <small>${now.pedal ? 'pedal power' : now.hp + ' hp'} · ${Math.round(now.mass)} kg · 0-100 ${now.t100 >= 59 ? '—' : now.t100.toFixed(1) + ' s'} · ${Math.round(now.vmax * 3.6)} km/h · grip ${now.grip.toFixed(2)} g</small></div>
        <div class="tu">${rows}</div><p class="muted">Installing a part replaces the one in that slot (going back to stock is free, for lower-class races).${now.bike ? ' Bike parts cost 60% of the car price; the PI is for Bike Races.' : ''} You have ${fmtMoney(G.save.data.money)}.</p>`;
    };
    const mount = (root) => {
      root.querySelectorAll('.tu-lv').forEach((b) => b.addEventListener('click', () => {
        const u = upgradesFor(v.def).find((x) => x.id === b.dataset.u), lv = +b.dataset.lv;
        const price = lv === 0 ? 0 : partPrice(v.def, u, lv);
        if (price && !G.save.spend(price)) { G.ui.toast(`You need ${fmtMoney(price)}`); return; }
        rec.tune = Object.assign({}, rec.tune || {}, { [u.id]: lv });
        rec.tune.v = ((rec.tune && rec.tune.v) || 0) + 1;
        G.save.dirty();
        bus.emit('sound', price ? 'cash' : 'ui');
        if (price) G.ui.toast(`🔧 ${u.levels[lv][0]} fitted`);
        G.ui.dialog(render(), mount, true);
      }));
    };
    G.ui.dialog(render(), mount, true);
  }
}
