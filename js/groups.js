// Group chats and Race groups.
// A group lives in every member's save, keyed by a persistent player id (network ids change every session).
// There's no group server: when two members meet online they swap the group (the newer version wins) and its
// last messages, so whatever was said while you were away shows up once you play with someone who was there.
// Race groups (bought in the Race app) can also host races: the owner picks any route, a pin goes up for every
// member online, whoever lines up races (just the friends on the line, or the street crew if you're alone),
// and the announcement and the results go in the group chat in the owner's name.
import { G, bus } from './game.js';
import { ALL_ROUTES, routeLen, fmtTime, HOST_WINDOW } from './races.js';
import { isRude, cleanChat, safeName } from './names.js';

export const RACE_GROUP_PRICE = 50000;
const MSG_CAP = 60;        // messages kept per group
const SYNC_MSGS = 40;      // messages sent when catching someone up
const RESULT_WAIT = 600;   // seconds the host waits for everyone's result before posting what it has
const COLORS = ['#34c759', '#0a84ff', '#ff9f0a', '#bf5af2', '#ff375f', '#64d2ff'];
const rid = () => Math.random().toString(36).slice(2, 10);
const who = (s, spare = 'Player') => safeName(s, spare);   // names from other people's games
const clip = (s, n) => String(s == null ? '' : s).replace(/[<>]/g, '').slice(0, n);

export class Groups {
  constructor() {
    const d = G.save.data;
    if (!d.uid) { d.uid = 'u' + rid() + rid(); G.save.dirty(); }
    if (!d.groups || typeof d.groups !== 'object') d.groups = {};
    if (!d.groupsGone || typeof d.groupsGone !== 'object') d.groupsGone = {};
    this.peers = new Map();   // net id -> { uid, name } (who's who this session)
    this.hostRace = null;     // a race I host that's running: collecting results for the chat
    for (const g of this.list) this.thread(g);
    bus.on('netChanged', () => { if (!G.net.connected) this.offline(); });
  }
  get list() { return Object.values(G.save.data.groups); }
  get(gid) { return G.save.data.groups[gid] || null; }
  myUid() { return G.save.data.uid; }
  myName() { return clip(G.save.data.name, 20) || 'Player'; }
  has(g, uid) { return !!g && g.members.some((m) => m.uid === uid); }
  isMember(gid) { return this.has(this.get(gid), this.myUid()); }
  isOwner(g) { return !!g && g.owner === this.myUid(); }
  raceGroups() { return this.list.filter((g) => g.race && this.has(g, this.myUid())).sort((a, b) => b.created - a.created); }
  netOf(uid) { if (!G.net || !G.net.connected) return null; for (const [id, p] of this.peers) if (p.uid === uid && G.net.remotes.has(id)) return id; return null; }
  online(uid) { return uid === this.myUid() ? true : !!this.netOf(uid); }
  // online players I know the id of (for "new group" and "add people")
  people(exclude) {
    if (!G.net || !G.net.connected) return [];
    const out = [];
    for (const [id, p] of this.peers) if (G.net.remotes.has(id) && !(exclude && this.has(exclude, p.uid))) out.push({ uid: p.uid, name: G.net.remotes.get(id).name || p.name, netId: id });
    return out;
  }
  meta(g) { return { id: g.id, name: g.name, owner: g.owner, ownerName: g.ownerName, members: g.members, race: !!g.race, color: g.color, ver: g.ver, created: g.created }; }
  cleanMeta(x) {
    return { id: clip(x.id, 24), name: isRude(x.name) ? 'Group' : clip(x.name, 24) || 'Group', owner: clip(x.owner, 40), ownerName: who(x.ownerName), race: !!x.race, color: /^#[0-9a-f]{6}$/i.test(x.color) ? x.color : COLORS[0], ver: x.ver | 0, created: +x.created || Date.now(),
      members: (Array.isArray(x.members) ? x.members : []).slice(0, 24).map((m) => ({ uid: clip(m && m.uid, 40), name: who(m && m.name) })).filter((m) => m.uid) };
  }
  cleanMsg(m) {
    const L = m.link && typeof m.link === 'object' && isFinite(m.link.x) && isFinite(m.link.z) ? { x: Math.round(m.link.x), z: Math.round(m.link.z), label: cleanChat(clip(m.link.label, 48)) } : null;
    return { id: clip(m.id, 24), uid: clip(m.uid, 40), name: m.name ? who(m.name) : '', text: cleanChat(clip(m.text, 300)), link: L, t: +m.t || Date.now() };
  }

