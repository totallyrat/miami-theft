// A server that outlives its host. Everything goes through a public relay (relay.js); one player's device runs the room
// (roomcore.js) and is the host, but the server belongs to the code, not to that device.
//
//  <base>/r        the room itself: the host's heartbeat every 2 s (who's in, who could take over), and "I'm leaving"
//  <base>/a        what the host tells everybody (bundled, so the relay sees a few messages a second and not hundreds)
//  <base>/c/<id>   what the host tells one player
//  <base>/h/<id>   what players tell the host
//  <base>/j        a newcomer with only the code
//
// The host goes: on purpose (it names who's next), by closing the page (the relay tells everybody), or without a word (the
// heartbeat stops). Everybody waits a moment in case it comes back. Then whoever is first in line carries on as the host with
// the same code, the same players and the same gangs, under a higher number (the term). Two hosts at once sort themselves out:
// the higher term wins, then the lower id. If nobody can, the game says so (net.js) and this keeps listening for a while, so
// that anyone who takes over later gets everybody back.
import { Relay, BROKERS } from './relay.js';
import { RoomCore, PROTOCOL, MAX_PLAYERS } from './roomcore.js';
import { safeName } from './names.js';

export const TOPIC = 'miamitheft/v3/', LISTING = TOPIC + 'pub';
const BEAT = 2000, QUIET = 7000, GONE = 14000, STEP = 2200, LIMBO = 180000;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const parse = (s) => { try { const w = JSON.parse(s); return w && typeof w === 'object' ? w : null; } catch (e) { return null; } };
const isId = (s) => typeof s === 'string' && /^[a-z0-9]{2,16}$/.test(s);
export function makeCode() { const a = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; let s = ''; for (let i = 0; i < 4; i++) s += a[(Math.random() * a.length) | 0]; return s; }

// a clock that keeps going when the tab is in the background (browsers slow a page's own timers down there, not a worker's)
export function ticker(ms, fn) {
  let w = null, u = null; const t = setInterval(fn, ms);
  try { u = URL.createObjectURL(new Blob([`setInterval(() => postMessage(0), ${ms})`], { type: 'text/javascript' })); w = new Worker(u); w.onmessage = fn; w.onerror = () => { w = null; }; } catch (e) { w = null; }
  return () => { clearInterval(t); if (w) w.terminate(); if (u) URL.revokeObjectURL(u); };
}

export class Session {
  // net: the game's side of it (net.js): can(), seed(), hello(), onMessage(), and what to tell the player
  constructor(net, code, pub) {
    this.net = net; this.code = code; this.base = TOPIC + code; this.me = 'p' + Math.random().toString(36).slice(2, 10); this.pub = !!pub;
    this.relay = null; this.idx = 0; this.up = false; this.downT = 0; this.upT = 0;
    this.isHost = false; this.hostId = null; this.term = 0; this.roster = []; this.banned = new Set();
    this.room = null; this.seen = new Map(); this.cans = new Map(); this.out = []; this.outT = 0;
    this.lost = null; this.limbo = null; this.queue = []; this.heard = Date.now(); this.dead = false;
    this.beatT = this.keepT = this.adT = this.pingT = this.helloT = 0; this.last = Date.now();
    this.side = new Map(); this.stop = ticker(500, () => this.tick());
  }
  get will() { return { topic: this.base + '/r', text: JSON.stringify({ w: this.me }) }; }

