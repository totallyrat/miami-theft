// Every screen on the phone. Each r_<app>() returns the page's HTML; phone.js draws it, animates it and handles the taps
// (data-a = what to do, data-v = to what). A page can also set this.nav (tab bar), this.act (button in the top bar).
import { G, fmtMoney, escapeHtml, dist, clamp } from './game.js';
import { CONTACTS } from './missions.js';
import { hasPic } from './goods.js';
import { ZSHOPS, itemOwned, hasExpress, carEta, contents, zSingle, EXPRESS_PRICE, EXPRESS_ITEM, EXPRESS_CAR } from './drones.js';
import { VEH } from './vehicles.js';
import { gfxHtml, advHtml } from './gfx.js';
import { AIRPORT, AIRFIELDS, PORT } from './map.js';
import { GYM_PRICE } from './buildings.js';
import { isRaceEligible, upgradesFor, RACE_CARS, piClass, tuneValue } from './tuning.js';
import { ALL_ROUTES, routeLen, fmtTime } from './races.js';
import { COURSES } from './airrace.js';
import { RACE_GROUP_PRICE } from './groups.js';
import { WX } from './weather.js';
import { MANSION } from './mansions.js';
import { ICON } from './icons.js';
import { APPS, DOCK, ICONS, PI, btn, route, sec, big, tile, chip, none, li, sq, tabbar, face, ride, property, sky } from './phoneui.js';

