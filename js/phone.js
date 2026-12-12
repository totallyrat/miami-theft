// The phone: the main UI. Opens on the right side of the screen. Every app has its own look.
import { G, bus, fmtMoney, escapeHtml, dist, clamp } from './game.js';
import { CONTACTS, MISSIONS } from './missions.js';
import { ZSHOPS, itemOwned, hasExpress, carEta, EXPRESS_PRICE, EXPRESS_ITEM, EXPRESS_CAR } from './drones.js';
import { VEH } from './vehicles.js';
import { WEAPONS } from './weapons.js';
import { QUALITY } from './render.js';
import { AIRPORT, PORT } from './map.js';
import { GYM_PRICE } from './buildings.js';
import { isRaceEligible, upgradesFor, RACE_CARS, piClass, tuneValue } from './tuning.js';
import { ALL_ROUTES, routeLen, fmtTime } from './races.js';
import { COURSES } from './airrace.js';
import { RACE_GROUP_PRICE } from './groups.js';

// app icons: white glyphs drawn here (original, simple shapes) on gradient squircles; brand apps keep their wordmarks
const svg = (body, vb = 24) => `<svg class="gi" viewBox="0 0 ${vb} ${vb}" aria-hidden="true">${body}</svg>`;
export const ICONS = {
  phone: svg('<path fill="#fff" d="M7.2 2.8h2.9l1.6 4.3-2.2 1.6a11.6 11.6 0 0 0 5.8 5.8l1.6-2.2 4.3 1.6v2.9a2.4 2.4 0 0 1-2.4 2.4A16.2 16.2 0 0 1 4.8 5.2a2.4 2.4 0 0 1 2.4-2.4z"/>'),
  missions: svg('<g fill="none" stroke="#fff" stroke-width="2.1"><circle cx="12" cy="12" r="8.2"/><circle cx="12" cy="12" r="4.4"/><path d="M12 1.5v4M12 18.5v4M1.5 12h4M18.5 12h4" stroke-linecap="round"/></g><circle cx="12" cy="12" r="1.7" fill="#fff"/>'),
  messages: svg('<path fill="#fff" d="M12 3.2c-5.4 0-9.8 3.5-9.8 7.9 0 2.4 1.3 4.5 3.4 6l-.9 3.7 4.2-2.1c1 .3 2 .4 3.1.4 5.4 0 9.8-3.5 9.8-8S17.4 3.2 12 3.2z"/>'),
  gangs: svg('<path fill="#fff" d="M3.5 17.5c4.2-.8 7.2-5 8.3-13.2 3.3 3 6.2 7.4 7 13.2z"/><path d="M2 20.3c2 0 2-1.1 4-1.1s2 1.1 4 1.1 2-1.1 4-1.1 2 1.1 4 1.1 2-1.1 4-1.1" fill="none" stroke="#fff" stroke-width="1.7" stroke-linecap="round"/>'),
  zcar: svg('<path fill="#fff" d="M3.5 15.6l2-5h13l2 5v3.2h-2.1a2.3 2.3 0 0 1-4.5 0h-3.8a2.3 2.3 0 0 1-4.5 0H3.5z"/><rect x="4" y="3.6" width="16" height="1.7" rx=".85" fill="#fff"/><rect x="11.15" y="3.6" width="1.7" height="6" fill="#fff"/><path d="M7.4 11.2h9.2l.9 2.4H6.5z" fill="#2b3644"/>'),
  vinfo: svg('<path d="M4.2 17.8a8.6 8.6 0 1 1 15.6 0" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/><path d="M12 14.2l4.8-4.6" stroke="#ff3b30" stroke-width="2.2" stroke-linecap="round"/><circle cx="12" cy="14.2" r="1.9" fill="#fff"/><path d="M6.2 12.3h1.6M16.2 12.3h1.6M12 6.4V8" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>'),
  race: svg('<rect x="4.2" y="2.8" width="1.8" height="18.6" rx=".9" fill="#fff"/><path d="M6 3.8h13.4l-2.2 4.4 2.2 4.4H6z" fill="#fff"/><path d="M8.4 3.8h2.6v2.9H8.4zM13.6 3.8h2.6v2.9h-2.6zM11 6.7h2.6v2.9H11zM8.4 9.6h2.6v3H8.4zM13.6 9.6h2.6v3h-2.6z" fill="#c4121c"/>'),
  map: svg('<path d="M2.8 6.4l6-2.1 6.4 2.1 6-2.1v13.5l-6 2.1-6.4-2.1-6 2.1z" fill="#fff"/><path d="M8.8 4.3v13.5M15.2 6.4v13.5" stroke="#9cc9ef" stroke-width="1.3"/><path d="M16.2 2.6a3.6 3.6 0 0 0-3.6 3.6c0 2.7 3.6 6.2 3.6 6.2s3.6-3.5 3.6-6.2a3.6 3.6 0 0 0-3.6-3.6z" fill="#ff3b30"/><circle cx="16.2" cy="6.2" r="1.3" fill="#fff"/>'),
  mp: svg('<g fill="none" stroke="#fff" stroke-width="1.8"><circle cx="12" cy="12" r="8.8"/><ellipse cx="12" cy="12" rx="3.9" ry="8.8"/><path d="M3.2 12h17.6M4.8 7.3h14.4M4.8 16.7h14.4"/></g>'),
  settings: svg(`<g fill="#fff">${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => `<rect x="10.5" y="1.6" width="3" height="5" rx="1.1" transform="rotate(${i * 45} 12 12)"/>`).join('')}<circle cx="12" cy="12" r="7.2"/></g><circle cx="12" cy="12" r="3.1" fill="#6e6e76"/>`),
  concierge: svg('<path d="M3.8 16.6a8.2 8.2 0 0 1 16.4 0z" fill="url(#cgg)"/><rect x="2.4" y="17.3" width="19.2" height="2.3" rx="1.15" fill="url(#cgg)"/><rect x="10.6" y="6.2" width="2.8" height="2.4" rx="1" fill="url(#cgg)"/><circle cx="12" cy="5.4" r="1.4" fill="url(#cgg)"/><path d="M7.4 13.6a5 5 0 0 1 3.2-3.4" stroke="#fff6dc" stroke-width="1.1" fill="none" opacity=".7" stroke-linecap="round"/><defs><linearGradient id="cgg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe6a6"/><stop offset="1" stop-color="#c8963e"/></linearGradient></defs>'),
};
const APPS = [
  { id: 'phone', name: 'Phone', icon: ICONS.phone, bg: 'linear-gradient(180deg,#65e584,#21b347)' },
  { id: 'missions', name: 'Jobs', icon: ICONS.missions, bg: 'linear-gradient(180deg,#ff6a6f,#c4161c)' },
  { id: 'messages', name: 'Messages', icon: ICONS.messages, bg: 'linear-gradient(180deg,#6ee57f,#13a836)' },
  { id: 'gangs', name: 'Gangs', icon: ICONS.gangs, bg: 'linear-gradient(180deg,#9a63ff,#4a14b8)' },
  { id: 'zama', name: 'Zamazama', icon: '<b class="zlogo">z<i>.</i></b>', bg: 'linear-gradient(180deg,#ffffff,#e9edf1)' },
  { id: 'zcar', name: 'ZZ Car', icon: ICONS.zcar, bg: 'linear-gradient(180deg,#3a4a5e,#0d1218)' },
  { id: 'vinfo', name: 'Vehicle Info', icon: ICONS.vinfo, bg: 'linear-gradient(180deg,#45454b,#0f0f11)' },
  { id: 'ryder', name: 'Ryder', icon: '<b style="color:#fff;font:800 26px/1 system-ui">R<i style="color:#2ee6a6;font-style:normal">.</i></b>', bg: 'linear-gradient(180deg,#26262c,#050507)' },
  { id: 'race', name: 'Race', icon: ICONS.race, bg: 'linear-gradient(180deg,#ff535c,#b0101a)' },
  { id: 'homes', name: 'Estates', icon: '<b class="zlogo est">z<i>.</i><u>🏠</u></b>', bg: 'linear-gradient(180deg,#3b5068,#17212d)' },
  { id: 'map', name: 'Maps', icon: ICONS.map, bg: 'linear-gradient(180deg,#5cbcff,#1468bf)' },
  { id: 'concierge', name: 'Concierge', icon: ICONS.concierge, bg: 'linear-gradient(180deg,#2c261c,#060504)' },
  { id: 'stats', name: 'QuickBuck', icon: '<b class="qbicon">Q<i>$</i></b>', bg: 'linear-gradient(180deg,#34da80,#0b9447)' },
  { id: 'dark', name: 'Dark Estates', icon: '<b class="dkicon">D<i>E</i></b>', bg: 'linear-gradient(180deg,#1f1f24,#000)' },
  { id: 'mp', name: 'Online', icon: ICONS.mp, bg: 'linear-gradient(180deg,#5a86ff,#0f30b0)' },
  { id: 'settings', name: 'Settings', icon: ICONS.settings, bg: 'linear-gradient(180deg,#a3a3ab,#5c5c66)' },
];
const DOCK = ['phone', 'messages', 'missions', 'zama'];
const GANG_COLORS = ['#ff2fa0', '#29f0ff', '#3dff8b', '#ffe14d', '#ff7b3a', '#b05cff', '#ff3b3b', '#ffffff'];
const TITLES = { concierge: 'Concierge', phone: 'Phone', pcard: 'Contact', missions: 'Jobs', messages: 'Messages', gangs: 'Gangs', zcar: 'Zamazama Car', ryder: 'Ryder', stats: 'QuickBuck', dark: 'Dark Estates', mp: 'Online', settings: 'Settings', homes: 'Zamazama Estates', vinfo: 'Vehicle Info', race: 'Race', raceg: 'Race group', racep: 'Plane Races', newgroup: 'New group', ginfo: 'Group info' };
// where the back arrow goes
const BACK = { pcard: 'phone', thread: 'messages', newgroup: 'messages', ginfo: 'thread', racek: 'race', raceg: 'race', racep: 'race', track: 'zama' };
// the home-screen app a page belongs to (where it zooms out of / back into)
const rootApp = (a) => { for (let i = 0; i < 6 && BACK[a]; i++) a = BACK[a]; return a; };
const REDUCED = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const RKIND = { car: { name: 'Miami Race', icon: '🏁', thread: 'race' }, bike: { name: 'Miami Bike Race', icon: '🏍️', thread: 'bikerace' } };
const clockStr = (s) => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const hhmm = (h) => { h = ((h % 24) + 24) % 24; const m = Math.floor((h % 1) * 60); return `${String(Math.floor(h)).padStart(2, '0')}:${String(m).padStart(2, '0')}`; };
const SIZE_NAME = { S: 'Studio', M: '1 bed', L: '2 bed', XL: 'Penthouse' };
// "now", "5m", "3h", "Yesterday", "Mon", "12 Mar": how long ago a call was (real time)
const ago = (t) => {
  const s = (Date.now() - t) / 1000;
  if (s < 60) return 'now'; if (s < 3600) return Math.floor(s / 60) + 'm'; if (s < 86400) return Math.floor(s / 3600) + 'h';
  if (s < 172800) return 'Yesterday';
  const d = new Date(t); return s < 604800 ? d.toLocaleDateString(undefined, { weekday: 'short' }) : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
};

export class Phone {
  constructor() {
    this.root = document.getElementById('phone');
    this.screen = this.root.querySelector('.screen');
    this.open = false;
    this.app = 'home';
    this.thread = null;
    this.threads = {};
    this.zIntro = 0;
    for (const id in CONTACTS) this.ensureThread(id, CONTACTS[id].name, CONTACTS[id].avatar, CONTACTS[id].color);
    this.screen.addEventListener('click', (e) => this.onClick(e));
    // the secret knock for the admin cheats: tap the dynamic island ten times. Counted on press (not click), so the
    // phone re-rendering mid-tap can't eat it; one listener per input type, de-duplicated if both fire for a tap.
    const knock = (e) => {
      const isl = e.target && e.target.closest ? e.target.closest('.island') : null;
      if (!isl || !G.admin) return;
      const now = Date.now();
      if (now - (this._knockAt || 0) < 80) return;
      this._knockAt = now;
      G.admin.tap();
    };
    if (window.PointerEvent) this.screen.addEventListener('pointerdown', knock);
    else { this.screen.addEventListener('touchstart', knock, { passive: true }); this.screen.addEventListener('mousedown', knock); }
    // swipe up from the bottom edge to go home, like the real thing
    this.screen.addEventListener('pointerdown', (e) => {
      const r = this.screen.getBoundingClientRect();
      if (e.clientY < r.bottom - 36) return;
      const y0 = e.clientY;
      addEventListener('pointerup', (ev) => { if (y0 - ev.clientY > 42) { this._swiped = performance.now(); this.pressHome(); } }, { once: true });
    });
    this.screen.addEventListener('input', (e) => this.onInput(e));
    this.screen.addEventListener('change', (e) => this.onInput(e));
    this.screen.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
    // put away, the phone's top peeks up from the bottom-left corner: tap it to pull it out (or press P)
    const peek = (e) => {
      if (this.open) return;
      e.preventDefault(); e.stopPropagation();
      if ((G.ui && G.ui.dialogOpen) || (G.player && G.player.limited)) return;
      this._peekAt = performance.now();
      this.toggle(true);
    };
    if (window.PointerEvent) this.root.addEventListener('pointerdown', peek, true);
    else { this.root.addEventListener('touchstart', peek, { capture: true, passive: false }); this.root.addEventListener('mousedown', peek, true); }
    this.root.addEventListener('touchstart', (e) => { if (!this.open) e.preventDefault(); }, { capture: true, passive: false }); // no ghost click or joystick
    this.root.addEventListener('click', (e) => { if (performance.now() - (this._peekAt || 0) < 500) { e.stopPropagation(); e.preventDefault(); } }, true);
    this.tick = 0;
    bus.on('garageChanged', () => this.open && this.app === 'zcar' && this.render());
    bus.on('money', () => this.open && (this.app === 'stats' || this.app === 'home') && this.render());
  }

  pressHome() { if (this.app === 'welcome') return; if (this.app === 'home') this.toggle(false); else if (this.app !== 'facetime') this.go('home'); }
  ensureThread(id, name, avatar, color) {
    if (!this.threads[id]) this.threads[id] = { id, name, avatar, color, msgs: [], unread: 0, last: 0 };
    return this.threads[id];
  }