  // ------------------------------------------------------------ getting in
  async create() {
    let last = null;
    for (let i = 0; i < BROKERS.length && !this.dead; i++) try { const r = await Relay.reach(BROKERS[i], 5000, this.will); this.attach(r, i); break; } catch (e) { last = e; }
    if (!this.up) { this.close(); throw new Error('Could not reach the multiplayer relay (are you offline?)'); }
    this.rule(null);
  }
  // the host sits on one of the relays: knock on all of them at once, the first answer is it
  async join() {
    const got = await this.search(13000, (topic, w) => topic === this.base + '/c/' + this.me && w.m && (w.m.t === 'welcome' || w.m.t === 'full') && w, (r) => r.publish(this.base + '/j', JSON.stringify({ f: this.me, c: this.net.can(), m: this.net.hello() })));
    if (!got || !got.hit) { this.close(); throw new Error(got ? (got.all ? 'No game found with code ' + this.code : `Couldn't get through to ${this.code}. Try again in a moment`) : 'Could not reach the multiplayer relay (are you offline?)'); }
    const w = got.hit; this.hostId = w.h; this.term = +w.e || 0; this.attach(got.relay, got.idx); this.follow(w, true); this.net.onMessage(w.m); for (const [t, x] of got.held) this.hear(t, x);
  }
  // open every relay, listen on each, and stop at the first message `want` likes. No match: the first relay in line that's up
  async search(ms, want, knock) {
    const open = [], order = [this.idx, ...BROKERS.map((_, i) => i).filter((i) => i !== this.idx)]; let hit = null, res; const found = new Promise((r) => { res = r; });
    const tries = order.map((i) => Relay.reach(BROKERS[i], ms - 1000, this.will).then((relay) => {
      if (hit || this.dead) { relay.close(); return; }
      const o = { relay, idx: i, held: [] }; open.push(o); relay.onclose = () => { const n = open.indexOf(o); if (n >= 0) open.splice(n, 1); };
      relay.onmessage = (topic, text) => { const w = parse(text); if (hit) { if (hit.o === o) o.held.push([topic, text]); return; } const m = w && want(topic, w); if (m) { hit = { o, m }; res(); } };
      for (const t of ['/r', '/a', '/c/' + this.me]) relay.subscribe(this.base + t);
      if (knock) { knock(relay); const k = setInterval(() => { if (hit || this.dead || !open.includes(o)) clearInterval(k); else knock(relay); }, 1200); o.k = k; }
    }).catch(() => {}));
    await Promise.race([found, wait(ms), Promise.all(tries).then(() => (open.length ? new Promise(() => {}) : null))]);
    const o = hit ? hit.o : order.map((i) => open.find((q) => q.idx === i)).find(Boolean);
    const all = open.length === BROKERS.length; for (const q of open) { clearInterval(q.k); if (q !== o) { q.relay.close(); } }
    if (!hit) hit = { m: null }; if (this.dead && o) { o.relay.close(); return null; }
    return o ? { relay: o.relay, idx: o.idx, hit: hit.m, held: o.held, all } : null;
  }
  attach(relay, idx) {
    this.relay = relay; this.idx = idx; this.up = true; this.upT = this.heard = Date.now();
    relay.onmessage = (topic, text) => this.hear(topic, text);
    relay.onclose = () => { if (this.relay !== relay) return; this.relay = null; this.up = false; this.downT = Date.now(); if (!this.dead) { if (!this.isHost && !this.limbo) this.lose('me'); this.relink(); } };
    for (const t of ['/r', '/a', '/c/' + this.me, '/h/' + this.me]) relay.subscribe(this.base + t);
  }
  say(topic, w) { if (this.relay) this.relay.publish(this.base + topic, JSON.stringify(w)); }

