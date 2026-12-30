// Interactions with the people you play with. Tap "Hands free" twice while you're online: the toolbar moves up and the menu
// comes in under it. Pick who (whoever is closest first), then what: a high five, a dap, a hug (both of you have to want
// it), a wave, or something that lives in the phone: a gang invite, money, a message.
import * as THREE from './three.js';
import { G, bus, clamp, escapeHtml } from './game.js';
import { ico } from './icons.js';
import { PI, face } from './phoneui.js';

const E = escapeHtml, NEAR = 9, ASK_T = 12;
const ease = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); }, span = (t, a, b) => ease((t - a) / (b - a)), mix = (a, b, k) => a + (b - a) * k;
const P1 = (d, w = 1.9) => `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d.split('|').map((p) => `<path d="${p}"/>`).join('')}</svg>`;
const ART = {
  high5: P1('M8.6 13.4V7.2a1.3 1.3 0 0 1 2.6 0v4.4|M11.200 11V5.600a1.300 1.300 0 0 1 2.600 0V11|M13.800 11.200V6.800a1.300 1.300 0 0 1 2.600 0v6.600c0 4-1.800 7-5.200 7-2.600 0-3.800-1.200-5-3.400l-1.900-3.300a1.300 1.300 0 0 1 2.200-1.300l2.100 2.400|M4 7.600 2.600 6.400|M6 4.600 5.400 2.800|M19 4.600l.8-1.700|M20.400 8l1.600-.8'),
  dap: P1('M2.600 8.400l4.200-1.800 5 2.400|M21.400 8.400l-4.200-1.800-3.800 1.400-3.400 3.200c1.200 1.500 3 1.500 4.400.4l1.400-.8 4 3.600a1.400 1.400 0 0 1-1.900 2l-.6-.5|M2.600 14.600l3 .4 4.600 3.800a1.400 1.400 0 0 0 1.900-.2|M12.100 18.600l.9.600a1.400 1.400 0 0 0 1.900-1.900|M14.900 17.300l.8.600a1.400 1.400 0 0 0 1.800-2.100'),
  bump: P1('M2 9.200h3.400l1-1.200h2.800a1.500 1.500 0 0 1 1.500 1.500v5.200a1.500 1.500 0 0 1-1.500 1.500H6.600L5.400 15H2|M22 9.200h-3.400l-1-1.200h-2.800a1.500 1.500 0 0 0-1.500 1.500v5.200a1.500 1.500 0 0 0 1.500 1.500h2.600l1.200-1.200H22|M12 5.400V2.800|M8.800 5.800 7.600 4|M15.200 5.800 16.400 4'),
  hug: P1('M8.200 6.800a2.300 2.300 0 1 0-4.600 0 2.300 2.300 0 0 0 4.600 0z|M20.400 6.800a2.300 2.300 0 1 0-4.600 0 2.300 2.300 0 0 0 4.600 0z|M3.400 20.400v-6a3 3 0 0 1 3-3h1.200l4.400 2.400 4.400-2.400h1.200a3 3 0 0 1 3 3v6|M7.600 14.400l4.400 2.400 4.400-2.400'),
  mute: P1('M4 9.6v4.800h3.200l4.400 3.800V5.800L7.200 9.600H4z|M15.400 9.600l4.800 4.800|M20.200 9.600l-4.800 4.800'),
  wave: P1('M8.600 13.400V7.200a1.300 1.300 0 0 1 2.600 0v4.400|M11.200 11V5.600a1.300 1.300 0 0 1 2.600 0V11|M13.800 11.200V6.800a1.300 1.300 0 0 1 2.600 0v6.600c0 4-1.800 7-5.200 7-2.600 0-3.800-1.200-5-3.400l-1.900-3.300a1.300 1.300 0 0 1 2.200-1.300l2.100 2.400|M18.600 3.400c1.300.9 2.200 2.300 2.400 4|M3 10.400C2.800 8.500 3.400 6.700 4.600 5.400'),
};
// what the two of you do: sep = how far apart you stand, hit = when the hands meet
export const EMOTES = {
  high5: { name: 'High five', ask: 'wants a high five', sep: 0.9, dur: 1.7, hit: 0.62, snd: 'clap' },
  dap: { name: 'Dap up', ask: 'wants to dap you up', sep: 0.92, dur: 2.7, hit: 0.55, snd: 'clap' },
  bump: { name: 'Fist bump', ask: 'wants a fist bump', sep: 1.12, dur: 1.6, hit: 0.6, snd: 'punch' },
  hug: { name: 'Hug', ask: 'wants a hug', sep: 0.62, dur: 2.6, hit: 0.7, snd: 'ui' },
};
export const EMOTE_IDS = Object.keys(EMOTES);
const APPROACH = 0.55; // seconds to step into place first

