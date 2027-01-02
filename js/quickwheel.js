// The quick wheel, for controllers: hold L1 and your medkits, armor, food and headwear come up in the middle of the screen.
// The right stick (or the D-pad) points at one and letting go of L1 uses it. ✕ uses it and leaves the wheel open, ○ closes
// it without touching anything, R1 goes through your headwear, □ opens the attachments of the gun in your hand. You keep walking, driving and aiming meanwhile, and
// playing alone the world slows down. pad.js decides when it opens.
import { G, bus, clamp, angDiff } from './game.js';
import { ico } from './icons.js';
import { fillPics } from './goods.js';
import { hatOf } from './hats.js';
import { owned, wear } from './clothes.js';

const SLOW = 0.25, Q = Math.PI / 2;
const ITEMS = [ // from the top, clockwise
  { id: 'medkit', name: 'Medkit', icon: 'medkit', pic: 'medkit' }, { id: 'armor', name: 'Body armor', icon: 'armor', pic: 'armor' },
  { id: 'snack', name: 'Food', icon: 'snack', pic: 'sandwich' }, { id: 'hat', name: 'Headwear', icon: 'cap', pic: '' },
];
const part = (i) => { const g = 0.03, a0 = (i - 0.5) * Q + g, a1 = (i + 0.5) * Q - g, p = (r, a) => `${(200 + Math.sin(a) * r).toFixed(1)} ${(200 - Math.cos(a) * r).toFixed(1)}`; return `<path data-n="${i}" d="M${p(98, a0 + 0.028)}L${p(190, a0)}A190 190 0 0 1 ${p(190, a1)}L${p(98, a1 - 0.028)}A98 98 0 0 0 ${p(98, a0 + 0.028)}z"/>`; };

