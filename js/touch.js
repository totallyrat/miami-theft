// The on-screen controls for phones and tablets. What sits under your thumbs depends on what you're doing: walking,
// swimming, driving, riding, at the helm, flying, or in the passenger seat. Every layout is a table of buttons around the
// bottom-right corner; the left thumb always has the stick (a steering bar once there are pedals).
import { G } from './game.js';
import { ico } from './icons.js';

// [x, y, width, height]: how far each button is from the bottom-right corner, before scaling to the screen
const WALK = { fire: [2, 2, 90], sprint: [104, 6, 62], aim: [80, 80, 62], jump: [8, 104, 62], reload: [140, 134, 54], use: [172, 70, 62], enter: [76, 168, 62], lookBack: [174, 4, 54] };
const CAR = { gas: [2, 2, 82, 112], brake: [94, 2, 82, 82], hand: [100, 94, 58], enter: [14, 124, 58], horn: [14, 192, 50], fire: [82, 162, 70], aim: [162, 162, 56] };
const BIKE = { gas: [2, 2, 82, 112], brake: [94, 2, 82, 82], wheelie: [94, 94, 82, 52], stoppie: [94, 156, 82, 52], enter: [14, 124, 58], fire: [186, 84, 66], aim: [186, 160, 56] };
const HOP = { ...BIKE, hand: [14, 192, 52] };
const BOAT = { gas: [2, 2, 82, 112], brake: [94, 2, 82, 82], enter: [14, 124, 58], horn: [100, 94, 52] };
const PLANE = { gas: [2, 2, 86, 86], brake: [2, 96, 86, 60], gear: [98, 14, 62], enter: [98, 88, 58] };
const SHIP = { wheelie: [2, 96, 86, 86], stoppie: [2, 2, 86, 86], enter: [98, 14, 62], fire: [98, 86, 70], aim: [178, 60, 56], gear: [2, 192, 78, 50], horn: [90, 192, 78, 50] };
const TURRET = { fire: [2, 2, 96], aim: [108, 8, 66], gear: [18, 108, 78, 50], enter: [108, 88, 60] };
const HELI = { wheelie: [2, 96, 86, 86], stoppie: [2, 2, 86, 86], enter: [98, 14, 62], fire: [98, 86, 70], aim: [178, 60, 56] };
// the stick does the gas and brakes too (a setting)
const CAR1 = { hand: [2, 2, 88], enter: [10, 102, 60], horn: [102, 6, 56], fire: [82, 82, 70], aim: [162, 76, 56] };
const BIKE1 = { wheelie: [2, 72, 96, 58], stoppie: [108, 2, 96, 58], enter: [10, 142, 60], fire: [108, 72, 70], aim: [108, 152, 56] };
const BOAT1 = { enter: [2, 2, 78], horn: [92, 6, 56] };
const RIDE = { fire: [2, 2, 90], aim: [80, 80, 62], reload: [104, 6, 60], enter: [8, 104, 62] };

const ACTS = ['fire', 'aim', 'jump', 'sprint', 'enter', 'use', 'reload', 'horn', 'hand', 'gas', 'brake', 'wheelie', 'stoppie', 'gear', 'lookBack'];
const ICON = { aim: 'aim', jump: 'jump', sprint: 'sprint', use: 'use', reload: 'reload', horn: 'horn', hand: 'brake', gear: 'gear', lookBack: 'sneak' };
const TITLE = { fire: 'Fire', aim: 'Aim', jump: 'Jump', sprint: 'Run', enter: 'Get in or out', use: 'Use', reload: 'Reload', horn: 'Horn', hand: 'Handbrake', gas: 'Gas', brake: 'Brake and reverse', wheelie: 'Lean back', stoppie: 'Lean forward', gear: 'Landing gear', lookBack: 'Sneak' };

