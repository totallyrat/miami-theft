// The Sky Hangar: forty metres under every nightclub. The Sky Emperor stands on a round pad under a shaft that opens to
// the street above; beside it the planning room with its big screen, a workshop, and a desk that sells her, paints her
// and loads a car. You come down in the club's lift, or through the club's roof with the ship. One room for all four
// clubs, wherever you came in is where you come out. The jobs that start here are ironveil.js.
import * as THREE from './three.js';
import { G, bus, clamp, dist, fmtMoney, escapeHtml } from './game.js';
import { F, GeoBuilder } from './models.js';
import { MAT } from './render.js';
import { VEH } from './vehicles.js';
import { fits } from './emperor.js';
import { ROOF } from './clubbuild.js';
import * as FN from './furniture.js';
import * as K from './inkit.js';

const PI = Math.PI, E = F.EMIT, BLK = 0x1b1d24, STEEL = 0x8a919c, AMB = 0xffb054, CY = 0x5fd0ff, GOLD = K.GOLD;
export const HG = { ox: 7600, oz: 400, W: 64, D: 60, H: 20 };
export const PAD = [7, 0], PRICE = 2400000;                     // where she stands (nose to +z)
const S = 12.6, LIFT = [-22, 28.6], DESK = [-7.2, 17.5], LOAD = [15.5, -17], SCR = { x: -31.55, y: 4.3, z: 0, w: 15, h: 6 };
const X = (x) => HG.ox + x, Z = (z) => HG.oz + z, ease = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
export const PAINTS = [['Porcelain', 0xf0efe9], ['Midnight', 0x1a1f2b], ['Plum', 0x3a1030], ['Pine', 0x1f3a34], ['Oxblood', 0x5a1a22], ['Brass', 0xc9a55a], ['Slate', 0x5a626e], ['Flamingo', 0xe0608a], ['Lagoon', 0x1f7f8a], ['Graphite', 0x2c2e33]];

