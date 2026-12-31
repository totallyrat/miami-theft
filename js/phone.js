// The phone: the main UI. It slides up from the bottom-left corner. This file is the phone itself: opening, moving between
// apps, messages and calls, and what every tap does. The screens are in phoneapps.js, the shared pieces in phoneui.js.
import { G, bus, fmtMoney, escapeHtml, dist } from './game.js';
import { CONTACTS, MISSIONS } from './missions.js';
import { ZSHOPS } from './drones.js';
import { fillPics } from './goods.js';
import { VEH } from './vehicles.js';
import { bindGfx } from './gfx.js';
import { checkName, isRude } from './names.js';
import { AIRPORT, PORT } from './map.js';
import { COURSES } from './airrace.js';
import { PI, face } from './phoneui.js';
import { SCREENS, RKIND, GANG_COLORS, hhmm } from './phoneapps.js';
import { openPrivacy } from './privacy.js';

// the small title in the top bar (it fades in once the page's big title has scrolled away)
const TITLES = { concierge: 'Concierge', phone: 'Phone', pcard: '', missions: 'Jobs', messages: 'Messages', gangs: 'Gangs', zama: 'Zamazama', zcar: 'Your cars', track: 'Orders', cart: 'Cart', ryder: 'Ryder', stats: 'QuickBuck', club: 'After Dark', dark: 'Dark Estates', settings: 'Settings', homes: 'Estates', vinfo: 'Vehicle Info', race: 'Race', racep: 'Plane Races', raceg: 'Race group', newgroup: 'New group', ginfo: 'Group info', weather: '' };
const ALWAYS = new Set(['concierge', 'stats', 'ryder', 'zama', 'vinfo', 'newgroup']); // pages without a big title of their own
// where the back arrow goes
const BACK = { pcard: 'phone', thread: 'messages', newgroup: 'messages', ginfo: 'thread', racek: 'race', raceg: 'race', racep: 'race', track: 'zama', cart: 'zama' };
// the home-screen app a page belongs to (where it zooms out of / back into)
const rootApp = (a) => { for (let i = 0; i < 6 && BACK[a]; i++) a = BACK[a]; return a; };
const REDUCED = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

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
    this.screen.addEventListener('click', (e) => { this._tapping = true; try { this.onClick(e); } finally { this._tapping = false; } }); // (what a tap has to say shows on the phone)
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
    this.screen.addEventListener('touchstart', (e) => { e.stopPropagation(); this.finger = true; }, { passive: true });
    for (const n of ['touchend', 'touchcancel']) addEventListener(n, (e) => { if (!e.touches.length) this.finger = false; });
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
    bus.on('money', () => this.open && (this.app === 'stats' || this.app === 'home') && this.renderLive());
    bus.on('portrait', () => { clearTimeout(this._phT); this._phT = setTimeout(() => { if (this.open && !this._ghost && this.app !== 'facetime') this.refresh(); }, 180); });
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
    document.body.classList.toggle('phone-open', this.open);
    if (this.open) { G.input.unlock(); G.ui.notes.take(); if (this.app === 'zama') this.zIntro = 1; this.endNav(); this.render(); this.wake(); bus.emit('sound', 'ui'); }
    else { G.input.blockKeys = false; document.body.classList.remove('vcall'); }
    if (G.player) G.player.char.phoneOut = this.open;
    G.ui.buildInv();
  }
  // straight to a page (the interactions menu), with the part it's about in view
  openAt(app, sel) {
    G.ui.notes.hideCard(G.ui.notes.card); this.ret = null; this.app = app;
    if (this.open) this.render(); else this.toggle(true);
    const el = sel && this.screen.querySelector(sel);
    if (el) setTimeout(() => { el.scrollIntoView({ block: 'center' }); if (el.tagName === 'INPUT') el.focus({ preventScroll: true }); }, 420);
  }
  go(app, extra, how) {
    if (app === 'map' || app === 'mp') { this.app = 'home'; this.toggle(false); G.minimap.openFull(app === 'mp' ? 'online' : 'map'); return; } // both live in the map menu
    const from = this.app;
    if (app === 'zama' && from !== 'zama') this.zIntro = 1;
    const kind = how || this.navKind(from, app, extra);
    const snap = kind && this.open && !REDUCED ? this.snapshot(kind, from, app) : null;
    this.app = app; if (extra !== undefined) this.thread = extra; if (app !== from) this.hbMsg = this.cgMsg = null;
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
    for (const el of this.screen.querySelectorAll('.wg, .wstrip')) el.animate([{ transform: 'translateY(-14px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 420, delay: 40, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)', fill: 'backwards' });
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
  banner({ th, app, title, text: preview, pic }) {
    const frame = this.root.querySelector('.frame');
    const old = frame.querySelector('.pban'); if (old) old.remove();
    const b = document.createElement('button');
    b.className = 'pban';
    b.innerHTML = `${pic}<span class="pb-t"><b>${escapeHtml(title)}</b><small>${escapeHtml(preview.length > 110 ? preview.slice(0, 110) + '…' : preview)}</small></span><em>now</em>`;
    b.addEventListener('click', () => { b.remove(); this.ret = null; if (th) this.go('thread', th.id); else if (app && app !== this.app && app !== 'mp') this.go(app); });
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
    G.ui.toast(`📇 ${C.name} added to your contacts`, 2600, 'phone');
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
  message(threadId, text, link, from) {
    if (CONTACTS[threadId]) this.know(threadId);
    const th = this.threads[threadId] || this.ensureThread(threadId, from || threadId, '👤', '#888');
    th.msgs.push({ from: from || 'them', text, link, t: Date.now() });
    if (th.msgs.length > 60) th.msgs.shift();
    th.last = Date.now();
    this.notify(th, text, 1);
  }
  buzz() { this.root.classList.add('ring'); clearTimeout(this._buzzT); this._buzzT = setTimeout(() => this.root.classList.remove('ring'), 900); }
  rootApp() { return rootApp(this.app) === 'home' ? 'settings' : rootApp(this.app); }
  // something new landed in a thread (already added): unread dot, notification, the phone buzzes
  notify(th, preview, n = 1) {
    const viewing = this.open && this.app === 'thread' && this.thread === th.id;
    if (!viewing) {
      th.unread += n;
      if (!(this.open && this.app === 'facetime')) G.ui.notes.push({ th, text: preview, ms: 5200 });
      bus.emit('sound', 'ping');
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
      const live = this.app === 'zama' || this.app === 'zcar' || this.app === 'cart' ? G.drones.orders.length > 0 : ['home', 'mp', 'track', 'vinfo', 'race', 'racek', 'raceg', 'racep', 'ginfo', 'newgroup', 'weather', 'ryder', 'gangs'].includes(this.app);
      if (live) this.renderLive();
    }
    if (this.app === 'facetime' && G.facetime) G.facetime.updateUI();
  }
  renderLive() { if (this.finger || performance.now() - (this.scrollAt || 0) < 900) { this.tick = 0.3; return; } const a = document.activeElement; if (!this.screen.contains(a) || a === document.body || a.tagName === 'BUTTON') this.render(); }

  // ------------------------------------------------------------ rendering
  render() {
    // keep the scroll position when the same page re-renders (live updates used to jump you back to the top)
    const ob = this.screen.querySelector('.body'), key = this.app + ':' + (this.zshop || '') + ':' + (this.thread || '') + ':' + (this.ptab || '') + (this.etab || '') + (this.dtab || '');
    const keep = {}, slides = [];
    if (ob && this._scrollKey === key) {
      this._scroll = ob.scrollTop; const hw = ob.querySelector('.hwrap'); this._hscroll = hw ? hw.scrollTop : 0;
      for (const el of this.screen.querySelectorAll('input[id]')) if (el.type === 'text' && el.value) keep[el.id] = el.value;
      for (const el of ob.querySelectorAll('.wxr, .cats, .ppl')) slides.push(el.scrollLeft);
    } else this._scroll = this._hscroll = 0;
    this._scrollKey = key;
    this.nav = ''; this.act = '';
    const body = (this['r_' + this.app] || this.r_home).call(this), nav = this.nav, h = G.R.hour, app = this.app;
    const bare = ['home', 'facetime', 'welcome', 'thread'].includes(app), title = app === 'racek' ? RKIND[this.rkind || 'car'].name : TITLES[app] || '';
    const sky = h < 6 || h >= 20.2 ? 'night' : h < 8 || h >= 17 ? 'dusk' : 'day', wx = app === 'weather' && G.weather ? ` wx-${G.weather.type} ${sky}` : '';
    const page = `<div class="island"></div><div class="status"><span>${hhmm(h)}</span><span class="sicons">${G.net && G.net.connected ? '<i class="son"></i>' : ''}<svg viewBox="0 0 18 12" class="sig"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="5" y="5.5" width="3" height="6.5" rx="1"/><rect x="10" y="3" width="3" height="9" rx="1"/><rect x="15" y="0" width="3" height="12" rx="1"/></svg><b>5G</b><svg viewBox="0 0 27 13" class="bat"><rect x=".5" y=".5" width="23" height="12" rx="3.5" fill="none" stroke="currentColor" opacity=".45"/><rect x="2.2" y="2.2" width="${Math.round(8 + 11.6 * (1 - (h % 24) / 48))}" height="8.6" rx="2"/><rect x="24.6" y="4.2" width="1.8" height="4.6" rx=".9" opacity=".45"/></svg></span></div>
      ${bare ? '' : `<div class="appbar"><button class="cb" data-a="back" aria-label="Back">${PI.back}</button><b>${title}</b><span class="act">${this.act}</span></div>`}
      <div class="body">${body}</div>${nav}<button class="homebar" data-a="home" aria-label="Home"></button>`;
    const cls = `screen app-${app}${app === 'home' ? ' w-' + sky : ''}${wx}${nav ? ' nav' : ''}${ALWAYS.has(app) ? ' ttl' : ''}`;
    if (page === this._page && this.screen.className.replace(/ (slidein|scr)\b/g, '') === cls) return; // nothing changed: leave it alone
    this._page = page;
    document.body.classList.toggle('vcall', app === 'facetime' && this.open);
    this.screen.className = cls;
    this.screen.innerHTML = page; fillPics(this.screen);
    for (const id in keep) { const el = this.screen.querySelector('#' + id); if (el && !el.value) el.value = keep[id]; }
    for (const inp of this.screen.querySelectorAll('input[type=text],input:not([type]),textarea')) {
      inp.addEventListener('focus', () => (G.input.blockKeys = true));
      inp.addEventListener('blur', () => (G.input.blockKeys = false));
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); const b = this.screen.querySelector('[data-a=send],[data-a=welcome],[data-a=rename],[data-a=ngcreate],[data-a=rgcreate],[data-a=qbsend],[data-a=gcreate]'); if (b) b.click(); } e.stopPropagation(); });
    }
    const msgs = this.screen.querySelector('.msgs');
    if (msgs) msgs.scrollTop = msgs.scrollHeight;
    if (app === 'thread' && this.threads[this.thread]) this.popBubbles(this.threads[this.thread]);
    if (app === 'home') this.popBadges();
    if (app === 'settings') bindGfx(this.screen);
    const nb = this.screen.querySelector('.body');
    if (!nb) return;
    [...nb.querySelectorAll('.wxr, .cats, .ppl')].forEach((el, i) => { if (slides[i]) el.scrollLeft = slides[i]; });
    const past = () => this.screen.classList.toggle('scr', nb.scrollTop > 34);
    nb.addEventListener('scroll', past, { passive: true });
    if (this._scroll) { nb.scrollTop = this._scroll; past(); }
    const hw = nb.querySelector('.hwrap'); if (hw) { if (this._hscroll) hw.scrollTop = this._hscroll; hw.addEventListener('scroll', () => { this.scrollAt = performance.now(); }, { passive: true }); }
  }

  // big purchases need a second tap
  estateConfirm(key) {
    if (this.econfirm === key) { this.econfirm = null; clearTimeout(this.econfirmT); return true; }
    this.econfirm = key; clearTimeout(this.econfirmT);
    this.econfirmT = setTimeout(() => { this.econfirm = null; if (this.open && (this.app === 'homes' || this.app === 'dark')) this.render(); }, 4000);
    this.render();
    return false;
  }

  // a name that isn't allowed: shake the box and say why, right under it
  nameNo(why) {
    const i = this.screen.querySelector('#wname'); let n = this.screen.querySelector('.wno');
    if (!n && i) { n = document.createElement('p'); n.className = 'wno'; n.setAttribute('role', 'alert'); i.after(n); }
    if (n) n.textContent = why; else G.ui.toast(why);
    if (i) { i.classList.remove('no'); void i.offsetWidth; i.classList.add('no'); i.focus(); }
  }
  // ------------------------------------------------------------ input
  onInput(e) {
    const inp = e.target.closest('[data-k]');
    if (!inp) return;
    const s = G.save.data.settings, k = inp.dataset.k;
    s[k] = inp.type === 'checkbox' ? inp.checked : inp.type === 'range' ? +inp.value : k === 'fpsCap' ? +inp.value : inp.value;
    G.save.dirty();
    if (k === 'volume' || k === 'music') G.audio.setVolume();
    if (k === 'sens') G.input.sens = s.sens; if (k === 'mini3d') G.minimap.setMini3D(); if (k === 'tsize' || k === 'pedals') G.input.touch.fit();
  }

  onClick(e) {
    const b = e.target.closest('[data-a]');
    if (!b) return;
    const a = b.dataset.a, v = b.dataset.v;
    switch (a) {
      case 'home': if (!(this._swiped && performance.now() - this._swiped < 450)) this.pressHome(); break;
      case 'welcome': {
        const ck = checkName(this.screen.querySelector('#wname').value), nm = ck.name;
        if (!ck.ok) { this.nameNo(ck.why); break; }
        G.save.data.name = nm; this.app = 'home'; G.finishWelcome();
        if (G.net && G.net.connected && G.net.rename) G.net.rename(nm);
        break;
      }
      case 'rename': {
        const ck = checkName(this.screen.querySelector('#pname').value), nm = ck.name;
        if (!ck.ok) { G.ui.toast(ck.why); break; }
        G.save.data.name = nm; G.save.dirty(); G.ui.toast(`👤 You're ${nm} now`);
        if (G.net && G.net.connected && G.net.rename) G.net.rename(nm);
        break;
      }
      case 'reset':
        if (!this.resetArm) { this.resetArm = true; this.render(); setTimeout(() => { this.resetArm = false; }, 4000); break; }
        G.started = false; G.save.reset(); location.reload();
        break;
      case 'back': {
        if (this.app === 'zama' && this.zshop) { this.zshop = null; this.render(); break; }
        const to = this.app === 'thread' && this.ret ? this.ret : BACK[this.app] || 'home'; if (this.app === 'thread') this.ret = null; this.gconfirm = null; this.go(to, undefined, to === 'home' ? 'close' : 'pop'); break; }
      case 'app': if (v === 'studio') { this.toggle(false); G.openStudio(); break; } this.zshop = null; this._from = b; this.go(v); break;
      case 'hb': this.hbMsg = G.marina.bring(v); bus.emit('sound', 'ui'); this.render(); break;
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
      case 'fcall': G.facetime.friends.call(v); break;
      case 'fact': G.facetime.friends.act(v); break;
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
      case 'emansion': { if (G.mansions.owns() || !this.estateConfirm('m:' + v)) break; G.mansions.buy(); this.render(); break; }
      case 'eoffice': { if (!G.offices || !this.estateConfirm('o:' + v)) break; G.offices.buy(v); this.render(); break; }
      case 'eport': { if (!G.port || G.port.owned() || !this.estateConfirm('p:port')) break; if (G.save.data.money < PORT.price) { G.ui.toast(`You need ${fmtMoney(PORT.price)}`); break; } G.port.buy(); this.render(); break; }
      case 'egym': { const h = G.map.homes.find((x) => x.id === b.dataset.h); if (!h || !this.estateConfirm('g:' + h.id)) break; G.homes.buyGym(h); this.render(); break; }
      case 'dtab': this.dtab = v; this.econfirm = null; this.render(); break;
      case 'qbto': this.qbTo = v; this.render(); break;
      case 'adcash': G.cg.bonus(); break;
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
        d.bases.push(v); G.save.dirty(); bus.emit('basesChanged');
        bus.emit('sound', 'cash');
        G.ui.toast(`⛁ ${B.name} is yours. Drive onto the round lift`);
        G.minimap.setRoute(B.x, B.z, B.name, true); G.guides.show('base', v);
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
        G.minimap.setRoute(w.walkDoor[0], w.walkDoor[1], w.name, true); G.guides.show('warehouse', v);
        this.render();
        break;
      }
      case 'enc': { if (!G.clubs.poi(v) || G.clubs.rec(v) || !this.estateConfirm('nc:' + v)) break; G.clubs.buy(v); this.render(); break; }
      case 'ncbuy': this.dtab = 'nc'; this.go('dark'); break;
      case 'nccall': this.toggle(false); G.emperor.call(); break;
      case 'nchome': G.emperor.home(); this.render(); break;
      case 'eafield': { if (!G.airfields || G.airfields.owned(v) || !this.estateConfirm('af:' + v)) break; G.airfields.buy(v); this.render(); break; }
      case 'ehangar': {
        const h = AIRPORT.hangars.find((x) => x.id === v), d = G.save.data;
        d.hangars = d.hangars || [];
        if (!h || d.hangars.includes(v) || !this.estateConfirm('h:' + v)) break;
        if (!G.save.spend(h.price)) { G.ui.toast(`You need ${fmtMoney(h.price)}`); this.render(); break; }
        d.hangars.push(v); G.save.dirty();
        G.ui.bigText('HANGAR BOUGHT', '#7fd4ff', h.name);
        bus.emit('sound', 'cash'); bus.emit('hangarBought', v); G.guides.show('hangar', v);
        this.render();
        break;
      }
      case 'zexpress': if (!this.zxArm) { this.zxArm = true; this.render(); setTimeout(() => { if (this.zxArm) { this.zxArm = false; if (this.app === 'zama') this.render(); } }, 3500); } else { this.zxArm = false; G.drones.buyExpress(); this.render(); } break;
      case 'buy': { const s = ZSHOPS.find((x) => x.id === b.dataset.s); const it = s.items.find((x) => x.id === v); const o = G.drones.order(s, it); if (o) { this.trackOrder = o; this.go('track'); } break; }
      case 'zadd': if (G.drones.cartAdd(v)) this.zBump = 1; this.render(); break;
      case 'zqty': if (G.drones.cartAdd(v, +b.dataset.n)) this.zBump = 1; this.render(); break;
      case 'zempty': G.drones.cartClear(); this.render(); break;
      case 'zcheckout': { const o = G.drones.checkout(); if (o) { this.trackOrder = o; this.go('track'); } else this.render(); break; }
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
      case 'gcreate': { const nm = this.screen.querySelector('#gname').value.trim(); if (!nm) { G.ui.toast('Name your gang'); break; } if (isRude(nm)) { G.ui.toast("That name isn't allowed. Try another one"); break; } G.net.gangCreate(nm, this.gcol || GANG_COLORS[0]); break; }
      case 'ginvite': G.net.gangInvite(v); G.ui.toast('Invite sent'); break;
      case 'gaccept': G.net.gangAccept(v); break;
      case 'gdecline': G.net.gangDecline(v); this.render(); break;
      case 'gleave': G.net.gangLeave(); break;
      case 'help': this.toggle(false); G.ui.openHelp(); break;
      case 'privacy': openPrivacy(); break;
      case 'pause': this.toggle(false); G.ui.openPause(); break;
      case 'ftaccept': G.facetime.accept(); break;
      case 'ftdecline': G.facetime.decline(); break;
      case 'ftend': G.facetime.hangup(); break;
      case 'ftnext': G.facetime.skipLine(); break;
    }
  }
}
Object.assign(Phone.prototype, SCREENS);
