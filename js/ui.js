// HUD, inventory bar, prompts, dialogs, pause menu.
import * as THREE from './three.js';
import { G, bus, fmtMoney, clamp, escapeHtml, noKeys } from './game.js';
import { openShop } from './shopui.js';
import { WEAPONS } from './weapons.js';
import { gunOf, onOf, hasShape } from './attachkit.js';
import { VEH } from './vehicles.js';
import { carSpec, bikeSpec, piClass } from './tuning.js';
import { toggleHat } from './clothes.js';
import { ico } from './icons.js';
import { hasPic, fillPics } from './goods.js';
import { gfxHtml, advHtml, bindGfx } from './gfx.js';
import { CONTACTS } from './missions.js';
import { Notes } from './notes.js';
import { openPrivacy } from './privacy.js';

// the Photo Studio (studio.js) is only fetched when somebody opens it
let opening = false;
export async function openStudio() {
  if (opening) return; opening = true;
  try { if (!G.studio) { const m = await import('./studio.js'); G.studio = new m.Studio(); } G.studio.open(); }
  catch (e) { console.error(e); G.ui.toast('Photo Studio', 'It did not load. Check your connection and try again.'); }
  opening = false;
}
G.openStudio = openStudio;
// the studio asked for the Ultra engine (its own level needs it): once the game is running again, go back in with the same scene
export function resumeStudio() {
  try { if (!sessionStorage.getItem('mt-studio')) return; sessionStorage.removeItem('mt-studio'); } catch (e) { return; }
  let n = 0; const go = async () => { if (++n > 40) return; if (!G.started || G.player.cinematic || G.ui.dialogOpen) { setTimeout(go, 500); return; } await openStudio(); const S = G.studio; if (!S || !S.on) { setTimeout(go, 700); return; } const l = S.store().find((q) => q.name === 'Last time'); if (l) S.load(l); if (G.R.fx) S.ui.hi(true); }; setTimeout(go, 1200);
}

const $ = (id) => document.getElementById(id);
const _v = new THREE.Vector3();
const RAIDBOX = ['heisthud', 'isleHud', 'vanHud', 'bunkerHud', 'eotrHud', 'estHud'];

export class UI {
  constructor() {
    this.el = {
      money: $('money'), stars: $('stars'), clock: $('clock'), hp: document.querySelector('#bars .hp i'), ar: document.querySelector('#bars .ar i'), arBar: document.querySelector('#bars .ar'),
      big: $('bigtext'), obj: $('objective'), mtimer: $('mtimer'), prompt: $('prompt'), progress: $('progress'),
      mission: $('mission'), kick: $('ms-kick'), title: $('ms-title'), steps: $('ms-steps'), foot: $('ms-foot'), sky: $('sky'), hpBar: document.querySelector('#bars .hp'),
      trick: $('trick'), cross: $('crosshair'), speedo: $('speedo'), district: $('district'), fps: $('fps'), inv: $('invbar'), hurt: $('hurt'),
      tags: $('tags'), dialog: $('dialog'), fade: $('fade'), weapon: $('weaponinfo'),
    };
    this.notes = new Notes();
    this.slots = [];
    this.lastMoney = -1; this.lastStars = -1;
    this.speeches = [];
    this.lastDistrict = '';
    this.hudT = 0;
    bus.on('invChanged', () => this.buildInv());
    bus.on('money', (m, n, quiet) => { if (n < 0) this.moneyPop(n); });
    this.buildInv();
    // the trick gauge svg
    this.el.trick.innerHTML = `<svg viewBox="0 0 200 110" class="gauge"><path d="M15 100 A85 85 0 0 1 185 100" class="g-bg"/><path id="g-safe" class="g-safe"/><path id="g-danger" class="g-danger"/><line id="g-needle" x1="100" y1="100" x2="100" y2="22" class="g-needle"/></svg><div class="tl"></div><div class="tm"></div>`;
  }