  // ---------------------------------------------- the phone thread ('g:<id>') mirrors the saved messages
  thread(g) {
    const th = G.phone.ensureThread('g:' + g.id, g.name, g.race ? '🏁' : '👥', g.color || COLORS[0]);
    const me = this.myUid();
    th.name = g.name; th.group = g.id; th.color = g.color || th.color;
    th.msgs = g.msgs.map((m) => ({ from: !m.uid ? 'sys' : m.uid === me ? 'me' : m.name, text: m.text, link: m.link, t: m.t }));
    th.last = Math.max(th.last || 0, g.msgs.length ? g.msgs[g.msgs.length - 1].t : g.created);
    return th;
  }
  addMsgs(g, list, notify = true) {
    const have = new Set(g.msgs.map((m) => m.id));
    const fresh = [];
    for (const raw of list) {
      if (!raw || typeof raw !== 'object' || !raw.id || have.has(raw.id)) continue;
      const m = this.cleanMsg(raw);
      have.add(m.id); fresh.push(m); g.msgs.push(m);
    }
    if (!fresh.length) return 0;
    g.msgs.sort((a, b) => a.t - b.t);
    if (g.msgs.length > MSG_CAP) g.msgs.splice(0, g.msgs.length - MSG_CAP);
    const th = this.thread(g);
    const theirs = fresh.filter((m) => m.uid !== this.myUid());
    if (notify && theirs.length) G.phone.notify(th, theirs.length === 1 ? (theirs[0].uid ? theirs[0].name + ': ' : '') + theirs[0].text : `${theirs.length} new messages`, theirs.length);
    else G.phone.refresh();
    G.save.dirty();
    return fresh.length;
  }
  // a message from me (a group's owner also "says" the race announcements and results)
  say(gid, text, link) {
    const g = this.get(gid);
    if (!g || !this.isMember(gid)) return null;
    const m = { id: rid(), uid: this.myUid(), name: this.myName(), text: cleanChat(clip(text, 300)), link: link || null, t: Date.now() };
    this.addMsgs(g, [m], false);
    this.toMembers(g, 'msg', { m });
    return m;
  }
  sys(g, text) { const m = { id: rid(), uid: '', name: '', text, link: null, t: Date.now() }; this.addMsgs(g, [m], false); return m; }

  // ---------------------------------------------- network
  send(netId, gid, op, extra) { G.net.send(Object.assign({}, extra || {}, { t: 'grp', to: netId, op, gid })); }
  toMembers(g, op, extra, alsoUid) {
    if (!G.net || !G.net.connected) return;
    const me = this.myUid(), sent = new Set();
    const go = (uid) => { if (uid === me || sent.has(uid)) return; sent.add(uid); const id = this.netOf(uid); if (id) this.send(id, g.id, op, extra); };
    for (const m of g.members) go(m.uid);
    if (alsoUid) go(alsoUid);
  }
  hello(netId, ask) { if (G.net && G.net.connected) G.net.send({ t: 'whoami', to: netId, uid: this.myUid(), name: this.myName(), bs: G.save.data.bases || [], ask: ask ? 1 : 0 }); }
  syncTo(netId, g) { this.send(netId, g.id, 'sync', { g: this.meta(g), msgs: g.msgs.slice(-SYNC_MSGS) }); }

