// The sound bank: has sounds made (synth.js, in a worker where there is one) and keeps them ready to play. The ones
// nobody has used for a while go again when there are too many, so an old tablet never fills up.
import { COUNT, ROOTS, SR } from './synth.js';

export class Bank {
  constructor(ctx, lite, phone) {
    this.ctx = ctx; this.lite = lite; this.map = new Map(); this.queue = []; this.busy = 0; this.bytes = 0; this.cap = (lite ? 26 : phone ? 42 : 80) * 1e6; this.id = 0; this.jobs = new Map(); this.workers = []; this.T = 0;
    const n = lite || (navigator.hardwareConcurrency || 2) < 6 ? 1 : 2;
    try { for (let i = 0; i < n; i++) { const w = new Worker(new URL('./synthworker.js', import.meta.url), { type: 'module' }); w.onmessage = (e) => { w.ok = true; w.job = 0; this.done(e.data[0], e.data[1]); }; w.onerror = () => this.noWorker(); this.workers.push(w); } } catch (e) { this.workers = []; }
  }
  // no worker here (an old browser): make them one by one between frames instead
  noWorker() { if (!this.workers.length) return; for (const w of this.workers) w.terminate(); this.workers = []; for (const j of this.jobs.values()) this.queue.unshift(j); this.jobs.clear(); }
  entry(name, v) { const k = name + ':' + v; let e = this.map.get(k); if (!e) this.map.set(k, e = { k, name, v, buf: null, asked: false, used: this.T, loop: null, cb: null }); return e; }
  // the sound if it's ready; otherwise it's ordered (pri: 0 = now, 9 = some time) and you get null
  get(name, v = 0, pri = 2, cb = null) { const e = this.entry(name, v); e.used = this.T; if (e.buf) return e; if (cb) e.cb = cb; if (!e.asked) { e.asked = true; e.pri = pri; this.queue.push(e); this.sort = true; } else if (e.pri > pri) { e.pri = pri; this.sort = true; } return null; }
  any(name, pri, cb) { const n = COUNT[name]; if (!n) return null; let r = null; const s = Math.floor(Math.random() * n); for (let i = 0; i < n && !r; i++) { const e = this.map.get(name + ':' + (s + i) % n); if (e && e.buf) { e.used = this.T; r = e; } } if (!r) return this.get(name, s, pri, cb); const q = this.entry(name, s); if (!q.buf) this.get(name, s, Math.max(4, pri)); return r; }
  // the nearest note this instrument was made at
  root(ins, m) { const R = ROOTS[ins]; let b = R[0]; for (const r of R) if (Math.abs(r - m) < Math.abs(b - m)) b = r; return b; }
  prime(names, pri = 5) { for (const n of names) { if (n.startsWith('i:')) { for (const r of ROOTS[n.slice(2)]) this.get(n, r, pri); } else for (let i = 0; i < (COUNT[n] || 1); i++) this.get(n, i, pri); } }
  ready(ins) { return ROOTS[ins].every((r) => { const e = this.map.get('i:' + ins + ':' + r); return e && e.buf; }); }
  mono(n) { return this.lite && !/^(explosion|thunder|tail|wasted|passed)/.test(n); }
  done(id, r) { const e = this.jobs.get(id); if (!e) return; this.jobs.delete(id); this.store(e, r); this.pump(); }
  store(e, r) {
    if (!r) return;
    const b = this.ctx.createBuffer(r.ch.length, r.ch[0].length, r.sr); r.ch.forEach((c, i) => (b.copyToChannel ? b.copyToChannel(c, i) : b.getChannelData(i).set(c)));
    e.buf = b; e.loop = r.loop || null; e.size = r.ch.length * r.ch[0].length * 4; this.bytes += e.size; e.used = this.T; if (e.cb) { const f = e.cb; e.cb = null; f(e); }
    if (this.bytes > this.cap) this.tidy();
  }
  tidy() { const old = [...this.map.values()].filter((e) => e.buf && this.T - e.used > 25).sort((a, b) => a.used - b.used); for (const e of old) { if (this.bytes < this.cap * 0.85) break; this.bytes -= e.size; this.map.delete(e.k); } }
  pump() {
    if (this.sort) { this.sort = false; this.queue.sort((a, b) => a.pri - b.pri); }
    for (const w of this.workers) { if (w.job || !this.queue.length) continue; const e = this.queue.shift(); w.job = ++this.id; w.at = this.T; this.jobs.set(w.job, e); w.postMessage([w.job, e.name, e.v, this.mono(e.name)]); }
  }
  update(dt) {
    this.T += dt; this.pump();
    for (const w of this.workers) if (!w.ok && w.job && this.T - w.at > 6) { this.noWorker(); break; } // (never answered)
    if (!this.workers.length && this.queue.length && !this.lazy) { // on the main thread: one at a time, with a breath in between
      this.lazy = true; const go = () => { this.lazy = false; const e = this.queue.shift(); if (!e || !this.render) { if (e) this.queue.unshift(e); return; } let r = null; try { r = this.render(e.name, e.v); } catch (x) { /* silent */ } if (r && this.mono(e.name) && r.ch.length > 1) r.ch.length = 1; this.store(e, r); };
      if (!this.render) import('./synth.js').then((m) => { this.render = m.render; }); if (window.requestIdleCallback) window.requestIdleCallback(go, { timeout: 300 }); else setTimeout(go, 60);
    }
  }
}
export { SR };
