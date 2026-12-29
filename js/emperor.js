// The Sky Emperor as a thing you live with: her ramp, the rooms you walk around in while she stands or flies, the
// autopilot that keeps her up there, three turrets worked from seats inside, a bay for one car (which can go out of the
// back in the air, on parachutes), and calling her to you. Flying is vtol.js, the model emperormodel.js, walking about on
// her decks.js, the Master Terminal ironveil.js, her hangar skyhangar.js.
// Online whoever flew her last runs her: everybody else walks about on their copy, sits at the turrets, and can take the
// stick from the autopilot (then their game runs her).
import * as THREE from './three.js';
import { G, bus, clamp, smooth, angDiff, dist, how, escapeHtml } from './game.js';
import { DECKS, world, local } from './decks.js';
import { TURRETS, RAMPFLOOR, CARWALL, BAY, HINGE, RAMP, DOWN, FY, at } from './emperormodel.js';
import { engage } from './vtol.js';
import { Vehicle, VEH } from './vehicles.js';
import { canopy, cargoRig } from './moves.js';
import { WEAPONS } from './weapons.js';

const PI = Math.PI, BASE = DECKS.emperor, TIP = -HINGE[1] + RAMP * Math.cos(DOWN), OUT = -14.7; // where the ramp ends; where a car lines up
const _m = new THREE.Matrix4(), _i = new THREE.Matrix4(), _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _w = new THREE.Color(1, 1, 1);
const aboard = (K) => K && K.v.def.vtol && K.y < 3.9;
export const fits = (v) => (v.kind === 'car' || v.kind === 'bike') && !v.def.hop && v.def.len <= 5.75 && v.def.wid <= 2.3;
// how high the bay's floor or the ramp is at some z; below the ramp it's the ground
const floorZ = (z) => (z > HINGE[1] ? FY : z < -TIP ? 0.02 : FY + (HINGE[1] - z) * Math.tan(DOWN));

export class Emperor {
  constructor() {
    this.ship = null;             // the one this game runs
    this.ships = []; this.near = false; this.gun = -1; this.cd = 0; this.side = 1; this.zoom = 0; this.cabin = false;
    this.load = null; this.roll = null; this.drops = []; this.waits = new Map(); this.zone = { k: 0.42, emperor: true };
    this.el = document.createElement('div'); this.el.id = 'emp'; this.el.innerHTML = '<div class="em-bar"><b></b><span></span><i></i></div><div class="em-gun"><u></u><div class="em-x"><i></i><i></i><i></i><i></i></div><p></p></div>'; document.body.appendChild(this.el);
    this.bar = this.el.querySelector('.em-bar'); this.sight = this.el.querySelector('.em-gun');
    bus.on('exitVehicle', (v) => { if (!v.def.vtol) return; if (v.destroyed || v.broken) return; if (v.grounded) { v.ap = null; return; } engage(v); const c = G.player.char; if (c.deck && c.deck.v === v) this.say(v, true); });
    bus.on('enterVehicle', (v) => { if (v.def.vtol) { v.ap = null; this.ship = v; this.tips(v); } });
    bus.on('vehicleBroken', (v) => { if (v.def.vtol && !v.grounded && this.with(v)) { v.rampTo = 1; v.ap = null; G.ui.bigText('MAYDAY', '#ff3b3b', 'She\'s going down. Out over the ramp!'); } });
    bus.on('vehicleDestroyed', (v) => { if (v !== this.ship) return; this.ship = null; v.doneT = 40; const b = v.bayCar; if (b) this.unload(v, true); if (this.rec.owned) G.ui.toast('Insurance: the Sky Emperor is back in your hangar', 0, 'zcar'); bus.emit('emperorLost', v); });
    bus.on('emperorDown', (v) => { if (this.with(v)) G.ui.toast('AutoPilot: we\'re down'); }); bus.on('emperorThere', (v, a) => { if (this.with(v)) G.ui.toast(a.land ? 'AutoPilot: we\'re here. Going down' : 'AutoPilot: we\'re here. Holding'); });
    bus.on('playerWasted', () => { this.gun = -1; }); bus.on('playerBusted', () => { this.gun = -1; });
  }
  get rec() { const d = G.save.data; return d.emperor || (d.emperor = { owned: false }); }
  with(v) { const c = G.player.char; return c.vehicle === v || !!(c.deck && c.deck.v === v) || !!(v.bayCar && c.vehicle === v.bayCar); }
  // the ship I'm on, flying or walking about
  get on() { const c = G.player.char; return c.deck && c.deck.v.def.vtol ? c.deck.v : c.vehicle && (c.vehicle.def.vtol ? c.vehicle : c.vehicle.inShip) || null; }
  shared() { const v = this.ship; return v && !v.removed && !v.destroyed && G.player.char.vehicle !== v ? v : null; }

