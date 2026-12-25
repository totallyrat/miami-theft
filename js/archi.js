// Building architecture. map.js gives every lot a type (bd.arch) and this file turns it into geometry:
// the shell goes in the chunk mesh (every quality), street dressing in the distance-culled detail mesh,
// and Ultra adds full facade detail plus real shop, cafe and lobby interiors behind see-through glass.
import * as THREE from './three.js';
import { F } from './models.js';
import { Rng } from './game.js';

const Y0 = 0.15;          // top of the lot slab
const YT = 4.1;           // top of the ground floor (the window shader starts its first row here)
const ROOF = 0x6b6e73;
const ROT = { S: 0, N: Math.PI, E: Math.PI / 2, W: -Math.PI / 2 };
const ORDER = ['S', 'E', 'W', 'N'];
const STONE = [0xe8dcc8, 0xd9c8b0, 0xc4b59c, 0xf1ebdf, 0xd8cfc0];

const ch = (v) => Math.max(0, Math.min(255, Math.round(v)));
export function shade(c, k) { return (ch(((c >> 16) & 255) * k) << 16) | (ch(((c >> 8) & 255) * k) << 8) | ch((c & 255) * k); }
function mixc(a, b, t) {
  const f = (s) => ch(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t);
  return (f(16) << 16) | (f(8) << 8) | f(0);
}

// --------------------------------------------------------------------- geometry helpers
// quad facing +z (face-local: x along the wall, z out of the wall)
function fq(b, xa, ya, xb, yb, z, col, flag = 255) { b.quad([xa, ya, z], [xb, ya, z], [xb, yb, z], [xa, yb, z], col, flag); }
// horizontal quads: facing up (floors, decals) / facing down (ceiling lights)
function uq(b, x0, z0, x1, z1, y, col, flag = 255) { b.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], col, flag); }
function dq(b, x0, z0, x1, z1, y, col, flag = 255) { b.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], col, flag); }
const NOTB = { top: false, bottom: false }, NOB = { bottom: false };
function disc(b, x, y, z, rad, n, col, flag = 255, a0 = 0, a1 = Math.PI * 2) {
  for (let i = 0; i < n; i++) {
    const t0 = a0 + (a1 - a0) * i / n, t1 = a0 + (a1 - a0) * (i + 1) / n;
    b.tri([x, y, z], [x + Math.cos(t0) * rad, y + Math.sin(t0) * rad, z], [x + Math.cos(t1) * rad, y + Math.sin(t1) * rad, z], col, flag);
  }
}
// outlines are listed clockwise seen from above (x right, z down) so the walls face out
const rectPts = (x0, z0, x1, z1) => [[x1, z1], [x1, z0], [x0, z0], [x0, z1]];
const octPts = (x0, z0, x1, z1, k) => [[x1, z1 - k], [x1, z0 + k], [x1 - k, z0], [x0 + k, z0], [x0, z0 + k], [x0, z1 - k], [x0 + k, z1], [x1 - k, z1]];
function circPts(cx, cz, R, n) { const p = []; for (let i = 0; i < n; i++) { const a = -Math.PI * 2 * i / n; p.push([cx + Math.cos(a) * R, cz + Math.sin(a) * R]); } return p; }
function roundPts(x0, z0, x1, z1, rads, seg = 5) {
  const C = [[x1, z1, 1, 1], [x1, z0, 1, -1], [x0, z0, -1, -1], [x0, z1, -1, 1]];
  const pts = [];
  for (let i = 0; i < 4; i++) {
    const [x, z, sx, sz] = C[i], R = rads[i];
    if (!R) { pts.push([x, z]); continue; }
    const ox = x - sx * R, oz = z - sz * R, a0 = Math.PI / 2 - i * Math.PI / 2;
    for (let k = 0; k <= seg; k++) { const a = a0 - (Math.PI / 2) * k / seg; pts.push([ox + Math.cos(a) * R, oz + Math.sin(a) * R]); }
  }
  return pts;
}
// extruded convex outline
function prism(b, pts, y0, y1, col, flag, topCol = ROOF, o = {}) {
  const n = pts.length;
  let cx = 0, cz = 0;
  for (const [x, z] of pts) { cx += x / n; cz += z / n; }
  for (let i = 0; i < n; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % n];
    b.quad([ax, y0, az], [bx, y0, bz], [bx, y1, bz], [ax, y1, az], col, flag);
    if (o.top !== false) b.tri([cx, y1, cz], [ax, y1, az], [bx, y1, bz], topCol, o.topFlag !== undefined ? o.topFlag : topCol === ROOF ? F.ROOF : 255);
    if (o.bottom) b.tri([cx, y0, cz], [bx, y0, bz], [ax, y0, az], topCol);
  }
}
function grow(pts, e) {
  let cx = 0, cz = 0;
  for (const [x, z] of pts) { cx += x / pts.length; cz += z / pts.length; }
  return pts.map(([x, z]) => { const l = Math.hypot(x - cx, z - cz) || 1; return [x + (x - cx) / l * e, z + (z - cz) / l * e]; });
}
// a thin bar between two points (bike frames, railings, ladders)
function bar(b, a, c, t, col, flag = 255) {
  const dx = c[0] - a[0], dy = c[1] - a[1], dz = c[2] - a[2], L = Math.hypot(dx, dy, dz);
  if (L < 1e-4) return;
  const y = new THREE.Vector3(dx / L, dy / L, dz / L);
  const x = Math.abs(y.y) < 0.9 ? new THREE.Vector3(0, 1, 0).cross(y).normalize() : new THREE.Vector3(1, 0, 0).cross(y).normalize();
  const z = new THREE.Vector3().crossVectors(x, y);
  b.push(new THREE.Matrix4().makeBasis(x, y, z).setPosition(a[0], a[1], a[2]));
  b.box(0, 0, 0, t, L, t, col, flag);
  b.pop();
}

// 3x5 pixel font for signs and murals
const FONT = {
  A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111', F: '111100110100100',
  G: '011100101101011', J: '001001001101010', H: '101101111101101', I: '111010010010111', K: '101101110101101', L: '100100100100111', M: '101111111101101',
  N: '110101101101101', O: '010101101101010', P: '110101110100100', R: '110101110101101', S: '011100010001110', T: '111010010010010',
  Q: '010101101110011', U: '101101101101111', V: '101101101101010', W: '101101101111010', X: '101101010101101', Y: '101101010010010', Z: '111001010100111',
  0: '111101101101111', 1: '010110010010111', 2: '110001010100111', 3: '110001010001110', 4: '101101111001001', 5: '111100110001110',
  7: '111001010010010', 8: '111101111101111', 9: '111101111001110', '&': '010101010101011', '>': '100010001010100', '<': '001010100010001', '^': '010111101010010', 6: '011100111101111', '-': '000000111000000', '!': '010010010000010',
};
// each glyph is cut into as few rectangles as possible (rows merged downwards)
const GLYPH = {};
function glyphRects(chr) {
  if (GLYPH[chr]) return GLYPH[chr];
  const g = FONT[chr], used = new Array(15).fill(false), out = [];
  if (g) for (let row = 0; row < 5; row++) for (let k = 0; k < 3; k++) {
    if (g[row * 3 + k] !== '1' || used[row * 3 + k]) continue;
    let k1 = k;
    while (k1 + 1 < 3 && g[row * 3 + k1 + 1] === '1' && !used[row * 3 + k1 + 1]) k1++;
    let r1 = row;
    const full = (rr) => { for (let q = k; q <= k1; q++) if (g[rr * 3 + q] !== '1' || used[rr * 3 + q]) return false; return true; };
    while (r1 + 1 < 5 && full(r1 + 1)) r1++;
    for (let rr = row; rr <= r1; rr++) for (let q = k; q <= k1; q++) used[rr * 3 + q] = true;
    out.push([k, row, k1 + 1, r1 + 1]);
  }
  return (GLYPH[chr] = out);
}
// (city chunks have a sign builder, which draws real letters; the blocks are what's left for small rooms and props)
function text(b, str, cx, y, z, px, col, flag = F.EMIT, font = 0) {
  if (b.sg) return b.sg.text(b, str, cx, y, z, px, col, flag === F.EMIT, font);
  const adv = 4 * px, wT = str.length * adv - px;
  let x = cx - wT / 2;
  for (const chr of str) {
    for (const [c0, r0, c1, r1] of glyphRects(chr)) fq(b, x + c0 * px, y + (5 - r1) * px, x + c1 * px, y + (5 - r0) * px, z, col, flag);
    x += adv;
  }
}
export { text };
// a wire fence you see through: posts, a top rail, wires across (and on Ultra the mesh itself)
export function wires(city, d, x0, z0, x1, z1, y0, h) {
  const W = 0x9aa0a6, ns = z1 - z0 > x1 - x0, L = ns ? z1 - z0 : x1 - x0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, line = (y, r, c) => (ns ? d.boxMM(cx - r, y - r, z0, cx + r, y + r, z1, c, F.METAL) : d.boxMM(x0, y - r, cz - r, x1, y + r, cz + r, c, F.METAL));
  if (city.q.ultra) d.boxMM(x0, y0, z0, x1, h, z1, W, F.GLASS); line(h, 0.035, 0x7c838a); line(y0 + 0.08, 0.02, 0x7c838a); const n = city.q.draw > 500 ? 11 : 7; for (let k = 1; k < n; k++) line(y0 + (h - y0) * k / n, 0.009, W);
  for (let i = 0, m = Math.max(1, Math.round(L / 3.2)); i <= m; i++) { const t = L * i / m; d.cyl(ns ? cx : x0 + t, y0 - 0.1, ns ? z0 + t : cz, 0.04, h - y0 + 0.16, 6, 0x7c838a, F.METAL); }
}
export const textPx = (str, w, h) => Math.min(w / Math.max(1, str.length * 4 - 1), h / 5);

// --------------------------------------------------------------------- context
function ctxOf(city, bd) {
  // more shapes on the skyline: some slabs become wavy-balcony condos, some glass towers stacked boxes, and some of the
  // small blocks in the older neighbourhoods Mediterranean arcades (decided by the lot's own seed, saves are unaffected)
  if (!bd.mega && !bd.arch0) {
    const t = (bd.seed * 53.7) % 1; bd.arch0 = bd.arch;
    const small = Math.min(bd.x1 - bd.x0, bd.z1 - bd.z0);
    if (bd.arch === 'slab' && bd.h > 24 && small > 13 && t < 0.55) bd.arch = 'wave';
    else if (bd.arch === 'hotel' && small > 14 && t < 0.35) bd.arch = 'wave';
    else if (bd.arch === 'glass' && small > 17 && t < 0.3) bd.arch = 'stack';
    else if ((bd.arch === 'midrise' || bd.arch === 'shops') && ['havana', 'grove', 'beach', 'midtown'].includes(bd.style) && t < (bd.style === 'midtown' ? 0.22 : 0.5)) bd.arch = 'medi';
  }
  const cx = (bd.x0 + bd.x1) / 2, cz = (bd.z0 + bd.z1) / 2;
  const fr = bd.front || {};
  const fronts = ORDER.filter((s) => fr[s]);
  const bk = bd.bk || [bd.x0 - 2, bd.z0 - 2, bd.x1 + 2, bd.z1 + 2];
  const c = {
    city, bd, r: new Rng(Math.floor(bd.seed * 1e9) + 7),
    b: city.B(cx, cz), d: city.D(cx, cz), gl: city.extra ? city.Gl(cx, cz) : null, in: city.ultra ? city.I(cx, cz) : null,
    ultra: city.extra, low: !city.ultra && city.q.draw < 300,
    x0: bd.x0, x1: bd.x1, z0: bd.z0, z1: bd.z1, w: bd.x1 - bd.x0, dp: bd.z1 - bd.z0, cx, cz,
    fronts, main: fronts[0] || 'S', roofs: [], top: bd.h, shopSides: [],
  };
  // every building picks its own windows (render.js / ultra.js draw them); its own dice, so the layout of the city doesn't move
  const q = (bd.seed * 97.31) % 1, pk = (a) => a[Math.floor(q * a.length)];
  const brick = (bd.col >> 16 & 255) > (bd.col >> 8 & 255) * 1.55 && (bd.col >> 16 & 255) < 200;
  c.q = q; c.brick = brick;
  c.W = F.WIN + (brick ? pk([4, 4, 0, 6]) : pk({ tiered: [7, 7, 1, 7], slab: [5, 0, 2, 5], midrise: [0, 1, 6, 7, 3], shops: bd.style === 'havana' ? [3, 6, 3] : [0, 6, 1, 3], loft: [4], warehouse: [2, 0], deco: [1, 1, 0, 5, 1], hotel: [5, 2, 1, 5],
    podium: [2, 7, 5], medi: [6, 3], wave: [5], stack: [2, 5] }[bd.arch] || [0, 1, 7]));
  c.CW = F.CURTAIN + pk({ round: [1, 3, 2], twist: [3, 0], podium: [0, 1, 3, 2] }[bd.arch] || [0, 1, 2, 3, 4, 0, 1]);
  c.F = {
    S: { s: 'S', cx, cz: bd.z1, len: c.w, dep: c.dp, gap: bk[3] - bd.z1 },
    N: { s: 'N', cx, cz: bd.z0, len: c.w, dep: c.dp, gap: bd.z0 - bk[1] },
    E: { s: 'E', cx: bd.x1, cz, len: c.dp, dep: c.w, gap: bk[2] - bd.x1 },
    W: { s: 'W', cx: bd.x0, cz, len: c.dp, dep: c.w, gap: bd.x0 - bk[0] },
  };
  return c;
}
// run fn with every builder in this face's frame (x along the wall, +z out of it, y up)
function face(c, s, fn) {
  const f = c.F[s];
  const m = new THREE.Matrix4().makeTranslation(f.cx, 0, f.cz).multiply(new THREE.Matrix4().makeRotationY(ROT[s]));
  c.b.push(m); c.d.push(m); if (c.gl) c.gl.push(m);
  fn(f.len, f);
  c.b.pop(); c.d.pop(); if (c.gl) c.gl.pop();
}
function toW(c, s, lx, lz) {
  const f = c.F[s], a = ROT[s], co = Math.cos(a), si = Math.sin(a);
  return [f.cx + lx * co + lz * si, f.cz - lx * si + lz * co];
}

// --------------------------------------------------------------------- ground floors
// 'shops' / 'lobby': recessed glass storefronts on every street side; returns where the upper floors start
function groundFloor(c, mode, col, pierCol) {
  const { b, bd } = c;
  const fs = c.fronts;
  if (mode === 'none' || !fs.length) return Y0;
  if (mode === 'door') { face(c, c.main, (len) => door(c, len, col)); return Y0; }
  const lobby = mode === 'lobby';
  const RC = lobby ? 1.6 : 0.9, SD = lobby ? 9 : 6;
  const has = (s) => fs.includes(s);
  const opp = { S: 'N', N: 'S', E: 'W', W: 'E' };
  const depth = {};
  for (const s of fs) depth[s] = Math.max(1.5, Math.min(SD, has(opp[s]) ? c.F[s].dep / 2 - RC - 0.2 : c.F[s].dep - RC - 0.5));
  const g = [bd.x0 + (has('W') ? RC : 0), bd.z0 + (has('N') ? RC : 0), bd.x1 - (has('E') ? RC : 0), bd.z1 - (has('S') ? RC : 0)];
  const gc = shade(col, 0.82);
  if (!c.ultra) b.boxMM(g[0], Y0, g[1], g[2], YT, g[3], gc, 255, { top: false });
  else {
    const k = [has('W') ? g[0] + depth.W : bd.x0 + 0.3, has('N') ? g[1] + depth.N : bd.z0 + 0.3, has('E') ? g[2] - depth.E : bd.x1 - 0.3, has('S') ? g[3] - depth.S : bd.z1 - 0.3];
    if (k[2] - k[0] > 1 && k[3] - k[1] > 1) b.boxMM(k[0], Y0, k[1], k[2], YT, k[3], gc, 255, { top: false });
    if (!has('W')) b.boxMM(bd.x0, Y0, bd.z0, bd.x0 + 0.3, YT, bd.z1, gc, 255, { top: false });
    if (!has('E')) b.boxMM(bd.x1 - 0.3, Y0, bd.z0, bd.x1, YT, bd.z1, gc, 255, { top: false });
    if (!has('N')) b.boxMM(bd.x0, Y0, bd.z0, bd.x1, YT, bd.z0 + 0.3, gc, 255, { top: false });
    if (!has('S')) b.boxMM(bd.x0, Y0, bd.z1 - 0.3, bd.x1, YT, bd.z1, gc, 255, { top: false });
    b.boxMM(g[0], YT - 0.12, g[1], g[2], YT - 0.02, g[3], 0xefebe3, 255, { top: false });
  }
  for (const s of fs) { c.shopSides.push(s); face(c, s, (len, f) => storefront(c, len, f, RC, depth[s], lobby, pierCol || shade(col, 0.7))); }
  return YT;
}

