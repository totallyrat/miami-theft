// The streets: what the asphalt looks like, everything painted on it, gutters, corners with ramps, the planted median on
// I-95 Boulevard, street-name signs and the overhead signs that tell you where to go. The grid itself is in map.js.
import * as THREE from './three.js';
import { F } from './models.js';
import { SIDEWALK } from './map.js';
import { text, textPx, shade } from './archi.js';
import { deckAt } from './bay.js';

const WHITE = 0xe9e8e2, YEL = 0xe6b93a, GUT = 0x8d8982, CURB = 0x8d8a84, WALK = 0xb9b5ad, GREEN = 0x0f6b3a, POST = 0x8a8f96;
const TONES = [0x444340, 0x3c3c3b, 0x494744, 0x403f3e, 0x46433f]; // some streets were resurfaced last year, some weren't
export const MED = 2.0; // half the width of the planted median
const Y0 = 0.012, Y1 = 0.024; // surface, paint
const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

// everything along one edge is written in its own frame: t metres along it, off metres to the side
function frame(city, e) {
  const m = city.map, A = m.nodes[e.a], ew = Math.abs(e.dx) > 0.5, px = -e.dz, pz = e.dx;
  const at = (t, off) => [A.x + e.dx * t + px * off, A.z + e.dz * t + pz * off];
  const surf = (t0, t1, o0, o1, y, col, flag) => { const [ax, az] = at(t0, o0), [bx, bz] = at(t1, o1); city.groundRect(Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz), y, col, flag); };
  const rect = (t0, t1, o0, o1, y, col, flag = 255) => { const [ax, az] = at(t0, o0), [bx, bz] = at(t1, o1), x0 = Math.min(ax, bx), x1 = Math.max(ax, bx), z0 = Math.min(az, bz), z1 = Math.max(az, bz); city.D((x0 + x1) / 2, (z0 + z1) / 2).quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], col, flag); };
  // how wide the street crossing at a junction is (0: nothing crosses)
  const cross = (N) => N.edges.reduce((w, id) => { const q = m.edges[id]; return (q.road.dir === 'EW') === ew ? w : Math.max(w, q.w); }, 0);
  // a flat shape given as [t, off] corners, painted on
  const shape = (P, col, y = Y1) => { const Q = P.map(([t, o]) => at(t, o)), b = city.D(Q[0][0], Q[0][1]); let s = 0; for (let i = 0; i < Q.length; i++) { const p = Q[i], q = Q[(i + 1) % Q.length]; s += p[0] * q[1] - q[0] * p[1]; } if (s > 0) Q.reverse(); for (let i = 1; i < Q.length - 1; i++) b.tri([Q[0][0], y, Q[0][1]], [Q[i][0], y, Q[i][1]], [Q[i + 1][0], y, Q[i + 1][1]], col); };
  return { A, B: m.nodes[e.b], ew, at, rect, surf, cross, shape };
}

