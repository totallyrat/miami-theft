// The phone: the main UI. Opens on the right side of the screen. Every app has its own look.
import { G, bus, fmtMoney, escapeHtml, dist, clamp } from './game.js';
import { CONTACTS, MISSIONS } from './missions.js';
import { ZSHOPS, itemOwned } from './drones.js';
import { VEH } from './vehicles.js';
import { WEAPONS } from './weapons.js';
import { QUALITY } from './render.js';
import { AIRPORT } from './map.js';
import { GYM_PRICE } from './buildings.js';
import { isRaceEligible, upgradesFor, RACE_CARS, piClass, tuneValue } from './tuning.js';

const APPS = [
  { id: 'missions', name: 'Jobs', icon: '🎯', bg: '#c4161c' },
  { id: 'messages', name: 'Messages', icon: '💬', bg: '#1fb83f' },
  { id: 'gangs', name: 'Gangs', icon: '🦈', bg: '#5a1fd6' },
  { id: 'zama', name: 'Zamazama', icon: '<b class="zlogo">z<i>.</i></b>', bg: '#ffffff' },
  { id: 'zcar', name: 'ZZ Car', icon: '🚁', bg: '#131a22' },
  { id: 'vinfo', name: 'Vehicle Info', icon: '🏎️', bg: '#1a1a1a' },
  { id: 'homes', name: 'Estates', icon: '<b class="zlogo est">z<i>.</i><u>🏠</u></b>', bg: '#232f3e' },
  { id: 'map', name: 'Maps', icon: '🗺️', bg: '#1d8fd6' },
  { id: 'stats', name: 'QuickBuck', icon: '<b class="qbicon">Q<i>$</i></b>', bg: '#10b65a' },
  { id: 'dark', name: 'Dark Estates', icon: '<b class="dkicon">D<i>E</i></b>', bg: '#0b0b0d' },
  { id: 'mp', name: 'Online', icon: '🌐', bg: '#123fd1' },
  { id: 'settings', name: 'Settings', icon: '⚙️', bg: '#5c5c66' },
];
const DOCK = ['messages', 'missions', 'zama', 'map'];
const GANG_COLORS = ['#ff2fa0', '#29f0ff', '#3dff8b', '#ffe14d', '#ff7b3a', '#b05cff', '#ff3b3b', '#ffffff'];
const TITLES = { missions: 'Jobs', messages: 'Messages', gangs: 'Gangs', zcar: 'Zamazama Car', stats: 'QuickBuck', dark: 'Dark Estates', mp: 'Online', settings: 'Settings', homes: 'Zamazama Estates', vinfo: 'Vehicle Info' };
const SIZE_NAME = { S: 'Studio', M: '1 bed', L: '2 bed', XL: 'Penthouse' };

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
    this.screen.addEventListener('click', (e) => this.onClick(e));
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
    this.screen.addEventListener('input', (e) => this.onInput(e));
    this.screen.addEventListener('change', (e) => this.onInput(e));
    this.screen.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
    this.tick = 0;
    bus.on('garageChanged', () => this.open && this.app === 'zcar' && this.render());
    bus.on('money', () => this.open && (this.app === 'stats' || this.app === 'home') && this.render());
  }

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
    if (this.open) { G.input.unlock(); if (this.app === 'zama') this.zIntro = 1; this.render(); bus.emit('sound', 'ui'); }
    else G.input.blockKeys = false;
    if (G.player) G.player.char.phoneOut = this.open;
    G.ui.buildInv();
  }
  go(app, extra) {
    if (app === 'map') { this.app = 'home'; this.toggle(false); G.minimap.openFull(); return; }
    if (app === 'zama' && this.app !== 'zama') this.zIntro = 1;
    this.app = app; if (extra !== undefined) this.thread = extra;
    this.render(); bus.emit('sound', 'ui');
  }

  // incoming text from a contact or player. link = {x, z, label}
  message(threadId, text, link, from) {
    const th = this.threads[threadId] || this.ensureThread(threadId, from || threadId, '👤', '#888');
    th.msgs.push({ from: from || 'them', text, link, t: Date.now() });
    if (th.msgs.length > 60) th.msgs.shift();
    th.last = Date.now();
    const viewing = this.open && this.app === 'thread' && this.thread === threadId;
    if (!viewing) {
      th.unread++;
      G.ui.toast(`📱 ${th.avatar} ${th.name}: ${text.length > 70 ? text.slice(0, 70) + '…' : text}`, 4200);
      bus.emit('sound', 'ping');
      this.root.classList.add('ring'); setTimeout(() => this.root.classList.remove('ring'), 900);
    }
    this.updateBadge();
    if (this.open && this.app !== 'facetime') this.render();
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
      const live = this.app === 'zama' || this.app === 'zcar' ? G.drones.orders.length > 0 : ['home', 'mp', 'track', 'vinfo'].includes(this.app);
      if (live) this.renderLive();
    }
    if (this.app === 'facetime' && G.facetime) G.facetime.updateUI();
  }
  renderLive() { const a = document.activeElement; if (!this.screen.contains(a) || a === document.body || a.tagName === 'BUTTON') this.render(); }

  // ------------------------------------------------------------ rendering
  render() {
    // keep the scroll position when the same page re-renders (live updates used to jump you back to the top)
    const ob = this.screen.querySelector('.body'), key = this.app + ':' + (this.zshop || '') + ':' + (this.thread || '');
    if (ob && this._scrollKey === key) this._scroll = ob.scrollTop; else this._scroll = 0;
    this._scrollKey = key;
    const fn = this['r_' + this.app] || this.r_home;
    const h = G.R.hour, hh = Math.floor(h), mm = Math.floor((h - hh) * 60);
    const dark = !['messages', 'thread', 'zama', 'settings', 'track', 'homes', 'stats'].includes(this.app);
    this.screen.className = 'screen app-' + this.app + (dark ? ' dark' : ' light');
    const title = TITLES[this.app];
    const back = !['home', 'facetime', 'welcome'].includes(this.app);
    this.screen.innerHTML = `<div class="island"></div><div class="status"><span>${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}</span><span>${G.net && G.net.connected ? '🌐 ' : ''}●●● 5G ▮</span></div>
      ${back && title ? `<div class="appbar"><button data-a="back" aria-label="Back">‹</button><b>${title}</b></div>` : ''}
      <div class="body">${fn.call(this)}</div><button class="homebar" data-a="home" aria-label="Home"></button>`;
    const inp = this.screen.querySelector('input[type=text],input:not([type]),textarea');
    if (inp) {
      inp.addEventListener('focus', () => (G.input.blockKeys = true));
      inp.addEventListener('blur', () => (G.input.blockKeys = false));
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); const b = this.screen.querySelector('[data-a=send],[data-a=welcome],[data-a=rename]'); if (b) b.click(); } e.stopPropagation(); });
    }
    const body = this.screen.querySelector('.msgs');
    if (body) body.scrollTop = body.scrollHeight;
    const nb = this.screen.querySelector('.body');
    if (nb && this._scroll) nb.scrollTop = this._scroll;
  }

  r_home() {
    const unread = (id) => (id === 'messages' ? Object.values(this.threads).reduce((a, t) => a + t.unread, 0) : id === 'missions' && G.heists ? G.heists.invites.size : 0);
    const m = G.missions.active;
    const icon = (a) => `<button class="app" data-a="app" data-v="${a.id}"><span class="ai" style="background:${a.bg}">${a.icon}${unread(a.id) ? `<i class="badge">${unread(a.id)}</i>` : ''}</span><span class="al">${a.name}</span></button>`;
    const h = G.R.hour, hh = Math.floor(h), mm = Math.floor((h - hh) * 60);
    return `<div class="wall"></div><div class="homeclock">${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}<small>${G.map.districtAt(G.player.char.x, G.player.char.z)} · ${fmtMoney(G.save.data.money)}</small></div>
      ${m ? `<div class="widget" data-a="app" data-v="missions"><span class="wt">CURRENT JOB</span><b>${escapeHtml(m.def.title)}</b><small>${escapeHtml(m.def.steps[m.step] ? m.def.steps[m.step].text : '')}</small></div>` : ''}
      ${G.drones.orders.length ? `<div class="widget zw" data-a="track"><span class="wt">ZAMAZAMA</span>${G.drones.orders.map((o) => `${o.icon} ${escapeHtml(o.label)} — ${o.t >= o.eta ? 'delivered' : Math.max(0, Math.ceil(o.eta - o.t)) + 's'}`).join('<br>')}</div>` : ''}
      <div class="apps">${APPS.filter((a) => !DOCK.includes(a.id)).map(icon).join('')}</div>
      <div class="dock">${DOCK.map((id) => icon(APPS.find((a) => a.id === id))).join('')}</div>`;
  }

  r_missions() {
    const a = G.missions.active;
    let h = '';
    // heist invites from other players: you don't need to own anything to join
    const inv = G.heists ? [...G.heists.invites.values()] : [];
    if (inv.length) {
      h += `<div class="jtag">HEIST INVITES</div>` + inv.map((i) => `<div class="jcard invite"><div class="jt">🦹 ${escapeHtml(i.name)}</div>
        <p>${escapeHtml(({ casino: 'The Flamingo Casino Heist', spree: 'Store Spree', gov: 'The Government Raid', mil: 'Military Ops' })[i.plan.kind] || 'A heist')}${i.plan.kind === 'casino' || i.plan.kind === 'gov' ? (i.plan.approach === 'loud' ? ' · Loud' : ' · Stealthy') : i.plan.kind === 'mil' ? ` · Chapter ${i.plan.ch || 1}` : ''}</p>
        <div class="row"><button class="jb" data-a="hjoin" data-v="${i.leader}" ${G.heists.job ? 'disabled' : ''}>Join lobby</button><button class="jb danger" data-a="hdecline" data-v="${i.leader}">Decline</button></div></div>`).join('');
    }
    if (a) h += `<div class="jcard active"><div class="jtag">${a.def.story ? 'MAIN STORY' : 'ACTIVE'}</div><div class="jt">${CONTACTS[a.def.contact].avatar} ${escapeHtml(a.def.title)}</div><p>${escapeHtml(a.def.steps[a.step] ? a.def.steps[a.step].text : 'Talking to ' + CONTACTS[a.def.contact].name + '…')}</p>
      <div class="row">${a.loc ? `<button class="jb" data-a="route" data-x="${a.loc.x}" data-z="${a.loc.z}" data-l="${escapeHtml(a.loc.label || '')}">📍 Route</button>` : ''}<button class="jb danger" data-a="abandon">Abandon</button></div></div>`;
    for (const cid in CONTACTS) {
      if (cid === 'tony' || CONTACTS[cid].story) continue; // story contacts: their chapters wait on the map
      const c = CONTACTS[cid];
      h += `<div class="contact"><div class="ch"><span class="av" style="background:${c.color}">${c.avatar}</span><div><b>${escapeHtml(c.name)}</b><small>${escapeHtml(c.bio)}</small></div></div>`;
      if (cid === 'zz') {
        if (!this.zzOffer) this.zzOffer = G.missions.makeZZ();
        h += `<div class="mrow"><div><b>${escapeHtml(this.zzOffer.title)}</b> <span class="pay">${fmtMoney(this.zzOffer.pay)}</span><small>${escapeHtml(this.zzOffer.desc)}</small></div><button class="jb" data-a="startzz" ${a ? 'disabled' : ''}>Take it</button></div>`;
        h += `<small class="muted">Completed gigs: ${G.save.data.missions.zz}</small>`;
      } else {
        for (const { m, done, locked } of G.missions.contactMissions(cid)) {
          h += `<div class="mrow${done ? ' done' : ''}${locked ? ' locked' : ''}"><div><b>${escapeHtml(m.title)}</b> <span class="pay">${fmtMoney(m.pay)}</span><small>${locked ? '🔒 Finish the previous job first' : escapeHtml(m.desc)}</small></div>
            ${done ? '<span class="tick">✓</span>' : locked ? '' : `<button class="jb" data-a="start" data-v="${m.id}" ${a ? 'disabled' : ''}>Sign up</button>`}</div>`;
        }
      }
      h += `</div>`;
    }
    return h;
  }

  r_messages() {
    if (G.net && G.net.connected) {
      this.ensureThread('all', 'Everyone (server)', '🌐', '#1e6bff');
      if (G.net.myGang()) this.ensureThread('gang', 'Gang chat', '🦈', G.net.myGang().color);
    }
    const items = Object.values(this.threads).filter((t) => t.msgs.length || t.id === 'tony' || t.id === 'all' || t.id === 'gang' || t.id.startsWith('p:')).sort((a, b) => b.last - a.last);
    let h = `<div class="ios-title">Messages</div><div class="ilist">` + items.map((t) => `<button class="thread" data-a="thread" data-v="${t.id}"><span class="av" style="background:${t.color}">${t.avatar}</span><div><b>${escapeHtml(t.name)}</b><small>${escapeHtml(t.msgs.length ? t.msgs[t.msgs.length - 1].text.slice(0, 50) : 'Say hi 👋')}</small></div>${t.unread ? `<i class="dot"></i>` : ''}</button>`).join('') + '</div>';
    if (G.net && G.net.connected) {
      const others = G.net.remoteList();
      if (others.length) h += `<div class="ios-sub">PLAYERS ONLINE</div><div class="ilist">` + others.map((p) => `<button class="thread" data-a="dm" data-v="${p.id}"><span class="av" style="background:${p.gangColor || '#8e8e93'}">👤</span><div><b>${escapeHtml(p.name)}</b><small>${p.gang ? escapeHtml(p.gang) : 'No gang'}</small></div></button>`).join('') + '</div>';
    }
    return items.length ? h : '<div class="ios-title">Messages</div><p class="muted center">No messages yet. Sign up for a job!</p>';
  }

  // quick replies in Tony's thread: ask him for a hangar (the nicest one works)
  tonyReplies() {
    const o = G.airRaces && G.airRaces.tonyOptions();
    if (!o) return '';
    if (o.wait) return `<div class="qreplies"><small>🦩 Tony is ignoring you. Try again in ${o.wait} s</small></div>`;
    return `<div class="qreplies"><small>Ask Tony for a hangar:</small>${o.list.map((r) => `<button class="qr" data-a="tonyask" data-v="${r.i}">${escapeHtml(r.text)}</button>`).join('')}</div>`;
  }
  r_thread() {
    const t = this.threads[this.thread];
    if (!t) return '';
    t.unread = 0; this.updateBadge();
    const canSend = t.id === 'all' || t.id === 'gang' || t.id.startsWith('p:');
    const bubbles = t.msgs.map((m) => `<div class="bubble ${m.from === 'me' ? 'me' : ''}">${m.from !== 'me' && m.from !== 'them' ? `<b>${escapeHtml(m.from)}</b>` : ''}${escapeHtml(m.text)}${m.link ? `<button class="loc" data-a="route" data-x="${m.link.x}" data-z="${m.link.z}" data-l="${escapeHtml(m.link.label || '')}"><span class="pin">📍</span><span><b>${escapeHtml(m.link.label || 'Location')}</b><small>Tap to route</small></span></button>` : ''}</div>`).join('');
    return `<div class="thead"><span class="av" style="background:${t.color}">${t.avatar}</span><b>${escapeHtml(t.name)}</b>${CONTACTS[t.id] ? `<button class="ft" data-a="callback" data-v="${t.id}" title="FaceTime">📹</button>` : ''}</div>
      <div class="msgs">${bubbles || '<p class="muted center">No messages yet</p>'}</div>
      ${t.id === 'tony' ? this.tonyReplies() : ''}
      ${canSend ? `<div class="composer"><button data-a="shareloc" title="Share location">📍</button><input id="chatin" type="text" maxlength="200" placeholder="iMessage"><button data-a="send" class="send">↑</button></div>` : ''}`;
  }

  r_gangs() {
    if (!G.net || !G.net.connected) return `<div class="gcard"><div class="gt">🦈 Gangs are multiplayer</div><p>Host a game or join your friends in the <b>Online</b> app, then start a gang together. Gang members can't hurt each other, share a chat and see each other on the map.</p><button class="gb" data-a="app" data-v="mp">Go online</button></div>`;
    const g = G.net.myGang();
    const inv = G.net.myInvites();
    let h = '';
    if (inv.length) h += inv.map((i) => `<div class="gcard"><div class="gt">📨 Invite from ${escapeHtml(i.name)}</div><div class="row"><button class="gb" data-a="gaccept" data-v="${i.gangId}">Join</button><button class="gb ghost" data-a="gdecline" data-v="${i.gangId}">Decline</button></div></div>`).join('');
    if (!g) {
      h += `<div class="gcard"><div class="gt">Start a gang</div><input id="gname" type="text" maxlength="20" placeholder="Gang name (e.g. Biscayne Sharks)"><div class="colors">${GANG_COLORS.map((c) => `<i data-a="gcol" data-v="${c}" class="${(this.gcol || GANG_COLORS[0]) === c ? 'on' : ''}" style="background:${c}"></i>`).join('')}</div><button class="gb" data-a="gcreate">Create gang</button></div>`;
      h += `<div class="gsub">Gangs on this server</div>` + (G.net.gangs().map((x) => `<div class="mrow"><div><b style="color:${x.color}">${escapeHtml(x.name)}</b><small>${x.members.length} members</small></div></div>`).join('') || '<p class="muted">No gangs yet.</p>');
      return h;
    }
    const players = G.net.remoteList().filter((p) => !p.gangId);
    h += `<div class="gcard" style="--gc:${g.color}"><div class="gt" style="color:${g.color}">🦈 ${escapeHtml(g.name)}</div><small>${g.members.length} member(s)</small>
      <ul class="members">${g.members.map((m) => `<li>${escapeHtml(G.net.nameOf(m))}${m === g.leader ? ' 👑' : ''}</li>`).join('')}</ul>
      <div class="row"><button class="gb" data-a="thread" data-v="gang">💬 Gang chat</button><button class="gb ghost" data-a="gleave">Leave</button></div></div>`;
    h += `<div class="gsub">Invite players</div>` + (players.map((p) => `<div class="mrow"><div><b>${escapeHtml(p.name)}</b></div><button class="gb" data-a="ginvite" data-v="${p.id}">Invite</button></div>`).join('') || '<p class="muted">Everyone online is already in a gang.</p>');
    return h;
  }

  // ------------------------------------------------------------ Zamazama
  r_zama() {
    const intro = this.zIntro;
    this.zIntro = 0;
    let h = `<div class="zhead${intro ? ' intro' : ''}"><div class="zl">zamazama<span class="zdot">.</span></div><div class="zsearch">🔍 Search Zamazama</div></div>`;
    if (G.drones.orders.length) h += `<button class="ztrackbar" data-a="track">🚁 ${G.drones.orders.length} order${G.drones.orders.length > 1 ? 's' : ''} on the way — track</button>`;
    const sel = this.zshop;
    if (!sel) {
      h += `<div class="zsec">Shops</div>` + ZSHOPS.map((s) => `<button class="zshop" data-a="zshop" data-v="${s.id}"><span class="zsi" style="background:${s.color}">${s.icon}</span><span class="zsn"><b>${escapeHtml(s.name)}</b><small>${s.items.length} items · 10 sec drone delivery</small></span><span class="zch">›</span></button>`).join('');
      h += `<div class="zpromo">⚡ <b>Prime Air</b> — every order arrives by drone in 10 seconds. Anywhere in Miami.</div>`;
      return h;
    }
    const s = ZSHOPS.find((x) => x.id === sel);
    const inv = G.save.data.inv;
    h += `<button class="zback" data-a="zshop" data-v="">‹ All shops</button><div class="zsec">${s.icon} ${escapeHtml(s.name)}</div><div class="zgrid">`;
    h += s.items.map((it) => {
      const owned = (it.weapon && inv.weapons[it.weapon]) || itemOwned(it);
      const blocked = it.ammo && !inv.weapons[it.ammo];
      return `<div class="zitem"><div class="zpic">${it.icon || s.icon}</div><b>${escapeHtml(it.name)}</b><small>${escapeHtml(it.desc)}</small><div class="zprice">${fmtMoney(it.price)}</div>${owned ? '<span class="zowned">Owned ✓</span>' : `<button class="zbuy" data-a="buy" data-s="${s.id}" data-v="${it.id}" ${blocked ? 'disabled' : ''}>${blocked ? 'Need the gun' : 'Buy now'}</button>`}</div>`;
    }).join('');
    return h + '</div>';
  }

  r_track() {
    const o = this.trackOrder && G.drones.orders.includes(this.trackOrder) ? this.trackOrder : G.drones.orders[G.drones.orders.length - 1] || this.trackOrder;
    if (!o) return `<div class="zhead"><div class="zl">zamazama<span class="zdot">.</span></div></div><p class="muted center">No active orders.</p><button class="zback" data-a="app" data-v="zama">‹ Shop</button>`;
    const left = Math.max(0, o.eta - o.t), prog = clamp(o.t / o.eta, 0, 1);
    const stage = prog >= 1 ? 3 : prog > 0.75 ? 2 : prog > 0.1 ? 1 : 0;
    const steps = ['Order placed', o.car ? 'Car lifted from your garage' : 'Drone dispatched', 'Arriving', 'Delivered'];
    return `<div class="zhead small"><div class="zl">zamazama<span class="zdot">.</span></div></div>
      <div class="tcard"><div class="tt">${o.icon} ${escapeHtml(o.label)}</div>
        <div class="tbig">${prog >= 1 ? 'Delivered!' : `Arriving in <b>${Math.ceil(left)}s</b>`}</div>
        <div class="tpath"><span class="tw">${o.car ? '🅿️' : '🏭'}</span><div class="tline"><i style="width:${prog * 100}%"></i><span class="tdrone" style="left:${prog * 100}%">🚁</span></div><span class="tw">📍</span></div>
        <ol class="tsteps">${steps.map((t, i) => `<li class="${i <= stage ? 'on' : ''}">${t}</li>`).join('')}</ol>
        <small class="muted">${o.car ? 'Heavy-lift drone · $100' : 'Prime Air drone · leave it at the door'}</small>
      </div>
      ${G.drones.orders.length > 1 ? `<div class="zsec">Other orders</div>` + G.drones.orders.filter((x) => x !== o).map((x) => `<button class="zshop" data-a="trackthis" data-v="${G.drones.orders.indexOf(x)}"><span class="zsi" style="background:#ff9900">${x.icon}</span><span class="zsn"><b>${escapeHtml(x.label)}</b><small>${Math.max(0, Math.ceil(x.eta - x.t))}s</small></span></button>`).join('') : ''}
      <button class="zback" data-a="app" data-v="${o.car ? 'zcar' : 'zama'}">‹ Keep shopping</button>`;
  }

  r_zcar() {
    const recs = G.save.data.garage.slice().sort((a, b) => a.floor * 10 + a.spot - (b.floor * 10 + b.spot));
    const g = G.places.myGarage();
    let h = `<div class="zcbanner"><div class="zl">zamazama<span class="zdot">.</span><em>car</em></div><small>Your garage, anywhere. $100 · lands in 5 seconds</small></div>
      <div class="zcg">🅿️ <b>${escapeHtml(g.name)}</b> <button class="link" data-a="route" data-x="${g.doorX}" data-z="${g.doorZ}" data-l="${escapeHtml(g.name)}">route ›</button></div>`;
    if (!recs.length) return h + '<p class="muted">No cars yet. Buy one at Sunset Motors or Wheelie World, or drive any car into your garage.</p>';
    h += recs.map((r) => {
      const d = VEH[r.type];
      const H = r.loc && G.map.homes.find((x) => 'apt:' + x.id === r.loc);
      return `<div class="zcard"><i class="sw" style="background:#${(r.paint >>> 0).toString(16).padStart(6, '0')}"></i><div><b>${escapeHtml(d.name)}</b><small>${H ? `🏙️ ${escapeHtml(H.name)} · bay ${r.spot + 1}` : `Floor ${r.floor + 1} · Spot ${r.spot + 1}`}${d.kind === 'bike' ? ` · wheelies $${d.trick}/s` : ''}</small></div>${r.out ? '<span class="tick">Out</span>' : `<button class="zbuy" data-a="deliver" data-v="${r.id}">Deliver</button>`}</div>`;
    }).join('');
    return h;
  }

  r_stats() { return G.qb ? G.qb.html(this.qbTo) : ''; }

  r_mp() {
    const n = G.net;
    if (n && n.connected) {
      const players = [{ name: G.save.data.name + ' (you)', id: n.myId }, ...n.remoteList()];
      return `<div class="ocard"><div class="ot">🌐 Online ${n.isHost ? '— you are the host' : ''}</div>
        ${n.code ? `<p>Room code<br><b class="code">${escapeHtml(n.code)}</b><br><small>Friends join with this code from the main menu or this app.</small></p>` : `<p><small>${escapeHtml(n.serverUrl || '')}</small></p>`}
        <p>Your garage: <b>#${n.garageIndex + 1}</b>${n.ultraSync ? '<br>⚡ Ultra world sync is on (traffic + police shared)' : ''}</p>
        <div class="osub">Players (${players.length}/10)</div><ul class="members">${players.map((p) => `<li>${escapeHtml(p.name)}</li>`).join('')}</ul>
        <button class="ob danger" data-a="leave">Leave session</button></div>`;
    }
    return `<div class="ocard"><div class="ot">Host a game</div><p><small>Your device becomes the server (works on an iPad!). Up to 10 players. Share the code.</small></p><button class="ob" data-a="host">Host</button></div>
      <div class="ocard"><div class="ot">Join with code</div><input id="joincode" type="text" maxlength="8" placeholder="e.g. 4KX9" style="text-transform:uppercase"><button class="ob" data-a="join">Join</button></div>
      <div class="ocard"><div class="ot">Dedicated server</div><input id="serverurl" type="text" placeholder="ws://192.168.1.20:8080" value="${escapeHtml(G.save.data.settings.server || '')}"><button class="ob" data-a="joinserver">Connect</button></div>`;
  }

  // settings live inside the phone now (no more popping back into the pause menu)
  r_settings() {
    const s = G.save.data.settings;
    const sel = (k, opts) => `<select data-k="${k}">${opts.map(([v, l]) => `<option value="${v}"${String(s[k]) === String(v) ? ' selected' : ''}>${l}</option>`).join('')}</select>`;
    const tog = (k) => `<label class="sw2"><input type="checkbox" data-k="${k}"${s[k] ? ' checked' : ''}><i></i></label>`;
    const rng = (k, a, b, st) => `<input type="range" data-k="${k}" min="${a}" max="${b}" step="${st}" value="${s[k]}">`;
    return `<div class="ios-title">Settings</div>
      <div class="sgroup"><div class="srow"><span>🖥️ Graphics</span>${sel('quality', [['auto', 'Auto'], ...Object.keys(QUALITY).map((k) => [k, QUALITY[k].name])])}</div>
      <div class="srow"><span>🔋 Frame cap</span>${sel('fpsCap', [[30, '30'], [60, '60']])}</div>
      <div class="srow"><span>📈 Show FPS</span>${tog('showFps')}</div></div>
      <div class="snote">Ultra: realistic lighting, shadows, cutscenes, FaceTime faces in HD and smarter cops & traffic. Needs a strong device.</div>
      <div class="sgroup"><div class="srow"><span>🔊 Sound</span>${rng('volume', 0, 1, 0.05)}</div>
      <div class="srow"><span>📻 Radio</span>${rng('music', 0, 1, 0.05)}</div></div>
      <div class="sgroup"><div class="srow"><span>🎮 Look speed</span>${rng('sens', 0.3, 2.5, 0.1)}</div>
      <div class="srow"><span>🔃 Invert look</span>${tog('invertY')}</div>
      <div class="srow"><span>🎯 Aim assist</span>${tog('aimAssist')}</div></div>
      <div class="sgroup"><div class="srow"><span>👤 Name</span><span class="sname"><input id="pname" type="text" maxlength="16" value="${escapeHtml(G.save.data.name)}"><button data-a="rename">Save</button></span></div></div>
      <div class="snote">Want a new look? Buy an apartment (Zamazama Estates) and use the wardrobe.</div>
      <div class="sgroup"><button class="srow sbtn" data-a="help"><span>❓ Controls</span><span>›</span></button>
      <button class="srow sbtn" data-a="pause"><span>⏸️ Pause menu</span><span>›</span></button></div>
      <div class="sgroup"><button class="srow sbtn danger" data-a="reset"><span>${this.resetArm ? '⚠️ Tap again to erase everything' : '🗑️ Start over (erase save)'}</span><span>›</span></button></div>`;
  }

  // first launch: who are you?
  r_welcome() {
    const n = G.save.data.name;
    return `<div class="wel"><div class="wsun"></div><div class="wtitle">Welcome to<br><b>Miami</b></div>
      <p>New in town? Everybody here needs a name.</p>
      <input id="wname" type="text" maxlength="16" placeholder="Your name" value="${/^Player\d+$/.test(n) ? '' : escapeHtml(n)}" autocomplete="off">
      <button class="wgo" data-a="welcome">Let's go 🌴</button>
      <small>You can change your look later: buy an apartment and open the wardrobe.</small></div>`;
  }

  // Zamazama Estates: apartments, gym memberships and airport hangars, bought right in the app
  // Dark Estates: the illegal side of real estate. Warehouses (heists), Underground Bases (+ upgrades)
  r_dark() {
    const d = G.save.data, tab = this.dtab || 'bases';
    const conf = (key, price) => this.econfirm === key ? 'Tap again to buy' : fmtMoney(price);
    let out = `<div class="dkhead"><div class="dkl">DARK<b>ESTATES</b></div><small>Property for people who don't fill in forms. Cash, no questions.</small></div>
      <div class="ztabs dk">${[['bases', '⛁ Bases'], ['wh', '📦 Warehouses']].map(([k, l]) => `<button class="ztab${k === tab ? ' on' : ''}" data-a="dtab" data-v="${k}">${l}</button>`).join('')}</div>
      <div class="zbal dk">Balance <b>${fmtMoney(d.money)}</b></div>`;
    if (tab === 'bases') {
      const own = d.bases || [], ups = d.baseUps || {};
      out += `<div class="ehero dk"><b>Underground Bases</b><small>Out past the city, at the end of the new highways. Ride the round lift down (your car too): a 5-car garage, a workshop and the conference room where you plan the Government Raid and Military Ops. Upgrade them below.</small></div>`;
      for (const B of G.map.bases || []) {
        const mine = own.includes(B.id), have = ups[B.id] || [];
        out += `<div class="ecard dk${mine ? ' mine' : ''}"><div class="hhead"><b>${escapeHtml(B.name)}</b><span class="etier">5 cars</span></div>
          <small>${escapeHtml(G.map.districtAt(B.x, B.z))} · lift, garage, workshop, conference room</small>
          <div class="erow"><span>${mine ? 'Your base' : 'Price'}</span>${mine ? '<span class="eown">Owned ✓</span>' : `<button class="eb${this.econfirm === 'b:' + B.id ? ' arm' : ''}" data-a="ebase" data-v="${B.id}">${conf('b:' + B.id, B.price)}</button>`}</div>
          ${mine ? (G.bases ? G.bases.UPGRADES : []).map((u) => `<div class="erow"><span>${u.icon} ${escapeHtml(u.name)}<small>${escapeHtml(u.desc)}</small></span>${have.includes(u.id) ? '<span class="eown">Installed ✓</span>' : `<button class="eb${this.econfirm === 'u:' + B.id + u.id ? ' arm' : ''}" data-a="eupg" data-b="${B.id}" data-v="${u.id}">${conf('u:' + B.id + u.id, u.price)}</button>`}</div>`).join('') : ''}
          <button class="eb ghost" data-a="route" data-x="${B.x}" data-z="${B.z}" data-l="${escapeHtml(B.name)}">📍 Route</button></div>`;
      }
    } else {
      const whs = d.warehouses || [];
      out += `<div class="ehero dk"><b>Warehouses · heist HQs</b><small>Plan heists at the board inside: the Flamingo Casino vault (Loud or Stealthy) and Store Sprees, solo, with a bot crew or with your online friends.</small></div>`;
      for (const w of G.map.pois.filter((p) => p.type === 'warehouse')) {
        const mineW = whs.includes(w.id);
        out += `<div class="ecard dk${mineW ? ' mine' : ''}"><div class="hhead"><b>${escapeHtml(w.name)}</b><span class="etier">${w.W}×${w.D} m</span></div>
          <small>${escapeHtml(G.map.districtAt(w.cx, w.cz))} · roller door, planning room, gun lockers</small>
          <div class="erow"><span>${mineW ? 'Your warehouse' : 'Price'}</span>${mineW ? '<span class="eown">Owned ✓</span>' : `<button class="eb${this.econfirm === 'w:' + w.id ? ' arm' : ''}" data-a="ewh" data-v="${w.id}">${conf('w:' + w.id, w.price)}</button>`}</div>
          <button class="eb ghost" data-a="route" data-x="${Math.round(w.walkDoor[0])}" data-z="${Math.round(w.walkDoor[1])}" data-l="${escapeHtml(w.name)}">📍 Route</button></div>`;
      }
    }
    return out;
  }
  r_homes() {
    const d = G.save.data, H = G.homes, tab = this.etab || 'homes';
    const own = (u) => d.homes.owned.includes(u.id);
    const hang = d.hangars || [];
    const conf = (key, price) => this.econfirm === key ? 'Tap again to buy' : fmtMoney(price);
    const mine = G.map.homes.flatMap((h) => h.units.filter(own).map((u) => ({ h, u })));
    let out = `<div class="zehead"><div class="zl">zamazama<span class="zdot">.</span><em>estates</em></div><small>Homes · gyms · hangars — buy right here, keys land instantly</small></div>
      <div class="ztabs">${[['homes', '🏙️ Homes'], ['gyms', '💪 Gyms'], ['hangars', '🛩️ Hangars']].map(([k, l]) => `<button class="ztab${k === tab ? ' on' : ''}" data-a="etab" data-v="${k}">${l}</button>`).join('')}</div>
      <div class="zbal">Balance <b>${fmtMoney(d.money)}</b></div>`;
    if (tab === 'homes') {
      if (mine.length) out += `<div class="hsec">Your keys</div>` + mine.map(({ h, u }) => `<div class="ecard mine"><div><b>${escapeHtml(u.name)}</b><small>${escapeHtml(h.name)} · ${SIZE_NAME[u.size]}${h.garage ? ' · 🅿️ garage' : ''}</small></div><button class="eb ghost" data-a="route" data-x="${h.doorX}" data-z="${h.doorZ}" data-l="${escapeHtml(h.name)}">Go</button></div>`).join('');
      out += `<div class="hsec">For sale</div>`;
      const tiers = { high: '★★★', mid: '★★', low: '★' };
      for (const h of G.map.homes) {
        const perks = [h.garage && '🅿️ garage', h.gym && '💪 gym', h.roof === 'pool' && '🏊 rooftop pool', h.roof && '🍸 rooftop bar'].filter(Boolean).join(' · ');
        out += `<div class="ecard"><div class="hhead"><b>${escapeHtml(h.name)}</b><span class="etier">${tiers[h.tier]}</span></div>
          <small>${escapeHtml(G.map.districtAt(h.cx, h.cz))}${perks ? ' · ' + perks : ''}</small>
          ${h.units.map((u) => `<div class="erow"><span>${escapeHtml(u.name)} · ${SIZE_NAME[u.size]}</span>${own(u) ? '<span class="eown">Yours ✓</span>' : `<button class="eb${this.econfirm === 'u:' + u.id ? ' arm' : ''}" data-a="ebuy" data-h="${h.id}" data-v="${u.id}">${conf('u:' + u.id, u.price)}</button>`}</div>`).join('')}
          <button class="eb ghost" data-a="route" data-x="${h.doorX}" data-z="${h.doorZ}" data-l="${escapeHtml(h.name)}">📍 Route to lobby</button></div>`;
      }
    } else if (tab === 'gyms') {
      out += `<div class="hsec">Resident gyms · open to members</div>`;
      for (const h of G.map.homes.filter((x) => x.gym)) {
        const m = H && H.member(h);
        out += `<div class="ecard"><div class="hhead"><b>${escapeHtml(h.name)}</b><span class="etier">💪</span></div>
          <small>${escapeHtml(G.map.districtAt(h.cx, h.cz))} · treadmills, weights, bags — training raises strength and stamina</small>
          <div class="erow"><span>Membership</span>${m ? '<span class="eown">Member ✓</span>' : `<button class="eb${this.econfirm === 'g:' + h.id ? ' arm' : ''}" data-a="egym" data-h="${h.id}">${conf('g:' + h.id, GYM_PRICE)}</button>`}</div>
          <button class="eb ghost" data-a="route" data-x="${h.doorX}" data-z="${h.doorZ}" data-l="${escapeHtml(h.name)}">📍 Route</button></div>`;
      }
    } else {
      out += `<div class="ehero"><b>Miami International · private hangars</b><small>Owning any hangar opens the airfield gates for you (no more trespassing), parks a plane inside, ready to fly, and lets you start Plane Races from the planning board. Short on cash? Ask Tony nicely in Messages 😉</small></div>`;
      for (const h of AIRPORT.hangars) {
        const mineH = hang.includes(h.id), pl = VEH[h.plane];
        out += `<div class="ecard${mineH ? ' mine' : ''}"><div class="hhead"><b>${escapeHtml(h.name)}</b><span class="etier">${h.w}×${h.d} m</span></div>
          <small>Comes with a ${escapeHtml(pl ? pl.name : h.plane)} · top speed ${pl ? Math.round(pl.max * 3.6) : '?'} km/h</small>
          <div class="erow"><span>${mineH ? 'Your hangar' : 'Price'}</span>${mineH ? '<span class="eown">Owned ✓</span>' : `<button class="eb${this.econfirm === 'h:' + h.id ? ' arm' : ''}" data-a="ehangar" data-v="${h.id}">${conf('h:' + h.id, h.price)}</button>`}</div>
          <button class="eb ghost" data-a="route" data-x="${AIRPORT.gates[0].x}" data-z="${AIRPORT.gates[0].z + 12}" data-l="MIA airfield gate">📍 Route to the airfield gate</button></div>`;
      }
    }
    return out;
  }
  // big purchases need a second tap
  estateConfirm(key) {
    if (this.econfirm === key) { this.econfirm = null; clearTimeout(this.econfirmT); return true; }
    this.econfirm = key; clearTimeout(this.econfirmT);
    this.econfirmT = setTimeout(() => { this.econfirm = null; if (this.open && this.app === 'homes') this.render(); }, 4000);
    this.render();
    return false;
  }

  // Vehicle Info: stats of the car you're in or standing next to
  infoVehicle() {
    const P = G.player, c = P.char;
    if (c.vehicle) return c.vehicle;
    let best = null, bd = 9;
    for (const v of G.vehicles.near(c.x, c.z, 9, [])) {
      if (v.destroyed || (v.kind !== 'car' && v.kind !== 'bike') || v.noEnter) continue;
      const d = dist(v.x, v.z, c.x, c.z);
      if (d < bd) { bd = d; best = v; }
    }
    return best;
  }
  r_vinfo() {
    const v = this.infoVehicle();
    if (!v) return `<div class="vi"><div class="vi-empty">🔎<b>No car or bike nearby</b><small>Walk up to a car or bike, or get on one, to see its stats. Only <b>Race Eligible</b> cars can enter car races and be tuned; every bike can enter <b>Bike Races</b> and be tuned.</small></div>
      <div class="vi-sec">Race Eligible cars</div>${Object.keys(RACE_CARS).map((k) => `<div class="vi-row"><span>${escapeHtml(VEH[k].name)}</span><small>${VEH[k].price ? fmtMoney(VEH[k].price) : ''}</small></div>`).join('')}</div>`;
    const d = v.def, sp = v.spec, bike = v.kind === 'bike', race = bike || isRaceEligible(v.type), mine = !!v.ownedRec;
    if (bike) return this.bikeInfo(v);
    const bar = (k) => `<span class="vi-bar"><i style="width:${Math.round(Math.max(0.04, Math.min(1, k)) * 100)}%"></i></span>`;
    let h = `<div class="vi"><div class="vi-head"><div><b>${escapeHtml(d.name)}</b><small>${escapeHtml(d.cls)}${mine ? ' · yours' : ''}</small></div>`;
    if (!race) return h + `<span class="vi-no">Not Race Eligible</span></div><p class="vi-note">Races only use real 3D-modelled cars: ${Object.keys(RACE_CARS).map((k) => escapeHtml(VEH[k].name)).join(', ')}.</p>
      <div class="vi-stat"><span>Top speed</span>${bar(sp.vmax / 85)}<b>${Math.round(sp.vmax * 3.6)} km/h</b></div></div>`;
    const pc = piClass(sp.pi);
    h += `<span class="vi-pi" style="--c:${pc.color}"><i>${pc.letter}</i>${sp.pi}</span></div><div class="vi-badge">🏁 RACE ELIGIBLE</div>
      <div class="vi-stat"><span>Top speed</span>${bar((sp.vmax - 30) / 55)}<b>${Math.round(sp.vmax * 3.6)} km/h</b></div>
      <div class="vi-stat"><span>0-100 km/h</span>${bar((12 - sp.t100) / 9)}<b>${sp.t100.toFixed(1)} s</b></div>
      <div class="vi-stat"><span>Power</span>${bar(sp.hp / 600)}<b>${sp.hp} hp</b></div>
      <div class="vi-stat"><span>Weight</span>${bar(1 - (sp.mass - 800) / 1400)}<b>${Math.round(sp.mass)} kg</b></div>
      <div class="vi-stat"><span>Grip</span>${bar((sp.grip - 0.8) / 0.55)}<b>${sp.grip.toFixed(2)} g</b></div>
      <div class="vi-stat"><span>Braking</span>${bar((55 - sp.stop100) / 30)}<b>${Math.round(sp.stop100)} m</b></div>
      <div class="vi-grid"><span>Drive<b>${sp.drive}</b></span><span>Gears<b>${sp.gears}</b></span><span>Redline<b>${sp.redline}</b></span><span>${sp.turbo ? 'Boost' : 'Aspiration'}<b>${sp.turbo === 2 ? 'Twin turbo' : sp.turbo ? 'Turbo' : 'Natural'}</b></span></div>`;
    h += `<div class="vi-sec">Upgrades</div>`;
    const tune = mine ? v.ownedRec.tune || {} : {};
    h += upgradesFor(d).map((u) => { const lv = tune[u.id] | 0; return `<div class="vi-row"><span>${u.icon} ${u.name}</span><small class="${lv ? 'on' : ''}">${escapeHtml(u.levels[lv][0])}</small></div>`; }).join('');
    if (mine) {
      const shops = G.map.pois.filter((p) => p.type === 'autoshop');
      const c = G.player.char;
      const near = shops.sort((a, b) => dist(a.doorX, a.doorZ, c.x, c.z) - dist(b.doorX, b.doorZ, c.x, c.z))[0];
      h += `<p class="vi-note">Parts fitted: ${fmtMoney(tuneValue(v.ownedRec.tune, d))}. Drive into an Auto Shop to tune it.</p>`;
      if (near) h += `<button class="vi-btn" data-a="route" data-x="${near.doorX}" data-z="${near.doorZ}" data-l="${escapeHtml(near.name)}">🔧 Route to ${escapeHtml(near.name)}</button>`;
    } else h += `<p class="vi-note">${d.price ? `Buy one at Sunset Motors (${fmtMoney(d.price)}) to tune it at an Auto Shop.` : 'You can only tune cars you own.'}</p>`;
    return h + '</div>';
  }

  // Vehicle Info for a bike: every bike is Bike Race eligible and tunable
  bikeInfo(v) {
    const d = v.def, sp = v.spec, mine = !!v.ownedRec, pc = piClass(sp.pi);
    const bar = (k) => `<span class="vi-bar"><i style="width:${Math.round(Math.max(0.04, Math.min(1, k)) * 100)}%"></i></span>`;
    let h = `<div class="vi"><div class="vi-head"><div><b>${escapeHtml(d.name)}</b><small>${escapeHtml(d.cls)}${mine ? ' · yours' : ''}</small></div>
      <span class="vi-pi" style="--c:${pc.color}"><i>${pc.letter}</i>${sp.pi}</span></div><div class="vi-badge">🏍️ BIKE RACE ELIGIBLE</div>
      <div class="vi-stat"><span>Top speed</span>${bar(sp.vmax / 85)}<b>${Math.round(sp.vmax * 3.6)} km/h</b></div>
      <div class="vi-stat"><span>0-100 km/h</span>${bar((8 - Math.min(8, sp.t100)) / 7)}<b>${sp.t100 >= 59 ? '—' : sp.t100.toFixed(1) + ' s'}</b></div>
      <div class="vi-stat"><span>Power</span>${bar(sp.hp / 250)}<b>${sp.pedal ? 'legs' : sp.hp + ' hp'}</b></div>
      <div class="vi-stat"><span>Weight</span>${bar(1 - sp.mass / 330)}<b>${Math.round(sp.mass)} kg</b></div>
      <div class="vi-stat"><span>Grip</span>${bar((sp.grip - 1.1) / 1.4)}<b>${sp.grip.toFixed(2)} g</b></div>
      <div class="vi-stat"><span>Braking</span>${bar((22 - sp.stop100) / 12)}<b>${Math.round(sp.stop100)} m</b></div>
      <div class="vi-sec">Upgrades</div>`;
    const tune = mine ? v.ownedRec.tune || {} : {};
    h += upgradesFor(d).map((u) => { const lv = tune[u.id] | 0; return `<div class="vi-row"><span>${u.icon} ${u.name}</span><small class="${lv ? 'on' : ''}">${escapeHtml(u.levels[lv][0])}</small></div>`; }).join('');
    if (mine) {
      const c = G.player.char, near = G.map.pois.filter((p) => p.type === 'autoshop').sort((a, b) => dist(a.doorX, a.doorZ, c.x, c.z) - dist(b.doorX, b.doorZ, c.x, c.z))[0];
      h += `<p class="vi-note">Parts fitted: ${fmtMoney(tuneValue(v.ownedRec.tune, d))}. Ride into an Auto Shop to tune it.</p>`;
      if (near) h += `<button class="vi-btn" data-a="route" data-x="${near.doorX}" data-z="${near.doorZ}" data-l="${escapeHtml(near.name)}">🔧 Route to ${escapeHtml(near.name)}</button>`;
    } else h += `<p class="vi-note">${d.price ? `Buy one at a bike shop (${fmtMoney(d.price)}), or park this one in your garage, to tune it.` : 'Park it in your garage to make it yours, then tune it at an Auto Shop.'}</p>`;
    return h + '</div>';
  }

  r_facetime() { return G.facetime ? G.facetime.html() : ''; }

  // ------------------------------------------------------------ input
  onInput(e) {
    const inp = e.target.closest('[data-k]');
    if (!inp) return;
    const s = G.save.data.settings, k = inp.dataset.k;
    s[k] = inp.type === 'checkbox' ? inp.checked : inp.type === 'range' ? +inp.value : k === 'fpsCap' ? +inp.value : inp.value;
    G.save.dirty();
    if (k === 'quality' && e.type === 'change') { G.save.write(); G.applyQuality(); }
    if (k === 'volume' || k === 'music') G.audio.setVolume();
    if (k === 'sens') G.input.sens = s.sens;
  }

  onClick(e) {
    const b = e.target.closest('[data-a]');
    if (!b) return;
    const a = b.dataset.a, v = b.dataset.v;
    switch (a) {
      case 'home': if (this.app === 'welcome') break; if (this.app === 'home') this.toggle(false); else if (this.app !== 'facetime') this.go('home'); break;
      case 'welcome': {
        const nm = (this.screen.querySelector('#wname').value || '').replace(/[<>]/g, '').trim().slice(0, 16);
        if (!nm) { G.ui.toast('Type a name first 🙂'); break; }
        G.save.data.name = nm; this.app = 'home'; G.finishWelcome();
        if (G.net && G.net.connected && G.net.rename) G.net.rename(nm);
        break;
      }
      case 'rename': {
        const nm = (this.screen.querySelector('#pname').value || '').replace(/[<>]/g, '').trim().slice(0, 16);
        if (!nm) break;
        G.save.data.name = nm; G.save.dirty(); G.ui.toast(`👤 You're ${nm} now`);
        if (G.net && G.net.connected && G.net.rename) G.net.rename(nm);
        break;
      }
      case 'reset':
        if (!this.resetArm) { this.resetArm = true; this.render(); setTimeout(() => { this.resetArm = false; }, 4000); break; }
        G.started = false; G.save.reset(); location.reload();
        break;
      case 'back': this.go(this.app === 'thread' ? 'messages' : this.app === 'track' ? 'zama' : 'home'); break;
      case 'app': this.zshop = null; this.go(v); break;
      case 'track': this.trackOrder = null; this.go('track'); break;
      case 'trackthis': this.trackOrder = G.drones.orders[+v]; this.render(); break;
      case 'start': { const m = MISSIONS.find((x) => x.id === v); G.missions.start(m); break; }
      case 'startzz': { const m = this.zzOffer; this.zzOffer = null; G.missions.start(m); break; }
      case 'abandon': G.missions.abandon(); this.render(); break;
      case 'route': G.minimap.setRoute(+b.dataset.x, +b.dataset.z, b.dataset.l, true); break;
      case 'thread': this.go('thread', v); break;
      case 'hjoin': if (G.heists) G.heists.acceptInvite(v); break;
      case 'hdecline': if (G.heists) { G.heists.declineInvite(v); this.render(); this.updateBadge(); } break;
      case 'tonyask': if (G.airRaces) { G.airRaces.askTony(+v); this.render(); } break;
      case 'callback': G.facetime && G.facetime.callFrom(v); break;
      case 'dm': { const p = G.net.remoteList().find((x) => x.id === v); if (p) { this.ensureThread('p:' + v, p.name, '👤', p.gangColor || '#555'); this.go('thread', 'p:' + v); } break; }
      case 'send': case 'shareloc': {
        const inp = this.screen.querySelector('#chatin');
        const c = G.player.char;
        const link = a === 'shareloc' ? { x: Math.round(c.x), z: Math.round(c.z), label: G.save.data.name + ' @ ' + G.map.districtAt(c.x, c.z) } : null;
        const text = a === 'shareloc' ? '📍 Here I am' : (inp && inp.value.trim());
        if (!text) break;
        if (G.net && G.net.connected) G.net.chat(this.thread, text, link);
        this.myMessage(this.thread, text, link);
        if (inp) inp.value = '';
        break;
      }
      case 'zshop': this.zshop = v || null; this.render(); break;
      case 'etab': this.etab = v; this.econfirm = null; this.render(); break;
      case 'ebuy': { const h = G.map.homes.find((x) => x.id === b.dataset.h); if (!h || !this.estateConfirm('u:' + v)) break; G.homes.buyUnit(h, v); this.render(); break; }
      case 'egym': { const h = G.map.homes.find((x) => x.id === b.dataset.h); if (!h || !this.estateConfirm('g:' + h.id)) break; G.homes.buyGym(h); this.render(); break; }
      case 'dtab': this.dtab = v; this.econfirm = null; this.render(); break;
      case 'qbto': this.qbTo = v; this.render(); break;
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
        d.bases.push(v); G.save.dirty();
        bus.emit('sound', 'cash');
        G.ui.toast(`⛁ ${B.name} is yours. Drive onto the round lift`);
        G.minimap.setRoute(B.x, B.z, B.name, true);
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
        G.minimap.setRoute(w.walkDoor[0], w.walkDoor[1], w.name, true);
        this.render();
        break;
      }
      case 'ehangar': {
        const h = AIRPORT.hangars.find((x) => x.id === v), d = G.save.data;
        d.hangars = d.hangars || [];
        if (!h || d.hangars.includes(v) || !this.estateConfirm('h:' + v)) break;
        if (!G.save.spend(h.price)) { G.ui.toast(`You need ${fmtMoney(h.price)}`); this.render(); break; }
        d.hangars.push(v); G.save.dirty();
        G.ui.bigText('HANGAR BOUGHT', '#7fd4ff', h.name);
        bus.emit('sound', 'cash'); bus.emit('hangarBought', v);
        this.render();
        break;
      }
      case 'buy': { const s = ZSHOPS.find((x) => x.id === b.dataset.s); const it = s.items.find((x) => x.id === v); const o = G.drones.order(s, it); if (o) { this.trackOrder = o; this.go('track'); } break; }
      case 'deliver': { const rec = G.save.data.garage.find((r) => r.id === +v); const o = rec && G.drones.orderCar(rec); if (o) { this.trackOrder = o; this.go('track'); } break; }
      case 'gcol': this.gcol = v; this.render(); break;
      case 'gcreate': { const nm = this.screen.querySelector('#gname').value.trim(); if (!nm) { G.ui.toast('Name your gang'); break; } G.net.gangCreate(nm, this.gcol || GANG_COLORS[0]); break; }
      case 'ginvite': G.net.gangInvite(v); G.ui.toast('Invite sent'); break;
      case 'gaccept': G.net.gangAccept(v); break;
      case 'gdecline': G.net.gangDecline(v); this.render(); break;
      case 'gleave': G.net.gangLeave(); break;
      case 'host': G.netStart({ mode: 'host' }); break;
      case 'join': { const code = this.screen.querySelector('#joincode').value.trim().toUpperCase(); if (code) G.netStart({ mode: 'join', code }); break; }
      case 'joinserver': { const url = this.screen.querySelector('#serverurl').value.trim(); if (url) { G.save.data.settings.server = url; G.save.dirty(); G.netStart({ mode: 'server', url }); } break; }
      case 'leave': G.net.leave(); this.render(); break;
      case 'help': this.toggle(false); G.ui.openHelp(); break;
      case 'pause': this.toggle(false); G.ui.openPause(); break;
      case 'ftaccept': G.facetime.accept(); break;
      case 'ftdecline': G.facetime.decline(); break;
      case 'ftend': G.facetime.hangup(); break;
      case 'ftnext': G.facetime.skipLine(); break;
    }
  }
}