function build(scene) {
  const { ox, oz, W, D, H } = HG, hw = W / 2, hd = D / 2, b = K.begin(new GeoBuilder()), city = G.city, c = (x0, z0, x1, z1, h = H, y0 = -1) => city.collider(ox + x0, oz + z0, ox + x1, oz + z1, h, 'wall', y0), wall = (x, z, a, fn) => K.onWall(b, x, z, a, fn), [px, pz] = PAD;
  for (const q of [[-hw, -hd, hw, -hd + 0.5], [-hw, hd - 0.5, hw, hd], [-hw, -hd, -hw + 0.5, hd], [hw - 0.5, -hd, hw, hd]]) c(...q);
  c(-14.2, -14, -13.8, -2.2); c(-14.2, 2.2, -13.8, 14); c(-hw, -14.2, -13.8, -13.8); c(-hw, 13.8, -13.8, 14.2); c(-26, -2.4, -18, 2.4, 0.8); c(DESK[0] - 1.6, DESK[1] - 0.6, DESK[0] + 1.6, DESK[1] + 0.6, 1.1); c(LOAD[0] - 0.7, LOAD[1] - 0.5, LOAD[0] + 0.7, LOAD[1] + 0.5, 1.2);
  c(28, -26, hw, 4, 1.0); c(27.6, 12, hw, 22, 2.6); c(-hw, -26, -20, -18, 2.2); c(-29.6, 20, -26.6, 27, 1.2);
  b.push(new THREE.Matrix4().makeTranslation(ox, 0, oz));
  // ---- floor: poured concrete in slabs, the pad with its rings, a yellow road to the ramp, lit seams
  b.boxMM(-hw, -0.3, -hd, hw, 0, hd, 0x5b5f68, F.STONE); K.checker(b, -hw + 0.5, -hd + 0.5, hw - 0.5, hd - 0.5, 4, 0x636770, 0x5d616a, F.STONE, 0.006); const disc = (r, y, col, f) => K.disc(b, px, y, pz, r, col, f, 64), ring = (r0, r1, y, col, f, n = 72, gap = 0) => { for (let k = 0; k < n; k++) { if (gap && k % gap === 0) continue; const a = k / n * PI * 2, e = (k + 1) / n * PI * 2, P = (r, q) => [px + Math.cos(q) * r, y, pz + Math.sin(q) * r]; b.quad(P(r0, a), P(r0, e), P(r1, e), P(r1, a), col, f); } };
  disc(13.4, 0.012, 0x3a3e47, F.STONE); ring(13.0, 13.4, 0.022, 0xf2b51d, 255); ring(13.42, 13.52, 0.02, AMB, E, 72, 6); ring(8.0, 8.16, 0.02, 0xe8e4da, 255); ring(3.6, 3.76, 0.02, 0xe8e4da, 255); for (const s of [-1, 1]) K.floor(b, px + s * 1.7 - 0.08, pz - 26, px + s * 1.7 + 0.08, pz - 8.4, 0.024, 0xf2b51d); for (let z = -25; z < -15; z += 2.4) for (const s of [-1, 1]) b.quad([px, 0.025, pz + z + 1.1], [px, 0.025, pz + z + 0.7], [px + s * 1.1, 0.025, pz + z - 0.2], [px + s * 1.1, 0.025, pz + z + 0.2], 0xf2b51d);
  // ---- walls: ribbed concrete, a dark plinth, a gallery of light, columns
  for (const [x, z, a, w] of [[0, -hd + 0.5, 0, W], [0, hd - 0.5, PI, W], [-hw + 0.5, 0, PI / 2, D], [hw - 0.5, 0, -PI / 2, D]]) wall(x, z, a, () => { b.boxMM(-w / 2, 0, -0.5, w / 2, H + 0.3, 0, 0x4a4e58, F.STUCCO); b.boxMM(-w / 2, 0, 0, w / 2, 1.2, 0.08, 0x2b2e36, F.STONE); b.boxMM(-w / 2, 1.2, 0, w / 2, 1.26, 0.1, AMB, E); for (let q = -w / 2 + 2; q < w / 2; q += 4) { FN.rbox(b, q - 0.4, 0, 0, q + 0.4, H, 0.55, 0.06, 0x3a3e48, F.STONE); b.boxMM(q + 1.0, 8.4, 0.02, q + 3.0, 8.5, 0.12, 0xfff0d8, E); for (let k = 0; k < 4; k++) FN.rbox(b, q + 0.55, 1.8 + k * 1.6, 0, q + 3.45, 3.2 + k * 1.6, 0.07, 0.04, k % 2 ? 0x555a65 : 0x4f545f, F.METAL); } b.boxMM(-w / 2, 13.2, 0, w / 2, 13.5, 0.4, STEEL, F.METAL); });
  // ---- ceiling: trusses round a square opening, the shaft above it, its lamps
  for (const [x0, z0, x1, z1] of [[-hw, -hd, hw, pz - S], [-hw, pz + S, hw, hd], [-hw, pz - S, px - S, pz + S], [px + S, pz - S, hw, pz + S]]) { b.boxMM(x0, H, z0, x1, H + 0.4, z1, 0x24262e, 255, { bottom: true }); K.beams(b, x0, z0, x1, z1, H, 5, 'x', 0x34373f, 0.7, 0.35); }
  for (const s of [-1, 1]) { FN.rbox(b, px + s * S - 0.3, H - 0.9, pz - S - 0.3, px + s * S + 0.3, H, pz + S + 0.3, 0.05, 0xf2b51d); FN.rbox(b, px - S, H - 0.9, pz + s * S - 0.3, px + S, H, pz + s * S + 0.3, 0.05, 0xf2b51d); wall(px + s * S, pz, -s * PI / 2, () => shaft()); wall(px, pz + s * S, s > 0 ? PI : 0, () => shaft()); }
  function shaft() { b.boxMM(-S, H, -0.3, S, H + 16, 0, 0x33363f, F.STONE); for (let k = 0; k < 4; k++) b.boxMM(-S, H + 2 + k * 3.8, 0, S, H + 2.16 + k * 3.8, 0.1, k % 2 ? CY : AMB, E); }
  K.word(b, 'SKY EMPEROR', px, 9.6, -hd + 1.1, 22, 2.4, AMB, true, 2);
  for (const x of [-20, 26]) for (const z of [-20, 0, 20]) K.troffer(b, x, H, z, 5, 0.7, 0xfff0dc); for (const [x, z] of [[px - 15, 17], [px + 15, 17], [px - 15, -17], [px + 15, -17]]) { b.cyl(x, 0, z, 0.3, 1.0, 16, BLK, F.METAL); b.cyl(x, 1.0, z, 0.1, 5, 10, STEEL, F.METAL); FN.rbox(b, x - 0.9, 5.9, z - 0.3, x + 0.9, 7.2, z + 0.3, 0.05, BLK, F.METAL); for (const s of [-1, 1]) b.boxMM(x - 0.8, 6.0, z + s * 0.31 - 0.01, x + 0.8, 7.1, z + s * 0.31 + 0.01, 0xfff6e4, E); c(x - 0.35, z - 0.35, x + 0.35, z + 0.35, 6); }
  // ---- the planning room: glass on a steel frame, the big screen, a table with her in miniature, lockers, a gun wall, a map
  K.floor(b, -hw + 0.5, -13.8, -14.2, 13.8, 0.014, 0x3a2f38, F.CARPET); K.border(b, -hw + 0.9, -13.4, -14.6, 13.4, 0.12, GOLD, F.METAL, 0.02); b.boxMM(-hw, 6.8, -14.2, -13.8, 7.1, 14.2, 0x2b2e36, 255, { bottom: true, topCol: 0x3a3e48 }); for (const z of [-9, 0, 9]) for (const x of [-27, -19]) K.troffer(b, x, 6.8, z, 2.4, 0.5, 0xffe8cc);
  for (const [z0, z1] of [[-14, -2.2], [2.2, 14]]) { K.glass(b, -14.04, 0.9, z0, -13.96, 5.8, z1); b.boxMM(-14.2, 0, z0, -13.8, 0.9, z1, 0x2b2e36, F.STONE); b.boxMM(-14.2, 5.8, z0, -13.8, 6.8, z1, 0x2b2e36, F.METAL); for (let z = z0; z <= z1 + 0.01; z += (z1 - z0) / 4) b.boxMM(-14.12, 0.9, z - 0.06, -13.88, 5.8, z + 0.06, STEEL, F.METAL); } b.boxMM(-14.2, 3.4, -2.2, -13.8, 6.8, 2.2, 0x2b2e36, F.METAL); wall(-13.78, 0, PI / 2, () => K.word(b, 'PLANNING', 0, 4.4, 0.03, 3.8, 0.6, AMB, true, 2)); for (const [z, a] of [[-14, 0], [14, PI]]) wall(-23, z, a, () => { b.boxMM(-9, 0, -0.2, 9, 6.8, 0.2, 0x3a3440, F.STUCCO); K.wainscot(b, 18, 1.3, 0x5a4030, GOLD); });
  wall(-hw + 0.5, 0, PI / 2, () => { FN.rbox(b, -SCR.w / 2 - 0.3, SCR.y - SCR.h / 2 - 0.3, 0, SCR.w / 2 + 0.3, SCR.y + SCR.h / 2 + 0.3, -0.5 + 0.44 + 0.5, 0.08, 0x101116, F.METAL); b.boxMM(-SCR.w / 2 - 0.3, SCR.y - SCR.h / 2 - 0.36, 0.1, SCR.w / 2 + 0.3, SCR.y - SCR.h / 2 - 0.3, 0.46, AMB, E, { bottom: true }); });
  FN.rbox(b, -26, 0.62, -2.4, -18, 0.8, 2.4, 0.08, 0x201d24, F.STONE); FN.rbox(b, -25, 0, -1.4, -19, 0.62, 1.4, 0.1, 0x34303a, F.METAL); K.floor(b, -25.2, -1.8, -18.8, 1.8, 0.806, 0x123040, E); for (let k = 0; k < 13; k++) K.floor(b, -25.2 + k * 0.53, -1.8, -25.18 + k * 0.53, 1.8, 0.81, 0x3fa0c0, E); for (let k = 0; k < 7; k++) K.floor(b, -25.2, -1.8 + k * 0.6, -18.8, -1.78 + k * 0.6, 0.81, 0x3fa0c0, E); for (const x of [-24.6, -22, -19.4]) for (const s of [-1, 1]) FN.officeChair(b, x, 0, s * 3.4, s < 0 ? 0 : PI, 0x4a2a3a);
  wall(-24, -13.8, 0, () => { K.gunWall(b, 3.2, 1.35); }); wall(-18.6, -13.8, 0, () => K.lockers(b, 5, 0x5a4a6a, 2.1)); wall(-23, 13.8, PI, () => { FN.rbox(b, -4.2, 1.6, 0, 4.2, 5.2, 0.1, 0.04, 0x15222c); K.word(b, 'BISCAYNE', 0, 4.7, 0.11, 3, 0.24, CY, true); for (const [x0, y0, x1, y1] of [[-3.8, 1.9, -1.4, 4.4], [-1.2, 2.6, -0.6, 4.4], [1.4, 1.8, 2.1, 4.5], [-0.2, 2.2, 0.4, 2.7], [0.5, 3.4, 0.9, 3.8]]) b.boxMM(x0, y0, 0.1, x1, y1, 0.112, 0x2f5a5a, E); for (const [x, y] of [[-2.2, 3.1], [1.7, 3.5], [-0.9, 3.9]]) b.cyl(x, y, 0.11, 0.09, 0.03, 16, 0xff5a4a, E, 'z'); });
  // ---- the workshop: benches, a rotor hub on a stand, fuel, racks, a paint booth, crates
  wall(hw - 0.5, -11, -PI / 2, () => FN.at(b, 0, 0, 0, 0, () => { for (let k = -4; k < 5; k++) { FN.rbox(b, k * 3.2 - 1.5, 0, 0.1, k * 3.2 + 1.5, 0.94, 2.6, 0.04, k % 2 ? 0x34507a : 0x3a3e48, F.METAL); } FN.rbox(b, -14.6, 0.94, 0.1, 14.6, 1.02, 2.8, 0.02, 0x8a5a3a, F.WOOD); for (let k = 0; k < 9; k++) { K.panelBox(b, -13 + k * 3.2, 2.2, 1.4, 1.2, k % 2 ? 0xd9542a : 0x3a3e48); } for (const x of [-9, 1, 9]) { b.cyl(x, 1.02, 1.4, 0.34, 0.5, 20, STEEL, F.METAL); b.cyl(x + 1, 1.02, 1.2, 0.14, 0.3, 14, AMB, F.METAL); } }));
  FN.at(b, 30, 0, 17, -PI / 2, () => { FN.rbox(b, -4.6, 0, -0.6, 4.6, 2.6, 0.4, 0.05, 0x2b2e36, F.METAL); for (let k = 0; k < 10; k++) FN.rbox(b, -4.3 + k * 0.88, 0.3, 0.4, -3.6 + k * 0.88, 2.3, 0.46, 0.04, PAINTS[k][1], F.METAL); K.word(b, 'PAINT', 0, 2.9, 0.1, 3.4, 0.7, CY, true, 2); });
  for (const [x, z, k] of [[-29, -24, 0], [-26, -23.6, 1], [-22.6, -24.2, 0]]) K.pallet(b, x, z, 0.1 * k, k); for (const [x, z] of [[-19, -27.6], [-17.8, -27.4], [-18.4, -26.4]]) K.barrel(b, x, z, 0xd9542a); K.forklift(b, -14, -24, 0.7); wall(px, -hd + 0.5, 0, () => { K.rollerDoor(b, 9, 6, 0x6a707a, 'SERVICE'); });
  FN.sofa(b, -28.4, 0, 23.6, PI / 2, { w: 4.4, col: 0x4a2a3a, pillow: AMB }); FN.table(b, -25.4, 0, 23.6, 0, { w: 0.9, d: 1.8, h: 0.42, col: 0x5a4030 }); FN.plant(b, -30.6, 0, 27.6, { h: 2.2 }); FN.rug(b, -26.6, 0.018, 23.6, 0, 6, 5.4, 0x5a2a3a, GOLD);
  // ---- the lift, the desk with her price on it, the loader by the ramp
  wall(LIFT[0], hd - 0.5, PI, () => { K.elevator(b, { w: 2.4, h: 2.8, at: 'CLUB', col: 0x9aa2ae, frame: BLK, lit: AMB }); K.plate(b, 'SKY HANGAR', 3.6, 3.6, 0.5, 0xffffff, BLK); });
  FN.at(b, DESK[0], 0, DESK[1], PI, () => { FN.rbox(b, -1.6, 0, -0.5, 1.6, 0.94, 0.5, 0.06, BLK, F.METAL); FN.rbox(b, -1.7, 0.94, -0.6, 1.7, 1.02, 0.6, 0.03, 0xd8d2c8, F.STONE); b.boxMM(-1.6, 0.1, 0.5, 1.6, 0.14, 0.53, AMB, E); K.monitor(b, -0.7, 1.05, 0.1, 1.1, 0.62, 3); K.monitor(b, 0.7, 1.05, 0.1, 1.1, 0.62, 8); }); FN.at(b, LOAD[0], 0, LOAD[1], -PI / 2, () => { FN.rbox(b, -0.6, 0, -0.4, 0.6, 1.1, 0.4, 0.05, 0xf2b51d, F.METAL); K.monitor(b, 0, 1.1, 0, 1.0, 0.6, 5); K.word(b, 'LOADER', 0, 0.6, 0.41, 0.9, 0.2, 0x1b1d24, false); });
  b.pop(); const mesh = K.finish(scene, b);
  // ---- two leaves under the shaft, the sky at the top of it, the big screen
  const leaf = [-1, 1].map((s) => { const q = new GeoBuilder(); q.boxMM(s < 0 ? -S : 0, 0, -S, s < 0 ? 0 : S, 0.35, S, 0x4b4f58, F.METAL, { bottom: true }); for (let k = 0; k < 5; k++) q.boxMM(s < 0 ? -S + 0.4 : 0.4, -0.18, -10 + k * 4.8, s < 0 ? -0.4 : S - 0.4, 0, -9.4 + k * 4.8, 0x5d626c, F.METAL, { bottom: true }); q.boxMM(s < 0 ? -0.5 : 0, -0.03, -S, s < 0 ? 0 : 0.5, -0.01, S, 0xf2b51d, 255, { bottom: true }); const m = new THREE.Mesh(q.build(), MAT.city); m.position.set(X(px), H - 0.5, Z(pz)); m.visible = false; scene.add(m); return m; });
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(S * 2, S * 2), new THREE.MeshBasicMaterial({ color: 0x2a3a6a })); sky.rotation.x = PI / 2; sky.position.set(X(px), H + 15.8, Z(pz)); sky.visible = false; scene.add(sky);
  const cv = document.createElement('canvas'); cv.width = 1280; cv.height = 512; const tex = new THREE.CanvasTexture(cv); tex.anisotropy = 4; const scr = new THREE.Mesh(new THREE.PlaneGeometry(SCR.w, SCR.h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })); scr.position.set(X(SCR.x + 0.62), SCR.y, Z(SCR.z)); scr.rotation.y = PI / 2; scr.visible = false; scene.add(scr);
  return { mesh, leaf, sky, scr, cv, tex, ctx: cv.getContext('2d') };
}