// one stretch of street between two junctions
export function street(city, e) {
  if (e.road.aur) return; // (aureliabuild.js)
  if (e.road.isle || e.road.service) { plain(city, e); return; }
  const m = city.map, f = frame(city, e), { A, B, ew, at, rect, surf, cross, shape } = f, s0 = A.size + 1.5, s1 = e.len - B.size - 1.5, len = s1 - s0; if (len < 4) return;
  const mid = at(e.len / 2, 0), raised = ew && m.raisedAt(mid[0], mid[1]), hwy = !!e.road.highway, land = m.onLandRect(mid[0], mid[1]) && !raised && !hwy, hw = e.w / 2, two = e.lanes === 2, med = !!e.med, low = city.plain, fuera = A.x <= -1200 && Math.abs(A.z) < 560 && Math.abs(B.z) < 560;
  // paint that also climbs a raised bridge: in short pieces that follow the deck
  const line = (off, t0, t1, w, col) => {
    if (!raised) { rect(t0, t1, off - w / 2, off + w / 2, Y1, col); return; }
    const n = Math.max(1, Math.ceil((t1 - t0) / 3)); for (let i = 0; i < n; i++) { const p = at(t0 + (t1 - t0) * i / n, off), q = at(t0 + (t1 - t0) * (i + 1) / n, off), x0 = Math.min(p[0], q[0]), x1 = Math.max(p[0], q[0]), z = p[1]; city.D((x0 + x1) / 2, z).quad([x0, deckAt(raised.br, x0) + 0.02, z + w / 2], [x1, deckAt(raised.br, x1) + 0.02, z + w / 2], [x1, deckAt(raised.br, x1) + 0.02, z - w / 2], [x0, deckAt(raised.br, x0) + 0.02, z - w / 2], col); }
  };
  const dash = (off, t0, t1, on, gap, w, col) => { for (let t = t0; t < t1 - on * 0.6; t += on + gap) line(off, t, Math.min(t1, t + on), w, col); };
  const l0 = med ? MED + 0.2 : 0.4, lane = 3.3, edge = two ? l0 + lane * 2 : 4.75; // where the driving part ends
  const h = hash(e.road.id * 7 + 3), tone = TONES[(h * TONES.length) | 0];
  if (land) {
    const g = fuera ? 0.05 : 0.42, ca = cross(A), cb = cross(B), long0 = ca ? ca / 2 + SIDEWALK : 0, long1 = e.len - (cb ? cb / 2 + SIDEWALK : 0);
    surf(long0, long1, -hw + g, hw - g, Y0, tone, F.ASPH);
    if (!fuera) for (const s of [-1, 1]) rect(long0, long1, s > 0 ? hw - g : -hw, s > 0 ? hw : -hw + g, Y0, GUT, F.WALK); // concrete gutter along the kerb
    if (!low) {
      // where the tyres run it is darker and smoother
      const T = shade(tone, 0.9); for (const s of [-1, 1]) for (let k = 0; k < (two ? 2 : 1); k++) { const c = s * (two ? l0 + lane * (k + 0.5) : 3.0); for (const w of [-0.82, 0.82]) rect(s0, s1, c + w - 0.3, c + w + 0.3, Y0 + 0.003, T, F.ASPH); }
      // repairs: a trench somebody dug and filled, squares of new asphalt, a tar-sealed joint
      for (let i = 0, n = Math.round(len / (fuera ? 16 : 42)); i < n; i++) { const r = hash(e.id * 13 + i * 5.7), r2 = hash(e.id * 3.1 + i * 9.1), t = s0 + 3 + r * (len - 10), o = (r2 - 0.5) * (e.w - 6), c = r2 > 0.5 ? 0x353535 : 0x504e4a; if (r > 0.72) rect(t, t + 0.8, -hw + 0.6, hw - 0.6, Y0 + 0.005, c, F.ASPH); else rect(t, t + 1.6 + r2 * 3, o, o + 1.2 + r * 1.6, Y0 + 0.005, c, F.ASPH); }
      // manholes, and drains in the gutter
      for (let t = s0 + 12 + h * 14, i = 0; t < s1 - 4; t += 38, i++) { const o = i % 2 ? 1.7 : -1.7, [x, z] = at(t, med ? o + 3 : o), b = city.D(x, z); b.cyl(x, Y0, z, 0.44, 0.014, 14, 0x5d5a55, 255); b.cyl(x, Y0 + 0.012, z, 0.36, 0.006, 14, 0x34343a, F.METAL); if (!fuera) for (const s of [-1, 1]) { const [gx, gz] = at(t + 7, s * (hw - 0.24)); city.D(gx, gz).box(gx, 0.006, gz, ew ? 0.9 : 0.36, 0.012, ew ? 0.36 : 0.9, 0x26272a, F.METAL); } }
    }
  }
  const bay = !two && land && !fuera && e.w >= 14, term = (N) => N.edges.length < 3; // (term: the road just bends or ends there)
  // the middle
  if (med) { for (const s of [-1, 1]) line(s * (MED + 0.16), s0, s1, 0.13, YEL); if (land) median(city, e, f, s0, s1, line); }
  else if (two) { line(-0.17, s0, s1, 0.13, YEL); line(0.17, s0, s1, 0.13, YEL); }
  else if (fuera) dash(0, s0, s1, 3, 6, 0.13, 0xb59a4a);
  else { const a = term(A) ? s0 : s0 + 14, b = term(B) ? s1 : s1 - 14; if (b - a > 6) { dash(0, a, b, 3, 5, 0.13, YEL); for (const [p, q] of [[s0, a], [b, s1]]) if (q - p > 1) { line(-0.15, p, q, 0.12, YEL); line(0.15, p, q, 0.12, YEL); } } else { line(-0.15, s0, s1, 0.12, YEL); line(0.15, s0, s1, 0.12, YEL); } }
  // cat's eyes on the highway, and a rougher strip that hums when you drift off it
  if (hwy && two && !city.plain) for (let t = s0; t < s1; t += 12) for (const s of [-1, 1]) { const [x, z] = at(t, s * (l0 + lane)), b = city.D(x, z); b.box(x, Y1, z, 0.12, 0.03, 0.12, 0xf4f2e6, F.EMIT); if (city.extra) for (let k = 0; k < 12; k += 1.2) rect(t + k, t + k + 0.35, s > 0 ? edge + 0.4 : -edge - 0.9, s > 0 ? edge + 0.9 : -edge - 0.4, Y1 - 0.004, 0x35342f); }
  // between the lanes, and along the edge
  if (two) for (const s of [-1, 1]) { const c = s * (l0 + lane); dash(c, s0 + 15, s1 - 15, 3, 6, 0.12, WHITE); for (const [p, q] of [[s0, Math.min(s1, s0 + 14)], [Math.max(s0, s1 - 14), s1]]) line(c, p, q, 0.12, WHITE); line(s * (edge + 0.12), s0, s1, 0.12, WHITE); }
  else if (!land) for (const s of [-1, 1]) line(s * (hw - 1.3), s0, s1, 0.12, WHITE);
  if (land && !fuera) {
    // parking bays along the quieter streets; a green bike lane where a bigger one has the room
    if (bay && len > 30) { const n = Math.floor((len - 16) / 6.4), t0 = s0 + (len - n * 6.4) / 2; for (const s of [-1, 1]) { for (let i = 0; i <= n; i++) { const t = t0 + i * 6.4; rect(t - 0.05, t + 0.05, s > 0 ? edge : -hw + 0.5, s > 0 ? hw - 0.5 : -edge, Y1, WHITE); rect(t - 0.5, t + 0.5, s * edge - 0.05, s * edge + 0.05, Y1, WHITE); } } }
    else if (two && hw - edge > 2.2) for (const s of [-1, 1]) { const a = s * (edge + 0.7), b = s * (hw - 0.5), lo = Math.min(a, b), hi = Math.max(a, b); line(a, s0, s1, 0.1, WHITE); for (const [p, q] of [[s0, s0 + 16], [s1 - 16, s1]]) rect(p, q, lo + 0.06, hi, Y0 + 0.006, 0x3f8f5e, F.ASPH); for (let t = s0 + 22; t < s1 - 20; t += 40) bike(shape, t, (a + b) / 2, s); }
  }
  if (!land) return;
  // at each end: a crosswalk, the line you stop behind, arrows for the lanes
  for (const [N, t, dir] of [[A, A.size + 0.8, 1], [B, e.len - B.size - 0.8, -1]]) {
    if (N.edges.length < 3 || fuera && !N.signal) continue; const side = dir > 0 ? -1 : 1; // cars coming to this end keep to this side
    for (let k = -hw + 0.9; k < hw - 0.6; k += low ? 1.9 : 1.25) if (!med || Math.abs(k + 0.27) > MED - 0.2) rect(dir > 0 ? t : t - 2.6, dir > 0 ? t + 2.6 : t, k, k + 0.55, Y1, 0xf0efe9);
    const st = t + dir * 3.7; rect(Math.min(st, st + dir * 0.45), Math.max(st, st + dir * 0.45), side > 0 ? l0 : -edge, side > 0 ? edge : -l0, Y1, 0xf0efe9);
    if (low || len < 40 || fuera) continue;
    for (const dd of two ? [9, 21] : [9]) for (let k = 0; k < (two ? 2 : 1); k++) { const off = side * (two ? l0 + lane * (k + 0.5) : 2.6), kind = two ? (k === 0 ? 'L' : 'SR') : 'S'; arrow(shape, st + dir * dd, off, dir, side, kind); }
  }
}
// painted arrows: S straight on, L left, SR straight or right; dir = which way the junction is
function arrow(shape, t, off, dir, side, kind) {
  const P = (a, o) => [t - dir * a, off + side * o]; // a: forward, o: to the right
  const st = () => { shape([P(-1.5, -0.08), P(0.6, -0.08), P(0.6, 0.08), P(-1.5, 0.08)], WHITE); shape([P(0.6, -0.32), P(1.7, 0), P(0.6, 0.32)], WHITE); };
  const turn = (q) => { shape([P(-1.5, -0.08), P(0.35, -0.08), P(0.35, 0.08), P(-1.5, 0.08)], WHITE); shape([P(0.05, 0), P(0.35, 0), P(0.75, q * 0.55), P(0.45, q * 0.55)], WHITE); shape([P(0.95, q * 0.48), P(0.6, q * 1.15), P(0.22, q * 0.5)], WHITE); };
  if (kind === 'S') st(); else if (kind === 'L') turn(-1); else { st(); shape([P(-0.6, 0), P(-0.25, 0), P(0.05, 0.5), P(-0.25, 0.5)], WHITE); shape([P(0.25, 0.44), P(-0.1, 1.0), P(-0.42, 0.46)], WHITE); }
}
function bike(shape, t, off, s) { // two wheels and a frame, seen from above
  for (const k of [-0.62, 0.62]) for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283, b = (i + 1) / 8 * 6.283, q = (g, r) => [t + s * (k + Math.cos(g) * r), off + Math.sin(g) * r]; shape([q(a, 0.38), q(b, 0.38), q(b, 0.29), q(a, 0.29)], WHITE); }
  const seg = (a, o, c, p) => { const l = Math.hypot(c - a, p - o), nx = -(p - o) / l * 0.045, ny = (c - a) / l * 0.045; shape([[t + s * (a + nx), off + o + ny], [t + s * (c + nx), off + p + ny], [t + s * (c - nx), off + p - ny], [t + s * (a - nx), off + o - ny]], WHITE); };
  seg(-0.62, 0, -0.1, 0.34); seg(-0.1, 0.34, 0.45, 0.34); seg(0.45, 0.34, 0.62, 0); seg(0.0, -0.02, 0.45, 0.34); seg(-0.62, 0, 0.0, -0.02); seg(-0.1, 0.4, 0.0, -0.02);
}
// a planted strip down the middle of the widest road. Everything on it is low and soft: races, chases and missions run
// down the middle of streets, so there is nothing here to hit
function median(city, e, f, s0, s1) {
  const t0 = s0 + 5, t1 = s1 - 5; if (t1 - t0 < 12) return; const { rect, at } = f, y = 0.03;
  rect(t0, t1, -MED, MED, y, 0xc3beb4, F.WALK); rect(t0 + 0.25, t1 - 0.25, -MED + 0.25, MED - 0.25, y + 0.012, 0x5b9646, F.GRASS); if (city.plain) return;
  for (let t = t0 + 3, i = 0; t < t1 - 3; t += 7, i++) { const [x, z] = at(t, 0), b = city.D(x, z), l = f.ew ? 4.6 : 1.9, w = f.ew ? 1.9 : 4.6; b.box(x, 0, z, l, 0.2, w, 0x3f7f38, F.LEAF); const C = [0xff5fa2, 0xffd23f, 0xff7b3a, 0xffffff][i % 4]; for (let k = 0; k < 9; k++) { const q = at(t - 2 + (k % 5), (hash(i * 9 + k) - 0.5) * 1.4); b.sphere(q[0], 0.2, q[1], 0.26, 0.14, 0.26, 6, 4, k % 3 ? C : 0x4f9440, F.LEAF); } }
}
// island streets and base roads: just the dashes down the middle
function plain(city, e) {
  const { A, B, rect } = frame(city, e), s0 = A.size + 1.5, s1 = e.len - B.size - 1.5; for (let t = s0; t < s1 - 2; t += 8) rect(t, Math.min(s1, t + 3), -0.07, 0.07, Y1, e.road.service ? 0xc9a63a : WHITE);
}