  toggle(force) {
    const want = force === undefined ? !this.open : force;
    if (want === this.open) return;
    if (!want && this.app === 'welcome' && !G.save.data.named) return; // tell us your name first
    if (!want && G.facetime && G.facetime.active) { G.facetime.decline(); }
    this.open = want;
    this.root.classList.toggle('open', this.open);
    G.uiOpen = this.open || (G.minimap && G.minimap.isOpen);
    if (this.open) { G.input.unlock(); if (this.app === 'zama') this.zIntro = 1; this.endNav(); this.render(); this.wake(); bus.emit('sound', 'ui'); }
    else G.input.blockKeys = false;
    if (G.player) G.player.char.phoneOut = this.open;
    G.ui.buildInv();
  }
  go(app, extra, how) {
    if (app === 'map') { this.app = 'home'; this.toggle(false); G.minimap.openFull(); return; }
    const from = this.app;
    if (app === 'zama' && from !== 'zama') this.zIntro = 1;
    const kind = how || this.navKind(from, app, extra);
    const snap = kind && this.open && !REDUCED ? this.snapshot(kind, from, app) : null;
    this.app = app; if (extra !== undefined) this.thread = extra;
    this.render(); bus.emit('sound', 'ui');
    if (snap) this.animateNav(snap);
    this._from = null;
    this.tick = Math.max(this.tick, 0.8); // no live re-render in the middle of the animation
  }