  onNet(m) {
    const from = m.from;
    if (!from) return;
    if (m.t === 'whoami') return this.onWho(from, m);
    const peer = this.peers.get(from);
    if (!peer) return; // haven't been introduced yet
    const g = this.get(m.gid);
    switch (m.op) {
      case 'sync': this.onSync(from, peer, m); break;
      case 'msg': if ((G.social && G.social.muted(from)) || (G.cg && G.cg.noChat)) break; if (g && this.has(g, peer.uid) && m.m) this.addMsgs(g, [Object.assign({}, m.m, { uid: m.m.uid === '' ? '' : peer.uid })]); break; // (only members talk here, as themselves)
      case 'leave': if (g && this.has(g, peer.uid)) this.memberGone(g, peer.uid, (m.ver | 0)); break;
      case 'del': if (g && this.has(g, peer.uid)) this.drop(g, true, `👥 ${g.ownerName} deleted ${g.name}`); break;
      // hosted races
      case 'rhost': if (g && g.owner === peer.uid && this.isMember(g.id)) this.onHost(from, g, m); break;
      case 'rready': case 'runready': this.onReady(g, peer, m.rid, m.op === 'rready'); break;
      case 'rlined': { const e = this.event(m.rid); if (e && !e.hosted.mine && e.hosted.hostUid === peer.uid && Array.isArray(m.lined)) e.hosted.lined = m.lined.slice(0, 16).map((r) => [clip(r[0], 40), clip(r[1], 20)]); break; }
      case 'rgo': { const e = this.event(m.rid); if (e && !e.hosted.mine && e.hosted.hostUid === peer.uid && Array.isArray(m.racers)) this.go(e, m.racers.slice(0, 16).map((r) => [clip(r[0], 40), clip(r[1], 20)])); break; }
      case 'rcancel': { const e = this.event(m.rid); if (e && !e.hosted.mine && e.hosted.hostUid === peer.uid) { const was = G.races.lined && G.races.lined.key === e.key; G.races.removeEvent(e.key); if (was) G.ui.toast(`🏆 ${e.hosted.hostName} called off ${e.def.name}`, 0, 'race'); } break; }
      case 'rprog': G.races.remoteResult(m.rid, peer.uid, undefined, +m.s || 0); break;
      case 'rfin': {
        const time = m.time == null ? null : +m.time;
        G.races.remoteResult(m.rid, peer.uid, time);
        this.record(m.rid, peer.uid, time, m.pos | 0, m.of | 0);
        break;
      }
    }
  }
  // introductions: who's behind that net id, then catch each other up on every group we share
  onWho(from, m) {
    const uid = clip(m.uid, 40), name = m.name ? who(m.name) : '';
    if (!uid || uid === this.myUid()) return; // (a second tab on the same save isn't somebody else)
    this.peers.set(from, { uid, name });
    if (this.list.some((g) => this.has(g, uid))) { const d = G.save.data; d.gangBases = d.gangBases || {}; d.gangBases[uid] = Array.isArray(m.bs) ? m.bs.slice(0, 4).map((x) => clip(x, 12)) : []; } // (whose bunker gates open for us)
    if (m.ask) this.hello(from, false);
    for (const g of this.list) {
      if (!this.has(g, uid) || !this.isMember(g.id)) continue;
      const mem = g.members.find((x) => x.uid === uid);
      if (name && mem.name !== name) { mem.name = name; if (g.owner === uid) g.ownerName = name; G.save.dirty(); }
      this.syncTo(from, g);
      const e = this.hosting(g.id);
      if (e) this.send(from, g.id, 'rhost', this.hostMsg(e));
    }
    G.phone.refresh();
  }
  onSync(from, peer, m) {
    const inc = m.g && typeof m.g === 'object' ? this.cleanMeta(m.g) : null;
    if (!inc || !inc.id || !inc.members.length) return;
    const me = this.myUid(), gone = G.save.data.groupsGone[inc.id];
    const inIt = inc.members.some((x) => x.uid === me);
    if (!inc.members.some((x) => x.uid === peer.uid)) return; // only a member can tell me about a group
    let g = this.get(inc.id);
    if (!g) {
      if (gone && gone.del) { this.send(from, inc.id, 'del'); return; }
      if (gone && !(inc.ver > gone.ver && inIt)) { this.send(from, inc.id, 'leave', { ver: gone.ver }); return; } // I left, they didn't hear
      if (!inIt) return;
      delete G.save.data.groupsGone[inc.id];
      g = G.save.data.groups[inc.id] = Object.assign(inc, { msgs: [] });
      if (!(m.msgs && m.msgs.length)) G.ui.toast(`👥 You're in ${g.name} now`, 0, 'messages');
    } else if (inc.ver > g.ver && inc.owner === g.owner) {
      Object.assign(g, inc, { msgs: g.msgs });
      if (!inIt) { this.drop(g, false, `👥 You're no longer in ${g.name}`); return; }
    } else if (inc.ver < g.ver) this.syncTo(from, g); // mine's newer: catch them up
    this.thread(g);
    if (Array.isArray(m.msgs)) this.addMsgs(g, m.msgs.slice(-SYNC_MSGS));
    G.save.dirty(); G.phone.refresh();
  }
  // somebody left (or was removed): every copy drops them and bumps the version the same way
  memberGone(g, uid, ver) {
    const mem = g.members.find((x) => x.uid === uid);
    if (!mem || uid === g.owner) return;
    g.members = g.members.filter((x) => x.uid !== uid);
    g.ver = Math.max(g.ver + 1, ver);
    this.thread(g); G.save.dirty(); G.phone.refresh();
  }
  drop(g, deleted, toast) {
    delete G.save.data.groups[g.id];
    G.save.data.groupsGone[g.id] = deleted ? { del: true } : { ver: g.ver };
    for (const e of [...G.races.events.values()]) if (e.hosted && e.hosted.gid === g.id) G.races.removeEvent(e.key);
    const th = G.phone.threads['g:' + g.id];
    if (th) delete G.phone.threads['g:' + g.id];
    if (G.phone.thread === 'g:' + g.id && ['thread', 'ginfo', 'raceg'].includes(G.phone.app)) G.phone.app = g.race ? 'race' : 'messages';
    if (toast) G.ui.toast(toast, 0, 'messages');
    G.phone.updateBadge(); G.save.dirty(); G.phone.refresh();
  }
  // a player left the session
  onLeave(netId) {
    const p = this.peers.get(netId);
    this.peers.delete(netId);
    if (!p) return;
    for (const e of [...G.races.events.values()]) {
      if (!e.hosted) continue;
      if (!e.hosted.mine && e.hosted.hostUid === p.uid) { G.races.removeEvent(e.key); G.ui.toast(`🏆 ${e.hosted.hostName} left: ${e.def.name} is off`, 0, 'race'); }
      else if (e.hosted.mine && e.hosted.lined.some((r) => r[0] === p.uid)) this.onReady(this.get(e.hosted.gid), p, e.hosted.rid, false);
    }
    const R = G.races.race;
    if (R && R.hosted && R.humans.has(p.uid)) G.races.remoteResult(R.hosted.rid, p.uid, null);
    if (this.hostRace) this.record(this.hostRace.rid, p.uid, null, 0, 0);
  }
  // I went offline: nobody's pins but mine, and nobody left to race against
  offline() {
    this.peers.clear();
    for (const e of [...G.races.events.values()]) if (e.hosted && !e.hosted.mine) G.races.removeEvent(e.key);
    const R = G.races.race;
    if (R && R.hosted) for (const uid of R.humans.keys()) G.races.remoteResult(R.hosted.rid, uid, null);
    if (this.hostRace) for (const [uid] of this.hostRace.racers) if (uid !== this.myUid()) this.record(this.hostRace.rid, uid, null, 0, 0);
  }

