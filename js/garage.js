// Garages: roller doors that open for you, drive-in auto parking, and a working elevator.
import * as THREE from './three.js';
import { G, clamp, dist, bus, angDiff, smooth, rand, escapeHtml } from './game.js';
import { GeoBuilder, F } from './models.js';
import { MAT } from './render.js';
import { VEH } from './vehicles.js';
import { OFFICE_TIERS } from './map.js';

export const FLOORS = 5, SPOTS = 10;
const W = 44, D = 30, H = 4.6;

function labelTexture(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const t = new THREE.CanvasTexture(c);
  t.userData = { c, draw };
  draw(c.getContext('2d'), c);
  return t;
}
function redraw(t, ...args) { const { c, draw } = t.userData; const x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height); draw(x, c, ...args); t.needsUpdate = true; }

export class Garages {
  constructor(scene) {
    this.scene = scene;
    this.list = G.map.pois.filter((p) => p.type === 'garage').sort((a, b) => a.index - b.index);
    this.built = {};
    this.interior = null;
    this.doors = [];
    // exterior roller doors
    const db = new GeoBuilder();
    db.box(0, 0, 0, 8, 3.6, 0.12, 0x9aa0a6, F.METAL);
    for (let y = 0.25; y < 3.6; y += 0.3) db.box(0, y, 0.065, 8, 0.05, 0.02, 0x6a6f74);
    const dg = db.build();
    for (const g of this.list) {
      const m = new THREE.Mesh(dg, MAT.lite);
      const fx = Math.sin(g.yaw), fz = Math.cos(g.yaw);
      m.position.set(g.doorX - fx * 1.38, 0.15, g.doorZ - fz * 1.38);
      m.rotation.y = g.yaw;
      m.receiveShadow = true;
      scene.add(m);
      this.doors.push({ g, mesh: m, open: 0 });
    }
    // private garages under the high-end apartment towers (owners only, 1 floor, elevator goes up to the flats)
    this.bonus = [];
    for (const H of G.map.homes || []) {
      if (!H.garage) continue;
      const g = { bonus: true, home: H, index: 20 + this.bonus.length, loc: (H.office ? 'off:' : 'apt:') + H.id, office: H.office || null, name: `${H.name} garage`, doorX: H.garageX, doorZ: H.garageZ, yaw: H.yaw, cx: H.garageX, cz: H.garageZ };
      const m = new THREE.Mesh(dg, MAT.lite);
      m.position.set(g.doorX - Math.sin(g.yaw) * 2.32, 0.15, g.doorZ - Math.cos(g.yaw) * 2.32);
      m.rotation.y = g.yaw; m.receiveShadow = true;
      scene.add(m);
      this.bonus.push(g);
      this.doors.push({ g, mesh: m, open: 0 });
    }
  }
  bonusFor(H) { return this.bonus.find((g) => g.home === H); }
  // where a stored car lives: the garage's name and its street door (Zamazama Car flies it out of there)
  homeOf(rec) {
    const loc = rec && rec.loc, main = G.places.myGarage();
    if (!loc) return { key: 'main', name: main.name || 'Your garage', icon: '🅿️', x: main.doorX, z: main.doorZ, yaw: main.yaw };
    if (loc.startsWith('base:') && G.bases) { const B = G.bases.list.find((b) => b.loc === loc); if (B) return { key: loc, name: B.name, icon: '⛁', x: B.x, z: B.z, yaw: 0 }; }
    const g = this.bonus.find((b) => b.loc === loc);
    if (g) return { key: loc, name: g.home.name, icon: g.office ? '🏢' : '🏙️', x: g.doorX, z: g.doorZ, yaw: g.yaw };
    return { key: loc, name: 'Garage', icon: '🅿️', x: main.doorX, z: main.doorZ, yaw: main.yaw };
  }
  hasAccess(g) { return g.bonus ? !!(G.homes && G.homes.ownsIn(g.home)) : g === this.mine(); }

  mine() { return this.list[G.places.myGarageIndex()] || this.list[0]; }

