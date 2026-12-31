// The course from above. There is no separate map: the camera flies up from behind your ball until the whole hole lies under
// you, and your shot is drawn into the real world, worked out with the same ball, the same wind and the same ground as the
// real one: the flight, where it comes down, how far it rolls and what it ends up lying on.
import * as THREE from './three.js';
import { G, bus, clamp, escapeHtml as E } from './game.js';
import { ico } from './icons.js';
import { HOLES, BUNKERS, LAKE, POND, landY, lie, greenSd, waterSd, WATER } from './aurelia.js';

const PI = Math.PI, mix = (a, b, t) => a + (b - a) * t, sm = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const floorAt = (x, z) => Math.max(landY(x, z), WATER), T = { value: 0 }, ASP = { value: 1 }, HGT = { value: 800 };
const BLEND = () => ({ transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
// Ultra works in linear light and tone maps afterwards
const tint = (h, k = 1) => { const c = new THREE.Color(h); if (G.R.ultra) c.setRGB(c.r ** 2.2 * 1.7 * k, c.g ** 2.2 * 1.7 * k, c.b ** 2.2 * 1.7 * k); return { value: c }; };

// a line through the world that is as wide in pixels as you say, from wherever you look
class Band {
  constructor(scene, n, a, b, px, o = {}) {
    this.n = n; const g = this.g = new THREE.BufferGeometry(), at = (k, s) => { const q = new THREE.BufferAttribute(new Float32Array(n * 2 * s), s); q.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, q); return q; }, ix = [];
    this.p = at('position', 3); this.q = at('aQ', 3); this.s = at('aS', 3); for (let i = 0; i < n - 1; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3); g.setIndex(ix);
    this.u = { uT: T, uAsp: ASP, uHgt: HGT, uPx: { value: px }, uA: tint(a), uB: tint(b), uGrow: { value: 1 }, uDash: { value: o.dash || 0 }, uFlow: { value: o.flow || 0 }, uGlint: { value: o.glint || 0 }, uO: { value: o.o || 1 }, uEdge: { value: o.edge || 0 } };
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial(Object.assign({ uniforms: this.u,
      vertexShader: `attribute vec3 aQ; attribute vec3 aS; uniform float uAsp; uniform float uPx; uniform float uHgt; varying float vU; varying float vL; varying float vS;
        void main() { vS = aS.x; vU = aS.y; vL = aS.z; vec4 a = projectionMatrix * viewMatrix * vec4(position, 1.0), b = projectionMatrix * viewMatrix * vec4(aQ, 1.0);
          vec2 d = (b.xy / max(b.w, 0.01) - a.xy / max(a.w, 0.01)) * vec2(uAsp, 1.0); float l = length(d); d = l > 1e-6 ? d / l : vec2(1.0, 0.0); if (aS.z < 0.0) d = -d;
          a.xy += vec2(-d.y / uAsp, d.x) * aS.x * uPx / uHgt * a.w; gl_Position = a; }`,
      fragmentShader: `uniform float uT; uniform vec3 uA; uniform vec3 uB; uniform float uGrow; uniform float uDash; uniform float uFlow; uniform float uGlint; uniform float uO; uniform float uEdge; varying float vU; varying float vL; varying float vS;
        void main() { if (vU > uGrow) discard; float s = abs(vS), a = uO * (1.0 - smoothstep(0.78, 1.0, s)), L = abs(vL); if (uDash > 0.0 && fract(L / uDash - uT * uFlow) > 0.56) discard;
          vec3 c = mix(uA, uB, vU); float g = max(0.0, 1.0 - abs(fract(L / 60.0 - uT * 0.8) - 0.5) * 7.0); c += vec3(1.0) * g * g * uGlint; c = mix(c, vec3(0.05, 0.012, 0.075), uEdge * smoothstep(0.5, 0.64, s)); gl_FragColor = vec4(c, a); }` }, BLEND())));
    this.m.frustumCulled = false; this.m.renderOrder = o.order || 7; this.m.visible = false; scene.add(this.m);
  }
  // P: [[x, y, z], ...]. Fewer points than there is room for: the last one is repeated
  set(P) {
    let L = 0; const n = this.n, N = Math.min(P.length, n), len = []; for (let i = 0; i < N; i++) { if (i) L += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1], P[i][2] - P[i - 1][2]); len.push(L); }
    for (let i = 0; i < n; i++) { const k = Math.min(i, N - 1), last = k >= N - 1, a = P[k], b = last ? P[Math.max(0, N - 2)] : P[k + 1], l = Math.max(len[k], 0.001) * (last ? -1 : 1); for (let s = 0; s < 2; s++) { const v = i * 2 + s; this.p.setXYZ(v, a[0], a[1], a[2]); this.q.setXYZ(v, b[0], b[1], b[2]); this.s.setXYZ(v, s ? 1 : -1, L ? len[k] / L : 1, l); } }
    this.p.needsUpdate = this.q.needsUpdate = this.s.needsUpdate = true; this.len = L; this.m.visible = true; return this;
  }
  hide() { this.m.visible = false; }
}
const circle = (x, z, r, n = 48, up = 0.3) => Array.from({ length: n + 1 }, (_, i) => { const a = i / n * PI * 2, R = typeof r === 'function' ? r(a) : r, px = x + Math.cos(a) * R, pz = z + Math.sin(a) * R; return [px, floorAt(px, pz) + up, pz]; });

