// Doors that open by themselves: regular hinged ones and glass sliders on shops, banks and lobbies, steel ones
// underground, and the big gates at the bunkers. Each has a collider that goes away when it's open. A locked door stays shut from the outside, but it
// always lets you out.
import * as THREE from './three.js';
import { G, bus } from './game.js';
import { GeoBuilder, F } from './models.js';
import { MAT } from './render.js';

const STY = {
  glass: { fr: 0x2a2c34, r: 2.6, sp: 2.6 }, bronze: { fr: 0x6a4f2c, r: 2.6, sp: 2.4 }, white: { fr: 0xe9ebee, r: 2.6, sp: 2.6 },
  steel: { fr: 0x5a616c, r: 3.0, sp: 2.4 }, blast: { fr: 0x3f4550, r: 4.2, sp: 1.3 }, gate: { fr: 0x8a9099, r: 13, sp: 0.55 }, villa: { fr: 0x4a3a2c, r: 13, sp: 0.62 },
};
// one leaf, from x = 0 to x = w, facing +z
function leafGeo(kind, w, h, side) {
  const b = new GeoBuilder(), s = STY[kind], c = s.fr, bx = (x0, y0, z0, x1, y1, z1, col, f) => b.boxMM(x0, y0, z0, x1, y1, z1, col, f, { bottom: true });
  if (kind === 'gate') { // a steel gate that rolls sideways: frame, bars, a hazard rail
    for (const y of [0.18, 1.35, h - 0.12]) bx(0, y, -0.05, w, y + 0.12, 0.05, c, F.METAL);
    for (let x = 0.02; x < w; x += 0.24) bx(x, 0.18, -0.025, x + 0.05, h + 0.12, 0.025, 0x3a3f48, F.METAL);
    for (const x of [0, w - 0.12]) bx(x, 0.1, -0.07, x + 0.12, h, 0.07, c, F.METAL);
    for (let x = 0; x < w - 0.05; x += 0.5) bx(x, 0.95, -0.06, Math.min(w, x + 0.5), 1.15, 0.06, (x * 2) % 2 ? 0x16151a : 0xf2b51d);
    for (let x = 0.4; x < w; x += 2.2) b.cyl(x, 0.12, -0.06, 0.12, 0.12, 12, 0x1a1a1e, F.RUBBER, 'z');
  } else if (kind === 'villa') { // a mansion's gate: bronze bars with a gold sun where the leaves meet, rolls aside like the other
    for (const y of [0.12, h * 0.42, h - 0.1]) bx(0, y, -0.045, w, y + 0.1, 0.045, c, F.METAL); for (const x of [0, w - 0.1]) bx(x, 0.05, -0.05, x + 0.1, h, 0.05, c, F.METAL);
    for (let x = 0.2; x < w - 0.1; x += 0.15) { bx(x, 0.2, -0.014, x + 0.028, h + 0.1, 0.014, c, F.METAL); b.cyl(x + 0.014, h + 0.1, 0, 0.026, 0.09, 6, 0xc9a75a, F.METAL, 'y', 0.002); }
    const sx = side > 0 ? 0.05 : w - 0.05, hy = h * 0.68; for (const z of [0.05, -0.07]) for (let k = 0; k < 8; k++) { const a = (k + 0.5) / 8 * Math.PI, u = (r, q) => [sx + side * Math.sin(q) * r, hy + Math.cos(q) * r, z + (z > 0 ? 0.02 : 0)], p = u(0.3, a - 0.14), q = u(0.62, a), r = u(0.3, a + 0.14); b.tri(p, r, q, 0xc9a75a, F.METAL); b.tri(p, q, r, 0xc9a75a, F.METAL); }
  } else if (kind === 'blast') {
    bx(0, 0, -0.14, w, h, 0.14, c, F.METAL);
    for (const z of [0.14, -0.17]) { for (const [y0, y1] of [[0.25, h * 0.32], [h * 0.38, h * 0.62], [h * 0.68, h - 0.25]]) bx(0.22, y0, z, w - 0.18, y1, z + 0.03, 0x555c68, F.METAL); for (let k = 0; k < 6; k++) bx(side > 0 ? 0 : w - 0.14, k * h / 6, z, side > 0 ? 0.14 : w, (k + 1) * h / 6, z + 0.035, k % 2 ? 0x16151a : 0xf2b51d); }
  } else if (kind === 'steel') {
    bx(0, 0, -0.05, w, h, 0.05, c, F.METAL); for (const z of [0.05, -0.065]) { bx(0.1, 0.2, z, w - 0.1, 0.9, z + 0.015, 0x6b7380, F.METAL); bx(w * 0.25, 1.15, z, w * 0.75, h - 0.35, z + 0.015, 0x9fd8ff, F.GLASS); bx(0, 1.0, z, w, 1.05, z + 0.018, 0xffa04a, F.EMIT); }
  } else {
    const t = 0.07; bx(0, 0, -0.03, w, 0.16, 0.03, c, F.METAL); bx(0, h - 0.09, -0.03, w, h, 0.03, c, F.METAL); bx(0, 0.16, -0.03, t, h - 0.09, 0.03, c, F.METAL); bx(w - t, 0.16, -0.03, w, h - 0.09, 0.03, c, F.METAL);
    bx(t, 0.16, -0.008, w - t, h - 0.09, 0.008, 0xbfe6ff, F.GLASS); const hx = side > 0 ? 0.12 : w - 0.15; for (const z of [0.03, -0.06]) bx(hx, 0.9, z, hx + 0.03, 1.45, z + 0.03, 0xd8dce2, F.METAL);
  }
  return b.build();
}