export class SkyHangar {
  constructor(scene) {
    this.scene = scene; this.b = null; this.lid = 0; this.lidTo = 0; this.busy = false; this.p = null; this.t = 0; this.drawT = 0;
    this.room = { name: 'Sky Hangar', decks: true, camMax: 9, anchor: null, netKey: null, mood: { sky: 0xffe6cc, amb: 1.0, lamp: 0xffd9a8, pow: 1.1, tint: [1.04, 1, 0.95] }, ceil: (x, z) => (x < X(-13.8) && Math.abs(z - HG.oz) < 14 ? 6.8 : HG.H), lights: [X(-20), 15, Z(-20), X(26), 15, Z(-20), X(-20), 15, Z(20), X(26), 15, Z(20), X(-23), 5.6, Z(0), X(PAD[0]), 17, Z(PAD[1])] };
    const out = () => { if (G.player.interior === this.room) this.gone(); }; bus.on('playerWasted', out); bus.on('playerBusted', out);
  }
  get in() { return G.player.interior === this.room; }
  get host() { return this.room.host || null; }                  // a friend's hangar: their id
  hatch() { const p = G.clubs.main(); return p && p.hatch; }
  friend() { if (!G.net || !G.net.connected) return null; for (const r of G.net.remotes.values()) if (r.room && r.room.startsWith('SKY:')) return r.room.slice(4); return null; }
  show(on) { if (on && !this.b) this.b = build(this.scene); const B = this.b; if (!B) return; for (const m of [B.mesh, B.scr, ...B.leaf]) m.visible = on; B.sky.visible = on && this.lid > 0; }
  key(host, p) { const R = this.room; R.host = host && G.net && host !== G.net.myId ? host : null; R.netKey = 'SKY:' + (R.host || (G.net && G.net.myId) || 'me'); this.p = p; R.anchor = [p.doorX, p.doorZ]; }

