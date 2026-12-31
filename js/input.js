// Unified input: keyboard + mouse, touch (floating joystick + buttons), controllers (pad.js).
import { G, clamp } from './game.js';
import { Touch } from './touch.js';
import { Pad } from './pad.js';

const KEYMAP = {
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  Space: 'jump', ShiftLeft: 'sprint', ShiftRight: 'sprint', KeyF: 'enter', Enter: 'enter', KeyE: 'use', KeyR: 'reload',
  KeyH: 'horn', Tab: 'phone', KeyP: 'phone', KeyM: 'map', Escape: 'menu', KeyV: 'camera', KeyQ: 'prevWeapon', KeyX: 'nextWeapon',
  KeyC: 'lookBack', KeyT: 'chat', KeyG: 'gear', KeyB: 'hat', KeyY: 'yes', KeyN: 'no', KeyZ: 'cover',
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
    this.locked = false;
    this.blockKeys = false; // when typing in phone chat
    this.wheelie = false; this.stoppie = false;
    this.joy = { id: null, ox: 0, oy: 0, x: 0, y: 0 };
    this.lookTouch = null;
    this.sens = 1;
    this.bindKeyboard();
    this.bindMouse();
    this.touch = new Touch(this);
    this.pad = G.pad = new Pad(this);
  }

  bindKeyboard() {
    addEventListener('keydown', (e) => {
      if (!e.isTrusted) return; // (the controller's own typing)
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
    addEventListener('blur', () => { this.held = {}; this.fire = false; this.aim = false; this.touch.drop(); });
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

  // ------------------------------------------------------------ per-frame
  update(dt) {
    let mx = 0, my = 0;
    if (this.held.left) mx -= 1; if (this.held.right) mx += 1;
    if (this.held.up) my += 1; if (this.held.down) my -= 1;
    // touch: with pedals on the screen the stick only steers; in a plane it is the flight stick (pull it down to climb)
    const T = this.touch;
    this.pitch = 0;
    if (this.joy.id !== null) { mx += this.joy.x; if (!T.pedals) my += this.joy.y; else if (T.fly) this.pitch = -this.joy.y; }
    if (T.pedals) my += (T.gas ? 1 : 0) - (T.brake ? 1 : 0);
    // a controller adds its own: sticks into move and look, buttons into held and pressed
    this.gpFire = this.gpAim = this.gpWheelie = this.gpStoppie = false; this.move.x = this.move.y = 0;
    if (this.pad.read(dt)) { mx += this.move.x; my += this.move.y; }
    const l = Math.hypot(mx, my);
    if (T.pedals || this.pad.drive) { mx = clamp(mx, -1, 1); my = clamp(my, -1, 1); } // full gas and full lock at the same time
    else if (l > 1) { mx /= l; my /= l; }
    this.move.x = mx; this.move.y = my;
    this.fireHeld = this.fire || this.gpFire;
    this.aimHeld = this.aim || this.gpAim || !!this.aimToggle;
    this.wheelieHeld = this.wheelie || this.held.sprint || this.gpWheelie;
    this.stoppieHeld = this.stoppie || this.held.jump || this.gpStoppie;
    this.rolled = this.wheel || 0; if (this.wheel) { if (this.wheel > 0) this.press('nextWeapon'); else this.press('prevWeapon'); this.wheel = 0; }
  }

  consumeLook() { const l = { x: this.look.x, y: this.look.y }; this.look.x = 0; this.look.y = 0; return l; }

  endFrame() {
    for (const k in this.pressed) this.pressed[k] = false;
    this.firePressed = false;
    this.slot = -1;
  }
}
