// A dive: you go in off the deck, the sea closes over you and this takes over. The site (reef.js) stands far away from
// the city; the surface is y 0 there and your boat's hull floats on it. Swim with the stick / WASD where you look, jump
// goes up, C goes down, sprint kicks (and eats air). Small finds are picked up, chests and safes pried open, mounds in
// the sand dug out. Barracuda and sharks can be jabbed away. Friends who go in on the same wreck are down there too.
import * as THREE from './three.js';
import { G, bus, clamp, angDiff, smooth, rand, lerp, fmtMoney, escapeHtml, noKeys, how } from './game.js';
import { GeoBuilder, F, vehicleGeo, MODELS } from './models.js';
import { U } from './render.js';
import { rbox } from './furniture.js';
import { pipe } from './cars.js';
import { SU, X0, Z0, seaMat, waterDome, godRays, buildSite, lootGeo, fishGeo, rnd } from './reef.js';

const PI = Math.PI;
// [name, weight, model, big: lid model]
const STEEL = [["Ship's bell", 1.4, 'bell'], ['Brass porthole', 0.8, 'port'], ['Compass binnacle', 1.0, 'compass'], ['Crate of spices', 0.6, 'crate'], ['Pocket watch', 0.5, 'watch'], ['Silver dollars', 0.5, 'silver']];
const WOOD = [['Gold doubloons', 1.0, 'coins'], ['Silver bars', 1.2, 'sbar'], ['Gold bars', 2.4, 'bar'], ['Emeralds', 1.6, 'gem'], ['Astrolabe', 2.0, 'astro'], ['Gold chain', 1.1, 'chain'], ['Pieces of eight', 0.6, 'silver']];
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _one = new THREE.Vector3(1, 1, 1);

// ------------------------------------------------------------------ what a diver wears
let KIT = null;
function kit() {
  if (KIT) return KIT;
  const b = new GeoBuilder(), f = new GeoBuilder(); // standing, facing +z, feet at 0
  for (const s of [-1, 1]) { b.cyl(s * 0.095, 0.98, -0.25, 0.082, 0.5, 14, 0xf2b81e); b.sphere(s * 0.095, 1.48, -0.25, 0.082, 0.05, 0.082, 12, 5, 0xf2b81e); b.cyl(s * 0.095, 1.51, -0.25, 0.03, 0.07, 8, 0x9aa2a8); }
  rbox(b, -0.2, 0.98, -0.18, 0.2, 1.46, -0.12, 0.02, 0x16181c); for (const y of [1.08, 1.34]) b.boxMM(-0.2, y, -0.34, 0.2, y + 0.04, -0.17, 0x16181c);
  for (const s of [-1, 1]) { pipe(b, [[s * 0.14, 1.44, -0.13], [s * 0.15, 1.5, 0.0], [s * 0.15, 1.4, 0.13], [s * 0.17, 1.1, 0.14], [s * 0.18, 1.0, -0.1]], 0.028, 6, 0x23272e); }
  pipe(b, [[0.09, 1.56, -0.25], [0.21, 1.56, -0.12], [0.17, 1.6, 0.06], [0.03, 1.585, 0.14]], 0.014, 6, 0x101216); b.cyl(0, 1.575, 0.12, 0.034, 0.05, 10, 0x1b1e24, 255, 'z');
  rbox(b, -0.085, 1.635, 0.085, 0.085, 1.735, 0.135, 0.02, 0x0e1014); rbox(b, -0.07, 1.65, 0.13, 0.07, 1.722, 0.142, 0.012, 0x3fb8d8); b.cyl(0.115, 1.56, 0.03, 0.011, 0.26, 8, 0xff6a2a);
  // a fin: hangs down from the ankle, toes pointed
  for (const [w0, w1, y0, y1, z0, z1] of [[0.055, 0.075, 0.06, -0.08, 0.05, 0.05], [0.075, 0.115, -0.08, -0.34, 0.05, 0.075], [0.115, 0.1, -0.34, -0.5, 0.075, 0.11]]) { const A = [-w0, y0, z0], B = [w0, y0, z0], C = [w1, y1, z1], D = [-w1, y1, z1], k = y1 > -0.1 ? 0x16181c : 0xff6a2a; f.quad(D, C, B, A, k); f.quad(A, B, C, D, k); }
  f.boxMM(-0.05, -0.04, -0.05, 0.05, 0.05, 0.09, 0x16181c);
  const mat = seaMat(); mat.uniforms.uLamp = { value: 0 }; return (KIT = { body: b.build(), fin: f.build(), mat }); // (your own lamp doesn't light your back)
}
class Outfit { // the kit on one diver: rides on their root, the fins on their shins (the legs of the swim pose, characters.js)
  constructor(g) { const K = kit(); this.m = [K.body, K.fin, K.fin].map((geo) => { const m = new THREE.Mesh(geo, K.mat); m.matrixAutoUpdate = false; m.frustumCulled = false; g.add(m); return m; }); }
  place(c) {
    const P = c.pose, p = P.diveP || 0; _e.set(PI / 2 - p, c.yaw, 0, 'YXZ'); _q.setFromEuler(_e); const L = 0.95, h = Math.cos(p);
    _m.compose(_v.set(c.x - Math.sin(c.yaw) * h * L, c.y - Math.sin(p) * L, c.z - Math.cos(c.yaw) * h * L), _q, _one); this.m[0].matrix.copy(_m); const [a, b] = diveLegs(P);
    for (const s of [0, 1]) { const q = s ? b : a; this.m[1 + s].matrix.copy(_m).multiply(_m2.makeTranslation(s ? -0.1 : 0.1, 0.92, 0)).multiply(_m2.makeRotationX(q[0])).multiply(_m2.makeTranslation(0, -0.43, 0)).multiply(_m2.makeRotationX(q[1])).multiply(_m2.makeTranslation(0, -0.42, 0)); }
    for (const m of this.m) m.visible = !c.hidden;
  }
  hide() { for (const m of this.m) m.visible = false; }
}
export function diveLegs(P) { const s = Math.sin(P.phase * 1.5), k = 0.3 + 0.7 * (P.kick || 0); return [[s * 0.42 * k + 0.05, 0.1 + Math.max(0, -s) * 0.5 * k], [-s * 0.42 * k + 0.05, 0.1 + Math.max(0, s) * 0.5 * k]]; }

