// The Photo Studio: opening and shutting the vault doors of the place you're in (studiorooms.js), at any moment you like.
// How far a door is open is part of the scene (env.vault: { which door: 0 shut .. 1 open }), so undo and saved scenes know it
// too. A door nobody touched in here is left alone, and leaving the studio puts every door back the way the game had it.
import { G, bus, clamp } from './game.js';
import { poiToWorld } from './map.js';
import { ML, MSPOTS } from './island.js';
import { SC } from './mialevels.js';

const PI = Math.PI, S = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); }, at = (t, a, b) => (t - a) / (b - a);
const RED = 0xff3040, GREEN = 0x3dff8b;

// the big ones of vaultdoors.js
const heavy = (T, L, back) => ({
  T, up: L, dn: back, base: (d) => (d.isOpen ? 1 : 0), keep: () => null, set: (d, v) => d.hold(v), back: (d) => d.free(),
});
const ROUND = heavy(5.1, [[0.02, 'vwheel'], [1.3, 'vbolt'], [1.46, 'vbolt'], [1.62, 'vbolt'], [1.78, 'vbolt'], [2.08, 'vhiss'], [3.02, 'vbolt'], [3.12, 'vroll'], [4.86, 'vbolt']], [[4.85, 'vroll'], [2.15, 'vslam'], [1.78, 'vbolt'], [1.5, 'vbolt'], [1.4, 'vwheel']]);
const SLABS = heavy(5.4, [[0.02, 'vwheel'], [1.15, 'vbolt'], [1.42, 'vbolt'], [1.69, 'vbolt'], [1.96, 'vbolt'], [2.4, 'vhiss'], [3, 'vroll'], [5, 'vbolt']], [[4.95, 'vroll'], [2.95, 'vslam'], [1.96, 'vbolt'], [1.6, 'vbolt'], [1.3, 'vwheel']]);
// the ones on a hinge: { door, wheel, lights, glow }
const swing = (T, w, ang) => ({
  T, up: w ? [[0.02, 'vwheel'], [w, 'vbolt'], [w + 0.15, 'vhiss'], [w + 0.5, 'vroll'], [T - 0.1, 'vbolt']] : [[0.02, 'vbolt'], [0.2, 'vroll'], [T - 0.1, 'vbolt']], dn: w ? [[T - 0.1, 'vroll'], [w + 0.2, 'vslam'], [w - 0.1, 'vwheel']] : [[T - 0.1, 'vroll'], [0.1, 'vslam']],
  base: (d) => (d.door.rotation.y < -1 ? 1 : 0), keep: (d) => ({ y: d.door.rotation.y, z: d.wheel ? d.wheel.rotation.z : 0, l: (d.lights || []).map((m) => m.material.uniforms.uCol.value.getHex()), g: d.glow ? d.glow.value : 0 }),
  set: (d, v) => { const t = v * T, k = S(at(t, w, T)); d.door.rotation.y = -ang * k; if (d.wheel) d.wheel.rotation.z = PI * 3 * S(at(t, 0, w)); (d.lights || []).forEach((m, i, a) => m.material.uniforms.uCol.value.set(t > w * (0.4 + 0.6 * i / a.length) ? GREEN : RED)); if (d.glow) d.glow.value = Math.min(0.35, ang * k * 0.25); },
  back: (d, o) => { d.door.rotation.y = o.y; if (d.wheel) d.wheel.rotation.z = o.z; (d.lights || []).forEach((m, i) => m.material.uniforms.uCol.value.set(o.l[i])); if (d.glow) d.glow.value = o.g; },
});

