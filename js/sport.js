// The games at the Aurelia Country Club. This file is what golf (golf.js) and tennis (tennis.js) share: starting one at the
// desk, asking friends on your server along, the panel with the score and the meter, and putting a club or a racket into
// somebody's hands. While you play, the game that's on moves you (player.js) and holds the camera (main.js).
import * as THREE from './three.js';
import { G, bus, escapeHtml as E } from './game.js';
import { ico } from './icons.js';
import { CLUB, HOLES } from './aurelia.js';
import { SPOTS } from './aureliabuild.js';
import { Golf } from './golf.js';
import { Tennis } from './tennis.js';

const V4 = () => new THREE.Vector4();
// this frame: both hands on a grip (or one), and which way the upper body turns
export function hold(c, R, L, turn = 0, lean = 0, side = 0) {
  const P = c.pose, I = P.ik || (P.ik = { f: -1, hL: V4(), hR: V4(), fL: V4(), fR: V4(), lean: 0, twist: 0, roll: 0 });
  I.f = G.frame; I.fL.w = I.fR.w = 0; I.twist = I.roll = 0; I.stand = true; I.turn = turn; I.lean = lean; I.side = side;
  if (R) I.hR.set(R.x, R.y, R.z, 1); else I.hR.w = 0; if (L) I.hL.set(L.x, L.y, L.z, 1); else I.hL.w = 0;
}
export const mates = () => (G.net && G.net.connected ? [...G.net.remotes.values()] : []);
export const mate = (id) => (G.net && G.net.remotes ? G.net.remotes.get(id) : null);

export class Sports {
  constructor(scene) {
    this.el = document.createElement('div'); this.el.id = 'sport'; document.getElementById('hud').appendChild(this.el);
    // the way out, always in the corner: this button, F, or the pause menu
    const q = this.qb = document.createElement('button'); q.id = 'sp-quit'; q.addEventListener('click', (e) => { e.stopPropagation(); bus.emit('sound', 'ui'); this.askQuit(); }); document.getElementById('hud').appendChild(q); bus.on('padChanged', () => this.label());
    this.on = null; this.ask = null; this.golf = new Golf(this, scene); this.tennis = new Tennis(this, scene);
    bus.on('playerLeft', (id) => { this.golf.left(id); this.tennis.left(id); if (this.ask && this.ask.from === id) this.ask = null; });
  }
  busy() { const P = G.player; return this.on || P.state !== 'alive' || P.interior || P.trans || P.char.vehicle || G.cutscene.active || !!(G.missions.active || G.police.stars > 0); }
  update(dt) {
    const P = G.player, pc = P.char, g = SPOTS.golf, t = SPOTS.tennis; this.golf.world(dt);
    if (this.on && (P.state !== 'alive' || pc.vehicle || G.cutscene.active)) this.on.stop(true);
    if (this.on) return;
    if (this.ask && (this.ask.t -= dt) <= 0) this.ask = null;
    if (this.ask && !this.busy()) { const a = this.ask, r = mate(a.from); if (r) G.places.setPrompt(`${a.g === 'golf' ? 'Play golf' : 'Play tennis'} with ${r.name}`, () => { this.ask = null; G.net.send({ t: 'spt', to: a.from, op: 'yes', g: a.g }); this[a.g].guest(a.from, a); }, [pc.x, pc.z]); }
    if (P.interior || pc.vehicle || Math.abs(pc.x - 780) > 160 || pc.z > -1300) return;
    if (Math.hypot(pc.x - g[0], pc.z - g[1]) < 2.6) G.places.setPrompt('Play golf', () => this.golfMenu(), g);
    else if (Math.hypot(pc.x - t[0], pc.z - t[1]) < 3.4) G.places.setPrompt('Play tennis', () => this.tennisMenu(), t);
  }
  no() { if (G.police.stars > 0) return 'Not with the police behind you'; if (G.missions.active) return 'Finish your mission first'; return ''; }

  // ---------------------------------------------------------------- the desk
  menu(o) {
    const no = this.no(), row = (r) => (r ? `<button class="sp-row" data-k="${r.k}"${r.off || no ? ' disabled' : ''}><i>${ico(r.g)}</i><span><b>${E(r.t)}</b><small>${E(r.s)}</small></span>${r.r ? `<em>${E(r.r)}</em>` : ''}</button>` : '');
    G.ui.dialog(`<div class="sp-menu"><header><i>${ico(o.g)}</i><div><h2>${E(o.name)}</h2><small>${E(o.line)}</small></div></header>${no ? `<p class="sp-no">${E(no)}</p>` : ''}${o.rows.map(row).join('')}<p class="sp-how">${o.how}</p></div>`, (root) => root.querySelectorAll('.sp-row').forEach((b) => b.addEventListener('click', () => { bus.emit('sound', 'ui'); G.ui.closeDialog(); o.pick(b.dataset.k); })));
  }
  golfMenu() {
    const s = G.save.data.golf || {}, n = mates().length, par = HOLES.reduce((a, h) => a + h.par, 0);
    this.menu({ g: 'golf', name: CLUB, line: `Six holes, par ${par}`, rows: [{ k: 'solo', g: 'golf', t: 'Play on your own', s: 'All six holes, at your own pace', r: s.best ? `Best ${s.best}` : '' }, { k: 'mates', g: 'people', t: 'Play with friends', s: n ? `Asks the ${n === 1 ? 'other player' : n + ' others'} on your server. Up to four at a time` : 'Nobody else is on your server right now', off: !n }, { k: 'one', g: 'flag', t: 'Practice one hole', s: 'The first hole, no scorecard' }],
      how: 'Aim by looking around. Click once to start the swing, once for power, and once more when the line is back at the mark.', pick: (k) => this.golf.start(k) });
  }
  tennisMenu() {
    const w = (G.save.data.tennis || {}).won || {}, L = mates().slice(0, 6), lv = [['Paloma', 'Hits it back, mostly. A good first match'], ['Laurent', 'Teaches here four days a week and lets you know'], ['Ines', 'Was ranked. Remembers it']];
    this.menu({ g: 'tennis', name: 'Court 1', line: 'First to three games', rows: [...lv.map(([n, s], i) => ({ k: 'ai' + i, g: 'tennis', t: `Play ${n}`, s, r: w[i] ? `Beaten ${w[i]}x` : ['Easy', 'Medium', 'Hard'][i] })), ...L.map((r) => ({ k: 'p:' + r.id, g: 'people', t: `Play ${r.name}`, s: 'On your server' }))],
      how: `Run with ${G.isTouch ? 'the stick' : 'the movement keys'}, hit when the ball reaches you. The stick also aims your shot. ${L.length ? '' : 'Friends on your server show up here too.'}`, pick: (k) => { if (k[0] === 'p') this.invite('tennis', [k.slice(2)]); else this.tennis.start(+k[2]); } });
  }