  // ------------------------------------------------------------ having one
  bring(x, y, z, yaw, col) { // out of the hangar, into the air (or onto the hangar's floor)
    const v = G.vehicles.spawn('emperor', x, z, yaw, col === undefined ? this.rec.paint : col); v.y = y; v.keep = v.owned = true; v.noSync = true; v.ramp = v.rampTo = 0; v.grounded = false; v.spool = 1; this.refit(v); this.ship = v;
    const b = this.rec.car, own = b && G.save.data.garage.find((g) => g.id === b.id); if (b && (!b.id || own)) this.stow(v, b.type, b.paint, own); return v;
  }
  put(quiet) { const v = this.ship; if (!v) return; if (v.bayCar) { G.vehicles.remove(v.bayCar); if (v.bayCar.ownedRec) v.bayCar.ownedRec.out = false; } G.vehicles.remove(v); this.ship = null; if (!quiet) bus.emit('garageChanged'); }
  // somewhere she can come down: flat, free, close
  pad(x, z) {
    let best = null, bs = 1e9; const ok = (px, pz) => { for (const [ox, oz] of [[0, 0], [11, 0], [-11, 0], [0, 11], [0, -11], [7, 7], [-7, 7], [7, -7], [-7, -7]]) { const g = G.map.groundY(px + ox, pz + oz, 1); if (g < -1 || g > 0.6 || G.city.topAt(px + ox, pz + oz, 3.6) > 0.5) return false; } return true; };
    for (let r = 14; r < 190 && bs > r; r += 11) for (let k = 0; k < 16; k++) { const a = k / 16 * PI * 2 + r, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (r < bs && ok(px, pz)) { bs = r; best = [px, pz]; } }
    return best;
  }
  call() { // from the phone: she comes to you
    const P = G.player, c = P.char, say = (t) => G.ui.toast(t); if (!this.rec.owned) return say('You don\'t have a Sky Emperor yet'); if (G.ironveil && G.ironveil.run) return say('Not during a job'); if (P.interior || c.floorRef) return say('Step outside first');
    const len = this.lent(); if (len) return say(`${len} is flying her`); let v = this.ship; if (v && this.with(v)) return say('You\'re on her');
    if (v && Math.hypot(v.x - c.x, v.z - c.z) < 45 && v.grounded) return say('She\'s right there'); const p = this.pad(c.x, c.z); if (!v) { const h = G.hangar.hatch(); if (!h) return say('Your hangar has no way out yet'); v = this.bring(h.x, 34, h.z, 0); }
    const l = Math.hypot(v.x - c.x, v.z - c.z); if (l > 760) { const k = 640 / l; v.x = c.x + (v.x - c.x) * k; v.z = c.z + (v.z - c.z) * k; v.y = 150; v.grounded = false; v.spool = 1; } v.yaw = Math.atan2(c.x - v.x, c.z - v.z);
    v.rampTo = 0; engage(v, { m: 'goto', x: p ? p[0] : c.x, z: p ? p[1] : c.z, land: !!p, called: true }); say(p ? 'The Sky Emperor is on her way. She lands close by' : 'She\'s on her way, but there\'s no room to land here'); G.minimap.setRoute(p ? p[0] : c.x, p ? p[1] : c.z, 'Sky Emperor'); return true;
  }
  home() { const v = this.ship; if (!v) return; if (this.with(v)) { G.ui.toast('You\'re still on her'); return; } if (G.ironveil && G.ironveil.run) return; this.put(); G.ui.toast('The Sky Emperor is back in your hangar'); return true; }
  // a friend has her: their name
  lent() { for (const v of this.ships) if (v.remote && v.ownerId === (G.net && G.net.myId) && !v.removed) { const o = G.decks.owner(v); return o ? o.name : 'Somebody'; } return null; }

  // ------------------------------------------------------------ the ramp, and what you can stand on
  refit(v) {
    const down = (v.ramp || 0) > 0.93; v.planKey = down + ':' + !!v.bayCar; v.plan = { ...BASE, floors: BASE.floors.concat([[-9.5, 7.2, 2.1, 2.0, 4.28, 4.26, 0, 0]], down ? [RAMPFLOOR] : []), walls: BASE.walls.concat([[-0.72, 0.72, -0.5, 0.95, 4.2, 5.3]], v.bayCar ? [CARWALL] : []) };
    const K = G.player && G.player.char.deck; if (K && K.v === v && !down && K.y < 3.9 && K.z < -8.2) { K.z = -7.9; K.y = FY; K.x = clamp(K.x, -1.7, 1.7); } if (K && K.v === v && v.bayCar && K.y < 3.9 && Math.abs(K.x) < 1.24 && K.z > CARWALL[2] - 0.2 && K.z < CARWALL[3] + 0.2) K.x = K.x < 0 ? -1.45 : 1.45;
  }
  ramp(v, on = !v.rampTo) {
    const o = G.decks.owner(v); if (o) { G.net.send({ t: 'emp', to: v.remoteId, ev: 'ramp', on: on ? 1 : 0 }); return; }
    if (v.rampTo === (on ? 1 : 0) || v.frozen === 'lift') return; if (on && !v.grounded && Math.abs(v.speed) > 75) { G.ui.toast('Too fast to open the ramp'); return; } v.rampTo = on ? 1 : 0; bus.emit('sound', 'cardoor', v.x, v.z); bus.emit('sound', 'gatemotor', v.x, v.z); if (this.with(v)) G.pad.shake(0.35, 0.5, 1.4);
  }
  tilt(v) {
    if (v.broken || v.destroyed) return; if (!v.tiltTo && (v.grounded || v.alt < 12)) { G.ui.toast('Climb a little first: the rotors need room to come forward'); G.pad.shake(0, 0.5, 0.08); return; }
    v.tiltTo = v.tiltTo ? 0 : 1; bus.emit('sound', 'gatemotor', v.x, v.z); G.pad.shake(0.3, 0.35, 2.2); if (v.tiltTo) G.save.data.empTip2 || (G.save.data.empTip2 = 1, G.save.dirty(), G.ui.toast(how('She\'s a plane now. Stick up is faster, Up and Down climb and dive', 'She\'s a plane now. W faster, S slower, Shift climbs, Space dives, G back to a hover', 'She\'s a plane now. {R2} faster, {L2} slower, pull the left stick back to climb. {L3} back to a hover'), 7000));
  }
  tips(v) { const d = G.save.data; if (d.empTip) return; d.empTip = 1; G.save.dirty(); G.ui.toast(how('Up and Down to climb, the stick to go. Tilt turns her into a plane. Get up any time: the AutoPilot has her', 'Shift up, Space down, W and S to go. G tilts the rotors and she\'s a plane. F gets you up: the AutoPilot has her', '{R2} up, {L2} down, left stick to go. {L3} tilts the rotors and she\'s a plane. {t} gets you up: the AutoPilot has her'), 9000); }
  say(v, engaged) { const a = v.ap; if (a && engaged) G.ui.toast(a.m === 'orbit' ? 'AutoPilot on: she flies a wide circle here' : 'AutoPilot on: she holds this spot'); }

