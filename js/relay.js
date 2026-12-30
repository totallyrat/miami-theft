// A tiny MQTT 3.1.1 client over secure WebSockets, used as a message relay for "Host a game" / "Join".
// WebRTC (PeerJS) needs a free TURN server to cross most home routers and phone networks, and those keep
// disappearing, so two players on different networks often never connected. A public MQTT broker relays
// every message instead: it only needs an outgoing wss:// connection, which works everywhere GitHub Pages does.
// They are free and promise nothing, so a game with many players wants one of its own: server/relay.py is that (README, "Your own
// relay"). Put its address here, wss://..., and everybody goes there first. The public ones stay behind it as a spare.
export const OWN = '';
const PUBLIC = ['wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081/mqtt', 'wss://broker.emqx.io:8084/mqtt'];
export const BROKERS = OWN ? [OWN, ...PUBLIC] : PUBLIC;
export const roomy = (i) => BROKERS[i] === OWN || BROKERS[i] === PUBLIC[0]; // (the others drop what comes faster than about ten a second)

const enc = new TextEncoder(), dec = new TextDecoder();
function varint(n) { const out = []; do { let d = n % 128; n = Math.floor(n / 128); if (n) d |= 128; out.push(d); } while (n); return out; }
function str(s) { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; }
function packet(type, body) { const a = new Uint8Array(1 + varint(body.length).length + body.length); const h = [type, ...varint(body.length)]; a.set(h, 0); a.set(body, h.length); return a; }
export const PK = {
  // will: what the relay says for you when your connection breaks off { topic, text }
  connect: (id, keepalive = 25, will = null) => packet(0x10, Uint8Array.from([...str('MQTT'), 4, will ? 0x06 : 0x02, keepalive >> 8, keepalive & 255, ...str(id), ...(will ? [...str(will.topic), ...str(will.text)] : [])])),
  unsubscribe: (topic, pid = 1) => packet(0xa2, Uint8Array.from([pid >> 8, pid & 255, ...str(topic)])),
  subscribe: (topic, pid = 1) => packet(0x82, Uint8Array.from([pid >> 8, pid & 255, ...str(topic), 0])),
  publish: (topic, text) => { const t = str(topic), p = enc.encode(text), b = new Uint8Array(t.length + p.length); b.set(t, 0); b.set(p, t.length); return packet(0x30, b); },
  ping: () => Uint8Array.from([0xc0, 0]),
  disconnect: () => Uint8Array.from([0xe0, 0]),
};
// split a byte stream into packets; returns the leftover bytes
export function parse(buf, onPacket) {
  let i = 0;
  while (i < buf.length) {
    if (i + 2 > buf.length) break;
    let len = 0, mul = 1, j = i + 1, ok = false;
    for (let k = 0; k < 4 && j < buf.length; k++, j++) { len += (buf[j] & 127) * mul; mul *= 128; if (!(buf[j] & 128)) { ok = true; j++; break; } }
    if (!ok || j + len > buf.length) break;
    onPacket(buf[i] >> 4, buf[i] & 15, buf.subarray(j, j + len));
    i = j + len;
  }
  return buf.subarray(i);
}
export function readPublish(flags, body) {
  const tl = (body[0] << 8) | body[1];
  const topic = dec.decode(body.subarray(2, 2 + tl));
  const qos = (flags >> 1) & 3;
  return { topic, text: dec.decode(body.subarray(2 + tl + (qos ? 2 : 0))) };
}

export class Relay {
  // resolves once the broker accepted us
  static open(url, timeout = 7000, will = null) {
    return new Promise((res, rej) => {
      let ws;
      try { ws = new WebSocket(url, 'mqtt'); } catch (e) { rej(e); return; }
      ws.binaryType = 'arraybuffer';
      const r = new Relay(ws);
      const to = setTimeout(() => { rej(new Error('relay timeout')); try { r.raw(PK.disconnect()); ws.close(); } catch (e) { } }, timeout);
      r.onconnack = (ok) => { clearTimeout(to); if (ok) res(r); else { rej(new Error('relay refused')); ws.close(); } };
      ws.onopen = () => ws.send(PK.connect('mt' + Math.random().toString(36).slice(2, 12), 25, will));
      ws.onerror = () => { clearTimeout(to); rej(new Error('relay unreachable')); };
    });
  }
  // A public relay sometimes leaves a connection hanging while the next one gets through at once. So: another try every
  // 1.6 seconds, the first one to answer is it, and the rest hang up.
  static reach(url, ms = 6000, will = null) {
    return new Promise((res, rej) => {
      const t0 = Date.now(); let done = false, busy = 0, last = null, timer = 0;
      const end = () => { if (!done && !busy && Date.now() - t0 >= ms - 900) { done = true; clearInterval(timer); rej(last || new Error('relay timeout')); } };
      const go = () => {
        const left = ms - (Date.now() - t0); if (done || left < 900) { clearInterval(timer); end(); return; } busy++;
        Relay.open(url, left, will).then((r) => { busy--; if (done) { r.close(); return; } done = true; clearInterval(timer); res(r); }, (e) => { busy--; last = e; end(); });
      };
      timer = setInterval(go, 1600); go();
    });
  }
  constructor(ws) {
    this.ws = ws; this.buf = new Uint8Array(0); this.pid = 1;
    this.onmessage = null; this.onclose = null; this.onconnack = null;
    ws.onmessage = (e) => {
      const d = new Uint8Array(e.data), b = new Uint8Array(this.buf.length + d.length);
      b.set(this.buf, 0); b.set(d, this.buf.length);
      this.buf = parse(b, (type, flags, body) => {
        if (type === 2) { if (this.onconnack) this.onconnack(body[1] === 0); }
        else if (type === 3 && this.onmessage) { const m = readPublish(flags, body); try { this.onmessage(m.topic, m.text); } catch (er) { console.error(er); } } // (one bad message can't cut off the ones after it)
      }).slice();
    };
    ws.onclose = () => { clearInterval(this.pingT); if (this.onclose) this.onclose(); };
    this.pingT = setInterval(() => this.ping(), 10000);
  }
  raw(a) { if (this.ws.readyState === 1) this.ws.send(a); }
  ping() { this.raw(PK.ping()); }
  unsubscribe(topic) { this.raw(PK.unsubscribe(topic, this.pid++ & 0xffff || 1)); }
  subscribe(topic) { this.raw(PK.subscribe(topic, this.pid++ & 0xffff || 1)); }
  publish(topic, text) { this.raw(PK.publish(topic, text)); }
  close() { clearInterval(this.pingT); this.onclose = null; try { this.raw(PK.disconnect()); this.ws.close(); } catch (e) { } }
}