// ------------------------------------------------------------------ points: bubbles, drifting specks, glints
function points(n, kind) {
  const g = new THREE.BufferGeometry(), P = new Float32Array(n * 3), A = new Float32Array(n * 2); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('q', new THREE.BufferAttribute(A, 2));
  const wrap = kind === 'snow' ? 'vec3 c = position * 26.0 + vec3(uTime * 0.12, -uTime * 0.09, uTime * 0.07); p = mod(c - uCam, 26.0) - 13.0 + uCam;' : '';
  const frag = kind === 'bubble' ? 'float r = length(d); if (r > 0.5) discard; float e = smoothstep(0.26, 0.46, r) * (1.0 - smoothstep(0.46, 0.5, r)), h = smoothstep(0.14, 0.0, length(d - vec2(-0.16, -0.18))); a *= 0.16 + e * 0.75 + h; c = vec3(0.78, 0.95, 1.0);'
    : kind === 'snow' ? 'a *= smoothstep(0.5, 0.1, length(d)); c = vec3(0.72, 0.9, 0.92);'
      : 'float s = max(0.0, 1.0 - 11.0 * abs(d.x) ) * max(0.0, 1.0 - 2.0 * abs(d.y)) + max(0.0, 1.0 - 11.0 * abs(d.y)) * max(0.0, 1.0 - 2.0 * abs(d.x)) + 0.7 * smoothstep(0.18, 0.0, length(d)); a *= s; c = vec3(1.0, 0.88, 0.5);';
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: kind === 'glint' ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { uTime: U.uTime, uH: { value: 800 }, ...SU },
    vertexShader: `attribute vec2 q; varying float vA; uniform float uTime; uniform float uH; uniform vec3 uCam; void main() { vec3 p = position; ${wrap} vec4 v = viewMatrix * vec4(p, 1.0); float d = max(0.3, -v.z); vA = q.y * smoothstep(0.3, 1.2, d) * exp(-d * ${kind === 'snow' ? '0.10' : '0.035'}); gl_PointSize = q.y <= 0.0 ? 0.0 : clamp(q.x * uH / d, 1.0, 90.0); gl_Position = projectionMatrix * v; }`,
    fragmentShader: `varying float vA; uniform float uLin; void main() { vec2 d = gl_PointCoord - 0.5; float a = vA; vec3 c; ${frag} if (a < 0.004) discard; gl_FragColor = vec4(uLin > 0.5 ? pow(c, vec3(2.2)) : c, a); }` }));
  m.frustumCulled = false; m.renderOrder = 8; return { m, P, A, n };
}