  // ------------------------------------------------------------ outside
  canBoard(v) { return v.remote ? !v.fly : v.grounded || v.y < 1.6 && Math.abs(v.speed) < 3; }
  knock(v) { const c = G.player.char; if (!((v.ramp || 0) > 0.93)) { if (v.rampTo) return true; this.ramp(v, true); return true; } if (c.swimming || local(v, c.x, c.y, c.z)[2] < -9) return G.decks.climb(v); G.ui.toast('The ramp is at the back'); return true; }
  doorPrompt(v) { const c = G.player.char; if ((v.ramp || 0) < 0.5 && !v.rampTo) G.places.setPrompt('Open the ramp (F)', () => this.knock(v)); else if (c.swimming && v.ramp > 0.93) G.places.setPrompt('Climb aboard (F)', () => G.decks.climb(v)); }
  // you don't walk through the hull
  wall(x, y, z) {
    for (const v of this.ships) {
      if (v.destroyed || Math.abs(v.x - x) > 16 || Math.abs(v.z - z) > 16) continue; const [lx, ly, lz] = local(v, x, y, z); if (ly > 4 || ly < -1.1) continue; const r = 0.3;
      for (const [hw, z0, z1] of [[lz > 7.4 ? Math.max(0.3, at(clamp(lz, 7, 12.3))[0]) : 2.95, -8.25, 11.9], ...(v.ramp > 0.6 ? [[2.0, -10.9, -8.25]] : [])]) {
        if (Math.abs(lx) > hw + r || lz < z0 - r || lz > z1 + r) continue; const side = hw + r - Math.abs(lx), back = lz - (z0 - r), front = z1 + r - lz; let X = lx, Z = lz; if (side < back && side < front) X = (lx < 0 ? -1 : 1) * (hw + r); else if (back < front) Z = z0 - r; else Z = z1 + r; const w = world(v, X, ly, Z); return [w[0], w[2]];
      }
    }
    return [x, z];
  }
  stepOff(c, K, wx, wz) { // down the ramp and on over the ground, without a hop
    const v = K.v, l = Math.hypot(wx, wz), dx = wx / l, dz = wz / l, back = -(dx * Math.sin(v.yaw) + dz * Math.cos(v.yaw)); if (back < 0.25) return false; const x = c.x + dx * 0.5, z = c.z + dz * 0.5, g = G.map.groundY(x, z, c.y + 0.5), f = Math.max(g, G.city.topAt(x, z, 0.1, c.y + 0.7));
    if (f < -1) { if (c.y > 1.6) return false; c.deck = null; c.x = x; c.z = z; c.vx = wx; c.vz = wz; G.decks.off = v; return true; } if (Math.abs(f - c.y) > 0.75) return false; c.deck = null; c.x = x; c.z = z; c.y = f; c.vx = wx; c.vz = wz; c.vy = 0; return true;
  }
  jump(K) { // over the end of the ramp, up in the air
    const v = K.v, c = G.player.char; if (K.seat || this.high(v) < 5 || !(v.ramp > 0.93)) return false; if (K.y < 3.9 && K.z > -8.7) return false; const p = K.y < 3.9 ? [K.x * 0.6, OUT] : [K.x > 0 ? 5 : -5, K.z], [x, , z] = world(v, p[0], 1, p[1]); c.deck = null; G.moves.leap(v, x, z); bus.emit('emperorJump', v); return true;
  }
  high(v) { return v.y - Math.max(0, G.map.groundY(v.x, v.z, v.y)); }

  // ------------------------------------------------------------ aboard
  key(v) { const K = G.player.char.deck, b = v.bayCar; if (b && !v.remote && this.byCar(K)) { this.getIn(v); return true; } G.ui.toast('The cockpit is at the front, the ramp at the back'); return true; }
  byCar(K) { return K.y < 3 && Math.abs(K.z - BAY[2]) < 2.9 && Math.abs(K.x) < 1.95; }
  seatWord(s) { return s === 'terminal' ? 'Sit down at the Master Terminal' : s === 'copilot' ? 'Take the co-pilot\'s seat' : /^gun/.test(s || '') ? `Man the ${TURRETS[+s[3]].name.toLowerCase()} turret` : 'Sit down'; }
  deckPrompt(v, K) {
    const set = (t, f) => { G.places.setPrompt(t, f); return true; }, air = !v.grounded || v.remote && v.fly, D = G.decks;
    if (K.seat) { const s = K.seat[4] || ''; if (s === 'terminal') return set('Use the Master Terminal', () => G.ironveil.terminal(v)); if (s === 'copilot' && air && !v.remote) return set('AutoPilot', () => this.pilotMenu(v)); return set(/^gun/.test(s) ? 'Leave the turret (F)' : 'Get up (F)', () => D.up()); }
    if (K.y > 3.9) return false;
    if (D.near(K, v.plan.helm, 1.3)) { if (v.driver && v.driver !== G.player.char) return set(`${v.remote && D.owner(v) ? D.owner(v).name : 'Somebody'} is flying`, null); if (v.frozen) return set('Take the controls (F)', () => D.drive(v)); return air && !v.remote ? set(how('AutoPilot', 'Fly her (F), or set the AutoPilot', 'Fly her ({t}), or set the AutoPilot ({s})'), () => this.pilotMenu(v)) : set('Take the controls (F)', () => D.drive(v)); }
    if (K.z < -8.7 && this.high(v) > 5 && v.ramp > 0.93) return set(how('Jump out', 'Jump out (Space)', 'Jump out ({x})'), () => this.jump(K));
    if (Math.hypot(K.x + 1.5, K.z + 0.03) < 0.75) return set('Armory: health, and rounds for every gun', () => this.arm());
    if (Math.hypot(K.x - 1.75, K.z + 7.5) < 1.05 || K.z < -7.2 && K.x > 0) return set(v.rampTo ? 'Close the ramp' : 'Open the ramp', () => this.ramp(v));
    if (v.bayCar && !v.remote && this.byCar(K)) return set(`Get in the ${v.bayCar.def.name} (F)`, () => this.getIn(v)); return false;
  }
  arm() {
    if (this.armT > G.t) { G.ui.toast('The armory needs a minute'); return; } this.armT = G.t + 60; const P = G.player, W = P.inv().weapons; P.char.health = P.maxHealth(); let n = 0; for (const k in W) { const w = WEAPONS[k]; if (!w || w.melee) continue; W[k].reserve = Math.max(W[k].reserve, w.ammo); n++; }
    bus.emit('sound', 'magin'); bus.emit('invChanged'); G.save.dirty(); G.pad.shake(0.2, 0.6, 0.12); G.ui.toast(n ? 'Patched up, and rounds for every gun' : 'Patched up');
  }
  sat(v, s) { if (/^gun/.test(s)) { this.gun = +s[3]; const c = G.player.char, t = TURRETS[this.gun], P = G.player; P.camYaw = v.yaw + (this.gun === 0 ? 0 : v.ap && v.ap.m === 'orbit' ? PI / 2 : 0); P.camPitch = t.up > 0 ? -0.05 : 0.3; this.zoom = 0; c.pose.style = 1; bus.emit('sound', 'cardoor', v.x, v.z); G.pad.shake(0.4, 0.5, 0.2); if (!G.save.data.gunTip) { G.save.data.gunTip = 1; G.save.dirty(); G.ui.toast(how('Fire to shoot, Aim to zoom in', 'Mouse to aim, click to shoot, right click to zoom. Q and X switch turrets', '{R2} shoots, {L2} zooms, {L1} and {R1} switch turrets'), 6000); } } else if (s === 'terminal') setTimeout(() => { const K = G.player.char.deck; if (K && K.seat && K.seat[4] === 'terminal' && !G.ui.dialogOpen) G.ironveil.terminal(v); }, 450); }
  rose() { if (this.gun >= 0) { const v = this.on; this.gun = -1; if (v) G.player.camYaw = v.yaw - PI / 2; G.player.camPitch = 0.12; } }
  // the autopilot's own little menu
  pilotMenu(v) {
    const a = v.ap, r = G.minimap.route, b = (k, n, s, on, off) => `<button class="em-o${on ? ' on' : ''}" data-m="${k}"${off ? ' disabled' : ''}><b>${n}</b><small>${s}</small></button>`;
    G.ui.dialog(`<h2>AutoPilot</h2><p class="muted">She flies herself while you walk around, sit at a turret or drive out of the back.</p><div class="em-ops">${b('hold', 'Hold here', 'Hangs in the air over this spot', a && a.m === 'hold')}${b('orbit', 'Circle', 'A wide circle, rotors forward', a && a.m === 'orbit')}${b('goto', 'Fly to the marker', r ? escapeHtml(r.label || 'Your marker on the map') : 'Set a marker on the map first', a && a.m === 'goto', !r)}${b('land', 'Land', 'Finds a clear spot close by', a && a.m === 'land')}</div>`, (root) => root.querySelectorAll('[data-m]').forEach((q) => q.addEventListener('click', () => { G.ui.closeDialog(); this.order(v, q.dataset.m); })));
  }
  order(v, m) {
    if (v.driver || v.remote) return; const r = G.minimap.route; if (v.grounded && m !== 'goto') { G.ui.toast('She\'s on the ground. Take the controls and lift off first'); return; } bus.emit('sound', 'ui');
    if (m === 'hold') engage(v, { m: 'hold', x: v.x + v.vx * 1.5, y: Math.max(v.y, 12), z: v.z + v.vz * 1.5 }); else if (m === 'orbit') { v.tiltTo = 1; engage(v); } else if (m === 'goto' && r) { v.rampTo = 0; const p = this.pad(r.x, r.z); engage(v, { m: 'goto', x: p ? p[0] : r.x, z: p ? p[1] : r.z }); G.ui.toast('AutoPilot: on our way'); return; }
    else if (m === 'land') { const p = this.pad(v.x, v.z); if (!p) { G.ui.toast('Nowhere to land around here'); return; } engage(v, { m: 'goto', x: p[0], z: p[1], land: true }); G.ui.toast('AutoPilot: going down'); return; } this.say(v, true);
  }

