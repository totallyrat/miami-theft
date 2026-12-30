// Tennis on court 1 of the country club: against three of the club's players, or against a friend on your server. First to
// three games, and at 40-40 the next point decides. Online, whoever hits the ball tells the other side exactly how it flies,
// and whoever it flies to decides whether they got it: that way nobody ever loses a point to the internet.
// Along the court: v, from the net to your baseline is positive. Across: u, to the right as you look at the net.
import * as THREE from './three.js';
import { G, bus, clamp, angDiff, fmtMoney, escapeHtml as E } from './game.js';
import { GeoBuilder, F } from './models.js';
import { MAT } from './render.js';
import { Character } from './characters.js';
import { COURTS } from './aurelia.js';
import { SPOTS } from './aureliabuild.js';
import { islanderLook } from './islanders.js';
import { hold, mate } from './sport.js';

const CT = COURTS[0], X0 = CT.x, Z0 = CT.z, BL = 11.885, SW = 4.115, SV = 6.4, FL = 0.045, GR = 9.81, PI = Math.PI, NET = 0.99, mix = (a, b, t) => a + (b - a) * t, sm = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }, R1 = (k) => (Math.random() * 2 - 1) * k;
const PTS = ['0', '15', '30', '40'], AI = [{ n: 'Paloma', sp: 4.3, late: 0.42, err: 0.2, aim: 0.35, pace: 0.86, pay: 400, look: { model: 'female', skin: [0.78, 0.56, 0.4] } }, { n: 'Laurent', sp: 5.4, late: 0.26, err: 0.11, aim: 0.66, pace: 1, pay: 1200, look: { model: 'male', skin: [0.93, 0.74, 0.58] } }, { n: 'Ines', sp: 6.3, late: 0.14, err: 0.055, aim: 0.88, pace: 1.12, pay: 3000, look: { model: 'female', skin: [1, 0.86, 0.72] } }];

// a ball from p that comes down at (u, v) after about t seconds; higher if it would hit the net
export function shot(p, u, v, t, spin = 0) {
  for (let i = 0; i < 24; i++) { const vy = (FL - p.y) / t + 0.5 * GR * t, k = p.v / (p.v - v); if (k > 0 && k < 1) { const q = k * t, h = p.y + vy * q - 0.5 * GR * q * q; if (h < NET + 0.14) { t += 0.045; continue; } } return { u: p.u, y: p.y, v: p.v, du: (u - p.u) / t, dy: vy, dv: (v - p.v) / t, t: 0, n: 0, spin }; }
  return { u: p.u, y: p.y, v: p.v, du: (u - p.u) / t, dy: (FL - p.y) / t + 0.5 * GR * t, dv: (v - p.v) / t, t: 0, n: 0, spin };
}
// where it lands first, and when it is at a good height again behind that
const ahead = (b) => { const t = (b.dy + Math.sqrt(Math.max(0, b.dy * b.dy + 2 * GR * (b.y - FL)))) / GR, u = b.u + b.du * t, v = b.v + b.dv * t, up = (GR * t - b.dy) * 0.74, k = 0.74, q = up / GR * 1.12; return { t, u, v, t2: t + q, u2: u + b.du * k * q, v2: v + b.dv * k * q, h: Math.max(0.55, FL + up * q - 0.5 * GR * q * q) }; };