// ------------------------------------------------------------ kerbs and corners
// the pavement ring of one block, with round corners you can wheel a pram down (map.js keeps the grid square: at the
// corners only the drawing is round)
export function pavement(city, bk) {
  const s = SIDEWALK, y = 0.15, o = { x0: bk.x0 - s, x1: bk.x1 + s, z0: bk.z0 - s, z1: bk.z1 + s }, b = city.B(bk.cx, bk.cz), n = city.plain ? 3 : 7;
  city.groundRect(bk.x0, o.z0, bk.x1, bk.z0, y, WALK); city.groundRect(bk.x0, bk.z1, bk.x1, o.z1, y, WALK);
  city.groundRect(o.x0, bk.z0, bk.x0, bk.z1, y, WALK); city.groundRect(bk.x1, bk.z0, o.x1, bk.z1, y, WALK);
  b.quad([bk.x0, 0, o.z1], [bk.x1, 0, o.z1], [bk.x1, y, o.z1], [bk.x0, y, o.z1], CURB); b.quad([bk.x1, 0, o.z0], [bk.x0, 0, o.z0], [bk.x0, y, o.z0], [bk.x1, y, o.z0], CURB);
  b.quad([o.x1, 0, bk.z1], [o.x1, 0, bk.z0], [o.x1, y, bk.z0], [o.x1, y, bk.z1], CURB); b.quad([o.x0, 0, bk.z0], [o.x0, 0, bk.z1], [o.x0, y, bk.z1], [o.x0, y, bk.z0], CURB);
  // a lighter kerbstone along the edge
  if (!city.plain) { const k = 0.2, K = 0xcbc7be, yy = y + 0.006; city.groundRect(bk.x0, o.z0, bk.x1, o.z0 + k, yy, K); city.groundRect(bk.x0, o.z1 - k, bk.x1, o.z1, yy, K); city.groundRect(o.x0, bk.z0, o.x0 + k, bk.z1, yy, K); city.groundRect(o.x1 - k, bk.z0, o.x1, bk.z1, yy, K); }
  for (const [cx, cz, sx, sz] of [[bk.x0, bk.z0, -1, -1], [bk.x1, bk.z0, 1, -1], [bk.x1, bk.z1, 1, 1], [bk.x0, bk.z1, -1, 1]]) {
    const P = (i, r) => { const a = i / n * Math.PI / 2; return [cx + sx * Math.cos(a) * r, cz + sz * Math.sin(a) * r]; }, up = sx * sz > 0;
    for (let i = 0; i < n; i++) {
      const p = P(i, s), q = P(i + 1, s), [u, v] = up ? [q, p] : [p, q];
      b.tri([cx, y, cz], [u[0], y, u[1]], [v[0], y, v[1]], WALK, F.WALK); b.quad([v[0], 0, v[1]], [u[0], 0, u[1]], [u[0], y, u[1]], [v[0], y, v[1]], CURB);
      if (!city.plain) { const p2 = P(i, s - 0.2), q2 = P(i + 1, s - 0.2), yy = y + 0.006; if (up) b.quad([p[0], yy, p[1]], [p2[0], yy, p2[1]], [q2[0], yy, q2[1]], [q[0], yy, q[1]], 0xcbc7be); else b.quad([q[0], yy, q[1]], [q2[0], yy, q2[1]], [p2[0], yy, p2[1]], [p[0], yy, p[1]], 0xcbc7be); }
    }
    if (city.plain || bk.land === 'fuera') continue;
    { const d = city.D(cx, cz); for (let i = 0; i < n; i++) { const p = P(i, s), q = P(i + 1, s), p2 = P(i, s + 0.42), q2 = P(i + 1, s + 0.42); if (up) d.quad([q[0], Y0, q[1]], [q2[0], Y0, q2[1]], [p2[0], Y0, p2[1]], [p[0], Y0, p[1]], GUT, F.WALK); else d.quad([p[0], Y0, p[1]], [p2[0], Y0, p2[1]], [q2[0], Y0, q2[1]], [q[0], Y0, q[1]], GUT, F.WALK); } }
    // ramps with yellow studs, one towards each street
    const d = city.D(cx, cz), pad = (x, z, w, l) => { d.quad([x - w, y + 0.012, z + l], [x + w, y + 0.012, z + l], [x + w, y + 0.012, z - l], [x - w, y + 0.012, z - l], 0xe0b132); };
    pad(cx - sx * 0.8, cz + sz * (s - 0.62), 0.75, 0.36); pad(cx + sx * (s - 0.62), cz - sz * 0.8, 0.36, 0.75);
  }
}