  // ------------------------------------------------------------ inventory bar
  buildInv() {
    const inv = G.save.data.inv, P = G.player;
    const slots = [{ id: 'none', icon: 'hand', label: 'Hands free' }, { id: 'fist', icon: 'fist', label: 'Fists' }]; // the phone lives in the bottom-left corner (tap it or press P)
    for (const w of ['pistol', 'smg', 'shotgun', 'rifle', 'rpg']) if (inv.weapons[w]) slots.push({ id: w, icon: w, label: WEAPONS[w].name, ammo: inv.weapons[w] });
    if (inv.drill) slots.push({ id: 'drill', icon: 'drill', label: 'Drill' });
    const gear0 = slots.length;
    if (inv.hats && inv.hats.length) slots.push({ id: 'hat', icon: 'cap', label: 'Headwear', count: G.save.data.look.hat ? 'on' : 'off' });
    slots.push({ id: 'medkit', icon: 'medkit', label: 'Medkit', count: inv.medkits });
    if (inv.armor) slots.push({ id: 'armor', icon: 'armor', label: 'Armor', count: inv.armor });
    if (inv.snacks) slots.push({ id: 'snack', icon: 'snack', label: 'Snack', count: inv.snacks });
    this.slots = slots;
    const eq = P ? P.equipped : 'none', hurt = P && P.char && P.char.health < 60;
    // rebuilt only when something on it changed, so the selected slot doesn't replay its little animation on every shot
    // the same pictures as in the shops (goods.js), your own hat and your own hands
    const L = G.save.data.look, sk = Array.isArray(L.skin) ? L.skin.reduce((a, v) => a * 256 + Math.round(Math.pow(clamp(v, 0, 1), 1) * 255), 0) : 0, hat = L.hat || inv.lastHat || (inv.hats && inv.hats[0]);
    const PIC = { none: 'hand:' + sk, fist: 'fist:' + sk, medkit: 'medkit', armor: 'armor', snack: 'sandwich', drill: 'gun:drill', hat: 'hat:' + hat };
    for (const s of slots) { const on = s.ammo ? onOf(s.id).filter(hasShape) : null, k = PIC[s.id] || 'gun:' + s.id + (on && on.length ? ':' + on.join('+') : ''); s.pic = hasPic(k) ? k : ''; }
    const key = slots.map((s) => s.id + s.pic).join() + eq + (hurt ? 'h' : '');
    if (key === this._invKey) {
      slots.forEach((s, i) => { const d = this.el.inv.children[i], e = d && d.querySelector('.am'); if (e) e.innerHTML = this.slotSub(s); if (d) d.classList.toggle('empty', s.count === 0); });
      return;
    }
    this._invKey = key;
    this.el.inv.innerHTML = slots.map((s, i) => `<div class="slot${s.id === eq ? ' sel' : ''}${s.count === 0 ? ' empty' : ''}${i === gear0 ? ' gear0' : ''}${s.id === 'medkit' && hurt && s.count ? ' quick' : ''}" data-i="${i}" title="${s.label}"><span class="k">${i < 9 ? i + 1 : ''}</span><span class="sp">${s.pic ? `<img data-pic="${s.pic}" alt="">` : ''}${ico(s.icon)}</span>${s.count !== undefined ? `<span class="n am">${s.count}</span>` : `<span class="t"><b>${s.label}</b>${s.ammo ? `<em class="am">${this.slotSub(s)}</em>` : ''}</span>`}</div>`).join('');
    fillPics(this.el.inv);
    const sel = this.el.inv.querySelector('.sel');
    if (sel && this.el.inv.classList.contains('open')) sel.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    this.el.inv.querySelectorAll('.slot').forEach((d) => {
      const fn = (e) => { e.preventDefault(); e.stopPropagation(); const q = e.touches && e.touches[0] || e; this.tapSlot(+d.dataset.i, q.clientX || 0, q.clientY || 0); };
      d.addEventListener('click', fn);
      if (!G.isTouch) d.addEventListener('touchstart', fn, { passive: false });
    });
  }
  slotSub(s) { return s.ammo ? `<u>${s.ammo.mag}</u> / ${s.ammo.reserve}` : s.count !== undefined ? s.count : ''; }
  // on a touch screen the bar is folded down to what you're holding: the first tap opens it, a pick closes it again
  // (the same spot twice in a row on a gun: its attachments, attach.js. The bar may have moved under your finger in between)
  tapSlot(i, x = 0, y = 0) {
    const bar = this.el.inv, s = this.slots[i], n = performance.now(), L = this._tap; if (!s) return;
    if (L && n - L.t < 420 && Math.hypot(x - L.x, y - L.y) < 26 && G.attach.isGun(L.id)) { this._tap = null; G.attach.toggle(L.id); if (G.isTouch) this.foldIn(0); return; }
    this._tap = { id: s.id, x, y, t: n };
    if (G.isTouch && s && !bar.classList.contains('open') && s.id !== 'medkit') { bar.classList.add('open'); this.foldIn(G.tutorial.on || G.nit.on ? 15000 : 4200); bus.emit('sound', 'ui'); return; } // (learning it: no hurry)
    this.useSlot(i);
    if (G.isTouch) this.foldIn(s && s.count !== undefined ? 2500 : 260);
  }
  foldIn(ms) { clearTimeout(this._foldT); this._foldT = setTimeout(() => this.el.inv.classList.remove('open'), ms); }
  // a number key: the toolbar, or whatever the interactions menu has on that number
  slotKey(i) {
    const S = G.social;
    if (S && S.open && !(i === 0 && performance.now() - S.tapT < 420)) S.digit(i); else if (G.attach.open) G.attach.digit(i); else { const s = this.slots[i]; if (s && G.attach.isGun(s.id) && G.attach.again(s.id)) return; this.useSlot(i); } // (a gun's number twice: its attachments)
  }
  useSlot(i) {
    const s = this.slots[i];
    if (!s) return;
    const P = G.player, S = G.social;
    if (s.id !== P.equipped && G.attach.open && !s.ammo) G.attach.close();
    if (s.id === 'none') { if (S && S.hands()) return; } else if (S) { S.tapT = -9999; S.close(); } // (hands free twice: the interactions menu)
    bus.emit('sound', 'ui');
    if (P.limited && s.id !== 'hat' && s.id !== 'medkit' && s.id !== 'snack' && s.id !== 'armor') { this.toast(G.sports.on ? 'Not while you\'re playing' : 'Not now. Somebody is talking to you'); return; }
    if (s.id === 'phone') { G.phone.toggle(); this.buildInv(); return; }
    if (s.id === 'hat') return toggleHat();
    if (s.id === 'medkit') return P.useMedkit();
    if (s.id === 'armor') return P.useArmor();
    if (s.id === 'snack') return P.useSnack();
    const pv = P.vehicle;
    if (pv && pv.kind !== 'car' && pv.kind !== 'bike') { this.toast('Can\'t switch weapons in here'); return; }
    if (pv || (G.ride && G.ride.active)) { P.equipInCar(s.id); return; } // mid-drive: guns you can fire from the seat
    P.equip(s.id);
  }

