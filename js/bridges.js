// The bay bridges and the islands' ground. The four causeways rise off the shore so boats pass underneath (bay.js has
// their heights): a cable-stayed Julia Tuttle, arches on the MacArthur, low stone deco spans on the Venetian, a plain
// lit one to the port. Then the round-cornered islands: seawall, streets, pavements, lawns, and Star Island's park.
import { F } from './models.js';
import { shape } from './stream.js';
import { shade } from './archi.js';
import { ISLES, isleHalf, isleOutline, deckAt, DECK, BAY_ROADS } from './bay.js';
import * as N from './nature.js';

const ASPH = 0x444340, CONC = 0xcfcac0, WHITE = 0xf3f1ea, STONE = 0xe9dcc2, STEEL = 0x9aa3ad, WALKC = 0xc9c3b8, GRASS = 0x5f9e4c;
const PINK = 0xff4fb4, CYAN = 0x35e4ff, WARM = 0xffd9a0;
// a straight bar between two points (cables, railings, arch ribs): t = thickness, u = how tall (default the same)
shape(1, 9, (b, N, i, col) => rod(b, [N[i], N[i + 1], N[i + 2]], [N[i + 3], N[i + 4], N[i + 5]], N[i + 6], [col & 255, col >> 8 & 255, col >> 16 & 255], col >>> 24, N[i + 7])); // (how stream.js makes one again)
export function rod(b, a, c, t, col, flag = F.METAL, u = t) {
  if (b.note(1, [a[0], a[1], a[2], c[0], c[1], c[2], t, u], (a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2, Math.abs(a[0] - c[0]) / 2 + t + u, Math.abs(a[1] - c[1]) / 2 + t + u, Math.abs(a[2] - c[2]) / 2 + t + u, col, flag)) return;
  const dx = c[0] - a[0], dy = c[1] - a[1], dz = c[2] - a[2], L = Math.hypot(dx, dy, dz) || 1, hx = Math.hypot(dx, dz);
  const s = hx < 1e-4 ? [t / 2, 0, 0] : [dz / hx * t / 2, 0, -dx / hx * t / 2], up = hx < 1e-4 ? [0, 0, u / 2] : [-dx * dy / (L * hx) * u / 2, hx / L * u / 2, -dz * dy / (L * hx) * u / 2];
  const P = (q, i, j) => [q[0] + s[0] * i + up[0] * j, q[1] + s[1] * i + up[1] * j, q[2] + s[2] * i + up[2] * j];
  for (const [i0, j0, i1, j1] of [[1, 1, -1, 1], [-1, 1, -1, -1], [-1, -1, 1, -1], [1, -1, 1, 1]]) b.quad(P(a, i0, j0), P(c, i0, j0), P(c, i1, j1), P(a, i1, j1), col, flag);
}

// ------------------------------------------------------------------ one raised causeway (br = bridge rect from map.js)
export function raisedBridge(city, br) {
  const R = br.raised, z0 = br.z0, z1 = br.z1, zc = (z0 + z1) / 2, hw = (z1 - z0) / 2, h = (x) => deckAt(R, x);
  const deco = R.style === 'deco', side = deco ? STONE : R.style === 'port' ? CONC : WHITE, path = R.style === 'port' ? 1.0 : 1.9; // pavement each side
  const step = deco ? 2.5 : 4, n = Math.ceil((br.x1 - br.x0) / step);
  // junctions: streets that come off this bridge leave a gap in its railing (Star Island Drive)
  const gaps = [-1, 1].map((s) => city.map.nodes.filter((q) => Math.abs(q.z - R.z) < 0.5 && q.x > br.x0 - 1 && q.x < br.x1 + 1).flatMap((q) => q.edges.map((id) => city.map.edges[id]).filter((e) => e.road !== br.road && (e.a === q.id ? e.dz : -e.dz) * s > 0.5).map((e) => [q.x - e.w / 2 - 1, q.x + e.w / 2 + 1])));
  const open = (x, s) => gaps[s > 0 ? 1 : 0].some(([a, c]) => x > a && x < c);
  for (let i = 0; i < n; i++) {
    const a = br.x0 + (br.x1 - br.x0) * i / n, c = br.x0 + (br.x1 - br.x0) * (i + 1) / n, ya = h(a), yc = h(c), m = (a + c) / 2, b = city.B(m, zc), d = city.D(m, zc);
    b.quad([a, ya, z1], [c, yc, z1], [c, yc, z0], [a, ya, z0], ASPH, F.ASPH);
    b.quad([a, ya - DECK, z0], [c, yc - DECK, z0], [c, yc - DECK, z1], [a, ya - DECK, z1], shade(side, 0.7), 255);     // what you see from a boat
    for (const s of [-1, 1]) {
      const z = zc + s * hw, zi = z - s * path, q = (x, y, zz) => [x, y, zz], f = (p, u, v, w, col, fl = 255) => (s > 0 ? b.quad(p, u, v, w, col, fl) : b.quad(u, p, w, v, col, fl));
      f(q(a, ya - DECK - 0.35, z), q(c, yc - DECK - 0.35, z), q(c, yc + 0.02, z), q(a, ya + 0.02, z), side, 255);   // the fascia
      b.quad([a, ya - DECK - 0.35, z], [c, yc - DECK - 0.35, z], [c, yc - DECK - 0.35, z - s * 0.6], [a, ya - DECK - 0.35, z - s * 0.6], shade(side, 0.6), 255); b.quad([a, ya - DECK - 0.35, z - s * 0.6], [c, yc - DECK - 0.35, z - s * 0.6], [c, yc - DECK - 0.35, z], [a, ya - DECK - 0.35, z], shade(side, 0.6), 255);
      if (open(m, s)) continue;
      // the pavement along the edge, its kerb, a light strip under the rail
      const k = 0.14, za = Math.min(z, zi), zb = Math.max(z, zi);
      b.quad([a, ya + k, zb], [c, yc + k, zb], [c, yc + k, za], [a, ya + k, za], WALKC, F.WALK);
      f(q(c, yc, zi), q(a, ya, zi), q(a, ya + k, zi), q(c, yc + k, zi), 0x9d988e, 255);
      if (deco) { // a stone balustrade
        for (const [y0, y1, w] of [[0.14, 0.32, 0.36], [0.86, 1.04, 0.42]]) { const zz = z - s * 0.2; b.hexa([[a, ya + y0, zz - w / 2], [c, yc + y0, zz - w / 2], [c, yc + y0, zz + w / 2], [a, ya + y0, zz + w / 2], [a, ya + y1, zz - w / 2], [c, yc + y1, zz - w / 2], [c, yc + y1, zz + w / 2], [a, ya + y1, zz + w / 2]], STONE, F.STONE, { bottom: true }); }
        for (let t = 0; t < 4; t++) { const x = a + (c - a) * (t + 0.5) / 4; d.cyl(x, h(x) + 0.3, z - s * 0.2, 0.09, 0.58, 7, shade(STONE, 0.94), F.STONE, 'y', 0.07); }
      } else { // posts and four slim rails, a strip of light along the bottom
        rod(d, [a, ya + k, z - s * 0.12], [a, ya + 1.12, z - s * 0.12], 0.09, STEEL);
        for (const y of [0.45, 0.68, 0.91]) rod(d, [a, ya + y, z - s * 0.12], [c, yc + y, z - s * 0.12], 0.035, STEEL);
        rod(b, [a, ya + 1.12, z - s * 0.12], [c, yc + 1.12, z - s * 0.12], 0.1, WHITE, F.METAL);
        rod(b, [a, ya - 0.12, z + s * 0.03], [c, yc - 0.12, z + s * 0.03], 0.09, R.style === 'port' ? CYAN : R.style === 'arch' ? PINK : 0xffffff, F.EMIT);
      }
    }
  }
  // what stops you: the railings (cut into short pieces that follow the slope) and the deck itself (cameras, bullets)
  const cs = 6, cn = Math.ceil((br.x1 - br.x0) / cs);
  for (let i = 0; i < cn; i++) {
    const a = br.x0 + (br.x1 - br.x0) * i / cn, c = br.x0 + (br.x1 - br.x0) * (i + 1) / cn, lo = Math.min(h(a), h(c)), hi = Math.max(h(a), h(c));
    for (const s of [-1, 1]) if (!open((a + c) / 2, s)) { const z = zc + s * hw; city.collider(a, z - (s > 0 ? 0.4 : 0), c, z + (s > 0 ? 0 : 0.4), hi + 1.1, 'rail', lo - 0.6); }
    if (lo > 1.2) city.collider(a, z0, c, z1, lo - 0.3, 'deck', lo - DECK);
  }
  // under and over each span
  for (const s of R.spans) {
    const L = s.b - s.a, mid = (s.a + s.b) / 2;
    if (deco) decoSpan(city, R, s, z0, z1, h);
    else piers(city, R, s, z0, z1, h);
    if (R.style === 'arch') archSpan(city, R, s, z0, z1, h, mid, L);
    if (R.style === 'cable') cableSpan(city, R, s, z0, z1, h, mid);
  }
  // lamps: slim double-headed posts down both sides (deco has its lanterns)
  if (!deco) for (let x = br.x0 + 18, k = 0; x < br.x1 - 10; x += 34, k++) {
    const s = k % 2 ? 1 : -1, z = zc + s * (hw - 0.5), y = h(x), d = city.D(x, z);
    if (open(x, s)) continue;
    d.cyl(x, y, z, 0.11, 7.4, 8, 0xdfe3e8, F.METAL, 'y', 0.06); rod(d, [x, y + 7.3, z], [x, y + 7.75, z - s * 2.4], 0.09, 0xdfe3e8); d.boxMM(x - 0.16, y + 7.68, z - s * 2.4 - 0.5, x + 0.16, y + 7.78, z - s * 2.4 + 0.4, 0xdfe3e8, F.METAL, { bottom: true }); d.boxMM(x - 0.12, y + 7.65, z - s * 2.4 - 0.45, x + 0.12, y + 7.68, z - s * 2.4 + 0.35, 0xfff0d0, F.EMIT, { bottom: true });
    city.lampPos.push(x, y + 7.4, z - s * 2.4); city.collider(x - 0.15, z - 0.15, x + 0.15, z + 0.15, y + 7, 'pole', y - 0.5);
  }
}

// concrete V-piers standing in the water under the deck
function piers(city, R, s, z0, z1, h) {
  const gap = R.style === 'cable' ? 52 : 40, L = s.b - s.a, n = Math.max(1, Math.round(L / gap)), zc = (z0 + z1) / 2, w = (z1 - z0) / 2;
  for (let i = 1; i < n; i++) {
    const x = s.a + L * i / n, y = h(x) - DECK; if (y < 0.4 || (R.style === 'cable' && Math.abs(x - (s.a + s.b) / 2) < 30)) continue;
    const b = city.B(x, zc), C = 0xb9b4aa;
    b.boxMM(x - 1.6, -4, zc - w * 0.72, x + 1.6, -0.55, zc + w * 0.72, shade(C, 0.8), F.STONE);
    for (const q of [-1, 1]) { const bz = zc + q * w * 0.28, tz = zc + q * w * 0.74; b.hexa([[x - 0.7, -0.55, bz - 0.7], [x + 0.7, -0.55, bz - 0.7], [x + 0.7, -0.55, bz + 0.7], [x - 0.7, -0.55, bz + 0.7], [x - 0.9, y - 0.4, tz - 0.8], [x + 0.9, y - 0.4, tz - 0.8], [x + 0.9, y - 0.4, tz + 0.8], [x - 0.9, y - 0.4, tz + 0.8]], C, F.STONE); }
    b.boxMM(x - 1, y - 0.55, z0 + 0.7, x + 1, y, z1 - 0.7, C, F.STONE, { bottom: true });
    b.boxMM(x - 1.62, -0.6, zc - w * 0.73, x + 1.62, -0.5, zc + w * 0.73, 0xffc21f, F.EMIT, { top: false }); // the lit band boats steer by
    city.collider(x - 1.7, zc - w * 0.74, x + 1.7, zc + w * 0.74, Math.max(0, y), 'wall', -5);
  }
}

// the MacArthur: a pair of leaning white arches over each hump, hangers, a ribbon of light along them
function archSpan(city, R, s, z0, z1, h, mid, L) {
  const half = 74, top = 27, n = 30, at = (t, q) => { const u = t * 2 - 1, y = (1 - u * u); return [mid + u * half, h(mid + u * half) - 0.6 + y * top, (q > 0 ? z1 + 0.25 : z0 - 0.25) - q * y * 4.2]; };
  for (const q of [-1, 1]) {
    for (let i = 0; i < n; i++) {
      const a = at(i / n, q), c = at((i + 1) / n, q), b = city.B((a[0] + c[0]) / 2, a[2]), w = 1.5 - 0.7 * (1 - Math.abs(i / n * 2 - 1));
      rod(b, a, c, 1.1, WHITE, 255, w); rod(b, [a[0], a[1] + w / 2 + 0.02, a[2]], [c[0], c[1] + w / 2 + 0.02, c[2]], 0.2, PINK, F.EMIT, 0.05); rod(b, [a[0], a[1], a[2] + q * 0.57], [c[0], c[1], c[2] + q * 0.57], 0.05, CYAN, F.EMIT, 0.16);
      if (i > 2 && i < n - 1 && i % 2) { const y = h(a[0]); rod(city.D(a[0], a[2]), [a[0], y + 0.1, q > 0 ? z1 - 0.2 : z0 + 0.2], a, 0.075, 0xe9ecef); }
    }
    for (const t of [0, 1]) { const p = at(t, q); city.B(p[0], p[2]).boxMM(p[0] - 2, p[1] - 3.4, p[2] - 0.9, p[0] + 2, p[1] + 0.9, p[2] + 0.9, WHITE, F.STONE); city.collider(p[0] - 1.6, p[2] - 0.7, p[0] + 1.6, p[2] + 0.7, p[1] + 1.4, 'wall', p[1] - 3); }
  }
  for (let i = 9; i <= n - 9; i += 3) { const a = at(i / n, -1), c = at(i / n, 1); rod(city.B(a[0], (a[2] + c[2]) / 2), a, c, 0.45, WHITE, 255, 0.45); }
}
// the Julia Tuttle: one tall split pylon in the middle and a fan of cables either way
function cableSpan(city, R, s, z0, z1, h, mid) {
  const zc = (z0 + z1) / 2, hw = (z1 - z0) / 2, y0 = h(mid), top = y0 + 52, b = city.B(mid, zc);
  b.boxMM(mid - 7, -4, zc - hw - 4.5, mid + 7, -0.4, zc + hw + 4.5, 0xa9a49a, F.STONE); b.boxMM(mid - 7.05, -0.5, zc - hw - 4.55, mid + 7.05, -0.38, zc + hw + 4.55, 0xffc21f, F.EMIT, { top: false });
  city.collider(mid - 7, zc - hw - 4.5, mid + 7, zc + hw + 4.5, -0.3, 'wall', -5);
  for (const q of [-1, 1]) { // two legs from the water, out past the deck, leaning together above it
    const P = [[-0.4, q * (hw + 2.6), 2.6], [y0 + 2, q * (hw + 1.9), 2.2], [y0 + 30, q * 1.7, 1.7], [top, q * 1.0, 1.1]];
    for (let i = 0; i < 3; i++) { const [ya, za, wa] = P[i], [yc, zb, wc] = P[i + 1], sz = (w) => w * 0.42; b.hexa([[mid - wa, ya, zc + za - sz(wa)], [mid + wa, ya, zc + za - sz(wa)], [mid + wa, ya, zc + za + sz(wa)], [mid - wa, ya, zc + za + sz(wa)], [mid - wc, yc, zc + zb - sz(wc)], [mid + wc, yc, zc + zb - sz(wc)], [mid + wc, yc, zc + zb + sz(wc)], [mid - wc, yc, zc + zb + sz(wc)]], WHITE, 255); }
    city.collider(mid - 2.4, zc + q * (hw + 1.1), mid + 2.4, zc + q * (hw + 3.6), y0 + 22, 'wall', -5);
    for (let i = 1; i <= 11; i++) for (const e of [-1, 1]) { const x = mid + e * (14 + i * 9.6), ty = y0 + 26 + i * 2.1; rod(city.B((x + mid) / 2, zc), [x, h(x) + 0.1, zc + q * (hw - 0.25)], [mid + e * 0.6, ty, zc + q * (1.9 - i * 0.05)], 0.13, 0xf4f6f8, F.METAL); }
  }
  b.boxMM(mid - 1.9, y0 - DECK - 1.2, z0 - 2.4, mid + 1.9, y0 - DECK, z1 + 2.4, WHITE, 255, { bottom: true });
  b.boxMM(mid - 0.35, y0 + 31, zc - 0.5, mid + 0.35, top - 1, zc + 0.5, PINK, F.EMIT); b.sphere(mid, top + 0.6, zc, 0.5, 0.5, 0.5, 10, 7, 0xff3030, F.EMIT);
}
// the Venetian: shallow stone arches underneath, pylons with lanterns at both ends
function decoSpan(city, R, s, z0, z1, h) {
  const L = s.b - s.a, n = 24;
  for (const q of [-1, 1]) {
    const z = q > 0 ? z1 : z0;
    for (let i = 0; i < n; i++) { // the spandrel wall: from the arch's curve up to the deck
      const x0 = s.a + L * i / n, x1 = s.a + L * (i + 1) / n, arch = (x) => { const u = (x - s.a) / L * 2 - 1; return -1.6 + (s.H - DECK + 1.55) * Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(u), 2.6))); };
      const a0 = Math.min(arch(x0), h(x0) - DECK), a1 = Math.min(arch(x1), h(x1) - DECK), b = city.B((x0 + x1) / 2, z), t0 = h(x0) - DECK, t1 = h(x1) - DECK, v = [[x0, a0, z], [x1, a1, z], [x1, t1, z], [x0, t0, z]];
      if (q > 0) b.quad(v[0], v[1], v[2], v[3], STONE, F.STONE); else b.quad(v[1], v[0], v[3], v[2], STONE, F.STONE);
      b.quad([x0, a0, z0], [x1, a1, z0], [x1, a1, z1], [x0, a0, z1], shade(STONE, 0.72), F.STONE);
    }
    for (const x of [s.a - 0.9, s.b + 0.9]) { // pylons
      const b = city.B(x, z), zz = z - q * 0.2;
      b.taper(x, -3, zz, 2.3, 2.3, 3, 2.1, 2.1, shade(STONE, 0.92), F.STONE); b.taper(x, 0, zz, 1.7, 1.7, 3.6, 1.35, 1.35, STONE, F.STONE); b.boxMM(x - 0.95, 3.6, zz - 0.95, x + 0.95, 3.85, zz + 0.95, 0xf6ecd6, F.STONE, { bottom: true });
      for (let k = 0; k < 3; k++) b.boxMM(x - 0.9 + k * 0.02, 1.2 + k * 0.55, zz - 0.9 + k * 0.02, x + 0.9 - k * 0.02, 1.32 + k * 0.55, zz + 0.9 - k * 0.02, [0x3fb8b0, 0xff8fb0, 0x3fb8b0][k], F.STONE, { bottom: true });
      b.cyl(x, 3.85, zz, 0.5, 0.9, 8, WARM, F.EMIT, 'y', 0.42); b.cyl(x, 4.75, zz, 0.62, 0.45, 8, 0x3a6a66, F.METAL, 'y', 0.05); city.lampPos.push(x, 4.4, zz);
      city.collider(x - 0.85, zz - 0.85, x + 0.85, zz + 0.85, 4.4, 'pole');
    }
  }
}

