// Multiplayer client. Two ways to play together:
//  * Host in the browser (any device, even an iPad): messages go through a public MQTT relay (relay.js), friends join with a 4-letter code.
//    The server lives on when the host goes: session.js has who's in it, who's next, and the public list.
//  * Dedicated server: `node server/server.js` (tiny, zero dependencies), friends connect via ws://host:8080
// World NPCs/traffic/cops are local to each player; players, their vehicles, shots, chat and gangs are shared.
import { dress } from './garments.js';
import * as THREE from './three.js';
import { G, bus, clamp, lerp, angLerp, escapeHtml, dist } from './game.js';
import { PROTOCOL, MAX_PLAYERS } from './roomcore.js';
import { safePic } from './names.js';
import { Session, Listing, makeCode } from './session.js';
import { placePassenger } from './crew.js';
import { EMOTE_IDS } from './social.js';
import { ACTS } from './moves.js';
import { Character, ALL_PEOPLE, fightField, fightApply } from './characters.js';
import { Vehicle, VEH, seatsShow } from './vehicles.js';
import { angDiff } from './game.js';
import { WEAPONS, rayVehicle } from './weapons.js';
import { maskOf, listOf } from './attachkit.js';

const TYPES = Object.keys(VEH);
const STATES = ['stand', 'sit', 'bike', 'swim', 'ragdoll', 'dead'];
const MODELS_N = ['male', 'female', 'cop', 'swat', 'pedA', 'pedB', 'pedC', 'pedD', ...ALL_PEOPLE.slice(4)];
const WEAP = [null, 'pistol', 'smg', 'shotgun', 'rifle', 'rpg', 'drill'];
const hex = (c) => (c ? ((Math.round(c[0] * 255) << 16) | (Math.round(c[1] * 255) << 8) | Math.round(c[2] * 255)) : 0xffffff);
const unhex = (h) => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];
const SEND_HZ = 10, FEW = 10, LOW_HZ = 6; // (up to FEW players: 10 updates a second. More: fewer each, so the relay carries about as much as before)
const DELAY = 0.12; // interpolation delay (s), a little longer when the updates come slower

export class Net {
  constructor() {
    this.connected = false; this.S = null; // (S: the session, when we play through the relay)
    this.myId = null;
    this.garageIndex = 0;
    this.remotes = new Map();
    this.gangList = []; this.invites = {};
    this.sendT = 0; this.seek = false; this.was = null; this.djVid = null;
    addEventListener('pagehide', () => { if (this.S) this.S.leave(); }); // (closing the page: hand the server over, say goodbye)
    addEventListener('pageshow', (e) => { if (e.persisted && this.S && this.S.dead) { this.S = null; this.drop(); } });
    this.tagsEl = document.getElementById('tags');
    this.authority = null;
    this.vprox = new Map(); this.cprox = new Map(); this.npcChars = []; this.taken = new Set();
    this.npcT = 0;
    bus.on('hitChar', (c, dmg, from, w, dx, dz) => {
      if (c.estFoe) { if (from && from.isPlayer) G.estates.hitFoe(c, dmg, w, dx, dz); return; }
      if (c.coopFoe) { if (from && from.isPlayer) G.coop.hitFoe(c, dmg, w, dx, dz); return; }
      if (c.npcProxy) { if (from && from.isPlayer) this.send({ t: 'nhit', toAuth: true, id: c.proxyId, dmg, kind: w, dx, dz, z: c.zone || undefined }); return; }
      if (!c.remote) return;
      if (from && from.mission && !from.isPlayer && (G.coop.isHelper(c.remoteId) || from.estate)) { this.send({ t: 'nhitp', to: c.remoteId, dmg, ...(w === 'fist' ? { w, dx, dz } : null) }); return; } // my mission's enemies shot a helper
      if (this.isAuthority && (!from || (!from.isPlayer && !from.remote))) { this.send({ t: 'nhitp', to: c.remoteId, dmg, ...(w === 'fist' ? { w, dx, dz } : null) }); return; } // our cops shot them
      if (!from || !from.isPlayer) return;
      if (this.sameGang(c.remoteId)) return;
      this.send({ t: 'hit', to: c.remoteId, dmg, w, ...(w === 'fist' ? { dx, dz } : null) });
    });
    bus.on('hitVehicle', (v, from) => {
      if (v.npcProxy) { if (from && from.isPlayer) this.send({ t: 'vhit', toAuth: true, id: v.proxyId, dmg: 20 }); return; }
      if (!v.remoteId || !from || !from.isPlayer) return;
      if (this.sameGang(v.remoteId)) return;
      this.send({ t: 'hit', to: v.remoteId, dmg: 12, w: 'veh', veh: true });
    });
  }

  // ------------------------------------------------------------ connect
  get isHost() { return !!(this.S && this.S.isHost); }
  get hz() { const n = this.remotes.size + 1; return n <= FEW ? SEND_HZ : Math.max(LOW_HZ, SEND_HZ * FEW / n); }
  get pub() { return !!(this.S && this.S.pub); }
  get code() { return this.S && !this.S.limbo && !this.S.dead ? this.S.code : null; }
  // the server we were on is without a host, and we're still listening for one (its code)
  get limbo() { return this.S && this.S.limbo ? this.S.code : null; }
  async host(opts = {}) {
    this.endSession(); const S = this.S = new Session(this, opts.code || makeCode(), opts.pub);
    try { await S.create(); } catch (e) { if (this.S === S) this.S = null; throw e; }
    return S.code;
  }
  async join(code) {
    this.endSession(); const S = this.S = new Session(this, code.toUpperCase().replace(/[^A-Z0-9]/g, ''), false);
    try { await S.join(); } catch (e) { if (this.S === S) this.S = null; throw e; }
  }
  endSession() { const S = this.S; this.S = null; if (S) S.close(); }
  setPublic(on) { if (!this.isHost || this.pub === !!on) return; this.S.setPublic(on); bus.emit('netChanged'); }
  // the public list, while the Online tab is open
  browse() { if (!this.browsing) this.browsing = new Listing(() => bus.emit('serverList')); }
  stopBrowsing() { const B = this.browsing; this.browsing = null; if (B) B.close(); }
  jobs() { return this.browsing ? this.browsing.jobs(this.code || this.limbo) : []; }
  servers() { return this.browsing ? this.browsing.list(this.code || this.limbo) : []; }
  // the host can take somebody off the server for good
  kick(id) { if (this.isHost && this.remotes.has(id)) this.S.kick(id); }

