// Things that happen in the street without you: somebody runs into the car in front, gets arrested, has their bag
// snatched, robs a store and drives off with the police behind them, breaks down, argues, dances for a crowd. Every one
// is a little play: a generator that tells its people where to go and waits until they're there. The people and cars are
// the ordinary ones from npc.js, and when it's over (or you walk into the middle of it with a gun) they go back to being
// that. Advanced Graphics > Street life says how often.
import { G, rand, pick, chance, angDiff, bus, dist2 } from './game.js';
import { PedBrain, DriverBrain, laneLine } from './npc.js';
import { randomPedLook, fueraLook } from './characters.js';
import { Boarding, standAt } from './seating.js';
import { U } from './render.js';

const say = (c, t) => { if (c && !c.removed && !c.dead && dist2(c.x, c.z, G.player.x, G.player.z) < 45 * 45) G.ui.speech(c, Array.isArray(t) ? pick(t) : t); };
const near = [];

// ------------------------------------------------------------ somebody with a part to play
class Act {
  constructor(c, ev) { this.c = c; this.ev = ev; this.to = null; this.v = 1.4; this.face = null; this.way = []; }
  go(v, ...pts) { this.v = v; this.way = pts.slice(1); this.to = pts[0]; this.stop(); return () => !this.to; }
  stop() { const P = this.c.pose; if (P.activity) P.activity = null; }
  do(act, style = 0, face) { const P = this.c.pose; P.activity = act; P.actT = 0; P.style = style; if (face !== undefined) this.face = face; }
  // into a car or out of it, with the door and everything
  board(v, seat, out) {
    const c = this.c; this.stop(); this.to = null;
    if (out) { c.vehicle = null; c.seatIdx = undefined; if (v.driver === c) { v.driver = null; v.ctrl.throttle = 0; v.ctrl.handbrake = true; } }
    this.b = new Boarding(c, v, seat, out); this.bv = [v, seat, out]; return () => !this.b;
  }
  update(dt) {
    const c = this.c, P = c.pose;
    if (c.vehicle) { const v = c.vehicle; if (v.removed || v.destroyed) { c.vehicle = null; if (v.removed) G.npc.remove(c); return; } if (v.driver === c) { v.ctrl.throttle = 0; v.ctrl.steer = 0; v.ctrl.handbrake = true; v.static = false; } return; }
    if (this.b) {
      const [v, seat, out] = this.bv; if (v.removed || v.destroyed) { this.b = null; P.state = 'stand'; return; }
      if (this.b.update(dt)) { this.b = null; if (!out) { c.vehicle = v; if (seat === -1) { v.driver = c; c.seatIdx = undefined; } else c.seatIdx = seat; } }
      return;
    }
    if (this.to) {
      const dx = this.to[0] - c.x, dz = this.to[1] - c.z, l = Math.hypot(dx, dz), last = !this.way.length, v = last ? Math.min(this.v, 0.5 + l * 2.5) : this.v;
      if (l < (last ? 0.22 : 0.6) || (this.stuck = Math.hypot(c.vx, c.vz) < 0.25 ? (this.stuck || 0) + dt : 0) > 1.6) { this.stuck = 0; this.to = this.way.shift() || null; return; }
      c.physics(dt, dx / l * v, dz / l * v, 9); c.yaw += angDiff(Math.atan2(dx, dz), c.yaw) * Math.min(1, dt * 8); return;
    }
    c.physics(dt, 0, 0);
    const f = this.face; if (f !== null && f !== undefined) { const a = typeof f === 'number' ? f : Math.atan2((f.x === undefined ? f[0] : f.x) - c.x, (f.z === undefined ? f[1] : f.z) - c.z); c.yaw += angDiff(a, c.yaw) * Math.min(1, dt * 5); }
  }
  scare(x, z, t) { this.ev.broke = true; this.ev.fright = [x, z, t]; }
  onHurt(from) { if (from && from.isPlayer) this.ev.hit = this.c; }
}
// the police car behind somebody who won't stop: takes the same corners
class TailBrain extends DriverBrain {
  constructor(c, v, e, fwd, t, lead) { super(c, v, e, fwd, t); this.lead = lead; }
  update(dt) {
    const L = this.lead, o = L.v; this.panic = 2; if ((this.age = (this.age || 0) + dt) > 70 || o.removed || o.destroyed || o.driver !== L.char) { L.panic = 0; L.rush = 0; this.v.traffic = false; G.police.onPatrol(this.v, this.char); return; } // (lost them, or that was it)
    if (!this.next) { const T = L.trail; let i = T.length - 1; while (i >= 0 && !(T[i].e === this.edge && T[i].fwd === this.fwd)) i--; const n = i >= 0 ? T[i + 1] || (L.edge === this.edge && L.next) : null; if (n) this.next = { e: n.e, fwd: n.fwd, lane: n.lane || 0 }; }
    super.update(dt);
  }
}

