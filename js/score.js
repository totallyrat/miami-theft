// The band: plays a score (scores.js) and slides between its versions without a seam. All versions of a score run on one
// clock, in one key: a change waits for the next bar (or the next beat when it's urgent), then some players come in and
// others stop. The ones that play in both just carry on. Nothing in here knows about the game; director.js gives the orders.
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const pc = (s) => (PC[s[0]] + (s[1] === '#' ? 1 : s[1] === 'b' ? -1 : 0) + 12) % 12;
export const midi = (s) => { const m = /^([A-G][b#]?)(-?\d)$/.exec(s); return PC[m[1][0]] + (m[1][1] === '#' ? 1 : m[1][1] === 'b' ? -1 : 0) + (+m[2] + 1) * 12; };
const Q = { '': [0, 4, 7], m: [0, 3, 7], 5: [0, 7], sus2: [0, 2, 7], sus4: [0, 5, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], m9: [3, 7, 10, 14], maj9: [4, 7, 11, 14], 9: [4, 7, 10, 14], 13: [4, 10, 14, 21], '7#9': [4, 10, 15], '7b9': [4, 7, 10, 13], m6: [0, 3, 7, 9], 6: [0, 4, 7, 9], dim: [0, 3, 6], dim7: [0, 3, 6, 9], aug: [0, 4, 8], add9: [0, 2, 4, 7], madd9: [0, 2, 3, 7], m11: [3, 10, 14, 17], mM7: [0, 3, 7, 11], phr: [0, 1, 7] };
// a chord by its name, with its notes inside one octave: that way every chord lies close to the one before it
export function chord(name, win = 55, low = 31) {
  const m = /^([A-G][b#]?)([^/]*)(?:\/([A-G][b#]?))?$/.exec(name), r = pc(m[1]), q = Q[m[2]]; if (!q) throw new Error('chord ' + name); const inW = (p, w) => w + ((p - w) % 12 + 12) % 12;
  return { t: [...new Set(q.map((x) => inW(r + x, win)))].sort((a, b) => a - b), b: inW(m[3] ? pc(m[3]) : r, low), r: inW(r, low) };
}
const LONG = new Set(['strings', 'horn', 'brass', 'choir', 'pad', 'glassy', 'flute', 'mute', 'lead', 'reese', 'sub']);        // these hold
const SHUT = new Set(['synbass', 'ebass', 'upright', 'muted']);                                                              // these stop when the note does
const ATK = { strings: 0.14, horn: 0.05, brass: 0.015, choir: 0.35, pad: 0.4, glassy: 0.5, flute: 0.04, mute: 0.02, lead: 0.008, reese: 0.012, sub: 0.01 }, REL = { strings: 0.28, pad: 0.6, choir: 0.5, glassy: 0.8, horn: 0.16, flute: 0.12, sub: 0.05, reese: 0.06, lead: 0.08, brass: 0.08, mute: 0.08 };

// a part's pattern, one letter per step: drums 1-9 (how hard), x = 8, X = 10 · notes: 0-9 a note of the chord, b its bass,
// B an octave up, f the fifth, a = a step into the next chord, - holds on · c: the whole chord · m: a tune, "D5/4 -/2 F5/2"
function compile(p, steps) {
  const ev = new Map(), add = (s, e) => { if (!ev.has(s)) ev.set(s, []); ev.get(s).push(e); }; let L = steps;
  const line = (str, mk) => { const s = str.replace(/[ |]/g, ''); L = s.length; for (let i = 0; i < L; i++) { const c = s[i]; if (c === '.' || c === '-') continue; let n = 1; while (i + n < L && s[i + n] === '-') n++; add(i, mk(c, n, i)); } };
  const vel = (i) => (i % 4 === 0 ? 0.9 : i % 2 === 0 ? 0.78 : 0.68);
  if (p.d) line(p.d, (c) => ({ k: 'd', v: c === 'X' ? 1.15 : c === 'x' ? 0.9 : +c / 9 }));
  else if (p.a) line(p.a, (c, n, i) => ({ k: c, len: n, v: p.v ? +p.v.replace(/[ |]/g, '')[i % p.v.replace(/[ |]/g, '').length] / 9 : vel(i) }));
  else if (p.c) line(p.c, (c, n) => ({ k: 'c', len: n, v: c === 'X' ? 1.1 : c === 'x' ? 0.85 : +c / 9 }));
  else if (p.m) { let s = 0; for (const tk of p.m.trim().split(/\s+/)) { if (tk === '|') continue; const [n, l] = tk.split('/'), len = +l; if (n !== '-') add(s, { k: 'm', n: midi(n), len, v: vel(s) }); s += len; } L = Math.ceil(s / steps) * steps; }
  return { p, ev, L };
}
const DONE = new Map();
export function prepare(S) {
  if (DONE.has(S)) return DONE.get(S);
  const steps = S.steps || 16, C = { S, steps, layers: {}, vars: {}, progs: {}, ins: new Set() };
  for (const k in S.prog) C.progs[k] = S.prog[k].split(/\s+/).filter((x) => x && x !== '|').map((n) => chord(n, S.win || 55, S.low || 31));
  for (const k in S.layers) { const ps = [].concat(S.layers[k]); C.layers[k] = ps.map((p) => compile(p, steps)); for (const p of ps) C.ins.add(p.i); }
  for (const k in S.vars) { const v = S.vars[k], on = {}; for (const w of v.on.trim().split(/\s+/)) { const [n, g] = w.split(':'); if (!C.layers[n]) throw new Error(`${k}: no layer ${n}`); on[n] = (g === undefined ? 1 : +g) * ((S.trim && S.trim[k]) || 1); } C.vars[k] = Object.assign({}, v, { on }); }
  DONE.set(S, C); return C;
}

export class Band {
  constructor(A, out, hall) { this.A = A; this.out = out; this.hall = hall === undefined ? A.hall : hall; this.cur = null; this.next = null; this.voices = 0; this.old = []; this.ahead = 0.3; this.vol = 1; this.max = A.lite ? 34 : 110; }
  get playing() { return this.cur ? this.cur.C.S.id : null; }
  get part() { return this.cur ? (this.cur.want || this.cur.v) : null; }
  prime(S, pri = 3) { this.A.bank.prime([...prepare(S).ins].map((i) => 'i:' + i), pri); }
  ready(S, vr) { const C = prepare(S), v = C.vars[vr]; return Object.keys(v.on).every((l) => C.layers[l].every((q) => this.A.bank.ready(q.p.i))); }

  // go to this version of this score. o.now: on the spot · o.fast: on the next beat · otherwise on the next bar
  play(S, vr, o = {}) {
    const c = this.cur; if (c && c.C.S === S) { this.next = null; if ((c.want || c.v) !== vr) { c.want = vr; c.fast = !!(o.fast || o.now); } return; }
    if (this.next && this.next.S === S) { this.next.vr = vr; Object.assign(this.next.o, o); return; }
    this.next = { S, vr, o: Object.assign({}, o), at: this.A.ctx.currentTime }; this.prime(S, 1);
  }
  stop(fade = 1.2) { this.next = null; if (this.cur) this.leave(this.cur, this.A.ctx.currentTime + 0.02, fade); this.cur = null; }

  leave(c, t, tau) { c.bus.gain.cancelScheduledValues(t); c.bus.gain.setTargetAtTime(0, t, Math.max(0.02, tau / 3)); c.end = t + tau * 2.2 + 0.4; this.old.push(c); }
  open(S, vr, t) {
    const x = this.A.ctx, C = prepare(S), gn = (v, to) => { const g = x.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }, c = { C, L: {}, v: null, want: vr, t0: t, st: 0, at: t, bpm: S.bpm, fast: true, form: S.form ? 0 : -1, tr: 0 };
    c.bus = gn((S.g || 1) * this.vol, this.out); c.lp = x.createBiquadFilter(); c.lp.type = 'lowpass'; c.lp.frequency.value = 18000; c.lp.connect(c.bus);
    if (this.hall) { c.rev = gn((S.g || 1) * this.vol * 0.55, this.hall); } const dl = c.dl = x.createDelay(1.5); dl.delayTime.value = 60 / S.bpm / 4 * (S.echo || 3); const fb = gn(0.36, dl), out = gn(0.55, c.lp); dl.connect(fb); dl.connect(out);
    for (const k in C.layers) { const g = gn(0), sus = C.layers[k].some((q) => LONG.has(q.p.i)); g.connect(c.lp); const p0 = C.layers[k][0].p; if (c.rev) { const s = gn(p0.rev === undefined ? (sus ? 0.5 : 0.22) : p0.rev, c.rev); g.connect(s); } if (p0.del) g.connect(gn(p0.del, dl)); c.L[k] = { g, to: 0, sus, parts: C.layers[k] }; }
    if (S.form) c.want = S.form[0][0]; return c;
  }
  // some come in, some stop, whoever plays in both carries on
  turn(c, t, st) {
    const v = c.C.vars[c.want] || c.C.vars[Object.keys(c.C.vars)[0]], was = c.v; c.v = c.want; c.want = null; c.vAt = st; c.def = v; c.tr = v.tr || 0;
    for (const k in c.L) { const L = c.L[k], g = v.on[k] || 0; if (g === L.to) continue; const up = g > L.to, off = L.to === 0; L.to = g; L.g.gain.cancelScheduledValues(t); L.g.gain.setTargetAtTime(g, t, up ? (L.sus && was ? 0.3 : 0.012) : L.sus ? 0.45 : 0.1); if (off && g && was) this.join(c, L, t, st); }
    c.lp.frequency.cancelScheduledValues(t); c.lp.frequency.setTargetAtTime(v.lp || 18000, t, 0.25); if (v.hit && was) for (const h of [].concat(v.hit)) this.note(h, 60, t, 0, 0.8, c, c.hits || (c.hits = this.side(c)));
    if (v.bpm) c.bpm = v.bpm;
  }
  side(c) { const g = this.A.ctx.createGain(); g.gain.value = 0.6; g.connect(c.lp); if (c.rev) { const s = this.A.ctx.createGain(); s.gain.value = 0.4; g.connect(s); s.connect(c.rev); } return { g }; }
  // coming in halfway through a held note: pick it up from there
  join(c, L, t, st) { for (const q of L.parts) { if (!LONG.has(q.p.i)) continue; for (let b = 1; b < c.C.steps * 2; b++) { const e = q.ev.get(((st - b) % q.L + q.L) % q.L); if (!e) continue; for (const x of e) if (x.len > b) this.event(c, L, q.p, Object.assign({}, x, { len: x.len - b }), t, st); break; } } }

  update() {
    const now = this.A.ctx.currentTime; this.sched(now + this.ahead, now);
    for (let i = this.old.length - 1; i >= 0; i--) if (now > this.old[i].end) { const c = this.old[i]; this.old.splice(i, 1); try { c.bus.disconnect(); if (c.rev) c.rev.disconnect(); } catch (e) { /* gone */ } }
  }
  // write down everything up to this moment
  sched(until, now) {
    const n = this.next; if (n && !this.cur) { if (n.o.now || this.ready(n.S, n.vr) || now - n.at > 5) { this.next = null; this.cur = this.open(n.S, n.vr, now + 0.05); } }
    const c = this.cur; if (!c) return; const sp = 60 / c.bpm / (c.C.S.div || 4);
    while (this.cur === c && c.at < until) {
      const t = c.at, st = c.st, pos = st % c.C.steps, beat = c.C.S.beat || 4, step = 60 / c.bpm / (c.C.S.div || 4); if (t < now - 0.03) { c.at += step; c.st++; continue; } // (the game hung for a moment: stay on the beat)
      const N = this.next; if (N && (N.o.now || (N.o.fast ? pos % beat === 0 : pos === 0)) && (N.o.now || this.ready(N.S, N.vr) || now - N.at > 5)) { this.next = null; const at = N.o.now ? Math.max(now + 0.03, Math.min(t, now + 0.06)) : t; this.leave(c, at, N.o.now || N.o.fast ? 0.7 : 2.4); this.cur = this.open(N.S, N.vr, at); return this.sched(until, now); }
      if (c.def && c.def.bars && !c.want && st - c.vAt >= c.def.bars * c.C.steps) { if (c.def.next === 'end') { this.leave(c, t, 4); this.cur = null; this.ended = c.C.S.id; return; } if (c.def.next) { c.want = c.def.next; c.fast = true; } }
      if (c.form >= 0 && c.def && st - c.vAt >= c.C.S.form[c.form][1] * c.C.steps) { c.form = (c.form + 1) % c.C.S.form.length; if (c.form === 0) { this.turns = (this.turns || 0) + 1; if (c.C.S.once) { this.leave(c, t, 5); this.cur = null; this.ended = c.C.S.id; return; } } c.want = c.C.S.form[c.form][0]; if (c.want === c.v) { c.want = null; c.vAt = st; } }
      if (c.want && (!c.def || pos === 0 || (c.fast && pos % beat === 0)) && (!c.def || c.fast || this.ready(c.C.S, c.want) || pos === 0)) { const W = c.C.vars[c.want]; if (W && c.def && W.rise && !c.rose) { /* came too late for a run-up */ } c.rose = false; this.turn(c, t, st); }
      // a run-up into the next version when there's time for one
      else if (c.want && !c.rose && !c.fast && pos >= c.C.steps / 2 && c.C.vars[c.want] && c.C.vars[c.want].rise) { c.rose = true; const left = (c.C.steps - pos) * step; this.note('rise', 60, t, 0, 0.5, c, c.hits || (c.hits = this.side(c)), Math.max(0, 2 - left)); }
      const sw = pos % 2 && c.C.S.swing ? c.C.S.swing * step : 0; for (const k in c.L) { const L = c.L[k]; if (!L.to) continue; for (const q of L.parts) { const e = q.ev.get(st % q.L); if (e) for (const x of e) this.event(c, L, q.p, x, t + sw, st); } }
      c.at += step; c.st++;
    }
    void sp;
  }
  event(c, L, p, e, t, st) {
    const S = c.C.S, per = S.per || 1, bar = Math.floor(st / c.C.steps), P = c.C.progs[(c.def && c.def.prog) || 'a'] || c.C.progs.a, H = P[Math.floor(bar / per) % P.length], o = (p.o || 0) * 12 + c.tr, stp = 60 / c.bpm / (S.div || 4), hum = 0.94 + Math.random() * 0.12, v = e.v * hum * (p.g === undefined ? 0.6 : p.g), at = t + (p.i === 'kick' ? 0 : Math.random() * 0.005) + (p.lag || 0), len = (e.len || 1) * stp * (p.hold || 0.96);
    if (p.every && bar % p.every !== (p.on || 0)) return;
    if (e.k === 'd') { this.note(p.i, 60 + (p.o || 0) * 12 + (p.n || 0), at, 0, v, c, L, 0, p.pan); return; }
    if (e.k === 'c') { const T = this.A.lite ? H.t.slice(0, 3) : H.t; T.forEach((m, i) => this.note(p.i, m + o, at + i * (p.strum || 0), len, v / Math.sqrt(T.length) * 1.25, c, L, 0, p.pan === undefined && !LONG.has(p.i) ? (i / (T.length - 1 || 1) - 0.5) * 0.5 : p.pan)); return; }
    if (e.k === 'm') { this.note(p.i, e.n + o, at, len, v, c, L, 0, p.pan); return; }
    let m; if (e.k === 'b') m = H.b; else if (e.k === 'B') m = H.b + 12; else if (e.k === 'f') m = H.r + 7; else if (e.k === 'a') { const X = P[Math.floor(bar / per + 1 / per) % P.length]; m = X.b + (X.b > H.b ? -1 : 1); } else { const i = +e.k; m = H.t[i % H.t.length] + 12 * Math.floor(i / H.t.length); }
    this.note(p.i, m + o, at, len, v, c, L, 0, p.pan);
  }
  note(ins, m, t, len, v, c, L, from = 0, pan) {
    const A = this.A, x = A.ctx; if (this.voices > this.max && v < 0.5) return; const r = A.bank.root(ins, m), e = A.bank.get('i:' + ins, r, 1); if (!e) return;
    const s = x.createBufferSource(), g = x.createGain(); s.buffer = e.buf; s.playbackRate.value = Math.pow(2, (m - r) / 12); s.connect(g); let n = g; if (pan && A.panner) { const p = A.panner(); if (p) { p.pan.value = pan; g.connect(p); n = p; } } n.connect(L.g);
    if (LONG.has(ins)) { const a = Math.min(ATK[ins] || 0.02, len * 0.6 + 0.01), q = REL[ins] || 0.12; if (e.loop) { s.loop = true; s.loopStart = e.loop[0]; s.loopEnd = e.loop[1]; } g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.setValueAtTime(v, Math.max(t + a, t + len)); g.gain.setTargetAtTime(0, Math.max(t + a, t + len) + 0.001, q / 2.2); s.start(t, a > 0.1 ? 0.3 : 0); s.stop(t + Math.max(a, len) + q * 3); }
    else { g.gain.setValueAtTime(v, t); if (len && SHUT.has(ins)) { g.gain.setValueAtTime(v, t + len); g.gain.setTargetAtTime(0, t + len + 0.001, 0.03); s.start(t, from); s.stop(t + len + 0.25); } else s.start(t, from); }
    this.voices++; s.onended = () => { this.voices--; n.disconnect(); };
  }
}
