// The Flamingo Casino is open: slots, blackjack, roulette, horse racing, five-card draw poker and the Lucky Wheel.
// Games are quick HTML dialogs; the 3D floor gets dealers, gamblers, a spinning prize wheel and a live race screen.
import * as THREE from './three.js';
import { G, bus, dist, rand, pick, fmtMoney, escapeHtml } from './game.js';
import { Character, CITIZENS } from './characters.js';
import { WEAPONS } from './weapons.js';

const BETS = [10, 50, 100, 500, 1000, 5000];
const money = () => G.save.data.money;
const stat = (won) => { const c = G.save.data.casino; if (won > 0) c.won += won; else c.lost -= won; G.save.dirty(); };
function betBar(cur, id = 'bet') {
  return `<div class="cbets" data-bets="${id}">${BETS.map((b) => `<button class="${b === cur ? 'on' : ''}" data-b="${b}" ${b > money() ? 'disabled' : ''}>${fmtMoney(b)}</button>`).join('')}</div>`;
}
function wireBets(root, set) { root.querySelectorAll('.cbets button').forEach((x) => x.addEventListener('click', () => { root.querySelectorAll('.cbets button').forEach((y) => y.classList.remove('on')); x.classList.add('on'); set(+x.dataset.b); })); }
const alive = (root) => root && root.isConnected;

// ---------------------------------------------------------------- cards
const SUITS = ['♠', '♥', '♦', '♣'], RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
function deck(n = 1) { const d = []; for (let k = 0; k < n; k++) for (const s of SUITS) for (let r = 0; r < 13; r++) d.push({ r, s }); for (let i = d.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [d[i], d[j]] = [d[j], d[i]]; } return d; }
const cardHtml = (c, hidden, held) => hidden ? '<span class="pcard back">🦩</span>' : `<span class="pcard${c.s === '♥' || c.s === '♦' ? ' red' : ''}${held ? ' held' : ''}">${RANKS[c.r]}<small>${c.s}</small></span>`;
function bjValue(h) { let v = 0, aces = 0; for (const c of h) { if (c.r === 12) { aces++; v += 11; } else v += c.r >= 8 ? 10 : c.r + 2; } while (v > 21 && aces) { v -= 10; aces--; } return v; }
// poker hand: [category, ...tiebreak]; 0 high card .. 8 straight flush (9 = royal)
export function pokerRank(h) {
  const rs = h.map((c) => c.r).sort((a, b) => b - a), flush = h.every((c) => c.s === h[0].s);
  const cnt = {}; for (const r of rs) cnt[r] = (cnt[r] || 0) + 1;
  const groups = Object.entries(cnt).map(([r, n]) => [n, +r]).sort((a, b) => b[0] - a[0] || b[1] - a[1]);
  const uniq = [...new Set(rs)];
  let straight = uniq.length === 5 && rs[0] - rs[4] === 4, top = rs[0];
  if (uniq.length === 5 && rs[0] === 12 && rs[1] === 3) { straight = true; top = 3; } // wheel A-2-3-4-5
  if (straight && flush) return [top === 12 ? 9 : 8, top];
  if (groups[0][0] === 4) return [7, groups[0][1], groups[1][1]];
  if (groups[0][0] === 3 && groups[1][0] === 2) return [6, groups[0][1], groups[1][1]];
  if (flush) return [5, ...rs];
  if (straight) return [4, top];
  if (groups[0][0] === 3) return [3, groups[0][1], ...groups.slice(1).map((g) => g[1])];
  if (groups[0][0] === 2 && groups[1][0] === 2) return [2, groups[0][1], groups[1][1], groups[2][1]];
  if (groups[0][0] === 2) return [1, groups[0][1], ...groups.slice(1).map((g) => g[1])];
  return [0, ...rs];
}
const HAND_NAMES = ['High card', 'Pair', 'Two pair', 'Three of a kind', 'Straight', 'Flush', 'Full house', 'Four of a kind', 'Straight flush', 'Royal flush'];
const cmpRank = (a, b) => { for (let i = 0; i < Math.max(a.length, b.length); i++) { const d = (a[i] || 0) - (b[i] || 0); if (d) return d; } return 0; };