const SHOPS = {
  downtown: ['cafe', 'restaurant', 'clothes', 'pharmacy', 'cafe', 'bar', 'empty'],
  brickell: ['cafe', 'restaurant', 'clothes', 'bar', 'salon', 'cafe'],
  midtown: ['clothes', 'cafe', 'restaurant', 'grocery', 'salon', 'bar', 'empty'],
  wynwood: ['gallery', 'gallery', 'cafe', 'bar', 'clothes', 'restaurant'],
  industrial: ['grocery', 'empty', 'restaurant', 'empty'],
  havana: ['cafe', 'cafe', 'grocery', 'salon', 'pharmacy', 'restaurant', 'clothes'],
  grove: ['cafe', 'restaurant', 'gallery', 'clothes'],
  beach: ['bar', 'bar', 'restaurant', 'clothes', 'cafe', 'grocery'],
};
const WORDS = {
  cafe: ['CAFE', 'CAFECITO', 'COFFEE', 'ESPRESSO'], restaurant: ['TACOS', 'PIZZA', 'SUSHI', 'GRILL', 'CUBAN', 'BURGERS'],
  clothes: ['FASHION', 'STYLE', 'DENIM', 'SHOES', 'VINTAGE'], grocery: ['MARKET', 'BODEGA', 'DELI', '24H'],
  bar: ['JUICE', 'LOUNGE', 'TIKI', 'SHAKES', 'SODA BAR'], gallery: ['GALLERY', 'ART', 'STUDIO'], salon: ['NAILS', 'SALON', 'BARBER'],
  pharmacy: ['PHARMACY', 'FARMACIA'], empty: ['FOR LEASE'],
};
const SIGNCOL = [0xff2fa0, 0x29f0ff, 0xffe14d, 0x3dff8b, 0xff7b3a, 0xb05cff, 0xffffff, 0xff4040];
const AWN = [0x1e6b52, 0xb22234, 0x1d3f8a, 0xe8a33d, 0x333333, 0x7a2a5a, 0x2a8a8a, 0xf2f2f2];

function storefront(c, len, f, RC, SD, lobby, pierCol) {
  const { b, d, gl, r, bd } = c;
  const n = lobby ? 1 : Math.max(1, Math.round(len / r.range(6.5, 9.5)));
  const bw = len / n, L = -len / 2;
  dq(b, L, -RC, -L, 0, YT - 0.14, 0xdedad2); // soffit
  for (let i = 0; i <= n; i++) {
    const x = L + i * bw;
    const [xa, xb] = i === 0 ? [L, L + RC] : i === n ? [-L - RC, -L] : [x - 0.28, x + 0.28];
    b.boxMM(xa, Y0, -RC, xb, YT - 0.14, 0, c.arches ? bd.col : pierCol, c.brick ? F.BRICK : c.arches ? F.STUCCO : lobby ? F.STONE : F.STUCCO, { top: false, bottom: false, back: false });
  }
  for (let i = 0; i < n; i++) {
    const xa = L + i * bw + (i === 0 ? RC : 0.28), xb = L + (i + 1) * bw - (i === n - 1 ? RC : 0.28);
    if (xb - xa < 1.2) continue;
    const ty = lobby ? YT - 0.14 : YT - 1.0;
    const type = lobby ? 'lobby' : r.pick(SHOPS[bd.style] || SHOPS.midtown);
    if (!lobby) { fq(b, xa, ty, xb, YT - 0.14, -RC + 0.2, shade(pierCol, 0.85)); dq(b, xa, -RC, xb, -RC + 0.2, ty, shade(pierCol, 0.7)); } // sign band
    if (gl) fq(gl, xa, Y0, xb, ty, -RC, 0xbfe6ff);
    else fq(b, xa, Y0, xb, ty, -RC + 0.02, lobby ? 0x3a5468 : 0x34495a, F.GLASS);
    if (c.arches && !lobby) { // arcade: the corners above each opening are filled down to a round arch
      const m = (xa + xb) / 2, w = xb - xa, rx = w / 2, ry = Math.min(rx, 1.5), yT = YT - 0.14, n2 = c.low ? 6 : 10;
      for (let k = 0; k < n2; k++) {
        const a0 = Math.PI * k / n2, a1 = Math.PI * (k + 1) / n2, x0 = m + Math.cos(a0) * rx, x1 = m + Math.cos(a1) * rx, y0 = yT - ry - 0.1 + Math.sin(a0) * ry, y1 = yT - ry - 0.1 + Math.sin(a1) * ry;
        b.quad([x1, y1, 0], [x0, y0, 0], [x0, yT, 0], [x1, yT, 0], bd.col, F.STUCCO);
        b.quad([x0, y0, 0], [x1, y1, 0], [x1, y1, -0.45], [x0, y0, -0.45], shade(bd.col, 0.9), F.STUCCO);
      }
    }
    // door frame
    const dx = lobby ? 0 : (xa + xb) / 2 + r.range(-0.25, 0.25) * (xb - xa - 2);
    const fc = lobby ? 0xb8bcc2 : 0x2a2d33;
    if (c.ultra) {
      d.boxMM(dx - 0.95, Y0, -RC, dx - 0.87, Math.min(ty, 2.6), -RC + 0.08, fc, F.METAL, NOTB);
      d.boxMM(dx + 0.87, Y0, -RC, dx + 0.95, Math.min(ty, 2.6), -RC + 0.08, fc, F.METAL, NOTB);
      d.boxMM(dx - 0.95, 2.52, -RC, dx + 0.95, 2.6, -RC + 0.08, fc, F.METAL);
    } else if (!c.low) fq(d, dx - 0.9, Y0, dx + 0.9, 2.55, -RC + 0.04, 0x1c2228, F.GLASS);
    if (lobby) {
      if (c.ultra) for (let x = xa + 2.6; x < xb - 1.5; x += 2.6) if (Math.abs(x - dx) > 1.2) d.boxMM(x - 0.04, Y0, -RC, x + 0.04, ty, -RC + 0.06, fc, F.METAL, NOTB);
      // canopy over the entrance + house number
      b.boxMM(dx - 2.6, 3.2, -RC, dx + 2.6, 3.4, 1.8, 0xe6e6e6, F.METAL, { bottom: true });
      d.boxMM(dx - 2.5, 3.15, 1.6, dx + 2.5, 3.2, 1.75, 0xfff2d0, F.EMIT);
      if (c.ultra) text(d, String(100 + Math.floor(r.next() * 899)), dx, 3.45, 1.81, 0.09, 0xffffff, F.EMIT);
    } else {
      // sign
      const word = r.pick(WORDS[type] || WORDS.cafe), sc = r.pick(SIGNCOL);
      const sw = Math.min(xb - xa - 0.6, word.length * 0.75 + 1);
      fq(d, (xa + xb) / 2 - sw / 2, ty + 0.15, (xa + xb) / 2 + sw / 2, YT - 0.28, -RC + 0.26, type === 'empty' ? 0xdddddd : c.low ? shade(sc, 0.5) : 0x1a1c22); // (no lettering on Low, so the board takes its colour)
      if (!c.low) {
        const px = textPx(word, sw - 0.3, YT - 0.28 - ty - 0.35);
        text(d, word, (xa + xb) / 2, ty + 0.15 + (YT - 0.43 - ty - px * 5) / 2 + 0.07, -RC + 0.29, px, type === 'empty' ? 0x333333 : sc, type === 'empty' ? 255 : F.EMIT);
      }
      // awning
      if (r.chance(type === 'cafe' || type === 'restaurant' ? 0.8 : 0.4)) {
        const ac = r.pick(AWN), za = -RC + 0.2, zb = Math.min(1.5, f.gap + 0.8), yA = ty - 0.02, yB = ty - 0.75;
        d.hexa([[xa, yA - 0.06, za], [xb, yA - 0.06, za], [xb, yB - 0.06, zb], [xa, yB - 0.06, zb], [xa, yA, za], [xb, yA, za], [xb, yB, zb], [xa, yB, zb]], ac, 255, { bottom: true, back: false, left: false, right: false, front: false });
        fq(d, xa, yB - 0.32, xb, yB, zb, ac); dq(d, xa, zb - 0.04, xb, zb, yB - 0.32, shade(ac, 0.7));
        if (c.ultra) for (let x = xa + 0.45; x < xb - 0.2; x += 0.9) fq(d, x, yB - 0.32, Math.min(x + 0.45, xb), yB, zb + 0.01, 0xf4f1ea);
      }
      if (type === 'pharmacy') { d.boxMM(xb - 0.9, ty + 0.4, -RC + 0.2, xb - 0.5, ty + 1.6, 0.9, 0x2a2d33); d.boxMM(xb - 0.75, ty + 0.55, 0.3, xb - 0.65, ty + 1.45, 0.95, 0x2bdc5a, F.EMIT); d.boxMM(xb - 0.75, ty + 0.95, 0.15, xb - 0.65, ty + 1.05, 1.1, 0x2bdc5a, F.EMIT); }
      // partitions between shops
      if (c.ultra && i > 0) d.boxMM(xa - 0.34, Y0, -RC - SD, xa - 0.22, ty, -RC, 0xe8e4dc);
      // outdoor seating
      if ((type === 'cafe' || type === 'restaurant' || type === 'bar') && !c.low && f.gap + 3 > 3.5 && r.chance(0.7)) {
        for (let x = xa + 1.2, k = 0; x < xb - 0.8 && k < 2; x += 2.4, k++) cafeTable(d, x, Math.max(1.1, Math.min(f.gap * 0.5 + 0.6, f.gap + 1.2)), r, c.ultra);
      }
    }
    if (c.ultra) interior(c, type, xa, xb, -RC - SD, -RC, YT - 0.12);
  }
}

function door(c, len, col) {
  const { b, d, r } = c;
  const x = r.range(-len * 0.25, len * 0.25);
  fq(b, x - 0.9, Y0, x + 0.9, 2.5, 0.02, 0x2b2f36, F.GLASS);
  d.boxMM(x - 1.1, 2.5, 0, x + 1.1, 2.7, 0.12, shade(col, 0.7));
  d.boxMM(x - 1.3, 2.75, 0, x + 1.3, 2.9, 1.3, r.pick(AWN), 255, { bottom: true });
  d.boxMM(x - 0.15, 2.2, 0.02, x + 0.15, 2.4, 0.12, 0xfff0c0, F.EMIT);
  d.boxMM(x - 1.2, 0.15, 0, x + 1.2, 0.3, 0.6, 0xbdb6aa);
  if (c.ultra) text(d, String(10 + Math.floor(r.next() * 989)), x + 1.4, 2.2, 0.03, 0.06, 0xffffff, F.PLAIN);
}

function cafeTable(d, x, z, r, ultra) {
  d.box(x, Y0, z, 0.08, 0.72, 0.08, 0x333333, F.METAL, NOTB);
  d.cyl(x, 0.85, z, 0.4, 0.04, ultra ? 8 : 6, 0xf2f2f2);
  for (const s of [-1, 1]) { d.box(x + s * 0.62, Y0, z, 0.42, 0.45, 0.42, 0x6b4a2e, 255, NOB); if (ultra) d.box(x + s * 0.82, 0.6, z, 0.05, 0.45, 0.42, 0x6b4a2e, 255, NOB); }
  if (ultra && r.chance(0.5)) { d.box(x, 0.87, z, 0.04, 1.4, 0.04, 0xdddddd, 255, NOTB); d.cyl(x, 2.0, z, 1.25, 0.5, 6, r.pick([0xffffff, 0xd94b4b, 0x2a6bd2, 0xf2c14e]), 255, 'y', 0.05, false); }
}

// --------------------------------------------------------------------- Ultra interiors
const INT = {
  cafe: { floor: 0x8a6a4a, wall: 0xf1e3c8 }, restaurant: { floor: 0x5a4636, wall: 0xc9a27a }, clothes: { floor: 0xe7e2da, wall: 0xffffff },
  grocery: { floor: 0xd8d8d0, wall: 0xe8f0ea }, bar: { floor: 0x2c2420, wall: 0x3a2a3a }, gallery: { floor: 0xcfcac2, wall: 0xffffff },
  salon: { floor: 0xf0e8e8, wall: 0xf7d6e0 }, pharmacy: { floor: 0xeeeeee, wall: 0xe6f4ea }, empty: { floor: 0x9a968e, wall: 0xd8d4cc },
  lobby: { floor: 0xe9e4dc, wall: 0x8a7a6a },
};
const GOODS = [0xd94b4b, 0x2a6bd2, 0xf2c14e, 0x3a9a5a, 0xffffff, 0xff8a3d, 0x8a4ad9, 0x222222];
function interior(c, type, xa, xb, zb, zf, yc) {
  const d = c.in || c.d, r = c.r; // Ultra: interiors get their own close-range, non-shadow-casting mesh
  const T = INT[type] || INT.empty;
  const W = xb - xa, D = zf - zb, mx = (xa + xb) / 2;
  if (W < 1.5 || D < 1.2) return;
  uq(d, xa, zb, xb, zf, Y0 + 0.03, T.floor, type === 'cafe' || type === 'bar' || type === 'restaurant' || type === 'gallery' ? F.WOOD : F.STONE);
  fq(d, xa, Y0, xb, yc, zb + 0.03, T.wall);
  const lamps = Math.max(1, Math.round(W / 3));
  for (let i = 0; i < lamps; i++) { const x = xa + W * (i + 0.5) / lamps; dq(d, x - 0.5, zb + D * 0.3, x + 0.5, zb + D * 0.7, yc - 0.03, 0xfff3dc, F.EMIT); }
  const fy = Y0 + 0.03;
  switch (type) {
    case 'cafe': case 'restaurant': {
      d.boxMM(xa + 0.3, fy, zb + 0.1, xb - 0.3, fy + 1.0, zb + 0.75, type === 'cafe' ? 0x6b4a2e : 0x3a3a3a, 255, NOTB);
      d.boxMM(xa + 0.25, fy + 1.0, zb + 0.05, xb - 0.25, fy + 1.06, zb + 0.8, 0xe8e2d8, 255, NOB);
      d.box(mx - 0.4, fy + 1.06, zb + 0.35, 0.5, 0.45, 0.4, 0xb8bcc2, F.METAL, NOB);
      fq(d, mx - Math.min(1.4, W / 3), 1.9, mx + Math.min(1.4, W / 3), 2.8, zb + 0.05, 0x1a1a1a, F.EMIT);
      for (let y = 2.05; y < 2.7; y += 0.18) fq(d, mx - Math.min(1.2, W / 3 - 0.2), y, mx + Math.min(0.6, W / 4), y + 0.06, zb + 0.06, 0xf4f1ea, F.EMIT);
      for (let x = xa + 1.0, k = 0; x < xb - 0.7 && k < 3; x += 1.8, k++) {
        const z = zb + D * 0.62;
        d.box(x, fy, z, 0.08, 0.72, 0.08, 0x333333, F.METAL, NOTB); d.box(x, fy + 0.72, z, 0.8, 0.05, 0.8, type === 'cafe' ? 0xf2f2f2 : 0x7a5a3a, 255, NOB);
        d.box(x - 0.6, fy, z, 0.4, 0.45, 0.4, 0x8a5a33, 255, NOB); d.box(x + 0.6, fy, z, 0.4, 0.45, 0.4, 0x8a5a33, 255, NOB);
        d.box(x, yc - 0.8, z, 0.3, 0.22, 0.3, 0xffd9a0, F.EMIT, { top: false });
      }
      break;
    }
    case 'clothes': {
      for (let x = xa + 0.8, k = 0; x < xb - 0.5 && k < 3; x += 1.9, k++) {
        const z = zb + D * 0.45;
        d.box(x - 0.6, fy, z, 0.04, 1.4, 0.04, 0xb8bcc2, F.METAL, NOTB); d.box(x + 0.6, fy, z, 0.04, 1.4, 0.04, 0xb8bcc2, F.METAL, NOTB);
        d.box(x, fy + 1.4, z, 1.24, 0.04, 0.04, 0xb8bcc2, F.METAL);
        for (let k = -0.45; k <= 0.46; k += 0.3) d.box(x + k, fy + 0.6, z, 0.08, 0.75, 0.45, r.pick(GOODS), 255, NOB);
      }
      // mannequins in the window
      for (const x of [xa + 0.6, xb - 0.6]) { d.box(x, fy, zf - 0.6, 0.04, 0.9, 0.04, 0x333333, 255, NOTB); d.box(x, fy + 0.9, zf - 0.6, 0.4, 0.65, 0.22, r.pick(GOODS), 255, NOB); d.box(x, fy + 1.58, zf - 0.6, 0.16, 0.22, 0.18, 0xe8e0d6, 255, NOB); }
      d.boxMM(xb - 1.6, fy, zb + 0.3, xb - 0.3, fy + 1.0, zb + 0.9, 0xffffff, 255, NOB);
      break;
    }
    case 'grocery': case 'pharmacy': {
      for (let x = xa + 0.9, k = 0; x < xb - 0.6 && k < 3; x += 1.8, k++) {
        if (zf - 1.4 - (zb + 0.9) < 0.6) break;
        d.boxMM(x - 0.3, fy, zb + 0.9, x + 0.3, fy + 1.7, zf - 1.4, 0xe0e0e0, 255, NOB);
        // rows of products on both sides (quads, not boxes)
        for (let y = fy + 0.25; y < fy + 1.6; y += 0.45) {
          d.quad([x + 0.31, y, zf - 1.5], [x + 0.31, y, zb + 1.0], [x + 0.31, y + 0.3, zb + 1.0], [x + 0.31, y + 0.3, zf - 1.5], r.pick(GOODS));
          d.quad([x - 0.31, y, zb + 1.0], [x - 0.31, y, zf - 1.5], [x - 0.31, y + 0.3, zf - 1.5], [x - 0.31, y + 0.3, zb + 1.0], r.pick(GOODS));
        }
      }
      // fridges along the back
      d.boxMM(xa + 0.2, fy, zb + 0.05, xb - 0.2, fy + 2.1, zb + 0.6, 0xdde8f0, 255, NOTB);
      fq(d, xa + 0.3, fy + 0.2, xb - 0.3, fy + 2.0, zb + 0.61, 0xcfefff, F.EMIT);
      d.boxMM(xb - 1.5, fy, zf - 1.0, xb - 0.3, fy + 0.95, zf - 0.4, 0x5a5a5a, 255, NOB);
      break;
    }
    case 'bar': {
      d.boxMM(xa + 0.3, fy, zb + 0.9, xb - 0.6, fy + 1.05, zb + 1.5, 0x5a3a24, 255, NOTB);
      d.boxMM(xa + 0.25, fy + 1.05, zb + 0.85, xb - 0.55, fy + 1.1, zb + 1.55, 0x2a1a10, 255, NOB);
      for (let y = 1.4; y < 2.6; y += 0.45) {
        d.boxMM(xa + 0.3, y, zb + 0.05, xb - 0.3, y + 0.04, zb + 0.35, 0x3a2a1a, 255, { bottom: false });
        for (let x = xa + 0.4; x < xb - 0.5; x += 0.5) fq(d, x, y + 0.04, x + 0.3, y + 0.32, zb + 0.2, r.pick([0x3dff8b, 0xffb040, 0x29f0ff, 0xff4060]), F.EMIT);
      }
      for (let x = xa + 0.7, k = 0; x < xb - 0.8 && k < 5; x += 0.9, k++) { d.box(x, fy, zb + 2.0, 0.06, 0.75, 0.06, 0x333333, F.METAL, NOTB); d.box(x, fy + 0.75, zb + 2.0, 0.36, 0.06, 0.36, 0xb22234, 255, NOB); }
      if (c.ultra) text(d, r.pick(['OPEN', 'BAR', 'LIVE']), mx, 2.75, zb + 0.06, 0.08, r.pick(SIGNCOL), F.EMIT);
      break;
    }
    case 'gallery': {
      for (let i = 0; i < 3; i++) {
        const x = xa + W * (i + 0.5) / 3, pw = Math.min(1.6, W / 3 - 0.4);
        fq(d, x - pw / 2 - 0.06, 1.14, x + pw / 2 + 0.06, 2.46, zb + 0.05, 0x222222);
        fq(d, x - pw / 2, 1.2, x + pw / 2, 2.4, zb + 0.06, r.pick(GOODS));
        fq(d, x - pw / 4, 1.5, x + pw / 5, 2.1, zb + 0.07, r.pick(GOODS));
      }
      d.box(mx, fy, zb + D * 0.55, 0.6, 0.9, 0.6, 0xffffff, 255, NOB);
      d.cyl(mx, fy + 0.9, zb + D * 0.55, 0.22, 0.6, 5, r.pick(GOODS), F.METAL, 'y', 0.05);
      break;
    }
    case 'salon': {
      for (let x = xa + 0.8; x < xb - 0.5; x += 1.5) {
        fq(d, x - 0.4, 1.1, x + 0.4, 2.2, zb + 0.05, 0xcfd8e0, F.METAL);
        d.box(x, fy, zb + 1.0, 0.6, 0.5, 0.6, 0x222222, 255, NOB); d.box(x, fy + 0.5, zb + 1.28, 0.6, 0.65, 0.08, 0x222222, 255, NOB);
      }
      break;
    }
    case 'lobby': {
      const ew = 1.2, ne = Math.max(1, Math.min(4, Math.floor((W - 2) / 2.4)));
      for (let i = 0; i < ne; i++) { const x = mx + (i - (ne - 1) / 2) * 2.4; fq(d, x - ew / 2, fy, x + ew / 2, fy + 2.3, zb + 0.05, 0xb8bcc2, F.METAL); fq(d, x - 0.01, fy, x + 0.01, fy + 2.3, zb + 0.06, 0x555555); d.box(x, fy + 2.45, zb + 0.06, 0.3, 0.12, 0.03, 0xffb040, F.EMIT); }
      const dz = zb + D * 0.45;
      d.boxMM(mx - 1.6, fy, dz - 0.4, mx + 1.6, fy + 1.05, dz + 0.4, 0x3a2a22, 255, NOTB);
      d.boxMM(mx - 1.7, fy + 1.05, dz - 0.5, mx + 1.7, fy + 1.12, dz + 0.5, 0xe9e4dc, 255, NOB);
      for (const x of [xa + 1.2, xb - 1.2]) {
        d.boxMM(x - 0.9, fy, zf - 2.4, x + 0.9, fy + 0.42, zf - 1.6, 0x2a2d33, 255, NOB); d.boxMM(x - 0.9, fy + 0.42, zf - 2.4, x + 0.9, fy + 0.85, zf - 2.2, 0x2a2d33, 255, NOB);
        d.box(x, fy, zb + 1.0, 0.6, 0.55, 0.6, 0xd8d2c4, 255, NOB); d.cyl(x, fy + 0.55, zb + 1.0, 0.55, 1.3, 5, 0x3f8f3a, 255, 'y', 0.1);
      }
      fq(d, mx + 2.2, 1.2, Math.min(xb - 0.4, mx + 4.2), 3.2, zb + 0.06, r.pick(GOODS));
      break;
    }
    default: {
      if (c.ultra) text(d, 'FOR LEASE', mx, 1.5, zf + 0.02, 0.07, 0xd94b4b, 255);
    }
  }
}

