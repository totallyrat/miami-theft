// The nightclubs. You buy one from Dark Estates, get it open with one job (Dez, who runs it, tells you what's missing),
// and from then on it earns: more when it's popular, more at night, more with better sound and light. Popularity slips
// by itself; a DJ, posters or a set you play yourself bring it back. No bottles here: the bar pours mocktails.
// The buildings are clubbuild.js; what's under them, the hangar, is skyhangar.js.
import * as THREE from './three.js';
import { G, bus, clamp, dist, rand, pick, how, fmtMoney, escapeHtml } from './game.js';
import { Character, randomPedLook } from './characters.js';
import { CONTACTS, MISSIONS } from './missions.js';
import { NIGHTCLUBS, poiToWorld } from './map.js';
import { F, GeoBuilder } from './models.js';
import { MAT } from './render.js';
import { ROOM, SPOT, BAR, KIT, ROOF, HATCH, buildInside, showInside, dropInside, lightInside } from './clubbuild.js';
import { ico } from './icons.js';

const PI = Math.PI, E = escapeHtml, X = (p) => ROOM.ox + p[0], Z = (p) => ROOM.oz + p[1];
CONTACTS.dez = { name: 'Dez Okafor', avatar: '🎛️', color: '#ffb054', bio: 'Runs your nightclub. Has opened eleven of them and closed none.', story: true };

export const UPS = [
  { id: 'sound', name: 'Line arrays', price: 120000, icon: 'music', desc: 'A quarter more from every guest' },
  { id: 'light', name: 'Light rig', price: 95000, icon: 'bolt', desc: 'A quarter more from every guest' },
  { id: 'crew', name: 'Door and floor staff', price: 80000, icon: 'people', desc: 'Popularity slips half as fast' },
  { id: 'safe', name: 'Bigger safe', price: 60000, icon: 'lock', desc: 'Holds $300,000 instead of $120,000' },
];
export const DJS = [
  { id: 'nina', name: 'Nina Volt', price: 12000, pop: 20, desc: 'Fast hands, long nights' },
  { id: 'otto', name: 'Otto Tempo', price: 28000, pop: 38, desc: 'Plays with his eyes shut' },
  { id: 'gold', name: 'The Marigolds', price: 55000, pop: 65, desc: 'Twins. Four decks, one brain' },
];
const night = () => G.R.hour >= 20 || G.R.hour < 5;
const road = (x, z, label) => () => { const r = G.map.nearestRoad(x, z), e = r.edge; return { x: r.x - e.dz * (e.w / 2 - 1.4), z: r.z + e.dx * (e.w / 2 - 1.4), label }; };

export class Nightclubs {
  constructor(scene) {
    this.scene = scene; this.list = G.map.pois.filter((p) => p.type === 'nightclub'); this.at = null; this.built = null; this.t = 0; this.power = 1; this.payT = 0; this.set = null; this.leaf = null;
    this.el = document.createElement('div'); this.el.id = 'djset'; this.el.innerHTML = '<b></b><div class="dj-l"><i></i></div><p></p>'; document.body.appendChild(this.el);
    bus.on('playerWasted', () => this.out(true)); bus.on('playerBusted', () => this.out(true));
    bus.on('missionComplete', (def) => { if (def.club) this.opened(def.club); if (def.poster) { const r = this.rec(def.poster); r.pop = Math.min(100, r.pop + 30); r.posterT = Date.now(); G.save.dirty(); G.ui.toast(`Posters up. ${this.poi(def.poster).name} is the talk of the street`); } });
  }
  poi(id) { return this.list.find((p) => p.id === id); }
  get all() { const d = G.save.data; return d.clubs || (d.clubs = {}); }
  rec(id) { return this.all[id]; }
  owned() { return this.list.filter((p) => this.rec(p.id)); }
  running(id) { const r = this.rec(id); return !!(r && r.on); }
  open() { return this.owned().filter((p) => this.running(p.id)); }
  // the one the hangar's roof belongs to: where you went in last
  main() { const o = this.open(), l = G.save.data.clubLast; return o.find((p) => p.id === l) || o[0] || null; }

