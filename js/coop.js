// What everybody on the server is up to, and jumping into it.
//  * Every player tells the others what they're doing every few seconds ('act'): the map menu's Online tab lists it.
//  * An open heist lobby lets you straight in (heists.js: 'askin').
//  * Co-op missions: whoever started the mission runs it, enemies and all. Helpers get its objective, marker and
//    timer on their own mission card, see the same enemies, send their hits back, and take half the pay at the end.
import { G, bus, dist, clamp, escapeHtml } from './game.js';
import { makeMarker } from './marker.js';
import { Character, fightField, fightApply } from './characters.js';
import { MISSIONS } from './missions.js';

export const MAX_CREW = 4;
const SHARE = 0.5, MAX_SHARE = 25000;
const STATES = ['stand', 'sit', 'bike', 'swim', 'ragdoll', 'dead'];
const GUNS = [null, 'pistol', 'smg', 'shotgun', 'rifle', 'rpg'];
const f2 = (n) => Math.round(n * 100) / 100;
const str = (s, n) => String(s === undefined || s === null ? '' : s).slice(0, n);

export class Coop {
  constructor(scene) {
    this.crew = new Map();   // I'm running a mission: helpers' id -> { name, t }
    this.lead = null;        // I'm helping: { id, name, since, mk, foes: Map }
    this.asked = null;       // { id, t }: waiting for an answer
    this.actT = 0; this.stT = 0; this.foeT = 0;
    this.list = [];          // the leader's enemies, as characters in my world
    this.mark = makeMarker(scene);
    bus.on('missionComplete', (def) => this.finish(true, def));
    bus.on('missionFailed', (def, why) => this.finish(false, def, why));
    bus.on('actChanged', () => { if (G.net) G.net.jobsChanged(); });
    bus.on('missionStart', () => { if (this.lead) this.leave(); this.actT = 0; });
    bus.on('netChanged', () => { if (!G.net.connected) { this.crew.clear(); this.drop(); this.asked = this.want = null; } this.actT = 0; this.sayT = 0; });
  }
  get open() { return G.save.data.settings.openJobs !== false; }
  setOpen(on) { G.save.data.settings.openJobs = !!on; G.save.dirty(); this.actT = 0; bus.emit('actChanged'); }
  isHelper(id) { return this.crew.has(id); }

  // ------------------------------------------------------------ what I'm doing
  now() {
    const H = G.heists, M = G.missions.active, P = G.player;
    if (H && H.host) { const s = H.lobbyState(true, G.net.myId, '', H.host.plan, H.host.w.name, H.host.members); return { k: 'lobby', n: s.title, c: H.host.members.length, m: H.lobbyMax(), o: this.open }; }
    if (H && H.member) return { k: 'busy', n: `In ${H.member.name}'s heist lobby` };
    if (H && H.job) return { k: 'busy', n: 'On a heist' };
    if (this.lead) return { k: 'busy', n: `Helping ${this.lead.name}` };
    if (M && M.step >= 0) return { k: 'mission', n: M.def.title, c: 1 + this.crew.size, m: MAX_CREW, o: this.open && !P.interior && !(G.cutscene && G.cutscene.active) };
    if (G.races && G.races.race) return { k: 'busy', n: 'Racing' };
    if (G.airRaces && G.airRaces.race) return { k: 'busy', n: 'In a plane race' };
    if (P.interior) return { k: 'free', n: 'Inside ' + (P.interior.name || 'a building') };
    return { k: 'free', n: '' };
  }

  // ------------------------------------------------------------ joining
  // why not right now
  cant() {
    if (G.heists && (G.heists.job || G.heists.host || G.heists.member)) return 'Finish your heist first';
    if (G.missions.active) return 'Finish or abandon your own mission first';
    return G.player.state !== 'alive' ? 'Get back on your feet first' : '';
  }
  // Quick Play: we've only just come onto their server, so wait until they tell us what they're doing
  soon(id) { this.want = { id, t: G.t }; }
  // from the Online tab: whatever that player has open
  join(id) {
    const r = G.net.remotes.get(id), a = r && r.act;
    if (!a || !a.o) return;
    const why = this.cant(); if (why) { G.ui.toast(why); return; }
    this.asked = { id, t: G.t };
    G.ui.toast(`Asking ${r.name} to let you in`);
    if (a.k === 'lobby') { G.heists.askedIn = { id, t: Date.now() }; G.net.send({ t: 'heist', to: id, ev: 'askin', lead: id }); } else G.net.send({ t: 'coop', to: id, ev: 'ask' });
  }
  leave() { if (!this.lead) return; G.net.send({ t: 'coop', to: this.lead.id, ev: 'bye' }); this.drop(); G.ui.toast('You left the mission'); }
  drop() {
    if (!this.lead) return;
    this.lead = null; this.list.length = 0; this.mark.visible = false;
    G.ui.card(null); G.ui.missionTimer(-1); G.minimap.clearRoute(); this.actT = 0;
  }