// ---------------------------------------------------------------- the Lucky Wheel prizes
const PRIZES = [
  { label: '$500', w: 14, give: () => G.save.addMoney(500) }, { label: '$1,000', w: 12, give: () => G.save.addMoney(1000) },
  { label: 'SMG', w: 7, gun: 'smg' }, { label: '$2,500', w: 9, give: () => G.save.addMoney(2500) },
  { label: '3 Medkits', w: 10, give: () => { G.save.data.inv.medkits += 3; bus.emit('invChanged'); } }, { label: '$5,000', w: 6, give: () => G.save.addMoney(5000) },
  { label: 'Shotgun', w: 6, gun: 'shotgun' }, { label: '$500', w: 14, give: () => G.save.addMoney(500) },
  { label: 'NEON DIABLO', w: 1, car: ['supercar', 0xff2fa0] }, { label: '$10,000', w: 4, give: () => G.save.addMoney(10000) },
  { label: 'Rifle', w: 5, gun: 'rifle' }, { label: '$1,000', w: 12, give: () => G.save.addMoney(1000) },
  { label: 'HYPERION R1', w: 1.5, car: ['superbike', 0x29f0ff] }, { label: '$25,000', w: 1.5, give: () => G.save.addMoney(25000) },
  { label: 'RPG', w: 2, gun: 'rpg' }, { label: 'LOWRIDER', w: 2, car: ['lowrider', 0x7a1fa2] },
];
const SEG_COLS = ['#ff2fa0', '#29f0ff', '#ffd23f', '#3dff8b', '#b05cff', '#ff7b3a', '#ffffff', '#2bd46a'];
const HORSES = ['Flamingo Flash', 'Biscayne Blur', 'Calle Ocho', 'Mojito Mike', 'Neon Thunder', 'Lucky Lupe'];
const HORSE_COLS = ['#ff2fa0', '#29f0ff', '#ffd23f', '#3dff8b', '#ff7b3a', '#b05cff'];
const RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
const WHEEL_ORDER = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];