  // ---------------------------------------------- what the phone does
  create(name, uids, race = false) {
    name = clip(name, 24).trim();
    if (!name) { G.ui.toast('Give the group a name'); return null; }
    if (isRude(name)) { G.ui.toast("That name isn't allowed. Try another one"); return null; }
    if (!race && !uids.length) { G.ui.toast('Pick at least one person'); return null; }
    if (race && !G.save.spend(RACE_GROUP_PRICE)) { G.ui.toast('A Race group costs $50,000'); return null; }
    const me = { uid: this.myUid(), name: this.myName() };
    const ppl = this.people();
    const members = [me, ...uids.map((u) => ppl.find((p) => p.uid === u)).filter(Boolean).map((p) => ({ uid: p.uid, name: p.name }))];
    const g = { id: 'g' + rid() + rid(), name, owner: me.uid, ownerName: me.name, members, race: !!race, color: race ? '#ff4d4d' : COLORS[Math.floor(Math.random() * COLORS.length)], ver: 1, created: Date.now(), msgs: [] };
    G.save.data.groups[g.id] = g;
    this.sys(g, `${me.name} created ${race ? 'the Race group' : 'the group'} “${name}”${members.length > 1 ? ' with ' + members.slice(1).map((m) => m.name).join(', ') : ''}`);
    for (const m of members) if (m.uid !== me.uid) { const id = this.netOf(m.uid); if (id) this.syncTo(id, g); }
    G.save.dirty();
    return g;
  }
  add(gid, uid) {
    const g = this.get(gid), p = this.people(g).find((x) => x.uid === uid);
    if (!g || !p || !this.isOwner(g) || g.members.length >= 24) return;
    g.members.push({ uid: p.uid, name: p.name }); g.ver++;
    this.sys(g, `${this.myName()} added ${p.name}`);
    for (const m of g.members) if (m.uid !== this.myUid()) { const id = this.netOf(m.uid); if (id) this.syncTo(id, g); }
    const e = this.hosting(gid);
    if (e) this.send(p.netId, gid, 'rhost', this.hostMsg(e));
  }
  remove(gid, uid) {
    const g = this.get(gid);
    if (!g || !this.isOwner(g) || uid === g.owner) return;
    const mem = g.members.find((x) => x.uid === uid);
    if (!mem) return;
    this.sys(g, `${this.myName()} removed ${mem.name}`);
    g.members = g.members.filter((x) => x.uid !== uid); g.ver++;
    for (const m of g.members) if (m.uid !== this.myUid()) { const id = this.netOf(m.uid); if (id) this.syncTo(id, g); }
    const id = this.netOf(uid);
    if (id) this.syncTo(id, g); // (they see they're not in it any more)
    G.save.dirty();
  }
  // members leave; the owner deletes the group for everyone
  leave(gid) {
    const g = this.get(gid);
    if (!g) return;
    if (this.isOwner(g)) {
      const e = this.hosting(gid);
      if (e) this.cancel(e, false);
      this.toMembers(g, 'del');
      this.drop(g, true, `👥 ${g.name} deleted`);
      return;
    }
    this.sys(g, `${this.myName()} left`);
    this.toMembers(g, 'msg', { m: g.msgs[g.msgs.length - 1] });
    this.toMembers(g, 'leave', { ver: g.ver + 1 });
    g.ver++;
    this.drop(g, false, `👥 You left ${g.name}`);
  }