  // ------------------------------------------------------------ messages
  // a box next to the map, or with an app's id a notification from the phone (notes.js). What a tap on the phone itself
  // has to say comes up on the phone
  toast(text, ms, app) {
    if (G.pad.on) text = G.pad.words(text);
    const P = G.phone, tap = P && P.open && P._tapping && P.app !== 'facetime';
    if (P && (app || tap)) this.notes.push({ app: app || P.rootApp(), text, ms: typeof ms === 'number' ? ms : 0 });
    else this.notes.note(text, typeof ms === 'number' ? ms : 0, typeof ms === 'string' ? ms : '');
  }
  bigText(text, color, sub) {
    const b = this.el.big;
    // the band's two lines: red for bad news, the storyline's own colour if it has one, the dusk gradient for the rest
    const bad = /^#(ff3|ff2a|d64)/i.test(color || ''), own = /^#(2bd46a|d4af37)/i.test(color || '');
    b.style.setProperty('--c', bad ? '#ff6b7a' : '#fff');
    b.style.setProperty('--c1', bad ? '#ff3b52' : own ? color : '#ff3f9e'); b.style.setProperty('--c2', bad ? '#ff3b52' : own ? color : '#7d42ff');
    b.innerHTML = `<b>${escapeHtml(text)}</b>${sub ? `<small>${escapeHtml(sub)}</small>` : ''}`;
    b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
    clearTimeout(this._bigT);
    this._bigT = setTimeout(() => b.classList.remove('show'), 3800);
  }
  // ---- the mission card. Missions only set the line of text; the rest comes from whatever job is running.
  // card({ kick, title, text, step, of, foot, onFoot }) pins your own (the tutorial, co-op); card(null) lets go of it
  card(c) { this._card = c; this._cardKey = null; this.drawCard(); }
  objective(text) { this._obj = text || ''; this.drawCard(); }
  missionTimer(t) {
    const e = this.el.mtimer, s = Math.ceil(t), txt = t < 0 ? '' : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    if (e.textContent !== txt) { e.textContent = txt; e.classList.toggle('low', t >= 0 && t < 15); this.drawCard(); }
  }
  drawCard() {
    const M = G.missions && G.missions.active, own = this._card, E = this.el;
    const c = own || (M ? { kick: this.jobOf(M.def), title: M.def.title, text: this._obj, step: Math.max(0, M.step), of: M.def.steps.length } : { text: this._obj });
    const on = !!(c.text || E.mtimer.textContent);
    // (a raid's own box sits right below this card, however tall it is)
    if (!this._cardRO) { const fit = () => { const h = this._cardOn && !(this.tucked && !E.mtimer.textContent) ? E.mission.offsetHeight : 0; if (h !== this._cardH) { this._cardH = h; document.documentElement.style.setProperty('--msh', h ? `${h + 8}px` : '0px'); } }; this._fitCard = fit; this._cardRO = typeof ResizeObserver === 'function' ? new ResizeObserver(fit) : { observe() { } }; this._cardRO.observe(E.mission); }
    if (on !== this._cardOn) { this._cardOn = on; E.mission.classList.toggle('on', on); this._fitCard(); }
    if (!on) { this._cardKey = null; return; }
    const say = c.text || '', key = (c.title || '') + '|' + (c.step || 0) + '|' + say.replace(/[\d.,:%$❤]+/g, '#');
    if (E.obj.textContent !== say) E.obj.textContent = say;
    if (key === this._cardKey) return;
    this._cardKey = key; this.fresh = 2;
    E.kick.textContent = c.kick || ''; E.title.textContent = c.title || '';
    E.steps.innerHTML = c.of > 1 ? Array.from({ length: c.of }, (_, i) => `<i class="${i < c.step ? 'done' : i === c.step ? 'cur' : ''}"></i>`).join('') : '';
    E.foot.innerHTML = c.foot || '';
    const b = E.foot.querySelector('button');
    if (b && c.onFoot) { b.onclick = c.onFoot; b.addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); c.onFoot(); }, { passive: false }); }
    E.mission.classList.remove('new'); void E.mission.offsetWidth; E.mission.classList.add('new');
  }
  // driving on a phone or a tablet, the card would sit right in your view: there it shows what's new for 2 seconds and
  // slides away (a clock that's running stays). The boxes the raids have keep only what counts down or fills up
  tuck(dt) {
    const c = G.player.char, ride = G.isTouch && !!(c.vehicle || c.pass || c.drone), E = this.el;
    if (ride !== this._ride) { this._ride = ride; this.fresh = 2; }
    if (!(this._boxT > G.t)) { // (they rewrite themselves all the time: look a few times a second)
      this._boxT = G.t + 0.2; this._box = RAIDBOX.map((id) => $(id)).find((e) => e && e.style.display !== 'none' && e.firstElementChild) || null;
      const o = this._box && ((this._box.querySelector('.hh-o') || {}).textContent || '') + (this._box.querySelector('.hh-t') || {}).textContent, k = o ? o.replace(/[\d.,:%$]+/g, '#') : '';
      if (k !== this._boxKey) { this._boxKey = k; if (k) this.fresh = 2; }
      if (this._box) this._box.classList.toggle('bare', !this._box.querySelector('.hh-v, .hh-s, .hh-c, .keep'));
    }
    if (this.fresh > 0) this.fresh -= dt;
    const t = ride && !(this.fresh > 0);
    if (t !== this.tucked) { this.tucked = t; document.body.classList.toggle('tucked', t); if (this._fitCard) this._fitCard(); }
    const timed = !!E.mtimer.textContent; if (timed !== this._timed) { this._timed = timed; E.mission.classList.toggle('timed', timed); if (this._fitCard) this._fitCard(); }
  }
  jobOf(def) {
    if (def.story && G.story && G.story.by[def.line]) { const L = G.story.by[def.line], i = L.chapters.findIndex((x) => x.id === def.id); return L.name + (i >= 0 ? `, chapter ${i + 1}` : ''); }
    const C = CONTACTS[def.contact]; return C ? C.name : '';
  }
  moneyPop(n) {
    const d = document.createElement('div');
    d.className = 'moneypop' + (n < 0 ? ' neg' : '');
    d.textContent = (n > 0 ? '+' : '') + fmtMoney(n);
    $('topright').appendChild(d);
    setTimeout(() => d.remove(), 1600);
  }
  hurtFlash(dmg) { const h = this.el.hurt; h.style.opacity = clamp(dmg / 40, 0.25, 0.8); clearTimeout(this._hurtT); this._hurtT = setTimeout(() => (h.style.opacity = 0), 160); }
  robProgress(s) { this._rob = s; this._robT = 0.3; }
  trickDone(t) { this.toast(`🏍️ ${t.kind} ${t.t.toFixed(1)}s  +${fmtMoney(t.money)}`, 2200); if (t.kind === 'WHEELIE' && t.t > (G.save.data.stats.bestWheelie || 0)) { G.save.data.stats.bestWheelie = +t.t.toFixed(1); } }
  speech(c, text) {
    this.speeches.push({ c, text, t: 3.5, el: null });
    // read it aloud if they're near you (quieter further off); never over a story line
    const pc = G.player && G.player.char;
    if (G.voice && c && pc && !(G.cutscene && G.cutscene.active)) {
      const d = Math.hypot(c.x - pc.x, c.z - pc.z);
      if (d < 22) G.voice.say(c.voice || c.model, text, { model: c.model, prio: c.voice ? 1 : 0, vol: Math.min(1, 1.25 - d / 22) });
    }
  }
  fade() { const f = this.el.fade; f.classList.add('on'); setTimeout(() => f.classList.remove('on'), 350); }
  // hold the screen black (an elevator ride, a cut across town) until black(false): separate from fade()
  black(on) {
    let b = this.el.black;
    if (!b) { b = this.el.black = document.createElement('div'); b.id = 'blackout'; document.body.appendChild(b); }
    b.classList.toggle('on', !!on);
  }

  // ------------------------------------------------------------ dialogs
  dialog(html, onMount, wide) {
    const d = this.el.dialog;
    d.innerHTML = `<div class="dlg${wide ? ` ${wide === true ? 'wide' : wide}` : ''}"><button class="x" data-close>✕</button>${html}</div>`;
    d.classList.add('open'); document.body.classList.add('dlg-open');
    G.uiOpen = true; G.input.unlock();
    d.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => this.closeDialog()));
    if (onMount) onMount(d);
  }
  closeDialog() { this.el.dialog.classList.remove('open'); document.body.classList.remove('dlg-open'); this.el.dialog.innerHTML = ''; G.uiOpen = false; G.input.blockKeys = false; }
  get dialogOpen() { return this.el.dialog.classList.contains('open'); }

  // the server is gone and nobody took over by itself (net.js). Two ways on: be the host yourself, or a new server
  get lostOpen() { return this.dialogOpen && !!this.el.dialog.querySelector('.srvlost'); }
  serverLost({ code, why, heist, url }) {
    if (G.phone.open) G.phone.toggle(false);
    this.dialog(`<h2>Server disconnected</h2><div class="srvlost"><p>${escapeHtml(why)}${heist ? ' Your heist was stopped.' : ''}</p>
      <div class="sl-two"><button class="cta" id="sl-take">${url ? 'Reconnect' : 'Take over'}</button><button class="cta ghost" id="sl-new">Start new server</button></div>
      <small>${url ? '' : `Take over and you're the host of ${escapeHtml(code || 'this server')} from here. Whoever is still around gets back in by itself. `}A new server has a new code.</small></div>`, (d) => {
      const take = d.querySelector('#sl-take'), fresh = d.querySelector('#sl-new'), says = take.textContent;
      take.addEventListener('click', async () => {
        take.disabled = fresh.disabled = true; take.textContent = url ? 'Connecting' : 'Taking over';
        const ok = url ? await G.net.joinServer(url).then(() => true, () => false) : await G.net.takeOver();
        if (ok) { if (this.lostOpen) this.closeDialog(); return; } if (!this.lostOpen) return;
        take.disabled = fresh.disabled = false; take.textContent = says; this.toast('Still can\'t get through. Check your internet connection');
      });
      fresh.addEventListener('click', () => { this.closeDialog(); G.minimap.openFull('online'); G.minimap.hub.startNew(); });
      d.querySelector('.x').addEventListener('click', () => { if (G.net.limbo) G.net.limboOver(); }); // (you go on by yourself)
    });
  }

  openDealer(kind, title) {
    const bikes = kind === 'bikes', list = Object.values(VEH).filter((d) => d.price > 0 && d.kind !== 'boat' && d.kind !== 'plane' && d.kind !== 'heli' && (bikes ? d.kind === 'bike' : d.kind !== 'bike')).sort((a, b) => a.price - b.price);
    const SORT = { Economy: 'street', Classic: 'street', Utility: 'work', Sport: 'fast', Muscle: 'fast', Super: 'fast', Luxury: 'special', Fun: 'special', Lowrider: 'special', Military: 'special', Emergency: 'special' };
    const mine = (id) => G.save.data.garage.filter((r) => r.type === id).length;
    openShop({ id: 'dealer:' + kind, name: title, line: bikes ? 'Two wheels, one of them optional.' : 'Bought today, in your garage tonight.', sign: bikes ? ['#13233f', '#2f7fd6'] : ['#7a1f10', '#ff7a35'],
      tabs: bikes ? null : [['street', 'Street'], ['fast', 'Fast'], ['work', 'Work'], ['special', 'Something special'], ['race', 'Race eligible']],
      foot: 'Everything you buy goes to your garage. The Zamazama Car app brings it to you anywhere.',
      items: (tab) => list.filter((d) => bikes || (tab === 'race' ? d.race : (SORT[d.cls] || 'street') === tab)).map((d) => {
        const sp = d.kind === 'bike' ? bikeSpec(d) : d.race ? carSpec(d) : null, pc = sp && piClass(sp.pi), n = mine(d.id);
        return { id: d.id, name: d.name, price: d.price, pic: `veh:${d.id}:$`, cols: d.cols.slice(0, 10), tag: pc ? `${pc.letter} ${sp.pi}` : null, desc: `${escapeHtml(d.cls === 'Bikes' ? 'Motorcycle' : d.cls)}${n ? `. You already have ${n === 1 ? 'one' : n}` : ''}${d.kind === 'bike' ? `. Wheelies pay $${d.trick} a second, balance is ${d.margin > 0.45 ? 'easy' : d.margin > 0.33 ? 'medium' : 'hard'}` : ''}.`,
          specs: [['Top speed', `${Math.round((sp ? sp.vmax : d.max) * 3.6)} km/h`, d.max / 80], ['Acceleration', sp && sp.t100 < 59 ? `0-100 in ${sp.t100.toFixed(1)} s` : '', d.acc / 24], ['Grip', '', d.grip / 12]] };
      }),
      buy: (it, h) => {
        const d = VEH[it.id];
        if (!G.save.freeSpot()) { this.toast('Your garage is full!'); return; }
        if (!G.save.spend(d.price)) { this.toast(`You need ${fmtMoney(d.price)}`); return; }
        G.save.garageAdd(d.id, h.col); this.toast(`🎉 ${d.name} delivered to your garage!`); bus.emit('sound', 'cash'); return 'close';
      } });
  }

  openElevator(cur, floors, cb) {
    const recs = G.save.data.garage.filter((r) => !r.loc);
    // the in-world elevator (elevator.js)
    if (G.elevator) {
      const opts = Array.from({ length: floors }, (_, f) => ({ f, label: `Floor ${f + 1}`, sub: f === cur ? 'you are here' : `${recs.filter((r) => r.floor === f).length}/10 cars`, ok: f !== cur, down: f < cur }));
      G.elevator.open({ title: 'Garage', opts, onPick: (o) => cb(o.f) });
      return;
    }
    const html = `<h2>🛗 Elevator</h2><div class="floors">${Array.from({ length: floors }, (_, f) => {
      const n = recs.filter((r) => r.floor === f).length;
      return `<button class="floor${f === cur ? ' cur' : ''}" data-f="${f}">Floor ${f + 1}<small>${n}/10 cars</small></button>`;
    }).join('')}</div>`;
    this.dialog(html, (root) => root.querySelectorAll('.floor').forEach((b) => b.addEventListener('click', () => { this.closeDialog(); cb(+b.dataset.f); })));
  }

  openPause(tab = 'settings') {
    const s = G.save.data.settings;
    const tog = (k, label, sub) => `<label class="tog"><span>${label}${sub ? `<small>${sub}</small>` : ''}</span><input type="checkbox" data-k="${k}"${s[k] !== false && s[k] ? ' checked' : ''}></label>`;
    const rng = (k, label, a, b, st) => `<label><span>${label}</span><input type="range" min="${a}" max="${b}" step="${st}" data-k="${k}" value="${s[k]}"></label>`;
    const nav = (k, label) => `<button data-t="${k}" class="${k === tab ? 'on' : ''}">${label}</button>`;
    const html = `<div class="pause"><nav><svg role="img" aria-label="Miami Theft"><use href="#logo"/></svg>
        <button data-close>Resume</button><button id="p-map">Map</button><button id="p-studio">Photo Studio</button>${(G.races.active || G.airRaces.active) ? '<button id="p-race">Leave race</button>' : ''}${G.sports.on ? `<button id="p-sport">Quit ${G.sports.on === G.sports.golf ? 'golf' : 'tennis'}</button>` : ''}${nav('settings', 'Settings')}${nav('controls', 'Controls')}<button id="p-priv">Privacy</button><span class="sp"></span>${G.cg.on ? '' : '<button id="p-quit">Save and quit</button>'}</nav>
      <div class="pn"><section data-p="settings" class="${tab === 'settings' ? 'on' : ''}"><div class="settings">
        <h3>Graphics</h3>${gfxHtml()}${advHtml()}
        <label><span>Frame rate limit</span><span class="seg" data-seg="fpsCap">${[30, 60].map((v) => `<button data-v="${v}" class="${s.fpsCap === v ? 'on' : ''}">${v}</button>`).join('')}</span></label>
        ${tog('showFps', 'Show frame rate')}${G.R.ultra ? tog('mini3d', 'Minimap in 3D', 'The little map as a model of the city, seen from behind you') : ''}
        <h3>Sound</h3>${rng('volume', 'Effects', 0, 1, 0.05)}${rng('music', 'Music', 0, 1, 0.05)}${tog('score', 'Dynamic music', 'A score that follows what you do. Off: only the radio')}${tog('voices', 'Voices', 'Dialogue is read aloud')}
        <h3>Online</h3>${tog('takeover', 'Take over as host', 'When the host leaves, the server can go on with you as the new host')}
        <h3>Controls</h3>${rng('sens', 'Look speed', 0.3, 2.5, 0.1)}${tog('invertY', 'Invert up and down')}${tog('aimAssist', 'Aim assist', 'Always on with touch')}${tog('flightAssist', 'Flight assist', 'Planes take off, turn and land the easy way. Off: the real thing, stalls and all')}${G.isTouch ? rng('tsize', 'Button size', 0.8, 1.35, 0.05) + tog('pedals', 'Gas and brake pedals', 'Off: the stick does the driving') : ''}
        ${G.pad.settings()}
      </div></section>
      <section data-p="controls" class="${tab === 'controls' ? 'on' : ''}">${this.helpHtml()}</section></div></div>`;
    this.dialog(html, (root) => {
      bindGfx(root);
      root.querySelectorAll('[data-k]').forEach((inp) => inp.addEventListener('input', () => {
        const k = inp.dataset.k;
        s[k] = inp.type === 'checkbox' ? inp.checked : +inp.value;
        G.save.dirty();
        if (k === 'volume' || k === 'music') G.audio.setVolume();
        if (k === 'sens') G.input.sens = s.sens;
        if (k === 'mini3d') G.minimap.setMini3D(); if (k === 'tsize' || k === 'pedals') G.input.touch.fit();
        if (k === 'voices' && !s.voices && G.voice) G.voice.stop();
      }));
      root.querySelectorAll('[data-seg] button').forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); s.fpsCap = +b.dataset.v; G.save.dirty(); b.parentNode.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); }));
      root.querySelectorAll('nav [data-t]').forEach((b) => b.addEventListener('click', () => {
        root.querySelectorAll('nav [data-t]').forEach((x) => x.classList.toggle('on', x === b));
        root.querySelectorAll('.pn > section').forEach((x) => x.classList.toggle('on', x.dataset.p === b.dataset.t));
      }));
      root.querySelector('#p-map').addEventListener('click', () => { this.closeDialog(); G.minimap.openFull(); });
      root.querySelector('#p-studio').addEventListener('click', () => { this.closeDialog(); openStudio(); });
      const sq = root.querySelector('#p-sport'); if (sq) sq.addEventListener('click', () => { this.closeDialog(); if (G.sports.on) G.sports.on.stop(); });
      const lr = root.querySelector('#p-race'); if (lr) lr.addEventListener('click', () => { this.closeDialog(); if (G.airRaces.active) G.airRaces.end('dnf'); else G.races.leave(); });
      root.querySelector('#p-priv').addEventListener('click', openPrivacy);
      const pq = root.querySelector('#p-quit'); if (pq) pq.addEventListener('click', () => { G.save.write(); location.reload(); });
    }, true);
  }

  openHelp() { this.openPause('controls'); }
  helpHtml() {
    const pad = G.pad.help(); return `${G.pad.on ? pad : ''}<div class="help"><div><h3>Keyboard and mouse</h3>
      <p><b>WASD</b> move or drive, <b>mouse</b> look (click to lock), <b>Shift</b> sprint<br>
      <b>Left click</b> shoot, <b>right click</b> aim, <b>R</b> reload, <b>1 to 9</b> toolbar, <b>Q</b>, <b>X</b> or <b>wheel</b> switch weapon. In a car too: with your hands free a click does nothing there<br>
      <b>A gun's number twice</b> (or a double click on it) puts attachments on it and takes them off. Gun stores sell them<br>
      <b>F</b> get in or out, <b>E</b> use (hold to drill), <b>Space</b> jump or handbrake<br>
      <b>Space</b> at a rail, wall or fence takes you over it. Keep it held while you run and it happens by itself<br>
      <b>Tab</b> or <b>P</b> phone, <b>M</b> map, <b>H</b> horn or siren, <b>V</b> camera, <b>C</b> sneak, or look back in a car, <b>Z</b> take cover behind what's in front of you, <b>Esc</b> pause</p>
      <h3>Fist fights</h3><p>Pick your fists and <b>left click</b> at somebody close by. <b>Space</b> dodges, with <b>A</b> or <b>D</b> to the side. Dodge a punch and your next one counts for more. If they have a gun, you take it off them first. Run away with <b>Shift</b></p>
      <h3>Bikes</h3><p><b>Shift</b> wheelie (lean back), <b>Space</b> stoppie (lean forward)</p>
      <h3>Planes</h3><p>Hold <b>W</b> to take off, <b>A</b> and <b>D</b> turn, <b>Shift</b> climb, <b>Space</b> sink or brake, <b>S</b> slow down and land. The wheels come up and down by themselves (<b>G</b> does it by hand)</p>
      <h3>Helicopters</h3><p><b>W</b> and <b>S</b> tilt it forward and back, <b>A</b> and <b>D</b> turn, <b>Shift</b> up, <b>Space</b> down. Let go and it stops in a hover</p>
      <h3>Parachute</h3><p>Always on your back. Climb over the rail of a roof, or press <b>F</b> in a plane or helicopter, then <b>Space</b> opens it. <b>A</b> and <b>D</b> steer, <b>W</b> dives, <b>S</b> brakes before you land, <b>F</b> lets go</p>
      <h3>Boats and diving</h3><p><b>F</b> aboard, at the wheel and up again. Face the water on deck to fish or dive, and jump the rail to get off. Under water: <b>WASD</b> where you look, <b>Space</b> up, <b>C</b> down, <b>Shift</b> kick</p></div>
      <div><h3>Touch</h3><p>Your left thumb moves, your right thumb looks. Tap <b>Run</b> (») once to keep running until you stop. Buttons for doors, cars and weapons show up when they are useful. Jump at a rail or fence to get over it. In a fist fight that button says Dodge, and lights up when a punch is coming. In the air the big button opens your parachute, and the stick steers it. In a car the stick steers and the pedals are on the right; in a plane, pull the stick down to climb. The round buttons at the top are your phone, headwear, camera and menu. Tap the toolbar to switch weapons, tap a gun twice for its attachments, and tap the small map for the big one. Button size and pedals are in Settings.</p>
      <h3>Making money</h3><p>Aim at a cashier to rob a store. The mansions on the bay islands have safes, art and jewels: sneak in, or don't. Banks have vaults: buy a drill on Zamazama. Wheelies and stoppies pay by the second. Jobs are on your phone, and races start at the flag pins on the map.</p></div></div>${G.pad.on ? '' : `<h3 class="ph-t">Controller</h3>${pad}`}`;
  }

  // ------------------------------------------------------------ per frame
  // ⚠ WARNING! over every broken-down vehicle near you (they blow up 10 s later), big one for your own
  updateWarnings() {
    const tags = document.getElementById('tags'), cam = G.camera;
    if (!tags || !cam) return;
    const pool = this._wpool || (this._wpool = []);
    const pv = this._pv || (this._pv = new G.THREE.Vector3());
    let n = 0;
    for (const v of G.vehicles.list) {
      if (!v.broken || v.destroyed || v.boomT === undefined) continue;
      if (Math.hypot(v.x - cam.position.x, v.z - cam.position.z) > 110) continue;
      pv.set(v.x, v.y + (v.def.len > 8 ? 4.5 : 2.7), v.z).project(cam);
      if (pv.z > 1 || Math.abs(pv.x) > 1.2 || Math.abs(pv.y) > 1.2) continue;
      let el = pool[n];
      if (!el) { el = document.createElement('div'); el.className = 'warntag'; tags.appendChild(el); pool[n] = el; }
      el.style.display = 'block';
      el.textContent = `⚠ WARNING! ${Math.max(0, Math.ceil(v.boomT))}`;
      el.style.transform = `translate(${(pv.x * 0.5 + 0.5) * innerWidth}px, ${(-pv.y * 0.5 + 0.5) * innerHeight}px) translate(-50%, -100%)`;
      n++;
    }
    for (let i = n; i < pool.length; i++) pool[i].style.display = 'none';
    let big = this._warnBig;
    if (!big) { big = this._warnBig = document.createElement('div'); big.id = 'warnbig'; document.getElementById('hud').appendChild(big); }
    const mv = G.player.vehicle;
    if (mv && mv.broken && !mv.destroyed && mv.boomT !== undefined) { big.style.display = 'block'; big.innerHTML = `WARNING!<small>It blows in ${Math.max(0, Math.ceil(mv.boomT))} s: get out!</small>`; }
    else big.style.display = 'none';
  }

  update(dt) {
    this.updateWarnings(); this.notes.update(dt); this.tuck(dt);
    const P = G.player, c = P.char, d = G.save.data;
    if (d.money !== this.lastMoney) { this.el.money.textContent = fmtMoney(d.money); this.lastMoney = d.money; }
    const pol = G.police;
    const starKey = pol.stars + (pol.flash ? 'f' : '') + (pol.flash && (G.t % 0.6 < 0.3) ? 'x' : '');
    if (starKey !== this.lastStars) {
      this.lastStars = starKey;
      let h = '';
      for (let i = 0; i < 6; i++) h += `<i class="${i < pol.stars ? 'on' : ''}${i < pol.stars && pol.flash && G.t % 0.6 < 0.3 ? ' dim' : ''}">★</i>`;
      this.el.stars.innerHTML = h;
      this.el.stars.classList.toggle('active', pol.stars > 0);
    }
    // who's after you, what to do about it, and what gives you away
    const pk = pol.stars && !P.interior ? [pol.zone, pol.flash, pol.gunOut(), pol.carKnown(), pol.disguised].join() : '';
    if (pk !== this.lastPol) {
      this.lastPol = pk;
      if (!this.el.pol) { this.el.pol = document.createElement('div'); this.el.pol.id = 'polline'; this.el.stars.after(this.el.pol); }
      const z = pol.zoneName(), chip = (i, s, c) => `<i class="${c}">${ico(i)}${s}</i>`;
      this.el.pol.innerHTML = !pk || !z ? '' : `<b>${pol.flash ? (pol.disguised ? 'Blend in, or leave' : 'Hide, or leave') : 'Wanted in'} ${escapeHtml(z)}</b><span>${pol.gunOut() ? chip('pistol', 'Gun showing', 'bad') : ''}${pol.carKnown() ? chip('car', 'They know this car', 'bad') : ''}${pol.flash && pol.disguised ? chip('cap', 'Disguised', 'ok') : ''}</span>`;
    }
    this.hudT -= dt;
    if (this.hudT <= 0) {
      this.hudT = 0.1;
      const hpk = c.health / (G.player.maxHealth ? G.player.maxHealth() : 100);
      this.el.hpBar.classList.toggle('low', hpk < 0.25);
      if ((c.health < 60) !== this._hurtInv) { this._hurtInv = c.health < 60; this.buildInv(); }
      this.el.hp.style.width = clamp(c.health / (G.player.maxHealth ? G.player.maxHealth() : 100) * 100, 0, 100) + '%';
      this.el.ar.style.width = clamp(c.armor, 0, 100) + '%';
      this.el.arBar.style.display = c.armor > 0 ? 'block' : 'none';
      const h = G.R.hour, hh = Math.floor(h), mm = Math.floor((h - hh) * 60);
      this.el.clock.textContent = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
      const W = G.weather, wk = W ? (W.type === 'clear' ? (h < 6 || h > 19.5 ? 'moon' : 'sun') : { fair: 'partly', cloudy: 'cloud', overcast: 'cloud', drizzle: 'rain', rain: 'rain', storm: 'storm', fog: 'fog' }[W.type]) : null;
      const sk = wk + Math.round(W ? W.temp : 0);
      if (W && sk !== this._skyK) { this._skyK = sk; this.el.sky.innerHTML = `${ico(wk)}${Math.round(W.temp)}°`; }
      const dn = P.interior ? (P.interior.name || 'Garage') : G.homes && G.homes.at ? G.homes.at.H.name : G.map.districtAt(c.x, c.z);
      if (dn !== this.lastDistrict) { this.lastDistrict = dn; const e = this.el.district; e.textContent = dn; e.classList.remove('show'); void e.offsetWidth; e.classList.add('show'); }
      if (d.settings.showFps && G.R.fps) this.el.fps.textContent = `${Math.round(G.R.fps)} fps · ${Math.round(G.R.dyn * 100)}% res · ${G.R.r.info.render.calls} draws`;
      this.el.fps.style.display = d.settings.showFps ? 'block' : 'none';
      // ammo text in the bar
      const ws = d.inv.weapons[P.equipped];
      if (ws && this._ammoKey !== ws.mag + '/' + ws.reserve) { this._ammoKey = ws.mag + '/' + ws.reserve; this.buildInv(); }
    }
    // prompt (interactions + vehicles)
    let ptxt = null, key = 'E';
    const mt = G.fists.tip() || G.moves.tip();
    if (mt) { ptxt = mt.text; key = mt.key; } else if (G.places.prompt) { ptxt = G.tap.shows('prompt') ? null : noKeys(G.places.prompt.text); } // (it hangs on the thing itself: worldtap.js)
    else if (!c.vehicle && P.nearVehicle && P.state === 'alive' && !G.tap.shows('car')) { const v = P.nearVehicle; ptxt = (v.driver ? 'Steal ' : 'Enter ') + v.def.name; key = 'F'; }
    const how = key + (G.pad.on ? G.pad.kind : '');
    if (ptxt !== this._ptxt || how !== this._pkey) {
      this._ptxt = ptxt; this._pkey = how;
      this.el.prompt.style.display = ptxt ? 'flex' : 'none';
      if (ptxt) this.el.prompt.innerHTML = `<span class="key">${G.pad.on ? G.pad.key(key) : G.isTouch ? ico(key === 'Space' ? 'jump' : key === 'F' ? 'car' : 'use') : key}</span><span class="txt">${escapeHtml(ptxt)}</span>`;
    }
    // robbery / drill progress
    if (this._robT > 0) {
      this._robT -= dt;
      const s = this._rob;
      this.el.progress.style.display = 'block';
      this.el.progress.querySelector('.label').textContent = s.label || (s.drill ? 'Drilling the vault' : `Robbing ${s.name}. Keep aiming!`);
      this.el.progress.querySelector('i').style.width = (s.progress * 100) + '%';
    } else if (P.activity && P.activity.progress) {
      const a = P.activity;
      this.el.progress.style.display = 'block';
      this.el.progress.querySelector('.label').textContent = `${a.label}. Move to stop`;
      this.el.progress.querySelector('i').style.width = clamp(a.t / a.dur * 100, 0, 100) + '%';
    } else this.el.progress.style.display = 'none';
    // crosshair
    this.el.cross.style.display = P.aiming && !(G.emperor.gun >= 0) ? 'block' : 'none';
    this.el.cross.classList.toggle('lock', !!P.aimTarget);
    // speedometer
    const v = c.vehicle;
    if (v && v.kind === 'plane' && v.vel) { this.el.speedo.style.display = 'block'; const alt = Math.max(0, v.y - Math.max(0, G.map.groundY(v.x, v.z))); this.el.speedo.innerHTML = `<b>${Math.round(v.vel.length() * 3.6)}</b><small>km/h</small><span class="pl">ALT ${Math.round(alt)} m · THR ${Math.round(v.thr * 100)}% · GEAR ${v.gearOk === false ? 'BROKEN' : v.gearDown ? (v.gearT > 0.95 ? 'DOWN' : '···') : (v.gearT < 0.05 ? 'UP' : '···')}</span>${!v.grounded && Math.abs(v.aoa || 0) > 0.24 ? '<span class="stall">STALL</span>' : ''}${v.broken ? '<span class="stall">ENGINE OUT</span>' : ''}`; }
    else if (v && v.def.vtol) { this.el.speedo.style.display = 'block'; const w = Math.round((v.tilt || 0) * 100); this.el.speedo.innerHTML = `<b>${Math.round(Math.hypot(v.vx, v.vz) * 3.6)}</b><small>km/h</small><span class="pl">ALT ${Math.round(Math.max(0, v.alt || 0))} m · ${w <= 0 ? 'HOVER' : w >= 100 ? 'PLANE' : `ROTORS ${w}%`}${v.rampTo ? ' · RAMP OPEN' : ''}${v.grounded ? ' · ON THE GROUND' : ''}</span>${v.broken ? '<span class="stall">MAYDAY</span>' : ''}`; }
    else if (v && v.def.fly) { this.el.speedo.style.display = 'block'; this.el.speedo.innerHTML = `<b>${Math.round(Math.hypot(v.vx, v.vz) * 3.6)}</b><small>km/h</small><span class="pl">ALT ${Math.round(Math.max(0, v.alt || 0))} m · ROTOR ${Math.round((v.spool || 0) * 100)}%${v.grounded ? ' · ON THE SKIDS' : ''}</span>${v.broken ? '<span class="stall">ENGINE OUT</span>' : ''}`; }
    else if (v) { this.el.speedo.style.display = 'block'; this.el.speedo.innerHTML = `<b>${Math.round(Math.abs(v.speed) * 3.6)}</b><small>km/h</small>${v.kind === 'car' && v.gear ? `<i class="gear">${v.reverse ? 'R' : v.gear}</i><span class="rpm"><i style="width:${Math.round(Math.min(1, (v.rpm || 0) / v.spec.redline) * 100)}%"></i></span>` : ''}${v.health < v.maxHealth * 0.3 ? '<em>🔥</em>' : ''}`; }
    else if (G.moves.air) { this.el.speedo.style.display = 'block'; this.el.speedo.innerHTML = `<b>${Math.round(Math.max(0, G.moves.h || 0))}</b><small>m up</small><span class="pl">${Math.round(Math.hypot(c.vx, c.vz) * 3.6)} km/h · DOWN ${Math.round(Math.max(0, -c.vy) * 3.6)} km/h</span>`; }
    else this.el.speedo.style.display = 'none';
    // wheelie gauge
    this.updateTrick(v);
    // touch context
    const dr = !!(G.bases && G.bases.drone); // flying a drone: the plane buttons climb/sink, the car button lands
    const rv = G.ride && G.ride.active ? G.ride.vehicle() : null; // riding along in a friend's car
    const vgun = !dr && !!(v || rv) && !!P.driveByGun(v || rv); // drive-by buttons
    const ws2 = P.isGun() && d.inv.weapons[P.equipped], full = ws2 && gunOf(P.equipped).mag;
    G.input.touch.update({ v, sport: G.sports.touch(), drone: dr, pass: !!rv, lim: !!P.limited, tur: G.emperor.gun >= 0, dive: !!G.sea.dive, swim: !!c.swimming, fall: G.moves.sky, chute: !!G.moves.open, sneak: !!c.sneaking, gun: P.isGun(), vgun, fist: P.equipped === 'fist', duel: G.fists.on, warn: G.fists.warn > 0, low: !!ws2 && ws2.reserve > 0 && ws2.mag < full * 0.67, job: !!(G.heists.job || G.missions.active) || G.police.stars > 0, cover: G.cover.on, police: !!(v && v.police) });
    this.updateSpeech(dt);
  }

  updateTrick(v) {
    const e = this.el.trick, P = G.player;
    const show = v && v.kind === 'bike' && (Math.abs(v.wheelie) > 0.02 || (P.trick && P.trick.kind !== 'AIR'));
    const air = P.trick && P.trick.kind === 'AIR';
    if (!show && !air) { if (this._trickOn) { e.style.display = 'none'; this._trickOn = false; } return; }
    if (!this._trickOn) { e.style.display = 'block'; this._trickOn = true; }
    e.classList.toggle('air', !!air);
    if (v && v.kind === 'bike') {
      const d = v.def;
      const stop = v.wheelie < 0;
      const bal = stop ? 0.95 : d.bal, lim = bal + (stop ? 0.38 : d.margin);
      const ang = Math.abs(v.wheelie);
      // map 0..lim to -90..+90 degrees on the dial
      const toDeg = (a) => -90 + (a / lim) * 180;
      const arc = (a0, a1) => { const p = (a) => { const r = (toDeg(a) - 90) * Math.PI / 180; return `${100 + Math.cos(r) * 85} ${100 + Math.sin(r) * 85}`; }; return `M${p(a0)} A85 85 0 0 1 ${p(a1)}`; };
      const sweet0 = Math.max(0, bal - 0.22), sweet1 = Math.min(lim, bal + (stop ? 0.12 : d.margin * 0.55));
      e.querySelector('#g-safe').setAttribute('d', arc(sweet0, sweet1));
      e.querySelector('#g-danger').setAttribute('d', arc(sweet1, lim));
      e.querySelector('#g-needle').setAttribute('transform', `rotate(${clamp(toDeg(ang), -90, 90)} 100 100)`);
      e.classList.toggle('danger', ang > sweet1);
    }
    const t = P.trick;
    e.querySelector('.tl').textContent = t ? `${t.kind} ${t.t.toFixed(1)}s` : (v && v.wheelie > 0 ? 'Lift...' : v && v.wheelie < 0 ? 'Stoppie...' : '');
    e.querySelector('.tm').textContent = t ? `+${fmtMoney(t.money)}  ($${Math.round(t.rate)}/s)` : '';
  }

  updateSpeech(dt) {
    const cam = G.camera;
    for (let i = this.speeches.length - 1; i >= 0; i--) {
      const s = this.speeches[i];
      s.t -= dt;
      if (!s.el) { s.el = document.createElement('div'); s.el.className = 'speech'; s.el.textContent = s.text; this.el.tags.appendChild(s.el); }
      if (s.t <= 0 || s.c.removed) { s.el.remove(); this.speeches.splice(i, 1); continue; }
      _v.set(s.c.x, s.c.y + 2.2, s.c.z).project(cam);
      const vis = _v.z < 1 && Math.abs(_v.x) < 1.1 && Math.abs(_v.y) < 1.1;
      s.el.style.display = vis ? 'block' : 'none';
      if (vis) s.el.style.transform = `translate(${(_v.x * 0.5 + 0.5) * innerWidth}px, ${(-_v.y * 0.5 + 0.5) * innerHeight}px) translate(-50%, -100%)`;
    }
  }
}
