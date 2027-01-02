// What you hear. Every sound comes out of the bank (bank.js), made by synth.js: no files to download.
//   world sounds sit where they happen: to the left or right of you, duller and later the further away
//   loops: engines (four recordings each, blended by revs and gas), sirens, tyres, wind, the sea, the city, the night
//   the music has a mixer of its own: score.js plays it, director.js decides what fits the moment
import { G, bus, clamp, dist, rand } from './game.js';
import { Bank } from './bank.js';
import { U } from './render.js';
import { district } from './map.js';
import { ELO, EHI } from './synth.js';
import { Band } from './score.js';
import { Director } from './director.js';

// how loud, how far it carries (m), and what it's made of when that isn't just the sound of the same name
const T = {
  pistol: { g: 0.8, r: 300, gun: 1 }, smg: { g: 0.62, r: 300, gun: 1 }, rifle: { g: 0.85, r: 420, gun: 1 }, shotgun: { g: 1, r: 380, gun: 1 }, cannon: { g: 1, r: 700, gun: 1 }, rocket: { g: 0.8, r: 300 },
  hush: { g: 0.5, r: 38 }, hush2: { g: 0.55, r: 46 },
  explosion: { g: 1, r: 1100 }, thunder: { g: 0.8 }, vault: { g: 0.9, r: 90 }, vwheel: { g: 0.45, r: 50 }, vbolt: { g: 0.6, r: 60 }, vhiss: { g: 0.5, r: 50 }, vroll: { g: 0.75, r: 90 }, vslam: { g: 1, r: 150 }, alarm: { g: 0.3, r: 150 }, gatemotor: { g: 0.5, r: 60 }, door: { g: 0.45, r: 40 }, cardoor: { g: 0.5, r: 45 }, elevator: { g: 0.3, r: 40 },
  crash1: { g: 0.5, r: 120 }, crash2: { g: 0.75, r: 180 }, crash3: { g: 1, r: 260 }, glass: { g: 0.55, r: 90 }, splash: { g: 0.7, r: 120 }, punch: { g: 0.7, r: 40 }, swing: { g: 0.25, r: 25 }, thud: { g: 0.6, r: 40 }, gundrop: { g: 0.4, r: 45 },
  scream: { g: 0.3, r: 80 }, grunt: { g: 0.35, r: 40 }, breath: { g: 0.35 }, bubbles: { g: 0.25, r: 40 }, hop: { g: 0.3, r: 30 }, rattle: { g: 0.35, r: 45 }, chute: { g: 0.7 }, whoosh: { g: 0.45 }, plane: { g: 0.6 }, clap: { g: 0.4, r: 50 }, golfhit: { g: 0.55, r: 90 }, putt: { g: 0.4, r: 30 }, gland: { g: 0.35, r: 300 }, cup: { g: 0.6, r: 300 }, racket: { g: 0.5, r: 70 }, tbounce: { g: 0.35, r: 50 }, hornship: { g: 0.7, r: 700 }, bark: { g: 0.45, r: 70 }, snap: { g: 0.35, r: 40 },
  jump: { g: 0.2, r: 20 }, land: { g: 0.4, r: 30 }, cuff: { g: 0.5 }, drill: { g: 0.22, r: 50 }, spray: { g: 0.3, r: 40 }, grab: { g: 0.35, r: 30 }, pick: { g: 0.25, r: 30 }, hitmetal: { g: 0.3, r: 70 }, hitstone: { g: 0.25, r: 60 }, hitbody: { g: 0.4, r: 50 }, ricochet: { g: 0.14, r: 60 },
  ui: { g: 0.22, ui: 1 }, click: { g: 0.25, ui: 1 }, ping: { g: 0.3, ui: 1 }, cash: { g: 0.32, ui: 1 }, ring: { g: 0.32, ui: 1 }, heal: { g: 0.32, ui: 1 }, drop: { g: 0.35, ui: 1 }, posup: { g: 0.3, ui: 1 }, posdown: { g: 0.3, ui: 1 }, gate: { g: 0.34, ui: 1 }, cut: { g: 0.22, ui: 1 },
  racebeep: { g: 0.4, ui: 1 }, racego: { g: 0.5, ui: 1 }, wanted: { g: 0.42, ui: 1 }, busted: { g: 0.6, ui: 1 }, wasted: { g: 0.7, ui: 1 }, passed: { g: 0.55, ui: 1 }, failed: { g: 0.5, ui: 1 }, heartbeat: { g: 0.5, ui: 1 },
};
const SAME = { crash: 'crash2', rpg: 'rocket' };
const CITY = { downtown: 1, brickell: 1, midtown: 0.85, wynwood: 0.8, havana: 0.7, industrial: 0.6, beach: 0.7, grove: 0.4, port: 0.45, fuera: 0.6, airport: 0.6, star: 0.15, island: 0.3, southdade: 0.12, cutler: 0.2, aurelia: 0.06 };
const GREEN = { grove: 1, glades: 0.9, southdade: 0.8, star: 0.9, cayo: 0.9, aurelia: 0.95, island: 0.5, keys: 0.6, havana: 0.35, beach: 0.3, midtown: 0.2 };
const EARS = 343; // m/s