  // ------------------------------------------------------------ the turrets
  taken(v, i) { for (const r of (G.net && G.net.remotes.values()) || []) if (r.tu && r.tu[0] === i && r.dk && this.shipOf(r) === v) return r; return this.gun === i && this.on === v; }
  shipOf(r) { return r.dk[0] === G.net.myId ? this.ship : (G.net.remotes.get(r.dk[0]) || {}).veh; }
  // where the crosshair is in the world: what's under it, or far away. A little help towards something worth shooting
  mark(v, help) {
    const cam = G.camera; cam.getWorldDirection(_v); const d = [_v.x, _v.y, _v.z], o = [cam.position.x, cam.position.y, cam.position.z]; let best = null, bd = help;
    const see = (x, y, z, r) => { const e = [x - o[0], y - o[1], z - o[2]], l = Math.hypot(...e); if (l < 12 || l > 430) return; const a = Math.acos(clamp((e[0] * d[0] + e[1] * d[1] + e[2] * d[2]) / l, -1, 1)) - Math.min(0.03, r / l * 0.6); if (a < bd) { bd = a; best = [x, y, z]; } };
    if (help) { for (const c of G.allChars()) if (!c.dead && !c.hidden && !c.vehicle && (c.hostile || c.isCop && G.police.stars) && c !== G.player.char) see(c.x, c.y + 1.1, c.z, 0.5); for (const q of G.vehicles.list) if (q !== v && !q.destroyed && !q.carried && (q.foe || q.police && G.police.stars)) see(q.x, q.y + 1.2, q.z, 2); for (const t of G.weapons.targets) if (t.on && t.foe !== false) see(t.x, t.y, t.z, t.r); }
    this.locked = !!best; if (best) return best; const me = G.player.char, h = G.weapons.trace(o[0], o[1], o[2], d[0], d[1], d[2], 420, me), t = Math.max(8, h.t); return [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t];
  }
  // point a turret at a direction in the world as far as it goes; the direction it really has
  turn(v, i, dx, dy, dz) {
    const T = TURRETS[i]; v.bodyMatrix(_m); _i.copy(_m).invert(); _v.set(dx, dy, dz).transformDirection(_i); let ya = Math.atan2(_v.x, _v.z), pi = Math.asin(clamp(_v.y, -1, 1)); if (T.yaw) ya = clamp(ya, -T.yaw, T.yaw); pi = clamp(pi, T.lo, T.hi); const g = v.guns || (v.guns = [[0, 0], [0, 0], [0, 0]]); g[i] = [ya, pi]; const c = Math.cos(pi); _v.set(Math.sin(ya) * c, Math.sin(pi), Math.cos(ya) * c).transformDirection(_m); return [_v.x, _v.y, _v.z];
  }
  shoot(v, i, to) {
    const T = TURRETS[i], g = v.guns[i], c = Math.cos(g[1]); this.side = -this.side; const f = [Math.sin(g[0]) * c, Math.sin(g[1]), Math.cos(g[0]) * c], [x, y, z] = world(v, T.at[0] + f[0] * 1.9 + Math.cos(g[0]) * 0.2 * this.side, T.at[1] + f[1] * 1.9, T.at[2] + f[2] * 1.9 - Math.sin(g[0]) * 0.2 * this.side);
    const dx = to[0] - x, dy = to[1] - y, dz = to[2] - z, l = Math.hypot(dx, dy, dz) || 1, me = G.player.char; G.weapons.fire(me, 'turret', x, y, z, dx / l, dy / l, dz / l, { team: 'player', tracerCol: [1, 0.72, 0.3] }); if (G.net.connected) G.net.sendShot('turret', x, y, z, dx / l, dy / l, dz / l);
    G.pad.shake(0.55, 0.35, 0.07); this.kick = 1; bus.emit('turretFired', i);
  }
  pilotGun(v, input, dt) { // the pilot has the nose guns while nobody sits at them
    const P = G.player, want = input.aimHeld || input.fireHeld; this.cd -= dt; P.aiming = false; if (!want || v.grounded && v.spool < 0.5) return; if (this.taken(v, 0) && this.gun !== 0) return; const t = this.mark(v, G.pad.on || G.isTouch ? 0.05 : 0.015), T = TURRETS[0], [x, y, z] = world(v, ...T.at); this.turn(v, 0, t[0] - x, t[1] - y, t[2] - z); P.aiming = true; P.aimTarget = this.locked ? t : null; v.gunT = 1.5; if (input.fireHeld && this.cd <= 0) { this.cd = 0.1; this.shoot(v, 0, t); }
  }
  gunner(v, input, dt) {
    const P = G.player, i = this.gun; this.cd -= dt; this.zoom = smooth(this.zoom, input.aimHeld ? 1 : 0, 9, dt);
    const d = (input.pressed.nextWeapon || input.pressed.gear ? 1 : 0) - (input.pressed.prevWeapon ? 1 : 0); if (d) for (let k = 1; k < 3; k++) { const n = (i + d * k + 9) % 3, s = v.plan.seats.find((q) => q[4] === 'gun' + n); if (this.taken(v, n) === false && !G.decks.taken(v, s)) { const K = P.char.deck; this.gun = n; K.seat = s; K.x = s[0]; K.y = s[1]; K.z = s[2]; P.camPitch = TURRETS[n].up > 0 ? -0.05 : 0.3; bus.emit('sound', 'click'); G.pad.shake(0.2, 0.5, 0.08); return; } }
    if (input.fireHeld && this.cd <= 0) { const to = this.mark(v, G.pad.on || G.isTouch ? 0.055 : 0.018); this.cd = 0.1; this.shoot(v, i, to); } else if (!input.fireHeld && G.frame % 6 === 0) this.mark(v, G.pad.on || G.isTouch ? 0.055 : 0.018);
  }
  camera(dt) { // looking along the guns. It holds its aim while the ship turns under it
    const v = this.on, P = G.player, cam = G.camera; if (!v) return; const T = TURRETS[this.gun], cp = Math.cos(P.camPitch); let d = this.turn(v, this.gun, Math.sin(P.camYaw) * cp, -Math.sin(P.camPitch), Math.cos(P.camYaw) * cp);
    const ya = Math.atan2(d[0], d[2]), pi = -Math.asin(clamp(d[1], -1, 1)); P.camYaw += clamp(angDiff(ya, P.camYaw), -0.2, 0.2); P.camPitch += clamp(pi - P.camPitch, -0.2, 0.2); this.kick = Math.max(0, (this.kick || 0) - dt * 12);
    const [x, y, z] = world(v, ...T.at), up = T.up > 0 ? 0.36 : -0.16, bk = 0.1 + this.kick * 0.03, sh = G.weapons.shake * 0.25; cam.position.set(x + d[0] * (0.3 - bk) + (Math.random() - 0.5) * sh, y + d[1] * 0.3 + up + (Math.random() - 0.5) * sh, z + d[2] * (0.3 - bk)); cam.lookAt(cam.position.x + d[0] * 50, cam.position.y + d[1] * 50, cam.position.z + d[2] * 50);
    const f = 66 - this.zoom * 38; if (Math.abs(cam.fov - f) > 0.1) { cam.fov = f; cam.updateProjectionMatrix(); } cam.updateMatrixWorld();
  }
  // walking about in there: the camera stays inside, and on your side of the walls between the rooms
  keepIn(K, cx, cy, cz, tx, ty, tz) {
    if (K.y > 3.9 || K.f && K.f[8] === 'ramp' || K.z < -8.3) { const g = Math.max(G.map.groundY(cx, cz, cy) + 0.3, K.v.y + 0.3); if (K.y > 3.9) return [cx, Math.max(cy, g), cz]; const b = local(K.v, cx, cy, cz); if (b[2] > -13.8) b[1] = Math.min(b[1], b[2] < -10.2 ? at(b[2])[1] - 0.4 : 3.8); const w = world(K.v, b[0], b[1], b[2]); return [w[0], Math.max(w[1], g), w[2]]; } const v = K.v, a = local(v, tx, ty, tz); let b = local(v, cx, cy, cz);
    for (const [z, hw] of [[0.8, 0.5], [7.4, 0.42]]) if ((a[2] - z) * (b[2] - z) < 0) { const t = (z - a[2]) / (b[2] - a[2]), x = a[0] + (b[0] - a[0]) * t; if (Math.abs(x) > hw || a[1] + (b[1] - a[1]) * t > 3.15) { const k = Math.max(0.1, t * 0.9); b = b.map((q, j) => a[j] + (q - a[j]) * k); } }
    b[0] = clamp(b[0], -2.0, 2.0); b[1] = clamp(b[1], FY + 0.3, b[2] > 7.6 ? 3.55 : 3.9); b[2] = clamp(b[2], v.ramp > 0.9 ? -13 : -8.1, 9.9); return world(v, ...b);
  }

