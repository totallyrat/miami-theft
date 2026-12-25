// All audio is synthesised with WebAudio: zero sound files to download.
import { G, bus, clamp, dist } from './game.js';

export class Audio {
  constructor() {
    this.ctx = null;
    this.ready = false;
    this.radioOn = true;
    const unlock = () => { this.init(); };
    addEventListener('pointerdown', unlock, { once: false, capture: true });
    addEventListener('keydown', unlock, { once: false, capture: true });
    for (const k of ['touchend', 'click']) addEventListener(k, unlock, { capture: true, passive: true }); // (iOS only lets sound back in on these)
    bus.on('sound', (name, x, z) => this.play(name, x, z));
    bus.on('horn', (v) => this.horn(v));
    bus.on('money', (m, n, quiet) => { if (n > 0 && !quiet) this.play('cash'); });
  }

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted') this.ctx.resume().catch(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain(); this.master.connect(ctx.destination);
    this.sfx = ctx.createGain(); this.sfx.connect(this.master);
    this.musicGain = ctx.createGain(); this.musicGain.gain.value = 0; this.musicGain.connect(this.master);
    this.setVolume();
    // white noise buffer shared by everything noisy
    const len = ctx.sampleRate * 1.5;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    // engine: firing-frequency saw + a sub-octave through a load-dependent lowpass, a "lope" LFO for V8 burble,
    // intake roar (filtered noise), a turbo whistle and tyre squeal
    const E = this.eng = { o1: ctx.createOscillator(), o2: ctx.createOscillator(), o3: ctx.createOscillator(), f: ctx.createBiquadFilter(), am: ctx.createGain(), g: ctx.createGain(),
      lfo: ctx.createOscillator(), lfoG: ctx.createGain(), sub: ctx.createGain(), hi: ctx.createGain(),
      nz: ctx.createBufferSource(), nzF: ctx.createBiquadFilter(), nzG: ctx.createGain(),
      tb: ctx.createOscillator(), tbG: ctx.createGain(), sq: ctx.createBufferSource(), sqF: ctx.createBiquadFilter(), sqG: ctx.createGain() };
    E.o1.type = 'sawtooth'; E.o2.type = 'square'; E.o3.type = 'sawtooth'; E.lfo.type = 'sine'; E.tb.type = 'sine';
    E.f.type = 'lowpass'; E.f.frequency.value = 400; E.f.Q.value = 2.2;
    E.g.gain.value = 0; E.am.gain.value = 1; E.lfoG.gain.value = 0; E.sub.gain.value = 0.5; E.hi.gain.value = 0.25;
    E.o1.connect(E.f); E.o2.connect(E.sub); E.sub.connect(E.f); E.o3.connect(E.hi); E.hi.connect(E.f);
    E.f.connect(E.am); E.am.connect(E.g); E.g.connect(this.sfx);
    E.lfo.connect(E.lfoG); E.lfoG.connect(E.am.gain);
    E.nz.buffer = this.noise; E.nz.loop = true; E.nzF.type = 'bandpass'; E.nzF.Q.value = 1.2; E.nzG.gain.value = 0;
    E.nz.connect(E.nzF); E.nzF.connect(E.nzG); E.nzG.connect(this.sfx);
    E.tbG.gain.value = 0; E.tb.connect(E.tbG); E.tbG.connect(this.sfx);
    E.sq.buffer = this.noise; E.sq.loop = true; E.sqF.type = 'bandpass'; E.sqF.frequency.value = 2300; E.sqF.Q.value = 6; E.sqG.gain.value = 0;
    E.sq.connect(E.sqF); E.sqF.connect(E.sqG); E.sqG.connect(this.sfx);
    for (const o of [E.o1, E.o2, E.o3, E.lfo, E.nz, E.tb, E.sq]) o.start();
    this.boost = 0; this.popT = 0;
    // siren
    this.sir = { o: ctx.createOscillator(), g: ctx.createGain() };
    this.sir.o.type = 'triangle'; this.sir.g.gain.value = 0;
    this.sir.o.connect(this.sir.g); this.sir.g.connect(this.sfx); this.sir.o.start();
    // drone buzz
    this.buzz = { o: ctx.createOscillator(), g: ctx.createGain() };
    this.buzz.o.type = 'sawtooth'; this.buzz.o.frequency.value = 140; this.buzz.g.gain.value = 0;
    this.buzz.o.connect(this.buzz.g); this.buzz.g.connect(this.sfx); this.buzz.o.start();
    this.ready = true;
    this.radio = new Radio(ctx, this.musicGain, this.noise);
  }

  level() { return G.cg && G.cg.quiet ? 0 : G.save ? G.save.data.settings.volume : 0.7; } // (0 while CrazyGames has us muted)
  nextTrack() { const r = this.radio; if (!r) return; const q = NEXT[r.set = ((r.set || 0) + 1) % NEXT.length]; r.prog = q[0]; r.lead = q[1]; }
  setVolume() {
    if (!this.ctx) return;
    const s = G.save ? G.save.data.settings : { volume: 0.7, music: 0.45 };
    this.master.gain.value = this.level();
    this.musicVol = s.music;
  }

  env(g, t, a, peak, dec) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
  }
  noiseBurst(t, dur, freq, q, vol, type = 'bandpass') {
    const ctx = this.ctx;
    const s = ctx.createBufferSource(); s.buffer = this.noise;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain();
    s.connect(f); f.connect(g); g.connect(this.sfx);
    this.env(g, t, 0.003, vol, dur);
    s.start(t, Math.random() * 0.5, dur + 0.1);
    return f;
  }
  tone(t, type, f0, f1, dur, vol) {
    const ctx = this.ctx;
    const o = ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(f1, 1), t + dur);
    const g = ctx.createGain();
    o.connect(g); g.connect(this.sfx);
    this.env(g, t, 0.005, vol, dur);
    o.start(t); o.stop(t + dur + 0.05);
  }

  // the steady hiss of rain (weather.js calls this every frame with 0..1)
  rain(k) {
    if (!this.ready || this.ctx.state !== 'running') return;
    if (!this.rainG) {
      if (k < 0.01) return;
      const s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.rainG = this.ctx.createGain();
      s.buffer = this.noise; s.loop = true; f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 0.35; g.gain.value = 0;
      s.connect(f); f.connect(g); g.connect(this.sfx); s.start(); this.rainF = f;
    }
    if (Math.abs(k - (this.rainK || 0)) > 0.02 || k === 0 && this.rainK) { this.rainK = k; this.rainG.gain.setTargetAtTime(k * 0.13, this.ctx.currentTime, 0.4); this.rainF.frequency.setTargetAtTime(700 + k * 1300, this.ctx.currentTime, 0.4); }
  }

  // the air rushing past when you fall or hang under the parachute (moves.js, 0..1)
  wind(k) {
    if (!this.ready || this.ctx.state !== 'running') return;
    if (!this.windG) {
      if (k < 0.02) return;
      const s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.windG = this.ctx.createGain();
      s.buffer = this.noise; s.loop = true; f.type = 'bandpass'; f.frequency.value = 400; f.Q.value = 0.6; g.gain.value = 0;
      s.connect(f); f.connect(g); g.connect(this.sfx); s.start(); this.windF = f;
    }
    if (Math.abs(k - (this.windK || 0)) > 0.02 || k === 0 && this.windK) { this.windK = k; this.windG.gain.setTargetAtTime(Math.min(1, k) * 0.34, this.ctx.currentTime, 0.12); this.windF.frequency.setTargetAtTime(300 + k * 900, this.ctx.currentTime, 0.15); }
  }

  play(name, x, z) {
    // iPad pauses the audio clock while a voice line plays: anything queued meanwhile would all fire in the same
    // instant when the line ends (one loud beep). Drop one-shots until the clock runs again.
    if (!this.ready || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    let vol = 1;
    if (x !== undefined && G.player) {
      const d = dist(x, z, G.camera.position.x, G.camera.position.z);
      vol = clamp(1 - d / 140, 0, 1);
      if (vol <= 0.02) return;
    }
    switch (name) {
      case 'pistol': this.noiseBurst(t, 0.12, 1800, 0.7, 0.6 * vol); this.tone(t, 'square', 180, 60, 0.08, 0.25 * vol); break;
      case 'smg': this.noiseBurst(t, 0.07, 2200, 0.8, 0.45 * vol); break;
      case 'rifle': this.noiseBurst(t, 0.1, 1400, 0.6, 0.55 * vol); this.tone(t, 'sawtooth', 140, 50, 0.07, 0.2 * vol); break;
      case 'shotgun': this.noiseBurst(t, 0.28, 900, 0.5, 0.8 * vol); this.tone(t, 'square', 110, 40, 0.15, 0.3 * vol); break;
      case 'rocket': this.noiseBurst(t, 0.6, 600, 0.4, 0.4 * vol, 'lowpass'); break;
      case 'cannon': this.noiseBurst(t, 0.7, 300, 0.4, 1.0 * vol, 'lowpass'); this.tone(t, 'sine', 90, 30, 0.5, 0.6 * vol); break;
      case 'explosion': this.noiseBurst(t, 1.3, 260, 0.3, 1.0 * vol, 'lowpass'); this.tone(t, 'sine', 70, 25, 0.9, 0.7 * vol); break;
      case 'punch': this.noiseBurst(t, 0.06, 500, 1, 0.4 * vol, 'lowpass'); break;
      case 'whoosh': { const f = this.noiseBurst(t, 1.1, 300, 0.7, 0.55 * vol); f.frequency.setValueAtTime(240, t); f.frequency.exponentialRampToValueAtTime(2600, t + 0.42); f.frequency.exponentialRampToValueAtTime(320, t + 1.1); this.tone(t, 'sine', 70, 190, 0.7, 0.2); break; } // the race camera taking off
      case 'cut': this.noiseBurst(t, 0.13, 2400, 0.7, 0.22 * vol); break;
      case 'racebeep': this.tone(t, 'square', 523, 523, 0.16, 0.16); this.tone(t, 'sine', 1046, 1046, 0.22, 0.16); break;
      case 'racego': this.tone(t, 'square', 1046, 1046, 0.5, 0.18); this.tone(t, 'sawtooth', 1568, 1568, 0.45, 0.06); this.noiseBurst(t, 0.5, 900, 0.5, 0.25); break;
      case 'gate': this.tone(t, 'triangle', 988, 988, 0.08, 0.2); this.tone(t + 0.07, 'triangle', 1480, 1480, 0.14, 0.18); break;
      case 'posup': this.tone(t, 'triangle', 660, 990, 0.12, 0.22); break;
      case 'posdown': this.tone(t, 'triangle', 520, 330, 0.16, 0.2); break;
      case 'clap': this.noiseBurst(t, 0.045, 1900, 0.9, 0.75 * vol); this.noiseBurst(t + 0.008, 0.09, 900, 0.7, 0.4 * vol); break; // two palms
      case 'grab': this.noiseBurst(t, 0.16, 900, 0.8, 0.3 * vol, 'lowpass'); this.noiseBurst(t + 0.12, 0.3, 420, 1.2, 0.16 * vol, 'lowpass'); break;
      case 'snap': this.noiseBurst(t, 0.03, 2600, 1.4, 0.5 * vol); this.noiseBurst(t + 0.025, 0.05, 1200, 1, 0.4 * vol); break;
      case 'thud': this.noiseBurst(t, 0.14, 180, 0.8, 0.5 * vol, 'lowpass'); break;
      case 'click': this.tone(t, 'square', 1200, 1200, 0.02, 0.15); break;
      case 'reload': this.tone(t, 'square', 700, 700, 0.03, 0.15); this.tone(t + 0.25, 'square', 900, 900, 0.03, 0.15); break;
      case 'cash': this.tone(t, 'square', 1318, 1318, 0.07, 0.18); this.tone(t + 0.08, 'square', 1760, 1760, 0.18, 0.18); break;
      case 'ping': this.tone(t, 'sine', 880, 880, 0.12, 0.3); this.tone(t + 0.12, 'sine', 1320, 1320, 0.2, 0.3); break;
      case 'ring': for (let i = 0; i < 6; i++) { this.tone(t + i * 0.07, 'sine', i % 2 ? 1180 : 1480, i % 2 ? 1180 : 1480, 0.06, 0.12); } break;
      case 'elevator': this.tone(t, 'sine', 1046, 1046, 0.5, 0.18); this.tone(t + 0.25, 'sine', 784, 784, 0.7, 0.16); break;
      case 'door': this.noiseBurst(t, 1.2, 180, 0.6, 0.25, 'lowpass'); break;
      case 'cuff': this.tone(t, 'square', 2200, 1800, 0.05, 0.12); this.tone(t + 0.12, 'square', 2200, 1800, 0.05, 0.12); break;
      case 'skid': this.noiseBurst(t, 0.25, 1400, 3, 0.12 * vol); break;
      case 'ui': this.tone(t, 'sine', 660, 660, 0.04, 0.12); break;
      case 'heal': this.tone(t, 'sine', 520, 1040, 0.3, 0.2); break;
      case 'wanted': this.tone(t, 'square', 440, 440, 0.12, 0.12); this.tone(t + 0.15, 'square', 330, 330, 0.2, 0.12); break;
      case 'wasted': this.tone(t, 'sawtooth', 300, 60, 1.6, 0.3); break;
      case 'busted': this.tone(t, 'square', 600, 600, 0.2, 0.2); this.tone(t + 0.25, 'square', 450, 450, 0.4, 0.2); break;
      case 'passed': [523, 659, 784, 1046].forEach((f, i) => this.tone(t + i * 0.12, 'square', f, f, 0.25, 0.15)); break;
      case 'failed': [400, 300, 200].forEach((f, i) => this.tone(t + i * 0.2, 'sawtooth', f, f, 0.3, 0.15)); break;
      case 'drill': this.tone(t, 'sawtooth', 900 + Math.random() * 200, 800, 0.15, 0.08); this.noiseBurst(t, 0.1, 4000, 2, 0.1); break;
      case 'vault': this.tone(t, 'sine', 120, 60, 1.2, 0.5); this.noiseBurst(t, 0.8, 300, 0.5, 0.4, 'lowpass'); break;
      case 'spray': this.noiseBurst(t, 1.0, 5000, 0.5, 0.3, 'highpass'); break;
      case 'splash': this.noiseBurst(t, 0.8, 800, 0.4, 0.6 * vol, 'lowpass'); break;
      case 'bubbles': for (let i = 0; i < 9; i++) { const f = 240 + Math.random() * 520; this.tone(t + i * 0.045 + Math.random() * 0.04, 'sine', f, f * 1.9, 0.05, 0.07 * vol); } break;
      case 'breath': this.noiseBurst(t, 0.9, 700, 0.8, 0.05 * vol, 'bandpass'); for (let i = 0; i < 7; i++) { const f = 180 + Math.random() * 300; this.tone(t + 0.9 + i * 0.09 + Math.random() * 0.05, 'sine', f, f * 1.7, 0.06, 0.035 * vol); } break;
      case 'crash': this.noiseBurst(t, 0.3, 400, 0.6, 0.7 * vol, 'lowpass'); this.noiseBurst(t, 0.15, 3000, 1, 0.3 * vol); break;
      case 'hop': this.noiseBurst(t, 0.13, 520, 0.8, 0.34 * vol, 'lowpass'); this.noiseBurst(t + 0.03, 0.1, 1500, 0.7, 0.1 * vol); break;
      case 'rattle': for (const [d, f] of [[0, 3100], [0.05, 4200], [0.11, 3600]]) this.noiseBurst(t + d, 0.07, f, 5, 0.16 * vol); this.noiseBurst(t, 0.12, 420, 0.8, 0.16 * vol, 'lowpass'); break;
      case 'chute': { const f = this.noiseBurst(t, 0.9, 500, 0.6, 0.75); f.frequency.setValueAtTime(1500, t); f.frequency.exponentialRampToValueAtTime(260, t + 0.45); this.noiseBurst(t + 0.28, 0.35, 240, 0.7, 0.9, 'lowpass'); this.tone(t + 0.28, 'sine', 90, 45, 0.3, 0.45); break; }
      case 'drop': this.tone(t, 'sine', 300, 150, 0.2, 0.3); break;
      case 'scream': this.tone(t, 'sawtooth', 900, 1200, 0.4, 0.06 * vol); break;
      case 'glass': this.noiseBurst(t, 0.18, 4200, 0.7, 0.55 * vol, 'highpass'); this.noiseBurst(t + 0.02, 0.1, 900, 1, 0.3 * vol, 'lowpass');
        for (let i = 0; i < 5; i++) this.tone(t + 0.06 + i * 0.05 + Math.random() * 0.03, 'sine', 3200 + Math.random() * 2600, 2900 + Math.random() * 2000, 0.06, 0.05 * vol); break;
      case 'alarm': this.tone(t, 'square', 1250, 1250, 0.22, 0.07 * vol); this.tone(t + 0.25, 'square', 950, 950, 0.22, 0.07 * vol); break;
      case 'thunder': this.noiseBurst(t, 3.2, 120, 0.4, 0.8, 'lowpass'); this.noiseBurst(t + 0.15, 1.6, 340, 0.4, 0.35, 'lowpass'); this.tone(t, 'sine', 55, 24, 2.4, 0.3); break;
      case 'pick': this.tone(t, 'square', 2600 + Math.random() * 600, 2400, 0.015, 0.06); break;
    }
  }

  // per-engine character: cylinders (firing frequency), sub-octave weight, V8 lope, brightness, intake noise
  engine(v, t, dt) {
    const E = this.eng;
    const set = (p, val, tc = 0.04) => p.setTargetAtTime(val, t, tc);
    if (v && !v.destroyed && v.def.fly) { // the rotor: a turbine whine under a blade chop that speeds up as it spools
      const s = v.spool || 0, load = v.ctrl.wheelie ? 1 : 0.4;
      set(E.o1.frequency, 55 + s * 50, 0.2); set(E.o2.frequency, 28 + s * 24, 0.2); set(E.o3.frequency, 600 + s * 900, 0.3);
      set(E.sub.gain, 0.6); set(E.hi.gain, 0.12); set(E.f.frequency, 380 + s * 700 + load * 200, 0.15);
      set(E.g.gain, 0.02 + s * (0.06 + load * 0.03), 0.15);
      set(E.lfo.frequency, 1.5 + s * 16, 0.2); set(E.lfoG.gain, 0.85 * s, 0.2);
      set(E.nzG.gain, 0.025 * s); set(E.nzF.frequency, 1800); set(E.tbG.gain, 0); set(E.sqG.gain, 0, 0.1);
      return;
    }
    if (!v || v.destroyed || v.kind === 'heli') { set(E.g.gain, 0, 0.1); set(E.nzG.gain, 0, 0.1); set(E.tbG.gain, 0, 0.1); set(E.sqG.gain, 0, 0.1); set(E.lfoG.gain, 0); return; }
    const thr = Math.abs(v.ctrl.throttle);
    if (v.kind !== 'car' || v.rpm === undefined) {
      // bikes, the tank and planes keep a simple voice
      const sp = Math.abs(v.speed) / v.def.max, bike = v.kind === 'bike', plane = v.kind === 'plane';
      const rpm = plane ? 0.2 + (v.thr || 0) * 0.8 : 0.25 + ((sp * 4) % 1) * 0.6 + thr * 0.15;
      const base = plane ? (v.def.prop ? 38 : 90) : bike ? (v.type === 'bmx' ? 0 : 70) : v.type === 'tank' ? 35 : 50;
      set(E.o1.frequency, base * (1 + rpm * 2.2)); set(E.o2.frequency, base * 0.5 * (1 + rpm * 2.2) * 1.01); set(E.o3.frequency, base * 2 * (1 + rpm * 2.2));
      set(E.f.frequency, 300 + rpm * 1400); set(E.g.gain, base ? 0.07 + thr * 0.05 : 0, 0.08); set(E.lfoG.gain, 0);
      set(E.nzG.gain, plane && !v.def.prop ? 0.05 * (v.thr || 0) : 0); set(E.nzF.frequency, 1400); set(E.tbG.gain, 0); set(E.sqG.gain, 0, 0.1);
      return;
    }
    const sp = v.spec, P = PROFILES[sp.sound] || PROFILES.i4;
    const rf = Math.max(0, Math.min(1.05, (v.rpm - sp.idle) / (sp.redline - sp.idle)));
    const load = v.shiftT > 0 ? 0.1 : Math.max(0, v.thrEff || 0);
    const fire = Math.max(18, v.rpm / 60 * P.cyl / 2);
    set(E.o1.frequency, fire, 0.03); set(E.o2.frequency, fire * 0.5 * 1.006, 0.03); set(E.o3.frequency, fire * 2.01, 0.03);
    set(E.sub.gain, P.sub); set(E.hi.gain, P.hi * (0.4 + 0.6 * rf));
    set(E.f.frequency, (260 + rf * 1500 * (0.45 + 0.55 * load)) * P.bright, 0.05);
    // V8 lope at low revs
    set(E.lfo.frequency, fire / 4); set(E.lfoG.gain, P.lope * Math.max(0, 1 - rf * 1.6));
    const off = load < 0.05 && rf > 0.35;
    let vol = 0.05 + 0.055 * load + 0.03 * rf;
    if (off) vol *= 0.6;
    if (v.shifted) { v.shifted = 0; E.g.gain.cancelScheduledValues(t); E.g.gain.setValueAtTime(vol * 0.35, t); if (sp.turbo && this.boost > 0.4) this.blowOff(t, 0.35); }
    set(E.g.gain, vol, 0.06);
    // intake roar
    set(E.nzF.frequency, fire * 3.2 * P.bright); set(E.nzG.gain, (0.004 + 0.03 * load * rf) * P.noise, 0.08);
    // turbo: spools with load and revs, whistles, and blows off when you lift
    const tgt = sp.turbo ? load * Math.min(1, rf * 1.4) : 0;
    const was = this.boost;
    this.boost += (tgt - this.boost) * Math.min(1, dt * (tgt > this.boost ? 1.6 : 6));
    if (sp.turbo && was > 0.55 && load < 0.05 && !this.bov) { this.blowOff(t, was); this.bov = true; }
    if (load > 0.3) this.bov = false;
    set(E.tb.frequency, 2200 + this.boost * 4200 * (sp.turbo === 2 ? 1.15 : 1)); set(E.tbG.gain, this.boost * 0.014 * sp.turbo);
    // overrun pops and crackles
    this.popT -= dt;
    if (off && P.pops && this.popT <= 0 && Math.random() < dt * (6 + 8 * rf) * P.pops) { this.popT = 0.05; this.noiseBurst(t, 0.05, 900, 1.5, 0.12 * P.pops, 'lowpass'); }
    // tyre squeal
    const sk = v.grounded ? Math.max(0, (v.skid || 0) - 0.15) : 0;
    set(E.sqF.frequency, 2000 + Math.sin(t * 13) * 250 + Math.abs(v.speed) * 6); set(E.sqG.gain, sk * 0.05, 0.05);
  }
  blowOff(t, k) { this.noiseBurst(t, 0.35, 3500, 1.2, 0.09 * k, 'highpass'); }

  horn(v) {
    if (!this.ready || !v || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const d = dist(v.x, v.z, G.camera.position.x, G.camera.position.z);
    const vol = clamp(1 - d / 90, 0, 1) * 0.15;
    if (vol < 0.01) return;
    if (v.type === 'icecream') { [784, 659, 784, 880, 784, 659].forEach((f, i) => this.tone(t + i * 0.15, 'triangle', f, f, 0.14, vol * 1.4)); return; }
    this.tone(t, 'square', 392, 392, 0.35, vol); this.tone(t, 'square', 494, 494, 0.35, vol * 0.8);
  }

  update(dt) {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    const P = G.player;
    const v = P && P.vehicle;
    // engine
    this.engine(v, t, dt);
    // sirens: loudest nearby
    let best = 0;
    if (G.vehicles) for (const o of G.vehicles.list) {
      if (!o.siren) continue;
      const d = dist(o.x, o.z, G.camera.position.x, G.camera.position.z);
      best = Math.max(best, clamp(1 - d / 160, 0, 1));
    }
    const wail = 650 + Math.sin(t * 2.2) * 300;
    this.sir.o.frequency.setTargetAtTime(wail, t, 0.03);
    this.sir.g.gain.setTargetAtTime(best * 0.07, t, 0.1);
    // drones
    const dr = G.drones ? G.drones.nearestBuzz() : 0;
    this.buzz.g.gain.setTargetAtTime(dr * 0.04, t, 0.1);
    // radio while driving, the stereo at home, and the house set in UNDR (unless a YouTube track is playing)
    const H = G.homes, inClub = !!(H && H.club && G.player.interior === H.club);
    const atHome = !!(this.homeRadio && H && H.at && H.at.dest.k === 'unit');
    const on = (v && this.radioOn && (v.kind !== 'heli' || v.def.fly)) || (inClub && !this.clubYT) || atHome;
    this.radio.bpm = inClub ? 124 : 104;
    const want = on ? this.musicVol * (inClub ? 1.5 : 1) : 0;
    this.musicGain.gain.setTargetAtTime(want * 0.5, t, 0.4);
    if (want > 0 || this.musicGain.gain.value > 0.01) this.radio.schedule();
  }
}

// engine characters: cyl = firing pulses per two revolutions, sub = low octave weight, hi = harmonic buzz,
// lope = V8 burble, bright = filter scale, noise = intake roar, pops = overrun crackle
const PROFILES = {
  i4: { cyl: 4, sub: 0.35, hi: 0.35, lope: 0, bright: 1.15, noise: 1, pops: 0.2 },
  i6: { cyl: 6, sub: 0.3, hi: 0.3, lope: 0, bright: 1.25, noise: 0.8, pops: 0.3 },
  v8: { cyl: 8, sub: 0.75, hi: 0.18, lope: 0.45, bright: 0.85, noise: 1.2, pops: 0.8 },
  v12: { cyl: 12, sub: 0.25, hi: 0.4, lope: 0, bright: 1.4, noise: 0.9, pops: 0.5 },
  rotary: { cyl: 4, sub: 0.15, hi: 0.55, lope: 0, bright: 1.7, noise: 1.1, pops: 1 },
  diesel: { cyl: 4, sub: 0.6, hi: 0.15, lope: 0.15, bright: 0.7, noise: 1.6, pops: 0 },
};

// the DJ's other records: chords and a lead line each
const NEXT = [
  [[[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]], [76, 74, 72, 69, 72, 74, 76, 79, 81, 79, 76, 74, 72, 74, 72, 69]],
  [[[50, 53, 57], [58, 62, 65], [53, 57, 60], [48, 52, 55]], [74, 77, 81, 77, 74, 72, 74, 77, 79, 77, 74, 72, 69, 72, 74, 74]],
  [[[52, 55, 59], [48, 52, 55], [55, 59, 62], [50, 54, 57]], [71, 76, 79, 83, 79, 76, 74, 76, 78, 76, 74, 71, 69, 71, 74, 76]],
  [[[53, 56, 60], [49, 53, 56], [56, 60, 63], [51, 55, 58]], [72, 75, 77, 80, 77, 75, 72, 75, 80, 79, 77, 75, 72, 70, 68, 72]],
];
// ---------------------------------------------------------------- "Vice FM": endless procedural synthwave
class Radio {
  constructor(ctx, out, noise) {
    this.ctx = ctx; this.out = out; this.noise = noise;
    this.bpm = 104; this.step = 0; this.next = 0;
    this.prog = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]]; // Am F C G
    this.lead = [76, 74, 72, 69, 72, 74, 76, 79, 81, 79, 76, 74, 72, 74, 72, 69];
    this.song = 0;
  }
  m2f(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  note(t, type, f, dur, vol, cutoff = 2000) {
    const c = this.ctx;
    const o = c.createOscillator(); o.type = type; o.frequency.value = f;
    const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = cutoff;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(fl); fl.connect(g); g.connect(this.out);
    o.start(t); o.stop(t + dur + 0.05);
  }
  schedule() {
    const c = this.ctx;
    if (this.next < c.currentTime) this.next = c.currentTime + 0.05;
    const s16 = 60 / this.bpm / 4;
    while (this.next < c.currentTime + 0.25) {
      const t = this.next, st = this.step;
      const bar = Math.floor(st / 16) % 4, pos = st % 16;
      const chord = this.prog[(bar + this.song) % 4];
      // bass: driving 8ths
      if (pos % 2 === 0) this.note(t, 'sawtooth', this.m2f(chord[0] - 24 + (pos % 8 === 6 ? 12 : 0)), s16 * 1.8, 0.16, 500);
      // arp
      this.note(t, 'square', this.m2f(chord[pos % 3] + 12 + (pos % 6 > 2 ? 12 : 0)), s16 * 0.9, 0.035, 2400);
      // pad at bar start
      if (pos === 0) for (const n of chord) { this.note(t, 'sawtooth', this.m2f(n) * 1.003, s16 * 16, 0.025, 1200); this.note(t, 'sawtooth', this.m2f(n) * 0.997, s16 * 16, 0.025, 1200); }
      // lead every other phrase
      if (Math.floor(st / 64) % 2 === 1 && pos % 4 === 0) this.note(t, 'triangle', this.m2f(this.lead[(st / 4 | 0) % 16]), s16 * 3.5, 0.06, 3000);
      // drums
      if (pos % 4 === 0) { const o = c.createOscillator(); const g = c.createGain(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.15); g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.2); o.connect(g); g.connect(this.out); o.start(t); o.stop(t + 0.25); }
      if (pos % 8 === 4) { const s = c.createBufferSource(); s.buffer = this.noise; const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1800; const g = c.createGain(); g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.18); s.connect(f); f.connect(g); g.connect(this.out); s.start(t, Math.random(), 0.2); }
      if (pos % 2 === 1) { const s = c.createBufferSource(); s.buffer = this.noise; const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7000; const g = c.createGain(); g.gain.setValueAtTime(0.06, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.05); s.connect(f); f.connect(g); g.connect(this.out); s.start(t, Math.random(), 0.06); }
      this.step++;
      if (this.step % 256 === 0) { this.song = (this.song + 1) % 4; this.bpm = 96 + Math.floor(Math.random() * 16); }
      this.next += s16;
    }
  }
}