  // ------------------------------------------------------------ being the host
  // seed: the players and gangs of a server that's already going (null: a new one)
  rule(seed) {
    this.isHost = true; this.hostId = this.me; this.lost = null; this.seen.clear(); this.out.length = 0;
    const room = this.room = new RoomCore((id, m) => this.tell(id, m)); room.all = (m, not) => this.tellAll(m, not);
    this.raw = (m) => { if (this.room) this.room.handle(this.me, m); };
    if (this.relay) { this.relay.unsubscribe(this.base + '/a'); this.relay.subscribe(this.base + '/j'); this.relay.subscribe(LISTING + '/q'); }
    if (seed) { room.load(seed); for (const id of room.players.keys()) if (id !== this.me) this.seen.set(id, Date.now()); }
    if (!room.players.has(this.me)) { room.addClient(this.me); this.beat(); this.raw(this.net.hello()); }
    this.beat(); this.advert();
  }
  beat() {
    if (!this.isHost) return; this.beatT = Date.now();
    this.roster = [...this.room.players.values()].filter((p) => p.ready).map((p) => [p.id, p.id === this.me ? this.net.can() : this.cans.get(p.id) || 0]);
    this.say('/r', { h: this.me, e: this.term, p: this.roster, x: [...this.banned], u: this.pub ? 1 : 0 });
  }
  tell(id, m) { if (id === this.me) this.net.onMessage(m); else this.say('/c/' + id, { h: this.me, e: this.term, m }); }
  tellAll(m, not) {
    if (not !== this.me) this.net.onMessage(m);
    if (!this.seen.size) return; this.out.push(not ? [m, not] : [m]);
    if (Date.now() - this.outT >= this.gap) this.flush(); else if (!this.outW) this.outW = setTimeout(() => this.flush(), this.gap);
  }
  get gap() { return this.idx === 0 ? 45 : 95; } // (the spare relays drop what comes faster than about ten a second)
  flush() { clearTimeout(this.outW); this.outW = 0; this.outT = Date.now(); if (this.out.length) { this.say('/a', { h: this.me, e: this.term, l: this.out }); this.out = []; } }
  // from a player
  onPlayer(w, door) {
    const id = w.f; if (!this.isHost || !isId(id) || id === this.me) return;
    if (this.banned.has(id)) { this.tell(id, { t: 'kicked' }); return; }
    const t = w.m && w.m.t; if (t === 'bye') { this.drop(id); return; }
    if (!this.seen.has(id)) { if (t !== 'hello') { if (!door) this.tell(id, { t: 'again' }); return; } if (this.seen.size > MAX_PLAYERS + 4) return; this.room.addClient(id); }
    this.seen.set(id, Date.now()); if (w.c !== undefined) this.cans.set(id, +w.c || 0);
    if (w.m) this.room.handle(id, w.m); if (t === 'hello') this.beat(); if (this.out.length && Date.now() - this.outT >= this.gap) this.flush();
  }
  drop(id) { if (this.seen.delete(id)) { this.room.removeClient(id); this.beat(); } }
  kick(id) { this.tell(id, { t: 'kicked' }); this.banned.add(id); this.drop(id); }
  // the public list: it says so every few seconds, and at once when somebody asks who's there
  advert(gone) {
    if (!this.relay || !this.isHost || (!this.pub && !gone)) return; this.adT = Date.now();
    const out = (t) => { this.relay.publish(LISTING, t); for (const r of this.side.values()) if (r) r.publish(LISTING, t); };
    if (gone) { out(JSON.stringify({ v: PROTOCOL, c: this.code, x: 1 })); return; }
    // with as many of the open jobs as fit: a longer advert isn't read by anybody (hear, below)
    const { o, ...a } = this.net.advert(), m = Object.assign({ v: PROTOCOL, c: this.code, m: MAX_PLAYERS }, a); let text = JSON.stringify(m);
    for (let i = 0; i < o.length; i++) { m.o = o.slice(0, i + 1); const t = JSON.stringify(m); if (t.length > 395) break; text = t; }
    out(text);
  }
  // the other relays hear about a public server too: whoever can't get through to ours right away still sees it in the list
  echo() {
    if (!this.isHost || !this.pub || this.dead) { this.hush(); return; }
    BROKERS.forEach((url, i) => {
      if (i === this.idx || this.side.has(i)) return; this.side.set(i, null);
      Relay.reach(url, 8000).then((r) => {
        if (this.dead || !this.isHost || !this.pub || this.side.get(i) !== null) { r.close(); return; }
        this.side.set(i, r); r.onclose = () => { if (this.side.get(i) === r) this.side.delete(i); }; r.onmessage = () => this.asked(); r.subscribe(LISTING + '/q'); this.asked();
      }, () => setTimeout(() => { if (this.side.get(i) === null) this.side.delete(i); }, 15000));
    });
  }
  hush() { if (!this.side.size) return; for (const r of this.side.values()) if (r) { r.onclose = null; r.close(); } this.side.clear(); }
  asked() { if (this.isHost && this.pub && Date.now() - this.adT > 900) { this.adT = Date.now(); setTimeout(() => this.advert(), Math.random() * 250); } }
  setPublic(on) { this.pub = !!on; this.advert(!on); if (!on) setTimeout(() => { if (!this.pub) this.hush(); }, 400); this.beat(); }