export class Touch {
  constructor(input) {
    this.in = input;
    this.root = document.getElementById('touch');
    this.root.innerHTML = `<div id="touchzone"></div>
      <div id="stick" class="rest"><i class="s-u"></i><i class="s-d"></i><i class="s-l"></i><i class="s-r"></i><div id="knob"></div></div>
      <div class="tbtns">${ACTS.map((a) => `<div class="tbtn${a === 'fire' ? ' big' : a === 'gas' || a === 'brake' ? ' pedal' : a === 'use' || a === 'enter' ? ' act' : ''}" data-act="${a}" title="${TITLE[a]}"></div>`).join('')}</div>
      <div class="qbar"><button data-q="phone" aria-label="Phone">${ico('phone')}</button><button data-q="hat" aria-label="Headwear">${ico('cap')}</button><button data-q="camera" aria-label="Camera">${ico('camera')}</button><button data-q="menu" aria-label="Menu">${ico('menu')}</button></div>`;
    this.btn = {}; this.face = {};
    for (const b of this.root.querySelectorAll('.tbtn')) this.btn[b.dataset.act] = b;
    this.stick = this.root.querySelector('#stick'); this.knob = this.root.querySelector('#knob');
    this.gas = this.brake = false; this.run = false; this.mode = ''; this.key = '';
    const on = () => { if (!G.isTouch) { G.isTouch = true; document.body.classList.add('touch'); this.fit(); } };
    addEventListener('touchstart', on, { passive: true, capture: true });
    if (G.cg.device ? G.cg.device !== 'desktop' : 'ontouchstart' in window && navigator.maxTouchPoints > 0) on();
    this.fit(); addEventListener('resize', () => this.fit());
    this.bindZone(); this.bindButtons(); this.bindQuick();
  }
  // bigger buttons on bigger screens (a tablet is held further away and has room), times your own setting
  fit() {
    const s = Math.min(innerWidth, innerHeight), own = (G.save && G.save.data && G.save.data.settings.tsize) || 1;
    this.u = (s < 380 ? 0.88 : s < 480 ? 0.94 : s < 700 ? 1.06 : s < 900 ? 1.18 : 1.28) * own;
    this.root.style.setProperty('--u', this.u.toFixed(3));
  }

