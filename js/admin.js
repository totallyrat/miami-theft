// Admin cheats: tap the dynamic island at the top of the phone 10 times in a row. A window opens with:
//  god mode, passing story chapters (each storyline), unlocking every estate, any vehicle for free, and money.
// Everything here only changes your own save (online, other players are unaffected).
import { G, bus, fmtMoney, escapeHtml } from './game.js';
import { VEH } from './vehicles.js';
import { AIRPORT, AIRFIELDS } from './map.js';
import { UPGRADES } from './bases.js';
import { CHAPTERS } from './milops.js';
import { eotrSave } from './tonytower.js';
import { SCORES } from './scores.js';
import { PARTS } from './ironveil.js';

const TABS = [['god', '🛡️ God mode'], ['story', '📖 Stories'], ['estates', '🏙️ Estates'], ['cars', '🚗 Vehicles'], ['money', '💰 Money'], ['music', '🎵 Music']];
const GARAGE_KINDS = new Set(['car', 'bike', 'tank']);
const KIND_NAME = { car: 'Cars', bike: 'Bikes', tank: 'Tanks', heli: 'Helicopters', plane: 'Planes' };

export class Admin {
  constructor() {
    this.taps = 0; this.lastTap = 0; this.tab = 'god';
    this.applyGod();
  }
  // the secret knock: 10 quick taps on the dynamic island
  tap() {
    const now = Date.now();
    if (now - this.lastTap > 1500) this.taps = 0;
    this.lastTap = now;
    this.taps++;
    if (this.taps >= 10) { this.taps = 0; this.open(); }
  }
  open() {
    if (G.phone.open) G.phone.toggle(false);
    bus.emit('sound', 'ui');
    this.render();
  }
  render() {
    const html = `<h2>🛠️ Admin cheats</h2>
      <div class="adm-tabs">${TABS.map(([k, l]) => `<button class="adm-tab${k === this.tab ? ' on' : ''}" data-tab="${k}">${l}</button>`).join('')}</div>
      <div class="adm-body">${this['t_' + this.tab]()}</div>`;
    G.ui.dialog(html, (root) => this.mount(root), true);
  }
  mount(root) {
    root.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { this.tab = b.dataset.tab; this.render(); }));
    root.querySelectorAll('[data-do]').forEach((b) => b.addEventListener('click', () => { if (this.act(b.dataset.do, b.dataset.v, root) === 'close') G.ui.closeDialog(); else this.render(); }));
    const inp = root.querySelector('#admmoney');
    if (inp) {
      G.input.blockKeys = true;
      inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { this.act('money', inp.value); this.render(); } });
    }
    const q = root.querySelector('#admsearch');
    if (q) {
      G.input.blockKeys = true;
      q.value = this.search || '';
      q.addEventListener('keydown', (e) => e.stopPropagation());
      q.addEventListener('input', () => { this.search = q.value; const list = root.querySelector('.adm-cars'); if (list) list.innerHTML = this.carRows(); this.mount(root.querySelector('.adm-cars')); });
    }
  }

  // ---------------------------------------------------------------- tabs
  // every score with its versions: tap through them and hear how one slides into the next
  t_music() {
    const D = G.audio.director, on = D && D.demo; if (!D) return '<div class="adm-card"><div><b>No sound yet</b><small>Tap once more, the browser has to let it in first.</small></div></div>';
    const N = { heat: ['Trouble', { shock: 'What did you do', guilt: 'Guilt', watch: 'They were called', chase1: 'Police, 1-2 stars', chase2: 'Police, 3-4 stars', chase3: 'Police, 5-6 stars', search: 'They lost you', lost: 'Got away' }], casino: ['Casino Heist'], gov: ['Government Raid'], mia: ['MIA Infiltration'], island: ['The Big One'], bunker: ["Voss's Bunker"], ai: ['The AI Takedown'], road: ['End of the Road'], ironveil: ['The Ironveil jobs', { hunt: 'The signal', sus: 'Radar', vault: 'NOBODY' }], meeting: ['The Annual Meeting', { bench: 'A bench', down: 'B7', lunch: 'Lunch for six', chair: 'The sixth chair', letter: 'Signed, G.', vote: 'A motion', rise: 'Going up', rise2: 'Lobby', shaft: 'Between floors', drop: 'Going down', heavy: 'Too heavy', roof: "One o'clock", jump: 'Half each', bay: 'Eleven sandwiches', bay2: 'Round the point', beach: 'X marks the spot', count: 'One, two, nine', dog: 'Biscuit', shop: 'Three months later', window: 'A window', last: 'An order', equal: 'Equal', end: 'After' }], auction: ['Going Once', { floor: 'The auction', tense: 'Going twice', sign: 'Lot 88', stand: 'He stands up', hush: 'Hendrik', fight: 'No refunds', fight2: 'Lot 96', roof: 'The roof', sling: 'Air freight', sling2: 'More of them', equal: 'Five letters', table: 'The black box', end: 'B7' }], cold: ['Cold Storage', { van: 'The truck', hall: 'The freezer', hall2: 'More of them', frost: 'Minus forty', run: 'Out', serve: 'The chase', serve2: 'Faster', crash: 'The door', holt: 'Holt', count: 'He counts', lift: 'The magnet', air: 'In the air', drives: 'The password', open: 'Open', name: 'Priya', end: 'After' }], express: ['Insider Trading', { roof: 'The roof', aisle: 'The aisle', aisle2: 'Quiet carriage', gap: 'The gap', first: 'First class', brakes: 'No brakes', air: 'Closer', split: 'The lever', priya: 'Priya', heli: 'At the window', cab: 'The cab', chute: 'Later', brake: 'Stopping', phew: 'A cup of coffee', table: 'The window', chairs: 'Meridian', six: 'The chair', end: 'After' }], margin: ['Margin Call', { office: 'The office', empty: 'The safe', raid: 'The elevator', raid2: 'More of them', floor: 'Trading floor', floor2: 'Last wave', lift: 'Out of the window', lift2: 'On ropes', stuck: 'The red part', fall: 'The fall', chase: 'Fifth Avenue', chase2: 'Roadblock', beach: 'Agent Holt', fly: 'Out of town', sign: 'The sign', dark: 'An old clap', hollow: 'Planning Room', news: 'Bad news', sum: 'A schedule', end: 'A small city' }], race: ['Races', { grid: 'Grid', a: 'Start', b: 'Middle', last: 'Final lap', win: 'Podium', lose: 'Not today' }], job: ['Missions'], coast: ['City by day', { a: '1', b: '2', c: '3', b2: '4' }], neon: ['City by night', { a: '1', b: '2', c: '3', d: '4' }], keys: ['The Keys', { a: '1', b: '2', c: '3', b2: '4' }], glades: ['The Everglades', { a: '1', b: '2', c: '3' }], deepblue: ['Under water', { a: 'Calm', danger: 'Shark' }], sky: ['In the air', { a: 'Low', b: 'High', fall: 'Falling', open: 'Parachute' }] };
    const V = { plan: 'Plan', drive: 'On the way', sea: 'By sea', fly: 'In the air', stealth: 'Quiet', sus: 'Suspicion', vault: 'The vault', loud: 'Loud', escape: 'Escape', plane: 'The plane', win: 'Done', fail: 'Failed', talk: 'LUMEN talks', sad: 'The visit', calm: 'Calm', tense: 'Tense', fight: 'Fight' };
    return `<div class="adm-card"><div><b>${on ? 'Playing: ' + N[on[0]][0] : 'Hear the scores'}</b><small>Pick a version, then another one of the same score: it changes on the beat, without a break.</small></div>${on ? '<button class="adm-sw on" data-do="score" data-v="">Stop</button>' : ''}</div>`
      + Object.keys(N).map((k) => `<div class="adm-card adm-score"><b>${N[k][0]}</b><span>${Object.keys(SCORES[k].vars).map((v) => `<button class="adm-b${on && on[0] === k && on[1] === v ? '' : ' ghost'}" data-do="score" data-v="${k}:${v}">${(N[k][1] && N[k][1][v]) || V[v] || v}</button>`).join('')}</span></div>`).join('');
  }
  t_god() {
    const s = G.save.data.settings;
    return `<div class="adm-card"><div><b>God mode</b><small>You can't be hurt or knocked out. Explosions, bullets, falls and crashes do nothing to you.</small></div>
        <button class="adm-sw${s.god ? ' on' : ''}" data-do="god">${s.god ? 'ON' : 'OFF'}</button></div>
      <div class="adm-card"><div><b>Heal up</b><small>Full health and a fresh vest.</small></div><button class="adm-b" data-do="heal">Heal</button></div>
      <div class="adm-card"><div><b>Lose the cops</b><small>Clears your wanted level right now.</small></div><button class="adm-b" data-do="stars" ${G.police.stars ? '' : 'disabled'}>Clear ${'★'.repeat(G.police.stars) || 'stars'}</button></div>
      ${G.hollow && G.hollow.open ? `<div class="adm-card"><div><b>Go to the Hollow</b><small>Jeffery's bunker in the Everglades (no roads lead there). Opens with Equalix chapter 11.</small></div><button class="adm-b" data-do="hollow">Go</button></div>` : ''}`;
  }
  t_story() {
    if (!G.story) return '<p class="muted">Stories are not loaded.</p>';
    const busy = G.scenes && G.scenes.running || G.cutscene && G.cutscene.active;
    return (busy ? '<p class="ar-why">⚠ Wait for the scene to finish</p>' : '') + G.story.lines.map((L) => {
      const n = L.chapters.length, k = Math.min(L.chapter, n), cur = L.current;
      const active = G.missions.active && G.missions.active.def.line === L.key;
      return `<div class="adm-card"><div><b>${escapeHtml(L.name)}</b> <span class="adm-k">${k}/${n}</span>
          <small>${L.done ? 'Complete ✓' : `Next: ${escapeHtml(cur.title)} (${fmtMoney(cur.pay)})${active ? ' · in progress' : ''}${!L.unlocked ? ' · still locked' : ''}`}</small></div>
        <div class="adm-btns"><button class="adm-b" data-do="pass" data-v="${L.key}" ${L.done || busy ? 'disabled' : ''}>Pass chapter</button>
        <button class="adm-b ghost" data-do="passall" data-v="${L.key}" ${L.done || busy ? 'disabled' : ''}>Pass all</button>
        <button class="adm-b ghost" data-do="replaymenu" data-v="${L.key}" ${busy ? 'disabled' : ''}>↺ Replay${this.replayOpen === L.key ? ' ▴' : ''}</button></div></div>`
        + (this.replayOpen === L.key ? this.replayList(L.chapters.map((c) => c.title), 'replay', L.key) : '');
    }).join('') + this.nitCard(busy) + this.milCard(busy) + this.aiCard(busy) + this.ironCard(busy) + '<p class="muted">Passing a chapter pays it out, unlocks its rewards and opens the next one straight away. Replay takes your progress back to the chapter you pick: everything after it has to be played again (or passed again here).</p>';
  }
  // the chapter list under a storyline: tap one to go back to it
  replayList(titles, what, key) {
    return `<div class="adm-replay"><small>Pick where to start. You'll be put next to its marker, just walk in.</small>
      ${titles.map((t, i) => `<button class="adm-b ghost" data-do="${what}" data-v="${key}:${i}">${i ? `▶ ${i + 1}. ${escapeHtml(t)}` : `⟲ Start over · 1. ${escapeHtml(t)}`}</button>`).join('')}</div>`;
  }
  milCard(busy) {
    const d = G.save.data, n = CHAPTERS.length, k = Math.min(d.milStory || 0, n), done = k >= n, cur = CHAPTERS[Math.min(k, n - 1)];
    const active = G.missions.active && G.missions.active.def.mil;
    return `<div class="adm-card"><div><b>🎖️ Military Ops</b> <span class="adm-k">${k}/${n}</span>
        <small>${done ? 'Complete ✓' : `Next: ${escapeHtml(cur.title)} (${fmtMoney(cur.pay)})${active ? ' · in progress' : ''}${!(d.bases || []).length ? ' · starts at your base' : ''}`}</small></div>
      <div class="adm-btns"><button class="adm-b" data-do="milpass" ${done || busy ? 'disabled' : ''}>Pass chapter</button>
      <button class="adm-b ghost" data-do="milpassall" ${done || busy ? 'disabled' : ''}>Pass all</button>
      <button class="adm-b ghost" data-do="replaymenu" data-v="mil" ${busy ? 'disabled' : ''}>↺ Replay${this.replayOpen === 'mil' ? ' ▴' : ''}</button></div></div>`
      + (this.replayOpen === 'mil' ? this.replayList(CHAPTERS.map((c) => c.title), 'milreplay', 'mil').replace("You'll be put next to its marker, just walk in.", "It's back on your base's ops board.") : '');
  }
  // The AI Takedown only happens once: this puts it back on the board (to see the other ending)
  aiCard(busy) {
    const d = G.save.data, A = G.aitakedown;
    if (!A) return '';
    const st = d.aiDone === 'spared' ? 'Done ✓ · you let Voss go' : d.aiDone === 'shot' ? 'Done ✓ · you had Voss arrested' : A.run ? 'In progress' : 'Not done yet · it\'s on your warehouse heist board';
    return `<div class="adm-card"><div><b>🤖 The AI Takedown</b><small>${st}</small></div>
      <div class="adm-btns"><button class="adm-b ghost" data-do="aireset" ${!d.aiDone || busy || A.run ? 'disabled' : ''}>Reset (play again)</button></div></div>`;
  }
  // The Ironveil jobs: any part, right now. Gives you a club and the ship if you haven't got them, and puts you in the hangar
  ironCard(busy) {
    const I = G.ironveil, n = I.rec.done; return `<div class="adm-card"><div><b>The Ironveil jobs</b> <span class="adm-k">${n}/3</span><small>${I.run ? 'In progress' : 'Puts you in the Sky Hangar and starts the briefing. You get a club and the ship if you don\'t have them'}</small></div>
      <div class="adm-btns">${PARTS.map((p) => `<button class="adm-b" data-do="iron" data-v="${p.n}" ${busy || I.run ? 'disabled' : ''}>${p.n}. ${p.name}</button>`).join('')}<button class="adm-b ghost" data-do="iron" data-v="0" ${!n || I.run ? 'disabled' : ''}>Reset</button></div></div>`;
  }
  // New in Town: Qubebe's starter story, from any step
  nitCard(busy) {
    const N = G.nit, d = G.save.data; return `<div class="adm-card"><div><b>New in Town</b><small>${N.on ? 'In progress' : d.nitDone ? 'Done. Start it again from any part' : 'Qubebe\'s starter story. Start it from any part'}</small></div>
      <div class="adm-btns">${[['go', 'Start'], ['shop', 'Order'], ['aim', 'Range'], ['cover', 'Cover'], ['estate', 'Estates']].map(([id, n]) => `<button class="adm-b" data-do="nit" data-v="${id}" ${busy ? 'disabled' : ''}>${n}</button>`).join('')}</div></div>`;
  }
  t_estates() {
    const d = G.save.data, homes = G.map.homes, units = homes.flatMap((h) => h.units), gyms = homes.filter((h) => h.gym);
    const whs = G.map.pois.filter((p) => p.type === 'warehouse');
    const row = (key, label, have, total, sub) => `<div class="adm-card"><div><b>${label}</b> <span class="adm-k">${have}/${total}</span><small>${sub}</small></div>
      <button class="adm-b" data-do="estate" data-v="${key}" ${have >= total ? 'disabled' : ''}>${have >= total ? 'All yours ✓' : 'Unlock all'}</button></div>`;
    return row('homes', '🏙️ Apartments', units.filter((u) => d.homes.owned.includes(u.id)).length, units.length, 'Every unit in every tower, penthouses and private garages included')
      + row('mansion', 'Casa Aurelia', G.mansions.owns() ? 1 : 0, 1, 'The mansion on Isla Aurelia, with its gate, drive and dock')
      + row('gyms', '💪 Gym memberships', gyms.filter((h) => d.homes.gyms.includes(h.id)).length, gyms.length, 'Every resident gym')
      + row('hangars', '🛩️ Hangars', AIRPORT.hangars.filter((h) => (d.hangars || []).includes(h.id)).length, AIRPORT.hangars.length, 'All five MIA hangars, each with its plane (opens the airfield, Plane Races)')
      + row('airfields', '🛫 Airfields', (d.airfields || []).length, AIRFIELDS.length, 'All four big hangars, and the lift to the planning room')
      + row('warehouses', '📦 Warehouses', whs.filter((w) => (d.warehouses || []).includes(w.id)).length, whs.length, 'All the heist HQs')
      + row('clubs', 'Nightclubs and the Sky Emperor', G.clubs.open().length + (G.emperor.rec.owned ? 1 : 0), G.clubs.list.length + 1, 'All four clubs, open and earning, and the ship in the hangar under them')
      + row('bases', '⛁ Underground Bases', (G.map.bases || []).filter((B) => (d.bases || []).includes(B.id)).length, (G.map.bases || []).length, 'Both bunkers, with their 5-car garages and the planning board')
      + row('baseups', '🛸 Base upgrades', (G.map.bases || []).reduce((s, B) => s + ((d.baseUps || {})[B.id] || []).length, 0), (G.map.bases || []).length * UPGRADES.length, 'Drone Room, Underground Hangar, Living Area, Gym and the tunnels, in both bases')
      + `<div class="row"><button class="primary" data-do="estate" data-v="all">Unlock every estate</button></div>`;
  }
  t_cars() {
    const used = G.save.data.garage.filter((r) => !r.loc).length;
    return `<p class="muted">🅿️ puts it in your garage for free (${used}/50 used, call it with the Zamazama Car app). 📍 drops it right next to you.</p>
      <input id="admsearch" type="text" placeholder="Search vehicles…" class="adm-in">
      <div class="adm-cars">${this.carRows()}</div>`;
  }
  carRows() {
    const q = (this.search || '').toLowerCase().trim();
    const list = Object.entries(VEH).filter(([id, d]) => !q || d.name.toLowerCase().includes(q) || id.includes(q) || (d.cls || '').toLowerCase().includes(q));
    const kinds = ['car', 'bike', 'tank', 'heli', 'plane'];
    let out = '';
    for (const k of kinds) {
      const of = list.filter(([, d]) => d.kind === k);
      if (!of.length) continue;
      out += `<div class="pick-s">${KIND_NAME[k]}</div>` + of.map(([id, d]) => `<div class="adm-car"><span><b>${escapeHtml(d.name)}</b><small>${escapeHtml(d.cls || k)}${d.price ? ' · ' + fmtMoney(d.price) : ''}</small></span>
        ${GARAGE_KINDS.has(k) ? `<button class="adm-b" data-do="garage" data-v="${id}">🅿️ Garage</button>` : ''}<button class="adm-b ghost" data-do="spawn" data-v="${id}">📍 Here</button></div>`).join('');
    }
    return out || '<p class="muted">Nothing matches.</p>';
  }
  t_money() {
    return `<p>Balance: <b>${fmtMoney(G.save.data.money)}</b></p>
      <div class="adm-btns">${[10000, 100000, 1000000, 10000000].map((n) => `<button class="adm-b" data-do="money" data-v="${n}">+${fmtMoney(n)}</button>`).join('')}</div>
      <div class="adm-btns" style="margin-top:10px"><input id="admmoney" type="number" min="1" step="1000" placeholder="Any amount" class="adm-in"><button class="adm-b" data-do="moneyin">Add</button></div>`;
  }

  // ---------------------------------------------------------------- actions
  act(what, v, root) {
    const d = G.save.data, P = G.player;
    switch (what) {
      case 'god': d.settings.god = !d.settings.god; G.save.dirty(); this.applyGod(); G.ui.toast(d.settings.god ? '🛡️ God mode ON' : 'God mode off'); if (d.settings.god) this.act('heal'); break;
      case 'heal': if (P.state === 'alive') { P.char.health = P.maxHealth(); P.char.armor = 100; } G.ui.toast('❤️ Healed'); break;
      case 'hollow': if (P.state !== 'alive' || G.missions.active || G.cutscene.active) { G.ui.toast('Not right now.'); break; } G.hollow.toSurface(); return 'close';
      case 'stars': G.police.clear(); G.ui.toast('🚔 Wanted level cleared'); break;
      case 'pass': this.pass(v); break;
      case 'passall': { const L = G.story.by[v]; let n = 0; while (L && !L.done && n < 20) { this.pass(v); n++; } break; }
      case 'estate': this.unlock(v); break;
      case 'milpass': this.milPass(); break;
      case 'score': { const D = G.audio.director, [k, x] = v.split(':'); if (!D) break; if (!k) { D.demo = null; D.A.band.stop(1); D.last = ''; } else { D.demo = [k, x]; D.t = 0; } break; }
      case 'nit': {
        const N = G.nit; if (G.missions.active || (G.heists && G.heists.job) || G.player.vehicle || G.cutscene.active || G.tutorial.on) { G.ui.toast('Finish what you\'re doing first, and be on foot'); break; }
        N.restart(N.at(v)); if (v !== 'go') { const w = N.w; G.player.spawnAt(w.walkDoor[0], w.walkDoor[1], w.yaw + Math.PI); } return 'close';
      }
      case 'iron': {
        const n = +v, I = G.ironveil; if (!n) { I.rec.done = 0; G.save.dirty(); I.name(); G.ui.toast('The Ironveil jobs start over: part 1 is on the Master Terminal'); break; }
        if (I.run || G.missions.active || (G.heists && G.heists.job) || G.player.vehicle || G.cutscene.active) { G.ui.toast('Finish what you\'re doing first, and be on foot'); break; }
        if (!G.clubs.main()) { G.clubs.buy('nc4', true); const r = G.clubs.rec('nc4'); r.on = 1; r.pop = 80; } G.emperor.rec.owned = true; I.rec.done = Math.max(I.rec.done, n - 1); G.save.dirty(); G.hangar.enter(G.clubs.main()); setTimeout(() => { if (G.hangar.in && !I.run) I.brief(n); }, 900); return 'close';
      }
      case 'aireset': delete d.aiDone; delete d.missions.done.aitakedown; G.save.dirty(); if (G.billboards) G.billboards.paintAds(); G.ui.toast('🤖 The AI Takedown is back on your heist board'); break;
      case 'replaymenu': this.replayOpen = this.replayOpen === v ? null : v; break;
      case 'replay': { const [key, i] = String(v).split(':'); return this.replay(key, +i); }
      case 'milreplay': { const i = +String(v).split(':')[1]; return this.milReplay(i); }
      case 'milpassall': { let n = 0; while ((d.milStory || 0) < CHAPTERS.length && n++ < 10) if (!this.milPass()) break; break; }
      case 'garage': {
        const def = VEH[v];
        const rec = def && G.save.garageAdd(v, (def.cols && def.cols[0]) || 0xffffff);
        G.ui.toast(rec ? `🅿️ ${def.name} is in your garage (floor ${rec.floor + 1}, bay ${rec.spot + 1})` : 'Your garage is full (50 cars)');
        if (rec) bus.emit('sound', 'cash');
        break;
      }
      case 'spawn': this.spawn(v); break;
      case 'money': { const n = Math.floor(+v); if (n > 0) { G.save.addMoney(n); G.ui.moneyPop && G.ui.moneyPop(n); bus.emit('sound', 'cash'); } break; }
      case 'moneyin': { const inp = root && root.querySelector('#admmoney'); if (inp) this.act('money', inp.value); break; }
    }
  }
  applyGod() {
    const on = !!G.save.data.settings.god;
    document.body.classList.toggle('godmode', on);
  }
  pass(key) {
    const L = G.story && G.story.by[key], M = G.missions;
    if (!L || L.done) return;
    const ch = L.current;
    if (M.active && M.active.def.line === key) M.complete();      // the chapter you're playing: finish it properly
    else {
      const d = G.save.data;
      d.missions.done[ch.id] = true; d.stats.missions = (d.stats.missions || 0) + 1;
      G.save.addMoney(ch.pay);
      bus.emit('missionComplete', ch);                              // the storyline moves on (rewards included)
    }
    L.waitT = Math.min(L.waitT || 0, 0.5);                          // next chapter's marker shows up right away
    L.armed = true;
    G.ui.toast(`📖 ${L.name}: "${ch.title}" passed (+${fmtMoney(ch.pay)})`);
    G.save.dirty();
  }
  // Replay: a storyline goes back to chapter i (0 = from the very start). Rewards you already got stay yours.
  replay(key, i) {
    const L = G.story && G.story.by[key], d = G.save.data, M = G.missions, ch = L && L.chapters[i];
    if (!ch || G.cutscene.active || (G.scenes && G.scenes.running)) return;
    if (M.active) M.abandon();                                       // nothing may be running, or the marker stays hidden
    d[L.saveKey] = i;
    for (const c of L.chapters.slice(i)) delete d.missions.done[c.id];
    if (key === 'tony') {
      const s = eotrSave(); s.called = i >= 5; s.briefed = false;  // Tony Towah's invite comes back with Flamingo Down
      if (G.tonyStory) G.tonyStory.cleanupRun();
    }
    if (i === 0) { L.announced = false; (G.save.data.rang || (G.save.data.rang = {}))['line:' + L.key] = 0; }                               // the contact's first call happens again
    L.waitT = 0; L.armed = true; L._pin = null;
    G.save.dirty();
    const w = ch.where(), there = this.goNear(w);
    G.minimap.setRoute(w.x, w.z, w.label);
    G.ui.toast(`${L.icon} ${L.name}: back to chapter ${i + 1}, "${ch.title}". ${there ? `Walk up to the ${L.letter}` : `Head to the ${L.letter} (GPS is set)`}`, 4500);
    return 'close';
  }
  milReplay(i) {
    const d = G.save.data, M = G.missions, C = CHAPTERS[i];
    if (!C) return;
    if (M.active && M.active.def.mil) M.abandon();
    d.milStory = i;
    for (let j = i; j < CHAPTERS.length; j++) delete d.missions.done['mil' + (j + 1)];
    G.save.dirty();
    G.ui.toast(`🎖️ Military Ops: back to chapter ${i + 1}, "${C.title}". It's on your base's ops board`, 4500);
    return 'close';
  }
  // drop the player a few steps from a marker, on land and not inside a wall (only from the street, on foot)
  goNear(w) {
    const P = G.player, pc = P.char, out = {};
    if (P.interior || pc.vehicle || (G.homes && G.homes.at) || P.state !== 'alive' || P.trans) return false;
    for (const r of [8, 6, 10]) for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4, x = w.x + Math.sin(a) * r, z = w.z + Math.cos(a) * r;
      if (!G.map.onLand(x, z)) continue;
      G.city.collideCircle(x, z, 0.8, Math.max(0, G.map.groundY(x, z)), out);
      if (out.hit) continue;
      G.ui.fade();
      P.spawnAt(x, z, Math.atan2(w.x - x, w.z - z));
      return true;
    }
    return false;
  }
  milPass() {
    const d = G.save.data, M = G.missions, ch = Math.min(CHAPTERS.length, (d.milStory || 0) + 1), C = CHAPTERS[ch - 1];
    if ((d.milStory || 0) >= CHAPTERS.length) return false;
    if (M.active && M.active.def.mil === ch) M.complete();          // the chapter you're playing: finish it properly
    else {
      d.milStory = ch; d.missions.done['mil' + ch] = true; d.stats.missions = (d.stats.missions || 0) + 1;
      G.save.addMoney(C.pay);
      if (G.qb) G.qb.log(C.pay, 'Colonel Hayes', `Military Ops: ${C.title}`);
    }
    G.ui.toast(`🎖️ Military Ops: "${C.title}" passed (+${fmtMoney(C.pay)})`);
    G.save.dirty();
    return true;
  }
  unlock(what) {
    const d = G.save.data;
    let n = 0;
    if (what === 'homes' || what === 'all') for (const h of G.map.homes) for (const u of h.units) if (!d.homes.owned.includes(u.id)) { d.homes.owned.push(u.id); n++; }
    if ((what === 'mansion' || what === 'all') && G.mansions.give()) n++;
    if (what === 'gyms' || what === 'all') for (const h of G.map.homes) if (h.gym && !d.homes.gyms.includes(h.id)) { d.homes.gyms.push(h.id); n++; }
    if (what === 'hangars' || what === 'all') { d.hangars = d.hangars || []; for (const h of AIRPORT.hangars) if (!d.hangars.includes(h.id)) { d.hangars.push(h.id); n++; bus.emit('hangarBought', h.id); } }
    if (what === 'airfields' || what === 'all') for (const A of AIRFIELDS) if (G.airfields && G.airfields.give(A.id)) n++;
    if (what === 'warehouses' || what === 'all') { d.warehouses = d.warehouses || []; for (const w of G.map.pois) if (w.type === 'warehouse' && !d.warehouses.includes(w.id)) { d.warehouses.push(w.id); n++; } }
    if (what === 'clubs' || what === 'all') { for (const p of G.clubs.list) { if (G.clubs.buy(p.id, true)) n++; const r = G.clubs.rec(p.id); if (!r.on) { r.on = 1; r.pop = 80; n++; } } if (!G.emperor.rec.owned) { G.emperor.rec.owned = true; n++; } }
    if (what === 'bases' || what === 'all') { d.bases = d.bases || []; for (const B of G.map.bases || []) if (!d.bases.includes(B.id)) { d.bases.push(B.id); n++; } bus.emit('basesChanged'); }
    if (what === 'baseups' || what === 'all') {
      d.baseUps = d.baseUps || {};
      for (const B of G.map.bases || []) {
        const u = d.baseUps[B.id] = Array.isArray(d.baseUps[B.id]) ? d.baseUps[B.id] : [];
        for (const up of UPGRADES) if (!u.includes(up.id)) { u.push(up.id); n++; }
        bus.emit('baseUpgrade', B.id, null);
      }
    }
    G.save.dirty();
    bus.emit('sound', 'cash');
    G.ui.toast(n ? `🔑 Unlocked ${n} estate${n > 1 ? 's' : ''}` : 'You already own all of those');
  }
  spawn(type) {
    const def = VEH[type], P = G.player, pc = P.char;
    if (!def) return;
    if (P.interior || pc.vehicle) { G.ui.toast('Get out on the street first'); return; }
    const big = def.kind === 'plane' ? def.len + 4 : def.len / 2 + 3;
    const x = pc.x + Math.sin(pc.yaw) * big, z = pc.z + Math.cos(pc.yaw) * big;
    const v = G.vehicles.spawn(type, x, z, pc.yaw + Math.PI / 2, (def.cols && def.cols[(Math.random() * def.cols.length) | 0]) || undefined);
    v.keep = true;
    G.ui.toast(`📍 ${def.name} delivered`);
    bus.emit('sound', 'door', x, z);
  }
}
