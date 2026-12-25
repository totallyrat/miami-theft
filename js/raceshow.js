// Everything you see of a race that isn't the driving: the camera that shoots up into the sky, the lobby up there, the pan
// down with the name of the track, the close-ups of the grid, the countdown, the bounce at GO, the racing HUD, the white
// speed lines, and the arrows on the road. Street races, bike races and plane races all use it (races.js, airrace.js).
import * as THREE from './three.js';
import { G, bus, clamp, angDiff, escapeHtml, fmtMoney } from './game.js';
import { VIDEO } from './cg.js';
import { piClass } from './tuning.js';

const E = escapeHtml, $ = (h) => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstElementChild; };
// how long each part of the start takes, in seconds. The clock runs towards GO, so everybody online sees the same thing
export const T = { up: 1.3, hold: 0.4, down: 2.3, pan: 3, count: 3 };
export const INTRO = T.down + T.pan + T.count;
const SETTLE = 2, SKY = 0.6, HIGH = 170;
export const THEME = { car: '#ffe81a', bike: '#ff8a1e', hosted: '#29f0ff', air: '#5ccbff' };
const mix = (a, b, k) => a + (b - a) * k, sm = (k) => { k = clamp(k, 0, 1); return k * k * k * (k * (k * 6 - 15) + 10); };
const _p = new THREE.Vector3(), _d = new THREE.Vector3(), _l = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = new THREE.Vector3(1, 1, 1), _up = new THREE.Vector3(0, 1, 0), _c = new THREE.Color();
const clock = (t) => { const m = Math.max(0, Math.ceil(t)); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };
export const lapTime = (t) => { const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s < 10 ? '0' : ''}${s.toFixed(1)}`; };
const ord = (n) => ['ST', 'ND', 'RD'][n - 1] || 'TH';

// close-ups, in the car's own space (x = to its side, y = up, z = forward). L and W are half its length and width
const SHOTS = [
  (L, W, s) => [[s * (W + 1.2), 0.55, L + 1.8], [s * (W + 0.1), 0.48, L + 2.3], [0, 0.55, L * 0.4], [0, 0.6, L * 0.2], 37],
  (L, W, s) => [[s * (W + 1.5), 0.42, L * 0.1], [s * (W + 1.6), 0.52, L + 0.9], [s * W * 0.8, 0.42, L * 0.5], [s * W * 0.5, 0.52, L * 0.7], 35],
  (L, W, s) => [[s * (W + 1), 0.72, -L - 1.7], [-s * 0.4, 0.6, -L - 2.1], [0, 0.62, -L * 0.5], [0, 0.66, -L * 0.4], 38],
  (L, W, s) => [[s * 0.8, 2.2, L + 2.6], [s * 0.2, 1.3, L + 2.2], [0, 0.55, L * 0.3], [0, 0.65, L * 0.1], 40],
  (L, W, s) => [[s * (W + 1.35), 1.2, 1.3], [s * (W + 1.15), 1.12, 0.4], [0, 0.95, 0.05], [0, 0.98, 0], 34],
  (L, W, s) => [[s * 0.3, 0.36, L + 2.7], [s * 0.1, 0.42, L + 1.6], [0, 0.5, 0], [0, 0.55, 0], 35],
];
const ARROW = {
  turn: '<path d="M16 58V34a16 16 0 0 1 16-16h9V5l19 20-19 20V32h-7a4 4 0 0 0-4 4v22z"/>',
  bend: '<path d="M14 58V44c0-10 5-17 13-22l5-3-8-8 28-4-4 28-7-8-4 3c-5 3-8 7-8 14v14z"/>',
  go: '<path d="M25 58V28H12L32 5l20 23H39v30z"/>',
  up: '<path d="M25 58V28H12L32 5l20 23H39v30z"/>', dn: '<path d="M25 6v30H12l20 23 20-23H39V6z"/>',
  fin: '<path d="M10 6h7v52h-7zM20 8h10v9H20zM40 8h10v9H40zM30 17h10v9H30zM20 26h10v9H20zM40 26h10v9H40z"/>',
};
const art = (k, flip) => `<svg viewBox="0 0 64 64" fill="currentColor" aria-hidden="true"${flip ? ' style="transform:scaleX(-1)"' : ''}>${ARROW[k]}</svg>`;

export class RaceShow {
  constructor(scene) {
    this.scene = scene; this.phase = null; this.t = 0; this.from = { p: new THREE.Vector3(), q: new THREE.Quaternion(), f: 66, yaw: 0, pitch: 0 };
    this.yaw = 0; this.home = new THREE.Vector3(); this.kick = 0; this.kickV = 0; this.far = 0; this.wide = 0; this.K = 0; this.run = 0; this.racing = false; this.acc = 0; this.lastSp = 0;
    this.hud = $(`<div id="rhud"><div class="rx-pos"><b>1</b><sup>ST</sup><small>/6</small></div>
      <div class="rx-lap"><span class="rx-l"></span><b class="rx-t">0:00.0</b><em class="rx-d"></em></div>
      <div class="rx-turn"><span></span><b></b><i><u></u></i></div>
      <div class="rx-prog"><i></i></div><div class="rx-tower"></div><div class="rx-warn"></div></div>`);
    document.getElementById('hud').appendChild(this.hud);
    this.root = $('<div id="rshow"><div class="rs-title"></div><div class="rs-plate"></div><div class="rs-lights"><i></i><i></i><i></i></div><div class="rs-call"></div><div class="rs-lobby"></div><div class="rs-res"></div><div class="rs-wipe"></div></div>');
    document.body.appendChild(this.root);
    for (const k of ['title', 'plate', 'lights', 'call', 'lobby', 'res', 'wipe']) this[k + 'El'] = this.root.querySelector('.rs-' + k);
    for (const k of ['pos', 'lap', 'turn', 'prog', 'tower', 'warn']) this[k + 'H'] = this.hud.querySelector('.rx-' + k);
    this.lobbyEl.addEventListener('click', (e) => { const b = e.target.closest('[data-r]'); if (b && this.onLobby) { bus.emit('sound', 'ui'); this.onLobby(b.dataset.r); } });
    for (const el of [this.lobbyEl, this.resEl]) el.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
    this.lines = this.makeLines(); scene.add(this.lines);
    this.road = this.makeRoad(); scene.add(this.road);
    this.gates = [this.makeGate(), this.makeGate()]; for (const g of this.gates) scene.add(g.group);
  }
  get on() { return !!this.phase; }
  theme(c) { document.body.style.setProperty('--rc', c); this.col = new THREE.Color(c); }

  // ------------------------------------------------------------ the start, step by step
  capture() {
    const c = G.camera, F = this.from; F.p.copy(c.position); F.q.copy(c.quaternion); F.f = c.fov;
    _d.set(0, 0, -1).applyQuaternion(c.quaternion); F.yaw = Math.atan2(_d.x, _d.z); F.pitch = Math.asin(clamp(_d.y, -1, 1));
  }
  set(p) { if (this.phase === p) return; this.capture(); this.phase = p; this.t = 0; }
  // the bar is full: up into the sky
  launch(yaw, col) {
    this.theme(col); this.yaw = yaw; this.set('up'); this.home.copy(this.from.p);
    document.body.classList.add('rshow'); document.body.classList.remove('racing'); if (G.phone.open) G.phone.toggle();
    G.input.unlock(); bus.emit('sound', 'whoosh');
  }
  // the grid is ready. cars: [{ v() or v, name, sub, side, me }], x/z = the front of the grid, depth = how far back it goes
  begin(o) {
    this.o = o; this.theme(o.col); this.yaw = o.yaw; this.lobby(null);
    if (!this.phase) { this.set('sky'); this.home.set(o.x, G.map.groundY(o.x, o.z) + 2, o.z); document.body.classList.add('rshow'); }
    // the last bit of the way down: behind the grid, looking along it to the start (nearer if there's a wall in the way)
    const fx = Math.sin(o.yaw), fz = Math.cos(o.yaw), y = G.map.groundY(o.x, o.z), back = o.depth + (o.air ? 34 : 12), h = o.air ? 9 : 4.6, sd = o.air ? 9 : 3;
    const e = this.end = { x: o.x - fx * back - fz * sd, y: y + h, z: o.z - fz * back + fx * sd, lx: o.x + fx * 12, ly: y + 1.6, lz: o.z + fz * 12 };
    _d.set(e.x - o.x, h - 1.8, e.z - o.z); const D = _d.length(); _d.divideScalar(D); const hit = G.city.raycast(o.x, y + 1.8, o.z, _d.x, _d.y, _d.z, D + 1);
    if (hit < D) { const k = Math.max(4, hit - 0.8); e.x = o.x + _d.x * k; e.y = y + 1.8 + _d.y * k; e.z = o.z + _d.z * k; }
    // who gets filmed when: everybody once (or a few angles each if there are only a couple of you), your own car last
    const others = o.cars.filter((c) => !c.me), me = o.cars.find((c) => c.me), n = clamp(o.cars.length, 4, 9), list = [];
    for (let i = 0; i < n - 1; i++) list.push(others.length ? others[i % others.length] : me); list.push(me);
    const len = (T.pan + T.count - SETTLE) / n; this.shots = list.map((c, i) => ({ c, k: i === n - 1 ? 0 : (i * 5 + 1) % 6, a: i * len, b: (i + 1) * len })); this.shot = -1;
    this.titleEl.innerHTML = `<b>${E(o.name)}</b><span>${o.sub.map((s) => `<i>${E(s)}</i>`).join('')}</span>`; this.lit = 4; this.lightsEl.className = 'rs-lights';
  }
  // seconds to GO: which part of the start that is
  tick(left) {
    this.left = left;
    if (left > INTRO) this.set('sky');
    else if (left > T.pan + T.count) { if (this.phase !== 'down') { this.set('down'); bus.emit('sound', 'whoosh'); } }
    else if (left > SETTLE) { if (this.phase !== 'pan') { this.set('pan'); this.titleEl.classList.remove('on'); } }
    else if (this.phase !== 'settle' && left > 0) { this.set('settle'); this.plateEl.classList.remove('on'); document.body.classList.remove('rshow'); document.body.classList.add('racing'); }
    if (this.phase === 'down' && this.t > T.down * 0.34) this.titleEl.classList.add('on');
    if (left <= T.count && left > 0) { const n = Math.ceil(left); if (n !== this.lit) { this.lit = n; this.lightsEl.className = 'rs-lights on l' + (T.count - n + 1); this.call(String(n), '', 'num'); bus.emit('sound', 'racebeep'); } }
  }
  go() {
    this.phase = null; this.racing = true; document.body.classList.remove('rshow'); document.body.classList.add('racing');
    this.lightsEl.className = 'rs-lights on go'; setTimeout(() => this.lightsEl.classList.remove('on'), 900);
    this.call('GO!', '', 'go'); bus.emit('sound', 'racego'); this.bounce(78); this.K = 1;
  }
  bounce(v) { this.kickV += v; } // back, then in again
  // leave before it starts: down to where you were standing
  drop() { this.lobby(null); this.titleEl.classList.remove('on'); this.plateEl.classList.remove('on'); this.lightsEl.className = 'rs-lights'; if (this.phase) { this.set('drop'); bus.emit('sound', 'whoosh'); } document.body.classList.remove('rshow', 'racing'); }
  over() { if (this.offer || this.next) G.uiOpen = !!(G.phone && G.phone.open) || !!(G.minimap && G.minimap.isOpen); this.offer = this.next = false; this.racing = false; this.phase = null; document.body.classList.remove('rshow', 'racing', 'rback', 'rfin'); this.hud.classList.remove('on'); this.resEl.classList.remove('on'); this.titleEl.classList.remove('on'); this.plateEl.classList.remove('on'); this.road.visible = false; for (const g of this.gates) g.group.visible = false; this._h = {}; this.auto = false; if (this.slow) { this.slow = 0; G.timeScale = 1; } }

  // while the camera is away you can't do anything with your car, your phone or your guns
  filter(I) {
    if (!this.on) return;
    if (I.pressed.menu && this.lobbyOn && this.onLobby) this.onLobby('leave');
    for (const k in I.pressed) I.pressed[k] = false;
    I.slot = -1; I.fireHeld = I.aimHeld = I.firePressed = false; I.look.x = I.look.y = 0; I.wheelieHeld = I.stoppieHeld = false;
  }

  // ------------------------------------------------------------ the camera (after the normal one, which it takes over from)
  camera(dt) {
    if (!this.on) return;
    const cam = G.camera, F = this.from, P = G.player, v = P.char.vehicle; this.t += dt; const t = this.t, fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    P.lookIdle = 9; if (v) P.camYaw = v.yaw; P.camPitch = 0.18;
    let yaw = this.yaw, pitch = 0, roll = 0, fov = 66, K = 0;
    if (this.phase === 'up') {
      // it crouches, then it's gone, then it floats to a stop
      const k = clamp(t / T.up, 0, 1), R = 1 - Math.pow(1 - Math.pow(k, 2.2), 3.8), u = clamp((k - 0.1) / 0.9, 0, 1), PR = u * u * (3 - 2 * u) + 0.16 * Math.sin(Math.PI * u) * u, V = Math.sin(Math.PI * Math.pow(k, 0.85));
      _p.copy(F.p); _p.x -= fx * 7 * R; _p.z -= fz * 7 * R; _p.y += HIGH * R - 0.6 * Math.sin(clamp(k / 0.26, 0, 1) * Math.PI);
      yaw = F.yaw + angDiff(this.yaw, F.yaw) * sm(k); pitch = mix(F.pitch, SKY, PR); roll = 0.09 * Math.sin(Math.PI * k); fov = mix(F.f, 62, k) + 34 * Math.pow(Math.max(0, V), 1.6); K = Math.max(0, V);
      if (k >= 1) { this.set('sky'); this.t = 0; }
    } else if (this.phase === 'sky') {
      _p.copy(this.home); _p.x -= fx * 7; _p.z -= fz * 7; _p.y += HIGH + Math.sin(t * 0.5) * 1.5;
      yaw = this.yaw + Math.sin(t * 0.16) * 0.09; pitch = SKY + Math.sin(t * 0.23) * 0.02; roll = Math.sin(t * 0.19) * 0.012; fov = 62;
    } else if (this.phase === 'down') {
      const k = clamp(t / T.down, 0, 1), R = 1 - Math.pow(1 - Math.pow(k, 2.1), 3.1), U = sm(k), e = this.end, V = Math.sin(Math.PI * Math.pow(k, 0.9));
      _d.set(e.lx - e.x, e.ly - e.y, e.lz - e.z); const eyaw = Math.atan2(_d.x, _d.z), ep = Math.atan2(_d.y, Math.hypot(_d.x, _d.z));
      _p.set(mix(F.p.x, e.x, R), mix(F.p.y, e.y, R), mix(F.p.z, e.z, R)); _p.x += fx * t * 0.7; _p.z += fz * t * 0.7;
      yaw = F.yaw + angDiff(eyaw, F.yaw) * U; pitch = mix(F.pitch, ep, U) - 0.42 * Math.sin(Math.PI * U) * U; fov = mix(F.f, 60, U) + 24 * Math.pow(Math.max(0, V), 1.6); roll = -0.06 * Math.sin(Math.PI * k); K = Math.max(0, V) * 0.9;
    } else if (this.phase === 'pan') {
      let i = this.shots.findIndex((s) => t < s.b); if (i < 0) i = this.shots.length - 1;
      const S = this.shots[i], c = S.c, cv = typeof c.v === 'function' ? c.v() : c.v; if (i !== this.shot) { this.shot = i; this.plate(c); bus.emit('sound', 'cut'); }
      const at = cv || c.at; // (a friend whose car hasn't come through yet: their place on the grid)
      const A = SHOTS[S.k](cv ? cv.def.len / 2 : 2.2, cv ? Math.min(cv.def.wid, 4) / 2 : 0.95, c.side || 1), k = clamp((t - S.a) / (S.b - S.a), 0, 1.15), sc = cv && cv.kind === 'plane' ? 1.9 : cv && cv.def.len > 6.4 ? 1.35 : 1, cs = Math.cos(at.yaw), sn = Math.sin(at.yaw);
      const W = (a, b, out) => { const x = mix(a[0], b[0], k) * sc, y = mix(a[1], b[1], k) * sc, z = mix(a[2], b[2], k); return out.set(at.x + x * cs + z * sn, (at.y || 0) + y, at.z - x * sn + z * cs); };
      W(A[0], A[1], _p); W(A[2], A[3], _l); cam.position.copy(_p); cam.lookAt(_l); this.lens(A[4] - k * 2.5); cam.updateMatrixWorld(); this.K = Math.max(0, this.K - dt * 5); return;
    } else if (this.phase === 'settle' && v) {
      // round your own car and in behind it: from there it's the normal camera
      const k = clamp(t / 1.75, 0, 1), R = 1 - Math.pow(1 - Math.pow(k, 1.7), 3), pol = (p) => [Math.atan2(p.x - v.x, p.z - v.z), Math.hypot(p.x - v.x, p.z - v.z), p.y - v.y], a = pol(F.p), b = pol(cam.position);
      let da = angDiff(b[0], a[0]); const sd = -Math.sign(angDiff(a[0], v.yaw)) || 1; if (Math.abs(da) > 2.4 && Math.sign(da) === sd) da -= sd * Math.PI * 2;
      const an = a[0] + da * R, r = mix(a[1], b[1], R) + 1.3 * Math.sin(Math.PI * R), h = mix(a[2], b[2], R) + 0.35 * Math.sin(Math.PI * R);
      cam.position.set(v.x + Math.sin(an) * r, v.y + h, v.z + Math.cos(an) * r); _l.set(mix(v.x, P.camLook.x, R), mix(v.y + 0.6, P.camLook.y, R), mix(v.z, P.camLook.z, R)); cam.lookAt(_l); this.lens(mix(F.f, 66, R)); cam.updateMatrixWorld(); return;
    } else if (this.phase === 'finish' && v) {
      // over the line: once round the car while it slows down, then back to you
      const k = clamp(t / 2.4, 0, 1), U = sm(k), a = Math.atan2(F.p.x - v.x, F.p.z - v.z), a0 = this.fa === undefined ? (this.fa = angDiff(a, v.yaw)) : this.fa, an = v.yaw + a0 + 2.5 * U, L = v.def.len, r = mix(this.fr || (this.fr = Math.max(4, Math.min(16, Math.hypot(F.p.x - v.x, F.p.z - v.z)))), L * 0.75 + 2.6, sm(k * 1.5)), h = mix(2.4, 0.95, U);
      _d.set(Math.sin(an), 0, Math.cos(an)); const hit = G.city.raycast(v.x, v.y + 1, v.z, _d.x, 0, _d.z, r + 0.5), rr = Math.max(2, Math.min(r, hit - 0.5));
      cam.position.set(v.x + _d.x * rr, v.y + h, v.z + _d.z * rr); _l.set(v.x, v.y + 0.7, v.z); cam.lookAt(_l); this.lens(mix(F.f, 48, sm(k * 1.4))); cam.updateMatrixWorld();
      if (k >= 1) { this.set('drop'); this.auto = false; } return;
    } else if (this.phase === 'drop') {
      const k = clamp(t / 1.15, 0, 1), R = 1 - Math.pow(1 - Math.pow(k, 2), 3); _q.copy(cam.quaternion); cam.position.lerpVectors(F.p, _p.copy(cam.position), R); cam.quaternion.slerpQuaternions(F.q, _q, sm(k)); this.lens(mix(F.f, 66, k) + 22 * Math.sin(Math.PI * k)); cam.updateMatrixWorld(); this.K = Math.sin(Math.PI * k);
      if (k >= 1) this.phase = null; return;
    } else { this.phase = null; return; }
    cam.position.copy(_p); const cp = Math.cos(pitch); _l.set(_p.x + Math.sin(yaw) * cp, _p.y + Math.sin(pitch), _p.z + Math.cos(yaw) * cp); cam.up.set(0, 1, 0); cam.lookAt(_l); if (roll) cam.rotateZ(roll); this.lens(fov); cam.updateMatrixWorld(); this.K = K;
  }
  lens(f) { const c = G.camera; if (Math.abs(c.fov - f) > 0.02) { c.fov = f; c.updateProjectionMatrix(); } }
  // racing: what the speed adds to the chase camera (player.js asks). Further back and wider the faster you go; and the bounce
  chase(v, dt) {
    if (!this.racing || !v) { this.far = this.wide = 0; return null; }
    const sp = Math.hypot(v.vx, v.vz), k = clamp((sp - 8) / 58, 0, 1), a = clamp((sp - this.lastSp) / Math.max(dt, 0.001), -30, 30); this.lastSp = sp; this.acc += (a - this.acc) * Math.min(1, dt * 3);
    this.far += (Math.pow(k, 1.15) * 4.6 + clamp(this.acc * 0.055, -0.7, 0.9) - this.far) * Math.min(1, dt * 2.6); this.wide += (k * 21 - this.wide) * Math.min(1, dt * 3);
    const n = Math.max(0, k - 0.62) * 0.05, w = performance.now() / 1000; // (flat out, everything trembles a little)
    return { d: this.far + this.kick, f: this.wide + this.kick * 5.5, x: Math.sin(w * 61) * n, y: Math.sin(w * 73 + 1) * n };
  }

  // ------------------------------------------------------------ per frame
  update(dt) {
    // the bounce is a spring: out, back past where it was, and still
    if (this.kick || this.kickV) { for (let i = 0; i < 2; i++) { const h = dt / 2; this.kickV += (-190 * this.kick - 9.5 * this.kickV) * h; this.kick += this.kickV * h; } if (Math.abs(this.kick) + Math.abs(this.kickV) < 0.01) this.kick = this.kickV = 0; }
    if (this.slow) { const left = this.slow - performance.now(); if (left <= 0) { this.slow = 0; G.timeScale = 1; } else G.timeScale = left > 350 ? 0.3 : mix(1, 0.3, left / 350); }
    const v = G.player.char.vehicle, sp = v ? (v.vel ? v.vel.length() : Math.hypot(v.vx, v.vz)) : 0;
    if (!this.on) { const want = this.racing && v ? Math.pow(clamp((sp - (v.kind === 'plane' ? 34 : 21)) / 40, 0, 1), 1.15) : 0; this.K += (want - this.K) * Math.min(1, dt * (want > this.K ? 5 : 2.4)); }
    const L = this.lines, K = this.K; L.visible = K > 0.015;
    if (L.visible) { this.run += dt * (this.on ? 190 : 30 + sp * 1.9); L.material.uniforms.uT.value = this.run; L.material.uniforms.uK.value = K; }
    for (const g of this.gates) if (g.pop > 0) { g.pop -= dt * 2.2; const k = 1 - Math.max(0, g.pop); g.group.scale.set(g.w * (1 + k * 0.7), 1 + k * 0.5, g.w); g.sign.material.opacity = g.op * (1 - k); g.bm.opacity = 0.9 * (1 - k); if (g.pop <= 0) g.group.visible = false; }
  }

  // ------------------------------------------------------------ white lines past the camera: one draw, all in the shader
  makeLines() {
    const N = G.R.q && G.R.q.name === 'Low' ? 90 : 170, seed = new Float32Array(N * 16), cor = new Float32Array(N * 8), pos = new Float32Array(N * 12), idx = [];
    for (let i = 0; i < N; i++) { const a = [Math.random() * 6.2832, Math.random(), Math.random(), i / N]; for (let k = 0; k < 4; k++) { seed.set(a, (i * 4 + k) * 4); cor.set([k & 1 ? 1 : -1, k >> 1], (i * 4 + k) * 2); } idx.push(...[0, 1, 2, 2, 1, 3].map((q) => q + i * 4)); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4)); g.setAttribute('aCor', new THREE.BufferAttribute(cor, 2)); g.setIndex(idx);
    const m = new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uK: { value: 0 } }, transparent: true, depthWrite: false, depthTest: false, ...ONTOP,
      vertexShader: `attribute vec4 aSeed; attribute vec2 aCor; uniform float uT; uniform float uK; varying float vA; varying float vS;
        void main() { float r = 2.6 + aSeed.y * 5.5, z = mod(aSeed.z * 90.0 + uT * (0.75 + aSeed.w * 0.5), 90.0) - 90.0, len = 3.0 + uK * 15.0 * (0.4 + aSeed.y);
          vec2 d = vec2(cos(aSeed.x), sin(aSeed.x)); float zz = z - len * aCor.y; vec3 p = vec3(d * r * vec2(1.25, 0.8), min(zz, -0.4));
          p.xy += vec2(-d.y, d.x) * aCor.x * (0.006 + 0.012 * aSeed.w + 0.0007 * -zz); float o = r / max(0.5, -zz);
          vA = step(aSeed.w, uK * 1.05) * smoothstep(0.07, 0.4, o) * smoothstep(-90.0, -60.0, z) * uK; vS = aCor.y;
          gl_Position = projectionMatrix * vec4(p, 1.0); if (vA < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`,
      fragmentShader: `varying float vA; varying float vS; void main() { gl_FragColor = vec4(vec3(${G.R.ultra ? '1.7' : '1.0'}), vA * 0.62 * (1.0 - vS)); }` });
    const M = new THREE.Mesh(g, m); M.frustumCulled = false; M.renderOrder = 30; M.visible = false; return M;
  }

  // ------------------------------------------------------------ the arrows on the road: always the next 150 metres of the course
  makeRoad() {
    const N = 20, W = 2.5, D = 1.9, H = 1.35, v = [], quad = (a, b, c, d) => v.push(...a, ...b, ...c, ...c, ...b, ...d);
    quad([-W, 0, -D], [0, 0, 0.4], [-W, 0, -D + H], [0, 0, 0.4 + H]); quad([0, 0, 0.4], [W, 0, -D], [0, 0, 0.4 + H], [W, 0, -D + H]);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); const a = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aCol', a);
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -12, ...ONTOP,
      vertexShader: 'attribute vec4 aCol; varying vec4 vC; void main() { vC = aCol; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec4 vC; void main() { gl_FragColor = vec4(${G.R.ultra ? 'pow(vC.rgb, vec3(2.2)) * 2.2' : 'vC.rgb'}, vC.a); }` });
    const M = new THREE.InstancedMesh(g, m, N); M.frustumCulled = false; M.renderOrder = 4; M.visible = false; M.count = N; this.roadA = a; this.roadN = N; this.roadS = []; return M;
  }
  // route = races.js' racing line, s = how far along you are. Yellow = this way; red = brake, you're too fast for what's coming
  arrows(route, s, v, end) {
    const M = this.road, N = this.roadN, step = 7.5, i0 = Math.ceil((s + 8) / step), spec = v.spec, lat = spec.bike ? 15.5 * spec.gripMul : spec.grip * 9.81, brake = (spec.bike ? spec.brake : spec.brake * 9.81) * 0.62, sp = Math.max(0, v.speed); let y = v.y, n = 0;
    const near = route.corners.filter((c) => c.s > s - 12 && c.s < s + 260);
    for (let i = 0; i < N; i++) {
      const q = (i0 + i) * step; if (q > end - 3) break;
      const p = route.at(q), g = G.map.groundY(p.x, p.z, y + 1.5); y = g > -1 ? g : y;
      _p.set(p.x, y + 0.07, p.z); _q.setFromAxisAngle(_up, Math.atan2(p.dx, p.dz)); _s.set(1, 1, 1); _m.compose(_p, _q, _s); M.setMatrixAt(n, _m);
      let lim = 99; for (const c of near) { const d = c.s - q; if (d > -c.R) lim = Math.min(lim, Math.sqrt(lat * Math.max(6, c.R) * 0.85 + 2 * brake * Math.max(0, d))); }
      const hot = clamp((sp - lim * 0.92) / (lim * 0.22), 0, 1), corner = near.some((c) => Math.abs(c.s - q) < c.R * 1.5 + 4);
      const w = 0.5 + 0.5 * Math.sin((q - this.run * 0.25 - G.t * 26) * 0.21), a = clamp((q - s - 5) / 9, 0, 1) * clamp((N - i) / 5, 0, 1);
      _c.copy(this.col).lerp(RED, hot); if (corner && hot < 0.2) _c.lerp(WHITE, 0.35 * w); this.roadA.setXYZW(n, _c.r, _c.g, _c.b, a * (corner ? 0.95 : 0.55 + 0.4 * w)); n++;
    }
    M.count = n; M.visible = n > 0; M.instanceMatrix.needsUpdate = true; this.roadA.needsUpdate = true;
  }

  // ------------------------------------------------------------ gates: two light posts with a sign of light between them
  makeGate() {
    const group = new THREE.Group(), beamG = new THREE.CylinderGeometry(0.16, 0.16, 7.4, 8), mk = (o) => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, ...o });
    const bm = mk({ color: 0xffffff, opacity: 0.9 }), beam = new THREE.Group();
    for (const s of [-1, 1]) { const b = new THREE.Mesh(beamG, bm); b.position.set(s * 8.4, 3.7, 0); beam.add(b); const f = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.75, 20).rotateX(-Math.PI / 2), bm); f.position.set(s * 8.4, 0.12, 0); beam.add(f); }
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(16.4, 2.5), mk({ opacity: 0.95, map: signTex('go') })); sign.position.y = 6.1; sign.renderOrder = 6;
    group.add(beam); group.add(sign); group.visible = false; return { group, bm, sign, pop: 0, w: 1, op: 0.95, key: '' };
  }
  // cp = the next checkpoint, dir = the way you come in, th = how far you turn there (0 = straight on)
  gate(key, x, y, z, dir, th, size, last) {
    let g = this.gates[0];
    if (g.key !== key) { // through it: that one bursts, the next one comes up
      if (g.key && g.group.visible) { this.gates.reverse(); g.pop = 1; g.key = ''; g = this.gates[0]; }
      g.key = key; g.pop = 0; const kind = last ? 'fin' : Math.abs(th) > 0.35 ? 'turn' : 'go'; if (g.kind !== kind) { g.kind = kind; g.sign.material.map = signTex(kind); g.sign.material.needsUpdate = true; }
      g.dir = kind === 'turn' ? (th > 0 ? -1 : 1) : 0; g.w = size; g.group.position.set(x, y, z); g.group.rotation.y = dir + Math.PI; // (its front looks at you)
      g.sign.scale.set(g.dir < 0 ? -1 : 1, 1, 1); g.sign.material.opacity = g.op; g.bm.opacity = 0.9; g.born = 0; g.bm.color.copy(last ? WHITE : this.col); g.sign.material.color.copy(kind === 'turn' || last ? WHITE : this.col); g.sign.visible = kind !== 'fin'; g.group.visible = true; // (the finish has its own gantry)
    }
    g.born = Math.min(1, g.born + G.dt * 3); const u = 1 - Math.pow(1 - g.born, 3); g.group.scale.set(g.w * (0.6 + 0.4 * u), u, g.w);
    const map = g.sign.material.map; if (g.kind === 'turn') map.offset.x = -(G.t * 1.3) % 1; else if (g.kind === 'go') map.offset.y = -(G.t * 0.9) % 1;
  }

  // ------------------------------------------------------------ the lobby in the sky
  // L = { name, sub: [...], kick, map: svg, facts: [[k, v]], racers: [{ name, car, cls, host, me }], left, mine, wait }
  lobby(L) {
    this.lobbyOn = !!L; this.lobbyEl.classList.toggle('on', !!L); if (!L) { this._lk = ''; return; }
    const key = L.name + '|' + L.mine + '|' + L.racers.map((r) => [r.name, r.car, r.host]).join();
    if (key !== this._lk) {
      const fresh = !this._lk; this._lk = key;
      this.lobbyEl.innerHTML = `<div class="rl${fresh ? ' in' : ''}"><header><small>${E(L.kick)}</small><h1>${E(L.name)}</h1></header>
        <section class="rl-tr"><div class="rl-map">${L.map}</div><dl>${L.facts.map(([k, v]) => `<div><dt>${E(k)}</dt><dd>${E(v)}</dd></div>`).join('')}</dl></section>
        <section class="rl-gr"><h2>On the grid<b>${L.racers.length}</b></h2><ol>${L.racers.map((r, i) => `<li class="${r.me ? 'me' : ''}"><i>${i + 1}</i><span><b>${E(r.name)}</b><small>${E(r.car || 'Getting ready')}</small></span>${r.cls ? `<u style="--k:${r.cls.color}">${r.cls.letter}</u>` : ''}${r.host ? '<em>Host</em>' : ''}</li>`).join('')}${L.racers.length < 2 ? '<li class="no"><span><small>Alone? Then you race the street crew.</small></span></li>' : ''}</ol></section>
        <footer><div class="rl-c"><small>${L.mine ? 'Starts by itself in' : 'Race starts in'}</small><strong></strong></div>${L.mine ? '<button class="go" data-r="start">Start Race</button><button data-r="cancel">Cancel Race</button>' : `<p>Waiting for ${E(L.wait)}</p>`}<button data-r="leave">Leave Race</button></footer></div>`;
    }
    const s = this.lobbyEl.querySelector('.rl-c strong'), c = clock(L.left); if (s && s.textContent !== c) { s.textContent = c; s.classList.toggle('low', L.left < 11); if (L.left < 11) bus.emit('sound', 'click'); }
  }

  // ------------------------------------------------------------ words on the screen
  call(text, sub = '', cls = '', ms = 1500) {
    const c = this.callEl; c.className = 'rs-call ' + cls; c.innerHTML = `<b data-t="${E(text)}">${E(text)}</b>${sub ? `<span>${E(sub)}</span>` : ''}`; void c.offsetWidth; c.classList.add('on');
    clearTimeout(this._ct); this._ct = setTimeout(() => c.classList.remove('on'), cls === 'num' ? 850 : ms);
  }
  plate(c) { this.plateEl.innerHTML = `<i>${c.pos}</i><b>${E(c.name)}</b><small>${E(carLine(typeof c.v === 'function' ? c.v() : c.v))}</small>`; this.plateEl.classList.remove('on'); void this.plateEl.offsetWidth; this.plateEl.classList.add('on'); }
  wipe() { const w = this.wipeEl; w.classList.remove('on'); void w.offsetWidth; w.classList.add('on'); }
  flash(cls) { const h = this.hud; h.classList.remove('hit', 'up', 'down', 'cp'); void h.offsetWidth; h.classList.add(cls); }

  // ------------------------------------------------------------ the racing HUD. d = { pos, n, lap: [a, b, word], time, turn: { kind, flip, d, k, hot }, tower: [{ id, name, gap, me }], prog: [{ id, k, me }], warn, back }
  draw(d) {
    const H = this._h || (this._h = {}), set = (k, val, fn) => { if (H[k] !== val) { H[k] = val; fn(val); } };
    if (!H.on) { H.on = true; this.hud.classList.add('on'); }
    if (H.pos !== d.pos) {
      const was = H.pos; H.pos = d.pos; const b = this.posH; b.querySelector('b').textContent = d.pos; b.querySelector('sup').textContent = ord(d.pos);
      if (was) { const up = d.pos < was; this.flash(up ? 'up' : 'down'); bus.emit('sound', up ? 'posup' : 'posdown'); }
    }
    set('n', d.n, (x) => { this.posH.querySelector('small').textContent = '/' + x; });
    set('lap', d.lap ? d.lap.join() : '', () => { this.lapH.querySelector('.rx-l').innerHTML = d.lap ? `${d.lap[2]} <b>${d.lap[0]}</b>/${d.lap[1]}` : 'TIME'; });
    set('time', lapTime(d.time), (x) => { this.lapH.querySelector('.rx-t').textContent = x; });
    const t = d.turn; this.turnH.classList.toggle('on', !!t);
    if (t) {
      set('tk', t.kind + (t.flip ? 1 : 0), () => { this.turnH.firstElementChild.innerHTML = art(t.kind, t.flip); this.turnH.classList.remove('new'); void this.turnH.offsetWidth; this.turnH.classList.add('new'); });
      set('td', t.d, (x) => { this.turnH.querySelector('b').innerHTML = x === '' ? '' : `${x}<small>m</small>`; }); set('tb', Math.round(t.k * 40), (x) => { this.turnH.querySelector('u').style.transform = `scaleX(${x / 40})`; });
      this.turnH.classList.toggle('near', t.k > 0.62); this.turnH.classList.toggle('hot', !!t.hot);
    }
    if (d.tower) this.towerRows(d.tower); if (d.prog) this.progDots(d.prog);
    set('warn', d.back ? 'b' + d.back : d.warn || '', () => { const w = this.warnH; w.className = 'rx-warn' + (d.back ? ' on back' : d.warn ? ' on' : ''); w.innerHTML = d.back ? `<b>${d.back}</b><span>${E(d.why || 'Back on the track')}</span>` : E(d.warn || ''); });
  }
  split(diff) { const e = this.lapH.querySelector('.rx-d'); e.textContent = (diff > 0 ? '+' : '-') + Math.abs(diff).toFixed(1); e.className = 'rx-d on ' + (diff > 0 ? 'bad' : 'good'); clearTimeout(this._sp); this._sp = setTimeout(() => e.classList.remove('on'), 2200); }
  towerRows(L) { // they slide past each other when somebody overtakes
    const R = this._rows || (this._rows = new Map()), seen = new Set();
    L.forEach((r, i) => {
      seen.add(r.id); let e = R.get(r.id); if (!e) { e = $('<div><i></i><b></b><small></small></div>'); this.towerH.appendChild(e); R.set(r.id, e); e.children[1].textContent = r.name; }
      if (e._i !== i) { e._i = i; e.style.setProperty('--i', i); } if (e._p !== r.p) { e._p = r.p; e.children[0].textContent = r.p; } if (e._g !== r.gap) { e._g = r.gap; e.children[2].textContent = r.gap; } const c = r.me ? 'me' : r.out ? 'out' : ''; if (e.className !== c) e.className = c;
    });
    for (const [id, e] of R) if (!seen.has(id)) { e.remove(); R.delete(id); }
  }
  progDots(L) {
    const R = this._dots || (this._dots = new Map()), seen = new Set();
    for (const r of L) { seen.add(r.id); let e = R.get(r.id); if (!e) { e = $('<u></u>'); if (r.me) e.className = 'me'; this.progH.appendChild(e); R.set(r.id, e); } e.style.left = (clamp(r.k, 0, 1) * 100).toFixed(1) + '%'; if (r.me) this.progH.firstElementChild.style.transform = `scaleX(${clamp(r.k, 0, 1).toFixed(3)})`; }
    for (const [id, e] of R) if (!seen.has(id)) { e.remove(); R.delete(id); }
  }

  // ------------------------------------------------------------ over the line
  finish(o) { // { title, sub, win, rows: [{ pos, name, time, me }], foot }
    this.racing = false; this.road.visible = false; document.body.classList.remove('rback'); document.body.classList.add('rfin'); this.hud.classList.remove('on'); this._h = {}; if (o.auto) { this.auto = true; this.fa = this.fr = undefined; this.set('finish'); }
    for (const g of this.gates) if (g.pop <= 0) { g.pop = g.group.visible ? 1 : 0; g.key = ''; }
    if (!o.dnf && !(G.net && G.net.connected)) this.slow = performance.now() + 1100; // (online the others are still racing)
    this.resEl.innerHTML = `<div class="${o.dnf ? 'dnf' : o.win ? 'win' : ''}"><h1>${E(o.title)}</h1><p>${E(o.sub)}</p><ol>${o.rows.map((r) => `<li class="${r.me ? 'me' : ''}"><i>${r.pos}</i><b>${E(r.name)}</b><small>${E(r.time)}</small></li>`).join('')}</ol>${o.foot ? `<footer>${E(o.foot)}</footer>` : ''}</div>${o.win ? `<div class="conf">${Array.from({ length: 46 }, (_, i) => `<s style="left:${(i * 37) % 100}%;--d:${((i * 53) % 90) / 60}s;--r:${(i * 71) % 360}deg;--c:${['#ffe81a', '#ff3f9e', '#29f0ff', '#fff', '#7d42ff'][i % 5]}"></s>`).join('')}</div>` : ''}`;
    setTimeout(() => this.resEl.classList.add('on'), o.dnf ? 100 : 500);
    // CrazyGames' Full Launch build: double the prize for a video, or carry on
    this.next = false; this.offer = o.prize > 0 && G.cg.canOffer() && G.cg.since() > 5; if (!this.offer) return;
    this.resEl.firstChild.insertAdjacentHTML('beforeend', `<nav><button data-v="1">${VIDEO} Double it</button><button data-v="0">Continue</button></nav>`); G.uiOpen = true; G.input.unlock();
    this.resEl.querySelector('nav').addEventListener('click', async (e) => {
      const b = e.target.closest('button'); if (!b || G.cg.busy || this.next) return; bus.emit('sound', 'ui');
      if (b.dataset.v === '1' && await G.cg.reward(o.prize, 'Race prize doubled')) { const f = this.resEl.querySelector('footer'), n = this.resEl.querySelector('nav'); if (f) f.textContent = '+' + fmtMoney(o.prize * 2); if (n) n.remove(); this.offer = false; setTimeout(() => { this.next = true; }, 1800); } else this.next = true;
    });
  }
}

