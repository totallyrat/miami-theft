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
import { T, INTRO, THEME, trackSvg, carClass } from './raceshow.js';
import { buildTrack } from './racetrack.js';
import { Character, randomPedLook } from './characters.js';
import { specFor, upgradesFor, isRaceEligible, RACE_CARS, piClass } from './tuning.js';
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
    this.s = mgr.race.route.project(v.x, v.z, 0).s; this.lane = off; this.stuck = 0; this.rev = 0; this.done = false; this.time = 0;
  }
  update(dt) {
    const v = this.v, M = this.mgr, R = M.race;
    if (!R || v.destroyed) return;
    if (v.driver !== this.char) { if (v.kind === 'bike') this.remount(dt); return; }
    const route = R.route, c = v.ctrl;
    c.handbrake = false;
    if (v.lostWheels && v.lostWheels.size && (this.lame = (this.lame || 0) + dt) > 4) { v.mend(v.maxHealth * 0.6); this.lame = 0; } // (their crew is quick)
    if (M.state !== 'racing' || this.done) { c.throttle = this.done ? (v.speed > 1 ? -0.6 : 0) : Math.sin(G.t * 5.5 + this.off * 9) > 0.35 ? 1 : 0; // (revving on the grid)
      c.steer = 0; c.handbrake = !this.done; return; }
    this.time += dt;
    const sp = v.speed, spec = v.spec;
    this.s = route.project(v.x, v.z, this.s).s;
    if (this.s >= route.len - 6) { this.done = true; M.finish(this, this.time); return; }
    // steer at a point ahead on our line
    const look = Math.min(20, 6 + Math.max(0, sp) * 0.35);
    // the others: round a slower car on the side with more room, and leave a car's width to whoever is next to you
    const here = route.at(this.s), nx = -here.dz, nz = here.dx, my = (v.x - here.x) * nx + (v.z - here.z) * nz, wide = v.kind === 'bike' ? 1.7 : 2.7;
    let goal = this.off, lift = 1e3;
    for (let i = -1; i < R.racers.length; i++) {
      const q = i < 0 ? R.player.v : R.racers[i].v; if (q === v || q.destroyed) continue;
      const ex = q.x - v.x, ez = q.z - v.z; if (ex * ex + ez * ez > 1600) continue;
      const along = ex * here.dx + ez * here.dz, lat = ex * nx + ez * nz, L = (v.def.len + q.def.len) / 2, his = my + lat;
      if (along > 0 && along < L + 3 + Math.max(0, sp - q.speed) * 1.5 && Math.abs(lat) < wide) {
        goal = his + (Math.abs(lat) > 0.8 ? -Math.sign(lat) : his > 0 ? -1 : 1) * (wide + 0.5); if (Math.abs(goal) > 6.4) goal = his - Math.sign(his) * (wide + 0.5);
        if (along < L + 1.5) lift = Math.min(lift, q.speed - 0.5); // right on somebody's bumper: don't push
      } else if (Math.abs(along) <= L && Math.abs(lat) < wide + 0.5) { goal = his - Math.sign(lat || 1) * (wide + 0.7); if (Math.abs(lat) < wide - 0.45 && along > -1) lift = Math.min(lift, q.speed * 0.95); }
    }
    this.lane += clamp(clamp(goal, -6.4, 6.4) - this.lane, -dt * 5, dt * 5);
    const tp = route.at(this.s + look, this.lane);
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
      const side = Math.sign(cn.th) * this.lane;
      const R = Math.max(5, cn.R + side * 0.9);
      const vc = Math.sqrt(lat * R) * (0.8 + 0.12 * this.skill);
      target = Math.min(target, Math.sqrt(vc * vc + 2 * brake * Math.max(0, dS - 3)));
    }
    // keep it close: a little rubber band towards the player
    const ps = R.player.s;
    if (!R.player.done) target *= clamp(1 + (ps - this.s) * 0.0006, 0.9, 1.08);
    target = Math.min(target, Math.max(3, lift));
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
    this.show = G.raceShow; this.show.onLobby = (k) => this.lobbyTap(k); // the camera, the lobby in the sky, the racing HUD (raceshow.js)
    this.launch = null;              // on the way up to the sky: { e, t }
    bus.on('crash', (v, k) => { if (this.race && this.state === 'racing' && v === this.race.player.v && k > 4) this.show.flash('hit'); });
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
  get active() { return !!this.launch || !!this.race && (this.state === 'grid' || this.state === 'racing'); }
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
      if (e.hosted) { if (e.t <= 0 && e.hosted.mine) { G.groups.hostStart(e); continue; } if (e.t < -40) { this.removeEvent(e.key); G.ui.toast(`🏆 ${e.hosted.hostName} never started ${e.def.name}`, 0, 'race'); continue; } }
      else if (e.t <= 0) { this.missed(e); continue; }
      const d = dist(px, pz, e.x, e.z);
      if (d < nd) { nd = d; near = e; }
      const pulse = 0.22 + 0.12 * Math.sin(G.t * 4);
      e.ring.mat.opacity = pulse; e.ring.mat.color.setHex(e.ring.color); e.ring.wall.scale.y = 1;
    }
    if (this.skip && nd > RING + 2) this.skip = null; // (you left the line: drive out and back in to line up again)
    if (this.launch) this.updateLaunch(dt, v);
    else if (this.lined) { this.updateLined(dt, v); }
    else if (!this.race && near && this.skip !== near.key && !this.show.on) {
      const e = near, inside = nd < RING, why = inside ? this.whyNot(e, v) : null;
      const still = inside && !why && Math.abs(v.speed) < 1.2;
      if (this.holdKey !== e.key) { this.hold = 0; this.holdKey = e.key; }
      this.hold = still ? this.hold + dt : 0;
      if (inside) {
        e.ring.mat.opacity = still ? 0.45 : e.ring.mat.opacity;
        e.ring.mat.color.setHex(still ? 0x3dff8b : why ? 0xff4d4d : e.ring.color);
        e.ring.wall.scale.y = 1 + (still ? this.hold / HOLD : 0) * 1.5;
      }
      const m = Math.max(0, e.t), clock = `${Math.floor(m / 60)}:${String(Math.floor(m % 60)).padStart(2, '0')}`, k = Math.round(this.hold / HOLD * 100);
      const line = (cls, big, small) => this.join1(cls, e, big, small, k);
      if (inside) { if (why) line('bad', e.def.name, why); else if (still) line('hold', e.def.name, e.hosted ? 'Lining up' : 'Hold it there'); else line('', e.def.name, e.hosted ? 'Stop in the circle to line up' : 'Stop in the circle to race'); }
      else if (nd < 220) line('', e.def.name, `${e.hosted ? e.hosted.hostName + ' · ' : ''}${Math.round(nd)} m · starts in ${clock}`);
      else this.hud.style.display = 'none';
      if (this.hold >= HOLD) { this.hold = 0; this.liftOff(e, v); }
    } else if (this.hud.style.display !== 'none') this.hud.style.display = 'none';
    const R = this.race;
    if (!R) return;
    R.t += dt;
    const left = R.total - R.t;
    if (this.state === 'grid') {
      this.show.tick(left);
      if (left <= 0) {
        this.state = 'racing'; R.t = 0; this.show.go();
        for (const r of R.racers) r.v.frozen = false;
        if (R.player.v) R.player.v.frozen = false;
      }
    }
    R.track.tick(G.t, this.state === 'grid' ? left : 0);
    if (this.state === 'racing') {
      this.updatePlayer(dt);
      // racing friends: tell the others where you are, twice a second
      if (R.hosted && this.race === R && !R.player.done && (R.progT = (R.progT || 0) - dt) <= 0) { R.progT = 0.5; G.groups.raceSend(R, { op: 'rprog', s: Math.round(R.player.s) }); }
    }
    if (this.state === 'done') { R.doneT += dt; if (this.show.next || R.doneT > (this.show.offer ? 15 : 7.5)) { this.cleanup(); G.cg.midgame(); return; } }
    this.updateMarkers();
    this.updateHud(dt);
  }

  join1(cls, e, big, small, k) {
    const h = `<div class="rj ${cls}"><small>${escapeHtml(small)}</small><b>${escapeHtml(big)}</b><i><u style="transform:scaleX(${k / 100})"></u></i></div>`;
    if (this._jh !== h) { this._jh = h; this.hud.innerHTML = h; this.show.theme(e.hosted ? THEME.hosted : THEME[e.kind]); } this.hud.style.display = 'block';
  }
  // out of it, from the pause menu or the lobby
  leave() { if (this.launch) { const v = G.player.char.vehicle; this.launch = null; if (v) v.frozen = false; this.show.drop(); } else if (this.race && this.state !== 'done') this.end('dnf'); }
  // ---------------------------------------------- the bar is full: the camera leaves for the sky. Alone the grid is made up while
  // you can't see it and it comes straight back down; in a hosted race you wait up there for the others
  liftOff(e, v) {
    v.vx = v.vz = 0; v.speed = 0; v.frozen = true; this.hud.style.display = 'none';
    this.show.launch(Math.atan2(e.dx, e.dz), e.hosted ? THEME.hosted : THEME[e.kind]);
    if (e.hosted) { this.lined = { key: e.key }; G.groups.raceReady(e, true); } else { e.t = Math.max(e.t, 9); this.launch = { e, t: 0 }; }
  }
  updateLaunch(dt, v) {
    const L = this.launch; L.t += dt;
    if (!v || v.destroyed) { this.launch = null; this.show.drop(); return; }
    if (L.t >= T.up) { this.launch = null; this.join(L.e); if (!this.race) { v.frozen = false; this.show.drop(); } }
  }
  unline(tell = true) {
    const L = this.lined;
    if (!L) return;
    this.lined = null; this.skip = L.key; this.show.drop();
    const v = G.player.char.vehicle;
    if (v && !this.race) v.frozen = false;
    const e = this.events.get(L.key);
    if (tell && e) G.groups.raceReady(e, false);
  }
  // Start Race, Cancel Race (yours only) and Leave Race, up in the sky
  lobbyTap(k) {
    const e = this.lined && this.events.get(this.lined.key); if (!e) return;
    if (k === 'leave') this.unline(true); else if (!e.hosted.mine) return;
    else if (k === 'start') G.groups.hostStart(e); else if (k === 'cancel') G.groups.cancel(e);
  }
  carOf(uid) { if (uid === G.groups.myUid()) return G.player.char.vehicle; const id = G.groups.netOf(uid), r = id && G.net.remotes.get(id); return (r && r.veh) || null; }
  updateLined(dt, v) {
    const e = this.events.get(this.lined.key);
    if (!e) { this.unline(false); return; }
    if (!v || v.destroyed) { this.unline(true); return; }
    v.frozen = true; e.ring.mat.color.setHex(0x3dff8b); e.ring.mat.opacity = 0.45;
    if (this.show.phase !== 'sky' || (this.lobT = (this.lobT || 0) - dt) > 0) return; this.lobT = 0.25;
    const H = e.hosted, me = G.groups.myUid(), best = this.stats('group').best[e.def.id], R = e.route, one = R.len / R.laps;
    const list = H.lined.some((r) => r[0] === me) ? H.lined : [[me, G.save.data.name || 'You'], ...H.lined];
    this.show.lobby({
      name: e.def.name, kick: `${H.groupName} · ${e.kind === 'bike' ? 'bike race' : 'car race'}`, map: e._svg || (e._svg = trackSvg(R)), left: e.t, mine: H.mine, wait: H.hostName,
      facts: [[R.laps > 1 ? 'Laps' : 'Type', R.laps > 1 ? String(R.laps) : 'Sprint'], [R.laps > 1 ? 'One lap' : 'Length', (one / 1000).toFixed(1) + ' km'], ['Turns', String(Math.round(R.corners.length / R.laps))], ['Your best', best ? fmtTime(best) : 'None yet']],
      racers: list.map(([uid, name]) => { const c = this.carOf(uid); return { name, car: c ? c.def.name : '', cls: carClass(c), host: uid === H.hostUid, me: uid === me }; }),
    });
  }
  // the host said go: everyone on the line gets their grid slot, the countdown starts on every screen
  hostedGo(e, racers) {
    const me = G.groups.myUid(), i = racers.findIndex((r) => r[0] === me);
    const wasLined = this.lined && this.lined.key === e.key;
    this.lined = null;
    if (i < 0 || !wasLined) { this.removeEvent(e.key); if (wasLined) { const v = G.player.char.vehicle; if (v) v.frozen = false; this.show.drop(); } return; }
    this.join(e, { slot: i, humans: racers });
  }

  updatePlayer(dt) {
    const R = this.race, me = R.player, pc = G.player.char, v = pc.vehicle, route = R.route, car = me.v;
    if (me.done) return;
    me.time += dt; me.why = '';
    if (!car || (car.destroyed && !car.sinking)) return this.end('dnf');
    // you have to stay in your race car. Thrown off (or in the water): you're put back on the track. Walked away: you're out
    if (v !== car) { if (pc.pose.state === 'ragdoll' || car.sinking) me.fell = true; if (!me.fell) { me.away += dt; me.warn = `Get back in: ${Math.max(0, Math.ceil(7 - me.away))}`; if (me.away > 7) return this.end('dnf'); return; } }
    else { me.away = 0; me.warn = ''; }
    // checkpoints in order: every intersection of the route
    const cp = R.cps[me.cp];
    if (v === car && cp && dist(car.x, car.z, cp.x, cp.z) < cp.r) {
      const best = this.stats(R.hosted ? 'group' : R.kind).split, ref = best && best[R.def.id]; me.splits.push(Math.round(me.time * 10) / 10);
      if (ref && ref[me.cp] && me.cp + 1 < R.cps.length) this.show.split(me.time - ref[me.cp]);
      me.cp++; this.show.flash('cp');
      if (cp.lap && me.cp < R.cps.length) { me.lap = Math.min(route.laps, me.lap + 1); const last = me.lap === route.laps; this.show.call(last ? 'FINAL LAP' : `LAP ${me.lap}`, last ? '' : `of ${route.laps}`, last ? 'hot' : ''); if (last) document.body.style.setProperty('--rc', '#ff5a3c'); }
      bus.emit('sound', 'gate');
      if (me.cp >= R.cps.length) { me.done = true; me.finishT = me.time; this.finish(me, me.time); return; }
    }
    // progress along the route, but no further than the next checkpoint you still owe
    const pr = route.project(car.x, car.z, me.s), on = pr.d < 11 && !car.sinking;
    me.s = Math.min(pr.s, R.cps[Math.min(me.cp, R.cps.length - 1)].s + 2);
    if (on && v === car) me.good = me.s;
    // off the course, in the water, off your bike or stuck for three seconds: back on the track
    const wet = car.sinking || (car.y < -0.6 && G.map.groundY(car.x, car.z, car.y) < -1); if (wet) car.sinkT = 0;
    me.stuck = v === car && Math.abs(car.speed) < 1 && Math.abs(car.ctrl.throttle) > 0.4 ? (me.stuck || 0) + dt : 0;
    const why = wet ? 'In the water' : me.fell ? 'Back on your bike' : pr.d > 25 ? 'Off the track' : me.stuck > 2 ? 'Stuck' : car.lostWheels && car.lostWheels.size ? 'Lost a wheel' : '';
    me.back = why ? (me.back || 0) + dt : 0; me.why = why;
    if (me.back >= 3) return this.respawn();
    // the wrong way round
    const p = route.at(me.s), w = v === car && Math.hypot(car.vx, car.vz) > 4 && car.vx * p.dx + car.vz * p.dz < -2.5; me.wrong = w ? (me.wrong || 0) + dt : 0;
    if (!me.warn && me.wrong > 0.8) me.warn = 'Wrong way';
  }
  // on the course again, where you left it, already rolling, on whichever side is free
  respawn() {
    const R = this.race, me = R.player, car = me.v, P = G.player, pc = P.char, s = Math.max(2, (me.good || 0) - 8), others = [...R.racers.map((r) => r.v), ...[...R.humans.keys()].map((u) => this.carOf(u))].filter(Boolean);
    let q = null, qd = -1; for (const off of [0, 3, -3]) { const p = R.route.at(s, off), d = Math.min(30, ...others.map((o) => dist(o.x, o.z, p.x, p.z))); if (d > qd + 2) { q = p; qd = d; } }
    if (pc.vehicle && pc.vehicle !== car) P.exitVehicle(false);
    car.sinking = false; car.sinkT = 0; car.mend(car.maxHealth * 0.6); car.fallen = 0; car.roll = 0; car.wheelie = 0; car.wv = 0; car.static = false;
    car.x = q.x; car.z = q.z; car.y = G.map.groundY(q.x, q.z, 6); car.yaw = Math.atan2(q.dx, q.dz); car.vx = q.dx * 9; car.vz = q.dz * 9; car.vy = 0; car.speed = 9; car.yawRate = 0; car.r = 0;
    if (pc.vehicle !== car) { P.trans = null; pc.knockT = 0; pc.pose.state = 'stand'; pc.pose.fall = 0; pc.x = car.x; pc.z = car.z; pc.y = car.y; pc.pose.sitBlend = 1; pc.pose.mount = 0; P.enterVehicle(car); car.placeDriver(pc); }
    me.s = me.good = s; me.back = me.stuck = me.wrong = 0; me.fell = false; P.camYaw = car.yaw; P.camPitch = 0.18; P.camDist = 4; this.show.wipe(); this.show.bounce(40); bus.emit('sound', 'cut');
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
    R.player = { v, s: 0, cp: 0, lap: 1, time: 0, done: false, away: 0, splits: [], isPlayer: true, name: G.save.data.name || 'You' };
    R.col = e.hosted ? THEME.hosted : THEME[e.kind];
    // checkpoints: every node after the start, lap markers at the start/finish node of a circuit
    R.cps = [];
    for (let i = 1; i < route.N.length; i++) {
      const n = route.N[i];
      const lapMark = route.def.type === 'circuit' && route.ids[i] === route.ids[0];
      R.cps.push({ x: n.x, z: n.z, s: route.nodeS[i], r: Math.max(11, (n.size || 9) + 4), lap: lapMark, i, y: G.map.groundY(n.x, n.z, 6) });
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
    // grid: two columns, the player somewhere in the middle
    const slots = [];
    const gap = bike ? 5.5 : 8, lat = bike ? 2.2 : 2.6;
    for (let k = 0; k < Math.max(AI_N + 1, humans ? humans.length : 0); k++) {
      const row = Math.floor(k / 2), side = k % 2 ? -1 : 1;
      slots.push({ x: e.x - e.dx * row * gap - e.dz * side * lat, z: e.z - e.dz * row * gap + e.dx * side * lat });
    }
    R.track = buildTrack(this.scene, R, slots);
    const mySlot = opts.slot !== undefined ? opts.slot : 2 + Math.floor(Math.random() * 2);
    const yaw = Math.atan2(e.dx, e.dz);
    const place = (car, s) => {
      car.x = s.x; car.z = s.z; car.y = G.map.groundY(s.x, s.z, 2); car.yaw = yaw; car.vx = car.vz = car.vy = 0; car.speed = 0; car.yawRate = 0; car.r = 0; car.frozen = true;
      if (car.kind === 'bike') { car.fallen = 0; car.roll = 0; car.wheelie = 0; car.wv = 0; }
    };
    place(v, slots[mySlot]); v.racing = true;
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
      car.tune = tune; car.keep = true; car.racer = car.racing = true;
      place(car, slots[i]);
      const look = randomPedLook();
      const ch = new Character(look.model, car.x, car.z, yaw);
      Object.assign(ch, { paint: look.paint, paint2: look.paint2, skin: look.skin, keep: true, racer: true });
      ch.vehicle = car; car.driver = ch;
      const off = (i % 2 ? -1 : 1) * rand(2.2, 4.2); // (they stay on their own side of the grid)
      ch.brain = new RaceBrain(this, car, ch, off, rand(0.9, 1.0));
      ch.brain.name = names[k % names.length][0];
      G.npc.add(ch);
      R.racers.push(ch.brain);
      k++;
    }
    this.state = 'grid'; R.total = INTRO + (humans ? 0 : T.hold);
    // who the camera introduces, from the front of the grid to the back
    const cars = []; const add = (i, o) => cars.push({ pos: i + 1, side: i % 2 ? 1 : -1, at: { ...slots[i], y: G.map.groundY(slots[i].x, slots[i].z, 2), yaw }, ...o });
    if (humans) humans.forEach(([uid, name], i) => { if (slots[i]) add(i, { me: uid === me, name, v: () => this.carOf(uid) }); }); else add(mySlot, { me: true, name: R.player.name, v });
    for (const r of R.racers) add(slots.findIndex((q) => dist(q.x, q.z, r.v.x, r.v.z) < 1), { name: r.name, v: r.v });
    cars.sort((a, b) => a.pos - b.pos);
    this.show.begin({ cars, yaw, x: e.x, z: e.z, depth: Math.floor((Math.max(...cars.map((c) => c.pos)) - 1) / 2) * gap, col: R.col, name: e.def.name, sub: [e.hosted ? e.hosted.groupName : bike ? 'Bike race' : 'Street race', route.laps > 1 ? `${route.laps} laps` : 'Sprint', (route.len / 1000).toFixed(1) + ' km'] });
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

  // the arrows on the road, and the gate at the next checkpoint
  updateMarkers() {
    const R = this.race, S = this.show, me = R.player; if (me.done || this.state === 'done' || (this.state === 'grid' && S.phase !== 'settle')) { S.road.visible = false; return; }
    const cp = R.cps[me.cp]; if (!cp || !me.v) return;
    S.arrows(R.route, me.s, me.v, R.route.len - ((R.route.N[R.route.N.length - 1].size || 9) + 3));
    const P0 = R.route.N[cp.i - 1]; S.gate('cp' + me.cp, cp.x, cp.y, cp.z, Math.atan2(cp.x - P0.x, cp.z - P0.z), R.route.turn[cp.i], Math.max(0.85, cp.r / 11), me.cp === R.cps.length - 1);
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
    const tOf = (a) => { const r = R.results.find((x) => x.who === a); return r ? fmtTime(r.time) : a.dnf ? 'Out' : 'Racing'; };
    const S0 = this.stats(R.hosted ? 'group' : R.kind), old = S0.best[R.def.id], rec = how !== 'dnf' && (!old || time < old);
    if (rec) { S0.split = S0.split || {}; S0.split[R.def.id] = R.player.splits; }
    const v0 = G.player.char.vehicle; if (R.player.v) { R.player.v.racing = false; if (!R.player.v.destroyed) R.player.v.mend(R.player.v.maxHealth * 0.5); }
    this.show.finish({
      dnf: how === 'dnf', win: how !== 'dnf' && pos === 1 && st.length > 1, auto: how !== 'dnf' && v0 && v0 === R.player.v, title: how === 'dnf' ? 'Did not finish' : pos === 1 ? 'You win!' : `${pos}${['st', 'nd', 'rd'][pos - 1] || 'th'} place`,
      sub: how === 'dnf' ? R.def.name : `${R.def.name} · ${fmtTime(time)}${rec && old ? ' · your best yet' : ''}`, rows: st.slice(0, 8).map((a, i) => ({ pos: i + 1, name: a.isPlayer ? 'You' : a.name, time: tOf(a), me: a.isPlayer })), foot: prize ? '+' + fmtMoney(prize) : '', prize,
    });
    bus.emit('sound', how === 'dnf' ? 'failed' : pos === 1 ? 'passed' : 'racego');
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
    for (const m of R.meshes) { this.scene.remove(m); m.geometry.dispose(); } for (const m of R.mats) m.dispose();
    for (const c of R.colliders) G.city.removeCollider(c);
    for (const r of R.racers) {
      const ch = r.char, v = r.v;
      if (v === G.player.char.vehicle) continue; // you stole their car
      G.npc.remove(ch);
      if (!v.removed) G.vehicles.remove(v);
    }
    if (R.player.v) R.player.v.frozen = false;
    this.race = null; this.state = 'idle'; this.skip = null;
    this.show.over(); this.hud.style.display = 'none';
  }
  updateHud(dt) {
    const R = this.race, S = this.show, me = R.player, v = me.v; if (this.state === 'done' || me.done || !v || (this.state === 'grid' && S.phase !== 'settle')) return;
    if ((this.hudT = (this.hudT || 0) - dt) > 0) return; this.hudT = 0.08;
    const st = this.standings(), pos = st.indexOf(me) + 1, len = R.route.len, lead = st[0], id = (a) => (a.isPlayer ? 'me' : a.uid || a.name), sp = Math.abs(v.speed);
    // gaps to whoever leads, in seconds
    const gap = (a) => { const r = R.results.find((x) => x.who === a); if (r) return fmtTime(r.time); if (a.dnf) return 'Out'; if (a === lead) return 'Leads'; const w = a.isPlayer ? sp : a.v ? Math.abs(a.v.speed) : 20; return '+' + Math.max(0, (lead.s - a.s) / Math.max(14, w)).toFixed(1); };
    const rows = st.length > 7 && pos > 6 ? [...st.slice(0, 3), ...st.slice(pos - 2, pos + 2)] : st.slice(0, 7);
    // what comes next: which way, how sharp, how far
    const c = R.route.corners.find((q) => q.s > me.s - q.R * 0.4), end = len - me.s, d = c ? Math.max(0, c.s - me.s - c.R * 0.8) : end, spec = v.spec, lat = spec.bike ? 15.5 * spec.gripMul : spec.grip * 9.81, br = (spec.bike ? spec.brake : spec.brake * 9.81) * 0.62;
    const hot = c && sp > 8 && sp > Math.sqrt(lat * Math.max(6, c.R) * 0.85 + 2 * br * d) * 1.06, far = d > 230, turn = !c ? { kind: 'fin', d: Math.round(d / 10) * 10, k: 1 - d / 400 } : { kind: far ? 'go' : Math.abs(c.th) > 0.9 ? 'turn' : 'bend', flip: !far && c.th > 0, d: d < 8 ? '' : Math.round(d / 10) * 10, k: far ? 0 : clamp(1 - d / 230, 0, 1), hot };
    S.draw({
      pos, n: st.length, lap: R.route.laps > 1 ? [me.lap, R.route.laps, 'LAP'] : null, time: this.state === 'racing' ? me.time : 0, turn, warn: me.warn, back: me.why ? Math.max(1, Math.ceil(3 - me.back)) : 0, why: me.why,
      tower: rows.map((a) => ({ id: id(a), p: st.indexOf(a) + 1, name: a.isPlayer ? 'You' : a.name, gap: gap(a), me: a.isPlayer, out: a.dnf })), prog: st.filter((a) => !a.dnf).map((a) => ({ id: id(a), k: a.done ? 1 : a.s / len, me: a.isPlayer })),
    });
  }
}
