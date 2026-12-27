// What only a DualSense can do, and what a browser's normal controller support leaves out: triggers that push back, the
// light bar, the player lights, the touchpad and the battery. It talks to the controller itself (WebHID), over a cable or
// Bluetooth. Only Chrome, Edge and Opera on a computer can do this, and only after you've said yes in the browser's own
// window. Everywhere else the controller still works, just without these (pad.js).
// The bytes: Linux's hid-playstation driver for the report, Nielk1's trigger effect notes (MIT) for the triggers.
const SONY = 0x054c, MODELS = [0x0ce6, 0x0df2]; // DualSense, DualSense Edge
const TABLE = (() => { const t = new Uint32Array(256); for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[i] = c >>> 0; } return t; })();
export const crc32 = (bytes) => { let c = 0xffffffff; for (const b of bytes) c = TABLE[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

// how a trigger can feel. The travel is cut in ten: 0 is let go, 9 is all the way in; strength 1 to 8. FX.force is how
// strong the player wants it (Settings, 1 is as it's meant)
const zones = (id, l, hz) => {
  let on = 0, f = 0; for (let i = 0; i < 10; i++) { const s = Math.min(8, Math.round(l(i) * FX.force)); if (s > 0) { on |= 1 << i; f |= (s - 1) << (3 * i); } }
  return on && hz !== 0 ? [id, on & 255, on >> 8, f & 255, (f >>> 8) & 255, (f >>> 16) & 255, (f >>> 24) & 255, 0, 0, hz || 0, 0] : FX.off();
};
export const FX = {
  force: 1,
  off: () => [5, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  push: (from, k) => zones(0x21, (i) => (i < from ? 0 : k)),                // pushes back from here on
  pedal: (a, b) => zones(0x21, (i) => a + (b - a) * i / 9),                 // heavier the further in: from a to b
  gun: (a, b, k) => { const z = (1 << a) | (1 << b), s = Math.min(8, Math.round(k * FX.force)); return s > 0 ? [0x25, z & 255, z >> 8, s - 1, 0, 0, 0, 0, 0, 0, 0] : FX.off(); }, // a trigger that breaks between a (2 to 7) and b (up to 8)
  buzz: (from, k, hz) => zones(0x26, (i) => (i < from ? 0 : k), hz),        // shakes from here on: wheels that spin
};
const soon = (p) => Promise.race([p, new Promise((ok) => setTimeout(ok, 600))]);

export class DualSense {
  constructor() {
    this.dev = null; this.bt = false; this.seq = 0; this.busy = false; this.more = false; this.key = ''; this.v2 = true;
    this.now = { r: FX.off(), l: FX.off(), rgb: [0, 0, 0], leds: 0, motors: null };
    this.touch = [null, null]; this.battery = -1; this.charging = false; this.onChange = null;
    this.read = (e) => this.input(e);
    if (!this.can) return;
    try {
      navigator.hid.addEventListener('connect', (e) => { if (this.mine(e.device)) this.open(e.device); });
      navigator.hid.addEventListener('disconnect', (e) => { if (e.device === this.dev) this.lost(); });
      navigator.hid.getDevices().then((l) => { const d = l.find((x) => this.mine(x)); if (d) this.open(d); }, () => {}); // you said yes before: straight back in
    } catch (e) { /* a page that isn't allowed to (inside somebody else's site) */ }
    addEventListener('pagehide', () => this.rest());
  }
  get can() { return typeof navigator !== 'undefined' && !!navigator.hid; }
  get on() { return !!this.dev; }
  mine(d) { return d.vendorId === SONY && MODELS.includes(d.productId); }
  // the browser's own window. Only after a click or a key: it won't take a controller's button for a yes
  async ask() {
    if (!this.can) return 'no';
    if (navigator.userActivation && !navigator.userActivation.isActive) return 'click';
    let l; try { l = await navigator.hid.requestDevice({ filters: MODELS.map((productId) => ({ vendorId: SONY, productId })) }); } catch (e) { return 'blocked'; }
    const d = l && l.find((x) => this.mine(x)); if (!d) return 'none';
    return (await this.open(d)) ? 'ok' : 'blocked';
  }
  async open(d) {
    if (this.dev === d) return true;
    try { if (!d.opened) await d.open(); } catch (e) { return false; }
    const out = []; const walk = (cs) => { for (const c of cs || []) { out.push(...(c.outputReports || [])); walk(c.children); } }; walk(d.collections);
    this.bt = out.some((r) => r.reportId === 0x31);
    const r = out.find((x) => x.reportId === 2); this.size = Math.max(47, r ? Math.ceil((r.items || []).reduce((a, i) => a + i.reportSize * i.reportCount, 0) / 8) : 47);
    try { const f = await soon(d.receiveFeatureReport(0x20)), o = f && f.getUint8(0) === 0x20 ? 44 : 43, n = f ? f.getUint16(o, true) : 0; this.v2 = d.productId === 0x0df2 || !n || n >= 0x0224; } catch (e) { this.v2 = true; } // its firmware: newer ones have a better vibration
    if (this.bt) { try { await d.receiveFeatureReport(5); } catch (e) { /* asking for this makes it send everything over Bluetooth */ } }
    this.dev = d; this.key = ''; this.touch = [null, null]; d.addEventListener('inputreport', this.read);
    await this.send(true); this.flush(); // (the first one takes the light bar over)
    if (this.onChange) this.onChange(true); return true;
  }
  lost() { if (this.dev) this.dev.removeEventListener('inputreport', this.read); this.dev = null; this.touch = [null, null]; this.battery = -1; if (this.onChange) this.onChange(false); }
  // hand it back the way it was
  rest() { if (!this.dev) return; this.now.r = FX.off(); this.now.l = FX.off(); this.now.rgb = [0, 0, 64]; this.now.leds = 0; this.now.motors = null; this.key = ''; this.send(); }

  // how it should feel and look from now on; goes out only when something changed
  set(o) { Object.assign(this.now, o); this.flush(); }
  flush() {
    if (!this.dev) return; const n = this.now, k = [n.r, n.l, n.rgb, n.leds, n.motors].join('|'); if (k === this.key) return;
    if (this.busy) { this.more = true; return; } this.key = k; this.send();
  }
  async send(first) {
    const d = this.dev, n = this.now; if (!d) return; this.busy = true;
    const c = new Uint8Array(47); c[0] = 0x0c; c[1] = 0x14; // both triggers; the light bar and the player lights
    if (first) { c[38] = 2; c[41] = 2; }
    // the vibration goes along every time: a report without it stops the motors
    if (n.motors) { const h = this.v2 ? 0 : 1; if (h) c[0] |= 3; else { c[0] |= 2; c[38] |= 4; } c[2] = n.motors[1] >> h; c[3] = n.motors[0] >> h; }
    c.set(n.r, 10); c.set(n.l, 21); c[43] = n.leds; c.set(n.rgb, 44);
    try {
      if (this.bt) {
        const b = new Uint8Array(77); b[0] = this.seq << 4; this.seq = (this.seq + 1) & 15; b[1] = 0x10; b.set(c, 2);
        const s = crc32([0xa2, 0x31, ...b.subarray(0, 73)]); b[73] = s & 255; b[74] = (s >>> 8) & 255; b[75] = (s >>> 16) & 255; b[76] = s >>> 24;
        await d.sendReport(0x31, b);
      } else { const b = new Uint8Array(this.size); b.set(c); await d.sendReport(2, b); }
    } catch (e) { /* pulled out half way */ }
    this.busy = false; if (this.more) { this.more = false; this.flush(); }
  }

  // the fingers on the touchpad (0 to 1919 across, 0 to 1079 down) and the battery
  input(e) {
    const o = e.reportId === 0x31 ? 1 : e.reportId === 1 ? 0 : -1, v = e.data; if (o < 0 || v.byteLength < 54 + o) return;
    for (let i = 0; i < 2; i++) { const a = o + 32 + i * 4, id = v.getUint8(a), t = this.touch[i]; if (id & 128) { if (t) this.touch[i] = null; continue; } const m = v.getUint8(a + 2), x = v.getUint8(a + 1) | (m & 15) << 8, y = m >> 4 | v.getUint8(a + 3) << 4; if (t && t.id === id) { t.x = x; t.y = y; } else this.touch[i] = { id, x, y, x0: x, y0: y, px: x, py: y, t: performance.now() }; }
    const b = v.getUint8(o + 52); this.battery = Math.min(100, (b & 15) * 10 + 5); this.charging = b >> 4 === 1 || b >> 4 === 2; if (b >> 4 === 2) this.battery = 100;
  }
}