// a sound that goes on: starts by itself when it gets loud enough and goes away when it's been quiet for a while
class Loop {
  constructor(A, name, v = 0, out = null) { this.A = A; this.name = name; this.v = v; this.out = out; this.src = null; this.q = 0; this.g0 = -1; this.r0 = -1; }
  set(g, rate = 1, tc = 0.07) {
    const A = this.A, t = A.ctx.currentTime;
    if (g < 0.0015) { g = 0; if (!this.src) return; this.q += A.dt; if (this.q > 3) { this.stop(); return; } } else this.q = 0;
    if (!this.src) {
      const e = A.bank.get(this.name, this.v, 1); if (!e) return; this.e = e;
      const s = this.src = A.ctx.createBufferSource(); s.buffer = e.buf; s.loop = true; if (e.loop) { s.loopStart = e.loop[0]; s.loopEnd = e.loop[1]; }
      this.gain = A.ctx.createGain(); this.gain.gain.value = 0; s.connect(this.gain); this.gain.connect(this.out || A.world); s.playbackRate.value = rate; s.start(t, (e.loop ? e.loop[0] : 0) + Math.random() * 0.8 * ((e.loop ? e.loop[1] - e.loop[0] : e.buf.duration))); this.g0 = this.r0 = -1;
    }
    this.e.used = A.bank.T;
    if (Math.abs(g - this.g0) > 0.004 * (1 + this.g0) || (g === 0 && this.g0)) { this.g0 = g; this.gain.gain.setTargetAtTime(g, t, tc); }
    if (Math.abs(rate - this.r0) > 0.003) { this.r0 = rate; this.src.playbackRate.setTargetAtTime(rate, t, Math.min(tc, 0.05)); }
  }
  stop() { if (!this.src) return; try { this.src.stop(); this.src.disconnect(); this.gain.disconnect(); } catch (e) { /* gone */ } this.src = null; }
}

// what a vehicle sounds like: which engine, how it's pitched, and what else turns
const BIKES = { bmx: null, scooter: ['moped', 1], dirt: ['moped', 0.72], chopper: ['twin', 0.9], naked: ['bike', 0.94], sport: ['bike', 1.04], superbike: ['bike', 1.1], policebike: ['twin', 1.1] };
const BOATS = { speedboat: ['v8', 0.9], skiff: ['outboard', 1.05], sportfish: ['diesel', 0.9], bahia: ['diesel', 0.8], azucena: ['diesel', 0.62], leviathan: ['diesel', 0.5] };
function motorOf(v) {
  if (v.kind === 'car') return [ENG(v.spec.sound), 1]; if (v.kind === 'bike') return v.type in BIKES ? BIKES[v.type] : ['bike', 1];
  if (v.kind === 'boat') return BOATS[v.type] || ['outboard', 1]; if (v.kind === 'tank') return ['diesel', 0.62]; if (v.kind === 'plane' && v.def.prop) return ['prop', 1]; return null;
}
const ENG = (s) => (['i4', 'i6', 'v8', 'v12', 'rotary', 'diesel'].includes(s) ? s : 'i4');
function revs(v) { // where the needle is
  const sp = Math.abs(v.speed || 0) / v.def.max, thr = v.ctrl ? Math.abs(v.ctrl.throttle || 0) : 0;
  if (v.kind === 'car') { if (v.rpm) return v.rpm; const s = v.spec, g = sp * 5, k = g < 1 ? g : 0.42 + (g % 1) * 0.5; return s.idle + (s.redline * 0.8 - s.idle) * clamp(k, 0, 1); }
  if (v.kind === 'bike') { const g = sp * 5, k = g < 1 ? g * 0.9 : 0.5 + (g % 1) * 0.42; return 1300 + 7600 * clamp(Math.max(k, thr * 0.25), 0, 1); }
  if (v.kind === 'plane') return 850 + 2050 * (v.thr || 0); if (v.kind === 'boat') return 800 + 3600 * clamp(sp * 0.75 + thr * 0.3, 0, 1); return 800 + 1700 * clamp(sp * 0.7 + thr * 0.4, 0, 1);
}
class Motor {
  constructor(A, own) {
    this.A = A; this.own = own; const c = A.ctx; this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 9000; this.pan = A.panner(); this.lp.connect(this.pan || A.world); if (this.pan) this.pan.connect(A.world);
    this.kind = null; this.L = {}; this.v = null; this.rpm = 900; this.load = 0;
  }
  loop(k, name, v) { return this.L[k] || (this.L[k] = new Loop(this.A, name, v, this.lp)); }
  hush() { for (const k in this.L) this.L[k].set(0, 1, 0.12); }
  drop() { for (const k in this.L) this.L[k].stop(); this.L = {}; }
  // g: how loud · pan · dop: pitch from moving towards or away · cut: how much of the top is left
  run(v, dt, g, pan = 0, dop = 1, cut = 12000) {
    const A = this.A, t = A.ctx.currentTime, m = v.fly || v.kind === 'heli' ? null : motorOf(v), id = v.kind === 'heli' ? 'heli' : v.kind === 'plane' && !v.def.prop ? 'jet' : m ? m[0] : 'none';
    if (this.v !== v || this.kind !== id) { if (this.kind !== id) this.drop(); this.v = v; this.kind = id; this.rpm = revs(v); }
    this.lp.frequency.setTargetAtTime(cut, t, 0.08); if (this.pan) this.pan.pan.setTargetAtTime(pan, t, 0.06);
    if (id === 'heli') { const s = v.def.fly ? v.spool || 0 : v.destroyed ? 0 : 1, up = v.ctrl && v.ctrl.wheelie ? 1.06 : 1; this.loop('r', 'o:rotor').set(g * 0.95 * Math.min(1, s * 1.3), Math.max(0.2, s) * up * dop); this.loop('t', 'o:turbine').set(g * 0.3 * s, (0.45 + 0.55 * s) * dop); return; }
    if (id === 'jet') { const k = v.thr || 0, big = v.def.len > 25 ? 0.78 : 1; this.loop('j', 'o:jet').set(g * (0.25 + 0.85 * k), (0.6 + 0.55 * k) * big * dop); return; }
    if (!m) { this.hush(); if (v.type === 'bmx' && Math.abs(v.speed) > 0.5) this.loop('c', 'o:chain').set(g * 0.14, clamp(Math.abs(v.speed) / 6, 0.3, 2)); return; }
    const want = revs(v); this.rpm += (want - this.rpm) * Math.min(1, dt * (v.kind === 'car' && v.rpm ? 30 : 7));
    const ld = v.shiftT > 0 ? 0 : v.kind === 'plane' ? v.thr || 0 : v.kind === 'car' && v.thrEff !== undefined ? Math.max(0, v.thrEff) : Math.abs(v.ctrl ? v.ctrl.throttle || 0 : 0.4); this.load += (ld - this.load) * Math.min(1, dt * (ld < this.load ? 16 : 9));
    const r = this.rpm, K = m[1] * dop, h = clamp((r - 1700) / 2900, 0, 1), a = Math.cos(h * Math.PI / 2), b = Math.sin(h * Math.PI / 2), on = Math.sqrt(this.load), off = Math.sqrt(1 - this.load) * 0.62, lo = clamp(r / ELO * K, 0.35, 3.2), hi = clamp(r / EHI * K, 0.3, 2.6), loud = g * (0.62 + 0.38 * clamp(r / 6500, 0, 1));
    this.loop(2, 'e:' + m[0], 2).set(loud * a * (this.own && !A.lite ? on : 0.75 + 0.25 * this.load), lo);
    if (this.own) { this.loop(3, 'e:' + m[0], 3).set(loud * b * (A.lite ? 0.6 + 0.4 * this.load : on), hi); if (!A.lite) { this.loop(0, 'e:' + m[0], 0).set(loud * a * off, lo); this.loop(1, 'e:' + m[0], 1).set(loud * b * off, hi); } }
    if (v.kind === 'tank') this.loop('k', 'o:tracks').set(g * 0.7 * clamp(Math.abs(v.speed) / 4, 0, 1), clamp(Math.abs(v.speed) / 9, 0.3, 1.8));
  }
}