  // ------------------------------------------------------------ being a player
  hear(topic, text) {
    if (this.dead) return;
    if (topic === LISTING + '/q') { this.asked(); return; }
    const w = parse(text), k = topic.slice(this.base.length); if (!w || !topic.startsWith(this.base)) return;
    if (k === '/j' || k === '/h/' + this.me) { this.onPlayer(w, k === '/j'); return; }
    if (w.w !== undefined) { this.onCut(w.w); return; }
    if (!isId(w.h) || !Number.isFinite(w.e)) return;
    if (w.by) { this.onBye(w); return; }
    if (!this.heed(w)) return;
    if (k === '/r') this.onBeat(w); else if (k === '/a' && Array.isArray(w.l)) { for (const [m, not] of w.l) if (m && not !== this.me) this.net.onMessage(m); } else if (k === '/c/' + this.me && w.m) this.net.onMessage(w.m);
  }
  // is this from our host? (or from a newer one, then that's our host from here on)
  heed(w) {
    if (w.h === this.me) return false;
    if (w.e < this.term || (w.e === this.term && w.h !== this.hostId && w.h > this.hostId)) { if (this.isHost && Date.now() - this.beatT > 250) this.beat(); return false; }
    if (this.banned.has(w.h)) return false;
    if (w.h !== this.hostId || w.e !== this.term) this.follow(w);
    this.heard = Date.now(); if (this.lost) { this.lost = null; this.net.seeking(false); this.unqueue(); }
    return true;
  }
  follow(w, quiet) {
    const from = this.hostId, was = this.isHost; this.hostId = w.h; this.term = w.e;
    if (was) { this.isHost = false; this.room = null; this.out.length = 0; if (this.relay) { this.relay.unsubscribe(this.base + '/j'); this.relay.unsubscribe(LISTING + '/q'); this.relay.subscribe(this.base + '/a'); } }
    this.raw = (m) => this.say('/h/' + this.hostId, { f: this.me, m });
    if (!quiet && !this.limbo) this.net.newHost(w.h, from, was);
  }
  onBeat(w) {
    if (Array.isArray(w.p)) this.roster = w.p.filter((q) => Array.isArray(q) && isId(q[0])).slice(0, MAX_PLAYERS + 4).map((q) => [q[0], +q[1] || 0]);
    this.banned = new Set(Array.isArray(w.x) ? w.x.filter(isId).slice(0, 40) : []); this.pub = !!w.u;
    if (this.limbo || !this.roster.some((q) => q[0] === this.me)) this.again(); // (they don't have me: say hello again)
  }
  again() { if (this.isHost || !this.hostId || Date.now() - this.helloT < 1500) return; this.helloT = Date.now(); this.say('/h/' + this.hostId, { f: this.me, c: this.net.can(), m: this.net.hello() }); }
  send(m) {
    if (this.lost && !this.isHost) { if (m.t !== 'st' && m.t !== 'npc' && m.t !== 'shot' && this.queue.length < 150) this.queue.push(m); return; } // (kept for the next host)
    if (this.raw) this.raw(m);
  }
  unqueue() { const q = this.queue; this.queue = []; for (const m of q) if (this.raw) this.raw(m); }

