// Zamazama: order stuff on the phone, a drone brings it.
import * as THREE from './three.js';
import { G, clamp, rand, dist, bus, fmtMoney } from './game.js';
import { vehicleGeo } from './models.js';
import { WEAPONS } from './weapons.js';
import { VEH } from './vehicles.js';

export const ZSHOPS = [
  { id: 'pharmacy', name: 'MediQuick Pharmacy', icon: '💊', color: '#14b8a6', items: [
    { id: 'medkit', icon: '🩹', name: 'Medkit', desc: 'Heals 65 HP', price: 120, give: (inv) => inv.medkits++ },
    { id: 'medkit3', icon: '🧰', name: 'Medkit 3-pack', desc: 'Stock up, save $30', price: 330, give: (inv) => (inv.medkits += 3) },
    { id: 'armor', icon: '🦺', name: 'Body Armor', desc: 'Absorbs 70% of damage', price: 450, give: (inv) => inv.armor++ },
    { id: 'snack', icon: '🥪', name: 'Cuban Sandwich', desc: '+20 HP. Delicious.', price: 25, give: (inv) => inv.snacks++ },
  ] },
  { id: 'ammo', name: 'AmmoStation', icon: '🔫', color: '#ff3b2f', items: [
    ...['pistol', 'smg', 'shotgun', 'rifle', 'rpg'].map((w) => ({ id: w, icon: WEAPONS[w].icon, name: WEAPONS[w].name, desc: `Comes with ${WEAPONS[w].ammo} rounds`, price: WEAPONS[w].price, weapon: w })),
    ...['pistol', 'smg', 'shotgun', 'rifle', 'rpg'].map((w) => ({ id: w + '_ammo', icon: '📦', name: WEAPONS[w].name + ' ammo', desc: `+${WEAPONS[w].ammo} rounds`, price: WEAPONS[w].ammoPrice, ammo: w })),
  ] },
  { id: 'hammer', name: 'Hammer Depot', icon: '🛠️', color: '#ff8a00', items: [
    { id: 'drill', icon: '🪛', name: 'Vault Drill 9000', desc: 'Reusable. Cracks any bank vault.', price: 500, once: true, give: (inv) => { inv.drill = true; } },
  ] },
];

export function itemOwned(it) {
  const inv = G.save.data.inv;
  if (it.once && it.id === 'drill') return inv.drill;
  return false;
}

// every product by its id, with the shop it's in
const ITEMS = new Map(); for (const S of ZSHOPS) for (const it of S.items) ITEMS.set(it.id, { S, it });
export const zItemOf = (id) => ITEMS.get(id);
export const zSingle = (it) => !!(it.weapon || it.once); // one is all you can have
const CART_MAX = 20; // of the same thing

export const EXPRESS_PRICE = 50000, EXPRESS_ITEM = 3, EXPRESS_CAR = 5;
export const hasExpress = () => !!G.save.data.expressAir;
// how long a car takes from a garage (or 5 s flat with ExpressAir)
export function carEta(far) { return hasExpress() ? EXPRESS_CAR : Math.round(clamp(5 + far / 75, 5, 40)); }

// what's in the parcel, in words
export function contents(items, max = 99) {
  const w = items.slice(0, max).map(({ it, q }) => (q > 1 ? `${q}× ` : '') + it.name), rest = items.length - w.length;
  return w.join(', ') + (rest > 0 ? ` and ${rest} more` : '');
}

export class Drones {
  constructor() {
    this.list = [];      // { kind: 'item'|'car', x,y,z, phase, t, eta, ... }
    this.orders = [];    // for the phone UI
    this.spare = {};     // rounds that got here before their gun
  }