export class Audio {
  constructor() {
    this.ctx = null; this.ready = false; this.radioOn = true; this.voices = 0; this.last = {}; this.dt = 0.016; this.T = 0; this.lite = false; this.feet = new WeakMap();
    const unlock = () => { this.init(); };
    addEventListener('pointerdown', unlock, { once: false, capture: true }); addEventListener('keydown', unlock, { once: false, capture: true });
    for (const k of ['touchend', 'click']) addEventListener(k, unlock, { capture: true, passive: true }); // (iOS only lets sound back in on these)
    bus.on('sound', (name, x, z) => this.play(name, x, z)); bus.on('horn', (v) => this.horn(v)); bus.on('money', (m, n, quiet) => { if (n > 0 && !quiet) this.play('cash'); });
    bus.on('reload', (id, q) => this.reload(id, q)); bus.on('impact', (k, x, y, z) => this.impact(k, x, z)); bus.on('crash', (v, imp) => this.crash(v, imp));
    bus.on('explosion', () => this.duckMusic(0.35, 1.4)); bus.on('land', (v, vy) => { if (vy > 3) this.play(vy > 9 ? 'crash1' : 'thud', v.x, v.z); }); bus.on('bikeLand', (v, w) => { if (w > 3) this.play('thud', v.x, v.z); });
    bus.on('gunshot', (s, x, z, w) => this.whiz(s, x, z, w)); bus.on('enterVehicle', (v) => { if (v && v.kind !== 'heli' && motorOf(v) && !v.engineOn) this.one('starter', { g: 0.3, at: 0.15, v: v.kind === 'boat' || v.kind === 'plane' ? 1 : 0 }); });
    bus.on('hitChar', (c, dmg) => { if (G.player && c === G.player.char && dmg > 4) this.few('grunt', 0.7, () => this.one('grunt', { g: 0.4 })); });
  }

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted') this.ctx.resume().catch(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC || !G.save || !G.camera) return;
    const c = this.ctx = new AC(), gn = (v, to) => { const g = c.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
    const q = (G.quality && G.quality.name) || ''; this.lite = /low/i.test(q) || (G.isTouch && !/high|ultra/i.test(q)); this.max = this.lite ? 26 : 56;
    // everything ends in a limiter, so ten things at once never crackle
    const lim = this.lim = c.createDynamicsCompressor(); lim.threshold.value = -9; lim.knee.value = 6; lim.ratio.value = 14; lim.attack.value = 0.002; lim.release.value = 0.16; lim.connect(c.destination);
    this.master = gn(this.level(), lim); this.sfx = gn(0.7, this.master); this.musicBus = gn(0.45, this.master); this.musicDuck = gn(1, this.musicBus);
    this.mufF = c.createBiquadFilter(); this.mufF.type = 'lowpass'; this.mufF.frequency.value = 20000; this.mufF.connect(this.sfx); this.world = gn(1, this.mufF); // (under water the world goes dull)
    this.scoreOut = gn(1, this.musicDuck); this.radioOut = gn(0, this.musicDuck);
    // one hall for all the music, made up on the spot
    if (!this.lite) { const n = Math.floor(c.sampleRate * 2.1), ir = c.createBuffer(2, n, c.sampleRate); for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); let y = 0; for (let i = 0; i < n; i++) { const t = i / c.sampleRate, a = 0.55 * Math.exp(-t * 2.2) + 0.05; y += (Math.random() * 2 - 1 - y) * a; d[i] = y * Math.exp(-t * 2.9) * (t < 0.012 ? 0 : 1); } } const cv = c.createConvolver(); cv.buffer = ir; this.hall = gn(1); this.hall.connect(cv); cv.connect(this.scoreOut); }
    this.bank = new Bank(c, this.lite, G.R && G.R.mobile); this.setVolume();
    this.bank.prime(['ui', 'click', 'ping', 'door', 'cardoor', 'cash', 'f_stone', 'punch'], 1); this.bank.prime(['pistol', 'tailcity', 'magout', 'magin', 'slide', 'hitmetal', 'hitstone', 'hitbody', 'smg', 'rifle', 'crash1', 'crash2', 'scream', 'wanted', 'glass', 'starter', 'jump', 'land', 'swing', 'shell'], 4); this.bank.prime(['shotgun', 'pump', 'tailroom', 'gunfar', 'explosion', 'heal', 'passed', 'failed', 'busted', 'wasted', 'splash', 'elevator', 'thud', 'hop'], 7);
    // engines + the rest that never stops
    this.mine = new Motor(this, true); this.near = Array.from({ length: this.lite ? 1 : 3 }, () => new Motor(this, false)); this.sirens = Array.from({ length: this.lite ? 1 : 2 }, () => { const p = this.panner(); if (p) p.connect(this.world); return { p, v: null, a: new Loop(this, 'wail', 0, p), b: new Loop(this, 'yelp', 0, p) }; });
    const L = this.L = {}; for (const k of ['tyres', 'skid', 'wash', 'wind', 'air', 'rain', 'fire', 'drone', 'ocean', 'city', 'birds', 'crickets', 'frogs', 'room', 'crowd', 'under']) L[k] = new Loop(this, k === 'air' ? 'wind' : k);
    this.amb = {}; this.ambT = 0; this.nearT = 0; this.gullT = 6; this.boost = 0; this.popT = 0; this.beatT = 0;
    this.band = new Band(this, this.scoreOut); this.radio = new Band(this, this.radioOut); this.director = new Director(this);
    this.ready = true;
  }

  panner() { return this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null; }
  level() { return G.cg && G.cg.quiet ? 0 : 1; } // (0 while CrazyGames has us muted; voice.js turns it down while somebody talks)
  nextTrack() { if (this.director) this.director.nextTrack(); }
  setVolume() {
    if (!this.ctx) return; const s = G.save ? G.save.data.settings : { volume: 0.7, music: 0.45 };
    this.master.gain.cancelScheduledValues(this.ctx.currentTime); this.master.gain.value = this.level(); this.sfx.gain.value = s.volume; this.musicVol = s.music; this.musicBus.gain.value = s.music * 1.15;
  }
  few(k, sec, f) { if (this.T - (this.last[k] === undefined ? -99 : this.last[k]) < sec) return; this.last[k] = this.T; f(); }
  duckMusic(to, back) { if (!this.ready) return; const g = this.musicDuck.gain, t = this.ctx.currentTime; if (this.duckTo !== undefined && this.duckUntil > t && this.duckTo < to) return; this.duckTo = to; this.duckUntil = t + back * 0.5; g.cancelScheduledValues(t); g.setTargetAtTime(to, t, 0.03); g.setTargetAtTime(1, t + 0.12, back / 3); }

  // where a sound comes from: how loud, which side, how dull, how late
  place(x, z, r) {
    const p = G.camera.position, m = G.camera.matrixWorld.elements, dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz); if (d > r) return null;
    const k = 1 - d / r; return { d, g: k * k * (3 - 2 * k) / (1 + d / 38), pan: d < 1 ? 0 : clamp((dx * m[0] + dz * m[2]) / d * Math.min(1, d / 7) * 0.85, -0.85, 0.85), cut: d < 22 ? 0 : Math.max(420, 15000 * Math.exp(-(d - 22) / 95)) };
  }
  // one sound, once. o: g, rate, x, z, r (range), at (s from now), v (which version), ui, late (still worth playing when it was made too late)
  one(name, o = {}) {
    // iPad pauses the audio clock while a voice line plays: anything queued meanwhile would all fire in the same
    // instant when the line ends (one loud beep). Drop one-shots until the clock runs again.
    if (!this.ready || this.ctx.state !== 'running' || this.voices > this.max) return null;
    let pl = null; if (o.x !== undefined) { pl = this.place(o.x, o.z, o.r || 110); if (!pl) return null; }
    const T0 = this.T, e = o.v === undefined ? this.bank.any(name, o.pri || 1, o.again ? null : () => { if (this.T - T0 < 0.35) this.one(name, Object.assign({}, o, { again: 1 })); }) : this.bank.get(name, o.v, 1); if (!e) return null;
    const g = (o.g === undefined ? 0.8 : o.g) * (pl ? pl.g : 1); if (g < 0.003) return null;
    const c = this.ctx, s = c.createBufferSource(), a = c.createGain(); s.buffer = e.buf; s.playbackRate.value = (o.rate || 1) * (o.ui ? 1 : 0.96 + Math.random() * 0.08); a.gain.value = g; let n = s;
    if (pl && pl.cut || o.cut) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = Math.min(o.cut || 2e4, (pl && pl.cut) || 2e4); n.connect(f); n = f; } n.connect(a); n = a;
    if (pl && Math.abs(pl.pan) > 0.05) { const p = this.panner(); if (p) { p.pan.value = pl.pan; n.connect(p); n = p; } } n.connect(o.ui ? this.sfx : this.world);
    const t = c.currentTime + (o.at || 0) + (pl && pl.d > 45 ? Math.min(1.8, pl.d / EARS) : 0); if (o.dur) { a.gain.setValueAtTime(g, t + o.dur * 0.6); a.gain.linearRampToValueAtTime(0, t + o.dur); s.start(t, o.from || 0, o.dur + 0.05); } else s.start(t);
    this.voices++; s.onended = () => { this.voices--; n.disconnect(); }; return s;
  }

  play(name, x, z) {
    if (!this.ready || this.ctx.state !== 'running') return;
    name = SAME[name] || name;
    if (name === 'reload') { this.one('cloth', { g: 0.4 }); this.one('magin', { g: 0.4, at: 0.16 }); this.one('slide', { g: 0.4, at: 0.42 }); return; } // (gear going on)
    if (name === 'skid') { if (G.player && G.player.vehicle && !G.cutscene.active) return; this.one('skid', { g: 0.3, x, z, dur: 0.7, from: 0.5 }); return; } // (your own tyres have a loop)
    if (name === 'alarm' && this.T - (this.last.alarm || -9) < 0.3) return;
    const S = T[name] || { g: 0.5 }; if (this.last[name] !== undefined && this.T - this.last[name] < 0.018 && !S.gun) return; this.last[name] = this.T;
    if (S.gun) { this.gun(name, S, x, z); return; }
    if (name === 'explosion') { const pl = x === undefined ? { d: 0 } : this.place(x, z, S.r); if (!pl) return; if (pl.d < 170) this.one('explosion', { g: 1, x, z, r: 420 }); if (pl.d > 60) this.one('explofar', { g: 0.9, x, z, r: S.r }); if (pl.d < 45) this.one('glass', { g: 0.2, x, z, at: 0.2 }); return; }
    if (name === 'thunder') { this.one('thunder', { g: S.g * (1 - U.uIndoor.value * 0.6), cut: U.uIndoor.value > 0.5 ? 700 : 0 }); return; }
    this.one(name, { g: S.g, x: S.ui ? undefined : x, z, r: S.r, ui: S.ui });
    if (name === 'splash') this.one('bubbles', { g: 0.2, x, z, at: 0.35 }); if (name === 'punch') this.one('swing', { g: 0.2, x, z });
    if (name === 'wanted' || name === 'passed' || name === 'failed' || name === 'busted' || name === 'wasted') this.duckMusic(0.45, 2.2);
  }

  // ---- guns: the shot, what the street does with it, and the brass on the ground
  gun(name, S, x, z) {
    const pl = x === undefined ? { d: 0 } : this.place(x, z, S.r); if (!pl) return; const mine = pl.d < 9 && G.player && !G.player.dead, inside = U.uIndoor.value > 0.5, H = { x, z, r: S.r };
    if (pl.d < 95) this.one(name, Object.assign({ g: S.g }, H)); if (pl.d > 60) this.one('gunfar', Object.assign({ g: S.g * 1.5, rate: name === 'shotgun' ? 0.85 : name === 'smg' ? 1.15 : 1 }, H));
    if (pl.d < 95) this.few('tail', name === 'smg' || name === 'rifle' ? 0.16 : 0.05, () => { const D = this.amb.d, open = D === 'glades' || D === 'southdade' || (this.amb.ocean || 0) > 0.75; this.one(inside ? 'tailroom' : open ? 'tailopen' : 'tailcity', Object.assign({ g: S.g * (inside ? 0.55 : 0.42) }, H)); });
    if (mine) { if (name === 'shotgun') this.one('pump', { g: 0.4, at: 0.34 }); if (name !== 'cannon' && !(G.player && G.player.vehicle)) this.one('shell', { g: 0.1, at: 0.42 + Math.random() * 0.12 + (name === 'shotgun' ? 0.25 : 0), rate: name === 'shotgun' ? 0.6 : 1 }); this.duckMusic(0.72, 0.8); }
  }
  reload(id, q = 1) {
    const Q = { pistol: [['magout', 0.08], ['magin', 0.55], ['slide', 0.86]], smg: [['magout', 0.15], ['magin', 0.75], ['slide', 1.1]], rifle: [['magout', 0.2, 0.88], ['magin', 0.95, 0.85], ['slide', 1.42, 0.9]], shotgun: [0, 1, 2, 3, 4].map((i) => ['magin', 0.12 + i * 0.27, 1.35]).concat([['pump', 1.55]]), rpg: [['grab', 0.2], ['magout', 0.6, 0.6], ['magin', 1.3, 0.55], ['slide', 1.85, 0.7]] }[id] || [['magin', 0.3]];
    this.one('cloth', { g: 0.2 }); for (const [n, at, rate] of Q) this.one(n, { g: 0.42, at: at * q, rate: rate || 1 });
  }
  impact(k, x, z) { if (this.voices > this.max * 0.6) return; if (k === 'body') this.few('ib', 0.03, () => this.play('hitbody', x, z)); else if (k === 'metal') this.few('im', 0.03, () => this.play('hitmetal', x, z)); else this.few('is', 0.05, () => { this.play('hitstone', x, z); if (Math.random() < 0.16) this.play('ricochet', x, z); }); }
  // somebody shot at you and missed
  whiz(s, x, z, w) {
    if (!this.ready || !s || s.isPlayer || w === 'fist' || !G.player) return; const c = G.player.char, d = dist(x, z, c.x, c.z); if (d < 9 || d > 90 || s.yaw === undefined) return;
    const a = Math.atan2(c.x - x, c.z - z) - s.yaw; if (Math.cos(a) > 0.96 && Math.random() < 0.55) this.few('whiz', 0.09, () => this.one('whiz', { g: 0.32, at: d / 700 }));
  }
  crash(v, imp) {
    if (!this.ready || imp < 1.6) return; const own = G.player && v === G.player.vehicle; if (v._cT && this.T - v._cT < 0.16) return; v._cT = this.T;
    const n = imp > 15 ? 'crash3' : imp > 7 ? 'crash2' : 'crash1', g = clamp(0.2 + imp / 16, 0.2, 1) * (own ? 1 : 0.8); if (imp > 1.6) this.one(n, { g, x: v.x, z: v.z, r: 200 }); if (own && imp > 9) { this.one('thud', { g: 0.8 }); this.duckMusic(0.55, 1); }
  }
  horn(v) {
    if (!v) return; const n = v.type === 'icecream' ? 'icecream' : v.kind === 'boat' ? 'hornboat' : v.kind === 'bike' ? 'hornbike' : v.kind === 'tank' || v.def.len > 5.6 ? 'horntruck' : 'horncar';
    this.one(n, { g: 0.42, x: v.x, z: v.z, r: 130, rate: n === 'horncar' ? 0.9 + ((v.id || 0) * 37 % 10) * 0.024 : 1 });
  }

  // the steady hiss of rain (weather.js) and the air rushing past as you fall (moves.js), 0..1, every frame
  rain(k) { this.rainK = k; }
  wind(k) { this.windK = k; }

  // ---------------------------------------------------------------- what's going round all the time
  vehicles(dt) {
    const P = G.player, v = P && P.vehicle, L = this.L, cam = G.camera.position, ps = this.paused ? 0 : 1; let sk = 0, ty = 0, air = 0, wash = 0;
    if (v && !v.destroyed) {
      const sp = Math.abs(v.speed || 0), sea = v.kind === 'boat'; this.mine.run(v, dt, 0.42 * ps);
      if ((v.kind === 'car' || v.kind === 'bike') && v.grounded !== false) { ty = clamp(sp / 40, 0, 1) * 0.16; sk = clamp((v.skid || 0) - 0.15, 0, 1) * 0.42; }
      air = clamp((sp - 14) / 60, 0, 1) * (v.kind === 'bike' ? 0.34 : v.kind === 'plane' ? 0.2 : 0.14); if (sea) wash = clamp(sp / 16, 0, 1) * 0.42 + 0.03;
      this.extras(v, dt, sp);
    } else this.mine.hush();
    L.tyres.set(ty * ps, 0.7 + ty * 4); L.skid.set(sk * ps, 0.92 + clamp(Math.abs((v && v.speed) || 0) / 90, 0, 0.35), 0.04); L.wash.set(wash * ps, 0.8 + wash); L.air.set(Math.max(air, (this.windK || 0) * 0.75) * ps, 0.75 + Math.max(air * 2.2, (this.windK || 0) * 0.7), 0.12);
    // other people's engines: the closest few, higher as they come and lower as they go
    this.nearT -= dt; if (this.nearT <= 0) {
      this.nearT = 0.3; const list = []; for (const o of G.vehicles.list) { if (o === v || o.destroyed || (!o.driver && !(o.spool > 0.1) && !o.remote)) continue; const d = dist(o.x, o.z, cam.x, cam.z), big = o.kind === 'heli' || o.kind === 'plane'; if (d < (big ? 260 : 60)) list.push([big ? d / 4.5 : d, o]); }
      list.sort((a, b) => a[0] - b[0]); const want = list.slice(0, this.near.length).map((q) => q[1]); for (const m of this.near) if (!want.includes(m.for)) m.for = null; for (const o of want) if (!this.near.some((m) => m.for === o)) { const m = this.near.find((q) => !q.for); if (m) m.for = o; }
      const S = []; for (const o of G.vehicles.list) if (o.siren) { const d = dist(o.x, o.z, cam.x, cam.z); if (d < 330) S.push([d, o]); } S.sort((a, b) => a[0] - b[0]); const ws = S.slice(0, this.sirens.length).map((q) => q[1]); for (const s of this.sirens) if (!ws.includes(s.v)) s.v = null; for (const o of ws) if (!this.sirens.some((s) => s.v === o)) { const s = this.sirens.find((q) => !q.v); if (s) s.v = o; }
    }
    const lv = v ? [v.vx || 0, v.vz || 0] : P ? [P.char.vx || 0, P.char.vz || 0] : [0, 0], dop = (o, d) => { const nx = (cam.x - o.x) / (d || 1), nz = (cam.z - o.z) / (d || 1); return clamp(1 + (((o.vx || 0) - lv[0]) * nx + ((o.vz || 0) - lv[1]) * nz) / EARS * 1.3, 0.72, 1.35); };
    for (const m of this.near) { const o = m.for; if (!o || o.destroyed) { m.hush(); continue; } const big = o.kind === 'heli' || o.kind === 'plane', pl = this.place(o.x, o.z, big ? 300 : 70); if (!pl) { m.hush(); continue; } m.run(o, dt, (big ? 0.6 : 0.24) * pl.g * ps * (1 - U.uIndoor.value * 0.7), pl.pan, dop(o, pl.d), Math.min(pl.cut || 9000, big ? 6000 : 3800)); }
    for (const s of this.sirens) { const o = s.v, pl = o && this.place(o.x, o.z, 330); if (!pl || !ps) { s.a.set(0); s.b.set(0); continue; } const g = 0.17 * Math.min(1, pl.g * 1.8) * (1 - U.uIndoor.value * 0.6), y = pl.d < 38 || (this.T + (o.id || 0) * 3) % 14 > 10, r = dop(o, pl.d) * (0.97 + ((o.id || 0) % 5) * 0.015); if (s.p) s.p.pan.setTargetAtTime(pl.pan, this.ctx.currentTime, 0.08); s.a.set(y ? 0 : g, r, 0.1); s.b.set(y ? g : 0, r, 0.1); }
    L.drone.set((G.drones ? G.drones.nearestBuzz() : 0) * 0.16 * ps, 1); let fire = 0; for (const o of G.vehicles.list) if (o.fireT > 0) { const pl = this.place(o.x, o.z, 40); if (pl) fire = Math.max(fire, pl.g); } L.fire.set(fire * 0.4 * ps);
  }
  // gear changes, the turbo letting go, pops from the exhaust
  extras(v, dt, sp) {
    if (v.kind !== 'car' || v.rpm === undefined) return; const s = v.spec, rf = clamp((v.rpm - s.idle) / (s.redline - s.idle), 0, 1), load = v.shiftT > 0 ? 0 : Math.max(0, v.thrEff || 0), was = this.boost;
    if (v.shifted) { v.shifted = 0; this.one('shift', { g: 0.16 }); if (s.turbo && this.boost > 0.4) this.one('blowoff', { g: 0.12 * s.turbo, dur: 0.25 }); }
    const to = s.turbo ? load * Math.min(1, rf * 1.4) : 0; this.boost += (to - this.boost) * Math.min(1, dt * (to > this.boost ? 1.6 : 6)); if (s.turbo && was > 0.55 && load < 0.05 && !this.bov) { this.bov = true; this.one('blowoff', { g: 0.2 * was }); } if (load > 0.3) this.bov = false;
    const pops = { v8: 0.8, rotary: 1, v12: 0.5, i6: 0.3, i4: 0.2 }[s.sound] || 0; this.popT -= dt; if (load < 0.05 && rf > 0.4 && this.popT <= 0 && Math.random() < dt * (5 + 8 * rf) * pops) { this.popT = 0.06; this.one('pop', { g: 0.14 + Math.random() * 0.16 }); }
  }

  surface(c) {
    if (c.swimming) return 'water'; if (c.deck || c.floorRef && c.floorRef.wood) return 'wood'; const P = G.player;
    if (P.interior || U.uIndoor.value > 0.6) { const I = P.interior; if (I && (I === G.bunker.bk || I === G.bunker.sea || I === G.bunker.d1 || (G.moray && I === G.moray.room))) return 'metal'; return G.homes && G.homes.at ? 'wood' : 'stone'; }
    const M = G.map; if (c.y < -0.4 || M.wetAt(c.x, c.z)) return 'water'; for (const p of M.parks) if (c.x > p.x0 && c.x < p.x1 && c.z > p.z0 && c.z < p.z1) return p.court ? 'stone' : 'grass';
    const S = M.sand; if (S && c.x > S.x0 && c.x < S.x1 && c.z > S.z0 && c.z < S.z1) return 'sand'; const D = this.amb.d; if (D === 'cayo') return 'sand';
    if (D === 'glades' || D === 'southdade' || (D && (D[0] === 'k' && D !== 'port'))) { const n = M.nearestRoad(c.x, c.z); if (!n || (n.d === undefined ? 20 : n.d) > 9) return D === 'glades' || D === 'southdade' ? 'grass' : 'sand'; } return 'stone';
  }
  steps(dt) {
    if (this.paused || G.cutscene.active && G.cutscene.black) return; const P = G.player, me = P && P.char, cam = G.camera.position; if (!me) return; let n = 0;
    for (const c of G.allChars()) {
      const own = c === me; if (c.dead || c.hidden || c.vehicle || c.rideVeh) continue; if (!own) { if (n > 5) continue; const dx = c.x - cam.x, dz = c.z - cam.z; if (dx * dx + dz * dz > 150) continue; n++; }
      const F = this.feet.get(c) || {}, S = c.pose, k = Math.floor((S.phase || 0) / Math.PI), sp = Math.hypot(c.vx || 0, c.vz || 0);
      if (own) { // off the ground and back on it
        const up = !c.grounded && !c.swimming && !c.deck; if (up) F.vy = Math.min(F.vy || 0, c.vy || 0); else { if (F.vy < -3.6 && !(G.moves && G.moves.roll)) { this.one('land', { g: clamp(-F.vy / 22, 0.12, 0.6) }); this.one('f_' + this.surface(c), { g: 0.3 }); } F.vy = 0; }
      }
      if (F.k !== undefined && k !== F.k && (sp > 0.4 || S.state === 'swim') && (c.grounded || c.deck || c.swimming || !own)) { if (own && (F.t || 0) < this.T - 0.4) { F.s = this.surface(c); F.t = this.T; } const s = own ? F.s : this.feetOf, g = (c.sneaking ? 0.05 : S.run > 0.5 ? 0.24 : 0.13) * (own ? 1 : 0.55); if (S.state === 'swim') this.one('f_water', { g: 0.22, x: own ? undefined : c.x, z: c.z, r: 14, rate: 0.7 }); else this.one('f_' + (s || 'stone'), { g, x: own ? undefined : c.x, z: c.z, r: 14, rate: S.run > 0.5 ? 1.05 : 0.95 }); }
      F.k = k; this.feet.set(c, F); if (own) this.feetOf = F.s;
    }
  }

  ambience(dt) {
    const A = this.amb, L = this.L, cam = G.camera.position, P = G.player, inn = U.uIndoor.value, night = U.uNight.value, ps = this.paused ? 0.35 : 1, sub = !!(G.sea && G.sea.dive) || !!(P && P.interior && G.bunker && P.interior === G.bunker.sea);
    this.ambT -= dt; if (this.ambT <= 0) {
      this.ambT = 0.8; const M = G.map, x = cam.x, z = cam.z; let w = 0; for (const [r, k] of [[14, 1], [45, 0.8], [100, 0.45]]) for (let i = 0; i < 8; i++) { const a = i * 0.785; if (!M.onLand(x + Math.sin(a) * r, z + Math.cos(a) * r)) w += k / 8; } A.d = district(x, z); A.ocean = Math.min(1, w / 1.5); A.wet = !!M.wetAt(x, z) || A.d === 'glades';
      A.city = CITY[A.d] || 0; A.green = GREEN[A.d] !== undefined ? GREEN[A.d] : A.d[0] === 'k' ? 0.6 : 0.1; if (!M.onLand(x, z)) { A.city *= 0.4; A.green = 0; } A.high = clamp((cam.y - 45) / 160, 0, 1); A.club = !!(G.homes && G.homes.club && P && P.interior === G.homes.club);
    }
    const out = (1 - inn * 0.93) * ps * (sub ? 0 : 1), low = 1 - A.high * 0.9, fast = P && P.vehicle ? 1 - clamp(Math.abs(P.vehicle.speed) / 45, 0, 0.7) : 1;
    L.ocean.set((A.ocean || 0) * 0.3 * out * low, 1, 0.6); L.city.set((A.city || 0) * (0.2 - night * 0.07) * out * low, 1, 0.6); L.birds.set((A.green || 0) * (1 - night) * 0.13 * out * low * fast * (1 - (this.rainK || 0)), 1, 0.8); L.crickets.set(night * (0.25 + (A.green || 0)) * (1 - (A.city || 0) * 0.75) * 0.13 * out * low * fast, 1, 0.8); L.frogs.set(A.wet ? (0.25 + night * 0.75) * 0.3 * out * low * fast : 0, 1, 0.8);
    L.wind.set(((A.high || 0) * 0.35 + (A.ocean || 0) * 0.03) * out, 0.8, 0.5); L.rain.set((this.rainK || 0) * 0.42 * ps, 0.9 + (this.rainK || 0) * 0.15, 0.4); L.room.set(inn * (A.club ? 0 : 0.09) * ps * (sub ? 0 : 1), 1, 0.4); L.crowd.set(A.club ? 0.3 * ps : 0, 1, 0.5); L.under.set(sub ? 0.5 * ps : 0, 1, 0.3);
    const cut = sub ? 650 : 20000; if (cut !== this.cut) { this.cut = cut; this.mufF.frequency.setTargetAtTime(cut, this.ctx.currentTime, 0.12); }
    this.gullT -= dt; if (this.gullT <= 0) { this.gullT = rand(5, 17); if ((A.ocean || 0) > 0.35 && night < 0.4 && inn < 0.4 && !sub && !this.paused) { const a = Math.random() * 6.28, r = rand(15, 60); this.one('gull', { g: 0.3, x: cam.x + Math.sin(a) * r, z: cam.z + Math.cos(a) * r, r: 110 }); } }
    // nearly out: you hear your own heart
    if (P && P.state === 'alive' && P.char.health < 28 && !this.paused) { this.beatT -= dt; if (this.beatT <= 0) { this.beatT = 0.72 + P.char.health / 70; this.one('heartbeat', { g: 0.55 * (1 - P.char.health / 45), ui: 1 }); } }
  }

  update(dt) {
    if (!this.ready) return; this.dt = dt; this.T += dt; this.bank.update(dt); if (this.ctx.state !== 'running') return;
    this.paused = !!(G.ui && G.ui.dialogOpen && G.paused) || !!G.paused; this.vehicles(dt); this.steps(dt); this.ambience(dt); this.director.update(dt); this.band.update(); this.radio.update();
  }
}