// ------------------------------------------------------------------ the islands
// flat ground of an island: the shape cut into cells along the edges of `rects`, each cell takes the first rect it's in
function paint(city, I, rects, base) {
  const zs = [I.z - I.b, I.z + I.b, ...rects.flatMap((r) => [r.z0, r.z1])];
  for (const s of [-1, 1]) for (let k = 0; k <= 9; k++) zs.push(I.z + s * (I.b - I.r + I.r * Math.sin(k / 9 * Math.PI / 2)));
  const Z = [...new Set(zs.map((z) => Math.round(z * 100) / 100))].filter((z) => z >= I.z - I.b && z <= I.z + I.b).sort((a, b) => a - b);
  for (let i = 0; i < Z.length - 1; i++) {
    const za = Z[i], zb = Z[i + 1]; if (zb - za < 0.01) continue;
    const wa = isleHalf(I, za), wb = isleHalf(I, zb), w = Math.max(wa, wb), zm = (za + zb) / 2;
    const X = [...new Set([-1e9, 1e9, ...rects.filter((r) => r.z0 < zm && r.z1 > zm).flatMap((r) => [r.x0, r.x1])])].sort((a, b) => a - b);
    let run = null; const flush = () => {
      if (!run) return; const [x0, x1, col, y] = run; run = null; if (col === null) return;
      const cl = (x, hw) => Math.max(I.x - hw, Math.min(I.x + hw, x)), a0 = cl(x0, wa), a1 = cl(x1, wa), b0 = cl(x0, wb), b1 = cl(x1, wb);
      if (Math.max(a1 - a0, b1 - b0) < 0.01) return;
      city.B(Math.max(I.x - w, Math.min(I.x + w, (Math.max(x0, I.x - w) + Math.min(x1, I.x + w)) / 2)), zm).quad([b0, y, zb], [b1, y, zb], [a1, y, za], [a0, y, za], col[0], col[1]);
    };
    for (let k = 0; k < X.length - 1; k++) {
      const xm = X[k] < -1e8 ? X[k + 1] - 0.5 : X[k + 1] > 1e8 ? X[k] + 0.5 : (X[k] + X[k + 1]) / 2, r = X.length === 2 ? null : rects.find((q) => xm > q.x0 && xm < q.x1 && zm > q.z0 && zm < q.z1), col = r ? r.col : base, y = r ? r.y || 0 : 0;
      if (run && run[2] === col && run[3] === y) run[1] = X[k + 1]; else { flush(); run = [X[k], X[k + 1], col, y]; }
    }
    flush();
  }
}
const A = [ASPH, F.ASPH], W = [WALKC, F.WALK], GR = [GRASS, F.GRASS];

