// Offices: three towers (map.js HOMES with office:), one office at a time. The desk in the lobby leases them (or the
// Estates app). The lobby elevator is a little scene: you walk to the call button and press it, the doors open, you
// step in and press again, the doors close, black, and you walk out upstairs. The office is the same in every tower
// (reception + Marisol, the planning screen for the office heists, the boss desk, a lounge + bar, a wardrobe). The
// tower decides where you are, the garage underneath (5 / 10 / 20 cars: OFFICE_TIERS) and the price. The same
// elevator goes down to the garage and up to the helipad.
// Marisol is a contact too (Messages quick replies, FaceTime with choices): Helicopter Dropoff (one flies in, lands
// near you, the pilot jumps out and runs, it's yours) and Car Service (a limo picks you up and drops you anywhere).
import * as THREE from './three.js';
import { G, bus, clamp, dist, rand, pick, fmtMoney, escapeHtml, angDiff } from './game.js';
import { GeoBuilder, F } from './models.js';
import { MAT } from './render.js';
import { OFFICE_TIERS, AIRPORT, poiToWorld } from './map.js';
import { Character } from './characters.js';
import { frameOf, wbox, wtop, walls, box2, xz } from './buildings.js';
import { placePassenger } from './crew.js';
import * as FN from './furniture.js';
import * as K from './inkit.js';

const DROP_CD = 45, CAR_CD = 20;
const ease = (k) => k * k * (3 - 2 * k);
const SMALLTALK = [
  ['Business is great. Nobody knows what we do, and they pay us to keep it that way.'],
  ['The plants are fake, the art is real, and the fish tank is bulletproof. Just in case.'],
  ['A man from the building came about the noise complaints. I gave him a fruit basket. He left.'],
  ['Your three o\'clock cancelled. Your four o\'clock is a guy called Knuckles. I said you were in Monaco.'],
  ['I ordered new business cards. They say "Consulting". Nobody ever asks consulting on what.'],
];

export class Offices {
  constructor(scene) {
    this.scene = scene;
    this.list = (G.map.homes || []).filter((H) => H.office);
    this.lobbyDoors = {};      // H.id -> { L, R, open }
    this.upDoors = {};         // H.id -> office floor elevator doors + signs
    this.recept = null;        // Marisol (on the office floor)
    this.drop = null;          // the helicopter on its way to you
    this.car = null;           // Car Service
    this.dropCd = 0; this.carCd = 0;
    this.riding = false;
    const dg = doorGeo();
    for (const H of this.list) {
      if (!H.lobby) continue;
      const fr = frameOf(H), L = new THREE.Mesh(dg, MAT.lite), R = new THREE.Mesh(dg, MAT.lite);
      for (const m of [L, R]) { m.rotation.y = H.yaw; m.matrixAutoUpdate = true; this.scene.add(m); }
      this.lobbyDoors[H.id] = { L, R, open: 0, fr, z: H.lobby.lz0 + 0.04, y: 0.15 };
      this.setDoors(this.lobbyDoors[H.id], 0);
    }
    bus.on('heliLanded', (v) => this.landed(v));
    bus.on('playerWasted', () => this.abortCar());
    bus.on('playerBusted', () => this.abortCar());
  }

  mine() { const o = G.save.data.office; return o ? this.list.find((H) => H.id === o.id) || null : null; }
  tier(H) { return OFFICE_TIERS[H.office]; }
  company() { return ((G.save.data.name || 'Your') + ' Holdings').toUpperCase(); }
  inOffice() { const at = G.homes.at; return !!(at && at.H.office && at.dest.k === 'office'); }

  // ------------------------------------------------------------ elevator doors (two steel panels that slide apart)
  setDoors(D, k) {
    D.open = k;
    const off = 0.525 + k * 1.0;
    const [lx, lz] = poiToWorld(D.fr, -off, D.z), [rx, rz] = poiToWorld(D.fr, off, D.z);
    D.L.position.set(lx, D.y, lz); D.R.position.set(rx, D.y, rz);
  }
  doorsTo(D, to, secs = 1) { let done = false; const t = this.doorTask(D, to, secs); G.cutscene.tasks.push((dt) => (done = t(dt))); return () => done; }
  doorTask(D, to, secs = 1) { // a cutscene task: slide the doors open (1) / shut (0)
    const from = D.open;
    let t = 0;
    return (dt) => { t = dt > 50 ? secs : t + dt; this.setDoors(D, from + (to - from) * ease(clamp(t / secs, 0, 1))); return t >= secs; };
  }

  shutAll() { for (const k in this.lobbyDoors) this.setDoors(this.lobbyDoors[k], 0); for (const k in this.upDoors) if (k !== 'cur') this.setDoors(this.upDoors[k], 0); }

  // ------------------------------------------------------------ per frame
  update(dt) {
    this.dropCd = Math.max(0, this.dropCd - dt); this.carCd = Math.max(0, this.carCd - dt);
    this.updateDrop(dt);
    this.updateCar(dt);
    const P = G.player, pc = P.char;
    // Marisol is at her desk while you're in the office
    if (this.inOffice()) this.ensureRecept(G.homes.at.H); else if (this.recept) this.dropRecept();
    if (this.upDoors.cur && !this.inOffice()) this.showUp(null);
    if (P.state !== 'alive' || P.trans || G.garage.interior || G.homes.at || pc.vehicle || (G.cutscene && G.cutscene.active)) return;
    // the lobbies
    for (const H of this.list) {
      if (!H.lobby || Math.abs(pc.x - H.cx) > H.W + 10 || Math.abs(pc.z - H.cz) > H.D + 10) continue;
      const fr = frameOf(H), mine = this.mine() === H;
      const [dx, dz] = poiToWorld(fr, H.lobby.deskL, H.lobby.lz0 + 5.0);
      if (dist(dx, dz, pc.x, pc.z) < 2.6) G.places.setPrompt(`🏢 ${H.name} · office leasing`, () => this.openLeasing(H));
      const [ex, ez] = poiToWorld(fr, 0, H.lobby.elevZ + 0.3);
      if (dist(ex, ez, pc.x, pc.z) < 3) G.places.setPrompt(mine ? '🛗 Elevator up to your office' : `🛗 ${H.name} elevator · tenants only`, mine ? () => this.rideUp(H) : () => this.openLeasing(H));
    }
  }