  // ------------------------------------------------------------ the host is gone
  onCut(id) { // the relay says: that player's connection broke off
    if (id === this.me) return;
    if (this.isHost) { if (this.seen.has(id)) this.seen.set(id, Math.min(this.seen.get(id), Date.now() - GONE + 7000)); } else if (id === this.hostId) this.lose('cut');
  }
  onBye(w) { // the host says goodbye, and who's next
    if (this.isHost || w.h !== this.hostId || w.e !== this.term || this.limbo) return;
    if (Array.isArray(w.p)) this.roster = w.p.filter((q) => Array.isArray(q) && isId(q[0]));
    this.lost = null; this.lose('left'); this.lost.to = w.to; if (w.to === this.me && this.net.can()) this.claim();
  }
  lose(why) { if (this.isHost || this.limbo || this.dead) return; if (this.lost) { if (why !== 'me') return; this.lost.why = 'me'; return; } this.lost = { t: Date.now(), why }; this.net.seeking(true, why); }
  // who's in line: those who can, a computer with the game in front before a phone or a tab in the back, then who's been here longest
  line() { const mine = this.net.can(); return this.roster.map((q, i) => [q[0], q[0] === this.me ? mine : q[1], i]).filter((q) => q[1] > 0 && q[0] !== (this.isHost ? this.me : this.hostId)).sort((a, b) => b[1] - a[1] || a[2] - b[2]).map((q) => q[0]); }
  get heir() { return this.line()[0] || null; }
  seek(now) {
    const L = this.lost; if (!this.up) { if (now - L.t > 26000) this.giveUp(); return; }
    const el = now - Math.max(L.t, this.upT), q = this.line(), k = q.indexOf(this.me), first = L.why === 'left' ? 1500 : L.why === 'cut' ? 2500 : L.why === 'me' ? 4500 : 1200;
    if (k >= 0 && el > first + k * STEP) { this.claim(); return; }
    if (el > (q.length ? first + q.length * STEP + 4500 : L.why === 'left' ? 2500 : 10000)) this.giveUp();
  }
  claim() {
    const from = this.hostId, why = this.lost ? this.lost.why : 'left', seed = this.net.seed(this.roster.map((q) => q[0])); for (const q of this.roster) this.cans.set(q[0], q[1]);
    this.term++; this.rule(seed); this.room.broadcast(this.room.sync()); // (everybody checks their list against mine)
    this.net.tookOver(from, why); this.net.seeking(false); this.unqueue();
    if (why === 'left') this.drop(from); else if (this.seen.has(from)) this.seen.set(from, Date.now() - GONE + 9000); // (it may still come back, as a player)
    this.flush();
  }
  giveUp() {
    const was = this.isHost, why = this.lost ? this.lost.why : 'me', by = this.hostId; this.snap = this.net.seed([]); this.isHost = false; this.room = null; this.lost = null; this.queue.length = 0; this.raw = null; this.limbo = { t: Date.now() };
    this.net.gaveUp(was ? 'me' : why, by);
  }
  // the button: carry on with this server after all
  async takeOver() {
    if (!this.limbo) return true;
    if (!this.up) { this.relink(); for (let i = 0; i < 24 && !this.up && !this.dead; i++) await wait(500); }
    if (!this.up || this.dead) return false;
    await wait(1500); if (!this.limbo) return true; if (this.dead) return false; // (somebody was quicker: we're back in with them)
    this.limbo = null; this.term++; this.rule(Object.assign({}, this.snap, { players: [] })); return true;
  }
  // my own connection broke off
  async relink() {
    if (this.linking) return; this.linking = true;
    while (!this.dead && !this.up) {
      if (this.isHost) { // the same relay again, then the next one in line: the others look in the same order
        for (let n = 0; n < BROKERS.length + 1 && !this.up && !this.dead && this.isHost; n++) { const i = (this.idx + Math.max(0, n - 1)) % BROKERS.length; try { const r = await Relay.reach(BROKERS[i], 4500, this.will); if (this.dead) r.close(); else { this.attach(r, i); if (this.isHost) { r.unsubscribe(this.base + '/a'); r.subscribe(this.base + '/j'); r.subscribe(LISTING + '/q'); this.beat(); } } } catch (e) { await wait(400); } }
      } else { // wherever there's a heartbeat
        const got = await this.search(3400, (topic, w) => topic === this.base + '/r' && isId(w.h) && !w.by && w.e >= this.term && w);
        if (got && !this.dead) { this.attach(got.relay, got.idx); if (got.hit) this.hear(this.base + '/r', JSON.stringify(got.hit)); }
      }
      if (!this.up && !this.dead) await wait(this.limbo ? 5000 : 1200);
    }
    this.linking = false;
  }

  // ------------------------------------------------------------ twice a second
  tick() {
    if (this.dead) return; const now = Date.now();
    if (now - this.last > 5000) { this.heard = now; for (const id of this.seen.keys()) this.seen.set(id, now); } this.last = now; // (the device was asleep: listen first)
    if (this.relay && now - this.pingT > 9000) { this.pingT = now; this.relay.ping(); }
    if (this.limbo) { if (now - this.limbo.t > LIMBO) this.net.limboOver(); return; }
    if (this.isHost) {
      if (!this.up) { if (now - this.downT > 26000) this.giveUp(); return; }
      if (now - this.beatT >= BEAT - 250) this.beat(); if (this.out.length && now - this.outT > this.gap) this.flush();
      for (const [id, t] of this.seen) if (now - t > GONE) this.drop(id);
      if (this.pub) { this.echo(); if (now - this.adT > 6000) this.advert(); } return;
    }
    if (this.side.size) this.hush();
    if (!this.hostId) return;
    if (this.up && !this.lost && now - this.keepT > 2500) { this.keepT = now; this.say('/h/' + this.hostId, { f: this.me, c: this.net.can() }); }
    if (!this.lost && now - this.heard > QUIET) this.lose('quiet');
    if (this.lost) this.seek(now);
  }