// ------------------------------------------------------------ one thing that is happening
class Event {
  constructor(kind) { this.kind = kind; this.cast = []; this.cars = []; this.t = 0; this.wait = 0; this.x = 0; this.z = 0; this.smokeT = 0; }
  // one of the people already walking about gets a part
  take(c) { c.keep = true; c.isPed = false; c.phoneOut = false; c.pose.handsUp = false; if (c.pose.activity) c.pose.activity = null; c.stage = this; c.brain = new Act(c, this); this.cast.push(c); return c.brain; }
  person(x, z, yaw, cop) {
    let look = null; for (let k = 0; k < 5; k++) { look = x < -1200 && z < 2000 ? fueraLook() : randomPedLook(); if (!this.cast.some((o) => o.model === look.model)) break; } const c = cop ? G.police.makeCop('cop', x, z) : G.npc.body(look.model, x, z, yaw);
    if (!cop) Object.assign(c, { paint: look.paint, paint2: look.paint2, skin: look.skin, hat: look.hat, fits: null });
    c.yaw = yaw; c.y = Math.max(0, G.map.groundY(x, z)); c.keep = true; c.stage = this; c.brain = new Act(c, this); G.npc.add(c); this.cast.push(c); return c.brain;
  }
  car(type, x, z, yaw) { const v = G.vehicles.spawn(type, x, z, yaw); v.keep = true; v.ctrl.handbrake = true; this.cars.push(v); return v; }
  sit(a, v, seat) { const c = a.c; c.vehicle = v; if (seat === -1) v.driver = c; else c.seatIdx = seat; return a; }
  // the people around notice: they look, some stop for a bit, some film it
  crowd(r = 22, stop = 3) {
    let n = 0; for (const c of G.npc.charsNear(this.x, this.z, r)) { const b = c.brain; if (!(b instanceof PedBrain) || c.vehicle || c.dead || b.flee > 0 || c.keep) continue; const d = Math.hypot(c.x - this.x, c.z - this.z); if (d > r) continue; c.gaze = { x: this.x, z: this.z, t: G.t + rand(3, 7) }; if (n < stop && d > 2.5 && !b.lead && !(b.stand > 0) && chance(0.6)) { n++; b.stand = rand(7, 14); b.mate = { x: this.x, z: this.z }; c.phoneOut = chance(0.5); } }
  }
  puff(v, dt) { if ((this.smokeT -= dt) <= 0) { this.smokeT = 0.28; if (dist2(v.x, v.z, G.player.x, G.player.z) < 90 * 90) G.weapons.smoke(v.x + Math.sin(v.yaw) * v.def.len * 0.38, v.y + 1, v.z + Math.cos(v.yaw) * v.def.len * 0.38, 0.5); } }
  // everybody goes back to their day
  over(fright) {
    const P = G.police, cops = this.cast.filter((c) => c.isCop && !c.dead && !c.removed), pc = this.cars.find((v) => v.police && !v.removed && !v.destroyed);
    for (const c of this.cast) {
      if (c.removed) continue; const b = c.brain; c.keep = false; c.stage = null; if (!(b instanceof Act)) { if (!c.isCop && b instanceof PedBrain) c.isPed = true; continue; }
      if (b.b) { b.b = null; c.pose.state = 'stand'; c.pose.sitBlend = 0; } c.pose.cuffed = c.pose.handsUp = false; b.stop(); if (c.isCop || c.dead) continue;
      const v = c.vehicle; if (v) { if (v.driver === c && !v.removed) this.drive(c, v, fright ? 6 : 0); else if (v.driver) this.ride(c, v); else G.npc.remove(c); continue; }
      c.isPed = true; c.brain = new PedBrain(c, G.map.nearestRoad(c.x, c.z).edge, true, 0); c.brain.rejoin(); if (fright) c.brain.scare(fright[0], fright[1], fright[2] || 8);
    }
    const foot = cops.filter((c) => !c.vehicle && c.brain instanceof Act);
    if (pc && foot.length) { P.alert(pc, foot); this.cars = this.cars.filter((v) => v !== pc); } else for (const c of foot) { c.brain = new PedBrain(c, G.map.nearestRoad(c.x, c.z).edge, true, 0); c.brain.rejoin(); c.brain.scare = () => {}; }
    for (const c of cops) if (c.vehicle && c.brain instanceof Act) { if (c.vehicle.driver === c) P.onPatrol(c.vehicle, c); else this.ride(c, c.vehicle); }
    for (const v of this.cars) { if (v.removed) continue; v.keep = false; v.lights = false; if (!v.driver && !v.police) v.parked = true; }
  }
  drive(c, v, panic = 0) { const r = G.map.nearestRoad(v.x, v.z), e = r.edge, fwd = Math.sin(v.yaw) * e.dx + Math.cos(v.yaw) * e.dz > 0; v.driver = c; c.vehicle = v; v.ctrl.handbrake = false; c.keep = v.keep = false; v.traffic = true; v.parked = false; const b = c.brain = v.brain = new DriverBrain(c, v, e, fwd, fwd ? r.t : e.len - r.t); b.panic = panic; return b; }
  // somebody in the back: along for the ride until the car is gone
  ride(c, v) { c.keep = false; c.brain = { update() { if (v.removed || !v.driver || v.driver.isPlayer) { c.vehicle = null; G.npc.remove(c); } } }; }
}