  // ------------------------------------------------------------ down and up in the lift
  down(id, host) { const p = G.clubs.poi(id); G.elevator.open({ title: p.name, opts: [{ k: 'sky', label: 'Sky Hangar', sub: host ? 'Your friend\'s' : 'Forty metres down', ok: true, down: true }, { k: 'club', label: p.name, sub: 'You are here', ok: false }], onPick: (o) => { if (o && o.k === 'sky') this.enter(p, host); } }); }
  enter(p, host) { const P = G.player; this.key(host, p); G.clubs.out(); P.interior = this.room; this.show(true); if (!this.host) this.park(); P.spawnAt(X(LIFT[0]), Z(LIFT[1] - 1.6), PI); if (!G.save.data.skyTip && !host) { G.save.data.skyTip = 1; G.save.dirty(); G.ui.bigText('SKY HANGAR', '#ffb054', 'Forty metres under the dance floor'); } }
  up() { const p = this.p; G.elevator.open({ title: p.name, opts: [{ k: 'club', label: p.name, sub: 'Back to the music', ok: true }, { k: 'street', label: 'Street', sub: 'The side door', ok: true }, { k: 'sky', label: 'Sky Hangar', sub: 'You are here', ok: false }], onPick: (o) => { if (!o || o.k === 'sky') return; this.gone(); if (o.k === 'club') G.clubs.enter(p, [-17.4, -14.2]); else G.player.spawnAt(p.clubDoor[0], p.clubDoor[1], p.yaw); } }); }
  // out of the room; she stays behind (put away until you come back)
  gone(keep) { this.show(false); this.lid = this.lidTo = 0; const v = G.emperor.ship; if (v && !keep && v.frozen && !this.host) G.emperor.put(true); this.room.host = null; if (G.player.interior === this.room) G.player.interior = null; }
  park() { // she's home: on her pad (from wherever she was, if nobody's flying her)
    const E = G.emperor; if (!E.rec.owned || E.lent()) return; let v = E.ship; if (v && E.with(v)) return; if (v) E.put(true); v = E.bring(X(PAD[0]), 0, Z(PAD[1]), 0); this.settle(v);
  }
  settle(v) { v.x = X(PAD[0]); v.y = 0; v.z = Z(PAD[1]); v.yaw = 0; v.vx = v.vy = v.vz = 0; v.speed = 0; v.pitch = v.roll = 0; v.yawRate = 0; v.tilt = v.tiltTo = 0; v.gearT = 1; v.grounded = true; v.ap = null; v.frozen = 'park'; v.health = v.maxHealth; v.broken = false; }