  // a gun or a drill that's in a parcel right now
  coming(it) { return this.list.some((d) => d.kind === 'item' && d.phase !== 'leave' && d.order.items.some((l) => l.it === it)); }
  // why you can't have this one ('' = go ahead). has(id): is it in the cart too?
  why(it, has = () => false) {
    const inv = G.save.data.inv;
    if ((it.weapon && inv.weapons[it.weapon]) || itemOwned(it)) return it.weapon ? 'You already own that. Buy ammo instead' : 'You already own that';
    if (zSingle(it) && this.coming(it)) return 'That one is already on its way';
    if (it.ammo && !inv.weapons[it.ammo] && !has(it.ammo) && !this.coming(ITEMS.get(it.ammo).it)) return `You need a ${WEAPONS[it.ammo].name} first`;
    return '';
  }
  // Buy: this one thing, right now
  order(shop, item) {
    const no = this.why(item); if (no) { G.ui.toast(no); return false; }
    if (!G.save.spend(item.price)) { G.ui.toast(`Not enough cash (${fmtMoney(item.price)})`); bus.emit('sound', 'click'); return false; }
    return this.send([{ it: item, q: 1 }]);
  }

  // ---- the cart: kept with your save, so it's still there next time
  cart() { // [{ S, it, q }]. Whatever you got some other way meanwhile drops out by itself
    const d = G.save.data; if (!Array.isArray(d.zcart)) d.zcart = [];
    const has = (id) => d.zcart.some((l) => l.id === id && l.q > 0), ok = d.zcart.filter((l) => l && l.q > 0 && ITEMS.has(l.id) && !this.why(ITEMS.get(l.id).it, has));
    if (ok.length !== d.zcart.length) { d.zcart = ok; G.save.dirty(); }
    return ok.map((l) => ({ S: ITEMS.get(l.id).S, it: ITEMS.get(l.id).it, q: l.q }));
  }
  inCart(id) { const l = (G.save.data.zcart || []).find((x) => x.id === id); return l ? l.q : 0; }
  cartSum() { const C = this.cart(); return { n: C.reduce((a, l) => a + l.q, 0), total: C.reduce((a, l) => a + l.q * l.it.price, 0) }; }
  // one more or one less; a gun or a drill goes in and out
  cartAdd(id, by = 1) {
    this.cart(); const d = G.save.data, e = ITEMS.get(id), l = d.zcart.find((x) => x.id === id); if (!e) return false;
    if (by > 0 && !l) {
      const no = this.why(e.it, (k) => this.inCart(k) > 0); if (no) { G.ui.toast(no); return false; }
      d.zcart.push({ id, q: 1 });
    } else if (l) {
      if (by > 0 && l.q >= CART_MAX) { G.ui.toast(`${CART_MAX} is all one drone can carry of those`); return false; }
      l.q += zSingle(e.it) ? -l.q : by; const n = d.zcart.length; this.cart(); d.zcart = d.zcart.filter((x) => x.q > 0);
      if (e.it.weapon && l.q <= 0 && n - d.zcart.length > 1) G.ui.toast(`Took the ${e.it.name} ammo out too`);
    }
    G.save.dirty(); bus.emit('sound', 'ui'); return true;
  }
  cartClear() { G.save.data.zcart = []; G.save.dirty(); }
  checkout() {
    const C = this.cart(), { total } = this.cartSum(); if (!C.length) return false;
    if (!G.save.spend(total)) { G.ui.toast(`Not enough cash (${fmtMoney(total)})`); bus.emit('sound', 'click'); return false; }
    this.cartClear(); return this.send(C);
  }

  // paid for: one parcel, one drone
  send(lines) {
    const ex = hasExpress(), eta = ex ? EXPRESS_ITEM : 10, n = lines.reduce((a, l) => a + l.q, 0), d = G.save.data, B = d.zbuys || (d.zbuys = {});
    const o = { label: lines.length > 1 ? `${n} items` : (n > 1 ? `${n}× ` : '') + lines[0].it.name, items: lines.map(({ it, q }) => ({ it, q })), n, eta, t: 0, express: ex };
    for (const { it, q } of lines) { const b = B[it.id] || (B[it.id] = { n: 0, t: 0 }); b.n += q; b.t = Date.now(); } // (what "For you" goes by)
    this.orders.push(o); this.launch('item', eta, o); G.save.dirty();
    G.ui.toast(ex ? `⚡ ExpressAir: ${o.label} arriving in ${eta}s` : `📦 Zamazama: ${o.label} arriving in ${eta}s by drone`, 0, 'zama');
    bus.emit('sound', 'ui');
    return o;
  }

