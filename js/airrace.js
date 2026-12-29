// Plane Races. Walk up to the planning board in a hangar you own, pick a course, and you line up on runway
// 09/27 with 4 AI pilots. Everyone flies the same Corkscrew 300 stunt plane: take off and fly through the rings
// in order (the next one glows yellow) until the chequered finish ring.
// Also Tony's side of it: ask him nicely in Messages and Hangar 4 is yours.
// Plane Races are in the Race app for anyone with a hangar (a MIA hangar or a bunker with the Underground Hangar): fly one
// against the AI, or online host one for your friends (everyone with a hangar gets the invite; whoever joins lines up on
// the grid with you, no AI, and everyone's rings, finishes and crashes are shared).
import * as THREE from './three.js';
import { G, bus, clamp, dist, angDiff, rand, pick, fmtMoney, escapeHtml, how } from './game.js';
import { GeoBuilder } from './models.js';
import { Character, randomPedLook } from './characters.js';
import { AIRPORT as A } from './map.js';
import { autopilot, guide } from './flight.js';
import { boardPos } from './airport.js';
import { T, INTRO, THEME } from './raceshow.js';

const RW = A.runways[0];                 // 09/27, take-off towards the east
const RING_R = 15;                       // ring radius (a stunt plane spans 8 m)
const AI_N = 4;
const LOBBY_T = 90;                      // an online race starts by itself after this long
const PILOTS = [['Ace', '🛩️'], ['Skye', '☁️'], ['Mav', '🦅'], ['Goose', '🪿'], ['Nova', '✨'], ['Rico', '🌴'], ['Jet', '💨']];
const PAINT = [0xd62828, 0x1d6fd8, 0xffd23f, 0x2bb24c, 0xff7b1a, 0x9b5de5];

// rings are [x, minimum altitude, z]; altitudes get raised automatically to clear the buildings under the line
export const COURSES = [
  { id: 'circuit', name: 'MIA Circuit', desc: 'A lap of the airfield: climb out over 09/27, two big U-turns round the ends and a low pass to finish.', prize: 9000,
    rings: [[-1250, 22, -1300], [-850, 40, -1285], [-560, 55, -1225], [-408, 60, -1288], [-345, 65, -1440], [-408, 68, -1592], [-560, 70, -1655], [-1000, 60, -1655], [-1450, 55, -1655], [-1591, 52, -1596], [-1650, 50, -1455], [-1591, 42, -1314], [-1450, 35, -1255], [-1000, 25, -1300]] },
  { id: 'bay', name: 'Biscayne Bay Run', desc: 'Down over Wynwood and Midtown, skim the bay, up Miami Beach and race home over the water.', prize: 16000,
    rings: [[-1250, 22, -1300], [-800, 50, -1300], [-450, 80, -1180], [-300, 100, -850], [-200, 110, -480], [150, 70, -380], [450, 30, -300], [800, 80, -250], [870, 80, -650], [650, 40, -900], [200, 70, -1000], [-350, 80, -1150], [-800, 50, -1300], [-1250, 30, -1300]] },
  { id: 'skyline', name: 'Skyline Slalom', desc: 'The long one: weave down the bayfront right past the Downtown and Brickell towers, round South Beach and back up the bay.', prize: 25000,
    rings: [[-1250, 22, -1300], [-850, 50, -1280], [-520, 80, -1120], [-300, 90, -800], [-60, 70, -560], [170, 50, -350], [200, 45, -50], [165, 45, 200], [205, 45, 450], [180, 50, 700], [500, 40, 820], [850, 80, 520], [950, 80, 150], [900, 80, -250], [650, 40, -600], [250, 70, -900], [-300, 70, -1150], [-800, 50, -1300], [-1250, 30, -1300]] },
];

