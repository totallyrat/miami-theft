// A guide that walks along with you: a card that says what to do, the button for it (or the thing in the world), a
// marker on the ground and a route. Every step watches for the thing to really happen, so nothing is faked. It can be
// skipped at any time, steps aside while something else is going on, and picks up where you left it. The first ten
// minutes (tutorial.js) and Qubebe's story after it (newintown.js) are both one of these.
//  * a step: { id, text(), foot(), hint() -> selectors that glow, press() -> a thing in the world that glows (worldtap.js),
//    tip() -> [selector, text]: a label with an arrow, right above the thing to press,
//    at() -> { x, z, r, y } the marker, route: a name or true, start(), done(), back() -> an id to go back to }
import { G, bus } from './game.js';
import { makeMarker } from './marker.js';

export const touch = () => G.isTouch && !G.pad.on;
const PADKEY = { W: 'ls', A: 'ls', S: 'ls', D: 'ls', 'Hold right click': 'L2', Click: 'R2', Z: 'o' }; // (what isn't in here pad.js knows)
export const key = (...k) => (G.pad.on ? `<span class="keys">${[...new Set(k.map((x) => (/^\d$/.test(x) ? 'R1' : PADKEY[x] || x)))].map((x) => `<kbd>${G.pad.key(x)}</kbd>`).join('')}</span>` : `<span class="keys">${k.map((x) => `<kbd>${x}</kbd>`).join('')}</span>`);
// on a touch screen the toolbar is folded up to what you're holding (ui.js): you have to tap that to see the rest. What to say
// about it, and what to point at, when a step wants you to take something out
export const bar = {
  open: () => G.ui.el.inv.classList.contains('open'),
  held: () => (G.ui.slots.find((s) => s.id === G.player.equipped) || G.ui.slots[0]).label,
  slot: (id) => `#invbar .slot[data-i="${G.ui.slots.findIndex((s) => s.id === id)}"]`,
  text: (what) => (bar.open() ? `Now tap ${what}` : `Tap “${bar.held()}” at the bottom. That opens your toolbar`),
  tip: (id) => (bar.open() ? [bar.slot(id), 'Tap to take it out'] : ['#invbar .sel', 'Tap here to open your toolbar']),
};
export const PHONE = () => (touch() ? '.qbar [data-q=phone]' : '#phone');

export class Steps {
  // kick: the small line on the card, saveAs: where the step is kept in the save, skip: what the button says
  constructor(scene, { kick, saveAs, skip, low, high }) {
    this.kick = kick; this.saveAs = saveAs; this.skipText = skip;
    this.i = -1; this.t = 0; this.hints = []; this._key = null; this.steps = [];
    this.mark = makeMarker(scene, low, high);
  }
  get on() { return this.i >= 0; }
  get id() { return this.on ? this.steps[this.i].id : null; }
  at(id) { return this.steps.findIndex((s) => s.id === id); }
  begin(i) { this.i = Math.max(0, Math.min(this.steps.length - 1, i | 0)); this.enter(); G.save.data[this.saveAs] = this.i; G.save.dirty(); }
  enter() { const s = this.steps[this.i]; this.t = 0; this._key = null; this.routed = null; if (s.start) s.start(); }
  go(i) {
    if (this.steps[this.i].route) G.minimap.clearRoute();
    if (i >= this.steps.length) { this.finish(true); return; }
    this.i = i; G.save.data[this.saveAs] = i; G.save.dirty(); bus.emit('sound', 'ping'); this.enter();
  }
  // the label with the arrow
  point(p) {
    let e = this.tipEl; const to = p && document.querySelector(p[0]), r = to && to.getBoundingClientRect();
    if (!r || !r.width) { if (e) e.style.display = 'none'; return; }
    if (!e) { e = this.tipEl = document.createElement('div'); e.className = 'tut-tip'; e.innerHTML = '<b></b><i></i>'; document.getElementById('hud').appendChild(e); }
    if (e.firstChild.textContent !== p[1]) e.firstChild.textContent = p[1];
    e.style.display = 'block'; const w = e.offsetWidth, mid = r.left + r.width / 2, x = Math.max(8, Math.min(innerWidth - w - 8, mid - w / 2));
    e.style.left = x + 'px'; e.style.top = r.top + 'px'; e.style.setProperty('--ax', mid - x + 'px');
  }
  release() { this.point(null); this.mark.visible = false; for (const e of this.hints) e.classList.remove('tut-hint'); this.hints = []; if (this._key !== null) { G.ui.card(null); this._key = null; } }
  finish(done) {
    if (!this.on) return;
    if (this.steps[this.i].route) G.minimap.clearRoute();
    this.release(); this.i = -1; delete G.save.data[this.saveAs]; G.save.dirty(); this.ended(done);
  }
  skip() { this.finish(false); }
  ended() { /* what comes after it */ }
  titleOf(id) { return this.titles[id] || ''; }
  // somebody called, a mission or a heist is on: step aside until it's over
  busy() { return G.missions.active || (G.coop && G.coop.lead) || (G.heists && (G.heists.job || G.heists.host || G.heists.member)) || (G.cutscene && G.cutscene.active) || (G.facetime && G.facetime.active) || (G.scenes && G.scenes.running); }
  each() { /* every frame, busy or not */ }

  update(dt) {
    if (!this.on) return;
    const P = G.player; this.each(dt); if (!this.on) return;
    if (this.busy() || P.state !== 'alive') { if (this._key !== null) this.release(); this.mark.visible = false; return; }
    this.t += dt;
    const s = this.steps[this.i];
    if (this.t > 0.6 && s.done()) { this.go(this.i + 1); return; }
    const b = s.back && this.t > 1 && s.back();
    if (b) { this.go(this.at(b)); return; }
    const text = s.text(), foot = (s.foot ? s.foot() : '') + `<button>${this.skipText}</button>`, k = text + foot;
    if (k !== this._key) { this._key = k; G.ui.card({ kick: this.kick, title: this.titleOf(s.id), text, step: this.i, of: this.steps.length, foot, onFoot: () => this.skip() }); }
    const at = s.at && s.at();
    this.mark.visible = !!at && !P.interior;
    if (this.mark.visible) { const r = at.r * (1 + Math.sin(G.t * 4) * 0.08); this.mark.position.set(at.x, at.y !== undefined ? at.y : Math.max(0, G.map.groundY(at.x, at.z)) + 0.05, at.z); this.mark.scale.set(r, 1, r); }
    if (s.route && at) { const rk = at.x + ':' + at.z; if (this.routed !== rk) { this.routed = rk; G.minimap.setRoute(at.x, at.z, typeof s.route === 'function' ? s.route() : ''); } }
    // the thing to press glows
    if ((this.hT = (this.hT || 0) - dt) <= 0) {
      this.hT = 0.25;
      const want = s.hint ? s.hint().map((q) => document.querySelector(q)).filter(Boolean) : [];
      for (const e of this.hints) if (!want.includes(e)) e.classList.remove('tut-hint');
      for (const e of want) e.classList.add('tut-hint');
      this.hints = want; this.point(s.tip && s.tip());
    }
  }
}