  // ---- what the session asks us
  // could the server move to this device? 0 no (switched off in Settings), 1 if need be (a phone or tablet, or a tab in the back), 2 yes
  can() { return G.save.data.settings.takeover === false ? 0 : document.hidden || G.isTouch ? 1 : 2; }
  hello() { const d = G.save.data; return { t: 'hello', name: d.name, look: d.look, pic: G.cg.pic || undefined, ver: PROTOCOL, ultra: !!G.R.ultra, re: this.connected ? { g: this.garageIndex, gid: this.myGangId || null } : this.was || undefined }; }
  advert() { const l = this.openJobs(); return { h: G.save.data.name, n: 1 + this.remotes.size, u: G.R.ultra ? 1 : 0, j: l.length, o: l.map((q) => [q.id, q.heist ? 1 : 0, q.title.slice(0, 26), q.c, q.m, [...q.who].slice(0, 12).join('')]) }; }
  // heists and missions on this server with room for somebody: heists first, then the fullest
  openJobs() {
    const l = [], add = (id, a, who) => { if (a && a.o && a.c < a.m) l.push({ id, heist: a.k === 'lobby', title: a.n || '', c: a.c, m: a.m, who: who || '' }); };
    if (G.coop) add(this.myId, G.coop.now(), G.save.data.name); for (const r of this.remotes.values()) add(r.id, r.act, r.name);
    return l.sort((a, b) => b.heist - a.heist || b.c / b.m - a.c / a.m);
  }
  // something opened or closed: the public list hears it right away instead of with the next round
  jobsChanged() { if (!this.isHost || !this.pub) return; const k = JSON.stringify(this.openJobs()); if (k === this._jobs) return; this._jobs = k; clearTimeout(this.jobT); this.jobT = setTimeout(() => { if (this.isHost && this.pub) this.S.advert(); }, 400); }
  // everything a new host needs to carry on: who's here (in the order they came), the gangs, the music
  seed(order) {
    const d = G.save.data, at = (id) => { const i = order.indexOf(id); return i < 0 ? 99 : i; };
    const all = [{ id: this.myId, name: d.name, look: d.look, garage: this.garageIndex, gangId: this.myGangId, u: G.R.ultra ? 1 : 0, a: G.cg.pic || undefined }, ...[...this.remotes.values()].map((r) => ({ id: r.id, name: r.name, look: r.look, garage: r.garage, gangId: r.gangId, u: r.ultra ? 1 : 0, a: r.pic || undefined }))];
    return { players: all.sort((a, b) => at(a.id) - at(b.id)), gangs: this.gangList, invites: this.invites, dj: this.djVid || null, authority: this.authority };
  }

