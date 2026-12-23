// Unified input: keyboard + mouse, touch (floating joystick + buttons), gamepad.
import { G, clamp } from './game.js';
import { ico } from './icons.js';

const KEYMAP = {
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  Space: 'jump', ShiftLeft: 'sprint', ShiftRight: 'sprint', KeyF: 'enter', Enter: 'enter', KeyE: 'use', KeyR: 'reload',
  KeyH: 'horn', Tab: 'phone', KeyP: 'phone', KeyM: 'map', Escape: 'menu', KeyV: 'camera', KeyQ: 'prevWeapon', KeyX: 'nextWeapon',
  KeyC: 'lookBack', KeyT: 'chat', KeyG: 'gear', KeyB: 'hat',
};

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.held = {};       // action -> bool
    this.pressed = {};    // action -> pressed this frame
    this.move = { x: 0, y: 0 };
    this.look = { x: 0, y: 0 };
    this.fire = false; this.aim = false; this.firePressed = false;
    this.slot = -1;       // inventory slot pressed this frame
    this.touchUI = false;
    this.locked = false;
    this.blockKeys = false; // when typing in phone chat
    this.wheelie = false; this.stoppie = false;
    this.joy = { id: null, ox: 0, oy: 0, x: 0, y: 0 };
    this.lookTouch = null;
    this.ctx = {};
    this.sens = 1;
    this.bindKeyboard();
    this.bindMouse();
    this.bindTouch();
  }

  bindKeyboard() {
    addEventListener('keydown', (e) => {
      if (this.blockKeys) { if (e.code === 'Escape') this.press('menu'); return; }
      const a = KEYMAP[e.code];
      if (e.code.startsWith('Digit')) { const n = +e.code.slice(5); this.slot = n === 0 ? 9 : n - 1; }
      if (a) {
        if (!this.held[a]) this.press(a);
        this.held[a] = true;
        if (a !== 'menu') e.preventDefault();
      }
    });
    addEventListener('keyup', (e) => { const a = KEYMAP[e.code]; if (a) this.held[a] = false; });
    addEventListener('blur', () => { this.held = {}; this.fire = false; this.aim = false; });
  }
  press(a) { this.pressed[a] = true; }

  bindMouse() {
    const c = this.canvas;
    c.addEventListener('mousedown', (e) => {
      if (G.isTouch) return;
      if (!this.locked && G.started && !G.uiOpen) { c.requestPointerLock && c.requestPointerLock(); }
      if (e.button === 0) { this.fire = true; this.firePressed = true; }
      if (e.button === 2) this.aim = true;
    });
    addEventListener('mouseup', (e) => { if (e.button === 0) this.fire = false; if (e.button === 2) this.aim = false; });
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('mousemove', (e) => {
      if (this.locked) { this.look.x += e.movementX * 0.0022 * this.sens; this.look.y += e.movementY * 0.0022 * this.sens; }
    });
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === c; });
    c.addEventListener('wheel', (e) => { this.wheel = (this.wheel || 0) + Math.sign(e.deltaY); }, { passive: true });
  }
  unlock() { if (document.exitPointerLock && this.locked) document.exitPointerLock(); }

  // ------------------------------------------------------------ touch
  bindTouch() {
    const root = document.getElementById('touch');
    this.touchRoot = root;
    const enable = () => {
      if (!G.isTouch) { G.isTouch = true; document.body.classList.add('touch'); }
    };
    addEventListener('touchstart', enable, { passive: true, capture: true });
    if ('ontouchstart' in window && navigator.maxTouchPoints > 0) enable();
    const zone = document.getElementById('touchzone');
    const stick = document.getElementById('stick'), knob = document.getElementById('knob');
    root.querySelectorAll('[data-ico]').forEach((e) => e.insertAdjacentHTML('afterbegin', ico(e.dataset.ico)));
    const btns = root.querySelectorAll('[data-act]');
    const W = () => window.innerWidth;
    zone.addEventListener('touchstart', (e) => {
      for (const t of e.changedTouches) {
        if (t.clientX < W() * 0.42 && this.joy.id === null) {
          this.joy.id = t.identifier; this.joy.ox = t.clientX; this.joy.oy = t.clientY; this.joy.x = 0; this.joy.y = 0;
          stick.classList.remove('rest'); stick.style.left = t.clientX + 'px'; stick.style.top = t.clientY + 'px';
          knob.style.transform = 'translate(-50%,-50%)';
        } else if (!this.lookTouch) {
          this.lookTouch = { id: t.identifier, x: t.clientX, y: t.clientY };
        }
      }
      e.preventDefault();
    }, { passive: false });
    const move = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === this.joy.id) {
          let dx = t.clientX - this.joy.ox, dy = t.clientY - this.joy.oy;
          const R = 55, l = Math.hypot(dx, dy);
          if (l > R) { dx *= R / l; dy *= R / l; }
          this.joy.x = dx / R; this.joy.y = -dy / R;
          knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
        } else if (this.lookTouch && t.identifier === this.lookTouch.id) {
          this.look.x += (t.clientX - this.lookTouch.x) * 0.0055 * this.sens;
          this.look.y += (t.clientY - this.lookTouch.y) * 0.0045 * this.sens;
          this.lookTouch.x = t.clientX; this.lookTouch.y = t.clientY;
        }
      }
    };
    const end = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === this.joy.id) { this.joy.id = null; this.joy.x = this.joy.y = 0; stick.classList.add('rest'); knob.style.transform = ''; }
        if (this.lookTouch && t.identifier === this.lookTouch.id) this.lookTouch = null;
      }
    };
    addEventListener('touchmove', move, { passive: true });
    addEventListener('touchend', end); addEventListener('touchcancel', end);
    // buttons (some also act as a look-drag while held, like the fire button)
    btns.forEach((b) => {
      const act = b.dataset.act;
      b.addEventListener('touchstart', (e) => {
        e.preventDefault(); e.stopPropagation();
        b.classList.add('on');
        const t = e.changedTouches[0];
        if (act === 'fire') { this.fire = true; this.firePressed = true; if (!this.lookTouch) this.lookTouch = { id: t.identifier, x: t.clientX, y: t.clientY }; }
        else if (act === 'aim') { this.aimToggle = !this.aimToggle; b.classList.toggle('lit', this.aimToggle); }
        else if (act === 'wheelie') this.wheelie = true;
        else if (act === 'stoppie') this.stoppie = true;
        else { this.held[act] = true; this.press(act); }
      }, { passive: false });
      const up = (e) => {
        b.classList.remove('on');
        if (act === 'fire') this.fire = false;
        else if (act === 'wheelie') this.wheelie = false;
        else if (act === 'stoppie') this.stoppie = false;
        else if (act !== 'aim') this.held[act] = false;
      };
      b.addEventListener('touchend', up); b.addEventListener('touchcancel', up);
    });
  }

  // contextual touch buttons
  setContext(ctx) {
    const c = this.ctx;
    for (const k in ctx) {
      if (c[k] !== ctx[k]) { c[k] = ctx[k]; this.touchRoot.classList.toggle('ctx-' + k, !!ctx[k]); }
    }
  }

  // ------------------------------------------------------------ per-frame
  update(dt) {
    let mx = 0, my = 0;
    if (this.held.left) mx -= 1; if (this.held.right) mx += 1;
    if (this.held.up) my += 1; if (this.held.down) my -= 1;
    if (this.joy.id !== null) { mx += this.joy.x; my += this.joy.y; }
    // gamepad
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const gp = pads && (pads[0] || pads[1]);
    this.gpFire = false; this.gpAim = false; this.gpWheelie = false; this.gpStoppie = false;
    if (gp) {
      const dz = (v) => (Math.abs(v) < 0.15 ? 0 : v);
      mx += dz(gp.axes[0]); my -= dz(gp.axes[1]);
      this.look.x += dz(gp.axes[2]) * dt * 3.2 * this.sens; this.look.y += dz(gp.axes[3]) * dt * 2.4 * this.sens;
      const B = (i) => gp.buttons[i] && gp.buttons[i].pressed;
      const prev = this.gpPrev || [];
      const edge = (i, a) => { if (B(i) && !prev[i]) this.press(a); if (!!B(i) !== !!prev[i]) this.held[a] = !!B(i); };
      this.gpFire = B(7); this.gpAim = B(6);
      if (B(7) && !prev[7]) this.firePressed = true;
      edge(0, 'jump'); edge(3, 'enter'); edge(2, 'use'); edge(1, 'sprint'); edge(9, 'phone'); edge(8, 'map'); edge(10, 'gear');
      if (B(5) && !prev[5]) { this.press('nextWeapon'); this.bumperWeapon = true; } // (on a bike these lean instead)
      if (B(4) && !prev[4]) { this.press('prevWeapon'); this.bumperWeapon = true; }
      if (B(15) && !prev[15]) this.press('nextWeapon'); // D-pad ← → switch weapons too, also on a bike
      if (B(14) && !prev[14]) this.press('prevWeapon');
      this.gpWheelie = B(4); this.gpStoppie = B(5); // LB / RB lean back / forward on bikes
      this.gpPrev = gp.buttons.map((b) => b.pressed);
    }
    const l = Math.hypot(mx, my);
    if (l > 1) { mx /= l; my /= l; }
    this.move.x = mx; this.move.y = my;
    this.fireHeld = this.fire || this.gpFire;
    this.aimHeld = this.aim || this.gpAim || !!this.aimToggle;
    this.wheelieHeld = this.wheelie || this.held.sprint || this.gpWheelie;
    this.stoppieHeld = this.stoppie || this.held.jump || this.gpStoppie;
    if (this.wheel) { if (this.wheel > 0) this.press('nextWeapon'); else this.press('prevWeapon'); this.wheel = 0; }
  }

  consumeLook() { const l = { x: this.look.x, y: this.look.y }; this.look.x = 0; this.look.y = 0; return l; }

  endFrame() {
    for (const k in this.pressed) this.pressed[k] = false;
    this.firePressed = false;
    this.bumperWeapon = false;
    this.slot = -1;
  }
}
