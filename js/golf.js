// Six holes at the Aurelia Country Club, alone or with up to three friends. Everybody plays their own ball at the same time and
// waits for the others at the end of a hole. The course itself (heights, what the ball lies on) is plain data in aurelia.js,
// so a shot rolls exactly over the ground you see, and lands in the same place on everybody's screen.
import * as THREE from './three.js';
import { G, bus, clamp, fmtMoney, escapeHtml as E } from './game.js';
import { GeoBuilder, F } from './models.js';
import { MAT } from './render.js';
import { HOLES, landY, slope, lie, AUR, WATER, waterSd } from './aurelia.js';
import { SPOTS } from './aureliabuild.js';
import { hold, mate, mates, plural } from './sport.js';
import { GolfMap } from './golfmap.js';

const GR = 9.81, PI = Math.PI, rn = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); }, mix = (a, b, t) => a + (b - a) * t, sm = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const CLUBS = [['Driver', 215, 17], ['3 wood', 188, 19], ['5 iron', 160, 24], ['7 iron', 134, 30], ['9 iron', 108, 38], ['Wedge', 82, 47], ['Sand wedge', 52, 56], ['Putter', 0, 0]].map(([n, d, a]) => ({ n, d, a: a * PI / 180, putt: !d }));
// what the ball lies on: name, how much of your power is left, bounce, grip on the bounce, how fast it stops rolling
const LIE = { tee: ['Tee', 1, 0.3, 0.5, 4.4], fairway: ['Fairway', 1, 0.3, 0.5, 4.4], fringe: ['Fringe', 0.97, 0.28, 0.5, 2.6], green: ['Green', 1, 0.28, 0.56, 0.92], rough: ['Rough', 0.82, 0.18, 0.46, 6.2], sand: ['Bunker', 0.6, 0.04, 0.2, 15], water: ['Water', 1, 0, 0, 20] };
const NAMES = { '-4': 'CONDOR', '-3': 'ALBATROSS', '-2': 'EAGLE', '-1': 'BIRDIE', 0: 'PAR', 1: 'BOGEY', 2: 'DOUBLE BOGEY' }, COL = [0xffffff, 0xffe14a, 0xff7fc4, 0x6fe3ff], MAX = 10;
const ground = (x, z) => landY(x, z);

// one 120th of a second of a ball's life
function tick(b, h) {
  if (b.done) return;
  if (b.air) {
    b.vy -= GR * h; b.vx += (b.wx + b.cx) * h; b.vz += (b.wz + b.cz) * h; b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h; b.t += h;
    if (b.y < 14 && (b.n = (b.n || 0) + 1) % 2) { const t = G.city.topAt(b.x, b.z, 0.12, 30); if (t > b.y + 0.1 && t > ground(b.x, b.z) + 0.4) { b.x -= b.vx * h * 3; b.z -= b.vz * h * 3; b.vx *= -0.28; b.vz *= -0.28; b.cx = b.cz = 0; b.hit = 'tree'; } }
    const g = ground(b.x, b.z), L = b.y < Math.max(g, WATER) + 0.02 ? lie(b.x, b.z) : null; if (!L && g > WATER) { if (AUR.sd(b.x, b.z) > 6 && waterSd(b.x, b.z) < -9) b.dry = [b.x, b.z]; return; }
    if (L === 'water') { if (b.y < WATER + 0.05) { b.wet = b.done = true; b.y = WATER; } return; }
    if (b.y > g) return; b.y = g; const [sx, sz] = slope(b.x, b.z), l = Math.hypot(sx, 1, sz), nx = -sx / l, ny = 1 / l, nz = -sz / l, vn = b.vx * nx + b.vy * ny + b.vz * nz, Q = LIE[L] || LIE.rough, e = Q[2] * (1 - b.spin * 0.45), f = Q[3] * (1 - b.spin * (b.b ? 0.1 : 0.5)); b.b = (b.b || 0) + 1; b.hit = 'land'; b.cx = b.cz = b.wx = b.wz = 0;
    if (-vn * e < 0.55 || L === 'sand') { b.air = false; b.vx = (b.vx - vn * nx) * f; b.vz = (b.vz - vn * nz) * f; b.vy = 0; } else { b.vx = (b.vx - vn * nx) * f - vn * e * nx; b.vy = (b.vy - vn * ny) * f - vn * e * ny; b.vz = (b.vz - vn * nz) * f - vn * e * nz; }
    return;
  }
  const L = lie(b.x, b.z), dec = (LIE[L] || LIE.rough)[4], [sx, sz] = slope(b.x, b.z), ax = -GR * 0.714 * sx, az = -GR * 0.714 * sz, sp = Math.hypot(b.vx, b.vz); b.r = (b.r || 0) + h;
  if (L === 'water') { b.wet = b.done = true; return; } if (AUR.sd(b.x, b.z) > 6) b.dry = [b.x, b.z];
  if ((sp < 0.06 && Math.hypot(ax, az) < dec * 1.02) || b.r > 22) { b.done = true; b.vx = b.vz = 0; return; }
  const k = sp > 1e-4 ? Math.min(dec * h, sp) / sp : 0; b.vx += ax * h - b.vx * k; b.vz += az * h - b.vz * k; const nx = b.x + b.vx * h, nz = b.z + b.vz * h, t = G.city.topAt(nx, nz, 0.03, 30); if (t > b.y + 0.12 && t > ground(nx, nz) + 0.3) { b.vx *= -0.3; b.vz *= -0.3; } else { b.x = nx; b.z = nz; } b.y = ground(b.x, b.z);
  const H = HOLES[b.h], dx = b.x - H.pin[0], dz = b.z - H.pin[1], d = Math.hypot(dx, dz); if (d < 0.15 && sp < 2.5) { b.in = b.done = true; b.x = H.pin[0]; b.z = H.pin[1]; b.y = ground(b.x, b.z) - 0.07; }
}
const launch = (h, p, v, c, w, spin, roll) => ({ h, x: p[0], y: p[1], z: p[2], vx: v[0], vy: v[1], vz: v[2], cx: c[0], cz: c[1], wx: w[0], wz: w[1], spin, air: !roll, t: 0, acc: 0, dry: [p[0], p[2]], done: false });