  // ------------------------------------------------------------ the bay
  inBay(v) { return !!(v && v.inShip && v.inShip.bayCar === v); }
  stow(v, type, paint, rec, car) { // a car, standing in the bay
    const b = car || G.vehicles.spawn(type, v.x, v.z, v.yaw, paint); b.static = b.carried = b.noEnter = b.keep = b.noSync = true; b.inShip = v; b.vx = b.vz = b.vy = 0; b.speed = 0; if (rec) { b.ownedRec = rec; b.owned = true; rec.out = true; } v.bayCar = b; this.refit(v); this.carry(b, BAY[2], 0);
    if (v === this.ship && this.rec.owned) { this.rec.car = { type: b.type, paint: b.paint.getHex(), id: b.ownedRec ? b.ownedRec.id : null }; G.save.dirty(); } return b;
  }
  unload(v, gone) { const b = v.bayCar; v.bayCar = null; this.refit(v); if (b) { b.inShip = null; b.carried = b.noEnter = b.static = false; if (gone) { if (b.ownedRec) b.ownedRec.out = false; G.vehicles.remove(b); } } if (v === this.ship || gone) { this.rec.car = null; G.save.dirty(); } return b; }
  carry(b, z, ry) { // stood on the floor of the bay or on the ramp, with the ship's lean
    const v = b.inShip, y = (floorZ(z - 1.2) + floorZ(z + 1.2)) / 2 + 0.03, sl = Math.atan2(floorZ(z + 1.3) - floorZ(z - 1.3), 2.6), [x, Y, Z] = world(v, 0, y, z); b.x = x; b.y = Y; b.z = Z; const N = b.nose; b.yaw = v.yaw + (N ? 0 : PI) + ry; b.pitch = N ? v.pitch - sl : -v.pitch + sl; b.roll = N ? v.roll : -v.roll; b.vx = v.vx; b.vz = v.vz; b.speed = 0;
  }
  bayPrompt() { // at the wheel, behind the open ramp
    const P = G.player, b = P.char.vehicle; if (!b || b.carried || this.load || b.driver !== P.char || Math.abs(b.speed) > 7) return;
    for (const v of this.ships) { if (v.remote || v.destroyed || !v.grounded || Math.hypot(v.x - b.x, v.z - b.z) > 26) continue; const [x, , z] = local(v, b.x, b.y, b.z); if (z > -10.5 || z < -24 || Math.abs(x) > 4.5) continue; if (v.bayCar) { G.places.setPrompt('There\'s a car in there already', null); return; } if (!fits(b)) { if (b.kind === 'car' || b.kind === 'bike') G.places.setPrompt('Too big for the bay', null); return; } if (v.ramp < 0.93) { if (!v.rampTo) G.places.setPrompt('Open the ramp', () => this.ramp(v, true)); return; } G.places.setPrompt('Park it in the Sky Emperor', () => { b.static = b.carried = b.noEnter = true; b.speed = 0; this.load = { b, v, t: 0, from: [x, z, angDiff(b.yaw, v.yaw + PI)] }; b.inShip = v; }); return; }
  }
  loading(dt) {
    const L = this.load, { b, v } = L; L.t += dt; if (v.removed || v.destroyed || b.removed) { this.load = null; b.static = b.carried = b.noEnter = false; b.inShip = null; return; }
    const A = 0.5 + Math.abs(L.from[2]) * 0.55, B = 1.9, e = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); }, u = e(L.t / A), q = e((L.t - A) / B), z = L.t < A ? L.from[1] + (OUT - L.from[1]) * u : OUT + (BAY[2] - OUT) * q; this.carry(b, z, L.from[2] * (1 - u)); const off = L.from[0] * (1 - u); b.x += Math.cos(v.yaw) * off; b.z -= Math.sin(v.yaw) * off; b.rollWheels(dt, (b.nose ? 1 : -1) * (L.t < A ? 2 : 11.1 / B)); b.speed = 0;
    if (L.t >= A + B) { this.load = null; const me = b.driver === G.player.char; this.stow(v, 0, 0, b.ownedRec, b); G.pad.shake(0.5, 0.3, 0.15); bus.emit('sound', 'thud', b.x, b.z); if (me) this.getOut(b); }
  }
  getOut(b) { const v = b.inShip; if (!G.decks.leave(b, v, [1.45, FY, BAY[2] + 0.3])) return; G.player.char.yaw = v.yaw; G.player.camYaw = v.yaw; }
  getIn(v) { const b = v.bayCar, c = G.player.char; if (!b) return; c.pose.activity = null; c.deck = null; b.noEnter = false; G.player.enterVehicle(b); G.player.camYaw = b.yaw; bus.emit('sound', 'cardoor', v.x, v.z); if (!v.rampTo) this.ramp(v, true); }
  bayDrive(b, input) { // sitting in it: gas takes you down the ramp, or out of the back in the air
    const v = b.inShip, up = !v.grounded; if (this.load) return; if (input.pressed.enter && !this.roll) { this.getOut(b); b.noEnter = true; return; } if (input.pressed.horn) bus.emit('horn', b);
    if (!this.roll && input.move.y > 0.25) { if (v.ramp > 0.93) { this.roll = { b, v, z: BAY[2], s: 0 }; bus.emit('sound', 'skid', b.x, b.z); } else if (!v.rampTo) this.ramp(v, true); } if (!this.roll) this.say2 = up ? how('Gas: out of the back', 'W drives out of the back', '{R2} drives out of the back') : how('Gas: down the ramp', 'W drives down the ramp', '{R2} drives down the ramp');
  }
  rolling(dt) {
    const R = this.roll, { b, v } = R; if (v.destroyed || v.removed || b.removed || !b.inShip) { this.roll = null; return; } R.s = Math.min(R.s + 11 * dt, v.grounded ? 8 : 17); R.z -= R.s * dt; this.carry(b, R.z, 0); b.rollWheels(dt, R.s); b.speed = R.s;
    if (R.z > -TIP - 2.6) return; this.roll = null; const V = [v.vx, v.vz], air = v.y > 5, y = v.y; this.unload(v); const s = Math.sin(b.yaw), c = Math.cos(b.yaw); b.vx = s * R.s + V[0] * (air ? 0.55 : 0); b.vz = c * R.s + V[1] * (air ? 0.55 : 0); b.vy = air ? -1 : 0; b.y = Math.max(b.y, G.map.groundY(b.x, b.z, b.y)); b.pitch = b.roll = 0; b.grounded = !air; if (air) { this.drops.push({ b, t: 0, y }); bus.emit('sound', 'whoosh'); bus.emit('carDrop', b, v); }
  }
  // parachutes for a car: they open by themselves, the wheel steers it, and they let go when it's down
  dropping(dt) {
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const D = this.drops[i], b = D.b; D.t += dt; if (b.removed || b.destroyed || b.grounded && D.t > 0.4 || b.sinking || G.map.groundY(b.x, b.z, b.y) < -1 && b.y < 0) { this.drops.splice(i, 1); if (!b.removed) { D.at = [b.x, b.y, b.z, b.yaw]; D.end = 0; this.fallen = D; bus.emit('carLanded', b); if (b.driver && b.driver.isPlayer) { G.pad.shake(0.9, 0.6, 0.25); G.weapons.shake = Math.max(G.weapons.shake, 0.3); } } continue; }
      if (D.t < 0.55) continue; if (!D.open) { D.open = true; bus.emit('sound', 'chute'); if (b.driver && b.driver.isPlayer) { G.weapons.shake = Math.max(G.weapons.shake, 0.35); G.pad.shake(1, 0.8, 0.45); } } D.k = Math.min(1, (D.k || 0) + dt / 0.8);
      const me = b.driver && b.driver.isPlayer, st = me ? b.ctrl.steer : 0, go = 13 + (me ? b.ctrl.throttle * 7 : 0); D.turn = smooth(D.turn || 0, st, 3, dt); b.yaw -= D.turn * 1.0 * dt; b.vy = smooth(b.vy, -7.2 - (me && b.ctrl.throttle > 0.2 ? 2 : 0), 1 + D.k * 5, dt) + 22 * dt; b.vx = smooth(b.vx, Math.sin(b.yaw) * go, 1.3 * D.k, dt); b.vz = smooth(b.vz, Math.cos(b.yaw) * go, 1.3 * D.k, dt); b.yawRate = 0; b.pitch = Math.sin(D.t * 1.3) * 0.04; b.roll = D.turn * 0.12 + Math.sin(D.t * 1.7) * 0.03; b.airT = 0;
    }
    const F = this.fallen; if (F && (F.end += dt) > 1.6) this.fallen = null;
  }
  render(r) {
    const low = G.quality && G.quality.draw < 500, one = (x, y, z, yaw, p, q, k, flat) => { if (k < 0.03 || dist(x, z, G.camera.position.x, G.camera.position.z) > 700) return; const S = 2.5; _e.set(p, yaw, q, 'YXZ'); _m.compose(_v.set(x, y + 0.9, z), _q.setFromEuler(_e), _s.set(S * k, S * k * flat, S * k)); r.pushRaw('canopy', () => canopy(low), 12, _m, _w); if (flat === 1) r.pushRaw('cargoRig', () => cargoRig(low), 4, _m, _w); };
    for (const D of this.drops) if (D.open) { const b = D.b, k = D.k, q = 1 - (1 - k) ** 3; one(b.x, b.y, b.z, b.yaw, b.pitch * 2, b.roll * 1.5, q, 1); }
    const F = this.fallen; if (F) one(F.at[0], F.at[1], F.at[2], F.at[3], -F.end * 1.2, 0, clamp(1.6 - F.end, 0, 1), 0.98 - F.end * 0.4);
  }

  // ------------------------------------------------------------ hits
  rocket(v, src) {
    if (v.remote) { if (src && src.isPlayer && G.net.connected) G.net.send({ t: 'emp', to: v.remoteId, ev: 'rocket' }); return; } if (v.destroyed || v.rocketT > G.t) return; v.rocketT = G.t + 0.3; v.hurtT = G.t; v.health -= v.maxHealth / 4 + 1; if (src) v.lastHitBy = src; v.jolt(1, Math.random() - 0.5, 0, 1); bus.emit('sound', 'crash', v.x, v.z);
    if (this.with(v)) { G.weapons.shake = Math.max(G.weapons.shake, 0.9); G.pad.shake(1, 1, 0.35); G.pad.shake(0.7, 0.3, 0.8, 0.2); if (v.health > 0) G.ui.toast(`Rocket! Hull at ${Math.round(v.health / v.maxHealth * 100)}%`); } if (v.health <= 0) v.health = 0;
  }

  // ------------------------------------------------------------ online
  pack(v) { const f = (n) => Math.round((n || 0) * 100) / 100, g = v.guns ? v.guns[0] : [0, 0], b = v.bayCar; return [f(v.tilt), v.tiltTo ? 1 : 0, v.rampTo ? 1 : 0, f(v.gearT === undefined ? 1 : v.gearT), f(g[0]), f(g[1]), b ? Object.keys(VEH).indexOf(b.type) : -1, b ? b.paint.getHex() : 0, v.ownerId || G.net.myId, Math.round(v.health / v.maxHealth * 100), v.grounded ? 0 : 1, f(v.vy), f(v.spool)]; }
  unpack(v, X) {
    if (!Array.isArray(X)) return; v.tilt = smooth(v.tilt || 0, +X[0] || 0, 8, G.dt); v.tiltTo = X[1] ? 1 : 0; v.rampTo = X[2] ? 1 : 0; v.gearT = +X[3] || 0; if (!v.tuT) (v.guns || (v.guns = [[0, 0], [0, 0], [0, 0]]))[0] = [+X[4] || 0, +X[5] || 0]; v.ownerId = X[8]; v.health = v.maxHealth * clamp((+X[9] || 0) / 100, 0.01, 1); v.fly = !!X[10]; v.vy = +X[11] || 0; v.spool = X[12] === undefined ? 1 : +X[12];
    const ty = Object.keys(VEH)[X[6]], b = v.bayCar; if (b && (!ty || b.type !== ty)) { G.vehicles.remove(b); v.bayCar = null; this.refit(v); } if (ty && !v.bayCar && fits({ kind: VEH[ty].kind, def: VEH[ty] })) { const n = new Vehicle(ty, v.x, v.z, v.yaw, X[7]); n.static = n.carried = n.noEnter = n.keep = n.noSync = true; n.inShip = v; v.bayCar = n; G.vehicles.list.push(n); this.refit(v); }
  }
  bayField(v) { return [G.net.myId, 0.45, FY - 0.1, BAY[2] - 0.2, Math.round(PI * 100) / 100, 1]; } // (sitting in the car in the back)
  dropCopy(v) { if (v.bayCar && v.remote) { G.vehicles.remove(v.bayCar); v.bayCar = null; } } // (net.js: her pilot is gone, or she is)
  // the same ship, now run by somebody else's game: 0 = not here yet, wait a moment
  twin(v, dt) { for (const o of G.vehicles.list) if (o.def.vtol && o !== v && !o.removed && !o.destroyed && Math.hypot(o.x - v.x, o.z - v.z) < 160) return o; v.goneT = (v.goneT || 0) + dt; if (v.goneT > 3) return null; const c = G.player.char; v.x += (v.vx || 0) * dt; v.z += (v.vz || 0) * dt; c.x += (v.vx || 0) * dt; c.z += (v.vz || 0) * dt; c.vy = 0; return 0; }
  askHelm(v, o) { if (v.driver) { G.ui.toast(`${o.name} is flying`); return; } if (this.asked > G.t) return; this.asked = G.t + 2; G.net.send({ t: 'emp', to: v.remoteId, ev: 'take' }); }
  onNet(m) {
    const r = G.net.remotes.get(m.from), v = this.ship; if (!r) return;
    if (m.ev === 'ramp' && v) this.ramp(v, !!m.on);
    else if (m.ev === 'rocket' && v) this.rocket(v, r.char);
    else if (m.ev === 'take' && v && !v.driver && !v.destroyed && !(G.ironveil && G.ironveil.run && !G.ironveil.run.fly)) {
      if (!(v.ownerId === m.from || this.with(v) || G.net.sameGang(m.from))) { G.net.send({ t: 'emp', to: m.from, ev: 'no' }); return; } const f = (n) => Math.round(n * 100) / 100, x = this.pack(v);
      G.net.send({ t: 'emp', to: m.from, ev: 'give', s: [f(v.x), f(v.y), f(v.z), f(v.yaw), f(v.vx), f(v.vy), f(v.vz), v.paint.getHex(), v.grounded ? 1 : 0], x }); G.ui.toast(`${r.name} has the controls`); const b = v.bayCar; if (b) { if (b.ownedRec) b.ownedRec.out = false; G.vehicles.remove(b); } G.vehicles.remove(v); this.ship = null; if (G.decks.mine === v) G.decks.mine = null; // (my feet stay on the deck: decks.js waits for their copy)
    } else if (m.ev === 'no') G.ui.toast('Only the owner\'s crew flies her while they\'re away');
    else if (m.ev === 'give' && Array.isArray(m.s)) {
      const s = m.s.map(Number), P = G.player; if (s.some((n) => !isFinite(n)) || !P.char.deck) return; const n = G.vehicles.spawn('emperor', s[0], s[2], s[3], s[7]); n.y = s[1]; n.vx = s[4]; n.vy = s[5]; n.vz = s[6]; n.speed = Math.hypot(s[4], s[6]); n.keep = n.noSync = true; n.grounded = !!s[8]; this.unpack(n, m.x); n.tilt = +m.x[0] || 0; n.ramp = n.rampTo; n.spool = +m.x[12] || 0; if (n.bayCar) n.bayCar.inShip = n; this.refit(n); P.char.pose.activity = null; P.char.deck = null; this.ship = n; P.enterVehicle(n);
    }
  }

  // ------------------------------------------------------------ every frame (after the vehicles, before the prompts)
  move(dt) { // what rides along, right after everything has moved
    this.ships = G.vehicles.list.filter((v) => v.def.vtol); const c = G.player.char; this.near = false;
    for (const v of this.ships) {
      if (v.doneT !== undefined && (v.doneT -= dt) < 0) { G.vehicles.remove(v); continue; } if (Math.abs(v.x - c.x) < 24 && Math.abs(v.z - c.z) < 24) this.near = true;
      if (v.ramp === undefined) v.ramp = v.rampTo || 0; const r0 = v.ramp; v.ramp = clamp(v.ramp + clamp((v.rampTo || 0) - v.ramp, -dt / 1.9, dt / 1.9), 0, 1); if (r0 !== v.ramp && (v.ramp === 1 || v.ramp === 0)) { bus.emit('sound', 'thud', v.x, v.z); if (this.with(v)) G.pad.shake(0.5, 0.2, 0.12); }
      const key = (v.ramp > 0.93) + ':' + !!v.bayCar; if (v.planKey !== key) this.refit(v); if (!v.remote && !v.grounded && r0 > 0 && v.rampTo && v.lift0 === false) v.rampTo = 0; v.lift0 = v.grounded ? false : true; // (she closes it herself as she lifts off)
      if (v.gunT > 0) v.gunT -= dt; v.tuT = false; if (v.guns) for (let i = 0; i < 3; i++) if (!(i === 0 && v.gunT > 0) && !(this.gun === i && this.on === v) && !(v.remote && i === 0)) { const g = v.guns[i]; g[0] = smooth(g[0], 0, 0.8, dt); g[1] = smooth(g[1], 0, 0.8, dt); }
      if (v.bayCar && !(this.roll && this.roll.b === v.bayCar)) this.carry(v.bayCar, BAY[2], 0);
      if (!v.remote && !v.destroyed && !v.broken && v.health < v.maxHealth && G.t - (v.hurtT || -99) > 25) v.health = Math.min(v.maxHealth, v.health + v.maxHealth * 0.012 * dt); // the crew patches her up, slowly
    }
    for (const r of (G.net && G.net.connected && G.net.remotes.values()) || []) if (r.tu && r.dk) { const v = this.shipOf(r); if (v && v.def && v.def.vtol) { (v.guns || (v.guns = [[0, 0], [0, 0], [0, 0]]))[r.tu[0]] = [r.tu[1], r.tu[2]]; if (r.tu[0] === 0) v.tuT = true; } }
    if (this.load) this.loading(dt); if (this.roll) this.rolling(dt); this.dropping(dt);
  }
  update(dt) {
    const P = G.player, c = P.char, K = c.deck, v = this.on; this.cabin = aboard(K) && !(K.f && K.f[8] === 'ramp');
    if (this.gun >= 0 && !(K && K.seat && /^gun/.test(K.seat[4] || '') && v && !v.destroyed)) this.gun = -1; if (this.gun >= 0 && !G.ui.dialogOpen) this.gunner(v, G.input, dt);
    if (this.ship && this.ship.removed) this.ship = null; this.hud(v, c);
  }
  hud(v, c) {
    const cine = P_busy(), show = v && !cine, B = this.bar, g = this.gun; this.el.classList.toggle('on', !!show); this.sight.classList.toggle('on', !!show && g >= 0); if (!show) return;
    if (G.frame % 40 === 0 || !this._at) { const q = document.getElementById('skyrow') || document.getElementById('minimap'), nv = document.querySelector('.nv-main'), nr = nv && nv.parentElement.getBoundingClientRect(), r = nr && nr.height > 4 && nr.top > q.getBoundingClientRect().top ? nr : q.getBoundingClientRect(); this._at = true; B.style.left = Math.round(document.getElementById('minimap').getBoundingClientRect().left) + 'px'; B.style.top = Math.round(r.bottom + 8) + 'px'; }
    const a = v.ap, fly = !v.grounded || v.remote && v.fly, me = c.vehicle === v, who = v.driver && !me ? (v.remote && G.decks.owner(v) ? G.decks.owner(v).name : 'Pilot') : null, bay = this.inBay(c.vehicle);
    const t = bay && this.say2 ? this.say2 : me ? (v.tiltTo ? 'Plane' : 'Hover') : who ? `${who} is flying` : !fly ? 'On the ground' : a ? { hold: 'AutoPilot: holding', orbit: 'AutoPilot: circling', goto: 'AutoPilot: on our way', land: 'AutoPilot: landing' }[a.m] : v.remote ? 'AutoPilot' : 'Nobody is flying', s = fly ? `${Math.round(Math.hypot(v.vx, v.vz) * 3.6)} km/h, ${Math.round(Math.max(0, this.high(v)))} m` : '', h = Math.ceil(clamp(v.health / v.maxHealth, 0, 1) * 4 - 0.02), key = t + s + h; if (key !== this._k) { this._k = key; B.children[0].textContent = t; B.children[1].textContent = me ? '' : s; B.children[2].innerHTML = [0, 1, 2, 3].map((i) => `<u class="${i < h ? 'on' : ''}${h < 2 ? ' bad' : ''}"></u>`).join(''); }
    if (g >= 0) { const q = this.sight, w = `${TURRETS[g].name} turret`; if (q.children[2].textContent !== w) q.children[2].textContent = w; q.classList.toggle('lock', !!this.locked); q.style.setProperty('--z', (1 - this.zoom * 0.35 + (this.kick || 0) * 0.25).toFixed(2)); }
  }
}
const P_busy = () => !!(G.cutscene && G.cutscene.active) || !!G.player.cinematic || G.player.state !== 'alive';
