// HUD, inventory bar, prompts, dialogs, pause menu.
import * as THREE from './three.js';
import { G, bus, fmtMoney, clamp, escapeHtml } from './game.js';
import { WEAPONS } from './weapons.js';
import { VEH } from './vehicles.js';
import { carSpec, bikeSpec, piClass } from './tuning.js';
import { QUALITY } from './render.js';

const $ = (id) => document.getElementById(id);
const _v = new THREE.Vector3();

// prompts that want the use button held down (vault consoles, loot, vents, locks, drills): on a touch screen
// the Use button becomes a big HOLD button for these
const HOLD_RX = /hold|grabbing|clipping|syncing|holding|unscrewing|picking|drilling|together on|waiting for your crew/i;

export class UI {
  constructor() {
    this.el = {
      money: $('money'), stars: $('stars'), clock: $('clock'), hp: document.querySelector('#bars .hp i'), ar: document.querySelector('#bars .ar i'), arBar: document.querySelector('#bars .ar'),
      toasts: $('toasts'), big: $('bigtext'), obj: $('objective'), mtimer: $('mtimer'), prompt: $('prompt'), progress: $('progress'),
      trick: $('trick'), cross: $('crosshair'), speedo: $('speedo'), district: $('district'), fps: $('fps'), inv: $('invbar'), hurt: $('hurt'),
      tags: $('tags'), dialog: $('dialog'), fade: $('fade'), weapon: $('weaponinfo'),
    };
    this.slots = [];
    this.lastMoney = -1; this.lastStars = -1;
    this.speeches = [];
    this.lastDistrict = '';
    this.hudT = 0;
    bus.on('invChanged', () => this.buildInv());
    bus.on('money', (m, n, quiet) => { if (n < 0) this.moneyPop(n); });
    this.buildInv();
    this.el.prompt.addEventListener('click', () => G.places && G.places.interact());
    this.el.prompt.addEventListener('touchstart', (e) => { e.preventDefault(); G.places && G.places.interact(); }, { passive: false });
    // the trick gauge svg
    this.el.trick.innerHTML = `<svg viewBox="0 0 200 110" class="gauge"><path d="M15 100 A85 85 0 0 1 185 100" class="g-bg"/><path id="g-safe" class="g-safe"/><path id="g-danger" class="g-danger"/><line id="g-needle" x1="100" y1="100" x2="100" y2="22" class="g-needle"/></svg><div class="tl"></div><div class="tm"></div>`;
  }

  // ------------------------------------------------------------ inventory bar
  buildInv() {
    const inv = G.save.data.inv, P = G.player;
    const slots = [{ id: 'none', icon: '✋', label: 'Unarmed' }, { id: 'fist', icon: '👊', label: 'Fists' }]; // the phone lives in the bottom-left corner now (tap it or press P)
    for (const w of ['pistol', 'smg', 'shotgun', 'rifle', 'rpg']) if (inv.weapons[w]) slots.push({ id: w, icon: WEAPONS[w].icon, label: WEAPONS[w].name, ammo: inv.weapons[w] });
    if (inv.drill) slots.push({ id: 'drill', icon: '🪛', label: 'Drill' });
    slots.push({ id: 'medkit', icon: '🩹', label: 'Medkit', count: inv.medkits });
    if (inv.armor) slots.push({ id: 'armor', icon: '🦺', label: 'Armor', count: inv.armor });
    if (inv.snacks) slots.push({ id: 'snack', icon: '🥪', label: 'Snack', count: inv.snacks });
    this.slots = slots;
    const eq = P ? P.equipped : 'none';
    this.el.inv.innerHTML = slots.map((s, i) => {
      const sel = s.id === eq;
      const sub = s.ammo ? `<em>${s.ammo.mag}/${s.ammo.reserve}</em>` : s.count !== undefined ? `<em>×${s.count}</em>` : '';
      return `<div class="slot${sel ? ' sel' : ''}${s.count === 0 ? ' empty' : ''}" data-i="${i}" title="${s.label}"><span class="k">${i + 1 <= 9 ? i + 1 : ''}</span><span class="ic">${s.icon}</span>${sub}</div>`;
    }).join('');
    this.el.inv.querySelectorAll('.slot').forEach((d) => {
      const fn = (e) => { e.preventDefault(); e.stopPropagation(); this.useSlot(+d.dataset.i); };
      d.addEventListener('click', fn);
      d.addEventListener('touchstart', fn, { passive: false });
    });
  }
  useSlot(i) {
    const s = this.slots[i];
    if (!s) return;
    const P = G.player;
    bus.emit('sound', 'ui');
    if (P.limited && s.id !== 'medkit' && s.id !== 'snack' && s.id !== 'armor') { this.toast('Not now. Somebody is talking to you'); return; }
    if (s.id === 'phone') { G.phone.toggle(); this.buildInv(); return; }
    if (s.id === 'medkit') return P.useMedkit();
    if (s.id === 'armor') return P.useArmor();
    if (s.id === 'snack') return P.useSnack();
    const pv = P.vehicle;
    if (pv && pv.kind !== 'car' && pv.kind !== 'bike') { this.toast('Can\'t switch weapons in here'); return; }
    if (pv || (G.ride && G.ride.active)) { P.equipInCar(s.id); return; } // mid-drive: guns you can fire from the seat
    P.equip(s.id);
  }