  onNet(m) {
    const from = m.from, r = G.net.remotes.get(from);
    if (!r) return;
    if (m.t === 'act') { r.act = { k: str(m.k, 10), n: str(m.n, 48), c: clamp(+m.c || 0, 0, 16), m: clamp(+m.m || 0, 0, 16), o: !!m.o }; bus.emit('actChanged'); return; }
    switch (m.ev) {
      // ---- the leader's side
      case 'ask': {
        const M = G.missions.active, ok = this.open && M && M.step >= 0 && this.crew.size < MAX_CREW - 1 && !G.player.interior;
        if (!ok) { G.net.send({ t: 'coop', to: from, ev: 'no' }); break; }
        const c = G.player.char;
        this.crew.set(from, { name: r.name, t: G.t });
        G.net.send({ t: 'coop', to: from, ev: 'in', at: [f2(c.x), f2(c.z), f2(c.yaw)], id: M.def.id });
        G.ui.toast(`${r.name} joined your mission`); bus.emit('sound', 'ping');
        this.stT = 0; this.actT = 0;
        break;
      }
      case 'bye': if (this.crew.delete(from)) { G.ui.toast(`${r.name} left your mission`); this.actT = 0; } break;
      case 'hit': {
        const M = G.missions.active; if (!M || !this.crew.has(from)) break;
        const c = M.spawned.find((x) => x.id === m.id);
        if (c && !c.dead) c.zone = typeof m.z === 'string' ? m.z : null;
        if (c && !c.dead) bus.emit('hitChar', c, clamp(+m.dmg || 0, 0, 300), r.char, m.w, clamp(+m.dx || 0, -1, 1), clamp(+m.dz || 0, -1, 1));
        break;
      }
      // ---- the helper's side
      case 'no': if (this.asked && this.asked.id === from) { this.asked = null; G.ui.toast(`${r.name} can't take anyone in right now`); } break;
      case 'in': {
        if (!this.asked || this.asked.id !== from || G.missions.active) break;
        this.asked = null;
        this.lead = { id: from, name: r.name, since: G.t, mk: null, foes: new Map() };
        if (G.minimap.isOpen) G.minimap.closeFull();
        if (G.phone.open) G.phone.toggle(false);
        this.moveTo(m.at, r);
        G.ui.bigText('Joined', '#ff3f9e', `Helping ${r.name}`);
        this.actT = 0;
        break;
      }
      case 'st': if (this.lead && this.lead.id === from) this.onState(m); break;
      case 'foes': if (this.lead && this.lead.id === from && Array.isArray(m.l)) this.onFoes(m.l); break;
      case 'end': {
        const L = this.lead; if (!L || L.id !== from) break;
        // half of what the mission really pays (looked up here, not taken from the message)
        const def = MISSIONS.find((x) => x.id === L.def), full = def ? def.pay : clamp(+m.pay || 0, 0, MAX_SHARE);
        const pay = G.t - L.since > 15 ? Math.round(Math.min(MAX_SHARE, full * SHARE)) : 0;
        this.drop();
        if (m.ok) { G.ui.bigText('Mission passed', '#ffd23f', pay ? `Your half: $${pay.toLocaleString('en-US')}` : `${L.name} finished it`); bus.emit('sound', 'passed'); if (pay) { G.save.addMoney(pay); G.ui.moneyPop(pay); G.save.data.stats.helped = (G.save.data.stats.helped || 0) + 1; G.save.dirty(); } }
        else G.ui.bigText('Mission failed', '#ff3b3b', str(m.why, 60) || `${L.name} didn't make it`);
        break;
      }
    }
  }
  // helpers turn up next to the leader, not on the other side of the city
  moveTo(at, r) {
    const P = G.player, c = P.char;
    if (!Array.isArray(at) || !at.every((n) => Number.isFinite(n))) return;
    if (!P.interior && dist(c.x, c.z, at[0], at[1]) < 90) return;
    if (G.ride && G.ride.active) G.ride.drop();
    if (c.vehicle) P.exitVehicle(false);
    if (G.homes && G.homes.at) G.homes.leaveAll();
    if (G.garage && G.garage.interior) G.garage.close();
    if (G.bases && G.bases.exitQuiet) G.bases.exitQuiet();
    P.interior = null; P.activity = null;
    G.ui.fade();
    const x = at[0] - Math.sin(at[2]) * 2.2, z = at[1] - Math.cos(at[2]) * 2.2; // right behind them
    P.spawnAt(x, z, at[2]);
  }
  onState(m) {
    const L = this.lead, mk = Array.isArray(m.mk) && m.mk.every((n) => Number.isFinite(n)) ? m.mk : null;
    L.def = str(m.id, 40);
    G.ui.card({ kick: `Helping ${L.name}`, title: str(m.title, 60), text: str(m.text, 160), step: clamp(m.step | 0, 0, 30), of: clamp(m.of | 0, 0, 30), foot: '<button>Leave the mission</button>', onFoot: () => this.leave() });
    G.ui.missionTimer(Number.isFinite(m.tm) ? m.tm : -1);
    const o = L.mk;
    if (mk && (!o || dist(o[0], o[1], mk[0], mk[1]) > 6)) G.minimap.setRoute(mk[0], mk[1], str(m.lb, 40) || 'Mission');
    else if (!mk && o) G.minimap.clearRoute();
    L.mk = mk;
    this.mark.visible = !!(mk && m.ring);
    if (this.mark.visible) { this.mark.position.set(mk[0], Math.max(0, G.map.groundY(mk[0], mk[1])) + 0.05, mk[1]); this.mark.scale.set(m.ring, 1, m.ring); }
  }
  onFoes(l) {
    const F = this.lead.foes, seen = new Set();
    for (const e of l.slice(0, 24)) {
      const [id, model, x, y, z, yaw, st, walk, run, aim, gun, hostile, fg] = e;
      if (![x, y, z, yaw].every(Number.isFinite)) continue;
      seen.add(id);
      let c = F.get(id);
      if (!c) {
        try { c = new Character(str(model, 20), x, z, yaw); } catch (er) { continue; }
        c.npcProxy = true; c.coopFoe = true; c.proxyId = id; c.y = y; F.set(id, c);
      }
      c.hostile = !!hostile; c.dead = st === 5; c.tgt = { x, y, z, yaw };
      const p = c.pose; p.state = STATES[st] || 'stand'; p.walk = walk; p.run = run; p.aim = !!aim; c.weapon = GUNS[gun] || null; fightApply(p, fg);
      const down = c.dead || p.state === 'ragdoll';
      if (down && !c.rag && G.ragdolls) { c.vx = (x - c.x) * 6; c.vz = (z - c.z) * 6; G.ragdolls.start(c, [0, 1.2, 0], 'upper'); } else if (!down && c.rag) { p.getRate = 0.6; G.ragdolls.stop(c, true); }
    }
    for (const id of [...F.keys()]) if (!seen.has(id)) F.delete(id);
    this.list = [...F.values()];
  }
  // I hit one of the leader's enemies
  hitFoe(c, dmg, w, dx, dz) { if (this.lead) G.net.send({ t: 'coop', to: this.lead.id, ev: 'hit', id: c.proxyId, dmg: Math.round(dmg), w, dx: f2(dx || 0), dz: f2(dz || 0), z: c.zone || undefined }); }
  // mission enemies go for whoever is closest, helpers included
  targetFor(c) {
    const P = G.player; let best = P.state === 'alive' ? P.char : null, bd = best ? dist(best.x, best.z, c.x, c.z) : 1e9;
    for (const id of this.crew.keys()) {
      const r = G.net.remotes.get(id); if (!r || r.char.dead || r.char.hidden || r.char.health <= 0) continue;
      const d = dist(r.char.x, r.char.z, c.x, c.z); if (d < bd) { bd = d; best = r.char; }
    }
    return best;
  }