  buy(id, free) {
    const p = this.poi(id), d = G.save.data; if (!p || this.rec(id)) return false; if (!free && !G.save.spend(p.price)) { G.ui.toast(`You need ${fmtMoney(p.price)}`); return false; }
    this.all[id] = { on: 0, pop: 45, safe: 0, ups: [], made: 0 }; d.clubLast = d.clubLast || id; G.save.dirty(); if (free) return true; bus.emit('sound', 'cash'); G.ui.toast(`${p.name} is yours. Go inside and meet Dez`); G.minimap.setRoute(p.clubDoor[0], p.clubDoor[1], p.name, true); G.guides.show('nightclub', id);
    setTimeout(() => G.phone.message('dez', `Dez here, I come with the building. ${p.name} is a beautiful room with no sound, no power and no DJ. Come in and let's fix that.`, { x: p.clubDoor[0], z: p.clubDoor[1], label: p.name }), 9000); return true;
  }
  // what comes in per minute of play
  rate(id) { const r = this.rec(id); if (!r || !r.on) return 0; const u = r.ups || []; return Math.round(2200 * (0.2 + 0.8 * r.pop / 100) * (1 + (u.includes('sound') ? 0.25 : 0) + (u.includes('light') ? 0.25 : 0)) * (night() ? 1.5 : 1)); }
  cap(r) { return (r.ups || []).includes('safe') ? 300000 : 120000; }
  earn(dt) {
    this.payT += dt; if (this.payT < 5) return; const s = this.payT; this.payT = 0; if (G.races.active) return;
    for (const p of this.open()) { const r = this.rec(p.id), full = r.safe >= this.cap(r); r.safe = Math.min(this.cap(r), r.safe + this.rate(p.id) * s / 60); r.pop = Math.max(8, r.pop - s / ((r.ups || []).includes('crew') ? 90 : 45)); if (!full && r.safe >= this.cap(r)) G.phone.message('dez', `The safe at ${p.name} is full. It can't take another dollar until you empty it.`, { x: p.clubDoor[0], z: p.clubDoor[1], label: p.name }); }
    if ((this.dirtT = (this.dirtT || 0) + s) > 30) { this.dirtT = 0; G.save.dirty(); }
  }
  collect(id) { const r = this.rec(id), n = Math.floor(r.safe); if (n < 1) { G.ui.toast('Nothing in the safe yet'); return; } r.safe = 0; r.made = (r.made || 0) + n; G.save.addMoney(n); G.ui.moneyPop(n); if (G.qb) G.qb.log(n, this.poi(id).name, 'Nightclub'); bus.emit('sound', 'cash'); G.pad.shake(0.3, 0.7, 0.2); G.save.dirty(); }