  // ---------------------------------------------- hosted races
  event(raceId) { return G.races.events.get('h:' + raceId) || null; }
  hosting(gid) { for (const e of G.races.events.values()) if (e.hosted && e.hosted.mine && e.hosted.gid === gid) return e; return null; }
  pinFor(gid) { for (const e of G.races.events.values()) if (e.hosted && e.hosted.gid === gid) return e; return null; }
  hostMsg(e) { return { rid: e.hosted.rid, route: e.def.id, left: Math.round(e.t), lined: e.hosted.lined }; } // ('t' is the message type)
  host(gid, routeId) {
    const g = this.get(gid), def = ALL_ROUTES.find((r) => r.id === routeId);
    if (!g || !g.race || !this.isOwner(g) || !def) return false;
    if (this.hosting(gid) || this.hostRace) { G.ui.toast('🏆 One race at a time'); return false; }
    const raceId = rid();
    const hosted = { rid: raceId, gid, groupName: g.name, hostUid: this.myUid(), hostName: this.myName(), mine: true, lined: [] };
    const e = G.races.makeEvent('h:' + raceId, def, def.kind, HOST_WINDOW, hosted);
    if (!e) { G.ui.toast('Couldn\'t set that route up'); return false; }
    const what = def.kind === 'bike' ? 'any bike' : 'Race Eligible cars';
    this.say(gid, `🏆 Race on: ${def.name} (${routeLen(def)}, ${what}). Pin's on the map: stop in the circle to line up. We go in ${Math.round(HOST_WINDOW / 60)} min or when I start it.`, { x: Math.round(e.x), z: Math.round(e.z), label: '🏆 ' + def.name });
    this.toMembers(g, 'rhost', this.hostMsg(e));
    return true;
  }
  onHost(from, g, m) {
    const def = ALL_ROUTES.find((r) => r.id === m.route);
    if (!def || !m.rid) return;
    const lined = Array.isArray(m.lined) ? m.lined.slice(0, 16).map((r) => [clip(r[0], 40), clip(r[1], 20)]) : [];
    const old = this.event(m.rid);
    if (old) { old.t = Math.max(1, +m.left || old.t); old.hosted.lined = lined; return; }
    const owner = g.members.find((x) => x.uid === g.owner);
    G.races.makeEvent('h:' + clip(m.rid, 16), def, def.kind, Math.max(5, Math.min(HOST_WINDOW, +m.left || HOST_WINDOW)),
      { rid: clip(m.rid, 16), gid: g.id, groupName: g.name, hostUid: g.owner, hostName: owner ? owner.name : g.ownerName, mine: false, lined });
  }
  // lined up on the circle / left it: the host keeps the list and tells everyone
  raceReady(e, ready) {
    const h = e.hosted;
    if (h.mine) { this.onReady(this.get(h.gid), { uid: this.myUid(), name: this.myName() }, h.rid, ready); return; }
    const id = this.netOf(h.hostUid);
    if (id) this.send(id, h.gid, ready ? 'rready' : 'runready', { rid: h.rid });
    // (optimistic: show yourself on the line straight away)
    h.lined = h.lined.filter((r) => r[0] !== this.myUid());
    if (ready) h.lined.push([this.myUid(), this.myName()]);
  }
  onReady(g, peer, raceId, ready) {
    const e = this.event(raceId);
    if (!g || !e || !e.hosted.mine || !this.has(g, peer.uid)) return;
    const h = e.hosted, was = h.lined.length;
    h.lined = h.lined.filter((r) => r[0] !== peer.uid);
    if (ready) h.lined.push([peer.uid, clip(peer.name, 20) || '?']);
    if (ready && peer.uid !== this.myUid() && h.lined.length > was) G.ui.toast(`🏆 ${peer.name} is on the line (${h.lined.length})`, 0, 'race');
    this.toMembers(g, 'rlined', { rid: raceId, lined: h.lined });
    G.phone.refresh();
  }
  // the host says go (the Start button, or the timer running out)
  hostStart(e) {
    if (!e || !e.hosted || !e.hosted.mine) return;
    const h = e.hosted, g = this.get(h.gid);
    const racers = h.lined.filter((r) => r[0] === this.myUid() ? G.races.lined && G.races.lined.key === e.key : this.netOf(r[0]));
    if (!g || !racers.length) { this.cancel(e, true, `Nobody lined up for ${e.def.name}, so it's off`); return; }
    this.toMembers(g, 'rgo', { rid: h.rid, racers });
    this.hostRace = { rid: h.rid, gid: h.gid, def: e.def, racers, res: new Map(), t: 0 };
    this.go(e, racers);
  }
  go(e, racers) {
    const me = this.myUid(), mine = racers.some((r) => r[0] === me), h = e.hosted;
    G.races.hostedGo(e, racers);
    const R = G.races.race;
    // the host had me on the line but I'm not (any more): tell everyone straight away so nobody waits on me
    if (mine && !(R && R.hosted && R.hosted.rid === h.rid)) this.raceResult({ hosted: h, humans: new Map(racers.filter((r) => r[0] !== me).map((r) => [r[0], {}])) }, null, 0, 0);
    else if (!mine) G.ui.toast(h.mine ? `🏆 ${e.def.name} is on: ${racers.map((r) => r[1]).join(', ')}` : `🏆 ${e.def.name} started without you`, 4000, 'race');
  }
  cancel(e, post = true, why) {
    const h = e.hosted, g = this.get(h.gid);
    G.races.removeEvent(e.key);
    if (!g) return;
    this.toMembers(g, 'rcancel', { rid: h.rid });
    if (post) this.say(g.id, why || `❌ ${e.def.name} is off`);
  }
  // racing: my progress (twice a second) and my result go to the other racers (and the host, who keeps score)
  raceSend(R, msg) {
    for (const uid of R.humans.keys()) { const id = this.netOf(uid); if (id) this.send(id, R.hosted.gid, msg.op, Object.assign({ rid: R.hosted.rid }, msg)); }
  }
  raceResult(R, time, pos, of) {
    const h = R.hosted, me = this.myUid();
    const msg = { rid: h.rid, time: time == null ? null : Math.round(time * 10) / 10, pos, of };
    const to = new Set(R.humans.keys());
    if (!h.mine) to.add(h.hostUid);
    for (const uid of to) { const id = this.netOf(uid); if (id) this.send(id, h.gid, 'rfin', msg); }
    if (h.mine) this.record(h.rid, me, msg.time, pos, of);
  }
  record(raceId, uid, time, pos, of) {
    const H = this.hostRace;
    if (!H || H.rid !== raceId || !H.racers.some((r) => r[0] === uid) || H.res.has(uid)) return;
    H.res.set(uid, { time, pos, of });
    if (H.res.size >= H.racers.length) this.postResults();
  }
  postResults() {
    const H = this.hostRace;
    if (!H) return;
    this.hostRace = null;
    const g = this.get(H.gid);
    if (!g) return;
    const nameOf = (uid, n) => (g.members.find((m) => m.uid === uid) || { name: n }).name;
    const rows = H.racers.map(([uid, n]) => ({ name: nameOf(uid, n), r: H.res.get(uid) }));
    const fin = rows.filter((x) => x.r && x.r.time != null).sort((a, b) => a.r.time - b.r.time);
    const dnf = rows.filter((x) => !x.r || x.r.time == null).map((x) => x.name);
    let text;
    if (rows.length === 1) text = fin.length ? `🏁 ${H.def.name}: ${fin[0].name} came ${ord(fin[0].r.pos)} of ${fin[0].r.of} against the street crew · ${fmtTime(fin[0].r.time)}` : `🏁 ${H.def.name}: ${rows[0].name} didn't finish`;
    else text = `🏁 ${H.def.name} results: ${fin.map((x, i) => `${i + 1}. ${x.name} ${fmtTime(x.r.time)}`).join(' · ')}${dnf.length ? `${fin.length ? ' · ' : ''}DNF: ${dnf.join(', ')}` : ''}`;
    this.say(g.id, text);
  }
  update(dt) {
    const H = this.hostRace;
    if (H && (H.t += dt) > RESULT_WAIT) { for (const [uid] of H.racers) if (!H.res.has(uid)) H.res.set(uid, { time: null }); this.postResults(); }
  }
}
const ord = (n) => n + (['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) ? 0 : n % 10] || 'th');