  // ------------------------------------------------------------ through the roof
  // up: the pilot is in the seat. then(): once she hangs over the club
  launch(v, then) {
    if (this.busy) return; const p = this.p, self = this, C = p.hatch; this.busy = true; if (v.rampTo) { v.frozen = 'park'; G.emperor.ramp(v, false); } v.frozen = 'lift'; let k = 0;
    G.cutscene.play('skylaunch', function* () {
      const CS = this, a = CS.active; CS.tasks.push((dt) => { if (!self.busy) return true; v.spool = Math.min(1, v.spool + dt / 2); v.rotor += dt * v.spool * 26; return false; });
      CS.cut(X(-10), 2.2, Z(21), X(7), 3.6, Z(2)); CS.glide(X(-7), 1.7, Z(18), X(7), 4.5, Z(2), 0.5); bus.emit('sound', 'gatemotor'); self.lidTo = 1; for (let i = 0; i < 5; i++) CS.tasks.push(waitTask(i * 0.5, () => CS.shake(0.03 + i * 0.016, 0.6))); yield 2.3;
      CS.glide(X(-5), 1.4, Z(16), X(7), 12, Z(0), 1.0); CS.shake(0.12, 1.2); let t = 0; yield () => { t += G.dt; v.y = 19 * Math.pow(clamp(t / 3.0, 0, 1), 1.8); if (G.frame % 8 === 0) bus.emit('csBeat', 0.5 * (1 - t / 4), 0.35, 0.14); return t > 3.0 || a.skipping; };
      self.room.mv = true; self.show(false); G.player.interior = null; G.clubs.roof(p, 1); G.clubs.leafK = 1; v.yaw = p.yaw; const s = Math.sin(p.yaw), c = Math.cos(p.yaw), at = (x, z) => [C.x + c * x + s * z, C.z - s * x + c * z], [cx, cz] = at(-24, 34), [dx, dz] = at(20, 38);
      CS.cut(cx, 21, cz, C.x, ROOF + 1, C.z); CS.glide(dx, 27, dz, C.x, ROOF + 13, C.z, 0.35); k = 0; yield () => { k += G.dt; const u = clamp(k / 3.6, 0, 1); v.x = C.x; v.z = C.z; v.y = ROOF - 7 + 27 * ease(u); if (G.frame % 10 === 0) bus.emit('csBeat', 0.35 + 0.4 * (1 - u), 0.25, 0.16); return u >= 1 || a.skipping; }; yield 0.2;
    }, () => { self.busy = false; self.lid = self.lidTo = 0; self.show(false); self.room.host = null; G.player.interior = null; v.x = C.x; v.z = C.z; v.y = ROOF + 20; v.yaw = p.yaw; v.frozen = false; v.grounded = false; v.spool = 1; v.vy = 3; v.vx = v.vz = 0; v.tilt = v.tiltTo = 0; G.clubs.roof(p, 0); G.player.camYaw = v.yaw; bus.emit('skyLaunch', v, p); if (then) then(); });
  }
  // down: she's low over an open club, the pilot asks for the roof
  land(v, p, then) {
    if (this.busy) return; const self = this, C = p.hatch; this.busy = true; this.key(null, p); if (v.rampTo) G.emperor.ramp(v, false); v.frozen = 'lift'; const x0 = v.x, y0 = v.y, z0 = v.z, yaw0 = v.yaw, dy = Math.atan2(Math.sin(p.yaw - v.yaw), Math.cos(p.yaw - v.yaw));
    G.cutscene.play('skylanding', function* () {
      const CS = this, a = CS.active; CS.tasks.push((dt) => { if (!self.busy) return true; v.spool = 1; v.rotor += dt * 26; v.gearT = Math.min(1, v.gearT + dt); return false; }); const s = Math.sin(p.yaw), c = Math.cos(p.yaw), at = (x, z) => [C.x + c * x + s * z, C.z - s * x + c * z], [cx, cz] = at(26, 36);
      G.clubs.roof(p, 1); bus.emit('sound', 'gatemotor', C.x, C.z); CS.cut(cx, 17, cz, C.x, ROOF + 5, C.z); CS.glide(cx, 13, cz, C.x, ROOF + 2, C.z, 0.4); let t = 0;
      yield () => { t += G.dt; const u = ease(t / 2.4), w = ease((t - 2.2) / 3.0); v.x = x0 + (C.x - x0) * u; v.z = z0 + (C.z - z0) * u; v.yaw = yaw0 + dy * u; v.y = (y0 + (ROOF + 12 - y0) * u) - 19.5 * w; if (G.frame % 10 === 0) bus.emit('csBeat', 0.25 + 0.35 * w, 0.2, 0.16); return t > 5.2 || a.skipping; };
      G.player.interior = self.room; self.lid = 1; self.lidTo = 1; self.show(true); v.x = X(PAD[0]); v.z = Z(PAD[1]); v.yaw = 0; v.y = 18; G.clubs.roof(p, 0); CS.cut(X(-11), 1.8, Z(20), X(7), 11, Z(0)); CS.glide(X(-8), 2.0, Z(17), X(7), 3, Z(0), 0.7); t = 0; yield () => { t += G.dt; const u = clamp(t / 3.2, 0, 1); v.y = 18 * Math.pow(1 - u, 1.7); return u >= 1 || a.skipping; };
      v.y = 0; bus.emit('sound', 'thud'); CS.shake(0.2, 0.6); bus.emit('csBeat', 1, 0.6, 0.18); self.lidTo = 0; yield 1.1;
    }, () => { self.busy = false; G.player.interior = self.room; self.lidTo = 0; self.show(true); G.clubs.roof(p, 0); self.settle(v); v.spool = 0.6; if (G.player.char.vehicle === v) G.decks.stand(); G.player.camYaw = 0; bus.emit('skyLanded', v, p); if (then) then(); });
  }

