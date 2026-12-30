// The map menu: Map, Online and Progress behind one bar. The map itself is minimap.js; the other two tabs live here.
import { G, bus, dist, fmtMoney, escapeHtml } from './game.js';
import { ico } from './icons.js';
import { MAX_PLAYERS } from './roomcore.js';
import { VEH } from './vehicles.js';
import { CONTACTS, MISSIONS } from './missions.js';
import { JOBS } from './heists.js';
import { openPrivacy } from './privacy.js';
import { picture } from './phoneui.js';
import { MANSION } from './mansions.js';

const TABS = ['map', 'online', 'progress'], NAMES = { map: 'Map', online: 'Online', progress: 'Progress' };
const pl = (n, one, many) => `${n} ${n === 1 ? one : many || one + 's'}`;

// a name off the public list is only shown when it's one of ours (anybody can write to that list)
let titles = null;
const known = (t) => { if (!titles) titles = new Set([...Object.values(JOBS), ...MISSIONS.map((m) => m.title), ...(G.story ? G.story.lines.flatMap((l) => l.chapters.map((c) => c.title)) : [])].filter(Boolean).map((x) => x.slice(0, 26))); return titles.has(t); };

export class Hub {
  constructor(mm) {
    this.mm = mm; this.root = mm.full; this.tab = 'map'; this.t = 0;
    this.nav = this.root.querySelector('.hub-tabs'); this.ink = this.root.querySelector('.hub-ink'); this.info = this.root.querySelector('.hub-info');
    this.panes = Object.fromEntries(TABS.map((t) => [t, this.root.querySelector(`.hub-pane[data-pane=${t}]`)]));
    this.nav.addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) this.go(b.dataset.tab); });
    for (const t of ['online', 'progress']) {
      const p = this.panes[t];
      p.addEventListener('click', (e) => { const b = e.target.closest('[data-h]'); if (b && !b.disabled) this.act(b.dataset.h, b.dataset.v, b); });
      p.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
      p.addEventListener('focusin', (e) => { if (e.target.tagName === 'INPUT') G.input.blockKeys = true; });
      p.addEventListener('focusout', () => { G.input.blockKeys = false; });
      p.addEventListener('keydown', (e) => { if (e.target.tagName !== 'INPUT') return; e.stopPropagation(); if (e.key === 'Enter') { const b = p.querySelector(`[data-h=${e.target.dataset.enter}]`); if (b) b.click(); } if (e.key === 'Escape') e.target.blur(); });
    }
    addEventListener('keydown', (e) => {
      if (!mm.isOpen || G.input.blockKeys || e.target.tagName === 'INPUT') return;
      const i = TABS.indexOf(this.tab);
      if (e.code === 'ArrowRight' || e.code === 'KeyE') this.go(TABS[Math.min(2, i + 1)]); else if (e.code === 'ArrowLeft' || e.code === 'KeyQ') this.go(TABS[Math.max(0, i - 1)]);
    });
    const live = () => { if (mm.isOpen && this.tab === 'online') this.online(); };
    for (const ev of ['netChanged', 'serverList', 'actChanged']) bus.on(ev, live);
    addEventListener('resize', () => this.moveInk());
  }
  opened(tab) { this.go(tab || 'map', true); this.bar(); }
  closed() { if (G.net) G.net.stopBrowsing(); this.panes.online.innerHTML = this.panes.progress.innerHTML = ''; this._k = null; }
  go(tab, now) {
    const i = TABS.indexOf(tab), was = this.tab;
    if (!now && tab === was) return;
    this.tab = tab;
    if (now) this.root.classList.add('jump');
    TABS.forEach((t, n) => { const p = this.panes[t]; p.classList.toggle('on', t === tab); p.style.setProperty('--d', Math.sign(n - i)); p.inert = t !== tab; });
    this.nav.querySelectorAll('[data-tab]').forEach((b) => { b.classList.toggle('on', b.dataset.tab === tab); b.setAttribute('aria-selected', b.dataset.tab === tab); });
    this.moveInk();
    if (now) { void this.root.offsetWidth; this.root.classList.remove('jump'); } else bus.emit('sound', 'ui');
    this._k = null;
    if (tab === 'online') { if (G.net) G.net.browse(); this.online(); } else if (G.net) G.net.stopBrowsing();
    if (tab === 'progress') this.progress();
    if (tab === 'map' && !now) this.mm.drawFull();
  }
  moveInk() { const b = this.nav.querySelector('.on'); if (b) { this.ink.style.width = b.offsetWidth + 'px'; this.ink.style.transform = `translateX(${b.offsetLeft}px)`; } }
  bar() {
    const h = G.R.hour, W = G.weather, k = `${G.save.data.money}|${Math.floor(h * 60)}|${W && W.label}`;
    if (k === this._bar) return; this._bar = k;
    this.info.innerHTML = `<b>${fmtMoney(G.save.data.money)}</b><span>${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor(h % 1 * 60)).padStart(2, '0')}${W ? `, ${Math.round(W.temp)}° ${escapeHtml(W.label.toLowerCase())}` : ''}</span>`;
  }
  update(dt) { this.t -= dt; if (this.t > 0) return; this.t = 1; this.bar(); if (this.tab === 'online') this.online(); }
  // re-render only when something in it changed, and never while somebody is typing in it
  put(pane, html) {
    const el = this.panes[pane];
    if (html === this._k) return;
    const a = document.activeElement; if (el.contains(a) && a.tagName === 'INPUT' && this._k) return;
    const first = !this._k, sc = el.scrollTop, keep = {};
    el.querySelectorAll('input[id]').forEach((i) => { keep[i.id] = i.value; });
    this._k = html; el.innerHTML = html; el.scrollTop = first ? 0 : sc; el.classList.toggle('fresh', first);
    for (const id in keep) { const i = el.querySelector('#' + id); if (i && keep[id]) i.value = keep[id]; }
  }

  // ================================================================ Online
  online() { this.put('online', G.net && G.net.connected ? this.inServer() : this.lobby()); }
  // Quick Play: every heist and mission with room in it, on your own server and on all the public ones
  quickPlay(near = [], mine = '') {
    const N = G.net, all = [...near, ...N.jobs()], kind = this.kind || 'all', B = N.browsing, wait = !B || (!B.ready && !B.failed);
    const l = all.filter((q) => kind === 'all' || (kind === 'heist') === q.heist).slice(0, 24), count = (k) => all.filter((q) => (k === 'heist') === q.heist).length;
    const tab = (k, name, n) => `<button data-h="kind" data-v="${k}" class="${kind === k ? 'on' : ''}">${name}${n ? ` <small>${n}</small>` : ''}</button>`;
    const row = (q) => {
      const v = `${q.code || ''}:${q.id}`, ask = this.moveAsk === v, C = G.coop, H = G.heists, inIt = !q.code && !!((C.lead && C.lead.id === q.id) || (H && H.member && H.member.leader === q.id)), title = known(q.title.slice(0, 26)) ? q.title : q.heist ? 'A heist' : 'A mission';
      return `<div class="hb-row qp"><i class="${q.heist ? 'hot' : ''}">${ico(q.heist ? 'mask' : 'flag')}</i><span><b>${escapeHtml(title)}</b><small>${q.heist ? 'Heist' : 'Mission'} with ${escapeHtml(q.who || 'somebody')}, ${q.code ? `on ${escapeHtml(q.host)}'s server` : 'on this server'}</small></span><u class="hb-fill" style="--p:${q.c / q.m}">${q.c}/${q.m}</u><button class="cta" data-h="quick" data-v="${v}"${this.busy || inIt ? ' disabled' : ''}>${inIt ? 'You\'re in' : ask ? 'Switch server?' : 'Join'}</button></div>`;
    };
    const none = kind === 'heist' ? 'No open heists right now.' : kind === 'mission' ? 'No open missions right now.' : 'Nothing open right now.';
    const empty = B && B.failed && !near.length ? "Can't reach the other servers. Check your internet connection." : wait && !near.length ? 'Looking on all public servers' : `${none} Start one yourself on a public server, and everybody playing sees it here.`;
    return `<header class="hb-head"><h2>Quick Play</h2><div class="seg">${tab('all', 'All', 0)}${tab('heist', 'Heists', count('heist'))}${tab('mission', 'Missions', count('mission'))}</div></header>
      <div class="hb-list">${mine}${l.map(row).join('') || (mine ? '' : `<div class="hb-empty slim${wait ? ' wait' : ''}">${ico('bolt')}<p>${empty}</p></div>`)}</div>`;
  }
  lobby() {
    const N = G.net, B = N.browsing, list = N.servers(), pub = !!G.save.data.settings.hostPublic, busy = this.busy;
    const rows = list.map((s) => `<button class="hb-row" data-h="join" data-v="${s.code}"${s.n >= s.max || busy ? ' disabled' : ''}><i>${ico('people')}</i><span><b>${escapeHtml(s.host)}'s server</b><small>${s.n >= s.max ? 'Full' : pl(s.n, 'player')}${s.jobs ? `, ${pl(s.jobs, 'open job')}` : ''}${s.ultra ? ', shared Ultra traffic' : ''}</small></span><u class="hb-fill" style="--p:${s.n / s.max}">${s.n}/${s.max}</u><em>${s.n >= s.max ? 'Full' : 'Join'}</em></button>`).join('');
    const empty = B && B.failed ? "Can't reach the server list. Check your internet connection." : !B || !B.ready ? 'Looking for servers' : 'No public servers right now. Start one and it shows up here for everyone.';
    return `<div class="hbw"><div class="hb-main">${this.quickPlay()}<h2>Public servers</h2>
        <div class="hb-list">${rows || `<div class="hb-empty${!B || (!B.ready && !B.failed) ? ' wait' : ''}">${ico('online')}<p>${empty}</p></div>`}</div></div>
      <div class="hb-sidebar">
        ${N.limbo ? `<section class="hb-box lost"><h3>Server ${N.limbo} has no host</h3><p>Take over and it goes on with you. Whoever is still around gets back in by itself.</p><button class="cta" data-h="takeover"${busy ? ' disabled' : ''}>${busy === 'take' ? 'Taking over' : 'Take over'}</button></section>` : ''}
        <section class="hb-box hot"><h3>Start a server</h3><p>For up to ${MAX_PLAYERS} players. Everyone keeps their own money, cars and garage. When you leave, somebody else takes over as the host.</p>
          <div class="seg wide"><button data-h="pub" data-v="0" class="${pub ? '' : 'on'}">${ico('lock')} Code only</button><button data-h="pub" data-v="1" class="${pub ? 'on' : ''}">${ico('online')} Public</button></div>
          <small>${pub ? 'Anyone playing can see your name in the list and join.' : 'Only people you give the code to can join.'}</small>
          <button class="cta" data-h="host"${busy ? ' disabled' : ''}>${busy === 'host' ? 'Starting' : 'Start server'}</button></section>
        <section class="hb-box"><h3>Join with a code</h3><div class="hb-in"><input id="hb-code" data-enter="code" type="text" maxlength="4" placeholder="4KX9" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Server code"><button class="cta" data-h="code"${busy ? ' disabled' : ''}>${busy === 'join' ? 'Joining' : 'Join'}</button></div></section>
        ${G.cg.on ? '' : `<details class="hb-box"><summary>Your own server address</summary><div class="hb-in"><input id="hb-url" data-enter="url" type="text" placeholder="wss://example.com" value="${escapeHtml(G.save.data.settings.server || '')}" autocomplete="off" spellcheck="false" aria-label="Server address"><button data-h="url" class="ghost">Connect</button></div></details>`}
        <button class="hb-priv" data-h="privacy">What others can see</button>
      </div></div>`;
  }
  inServer() {
    const N = G.net, me = G.player.char, C = G.coop, rem = [...N.remotes.values()];
    const where = (r) => { const c = r.char; return c.y < -900 ? '' : r.room ? 'Inside a building' : `${G.map.districtAt(c.x, c.z)}, ${dist(c.x, c.z, me.x, me.z) < 1000 ? Math.round(dist(c.x, c.z, me.x, me.z) / 10) * 10 + ' m' : (dist(c.x, c.z, me.x, me.z) / 1000).toFixed(1) + ' km'} away`; };
    const mine = C.now(), near = N.openJobs().filter((q) => q.id !== N.myId);
    const myRow = mine.k === 'lobby' || mine.k === 'mission' ? `<div class="hb-row mine"><i>${ico(mine.k === 'lobby' ? 'mask' : 'flag')}</i><span><b>${escapeHtml(mine.n)}</b><small>${this.openLabel(mine)}</small></span><u class="hb-fill" style="--p:${mine.c / mine.m}">${mine.c}/${mine.m}</u></div>` : '';
    const doing = (r) => { const a = r.act; return a && a.n ? escapeHtml(a.n) : r.veh ? 'Driving' : 'Walking around'; };
    const row = (r) => `<div class="hb-row"><i style="${r.gangColor ? `background:${r.gangColor}` : ''}">${N.picOf(r.id) ? picture(N.picOf(r.id), [...r.name][0] || '?') : escapeHtml([...r.name][0] || '?').toUpperCase()}</i><span><b>${escapeHtml(r.name)}${r.gangId && N.gangById(r.gangId) ? ` <q>${escapeHtml(N.gangById(r.gangId).name)}</q>` : ''}${r.stars ? ` <s>${'★'.repeat(r.stars)}</s>` : ''}</b><small>${doing(r)}${where(r) ? ', ' + escapeHtml(where(r)) : ''}</small></span>
        <button data-h="show" data-v="${r.id}" title="Show on the map" aria-label="Show ${escapeHtml(r.name)} on the map">${ico('pin')}</button><button data-h="msg" data-v="${r.id}" title="Message" aria-label="Message ${escapeHtml(r.name)}">${ico('chat')}</button><button data-h="face" data-v="${r.id}" title="FaceTime" aria-label="FaceTime ${escapeHtml(r.name)}">${ico('video')}</button>${N.isHost ? (this.kickAsk === r.id ? `<button class="bad" data-h="kick" data-v="${r.id}">Remove</button>` : `<button data-h="kickask" data-v="${r.id}" title="Remove from the server" aria-label="Remove ${escapeHtml(r.name)} from the server">${ico('x')}</button>`) : ''}</div>`;
    return `<div class="hbw"><div class="hb-main">${this.quickPlay(near, myRow)}
        <h2>Players <small>${rem.length + 1} of ${MAX_PLAYERS}</small></h2><div class="hb-list"><div class="hb-row mine"><i>${G.cg.pic ? picture(G.cg.pic, [...G.save.data.name][0] || '?') : escapeHtml([...G.save.data.name][0] || '?').toUpperCase()}</i><span><b>${escapeHtml(G.save.data.name)}</b><small>You${N.isHost ? ', hosting this server' : ''}, garage ${N.garageNo() + 1}</small></span></div>${rem.map(row).join('')}</div></div>
      <div class="hb-sidebar"><section class="hb-box hot"><h3>${N.isHost ? 'Your server' : 'This server'}</h3>${N.seek ? '<p class="hb-seek">The host is gone. Looking for a new one</p>' : ''}
          ${N.code ? `<div class="hb-code" aria-label="Server code">${[...N.code].map((c) => `<b>${c}</b>`).join('')}</div><p>Friends join with this code, or with the link.</p><div class="hb-two"><button class="ghost" data-h="copy" data-v="code">${ico('copy')} Copy code</button><button class="ghost" data-h="copy" data-v="link">${ico('copy')} Copy link</button></div>` : `<p>${escapeHtml(N.serverUrl || '')}</p>`}
          ${N.isHost ? `<div class="seg wide"><button data-h="live" data-v="0" class="${N.pub ? '' : 'on'}">${ico('lock')} Code only</button><button data-h="live" data-v="1" class="${N.pub ? 'on' : ''}">${ico('online')} Public</button></div><small>${N.pub ? 'Anyone playing can find and join it.' : 'Only people with the code can join.'}</small>` : ''}</section>
        <section class="hb-box"><label class="tog2" data-h="openjobs"><span><b>Let others join my jobs</b><small>Missions and heist lobbies you start show up in Quick Play${N.pub || !N.isHost ? ', on other public servers too' : ''}. Helpers get half a mission's pay on top of yours.</small></span><i class="sw3${C.open ? ' on' : ''}"></i></label></section>
        <button class="hb-leave" data-h="leave">Leave the server</button>${this.after()}<button class="hb-priv" data-h="privacy">What others can see</button></div></div>`;
  }
  // what happens to the server when I go
  after() {
    const N = G.net; if (!N.isHost || !N.S) return ''; const id = N.S.heir, r = id && N.remotes.get(id);
    return `<small class="hb-after">${r ? `${escapeHtml(r.name)} takes over as the host.` : N.remotes.size ? 'Nobody else here can take over by itself.' : 'You\'re the only one here, so it closes.'}</small>`;
  }
  // the button under "Server disconnected"
  startNew() { this.start('host', { mode: 'host', pub: !!G.save.data.settings.hostPublic }); }
  openLabel(a) { return !G.coop.open ? 'Yours. Others can\'t join it' : a.o ? 'Yours. Others can join it' : 'Yours. Others can join once you\'re outside'; }

  // ================================================================ Progress
  progress() {
    const d = G.save.data, S = d.stats, first = G.nit && G.nit.line, lines = [...(first ? [first] : []), ...(G.story ? G.story.lines : [])];
    const own = this.owned(), jobs = Object.entries(CONTACTS).filter(([id, c]) => id !== 'zz' && !c.story).map(([id, c]) => { const l = G.missions.contactMissions(id); return { id, c, n: l.filter((x) => x.done).length, of: l.length, next: l.find((x) => !x.done && !x.locked) }; }).filter((j) => j.of);
    const total = lines.reduce((a, l) => a + l.chapters.length, 0) + jobs.reduce((a, j) => a + j.of, 0), done = lines.reduce((a, l) => a + Math.min(l.chapter, l.chapters.length), 0) + jobs.reduce((a, j) => a + j.n, 0);
    const pct = total ? Math.round(done / total * 100) : 0;
    const ring = 2 * Math.PI * 42;
    const story = (l) => {
      const n = l.chapters.length, k = Math.min(l.chapter, n), cur = l.current, p = l.pin, on = G.missions.active && G.missions.active.def.line === l.key;
      const st = l.done ? 'Finished' : !l.unlocked ? 'Locked for now' : on ? 'In progress' : cur ? cur.title : '';
      return `<article class="pg-story${l.unlocked ? '' : ' lock'}" style="--c:${l.color}"><header><i>${escapeHtml(l.letter)}</i><div><b>${escapeHtml(l.name)}</b><small>${escapeHtml(st)}</small></div></header>
        <div class="pg-dots" aria-label="${k} of ${n} chapters">${l.chapters.map((_, i) => `<u class="${i < k ? 'done' : i === k && l.unlocked ? 'cur' : ''}"></u>`).join('')}</div>
        <footer><span>${l.done ? pl(n, 'chapter') : `Chapter ${Math.min(k + 1, n)} of ${n}`}</span>${p ? `<button data-h="story" data-v="${l.key}">${ico('pin')} Show</button>` : l.done ? `<em>${ico('check')}</em>` : !l.unlocked ? `<em>${ico('lock')}</em>` : ''}</footer></article>`;
    };
    const stat = (v, t) => `<div><b>${v}</b><span>${t}</span></div>`;
    const races = (S.races || 0) + (S.bikeRaces || 0) + (S.airRaces || 0), wins = (S.raceWins || 0) + (S.bikeRaceWins || 0) + (S.airWins || 0);
    this.put('progress', `<div class="pg">
      <section class="pg-top"><div class="pg-ring"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="42"/><circle class="v" cx="50" cy="50" r="42" style="stroke-dasharray:${ring};--full:${ring};stroke-dashoffset:${ring * (1 - pct / 100)}"/></svg><b>${pct}<small>%</small></b></div>
        <div class="pg-who"><h2>${escapeHtml(d.name)}</h2><p>${done} of ${total} chapters and jobs done</p></div>
        <div class="pg-stats">${stat(fmtMoney(d.money), 'In your pocket')}${stat(fmtMoney(S.earned || 0), 'Earned in all')}${stat(S.missions || 0, 'Missions passed')}${stat(S.heists || 0, 'Heists')}</div></section>
      <h2>Stories</h2><div class="pg-stories">${lines.map(story).join('')}</div>
      <h2>Jobs</h2><div class="pg-jobs">${jobs.map((j) => `<div class="pg-job" style="--c:${j.c.color}"><i>${escapeHtml(j.c.avatar)}</i><span><b>${escapeHtml(j.c.name)}</b><small>${j.n === j.of ? 'All done' : j.next ? 'Next: ' + escapeHtml(j.next.m.title) : ''}</small><u><s style="width:${j.n / j.of * 100}%"></s></u></span><em>${j.n}/${j.of}</em></div>`).join('')}</div>
      <h2>What you own</h2>${own.length ? `<div class="pg-own">${own.map((o, i) => `<button data-h="own" data-v="${i}"${o.x === undefined ? ' disabled' : ''}><i>${ico(o.ic)}</i><span><b>${escapeHtml(o.name)}</b><small>${escapeHtml(o.sub)}</small></span></button>`).join('')}</div>` : '<p class="pg-none">Nothing yet. Homes are in the Zamazama Estates app on your phone.</p>'}
      <h2>Records</h2><div class="pg-stats many">${stat(S.robberies || 0, 'Shops robbed')}${stat(S.vaults || 0, 'Vaults opened')}${stat(`${wins}/${races}`, 'Races won')}${stat(`${(S.bestWheelie || 0).toFixed(1)} s`, 'Longest wheelie')}${stat(d.missions.zz || 0, 'Courier gigs')}${stat(S.fish || 0, 'Fish caught')}${stat(S.salvage || 0, 'Treasures raised')}${stat(S.helped || 0, 'Missions helped')}</div></div>`);
  }
  owned() {
    const d = G.save.data, M = G.map, out = [], at = (o) => ({ x: o.doorX !== undefined ? o.doorX : o.x, z: o.doorZ !== undefined ? o.doorZ : o.z });
    const poi = (id) => M.pois.find((p) => p.id === id);
    for (const h of M.homes) for (const u of h.units) if (d.homes.owned.includes(u.id)) out.push({ ic: 'home', name: `${h.name}, ${u.name}`, sub: `Apartment in ${M.districtAt(h.x, h.z)}`, ...at(h) });
    if ((d.mansions || []).includes('aurelia')) { const q = G.mansions.pad; out.push({ ic: 'home', name: MANSION.name, sub: `Mansion on ${MANSION.where}`, x: q[0], z: q[1] }); }
    if (d.office) { const id = d.office.id || d.office, h = M.homes.find((q) => q.id === id); if (h) out.push({ ic: 'book', name: h.name, sub: 'Your office', ...at(h) }); }
    if (d.qubebe && d.qubebe.loan) { const p = poi(d.qubebe.loan); if (p) out.push({ ic: 'mask', name: p.name, sub: 'On loan from Qubebe', ...at(p) }); }
    for (const id of d.warehouses || []) { const p = poi(id); out.push({ ic: 'mask', name: p ? p.name : 'Warehouse', sub: 'Heist headquarters', ...(p ? at(p) : {}) }); }
    for (const id in d.clubs || {}) { const p = poi(id); if (p) out.push({ ic: 'music', name: p.name, sub: d.clubs[id].on ? 'Nightclub and Sky Hangar' : 'Nightclub, not open yet', x: p.clubDoor[0], z: p.clubDoor[1] }); }
    if (d.emperor && d.emperor.owned) out.push({ ic: 'heli', name: 'Sky Emperor', sub: 'In the hangar under your club' });
    for (const id of d.bases || []) { const b = (M.bases || []).find((q) => q.id === id), p = b && G.bases ? G.bases.byId(id) : null; out.push({ ic: 'lock', name: (b && b.name) || 'Underground base', sub: `Underground base, ${pl((d.baseUps[id] || []).length, 'upgrade')}`, ...(p && Number.isFinite(p.x) ? { x: p.x, z: p.z } : {}) }); }
    for (const id of d.hangars || []) { const p = poi(id); out.push({ ic: 'flag', name: p ? p.name : 'Hangar', sub: 'Hangar at the airport', ...(p ? at(p) : {}) }); }
    for (const id of d.airfields || []) { const A = (M.airfields || []).find((q) => q.id === id); if (A) out.push({ ic: 'flag', name: A.name, sub: 'Your airfield hangar', ...at({ x: A.hangar.x, z: A.hangar.z }) }); }
    if (d.port) out.push({ ic: 'flag', name: 'Cutler Point Port', sub: 'Your own submarine dock', ...(M.port ? at(M.port) : {}) });
    for (const id of d.homes.gyms || []) { const h = M.homes.find((q) => q.id === id); if (h) out.push({ ic: 'bolt', name: `${h.name} gym`, sub: 'Membership', ...at(h) }); }
    const cars = {}; for (const r of d.garage || []) cars[r.type] = (cars[r.type] || 0) + 1;
    for (const t in cars) if (VEH[t]) out.push({ ic: 'car', name: VEH[t].name, sub: (VEH[t].cls || 'Vehicle') + (cars[t] > 1 ? `, you have ${cars[t]}` : '') });
    for (const o of out) if (!Number.isFinite(o.x)) delete o.x;
    return (this._own = out);
  }

  // ================================================================ buttons
  async start(kind, opts) {
    if (this.busy) return;
    this.busy = kind; this.online();
    try { await G.netStart(opts); } finally { this.busy = null; if (this.mm.isOpen && this.tab === 'online') { G.net.browse(); this._k = null; this.online(); } }
  }
  act(a, v, b) {
    const N = G.net, val = (id) => { const i = this.panes.online.querySelector('#' + id); return i ? i.value.trim() : ''; };
    if (document.activeElement && document.activeElement.tagName === 'INPUT') document.activeElement.blur();
    bus.emit('sound', 'ui');
    switch (a) {
      case 'pub': G.save.data.settings.hostPublic = v === '1'; G.save.dirty(); this.online(); break;
      case 'host': this.start('host', { mode: 'host', pub: !!G.save.data.settings.hostPublic }); break;
      case 'join': this.start('join', { mode: 'join', code: v }); break;
      case 'code': { const c = val('hb-code').toUpperCase().replace(/[^A-Z0-9]/g, ''); if (c.length < 4) { G.ui.toast('A code has 4 letters or numbers'); break; } this.start('join', { mode: 'join', code: c }); break; }
      case 'url': { const u = val('hb-url'); if (u) { G.save.data.settings.server = u; G.save.dirty(); this.start('join', { mode: 'server', url: u }); } break; }
      case 'live': N.setPublic(v === '1'); G.save.data.settings.hostPublic = v === '1'; G.save.dirty(); this.online(); break;
      case 'copy': {
        const text = v === 'code' ? N.code : G.cg.link(N.code);
        const say = (ok) => { G.ui.toast(ok ? (v === 'code' ? 'Code copied' : 'Link copied') : text); if (ok) { b.classList.add('ok'); setTimeout(() => b.classList.remove('ok'), 1200); } };
        if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => say(true), () => say(false)); else say(false);
        break;
      }
      case 'privacy': openPrivacy(); break;
      case 'takeover': this.busy = 'take'; this.online(); N.takeOver().then((ok) => { this.busy = null; if (!ok) G.ui.toast('Still can\'t get through. Check your internet connection'); this._k = null; if (this.mm.isOpen && this.tab === 'online') this.online(); }); break;
      case 'leave': N.leave(); this._k = null; N.browse(); this.online(); break;
      case 'openjobs': G.coop.setOpen(!G.coop.open); this.online(); break;
      case 'kind': this.kind = v; this.online(); break;
      case 'quick': this.quick(v); break;
      case 'face': this.mm.closeFull(); G.facetime.friends.call(v); break;
      case 'kickask': this.kickAsk = v; this.online(); setTimeout(() => { if (this.kickAsk === v) { this.kickAsk = null; if (this.mm.isOpen && this.tab === 'online') this.online(); } }, 3000); break;
      case 'kick': this.kickAsk = null; N.kick(v); break;
      case 'msg': { const r = N.remotes.get(v); if (!r) break; this.mm.closeFull(); G.phone.ensureThread('p:' + v, r.name, '👤', r.gangColor || '#555'); G.phone.toggle(true); G.phone.go('thread', 'p:' + v); break; }
      case 'show': { const r = N.remotes.get(v); if (r) this.point(r.name, 'Player', r.char.x, r.char.z, r.gangColor); break; }
      case 'story': { const l = v === 'nit' ? G.nit.line : G.story.by[v], p = l && l.pin; if (p) this.point(l.name, p.label || l.current.title, p.x, p.z, l.color, l.letter); break; }
      case 'own': { const o = this._own && this._own[+v]; if (o && o.x !== undefined) this.point(o.name, o.sub, o.x, o.z); break; }
    }
  }
  // in with them: on this server right away, on another one by going there first
  async quick(v) {
    const [code, id] = v.split(':'), N = G.net, why = G.coop.cant();
    if (!code) { G.coop.join(id); return; }
    if (why) { G.ui.toast(why); return; } if (this.busy) return;
    if (N.connected && this.moveAsk !== v) { this.moveAsk = v; this.online(); setTimeout(() => { if (this.moveAsk === v) { this.moveAsk = null; if (this.mm.isOpen && this.tab === 'online') this.online(); } }, 4000); return; }
    this.moveAsk = null; if (N.connected) N.leave();
    await this.start('join', { mode: 'join', code });
    if (N.connected && N.code === code) G.coop.soon(id);
  }
  point(name, label, x, z, col, ic) {
    this.go('map');
    this.mm.select({ key: 'hub', pin: true, name, label, x, z, gx: x, gz: z, g: ic || 'pin', col: col || '#ff3f9e', cat: null });
    this.mm.flyTo(x, z, Math.max(this.mm.zoom, 3.4));
  }
}