  // ---- what the session tells us
  hostName(id) { const r = this.remotes.get(id); return r ? r.name : 'The host'; }
  // the host is gone, and somebody may take over: say so when it takes a while
  seeking(on, why) {
    clearTimeout(this.seekW); this.seek = on;
    if (on) this.seekW = setTimeout(() => { if (!this.seek) return; this.seekSaid = true; G.ui.toast(why === 'me' ? '🌐 You lost the connection. Getting you back in' : '🌐 The host is gone. Looking for a new one', 5000, 'mp'); }, 1600);
    else if (this.seekSaid) { this.seekSaid = false; G.ui.toast('🌐 Everybody is back', 0, 'mp'); }
    bus.emit('netChanged');
  }
  newHost(id, from, was) { this.seekSaid = false; G.ui.toast(`🌐 ${was ? 'You\'re back. ' : ''}${this.hostName(id)} is the host now`, 0, 'mp'); bus.emit('netChanged'); }
  tookOver(from, why) {
    const d = G.save.data; this.seekSaid = false; G.ui.toast(`🌐 You're the host now. ${this.hostName(from)} ${why === 'left' ? 'left' : 'lost the connection'}, and the server goes on with you`, 7000, 'mp'); bus.emit('sound', 'ping');
    if (!d.hostTip) { d.hostTip = 1; G.save.dirty(); G.ui.toast('🌐 Rather not be the host? Settings has a switch for it', 6000, 'mp'); } bus.emit('netChanged');
  }
  // nobody took over
  gaveUp(why, by) {
    const n = this.hostName(by); this.stoppedHeist = false; this.drop();
    G.ui.serverLost({ code: this.limbo, why: why === 'me' ? 'Your connection dropped out and didn\'t come back.' : `${n} ${why === 'left' ? 'left' : 'lost the connection'}, and nobody could take over by itself.`, heist: this.stoppedHeist });
  }
  limboOver() { this.endSession(); if (G.ui.lostOpen) G.ui.closeDialog(); bus.emit('netChanged'); }
  // the button under it
  async takeOver() {
    const S = this.S; if (!S || !S.limbo) return false; const ok = await S.takeOver(); if (this.S !== S) return false; if (ok && G.ui.lostOpen) G.ui.closeDialog(); if (ok && S.isHost) G.ui.toast(`🌐 You're the host now. The server is up again, still with code ${S.code}`, 7000, 'mp'); return ok;
  }
  joinServer(url) {
    if (!/^wss?:\/\//.test(url)) url = (location.protocol === 'https:' ? 'wss://' : 'ws://') + url;
    this.serverUrl = url; this.endSession();
    return new Promise((res, rej) => {
      let ws;
      try { ws = new WebSocket(url); } catch (e) { rej(e); return; }
      const to = setTimeout(() => { rej(new Error('Could not reach ' + url)); try { ws.close(); } catch (e) { } }, 8000);
      ws.onopen = () => { clearTimeout(to); this.ws = ws; this.sendRaw = (m) => ws.readyState === 1 && ws.send(JSON.stringify(m)); this.onOpen(); res(); };
      ws.onmessage = (e) => this.onMessage(JSON.parse(e.data));
      ws.onerror = () => { clearTimeout(to); rej(new Error('Could not reach ' + url + (location.protocol === 'https:' && url.startsWith('ws:') ? ' (https pages need wss://)' : ''))); };
      ws.onclose = () => { if (this.ws !== ws) return; this.ws = null; if (this.connected) { this.stoppedHeist = false; this.drop(); G.ui.serverLost({ url, why: 'The connection to the server broke off.', heist: this.stoppedHeist }); } };
    });
  }

  onOpen() { this.sendRaw(this.hello()); }
  send(msg) { if (!this.connected) return; if (this.S) this.S.send(msg); else if (this.sendRaw) this.sendRaw(msg); }

  // out of the server, because you want to (or the host said so). A host hands it to the next one first
  leave(reason = null) {
    const was = this.connected, S = this.S, ws = this.ws; this.S = null; this.ws = null;
    try { if (S) S.leave(); if (ws) ws.close(); } catch (e) { /* gone already */ }
    this.drop(true); this.was = null;
    if (reason && was) { G.ui.toast('🌐 ' + reason, 0, 'mp'); G.ui.bigText('DISCONNECTED', '#4da3ff', reason); }
  }
  // not on a server any more (quiet: you left yourself)
  drop(quiet) {
    if (this.connected) this.was = { g: this.garageIndex, gid: this.myGangId || null }; // (what's yours if you get back in)
    clearTimeout(this.seekW); this.seek = false; this.connected = false;
    if (!quiet) bus.emit('serverLost');
    for (const id of [...this.remotes.keys()]) this.removeRemote(id);
    this.clearProxies(); this.authority = null; this.djVid = null; if (G.weather) G.weather.unfollow();
    this.sendRaw = null; this.gangList = []; this.invites = {}; this.myGangId = null;
    bus.emit('netChanged');
    G.ui.buildInv();
  }

  // ------------------------------------------------------------ messages
  onMessage(m) {
    switch (m.t) {
      case 'welcome': {
        const back = this.connected || this.was && this.S && !this.S.isHost; if (this.connected) this.match(m.players); // (back in: who's still here?)
        this.connected = true; this.myId = m.id; this.garageIndex = m.garage; this.djVid = m.dj || null;
        this.setAuthority(m.authority || null);
        for (const p of m.players) this.addRemote(p);
        if (G.groups) for (const p of m.players) G.groups.hello(p.id, true); // who's who (for group chats + Race groups)
        if (m.dj && G.homes) G.homes.setDJ(m.dj, false);
        if (this.S && this.S.limbo) { this.S.limbo = null; if (G.ui.lostOpen) G.ui.closeDialog(); }
        G.ui.toast(back ? '🌐 You\'re back on the server' : `🌐 Connected! Your garage is #${this.garageNo() + 1}`, 0, 'mp'); this.was = null;
        bus.emit('netChanged');
        break;
      }
      // a new host's list of who's here
      case 'sync': if (!this.connected) break; this.match(m.players); for (const p of m.players) { this.addRemote(p); const r = this.remotes.get(p.id); if (r) { r.garage = p.garage; r.gangId = p.gangId; r.ultra = !!p.u; } } this.gangList = m.gangs || []; this.invites = m.invites || {}; this.setAuthority(m.authority || null); this.refreshGangColors(); bus.emit('netChanged'); break;
      case 'again': if (this.S) this.S.again(); break;
      case 'kicked': this.leave('The host removed you from the server'); break;
      case 'act': case 'coop': if (G.coop) G.coop.onNet(m); break;
      case 'fry': if (G.ferry) G.ferry.onNet(m); break;
      case 'spt': if (G.sports) G.sports.onNet(m); break;                    // golf and tennis (sport.js)
      case 'glf': if (G.sports) G.sports.golf.onNet(m); break;
      case 'tns': if (G.sports) G.sports.tennis.onNet(m); break;
      case 'full': G.ui.toast(`🌐 That server is full (${MAX_PLAYERS}/${MAX_PLAYERS})`, 0, 'mp'); this.leave(); break;
      case 'join': this.addRemote(m.p); G.ui.toast(`🌐 ${m.p.name} joined`, 0, 'mp'); bus.emit('netChanged'); break;
      case 'leave': this.gone(m.id); bus.emit('netChanged'); break;
      case 'whoami': case 'grp': if (G.groups) G.groups.onNet(m); break;
      case 'st': this.onState(m); break;
      case 'look': { const r = this.remotes.get(m.id); if (r && m.look) { r.look = m.look; dress(r.char, m.look); } break; }
      case 'name': { const r = this.remotes.get(m.id); if (r) { r.name = m.name; this.refreshGangColors(); } break; }
      case 'est': if (G.estates) G.estates.onNet(m); break;
      case 'emp': if (G.emperor) G.emperor.onNet(m); break;
      case 'iv': if (G.ironveil) G.ironveil.onNet(m); break;
      case 'heist': if (G.heists) G.heists.onNet(m); break;
      case 'air': if (G.airRaces) G.airRaces.onNet(m); break;
      case 'qbpay': if (G.qb) G.qb.onNet(m); break;
      case 'emote': if (G.social) G.social.onNet(m); break;
      case 'call': if (G.facetime) G.facetime.friends.onNet(m); break;
      case 'blift': if (G.bases) G.bases.onNet(m); break;
      case 'dj':
        this.djVid = m.vid || null; if (!G.homes || G.cg.on) break; // (no YouTube on CrazyGames)
        if (m.vid) { G.homes.playerDJ = false; G.homes.setDJ(m.vid, false); if (G.player.interior === G.homes.club) G.ui.toast(`🎧 ${m.by} is on the decks in UNDR`); }
        else { G.homes.dj = null; G.homes.stopDJ(false); }
        break;
      case 'shot': {
        const r = this.remotes.get(m.id);
        if (!r) break;
        const o = m.o, d = m.d, w = WEAPONS[m.w];
        if (!w) break;
        if (w.rocket) { G.weapons.projectiles.push({ x: o[0], y: o[1], z: o[2], vx: d[0] * 55, vy: d[1] * 55, vz: d[2] * 55, life: 4, shooter: r.char, dmg: 0, team: 'remote', radius: 7 }); break; }
        const hit = G.weapons.trace(o[0], o[1], o[2], d[0], d[1], d[2], w.range, r.char);
        G.weapons.tracer(o[0], o[1], o[2], o[0] + d[0] * hit.t, o[1] + d[1] * hit.t, o[2] + d[2] * hit.t);
        if (m.q) G.weapons.puff(o[0], o[1], o[2]); else G.weapons.muzzle(o[0], o[1], o[2]);
        bus.emit('sound', m.q ? (m.w === 'rifle' || m.w === 'shotgun' ? 'hush2' : 'hush') : w.snd || m.w, o[0], o[2]);
        bus.emit('gunshot', r.char, o[0], o[2], m.w, !!m.q); // NPCs panic
        break;
      }
      case 'hit': {
        const r = this.remotes.get(m.from);
        if (m.veh) { const v = G.player.vehicle || G.decks.shared(); if (v) v.damage(m.dmg * 4, r && r.char); }
        else if (m.w === 'fist' ? G.fists.hurtMe(r && r.char, +m.dx || 0, +m.dz || 0) : !G.cover.saves(r && r.char)) G.player.hurt(m.dmg, r ? r.char : null);
        if (G.player.char.health <= 0 && r) this.send({ t: 'chat', to: 'all', text: `${r.name} knocked out ${G.save.data.name}` });
        break;
      }
      case 'chat': {
        if ((m.from && G.social && G.social.muted(m.from)) || (G.cg && G.cg.noChat)) break; // (muted, or chat is off)
        const th = m.to === 'all' ? 'all' : m.to === 'gang' ? 'gang' : m.to;
        if (th === 'all') G.phone.ensureThread('all', 'Everyone (server)', '🌐', '#1e6bff');
        if (th === 'gang') { const g = this.myGang(); G.phone.ensureThread('gang', 'Gang chat', '🦈', g ? g.color : '#8f5cff'); }
        if (th.startsWith('p:')) { const r = this.remotes.get(th.slice(2)); G.phone.ensureThread(th, m.fromName, '👤', r && r.gangColor || '#555'); }
        G.phone.message(th, m.text, m.link, m.fromName);
        break;
      }
      case 'authority': this.setAuthority(m.id); break;
      // ---- Ultra world sync
      case 'npc': if (this.ultraClient) this.applyNPC(m); break;
      case 'nshot': {
        if (!this.ultraClient && !(G.coop.lead && G.coop.lead.id === m.from)) break;
        const o = m.o, d = m.d, w = WEAPONS[m.w];
        if (!w) break;
        if (w.rocket || m.w === 'cannon') { G.weapons.projectiles.push({ x: o[0], y: o[1], z: o[2], vx: d[0] * 60, vy: d[1] * 60, vz: d[2] * 60, life: 3, shooter: null, dmg: 0, team: 'remote', radius: 7 }); break; }
        const hit = G.weapons.trace(o[0], o[1], o[2], d[0], d[1], d[2], w.range, null);
        G.weapons.tracer(o[0], o[1], o[2], o[0] + d[0] * hit.t, o[1] + d[1] * hit.t, o[2] + d[2] * hit.t, [0.6, 0.8, 1]);
        G.weapons.muzzle(o[0], o[1], o[2]);
        bus.emit('sound', m.w, o[0], o[2]);
        break;
      }
      case 'nhitp': if (m.w === 'fist' && !G.fists.hurtMe(null, +m.dx || 0, +m.dz || 0)) break; G.player.hurt(m.dmg, null); break;
      case 'seen': G.police.notice(m.d === undefined ? 20 : m.d, 0.5); break;
      case 'busted': if (G.player.state === 'alive') G.player.busted(); break;
      case 'killed': if (m.cop) { G.police.copKills++; G.police.crime('killCop'); } else G.police.crime('kill'); break;
      case 'nhit': if (this.isAuthority) this.onNPCHit(m); break;
      case 'vhit': if (this.isAuthority) { const v = G.vehicles.list.find((x) => x.id === m.id); if (v) v.damage(m.dmg, this.remotes.get(m.from) && this.remotes.get(m.from).char); } break;
      case 'take': if (this.isAuthority) this.onTake(m); break;
      case 'gangs': this.gangList = m.gangs; this.invites = m.invites || {}; this.refreshGangColors(); if (G.phone.open && G.phone.app === 'gangs') G.phone.render(); break;
      case 'pgang': for (const [id, gid] of m.players) { if (id === this.myId) this.myGangId = gid; const r = this.remotes.get(id); if (r) r.gangId = gid; } this.refreshGangColors(); if (G.phone.open) G.phone.render(); break;
    }
  }

  // ------------------------------------------------------------ remote players
  addRemote(p) {
    if (p.id === this.myId || this.remotes.has(p.id)) return;
    const look = p.look || {};
    const c = new Character(look.model || 'male', 0, -9999, 0);
    dress(c, look);
    c.remote = true; c.remoteId = p.id; c.hidden = true;
    const tag = document.createElement('div');
    tag.className = 'nametag';
    tag.textContent = p.name;
    this.tagsEl.appendChild(tag);
    this.remotes.set(p.id, { id: p.id, name: p.name, look, char: c, buf: [], veh: null, tag, gangId: p.gangId, garage: p.garage, ultra: !!p.u, pic: safePic(p.a), stars: 0 });
    this.refreshGangColors();
  }
  // somebody left the server
  gone(id) { const r = this.remotes.get(id); if (!r) return; G.ui.toast(`🌐 ${r.name} left`, 0, 'mp'); if (G.groups) G.groups.onLeave(id); this.removeRemote(id); bus.emit('playerLeft', id, r.name); }
  match(players) { const here = new Set(players.map((p) => p.id)); for (const id of [...this.remotes.keys()]) if (!here.has(id)) this.gone(id); }
  removeRemote(id) {
    const r = this.remotes.get(id);
    if (!r) return;
    if (r.veh) { if (r.veh.def.vtol) G.emperor.dropCopy(r.veh); G.vehicles.remove(r.veh); }
    r.tag.remove();
    this.remotes.delete(id);
  }
  rename(name) { this.send({ t: 'name', name }); }
  remoteList() { return [...this.remotes.values()].map((r) => ({ id: r.id, name: r.name, pic: this.picOf(r.id), char: r.char, gangId: r.gangId, gang: r.gangId && this.gangById(r.gangId) ? this.gangById(r.gangId).name : null, gangColor: r.gangColor })); }
  // their CrazyGames picture (only shown there: nowhere else does the game load anything from them)
  picOf(id) { if (!id || !G.cg.on) return null; if (id === this.myId) return G.cg.pic; const r = this.remotes.get(id); return r ? r.pic : null; }
  nameOf(id) { if (id === this.myId) return G.save.data.name + ' (you)'; const r = this.remotes.get(id); return r ? r.name : '???'; }
  // which of the map's garages that is. With more players than garages two people share a building; inside, everybody has their own cars
  garageNo(slot = this.garageIndex) { return slot % ((G.places && G.places.garages.length) || 10); }
  garageOwner(idx) { if (idx === this.garageNo()) return 'you'; const l = []; for (const r of this.remotes.values()) if (r.garage >= 0 && this.garageNo(r.garage) === idx) l.push(r.name); return l.join(' and ') || null; }

  // which interior I'm in (heist levels, bases, garages, the club) so players in the same one can see each other
  roomKey() { const I = G.player.interior; return I ? String(I.netKey || I.name || 'room').slice(0, 48) : 0; }
  ownsClock() { for (const id of this.remotes.keys()) if (id < this.myId) return false; return true; }
  onState(m) {
    const r = this.remotes.get(m.id);
    if (!r) return;
    if (m.w && G.weather && m.id < this.myId && Array.isArray(m.w)) G.weather.follow(m.w);
    // a high five and the like: which one, and how far into it (social.js plays it)
    const ek = Array.isArray(m.e) ? EMOTE_IDS[m.e[0]] : null, et = ek ? +m.e[1] || 0 : 0;
    if (!ek) r.emote = null; else if (!r.emote || r.emote.k !== ek || Math.abs(r.emote.t - et) > 0.35) r.emote = { k: ek, t: et };
    m.rt = performance.now() / 1000;
    r.buf.push(m);
    if (r.buf.length > 20) r.buf.shift();
  }

  // ------------------------------------------------------------ gangs
  gangById(id) { return this.gangList.find((g) => g.id === id); }
  gangs() { return this.gangList; }
  myGang() { return this.myGangId ? this.gangById(this.myGangId) : null; }
  myInvites() { return (this.invites[this.myId] || []).map((gid) => { const g = this.gangById(gid); return g ? { gangId: gid, name: g.name } : null; }).filter(Boolean); }
  sameGang(remoteId) { const r = this.remotes.get(remoteId); return !!(r && this.myGangId && r.gangId === this.myGangId); }
  refreshGangColors() {
    for (const r of this.remotes.values()) {
      const g = r.gangId && this.gangById(r.gangId);
      r.gangColor = g ? g.color : null;
      r.char.friendly = !!(g && r.gangId === this.myGangId);
      r.tag.style.color = r.gangColor || '#fff';
      r.tag.textContent = r.name + (g ? ` [${g.name}]` : '');
    }
  }
  gangCreate(name, color) { this.send({ t: 'gang', op: 'create', name, color }); }
  gangInvite(id) { this.send({ t: 'gang', op: 'invite', to: id }); }
  gangAccept(gid) { this.send({ t: 'gang', op: 'accept', gang: gid }); }
  gangDecline(gid) { this.send({ t: 'gang', op: 'decline', gang: gid }); if (this.invites[this.myId]) this.invites[this.myId] = this.invites[this.myId].filter((x) => x !== gid); }
  gangLeave() { this.send({ t: 'gang', op: 'leave' }); }
  chat(thread, text, link) {
    if (G.cg.noChat && !link) return;
    const to = thread === 'all' ? 'all' : thread === 'gang' ? 'gang' : thread;
    this.send({ t: 'chat', to, text, link });
  }
  sendShot(w, x, y, z, dx, dy, dz, quiet) { this.send({ t: 'shot', w, q: quiet ? 1 : undefined, o: [+x.toFixed(2), +y.toFixed(2), +z.toFixed(2)], d: [+dx.toFixed(3), +dy.toFixed(3), +dz.toFixed(3)] }); }

  // ------------------------------------------------------------ per frame
  update(dt) {
    if (!this.connected) return;
    if (this.isAuthority) { this.npcT -= dt; if (this.npcT <= 0) { this.npcT = 0.12; this.sendNPC(); } }
    if (this.ultraClient) this.smoothProxies(dt);
    // send my state at 10 Hz
    this.sendT -= dt;
    if (this.sendT <= 0) {
      this.sendT = 1 / this.hz;
      const P = G.player, c = P.char, ps = c.pose, v = c.vehicle;
      const f = (n, k = 100) => Math.round(n * k) / k;
      const msg = { t: 'st', p: [f(c.x), f(c.y), f(c.z), f(c.yaw)], a: [STATES.indexOf(ps.state), f(ps.walk), f(ps.run), ps.aim ? 1 : 0, f(ps.aimPitch || 0), ps.handsUp ? 1 : 0, f(ps.fall || 0), f(ps.phase, 10), f(ps.aim ? ps.aimTwist || 0 : 0)], h: Math.round(c.health), s: G.police.stars, i: this.roomKey() };
      if (G.ride && G.ride.active) msg.r = G.ride.netField();
      const bay = v && G.emperor.inBay(v) ? v.inShip : null, own = bay || v || G.decks.shared(), dk = bay ? G.emperor.bayField(bay) : G.decks.field(); if (dk) msg.k = dk; if (own && (!v || bay)) msg.d = 1; if (G.emperor.gun >= 0 && G.emperor.on) { const g = G.emperor.on.guns, i = G.emperor.gun; if (g) msg.tu = [i, f(g[i][0]), f(g[i][1])]; } // (my boat, with nobody at the wheel)
      if (ps.diveP !== undefined && ps.diveP !== null) msg.u = [f(ps.diveP), f(ps.kick || 0), f(ps.jab || 0)]; // under water
      if (G.sea.fish && !dk) msg.f = 1; if (ps.activity === 'leap') msg.j = [f(ps.leap || 0), f(ps.leapA || 0), f(ps.leapIn || 0)]; // fishing off a pier; going in head first
      const mvF = G.moves.field(); if (mvF) msg.m = mvF; // over a fence, falling, under a parachute
      if (ps.sneak > 0.5) msg.q = ps.cov > 0.5 ? 2 : 1; // crouched, or right down behind something
      if (c.weapon && WEAP.includes(c.weapon)) msg.g = WEAP.indexOf(c.weapon); if (msg.g) { const x = maskOf(c.weapon); if (x) msg.x = x; } const ff = fightField(ps); if (ff) msg.b = ff; // in a fist fight (fists.js)
      const em = G.social && G.social.field(); if (em) msg.e = em;
      if (own) msg.c = (([v]) => [TYPES.indexOf(v.type), v.paint.getHex(), f(v.x), f(v.y), f(v.z), f(v.yaw), f(v.wheelie), f(v.roll), f(v.pitch), v.siren ? 1 : 0, f(v.speed), v.destroyed ? 1 : 0, f(v.turret || 0)])([own]); if (own && own.def.vtol) msg.c.push(G.emperor.pack(own));
      if (G.weather && this.ownsClock() && !((this.clockN = (this.clockN || 0) + 1) % 20)) msg.w = G.weather.clock();
      this.send(msg);
    }
    // interpolate remotes
    const now = performance.now() / 1000 - DELAY - (1 / this.hz - 1 / SEND_HZ);
    for (const r of this.remotes.values()) {
      const b = r.buf;
      if (!b.length) continue;
      let a = b[0], c2 = b[b.length - 1];
      for (let i = 0; i < b.length - 1; i++) if (b[i].rt <= now && b[i + 1].rt >= now) { a = b[i]; c2 = b[i + 1]; break; }
      // a jump of more than a block between two updates is a teleport (lifts, tunnels, interiors): snap, don't streak
      const jump = Math.abs(c2.p[0] - a.p[0]) + Math.abs(c2.p[2] - a.p[2]) > 60;
      const t = jump ? 1 : c2.rt > a.rt ? clamp((now - a.rt) / (c2.rt - a.rt), 0, 1) : 1;
      const ch = r.char;
      const st = STATES[c2.a[0]] || 'stand', down = st === 'dead' || st === 'ragdoll';
      if (down && !ch.rag && !ch.hidden && !c2.c && G.ragdolls) { ch.vx = (c2.p[0] - a.p[0]) * 8; ch.vz = (c2.p[2] - a.p[2]) * 8; G.ragdolls.start(ch, [0, 1.5, 0], 'upper'); }
      if (!ch.rag) { ch.x = lerp(a.p[0], c2.p[0], t); ch.y = lerp(a.p[1], c2.p[1], t); ch.z = lerp(a.p[2], c2.p[2], t); ch.yaw = angLerp(a.p[3], c2.p[3], t); }
      else if (!down) { ch.pose.getRate = 1.1; G.ragdolls.stop(ch, true); ch.x = c2.p[0]; ch.y = c2.p[1]; ch.z = c2.p[2]; }
      const P = ch.pose, A = c2.a;
      P.state = st; P.walk = A[1]; P.run = A[2]; P.aim = !!A[3]; P.aimPitch = A[4]; P.aimTwist = A[8] || 0; P.handsUp = !!A[5]; P.fall = A[6]; P.phase = lerp(a.a[7], A[7], t);
      const U = c2.u, wasA = r.netAct; P.diveP = U ? lerp(a.u ? a.u[0] : U[0], U[0], t) : null; if (U) { P.kick = U[1]; P.jab = U[2]; }
      const mv = Array.isArray(c2.m) ? c2.m : null; r.netAct = c2.j ? 'leap' : c2.f ? 'fish' : mv ? ACTS[mv[0]] || null : null;
      if (mv) { P.soft = 14; P.actT = +mv[1] || 0; P.mA = (P.mA || 0) + ((+mv[2] || 0) - (P.mA || 0)) * Math.min(1, dt * 8); P.mB = (P.mB || 0) + ((+mv[3] || 0) - (P.mB || 0)) * Math.min(1, dt * 8); r.softT = 0.3; } else if (r.softT > 0 && (r.softT -= dt) <= 0) P.soft = 0;
      if (mv && mv[4]) r.chuteT = Math.max((r.chuteT || 0) + dt, +mv[4] - 0.3); else r.chuteT = undefined; if (c2.j) { P.leap = c2.j[0]; P.leapA = c2.j[1]; P.leapIn = c2.j[2]; } if (r.netAct) P.activity = r.netAct; else if (wasA) P.activity = null;
      fightApply(P, c2.b); ch.dead = P.state === 'dead'; ch.health = c2.h; ch.weapon = c2.g > 0 ? WEAP[c2.g] || null : null; ch.att = c2.x ? listOf(c2.x) : null; P.twoHand = !!(ch.weapon && WEAPONS[ch.weapon] && WEAPONS[ch.weapon].twoHand); { const bdt = ch.blend(dt); if (!down) ch.hands(bdt); }
      ch.sneaking = !!c2.q; P.sneak = (P.sneak || 0) + ((c2.q ? 1 : 0) - (P.sneak || 0)) * Math.min(1, dt * 10); P.cov = (P.cov || 0) + ((c2.q === 2 ? 1 : 0) - (P.cov || 0)) * Math.min(1, dt * 10);
      ch.hidden = !!c2.i && c2.i !== this.roomKey(); // inside somewhere else: don't draw them (same room: you see each other)
      r.room = c2.i || 0; // (a passenger in their car follows them in and out: ride.js)
      r.stars = c2.s;
      // vehicle
      if (c2.c) {
        const C = c2.c, Ca = a.c || C, type = TYPES[C[0]];
        if (!r.veh || r.veh.type !== type) {
          if (r.veh) { if (r.veh.def.vtol) G.emperor.dropCopy(r.veh); G.vehicles.remove(r.veh); }
          r.veh = new Vehicle(type, C[2], C[4], C[5], C[1]);
          r.veh.static = true; r.veh.noEnter = true; r.veh.keep = true; r.veh.remoteId = r.id; r.veh.remote = true;
          G.vehicles.list.push(r.veh);
        }
        const v = r.veh;
        v.paint.setHex(C[1]);
        v.x = lerp(Ca[2], C[2], t); v.y = lerp(Ca[3], C[3], t); v.z = lerp(Ca[4], C[4], t); v.yaw = angLerp(Ca[5], C[5], t);
        v.wheelie = lerp(Ca[6], C[6], t); v.roll = lerp(Ca[7], C[7], t); v.pitch = lerp(Ca[8], C[8], t); v.siren = !!C[9]; v.speed = C[10];
        v.turret = C[12] || 0;
        const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
        v.vx = fx * v.speed; v.vz = fz * v.speed;
        if (v.kind === 'car' || v.kind === 'bike') v.rollWheels(dt, v.speed || 0);
        if (v.def.vtol) { const K = 1 / Math.max(0.05, c2.rt - a.rt); if (!jump && c2.rt > a.rt) { v.vx = (C[2] - Ca[2]) * K; v.vz = (C[4] - Ca[4]) * K; } G.emperor.unpack(v, C[13]); v.rotor += dt * 26 * v.spool; }
        else if (v.def.fly) { v.spool = 1; v.rotor += dt * 30; v.alt = 0; }
        if (C[11] && !v.destroyed) { v.destroyed = true; v.paint.setRGB(0.12, 0.11, 0.1); }
        if (c2.d) { if (v.driver === ch) v.driver = null; ch.vehicle = null; } else {
        v.driver = ch; ch.vehicle = v;
        v.placeDriver(ch); }
        ch.hidden = ch.hidden || !c2.d && !seatsShow(v) && !P.aim; // (leaning out for a drive-by: visible)
      } else if (r.veh) { if (r.veh.def.vtol) G.emperor.dropCopy(r.veh); G.vehicles.remove(r.veh); r.veh = null; ch.vehicle = null; }
      // riding along in somebody's car (maybe mine): sit them in that seat, open + shut that seat's door
      const ride = c2.r || null, key = ride ? ride.join(':') : '';
      const rideV = (rr) => (rr[0] === this.myId ? G.player.char.vehicle : this.remotes.get(rr[0]) && this.remotes.get(rr[0]).veh);
      if (key !== (r.rideKey || '')) {
        const was = r.ride && rideV(r.ride);
        if (was && was.kind === 'car') { G.vehicles.door(was, 1, 0, r.ride[1]); G.vehicles.door(was, 0, 0.7, r.ride[1]); }
        const now2 = ride && rideV(ride);
        if (now2 && now2.kind === 'car') { G.vehicles.door(now2, 1, 0, ride[1]); G.vehicles.door(now2, 0, 0.9, ride[1]); }
        r.rideKey = key; r.ride = ride;
        if (!ride) { ch.pose.state = 'stand'; ch.pose.sitBlend = 0; }
      }
      ch.rideVeh = null;
      if (ride) { const ov = rideV(ride); if (ov && !ov.destroyed) { placePassenger(ch, ov, ov.kind === 'bike' ? 0 : ride[1]); ch.hidden = !!c2.i && c2.i !== this.roomKey(); ch.rideVeh = ov; P.aim = !!A[3]; } }
      r.tu = Array.isArray(c2.tu) && c2.tu[0] >= 0 && c2.tu[0] < 3 ? [c2.tu[0] | 0, +c2.tu[1] || 0, +c2.tu[2] || 0] : null; r.dk = c2.k || null; if (r.dk) G.decks.place(r, r.dk); else if (ch.onDeck) { ch.onDeck = null; r.dkS = null; P.activity = null; }
      // name tag
      const tagVis = !ch.hidden && dist(ch.x, ch.z, G.camera.position.x, G.camera.position.z) < 120;
      const pv = this._pv || (this._pv = new THREE.Vector3());
      pv.set(ch.x, ch.y + 2.3, ch.z).project(G.camera);
      const on = tagVis && pv.z < 1 && Math.abs(pv.x) < 1.05 && Math.abs(pv.y) < 1.05;
      r.tag.style.display = on ? 'block' : 'none';
      if (on) r.tag.style.transform = `translate(${(pv.x * 0.5 + 0.5) * innerWidth}px, ${(-pv.y * 0.5 + 0.5) * innerHeight}px) translate(-50%, -100%)`;
      if (on && r._stars !== r.stars) { r._stars = r.stars; r.tag.dataset.stars = r.stars ? '★'.repeat(r.stars) : ''; }
    }
  }

  // ------------------------------------------------------------ Ultra world sync
  get isAuthority() { return this.connected && !!this.authority && this.authority === this.myId; }
  get ultraClient() { return this.connected && !!this.authority && this.authority !== this.myId; }
  get ultraSync() { return this.connected && !!this.authority; }
  setAuthority(id) {
    const wasClient = this.ultraClient;
    this.authority = id;
    if (this.ultraClient && !wasClient) {
      // the host runs traffic + cops now: drop ours
      G.npc.clearWorld();
      G.ui.toast('⚡ Ultra host: traffic and police are shared with everyone', 0, 'mp');
    }
    if (!this.ultraClient && wasClient) { this.clearProxies(); if (this.connected) G.ui.toast('🌐 World sync off — local traffic again', 0, 'mp'); }
  }
  clearProxies() {
    for (const v of this.vprox.values()) G.vehicles.remove(v);
    this.vprox.clear(); this.cprox.clear(); this.npcChars.length = 0; this.taken.clear();
  }
  sendNPC() {
    const f = (n) => Math.round(n * 100) / 100;
    const P = G.player;
    const v = [], c = [];
    for (const o of G.vehicles.list) {
      if (o.remote || o.npcProxy || o.owned || o.inGarage || o.carried || o.noSync || (o.static && o.noEnter && !o.police) || o === P.vehicle || o === G.decks.mine) continue;
      if (G.nearestPlayerD2(o.x, o.z) > 260 * 260) continue;
      v.push([o.id, TYPES.indexOf(o.type), o.paint.getHex(), f(o.x), f(o.y), f(o.z), f(o.yaw), f(o.pitch), f(o.roll), f(o.wheelie), (o.siren ? 1 : 0) | (o.destroyed ? 2 : 0), f(o.turret || 0)]);
    }
    for (const o of G.npc.chars) {
      if (o.hidden || o.cashier || o.mission || o.guard) continue;
      if (G.nearestPlayerD2(o.x, o.z) > 200 * 200) continue;
      const p = o.pose;
      c.push([o.id, MODELS_N.indexOf(o.model), f(o.x), f(o.y), f(o.z), f(o.yaw), STATES.indexOf(p.state), f(p.walk), f(p.run), p.aim ? 1 : 0, (p.handsUp ? 1 : 0) | (p.cuffed ? 2 : 0), f(p.fall || 0), f(p.phase || 0), WEAP.indexOf(o.weapon || null), hex(o.paint), hex(o.paint2), hex(o.skin), (o.isCop ? 1 : 0) | (o.hostile ? 2 : 0) | (o.dead ? 4 : 0), f(p.rootPitch || 0), f(p.rootRoll || 0), f(p.rootY || 0), fightField(p)]);
    }
    this.send({ t: 'npc', v, c });
  }
  applyNPC(m) {
    const seenV = new Set(), seenC = new Set();
    for (const e of m.v) {
      const [id, ti, paint, x, y, z, yaw, pitch, roll, wh, flags, turret] = e;
      seenV.add(id);
      if (this.taken.has(id)) continue;
      const type = TYPES[ti];
      if (!type) continue;
      let p = this.vprox.get(id);
      if (!p || p.type !== type) {
        if (p) G.vehicles.remove(p);
        p = new Vehicle(type, x, z, yaw, paint);
        p.static = true; p.npcProxy = true; p.keep = true; p.proxyId = id; p.y = y;
        G.vehicles.list.push(p); this.vprox.set(id, p);
      }
      p.tgt = { x, y, z, yaw, pitch, roll, wh, turret };
      p.siren = !!(flags & 1);
      if (flags & 2) { if (!p.destroyed) { p.destroyed = true; p.paint.setRGB(0.12, 0.11, 0.1); } } else p.paint.setHex(paint);
    }
    for (const [id, p] of this.vprox) if (!seenV.has(id)) { G.vehicles.remove(p); this.vprox.delete(id); }
    for (const e of m.c) {
      const [id, mi, x, y, z, yaw, st, walk, run, aim, bits, fall, phase, wi, sh, pa, sk, flags, rp, rr, ry, fg] = e;
      seenC.add(id);
      let c = this.cprox.get(id);
      const model = MODELS_N[mi] || 'cit01';
      if (!c || c.model !== model) {
        c = new Character(model, x, z, yaw);
        c.npcProxy = true; c.proxyId = id; c.y = y;
        this.cprox.set(id, c);
      }
      c.paint = unhex(sh); c.paint2 = unhex(pa); c.skin = unhex(sk);
      c.isCop = !!(flags & 1); c.hostile = !!(flags & 2); c.dead = !!(flags & 4);
      c.tgt = { x, y, z, yaw };
      const P = c.pose;
      P.state = STATES[st] || 'stand'; P.walk = walk; P.run = run; P.aim = !!aim; P.handsUp = !!(bits & 1); P.cuffed = !!(bits & 2); P.fall = fall; P.phase = phase;
      P.rootPitch = rp; P.rootRoll = rr; P.rootY = ry; P.sitBlend = 1; fightApply(P, fg);
      c.weapon = WEAP[wi] || null;
      const down = c.dead || P.state === 'ragdoll';
      if (down && !c.rag && G.ragdolls) { c.vx = (x - c.x) * 6; c.vz = (z - c.z) * 6; G.ragdolls.start(c, [0, 1.2, 0], 'upper'); }
      else if (!down && c.rag) { P.getRate = 0.5; G.ragdolls.stop(c, true); }
    }
    for (const id of [...this.cprox.keys()]) if (!seenC.has(id)) this.cprox.delete(id);
    this.npcChars.length = 0;
    for (const c of this.cprox.values()) this.npcChars.push(c);
  }
  smoothProxies(dt) {
    const k = 1 - Math.exp(-10 * dt);
    for (const p of this.vprox.values()) {
      const t = p.tgt; if (!t) continue;
      const jump = Math.abs(t.x - p.x) + Math.abs(t.z - p.z) > 20;
      p.x += (t.x - p.x) * (jump ? 1 : k); p.y += (t.y - p.y) * k; p.z += (t.z - p.z) * (jump ? 1 : k);
      p.vx = (t.x - p.x) * 10; p.vz = (t.z - p.z) * 10;
      p.yaw += angDiff(t.yaw, p.yaw) * k; p.pitch = t.pitch; p.roll = t.roll; p.wheelie = t.wh; p.turret = t.turret;
      if (p.kind === 'heli') p.rotor += dt * 30;
    }
    for (const c of this.cprox.values()) {
      const t = c.tgt; if (!t || c.rag) continue;
      const jump = Math.abs(t.x - c.x) + Math.abs(t.z - c.z) > 12;
      c.x += (t.x - c.x) * (jump ? 1 : k); c.y += (t.y - c.y) * k; c.z += (t.z - c.z) * (jump ? 1 : k);
      c.yaw += angDiff(t.yaw, c.yaw) * k;
      c.vx = (t.x - c.x) * 10; c.vz = (t.z - c.z) * 10;
      c.animate(dt);
      c.pose.phase = c.pose.phase; // keep host's phase
    }
    // running people over (the host knocks them down)
    const v = G.player.vehicle;
    if (v && Math.abs(v.speed) > 6) {
      for (const c of this.cprox.values()) {
        if (c.dead || (c.hitCd || 0) > G.t) continue;
        if (Math.hypot(c.x - v.x, c.z - v.z) < v.def.len / 2 + 0.6) {
          c.hitCd = G.t + 1.5;
          const sp = Math.hypot(v.vx, v.vz);
          this.send({ t: 'nhit', toAuth: true, id: c.proxyId, dmg: (sp - 5) * 7, kind: 'car', dx: v.vx / sp, dz: v.vz / sp, vx: v.vx, vz: v.vz });
        }
      }
    }
  }
  // client wants to carjack / take a host-simulated vehicle
  takeVehicle(p) {
    this.taken.add(p.proxyId);
    this.send({ t: 'take', toAuth: true, id: p.proxyId });
    const v = G.vehicles.spawn(p.type, p.x, p.z, p.yaw, p.paint.getHex());
    v.y = p.y;
    G.vehicles.remove(p); this.vprox.delete(p.proxyId);
    return v;
  }
  onNPCHit(m) {
    const c = G.npc.chars.find((x) => x.id === m.id);
    if (!c || c.dead) return;
    const r = this.remotes.get(m.from);
    const shooter = r ? r.char : null;
    c.zone = typeof m.z === 'string' ? m.z : null; bus.emit('hitChar', c, m.dmg, shooter, m.kind, m.dx || 0, m.dz || 0);
    if (m.kind === 'car' && !c.dead) c.knock((m.vx || 0) * 0.7, (m.vz || 0) * 0.7, 1.8);
    if (c.dead) this.send({ t: 'killed', to: m.from, cop: !!c.isCop });
  }
  onTake(m) {
    const v = G.vehicles.list.find((x) => x.id === m.id);
    if (!v) return;
    if (v.driver && !v.driver.isPlayer && !v.driver.remote) { const d = v.driver; bus.emit('carjack', v, d); v.driver = null; d.vehicle = null; }
    G.vehicles.remove(v);
  }

  chars() { const out = []; for (const r of this.remotes.values()) out.push(r.char); for (const c of this.npcChars) out.push(c); if (G.coop) for (const c of G.coop.list) out.push(c); if (G.estates) for (const c of G.estates.foes) out.push(c); return out; }
  renderVehicles() { /* remote vehicles live in G.vehicles.list and render with everything else */ }
  traceRemote() { return null; }
}