  finish(ok, def, why) {
    for (const id of this.crew.keys()) G.net.send({ t: 'coop', to: id, ev: 'end', ok: ok ? 1 : 0, pay: def && Number.isFinite(def.pay) ? def.pay : 0, why: str(why, 60) });
    this.crew.clear(); this.actT = 0;
  }

  update(dt) {
    if (!G.net.connected) return;
    // told to the others when it changes (checked once a second), and every 6 s for whoever just joined
    this.actT -= dt; this.sayT = (this.sayT || 0) - dt;
    if (this.actT <= 0) {
      this.actT = 1;
      const a = this.now(), k = JSON.stringify(a), changed = k !== this._mine;
      if (changed || this.sayT <= 0) { this._mine = k; this.sayT = 6; G.net.send({ t: 'act', k: a.k, n: a.n, c: a.c || 0, m: a.m || 0, o: a.o ? 1 : 0 }); }
      if (changed) bus.emit('actChanged');
    }
    if (this.want) {
      const r = G.net.remotes.get(this.want.id), late = G.t - this.want.t;
      if (r && r.act && r.act.o) { this.want = null; this.join(r.id); } else if (late > 12 || (late > 3 && r && r.act && !r.act.o)) { this.want = null; G.ui.toast(r ? `${r.name} just closed that one. You're on their server now` : 'They just left. You\'re on the server now'); }
    }
    if (this.asked && G.t - this.asked.t > 8) { this.asked = null; G.ui.toast('No answer. Try again in a moment'); }
    for (const id of [...this.crew.keys()]) if (!G.net.remotes.has(id)) { this.crew.delete(id); this.actT = 0; }
    // ---- leading: the card at 2 Hz, enemies at 8 Hz
    const M = G.missions.active;
    if (this.crew.size && M) {
      this.stT -= dt; this.foeT -= dt;
      const ids = [...this.crew.keys()];
      if (this.stT <= 0) {
        this.stT = 0.5;
        const mk = M.loc && Number.isFinite(M.loc.x) ? [f2(M.loc.x), f2(M.loc.z)] : null;
        const msg = { t: 'coop', ev: 'st', id: M.def.id, title: M.def.title, text: G.ui._obj || '', step: Math.max(0, M.step), of: M.def.steps.length, tm: M.timer > 0 ? Math.ceil(M.timer) : -1, mk, lb: (M.loc && M.loc.label) || '', ring: G.missions.marker.visible ? G.missions.markerR : 0 };
        for (const to of ids) G.net.send(Object.assign({ to }, msg));
      }
      if (this.foeT <= 0) {
        this.foeT = 0.125;
        const l = [];
        for (const c of M.spawned) {
          if (c.hidden || !Number.isFinite(c.x) || l.length >= 24 || (c.dead && G.t - (c._deadT = c._deadT || G.t) > 12)) continue;
          const p = c.pose;
          l.push([c.id, c.model, f2(c.x), f2(c.y), f2(c.z), f2(c.yaw), c.dead ? 5 : Math.max(0, STATES.indexOf(p.state)), f2(p.walk), f2(p.run), p.aim ? 1 : 0, Math.max(0, GUNS.indexOf(c.weapon || null)), c.hostile ? 1 : 0, fightField(p)]);
        }
        if (l.length || this._hadFoes) for (const to of ids) G.net.send({ t: 'coop', to, ev: 'foes', l });
        this._hadFoes = l.length > 0;
      }
    }
    // ---- helping
    if (this.lead) {
      if (!G.net.remotes.has(this.lead.id)) { const n = this.lead.name; this.drop(); G.ui.toast(`${n} left the server`); return; }
      const k = 1 - Math.exp(-10 * dt);
      for (const c of this.list) {
        const t = c.tgt; if (!t || c.rag) continue;
        const far = Math.abs(t.x - c.x) + Math.abs(t.z - c.z) > 12 ? 1 : k;
        c.x += (t.x - c.x) * far; c.y += (t.y - c.y) * k; c.z += (t.z - c.z) * far;
        let d = (t.yaw - c.yaw) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; c.yaw += d * k;
        c.vx = (t.x - c.x) * 10; c.vz = (t.z - c.z) * 10; c.animate(dt);
      }
      if (this.mark.visible) { const s = 1 + Math.sin(G.t * 4) * 0.08; this.mark.scale.y = s; }
    }
  }
}
export const actText = (r) => { const a = r.act; return a ? escapeHtml(a.n) : ''; };