  // ------------------------------------------------------------ outside
  updateOutside(dt) {
    const P = G.player, pc = P.char, v = pc.vehicle;
    const my = this.mine();
    for (const d of this.doors) {
      const near = dist(d.g.doorX, d.g.doorZ, pc.x, pc.z);
      if (near > 60 && d.open === 0 && !(d.forceOpen > 0)) continue;
      const access = this.hasAccess(d.g);
      const want = access && near < 20 && P.state === 'alive' && !pc.floorRef ? 1 : d.forceOpen > 0 ? 1 : 0;
      if (d.forceOpen > 0) d.forceOpen -= dt;
      const prev = d.open;
      d.open = clamp(d.open + (want ? 1 : -1) * dt * 0.9, 0, 1);
      if ((prev === 0 && d.open > 0) || (prev === 1 && d.open < 1)) bus.emit('sound', 'door', d.g.doorX, d.g.doorZ);
      d.mesh.scale.y = 1 - d.open * 0.92;
      d.mesh.position.y = 0.15 + d.open * 3.6 * 0.92;
      if (!access) {
        if (near < 7 && d.g.bonus) G.places.setPrompt(d.g.office ? `🅿️ ${d.g.home.name} — the office tenant's garage` : `🅿️ ${d.g.home.name} residents' garage — buy an apartment in the lobby`, null);
        else if (near < 7) G.places.setPrompt(G.net && G.net.connected ? `${d.g.name} belongs to ${G.net.garageOwner(d.g.index) || 'someone else'}` : `${d.g.name} — not yours (yours is ${my.name})`, null);
        continue;
      }
      if (near > 9 || P.trans) continue;
      const fx = Math.sin(d.g.yaw), fz = Math.cos(d.g.yaw);
      if (v) {
        if (v.def.police || v.kind === 'heli' || v.kind === 'tank' || v.kind === 'plane') { G.places.setPrompt("Cops won't let you park that here", null); continue; }
        const toward = -(v.vx * fx + v.vz * fz);
        if (d.open > 0.8 && near < 5.5 && (toward > 0.8 || Math.abs(v.speed) < 1)) {
          const same = v.ownedRec && (v.ownedRec.loc || null) === (d.g.loc || null);
          if (!G.save.freeSpot(d.g.loc) && !same) { if (!this._fullWarn) { G.ui.toast(`This garage is full (${G.save.capacity(d.g.loc).total} cars)`); this._fullWarn = 1; } continue; }
          this.enter(d.g, v);
        } else if (d.open < 0.8) G.places.setPrompt('Garage door opening…', null);
      } else if (d.open > 0.8 && near < 3.2) this.enter(d.g, null);
    }
  }