// ------------------------------------------------------------------ the animals
class Beast {
  constructor(D, kind, size, at, o = {}) {
    this.D = D; this.kind = kind; this.size = size; this.m = new THREE.Mesh(fishGeo(kind), seaMat({ bend: o.bend === undefined ? 4 : o.bend })); this.m.scale.setScalar(size); D.g.add(this.m);
    this.p = new THREE.Vector3(at[0], at[1], at[2]); this.d = new THREE.Vector3(1, 0, 0); this.r = o.r || 16; this.a = o.a || 0; this.y = at[1]; this.sp = o.sp || 1; this.dir = o.dir || 1; this.mode = 'patrol'; this.t = 0; this.want = 0; this.turn = o.turn || 1.6; this.home = o.home || [0, 0];
  }
  go(tx, ty, tz, sp, dt) { // turn towards a point and swim
    const D = this.D; _v.set(tx - this.p.x, ty - this.p.y, tz - this.p.z); if (_v.lengthSq() > 1e-4) { _v.normalize(); this.d.lerp(_v, Math.min(1, dt * this.turn)).normalize(); }
    this.p.addScaledVector(this.d, sp * dt); const g = D.site.H(this.p.x, this.p.z) + this.size * 0.28; if (this.p.y < g) { this.p.y = g; this.d.y = Math.max(this.d.y, 0.1); } this.p.y = Math.min(this.p.y, -1.2);
    this.m.position.set(X0 + this.p.x, this.p.y, Z0 + this.p.z); this.m.lookAt(X0 + this.p.x + this.d.x, this.p.y + this.d.y, Z0 + this.p.z + this.d.z); if (this.m.material.uniforms.uBend.value) this.m.material.uniforms.uBend.value = 3 + sp * 0.8;
  }
  update(dt) {
    const D = this.D, c = G.player.char, x = c.x - X0, y = c.y, z = c.z - Z0; this.t += dt; const hunter = this.kind === 'shark' || this.kind === 'cuda', dx = x - this.p.x, dy = y - this.p.y, dz = z - this.p.z, dd = Math.hypot(dx, dy, dz);
    if (this.mode === 'flee') { this.go(this.p.x - dx * 4, this.p.y + 2, this.p.z - dz * 4, this.sp * 3.4, dt); if ((this.want -= dt) <= 0 || dd > 46) { this.mode = 'patrol'; this.want = 0; } return; }
    if (this.mode === 'charge') {
      this.go(x, y, z, this.kind === 'shark' ? 7.4 : 8.5, dt); this.chT += dt;
      if (dd < (this.kind === 'shark' ? 1.7 : 1.1)) { D.bitten(this); this.flee(this.kind === 'shark' ? 18 : 20); } else if (this.chT > 5) this.flee(6); return;
    }
    this.a += this.dir * this.sp / this.r * dt; let tx = this.home[0] + Math.cos(this.a) * this.r, ty = this.y + Math.sin(this.t * 0.23) * 2, tz = this.home[1] + Math.sin(this.a) * this.r, sp = this.sp;
    if (hunter && !D.ending && D.t > 6) { // curious, then keen: noise, blood and shiny things draw them in
      const see = this.kind === 'shark' ? 24 : 11; if (dd < see) this.want += dt * (this.kind === 'shark' ? 0.045 + (D.bleed > 0 ? 0.2 : 0) + (D.fast ? 0.05 : 0) + (D.busy ? 0.05 : 0) : D.got ? 0.055 : 0.025); else this.want = Math.max(0, this.want - dt * 0.1);
      if (this.want > 0.45) { const a = Math.atan2(this.p.z - z, this.p.x - x) + this.dir * 0.5; tx = x + Math.cos(a) * 7; ty = y + 1; tz = z + Math.sin(a) * 7; sp = this.sp * 1.6; }
      if (this.want > 1) { this.want = 0; this.mode = 'charge'; this.chT = 0; D.say(this.kind === 'shark' ? (how('Shark! Turn to it and jab', 'Shark! Face it and jab (click)', 'Shark! Face it and jab with {R2}')) : 'Barracuda! Jab it away', true); bus.emit('sound', 'wanted'); }
    } else if (!hunter && dd < 4.5) { tx = this.p.x - dx * 3; ty = this.p.y - dy; tz = this.p.z - dz * 3; sp *= 2.4; }
    this.go(tx, ty, tz, sp, dt);
  }
  flee(t) { this.mode = 'flee'; this.want = t; }
}
class School { // a cloud of small fish round a point that wanders; it opens up when you swim into it
  constructor(D, n, tint, size, R, home, r, y, sp) {
    this.D = D; this.n = n; this.home = home; this.r = r; this.y = y; this.sp = sp; this.a = R() * 6.28; this.open = 0; this.p = new THREE.Vector3();
    this.m = new THREE.InstancedMesh(fishGeo('small'), seaMat({ bend: 11 }), n); this.m.frustumCulled = false; const c = new THREE.Color(); this.f = [];
    for (let i = 0; i < n; i++) { c.setHex(tint[i % tint.length]); this.m.setColorAt(i, c); const u = R() * 6.28, q = Math.sqrt(R()); this.f.push([Math.cos(u) * q * 1.9, (R() - 0.5) * 1.6, Math.sin(u) * q * 2.8, R() * 6.28, size * (0.75 + R() * 0.5)]); } D.g.add(this.m);
  }
  update(dt) {
    const D = this.D, c = G.player.char, t = D.t; this.a += this.sp / this.r * dt * (1 + this.open * 2.2); const px = this.home[0] + Math.cos(this.a) * this.r, pz = this.home[1] + Math.sin(this.a) * this.r, yaw = Math.atan2(-Math.sin(this.a), Math.cos(this.a)), gy = D.site.H(px, pz) + 1.4, py = Math.max(gy, this.y + Math.sin(t * 0.2 + this.r));
    const near = Math.hypot(c.x - X0 - px, c.y - py, c.z - Z0 - pz); this.open = smooth(this.open, near < 5 ? 1 : 0, near < 5 ? 5 : 0.7, dt); const cs = Math.cos(yaw), sn = Math.sin(yaw), k = 1 + this.open * 1.7;
    for (let i = 0; i < this.n; i++) { const [ox, oy, oz, ph, s] = this.f[i], w = Math.sin(t * 0.9 + ph) * 0.3, X = (ox + w) * k, Z = (oz + Math.cos(t * 0.7 + ph) * 0.3) * k; _e.set(0, yaw + Math.sin(t * 0.8 + ph) * 0.25 + this.open * ox * 0.5, 0); _q.setFromEuler(_e); _m.compose(_v.set(X0 + px + X * cs + Z * sn, py + oy * k + w * 0.5, Z0 + pz - X * sn + Z * cs), _q, _w.set(s, s, s)); this.m.setMatrixAt(i, _m); } this.m.instanceMatrix.needsUpdate = true;
  }
}