  // ------------------------------------------------------------ messages
  toast(text, ms = 3200) {
    const d = document.createElement('div');
    d.className = 'toast';
    d.textContent = text;
    this.el.toasts.appendChild(d);
    while (this.el.toasts.children.length > 4) this.el.toasts.firstChild.remove();
    setTimeout(() => d.classList.add('out'), ms);
    setTimeout(() => d.remove(), ms + 500);
  }
  bigText(text, color, sub) {
    const b = this.el.big;
    b.innerHTML = `<b style="color:${color}">${escapeHtml(text)}</b>${sub ? `<small>${escapeHtml(sub)}</small>` : ''}`;
    b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
    clearTimeout(this._bigT);
    this._bigT = setTimeout(() => b.classList.remove('show'), 3800);
  }
  objective(text) { this.el.obj.textContent = text || ''; this.el.obj.style.display = text ? 'block' : 'none'; }
  missionTimer(t) {
    const e = this.el.mtimer;
    if (t < 0) { e.style.display = 'none'; return; }
    e.style.display = 'block';
    const s = Math.ceil(t);
    e.textContent = `⏱ ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    e.classList.toggle('low', t < 15);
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
    d.innerHTML = `<div class="dlg${wide ? ' wide' : ''}"><button class="x" data-close>✕</button>${html}</div>`;
    d.classList.add('open');
    G.uiOpen = true; G.input.unlock();
    d.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => this.closeDialog()));
    if (onMount) onMount(d);
  }
  closeDialog() { this.el.dialog.classList.remove('open'); this.el.dialog.innerHTML = ''; G.uiOpen = false; G.input.blockKeys = false; }
  get dialogOpen() { return this.el.dialog.classList.contains('open'); }

  openDealer(kind, title) {
    const list = Object.values(VEH).filter((d) => d.price > 0 && (kind === 'bikes' ? d.kind === 'bike' : d.kind !== 'bike')).sort((a, b) => a.price - b.price);
    const bar = (v, max) => `<span class="sbar"><i style="width:${clamp(v / max, 0.05, 1) * 100}%"></i></span>`;
    const html = `<h2>${escapeHtml(title)}</h2><p class="muted">Bought vehicles go to your garage. Call them anywhere with the <b>Zamazama Car</b> app.</p>
      <div class="dealer">${list.map((d) => `
        <div class="vcard" data-id="${d.id}">
          <div class="vhead"><b>${escapeHtml(d.name)}</b><span class="cls">${d.cls}</span></div>
          ${d.race ? (() => { const sp = carSpec(d), pc = piClass(sp.pi); return `<span class="rbadge">🏁 Race Eligible · <b style="color:#fff">${pc.letter} ${sp.pi}</b> · ${sp.hp} hp · 0-100 ${sp.t100.toFixed(1)}s</span>`; })() : ''}
          ${d.kind === 'bike' ? (() => { const sp = bikeSpec(d), pc = piClass(sp.pi); return `<span class="rbadge">🏍️ Bike Races · <b style="color:#fff">${pc.letter} ${sp.pi}</b> · ${Math.round(sp.vmax * 3.6)} km/h${sp.t100 < 59 ? ` · 0-100 ${sp.t100.toFixed(1)}s` : ''}</span>`; })() : ''}
          <div class="stats">Speed ${bar(d.max, 80)} Accel ${bar(d.acc, 24)} Grip ${bar(d.grip, 12)}${d.kind === 'bike' ? `<div class="wr">Wheelie pay: <b>$${d.trick}/s</b> · balance: ${d.margin > 0.45 ? 'easy' : d.margin > 0.33 ? 'medium' : 'hard'}</div>` : ''}</div>
          <div class="swatches">${d.cols.slice(0, 8).map((c, i) => `<i data-c="${c}" class="${i === 0 ? 'on' : ''}" style="background:#${c.toString(16).padStart(6, '0')}"></i>`).join('')}</div>
          <button class="buy">${fmtMoney(d.price)}</button>
        </div>`).join('')}</div>`;
    this.dialog(html, (root) => {
      root.querySelectorAll('.vcard').forEach((card) => {
        let col = VEH[card.dataset.id].cols[0];
        card.querySelectorAll('.swatches i').forEach((sw) => sw.addEventListener('click', () => { card.querySelectorAll('.swatches i').forEach((x) => x.classList.remove('on')); sw.classList.add('on'); col = +sw.dataset.c; }));
        card.querySelector('.buy').addEventListener('click', () => {
          const d = VEH[card.dataset.id];
          if (!G.save.freeSpot()) return this.toast('Your garage is full!');
          if (!G.save.spend(d.price)) return this.toast(`You need ${fmtMoney(d.price)}`);
          G.save.garageAdd(d.id, col);
          this.toast(`🎉 ${d.name} delivered to your garage!`);
          bus.emit('sound', 'cash');
          this.closeDialog();
        });
      });
    }, true);
  }

  openElevator(cur, floors, cb) {
    const recs = G.save.data.garage;
    // the in-world panel (elevator.js); this garage's own cabin does the ride once you've picked
    if (G.elevator) {
      const opts = Array.from({ length: floors }, (_, f) => ({ f, label: `Floor ${f + 1}`, sub: f === cur ? 'you are here' : `${recs.filter((r) => r.floor === f).length}/10 cars`, ok: f !== cur, down: f < cur }));
      G.elevator.open({ title: 'Garage', opts, ride: false, onPick: (o) => cb(o.f) });
      return;
    }
    const html = `<h2>🛗 Elevator</h2><div class="floors">${Array.from({ length: floors }, (_, f) => {
      const n = recs.filter((r) => r.floor === f).length;
      return `<button class="floor${f === cur ? ' cur' : ''}" data-f="${f}">Floor ${f + 1}<small>${n}/10 cars</small></button>`;
    }).join('')}</div>`;
    this.dialog(html, (root) => root.querySelectorAll('.floor').forEach((b) => b.addEventListener('click', () => { this.closeDialog(); cb(+b.dataset.f); })));
  }

  openPause() {
    const s = G.save.data.settings;
    const opt = (k, v, label) => `<option value="${v}"${String(s[k]) === String(v) ? ' selected' : ''}>${label}</option>`;
    const html = `<h2>Paused</h2>
      <div class="settings">
        <label>Graphics <select data-k="quality">${opt('quality', 'auto', 'Auto')}${Object.keys(QUALITY).map((k) => opt('quality', k, QUALITY[k].name)).join('')}</select></label>
        <label>Frame cap <select data-k="fpsCap">${opt('fpsCap', 30, '30 (battery saver)')}${opt('fpsCap', 60, '60')}</select></label>
        <label>Look sensitivity <input type="range" min="0.3" max="2.5" step="0.1" data-k="sens" value="${s.sens}"></label>
        <label>Sound <input type="range" min="0" max="1" step="0.05" data-k="volume" value="${s.volume}"></label>
        <label>Radio <input type="range" min="0" max="1" step="0.05" data-k="music" value="${s.music}"></label>
        <label><input type="checkbox" data-k="voices"${s.voices !== false ? ' checked' : ''}> Voices (dialogue read aloud)</label>
        <label><input type="checkbox" data-k="invertY"${s.invertY ? ' checked' : ''}> Invert look Y</label>
        <label><input type="checkbox" data-k="aimAssist"${s.aimAssist ? ' checked' : ''}> Aim assist (always on for touch)</label>
        <label><input type="checkbox" data-k="flightAssist"${s.flightAssist ? ' checked' : ''}> Flight assist (planes level off by themselves)</label>
        <label><input type="checkbox" data-k="showFps"${s.showFps ? ' checked' : ''}> Show FPS</label>
      </div>
      <div class="row"><button data-close class="primary">Resume</button><button id="p-help">Controls</button><button id="p-quit">Save & quit</button></div>`;
    this.dialog(html, (root) => {
      root.querySelectorAll('[data-k]').forEach((inp) => inp.addEventListener('input', () => {
        const k = inp.dataset.k;
        s[k] = inp.type === 'checkbox' ? inp.checked : inp.type === 'range' ? +inp.value : inp.tagName === 'SELECT' && k === 'fpsCap' ? +inp.value : inp.value;
        G.save.dirty();
        if (k === 'quality') G.applyQuality();
        if (k === 'volume' || k === 'music') G.audio.setVolume();
        if (k === 'sens') G.input.sens = s.sens;
        if (k === 'voices' && !s.voices && G.voice) G.voice.stop();
      }));
      root.querySelector('#p-help').addEventListener('click', () => this.openHelp());
      root.querySelector('#p-quit').addEventListener('click', () => { G.save.write(); location.reload(); });
    });
  }

  openHelp() {
    this.dialog(`<h2>Controls</h2>
      <div class="help"><div><h3>⌨️ Keyboard + mouse</h3>
      <p><b>WASD</b> move / drive · <b>Mouse</b> look (click to lock) · <b>Shift</b> sprint<br>
      <b>Left click</b> shoot · <b>Right click</b> aim · <b>R</b> reload · <b>1-9</b> inventory · <b>Q / X / wheel</b> switch weapon<br>
      <b>F</b> enter / exit vehicle · <b>E</b> use / interact (hold to drill) · <b>Space</b> jump / handbrake<br>
      <b>Bikes:</b> <b>Shift</b> wheelie (lean back), <b>Space</b> stoppie (lean forward)<br>
      <b>Racing:</b> the <b>Miami Race</b> group chat drops a 🏁 pin before each race: get there within 5 minutes in a <b>Race Eligible</b> car (check the <b>Vehicle Info</b> app) and stop inside the glowing circle for 5 seconds. Tune it at an 🔧 Auto Shop.<br>
      <b>Planes:</b> <b>W/S</b> throttle, <b>A/D</b> bank (steer on the ground), <b>Shift</b> pull up, <b>Space</b> push down / brake<br>
      <b>Tab / P</b> phone · <b>M</b> map · <b>H</b> horn (siren in cop cars) · <b>V</b> camera · <b>C</b> look back · <b>Esc</b> pause</p></div>
      <div><h3>📱 Touch</h3><p>Left thumb: joystick. Right thumb: drag to look. Buttons appear when they're useful (enter car, use, wheelie...). Tap the minimap for the full map, tap the 📱 in the bar for the phone.</p>
      <h3>🎮 Gamepad</h3><p>Sticks move/look · RT fire/gas · LT aim · A jump · Y enter · X use · LB/RB weapons (wheelie/stoppie on bikes, pull up/dive in planes) · Start phone · Back map</p></div>
      <div><h3>💸 Making money</h3><p>Aim a gun at a cashier to rob a store. Banks have vaults: buy a drill on Zamazama. Wheelies and stoppies pay every second you stay on one wheel — better bikes pay more, but cops hate it. Missions are on your phone.</p></div></div>`, null, true);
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
    this.updateWarnings();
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
    this.hudT -= dt;
    if (this.hudT <= 0) {
      this.hudT = 0.1;
      this.el.hp.style.width = clamp(c.health / (G.player.maxHealth ? G.player.maxHealth() : 100) * 100, 0, 100) + '%';
      this.el.ar.style.width = clamp(c.armor, 0, 100) + '%';
      this.el.arBar.style.display = c.armor > 0 ? 'block' : 'none';
      const h = G.R.hour, hh = Math.floor(h), mm = Math.floor((h - hh) * 60);
      this.el.clock.textContent = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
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
    if (G.places.prompt) { ptxt = G.places.prompt.text; if (G.isTouch) ptxt = ptxt.replace(/Hold E\b/g, 'Hold 👆').replace(/\(E\)/g, ''); }
    else if (!c.vehicle && P.nearVehicle && P.state === 'alive') { const v = P.nearVehicle; ptxt = (v.driver ? 'Steal ' : 'Enter ') + v.def.name; key = 'F'; }
    if (ptxt !== this._ptxt || key !== this._pkey) {
      this._ptxt = ptxt; this._pkey = key;
      this.el.prompt.style.display = ptxt ? 'flex' : 'none';
      if (ptxt) this.el.prompt.innerHTML = `<span class="key">${G.isTouch ? (key === 'F' ? '🚗' : '👆') : key}</span><span class="txt">${escapeHtml(ptxt)}</span>`;
    }
    // robbery / drill progress
    if (this._robT > 0) {
      this._robT -= dt;
      const s = this._rob;
      this.el.progress.style.display = 'block';
      this.el.progress.querySelector('.label').textContent = s.label || (s.drill ? '🪛 Drilling the vault' : `💰 Robbing ${s.name} — keep aiming!`);
      this.el.progress.querySelector('i').style.width = (s.progress * 100) + '%';
    } else if (P.activity && P.activity.progress) {
      const a = P.activity;
      this.el.progress.style.display = 'block';
      this.el.progress.querySelector('.label').textContent = `💪 ${a.label} — move to stop`;
      this.el.progress.querySelector('i').style.width = clamp(a.t / a.dur * 100, 0, 100) + '%';
    } else this.el.progress.style.display = 'none';
    // crosshair
    this.el.cross.style.display = P.aiming ? 'block' : 'none';
    this.el.cross.classList.toggle('lock', !!P.aimTarget);
    // speedometer
    const v = c.vehicle;
    if (v && v.kind === 'plane' && v.vel) { this.el.speedo.style.display = 'block'; const alt = Math.max(0, v.y - Math.max(0, G.map.groundY(v.x, v.z))); this.el.speedo.innerHTML = `<b>${Math.round(v.vel.length() * 3.6)}</b><small>km/h</small><span class="pl">ALT ${Math.round(alt)} m · THR ${Math.round(v.thr * 100)}% · GEAR ${v.gearOk === false ? 'BROKEN' : v.gearDown ? (v.gearT > 0.95 ? 'DOWN' : '···') : (v.gearT < 0.05 ? 'UP' : '···')}</span>${!v.grounded && Math.abs(v.aoa || 0) > 0.24 ? '<span class="stall">STALL</span>' : ''}${v.broken ? '<span class="stall">ENGINE OUT</span>' : ''}`; }
    else if (v && v.def.fly) { this.el.speedo.style.display = 'block'; this.el.speedo.innerHTML = `<b>${Math.round(Math.hypot(v.vx, v.vz) * 3.6)}</b><small>km/h</small><span class="pl">ALT ${Math.round(Math.max(0, v.alt || 0))} m · ROTOR ${Math.round((v.spool || 0) * 100)}%${v.grounded ? ' · ON THE SKIDS' : ''}</span>${v.broken ? '<span class="stall">ENGINE OUT</span>' : ''}`; }
    else if (v) { this.el.speedo.style.display = 'block'; this.el.speedo.innerHTML = `<b>${Math.round(Math.abs(v.speed) * 3.6)}</b><small>km/h</small>${v.kind === 'car' && v.gear ? `<i class="gear">${v.reverse ? 'R' : v.gear}</i><span class="rpm"><i style="width:${Math.round(Math.min(1, (v.rpm || 0) / v.spec.redline) * 100)}%"></i></span>` : ''}${v.health < v.maxHealth * 0.3 ? '<em>🔥</em>' : ''}`; }
    else this.el.speedo.style.display = 'none';
    // wheelie gauge
    this.updateTrick(v);
    // touch context
    const pr = G.places.prompt, holdP = !!(pr && !pr.fn && HOLD_RX.test(pr.text));
    const dr = !!(G.bases && G.bases.drone); // flying a drone: the plane buttons climb/sink, the car button lands
    const rv = G.ride && G.ride.active ? G.ride.vehicle() : null; // riding along in a friend's car
    const vgun = !dr && !!(v || rv) && !!P.driveByGun(v || rv); // drive-by buttons
    G.input.setContext({ hold: holdP, veh: !!v || dr, bike: !!(v && (v.kind === 'bike' || v.def.hop || v.kind === 'plane' || v.def.fly)) || dr, plane: !!(v && v.kind === 'plane') || dr, fly: !!(v && v.def.fly), gun: P.isGun() && !v && !dr && !rv, vgun, pass: !!rv, near: !v && !rv && !!P.nearVehicle, use: !!(pr && pr.fn) || holdP || P.equipped === 'drill', foot: !v && !dr && !rv });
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