  // ---- "For you": what you buy the most comes first, then what you could use, going by what you carry and where you shop
  forYou() {
    const d = G.save.data, inv = d.inv, B = d.zbuys || {}, all = [...ITEMS.values()].filter(({ it }) => !this.why(it) && !(it.weapon && inv.weapons[it.weapon]));
    const n = (e) => (B[e.it.id] ? B[e.it.id].n : 0), top = all.filter(n).sort((a, b) => n(b) - n(a) || B[b.it.id].t - B[a.it.id].t).slice(0, 6);
    const sum = Object.values(B).reduce((a, b) => a + b.n, 0) || 1, share = (S) => S.items.reduce((a, it) => a + (B[it.id] ? B[it.id].n : 0), 0) / sum;
    const need = ({ S, it }) => { // [how much, why]
      const k = share(S) * 0.9 - (it.price > d.money ? 0.6 : 0);
      if (it.ammo) { const w = inv.weapons[it.ammo], left = w ? w.mag + w.reserve : 0, few = left < WEAPONS[it.ammo].ammo; return [k + (left === 0 ? 2.2 : few ? 1.4 : 0.35), left === 0 ? "You're out" : few ? `Only ${left} rounds left` : '']; }
      if (it.id === 'medkit') return [k + (inv.medkits ? 0.7 : 2), inv.medkits ? '' : "You're out"]; if (it.id === 'armor') return [k + (inv.armor ? 0.4 : 1.3), inv.armor ? '' : 'You have none'];
      if (it.id === 'snack') return [k + (inv.snacks ? 0.2 : 0.9), inv.snacks ? '' : "You're out"]; if (it.id === 'medkit3') return [k + 0.1, '']; if (it.id === 'pistol') return [k + 1.2, '']; return [k + (it.id === 'drill' ? 0.6 : 0.3), ''];
    };
    const more = all.filter((e) => !top.includes(e)).map((e) => ({ e, r: need(e) })).sort((a, b) => b.r[0] - a.r[0]).slice(0, top.length > 2 ? 2 : 4);
    return { top: top.map((e) => ({ S: e.S, it: e.it, why: `Bought ${n(e)}×` })), more: more.map(({ e, r }) => ({ S: e.S, it: e.it, why: r[1] })) };
  }

  orderCar(rec, opt = {}) { // opt.free: the Concierge's valet (office cars, on the house)
    if (rec.out) { G.ui.toast('That car is already out'); return false; }
    if (G.player.interior || (G.homes && G.homes.at)) { G.ui.toast(G.garage.interior ? "You're already in a garage!" : 'Head outside first, the drone needs a street'); return false; }
    if (!opt.free && !G.save.spend(100)) { G.ui.toast('Car delivery costs $100'); return false; }
    rec.out = true; G.save.dirty();
    // the drone lifts it out of the garage it's parked in and flies it over: across town takes a while
    const home = G.garage && G.garage.homeOf ? G.garage.homeOf(rec) : null, pc = G.player.char;
    const far = home ? dist(home.x, home.z, pc.x, pc.z) : 70;
    const eta = carEta(far), ex = hasExpress();
    const o = { label: VEH[rec.type].name, icon: VEH[rec.type].kind === 'bike' ? '🏍️' : '🚗', rec, eta, t: 0, car: true, from: home && home.name, express: ex };
    this.orders.push(o);
    // (ExpressAir drones are already circling nearby: they come in from close by instead of across town)
    this.launch('car', eta, o, home && far > 60 && !ex ? home : null);
    G.ui.toast(ex ? `⚡ ExpressAir: your ${VEH[rec.type].name} lands in ${eta}s` : `${opt.free ? '🛎️ Concierge' : '🚁 Zamazama Car'}: your ${VEH[rec.type].name} is leaving ${home ? home.name : 'the garage'}, lands in ${eta}s`, 0, 'zcar');
    bus.emit('garageChanged');
    return o;
  }