  // ---------------------------------------------------------------- friends
  invite(g, ids, x) { for (const id of ids) G.net.send(Object.assign({ t: 'spt', to: id, op: 'ask', g }, x)); if (g === 'tennis') { const r = mate(ids[0]); this.sent = { id: ids[0], t: G.t }; G.ui.toast(`Asked ${r ? r.name : 'them'} for a match`, 'You start as soon as they say yes'); } }
  onNet(m) {
    const r = mate(m.from); if (!r) return;
    if (m.op === 'ask' && (m.g === 'golf' || m.g === 'tennis')) { if (this.on) { G.net.send({ t: 'spt', to: m.from, op: 'no', g: m.g }); return; } this.ask = { g: m.g, from: m.from, t: 40, seed: +m.seed || 1 }; bus.emit('sound', 'ping'); G.ui.toast(`${r.name} asks you to play ${m.g}`, 'Isla Aurelia, at the country club'); }
    else if (m.op === 'yes') { if (m.g === 'golf') this.golf.joined(m.from); else if (this.sent && this.sent.id === m.from && G.t - this.sent.t < 60 && !this.on) { this.sent = null; this.tennis.host(m.from); } else G.net.send({ t: 'spt', to: m.from, op: 'off', g: m.g }); }
    else if (m.op === 'no') G.ui.toast(`${r.name} is already playing`);
    else if (m.op === 'off' && this.on === this.tennis) { this.tennis.stop(true); G.ui.toast(`${r.name} isn't there any more`); }
  }

  // ---------------------------------------------------------------- while you play
  begin(game) { const P = G.player, c = P.char; this.on = game; this.label(); P.limited = true; P.aiming = false; c.weapon = null; c.pose.aim = 0; c.sneaking = false; if (G.phone.open) G.phone.toggle(); document.body.classList.add('sporting'); this.el.className = game === this.golf ? 'on golf' : 'on tennis'; }
  end(x, z, yaw) { const P = G.player; this.on = null; P.limited = false; document.body.classList.remove('sporting'); this.el.className = ''; this.el.innerHTML = ''; if (x !== undefined) { P.spawnAt(x, z, yaw); P.camYaw = yaw; } }
  label() { const n = this.on === this.tennis ? 'tennis' : 'golf'; this.qb.innerHTML = `${ico('out')}<b>Quit ${n}</b>${G.isTouch ? '' : `<kbd>${G.pad && G.pad.on ? G.pad.key('F') : 'F'}</kbd>`}`; }
  // asks first, so one slip doesn't end your round
  askQuit() {
    const g = this.on; if (!g) return; const golf = g === this.golf, pals = golf ? g.R && g.R.crew.length : g.M && g.M.id;
    G.ui.dialog(`<div class="sp-menu sp-ask"><h2>${golf ? 'Quit golf?' : 'Quit tennis?'}</h2><p>${golf ? "This round won't count." : "This match won't count."} ${pals ? (golf ? 'Your friends can play on.' : 'It ends for the other player too.') : 'You can start a new one whenever you like.'}</p><div class="sp-two"><button class="cta" data-q="1">Quit</button><button class="cta ghost" data-q="0">Keep playing</button></div></div>`,
      (root) => root.querySelectorAll('[data-q]').forEach((b) => b.addEventListener('click', () => { G.ui.closeDialog(); if (b.dataset.q === '1' && this.on === g) g.stop(); })));
  }
  touch() { return this.on ? this.on.touch() : null; }
  cam(px, py, pz, lx, ly, lz, fov = 55, near = 0.3) { const c = G.camera, floor = G.map.onLand(px, pz) ? G.map.groundY(px, pz) : -1; c.position.set(px, Math.max(py, floor + 0.35), pz); c.up.set(0, 1, 0); c.lookAt(lx, ly, lz); if (Math.abs(c.fov - fov) > 0.05 || Math.abs(c.near - near) > 0.02) { c.fov = fov; c.near = near; c.updateProjectionMatrix(); } c.updateMatrixWorld(); }
}
export const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
