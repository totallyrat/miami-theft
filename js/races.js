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

function fmtTime(t) { const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s < 10 ? '0' : ''}${s.toFixed(1)}`; }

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
export class Races {
  constructor(scene) {
    this.scene = scene;
    this.state = 'idle';
    this.nextT = 100;                // first race shortly after you start playing
    this.nextB = 220;                // bike races keep their own schedule
    this.kind = 'car';               // what the current pin / race is for
    this.event = null; this.race = null;
    this.last = null;
    G.phone.ensureThread('race', 'Miami Race', '🏁', '#ff4d4d');
    G.phone.ensureThread('bikerace', 'Miami Bike Race', '🏍️', '#ffb020');
    this.hud = document.createElement('div'); this.hud.id = 'racehud'; this.hud.style.display = 'none';
    document.getElementById('hud').appendChild(this.hud);
    // marker for the next checkpoint (gate + floating arrow), rebuilt per race
    this.gate = this.makeGate(); this.gate.visible = false; scene.add(this.gate);
    this.arrow = this.makeArrow(); this.arrow.visible = false; scene.add(this.arrow);
    this.ring = this.makeRing(); this.ring.visible = false; scene.add(this.ring);
    this.hold = 0;
  }
  // the start circle: a chequered ring on the road and a glowing wall you can see from blocks away
  makeRing() {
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
    this.wallMat = new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
    const wall = new THREE.Mesh(w.build(), this.wallMat);
    wall.renderOrder = 5;
    g.add(wall);
    this.ringWall = wall;
    return g;
  }
  get active() { return !!this.race && (this.state === 'grid' || this.state === 'racing'); }
  // the race's edges: traffic doesn't spawn on them
  blocks(e) { return !!(this.race && this.race.edgeSet.has(e.id)); }
  say(from, text, link, kind = this.kind) { const K = KINDS[kind], m = K.crew.find((c) => c[0] === from); G.phone.message(K.thread, (m ? m[1] + ' ' : '') + text, link, from); }
  crew(kind = this.kind) { return KINDS[kind].crew; }
  // after a race (or a no-show) of one kind: its next one is a while off, and the other kind doesn't pile straight on
  rest() {
    if (this.kind === 'bike') { this.nextB = rand(330, 520); this.nextT = Math.max(this.nextT, 90); }
    else { this.nextT = rand(330, 520); this.nextB = Math.max(this.nextB, 90); }
  }

  // ---------------------------------------------- schedule + announcement
  announce(kind = 'car') {
    const K = KINDS[kind];
    const defs = K.races.filter((r) => r.id !== this.last);
    const def = pick(defs);
    const route = buildRoute(def);
    if (!route) { if (kind === 'bike') this.nextB = 60; else this.nextT = 60; return; }
    this.last = def.id; this.kind = kind;
    const n0 = route.N[0], n1 = route.N[1];
    const L = Math.hypot(n1.x - n0.x, n1.z - n0.z), dx = (n1.x - n0.x) / L, dz = (n1.z - n0.z) / L;
    const sx = n0.x + dx * ((n0.size || 9) + 18), sz = n0.z + dz * ((n0.size || 9) + 18);
    this.event = { def, route, x: sx, z: sz, dx, dz, t: WINDOW, kind, icon: K.icon };
    this.state = 'announced';
    const host = pick(K.crew)[0];
    const len = def.type === 'circuit' ? `${def.laps} laps` : `${(route.len / 1000).toFixed(1)} km sprint`;
    this.say(host, `${K.label} tonight: ${def.name} (${len}). Pin's on the map: stop inside the circle for 5 seconds to line up. We go in 5 minutes, ${K.what}.`, { x: Math.round(sx), z: Math.round(sz), label: K.icon + ' ' + def.name });
    setTimeout(() => this.state === 'announced' && this.event && this.event.kind === kind && this.say(pick(K.crew.filter((c) => c[0] !== host))[0], pick(K.hype), null, kind), 2500);
  }
  missed() {
    this.ring.visible = false; this.hud.style.display = 'none'; this.hold = 0;
    this.say(pick(this.crew())[0], pick([`No-show? We started without you ${KINDS[this.kind].icon}`, 'Race is on, you missed it. Next time 👀', 'Too slow to even make it to the start 😂']));
    this.event = null; this.state = 'idle'; this.rest();
  }

  // ---------------------------------------------- per frame
  update(dt) {
    const P = G.player, pc = P.char, v = pc.vehicle;
    if (this.state === 'idle') {
      this.nextT -= dt; this.nextB -= dt;
      const busy = (G.missions && G.missions.active) || (G.airRaces && G.airRaces.active);
      if (this.nextT <= 0) { if (busy) this.nextT = 45; else this.announce('car'); }
      else if (this.nextB <= 0) { if (busy) this.nextB = 45; else this.announce('bike'); }
      return;
    }
    if (this.state === 'announced') {
      const e = this.event;
      e.t -= dt;
      if (e.t <= 0) { this.missed(); return; }
      const px = v ? v.x : pc.x, pz = v ? v.z : pc.z;
      const d = dist(px, pz, e.x, e.z), inside = d < RING;
      // stop inside the circle in a Race Eligible car for a few seconds to join
      let why = null;
      const bikeRace = e.kind === 'bike';
      if (inside) {
        if (!v) why = bikeRace ? 'Get on a bike to race' : 'Get in a Race Eligible car to race';
        else if (bikeRace && v.kind !== 'bike') why = 'Bike Race: bikes only (any bike)';
        else if (!bikeRace && v.kind === 'bike') why = 'Bikes race in Bike Races (watch the Miami Bike Race chat)';
        else if (!bikeRace && (v.kind !== 'car' || !isRaceEligible(v.type))) why = `The ${v.def.name} isn't Race Eligible (see the Vehicle Info app)`;
        else if (G.police.stars > 0) why = 'Lose the cops first';
        else if (G.missions && G.missions.active) why = 'Finish your job first';
      }
      const still = inside && !why && Math.abs(v.speed) < 1.2;
      this.hold = still ? this.hold + dt : 0;
      this.ring.visible = true;
      this.ring.position.set(e.x, 0, e.z);
      const pulse = 0.22 + 0.12 * Math.sin(G.t * 4);
      this.wallMat.opacity = still ? 0.45 : pulse;
      this.wallMat.color.setHex(still ? 0x3dff8b : why ? 0xff4d4d : 0xffd23f);
      this.ringWall.scale.y = 1 + (still ? this.hold / HOLD : 0) * 1.5;
      const m = Math.max(0, e.t), clock = `${Math.floor(m / 60)}:${String(Math.floor(m % 60)).padStart(2, '0')}`;
      if (inside) {
        this.hud.style.display = 'block';
        this.hud.innerHTML = why ? `<div class="rh-join bad">${e.icon} ${escapeHtml(why)}</div>`
          : still ? `<div class="rh-join">${e.icon} ${escapeHtml(e.def.name)} starts in <b>${Math.ceil(HOLD - this.hold)}</b><span class="rh-bar"><i style="width:${Math.round(this.hold / HOLD * 100)}%"></i></span></div>`
          : `<div class="rh-join">${e.icon} Stop inside the circle to join <b>${escapeHtml(e.def.name)}</b></div>`;
      } else if (d < 220) {
        this.hud.style.display = 'block';
        this.hud.innerHTML = `<div class="rh-join">${e.icon} ${escapeHtml(e.def.name)} · ${Math.round(d)} m · <b>${clock}</b> left</div>`;
      } else this.hud.style.display = 'none';
      if (this.hold >= HOLD) { this.hold = 0; this.ring.visible = false; this.join(); }
      return;
    }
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
    if (this.state === 'racing') this.updatePlayer(dt);
    if (this.state === 'done') { R.doneT += dt; if (R.doneT > 7) this.cleanup(); }
    this.updateMarkers();
    this.updateHud();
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
  join() {
    const e = this.event, v = G.player.char.vehicle;
    if (!e || !v) return;
    const route = e.route;
    G.minimap.clearRoute();
    const R = this.race = { route, def: e.def, kind: e.kind, t: 0, count: 0, racers: [], results: [], meshes: [], colliders: [], edgeSet: new Set(), doneT: 0 };
    const bike = e.kind === 'bike';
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
    for (let k = 0; k < AI_N + 1; k++) {
      const row = Math.floor(k / 2), side = k % 2 ? -1 : 1;
      slots.push({ x: e.x - e.dx * row * gap - e.dz * side * lat, z: e.z - e.dz * row * gap + e.dx * side * lat });
    }
    const mySlot = 2 + Math.floor(Math.random() * 2);
    const yaw = Math.atan2(e.dx, e.dz);
    const place = (car, s) => {
      car.x = s.x; car.z = s.z; car.yaw = yaw; car.vx = car.vz = car.vy = 0; car.speed = 0; car.yawRate = 0; car.r = 0; car.frozen = true;
      if (car.kind === 'bike') { car.fallen = 0; car.roll = 0; car.wheelie = 0; car.wv = 0; }
    };
    place(v, slots[mySlot]);
    R.player.s = route.project(v.x, v.z, 0).s;
    // opponents: Race Eligible cars (or bikes) tuned to about your performance index
    const myPI = v.spec.pi;
    const names = KINDS[e.kind].crew.slice().sort(() => Math.random() - 0.5);
    const n = G.quality && G.quality.name === 'Low' ? 3 : AI_N;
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
    this.event = null;
    this.state = 'grid';
    G.ui.bigText(e.def.name.toUpperCase(), bike ? '#ffb020' : '#ff4d4d', (bike ? 'Bike Race · ' : '') + (route.def.type === 'circuit' ? `${route.laps} laps` : 'Sprint'));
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
    const e = this.event;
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
  standings() {
    const R = this.race;
    const all = [R.player, ...R.racers];
    const done = R.results.map((r) => r.who);
    const rest = all.filter((a) => !done.includes(a)).sort((a, b) => b.s - a.s);
    return [...done, ...rest];
  }
  end(how) {
    const R = this.race;
    if (!R || this.state === 'done') return;
    this.state = 'done'; R.doneT = 0;
    const st = this.standings();
    const pos = st.indexOf(R.player) + 1;
    const cls = piClass(R.player.v ? R.player.v.spec.pi : 300).letter;
    const base = (R.def.type === 'circuit' ? 6000 : 4500) * { D: 0.6, C: 0.8, B: 1, A: 1.3, S: 1.7 }[cls];
    const prize = how === 'dnf' ? 0 : Math.round(base * [1, 0.5, 0.25][pos - 1] || 0);
    if (how === 'dnf') G.ui.bigText('DNF', '#ff3b3b', 'Did not finish');
    else G.ui.bigText(pos === 1 ? 'YOU WIN!' : `${pos}${['st', 'nd', 'rd'][pos - 1] || 'th'} PLACE`, pos === 1 ? '#3dff8b' : '#ffd23f', `${fmtTime(R.player.finishT || R.player.time)}${prize ? ' · ' + fmtMoney(prize) : ''}`);
    if (prize) { G.save.addMoney(prize); bus.emit('sound', 'cash'); }
    const lines = st.slice(0, 6).map((a, i) => `${i + 1}. ${a.isPlayer ? 'You' : a.name}${R.results.find((r) => r.who === a) ? ' ' + fmtTime(R.results.find((r) => r.who === a).time) : ''}`);
    const kind = R.kind, crew = this.crew(kind);
    setTimeout(() => {
      this.say(pick(crew)[0], `${R.def.name} results: ${lines.join(' · ')}`, null, kind);
      if (how !== 'dnf' && pos === 1) this.say(pick(crew)[0], pick(['Okay okay, you got lucky 😤', 'Rematch next race!', 'Who tuned that thing?? 👀']), null, kind);
    }, 1500);
    const st0 = G.save.data.stats, k0 = kind === 'bike' ? 'bikeRaces' : 'races', k1 = kind === 'bike' ? 'bikeRaceWins' : 'raceWins';
    st0[k0] = (st0[k0] || 0) + 1;
    if (pos === 1 && how !== 'dnf') st0[k1] = (st0[k1] || 0) + 1;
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
    this.race = null; this.state = 'idle'; this.rest();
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