  // ------------------------------------------------------------ in and out
  friendIn(id) { if (!G.net || !G.net.connected) return null; for (const r of G.net.remotes.values()) if (r.room === 'NC:' + id) return r; return null; }
  enter(p, spot) {
    const P = G.player; if (this.built && this.built.id !== p.id) { dropInside(this.scene, this.built); this.built = null; } const I = this.built || (this.built = buildInside(this.scene, p)); this.at = I; this.set = null; if (this.rec(p.id)) G.save.data.clubLast = p.id;
    const open = this.running(p.id) || !this.rec(p.id); I.open = open; this.power = open ? 1 : 0.12; G.ui.fade(); bus.emit('sound', 'door'); P.endDriveBy && P.endDriveBy(); P.interior = I; showInside(I, true, open); const s = spot || SPOT.door; P.spawnAt(X(s), Z(s), spot ? 0 : PI); this.people(I, open); this.t = 0;
    if (open) G.ui.bigText(p.name.toUpperCase(), '#' + new THREE.Color(I.C.a).getHexString(), I.C.line); else if (!this.met) { this.met = true; }
  }
  // the room empties: to the street, or down in the lift (still dressed as "inside")
  out(quiet) { const I = this.at; if (!I) return; this.at = null; this.stopSet(); for (const c of I.npcs) G.npc.remove(c); I.npcs = []; this.dez = null; showInside(I, false, true); if (quiet && G.player.interior === I) G.player.interior = null; }
  leave() { const I = this.at, p = this.poi(I.id), P = G.player; G.ui.fade(); bus.emit('sound', 'door'); this.out(); P.interior = null; P.activity = null; P.spawnAt(p.clubDoor[0], p.clubDoor[1], p.yaw); }
  people(I, open) {
    const add = (model, x, z, yaw, o = {}, act) => { const look = randomPedLook(), c = new Character(model || look.model, ROOM.ox + x, ROOM.oz + z, yaw); Object.assign(c, { paint: look.paint, paint2: look.paint2, skin: look.skin, keep: true, noCash: true, invulnerable: true, friendly: true, y: 0 }, o); c.brain = { update: act || (() => { c.vx = c.vz = 0; c.yaw = yaw; }) }; G.npc.add(c); I.npcs.push(c); return c; };
    const r = this.rec(I.id), pop = r ? r.pop : 70, low = !R_big(), SUIT = { paint: [0.07, 0.07, 0.09], paint2: [0.07, 0.07, 0.09] };
    this.dez = add('cit04', open ? 13.4 : -1.4, open ? -13.2 : 9.4, open ? PI / 2 : 0, { paint: [0.95, 0.6, 0.25], paint2: [0.12, 0.1, 0.14], skin: [0.36, 0.23, 0.16] }); if (!open) return;
    const n = Math.round((low ? 9 : 14) + pop / 100 * (low ? 6 : 14)); for (let k = 0; k < n; k++) { const a = rand(0, 6.28), q = Math.sqrt(Math.random()) * (SPOT.floor[2] - 0.8), c = add(null, Math.cos(a) * q, SPOT.floor[1] + Math.sin(a) * q, rand(0, 6.28), {}, () => { c.pose.activity = 'dance'; c.pose.style = c.id % 4; c.vx = c.vz = 0; }); }
    const dj = add('cit03', 0, -15.1, 0, { y: 1.1 }, () => { dj.vx = dj.vz = 0; dj.yaw = 0; dj.y = 1.1; dj.pose.activity = 'dj'; }); this.dj = dj; add('cit04', -2.3, 15.4, PI * 0.9, SUIT); add('cit04', 2.3, 15.4, -PI * 0.9, SUIT); for (const a of [0.8, 3.6]) add('cit12', BAR.x + Math.cos(a) * 1.9, BAR.z + Math.sin(a) * 1.9, PI / 2 - a);
    for (const [x, z, y] of [[-19.4, -5.2, PI / 2], [-19.6, 0.9, PI / 2], [-19.4, 6.4, PI / 2], [7.6, 11.4, PI], [-3.9, 13.3, 2.6], [10.2, 8.6, -2]]) if (Math.random() < 0.35 + pop / 150) add(null, x, z, y);
  }

