// Routes over the water. The sea is a grid of ten-metre squares: how far each is from the shore, and how much room there is
// under a bridge. A boat gets a route that stays off the coast where it can, goes only under bridges it fits under, and ends
// at the water nearest to where you're going. The grid fills in a little at a time while you play (it takes a second or two).
import { WORLD } from './map.js';
import { Heap, compass, turnKind } from './route.js';

const C = 10, NX = Math.floor((WORLD.maxX - WORLD.minX) / C), NZ = Math.floor((WORLD.maxZ - WORLD.minZ) / C), N = NX * NZ, OPEN = 255;
const PEN = [9, 4, 1.6, 0.7, 0.3, 0.1]; // sailing along the shore costs more than going round
const WALK = 4.5; // a metre on foot takes as long as this many on the water
const SQ = Math.SQRT2, NB = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, SQ], [1, -1, SQ], [-1, 1, SQ], [-1, -1, SQ]];

export function waterName(x, z) {
  if (x > 100 && x < 720 && z > -950 && z < 950) return 'Biscayne Bay';
  if (x < -2880 || (x < -1740 && z > 900 && z < 2100)) return 'the Gulf';
  if (z > 2150 && x < -420) return 'Florida Bay';
  return 'the Atlantic';
}

export class SeaChart {
  constructor(m) { this.m = m; this.air = new Uint8Array(N); this.i = 0; this.ready = false; }
  // fill in squares for a few milliseconds
  step(ms) {
    if (this.ready) return true; const t = performance.now(), m = this.m;
    while (this.i < N) {
      for (let k = 0; k < 200 && this.i < N; k++, this.i++) {
        const ix = this.i % NX, iz = this.i / NX | 0; if (ix < 3 || iz < 3 || ix >= NX - 2 || iz >= NZ - 3) continue;
        const x = WORLD.minX + (ix + 0.5) * C, z = WORLD.minZ + (iz + 0.5) * C; if (m.groundY(x, z, -1) >= -1) continue; if (x < 100 && z < 2150 && !(x < -1740 && z > 900)) continue; // (lakes and canals inland lead nowhere)
        const h = m.headroom(x, z); this.air[this.i] = h === Infinity ? OPEN : Math.max(0, Math.min(254, Math.floor((h + 0.95) * 16)));
      }
      if (performance.now() - t > ms) return false;
    }
    // how many squares to the nearest land (up to 9), and which waters hang together
    const d = this.off = new Uint8Array(N); for (let i = 0; i < N; i++) d[i] = this.air[i] ? 9 : 0;
    for (let z = 0; z < NZ; z++) for (let x = 0; x < NX; x++) { const i = z * NX + x; if (d[i]) d[i] = Math.min(d[i], 1 + (x ? d[i - 1] : 8), 1 + (z ? d[i - NX] : 8), 1 + (x && z ? d[i - NX - 1] : 8), 1 + (z && x < NX - 1 ? d[i - NX + 1] : 8)); }
    for (let z = NZ - 1; z >= 0; z--) for (let x = NX - 1; x >= 0; x--) { const i = z * NX + x; if (d[i]) d[i] = Math.min(d[i], 1 + (x < NX - 1 ? d[i + 1] : 8), 1 + (z < NZ - 1 ? d[i + NX] : 8), 1 + (x < NX - 1 && z < NZ - 1 ? d[i + NX + 1] : 8), 1 + (x && z < NZ - 1 ? d[i + NX - 1] : 8)); }
    const L = this.sea = new Uint8Array(N), st = []; let n = 0;
    for (let i = 0; i < N && n < 250; i++) if (this.air[i] && !L[i]) { n++; st.push(i); L[i] = n; while (st.length) { const q = st.pop(), x = q % NX; for (const k of [x ? q - 1 : -1, x < NX - 1 ? q + 1 : -1, q - NX, q + NX]) if (k >= 0 && k < N && this.air[k] && !L[k]) { L[k] = n; st.push(k); } } }
    this.g = new Float32Array(N + 1); this.from = new Int32Array(N + 1); this.mark = new Int32Array(N + 1); this.run = 0;
    return (this.ready = true);
  }
  cell(x, z) { const ix = Math.floor((x - WORLD.minX) / C), iz = Math.floor((z - WORLD.minZ) / C); return ix < 0 || iz < 0 || ix >= NX || iz >= NZ ? -1 : iz * NX + ix; }
  x(i) { return WORLD.minX + (i % NX + 0.5) * C; }
  z(i) { return WORLD.minZ + ((i / NX | 0) + 0.5) * C; }
  wet(x, z) { const i = this.cell(x, z); return i >= 0 && this.air[i] > 0; }
  // the nearest square of water (of the same sea) that a boat this tall can be on
  near(x, z, need, sea, R = 160) {
    const cx = Math.floor((x - WORLD.minX) / C), cz = Math.floor((z - WORLD.minZ) / C); let best = -1, bd = 1e9;
    for (let r = 0; r <= R && r * C < bd + C; r++) for (let a = -r; a <= r; a++) for (const [ix, iz] of r ? [[cx + a, cz - r], [cx + a, cz + r], [cx - r, cz + a], [cx + r, cz + a]] : [[cx, cz]]) { if (ix < 0 || iz < 0 || ix >= NX || iz >= NZ) continue; const i = iz * NX + ix; if (this.air[i] < need || (sea && this.sea[i] !== sea)) continue; const d = Math.hypot(this.x(i) - x, this.z(i) - z) + (this.off[i] < 2 ? 4 : 0); if (d < bd) { bd = d; best = i; } }
    return best;
  }
  // can you walk on from here, or is there more water on the way?
  ashore(i, gx, gz) { const ax = this.x(i), az = this.z(i), l = Math.hypot(gx - ax, gz - az); for (let d = 25; d < l; d += 10) if (this.wet(ax + (gx - ax) * d / l, az + (gz - az) * d / l)) return false; return true; }
  // can you sail straight from a to b, this far from the shore?
  clear(a, b, need, off) { const ax = a % NX, az = a / NX | 0, bx = b % NX, bz = b / NX | 0, n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) * 2)); for (let k = 0; k <= n; k++) { const i = Math.round(az + (bz - az) * k / n) * NX + Math.round(ax + (bx - ax) * k / n); if (this.air[i] < need || this.off[i] < off) return false; } return true; }

  // o: { air (how tall the boat is), speed, piers: [{x, z, name}] }
  plan(sx, sz, gx, gz, o = {}) {
    if (!this.ready) return null; const need = Math.max(1, Math.ceil((o.air || 2.6) * 16));
const a = this.near(sx, sz, need, 0, 30); if (a < 0) return null;
    // somewhere on land: go ashore where sailing and walking together take the least time, at a pier if there's one near
    const wet = this.wet(gx, gz), b = wet ? this.near(gx, gz, need, this.sea[a], 40) : N, piers = (o.piers || []).map((p) => [(p.x - WORLD.minX) / C - 0.5, (p.z - WORLD.minZ) / C - 0.5]); if (b < 0) return null;
    const run = ++this.run, g = this.g, F = this.from, M = this.mark, H = new Heap(), bx = wet ? b % NX : (gx - WORLD.minX) / C - 0.5, bz = wet ? b / NX | 0 : (gz - WORLD.minZ) / C - 0.5, h = (i) => (i === N ? 0 : Math.hypot(i % NX - bx, (i / NX | 0) - bz));
    g[a] = 0; F[a] = -1; M[a] = run; H.push(h(a), a); let end = -1, close = a, cd = h(a);
    while (H.size) {
      const i = H.pop(); if (M[i] === -run) continue; M[i] = -run; if (i === b) { end = i === N ? F[N] : i; break; } const hd = h(i); if (hd < cd) { cd = hd; close = i; }
      const x = i % NX, z = i / NX | 0;
      if (!wet && this.off[i] === 1 && this.ashore(i, gx, gz)) { const c = g[i] + hd * WALK + (piers.some((p) => Math.abs(p[0] - x) < 4 && Math.abs(p[1] - z) < 4) ? 0 : 14); if (M[N] !== run || c < g[N]) { M[N] = run; g[N] = c; F[N] = i; H.push(c, N); } }
      for (const [dx, dz, l] of NB) { const nx = x + dx, nz = z + dz; if (nx < 0 || nz < 0 || nx >= NX || nz >= NZ) continue; const k = nz * NX + nx; if (this.air[k] < need || M[k] === -run) continue; if (dx && dz && (this.air[z * NX + nx] < need || this.air[nz * NX + x] < need)) continue; const c = g[i] + l * (1 + (PEN[this.off[k]] || 0)); if (M[k] !== run || c < g[k]) { M[k] = run; g[k] = c; F[k] = i; H.push(c + h(k), k); } }
    }
    const low = end < 0; if (low) end = close; // (no way under a bridge on the way there: as close as she gets)
    const cells = []; for (let i = end; i >= 0; i = F[i]) cells.push(i); cells.reverse();
    // straight lines instead of steps
    const way = [cells[0]]; for (let i = 0; i < cells.length - 1;) { let j = i + 1, off = Math.min(3, this.off[cells[i]]); for (let k = i + 1, mn = off; k < cells.length; k++) { mn = Math.min(mn, this.off[cells[k]]); if (k - i > 400) break; if (this.clear(cells[i], cells[k], need, Math.max(1, Math.min(3, mn)))) j = k; else if (k - j > 30) break; } way.push(cells[j]); i = j; }
    const pts = [{ x: sx, z: sz }]; for (let i = 1; i < way.length; i++) pts.push({ x: this.x(way[i]), z: this.z(way[i]) }); if (pts.length < 2) pts.push({ x: this.x(end), z: this.z(end) });
    const E = pts[pts.length - 1], ashore = Math.hypot(gx - E.x, gz - E.z), land = !wet && ashore > 12; if (land || low) pts.push({ x: gx, z: gz }); else { E.x = gx; E.z = gz; }
    const legs = pts.slice(1).map((p, i) => ({ road: null, water: true, off: (land || low) && i === pts.length - 2 })), cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
    // what to do, in words
    const steps = [], dir = (i) => { const p = pts[i], q = pts[i + 1], l = Math.hypot(q.x - p.x, q.z - p.z) || 1; return [(q.x - p.x) / l, (q.z - p.z) / l]; };
    const under = (i) => { const p = pts[i], q = pts[i + 1]; for (const B of this.m.bridges) { const mx = (B.x0 + B.x1) / 2, mz = (B.z0 + B.z1) / 2, ew = B.x1 - B.x0 > B.z1 - B.z0, t = ew ? (mz - p.z) / ((q.z - p.z) || 1e-9) : (mx - p.x) / ((q.x - p.x) || 1e-9); if (t < 0 || t > 1) continue; const at = ew ? p.x + (q.x - p.x) * t : p.z + (q.z - p.z) * t; if (at > (ew ? B.x0 : B.z0) && at < (ew ? B.x1 : B.z1)) return B.road.name; } return ''; };
    let last = null;
    for (let i = 0; i < legs.length; i++) {
      const [dx, dz] = dir(i), way2 = compass(dx, dz);
      if (legs[i].off) { const P = (o.piers || []).map((p) => [Math.hypot(p.x - pts[i].x, p.z - pts[i].z), p]).sort((p, q) => p[0] - q[0])[0], at = P && P[0] < 90 ? ` at ${P[1].name}` : ''; steps.push({ kind: 'off', text: low ? `Too low for this boat from here. Tie up${at}, then go ${way2}` : `Tie up${at}${cum[i + 1] - cum[i] > 45 ? `, then walk ${way2}` : ''}`, road: 'shore', x: pts[i].x, z: pts[i].z, at: cum[i] }); continue; }
      const br = under(i), over = br ? `, under ${/^(the|port)/i.test(br) ? br : 'the ' + br}` : '';
      if (!last) steps.push({ kind: 'depart', text: `Head ${way2} across ${waterName((pts[i].x + pts[i + 1].x) / 2, (pts[i].z + pts[i + 1].z) / 2)}${over}`, road: '', x: pts[i].x, z: pts[i].z, at: cum[i] });
      else { const k = turnKind(last[0], last[1], dx, dz); if ((k !== 'straight' && !(k.startsWith('slight') && cum[i + 1] - cum[i] < 60)) || br) steps.push({ kind: k === 'uturn' ? 'uturn' : k, text: `${k === 'straight' ? 'Straight on' : `${k.startsWith('slight') ? 'Bear' : 'Turn'} ${k.endsWith('left') ? 'left' : 'right'}`}, ${way2}${over}`, road: way2, x: pts[i].x, z: pts[i].z, at: cum[i] }); }
      last = [dx, dz];
    }
    const n = pts.length - 1; steps.push({ kind: 'arrive', side: '', text: '', x: pts[n].x, z: pts[n].z, at: cum[n] });
    const sail = cum[legs[n - 1].off ? n - 1 : n], len = cum[n];
    return { pts, legs, cum, len, secs: sail / ((o.speed || 24) * 0.78) + (len - sail) / 5.2, steps, mode: 'boat', shore: legs[n - 1].off ? n - 1 : -1 };
  }
}
