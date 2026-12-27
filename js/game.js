// Shared game state + small helpers. Every system hangs itself on G so modules
// can talk to each other without circular-import headaches.
// on a touch screen there are no keys: "Hold E: pick the lock" becomes "Hold: pick the lock", "Ride with Lena (F)" loses its F
export const noKeys = (t) => (G.pad && G.pad.on ? G.pad.words(t) : G.isTouch ? String(t).replace(/\b([Hh])old E\b/g, '$1old').replace(/ ?\([EFGB]\)/g, '') : t);
// the same hint for fingers, for a keyboard and for a controller ({x} is a button there, pad.js has the names)
export const how = (touch, keys, pad) => (G.pad && G.pad.on ? G.pad.text(pad) : G.isTouch ? touch : keys);
export const G = {
  t: 0,            // seconds since start
  dt: 0,
  frame: 0,
  paused: false,
  started: false,
  isTouch: false,
  quality: null,
  // systems (filled in by main.js)
  scene: null, camera: null, renderer: null,
  map: null, city: null, input: null,
  player: null, vehicles: null, chars: null, npc: null, police: null,
  places: null, missions: null, ui: null, phone: null, minimap: null,
  net: null, audio: null, save: null, weapons: null, drones: null,
};

export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (cur, target, rate, dt) => cur + (target - cur) * (1 - Math.exp(-rate * dt));
export function angWrap(a) { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; }
export function angDiff(a, b) { return angWrap(a - b); }
export function angLerp(a, b, t) { return a + angWrap(b - a) * t; }
export const rand = (a, b) => a + Math.random() * (b - a);
export const rint = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
export const pick = (arr) => arr[(Math.random() * arr.length) | 0];
export const dist2 = (ax, az, bx, bz) => { const dx = ax - bx, dz = az - bz; return dx * dx + dz * dz; };
export const dist = (ax, az, bx, bz) => Math.sqrt(dist2(ax, az, bx, bz));
export const chance = (p) => Math.random() < p;

// deterministic RNG so the city is the same for every player in multiplayer
export class Rng {
  constructor(seed) { this.s = seed >>> 0 || 1; }
  next() { let t = (this.s += 0x6d2b79f5); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  range(a, b) { return a + this.next() * (b - a); }
  int(a, b) { return Math.floor(a + this.next() * (b - a + 1)); }
  pick(arr) { return arr[Math.floor(this.next() * arr.length)]; }
  chance(p) { return this.next() < p; }
}

// tiny event bus
const handlers = {};
export const bus = {
  on(evt, fn) { (handlers[evt] || (handlers[evt] = [])).push(fn); },
  off(evt, fn) { const h = handlers[evt]; if (h) { const i = h.indexOf(fn); if (i >= 0) h.splice(i, 1); } },
  emit(evt, a, b, c, d, e, f) { const h = handlers[evt]; if (h) for (let i = 0; i < h.length; i++) h[i](a, b, c, d, e, f); }, // (a hit says who, how hard, by whom, with what and which way: six)
};

export function fmtMoney(n) {
  n = Math.floor(n);
  const s = Math.abs(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return (n < 0 ? '-$' : '$') + s;
}

export function hexToRgb(hex) { return [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255]; }

export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// simple uniform-grid spatial hash for moving things (cars, people)
export class SpatialHash {
  constructor(cell) { this.cell = cell; this.map = new Map(); this.pool = []; }
  clear() { for (const arr of this.map.values()) { arr.length = 0; this.pool.push(arr); } this.map.clear(); }
  key(cx, cz) { return (cx + 4096) * 8192 + (cz + 4096); }
  insert(obj, x, z) {
    const k = this.key(Math.floor(x / this.cell), Math.floor(z / this.cell));
    let a = this.map.get(k);
    if (!a) { a = this.pool.pop() || []; this.map.set(k, a); }
    a.push(obj);
  }
  query(x, z, r, out) {
    out.length = 0;
    const c = this.cell;
    const x0 = Math.floor((x - r) / c), x1 = Math.floor((x + r) / c);
    const z0 = Math.floor((z - r) / c), z1 = Math.floor((z + r) / c);
    for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) {
      const a = this.map.get(this.key(i, j));
      if (a) for (let k = 0; k < a.length; k++) out.push(a[k]);
    }
    return out;
  }
}
