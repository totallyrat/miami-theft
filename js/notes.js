// What the game tells you while you play, in two places:
//  * from the phone (a message, or one of its apps): a rounded card that slides out of the phone. Tap it, or take the phone
//    out while it's showing, and the phone opens right there
//  * everything else: a box next to the map, in the same dusk gradient as the job card
// G.ui.toast(text, ms) makes a box, G.ui.toast(text, ms, 'race') a card from that app, G.phone.message(...) a message.
import { G, escapeHtml, noKeys } from './game.js';
import { ico } from './icons.js';
import { APPS, PI, face } from './phoneui.js';

const E = escapeHtml, $ = (id) => document.getElementById(id);
const REDUCED = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
// the texts start with an emoji: it picks the icon, and the box shows that instead
let KIND = null;
const kinds = () => KIND || (KIND = [['🚁✈🛩🛫', PI.plane], ['🚗🚘🚙🚚🅿🔑🏍', ico('car')], ['⚓🚤🌊🏝🐟', PI.anchor], ['💰💎💼💸💾', ico('cash')], ['🚨🚔🚧📻🧾', ico('siren')], ['🔫', ico('pistol')], ['🏆🏁⏱⛳❌🎖', ico('flag')],
  ['🌐⚡🎧', ico('online')], ['💪👊🏃', ico('fist')], ['🚪🔓🔒🪪🗂', ico('lock')], ['📍🗼🚇', ico('pin')], ['🏠🏢🏛🛗⛁🔩🕳', ico('door')], ['🩹❤🥪🌮☕😴💀', ico('medkit')], ['🪖🦺', ico('armor')], ['💻📹🛰🔌🔋🤖💥🔥❄', ico('bolt')],
  ['📦🛒🛍📒🎨🔧', ico('book')], ['🤫👻🕶', ico('eye')], ['⭐🎉✔', ico('star')], ['🛎💬🐕🧑🦹🤝', ico('chat')]]);
const LEAD = /^(?:[\p{Extended_Pictographic}\u{1F3FB}-\u{1F3FF}\u200D\uFE0F\u26C1\u2714\u25B6]+)\s*/u;
const iconOf = (t) => { const c = String.fromCodePoint(t.codePointAt(0)); for (const [set, svg] of kinds()) if (set.includes(c)) return svg || ''; return ''; };
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export const plainNote = (t) => cap(String(t || '').replace(LEAD, ''));