// everybody but you within r metres of a door (charsNear itself is only a rough first pick)
const folk = (d, r) => G.npc.charsNear(d.x, d.z, r + d.w / 2).filter((c) => { if (c.isPlayer) return false; const x = c.x - d.x, z = c.z - d.z; return Math.abs(x * d.fx + z * d.fz) < r && Math.abs(x * d.sx + z * d.sz) < d.w / 2 + 0.4; });
const near2 = (d, x, z) => (x - d.x) ** 2 + (z - d.z) ** 2 < 16;

export class Doors {
  constructor(scene) { this.scene = scene; this.list = []; this.geos = new Map(); this.out = { x: 0, z: 0 }; }
  // o: x, z, y, yaw (which way is out), w, h, kind, one (a single leaf), zone (only exists while you're in this interior),
  // swing (hinged: it opens away from whoever comes through), allow() who it opens for, stay() stands open, locked() text or false, hidden() not there at all
  add(o) {
    const d = Object.assign({ y: 0, yaw: 0, w: 2, h: 2.4, kind: 'glass', k: 0, on: true, zone: null }, o), S = STY[d.kind], n = d.one ? 1 : 2, lw = d.w / n;
    d.reach = o.reach || S.r; d.sp = o.sp || S.sp; d.fx = Math.sin(d.yaw); d.fz = Math.cos(d.yaw); d.sx = d.fz; d.sz = -d.fx;
    d.leaves = [];
    for (let i = 0; i < n; i++) {
      const side = n === 1 ? 1 : i ? 1 : -1, key = `${d.kind}:${lw.toFixed(2)}:${d.h}:${side}`;
      if (!this.geos.has(key)) this.geos.set(key, leafGeo(d.kind, lw, d.h, side));
      const m = new THREE.Mesh(this.geos.get(key), MAT.lite); m.rotation.y = d.yaw; m.visible = false; m.castShadow = d.kind === 'gate' || d.kind === 'villa';
      this.scene.add(m); d.leaves.push({ m, lw, right: n === 2 && i === 1, off: n === 1 ? -d.w / 2 : i ? 0 : -lw, dir: side, travel: lw * (d.kind === 'gate' || d.kind === 'villa' ? 1 : 0.92) });
    }
    d.cols = [];
    const N = Math.abs(d.sx * d.sz) < 0.02 ? 1 : Math.ceil(d.w / 0.5), ht = d.y + d.h;
    for (let i = 0; i < N; i++) {
      const a = (i / N - 0.5) * d.w, c = ((i + 1) / N - 0.5) * d.w, t = 0.09, x0 = d.x + d.sx * a, x1 = d.x + d.sx * c, z0 = d.z + d.sz * a, z1 = d.z + d.sz * c;
      d.cols.push(G.city.collider(Math.min(x0, x1) - t, Math.min(z0, z1) - t, Math.max(x0, x1) + t, Math.max(z0, z1) + t, ht, 'wall', d.y - 1));
    }
    this.place(d); this.list.push(d);
    return d;
  }
  remove(d) { const i = this.list.indexOf(d); if (i < 0) return; this.list.splice(i, 1); for (const l of d.leaves) this.scene.remove(l.m); for (const c of d.cols) G.city.removeCollider(c); }
  place(d) {
    const e = d.k * d.k * (3 - 2 * d.k);
    if (d.swing) for (const l of d.leaves) { // hinged at its outer edge; way 1 = out to the street, -1 = into the room
      const th = (l.right ? 1 : -1) * (d.way || 1) * e * 1.5, h = l.right ? l.off + l.lw : l.off, k = l.right ? l.lw : 0, c = Math.cos(th), s = Math.sin(th);
      l.m.rotation.y = d.yaw + th; l.m.position.set(d.x + d.sx * h - (d.sx * c - d.fx * s) * k, d.y, d.z + d.sz * h - (d.sz * c - d.fz * s) * k);
    } else for (const l of d.leaves) { const a = l.off + l.dir * l.travel * e; l.m.position.set(d.x + d.sx * a, d.y, d.z + d.sz * a); }
    for (const c of d.cols) c.on = d.on && d.k < 0.55;
  }
  wants(d) {
    if (d.stay && d.stay()) return true;
    const pc = G.player.char, v = pc.vehicle, px = v ? v.x : pc.x, pz = v ? v.z : pc.z, f = (px - d.x) * d.fx + (pz - d.z) * d.fz, s = (px - d.x) * d.sx + (pz - d.z) * d.sz;
    const sp = v ? Math.abs(v.speed) * 0.6 : 0, near = Math.abs(f) < d.reach + sp && Math.abs(s) < d.w / 2 + 0.9 && Math.abs(pc.y - d.y) < 3;
    const lock = d.locked && d.locked();
    if (near) {
      if (f < 0 && d.exit !== false) return true;                       // on the inside: it always lets you out
      if (!lock && (!d.allow || d.allow())) return true;
      if (Math.abs(f) < d.reach * 0.7 && G.t - (d.told || -99) > 6) { d.told = G.t; const why = lock || (d.why && d.why()); if (typeof why === 'string') { G.ui.toast(why, 2600); bus.emit('sound', 'ui'); } }
      return d.k > 0.1 && Math.abs(f) < 0.8;                            // (never close on somebody standing in it)
    }
    if (d.kind === 'gate' || d.kind === 'villa') {
      if (d.k > 0.02 && G.vehicles.near(d.x, d.z, d.w / 2 + 3, this.tmp || (this.tmp = [])).some((o) => Math.abs((o.x - d.x) * d.fx + (o.z - d.z) * d.fz) < o.def.len / 2 + 1)) return true;
      if (d.friend) return d.friend();
      return false;
    }
    if (lock) return folk(d, d.cops ? 1.6 : 0.9).some((c) => !c.dead && !c.vehicle && (d.k > 0.1 || (d.cops && (c.isCop || c.estate || (c.x - d.x) * d.fx + (c.z - d.z) * d.fz < 0)))); // (the police have a key, and nobody gets locked in)
    for (const c of folk(d, d.npcR || d.reach * 0.8)) if (!c.dead && !c.vehicle && Math.abs(c.y - d.y) < 2) return true;
    if (G.net && G.net.connected) for (const r of G.net.remotes.values()) if (!r.char.hidden && Math.hypot(r.char.x - d.x, r.char.z - d.z) < d.reach) return true;
    return false;
  }
  update(dt) {
    const pc = G.player.char, v = pc.vehicle, px = v ? v.x : pc.x, pz = v ? v.z : pc.z, I = G.player.interior;
    for (const d of this.list) {
      const far = d.kind === 'gate' || d.kind === 'villa' ? 260 : 90, near = Math.abs(px - d.x) < far && Math.abs(pz - d.z) < far;
      const on = !(d.hidden && d.hidden()), vis = near && on && (!d.zone || d.zone === I);
      if (vis !== d.vis) { d.vis = vis; for (const l of d.leaves) l.m.visible = vis; }
      if (on !== d.on) { d.on = on; this.place(d); }
      if (!vis) continue;
      if ((d.t = (d.t || 0) - dt) <= 0) {
        d.t = 0.12; const w = this.wants(d);
        if (w && !d.open) bus.emit('sound', d.kind === 'gate' || d.kind === 'villa' || d.kind === 'blast' ? 'gatemotor' : 'door', d.x, d.z);
        if (w && !d.open && d.swing && d.k < 0.02) d.way = near2(d, px, pz) ? ((px - d.x) * d.fx + (pz - d.z) * d.fz > 0 ? -1 : 1) : 1;
        d.open = w;
      }
      const to = d.open ? 1 : 0;
      if (d.k !== to) { d.k = to > d.k ? Math.min(1, d.k + dt * d.sp) : Math.max(0, d.k - dt * d.sp * 0.8); this.place(d); }
    }
  }
}