  buyExpress() {
    const d = G.save.data;
    if (d.expressAir) return true;
    if (!G.save.spend(EXPRESS_PRICE)) { G.ui.toast(`ExpressAir costs ${fmtMoney(EXPRESS_PRICE)}`); bus.emit('sound', 'click'); return false; }
    d.expressAir = true; G.save.dirty();
    bus.emit('sound', 'cash');
    G.ui.bigText('EXPRESSAIR', '#ff9900', `Items in ${EXPRESS_ITEM} s · cars in ${EXPRESS_CAR} s · forever`);
    return true;
  }

  launch(kind, eta, order, from) {
    const P = G.player.char;
    const a = rand(0, Math.PI * 2);
    const R = kind === 'car' ? 70 : 60;
    const d = { kind, order, t: 0, eta, x: P.x + Math.cos(a) * R, y: 45, z: P.z + Math.sin(a) * R, yaw: 0, phase: 'fly', sx: 0, sz: 0 };
    // from a garage: out of its door, up over the rooftops, across, and down to you
    if (from) { d.x = from.x + Math.sin(from.yaw || 0) * 6; d.z = from.z + Math.cos(from.yaw || 0) * 6; d.y = 5; d.cruise = true; d.y0 = 5; }
    d.sx = d.x; d.sz = d.z;
    if (kind === 'car') {
      const v = G.vehicles.spawn(order.rec.type, d.x, d.z, 0, order.rec.paint);
      v.static = true; v.ownedRec = order.rec; v.owned = true; v.carried = true;
      d.car = v;
    }
    this.list.push(d);
  }

  // find a free spot on a road next to the player for a car to land
  landingSpot(px, pz) {
    const r = G.map.nearestRoad(px, pz);
    let x = px + 4, z = pz + 4;
    if (r && r.d < 30) {
      const e = r.edge;
      for (const off of [0, 6, -6, 12, -12]) {
        const tx = r.x + e.dx * off + (-e.dz) * 3, tz = r.z + e.dz * off + e.dx * 3;
        if (!G.vehicles.near(tx, tz, 4, []).filter((v) => !v.carried).length) return { x: tx, z: tz, yaw: Math.atan2(e.dx, e.dz) };
      }
      return { x: r.x, z: r.z, yaw: Math.atan2(e.dx, e.dz) };
    }
    return { x, z, yaw: 0 };
  }