// ------------------------------------------------------------------ the dive
export class Dive {
  // w: the wreck, from: { v, spot [x, y, z], ry, x, z } where you went in, air: seconds, left: how much is still down there
  constructor(sea, w, from, air, left) {
    const R = G.R, P = G.player, c = P.char, low = !R.q.ultra && !R.q.aa || !!R.q.perf; Object.assign(this, { sea, w, from, air, airMax: air, left0: left, t: 0, got: 0, bagV: 0, hurtT: 0, bleed: 0, choke: 0, jabT: 0, ending: 0, auto: false, items: [], low, mvT: 0, breath: 0, vx: 0, vy: -2.6, vz: 0 });
    this.g = new THREE.Group(); G.R.scene.add(this.g); const S = this.site = buildSite(w.id, low); this.g.add(S.mesh); this.dome = waterDome(); this.dome.scale.setScalar(95); this.g.add(this.dome); this.rays = godRays(low ? 8 : 18); this.rays.position.set(X0, 0, Z0); this.g.add(this.rays);
    this.snow = points(low ? 160 : 520, 'snow'); this.bub = points(low ? 90 : 190, 'bubble'); this.bi = 0; this.bl = Array.from({ length: this.bub.n }, () => ({ l: 0, x: 0, y: 0, z: 0, s: 0, p: 0 })); for (let i = 0; i < this.snow.n; i++) { for (let k = 0; k < 3; k++) this.snow.P[i * 3 + k] = Math.random(); this.snow.A[i * 2] = rand(0.012, 0.04); this.snow.A[i * 2 + 1] = rand(0.25, 0.8); } this.g.add(this.snow.m, this.bub.m);
    this.loot(); this.animals(); this.boat();
    this.fits = [new Outfit(this.g)];
    // the room: friends on the same wreck share it
    this.room = { name: w.name, netKey: 'dive:' + w.id, dive: true, camMax: 4, anchor: [w.x, w.z], lights: [], mood: { tint: [0.5, 0.86, 1.0], sky: 0x6fc4d8, amb: 1.5 } };
    this.cam = P.camMode; P.camMode = 0; P.interior = this.room; P.endDriveBy && P.endDriveBy(); P.aiming = false;
    this.off = [R.water.visible, R.sky.visible]; R.water.visible = R.sky.visible = false; R.fogOverride = new THREE.Color(0x0b4a62); SU.uLin.value = R.ultra ? 1 : 0; SU.uDay.value = 1 - U.uNight.value * 0.8;
    // in the water just under the boat, looking down at the wreck
    const a = from.yaw; c.x = X0 + this.hull[0] + Math.sin(a) * 4; c.z = Z0 + this.hull[1] + Math.cos(a) * 4; c.y = -1.8; c.yaw = a; c.deck = null; c.vehicle = null; c.vx = c.vz = c.vy = 0; c.swimming = true; c.floorRef = null; c.pose.activity = null; c.pose.diveP = -1.1; c.pose.kick = 0; P.camYaw = Math.atan2(X0 - c.x, Z0 - c.z); P.camPitch = 0.55; this.p = c.pose; this.dp = -1.1;
    for (let i = 0; i < 60; i++) this.bubble(c.x + rand(-0.8, 0.8), c.y + rand(-0.4, 1.4), c.z + rand(-0.8, 0.8), rand(0.03, 0.12)); this.hud(true); bus.emit('sound', 'bubbles');
    this.say(how('Swim where you look. Up is on the right', 'WASD to swim where you look · Space up · C down · Shift to kick', 'Swim where you look. {x} goes up, {o} down, press {L3} to kick'));
  }
  loot() {
    const S = this.site, R = rnd(S.seed + 77), kinds = S.kind === 'steel' ? STEEL : WOOD, pool = this.w.value * this.left0 * rand(0.88, 1.12); let w = 0, k0 = Math.floor(R() * kinds.length);
    S.spots.forEach(([lx, ly, lz, kind], i) => {
      const big = kind === 'big', sand = kind === 'sand', k = big ? (S.kind === 'steel' ? ["Captain's safe", 3.2, 'safe'] : ['Treasure chest', 5, 'chest']) : kinds[(k0 + i * (1 + (i >> 2)) + (R() * 2 | 0)) % kinds.length], p = S.at(lx, ly, lz), g = S.H(p[0], p[2]), y = sand ? g - 0.02 : Math.max(p[1], g), grp = new THREE.Group(), it = { n: k[0], w: k[1] * (sand ? 0.8 : 1), big, sand, x: p[0], y, z: p[2], got: false, hold: 0, g: grp };
      const add = (geo) => { const m = new THREE.Mesh(lootGeo(geo), seaMat()); grp.add(m); return m; };
      if (big) { it.m = add(k[2] + 'B'); it.lid = add(k[2] + 'L'); if (k[2] === 'chest') it.lid.position.set(0, 0.42, -0.32); else it.lid.position.set(-0.31, 0.43, 0.31); } else { it.m = add(k[2]); if (sand) { it.mound = add('mound'); it.m.visible = false; } }
      grp.position.set(X0 + p[0], y, Z0 + p[2]); grp.rotation.set(sand || big ? 0 : (R() - 0.5) * 0.3, R() * 6.28, sand ? 0 : (R() - 0.5) * 0.25); if (!big && !sand) grp.scale.setScalar(1.25); this.g.add(grp); this.items.push(it); w += it.w;
    });
    for (const it of this.items) it.v = Math.max(50, Math.round(pool * it.w / w / 10) * 10);
    const n = this.items.length; this.gl = points(n, 'glint'); this.items.forEach((it, i) => { this.gl.P.set([X0 + it.x, it.y + (it.big ? 0.5 : 0.22), Z0 + it.z], i * 3); }); this.g.add(this.gl.m);
  }
  animals() {
    const S = this.site, R = rnd(S.seed + 9), L = S.o.L, v = this.w.value, low = this.low; this.beasts = []; this.schools = [];
    const B = (...a) => { const b = new Beast(this, ...a); this.beasts.push(b); return b; }, at = (r, y) => { const a = R() * 6.28; return [Math.cos(a) * r, y, Math.sin(a) * r]; };
    for (let i = 0; i < (low ? 1 : 3); i++) { const h = [(R() - 0.5) * 22, (R() - 0.5) * L]; B('grouper', 0.9 + R() * 0.6, at(8, -24.6), { r: 3.5 + R() * 5, a: R() * 6, sp: 0.55, home: h, bend: 3, dir: R() < 0.5 ? 1 : -1 }); }
    B('turtle', 1.35, at(20, -14), { r: 20 + R() * 8, a: R() * 6, sp: 1.0, bend: 0, turn: 0.8 }); if (!low) B('ray', 2.3, at(26, -21), { r: 27, a: R() * 6, sp: 1.6, bend: 0, turn: 0.8, dir: -1 });
    for (let i = 0; i < (v > 60000 ? 2 : 1); i++) B('cuda', 1.5, at(12, -19), { r: 11 + i * 6, a: R() * 6, sp: 2.1, dir: i ? -1 : 1, turn: 3.4 });
    for (let i = 0; i < (v > 200000 ? 2 : v > 40000 ? 1 : 0); i++) B('shark', 3.1 + R() * 0.7, at(30, -16), { r: 25 + i * 8, a: R() * 6, sp: 2.3, dir: i ? 1 : -1, turn: 1.9 });
    const T = [[0xffd23f, 0xffc21a], [0x3fa9f5, 0x2f7fe0, 0x58c8ff], [0xff8a4a, 0xffb070], [0xd6e2ea, 0xb8c8d4], [0xe85aa0, 0xb04ae0]], N = low ? 2 : 5; for (let i = 0; i < N; i++) this.schools.push(new School(this, low ? 18 : 34, T[(i + S.seed) % 5], 0.3 + R() * 0.28, R, [(R() - 0.5) * 26, (R() - 0.5) * L * 0.8], 6 + R() * 12, -25 + R() * 14, 0.7 + R() * 0.7));
  }
  // your own hull on the surface, and the anchor line down to the sand: the way home
  boat() {
    const v = this.from.v, name = v && (v.def.model || v.type), S = this.site, off = [S.o.W + 6, 5]; this.hull = [off[0] * Math.cos(S.yaw) + off[1] * Math.sin(S.yaw), -off[0] * Math.sin(S.yaw) + off[1] * Math.cos(S.yaw)];
    const a = this.from.yaw - this.from.ry, [hx, hz] = this.hull; let geo = null; try { geo = MODELS[name] ? MODELS[name].parts[0].geo : vehicleGeo(name); } catch (e) { /* no model: just the line */ }
    if (geo) { const m = new THREE.Mesh(geo, seaMat({ tint: v.paint.getHex() })); m.position.set(X0 + hx, 0, Z0 + hz); m.rotation.y = a; this.g.add(m); this.hm = m; }
    const l = v ? v.def.len * 0.46 : 2, bx = hx + Math.sin(a) * l, bz = hz + Math.cos(a) * l, ex = bx + 2.5, ez = bz + 1.5, ey = S.H(ex, ez) + 0.1, b = new GeoBuilder(), n = 14; this.line = [ex, ez]; let p = [bx, 0.6, bz];
    for (let i = 1; i <= n; i++) { const t = i / n, q = [lerp(bx, ex, t * t * 0.6 + t * 0.4), lerp(0.6, ey, t), lerp(bz, ez, t * t * 0.6 + t * 0.4)]; pipe(b, [p, q], 0.025, 5, i > n - 3 ? 0x6a6f72 : 0xe8e2cc); if (i % 2 === 0) b.sphere(q[0], q[1], q[2], 0.07, 0.11, 0.07, 8, 6, 0xff7a2a, F.EMIT); p = q; } pipe(b, [[ex, ey, ez], [ex + 0.9, ey, ez + 0.3]], 0.045, 6, 0x5a6064); for (const s of [-1, 1]) pipe(b, [[ex, ey, ez], [ex + 0.25, ey + 0.05, ez + s * 0.42]], 0.05, 6, 0x5a6064);
    const m = new THREE.Mesh(b.build(), seaMat()); m.position.set(X0, 0, Z0); this.g.add(m);
  }
  bubble(x, y, z, s) { const b = this.bl[this.bi = (this.bi + 1) % this.bl.length]; b.x = x; b.y = y; b.z = z; b.s = s; b.l = 1; b.p = Math.random() * 6; }
  say(text, bad = false) { this.flash = { text, bad, t: bad ? 2.4 : 3.6 }; }