  // ------------------------------------------------------------ leasing (lobby desk + the Estates app)
  openLeasing(H0) {
    const d = G.save.data, cur = this.mine();
    const cards = this.list.map((H) => {
      const T = this.tier(H), own = cur === H, trade = cur && !own ? Math.round(cur.price * 0.5) : 0;
      return `<div class="vcard${H === H0 ? ' hl' : ''}"><div class="vhead"><b>${escapeHtml(H.name)}</b><span class="cls">${T.stars}</span></div>
        <div class="stats">${escapeHtml(G.map.districtAt(H.cx, H.cz))} · ${Math.round(H.h)} m tall · 🅿️ ${escapeHtml(T.garage)} · 🚁 helipad<br><small>${escapeHtml(T.where)}</small></div>
        ${own ? '<button class="buy" disabled>Your office ✓</button>' : `<button class="buy" data-off="${H.id}">${fmtMoney(H.price)}${trade ? ` <small>(−${fmtMoney(trade)} for ${escapeHtml(cur.name)})</small>` : ''}</button>`}</div>`;
    }).join('');
    G.ui.dialog(`<h2>🏢 Offices</h2><p class="muted">Same office upstairs in all three: reception, the planning screen (the Island Raid and the Security Van Takedown), a lounge and bar, and Marisol, who'll send you a helicopter or a car. The tower decides the location and the garage. One office at a time: moving trades your old one in at half price.</p><div class="dealer">${cards}</div><p class="muted">You have ${fmtMoney(d.money)}.</p>`, (root) => {
      root.querySelectorAll('[data-off]').forEach((b) => b.addEventListener('click', () => { if (this.buy(b.dataset.off)) G.ui.closeDialog(); }));
    }, true);
  }
  buy(id) {
    const d = G.save.data, H = this.list.find((x) => x.id === id), cur = this.mine();
    if (!H || cur === H) return false;
    const trade = cur ? Math.round(cur.price * 0.5) : 0, cost = H.price - trade;
    // moving: your cars move with you (into the new garage, then the main one); refuse if they won't fit
    let moves = [];
    if (cur) {
      const cars = d.garage.filter((r) => r.loc === 'off:' + cur.id);
      const capNew = G.save.capacity('off:' + H.id).total, usedNew = d.garage.filter((r) => r.loc === 'off:' + H.id).length;
      const mainFree = G.save.capacity(null).total - d.garage.filter((r) => !r.loc).length;
      if (cars.length > capNew - usedNew + mainFree) { G.ui.toast(`Your ${cars.length} office cars won't fit anywhere: make room first`); return false; }
      moves = cars;
    }
    if (!G.save.spend(cost)) { G.ui.toast(`You need ${fmtMoney(cost)}`); return false; }
    for (const r of moves) {
      const s = G.save.freeSpot('off:' + H.id) ? 'off:' + H.id : null, spot = G.save.freeSpot(s);
      r.floor = spot.floor; r.spot = spot.spot; if (s) r.loc = s; else delete r.loc;
    }
    const prev = d.office;
    d.office = { id: H.id, since: Date.now(), island: prev ? prev.island || 0 : 0, van: prev ? prev.van || 0 : 0 };
    G.phone.know('marisol'); // your new receptionist
    G.save.dirty(); bus.emit('garageChanged');
    if (G.qb) G.qb.log(cost, 'Zamazama Estates', `Office · ${H.name}`, 'out');
    G.ui.bigText('NEW OFFICE', '#ffd27a', H.name);
    bus.emit('sound', 'cash');
    setTimeout(() => G.phone.message('marisol', cur
      ? `We moved! ${H.name}, top floor. The plants made it, the fish made it. See you upstairs.`
      : `Welcome to ${this.company()}! I'm Marisol, I run the front desk. Your office is the top floor of ${H.name}. Need a helicopter or a car? Text me, call me, or come say hi.`, { x: H.doorX, z: H.doorZ, label: H.name }), 1500);
    return true;
  }