// the pose, `t` seconds into it (counted from standing in place). Each hand goes to a point worked out from where you stand,
// and the two of you stand mirrored, so the hands meet by themselves
const V = () => new THREE.Vector4();
export function emotePose(c, id, t) {
  const P = c.pose, D = EMOTES[id]; if (!D) return;
  const I = P.ik || (P.ik = { f: -1, hL: V(), hR: V(), fL: V(), fR: V(), lean: 0, twist: 0, roll: 0 });
  I.f = G.frame; I.hL.w = I.hR.w = I.fL.w = I.fR.w = 0; I.lean = I.twist = I.roll = 0; I.stand = true;
  I.turn = I.side = 0;
  if (t < 0) return;
  const s = Math.sin(c.yaw), k = Math.cos(c.yaw), H = D.sep / 2, T = D.hit;
  // f metres in front of you, r to your right, h up
  const put = (v, f, r, h, w) => v.set(c.x + s * f - k * r, c.y + h, c.z + k * f + s * r, clamp(w, 0, 1));
  const out = 1 - span(t, D.dur - 0.45, D.dur - 0.05);
  if (id === 'high5') {
    const up = span(t, 0, 0.36), hit = span(t, 0.4, T), back = span(t, T + 0.04, T + 0.26);
    const f = mix(mix(-0.05, H, hit), H - 0.2, back), h = mix(mix(1.2, 1.92, up), 1.74, hit) + back * 0.12;
    put(I.hR, f, mix(0.42, 0, hit) + back * 0.14, h, up * out); I.lean = 0.1 * hit * (1 - back); I.turn = (0.22 * up - 0.42 * hit + 0.2 * back) * out; P.rootY = 0.03 * Math.sin(hit * Math.PI);
  } else if (id === 'bump') {
    const go = span(t, 0.1, T), back = span(t, T + 0.26, T + 0.62);
    put(I.hR, mix(mix(0.12, H, go), 0.34, back), mix(mix(0.26, 0, go), 0.46, back), mix(mix(1.05, 1.24, go), 1.62, back), span(t, 0, 0.24) * out); I.turn = -0.22 * go * (1 - back) * out; I.lean = 0.05 * go;
  } else if (id === 'dap') {
    // palms slide past each other low down, clasp up high, pull in shoulder to shoulder with a pat on the back, and out again
    const slap = span(t, 0.2, T), clasp = span(t, 0.72, 0.98), pull = span(t, 1.05, 1.36) * (1 - span(t, 2.0, 2.3)), pat = span(t, 1.18, 1.4) * (1 - span(t, 2.0, 2.24));
    const slide = Math.sin(clamp((t - T) / 0.36, 0, 1) * Math.PI);
    put(I.hR, H - slide * 0.12, mix(0.2, 0, slap) - slide * 0.04, mix(mix(0.92, 1.04, slap), 1.3, clasp) + slide * 0.03, span(t, 0, 0.26) * out);
    if (pat > 0) put(I.hL, D.sep - 0.3 - pull * 0.16, -0.24, 1.3 + Math.abs(Math.sin(t * 9)) * 0.05 * pat, pat);
    P.rootX = s * pull * 0.17 - k * pull * -0.09; P.rootZ = k * pull * 0.17 + s * pull * -0.09; I.lean = 0.12 * pull + 0.05 * slap * out; I.turn = -0.2 * pull;
  } else if (id === 'hug') {
    const o = span(t, 0, 0.42), w = span(t, 0.4, 0.85) * out, rub = Math.sin(t * 5) * 0.05 * w;
    put(I.hR, mix(0.34, D.sep + 0.02, w), mix(0.5, 0.06, w), mix(1.25, 1.36, w) + rub, o * out); put(I.hL, mix(0.34, D.sep - 0.02, w), mix(-0.5, -0.1, w), mix(1.2, 1.1, w) - rub, o * out);
    P.rootX = s * 0.1 * w; P.rootZ = k * 0.1 * w; I.lean = 0.09 * w; I.side = Math.sin(t * 2.2) * 0.03 * w;
  }
}
const ease01 = (a) => ease(clamp(a, 0, 1));