  // ------------------------------------------------------------ swimming (from player.update)
  blocked(x, y, z, r) { // the wreck's walls: a push out of the box you're in, in its own frame
    const S = this.site, [lx, lz] = S.inv(x, z), ly = y - S.base; for (const w of S.cols) { if (lx < w[0] - r || lx > w[1] + r || ly < w[2] - r || ly > w[3] + r || lz < w[4] - r || lz > w[5] + r) continue; const q = [lx - w[0] + r, w[1] + r - lx, ly - w[2] + r, w[3] + r - ly, lz - w[4] + r, w[5] + r - lz], m = Math.min(...q), k = q.indexOf(m), d = [0, 0, 0]; d[k >> 1] = k & 1 ? m : -m; const [ax, , az] = S.at(d[0], 0, d[2]); return [ax, d[1], az]; }
    return null;
  }
  step(dt, input) {
    const P = G.player, c = P.char, p = c.pose, S = this.site; if (this.ending) { c.animate(dt); return; }
    const yw = P.camYaw, cp = Math.cos(P.camPitch), fx = Math.sin(yw) * cp, fy = -Math.sin(P.camPitch), fz = Math.cos(yw) * cp, mv = input.move; let wx = fx * mv.y - Math.cos(yw) * mv.x, wy = fy * mv.y + (input.held.jump ? 1 : 0) - (input.held.lookBack ? 1 : 0), wz = fz * mv.y + Math.sin(yw) * mv.x, m = Math.hypot(wx, wy, wz); if (m > 1) { wx /= m; wy /= m; wz /= m; m = 1; }
    if (this.auto) { const [lx, lz] = this.line, dx = X0 + this.hull[0] - c.x, dz = Z0 + this.hull[1] - c.z, d = Math.hypot(dx, dz) || 1; void lx; void lz; wx = dx / d * Math.min(1, d / 8) * 0.8; wz = dz / d * Math.min(1, d / 8) * 0.8; wy = 1; m = 1; }
    this.fast = (input.held.sprint || this.auto) && m > 0.2; const sp = this.auto ? 5.2 : this.fast ? 4.7 : 3.0, k = 1 - Math.exp(-(m > 0.05 ? 2.6 : 1.5) * dt); this.vx += (wx * sp - this.vx) * k; this.vy += (wy * sp - this.vy) * k; this.vz += (wz * sp - this.vz) * k;
    let x = c.x - X0 + this.vx * dt, y = c.y + this.vy * dt + Math.sin(this.t * 1.2) * 0.04 * dt, z = c.z - Z0 + this.vz * dt; const b = this.blocked(x, y, z, 0.42); if (b) { x += b[0]; y += b[1]; z += b[2]; if (b[1]) this.vy *= 0.3; else { this.vx *= 0.6; this.vz *= 0.6; } }
    const g = S.H(x, z) + 0.5; if (y < g) { y = g; this.vy = Math.max(0, this.vy); if (Math.hypot(this.vx, this.vz) > 2 && Math.random() < dt * 10) this.bubble(X0 + x, y - 0.4, Z0 + z, 0.03); } const r = Math.hypot(x, z); if (r > 80) { x *= 80 / r; z *= 80 / r; } if (y > -0.5) { y = -0.5; this.vy = Math.min(0, this.vy); }
    c.x = X0 + x; c.y = y; c.z = Z0 + z; c.vx = this.vx; c.vz = this.vz; c.vy = 0; c.grounded = c.swimming = true; c.sneaking = false; P.lastVy = 0;
    const v = Math.hypot(this.vx, this.vy, this.vz), hv = Math.hypot(this.vx, this.vz); if (v > 0.6 && m > 0.05) { if (hv > 0.35) c.yaw += angDiff(Math.atan2(this.vx, this.vz), c.yaw) * Math.min(1, dt * 4.5); this.dp = smooth(this.dp, Math.atan2(this.vy, Math.max(hv, 0.3)), 4, dt); } else { this.dp = smooth(this.dp, 0.62, 1.6, dt); if (this.jabT > 0 || this.busy) c.yaw += angDiff(yw, c.yaw) * Math.min(1, dt * 6); }
    p.diveP = this.dp; p.kick = smooth(p.kick || 0, m * (this.fast ? 1 : 0.6), 5, dt); c.weapon = null; p.activity = null; c.animate(dt); p.phase += dt * (this.fast ? 4 : 1.2) * m; this.jabT -= dt; p.jab = Math.max(0, this.jabT / 0.5);
    if (input.firePressed && this.jabT <= 0) this.jab(fx, fy, fz); if (y > -0.75 && this.t > 2 && (wy > 0.05 || this.auto)) this.finish(false);
    this.hands = input.held.use;
  }
  jab(fx, fy, fz) {
    const c = G.player.char; this.jabT = 0.55; bus.emit('sound', 'bubbles'); for (let i = 0; i < 6; i++) this.bubble(c.x + fx * 1.2 + rand(-0.2, 0.2), c.y + fy * 1.2, c.z + fz * 1.2 + rand(-0.2, 0.2), rand(0.02, 0.05));
    for (const b of this.beasts) { if (b.kind !== 'shark' && b.kind !== 'cuda' || b.mode === 'flee') continue; const dx = X0 + b.p.x - c.x, dy = b.p.y - c.y, dz = Z0 + b.p.z - c.z, d = Math.hypot(dx, dy, dz); if (d < b.size * 0.5 + 2.6 && (dx * fx + dy * fy + dz * fz) / (d || 1) > 0.25) { b.flee(b.kind === 'shark' ? 26 : 16); bus.emit('sound', 'punch'); this.say(b.kind === 'shark' ? 'Right on the nose. It turns away' : 'It darts off'); } }
  }
  bitten(b) {
    const P = G.player, big = b.kind === 'shark', hp = P.char.health; this.hurtT = 0.7; this.bleed = 14; this.air = Math.max(0, this.air - (big ? 12 : 6)); this.vx += b.d.x * 5; this.vy += b.d.y * 3; this.vz += b.d.z * 5; for (let i = 0; i < 14; i++) this.bubble(P.char.x + rand(-0.4, 0.4), P.char.y + rand(0, 0.6), P.char.z + rand(-0.4, 0.4), rand(0.03, 0.09)); bus.emit('sound', 'punch');
    const d = big ? 26 : 9; if (hp - d < 8) { this.say('Too much. You bolt for the surface', true); this.finish(true); return; } P.hurt(d, null); this.say(big ? `Shark bite! ${Math.round(12)} s of air gone` : 'Barracuda bite! 6 s of air gone', true);
  }