  // ------------------------------------------------------------ every frame
  beat() { // [beats since the song began, 1 on the beat falling to 0]
    const A = G.audio, c = A && A.radio && A.radio.cur, now = A && A.ctx ? A.ctx.currentTime : 0; let b = this.t * 124 / 60; if (c && c.at) { const st = 60 / c.bpm / (c.C.S.div || 4); b = (c.st - (c.at - now) / st) / (c.C.S.beat || 4); } return [b, Math.pow(1 - (((b % 1) + 1) % 1), 3)];
  }
  update(dt) {
    this.earn(dt); const P = G.player, c = P.char, I = this.at; this.leaves(dt); if (P.state !== 'alive') return;
    if (I && P.interior !== I) { if (!(G.hangar && P.interior === G.hangar.room)) this.out(); return; }
    if (I) { this.inside(I, P, c, dt); return; } if (P.interior || c.vehicle || G.cutscene.active || c.floorRef) return;
    for (const p of this.list) { if (dist(p.clubDoor[0], p.clubDoor[1], c.x, c.z) > 2.6) continue; const r = this.rec(p.id), f = this.friendIn(p.id); if (r || f) G.places.setPrompt(r && !r.on ? `${p.name}: closed for now. Go in` : `Go in to ${p.name}`, () => this.enter(p), [p.clubDoor[0], p.clubDoor[1]]); else G.places.setPrompt(`${p.name} is for sale: ${fmtMoney(p.price)}`, () => { G.phone.toggle(true); G.phone.dtab = 'nc'; G.phone.go ? G.phone.go('dark') : 0; }, [p.clubDoor[0], p.clubDoor[1]]); }
  }
  inside(I, P, c, dt) {
    this.t += dt; const [b, h] = this.beat(), open = I.open; lightInside(I, b, open ? h : 0, this.power); const r = this.rec(I.id), near = (s, q) => dist(X(s), Z(s), c.x, c.z) < q, say = (t, f) => G.places.setPrompt(t, f), M = G.missions.active, job = M && M.def.club === I.id; if (this.set) { this.playing(dt, b); return; } if (G.cutscene.active) return;
    if (open && P.activity && P.activity.type === 'dance' && Math.floor(b) !== this._b) { this._b = Math.floor(b); G.pad.shake(0.24, 0, 0.07); }
    if (near(SPOT.door, 2.2)) say('Out to the street', () => this.leave()); if (this.dez && !this.dez.dead && dist(this.dez.x, this.dez.z, c.x, c.z) < 2.3 && !job) say(open ? 'Talk to Dez' : 'Talk to Dez: how do we open?', () => (open ? this.laptop(I.id) : this.brief(I.id)));
    if (!open) return; if (near([-17.4, -16], 2.4)) { if (r) say('Lift: down to the hangar', () => G.hangar.down(I.id)); else if (G.hangar.friend()) say('Lift: down to the hangar', () => G.hangar.down(I.id, G.hangar.friend())); }
    if (r && near([17.6, -15.2], 1.7)) say('The laptop: run the club', () => this.laptop(I.id)); if (r && near([20, -10.6], 1.6)) say(r.safe >= 1 ? `Empty the safe: ${fmtMoney(Math.floor(r.safe))}` : 'The safe is empty', r.safe >= 1 ? () => this.collect(I.id) : null);
    if (Math.abs(dist(ROOM.ox + BAR.x, ROOM.oz + BAR.z, c.x, c.z) - BAR.r) < 1.6) say('Order a mocktail', () => G.homes.openBar()); if (near([0, -11.2], 2.1) && r) say((r.setT || 0) > G.t ? 'The booth: you just played' : 'Play a set', (r.setT || 0) > G.t ? null : () => this.startSet(I));
    if (dist(ROOM.ox, ROOM.oz + SPOT.floor[1], c.x, c.z) < SPOT.floor[2] && !P.activity) say('Dance', () => { P.activity = { type: 'dance', t: 0, dur: 1e9, style: (Math.random() * 4) | 0 }; });
  }

  // ------------------------------------------------------------ playing a set: press on the beat. The pad is the metronome
  startSet(I) { const P = G.player; this.set = { I, n: 0, hit: 0, run: 0, best: 0, last: -9, from: Math.ceil(this.beat()[0]) + 4, len: 48, y0: P.char.yaw }; this.dj.hidden = true; P.spawnAt(ROOM.ox, ROOM.oz - 15.1, 0); P.char.y = 1.1; P.char.floorRef = { y: 1.1, x0: ROOM.ox - 7, x1: ROOM.ox + 7, z0: ROOM.oz - 17.5, z1: ROOM.oz - 13.7 }; P.activity = { type: 'dj', t: 0, dur: 1e9 }; this.el.classList.add('on'); this.el.children[0].textContent = 'On the beat'; this.el.children[2].textContent = how('Tap on every beat', 'E on every beat, F to stop', '{s} on every beat, {o} to stop'); }
  playing(dt, b) {
    const S = this.set, P = G.player, i = G.input, k = Math.round(b), off = b - k, line = this.el.children[1]; P.char.vx = P.char.vz = 0; P.char.pose.activity = 'dj'; line.style.setProperty('--b', (((b % 1) + 1) % 1).toFixed(3)); if (k !== S.k) { S.k = k; if (b > S.from - 4) G.pad.shake(k % 4 === 0 ? 0.75 : 0.4, k % 4 === 0 ? 0.35 : 0, 0.07); if (k > S.from && S.last < k - 1) S.run = 0; }
    if (i.pressed.enter || i.pressed.crouch || G.ui.dialogOpen) { this.endSet(); return; } const tap = i.pressed.use || i.pressed.fire || i.pressed.jump;
    if (tap && k >= S.from && S.last !== k) { S.last = k; const good = Math.abs(off) < 0.17; if (good) { S.hit++; S.run++; S.best = Math.max(S.best, S.run); this.power = 1.25; G.pad.shake(0.15, 0.6, 0.05); } else { S.run = 0; G.pad.shake(0, 0.25, 0.2); } line.className = 'dj-l ' + (good ? 'ok' : 'no'); setTimeout(() => { line.className = 'dj-l'; }, 110); this.el.children[0].textContent = good ? (S.run > 3 ? `${S.run} in a row` : 'On it') : off > 0 ? 'Late' : 'Early'; }
    this.power += (1 - this.power) * Math.min(1, dt * 4); if (b > S.from + S.len) this.endSet(true); else if (b < S.from) this.el.children[0].textContent = `In ${Math.max(1, Math.ceil(S.from - b))}`;
  }
  endSet(done) { const S = this.set, r = this.rec(S.I.id); this.stopSet(); G.player.spawnAt(ROOM.ox, ROOM.oz - 10.6, 0); if (!done) return; const q = S.hit / S.len, n = Math.round(4 + q * 26); r.pop = Math.min(100, r.pop + n); r.setT = G.t + 240; G.save.dirty(); G.pad.shake(0.8, 0.8, 0.5); G.ui.bigText(q > 0.85 ? 'THE ROOF IS COMING OFF' : q > 0.5 ? 'GOOD SET' : 'THEY WERE POLITE', '#ffd23f', `${S.hit} of ${S.len} beats, best run ${S.best}. Popularity +${n}%`); bus.emit('sound', 'passed'); }
  stopSet() { if (!this.set) return; this.set = null; this.el.classList.remove('on'); if (this.dj) this.dj.hidden = false; G.player.activity = null; G.player.char.pose.activity = null; G.player.char.floorRef = null; }

