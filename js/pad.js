// Controllers: a DualSense or DualShock, an Xbox one, or anything else the browser knows. What every button does on foot,
// at the wheel and in the air, a cursor for every menu and screen (with a keyboard to type on), vibration, and the names
// and pictures of the buttons in the game's hints. With a DualSense in Chrome or Edge the triggers, the light bar and the
// touchpad join in (dualsense.js).
import { G, bus, clamp, escapeHtml } from './game.js';
import { DualSense, FX } from './dualsense.js';

const DEAD = 0.13, ON = 0.35;
// buttons by where they sit (the browser's "standard" order), and what's printed on them
const AT = { x: 0, o: 1, s: 2, t: 3, L1: 4, R1: 5, L2: 6, R2: 7, share: 8, opt: 9, L3: 10, R3: 11, up: 12, down: 13, left: 14, right: 15, home: 16, pad: 17 };
const NAMES = {
  ps: { x: '✕', o: '○', s: '□', t: '△', L1: 'L1', R1: 'R1', L2: 'L2', R2: 'R2', L3: 'L3', R3: 'R3', share: 'Create', opt: 'Options', map: 'the touchpad' },
  xb: { x: 'A', o: 'B', s: 'X', t: 'Y', L1: 'LB', R1: 'RB', L2: 'LT', R2: 'RT', L3: 'LS', R3: 'RS', share: 'View', opt: 'Menu', map: 'View' },
  nt: { x: 'B', o: 'A', s: 'Y', t: 'X', L1: 'L', R1: 'R', L2: 'ZL', R2: 'ZR', L3: 'LS', R3: 'RS', share: 'Minus', opt: 'Plus', map: 'Minus' },
};
const SAME = { up: 'D-pad up', down: 'D-pad down', left: 'D-pad left', right: 'D-pad right', ls: 'left stick', rs: 'right stick' };
const svg = (p) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="square" aria-hidden="true">${p}</svg>`;
const DPAD = (a) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" opacity=".38" d="M9 2h6v7h7v6h-7v7H9v-7H2V9h7z"/><path fill="currentColor" d="M9 2h6v7l-3 3-3-3z" transform="rotate(${a} 12 12)"/></svg>`;
const STICK = (l) => `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" stroke-width="2"/><text x="12" y="16.4" text-anchor="middle" font-size="12" font-weight="700" fill="currentColor">${l}</text></svg>`;
const ART = { x: svg('<path d="M5.5 5.5l13 13M18.5 5.5l-13 13"/>'), o: svg('<circle cx="12" cy="12" r="7.6"/>'), s: svg('<path d="M5 5h14v14H5z"/>'), t: svg('<path d="M12 4.2L20.6 19H3.4z"/>'), up: DPAD(0), right: DPAD(90), down: DPAD(180), left: DPAD(270), ls: STICK('L'), rs: STICK('R'), map: svg('<path d="M3 6h18v9l-3 4H6l-3-4z"/>') };
// what the hints say for the keyboard, and the button that does it here
const KEYS = { E: 's', F: 't', Space: 'x', Tab: 'up', C: 'o', M: 'map', G: 'L3', S: 'ls', W: 'ls', A: 'ls', D: 'ls', Y: 'up', N: 'down' };
const PRESS = 'button,a[href],input,select,textarea,label,summary,[role=button],[role=tab],[data-a],[data-m],[data-h],[data-s],[data-do],[data-i],[data-r],[data-v],[data-t],[data-close]';
const TYPE = (e) => e && (e.tagName === 'TEXTAREA' || (e.tagName === 'INPUT' && !/^(checkbox|radio|range|button|submit|color|file)$/.test(e.type)));

// how each gun's trigger feels, ready and while it fires, and how heavy it is to hold up
const GUNS = {
  pistol: { r: FX.gun(3, 5, 4), l: FX.push(2, 1) }, smg: { r: FX.push(4, 2), auto: FX.buzz(3, 3, 15), l: FX.push(2, 2) }, shotgun: { r: FX.gun(3, 6, 8), l: FX.push(2, 3) },
  rifle: { r: FX.push(3, 3), auto: FX.buzz(3, 6, 10), l: FX.push(2, 4) }, rpg: { r: FX.gun(2, 7, 8), l: FX.push(1, 6) },
};
const KICK = { pistol: [0.35, 0.55, 0.09], smg: [0.25, 0.5, 0.07], shotgun: [1, 0.8, 0.2], rifle: [0.5, 0.6, 0.08], rpg: [1, 1, 0.5], fist: [0.15, 0.3, 0.08] };
const OFF = FX.off();