const MINUS = '<svg class="pi" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14"/></svg>';
export const GANG_COLORS = ['#ff2fa0', '#29f0ff', '#3dff8b', '#ffe14d', '#ff7b3a', '#b05cff', '#ff3b3b', '#ffffff'];
export const RKIND = { car: { name: 'Miami Race', icon: '🏁', ic: 'flag', thread: 'race' }, bike: { name: 'Miami Bike Race', icon: '🏍️', ic: 'bike', thread: 'bikerace' } };
const SIZE_NAME = { S: 'Studio', M: '1 bed', L: '2 bed', XL: 'Penthouse' };
const HEIST_NAME = { casino: 'The Flamingo Casino Heist', spree: 'Store Spree', gov: 'The Government Raid', mil: 'Military Ops', island: 'The Island Raid', van: 'Security Van Takedown', bunker: 'The Billionaire Bunker Raid', eotr: 'End of the Road', mia: 'The MIA Infiltration' };
const E = escapeHtml;
const clockStr = (s) => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export const hhmm = (h) => { h = ((h % 24) + 24) % 24; const m = Math.floor((h % 1) * 60); return `${String(Math.floor(h)).padStart(2, '0')}:${String(m).padStart(2, '0')}`; };
const plain = (s) => String(s || '').replace(/^[^\p{L}\p{N}"'$]+/u, ''); // labels made for toasts start with an emoji; the phone has its own icons
const n1 = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
// "now", "5m", "3h", "Yesterday", "Mon", "12 Mar": how long ago (real time)
const ago = (t) => {
  const s = (Date.now() - t) / 1000;
  if (s < 60) return 'now'; if (s < 3600) return Math.floor(s / 60) + 'm'; if (s < 86400) return Math.floor(s / 3600) + 'h';
  if (s < 172800) return 'Yesterday';
  const d = new Date(t); return s < 604800 ? d.toLocaleDateString('en-GB', { weekday: 'short' }) : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
};
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const here = () => G.map.districtAt(G.player.char.x, G.player.char.z);
const deg = (t) => Math.round(t) + '°';
const isNight = (h) => { h = ((h % 24) + 24) % 24; return h < 6.3 || h >= 19.7; };
const buyBtn = (self, key, price, a, v, x = '') => btn(self.econfirm === key ? 'Tap again' : fmtMoney(price), a, v, 'sm' + (self.econfirm === key ? ' arm' : ''), x);
const got = (t) => `<span class="got">${PI.check}${t}</span>`;
const spec = (label, val, k) => `<div class="sp"><span>${label}</span><i><u style="width:${Math.round(clamp(k, 0.04, 1) * 100)}%"></u></i><b>${val}</b></div>`;

export const SCREENS = {
  // ============================================================ home
  r_home() {
    const D = G.save.data, unread = (id) => (id === 'messages' ? Object.values(this.threads).reduce((a, t) => a + t.unread, 0) : id === 'missions' && G.heists ? G.heists.invites.size : 0);
    const icon = (a) => { const n = unread(a.id), locked = a.id === 'concierge' && !(G.concierge && G.concierge.unlocked()); return `<button class="app" data-a="app" data-v="${a.id}"><span class="ai" style="background:${a.bg}">${a.icon}${locked ? `<i class="lockb">${PI.lock}</i>` : ''}</span>${n ? `<i class="badge">${n}</i>` : ''}<span class="al">${a.name}</span>${a.tag ? `<em class="tg">${a.tag}</em>` : ''}</button>`; };
    const m = G.missions.active, W = G.weather, O = G.drones.orders, o = O[O.length - 1], ds = W ? W.daySummary(W.day) : null;
    const w1 = W ? `<button class="wg wx" data-a="app" data-v="weather"><small>${E(here())}</small><span class="wx-n"><b>${deg(W.temp)}</b>${sky(W.type, isNight(G.R.hour))}</span><span class="wx-l">${W.label}</span><small>H:${deg(ds.hi)} L:${deg(ds.lo)}</small></button>` : '';
    const w2 = m ? `<button class="wg job" data-a="app" data-v="missions"><small>${m.def.story ? 'Main story' : 'On a job'}</small><b>${E(m.def.title)}</b><p>${E(m.def.steps[m.step] ? m.def.steps[m.step].text : '')}</p></button>`
      : o ? `<button class="wg dlv" data-a="track"><small>Zamazama</small><b>${E(o.label)}</b><p>${o.t >= o.eta ? 'Delivered' : `Here in ${Math.ceil(o.eta - o.t)} s`}</p><span class="bar"><i style="width:${clamp(o.t / o.eta, 0, 1) * 100}%"></i></span></button>`
        : `<button class="wg cash" data-a="app" data-v="stats"><small>QuickBuck</small><b class="${String(D.money | 0).length > 6 ? 'lng' : ''}">${fmtMoney(D.money)}</b><p>${E(D.name || '')}</p></button>`;
    return `<div class="hwrap"><div class="hw">${w1}${w2}</div>${m && o ? `<button class="wstrip" data-a="track">${PI.drone}<b>${E(o.label)}</b><span>${o.t >= o.eta ? 'Delivered' : Math.ceil(o.eta - o.t) + ' s'}</span></button>` : ''}
      <div class="apps">${APPS.filter((a) => !DOCK.includes(a.id)).map(icon).join('')}</div></div>
      <div class="dock">${DOCK.map((id) => icon(APPS.find((a) => a.id === id))).join('')}</div>`;
  },

  // ============================================================ Weather
  r_weather() {
    const W = G.weather; if (!W) return none('drop', 'No signal');
    const f = W.forecast(9), today = W.daySummary(W.day), h = G.R.hour, c = W.cur, night = isNight(h);
    const days = [0, 1, 2, 3, 4].map((i) => ({ i, d: W.day + i, ...W.daySummary(W.day + i) }));
    const lo = Math.min(...days.map((d) => d.lo)), hi = Math.max(...days.map((d) => d.hi)), span = Math.max(1, hi - lo);
    const next = f.slice(1).find((x) => (WX[x.type].rain > 0) !== (WX[W.type].rain > 0)), inH = next ? Math.max(1, Math.round((next.abs * 3 - (W.day * 24 + h)))) : 0;
    const say = !next ? (WX[W.type].rain ? 'Rain through tomorrow.' : 'Dry through tomorrow.') : WX[W.type].rain ? `Easing off in about ${n1(inH, 'hour')}.` : `${WX[next.type].name} in about ${n1(inH, 'hour')}.`;
    const grip = Math.round(W.grip * 100), km = Math.round(c.wind * 11);
    return `<div class="wxh"><h1>${E(here())}</h1><b>${deg(W.temp)}</b><p>${W.label}</p><small>H:${deg(today.hi)}  L:${deg(today.lo)}</small></div>
      <div class="gl"><p class="gl-s">${say}</p><div class="wxr">${f.map((x, i) => `<span><small>${i ? hhmm(x.hour).slice(0, 5) : 'Now'}</small>${sky(x.type, isNight(i ? x.hour + 1.5 : h))}<b>${deg(i ? x.temp : W.temp)}</b></span>`).join('')}</div></div>
      <div class="gl"><small class="gl-t">${PI.clock}5-day forecast</small>${days.map((d) => `<div class="wxd"><b>${d.i ? DAYS[((d.d % 7) + 7) % 7].slice(0, 3) : 'Today'}</b><span>${sky(d.type)}${d.wet ? `<em>${Math.round(d.wet * 100)}%</em>` : ''}</span><small>${deg(d.lo)}</small><i><u style="left:${((d.lo - lo) / span) * 100}%;right:${((hi - d.hi) / span) * 100}%"></u></i><small>${deg(d.hi)}</small></div>`).join('')}</div>
      <div class="gl2"><div class="gl"><small class="gl-t">${PI.road}Road grip</small><b>${grip}%</b><p>${grip > 98 ? 'Dry. Full grip.' : grip > 92 ? 'Damp. Take it easy.' : 'Wet. Brake early.'}</p></div>
        <div class="gl"><small class="gl-t">${PI.wind}Wind</small><b>${km}<em>km/h</em></b><p>${km > 26 ? 'Rough for flying.' : km > 14 ? 'A bit of a breeze.' : 'Calm.'}</p></div>
        <div class="gl"><small class="gl-t">${PI.drop}Rain today</small><b>${Math.round(today.wet * 100)}%</b><p>${today.wet > 0.4 ? 'Bring a car with a roof.' : today.wet ? 'A passing shower.' : 'Not a drop.'}</p></div>
        <div class="gl"><small class="gl-t">${night || h > 12 ? PI.set : PI.rise}${h >= 6.6 && h < 19.6 ? 'Sunset' : 'Sunrise'}</small><b>${h >= 6.6 && h < 19.6 ? '19:36' : '06:36'}</b><p>${h >= 6.6 && h < 19.6 ? 'Sunrise 06:36' : 'Sunset 19:36'}</p></div></div>`;
  },

  // ============================================================ Phone
  r_phone() {
    const tab = this.ptab || 'contacts', ids = this.known().filter((id) => CONTACTS[id]);
    this.nav = tabbar([['recents', 'Recents', 'clock'], ['contacts', 'Contacts', 'person']], tab, 'ptab');
    const callB = (id) => `<button class="rnd" data-a="pcall" data-v="${id}" aria-label="Call">${PI.video}</button>`;
    if (tab === 'recents') {
      const calls = (G.save.data.calls || []).filter((c) => CONTACTS[c.id]);
      const LB = { out: 'Outgoing', noanswer: 'No answer', in: 'Incoming', missed: 'Missed' };
      return big('Recents') + (calls.length ? `<div class="ls">${calls.map((c) => li({ lead: face(c.id), t: CONTACTS[c.id].name, s: `${LB[c.dir] || 'Call'} · ${ago(c.t)}`, a: 'pcard', v: c.id, cls: c.dir === 'missed' || c.dir === 'noanswer' ? 'miss' : '', end: callB(c.id) })).join('')}</div>` : none('call', 'No calls yet', 'Calls you make and get show up here.'));
    }
    const here = G.net.connected ? G.net.remoteList() : [], on = here.length ? sec('On your server') + `<div class="ls">${here.map((p) => li({ lead: face({ name: p.name, pic: p.pic || G.net.picOf(p.netId), color: p.gangColor || '#b13a8e' }), t: p.name, s: p.gang || 'FaceTime them', end: `<button class="rnd" data-a="fcall" data-v="${E(p.id)}" aria-label="FaceTime ${E(p.name)}">${PI.video}</button>` })).join('')}</div>` : '';
    if (!ids.length) return big('Contacts') + (on || none('person', 'No contacts yet', 'People land here when they call you, text you, or you meet them.'));
    const key = (id) => CONTACTS[id].name.replace(/^\W+/, ''), sorted = ids.slice().sort((a, b) => key(a).localeCompare(key(b)));
    let h = big('Contacts') + on, letter = '';
    for (const id of sorted) {
      const C = CONTACTS[id], l = key(id)[0].toUpperCase();
      if (l !== letter) { h += `${letter ? '</div>' : ''}${sec(l)}<div class="ls">`; letter = l; }
      h += li({ lead: face(id), t: C.name, s: C.bio, a: 'pcard', v: id, end: callB(id), cls: 'one' });
    }
    return h + '</div>';
  },
  r_pcard() {
    const id = this.pcard, C = CONTACTS[id];
    if (!C) return '';
    const calls = (G.save.data.calls || []).filter((c) => c.id === id).slice(0, 6), LB = { out: 'Outgoing call', noanswer: 'No answer', in: 'Incoming call', missed: 'Missed call' };
    return `<div class="who" style="--c:${C.color}">${face(id, 'xl')}<h1>${E(C.name)}</h1><p>${E(C.bio)}</p></div>
      <div class="acts"><button data-a="pmsg" data-v="${id}">${PI.chat}Message</button><button data-a="pcall" data-v="${id}">${PI.video}Video call</button></div>
      ${calls.length ? `${sec('Recent calls')}<div class="ls">${calls.map((c) => li({ t: LB[c.dir] || 'Call', cls: c.dir === 'missed' || c.dir === 'noanswer' ? 'miss' : '', end: `<span class="dim">${ago(c.t)}</span>` })).join('')}</div>` : ''}`;
  },
  r_facetime() { return G.facetime ? G.facetime.html() : ''; },

  // ============================================================ Messages
  r_messages() {
    const on = G.net && G.net.connected;
    if (on) {
      this.ensureThread('all', 'Everyone (server)', '🌐', '#1e6bff');
      if (G.net.myGang()) this.ensureThread('gang', 'Gang chat', '🦈', G.net.myGang().color);
      this.act = `<button data-a="newgroup" aria-label="New group">${PI.edit}</button>`;
    }
    const items = Object.values(this.threads).filter((t) => t.msgs.length || t.id === 'tony' || t.id === 'all' || t.id === 'gang' || t.id.startsWith('p:') || t.id.startsWith('g:')).sort((a, b) => b.last - a.last);
    let h = big('Messages') + (items.length ? `<div class="ls bare">${items.map((t) => {
      const m = t.msgs[t.msgs.length - 1], who = m && m.from === 'me' ? 'You: ' : m && t.group && m.from !== 'sys' ? m.from + ': ' : '';
      return li({ lead: face(t), t: t.name, s: m ? who + m.text.slice(0, 90) : 'Say hi', a: 'thread', v: t.id, cls: 'msgr' + (t.unread ? ' new' : ''), end: `<span class="dim">${m ? ago(m.t) : ''}${t.unread ? `<i class="cnt">${t.unread}</i>` : ''}</span>` });
    }).join('')}</div>` : none('chat', 'No messages yet', 'Sign up for a job and somebody will text you.'));
    const others = on ? G.net.remoteList() : [];
    if (others.length) h += sec('Players online') + `<div class="ls">${others.map((p) => li({ lead: face({ name: p.name, pic: p.pic || G.net.picOf(p.netId), color: p.gangColor || '#6d5b86' }), t: p.name, s: p.gang || 'No gang', a: 'dm', v: p.id })).join('')}</div>`;
    return h;
  },
  // quick replies in Tony's thread: ask him for a hangar (the nicest one works)
  tonyReplies() {
    const o = G.airRaces && G.airRaces.tonyOptions();
    if (!o) return '';
    if (o.wait) return `<div class="qreplies"><small>Tony is ignoring you. Try again in ${o.wait} s</small></div>`;
    return `<div class="qreplies"><small>Ask Tony for a hangar</small>${o.list.map((r) => `<button class="qr" data-a="tonyask" data-v="${r.i}">${E(r.text)}</button>`).join('')}</div>`;
  },
  r_thread() {
    const t = this.threads[this.thread];
    if (!t) return '';
    t.unread = 0; this.updateBadge();
    const g = t.group && G.groups ? G.groups.get(t.group) : null, canSend = t.id === 'all' || t.id === 'gang' || t.id.startsWith('p:') || !!g;
    const sub = g ? g.members.map((m) => (m.uid === G.groups.myUid() ? 'You' : m.name)).join(', ') : '';
    return `<div class="th"><button class="cb" data-a="back" aria-label="Back">${PI.back}</button><button class="th-w" ${CONTACTS[t.id] ? `data-a="pcard" data-v="${t.id}"` : g ? 'data-a="ginfo"' : 'disabled'}>${face(t)}<b>${E(t.name)}</b>${sub ? `<small>${E(sub)}</small>` : ''}</button>${CONTACTS[t.id] ? `<button class="cb" data-a="callback" data-v="${t.id}" aria-label="Video call">${PI.video}</button>` : g ? `<button class="cb" data-a="ginfo" aria-label="Group info">${PI.info}</button>` : '<i></i>'}</div>
      <div class="msgs">${this.bubbles(t)}</div>
      ${t.id === 'tony' ? this.tonyReplies() : ''}${t.id === 'marisol' && G.offices ? G.offices.replies() : ''}${t.id === 'ruiz' && G.moray ? G.moray.replies() : ''}
      ${canSend && G.cg.noChat ? '<p class="note">Chat is switched off here.</p>' : canSend ? `<div class="composer"><button data-a="shareloc" aria-label="Share location">${PI.pin}</button><input id="chatin" type="text" maxlength="200" placeholder="Message" autocomplete="off"><button data-a="send" class="send" aria-label="Send">${PI.up}</button></div>` : ''}`;
  },
  bubbles(t) {
    let last = 0;
    return t.msgs.map((m, i) => {
      const nx = t.msgs[i + 1], tail = !nx || nx.from !== m.from, gap = m.t && m.t - last > 600000; last = m.t || last;
      const when = gap ? `<div class="when">${ago(m.t) === 'now' ? 'Now' : ago(m.t)}</div>` : '';
      if (m.from === 'sys') return when + `<div class="sysmsg">${E(m.text)}</div>`;
      return `${when}<div class="bubble ${m.from === 'me' ? 'me' : ''}${tail ? ' tail' : ''}">${m.from !== 'me' && m.from !== 'them' ? `<b>${E(m.from)}</b>` : ''}${E(m.text)}${m.link ? `<button class="loc" data-a="route" data-x="${m.link.x}" data-z="${m.link.z}" data-l="${E(m.link.label || '')}"><span class="pin">${PI.pin}</span><span><b>${E(plain(m.link.label) || 'Location')}</b><small>Tap for the route</small></span></button>` : ''}</div>`;
    }).join('') || '<p class="when">No messages yet</p>';
  },
  // ---- group chats
  r_newgroup() {
    if (!G.net || !G.net.connected) return none('people', 'Group chats are made online', 'Start or join a server in the Online app, then come back.');
    const ppl = G.groups.people(), sel = this.ngSel || (this.ngSel = new Set());
    return `${sec('Group name')}<input id="ngname" type="text" maxlength="24" placeholder="Biscayne Boys">
      ${sec('Add people')}${ppl.length ? `<div class="ls">${ppl.map((p) => li({ lead: face({ name: p.name, pic: p.pic || G.net.picOf(p.netId), color: '#6d5b86' }), t: p.name, a: 'ngpick', v: p.uid, end: `<i class="chk ${sel.has(p.uid) ? 'on' : ''}">${sel.has(p.uid) ? PI.check : ''}</i>` })).join('')}</div>` : '<p class="note">Nobody else is online right now.</p>'}
      ${btn(`Create group${sel.size ? ` (${sel.size + 1})` : ''}`, 'ngcreate', null, 'wide', sel.size ? '' : 'disabled')}
      <p class="note">Everyone in it keeps the chat. Messages sent while someone is offline reach them the next time you play together.</p>`;
  },
  groupMembers(g) {
    const own = G.groups.isOwner(g), me = G.groups.myUid();
    let h = `<div class="ls">${g.members.map((m) => li({ lead: face({ name: m.name, pic: m.uid === me ? G.cg.pic : G.net && G.net.picOf(G.groups.netOf(m.uid)), color: g.color }), T: `${E(m.uid === me ? 'You' : m.name)}${m.uid === g.owner ? `<i class="crown">${PI.crown}</i>` : ''}`, S: G.groups.online(m.uid) ? '<span class="on-dot"></span>Online' : 'Offline', end: own && m.uid !== me ? btn('Remove', 'gremove', m.uid, 'q sm bad') : '' })).join('')}</div>`;
    if (own) {
      const ppl = G.groups.people(g);
      h += sec('Add people') + (ppl.length ? `<div class="ls">${ppl.map((p) => li({ lead: face({ name: p.name, pic: p.pic || G.net.picOf(p.netId), color: '#6d5b86' }), t: p.name, end: btn('Add', 'gadd', p.uid, 'sm') })).join('')}</div>` : `<p class="note">${G.net && G.net.connected ? 'Everyone online is already in it.' : 'Go online to add friends.'}</p>`);
    }
    return h;
  },
  leaveBtn(g) {
    const own = G.groups.isOwner(g), arm = this.gconfirm === g.id;
    return btn(arm ? 'Tap again to confirm' : own ? (g.race ? 'Delete race group (no refund)' : 'Delete group') : 'Leave group', 'grpleave', g.id, 'wide q bad');
  },
  r_ginfo() {
    const t = this.threads[this.thread], g = t && t.group && G.groups.get(t.group);
    if (!g) return none('people', 'This group is gone');
    return `<div class="who" style="--c:${g.color}">${face({ name: g.name, color: g.color, icon: g.race ? 'flag' : 'people' }, 'xl')}<h1>${E(g.name)}</h1><p>${g.race ? 'Race group · ' : ''}${n1(g.members.length, 'member')} · made by ${E(g.owner === G.groups.myUid() ? 'you' : g.ownerName)}</p></div>
      ${g.race ? btn('Open in Race', 'raceg', g.id, 'wide') : ''}${sec('Members')}${this.groupMembers(g)}${this.leaveBtn(g)}`;
  },

  // ============================================================ Jobs
  r_missions() {
    const a = G.missions.active, inv = G.heists ? [...G.heists.invites.values()] : [];
    let h = big('Jobs');
    // heist invites from other players: you don't need to own anything to join
    for (const i of inv) {
      const k = i.plan.kind, how = ['casino', 'gov', 'island', 'bunker'].includes(k) ? (i.plan.approach === 'loud' ? 'Loud' : 'Stealthy') : k === 'mil' ? `Chapter ${i.plan.ch || 1}` : '';
      h += `<div class="cd hot"><small class="kick">Heist invite from ${E(i.name)}</small><h2>${E(HEIST_NAME[k] || 'A heist')}</h2>${how ? `<p>${how}</p>` : ''}<div class="bts">${btn('Join lobby', 'hjoin', i.leader, '', G.heists.job ? 'disabled' : '')}${btn('Decline', 'hdecline', i.leader, 'q')}</div></div>`;
    }
    if (a) h += `<div class="cd now"><small class="kick">${a.def.story ? 'Main story' : 'On it now'}</small><h2>${E(a.def.title)}</h2><p>${E(a.def.steps[a.step] ? a.def.steps[a.step].text : `Talking to ${CONTACTS[a.def.contact].name}`)}</p>
      <div class="bts">${a.loc ? route(a.loc.x, a.loc.z, a.loc.label, 'Route', '') : ''}${btn('Abandon', 'abandon', null, 'q bad')}</div></div>`;
    for (const cid in CONTACTS) {
      const c = CONTACTS[cid];
      if (cid === 'tony' || c.story) continue; // story contacts: their chapters wait on the map
      if (cid === 'zz') {
        const z = this.zzOffer || (this.zzOffer = G.missions.makeZZ());
        h += `<div class="cd">${li({ lead: face(cid), t: c.name, s: `Gig work · ${n1(G.save.data.missions.zz, 'delivery').replace('deliverys', 'deliveries')} done`, cls: 'hd' })}<div class="offer"><span><b>${E(z.title)}</b><small>${E(z.desc)}</small></span><em>${fmtMoney(z.pay)}</em></div>${btn('Take the gig', 'startzz', null, 'wide', a ? 'disabled' : '')}</div>`;
        continue;
      }
      const all = G.missions.contactMissions(cid), done = all.filter((x) => x.done).length, nx = all.find((x) => !x.done && !x.locked), left = all.length - done - 1;
      if (!all.length) continue;
      h += `<div class="cd">${li({ lead: face(cid), t: c.name, s: c.bio, cls: 'hd' })}<div class="pips">${all.map((x) => `<i class="${x.done ? 'on' : x === nx ? 'cur' : ''}"></i>`).join('')}<small>${done} of ${all.length}</small></div>
        ${nx ? `<div class="offer"><span><b>${E(nx.m.title)}</b><small>${E(nx.m.desc)}</small></span><em>${fmtMoney(nx.m.pay)}</em></div>${btn('Sign up', 'start', nx.m.id, 'wide', a ? 'disabled' : '')}${left > 0 ? `<p class="note c">${n1(left, 'more job')} after this one</p>` : ''}` : `<p class="note c">All done. ${E(c.name.split(' ')[0])} owes you one.</p>`}</div>`;
    }
    return h;
  },

  // ============================================================ Gangs
  r_gangs() {
    if (!G.net || !G.net.connected) return big('Gangs') + none('people', 'Gangs live online', "Members can't hurt each other, share a chat and see each other on the map.") + btn('Go online', 'app', 'mp', 'wide');
    const g = G.net.myGang();
    let h = big('Gangs') + G.net.myInvites().map((i) => `<div class="cd hot"><small class="kick">Gang invite</small><h2>${E(i.name)} wants you in</h2><div class="bts">${btn('Join', 'gaccept', i.gangId)}${btn('Decline', 'gdecline', i.gangId, 'q')}</div></div>`).join('');
    if (!g) {
      const gf = this.gfocus && G.net.remotes.get(this.gfocus);
      h += `<div class="cd gf"><h2>Start a gang</h2>${gf ? `<p>Then you can invite ${E(gf.name)}.</p>` : ''}<input id="gname" type="text" maxlength="20" placeholder="Biscayne Sharks"><div class="colors">${GANG_COLORS.map((c) => `<i data-a="gcol" data-v="${c}" class="${(this.gcol || GANG_COLORS[0]) === c ? 'on' : ''}" style="background:${c}"></i>`).join('')}</div>${btn('Create gang', 'gcreate', null, 'wide')}</div>${sec('Gangs on this server')}`;
      const L = G.net.gangs();
      return h + (L.length ? `<div class="ls">${L.map((x) => li({ lead: face({ name: x.name, color: x.color }), t: x.name, s: n1(x.members.length, 'member') })).join('')}</div>` : '<p class="note">None yet. Be the first.</p>');
    }
    const free = G.net.remoteList().filter((p) => !p.gangId).sort((a, b) => (b.id === this.gfocus) - (a.id === this.gfocus)); // (whoever you came here to invite first)
    return h + `<div class="who sm" style="--c:${g.color}">${face({ name: g.name, color: g.color }, 'xl')}<h1>${E(g.name)}</h1><p>${n1(g.members.length, 'member')}</p></div><div class="acts"><button data-a="thread" data-v="gang">${PI.chat}Gang chat</button><button data-a="gleave">${PI.door}Leave</button></div>
      ${sec('Members')}<div class="ls">${g.members.map((m) => li({ lead: face({ name: G.net.nameOf(m), pic: G.net.picOf(m), color: g.color }), T: `${E(G.net.nameOf(m))}${m === g.leader ? `<i class="crown">${PI.crown}</i>` : ''}` })).join('')}</div>
      ${sec('Invite players')}${free.length ? `<div class="ls">${free.map((p) => li({ lead: face({ name: p.name, pic: p.pic || G.net.picOf(p.netId), color: '#6d5b86' }), t: p.name, end: btn('Invite', 'ginvite', p.id, 'sm'), cls: p.id === this.gfocus ? 'gf' : '' })).join('')}</div>` : '<p class="note">Everyone online already has a gang.</p>'}`;
  },

  // ============================================================ Zamazama: the shop, your cars, tracking
  zTabs(on) {
    const { n, total } = G.drones.cartSum(), bump = this.zBump ? ' bump' : ''; this.zBump = 0;
    this.nav = tabbar([['zama', 'Shop', 'box', 'app'], ['cart', `Cart${n ? `<i class="zc${bump}">${n}</i>` : ''}`, 'bag', 'app'], ['track', 'Orders', 'drone', 'track'], ['zcar', 'Your cars', 'car', 'app']], on, 'app');
    // what's in it, always in reach: open the cart from the shop, order from the cart
    if (n && on === 'zama') this.nav = `<button class="zbar${bump}" data-a="app" data-v="cart">${PI.bag}<b>${n1(n, 'item')} in your cart</b><span>${fmtMoney(total)}</span>${PI.go}</button>` + this.nav;
    if (n && on === 'cart') { const less = total - G.save.data.money; this.nav = `<button class="zbar buy" data-a="zcheckout" ${less > 0 ? 'disabled' : ''}><b>${less > 0 ? `You need ${fmtMoney(less)} more` : `Order ${n1(n, 'item')}`}</b><span>${fmtMoney(total)}</span></button>` + this.nav; }
  },
  zPic(it) {
    const art = it.weapon ? ICON[it.weapon] : it.ammo ? PI.box : it.id === 'drill' ? ICON.drill : it.id.startsWith('medkit') ? ICON.medkit : it.id === 'armor' ? ICON.armor : it.id === 'snack' ? ICON.snack : PI.box;
    const key = it.weapon ? 'gun:' + it.weapon : it.id === 'drill' ? 'gun:drill' : it.id === 'snack' ? 'sandwich' : it.id;
    return hasPic(key) ? `<img data-pic="${key}" alt="">` : art;
  },
  zItem(s, it, why = '') {
    const D = G.drones, inv = G.save.data.inv, owned = (it.weapon && inv.weapons[it.weapon]) || itemOwned(it), air = zSingle(it) && D.coming(it), need = !owned && !!D.why(it), q = owned || air ? 0 : D.inCart(it.id), can = !owned && !air && !D.why(it, (k) => D.inCart(k) > 0);
    const add = can ? `<button class="zadd${q ? ' on' : ''}" data-a="zadd" data-v="${it.id}" aria-label="${q && zSingle(it) ? `Take the ${E(it.name)} out of the cart` : `Put ${q ? 'one more' : 'a'} ${E(it.name)} in the cart`}">${q ? (zSingle(it) ? PI.check : `<b>${q}</b>`) : PI.plus}</button>` : '';
    return `<div class="zit"><span class="zpic" style="--c:${s.color}">${this.zPic(it)}</span>${add}<b>${E(it.name)}</b><small${why ? ' class="why"' : ''}>${E(why || it.desc)}</small><div><em>${fmtMoney(it.price)}</em>${owned ? got('Owned') : air ? got('Coming') : btn(need ? 'Need gun' : 'Buy', 'buy', it.id, 'sm', `data-s="${s.id}" ${need ? 'disabled' : ''}`)}</div></div>`;
  },
  r_zama() {
    const intro = this.zIntro, ex = hasExpress(), s = ZSHOPS.find((x) => x.id === this.zshop), n = G.drones.orders.length;
    this.zIntro = 0; this.zTabs('zama');
    const IC = { pharmacy: ICON.medkit, ammo: ICON.pistol, hammer: PI.wrench };
    const cats = `<div class="cats">${[{ id: '', name: 'For you', icon: PI.star }, ...ZSHOPS.map((x) => ({ id: x.id, name: x.name.replace('MediQuick ', ''), icon: IC[x.id] }))].map((x) => `<button class="${(this.zshop || '') === x.id ? 'on' : ''}" data-a="zshop" data-v="${x.id}">${x.icon}${E(x.name)}</button>`).join('')}</div>`;
    let h = `<div class="zhead${intro ? ' intro' : ''}"><div class="zl">zamazama<span class="zdot">.</span></div><small>${PI.pin}Drone to ${E(here())} in ${ex ? EXPRESS_ITEM : 10} s</small></div>${n ? `<button class="ztrack" data-a="track">${PI.drone}<b>${n1(n, 'order')} on the way</b><span>Track</span></button>` : ''}${cats}`;
    if (s) return h + `<div class="zgrid">${s.items.map((it) => this.zItem(s, it)).join('')}</div>`;
    // what you buy the most, then what you could use (drones.js)
    const F = G.drones.forYou(), grid = (L) => `<div class="zgrid">${L.map((x) => this.zItem(x.S, x.it, x.why)).join('')}</div>`;
    if (F.top.length) h += sec('Your most bought') + grid(F.top);
    if (F.more.length) h += sec(F.top.length ? 'You might need' : 'Popular in Miami') + grid(F.more);
    return h + (ex ? `<div class="cd zx own"><h2>${PI.bolt}ExpressAir</h2><p>You're a member for life. Items in ${EXPRESS_ITEM} s, cars in ${EXPRESS_CAR} s.</p></div>` : `<div class="cd zx"><h2>${PI.bolt}ExpressAir</h2><p>Items in ${EXPRESS_ITEM} seconds, cars in ${EXPRESS_CAR} seconds, from any garage. Pay once, keep it forever.</p>${btn(this.zxArm ? 'Tap again to buy' : fmtMoney(EXPRESS_PRICE), 'zexpress', null, this.zxArm ? 'arm' : '')}</div>`);
  },
  // everything you picked, in one delivery
  r_cart() {
    this.zTabs('cart');
    const C = G.drones.cart(), { n, total } = G.drones.cartSum(), ex = hasExpress();
    if (!C.length) return big('Cart') + none('bag', 'Your cart is empty', 'Tap + on anything in the shop and one drone brings it all.') + btn('Go to the shop', 'app', 'zama', 'wide q');
    const row = ({ S, it, q }) => `<div class="zln"><span class="zpic" style="--c:${S.color}">${this.zPic(it)}</span><span class="tx"><b>${E(it.name)}</b><small>${fmtMoney(it.price * q)}${q > 1 ? ` · ${fmtMoney(it.price)} each` : ''}</small></span><span class="zq"><button data-a="zqty" data-v="${it.id}" data-n="-1" aria-label="${q > 1 ? 'One less' : 'Remove'}: ${E(it.name)}">${q > 1 ? MINUS : PI.trash}</button>${zSingle(it) ? '' : `<b>${q}</b><button data-a="zqty" data-v="${it.id}" data-n="1" aria-label="One more: ${E(it.name)}">${PI.plus}</button>`}</span></div>`;
    const kv = (k, v) => `<div class="kv"><span>${k}</span><b>${v}</b></div>`;
    return `${big('Cart', btn('Empty', 'zempty', null, 'sm q'))}${C.map(row).join('')}<div class="ls kvs zsum">${kv(n1(n, 'item'), fmtMoney(total))}${kv(`One drone, ${ex ? EXPRESS_ITEM : 10} seconds`, 'Free')}${kv('You have', fmtMoney(G.save.data.money))}</div>`;
  },
  r_track() {
    this.zTabs('track');
    const L = G.drones.orders, o = this.trackOrder && L.includes(this.trackOrder) ? this.trackOrder : L[L.length - 1] || this.trackOrder;
    if (!o) return big('Orders') + none('box', 'Nothing on the way', 'Order something, or have one of your cars flown in.');
    const left = Math.max(0, o.eta - o.t), k = clamp(o.t / o.eta, 0, 1), stage = k >= 1 ? 3 : k > 0.75 ? 2 : k > 0.1 ? 1 : 0;
    const steps = ['Order placed', o.car ? 'Lifted out of your garage' : 'Drone in the air', 'Almost there', 'Delivered'];
    return `${big('Orders')}<div class="cd trk"><small class="kick">${o.car ? 'Heavy-lift drone' : 'Drone delivery'}${o.express ? ' · ExpressAir' : ''}</small><h2>${E(o.label)}</h2>${o.items && o.items.length > 1 ? `<p class="zin">${E(contents(o.items))}</p>` : ''}
      <div class="ring" style="--k:${(k * 100).toFixed(1)}"><span>${k >= 1 ? PI.check : `<b>${Math.ceil(left)}</b><small>seconds</small>`}</span></div>
      <div class="path"><span>${o.car ? PI.key : PI.bag}</span><i><u style="width:${k * 100}%"></u><em style="left:${k * 100}%">${PI.drone}</em></i><span>${PI.pin}</span></div>
      <ol class="steps">${steps.map((t, i) => `<li class="${i <= stage ? 'on' : ''}">${t}</li>`).join('')}</ol></div>
      ${L.length > 1 ? sec('Other orders') + `<div class="ls">${L.filter((x) => x !== o).map((x) => li({ lead: sq('box', '#f07a12'), t: x.label, s: `${Math.max(0, Math.ceil(x.eta - x.t))} s away`, a: 'trackthis', v: L.indexOf(x) })).join('')}</div>` : ''}`;
  },
  r_zcar() {
    this.zTabs('zcar');
    const recs = G.save.data.garage.slice().sort((a, b) => a.floor * 10 + a.spot - (b.floor * 10 + b.spot)), pc = G.player.char;
    let h = big('Your cars') + `<p class="lead">Flown to wherever you are for $100.${hasExpress() ? ` ExpressAir: ${EXPRESS_CAR} seconds from any garage.` : ''}</p>`;
    if (!recs.length) return h + none('car', 'No cars yet', 'Buy one at Sunset Motors or Wheelie World, or park any car in your garage.') + this.zair();
    // grouped by the garage each car is parked in: that's where the drone picks it up
    const groups = new Map();
    for (const r of recs) { const H = G.garage.homeOf(r); if (!groups.has(H.key)) groups.set(H.key, { H, recs: [] }); groups.get(H.key).recs.push(r); }
    for (const { H, recs: rs } of [...groups.values()].sort((a, b) => (a.H.key === 'main' ? -1 : b.H.key === 'main' ? 1 : 0))) {
      const g = H.key === 'main' ? G.places.myGarage() : null, nm = g ? g.name : H.name, x = g ? g.doorX : H.x, z = g ? g.doorZ : H.z;
      h += sec(`${E(nm)} · ${carEta(dist(H.x, H.z, pc.x, pc.z))} s away`, route(x, z, nm, 'Route', 'q xs')) + rs.map((r) => {
        const d = VEH[r.type], many = G.save.capacity(r.loc).floors > 1;
        return `<div class="car${r.out ? ' out' : ''}">${ride(r.type, r.paint, d.kind)}<span class="tx"><b>${E(d.name)}</b><small>${many ? `Floor ${r.floor + 1} · ` : ''}Bay ${r.spot + 1}${d.kind === 'bike' ? ` · wheelies $${d.trick}/s` : ''}</small></span>${r.out ? chip('Out with you') : btn('Deliver', 'deliver', r.id, 'sm')}</div>`;
      }).join('');
    }
    return h + this.zair();
  },
  // helicopters: the Moray's (Captain Ruiz sends it) and the ones in your base hangars (a pilot flies them out)
  zair() {
    const rows = [], M = G.moray, Bs = G.bases;
    const row = (type, paint, kind, name, sub, end) => rows.push(`<div class="car">${ride(type, paint, kind)}<span class="tx"><b>${E(name)}</b><small>${E(sub)}</small></span><span class="two">${end}</span></div>`);
    if (M && M.heliOwned()) row('halcyon', 0x4a6a86, 'heli', 'Halcyon AH-4', "The Moray's moon bay", M.heliOut() ? chip('Out') : btn('Send', 'zheli', 'moray', 'sm'));
    if (Bs) for (const B of Bs.list) {
      if (!Bs.owned(B)) continue;
      Bs.myPlanes(B).forEach((r, i) => {
        const d = VEH[r.type];
        if (!d) return;
        const o = Bs.outPlanes.get(r), out = o && !o.removed && !o.destroyed, k = `${B.id}:${i}`;
        row(r.type, r.paint, d.kind, d.name, `${B.name} hangar · bay ${i + 1}`, out ? chip('Out') : (d.kind === 'heli' ? btn('Deliver', 'zheli', k, 'sm') : '') + btn(this.sellArm === k ? 'Tap again' : 'Sell ' + fmtMoney(Bs.sellValue(r)), 'zsell', k, 'sm q' + (this.sellArm === k ? ' arm' : '')));
      });
    }
    return rows.length ? `${sec('Aircraft')}${rows.join('')}<p class="note">A pilot flies helicopters to the nearest clear spot. Selling frees the hangar bay.</p>` : '';
  },

  // ============================================================ Ryder
  r_ryder() {
    const R = G.ryder; if (!R) return '';
    const J = R.job, pc = G.player.char;
    let h = '<div class="ry"><b class="rylogo">Ryder<i>.</i></b><small>A driver anywhere in Miami. Fares go by distance.</small></div>';
    if (J) {
      const eta = J.stage === 'coming' ? Math.max(5, Math.round(R.eta() / 5) * 5) : 0;
      const st = J.stage === 'coming' ? `${eta} s away` : J.stage === 'wait' ? 'At the curb, waiting for you' : J.stage === 'ride' ? 'On your trip' : 'Trip over';
      return h + `<div class="cd now"><small class="kick">${st}</small><h2>${E(plain(J.dest.label))}</h2>${li({ lead: face({ name: J.name, color: '#12805e' }), t: J.name, s: J.model, end: `<b class="pr">${fmtMoney(J.fare)}</b>`, cls: 'hd' })}${J.stage === 'coming' || J.stage === 'wait' ? btn('Cancel ride', 'rycancel', null, 'wide q bad') : ''}</div>`;
    }
    R.list = R.places();
    if (!R.list.length) return h + none('pin', 'Nowhere to go yet', 'Drop a pin on the map and it shows up here.');
    return h + sec('Where to?') + `<div class="ls">${R.list.map((o, i) => { const d = dist(pc.x, pc.z, o.x, o.z); return li({ lead: sq('pin', '#0f8f68'), t: plain(o.label), s: `${G.map.districtAt(o.x, o.z)} · ${(d / 1000).toFixed(1)} km`, end: d < 150 ? '<span class="dim">You\'re here</span>' : btn(fmtMoney(R.quote(o)), 'ryreq', i, 'sm') }); }).join('')}</div>`;
  },

  // ============================================================ QuickBuck
  r_stats() {
    const Q = G.qb; if (!Q) return '';
    const d = G.save.data, s = d.stats, net = G.net && G.net.connected ? G.net.remoteList() : [], to = this.qbTo;
    const row = (k, v) => `<div class="kv"><span>${k}</span><b>${v}</b></div>`;
    return `<div class="qbc"><div><b class="qblogo">Quick<i>Buck</i></b>${PI.cash}</div><small>Balance</small><strong>${fmtMoney(d.money)}</strong><span>${E(d.name || '')}</span></div>
      ${sec('Send to a friend')}${net.length ? `<div class="ppl">${net.map((p) => `<button class="${to === p.id ? 'on' : ''}" data-a="qbto" data-v="${p.id}">${face({ name: p.name, pic: p.pic || G.net.picOf(p.netId), color: p.gangColor || '#12805e' })}<small>${E(p.name)}</small></button>`).join('')}</div>${to ? `<div class="amt"><i>$</i><input id="qbamt" type="text" inputmode="numeric" placeholder="0" autocomplete="off">${btn('Send', 'qbsend')}</div>` : ''}` : '<p class="note">Friends on your server show up here.</p>'}
      ${G.cg.card(btn)}
      ${sec('Activity')}${Q.feed.length ? `<div class="ls">${Q.feed.slice(0, 20).map((x) => li({ lead: `<span class="sq ${x.d}">${x.d === 'in' ? PI.down : PI.up}</span>`, t: x.w, s: `${x.n} · ${Q.ago(x.t)}`, end: `<b class="pr ${x.d}">${x.d === 'in' ? '+' : '−'}${fmtMoney(x.a)}</b>` })).join('')}</div>` : '<p class="note">Nothing yet. Job payouts land here.</p>'}
      ${sec('Career')}<div class="ls kvs">${row('Total earned', fmtMoney(s.earned))}${row('Stores robbed', s.robberies)}${row('Vaults cracked', s.vaults)}${row('Heists', s.heists || 0)}${row('Jobs done', s.missions)}${row('Cars owned', d.garage.length)}</div>
      ${sec('Fitness')}<div class="cd">${spec('Strength', `${d.fitness.str}`, d.fitness.str / 100)}${spec('Stamina', `${d.fitness.sta}`, d.fitness.sta / 100)}${spec('Max health', G.player.maxHealth(), G.player.maxHealth() / 200)}</div>
      <p class="note">Your stories are in the map menu, under Progress.</p>`;
  },

  // ============================================================ Harbor: your boats, the piers, what's for sale
  r_harbor() {
    const M = G.marina; if (!M) return none('boat', 'No signal out here');
    const pc = G.player.char, f = M.fleet(), near = M.nearest(pc.x, pc.z), there = near.d < 130, km = (d) => (d < 950 ? `${Math.round(d / 10) * 10} m` : `${(d / 1000).toFixed(1)} km`);
    let h = `${big('Harbor')}<div class="hb-sea"><small>${there ? 'You\'re at' : 'Nearest pier'}</small><b>${E(near.Q.name)}</b><span>${E(near.Q.sub)}${there ? '' : ` · ${km(near.d)}`}</span>${there ? '' : route(near.Q.gate[0], near.Q.gate[1], near.Q.name, 'Directions', 'sm')}<svg viewBox="0 0 300 26" preserveAspectRatio="none" aria-hidden="true"><path d="M0 12c25 0 25-8 50-8s25 8 50 8 25-8 50-8 25 8 50 8 25-8 50-8 25 8 50 8v14H0z"/></svg></div>${this.hbMsg ? `<div class="hb-msg" role="status">${E(this.hbMsg)}</div>` : ''}`;
    h += sec('Your boats') + (f.length ? f.map((b) => { const at = b.live && b.live.driver === pc; return `<div class="hb-b"><img data-pic="veh:${b.type}:${b.paint}" alt=""><div><span class="tx"><b>${E(b.name)}</b><small>${E(b.where)}</small></span>${at ? '' : btn(there ? 'To this pier' : 'Bring', 'hb', b.key, 'sm')}</div></div>`; }).join('') + `<p class="note">${there ? 'She comes in alongside the visitors\' berth at the end of the pier.' : 'Away from a pier she comes to the nearest shore she fits. The big ones need a pier.'}</p>` : `<p class="note">You don't own a boat yet. Solana Yachts sells them, from a speedboat to a 115 foot yacht.</p>`);
    const Y = M.forSale(); if (Y.length) h += sec('For sale at Solana Yachts') + `<div class="ls">${Y.map((y) => li({ lead: ride(y.type, VEH[y.type].cols[0], 'boat'), t: VEH[y.type].name, s: fmtMoney(y.price), end: route(y.x, y.z, 'Solana Yachts', 'Visit') })).join('')}</div>`;
    h += sec('Piers') + `<div class="ls">${M.piers().map((Q) => li({ lead: sq('pin', '#0e7fa8'), t: Q.name, s: Q.name === near.Q.name && near.d < 6 ? Q.what : `${km(Q.d)} away`, end: Q.name === near.Q.name && near.d < 6 ? '<span class="dim">Here</span>' : route(Q.x, Q.z, Q.name) })).join('')}</div>`;
    return h;
  },

  // ============================================================ Concierge (office owners): concierge.js does the work
  r_concierge() {
    const C = G.concierge, H = G.offices && G.offices.mine(), d = G.save.data;
    if (!C || !H) return `<div class="cg-lock"><div class="cg-bell">${ICONS.concierge}</div><h1>By lease only</h1><p>Lease an office in Estates and the Concierge is yours: your garage brought round, the helicopter, a car and driver, your boats and aircraft, and a discreet courier for anything hot.</p>${btn('See offices', 'app', 'homes', 'wide')}</div>`;
    const hr = G.R.hour, greet = hr < 5 || hr >= 18 ? 'Good evening' : hr < 12 ? 'Good morning' : 'Good afternoon';
    const row = (lead, t, s, v, b, dis) => li({ lead, t, s, end: btn(b, 'cg', v, 'sm q', dis ? 'disabled' : '') }), group = (t, rows, e) => sec(t) + (rows.length ? `<div class="ls">${rows.join('')}</div>` : `<p class="note">${e}</p>`);
    const cars = d.garage.filter((r) => r.loc === 'off:' + H.id && VEH[r.type]), F = C.nearestField(), gold = '#4a3a1c';
    let h = `<div class="cg-hero"><small>${E(H.name)}</small><h1>${greet}, ${E(d.name || 'boss')}.</h1><p>How may we help?</p></div>${this.cgMsg ? `<div class="cg-msg">${E(this.cgMsg)}</div>` : ''}`;
    h += group('Your office garage', cars.map((r) => row(ride(r.type, r.paint, VEH[r.type].kind), VEH[r.type].name, r.out ? 'Out with you' : 'Brought round, on the house', 'car:' + r.id, 'Bring', r.out)), 'Park a car in the office garage and we bring it round.');
    h += group('Travel', [row(sq('car', gold), 'Car service', 'A driver in a black limo', 'service', 'Call'), row(sq('heli', gold), 'Office helicopter', 'Lands next to you, or on your roof', 'heli', 'Send'), ...C.helis().map((x) => row(sq('heli', gold), x.name, `${x.where} hangar`, 'bheli:' + x.key, 'Send'))]);
    h += group('Boats, to the nearest shore', C.boats().map((b) => row(sq('boat', gold), b.name, b.where, 'boat:' + b.key, 'Bring')), 'No boats yet. Solana Yachts on Flamingo Pier sells them, Reel Deal in Islamorada too.');
    h += group(`Aircraft, to ${F ? E(F.name) : 'the nearest airfield'}`, C.planes().map((p) => row(sq('plane', gold), p.name, p.where + (p.out ? ' · in the air' : ''), 'plane:' + p.key, 'Fly in', p.out)), 'No aircraft yet. Buy a hangar at MIA, or add one to a base.');
    return h;
  },

  // ============================================================ Settings
  r_settings() {
    const s = G.save.data.settings;
    const sel = (k, o) => `<select data-k="${k}">${o.map(([v, l]) => `<option value="${v}"${String(s[k]) === String(v) ? ' selected' : ''}>${l}</option>`).join('')}</select>`;
    const tog = (k) => `<label class="sw2"><input type="checkbox" data-k="${k}"${s[k] ? ' checked' : ''}><i></i></label>`;
    const rng = (k, a, b, st) => `<input type="range" data-k="${k}" min="${a}" max="${b}" step="${st}" value="${s[k]}">`;
    const r = (ic, c, t, end) => li({ lead: sq(ic, c), t, end });
    return `${big('Settings')}<div class="ls"><div class="li me">${face({ name: G.save.data.name || '?', pic: G.cg.pic, color: '#d6337f' })}${G.cg.name ? `<span class="tx"><b>${E(G.cg.name)}</b><small>Your CrazyGames name</small></span>` : `<span class="tx"><input id="pname" type="text" maxlength="16" value="${E(G.save.data.name)}" aria-label="Your name" autocomplete="off"></span>${btn('Save', 'rename', null, 'sm')}`}</div></div>
      ${sec('Graphics')}<div class="ls">${gfxHtml()}${advHtml()}${r('gauge', '#2f7bff', 'Frame cap', sel('fpsCap', [[30, '30'], [60, '60']]))}${r('chart', '#18a558', 'Show FPS', tog('showFps'))}${G.R.ultra ? r('map', '#7d42ff', 'Minimap in 3D', tog('mini3d')) : ''}</div>
      ${sec('Sound')}<div class="ls">${r('sound', '#ff4d8f', 'Effects', rng('volume', 0, 1, 0.05))}${r('music', '#a14dff', 'Music', rng('music', 0, 1, 0.05))}${r('music', '#d6337f', 'Dynamic music', tog('score'))}</div>
      ${sec('Online')}<div class="ls">${r('people', '#7d42ff', 'Take over as host', tog('takeover'))}</div><p class="note">When the host leaves, the server can go on with you as the new host.</p>
      ${sec('Controls')}<div class="ls">${r('look', '#2f7bff', 'Look speed', rng('sens', 0.3, 2.5, 0.1))}${r('invert', '#6b6678', 'Invert look', tog('invertY'))}${r('aim', '#e5383b', 'Aim assist', tog('aimAssist'))}${r('plane', '#1fa3d8', 'Flight assist', tog('flightAssist'))}${G.isTouch ? r('gauge', '#18a558', 'Button size', rng('tsize', 0.8, 1.35, 0.05)) + r('car', '#f08a1d', 'Gas and brake pedals', tog('pedals')) : ''}</div>
      <p class="note">Flight assist levels the plane when you let go, holds height in turns and won't let you stall.</p>
      <div class="ls">${li({ lead: sq('help', '#f08a1d'), t: 'Controls', a: 'help', end: PI.go })}${li({ lead: sq('pause', '#6b6678'), t: 'Pause menu', a: 'pause', end: PI.go })}${li({ lead: sq('lock', '#4b5fd6'), t: 'Privacy', a: 'privacy', end: PI.go })}</div>
      <div class="ls">${li({ lead: sq('trash', '#c81e3a'), t: this.resetArm ? 'Tap again to erase everything' : 'Start over', s: this.resetArm ? '' : 'Erases your save', a: 'reset', cls: 'bad' })}</div>
      <p class="note">Want a new look? Buy an apartment and use the wardrobe.</p>`;
  },

  // first launch: who are you?
  r_welcome() {
    const n = G.save.data.name;
    return `<div class="wel"><svg class="wlogo" viewBox="0 0 555 222" aria-label="Miami Theft"><use href="#logo"/></svg><div class="wbox"><h1>Welcome to Miami</h1><p>New in town? Everybody here needs a name.</p>
      <input id="wname" type="text" maxlength="16" placeholder="Your name" value="${/^Player\d+$/.test(n) ? '' : E(n)}" autocomplete="off">
      ${btn("Let's go", 'welcome', null, 'wide')}<small class="wpriv">If you play online, others see this name.</small></div></div>`;
  },

  // ============================================================ Estates: apartments, offices, gym memberships, hangars
  r_homes() {
    const d = G.save.data, tab = this.etab || 'homes', own = (u) => d.homes.owned.includes(u.id), hang = d.hangars || [];
    this.nav = tabbar([['homes', 'Homes', 'home'], ['offices', 'Offices', 'tower'], ['gyms', 'Gyms', 'gym'], ['hangars', 'Hangars', 'hangar']], tab, 'etab');
    const stars = (n) => `<span class="stars">${PI.star.repeat(n)}</span>`, pic = (h) => property({ h: h.h, color: h.color || { high: 0xdfe7ee, mid: 0xf2c9b0, low: 0xf5b8a0 }[h.tier], id: h.id, low: h.kind !== 'tower' && h.h < 40 });
    const card = (p, title, right, sub, chips, rows, rt, mine) => `<div class="cd pr-c${mine ? ' mine' : ''}">${p}<div class="pr-b"><div class="pr-h"><h2>${title}</h2>${right}</div><p>${sub}</p>${chips ? `<div class="chips2">${chips}</div>` : ''}${rows}${rt}</div></div>`;
    const line = (t, end) => `<div class="ln"><span>${t}</span>${end}</div>`;
    const bal = `<span class="bal">${fmtMoney(d.money)}</span>`;
    if (tab === 'homes') {
      const mine = G.map.homes.flatMap((h) => h.units.filter(own).map((u) => ({ h, u })));
      const MN = MANSION, my = G.mansions.owns(), pad = G.mansions.pad, villa = card(property({ h: 14, color: 0xeadfc8, id: 'casa-aurelia', low: true }), MN.name, stars(3), MN.where, [['car', 'Own drive'], ['drop', 'Pool and dock'], ['gym', 'Spa'], ['star', 'Cinema']].map(([i, t]) => chip(PI[i] + t)).join(''), line('<b>The whole mansion</b><small>Thirteen rooms</small>', my ? got('Yours') : buyBtn(this, 'm:aurelia', MN.price, 'emansion', 'aurelia')), route(pad[0], pad[1], MN.name, 'Route to the gate', 'q wide'), my);
      let o = big('Homes', bal) + sec('On the island') + villa + (mine.length ? sec('Your keys') + `<div class="ls">${mine.map(({ h, u }) => li({ lead: sq('key', '#b4741a'), t: u.name, s: `${h.name} · ${SIZE_NAME[u.size]}`, end: route(h.doorX, h.doorZ, h.name, 'Go', 'q sm') })).join('')}</div>` : '') + sec('For sale');
      const list = G.map.homes.filter((h) => !h.office && !h.eqx && !h.tores), low = (h) => Math.min(...h.units.map((u) => u.price));
      for (const h of list.sort((a, b) => a.units.every(own) - b.units.every(own) || low(a) - low(b))) {
        const perks = [h.garage && ['car', 'Garage'], h.gym && ['gym', 'Gym'], h.roof === 'pool' && ['drop', 'Rooftop pool'], h.roof && h.roof !== 'pool' && ['star', 'Rooftop terrace']].filter(Boolean).map(([i, t]) => chip(PI[i] + t)).join('');
        o += card(pic(h), E(h.name), stars({ high: 3, mid: 2, low: 1 }[h.tier]), E(G.map.districtAt(h.cx, h.cz)), perks, h.units.map((u) => line(`<b>${E(u.name)}</b><small>${SIZE_NAME[u.size]}</small>`, own(u) ? got('Yours') : buyBtn(this, 'u:' + u.id, u.price, 'ebuy', u.id, `data-h="${h.id}"`))).join(''), route(h.doorX, h.doorZ, h.name, 'Route to the lobby', 'q wide'), h.units.some(own));
      }
      return o;
    }
    if (tab === 'offices' && G.offices) {
      const O = G.offices, cur = O.mine();
      let o = big('Offices', bal) + '<p class="lead">One at a time. Every office has Marisol at the front desk, the planning screen for the big jobs, a lounge and a coffee bar. Moving trades your old one in at half price.</p>';
      for (const h of O.list) {
        const T = O.tier(h), m = cur === h, trade = cur && !m ? Math.round(cur.price * 0.5) : 0;
        o += card(pic(h), E(h.name), stars((T.stars.match(/★/g) || [1]).length), E(T.where), chip(PI.tower + Math.round(h.h) + ' m') + chip(PI.car + E(T.garage)) + chip(PI.heli + 'Helipad'), line(m ? '<b>Your office</b>' : `<b>Lease</b>${trade ? `<small>${fmtMoney(trade)} trade-in taken off</small>` : ''}`, m ? got('Yours') : buyBtn(this, 'o:' + h.id, h.price - trade, 'eoffice', h.id)), route(h.doorX, h.doorZ, h.name, 'Route to the lobby', 'q wide'), m);
      }
      if (G.port) {
        const m = G.port.owned();
        o += sec('Port') + card(`<div class="pic sea">${PI.sub}</div>`, E(PORT.name), '', 'South Dade coast, off the Dixie Highway', chip(PI.anchor + 'Two piers') + chip(PI.sub + 'Submarine'), `<p class="note">Home of the Moray: the quiet way onto the island and back in the Island Raid. Your crew drives it, not you.</p>` + line(m ? '<b>Your port</b>' : '<b>Buy</b>', m ? got('Yours') : buyBtn(this, 'p:port', PORT.price, 'eport', 'port')), route(PORT.office.door[0], PORT.office.door[1], PORT.name, 'Route to the port', 'q wide'), m);
      }
      return o;
    }
    if (tab === 'gyms') {
      return big('Gyms', bal) + '<p class="lead">Resident gyms that take members. Training raises your strength and stamina.</p>' + G.map.homes.filter((x) => x.gym).map((h) => { const m = G.homes && G.homes.member(h); return card(pic(h), E(h.name), '', E(G.map.districtAt(h.cx, h.cz)), chip('Treadmills') + chip('Weights') + chip('Bags'), line('<b>Membership</b>', m ? got('Member') : buyBtn(this, 'g:' + h.id, GYM_PRICE, 'egym', null, `data-h="${h.id}"`)), route(h.doorX, h.doorZ, h.name, 'Route', 'q wide'), m); }).join('');
    }
    return big('Hangars', bal) + '<p class="lead">The airfields: one enormous hangar each, with three aircraft stands, a mezzanine, catwalks and a lift to somewhere Pixel likes. A plane comes with it.</p>' + AIRFIELDS.map((A) => { const m = (d.airfields || []).includes(A.id); return card(`<div class="pic air">${PI.plane}</div>`, E(A.name), '', '3 stands · office · lounge · bunks', chip(`${A.hangar.w} × ${A.hangar.d} m`) + chip(PI.gauge + `${A.x1 - A.x0} m runway`), line(m ? '<b>Your hangar</b>' : '<b>Buy</b>', m ? got('Yours') : buyBtn(this, 'af:' + A.id, A.price, 'eafield', A.id)), route((A.drive.x0 + A.drive.x1) / 2, (A.drive.z0 + A.drive.z1) / 2, A.name)); }).join('')
      + '<p class="lead">At Miami International. Any hangar opens the airfield gates, comes with a plane and lets you start Plane Races. Short on cash? Ask Tony nicely in Messages.</p>' + AIRPORT.hangars.map((h) => {
      const m = hang.includes(h.id), pl = VEH[h.plane];
      return card(`<div class="pic air">${PI.plane}</div>`, E(h.name), '', `Comes with a ${E(pl ? pl.name : h.plane)}`, chip(`${h.w} × ${h.d} m`) + (pl ? chip(PI.gauge + Math.round(pl.max * 3.6) + ' km/h') : ''), line(m ? '<b>Your hangar</b>' : '<b>Buy</b>', m ? got('Yours') : buyBtn(this, 'h:' + h.id, h.price, 'ehangar', h.id)), route(AIRPORT.gates[0].x, AIRPORT.gates[0].z + 12, 'MIA airfield gate', 'Route to the gate', 'q wide'), m);
    }).join('');
  },

  // Dark Estates: the illegal side of real estate. Warehouses (heists), underground bases (+ upgrades)
  r_dark() {
    const d = G.save.data, tab = this.dtab || 'bases', bal = `<span class="bal">${fmtMoney(d.money)}</span>`;
    this.nav = tabbar([['bases', 'Bases', 'down'], ['wh', 'Warehouses', 'box'], ['nc', 'Nightclubs', 'star']], tab, 'dtab');
    const line = (t, end) => `<div class="ln"><span>${t}</span>${end}</div>`;
    if (tab === 'bases') {
      const own = d.bases || [], ups = d.baseUps || {};
      return big('Bases', bal) + '<p class="lead">Out past the city. Ride the round lift down, car and all: a five-car garage, a workshop and the room where the Government Raid and Military Ops get planned.</p>' + (G.map.bases || []).map((B) => {
        const m = own.includes(B.id), have = ups[B.id] || [];
        return `<div class="cd pr-c${m ? ' mine' : ''}"><div class="pic und"><i></i><i></i><i></i></div><div class="pr-b"><div class="pr-h"><h2>${E(B.name)}</h2></div><p>${E(G.map.districtAt(B.x, B.z))}</p><div class="chips2">${chip(PI.car + '5 cars')}${chip(PI.wrench + 'Workshop')}</div>
          ${line(m ? '<b>Your base</b>' : '<b>Buy</b>', m ? got('Yours') : buyBtn(this, 'b:' + B.id, B.price, 'ebase', B.id))}
          ${m && G.bases ? G.bases.UPGRADES.map((u) => line(`<b>${E(u.name)}</b><small>${E(u.desc)}</small>`, have.includes(u.id) ? got('In') : buyBtn(this, 'u:' + B.id + u.id, u.price, 'eupg', u.id, `data-b="${B.id}"`))).join('') : ''}${route(B.x, B.z, B.name, 'Route', 'q wide')}</div></div>`;
      }).join('');
    }
    if (tab === 'nc') return big('Nightclubs', bal) + '<p class="lead">A club that earns while you play, once you\'ve got it open. And under every one of them, the Sky Hangar: room for the Sky Emperor and a planning room of its own.</p>' + G.clubs.list.map((p) => { const m = G.clubs.rec(p.id); return `<div class="cd pr-c${m ? ' mine' : ''}">${property({ h: 20, color: { nc1: 0x2a3b60, nc2: 0x23252d, nc3: 0x4a5070, nc4: 0xb46a5a }[p.id], id: p.id, dark: true, low: true })}<div class="pr-b"><div class="pr-h"><h2>${E(p.name)}</h2></div><p>${E(G.map.districtAt(p.cx, p.cz))}</p><div class="chips2">${chip('Nightclub')}${chip('Sky Hangar')}${chip('Planning room')}</div>${line(m ? (m.on ? '<b>Your club</b>' : '<b>Your club</b><small>Not open yet: talk to Dez</small>') : '<b>Buy</b>', m ? got('Yours') : buyBtn(this, 'nc:' + p.id, p.price, 'enc', p.id))}${route(p.clubDoor[0], p.clubDoor[1], p.name, 'Route', 'q wide')}</div></div>`; }).join('');
    const whs = d.warehouses || [];
    return big('Warehouses', bal) + '<p class="lead">Heist headquarters. Plan the casino vault and store sprees at the board inside: alone, with a hired crew or with friends.</p>' + G.map.pois.filter((p) => p.type === 'warehouse').map((w) => {
      const m = whs.includes(w.id);
      return `<div class="cd pr-c${m ? ' mine' : ''}">${property({ h: 24, color: 0x5a5462, id: w.id, dark: true, low: true, shed: true })}<div class="pr-b"><div class="pr-h"><h2>${E(w.name)}</h2></div><p>${E(G.map.districtAt(w.cx, w.cz))}</p><div class="chips2">${chip(`${w.W} × ${w.D} m`)}${chip('Planning room')}${chip('Gun lockers')}</div>${line(m ? '<b>Your warehouse</b>' : '<b>Buy</b>', m ? got('Yours') : buyBtn(this, 'w:' + w.id, w.price, 'ewh', w.id))}${route(w.walkDoor[0], w.walkDoor[1], w.name, 'Route', 'q wide')}</div></div>`;
    }).join('');
  },

  // After Dark: your clubs at a glance, and the ship
  r_club() {
    const C = G.clubs, L = C.owned(), R = G.emperor.rec, v = G.emperor.ship, lent = G.emperor.lent(); let o = '';
    if (!L.length) o += none('star', 'No nightclub yet', 'Dark Estates has four of them') + btn('See the nightclubs', 'ncbuy', null, 'wide');
    for (const p of L) { const r = C.rec(p.id); o += `<div class="cd"><div class="pr-b"><div class="pr-h"><h2>${E(p.name)}</h2></div><p>${r.on ? E(G.map.districtAt(p.cx, p.cz)) : 'Not open yet: go in and talk to Dez'}</p>${r.on ? spec('Popularity', Math.round(r.pop) + '%', r.pop / 100) + spec('In the safe', fmtMoney(Math.floor(r.safe)), r.safe / C.cap(r)) + `<div class="ln"><span><b>Coming in</b></span><b>${fmtMoney(C.rate(p.id))} a minute</b></div>` : ''}${route(p.clubDoor[0], p.clubDoor[1], p.name, r.on ? 'Go and empty the safe' : 'Route', 'q wide')}</div></div>`; }
    if (R.owned) { const where = lent ? `${E(lent)} is flying her` : !v ? 'In the Sky Hangar' : v.frozen ? 'On her pad in the hangar' : G.emperor.with(v) ? 'You\'re on her' : `${v.grounded ? 'Standing in' : 'In the air over'} ${E(G.map.districtAt(v.x, v.z))}`; o += sec('Sky Emperor') + `<div class="cd"><div class="pr-b"><div class="pr-h"><h2>Sky Emperor</h2></div><p>${where}</p>${v ? spec('Hull', Math.round(v.health / v.maxHealth * 100) + '%', v.health / v.maxHealth) : ''}${btn('Call her to me', 'nccall', null, 'wide')}${v && !v.frozen ? btn('Send her home', 'nchome', null, 'q wide') : ''}</div></div>`; }
    return big('After Dark') + o;
  },

  // ============================================================ Vehicle Info: what you're in, or standing next to
  infoVehicle() {
    const c = G.player.char;
    if (c.vehicle) return c.vehicle;
    let best = null, bd = 9;
    for (const v of G.vehicles.near(c.x, c.z, 9, [])) {
      if (v.destroyed || (v.kind !== 'car' && v.kind !== 'bike') || v.noEnter) continue;
      const d = dist(v.x, v.z, c.x, c.z);
      if (d < bd) { bd = d; best = v; }
    }
    return best;
  },
  r_vinfo() {
    const v = this.infoVehicle();
    if (!v) return none('car', 'Nothing nearby', 'Walk up to a car or bike, or get in one, to see what it can do.') + sec('Cars that can race') + `<div class="ls">${Object.keys(RACE_CARS).map((k) => li({ lead: ride(k, null, 'car'), t: VEH[k].name, end: VEH[k].price ? `<span class="dim">${fmtMoney(VEH[k].price)}</span>` : '' })).join('')}</div><p class="note">Every bike can enter bike races.</p>`;
    const d = v.def, sp = v.spec, bike = v.kind === 'bike', race = bike || isRaceEligible(v.type), mine = !!v.ownedRec, kmh = Math.round(sp.vmax * 3.6), c = G.player.char;
    const paint = v.paint !== undefined ? v.paint : mine ? v.ownedRec.paint : null, pc = race ? piClass(sp.pi) : null;
    let h = `<div class="vh">${ride(v.type, paint, v.kind)}<div><h1>${E(d.name)}</h1><p>${E(d.cls)}${mine ? ' · yours' : ''}</p></div>${pc ? `<span class="pi-c" style="--c:${pc.color}"><i>${pc.letter}</i>${sp.pi}</span>` : ''}</div>`;
    if (!race) return h + `<div class="cd">${spec('Top speed', `${kmh} km/h`, sp.vmax / 85)}</div><p class="note">This one can't enter races or be tuned. These can: ${Object.keys(RACE_CARS).map((k) => E(VEH[k].name)).join(', ')}.</p>`;
    h += `<div class="chips2">${chip(PI.flag + (bike ? 'Bike races' : 'Car races'), 'ok')}${bike ? '' : chip(sp.drive) + chip(sp.gears + ' gears') + chip(sp.turbo === 2 ? 'Twin turbo' : sp.turbo ? 'Turbo' : 'No turbo')}</div><div class="cd">`;
    h += bike ? spec('Top speed', `${kmh} km/h`, sp.vmax / 85) + spec('0–100', sp.t100 >= 59 ? '—' : sp.t100.toFixed(1) + ' s', (8 - Math.min(8, sp.t100)) / 7) + spec('Power', sp.pedal ? 'Your legs' : sp.hp + ' hp', sp.hp / 250) + spec('Weight', Math.round(sp.mass) + ' kg', 1 - sp.mass / 330) + spec('Grip', sp.grip.toFixed(2) + ' g', (sp.grip - 1.1) / 1.4) + spec('Braking', Math.round(sp.stop100) + ' m', (22 - sp.stop100) / 12)
      : spec('Top speed', `${kmh} km/h`, (sp.vmax - 30) / 55) + spec('0–100', sp.t100.toFixed(1) + ' s', (12 - sp.t100) / 9) + spec('Power', sp.hp + ' hp', sp.hp / 600) + spec('Weight', Math.round(sp.mass) + ' kg', 1 - (sp.mass - 800) / 1400) + spec('Grip', sp.grip.toFixed(2) + ' g', (sp.grip - 0.8) / 0.55) + spec('Braking', Math.round(sp.stop100) + ' m', (55 - sp.stop100) / 30);
    const tune = mine ? v.ownedRec.tune || {} : {};
    h += `</div>${sec('Parts', mine ? `<span class="dim">${fmtMoney(tuneValue(v.ownedRec.tune, d))} fitted</span>` : '')}<div class="ls kvs">${upgradesFor(d).map((u) => { const lv = tune[u.id] | 0; return `<div class="kv ${lv ? 'on' : ''}"><span>${E(u.name)}</span><b>${E(u.levels[lv][0])}</b></div>`; }).join('')}</div>`;
    if (!mine) return h + `<p class="note">${bike ? (d.price ? `Buy one at a bike shop for ${fmtMoney(d.price)}, or park this one in your garage, to tune it.` : 'Park it in your garage to make it yours, then tune it at an Auto Shop.') : d.price ? `Buy one at Sunset Motors for ${fmtMoney(d.price)} to tune it.` : 'You can only tune cars you own.'}</p>`;
    const near = G.map.pois.filter((p) => p.type === 'autoshop').sort((a, b) => dist(a.doorX, a.doorZ, c.x, c.z) - dist(b.doorX, b.doorZ, c.x, c.z))[0];
    return h + (near ? route(near.doorX, near.doorZ, near.name, `Tune it at ${E(near.name)}`, 'wide') : '');
  },

  // ============================================================ Race: the two crews, your race groups, plane races
  raceCard(kind) {
    const RC = G.races, K = RKIND[kind], live = RC.live(kind);
    return `<button class="rc ${kind}" data-a="racek" data-v="${kind}">${PI[K.ic]}<span class="tx"><b>${K.name}</b><small>${live ? `${E(live.def.name)} · line up` : 'Next race'}</small></span><strong class="${live ? 'live' : ''}">${clockStr(live ? live.t : RC.nextIn(kind))}</strong></button>`;
  },
  r_race() {
    const gs = G.groups.raceGroups(), broke = G.save.data.money < RACE_GROUP_PRICE;
    return `${big('Race')}${this.raceCard('car')}${this.raceCard('bike')}${this.airCard()}${sec('Your race groups')}
      ${gs.length ? `<div class="ls">${gs.map((g) => { const e = G.groups.pinFor(g.id); return li({ lead: face({ name: g.name, color: g.color || '#b31b34', icon: 'trophy' }), t: g.name, S: e ? `<span class="live">${E(e.def.name)} · ${clockStr(e.t)}</span>` : `${n1(g.members.length, 'member')} · ${G.groups.isOwner(g) ? 'yours' : 'by ' + E(g.ownerName)}`, a: 'raceg', v: g.id, end: PI.go }); }).join('')}</div>` : ''}
      <div class="cd"><h2>Start a race group</h2><p>Your own crew with its own chat. Host any route whenever you like: everyone gets the pin, and the results go in the chat.</p><input id="rgname" type="text" maxlength="24" placeholder="Brickell Night Runners">${btn(broke ? `You need ${fmtMoney(RACE_GROUP_PRICE)}` : `Create for ${fmtMoney(RACE_GROUP_PRICE)}`, 'rgcreate', null, 'wide', broke ? 'disabled' : '')}</div>`;
  },
  // Plane Races: only for people with a hangar (MIA or a base's Underground Hangar)
  airCard() {
    const A = G.airRaces;
    if (!A || !A.hasHangar()) return '';
    const n = A.invites.size + (A.lobby ? 1 : 0), sub = A.lobby ? `Your race · ${A.lobby.lined.length} lined up` : A.joined ? "You're on the line" : n ? `${n1(n, 'online race')} open` : 'Solo against the AI, or online';
    return `<button class="rc air" data-a="racep">${PI.plane}<span class="tx"><b>Plane Races</b><small>${sub}</small></span>${A.lobby ? `<strong class="live">${clockStr(A.lobby.t)}</strong>` : PI.go}</button>`;
  },
  count(kick, val, sub, rest = '', cls = '') { return `<div class="cd cnt-c ${cls}"><small class="kick">${kick}</small><strong>${val}</strong><p>${sub}</p>${rest}</div>`; },
  r_racep() {
    const A = G.airRaces;
    if (!A || !A.hasHangar()) return none('plane', 'For hangar owners', 'Buy a hangar at MIA, or add the Underground Hangar to a base.');
    const on = A.online(), Lb = A.lobby, busy = !!(A.race || Lb || A.joined), dis = busy ? 'disabled' : '';
    let h = big('Plane Races') + `<p class="lead">${on ? 'Other hangar owners on your server get your invite.' : "You're offline: solo against the AI pilots."}</p>`;
    if (A.race) h += this.count('Racing now', PI.plane, E(A.race.def.name), '', 'live');
    if (Lb) h += this.count('Your race starts in', clockStr(Lb.t), `${E(Lb.def.name)} · ${Lb.lined.map((r) => E(r[1])).join(', ')}`, `<div class="bts">${btn('Start now', 'apgo')}${btn('Call it off', 'apoff', null, 'q')}</div>`, 'live');
    for (const inv of A.invites.values()) h += this.count(`${E(inv.hostName)}'s race starts in`, clockStr(inv.t), `${E(inv.def.name)} · ${fmtMoney(inv.def.prize)} to the winner<br>${inv.lined.map((r) => E(r[1] || 'Pilot')).join(', ')}`, A.joined === inv.rid ? btn('Leave the line', 'apleave', null, 'wide q') : btn('Join', 'apjoin', inv.rid, 'wide', dis), A.joined === inv.rid ? 'live' : '');
    return h + sec('Courses') + COURSES.map((c) => `<div class="cd"><div class="pr-h"><h2>${E(c.name)}</h2><b class="pr in">${fmtMoney(c.prize)}</b></div><p>${E(c.desc)} ${c.rings.length} rings.</p><div class="bts">${btn('Fly solo', 'apsolo', c.id, on ? 'q' : '', dis)}${on ? btn('Host online', 'aphost', c.id, '', dis) : ''}</div></div>`).join('') + '<p class="note">You get a plane on the MIA runway when it starts.</p>';
  },
  r_racek() {
    const kind = this.rkind || 'car', RC = G.races, K = RKIND[kind], live = RC.live(kind);
    let h = big(K.name);
    // the route stays secret until the crew posts it in the chat
    if (live) h += this.count('Live now, line up within', clockStr(live.t), `${E(live.def.name)} · ${routeLen(live.def)}`, route(live.x, live.z, live.icon + ' ' + live.def.name, 'Route to the start', 'wide'), 'live');
    h += this.count(live ? 'The one after' : 'Next race in', clockStr(RC.nextIn(kind)), 'The route drops in the chat', btn('Open the chat', 'thread', K.thread, 'wide q'), live ? 'sm' : '');
    return h + sec('Schedule') + `<div class="ls kvs">${RC.schedule(kind).map((x) => `<div class="kv"><span>${hhmm(x.hour)}</span><b>in ${clockStr(x.in)}</b></div>`).join('')}</div><p class="note">When one drops you get 5 minutes to reach the start${kind === 'bike' ? ' on any bike' : ' in a car that can race'}.</p>${this.raceStats(RC.stats(kind), kind)}`;
  },
  raceStats(S, kind) {
    const best = ALL_ROUTES.filter((r) => (kind === 'group' || r.kind === kind) && S.best[r.id]);
    return `${sec('Your stats')}<div class="tls">${tile('Races', S.n)}${tile('Wins', S.wins)}${tile('Podiums', S.podiums)}${tile('DNF', S.dnf)}${tile('Win rate', (S.n ? Math.round(S.wins / S.n * 100) : 0) + '%')}${kind === 'group' ? '' : tile('Won', fmtMoney(S.won))}</div>${best.length ? `${sec('Best times')}<div class="ls kvs">${best.map((r) => `<div class="kv"><span>${E(r.name)}</span><b>${fmtTime(S.best[r.id])}</b></div>`).join('')}</div>` : ''}`;
  },
  r_raceg() {
    const g = G.groups.get(this.rgroup);
    if (!g || !G.groups.isMember(g.id)) return none('trophy', 'This group is gone');
    const own = G.groups.isOwner(g), e = G.groups.pinFor(g.id), RC = G.races, R = RC.race, H = G.groups.hostRace;
    let h = `<div class="who sm" style="--c:${g.color || '#b31b34'}">${face({ name: g.name, color: g.color || '#b31b34', icon: 'trophy' }, 'xl')}<h1>${E(g.name)}</h1><p>${own ? 'Your race group' : 'Run by ' + E(g.ownerName)} · ${n1(g.members.length, 'member')}</p></div><div class="acts"><button data-a="gchat" data-v="${g.id}">${PI.chat}Group chat</button></div>`;
    if (e) {
      const Ln = e.hosted.lined;
      h += this.count(`${own ? 'Your race' : E(e.hosted.hostName) + "'s race"} starts in`, clockStr(e.t), `${E(e.def.name)} · ${routeLen(e.def)}<br>${Ln.length ? 'On the line: ' + Ln.map((r) => E(r[1])).join(', ') : 'Nobody on the line yet'}`, route(e.x, e.z, e.icon + ' ' + e.def.name, 'Route to the start', 'wide') + (own ? `<div class="bts">${btn('Start now', 'rstart')}${btn('Call it off', 'rcancel', null, 'q')}</div>` : ''), 'live');
    } else if ((R && R.hosted && R.hosted.gid === g.id) || (H && H.gid === g.id)) h += this.count('Race on', PI.flag, E((R && R.hosted && R.hosted.gid === g.id ? R.def : H.def).name), '', 'live');
    else if (own) {
      for (const kind of ['car', 'bike']) h += sec(kind === 'car' ? 'Host a car race' : 'Host a bike race') + `<div class="rts">${ALL_ROUTES.filter((r) => r.kind === kind).map((r) => `<button class="${this.rconfirm === r.id ? 'arm' : ''}" data-a="rhost" data-v="${r.id}"><b>${E(r.name)}</b><small>${this.rconfirm === r.id ? 'Tap again to host' : routeLen(r)}</small></button>`).join('')}</div>`;
      h += "<p class=\"note\">Everyone online gets the pin. Start when they're lined up, or it goes by itself after 5 minutes. Alone? You race the street crew.</p>";
    } else h += `<p class="note c">No race right now. ${E(g.ownerName)} hosts them: you'll get a message and a pin.</p>`;
    return h + sec('Members') + this.groupMembers(g) + this.raceStats(RC.stats('group'), 'group') + this.leaveBtn(g);
  },
};
