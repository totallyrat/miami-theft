// The two vault doors and the way they move:
//  * RoundDoor (Flamingo Casino): the wheel spins, eight rods pull back, the plug comes out of the wall in a cloud of cold
//    air and rolls aside on a brass rail
//    (every bank has a smaller one: bankDoor)
//  * SlabDoor (Government Tower): two wheels, four locking bars that slide off the seam one by one, a crack of light, and
//    then two slabs grind into the walls
// Shutting runs quicker and ends with a slam. A door only knows its job's word for it (J.vault) and does the rest itself:
// sound, light, dust, shaking, who has to get out of the way, and what you bump into.
import * as THREE from './three.js';
import { G, bus, clamp, rand } from './game.js';
import { GeoBuilder, F } from './models.js';
import { MAT, U } from './render.js';
import * as FN from './furniture.js';
import * as K from './inkit.js';
import { poiToWorld } from './map.js';

const PI = Math.PI, GOLD = 0xc9a75a, CHR = 0xdfe3e8, ST1 = 0xc3c8ce, ST2 = 0x9aa2ab, ST3 = 0x5f666f, INK = 0x24202a, PLUM = 0x5a2340, NAVY = 0x14305a;
const S = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); }, at = (t, a, b) => clamp((t - a) / (b - a), 0, 1), out = (k) => 1 - (1 - k) ** 3;
const mesh = (b, p, mat = MAT.lite) => { const m = new THREE.Mesh(b.build(), mat); if (p) p.add(m); return m; };
const rot = (a) => new THREE.Matrix4().makeRotationZ(a);
// the same part in every door that has it (there's one in each bank)
const GEO = {}, part = (key, fn, p) => { if (!GEO[key]) { const b = new GeoBuilder(); fn(b); GEO[key] = b.build(); } const m = new THREE.Mesh(GEO[key], MAT.lite); p.add(m); return m; };