  // ------------------------------------------------------------ the laptop
  laptop(id, tab = 'now') {
    const p = this.poi(id), r = this.rec(id); if (!r) return; const T = [['now', 'Tonight'], ['dj', 'DJs'], ['up', 'Upgrades']], u = r.ups || [], busy = !!G.missions.active, bar = (k, c = '') => `<i class="nc-b ${c}"><u style="width:${clamp(k, 0, 1) * 100}%"></u></i>`, col = '#' + new THREE.Color(KIT[id].a).getHexString();
    const row = (ic, n, s, btn) => `<div class="nc-r"><em>${ico(ic)}</em><span><b>${n}</b><small>${s}</small></span>${btn}</div>`, cd = r.djT && Date.now() - r.djT < 240000, pcd = r.posterT && Date.now() - r.posterT < 300000;
    const body = tab === 'now' ? `<div class="nc-k"><div><small>Popularity</small><b>${Math.round(r.pop)}%</b>${bar(r.pop / 100)}</div><div><small>Coming in</small><b>${fmtMoney(this.rate(id))}</b><small>a minute${night() ? ', night rates' : ''}</small></div><div><small>In the safe</small><b>${fmtMoney(Math.floor(r.safe))}</b>${bar(r.safe / this.cap(r), 'g')}</div></div>
        ${row('cash', 'Empty the safe', `${fmtMoney(r.made || 0)} earned so far`, `<button data-n="safe" ${r.safe < 1 ? 'disabled' : ''}>Take it</button>`)}${row('flag', 'Put up posters', 'Three walls around town. Popularity +30%', `<button data-n="post" ${busy || pcd ? 'disabled' : ''}>${pcd ? 'Up already' : 'Go'}</button>`)}${row('music', 'Play a set yourself', 'At the booth, on the beat. Up to +30%', '')}`
      : tab === 'dj' ? DJS.map((d) => row('mic', d.name, `${d.desc}. Popularity +${d.pop}%`, `<button data-n="dj" data-v="${d.id}" ${cd ? 'disabled' : ''}>${cd ? (r.dj === d.id ? 'On tonight' : 'Next night') : fmtMoney(d.price)}</button>`)).join('')
        : UPS.map((q) => row(q.icon, q.name, q.desc, u.includes(q.id) ? '<strong>Installed</strong>' : `<button data-n="up" data-v="${q.id}">${fmtMoney(q.price)}</button>`)).join('');
    G.ui.dialog(`<div class="nc" style="--c:${col}"><header><h2>${E(p.name)}</h2><p>${E(KIT[id].line)}</p></header><nav>${T.map(([k, l]) => `<button data-n="tab" data-v="${k}" class="${k === tab ? 'on' : ''}">${l}</button>`).join('')}</nav><section>${body}</section><footer><button class="primary" data-close>Close</button></footer></div>`, (root) => root.querySelectorAll('[data-n]').forEach((e) => e.addEventListener('click', () => {
      const n = e.dataset.n, v = e.dataset.v; bus.emit('sound', 'ui'); if (n === 'tab') return this.laptop(id, v); if (n === 'safe') this.collect(id); if (n === 'post') { G.ui.closeDialog(); this.posters(id); return; }
      if (n === 'dj') { const d = DJS.find((q) => q.id === v); if (!G.save.spend(d.price)) { G.ui.toast('Not enough money'); return; } r.dj = v; r.djT = Date.now(); r.pop = Math.min(100, r.pop + d.pop); G.save.dirty(); G.ui.toast(`${d.name} plays tonight`); bus.emit('sound', 'cash'); } if (n === 'up') { const q = UPS.find((s) => s.id === v); if (u.includes(v)) return; if (!G.save.spend(q.price)) { G.ui.toast('Not enough money'); return; } r.ups = u.concat(v); G.save.dirty(); G.ui.toast(`${q.name}: installed`); bus.emit('sound', 'cash'); } this.laptop(id, tab);
    })), true);
  }
  posters(id) {
    const p = this.poi(id), walls = [[-330, -640], [-720, 330], [-80, -80], [860, -40], [-480, -180], [-150, 520]].sort(() => Math.random() - 0.5).slice(0, 3), self = this;
    if (this.at) this.leave(); G.missions.start({ id: 'posters', contact: 'dez', title: 'Word on the Street', pay: 2500, repeat: true, poster: id, noPayout: true, desc: 'Three posters, three walls.', intro: '', steps: walls.map(([x, z], i) => { const q = G.map.nearestRoad(x, z), e = q.edge, s = [q.x - e.dz * (e.w / 2 + 1.6), q.z + e.dx * (e.w / 2 + 1.6)]; return { type: 'custom', text: `Put up a poster in ${G.map.districtAt(x, z)} (${i + 1}/3)`, loc: () => ({ x: s[0], z: s[1], label: 'Poster spot' }), onStart: (a) => { a.stepData.k = 0; }, update: (a, dt) => { const c = G.player.char; if (c.vehicle || dist(s[0], s[1], c.x, c.z) > 3) return false; const on = G.input.held.use; G.places.setPrompt(on ? 'Smoothing out the bubbles' : 'Hold to put up the poster', null, [s[0], s[1]]); if (on) { a.stepData.k += dt / 2; c.pose.activity = 'point'; G.pad.shake(0, 0.22 + 0.2 * a.stepData.k, 0.05); G.ui.robProgress({ label: p.name, progress: Math.min(1, a.stepData.k) }); } else c.pose.activity = null; if (a.stepData.k < 1) return false; c.pose.activity = null; bus.emit('sound', 'whoosh'); return true; } }; }) }, { noCall: true }); void self;
  }