// --------------------------------------------------------------------- facade detail
// floor ledges: one ring per floor just under the window sills (Ultra)
function sills(c, R, y0, y1, col, out = 0.14, every = 1) {
  const b = c.d;
  let n = 0;
  for (let k = Math.ceil((y0 - 1.58) / 3.5 - 1e-6); ; k += every) {
    const y = 1.58 + 3.5 * k;
    if (y > y1 - 0.5) break;
    if (y < y0 + 0.3) continue;
    b.boxMM(R[0] - out, y - 0.14, R[1] - out, R[2] + out, y, R[3] + out, col);
    if (++n > 40) break;
  }
}
// vertical piers between window columns (window grid is world aligned every 3.2 m)
function pilasters(c, R, y0, y1, col, step = 6.4, out = 0.25, b = c.d) {
  for (let x = Math.ceil((R[0] + 1) / step) * step; x < R[2] - 1; x += step) { b.boxMM(x - 0.3, y0, R[3], x + 0.3, y1, R[3] + out, col, 255, { back: false, bottom: false }); b.boxMM(x - 0.3, y0, R[1] - out, x + 0.3, y1, R[1], col, 255, { front: false, bottom: false }); }
  for (let z = Math.ceil((R[1] + 1) / step) * step; z < R[3] - 1; z += step) { b.boxMM(R[2], y0, z - 0.3, R[2] + out, y1, z + 0.3, col, 255, { left: false, bottom: false }); b.boxMM(R[0] - out, y0, z - 0.3, R[0], y1, z + 0.3, col, 255, { right: false, bottom: false }); }
}
// curtain wall fins (line up with every 2nd mullion)
function fins(c, R, y0, y1, col) {
  pilasters(c, R, y0, y1, col, 3.2, 0.45);
}
function cornice(b, R, y, col, out = 0.45, h = 0.6) { b.boxMM(R[0] - out, y - h, R[1] - out, R[2] + out, y, R[3] + out, col); }
function parapet(b, R, y, col, h = 0.9, t = 0.25) {
  const [x0, z0, x1, z1] = R, y1 = y + h, top = shade(col, 1.08);
  // outside walls
  prism(b, rectPts(x0, z0, x1, z1), y, y1, col, 255, top, { top: false });
  // inside walls (facing the roof)
  b.quad([x0 + t, y, z1 - t], [x0 + t, y, z0 + t], [x0 + t, y1, z0 + t], [x0 + t, y1, z1 - t], col);
  b.quad([x1 - t, y, z0 + t], [x1 - t, y, z1 - t], [x1 - t, y1, z1 - t], [x1 - t, y1, z0 + t], col);
  b.quad([x0 + t, y, z0 + t], [x1 - t, y, z0 + t], [x1 - t, y1, z0 + t], [x0 + t, y1, z0 + t], col);
  b.quad([x1 - t, y, z1 - t], [x0 + t, y, z1 - t], [x0 + t, y1, z1 - t], [x1 - t, y1, z1 - t], col);
  // cap
  uq(b, x0, z0, x1, z0 + t, y1, top); uq(b, x0, z1 - t, x1, z1, y1, top); uq(b, x0, z0 + t, x0 + t, z1 - t, y1, top); uq(b, x1 - t, z0 + t, x1, z1 - t, y1, top);
}
function balconies(c, R, y0, y1, sides, col, deep = 1.5) {
  const { b, d, gl } = c;
  for (let k = Math.ceil((y0 - 0.6) / 3.5); ; k++) {
    const y = 0.6 + 3.5 * k;
    if (y > y1 - 2) break;
    if (y < y0 + 0.4) continue;
    for (const s of sides) {
      const [xa, za, xb, zb] = s === 'S' ? [R[0] + 0.6, R[3], R[2] - 0.6, R[3] + deep] : s === 'N' ? [R[0] + 0.6, R[1] - deep, R[2] - 0.6, R[1]]
        : s === 'E' ? [R[2], R[1] + 0.6, R[2] + deep, R[3] - 0.6] : [R[0] - deep, R[1] + 0.6, R[0], R[3] - 0.6];
      b.boxMM(xa, y, za, xb, y + 0.18, zb, col, 255, { bottom: true });
      if (gl) {
        // glass rail + steel top rail
        const fx = s === 'E' ? xb : s === 'W' ? xa : 0, fz = s === 'S' ? zb : s === 'N' ? za : 0;
        if (s === 'S' || s === 'N') { gl.quad([xa, y + 0.18, fz], [xb, y + 0.18, fz], [xb, y + 1.15, fz], [xa, y + 1.15, fz], 0xbfe6ff); d.boxMM(xa, y + 1.12, fz - 0.03, xb, y + 1.18, fz + 0.03, 0xd0d4da, F.METAL); }
        else { gl.quad([fx, y + 0.18, za], [fx, y + 0.18, zb], [fx, y + 1.15, zb], [fx, y + 1.15, za], 0xbfe6ff); d.boxMM(fx - 0.03, y + 1.12, za, fx + 0.03, y + 1.18, zb, 0xd0d4da, F.METAL); }
      } else if (!c.low) {
        if (s === 'S' || s === 'N') { const fz = s === 'S' ? zb : za; d.boxMM(xa, y + 0.18, fz - 0.04, xb, y + 1.0, fz + 0.04, 0x8fb4c8, F.GLASS); }
        else { const fx = s === 'E' ? xb : xa; d.boxMM(fx - 0.04, y + 0.18, za, fx + 0.04, y + 1.0, zb, 0x8fb4c8, F.GLASS); }
      }
    }
  }
}
// a cast-iron fire escape zig-zagging down one wall (Ultra)
function fireEscape(c, s, y1) {
  face(c, s, (len) => {
    const d = c.d, x0 = -Math.min(3.5, len / 2 - 0.5), x1 = Math.min(3.5, len / 2 - 0.5);
    let flip = false;
    for (let k = 1; ; k++) {
      const y = 0.6 + 3.5 * k + 0.4;
      if (y > y1 - 1.5) break;
      d.boxMM(x0, y, 0, x1, y + 0.08, 1.2, 0x2a2a2a, F.METAL, { bottom: true });
      d.boxMM(x0, y + 0.95, 1.16, x1, y + 1.0, 1.22, 0x2a2a2a, F.METAL);
      d.boxMM(x0, y, 1.16, x0 + 0.05, y + 1.0, 1.22, 0x2a2a2a); d.boxMM(x1 - 0.05, y, 1.16, x1, y + 1.0, 1.22, 0x2a2a2a);
      if (y - 3.5 > 2.5) bar(d, [flip ? x1 - 0.5 : x0 + 0.5, y - 3.5 + 0.08, 0.6], [flip ? x0 + 0.8 : x1 - 0.8, y, 0.6], 0.07, 0x2a2a2a, F.METAL);
      flip = !flip;
    }
  });
}

// --------------------------------------------------------------------- archetypes
function glassTower(c) {
  const { bd, r, b } = c;
  const yG = groundFloor(c, 'lobby', bd.col, 0x3a3f46);
  let R = [c.x0, c.z0, c.x1, c.z1], y = yG;
  const n = (bd.tiers || 0) + 1, H = bd.h;
  const cuts = n === 1 ? [H] : n === 2 ? [yG + (H - yG) * r.range(0.5, 0.7), H] : [yG + (H - yG) * 0.45, yG + (H - yG) * 0.72, H];
  const shape = r.pick(['box', 'box', 'chamfer', 'chamfer', 'slant']);
  for (let t = 0; t < n; t++) {
    const y1 = cuts[t], m = Math.min(R[2] - R[0], R[3] - R[1]);
    const pts = shape === 'chamfer' ? octPts(...R, m * 0.14) : rectPts(...R);
    prism(b, pts, y, y1, bd.col, c.CW, ROOF);
    if (c.ultra && shape !== 'chamfer' && r.chance(0.6)) fins(c, R, y, y1, 0xc8ced6);
    c.roofs.push({ R: R.slice(), y: y1, top: t === n - 1, deck: t < n - 1 });
    // setback on some sides for the next tier
    if (t < n - 1) {
      const s = m * r.range(0.12, 0.22), sides = r.int(1, 4);
      const all = [0, 1, 2, 3].sort(() => r.next() - 0.5).slice(0, sides);
      for (const i of all) R[i] += i < 2 ? s : -s;
      prism(b, grow(pts, 0.05), y1 - 0.7, y1, shade(bd.col, 0.6), 255, ROOF, { top: false });
    }
    y = y1;
  }
  const m = Math.min(R[2] - R[0], R[3] - R[1]);
  if (shape === 'slant') {
    const s = m * r.range(0.3, 0.55), [x0, z0, x1, z1] = R;
    b.hexa([[x0, H, z0], [x1, H, z0], [x1, H, z1], [x0, H, z1], [x0, H + s, z0], [x1, H + s, z0], [x1, H, z1], [x0, H, z1]], bd.col, c.CW, { topCol: shade(bd.col, 0.7), topFlag: 255, front: false });
    c.top = H + s;
    c.roofs = c.roofs.filter((q) => !q.top);
  } else {
    const pts = shape === 'chamfer' ? octPts(...R, m * 0.14) : rectPts(...R);
    prism(b, grow(pts, 0.06), H - 1.1, H - 0.45, bd.accent, F.EMIT, ROOF, { top: false });
    if (bd.spire) { b.taper((R[0] + R[2]) / 2, H, (R[1] + R[3]) / 2, 1.4, 1.4, m * 0.5 + 8, 0.12, 0.12, 0xc8ccd2, F.METAL); b.box((R[0] + R[2]) / 2, H + m * 0.5 + 8, (R[1] + R[3]) / 2, 0.5, 0.5, 0.5, 0xff2020, F.EMIT); c.top = H + 2; }
  }
}

function roundTower(c) {
  const { bd, r, b } = c;
  const yG = groundFloor(c, 'lobby', bd.podCol || STONE[0], 0x3a3f46);
  const R = [c.x0, c.z0, c.x1, c.z1], col2 = r.pick(STONE);
  b.boxMM(R[0], yG, R[1], R[2], yG + 3.5, R[3], col2, c.W, { topCol: 0x7d8288 });
  c.roofs.push({ R: R.slice(), y: yG + 3.5, top: false, deck: true, ring: true });
  const rad = Math.min(c.w, c.dp) / 2 - 1.5, segs = 24;
  const pts = circPts(c.cx, c.cz, rad, segs);
  prism(b, pts, yG + 3.5, bd.h, bd.col, c.CW, ROOF);
  prism(b, grow(pts, 0.06), bd.h - 1.1, bd.h - 0.45, bd.accent, F.EMIT, ROOF, { top: false });
  if (c.ultra) for (let y = yG + 3.5 + 3.5 * 3; y < bd.h - 2; y += 3.5 * 3) prism(c.d, grow(pts, 0.35), y - 0.12, y, 0xd0d4da, F.METAL, 0xd0d4da, { bottom: true });
  // crown: a smaller drum + mast
  const p2 = circPts(c.cx, c.cz, rad * 0.55, 16);
  prism(b, p2, bd.h, bd.h + 4, shade(bd.col, 0.8), c.CW, ROOF);
  b.cyl(c.cx, bd.h + 4, c.cz, 0.15, 10, 5, 0xbbbbbb, F.METAL);
  b.box(c.cx, bd.h + 14, c.cz, 0.4, 0.4, 0.4, 0xff2020, F.EMIT);
  c.top = bd.h + 4;
}