export class Golf {
  constructor(S, scene) {
    this.S = S; this.scene = scene; this.R = null; this.balls = new Map(); this.others = new Map(); this.V = Array.from({ length: 6 }, () => new THREE.Vector3()); this.M = new THREE.Matrix4(); this.meter = { p: 0, v: 0, set: 0 };
    const bm = new THREE.SphereGeometry(0.034, 14, 10); this.mk = (i) => { const m = new THREE.Mesh(bm, new THREE.MeshLambertMaterial({ color: COL[i % 4], emissive: COL[i % 4], emissiveIntensity: 0.28 })); m.visible = false; m.castShadow = true; scene.add(m); return m; }; this.ball = this.mk(0);
    const L = (n, c, o) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false })); l.frustumCulled = false; l.visible = false; scene.add(l); return l; }; this.trail = L(90, 0xffffff, 0.75); this.line = L(40, 0xfff2b0, 0.85);
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.72, 1, 40).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: 0xffe14a, transparent: true, opacity: 0.9, depthTest: false, depthWrite: false })); this.ring.renderOrder = 5; this.ring.visible = false; scene.add(this.ring);
    // little beads that run down the slope of the green
    this.beads = new THREE.InstancedMesh(new THREE.CircleGeometry(0.035, 8).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.8, depthWrite: false }), 361); this.beads.frustumCulled = false; this.beads.visible = false; this.beads.count = 0; for (let i = 0; i < 361; i++) this.beads.setColorAt(i, new THREE.Color(1, 1, 1)); scene.add(this.beads);
    this.map = new GolfMap(this, scene); // the hole from above
  }
  club() { // a shaft as long as it needs to be, and three heads for it
    const mk = (fn) => { const b = new GeoBuilder(); fn(b); const m = new THREE.Mesh(b.build(), MAT.city); m.castShadow = true; return m; }, g = new THREE.Group(); g.matrixAutoUpdate = false;
    g.shaft = mk((b) => { b.cyl(0, -1, 0, 0.0065, 0.76, 7, 0xc9ced2, F.METAL); b.cyl(0, -0.26, 0, 0.013, 0.26, 8, 0x1a1a1e, F.RUBBER); }); g.heads = [mk((b) => b.sphere(0, 0.02, 0.045, 0.045, 0.03, 0.06, 14, 9, 0x16181c, F.METAL)), mk((b) => { b.boxMM(-0.008, -0.01, -0.01, 0.012, 0.05, 0.085, 0xd3d7da, F.METAL); b.boxMM(0.012, -0.004, 0.02, 0.014, 0.035, 0.08, 0x8a9096, F.METAL); }), mk((b) => { b.boxMM(-0.03, -0.004, -0.05, 0.014, 0.022, 0.06, 0x2a2e33, F.METAL); b.boxMM(0.014, -0.002, -0.045, 0.017, 0.02, 0.055, 0xc9a75a, F.METAL); })]; g.add(g.shaft, ...g.heads); this.scene.add(g); return g;
  }
  // standing at the ball: k 0 at the ball, below 0 back and up, above 0 through and round. Everything lies in one tilted plane
  pose(c, aim, bx, by, bz, k, type, club) {
    const [C, D, H, K, X, Y] = this.V, yaw = aim - PI / 2, fx = Math.sin(yaw), fz = Math.cos(yaw), ax = Math.sin(aim), az = Math.cos(aim), far = type === 2 ? 0.46 : type === 0 ? 0.86 : 0.72; c.x = bx - fx * far + ax * (type === 0 ? -0.12 : 0); c.z = bz - fz * far + az * (type === 0 ? -0.12 : 0); c.y = ground(c.x, c.z); c.yaw = yaw; c.vx = c.vz = c.vy = 0; c.grounded = true;
    C.set(c.x + fx * 0.16, c.y + 1.27, c.z + fz * 0.16); D.set(bx, by + 0.02, bz).sub(C); const len = D.length(), R = type === 2 ? 0.5 : 0.55; D.multiplyScalar(1 / len); const rot = (o, a) => { const s = Math.sin(a), q = Math.cos(a); return o.set(D.x * q + ax * s, D.y * q, D.z * q + az * s); };
    rot(H, k).multiplyScalar(R).add(C); const a = type === 2 ? k : k < 0 ? k * 1.42 : k * 1.2; rot(K, a); rot(X, a + PI / 2); const l = len - R + 0.2;
    hold(c, { x: H.x + K.x * 0.07, y: H.y + K.y * 0.07, z: H.z + K.z * 0.07 }, { x: H.x - K.x * 0.02, y: H.y - K.y * 0.02, z: H.z - K.z * 0.02 }, clamp(k * (type === 2 ? 0.12 : 0.34), -0.85, 1.0), type === 2 ? 0.34 : 0.24);
    if (!club) return; club.visible = !c.hidden; Y.copy(K).multiplyScalar(-1); H.addScaledVector(K, -0.2); const Z = C.crossVectors(X, Y); club.matrix.makeBasis(X, Y, Z).setPosition(H); club.matrixWorldNeedsUpdate = true; club.shaft.scale.set(1, l, 1); club.heads.forEach((h, i) => { h.visible = i === type; h.position.y = -l; });
  }

  // ---------------------------------------------------------------- a round
  start(k) {
    if (this.S.busy()) return; const seed = 1 + Math.floor(Math.random() * 9999); this.fresh(k === 'one' ? [0] : HOLES.map((_, i) => i), seed); this.R.one = k === 'one';
    if (k === 'mates') { this.R.host = true; this.R.state = 'wait'; this.S.invite('golf', mates().slice(0, 8).map((r) => r.id), { seed }); this.hud(); } else this.tee();
  }
  fresh(holes, seed) { this.R = { holes, seed, i: 0, crew: [], pts: [], got: {}, state: 'wait', t: 0, card: [] }; this.stick = this.stick || this.club(); this.S.begin(this); const P = G.player; P.char.pose.activity = null; const T = HOLES[holes[0]].tee; P.spawnAt(T[0] + 3, T[1] + 3, HOLES[holes[0]].yaw); this.eye = null; }
  guest(from, a) { this.fresh(HOLES.map((_, i) => i), a.seed); this.R.boss = from; this.R.crew = [from]; this.hud(); }
  joined(id) {
    const R = this.R; if (this.S.on !== this || !R || !R.host || R.state !== 'wait' || R.crew.length >= 3) { G.net.send({ t: 'glf', to: id, op: 'full' }); return; }
    if (!R.crew.includes(id)) R.crew.push(id); bus.emit('sound', 'posup'); for (const q of R.crew) G.net.send({ t: 'glf', to: q, op: 'crew', ids: [G.net.myId, ...R.crew] }); this.hud();
  }
  tell(m) { for (const id of this.R.crew) G.net.send(Object.assign({ t: 'glf', to: id }, m)); }
  left(id) { const R = this.R; if (!R) return; const n = R.crew.length; R.crew = R.crew.filter((q) => q !== id); this.drop(id); if (R.boss === id && R.state === 'wait') { this.stop(true); G.ui.toast('The round was called off'); } else if (R.crew.length !== n) this.hud(); }
  drop(id) { const o = this.others.get(id); if (!o) return; this.scene.remove(o.mesh); if (o.club) this.scene.remove(o.club); this.others.delete(id); }
  onNet(m) {
    const R = this.R; if (!R || this.S.on !== this) return; const id = m.from, r = mate(id); if (!r) return;
    if (m.op === 'full') { if (R.state === 'wait') { this.stop(true); G.ui.toast('They have already teed off, or there are four of you already'); } return; }
    if (m.op === 'crew' && Array.isArray(m.ids) && id === R.boss) { R.crew = m.ids.filter((q) => q !== G.net.myId && mate(q)).slice(0, 3); this.hud(); return; }
    if (m.op === 'go' && id === R.boss) { if (R.state === 'wait') { R.seed = +m.seed || R.seed; this.tee(); } return; } if (m.op === 'quit') { this.left(id); G.ui.toast(`${r.name} left the round`); return; }
    if (!R.crew.includes(id)) return; const num = (a, n) => Array.isArray(a) && a.length === n && a.every((v) => Number.isFinite(v)), o = this.others.get(id) || { mesh: this.mk(1 + R.crew.indexOf(id)), club: this.club(), h: 0 }; this.others.set(id, o); o.club.visible = o.club.visible && !!o.sw; const h = clamp(m.h | 0, 0, 5);
    if (m.op === 'hit' && num(m.p, 3) && num(m.v, 3) && num(m.c, 2)) { o.h = h; const [wx, wz] = this.wind(h); o.next = launch(h, m.p, m.v, m.c, [wx * 0.17, wz * 0.17], +m.s || 0, !!m.r); o.sw = { t: 0, aim: +m.a || 0, p: m.p, k: clamp(+m.k || 1, 0.1, 2.4), type: clamp(m.y | 0, 0, 2) }; }
    else if (m.op === 'lie' && num(m.p, 2)) { o.h = h; o.b = null; o.at = m.p; const g = R.got[id] || (R.got[id] = []); g[h] = { n: clamp(m.n | 0, 0, MAX), in: !!m.d }; this.board(); }
  }
  wind(h) { const s = this.R.seed + h * 17, a = rn(s) * PI * 2, v = this.R.one ? 1.5 : 0.8 + rn(s + 3) * 5.2; return [Math.sin(a) * v, Math.cos(a) * v, v]; }
  get H() { return HOLES[this.R.holes[this.R.i]]; }
  tee() { const R = this.R, H = this.H; R.n = 0; R.at = [H.tee[0], H.tee[1]]; R.t = 0; R.state = 'intro'; this.place(true); this.eye = null; this.hud(); this.map.label(); bus.emit('sound', 'gate'); }
  // your ball lies still: walk up to it, look where to go, take the right club
  place(quiet) {
    const R = this.R, H = this.H, [x, z] = R.at, d = Math.hypot(H.pin[0] - x, H.pin[1] - z); R.lie = R.n ? lie(x, z) : 'tee'; R.y = ground(x, z) + 0.02; R.dist = d; this.ball.position.set(x, R.y, z); this.ball.visible = true; this.b = null; this.meter = { p: 0, v: 0, set: 0 }; this.sw = null;
    const put = R.lie === 'green' || R.lie === 'fringe'; R.club = put ? 7 : this.pickClub(d); const tgt = put || d < CLUBS[0].d * 1.04 ? H.pin : this.along(H, x, z, CLUBS[R.club].d * LIE[R.lie][1]); R.aim = Math.atan2(tgt[0] - x, tgt[1] - z); if (!quiet) { R.state = 'aim'; R.t = 0; this.eye = null; }
    if (G.audio) G.audio.duckMusic && G.audio.duckMusic(0.75, 1);
  }
  pickClub(d) { const k = LIE[this.R.lie][1]; if (this.R.lie === 'sand' && d < 90) return 6; for (let i = 6; i > 0; i--) if (CLUBS[i].d * k * 1.03 >= d) return i; return this.R.lie === 'tee' ? 0 : 1; }
  along(H, x, z, d) { let best = 1e9, s0 = 0, s = 0; const L = H.line; for (let i = 1; i < L.length; i++) { const [ax, az] = L[i - 1], [bx, bz] = L[i], l = Math.hypot(bx - ax, bz - az), t = clamp(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / (l * l), 0, 1), q = Math.hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t); if (q < best) { best = q; s0 = s + l * t; } s += l; }
    let u = s0 + d, i = 1; for (; i < L.length - 1; i++) { const l = Math.hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1]); if (u <= l) break; u -= l; } const [ax, az] = L[i - 1], [bx, bz] = L[i], l = Math.hypot(bx - ax, bz - az), t = clamp(u / l, 0, 1); return [ax + (bx - ax) * t, az + (bz - az) * t]; }
  // how far this club goes from here, and how much of it you need for the pin
  reach() { const R = this.R, C = CLUBS[R.club]; return C.putt ? Math.max(4, Math.min(45, Math.ceil(R.dist * 1.5 / 2) * 2)) : C.d * LIE[R.lie][1] * (R.lie === 'sand' && R.club === 6 ? 1.5 : 1); }
  // (worked out by playing the shot at the pin a few times, so the roll counts as well)
  need() {
    const R = this.R, H = this.H, C = CLUBS[R.club], spot = R.club + ':' + R.at[0].toFixed(2) + ':' + R.at[1].toFixed(2), key = spot + ':' + R.aim.toFixed(3), now = performance.now(); if (C.putt) return this.guess(); if (R.nk === key || R.ns === spot && now - R.nt < (G.R.mobile ? 260 : 130)) return R.nv; let p = this.guess(); const a = R.aim, g = p; R.ns = spot; R.nt = now; const far = (q) => { const b = this.shot(a, q, 0, 0).b; for (let i = 0; i < 3600 && !b.done && !(b.r > 14); i++) { tick(b, 1 / 120); if (b.hit === 'tree') return 0; } return b.wet ? 0 : Math.hypot(b.x - R.at[0], b.z - R.at[1]); };
    for (let i = 0; i < 4; i++) { const d = far(p); if (!d) { p = g; break; } if (Math.abs(d - R.dist) < 1.2 || p >= 1 && d < R.dist) break; p = clamp(p * (R.dist / d) ** 0.95, 0.05, 1); } R.nk = key; return (R.nv = p);
  }
  guess() { const R = this.R, H = this.H, C = CLUBS[R.club], up = ground(...H.pin) - R.y; return clamp((C.putt ? R.dist + up * 7.2 + 0.25 : (R.dist + up * 0.9) * (1 - 0.02 - Math.cos(C.a) * 0.05)) / this.reach(), 0, 1); }

  step(dt, input) {
    const R = this.R, P = G.player, c = P.char, M = this.meter; R.t += dt; this.map.update(dt, input); c.weapon = null; if (input.pressed.enter && !G.uiOpen) this.S.askQuit();
    const hit = input.firePressed || input.pressed.jump && R.state !== 'aim', C = CLUBS[R.club || 0], type = C.putt ? 2 : (R.club || 0) < 2 ? 0 : 1, top = C.putt ? 0.75 : 2.35, look = P._look || { x: 0, y: 0 };
    if (R.state === 'wait') { c.animate(dt); if (hit && R.host && R.t > 0.5) { this.tell({ op: 'go', seed: R.seed }); this.tee(); } return; }
    if (R.state === 'intro') { this.pose(c, R.aim, R.at[0], R.y, R.at[1], 0, type, this.stick); c.animate(dt); if (R.t > 4.4 || hit && R.t > 0.4) { R.state = 'aim'; R.t = 0; this.eye = null; this.hud(); } return; }
    if (R.state === 'aim') {
      if (!M.p) {
        const mv = input.move, fine = C.putt ? 0.25 : 0.6; R.aim -= (look.x || 0) * (C.putt ? 0.35 : 0.7) + mv.x * dt * fine * 0.8; const e = mv.y > 0.6 ? 1 : mv.y < -0.6 ? -1 : 0, w = this.map.on && input.rolled ? 0 : (input.pressed.nextWeapon ? 1 : 0) - (input.pressed.prevWeapon ? 1 : 0); if (e && !this.was || w) { const n = clamp(R.club - (e && !this.was ? e : -w), 0, R.lie === 'green' || R.lie === 'fringe' ? 7 : 6); if (n !== R.club) { R.club = n; bus.emit('sound', 'ui'); this.hud(); } } this.was = e;
        if (input.firePressed && this.map.on) { if (this.map.t > 0.5) this.map.close(); } else if (input.firePressed && R.t > 0.25 && this.map.k < 0.12) { M.p = 1; M.v = 0; bus.emit('sound', 'click'); }
      } else if (M.p === 1) { M.v += dt / (C.putt ? 1.25 : 1.05); if (M.v >= 1) { M.v = 1; M.p = 1.5; } if (input.firePressed && M.v > 0.03) this.setPower(M.v); } else if (M.p === 1.5) { M.v -= dt / (C.putt ? 1.25 : 1.05); if (input.firePressed && M.v > 0.03) this.setPower(M.v); else if (M.v <= 0) { M.p = 0; M.v = 0; } } else if (M.p === 2) { M.v -= dt / 0.95; if (input.firePressed || M.v < -0.16) this.strike(M.v); }
      const k = M.p === 2 ? M.set : M.p ? M.v : 0; this.pose(c, R.aim, R.at[0], R.y, R.at[1], -k * top + (M.p ? 0 : Math.sin(G.t * 1.7) * 0.02), type, this.stick); c.animate(dt); this.marks(dt); return;
    }
    if (R.state === 'swing' || R.state === 'fly') {
      const S = this.sw; S.t += dt; const down = C.putt ? 0.2 : 0.2, q = S.t / down, k = q < 1 ? -S.p * top * (1 - q * q) : Math.min(1, sm((S.t - down) / 0.5)) * S.p * top * (C.putt ? 0.9 : 1); this.pose(c, S.aim, S.x, S.y, S.z, k, type, this.stick); c.animate(dt);
      if (R.state === 'swing' && q >= 1) { R.state = 'fly'; R.t = 0; this.b = S.b; this.tr = 0; this.trail.visible = !C.putt; bus.emit('sound', C.putt ? 'putt' : 'golfhit', S.x, S.z); if (G.pad && G.pad.on && G.pad.rumble) G.pad.rumble(0.4, 0.5, 0.12); }
      if (R.state === 'fly') { const b = this.b, n = input.fireHeld && R.t > 0.6 ? 3 : 1; this.run(b, dt * n); this.ball.position.set(b.x, b.y + 0.02, b.z); this.path(b); if (b.hit) { bus.emit('sound', b.hit === 'tree' ? 'thud' : 'gland', b.x, b.z); b.hit = null; } if (b.done && !b.end) { b.end = R.t; this.rest(b); } if (b.end && R.t > b.end + (b.in ? 2.2 : b.wet ? 1.8 : 1.0)) this.next(); }
      return;
    }
    if (R.state === 'card') { this.stick.visible = false; c.animate(dt); const all = this.all(); if (all !== R.all) { R.all = all; this.hud(); } if ((hit && R.t > 0.7 && (all || R.t > 25)) || (all && R.t > 14)) { if (R.i + 1 < R.holes.length) { R.i++; G.ui.fade(); this.tee(); } else this.stop(); } }
  }
  setPower(v) { const M = this.meter; M.set = Math.max(0.03, v); bus.emit('sound', 'click'); if (CLUBS[this.R.club].putt) this.strike(0); else M.p = 2; }
  // a ball on its way with this much power (0..1). e: how badly it was timed (-1..1)
  shot(a, p, e, wild) {
    const R = this.R, C = CLUBS[R.club], [x, z] = R.at; let V, c = [0, 0], spin = 0;
    if (C.putt) { const s = Math.sqrt(2 * LIE.green[4] * this.reach() * p); V = [Math.sin(a) * s, 0, Math.cos(a) * s]; }
    else { const s = Math.sqrt(this.reach() * p * GR / Math.sin(2 * C.a)) * (1 - Math.abs(e) * 0.06), q = a - e * 0.07 + wild, h = Math.cos(C.a) * s; V = [Math.sin(q) * h, Math.sin(C.a) * s, Math.cos(q) * h]; c = [-Math.cos(a) * e * 2.6, Math.sin(a) * e * 2.6]; spin = clamp((C.a - 0.35) / 0.65, 0, 1); }
    const [wx, wz] = this.wind(R.holes[R.i]), at = [x, R.y, z]; return { b: launch(R.holes[R.i], at, V, c, C.putt ? [0, 0] : [wx * 0.17, wz * 0.17], spin, C.putt), p: at, V, c, spin };
  }
  get clubNow() { return CLUBS[this.R.club || 0]; }
  tick(b) { tick(b, 1 / 120); }
  lieName(l) { return (LIE[l] || LIE.rough)[0]; }
  nameOf(id) { const r = mate(id); return r ? r.name : ''; }
  strike(v) {
    const R = this.R, C = CLUBS[R.club], M = this.meter, ok = G.isTouch || G.pad && G.pad.on ? 0.042 : 0.03, e = Math.abs(v) < ok ? 0 : clamp((Math.abs(v) - ok) / 0.12, 0, 1) * Math.sign(-v), a = R.aim, [x, z] = R.at; M.p = 3; bus.emit('sound', 'swing'); const wild = R.lie === 'rough' || R.lie === 'sand' ? (Math.random() - 0.5) * 0.05 : 0;
    const { b, p, V, c, spin } = this.shot(a, M.set, e, wild); R.n++; R.state = 'swing'; this.sw = { t: 0, p: C.putt ? Math.max(0.25, M.set) : Math.max(0.35, M.set), aim: a, x, y: R.y, z, b }; this.ring.visible = this.line.visible = this.beads.visible = false; const top = C.putt ? 0.75 : 2.35;
    if (!C.putt) { if (!e) G.ui.toast(M.set > 0.93 ? 'Perfect swing' : 'Straight as a rail'); else if (Math.abs(e) > 0.85) G.ui.toast(e > 0 ? 'Sliced it' : 'Hooked it'); } this.tell({ op: 'hit', h: b.h, p, v: V, c, s: spin, r: C.putt ? 1 : 0, a, k: this.sw.p * top, y: C.putt ? 2 : R.club < 2 ? 0 : 1 }); this.hud();
  }
  run(b, dt) { b.acc += Math.min(dt, 0.15); while (b.acc >= 1 / 120) { b.acc -= 1 / 120; tick(b, 1 / 120); if (b.done) { b.acc = 0; break; } } }
  path(b) { const a = this.trail.geometry.attributes.position, i = this.tr; if (i < 90 && (b.t > i * 0.055 || i === 0)) { for (let k = i; k < 90; k++) a.setXYZ(k, b.x, b.y, b.z); this.tr++; a.needsUpdate = true; } else if (i < 90 && b.air) { for (let k = i; k < 90; k++) a.setXYZ(k, b.x, b.y, b.z); a.needsUpdate = true; } }
  rest(b) {
    const R = this.R, H = this.H; if (b.wet) { bus.emit('sound', 'splash', b.x, b.z); R.n++; const [dx, dz] = b.dry, l = Math.hypot(this.sw.x - dx, this.sw.z - dz) || 1, k = Math.min(2.5, l) / l; R.at = [dx + (this.sw.x - dx) * k, dz + (this.sw.z - dz) * k]; if (lie(...R.at) === 'water') R.at = [this.sw.x, this.sw.z]; G.ui.bigText('IN THE WATER', '#6fe3ff', 'One stroke, and play from the edge'); }
    else if (b.in) { R.at = [b.x, b.z]; bus.emit('sound', 'cup', b.x, b.z); const d = R.n - H.par; R.done = true; const one = R.n === 1; G.ui.bigText(one ? 'HOLE IN ONE' : NAMES[d] || `${d > 0 ? '+' : ''}${d}`, d < 0 ? '#ffe14a' : d === 0 ? '#7dffa8' : '#ffd9c0', one ? 'They ring a bell for that here' : `${plural(R.n, 'stroke')} on a par ${H.par}`); if (d <= 0) setTimeout(() => bus.emit('sound', 'clap', b.x, b.z), 350); G.player.char.pose.activity = d < 0 ? 'celebrate' : null; }
    else { R.at = [b.x, b.z]; const d = Math.hypot(b.x - H.pin[0], b.z - H.pin[1]), L = lie(b.x, b.z); G.ui.toast(LIE[L][0], d < 12 ? `${d.toFixed(1)} m to the hole` : `${Math.round(d)} m to the pin`); }
    if (!b.in && R.n >= MAX) { R.done = true; G.ui.bigText('PICK IT UP', '#ffd9c0', 'Ten strokes is plenty for one hole'); } this.tell({ op: 'lie', h: b.h, p: R.at, n: Math.min(R.n, MAX), d: R.done ? 1 : 0 }); this.board();
  }
  next() { const R = this.R; this.trail.visible = false; G.player.char.pose.activity = null; if (!R.done) { G.ui.fade(); this.place(); this.hud(); return; } R.done = false; R.card[R.i] = Math.min(R.n, MAX); R.state = 'card'; R.t = 0; R.all = this.all(); if (R.i + 1 >= R.holes.length) this.finish(); this.hud(); }
  all() { const R = this.R, h = R.holes[R.i]; return R.crew.every((id) => !mate(id) || (R.got[id] && R.got[id].some((g, i) => i > h || (i === h && g && g.in)))); }
  finish() {
    const R = this.R; if (R.one || R.paid) return; R.paid = true; const t = R.card.reduce((a, n) => a + n, 0), par = R.holes.reduce((a, h) => a + HOLES[h].par, 0), d = G.save.data, g = d.golf || (d.golf = { best: 0, rounds: 0 }), better = !g.best || t < g.best, pay = 600 + Math.max(0, par + 6 - t) * 250 + R.card.filter((n, i) => n < HOLES[R.holes[i]].par).length * 400 + (R.card.includes(1) ? 10000 : 0);
    g.rounds++; if (better) g.best = t; G.save.addMoney(pay); G.save.dirty(); bus.emit('sound', 'cash'); R.pay = `${better && g.rounds > 1 ? 'Your best round. ' : ''}The club pays ${fmtMoney(pay)} for the scorecard.`;
  }
  stop(quiet) {
    const R = this.R; if (!R) return; if (R.crew.length) this.tell({ op: 'quit' }); for (const id of [...this.others.keys()]) this.drop(id); this.ball.visible = this.trail.visible = this.ring.visible = this.line.visible = this.beads.visible = false; if (this.stick) this.stick.visible = false; this.map.off(); this.R = null; this.b = null; this.eye = null; G.player.char.pose.activity = null;
    if (!quiet) G.ui.fade(); const s = SPOTS.golf; if (G.player.state === 'alive' && !G.cutscene.active) this.S.end(s[0], s[1] + 1.2, 0); else this.S.end();
  }

  // ---------------------------------------------------------------- where it will land, and which way the green falls
  marks(dt) {
    const R = this.R, C = CLUBS[R.club], M = this.meter, [x, z] = R.at, s = Math.sin(R.aim), k = Math.cos(R.aim); const low = this.map.k < 0.3; this.line.visible = C.putt && low; this.ring.visible = !C.putt && low; this.beads.visible = C.putt;
    if (!C.putt) { const d = this.reach() * (M.p === 2 ? M.set : M.p ? Math.max(0.04, M.v) : Math.min(1, this.need() || 1)), px = x + s * d, pz = z + k * d, far = Math.hypot(px - G.camera.position.x, pz - G.camera.position.z), q = clamp(far * 0.016, 0.8, 4.5); this.ring.position.set(px, Math.max(ground(px, pz), WATER) + 0.12, pz); this.ring.scale.set(q, 1, q); return; }
    const a = this.line.geometry.attributes.position, d = Math.min(R.dist * 1.02, 30); for (let i = 0; i < 40; i++) { const t = 0.12 + d * i / 39, px = x + s * t, pz = z + k * t; a.setXYZ(i, px, ground(px, pz) + 0.025, pz); } a.needsUpdate = true;
    const H = this.H, B = this.beads, cx = Math.round((x + H.pin[0]) / 2), cz = Math.round((z + H.pin[1]) / 2); let n = 0; this.bt = (this.bt || 0) + dt; const T = this.M.identity(), col = this.bc || (this.bc = new THREE.Color());
    for (let i = -9; i <= 9 && n < 361; i++) for (let j = -9; j <= 9 && n < 361; j++) { const gx = cx + i, gz = cz + j; if (lie(gx, gz) !== 'green') continue; const [sx, sz] = slope(gx, gz), g = Math.hypot(sx, sz), u = g > 0.002 ? ((this.bt * (0.25 + g * 14) + (i * 7 + j * 3) * 0.13) % 1) : 0.5, px = gx - (g ? sx / g : 0) * (u - 0.5), pz = gz - (g ? sz / g : 0) * (u - 0.5), w = 0.55 + 0.6 * Math.sin(u * PI); T.makeScale(w, 1, w).setPosition(px, ground(px, pz) + 0.02, pz); B.setMatrixAt(n, T); const h = clamp(g / 0.05, 0, 1); col.setRGB(1, 1 - h * 0.55, 1 - h * 0.85); B.setColorAt(n, col); n++; }
    B.count = n; B.instanceMatrix.needsUpdate = true; if (B.instanceColor) B.instanceColor.needsUpdate = true;
  }

  // ---------------------------------------------------------------- the camera
  camera(dt) {
    const R = this.R; if (!R) return; const H = this.H, S = this.S, C = CLUBS[R.club || 0], P = G.player; let p, l, f = 52, soft = 7; const [x, z] = R.at || H.tee, y = R.y === undefined ? ground(...H.tee) : R.y;
    if (R.state === 'wait') { const a = H.yaw + G.t * 0.06, c = P.char; p = [c.x + Math.sin(a) * 6, c.y + 2.4, c.z + Math.cos(a) * 6]; l = [c.x, c.y + 1.2, c.z]; }
    else if (R.state === 'intro') { // from the flag back along the hole to where you stand
      const t = sm(R.t / 4.2), q = (1 - t) * (H.line.length - 1), i = Math.min(H.line.length - 2, Math.floor(q)), u = q - i, a = H.line[i], b = H.line[i + 1], gx = mix(a[0], b[0], u), gz = mix(a[1], b[1], u), up = 6 + Math.sin(Math.min(1, t * 1.1) * PI) * 26, dir = H.yaw + PI; p = [mix(H.pin[0], gx, 1) + Math.sin(dir) * 7, Math.max(0, ground(gx, gz)) + up * (1 - t) + 2.2, gz + Math.cos(dir) * 7]; l = [mix(H.pin[0], gx + Math.sin(R.aim) * 14, t), ground(...H.pin) * (1 - t) + (y + 0.8) * t, mix(H.pin[1], gz + Math.cos(R.aim) * 14, t)]; soft = 5; f = 58; }
    else if (R.state === 'card') { const a = 0.6 + G.t * 0.05; p = [H.pin[0] + Math.sin(a) * 11, ground(...H.pin) + 4.5, H.pin[1] + Math.cos(a) * 11]; l = [H.pin[0], ground(...H.pin) + 1, H.pin[1]]; }
    else if (R.state === 'fly' && R.t > (C.putt ? 0.35 : 0.75)) {
      const b = this.b, dx = b.x - this.sw.x, dz = b.z - this.sw.z, a = Math.hypot(dx, dz) > 1 ? Math.atan2(dx, dz) : this.sw.aim, near = Math.hypot(b.x - H.pin[0], b.z - H.pin[1]); const back = C.putt ? 2.6 : b.air ? 13 : 6.5, up = C.putt ? 1.15 : b.air ? 3.2 : 2.4; p = [b.x - Math.sin(a) * back, b.y + up, b.z - Math.cos(a) * back]; l = near < 30 && !b.air ? [mix(b.x, H.pin[0], 0.35), b.y + 0.2, mix(b.z, H.pin[1], 0.35)] : [b.x, b.y, b.z]; soft = 3.6;
    } else if (G.input.held.jump && R.state === 'aim' && !this.meter.p) { // a look at where it will come down
      const d = C.putt ? R.dist : Math.min(R.dist, this.reach()), px = x + Math.sin(R.aim) * d, pz = z + Math.cos(R.aim) * d, h = C.putt ? 5 : 26; p = [px - Math.sin(R.aim) * h * 0.7, Math.max(0, ground(px, pz)) + h, pz - Math.cos(R.aim) * h * 0.7]; l = [px, ground(px, pz), pz]; soft = 5;
    } else { const s = Math.sin(R.aim), k = Math.cos(R.aim), back = C.putt ? 2.7 : 4.4, side = C.putt ? 0 : 0.55; p = [x - s * back - k * side, y + (C.putt ? 1.3 : 1.95), z - k * back + s * side]; l = [x + s * (C.putt ? 3 : 14), y + (C.putt ? -0.1 : 0.35), z + k * (C.putt ? 3 : 14)]; soft = R.state === 'aim' ? 14 : 8; }
    if (!this.eye) this.eye = { p: p.slice(), l: l.slice(), f }; const Q = this.eye, e = 1 - Math.exp(-soft * dt); for (let i = 0; i < 3; i++) { Q.p[i] += (p[i] - Q.p[i]) * e; Q.l[i] += (l[i] - Q.l[i]) * e; } Q.f += (f - Q.f) * e; let v = [Q.p, Q.l, Q.f]; if (this.map.k > 0) v = this.map.blend(...v); S.cam(...v[0], ...v[1], v[2], v[3]); this.map.draw();
    P.camYaw = Math.atan2(v[1][0] - v[0][0], v[1][2] - v[0][2]); const size = (m) => { const d = m.position.distanceTo(G.camera.position); m.scale.setScalar(clamp(d * 0.1, 1, 9)); }; size(this.ball); for (const o of this.others.values()) size(o.mesh); this.live();
  }
  // the others' balls and swings
  world(dt) {
    if (!this.others.size) return;
    for (const [id, o] of this.others) {
      const r = mate(id), here = this.R && o.h === this.R.holes[this.R.i]; if (o.sw) { const S = o.sw; S.t += dt; const q = S.t / 0.2; if (q >= 1 && o.next) { o.b = o.next; o.next = null; bus.emit('sound', S.type === 2 ? 'putt' : 'golfhit', S.p[0], S.p[2]); } if (r && !r.char.vehicle) this.pose(r.char, S.aim, S.p[0], S.p[1], S.p[2], q < 1 ? -S.k * (1 - q * q) : Math.min(1, sm((S.t - 0.2) / 0.5)) * S.k, S.type, o.club); if (S.t > 1.6) { o.sw = null; o.club.visible = false; } }
      if (o.b) { this.run(o.b, dt); o.mesh.position.set(o.b.x, o.b.y + 0.02, o.b.z); if (o.b.done) { o.at = [o.b.x, o.b.z]; o.b = null; } } else if (o.at) o.mesh.position.set(o.at[0], ground(...o.at) + 0.02, o.at[1]); o.mesh.visible = here && !!(o.b || o.at);
    }
  }

  // ---------------------------------------------------------------- the panel
  touch() { const s = this.R ? this.R.state : ''; const up = this.map.on; return { T: { fire: [2, 2, 96], jump: s === 'aim' && !up ? [108, 12, 66] : null }, text: { fire: up ? 'Play it' : s === 'aim' ? 'Swing' : s === 'card' || s === 'wait' ? 'Go on' : 'Faster', jump: 'Look' } }; }
  hud() {
    const R = this.R, el = this.S.el; if (!R) return; const key = G.isTouch ? 'the big button' : G.pad && G.pad.on ? 'R2' : 'click';
    if (R.state === 'wait') { const n = R.crew.length; el.innerHTML = `<div class="sp-card"><h3>${CLUBNAME}</h3><p>${R.host ? n ? `${n} of your friends ${n === 1 ? 'is' : 'are'} here: ${R.crew.map((id) => E(mate(id) ? mate(id).name : '')).join(', ')}` : 'Waiting for your friends to say yes' : `Waiting for ${E(mate(R.boss) ? mate(R.boss).name : 'the others')} to tee off`}</p>${R.host ? `<small>Tee off with ${key} when everybody is here${n ? '' : ', or right away on your own'}</small>` : ''}</div>`; return; }
    if (R.state === 'card') { const H = this.H, last = R.i + 1 >= R.holes.length, rows = [[null, 'You'], ...R.crew.map((id) => [id, mate(id) ? mate(id).name : 'Left'])], cell = (id, h) => { const v = id === null ? R.card[R.holes.indexOf(h)] : R.got[id] && R.got[id][h] && R.got[id][h].in ? R.got[id][h].n : undefined, d = v === undefined ? 0 : v - HOLES[h].par; return `<td class="${v === undefined ? '' : d < 0 ? 'un' : d > 0 ? 'ov' : 'ev'}">${v === undefined ? '' : v}</td>`; }, sum = (id) => R.holes.reduce((a, h) => { const v = id === null ? R.card[R.holes.indexOf(h)] : R.got[id] && R.got[id][h] && R.got[id][h].in ? R.got[id][h].n : 0; return a + (v || 0); }, 0);
      el.innerHTML = `<div class="sp-card wide"><h3>${last ? (R.one ? 'Not bad' : 'The round is over') : `Hole ${H.n} done`}</h3><table><tr><th></th>${R.holes.map((h) => `<th>${HOLES[h].n}</th>`).join('')}<th>Total</th></tr><tr class="par"><th>Par</th>${R.holes.map((h) => `<td>${HOLES[h].par}</td>`).join('')}<td>${R.holes.reduce((a, h) => a + HOLES[h].par, 0)}</td></tr>${rows.map(([id, n]) => `<tr><th>${E(n)}</th>${R.holes.map((h) => cell(id, h)).join('')}<td class="s">${sum(id) || ''}</td></tr>`).join('')}</table>${R.pay && last ? `<p>${E(R.pay)}</p>` : ''}<small>${this.all() ? `${last ? 'Back to the club' : 'On to the next tee'} with ${key}` : 'Waiting for the others to finish this hole'}</small></div>`; return; }
    const H = this.H, C = CLUBS[R.club]; el.innerHTML = `<div class="sp-top"><b>${H.n}</b><div><h4>${H.name}</h4><small>Par ${H.par} · ${Math.round(H.len)} m · ${R.n >= MAX ? 'Last' : `Stroke ${R.n + (R.state === 'aim' || R.state === 'intro' ? 1 : 0)}`}</small></div></div><dl class="sp-f"><div><dt>To the pin</dt><dd class="d"></dd></div><div><dt>Lie</dt><dd>${LIE[R.lie][0]}</dd></div><div><dt>Wind</dt><dd><i class="w">${ARROW}</i><span>${Math.round(this.wind(R.holes[R.i])[2])} m/s</span></dd></div></dl><div class="sp-l"></div>
      <div class="sp-m${C.putt ? ' putt' : ''}"><div class="sp-c"><button data-c="-1" aria-label="Longer club">‹</button><span><b>${C.n}</b><small>${C.putt ? `up to ${this.reach()} m` : `${Math.round(this.reach())} m`}</small></span><button data-c="1" aria-label="Shorter club">›</button></div><div class="sp-b"><u class="z"></u><u class="n"></u><u class="f"></u><u class="s"></u><u class="c"></u></div></div>`;
    el.querySelectorAll('[data-c]').forEach((b) => b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (R.state !== 'aim' || this.meter.p) return; const n = clamp(R.club + +b.dataset.c, 0, R.lie === 'green' || R.lie === 'fringe' ? 7 : 6); if (n !== R.club) { R.club = n; bus.emit('sound', 'ui'); this.hud(); } }));
    const q = (s) => el.querySelector(s); this.q = { d: q('.sp-f .d'), w: q('.sp-f .w'), n: q('.sp-b .n'), f: q('.sp-b .f'), s: q('.sp-b .s'), c: q('.sp-b .c'), m: q('.sp-m') }; this.dt = ''; this.board();
  }
  board() { const R = this.R, el = R && this.S.el.querySelector('.sp-l'); if (!el || !R.crew.length) return; const h = R.holes[R.i], tot = (l, f) => { let a = 0; for (let i = 0; i < 6; i++) { const v = f(i); if (v) a += v - HOLES[i].par; } return a; }, sg = (n) => (n > 0 ? '+' + n : n === 0 ? 'E' : n); el.innerHTML = [['You', tot(null, (i) => R.card[R.holes.indexOf(i)]), R.n], ...R.crew.map((id) => { const g = R.got[id] || []; return [mate(id) ? mate(id).name : 'Left', tot(null, (i) => g[i] && g[i].in && g[i].n), g[h] ? g[h].n + (g[h].in ? ' in' : '') : 0]; })].sort((a, b) => a[1] - b[1]).map(([n, t, s]) => `<div><span>${E(n)}</span><small>${s || ''}</small><b>${sg(t)}</b></div>`).join(''); }
  live() {
    const R = this.R, q = this.q; if (!q || !q.d || !q.d.isConnected || R.state === 'wait' || R.state === 'card') return; const M = this.meter, H = this.H, b = R.state === 'fly' ? this.b : null, d = b ? Math.hypot(b.x - H.pin[0], b.z - H.pin[1]) : R.dist, up = ground(...H.pin) - (b ? b.y : R.y), t = `${d < 20 ? d.toFixed(1) : Math.round(d)} m${Math.abs(up) >= (d < 20 ? 0.03 : 0.8) ? ` <small>${up > 0 ? '▲' : '▼'} ${d < 20 ? Math.round(Math.abs(up) * 100) + ' cm' : Math.abs(up).toFixed(0) + ' m'}</small>` : ''}`; if (t !== this.dt) { this.dt = t; q.d.innerHTML = t; }
    const [wx, wz] = this.wind(R.holes[R.i]); q.w.style.transform = `rotate(${(G.player.camYaw - Math.atan2(wx, wz)).toFixed(3)}rad)`; const L = (v) => (16 + v * 84).toFixed(2) + '%', on = R.state === 'aim' || R.state === 'swing'; q.m.style.opacity = on ? 1 : 0; q.n.style.left = L(this.need()); const v = M.p === 3 ? this.last || 0 : M.v; if (M.p && M.p < 3) this.last = v; q.c.style.left = L(v); q.c.style.opacity = M.p ? 1 : 0; q.f.style.width = `${(84 * (M.p >= 2 ? M.set : v)).toFixed(2)}%`; q.s.style.left = L(M.set); q.s.style.opacity = M.p >= 2 ? 1 : 0;
  }
}
const CLUBNAME = 'Aurelia Country Club', ARROW = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M12 2l6.500 9h-4.200v11H9.700V11H5.500z" fill="currentColor"/></svg>';