  // ------------------------------------------------------------ Opening Night: a sound system, a DJ, and the big red handle
  brief(id) {
    const p = this.poi(id); if (G.missions.active) { G.ui.toast('Finish what you\'re doing first'); return; }
    G.facetime.call('dez', [`So this is ${p.name}. Good bones. No heartbeat.`, 'Three things. The sound system is in a van at the port, and the port won\'t give it back. My DJ is stuck on South Beach. And the power is off until somebody pulls that handle.', 'Get me the van, get me Nina, and we open tonight.'], () => this.opening(id));
  }
  opening(id) {
    const p = this.poi(id), self = this, door = () => ({ x: p.clubDoor[0], z: p.clubDoor[1], label: p.name }); if (this.at) this.leave();
    G.missions.start({ id: 'opening:' + id, club: id, contact: 'dez', title: 'Opening Night', pay: 25000, noPayout: true, desc: `Get ${p.name} ready: sound, a DJ and power.`, intro: '', steps: [
      { type: 'steal', vtype: 'van', paint: 0x23252d, loc: road(470, 410, 'Port of Miami'), text: 'Get the van with the sound system at the port' },
      { type: 'bring', loc: door, text: `Bring the van to ${p.name}`, msg: 'That\'s my subwoofers rattling back there! Bring them home. Gently.' },
      { type: 'custom', text: 'Pick up Nina Volt on South Beach', loc: road(985, 120, 'Nina Volt'), msg: 'Sound is going in. Now Nina: she\'s standing on Ocean Drive with two suitcases of records.', onStart(a) { const l = a.loc, c = G.crew.add('nina', 'cit10', { at: [l.x + 2.5, l.z + 2.5] }); c.brain.stay = [c.x, c.z]; a.nina = c; }, update(a) { const c = G.player.char, n = a.nina; if (dist(n.x, n.z, c.x, c.z) > 9 || (c.vehicle && Math.abs(c.vehicle.speed) > 3)) return false; if (c.vehicle && !['car', 'bike'].includes(c.vehicle.kind)) return false; G.crew.release('nina'); G.scenes.chatter('Nina', 'Finally! If the needle skips, it was your driving.'); return true; } },
      { type: 'custom', text: `Take Nina to ${p.name}`, loc: door, time: 260, update(a) { const c = G.player.char, n = a.nina; return dist(p.clubDoor[0], p.clubDoor[1], c.x, c.z) < 11 && (!n || dist(n.x, n.z, c.x, c.z) < 16) && (!c.vehicle || Math.abs(c.vehicle.speed) < 3); } },
      { type: 'custom', text: 'Go in and pull the main switch, left of the stage', loc: door, dropBuddy: 'nina', msg: 'Everybody is outside. EVERYBODY. The handle is by the private corner. Do the honours.', onStart(a) { a.stepData.k = 0; },
        update(a, dt) { const c = G.player.char, I = self.at; a.noMark = !!I; if (!I || I.id !== id || G.cutscene.active) return a.stepData.done === true; if (dist(X(SPOT.power), Z(SPOT.power), c.x, c.z) > 1.8) return false; const on = G.input.held.use; G.places.setPrompt(on ? 'Pull' : 'Hold to pull the main switch', null, [X(SPOT.power), Z(SPOT.power)]); if (on) { a.stepData.k += dt / 1.3; G.pad.shake(0.2 + a.stepData.k * 0.5, 0.3, 0.06); } else a.stepData.k = Math.max(0, a.stepData.k - dt); if (a.stepData.k >= 1 && !a.stepData.go) { a.stepData.go = true; self.lightsOn(I, () => { a.stepData.done = true; }); } return a.stepData.done === true; } },
    ] }, { noCall: true });
  }
  // the first night: a thud in the dark, then the rings, the floor and the disc, one after another, on the beat
  lightsOn(I, done) {
    const p = this.poi(I.id), self = this, O = ROOM; const cut = (CS, x, y, z, a, b, c) => CS.cut(O.ox + x, y, O.oz + z, O.ox + a, b, O.oz + c), go = (CS, x, y, z, a, b, c, s) => CS.glide(O.ox + x, y, O.oz + z, O.ox + a, b, O.oz + c, s);
    G.cutscene.play('openingnight', function* () {
      const CS = this; let on = 0; CS.tasks.push((dt) => { self.t += dt; self.power += (on - self.power) * Math.min(1, dt * 3); const b = self.t * 124 / 60; lightInside(I, b, Math.pow(1 - b % 1, 3) * (on ? 1 : 0), self.power); return !CS.active || CS.active.skipping; });
      cut(CS, -7.2, 1.9, -11.8, -11, 1.5, -14.6); bus.emit('sound', 'gatemotor'); CS.shake(0.05, 0.4); yield 1.1; bus.emit('sound', 'thud'); CS.shake(0.22, 0.7); self.power = 0; cut(CS, 0, 1.6, 13.5, 0, 4, -10); yield 1.6; CS.say('Dez', 'Wait for it.'); yield 1.5; CS.say(null);
      I.open = true; I.dust.visible = false; showInside(I, true, true); for (const c of I.npcs) G.npc.remove(c); I.npcs = []; self.people(I, true); on = 1; self.t = 0; bus.emit('sound', 'explosion'); for (let k = 0; k < 12; k++) bus.emit('csBeat', k % 4 ? 0.55 : 1, k % 4 ? 0.1 : 0.5, 0.09, k * 60 / 124); CS.shake(0.12, 0.5); go(CS, 0, 3.4, 9, 0, 4.4, -12, 0.5); yield 2.9;
      cut(CS, -8, 0.8, 4, 1, 5.6, -5); go(CS, -5, 1.2, 6, 1, 5.6, -5, 0.6); yield 2.4; for (let k = 0; k < 8; k++) bus.emit('csBeat', k % 4 ? 0.5 : 1, 0.2, 0.08, k * 60 / 124); cut(CS, 6, 6.6, 10, 0, 1.2, -4); go(CS, -7, 6.8, 9, 0, 1.2, -4, 0.35); CS.say('Dez', `Ladies, gentlemen, everybody else: ${p.name} is open.`); yield 3.6; CS.say('Dez', 'Now go down in the lift behind the rope. There is something under this floor you should see.'); yield 3.4; CS.say(null);
    }, () => { self.power = 1; I.open = true; I.dust.visible = false; showInside(I, true, true); if (!self.dj) self.people(I, true); done(); });
  }
  opened(id) { const r = this.rec(id); if (!r) return; r.on = 1; r.pop = 60; r.safe = 0; G.save.data.clubLast = id; G.save.dirty(); setTimeout(() => G.phone.message('dez', 'We made it to closing time. The safe is in the office, the laptop runs the place. And that lift behind the rope? Whoever built this house dug forty metres down. Go and look.', null), 6000); }