function twistTower(c) {
  const { bd, r, b } = c;
  const yG = groundFloor(c, 'lobby', 0xd8cfc0, 0x3a3f46);
  const R = [c.x0, c.z0, c.x1, c.z1];
  b.boxMM(R[0], yG, R[1], R[2], yG + 3.5, R[3], 0xd8cfc0, c.W, { topCol: 0x7d8288 });
  c.roofs.push({ R: R.slice(), y: yG + 3.5, top: false, deck: true, ring: true });
  const s = Math.min(c.w, c.dp) * 0.68, seg = 7, y0 = yG + 3.5;
  const n = Math.max(3, Math.round((bd.h - y0) / seg));
  for (let i = 0; i < n; i++) {
    const a = bd.twist * (i / n) * Math.PI / 2;
    b.push(new THREE.Matrix4().makeTranslation(c.cx, y0 + i * seg, c.cz).multiply(new THREE.Matrix4().makeRotationY(a)));
    b.box(0, 0, 0, s, seg, s, bd.col, c.CW, { topCol: shade(bd.col, 0.6), topFlag: 255 });
    if (c.ultra) { c.d.push(new THREE.Matrix4().makeTranslation(c.cx, y0 + i * seg, c.cz).multiply(new THREE.Matrix4().makeRotationY(a))); c.d.box(0, seg - 0.15, 0, s + 0.5, 0.15, s + 0.5, 0xe8ecf0, F.METAL, { bottom: true }); c.d.pop(); }
    b.pop();
  }
  const top = y0 + n * seg, a = bd.twist * Math.PI / 2;
  b.push(new THREE.Matrix4().makeTranslation(c.cx, top, c.cz).multiply(new THREE.Matrix4().makeRotationY(a)));
  b.box(0, -0.9, 0, s + 0.1, 0.6, s + 0.1, bd.accent, F.EMIT, { top: false, bottom: false });
  b.box(0, 0, 0, s * 0.4, 3.5, s * 0.4, 0x8a8f96);
  b.pop();
  c.top = top + 3.5;
}

function tieredTower(c) {
  const { bd, r, b } = c;
  const yG = groundFloor(c, r.chance(0.5) ? 'lobby' : 'shops', bd.col, shade(bd.col, 0.75));
  const n = bd.tiers || 3, H = bd.h, trim = shade(bd.col, 1.12);
  let R = [c.x0, c.z0, c.x1, c.z1], y = yG;
  const fr = [0.5, 0.7, 0.84, 0.93, 1];
  for (let t = 0; t < n; t++) {
    const y1 = t === n - 1 ? H : yG + (H - yG) * fr[t];
    b.boxMM(R[0], y, R[1], R[2], y1, R[3], bd.col, c.W, { topCol: 0x8a8577 });
    cornice(b, R, y1 + 0.15, trim, 0.4, 0.85);
    if (c.ultra) { pilasters(c, R, y, y1 - 0.7, trim); sills(c, R, y, y1 - 0.7, trim, 0.1, 2); }
    c.roofs.push({ R: R.slice(), y: y1 + 0.15, top: t === n - 1, deck: t < n - 1 });
    const m = Math.min(R[2] - R[0], R[3] - R[1]) * 0.12;
    if (t < n - 1) R = [R[0] + m, R[1] + m, R[2] - m, R[3] - m];
    y = y1;
  }
  // crown
  const m = Math.min(R[2] - R[0], R[3] - R[1]), cx = (R[0] + R[2]) / 2, cz = (R[1] + R[3]) / 2;
  if (r.chance(0.5)) {
    b.taper(cx, H, cz, R[2] - R[0], R[3] - R[1], m * 0.7, (R[2] - R[0]) * 0.1, (R[3] - R[1]) * 0.1, 0x5a7a6a, F.METAL);
    b.box(cx, H + m * 0.7, cz, 0.2, 9, 0.2, 0xcccccc, F.METAL);
    c.top = H + m * 0.7;
  } else {
    b.boxMM(R[0] + m * 0.15, H, R[1] + m * 0.15, R[2] - m * 0.15, H + 4, R[3] - m * 0.15, trim, c.W);
    b.boxMM(R[0] + m * 0.3, H + 4, R[1] + m * 0.3, R[2] - m * 0.3, H + 7, R[3] - m * 0.3, trim);
    b.boxMM(R[0] + m * 0.15 - 0.05, H + 3.2, R[1] + m * 0.15 - 0.05, R[2] - m * 0.15 + 0.05, H + 3.6, R[3] - m * 0.15 + 0.05, bd.accent, F.EMIT, { top: false, bottom: false });
    b.box(cx, H + 7, cz, 0.25, 12, 0.25, 0xcccccc, F.METAL); b.box(cx, H + 19, cz, 0.5, 0.5, 0.5, 0xff2020, F.EMIT);
    c.top = H + 7;
  }
}

function podiumTower(c) {
  const { bd, r, b } = c;
  const pc = bd.podCol || r.pick(STONE), ph = YT + 3.5 * Math.max(1, Math.round(((bd.podH || 12) - YT) / 3.5));
  const yG = groundFloor(c, 'shops', pc, shade(pc, 0.75));
  const R = [c.x0, c.z0, c.x1, c.z1];
  b.boxMM(R[0], yG, R[1], R[2], ph, R[3], pc, c.W, { topCol: 0x7d8288 });
  cornice(b, R, ph + 0.15, shade(pc, 1.1), 0.35, 0.65);
  if (c.ultra) sills(c, R, yG, ph, shade(pc, 1.1), 0.1);
  c.roofs.push({ R: R.slice(), y: ph + 0.15, top: false, deck: true, pool: r.chance(0.6) });
  // one tower, or twins on a long podium
  const twin = (c.w > c.dp * 1.7 || c.dp > c.w * 1.7) && Math.min(c.w, c.dp) > 22;
  const ins = Math.max(4, Math.min(c.w, c.dp) * 0.15);
  const T = [R[0] + ins, R[1] + ins, R[2] - ins, R[3] - ins];
  const towers = !twin ? [T] : c.w > c.dp ? [[T[0], T[1], T[0] + (T[2] - T[0]) * 0.42, T[3]], [T[0] + (T[2] - T[0]) * 0.58, T[1], T[2], T[3]]] : [[T[0], T[1], T[2], T[1] + (T[3] - T[1]) * 0.42], [T[0], T[1] + (T[3] - T[1]) * 0.58, T[2], T[3]]];
  const glassy = r.chance(0.65);
  towers.forEach((Q, i) => {
    const h = bd.h * (twin && i ? r.range(0.8, 1) : 1);
    if (glassy) {
      prism(b, octPts(...Q, Math.min(Q[2] - Q[0], Q[3] - Q[1]) * (r.chance(0.5) ? 0.12 : 0)), ph, h, bd.col, c.CW, ROOF);
      b.boxMM(Q[0] - 0.06, h - 1.1, Q[1] - 0.06, Q[2] + 0.06, h - 0.45, Q[3] + 0.06, bd.accent, F.EMIT, { top: false, bottom: false });
    } else {
      b.boxMM(Q[0], ph, Q[1], Q[2], h, Q[3], r.pick(STONE), c.W, { topCol: ROOF, topFlag: F.ROOF });
      const sides = (Q[2] - Q[0]) > (Q[3] - Q[1]) ? ['S', 'N'] : ['E', 'W'];
      balconies(c, Q, ph, h, sides, 0xf2f2f2, 1.4);
    }
    c.roofs.push({ R: Q, y: h, top: true });
    c.top = Math.max(c.top, h);
  });
}

function slab(c) {
  const { bd, r, b } = c;
  const yG = groundFloor(c, bd.style === 'downtown' || bd.style === 'midtown' ? 'shops' : 'lobby', bd.col, shade(bd.col, 0.75));
  const R = [c.x0, c.z0, c.x1, c.z1];
  b.boxMM(R[0], yG, R[1], R[2], bd.h, R[3], bd.col, c.W, { topCol: ROOF, topFlag: F.ROOF });
  const long = c.w >= c.dp ? ['S', 'N'] : ['E', 'W'];
  const sides = bd.style === 'beach' && r.chance(0.6) ? ['S', 'N', 'E', 'W'] : long;
  if (bd.balconies) balconies(c, R, yG, bd.h, sides, r.chance(0.6) ? 0xf4f4f0 : shade(bd.col, 1.15), r.range(1.2, 2));
  else if (c.ultra) sills(c, R, yG, bd.h, shade(bd.col, 1.15), 0.16);
  // colour stripes up the short sides
  if (r.chance(0.5)) {
    const acc = r.pick([0xff7b3a, 0x29a3ff, 0xffd23f, 0x3dc48b, 0xff4f8b]);
    if (long[0] === 'S') { b.boxMM(R[0] - 0.1, yG, (R[1] + R[3]) / 2 - 1.5, R[0], bd.h, (R[1] + R[3]) / 2 + 1.5, acc); b.boxMM(R[2], yG, (R[1] + R[3]) / 2 - 1.5, R[2] + 0.1, bd.h, (R[1] + R[3]) / 2 + 1.5, acc); }
    else { b.boxMM((R[0] + R[2]) / 2 - 1.5, yG, R[1] - 0.1, (R[0] + R[2]) / 2 + 1.5, bd.h, R[1], acc); b.boxMM((R[0] + R[2]) / 2 - 1.5, yG, R[3], (R[0] + R[2]) / 2 + 1.5, bd.h, R[3] + 0.1, acc); }
  }
  cornice(b, R, bd.h + 0.6, shade(bd.col, 1.1), 0.3, 0.6);
  c.roofs.push({ R, y: bd.h + 0.6, top: true });
  c.top = bd.h + 0.6;
}

function garage(c) {
  const { bd, r, b, d } = c;
  const R = [c.x0, c.z0, c.x1, c.z1], lv = Math.max(3, Math.round(bd.h / 3.1)), H = Y0 + lv * 3.1;
  const col = bd.col, slabC = 0x9a978f;
  // levels: slab + parapet
  for (let k = 1; k <= lv; k++) {
    const y = Y0 + k * 3.1;
    b.boxMM(R[0], y - 0.3, R[1], R[2], y, R[3], slabC, 255, { bottom: true, topCol: 0x55585d });
    parapet(b, R, y, col, 1.0, 0.2);
  }
  // columns (you can see through the open levels)
  const nx = Math.max(1, Math.round(c.w / 8)), nz = Math.max(1, Math.round(c.dp / 8));
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
    const x = R[0] + 0.3 + (c.w - 0.6) * i / nx, z = R[1] + 0.3 + (c.dp - 0.6) * j / nz;
    b.box(x, Y0, z, 0.5, H - Y0 - 0.3, 0.5, slabC);
  }
  // stair/elevator tower + big P sign
  const sx = R[0] + 2, sz = R[1] + 2;
  b.boxMM(R[0], Y0, R[1], R[0] + 4.5, H + 3, R[1] + 4.5, col, 255, { topCol: ROOF, topFlag: F.ROOF });
  face(c, c.main, (len) => {
    b.boxMM(-len / 2 + 1, H - 2.5, 0.05, -len / 2 + 3.6, H + 0.6, 0.25, 0x1d4fd8, F.EMIT);
    text(b, 'P', -len / 2 + 2.3, H - 2.1, 0.26, 0.5, 0xffffff, F.EMIT);
    // entrance: barrier arm + booth
    d.box(2.5, Y0, 1.0, 1.2, 2.2, 1.2, 0xe8e8e8); d.box(2.5, 2.35, 1.0, 1.4, 0.12, 1.4, 0x1d4fd8);
    d.box(0, Y0, 1.0, 0.3, 1.0, 0.3, 0xffd23f); d.box(-2, 1.0, 1.0, 4.0, 0.1, 0.1, 0xff3030, F.EMIT);
    // decorative screen panels on Ultra (Miami garages love these)
    if (c.ultra && r.chance(0.6)) {
      const pal = r.pick([[0xff4f8b, 0xffbf3c, 0x2ec4b6], [0x9ad9f5, 0x1d3f8a, 0xffffff], [0xd94b4b, 0xffffff, 0x222222], [0x3dc48b, 0xa8e6cf, 0x1e6b52]]);
      for (let x = -len / 2 + 5; x < len / 2 - 0.6; x += 0.9) fq(d, x, Y0 + 3.1, x + 0.6, H + 0.9, 0.12, pal[Math.floor(r.next() * 3)]);
    }
  });
  // parked cars on every level
  if (!c.low) {
    const cols = [0xd23a2a, 0x2a6bd2, 0xeeeeee, 0x222222, 0x8a8a8a, 0xe0a020, 0x1a8a8a];
    for (let k = 0; k <= lv; k++) {
      const y = k === 0 ? Y0 : Y0 + k * 3.1;
      if (k === 0 && c.ultra === false) continue;
      for (let x = R[0] + 6; x < R[2] - 2; x += 2.8) for (const z of [R[1] + 3, R[3] - 3]) {
        if (!r.chance(c.ultra ? 0.6 : 0.35)) continue;
        const cc = r.pick(cols);
        d.box(x, y + 0.2, z, 1.8, 0.75, 4.2, cc);
        d.box(x, y + 0.95, z + 0.2, 1.6, 0.5, 2.2, shade(cc, 0.5));
      }
    }
  }
  c.roofs.push({ R, y: H, top: true, cars: true });
  c.top = H + 3;
}

function midrise(c) {
  const { bd, r, b } = c;
  const mode = bd.shops && c.fronts.length ? 'shops' : 'door';
  const yG = groundFloor(c, mode, bd.col, shade(bd.col, 0.7));
  const R = [c.x0, c.z0, c.x1, c.z1], trim = r.chance(0.5) ? 0xf2ede4 : shade(bd.col, 1.25);
  b.boxMM(R[0], yG, R[1], R[2], bd.h, R[3], bd.col, c.W, { topCol: ROOF, topFlag: F.ROOF });
  if (yG > Y0) b.boxMM(R[0] - 0.12, YT, R[1] - 0.12, R[2] + 0.12, YT + 0.35, R[3] + 0.12, trim); // string course
  cornice(b, R, bd.h + 0.5, trim, 0.5, 0.9);
  // bay windows on the street side
  if (r.chance(0.45) && bd.h > 10) face(c, c.main, (len) => {
    const nb = Math.max(1, Math.floor(len / 9));
    for (let i = 0; i < nb; i++) {
      const x = -len / 2 + len * (i + 0.5) / nb;
      b.boxMM(x - 1.6, YT + 0.8, 0, x + 1.6, bd.h - 1.2, 0.9, bd.col, c.W, { topCol: trim, bottom: true });
    }
  });
  if (c.ultra) {
    sills(c, R, yG, bd.h, trim, 0.12);
    if (r.chance(0.4)) fireEscape(c, c.fronts.length > 1 ? c.fronts[1] : (c.main === 'S' || c.main === 'N') ? 'E' : 'S', bd.h);
    acUnits(c, R, yG, bd.h);
  }
  c.roofs.push({ R, y: bd.h + 0.5, top: true, tank: r.chance(0.35) });
  c.top = bd.h + 1.1;
}
function acUnits(c, R, y0, y1) {
  const { d, r } = c;
  for (let i = 0; i < 6; i++) {
    const k = r.int(Math.max(1, Math.ceil((y0 - 0.6) / 3.5)), Math.max(1, Math.floor((y1 - 3) / 3.5)));
    const y = 0.6 + 3.5 * k + 0.98 - 0.45, side = r.int(0, 3);
    const u = 3.2 * Math.floor(r.range(side < 2 ? R[0] + 2 : R[1] + 2, side < 2 ? R[2] - 2 : R[3] - 2) / 3.2) + 1.6;
    if (side === 0) d.box(u, y, R[3] + 0.25, 0.7, 0.45, 0.5, 0xd9d9d9, F.METAL);
    else if (side === 1) d.box(u, y, R[1] - 0.25, 0.7, 0.45, 0.5, 0xd9d9d9, F.METAL);
    else if (side === 2) d.box(R[2] + 0.25, y, u, 0.5, 0.45, 0.7, 0xd9d9d9, F.METAL);
    else d.box(R[0] - 0.25, y, u, 0.5, 0.45, 0.7, 0xd9d9d9, F.METAL);
  }
}

function shops(c) {
  const { bd, r, b } = c;
  const yG = groundFloor(c, 'shops', bd.col, shade(bd.col, 0.75));
  const R = [c.x0, c.z0, c.x1, c.z1];
  const H = Math.max(bd.h, yG + 1.2);
  const upper = H > YT + 3;
  b.boxMM(R[0], yG, R[1], R[2], H, R[3], bd.col, upper ? c.W : 255, { topCol: ROOF, topFlag: F.ROOF });
  const trim = shade(bd.col, 1.15);
  cornice(b, R, H + 0.4, trim, 0.25, 0.6);
  // parapet with a stepped / curved centrepiece on the street side
  const style = bd.style === 'havana' || bd.style === 'beach' ? r.pick(['step', 'curve', 'tile', 'flat']) : r.pick(['flat', 'step', 'flat']);
  face(c, c.main, (len) => {
    const top = H + 0.4;
    if (style === 'step') { b.boxMM(-len * 0.25, top, -0.3, len * 0.25, top + 1.0, 0, bd.col); b.boxMM(-len * 0.12, top + 1.0, -0.3, len * 0.12, top + 1.7, 0, bd.col); }
    else if (style === 'curve') { b.push(new THREE.Matrix4().makeTranslation(0, 0, -0.15)); for (let i = 0; i < 8; i++) { const a0 = Math.PI * i / 8, a1 = Math.PI * (i + 1) / 8, rr = Math.min(len * 0.22, 2.4); b.quad([Math.cos(a0) * rr, top, 0.15], [Math.cos(a1) * rr, top, 0.15], [Math.cos(a1) * rr, top + Math.sin(a1) * rr, 0.15], [Math.cos(a0) * rr, top + Math.sin(a0) * rr, 0.15], bd.col); } b.pop(); }
    else if (style === 'tile') b.hexa([[-len / 2, top, -1.2], [len / 2, top, -1.2], [len / 2, top, 0.5], [-len / 2, top, 0.5], [-len / 2, top + 1.0, -1.2], [len / 2, top + 1.0, -1.2], [len / 2, top, 0.5], [-len / 2, top, 0.5]], 0xb5562f, 255, { bottom: true, front: false });
  });
  if (c.ultra && upper) { sills(c, R, yG, H, trim, 0.1); acUnits(c, R, yG, H); }
  c.roofs.push({ R, y: H + 0.4, top: true, small: true });
  c.top = H + 1;
}