  // ------------------------------------------------------------ the rest of the frame (from sea.update)
  nearest() {
    const c = G.player.char; let best = null, bd = 1e9; const P = G.player, fx = Math.sin(P.camYaw), fz = Math.cos(P.camYaw);
    for (const it of this.items) { if (it.got) continue; const dx = X0 + it.x - c.x, dy = it.y + 0.3 - c.y, dz = Z0 + it.z - c.z, d = Math.hypot(dx, dy, dz); if (d > (it.big ? 2.5 : 2.1)) continue; const s = d - (dx * fx + dz * fz) / (d || 1) * 0.5; if (s < bd) { bd = s; best = it; } }
    return best;
  }
  take(it) {
    it.got = true; this.got++; this.bagV += it.v; this.say(`${it.n} +${fmtMoney(it.v)}`); bus.emit('sound', it.big ? 'cash' : 'ping'); G.player.char.pose.reach = 1; const n = it.big ? 18 : 6; for (let i = 0; i < n; i++) this.bubble(X0 + it.x + rand(-0.4, 0.4), it.y + rand(0.2, 0.6), Z0 + it.z + rand(-0.4, 0.4), rand(0.02, 0.07)); if (it.mound) { it.mound.scale.set(1.25, 0.3, 1.25); it.m.visible = true; }
  }
  update(dt) {
    const c = G.player.char, S = this.site, y = -c.y; this.t += dt; if (this.flash && (this.flash.t -= dt) <= 0) this.flash = null; this.hurtT -= dt; this.bleed -= dt;
    if (this.ending) { this.ending += dt; if (this.ending > 0.6) { this.close(true); return; } } else {
      this.air = Math.max(0, this.air - dt * (1 + y / 90 + (this.fast && !this.auto ? 0.6 : 0))); if (this.air <= 0) { if (!this.choke) this.say('Out of air! Get up there', true); this.choke += dt; if (this.choke > 9) { this.finish(true); return; } }
      // what's within reach
      const it = this.nearest(); this.busy = false; for (const q of this.items) if (q !== it && q.hold > 0 && !q.got) q.hold = Math.max(0, q.hold - dt);
      if (it) {
        if (it.big || it.sand) { const T = it.big ? 1.8 : 1.2; if (this.hands) { this.busy = true; it.hold += dt; if (Math.random() < dt * 14) this.bubble(X0 + it.x + rand(-0.4, 0.4), it.y + 0.3, Z0 + it.z + rand(-0.4, 0.4), rand(0.02, 0.05)); if (it.mound) it.mound.scale.set(1 + it.hold * 0.2, 1 - it.hold / T * 0.65, 1 + it.hold * 0.2); if (it.hold >= T) this.take(it); } else it.hold = Math.max(0, it.hold - dt * 0.6); if (!it.got) G.places.setPrompt(it.big ? `Hold E: pry open the ${it.n.toLowerCase()}` : 'Hold E: dig in the sand', null); this.hold = it.hold / T; }
        else { G.places.setPrompt(`Take the ${it.n.toLowerCase()} (E)`, () => { if (!it.got) this.take(it); }); this.hold = 0; }
      } else this.hold = 0;
    }
    for (const it of this.items) { // lids swing open, picked-up things come to you
      if (!it.got) continue; it.k = Math.min(1, (it.k || 0) + dt * (it.big ? 1.6 : 2.4)); const e = it.k * it.k * (3 - 2 * it.k); if (it.big) { if (it.lid.position.z > 0) it.lid.rotation.y = -e * 1.9; else it.lid.rotation.x = -e * 1.8; } else if (it.m.visible) { const s = 1 - e; it.m.scale.setScalar(Math.max(0.01, s)); it.g.position.lerp(_v.set(c.x, c.y, c.z), Math.min(1, dt * 5 * it.k * 2)); if (it.k >= 1) it.m.visible = false; }
    }
    this.items.forEach((it, i) => { const a = it.got ? 0 : Math.pow(0.5 + 0.5 * Math.sin(this.t * 2.1 + i * 2.7), 5) * (it.sand ? 0.55 : 1); this.gl.A[i * 2] = 0.55; this.gl.A[i * 2 + 1] = a; for (const m of it.g.children) if (m.material.uniforms) m.material.uniforms.uGlow.value = it.got ? 0 : it === this.near ? 0.3 : 0.1; }); this.gl.m.geometry.attributes.q.needsUpdate = true; this.near = this.ending ? null : this.nearest();
    for (const b of this.beasts) b.update(dt); for (const s of this.schools) s.update(dt); if (this.hm) { this.hm.position.y = Math.sin(this.t * 0.9) * 0.12; this.hm.rotation.z = Math.sin(this.t * 0.7) * 0.03; }
    // breathing: a breath's worth of bubbles every couple of seconds
    this.breath -= dt * (this.fast ? 1.6 : 1); if (this.breath <= 0 && this.air > 0) { this.breath = 2.6; this.puff = 0.7; if (!this.ending) bus.emit('sound', 'breath'); } if (this.puff > 0) { this.puff -= dt; if (Math.random() < dt * 22) { const h = this.head(); this.bubble(h[0] + rand(-0.06, 0.06), h[1], h[2] + rand(-0.06, 0.06), rand(0.02, 0.07)); } }
    const B = this.bub; this.bl.forEach((b, i) => { if (b.l > 0) { b.y += (0.9 + b.s * 9) * dt; b.x += Math.sin(this.t * 6 + b.p) * dt * 0.22; b.z += Math.cos(this.t * 5 + b.p) * dt * 0.22; b.s += dt * 0.006; if (b.y > -0.05) b.l = 0; } B.P[i * 3] = b.x; B.P[i * 3 + 1] = b.y; B.P[i * 3 + 2] = b.z; B.A[i * 2] = b.s; B.A[i * 2 + 1] = b.l > 0 ? 0.9 : 0; }); B.m.geometry.attributes.position.needsUpdate = B.m.geometry.attributes.q.needsUpdate = true;
    // friends down here wear the same kit
    let n = 1; if (G.net && G.net.remotes) for (const r of G.net.remotes.values()) if (r.room === this.room.netKey && r.char && !r.char.hidden) { if (!this.fits[n]) this.fits[n] = new Outfit(this.g); this.fits[n++].place(r.char); } for (; n < this.fits.length; n++) this.fits[n].hide();
    this.hud();
  }
  head() { const c = G.player.char, p = this.dp, h = Math.cos(p); return [c.x + Math.sin(c.yaw) * h * 0.72, c.y + Math.sin(p) * 0.72, c.z + Math.cos(c.yaw) * h * 0.72]; }
  camera() { // behind and a little above, out of the sand and the timbers (after player.lateUpdate, which reads the look)
    const P = G.player, c = P.char, S = this.site, cam = G.camera, yw = P.camYaw, cp = Math.cos(P.camPitch), fx = Math.sin(yw) * cp, fy = -Math.sin(P.camPitch), fz = Math.cos(yw) * cp, D = [3.7, 2.6, 5.4][P.camMode] || 3.7, tx = c.x, ty = c.y + 0.45, tz = c.z; let d = 0.7;
    for (; d < D; d += 0.2) { const x = tx - fx * d, y = ty - fy * d, z = tz - fz * d; if (y < S.H(x - X0, z - Z0) + 0.35 || y > -0.15 || this.blocked(x - X0, y, z - Z0, 0.12)) break; } d = Math.max(0.7, d - 0.2); this.cd = this.cd === undefined ? d : d < this.cd ? d : smooth(this.cd, d, 5, G.dt || 0.016); d = this.cd;
    const sh = this.hurtT > 0 ? this.hurtT * 0.12 : 0, w = Math.sin(this.t * 0.7) * 0.03; cam.position.set(tx - fx * d + rand(-sh, sh), Math.min(-0.12, ty - fy * d + w + rand(-sh, sh)), tz - fz * d + rand(-sh, sh)); cam.lookAt(tx + fx * 6, ty + fy * 6 + w, tz + fz * 6); if (cam.fov !== 62) { cam.fov = 62; cam.updateProjectionMatrix(); } cam.updateMatrixWorld();
    SU.uCam.value.copy(cam.position); SU.uYou.value.set(c.x, c.y + 0.1, c.z); this.dome.position.copy(cam.position); const h = this.head(); SU.uLampP.value.set(h[0], h[1] + 0.1, h[2]); SU.uLampD.value.set(fx, fy, fz).lerp(_v.set(0, 0, 0), 0).normalize(); const H = G.R.r.domElement.height / 2 / Math.tan(cam.fov * PI / 360); for (const p of [this.snow, this.bub, this.gl]) p.m.material.uniforms.uH.value = H;
    this.fits[0].place(c);
  }

