// Room logic shared by the in-browser host (iPad can host!) and the optional Node server.
// No DOM: plain JS so `node server/server.js` can use it as-is.
import { safeName, safePic, cleanChat } from './names.js';
export const MAX_PLAYERS = 20;
export const PROTOCOL = 2;

export class RoomCore {
  // send(clientId, msg) delivers one message to one client
  constructor(send, log = () => {}) {
    this.send = send;
    this.log = log;
    this.players = new Map(); // id -> { id, name, look, garage (a slot; the map has ten garages, so slot 11 shares the first one: net.js garageNo), gangId, ready }
    this.gangs = new Map();   // gangId -> { id, name, color, leader, members: [] }
    this.invites = new Map(); // playerId -> Set(gangId)
    this.nextGang = 1;
    this.authority = null; // Ultra host that simulates traffic + police for everyone
  }

  broadcast(msg, except) { if (this.all) { this.all(msg, except); return; } for (const id of this.players.keys()) if (id !== except && this.players.get(id).ready) this.send(id, msg); }

  freeGarage() {
    const used = new Set([...this.players.values()].map((p) => p.garage));
    for (let i = 0; i < MAX_PLAYERS; i++) if (!used.has(i)) return i;
    return -1;
  }

  addClient(id) {
    // wait for "hello" before counting the player
    this.players.set(id, { id, name: 'Player', look: null, garage: -1, gangId: null, ready: false, ultra: false });
  }

  removeClient(id) {
    const p = this.players.get(id);
    if (!p) return;
    this.players.delete(id);
    this.invites.delete(id);
    if (p.gangId) this.leaveGang(p, true);
    if (p.ready) { this.broadcast({ t: 'leave', id }); this.log(`${p.name} left`); }
    if (this.authority === id) { this.authority = this.nextUltra(); this.broadcast({ t: 'authority', id: this.authority }); }
  }
  nextUltra() { for (const p of this.players.values()) if (p.ready && p.ultra) return p.id; return null; }

  // a room that's already going, carried on by another host (session.js): the same players, garages and gangs
  load(s) {
    for (const p of s.players || []) if (p && p.id && !this.players.has(p.id)) this.players.set(p.id, { id: p.id, name: safeName(p.name, 'Player'), look: p.look || null, garage: p.garage >= 0 ? p.garage : this.freeGarage(), gangId: p.gangId || null, ready: true, ultra: !!p.u, pic: safePic(p.a) });
    for (const g of s.gangs || []) { this.gangs.set(g.id, { id: g.id, name: g.name, color: g.color, leader: g.leader, members: [...g.members] }); this.nextGang = Math.max(this.nextGang, (parseInt(String(g.id).slice(1), 10) || 0) + 1); }
    for (const id in s.invites || {}) this.invites.set(id, new Set(s.invites[id]));
    this.dj = s.dj || null; this.authority = this.players.has(s.authority) ? s.authority : this.nextUltra();
  }
  sync() { const g = this.gangState(); return { t: 'sync', players: [...this.players.values()].filter((p) => p.ready).map((p) => this.publicPlayer(p)), authority: this.authority, gangs: g.gangs, invites: g.invites }; }

  publicPlayer(p) { return { id: p.id, name: p.name, look: p.look, garage: p.garage, gangId: p.gangId, u: p.ultra ? 1 : 0, a: p.pic || undefined }; }

  gangState() {
    const invites = {};
    for (const [pid, set] of this.invites) invites[pid] = [...set];
    return { t: 'gangs', gangs: [...this.gangs.values()], invites };
  }