export class Pad {
  constructor(I) {
    this.I = I; this.on = false; this.gp = null; this.kind = 'ps'; this.sony = false; this.b = []; this.was = []; this.eat = {}; this.acts = {}; this.menu = null;
    this.c = { x: innerWidth / 2, y: innerHeight / 2, tx: 0, ty: 0, go: 0 }; this.hot = null; this.rep = 0; this.t = 0; this.pulses = []; this.shook = 0; this.flash = null; this.run = false; this.slow = 0;
    this.ds = new DualSense(); this.ds.onChange = (ok) => { this.said = this.said || ok; if (ok && G.ui && G.started && this.asked) { this.asked = false; G.ui.toast('DualSense linked: triggers, light bar and touchpad are on'); this.shake(0.4, 0.6, 0.15); } bus.emit('padChanged'); };
    const cur = this.cur = document.createElement('div'); cur.id = 'padcur'; document.body.appendChild(cur);
    // a mouse, a key or a finger takes over again
    const off = (e) => { if (e.isTrusted && this.on) this.active(false); };
    addEventListener('mousemove', (e) => { if (Math.abs(e.movementX) + Math.abs(e.movementY) > 8) off(e); }, true);
    for (const k of ['mousedown', 'keydown', 'touchstart']) addEventListener(k, off, { capture: true, passive: true });
    document.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('[data-pad=link]')) this.link(); });
    this.feel();
  }
  get set() { return G.save ? G.save.data.settings : {}; }
  name(k) { return NAMES[this.kind][k] || SAME[k] || k; }
  // a button's picture for the hints
  chip(k) { const a = (this.kind === 'ps' || !'xost'.includes(k)) && ART[k === 'share' ? '' : k]; return `<i class="gpb${'xost'.includes(k) ? ' gpb-' + k : ''} ${this.kind}">${a || this.name(k)}</i>`; }
  key(k) { return this.chip(KEYS[k] || k); }
  text(t) { return String(t).replace(/\{(\w+)\}/g, (m, k) => this.name(k)); }
  // "Hold E: pick the lock" and "(F)" in a line written for a keyboard
  words(t) { return String(t).replace(/\b([Hh])old E\b/g, (m, h) => `${h}old ${this.name('s')}`).replace(/\(([EFC])\)/g, (m, k) => `(${this.name(KEYS[k])})`).replace(/ ?\([GB]\)/g, ''); }
  active(v) {
    if (v === this.on) return; this.on = v; document.body.classList.toggle('padon', v); if (!v) { this.show(false); this.letGo(); } bus.emit('padChanged');
    if (v && G.ui && G.started && !this.said) { this.said = true; const d = G.save.data; G.ui.toast(this.text(`${this.label()} ready. {opt} pauses, {up} is your phone, {map} the map`), 5200); if (this.five && this.ds.can && !this.ds.on && !d.dsTip) { d.dsTip = 1; G.save.dirty(); G.ui.toast('Feel the triggers: Settings, Controller, Connect. One click with your mouse', 7000); } }
  }
  label() { return this.five ? 'DualSense' : this.kind === 'ps' ? 'DualShock' : this.kind === 'nt' ? 'Controller' : /xbox|045e|xinput/i.test(this.gp ? this.gp.id : '') ? 'Xbox controller' : 'Controller'; }
  letGo() { const I = this.I; for (const a in this.acts) if (this.acts[a]) I.held[a] = false; this.acts = {}; this.run = false; if (this.fishing) { this.fishing = false; if (G.sea.fish) G.sea.press(false); } }

  // ---------------------------------------------------------------- every frame, from input.js. True: you're holding a controller
  find() {
    let l = null, best = null; try { l = navigator.getGamepads ? navigator.getGamepads() : null; } catch (e) { /* not allowed on this page */ }
    if (l) for (const g of l) if (g && g.connected && g.buttons.length >= 10 && (!best || g.timestamp > best.timestamp)) best = g;
    if (!best) { if (this.gp) { this.gp = null; this.said = false; this.active(false); if (G.ui && G.started) { G.ui.toast('Controller disconnected'); if (!G.uiOpen && !G.ui.dialogOpen && G.player && !G.player.cinematic) G.ui.openPause(); } } return null; }
    if (!this.gp || this.gp.id !== best.id) { const id = best.id; this.kind = /054c|dualsense|dualshock|playstation|sony|^wireless controller/i.test(id) ? 'ps' : /057e|nintendo|joy-con|pro controller/i.test(id) ? 'nt' : 'xb'; this.five = /0ce6|0df2|dualsense/i.test(id); this.eat = {}; best.buttons.forEach((b, i) => { if (b.pressed) this.eat[i] = 1; }); }
    return (this.gp = best);
  }
  down(k) { return !!this.b[AT[k]]; }
  hit(k) { return !!this.b[AT[k]] && !this.was[AT[k]]; }
  read(dt) {
    const g = this.find(), I = this.I; this.drive = false; if (!g) return false;
    const v = (i) => (g.buttons[i] ? g.buttons[i].value : 0); this.was = this.b; let any = false;
    this.b = g.buttons.map((b, i) => { const p = i === 6 || i === 7 ? b.value > ON : b.pressed; if (p) any = true; if (this.eat[i]) { if (!p) delete this.eat[i]; return false; } return p; });
    // sticks: round dead zone, gentle in the middle
    const st = (i) => { const x = g.axes[i] || 0, y = g.axes[i + 1] || 0, m = Math.hypot(x, y); if (m < DEAD) return [0, 0, 0]; const k = Math.min(1, (m - DEAD) / (0.95 - DEAD)); return [x / m * k, y / m * k, k]; };
    const L = st(0), R = st(2), l2 = Math.max(0, v(6) - 0.04) / 0.96, r2 = Math.max(0, v(7) - 0.04) / 0.96; if (any || L[2] > 0.3 || R[2] > 0.3 || this.ds.touch[0]) this.active(true); if (!this.on) return false;
    const root = this.menuRoot(), was = this.menu; this.menu = root;
    if (!!root !== !!was) { this.b.forEach((p, i) => { if (p) this.eat[i] = 1; }); this.b = this.b.map(() => false); this.letGo(); this.show(!!root); if (root) this.home(root); } else if (root && root !== was) this.home(root);
    if (root) { this.cursor(dt, root, L, R, l2, r2); return true; }
    this.play(dt, L, R, l2, r2); return true;
  }

  // ---------------------------------------------------------------- playing
  play(dt, L, R, l2, r2) {
    const I = this.I, P = G.player, c = P && P.char, v = c && c.vehicle, own = v && v.driver === c, a = {}, B = (k) => this.down(k);
    I.gpFire = I.gpAim = I.gpWheelie = I.gpStoppie = false; this.drive = false; if (!c) return;
    // look: quicker towards the edge, and quicker still when you hold it there. Slower with your sights up
    const m = R[2]; this.slow = m > 0.95 ? Math.min(1, this.slow + dt * 1.6) : 0; const k = m ? Math.pow(m, 1.8) / m : 0, q = (P.aiming ? 0.42 : 1) * I.sens * dt;
    I.look.x += R[0] * k * (3.1 + this.slow * 1.3) * q; I.look.y += R[1] * k * 2.1 * q;
    const say = (n, on) => { if (on) a[n] = true; };
    if (G.sea && G.sea.fish) { // the rod: any of these is the line
      const h = B('x') || B('s') || B('R2'); if (h !== !!this.fishing) { this.fishing = h; G.sea.press(h); } say('enter', B('o') || B('t')); this.apply(a); return;
    } this.fishing = false;
    const ask = G.social && G.social.ask, prompt = G.places && G.places.prompt;
    say('map', B('share') || B('pad')); say('menu', B('opt')); say('yes', ask && B('up')); say('no', ask && B('down')); say('phone', !ask && B('up'));
    say('prevWeapon', B('left')); say('nextWeapon', B('right')); say('enter', B('t')); say('use', B('s')); if (this.hit('s') && !(prompt && prompt.fn) && !(G.choke && G.choke.s)) I.press('reload');
    if (G.cutscene && G.cutscene.active) { say('jump', B('x')); this.skipT = B('o') ? (this.skipT || 0) + dt : 0; if (this.skipT > 0.7) { this.skipT = -9; G.cutscene.skip(); } this.apply(a); return; }
    if (G.bases && G.bases.drone) { I.move.x += L[0]; I.move.y -= L[1]; I.gpWheelie = r2 > 0.12; I.gpStoppie = l2 > 0.12; delete a.phone; this.apply(a); return; } // the base's drone
    if (own) {
      const bike = v.kind === 'bike', plane = v.kind === 'plane', fly = !!v.def.fly, hop = !!v.def.hop; this.drive = true; I.move.x += L[0];
      say('jump', B('x') && !fly && !bike); say('camera', !ask && B('down')); say('lookBack', B('R3')); say(plane ? 'gear' : 'horn', B('L3'));
      if (fly) { I.move.y -= L[1]; I.gpWheelie = r2 > 0.12; I.gpStoppie = l2 > 0.12; } else I.move.y += r2 - l2;
      if (plane) { I.pitch = L[1]; I.gpWheelie = B('L1'); I.gpStoppie = B('R1'); }
      else if (bike) { I.gpWheelie = B('L1') || (L[1] > 0.8 && Math.abs(L[0]) < 0.45 && r2 > 0.4); I.gpStoppie = B('R1') || (L[1] < -0.8 && Math.abs(L[0]) < 0.45 && l2 > 0.4); }
      else if (hop) { I.gpWheelie = B('L1'); I.gpStoppie = B('R1'); } else if (!fly) { I.gpAim = B('L1'); I.gpFire = B('R1'); }
      if (!plane && B('o')) I.gpFire = I.gpAim = true;
    } else {
      I.move.x += L[0]; I.move.y -= L[1]; I.gpFire = B('R2'); I.gpAim = B('L2');
      // in: run until you let go of the stick
      if (this.hit('L3')) this.run = !this.run; if (L[2] < 0.25) this.run = false;
      say('jump', B('x')); say('sprint', this.run); say('lookBack', B('o')); say('camera', B('R3')); say('prevWeapon', B('L1')); say('nextWeapon', B('R1'));
      if (!ask && this.hit('down')) { if (G.social && G.social.online && !v) G.social.show(); else a.hat = true; }
    }
    if (I.gpFire && (own ? this.hit('R1') || this.hit('o') : this.hit('R2'))) I.firePressed = true;
    // a finger over the touchpad: sideways is the next gun, up is the phone
    const f = this.ds.touch[0]; if (f && !f.used && performance.now() - f.t < 500) { const dx = f.x - f.x0, dy = f.y - f.y0; if (Math.abs(dx) > 420) { f.used = true; I.press(dx > 0 ? 'nextWeapon' : 'prevWeapon'); } else if (dy < -380) { f.used = true; I.press('phone'); } }
    this.apply(a);
  }
  apply(a) { const I = this.I, o = this.acts; for (const k in a) if (a[k] && !o[k]) { I.press(k); I.held[k] = true; } for (const k in o) if (o[k] && !a[k]) I.held[k] = false; this.acts = a; }

  // ---------------------------------------------------------------- menus: a cursor
  // whatever is open and on top. It can be a drawn screen in the world too (the plan on the wall, the elevator)
  menuRoot() {
    const $ = (id) => document.getElementById(id), RS = G.raceShow, H = G.heists;
    if (this.osk) return this.osk.el; if (G.ui && G.ui.dialogOpen) return $('dialog'); if (G.minimap && G.minimap.isOpen) return $('fullmap'); if (G.phone && G.phone.open) return $('phone');
    if (RS && RS.lobbyOn) return RS.lobbyEl; if (RS && RS.offer && RS.resEl) return RS.resEl; if (H && H.lobby && H.lobby.open) return H.lobby.panel;
    if (G.heistScreen && G.heistScreen.mode) return G.heistScreen.tap; if (G.endRoad && G.endRoad.mode === 'screen') return G.endRoad.tap; if (G.elevator && G.elevator.active && G.elevator.active.phase === 'pick') return G.elevator.tap;
    if (G.social && G.social.open) return G.social.el; if (G.uiOpen) return document.body; return null;
  }
  show(on) { this.cur.classList.toggle('on', on); if (!on) { this.warm(null); if (this.osk) this.type(null); } }
  drawn(root) { return root === (G.heistScreen && G.heistScreen.tap) || root === (G.endRoad && G.endRoad.tap) || root === (G.elevator && G.elevator.tap); }
  // where it starts: on the first thing you'd press
  home(root) {
    const c = this.c; c.go = 0; if (this.keep) { [c.x, c.y] = this.keep; this.keep = null; return; } if (this.drawn(root) || root.id === 'fullmap') { c.x = innerWidth / 2; c.y = innerHeight * 0.55; return; }
    setTimeout(() => { if (this.menu !== root) return; const l = this.items(root); if (!l.length) return; const f = l.find((q) => q.e.matches(root.id === 'osk' ? '[data-k=g]' : '.cta,.go,.on,[aria-selected=true]')) || l[0]; c.x = f.x; c.y = f.y; }, root.id === 'phone' ? 380 : 60);
  }
  items(root) {
    const out = [], W = innerWidth, Hh = innerHeight;
    for (const e of root.querySelectorAll(PRESS)) { if (e.disabled) continue; const r = e.getBoundingClientRect(); if (r.width < 6 || r.height < 6 || r.bottom < 4 || r.top > Hh - 4 || r.right < 4 || r.left > W - 4) continue; const x = clamp(r.left + r.width / 2, 3, W - 3), y = clamp(r.top + r.height / 2, 3, Hh - 3), at = document.elementFromPoint(x, y); if (!at || !(e === at || e.contains(at) || at.contains(e) && at.matches(PRESS))) continue; out.push({ e, x, y }); }
    return out;
  }
  under() { const { x, y } = this.c, e = document.elementFromPoint(x, y); if (!e) return null; const t = e.closest(PRESS); return t || (getComputedStyle(e).cursor === 'pointer' ? e : null); }
  warm(e) { if (e === this.hot) return; if (this.hot) this.hot.classList.remove('pad-hot'); this.hot = e; if (e && e !== document.body) e.classList.add('pad-hot'); this.cur.classList.toggle('at', !!e); }
  scroller(x, y, side) { for (let e = document.elementFromPoint(x, y); e && e !== document.body; e = e.parentElement) { const s = getComputedStyle(e); if (side ? e.scrollWidth > e.clientWidth + 4 && /auto|scroll/.test(s.overflowX) : e.scrollHeight > e.clientHeight + 4 && /auto|scroll/.test(s.overflowY)) return e; } return null; }
  // to the nearest button that way; nothing there: scroll, and look again
  jump(root, dx, dy, again) {
    const c = this.c, from = this.hot ? this.hot.getBoundingClientRect() : { left: c.x, right: c.x, top: c.y, bottom: c.y }; let best = null, bs = Infinity;
    for (const q of this.items(root)) { if (q.e === this.hot || q.e.contains(this.hot) && this.hot) continue; const r = q.e.getBoundingClientRect(), al = dx ? (dx > 0 ? r.left - from.right : from.left - r.right) : dy > 0 ? r.top - from.bottom : from.top - r.bottom, mid = dx ? (q.x - c.x) * dx : (q.y - c.y) * dy; if (mid < 5 || al < -Math.min(r.width, r.height) * 0.6) continue; const ac = dx ? Math.max(0, r.top - c.y, c.y - r.bottom) : Math.max(0, r.left - c.x, c.x - r.right), s = Math.max(0, al) + ac * 2.4 + Math.abs(dx ? q.y - c.y : q.x - c.x) * 0.25; if (s < bs) { bs = s; best = q; } }
    const sc = !again && this.scroller(c.x, c.y, !!dx), out = !best || bs > (dx ? innerWidth : innerHeight) * 0.45;
    if (sc && out) { const b0 = dx ? sc.scrollLeft : sc.scrollTop, w = (dx ? sc.clientWidth : sc.clientHeight) * 0.55; sc.scrollBy({ left: dx * w, top: dy * w, behavior: 'instant' }); const mv = (dx ? sc.scrollLeft : sc.scrollTop) - b0; if (Math.abs(mv) > 3) { c.x = clamp(c.x - (dx ? mv : 0), 4, innerWidth - 4); c.y = clamp(c.y - (dy ? mv : 0), 4, innerHeight - 4); this.warm(null); this.jump(root, dx, dy, true); return; } }
    if (best) { c.tx = best.x; c.ty = best.y; c.go = 1; bus.emit('sound', 'click'); }
  }
  cursor(dt, root, L, R, l2, r2) {
    const c = this.c, I = this.I, mm = G.minimap, map = root.id === 'fullmap' && mm.hub.tab === 'map', S = Math.min(1.4, Math.max(0.7, innerHeight / 900)), P = G.phone;
    I.move.x = I.move.y = 0; I.gpFire = I.gpAim = I.gpWheelie = I.gpStoppie = false;
    if (L[2]) { const v = Math.pow(L[2], 1.7) / L[2] * 1150 * S * (this.hot && !map ? 0.55 : 1) * dt; c.x += L[0] * v; c.y += L[1] * v; c.go = 0; }
    // a finger on the touchpad moves it too; two zoom the map
    const f = this.ds.touch[0], g = this.ds.touch[1]; if (f) { if (map && g) { const d = Math.hypot(f.x - g.x, f.y - g.y); if (this.pinch && Math.abs(d / this.pinch - 1) > 0.004) mm.zoomBy(d / this.pinch, c.x, c.y); this.pinch = d; } else { this.pinch = 0; c.x += (f.x - f.px) * 0.62 * S; c.y += (f.y - f.py) * 0.62 * S; if (Math.hypot(f.x - f.px, f.y - f.py) > 3) c.go = 0; } f.px = f.x; f.py = f.y; } else this.pinch = 0;
    if (map) { // the map slides along with the right stick, and when the cursor pushes against the side
      let px = R[0], py = R[1]; if (c.x < 6 && L[0] < 0) px += L[0]; if (c.x > innerWidth - 6 && L[0] > 0) px += L[0]; if (c.y < 6 && L[1] < 0) py += L[1]; if (c.y > innerHeight - 6 && L[1] > 0) py += L[1];
      if (px || py) { const a = mm.screenToWorld(0, 0), b = mm.screenToWorld(px * 900 * dt, py * 900 * dt); mm.anim = null; mm.vx += b.x - a.x; mm.vz += b.z - a.z; mm.clampView(); mm.drawFull(); }
      const z = r2 - l2; if (Math.abs(z) > 0.05) mm.zoomBy(Math.exp(z * 1.9 * dt), c.x, c.y); if (this.hit('t')) { const o = mm.inside() ? mm.lastOut : G.player.char; mm.flyTo(o.x, o.z, Math.max(mm.zoom, 3)); }
    } else if (R[2]) { const s = this.scroller(c.x, c.y, false) || this.scroller(innerWidth / 2, innerHeight / 2, false), w = Math.abs(R[0]) > Math.abs(R[1]) && this.scroller(c.x, c.y, true); if (w) w.scrollLeft += R[0] * 1300 * dt; else if (s) s.scrollTop += R[1] * 1300 * dt; }
    if (c.go) { const k = 1 - Math.exp(-dt * 26); c.x += (c.tx - c.x) * k; c.y += (c.ty - c.y) * k; if (Math.hypot(c.tx - c.x, c.ty - c.y) < 1) { c.x = c.tx; c.y = c.ty; c.go = 0; } }
    c.x = clamp(c.x, 3, innerWidth - 3); c.y = clamp(c.y, 3, innerHeight - 3); this.cur.style.transform = `translate(${c.x}px, ${c.y}px)`;
    this.hotT = (this.hotT || 0) - dt; if (this.hotT <= 0 || c.go) { this.hotT = 0.05; this.warm(this.drawn(root) ? null : this.under()); if (this.drawn(root)) this.send('pointermove', root); }
    if (this.hot && !this.hot.isConnected) this.warm(this.drawn(root) ? null : this.under());
    // the D-pad: button to button, or along a slider
    const D = this.down('left') ? [-1, 0] : this.down('right') ? [1, 0] : this.down('up') ? [0, -1] : this.down('down') ? [0, 1] : null;
    if (!D) this.rep = 0; else { const first = !this.rep; this.rep += dt; if (first || this.rep > 0.42) { if (!first) this.rep = 0.31; const h = this.hot, sl = h && (h.type === 'range' ? h : h.querySelector && h.querySelector('input[type=range]')); if (sl && D[0]) this.slide(sl, D[0]); else this.jump(root, D[0], D[1]); } }
    if (this.hit('x') || this.hit('pad')) this.tap(root); if (this.hit('s') && this.osk) this.type('back'); if (this.hit('t') && this.osk) this.type(' ');
    if (this.hit('L1') || this.hit('R1')) this.tab(root, this.hit('R1') ? 1 : -1);
    if (this.hit('o')) this.back(root); else if (this.hit('opt')) { if (this.osk) this.type('ok'); else if (!(G.raceShow && G.raceShow.lobbyOn) && !this.drawn(root)) I.press('menu'); } else if (this.hit('share') && root.id === 'fullmap') I.press('map');
  }
  slide(sl, d) { const lo = +sl.min || 0, hi = sl.max === '' ? 100 : +sl.max, st = +sl.step || 1, n = clamp(+sl.value + d * Math.max(st, Math.round((hi - lo) / 20 / st) * st), lo, hi); if (n === +sl.value) return; sl.value = n; for (const k of ['input', 'change']) sl.dispatchEvent(new Event(k, { bubbles: true })); bus.emit('sound', 'click'); }
  send(type, el) { const { x, y } = this.c, o = { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, buttons: type === 'pointerdown' ? 1 : 0, view: window }; el.dispatchEvent(/^pointer/.test(type) && window.PointerEvent ? new window.PointerEvent(type, Object.assign(o, { pointerId: 91, pointerType: 'mouse', isPrimary: true })) : new MouseEvent(type, o)); }
  tap(root) {
    const e = document.elementFromPoint(this.c.x, this.c.y); if (!e || e.id === 'game') return; this.cur.classList.remove('hit'); void this.cur.offsetWidth; this.cur.classList.add('hit'); this.shake(0, 0.35, 0.03);
    this.send('pointerdown', e); if (this.drawn(root)) return; this.send('pointerup', e);
    const box = e.closest('label'), t = e.closest('input,textarea,select') || (box && box.querySelector('input,textarea,select'));
    if (TYPE(t)) { this.type(t); return; }
    if (t && t.tagName === 'SELECT') { t.selectedIndex = (t.selectedIndex + 1) % t.options.length; for (const k of ['input', 'change']) t.dispatchEvent(new Event(k, { bubbles: true })); return; }
    this.send('click', e); this.hotT = 0;
  }
  // one step back: out of a page, then out of the menu
  back(root) {
    const I = this.I, HS = G.heistScreen, P = G.phone; if (this.osk) return this.type(null); this.shake(0, 0.25, 0.03);
    if (root.id === 'phone') { if (P.app === 'welcome') return; if (P.app !== 'home') { const b = root.querySelector('[data-a=back]'); if (b) this.click(b); else P.pressHome(); } else P.toggle(false); return; }
    if (HS && root === HS.tap) { if (HS.id === 'plan') HS.close(); else HS.slide('plan'); return; } if (G.endRoad && root === G.endRoad.tap) { G.endRoad.closeScreen(); return; } if (G.elevator && root === G.elevator.tap) { G.elevator.pick(-1); return; }
    if (G.raceShow && G.raceShow.lobbyOn) return; if (G.heists.lobby && G.heists.lobby.open && root === G.heists.lobby.panel) return; I.press('menu');
  }
  click(e) { e.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window })); }
  // the shoulder buttons go through the tabs
  tab(root, d) {
    if (root.id === 'fullmap') { const T = ['map', 'online', 'progress'], h = G.minimap.hub; h.go(T[clamp(T.indexOf(h.tab) + d, 0, 2)]); return; }
    for (const n of root.querySelectorAll('nav,[role=tablist],.tabs,.sh-tabs,.seg')) { const l = [...n.querySelectorAll('button')].filter((b) => b.offsetParent && !b.hasAttribute('data-close') && !/^p-/.test(b.id)), i = l.findIndex((b) => b.classList.contains('on') || b.getAttribute('aria-selected') === 'true'); if (i < 0 || l.length < 2) continue; this.click(l[(i + d + l.length) % l.length]); return; }
  }

  // ---------------------------------------------------------------- a keyboard, for names, codes and messages
  type(t) {
    const K = this.osk;
    if (typeof t === 'object') { // open on this field, or close
      if (K) { K.el.remove(); this.osk = null; this.keep = K.from; if (K.t.blur) K.t.blur(); } if (!t) return; try { t.focus({ preventScroll: true }); } catch (e) { /* gone */ }
      const el = document.createElement('div'); el.id = 'osk'; const o = this.osk = { el, t, up: !t.value, from: [this.c.x, this.c.y] };
      el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); }); el.addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); e.stopPropagation(); if (b) this.type(b.dataset.k); }); document.body.appendChild(el); this.keys(); return;
    }
    if (!K) return; let e = K.t; if (!e.isConnected) { const again = e.id ? document.getElementById(e.id) : e.className && document.querySelector('input.' + e.className.split(' ')[0]); if (!again) return this.type(null); e = K.t = again; }
    if (t === 'up') { K.up = !K.up; return this.keys(); }
    if (t === 'ok') { this.type(null); e.dispatchEvent(new Event('change', { bubbles: true })); e.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true })); return; }
    const s = e.value; e.value = t === 'back' ? s.slice(0, -1) : (s + (K.up ? t.toUpperCase() : t)).slice(0, e.maxLength > 0 ? e.maxLength : 300); e.dispatchEvent(new Event('input', { bubbles: true })); bus.emit('sound', 'click'); if (K.up && t !== ' ' && t !== 'back') K.up = false; this.keys();
  }
  keys() {
    const K = this.osk, u = K.up, k = (c, w = '', h = '') => `<button data-k="${escapeHtml(c)}" class="${w}">${h || escapeHtml(u ? c.toUpperCase() : c)}</button>`;
    K.el.innerHTML = `<output>${K.t.type === 'password' ? '•'.repeat(K.t.value.length) : escapeHtml(K.t.value) || `<small>${escapeHtml(K.t.placeholder || '')}</small>`}</output>` + ['1234567890', 'qwertyuiop', 'asdfghjkl-', 'zxcvbnm,.?'].map((r) => `<div>${[...r].map((c) => k(c)).join('')}</div>`).join('')
      + `<div>${k('up', 'w' + (u ? ' on' : ''), 'Shift')}${k(' ', 'sp', `Space ${this.chip('t')}`)}${k('back', 'w', `Delete ${this.chip('s')}`)}${k('ok', 'w go', `Done ${this.chip('opt')}`)}</div>`;
  }

  // ---------------------------------------------------------------- what you feel
  shake(strong, weak, secs = 0.15) { if (this.on && this.pulses.length < 12) this.pulses.push({ s: strong, w: weak, t: 0, d: secs }); }
  near(x, z, r) { const c = G.player && G.player.char; return c ? clamp(1 - Math.hypot(c.x - x, c.z - z) / r, 0, 1) : 0; }
  feel() {
    const me = () => G.player && G.player.char, mine = (v) => me() && me().vehicle === v;
    bus.on('gunshot', (c, x, z, id) => { if (c === me()) { const k = KICK[id] || KICK.pistol; this.shake(k[0], k[1], k[2]); } });
    bus.on('explosion', (x, y, z, r) => { const k = this.near(x, z, (r || 8) * 8); if (k) this.shake(k, k * 0.8, 0.35 + k * 0.4); });
    bus.on('crash', (v, imp, o) => { if (mine(v) || mine(o)) { const k = clamp((imp || 0) / 16, 0.12, 1); this.shake(k, k * 0.7, 0.12 + k * 0.25); } });
    bus.on('land', (v, vy) => { if (mine(v)) { const k = clamp(Math.abs(vy || 0) / 12, 0.15, 1); this.shake(k, k * 0.5, 0.2); } });
    bus.on('bikeLand', (v, w) => { if (mine(v)) this.shake(0.5, 0.3, 0.14); }); bus.on('bikeCrash', (v, c) => { if (c === me()) this.shake(1, 1, 0.5); });
    bus.on('vehicleBroken', (v) => { if (mine(v)) this.shake(0.7, 0.4, 0.6); }); bus.on('playerWasted', () => this.shake(1, 0.6, 0.9)); bus.on('playerBusted', () => this.shake(0.5, 0.9, 0.3));
    bus.on('reload', () => this.shake(0, 0.5, 0.05)); bus.on('takedown', () => this.shake(0.7, 0.2, 0.18)); bus.on('trickDone', () => this.shake(0.2, 0.5, 0.12)); bus.on('vaultOpened', () => this.shake(0.6, 0.6, 0.5));
    bus.on('missionComplete', () => { this.flash = [[40, 255, 90], 1.6]; this.shake(0.3, 0.7, 0.3); }); bus.on('missionFailed', () => { this.flash = [[255, 20, 20], 1.4]; }); bus.on('wanted', () => this.shake(0.5, 0.5, 0.25)); bus.on('lostCops', () => { this.flash = [[40, 255, 90], 1.2]; });
    bus.on('sound', (n) => { if (n === 'ring') { this.shake(0, 0.7, 0.3); } });
    bus.on('padHurt', (n) => this.shake(clamp(n / 30, 0.25, 1), clamp(n / 40, 0.2, 0.9), 0.16));
  }
  // after everything has moved (main.js). quiet: the game stands still
  update(dt, quiet) {
    this.t += dt; const P = G.player, c = P && P.char, v = c && c.vehicle, s = this.set; let S = 0, W = 0;
    for (const p of this.pulses) { p.t += dt; const k = Math.max(0, 1 - p.t / p.d); S = Math.max(S, p.s * (0.35 + 0.65 * k)); W = Math.max(W, p.w * (0.35 + 0.65 * k)); } this.pulses = this.pulses.filter((p) => p.t < p.d);
    if (c && this.on && !quiet && P.state === 'alive' && !(G.cutscene && G.cutscene.active)) {
      if (v) { const sp = Math.abs(v.speed || 0), own = v.driver === c, sk = v.grounded === false ? 0 : v.skid || 0; if (v.def && v.def.fly) W = Math.max(W, 0.07 + (v.spool || 0) * 0.05); else if (own && (v.kind === 'car' || v.kind === 'bike')) { W = Math.max(W, sk > 0.35 ? sk * 0.4 : clamp((sp - 42) / 60, 0, 0.16)); if (v.grounded !== false && this.off(v)) S = Math.max(S, clamp(sp / 45, 0, 0.3)); } else if (v.kind === 'plane' && v.grounded) S = Math.max(S, clamp(sp / 160, 0, 0.3)); }
      if (c.pose.drill) { S = Math.max(S, 0.25); W = Math.max(W, 0.45); }
      const dive = G.moves && G.moves.open; if (dive && !this.chute) this.shake(0.8, 0.5, 0.35); this.chute = !!dive;
      if (c.health > 0 && c.health < 26) { const q = this.t % 1.05; if (q < 0.09 || (q > 0.24 && q < 0.33)) S = Math.max(S, 0.32); }
    }
    this.motors(S, W, dt); this.dsT = (this.dsT || 0) - dt; if (this.ds.on && this.dsT <= 0) { this.dsT = 0.045; this.ds.set({ ...this.triggers(c, v, quiet), ...this.light(c) }); }
    if (this.flash && (this.flash[1] -= dt) <= 0) this.flash = null;
  }
  off(v) { this.offT = (this.offT || 0) - 1; if (this.offT <= 0) { this.offT = 12; const n = G.map && G.map.nearestRoad(v.x, v.z); this.rough = !!n && n.d !== undefined && n.d > 12 && !!G.audio && /grass|sand/.test(G.audio.ctx && G.audio.surface ? G.audio.surface(v.driver || G.player.char) : ''); } return this.rough; }
  motors(S, W, dt) {
    const s = this.set, k = s.padRumble === undefined ? 0.8 : s.padRumble; S = clamp(S * k, 0, 1); W = clamp(W * k, 0, 1); this.shook -= dt; const on = S + W > 0.02; if (!on && !this.live) return; if (on && this.shook > 0 && S <= (this.lastS || 0) + 0.1 && W <= (this.lastW || 0) + 0.1) return;
    this.shook = 0.06; this.live = on; this.lastS = S; this.lastW = W; const a = this.gp && this.gp.vibrationActuator;
    if (a && a.playEffect) { try { const p = on ? a.playEffect('dual-rumble', { startDelay: 0, duration: 120, strongMagnitude: S, weakMagnitude: W }) : a.reset ? a.reset() : null; if (p && p.catch) p.catch(() => {}); } catch (e) { /* this one doesn't shake */ } }
    else if (this.ds.on) this.ds.set({ motors: [Math.round(S * 255), Math.round(W * 255)] });
  }
  triggers(c, v, quiet) {
    const P = G.player, I = this.I; if (!this.on || this.set.padTrig === false || quiet || this.menu || !c || P.state !== 'alive' || (G.cutscene && G.cutscene.active)) return { r: OFF, l: OFF };
    if (v && v.driver === c) {
      if (v.broken || v.destroyed) return { r: OFF, l: OFF }; if (v.def.fly) return { r: FX.push(0, 2), l: FX.push(0, 2) }; if (v.kind === 'plane') return { r: FX.push(0, 3), l: FX.push(0, 4) }; if (v.kind === 'boat') return { r: FX.push(0, 2), l: FX.push(0, 2) };
      const sk = v.grounded === false ? 0 : v.skid || 0, t = v.ctrl.throttle || 0, slow = t < -0.3 && v.speed > 4;
      return { r: v.shiftT > 0 ? OFF : sk > 0.45 && t > 0.4 ? FX.buzz(3, 3, 32) : FX.push(0, v.kind === 'bike' ? 1 : (v.def.max || 50) > 70 ? 3 : 2), l: slow && sk > 0.4 ? FX.buzz(2, 5, 24) : FX.push(1, v.kind === 'bike' ? 3 : 5) };
    }
    const id = P.equipped, w = GUNS[id], inv = w && P.inv().weapons[id]; if (!w || c.swimming || P.limited) return { r: OFF, l: OFF };
    const dry = !inv || inv.mag <= 0 || P.reloadT > 0; return { r: dry ? OFF : w.auto && I.gpFire ? w.auto : w.r, l: w.l }; // nothing in it: the trigger goes slack
  }
  light(c) {
    const P = G.player, st = G.police ? G.police.stars : 0, n = Math.min(5, st), leds = n ? (1 << n) - 1 : 4, q = (r, g, b, k = 1) => ({ rgb: [r, g, b].map((x) => Math.round(clamp(x * k, 0, 255) / 5) * 5), leds }); if (this.set.padLight === false) return { rgb: [0, 0, 40], leds: 0 };
    if (this.flash) return q(...this.flash[0], clamp(this.flash[1] * 2, 0, 1)); if (P && P.state !== 'alive') return q(255, 0, 0, 0.6);
    if (st > 0) { const hunt = G.police.searching, f = Math.floor(this.t / (hunt ? 0.9 : 0.26)) % 2; return f ? q(255, 0, 0, hunt ? 0.35 : 1) : q(0, 20, 255, hunt ? 0.35 : 1); }
    if (c && c.health < 26) return q(255, 0, 0, 0.35 + 0.65 * Math.abs(Math.sin(this.t * 3))); if (c && (c.swimming || G.sea && G.sea.dive)) return q(0, 120, 255, 0.7);
    const g = G.net && G.net.connected && G.net.myGang && G.net.myGang(), m = g && /^#([0-9a-f]{6})$/i.exec(g.color || ''); if (m) { const x = parseInt(m[1], 16); return q(x >> 16, (x >> 8) & 255, x & 255); }
    const h = G.R && G.R.hour !== undefined ? G.R.hour : 18; return h > 7 && h < 18 ? q(255, 110, 40) : q(255, 20, 120, 0.8); // the sun, or the neon
  }

  // ---------------------------------------------------------------- settings and help
  async link() {
    this.asked = true; const r = await this.ds.ask(); if (r === 'ok') { const p = document.querySelector('.gp-now'); if (p) p.outerHTML = this.state(); return; } this.asked = false;
    G.ui.toast({ no: 'This browser can\'t do that. Chrome or Edge on a computer can', click: 'Click it with your mouse: the browser wants to be sure it\'s you', blocked: 'The browser won\'t let this page talk to it. On the game\'s own site it works', none: 'No DualSense picked' }[r], 4200);
  }
  state() {
    const D = this.ds, state = !this.gp ? 'Connect one and press any button' : D.on ? `Everything is on${D.battery >= 0 ? `. Battery ${D.battery}%${D.charging ? ', charging' : ''}` : ''}` : this.five ? (D.can ? 'Buttons and vibration work. Connect it for the triggers, the light bar and the touchpad' : 'Buttons work here. The triggers, the light bar and the touchpad need Chrome or Edge on a computer') : 'Ready to play';
    return `<div class="gp-now"><p><b>${this.gp ? this.label() : 'No controller'}</b><small>${state}</small></p>${this.gp && this.five && D.can && !D.on ? '<button data-pad="link">Connect</button>' : ''}</div>`;
  }
  settings() {
    const s = this.set, D = this.ds, tog = (k, l, sub) => `<label class="tog"><span>${l}<small>${sub}</small></span><input type="checkbox" data-k="${k}"${s[k] !== false ? ' checked' : ''}></label>`;
    return `<h3>Controller</h3>${this.state()}
      <label><span>Vibration</span><input type="range" min="0" max="1" step="0.1" data-k="padRumble" value="${s.padRumble === undefined ? 0.8 : s.padRumble}"></label>
      ${D.can ? tog('padTrig', 'Trigger effects', 'DualSense: guns and pedals push back') + tog('padLight', 'Light bar', 'DualSense: police lights, your health, your gang') : ''}`;
  }
  help() {
    const c = (...k) => k.map((x) => this.chip(x)).join(''), row = (k, t) => `<div>${k}<span>${t}</span></div>`;
    return `<div class="padhelp"><section><h3>On foot</h3>${row(c('ls') + c('rs'), 'Walk, look')}${row(c('L3'), 'Run until you let go of the stick')}${row(c('x'), 'Jump, climb, open the parachute')}${row(c('o'), 'Sneak')}${row(c('s'), 'Use, hold for locks. Reload when there\'s nothing to use')}${row(c('t'), 'Get in')}${row(c('L2', 'R2'), 'Aim, shoot')}${row(c('L1', 'R1'), 'Switch weapon')}${row(c('R3'), 'Camera')}</section>
      <section><h3>Driving</h3>${row(c('R2', 'L2'), 'Gas, brake')}${row(c('x'), 'Handbrake')}${row(c('L1', 'R1'), 'Aim and shoot. On a bike: lean back, lean forward')}${row(c('o'), 'Hold to shoot, also on a bike')}${row(c('L3'), 'Horn, siren')}${row(c('R3'), 'Look back')}${row(c('t'), 'Get out, jump out')}</section>
      <section><h3>Flying</h3>${row(c('ls'), 'Plane: pull back to climb. Helicopter: tilt and turn')}${row(c('R2', 'L2'), 'Plane: gas, slower. Helicopter: up, down')}${row(c('L3'), 'Wheels')}</section>
      <section><h3>Everywhere</h3>${row(c('up'), 'Phone')}${row(c('map'), 'Map')}${row(c('left', 'right'), 'Switch weapon')}${row(c('down'), 'Camera in a car, headwear on foot. Online: interactions')}${row(c('opt'), 'Pause')}${row(c('ls', 'x', 'o'), 'In menus: move, choose, back')}${row(c('L1', 'R1'), 'In menus: next tab')}${row(c('L2', 'R2'), 'On the map: zoom')}</section></div>`;
  }
}