// ------------------------------------------------------------ where: a stretch of kerb nobody is looking at right now
function kerb(min, max, room = 9) {
  const p = G.player.char, m = G.map, L = G.npc.roads(p.x, p.z, Math.max(160, max)), cam = G.camera.position, d = G.camera.getWorldDirection(G.npc._dir || (G.npc._dir = new G.THREE.Vector3()));
  for (let i = 0; i < 40 && L.length; i++) {
    const e = L[(Math.random() * L.length) | 0]; if (e.road.highway || e.road.aur || e.len < 56 || G.races && G.races.blocks(e)) continue;
    const fwd = chance(0.5), A = m.nodes[fwd ? e.a : e.b], dx = fwd ? e.dx : -e.dx, dz = fwd ? e.dz : -e.dz, t = rand(20, e.len - 20), at = (a, r) => [A.x + dx * (t + a) - dz * r, A.z + dz * (t + a) + dx * r], k = e.w / 2 - 1.25, [x, z] = at(0, k), q = Math.hypot(x - p.x, z - p.z);
    if (q < min || q > max || !(m.onLandRect(x, z) || m.keysTown(x, z))) continue;
    const vx = x - cam.x, vz = z - cam.z, c = (vx * d.x + vz * d.z) / (Math.hypot(vx, vz) || 1); if (c > 0.35 && q < 85 && !(G.occ && G.occ.on && G.occ.ball(x, 1, z, 4, 1.8))) continue;
    if (G.vehicles.near(x, z, room, near).length) continue; const w = at(0, e.w / 2 + 3.9);
    return { e, fwd, t, at, k, w: e.w / 2, dx, dz, x, z, yaw: Math.atan2(dx, dz), wall: G.city.collideCircle(w[0], w[1], 0.5, 0.3, { x: 0, z: 0, nx: 0, nz: 0 }) };
  }
  return null;
}
const close = (ev, r) => dist2(ev.x, ev.z, G.player.x, G.player.z) < r * r;
// waits for you to come near enough to see it, but not for ever
const audience = (ev, r, most) => { const t = ev.t; return () => close(ev, r) || ev.t - t > most; };
// round the car without walking through it
const round = (v, a, r) => [v.x + Math.sin(v.yaw) * a - Math.cos(v.yaw) * r, v.z + Math.cos(v.yaw) * a + Math.sin(v.yaw) * r];