  // ------------------------------------------------------------ every frame
  update(dt) {
    const P = G.player, c = P.char, v = G.emperor.ship, on = this.in, B = this.b; this.t += dt; if (P.state !== 'alive') return;
    // riding along on somebody else's ship: when she goes in, so do I
    const K0 = c.deck; if (K0 && K0.v.remote && K0.v.def.vtol) { const inn = Math.abs(K0.v.x - HG.ox) < 40 && Math.abs(K0.v.z - HG.oz) < 40; if (inn && !on) { this.key(K0.v.remoteId, G.clubs.list[0]); P.interior = this.room; this.show(true); return; } if (!inn && on && !this.busy) { this.show(false); P.interior = null; return; } }
    if (B && on) { this.lid = clamp(this.lid + clamp(this.lidTo - this.lid, -dt / 1.8, dt / 1.8), 0, 1); const e = ease(this.lid); B.leaf.forEach((m, i) => { m.position.x = X(PAD[0]) + (i ? 1 : -1) * e * (S + 0.3); }); B.sky.visible = this.lid > 0; if (B.sky.visible && G.R.sky) B.sky.material.color.setHSL(0.62, 0.45, 0.12 + 0.5 * (1 - (G.R.night || 0))); if ((this.drawT -= dt) <= 0 && (c.x < X(4) || G.cutscene.active)) { this.drawT = 0.2; this.screen(B); } }
    if (this.busy || G.cutscene.active || G.ui.dialogOpen) return;
    if (on) {
      const near = (q, r) => dist(X(q[0]), Z(q[1]), c.x, c.z) < r, say = (t, f) => G.places.setPrompt(t, f); if (c.vehicle === v && v && v.frozen === 'park') { if (G.ironveil.hold && G.ironveil.hold(v)) return; this.launch(v); return; } if (c.vehicle || c.deck) return;
      if (near(LIFT, 2.6)) say('Lift', () => this.up()); if (this.host) return; const own = G.emperor.rec.owned;
      if (near([DESK[0], DESK[1] + 1.2], 2.2) || near(DESK, 2)) say(own ? 'The hangar desk' : `Order the Sky Emperor: ${fmtMoney(PRICE)}`, () => this.desk()); if (own && v && near(LOAD, 2.2)) say('Load a car', () => this.loader()); if (near([-29, 0], 4.2) || near([-26.4, 0], 2)) say('The Master Terminal', () => G.ironveil.terminal(v));
      return;
    }
    // over a club of mine, low and slow
    if (v && c.vehicle === v && !v.grounded && v.tilt < 0.2 && Math.abs(v.speed) < 14 && !P.interior) for (const p of G.clubs.open()) { const l = Math.hypot(v.x - p.hatch.x, v.z - p.hatch.z); if (l < 60) { if (G.clubs.leafTo !== 1 && l < 34) G.clubs.roof(p, 1); if (l < 24 && v.y < ROOF + 45 && !(G.ironveil.run && !G.ironveil.canLand(p))) G.places.setPrompt(`Down into the hangar under ${p.name}`, () => this.land(v, p)); } else if (G.clubs.leafTo === 1 && G.clubs.leafP === p) G.clubs.roof(p, 0); }
  }
  screen(B) { G.ironveil.draw(B.ctx, B.cv.width, B.cv.height, this.t); B.tex.needsUpdate = true; }