function loft(c) {
  const { bd, r, b, d } = c;
  const gallery = bd.style === 'wynwood' && r.chance(0.55);
  const yG = groundFloor(c, gallery || (bd.style === 'midtown' && r.chance(0.5)) ? 'shops' : 'door', bd.col, shade(bd.col, 0.8));
  const R = [c.x0, c.z0, c.x1, c.z1];
  b.boxMM(R[0], yG, R[1], R[2], bd.h, R[3], bd.col, c.W, { topCol: ROOF, topFlag: F.ROOF });
  const pier = shade(bd.col, 0.82);
  pilasters(c, R, yG, bd.h, pier, 6.4, 0.3, b);
  cornice(b, R, bd.h + 0.6, shade(bd.col, 0.7), 0.35, 0.8);
  if (c.ultra) {
    // soldier-course lintels over every window row + dentils
    sills(c, R, yG, bd.h, shade(bd.col, 0.75), 0.08);
    face(c, c.main, (len) => { for (let x = -len / 2 + 0.6; x < len / 2 - 0.3; x += 1.2) d.box(x, bd.h - 0.55, 0.12, 0.3, 0.25, 0.25, shade(bd.col, 0.7), 255, { back: false }); });
    if (r.chance(0.5)) fireEscape(c, (c.main === 'S' || c.main === 'N') ? r.pick(['E', 'W']) : r.pick(['S', 'N']), bd.h);
  }
  c.roofs.push({ R, y: bd.h + 0.6, top: true, tank: bd.tank, sky: r.chance(0.4) });
  c.top = bd.h + 1.1;
}

function warehouse(c) {
  const { bd, r, b, d } = c;
  const R = [c.x0, c.z0, c.x1, c.z1], H = Y0 + bd.h, col = bd.col;
  b.boxMM(R[0], Y0, R[1], R[2], H, R[3], col, 255, { top: !bd.saw && false, topCol: ROOF });
  if (bd.saw) {
    // north-light sawtooth roof
    const n = Math.max(2, Math.round(c.dp / 7)), tw = c.dp / n, th = 2.6;
    b.boxMM(R[0], H - 0.05, R[1], R[2], H, R[3], ROOF, 255, { bottom: false });
    for (let i = 0; i < n; i++) {
      const za = R[1] + i * tw, zb = za + tw;
      b.quad([R[2], H, za], [R[0], H, za], [R[0], H + th, za], [R[2], H + th, za], 0x9fc4d8, F.GLASS);
      b.quad([R[0], H + th, za], [R[0], H, zb], [R[2], H, zb], [R[2], H + th, za], 0x8c9399);
      b.tri([R[0], H, za], [R[0], H, zb], [R[0], H + th, za], col);
      b.tri([R[2], H, zb], [R[2], H, za], [R[2], H + th, za], col);
    }
    c.top = H + th;
  } else {
    const cx = c.cx, w = c.w;
    b.hexa([[R[0] - 0.3, H, R[1] - 0.3], [R[2] + 0.3, H, R[1] - 0.3], [R[2] + 0.3, H, R[3] + 0.3], [R[0] - 0.3, H, R[3] + 0.3],
      [cx, H + 2.5, R[1] - 0.3], [cx, H + 2.5, R[1] - 0.3], [cx, H + 2.5, R[3] + 0.3], [cx, H + 2.5, R[3] + 0.3]], 0x8c9399, 255, { bottom: true });
    c.top = H + 2.5;
    for (let i = 0; i < 3; i++) d.cyl(R[0] + w * (0.25 + i * 0.25), H + 1.4, c.cz, 0.45, 1.2, 6, 0x9aa0a6, F.METAL);
  }
  // street side: loading docks, roll-up doors, a small office with a sign
  face(c, c.main, (len) => {
    const nd = Math.max(1, Math.min(4, Math.floor((len - 8) / 5)));
    const dockX0 = -len / 2 + 7;
    b.boxMM(dockX0 - 0.5, Y0, 0, dockX0 + nd * 5, 1.3, 2.4, 0x9a978f);
    for (let i = 0; i < nd; i++) {
      const x = dockX0 + i * 5 + 2.2;
      fq(b, x - 1.7, 1.3, x + 1.7, 4.8, 0.03, 0x4a4f55, F.METAL);
      if (c.ultra) for (let y = 1.5; y < 4.7; y += 0.3) fq(d, x - 1.7, y, x + 1.7, y + 0.04, 0.05, 0x3a3f45, F.METAL);
      if (!c.low) { d.box(x - 2.0, 1.3, 2.3, 0.25, 0.8, 0.25, 0xffd23f, 255, NOB); d.box(x + 2.0, 1.3, 2.3, 0.25, 0.8, 0.25, 0xffd23f, 255, NOB); }
      d.boxMM(x - 1.9, 5.0, 0, x + 1.9, 5.15, 0.6, 0x3a3f45);
      if (!c.low) text(d, String(i + 1), x, 5.35, 0.04, 0.12, 0xffffff, 255);
    }
    // office
    const ox0 = -len / 2 + 0.3;
    b.boxMM(ox0, Y0, 0, ox0 + 6, 7.2, 2.0, 0xe8e4dc, c.W, { bottom: false });
    fq(b, ox0 + 2, Y0, ox0 + 3.8, 2.4, 2.02, 0x2b3d4f, F.GLASS);
    const word = r.pick(['FREIGHT', 'IMPORTS', 'COLD STORAGE', 'DOCK 7', 'SUPPLY CO', 'MIAMI METALS', 'TILE & STONE', 'PRODUCE', 'AUTO PARTS']);
    const sw = Math.min(len - 8, word.length * 0.9 + 1);
    d.boxMM(-sw / 2 + 3, bd.h - 2.4, 0, sw / 2 + 3, bd.h - 0.6, 0.12, 0xf2f2f2);
    if (!c.low) text(d, word, 3, bd.h - 2.15, 0.13, textPx(word, sw - 0.5, 1.3), r.pick([0x1d3f8a, 0xb22234, 0x1e6b52, 0x222222]), 255);
  });
  if (c.ultra) {
    // corrugated cladding ribs
    const rc = shade(col, 0.85);
    for (let x = R[0] + 1; x < R[2] - 0.5; x += 2) c.d.boxMM(x - 0.06, Y0 + 1.4, R[1] - 0.08, x + 0.06, H - 0.2, R[1], rc, 255, NOTB);
    for (let z = R[1] + 1; z < R[3] - 0.5; z += 2) { c.d.boxMM(R[2], Y0 + 1.4, z - 0.06, R[2] + 0.08, H - 0.2, z + 0.06, rc, 255, NOTB); c.d.boxMM(R[0] - 0.08, Y0 + 1.4, z - 0.06, R[0], H - 0.2, z + 0.06, rc, 255, NOTB); }
  }
  const m = c.main, len = c.F[m].len, nd = Math.max(1, Math.min(4, Math.floor((len - 8) / 5)));
  const P = [toW(c, m, -len / 2 + 6.5, 0), toW(c, m, -len / 2 + 7 + nd * 5, 2.4), toW(c, m, -len / 2 + 0.3, 0), toW(c, m, -len / 2 + 6.3, 2.0)];
  c.city.collider(Math.min(P[0][0], P[1][0]), Math.min(P[0][1], P[1][1]), Math.max(P[0][0], P[1][0]), Math.max(P[0][1], P[1][1]), 1.3, 'wall');
  c.city.collider(Math.min(P[2][0], P[3][0]), Math.min(P[2][1], P[3][1]), Math.max(P[2][0], P[3][0]), Math.max(P[2][1], P[3][1]), 7.2, 'building');
  c.wallTop = H;
}

const ROOFC = [0xc4643a, 0xb5562f, 0xd77a4a, 0x8a6f5f, 0x6b6e73, 0xa04a2a];
function house(c) {
  const { bd, r, b, d } = c;
  const { x0, x1, z0, z1 } = c, w = c.w, dp = c.dp, cx = c.cx, cz = c.cz;
  const h = bd.h, top = Y0 + h, type = h > 7 ? r.pick(['two', 'flat']) : r.pick(['hip', 'hip', 'gable', 'flat']);
  const roofC = r.pick(ROOFC), trim = 0xffffff;
  b.boxMM(x0, Y0, z0, x1, top, z1, bd.col, F.STUCCO, { top: false });
  if (type === 'hip') {
    b.hexa([[x0 - 0.5, top, z0 - 0.5], [x1 + 0.5, top, z0 - 0.5], [x1 + 0.5, top, z1 + 0.5], [x0 - 0.5, top, z1 + 0.5],
      [cx - w * 0.15, top + 2.2, cz - dp * 0.15], [cx + w * 0.15, top + 2.2, cz - dp * 0.15], [cx + w * 0.15, top + 2.2, cz + dp * 0.15], [cx - w * 0.15, top + 2.2, cz + dp * 0.15]], roofC, F.BRICK, { bottom: true });
    c.top = top + 2.2;
  } else if (type === 'gable') {
    const alongX = w >= dp;
    if (alongX) b.hexa([[x0 - 0.4, top, z0 - 0.5], [x1 + 0.4, top, z0 - 0.5], [x1 + 0.4, top, z1 + 0.5], [x0 - 0.4, top, z1 + 0.5], [x0 - 0.4, top + 2.4, cz], [x1 + 0.4, top + 2.4, cz], [x1 + 0.4, top + 2.4, cz], [x0 - 0.4, top + 2.4, cz]], roofC, F.BRICK, { bottom: true, left: false, right: false });
    else b.hexa([[x0 - 0.5, top, z0 - 0.4], [x1 + 0.5, top, z0 - 0.4], [x1 + 0.5, top, z1 + 0.4], [x0 - 0.5, top, z1 + 0.4], [cx, top + 2.4, z0 - 0.4], [cx, top + 2.4, z0 - 0.4], [cx, top + 2.4, z1 + 0.4], [cx, top + 2.4, z1 + 0.4]], roofC, F.BRICK, { bottom: true, front: false, back: false });
    // gable ends
    if (alongX) { b.tri([x0, top, z1], [x0, top + 2.4, cz], [x0, top, z0], bd.col); b.tri([x1, top, z0], [x1, top + 2.4, cz], [x1, top, z1], bd.col); }
    else { b.tri([x1, top, z1], [cx, top + 2.4, z1], [x0, top, z1], bd.col); b.tri([x0, top, z0], [cx, top + 2.4, z0], [x1, top, z0], bd.col); }
    c.top = top + 2.4;
  } else {
    parapet(b, [x0, z0, x1, z1], top, bd.col, 0.7, 0.25);
    b.boxMM(x0 - 0.3, top - 0.35, z0 - 0.3, x1 + 0.3, top, z1 + 0.3, trim, 255, { topCol: 0x9a958c, bottom: true });
    if (r.chance(0.6)) face(c, c.main, (len) => b.hexa([[-len / 2 - 0.2, top + 0.2, -0.3], [len / 2 + 0.2, top + 0.2, -0.3], [len / 2 + 0.2, top + 0.2, 0.6], [-len / 2 - 0.2, top + 0.2, 0.6], [-len / 2 - 0.2, top + 0.9, -0.3], [len / 2 + 0.2, top + 0.9, -0.3], [len / 2 + 0.2, top + 0.2, 0.6], [-len / 2 - 0.2, top + 0.2, 0.6]], roofC, F.BRICK, { bottom: true, front: false }));
    c.top = top + 0.9;
  }
  // facade: door, windows with shutters/frames, porch
  face(c, c.main, (len, f) => {
    const doorC = r.pick([0x6a3d22, 0x2d5a7a, 0xffffff, 0x3a7a4a, 0xb22234]);
    const dx = r.range(-len * 0.15, len * 0.15);
    fq(b, dx - 0.55, Y0, dx + 0.55, 2.3, 0.02, doorC);
    const wins = [];
    for (let x = -len / 2 + 1.6; x < len / 2 - 1.2; x += 2.6) if (Math.abs(x - dx) > 1.5) wins.push(x);
    const rows = h > 7 ? [1.0, 4.4] : [1.0];
    const shut = r.chance(0.5) ? r.pick([0x2d5a7a, 0x3a7a4a, 0xffffff, 0x8a3f30]) : 0;
    for (const y of rows) for (const x of wins) {
      fq(b, x - 0.6, y, x + 0.6, y + 1.3, 0.02, r.chance(0.55) ? 0x6a4a22 : 0x1c2a38, F.EMIT);
      if (shut && c.ultra) { fq(d, x - 1.0, y, x - 0.62, y + 1.3, 0.04, shut); fq(d, x + 0.62, y, x + 1.0, y + 1.3, 0.04, shut); }
      if (c.ultra) { d.boxMM(x - 0.7, y - 0.12, 0, x + 0.7, y, 0.14, trim); d.boxMM(x - 0.7, y + 1.3, 0, x + 0.7, y + 1.42, 0.08, trim); d.boxMM(x - 0.02, y, 0.02, x + 0.02, y + 1.3, 0.05, trim); }
    }
    if (type === 'two' && r.chance(0.6)) { b.boxMM(-len / 2 + 0.8, 3.6, 0, len / 2 - 0.8, 3.78, 1.3, trim, 255, { bottom: true }); d.boxMM(-len / 2 + 0.8, 3.78, 1.22, len / 2 - 0.8, 4.7, 1.3, 0x222222, F.METAL); }
    if (bd.porch && f.gap > 1.8) {
      const pw = Math.min(len - 1, 6), pd = Math.min(f.gap - 0.4, 2.4);
      b.boxMM(dx - pw / 2, Y0, 0, dx + pw / 2, 0.45, pd, 0xd8d0c0);
      b.boxMM(dx - pw / 2 - 0.2, 2.7, 0, dx + pw / 2 + 0.2, 2.9, pd + 0.2, trim, 255, { bottom: true });
      for (const px of [dx - pw / 2 + 0.2, dx + pw / 2 - 0.2]) b.box(px, 0.45, pd - 0.2, 0.25, 2.25, 0.25, trim);
    }
    // yard: hedge or low wall with a gate, mailbox
    if (f.gap > 1.5 && f.gap < 6 && !c.low) {
      const z = f.gap - 0.3;
      if (r.chance(0.5)) { d.boxMM(-len / 2, Y0, z - 0.35, dx - 1.2, 1.0, z + 0.2, 0x3f7d36, F.LEAF); d.boxMM(dx + 1.2, Y0, z - 0.35, len / 2, 1.0, z + 0.2, 0x3f7d36, F.LEAF); }
      else { const wc = r.pick([0xffffff, 0xf2e6d0, shade(bd.col, 0.9)]); d.boxMM(-len / 2, Y0, z - 0.15, dx - 1.2, 0.9, z + 0.15, wc); d.boxMM(dx + 1.2, Y0, z - 0.15, len / 2, 0.9, z + 0.15, wc); if (c.ultra) for (let x = dx - 1.0; x < dx + 1.05; x += 0.4) d.box(x, 0.2, z, 0.05, 0.8, 0.05, 0x222222, F.METAL, NOTB); }
      d.box(dx + 1.6, Y0, z + 0.4, 0.08, 1.0, 0.08, 0x444444); d.box(dx + 1.6, 1.0, z + 0.4, 0.3, 0.3, 0.5, r.pick([0x1d3f8a, 0x222222, 0xffffff]));
    }
  });
  // AC unit, side windows
  d.box(x1 + 0.35, Y0, cz, 0.7, 0.7, 0.9, 0xd9d9d9, F.METAL);
  for (const z of [z0 + dp * 0.3, z1 - dp * 0.3]) for (const s of [-1, 1]) {
    const X = s > 0 ? x1 : x0, q = (o) => X + s * o, P = (za, ya, zb, yb, o, col, fl) => (s > 0 ? b.quad([q(o), ya, zb], [q(o), ya, za], [q(o), yb, za], [q(o), yb, zb], col, fl) : b.quad([q(o), ya, za], [q(o), ya, zb], [q(o), yb, zb], [q(o), yb, za], col, fl));
    P(z - 0.78, 0.98, z + 0.78, 2.42, 0.02, trim, 255); P(z - 0.68, 1.08, z + 0.68, 2.32, 0.03, r.chance(0.4) ? 0x5a4a34 : 0x22303c, F.GLASS); P(z - 0.68, 1.68, z + 0.68, 1.73, 0.04, trim, 255); P(z - 0.025, 1.08, z + 0.025, 2.32, 0.04, trim, 255);
    d.boxMM(Math.min(q(0), q(0.14)), 0.9, z - 0.85, Math.max(q(0), q(0.14)), 0.98, z + 0.85, trim);
    if (c.ultra) for (const o of [-1.02, 1.02]) d.boxMM(Math.min(q(0), q(0.06)), 1.0, z + o - 0.22, Math.max(q(0), q(0.06)), 2.4, z + o + 0.22, shade(bd.col, 0.6), F.WOOD);
  }
  c.wallTop = top;
  c.trees = bd.trees ? (r.chance(0.7) ? 'tree' : 'palm') : r.chance(0.3) ? 'palm' : null;
}