export class Social {
  constructor() {
    this.open = false; this.who = null; this.sent = null; this.ask = null; this.tapT = -9; this.tick = 0; this.act = null;
    const hud = document.getElementById('hud');
    this.el = document.createElement('div'); this.el.id = 'social'; hud.appendChild(this.el);
    this.askEl = document.createElement('div'); this.askEl.id = 'askbox'; hud.appendChild(this.askEl);
    const stop = (e) => e.stopPropagation();
    for (const el of [this.el, this.askEl]) {
      el.addEventListener('click', (e) => { const b = e.target.closest('[data-s]'); if (b) this.tap(b.dataset.s); });
      el.addEventListener('touchstart', stop, { passive: true });
    }
    bus.on('padChanged', () => { if (this.ask) this.drawAsk(); });
    bus.on('netChanged', () => { if (!this.online) { this.close(); this.ask = this.sent = null; this.drawAsk(); } });
  }
  get online() { return !!(G.net && G.net.connected); }

  // ------------------------------------------------------------ the menu
  // "Hands free" was picked: the second time in a row opens (or closes) this. True if it did
  hands() {
    const n = performance.now(), dbl = n - this.tapT < 420; this.tapT = dbl ? -9999 : n;
    if (!dbl || !this.online) return false;
    if (this.open) this.close(); else this.show();
    return true;
  }
  show() {
    if (this.open || !this.online || (G.player && (G.player.limited || G.player.state !== 'alive'))) return;
    this.open = true; this.who = null; this.pickNear();
    document.body.classList.add('social'); bus.emit('sound', 'ui'); this.key = ''; this.draw();
  }
  close() { if (!this.open) return; this.open = false; document.body.classList.remove('social'); bus.emit('sound', 'ui'); }
  people() {
    const c = G.player.char;
    return G.net.remoteList().map((p) => ({ ...p, d: p.char.hidden ? 9999 : Math.hypot(p.char.x - c.x, p.char.z - c.z) })).sort((a, b) => a.d - b.d);
  }
  pickNear() { const L = this.people(); this.who = L.length ? L[0].id : null; }
  cycle(dir) { const L = this.people(); if (L.length < 2) return; const i = L.findIndex((p) => p.id === this.who); this.who = L[(i + dir + L.length) % L.length].id; bus.emit('sound', 'ui'); this.key = ''; this.draw(); }
  get target() { return this.people().find((p) => p.id === this.who) || null; }
  uidOf(id) { const p = G.groups && G.groups.peers.get(id); return p ? p.uid : id; }
  // people you don't want to hear from: no messages, no requests, whichever server you meet them on
  muted(id) { const m = G.save.data.muted; return !!(m && m[this.uidOf(id)]); }
  mute(id) { const d = G.save.data, u = this.uidOf(id), n = G.net.nameOf(id); d.muted = d.muted || {}; if (d.muted[u]) { delete d.muted[u]; G.ui.toast(`You can hear from ${n} again`); } else { d.muted[u] = n; if (this.ask && this.ask.from === id) this.answer(false); G.ui.toast(`${n} is muted: no messages or requests from them`); } G.save.dirty(); }
  items(t) {
    const near = t && t.d < NEAR && !G.player.char.vehicle, gang = G.net.myGang(), taken = t && t.gangId, chat = !(G.cg && G.cg.noChat);
    return [
      ...EMOTE_IDS.map((k) => ({ k, name: EMOTES[k].name, art: ART[k], off: !near })),
      { k: 'wave', name: 'Wave', art: ART.wave, off: !!G.player.char.vehicle, gap: true }, { k: 'dance', name: 'Dance', art: PI.music, off: !!G.player.char.vehicle },
      { k: 'call', name: 'FaceTime', art: PI.video, off: !t, gap: true },
      { k: 'gang', name: gang && taken && gang.id === t.gangId ? 'In your gang' : 'Gang invite', art: ico('people'), off: !t || !!taken }, { k: 'cash', name: 'QuickBuck', art: ico('cash'), off: !t },
      chat && { k: 'msg', name: 'Message', art: ico('chat'), off: !t }, { k: 'mute', name: t && this.muted(t.id) ? 'Unmute' : 'Mute', art: ART.mute, off: !t },
    ].filter(Boolean);
  }
  draw() {
    if (!this.open) return;
    const L = this.people(); if (!L.some((p) => p.id === this.who)) this.who = L.length ? L[0].id : null;
    const t = this.target, items = this.items(t), busy = this.sent && this.sent.to === (t && t.id);
    const say = !t ? 'Nobody else is here yet' : busy ? `Asking for a ${EMOTES[this.sent.k].name.toLowerCase()}…` : t.d < NEAR ? 'Right next to you' : t.d > 9000 ? 'Somewhere inside' : `${Math.round(t.d)} m away. Get closer to high five`;
    const key = [t && t.id, t && t.name, L.length, say, items.map((i) => i.k + i.off + i.name).join()].join('|');
    if (key === this.key) return; this.key = key;
    this.el.innerHTML = `<div class="so-w">${L.length > 1 ? `<button data-s="prev" aria-label="Previous player">${PI.back}</button>` : ''}${t ? face({ name: t.name, pic: t.pic || G.net.picOf(t.id), color: t.gangColor || '#b13a8e' }) : ''}<span><b>${t ? E(t.name) : 'Interactions'}</b><small>${E(say)}</small></span>${L.length > 1 ? `<button data-s="next" aria-label="Next player">${PI.go}</button>` : ''}<button class="so-x" data-s="x" aria-label="Close"${G.isTouch ? '' : ' title="Esc"'}>${PI.x}</button></div>
      <div class="so-g">${items.map((it, i) => `<button data-s="${it.k}" class="${it.off ? 'off' : ''}${it.gap ? ' gap' : ''}"${it.off ? ' aria-disabled="true"' : ''}><kbd>${(i + 1) % 10}</kbd>${it.art}<span>${it.name}</span></button>`).join('')}</div>`;
  }
  // a number key while it's open
  digit(n) { const it = this.items(this.target)[n]; if (it) this.tap(it.k); }
  tap(k) {
    if (k === 'yes' || k === 'no') return this.answer(k === 'yes');
    if (k === 'x') return this.close();
    if (k === 'prev' || k === 'next') return this.cycle(k === 'next' ? 1 : -1);
    const t = this.target, it = this.items(t).find((x) => x.k === k), P = G.phone;
    if (!it) return;
    if (it.off) { G.ui.toast(k in EMOTES ? (G.player.char.vehicle ? 'Get out first' : t ? `Get closer to ${t.name}` : 'Nobody else is here yet') : k === 'gang' && t ? `${t.name} already has a gang` : 'Nobody else is here yet', 1800); return; }
    bus.emit('sound', 'ui');
    if (k in EMOTES) return this.request(t, k);
    if (k === 'mute') { this.mute(t.id); this.key = ''; return this.draw(); }
    this.close();
    if (k === 'wave') return void (G.player.activity = { type: 'wave', t: 0, dur: 2.2, label: 'Waving' });
    if (k === 'dance') return void (G.player.activity = { type: 'dance', t: 0, dur: 12, style: Math.floor(Math.random() * 4), label: 'Dancing' });
    if (k === 'call') { G.facetime.friends.call(t.id); return; }
    if (k === 'gang') { P.gfocus = t.id; P.openAt('gangs', '.gf'); }
    else if (k === 'cash') { P.qbTo = t.id; P.openAt('stats', '#qbamt'); }
    else if (k === 'msg') { P.ensureThread('p:' + t.id, t.name, '👤', t.gangColor || '#555'); P.thread = 'p:' + t.id; P.openAt('thread'); }
  }