  // ------------------------------------------------------------ the desk: buying her, painting her
  desk() {
    const R = G.emperor.rec, d = G.save.data; if (!R.owned) {
      G.ui.dialog(`<div class="sk"><header><small>Built to order. No questions, no serial number</small><h2>Sky Emperor</h2></header><div class="sk-f"><div><b>330 km/h</b><small>rotors forward</small></div><div><b>3 turrets</b><small>from seats inside</small></div><div><b>4 rockets</b><small>to bring her down</small></div><div><b>1 car</b><small>in the back, out in the air</small></div></div><p>Lifts off like a helicopter, flies like a plane, and holds herself up while you walk around in her. There's a terminal behind the cockpit. We don't know what it's for. It came with the plans.</p><footer><button data-close>Not today</button><button class="primary" id="skbuy" ${d.money < PRICE ? 'disabled' : ''}>${fmtMoney(PRICE)}</button></footer></div>`, (r) => { const q = r.querySelector('#skbuy'); q.addEventListener('click', () => { if (!G.save.spend(PRICE)) { G.ui.toast('Not enough money'); return; } G.ui.closeDialog(); this.deliver(); }); }, true); return; }
    const v = G.emperor.ship; G.ui.dialog(`<div class="sk"><header><h2>The hangar desk</h2></header><p>${v ? 'She\'s on her pad, patched up and armed.' : 'She\'s out.'} A new colour is ${fmtMoney(25000)}.</p><div class="sk-p">${PAINTS.map(([n, c], i) => `<button data-p="${i}" class="${(R.paint === undefined ? 0xf0efe9 : R.paint) === c ? 'on' : ''}" ${v ? '' : 'disabled'}><i style="background:#${c.toString(16).padStart(6, '0')}"></i>${n}</button>`).join('')}</div><footer><button class="primary" data-close>Done</button></footer></div>`, (r) => r.querySelectorAll('[data-p]').forEach((e) => e.addEventListener('click', () => { const col = PAINTS[+e.dataset.p][1]; if (R.paint === col) return; if (!G.save.spend(25000)) { G.ui.toast('Not enough money'); return; } R.paint = col; v.paint.setHex(col); G.save.dirty(); bus.emit('sound', 'cash'); this.desk(); })), true);
  }
  deliver() { // down the shaft for the first time
    const R = G.emperor.rec, self = this; R.owned = true; R.paint = R.paint === undefined ? 0xf0efe9 : R.paint; G.save.dirty(); bus.emit('sound', 'cash'); const v = G.emperor.bring(X(PAD[0]), 40, Z(PAD[1]), 0); v.frozen = 'lift'; v.spool = 1; this.busy = true;
    G.cutscene.play('skydelivery', function* () {
      const CS = this, a = CS.active; CS.tasks.push((dt) => { if (!self.busy) return true; v.rotor += dt * 26; return false; }); CS.cut(X(-8), 1.5, Z(20), X(7), 14, Z(0)); self.lidTo = 1; bus.emit('sound', 'gatemotor'); CS.shake(0.06, 1.4); yield 1.7; let t = 0; CS.glide(X(-6), 1.6, Z(19), X(7), 5, Z(2), 0.45);
      yield () => { t += G.dt; const u = clamp(t / 5.0, 0, 1); v.y = 34 * Math.pow(1 - u, 1.6); if (G.frame % 9 === 0) bus.emit('csBeat', 0.2 + u * 0.4, 0.2, 0.16); return u >= 1 || a.skipping; }; v.y = 0; bus.emit('sound', 'thud'); CS.shake(0.24, 0.7); bus.emit('csBeat', 1, 0.7, 0.2); self.lidTo = 0; yield 0.9; CS.cut(X(24), 3.0, Z(13), X(6), 3, Z(-1)); CS.glide(X(23), 5.5, Z(-14), X(6), 3, Z(-1), 0.35); yield 3.2; CS.cut(X(7), 1.6, Z(-22), X(7), 2.6, Z(-4)); v.frozen = 'park'; G.emperor.ramp(v, true); yield 2.6;
    }, () => { self.busy = false; self.lidTo = 0; self.settle(v); G.ui.bigText('SKY EMPEROR', '#ffb054', 'She\'s yours. The ramp is at the back'); bus.emit('sound', 'passed'); G.save.dirty(); setTimeout(() => G.ironveil.first(), 5000); });
  }
  loader() { // a car from your garage, straight into the back
    const v = G.emperor.ship, L = G.save.data.garage.filter((g) => VEH[g.type] && fits({ kind: VEH[g.type].kind, def: VEH[g.type] })), b = v.bayCar, hex = (n) => '#' + (n >>> 0).toString(16).padStart(6, '0');
    G.ui.dialog(`<div class="sk"><header><h2>Load a car</h2></header><p>${b ? `${escapeHtml(b.def.name)} is in the bay.` : 'The bay is empty.'} One car or bike fits.</p><div class="em-ops sk-l">${b ? '<button class="em-o" data-i="-1"><b>Empty the bay</b><small>Back to your garage</small></button>' : ''}${L.map((g, i) => `<button class="em-o" data-i="${i}" ${b && b.ownedRec === g ? 'disabled' : ''}><b><i style="background:${hex(g.paint || 0x888888)}"></i>${escapeHtml(VEH[g.type].name)}</b><small>${escapeHtml(VEH[g.type].cls || 'Car')}</small></button>`).join('') || (b ? '' : '<p>You have no car that fits. Zamazama sells them.</p>')}</div><footer><button class="primary" data-close>Close</button></footer></div>`, (r) => r.querySelectorAll('[data-i]').forEach((e) => e.addEventListener('click', () => {
      const i = +e.dataset.i; G.ui.closeDialog(); if (v.bayCar) G.emperor.unload(v, true); if (i >= 0) { const g = L[i]; for (const q of G.vehicles.list) if (q.ownedRec === g && q !== v.bayCar && !q.driver) G.vehicles.remove(q); G.emperor.stow(v, g.type, g.paint, g); G.ui.toast(`${VEH[g.type].name} is in the bay`); } bus.emit('sound', 'gatemotor'); G.pad.shake(0.4, 0.3, 0.3); G.save.dirty();
    })), true);
  }
}
export const waitTask = (secs, fn) => { let t = 0; return (dt) => { t += dt; if (t < secs) return false; if (dt < 50) fn(); return true; }; };