function fmtTime(t) { const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s < 10 ? '0' : ''}${s.toFixed(1)}`; }

// tallest thing (building collider) within r of a point
function maxHeight(x, z, r) {
  const city = G.city, CELL = 20;
  let h = 0;
  for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++)
    for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) {
      const a = city.grid.get(i * 100000 + j);
      if (a) for (const c of a) if (c.on && c.kind !== 'bound' && c.h < 400 && c.x0 < x + r && c.x1 > x - r && c.z0 < z + r && c.z1 > z - r) h = Math.max(h, c.h);
    }
  return h;
}

// course geometry. The flight line is a smooth curve through the ring centres (each ring faces along it),
// lifted over the buildings with a climb-limited altitude profile; the AI pilots fly that line.
const STEP = 8, CLIMB = 0.2;
export function buildCourse(def) {
  const start = { x: RW.x0 + 80, y: 0, z: RW.z };
  const rings = def.rings.map(([x, y, z]) => ({ x, y, z }));
  const last = rings[rings.length - 1], prev = rings[rings.length - 2];
  const el = Math.hypot(last.x - prev.x, last.z - prev.z) || 1;
  const C = [start, ...rings, { x: last.x + (last.x - prev.x) / el * 400, y: last.y + 40, z: last.z + (last.z - prev.z) / el * 400 }];
  // Catmull-Rom through C, sampled every ~8 m
  const path = [];
  for (let i = 0; i < C.length - 1; i++) {
    const p0 = C[i - 1] || { x: 2 * C[0].x - C[1].x, y: C[0].y, z: 2 * C[0].z - C[1].z }, p1 = C[i], p2 = C[i + 1], p3 = C[i + 2] || p2;
    const n = Math.max(2, Math.ceil(Math.hypot(p2.x - p1.x, p2.z - p1.z) / STEP));
    if (i > 0) C[i].pi = path.length;
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      path.push({ x: f(p0.x, p1.x, p2.x, p3.x), y: f(p0.y, p1.y, p2.y, p3.y), z: f(p0.z, p1.z, p2.z, p3.z) });
    }
  }
  path.push({ x: C[C.length - 1].x, y: C[C.length - 1].y, z: C[C.length - 1].z });
  // clear the buildings under the line, climbing and descending no steeper than CLIMB (no climbing on the take-off run)
  const off = rings[0].pi;
  for (let i = 0; i < path.length; i++) { const p = path[i]; p.floor = i < off * 0.6 ? 0 : maxHeight(p.x, p.z, 34) + 22; p.y = Math.max(p.y, p.floor); }
  for (let i = path.length - 2; i >= 0; i--) if (i > off * 0.6) path[i].y = Math.max(path[i].y, path[i + 1].y - CLIMB * STEP);
  for (let i = 1; i < path.length; i++) path[i].y = Math.max(path[i].y, path[i - 1].y - CLIMB * STEP * 1.5);
  // how tight the line turns at each point (the AI slows down for it)
  for (let i = 0; i < path.length; i++) {
    const a = path[Math.max(0, i - 3)], b = path[i], c = path[Math.min(path.length - 1, i + 3)];
    let dh = Math.abs(Math.atan2(c.x - b.x, c.z - b.z) - Math.atan2(b.x - a.x, b.z - a.z));
    if (dh > Math.PI) dh = 2 * Math.PI - dh;
    b.r = dh > 1e-4 ? Math.hypot(c.x - a.x, c.z - a.z) / dh : 1e4;
  }
  // arc length, the rings sit where the line goes through them
  path[0].s = 0;
  for (let i = 1; i < path.length; i++) path[i].s = path[i - 1].s + Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y, path[i].z - path[i - 1].z);
  let ps = 0;
  rings.forEach((r) => {
    const p = path[r.pi], a = path[Math.max(0, r.pi - 1)], b = path[Math.min(path.length - 1, r.pi + 1)];
    r.y = p.y;
    const nl = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    r.nx = (b.x - a.x) / nl; r.nz = (b.z - a.z) / nl;
    r.s = p.s; r.seg = p.s - ps; ps = p.s;
  });
  return { def, start, rings, path, len: last.s };
}

// --------------------------------------------------------------- AI pilot: pure pursuit along the flight line
export class PilotBrain {
  constructor(mgr, v, char, skill, off) {
    this.mgr = mgr; this.v = v; this.char = char; this.skill = skill; this.off = off;
    this.k = 0; this.i = 0; this.best = 1e9; this.time = 0; this.done = false; this.crashed = false;
    this.px = v.x; this.py = v.y; this.pz = v.z;
  }
  get progress() { return this.mgr.progressOf(this.k, this.v); }
  update(dt) {
    const v = this.v, M = this.mgr, R = M.race;
    if (!R || v.destroyed || v.driver !== this.char) { if (v.destroyed && !this.crashed && !this.done && R) { this.crashed = true; M.say(`${this.name} crashed out! 💥`); } return; }
    if (M.state === 'grid') { autopilot(v, v.x + 100, 0, v.z, 0, dt, true); return; }
    if (M.state === 'done' && !this.done) this.done = true; // race over: just fly on
    const path = R.course.path, rings = R.course.rings;
    // where are we on the line (search ahead of where we were)
    let bi = this.i, bd = 1e18;
    for (let j = Math.max(0, this.i - 4); j < Math.min(path.length, this.i + 50); j++) { const p = path[j], d = (p.x - v.x) ** 2 + (p.y - v.y) ** 2 * 0.5 + (p.z - v.z) ** 2; if (d < bd) { bd = d; bi = j; } }
    this.i = bi;
    const V = Math.max(30, v.vel ? v.vel.length() : 30);
    // past the end of the line (finished): circle over the airfield until the race is cleared away
    if (bi >= path.length - 3 && !v.grounded) { guide(v, -1000, 160, -1430, 55); return; }
    const la = Math.round(V * 1.1 / STEP), t = path[Math.min(path.length - 1, bi + la)], u = path[Math.min(path.length - 1, bi + la + 1)];
    // fly a little to the side of the line (the field spreads out), keeping the speed up with a light rubber band
    const hx = u.x - t.x, hz = u.z - t.z, hl = Math.hypot(hx, hz) || 1;
    const me = R.player, gap = me.done || this.done ? 0 : M.progressOf(me.k, me.v) - this.progress;
    let cruise = 64 * this.skill * clamp(1 + gap * 0.05, 0.9, 1.12);
    // ease off for the tight turns coming up (a hard turn at 60° of bank wants a slower plane)
    for (let j = bi; j < Math.min(path.length, bi + 70); j += 2) { const p = path[j]; cruise = Math.min(cruise, Math.sqrt(p.r * 9.81 * 1.6 + 2 * 2 * (p.s - path[bi].s))); }
    cruise = Math.max(cruise, 42);
    const gx = t.x - hz / hl * this.off[0], gy = t.y + this.off[1], gz = t.z + hx / hl * this.off[0];
    // take off for real, then fly the line (guided)
    if (v.grounded || v.y < 6 || !v.parts.wingL || !v.parts.wingR) autopilot(v, gx, Math.max(gy, 30), gz, cruise, dt, false, true);
    else guide(v, gx, gy, gz, cruise);
    if (this.done) return;
    this.time += dt;
    // through the ring? (or flew right past it)
    const ring = rings[this.k];
    const d = Math.hypot(v.x - ring.x, v.y - ring.y, v.z - ring.z);
    this.best = Math.min(this.best, d);
    if (M.crossed(ring, this.px, this.py, this.pz, v.x, v.y, v.z, RING_R * 1.8) || (bi > ring.pi + 3 && this.best < 50)) {
      this.k++; this.best = 1e9;
      if (this.k >= rings.length) { this.done = true; M.finish(this, this.time); }
    } else if (bi > ring.pi + 25) { // missed it by a mile: the line will bring us round again
      this.i = Math.max(0, ring.pi - 40);
    }
    this.px = v.x; this.py = v.y; this.pz = v.z;
  }
}

// --------------------------------------------------------------- the manager
export class AirRaces {
  constructor(scene) {
    this.scene = scene;
    this.state = 'idle';
    this.race = null;
    this.show = G.raceShow; // the camera, the countdown and the racing HUD (raceshow.js)
    this.tag = document.createElement('div'); this.tag.className = 'ringtag'; this.tag.style.display = 'none';
    (document.getElementById('tags') || document.getElementById('hud')).appendChild(this.tag);
    // ring look: one torus + a faint disc, shared materials per state
    const tb = new GeoBuilder();
    torus(tb, RING_R, 0.9, 40, 8);
    this.ringGeo = tb.build();
    const db = new GeoBuilder();
    disc(db, RING_R - 0.6, 32);
    this.discGeo = db.build();
    const mk = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
    this.mat = { next: mk(0xffd23f, 0.95), then: mk(0x4dd8ff, 0.5), later: mk(0xffffff, 0.16), finish: mk(0x3dff8b, 0.95), disc: mk(0xffd23f, 0.1) };
    this.tonyT = 0; this.tonyBusy = false; this.tonyWait = 0;
    this.v3 = new THREE.Vector3();
    this.lobby = null;                    // an online race I'm hosting: { rid, def, lined: [[id, name]], t }
    this.invites = new Map();             // online races other people host: rid -> { rid, host, hostName, def, lined, t }
    this.joined = null;                   // the rid of somebody else's race I've joined
  }
  // Plane Races are for people with a hangar: one at MIA, or a bunker with the Underground Hangar
  hasHangar() {
    const d = G.save.data, B = G.bases;
    return (d.hangars || []).length > 0 || (d.airfields || []).length > 0 || !!(B && B.list.some((b) => B.owned(b) && B.ups(b.id).includes('hangar')));
  }
  online() { return !!(G.net && G.net.connected); }
  myName() { return G.save.data.name || 'Pilot'; }
  whyNot() {
    return G.police.stars > 0 ? 'Lose the cops first' : G.missions && G.missions.active ? 'Finish your job first' : G.races && G.races.active ? 'You\'re in a street race'
      : G.heists && G.heists.job ? 'You\'re on a heist' : this.race ? 'You\'re already racing' : G.bases && (G.bases.at || G.bases.ride) ? 'Get out of the bunker first' : null;
  }
  // ---------------------------------------------- online: host, join, go
  send(m) { if (this.online()) G.net.send(Object.assign({ t: 'air' }, m)); }
  host(def) {
    if (!def || this.lobby || this.joined || this.why()) return;
    if (!this.online()) { this.start(def); return; }
    const rid = (G.net.myId || 'me') + ':' + Date.now().toString(36);
    this.lobby = { rid, def, lined: [[G.net.myId, this.myName()]], t: LOBBY_T };
    this.send({ ev: 'host', rid, c: def.id, name: this.myName(), left: LOBBY_T });
    this.say(`You're hosting ${def.name}. Everyone online with a hangar got the invite: tap Start when they're in.`);
    bus.emit('sound', 'ui');
  }
  why() { const w = this.whyNot(); if (w) G.ui.toast('✈️ ' + w); return w; }
  cancelHost() { const L = this.lobby; if (!L) return; this.lobby = null; this.send({ ev: 'off', rid: L.rid }); G.ui.toast('✈️ Race called off', 0, 'race'); }
  joinOnline(rid) {
    const inv = this.invites.get(rid);
    if (!inv || this.lobby || this.joined || this.why()) return;
    this.joined = rid;
    this.send({ ev: 'join', rid, name: this.myName() });
    G.ui.toast(`✈️ You're on ${inv.hostName}'s race. Wait for the start`, 3000, 'race');
  }
  leaveOnline() { const rid = this.joined; if (!rid) return; this.joined = null; this.send({ ev: 'unjoin', rid }); }
  hostGo() {
    const L = this.lobby;
    if (!L || this.race) return;
    if (this.why()) return;
    this.lobby = null;
    const racers = L.lined.slice(0, 10);
    this.send({ ev: 'go', rid: L.rid, c: L.def.id, racers });
    this.start(L.def, { rid: L.rid, racers });
  }
  onNet(m) {
    const from = m.from, me = G.net && G.net.myId;
    if (from === me) return;
    const L = this.lobby, def = COURSES.find((c) => c.id === m.c);
    switch (m.ev) {
      case 'host': {
        if (!def || !this.hasHangar()) return;
        this.invites.set(m.rid, { rid: m.rid, host: from, hostName: String(m.name || 'A pilot').slice(0, 20), def, lined: [[from, m.name]], t: clamp(+m.left || LOBBY_T, 5, LOBBY_T) });
        G.ui.toast(`✈️ ${m.name || 'A pilot'} is hosting a Plane Race: ${def.name}. Join in the Race app`, 5000, 'race');
        this.say(`${m.name || 'A pilot'} is hosting ${def.name}. Race app → Plane Races to join.`);
        bus.emit('sound', 'ping');
        break;
      }
      case 'join': if (L && L.rid === m.rid && !L.lined.some((r) => r[0] === from) && L.lined.length < 10) { L.lined.push([from, String(m.name || 'Pilot').slice(0, 20)]); this.send({ ev: 'lined', rid: L.rid, lined: L.lined, left: Math.round(L.t) }); G.ui.toast(`✈️ ${m.name || 'A pilot'} is on your race`, 0, 'race'); bus.emit('sound', 'ui'); } break;
      case 'unjoin': if (L && L.rid === m.rid) { L.lined = L.lined.filter((r) => r[0] !== from); this.send({ ev: 'lined', rid: L.rid, lined: L.lined, left: Math.round(L.t) }); } break;
      case 'lined': { const inv = this.invites.get(m.rid); if (inv && inv.host === from && Array.isArray(m.lined)) { inv.lined = m.lined.slice(0, 10); inv.t = clamp(+m.left || inv.t, 1, LOBBY_T); } break; }
      case 'off': { const inv = this.invites.get(m.rid); if (inv && inv.host === from) { this.invites.delete(m.rid); if (this.joined === m.rid) { this.joined = null; G.ui.toast(`✈️ ${inv.hostName} called off the race`, 0, 'race'); } } break; }
      case 'go': {
        const inv = this.invites.get(m.rid);
        this.invites.delete(m.rid);
        if (!inv || inv.host !== from || this.joined !== m.rid) return;
        this.joined = null;
        const racers = (Array.isArray(m.racers) ? m.racers : []).slice(0, 10);
        if (!racers.some((r) => r[0] === me)) return;
        if (this.whyNot()) { this.send({ ev: 'res', rid: m.rid, time: null }); return; }
        this.start(inv.def, { rid: m.rid, racers });
        break;
      }
      case 'k': case 'res': {
        const R = this.race, h = R && R.rid === m.rid && R.humans.get(from);
        if (!h) return;
        if (m.ev === 'k') { h.k = clamp(+m.k || 0, h.k, R.course.rings.length); return; }
        if (h.done || h.crashed) return;
        if (typeof m.time === 'number' && m.time > 0) { h.done = true; h.k = R.course.rings.length; this.finish(h, m.time); } else h.crashed = true;
        break;
      }
    }
  }
  get active() { return !!this.race && (this.state === 'grid' || this.state === 'racing'); }
  say(text) { G.phone.ensureThread('pilots', 'MIA Pilots', '✈️', '#1d6fd8'); G.phone.message('pilots', text, null, 'Tower'); }

  // ---------------------------------------------- the planning board (called from places.update, where prompts live)
  ownedHangars() { return (G.save.data.hangars || []).map((id) => A.hangars.find((h) => h.id === id)).filter(Boolean); }
  prompt() {
    const pc = G.player.char;
    if (pc.vehicle || this.race) return;
    for (const h of this.ownedHangars()) {
      const bp = boardPos(h);
      if (dist(pc.x, pc.z, bp.x + 1.3, bp.z) < 2.6 && pc.y < 3) { G.places.setPrompt('✈️ Planning board: Plane Races', () => this.openBoard(), [bp.x + 1.3, bp.z]); return; }
    }
  }
  openBoard() {
    const d = G.save.data, rec = d.airRecords || {};
    const why = this.whyNot();
    const rows = COURSES.map((c) => {
      const co = buildCourse(c);
      return `<div class="ar-c"><div><b>${escapeHtml(c.name)}</b><small>${escapeHtml(c.desc)}</small>
        <small class="ar-s">${co.rings.length} rings · ${(co.len / 1000).toFixed(1)} km · 1st ${fmtMoney(c.prize)}${rec[c.id] ? ` · your best ${fmtTime(rec[c.id])}` : ''}</small></div>
        <button class="ar-go" data-c="${c.id}" ${why ? 'disabled' : ''}>Fly</button></div>`;
    }).join('');
    G.ui.dialog(`<h2>✈️ Plane Races</h2><p class="muted">You and 4 pilots line up on runway 09/27 in identical Corkscrew 300 stunt planes. Take off and fly through every ring in order: the next one glows yellow, the finish is green. Hit something with a wing and it's gone.</p>
      ${why ? `<p class="ar-why">⚠ ${escapeHtml(why)}</p>` : ''}<div class="ar-list">${rows}</div>
      <p class="muted">${how('Hold the gas to take off. Stick left and right to turn, down to climb, up to sink', 'Hold W to take off · A/D turn · Shift climb · Space sink · S slow down', 'Hold {R2} to take off. Left stick to turn, back to climb, forward to sink. {L2} slows down')}</p>`, (root) => {
      root.querySelectorAll('.ar-go').forEach((b) => b.addEventListener('click', () => { G.ui.closeDialog ? G.ui.closeDialog() : null; this.start(COURSES.find((c) => c.id === b.dataset.c)); }));
    }, true);
  }

  // ---------------------------------------------- start: grid on the runway, 4 AI pilots
  start(def, online = null) {
    if (!def || this.race) return;
    const P = G.player, pc = P.char;
    if (G.ui.dialogOpen && G.ui.closeDialog) G.ui.closeDialog();
    G.ui.fade();
    if (pc.vehicle) P.exitVehicle(false);
    const course = buildCourse(def);
    const R = this.race = { course, def, t: 0, count: 0, pilots: [], results: [], meshes: [], doneT: 0, rid: online ? online.rid : null, humans: new Map() };
    const me = G.net && G.net.myId;
    if (online) online.racers.forEach(([id, name]) => { if (id !== me) R.humans.set(id, { id, name: String(name || 'Pilot'), k: 0, done: false, crashed: false, isHuman: true }); });
    // clear the runway
    for (const o of [...G.vehicles.list]) if (!o.owned && !o.keep && !o.static && o.kind !== 'plane' && Math.abs(o.z - RW.z) < 40 && o.x < RW.x0 + 300) G.vehicles.remove(o);
    const yaw = Math.PI / 2, x0 = RW.x0 + 80;
    const slots = [[x0, -13], [x0, 0], [x0, 13], [x0 - 28, -6.5], [x0 - 28, 6.5], [x0 - 56, -13], [x0 - 56, 0], [x0 - 56, 13], [x0 - 84, -6.5], [x0 - 84, 6.5]];
    // online: everyone gets the grid slot of their place in the line-up; against the AI, somewhere in the first five
    const mine = online ? Math.max(0, online.racers.findIndex((r) => r[0] === me)) : Math.floor(Math.random() * 5);
    const spawn = (s, paint) => { const v = G.vehicles.spawn('stunt', s[0], RW.z + s[1], yaw, paint); v.keep = true; v.racer = true; v.airport = true; v.frozen = true; v.update(0); v.frozen = true; return v; };
    const paints = PAINT.slice().sort(() => Math.random() - 0.5);
    const pv = spawn(slots[mine], paints[0]);
    pc.x = pv.x; pc.z = pv.z; pc.y = 0; P.trans = null; pc.pose.sitBlend = 1; pc.pose.mount = 0;
    P.enterVehicle(pv); pv.placeDriver(pc);
    R.player = { v: pv, k: 0, time: 0, done: false, away: 0, isPlayer: true, name: 'You', px: pv.x, py: pv.y, pz: pv.z };
    const names = PILOTS.slice().sort(() => Math.random() - 0.5);
    let k = 0;
    for (let i = 0; i < 5 && k < (R.humans.size ? 0 : AI_N); i++) {
      if (i === mine) continue;
      const v = spawn(slots[i], paints[k + 1]);
      const look = randomPedLook();
      const ch = new Character(look.model, v.x, v.z, yaw);
      Object.assign(ch, { paint: look.paint, paint2: look.paint2, skin: look.skin, keep: true, racer: true });
      ch.vehicle = v; v.driver = ch;
      ch.brain = new PilotBrain(this, v, ch, rand(0.92, 1.04), [slots[i][1] * 0.35, rand(-3, 3)]);
      ch.brain.name = names[k][0];
      G.npc.add(ch);
      R.pilots.push(ch.brain);
      k++;
    }
    // the rings
    R.ringMeshes = course.rings.map(() => {
      const g = new THREE.Group();
      const ring = new THREE.Mesh(this.ringGeo, this.mat.later), disc = new THREE.Mesh(this.discGeo, this.mat.disc);
      ring.renderOrder = 6; disc.renderOrder = 5; g.add(ring); g.add(disc);
      this.scene.add(g);
      return { g, ring, disc };
    });
    course.rings.forEach((r, i) => { const m = R.ringMeshes[i].g; m.position.set(r.x, r.y, r.z); m.rotation.y = Math.atan2(r.nx, r.nz); });
    this.state = 'grid';
    G.minimap.clearRoute();
    // the same start as on the road: down from the sky, past every plane, and in behind yours
    const cars = [], add = (i, o) => cars.push({ pos: i + 1, side: i % 2 ? 1 : -1, at: { x: slots[i][0], y: 0, z: RW.z + slots[i][1], yaw }, ...o });
    if (online) online.racers.forEach(([id, name], i) => { if (slots[i]) add(i, { me: id === me, name: id === me ? this.myName() : String(name || 'Pilot'), v: id === me ? pv : () => { const h = R.humans.get(id); return h ? this.humanVeh(h) : null; } }); }); else add(mine, { me: true, name: this.myName(), v: pv });
    for (const p of R.pilots) add(slots.findIndex((q) => dist(q[0], RW.z + q[1], p.v.x, p.v.z) < 1), { name: p.name, v: p.v });
    cars.sort((a, b) => a.pos - b.pos); R.total = INTRO + T.hold;
    this.show.begin({ air: true, cars, yaw, x: x0, z: RW.z, depth: 30, col: THEME.air, name: def.name, sub: ['Plane race', `${course.rings.length} rings`, `${(course.len / 1000).toFixed(1)} km`] });
    G.ui.toast(how('✈️ Hold the gas on GO: it lifts off by itself', '✈️ Hold W on GO: it lifts off by itself. Shift climbs, Space sinks', '✈️ Hold {R2} on GO: it lifts off by itself. Pull the left stick back to climb'), 15000);
  }

  // ring crossing: the segment p0→p1 goes through the ring's plane within r of its centre
  crossed(ring, x0, y0, z0, x1, y1, z1, r) {
    const s0 = (x0 - ring.x) * ring.nx + (z0 - ring.z) * ring.nz, s1 = (x1 - ring.x) * ring.nx + (z1 - ring.z) * ring.nz;
    if ((s0 < 0) === (s1 < 0) || s0 === s1) return false;
    const t = s0 / (s0 - s1);
    const x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t, z = z0 + (z1 - z0) * t;
    return Math.hypot(x - ring.x, y - ring.y, z - ring.z) < r;
  }
  // rings passed + how far along the leg to the next one
  progressOf(k, v) {
    const rings = this.race.course.rings;
    if (k >= rings.length || !v) return k;
    const r = rings[k], d = Math.hypot(v.x - r.x, v.y - r.y, v.z - r.z);
    return k + clamp(1 - d / Math.max(r.seg, 1), 0, 0.99);
  }

  // ---------------------------------------------- per frame
  update(dt) {
    this.tonyHint(dt);
    if (this.lobby) { this.lobby.t -= dt; if (!this.online()) this.lobby = null; else if (this.lobby.t <= 0) { if (this.lobby.lined.length > 1 && !this.whyNot()) this.hostGo(); else this.cancelHost(); } }
    for (const [rid, inv] of this.invites) { inv.t -= dt; if (inv.t < -20 || !this.online() || !G.net.remotes.has(inv.host)) { this.invites.delete(rid); if (this.joined === rid) this.joined = null; } }
    const R = this.race;
    if (!R) return;
    R.t += dt;
    if (this.state === 'grid') {
      const left = R.total - R.t; this.show.tick(left);
      if (left <= 0) {
        this.state = 'racing'; R.t = 0; this.show.go();
        R.player.v.frozen = false;
        for (const p of R.pilots) p.v.frozen = false;
      }
    }
    if (this.state === 'racing') this.updatePlayer(dt);
    if (this.state === 'done') { R.doneT += dt; if (this.show.next || R.doneT > (this.show.offer ? 15 : 8)) { this.cleanup(); G.cg.midgame(); } }
    if (this.race) { this.updateRings(); this.updateHud(); }
  }
  updatePlayer(dt) {
    const R = this.race, me = R.player, pc = G.player.char, v = me.v;
    if (me.done) return;
    me.time += dt;
    if (v.destroyed) return this.end('crash');
    if (pc.vehicle !== v) { me.away += dt; if (me.away > 6) return this.end('dnf'); } else me.away = 0;
    const ring = R.course.rings[me.k];
    if (ring && this.crossed(ring, me.px, me.py, me.pz, v.x, v.y, v.z, RING_R + 1.5)) {
      me.k++;
      if (R.rid) this.send({ ev: 'k', rid: R.rid, k: me.k });
      bus.emit('sound', me.k >= R.course.rings.length ? 'cash' : 'ui');
      if (me.k >= R.course.rings.length) { me.done = true; this.finish(me, me.time); }
      else { this.show.flash('cp'); if (me.k === R.course.rings.length - 1) this.show.call('FINAL RING', '', 'hot'); }
    } else if (ring && this.crossed(ring, me.px, me.py, me.pz, v.x, v.y, v.z, RING_R * 4)) { G.ui.toast('❌ Missed the ring: turn around and fly through it'); bus.emit('sound', 'click'); }
    me.px = v.x; me.py = v.y; me.pz = v.z;
  }
  updateRings() {
    const R = this.race, k = R.player.k, n = R.course.rings.length;
    R.ringMeshes.forEach((m, i) => {
      const show = i >= k && i < k + 4 && this.state !== 'done';
      m.g.visible = show;
      if (!show) return;
      const last = i === n - 1;
      m.ring.material = i === k ? (last ? this.mat.finish : this.mat.next) : i === k + 1 ? this.mat.then : this.mat.later;
      m.disc.visible = i === k;
      if (i === k) { const s = 1 + Math.sin(G.t * 5) * 0.04; m.ring.scale.set(s, s, 1); } else m.ring.scale.set(1, 1, 1);
    });
    this.mat.disc.color.setHex(k === n - 1 ? 0x3dff8b : 0xffd23f);
  }
  humanVeh(h) { const r = G.net && G.net.remotes && G.net.remotes.get(h.id); return r && r.veh && r.veh.kind === 'plane' ? r.veh : null; }
  standings() {
    const R = this.race;
    for (const h of R.humans.values()) h.v = this.humanVeh(h);
    const all = [R.player, ...R.pilots, ...R.humans.values()];
    const done = R.results.map((r) => r.who);
    const rest = all.filter((a) => !done.includes(a)).sort((a, b) => (a.crashed ? -1 : this.progressOf(a.k, a.v)) < (b.crashed ? -1 : this.progressOf(b.k, b.v)) ? 1 : -1);
    return [...done, ...rest];
  }
  updateHud() {
    const R = this.race, me = R.player, v = me.v, cam = G.camera;
    if (this.state === 'done' || me.done || !v || (this.state === 'grid' && this.show.phase !== 'settle')) { this.tag.style.display = 'none'; return; }
    const ring = R.course.rings[me.k];
    const st = this.standings(), pos = st.indexOf(me) + 1;
    const d = ring ? Math.round(Math.hypot(v.x - ring.x, v.y - ring.y, v.z - ring.z)) : 0;
    const dy = ring ? Math.round(ring.y - v.y) : 0;
    if ((this.hudT = (this.hudT || 0) - (G.dt || 0)) <= 0) {
      this.hudT = 0.08; const n = R.course.rings.length, id = (a) => (a.isPlayer ? 'me' : a.id || a.name), of = (a) => (a.done ? n : this.progressOf(a.k, a.v));
      const a = ring ? angDiff(Math.atan2(ring.x - v.x, ring.z - v.z), v.yaw) : 0, side = Math.abs(a) > 0.45, kind = me.k === n - 1 && !side ? 'fin' : side ? (Math.abs(a) > 1.2 ? 'turn' : 'bend') : Math.abs(dy) > 22 ? (dy > 0 ? 'up' : 'dn') : 'go';
      this.show.draw({ pos, n: st.length, lap: [Math.min(me.k + 1, n), n, 'RING'], time: this.state === 'racing' ? me.time : 0, turn: ring ? { kind, flip: side && a > 0, d: Math.round(d / 10) * 10, k: clamp(1 - d / 500, 0, 1) } : null, warn: v.y < 15 && v.vel && v.vel.y < -4 && !v.grounded ? 'Pull up' : me.away ? 'Get back in' : '',
        tower: st.slice(0, 7).map((q, i) => ({ id: id(q), p: i + 1, name: q.isPlayer ? 'You' : q.name, gap: q.crashed ? 'Out' : `${Math.min(n, q.k)}/${n}`, me: q.isPlayer, out: q.crashed })), prog: st.filter((q) => !q.crashed).map((q) => ({ id: id(q), k: of(q) / n, me: q.isPlayer })) });
    }
    // a marker on screen over the next ring (pinned to the screen edge when it's off-screen or behind you)
    if (!ring || !cam) { this.tag.style.display = 'none'; return; }
    const p = this.v3.set(ring.x, ring.y, ring.z).project(cam);
    let sx = p.x, sy = p.y;
    const behind = p.z > 1;
    if (behind) { sx = -sx; sy = -sy; }
    const off = behind || Math.abs(sx) > 0.95 || Math.abs(sy) > 0.9;
    if (off) { const m = Math.max(Math.abs(sx) / 0.92, Math.abs(sy) / 0.86, 1e-3); sx /= m; sy /= m; }
    this.tag.style.display = 'block';
    this.tag.classList.toggle('edge', off);
    this.tag.classList.toggle('fin', me.k === R.course.rings.length - 1);
    this.tag.textContent = `${me.k === R.course.rings.length - 1 ? '🏁' : '◎'} ${d} m`;
    this.tag.style.transform = `translate(${(sx * 0.5 + 0.5) * innerWidth}px, ${(-sy * 0.5 + 0.5) * innerHeight}px) translate(-50%, -50%)`;
  }

  // ---------------------------------------------- results
  finish(who, time) {
    const R = this.race;
    if (!R || R.results.some((r) => r.who === who)) return;
    R.results.push({ who, time });
    if (who.isPlayer) this.end('finished');
  }
  end(how) {
    const R = this.race;
    if (!R || this.state === 'done') return;
    this.state = 'done'; R.doneT = 0;
    this.tag.style.display = 'none';
    const st = this.standings(), pos = st.indexOf(R.player) + 1;
    const prize = how === 'finished' ? Math.round(R.def.prize * ([1, 0.5, 0.25][pos - 1] || 0)) : 0;
    if (R.rid) this.send({ ev: 'res', rid: R.rid, time: how === 'finished' ? R.player.time : null });
    const old = (G.save.data.airRecords || {})[R.def.id], ok = how === 'finished', tOf = (a) => { const r = R.results.find((x) => x.who === a); return r ? fmtTime(r.time) : a.crashed || (a.isPlayer && !ok) ? 'Out' : 'Flying'; };
    this.show.finish({ dnf: !ok, win: ok && pos === 1 && st.length > 1, title: how === 'crash' ? 'Crashed' : !ok ? 'Did not finish' : pos === 1 ? 'You win!' : `${pos}${['st', 'nd', 'rd'][pos - 1] || 'th'} place`, sub: ok ? `${R.def.name} · ${fmtTime(R.player.time)}${old && R.player.time < old ? ' · your best yet' : ''}` : R.def.name,
      rows: st.slice(0, 8).map((q, i) => ({ pos: i + 1, name: q.isPlayer ? 'You' : q.name, time: tOf(q), me: q.isPlayer })), foot: prize ? '+' + fmtMoney(prize) : '', prize });
    bus.emit('sound', !ok ? 'failed' : pos === 1 ? 'passed' : 'racego');
    const d = G.save.data;
    if (prize) { G.save.addMoney(prize); bus.emit('sound', 'cash'); }
    if (how === 'finished') {
      d.airRecords = d.airRecords || {};
      if (!d.airRecords[R.def.id] || R.player.time < d.airRecords[R.def.id]) d.airRecords[R.def.id] = R.player.time;
    }
    d.stats.airRaces = (d.stats.airRaces || 0) + 1;
    if (pos === 1 && how === 'finished') d.stats.airWins = (d.stats.airWins || 0) + 1;
    G.save.dirty();
    const lines = st.map((a, i) => { const r = R.results.find((x) => x.who === a); return `${i + 1}. ${a.isPlayer ? 'You' : a.name}${r ? ' ' + fmtTime(r.time) : a.crashed ? ' (crashed)' : a.isHuman ? ' (still flying)' : ''}`; });
    setTimeout(() => this.say(`${R.def.name} results: ${lines.join(' · ')}`), 1500);
  }
  cleanup() {
    this.show.over();
    const R = this.race;
    if (!R) return;
    for (const m of R.ringMeshes) this.scene.remove(m.g);
    for (const p of R.pilots) {
      const v = p.v;
      if (v === G.player.char.vehicle) continue;
      G.npc.remove(p.char);
      if (!v.removed) G.vehicles.remove(v);
    }
    // your race plane is yours to land (it goes away like any other plane once you leave it)
    const pv = R.player.v;
    if (pv) { pv.keep = false; pv.racer = false; pv.frozen = false; }
    this.race = null; this.state = 'idle';
    this.tag.style.display = 'none';
  }

  // ---------------------------------------------- Tony: ask nicely and Hangar 4 is yours
  tonyHasGiven() { return (G.save.data.hangars || []).includes('h4'); }
  tonyHint(dt) {
    const d = G.save.data;
    if (d.tonyHint || this.tonyHasGiven() || !G.started) return;
    this.tonyT += dt;
    if (this.tonyT < 150 || this.race || (G.missions && G.missions.active) || (G.facetime && G.facetime.active)) return;
    d.tonyHint = true; G.save.dirty();
    G.phone.message('tony', 'Kid. You fly? The pilots at MIA race out of the hangars, there\'s a planning board in every one. I got a spare hangar... if somebody asked me nicely. 🦩');
  }
  // the three replies shown in Tony's thread (null when there's nothing to ask)
  tonyOptions() {
    if (this.tonyHasGiven() || this.tonyBusy) return null;
    if (this.tonyWait > Date.now()) return { wait: Math.ceil((this.tonyWait - Date.now()) / 1000) };
    if (!this.tonyOrder) this.tonyOrder = [0, 1, 2].sort(() => Math.random() - 0.5);
    return { list: this.tonyOrder.map((i) => ({ i, text: TONY_ASK[i].text })) };
  }
  askTony(i) {
    const o = TONY_ASK[i];
    if (!o || this.tonyHasGiven() || this.tonyBusy || this.tonyWait > Date.now()) return;
    this.tonyBusy = true; this.tonyOrder = null;
    G.phone.myMessage('tony', o.text);
    setTimeout(() => {
      this.tonyBusy = false;
      if (!o.nice) {
        this.tonyWait = Date.now() + 15000;
        G.phone.message('tony', o.reply);
        setTimeout(() => G.phone.open && G.phone.app === 'thread' && G.phone.render(), 15100);
        return;
      }
      const d = G.save.data, h = A.hangars.find((x) => x.id === 'h4');
      d.hangars = d.hangars || [];
      if (!d.hangars.includes('h4')) { d.hangars.push('h4'); G.save.dirty(); bus.emit('sound', 'cash'); bus.emit('hangarBought', 'h4'); }
      G.phone.message('tony', 'Now THAT\'s how you talk to Tony Flamingo. 🦩 Hangar 4 at MIA is yours, jet included. Don\'t scratch it.', { x: h.x, z: h.z, label: '🛩️ Hangar 4' });
      setTimeout(() => G.phone.message('tony', 'The planning board in the back is where the pilots sign up for Plane Races. Go win me some money.'), 2500);
    }, 1800);
  }
}

const TONY_ASK = [
  { nice: true, text: 'Hey Tony 🙏 Sorry to bother you. If you ever had a spare hangar at MIA I\'d be really grateful. Thank you for everything, honestly.' },
  { text: 'Tony, I need a hangar at the airport. Sort it out.', reply: '"Sort it out"? Who am I, your butler? Ask me properly, kid.' },
  { text: 'Yo Flamingo 😤 give me a hangar. You owe me after all those jobs.', reply: 'I owe YOU? I own half the cops in this town. Try that again with some manners.' },
];

// ring: a torus standing up in the local XY plane (facing +z)
function torus(b, R, r, N, M) {
  const P = (i, j) => { const a = i / N * Math.PI * 2, c = j / M * Math.PI * 2, rr = R + Math.cos(c) * r; return [Math.cos(a) * rr, Math.sin(a) * rr, Math.sin(c) * r]; };
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) b.quad(P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1), 0xffffff, 255);
}
function disc(b, R, N) {
  for (let i = 0; i < N; i++) { const a0 = i / N * Math.PI * 2, a1 = (i + 1) / N * Math.PI * 2; b.tri([0, 0, 0], [Math.cos(a0) * R, Math.sin(a0) * R, 0], [Math.cos(a1) * R, Math.sin(a1) * R, 0], 0xffffff, 255); }
}
