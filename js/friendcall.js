// FaceTime with the people on your server. You ring them, they pick up, and you see each other: dressed as you are, walking
// when you walk, driving when you drive (livecall.js). There's no chat in here, only things to do: wave, dance, ask them
// over, ask to come over, show them where you are, take them into your gang.
import { G, bus, clamp, dist, escapeHtml } from './game.js';
import { PI } from './phoneui.js';
import { ico } from './icons.js';

const FT = () => G.facetime, num = (a) => Array.isArray(a) && a.length >= 2 && a.every((n) => Number.isFinite(n));
export class FriendCalls {
  constructor() { this.ask = null; this.cool = 0; }
  peer(id) { return G.net && G.net.connected ? G.net.remotes.get(id) : null; }
  send(op, x) { const c = FT().active; if (c && c.peer) G.net.send(Object.assign({ t: 'call', op, to: c.peer }, x)); }
  mk(id, r, out) { return { id: 'p:' + id, peer: id, name: r.name, color: r.gangColor || '#b13a8e', lines: [], idx: 0, chars: 0, t: 0, phase: 'ringing', ringT: 0, mouth: 0, blink: 2, out, live: true }; }
  busy() { return !!(FT().active || G.cutscene.active || G.player.state !== 'alive' || G.guides.on || G.heistScreen.mode || (G.heists.lobby && G.heists.lobby.open)); }
  call(id) {
    const r = this.peer(id); if (!r) { G.ui.toast('They left the server'); return; }
    if (FT().active) { G.ui.toast("You're already on a call"); return; } if (this.busy()) return;
    this.ask = null; FT().start(this.mk(id, r, true)); this.send('ring');
  }
  onNet(m) {
    const r = this.peer(m.from), c = FT().active, mine = c && c.peer === m.from; if (!r) return;
    if (m.op === 'ring') {
      if (G.social && G.social.muted(m.from)) return; // (it just keeps ringing for them)
      if (mine && c.out && c.phase === 'ringing') { G.net.send({ t: 'call', op: 'ok', to: m.from }); this.connect(); return; } // you called each other
      if (this.busy()) { G.net.send({ t: 'call', op: 'busy', to: m.from }); G.ui.toast(`${r.name} tried to call you`); return; }
      this.ask = null; FT().start(this.mk(m.from, r, false)); return;
    }
    if (!mine) return;
    if (m.op === 'ok') { if (c.phase === 'ringing' && c.out) this.connect(); }
    else if (m.op === 'no' || m.op === 'busy') { G.ui.toast(m.op === 'busy' ? `${r.name} is busy right now` : `${r.name} didn't pick up`); FT().finish(false); }
    else if (m.op === 'end') { G.ui.toast(c.phase === 'talking' ? `${r.name} hung up` : `Missed call from ${r.name}`); FT().finish(true); }
    else if (m.op === 'act' && c.phase === 'talking') this.got(m, r);
  }
  connect() { const c = FT().active; if (!c) return; c.phase = 'talking'; c.t = 0; FT().goLive(c); G.phone.render(); }
  got(m, r) {
    if (['wave', 'dance', 'cheer'].includes(m.k)) FT().live.react(false, m.k);
    else if (m.k === 'come' && num(m.at) || m.k === 'go') { this.ask = { k: m.k, at: m.at }; bus.emit('sound', 'ping'); G.phone.render(); }
    else if (m.k === 'spot' && num(m.at)) { G.minimap.setRoute(m.at[0], m.at[1], r.name); G.ui.toast(`${r.name} is on your map`); }
    else if (m.k === 'yes') { if (m.q === 'go' && num(m.at) && this.asked === 'go') this.travel(m.at, r.name); else if (m.q === 'come') G.ui.toast(`${r.name} is on the way`); this.asked = null; }
    else if (m.k === 'no') { G.ui.toast(`${r.name}: maybe later`); this.asked = null; }
  }
  here() { const c = G.player.char; return [Math.round(c.x * 10) / 10, Math.round(c.z * 10) / 10, Math.round(c.yaw * 100) / 100]; }
  outside() { const P = G.player, c = P.char; return !P.interior && !(G.homes && G.homes.at) && Math.abs(c.x) < 6000 && Math.abs(c.z) < 6000; }
  tied() { return G.heists.job || G.missions.active || (G.races && G.races.active) || (G.airRaces && G.airRaces.active) || (G.coop && G.coop.lead) ? 'Finish what you are doing first' : G.police.stars ? 'Lose the police first' : ''; }
  travel(at, who) { const c = G.player.char, w = this.tied(); if (w) { G.ui.toast(w); return false; } if (!G.player.interior && dist(c.x, c.z, at[0], at[1]) < 90) { G.minimap.setRoute(at[0], at[1], who); G.ui.toast(`${who} is right around the corner`); return true; } G.coop.moveTo([at[0], at[1], Number.isFinite(at[2]) ? at[2] : 0], this.peer(FT().active && FT().active.peer)); return true; }
  // your side of it
  act(k) {
    const c = FT().active, r = c && this.peer(c.peer); if (!r || c.phase !== 'talking') return; bus.emit('sound', 'ui');
    if (k === 'yes' || k === 'no') {
      const a = this.ask; this.ask = null; if (!a) return; let ok = k === 'yes';
      if (ok && a.k === 'go' && !this.outside()) { G.ui.toast('Step outside first'); ok = false; }
      if (ok && a.k === 'come') ok = this.travel(a.at, r.name);
      this.send('act', { k: ok ? 'yes' : 'no', q: a.k, at: this.here() }); G.phone.render(); return;
    }
    if (['wave', 'dance', 'cheer'].includes(k)) { if (G.t < this.cool) return; this.cool = G.t + 1.2; FT().live.react(true, k); this.send('act', { k }); return; }
    if (k === 'gang') {
      const g = G.net.myGang(); if (!g) { G.ui.toast('Start a gang first: the Gangs app'); return; } if (r.gangId) { G.ui.toast(r.gangId === g.id ? `${r.name} is in your gang` : `${r.name} already has a gang`); return; }
      G.net.gangInvite(c.peer); G.ui.toast(`Invited ${r.name} to ${g.name}`); return;
    }
    if ((k === 'come' || k === 'spot') && !this.outside()) { G.ui.toast('Step outside first'); return; }
    if (k === 'go') { const w = this.tied(); if (w) { G.ui.toast(w); return; } }
    if (G.t < this.cool) return; this.cool = G.t + 3; if (k !== 'spot') this.asked = k;
    this.send('act', { k, at: this.here() }); G.ui.toast(k === 'come' ? `Asked ${r.name} to come over` : k === 'go' ? `Asked ${r.name} if you can come` : `${r.name} can see where you are`);
  }
  html(c) {
    const B = (k, ic, l) => `<button data-a="fact" data-v="${k}">${ic}<span>${l}</span></button>`, n = escapeHtml(c.name.split(' ')[0]);
    if (this.ask) return `<div class="ftask"><p>${this.ask.k === 'come' ? `<b>${n}</b> asks you to come over` : `<b>${n}</b> wants to come to you`}</p><button class="ok" data-a="fact" data-v="yes">${this.ask.k === 'come' ? 'Go there' : 'Sure'}</button><button data-a="fact" data-v="no">Not now</button></div>`;
    return `<div class="ftact">${B('wave', ico('hand'), 'Wave')}${B('dance', PI.music, 'Dance')}${B('cheer', ico('star'), 'Cheer')}${B('come', PI.person, 'Come here')}${B('go', PI.route, 'Go there')}${B('spot', PI.pin || ico('pin'), 'Show spot')}${B('gang', PI.people, 'Gang')}</div>`;
  }
  update(dt, c) {
    const r = this.peer(c.peer); if (!r) { G.ui.toast(`${c.name} left the server`); FT().finish(false); return; }
    if (c.phase === 'ringing') { c.ringT += dt; if (Math.floor(c.ringT * 1.2) !== Math.floor((c.ringT - dt) * 1.2)) bus.emit('sound', 'ring'); if (c.ringT > 20) { this.send('end'); if (c.out) G.ui.toast(`${c.name} didn't pick up`); FT().finish(false); } return; }
    c.t += dt; FT().live.step(dt, c); void clamp;
  }
}