// light that comes out of the vault: `frag` sets a (0..1) from vP (metres, from the middle of the quad)
const glow = (w, h, col, frag) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime, uK: { value: 0 }, uX: { value: new THREE.Vector2(0, 0) }, uCol: { value: new THREE.Color(col) } }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uTime, uK; uniform vec2 uX; uniform vec3 uCol; varying vec2 vP; void main(){ float a = 0.0; ${frag} gl_FragColor = vec4(uCol * a * uK, 0.0); }`,
  })); m.renderOrder = 5; m.visible = false; return m;
};
// on the floor in front of the opening (uX: from where to where it's open), wider and softer the further it reaches
const SPILL = (w, l) => `float d = ${(l / 2).toFixed(1)} - vP.y, s = 0.15 + d * 0.3; a = smoothstep(uX.x - s, uX.x + s * 0.4, vP.x) * (1.0 - smoothstep(uX.y - s * 0.4, uX.y + s, vP.x)) * exp(-d * 0.42) * smoothstep(${l.toFixed(1)}, ${(l * 0.55).toFixed(1)}, d) * smoothstep(0.0, 0.3, uX.y - uX.x);`;

// D: where it stands { x, z } and how high its middle is (y). A bank's also: k its size, yaw where it faces, fy its floor
class Door {
  constructor(scene, D, wall) {
    this.D = D; this.wall = wall; this.col = null; this.g = new THREE.Group(); this.k = D.k || 1; this.sn = Math.sin(D.yaw || 0); this.cs = Math.cos(D.yaw || 0); this.g.position.set(D.x, D.fy || 0, D.z); this.g.rotation.y = D.yaw || 0; this.g.scale.setScalar(this.k); this.g.visible = false; scene.add(this.g);
    this.isOpen = false; this.busy = false; this.t = 0; this.n = 0;
  }
  get visible() { return this.g.visible; }
  set visible(v) { this.g.visible = v; }
  get position() { return this.g.position; }
  // from its own metres (x along the wall, z out of it) to the world
  P(x, y, z) { const k = this.k; return [this.D.x + (x * this.cs + z * this.sn) * k, (this.D.fy || 0) + y * k, this.D.z + (z * this.cs - x * this.sn) * k]; }
  lamps(on) { this.red.visible = !on; this.green.visible = on; }
  // no job, or a new one: shut, at once
  reset() { this.isOpen = this.busy = false; this.wall.on = true; if (this.col) this.col.on = false; this.lamps(false); this.spill.visible = this.leak.visible = this.warn.visible = false; this.pose(this.TS, false); }
  // open already
  stand() { this.isOpen = true; this.busy = false; this.wall.on = false; if (this.col) this.col.on = true; this.lamps(true); this.warn.visible = false; this.pose(this.TO, true); }
  // the Photo Studio: any moment of the opening (0 shut, 1 open) for as long as you like, and back to how it was
  hold(v) { this.pose(v * this.TO, true); this.leak.material.uniforms.uK.value *= 0.4; this.lamps(v * this.TO >= this.LAMP); this.warn.visible = v > 0 && v < 1; }
  free() { const o = this.isOpen, b = this.busy; this.pose(b ? this.t : o ? this.TO : this.TS, o); this.lamps(o ? !b || this.t >= this.LAMP : b && this.t < 2.6); this.warn.visible = false; }
  dispose() { this.g.parent.remove(this.g); for (const m of [this.leak, this.spill]) { m.geometry.dispose(); m.material.dispose(); } }
  // every frame of a job
  tick(dt, H, J) {
    const want = J.vault === 'open' || J.vault === 'late';
    if (want !== this.isOpen) { this.isOpen = want; this.busy = true; this.t = 0; this.n = 0; if (!want) { this.wall.on = true; if (this.col) this.col.on = false; } }
    if (!this.busy) return; this.t += dt; const L = want ? this.OPEN : this.SHUT, T = want ? this.TO : this.TS;
    while (this.n < L.length && this.t >= L[this.n][0]) { const [, k, a] = L[this.n++]; this.cue(k, a, H); }
    this.pose(this.t, want); this.warn.visible = Math.floor(this.t * 3.4) % 2 === 0; if (this.t < T) this.clear(dt, H, J);
    if (this.t >= T) { this.busy = false; this.warn.visible = false; this.pose(T, want); if (want) { this.wall.on = false; if (this.col) this.col.on = true; H.vaultOpened(); } }
  }
  finish() { if (this.busy && this.isOpen) this.t = this.TO; } // (the scene was skipped)
  sfx(n) { bus.emit('sound', n, this.D.x, this.D.z); }
  jolt(a, s = 0.2) { if (!this.visible) return; if (G.cutscene.active) G.cutscene.shake(a * 0.16, 0.3 + a * 0.5); else G.weapons.shake = Math.max(G.weapons.shake || 0, a); G.pad.shake(Math.min(1, a * 2.2), Math.min(1, a * 1.6), s); }
  cue(k, a, H) {
    if (k === 'snd') this.sfx(a); else if (k === 'jolt') this.jolt(a); else if (k === 'bolt') { this.sfx('vbolt'); this.jolt(a || 0.05, 0.06); }
    else if (k === 'lamp') this.lamps(a); else if (k === 'air') { this.sfx('vhiss'); if (this.visible) this.air(); } else if (k === 'way') this.wall.on = false;
    else if (k === 'dust') { if (this.visible) this.dust(); } else if (k === 'slam') { this.sfx('vslam'); this.jolt(0.4, 0.3); if (this.visible) this.dust(); H.vaultShut(); }
  }
  puff(x, y, z, vx, vy, vz, life, size, a) { const p = this.P(x, y, z), { sn, cs, k } = this; G.weapons.emit(p[0], p[1], p[2], (vx * cs + vz * sn) * k, vy * k, (vz * cs - vx * sn) * k, life, size * 0.42 * k, 0.82, 0.86, 0.9, a * 0.55, -0.12, 0.42); }
  // you, your crew and anybody else: out of the way of something this heavy (a step back, into the room)
  clear(dt, H, J) {
    const D = this.D, W = this.sweep(), { sn, cs, k } = this, put = (c) => { if (!c || c.dead || c.vehicle) return; const a = c.x - D.x, b = c.z - D.z, x = (a * cs - b * sn) / k, z = (a * sn + b * cs) / k; if (x > W[0] && x < W[1] && z > W[2] && z < W[3]) { const m = Math.min(W[3] - z, dt * 4.5 / k) * k; c.x += sn * m; c.z += cs * m; } };
    put(G.player.char); for (const b of J.bots || []) if (b.picked) put(b.char);
  }
}

// ---------------------------------------------------------------- the round one
const R = 2.5, PULL = 1.15, ROLL = 4.6; // (m: its rim, how far it comes out of the wall, how far it rolls)
// what a bank keeps in there: deposit boxes along the whole back wall, a line of light over them, gold and cash at the end.
// d draws in the bank's own metres, v0 .. v1 is the vault from back to front, W its width; also two lamps, for Ultra
export function bankVault(d, p, W, v0, v1, h) {
  const x0 = -W / 2 + 0.5, x1 = W / 2 - 0.5; d(x0, v0, x1, v0 + 0.12, 0.3, h, 0xaeb4bb); for (let y = 0.3; y <= h + 0.3; y += 0.42) d(x0, v0 + 0.12, x1, v0 + 0.15, y, 0.03, 0x5a5f66); for (let x = x0; x <= x1; x += 0.5) d(x, v0 + 0.12, x + 0.03, v0 + 0.15, 0.3, h, 0x5a5f66);
  for (let i = 0; i < 26; i++) { const c = Math.floor((x1 - x0) / 0.5), x = x0 + ((i * 7 + 3) % c) * 0.5 + 0.2, y = 0.48 + ((i * 5) % Math.floor(h / 0.42)) * 0.42; d(x, v0 + 0.12, x + 0.14, v0 + 0.155, y, 0.07, i % 4 ? GOLD : 0x3dff8b, i % 4 ? F.METAL : F.EMIT); }
  d(x0, v0, x1, v0 + 0.24, h + 0.42, 0.1, 0x5a5f66, F.METAL); d(x0 + 0.1, v0 + 0.24, x1 - 0.1, v0 + 0.27, h + 0.44, 0.05, 0xffdf9e, F.EMIT); for (const x of [-3.4, 0, 3.4]) d(x - 1.2, (v0 + v1) / 2 - 0.15, x + 1.2, (v0 + v1) / 2 + 0.15, h + 1.1, 0.08, 0xfff0d2, F.EMIT, { bottom: true });
  d(-1.3, v0 + 0.3, 1.3, v0 + 1.05, 0.19, 0.12, 0x8a6a48); for (let r = 0; r < 5; r++) for (let i = 0; i < 6 - r; i++) { const x = -1.16 + i * 0.39 + r * 0.195; d(x, v0 + 0.36, x + 0.34, v0 + 1.0, 0.31 + r * 0.13, 0.12, i % 2 ? 0xf6bd2f : 0xe3a51f); }
  for (const s of [-1, 1]) { const m = s * 2.15; d(m - 0.6, v0 + 0.3, m + 0.6, v0 + 1.05, 0.19, 0.12, 0x8a6a48); for (let r = 0; r < 4; r++) for (let i = 0; i < 3; i++) { if (r === 3 && i !== 1) continue; const x = m - 0.54 + i * 0.37; d(x, v0 + 0.36, x + 0.33, v0 + 0.98, 0.31 + r * 0.19, 0.18, (i + r) % 3 ? 0x5f9a63 : 0x6fae76); d(x - 0.002, v0 + 0.62, x + 0.332, v0 + 0.72, 0.31 + r * 0.19, 0.182, 0xf2ead6); } }
  for (const z of [(v0 + v1) / 2, v1 + 3.6]) { const [x, w] = poiToWorld(p, 0, z); p.lights.push(x, z > v1 ? 4.7 : h + 0.9, w); }
}

export class RoundDoor extends Door {
  constructor(scene, D, wall) {
    super(scene, D, wall); this.TO = 5.1; this.TS = 3.4; this.LAMP = 2; const C = D.tone || PLUM;
    this.OPEN = [[0, 'snd', 'vwheel'], [1.3, 'bolt'], [1.46, 'bolt'], [1.62, 'bolt'], [1.78, 'bolt'], [2.0, 'lamp', true], [2.08, 'air'], [2.1, 'jolt', 0.16], [3.02, 'bolt', 0.12], [3.12, 'snd', 'vroll'], [4.3, 'way'], [4.86, 'bolt', 0.24], [4.87, 'dust']];
    this.SHUT = [[0, 'snd', 'vroll'], [1.5, 'bolt', 0.1], [2.2, 'slam'], [2.36, 'bolt'], [2.52, 'bolt'], [2.6, 'snd', 'vwheel'], [2.7, 'lamp', false]];
    const g = this.g, d = this.disc = new THREE.Group(); d.position.y = D.y; g.add(d);
    // the plug: stepped so it sits in the wall like a cork, a lip with notches, a sunburst in brass on the face
    part('plug' + C, (b) => { b.cyl(0, 0, -0.44, 2.2, 0.34, 64, ST3, F.METAL, 'z'); b.cyl(0, 0, -0.1, 2.4, 0.4, 72, ST2, F.METAL, 'z'); b.cyl(0, 0, 0.3, R, 0.2, 80, ST1, F.METAL, 'z'); b.cyl(0, 0, 0.5, 2.3, 0.045, 72, GOLD, F.METAL, 'z'); b.cyl(0, 0, 0.5, 2.24, 0.06, 72, ST3, F.METAL, 'z'); b.cyl(0, 0, 0.56, 2.14, 0.025, 72, C, F.PAINT, 'z');
    for (let i = 0; i < 40; i++) { b.push(rot(i / 40 * PI * 2)); b.boxMM(-0.045, 2.37, 0.5, 0.045, 2.49, 0.515, i % 5 ? ST3 : GOLD, F.METAL); b.pop(); }
    for (let i = 0; i < 24; i++) { b.push(rot((i + 0.5) / 24 * PI * 2)); const w = i % 3 === 1 ? 0.13 : 0.07; b.tri([-0.02, 1.0, 0.588], [0.02, 1.0, 0.588], [w, 2.08, 0.588], GOLD, F.METAL); b.tri([-0.02, 1.0, 0.588], [w, 2.08, 0.588], [-w, 2.08, 0.588], GOLD, F.METAL); b.pop(); }
    for (let i = 0; i < 8; i++) { b.push(rot(i / 8 * PI * 2)); for (const y of [1.42, 1.96]) { FN.rbox(b, -0.21, y - 0.1, 0.56, 0.21, y + 0.1, 0.84, 0.03, ST2, F.METAL); for (const s of [-1, 1]) b.cyl(s * 0.16, y, 0.84, 0.028, 0.02, 8, GOLD, F.METAL, 'z'); } b.cyl(0, 0, 0.0, 0.01, 0.01, 6, ST3, F.METAL, 'z'); b.pop(); }
    b.cyl(0, 0, -0.47, 1.7, 0.03, 56, GOLD, F.METAL, 'z'); b.cyl(0, 0, -0.49, 1.6, 0.03, 56, ST2, F.METAL, 'z'); for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; b.cyl(Math.cos(a) * 1.95, Math.sin(a) * 1.95, -0.47, 0.07, 0.04, 10, CHR, F.METAL, 'z'); }
    }, d);
    // eight rods: what you see on the face is what holds it in the wall
    this.rods = Array.from({ length: 8 }, (_, i) => { const m = part('rod', (r) => { r.cyl(0, 0.7, 0.7, 0.085, 1.55, 18, CHR, F.METAL, 'y'); r.cyl(0, 2.2, 0.7, 0.125, 0.12, 18, GOLD, F.METAL, 'y'); r.cyl(0, 1.75, 0.1, 0.13, 0.92, 18, CHR, F.METAL, 'y'); }, d); m.rotation.z = i / 8 * PI * 2; return m; });
    // the cam plate that drives them, and the wheel that drives the plate
    this.cam = part('cam', (c) => { c.cyl(0, 0, 0.56, 1.06, 0.26, 48, ST1, F.METAL, 'z'); c.cyl(0, 0, 0.82, 0.98, 0.02, 48, GOLD, F.METAL, 'z'); c.cyl(0, 0, 0.83, 0.92, 0.02, 48, ST2, F.METAL, 'z'); for (let i = 0; i < 8; i++) { c.push(rot((i + 0.5) / 8 * PI * 2)); FN.rbox(c, -0.05, 0.52, 0.845, 0.05, 0.84, 0.862, 0.008, INK); c.pop(); } }, d);
    this.wheel = part('wheel', (w) => { K.vaultWheel(w, 0, 0, 0.84, 0.86, 6, CHR); w.cyl(0, 0, 0.98, 0.13, 0.05, 20, GOLD, F.METAL, 'z'); K.ringZ(w, 0, 0, 0.91, 0.97, 0.5, 0.56, CHR, F.METAL, 40); }, d);
    const lamp = (col) => part('lamp' + col, (l) => { for (let i = 0; i < 4; i++) { const a = PI / 8 + i * PI / 2; l.cyl(Math.cos(a) * 1.7, Math.sin(a) * 1.7, 0.6, 0.085, 0.05, 16, col, F.EMIT, 'z'); } }, d); this.red = lamp(0xff3040); this.green = lamp(0x3dff8b);
    // what stays put: the rail it rolls on (that's how you can tell beforehand), a chock at the end, warning lamps
    const z0 = 0.3 + PULL - 0.1, z1 = 0.5 + PULL + 0.1; part('rail', (f) => { f.boxMM(-ROLL - 1.3, 0.03, z0, 1.5, 0.05, z1, INK, F.RUBBER); for (const z of [z0 - 0.05, z1]) f.boxMM(-ROLL - 1.3, 0.03, z, 1.5, 0.075, z + 0.05, GOLD, F.METAL); for (let x = -ROLL - 1.1; x < 1.4; x += 0.4) f.boxMM(x, 0.05, z0 + 0.05, x + 0.05, 0.058, z1 - 0.05, ST3, F.METAL); for (const s of [-1, 1]) f.boxMM(s * 0.8 - 0.03, 0.04, 0.45, s * 0.8 + 0.03, 0.07, z0 - 0.05, GOLD, F.METAL);
    FN.rbox(f, -ROLL - 1.25, 0.03, z0 - 0.02, -ROLL - 0.98, 0.3, z1 + 0.02, 0.04, 0xf2b51d, F.METAL); for (const s of [-1, 1]) f.cyl(s * 3.62, 5.72, 0.4, 0.13, 0.05, 18, INK, F.METAL, 'z'); }, g);
    this.warn = part('warn', (l) => { for (const s of [-1, 1]) l.sphere(s * 3.62, 5.72, 0.47, 0.11, 0.11, 0.11, 14, 10, 0xffa726, F.EMIT); }, g);
    this.leak = glow(9, 9, 0xffc46a, 'float r = length(vP); a = exp(-abs(r - 2.5) * 2.4) * smoothstep(4.4, 3.0, r) * (0.92 + 0.08 * sin(uTime * 9.0 + vP.x * 3.0));'); this.leak.position.set(0, D.y, 0.7); g.add(this.leak);
    this.spill = glow(13, 7, 0xffbe6a, SPILL(13, 7)); this.spill.rotation.x = -PI / 2; this.spill.position.set(0, 0.055, 0.5 + 3.5); g.add(this.spill);
    const p = this.P(-ROLL - R + 0.1, 0, 0.7), q = this.P(-ROLL + R - 0.1, 0, PULL + 0.9); this.col = D.col || G.city.collider(p[0], p[2], q[0], q[2], 5 * this.k, 'vault', -1); this.reset();
  }
  pose(t, open) {
    let w, b, o, s; // the wheel, the rods, out of the wall, along the rail
    if (open) { w = S(at(t, 0, 1.5)); b = t; o = out(at(t, 2.1, 3.05)); s = S(at(t, 3.1, 4.86)); if (t > 4.86 && t < this.TO) s -= Math.sin((t - 4.86) * 26) * 0.008 * Math.exp(-(t - 4.86) * 9); }
    else { w = 1 - S(at(t, 2.6, 3.4)); b = -t; o = 1 - at(t, 1.52, 2.2) ** 2.4; s = 1 - S(at(t, 0, 1.5)); }
    const d = this.disc, x = ROLL * s; d.position.set(-x, this.D.y + (o > 0 && o < 1 ? Math.sin(t * 41) * 0.004 : 0), PULL * o); d.rotation.z = x / R; this.wheel.rotation.z = w * PI * 4.5; let q = 0;
    this.rods.forEach((m, i) => { const k = open ? S(at(t, 1.25 + (i >> 1) * 0.16, 1.5 + (i >> 1) * 0.16)) : 1 - S(at(t, 2.3 + (i & 1) * 0.16, 2.46 + (i & 1) * 0.16)), r = -0.36 * k; q += k / 8; m.position.set(-Math.sin(m.rotation.z) * r, Math.cos(m.rotation.z) * r, 0); }); this.cam.rotation.z = -q * 0.75; void b;
    const a = Math.min(1, o * 5), u = this.spill.material.uniforms; this.spill.visible = o > 0.001; this.leak.visible = o > 0.001 && s < 0.7; this.leak.material.uniforms.uK.value = a * (1 - at(s, 0, 0.7)) * 0.95; u.uK.value = a * (0.25 + 0.55 * s); u.uX.value.set(Math.max(-2.3, Math.min(2.3, R - 0.3 - x)) * (s > 0 ? 1 : 0) - (s > 0 ? 0 : 2.3), 2.3); if (s <= 0) u.uK.value = a * 0.22;
  }
  sweep() { const o = this.D.out || 2.45; return this.isOpen ? [-R - 0.4 - ROLL * S(at(this.t, 2.9, 4.6)), R + 0.4, -0.2, o] : [-ROLL - R, R + 0.4, -0.5, o]; }
  air() { for (let i = 0; i < 70; i++) { const a = i / 70 * PI * 2 + rand(-0.1, 0.1), c = Math.cos(a), s = Math.sin(a); this.puff(c * 2.5, this.D.y + s * 2.4, 0.6, c * rand(0.6, 1.8), s * rand(0.3, 1.2) - 0.3, rand(1.4, 3.4), rand(0.8, 1.6), rand(0.3, 0.6), 0.2); } for (let i = 0; i < 40; i++) this.puff(rand(-2.4, 2.4), rand(0.1, 0.4), 0.8, rand(-0.8, 0.8), 0.05, rand(0.8, 3.4), rand(1.4, 2.4), rand(0.5, 0.9), 0.16); }
  dust() { const x = this.isOpen ? -ROLL : 0, z = this.isOpen ? 1.6 : 0.6; for (let i = 0; i < 34; i++) this.puff(x + rand(-1.6, 1.6), 0.12, z + rand(-0.2, 0.3), rand(-1.4, 1.4), rand(0.1, 0.6), rand(0.2, 1.8), rand(0.6, 1.2), rand(0.2, 0.45), 0.2); if (this.isOpen) G.weapons.sparks(...this.P(-ROLL - 0.9, 0.2, 1.55), 10); }
  // a look at it, when nobody's shooting
  *film(C) {
    const y = this.D.y, P = (a, b, c, d, e, f) => [...this.P(a, b, c), ...this.P(d, e, f)]; C.cut(...P(2.6, y - 0.5, 6.0, -0.1, y, 0.6)); C.glide(...P(1.8, y - 0.3, 5.2, -0.1, y, 0.6), 0.9); yield () => this.t > 2.0;
    C.cut(...P(5.6, 1.25, 7.4, -0.7, y - 0.1, 0.6)); C.glide(...P(4.2, 1.7, 8.6, -1.3, y - 0.3, 0), 0.55); yield () => !this.busy; yield 0.35;
  }
}

// the same door for a bank: smaller, in the bank's own color, in a steel frame that fills the opening in its vault wall
export function bankDoor(scene, p, wall, col) {
  const big = !!p.giant, k = big ? 0.88 : 0.78, T = big ? 0.5 : 0.4, zf = 0.4, zb = zf - 2 * T / k, w = big ? 3.1 : 2.72, h = big ? 5.3 : 5.12, [x, z] = poiToWorld(p, 0, p.vault.lz + T - zf * k);
  const d = new RoundDoor(scene, { x, z, y: 2.45, fy: 0.15, k, yaw: p.yaw, tone: big ? NAVY : p.small ? 0x0f7a45 : 0x24508f, out: p.small ? 2.2 : 2.45, col }, wall);
  part('frame' + big, (b) => {
    K.holeWall(b, 0, 2.45, zb - 0.02, zf + 0.03, R + 0.05, -w, w, 0, h, 0xa7aeb7, 255, 0x5f656d); K.ringZ(b, 0, 2.45, zf, zf + 0.13, R + 0.05, R + 0.17, 0x7d8691, 255); K.ringZ(b, 0, 2.45, zf + 0.12, zf + 0.15, R + 0.08, R + 0.12, GOLD, F.METAL);
    for (const s of [-1, 1]) for (const y of [0.35, h - 0.32]) b.cyl(s * (w - 0.3), y, zf + 0.03, 0.1, 0.05, 16, CHR, F.METAL, 'z');
  }, d.g); d.visible = true; return d;
}

// ---------------------------------------------------------------- the double one
const HW = 4.4, HH = 5.2, ROWS = [4.62, 4.02, 1.36, 0.76]; // (m: how wide and high a slab is, and where its bars are)
export class SlabDoor extends Door {
  constructor(scene, D, wall) {
    super(scene, D, wall); this.TO = 5.4; this.TS = 3.3; this.LAMP = 2.3;
    this.OPEN = [[0, 'snd', 'vwheel'], [1.15, 'bolt'], [1.42, 'bolt'], [1.69, 'bolt'], [1.96, 'bolt'], [2.3, 'lamp', true], [2.4, 'air'], [2.4, 'jolt', 0.16], [3.0, 'snd', 'vroll'], [4.3, 'way'], [5.0, 'bolt', 0.26], [5.01, 'dust']];
    this.SHUT = [[0, 'snd', 'vroll'], [1.7, 'slam'], [1.95, 'bolt'], [2.12, 'bolt'], [2.29, 'bolt'], [2.46, 'bolt'], [2.5, 'snd', 'vwheel'], [2.55, 'lamp', false]];
    const g = this.g; this.leaves = [-1, 1].map((s) => {
      const L = new THREE.Group(); g.add(L); const b = new GeoBuilder(), bx = (x0, y0, z0, x1, y1, z1, c, f = F.METAL) => b.boxMM(Math.min(s * x0, s * x1), y0, z0, Math.max(s * x0, s * x1), y1, z1, c, f), rb = (x0, y0, z0, x1, y1, z1, r, c, f = F.METAL) => FN.rbox(b, Math.min(s * x0, s * x1), y0, z0, Math.max(s * x0, s * x1), y1, z1, r, c, f);
      bx(0, 0, -0.38, HW, HH, 0, ST3); rb(0.02, 0.06, -0.02, HW - 0.04, HH - 0.06, 0.05, 0.03, ST2); rb(0.3, 0.34, 0.03, HW - 0.32, HH - 0.34, 0.085, 0.03, ST1);
      for (const y of [0.4, HH - 0.43]) bx(0.36, y, 0.085, HW - 0.38, y + 0.03, 0.095, GOLD); bx(HW - 0.41, 0.4, 0.085, HW - 0.38, HH - 0.4, 0.095, GOLD); for (let y = 0.2; y < HH; y += 0.4) b.cyl(s * (HW - 0.18), y, 0.05, 0.045, 0.03, 10, GOLD, F.METAL, 'z'); for (let x = 0.3; x < HW - 0.2; x += 0.42) for (const y of [0.2, HH - 0.2]) b.cyl(s * x, y, 0.05, 0.04, 0.025, 10, CHR, F.METAL, 'z');
      // half of the seal on each: it splits when the door does
      const half = (r, z, c, f = F.METAL) => { for (let k = 0; k < 28; k++) { const a = -PI / 2 + k / 28 * PI, e = -PI / 2 + (k + 1) / 28 * PI, p = (q) => [s * Math.cos(q) * r, 2.7 + Math.sin(q) * r, z]; if (s > 0) b.tri([0, 2.7, z], p(a), p(e), c, f); else b.tri([0, 2.7, z], p(e), p(a), c, f); } };
      half(1.12, 0.1, INK, F.PAINT); half(1.06, 0.106, GOLD); half(0.97, 0.112, NAVY, F.PAINT); half(0.84, 0.118, GOLD); half(0.81, 0.124, NAVY, F.PAINT);
      { // the sun coming up over the bay
        const Y = 2.62, Z = 0.13, T = (p, q, r, c = GOLD) => { const v = [p, q, r].map(([x, y]) => [s * x, Y + y, Z]); if (s > 0) b.tri(v[0], v[1], v[2], c, F.METAL); else b.tri(v[0], v[2], v[1], c, F.METAL); }, P = (g, r) => [Math.sin(g) * r, Math.cos(g) * r];
        for (let k = 0; k < 12; k++) T([0, 0], P((k + 1) / 12 * PI / 2, 0.3), P(k / 12 * PI / 2, 0.3)); T([0, 0.38], [0.04, 0.38], [0, 0.72]); for (const g of [0.36, 0.72, 1.08, 1.42]) T(P(g + 0.1, 0.38), P(g, g === 0.72 ? 0.7 : 0.6), P(g - 0.1, 0.38));
        [[0.7, -0.08], [0.6, -0.2], [0.44, -0.32], [0.24, -0.44]].forEach(([w, y]) => { T([0, y - 0.05], [w, y - 0.025], [0, y]); });
      }
      for (const y of ROWS) for (const x of [0.42, 1.12, 2.4]) { rb(x - 0.11, y - 0.19, 0.07, x + 0.11, y + 0.19, 0.35, 0.025, ST3); b.cyl(s * x, y + 0.13, 0.35, 0.025, 0.015, 8, GOLD, F.METAL, 'z'); b.cyl(s * x, y - 0.13, 0.35, 0.025, 0.015, 8, GOLD, F.METAL, 'z'); }
      b.cyl(s * 3.1, 2.7, 0.08, 0.76, 0.03, 40, GOLD, F.METAL, 'z'); b.cyl(s * 3.1, 2.7, 0.08, 0.7, 0.05, 40, ST2, F.METAL, 'z'); mesh(b, L);
      const w = new GeoBuilder(); K.vaultWheel(w, 0, 0, 0, 0.56, 5, CHR); K.ringZ(w, 0, 0, 0.08, 0.13, 0.34, 0.39, CHR, F.METAL, 32); const W = mesh(w, L); W.position.set(s * 3.1, 2.7, 0.13); return { s, L, W, bars: [] };
    });
    const r = new GeoBuilder(); r.cyl(-1.3, 0, 0, 0.1, 2.6, 20, CHR, F.METAL, 'x'); for (const x of [-1.32, -0.03, 1.26]) r.cyl(x, 0, 0, 0.112, 0.06, 20, GOLD, F.METAL, 'x'); const rg = r.build(); ROWS.forEach((y, i) => { const l = this.leaves[i & 1], m = new THREE.Mesh(rg, MAT.lite); m.position.set(0, y, 0.215); l.L.add(m); l.bars.push({ m, i }); });
    const lamp = (col) => { const q = new THREE.Group(); for (const l of this.leaves) { const b = new GeoBuilder(); b.boxMM(Math.min(l.s * 1.5, l.s * 2.0), 2.64, 0.09, Math.max(l.s * 1.5, l.s * 2.0), 2.76, 0.105, col, F.EMIT); const m = mesh(b, null); l.L.add(m); (q.ms = q.ms || []).push(m); } return { set visible(v) { q.ms.forEach((m) => { m.visible = v; }); } }; }; this.red = lamp(0xff3040); this.green = lamp(0x3dff8b);
    const f = new GeoBuilder(); f.boxMM(-HW, 0.03, -0.3, HW, 0.045, 0.06, INK, F.RUBBER); for (const z of [-0.32, 0.05]) f.boxMM(-HW, 0.03, z, HW, 0.055, z + 0.03, GOLD, F.METAL); for (const s of [-1, 1]) f.cyl(s * 4.75, 5.9, 0.4, 0.15, 0.05, 18, INK, F.METAL, 'z'); mesh(f, g);
    const l = new GeoBuilder(); for (const s of [-1, 1]) l.sphere(s * 4.75, 5.9, 0.48, 0.12, 0.12, 0.12, 14, 10, 0xffa726, F.EMIT); this.warn = mesh(l, g);
    this.leak = glow(5, 5.6, 0xe8f0ff, 'a = exp(-max(0.0, max(uX.x - vP.x, vP.x - uX.y)) * 4.5) * smoothstep(2.75, 2.2, abs(vP.y));'); this.leak.position.set(0, HH / 2, 0.42); g.add(this.leak);
    this.spill = glow(16, 8, 0xdfe9ff, SPILL(16, 8)); this.spill.rotation.x = -PI / 2; this.spill.position.set(0, 0.055, 0.1 + 4); g.add(this.spill); this.reset();
  }
  pose(t, open) {
    let w, o; // the wheels, and how far the slabs are into the walls
    if (open) { w = S(at(t, 0, 1.4)); o = 0.045 * out(at(t, 2.4, 2.65)) + 0.955 * S(at(t, 3.0, 5.0)); if (t > 5.0 && t < this.TO) o -= Math.sin((t - 5) * 28) * 0.004 * Math.exp(-(t - 5) * 9); }
    else { w = 1 - S(at(t, 2.5, 3.3)); o = 1 - S(at(t, 0, 1.75)) ; o = t >= 1.7 ? 0 : Math.max(0, o * 1.004 - 0.004); }
    for (const l of this.leaves) { l.L.position.x = l.s * HW * o; l.W.rotation.z = l.s * w * PI * 4; for (const { m, i } of l.bars) { const k = open ? S(at(t, 1.0 + i * 0.27, 1.32 + i * 0.27)) : 1 - S(at(t, 1.82 + i * 0.17, 2.0 + i * 0.17)); m.position.x = l.s * 1.56 * k; m.rotation.x = k * 2.2; } }
    const X = HW * o, a = Math.min(1, o * 24), u = this.spill.material.uniforms; this.spill.visible = o > 0.0005; this.leak.visible = o > 0.0005 && o < 0.5; for (const q of [u, this.leak.material.uniforms]) q.uX.value.set(-X, X); u.uK.value = a * (0.4 + 0.25 * o); this.leak.material.uniforms.uK.value = a * 0.75 * (1 - at(o, 0.05, 0.5));
  }
  sweep() { return [-HW - 0.3, HW + 0.3, -0.8, 1.05]; }
  air() { for (let i = 0; i < 80; i++) this.puff(rand(-0.12, 0.12), rand(0.1, 5), 0.3, rand(-1, 1), rand(-0.5, 0.3), rand(1.4, 3.8), rand(0.8, 1.7), rand(0.3, 0.6), 0.18); for (let i = 0; i < 34; i++) this.puff(rand(-0.4, 0.4), rand(0.1, 0.4), 0.4, rand(-1.8, 1.8), 0.05, rand(1, 3), rand(1.4, 2.4), rand(0.5, 0.9), 0.16); }
  dust() { for (let i = 0; i < 38; i++) this.puff(this.isOpen ? (i % 2 ? 1 : -1) * rand(4, 4.5) : rand(-0.3, 0.3), this.isOpen ? rand(0.1, 0.6) : rand(0.1, 5), 0.4, rand(-0.9, 0.9), rand(-0.3, 0.5), rand(0.4, 1.8), rand(0.6, 1.2), rand(0.2, 0.42), 0.2); }
  *film(C) {
    const { x, z } = this.D; C.cut(x + 2.4, 2.1, z + 5.6, x + 0.3, 2.75, z); C.glide(x + 1.5, 2.3, z + 4.9, x, 2.7, z, 0.8); yield () => this.t > 2.3;
    C.cut(x + 0.6, 1.15, z + 7.6, x, 2.6, z); C.glide(x, 1.5, z + 9.8, x, 2.2, z - 3, 0.5); yield () => !this.busy; yield 0.35;
  }
}