function church(c) {
  const { bd, r, b, d } = c;
  const alongZ = c.dp >= c.w;
  const main = c.main;
  const R = [c.x0, c.z0, c.x1, c.z1], top = Y0 + bd.h, col = bd.col;
  b.boxMM(R[0], Y0, R[1], R[2], top, R[3], col, F.STUCCO, { top: false });
  const rc = r.pick([0xb5562f, 0x8a6f5f, 0x5a6a7a]);
  const cx = c.cx, cz = c.cz;
  if (alongZ) {
    b.hexa([[R[0] - 0.4, top, R[1] - 0.3], [R[2] + 0.4, top, R[1] - 0.3], [R[2] + 0.4, top, R[3] + 0.3], [R[0] - 0.4, top, R[3] + 0.3], [cx, top + c.w * 0.45, R[1] - 0.3], [cx, top + c.w * 0.45, R[1] - 0.3], [cx, top + c.w * 0.45, R[3] + 0.3], [cx, top + c.w * 0.45, R[3] + 0.3]], rc, F.BRICK, { bottom: true, front: false, back: false });
    b.tri([R[2], top, R[3]], [cx, top + c.w * 0.45, R[3]], [R[0], top, R[3]], col); b.tri([R[0], top, R[1]], [cx, top + c.w * 0.45, R[1]], [R[2], top, R[1]], col);
  } else {
    b.hexa([[R[0] - 0.3, top, R[1] - 0.4], [R[2] + 0.3, top, R[1] - 0.4], [R[2] + 0.3, top, R[3] + 0.4], [R[0] - 0.3, top, R[3] + 0.4], [R[0] - 0.3, top + c.dp * 0.45, cz], [R[2] + 0.3, top + c.dp * 0.45, cz], [R[2] + 0.3, top + c.dp * 0.45, cz], [R[0] - 0.3, top + c.dp * 0.45, cz]], rc, F.BRICK, { bottom: true, left: false, right: false });
    b.tri([R[0], top, R[3]], [R[0], top + c.dp * 0.45, cz], [R[0], top, R[1]], col); b.tri([R[2], top, R[1]], [R[2], top + c.dp * 0.45, cz], [R[2], top, R[3]], col);
  }
  // bell tower at the front corner
  const [tx, tz] = toW(c, main, c.F[main].len / 2 - 2.2, -2.2);
  const th = bd.h * 2 + 6;
  b.box(tx, Y0, tz, 4.2, th, 4.2, shade(col, 1.04));
  b.taper(tx, Y0 + th, tz, 4.6, 4.6, 5.5, 0.1, 0.1, rc);
  b.box(tx, Y0 + th + 5.3, tz, 0.15, 1.8, 0.15, 0xd4af37, F.METAL); b.box(tx, Y0 + th + 6.3, tz, 0.9, 0.15, 0.15, 0xd4af37, F.METAL);
  face(c, main, (len) => {
    fq(b, -1.2, Y0, 1.2, 3.4, 0.02, 0x5a3a24);
    disc(b, 0, 3.4, 0.02, 1.2, 8, 0x5a3a24, 255, 0, Math.PI);
    disc(d, 0, top - 2.6, 0.05, 1.4, 12, 0x8a4ad9, F.EMIT);
    disc(d, 0, top - 2.6, 0.08, 0.7, 10, 0xffd23f, F.EMIT);
    b.boxMM(-2.5, Y0, 0, 2.5, 0.35, 1.6, 0xd8d0c0);
  });
  for (const s of ['E', 'W', 'S', 'N']) if (s !== main) face(c, s, (len) => { for (let x = -len / 2 + 2.5; x < len / 2 - 2; x += 3.5) { fq(d, x - 0.45, 2.0, x + 0.45, top - 1.8, 0.04, r.pick([0x2a6bd2, 0xd94b4b, 0xffd23f, 0x3a9a5a]), F.EMIT); disc(d, x, top - 1.8, 0.04, 0.45, 5, 0x2a6bd2, F.EMIT, 0, Math.PI); } });
  c.wallTop = top;
  c.extraCollider = [tx - 2.1, tz - 2.1, tx + 2.1, tz + 2.1, Y0 + th + 5];
  c.top = top + Math.max(c.w, c.dp) * 0.45;
}

const HOTEL = ['CORAL', 'LIDO', 'TIDES', 'OCEAN', 'SUNSET', 'PALMS', 'COLONY', 'BREAKWATER', 'AVALON', 'SURF', 'NEPTUNE', 'FLAMINGO', 'MARLIN', 'CARLYLE', 'PELICAN', 'STARLITE'];
function deco(c) {
  const { bd, r, b, d } = c;
  const R = [c.x0, c.z0, c.x1, c.z1];
  const yG = groundFloor(c, c.fronts.length && r.chance(0.6) ? 'shops' : 'door', bd.col, shade(bd.col, 0.85));
  const top = Y0 + bd.h;
  // streamline corner: the street corner is rounded
  let pts = rectPts(...R);
  if (bd.round && c.fronts.length >= 2) {
    const corner = { SE: 0, NE: 1, NW: 2, SW: 3 }[(c.fronts.includes('S') ? 'S' : 'N') + (c.fronts.includes('E') ? 'E' : 'W')];
    const rads = [0, 0, 0, 0]; rads[corner] = Math.min(c.w, c.dp) * 0.3;
    pts = roundPts(...R, rads, 6);
  }
  prism(b, pts, yG, top, bd.col, c.W, 0xe8e0d8);
  // eyebrows over each window row, neon trim, a tall sign fin and a stepped parapet
  const eb = c.ultra ? 1 : 2;
  for (let k = 1; ; k += eb) {
    const y = 0.6 + 3.5 * k + 3.1;
    if (y > top - 0.8) break;
    face(c, c.main, (len) => b.boxMM(-len / 2 - 0.3, y, 0, len / 2 + 0.3, y + 0.15, 0.7, 0xffffff, 255, { bottom: true }));
  }
  prism(b, grow(pts, 0.05), top - 0.6, top - 0.35, bd.neon, F.EMIT, ROOF, { top: false });
  face(c, c.main, (len, f) => {
    // centre tower + fin
    b.boxMM(-len * 0.18, top, -1.2, len * 0.18, top + 2.4, 0.2, bd.col);
    b.boxMM(-len * 0.1, top + 2.4, -1.0, len * 0.1, top + 3.6, 0.2, shade(bd.col, 1.08));
    for (const x of [-len * 0.14, 0, len * 0.14]) b.boxMM(x - 0.15, top - 4, 0.2, x + 0.15, top + 2.2, 0.45, 0xffffff);
    const name = r.pick(HOTEL);
    if (bd.h > name.length + 4 && r.chance(0.7)) {
      const fx = r.pick([-len * 0.32, len * 0.32]), fh = Math.min(bd.h - 3, name.length * 1.0 + 1);
      b.boxMM(fx - 0.25, top - fh, 0, fx + 0.25, top + 1.6, 1.5, 0xffffff);
      // letters stacked down the fin
      for (let i = 0; i < name.length; i++) text(d, name[i], fx, top + 0.4 - (i + 1) * 0.95, 1.51, 0.16, bd.neon, F.EMIT);
    } else text(d, name, 0, top + 0.6, 0.21, textPx(name, len * 0.34, 1.0), bd.neon, F.EMIT);
    // porthole windows (Ultra)
    if (c.ultra) for (let x = -len / 2 + 1.5; x < len / 2 - 1; x += 2.2) disc(d, x, top - 1.4, 0.03, 0.35, 10, 0x9ad9f5, F.EMIT);
    // porch with terrazzo + tables on Ocean Drive style lots
    if (f.gap > 2.5 && !c.low) { b.boxMM(-len / 2 + 0.5, Y0, 0, len / 2 - 0.5, 0.45, Math.min(f.gap - 0.3, 3), 0xe9ddd0); for (let x = -len / 2 + 1.8; x < len / 2 - 1; x += 2.6) cafeTable(d, x, Math.min(f.gap - 0.3, 3) * 0.5, r, c.ultra); }
  });
  c.roofs.push({ R, y: top, top: true, small: true });
  c.top = top + 3.6;
}

function hotel(c) {
  const { bd, r, b, d } = c;
  const R = [c.x0, c.z0, c.x1, c.z1];
  const yG = groundFloor(c, 'lobby', bd.col, 0xd8d0c0);
  const top = bd.h, long = c.w >= c.dp ? ['S', 'N'] : ['E', 'W'];
  b.boxMM(R[0], yG, R[1], R[2], top, R[3], bd.col, c.W, { topCol: ROOF, topFlag: F.ROOF });
  balconies(c, R, yG + 3.5, top, long, 0xffffff, 1.6);
  // deco crown + giant rooftop sign
  b.boxMM(R[0] - 0.05, top - 1.0, R[1] - 0.05, R[2] + 0.05, top - 0.6, R[3] + 0.05, bd.neon, F.EMIT, { top: false, bottom: false });
  b.boxMM(R[0] + 2, top, R[1] + 2, R[2] - 2, top + 3.2, R[3] - 2, shade(bd.col, 0.95), c.W);
  const name = r.pick(HOTEL);
  face(c, c.main, (len) => {
    const sw = Math.min(len - 2, name.length * 2.4);
    b.boxMM(-sw / 2, top + 3.2, -2.5, sw / 2, top + 3.4, -2.2, 0x666666, F.METAL);
    text(b, name, 0, top + 3.6, -2.2, textPx(name, sw, 3.0), bd.neon, F.EMIT);
    // porte-cochere
    const pd = Math.max(2, Math.min(6, c.F[c.main].gap + 2));
    b.boxMM(-5, 4.4, 0, 5, 4.8, pd, 0xffffff, 255, { bottom: true });
    for (const x of [-4.6, 4.6]) b.box(x, Y0, pd - 0.4, 0.4, 4.25, 0.4, 0xffffff);
    d.boxMM(-4.8, 4.35, 0.2, 4.8, 4.4, pd - 0.2, 0xfff2d0, F.EMIT);
  });
  c.roofs.push({ R: [R[0] + 2, R[1] + 2, R[2] - 2, R[3] - 2], y: top + 3.2, top: true, pool: true });
  c.top = top + 7;
}

// condo tower: a glass box wrapped in white balconies that swell and pull back floor by floor
function waveTower(c) {
  const { bd, r, b, d, gl } = c;
  const yG = groundFloor(c, bd.style === 'beach' ? 'lobby' : 'shops', bd.col, shade(bd.col, 0.8));
  const R = [c.x0 + 2.2, c.z0 + 2.2, c.x1 - 2.2, c.z1 - 2.2], H = bd.h, white = r.pick([0xf6f4ee, 0xffffff, 0xf3ece0]);
  b.boxMM(c.x0, yG, c.z0, c.x1, yG + 0.5, c.z1, white, F.STUCCO, { topCol: 0x9a958c });
  b.boxMM(R[0], yG, R[1], R[2], H, R[3], shade(bd.col, 0.9), c.W, { topCol: ROOF, topFlag: F.ROOF });
  const step = c.ultra ? 1 : 2, ph = r.range(0, 6), tw = r.range(0.22, 0.5) * (r.chance(0.5) ? 1 : -1), waves = r.pick([1, 1.5, 2]);
  const per = c.ultra ? 7 : 4, w = R[2] - R[0], dp = R[3] - R[1];
  let last = null;
  for (let k = Math.ceil((yG + 0.4) / 3.5); ; k += step) {
    const y = 0.6 + 3.5 * k - 0.1;
    if (y > H - 1) break;
    const pts = [], off = (u) => 1.15 + 0.95 * Math.sin(ph + u * Math.PI * 2 * waves + k * tw);
    for (let i = 0; i <= per; i++) { const u = i / per; pts.push([R[2] + off(u * 0.25 + 0.0) * (i === 0 || i === per ? 0.75 : 1), R[3] - dp * u]); }
    for (let i = 0; i <= per; i++) { const u = i / per; pts.push([R[2] - w * u, R[1] - off(u * 0.25 + 0.25) * (i === 0 || i === per ? 0.75 : 1)]); }
    for (let i = 0; i <= per; i++) { const u = i / per; pts.push([R[0] - off(u * 0.25 + 0.5) * (i === 0 || i === per ? 0.75 : 1), R[1] + dp * u]); }
    for (let i = 0; i <= per; i++) { const u = i / per; pts.push([R[0] + w * u, R[3] + off(u * 0.25 + 0.75) * (i === 0 || i === per ? 0.75 : 1)]); }
    prism(b, pts, y, y + 0.26, white, 255, 0xd9d4ca, { bottom: true });
    const n = pts.length, t = gl || d;
    if (!c.low) for (let i = 0; i < n; i++) { const A = pts[i], B = pts[(i + 1) % n]; t.quad([A[0], y + 0.26, A[1]], [B[0], y + 0.26, B[1]], [B[0], y + 1.2, B[1]], [A[0], y + 1.2, A[1]], gl ? 0xbfe6ff : 0x8fb4c8, gl ? undefined : F.GLASS); }
    last = pts;
  }
  if (last) { prism(b, last, H + 0.2, H + 0.7, white, 255, ROOF, { bottom: true }); prism(b, grow(last, 0.04), H - 0.05, H + 0.2, bd.neon || bd.accent, F.EMIT, ROOF, { top: false }); }
  const m = Math.min(w, dp);
  b.boxMM(c.cx - m * 0.25, H + 0.7, c.cz - m * 0.25, c.cx + m * 0.25, H + 4.2, c.cz + m * 0.25, white, F.STUCCO, { topCol: ROOF, topFlag: F.ROOF });
  c.roofs.push({ R, y: H + 0.7, top: false, deck: true, pool: true, ring: false });
  c.top = H + 4.2;
}

// a pile of glass boxes, each nudged out of line, with planted terraces in the gaps
function stackTower(c) {
  const { bd, r, b, d } = c;
  const yG = groundFloor(c, 'lobby', bd.col, 0x3a3f46);
  const H = bd.h, n = Math.max(3, Math.min(6, Math.round((H - yG) / 16))), hh = (H - yG) / n;
  for (let i = 0; i < n; i++) {
    const y0 = yG + i * hh, y1 = y0 + hh - 1.1, s = i === 0 ? 0 : Math.min(c.w, c.dp) * 0.13;
    const ox = i === 0 ? 0 : r.range(-1, 1) * s, oz = i === 0 ? 0 : r.range(-1, 1) * s;
    const R = [c.x0 + s + ox, c.z0 + s + oz, c.x1 - s + ox, c.z1 - s + oz];
    b.boxMM(R[0], y0, R[1], R[2], y1, R[3], shade(bd.col, 0.85 + 0.3 * r.next()), F.CURTAIN + [0, 2, 1, 3][(i + Math.floor(c.q * 4)) % 4], { topCol: 0x7d8288, topFlag: F.ROOF, bottom: true });
    b.boxMM(R[0] - 0.12, y1 - 0.35, R[1] - 0.12, R[2] + 0.12, y1, R[3] + 0.12, 0xe9e6de, 255, { bottom: true, topCol: 0x9a958c });
    b.boxMM(R[0] - 0.12, y0, R[1] - 0.12, R[2] + 0.12, y0 + 0.3, R[3] + 0.12, 0xe9e6de, 255, { bottom: true });
    if (i < n - 1) { // the recessed floor between boxes: columns, plants, warm light
      b.boxMM(R[0] + 3, y1, R[1] + 3, R[2] - 3, y1 + 1.1, R[3] - 3, 0x4a3a2a, F.EMIT, NOTB);
      if (!c.low) for (let k = 0; k < 10; k++) { const e = r.int(0, 3), u = r.next(), x = e < 2 ? R[0] + 1 + (R[2] - R[0] - 2) * u : e === 2 ? R[0] + 0.9 : R[2] - 0.9, z = e >= 2 ? R[1] + 1 + (R[3] - R[1] - 2) * u : e === 0 ? R[1] + 0.9 : R[3] - 0.9; d.sphere(x, y1 + 0.5, z, 0.9, 0.7, 0.9, 7, 4, r.pick([0x3f8f3a, 0x4c9a41, 0x2f7d36]), F.LEAF); }
    } else { c.roofs.push({ R, y: y1, top: true }); c.top = y1; prism(b, grow(rectPts(...R), 0.16), y1 - 0.8, y1 - 0.55, bd.accent, F.EMIT, ROOF, { top: false }); }
  }
}

