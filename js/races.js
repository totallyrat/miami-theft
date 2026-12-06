// Street racing. The "Miami Race" group chat drops a pin when a race is about to be held: you have 5 minutes
// to get there in a Race Eligible car. Barricades close the side streets, chevron boards and a floating arrow
// show where to turn, and the minimap only shows the next checkpoint (no GPS). Opponents are AI drivers in
// Race Eligible cars tuned to roughly your car's performance index.
// Bike Races are their own thing: a separate "Miami Bike Race" chat on its own schedule, their own routes, any
// bike can enter (never against cars), and the riders are matched to your bike's PI.
import * as THREE from './three.js';
import { G, bus, clamp, dist, angDiff, rand, pick, fmtMoney, escapeHtml } from './game.js';
import { GeoBuilder, F } from './models.js';
import { MAT } from './render.js';
import { Character, randomPedLook } from './characters.js';
import { specFor, upgradesFor, isRaceEligible, RACE_CARS, piClass } from './tuning.js';
import { text } from './archi.js';
import { VEH } from './vehicles.js';

const RACES = [
  { id: 'biscayne', name: 'Biscayne Blitz', type: 'sprint', pts: [[110, -660], [110, 330], [-160, 330], [-160, 660]] },
  { id: 'causeway', name: 'MacArthur Causeway Run', type: 'sprint', pts: [[-270, 0], [110, 0], [110, 150], [700, 150], [700, 330], [1000, 330], [1000, 660]] },
  { id: 'havana', name: 'Calle Ocho Circuit', type: 'circuit', laps: 2, pts: [[-820, 330], [-820, 550], [-490, 550], [-490, 330]] },
  { id: 'downtown', name: 'Downtown Grand Prix', type: 'circuit', laps: 2, pts: [[-270, -220], [110, -220], [110, 110], [-270, 110]] },
  { id: 'ocean', name: 'Ocean Drive Loop', type: 'circuit', laps: 2, pts: [[800, -330], [1000, -330], [1000, 330], [800, 330]] },
  { id: 'wynwood', name: 'Wynwood Warehouse Dash', type: 'sprint', pts: [[-1040, -770], [-380, -770], [-380, -550], [110, -550], [110, -880]] },
];
const rev = (pts) => pts.slice().reverse();
// bike routes: the same closed-off streets run the other way, circuits get an extra lap
const BIKE_RACES = [
  { id: 'b_biscayne', name: 'Biscayne Wheelie Run', type: 'sprint', pts: rev(RACES[0].pts) },
  { id: 'b_causeway', name: 'Causeway Moto Sprint', type: 'sprint', pts: rev(RACES[1].pts) },
  { id: 'b_havana', name: 'Little Havana Twisties', type: 'circuit', laps: 3, pts: rev(RACES[2].pts) },
  { id: 'b_downtown', name: 'Downtown Moto GP', type: 'circuit', laps: 3, pts: rev(RACES[3].pts) },
  { id: 'b_ocean', name: 'Ocean Drive Night Ride', type: 'circuit', laps: 3, pts: rev(RACES[4].pts) },
  { id: 'b_wynwood', name: 'Wynwood Alley Cat', type: 'sprint', pts: rev(RACES[5].pts) },
];
const CREW = [['Dani', '🏎️'], ['Kenji', '🔥'], ['Marisol', '💜'], ['Tito', '🦈'], ['Rook', '⚡'], ['Vee', '🌴'], ['Benny', '🐊']];
const BIKE_CREW = [['Nico', '🏍️'], ['Shay', '💨'], ['Paz', '🌶️'], ['Moto Mo', '🛞'], ['Jade', '🐍'], ['Ricky Wheelz', '🤸'], ['Lula', '🌙']];
const KINDS = {
  car: { thread: 'race', crew: CREW, races: RACES, icon: '🏁', label: 'Race', what: 'Race Eligible cars only',
    hype: ['I\'m in 🔥', 'Bringing the new turbo 😈', 'Don\'t be late this time', 'Last one there buys the cafecitos ☕', 'Pull up!'] },
  bike: { thread: 'bikerace', crew: BIKE_CREW, races: BIKE_RACES, icon: '🏍️', label: 'Bike race', what: 'any bike, no cars',
    hype: ['I\'m in 🏍️', 'Fresh slicks on the Ninjette 😈', 'Wheelies on the straights or it doesn\'t count', 'Last one there buys the cafecitos ☕', 'BMX gang let\'s gooo 🚲'] },
};
// bikes the AI riders pick from (every bike but the police one)
let BIKE_TYPES = null;
const bikeTypes = () => BIKE_TYPES || (BIKE_TYPES = Object.keys(VEH).filter((k) => VEH[k].kind === 'bike' && !VEH[k].police));
const WINDOW = 300;            // seconds to get to the start after the pin drops
const RING = 12;               // start circle radius: stop inside it for HOLD seconds to join
const HOLD = 5;
const AI_N = 5;