const PLAYS = {
  // ---------------------------------------------------------------- into the back of the car in front
  *crash(ev) {
    const V = G.vehicles.list.filter((v) => v.traffic && !v.touched && v.kind === 'car' && v.driver && v.driver.brain instanceof DriverBrain && !v.driver.brain.arc && !v.static), P = G.player.char; let A = null, B = null;
    for (const a of V) { const b = a.driver.brain, d = Math.hypot(a.x - P.x, a.z - P.z); if (a.speed < 6 || d < 18 || d > 100) continue; for (const o of V) { const q = o.driver.brain; if (o === a || q.edge !== b.edge || q.fwd !== b.fwd || q.lane !== b.lane) continue; const g = (o.x - a.x) * Math.sin(a.yaw) + (o.z - a.z) * Math.cos(a.yaw); if (g > 8 && g < 34) { A = a; B = o; } } if (A) break; }
    if (!A) return false; ev.cars.push(A, B); A.keep = B.keep = true; const a0 = A.driver, b0 = B.driver; a0.brain.blind = 4; a0.brain.panic = 4; B.driver.brain.cruise = 4;
    const t = ev.t, touch = () => Math.hypot(A.x - B.x, A.z - B.z) < (A.def.len + B.def.len) / 2 + 0.25; yield () => touch() || ev.t - t > 4.5 || A.driver !== a0 || B.driver !== b0;
    a0.brain.blind = 0; if (!touch() || A.driver !== a0 || B.driver !== b0) { A.keep = B.keep = false; a0.brain.panic = 0; return false; }
    ev.x = (A.x + B.x) / 2; ev.z = (A.z + B.z) / 2; for (const v of [A, B]) { v.touched = true; v.traffic = false; v.brain = null; } if (!(A.dents && A.dents.length)) bus.emit('crash', A, 9, B);
    const a = ev.take(a0), b = ev.take(b0); a.c.vehicle = A; b.c.vehicle = B; ev.smoke = A; ev.crowd(26, 3);
    yield 1.3; const o1 = b.board(B, -1, true); yield 0.5; const o2 = a.board(A, -1, true); yield () => o1() && o2();
    // they meet at the side, between the two cars
    const q = [B.x - Math.sin(B.yaw) * (B.def.len / 2 + 0.2), B.z - Math.cos(B.yaw) * (B.def.len / 2 + 0.2)], s = B.def.wid / 2 + 0.85, L = (f) => [q[0] + Math.cos(B.yaw) * s + Math.sin(B.yaw) * f, q[1] - Math.sin(B.yaw) * s + Math.cos(B.yaw) * f];
    const g1 = b.go(1.7, L(0.7)), g2 = a.go(1.6, L(-0.7)); yield () => g1() && g2(); a.face = b.c; b.face = a.c;
    b.do('point', 0, a.c); say(b.c, ['Are you kidding me? Look at my car!', 'Did you not see the light?', 'I just got this thing washed!', 'Were you on your phone?']); ev.crowd(20, 2); yield 3;
    b.do('talk', 1); a.do('shrug'); say(a.c, ['You stopped out of nowhere!', 'I looked away for one second...', 'Okay, okay, my fault. My fault.', 'It\'s only a scratch. Mostly.']); yield 3.2;
    a.do('talk', 2); b.stop(); b.c.phoneOut = true; say(b.c, ['I\'m calling my insurance.', 'Hold still, I need a photo of this.', 'My premium is going to love this.']); yield rand(9, 15);
    b.c.phoneOut = false; b.do('listen'); say(a.c, ['So... we\'re good?', 'Send me the bill.', 'I\'m really sorry about that.']); yield 3;
    yield* away(ev, [[b, B], [a, A]]);
  },
  // ---------------------------------------------------------------- hands where they can see them
  *arrest(ev) {
    const K = kerb(38, 120, 11); if (!K) return false; ev.x = K.x; ev.z = K.z; const v = ev.car('police', K.x, K.z, K.yaw); v.lights = true; const s = v.def.wid / 2;
    const sus = ev.person(...round(v, 0.9, s + 0.5), K.yaw + Math.PI / 2), c1 = ev.person(...round(v, 0.55, s + 1.35), K.yaw, true), c2 = ev.person(...round(v, 2.9, s + 1.5), K.yaw, true);
    sus.face = [v.x, v.z]; sus.c.pose.handsUp = true; c1.do('grab', 0, sus.c); c2.do('guard', 0, sus.c);
    yield audience(ev, 42, 40); say(c1.c, ['Hands where I can see them.', 'Anything in your pockets I should know about?', 'Don\'t move.']); ev.crowd(24, 3); yield 3.2;
    say(sus.c, ['You\'ve got the wrong person!', 'I was just standing here!', 'This is a big misunderstanding.', 'Do you know who my cousin is?']); yield 3.2; c2.do('talk', 0); say(c2.c, ['Dispatch, one in custody.', 'Yeah, matches the description.', 'Save it for the station.']);
    yield 2.4; sus.c.pose.handsUp = false; sus.c.pose.cuffed = true; c1.stop(); bus.emit('sound', 'click', K.x, K.z); yield 1.4;
    sus.c.pose.cuffed = true; G.vehicles.door(v, 1, 0, 2); const w1 = sus.go(1.1, round(v, 0.1, s + 1), standAt(v, 2)), w2 = c1.go(1.1, round(v, -0.1, s + 1.7)); yield () => w1() && w2(); c1.face = sus.c; say(c1.c, ['Watch your head.', 'In you go.']);
    sus.c.pose.cuffed = false; const w3 = sus.board(v, 2, false); yield w3; yield 0.8;
    const w4 = c1.go(1.6, round(v, v.def.len / 2 + 0.9, s + 1), round(v, v.def.len / 2 + 0.9, -s - 1), standAt(v, -1)), w5 = c2.go(1.5, standAt(v, 0)); yield () => w4() && w5(); const w6 = c1.board(v, -1, false), w7 = c2.board(v, 0, false); yield () => w6() && w7(); yield 1.6; v.lights = false;
  },
  // ---------------------------------------------------------------- stopped for a ticket
  *ticket(ev) {
    const K = kerb(38, 125, 14); if (!K) return false; ev.x = K.x; ev.z = K.z; const v = ev.car(pick(['coupe', 'sedan', 'muscle', 'suv', 'hatch']), ...K.at(4.5, K.k), K.yaw), p = ev.car('police', ...K.at(-4.5, K.k), K.yaw); p.lights = true;
    const d = ev.sit(ev.person(v.x, v.z, K.yaw), v, -1), c = ev.person(...round(v, 0.1, -v.def.wid / 2 - 0.75), K.yaw - Math.PI / 2, true); c.do('type', 0, [v.x, v.z]);
    yield audience(ev, 40, 35); say(c.c, ['Do you know how fast you were going?', 'License and registration, please.', 'That sign back there says forty.']); yield 3.6; say(d.c, ['Forty... something?', 'I\'m late for a thing, officer.', 'My speedometer is broken.', 'It\'s a rental!']); c.do('listen'); yield 3.4;
    c.do('type'); yield 4; c.do('talk', 1); say(c.c, ['Here you go. Slow down.', 'Drive safe now.', 'That\'s a hundred and fifty. Have a nice day.']); yield 2.6; c.stop();
    const w = c.go(1.5, round(p, p.def.len / 2 + 0.4, -p.def.wid / 2 - 1), standAt(p, -1)); yield 1.5; ev.drive(d.c, v); yield w; yield c.board(p, -1, false); yield 1.2; p.lights = false;
  },
  // ---------------------------------------------------------------- my bag!
  *snatch(ev) {
    const p = G.player.char, W = G.npc.chars.filter((c) => c.isPed && !c.dead && !c.keep && !c.fits && c.brain instanceof PedBrain && !c.brain.beach && !(c.brain.flee > 0) && !c.brain.lead && !(c.brain.stand > 0) && !c.vehicle && !c.gang && c.pose.state === 'stand');
    let V = null, T = null; for (const a of W) { const d = Math.hypot(a.x - p.x, a.z - p.z); if (d < 12 || d > 55 || a.brain.speed > 1.8) continue; for (const b of W) { const g = Math.hypot(a.x - b.x, a.z - b.z); if (b !== a && b.model !== a.model && g > 3 && g < 22 && !W.some((o) => o.brain.lead === b || o.brain.lead === a)) { V = a; T = b; break; } } if (V) break; }
    if (!V) return false; V.bag = 'bag'; T.bag = null; const t = ev.take(T), t0 = ev.t; T.noCrime = true; V.keep = true;
    yield () => { t.to = [V.x, V.z]; t.v = 4.6; ev.x = V.x; ev.z = V.z; return Math.hypot(T.x - V.x, T.z - V.z) < 0.95 || ev.t - t0 > 9 || V.dead || V.removed; };
    if (Math.hypot(T.x - V.x, T.z - V.z) > 1.3 || V.dead) { V.keep = false; return; }
    const v = ev.take(V), dx = V.x - T.x, dz = V.z - T.z, l = Math.hypot(dx, dz) || 1; G.hurt.flinch(V, 'body', dx / l, dz / l, 0.9); V.bag = null; T.bag = 'bag'; bus.emit('pedScream', V);
    T.stage = null; const run = T.brain = new PedBrain(T, G.map.nearestRoad(T.x, T.z).edge, true, 0); run.rejoin(); run.fwd = (G.player.x - T.x) * run.edge.dx + (G.player.z - T.z) * run.edge.dz < 0; run.t = run.fwd ? G.map.nearestRoad(T.x, T.z).t : run.edge.len - G.map.nearestRoad(T.x, T.z).t; run.speed = 5.1; run.watch = () => {}; let got = null; run.onHurt = (f) => { got = f || T; };
    v.face = T; v.do('point', 0, T); say(V, ['My bag! Stop that thief!', 'Hey! That\'s my bag!', 'Somebody stop them!']); ev.crowd(26, 2); if (close(ev, 50) && !this.told) { this.told = true; G.ui.toast('Somebody\'s bag was just snatched. Stop the thief!', 4200); }
    // sometimes a cop is around the corner
    let cop = null; if (chance(0.5)) { const K = kerb(20, 80, 3); if (K && Math.hypot(K.x - T.x, K.z - T.z) < 70) { cop = ev.person(...K.at(0, K.w + 1.6), K.yaw, true); say(cop.c, 'Police! Stop right there!'); } }
    const t1 = ev.t; yield () => { if (cop) { cop.to = [T.x, T.z]; cop.v = 6.6; cop.way.length = 0; } if (v.c.pose.activity === 'point' && ev.t - t1 > 3.5) v.do('facepalm'); else if (v.c.pose.activity === 'facepalm' && ev.t - t1 > 6.5) v.stop(); return got || T.dead || T.removed || T.pose.state === 'ragdoll' || cop && Math.hypot(cop.c.x - T.x, cop.c.z - T.z) < 1.1 || ev.t - t1 > 26; };
    const me = got && got.isPlayer || T.pose.state === 'ragdoll' && !cop;
    if (got || T.dead || T.pose.state === 'ragdoll') {
      T.bag = null; if (!me) { v.stop(); return; } G.ui.toast('You got the bag back'); v.face = p; if (Math.hypot(V.x - p.x, V.z - p.z) < 90) { const t2 = ev.t; yield () => { v.to = [p.x, p.z]; v.v = 4; return Math.hypot(V.x - p.x, V.z - p.z) < 2 || ev.t - t2 > 20; }; v.to = null; v.face = p; if (Math.hypot(V.x - p.x, V.z - p.z) < 3) { V.bag = 'bag'; v.do('handshake', 0, p); say(V, ['You\'re a hero. Here, please, take this.', 'Thank you! Nobody ever helps in this town.']); G.save.addMoney(pick([150, 200, 250, 350])); yield 3; } } v.stop(); return;
    }
    if (cop && Math.hypot(cop.c.x - T.x, cop.c.z - T.z) < 1.6) {
      cop.to = null; ev.x = T.x; ev.z = T.z; T.knock(Math.sin(cop.c.yaw) * 2.6, Math.cos(cop.c.yaw) * 2.6, 1.2); T.bag = null; say(cop.c, ['Got you!', 'Bad day for a run.']); ev.crowd(20, 3); yield () => T.pose.state === 'stand' || T.removed; const q = ev.take(T); ev.cast.pop(); G.hurt.clear(T); yield 0.9; q.do('kneel'); T.pose.cuffed = true; cop.do('guard', 0, T); yield 5; cop.do('talk', 1); say(cop.c, ['You\'re coming with me.', 'That bag wasn\'t yours, was it?']); yield 5;
      q.stop(); T.pose.cuffed = true; const b = cop.c.brain = new PedBrain(cop.c, G.map.nearestRoad(cop.c.x, cop.c.z).edge, true, 0); b.rejoin(); b.scare = () => {}; b.watch = () => {}; b.speed = 1.15; const f = T.brain = new PedBrain(T, b.edge, b.fwd, b.t); f.side = b.side; f.lead = cop.c; f.talkT = 1e9; T.isPed = true; v.stop(); return;
    }
    T.noCrime = false; T.brain.speed = 1.5; say(V, ['Great. Just great.', 'I loved that bag.']); v.do('facepalm'); yield 3; v.stop();
  },
  // ---------------------------------------------------------------- out of a store, into a car, gone
  *robbery(ev) {
    let K = null; for (let i = 0; i < 6 && !(K && K.wall); i++) K = kerb(40, 105, 10); if (!K || !K.wall) return false; ev.x = K.x; ev.z = K.z;
    const v = ev.car(pick(['muscle', 'coupe', 'sedan', 'van']), K.x, K.z, K.yaw); v.touched = true; const d = ev.sit(ev.person(v.x, v.z, K.yaw), v, -1); yield audience(ev, 55, 30);
    const a = ev.person(...K.at(-1.5, K.w + 2.75), K.yaw, false); a.c.bag = 'duffel'; a.c.hat = 'beanie'; a.c.paint = [0.1, 0.1, 0.12]; a.c.paint2 = [0.12, 0.12, 0.14]; a.c.noCrime = true; bus.emit('sound', 'alarm', K.x, K.z); say(a.c, ['Go, go, go!', 'Start the car!']); const w = a.go(5.2, standAt(v, 0)); yield 0.9;
    const s = ev.person(...K.at(-2.2, K.w + 2.75), K.yaw - Math.PI / 2); say(s.c, ['They robbed my store!', 'Thieves! Call the police!', 'Not again!']); const w2 = s.go(3, K.at(-2.8, K.w + 1.1)); bus.emit('sound', 'alarm', K.x, K.z); ev.crowd(28, 2);
    yield w; const B = a.board(v, 0, false); a.b.fast = 1.7; yield B; bus.emit('sound', 'alarm', K.x, K.z); if (v.driver !== d.c) return; s.do('wave', 0, v);
    const b = flight(ev, d.c, v); ev.ride(a.c, v); yield 2.6; s.do('facepalm'); const c = cops(ev, b); if (c) say(s.c, 'That way! They went that way!'); yield 6; s.stop();
  },
  // ---------------------------------------------------------------- somebody won't stop
  *chase(ev) {
    const p = G.player.char, L = G.npc.roads(p.x, p.z, 230, 'car'); for (let i = 0; i < 60; i++) {
      const e = L[(Math.random() * L.length) | 0]; if (!e || e.road.aur || e.len < 90 || G.races && G.races.blocks(e)) continue; const fwd = chance(0.5), q = laneLine(e, fwd, 0), t = rand(62, e.len - 14), x = q.sx + q.dx * t, z = q.sz + q.dz * t, D = Math.hypot(x - p.x, z - p.z); if (D < 110 || D > 230 || (p.x - x) * q.dx + (p.z - z) * q.dz < D * 0.5) continue;
      const hid = (x, z) => { const C = G.camera.position, f = G.camera.getWorldDirection(G.npc._dir), a = x - C.x, b = z - C.z; return (a * f.x + b * f.z) / (Math.hypot(a, b) || 1) < 0.4 || G.occ && G.occ.on && G.occ.ball(x, 1, z, 4, 1.8) || Math.hypot(a, b) > 170; }, at = (k) => [q.sx + q.dx * k, q.sz + q.dz * k], yaw = Math.atan2(q.dx, q.dz);
      if (!hid(x, z) || !hid(...at(t - 24)) || G.vehicles.near(x, z, 9, near).length || G.vehicles.near(...at(t - 24), 9, near).length) continue; ev.x = x; ev.z = z;
      const v = ev.car(pick(['muscle', 'coupe', 'sedan', 'suv']), x, z, yaw), d = ev.sit(ev.person(x, z, yaw), v, -1), b = flight(ev, d.c, v); b.edge = e; b.fwd = fwd; b.t = t; b.trail = [{ e, fwd, lane: 0 }]; v.vx = q.dx * 15; v.vz = q.dz * 15;
      for (let n = 0; n < (chance(0.5) ? 2 : 1); n++) { const [a, c] = at(t - 24 - n * 15); cops(ev, b, [a, c, yaw, e, fwd, t - 24 - n * 15]); } yield 5; return;
    }
    return false;
  },
  // ---------------------------------------------------------------- it just stopped
  *breakdown(ev) {
    const K = kerb(36, 120, 10); if (!K) return false; ev.x = K.x; ev.z = K.z; const v = ev.car(pick(['hatch', 'sedan', 'van', 'pickup', 'coupe']), K.x, K.z, K.yaw), L = v.def.len / 2; ev.smoke = v; const a = ev.person(...round(v, L + 0.85, 0.2), K.yaw + Math.PI); a.face = [v.x, v.z]; a.do('think');
    yield audience(ev, 38, 40); say(a.c, ['Come on. Not today.', 'It was fine this morning!', 'That doesn\'t sound right...', 'I should have taken the metro.']); yield 4; a.do('facepalm'); yield 2.5; a.stop(); a.c.phoneOut = true; yield 3; say(a.c, ['Hi. Yes. It\'s smoking again.', 'No, I did NOT forget the oil. ...Maybe.', 'How long? An hour?!']); yield rand(8, 14); a.c.phoneOut = false;
    a.do('smash'); yield 1; a.stop(); ev.smoke = null; bus.emit('sound', 'thud', v.x, v.z); say(a.c, ['Ha! Still got it!', 'Never mind, it works!', 'See? You just have to ask nicely.']); yield 1.6; const w = a.go(1.6, round(v, L + 0.9, -v.def.wid / 2 - 0.9), standAt(v, -1)); yield w; yield a.board(v, -1, false); yield 1;
  },
  // ---------------------------------------------------------------- an opinion each
  *argue(ev) {
    const K = kerb(30, 95, 1); if (!K) return false; const [x, z] = K.at(0, K.w + 2), [x2, z2] = K.at(1.25, K.w + 2); ev.x = x; ev.z = z; const a = ev.person(x, z, K.yaw), b = ev.person(x2, z2, K.yaw + Math.PI); a.face = b.c; b.face = a.c; a.do('talk', 1); b.do('listen'); yield audience(ev, 30, 30);
    const [A, B, C, D] = pick([['You parked in MY spot!', 'Does it have your name on it?', 'It literally does!', 'Oh. Well. That\'s a small sign.'], ['That was my taxi!', 'I was waiting longer!', 'You came out of nowhere!', 'I came out of a door!'], ['You said eight o\'clock!', 'I said eight-ish!', 'It\'s ten!', 'That\'s ish!'], ['Pineapple does not belong there.', 'It\'s the best part!', 'We can\'t be friends.', 'More for me, then.']]);
    a.do('point'); say(a.c, A); ev.crowd(18, 2); yield 3.2; a.do('listen'); b.do('shrug'); say(b.c, B); yield 3; b.do('listen'); a.do('talk', 2); say(a.c, C); yield 3; b.do('talk', 0); say(b.c, D); yield 3; a.do('facepalm'); yield 2; if (chance(0.45)) { a.stop(); const d = [b.c.x - a.c.x, b.c.z - a.c.z]; G.hurt.flinch(b.c, 'body', d[0], d[1], 0.8); say(a.c, 'Unbelievable.'); yield 1.2; }
    a.stop(); b.stop(); yield 0.5;
  },
  // ---------------------------------------------------------------- a sidewalk, some moves, a few people
  *dancer(ev) {
    if (U.uRain.value > 0.25) return false; const K = kerb(34, 110, 1); if (!K) return false; const [x, z] = K.at(0, K.w + 2.25); ev.x = x; ev.z = z; const a = ev.person(x, z, Math.atan2(-K.dz, K.dx) + Math.PI), st = (Math.random() * 4) | 0; a.do('dance', st); const W = []; a.face = [K.at(0, K.w)[0], K.at(0, K.w)[1]];
    for (let i = 0; i < 4; i++) { const q = (i - 1.5) * 0.95, w = ev.person(...K.at(q + rand(-0.15, 0.15), K.w + 0.55 + Math.abs(q) * 0.22), 0); w.face = a.c; w.do(pick(['listen', 'celebrate', 'listen', 'listen'])); W.push(w); if (i === 2) { w.stop(); w.c.phoneOut = true; } } yield audience(ev, 32, 40);
    for (let i = 0; i < 6; i++) { a.do('dance', (st + i) % 4); const w = pick(W); if (!w.c.phoneOut) w.do(i % 2 ? 'celebrate' : 'listen'); if (i === 1) say(w.c, ['Okay, that was good!', 'Go on! One more!', 'How do you even do that?']); yield rand(6, 9); }
    a.do('wave', 0); say(a.c, ['Thank you! Same place tomorrow!', 'You\'ve been great!']); for (const w of W) w.do('celebrate'); yield 2.6;
  },
};
// both get back in and go
function* away(ev, L) {
  const W = L.map(([a, v]) => a.go(1.5, standAt(v, -1))); ev.smoke = null; yield () => W.every((w) => w()); const B = L.map(([a, v]) => a.board(v, -1, false)); yield () => B.every((w) => w()); yield 0.6;
  for (const [a, v] of L) { ev.drive(a.c, v); yield 1.6; }
}
// foot down, red lights or not
function flight(ev, c, v) { const b = ev.drive(c, v, 999); b.trail = [{ e: b.edge, fwd: b.fwd, lane: b.lane }]; b.rush = 1.12; b.cruise = 17; v.touched = true; return b; }
// and the police behind them
function cops(ev, lead, at) {
  if (!at) { const v = lead.v, e = lead.trail[0].e, f = lead.trail[0].fwd, q = laneLine(e, f, 0), on = (v.x - q.sx) * q.dx + (v.z - q.sz) * q.dz; for (const k of [60, 80, 45, 110, 30]) { const s = on - k, x = q.sx + q.dx * s, z = q.sz + q.dz * s; if (s < 3 || s > e.len || G.vehicles.near(x, z, 7, near).length || dist2(x, z, G.player.x, G.player.z) < 24 * 24) continue; at = [x, z, Math.atan2(q.dx, q.dz), e, f, s]; break; } if (!at) return null; }
  const [x, z, yaw, e, fwd, s] = at, v = G.vehicles.spawn('police', x, z, yaw), c = G.police.makeCop('cop', x, z); c.vehicle = v; v.driver = c; v.siren = true; v.traffic = true; v.touched = true; const b = c.brain = v.brain = new TailBrain(c, v, e, fwd, s, lead); b.rush = 1.16; b.cruise = 18; v.vx = Math.sin(yaw) * 14; v.vz = Math.cos(yaw) * 14; G.npc.add(c); return v;
}