export function buildIsles(city, extra) { // extra(I) = more rects to paint (the estates' drives, terraces, pools)
  for (const I of ISLES) {
    const rects = [], star = I.kind === 'star', road = (r) => {
      const h = r.w / 2, ns = r.dir === 'NS';
      return ns ? { x0: r.at - h, x1: r.at + h, z0: r.from - h, z1: r.to + h, col: A } : { x0: r.from - h, x1: r.to + h, z0: r.at - h, z1: r.at + h, col: A };
    };
    const roads = BAY_ROADS.filter((r) => r.isle === I.id).map(road);
    if (star) roads.push(road({ dir: 'EW', at: 70, from: 345, to: 455, w: 12 }), { x0: 394, x1: 406, z0: 70, z1: 130, col: A });
    else roads.push({ x0: I.x - 60, x1: I.x + 60, z0: -258, z1: -242, col: A });
    const ends = star ? [] : [-1, 1].map((s) => [I.x, I.z + s * 128]); // the turning circle at both ends of the street
    rects.push(...(extra ? extra(I) : []));
    rects.unshift(...roads);
    rects.push(...roads.map((r) => ({ x0: r.x0 - 2, x1: r.x1 + 2, z0: r.z0 - 2, z1: r.z1 + 2, col: W })));
    paint(city, I, rects, GR);
    for (const [x, z] of ends) { const b = city.B(x, z), n = 28, d = Math.sign(z - I.z); for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2, c = (k + 1) / n * Math.PI * 2, p = (q, r, y) => [x + Math.cos(q) * r, y, z + Math.sin(q) * r]; b.tri([x, 0.025, z], p(c, 9.4, 0.025), p(a, 9.4, 0.025), ASPH, F.ASPH); b.quad(p(a, 9.4, 0.03), p(c, 9.4, 0.03), p(c, 11.2, 0.03), p(a, 11.2, 0.03), WALKC, F.WALK); }
      // the green in the middle of it, and a lookout at the water's edge
      b.cyl(x, 0, z, 3.4, 0.35, 24, 0xd9d2c2, F.STONE); b.cyl(x, 0.3, z, 3.05, 0.12, 24, GRASS, F.GRASS); city.collider(x - 2.6, z - 2.6, x + 2.6, z + 2.6, 0.9, 'fountain'); city.palmAt(x, z, 11); N.agave(city.D(x, z), x + 1.4, z + 1, 0.9, x, 0x5d8f6a, 11, 0.4); N.agave(city.D(x, z), x - 1.5, z + 0.6, 0.8, x + 3, 0x7a9a5a, 11, 0.4); N.bush(city.D(x, z), x + 0.2, z - 1.7, 0.8, x + 5, 0xff5fa2);
      for (const q of [-1, 1]) { city.bench(x + q * 4.5, z + d * 16.5, 0); city.palmAt(x + q * 9, z + d * 14.5, 8 + q); N.lantern(city.D(x, z), x + q * 7, z + d * 12, 3.4); } }
    // the sea wall round it, with a lighter cap you can walk along
    const O = isleOutline(I), C = isleOutline(I, 0.7), n = O.length;
    for (let k = 0; k < n; k++) {
      const p = O[k], q = O[(k + 1) % n], u = C[k], v = C[(k + 1) % n], L = Math.hypot(q[0] - p[0], q[1] - p[1]), m = Math.max(1, Math.ceil(L / 60)); if (L < 0.01) continue;
      for (let j = 0; j < m; j++) { const l = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], a = l(p, q, j / m), c = l(p, q, (j + 1) / m), ai = l(u, v, j / m), ci = l(u, v, (j + 1) / m), b = city.B((a[0] + c[0]) / 2, (a[1] + c[1]) / 2);
        b.quad([c[0], -3, c[1]], [a[0], -3, a[1]], [a[0], 0.02, a[1]], [c[0], 0.02, c[1]], 0xb8b1a3, F.STONE);
        b.quad([a[0], 0.03, a[1]], [ai[0], 0.03, ai[1]], [ci[0], 0.03, ci[1]], [c[0], 0.03, c[1]], 0xe2dccd, F.STONE); }
    }
    // street trees and lamps
    if (!star) for (let z = -378; z < -120; z += 19) for (const s of [-1, 1]) { if (Math.abs(z + 250) < 16) continue; if (((z + 378) / 19 | 0) % 2 === (s > 0 ? 0 : 1)) city.palmAt(I.x + s * 6.3, z, 9.5); else city.lampAt(I.x + s * 6.2, z, s > 0 ? Math.PI : 0); }
    else starPark(city, I);
  }
}
// Star Island: a gatehouse on the drive, and the park inside the loop: an avenue of royal palms up to a star-shaped fountain
function starPark(city, I) {
  const x = 400, z = 18, b = city.B(x, z), d = city.D(x, z);
  const slab = (x0, z0, x1, z1) => b.boxMM(x0, 0, z0, x1, 0.03, z1, 0xe4d8c0, F.STONE);
  slab(397, 28, 403, 62); slab(397, -27, 403, 8); slab(353, 15, 390, 21); slab(410, 15, 447, 21);
  for (let k = 0; k < 30; k++) { const a = k / 30 * Math.PI * 2, c = (k + 1) / 30 * Math.PI * 2, p = (q, r) => [x + Math.cos(q) * r, 0.035, z + Math.sin(q) * r]; b.quad(p(a, 5), p(c, 5), p(c, 13), p(a, 13), k % 2 ? 0xe9dfc9 : 0xdccfb4, F.STONE); }
  // the fountain: a ten-cornered star of pink stone, water, a jet
  const star = (R, y0, y1, col, fl) => { for (let k = 0; k < 10; k++) { const r = (q) => (q % 2 ? R * 0.55 : R), a = k / 10 * Math.PI * 2 - Math.PI / 2, c = (k + 1) / 10 * Math.PI * 2 - Math.PI / 2, p = [x + Math.cos(a) * r(k), z + Math.sin(a) * r(k)], q = [x + Math.cos(c) * r(k + 1), z + Math.sin(c) * r(k + 1)]; b.quad([q[0], y0, q[1]], [p[0], y0, p[1]], [p[0], y1, p[1]], [q[0], y1, q[1]], col, fl); b.tri([x, y1, z], [q[0], y1, q[1]], [p[0], y1, p[1]], col, fl); } };
  star(6.2, 0, 0.55, 0xf0a8b4, F.STONE); star(5.6, 0.5, 0.6, 0x35c4dd, F.EMIT); b.cyl(x, 0.5, z, 0.9, 0.9, 16, 0xf0a8b4, F.STONE, 'y', 0.6); b.cyl(x, 1.4, z, 1.6, 0.25, 20, 0xf4c0c8, F.STONE, 'y', 1.9); b.cyl(x, 1.6, z, 0.22, 3.2, 10, 0xdff6ff, F.EMIT, 'y', 0.05); city.collider(x - 4.4, z - 4.4, x + 4.4, z + 4.4, 0.9, 'fountain');
  for (let q = -24; q < 60; q += 9) if (Math.abs(q - z) > 14) for (const s of [-1, 1]) { city.palmAt(x + s * 5, q, 11.5); N.gardenLight(d, x + s * 3.4, q + 4.5); }
  for (const s of [-1, 1]) for (let q = 14; q < 46; q += 10) { city.treeAt(x + s * q, z - 7, 6.5); city.treeAt(x + s * (q + 4), z + 8, 7); }
  for (const [ax, az, c] of [[-24, -26, 0xff5fa2], [24, -26, 0xffc23f], [-24, 32, 0xffffff], [24, 32, 0xff7a4a], [-40, 34, 0xff5fa2], [40, -28, 0xc08aff]]) for (let k = 0; k < 5; k++) N.bush(d, x + ax + Math.cos(k * 1.3) * 3, z + az + Math.sin(k * 1.3) * 3, 1.1, ax + k * 7 + az, c);
  for (const s of [-1, 1]) for (const q of [6, 30]) city.bench(x + s * 15, q, 1);
  // flamingos, Tony's idea
  for (const [fx, fz, a] of [[-11, 27, 0.4], [-13.5, 25, 2], [-9.5, 23.5, 4.2], [12, 26.5, 5]]) { const X = x + fx, Z0 = z + fz - 6, P = 0xff7fb4; rod(d, [X, 0, Z0], [X, 0.75, Z0], 0.03, 0xff9ac4, 255); rod(d, [X + 0.1, 0, Z0], [X + 0.05, 0.75, Z0], 0.03, 0xff9ac4, 255); d.sphere(X, 0.95, Z0, 0.2, 0.2, 0.32, 9, 6, P); const c = Math.cos(a) * 0.25, q = Math.sin(a) * 0.25; rod(d, [X + c, 1.0, Z0 + q], [X + c * 1.7, 1.45, Z0 + q * 1.7], 0.06, P, 255); d.sphere(X + c * 1.9, 1.5, Z0 + q * 1.9, 0.09, 0.08, 0.09, 7, 5, P); rod(d, [X + c * 2, 1.49, Z0 + q * 2], [X + c * 2.6, 1.38, Z0 + q * 2.6], 0.045, 0x1a1a1e, 255); }
  // the gatehouse: a little pink pavilion on the west side of the drive, a lifted barrier each way
  const gx = 388.5, gz = 110, g = city.B(gx, gz);
  g.boxMM(gx - 1.9, 0, gz - 2.2, gx + 1.9, 3.1, gz + 2.2, 0xf7b8c4, F.STUCCO); g.boxMM(gx - 1.95, 1.1, gz - 1.6, gx + 1.95, 2.3, gz + 1.6, 0x26415a, F.GLASS); g.taper(gx, 3.1, gz, 5, 5.6, 1.5, 0.5, 1.2, 0xc4623e, F.ROOF); g.boxMM(gx - 2.4, 3.0, gz - 2.7, gx + 2.4, 3.14, gz + 2.7, 0xffffff, 255, { bottom: true }); city.collider(gx - 1.9, gz - 2.2, gx + 1.9, gz + 2.2, 3.1, 'building');
  for (const s of [-1, 1]) { const px = 400 + s * 6.6; g.boxMM(px - 0.2, 0, gz - 0.2, px + 0.2, 1.1, gz + 0.2, 0xf2f2f2, F.METAL); rod(g, [px, 1.0, gz], [px - s * 1.2, 6.2, gz], 0.12, 0xff3f6a, 255); city.collider(px - 0.2, gz - 0.2, px + 0.2, gz + 0.2, 1.1, 'pole'); }
  for (const s of [-1, 1]) { const px = 400 + s * 9.5; g.boxMM(px - 0.7, 0, 116, px + 0.7, 2.6, 117.2, 0xf7b8c4, F.STUCCO); g.boxMM(px - 0.85, 2.6, 115.85, px + 0.85, 2.8, 117.35, 0xffffff, F.STONE, { bottom: true }); g.sphere(px, 3.1, 116.6, 0.32, 0.32, 0.32, 12, 8, 0xfff0d0, F.EMIT); city.collider(px - 0.7, 116, px + 0.7, 117.2, 3, 'wall'); }
}