export function fmtTime(t) { const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s < 10 ? '0' : ''}${s.toFixed(1)}`; }

// --------------------------------------------------------------- route: node path + a racing line with rounded corners
function buildRoute(def) {
  const m = G.map;
  const ids = [];
  const pts0 = def.type === 'circuit' ? [...def.pts, def.pts[0]] : def.pts;
  for (let i = 0; i < pts0.length - 1; i++) {
    const a = m.nearestNode(pts0[i][0], pts0[i][1]), b = m.nearestNode(pts0[i + 1][0], pts0[i + 1][1]);
    const p = m.findPath(a, b, true);
    if (!p) return null;
    for (const id of p) if (ids[ids.length - 1] !== id) ids.push(id);
  }
  const lap = ids.slice();                     // one lap (a circuit ends where it starts)
  let all = lap;
  if (def.type === 'circuit') { all = []; for (let l = 0; l < def.laps; l++) for (let i = l ? 1 : 0; i < lap.length; i++) all.push(lap[i]); }
  const N = all.map((id) => m.nodes[id]);
  // racing line: straight along the streets, a curve through every intersection you turn at
  const P = [{ x: N[0].x, z: N[0].z }], corners = [];
  for (let i = 1; i < N.length - 1; i++) {
    const A = N[i - 1], B = N[i], C = N[i + 1];
    const l1 = Math.hypot(B.x - A.x, B.z - A.z), l2 = Math.hypot(C.x - B.x, C.z - B.z);
    const d1 = [(B.x - A.x) / l1, (B.z - A.z) / l1], d2 = [(C.x - B.x) / l2, (C.z - B.z) / l2];
    const th = angDiff(Math.atan2(d2[0], d2[1]), Math.atan2(d1[0], d1[1]));
    if (Math.abs(th) < 0.2) { P.push({ x: B.x, z: B.z }); continue; }
    const rc = Math.min((B.size || 9) + 1.5, l1 * 0.45, l2 * 0.45);
    const s0 = [B.x - d1[0] * rc, B.z - d1[1] * rc], e0 = [B.x + d2[0] * rc, B.z + d2[1] * rc];
    corners.push({ k: P.length, th, R: rc / Math.max(0.2, Math.tan(Math.abs(th) / 2)), node: i });
    for (let k = 0; k <= 8; k++) { const t = k / 8, u = 1 - t; P.push({ x: u * u * s0[0] + 2 * u * t * B.x + t * t * e0[0], z: u * u * s0[1] + 2 * u * t * B.z + t * t * e0[1] }); }
  }
  P.push({ x: N[N.length - 1].x, z: N[N.length - 1].z });
  const S = [0];
  for (let i = 1; i < P.length; i++) S.push(S[i - 1] + Math.hypot(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z));
  for (const c of corners) c.s = S[c.k];
  const len = S[S.length - 1];
  const seg = (s) => { let lo = 1, hi = S.length - 1; while (lo < hi) { const md = (lo + hi) >> 1; if (S[md] < s) lo = md + 1; else hi = md; } return lo; };
  const at = (s, off = 0) => {
    s = clamp(s, 0, len);
    const i = seg(s), A = P[i - 1], B = P[i], L = S[i] - S[i - 1] || 1, t = (s - S[i - 1]) / L;
    const dx = (B.x - A.x) / L, dz = (B.z - A.z) / L;
    return { x: A.x + (B.x - A.x) * t - dz * off, z: A.z + (B.z - A.z) * t + dx * off, dx, dz, i };
  };
  // arc length of the closest point, searching around a hint (so a circuit's laps don't get mixed up)
  const project = (x, z, hint = 0) => {
    let best = hint, bd = 1e18;
    const i0 = seg(clamp(hint, 0, len));
    for (let i = Math.max(1, i0 - 6); i < Math.min(P.length, i0 + 14); i++) {
      const A = P[i - 1], B = P[i], vx = B.x - A.x, vz = B.z - A.z, L2 = vx * vx + vz * vz || 1;
      const t = clamp(((x - A.x) * vx + (z - A.z) * vz) / L2, 0, 1);
      const d = (A.x + vx * t - x) ** 2 + (A.z + vz * t - z) ** 2;
      if (d < bd) { bd = d; best = S[i - 1] + Math.sqrt(L2) * t; }
    }
    return { s: best, d: Math.sqrt(bd) };
  };
  const projectAll = (x, z) => {
    let bd = 1e18;
    for (let i = 1; i < P.length; i++) {
      const A = P[i - 1], B = P[i], vx = B.x - A.x, vz = B.z - A.z, L2 = vx * vx + vz * vz || 1;
      const t = clamp(((x - A.x) * vx + (z - A.z) * vz) / L2, 0, 1);
      bd = Math.min(bd, (A.x + vx * t - x) ** 2 + (A.z + vz * t - z) ** 2);
    }
    return Math.sqrt(bd);
  };
  // turn angle at each node (arrows) + where each node sits on the racing line (checkpoints)
  const turn = N.map((n, i) => (i === 0 || i === N.length - 1) ? 0 : angDiff(Math.atan2(N[i + 1].x - n.x, N[i + 1].z - n.z), Math.atan2(n.x - N[i - 1].x, n.z - N[i - 1].z)));
  const nodeS = [0];
  for (let i = 1; i < N.length; i++) nodeS.push(project(N[i].x, N[i].z, nodeS[i - 1]).s);
  return { def, lapIds: lap, ids: all, N, P, S, len, at, project, projectAll, turn, corners, nodeS, laps: def.type === 'circuit' ? def.laps : 1 };
}

// --------------------------------------------------------------- AI driver
class RaceBrain {
  constructor(mgr, v, char, off, skill) {
    this.mgr = mgr; this.v = v; this.char = char; this.off = off; this.skill = skill;
    this.s = mgr.race.route.project(v.x, v.z, 0).s; this.stuck = 0; this.rev = 0; this.done = false; this.time = 0;
  }
  update(dt) {
    const v = this.v, M = this.mgr, R = M.race;
    if (!R || v.destroyed) return;
    if (v.driver !== this.char) { if (v.kind === 'bike') this.remount(dt); return; }
    const route = R.route, c = v.ctrl;
    c.handbrake = false;
    if (M.state !== 'racing' || this.done) { c.throttle = this.done && v.speed > 1 ? -0.6 : 0; c.steer = 0; c.handbrake = !this.done; return; }
    this.time += dt;
    const sp = v.speed, spec = v.spec;
    this.s = route.project(v.x, v.z, this.s).s;
    if (this.s >= route.len - 6) { this.done = true; M.finish(this, this.time); return; }
    // steer at a point ahead on our line
    const look = Math.min(20, 6 + Math.max(0, sp) * 0.35);
    const tp = route.at(this.s + look, this.off);
    const want = Math.atan2(tp.x - v.x, tp.z - v.z);
    // speed: corners ahead set the limit (brake in time), straights are flat out
    let target = spec.vmax * this.skill;
    // (a bike's spec has its braking in m/s^2 and its cornering from the lean limit: see vehicles.js)
    const brake = (spec.bike ? spec.brake : spec.brake * 9.81) * 0.7, lat = spec.bike ? 15.5 * spec.gripMul : spec.grip * 9.81;
    for (const cn of route.corners) {
      const dS = cn.s - this.s;
      if (dS < -cn.R * 1.6) continue;
      if (dS > 260) break;
      // the inside of the turn is tighter than the middle of the road
      const side = Math.sign(cn.th) * this.off;
      const R = Math.max(5, cn.R + side * 0.9);
      const vc = Math.sqrt(lat * R) * (0.8 + 0.12 * this.skill);
      target = Math.min(target, Math.sqrt(vc * vc + 2 * brake * Math.max(0, dS - 3)));
    }
    // keep it close: a little rubber band towards the player
    const ps = R.player.s;
    if (!R.player.done) target *= clamp(1 + (ps - this.s) * 0.0006, 0.9, 1.08);
    // unstick: reverse out of walls, respawn if hopeless (and nobody is looking)
    if (Math.abs(sp) < 1.2) this.stuck += dt; else this.stuck = Math.max(0, this.stuck - dt * 2);
    if (this.rev > 0) {
      this.rev -= dt; c.throttle = -1; c.steer = clamp(angDiff(want, v.yaw) * 2, -1, 1); return;
    }
    if (this.stuck > 2.2) { this.rev = 1.3; this.stuck = 0; this.fails = (this.fails || 0) + 1; }
    if (this.fails > 3 && dist(v.x, v.z, G.player.char.x, G.player.char.z) > 45) {
      const p = route.at(this.s + 5, this.off);
      v.x = p.x; v.z = p.z; v.yaw = Math.atan2(p.dx, p.dz); v.vx = v.vz = 0; v.speed = 0; v.yawRate = 0; this.fails = 0;
    }
    c.steer = clamp(-angDiff(want, v.yaw) * 2.6, -1, 1);
    const err = target - sp;
    c.throttle = err > 1 ? 1 : err < -2 ? -1 : 0.25;
  }
  // a rider who came off: lie there for a moment, get up, pick the bike up back on the course, carry on
  remount(dt) {
    const v = this.v, ch = this.char, M = this.mgr, R = M.race;
    if (ch.dead || v.driver || M.state !== 'racing' || this.done) return; // (somebody else took the bike: out of the race)
    if (ch.pose.state === 'ragdoll') { ch.knockT -= dt; ch.physics(dt, 0, 0, 3); if (ch.knockT <= 0) { ch.pose.state = 'stand'; ch.pose.fall = 0; } }
    this.time += dt;
    this.downT = (this.downT || 0) + dt;
    if (this.downT < 3.5 || ch.pose.state === 'ragdoll') return;
    const route = R.route, s = Math.max(0, route.project(v.x, v.z, this.s).s - 4), p = route.at(s, this.off);
    v.x = p.x; v.z = p.z; v.y = G.map.groundY(p.x, p.z); v.yaw = Math.atan2(p.dx, p.dz);
    v.vx = v.vz = v.vy = 0; v.speed = 0; v.yawRate = 0; v.fallen = 0; v.roll = 0; v.wheelie = 0; v.wv = 0;
    v.driver = ch; ch.vehicle = v; ch.hidden = false; ch.knockT = 0;
    this.s = s; this.downT = 0; this.stuck = 0; this.rev = 0;
  }
}

// --------------------------------------------------------------- the race manager
// Pins: the scheduled Miami Race + Miami Bike Race (each on its own fixed schedule, so the Race app can show a
// countdown and the next few start times) and races hosted in a Race group (groups.js). Several pins can be up at
// once; you can be in one race at a time.
const SCHED_N = 4;               // upcoming start times kept per kind
const GAP = [330, 520];          // seconds between scheduled races of one kind
export const HOST_WINDOW = 300;         // a hosted race starts by itself after this (or when the host taps Start)
const RING_COL = { car: 0xffd23f, bike: 0xffb020, hosted: 0x29f0ff };
export const ALL_ROUTES = [...RACES.map((d) => ({ ...d, kind: 'car' })), ...BIKE_RACES.map((d) => ({ ...d, kind: 'bike' }))];
export const routeLen = (def) => (def.type === 'circuit' ? `${def.laps} laps` : 'sprint');
const emptyStats = () => ({ n: 0, wins: 0, podiums: 0, dnf: 0, won: 0, best: {} });

export class Races {
  constructor(scene) {
    this.scene = scene;
    this.state = 'idle';             // the race you're in: idle | grid | racing | done
    this.clock = 0;                  // seconds of play this session: the schedule runs on it
    this.sched = { car: [], bike: [] };
    this.sched.car.push(100); this.sched.bike.push(220); // the first ones shortly after you start playing
    for (const k of ['car', 'bike']) while (this.sched[k].length < SCHED_N) this.pushSlot(k);
    this.events = new Map();         // key -> pin ('car', 'bike', 'h:<race id>')
    this.race = null;
    this.lined = null;               // lined up for a hosted race, waiting for the host: { key }
    this.last = { car: null, bike: null };
    G.phone.ensureThread('race', 'Miami Race', '🏁', '#ff4d4d');
    G.phone.ensureThread('bikerace', 'Miami Bike Race', '🏍️', '#ffb020');
    this.hud = document.createElement('div'); this.hud.id = 'racehud'; this.hud.style.display = 'none';
    document.getElementById('hud').appendChild(this.hud);
    // marker for the next checkpoint (gate + floating arrow), rebuilt per race
    this.gate = this.makeGate(); this.gate.visible = false; scene.add(this.gate);
    this.arrow = this.makeArrow(); this.arrow.visible = false; scene.add(this.arrow);
    this.hold = 0; this.holdKey = null;
    const d = G.save.data;
    if (!d.raceStats) { // (saves from before the Race app only counted races + wins)
      d.raceStats = { car: emptyStats(), bike: emptyStats(), group: emptyStats() };
      const S = d.stats, C = d.raceStats.car, B = d.raceStats.bike;
      C.n = S.races || 0; C.wins = C.podiums = S.raceWins || 0;
      B.n = S.bikeRaces || 0; B.wins = B.podiums = S.bikeRaceWins || 0;
    }
    for (const k of ['car', 'bike', 'group']) d.raceStats[k] = Object.assign(emptyStats(), d.raceStats[k] || {});
  }
  pushSlot(kind) { const s = this.sched[kind]; s.push((s.length ? s[s.length - 1] : this.clock) + rand(GAP[0], GAP[1])); }
  // for the Race app: seconds to the next scheduled race, the next few start times, the live pin (if one is up)
  nextIn(kind) { return Math.max(0, this.sched[kind][0] - this.clock); }
  schedule(kind) { return this.sched[kind].map((at) => { const s = Math.max(0, at - this.clock); return { in: s, hour: (G.R.hour + s * G.R.daySpeed) % 24 }; }); }
  live(kind) { return this.events.get(kind) || null; }
  stats(kind) { return G.save.data.raceStats[kind]; }

  // the start circle: a chequered ring on the road and a glowing wall you can see from blocks away
  makeRing(color) {
    const g = new THREE.Group();
    const b = new GeoBuilder(), N = 48;
    for (let i = 0; i < N; i++) {
      const a0 = i / N * Math.PI * 2, a1 = (i + 1) / N * Math.PI * 2, col = i % 2 ? 0x111111 : 0xffffff;
      const P = (a, r) => [Math.sin(a) * r, 0.2, Math.cos(a) * r];
      b.quad(P(a0, RING - 0.9), P(a1, RING - 0.9), P(a1, RING), P(a0, RING), col, F.EMIT);
      b.quad(P(a0, RING - 0.9), P(a0, RING), P(a1, RING), P(a1, RING - 0.9), col, F.EMIT);
    }
    g.add(new THREE.Mesh(b.build(), MAT.lite));
    const w = new GeoBuilder();
    w.cyl(0, 0, 0, RING, 4, 40, 0xffffff, 255, 'y', RING, false);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
    const wall = new THREE.Mesh(w.build(), mat);
    wall.renderOrder = 5;
    g.add(wall);
    return { group: g, wall, mat, color };
  }
  get active() { return !!this.race && (this.state === 'grid' || this.state === 'racing'); }
  // the race's edges: traffic doesn't spawn on them
  blocks(e) { return !!(this.race && this.race.edgeSet.has(e.id)); }
  say(kind, from, text, link) { const K = KINDS[kind], m = K.crew.find((c) => c[0] === from); G.phone.message(K.thread, (m ? m[1] + ' ' : '') + text, link, from); }
  // every pin on the map (the minimap draws them)
  pins() { return [...this.events.values()].map((e) => ({ x: e.x, z: e.z, icon: e.icon, name: e.def.name, t: e.t })); }

  // ---------------------------------------------- pins
  // a pin for a route: the start circle sits a little way down the first street
  makeEvent(key, def, kind, t, hosted = null) {
    const route = buildRoute(def);
    if (!route) return null;
    const n0 = route.N[0], n1 = route.N[1];
    const L = Math.hypot(n1.x - n0.x, n1.z - n0.z), dx = (n1.x - n0.x) / L, dz = (n1.z - n0.z) / L;
    const sx = n0.x + dx * ((n0.size || 9) + 18), sz = n0.z + dz * ((n0.size || 9) + 18);
    const ring = this.makeRing(hosted ? RING_COL.hosted : RING_COL[kind]);
    ring.group.position.set(sx, 0, sz); ring.group.visible = true; this.scene.add(ring.group);
    const e = { key, def, route, x: sx, z: sz, dx, dz, t, kind, icon: hosted ? '🏆' : KINDS[kind].icon, ring, hosted };
    this.removeEvent(key);
    this.events.set(key, e);
    return e;
  }
  removeEvent(key) {
    const e = this.events.get(key);
    if (!e) return;
    this.scene.remove(e.ring.group);
    e.ring.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    e.ring.mat.dispose();
    this.events.delete(key);
    if (this.holdKey === key) { this.hold = 0; this.holdKey = null; }
    if (this.lined && this.lined.key === key) this.unline(false);
  }
  announce(kind = 'car') {
    const K = KINDS[kind];
    const def = pick(K.races.filter((r) => r.id !== this.last[kind]));
    const e = this.makeEvent(kind, def, kind, WINDOW);
    if (!e) return;
    this.last[kind] = def.id;
    const host = pick(K.crew)[0];
    const len = def.type === 'circuit' ? `${def.laps} laps` : `${(e.route.len / 1000).toFixed(1)} km sprint`;
    this.say(kind, host, `${K.label} tonight: ${def.name} (${len}). Pin's on the map: stop inside the circle for 5 seconds to line up. We go in 5 minutes, ${K.what}.`, { x: Math.round(e.x), z: Math.round(e.z), label: K.icon + ' ' + def.name });
    setTimeout(() => this.events.get(kind) === e && this.say(kind, pick(K.crew.filter((c) => c[0] !== host))[0], pick(K.hype)), 2500);
  }
  missed(e) {
    this.removeEvent(e.key);
    this.say(e.kind, pick(KINDS[e.kind].crew)[0], pick([`No-show? We started without you ${KINDS[e.kind].icon}`, 'Race is on, you missed it. Next time 👀', 'Too slow to even make it to the start 😂']));
  }
  // why you can't line up for this pin right now (null = you can)
  whyNot(e, v) {
    const bikeRace = e.kind === 'bike';
    if (this.race) return 'You\'re already in a race';
    if (!v) return bikeRace ? 'Get on a bike to race' : 'Get in a Race Eligible car to race';
    if (bikeRace && v.kind !== 'bike') return 'Bike Race: bikes only (any bike)';
    if (!bikeRace && v.kind === 'bike') return e.hosted ? 'This one\'s for cars' : 'Bikes race in Bike Races (watch the Miami Bike Race chat)';
    if (!bikeRace && (v.kind !== 'car' || !isRaceEligible(v.type))) return `The ${v.def.name} isn't Race Eligible (see the Vehicle Info app)`;
    if (G.police.stars > 0) return 'Lose the cops first';
    if (G.missions && G.missions.active) return 'Finish your job first';
    if (e.hosted && G.groups && !G.groups.isMember(e.hosted.gid)) return 'Members of the group only';
    return null;
  }

  // ---------------------------------------------- per frame
  update(dt) {
    const P = G.player, pc = P.char, v = pc.vehicle;
    this.clock += dt;
    // the schedule: a pin drops at every start time (whatever you're doing: you just get the message)
    for (const kind of ['car', 'bike']) {
      const s = this.sched[kind];
      if (s[0] > this.clock) continue;
      s.shift(); this.pushSlot(kind);
      if (!this.events.has(kind)) this.announce(kind);
    }
    // pins: time running out, the start circle you're in, the join hold
    const px = v ? v.x : pc.x, pz = v ? v.z : pc.z;
    let near = null, nd = 1e9;
    for (const e of [...this.events.values()]) {
      e.t -= dt;
      if (e.hosted) { if (e.t <= 0 && e.hosted.mine) { G.groups.hostStart(e); continue; } if (e.t < -40) { this.removeEvent(e.key); G.ui.toast(`🏆 ${e.hosted.hostName} never started ${e.def.name}`); continue; } }
      else if (e.t <= 0) { this.missed(e); continue; }
      const d = dist(px, pz, e.x, e.z);
      if (d < nd) { nd = d; near = e; }
      const pulse = 0.22 + 0.12 * Math.sin(G.t * 4);
      e.ring.mat.opacity = pulse; e.ring.mat.color.setHex(e.ring.color); e.ring.wall.scale.y = 1;
    }
    if (this.lined) { this.updateLined(dt, v); }
    else if (!this.race && near) {
      const e = near, inside = nd < RING, why = inside ? this.whyNot(e, v) : null;
      const still = inside && !why && Math.abs(v.speed) < 1.2;
      if (this.holdKey !== e.key) { this.hold = 0; this.holdKey = e.key; }
      this.hold = still ? this.hold + dt : 0;
      if (inside) {
        e.ring.mat.opacity = still ? 0.45 : e.ring.mat.opacity;
        e.ring.mat.color.setHex(still ? 0x3dff8b : why ? 0xff4d4d : e.ring.color);
        e.ring.wall.scale.y = 1 + (still ? this.hold / HOLD : 0) * 1.5;
      }
      const m = Math.max(0, e.t), clock = `${Math.floor(m / 60)}:${String(Math.floor(m % 60)).padStart(2, '0')}`;
      const verb = e.hosted ? 'line up for' : 'join';
      if (inside) {
        this.hud.style.display = 'block';
        this.hud.innerHTML = why ? `<div class="rh-join bad">${e.icon} ${escapeHtml(why)}</div>`
          : still ? `<div class="rh-join">${e.icon} ${e.hosted ? 'Lining up for' : ''} ${escapeHtml(e.def.name)} ${e.hosted ? 'in' : 'starts in'} <b>${Math.ceil(HOLD - this.hold)}</b><span class="rh-bar"><i style="width:${Math.round(this.hold / HOLD * 100)}%"></i></span></div>`
          : `<div class="rh-join">${e.icon} Stop inside the circle to ${verb} <b>${escapeHtml(e.def.name)}</b></div>`;
      } else if (nd < 220) {
        this.hud.style.display = 'block';
        this.hud.innerHTML = `<div class="rh-join">${e.icon} ${escapeHtml(e.def.name)}${e.hosted ? ` (${escapeHtml(e.hosted.hostName)})` : ''} · ${Math.round(nd)} m · <b>${clock}</b> left</div>`;
      } else this.hud.style.display = 'none';
      if (this.hold >= HOLD) {
        this.hold = 0;
        if (e.hosted) this.lineUp(e, v); else this.join(e);
      }
    } else if (!this.race) this.hud.style.display = 'none';
    const R = this.race;
    if (!R) return;
    R.t += dt;
    if (this.state === 'grid') {
      const left = 4.5 - R.t;
      const n = Math.ceil(left);
      if (n !== R.count && n <= 3 && n >= 1) { R.count = n; G.ui.bigText(String(n), '#ffd23f'); bus.emit('sound', 'ping'); }
      if (left <= 0) {
        this.state = 'racing'; R.t = 0; G.ui.bigText('GO!', '#3dff8b'); bus.emit('sound', 'cash');
        for (const r of R.racers) r.v.frozen = false;
        if (R.player.v) R.player.v.frozen = false;
      }
    }
    if (this.state === 'racing') {
      this.updatePlayer(dt);
      // racing friends: tell the others where you are, twice a second
      if (R.hosted && this.race === R && !R.player.done && (R.progT = (R.progT || 0) - dt) <= 0) { R.progT = 0.5; G.groups.raceSend(R, { op: 'rprog', s: Math.round(R.player.s) }); }
    }
    if (this.state === 'done') { R.doneT += dt; if (R.doneT > 7) this.cleanup(); }
    this.updateMarkers();
    this.updateHud();
  }

  // ---------------------------------------------- hosted races: lined up on the start circle, waiting for the host
  lineUp(e, v) {
    this.lined = { key: e.key };
    v.vx = v.vz = 0; v.speed = 0; v.frozen = true;
    G.groups.raceReady(e, true);
    G.ui.toast(`🏆 You're lined up for ${e.def.name}. ${e.hosted.mine ? 'Tap Start in the Race app when everyone\'s here' : `Waiting for ${e.hosted.hostName} to start it`}`, 5000);
  }
  unline(tell = true) {
    const L = this.lined;
    if (!L) return;
    this.lined = null;
    const v = G.player.char.vehicle;
    if (v && !this.race) v.frozen = false;
    const e = this.events.get(L.key);
    if (tell && e) G.groups.raceReady(e, false);
  }
  updateLined(dt, v) {
    const e = this.events.get(this.lined.key);
    if (!e) { this.unline(false); return; }
    if (!v || v.destroyed) { this.unline(true); G.ui.toast('🏆 You left the start line'); this.hud.style.display = 'none'; return; }
    v.frozen = true;
    e.ring.mat.color.setHex(0x3dff8b); e.ring.mat.opacity = 0.45;
    const m = Math.max(0, e.t), n = e.hosted.lined ? e.hosted.lined.length : 1;
    this.hud.style.display = 'block';
    this.hud.innerHTML = `<div class="rh-join">🏆 Lined up: <b>${escapeHtml(e.def.name)}</b> · ${n} on the line · ${e.hosted.mine ? 'tap <b>Start</b> in the Race app' : `waiting for ${escapeHtml(e.hosted.hostName)}`} · starts by itself in <b>${Math.floor(m / 60)}:${String(Math.floor(m % 60)).padStart(2, '0')}</b><br><small>Get out to leave the line</small></div>`;
  }
  // the host said go: everyone on the line gets their grid slot, the countdown starts on every screen
  hostedGo(e, racers) {
    const me = G.groups.myUid(), i = racers.findIndex((r) => r[0] === me);
    const wasLined = this.lined && this.lined.key === e.key;
    this.lined = null;
    if (i < 0 || !wasLined) { this.removeEvent(e.key); return; }
    this.join(e, { slot: i, humans: racers });
  }

  updatePlayer(dt) {
    const R = this.race, me = R.player, pc = G.player.char, v = pc.vehicle;
    if (me.done) return;
    me.time += dt;
    const route = R.route;
    // you have to stay in your race car
    // (off your bike: time to pick yourself up and get back on)
    if (!v || v !== me.v || v.destroyed) { me.away += dt; if (me.away > (R.kind === 'bike' ? 15 : 8) || (me.v && me.v.destroyed)) return this.end('dnf'); }
    else me.away = 0;
    const car = me.v;
    // checkpoints in order: every intersection of the route
    const cp = R.cps[me.cp];
    if (cp && dist(car.x, car.z, cp.x, cp.z) < cp.r) {
      me.cp++;
      if (cp.lap && me.cp < R.cps.length) { me.lap = Math.min(route.laps, me.lap + 1); G.ui.bigText(me.lap === route.laps ? 'FINAL LAP' : `LAP ${me.lap}/${route.laps}`, '#ffd23f'); }
      bus.emit('sound', 'ui');
      if (me.cp >= R.cps.length) { me.done = true; me.finishT = me.time; this.finish(me, me.time); return; }
    }
    // progress along the route, but no further than the next checkpoint you still owe
    const pr = route.project(car.x, car.z, me.s);
    me.s = Math.min(pr.s, R.cps[Math.min(me.cp, R.cps.length - 1)].s + 2);
    me.off = pr.d;
    if (pr.d > 60) { me.lost += dt; if (me.lost > 25) this.end('dnf'); } else me.lost = 0;
  }

  // ---------------------------------------------- join: grid, barricades, opponents
  // opts (hosted races): slot = your grid slot, humans = [[uid, name], ...] everyone racing (no AI when you're not alone)
  join(e, opts = {}) {
    const v = G.player.char.vehicle;
    if (!e || !v) return;
    this.removeEvent(e.key);
    const route = e.route;
    G.minimap.clearRoute();
    const R = this.race = { key: e.key, e, hosted: e.hosted || null, route, def: e.def, kind: e.kind, t: 0, count: 0, racers: [], humans: new Map(), results: [], meshes: [], colliders: [], edgeSet: new Set(), doneT: 0 };
    const bike = e.kind === 'bike';
    const humans = opts.humans || null, me = G.groups ? G.groups.myUid() : null;
    if (humans) for (const [uid, name] of humans) if (uid !== me) R.humans.set(uid, { uid, name, s: 0, done: false, dnf: false, isHuman: true });
    R.player = { v, s: 0, cp: 0, lap: 1, time: 0, done: false, away: 0, lost: 0, isPlayer: true, name: G.save.data.name || 'You' };
    // checkpoints: every node after the start, lap markers at the start/finish node of a circuit
    R.cps = [];
    for (let i = 1; i < route.N.length; i++) {
      const n = route.N[i];
      const lapMark = route.def.type === 'circuit' && route.ids[i] === route.ids[0];
      R.cps.push({ x: n.x, z: n.z, s: route.nodeS[i], r: Math.max(11, (n.size || 9) + 4), lap: lapMark, i });
    }
    // edges of the route (no traffic there) + clear the traffic that's already on it
    for (let i = 1; i < route.ids.length; i++) {
      const a = G.map.nodes[route.ids[i - 1]];
      for (const eid of a.edges) { const ed = G.map.edges[eid]; if ((ed.a === route.ids[i - 1] && ed.b === route.ids[i]) || (ed.b === route.ids[i - 1] && ed.a === route.ids[i])) R.edgeSet.add(eid); }
    }
    for (const o of [...G.vehicles.list]) {
      if (o === v || o.owned || o.keep || o.mission || !(o.traffic || o.parked)) continue;
      if (route.projectAll(o.x, o.z) < 14 || dist(o.x, o.z, e.x, e.z) < 60) { if (o.driver && !o.driver.isPlayer) G.npc.remove(o.driver); G.vehicles.remove(o); }
    }
    this.buildCourse(R);
    // grid: two columns, the player somewhere in the middle
    const slots = [];
    const gap = bike ? 5.5 : 8, lat = bike ? 2.2 : 2.6;
    for (let k = 0; k < Math.max(AI_N + 1, humans ? humans.length : 0); k++) {
      const row = Math.floor(k / 2), side = k % 2 ? -1 : 1;
      slots.push({ x: e.x - e.dx * row * gap - e.dz * side * lat, z: e.z - e.dz * row * gap + e.dx * side * lat });
    }
    const mySlot = opts.slot !== undefined ? opts.slot : 2 + Math.floor(Math.random() * 2);
    const yaw = Math.atan2(e.dx, e.dz);
    const place = (car, s) => {
      car.x = s.x; car.z = s.z; car.yaw = yaw; car.vx = car.vz = car.vy = 0; car.speed = 0; car.yawRate = 0; car.r = 0; car.frozen = true;
      if (car.kind === 'bike') { car.fallen = 0; car.roll = 0; car.wheelie = 0; car.wv = 0; }
    };
    place(v, slots[mySlot]);
    R.player.s = route.project(v.x, v.z, 0).s;
    for (const h of R.humans.values()) h.s = R.player.s;
    // opponents: Race Eligible cars (or bikes) tuned to about your performance index (a hosted race with friends
    // on the line: just you lot, no AI)
    const myPI = v.spec.pi;
    const names = KINDS[e.kind].crew.slice().sort(() => Math.random() - 0.5);
    const n = R.humans.size ? 0 : G.quality && G.quality.name === 'Low' ? 3 : AI_N;
    let k = 0;
    for (let i = 0; i < slots.length && k < n; i++) {
      if (i === mySlot) continue;
      const { type, tune } = this.matchCar(myPI, e.kind);
      const car = G.vehicles.spawn(type, slots[i].x, slots[i].z, yaw);
      car.tune = tune; car.keep = true; car.racer = true;
      place(car, slots[i]);
      const look = randomPedLook();
      const ch = new Character(look.model, car.x, car.z, yaw);
      Object.assign(ch, { paint: look.paint, paint2: look.paint2, skin: look.skin, keep: true, racer: true });
      ch.vehicle = car; car.driver = ch;
      const off = (k % 2 ? -1 : 1) * rand(2.2, 4.2);
      ch.brain = new RaceBrain(this, car, ch, off, rand(0.9, 1.0));
      ch.brain.name = names[k % names.length][0];
      G.npc.add(ch);
      R.racers.push(ch.brain);
      k++;
    }
    this.state = 'grid';
    G.ui.bigText(e.def.name.toUpperCase(), e.hosted ? '#29f0ff' : bike ? '#ffb020' : '#ff4d4d', (e.hosted ? escapeHtml(e.hosted.groupName) + ' · ' : bike ? 'Bike Race · ' : '') + (route.def.type === 'circuit' ? `${route.laps} laps` : 'Sprint'));
    G.ui.toast(`${e.icon} Follow the arrows and the yellow dot on your minimap. No GPS in a race!`, 5000);
  }
  // pick a car (or bike) + upgrades whose PI lands near the target
  matchCar(target, kind = 'car') {
    let best = null;
    const types = kind === 'bike' ? bikeTypes() : Object.keys(RACE_CARS);
    for (let i = 0; i < 60; i++) {
      const type = pick(types), tune = {};
      for (const u of upgradesFor(VEH[type])) tune[u.id] = Math.random() < 0.55 ? Math.floor(Math.random() * u.levels.length) : 0;
      const pi = specFor(VEH[type], tune).pi;
      const d = Math.abs(pi - target + rand(-25, 25));
      if (!best || d < best.d) best = { type, tune, d };
    }
    return best;
  }

  // barricades on every side street, chevron boards at the turns
  buildCourse(R) {
    const m = G.map, route = R.route, b = new GeoBuilder();
    const seen = new Set();
    const last = route.ids.length - 1;
    for (let i = 0; i < route.ids.length; i++) {
      const id = route.ids[i];
      if (seen.has(id)) continue;
      seen.add(id);
      const n = m.nodes[id];
      if (route.def.type === 'sprint' && i === last) continue; // run-off past the finish line
      for (const eid of n.edges) {
        if (R.edgeSet.has(eid)) continue;
        const ed = m.edges[eid], other = ed.a === id ? ed.b : ed.a;
        const on = m.nodes[other];
        const L = Math.hypot(on.x - n.x, on.z - n.z) || 1, dx = (on.x - n.x) / L, dz = (on.z - n.z) / L;
        const dd = (n.size || 9) + 2.5;
        const cx = n.x + dx * dd, cz = n.z + dz * dd;
        this.barricade(b, R, cx, cz, dx, dz, ed.w + 1);
      }
      // chevrons on the outside of a turn, facing the cars coming in
      const ti = route.ids.indexOf(id);
      const th = route.turn[ti];
      if (ti > 0 && ti < route.N.length - 1 && Math.abs(th) > 0.5) {
        const A = route.N[ti - 1];
        const L = Math.hypot(n.x - A.x, n.z - A.z), dx = (n.x - A.x) / L, dz = (n.z - A.z) / L;
        const d = (n.size || 9) + 4.5;
        for (const lat of [-4, 0, 4]) this.chevron(b, n.x + dx * d - dz * lat, n.z + dz * d + dx * lat, dx, dz, th > 0 ? 1 : -1);
      }
    }
    // start / finish banners
    const s0 = route.N[0];
    const e = R.e;
    this.banner(b, e.x + e.dx * 8, e.z + e.dz * 8, e.dx, e.dz, 16, 'START');
    if (route.def.type === 'sprint') { const f = route.N[route.N.length - 1], p = route.N[route.N.length - 2]; const L = Math.hypot(f.x - p.x, f.z - p.z); this.banner(b, f.x, f.z, (f.x - p.x) / L, (f.z - p.z) / L, 18, 'FINISH'); }
    else this.banner(b, s0.x, s0.z, e.dx, e.dz, 18, 'FINISH');
    const mesh = new THREE.Mesh(b.build(), MAT.lite);
    mesh.frustumCulled = false;
    this.scene.add(mesh); R.meshes.push(mesh);
  }
  barricade(b, R, cx, cz, dx, dz, w) {
    // perpendicular to the street: concrete blocks + striped boards + blinkers
    const px = -dz, pz = dx;
    b.push(new THREE.Matrix4().makeTranslation(cx, 0, cz).multiply(new THREE.Matrix4().makeRotationY(Math.atan2(dx, dz))));
    for (let x = -w / 2 + 1; x < w / 2; x += 2.4) {
      b.box(x, 0, 0, 2.2, 0.55, 0.55, 0xc8c4bc);
      for (const s of [-1, 1]) b.box(x + s * 0.9, 0.55, 0, 0.12, 0.6, 0.12, 0xdddddd);
      for (let k = 0; k < 4; k++) b.box(x - 0.825 + k * 0.55, 0.85, -0.07, 0.55, 0.28, 0.06, k % 2 ? 0xffffff : 0xd62828);
      b.box(x, 1.18, 0, 0.18, 0.14, 0.18, 0xffa020, F.EMIT);
    }
    b.pop();
    const hw = w / 2;
    const c = G.city.collider(cx - Math.abs(px) * hw - Math.abs(dx) * 0.4, cz - Math.abs(pz) * hw - Math.abs(dz) * 0.4, cx + Math.abs(px) * hw + Math.abs(dx) * 0.4, cz + Math.abs(pz) * hw + Math.abs(dz) * 0.4, 1.2, 'wall');
    R.colliders.push(c);
  }
  chevron(b, x, z, dx, dz, dir) {
    // a yellow board with black >>> pointing the way, facing the incoming cars
    b.push(new THREE.Matrix4().makeTranslation(x, 0, z).multiply(new THREE.Matrix4().makeRotationY(Math.atan2(-dx, -dz))));
    b.box(0, 0, 0, 0.12, 1.2, 0.12, 0x555555);
    b.box(0, 1.2, 0, 2.6, 1.3, 0.1, 0xffd23f, F.EMIT);
    for (let k = -1; k <= 1; k++) {
      const cx = k * 0.75, s = -dir; // (board faces the cars: their right is our left)
      b.quad([cx - 0.25 * s, 1.35, 0.06], [cx + 0.25 * s, 1.85, 0.06], [cx + 0.25 * s + 0.18 * s, 1.85, 0.06], [cx - 0.25 * s + 0.18 * s, 1.35, 0.06], 0x111111);
      b.quad([cx + 0.25 * s, 1.85, 0.06], [cx - 0.25 * s, 2.35, 0.06], [cx - 0.25 * s + 0.18 * s, 2.35, 0.06], [cx + 0.25 * s + 0.18 * s, 1.85, 0.06], 0x111111);
    }
    b.pop();
  }
  banner(b, x, z, dx, dz, w, word) {
    b.push(new THREE.Matrix4().makeTranslation(x, 0, z).multiply(new THREE.Matrix4().makeRotationY(Math.atan2(-dx, -dz))));
    for (const s of [-1, 1]) b.box(s * w / 2, 0, 0, 0.4, 6, 0.4, 0x222222);
    b.box(0, 5.2, 0, w, 1.4, 0.2, 0x111111);
    for (let k = 0; k < Math.floor(w / 0.7); k++) b.box(-w / 2 + 0.35 + k * 0.7, 5.2 + (k % 2) * 0.7, 0.11, 0.7, 0.7, 0.02, 0xffffff);
    text(b, word, 0, 6.75, 0.12, 0.22, 0xffd23f, F.EMIT);
    b.pop();
    b.push(new THREE.Matrix4().makeTranslation(x, 0, z).multiply(new THREE.Matrix4().makeRotationY(Math.atan2(dx, dz))));
    text(b, word, 0, 6.75, 0.12, 0.22, 0xffd23f, F.EMIT);
    b.pop();
  }
  makeGate() {
    const b = new GeoBuilder();
    for (const s of [-1, 1]) { b.cyl(s * 9, 0, 0, 0.6, 5, 10, 0xff2fa0, F.EMIT); b.cyl(s * 9, 5, 0, 0.9, 0.9, 10, 0xffd23f, F.EMIT, 'y', 0.2); }
    return new THREE.Mesh(b.build(), MAT.lite);
  }
  makeArrow() {
    const b = new GeoBuilder();
    // flat arrow pointing +z, double sided
    const pts = [[-1.2, -2.5], [1.2, -2.5], [1.2, 0.5], [2.6, 0.5], [0, 3.2], [-2.6, 0.5], [-1.2, 0.5]];
    const tri = (a, c, d) => { b.tri([a[0], 0, a[1]], [c[0], 0, c[1]], [d[0], 0, d[1]], 0xffd23f, F.EMIT); b.tri([a[0], 0, a[1]], [d[0], 0, d[1]], [c[0], 0, c[1]], 0xffd23f, F.EMIT); };
    tri(pts[0], pts[1], pts[2]); tri(pts[0], pts[2], pts[6]); tri(pts[3], pts[4], pts[5]);
    const m = new THREE.Mesh(b.build(), MAT.lite);
    return m;
  }
  updateMarkers() {
    const R = this.race;
    if (!R || R.player.done || this.state === 'done') { this.gate.visible = this.arrow.visible = false; return; }
    const cp = R.cps[R.player.cp];
    if (!cp) return;
    const nxt = R.cps[R.player.cp + 1];
    const route = R.route, P0 = route.N[cp.i - 1];
    const dx = cp.x - P0.x, dz = cp.z - P0.z;
    this.gate.visible = true;
    this.gate.position.set(cp.x, 0, cp.z); this.gate.rotation.y = Math.atan2(dx, dz);
    this.gate.scale.setScalar(Math.max(0.8, cp.r / 11));
    this.arrow.visible = true;
    const tx = nxt ? nxt.x : cp.x + dx, tz = nxt ? nxt.z : cp.z + dz;
    this.arrow.position.set(cp.x, 6.5 + Math.sin(G.t * 3) * 0.4, cp.z);
    this.arrow.rotation.set(0, Math.atan2(tx - cp.x, tz - cp.z), 0);
  }

  // ---------------------------------------------- results
  finish(who, time) {
    const R = this.race;
    if (!R || R.results.some((r) => r.who === who)) return;
    R.results.push({ who, time, name: who.isPlayer ? 'You' : who.name });
    if (who.isPlayer) this.end('finished');
  }
  // a friend in the same hosted race crossed the line (time) or dropped out (null)
  remoteResult(raceId, uid, time, s) {
    const R = this.race;
    if (!R || !R.hosted || R.hosted.rid !== raceId) return;
    const h = R.humans.get(uid);
    if (!h) return;
    if (s !== undefined && !h.done) h.s = Math.max(h.s, s);
    if (time === undefined) return;
    h.done = true;
    if (time === null) h.dnf = true; else if (!R.results.some((r) => r.who === h)) R.results.push({ who: h, time, name: h.name });
  }
  standings() {
    const R = this.race;
    const all = [R.player, ...R.racers, ...R.humans.values()];
    const done = R.results.map((r) => r.who);
    const rest = all.filter((a) => !done.includes(a) && !a.dnf).sort((a, b) => b.s - a.s);
    return [...done, ...rest, ...all.filter((a) => a.dnf)];
  }
  end(how) {
    const R = this.race;
    if (!R || this.state === 'done') return;
    this.state = 'done'; R.doneT = 0;
    if (how === 'dnf') R.player.dnf = true;
    const st = this.standings();
    const pos = st.indexOf(R.player) + 1;
    const time = R.player.finishT || R.player.time;
    let prize = 0;
    if (!R.hosted) { // the scheduled races pay (by class); a race in your own group is for bragging rights
      const cls = piClass(R.player.v ? R.player.v.spec.pi : 300).letter;
      const base = (R.def.type === 'circuit' ? 6000 : 4500) * { D: 0.6, C: 0.8, B: 1, A: 1.3, S: 1.7 }[cls];
      prize = how === 'dnf' ? 0 : Math.round(base * [1, 0.5, 0.25][pos - 1] || 0);
    }
    if (how === 'dnf') G.ui.bigText('DNF', '#ff3b3b', 'Did not finish');
    else G.ui.bigText(pos === 1 ? 'YOU WIN!' : `${pos}${['st', 'nd', 'rd'][pos - 1] || 'th'} PLACE`, pos === 1 ? '#3dff8b' : '#ffd23f', `${fmtTime(time)}${prize ? ' · ' + fmtMoney(prize) : ''}`);
    if (prize) { G.save.addMoney(prize); bus.emit('sound', 'cash'); }
    const kind = R.kind;
    if (R.hosted) G.groups.raceResult(R, how === 'dnf' ? null : time, pos, st.length);
    else {
      const lines = st.slice(0, 6).map((a, i) => `${i + 1}. ${a.isPlayer ? 'You' : a.name}${R.results.find((r) => r.who === a) ? ' ' + fmtTime(R.results.find((r) => r.who === a).time) : ''}`);
      const crew = KINDS[kind].crew;
      setTimeout(() => {
        this.say(kind, pick(crew)[0], `${R.def.name} results: ${lines.join(' · ')}`);
        if (how !== 'dnf' && pos === 1) this.say(kind, pick(crew)[0], pick(['Okay okay, you got lucky 😤', 'Rematch next race!', 'Who tuned that thing?? 👀']));
      }, 1500);
    }
    // your stats (the Race app): per kind, races in groups on their own
    const S = this.stats(R.hosted ? 'group' : kind);
    S.n++;
    if (how === 'dnf') S.dnf++;
    else {
      if (pos === 1) S.wins++;
      if (pos <= 3) S.podiums++;
      S.won += prize;
      const id = R.def.id;
      if (!S.best[id] || time < S.best[id]) S.best[id] = Math.round(time * 10) / 10;
    }
    const st0 = G.save.data.stats, k0 = kind === 'bike' ? 'bikeRaces' : 'races', k1 = kind === 'bike' ? 'bikeRaceWins' : 'raceWins';
    if (!R.hosted) { st0[k0] = (st0[k0] || 0) + 1; if (pos === 1 && how !== 'dnf') st0[k1] = (st0[k1] || 0) + 1; }
    G.save.dirty();
  }
  cleanup() {
    const R = this.race;
    if (!R) return;
    for (const m of R.meshes) { this.scene.remove(m); m.geometry.dispose(); }
    for (const c of R.colliders) G.city.removeCollider(c);
    for (const r of R.racers) {
      const ch = r.char, v = r.v;
      if (v === G.player.char.vehicle) continue; // you stole their car
      G.npc.remove(ch);
      if (!v.removed) G.vehicles.remove(v);
    }
    if (R.player.v) R.player.v.frozen = false;
    this.race = null; this.state = 'idle';
    this.gate.visible = this.arrow.visible = false;
    this.hud.style.display = 'none';
  }
  updateHud() {
    const R = this.race;
    if (!R || this.state === 'done') { if (this.state !== 'done') this.hud.style.display = 'none'; return; }
    const st = this.standings(), pos = st.indexOf(R.player) + 1;
    const me = R.player, cp = R.cps[me.cp];
    const car = me.v;
    const dnext = cp && car ? Math.round(dist(car.x, car.z, cp.x, cp.z)) : 0;
    this.hud.style.display = 'block';
    this.hud.innerHTML = `<div class="rh-pos"><b>${pos}</b><small>/${st.length}</small></div>
      <div class="rh-info">${R.route.laps > 1 ? `<span>LAP <b>${me.lap}/${R.route.laps}</b></span>` : ''}<span>⏱ <b>${fmtTime(this.state === 'racing' ? me.time : 0)}</b></span><span>Next <b>${dnext} m</b></span></div>
      ${me.off > 30 ? '<div class="rh-warn">⚠ Get back on the course</div>' : ''}`;
  }
}