  // ------------------------------------------------------------ asking, and being asked
  request(t, k) {
    if (this.act || this.sent) { if (this.sent) G.ui.toast(`Still waiting for ${this.sent.name}`, 1600); return; }
    this.sent = { to: t.id, name: t.name, k, t: ASK_T + 1 };
    G.net.send({ t: 'emote', op: 'ask', to: t.id, k });
    this.key = ''; this.draw();
  }
  onNet(m) {
    const r = G.net.remotes.get(m.from); if (!r || !EMOTES[m.k]) return;
    const c = G.player.char, d = Math.hypot(r.char.x - c.x, r.char.z - c.z);
    if (m.op === 'ask') {
      if (this.muted(m.from)) return; // (they just never hear back)
      if (this.ask || this.act || c.vehicle || G.player.state !== 'alive' || d > NEAR * 1.6 || (G.cutscene && G.cutscene.active)) { G.net.send({ t: 'emote', op: 'no', to: m.from, k: m.k, busy: 1 }); return; }
      this.ask = { from: m.from, name: r.name, k: m.k, t: ASK_T }; bus.emit('sound', 'ping'); this.drawAsk();
    } else if (m.op === 'off') { if (this.ask && this.ask.from === m.from) { this.ask = null; this.drawAsk(); } }
    else if (!this.sent || this.sent.to !== m.from || this.sent.k !== m.k) return;
    else if (m.op === 'no') { this.sent = null; this.key = ''; this.draw(); G.ui.toast(m.busy ? `${r.name} is busy right now` : `${r.name}: maybe later`, 2200); }
    else if (m.op === 'yes' && Array.isArray(m.at)) {
      this.sent = null; const [x, z, a] = m.at.map(Number);
      if (isFinite(x + z + a) && Math.hypot(x - c.x, z - c.z) < NEAR * 2) this.start(m.k, x, z, a, 0.08); // (they started a moment ago)
      this.close();
    }
  }
  answer(yes) {
    const a = this.ask; if (!a) return; this.ask = null; this.drawAsk();
    const r = G.net.remotes.get(a.from), c = G.player.char; if (!r) return;
    const d = Math.hypot(r.char.x - c.x, r.char.z - c.z), can = yes && d < NEAR * 1.6 && !c.vehicle && G.player.state === 'alive' && Math.abs(r.char.y - c.y) < 1.2;
    if (!can) { G.net.send({ t: 'emote', op: 'no', to: a.from, k: a.k, busy: yes ? 1 : 0 }); if (yes) G.ui.toast(`${a.name} is too far away`, 2000); return; }
    // the middle between the two of you, and which way they stand
    const x = (r.char.x + c.x) / 2, z = (r.char.z + c.z) / 2, th = d > 0.05 ? Math.atan2(c.x - r.char.x, c.z - r.char.z) : r.char.yaw;
    const f = (n) => Math.round(n * 1000) / 1000;
    G.net.send({ t: 'emote', op: 'yes', to: a.from, k: a.k, at: [f(x), f(z), f(th)] });
    this.start(a.k, x, z, th + Math.PI, 0); this.close();
  }
  // stand half the distance back from the middle, looking at it
  start(k, x, z, yaw, late) {
    const P = G.player, c = P.char, H = EMOTES[k].sep / 2;
    this.act = { k, t: late, x0: c.x, z0: c.z, y0: c.yaw, x: x - Math.sin(yaw) * H, z: z - Math.cos(yaw) * H, yaw, hit: false };
    P.activity = { type: 'emote', t: 0, dur: APPROACH + EMOTES[k].dur, label: EMOTES[k].name };
  }
  drawAsk() {
    const a = this.ask; this.askEl.classList.toggle('on', !!a); if (!a) return;
    this.askEl.innerHTML = `<span>${ART[a.k]}</span><p><b>${E(a.name)}</b> ${EMOTES[a.k].ask}</p><button data-s="yes"><kbd>${G.pad.on ? G.pad.chip('up') : 'Y'}</kbd>Sure</button><button class="q" data-s="no"><kbd>${G.pad.on ? G.pad.chip('down') : 'N'}</kbd>No thanks</button><i style="animation-duration:${ASK_T}s"></i>`;
  }