export class Casino {
  constructor(scene) {
    this.scene = scene;
    this.p = G.map.poi('casino');
    this.npcs = []; this.bet = 50; this.bjDeck = deck(6);
    if (!this.p || !this.p.games) return;
    // the Lucky Wheel (a canvas texture on a disc, facing the floor)
    const c = document.createElement('canvas'); c.width = c.height = 512;
    const x = c.getContext('2d'), n = PRIZES.length;
    for (let i = 0; i < n; i++) {
      x.beginPath(); x.moveTo(256, 256); x.arc(256, 256, 250, (i / n) * Math.PI * 2 - Math.PI / 2, ((i + 1) / n) * Math.PI * 2 - Math.PI / 2); x.closePath();
      x.fillStyle = SEG_COLS[i % SEG_COLS.length]; x.fill(); x.strokeStyle = '#2a1408'; x.lineWidth = 3; x.stroke();
      x.save(); x.translate(256, 256); x.rotate(((i + 0.5) / n) * Math.PI * 2); x.fillStyle = '#1a0a10'; x.font = 'bold 20px Arial'; x.textAlign = 'center'; x.fillText(PRIZES[i].label, 0, -170); x.restore();
    }
    x.beginPath(); x.arc(256, 256, 40, 0, Math.PI * 2); x.fillStyle = '#ffd23f'; x.fill();
    const [wx, wz] = this.p.wheelAt;
    this.wheel = new THREE.Mesh(new THREE.CircleGeometry(2.6, 48), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c) }));
    this.wheel.position.set(wx, 3.6, wz); this.wheel.rotation.order = 'YXZ'; this.wheel.rotation.y = this.p.yaw;
    const rim = new THREE.Mesh(new THREE.RingGeometry(2.6, 2.85, 48), new THREE.MeshBasicMaterial({ color: 0xffd23f }));
    rim.position.copy(this.wheel.position); rim.rotation.y = this.p.yaw; rim.position.y += 0;
    const ptr = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.5, 4), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    ptr.position.set(wx, 6.55, wz); ptr.rotation.z = Math.PI;
    for (const m of [this.wheel, rim, ptr]) scene.add(m);
    this.wheelSpin = null;
    // the horse racing screen
    this.scr = document.createElement('canvas'); this.scr.width = 512; this.scr.height = 160;
    this.scrTex = new THREE.CanvasTexture(this.scr);
    const sm = new THREE.Mesh(new THREE.PlaneGeometry(15.6, 4.8), new THREE.MeshBasicMaterial({ map: this.scrTex }));
    sm.position.set(this.p.screenAt[0], 4.9, this.p.screenAt[1]); sm.rotation.y = this.p.yaw;
    scene.add(sm);
    this.race = { t: 0, pos: HORSES.map(() => 0) }; this.scrT = 0;
  }

  inside() { const r = this.p && this.p.floorRect, pc = G.player.char; return !!r && pc.x > r.x0 && pc.x < r.x1 && pc.z > r.z0 && pc.z < r.z1 && pc.y < 7 && !G.player.interior; }

  update(dt) {
    if (!this.p || !this.p.games) return;
    const inside = this.inside(), pc = G.player.char;
    if (inside && !this.npcs.length) this.spawnFloor();
    else if (!inside && this.npcs.length && dist(this.p.cx, this.p.cz, pc.x, pc.z) > 80) { for (const c of this.npcs) G.npc.remove(c); this.npcs = []; }
    // wheel spin
    if (this.wheelSpin) {
      const s = this.wheelSpin; s.t += dt;
      const k = Math.min(1, s.t / s.dur), e = 1 - Math.pow(1 - k, 3);
      this.wheel.rotation.z = s.from + (s.to - s.from) * e;
      if (k >= 1) { this.wheelSpin = null; s.done(); }
    } else if (inside) this.wheel.rotation.z += dt * 0.05;
    // live race on the big screen
    if (inside) { this.scrT -= dt; if (this.scrT <= 0) { this.scrT = 0.08; this.drawScreen(); } }
    if (!inside || G.player.state !== 'alive' || pc.vehicle || G.ui.dialogOpen) return;
    for (const g of this.p.games) {
      if (dist(g.x, g.z, pc.x, pc.z) > 1.7) continue;
      const label = { slots: 'Play the slots', roulette: 'Play roulette', blackjack: 'Play blackjack', poker: 'Play poker', horses: 'Bet on the horses', wheel: 'Spin the Lucky Wheel', bar: 'Order a drink' }[g.type];
      G.places.setPrompt(label, () => this.open(g));
      break;
    }
  }
  drawScreen() {
    const x = this.scr.getContext('2d'), R = this.race;
    R.t += 0.08;
    if (R.t > 14) { R.t = 0; R.pos = HORSES.map(() => 0); }
    x.fillStyle = '#0a2a14'; x.fillRect(0, 0, 512, 160);
    x.fillStyle = '#e8e0c8'; x.fillRect(470, 0, 4, 160);
    for (let i = 0; i < 6; i++) {
      if (R.t > 1.5) R.pos[i] = Math.min(440, R.pos[i] + (2.2 + Math.random() * 3.2));
      const y = 14 + i * 24;
      x.fillStyle = 'rgba(255,255,255,0.08)'; x.fillRect(0, y + 10, 512, 1);
      x.fillStyle = HORSE_COLS[i]; x.fillRect(20 + R.pos[i], y, 26, 12); x.fillRect(42 + R.pos[i], y - 4, 8, 8);
      x.fillStyle = '#fff'; x.font = '10px Arial'; x.fillText(HORSES[i], 2, y + 9);
    }
    x.fillStyle = '#ffd23f'; x.font = 'bold 14px Arial'; x.fillText('FLAMINGO DOWNS · LIVE', 330, 154);
    this.scrTex.needsUpdate = true;
  }
  spawnFloor() {
    const add = (model, at, yaw, act, opt = {}) => {
      const c = new Character(model, at[0], at[1], yaw);
      c.y = opt.y !== undefined ? opt.y : 0.17; c.keep = true; c.noCash = true; c.invulnerable = true; c.friendly = true;
      const style = (Math.random() * 4) | 0;
      c.brain = { update: (dt) => { c.vx = c.vz = 0; c.yaw = yaw; if (opt.sit) { c.pose.activity = 'sit'; c.pose.style = style; return; } if (opt.react && Math.random() < dt * 0.05) c.react = 2; if (c.react > 0) { c.react -= dt; c.pose.activity = 'celebrate'; } else c.pose.activity = act; c.pose.style = style; } };
      G.npc.add(c); this.npcs.push(c);
    };
    for (const g of this.p.games) {
      if (g.dealer) add(pick(['cit04', 'cit01', 'cit08']), g.dealer, g.yaw, g.type === 'bar' ? 'listen' : 'count');
      if (g.type === 'slots' && Math.random() < 0.45) add(pick(CITIZENS), g.seat, g.yaw, 'sit', { sit: true });
      if ((g.type === 'roulette' || g.type === 'blackjack') && Math.random() < 0.7) add(pick(CITIZENS), [g.x + rand(-1.6, -1.0), g.z + rand(-0.2, 0.2)], g.yaw + Math.PI, 'think', { react: true });
      if (g.type === 'poker') for (const s of g.seats) add(pick(CITIZENS), s, g.yaw + Math.PI, 'sit', { sit: true });
    }
  }

  // ---------------------------------------------------------------- games
  open(g) {
    if (g.type === 'bar') return G.homes.openBar();
    const fn = { slots: this.slots, roulette: this.roulette, blackjack: this.blackjack, poker: this.poker, horses: this.horses, wheel: this.luckyWheel }[g.type];
    if (fn) fn.call(this);
  }
  head(title, sub) { return `<h2>${title}</h2><p class="muted">${sub} · You have <b class="cmoney">${fmtMoney(money())}</b></p>`; }
  refreshMoney(root) { const m = root.querySelector('.cmoney'); if (m) m.textContent = fmtMoney(money()); root.querySelectorAll('.cbets button').forEach((x) => { x.disabled = +x.dataset.b > money(); }); }

  slots() {
    const SYM = ['🍒', '🍋', '🔔', '⭐', '💎', '7️⃣', '🦩'], W = [6, 5, 4, 3, 2, 1, 0.6], PAY = { '🍒': 5, '🍋': 8, '🔔': 12, '⭐': 20, '💎': 40, '7️⃣': 80, '🦩': 250 };
    const roll = () => { let r = Math.random() * W.reduce((a, b) => a + b); for (let i = 0; i < SYM.length; i++) { r -= W[i]; if (r <= 0) return SYM[i]; } return SYM[0]; };
    let spinning = false;
    G.ui.dialog(`${this.head('🎰 Flamingo Slots', 'Three of a kind pays big. 🦩🦩🦩 = 250×')}
      <div class="reels"><span>🦩</span><span>🦩</span><span>🦩</span></div><div class="cmsg">Pick a bet and pull the lever</div>
      ${betBar(this.bet)}<div class="row"><button class="primary" id="spin">Spin</button></div>
      <p class="muted small">🍒×3 5× · 🍋×3 8× · 🔔×3 12× · ⭐×3 20× · 💎×3 40× · 7️⃣×3 80× · any two 🍒 2×</p>`, (root) => {
      wireBets(root, (b) => (this.bet = b));
      const reels = root.querySelectorAll('.reels span'), msg = root.querySelector('.cmsg');
      root.querySelector('#spin').addEventListener('click', () => {
        if (spinning) return;
        const bet = this.bet;
        if (!G.save.spend(bet)) { msg.textContent = 'Not enough cash'; return; }
        spinning = true; this.refreshMoney(root); bus.emit('sound', 'ui');
        const res = [roll(), roll(), roll()], t0 = performance.now();
        const tick = () => {
          if (!alive(root)) return;
          const t = performance.now() - t0;
          reels.forEach((r, i) => { if (t < 700 + i * 350) r.textContent = SYM[(Math.random() * SYM.length) | 0]; else r.textContent = res[i]; });
          if (t < 700 + 2 * 350 + 50) return requestAnimationFrame(tick);
          let win = 0;
          if (res[0] === res[1] && res[1] === res[2]) win = bet * PAY[res[0]];
          else if (res.filter((s) => s === '🍒').length === 2) win = bet * 2;
          if (win) { G.save.addMoney(win); msg.innerHTML = `<b class="win">WIN ${fmtMoney(win)}!</b>`; bus.emit('sound', 'cash'); if (win >= bet * 40) G.ui.bigText('JACKPOT', '#ffd23f', `+${fmtMoney(win)}`); }
          else msg.textContent = 'No luck. Again?';
          stat(win - bet); spinning = false; this.refreshMoney(root);
        };
        requestAnimationFrame(tick);
      });
    }, true);
  }

  blackjack() {
    let st = null;
    const draw = () => { if (this.bjDeck.length < 30) this.bjDeck = deck(6); return this.bjDeck.pop(); };
    G.ui.dialog(`${this.head('🃏 Blackjack', 'Dealer stands on 17. Blackjack pays 3:2')}
      <div class="bj"><div class="bjrow"><small>Dealer</small><div id="dh"></div><b id="dv"></b></div><div class="bjrow"><small>You</small><div id="ph"></div><b id="pv"></b></div></div>
      <div class="cmsg">Place a bet</div>${betBar(this.bet)}
      <div class="row"><button class="primary" id="deal">Deal</button><button id="hit" disabled>Hit</button><button id="stand" disabled>Stand</button><button id="dbl" disabled>Double</button></div>`, (root) => {
      wireBets(root, (b) => (this.bet = b));
      const $ = (s) => root.querySelector(s), msg = $('.cmsg');
      const render = (hide) => {
        $('#dh').innerHTML = st.d.map((c, i) => cardHtml(c, hide && i === 1)).join(''); $('#ph').innerHTML = st.p.map((c) => cardHtml(c)).join('');
        $('#pv').textContent = bjValue(st.p); $('#dv').textContent = hide ? '?' : bjValue(st.d);
      };
      const buttons = (on) => { $('#hit').disabled = $('#stand').disabled = !on; $('#dbl').disabled = !on || st.p.length > 2 || money() < st.bet; $('#deal').disabled = on; };
      const finish = (msgTxt, mult) => {
        render(false); buttons(false);
        const back = Math.round(st.bet * mult);
        if (back) G.save.addMoney(back);
        stat(back - st.bet); msg.innerHTML = msgTxt; if (mult > 1) bus.emit('sound', 'cash');
        this.refreshMoney(root);
      };
      const dealerPlay = () => {
        while (bjValue(st.d) < 17) st.d.push(draw());
        const p = bjValue(st.p), d = bjValue(st.d);
        if (d > 21) finish(`<b class="win">Dealer busts. You win ${fmtMoney(st.bet * 2)}</b>`, 2);
        else if (p > d) finish(`<b class="win">${p} beats ${d}. You win ${fmtMoney(st.bet * 2)}</b>`, 2);
        else if (p === d) finish('Push. Bet returned.', 1);
        else finish(`Dealer ${d}. House wins.`, 0);
      };
      $('#deal').addEventListener('click', () => {
        const bet = this.bet;
        if (!G.save.spend(bet)) { msg.textContent = 'Not enough cash'; return; }
        st = { bet, p: [draw(), draw()], d: [draw(), draw()] };
        render(true); buttons(true); this.refreshMoney(root); msg.textContent = 'Hit or stand?';
        const pb = bjValue(st.p) === 21, db = bjValue(st.d) === 21;
        if (pb || db) finish(pb && db ? 'Both blackjack. Push.' : pb ? `<b class="win">BLACKJACK! ${fmtMoney(st.bet * 2.5)}</b>` : 'Dealer blackjack.', pb && db ? 1 : pb ? 2.5 : 0);
      });
      $('#hit').addEventListener('click', () => { st.p.push(draw()); render(true); if (bjValue(st.p) > 21) finish(`Bust with ${bjValue(st.p)}.`, 0); else if (bjValue(st.p) === 21) dealerPlay(); else buttons(true); });
      $('#stand').addEventListener('click', () => dealerPlay());
      $('#dbl').addEventListener('click', () => { if (!G.save.spend(st.bet)) return; st.bet *= 2; st.p.push(draw()); render(true); if (bjValue(st.p) > 21) finish(`Bust with ${bjValue(st.p)}.`, 0); else dealerPlay(); });
    }, true);
  }

  roulette() {
    const BETS_R = [['red', 'Red', 2], ['black', 'Black', 2], ['odd', 'Odd', 2], ['even', 'Even', 2], ['low', '1–18', 2], ['high', '19–36', 2], ['d1', '1st 12', 3], ['d2', '2nd 12', 3], ['d3', '3rd 12', 3], ['num', 'Number', 36]];
    let choice = 'red', spinning = false;
    G.ui.dialog(`${this.head('🎡 Roulette', 'European wheel, single zero')}
      <canvas id="rw" width="220" height="220" class="rwheel"></canvas><div class="cmsg">Choose a bet</div>
      <div class="chips rbets">${BETS_R.map(([k, l, m]) => `<button data-k="${k}" class="${k === choice ? 'on' : ''}">${l} <small>${m - 1}:1</small></button>`).join('')}<input id="rnum" type="number" min="0" max="36" value="17"></div>
      ${betBar(this.bet)}<div class="row"><button class="primary" id="rspin">Spin</button></div>`, (root) => {
      wireBets(root, (b) => (this.bet = b));
      const cv = root.querySelector('#rw'), x = cv.getContext('2d'), msg = root.querySelector('.cmsg');
      const drawWheel = (ang, ball) => {
        x.clearRect(0, 0, 220, 220);
        const n = WHEEL_ORDER.length;
        for (let i = 0; i < n; i++) {
          const a0 = ang + (i / n) * Math.PI * 2, a1 = ang + ((i + 1) / n) * Math.PI * 2, v = WHEEL_ORDER[i];
          x.beginPath(); x.moveTo(110, 110); x.arc(110, 110, 104, a0, a1); x.closePath();
          x.fillStyle = v === 0 ? '#0f8a3a' : RED.has(v) ? '#c0392b' : '#151515'; x.fill();
          x.save(); x.translate(110, 110); x.rotate((a0 + a1) / 2); x.fillStyle = '#fff'; x.font = 'bold 9px Arial'; x.textAlign = 'center'; x.fillText(String(v), 90, 3); x.restore();
        }
        x.beginPath(); x.arc(110, 110, 62, 0, Math.PI * 2); x.fillStyle = '#5a2a12'; x.fill(); x.beginPath(); x.arc(110, 110, 18, 0, Math.PI * 2); x.fillStyle = '#c9a75a'; x.fill();
        if (ball !== undefined) { x.beginPath(); x.arc(110 + Math.cos(ball) * 76, 110 + Math.sin(ball) * 76, 5, 0, Math.PI * 2); x.fillStyle = '#fff'; x.fill(); }
      };
      drawWheel(0);
      root.querySelectorAll('.rbets [data-k]').forEach((b) => b.addEventListener('click', () => { choice = b.dataset.k; root.querySelectorAll('.rbets [data-k]').forEach((y) => y.classList.toggle('on', y === b)); }));
      root.querySelector('#rnum').addEventListener('keydown', (e) => e.stopPropagation());
      root.querySelector('#rspin').addEventListener('click', () => {
        if (spinning) return;
        const bet = this.bet, num = Math.max(0, Math.min(36, +root.querySelector('#rnum').value | 0));
        if (!G.save.spend(bet)) { msg.textContent = 'Not enough cash'; return; }
        spinning = true; this.refreshMoney(root);
        const idx = (Math.random() * WHEEL_ORDER.length) | 0, v = WHEEL_ORDER[idx], n = WHEEL_ORDER.length;
        // land the ball (top, -90°) on pocket idx
        const target = -Math.PI / 2 - ((idx + 0.5) / n) * Math.PI * 2 + Math.PI * 2 * 6, t0 = performance.now(), D = 3400;
        const tick = () => {
          if (!alive(root)) return;
          const k = Math.min(1, (performance.now() - t0) / D), e = 1 - Math.pow(1 - k, 3);
          drawWheel(target * e, -Math.PI / 2 + (1 - e) * 14);
          if (k < 1) return requestAnimationFrame(tick);
          const m = BETS_R.find((b) => b[0] === choice)[2];
          const hit = v !== 0 && ({ red: RED.has(v), black: !RED.has(v), odd: v % 2 === 1, even: v % 2 === 0, low: v <= 18, high: v >= 19, d1: v <= 12, d2: v > 12 && v <= 24, d3: v > 24, num: false }[choice]) || (choice === 'num' && v === num);
          const win = hit ? bet * m : 0;
          if (win) { G.save.addMoney(win); bus.emit('sound', 'cash'); }
          msg.innerHTML = `<b style="color:${v === 0 ? '#3dff8b' : RED.has(v) ? '#ff5a4a' : '#fff'}">${v}</b> · ${win ? `<b class="win">You win ${fmtMoney(win)}</b>` : 'House wins'}`;
          stat(win - bet); spinning = false; this.refreshMoney(root);
        };
        requestAnimationFrame(tick);
      });
    }, true);
  }

  horses() {
    // fresh odds every race; win chance follows the odds with a house edge
    const odds = [2, 3, 4, 6, 9, 14].sort(() => Math.random() - 0.5);
    let pickH = 0, racing = false;
    G.ui.dialog(`${this.head('🏇 Flamingo Downs', 'Pick a horse. Pays the odds')}
      <div class="horses">${HORSES.map((h, i) => `<button data-h="${i}" class="${i === 0 ? 'on' : ''}"><i style="background:${HORSE_COLS[i]}"></i>${escapeHtml(h)} <b>${odds[i]}:1</b></button>`).join('')}</div>
      <canvas id="hr" width="300" height="150" class="hrace"></canvas><div class="cmsg">Pick a horse and a bet</div>${betBar(this.bet)}
      <div class="row"><button class="primary" id="go">Start the race</button></div>`, (root) => {
      wireBets(root, (b) => (this.bet = b));
      root.querySelectorAll('[data-h]').forEach((b) => b.addEventListener('click', () => { pickH = +b.dataset.h; root.querySelectorAll('[data-h]').forEach((y) => y.classList.toggle('on', y === b)); }));
      const cv = root.querySelector('#hr'), x = cv.getContext('2d'), msg = root.querySelector('.cmsg');
      root.querySelector('#go').addEventListener('click', () => {
        if (racing) return;
        const bet = this.bet;
        if (!G.save.spend(bet)) { msg.textContent = 'Not enough cash'; return; }
        racing = true; this.refreshMoney(root);
        const pw = odds.map((o) => 1 / (o + 1)), tot = pw.reduce((a, b) => a + b) * 1.08;
        let r = Math.random() * tot, winner = 5; for (let i = 0; i < 6; i++) { r -= pw[i]; if (r <= 0) { winner = i; break; } }
        const pos = HORSES.map(() => 0), sp = HORSES.map((_, i) => (i === winner ? 1.0 : rand(0.86, 0.97)));
        const t0 = performance.now();
        const tick = () => {
          if (!alive(root)) return;
          const t = (performance.now() - t0) / 1000;
          x.fillStyle = '#0a5a2a'; x.fillRect(0, 0, 300, 150); x.fillStyle = '#fff'; x.fillRect(270, 0, 3, 150);
          let done = false;
          for (let i = 0; i < 6; i++) {
            pos[i] = Math.min(250, pos[i] + sp[i] * (1.2 + Math.sin(t * 6 + i * 2) * 0.4 + Math.random() * 0.5));
            if (pos[i] >= 250 && i === winner) done = true;
            const y = 10 + i * 23; x.fillStyle = HORSE_COLS[i]; x.fillRect(10 + pos[i], y, 20, 10); x.fillRect(28 + pos[i], y - 3, 7, 7);
          }
          if (!done) return requestAnimationFrame(tick);
          const win = winner === pickH ? bet * (odds[winner] + 1) : 0;
          if (win) { G.save.addMoney(win); bus.emit('sound', 'cash'); }
          msg.innerHTML = `${escapeHtml(HORSES[winner])} wins! ${win ? `<b class="win">You collect ${fmtMoney(win)}</b>` : 'Better luck next race.'}`;
          stat(win - bet); racing = false; this.refreshMoney(root);
        };
        requestAnimationFrame(tick);
      });
    }, true);
  }

  poker() {
    // five-card draw against the dealer: ante, hold, draw once, best hand wins + a bonus for big hands
    const BONUS = { 4: 1, 5: 2, 6: 3, 7: 10, 8: 25, 9: 100 };
    let st = null;
    G.ui.dialog(`${this.head('♠️ Fuera Draw Poker', 'Five-card draw vs. the dealer. Tap cards to hold, then draw')}
      <div class="bj"><div class="bjrow"><small>Dealer</small><div id="dh"></div><b id="dv"></b></div><div class="bjrow"><small>You</small><div id="ph" class="tap"></div><b id="pv"></b></div></div>
      <div class="cmsg">Ante up</div>${betBar(this.bet)}
      <div class="row"><button class="primary" id="deal">Deal</button><button id="draw" disabled>Draw</button></div>
      <p class="muted small">Bonus on a win: straight +1× · flush +2× · full house +3× · quads +10× · straight flush +25× · royal +100×</p>`, (root) => {
      wireBets(root, (b) => (this.bet = b));
      const $ = (s) => root.querySelector(s), msg = $('.cmsg');
      const render = (showDealer) => {
        $('#ph').innerHTML = st.p.map((c, i) => `<span data-i="${i}">${cardHtml(c, false, st.hold[i])}</span>`).join('');
        $('#dh').innerHTML = st.d.map((c) => cardHtml(c, !showDealer)).join('');
        $('#pv').textContent = HAND_NAMES[pokerRank(st.p)[0]]; $('#dv').textContent = showDealer ? HAND_NAMES[pokerRank(st.d)[0]] : '';
        root.querySelectorAll('#ph [data-i]').forEach((el) => el.addEventListener('click', () => { if (st.phase !== 'hold') return; st.hold[+el.dataset.i] = !st.hold[+el.dataset.i]; render(false); }));
      };
      $('#deal').addEventListener('click', () => {
        const bet = this.bet;
        if (!G.save.spend(bet)) { msg.textContent = 'Not enough cash'; return; }
        const dk = deck(1);
        st = { bet, dk, p: dk.splice(0, 5), d: dk.splice(0, 5), hold: [false, false, false, false, false], phase: 'hold' };
        render(false); $('#deal').disabled = true; $('#draw').disabled = false; msg.textContent = 'Tap the cards you want to keep'; this.refreshMoney(root);
      });
      $('#draw').addEventListener('click', () => {
        if (!st || st.phase !== 'hold') return;
        st.p = st.p.map((c, i) => (st.hold[i] ? c : st.dk.pop()));
        // the dealer keeps pairs or better, otherwise his two highest cards
        const dr = pokerRank(st.d);
        if (dr[0] < 1) { const keep = [...st.d].sort((a, b) => b.r - a.r).slice(0, 2); st.d = keep.concat([st.dk.pop(), st.dk.pop(), st.dk.pop()]); }
        else if (dr[0] === 1 || dr[0] === 3) { const pr = dr[1]; st.d = st.d.filter((c) => c.r === pr).concat(st.d.filter((c) => c.r !== pr).map(() => st.dk.pop())); }
        st.phase = 'done'; st.hold = st.hold.map(() => false);
        const pr = pokerRank(st.p), drk = pokerRank(st.d), cmp = cmpRank(pr, drk);
        render(true);
        let back = 0;
        if (cmp > 0) back = st.bet * (2 + (BONUS[pr[0]] || 0));
        else if (cmp === 0) back = st.bet;
        if (back) G.save.addMoney(back);
        msg.innerHTML = cmp > 0 ? `<b class="win">${HAND_NAMES[pr[0]]} wins ${fmtMoney(back)}</b>` : cmp === 0 ? 'Split pot. Ante back.' : `Dealer's ${HAND_NAMES[drk[0]].toLowerCase()} wins.`;
        if (cmp > 0) bus.emit('sound', 'cash');
        stat(back - st.bet); $('#deal').disabled = false; $('#draw').disabled = true; this.refreshMoney(root);
      });
    }, true);
  }

  luckyWheel() {
    const d = G.save.data, day = d.day || 0, used = d.casino.wheelDay === day;
    G.ui.dialog(`<h2>🎡 The Lucky Wheel</h2><p class="muted">One free spin every day. Cash, guns, and the top prizes: a Neon Diablo, a Hyperion R1 and a lowrider.</p>
      <div class="cmsg">${used ? 'You already spun today. Come back tomorrow (in-game).' : 'Feeling lucky?'}</div>
      <div class="row"><button class="primary" id="lw" ${used || this.wheelSpin ? 'disabled' : ''}>Spin the wheel</button></div>`, (root) => {
      const b = root.querySelector('#lw');
      if (b) b.addEventListener('click', () => {
        if (d.casino.wheelDay === day || this.wheelSpin) return;
        d.casino.wheelDay = day; G.save.dirty();
        const tw = PRIZES.reduce((a, q) => a + q.w, 0);
        let r = Math.random() * tw, idx = 0; for (let i = 0; i < PRIZES.length; i++) { r -= PRIZES[i].w; if (r <= 0) { idx = i; break; } }
        const n = PRIZES.length, cur = this.wheel.rotation.z;
        // canvas segment i is centred at angle (i+0.5)/n clockwise from the top; rotate so it lands under the pointer
        const segAng = ((idx + 0.5) / n) * Math.PI * 2, base = cur - (cur % (Math.PI * 2));
        const to = base + Math.PI * 2 * 5 + segAng;
        G.ui.closeDialog(); G.ui.toast('🎡 Round and round it goes...');
        bus.emit('sound', 'ui');
        this.wheelSpin = { t: 0, dur: 5.5, from: cur, to, done: () => this.givePrize(PRIZES[idx]) };
      });
    });
  }
  givePrize(p) {
    const inv = G.save.data.inv;
    if (p.give) p.give();
    if (p.gun) { const w = WEAPONS[p.gun]; inv.weapons[p.gun] = inv.weapons[p.gun] || { mag: w.mag, reserve: 0 }; inv.weapons[p.gun].reserve += w.ammo; bus.emit('invChanged'); }
    if (p.car) { const rec = G.save.garageAdd(p.car[0], p.car[1]); if (!rec) G.ui.toast('Your garage is full, so the casino paid $20,000 instead'); if (!rec) G.save.addMoney(20000); }
    G.save.dirty();
    G.ui.bigText(p.car ? 'JACKPOT' : 'WINNER', '#ffd23f', p.car ? `${p.label} is in your garage!` : p.label);
    bus.emit('sound', p.car ? 'passed' : 'cash');
  }
}