// ------------------------------------------------------------ signs
const short = (n) => n.toUpperCase().replace('BOULEVARD', 'BLVD').replace('AVENUE', 'AVE').replace('STREET', 'ST').replace('CAUSEWAY', 'CSWY').replace('DRIVE', 'DR');
// green blades with the street names on one corner of every junction
export function nameSigns(city) {
  const m = city.map; if (city.plain) return;
  for (const n of m.nodes) {
    const es = n.edges.map((id) => m.edges[id]), a = es.find((e) => e.road.dir === 'NS'), c = es.find((e) => e.road.dir === 'EW'); if (es.length < 3 || !a || !c || a.road.highway || c.road.highway || !m.onLandRect(n.x, n.z)) continue;
    const x = n.x + a.w / 2 + 2.1, z = n.z + c.w / 2 + 2.1; if (!m.onLandRect(x + 1, z + 1)) continue; const b = city.D(x, z);
    b.cyl(x, 0.15, z, 0.045, 3.1, 8, POST, F.METAL); city.collider(x - 0.08, z - 0.08, x + 0.08, z + 0.08, 3.2, 'pole');
    const blade = (name, yaw, y) => { const s = short(name), w = Math.min(2.4, 0.5 + s.length * 0.135); b.push(new THREE.Matrix4().makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeRotationY(yaw))); b.boxMM(-w / 2, 0, -0.015, w / 2, 0.34, 0.015, GREEN); for (const f of [0, Math.PI]) { b.rotY(f); b.boxMM(-w / 2, 0, 0.015, w / 2, 0.02, 0.017, WHITE); b.boxMM(-w / 2, 0.32, 0.015, w / 2, 0.34, 0.017, WHITE); text(b, s, 0, 0.085, 0.022, textPx(s, w - 0.2, 0.18), 0xffffff, 255); b.pop(); } b.pop(); };
    blade(c.road.name, 0, 3.0); blade(a.road.name, Math.PI / 2, 2.62);
  }
}
// signs over the road: [road, where along it, which way the drivers are going (+1 = growing coordinate), panels]
const OVER = [
  ['I-95 Boulevard', 715, -1, [['CALLE OCHO', 'NEXT LIGHTS'], ['MIA AIRPORT', '36TH ST AND NORTH']]], ['I-95 Boulevard', 275, -1, [['DOWNTOWN', 'FLAGLER ST →'], ['MIA AIRPORT', '↑ STRAIGHT ON']]],
  ['I-95 Boulevard', -165, -1, [['BEACHES', 'TUTTLE CSWY →'], ['MIA AIRPORT', '↑ TERMINAL']]], ['I-95 Boulevard', -605, -1, [['MIA AIRPORT', '↑ DEPARTURES'], ['WYNWOOD', 'WYNWOOD WAY →']]],
  ['I-95 Boulevard', -495, 1, [['DOWNTOWN', '↑ STRAIGHT ON'], ['BEACHES', '← TUTTLE CSWY']]], ['I-95 Boulevard', 165, 1, [['CALLE OCHO', '↑ LITTLE HAVANA'], ['THE KEYS', '↑ DIXIE HWY']]],
  ['Le Jeune Road', -825, -1, [['MIA AIRPORT', '↑ ARRIVALS'], ['RENTAL CARS', 'TERMINAL DR']]], ['Biscayne Boulevard', 55, -1, [['MIDTOWN', '↑ STRAIGHT ON'], ['BEACHES', 'TUTTLE CSWY →']]],
  ['Biscayne Boulevard', -55, 1, [['PORT', 'PORT BLVD →'], ['SOUTH BEACH', '← MACARTHUR']]], ['36th Street', -875, 1, [['DOWNTOWN', '↑ STRAIGHT ON'], ['I-95 BLVD', 'NEXT LIGHTS']]], ['Calle Ocho', -875, 1, [['BRICKELL', '↑ STRAIGHT ON'], ['I-95 BLVD', 'NEXT LIGHTS']]],
];
export function overheads(city) {
  const m = city.map;
  for (const [name, t, way, panels] of OVER) {
    const e = m.edges.find((q) => { if (q.road.name !== name) return false; const A = m.nodes[q.a], B = m.nodes[q.b], ns = q.road.dir === 'NS', a = ns ? A.z : A.x, b = ns ? B.z : B.x; return t > Math.min(a, b) && t < Math.max(a, b); }); if (!e) continue;
    const ns = e.road.dir === 'NS', c = e.road.at, x = ns ? c : t, z = ns ? t : c, hw = e.w / 2; if (!m.onLandRect(x, z)) continue;
    // local +z faces the drivers coming; their side of the road is local -x (they keep right)
    const yaw = ns ? (way > 0 ? Math.PI : 0) : (way > 0 ? -Math.PI / 2 : Math.PI / 2), b = city.B(x, z), cs = Math.cos(yaw), sn = Math.sin(yaw), W = (lx) => [x + lx * cs, z - lx * sn];
    b.push(new THREE.Matrix4().makeTranslation(x, 0, z).multiply(new THREE.Matrix4().makeRotationY(yaw)));
    const X = hw + 1.4; b.cyl(X, 0.1, 0, 0.2, 7.9, 12, POST, F.METAL, 'y', 0.15); for (const y of [6.9, 7.7]) b.boxMM(-0.6, y, -0.09, X, y + 0.16, 0.09, POST, F.METAL); for (let k = 0; k * 1.5 < X; k++) b.boxMM(k * 1.5 - 0.05, 6.95, -0.04, k * 1.5 + 0.05, 7.75, 0.04, POST, F.METAL);
    panels.forEach(([a, c2], i) => { const pw = (X - 0.8) / 2 - 0.15, px = 0.1 + pw / 2 + i * (pw + 0.3) - 0.3; b.boxMM(px - pw / 2, 6.05, 0.1, px + pw / 2, 8.35, 0.2, GREEN); for (const [u0, v0, u1, v1] of [[-pw / 2, 6.05, pw / 2, 6.1], [-pw / 2, 8.3, pw / 2, 8.35], [-pw / 2, 6.05, -pw / 2 + 0.05, 8.35], [pw / 2 - 0.05, 6.05, pw / 2, 8.35]]) b.boxMM(px + u0, v0, 0.2, px + u1, v1, 0.21, WHITE); text(b, a, px, 7.35, 0.22, textPx(a, pw - 0.5, 0.62), 0xffffff, 255); text(b, c2, px, 6.5, 0.22, textPx(c2, pw - 0.5, 0.44), 0xffffff, 255); });
    b.pop(); const [wx, wz] = W(X); city.collider(wx - 0.25, wz - 0.25, wx + 0.25, wz + 0.25, 8, 'pole');
  }
}