const ONTOP = { blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
const RED = new THREE.Color('#ff2338'), WHITE = new THREE.Color('#ffffff');
// the signs in the gates: rows of arrows that run the way you have to go, or a chequered flag
const TEX = {};
function signTex(kind) {
  if (TEX[kind]) return TEX[kind];
  const c = document.createElement('canvas'); c.width = 256; c.height = kind === 'fin' ? 128 : kind === 'go' ? 128 : 256; const g = c.getContext('2d'), W = c.width, H = c.height;
  if (kind === 'fin') { for (let y = 0; y < 4; y++) for (let x = 0; x < 8; x++) { g.fillStyle = (x + y) % 2 ? '#ffffff' : 'rgba(0,0,0,0.75)'; g.fillRect(x * 32, y * 32, 32, 32); } }
  else if (kind === 'turn') { g.fillStyle = 'rgba(8,8,12,0.62)'; g.fillRect(0, 0, W, H); g.fillStyle = '#ff2338'; g.beginPath(); g.moveTo(30, 20); g.lineTo(110, 20); g.lineTo(226, 128); g.lineTo(110, 236); g.lineTo(30, 236); g.lineTo(146, 128); g.fill(); }
  else { g.clearRect(0, 0, W, H); g.fillStyle = 'rgba(255,255,255,0.9)'; g.beginPath(); g.moveTo(60, 104); g.lineTo(128, 40); g.lineTo(196, 104); g.lineTo(196, 74); g.lineTo(128, 10); g.lineTo(60, 74); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  if (kind === 'turn') t.repeat.set(5, 1); else if (kind === 'go') t.repeat.set(3, 2); else t.repeat.set(2, 1);
  return (TEX[kind] = t);
}

// a drawing of the course for the lobby: the line, the start, and a light running along it
export function trackSvg(route) {
  const n = route.def.type === 'circuit' ? route.S.findIndex((s) => s >= route.len / route.laps - 1) + 1 : route.P.length, P0 = route.P.slice(0, n || route.P.length), sp = (k) => { const q = P0.map((p) => p[k]); return Math.max(...q) - Math.min(...q); }, tall = sp('z') > sp('x') * 1.1, P = tall ? P0.map((p) => ({ x: -p.z, z: p.x })) : P0; // (a tall track lies on its side)
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const p of P) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
  const w = Math.max(60, x1 - x0), h = Math.max(60, z1 - z0), k = Math.min(268 / w, 148 / h), ox = 160 - (x0 + x1) / 2 * k, oz = 90 - (z0 + z1) / 2 * k, X = (p) => `${(ox + p.x * k).toFixed(1)} ${(oz + p.z * k).toFixed(1)}`, d = 'M' + P.map(X).join('L') + (route.def.type === 'circuit' ? 'Z' : '');
  const a = P[0], b = P[P.length - 1];
  return `<svg viewBox="0 0 320 180" aria-hidden="true"><path class="a" d="${d}"/><path class="b" d="${d}"/><path class="c" pathLength="100" d="${d}"/><circle class="s" cx="${ox + a.x * k}" cy="${oz + a.z * k}" r="7"/>${route.def.type === 'circuit' ? '' : `<rect class="f" x="${ox + b.x * k - 6}" y="${oz + b.z * k - 6}" width="12" height="12"/>`}</svg>`;
}
export const carLine = (v) => (v && v.def ? `${v.def.name}${v.spec && v.spec.pi ? ` · ${v.spec.pi}` : ''}` : '');
export const carClass = (v) => (v && v.spec && v.spec.pi ? piClass(v.spec.pi) : null);