  // ------------------------------------------------------------ the elevator ride (a little scene)
  // up: lobby → office. You walk to the call button, press it, the doors open, you step in, turn, press again, the doors
  // close, black, and you walk out upstairs. Works on every quality setting (it only moves the camera and you).
  rideUp(H) {
    const P = G.player, pc = P.char, CS = G.cutscene, self = this;
    if (CS.active) return;
    const D = this.lobbyDoors[H.id], fr = frameOf(H), lz0 = H.lobby.lz0, y0 = 0.15;
    const at = (lx, lz) => poiToWorld(fr, lx, lz);
    const back = H.yaw + Math.PI;
    CS.play('elevatorUp', function* () {
      const [bx, bz] = at(1.51, lz0 + 0.62), [cx, cz] = at(-3.4, lz0 + 6.8), [lx, lz] = at(0.6, lz0 + 0.2);
      CS.cut(cx, 2.3, cz, lx, 1.4, lz);
      yield CS.walkTo(pc, bx, bz, 1.4);
      yield self.turn(pc, back);
      yield self.press(pc);
      bus.emit('sound', 'ui');
      yield 0.8;
      bus.emit('sound', 'elevator');
      CS.tasks.push(self.doorTask(D, 1, 1.0));
      yield 0.6;
      const [ix, iz] = at(0, lz0 + 0.5), [kx, kz] = at(0, lz0 - 1.5);
      yield self.slide(pc, ix, iz, 1.4);
      yield self.slide(pc, kx, kz, 1.2);
      yield self.turn(pc, H.yaw);
      const [sx, sz] = at(0.35, lz0 + 4.6), [tx, tz] = at(0, lz0 - 1.2);
      CS.cut(sx, 1.75, sz, tx, 1.35, tz);
      yield 0.15;
      yield self.press(pc);
      CS.tasks.push(self.doorTask(D, 0, 1.1));
      yield 1.0;
      G.ui.black(true);
      bus.emit('sound', 'elevator');
      yield 0.8;
      self.arrive(H);
      yield* self.walkOut(H);
    }, () => { G.ui.black(false); this.setDoors(D, 0); if (!this.inOffice()) this.arrive(H, true); this.shutAll(); });
  }
  // down from the office: into the cab, the doors shut, black, then wherever you picked
  rideDown(H, dest) {
    const P = G.player, pc = P.char, CS = G.cutscene, self = this;
    if (CS.active) return;
    const U = this.upDoors[H.id], fr = frameOf(H), Fz = H.D / 2 - 0.65, zc = -Fz + 3.0, Y = G.homes.at.fl.y;
    const at = (lx, lz) => poiToWorld(fr, lx, lz);
    let done = false;
    const go = () => {
      if (done) return; done = true;
      this.showUp(null);
      if (dest === 'lobby') {
        const LD = this.lobbyDoors[H.id];
        G.homes.travel(H, { k: 'lobby' });
        const [kx, kz] = poiToWorld(frameOf(H), 0, H.lobby.lz0 - 1.5);
        P.spawnAt(kx, kz, H.yaw); this.setDoors(LD, 0);
        return 'lobby';
      }
      G.homes.travel(H, { k: dest });
      return dest;
    };
    CS.play('elevatorDown', function* () {
      const [px, pz] = at(-3.4, zc + 4.0), [lx, lz] = at(0, zc - 1);
      CS.cut(px, Y + 1.9, pz, lx, Y + 1.3, lz);
      const [fx, fz] = at(0, zc + 1.0);
      yield CS.walkTo(pc, fx, fz, 1.4);
      CS.tasks.push(self.doorTask(U, 1, 1.0));
      yield 0.8;
      const [kx, kz] = at(0, -Fz + 1.5);
      yield self.slide(pc, kx, kz, 1.3);
      yield self.turn(pc, H.yaw);
      yield self.press(pc);
      CS.tasks.push(self.doorTask(U, 0, 1.1));
      yield 1.2;
      G.ui.black(true); bus.emit('sound', 'elevator');
      yield 0.9;
      const where = go();
      if (where === 'lobby') {
        const LD = self.lobbyDoors[H.id], [cx, cz] = poiToWorld(frameOf(H), 2.8, H.lobby.lz0 + 6.5), [tx, tz] = poiToWorld(frameOf(H), 0, H.lobby.lz0 - 0.5);
        CS.cut(cx, 1.9, cz, tx, 1.3, tz);
        G.ui.black(false);
        yield 0.4;
        CS.tasks.push(self.doorTask(LD, 1, 1.0));
        yield 0.9;
        const [ox, oz] = poiToWorld(frameOf(H), 0, H.lobby.lz0 + 2.2);
        yield self.slide(pc, ox, oz, 1.4);
        yield self.doorsTo(LD, 0, 1.1);
      } else { G.ui.black(false); yield 0.2; }
    }, () => { G.ui.black(false); go(); this.shutAll(); });
  }
  // the office floor comes up behind the black: you're in the cab, the doors open, you walk out
  arrive(H, instant) {
    const P = G.player, pc = P.char;
    if (!this.inOffice() || G.homes.at.H !== H) G.homes.travel(H, { k: 'office' });
    const fl = G.homes.at.fl, fr = frameOf(H), Fz = H.D / 2 - 0.65, U = this.showUp(H);
    const [kx, kz] = poiToWorld(fr, instant ? 1.3 : 0, instant ? -Fz + 5.3 : -Fz + 1.5);
    P.spawnAt(kx, kz, H.yaw); pc.y = fl.y; pc.floorRef = fl.floorRef;
    this.setDoors(U, instant ? 0 : 0);
  }
  *walkOut(H) {
    const CS = G.cutscene, pc = G.player.char, fr = frameOf(H), Fz = H.D / 2 - 0.65, Y = G.homes.at.fl.y, U = this.upDoors[H.id];
    const [cx, cz] = poiToWorld(fr, 2.6, -Fz + 7.0), [tx, tz] = poiToWorld(fr, 0, -Fz + 2);
    CS.cut(cx, Y + 1.75, cz, tx, Y + 1.25, tz);
    G.ui.black(false);
    yield 0.5;
    bus.emit('sound', 'elevator');
    CS.tasks.push(this.doorTask(U, 1, 1.1));
    yield 0.9;
    const [ox, oz] = poiToWorld(fr, 1.3, -Fz + 5.3); // between the elevator and the desk: no prompt in your face
    CS.glide(cx - 0.6, Y + 1.8, cz + 0.4, ox, Y + 1.3, oz, 0.8);
    yield this.slide(pc, ox, oz, 1.4);
    G.ui.toast(`🏢 ${this.company()} · ${H.name}`);
    yield this.doorsTo(U, 0, 1.1);
  }
  // scripted moves (no physics: you walk through the elevator's doorway, which is a wall to everyone else)
  slide(c, x, z, speed) {
    const CS = G.cutscene;
    let done = false;
    CS.tasks.push((dt) => {
      const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz);
      if (d < 0.05 || dt > 50) { c.x = x; c.z = z; c.vx = c.vz = 0; done = true; return true; }
      const st = Math.min(d, speed * dt);
      c.x += dx / d * st; c.z += dz / d * st; c.vx = dx / d * speed; c.vz = dz / d * speed;
      c.yaw += angDiff(Math.atan2(dx, dz), c.yaw) * Math.min(1, dt * 10);
      return false;
    });
    return () => done;
  }
  turn(c, yaw) {
    let done = false;
    G.cutscene.tasks.push((dt) => {
      c.vx = c.vz = 0;
      const e = angDiff(yaw, c.yaw);
      if (Math.abs(e) < 0.03 || dt > 50) { c.yaw = yaw; done = true; return true; }
      c.yaw += e * Math.min(1, dt * 7);
      return false;
    });
    return () => done;
  }
  press(c) { // reach out, tap, back
    let t = 0, done = false;
    G.cutscene.tasks.push((dt) => {
      t = dt > 50 ? 1 : t + dt;
      c.vx = c.vz = 0;
      c.pose.reach = clamp(t / 0.85, 0, 1); // the arm goes out and back (sin of reach)
      if (t >= 0.85) { c.pose.reach = 0; done = true; return true; }
      return false;
    });
    return () => done;
  }

  // ------------------------------------------------------------ the office floor (built once per tower, on demand)
  buildFloor(H, Y) {
    const fr = frameOf(H), b = K.begin(new GeoBuilder()), g = new GeoBuilder(), cols = [], spots = [];
    const R = H.W / 2 - 0.65, Fz = H.D / 2 - 0.65, x0 = -R, x1 = R, z0 = -Fz, z1 = Fz, CH = 3.4;
    const WOOD = 0x2e211a, WALNUT = 0x4a3326, GOLD = 0xc9a75a, LEATHER = 0x15161a, STONE = 0xe9e4da;
    // floor: dark walnut with a marble walkway from the elevator, the ceiling with light panels
    wtop(b, fr, x0, z0, x1, z1, Y + 0.01, WOOD);
    wtop(b, fr, -2.2, z0 + 3, 2.2, z0 + 7.3, Y + 0.02, STONE);
    wbox(b, fr, x0, z0, x1, z1, Y + CH, Y + CH + 0.15, 0xf4f1ea, 255, { bottom: true, top: false });
    const lights = [];
    for (let lx = x0 + 3.5; lx < x1 - 1; lx += 6) for (let lz = z0 + 4; lz < z1 - 1; lz += 6) { wbox(b, fr, lx - 1.2, lz - 0.25, lx + 1.2, lz + 0.25, Y + CH - 0.04, Y + CH, 0xfff6e0, F.EMIT, { bottom: true }); const p = xz(fr, lx, lz); lights.push(p.x, Y + CH - 0.4, p.z); }
    walls(b, g, fr, cols, x0, z0, x1, z1, Y, CH, { front: 'window', back: 'window', left: 'window', right: 'window' }, 0x2b2f36);
    // the elevator core at the back: a cab behind steel doors (offices.js slides them), gold frame
    const zc = z0 + 3.0;
    wbox(b, fr, -2.4, z0, -1.05, zc, Y, Y + CH, 0x23262c); wbox(b, fr, 1.05, z0, 2.4, zc, Y, Y + CH, 0x23262c); wbox(b, fr, -1.05, z0, 1.05, zc, Y + 2.95, Y + CH, 0x23262c);
    wbox(b, fr, -1.25, zc, 1.25, zc + 0.06, Y + 2.95, Y + 3.15, GOLD, F.METAL);
    for (const s of [-1, 1]) wbox(b, fr, s * 1.05 - 0.1, zc, s * 1.05 + 0.1, zc + 0.06, Y, Y + 3.15, GOLD, F.METAL);
    wbox(b, fr, -1.15, z0 + 0.2, 1.15, zc, Y - 0.04, Y + 0.02, 0x3a2a22);
    wbox(b, fr, -1.15, z0 + 0.2, 1.15, zc, Y + 2.92, Y + 2.95, 0xfff6e0, F.EMIT, { bottom: true });
    wbox(b, fr, -0.9, z0 + 0.2, 0.9, z0 + 0.24, Y + 0.9, Y + 2.4, 0xd8dde3, F.METAL);
    wbox(b, fr, 1.45, zc, 1.65, zc + 0.07, Y + 1.15, Y + 1.6, 0x1c1c22); wbox(b, fr, 1.5, zc + 0.07, 1.6, zc + 0.09, Y + 1.3, Y + 1.42, 0xffd23f, F.EMIT);
    cols.push(box2(fr, -2.4, z0, 2.4, zc + 0.1, Y - 0.6, Y + CH));
    spots.push({ k: 'oelev', ...xz(fr, 0, zc + 0.9), r: 1.1 });
    // reception: a long desk, Marisol behind it, the company wall behind her
    const rz = z0 + 7.4;
    wbox(b, fr, -2.6, rz, 2.6, rz + 0.8, Y, Y + 1.05, LEATHER); wbox(b, fr, -2.7, rz - 0.06, 2.7, rz + 0.86, Y + 1.05, Y + 1.12, GOLD, F.METAL);
    wbox(b, fr, -2.6, rz - 0.02, 2.6, rz, Y + 0.25, Y + 0.32, 0xfff2cc, F.EMIT);
    wbox(b, fr, 0.9, rz + 0.3, 1.5, rz + 0.65, Y + 1.12, Y + 1.5, 0x111111); wbox(b, fr, 0.95, rz + 0.29, 1.45, rz + 0.3, Y + 1.16, Y + 1.46, 0x3aa0ff, F.EMIT);
    wbox(b, fr, -1.8, rz + 0.3, -1.4, rz + 0.6, Y + 1.12, Y + 1.5, 0x2f7d36);
    cols.push(box2(fr, -2.7, rz - 0.06, 2.7, rz + 0.86, Y - 0.6, Y + 1.12));
    spots.push({ k: 'reception', ...xz(fr, 0, rz - 1.0), r: 1.2 });
    const wz = z0 + 11.0;
    wbox(b, fr, -3.2, wz, 3.2, wz + 0.35, Y, Y + 3.1, WALNUT); wbox(b, fr, -3.3, wz - 0.04, 3.3, wz, Y + 3.0, Y + 3.1, GOLD, F.METAL);
    wbox(b, fr, -3.0, wz - 0.03, 3.0, wz, Y + 0.12, Y + 0.18, 0xfff2cc, F.EMIT);
    cols.push(box2(fr, -3.2, wz, 3.2, wz + 0.35, Y - 0.6, Y + 3.1));
    // left wing: the planning screen on a partition, the boss desk, a safe, a sculpture
    const px = x0 + 0.8;
    wbox(b, fr, px, -6.5, px + 0.35, 2.5, Y, Y + 3.0, 0x1c1d22);
    wbox(b, fr, px + 0.35, -5.6, px + 0.4, 1.6, Y + 0.6, Y + 2.8, 0x050608);
    wbox(b, fr, px + 0.35, -6.5, px + 0.42, 2.5, Y + 0.05, Y + 0.12, 0x29f0ff, F.EMIT);
    cols.push(box2(fr, px, -6.5, px + 0.4, 2.5, Y - 0.6, Y + 3));
    spots.push({ k: 'screen', ...xz(fr, px + 3.2, -2), r: 2.4 });
    const bdx = x0 + 6, bdz = 7.5;
    wbox(b, fr, bdx - 1.6, bdz - 0.6, bdx + 1.6, bdz + 0.6, Y + 0.72, Y + 0.8, 0x0c0c0e); // glass-black desk top
    for (const s of [-1, 1]) wbox(b, fr, bdx + s * 1.45 - 0.08, bdz - 0.55, bdx + s * 1.45 + 0.08, bdz + 0.55, Y, Y + 0.72, GOLD, F.METAL);
    wbox(b, fr, bdx - 0.5, bdz - 0.2, bdx + 0.5, bdz + 0.1, Y + 0.8, Y + 1.35, 0x111111); wbox(b, fr, bdx - 0.45, bdz - 0.21, bdx + 0.45, bdz - 0.2, Y + 0.85, Y + 1.3, 0x7cff6b, F.EMIT);
    wbox(b, fr, bdx - 0.4, bdz + 0.9, bdx + 0.4, bdz + 1.5, Y, Y + 0.5, LEATHER); wbox(b, fr, bdx - 0.4, bdz + 1.4, bdx + 0.4, bdz + 1.6, Y + 0.5, Y + 1.4, LEATHER);
    cols.push(box2(fr, bdx - 1.6, bdz - 0.6, bdx + 1.6, bdz + 0.6, Y - 0.6, Y + 0.8));
    spots.push({ k: 'desk', ...xz(fr, bdx, bdz - 1.4), r: 1.8 });
    wbox(b, fr, x0 + 0.5, 11, x0 + 1.5, 12, Y, Y + 1.2, 0x3a3f46, F.METAL); wbox(b, fr, x0 + 1.49, 11.2, x0 + 1.52, 11.8, Y + 0.4, Y + 0.9, GOLD, F.METAL);
    cols.push(box2(fr, x0 + 0.5, 11, x0 + 1.5, 12, Y - 0.6, Y + 1.2));
    spots.push({ k: 'safe', ...xz(fr, x0 + 2.4, 11.5), r: 1.6 });
    wbox(b, fr, -7.5, -9, -6.9, -8.4, Y, Y + 0.9, STONE); b.cyl(...(() => { const p = xz(fr, -7.2, -8.7); return [p.x, Y + 0.9, p.z]; })(), 0.32, 1.1, 10, GOLD, F.METAL, 'y', 0.05);
    // right wing: a lounge (L sofa, coffee table, a big TV), the bar along the front, a wardrobe
    const lx = x1 - 6, lz = 0;
    wtop(b, fr, lx - 3.2, lz - 3, lx + 3.4, lz + 3, Y + 0.03, 0x8a2b3a);
    wbox(b, fr, lx - 2.6, lz - 2.4, lx - 1.7, lz + 2.4, Y, Y + 0.45, LEATHER); wbox(b, fr, lx - 2.6, lz - 2.4, lx - 2.3, lz + 2.4, Y + 0.45, Y + 0.95, LEATHER);
    wbox(b, fr, lx - 2.6, lz + 2.4, lx + 1.4, lz + 3.2, Y, Y + 0.45, LEATHER); wbox(b, fr, lx - 2.6, lz + 2.9, lx + 1.4, lz + 3.2, Y + 0.45, Y + 0.95, LEATHER);
    wbox(b, fr, lx - 0.9, lz - 0.8, lx + 0.7, lz + 0.8, Y, Y + 0.4, GOLD, F.METAL); wbox(b, fr, lx - 0.95, lz - 0.85, lx + 0.75, lz + 0.85, Y + 0.4, Y + 0.44, 0x0c0c0e);
    cols.push(box2(fr, lx - 2.6, lz - 2.4, lx - 1.7, lz + 3.2, Y - 0.6, Y + 0.95)); cols.push(box2(fr, lx - 2.6, lz + 2.4, lx + 1.4, lz + 3.2, Y - 0.6, Y + 0.95));
    wbox(b, fr, x1 - 0.7, lz - 2.2, x1 - 0.35, lz + 2.2, Y + 0.6, Y + 0.75, 0x111111);
    wbox(b, fr, x1 - 0.6, lz - 2.0, x1 - 0.5, lz + 2.0, Y + 1.0, Y + 2.4, 0x101418); wbox(b, fr, x1 - 0.62, lz - 1.95, x1 - 0.61, lz + 1.95, Y + 1.05, Y + 2.35, 0x2a5aa0, F.EMIT);
    spots.push({ k: 'tv', ...xz(fr, lx - 1, lz), r: 2 });
    const bz = z1 - 3.4;
    wbox(b, fr, x1 - 9, bz, x1 - 2, bz + 0.9, Y, Y + 1.1, 0x0c0c0e); wbox(b, fr, x1 - 9.05, bz - 0.05, x1 - 1.95, bz + 0.95, Y + 1.1, Y + 1.18, GOLD, F.METAL);
    wbox(b, fr, x1 - 9, bz - 0.02, x1 - 2, bz, Y + 0.15, Y + 0.22, 0xff2fa0, F.EMIT);
    for (let i = 0; i < 4; i++) wbox(b, fr, x1 - 8.2 + i * 1.7, bz - 1.0, x1 - 7.8 + i * 1.7, bz - 0.6, Y, Y + 0.8, GOLD, F.METAL);
    cols.push(box2(fr, x1 - 9.05, bz - 0.05, x1 - 1.95, bz + 0.95, Y - 0.6, Y + 1.18));
    spots.push({ k: 'bar', ...xz(fr, x1 - 5.5, bz - 1.4), r: 2.2 });
    wbox(b, fr, x1 - 0.9, z0 + 4, x1 - 0.35, z0 + 7, Y, Y + 2.4, 0x1c1c22); wbox(b, fr, x1 - 0.92, z0 + 5.45, x1 - 0.9, z0 + 5.55, Y + 0.5, Y + 2.1, GOLD, F.METAL);
    cols.push(box2(fr, x1 - 0.9, z0 + 4, x1 - 0.35, z0 + 7, Y - 0.6, Y + 2.4));
    spots.push({ k: 'wardrobe', ...xz(fr, x1 - 1.9, z0 + 5.5) });
    // the front: a long meeting table with chairs, looking out over the city
    const mz = z1 - 4.2;
    wbox(b, fr, -3, mz - 0.8, 3, mz + 0.8, Y + 0.74, Y + 0.8, WALNUT); wbox(b, fr, -0.2, mz - 0.5, 0.2, mz + 0.5, Y, Y + 0.74, GOLD, F.METAL);
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) wbox(b, fr, -2.3 + i * 1.5 - 0.25, mz + s * 1.25 - 0.25, -2.3 + i * 1.5 + 0.25, mz + s * 1.25 + 0.25, Y, Y + 0.5, LEATHER);
    cols.push(box2(fr, -3, mz - 0.8, 3, mz + 0.8, Y - 0.6, Y + 0.8));
    // plants in the corners
    for (const [ax, az] of [[x0 + 1, z1 - 1], [x1 - 1, z1 - 1], [x0 + 1, z0 + 1], [x1 - 1, z0 + 1]]) { wbox(b, fr, ax - 0.35, az - 0.35, ax + 0.35, az + 0.35, Y, Y + 0.55, 0x1c1c22); wbox(b, fr, ax - 0.5, az - 0.5, ax + 0.5, az + 0.5, Y + 0.55, Y + 1.9, 0x2f7d36); }
    const [cx0, cz0] = poiToWorld(fr, x0, z0), [cx1, cz1] = poiToWorld(fr, x1, z1);
    const spawn = poiToWorld(fr, 0, z0 + 5);
    return { b, glassGeo: g.build(), cols, spots, lights, y: Y, spawn, spawnYaw: H.yaw, floorRef: { y: Y, x0: Math.min(cx0, cx1), x1: Math.max(cx0, cx1), z0: Math.min(cz0, cz1), z1: Math.max(cz0, cz1) } };
  }
  // the office's moving bits (elevator doors, the company wall, the planning screen): made once, shown with the floor
  showUp(H) {
    if (this.upDoors.cur && this.upDoors.cur !== H) { const o = this.upDoors[this.upDoors.cur.id]; for (const m of o.meshes) m.visible = false; this.upDoors.cur = null; }
    if (!H) return null;
    let U = this.upDoors[H.id];
    if (!U) {
      const fr = frameOf(H), Fz = H.D / 2 - 0.65, R = H.W / 2 - 0.65, Y = G.homes.at ? G.homes.at.fl.y : H.h - 3.6, dg = doorGeo();
      const L = new THREE.Mesh(dg, MAT.lite), Rr = new THREE.Mesh(dg, MAT.lite);
      for (const m of [L, Rr]) m.rotation.y = H.yaw;
      U = { L, R: Rr, open: 0, fr, z: -Fz + 3.04, y: Y };
      // the company wall behind Marisol
      const logo = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 1.3), new THREE.MeshBasicMaterial({ map: canvasTex(1024, 240, (x) => {
        x.fillStyle = '#4a3326'; x.fillRect(0, 0, 1024, 240);
        x.fillStyle = '#e8c76a'; x.font = 'bold 92px Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
        const n = this.company(); x.font = `bold ${n.length > 18 ? 64 : 92}px Georgia, serif`; x.fillText(n, 512, 100);
        x.fillStyle = '#c9b48a'; x.font = '30px Georgia, serif'; x.fillText(`${H.name.toUpperCase()}  ·  MIAMI`, 512, 190);
      }) }));
      const [gx, gz] = poiToWorld(fr, 0, -Fz + 11.0 - 0.02);
      logo.position.set(gx, Y + 1.95, gz); logo.rotation.y = H.yaw + Math.PI;
      // the planning screen on the left partition
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(7.0, 2.1), new THREE.MeshBasicMaterial({ map: canvasTex(1024, 308, (x) => this.drawScreen(x)) }));
      const [sx, sz] = poiToWorld(fr, -R + 0.8 + 0.43, -2);
      scr.position.set(sx, Y + 1.7, sz); scr.rotation.y = H.yaw + Math.PI / 2;
      U.screen = scr;
      U.meshes = [L, Rr, logo, scr];
      for (const m of U.meshes) this.scene.add(m);
      this.upDoors[H.id] = U;
    }
    for (const m of U.meshes) m.visible = true;
    this.setDoors(U, U.open || 0);
    this.upDoors.cur = H;
    return U;
  }
  drawScreen(x) {
    const o = G.save.data.office || {};
    x.fillStyle = '#050608'; x.fillRect(0, 0, 1024, 308);
    x.strokeStyle = '#29f0ff'; x.lineWidth = 3; x.strokeRect(10, 10, 1004, 288);
    x.fillStyle = '#29f0ff'; x.font = 'bold 34px Arial'; x.textAlign = 'left'; x.fillText('OPERATIONS', 34, 56);
    x.fillStyle = '#ffffff'; x.font = 'bold 40px Arial';
    x.fillText('🏝  ISLAND RAID', 34, 128); x.fillText('🚚  SECURITY VAN TAKEDOWN', 34, 228);
    const d = G.save.data, ir = d.islandRaids || 0, vj = d.vanJobs || 0;
    x.fillStyle = '#ffd27a'; x.font = '26px Arial';
    x.fillText(`Andresk's island · up to 4 crew · ${ir ? `done ${ir}× · next $600k – $1.5M` : 'first take $2,000,000'}`, 34, 166);
    x.fillText(`Sentinel armored trucks · $300k – $600k · ${vj ? `done ${vj}×` : 'ready'}`, 34, 266);
    x.fillStyle = '#3dff8b'; x.font = 'bold 24px Arial'; x.textAlign = 'right';
    x.fillText('LIVE', 990, 56);
    if (o.earned) { x.fillStyle = '#ffffff'; x.font = '22px Arial'; x.fillText(`Made here: $${Math.round(o.earned).toLocaleString('en-US')}`, 990, 92); }
    x.textAlign = 'left';
  }
  refreshScreen() { const U = this.upDoors.cur && this.upDoors[this.upDoors.cur.id]; if (U && U.screen) redrawTex(U.screen.material.map, (x) => this.drawScreen(x)); }

  // ------------------------------------------------------------ the office's spots (buildings.js hands us the unknown ones)
  spot(H, s) {
    switch (s.k) {
      case 'oelev': G.places.setPrompt('🛗 Elevator', () => this.openElevator(H, 'office')); break;
      case 'reception': G.places.setPrompt('🛎️ Talk to Marisol', () => this.talk()); break;
      case 'screen': G.places.setPrompt('🗂️ Planning screen: Island Raid · Security Van', () => this.openPlanning(H)); break;
      case 'desk': G.places.setPrompt('💼 Your desk', () => this.openDesk(H)); break;
      case 'safe': G.places.setPrompt('🔒 The office safe', () => { const o = G.save.data.office || {}; G.ui.toast(`🔒 ${fmtMoney(o.earned || 0)} made from this office's jobs so far`); }); break;
      case 'pad': if (G.homes.at && G.homes.at.dest.k === 'roof') G.places.setPrompt('🚁 Call Marisol: a helicopter to this pad', () => this.requestHeli()); break;
    }
  }
  openElevator(H, from) {
    const mine = this.mine() === H, it = G.garage.interior;
    const opts = [];
    if (from !== 'office' && mine) opts.push({ k: 'office', label: `🏢 ${this.company()}`, sub: 'top floor' });
    if (from !== 'lobby') opts.push({ k: 'lobby', label: '🛎️ Lobby' });
    if (mine && from === 'garage' && it && it.floors > 1) for (let f = 0; f < it.floors; f++) if (f !== it.floor) opts.push({ k: 'level', f, label: `🅿️ Garage level ${f + 1}` });
    if (mine && from !== 'garage') opts.push({ k: 'garage', label: '🅿️ Garage', sub: this.tier(H).garage });
    if (from !== 'roof') opts.push({ k: 'roof', label: '🚁 Roof · helipad' });
    for (const o of opts) o.down = o.k === 'lobby' || o.k === 'garage' || (o.k === 'level' && it && o.f < it.floor);
    // the in-world cabin (elevator.js): pick on the panel, ride, step out
    G.elevator.open({ title: H.name, opts, onPick: (o) => {
        if (o.k === 'level') { G.ui.fade(); bus.emit('sound', 'elevator'); G.garage.loadFloor(o.f); G.ui.toast(`🅿️ Level ${o.f + 1}`); return; }
        if (from === 'office' && o.k !== 'office') { this.rideDown(H, o.k); return; }
        if (o.k === 'office') {
          if (from === 'lobby') { this.rideUp(H); return; }
          this.rideFrom(H, from);
          return;
        }
        G.homes.travel(H, { k: o.k });
    } });
  }
  // up to the office from the garage or the roof: black, then out of the elevator upstairs
  rideFrom(H) {
    const CS = G.cutscene, self = this;
    if (CS.active) return;
    G.ui.black(true); bus.emit('sound', 'elevator');
    CS.play('elevatorIn', function* () { yield 0.8; if (G.garage.interior) G.garage.close(); self.arrive(H); yield* self.walkOut(H); }, () => { G.ui.black(false); if (!this.inOffice()) this.arrive(H, true); this.shutAll(); });
  }

  openDesk(H) {
    const o = G.save.data.office || {}, T = this.tier(H);
    G.ui.dialog(`<h2>💼 ${escapeHtml(this.company())}</h2><p class="muted">${escapeHtml(H.name)} · ${escapeHtml(G.map.districtAt(H.cx, H.cz))} · ${T.stars}</p>
      <div class="dealer"><div class="vcard"><div class="vhead"><b>The books</b></div><div class="stats">🏝 Island Raids: ${G.save.data.islandRaids || 0}<br>🚚 Security Van Takedowns: ${G.save.data.vanJobs || 0}<br>Made from office jobs: ${fmtMoney(o.earned || 0)}</div></div>
      <div class="vcard"><div class="vhead"><b>Perks</b></div><div class="stats">🅿️ ${escapeHtml(T.garage)}<br>🚁 Helicopter Dropoff + 🚘 Car Service from Marisol (Messages, FaceTime, or in person)<br>🗂️ The planning screen: Island Raid + Security Van Takedown<br>⚓ Cutler Point Port: ${G.save.data.port ? 'yours (the Moray)' : 'not yet (Estates → Offices)'}</div></div></div>
      <div class="row"><button class="primary" data-move>Move offices…</button><button data-close>Close</button></div>`, (root) => {
      root.querySelector('[data-move]').addEventListener('click', () => this.openLeasing(H));
    });
  }
  openPlanning(H) {
    const kinds = [G.islandRaid && 'island', G.secVan && 'van'].filter(Boolean);
    if (!kinds.length) {
      G.ui.dialog(`<h2>🗂️ Operations</h2><div class="dealer"><div class="vcard"><div class="vhead"><b>🏝 Island Raid</b><span class="etier">Coming soon</span></div><div class="stats">Andresk's private island. Up to 4 crew, stealth or loud, more than one way in and out.</div></div>
        <div class="vcard"><div class="vhead"><b>🚚 Security Van Takedown</b><span class="etier">Coming soon</span></div><div class="stats">Follow an armored truck through Miami and take it down.</div></div></div>
        <div class="row"><button data-close>Close</button></div>`);
      return;
    }
    G.heists.openBoard(this.hq(H), kinds);
  }
  // what the heist board + the office jobs get as their "HQ" (and the lobby, by id)
  hqById(id) { const H = this.list.find((x) => x.id === id); return H ? this.hq(H) : null; }
  hq(H) {
    const fr = frameOf(H), fx = Math.sin(H.yaw), fz = Math.cos(H.yaw);
    return { id: H.id, name: H.name, office: true, H, yaw: H.yaw, vanSpot: [H.doorX + fx * 6, H.doorZ + fz * 6], walkDoor: [H.doorX, H.doorZ], door: poiToWorld(fr, 0, H.D / 2 + 1) };
  }

  // ------------------------------------------------------------ Marisol: in person, Messages, FaceTime
  ensureRecept(H) {
    if (this.recept && this.recept.H === H && !this.recept.c.removed) return;
    if (this.recept) this.dropRecept();
    const fr = frameOf(H), Fz = H.D / 2 - 0.65, Y = G.homes.at.fl.y;
    const [x, z] = poiToWorld(fr, 0, -Fz + 8.8);
    const c = new Character('cit02', x, z, H.yaw + Math.PI);
    Object.assign(c, { keep: true, noCash: true, invulnerable: true, friendly: true, paint: [0.95, 0.95, 0.95], paint2: [0.12, 0.12, 0.14] });
    c.y = Y; c.floorRef = G.homes.at.fl.floorRef;
    const home = H.yaw + Math.PI;
    c.brain = { update: (dt) => {
      c.vx = c.vz = 0; c.x = x; c.z = z; c.y = Y;
      const pc = G.player.char, near = dist(pc.x, pc.z, x, z) < 7;
      c.yaw += angDiff(near ? Math.atan2(pc.x - x, pc.z - z) : home, c.yaw) * Math.min(1, dt * 3);
      c.pose.activity = this.waveT > 0 ? 'wave' : null;
      if (this.waveT > 0) this.waveT -= dt;
    } };
    G.npc.add(c);
    this.recept = { H, c };
    this.waveT = 2.5;
  }
  dropRecept() { if (this.recept) { G.npc.remove(this.recept.c); this.recept = null; } }

  options() {
    return [
      { id: 'heli', label: '🚁 Helicopter Dropoff', text: 'Can you send me a helicopter?' },
      { id: 'car', label: '🚘 Car Service', text: 'Send a car for me, please.' },
      { id: 'board', label: '🗂️ What\'s on the board?', text: 'Anything on the board?' },
      { id: 'chat', label: '💬 How\'s business?', text: 'How\'s business?' },
    ];
  }
  // what she says + does for each option (shared by the three ways to reach her)
  answer(id) {
    const o = G.save.data.office || {};
    switch (id) {
      case 'heli': return this.requestHeli(true);
      case 'car': return this.requestCar(true);
      case 'board': {
        void o;
        const d = G.save.data, first = !(d.islandRaids > 0);
        return [`Two jobs on the screen. Andresk's vault on Cayo Negro: ${first ? 'two million the first time' : 'somewhere between six hundred thousand and a million and a half, he restocks'}. Up to four of you, quiet or loud.`,
          d.port ? 'The Moray is fuelled at Cutler Point, if you want the quiet way in.' : 'If you buy Cutler Point Port, there\'s a submarine that comes with it. Best way onto that island.',
          'And Sentinel armored trucks, three to six hundred thousand a run. Shoot the driver, run it off the road, or a rocket. Your call.'];
      }
      default: return pick(SMALLTALK);
    }
  }
  talk() { // in person: the same menu, her answer as a toast + speech bubble
    const ops = this.options();
    G.ui.dialog(`<h2>🛎️ Marisol</h2><p class="muted">"Good to see you, boss. What do you need?"</p><div class="floors">${ops.map((o, i) => `<button class="floor" data-i="${i}">${o.label}</button>`).join('')}</div>`, (root) => {
      root.querySelectorAll('[data-i]').forEach((b) => b.addEventListener('click', () => {
        G.ui.closeDialog();
        const lines = this.answer(ops[+b.dataset.i].id) || [];
        if (this.recept && G.ui.speech) G.ui.speech(this.recept.c, lines[0]);
        G.ui.toast(`🛎️ ${lines.join(' ')}`, 5200);
        this.waveT = 1.2;
      }));
    });
  }
  // Messages: quick replies under her thread
  replies() {
    if (!this.mine()) return '<div class="qreplies"><small>Marisol works for office owners. Lease an office first (Estates app).</small></div>';
    return `<div class="qreplies"><small>Text Marisol</small>${this.options().map((o) => `<button class="qr" data-a="offq" data-v="${o.id}">${escapeHtml(o.label)}</button>`).join('')}</div>`;
  }
  reply(id) {
    const o = this.options().find((x) => x.id === id);
    if (!o || !this.mine()) return;
    G.phone.message('marisol', o.text, null, 'me');
    setTimeout(() => { const lines = this.answer(id) || []; if (lines.length) G.phone.message('marisol', lines.join(' '), this.lastLink || null); this.lastLink = null; }, 1100);
  }
  // FaceTime: she picks up, then you choose
  facetime() {
    if (!this.mine()) { G.phone.message('marisol', 'Sorry, this line is for our tenants. You can lease an office on the Estates app!', null); return; }
    const ops = this.options();
    const choices = () => ops.map((o) => ({ label: o.label, fn: () => ({ lines: this.answer(o.id) || ['On it.'], choices: o.id === 'chat' || o.id === 'board' ? choices() : null }) }));
    G.facetime.call('marisol', [`${G.save.data.name || 'Your'} Holdings, Marisol speaking. Oh, hi boss!`, 'What can I do for you?'], null, choices());
  }

  // ------------------------------------------------------------ Helicopter Dropoff
  // it flies in from out of town, comes straight down on a clear spot near you (your roof pad if you're up there),
  // the pilot jumps out and runs, and it's yours. Friends can hop in the back.
  requestHeli(lines, force, opts = {}) {
    const say = (t) => (lines ? [t] : (G.ui.toast('🛎️ ' + t, 4200), null));
    if (!this.mine() && !force) return say('Lease an office first and I\'ll keep a helicopter on call for you.');
    if (this.dropCd > 0 && !opts.moray && !opts.rec && !opts.free) return say(`The pilot's still on his way back. Give him ${Math.ceil(this.dropCd)} seconds.`);
    if (this.drop && this.drop.v && !this.drop.v.removed && (this.drop.v.auto || this.drop.v.autoPlan)) return say('It\'s already on its way. Look up!');
    const spot = opts.spot || this.landingSpot();
    if (!spot) return say(G.homes.at || G.player.interior ? 'Head outside, or up to the roof, and I\'ll send it.' : 'I can\'t land anything there. Find a bit of open ground, or the roof of the office.');
    // tidy away the last one if nobody's in it (a passenger ride that was waiting goes too)
    if (this.drop && this.drop.v && !this.drop.v.removed && (!this.drop.v.driver || this.drop.stay && this.drop.v.driver === this.drop.pilot)) G.vehicles.remove(this.drop.v);
    if (this.drop && this.drop.pilot && !this.drop.pilot.removed) G.npc.remove(this.drop.pilot);
    if (G.skyride && this.drop && this.drop.stay) G.skyride.ride = null;
    // it comes up out of the Moray's hangar (opts.launch), or flies in from out of town (from a base, if it's one of yours)
    let v = opts.launch ? opts.launch() : null, sx, sz;
    if (v) { sx = v.x; sz = v.z; }
    else {
      const a = opts.from ? Math.atan2(opts.from[1] - spot.z, opts.from[0] - spot.x) : rand(0, Math.PI * 2), far = 230;
      sx = spot.x + Math.cos(a) * far; sz = spot.z + Math.sin(a) * far;
    }
    // fly over whatever's on the way in (sampled along the line), then straight down onto the spot
    let roofs = spot.y;
    for (let k = 0; k <= 1; k += 0.05) roofs = Math.max(roofs, G.city.topAt(sx + (spot.x - sx) * k, sz + (spot.z - sz) * k, 22));
    const cruise = clamp(Math.max(spot.y + 40, roofs + 25), 55, 300);
    const plan = { x: spot.x, z: spot.z, cruise, yaw: spot.yaw };
    if (v) v.autoPlan = plan;
    else {
      v = G.vehicles.spawn(opts.type || 'halcyon', sx, sz, Math.atan2(spot.x - sx, spot.z - sz), opts.paint !== undefined ? opts.paint : pick([0x14161c, 0xf4f6f5, 0x1d3f8a]));
      v.y = cruise; v.grounded = false; v.spool = 1; v.auto = plan;
    }
    v.keep = true; v.owned = true; v.dropoff = true;
    if (opts.moray) v.morayHeli = true;
    if (opts.rec) { v.planeRec = opts.rec; v.planeBase = opts.base; }
    const pilot = new Character('cit08', v.x, v.z, v.yaw);
    Object.assign(pilot, { keep: true, noCash: true, invulnerable: true, friendly: true, mission: true });
    pilot.vehicle = v; v.driver = pilot;
    G.npc.add(pilot);
    this.drop = { v, pilot, spot, t: 0, stay: !!opts.stay, onLand: opts.onLand || null };
    if (!opts.moray && !opts.rec && !opts.free) this.dropCd = DROP_CD;
    this.lastLink = { x: Math.round(spot.x), z: Math.round(spot.z), label: '🚁 Helicopter landing' };
    if (!lines) G.minimap.setRoute(spot.x, spot.z, '🚁 Helicopter');
    bus.emit('sound', 'ui');
    return say(spot.pad ? 'Sending it to the roof pad. Two minutes. Okay, more like one.' : 'Helicopter\'s on its way. It\'ll come down right next to you: stand clear!');
  }
  // a clear patch of ground near you (no building, pole or tree within 9 m), or your roof pad
  landingSpot() {
    const P = G.player, pc = P.char, at = G.homes.at;
    if (at && at.H.office && at.dest.k === 'roof' && at.H.pad) return { x: at.H.pad[0], z: at.H.pad[1], y: at.H.h, yaw: at.H.padYaw, pad: true };
    if (at || P.interior || (G.cutscene && G.cutscene.active)) return null;
    if (pc.y > G.map.groundY(pc.x, pc.z) + 3) return null;
    return this.clearSpot(pc.x, pc.z);
  }
  // the nearest clear patch of ground to (cx, cz), facing it side-on
  clearSpot(cx, cz, r0 = 14, r1 = 130) {
    for (let r = r0; r <= r1; r += 8) {
      for (let i = 0, n = Math.max(8, Math.round(r / 4)); i < n; i++) {
        const a = i / n * Math.PI * 2 + r, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
        const gy = G.map.groundY(x, z);
        if (gy < 0 || G.city.topAt(x, z, 9) > gy + 0.3) continue;
        if (G.vehicles.near && G.vehicles.near(x, z, 9, []).length) continue;
        return { x, z, y: gy, yaw: Math.atan2(cx - x, cz - z) + Math.PI / 2 };
      }
    }
    return null;
  }
  landed(v) {
    const D = this.drop;
    if (!D || D.v !== v) return;
    const c = D.pilot;
    if (!c || c.removed) return;
    if (D.stay) { if (D.onLand) D.onLand(v, D); return; } // a passenger ride: the pilot stays at the controls
    // the pilot jumps out and legs it
    v.driver = null; c.vehicle = null; c.hidden = false;
    const P = c.pose; P.state = 'stand'; P.sitBlend = 1; P.rootPitch = 0; P.rootRoll = 0; P.rootY = 0;
    const [dx, dz] = v.doorPos(1);
    c.x = dx; c.z = dz; c.y = v.y; c.floorRef = D.spot.pad && G.homes.at ? G.homes.at.fl.floorRef : null;
    const away = Math.atan2(dx - v.x, dz - v.z), H = D.spot.pad ? this.mine() : null;
    let t = 0;
    c.brain = { update: (dt) => {
      t += dt;
      const sp = t < 0.4 ? 0 : t < 7 ? 5.2 : 2.2;
      // on the roof he runs for the elevator kiosk (not off the edge); on the street, anywhere away from you
      const yaw = H && H.roofElev ? Math.atan2(H.roofElev[0] - c.x, H.roofElev[1] - c.z) : away + Math.sin(t * 0.7) * 0.3;
      if (H && H.roofElev && dist(c.x, c.z, H.roofElev[0], H.roofElev[1]) < 1.6) { G.npc.remove(c); D.pilot = null; return; }
      c.yaw += angDiff(yaw, c.yaw) * Math.min(1, dt * 6);
      c.physics(dt, Math.sin(c.yaw) * sp, Math.cos(c.yaw) * sp, 10);
      if (t > (H ? 8 : 20) || dist(c.x, c.z, G.player.char.x, G.player.char.z) > 90) { G.npc.remove(c); D.pilot = null; }
    } };
    if (G.ui.speech) G.ui.speech(c, pick(['All yours, boss!', 'Keys are in it!', 'Don\'t scratch it!']));
    G.ui.toast('🚁 Your helicopter is here: hold ▲ UP (Shift) to take off', 4500);
    if (G.minimap.route && G.minimap.route.label === '🚁 Helicopter') G.minimap.clearRoute();
  }
  updateDrop(dt) {
    const D = this.drop;
    if (!D || !D.v) return;
    const v = D.v, pc = G.player.char;
    D.t += dt;
    if (v.removed || v.destroyed && D.t > 30) { this.drop = null; return; }
    // abandoned far away: it goes back to the hangar
    if (!v.driver && !v.auto && dist(v.x, v.z, pc.x, pc.z) > 900) { G.vehicles.remove(v); this.drop = null; }
  }

  // ------------------------------------------------------------ Car Service
  // a limo with a driver pulls up next to you; get in the back, pick where you're going, sit back
  requestCar(lines) {
    const say = (t) => (lines ? [t] : (G.ui.toast('🛎️ ' + t, 4200), null));
    if (!this.mine()) return say('Lease an office first, then the car\'s on us.');
    if (this.car) return say(this.car.stage === 'ride' ? 'You\'re in it!' : 'Your driver is already on his way.');
    if (this.carCd > 0) return say(`The driver's just dropped you off. ${Math.ceil(this.carCd)} seconds.`);
    const P = G.player, pc = P.char;
    if (G.homes.at || P.interior || pc.vehicle) return say(pc.vehicle ? 'Park that first and I\'ll send someone.' : 'Come down to the street and I\'ll send the car.');
    const path = G.cutscene.approachPath(pc.x, pc.z, 70);
    if (!path) return say('I can\'t get a car to you there. Walk to a street and text me again.');
    const [sx, sz] = path.pts[0];
    const car = G.vehicles.spawn('limo', sx, sz, Math.atan2(path.dir[0], path.dir[1]), 0x111111);
    Object.assign(car, { keep: true, noEnter: true, static: true, service: true });
    const drv = new Character('cit04', car.x, car.z, car.yaw);
    Object.assign(drv, { keep: true, noCash: true, invulnerable: true, friendly: true, mission: true, paint: [0.06, 0.06, 0.07] });
    drv.vehicle = car; car.driver = drv;
    G.npc.add(drv);
    this.car = { car, drv, path, s: 0, stage: 'coming', t: 0 };
    this.carCd = CAR_CD;
    this.lastLink = null;
    return say('Your car\'s two minutes out. Black limo. Get in the back, tell the driver where to.');
  }
  // move the car along points at a speed, easing to a stop at the end (kinematic: no traffic physics)
  follow(C, pts, speed, dt, stop = true) {
    const car = C.car;
    if (!C.L || C.pts !== pts) { C.pts = pts; C.L = [0]; for (let i = 1; i < pts.length; i++) C.L.push(C.L[i - 1] + dist(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1])); C.s = 0; }
    const total = C.L[C.L.length - 1], remain = total - C.s;
    const sp = stop ? Math.min(speed, 1.2 + remain * 0.8) : speed;
    C.s = Math.min(total, C.s + sp * dt);
    let i = 1; while (i < C.L.length - 1 && C.L[i] < C.s) i++;
    const a = pts[i - 1], b = pts[i], k = (C.s - C.L[i - 1]) / Math.max(1e-3, C.L[i] - C.L[i - 1]);
    car.x = a[0] + (b[0] - a[0]) * k; car.z = a[1] + (b[1] - a[1]) * k; car.y = Math.max(0, G.map.groundY(car.x, car.z));
    car.yaw += angDiff(Math.atan2(b[0] - a[0], b[1] - a[1]), car.yaw) * Math.min(1, dt * 5);
    car.speed = sp; car.vx = Math.sin(car.yaw) * sp; car.vz = Math.cos(car.yaw) * sp;
    if (car.rollWheels) car.rollWheels(dt, sp);
    if (C.s >= total) { car.speed = 0; car.vx = car.vz = 0; return true; }
    return false;
  }
  updateCar(dt) {
    const C = this.car;
    if (!C) return;
    const car = C.car, pc = G.player.char, P = G.player;
    if (car.removed || car.destroyed) { this.abortCar(); return; }
    C.t += dt;
    if (C.stage === 'coming') {
      if (this.follow(C, C.path.pts, 12, dt)) { C.stage = 'wait'; C.t = 0; G.ui.toast('🚘 Your car is here: get in the back', 3200); }
    } else if (C.stage === 'wait') {
      const [dx, dz] = car.doorPos(-1);
      if (dist(dx, dz, pc.x, pc.z) < 3.2 && !pc.vehicle && P.state === 'alive' && !(G.cutscene && G.cutscene.active)) G.places.setPrompt('🚘 Car Service: get in the back', () => this.pickDestination());
      if (C.t > 120 || dist(car.x, car.z, pc.x, pc.z) > 150) { C.stage = 'leave'; C.t = 0; C.leave = C.path.leave; }
    } else if (C.stage === 'leave') {
      if (this.follow(C, C.leave, 13, dt, false) || C.t > 12) this.abortCar();
    }
  }
  abortCar() {
    const C = this.car;
    if (!C) return;
    if (C.drv && !C.drv.removed) G.npc.remove(C.drv);
    if (C.car && !C.car.removed) G.vehicles.remove(C.car);
    this.car = null;
  }
  destinations() {
    const d = G.save.data, out = [], add = (label, x, z) => out.push({ label, x, z });
    const r = G.minimap.route;
    if (r) add(`📍 ${r.label || 'Your waypoint'}`, r.x, r.z);
    const H = this.mine(); if (H) add(`🏢 ${H.name} (your office)`, H.doorX, H.doorZ);
    const g = G.places.myGarage(); if (g) add(`🅿️ ${g.name}`, g.doorX, g.doorZ);
    for (const h of G.map.homes) if (!h.office && h.units.some((u) => d.homes.owned.includes(u.id))) add(`🏠 ${h.name}`, h.doorX, h.doorZ);
    for (const id of ['casino', 'club', 'hotel', 'dealer', 'hospital', 'cafe', 'chop', 'patio']) { const p = G.map.poi(id); if (p) add(`📌 ${p.name}`, p.doorX, p.doorZ); }
    { const t = AIRPORT.terminal; add('✈️ Miami International', (t.x0 + t.x1) / 2, t.z1 + 14); }
    if (G.map.newPort) add(`⚓ ${G.map.newPort.name}`, G.map.newPort.gate[0], G.map.newPort.gate[1]);
    return out;
  }
  pickDestination() {
    const list = this.destinations();
    G.ui.dialog(`<h2>🚘 Where to?</h2><p class="muted">On the office account. Sit back.</p><div class="floors">${list.map((o, i) => `<button class="floor" data-i="${i}">${escapeHtml(o.label)}<small>${escapeHtml(G.map.districtAt(o.x, o.z))}</small></button>`).join('')}</div>`, (root) => {
      root.querySelectorAll('[data-i]').forEach((b) => b.addEventListener('click', () => { G.ui.closeDialog(); this.ride(list[+b.dataset.i]); }));
    });
  }
  ride(dest) {
    const C = this.car, CS = G.cutscene, P = G.player, pc = P.char, self = this;
    if (!C || CS.active) return;
    const ap = CS.approachPath(dest.x, dest.z, 60);
    if (!ap) { G.ui.toast('🚘 "Can\'t get there by road, boss."'); return; }
    C.stage = 'ride';
    const car = C.car;
    const seat = { on: true };
    CS.play('carService', function* () {
      CS.tasks.push(() => { if (seat.on) { placePassenger(pc, car, 2); pc.hidden = false; } return !seat.on; });
      bus.emit('sound', 'door', car.x, car.z);
      const side = (s) => { const fx = Math.sin(car.yaw), fz = Math.cos(car.yaw); return [car.x - fz * 7 * s + fx * 4, car.z + fx * 7 * s + fz * 4]; };
      let [cx, cz] = side(1);
      CS.cut(cx, 1.6, cz, car.x, 1.0, car.z);
      CS.tasks.push(() => { CS.cam.tLook.set(car.x, 1.0, car.z); CS.cam.lerp = 6; return !seat.on || C.stage !== 'ride'; });
      yield 0.6;
      yield CS.driveAlong(car, C.path.leave.slice(0, 5), 12, false);
      G.ui.black(true);
      yield 0.8;
      // across town
      const [sx, sz] = ap.pts[0];
      car.x = sx; car.z = sz; car.yaw = Math.atan2(ap.dir[0], ap.dir[1]);
      P.spawnAt(sx, sz, car.yaw); placePassenger(pc, car, 2);
      [cx, cz] = side(-1);
      const [ex, ez] = ap.stop;
      CS.cut(ex - ap.dir[1] * 8 + ap.dir[0] * 9, 1.4, ez + ap.dir[0] * 8 + ap.dir[1] * 9, sx, 1, sz);
      yield 0.2;
      G.ui.black(false);
      yield CS.driveAlong(car, ap.pts, 12, true);
      yield 0.3;
      seat.on = false;
      bus.emit('sound', 'door', car.x, car.z);
    }, () => {
      seat.on = false;
      const [dx, dz] = car.doorPos(-1);
      pc.pose.state = 'stand'; pc.pose.sitBlend = 1; pc.pose.rootPitch = 0; pc.pose.rootRoll = 0; pc.hidden = false;
      P.spawnAt(dx, dz, car.yaw);
      G.ui.black(false);
      C.stage = 'leave'; C.t = 0; C.leave = ap.leave; C.pts = null;
      this.carCd = CAR_CD;
      G.ui.toast(`🚘 ${dest.label.replace(/^\S+\s/, '')}. "Have a good one, boss."`, 3000);
      if (G.minimap.route && dist(G.minimap.route.x, G.minimap.route.z, dest.x, dest.z) < 5) G.minimap.clearRoute();
    });
  }
}

// ---------------------------------------------------------------- helpers
function doorGeo() {
  const b = new GeoBuilder();
  b.box(0, 0, 0, 1.05, 2.85, 0.06, 0xb9c0c7, F.METAL);
  b.box(0, 1.35, 0.035, 0.9, 0.03, 0.01, 0x8a9096, F.METAL);
  return b.build();
}
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c); t.userData = { c };
  return t;
}
function redrawTex(t, draw) { const c = t.userData.c, x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height); draw(x); t.needsUpdate = true; }