  handle(id, msg) {
    const p = this.players.get(id);
    if (!p || !msg || typeof msg !== 'object') return;
    if (!p.ready && msg.t !== 'hello') return;
    switch (msg.t) {
      case 'hello': {
        const readyCount = [...this.players.values()].filter((x) => x.ready).length, back = p.ready; // (back: they lost us for a moment)
        if (!back) {
          const re = msg.re || {}, used = new Set([...this.players.values()].map((x) => x.garage)), want = Number.isInteger(re.g) && re.g >= 0 && re.g < MAX_PLAYERS && !used.has(re.g), garage = want ? re.g : this.freeGarage();
          if (readyCount >= MAX_PLAYERS || garage < 0) { this.send(id, { t: 'full' }); this.players.delete(id); return; }
          p.name = safeName(msg.name, 'Player ' + (readyCount + 1)); p.look = msg.look || null; p.garage = garage; p.ready = true; p.ultra = !!msg.ultra; p.pic = safePic(msg.pic);
          const g = this.gangs.get(re.gid); if (g && g.members.includes(id)) p.gangId = g.id; // (their gang is still here)
          // the first Ultra player (in browser hosting: the host) runs the shared world
          if (p.ultra && !this.authority) { this.authority = id; this.broadcast({ t: 'authority', id }, id); }
        }
        this.send(id, { t: 'welcome', id, garage: p.garage, proto: PROTOCOL, authority: this.authority, dj: this.dj || null, players: [...this.players.values()].filter((x) => x.ready && x.id !== id).map((x) => this.publicPlayer(x)) });
        this.send(id, this.gangState());
        if (back) return;
        this.broadcast({ t: 'join', p: this.publicPlayer(p) }, id);
        this.log(`${p.name} joined (garage ${p.garage + 1})`);
        break;
      }
      case 'st': msg.id = id; this.broadcast(msg, id); break;            // movement state, relayed
      case 'shot': msg.id = id; this.broadcast(msg, id); break;          // visual only
      case 'hit': {                                                       // damage goes to the victim only
        const to = this.players.get(msg.to);
        if (!to) return;
        if (p.gangId && p.gangId === to.gangId) return;                  // no friendly fire in gangs
        this.send(msg.to, { t: 'hit', from: id, dmg: Math.max(0, Math.min(+msg.dmg || 0, 300)), w: msg.w, veh: !!msg.veh });
        break;
      }
      case 'chat': {
        const text = cleanChat(String(msg.text || '').slice(0, 200));
        if (!text) return;
        const out = { t: 'chat', from: id, fromName: p.name, to: msg.to, text, link: msg.link || null };
        if (msg.to === 'all') this.broadcast(out, id);
        else if (msg.to === 'gang') { const g = this.gangs.get(p.gangId); if (g) for (const m of g.members) if (m !== id) this.send(m, out); }
        else if (typeof msg.to === 'string' && msg.to.startsWith('p:')) { const tid = msg.to.slice(2); if (this.players.has(tid)) this.send(tid, Object.assign({}, out, { to: 'p:' + id })); }
        break;
      }
      case 'gang': this.gangOp(p, msg); break;
      case 'look': p.look = msg.look || p.look; this.broadcast({ t: 'look', id, look: p.look }, id); break;      // wardrobe change
      case 'name': p.name = safeName(msg.name, p.name); this.broadcast({ t: 'name', id, name: p.name }, id); break;
      case 'dj': this.dj = /^[A-Za-z0-9_-]{11}$/.test(String(msg.vid)) ? msg.vid : null; this.broadcast({ t: 'dj', vid: this.dj, by: p.name }, id); break; // UNDR's YouTube track
      case 'ping': this.send(id, { t: 'pong', ts: msg.ts }); break;
      case 'blift': msg.from = id; this.broadcast(msg, id); break;      // a base lift started (riders on the platform go with it)
      case 'air': msg.from = id; this.broadcast(msg, id); break;        // plane races (hosting, lining up, progress, results)
      case 'emp':                                                          // the Sky Emperor: her ramp, the helm, a rocket that hit (emperor.js)
      case 'est':                                                          // raids on the bay mansions (estateraid.js)
      case 'act': case 'coop':                                             // what everyone's doing + co-op missions (coop.js)
      case 'heist': msg.from = id; msg.name = p.name; if (msg.to && this.players.has(msg.to)) this.send(msg.to, msg); else this.broadcast(msg, id); break; // heist crews (relayed to everyone)
      default: {
        // Ultra world sync and friends: route to one player, to the world authority, or to everyone
        if (!/^[a-z]{2,8}$/.test(String(msg.t))) return;
        msg.from = id;
        if (msg.to && this.players.has(msg.to)) this.send(msg.to, msg);
        else if (msg.toAuth) { if (this.authority && this.authority !== id) this.send(this.authority, msg); }
        else if (id === this.authority) this.broadcast(msg, id);
      }
    }
  }

  gangOp(p, msg) {
    switch (msg.op) {
      case 'create': {
        if (p.gangId) return;
        const gid = 'g' + this.nextGang++;
        const g = { id: gid, name: safeName(msg.name, 'Gang'), color: /^#[0-9a-f]{6}$/i.test(msg.color) ? msg.color : '#ff2fa0', leader: p.id, members: [p.id] };
        this.gangs.set(gid, g);
        p.gangId = gid;
        this.log(`${p.name} founded ${g.name}`);
        break;
      }
      case 'invite': {
        const g = this.gangs.get(p.gangId);
        const to = this.players.get(msg.to);
        if (!g || !to || to.gangId) return;
        if (!this.invites.has(to.id)) this.invites.set(to.id, new Set());
        this.invites.get(to.id).add(g.id);
        this.send(to.id, { t: 'chat', from: p.id, fromName: p.name, to: 'p:' + p.id, text: `🦈 ${p.name} invited you to join ${g.name}! Open the Gangs app to accept.`, link: null });
        break;
      }
      case 'accept': {
        const set = this.invites.get(p.id);
        const g = this.gangs.get(msg.gang);
        if (!set || !set.has(msg.gang) || !g || p.gangId) return;
        set.delete(msg.gang);
        g.members.push(p.id);
        p.gangId = g.id;
        break;
      }
      case 'decline': { const set = this.invites.get(p.id); if (set) set.delete(msg.gang); break; }
      case 'leave': this.leaveGang(p, false); break;
    }
    // everyone gets the new gang picture (+ updated player gang ids)
    this.broadcast(this.gangState());
    this.broadcast({ t: 'pgang', players: [...this.players.values()].filter((x) => x.ready).map((x) => [x.id, x.gangId]) });
  }

  leaveGang(p, silent) {
    const g = this.gangs.get(p.gangId);
    p.gangId = null;
    if (!g) return;
    g.members = g.members.filter((m) => m !== p.id);
    if (!g.members.length) this.gangs.delete(g.id);
    else if (g.leader === p.id) g.leader = g.members[0];
    if (silent) { this.broadcast(this.gangState()); this.broadcast({ t: 'pgang', players: [...this.players.values()].filter((x) => x.ready).map((x) => [x.id, x.gangId]) }); }
  }
}