export class GolfMap {
  constructor(golf, scene) {
    this.g = golf; this.on = false; this.k = 0; this.z = 0; this.zoom = 0; this.t = 0; this.tilt = 0; this.key = ''; this.at = 0;
    const B = (n, a, b, px, o) => new Band(scene, n, a, b, px, o);
    this.fly = B(110, 0xffffff, 0xff3f9e, 7, { edge: 0.8, glint: 0.9, order: 10 }); this.roll = B(60, 0xff3f9e, 0xffb066, 6, { dash: 3.2, flow: 0.9, edge: 0.6, order: 10 }); this.under = B(110, 0x1a0726, 0x1a0726, 5, { o: 0.42, order: 7 });
    this.full = B(110, 0xffffff, 0xffffff, 3.4, { o: 0.55, dash: 7, order: 8 }); this.fullAt = B(33, 0xffffff, 0xffffff, 3, { o: 0.6, order: 8 });
    this.down = B(41, 0xffffff, 0xffffff, 5, { edge: 0.7, order: 9 }); this.stop = B(41, 0xffb066, 0xff3f9e, 6, { edge: 0.8, order: 9 }); this.ping = B(41, 0xffffff, 0xffffff, 3, { o: 0.7, order: 9 });
    this.edge = B(65, 0xeaffd0, 0xeaffd0, 3.4, { o: 0.85, order: 6 }); this.pole = B(2, 0xffffff, 0xffffff, 4.5, { edge: 0.6, order: 9 }); this.flag = B(2, 0xff3f9e, 0xffb066, 20, { order: 10 });
    this.arcs = [0, 1, 2, 3, 4].map(() => B(33, 0xffffff, 0xffffff, 2.4, { o: 0.42, order: 6 })); this.ways = HOLES.map(() => B(9, 0xffffff, 0xffffff, 3.6, { o: 0.7, dash: 12, flow: 0.35, order: 6 }));
    this.bands = [this.fly, this.roll, this.under, this.full, this.fullAt, this.down, this.stop, this.ping, this.edge, this.pole, this.flag, ...this.arcs, ...this.ways];
    // the sheet of light hanging under the flight: it shows how high the ball is
    const n = 110, sg = this.sg = new THREE.BufferGeometry(), ix = []; for (const [k, s] of [['position', 3], ['aV', 2]]) { const q = new THREE.BufferAttribute(new Float32Array(n * 2 * s), s); q.setUsage(THREE.DynamicDrawUsage); sg.setAttribute(k, q); } for (let i = 0; i < n - 1; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3); sg.setIndex(ix);
    this.sheet = new THREE.Mesh(sg, new THREE.ShaderMaterial(Object.assign({ uniforms: { uC: tint(0xff6fc0), uGrow: this.fly.u.uGrow }, vertexShader: 'attribute vec2 aV; varying vec2 vV; void main() { vV = aV; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }', fragmentShader: 'uniform vec3 uC; uniform float uGrow; varying vec2 vV; void main() { if (vV.x > uGrow) discard; gl_FragColor = vec4(uC, 0.05 + 0.3 * vV.y * vV.y); }' }, BLEND())));
    // the wind, passing over the grass
    const w = 26, wg = new THREE.BufferGeometry(), O = [], C = [], wi = []; for (let i = 0; i < w; i++) { const o = [Math.random(), Math.random(), Math.random(), i / w]; for (let k = 0; k < 4; k++) { O.push(...o); C.push(k & 1 ? 1 : 0, k >> 1 ? 1 : -1, 0); } wi.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3); }
    wg.setAttribute('position', new THREE.Float32BufferAttribute(C, 3)); wg.setAttribute('aO', new THREE.Float32BufferAttribute(O, 4)); wg.setIndex(wi); this.wu = { uT: T, uC: { value: new THREE.Vector3() }, uR: { value: 120 }, uW: { value: new THREE.Vector3(1, 0, 3) }, uCol: tint(0xffffff) };
    this.winds = new THREE.Mesh(wg, new THREE.ShaderMaterial(Object.assign({ uniforms: this.wu,
      vertexShader: `attribute vec4 aO; uniform float uT; uniform vec3 uC; uniform float uR; uniform vec3 uW; varying float vA; varying float vS;
        void main() { float t = fract(aO.x + uT * (0.018 + uW.z * 0.012) * (0.8 + 0.4 * aO.z)); vec2 d = uW.xy, s = vec2(-d.y, d.x); vec2 p = uC.xz + d * (t * 2.0 - 1.0 + position.x * (0.08 + 0.02 * uW.z)) * uR + s * (aO.y * 2.0 - 1.0) * uR + s * sin(t * 9.0 + aO.w * 20.0 + position.x * 2.0) * uR * 0.02;
          vA = sin(t * 3.1416) * position.x * 0.5; vS = position.y; vec4 q = viewMatrix * vec4(p.x + s.x * position.y * uR * 0.0035, uC.y + 9.0 + aO.z * 14.0, p.y + s.y * position.y * uR * 0.0035, 1.0); gl_Position = projectionMatrix * q; }`,
      fragmentShader: 'uniform vec3 uCol; varying float vA; varying float vS; void main() { gl_FragColor = vec4(uCol, vA * (1.0 - vS * vS)); }' }, BLEND())));
    for (const m of [this.sheet, this.winds]) { m.frustumCulled = false; m.renderOrder = 6; m.visible = false; scene.add(m); }
    const el = this.el = document.createElement('div'); el.id = 'golfmap'; el.innerHTML = `<div class="gm-l"></div><nav><button data-m="map"></button><button data-m="zoom"></button></nav>`; document.getElementById('hud').appendChild(el); this.lab = el.querySelector('.gm-l'); this.tags = new Map();
    el.querySelectorAll('nav button').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); if (b.dataset.m === 'map') this.toggle(); else this.wide(); })); bus.on('padChanged', () => this.label()); this.V = new THREE.Vector3();
  }
  get can() { const g = this.g, R = g.R; return !!R && g.S.on === g && !G.uiOpen && (R.state === 'intro' || R.state === 'aim' && !g.meter.p); }
  key2(k) { return G.isTouch ? '' : `<kbd>${G.pad && G.pad.on ? G.pad.key(k) : k}</kbd>`; }
  label() { const [a, b] = this.el.querySelectorAll('nav button'); a.innerHTML = `${ico(this.on ? 'flag' : 'map')}<b>${this.on ? 'Back to the ball' : 'Hole from above'}</b>${this.key2('M')}`; b.innerHTML = `${ico('search')}<b>${this.zoom ? 'This hole' : 'Whole course'}</b>${this.key2('E')}`; this.el.classList.toggle('up', this.on); }
  toggle() { if (this.on) this.close(); else if (this.can) this.open(); }
  open() {
    const g = this.g, R = g.R; if (R.state === 'intro') { R.state = 'aim'; R.t = 0; g.hud(); }
    this.on = true; this.zoom = 0; this.z = 0; this.tilt = 0; this.t = 0; this.key = ''; const H = g.H, [x, z] = R.at; this.yaw = Math.atan2(H.pin[0] - x, H.pin[1] - z); this.work(true); this.fit(); g.S.el.classList.add('mapon'); this.label(); bus.emit('sound', 'whoosh');
  }
  close() { if (!this.on) return; this.on = false; this.clear(); this.g.S.el.classList.remove('mapon'); this.label(); bus.emit('sound', 'whoosh'); }
  // gone at once: the round is over, or you were pulled away
  off() { this.on = false; this.k = 0; this.clear(); this.far(null); this.g.S.el.classList.remove('mapon'); this.label(); }
  clear() { for (const b of this.bands) b.hide(); this.sheet.visible = this.winds.visible = false; this.tags.clear(); this.lab.innerHTML = ''; }
  wide() { if (!this.on) return; this.zoom = this.zoom ? 0 : 1; this.key = ''; this.fit(); this.label(); bus.emit('sound', 'ui'); }

  // ---------------------------------------------------------------- the shot, played out ahead of time
  sim(p) { const g = this.g, S = g.shot(g.R.aim, p, 0, 0), b = S.b, A = [], Z = []; let land = null, top = 0; for (let i = 0; i < 3600 && !b.done && !(b.r > 14); i++) { if (i % 7 === 0) (b.b || !b.air ? Z : A).push([b.x, b.y + 0.15, b.z]); g.tick(b); top = Math.max(top, b.y); if (!land && (b.b || b.wet || !b.air)) { land = [b.x, b.y, b.z]; A.push([b.x, b.y + 0.15, b.z]); Z.push([b.x, b.y + 0.15, b.z]); } } const end = [b.x, Math.max(b.y, WATER), b.z]; Z.push([b.x, b.y + 0.15, b.z]); return { A, Z, land: land || end, end, b, top }; }
  thin(P, n) { if (P.length <= n) return P; const o = []; for (let i = 0; i < n; i++) o.push(P[Math.round(i * (P.length - 1) / (n - 1))]); return o; }
  work(now) {
    const g = this.g, R = g.R, H = g.H, [x, z] = R.at, C = g.clubNow, key = [R.aim.toFixed(4), R.club, x.toFixed(1), z.toFixed(1), this.zoom].join(); if (key === this.key) return; const t = performance.now(); if (!now && t - this.at < (G.R.mobile ? 110 : 45)) return; this.at = t; this.key = key;
    const need = g.need() || 1, M = this.M = this.sim(need), F = !C.putt && need < 0.965 ? this.sim(1) : null, gr = (q) => q.map((p) => [p[0], floorAt(p[0], p[2]) + 0.25, p[2]]), hole = this.zoom < 0.5;
    if (C.putt) { this.fly.hide(); this.under.hide(); this.sheet.visible = false; this.roll.set(this.thin(M.Z, 60)); this.down.hide(); }
    else {
      const P = this.thin(M.A, 110); this.fly.set(P); this.under.set(gr(P)); if (M.Z.length > 2) this.roll.set(this.thin(M.Z, 60)); else this.roll.hide(); const p = this.sg.attributes.position, v = this.sg.attributes.aV; let l = 0; for (let i = 0; i < 110; i++) { const q = P[Math.min(i, P.length - 1)]; if (i && i < P.length) l += Math.hypot(q[0] - P[i - 1][0], q[1] - P[i - 1][1], q[2] - P[i - 1][2]); const u = l / (this.fly.len || 1); p.setXYZ(i * 2, q[0], q[1], q[2]); p.setXYZ(i * 2 + 1, q[0], floorAt(q[0], q[2]) + 0.2, q[2]); v.setXY(i * 2, u, 1); v.setXY(i * 2 + 1, u, 0); } p.needsUpdate = v.needsUpdate = true; this.sheet.visible = true;
      this.down.set(circle(M.land[0], M.land[2], 2.6, 40));
    }
    this.sr = C.putt ? 0.35 : 4; this.roll.u.uDash.value = C.putt ? 0.45 : 3.2; this.roll.u.uFlow.value = C.putt ? 1.4 : 0.9; this.stop.set(circle(M.end[0], M.end[2], this.sr, 40)); if (F) { this.full.set(this.thin(F.A.concat(F.Z.slice(1)), 110)); this.fullAt.set(circle(F.end[0], F.end[2], 3, 32)); } else { this.full.hide(); this.fullAt.hide(); }
    // the green, the flag, and how far things are
    this.edge.set(circle(H.green[0], H.green[1], (a) => { const c = Math.cos(a) * 0.01, s = Math.sin(a) * 0.01; return greenSd(H, H.green[0] + c, H.green[1] + s) + 0.01; }, 64, 0.12)); const tall = C.putt ? 2.2 : this.zoom ? 26 : 13, py = landY(...H.pin); this.pole.set([[H.pin[0], py, H.pin[1]], [H.pin[0], py + tall, H.pin[1]]]); const rx = -Math.cos(this.yaw), rz = Math.sin(this.yaw), w = tall * 0.32; this.flag.set([[H.pin[0], py + tall * 0.9, H.pin[1]], [H.pin[0] + rx * w, py + tall * 0.86, H.pin[1] + rz * w]]);
    const step = C.putt ? (R.dist > 12 ? 5 : 2) : R.dist > 130 || g.reach() > 130 ? 50 : 25, mid = Math.atan2(H.pin[0] - x, H.pin[1] - z), lim = Math.max(R.dist, C.putt ? 0 : g.reach()) * 1.04; this.arcs.forEach((b, i) => { const d = step * (i + 1); if (!hole || d > lim) { b.hide(); return; } const half = Math.min(0.42, 30 / d), P = []; for (let j = 0; j <= 32; j++) { const a = mid + mix(-half, half, j / 32), px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d; P.push([px, floorAt(px, pz) + 0.2, pz]); } b.set(P); });
    this.ways.forEach((b, i) => { if (hole) { b.hide(); return; } b.set(HOLES[i].line.map(([a, c]) => [a, floorAt(a, c) + 1, c])); });
    this.words(M, F, step, mid, lim);
  }
  words(M, F, step, mid, lim) {
    const g = this.g, R = g.R, H = g.H, [x, z] = R.at, putt = g.clubNow.putt, W = new Map(), put = (k, cls, p, html) => W.set(k, { cls, p, html }), m = (d) => (d < 10 ? d.toFixed(1) : Math.round(d)) + ' m', dist = (a, b) => Math.hypot(a - x, b - z), py = landY(...H.pin), up = py - R.y;
    if (this.zoom > 0.5) HOLES.forEach((h, i) => put('h' + i, 'hole' + (h === H ? ' me' : ''), [mix(h.tee[0], h.line[Math.min(1, h.line.length - 1)][0], 0.3), landY(...h.tee) + 2, mix(h.tee[1], h.line[Math.min(1, h.line.length - 1)][1], 0.3)], `<b>${h.n}</b><span>${E(h.name)}<small>Par ${h.par}</small></span>`));
    const hole = this.zoom < 0.5; put('you', 'you', [x, R.y, z], hole ? '<i></i><b>You</b>' : '<i></i>'); if (hole) put('pin', 'pin', [H.pin[0], py + (putt ? 2.2 : this.zoom ? 26 : 13), H.pin[1]], `<b>${m(R.dist)}</b><small>${Math.abs(up) > (putt ? 0.02 : 0.8) ? `${up > 0 ? '▲' : '▼'} ${putt ? Math.round(Math.abs(up) * 100) + ' cm' : Math.abs(up).toFixed(0) + ' m'}` : 'to the pin'}</small>`);
    const e = M.end, left = Math.hypot(e[0] - H.pin[0], e[2] - H.pin[1]), L = M.b.wet ? 'water' : lie(e[0], e[2]), air = Math.hypot(M.land[0] - x, M.land[2] - z), run = Math.hypot(e[0] - M.land[0], e[2] - M.land[2]);
    if (hole) put('end', `end ${L === 'water' || L === 'sand' ? 'bad' : ''}`, [e[0], Math.max(e[1], WATER), e[2]], `<b>${M.b.in ? 'In the hole' : g.lieName(L)}</b><small>${putt ? (M.b.in ? 'If the power is right' : `${m(left)} left`) : `${m(air)} in the air${run > 1 ? `<br>${m(run)} on the ground` : ''}${L === 'water' || M.b.in ? '' : `<br>${m(left)} left to the pin`}`}</small>`);
    if (this.zoom < 0.5) {
      if (F && Math.hypot(F.end[0] - e[0], F.end[2] - e[2]) > 34) put('full', 'far', [F.end[0], Math.max(F.end[1], WATER) + 0.5, F.end[2]], `Full swing ${m(dist(F.end[0], F.end[2]))}`);
      for (let i = 0; i < 5; i++) { const d = step * (i + 1); if (d > lim) break; const a = mid - Math.min(0.42, 30 / d) * 1.08, px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d; put('a' + i, 'arc', [px, floorAt(px, pz) + 0.3, pz], String(d)); }
      if (!putt) { const near = (q, r) => { let b = 1e9; for (let i = 1; i < H.line.length; i++) { const [ax, az] = H.line[i - 1], [bx, bz] = H.line[i], vx = bx - ax, vz = bz - az, t = clamp(((q[0] - ax) * vx + (q[1] - az) * vz) / (vx * vx + vz * vz), 0, 1); b = Math.min(b, Math.hypot(q[0] - ax - vx * t, q[1] - az - vz * t)); } return b < r; };
        BUNKERS.forEach((b, i) => { if (near(b, 30) && dist(b[0], b[1]) > 25) put('b' + i, 'sand', [b[0], floorAt(b[0], b[1]) + 0.5, b[1]], `Sand ${Math.round(dist(b[0], b[1]))}`); });
        for (const w of [LAKE, POND]) { let best = null, bd = 1e9; for (let i = 0; i < 24; i++) { const a = i / 24 * PI * 2, px = w.x + Math.cos(a) * w.a * 0.9, pz = w.z + Math.sin(a) * w.b * 0.9, d = dist(px, pz); if (d < bd && waterSd(px, pz) > -4) { bd = d; best = [px, pz]; } } if (best && near(best, 45)) put('w' + w.x, 'wet', [best[0], WATER + 0.3, best[1]], `Water ${Math.round(bd)}`); } }
    }
    for (const id of R.crew) { const o = g.others.get(id), n = g.nameOf(id); if (o && o.mesh.visible && n) put('p' + id, 'pal', [o.mesh.position.x, o.mesh.position.y, o.mesh.position.z], `<i style="background:#${o.mesh.material.color.getHexString()}"></i><b>${E(n)}</b>`); }
    for (const [k, t] of this.tags) if (!W.has(k)) { t.el.remove(); this.tags.delete(k); }
    for (const [k, w] of W) { let t = this.tags.get(k); if (!t) { const el = document.createElement('div'); this.lab.appendChild(el); this.tags.set(k, t = { el, html: '', cls: '' }); } if (t.html !== w.html) t.el.innerHTML = t.html = w.html; if (t.cls !== w.cls) t.el.className = t.cls = w.cls; t.p = w.p; }
  }

  // ---------------------------------------------------------------- up there
  // where the camera has to be so that all of P fits into the free part of the screen
  solve(P, yaw, pitch, fov, min) {
    const W = innerWidth, H = innerHeight, tall = H > W, ty = Math.tan(fov * PI / 360), tx = ty * W / H, small = W < 900 || H < 500, sx0 = -1 + 2 * (tall ? 40 : small ? 210 : 270) / W, sx1 = 1 - 2 * (tall ? 40 : small ? 150 : 110) / W, sy0 = -1 + 2 * (tall ? 260 : small ? 74 : 130) / H, sy1 = 1 - 2 * (tall ? 210 : small ? 40 : 84) / H;
    const f = [Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)], r = [-Math.cos(yaw), 0, Math.sin(yaw)], u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], C = [0, 0, 0]; for (const p of P) for (let i = 0; i < 3; i++) C[i] += p[i] / P.length; let D = min; for (const p of P) D = Math.max(D, Math.hypot(p[0] - C[0], p[2] - C[2]) * 6);
    // (from far out, closing in)
    for (let k = 0; k < 40; k++) { let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (const p of P) { const q = [p[0] - C[0], p[1] - C[1], p[2] - C[2]], d = Math.max(1, D + dot(q, f)), X = dot(q, r) / (d * tx), Y = dot(q, u) / (d * ty); x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); }
      const s = Math.max((x1 - x0) / (sx1 - sx0), (y1 - y0) / (sy1 - sy0)); const ex = ((x0 + x1) / 2 - (sx0 + sx1) / 2) * 0.8, ey = ((y0 + y1) / 2 - (sy0 + sy1) / 2) * 0.8; for (let i = 0; i < 3; i++) C[i] += r[i] * ex * tx * D + u[i] * ey * ty * D; D = Math.max(min, D * clamp(s, 0.75, 1.3) ** 0.7); }
    return { C, D, yaw, pitch, f: fov };
  }
  fit() {
    const g = this.g, R = g.R, H = g.H, [x, z] = R.at, putt = g.clubNow.putt, P = [[x, R.y, z], [H.pin[0], landY(...H.pin) + (putt ? 2.6 : 13), H.pin[1]]], y = (q) => [q[0], floorAt(...q), q[1]]; if (!putt) for (let i = 0; i < 8; i++) { const a = i / 4 * PI; P.push(y([H.green[0] + Math.cos(a) * (H.r + 4), H.green[1] + Math.sin(a) * (H.r + 4)])); } else for (const s of [-1, 1]) P.push([x + Math.cos(this.yaw) * s * 2, R.y, z - Math.sin(this.yaw) * s * 2]);
    if (!putt) { const d = H.line.map((p) => Math.hypot(p[0] - x, p[1] - z)); let n = 0; for (let i = 1; i < d.length; i++) if (d[i] < d[n]) n = i; for (let i = n; i < H.line.length; i++) { const p = H.line[i]; for (const s of [-1, 1]) P.push(y([p[0] + Math.cos(this.yaw) * s * 12, p[1] - Math.sin(this.yaw) * s * 12])); } }
    this.A = this.solve(P, this.yaw, putt ? 1.02 : 0.98, putt ? 40 : 38, putt ? 11 : 85); this.B = this.solve(HOLES.flatMap((h) => h.line.map(y)), PI, 1.12, 40, 300);
  }
  // how far the world has to reach while you're up here
  far(m) { const R = G.R, C = G.city; if (!m) { if (this.reach) { this.reach = 0; R.reach = 0; C.setDistances(R.q); if (R.fx) R.fx.view(null); } return; } if (Math.abs(m - (this.reach || 0)) < 40) return; this.reach = m; R.reach = m; C.setDistances(R.q); C.q = Object.assign({}, R.q, { draw: Math.max(R.q.draw, m) }); C.detailDist = Math.max(C.detailDist, Math.min(m, 460)); }
  update(dt, input) {
    const go = this.on ? 1 : 0; if (!this.on && this.k <= 0) return; this.k = go ? Math.min(1, this.k + dt / 1.9) : Math.max(0, this.k - dt / 1.15); if (this.on) { this.t += dt; T.value = (T.value + dt) % 1000; }
    if (!this.k) { this.far(null); return; } if (!this.on) return; const R = this.g.R; if (!R || R.state !== 'aim') { this.close(); return; }
    if (input.rolled) { const w = input.rolled > 0 ? 1 : 0; if (w !== this.zoom) this.wide(); } if (input.pressed.use) this.wide(); this.z += clamp((this.zoom ? 1 : 0) - this.z, -dt / 1.1, dt / 1.1); const L = G.player._look; if (L && !G.isTouch) this.tilt = clamp(this.tilt + (L.y || 0) * 0.25, -0.32, 0.3);
    this.work();
  }
  // from the usual place (p, l, f) up into the sky and back
  blend(p, l, f) {
    const e = sm(this.z), A = this.A, B = this.B, dy = ((B.yaw - A.yaw + PI) % (PI * 2) + PI * 2) % (PI * 2) - PI, yaw = A.yaw + dy * e + Math.sin(G.t * 0.21) * 0.025, pitch = clamp(mix(A.pitch, B.pitch, e) + this.tilt * (1 - e * 0.5) + Math.sin(G.t * 0.17) * 0.012, 0.55, 1.4), D = Math.exp(mix(Math.log(A.D), Math.log(B.D), e)) * (1 + 0.06 * Math.sin(e * PI)), C = [0, 1, 2].map((i) => mix(A.C[i], B.C[i], e)), F = mix(A.f, B.f, e);
    const top = [C[0] - Math.sin(yaw) * Math.cos(pitch) * D, C[1] + Math.sin(pitch) * D, C[2] - Math.cos(yaw) * Math.cos(pitch) * D], k = this.k, s = sm(k), rise = mix(1 - (1 - k) ** 3, s, 0.35), look = sm(clamp(k * 1.12 - 0.12, 0, 1)); // first straight up with your eyes on the flag, then the hole tips out flat below you
    const o = [mix(p[0], top[0], s), mix(p[1], top[1], rise), mix(p[2], top[2], s)], q = [0, 1, 2].map((i) => mix(l[i], C[i], look)), turn = Math.sin(s * PI) * 0.42, c = Math.cos(turn), n = Math.sin(turn), dx = o[0] - q[0], dz = o[2] - q[2]; o[0] = q[0] + dx * c - dz * n; o[2] = q[2] + dx * n + dz * c;
    if (k > 0.35) { this.far(Math.max(220, Math.hypot(top[0] - C[0], top[2] - C[2]) + D * 0.75)); if (G.R.fx) G.R.fx.view(C[0], C[2], clamp(D * 0.62, 60, 300)); } else if (!this.on) this.far(null);
    return [o, q, mix(f, F, s) + Math.sin(k * PI) * 9, clamp((o[1] - 8) * 0.04, 0.3, 9)]; // (the last one: nothing is closer than this, so things far below don't flicker)
  }
  // after the camera has its place: the lines grow out of the ball, the words find their spots
  draw() {
    const on = this.on && this.k > 0.72; ASP.value = innerWidth / innerHeight; HGT.value = innerHeight; for (const b of this.bands) b.m.material.visible = on; this.sheet.material.visible = this.winds.material.visible = on; this.el.classList.toggle('there', on); this.el.classList.toggle('show', this.on || this.can); if (!on) { this.gt = 0; return; }
    const dt = Math.min(0.05, G.dt || 0.016); this.gt = (this.gt || 0) + dt; const g = sm(this.gt / 0.9); this.fly.u.uGrow.value = this.under.u.uGrow.value = g; this.full.u.uGrow.value = sm((this.gt - 0.3) / 1.0); this.roll.u.uGrow.value = this.g.clubNow.putt ? g : sm((this.gt - 0.85) / 0.5); const ring = this.gt > 0.85; for (const b of [this.down, this.stop, this.ping]) b.m.material.visible = ring; this.arcs.forEach((b, i) => { b.u.uGrow.value = sm((this.gt - 0.15 - i * 0.09) / 0.5); }); this.edge.u.uGrow.value = sm((this.gt - 0.35) / 0.8);
    if (this.M) { const q = (G.t * 0.7) % 1, r = this.sr * (1 + q * 1.6); this.ping.set(circle(this.M.end[0], this.M.end[2], r, 40)); this.ping.u.uO.value = 0.75 * (1 - q); }
    const R = this.g.R, [wx, wz, v] = this.g.wind(R.holes[R.i]), C = G.camera, D = this.A.D; this.wu.uW.value.set(wx / v, wz / v, v); this.wu.uC.value.set(mix(this.A.C[0], this.B.C[0], this.z), this.g.clubNow.putt ? -8 : 2, mix(this.A.C[2], this.B.C[2], this.z)); this.wu.uR.value = mix(clamp(D * 0.7, 9, 190), 330, this.z); this.winds.visible = !this.g.clubNow.putt;
    let i = 0; for (const [k, t] of this.tags) { const p = this.V.set(...t.p).project(C), x = (p.x * 0.5 + 0.5) * innerWidth, y = (0.5 - p.y * 0.5) * innerHeight, off = p.z > 1 || x < -60 || y < -40 || x > innerWidth + 60 || y > innerHeight + 40; t.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; const flip = x > innerWidth - 190; if (t.flip !== flip) { t.flip = flip; t.el.toggleAttribute('data-flip', flip); } const show = !off && this.gt > (k === 'end' ? 1.0 : k === 'full' ? 1.1 : 0.12 + i++ * 0.045); if (t.on !== show) { t.on = show; t.el.style.opacity = show ? 1 : 0; } }
  }
}