  // ------------------------------------------------------------ the roof: two leaves that swing up (skyhangar.js asks for it)
  roof(p, to) { this.leafP = p; this.leafTo = to; if (!this.leaf) { this.leaf = [-1, 1].map((s) => { const b = new GeoBuilder(), w = HATCH.x; b.boxMM(s > 0 ? -w : 0, 0, -HATCH.z, s > 0 ? 0 : w, 0.16, HATCH.z, 0x4b4f58, F.METAL, { bottom: true }); for (let k = 0; k < 5; k++) b.boxMM(s > 0 ? -w + 0.4 : 0.4, 0.16, -9.8 + k * 4.7, s > 0 ? -0.4 : w - 0.4, 0.26, -9.3 + k * 4.7, 0x5d626c, F.METAL); b.boxMM(s > 0 ? -w : w - 0.5, 0.16, -HATCH.z, s > 0 ? -w + 0.5 : w, 0.19, HATCH.z, 0xf2b51d); const g = new THREE.Group(), m = new THREE.Mesh(b.build(), MAT.city); m.castShadow = true; g.add(m); this.scene.add(g); return g; });
      const q = new GeoBuilder(); q.boxMM(-HATCH.x, 0, -HATCH.z, HATCH.x, 0.03, HATCH.z, 0x08070b); for (let k = 0; k < 4; k++) { const e = HATCH.x - 0.6 - k * 1.6, c = k % 2 ? 0xffb054 : 0xfff0d0; for (const s of [-1, 1]) { q.boxMM(s * e - 0.08, 0.03, -e, s * e + 0.08, 0.04, e, c, F.EMIT); q.boxMM(-e, 0.03, s * e - 0.08, e, 0.04, s * e + 0.08, c, F.EMIT); } } this.pit = new THREE.Mesh(q.build(), MAT.city); this.scene.add(this.pit); }
    const y = ROOF + 0.24; this.pit.position.set(p.cx, y, p.cz); this.pit.rotation.y = p.yaw; this.leaf.forEach((g, i) => { const [x, z] = poiToWorld(p, i ? HATCH.x : -HATCH.x, 0); g.position.set(x, y + 0.05, z); g.rotation.set(0, p.yaw, 0, 'YXZ'); }); }
  leaves(dt) { if (!this.leaf) return; const k0 = this.leafK || 0, k = this.leafK = clamp(k0 + clamp(this.leafTo - k0, -dt / 2.2, dt / 2.2), 0, 1), e = k * k * (3 - 2 * k), on = k > 0.002; this.pit.visible = on; this.leaf.forEach((g, i) => { g.visible = on; g.children[0].rotation.z = (i ? -1 : 1) * e * 1.42; }); }
}
const R_big = () => { const q = G.R.q || {}; return !!(q.ultra || q.aa) && !q.perf; };
void MISSIONS; void pick; void NIGHTCLUBS;