export class QuickWheel {
  constructor() { this.on = false; this.at = -1; this.used = false; this.slow = false; this.hat = null; this.el = null; }
  build() {
    const el = this.el = document.createElement('div'); el.id = 'qwheel';
    el.innerHTML = `<div class="qw-r"><svg viewBox="0 0 400 400" aria-hidden="true"><defs><linearGradient id="qwg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff3f9e"/><stop offset=".55" stop-color="#b93bea"/><stop offset="1" stop-color="#7d42ff"/></linearGradient></defs>${ITEMS.map((s, i) => part(i)).join('')}</svg>${ITEMS.map((s, i) => `<div class="qw-i" style="left:${50 + Math.round(Math.sin(i * Q) * 36)}%;top:${50 - Math.round(Math.cos(i * Q) * 36)}%"><span><img alt="">${ico(s.icon)}</span><b></b></div>`).join('')}
      <div class="qw-c"><b></b><small></small><i class="hp"><u></u></i><i class="ar"><u></u></i></div></div><p></p>`;
    document.body.appendChild(el); this.parts = [...el.querySelectorAll('path')]; this.cells = [...el.querySelectorAll('.qw-i')];
  }
  // how many you have, what it would do for you now, and whether you can
  look(i) {
    const inv = G.save.data.inv, P = G.player, c = P.char, full = c.health >= P.maxHealth(), id = ITEMS[i].id;
    if (id === 'medkit') return { n: inv.medkits || 0, name: 'Medkit', sub: !inv.medkits ? 'None left. Zamazama delivers' : full ? 'Your health is full' : '+90 health', ok: inv.medkits > 0 && !full };
    if (id === 'armor') return { n: inv.armor || 0, name: 'Body armor', sub: !inv.armor ? 'None left. Zamazama delivers' : c.armor >= 100 ? 'Your armor is full' : 'Takes 70% of the damage', ok: inv.armor > 0 && c.armor < 100 };
    if (id === 'snack') return { n: inv.snacks || 0, name: 'Food', sub: !inv.snacks ? 'None left. Any store sells some' : full ? 'You\'re not hungry' : '+20 health', ok: inv.snacks > 0 && !full };
    const l = owned(), h = this.hat && hatOf(this.hat), on = h && G.save.data.look.hat === this.hat, no = (G.heists && G.heists.job && G.heists.job.disguised) || c.wear, cops = G.police && G.police.stars && G.police.searching;
    return { n: l.length, name: h ? h.name : 'Headwear', sub: !l.length ? 'None yet. Clothing stores sell it' : no ? 'Not in this outfit' : on ? 'Take it off' : cops ? 'Put it on, they won\'t know you' : 'Put it on', ok: !!h && !no, tag: on ? 'On' : l.length ? 'Off' : '0' };
  }
  open() {
    const P = G.player; if (this.on || !P || P.state !== 'alive') return; if (!this.el) this.build();
    const l = owned(), last = G.save.data.inv.lastHat; this.hat = G.save.data.look.hat || (l.includes(last) ? last : l[0]) || null; this.on = true; this.at = -1; this.used = false;
    if (!(G.net && G.net.connected) && (G.timeScale || 1) === 1) { G.timeScale = SLOW; this.slow = true; }
    this.draw(); this.el.classList.add('on'); document.body.classList.add('qwon'); bus.emit('sound', 'ui'); G.pad.shake(0, 0.45, 0.04);
  }
  close(use) {
    if (!this.on) return; if (use && this.at >= 0 && !this.used) this.use();
    this.on = false; this.el.classList.remove('on'); document.body.classList.remove('qwon'); if (this.slow && G.timeScale === SLOW) G.timeScale = 1; this.slow = false;
  }
  // every frame while it's open. R: the right stick, hit(k): that button just went down. True: close it, nothing used
  step(R, hit) {
    let n = this.at; if (R[2] > 0.5) { const a = Math.atan2(R[0], -R[1]); if (n < 0 || Math.abs(angDiff(a, n * Q)) > 0.92) n = (Math.round(a / Q) + 4) % 4; }
    ['up', 'right', 'down', 'left'].forEach((k, i) => { if (hit(k)) n = i; });
    if (n !== this.at) { this.at = n; this.used = false; this.draw(); bus.emit('sound', 'click'); G.pad.shake(0, 0.5, 0.03); }
    const l = owned(); if (hit('R1') && n === 3 && l.length > 1) { this.hat = l[(l.indexOf(this.hat) + 1) % l.length]; this.used = false; this.draw(); bus.emit('sound', 'click'); G.pad.shake(0, 0.4, 0.03); }
    if (hit('s') && G.attach.gun) { G.attach.show(); return true; } // (what's on your gun: attach.js)
    if (hit('x') && n >= 0) this.use(); return hit('o');
  }
  use() {
    const s = this.look(this.at), P = G.player, id = ITEMS[this.at].id; this.used = true;
    if (!s.ok) { G.pad.shake(0, 0.6, 0.04); G.pad.shake(0, 0.6, 0.04, 0.09); bus.emit('sound', 'click'); return; }
    if (id === 'medkit') P.useMedkit(); else if (id === 'armor') P.useArmor(); else if (id === 'snack') P.useSnack(); else wear(this.hat, true);
    G.pad.shake(0.35, 0.6, 0.14); this.draw();
  }
  draw() {
    const P = G.player, c = P.char, mid = this.el.querySelector('.qw-c'), at = this.at, chip = (k) => G.pad.chip(k), sel = at >= 0 ? this.look(at) : null;
    ITEMS.forEach((s, i) => { const q = this.look(i), d = this.cells[i]; d.querySelector('b').textContent = q.tag || q.n; d.classList.toggle('no', !q.n); d.classList.toggle('at', i === at); this.parts[i].classList.toggle('at', i === at); const k = s.pic || (this.hat ? 'hat:' + this.hat : ''), im = d.querySelector('img'); if (im.dataset.pic !== k) { im.classList.remove('in'); im.removeAttribute('src'); if (k) im.dataset.pic = k; else delete im.dataset.pic; } });
    fillPics(this.el); mid.querySelector('b').textContent = sel ? sel.name : 'Quick wheel'; mid.querySelector('small').textContent = sel ? sel.sub : 'Point with the right stick'; mid.classList.toggle('no', !!sel && !sel.ok);
    const [h, a] = mid.querySelectorAll('u'); h.style.width = clamp(c.health / P.maxHealth() * 100, 0, 100) + '%'; a.style.width = clamp(c.armor, 0, 100) + '%';
    this.el.querySelector('p').innerHTML = `<span>${chip('L1')}Let go to use it</span><span>${chip('x')}Use, keep this open</span>${at === 3 && owned().length > 1 ? `<span>${chip('R1')}Next one</span>` : ''}${G.attach.gun ? `<span>${chip('s')}Attachments</span>` : ''}<span>${chip('o')}Close</span>`;
  }
}