  update(dt) {
    const P = G.player;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const d = this.list[i];
      d.t += dt;
      if (d.order) d.order.t = d.t;
      const pc = P.char;
      if (d.phase === 'fly') {
        // timed so it shows up exactly on the ETA
        if (P.interior) { if (d.t >= d.eta) this.deliver(d); continue; }
        let tx = pc.x, tz = pc.z;
        if (d.kind === 'car') { if (!d.spot || d.t % 1 < dt) d.spot = this.landingSpot(pc.x, pc.z); tx = d.spot.x; tz = d.spot.z; }
        const remain = Math.max(0.05, d.eta - 1.5 - d.t);
        const dx = tx - d.x, dz = tz - d.z;
        const step = Math.min(1, dt / remain);
        d.x += dx * step; d.z += dz * step;
        if (d.cruise) { // climb to 75 m, cruise, then come down over the last stretch
          const k = d.t / Math.max(0.1, d.eta - 1.5), want = k < 0.2 ? d.y0 + (75 - d.y0) * (k / 0.2) : k < 0.75 ? 75 : 75 + (14 - 75) * ((k - 0.75) / 0.25);
          d.y += (want - d.y) * Math.min(1, dt * 4);
        } else d.y += ((d.kind === 'car' ? 14 : 8) - d.y) * step;
        d.yaw = Math.atan2(dx, dz);
        if (d.t >= d.eta - 1.5) d.phase = 'down';
      } else if (d.phase === 'down') {
        const ty = d.kind === 'car' ? 4.2 : 2.6;
        d.y += (ty - d.y) * Math.min(1, dt * 3);
        if (d.kind !== 'car') { d.x += (pc.x - d.x) * Math.min(1, dt * 3); d.z += (pc.z - d.z) * Math.min(1, dt * 3); }
        if (d.t >= d.eta) this.deliver(d);
      } else if (d.phase === 'leave') {
        d.y += dt * 9; d.x += Math.sin(d.yaw) * dt * 12; d.z += Math.cos(d.yaw) * dt * 12;
        if (d.y > 70) { this.list.splice(i, 1); continue; }
      }
      if (d.car) {
        const v = d.car;
        if (d.phase !== 'leave') { v.x = d.x; v.z = d.z; v.y = d.y - 4.1; v.yaw = d.spot ? d.spot.yaw : d.yaw; v.vx = v.vz = v.vy = 0; }
      }
    }
    this.orders = this.orders.filter((o) => o.t < o.eta + 4);
  }

  deliver(d) {
    const inv = G.save.data.inv, P = G.player;
    d.phase = 'leave';
    if (d.kind === 'item') {
      const L = d.order.items.slice().sort((a, b) => (a.it.weapon ? 0 : 1) - (b.it.weapon ? 0 : 1)); let gun = null; // guns first: the rounds go in them
      for (const { it, q } of L) {
        if (it.weapon) { const W = WEAPONS[it.weapon]; inv.weapons[it.weapon] = { mag: W.mag, reserve: W.ammo - W.mag + (this.spare[it.weapon] || 0) }; this.spare[it.weapon] = 0; if (!gun || it.price > gun.price) gun = it; }
        else if (it.ammo) { const w = inv.weapons[it.ammo], r = WEAPONS[it.ammo].ammo * q; if (w) w.reserve += r; else this.spare[it.ammo] = (this.spare[it.ammo] || 0) + r; } // (its gun is on a slower drone)
        else if (it.give) for (let k = 0; k < q; k++) it.give(inv);
      }
      if (gun) G.player.equip(gun.weapon);
      G.weapons.dust(G.player.char.x, 0.3, G.player.char.z);
      G.ui.toast(`📦 Delivered: ${contents(d.order.items, 3)}`, 0, 'zama');
      bus.emit('sound', 'drop');
      bus.emit('invChanged');
      G.save.dirty();
    } else {
      const v = d.car;
      if (P.interior) { // delivered to the street, outside the garage
        const g = G.places.myGarage();
        v.x = g.doorX + Math.sin(g.yaw) * 7; v.z = g.doorZ + Math.cos(g.yaw) * 7; v.yaw = g.yaw;
      }
      v.y = Math.max(0, G.map.groundY(v.x, v.z)); v.static = false; v.carried = false; v.vy = -1;
      G.weapons.dust(v.x, 0.3, v.z);
      G.ui.toast(`🚗 ${v.def.name} delivered!`, 0, 'zcar');
      bus.emit('sound', 'drop');
    }
  }

  nearestBuzz() {
    let b = 0;
    const cam = G.camera.position;
    for (const d of this.list) b = Math.max(b, clamp(1 - dist(d.x, d.z, cam.x, cam.z) / 70, 0, 1));
    return b;
  }

  render(r) {
    const m = this._m || (this._m = new THREE.Matrix4());
    const q = this._q || (this._q = new THREE.Quaternion());
    const e = this._e || (this._e = new THREE.Euler());
    const p = this._p || (this._p = new THREE.Vector3());
    const s = this._s || (this._s = new THREE.Vector3(1, 1, 1));
    const c = this._c || (this._c = new THREE.Color(1, 1, 1));
    for (const d of this.list) {
      e.set(0.1, d.yaw, Math.sin(G.t * 3) * 0.05); q.setFromEuler(e);
      p.set(d.x, d.y, d.z);
      m.compose(p, q, s);
      if (d.kind === 'car') r.pushRaw('bigdrone', () => vehicleGeo('bigdrone'), 4, m, c);
      else {
        r.pushRaw('drone', () => vehicleGeo('drone'), 8, m, c);
        if (d.phase !== 'leave') { const k = 1 + Math.min(0.9, (d.order.n - 1) * 0.07); p.y -= 0.32 + 0.18 * k; s.set(k, k, k); m.compose(p, q, s); s.set(1, 1, 1); r.pushRaw('parcel', () => vehicleGeo('parcel'), 8, m, c); }
      }
    }
  }
}