  // ------------------------------------------------------------ on the glass
  hud(open) {
    let el = this.el; if (open) {
      el = this.el = document.getElementById('diveui') || document.body.appendChild(Object.assign(document.createElement('div'), { id: 'diveui' })); el.style.display = '';
      el.innerHTML = '<div class="dtop"><div class="dair"><b>Air</b><div><i></i></div><span></span></div><div class="ddep"><b></b><small>deep</small></div><div class="dbag"><b></b><small></small></div></div><div class="dmsg"></div><div class="dhold"><i></i></div><div class="dway"><i></i><span></span></div><button class="dup">Surface</button><div class="dvig"></div>';
      const q = (s) => el.querySelector(s); this.E = { air: q('.dair i'), airT: q('.dair span'), dep: q('.ddep b'), bag: q('.dbag b'), bagN: q('.dbag small'), msg: q('.dmsg'), hold: q('.dhold'), holdI: q('.dhold i'), way: q('.dway i'), wayT: q('.dway span'), vig: q('.dvig') }; q('.dup').addEventListener('click', () => { if (!this.ending) { this.auto = !this.auto; q('.dup').textContent = this.auto ? 'Stay down' : 'Surface'; } }); document.body.classList.add('diving');
    }
    const E = this.E, c = G.player.char, set = (k, n, v) => { if (this['_' + k] !== v) { this['_' + k] = v; if (n === 'text') E[k].textContent = v; else E[k].style[n] = v; } }; set('air', 'width', (this.air / this.airMax * 100).toFixed(1) + '%'); E.air.classList.toggle('low', this.air < 20); const s = Math.ceil(this.air); set('airT', 'text', `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`); set('dep', 'text', `${Math.max(0, Math.round(-c.y))} m`); set('bag', 'text', fmtMoney(this.bagV)); set('bagN', 'text', `${this.got} of ${this.items.length}`);
    const m = this.flash ? this.flash.text : ''; if (this._m !== m) { this._m = m; E.msg.textContent = noKeys(m); } E.msg.className = 'dmsg' + (this.flash && this.flash.bad ? ' bad' : ''); E.hold.classList.toggle('on', this.hold > 0.01); set('holdI', 'width', (clamp(this.hold || 0, 0, 1) * 100).toFixed(0) + '%');
    const dx = X0 + this.hull[0] - c.x, dz = Z0 + this.hull[1] - c.z; set('way', 'transform', `rotate(${(-angDiff(Math.atan2(dx, dz), G.player.camYaw) * 180 / PI).toFixed(0)}deg)`); set('wayT', 'text', `Boat ${Math.round(Math.hypot(dx, dz))} m`); set('vig', 'opacity', (Math.max(this.hurtT > 0 ? 0.8 : 0, clamp(1 - this.air / 16, 0, 0.6) + this.choke / 9 * 0.4)).toFixed(2)); E.vig.classList.toggle('red', this.hurtT > 0);
  }