// Mediterranean block: arched shopfronts, stucco, clay-tile roof, a little lookout tower and iron balconies
function medi(c) {
  const { bd, r, b, d } = c;
  c.arches = true;
  const yG = groundFloor(c, c.fronts.length ? 'shops' : 'none', bd.col, bd.col);
  const H = Math.max(yG + 3.6, 0.6 + 3.5 * Math.max(2, Math.round((Math.min(bd.h, 15) - 0.6) / 3.5))), R = [c.x0, c.z0, c.x1, c.z1], trim = shade(bd.col, 1.14), tile = r.pick([0xb5562f, 0xc4643a, 0xa84e2c]);
  b.boxMM(R[0], yG, R[1], R[2], H, R[3], bd.col, c.W, { top: false });
  b.boxMM(R[0] - 0.12, yG - 0.05, R[1] - 0.12, R[2] + 0.12, yG + 0.22, R[3] + 0.12, trim);
  const ov = 0.7, rise = Math.min(c.w, c.dp) * 0.2, ix = c.w * 0.3, iz = c.dp * 0.3;
  b.hexa([[R[0] - ov, H, R[1] - ov], [R[2] + ov, H, R[1] - ov], [R[2] + ov, H, R[3] + ov], [R[0] - ov, H, R[3] + ov],
    [R[0] + ix, H + rise, R[1] + iz], [R[2] - ix, H + rise, R[1] + iz], [R[2] - ix, H + rise, R[3] - iz], [R[0] + ix, H + rise, R[3] - iz]], tile, F.BRICK, { bottom: true });
  face(c, c.main, (len) => {
    if (len > 11 && r.chance(0.6)) { // lookout tower at one end
      const tx = (r.chance(0.5) ? 1 : -1) * (len / 2 - 2.6), t1 = H + rise + 1.4;
      b.boxMM(tx - 2, H - 0.2, -4.2, tx + 2, t1, -0.2, bd.col, F.STUCCO, { top: false });
      b.taper(tx, t1, -2.2, 4.8, 4.8, 1.5, 0.2, 0.2, tile, F.BRICK, 0, { bottom: true });
      for (const sx of [-0.8, 0.8]) { fq(b, tx + sx - 0.45, t1 - 2.1, tx + sx + 0.45, t1 - 0.9, -0.18, 0x3a2a18, F.EMIT); disc(b, tx + sx, t1 - 0.9, -0.18, 0.45, 8, 0x3a2a18, F.EMIT, 0, Math.PI); }
    }
    if (!c.low) for (let k = 1; 0.6 + 3.5 * k + 2 < H; k++) for (let x = -len / 2 + 2.6; x < len / 2 - 2; x += 6.4) {
      if (!r.chance(0.45)) continue;
      const y = 0.6 + 3.5 * k + 0.2;
      d.boxMM(x - 1.3, y, 0, x + 1.3, y + 0.12, 0.95, trim, 255, { bottom: true });
      for (let q = -1.25; q <= 1.26; q += c.ultra ? 0.25 : 0.62) d.boxMM(x + q - 0.02, y + 0.12, 0.88, x + q + 0.02, y + 1.0, 0.92, 0x1c1c1e, 255, NOTB);
      d.boxMM(x - 1.3, y + 1.0, 0.86, x + 1.3, y + 1.05, 0.95, 0x1c1c1e);
      if (c.ultra) d.sphere(x + r.range(-0.8, 0.8), y + 0.4, 0.6, 0.4, 0.4, 0.3, 7, 4, r.pick([0xd9408a, 0x4c9a41, 0xe8602c]), F.LEAF);
    }
  });
  c.wallTop = H;
  c.top = H + rise + 2.5;
}

const ARCHS = { wave: waveTower, stack: stackTower, medi, glass: glassTower, round: roundTower, twist: twistTower, tiered: tieredTower, podium: podiumTower, slab, garage, midrise, shops, loft, warehouse, house, church, deco, hotel };

// --------------------------------------------------------------------- roofs
function roofs(c) {
  const { r, b, d, bd } = c;
  for (const q of c.roofs) {
    const [x0, z0, x1, z1] = q.R, w = x1 - x0, dp = z1 - z0, y = q.y;
    if (w < 3 || dp < 3) continue;
    if (q.deck) {
      if (q.ring || !q.top) parapet(b, q.R, y, 0xd8d8d8, 1.0, 0.15);
      if (c.ultra || q.pool) {
        if (q.pool && w > 14 && dp > 10) {
          const px = x0 + w * 0.15, pz = z0 + dp * 0.2;
          d.boxMM(px - 0.4, y, pz - 0.4, px + Math.min(14, w * 0.5) + 0.4, y + 0.35, pz + Math.min(6, dp * 0.3) + 0.4, 0xe8e2d8);
          d.boxMM(px, y + 0.2, pz, px + Math.min(14, w * 0.5), y + 0.36, pz + Math.min(6, dp * 0.3), 0x2ec8e8, F.EMIT);
          if (c.ultra) for (let x = px, k = 0; x < px + Math.min(14, w * 0.5) && k < 5; x += 2.4, k++) { d.box(x + 0.4, y, pz + Math.min(6, dp * 0.3) + 1.4, 0.7, 0.35, 1.9, 0xffffff, 255, NOB); if (k % 2 === 0) { d.box(x + 0.4, y, pz + Math.min(6, dp * 0.3) + 3.1, 0.05, 2.2, 0.05, 0xdddddd, 255, NOTB); d.cyl(x + 0.4, y + 2.0, pz + Math.min(6, dp * 0.3) + 3.1, 1.0, 0.4, 6, r.pick([0xffffff, 0xff7b3a, 0x29a3ff]), 255, 'y', 0.05, false); } }
        }
        if (c.ultra) for (let i = 0; i < 3; i++) { const px = r.range(x0 + 1.5, x1 - 1.5), pz = r.range(z0 + 1.5, z1 - 1.5); d.box(px, y, pz, 1.1, 0.6, 1.1, 0x9a978f, 255, NOB); d.cyl(px, y + 0.6, pz, 0.5, 1.2, 5, 0x3f8f3a, 255, 'y', 0.2); }
      }
      continue;
    }
    if (!q.top || q.cars) continue;
    parapet(b, q.R, y, shade(bd.col || 0xcccccc, 0.9), q.small ? 0.5 : 0.9, 0.2);
    // stair bulkhead
    if (!q.small || w > 10) b.box(x0 + w * 0.3, y, z0 + dp * 0.35, Math.min(4, w * 0.3), 3, Math.min(4, dp * 0.3), 0xa9a59c);
    // plant
    const nAC = Math.min(c.low ? 1 : c.ultra ? 4 : 2, Math.floor(w * dp / 40) + 1);
    for (let i = 0; i < nAC; i++) {
      const px = r.range(x0 + 1.5, x1 - 1.5), pz = r.range(z0 + 1.5, z1 - 1.5);
      d.box(px, y, pz, 1.8, 1.2, 1.4, 0x9aa0a6, F.METAL, NOB);
      if (c.ultra) uq(d, px - 0.5, pz - 0.5, px + 0.5, pz + 0.5, y + 1.21, 0x2a2a2a);
    }
    if (q.tank) { const tx = x0 + w * 0.7, tz = z0 + dp * 0.65; for (const [ox, oz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) d.box(tx + ox * 1.1, y, tz + oz * 1.1, 0.15, 3, 0.15, 0x3a3a3a, 255, NOTB); d.cyl(tx, y + 3, tz, 1.5, 3, 8, 0x8a6a48); d.cyl(tx, y + 6, tz, 1.6, 1.2, 8, 0x5a3a2a, 255, 'y', 0.1); }
    if (q.sky) for (let x = x0 + 2, k = 0; x < x1 - 2 && k < 6; x += 4, k++) d.hexa([[x, y, z0 + 2], [x + 2.4, y, z0 + 2], [x + 2.4, y, z1 - 2], [x, y, z1 - 2], [x, y + 1.0, z0 + 2], [x + 1.2, y + 1.4, z0 + 2], [x + 1.2, y + 1.4, z1 - 2], [x, y + 1.0, z1 - 2]], 0x9fc4d8, F.GLASS);
    if (q.pool && w > 12) { const pw = Math.min(14, w * 0.6), pd = Math.min(6, dp * 0.4); d.boxMM(c.cx - pw / 2, y, z0 + 2, c.cx + pw / 2, y + 0.3, z0 + 2 + pd, 0x2ec8e8, F.EMIT); }
    if (!c.ultra) continue;
    // Ultra: antennas, satellite dishes, solar panels, helipads on the very tall towers
    for (let i = 0; i < 2; i++) d.box(r.range(x0 + 1, x1 - 1), y, r.range(z0 + 1, z1 - 1), 0.12, r.range(3, 7), 0.12, 0xb0b0b0, F.METAL, NOB);
    if (r.chance(0.3)) { const px = r.range(x0 + 2, x1 - 2), pz = r.range(z0 + 2, z1 - 2); d.cyl(px, y, pz, 0.08, 1.0, 4, 0x888888); d.push(new THREE.Matrix4().makeTranslation(px, y + 1.2, pz).multiply(new THREE.Matrix4().makeRotationX(-0.7))); d.cyl(0, 0, 0, 0.6, 0.12, 10, 0xe8e8e8, F.METAL, 'y', 0.15); d.pop(); }
    if (bd.h < 30 && r.chance(0.25) && w > 8 && dp > 8) for (let x = x0 + 1.5, k = 0; x < x1 - 2.5 && k < 5; x += 2.2, k++) d.hexa([[x, y + 0.3, z0 + 1.5], [x + 1.8, y + 0.3, z0 + 1.5], [x + 1.8, y + 0.3, z1 - 1.5], [x, y + 0.3, z1 - 1.5], [x, y + 1.0, z0 + 1.5], [x + 1.8, y + 1.0, z0 + 1.5], [x + 1.8, y + 0.3, z1 - 1.5], [x, y + 0.3, z1 - 1.5]], 0x1d2f5a, F.GLASS, { bottom: true });
    if (bd.h > 100 && w > 16 && dp > 16 && r.chance(0.6)) {
      const hx = c.cx, hz = c.cz, hr = Math.min(w, dp) * 0.32;
      b.cyl(hx, y + 0.2, hz, hr, 0.35, 16, 0x3a3f46);
      fq2(b, hx, y + 0.56, hz, hr);
    }
  }
}
// a big white H on a helipad, plus edge lights
function fq2(b, x, y, z, rad) {
  b.box(x - 1.4, y, z, 0.45, 0.02, 4.2, 0xffffff); b.box(x + 1.4, y, z, 0.45, 0.02, 4.2, 0xffffff); b.box(x, y, z, 2.4, 0.02, 0.45, 0xffffff);
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; b.box(x + Math.cos(a) * (rad - 0.4), y - 0.05, z + Math.sin(a) * (rad - 0.4), 0.25, 0.12, 0.25, 0x3dff8b, F.EMIT); }
}

// --------------------------------------------------------------------- murals
const MPAL = [[0x111111, 0xff4f8b, 0x2ec4b6, 0xffbf3c, 0x7b5cff], [0x004e89, 0xff6b35, 0xf7c59f, 0xefefd0, 0x1a659e], [0x073b4c, 0x06d6a0, 0xffd166, 0xef476f, 0x118ab2],
  [0x3a0ca3, 0xf72585, 0x7209b7, 0x4cc9f0, 0xffffff], [0xfb5607, 0xffbe0b, 0xff006e, 0x8338ec, 0x3a86ff], [0x2b2d42, 0xef233c, 0xedf2f4, 0x8d99ae, 0xd90429],
  [0xf4f1de, 0xe07a5f, 0x3d405b, 0x81b29a, 0xf2cc8f], [0x0b132b, 0x5bc0be, 0xffffff, 0xf9c80e, 0xff3864]];
const MWORDS = ['MIAMI', '305', 'WYNWOOD', 'VICE', 'LOVE', 'SOL', 'FLORIDA', 'ARTE', 'MAGIC', 'ISLAND', 'PARADISE', 'DREAM', 'BRAVO', 'VIBES'];
function mural(c) {
  const { bd } = c;
  const r = new Rng(Math.floor((bd.muralSeed || 0.5) * 1e9) + 3);
  // blank walls first: street sides without shopfronts, then the side walls
  const side = c.fronts.find((s) => s !== c.main) || ((c.main === 'S' || c.main === 'N') ? (r.chance(0.5) ? 'E' : 'W') : (r.chance(0.5) ? 'S' : 'N'));
  const shopSide = c.shopSides.includes(side);
  face(c, side, (len) => {
    const b = c.b, pal = r.pick(MPAL);
    const xa = -len / 2 + 0.4, xb = len / 2 - 0.4, ya = shopSide ? YT + 0.4 : 0.5, yb = Math.min((c.wallTop || c.top - 1) - 0.6, ya + 14);
    const W = xb - xa, H = yb - ya;
    if (H < 2.5 || W < 4) return;
    const z0 = 0.06, z1 = 0.12, z2 = 0.18;
    fq(b, xa, ya, xb, yb, z0, pal[0]);
    const kind = r.pick(['stripes', 'sun', 'face', 'blocks', 'waves', 'word', 'palms', 'geo', 'word']);
    const P = (i) => pal[1 + (i % 4)];
    const cl = (x) => Math.max(xa, Math.min(xb, x));
    if (kind === 'stripes') {
      const n = r.int(5, 9), bw = W / n, sh = H * r.range(-0.5, 0.5);
      for (let i = -2; i < n + 2; i++) { const a = xa + i * bw; b.quad([cl(a), ya, z1], [cl(a + bw * 0.55), ya, z1], [cl(a + bw * 0.55 + sh), yb, z1], [cl(a + sh), yb, z1], P(i + 4)); }
    } else if (kind === 'sun') {
      const hy = ya + H * 0.38;
      for (let i = 0; i < 3; i++) fq(b, xa, ya + (hy - ya) * i / 3, xb, ya + (hy - ya) * (i + 1) / 3, z1, P(i + 1));
      const rad = Math.min(W * 0.3, H * 0.5);
      disc(b, (xa + xb) / 2, hy, z1, rad, 16, P(0), 255, 0, Math.PI);
      for (let i = 0; i < 9; i++) { const a = Math.PI * (i + 0.5) / 9, x = (xa + xb) / 2; b.tri([x + Math.cos(a - 0.05) * rad * 1.15, hy + Math.sin(a - 0.05) * rad * 1.15, z1], [x + Math.cos(a) * Math.min(rad * 1.7, H * 0.6), Math.min(yb - 0.1, hy + Math.sin(a) * rad * 1.7), z1], [x + Math.cos(a + 0.05) * rad * 1.15, hy + Math.sin(a + 0.05) * rad * 1.15, z1], P(0)); }
    } else if (kind === 'face') {
      const fx = (xa + xb) / 2 + r.range(-W * 0.15, W * 0.15), fy = ya + H * 0.48, rad = Math.min(W * 0.32, H * 0.42);
      for (let i = 3; i >= 1; i--) disc(b, fx, fy, z1 - 0.02 * i, rad * (1 + i * 0.22), 18, P(i), 255);
      disc(b, fx, fy, z1, rad, 18, r.pick([0xf2c9a0, 0xc68642, 0x8d5524, 0xe0ac69, 0x6b3f22]));
      disc(b, fx, fy + rad * 0.45, z2, rad * 1.02, 14, P(0), 255, 0, Math.PI);
      for (const s of [-1, 1]) { disc(b, fx + s * rad * 0.38, fy + rad * 0.12, z2, rad * 0.17, 10, 0xffffff); disc(b, fx + s * rad * 0.38, fy + rad * 0.1, z2 + 0.03, rad * 0.08, 8, 0x111111); }
      disc(b, fx, fy - rad * 0.35, z2, rad * 0.3, 10, P(1), 255, Math.PI, Math.PI * 2);
    } else if (kind === 'blocks') {
      const split = (x0, y0, x1, y1, dpt) => {
        if (dpt > 3 || (x1 - x0 < 3 && y1 - y0 < 3) || (dpt > 1 && r.chance(0.3))) { fq(b, x0 + 0.12, y0 + 0.12, x1 - 0.12, y1 - 0.12, z1, r.chance(0.5) ? 0xf4f1ea : P(Math.floor(r.next() * 4))); return; }
        if (x1 - x0 > y1 - y0) { const m = x0 + (x1 - x0) * r.range(0.3, 0.7); split(x0, y0, m, y1, dpt + 1); split(m, y0, x1, y1, dpt + 1); }
        else { const m = y0 + (y1 - y0) * r.range(0.3, 0.7); split(x0, y0, x1, m, dpt + 1); split(x0, m, x1, y1, dpt + 1); }
      };
      split(xa, ya, xb, yb, 0);
    } else if (kind === 'waves') {
      const n = 5, bh = H / n, k = Math.max(3, Math.round(W / 2.5)), tw = W / k;
      for (let i = 0; i < n; i++) {
        const y0 = ya + i * bh;
        fq(b, xa, y0, xb, y0 + bh * 0.6, z1, P(i));
        for (let j = 0; j < k; j++) b.tri([xa + j * tw, y0 + bh * 0.6, z1], [xa + (j + 1) * tw, y0 + bh * 0.6, z1], [xa + (j + 0.5) * tw, y0 + bh * 0.98, z1], P(i));
      }
    } else if (kind === 'word') {
      fq(b, xa, ya, xb, ya + H * 0.3, z1, P(0)); fq(b, xa, ya + H * 0.7, xb, yb, z1, P(1));
      const word = r.pick(MWORDS), px = textPx(word, W * 0.9, H * 0.55);
      const ty = ya + (H - px * 5) / 2;
      text(b, word, (xa + xb) / 2 + px * 0.35, ty - px * 0.35, z1 + 0.03, px, 0x111111, 255);
      text(b, word, (xa + xb) / 2, ty, z2, px, P(2), r.chance(0.3) ? F.EMIT : 255);
    } else if (kind === 'palms') {
      for (let i = 0; i < 5; i++) fq(b, xa, ya + H * i / 5, xb, ya + H * (i + 1) / 5, z1 - 0.02, mixc(0xff7b3a, 0x7b2cbf, i / 4));
      disc(b, (xa + xb) / 2, ya + H * 0.45, z1, Math.min(W, H) * 0.2, 14, 0xffd166);
      for (let i = 0; i < 3; i++) {
        const px = xa + W * (0.15 + i * 0.35), ph = H * r.range(0.6, 0.9), lean = r.range(-1, 1);
        b.quad([px - 0.25, ya, z2], [px + 0.25, ya, z2], [px + 0.12 + lean, ya + ph, z2], [px - 0.12 + lean, ya + ph, z2], 0x1a1a2a);
        for (let k = 0; k < 6; k++) { const a = Math.PI * (0.1 + k * 0.16), L = H * 0.22; b.tri([px + lean, ya + ph, z2], [px + lean + Math.cos(a - 0.12) * L, ya + ph + Math.sin(a - 0.12) * L * 0.5 - L * 0.15, z2], [px + lean + Math.cos(a) * L * 1.05, ya + ph + Math.sin(a) * L * 0.45 - L * 0.25, z2], 0x1a1a2a); }
      }
    } else {
      const cs = Math.max(1.6, Math.min(3, W / 10)), nx = Math.min(16, Math.floor(W / cs)), ny = Math.min(8, Math.floor(H / cs));
      const sx = W / nx, sy = H / ny;
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
        const x = xa + i * sx, y = ya + j * sy;
        if ((i + j) % 2) { b.tri([x, y, z1], [x + sx, y, z1], [x + sx, y + sy, z1], P(i + j)); b.tri([x, y, z1], [x + sx, y + sy, z1], [x, y + sy, z1], P(i * 3 + j + 1)); }
        else { b.tri([x, y, z1], [x + sx, y, z1], [x, y + sy, z1], P(i + j * 2)); b.tri([x + sx, y, z1], [x + sx, y + sy, z1], [x, y + sy, z1], P(i + j + 2)); }
      }
    }
    // artist tag
    if (!c.low) text(c.d, r.pick(['ZEKE', 'MOSS', 'KAI', 'RIZA', 'TONE', 'LUZ', 'DUSK']), xb - 1.2, ya + 0.4, z2 + 0.02, 0.07, 0xffffff, 255);
  });
}

