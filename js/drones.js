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

export const EXPRESS_PRICE = 50000, EXPRESS_ITEM = 3, EXPRESS_CAR = 5;
export const hasExpress = () => !!G.save.data.expressAir;
// how long a car takes from a garage (or 5 s flat with ExpressAir)
export function carEta(far) { return hasExpress() ? EXPRESS_CAR : Math.round(clamp(5 + far / 75, 5, 40)); }

export class Drones {
  constructor() {
    this.list = [];      // { kind: 'item'|'car', x,y,z, phase, t, eta, ... }
    this.orders = [];    // for the phone UI
  }

  order(shop, item) {
    const inv = G.save.data.inv;
    if (item.ammo && !inv.weapons[item.ammo]) { G.ui.toast(`You need a ${WEAPONS[item.ammo].name} first`); return false; }
    if (item.weapon && inv.weapons[item.weapon]) { G.ui.toast('You already own that — buy ammo instead'); return false; }
    if (itemOwned(item)) { G.ui.toast('You already own that'); return false; }
    if (!G.save.spend(item.price)) { G.ui.toast(`Not enough cash (${fmtMoney(item.price)})`); bus.emit('sound', 'click'); return false; }
    const eta = hasExpress() ? EXPRESS_ITEM : 10;
    const o = { label: item.name, icon: item.icon || shop.icon, item, eta, t: 0, express: hasExpress() };
    this.orders.push(o);
    this.launch('item', eta, o);
    G.ui.toast(hasExpress() ? `⚡ ExpressAir: ${item.name} arriving in ${eta}s` : `📦 Zamazama: ${item.name} arriving in 10s by drone`, 0, 'zama');
    bus.emit('sound', 'ui');
    return o;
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
      const it = d.order.item;
      if (it.weapon) { inv.weapons[it.weapon] = { mag: WEAPONS[it.weapon].mag, reserve: WEAPONS[it.weapon].ammo - WEAPONS[it.weapon].mag }; G.player.equip(it.weapon); }
      else if (it.ammo) { const w = inv.weapons[it.ammo]; if (w) w.reserve += WEAPONS[it.ammo].ammo; }
      else if (it.give) it.give(inv);
      G.weapons.dust(G.player.char.x, 0.3, G.player.char.z);
      G.ui.toast(`📦 Delivered: ${it.name}`, 0, 'zama');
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
        if (d.phase !== 'leave') { p.y -= 0.5; m.compose(p, q, s); r.pushRaw('parcel', () => vehicleGeo('parcel'), 8, m, c); }
      }
    }
  }
}