  // ------------------------------------------------------------ motion: like a real phone
  navKind(from, to, extra) {
    if (from === to) return extra !== undefined && extra !== this.thread ? 'fade' : null;
    if (from === 'home') return 'open';
    if (to === 'home') return 'close';
    if (from === 'facetime' || to === 'facetime' || from === 'welcome') return 'fade';
    if (BACK[to] === from || to === 'thread') return 'push';
    if (BACK[from] === to) return 'pop';
    return 'fade';
  }
  // freeze what's on screen now: it becomes a "ghost" that animates away while the new page animates in
  snapshot(kind, from, to) {
    this.endNav();
    const old = this.screen, ghost = old.cloneNode(true);
    ghost.classList.add('pghost');
    const ob = old.querySelector('.body');
    let origin = null;
    if (kind === 'open') {
      const f = this._from && old.contains(this._from) ? this._from : null;
      const el = (f && (f.querySelector('.ai') || f)) || old.querySelector(`.app[data-v="${rootApp(to)}"] .ai`);
      if (el) origin = el.getBoundingClientRect();
    }
    return { kind, from, to, ghost, scroll: ob ? ob.scrollTop : 0, origin, sr: old.getBoundingClientRect() };
  }
  animateNav(s) {
    const scr = this.screen, g = s.ghost, under = s.kind === 'open' || s.kind === 'push';
    if (under) scr.before(g); else scr.after(g);
    const gb = g.querySelector('.body'); if (gb) gb.scrollTop = s.scroll;
    this._ghost = g; this._anims = [];
    const A = (el, kf, o) => { if (!el.animate) return null; const a = el.animate(kf, Object.assign({ duration: 380, easing: 'cubic-bezier(0.2, 0.85, 0.25, 1)', fill: 'both' }, o)); this._anims.push(a); return a; };
    const toIcon = (r) => { const sr = s.sr; return `translate(${r.left + r.width / 2 - (sr.left + sr.width / 2)}px, ${r.top + r.height / 2 - (sr.top + sr.height / 2)}px) scale(${r.width / sr.width}, ${r.height / sr.height})`; };
    let last;
    if (s.kind === 'open') {
      // the app grows out of its icon; the home screen zooms past you and fades
      A(scr, [{ transform: s.origin ? toIcon(s.origin) : 'scale(0.3)', opacity: 0 }, { opacity: 1, offset: 0.3 }, { transform: 'none', opacity: 1 }], { duration: 430 });
      last = A(g, [{ transform: 'none', opacity: 1 }, { transform: 'scale(1.14)', opacity: 0 }], { duration: 400, easing: 'ease-out' });
    } else if (s.kind === 'close') {
      // the app shrinks back into its icon; home settles in behind it
      const ic = scr.querySelector(`.app[data-v="${rootApp(s.from)}"] .ai`);
      last = A(g, [{ transform: 'none', opacity: 1 }, { opacity: 1, offset: 0.55 }, { transform: ic ? toIcon(ic.getBoundingClientRect()) : 'scale(0.3)', opacity: 0 }], { duration: 400 });
      A(scr, [{ transform: 'scale(1.12)', opacity: 0.25 }, { transform: 'none', opacity: 1 }], { duration: 420 });
      if (ic) A(ic, [{ transform: 'scale(1)' }, { transform: 'scale(1)', offset: 0.7 }, { transform: 'scale(1.12)', offset: 0.85 }, { transform: 'scale(1)' }], { duration: 520, fill: 'none' });
    } else if (s.kind === 'push') {
      scr.classList.add('slidein');
      A(scr, [{ transform: 'translateX(100%)' }, { transform: 'none' }], { duration: 380 });
      last = A(g, [{ transform: 'none', opacity: 1 }, { transform: 'translateX(-28%)', opacity: 0.55 }], { duration: 380 });
    } else if (s.kind === 'pop') {
      g.classList.add('slidein');
      last = A(g, [{ transform: 'none' }, { transform: 'translateX(100%)' }], { duration: 340 });
      A(scr, [{ transform: 'translateX(-28%)', opacity: 0.55 }, { transform: 'none', opacity: 1 }], { duration: 340 });
    } else {
      last = A(g, [{ opacity: 1 }, { opacity: 0 }], { duration: 220, easing: 'ease-out' });
      A(scr, [{ transform: 'scale(0.97)' }, { transform: 'none' }], { duration: 260 });
    }
    if (!last) { this.endNav(); return; }
    last.onfinish = () => this.endNav();
    clearTimeout(this._navT); this._navT = setTimeout(() => this.endNav(), 700); // belt and braces
  }
  endNav() {
    if (this._anims) for (const a of this._anims) { try { a.cancel(); } catch (e) { /* gone */ } }
    this._anims = null;
    if (this._ghost) { this._ghost.remove(); this._ghost = null; }
    this.screen.classList.remove('slidein');
  }
  // the screen wakes: home icons spring in from the edges, one after another
  wake() {
    if (REDUCED || !this.screen.animate) return;
    if (this.app !== 'home') { this.screen.animate([{ transform: 'scale(1.06)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 420, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)' }); return; }
    const icons = [...this.screen.querySelectorAll('.app')];
    icons.forEach((el, i) => el.animate([{ transform: 'scale(1.45)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 460, delay: 60 + i * 14, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1.12)', fill: 'backwards' }));
    for (const el of this.screen.querySelectorAll('.homeclock, .widget')) el.animate([{ transform: 'translateY(-14px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 420, delay: 40, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)', fill: 'backwards' });
    this.tick = Math.max(this.tick, 1);
  }
  // new messages pop up from the bottom of the thread
  popBubbles(th) {
    const box = this.screen.querySelector('.msgs');
    const seen = this._seen || (this._seen = {}), n = th.msgs.length, was = seen[th.id];
    seen[th.id] = n;
    if (!box || REDUCED || was === undefined || n <= was || n - was > 3 || !box.animate) return;
    const kids = [...box.children].slice(-(n - was));
    kids.forEach((el, i) => { const me = el.classList.contains('me'); el.style.transformOrigin = me ? '100% 100%' : '0 100%'; el.animate([{ transform: 'translateY(14px) scale(0.85)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 320, delay: i * 70, easing: 'cubic-bezier(0.2, 1.2, 0.35, 1)', fill: 'backwards' }); });
  }
  // unread badges bounce when their number goes up
  popBadges() {
    const last = this._badges || (this._badges = {}), now = {};
    for (const b of this.screen.querySelectorAll('.app .badge')) {
      const ap = b.closest('.app'); if (!ap) continue;
      const id = ap.dataset.v, n = +b.textContent || 0;
      now[id] = n;
      if (n > (last[id] || 0) && b.animate && !REDUCED) b.animate([{ transform: 'scale(0)' }, { transform: 'scale(1.35)', offset: 0.6 }, { transform: 'scale(1)' }], { duration: 380, easing: 'ease-out' });
    }
    this._badges = now;
  }
  // a notification drops in from the top while you're in another app; tap it to open the chat
  banner(th, preview) {
    const frame = this.root.querySelector('.frame');
    const old = frame.querySelector('.pban'); if (old) old.remove();
    const b = document.createElement('button');
    b.className = 'pban';
    b.innerHTML = `<span class="av" style="background:${th.color}">${th.avatar}</span><span class="pb-t"><b>${escapeHtml(th.name)}</b><small>${escapeHtml(preview.length > 110 ? preview.slice(0, 110) + '…' : preview)}</small></span><em>now</em>`;
    b.addEventListener('click', () => { b.remove(); this.ret = null; this.go('thread', th.id); });
    b.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
    frame.appendChild(b);
    if (b.animate && !REDUCED) b.animate([{ transform: 'translateY(-140%) scale(0.92)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 460, easing: 'cubic-bezier(0.2, 1.25, 0.35, 1)' });
    clearTimeout(this._banT);
    this._banT = setTimeout(() => {
      if (!b.isConnected) return;
      if (!b.animate || REDUCED) { b.remove(); return; }
      const a = b.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(-140%)', opacity: 0 }], { duration: 280, easing: 'ease-in', fill: 'forwards' });
      a.onfinish = () => b.remove();
    }, 3800);
  }

  // incoming text from a contact or player. link = {x, z, label}
  // ------------------------------------------------------------ Phone: your contacts (saved) + recent calls
  // People land in here as you get to know them: the first time they call you, text you, or you meet them.
  known() {
    const d = G.save.data;
    if (!Array.isArray(d.contacts)) d.contacts = this.seedContacts(); // saves from before the Phone app
    return d.contacts;
  }
  know(id) {
    const C = CONTACTS[id];
    if (!C) return;
    const list = this.known();
    if (list.includes(id)) return;
    list.push(id); G.save.dirty();
    G.ui.toast(`📇 ${C.name} added to your contacts`, 2600);
    if (this.open && (this.app === 'phone' || this.app === 'home')) this.render();
  }
  // who you've obviously met already, judging by how far you've got
  seedContacts() {
    const d = G.save.data, s = new Set();
    for (const id in (d.missions && d.missions.done) || {}) { const m = MISSIONS.find((x) => x.id === id); if (m && CONTACTS[m.contact]) s.add(m.contact); }
    if (d.missions && d.missions.zz) s.add('zz');
    if (d.story > 0) s.add('tony');
    if (d.gangStory > 0) { s.add('chato'); s.add('santo'); }
    if (d.rebaStory > 0) s.add('reba');
    if (d.milStory > 0) s.add('colonel');
    if (d.eqxStory > 0) s.add('jeffery');
    if (d.eqxStory > 2) s.add('whright');
    if (d.aiDone) { s.add('pixel'); s.add('voss'); s.add('lumen'); }
    if (d.office) s.add('marisol');
    if (d.port) s.add('ruiz');
    if (d.bunkerRaids > 0) { s.add('tores'); s.add('pixel'); }
    return [...s];
  }
  logCall(id, dir) {
    if (!CONTACTS[id]) return;
    const d = G.save.data;
    if (!Array.isArray(d.calls)) d.calls = [];
    d.calls.unshift({ id, dir, t: Date.now() });
    if (d.calls.length > 40) d.calls.length = 40;
    G.save.dirty();
    if (this.open && (this.app === 'phone' || this.app === 'pcard')) this.render();
  }
  r_phone() {
    const tab = this.ptab || 'contacts', ids = this.known().filter((id) => CONTACTS[id]);
    const seg = `<div class="pseg"><button class="${tab === 'recents' ? 'on' : ''}" data-a="ptab" data-v="recents">Recents</button><button class="${tab === 'contacts' ? 'on' : ''}" data-a="ptab" data-v="contacts">Contacts</button></div>`;
    const av = (C) => `<span class="av" style="background:${C.color}">${C.avatar}</span>`;
    if (tab === 'recents') {
      const calls = (G.save.data.calls || []).filter((c) => CONTACTS[c.id]);
      if (!calls.length) return seg + '<p class="muted center pempty">No calls yet.</p>';
      const DIR = { out: ['↗', 'Outgoing'], noanswer: ['↗', 'No answer'], in: ['↙', 'Incoming'], missed: ['↙', 'Missed'] };
      return seg + `<div class="ilist">` + calls.map((c) => {
        const C = CONTACTS[c.id], [arr, lbl] = DIR[c.dir] || DIR.out, red = c.dir === 'missed' || c.dir === 'noanswer';
        return `<div class="thread prow" data-a="pcard" data-v="${c.id}">${av(C)}<div><b class="${red ? 'pmiss' : ''}">${escapeHtml(C.name)}</b><small>${arr} FaceTime Video · ${lbl}</small></div><span class="ptime">${ago(c.t)}</span><button class="pcq" data-a="pcall" data-v="${c.id}" aria-label="Call">📹</button></div>`;
      }).join('') + '</div>';
    }
    if (!ids.length) return seg + `<p class="muted center pempty">No contacts yet.<br>People are added here as you get to know them: when they call you, text you, or you meet them.</p>`;
    const sorted = ids.slice().sort((a, b) => CONTACTS[a].name.replace(/^\W+/, '').localeCompare(CONTACTS[b].name.replace(/^\W+/, '')));
    let h = seg + `<div class="ios-sub">${sorted.length} contact${sorted.length > 1 ? 's' : ''}</div><div class="ilist">`, letter = '';
    for (const id of sorted) {
      const C = CONTACTS[id], L = C.name.replace(/^\W+/, '')[0].toUpperCase();
      if (L !== letter) { letter = L; h += `<div class="pletter">${L}</div>`; }
      h += `<div class="thread prow" data-a="pcard" data-v="${id}">${av(C)}<div><b>${escapeHtml(C.name)}</b><small>${escapeHtml(C.bio)}</small></div><button class="pcq" data-a="pcall" data-v="${id}" aria-label="Call">📹</button></div>`;
    }
    return h + '</div>';
  }
  r_pcard() {
    const id = this.pcard, C = CONTACTS[id];
    if (!C) return '';
    const calls = (G.save.data.calls || []).filter((c) => c.id === id).slice(0, 6);
    const DIR = { out: 'Outgoing', noanswer: 'No answer', in: 'Incoming', missed: 'Missed' };
    return `<div class="pcard"><div class="pbig" style="background:${C.color}">${C.avatar}</div><div class="pname">${escapeHtml(C.name)}</div><div class="pbio">${escapeHtml(C.bio)}</div>
      <div class="pacts"><button data-a="pmsg" data-v="${id}"><i>💬</i>message</button><button data-a="pcall" data-v="${id}"><i>📹</i>FaceTime</button></div></div>
      ${calls.length ? `<div class="ios-sub">Recent calls</div><div class="ilist plog">${calls.map((c) => `<div class="thread"><div><b class="${c.dir === 'missed' || c.dir === 'noanswer' ? 'pmiss' : ''}">${DIR[c.dir] || 'Call'}</b><small>FaceTime Video</small></div><span class="ptime">${ago(c.t)}</span></div>`).join('')}</div>` : ''}`;
  }

  message(threadId, text, link, from) {
    if (CONTACTS[threadId]) this.know(threadId);
    const th = this.threads[threadId] || this.ensureThread(threadId, from || threadId, '👤', '#888');
    th.msgs.push({ from: from || 'them', text, link, t: Date.now() });
    if (th.msgs.length > 60) th.msgs.shift();
    th.last = Date.now();
    this.notify(th, text, 1);
  }
  // something new landed in a thread (already added): unread dot, toast, the phone buzzes
  notify(th, preview, n = 1) {
    const viewing = this.open && this.app === 'thread' && this.thread === th.id;
    if (!viewing) {
      th.unread += n;
      if (this.open && this.app !== 'facetime') this.banner(th, preview);
      else G.ui.toast(`📱 ${th.avatar} ${th.name}: ${preview.length > 70 ? preview.slice(0, 70) + '…' : preview}`, 4200);
      bus.emit('sound', 'ping');
      this.root.classList.add('ring'); setTimeout(() => this.root.classList.remove('ring'), 900);
    }
    this.updateBadge();
    this.refresh();
  }
  // redraw what's on screen without stealing the keyboard: an open thread only swaps its bubbles
  refresh() {
    if (!this.open || this.app === 'facetime') return;
    if (this.app === 'thread' && this.threads[this.thread] && this.swapBubbles(this.threads[this.thread])) return;
    this.renderLive();
  }
  swapBubbles(th) {
    const box = this.screen.querySelector('.msgs');
    if (!box) return false;
    box.innerHTML = this.bubbles(th);
    box.scrollTop = box.scrollHeight;
    this.popBubbles(th);
    return true;
  }
  myMessage(threadId, text, link) {
    const th = this.threads[threadId];
    th.msgs.push({ from: 'me', text, link, t: Date.now() });
    th.last = Date.now();
    if (this.open) this.render();
  }
  updateBadge() {
    const n = Object.values(this.threads).reduce((a, t) => a + t.unread, 0) + (G.heists ? G.heists.invites.size : 0);
    document.body.classList.toggle('phone-unread', n > 0);
  }

  update(dt) {
    if (!this.open) return;
    this.tick -= dt;
    if (this.tick <= 0) {
      this.tick = this.app === 'track' ? 0.25 : 1;
      const live = this.app === 'zama' || this.app === 'zcar' ? G.drones.orders.length > 0 : ['home', 'mp', 'track', 'vinfo', 'race', 'racek', 'raceg', 'racep', 'ginfo', 'newgroup'].includes(this.app);
      if (live) this.renderLive();
    }
    if (this.app === 'facetime' && G.facetime) G.facetime.updateUI();
  }
  renderLive() { const a = document.activeElement; if (!this.screen.contains(a) || a === document.body || a.tagName === 'BUTTON') this.render(); }

  // ------------------------------------------------------------ rendering
  render() {
    // keep the scroll position when the same page re-renders (live updates used to jump you back to the top)
    const ob = this.screen.querySelector('.body'), key = this.app + ':' + (this.zshop || '') + ':' + (this.thread || '');
    const keep = {};
    if (ob && this._scrollKey === key) { this._scroll = ob.scrollTop; for (const el of this.screen.querySelectorAll('input[id]')) if (el.type === 'text' && el.value) keep[el.id] = el.value; } else this._scroll = 0;
    this._scrollKey = key;
    const fn = this['r_' + this.app] || this.r_home;
    const h = G.R.hour, hh = Math.floor(h), mm = Math.floor((h - hh) * 60);
    const dark = !['phone', 'pcard', 'messages', 'thread', 'zama', 'settings', 'track', 'homes', 'stats', 'newgroup', 'ginfo'].includes(this.app);
    this.screen.className = 'screen app-' + this.app + (dark ? ' dark' : ' light');
    const title = this.app === 'racek' ? RKIND[this.rkind || 'car'].name : TITLES[this.app];
    const back = !['home', 'facetime', 'welcome'].includes(this.app);
    this.screen.innerHTML = `<div class="island"></div><div class="status"><span>${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}</span><span class="sicons">${G.net && G.net.connected ? '<i class="son"></i>' : ''}<svg viewBox="0 0 18 12" class="sig"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="5" y="5.5" width="3" height="6.5" rx="1"/><rect x="10" y="3" width="3" height="9" rx="1"/><rect x="15" y="0" width="3" height="12" rx="1"/></svg><b>5G</b><svg viewBox="0 0 27 13" class="bat"><rect x=".5" y=".5" width="23" height="12" rx="3.5" fill="none" stroke="currentColor" opacity=".45"/><rect x="2.2" y="2.2" width="${Math.round(8 + 11.6 * (1 - (G.R.hour % 24) / 48))}" height="8.6" rx="2"/><rect x="24.6" y="4.2" width="1.8" height="4.6" rx=".9" opacity=".45"/></svg></span></div>
      ${back && title ? `<div class="appbar"><button data-a="back" aria-label="Back"><svg viewBox="0 0 12 20"><path d="M10 2L2 10l8 8" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button><b>${title}</b><i></i></div>` : ''}
      <div class="body">${fn.call(this)}</div><button class="homebar" data-a="home" aria-label="Home"></button>`;
    for (const id in keep) { const el = this.screen.querySelector('#' + id); if (el && !el.value) el.value = keep[id]; }
    const inp = this.screen.querySelector('input[type=text],input:not([type]),textarea');
    if (inp) {
      inp.addEventListener('focus', () => (G.input.blockKeys = true));
      inp.addEventListener('blur', () => (G.input.blockKeys = false));
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); const b = this.screen.querySelector('[data-a=send],[data-a=welcome],[data-a=rename],[data-a=ngcreate],[data-a=rgcreate]'); if (b) b.click(); } e.stopPropagation(); });
    }
    const body = this.screen.querySelector('.msgs');
    if (body) body.scrollTop = body.scrollHeight;
    if (this.app === 'thread' && this.threads[this.thread]) this.popBubbles(this.threads[this.thread]);
    if (this.app === 'home') this.popBadges();
    const nb = this.screen.querySelector('.body');
    if (nb && this._scroll) nb.scrollTop = this._scroll;
  }

  r_home() {
    const unread = (id) => (id === 'messages' ? Object.values(this.threads).reduce((a, t) => a + t.unread, 0) : id === 'missions' && G.heists ? G.heists.invites.size : 0);
    const m = G.missions.active;
    const icon = (a) => `<button class="app" data-a="app" data-v="${a.id}"><span class="ai" style="background:${a.bg}">${a.icon}${unread(a.id) ? `<i class="badge">${unread(a.id)}</i>` : ''}${a.id === 'concierge' && !(G.concierge && G.concierge.unlocked()) ? '<i class="lockb">🔒</i>' : ''}</span><span class="al">${a.name}</span></button>`;
    const h = G.R.hour, hh = Math.floor(h), mm = Math.floor((h - hh) * 60);
    return `<div class="wall"></div><div class="homeclock">${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}<small>${G.map.districtAt(G.player.char.x, G.player.char.z)} · ${fmtMoney(G.save.data.money)}</small></div>
      ${m ? `<div class="widget" data-a="app" data-v="missions"><span class="wt">CURRENT JOB</span><b>${escapeHtml(m.def.title)}</b><small>${escapeHtml(m.def.steps[m.step] ? m.def.steps[m.step].text : '')}</small></div>` : ''}
      ${G.drones.orders.length ? `<div class="widget zw" data-a="track"><span class="wt">ZAMAZAMA</span>${G.drones.orders.map((o) => `${o.icon} ${escapeHtml(o.label)} — ${o.t >= o.eta ? 'delivered' : Math.max(0, Math.ceil(o.eta - o.t)) + 's'}`).join('<br>')}</div>` : ''}
      <div class="apps">${APPS.filter((a) => !DOCK.includes(a.id)).map(icon).join('')}</div>
      <div class="dock">${DOCK.map((id) => icon(APPS.find((a) => a.id === id))).join('')}</div>`;
  }

  // ------------------------------------------------------------ Concierge (office owners): concierge.js does the work
  r_concierge() {
    const C = G.concierge, H = G.offices && G.offices.mine(), d = G.save.data;
    if (!C || !H) return `<div class="cg-lock"><div class="cg-bell">${ICONS.concierge}</div><h3>Concierge</h3><p>Lease an office in the Estates app and the Concierge is yours: the cars in your office garage brought round, the helicopter, a car and driver, your boats and aircraft, and a discreet courier for anything hot.</p></div>`;
    const hr = G.R.hour, greet = hr < 5 || hr >= 18 ? 'Good evening' : hr < 12 ? 'Good morning' : 'Good afternoon';
    const row = (ic, title, sub, v, btn, dis) => `<div class="cg-row"><span class="cg-ic">${ic}</span><div><b>${escapeHtml(title)}</b><small>${escapeHtml(sub)}</small></div><button class="cg-btn" data-a="cg" data-v="${v}" ${dis ? 'disabled' : ''}>${btn}</button></div>`;
    const empty = (t) => `<div class="cg-empty">${escapeHtml(t)}</div>`;
    const cars = d.garage.filter((r) => r.loc === 'off:' + H.id && VEH[r.type]);
    const F = C.nearestField(), boats = C.boats(), planes = C.planes(), g = C.goods();
    let h = `<div class="cg-hero"><small>${escapeHtml(H.name)}</small><b>${greet}, ${escapeHtml(d.name || 'boss')}.</b><span>How may we help?</span></div>`;
    if (this.cgMsg) h += `<div class="cg-msg">${escapeHtml(this.cgMsg)}</div>`;
    h += `<div class="cg-sec">Your cars · office garage</div><div class="cg-group">${cars.length ? cars.map((r) => row('🚗', VEH[r.type].name, r.out ? 'Out with you' : 'Brought round to you, on the house', 'car:' + r.id, 'Bring', r.out)).join('') : empty('No cars parked in the office garage yet.')}</div>`;
    h += `<div class="cg-sec">Travel</div><div class="cg-group">${row('🚘', 'Car Service', 'A driver in a black limo, wherever you want to go', 'service', 'Call')}${row('🚁', 'Office helicopter', 'Lands next to you, or on your roof pad', 'heli', 'Send')}${C.helis().map((x) => row('🚁', x.name, `${x.where} hangar · a pilot flies it out to you`, 'bheli:' + x.key, 'Send')).join('')}</div>`;
    h += `<div class="cg-sec">Boats · to the nearest shore</div><div class="cg-group">${boats.length ? boats.map((b) => row('🚤', b.name, b.where, 'boat:' + b.key, 'Bring')).join('') : empty('No boats yet. Reel Deal in Islamorada sells them.')}</div>`;
    h += `<div class="cg-sec">Aircraft · to ${F ? escapeHtml(F.name) + ` (${(F.d / 1000).toFixed(1)} km)` : 'the nearest airfield'}</div><div class="cg-group">${planes.length ? planes.map((p) => row('🛩️', p.name, p.where + (p.out ? ' · in the air' : ''), 'plane:' + p.key, 'Fly in', p.out)).join('') : empty('No aircraft yet: buy a hangar at MIA, or a base with the Underground Hangar.')}</div>`;
    h += `<div class="cg-sec">Discreet pickup · 20% cut</div><div class="cg-group">${g ? `<div class="cg-row"><span class="cg-ic">📦</span><div><b>${[g.h.cash ? '💵 ' + fmtMoney(g.h.cash) : '', g.h.jewels ? '💍 ' + fmtMoney(g.h.jewels) : ''].filter(Boolean).join(' · ')}</b><small>To ${escapeHtml(g.h.cash ? g.bc.name : g.bj.name)}${g.h.cash && g.h.jewels && g.bc.id !== g.bj.id ? ' and ' + escapeHtml(g.bj.name) : ''} · about ${fmtMoney(g.quote)} to you</small></div><button class="cg-btn" data-a="cg" data-v="pickup">Send</button></div>` : empty('Nothing hot on you. Marked bills and jewelry from robberies can be collected here.')}</div>`;
    return h + '<p class="cg-foot">Marisol at the front desk still takes your calls.</p>';
  }

  r_missions() {
    const a = G.missions.active;
    let h = '';
    // heist invites from other players: you don't need to own anything to join
    const inv = G.heists ? [...G.heists.invites.values()] : [];
    if (inv.length) {
      h += `<div class="jtag">HEIST INVITES</div>` + inv.map((i) => `<div class="jcard invite"><div class="jt">🦹 ${escapeHtml(i.name)}</div>
        <p>${escapeHtml(({ casino: 'The Flamingo Casino Heist', spree: 'Store Spree', gov: 'The Government Raid', mil: 'Military Ops', island: 'The Island Raid', van: 'Security Van Takedown', bunker: 'The Billionaire Bunker Raid', eotr: 'End of the Road' })[i.plan.kind] || 'A heist')}${['casino', 'gov', 'island', 'bunker'].includes(i.plan.kind) ? (i.plan.approach === 'loud' ? ' · Loud' : ' · Stealthy') : i.plan.kind === 'mil' ? ` · Chapter ${i.plan.ch || 1}` : ''}</p>
        <div class="row"><button class="jb" data-a="hjoin" data-v="${i.leader}" ${G.heists.job ? 'disabled' : ''}>Join lobby</button><button class="jb danger" data-a="hdecline" data-v="${i.leader}">Decline</button></div></div>`).join('');
    }
    if (a) h += `<div class="jcard active"><div class="jtag">${a.def.story ? 'MAIN STORY' : 'ACTIVE'}</div><div class="jt">${CONTACTS[a.def.contact].avatar} ${escapeHtml(a.def.title)}</div><p>${escapeHtml(a.def.steps[a.step] ? a.def.steps[a.step].text : 'Talking to ' + CONTACTS[a.def.contact].name + '…')}</p>
      <div class="row">${a.loc ? `<button class="jb" data-a="route" data-x="${a.loc.x}" data-z="${a.loc.z}" data-l="${escapeHtml(a.loc.label || '')}">📍 Route</button>` : ''}<button class="jb danger" data-a="abandon">Abandon</button></div></div>`;
    for (const cid in CONTACTS) {
      if (cid === 'tony' || CONTACTS[cid].story) continue; // story contacts: their chapters wait on the map
      const c = CONTACTS[cid];
      h += `<div class="contact"><div class="ch"><span class="av" style="background:${c.color}">${c.avatar}</span><div><b>${escapeHtml(c.name)}</b><small>${escapeHtml(c.bio)}</small></div></div>`;
      if (cid === 'zz') {
        if (!this.zzOffer) this.zzOffer = G.missions.makeZZ();
        h += `<div class="mrow"><div><b>${escapeHtml(this.zzOffer.title)}</b> <span class="pay">${fmtMoney(this.zzOffer.pay)}</span><small>${escapeHtml(this.zzOffer.desc)}</small></div><button class="jb" data-a="startzz" ${a ? 'disabled' : ''}>Take it</button></div>`;
        h += `<small class="muted">Completed gigs: ${G.save.data.missions.zz}</small>`;
      } else {
        for (const { m, done, locked } of G.missions.contactMissions(cid)) {
          h += `<div class="mrow${done ? ' done' : ''}${locked ? ' locked' : ''}"><div><b>${escapeHtml(m.title)}</b> <span class="pay">${fmtMoney(m.pay)}</span><small>${locked ? '🔒 Finish the previous job first' : escapeHtml(m.desc)}</small></div>
            ${done ? '<span class="tick">✓</span>' : locked ? '' : `<button class="jb" data-a="start" data-v="${m.id}" ${a ? 'disabled' : ''}>Sign up</button>`}</div>`;
        }
      }
      h += `</div>`;
    }
    return h;
  }

  r_messages() {
    if (G.net && G.net.connected) {
      this.ensureThread('all', 'Everyone (server)', '🌐', '#1e6bff');
      if (G.net.myGang()) this.ensureThread('gang', 'Gang chat', '🦈', G.net.myGang().color);
    }
    const items = Object.values(this.threads).filter((t) => t.msgs.length || t.id === 'tony' || t.id === 'all' || t.id === 'gang' || t.id.startsWith('p:') || t.id.startsWith('g:')).sort((a, b) => b.last - a.last);
    const on = G.net && G.net.connected;
    let h = `<div class="ios-title mtitle">Messages${on ? '<button class="gnew" data-a="newgroup">✎ New group</button>' : ''}</div><div class="ilist">` + items.map((t) => `<button class="thread" data-a="thread" data-v="${t.id}"><span class="av" style="background:${t.color}">${t.avatar}</span><div><b>${escapeHtml(t.name)}</b><small>${escapeHtml(t.msgs.length ? (t.group && t.msgs[t.msgs.length - 1].from !== 'sys' ? (t.msgs[t.msgs.length - 1].from === 'me' ? 'You' : t.msgs[t.msgs.length - 1].from) + ': ' : '') + t.msgs[t.msgs.length - 1].text.slice(0, 50) : 'Say hi 👋')}</small></div>${t.unread ? `<i class="dot"></i>` : ''}</button>`).join('') + '</div>';
    if (G.net && G.net.connected) {
      const others = G.net.remoteList();
      if (others.length) h += `<div class="ios-sub">PLAYERS ONLINE</div><div class="ilist">` + others.map((p) => `<button class="thread" data-a="dm" data-v="${p.id}"><span class="av" style="background:${p.gangColor || '#8e8e93'}">👤</span><div><b>${escapeHtml(p.name)}</b><small>${p.gang ? escapeHtml(p.gang) : 'No gang'}</small></div></button>`).join('') + '</div>';
    }
    return items.length || on ? h : '<div class="ios-title">Messages</div><p class="muted center">No messages yet. Sign up for a job!</p>';
  }

  // quick replies in Tony's thread: ask him for a hangar (the nicest one works)
  tonyReplies() {
    const o = G.airRaces && G.airRaces.tonyOptions();
    if (!o) return '';
    if (o.wait) return `<div class="qreplies"><small>🦩 Tony is ignoring you. Try again in ${o.wait} s</small></div>`;
    return `<div class="qreplies"><small>Ask Tony for a hangar:</small>${o.list.map((r) => `<button class="qr" data-a="tonyask" data-v="${r.i}">${escapeHtml(r.text)}</button>`).join('')}</div>`;
  }
  r_thread() {
    const t = this.threads[this.thread];
    if (!t) return '';
    t.unread = 0; this.updateBadge();
    const g = t.group && G.groups ? G.groups.get(t.group) : null;
    const canSend = t.id === 'all' || t.id === 'gang' || t.id.startsWith('p:') || !!g;
    const sub = g ? `<small>${g.members.map((m) => escapeHtml(m.uid === G.groups.myUid() ? 'You' : m.name)).join(', ')}</small>` : '';
    return `<div class="thead"><button class="tback" data-a="back" aria-label="Back">‹</button><span class="av" style="background:${t.color}">${t.avatar}</span><b>${escapeHtml(t.name)}</b>${sub}${CONTACTS[t.id] ? `<button class="ft" data-a="callback" data-v="${t.id}" title="FaceTime">📹</button>` : ''}${g ? `<button class="ft gi" data-a="ginfo" title="Group info">ⓘ</button>` : ''}</div>
      <div class="msgs">${this.bubbles(t)}</div>
      ${t.id === 'tony' ? this.tonyReplies() : ''}${t.id === 'marisol' && G.offices ? G.offices.replies() : ''}${t.id === 'ruiz' && G.moray ? G.moray.replies() : ''}
      ${canSend ? `<div class="composer"><button data-a="shareloc" title="Share location">📍</button><input id="chatin" type="text" maxlength="200" placeholder="iMessage"><button data-a="send" class="send">↑</button></div>` : ''}`;
  }

  bubbles(t) {
    return t.msgs.map((m) => m.from === 'sys' ? `<div class="sysmsg">${escapeHtml(m.text)}</div>` : `<div class="bubble ${m.from === 'me' ? 'me' : ''}">${m.from !== 'me' && m.from !== 'them' ? `<b>${escapeHtml(m.from)}</b>` : ''}${escapeHtml(m.text)}${m.link ? `<button class="loc" data-a="route" data-x="${m.link.x}" data-z="${m.link.z}" data-l="${escapeHtml(m.link.label || '')}"><span class="pin">📍</span><span><b>${escapeHtml(m.link.label || 'Location')}</b><small>Tap to route</small></span></button>` : ''}</div>`).join('') || '<p class="muted center">No messages yet</p>';
  }

  // ------------------------------------------------------------ group chats (Messages)
  r_newgroup() {
    if (!G.net || !G.net.connected) return `<p class="muted center">Group chats are made online: go to the <b>Online</b> app, host or join, then come back.</p>`;
    const ppl = G.groups.people(), sel = this.ngSel || (this.ngSel = new Set());
    return `<div class="ios-sub">GROUP NAME</div><input id="ngname" type="text" maxlength="24" placeholder="e.g. Biscayne Boys">
      <div class="ios-sub">ADD PEOPLE (ONLINE NOW)</div><div class="ilist">${ppl.map((p) => `<button class="thread pick ${sel.has(p.uid) ? 'on' : ''}" data-a="ngpick" data-v="${p.uid}"><span class="av" style="background:#8e8e93">👤</span><div><b>${escapeHtml(p.name)}</b></div><i class="chk">${sel.has(p.uid) ? '✓' : ''}</i></button>`).join('') || '<p class="muted">Nobody else is online right now.</p>'}</div>
      <button class="ibtn" data-a="ngcreate" ${sel.size ? '' : 'disabled'}>Create group${sel.size ? ` (${sel.size + 1})` : ''}</button>
      <p class="muted">Everyone in it keeps the chat on their phone. Messages sent while someone's offline reach them the next time you play together.</p>`;
  }
  // the members of a group chat (Messages ⓘ, and the Race app's group page)
  groupMembers(g) {
    const own = G.groups.isOwner(g), me = G.groups.myUid();
    let h = `<div class="ilist">` + g.members.map((m) => `<div class="thread mem"><span class="av" style="background:${g.color}">👤</span><div><b>${escapeHtml(m.uid === me ? 'You' : m.name)}${m.uid === g.owner ? ' 👑' : ''}</b><small>${G.groups.online(m.uid) ? '<span class="on-dot"></span>Online' : 'Offline'}</small></div>${own && m.uid !== me ? `<button class="ib2" data-a="gremove" data-v="${m.uid}">Remove</button>` : ''}</div>`).join('') + '</div>';
    if (own) {
      const ppl = G.groups.people(g);
      h += `<div class="ios-sub">ADD PEOPLE (ONLINE NOW)</div>` + (ppl.length ? `<div class="ilist">${ppl.map((p) => `<div class="thread mem"><span class="av" style="background:#8e8e93">👤</span><div><b>${escapeHtml(p.name)}</b></div><button class="ib2 add" data-a="gadd" data-v="${p.uid}">Add</button></div>`).join('')}</div>` : `<p class="muted">${G.net && G.net.connected ? 'Everyone online is already in it.' : 'Go online to add friends.'}</p>`);
    }
    return h;
  }
  leaveBtn(g) {
    const own = G.groups.isOwner(g), arm = this.gconfirm === g.id;
    return `<button class="ibtn danger" data-a="grpleave" data-v="${g.id}">${arm ? 'Tap again to confirm' : own ? (g.race ? 'Delete Race group (no refund)' : 'Delete group') : 'Leave group'}</button>`;
  }
  r_ginfo() {
    const t = this.threads[this.thread], g = t && t.group && G.groups.get(t.group);
    if (!g) return '<p class="muted center">This group is gone.</p>';
    return `<div class="thead"><span class="av" style="background:${g.color}">${g.race ? '🏁' : '👥'}</span><b>${escapeHtml(g.name)}</b><small>${g.race ? 'Race group · ' : ''}${g.members.length} members · made by ${escapeHtml(g.owner === G.groups.myUid() ? 'you' : g.ownerName)}</small></div>
      ${g.race ? `<button class="ibtn" data-a="raceg" data-v="${g.id}">🏁 Open in the Race app</button>` : ''}
      <div class="ios-sub">MEMBERS</div>${this.groupMembers(g)}${this.leaveBtn(g)}`;
  }

  r_gangs() {
    if (!G.net || !G.net.connected) return `<div class="gcard"><div class="gt">🦈 Gangs are multiplayer</div><p>Host a game or join your friends in the <b>Online</b> app, then start a gang together. Gang members can't hurt each other, share a chat and see each other on the map.</p><button class="gb" data-a="app" data-v="mp">Go online</button></div>`;
    const g = G.net.myGang();
    const inv = G.net.myInvites();
    let h = '';
    if (inv.length) h += inv.map((i) => `<div class="gcard"><div class="gt">📨 Invite from ${escapeHtml(i.name)}</div><div class="row"><button class="gb" data-a="gaccept" data-v="${i.gangId}">Join</button><button class="gb ghost" data-a="gdecline" data-v="${i.gangId}">Decline</button></div></div>`).join('');
    if (!g) {
      h += `<div class="gcard"><div class="gt">Start a gang</div><input id="gname" type="text" maxlength="20" placeholder="Gang name (e.g. Biscayne Sharks)"><div class="colors">${GANG_COLORS.map((c) => `<i data-a="gcol" data-v="${c}" class="${(this.gcol || GANG_COLORS[0]) === c ? 'on' : ''}" style="background:${c}"></i>`).join('')}</div><button class="gb" data-a="gcreate">Create gang</button></div>`;
      h += `<div class="gsub">Gangs on this server</div>` + (G.net.gangs().map((x) => `<div class="mrow"><div><b style="color:${x.color}">${escapeHtml(x.name)}</b><small>${x.members.length} members</small></div></div>`).join('') || '<p class="muted">No gangs yet.</p>');
      return h;
    }
    const players = G.net.remoteList().filter((p) => !p.gangId);
    h += `<div class="gcard" style="--gc:${g.color}"><div class="gt" style="color:${g.color}">🦈 ${escapeHtml(g.name)}</div><small>${g.members.length} member(s)</small>
      <ul class="members">${g.members.map((m) => `<li>${escapeHtml(G.net.nameOf(m))}${m === g.leader ? ' 👑' : ''}</li>`).join('')}</ul>
      <div class="row"><button class="gb" data-a="thread" data-v="gang">💬 Gang chat</button><button class="gb ghost" data-a="gleave">Leave</button></div></div>`;
    h += `<div class="gsub">Invite players</div>` + (players.map((p) => `<div class="mrow"><div><b>${escapeHtml(p.name)}</b></div><button class="gb" data-a="ginvite" data-v="${p.id}">Invite</button></div>`).join('') || '<p class="muted">Everyone online is already in a gang.</p>');
    return h;
  }

  // ------------------------------------------------------------ Zamazama
  r_zama() {
    const intro = this.zIntro;
    this.zIntro = 0;
    let h = `<div class="zhead${intro ? ' intro' : ''}"><div class="zl">zamazama<span class="zdot">.</span></div><div class="zsearch">🔍 Search Zamazama</div></div>`;
    if (G.drones.orders.length) h += `<button class="ztrackbar" data-a="track">🚁 ${G.drones.orders.length} order${G.drones.orders.length > 1 ? 's' : ''} on the way — track</button>`;
    const sel = this.zshop;
    if (!sel) {
      const ex = hasExpress();
      h += `<div class="zsec">Shops</div>` + ZSHOPS.map((s) => `<button class="zshop" data-a="zshop" data-v="${s.id}"><span class="zsi" style="background:${s.color}">${s.icon}</span><span class="zsn"><b>${escapeHtml(s.name)}</b><small>${s.items.length} items · ${ex ? `⚡ ${EXPRESS_ITEM} sec ExpressAir` : '10 sec drone delivery'}</small></span><span class="zch">›</span></button>`).join('');
      h += ex ? `<div class="zexpress own"><b>⚡ ExpressAir</b><span>Member ✓ · items in ${EXPRESS_ITEM} s, cars in ${EXPRESS_CAR} s. Forever.</span></div>`
        : `<div class="zexpress"><b>⚡ ExpressAir</b><span>Items in <b>${EXPRESS_ITEM} seconds</b>, your cars in <b>${EXPRESS_CAR} seconds</b>, from any garage. Pay once, keep it forever.</span><button class="zbuy${this.zxArm ? ' arm' : ''}" data-a="zexpress">${this.zxArm ? 'Tap again to buy' : `Get it · ${fmtMoney(EXPRESS_PRICE)}`}</button></div>`;
      return h;
    }
    const s = ZSHOPS.find((x) => x.id === sel);
    const inv = G.save.data.inv;
    h += `<button class="zback" data-a="zshop" data-v="">‹ All shops</button><div class="zsec">${s.icon} ${escapeHtml(s.name)}</div><div class="zgrid">`;
    h += s.items.map((it) => {
      const owned = (it.weapon && inv.weapons[it.weapon]) || itemOwned(it);
      const blocked = it.ammo && !inv.weapons[it.ammo];
      return `<div class="zitem"><div class="zpic">${it.icon || s.icon}</div><b>${escapeHtml(it.name)}</b><small>${escapeHtml(it.desc)}</small><div class="zprice">${fmtMoney(it.price)}</div>${owned ? '<span class="zowned">Owned ✓</span>' : `<button class="zbuy" data-a="buy" data-s="${s.id}" data-v="${it.id}" ${blocked ? 'disabled' : ''}>${blocked ? 'Need the gun' : 'Buy now'}</button>`}</div>`;
    }).join('');
    return h + '</div>';
  }

  r_track() {
    const o = this.trackOrder && G.drones.orders.includes(this.trackOrder) ? this.trackOrder : G.drones.orders[G.drones.orders.length - 1] || this.trackOrder;
    if (!o) return `<div class="zhead"><div class="zl">zamazama<span class="zdot">.</span></div></div><p class="muted center">No active orders.</p><button class="zback" data-a="app" data-v="zama">‹ Shop</button>`;
    const left = Math.max(0, o.eta - o.t), prog = clamp(o.t / o.eta, 0, 1);
    const stage = prog >= 1 ? 3 : prog > 0.75 ? 2 : prog > 0.1 ? 1 : 0;
    const steps = ['Order placed', o.car ? 'Car lifted from your garage' : 'Drone dispatched', 'Arriving', 'Delivered'];
    return `<div class="zhead small"><div class="zl">zamazama<span class="zdot">.</span></div></div>
      <div class="tcard"><div class="tt">${o.icon} ${escapeHtml(o.label)}</div>
        <div class="tbig">${prog >= 1 ? 'Delivered!' : `Arriving in <b>${Math.ceil(left)}s</b>`}</div>
        <div class="tpath"><span class="tw">${o.car ? '🅿️' : '🏭'}</span><div class="tline"><i style="width:${prog * 100}%"></i><span class="tdrone" style="left:${prog * 100}%">🚁</span></div><span class="tw">📍</span></div>
        <ol class="tsteps">${steps.map((t, i) => `<li class="${i <= stage ? 'on' : ''}">${t}</li>`).join('')}</ol>
        <small class="muted">${o.express ? '⚡ ExpressAir' + (o.car ? ' heavy-lift drone · $100' : ' drone · leave it at the door') : o.car ? 'Heavy-lift drone · $100' : 'Prime Air drone · leave it at the door'}</small>
      </div>
      ${G.drones.orders.length > 1 ? `<div class="zsec">Other orders</div>` + G.drones.orders.filter((x) => x !== o).map((x) => `<button class="zshop" data-a="trackthis" data-v="${G.drones.orders.indexOf(x)}"><span class="zsi" style="background:#ff9900">${x.icon}</span><span class="zsn"><b>${escapeHtml(x.label)}</b><small>${Math.max(0, Math.ceil(x.eta - x.t))}s</small></span></button>`).join('') : ''}
      <button class="zback" data-a="app" data-v="${o.car ? 'zcar' : 'zama'}">‹ Keep shopping</button>`;
  }

  r_zcar() {
    const recs = G.save.data.garage.slice().sort((a, b) => a.floor * 10 + a.spot - (b.floor * 10 + b.spot));
    const g = G.places.myGarage();
    let h = `<div class="zcbanner"><div class="zl">zamazama<span class="zdot">.</span><em>car</em></div><small>${hasExpress() ? `Your cars, anywhere. $100 · ⚡ ExpressAir: ${EXPRESS_CAR} seconds from any garage` : "Your cars, anywhere. $100 · flown out of whichever garage it's parked in"}</small></div>
      <div class="zcg">🅿️ <b>${escapeHtml(g.name)}</b> <button class="link" data-a="route" data-x="${g.doorX}" data-z="${g.doorZ}" data-l="${escapeHtml(g.name)}">route ›</button></div>`;
    const air = this.zair();
    if (!recs.length) return h + '<p class="muted">No cars yet. Buy one at Sunset Motors or Wheelie World, or drive any car into your garage.</p>' + air;
    // grouped by the garage each car is parked in: that's where the drone picks it up
    const groups = new Map();
    for (const r of recs) { const H = G.garage.homeOf(r); if (!groups.has(H.key)) groups.set(H.key, { H, recs: [] }); groups.get(H.key).recs.push(r); }
    const pc = G.player.char;
    for (const { H, recs: rs } of [...groups.values()].sort((a, b) => (a.H.key === 'main' ? -1 : b.H.key === 'main' ? 1 : 0))) {
      const far = carEta(dist(H.x, H.z, pc.x, pc.z));
      if (H.key !== 'main') h += `<div class="zcg">${H.icon} <b>${escapeHtml(H.name)}</b> <small class="muted">~${far}s</small> <button class="link" data-a="route" data-x="${H.x}" data-z="${H.z}" data-l="${escapeHtml(H.name)}">route ›</button></div>`;
      else h += `<div class="zcg sub"><small class="muted">~${far}s by drone</small></div>`;
      h += rs.map((r) => {
        const d = VEH[r.type], many = G.save.capacity(r.loc).floors > 1;
        return `<div class="zcard"><i class="sw" style="background:#${(r.paint >>> 0).toString(16).padStart(6, '0')}"></i><div><b>${escapeHtml(d.name)}</b><small>${many ? `Floor ${r.floor + 1} · ` : ''}Bay ${r.spot + 1}${d.kind === 'bike' ? ` · wheelies $${d.trick}/s` : ''}</small></div>${r.out ? '<span class="tick">Out</span>' : `<button class="zbuy" data-a="deliver" data-v="${r.id}">Deliver</button>`}</div>`;
      }).join('');
    }
    return h + air;
  }
  // helicopters: the Moray's (Captain Ruiz sends it) and the ones in your base hangars (a pilot flies them out)
  zair() {
    const rows = [], sw = (c) => `<i class="sw" style="background:#${(c >>> 0).toString(16).padStart(6, '0')}"></i>`;
    const M = G.moray;
    if (M && M.heliOwned()) rows.push(`<div class="zcard">${sw(0x1b2a3a)}<div><b>Halcyon AH-4</b><small>The Moray's moon bay · Captain Ruiz</small></div>${M.heliOut() ? '<span class="tick">Out</span>' : '<button class="zbuy" data-a="zheli" data-v="moray">Send</button>'}</div>`);
    const Bs = G.bases;
    if (Bs) for (const B of Bs.list) {
      if (!Bs.owned(B)) continue;
      Bs.myPlanes(B).forEach((r, i) => {
        const d = VEH[r.type];
        if (!d) return;
        const o = Bs.outPlanes.get(r), out = o && !o.removed && !o.destroyed;
        const k = `${B.id}:${i}`, sell = `<button class="zbuy" data-a="zsell" data-v="${escapeHtml(k)}">${this.sellArm === k ? 'Tap again to sell' : 'Sell ' + fmtMoney(Bs.sellValue(r))}</button>`;
        const fly = d.kind === 'heli' && !out ? `<button class="zbuy" data-a="zheli" data-v="${escapeHtml(k)}">Deliver</button>` : '';
        rows.push(`<div class="zcard">${sw(r.paint)}<div><b>${escapeHtml(d.name)}</b><small>${escapeHtml(B.name)} hangar · bay ${i + 1}</small></div>${out ? '<span class="tick">Out</span>' : fly + sell}</div>`);
      });
    }
    return rows.length ? `<div class="zcg">🚁 <b>Aircraft</b> <small class="muted">helicopters: a pilot flies it to the nearest clear spot · sell to free a hangar bay</small></div>${rows.join('')}` : '';
  }

  r_ryder() { return G.ryder ? G.ryder.html() : ''; }

  r_stats() { return G.qb ? G.qb.html(this.qbTo) : ''; }

  r_mp() {
    const n = G.net;
    if (n && n.connected) {
      const players = [{ name: G.save.data.name + ' (you)', id: n.myId }, ...n.remoteList()];
      return `<div class="ocard"><div class="ot">🌐 Online ${n.isHost ? '— you are the host' : ''}</div>
        ${n.code ? `<p>Room code<br><b class="code">${escapeHtml(n.code)}</b><br><small>Friends join with this code from the main menu or this app.</small></p>` : `<p><small>${escapeHtml(n.serverUrl || '')}</small></p>`}
        <p>Your garage: <b>#${n.garageIndex + 1}</b>${n.ultraSync ? '<br>⚡ Ultra world sync is on (traffic + police shared)' : ''}</p>
        <div class="osub">Players (${players.length}/10)</div><ul class="members">${players.map((p) => `<li>${escapeHtml(p.name)}</li>`).join('')}</ul>
        <button class="ob danger" data-a="leave">Leave session</button></div>`;
    }
    return `<div class="ocard"><div class="ot">Host a game</div><p><small>Your device becomes the server (works on an iPad!). Up to 10 players. Share the code.</small></p><button class="ob" data-a="host">Host</button></div>
      <div class="ocard"><div class="ot">Join with code</div><input id="joincode" type="text" maxlength="8" placeholder="e.g. 4KX9" style="text-transform:uppercase"><button class="ob" data-a="join">Join</button></div>
      <div class="ocard"><div class="ot">Dedicated server</div><input id="serverurl" type="text" placeholder="ws://192.168.1.20:8080" value="${escapeHtml(G.save.data.settings.server || '')}"><button class="ob" data-a="joinserver">Connect</button></div>`;
  }

  // settings live inside the phone now (no more popping back into the pause menu)
  r_settings() {
    const s = G.save.data.settings;
    const sel = (k, opts) => `<select data-k="${k}">${opts.map(([v, l]) => `<option value="${v}"${String(s[k]) === String(v) ? ' selected' : ''}>${l}</option>`).join('')}</select>`;
    const tog = (k) => `<label class="sw2"><input type="checkbox" data-k="${k}"${s[k] ? ' checked' : ''}><i></i></label>`;
    const rng = (k, a, b, st) => `<input type="range" data-k="${k}" min="${a}" max="${b}" step="${st}" value="${s[k]}">`;
    return `<div class="ios-title">Settings</div>
      <div class="sgroup"><div class="srow"><span>🖥️ Graphics</span>${sel('quality', [['auto', 'Auto'], ...Object.keys(QUALITY).map((k) => [k, QUALITY[k].name])])}</div>
      <div class="srow"><span>🔋 Frame cap</span>${sel('fpsCap', [[30, '30'], [60, '60']])}</div>
      <div class="srow"><span>📈 Show FPS</span>${tog('showFps')}</div></div>
      <div class="snote">Ultra: realistic lighting, shadows, cutscenes, FaceTime faces in HD and smarter cops & traffic. Needs a strong device.</div>
      <div class="sgroup"><div class="srow"><span>🔊 Sound</span>${rng('volume', 0, 1, 0.05)}</div>
      <div class="srow"><span>📻 Radio</span>${rng('music', 0, 1, 0.05)}</div></div>
      <div class="sgroup"><div class="srow"><span>🎮 Look speed</span>${rng('sens', 0.3, 2.5, 0.1)}</div>
      <div class="srow"><span>🔃 Invert look</span>${tog('invertY')}</div>
      <div class="srow"><span>🎯 Aim assist</span>${tog('aimAssist')}</div>
      <div class="srow"><span>✈️ Flight assist</span>${tog('flightAssist')}</div></div>
      <div class="snote">Flight assist: let go of the stick and the plane levels off by itself, turns don't sink, and it won't let you stall.</div>
      <div class="sgroup"><div class="srow"><span>👤 Name</span><span class="sname"><input id="pname" type="text" maxlength="16" value="${escapeHtml(G.save.data.name)}"><button data-a="rename">Save</button></span></div></div>
      <div class="snote">Want a new look? Buy an apartment (Zamazama Estates) and use the wardrobe.</div>
      <div class="sgroup"><button class="srow sbtn" data-a="help"><span>❓ Controls</span><span>›</span></button>
      <button class="srow sbtn" data-a="pause"><span>⏸️ Pause menu</span><span>›</span></button></div>
      <div class="sgroup"><button class="srow sbtn danger" data-a="reset"><span>${this.resetArm ? '⚠️ Tap again to erase everything' : '🗑️ Start over (erase save)'}</span><span>›</span></button></div>`;
  }

  // first launch: who are you?
  r_welcome() {
    const n = G.save.data.name;
    return `<div class="wel"><div class="wsun"></div><div class="wtitle">Welcome to<br><b>Miami</b></div>
      <p>New in town? Everybody here needs a name.</p>
      <input id="wname" type="text" maxlength="16" placeholder="Your name" value="${/^Player\d+$/.test(n) ? '' : escapeHtml(n)}" autocomplete="off">
      <button class="wgo" data-a="welcome">Let's go 🌴</button>
      <small>You can change your look later: buy an apartment and open the wardrobe.</small></div>`;
  }

  // Zamazama Estates: apartments, gym memberships and airport hangars, bought right in the app
  // Dark Estates: the illegal side of real estate. Warehouses (heists), Underground Bases (+ upgrades)
  r_dark() {
    const d = G.save.data, tab = this.dtab || 'bases';
    const conf = (key, price) => this.econfirm === key ? 'Tap again to buy' : fmtMoney(price);
    let out = `<div class="dkhead"><div class="dkl">DARK<b>ESTATES</b></div><small>Property for people who don't fill in forms. Cash, no questions.</small></div>
      <div class="ztabs dk">${[['bases', '⛁ Bases'], ['wh', '📦 Warehouses']].map(([k, l]) => `<button class="ztab${k === tab ? ' on' : ''}" data-a="dtab" data-v="${k}">${l}</button>`).join('')}</div>
      <div class="zbal dk">Balance <b>${fmtMoney(d.money)}</b></div>`;
    if (tab === 'bases') {
      const own = d.bases || [], ups = d.baseUps || {};
      out += `<div class="ehero dk"><b>Underground Bases</b><small>Out past the city, at the end of the new highways. Ride the round lift down (your car too): a 5-car garage, a workshop and the conference room where you plan the Government Raid and Military Ops. Upgrade them below.</small></div>`;
      for (const B of G.map.bases || []) {
        const mine = own.includes(B.id), have = ups[B.id] || [];
        out += `<div class="ecard dk${mine ? ' mine' : ''}"><div class="hhead"><b>${escapeHtml(B.name)}</b><span class="etier">5 cars</span></div>
          <small>${escapeHtml(G.map.districtAt(B.x, B.z))} · lift, garage, workshop, conference room</small>
          <div class="erow"><span>${mine ? 'Your base' : 'Price'}</span>${mine ? '<span class="eown">Owned ✓</span>' : `<button class="eb${this.econfirm === 'b:' + B.id ? ' arm' : ''}" data-a="ebase" data-v="${B.id}">${conf('b:' + B.id, B.price)}</button>`}</div>
          ${mine ? (G.bases ? G.bases.UPGRADES : []).map((u) => `<div class="erow"><span>${u.icon} ${escapeHtml(u.name)}<small>${escapeHtml(u.desc)}</small></span>${have.includes(u.id) ? '<span class="eown">Installed ✓</span>' : `<button class="eb${this.econfirm === 'u:' + B.id + u.id ? ' arm' : ''}" data-a="eupg" data-b="${B.id}" data-v="${u.id}">${conf('u:' + B.id + u.id, u.price)}</button>`}</div>`).join('') : ''}
          <button class="eb ghost" data-a="route" data-x="${B.x}" data-z="${B.z}" data-l="${escapeHtml(B.name)}">📍 Route</button></div>`;
      }
    } else {
      const whs = d.warehouses || [];
      out += `<div class="ehero dk"><b>Warehouses · heist HQs</b><small>Plan heists at the board inside: the Flamingo Casino vault (Loud or Stealthy) and Store Sprees, solo, with a bot crew or with your online friends.</small></div>`;
      for (const w of G.map.pois.filter((p) => p.type === 'warehouse')) {
        const mineW = whs.includes(w.id);
        out += `<div class="ecard dk${mineW ? ' mine' : ''}"><div class="hhead"><b>${escapeHtml(w.name)}</b><span class="etier">${w.W}×${w.D} m</span></div>
          <small>${escapeHtml(G.map.districtAt(w.cx, w.cz))} · roller door, planning room, gun lockers</small>
          <div class="erow"><span>${mineW ? 'Your warehouse' : 'Price'}</span>${mineW ? '<span class="eown">Owned ✓</span>' : `<button class="eb${this.econfirm === 'w:' + w.id ? ' arm' : ''}" data-a="ewh" data-v="${w.id}">${conf('w:' + w.id, w.price)}</button>`}</div>
          <button class="eb ghost" data-a="route" data-x="${Math.round(w.walkDoor[0])}" data-z="${Math.round(w.walkDoor[1])}" data-l="${escapeHtml(w.name)}">📍 Route</button></div>`;
      }
    }
    return out;
  }
  r_homes() {
    const d = G.save.data, H = G.homes, tab = this.etab || 'homes';
    const own = (u) => d.homes.owned.includes(u.id);
    const hang = d.hangars || [];
    const conf = (key, price) => this.econfirm === key ? 'Tap again to buy' : fmtMoney(price);
    const mine = G.map.homes.flatMap((h) => h.units.filter(own).map((u) => ({ h, u })));
    let out = `<div class="zehead"><div class="zl">zamazama<span class="zdot">.</span><em>estates</em></div><small>Homes · gyms · hangars — buy right here, keys land instantly</small></div>
      <div class="ztabs">${[['homes', '🏙️ Homes'], ['offices', '🏢 Offices'], ['gyms', '💪 Gyms'], ['hangars', '🛩️ Hangars']].map(([k, l]) => `<button class="ztab${k === tab ? ' on' : ''}" data-a="etab" data-v="${k}">${l}</button>`).join('')}</div>
      <div class="zbal">Balance <b>${fmtMoney(d.money)}</b></div>`;
    if (tab === 'homes') {
      if (mine.length) out += `<div class="hsec">Your keys</div>` + mine.map(({ h, u }) => `<div class="ecard mine"><div><b>${escapeHtml(u.name)}</b><small>${escapeHtml(h.name)} · ${SIZE_NAME[u.size]}${h.garage ? ' · 🅿️ garage' : ''}</small></div><button class="eb ghost" data-a="route" data-x="${h.doorX}" data-z="${h.doorZ}" data-l="${escapeHtml(h.name)}">Go</button></div>`).join('');
      out += `<div class="hsec">For sale</div>`;
      const tiers = { high: '★★★', mid: '★★', low: '★' };
      for (const h of G.map.homes) {
        if (h.office || h.eqx || h.tores) continue;
        const perks = [h.garage && '🅿️ garage', h.gym && '💪 gym', h.roof === 'pool' && '🏊 rooftop pool', h.roof && '🍸 rooftop bar'].filter(Boolean).join(' · ');
        out += `<div class="ecard"><div class="hhead"><b>${escapeHtml(h.name)}</b><span class="etier">${tiers[h.tier]}</span></div>
          <small>${escapeHtml(G.map.districtAt(h.cx, h.cz))}${perks ? ' · ' + perks : ''}</small>
          ${h.units.map((u) => `<div class="erow"><span>${escapeHtml(u.name)} · ${SIZE_NAME[u.size]}</span>${own(u) ? '<span class="eown">Yours ✓</span>' : `<button class="eb${this.econfirm === 'u:' + u.id ? ' arm' : ''}" data-a="ebuy" data-h="${h.id}" data-v="${u.id}">${conf('u:' + u.id, u.price)}</button>`}</div>`).join('')}
          <button class="eb ghost" data-a="route" data-x="${h.doorX}" data-z="${h.doorZ}" data-l="${escapeHtml(h.name)}">📍 Route to lobby</button></div>`;
      }
    } else if (tab === 'offices' && G.offices) {
      const O = G.offices, cur = O.mine();
      out += `<div class="ehero"><b>Run it like a business</b><small>One office at a time. Same office upstairs in every tower: Marisol at the front desk (Helicopter Dropoff, Car Service), the planning screen (the Island Raid and the Security Van Takedown), a lounge and bar. The tower decides the location and the garage. Moving trades your old office in at half price.</small></div>`;
      for (const h of O.list) {
        const T = O.tier(h), m = cur === h, trade = cur && !m ? Math.round(cur.price * 0.5) : 0;
        out += `<div class="ecard${m ? ' mine' : ''}"><div class="hhead"><b>${escapeHtml(h.name)}</b><span class="etier">${T.stars}</span></div>
          <small>${escapeHtml(G.map.districtAt(h.cx, h.cz))} · ${Math.round(h.h)} m · 🅿️ ${escapeHtml(T.garage)} · 🚁 helipad<br>${escapeHtml(T.where)}</small>
          <div class="erow"><span>${m ? 'Your office' : trade ? `Price (−${fmtMoney(trade)} trade-in)` : 'Price'}</span>${m ? '<span class="eown">Yours ✓</span>' : `<button class="eb${this.econfirm === 'o:' + h.id ? ' arm' : ''}" data-a="eoffice" data-v="${h.id}">${conf('o:' + h.id, h.price - trade)}</button>`}</div>
          <button class="eb ghost" data-a="route" data-x="${h.doorX}" data-z="${h.doorZ}" data-l="${escapeHtml(h.name)}">📍 Route to lobby</button></div>`;
      }
      if (G.port) {
        const own = G.port.owned();
        out += `<div class="hsec">Port</div><div class="ecard${own ? ' mine' : ''}"><div class="hhead"><b>⚓ ${escapeHtml(PORT.name)}</b><span class="etier">🌊 sub</span></div>
          <small>South Dade coast, off the Dixie Highway. Two piers and a covered pen with the Moray, a submarine you can't drive but your crew can: the quiet way onto Andresk's island and back in the Island Raid. Separate from the Port of Miami.</small>
          <div class="erow"><span>${own ? 'Your port' : 'Price'}</span>${own ? '<span class="eown">Yours ✓</span>' : `<button class="eb${this.econfirm === 'p:port' ? ' arm' : ''}" data-a="eport" data-v="port">${conf('p:port', PORT.price)}</button>`}</div>
          <button class="eb ghost" data-a="route" data-x="${PORT.office.door[0]}" data-z="${PORT.office.door[1]}" data-l="${escapeHtml(PORT.name)}">📍 Route to the port</button></div>`;
      }
    } else if (tab === 'gyms') {
      out += `<div class="hsec">Resident gyms · open to members</div>`;
      for (const h of G.map.homes.filter((x) => x.gym)) {
        const m = H && H.member(h);
        out += `<div class="ecard"><div class="hhead"><b>${escapeHtml(h.name)}</b><span class="etier">💪</span></div>
          <small>${escapeHtml(G.map.districtAt(h.cx, h.cz))} · treadmills, weights, bags — training raises strength and stamina</small>
          <div class="erow"><span>Membership</span>${m ? '<span class="eown">Member ✓</span>' : `<button class="eb${this.econfirm === 'g:' + h.id ? ' arm' : ''}" data-a="egym" data-h="${h.id}">${conf('g:' + h.id, GYM_PRICE)}</button>`}</div>
          <button class="eb ghost" data-a="route" data-x="${h.doorX}" data-z="${h.doorZ}" data-l="${escapeHtml(h.name)}">📍 Route</button></div>`;
      }
    } else {
      out += `<div class="ehero"><b>Miami International · private hangars</b><small>Owning any hangar opens the airfield gates for you (no more trespassing), parks a plane inside, ready to fly, and lets you start Plane Races from the planning board. Short on cash? Ask Tony nicely in Messages 😉</small></div>`;
      for (const h of AIRPORT.hangars) {
        const mineH = hang.includes(h.id), pl = VEH[h.plane];
        out += `<div class="ecard${mineH ? ' mine' : ''}"><div class="hhead"><b>${escapeHtml(h.name)}</b><span class="etier">${h.w}×${h.d} m</span></div>
          <small>Comes with a ${escapeHtml(pl ? pl.name : h.plane)} · top speed ${pl ? Math.round(pl.max * 3.6) : '?'} km/h</small>
          <div class="erow"><span>${mineH ? 'Your hangar' : 'Price'}</span>${mineH ? '<span class="eown">Owned ✓</span>' : `<button class="eb${this.econfirm === 'h:' + h.id ? ' arm' : ''}" data-a="ehangar" data-v="${h.id}">${conf('h:' + h.id, h.price)}</button>`}</div>
          <button class="eb ghost" data-a="route" data-x="${AIRPORT.gates[0].x}" data-z="${AIRPORT.gates[0].z + 12}" data-l="MIA airfield gate">📍 Route to the airfield gate</button></div>`;
      }
    }
    return out;
  }
  // big purchases need a second tap
  estateConfirm(key) {
    if (this.econfirm === key) { this.econfirm = null; clearTimeout(this.econfirmT); return true; }
    this.econfirm = key; clearTimeout(this.econfirmT);
    this.econfirmT = setTimeout(() => { this.econfirm = null; if (this.open && this.app === 'homes') this.render(); }, 4000);
    this.render();
    return false;
  }

  // Vehicle Info: stats of the car you're in or standing next to
  infoVehicle() {
    const P = G.player, c = P.char;
    if (c.vehicle) return c.vehicle;
    let best = null, bd = 9;
    for (const v of G.vehicles.near(c.x, c.z, 9, [])) {
      if (v.destroyed || (v.kind !== 'car' && v.kind !== 'bike') || v.noEnter) continue;
      const d = dist(v.x, v.z, c.x, c.z);
      if (d < bd) { bd = d; best = v; }
    }
    return best;
  }
  r_vinfo() {
    const v = this.infoVehicle();
    if (!v) return `<div class="vi"><div class="vi-empty">🔎<b>No car or bike nearby</b><small>Walk up to a car or bike, or get on one, to see its stats. Only <b>Race Eligible</b> cars can enter car races and be tuned; every bike can enter <b>Bike Races</b> and be tuned.</small></div>
      <div class="vi-sec">Race Eligible cars</div>${Object.keys(RACE_CARS).map((k) => `<div class="vi-row"><span>${escapeHtml(VEH[k].name)}</span><small>${VEH[k].price ? fmtMoney(VEH[k].price) : ''}</small></div>`).join('')}</div>`;
    const d = v.def, sp = v.spec, bike = v.kind === 'bike', race = bike || isRaceEligible(v.type), mine = !!v.ownedRec;
    if (bike) return this.bikeInfo(v);
    const bar = (k) => `<span class="vi-bar"><i style="width:${Math.round(Math.max(0.04, Math.min(1, k)) * 100)}%"></i></span>`;
    let h = `<div class="vi"><div class="vi-head"><div><b>${escapeHtml(d.name)}</b><small>${escapeHtml(d.cls)}${mine ? ' · yours' : ''}</small></div>`;
    if (!race) return h + `<span class="vi-no">Not Race Eligible</span></div><p class="vi-note">Races only use real 3D-modelled cars: ${Object.keys(RACE_CARS).map((k) => escapeHtml(VEH[k].name)).join(', ')}.</p>
      <div class="vi-stat"><span>Top speed</span>${bar(sp.vmax / 85)}<b>${Math.round(sp.vmax * 3.6)} km/h</b></div></div>`;
    const pc = piClass(sp.pi);
    h += `<span class="vi-pi" style="--c:${pc.color}"><i>${pc.letter}</i>${sp.pi}</span></div><div class="vi-badge">🏁 RACE ELIGIBLE</div>
      <div class="vi-stat"><span>Top speed</span>${bar((sp.vmax - 30) / 55)}<b>${Math.round(sp.vmax * 3.6)} km/h</b></div>
      <div class="vi-stat"><span>0-100 km/h</span>${bar((12 - sp.t100) / 9)}<b>${sp.t100.toFixed(1)} s</b></div>
      <div class="vi-stat"><span>Power</span>${bar(sp.hp / 600)}<b>${sp.hp} hp</b></div>
      <div class="vi-stat"><span>Weight</span>${bar(1 - (sp.mass - 800) / 1400)}<b>${Math.round(sp.mass)} kg</b></div>
      <div class="vi-stat"><span>Grip</span>${bar((sp.grip - 0.8) / 0.55)}<b>${sp.grip.toFixed(2)} g</b></div>
      <div class="vi-stat"><span>Braking</span>${bar((55 - sp.stop100) / 30)}<b>${Math.round(sp.stop100)} m</b></div>
      <div class="vi-grid"><span>Drive<b>${sp.drive}</b></span><span>Gears<b>${sp.gears}</b></span><span>Redline<b>${sp.redline}</b></span><span>${sp.turbo ? 'Boost' : 'Aspiration'}<b>${sp.turbo === 2 ? 'Twin turbo' : sp.turbo ? 'Turbo' : 'Natural'}</b></span></div>`;
    h += `<div class="vi-sec">Upgrades</div>`;
    const tune = mine ? v.ownedRec.tune || {} : {};
    h += upgradesFor(d).map((u) => { const lv = tune[u.id] | 0; return `<div class="vi-row"><span>${u.icon} ${u.name}</span><small class="${lv ? 'on' : ''}">${escapeHtml(u.levels[lv][0])}</small></div>`; }).join('');
    if (mine) {
      const shops = G.map.pois.filter((p) => p.type === 'autoshop');
      const c = G.player.char;
      const near = shops.sort((a, b) => dist(a.doorX, a.doorZ, c.x, c.z) - dist(b.doorX, b.doorZ, c.x, c.z))[0];
      h += `<p class="vi-note">Parts fitted: ${fmtMoney(tuneValue(v.ownedRec.tune, d))}. Drive into an Auto Shop to tune it.</p>`;
      if (near) h += `<button class="vi-btn" data-a="route" data-x="${near.doorX}" data-z="${near.doorZ}" data-l="${escapeHtml(near.name)}">🔧 Route to ${escapeHtml(near.name)}</button>`;
    } else h += `<p class="vi-note">${d.price ? `Buy one at Sunset Motors (${fmtMoney(d.price)}) to tune it at an Auto Shop.` : 'You can only tune cars you own.'}</p>`;
    return h + '</div>';
  }

  // Vehicle Info for a bike: every bike is Bike Race eligible and tunable
  bikeInfo(v) {
    const d = v.def, sp = v.spec, mine = !!v.ownedRec, pc = piClass(sp.pi);
    const bar = (k) => `<span class="vi-bar"><i style="width:${Math.round(Math.max(0.04, Math.min(1, k)) * 100)}%"></i></span>`;
    let h = `<div class="vi"><div class="vi-head"><div><b>${escapeHtml(d.name)}</b><small>${escapeHtml(d.cls)}${mine ? ' · yours' : ''}</small></div>
      <span class="vi-pi" style="--c:${pc.color}"><i>${pc.letter}</i>${sp.pi}</span></div><div class="vi-badge">🏍️ BIKE RACE ELIGIBLE</div>
      <div class="vi-stat"><span>Top speed</span>${bar(sp.vmax / 85)}<b>${Math.round(sp.vmax * 3.6)} km/h</b></div>
      <div class="vi-stat"><span>0-100 km/h</span>${bar((8 - Math.min(8, sp.t100)) / 7)}<b>${sp.t100 >= 59 ? '—' : sp.t100.toFixed(1) + ' s'}</b></div>
      <div class="vi-stat"><span>Power</span>${bar(sp.hp / 250)}<b>${sp.pedal ? 'legs' : sp.hp + ' hp'}</b></div>
      <div class="vi-stat"><span>Weight</span>${bar(1 - sp.mass / 330)}<b>${Math.round(sp.mass)} kg</b></div>
      <div class="vi-stat"><span>Grip</span>${bar((sp.grip - 1.1) / 1.4)}<b>${sp.grip.toFixed(2)} g</b></div>
      <div class="vi-stat"><span>Braking</span>${bar((22 - sp.stop100) / 12)}<b>${Math.round(sp.stop100)} m</b></div>
      <div class="vi-sec">Upgrades</div>`;
    const tune = mine ? v.ownedRec.tune || {} : {};
    h += upgradesFor(d).map((u) => { const lv = tune[u.id] | 0; return `<div class="vi-row"><span>${u.icon} ${u.name}</span><small class="${lv ? 'on' : ''}">${escapeHtml(u.levels[lv][0])}</small></div>`; }).join('');
    if (mine) {
      const c = G.player.char, near = G.map.pois.filter((p) => p.type === 'autoshop').sort((a, b) => dist(a.doorX, a.doorZ, c.x, c.z) - dist(b.doorX, b.doorZ, c.x, c.z))[0];
      h += `<p class="vi-note">Parts fitted: ${fmtMoney(tuneValue(v.ownedRec.tune, d))}. Ride into an Auto Shop to tune it.</p>`;
      if (near) h += `<button class="vi-btn" data-a="route" data-x="${near.doorX}" data-z="${near.doorZ}" data-l="${escapeHtml(near.name)}">🔧 Route to ${escapeHtml(near.name)}</button>`;
    } else h += `<p class="vi-note">${d.price ? `Buy one at a bike shop (${fmtMoney(d.price)}), or park this one in your garage, to tune it.` : 'Park it in your garage to make it yours, then tune it at an Auto Shop.'}</p>`;
    return h + '</div>';
  }

  // ------------------------------------------------------------ Race app
  // the two crews (countdown to the next race, the schedule, your stats) and your Race groups
  raceCard(kind) {
    const RC = G.races, K = RKIND[kind], live = RC.live(kind);
    return `<button class="rcard ${kind}" data-a="racek" data-v="${kind}"><span class="rc-ic">${K.icon}</span><div><b>${K.name}</b>${live ? `<small class="rc-live">● LIVE · ${escapeHtml(live.def.name)} · ${clockStr(live.t)} to line up</small>` : `<small>Next race in <b class="rc-t">${clockStr(RC.nextIn(kind))}</b></small>`}</div><i>›</i></button>`;
  }
  routeBtn(e, label = '📍 Route to the start') { return `<button class="rbtn" data-a="route" data-x="${Math.round(e.x)}" data-z="${Math.round(e.z)}" data-l="${escapeHtml(e.icon + ' ' + e.def.name)}">${label}</button>`; }
  r_race() {
    const gs = G.groups.raceGroups(), money = G.save.data.money;
    let h = `<div class="r-title">Race</div>${this.raceCard('car')}${this.raceCard('bike')}${this.airCard()}<div class="r-sub">YOUR RACE GROUPS</div>`;
    h += gs.map((g) => { const e = G.groups.pinFor(g.id); return `<button class="rcard grp" data-a="raceg" data-v="${g.id}"><span class="rc-ic">🏆</span><div><b>${escapeHtml(g.name)}</b><small>${g.members.length} member${g.members.length > 1 ? 's' : ''} · ${G.groups.isOwner(g) ? 'yours' : 'by ' + escapeHtml(g.ownerName)}${e ? ` · <span class="rc-live">● ${escapeHtml(e.def.name)} ${clockStr(e.t)}</span>` : ''}</small></div><i>›</i></button>`; }).join('') || '<p class="muted">Not in a Race group yet.</p>';
    h += `<div class="rnew"><b>Start a Race group · ${fmtMoney(RACE_GROUP_PRICE)}</b><small>Your own racing crew with its own group chat. No schedule: you host races on any route whenever you like, everyone in the group gets the pin and lines up, and the results go in the chat.</small>
      <input id="rgname" type="text" maxlength="24" placeholder="Group name (e.g. Brickell Night Runners)"><button class="rbtn" data-a="rgcreate" ${money < RACE_GROUP_PRICE ? 'disabled' : ''}>${money < RACE_GROUP_PRICE ? `You need ${fmtMoney(RACE_GROUP_PRICE)}` : `Create for ${fmtMoney(RACE_GROUP_PRICE)}`}</button></div>`;
    return h;
  }
  // Plane Races: only for people with a hangar (MIA or a bunker's Underground Hangar)
  airCard() {
    const A = G.airRaces;
    if (!A || !A.hasHangar()) return '';
    const n = A.invites.size + (A.lobby ? 1 : 0);
    const sub = A.lobby ? `● Your race · ${A.lobby.lined.length} on the line · ${clockStr(A.lobby.t)}` : A.joined ? '● You\'re on the line' : n ? `● ${n} online race${n > 1 ? 's' : ''} open` : 'Fly solo against the AI or host online';
    return `<button class="rcard air" data-a="racep"><span class="rc-ic">✈️</span><div><b>Plane Races</b><small class="${n || A.joined ? 'rc-live' : ''}">${sub}</small></div><i>›</i></button>`;
  }
  r_racep() {
    const A = G.airRaces;
    if (!A || !A.hasHangar()) return '<p class="muted center">Plane Races are for hangar owners. Buy one at MIA or add the Underground Hangar to a bunker.</p>';
    const on = A.online(), L = A.lobby, busy = !!(A.race || L || A.joined);
    let h = `<div class="r-head"><span>✈️</span><b>Plane Races</b><small>${on ? 'Online: other hangar owners get your invite' : 'Offline: solo against the AI pilots'}</small></div>`;
    if (A.race) h += `<div class="r-count live"><small>● RACING</small><b>✈️</b><div class="r-det">${escapeHtml(A.race.def.name)}</div></div>`;
    if (L) {
      h += `<div class="r-count live"><small>● YOUR RACE · STARTS IN</small><b>${clockStr(L.t)}</b><div class="r-det">${escapeHtml(L.def.name)}</div>
        <div class="r-lined">On the line (${L.lined.length}): ${L.lined.map((r) => escapeHtml(r[1])).join(', ')}</div>
        <div class="row"><button class="rbtn go" data-a="apgo">Start now</button><button class="rbtn ghost" data-a="apoff">Call it off</button></div></div>`;
    }
    if (A.invites.size) {
      h += '<div class="r-sub">ONLINE RACES</div>';
      for (const inv of A.invites.values()) {
        const mine = A.joined === inv.rid;
        h += `<div class="r-count ${mine ? 'live' : 'small'}"><small>${escapeHtml(inv.hostName)}'S RACE · STARTS IN</small><b>${clockStr(inv.t)}</b><div class="r-det">${escapeHtml(inv.def.name)} · ${fmtMoney(inv.def.prize)} to the winner</div>
          <div class="r-lined">On the line (${inv.lined.length}): ${inv.lined.map((r) => escapeHtml(r[1] || 'Pilot')).join(', ')}</div>
          ${mine ? '<button class="rbtn ghost" data-a="apleave">Leave the line</button>' : `<button class="rbtn go" data-a="apjoin" data-v="${escapeHtml(inv.rid)}" ${busy ? 'disabled' : ''}>Join</button>`}</div>`;
      }
    }
    h += '<div class="r-sub">COURSES</div>';
    for (const c of COURSES) {
      h += `<div class="rnew"><b>${escapeHtml(c.name)} · ${fmtMoney(c.prize)}</b><small>${escapeHtml(c.desc)} ${c.rings.length} rings.</small>
        <div class="row"><button class="rbtn ghost" data-a="apsolo" data-v="${c.id}" ${busy ? 'disabled' : ''}>Fly vs AI</button>${on ? `<button class="rbtn" data-a="aphost" data-v="${c.id}" ${busy ? 'disabled' : ''}>Host online</button>` : ''}</div></div>`;
    }
    h += '<p class="muted">You get a plane on the MIA runway when the race starts. Online races start by themselves when the countdown runs out.</p>';
    return h;
  }
  r_racek() {
    const kind = this.rkind || 'car', RC = G.races, K = RKIND[kind], live = RC.live(kind);
    let h = '';
    // top: the live countdown. What race it is stays secret until the crew posts it in the chat
    if (live) h += `<div class="r-count live"><small>● LIVE NOW · LINE UP WITHIN</small><b>${clockStr(live.t)}</b><div class="r-det">${escapeHtml(live.def.name)} · ${routeLen(live.def)}</div>${this.routeBtn(live)}</div>`;
    h += `<div class="r-count ${live ? 'small' : ''}"><small>${live ? 'THE ONE AFTER' : 'NEXT RACE IN'}</small><b>${clockStr(RC.nextIn(kind))}</b><div class="r-det">🔒 The route drops in the <a data-a="thread" data-v="${K.thread}">${K.name}</a> chat</div></div>`;
    h += `<div class="r-sub">SCHEDULE</div><div class="r-sched">${RC.schedule(kind).map((x, i) => `<div class="r-slot"><b>${hhmm(x.hour)}</b><span>${K.icon} ${i === 0 ? 'Next race' : 'Race'} · 🔒</span><small>in ${clockStr(x.in)}</small></div>`).join('')}</div>`;
    h += `<p class="muted">Times are on the phone clock. When one drops you get 5 min to reach the start${kind === 'bike' ? ' on any bike' : ' in a Race Eligible car'}.</p>`;
    h += this.raceStats(RC.stats(kind), kind, 'YOUR STATS');
    return h;
  }
  raceStats(S, kind, label) {
    const best = ALL_ROUTES.filter((r) => (kind === 'group' || r.kind === kind) && S.best[r.id]);
    return `<div class="r-sub">${label}</div><div class="r-stats"><span><b>${S.n}</b>Races</span><span><b>${S.wins}</b>Wins</span><span><b>${S.podiums}</b>Podiums</span><span><b>${S.dnf}</b>DNF</span><span><b>${S.n ? Math.round(S.wins / S.n * 100) : 0}%</b>Win rate</span>${kind === 'group' ? '' : `<span><b>${fmtMoney(S.won)}</b>Winnings</span>`}</div>
      <div class="r-best">${best.length ? best.map((r) => `<div><span>${r.kind === 'bike' ? '🏍️' : '🏁'} ${escapeHtml(r.name)}</span><b>${fmtTime(S.best[r.id])}</b></div>`).join('') : '<small>No finishes yet: best times show up here.</small>'}</div>`;
  }
  r_raceg() {
    const g = G.groups.get(this.rgroup);
    if (!g || !G.groups.isMember(g.id)) return '<p class="muted center">This group is gone.</p>';
    const own = G.groups.isOwner(g), e = G.groups.pinFor(g.id), RC = G.races;
    let h = `<div class="r-head"><span>🏆</span><b>${escapeHtml(g.name)}</b><small>${own ? 'Your Race group' : 'Run by ' + escapeHtml(g.ownerName)} · ${g.members.length} member${g.members.length > 1 ? 's' : ''}</small></div>
      <button class="rbtn ghost" data-a="gchat" data-v="${g.id}">💬 Group chat</button>`;
    const R = RC.race, H = G.groups.hostRace;
    if (e) {
      const L = e.hosted.lined;
      h += `<div class="r-count live"><small>● ${own ? 'YOUR RACE' : escapeHtml(e.hosted.hostName) + '\'S RACE'} · STARTS IN</small><b>${clockStr(e.t)}</b>
        <div class="r-det">${escapeHtml(e.def.name)} · ${routeLen(e.def)} · ${e.kind === 'bike' ? 'any bike' : 'Race Eligible cars'}</div>
        <div class="r-lined">${L.length ? `On the line (${L.length}): ${L.map((r) => escapeHtml(r[1])).join(', ')}` : 'Nobody on the line yet'}</div>
        ${this.routeBtn(e)}${own ? `<div class="row"><button class="rbtn go" data-a="rstart">Start now</button><button class="rbtn ghost" data-a="rcancel">Call it off</button></div>` : ''}</div>`;
    } else if ((R && R.hosted && R.hosted.gid === g.id) || (H && H.gid === g.id)) {
      h += `<div class="r-count"><small>RACE ON</small><b>🏁</b><div class="r-det">${escapeHtml((R && R.hosted && R.hosted.gid === g.id ? R.def : H.def).name)} · results go in the chat</div></div>`;
    } else if (own) {
      h += `<div class="r-sub">HOST A RACE · ANY ROUTE</div>`;
      for (const kind of ['car', 'bike']) h += `<div class="r-routes">${ALL_ROUTES.filter((r) => r.kind === kind).map((r) => `<button class="r-route ${kind} ${this.rconfirm === r.id ? 'arm' : ''}" data-a="rhost" data-v="${r.id}"><b>${RKIND[kind].icon} ${escapeHtml(r.name)}</b><small>${this.rconfirm === r.id ? 'Tap again to host' : `${routeLen(r)} · ${kind === 'bike' ? 'bikes' : 'cars'}`}</small></button>`).join('')}</div>`;
      h += `<p class="muted">Everyone in the group who's online gets the pin and a message from you. Whoever lines up races (no AI); tap Start when they're there, or it goes by itself after 5 min. On your own? You race the street crew.</p>`;
    } else h += `<p class="muted">No race up right now. ${escapeHtml(g.ownerName)} hosts them: you'll get a message and a pin when one's on.</p>`;
    h += `<div class="r-sub">MEMBERS</div>${this.groupMembers(g)}`;
    h += this.raceStats(RC.stats('group'), 'group', 'YOUR RACE GROUP STATS');
    h += this.leaveBtn(g);
    return h;
  }

  r_facetime() { return G.facetime ? G.facetime.html() : ''; }

  // ------------------------------------------------------------ input
  onInput(e) {
    const inp = e.target.closest('[data-k]');
    if (!inp) return;
    const s = G.save.data.settings, k = inp.dataset.k;
    s[k] = inp.type === 'checkbox' ? inp.checked : inp.type === 'range' ? +inp.value : k === 'fpsCap' ? +inp.value : inp.value;
    G.save.dirty();
    if (k === 'quality' && e.type === 'change') { G.save.write(); G.applyQuality(); }
    if (k === 'volume' || k === 'music') G.audio.setVolume();
    if (k === 'sens') G.input.sens = s.sens;
  }

  onClick(e) {
    const b = e.target.closest('[data-a]');
    if (!b) return;
    const a = b.dataset.a, v = b.dataset.v;
    switch (a) {
      case 'home': if (!(this._swiped && performance.now() - this._swiped < 450)) this.pressHome(); break;
      case 'welcome': {
        const nm = (this.screen.querySelector('#wname').value || '').replace(/[<>]/g, '').trim().slice(0, 16);
        if (!nm) { G.ui.toast('Type a name first 🙂'); break; }
        G.save.data.name = nm; this.app = 'home'; G.finishWelcome();
        if (G.net && G.net.connected && G.net.rename) G.net.rename(nm);
        break;
      }
      case 'rename': {
        const nm = (this.screen.querySelector('#pname').value || '').replace(/[<>]/g, '').trim().slice(0, 16);
        if (!nm) break;
        G.save.data.name = nm; G.save.dirty(); G.ui.toast(`👤 You're ${nm} now`);
        if (G.net && G.net.connected && G.net.rename) G.net.rename(nm);
        break;
      }
      case 'reset':
        if (!this.resetArm) { this.resetArm = true; this.render(); setTimeout(() => { this.resetArm = false; }, 4000); break; }
        G.started = false; G.save.reset(); location.reload();
        break;
      case 'back': { const to = this.app === 'thread' && this.ret ? this.ret : BACK[this.app] || 'home'; if (this.app === 'thread') this.ret = null; this.gconfirm = null; this.go(to, undefined, to === 'home' ? 'close' : 'pop'); break; }
      case 'app': this.zshop = null; this._from = b; this.go(v); break;
      case 'cg': {
        const C = G.concierge, k = v.split(':')[0], arg = v.slice(k.length + 1);
        if (!C || !C.unlocked()) break;
        let msg = null;
        if (k === 'car') { const rec = G.save.data.garage.find((r) => r.id === +arg); if (rec && G.drones.orderCar(rec, { free: true })) msg = `Your ${VEH[rec.type].name} is on its way to you.`; }
        else if (k === 'service') msg = (G.offices.requestCar(true) || []).join(' ');
        else if (k === 'heli') msg = (G.offices.requestHeli(true) || []).join(' ');
        else if (k === 'bheli') { const i = arg.lastIndexOf(':'); G.bases.deliverHeli(arg.slice(0, i), +arg.slice(i + 1)); msg = 'The pilot is spooling it up. Look up in a minute or two.'; }
        else if (k === 'boat') msg = C.deliverBoat(arg);
        else if (k === 'plane') msg = C.deliverPlane(arg);
        else if (k === 'pickup') msg = (G.fences.requestPickup(true) || []).join(' ');
        this.cgMsg = msg; bus.emit('sound', 'ui'); this.render(); break;
      }
      case 'track': this.trackOrder = null; this._from = b; this.go('track'); break;
      case 'trackthis': this.trackOrder = G.drones.orders[+v]; this.render(); break;
      case 'start': { const m = MISSIONS.find((x) => x.id === v); G.missions.start(m); break; }
      case 'startzz': { const m = this.zzOffer; this.zzOffer = null; G.missions.start(m); break; }
      case 'abandon': G.missions.abandon(); this.render(); break;
      case 'route': G.minimap.setRoute(+b.dataset.x, +b.dataset.z, b.dataset.l, true); break;
      case 'thread': this.ret = this.app === 'racek' || this.app === 'raceg' ? this.app : null; this.go('thread', v); break;
      // group chats + the Race app
      case 'newgroup': if (!G.net || !G.net.connected) break; this.ngSel = new Set(); this.go('newgroup'); break;
      case 'ngpick': { const sel = this.ngSel || (this.ngSel = new Set()); if (sel.has(v)) sel.delete(v); else sel.add(v); this.render(); break; }
      case 'ngcreate': { const inp = this.screen.querySelector('#ngname'); const g = G.groups.create(inp ? inp.value : '', [...(this.ngSel || [])]); if (g) { this.ngSel = null; this.ret = null; this.go('thread', 'g:' + g.id); } break; }
      case 'ginfo': this.gconfirm = null; this.go('ginfo'); break;
      case 'gchat': this.ret = this.app; this.go('thread', 'g:' + v); break;
      case 'gadd': G.groups.add(this.app === 'raceg' ? this.rgroup : this.threads[this.thread].group, v); this.render(); break;
      case 'gremove': G.groups.remove(this.app === 'raceg' ? this.rgroup : this.threads[this.thread].group, v); this.render(); break;
      case 'grpleave': {
        if (this.gconfirm !== v) { this.gconfirm = v; this.render(); clearTimeout(this.gconfirmT); this.gconfirmT = setTimeout(() => { this.gconfirm = null; if (this.open) this.render(); }, 4000); break; }
        this.gconfirm = null; const g = G.groups.get(v); G.groups.leave(v); this.go(g && g.race ? 'race' : 'messages'); break;
      }
      case 'racek': this.rkind = v; this.go('racek'); break;
      case 'raceg': this.rgroup = v; this.gconfirm = null; this.go('raceg'); break;
      case 'rgcreate': { const inp = this.screen.querySelector('#rgname'); const g = G.groups.create(inp ? inp.value : '', [], true); if (g) { bus.emit('sound', 'cash'); this.rgroup = g.id; this.go('raceg'); } break; }
      case 'rhost': {
        if (this.rconfirm !== v) { this.rconfirm = v; this.render(); clearTimeout(this.rconfirmT); this.rconfirmT = setTimeout(() => { this.rconfirm = null; if (this.open && this.app === 'raceg') this.render(); }, 4000); break; }
        this.rconfirm = null; if (G.groups.host(this.rgroup, v)) bus.emit('sound', 'ping'); this.render(); break;
      }
      case 'racep': this.go('racep'); break;
      case 'apsolo': { const c = COURSES.find((x) => x.id === v); if (c && G.airRaces && !G.airRaces.why()) { this.toggle(false); G.airRaces.start(c); } break; }
      case 'aphost': { const c = COURSES.find((x) => x.id === v); if (c && G.airRaces) { G.airRaces.host(c); this.render(); } break; }
      case 'apgo': if (G.airRaces) { this.toggle(false); G.airRaces.hostGo(); } break;
      case 'apoff': if (G.airRaces) { G.airRaces.cancelHost(); this.render(); } break;
      case 'apjoin': if (G.airRaces) { G.airRaces.joinOnline(v); this.render(); } break;
      case 'apleave': if (G.airRaces) { G.airRaces.leaveOnline(); this.render(); } break;
      case 'rstart': { const e = G.groups.hosting(this.rgroup); if (e) G.groups.hostStart(e); this.render(); break; }
      case 'rcancel': { const e = G.groups.hosting(this.rgroup); if (e) G.groups.cancel(e); this.render(); break; }
      case 'hjoin': if (G.heists) G.heists.acceptInvite(v); break;
      case 'hdecline': if (G.heists) { G.heists.declineInvite(v); this.render(); this.updateBadge(); } break;
      case 'offq': if (G.offices) { G.offices.reply(v); this.render(); } break;
      case 'ruizq': if (G.moray) { G.moray.reply(v); this.render(); } break;
      case 'ftchoice': G.facetime.choose(+v); break;
      case 'tonyask': if (G.airRaces) { G.airRaces.askTony(+v); this.render(); } break;
      case 'callback': G.facetime && G.facetime.callFrom(v, true); break;
      case 'ptab': this.ptab = v; this.render(); break;
      case 'pcard': this.pcard = v; this.go('pcard'); break;
      case 'pcall': if (G.facetime) G.facetime.callFrom(v, true); break;
      case 'pmsg': this.ret = 'pcard'; this.ensureThread(v, CONTACTS[v].name, CONTACTS[v].avatar, CONTACTS[v].color); this.go('thread', v); break;
      case 'dm': { const p = G.net.remoteList().find((x) => x.id === v); if (p) { this.ensureThread('p:' + v, p.name, '👤', p.gangColor || '#555'); this.go('thread', 'p:' + v); } break; }
      case 'send': case 'shareloc': {
        const inp = this.screen.querySelector('#chatin');
        const c = G.player.char;
        const link = a === 'shareloc' ? { x: Math.round(c.x), z: Math.round(c.z), label: G.save.data.name + ' @ ' + G.map.districtAt(c.x, c.z) } : null;
        const text = a === 'shareloc' ? '📍 Here I am' : (inp && inp.value.trim());
        if (!text) break;
        const th = this.threads[this.thread];
        if (th && th.group) { G.groups.say(th.group, text, link); if (inp) inp.value = ''; this.swapBubbles(th) || this.render(); break; }
        if (G.net && G.net.connected) G.net.chat(this.thread, text, link);
        this.myMessage(this.thread, text, link);
        if (inp) inp.value = '';
        break;
      }
      case 'zshop': this.zshop = v || null; this.render(); break;
      case 'etab': this.etab = v; this.econfirm = null; this.render(); break;
      case 'ebuy': { const h = G.map.homes.find((x) => x.id === b.dataset.h); if (!h || !this.estateConfirm('u:' + v)) break; G.homes.buyUnit(h, v); this.render(); break; }
      case 'eoffice': { if (!G.offices || !this.estateConfirm('o:' + v)) break; G.offices.buy(v); this.render(); break; }
      case 'eport': { if (!G.port || G.port.owned() || !this.estateConfirm('p:port')) break; if (G.save.data.money < PORT.price) { G.ui.toast(`You need ${fmtMoney(PORT.price)}`); break; } G.port.buy(); this.render(); break; }
      case 'egym': { const h = G.map.homes.find((x) => x.id === b.dataset.h); if (!h || !this.estateConfirm('g:' + h.id)) break; G.homes.buyGym(h); this.render(); break; }
      case 'dtab': this.dtab = v; this.econfirm = null; this.render(); break;
      case 'qbto': this.qbTo = v; this.render(); break;
      case 'qbsend': { const inp = this.screen.querySelector('#qbamt'); if (inp && G.qb && G.qb.send(this.qbTo, (inp.value || '').replace(/[^0-9]/g, ''))) { this.qbTo = null; } this.render(); break; }
      case 'eupg': {
        const bid = b.dataset.b, B = (G.map.bases || []).find((x) => x.id === bid), u = G.bases && G.bases.UPGRADES.find((x) => x.id === v), d = G.save.data;
        d.baseUps = d.baseUps || {}; const have = d.baseUps[bid] || (d.baseUps[bid] = []);
        if (!B || !u || have.includes(v) || !(d.bases || []).includes(bid) || !this.estateConfirm('u:' + bid + v)) break;
        if (!G.save.spend(u.price)) { G.ui.toast(`You need ${fmtMoney(u.price)}`); break; }
        have.push(v); G.save.dirty();
        bus.emit('sound', 'cash'); bus.emit('baseUpgrade', bid, v);
        G.ui.toast(`${u.icon} ${u.name} installed at ${B.name}`);
        if (G.qb) G.qb.log(u.price, 'Dark Estates', `${u.name} · ${B.name}`, 'out');
        this.render();
        break;
      }
      case 'ebase': {
        const B = (G.map.bases || []).find((x) => x.id === v), d = G.save.data;
        d.bases = d.bases || [];
        if (!B || d.bases.includes(v) || !this.estateConfirm('b:' + v)) break;
        if (!G.save.spend(B.price)) { G.ui.toast(`You need ${fmtMoney(B.price)}`); break; }
        d.bases.push(v); G.save.dirty();
        bus.emit('sound', 'cash');
        G.ui.toast(`⛁ ${B.name} is yours. Drive onto the round lift`);
        G.minimap.setRoute(B.x, B.z, B.name, true);
        this.render();
        break;
      }
      case 'ewh': {
        const w = G.map.pois.find((x) => x.type === 'warehouse' && x.id === v), d = G.save.data;
        d.warehouses = d.warehouses || [];
        if (!w || d.warehouses.includes(v) || !this.estateConfirm('w:' + v)) break;
        if (!G.save.spend(w.price)) { G.ui.toast(`You need ${fmtMoney(w.price)}`); break; }
        d.warehouses.push(v); G.save.dirty();
        bus.emit('sound', 'cash');
        G.ui.toast(`📦 ${w.name} is yours. Plan heists at the board inside`);
        G.minimap.setRoute(w.walkDoor[0], w.walkDoor[1], w.name, true);
        this.render();
        break;
      }
      case 'ehangar': {
        const h = AIRPORT.hangars.find((x) => x.id === v), d = G.save.data;
        d.hangars = d.hangars || [];
        if (!h || d.hangars.includes(v) || !this.estateConfirm('h:' + v)) break;
        if (!G.save.spend(h.price)) { G.ui.toast(`You need ${fmtMoney(h.price)}`); this.render(); break; }
        d.hangars.push(v); G.save.dirty();
        G.ui.bigText('HANGAR BOUGHT', '#7fd4ff', h.name);
        bus.emit('sound', 'cash'); bus.emit('hangarBought', v);
        this.render();
        break;
      }
      case 'zexpress': if (!this.zxArm) { this.zxArm = true; this.render(); setTimeout(() => { if (this.zxArm) { this.zxArm = false; if (this.app === 'zama') this.render(); } }, 3500); } else { this.zxArm = false; G.drones.buyExpress(); this.render(); } break;
      case 'buy': { const s = ZSHOPS.find((x) => x.id === b.dataset.s); const it = s.items.find((x) => x.id === v); const o = G.drones.order(s, it); if (o) { this.trackOrder = o; this.go('track'); } break; }
      case 'deliver': { const rec = G.save.data.garage.find((r) => r.id === +v); const o = rec && G.drones.orderCar(rec); if (o) { this.trackOrder = o; this.go('track'); } break; }
      case 'zheli': {
        if (v === 'moray') { const l = G.moray.callHeli(); if (l && l[0]) G.ui.toast('⚓ Ruiz: "' + l[0] + '"', 4200); }
        else { const k = v.lastIndexOf(':'); G.bases.deliverHeli(v.slice(0, k), +v.slice(k + 1)); }
        this.render(); break;
      }
      case 'zsell': { // two taps: arm, then sell
        if (this.sellArm !== v) { this.sellArm = v; this.render(); break; }
        this.sellArm = null;
        const k = v.lastIndexOf(':'), B = G.bases.byId(v.slice(0, k)), rec = B && G.bases.myPlanes(B)[+v.slice(k + 1)];
        if (rec) G.bases.sellRec(B, rec);
        this.render(); break;
      }
      case 'ryreq': { const err = G.ryder.request(G.ryder.list[+v]); if (err) G.ui.toast('🚗 ' + err, 3200); this.render(); break; }
      case 'rycancel': G.ryder.cancel(); this.render(); break;
      case 'gcol': this.gcol = v; this.render(); break;
      case 'gcreate': { const nm = this.screen.querySelector('#gname').value.trim(); if (!nm) { G.ui.toast('Name your gang'); break; } G.net.gangCreate(nm, this.gcol || GANG_COLORS[0]); break; }
      case 'ginvite': G.net.gangInvite(v); G.ui.toast('Invite sent'); break;
      case 'gaccept': G.net.gangAccept(v); break;
      case 'gdecline': G.net.gangDecline(v); this.render(); break;
      case 'gleave': G.net.gangLeave(); break;
      case 'host': G.netStart({ mode: 'host' }); break;
      case 'join': { const code = this.screen.querySelector('#joincode').value.trim().toUpperCase(); if (code) G.netStart({ mode: 'join', code }); break; }
      case 'joinserver': { const url = this.screen.querySelector('#serverurl').value.trim(); if (url) { G.save.data.settings.server = url; G.save.dirty(); G.netStart({ mode: 'server', url }); } break; }
      case 'leave': G.net.leave(); this.render(); break;
      case 'help': this.toggle(false); G.ui.openHelp(); break;
      case 'pause': this.toggle(false); G.ui.openPause(); break;
      case 'ftaccept': G.facetime.accept(); break;
      case 'ftdecline': G.facetime.decline(); break;
      case 'ftend': G.facetime.hangup(); break;
      case 'ftnext': G.facetime.skipLine(); break;
    }
  }
}