// "Pixel: the door is open" → a small line on top and the text; "Nico went down · 2 lives left" → the text and a small line under it
function split(t) {
  let m = /^([^:"“·]{2,30}): (.+)$/su.exec(t);
  if (m && !/\d$/.test(m[1])) return { kick: m[1], text: cap(m[2].replace(/^"(.*)"$/s, '$1')) };
  m = /^([^·]{2,60}) · (.+)$/su.exec(t);
  return m ? { text: m[1], sub: cap(m[2]) } : { text: t };
}

export class Notes {
  constructor() {
    this.box = $('notes'); this.live = [];
    this.card = null; this.waiting = [];
    this.placeT = 0;
  }
  // ------------------------------------------------------------ next to the map
  note(raw, ms, sub) {
    const s = noKeys(String(raw)), icon = iconOf(s), p = split(plainNote(s)); if (sub) p.sub = sub;
    // a countdown, or the same thing again: the box that's up changes instead of a second one appearing
    const key = (p.kick || '') + p.text.replace(/[\d.,:%$]+/g, '#'), old = this.live.find((n) => n.key === key), html = `${icon ? `<em>${icon}</em>` : ''}<div>${p.kick ? `<small class="nt-k">${E(p.kick)}</small>` : ''}<p>${E(p.text)}</p>${p.sub ? `<small class="nt-s">${E(p.sub)}</small>` : ''}</div>`;
    const life = Math.max(1200, Math.min(9000, ms || 3200));
    if (old) { if (old.html !== html) { old.el.innerHTML = old.html = html; } clearTimeout(old.tm); old.tm = setTimeout(() => this.drop(old), life); return; }
    const el = document.createElement('div'); el.className = 'note'; el.innerHTML = html;
    const n = { el, key, html, tm: 0 };
    this.live.unshift(n); this.place(); this.box.prepend(el);
    if (el.animate && !REDUCED) el.animate([{ transform: 'translateX(-26px)', opacity: 0, clipPath: 'inset(0 100% 0 0)' }, { transform: 'none', opacity: 1, clipPath: 'inset(0 0 0 0)' }], { duration: 380, easing: 'cubic-bezier(0.2, 0.8, 0.25, 1)' });
    n.tm = setTimeout(() => this.drop(n), life);
    while (this.live.length > 3) this.drop(this.live[this.live.length - 1]);
  }
  drop(n) {
    const i = this.live.indexOf(n); if (i < 0) return;
    this.live.splice(i, 1); clearTimeout(n.tm);
    const el = n.el, gone = () => el.remove();
    if (!el.animate || REDUCED) return gone();
    const h = el.offsetHeight;
    el.animate([{ opacity: 1, transform: 'none', marginBottom: 0 }, { opacity: 0, transform: 'translateX(-18px)', marginBottom: 0, offset: 0.6 }, { opacity: 0, transform: 'translateX(-18px)', marginBottom: `${-h - 6}px` }], { duration: 340, easing: 'ease-in', fill: 'forwards' }).onfinish = gone;
    setTimeout(gone, 600);
  }
  // a small screen keeps the job card next to the map as well: the boxes go under whatever is already there
  place() {
    const b = this.box; b.style.marginTop = '0px';
    const r = b.getBoundingClientRect(); let y = r.top;
    const all = [...document.querySelectorAll('#mission.on, #heisthud, #isleHud, #vanHud, #bunkerHud, #eotrHud, #estHud, #metroHud, #dronehud')].map((e) => (e.offsetParent !== null || e.id === 'mission' ? e.getBoundingClientRect() : null)).filter((q) => q && q.height > 4 && q.left < r.right - 6 && q.right > r.left + 6).sort((a, c) => a.top - c.top);
    for (const q of all) if (q.top < y + 46 && q.bottom > y - 4) y = q.bottom + 8;
    b.style.marginTop = `${Math.round(y - r.top)}px`;
  }
  // ------------------------------------------------------------ from the phone
  // o: { app: 'race' } or { th: a message thread }, title, text, ms
  push(o) {
    const P = G.phone, A = o.app && APPS.find((a) => a.id === o.app);
    o = Object.assign({}, o, { text: plainNote(noKeys(o.text)), title: o.title || (o.th ? o.th.name : A ? A.name : 'Phone') });
    o.pic = o.th ? face(o.th) : A ? `<span class="ai" style="background:${A.bg}">${A.icon}</span>` : `<span class="ai" style="background:#5b5566">${PI.info}</span>`;
    if (P.open) { P.banner(o); return; }
    this.show(o);
    P.buzz();
  }
  show(o) {
    const old = this.card; if (old) { clearTimeout(old.tm); old.el.remove(); }
    const el = document.createElement('button'); el.id = 'pnote';
    el.innerHTML = `${o.pic}<span class="pb-t"><b>${E(o.title)}</b><small>${E(o.text.length > 130 ? o.text.slice(0, 130) + '…' : o.text)}</small></span><i class="pn-w">now</i>`;
    const c = this.card = { el, o, tm: 0 };
    const tap = (e) => { e.preventDefault(); e.stopPropagation(); this.openCard(); };
    el.addEventListener('click', tap); el.addEventListener('touchstart', tap, { passive: false });
    document.body.appendChild(el);
    if (el.animate && !REDUCED) el.animate([{ transform: 'translateY(70px) scale(0.55)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 460, easing: 'cubic-bezier(0.2, 1.2, 0.35, 1)' });
    c.tm = setTimeout(() => this.hideCard(c), o.ms || 4600);
  }
  hideCard(c) {
    if (!c || this.card !== c) return;
    this.card = null; clearTimeout(c.tm);
    if (!c.el.animate || REDUCED) { c.el.remove(); return; }
    c.el.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(60px) scale(0.6)', opacity: 0 }], { duration: 260, easing: 'ease-in', fill: 'forwards' }).onfinish = () => c.el.remove();
    setTimeout(() => c.el.remove(), 500);
  }
  openCard() {
    const c = this.card; if (!c || (G.ui && G.ui.dialogOpen) || (G.player && G.player.limited)) return;
    G.phone.toggle(true);
  }
  // the phone came out while a card was up: it opens on that. Returns true if it did
  take() {
    const c = this.card; if (!c) return false;
    const { o } = c; this.card = null; clearTimeout(c.tm); c.el.remove();
    const P = G.phone; if (P.app === 'welcome' || P.app === 'facetime') return false;
    if (o.th) { P.ret = null; P.app = 'thread'; P.thread = o.th.id; return true; }
    if (o.app && o.app !== 'mp' && o.app !== 'map') { P.app = o.app; if (o.app === 'missions' || o.app === 'race') P.thread = null; return true; }
    return false;
  }
  update(dt) {
    if (!this.live.length || (this.placeT -= dt) > 0) return;
    this.placeT = 0.3; this.place();
  }
}