  // ------------------------------------------------------------ leaving
  leave() {
    if (this.relay && !this.limbo) {
      if (this.isHost) { this.flush(); const to = this.heir; if (this.pub && !to) this.advert(true); this.say('/r', { h: this.me, e: this.term, by: 1, to, p: this.roster.filter((q) => q[0] !== this.me) }); } else if (this.hostId) this.say('/h/' + this.hostId, { f: this.me, m: { t: 'bye' } });
    }
    this.close();
  }
  close() { this.dead = true; this.stop(); this.hush(); clearTimeout(this.outW); const r = this.relay; this.relay = null; this.up = false; if (r) r.close(); this.room = null; this.isHost = false; this.raw = null; }
}

// what a server says is open on it. Anybody can write to the list, so only the shape we know gets through
const jobsOf = (o) => (Array.isArray(o) ? o.slice(0, 8) : []).filter((q) => Array.isArray(q) && /^p[a-z0-9]{2,12}$/.test(q[0])).map((q) => { const n = (v) => Math.max(1, Math.min(16, Math.floor(+v) || 1)); return { id: q[0], heist: !!q[1], title: String(q[2] || '').slice(0, 26), c: n(q[3]), m: n(q[4]), who: safeName(q[5]) }; }).filter((q) => q.c < q.m);

// ---------------------------------------------------------------- the public list, while you're looking at it
// Anyone can write to it, so nothing in it is trusted.
export class Listing {
  constructor(changed) { this.relays = []; this.found = new Map(); this.ready = this.failed = this.dead = false; this.changed = changed; this.open(); this.stop = ticker(1500, () => this.tick()); this.askT = 0; }
  open() { this.t0 = Date.now(); for (const url of BROKERS) this.dial(url); }
  // one relay: tried until it answers, and again when it hangs up
  dial(url) {
    if (this.dead) return;
    Relay.reach(url, 7000).then((r) => {
      if (this.dead) { r.close(); return; }
      this.relays.push(r); this.failed = false; r.onmessage = (topic, text) => this.hear(text); r.onclose = () => { this.relays = this.relays.filter((q) => q !== r); setTimeout(() => this.dial(url), 2000); };
      r.subscribe(LISTING); r.publish(LISTING + '/q', '{"v":1}'); if (this.relays.length === BROKERS.length) setTimeout(() => this.settle(), 900); // (a moment for the answers)
    }, () => { if (this.dead) return; if (!this.relays.length && !this.failed) { this.failed = true; this.changed(); } setTimeout(() => this.dial(url), 2500); });
  }
  settle() { if (this.dead || this.ready || !this.relays.length) return; this.ready = true; this.changed(); }
  hear(text) {
    if (text.length > 400) return; const m = parse(text); if (!m || m.v !== PROTOCOL || !/^[A-Z2-9]{4}$/.test(m.c)) return;
    if (m.x) { if (this.found.delete(m.c)) this.changed(); return; }
    if (!this.found.has(m.c) && this.found.size >= 60) return;
    const num = (v, a, b) => Math.max(a, Math.min(b, Math.floor(+v) || 0)); this.found.set(m.c, { code: m.c, host: safeName(m.h), n: num(m.n, 1, MAX_PLAYERS), max: m.m ? num(m.m, 2, MAX_PLAYERS) : 10, ultra: !!m.u, jobs: num(m.j, 0, MAX_PLAYERS), open: jobsOf(m.o), t: Date.now() }); this.ready = true; this.changed();
  }
  tick() {
    const now = Date.now(); let gone = false; if (now - this.t0 > 5000) this.settle(); for (const [c, s] of this.found) if (now - s.t > 20000) { this.found.delete(c); gone = true; } if (gone) this.changed();
    if (now - this.askT > 7000) { this.askT = now; for (const r of this.relays) { r.ping(); r.publish(LISTING + '/q', '{"v":1}'); } }
  }
  jobs(not) { const l = []; for (const s of this.found.values()) if (s.code !== not && s.n < s.max) for (const q of s.open) l.push(Object.assign({ code: s.code, host: s.host, n: s.n }, q)); return l.sort((a, b) => b.heist - a.heist || b.c / b.m - a.c / a.m || b.n - a.n); }
  list(not) { return [...this.found.values()].filter((s) => s.code !== not).sort((a, b) => (a.n >= a.max) - (b.n >= b.max) || b.n - a.n); }
  close() { this.dead = true; this.stop(); for (const r of this.relays) { r.onclose = null; r.close(); } this.relays = []; }
}
