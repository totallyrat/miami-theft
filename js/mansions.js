// The mansions you can own. For now that is Casa Aurelia on Isla Aurelia (aureliamansion.js draws it): who gets in, buying it,
// building the rooms while you are near, the cars that stay on their spaces, and what you can do inside.
import { G, bus, dist, fmtMoney } from './game.js';
import { HOME } from './aurelia.js';
import { homeShell, buildHome, dropHome, lamps, toWorld, toLocal, inHome, GATE, BAYS, HT } from './aureliamansion.js';
import { VEH } from './vehicles.js';
import { openClothes } from './clothes.js';
import { ico } from './icons.js';

export const MANSION = { id: 'aurelia', name: HOME.name, price: 4200000, where: 'Isla Aurelia', loc: 'man:aurelia' };
const FACTS = [['home', 'Thirteen rooms on two floors, right on the sea'], ['car', 'Your own space in the drive, two more in the car gallery'], ['lock', 'A gate that opens for you and nobody else'], ['palm', 'A long pool, a pavilion, a fire bowl and a dock'], ['bed', 'Your bedroom, a dressing room, a spa and a cinema']];

export class Mansions {
  constructor(scene) {
    this.scene = scene; this.I = null; this.keep = false; this.t = 0; this.live = [null, null, null]; this.shell = homeShell(); scene.add(this.shell);
    const [ax, az] = toWorld(-22, -8), [bx, bz] = toWorld(22, 10); this.r = { x0: Math.min(ax, bx), x1: Math.max(ax, bx), z0: Math.min(az, bz), z1: Math.max(az, bz) };
    this.zones = [{ ...this.r, h: HT.C1, lights: lamps(), room: 'aurelia', near: 3.3 }];
    const [gx, gz] = toWorld(GATE.x, GATE.z), mine = () => this.owns();
    this.gate = G.doors.add({ x: gx, z: gz, yaw: HOME.yaw, w: GATE.w - 0.1, h: 2.3, kind: 'villa', allow: mine, why: () => `${MANSION.name} is for sale. The keypad beside the gate has the details` });
    this.pad = toWorld(GATE.x - GATE.w / 2 - 1.5, GATE.z + 1.0); this.bays = BAYS.map(([x, z, a]) => { const [X, Z] = toWorld(x, z); return { x: X, z: Z, yaw: HOME.yaw + a }; });
  }
  owns(id = 'aurelia') { return (G.save.data.mansions || []).includes(id); }
  // are you in the house (or on its ground)?
  at() { const c = G.player.char; return !!this.I && !G.player.interior && c.x < 4500 && inHome(...toLocal(c.x, c.z)) && c.y < HT.C1; }
  ground(x, z, m = 0) { return x > HOME.x0 - m && x < HOME.x1 + m && z > HOME.z0 - m && z < HOME.z1 + m; }
  give() { const d = G.save.data; if (this.owns()) return false; (d.mansions = d.mansions || []).push('aurelia'); G.save.dirty(); if (G.minimap && G.minimap.redraw) G.minimap.redraw(); return true; }
  buy() {
    if (this.owns()) return false; if (!G.save.spend(MANSION.price)) { G.ui.toast(`${MANSION.name} costs ${fmtMoney(MANSION.price)}`); bus.emit('sound', 'deny'); return false; }
    if (G.qb) G.qb.log(MANSION.price, 'Zamazama Estates', `Mansion · ${MANSION.name}`, 'out'); this.give(); bus.emit('sound', 'cash'); G.ui.bigText('CASA AURELIA IS YOURS', '#f0d9a0', 'The gate knows you now'); G.guides.show('mansion', 'aurelia'); return true;
  }
  offer() {
    const m = G.save.data.money, no = m < MANSION.price; bus.emit('sound', 'ui');
    G.ui.dialog(`<div class="mn"><header><small>${MANSION.where}</small><h2>${MANSION.name}</h2></header><ul>${FACTS.map(([i, t]) => `<li><i>${ico(i)}</i>${t}</li>`).join('')}</ul><footer><span><b>${fmtMoney(MANSION.price)}</b><small>You have ${fmtMoney(m)}</small></span><button data-m="no">Not now</button><button class="primary" data-m="yes"${no ? ' disabled' : ''}>${no ? `${fmtMoney(MANSION.price - m)} short` : 'Buy it'}</button></footer></div>`, (root) => { root.querySelectorAll('[data-m]').forEach((q) => { q.onclick = () => { G.ui.closeDialog(); if (q.dataset.m === 'yes') this.buy(); }; }); });
  }
  // the rooms: there while you (or a tour's camera) are near, gone when you're not
  wake() { if (this.I) return; this.I = buildHome(this.scene, () => this.owns()); this.shell.visible = false; }
  sleepHouse() { if (!this.I) return; dropHome(this.scene, this.I); this.I = null; this.shell.visible = true; }
  update(dt) {
    const P = G.player, c = P.char; if (!c) return;
    if ((this.t -= dt) <= 0) {
      this.t = 0.3; const d = P.interior || c.x > 4500 ? 1e9 : Math.hypot(Math.max(this.r.x0 - c.x, 0, c.x - this.r.x1), Math.max(this.r.z0 - c.z, 0, c.z - this.r.z1)), v = c.vehicle, fast = v && v.def.fly && c.y > 45;
      if (this.keep || (d < 62 && !fast)) this.wake(); else if (d > 95 || fast) this.sleepHouse();
      if (!this.I) { const D = Math.hypot(G.camera.position.x - HOME.x, G.camera.position.z - HOME.z); this.shell.visible = D < 700; } this.cars(d);
    }
    if (P.state !== 'alive' || P.interior || P.activity || c.vehicle || !this.ground(c.x, c.z, 4) || (G.missions.active && G.missions.active.def.quiet)) return;
    if (!this.owns()) { if (dist(c.x, c.z, ...this.pad) < 1.9) G.places.setPrompt(`${MANSION.name} · for sale`, () => this.offer(), this.pad); return; }
    if (this.I) for (const s of this.I.spots) if (Math.abs(c.y - s.y) < 1.2 && dist(c.x, c.z, s.x, s.z) < (s.r || 1.7)) { this.use(s); break; }
  }
  use(s) {
    const P = G.player, c = P.char, at = [s.x, s.z], go = (t, fn) => G.places.setPrompt(t, fn, at), act = (o, x, z, yaw, lift = 0) => { P.spawnAt(x, z, yaw); c.y = s.y + lift; P.activity = Object.assign({ t: 0, lift, from: at }, o); };
    if (s.k === 'wardrobe') go('Wardrobe: change your look', () => openClothes(null));
    else if (s.k === 'bed') go('Sleep until morning', () => { G.ui.fade(); act({ type: 'sleep', dur: 3, onDone: () => { G.R.hour = 8; c.health = P.maxHealth(); G.ui.bigText('GOOD MORNING', '#ffd27a', '08:00 · fully rested'); G.save.dirty(); } }, s.lie[0], s.lie[1], s.lyaw, 0.6); });
    else if (s.k === 'fridge') go('Something from the fridge', () => { c.health = Math.min(P.maxHealth(), c.health + 25); G.ui.toast('+25 health'); bus.emit('sound', 'heal'); });
    else if (s.k === 'radio') go(G.audio.homeRadio ? 'Turn the stereo off' : 'Turn on the stereo (Vice FM)', () => { G.audio.homeRadio = !G.audio.homeRadio; });
    else if (s.k === 'bar') go('Order a drink', () => G.homes.openBar());
    else if (s.k === 'cinema') go('Sit down and watch', () => act({ type: 'sit', dur: 1e9 }, ...toWorld(-17.35, 5.3), HOME.yaw - Math.PI / 2));
    else if (s.k === 'gym') go('Work out', () => { const f = G.save.data.fitness, was = f.sta; act({ type: 'run', dur: 7, progress: true, label: 'Treadmill', onDone: () => { f.sta = Math.min(100, f.sta + 4); c.health = Math.min(P.maxHealth(), c.health + 10); G.save.dirty(); G.ui.toast(`Stamina ${was} → ${f.sta}`); } }, ...toWorld(13.4, -5.6), HOME.yaw + Math.PI, 0.215); });
  }
  // the car you leave on one of the three spaces stays there: next time it's waiting for you
  here(q, r) { return G.vehicles.near(q.x, q.z, r + 1, []).find((v) => !v.removed && Math.abs(v.y || 0) < 2 && dist(v.x, v.z, q.x, q.z) < r); }
  list() { return G.save.data.garage.filter((r) => r.loc === MANSION.loc); }
  cars(d) {
    if (!this.owns() || (G.net && G.net.ultraClient)) return; const c = G.player.char, L = this.list();
    this.bays.forEach((q, i) => {
      let v = this.live[i]; const rec = L.find((r) => r.spot === i);
      if (v && (v.removed || v.destroyed)) v = this.live[i] = null;
      if (v && rec && rec.out && v.driver !== c && dist(v.x, v.z, q.x, q.z) < 4) { G.vehicles.remove(v); v = this.live[i] = null; } // (it was flown out to you)
      if (v && dist(v.x, v.z, q.x, q.z) > 5) { if (v.ownedRec) { v.ownedRec.out = true; G.save.dirty(); } v = this.live[i] = null; }
      if (d > 230) { if (v && v.driver !== c) { G.vehicles.remove(v); this.live[i] = null; } return; }
      if (!v && rec && !rec.out && VEH[rec.type] && d < 170 && !this.here(q, 2.6)) { v = this.live[i] = G.vehicles.spawn(rec.type, q.x, q.z, q.yaw, rec.paint); v.ownedRec = rec; v.owned = v.keep = v.parked = true; v.ctrl.handbrake = true; if (rec.tune) v.tune = rec.tune; }
      if (v || d > 60) return;
      // somebody just parked here: is it yours to keep?
      const o = this.here(q, 1.9); if (!o || o.driver || Math.abs(o.speed) > 0.4 || o.removed || o.destroyed || o.police || o.heist || o.mission || !['car', 'bike'].includes(o.kind) || o.def.len > 7.5 || o === this.no) return;
      if (G.net && G.net.connected && o.remote) return;
      const old = o.ownedRec && L.includes(o.ownedRec) ? o.ownedRec : null, got = old || G.save.garageStore(o, MANSION.loc); if (!got) { this.no = o; G.ui.toast('All three spaces already belong to a car'); return; }
      const other = this.list().find((r) => r !== got && r.spot === i); if (other) other.spot = got.spot; got.spot = i; got.floor = 0; got.out = false; got.paint = o.paint.getHex(); o.ownedRec = got; o.owned = o.keep = o.parked = true; o.ctrl.handbrake = true; this.live[i] = o; G.save.dirty(); bus.emit('garageChanged'); G.ui.toast(i ? `${o.def.name} stays in the car gallery` : `${o.def.name} stays in your drive`); bus.emit('sound', 'ui');
    });
  }
}