// --------------------------------------------------------------------- street dressing
function bikeRack(c, x, z, n, r) {
  const d = c.d;
  for (let i = 0; i < n; i++) {
    const hx = x + (i - (n - 1) / 2) * 0.8;
    d.box(hx, Y0, z - 0.32, 0.05, 0.8, 0.05, 0x8a8f96, F.METAL, NOTB); d.box(hx, Y0, z + 0.32, 0.05, 0.8, 0.05, 0x8a8f96, F.METAL, NOTB);
    d.box(hx, 0.92, z, 0.05, 0.05, 0.69, 0x8a8f96, F.METAL, NOB);
    if (!c.low && r.chance(c.ultra ? 0.4 : 0.25)) {
      // a parked bike: two wheels, a diamond frame, bars and a saddle
      const bc = r.pick([0xd94b4b, 0x2a6bd2, 0x222222, 0xf2c14e, 0x3a9a5a, 0xffffff, 0xff8fb0]), bx = hx + 0.18;
      d.cyl(bx - 0.02, 0.48, z - 0.55, 0.33, 0.04, 8, 0x111111, 96, 'x'); d.cyl(bx - 0.02, 0.48, z + 0.55, 0.33, 0.04, 8, 0x111111, 96, 'x');
      bar(d, [bx, 0.48, z - 0.55], [bx, 0.97, z - 0.05], 0.045, bc); bar(d, [bx, 0.48, z + 0.55], [bx, 0.5, z], 0.045, bc);
      bar(d, [bx, 0.5, z], [bx, 1.0, z + 0.45], 0.045, bc); bar(d, [bx, 0.97, z - 0.05], [bx, 1.0, z + 0.45], 0.04, bc);
      if (c.ultra) { d.box(bx, 1.0, z - 0.05, 0.12, 0.05, 0.25, 0x111111, 255, NOB); bar(d, [bx - 0.25, 1.1, z + 0.5], [bx + 0.25, 1.1, z + 0.5], 0.035, 0x333333); }
    }
  }
}
function planter(c, x, z, r) {
  const d = c.d;
  d.box(x, Y0, z, 1.3, 0.65, 1.3, 0xa9a59c, 255, NOB);
  if (r.chance(0.5)) { d.box(x, 0.8, z, 0.12, 1.4, 0.12, 0x6b4a2e, 255, NOTB); { const lc = r.pick([0x3f8f3a, 0x4c9a41, 0x2f7d36]); d.sphere(x, 2.35, z, 0.85, 0.85, 0.85, 8, 5, lc, F.LEAF); } }
  else for (const [ox, oz] of [[-0.25, -0.25], [0.28, 0.1], [-0.1, 0.3]]) d.sphere(x + ox, 0.95, z + oz, 0.42, 0.38, 0.42, 7, 4, r.pick([0x3f7d36, 0x4c9a41, 0xc0447a]), F.LEAF);
}
function streetProps(c) {
  const { r, bd } = c;
  const big = ['wave', 'stack', 'glass', 'round', 'twist', 'tiered', 'podium', 'slab', 'hotel'].includes(bd.arch);
  const urban = ['medi', 'shops', 'midrise', 'loft', 'deco'].includes(bd.arch);
  for (const s of c.fronts) {
    const f = c.F[s];
    if (f.len < 6) continue;
    const z = f.gap > 2.4 ? f.gap * 0.5 : f.gap + 0.45;
    const cols = [];
    face(c, s, (len) => {
      if (big && r.chance(0.8)) { planter(c, -len / 2 + 2, z, r); planter(c, len / 2 - 2, z, r); cols.push([-len / 2 + 2, len / 2 - 2]); }
      if ((urban || big) && r.chance(c.low ? 0.15 : 0.3)) bikeRack(c, r.range(-len / 4, len / 4), z, r.int(3, 4), r);
      if (!c.low && r.chance(0.25)) { const x = r.range(-len / 2 + 1, len / 2 - 1); c.d.cyl(x, Y0, z, 0.3, 0.95, 6, r.pick([0x2f4a3a, 0x333333, 0x1d3f8a])); c.d.cyl(x, 1.1, z, 0.32, 0.06, 6, 0x1a1a1a); }
      if (c.ultra && r.chance(0.15)) { const x = r.range(-len / 2 + 1, len / 2 - 1); c.d.box(x, Y0, z, 0.55, 1.15, 0.5, 0x1d3f8a); c.d.cyl(x, 1.3, z, 0.27, 0.55, 8, 0x1d3f8a, 255, 'z', 0.27); }
    });
    for (const [a, b] of cols) for (const lx of [a, b]) { const [wx, wz] = toW(c, s, lx, z); c.city.collider(wx - 0.65, wz - 0.65, wx + 0.65, wz + 0.65, 0.8, 'pole'); }
  }
}

// --------------------------------------------------------------------- entry points
export function buildArch(city, bd) {
  const c = ctxOf(city, bd);
  const fn = ARCHS[bd.arch] || midrise;
  fn(c);
  if (bd.mural) mural(c);
  roofs(c);
  streetProps(c);
  if (c.trees === 'tree') city.treeAt(bd.x0 - 1.5, bd.z1 + 1.5, c.r.range(5, 8));
  else if (c.trees === 'palm') city.palmAt(bd.x1 + 1.5, bd.z1 + 1.5, c.r.range(5, 8));
  if (c.extraCollider) { const q = c.extraCollider; city.collider(q[0], q[1], q[2], q[3], q[4], 'building'); }
  city.collider(bd.x0, bd.z0, bd.x1, bd.z1, c.top + 3, 'building');
  bd.top = c.top;
}

// sky bridge between two towers across a street: cars drive underneath
export function buildSpan(city, sp) {
  const b = city.B((sp.x0 + sp.x1) / 2, (sp.z0 + sp.z1) / 2);
  b.boxMM(sp.x0, sp.y0, sp.z0, sp.x1, sp.y1, sp.z1, sp.col || 0x9fb8c8, F.CURTAIN, { bottom: true, topCol: ROOF });
  b.boxMM(sp.x0 - 0.3, sp.y0 - 0.5, sp.z0, sp.x1 + 0.3, sp.y0, sp.z1, 0xd8d4cc, 255, { bottom: true });
  b.boxMM(sp.x0 - 0.3, sp.y1, sp.z0, sp.x1 + 0.3, sp.y1 + 0.6, sp.z1, 0xd8d4cc);
  const d = city.D((sp.x0 + sp.x1) / 2, (sp.z0 + sp.z1) / 2);
  for (let x = sp.x0 + 1; x < sp.x1; x += 3) d.boxMM(x - 0.15, sp.y0 - 0.55, (sp.z0 + sp.z1) / 2 - 0.15, x + 0.15, sp.y0 - 0.5, (sp.z0 + sp.z1) / 2 + 0.15, 0xfff2d0, F.EMIT);
  city.collider(sp.x0, sp.z0, sp.x1, sp.z1, sp.y1 + 0.6, 'building', sp.y0 - 0.5);
}

// open lots inside a block: little plazas, parking lots, basketball courts, gardens
export function buildPlaza(city, bk, lot) {
  const r = new Rng(Math.floor(Math.abs(lot.x0 * 131 + lot.z0 * 977)) + 5);
  const x0 = lot.x0 + 1, x1 = lot.x1 - 1, z0 = lot.z0 + 1, z1 = lot.z1 - 1, w = x1 - x0, dp = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  if (w < 6 || dp < 6) return;
  const b = city.B(cx, cz), d = city.D(cx, cz);
  const kind = bk.district === 'industrial' || r.chance(0.3) ? 'parking' : w > 15 && dp > 26 && r.chance(0.3) ? 'court' : r.chance(0.5) ? 'square' : 'garden';
  if (kind === 'parking') {
    b.boxMM(x0, 0.15, z0, x1, 0.17, z1, 0x4b4a47, F.ASPH, { bottom: false });
    const alongX = w >= dp, L = alongX ? w : dp;
    for (let t = 1.5; t < L - 1; t += 2.6) {
      if (alongX) { b.boxMM(x0 + t, 0.17, z0 + 0.5, x0 + t + 0.12, 0.18, z0 + 5, 0xf2f2f2); b.boxMM(x0 + t, 0.17, z1 - 5, x0 + t + 0.12, 0.18, z1 - 0.5, 0xf2f2f2); }
      else { b.boxMM(x0 + 0.5, 0.17, z0 + t, x0 + 5, 0.18, z0 + t + 0.12, 0xf2f2f2); b.boxMM(x1 - 5, 0.17, z0 + t, x1 - 0.5, 0.18, z0 + t + 0.12, 0xf2f2f2); }
      if (r.chance(0.55) && t + 2.6 < L - 1) {
        const cc = r.pick([0xd23a2a, 0x2a6bd2, 0xeeeeee, 0x222222, 0x8a8a8a, 0xe0a020]);
        for (const side of [0, 1]) if (r.chance(0.6)) {
          const [px, pz, sx, sz] = alongX ? [x0 + t + 1.3, side ? z1 - 2.7 : z0 + 2.7, 1.8, 4.2] : [side ? x1 - 2.7 : x0 + 2.7, z0 + t + 1.3, 4.2, 1.8];
          d.box(px, 0.35, pz, sx, 0.7, sz, cc); d.box(px, 1.05, pz, sx * (alongX ? 0.9 : 0.5), 0.5, sz * (alongX ? 0.5 : 0.9), shade(cc, 0.5));
          city.collider(px - sx / 2, pz - sz / 2, px + sx / 2, pz + sz / 2, 1.5, 'wall');
        }
      }
    }
    d.box(x0 + 1.2, 0.15, z0 + 1.2, 1.4, 2.2, 1.4, 0xe8e8e8); d.box(x0 + 1.2, 2.35, z0 + 1.2, 1.6, 0.1, 1.6, 0x1d4fd8);
    d.boxMM(x1 - 2.6, 2.5, z0 + 0.5, x1 - 0.6, 4.5, z0 + 0.7, 0x1d4fd8, F.EMIT);
    text(d, 'P', x1 - 1.6, 2.9, z0 + 0.71, 0.3, 0xffffff, F.EMIT);
    d.box(x1 - 1.6, 0.15, z0 + 0.6, 0.12, 2.4, 0.12, 0x555555);
  } else if (kind === 'court') {
    const cw = Math.min(w - 2, 15), cd = Math.min(dp - 2, 28);
    b.boxMM(cx - cw / 2 - 1, 0.15, cz - cd / 2 - 1, cx + cw / 2 + 1, 0.17, cz + cd / 2 + 1, 0x2e6b8a, 255, { bottom: false });
    b.boxMM(cx - cw / 2, 0.17, cz - cd / 2, cx + cw / 2, 0.175, cz + cd / 2, 0xc8643a, 255, { bottom: false });
    for (const s of [-1, 1]) {
      const z = cz + s * (cd / 2 - 0.3);
      d.box(cx, 0.15, z + s * 0.6, 0.15, 3.05, 0.15, 0x444444); d.box(cx, 3.05, z, 1.8, 1.05, 0.06, 0xffffff); d.cyl(cx, 3.05, z - s * 0.35, 0.23, 0.03, 10, 0xff6020);
    }
    b.boxMM(cx - cw / 2, 0.176, cz - 0.05, cx + cw / 2, 0.18, cz + 0.05, 0xffffff);
    // chain-link fence
    // (with a way in on both long sides; anywhere else you climb it)
    for (const [ax, az, bx2, bz] of [[x0, z0, x1, z0 + 0.05], [x0, z1 - 0.05, x1, z1], [x0, z0, x0 + 0.05, cz - 1.3], [x0, cz + 1.3, x0 + 0.05, z1], [x1 - 0.05, z0, x1, cz - 1.3], [x1 - 0.05, cz + 1.3, x1, z1]]) { wires(city, d, ax, az, bx2, bz, 0.15, 3.2); city.collider(ax - 0.03, az - 0.03, bx2 + 0.03, bz + 0.03, 3.2, 'wall').climb = true; }
  } else {
    const pave = kind === 'square' ? r.pick([0xd7cdb8, 0xc9c1b2, 0xe0d6c4]) : 0x5f9e4c;
    b.boxMM(x0, 0.15, z0, x1, 0.18, z1, pave, kind === 'square' ? F.WALK : F.GRASS, { bottom: false });
    if (kind === 'garden') { b.box(cx, 0.18, cz, w, 0.02, 2, 0xd7cdb8); b.box(cx, 0.18, cz, 2, 0.02, dp, 0xd7cdb8); }
    // centrepiece: fountain or sculpture
    if (r.chance(0.5)) {
      b.cyl(cx, 0.15, cz, 2.4, 0.55, 12, 0xd8d2c4); b.cyl(cx, 0.2, cz, 2.1, 0.52, 12, 0x2ea6c9, F.EMIT); b.cyl(cx, 0.15, cz, 0.3, 1.8, 6, 0xd8d2c4);
    } else {
      b.box(cx, 0.15, cz, 1.6, 1.0, 1.6, 0xb9b5ad);
      const sc = r.pick([0xff4f8b, 0xffbf3c, 0x29a3ff, 0xd4af37, 0xe8e8e8]);
      d.push(new THREE.Matrix4().makeTranslation(cx, 1.15, cz).multiply(new THREE.Matrix4().makeRotationY(r.range(0, 3))));
      d.taper(0, 0, 0, 1.0, 0.4, 3.2, 0.2, 1.2, sc, F.METAL); d.taper(0, 3.2, 0, 0.2, 1.2, 1.2, 0.8, 0.1, sc, F.METAL);
      d.pop();
    }
    city.collider(cx - 2.4, cz - 2.4, cx + 2.4, cz + 2.4, 1.2, 'fountain');
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + Math.PI / 4, px = cx + Math.cos(a) * Math.min(w, dp) * 0.32, pz = cz + Math.sin(a) * Math.min(w, dp) * 0.32;
      if (r.chance(0.6)) city.palmAt(px, pz, r.range(6, 9)); else city.treeAt(px, pz, r.range(4, 7));
    }
    for (const s of [-1, 1]) { d.box(cx + s * 4.2, 0.15, cz, 0.6, 0.45, 2.0, 0x8a5a33); d.box(cx, 0.15, cz + s * 4.2, 2.0, 0.45, 0.6, 0x8a5a33); }
    if (kind === 'square' && !city.low) { const mx = new Rng(r.int(1, 1e6)); const ctx = { d, low: false, ultra: city.extra }; bikeRack(ctx, x0 + 3, z1 - 1.2, 4, mx); }
    if (city.extra) for (let x = x0 + 3; x < x1 - 2; x += 6) for (const z of [z0 + 0.8, z1 - 0.8]) { d.box(x, 0.15, z, 0.12, 3.4, 0.12, 0x2a2d33, F.METAL); d.box(x, 3.5, z, 0.3, 0.25, 0.3, 0xfff2d0, F.EMIT); }
  }
}
