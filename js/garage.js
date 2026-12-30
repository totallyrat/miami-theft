// Garages: roller doors that open for you, drive-in auto parking, and a working elevator.
import * as THREE from './three.js';
import { G, clamp, dist, bus, angDiff, smooth, rand, escapeHtml } from './game.js';
import { GeoBuilder, F } from './models.js';
import { MAT } from './render.js';
import { VEH } from './vehicles.js';
import { OFFICE_TIERS } from './map.js';
import * as FN from './furniture.js';
import * as K from './inkit.js';
import { THEMES } from './elevator.js';
import { garageView, streetView, aim } from './portal.js';
import { MANSION } from './mansions.js';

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

// one design, another colour in every garage: the accent light, the walls, the floor
const LOOK = {
  basic: { acc: 0xffb52e, wall: 0xb9b3a8, dark: 0x4a4844, floor: [0x7c7973, 0x75726c], trim: 0x8a8f96, ceil: 0x8c887f, th: 'steel' },
  mid: { acc: 0x35c8ff, wall: 0xe3e8ec, dark: 0x26303c, floor: [0x525b66, 0x4c5560], trim: 0xc3cad2, ceil: 0x4a525c, th: 'steel' },
  lux: { acc: 0xffc56a, wall: 0x3a3436, dark: 0x1d1a1e, floor: [0x35323a, 0x2f2c34], trim: 0xd0a850, ceil: 0x2a272c, th: 'gold' },
};
const ACCS = [0xff4fa0, 0x2fd0e8, 0xff8a3c, 0x9a7bff, 0x4fe08a, 0xffd23f];
const lookOf = (g, style) => LOOK[style] || { acc: ACCS[(g ? g.index : 0) % ACCS.length], wall: 0xdfe0e2, dark: 0x2c2f38, floor: [0x5e646d, 0x585e67], trim: 0xb9c0c7, ceil: 0x545962, th: g && g.bonus ? 'marina' : 'steel' };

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
      m.position.set(g.doorX - fx * 3.2, 0.15, g.doorZ - fz * 3.2); // set back in its doorway
      m.rotation.y = g.yaw;
      m.receiveShadow = true;
      scene.add(m);
      this.doors.push({ g, mesh: m, open: 0, view: this.look(g, 3.36, 3.3) });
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
      this.doors.push({ g, mesh: m, open: 0, view: this.look(g, 2.4, 3.6) });
    }
  }
  // the inside you see from the street once the door is up
  look(g, back, h) {
    const m = garageView(8, h, lookOf(g, g.office || 'std').acc); m.position.set(g.doorX - Math.sin(g.yaw) * back, 0.15, g.doorZ - Math.cos(g.yaw) * back); m.rotation.y = g.yaw; aim(m); m.visible = false; this.scene.add(m); return m;
  }
  bonusFor(H) { return this.bonus.find((g) => g.home === H); }
  // where a stored car lives: the garage's name and its street door (Zamazama Car flies it out of there)
  homeOf(rec) {
    const loc = rec && rec.loc, main = G.places.myGarage();
    if (!loc) return { key: 'main', name: main.name || 'Your garage', icon: '🅿️', x: main.doorX, z: main.doorZ, yaw: main.yaw };
    if (loc.startsWith('base:') && G.bases) { const B = G.bases.list.find((b) => b.loc === loc); if (B) return { key: loc, name: B.name, icon: '⛁', x: B.x, z: B.z, yaw: 0 }; }
    if (loc.startsWith('man:')) return { key: loc, name: MANSION.name, icon: '⌂', x: G.mansions.bays[0].x, z: G.mansions.bays[0].z, yaw: G.mansions.bays[0].yaw };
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
      if (d.left && (near > 6 || d.open === 0)) d.left = false; // you've just come out: it only takes you back in once you've stepped away
      d.view.visible = d.open > 0.01;
      if (near > 60 && d.open === 0 && !(d.forceOpen > 0)) continue;
      const access = this.hasAccess(d.g);
      const want = access && near < 20 && P.state === 'alive' && !pc.floorRef ? 1 : d.forceOpen > 0 ? 1 : 0;
      if (d.forceOpen > 0) d.forceOpen -= dt;
      const prev = d.open;
      d.open = clamp(d.open + (want ? 1 : -1) * dt * 0.9, 0, 1);
      if ((prev === 0 && d.open > 0) || (prev === 1 && d.open < 1)) bus.emit('sound', 'gatemotor', d.g.doorX, d.g.doorZ);
      d.mesh.scale.y = 1 - d.open * 0.92;
      d.mesh.position.y = 0.15 + d.open * 3.6 * 0.92;
      if (!access) {
        if (near < 7 && d.g.bonus) G.places.setPrompt(d.g.office ? `🅿️ ${d.g.home.name} — the office tenant's garage` : `🅿️ ${d.g.home.name} residents' garage — buy an apartment in the lobby`, null);
        else if (near < 7) G.places.setPrompt(G.net && G.net.connected ? `${d.g.name} belongs to ${G.net.garageOwner(d.g.index) || 'someone else'}` : `${d.g.name} — not yours (yours is ${my.name})`, null);
        continue;
      }
      if (near > 9 || P.trans || d.left) continue;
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
    const b = K.begin(new GeoBuilder()), city = G.city;
    // office garages: basic = bare concrete and full of junk, mid = polished, lux = black and gold with marble
    const style = g && g.office ? g.office : 'std', T = style !== 'std' ? OFFICE_TIERS[style] : null, lux = style === 'lux', bare = style === 'basic', perFloor = T ? (T.floors > 1 ? SPOTS : T.spots) : SPOTS;
    const C = lookOf(g, style), E = THEMES[C.th], A = C.acc, PI = Math.PI, hw = W / 2, hd = D / 2, lights = [], spots = [];
    const col = (x0, z0, x1, z1, h, k = 'wall') => city.collider(ox + x0, oz + z0, ox + x1, oz + z1, h, k);
    for (const r of [[-hw, -hd, -1.5, -hd + 0.5], [1.5, -hd, hw, -hd + 0.5], [-hw, hd - 0.5, -4.2, hd], [4.2, hd - 0.5, hw, hd], [-hw, -hd, -hw + 0.5, hd], [hw - 0.5, -hd, hw, hd], [-1.9, -hd - 3.2, -1.5, -hd], [1.5, -hd - 3.2, 1.9, -hd], [-1.9, -hd - 3.6, 1.9, -hd - 3.2]]) col(...r, H);
    // bays: five down each side, nose to the wall, a wide aisle in the middle and a clear run from the door to the elevator
    const BX = [-18, -13, -8, 8, 13];
    for (let i = 0; i < 5; i++) for (const side of [-1, 1]) spots.push({ x: ox + BX[i], z: oz + side * 10.4, yaw: side < 0 ? PI : 0 });
    b.push(new THREE.Matrix4().makeTranslation(ox, 0, oz));
    const wall = (x, z, a, fn) => K.onWall(b, x, z, a, fn);
    // ---- the shell: panels on the walls with a lit line through them, a poured floor in big plates
    b.boxMM(-hw, -0.2, -hd, hw, 0, hd, C.floor[1]); K.checker(b, -hw + 0.5, -hd + 0.5, hw - 0.5, hd - 0.5, 2.5, C.floor[0], C.floor[1], lux ? F.STONE : 255, 0.006);
    b.boxMM(-hw, H, -hd, hw, H + 0.3, hd, C.ceil, bare ? F.STUCCO : 255, { bottom: true });
    const clad = (w, holes = []) => { // (inside onWall) dark plinth, ribbed panels, a light line
      const cut = (a, c) => holes.some(([p, q]) => c > p && a < q);
      for (let x = -w / 2, k = 0; x < w / 2 - 0.05; x += 1.25, k++) { const e = Math.min(w / 2, x + 1.25); if (cut(x + 0.02, e - 0.02)) continue; b.boxMM(x, 0, 0, e, 1.1, 0.06, C.dark, 255); b.boxMM(x, 1.1, 0.0, e, 1.16, 0.1, A, F.EMIT); if (bare) { b.boxMM(x + 0.015, 1.2, 0, e - 0.015, H, 0.04, K.shade(C.wall, 0.96 + (k % 3) * 0.03), F.STUCCO); continue; } FN.rbox(b, x + 0.02, 1.22, 0, e - 0.02, 3.5, 0.08, 0.03, K.shade(C.wall, k % 2 ? 0.96 : 1), lux ? F.STONE : 255); b.boxMM(x + 0.02, 3.56, 0, e - 0.02, H, 0.05, C.dark); if (lux) b.boxMM(x - 0.012, 1.2, 0, x + 0.012, 3.5, 0.09, C.trim, F.METAL); }
    };
    b.boxMM(-hw, 0, -hd, -1.5, H, -hd + 0.5, C.wall); b.boxMM(1.5, 0, -hd, hw, H, -hd + 0.5, C.wall); b.boxMM(-1.5, 2.95, -hd, 1.5, H, -hd + 0.5, C.dark, 255, { bottom: true }); b.boxMM(-hw, 0, hd - 0.5, -4.2, H, hd, C.wall); b.boxMM(4.2, 0, hd - 0.5, hw, H, hd, C.wall); b.boxMM(-4.2, 3.7, hd - 0.5, 4.2, H, hd, C.dark, 255, { bottom: true }); b.boxMM(-hw, 0, -hd, -hw + 0.5, H, hd, C.wall); b.boxMM(hw - 0.5, 0, -hd, hw, H, hd, C.wall);
    wall(-hw + 0.5, 0, PI / 2, () => clad(D - 1)); wall(hw - 0.5, 0, -PI / 2, () => clad(D - 1)); wall(0, -hd + 0.5, 0, () => clad(W - 1, [[-2.4, 2.4]])); wall(0, hd - 0.5, PI, () => clad(W - 1, [[-4.9, 4.9]]));
    // ---- the ceiling: a honeycomb of light over the aisle, a light over every bay, ducts and sprinkler pipes
    const hex = (cx, cz, r, c = 0xf4f8ff) => { for (let k = 0; k < 6; k++) { const a = k * PI / 3, e = a + PI / 3, p = (q, s) => [cx + Math.cos(q) * s, H - 0.24, cz + Math.sin(q) * s]; b.quad(p(a, r - 0.05), p(a, r + 0.05), p(e, r + 0.05), p(e, r - 0.05), c, F.EMIT); b.quad(...[p(a, r - 0.07), p(e, r - 0.07), p(e, r + 0.07), p(a, r + 0.07)].map((v) => [v[0], v[1] + 0.05, v[2]]), 0x22242a); } };
    if (bare) for (const x of [-15, -5, 5, 15]) K.tube(b, x, H, 0, 4, 'x', 0xfff4dc); else { const r = 1.35, dx = r * 1.5, dz = r * Math.sqrt(3); for (let i = -10; i <= 10; i++) for (let k = -1; k <= 1; k++) { if ((i * 7 + k * 5 + 60) % 6 === 0) continue; const z = k * dz + (i % 2 ? dz / 2 : 0); if (Math.abs(z) < 4.2) hex(i * dx * 0.97, z, r, (i + k * 3 + 30) % 5 ? 0xf6f9ff : A); } }
    for (const [x, z] of [[-15, 0], [-5, 0], [5, 0], [15, 0], [-13, -9.5], [-13, 9.5], [11, -9.5], [11, 9.5]]) lights.push(ox + x, H - 0.5, oz + z);
    for (const s of [-1, 1]) { K.duct(b, 'x', -hw + 0.6, hw - 0.6, H - 0.42, s * 6.2, 0.7, 0.4, bare ? 0xa8adb2 : C.dark); K.pipe(b, 'x', -hw + 0.6, hw - 0.6, H - 0.2, s * 7.1, 0.05, 0xc2412f); K.pipe(b, 'x', -hw + 0.6, hw - 0.6, H - 0.18, s * 7.35, 0.035, C.trim); }
    // ---- the aisle: a coloured lane with chevrons, lines round the bays, numbers on the floor
    K.floor(b, -hw + 1.2, -2.5, hw - 1.2, 2.5, 0.02, K.shade(C.dark, 1.15), 255); for (const s of [-1, 1]) K.floor(b, -hw + 1.2, s * 2.5 - 0.06, hw - 1.2, s * 2.5 + 0.06, 0.034, A); K.floor(b, -2.5, 2.5, 2.5, hd - 0.5, 0.02, K.shade(C.dark, 1.15)); K.floor(b, -1.6, -hd + 0.5, 1.6, -2.5, 0.02, K.shade(C.dark, 1.15)); for (const s of [-1, 1]) { K.floor(b, s * 1.6 - 0.05, -hd + 0.5, s * 1.6 + 0.05, -2.5, 0.034, A); K.floor(b, s * 2.5 - 0.05, 2.5, s * 2.5 + 0.05, hd - 0.5, 0.034, A); }
    for (const x of [-16, -11, -6, 6, 11, 16]) for (let q = 0; q < 2; q++) { const s = x < 0 ? -1 : 1, X = x + q * s * 0.7; for (const e of [-1, 1]) { const P4 = [[X, 0.04, 0], [X + s * 0.35, 0.04, 0], [X - s * 0.35, 0.04, e * 0.9], [X - s * 0.7, 0.04, e * 0.9]]; b.quad(...(s * e > 0 ? P4.slice().reverse() : P4), q ? K.shade(A, 0.6) : A); } }
    spots.forEach((s, n) => {
      const x = s.x - ox, sd = n % 2 ? 1 : -1, z = sd * 10.4;
      for (const e of [-1, 1]) K.floor(b, x + e * 2.42 - 0.045, sd > 0 ? 7.2 : -14.2, x + e * 2.42 + 0.045, sd > 0 ? 14.2 : -7.2, 0.034, 0xf4f6f8); K.floor(b, x - 1.7, sd > 0 ? 7.2 : -8.2, x + 1.7, sd > 0 ? 8.2 : -7.2, 0.03, K.shade(A, 0.55)); FN.at(b, x, 0.045, sd * 7.7, 0, () => { b.push(new THREE.Matrix4().makeRotationX(-PI / 2)); b.push(new THREE.Matrix4().makeRotationZ(sd > 0 ? PI : 0)); K.word(b, String(n + 1).padStart(2, '0'), 0, -0.32, 0, 1.4, 0.64, 0xffffff, false); b.pop(); b.pop(); });
      wall(x, sd * (hd - 0.5), sd > 0 ? PI : 0, () => { if (n >= perFloor) return; FN.rbox(b, -1.9, 1.35, 0.06, 1.9, 3.3, 0.14, 0.05, C.dark); b.boxMM(-1.78, 1.47, 0.14, 1.78, 3.18, 0.15, lux ? 0x3a3034 : bare ? 0x6a665f : 0x39404c, lux ? F.STONE : 255); for (const y of [1.4, 3.22]) b.boxMM(-1.8, y, 0.14, 1.8, y + 0.04, 0.16, A, F.EMIT); K.word(b, String(n + 1).padStart(2, '0'), -1.2, 2.55, 0.155, 0.8, 0.45, A, true); FN.rbox(b, -1.2, 0.02, 0.62, 1.2, 0.16, 0.8, 0.04, 0x17181c, F.RUBBER); for (const e of [-0.8, 0, 0.8]) b.boxMM(e - 0.14, 0.03, 0.6, e + 0.14, 0.165, 0.82, 0xf2c14e); });
      if (n < perFloor) { b.boxMM(x - 1.5, H - 0.16, z - 1.6, x + 1.5, H - 0.1, z - 1.5, 0xfff6e6, F.EMIT, { bottom: true }); b.boxMM(x - 1.5, H - 0.16, z + 1.5, x + 1.5, H - 0.1, z + 1.6, 0xfff6e6, F.EMIT, { bottom: true }); return; }
      K.pallet(b, x - 1.2, z + sd * 1.5, 0.1, n % 3); K.pallet(b, x + 1.0, z + sd * 1.2, -0.2, (n + 1) % 4); K.crate(b, x + 1.2, 0, z - sd * 1.4, 0.3, 1.1, 0.8, 0.9, 0x8a6a48); K.barrel(b, x - 1.5, z - sd * 1.0, 0x2a5a9a); K.barrel(b, x - 0.8, z - sd * 1.4, 0xb8482a); col(x - 2.1, z - 2.2, x + 2.1, z + 2.4, 1.3); // storage
    });
    for (const x of [-15.5, -10.5, 10.5]) for (const s of [-1, 1]) { K.wallColumn(b, x, s * 6.7, H, 0.62, A, (x < -12 ? 'A' : x < 0 ? 'B' : 'C') + (s < 0 ? 1 : 2)); col(x - 0.32, s * 6.7 - 0.32, x + 0.32, s * 6.7 + 0.32, H, 'pole'); }
    // ---- the workshop (front right) and the lounge (back right)
    { const wx = 18.4; K.floor(b, 15.7, 7.2, hw - 0.5, hd - 0.5, 0.011, K.shade(C.dark, 1.3)); K.border(b, 15.7, 7.2, hw - 0.5, hd - 0.5, 0.09, A, 255, 0.015); wall(hw - 0.5, 10.8, -PI / 2, () => { FN.rbox(b, -2.6, 0.86, 0.06, 2.6, 0.95, 0.85, 0.02, 0x9a6a40, F.WOOD); for (let k = 0; k < 4; k++) { FN.rbox(b, -2.5 + k * 1.27, 0.05, 0.08, -1.32 + k * 1.27, 0.86, 0.78, 0.03, A); for (let q = 0; q < 4; q++) { b.boxMM(-2.42 + k * 1.27, 0.12 + q * 0.18, 0.78, -1.4 + k * 1.27, 0.27 + q * 0.18, 0.8, K.shade(A, 0.8), F.METAL); b.boxMM(-2.15 + k * 1.27, 0.21 + q * 0.18, 0.8, -1.67 + k * 1.27, 0.23 + q * 0.18, 0.825, 0xd8dce0, F.METAL); } } b.boxMM(-2.6, 1.25, 0.08, 2.6, 2.7, 0.12, 0x2a2c33); for (let k = 0; k < 17; k++) { const h = 0.22 + ((k * 5) % 6) * 0.09, x = -2.4 + k * 0.3; b.boxMM(x - 0.02, 2.5 - h, 0.12, x + 0.02, 2.5, 0.16, 0xc3c8ce, F.METAL); if (k % 3) b.cyl(x, 2.5 - h, 0.12, 0.055, 0.035, 12, 0xc3c8ce, F.METAL, 'z'); else b.boxMM(x - 0.07, 2.42, 0.12, x + 0.07, 2.52, 0.17, 0xd23a2a); } FN.rbox(b, 1.4, 0.95, 0.3, 1.75, 1.18, 0.6, 0.03, 0x2a5aa8, F.METAL); }); col(hw - 1.4, 8.1, hw - 0.5, 13.5, 1);
      wall(wx - 0.6, hd - 0.5, PI, () => { for (const y of [0.35, 1.25, 2.15]) { b.boxMM(-1.7, y - 0.06, 0.1, 1.7, y, 0.75, 0x8a9096, F.METAL); for (let k = 0; k < 5; k++) { b.cyl(-1.65 + k * 0.68, y + 0.34, 0.42, 0.34, 0.26, 22, 0x17181c, F.RUBBER, 'x'); b.cyl(-1.66 + k * 0.68, y + 0.34, 0.42, 0.2, 0.28, 16, k % 2 ? 0xc3c8ce : A, F.METAL, 'x'); } } for (const s of [-1, 1]) for (const z of [0.12, 0.7]) b.boxMM(s * 1.72 - 0.03, 0, z - 0.03, s * 1.72 + 0.03, 2.9, z + 0.03, 0x3a3f46, F.METAL); }); col(15.9, hd - 1.4, 19.7, hd - 0.5, 2.9);
      for (const s of [-1, 1]) { FN.rbox(b, 18.0 + s * 1.3 - 0.13, 0, 9.4, 18.0 + s * 1.3 + 0.13, 3.0, 9.7, 0.04, A, F.METAL); b.boxMM(18.0 + s * 1.3 - 0.35, 0, 9.2, 18.0 + s * 1.3 + 0.35, 0.05, 9.9, 0x3a3f46, F.METAL); b.boxMM(18.0 + s * 0.75 - 0.5, 0.16, 9.48, 18.0 + s * 0.75 + 0.5, 0.26, 9.62, 0x3a3f46, F.METAL); col(18.0 + s * 1.3 - 0.2, 9.3, 18.0 + s * 1.3 + 0.2, 9.8, 3); } }
    { const lx = 18.6, lz = -10.8; FN.rug(b, lx, 0.012, lz, 0, 5, 5.6, A, lux ? 0x4a3a30 : 0x3a3f4a); wall(hw - 0.5, lz, -PI / 2, () => FN.sofa(b, 0, 0, 0.62, 0, { w: 3.6, d: 0.95, col: lux ? 0x8a5a3a : 0x353a46, pillow: A })); col(hw - 1.6, lz - 1.9, hw - 0.5, lz + 1.9, 0.6); FN.table(b, lx + 0.4, 0, lz, 0, { w: 0.8, d: 1.5, h: 0.4, col: 0x6a4630 }); wall(lx - 0.4, -hd + 0.5, 0, () => { FN.rbox(b, -1.9, 0, 0.06, -1.0, 2.0, 0.85, 0.05, A); b.boxMM(-1.8, 0.75, 0.85, -1.25, 1.85, 0.86, 0x101820); for (let r = 0; r < 4; r++) for (let k = 0; k < 3; k++) b.cyl(-1.7 + k * 0.17, 0.84 + r * 0.25, 0.87, 0.045, 0.16, 10, [0xff5a5a, 0x3ddc84, 0xffd23f, 0x4aa8ff][(r + k) % 4], F.EMIT); b.boxMM(-1.18, 1.1, 0.85, -1.06, 1.5, 0.87, 0x2a2c33); FN.rbox(b, -0.6, 1.5, 0.06, 1.6, 2.85, 0.14, 0.03, 0x15161b, F.METAL); K.monitor(b, 0.5, 2.17, 0.14, 2.05, 1.2, 5); }); col(16.0, -hd + 0.5, 17.4, -hd + 1.4, 2); FN.plant(b, hw - 1.1, 0, -hd + 1.2, { kind: 2, h: 2.1, pot: C.dark }); }
    // ---- the elevator lobby: a lit portal round the doors, panels, a cabin in the building's own colours
    wall(0, -hd + 0.5, 0, () => { for (const s of [-1, 1]) { FN.rbox(b, s * 1.95 - 0.45, 0, 0, s * 1.95 + 0.45, 3.5, 0.22, 0.05, lux ? 0xf0e8da : C.dark, lux ? F.STONE : 255); b.boxMM(s * 1.53 - 0.025, 0.1, 0.22, s * 1.53 + 0.025, 2.95, 0.235, A, F.EMIT); } FN.rbox(b, -2.4, 2.95, 0, 2.4, 3.95, 0.22, 0.05, lux ? 0xf0e8da : C.dark, lux ? F.STONE : 255); b.boxMM(-1.55, 2.95, 0.22, 1.55, 3.0, 0.235, A, F.EMIT); FN.rbox(b, 1.83, 1.05, 0.22, 2.07, 1.5, 0.26, 0.02, C.trim, F.METAL); for (const y of [1.18, 1.36]) b.cyl(1.95, y, 0.26, 0.05, 0.015, 16, A, F.EMIT, 'z'); });
    { const z0 = -hd - 3.2, z1 = -hd; K.checker(b, -1.5, z0, 1.5, z1 + 0.5, 0.5, E.a, K.shade(E.a, 0.93), F.STONE, 0.012); K.border(b, -1.4, z0 + 0.1, 1.4, z1 + 0.3, 0.09, E.b, F.STONE, 0.016); b.boxMM(-1.9, 0, z0, -1.5, 2.95, z1, E.wall); b.boxMM(1.5, 0, z0, 1.9, 2.95, z1, E.wall); b.boxMM(-1.9, 0, z0 - 0.4, 1.9, 2.95, z0, E.wall); b.boxMM(-1.5, 2.95, z0, 1.5, 3.0, z1 + 0.5, 0xf6efe2, 255, { bottom: true }); K.border(b, -1.1, z0 + 0.4, 1.1, z1 - 0.4, 0.14, E.glow, F.EMIT, 2.94); for (let k = 0; k < 44; k++) { const a = k / 44 * PI * 2, e = (k + 1) / 44 * PI * 2, q = (h, r) => [Math.cos(h) * r, 2.93, (z0 + z1) / 2 + Math.sin(h) * r]; b.quad(q(a, 0.5), q(a, 0.62), q(e, 0.62), q(e, 0.5), E.glow, F.EMIT); }
      const side = (w, n) => { for (let k = 0; k < n; k++) { const x0 = -w / 2 + k * w / n + 0.03, x1 = x0 + w / n - 0.06; FN.rbox(b, x0, 0.14, 0, x1, 0.92, 0.05, 0.025, E.wood, F.CLOTH); FN.rbox(b, x0, 1.12, 0, x1, 2.8, 0.03, 0.02, K.shade(E.wall, 1.06)); b.boxMM(x0 - 0.045, 0, 0, x0 - 0.015, 2.95, 0.06, E.trim, F.METAL); } b.cyl(-w / 2 + 0.1, 1.02, 0.1, 0.026, w - 0.2, 12, E.trim, F.METAL, 'x'); }; wall(-1.5, z1 - 1.6, PI / 2, () => side(3.1, 3)); wall(1.5, z1 - 1.6, -PI / 2, () => side(3.1, 3)); wall(0, z0, 0, () => side(2.9, 3)); lights.push(ox, 2.5, oz + z0 + 1.6); }
    if (lux) { FN.rbox(b, -1.2, 0.01, -1.2, 1.2, 0.012, 1.2, 0.001, C.trim); for (const [r, c, f] of [[2.35, C.trim, F.METAL], [2.2, 0x1d1a1e, F.STONE], [1.7, 0x4a4148, F.STONE]]) K.disc(b, 0, 0.012 + (2.4 - r) * 0.01, 0, r, c, f, 56); wall(-6, -hd + 0.5, 0, () => { FN.rbox(b, -2.2, 0.2, 0.06, -0.2, 3.6, 0.2, 0.03, 0xf0e8da, F.STONE); }); }
    if (bare) for (let k = 0; k < 9; k++) K.disc(b, -19 + ((k * 37) % 38), 0.0125, -5 + ((k * 23) % 11), 0.4 + (k % 4) * 0.2, 0x4c4a46, 255, 18);
    K.onWall(b, 0, hd - 0.5, PI, () => { K.exitSign(b, 3.85, 'EXIT', 1.3); for (const s of [-1, 1]) { FN.rbox(b, s * 4.45 - 0.25, 0, 0, s * 4.45 + 0.25, 3.75, 0.2, 0.04, C.dark); for (let y = 0.1; y < 1.4; y += 0.42) b.boxMM(s * 4.45 - 0.255, y, 0, s * 4.45 + 0.255, y + 0.21, 0.205, 0xf2c14e); } K.extinguisher(b, 5.4); K.panelBox(b, -5.6, 1.2); });
    // ---- beyond the door: a short ramp up to the street
    { const z0 = hd - 0.02, z1 = hd + 7, up = 1.0, x = 4.2, h = 3.7, q = (z) => (z - z0) / (z1 - z0) * up;
      b.quad([-x, 0, z0], [-x, up, z1], [x, up, z1], [x, 0, z0], C.floor[1]); b.quad([-x, h, z1 - 7 + 0.02], [x, h, z0], [x, h + up, z1], [-x, h + up, z1], C.ceil);
      for (const s of [-1, 1]) { const W4 = (y0, y1, c, f, e = 0) => { const P4 = [[s * (x - e), y0, z0], [s * (x - e), y0 + up, z1], [s * (x - e), y1 + up, z1], [s * (x - e), y1, z0]]; b.quad(...(s > 0 ? P4 : P4.reverse()), c, f); }; W4(0, 1.1, C.dark, 255); W4(1.1, 1.17, A, F.EMIT, 0.01); W4(1.17, h, C.wall, bare ? F.STUCCO : 255); }
      for (let k = 0; k < 6; k++) { const z = z0 + 0.8 + k * 1.05, y = q(z) + 0.012, y1 = q(z + 0.4) + 0.012; b.quad([-0.9, y + 0.03, z + 0.22], [0, y1 + 0.03, z + 0.62], [0, y1, z + 0.4], [-0.9, y, z], A); b.quad([0, y1 + 0.03, z + 0.62], [0.9, y + 0.03, z + 0.22], [0.9, y, z], [0, y1, z + 0.4], A); }
      for (const z of [z0 + 1.8, z0 + 4.8]) b.boxMM(-1.6, h + q(z) - 0.12, z - 0.09, 1.6, h + q(z) - 0.06, z + 0.09, 0xfff6e6, F.EMIT, { bottom: true }); }
    b.pop();
    const out = streetView(8.4, 3.7); out.position.set(ox, 1.0, oz + hd + 7); out.rotation.y = PI; aim(out); this.scene.add(out);
    const mesh = K.finish(this.scene, b, { show: true });
    // dynamic bits: elevator doors, inner roller door, floor + name signs
    const pb = new GeoBuilder(); pb.box(0, 0, 0, 1.5, 2.95, 0.1, lux ? 0xc9a75a : 0xaab1b8, F.METAL); for (let k = 0; k < 5; k++) pb.box(-0.5 + k * 0.25, 0.12, 0.052, 0.02, 2.7, 0.008, lux ? 0x9a7c3a : 0x868d95); pb.box(0, 1.36, 0.055, 1.5, 0.06, 0.012, A, F.EMIT);
    const pg = pb.build();
    const doorL = new THREE.Mesh(pg, MAT.lite), doorR = new THREE.Mesh(pg, MAT.lite);
    doorL.position.set(ox - 0.75, 0, oz - D / 2 + 0.2); doorR.position.set(ox + 0.75, 0, oz - D / 2 + 0.2);
    const ib = new GeoBuilder(); ib.box(0, 0, 0, 8.4, 3.7, 0.12, 0x9aa0a6, F.METAL); for (let y = 0.25; y < 3.7; y += 0.3) ib.box(0, y, -0.07, 8.4, 0.05, 0.02, 0x6a6f74);
    const inner = new THREE.Mesh(ib.build(), MAT.lite);
    inner.position.set(ox, 0, oz + D / 2 - 0.3);
    const css = '#' + A.toString(16).padStart(6, '0');
    const floorTex = labelTexture(256, 256, (x, c, f = 0) => { x.fillStyle = '#17181d'; x.fillRect(0, 0, 256, 256); x.fillStyle = css; x.fillRect(0, 0, 256, 10); x.fillRect(0, 246, 256, 10); x.font = '700 180px Oswald, "Arial Narrow", Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(f + 1), 128, 150); x.font = '600 34px Oswald, "Arial Narrow", Arial'; x.fillStyle = '#ffffff'; x.fillText('FLOOR', 128, 42); });
    const floorSign = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 2.0), new THREE.MeshBasicMaterial({ map: floorTex }));
    floorSign.position.set(ox - W / 2 + 0.6, 2.36, oz); floorSign.rotation.y = Math.PI / 2;
    const indTex = labelTexture(128, 64, (x, c, txt = '1') => { x.fillStyle = '#050505'; x.fillRect(0, 0, 128, 64); x.fillStyle = '#ffd08a'; x.font = '700 48px Oswald, "Arial Narrow", Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, 64, 34); });
    const ind = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.45), new THREE.MeshBasicMaterial({ map: indTex }));
    ind.position.set(ox, 3.45, oz - D / 2 + 0.735);
    const name = (G.save.data.name || 'YOUR').toUpperCase();
    const label = g && g.bonus ? `${g.home.name.toUpperCase()} · P` : `${name}'S GARAGE`;
    const nameTex = labelTexture(1024, 128, (x) => { x.fillStyle = '#17181d'; x.fillRect(0, 0, 1024, 128); x.fillStyle = css; x.fillRect(0, 0, 1024, 6); x.fillRect(0, 122, 1024, 6); let s = 78; do { x.font = `600 ${s}px Oswald, "Arial Narrow", Arial`; s -= 4; } while (x.measureText(label).width > 960); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#ffffff'; x.fillText(label, 512, 68); });
    const nameSign = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 0.8), new THREE.MeshBasicMaterial({ map: nameTex }));
    nameSign.position.set(ox + 6.2, 3.95, oz - D / 2 + 0.62);
    for (const m of [doorL, doorR, inner, floorSign, ind, nameSign]) this.scene.add(m);
    const doorCol = city.collider(ox - 1.5, oz - D / 2 + 0.1, ox + 1.5, oz - D / 2 + 0.35, 3, 'wall');
    const innerCol = city.collider(ox - 4.2, oz + D / 2 - 0.4, ox + 4.2, oz + D / 2 - 0.2, 4, 'wall');
    const it = {
      idx, ox, oz, W, D, spots, mesh, lights, cars: [], floor: 0,
      loc: g && g.loc, floors: T ? T.floors : g && g.bonus ? 1 : FLOORS, name: g && g.bonus ? '🅿️ ' + g.home.name : '🅿️ Garage',
      exit: { x: ox, z: oz + D / 2 - 2 }, call: { x: ox, z: oz - D / 2 + 2 }, mood: { sky: lux ? 0xffe6c4 : 0xe4ecf6, amb: 1.05, lamp: bare ? 0xffe0b0 : lux ? 0xffd9a0 : 0xf2f4ff, pow: 1.5, tint: [1, 1, 1] },
      doorL, doorR, inner, innerOpen: 0, floorTex, indTex, doorCol, innerCol,
      elev: { door: 0 },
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
    it.elev.door = 0;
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
      cam.position.set(it.ox + (car.x > it.ox ? -3.4 : 3.4), 3.0, it.oz + (this.interior.spots[pk.rec.spot].z > it.oz ? -5.5 : 5.5));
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

  // the elevator is always there: the doors open as you walk up, the button is right at them
  updateElevator(dt, it) {
    const E = it.elev, pc = G.player.char, d = dist(it.ox, it.oz - it.D / 2 + 0.6, pc.x, pc.z), near = d < 4.6 && !pc.vehicle, was = E.door, txt = String(it.floor + 1);
    if (E.ind !== txt) { E.ind = txt; redraw(it.indTex, txt); }
    E.door = clamp(E.door + (near ? 1 : -1) * dt * 3.2, 0, 1);
    if (!was && E.door) bus.emit('sound', 'gatemotor', it.ox, it.oz - it.D / 2);
    const k = E.door * E.door * (3 - 2 * E.door);
    it.doorL.position.x = it.ox - 0.75 - k * 1.45; it.doorR.position.x = it.ox + 0.75 + k * 1.45;
    it.doorCol.on = E.door < 0.7;
    if (!near || d > 3.4) return;
    const g = it.poi;
    if (g && g.office) G.places.setPrompt('Elevator', () => G.offices.openElevator(g.home, 'garage'), [it.ox, it.oz - it.D / 2]);
    else if (g && g.bonus) G.places.setPrompt('Elevator', () => G.homes.openElevator(g.home, 'garage'), [it.ox, it.oz - it.D / 2]);
    else G.places.setPrompt('Elevator', () => G.ui.openElevator(it.floor, FLOORS, (f) => {
      if (f === it.floor || this.interior !== it) return;
      this.loadFloor(f); G.player.spawnAt(it.call.x, it.call.z, 0); G.ui.toast(`Floor ${f + 1}`);
    }), [it.ox, it.oz - it.D / 2]);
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
      P.spawnAt(g.doorX + fx * 1.2, g.doorZ + fz * 1.2, g.yaw);
    }
    this.close();
    const d = this.doors.find((x) => x.g === g);
    if (d) { d.open = 1; d.forceOpen = 2; d.left = true; }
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