const ODDS = [['crash', 5], ['arrest', 4], ['snatch', 4], ['robbery', 3], ['chase', 4], ['ticket', 3], ['breakdown', 3], ['argue', 3], ['dancer', 3]];

export class StreetLife {
  constructor() { this.now = []; this.next = 22; this.last = []; this.count = {}; bus.on('gunshot', (s, x, z, w, quiet) => { const r = quiet ? 12 : 45; for (const e of this.now) if (dist2(e.x, e.z, x, z) < r * r) { e.broke = true; e.fright = e.fright || [x, z, 9]; } }); }
  // nothing of this while something bigger is going on
  quiet() {
    const P = G.player, c = P.char; return P.state !== 'alive' || P.interior || c.y > 45 || c.x > 4400 || c.swimming || G.police.stars > 0 || (G.missions && G.missions.active) || (G.heists && G.heists.job) || G.police.heistLock() || (G.cutscene && G.cutscene.active) || (G.races && (G.races.active || G.races.race)) || (G.airRaces && G.airRaces.active) || (G.studio && G.studio.on) || (G.net && G.net.ultraClient) || G.map.nearAurelia(c.x, c.z, 60);
  }
  start(kind) {
    const ev = new Event(kind); ev.gen = PLAYS[kind].call(this, ev); const r = ev.gen.next(); if (r.done && r.value === false) { ev.over(); return null; }
    ev.wait = r.value; ev.t0 = 0; this.count[kind] = (this.count[kind] || 0) + 1; this.now.push(ev); return ev;
  }
  update(dt) {
    const k = G.quality.events === undefined ? 1 : G.quality.events, quiet = this.quiet();
    for (let i = this.now.length - 1; i >= 0; i--) if (!this.step(this.now[i], dt, quiet)) this.now.splice(i, 1);
    if (quiet || k < 0.05) { this.next = Math.max(this.next, 12); return; }
    if ((this.next -= dt) > 0 || this.now.length >= (k > 2.2 ? 3 : k > 1.3 ? 2 : 1)) return;
    // one of them, not the same as last time
    const O = ODDS.filter((o) => !this.last.includes(o[0])); let r = Math.random() * O.reduce((s, o) => s + o[1], 0), kind = O[0][0]; for (const [n, w] of O) if ((r -= w) <= 0) { kind = n; break; }
    if (this.start(kind)) { this.last.push(kind); if (this.last.length > 3) this.last.shift(); this.next = rand(32, 70) / k; } else this.next = 2.5;
  }
  step(ev, dt, quiet) {
    ev.t += dt; const P = G.player, far = dist2(ev.x, ev.z, P.x, P.z) > 210 * 210 && ev.x; if (ev.smoke && !ev.smoke.removed) ev.puff(ev.smoke, dt);
    if (ev.cast.some((c) => c.dead || c.removed && c.brain instanceof Act || c.hz && c.hz.shock > 0 && c.brain instanceof Act) || ev.cars.some((v) => v.destroyed || v === P.vehicle || v.driver && v.driver.isPlayer)) ev.broke = true;
    if (ev.broke || far || ev.t > 170 || (quiet && !ev.seen && P.interior) || (G.police.stars > 0 && ev.cast.some((c) => c.isCop && c.brain instanceof Act))) { ev.over(ev.broke ? ev.fright || [P.x, P.z, 8] : null); return false; }
    const w = ev.wait; if (typeof w === 'number') { if ((ev.wait = w - dt) > 0) return true; } else if (w && !w()) return true;
    let r; try { r = ev.gen.next(); } catch (e) { console.error(e); ev.over(); return false; }
    if (r.done) { ev.over(); return false; } ev.wait = r.value === undefined ? 0.01 : r.value; return true;
  }
}