  // ------------------------------------------------------------ interior
  build(idx, g) {
    if (this.built[idx]) return this.built[idx];
    const ox = 5000 + idx * 300, oz = 0;
    const b = new GeoBuilder();
    const city = G.city;
    // office garages: basic = bare concrete + junk in the empty bays, mid = the polished look, lux = black + gold
    const style = g && g.office ? g.office : 'std', T = style !== 'std' ? OFFICE_TIERS[style] : null;
    const lux = style === 'lux', bare = style === 'basic';
    const perFloor = T ? (T.floors > 1 ? SPOTS : T.spots) : SPOTS;
    const C = lux ? { floor: 0x141518, ceil: 0x1c1d22, lane: 0x0c0d10, wall: 0xe9e4da, pillar: 0xc9a75a, band: 0x111111, arrow: 0xc9a75a, line: 0xc9a75a }
      : bare ? { floor: 0x77746e, ceil: 0x8a8781, lane: 0x6e6b65, wall: 0x9d9a92, pillar: 0x8d8a83, band: 0xb8b4ab, arrow: 0xf2f2f2, line: 0xdedad2 }
        : style === 'mid' ? { floor: 0x4a5058, ceil: 0x6b7078, lane: 0x3a4048, wall: 0xd9dde3, pillar: 0xeef1f4, band: 0x1d6fd8, arrow: 0x29f0ff, line: 0xffffff }
          : { floor: 0x5b6068, ceil: 0x7b7f86, lane: 0x4f545b, wall: 0xc9c4b8, pillar: 0x9d9a92, band: 0xffc107, arrow: 0xffd23f, line: 0xffffff };
    // floor (epoxy), ceiling, painted lines + arrows
    b.box(ox, -0.2, oz, W, 0.2, D, C.floor, lux ? F.METAL : 255);
    b.box(ox, H, oz, W, 0.3, D, C.ceil, 255, { bottom: true });
    b.boxMM(ox - W / 2, 0.005, oz - 1.2, ox + W / 2, 0.012, oz + 1.2, C.lane);
    for (let x = -16; x <= 16; x += 8) { b.tri([ox + x + 1.2, 0.02, oz], [ox + x - 0.6, 0.02, oz + 0.7], [ox + x - 0.6, 0.02, oz - 0.7], C.arrow, lux ? F.METAL : 255); }
    if (bare) for (let k = 0; k < 14; k++) { const sx = ox + rand(-W / 2 + 2, W / 2 - 2), sz = oz + rand(-D / 2 + 2, D / 2 - 2), r = rand(0.6, 1.8); b.boxMM(sx - r, 0.006, sz - r * 0.7, sx + r, 0.011, sz + r * 0.7, 0x5f5c57); } // oil stains
    const wall = (x0, z0, x1, z1, col = C.wall) => { b.boxMM(ox + x0, 0, oz + z0, ox + x1, H, oz + z1, col); city.collider(ox + x0, oz + z0, ox + x1, oz + z1, H, 'wall'); };
    // walls: exit door gap at +z, elevator gap at -z
    wall(-W / 2, -D / 2, -1.5, -D / 2 + 0.5); wall(1.5, -D / 2, W / 2, -D / 2 + 0.5);
    b.boxMM(ox - 1.5, 3.0, oz - D / 2, ox + 1.5, H, oz - D / 2 + 0.5, 0xc9c4b8);
    wall(-W / 2, D / 2 - 0.5, -4.2, D / 2); wall(4.2, D / 2 - 0.5, W / 2, D / 2);
    b.boxMM(ox - 4.2, 3.7, oz + D / 2 - 0.5, ox + 4.2, H, oz + D / 2, 0xc9c4b8);
    wall(-W / 2, -D / 2, -W / 2 + 0.5, D / 2); wall(W / 2 - 0.5, -D / 2, W / 2, D / 2);
    // safety stripe along the walls (lux: a pink neon line instead)
    b.boxMM(ox - W / 2 + 0.5, 0, oz - D / 2 + 0.5, ox + W / 2 - 0.5, lux ? 0.08 : 0.35, oz - D / 2 + 0.52, lux ? 0xff2fa0 : C.band, lux ? F.EMIT : 255);
    if (lux) for (const s of [-1, 1]) b.boxMM(ox + s * (W / 2 - 0.52), H - 0.35, oz - D / 2 + 0.5, ox + s * (W / 2 - 0.5), H - 0.27, oz + D / 2 - 0.5, 0xff2fa0, F.EMIT);
    // elevator cabin behind the back wall
    const cz0 = -D / 2 - 3.2, cz1 = -D / 2;
    b.boxMM(ox - 1.6, 0, oz + cz0, ox + 1.6, 0.02, oz + cz1, 0x8a7a66);
    wall(-1.9, cz0, -1.5, cz1, 0xb8bcc2); wall(1.5, cz0, 1.9, cz1, 0xb8bcc2); wall(-1.9, cz0 - 0.4, 1.9, cz0, 0xb8bcc2);
    b.boxMM(ox - 1.6, 2.95, oz + cz0, ox + 1.6, 3.0, oz + cz1, 0xfff6e0, F.EMIT, { bottom: true });
    b.boxMM(ox - 1.48, 1.0, oz + cz0 + 0.02, ox + 1.48, 2.3, oz + cz0 + 0.05, 0xd8dde3, F.METAL); // mirror
    b.boxMM(ox + 1.2, 1.1, oz + cz1 - 1.2, ox + 1.48, 1.6, oz + cz1 - 0.9, 0x29f0ff, F.EMIT); // floor buttons
    // call panel next to the doors
    b.boxMM(ox + 2.0, 1.1, oz - D / 2 + 0.5, ox + 2.35, 1.6, oz - D / 2 + 0.56, 0x333333);
    b.boxMM(ox + 2.08, 1.25, oz - D / 2 + 0.56, ox + 2.27, 1.45, oz - D / 2 + 0.58, 0xffd23f, F.EMIT);
    // bays: 5 each side, nose-in from the middle lane (a 5-car office garage fills the rest with junk)
    const spots = [];
    for (let i = 0; i < 5; i++) {
      const x = -W / 2 + 5 + i * 8.5;
      for (const side of [-1, 1]) {
        const z = side * 9.5, n = spots.length;
        spots.push({ x: ox + x, z: oz + z, yaw: side < 0 ? Math.PI : 0 });
        if (n >= perFloor) { // storage: pallets, crates, a drum
          b.boxMM(ox + x - 3, 0, oz + z - 3.5, ox + x - 0.6, 0.18, oz + z + 0.5, 0x8a6a48); b.boxMM(ox + x - 2.8, 0.18, oz + z - 3.3, ox + x - 0.8, 1.3, oz + z - 1.2, 0xb08a5a);
          b.boxMM(ox + x + 0.4, 0, oz + z - 1, ox + x + 1.8, 1.1, oz + z + 0.4, 0x6b4a2e); b.cyl(ox + x + 2.6, 0, oz + z + 2, 0.4, 0.95, 10, 0x2a5a9a, 255, 'y');
          city.collider(ox + x - 3, oz + z - 3.5, ox + x + 3, oz + z + 2.4, 1.3, 'wall');
          continue;
        }
        b.boxMM(ox + x - 4.25, 0.01, oz + z - 5, ox + x - 4.1, 0.02, oz + z + 5, C.line, lux ? F.METAL : 255);
        b.boxMM(ox + x + 4.1, 0.01, oz + z - 5, ox + x + 4.25, 0.02, oz + z + 5, C.line, lux ? F.METAL : 255);
        b.boxMM(ox + x - 2, 0.0, oz + side * 14.2 - 0.15, ox + x + 2, 0.15, oz + side * 14.2 + 0.15, lux ? 0x111111 : 0xffd23f); // wheel stop
        if (lux) b.boxMM(ox + x - 3.6, 0.01, oz + side * 14.3 - 0.05, ox + x + 3.6, 0.03, oz + side * 14.3 + 0.05, 0xfff2cc, F.EMIT); // a light line at the head of each bay
      }
      // pillar with a hazard band (lux: gold, mid: white with a blue band)
      b.box(ox + x + 4.2, 0, oz, 0.7, H, 0.7, C.pillar, lux ? F.METAL : 255);
      b.box(ox + x + 4.2, 0, oz, 0.72, lux ? 0.12 : 0.9, 0.72, C.band);
      city.collider(ox + x + 3.85, oz - 0.35, ox + x + 4.55, oz + 0.35, H, 'pole');
    }
    if (lux) { // a turntable plinth in the middle lane + marble feature wall by the elevator
      b.cyl(ox - 12, 0, oz, 1.6, 0.08, 24, 0xc9a75a, F.METAL, 'y');
      b.boxMM(ox - 8, 0.4, oz - D / 2 + 0.52, ox - 3, 3.6, oz - D / 2 + 0.56, 0xf4efe6);
      b.boxMM(ox + 3, 0.4, oz - D / 2 + 0.52, ox + 8, 3.6, oz - D / 2 + 0.56, 0xf4efe6);
    }
    // light strips + a workbench + tyre stack
    const lights = [];
    for (let i = 0; i < 6; i++) { if (bare && i % 2) continue; const lx = ox - W / 2 + 4 + i * 7.2; b.box(lx, H - 0.1, oz, lux ? 6.4 : 3.2, 0.1, lux ? 0.25 : 0.4, lux ? 0xfff6e0 : 0xffffff, F.EMIT, { bottom: true }); lights.push(lx, H - 0.4, oz); }
    if (!lux) {
      b.boxMM(ox + W / 2 - 1.3, 0, oz - 5, ox + W / 2 - 0.5, 0.95, oz + 2, 0x6b4a2e); b.boxMM(ox + W / 2 - 0.6, 0.95, oz - 5, ox + W / 2 - 0.5, 2.2, oz + 2, 0x3a3f46);
      for (let k = 0; k < 4; k++) b.cyl(ox + W / 2 - 1.4, k * 0.26, oz + 4, 0.38, 0.25, 10, 0x151515, 96, 'y');
      city.collider(ox + W / 2 - 1.3, oz - 5, ox + W / 2 - 0.5, oz + 2, 1, 'wall');
    }
    // exit sign
    b.boxMM(ox - 1.2, 3.75, oz + D / 2 - 0.55, ox + 1.2, 4.2, oz + D / 2 - 0.52, 0x3dff8b, F.EMIT);
    const mesh = new THREE.Mesh(b.build(), MAT.city);
    mesh.matrixAutoUpdate = false; mesh.updateMatrix();
    mesh.receiveShadow = true;
    this.scene.add(mesh);
    // dynamic bits: elevator doors, inner roller door, floor + name signs
    const pb = new GeoBuilder(); pb.box(0, 0, 0, 1.5, 2.95, 0.1, 0xb9c0c7, F.METAL); pb.box(0, 1.4, 0.06, 1.3, 0.04, 0.01, 0x8a9096);
    const pg = pb.build();
    const doorL = new THREE.Mesh(pg, MAT.lite), doorR = new THREE.Mesh(pg, MAT.lite);
    doorL.position.set(ox - 0.75, 0, oz - D / 2 + 0.2); doorR.position.set(ox + 0.75, 0, oz - D / 2 + 0.2);
    const ib = new GeoBuilder(); ib.box(0, 0, 0, 8.4, 3.7, 0.12, 0x9aa0a6, F.METAL); for (let y = 0.25; y < 3.7; y += 0.3) ib.box(0, y, -0.07, 8.4, 0.05, 0.02, 0x6a6f74);
    const inner = new THREE.Mesh(ib.build(), MAT.lite);
    inner.position.set(ox, 0, oz + D / 2 - 0.3);
    const floorTex = labelTexture(256, 256, (x, c, f = 0) => { x.fillStyle = '#d9d4c7'; x.fillRect(0, 0, 256, 256); x.fillStyle = '#ffc107'; x.font = 'bold 190px Arial Black, Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(f + 1), 128, 140); x.font = 'bold 30px Arial'; x.fillStyle = '#555'; x.fillText('FLOOR', 128, 30); });
    const floorSign = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), new THREE.MeshBasicMaterial({ map: floorTex }));
    floorSign.position.set(ox - W / 2 + 0.53, 2.2, oz - 4); floorSign.rotation.y = Math.PI / 2;
    const indTex = labelTexture(128, 64, (x, c, txt = '1') => { x.fillStyle = '#050505'; x.fillRect(0, 0, 128, 64); x.fillStyle = '#ff5a2a'; x.font = 'bold 44px monospace'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, 64, 34); });
    const ind = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.45), new THREE.MeshBasicMaterial({ map: indTex }));
    ind.position.set(ox, 3.35, oz - D / 2 + 0.53);
    const name = (G.save.data.name || 'YOUR').toUpperCase();
    const label = g && g.bonus ? `${g.home.name.toUpperCase()} · P` : `${name}'S GARAGE`;
    const nameTex = labelTexture(512, 96, (x) => { x.fillStyle = '#12091f'; x.fillRect(0, 0, 512, 96); x.shadowColor = '#ff2fa0'; x.shadowBlur = 18; x.fillStyle = '#ff5fc0'; x.font = `italic bold ${label.length > 18 ? 38 : 52}px Arial`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(label, 256, 50); });
    const nameSign = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.1), new THREE.MeshBasicMaterial({ map: nameTex }));
    nameSign.position.set(ox, 3.3, oz - D / 2 + 0.53 + 0.01); nameSign.position.x = ox - 9;
    for (const m of [doorL, doorR, inner, floorSign, ind, nameSign]) this.scene.add(m);
    const doorCol = city.collider(ox - 1.5, oz - D / 2 + 0.1, ox + 1.5, oz - D / 2 + 0.35, 3, 'wall');
    const innerCol = city.collider(ox - 4.2, oz + D / 2 - 0.4, ox + 4.2, oz + D / 2 - 0.2, 4, 'wall');
    const it = {
      idx, ox, oz, W, D, spots, mesh, lights, cars: [], floor: 0,
      loc: g && g.loc, floors: T ? T.floors : g && g.bonus ? 1 : FLOORS, name: g && g.bonus ? '🅿️ ' + g.home.name : '🅿️ Garage',
      exit: { x: ox, z: oz + D / 2 - 2 }, call: { x: ox + 2.2, z: oz - D / 2 + 1.6 },
      doorL, doorR, inner, innerOpen: 0, floorTex, indTex, doorCol, innerCol,
      elev: { state: 'closed', door: 0, t: 0, cabinFloor: 0, target: 0 },
    };
    this.built[idx] = it;
    return it;
  }

  enter(g, v) {
    const it = this.build(g.index, g);
    const P = G.player;
    let rec = null;
    if (v) {
      rec = G.save.garageStore(v, g.loc);
      if (!rec) { G.ui.toast(`This garage is full (${G.save.capacity(g.loc).total} cars)`); return; }
      rec.out = false; rec.parking = true;
    }
    G.ui.fade();
    this.interior = it; it.poi = g;
    P.interior = it; G.places.interior = it;
    this.loadFloor(rec ? rec.floor : 0);
    it.elev.cabinFloor = it.floor; it.elev.state = 'closed'; it.elev.door = 0;
    it.innerOpen = 1;
    if (v) {
      // the car comes in through the door and parks itself
      v.x = it.exit.x; v.z = it.exit.z - 1; v.y = 0; v.yaw = Math.PI; v.vx = v.vz = 0; v.static = true;
      v.ownedRec = rec; v.owned = true; v.inGarage = true;
      this.park = { v, rec, t: 0, path: this.parkPath(it, rec), done: false };
      bus.emit('vehicleStored', v, rec);
      G.ui.toast(`🅿️ Parking your ${v.def.name} — Floor ${rec.floor + 1}, bay ${rec.spot + 1}`);
    } else {
      P.spawnAt(it.exit.x, it.exit.z - 1.5, Math.PI);
      G.ui.toast(g.office ? `🅿️ ${g.name}. The elevator at the back goes up to your office.` : g.bonus ? `🅿️ ${g.name}. The elevator at the back goes up to the apartments.` : `🅿️ ${g.name} — Floor ${it.floor + 1}. Elevator at the back.`);
    }
    bus.emit('enterGarage', g);
  }

  parkPath(it, rec) {
    const s = it.spots[rec.spot];
    const side = Math.sign(s.z - it.oz) || 1;
    const dirx = Math.sign(s.x - it.ox) || 1;
    // drive in, follow the lane beside the pillars, swing nose-first into the bay
    const lane = it.oz - side * 2.6;
    const pts = [[it.exit.x, it.exit.z - 1], [it.ox, lane], [s.x - dirx * 5, lane], [s.x, it.oz + side * 4.5], [s.x, s.z]];
    // densify with a smooth curve
    const out = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
      for (let k = 0; k < 10; k++) {
        const t = k / 10, t2 = t * t, t3 = t2 * t;
        const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
        out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
      }
    }
    out.push(pts[pts.length - 1]);
    let len = 0; const L = [0];
    for (let i = 1; i < out.length; i++) { len += dist(out[i - 1][0], out[i - 1][1], out[i][0], out[i][1]); L.push(len); }
    return { pts: out, L, len };
  }

  loadFloor(f) {
    const it = this.interior;
    for (const v of it.cars) G.vehicles.remove(v);
    it.cars = [];
    it.floor = f;
    redraw(it.floorTex, f);
    for (const rec of G.save.data.garage) {
      if (rec.floor !== f || rec.out || rec.parking || (rec.loc || null) !== (it.loc || null)) continue;
      const s = it.spots[rec.spot];
      if (!s || !VEH[rec.type]) continue;
      const v = G.vehicles.spawn(rec.type, s.x, s.z, s.yaw, rec.paint);
      v.ownedRec = rec; v.owned = true; v.inGarage = true;
      v.ctrl.handbrake = true;
      it.cars.push(v);
    }
  }

  // ------------------------------------------------------------ per frame
  update(dt) {
    if (!this.interior) { this.updateOutside(dt); return; }
    const it = this.interior, P = G.player, pc = P.char, v = pc.vehicle;
    // auto-park
    if (this.park) {
      const pk = this.park, car = pk.v;
      pk.t += dt;
      const sp = Math.min(5, 1 + pk.t * 3);
      pk.s = Math.min((pk.s || 0) + sp * dt, pk.path.len);
      const { pts, L } = pk.path;
      let i = 1; while (i < L.length - 1 && L[i] < pk.s) i++;
      const a = pts[i - 1], b = pts[i], k = (pk.s - L[i - 1]) / Math.max(1e-3, L[i] - L[i - 1]);
      car.x = a[0] + (b[0] - a[0]) * k; car.z = a[1] + (b[1] - a[1]) * k;
      const want = Math.atan2(b[0] - a[0], b[1] - a[1]);
      car.yaw += angDiff(want, car.yaw) * Math.min(1, dt * 6);
      car.speed = sp; car.ctrl.steer = clamp(-angDiff(want, car.yaw) * 3, -1, 1);
      // cinematic camera from the corner
      const cam = G.camera;
      cam.position.set(it.ox + (car.x > it.ox ? -14 : 14), 3.6, it.oz + 11);
      cam.lookAt(car.x, 0.8, car.z);
      cam.updateMatrixWorld();
      P.cinematic = true;
      if (pk.s >= pk.path.len - 0.05) {
        car.speed = 0; car.ctrl.steer = 0;
        car.yaw = it.spots[pk.rec.spot].yaw;
        pk.rec.parking = false;
        it.cars.push(car);
        car.static = false; car.ctrl.handbrake = true;
        this.park = null;
        P.cinematic = false;
        if (pc.vehicle === car) P.beginExit();
        G.save.dirty();
      }
      return;
    }
    // inner roller door
    const nearExit = dist(it.exit.x, it.exit.z, pc.x, pc.z);
    it.innerOpen = clamp(it.innerOpen + (nearExit < 11 ? 1 : -1) * dt * 1.2, 0, 1);
    it.inner.scale.y = 1 - it.innerOpen * 0.92; it.inner.position.y = it.innerOpen * 3.7 * 0.92;
    it.innerCol.on = it.innerOpen < 0.8;
    if (pc.z > it.oz + it.D / 2 - 1.4 && it.innerOpen > 0.8 && !P.trans) { this.leave(v); return; }
    if (nearExit < 3.5 && !v) G.places.setPrompt('Walk through the door to leave', null);
    this.updateElevator(dt, it);
  }

  updateElevator(dt, it) {
    const E = it.elev, P = G.player, pc = P.char;
    const nearCall = dist(it.call.x, it.call.z, pc.x, pc.z) < 2.6 || (dist(it.ox, it.oz - it.D / 2 + 1, pc.x, pc.z) < 2.2);
    const inCabin = pc.z < it.oz - it.D / 2 + 0.2 && Math.abs(pc.x - it.ox) < 1.6;
    E.t += dt;
    const ind = (txt) => { if (E.ind !== txt) { E.ind = txt; redraw(it.indTex, txt); } };
    switch (E.state) {
      case 'closed':
        ind(String(E.cabinFloor + 1));
        if (nearCall && !pc.vehicle) G.places.setPrompt('Call the elevator', () => { E.state = 'arriving'; E.t = 0; E.from = E.cabinFloor; bus.emit('sound', 'ui'); });
        break;
      case 'arriving': {
        const travel = E.from === it.floor ? 1.2 : 1.2 + Math.abs(E.from - it.floor) * 0.7;
        const f = Math.round(E.from + (it.floor - E.from) * clamp(E.t / travel, 0, 1));
        ind((it.floor > E.from ? '▲' : it.floor < E.from ? '▼' : '') + (f + 1));
        if (E.t >= travel) { E.cabinFloor = it.floor; E.state = 'opening'; E.t = 0; bus.emit('sound', 'elevator'); }
        break;
      }
      case 'opening': E.door = Math.min(1, E.door + dt * 1.4); ind(String(it.floor + 1)); if (E.door >= 1) { E.state = 'open'; E.t = 0; } break;
      case 'open':
        if (inCabin && it.poi && it.poi.office) G.places.setPrompt('Choose a floor', () => G.offices.openElevator(it.poi.home, 'garage'));
        else if (inCabin && it.poi && it.poi.bonus) G.places.setPrompt('Ride up to the apartments', () => G.homes.openElevator(it.poi.home, 'garage'));
        else if (inCabin) G.places.setPrompt('Choose a floor', () => G.ui.openElevator(it.floor, FLOORS, (f) => { if (f === it.floor) return; E.target = f; E.state = 'closing'; E.t = 0; }));
        else if (E.t > 8 && !nearCall) { E.state = 'closing'; E.t = 0; E.target = null; }
        break;
      case 'closing': E.door = Math.max(0, E.door - dt * 1.4); if (E.door <= 0) { if (E.target === null || E.target === undefined || !inCabin) { E.state = 'closed'; } else { E.state = 'moving'; E.t = 0; E.from = it.floor; bus.emit('sound', 'door'); } } break;
      case 'moving': {
        const travel = 1.4 + Math.abs(E.target - E.from) * 0.6;
        const f = Math.round(E.from + (E.target - E.from) * clamp(E.t / travel, 0, 1));
        ind((E.target > E.from ? '▲' : '▼') + (f + 1));
        G.weapons.shake = Math.max(G.weapons.shake, 0.05);
        if (E.t >= travel) {
          this.loadFloor(E.target); E.cabinFloor = E.target; E.target = null;
          E.state = 'opening'; E.t = 0; bus.emit('sound', 'elevator');
          G.ui.toast(`Floor ${it.floor + 1}`);
        }
        break;
      }
    }
    it.doorL.position.x = it.ox - 0.75 - E.door * 1.45; it.doorR.position.x = it.ox + 0.75 + E.door * 1.45;
    it.doorCol.on = E.door < 0.7;
  }

  leave(v) {
    const it = this.interior, g = it.poi, P = G.player;
    const fx = Math.sin(g.yaw), fz = Math.cos(g.yaw);
    G.ui.fade();
    if (v) {
      it.cars = it.cars.filter((c) => c !== v);
      v.inGarage = false;
      if (v.ownedRec) v.ownedRec.out = true;
      v.x = g.doorX + fx * 3; v.z = g.doorZ + fz * 3; v.y = 0; v.yaw = g.yaw; v.vx = fx * 7; v.vz = fz * 7; v.ctrl.handbrake = false; v.static = false;
      G.save.dirty();
    } else {
      P.spawnAt(g.doorX + fx * 2.5, g.doorZ + fz * 2.5, g.yaw);
    }
    this.close();
    const d = this.doors.find((x) => x.g === g);
    if (d) { d.open = 1; d.forceOpen = 2; }
    bus.emit('leaveGarage', g);
  }

  // drop the interior without putting you anywhere (the apartment elevator moves you itself)
  close() {
    const it = this.interior, P = G.player;
    if (!it) return;
    for (const c of it.cars) G.vehicles.remove(c);
    it.cars = [];
    this.interior = null; P.interior = null; G.places.interior = null;
  }
}