// k, n: which door, and its name · get(cam): the door itself, or nothing while it isn't there · o: where it is { x, z, yaw it
// faces, y its middle, r its size, fy the floor, ins how far you can stand back inside }
function build() {
  const H = G.heists, L = [], lit = (m) => !!m && m.visible, big = (d, n, r, y) => ({ n, x: d.D.x, z: d.D.z, yaw: 0, y, r, fy: 0, ins: 8 });
  L.push(Object.assign({ k: 'B2', get: () => (H.boh && H.boh.vaultDoor.visible ? H.boh.vaultDoor : null), o: (d) => big(d, 'The casino vault', 2.5, 2.45) }, ROUND));
  L.push(Object.assign({ k: 'GV', get: () => (H.gbh && H.gbh.vaultDoor.visible ? H.gbh.vaultDoor : null), o: (d) => big(d, 'The government vault', 3.3, 2.6) }, SLABS));
  L.push(Object.assign({ k: 'CN', get: () => { const l = G.islandRaid.lv; return l && lit(l.vaultDoor) ? { door: l.vaultDoor } : null; }, o: () => { const [x, z] = ML(...MSPOTS.vaultDoor); return { n: 'Casa Negra', x, z, yaw: PI, y: 1.9, r: 1.9, fy: 0, ins: 7 }; } }, swing(2.8, 0, 1.75)));
  L.push(Object.assign({ k: 'BK', get: () => { const b = G.bunker; return b.vdoor && b.vdoor.visible ? { door: b.vdoor, wheel: b.wheel, lights: b.vlights, glow: b.vaultGlow.material.uniforms.uAlpha } : null; }, o: (d) => ({ n: 'Tores bunker', x: d.door.position.x - 2.85, z: d.door.position.z, yaw: PI, y: 3, r: 2.85, fy: 0, ins: 8 }) }, swing(6, 2.6, 1.8)));
  L.push(Object.assign({ k: 'MIA', get: () => { const m = G.miaheist; return m.vdoor && m.vdoor.parent.visible ? { door: m.vdoor, wheel: m.wheel, lights: m.vlights } : null; }, o: (d) => { const p = d.door.parent.position; return { n: 'The vault under MIA', x: p.x, z: p.z, yaw: 0, y: SC.vault.y, r: SC.vault.R, fy: 0, ins: 8 }; } }, swing(6, 2.6, 1.8)));
  // the banks: their doors are only made when somebody comes near
  for (const s of G.places.shops) if (s.bank) {
    const p = s.poi, [x, z] = poiToWorld(p, 0, p.vault.lz), D = Object.assign({ k: 'bank:' + s.id, get: (c) => s.vault.door || (Math.hypot(c.x - x, c.z - z) < 70 ? G.places.vaultDoor(s) : null), o: () => ({ n: p.name, x, z, yaw: p.yaw, y: 2.05, r: p.giant ? 2.2 : 1.95, fy: 0.15, ins: p.giant ? 7 : p.small ? 2.9 : 3.3, front: p.giant ? 6.2 : p.small ? 3.8 : 3.9, side: p.giant ? 0.7 : p.small ? 0.8 : 1.35, eye: p.small ? 3.9 : 1.75 }), in: (c) => { const a = c.x - p.cx, b = c.z - p.cz, sn = Math.sin(p.yaw), cs = Math.cos(p.yaw); return Math.abs(a * cs - b * sn) < p.W / 2 && Math.abs(a * sn + b * cs) < p.D / 2 && c.y < 16; } }, ROUND);
    if (p.reserve) { const set = D.set, back = D.back; D.keep = () => (G.fuera.gateMesh ? G.fuera.gateMesh.position.y : 0); D.set = (d, v) => { set(d, v); if (G.fuera.gateMesh) G.fuera.gateMesh.position.y = 3.2 * S(at(v, 0, 0.35)); }; D.back = (d, o) => { back(d); if (G.fuera.gateMesh) G.fuera.gateMesh.position.y = o; }; } // (the bars in front of it go up with it)
    L.push(D);
  }
  return L;
}

export class Vaults {
  constructor(studio) { this.S = studio; this.cur = new Map(); this.L = null; }
  get list() { return this.L || (this.L = build()); }
  // the door of the place the camera is in
  here() { const c = this.S.cam; let best = null, bd = 90; for (const D of this.list) { if (D.in && !D.in(c)) continue; const d = D.get(c); if (!d) continue; const o = D.o(d), q = Math.hypot(o.x - c.x, o.z - c.z); if (q < bd) { bd = q; best = D; } } return best; }
  val(D) { const v = this.S.env.vault[D.k]; if (v !== undefined) return v; const d = D.get(this.S.cam); return d ? D.base(d) : 0; }
  // at once: it stands like that right away; otherwise it moves there, and you hear it
  put(D, v, now) { this.S.env.vault[D.k] = Math.round(v * 1000) / 1000; if (now) this.snap = true; }
  tick(dt) {
    const want = this.S.env.vault, c = this.S.cam, now = this.snap; this.snap = false;
    for (const D of this.list) {
      const t = want[D.k], q = this.cur.get(D.k), d = t === undefined && !q && !D.in ? null : D.get(c); if (t === undefined) { if (q) { D.back(q.d, q.was); this.cur.delete(D.k); } continue; } if (!d) continue;
      let e = q; if (!e || (e.d.door || e.d) !== (d.door || d)) { e = { d, was: D.keep(d), v: D.base(d) }; this.cur.set(D.k, e); if (now) e.v = t; D.set(d, e.v); } if (e.v === t) continue;
      const a = e.v; if (now) e.v = t; else { const s = dt / D.T * (t < a ? 1.45 : 1); e.v = t > a ? Math.min(t, a + s) : Math.max(t, a - s); const A = a * D.T, B = e.v * D.T; for (const [m, n] of t > a ? D.up : D.dn) if (t > a ? m > A && m <= B : m < A && m >= B) bus.emit('sound', n); } D.set(d, e.v);
    }
  }
  // the camera in front of the door, or behind it looking out
  view(D, inside) {
    const d = D.get(this.S.cam); if (!d) return; const o = D.o(d), sn = Math.sin(o.yaw), cs = Math.cos(o.yaw), P = (x, z) => [o.x + x * cs + z * sn, o.z - x * sn + z * cs];
    const [x, z] = inside ? P(o.r * 0.45, -Math.min(o.ins, o.r * 3)) : P(o.r * (o.side || 0.7), o.front || Math.min(8, o.r * 2.9)), [a, b] = inside ? P(-o.r * 0.1, 2) : P(-o.r * 0.3, 0), y = o.fy + (inside ? 1.75 : o.eye || 1.75), ty = inside ? o.fy + 1.6 : o.fy + (o.y - o.fy) * 0.92;
    return { x, y, z, yaw: Math.atan2(a - x, b - z), pitch: Math.atan2(ty - y, Math.hypot(a - x, b - z)) };
  }
  close() { for (const D of this.list) { const q = this.cur.get(D.k); if (q) D.back(q.d, q.was); } this.cur.clear(); }
}