  // ------------------------------------------------------------ the stick, and looking around
  bindZone() {
    const I = this.in, zone = this.root.querySelector('#touchzone'), stick = this.stick, knob = this.knob;
    zone.addEventListener('touchstart', (e) => {
      for (const t of e.changedTouches) {
        if (t.clientX < innerWidth * 0.42 && I.joy.id === null) {
          I.joy.id = t.identifier; I.joy.ox = t.clientX; I.joy.oy = t.clientY; I.joy.x = 0; I.joy.y = 0;
          stick.classList.remove('rest'); stick.style.left = t.clientX + 'px'; stick.style.top = t.clientY + 'px'; knob.style.transform = 'translate(-50%,-50%)';
        } else if (!I.lookTouch) I.lookTouch = { id: t.identifier, x: t.clientX, y: t.clientY };
      }
      e.preventDefault();
    }, { passive: false });
    addEventListener('touchmove', (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === I.joy.id) {
          let dx = t.clientX - I.joy.ox, dy = this.bar ? 0 : t.clientY - I.joy.oy;
          const R = (this.bar ? 62 : 55) * this.u, l = Math.hypot(dx, dy);
          if (l > R) { dx *= R / l; dy *= R / l; }
          I.joy.x = dx / R; I.joy.y = -dy / R;
          knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
        } else if (I.lookTouch && t.identifier === I.lookTouch.id) {
          I.look.x += (t.clientX - I.lookTouch.x) * 0.0055 * I.sens; I.look.y += (t.clientY - I.lookTouch.y) * 0.0045 * I.sens;
          I.lookTouch.x = t.clientX; I.lookTouch.y = t.clientY;
        }
      }
    }, { passive: true });
    const end = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === I.joy.id) { I.joy.id = null; I.joy.x = I.joy.y = 0; stick.classList.add('rest'); knob.style.transform = ''; this.setRun(false); }
        if (I.lookTouch && t.identifier === I.lookTouch.id) I.lookTouch = null;
      }
    };
    addEventListener('touchend', end); addEventListener('touchcancel', end);
  }
  setRun(on) { this.run = on; this.in.held.sprint = on; this.btn.sprint.classList.toggle('lit', on); }

  // ------------------------------------------------------------ the buttons
  bindButtons() {
    const I = this.in;
    for (const act of ACTS) {
      const b = this.btn[act];
      b.addEventListener('touchstart', (e) => {
        e.preventDefault(); e.stopPropagation();
        b.classList.add('on');
        const t = e.changedTouches[0];
        if (act === 'fire') { I.fire = true; I.firePressed = true; if (!I.lookTouch) I.lookTouch = { id: t.identifier, x: t.clientX, y: t.clientY }; } // drag it to aim while you shoot
        else if (act === 'aim') { I.aimToggle = !I.aimToggle; b.classList.toggle('lit', I.aimToggle); }
        else if (act === 'gas' || act === 'brake') this[act] = true;
        else if (act === 'wheelie' || act === 'stoppie') I[act] = true;
        else if (act === 'sprint') { this.runAt = performance.now(); this.runWas = this.run; this.setRun(true); }
        else if (act === 'hand') { I.held.jump = true; I.press('jump'); }
        else { I.held[act] = true; I.press(act); }
      }, { passive: false });
      const up = () => {
        b.classList.remove('on');
        if (act === 'fire') I.fire = false;
        else if (act === 'gas' || act === 'brake') this[act] = false;
        else if (act === 'wheelie' || act === 'stoppie') I[act] = false;
        // a tap keeps you running until you let go of the stick (or tap again), holding it runs for as long as you hold
        else if (act === 'sprint') { if (this.runWas || performance.now() - this.runAt > 320 || I.joy.id === null) this.setRun(false); }
        else if (act === 'hand') I.held.jump = false;
        else if (act !== 'aim') I.held[act] = false;
      };
      b.addEventListener('touchend', up); b.addEventListener('touchcancel', up);
    }
  }
  bindQuick() {
    const bar = this.root.querySelector('.qbar');
    this.q = {}; for (const b of bar.children) this.q[b.dataset.q] = b;
    const go = (e) => { const b = e.target.closest('[data-q]'); if (!b) return; e.preventDefault(); e.stopPropagation(); if (performance.now() - (this.qAt || 0) < 250) return; this.qAt = performance.now(); this.in.press(b.dataset.q); };
    bar.addEventListener('touchstart', go, { passive: false }); bar.addEventListener('click', go);
  }
  // everything let go of at once: changing seats mid-press must not leave the gas on
  drop() {
    const I = this.in;
    this.gas = this.brake = I.wheelie = I.stoppie = false; I.fire = false; I.held.jump = I.held.use = I.held.enter = I.held.lookBack = false;
    for (const a in this.btn) this.btn[a].classList.remove('on');
    if (I.aimToggle) { I.aimToggle = false; this.btn.aim.classList.remove('lit'); }
    if (this.run) this.setRun(false);
  }

  // ------------------------------------------------------------ which buttons, where
  // c: { v (vehicle), drone, pass, lim (somebody's talking), swim, dive, sneak, gun, vgun, near, use, hold, police }
  update(c) {
    if (!G.isTouch) return;
    const S = G.save.data.settings, ped = S.pedals !== false, v = c.v;
    const mode = c.dive ? 'dive' : c.drone ? 'drone' : v ? (v.kind === 'plane' ? 'plane' : v.def.vtol ? 'ship' : v.def.fly ? 'heli' : v.kind === 'boat' ? 'boat' : v.kind === 'bike' ? 'bike' : v.def.hop ? 'hop' : 'car') : c.pass ? 'pass' : c.tur ? 'turret' : c.lim ? 'talk' : c.swim ? 'swim' : c.chute ? 'chute' : c.fall ? 'fall' : 'foot';
    const pedals = mode === 'plane' || (ped && (mode === 'car' || mode === 'bike' || mode === 'hop' || mode === 'boat'));
    if (mode !== this.mode) { this.drop(); this.mode = mode; }
    if (c.gun !== this.gun) { this.gun = c.gun; if (!c.gun && !c.vgun && this.in.aimToggle) { this.in.aimToggle = false; this.btn.aim.classList.remove('lit'); } }
    this.pedals = pedals; this.fly = mode === 'plane'; this.bar = pedals && !this.fly;
    const hat = !!(G.save.data.inv.hats && G.save.data.inv.hats.length), worn = !!G.save.data.look.hat;
    const key = [mode, pedals, c.gun, c.vgun, c.near, c.use, c.hold, c.police, hat, worn, G.phone.open].join();
    this.btn.lookBack.classList.toggle('lit', !!c.sneak);
    if (key === this.key) return;
    this.key = key;
    let T;
    if (mode === 'foot') { T = { fire: WALK.fire, sprint: WALK.sprint, jump: WALK.jump, lookBack: WALK.lookBack }; if (c.gun) { T.aim = WALK.aim; T.reload = WALK.reload; } }
    else if (mode === 'dive') T = { fire: WALK.fire, sprint: WALK.sprint, jump: [8, 104, 66], lookBack: [84, 98, 60] };
    else if (mode === 'fall') T = { jump: [28, 60, 104] };
    else if (mode === 'chute') T = { jump: [16, 84, 74], enter: [112, 40, 58] };
    else if (mode === 'swim' || mode === 'talk') T = {};
    else {
      const all = { car: ped ? CAR : CAR1, bike: ped ? BIKE : BIKE1, hop: ped ? HOP : BIKE1, boat: ped ? BOAT : BOAT1, plane: PLANE, heli: HELI, drone: HELI, pass: RIDE, ship: SHIP, turret: TURRET }[mode];
      T = { ...all };
      if (!c.vgun && mode !== 'ship' && mode !== 'turret') { delete T.fire; delete T.aim; delete T.reload; }
    }
    if (!v && !c.drone && !c.pass && !c.tur) {
      if (c.hold) T.use = [160, 64, 86]; else if (c.use) T.use = WALK.use;
      if (c.near && mode !== 'talk' && mode !== 'chute') T.enter = WALK.enter;
    } else if (c.use || c.hold) T.use = [186, 4, 58];
    // what's drawn on them
    const text = { gas: this.fly ? 'Power' : 'Gas', brake: this.fly ? 'Less' : 'Brake', wheelie: mode === 'heli' || mode === 'drone' || mode === 'ship' ? 'Up' : mode === 'hop' ? 'Hop' : 'Wheelie', stoppie: mode === 'heli' || mode === 'drone' || mode === 'ship' ? 'Down' : mode === 'hop' ? 'Rock' : 'Stoppie' };
    if (mode === 'ship') { text.gear = 'Tilt'; text.horn = 'Ramp'; } if (mode === 'turret') text.gear = 'Next';
    if (c.hold) text.use = 'Hold'; if (mode === 'dive') { text.jump = 'Up'; text.lookBack = 'Down'; }
    if (mode === 'fall') text.jump = 'Chute'; if (mode === 'chute') { text.jump = 'Brake'; text.enter = 'Let go'; }
    const icon = { ...ICON, fire: (mode === 'foot' || mode === 'dive') && !c.gun ? 'fist' : 'fire', enter: v || c.pass || c.drone || c.tur ? 'out' : 'car', horn: c.police ? 'siren' : 'horn' };
    for (const a of ACTS) {
      const b = this.btn[a], p = T[a];
      b.style.display = p ? 'grid' : 'none';
      if (!p) continue;
      b.style.setProperty('--x', p[0]); b.style.setProperty('--y', p[1]); b.style.setProperty('--w', p[2]); b.style.setProperty('--h', p[3] || p[2]);
      b.classList.toggle('round', !p[3]);
      const face = text[a] ? 't' + text[a] : icon[a];
      if (this.face[a] !== face) { this.face[a] = face; b.innerHTML = text[a] ? `<span>${text[a]}</span>` : ico(icon[a]); }
    }
    const cl = this.root.classList;
    cl.toggle('m-bar', this.bar); cl.toggle('m-fly', this.fly); cl.toggle('m-talk', mode === 'talk');
    document.body.classList.toggle('seated', (!!v || !!c.pass || !!c.drone) || !!(G.moves && G.moves.air));
    this.q.hat.style.display = hat ? '' : 'none'; this.q.hat.classList.toggle('lit', worn); this.q.phone.classList.toggle('lit', G.phone.open);
  }
}