  // ------------------------------------------------------------ back up
  finish(lost) { if (this.ending) return; this.ending = 0.001; this.lost = !!lost; G.ui.black(true); if (!lost) bus.emit('sound', 'splash'); }
  close(back) { // take the sea away again; back: put me on the boat (not when a respawn has already put me somewhere)
    if (this.shut) return; this.shut = true; const P = G.player, c = P.char, R = G.R; G.R.scene.remove(this.g); const keep = new Set(); if (this.hm) keep.add(this.hm.geometry); for (const it of this.items) for (const m of it.g.children) keep.add(m.geometry); for (const b of [...this.beasts, ...this.schools]) keep.add(b.m.geometry); keep.add(KIT.body); keep.add(KIT.fin); this.g.traverse((o) => { if (o.geometry && !keep.has(o.geometry)) o.geometry.dispose(); if (o.material && o.material !== KIT.mat) o.material.dispose(); if (o.isInstancedMesh) o.dispose(); });
    R.fogOverride = null; [R.water.visible, R.sky.visible] = this.off; if (P.interior === this.room) P.interior = null; P.camMode = this.cam; const p = c.pose; p.diveP = null; p.kick = p.jab = 0; p.rootX = p.rootY = p.rootZ = p.rootPitch = 0; c.swimming = false; c.vx = c.vz = c.vy = 0; this.el.style.display = 'none'; document.body.classList.remove('diving'); this.sea.dive = null; G.ui.black(false);
    if (back) {
      const f = this.from; let v = f.v; if (f.owner !== undefined) { const r = G.net.remotes.get(f.owner); v = r && r.veh; }
      if (v && !v.removed && !v.destroyed) { G.decks.put(c, v, f.spot[0], f.spot[1], f.spot[2]); c.yaw = v.yaw + f.ry; } else { c.x = f.x; c.z = f.z; c.y = -1.3; c.swimming = true; c.deck = null; } P.camYaw = c.yaw; P.camPitch = 0.16; p.state = 'stand';
    }
    this.sea.salvage(this);
  }
}
void escapeHtml;