  // ------------------------------------------------------------ every frame
  update(dt) {
    const I = G.input, P = G.player;
    if (this.ask) { if (!G.uiOpen && I.pressed.yes) this.answer(true); else if (!G.uiOpen && I.pressed.no) this.answer(false); else if ((this.ask.t -= dt) <= 0) this.answer(false); }
    if (this.sent && (this.sent.t -= dt) <= 0) { G.ui.toast(`${this.sent.name} didn't answer`, 2000); this.sent = null; this.key = ''; }
    if (this.open) {
      if (P.state !== 'alive' || G.uiOpen || (G.cutscene && G.cutscene.active)) this.close();
      else if ((this.tick -= dt) <= 0) { this.tick = 0.25; this.draw(); }
    }
    this.pose(dt);
  }
  pose(dt) {
    const A = this.act, P = G.player, c = P.char;
    if (A) {
      if (!P.activity || P.activity.type !== 'emote') { this.act = null; if (c.pose.ik) c.pose.ik.turn = c.pose.ik.side = 0; }
      else {
        A.t += dt; const D = EMOTES[A.k], u = ease01(A.t / APPROACH), t = A.t - APPROACH;
        if (u < 1) { let dy = A.yaw - A.y0; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); const far = Math.hypot(A.x - A.x0, A.z - A.z0); c.x = mix(A.x0, A.x, u); c.z = mix(A.z0, A.z, u); c.yaw = A.y0 + dy * u; c.pose.walk = far > 0.3 ? Math.sin(u * Math.PI) : 0; c.pose.phase += dt * 9; }
        else { c.x = A.x; c.z = A.z; c.yaw = A.yaw; c.pose.walk = 0; }
        c.pose.rootX = c.pose.rootZ = 0; c.pose.rootY = 0;
        emotePose(c, A.k, t);
        if (!A.hit && t > D.hit) { A.hit = true; this.smack(A.k, c); }
      }
    }
    // everybody else's (net.js says which one they're in and how far)
    if (this.online) for (const r of G.net.remotes.values()) { const e = r.emote; if (e) { e.t += dt; emotePose(r.char, e.k, e.t); } }
  }
  smack(k, c) { // the sound comes from where the hands meet
    const D = EMOTES[k], x = c.x + Math.sin(c.yaw) * D.sep / 2, z = c.z + Math.cos(c.yaw) * D.sep / 2;
    bus.emit('sound', D.snd, x, z);
  }
  // what the others need to know (net.js, ten times a second)
  field() { const A = this.act; return A && A.t > APPROACH ? [EMOTE_IDS.indexOf(A.k), Math.round((A.t - APPROACH) * 100) / 100] : null; }
}