export class Tennis {
  constructor(S, scene) {
    this.S = S; this.scene = scene; this.M = null; this.V = Array.from({ length: 5 }, () => new THREE.Vector3());
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(0.052, 14, 10), new THREE.MeshLambertMaterial({ color: 0xe4ff3a, emissive: 0x9ab81a, emissiveIntensity: 0.55 })); this.ball.castShadow = true; this.ball.visible = false; scene.add(this.ball);
    const ring = (a, b, c) => { const m = new THREE.Mesh(new THREE.RingGeometry(a, b, 36).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.85, depthWrite: false })); m.visible = false; m.renderOrder = 4; scene.add(m); return m; }; this.spot = ring(0.34, 0.44, 0xffe14a); this.stand = ring(0.5, 0.58, 0xffffff); this.shade = new THREE.Mesh(new THREE.CircleGeometry(0.09, 16).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: 0x0a1016, transparent: true, opacity: 0.5, depthWrite: false })); this.shade.visible = false; scene.add(this.shade);
    this.streak = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(36), 3)), new THREE.LineBasicMaterial({ color: 0xf4ff9a, transparent: true, opacity: 0.5, depthWrite: false })); this.streak.frustumCulled = false; this.streak.visible = false; scene.add(this.streak);
  }
  racket(c) {
    const b = new GeoBuilder(), P = (a, r = 1) => [Math.cos(a) * 0.118 * r, 0.5 + Math.sin(a) * 0.155 * r, 0], bar = (p, q, w, col, fl = 255) => { const dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l * w, ny = dx / l * w; for (const s of [-1, 1]) { const z = s * w; b.quad(...(s > 0 ? [[p[0] - nx, p[1] - ny, z], [q[0] - nx, q[1] - ny, z], [q[0] + nx, q[1] + ny, z], [p[0] + nx, p[1] + ny, z]] : [[p[0] + nx, p[1] + ny, z], [q[0] + nx, q[1] + ny, z], [q[0] - nx, q[1] - ny, z], [p[0] - nx, p[1] - ny, z]]), col, fl); b.quad(...(s > 0 ? [[p[0] + nx, p[1] + ny, w], [q[0] + nx, q[1] + ny, w], [q[0] + nx, q[1] + ny, -w], [p[0] + nx, p[1] + ny, -w]] : [[p[0] - nx, p[1] - ny, -w], [q[0] - nx, q[1] - ny, -w], [q[0] - nx, q[1] - ny, w], [p[0] - nx, p[1] - ny, w]]), col, fl); } };
    for (let i = 0; i < 28; i++) bar(P(i / 28 * PI * 2), P((i + 1) / 28 * PI * 2), 0.011, i % 14 < 7 ? c : 0xf4f4f0); for (let i = -4; i <= 4; i++) { const k = i / 5, w = Math.sqrt(1 - k * k); bar([k * 0.118, 0.5 - w * 0.155], [k * 0.118, 0.5 + w * 0.155], 0.0014, 0xf2f2ea); bar([-w * 0.118, 0.5 + k * 0.155], [w * 0.118, 0.5 + k * 0.155], 0.0014, 0xf2f2ea); }
    bar([0.055, 0.37], [0.012, 0.2], 0.01, c); bar([-0.055, 0.37], [-0.012, 0.2], 0.01, c); b.cyl(0, -0.08, 0, 0.017, 0.3, 10, 0x1a1a1e, F.RUBBER); const m = new THREE.Mesh(b.build(), MAT.city); m.castShadow = true; m.matrixAutoUpdate = false; this.scene.add(m); return m;
  }
  // from the court to the world, for the side this player stands on (s = 1: the south end)
  w(u, v) { const s = this.M.s; return [X0 + u * s, Z0 + v * s]; }

  // ---------------------------------------------------------------- a match
  start(lv) {
    if (this.S.busy()) return; const A = AI[lv], k = A.look, w = islanderLook({ look: 'white' }), c = new Character(k.model, X0, Z0 - BL, 0); Object.assign(c, { paint: w.paint, paint2: w.paint2, skin: k.skin, hat: null, fits: w.fits || null, keep: true, noCash: true, name: A.n }); c.brain = { update() {}, onHurt() {} }; G.npc.add(c); this.fresh(1, c, { ai: A, lv, name: A.n }); this.serve(0);
  }
  host(id) { const r = mate(id); this.fresh(1, r.char, { id, name: r.name, boss: true }); G.net.send({ t: 'tns', to: id, op: 'go' }); this.serve(0); }
  guest(id) { const r = mate(id); this.fresh(-1, r.char, { id, name: r.name }); this.M.st = 'wait'; this.M.t = 0; this.say(`Waiting for ${r.name}`); }
  fresh(s, foe, o) {
    if (this.mine) { this.scene.remove(this.mine); this.scene.remove(this.theirs); } this.mine = this.racket(0x2a5fd8); this.theirs = this.racket(0xd8302a); this.S.begin(this);
    this.M = Object.assign({ s, foe, g: [0, 0], p: [0, 0], sv: 0, me: { u: 1.2, v: BL + 0.5, sw: 0, k: 0, side: 1 }, op: { u: -1.2, v: -BL - 0.5, sw: 0, k: 0, side: 1, want: null }, b: null, st: 'wait', t: 0, n: 0, hist: [], fault: 0, rally: 0, msg: '' }, o); const [x, z] = this.w(1.2, BL + 0.5); G.player.spawnAt(x, z, s > 0 ? PI : 0); this.eye = null; this.hud();
  }
  // who: 0 you, 1 them. The server stands behind the baseline, right or left of the middle depending on the score
  serve(who) {
    const M = this.M; M.sv = who; M.st = 'serve'; M.t = 0; M.b = null; M.toss = null; M.rally = 0; M.win = null; const even = (M.p[0] + M.p[1]) % 2 === 0 ? 1 : -1; M.even = even; const A = M.me, B = M.op; if (who === 0) { A.u = 0.9 * even; A.v = BL + 0.25; B.u = -3.1 * even; B.v = -BL - 0.7; } else { A.u = 3.1 * even; A.v = BL + 0.7; B.u = -0.9 * even; B.v = -BL - 0.25; } A.vu = A.vv = B.vu = B.vv = 0; A.queue = 0; this.spot.visible = this.stand.visible = false; this.hud();
    if (who === 0) this.say(M.fault ? 'Second serve' : 'Your serve', G.isTouch ? 'Tap Hit to throw the ball up, tap again at the top' : 'Once to throw the ball up, once more at the top'); else this.say(`${M.name} to serve`);
  }
  // u, v are where the ball should go, seen from the one who hits it: their own side is positive
  fire(who, b, kind) {
    const M = this.M; M.b = b; M.last = who; M.n++; M.rally++; M.hist.length = 0; const P = who ? M.op : M.me; P.sw = 0.0001; P.side = b.u >= P.u ? 1 : -1; if (who) P.side = -P.side; P.hy = b.y; P.kind = kind; const [x, z] = this.w(b.u, b.v); bus.emit('sound', 'racket', x, z); M.st = 'play'; M.t = 0; M.land = ahead(b); M.err = null;
    if (who === 0) { M.op.think = 0; M.op.miss = null; if (M.id) G.net.send({ t: 'tns', to: M.id, op: 'hit', n: M.n, b: [b.u, b.y, b.v, b.du, b.dy, b.dv, b.spin], sv: kind === 'serve' ? 1 : 0, k: kind }); if (G.pad && G.pad.on && G.pad.rumble) G.pad.rumble(0.35, 0.55, 0.09); }
    this.spot.visible = who === 1; this.stand.visible = who === 1;
  }
  step(dt, input) {
    const M = this.M, P = G.player, c = P.char; c.weapon = null; if (this.S.quit(input, 'Leave the match?')) { this.stop(); return; } M.t += dt; const A = M.me, B = M.op;
    if (M.st === 'over') { this.bodies(dt); if ((input.firePressed && M.t > 1) || M.t > 14) this.stop(); return; }
    if (M.id && !mate(M.id)) { this.stop(); G.ui.toast(`${M.name} left`); return; }
    if (M.st === 'wait') { this.bodies(dt); if (M.t > 40) this.stop(); return; }
    // your legs
    const mv = input.move, lock = M.st === 'serve', sp = 6.1, k = 1 - Math.exp(-(lock ? 20 : 9) * dt); let wu = lock ? 0 : mv.x * sp, wv = lock ? 0 : -mv.y * sp; if (A.queue && !lock) { const L = M.land; const du = L.u2 - A.u - (L.u2 >= A.u ? 0.65 : -0.65), dv = L.v2 - A.v; if (Math.hypot(du, dv) < 1.7) { wu = wu * 0.4 + clamp(du * 5, -4, 4); wv = wv * 0.4 + clamp(dv * 5, -4, 4); } }
    A.vu = (A.vu || 0) + (wu - (A.vu || 0)) * k; A.vv = (A.vv || 0) + (wv - (A.vv || 0)) * k; A.u = clamp(A.u + A.vu * dt, -7.4, 7.4); A.v = clamp(A.v + A.vv * dt, 0.7, BL + 3.2);
    const hit = input.firePressed, lob = input.pressed.jump;
    if (M.st === 'serve') this.serving(dt, hit || lob, mv); else if (M.st === 'play') { this.play(dt); this.hits(dt, hit, lob, mv); } else if (M.st === 'dead') { if (M.b) this.fly(M.b, dt); if (M.t > 2.1 && (!M.id || M.boss)) this.nextPoint(); }
    if (M.ai && M.st === 'play') this.think(dt); if (M.id) { const r = M.foe; B.u = (r.x - X0) * M.s; B.v = (r.z - Z0) * M.s; } this.bodies(dt);
  }
  serving(dt, hit, mv) {
    const M = this.M, A = M.sv ? M.op : M.me; if (M.sv && !M.ai) return; // (their serve arrives over the net)
    if (!M.toss) { const go = M.sv ? M.t > 1.5 : hit && M.t > 0.35; if (go) { M.toss = { t: 0, u: A.u + (M.sv ? -0.25 : 0.25), v: A.v + (M.sv ? 0.35 : -0.35), y: 1.25, dy: 5.5 }; A.toss = 1; if (M.sv) M.toss.at = 0.55 + R1(0.05); } return; }
    const T = M.toss; T.t += dt; T.dy -= GR * dt; T.y += T.dy * dt; const press = M.sv ? T.t >= T.at : hit && T.t > 0.12; if (T.y < 1.0) { M.toss = null; A.toss = 0; M.t = 0; return; } if (!press) return;
    const good = clamp(1 - Math.abs(T.t - 0.56) / 0.34, 0, 1), y = Math.max(1.9, Math.min(2.75, T.y)); A.toss = 0; M.toss = null; const box = -M.even, p = { u: T.u, y, v: T.v }; let tu, tv = -SV + 1.1, t = mix(0.92, 0.56, good);
    if (M.sv) { const L = M.ai, w = Math.random(); tu = M.even * (0.7 + Math.random() * 2.8); tv = SV - 0.8 - Math.random() * 1.6; t = mix(0.95, 0.66, L.pace - 0.3); if (w < L.err * (M.fault ? 0.3 : 1.2)) tv = SV + 0.7 + Math.random(); }
    else { const a = mv.x * -box; tu = box * clamp(2.0 - a * 1.75, 0.35, 3.8); if (good < 0.22) tv = Math.random() < 0.5 ? -SV - 1.1 : -SV + 0.4; else tv += R1(0.35); if (good > 0.86) this.say('Clean serve'); }
    const b = shot(p, tu, tv, t); b.sv = 1; if (!M.sv && good < 0.12) b.dy -= 2.2; this.fire(M.sv, b, 'serve'); b.box = M.sv ? M.even : box;
  }
  fly(b, dt) {
    let ev = null; b.acc = (b.acc || 0) + Math.min(dt, 0.1); while (b.acc >= 1 / 120) { b.acc -= 1 / 120; const h = 1 / 120, v0 = b.v; b.dy -= GR * h; b.u += b.du * h; b.y += b.dy * h; b.v += b.dv * h; b.t += h;
      if (v0 * b.v <= 0 && v0 !== b.v && !b.net) { if (b.y < NET && Math.abs(b.u) < 6.4) { b.v = v0; b.dv *= -0.12; b.du *= 0.3; b.dy *= 0.4; b.net = 1; ev = ev || 'net'; } else if (b.y < NET + 0.05 && Math.abs(b.u) < 6.4) { b.dv *= 0.6; b.dy = Math.abs(b.dy) * 0.35; } }
      if (b.y < FL && b.dy < 0) { b.y = FL; b.dy *= -0.74 * (b.n > 1 ? 0.75 : 1); b.du *= b.spin < 0 ? 0.55 : 0.74; b.dv *= b.spin < 0 ? 0.5 : 0.74; b.n++; if (b.n < 5) { const [x, z] = this.w(b.u, b.v); bus.emit('sound', 'tbounce', x, z); } if (b.n === 1) { b.lu = b.u; b.lv = b.v; } ev = ev || (b.n === 1 ? 'one' : b.n === 2 ? 'two' : null); }
      if (Math.abs(b.v) > 17.2) { b.v = Math.sign(b.v) * 17.2; b.dv *= -0.2; } if (Math.abs(b.u) > 8.4) { b.u = Math.sign(b.u) * 8.4; b.du *= -0.3; } }
    return ev;
  }
  // the ball is on its way. from: who hit it last; to: whose half it goes to
  play(dt) {
    const M = this.M, b = M.b; if (!b) return; const from = M.last, to = 1 - from, sgn = to ? -1 : 1, ev = this.fly(b, dt); if (!ev) { if (M.id && M.t > 7 && from === 0 && !M.nudge) { M.nudge = 1; this.point(1, 'The ball got lost'); } return; }
    if (M.id && to === 1) return; // it is theirs to judge
    if (ev === 'net') this.fault(from, 'Net'); else if (ev === 'one') { const own = b.lv * sgn < 0, wide = Math.abs(b.lu) > SW + 0.06, long = Math.abs(b.lv) > (b.sv ? SV : BL) + 0.06, box = b.sv && (b.lu * b.box < -0.06); if (own) this.fault(from, 'Short'); else if (wide || long || box) this.fault(from, wide || box ? 'Out, wide' : 'Out, long'); } else if (ev === 'two') this.point(from, from ? 'Too far away' : b.sv && M.rally < 2 ? 'Ace' : 'Winner');
  }
  fault(who, why) { const M = this.M; if (M.b && M.b.sv && !M.fault) { M.st = 'dead'; M.t = 0; M.win = null; M.fault = 1; this.say('Fault', 'Second serve'); if (M.id) this.sync('Fault'); } else this.point(1 - who, M.b && M.b.sv ? 'Double fault' : why); }
  // who won it
  point(who, why) {
    const M = this.M; if (M.st === 'dead' || M.st === 'over') return; M.st = 'dead'; M.t = 0; M.fault = 0; M.win = who; M.p[who]++; const game = M.p[who] >= 4; this.spot.visible = this.stand.visible = false; M.me.queue = 0; const n = who ? M.name : 'You';
    if (game) { M.g[who]++; M.p = [0, 0]; M.flip = 1; } const over = M.g[who] >= 3; bus.emit('sound', who ? 'posdown' : 'posup'); if (M.rally > 6 || over) bus.emit('sound', 'clap', X0, Z0);
    if (over) this.finish(who); else this.say(why, game ? `Game ${who ? M.name : 'to you'} · ${M.g[0]} : ${M.g[1]}` : `Point ${who ? 'for ' + n : 'to you'}`); if (M.id) this.sync(why); this.hud();
  }
  sync(why) { const M = this.M; G.net.send({ t: 'tns', to: M.id, op: 'pt', g: [M.g[1], M.g[0]], p: [M.p[1], M.p[0]], w: M.win === null ? -1 : 1 - M.win, f: M.fault, fl: M.flip ? 1 : 0, why: String(why).slice(0, 30), o: M.st === 'over' ? 1 : 0 }); }
  nextPoint() { const M = this.M; let sv = M.sv; if (M.flip) { M.flip = 0; sv = 1 - sv; } if (M.id) G.net.send({ t: 'tns', to: M.id, op: 'sv', who: 1 - sv, p: [M.p[1], M.p[0]], g: [M.g[1], M.g[0]], f: M.fault }); this.serve(sv); }

  // ---------------------------------------------------------------- hitting it back
  hits(dt, hit, lob, mv) {
    const M = this.M, A = M.me, b = M.b; if (!b || M.last === 0 || M.st !== 'play') return; if ((hit || lob) && !A.queue) { A.queue = lob ? 2 : 1; A.qt = 0; } if (!A.queue) return; A.qt += dt; if (b.v < 0.15) return;
    const du = b.u - A.u, dv = b.v - A.v, d = Math.hypot(du, dv), ok = !(b.sv && b.n < 1); const soon = Math.hypot(b.u + b.du * dt * 2 - A.u, b.v + b.dv * dt * 2 - A.v); if (ok && d < 1.55 && b.y < 2.6 && (soon >= d || d < 0.8 || b.v > A.v)) {
      const stretch = clamp((d - 0.95) / 0.6, 0, 1), good = 1 - stretch * 0.5 - (A.qt > 0.75 ? 0.3 : 0), lb = A.queue === 2, p = { u: b.u, y: clamp(b.y, 0.35, 2.5), v: b.v }; let tu = mv.x * 3.55 + R1(0.45 + (1 - good) * 1.3), tv = lb ? -BL + 1.1 + R1(0.6 + (1 - good)) : -(mv.y < -0.4 ? 4.4 : 9.4 + (mv.y > 0.4 ? 1.4 : 0)) + R1(0.5 + (1 - good) * 1.6); if (Math.abs(mv.x) < 0.2) tu += (M.op.u > 0 ? -1 : 1) * 0.9;
      const dist = Math.abs(tv - p.v), t = lb ? 1.75 : clamp(dist / mix(17, 26, good) + (mv.y < -0.4 ? 0.32 : 0), 0.45, 1.5); A.queue = 0; this.fire(0, shot(p, tu, tv, t, mv.y < -0.4 ? -1 : 0), lb ? 'lob' : p.y > 2 ? 'smash' : 'drive');
    } else if (b.v > A.v + 1.2 && b.n > 0 || A.qt > 1.5) A.queue = 0;
  }
  // the one on the other side: run to where the ball will be, make up your mind, and now and then get it wrong
  think(dt) {
    const M = this.M, B = M.op, L = M.ai, b = M.b; let tu = 0, tv = -BL - 0.3; if (M.last === 0 && b) { B.think += dt; if (!B.miss) B.miss = { e: Math.random(), u: R1(0.3) }; if (B.think > L.late) { const A = M.land; tu = A.u2 + 0.6 * (A.u2 > B.u ? -1 : 1) + B.miss.u; tv = clamp(A.v2, -BL - 4.4, -1.6); } }
    const dx = tu - B.u, dz = tv - B.v, d = Math.hypot(dx, dz), v = Math.min(L.sp * (M.last === 0 ? 1 : 0.6), d * 6), k = 1 - Math.exp(-9 * dt); B.vu = (B.vu || 0) + (d > 0.05 ? dx / d * v - (B.vu || 0) : -(B.vu || 0)) * k; B.vv = (B.vv || 0) + (d > 0.05 ? dz / d * v - (B.vv || 0) : -(B.vv || 0)) * k; B.u += B.vu * dt; B.v += B.vv * dt;
    if (M.last !== 0 || !b || b.v > -0.4 || (b.sv && b.n < 1)) return; const q = Math.hypot(b.u - B.u, b.v - B.v), next = Math.hypot(b.u + b.du * dt * 2 - B.u, b.v + b.dv * dt * 2 - B.v); if (q > 1.5 || b.y > 2.6 || (next < q && q > 0.7) || (b.n < 1 && b.v < -4)) return;
    const hard = clamp((q - 0.8) / 0.7, 0, 1) * 0.6 + clamp((Math.hypot(b.du, b.dv) - 15) / 14, 0, 1) * 0.5 + Math.min(0.3, M.rally * 0.012), bad = B.miss.e < L.err * (0.5 + hard * 2.4), open = M.me.u > 0 ? -1 : 1, p = { u: b.u, y: clamp(b.y, 0.4, 2.4), v: b.v }; let u = Math.random() < L.aim ? open * (1.6 + Math.random() * 2) : R1(2.6), w = BL - 1.3 - Math.random() * 3.4; if (bad) { if (Math.random() < 0.5) w = BL + 0.8 + Math.random() * 1.4; else u = Math.sign(u || 1) * (SW + 0.6 + Math.random()); }
    const lob = M.me.v < 5 && Math.random() < 0.5, t = lob ? 1.7 : clamp(Math.abs(w - p.v) / (17 * L.pace * (1 - hard * 0.25)), 0.62, 1.7); this.fire(1, shot(p, u, lob ? BL - 1 : w, t), 'drive');
  }

  // ---------------------------------------------------------------- the other one's messages
  left(id) { if (this.M && this.M.id === id) { const n = this.M.name; this.stop(); G.ui.toast(`${n} left the match`); } }
  onNet(m) {
    const M = this.M; if (!M || M.id !== m.from || this.S.on !== this) return; const pair = (a) => Array.isArray(a) && a.length === 2 && a.every((v) => Number.isInteger(v) && v >= 0 && v < 9);
    if (m.op === 'go') { if (M.st === 'wait') { this.serve(1); } } else if (m.op === 'quit') { this.left(m.from); }
    else if (m.op === 'hit' && Array.isArray(m.b) && m.b.length === 7 && m.b.every((v) => Number.isFinite(v))) { const [u, y, v, du, dy, dv, spin] = m.b, b = { u: -u, y, v: -v, du: -du, dy, dv: -dv, t: 0, n: 0, spin }; M.n = m.n | 0; if (m.sv) { b.sv = 1; b.box = M.even; M.toss = null; } M.nudge = 0; this.fire(1, b, String(m.k).slice(0, 6)); M.n = m.n | 0; }
    else if (m.op === 'pt' && pair(m.g) && pair(m.p)) { if (M.st === 'over') return; M.g = m.g.slice(); M.p = m.p.slice(); M.fault = m.f ? 1 : 0; M.flip = m.fl ? 1 : 0; M.win = m.w === 0 || m.w === 1 ? m.w : null; M.st = 'dead'; M.t = 0; this.spot.visible = this.stand.visible = false; M.me.queue = 0; if (m.o || M.g[0] >= 3 || M.g[1] >= 3) this.finish(M.g[0] > M.g[1] ? 0 : 1); else { bus.emit('sound', M.win === 1 ? 'posdown' : 'posup'); this.say(String(m.why || '').slice(0, 30), M.win === null ? 'Second serve' : M.win ? `Point for ${M.name}` : 'Point to you'); } this.hud(); }
    else if (m.op === 'sv' && pair(m.p) && pair(m.g)) { M.p = m.p.slice(); M.g = m.g.slice(); M.fault = m.f ? 1 : 0; M.flip = 0; this.serve(m.who ? 1 : 0); }
  }
  finish(who) {
    const M = this.M; M.st = 'over'; M.t = 0; this.spot.visible = this.stand.visible = false; const d = G.save.data, T = d.tennis || (d.tennis = { won: {}, lost: 0, mp: 0 }); let pay = 0; if (who === 0) { if (M.ai) { const first = !T.won[M.lv]; T.won[M.lv] = (T.won[M.lv] || 0) + 1; pay = first ? M.ai.pay * 4 : M.ai.pay; } else { T.mp++; pay = 800; } G.save.addMoney(pay); bus.emit('sound', 'cash'); } else T.lost++; G.save.dirty();
    G.player.char.pose.activity = who ? null : 'celebrate'; if (M.ai && who) M.foe.pose.activity = 'celebrate'; G.ui.bigText(who ? `${M.name.toUpperCase()} WINS` : 'YOU WIN', who ? '#ffd9c0' : '#ffe14a', `${M.g[0]} : ${M.g[1]}${pay ? ` · the club pays ${fmtMoney(pay)}` : ' · rematch at the board by the gate'}`); this.hud();
  }
  stop(quiet) {
    const M = this.M; if (!M) return; if (M.id) G.net.send({ t: 'tns', to: M.id, op: 'quit' }); if (M.ai && M.foe && !M.foe.removed) G.npc.remove(M.foe); this.M = null; for (const m of [this.ball, this.spot, this.stand, this.shade, this.streak]) m.visible = false; if (this.mine) { this.mine.visible = this.theirs.visible = false; } G.player.char.pose.activity = null; if (!quiet) G.ui.fade();
    const s = SPOTS.tennis; if (G.player.state === 'alive' && !G.cutscene.active) this.S.end(s[0], s[1] + 1, 0); else this.S.end();
  }

  // ---------------------------------------------------------------- bodies, rackets, the ball
  body(c, P, foe, dt, mesh) {
    const M = this.M, sgn = foe ? -1 : 1, [x, z] = this.w(P.u, P.v), yaw0 = (M.s * sgn > 0 ? PI : 0); if (!foe || M.ai) { c.vx = P.vu * M.s || 0; c.vz = P.vv * M.s || 0; c.x = x; c.z = z; c.y = FL - 0.01; c.vy = 0; c.grounded = true; const run = Math.hypot(P.vu || 0, P.vv || 0) > 1 ? clamp((P.vu || 0) * sgn * -0.09, -0.5, 0.5) : 0; c.yaw += angDiff(yaw0 + run, c.yaw) * Math.min(1, dt * 12); c.animate(dt); }
    if (c.pose.activity === 'celebrate') { mesh.visible = false; return; } if (P.sw > 0) { P.sw += dt; if (P.sw > 0.62) P.sw = 0; }
    // the hand: waiting in front, up for the serve, back, through the ball and over the shoulder
    const [H, S, X, Y, Q] = this.V, fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), put = (o, f, r, h) => o.set(c.x + fx * f - fz * r, c.y + h, c.z + fz * f + fx * r), sd = P.side || 1, near = M.b && M.st === 'play' && (M.last === (foe ? 0 : 1)); let f = 0.34, r = 0.2, h = 1.02, turn = 0, df = 0.5, dr = 0.1, dh = 0.85, L = [0.36, 0.05, 1.05]; const e = clamp(P.sw / 0.4, 0, 1);
    if (P.toss) { f = -0.12; r = 0.42; h = 1.62; df = -0.55; dr = 0.1; dh = 0.6; turn = -0.5; L = [0.3, -0.12, 1.98]; } else if (P.sw > 0 && (P.kind === 'serve' || P.kind === 'smash')) { const t = sm(e); f = mix(0.2, 0.46, t); r = mix(0.26, -0.22, t); h = mix(2.02, 0.92, t); df = mix(0.1, 0.7, t); dh = mix(1, -0.7, t); dr = mix(0, -0.4, t); turn = mix(-0.2, 0.6, t); L = [0.1, -0.2, 1.1]; }
    else if (P.sw > 0) { const t = sm(e), bh = sd < 0, hy = clamp(P.hy || 0.9, 0.5, 1.7); r = bh ? mix(-0.4, 0.5, t) : mix(0.62, -0.3, t); f = 0.18 + Math.sin(Math.max(0.12, t) * PI) * 0.34; h = mix(hy, 1.62, t * t); const a = mix(0.35, 2.5, t) * (bh ? 1 : -1), g = (bh ? -1 : 1) * 1.45; dr = Math.sin(g + a); df = Math.cos(g + a) * 0.9; dh = mix(0.05, 0.75, t); turn = bh ? mix(-0.1, -0.55, t) : mix(-0.15, 0.65, t); L = bh ? [0.1, -0.35, 1.1] : [0.32, -0.3, 1.25]; }
    else if (near && (foe ? true : P.queue || Math.hypot(M.land.u2 - P.u, M.land.v2 - P.v) < 3)) { const sdn = (M.land.u2 - P.u) * sgn >= 0 ? 1 : -1; P.side = sdn; const bh = sdn < 0; r = bh ? -0.42 : 0.62; f = bh ? 0.1 : -0.12; h = 1.05; dr = bh ? -0.75 : 0.6; df = -0.55; dh = 0.5; turn = bh ? 0.62 : -0.62; L = bh ? [0.2, -0.28, 1.02] : [0.42, 0.1, 1.2]; }
    const K = P.now || (P.now = { f, r, h, df, dr, dh, turn }), q = P.sw > 0 ? 1 : 1 - Math.exp(-11 * dt); for (const n of ['f', 'r', 'h', 'df', 'dr', 'dh', 'turn']) K[n] += (({ f, r, h, df, dr, dh, turn })[n] - K[n]) * q;
    put(H, K.f, K.r, K.h); put(S, L[0], L[1], L[2]); hold(c, H, S, K.turn, 0.12); Y.set(fx * K.df - fz * K.dr, K.dh, fz * K.df + fx * K.dr).normalize(); Q.set(fx, 0.001, fz); X.crossVectors(Y, Q).normalize(); Q.crossVectors(X, Y); mesh.matrix.makeBasis(X, Y, Q).setPosition(H); mesh.matrixWorldNeedsUpdate = true; mesh.visible = !c.hidden;
  }
  bodies(dt) {
    const M = this.M; if (!M) return; this.body(G.player.char, M.me, false, dt, this.mine); if (M.foe && !M.foe.removed) this.body(M.foe, M.op, true, dt, this.theirs);
    const T = M.toss, b = T || M.b, A = M.sv ? M.op : M.me; let u, y, v; if (b) { u = b.u; y = b.y; v = b.v; } else if (M.st === 'serve') { u = A.u + (M.sv ? 0.1 : -0.1); y = 1.08; v = A.v + (M.sv ? 0.4 : -0.4); } this.ball.visible = u !== undefined; this.shade.visible = this.ball.visible && y > 0.12; if (u === undefined) return; const [x, z] = this.w(u, v); this.ball.position.set(x, y + 0.02, z); this.shade.position.set(x, FL + 0.006, z);
    if (M.st === 'play' && !T) { M.hist.unshift(x, y, z); if (M.hist.length > 36) M.hist.length = 36; const a = this.streak.geometry.attributes.position; for (let i = 0; i < 12; i++) { const k = Math.min(i * 3, M.hist.length - 3); a.setXYZ(i, M.hist[k], M.hist[k + 1], M.hist[k + 2]); } a.needsUpdate = true; this.streak.visible = true; } else this.streak.visible = false;
    if (this.spot.visible && M.land) { const L = M.land, [a, e] = this.w(L.u, L.v), [p, q] = this.w(L.u2, clamp(L.v2, 0, BL + 3.2)); this.spot.position.set(a, FL + 0.01, e); this.stand.position.set(p, FL + 0.012, q); const n = 1 + Math.sin(G.t * 9) * 0.08; this.stand.scale.set(n, 1, n); if (M.b && M.b.n > 0) this.spot.visible = false; }
  }
  camera(dt) {
    const M = this.M; if (!M) return; const A = M.me, u = A.u * 0.55, f = G.isTouch && innerHeight > innerWidth ? 82 : 62, [px, pz] = M.st === 'over' ? this.w(4.6 * Math.cos(G.t * 0.1), A.v - 5) : this.w(u, BL + 5.8), [lx, lz] = M.st === 'over' ? this.w(A.u, A.v) : this.w(u * 0.6, 2), p = [px, M.st === 'over' ? 2.2 : 4.9, pz], l = [lx, 0.7, lz]; if (!this.eye) this.eye = { p: p.slice(), l: l.slice() }; const Q = this.eye, e = 1 - Math.exp(-4.5 * dt); for (let i = 0; i < 3; i++) { Q.p[i] += (p[i] - Q.p[i]) * e; Q.l[i] += (l[i] - Q.l[i]) * e; } this.S.cam(...Q.p, ...Q.l, f); G.player.camYaw = M.s > 0 ? PI : 0;
  }
  touch() { const M = this.M, over = M && M.st === 'over'; return { T: { fire: [2, 2, 96], jump: over ? null : [106, 14, 78], enter: [14, 118, 56] }, text: { fire: over ? 'Go on' : 'Hit', jump: 'Lob', enter: 'Leave' } }; }
  say(a, b = '') { const e = this.S.el.querySelector('.tn-say'); this.words = [a, b]; if (e) { e.innerHTML = `<b>${E(a)}</b>${b ? `<small>${E(b)}</small>` : ''}`; e.classList.remove('pop'); void e.offsetWidth; e.classList.add('pop'); } }
  hud() {
    const M = this.M; if (!M) return; const adv = M.p[0] >= 3 && M.p[1] >= 3, pt = (i) => PTS[Math.min(3, M.p[i])], row = (i, n) => `<div${M.sv === i ? ' class="sv"' : ''}><i></i><span>${E(n)}</span><em>${M.g[i]}</em><b>${pt(i)}</b></div>`;
    this.S.el.innerHTML = `<div class="tn-b">${row(0, 'You')}${row(1, M.name)}${adv && M.st !== 'over' ? '<small>Next point decides</small>' : ''}</div><div class="tn-say"></div>`; if (this.words && M.st !== 'over') { const e = this.S.el.querySelector('.tn-say'); e.innerHTML = `<b>${E(this.words[0])}</b>${this.words[1] ? `<small>${E(this.words[1])}</small>` : ''}`; e.classList.add('pop'); }
  }
}
