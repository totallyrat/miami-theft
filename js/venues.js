// The places you can walk into (shops, banks, the casino) and the special buildings (police, hospital, garages, the club...),
// dressed so they belong to the street they're on: real shop windows, stone and brick, floors above in the neighbours' style.
// Everything is drawn in the building's own frame: x along the front, +z out to the street, y up.
import * as THREE from './three.js';
import { F } from './models.js';
import { poiToWorld } from './map.js';
import { text, textPx, shade } from './archi.js';

const Y0 = 0.15, TILE = 0xb5562f, GOLD = 0xc9a75a;
const mat = (cx, cz, yaw) => new THREE.Matrix4().makeTranslation(cx, 0, cz).multiply(new THREE.Matrix4().makeRotationY(yaw));
export function local(b, fr, fn) { b.push(mat(fr.cx, fr.cz, fr.yaw)); fn(b); b.pop(); }
const fq = (b, xa, ya, xb, yb, z, col, flag = 255) => b.quad([xa, ya, z], [xb, ya, z], [xb, yb, z], [xa, yb, z], col, flag);
const up = (b, x0, z0, x1, z1, y, col, flag = 255) => b.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], col, flag);
const down = (b, x0, z0, x1, z1, y, col, flag = 255) => b.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], col, flag);
export const colL = (city, p, x0, z0, x1, z1, y1, y0, kind = 'wall') => { const [ax, az] = poiToWorld(p, x0, z0), [bx, bz] = poiToWorld(p, x1, z1); return city.collider(Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz), y1, kind, y0); };
const h01 = (s) => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return ((h >>> 0) % 9973) / 9973; };

// what the street around looks like: the nearest ordinary building decides wall colour, windows and height
function neighbour(city, p) {
  let best = null, bd = 1e9;
  for (const q of city.map.buildings) {
    if (!q.arch || ['warehouse', 'garage', 'house', 'church', 'spot'].includes(q.arch)) continue;
    const d = Math.hypot((q.x0 + q.x1) / 2 - p.cx, (q.z0 + q.z1) / 2 - p.cz);
    if (d < bd) { bd = d; best = q; }
  }
  const r = h01(p.id), st = best ? best.style : 'midtown', big = best && best.h > 30;
  const W = { havana: [3, 6, 0], grove: [3, 6, 0], beach: [1, 1, 5], wynwood: [4, 4, 0], industrial: [4, 0], downtown: [7, 7, 0], brickell: [7, 2, 5], midtown: [0, 6, 4, 7] }[st] || [0, 7];
  let win = W[Math.floor(r * W.length)], col = best && !big ? best.col : [0xe2d6c3, 0xd9c8b0, 0xcfc3b0, 0xb7c4c9][Math.floor(r * 4)];
  if (win === 4) col = [0x9a4a3a, 0xa85a44, 0x8a3f30, 0xb06a4f][Math.floor(r * 40) % 4];
  const floors = Math.max(1, Math.min(big ? 5 : 3, Math.round(((best ? best.h : 10) - 7) / 3.5)));
  return { col, win, style: st, floors, tile: (st === 'havana' || st === 'grove') && r > 0.3 };
}

// floors above a ground-floor unit, plus the roof. Rows of windows start at 0.6 + 3.5k, so the blank band under them carries the sign
function upperFloors(city, p, W, D, base, N, floors = N.floors) {
  const b = city.B(p.cx, p.cz), d = city.D(p.cx, p.cz), y0 = 7.6, top = y0 + floors * 3.5, trim = shade(N.col, 1.16), wall = N.win === 4 ? F.BRICK : F.STUCCO, L = -W / 2, R = W / 2, f = D / 2, k = -D / 2;
  local(b, p, () => {
    b.boxMM(L, base, k, R, y0, f, N.col, wall, { top: false, bottom: true });
    b.boxMM(L, y0, k, R, top, f, N.col, F.WIN + N.win, { top: false });
    b.boxMM(L - 0.14, base - 0.05, k - 0.14, R + 0.14, base + 0.22, f + 0.16, trim);
    b.boxMM(L - 0.1, y0 - 0.18, k - 0.1, R + 0.1, y0, f + 0.12, trim);
    if (N.tile) {
      const ix = W * 0.28, iz = D * 0.28, rz = Math.min(W, D) * 0.18;
      b.hexa([[L - 0.6, top, k - 0.6], [R + 0.6, top, k - 0.6], [R + 0.6, top, f + 0.6], [L - 0.6, top, f + 0.6], [L + ix, top + rz, k + iz], [R - ix, top + rz, k + iz], [R - ix, top + rz, f - iz], [L + ix, top + rz, f - iz]], TILE, F.BRICK, { bottom: true });
    } else {
      b.boxMM(L - 0.35, top - 0.1, k - 0.35, R + 0.35, top + 0.35, f + 0.35, trim, 255, { bottom: true, topCol: 0x6b6e73, topFlag: F.ROOF });
      for (const [x0, z0, x1, z1] of [[L, k, R, k + 0.25], [L, f - 0.25, R, f], [L, k, L + 0.25, f], [R - 0.25, k, R, f]]) b.boxMM(x0, top + 0.35, z0, x1, top + 1.1, z1, shade(N.col, 0.94), wall);
    }
  });
  local(d, p, () => {
    if (!N.tile) { d.boxMM(L + 2, top + 0.35, k + 2, L + 3.8, top + 1.5, k + 3.4, 0x9aa0a6, F.METAL); d.boxMM(R - 4, top + 0.35, k + 2.2, R - 2.4, top + 1.3, k + 3.4, 0x9aa0a6, F.METAL); d.cyl(R - 3, top + 0.35, f - 3, 0.5, 1.8, 8, 0x8a6a48); }
    // ledges under every row of windows + a few AC units and flower boxes
    for (let i = 0; i < floors; i++) {
      const y = y0 + i * 3.5 + 1.38 - 0.3;
      if (N.win !== 2 && N.win !== 5) d.boxMM(L - 0.08, y - 0.12, k - 0.08, R + 0.08, y, f + 0.1, trim);
      if (h01(p.id + i) > 0.5) { const x = L + 2 + h01(p.id + 'x' + i) * (W - 4); d.boxMM(x - 0.35, y + 0.02, f, x + 0.35, y + 0.45, f + 0.45, 0xd9d9d9, F.METAL); }
    }
  });
  colL(city, p, L, k, R, f, top + 1.2, base, 'building');
  return top;
}

// the glass front of a walk-in unit: door gap in the middle (doorW), windows either side. Colliders are added by city.room()
export function glassFront(city, p, W, D, H, o) {
  const b = city.B(p.cx, p.cz), d = city.D(p.cx, p.cz), gl = city.extra ? city.Gl(p.cx, p.cz) : null, f = D / 2, dw = o.doorW / 2, frameC = o.frame || 0x1e2126, wall = o.wall, wf = o.wallFlag || F.STUCCO, yG = 3.45;
  const all = (fn) => { for (const q of gl ? [b, d, gl] : [b, d]) q.push(mat(p.cx, p.cz, p.yaw)); fn(); for (const q of gl ? [b, d, gl] : [b, d]) q.pop(); };
  all(() => {
    for (const s of [-1, 1]) {
      const X = (a, c) => (s > 0 ? [a, c] : [-c, -a]);
      let [a, c] = X(W / 2 - 0.7, W / 2); b.boxMM(a, Y0, f - 0.4, c, H, f + 0.06, wall, wf);                       // corner pier
      [a, c] = X(dw, dw + 0.4); b.boxMM(a, Y0, f - 0.4, c, yG, f + 0.04, wall, wf);                                  // door pier
      [a, c] = X(dw + 0.4, W / 2 - 0.7);
      b.boxMM(a, Y0, f - 0.35, c, 0.7, f - 0.02, o.base || shade(wall, 0.55), o.baseFlag || F.STONE);              // stall riser
      if (gl) fq(gl, a, 0.7, c, yG, f - 0.16, 0xbfe6ff); else fq(b, a, 0.7, c, yG, f - 0.14, 0x2c3e4e, F.GLASS);
      if (!gl) b.quad([c, 0.7, f - 0.2], [a, 0.7, f - 0.2], [a, yG, f - 0.2], [c, yG, f - 0.2], 0x9fb8c8, F.GLASS); // seen from inside
      const n = Math.max(1, Math.round((c - a) / 1.7));
      for (let i = 0; i <= n; i++) { const x = a + (c - a) * i / n; d.boxMM(x - 0.035, 0.7, f - 0.22, x + 0.035, yG, f - 0.08, frameC, F.METAL); }
      d.boxMM(a, 2.75, f - 0.21, c, 2.82, f - 0.09, frameC, F.METAL); d.boxMM(a, 0.7, f - 0.22, c, 0.78, f - 0.04, frameC, F.METAL); d.boxMM(a, yG - 0.08, f - 0.22, c, yG, f - 0.08, frameC, F.METAL);
      // the door itself stands open against its frame
      const hx = s * (dw - 0.02); d.boxMM(Math.min(hx, hx - s * 0.06), Y0, f, Math.max(hx, hx - s * 0.06), 2.6, f + 1.15, frameC, F.METAL);
      if (gl) { const gx = s * (dw - 0.09); s > 0 ? gl.quad([gx, 0.4, f + 0.08], [gx, 0.4, f + 1.07], [gx, 2.5, f + 1.07], [gx, 2.5, f + 0.08], 0xbfe6ff) : gl.quad([gx, 0.4, f + 1.07], [gx, 0.4, f + 0.08], [gx, 2.5, f + 0.08], [gx, 2.5, f + 1.07], 0xbfe6ff); }
      d.boxMM(s > 0 ? dw - 0.2 : -dw + 0.12, 1.1, f + 0.95, s > 0 ? dw - 0.12 : -dw + 0.2, 1.5, f + 1.0, GOLD, F.METAL);
    }
    b.boxMM(-W / 2, yG, f - 0.4, W / 2, H, f, wall, wf, { bottom: true });                                           // the band over it all
    d.boxMM(-dw - 0.05, 2.62, f - 0.3, dw + 0.05, 2.74, f + 0.02, frameC, F.METAL);
    if (gl) fq(gl, -dw, 2.74, dw, yG, f - 0.16, 0xbfe6ff); else fq(b, -dw, 2.74, dw, yG, f - 0.14, 0x2c3e4e, F.GLASS);
    // door mat + step
    b.boxMM(-dw - 0.6, 0.1, f, dw + 0.6, 0.17, f + 1.3, 0xb8b2a6, F.STONE); d.boxMM(-1.1, 0.17, f + 0.15, 1.1, 0.19, f + 1.05, 0x2a2a2e, F.CARPET);
  });
}
const STRIPE = 0xf4f1ea;
function awning(d, x0, x1, y, z, deep, drop, col, stripes = true) {
  d.hexa([[x0, y - 0.05, z], [x1, y - 0.05, z], [x1, y - drop - 0.05, z + deep], [x0, y - drop - 0.05, z + deep], [x0, y, z], [x1, y, z], [x1, y - drop, z + deep], [x0, y - drop, z + deep]], col, F.CLOTH, { bottom: true });
  const n = Math.max(2, Math.round((x1 - x0) / 0.45)), w = (x1 - x0) / n;
  for (let i = 0; i < n; i++) {
    const a = x0 + i * w, c = i % 2 && stripes ? STRIPE : col;
    if (i % 2 && stripes) d.quad([a, y - drop + 0.01, z + deep], [a + w, y - drop + 0.01, z + deep], [a + w, y + 0.01, z], [a, y + 0.01, z], c, F.CLOTH);
    d.quad([a, y - drop - 0.28, z + deep], [a + w, y - drop - 0.28, z + deep], [a + w, y - drop, z + deep], [a, y - drop, z + deep], c, F.CLOTH);
    d.tri([a, y - drop - 0.28, z + deep], [a + w / 2, y - drop - 0.4, z + deep], [a + w, y - drop - 0.28, z + deep], c, F.CLOTH);
  }
}

// lettering per kind of shop: 0 condensed, 1 heavy, 2 serif, 3 round
const SFONT = { jewel: 2, cigar: 2, donut: 3, pharm: 3, cafe2: 2, ammo: 1, cell: 3, vape: 1, gas: 1 };
// ---------------------------------------------------------------- corner shops
export function dressShop(city, p, W, D, H, SUB, o = {}) {
  const N = neighbour(city, p), r = h01(p.id), bright = (SUB.sign >> 16 & 255) + (SUB.sign >> 8 & 255) + (SUB.sign & 255);
  const wall = N.win === 4 ? N.col : shade(N.col, 1.0), f = D / 2, b = city.B(p.cx, p.cz), d = city.D(p.cx, p.cz);
  glassFront(city, p, W, D, H, { doorW: 3, wall, wallFlag: N.win === 4 ? F.BRICK : F.STUCCO, base: shade(SUB.sign, 0.6), frame: r > 0.5 ? 0x1e2126 : 0xe6e2da });
  local(b, p, () => { // the walls you see from outside, over the plain room shell
    b.boxMM(-W / 2 - 0.05, Y0, -f - 0.05, -W / 2 + 0.02, H + 0.5, f, wall, N.win === 4 ? F.BRICK : F.STUCCO); b.boxMM(W / 2 - 0.02, Y0, -f - 0.05, W / 2 + 0.05, H + 0.5, f, wall, N.win === 4 ? F.BRICK : F.STUCCO);
    b.boxMM(-W / 2 + 0.7, 3.5, f, W / 2 - 0.7, 4.75, f + 0.14, shade(SUB.sign, 0.28), 255);                          // fascia
  });
  local(d, p, () => {
    d.boxMM(-W / 2 + 0.65, 4.72, f, W / 2 - 0.65, 4.82, f + 0.2, shade(SUB.sign, 0.8)); d.boxMM(-W / 2 + 0.65, 3.44, f, W / 2 - 0.65, 3.52, f + 0.2, shade(SUB.sign, 0.8));
    const nm = (p.name || '').toUpperCase(), px = textPx(nm, W - 3.4, 0.78), light = bright > 180 ? SUB.sign : 0xffffff;
    text(d, nm, 0, 3.52 + (1.2 - px * 5) / 2, f + 0.17, px, light, F.EMIT, SFONT[p.sub] === undefined ? Math.floor(r * 40) % 4 : SFONT[p.sub]);
    for (const x of [-W * 0.32, 0, W * 0.32]) { d.boxMM(x - 0.02, 5.1, f, x + 0.02, 5.14, f + 0.65, 0x1c1c1e, F.METAL); d.boxMM(x - 0.16, 4.98, f + 0.5, x + 0.16, 5.12, f + 0.78, 0x1c1c1e, F.METAL); d.boxMM(x - 0.12, 4.95, f + 0.54, x + 0.12, 4.98, f + 0.74, 0xffe3b0, F.EMIT, { bottom: true }); }
    if (r > 0.25) for (const s of [-1, 1]) awning(d, s > 0 ? 1.95 : -W / 2 + 0.75, s > 0 ? W / 2 - 0.75 : -1.95, 3.44, f + 0.05, 1.25, 0.55, shade(SUB.sign, bright > 560 ? 0.75 : 1), r > 0.5);
    // hanging blade sign + something on the pavement
    const bx = W / 2 - 0.35; d.boxMM(bx - 0.03, 5.6, f, bx + 0.03, 5.66, f + 1.25, 0x1c1c1e, F.METAL); d.boxMM(bx - 0.07, 4.55, f + 0.3, bx + 0.07, 5.55, f + 1.2, shade(SUB.sign, 0.5)); 
    for (const s of [-1, 1]) d.quad(...[[bx + s * 0.08, 4.65, f + (s > 0 ? 1.1 : 0.4)], [bx + s * 0.08, 4.65, f + (s > 0 ? 0.4 : 1.1)], [bx + s * 0.08, 5.45, f + (s > 0 ? 0.4 : 1.1)], [bx + s * 0.08, 5.45, f + (s > 0 ? 1.1 : 0.4)]], light, F.EMIT);
    const s = r > 0.5 ? 1 : -1;
    d.boxMM(s * 5.4 - 0.7, Y0, f + 0.35, s * 5.4 + 0.7, 0.6, f + 0.85, 0x8a5a33, F.WOOD);
    d.boxMM(-s * 5.6 - 0.35, Y0, f + 0.3, -s * 5.6 + 0.35, 0.75, f + 1.0, 0x5a5650, F.STONE); d.sphere(-s * 5.6, 1.1, f + 0.65, 0.5, 0.5, 0.5, 8, 5, 0x3f8f3a, F.LEAF);
  });
  if (!o.low) upperFloors(city, p, W, D, H + 0.55, N, Math.min(N.floors, r > 0.75 ? 1 : 3));
  else local(b, p, () => { for (const [x0, z0, x1, z1] of [[-W / 2 - 0.05, -f, W / 2 + 0.05, -f + 0.25], [-W / 2 - 0.05, f - 0.25, W / 2 + 0.05, f + 0.05], [-W / 2 - 0.05, -f, -W / 2 + 0.2, f], [W / 2 - 0.2, -f, W / 2 + 0.05, f]]) b.boxMM(x0, H + 0.5, z0, x1, H + 1.3, z1, wall, F.STUCCO); });
}

// ---------------------------------------------------------------- banks
export function dressBank(city, p, W, D, H) {
  const b = city.B(p.cx, p.cz), d = city.D(p.cx, p.cz), f = D / 2, S = 0xe9e0cf, S2 = 0xf4eee2, T = H + 0.15;
  local(b, p, () => {
    for (const s of [-1, 1]) b.boxMM(s > 0 ? W / 2 - 0.02 : -W / 2 - 0.08, Y0, -f, s > 0 ? W / 2 + 0.08 : -W / 2 + 0.02, T, f, S, F.STONE);
    b.boxMM(-W / 2 - 0.08, Y0, -f - 0.08, W / 2 + 0.08, T, -f + 0.02, S, F.STONE);
    for (const s of [-1, 1]) { const a = s > 0 ? 2 : -W / 2, c = s > 0 ? W / 2 : -2; b.boxMM(a, Y0, f - 0.02, c, T, f + 0.08, S, F.STONE); }
    // steps, portico floor, columns, entablature, pediment
    for (let i = 0; i < 3; i++) b.boxMM(-W / 2 + 1 - i * 0.25, 0.02, f, W / 2 - 1 + i * 0.25, 0.09 + (2 - i) * 0.03, f + 2.3 + i * 0.4, S2, F.STONE);
    for (let i = 0; i < 6; i++) { const x = -W / 2 + 2.2 + i * (W - 4.4) / 5; b.boxMM(x - 0.72, Y0, f + 0.35, x + 0.72, 0.45, f + 1.8, S2, F.STONE); b.cyl(x, 0.45, f + 1.07, 0.58, H - 1.15, 14, S2, F.STUCCO, 'y', 0.5, false); b.boxMM(x - 0.7, H - 0.7, f + 0.37, x + 0.7, H - 0.35, f + 1.77, S2); b.cyl(x, H - 0.85, f + 1.07, 0.66, 0.16, 14, S2, 255, 'y', 0.66, false); }
    b.boxMM(-W / 2 + 0.6, H - 0.35, f - 0.1, W / 2 - 0.6, H + 1.25, f + 1.95, S2, F.STUCCO, { bottom: true });
    b.boxMM(-W / 2 + 0.3, H + 1.25, f - 0.1, W / 2 - 0.3, H + 1.55, f + 2.2, S2, 255, { bottom: true });
    const pw = W / 2 - 0.3, py = H + 1.55, ph = 3.1;
    b.tri([-pw, py, f + 1.8], [pw, py, f + 1.8], [0, py + ph, f + 1.8], S, F.STUCCO); // tympanum
    for (const s of [-1, 1]) { b.quad(...(s > 0 ? [[0, py + ph + 0.35, f - 0.1], [0, py + ph + 0.35, f + 2.25], [pw + 0.2, py + 0.3, f + 2.25], [pw + 0.2, py + 0.3, f - 0.1]] : [[0, py + ph + 0.35, f + 2.25], [0, py + ph + 0.35, f - 0.1], [-pw - 0.2, py + 0.3, f - 0.1], [-pw - 0.2, py + 0.3, f + 2.25]]), S2);
      const q = [[0, py + ph - 0.02, f + 2.25], [s * (pw + 0.2), py - 0.02, f + 2.25], [s * (pw + 0.2), py + 0.3, f + 2.25], [0, py + ph + 0.35, f + 2.25]]; s > 0 ? b.quad(q[0], q[1], q[2], q[3], S2) : b.quad(q[1], q[0], q[3], q[2], S2); }
    // offices above, set back behind the pediment
    b.boxMM(-W / 2 + 1, T + 0.4, -f + 0.5, W / 2 - 1, 21.6, f - 1.2, S, F.WIN + 7, { topCol: 0x6b6e73, topFlag: F.ROOF });
    b.boxMM(-W / 2 + 0.6, 21.4, -f + 0.1, W / 2 - 0.6, 22.1, f - 0.8, S2, 255, { bottom: true });
    b.boxMM(-W / 2 + 0.2, T + 0.35, -f, W / 2 - 0.2, T + 1.2, -f + 0.3, S2);
    // brass doors stand open
    for (const s of [-1, 1]) b.boxMM(s > 0 ? 2.0 : -2.12, Y0, f + 0.08, s > 0 ? 2.12 : -2.0, 3.2, f + 1.3, 0x8a6a34, F.METAL);
  });
  local(d, p, () => {
    const nm = (p.name || '').toUpperCase(), px = textPx(nm, W - 6, 0.8); text(d, nm, 0, H + 0.45 - px * 2.5, f + 1.97, px, 0x6a4c1c, 255, 2);
    d.cyl(0, H + 2.9, f + 1.8, 0.95, 0.12, 20, GOLD, F.METAL, 'z'); d.cyl(0, H + 2.9, f + 1.92, 0.75, 0.03, 20, 0xfff6e0, F.EMIT, 'z'); d.boxMM(-0.03, H + 2.9, f + 1.96, 0.03, H + 3.45, f + 1.98, 0x222222); d.boxMM(-0.03, H + 2.87, f + 1.96, 0.42, H + 2.93, f + 1.98, 0x222222);
    // tall bronze windows between the columns with a warm hall behind them
    for (const s of [-1, 1]) for (let i = 0; i < 2; i++) { const x = s * (W / 2 - 5.0 - i * 5.1); if (Math.abs(x) < 3.4) continue; d.boxMM(x - 1.15, 1.0, f + 0.06, x + 1.15, 6.4, f + 0.14, 0x4a3a22, F.METAL); for (let a = 0; a < 2; a++) for (let q = 0; q < 4; q++) fq(d, x - 1.02 + a * 1.06, 1.14 + q * 1.3, x - 0.04 + a * 1.06, 2.3 + q * 1.3, f + 0.15, q < 1 ? 0x4a3a22 : 0x6a5230, F.EMIT); d.boxMM(x - 1.35, 0.8, f + 0.05, x + 1.35, 1.0, f + 0.3, S2); d.boxMM(x - 1.35, 6.4, f + 0.05, x + 1.35, 6.7, f + 0.3, S2); }
    for (const s of [-1, 1]) { d.boxMM(s * 3.0 - 0.12, 2.6, f + 0.1, s * 3.0 + 0.12, 3.3, f + 0.4, 0xffe3b0, F.EMIT); const x = s * (W / 2 - 1.4); d.cyl(x, H + 1.5, f + 1.6, 0.05, 5.5, 6, 0xd8dce0, F.METAL); d.quad([x, H + 5.4, f + 1.6], [x + 2.2, H + 5.2, f + 1.7], [x + 2.2, H + 6.6, f + 1.7], [x, H + 6.8, f + 1.6], s > 0 ? 0x2f6fde : 0xd62828, F.CLOTH); d.quad([x + 2.2, H + 5.2, f + 1.7], [x, H + 5.4, f + 1.6], [x, H + 6.8, f + 1.6], [x + 2.2, H + 6.6, f + 1.7], s > 0 ? 0x2f6fde : 0xd62828, F.CLOTH); }
    for (let x = -W / 2 + 1.2; x < W / 2 - 1; x += 0.7) d.boxMM(x, H + 1.0, f + 1.95, x + 0.3, H + 1.25, f + 2.1, S2);
  });
  colL(city, p, -W / 2, -f, W / 2, f, 22, T + 0.3, 'building');
}
export function dressQBank(city, p, W, D, H, GREEN, YEL) {
  const b = city.B(p.cx, p.cz), d = city.D(p.cx, p.cz), f = D / 2;
  glassFront(city, p, W, D, H, { doorW: 3, wall: 0xf4f6f5, base: 0x0c5a30, frame: 0x14201a });
  local(b, p, () => {
    b.boxMM(-W / 2, H + 0.5, -f, W / 2, 18.1, f, 0x9cc4b0, F.CURTAIN + 2, { topCol: 0x6b6e73, topFlag: F.ROOF, bottom: true });
    b.boxMM(-W / 2 - 0.15, H - 1.9, f, W / 2 + 0.15, H + 0.5, f + 0.5, 0x0d1712, 255, { bottom: true });
    b.boxMM(-W / 2 - 0.16, H + 0.42, f, W / 2 + 0.16, H + 0.55, f + 0.53, GREEN, F.EMIT); b.boxMM(-W / 2 - 0.16, H - 1.95, f, W / 2 + 0.16, H - 1.84, f + 0.53, GREEN, F.EMIT, { bottom: true });
    b.boxMM(-W / 2 - 0.12, 17.9, -f - 0.12, W / 2 + 0.12, 18.7, f + 0.12, 0xf4f6f5, 255, { topCol: 0x6b6e73, topFlag: F.ROOF });
    for (const s of [-1, 1]) { b.boxMM(s > 0 ? W / 2 - 0.02 : -W / 2 - 0.08, Y0, -f, s > 0 ? W / 2 + 0.08 : -W / 2 + 0.02, H + 0.5, f, 0xf4f6f5, F.STUCCO); b.boxMM(s * W / 2 - 0.2, H + 0.5, f - 0.1, s * W / 2 + 0.2, 18.7, f + 0.3, GREEN, F.EMIT); }
  });
  local(d, p, () => {
    const nm = (p.name || '').toUpperCase(), px = textPx(nm, W - 4, 1.0); text(d, nm, 0, H - 0.68 - px * 2.5, f + 0.52, px, 0xffffff, F.EMIT);
    d.cyl(W / 2 - 1.3, H - 0.65, f + 0.5, 0.62, 0.1, 18, YEL, F.EMIT, 'z'); 
    text(d, '$', W / 2 - 1.3, H - 1.0, f + 0.62, 0.13, 0x0d1712, 255);
  });
  colL(city, p, -W / 2, -f, W / 2, f, 19, H + 0.5, 'building');
}

// ---------------------------------------------------------------- civic + services
export function buildPolice(city, p) {
  const W = p.W, D = p.D, f = D / 2, b = city.B(p.cx, p.cz), d = city.D(p.cx, p.cz), S = 0xd9d3c6, BL = 0x1c3fa8;
  local(b, p, () => {
    b.boxMM(-W / 2, Y0, -f, W / 2, 4.1, f - 1, S, F.STONE, { top: false }); b.boxMM(-W / 2, 4.1, -f, W / 2, 14.6, f - 1, 0xe9eef5, F.WIN + 2, { topCol: 0x6b6e73, topFlag: F.ROOF });
    b.boxMM(-W / 2 - 0.15, 4.0, -f - 0.15, W / 2 + 0.15, 4.5, f - 0.85, BL); b.boxMM(-W / 2 - 0.2, 14.4, -f - 0.2, W / 2 + 0.2, 15.2, f - 0.8, 0xffffff);
    b.boxMM(-7, Y0, f - 1, 7, 10.6, f, S, F.STONE, { top: true }); b.boxMM(-7.2, 10.4, f - 1.2, 7.2, 11.2, f + 0.2, 0xffffff);
    fq(b, -3.6, Y0, 3.6, 5.8, f + 0.02, 0x1c2c3c, F.GLASS);
    b.boxMM(-6, 6.0, f, 6, 6.4, f + 0.9, 0xffffff, 255, { bottom: true });
    for (const x of [-5, 5]) b.cyl(x, Y0, f + 0.55, 0.35, 5.9, 12, 0xffffff, 255);
    b.boxMM(-W / 2 + 2, 14.6, -f + 3, -W / 2 + 10, 18, -f + 10, 0xd0d6de, F.WIN + 2, { topCol: 0x6b6e73, topFlag: F.ROOF });
    for (let i = 0; i < 3; i++) b.boxMM(W / 2 - 13 + i * 4.2, Y0, f - 0.98, W / 2 - 9.6 + i * 4.2, 3.6, f - 0.94, 0x39424e, F.METAL);
  });
  local(d, p, () => {
    text(d, 'POLICE', 0, 7.6, f + 0.03, 0.36, BL, F.EMIT); text(d, 'MIAMI', 0, 6.65, f + 0.03, 0.13, 0x333a44, 255);
    for (const x of [-1.8, 0, 1.8]) d.boxMM(x - 0.05, Y0, f + 0.02, x + 0.05, 5.8, f + 0.1, 0xb8bcc2, F.METAL);
    for (const x of [-7.6, 7.6]) { d.cyl(x, 2.2, f - 0.7, 0.28, 0.5, 10, 0x3a6bff, F.EMIT); d.boxMM(x - 0.05, 2.0, f - 1, x + 0.05, 2.2, f - 0.6, 0x222222); }
    d.cyl(-W / 2 + 6, 18, -f + 6, 0.12, 11, 6, 0xc23a3a, F.METAL); d.cyl(-W / 2 + 6, 29, -f + 6, 0.2, 0.3, 6, 0xff2020, F.EMIT);
    d.cyl(10, Y0, f + 0.6, 0.06, 9, 6, 0xd8dce0, F.METAL); d.quad([10, 7.2, f + 0.6], [12.4, 7.0, f + 0.7], [12.4, 8.6, f + 0.7], [10, 8.8, f + 0.6], 0xd62828, F.CLOTH); d.quad([12.4, 7.0, f + 0.7], [10, 7.2, f + 0.6], [10, 8.8, f + 0.6], [12.4, 8.6, f + 0.7], 0xd62828, F.CLOTH);
    for (const y of [1, 1.9, 2.8]) for (let i = 0; i < 3; i++) d.boxMM(W / 2 - 13 + i * 4.2, y, f - 0.94, W / 2 - 9.6 + i * 4.2, y + 0.06, f - 0.9, 0x20262e);
  });
  colL(city, p, -W / 2, -f, W / 2, f, 18, undefined, 'building');
}
export function buildHospital(city, p) {
  const W = p.W, D = p.D, f = D / 2, b = city.B(p.cx, p.cz), d = city.D(p.cx, p.cz), wh = 0xf4f6f8, TE = 0x1a9aa0;
  local(b, p, () => {
    b.boxMM(-W / 2, Y0, -f, W / 2, 7.6, f - 6, wh, F.WIN + 5, { topCol: 0x8a8d90, topFlag: F.ROOF }); b.boxMM(-W / 2 - 0.1, 7.3, -f - 0.1, W / 2 + 0.1, 7.9, f - 5.9, TE);
    b.boxMM(-W / 2 + 3, 7.6, -f + 2, 4, 32.1, f - 9, wh, F.WIN + 2, { topCol: 0x6b6e73, topFlag: F.ROOF });
    b.boxMM(4, 7.6, -f + 4, W / 2 - 3, 25.1, f - 8, 0x9fc4cc, F.CURTAIN + 2, { topCol: 0x6b6e73, topFlag: F.ROOF });
    b.boxMM(2.4, 7.6, -f + 1, 6, 36, -f + 6, TE, F.STUCCO, { topCol: 0x6b6e73 });
    b.boxMM(-W / 2 + 2.7, 31.8, -f + 1.7, 4.3, 32.7, f - 8.7, 0xffffff);
    b.cyl(W / 4, 25.3, -2, 6.4, 0.35, 24, 0x3a3f46); 
    b.boxMM(W / 4 - 2, 25.66, -4.6, W / 4 - 1.2, 25.7, 0.6, 0xffffff); b.boxMM(W / 4 + 1.2, 25.66, -4.6, W / 4 + 2, 25.7, 0.6, 0xffffff); b.boxMM(W / 4 - 1.2, 25.66, -2.4, W / 4 + 1.2, 25.7, -1.6, 0xffffff);
    // the emergency entrance: a glass box under a wide canopy for ambulances
    b.boxMM(-8, Y0, f - 6, 8, 4.4, f - 3, 0x9fc4cc, F.GLASS); b.boxMM(-11, 4.4, f - 6.2, 11, 5.1, f + 0.8, 0xffffff, 255, { bottom: true }); b.boxMM(-11.05, 4.5, f - 6, 11.05, 5.0, f + 0.86, 0xd62828, F.EMIT, { top: false });
    for (const x of [-10, 10]) b.cyl(x, Y0, f - 0.4, 0.3, 4.3, 10, 0xffffff);
  });
  local(d, p, () => {
    text(d, 'EMERGENCY', 0, 4.58, f + 0.88, 0.07, 0xffffff, F.EMIT); down(d, -9, f - 5, 9, f, 4.38, 0xfff6e8, F.EMIT);
    const x = -W / 4 + 1, z = f - 8.95; d.boxMM(x - 3, 25, z, x + 3, 27, z + 0.3, 0xff2222, F.EMIT); d.boxMM(x - 1, 23, z, x + 1, 29, z + 0.3, 0xff2222, F.EMIT);
    text(d, 'HOSPITAL', W / 4, 20.6, f - 7.95, 0.32, 0xffffff, F.EMIT); d.boxMM(-0.04, Y0, f - 3, 0.04, 3, f - 2.95, 0xb8bcc2, F.METAL);
    for (const s of [-1, 1]) { d.boxMM(s * 14 - 1.6, Y0, f - 5, s * 14 + 1.6, 0.7, f - 3.6, 0xa9a59c, F.STONE); for (const o of [-1, 0, 1]) d.sphere(s * 14 + o, 1.0, f - 4.3, 0.6, 0.5, 0.55, 8, 5, 0x3f8f3a, F.LEAF); }
  });
  colL(city, p, -W / 2, -f, W / 2, f - 6, 33, undefined, 'building'); colL(city, p, -8, f - 6, 8, f - 3, 5, undefined, 'building'); for (const x of [-10, 10]) colL(city, p, x - 0.3, f - 0.7, x + 0.3, f - 0.1, 4.4);
}
export function buildParking(city, p) {
  const W = p.W, D = p.D, f = D / 2, b = city.B(p.cx, p.cz), d = city.D(p.cx, p.cz), C = 0xbdb8ae, n = 5;
  local(b, p, () => {
    b.boxMM(-W / 2 + 1.4, Y0, -f + 1.4, W / 2 - 1.4, n * 3.2, f - 1.4, 0x1c1e22, 255);
    for (let k = 1; k <= n; k++) { const y = Y0 + k * 3.2; b.boxMM(-W / 2, y - 0.35, -f, W / 2, y, f, C, F.STUCCO, { bottom: true, topCol: 0x55585d, topFlag: F.ASPH }); for (const [a, c, e, g] of [[-W / 2, -f, W / 2, -f + 0.2], [-W / 2, f - 0.2, W / 2, f], [-W / 2, -f, -W / 2 + 0.2, f], [W / 2 - 0.2, -f, W / 2, f]]) b.boxMM(a, y, c, e, y + 0.9, g, C, F.STUCCO); }
    for (let x = -W / 2 + 0.35; x <= W / 2; x += (W - 0.7) / 5) for (const z of [-f + 0.35, f - 0.35]) if (z < 0 || Math.abs(x) > 4.4) b.boxMM(x - 0.35, Y0, z - 0.35, x + 0.35, n * 3.2, z + 0.35, C, F.STUCCO);
    b.boxMM(-W / 2, Y0, f - 4.6, -W / 2 + 4.6, n * 3.2 + 3.4, f + 0.02, 0x2b4a9e, F.STUCCO, { topCol: 0x6b6e73 });
    for (let k = 1; k < n; k++) fq(b, -W / 2 + 0.8, k * 3.2 + 1.0, -W / 2 + 3.8, k * 3.2 + 2.6, f + 0.04, 0xffe3b0, F.EMIT);
    b.boxMM(-4, Y0, f - 1.45, 4, 3.4, f - 1.4, 0x0a0b0d, 255); b.boxMM(-4.4, 3.0, f, 4.4, 3.45, f + 0.2, 0xffd23f, F.EMIT);
    b.boxMM(W / 2 - 5, 7, f, W / 2 - 1, 11.4, f + 0.35, 0x1e6bff, F.EMIT);
  });
  local(d, p, () => {
    text(d, 'P', W / 2 - 3, 7.7, f + 0.37, 0.6, 0xffffff, F.EMIT); text(d, 'PARKING', 0, 3.62, f + 0.02, 0.13, 0x1e1e22, 255);
    // coloured screen fins, a Miami garage classic
    const pal = [0xff4f8b, 0xffbf3c, 0x2ec4b6, 0x8f5cff, 0xffffff]; let i = 0;
    for (let x = -W / 2 + 5.2; x < W / 2 - 5.6; x += 0.55, i++) { const u = Math.sin(i * 0.33) * 1.4; d.boxMM(x, 5.0 + u * 0.4, f + 0.02, x + 0.12, n * 3.2 - 0.6 + u, f + 0.55, pal[Math.floor(i / 5) % 5]); }
    for (const x of [-4.4, 4.4]) { d.boxMM(x - 0.12, Y0, f + 0.1, x + 0.12, 1.1, f + 0.34, 0xffd23f); }
  });
  colL(city, p, -W / 2 + 0.3, -f + 0.3, W / 2 - 0.3, f - 0.3, 17, undefined, 'building');
}
export function dressDealer(city, p, ow, od) {
  const W = p.W, D = p.D, k = -D / 2, b = city.B(p.cx, p.cz), d = city.D(p.cx, p.cz), bike = p.type === 'bikeshop', A = bike ? 0x29f0ff : 0xff7b3a, zf = k + od;
  local(b, p, () => {
    up(b, -W / 2, k, W / 2, D / 2, 0.195, 0xc9c5bb, F.WALK);
    // a floating white roof over a glass showroom
    b.boxMM(-ow / 2, Y0, k, ow / 2, 5.4, zf, 0x7fa6bd, F.CURTAIN + 3, { top: false }); b.boxMM(-ow / 2 - 0.05, Y0, k - 0.05, ow / 2 + 0.05, 5.4, k + 2.5, 0x2a2d33, F.STUCCO);
    b.boxMM(-ow / 2 - 2, 5.4, k - 0.4, ow / 2 + 2, 6.3, zf + 3, 0xf6f4ef, 255, { bottom: true, topCol: 0x8a8d90, topFlag: F.ROOF });
    b.boxMM(-ow / 2 - 2.03, 5.5, k, ow / 2 + 2.03, 5.62, zf + 3.04, A, F.EMIT, { top: false });
    for (const x of [-ow / 2 - 1.4, ow / 2 + 1.4]) b.cyl(x, Y0, zf + 2.4, 0.16, 5.3, 10, 0xe6e6e6, F.METAL);
    b.boxMM(-4.6, 6.3, zf + 1.6, 4.6, 8.2, zf + 1.9, 0x14161a, 255);
  });
  local(d, p, () => {
    const nm = (p.name || (bike ? 'BIKES' : 'AUTOS')).toUpperCase(), px = textPx(nm, 8.6, 1.1); text(d, nm, 0, 7.25 - px * 2.5, zf + 1.92, px, A, F.EMIT);
    down(d, -ow / 2, zf + 0.3, ow / 2, zf + 2.6, 5.38, 0xfff6e8, F.EMIT);
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const z = D / 2 - 1 - i * 2.2, x = s * (W / 2 - 0.4), c = [0xff2fa0, 0xffd23f, 0x29f0ff][i % 3]; d.tri([x, 6.7, z], [x, 6.7, z - 1.4], [x, 5.8, z - 0.7], c, F.CLOTH); d.tri([x, 6.7, z - 1.4], [x, 6.7, z], [x, 5.8, z - 0.7], c, F.CLOTH); }
  });
}
export function buildSpray(city, p) {
  const W = p.W, D = p.D, f = D / 2, b = city.B(p.cx, p.cz), d = city.D(p.cx, p.cz), pal = [0xff2fa0, 0x29f0ff, 0xffe14d, 0x3dff8b, 0xb05cff];
  local(b, p, () => {
    b.boxMM(-W / 2, Y0, -f, W / 2, 6.9, f, 0x8a3f30, F.BRICK, { topCol: 0x6b6e73, topFlag: F.ROOF });
    b.boxMM(-W / 2 - 0.15, 6.7, -f - 0.15, W / 2 + 0.15, 7.3, f + 0.15, 0x2a2d33); b.boxMM(-4.8, Y0, f - 0.02, 4.8, 4.9, f + 0.12, 0x2a2d33); b.boxMM(-4.4, Y0, f + 0.1, 4.4, 4.5, f + 0.14, 0x15161a);
    b.boxMM(-W / 2 + 0.6, 5.1, f, W / 2 - 0.6, 6.5, f + 0.2, 0x14161a);
  });
  local(d, p, () => {
    for (let y = 0.4; y < 4.4; y += 0.28) d.boxMM(-4.4, y, f + 0.14, 4.4, y + 0.05, f + 0.17, 0x3a3f46, F.METAL);
    const nm = 'SPRAY', px = 0.22; for (let i = 0; i < 5; i++) text(d, nm[i], -2.1 + i * 1.05, 5.25 + (i % 2) * 0.08, f + 0.22, px, pal[i], F.EMIT);
    for (let i = 0; i < 9; i++) { const r = h01(p.id + i), x = (i % 2 ? 1 : -1) * (5.3 + r * 2.1), y = 0.9 + h01(p.id + 'y' + i) * 3.4; d.cyl(x, y, f + 0.02 + i * 0.004, 0.35 + r * 0.6, 0.02, 12, pal[i % 5], 255, 'z'); for (let q = 0; q < 2; q++) d.boxMM(x + q * 0.2 - 0.15, y - 0.8 - r, f + 0.02, x + q * 0.2 - 0.09, y, f + 0.04, pal[i % 5]); }
    for (const x of [-6.6, 6.6]) for (let q = 0; q < 3; q++) d.cyl(x + q * 0.35 - 0.35, Y0, f + 0.6 + (q % 2) * 0.3, 0.15, 0.5, 8, pal[(q + (x > 0 ? 2 : 0)) % 5], F.METAL);
  });
  colL(city, p, -W / 2, -f, W / 2, f, 8, undefined, 'building');
}
export function buildClub(city, p) {
  const W = p.W, D = p.D, f = D / 2, b = city.B(p.cx, p.cz), d = city.D(p.cx, p.cz), pal = [0xff2fa0, 0xb05cff, 0x29f0ff];
  local(b, p, () => {
    b.boxMM(-W / 2, Y0, -f, W / 2, 11, f, 0x1a1622, F.STUCCO, { topCol: 0x3a3a40, topFlag: F.ROOF });
    b.boxMM(-W / 2 + 3, 11, -f + 3, W / 2 - 3, 14.5, f - 3, 0x241c30, F.CURTAIN + 1, { topCol: 0x3a3a40 });
    for (let i = 0; i <= 12; i++) { const x = -W / 2 + 0.3 + i * (W - 0.6) / 12; if (Math.abs(x) > 3) b.boxMM(x - 0.22, Y0, f, x + 0.22, 11.6 - Math.abs(i - 6) * 0.35, f + 0.55, 0x2a2436); }
    b.boxMM(-3.4, Y0, f - 0.02, 3.4, 4.6, f + 0.1, 0x0a0810); b.boxMM(-4.2, 4.4, f, 4.2, 5.0, f + 2.6, 0x14101c, 255, { bottom: true }); b.boxMM(-4.25, 4.5, f, 4.25, 4.62, f + 2.65, pal[0], F.EMIT, { top: false });
  });
  local(d, p, () => {
    for (let i = 0; i < 12; i++) { const x = -W / 2 + 0.3 + (i + 0.5) * (W - 0.6) / 12; if (Math.abs(x) > 3.2) d.boxMM(x - 0.05, 0.5, f, x + 0.05, 10.6 - Math.abs(i - 5.5) * 0.35, f + 0.08, pal[i % 3], F.EMIT); }
    const nm = (p.name || 'CLUB').toUpperCase(), px = textPx(nm, W * 0.62, 1.7); d.boxMM(-W * 0.34, 6.2, f + 0.3, W * 0.34, 8.6, f + 0.75, 0x0c0912); text(d, nm, 0, 7.4 - px * 2.5, f + 0.77, px, pal[0], F.EMIT);
    down(d, -3.8, f + 0.2, 3.8, f + 2.4, 4.38, 0xffd0ee, F.EMIT); d.boxMM(-1.5, 0.15, f, 1.5, 0.18, f + 3.4, 0x6a0f3a, F.CARPET);
    for (const s of [-1, 1]) for (const z of [0.6, 1.9, 3.2]) { d.cyl(s * 1.8, Y0, f + z, 0.05, 0.95, 8, GOLD, F.METAL); if (z < 3) d.boxMM(s * 1.8 - 0.03, 0.85, f + z, s * 1.8 + 0.03, 0.92, f + z + 1.3, 0x9a0f42, F.CLOTH); }
    fq(d, -1.5, Y0, 1.5, 3.2, f + 0.12, 0x5a1a4a, F.EMIT);
  });
  colL(city, p, -W / 2, -f, W / 2, f, 14.5, undefined, 'building');
}
export function buildHotelMark(city, p) {
  const W = p.W, D = p.D, f = D / 2, b = city.B(p.cx, p.cz), d = city.D(p.cx, p.cz), P = 0xffa3c4, white = 0xfff6f0;
  local(b, p, () => {
    b.boxMM(-W / 2, Y0, -f, W / 2, 4.1, f, white, F.STONE); fq(b, -W / 2 + 1, 0.4, W / 2 - 1, 3.9, f + 0.03, 0x33485a, F.GLASS);
    b.boxMM(-W / 2 + 0.6, 4.1, -f + 0.6, W / 2 - 0.6, 46.1, f - 0.6, P, F.WIN + 5, { topCol: 0x6b6e73, topFlag: F.ROOF });
    for (let y = 7.6; y < 45; y += 3.5) { b.boxMM(-W / 2 + 0.2, y - 0.05, f - 0.6, W / 2 - 0.2, y + 0.18, f + 0.7, white, 255, { bottom: true }); b.boxMM(-W / 2 + 0.2, y - 0.05, -f - 0.4, W / 2 - 0.2, y + 0.18, -f + 0.6, white, 255, { bottom: true }); }
    b.boxMM(-2.4, 4.1, f - 0.6, 2.4, 52, f + 1.6, white, F.STUCCO); b.boxMM(-1.6, 52, f - 0.3, 1.6, 55, f + 1.2, white, F.STUCCO); b.boxMM(-0.15, 55, f + 0.3, 0.15, 62, f + 0.6, 0xd8dce0, F.METAL);
    for (const s of [-1, 1]) b.boxMM(s * 2.42 - 0.08, 8, f + 0.2, s * 2.42 + 0.08, 50, f + 1.2, 0xff2fa0, F.EMIT);
    b.boxMM(-W / 2 + 0.4, 45.8, -f + 0.4, W / 2 - 0.4, 46.8, f - 0.4, white); b.boxMM(-W / 2 + 0.35, 45.4, -f + 0.35, W / 2 - 0.35, 45.7, f - 0.35, 0xff2fa0, F.EMIT, { top: false });
    b.boxMM(-7, 4.1, f, 7, 4.6, f + 4, white, 255, { bottom: true }); b.boxMM(-7.04, 4.2, f, 7.04, 4.35, f + 4.04, 0xffd27a, F.EMIT, { top: false }); for (const x of [-6.4, 6.4]) b.cyl(x, Y0, f + 3.4, 0.28, 4, 12, white);
  });
  local(d, p, () => { const nm = 'HOTEL'; for (let i = 0; i < 5; i++) text(d, nm[i], 0, 44 - i * 4.2, f + 1.63, 0.62, 0xff2fa0, F.EMIT); for (let y = 7.6; y < 45; y += 3.5) d.boxMM(-W / 2 + 0.2, y + 0.18, f + 0.62, W / 2 - 0.2, y + 1.1, f + 0.66, 0x9fc4d8, F.GLASS); down(d, -6.6, f + 0.4, 6.6, f + 3.6, 4.08, 0xfff0d8, F.EMIT); });
  colL(city, p, -W / 2, -f, W / 2, f, 52, undefined, 'building');
}
export function buildCafeMark(city, p) {
  const W = p.W, D = p.D, f = D / 2, N = neighbour(city, p), b = city.B(p.cx, p.cz), d = city.D(p.cx, p.cz);
  local(b, p, () => { b.boxMM(-W / 2, Y0, -f, W / 2, 5, f, 0xfff0c9, F.STUCCO); fq(b, -W / 2 + 0.8, 0.9, -1.2, 3.2, f + 0.03, 0x4a3a24, F.EMIT); fq(b, 1.2, 0.9, W / 2 - 0.8, 3.2, f + 0.03, 0x4a3a24, F.EMIT); fq(b, -0.9, Y0, 0.9, 2.9, f + 0.03, 0x1f5a3a); });
  local(d, p, () => {
    awning(d, -W / 2, W / 2, 3.6, f, 2.3, 0.7, 0x1f9d55); d.boxMM(-W / 2 + 0.8, 3.9, f, W / 2 - 0.8, 4.8, f + 0.18, 0x14301f); const nm = (p.name || 'CAFE').toUpperCase(), px = textPx(nm, W - 3, 0.6); text(d, nm, 0, 4.35 - px * 2.5, f + 0.2, px, 0xffe0a0, F.EMIT);
    for (const x of [-4, 0, 4]) { d.cyl(x, Y0, f + 4, 0.05, 0.72, 6, 0x333333, F.METAL); d.cyl(x, 0.85, f + 4, 0.45, 0.05, 12, 0xffffff); for (const s of [-1, 1]) { d.boxMM(x + s * 0.8 - 0.22, Y0, f + 3.8, x + s * 0.8 + 0.22, 0.6, f + 4.2, 0x8a5a33, F.WOOD); d.boxMM(x + s * 1.0 - 0.03, 0.6, f + 3.8, x + s * 1.0 + 0.03, 1.1, f + 4.2, 0x8a5a33, F.WOOD); } d.cyl(x, 0.9, f + 4, 0.03, 1.6, 6, 0xdddddd, F.METAL); d.cyl(x, 2.3, f + 4, 1.4, 0.45, 10, [0x1f9d55, 0xffffff, 0xff7b3a][(x + 4) / 4], F.CLOTH, 'y', 0.05); }
  });
  colL(city, p, -W / 2, -f, W / 2, f, 5.1, undefined, 'building');
  for (const x of [-4, 0, 4]) colL(city, p, x - 0.4, f + 3.6, x + 0.4, f + 4.4, 0.9);
  upperFloors(city, p, W, D, 5.05, N, Math.min(2, N.floors));
}
export function buildChop(city, p) {
  const W = p.W, D = p.D, f = D / 2, b = city.B(p.cx, p.cz), d = city.D(p.cx, p.cz);
  local(b, p, () => { b.boxMM(-W / 2, Y0, -f, W / 2, 7, f, 0x6a6f74, F.STUCCO, { topCol: 0x55585d, topFlag: F.ROOF }); b.boxMM(-W / 2 - 0.2, 6.8, -f - 0.2, W / 2 + 0.2, 7.4, f + 0.2, 0x3a3d42); b.boxMM(-4.3, Y0, f, 4.3, 4.8, f + 0.08, 0x2a2a2a); b.boxMM(-6, 5.2, f, 6, 6.5, f + 0.2, 0x17181b); });
  local(d, p, () => { for (let y = 0.4; y < 4.6; y += 0.3) d.boxMM(-4, y, f + 0.08, 4, y + 0.05, f + 0.12, 0x4a4f55, F.METAL); text(d, 'CHOP SHOP', 0, 5.45, f + 0.22, 0.16, 0xff3b2f, F.EMIT);
    for (let x = -W / 2 + 0.6; x < W / 2; x += 0.9) if (Math.abs(x) > 4.4) d.boxMM(x - 0.05, 0.4, f, x + 0.05, 6.7, f + 0.07, 0x5a5f64, F.METAL); for (const x of [-7.6, 7.6]) for (let q = 0; q < 4; q++) d.cyl(x + (q % 2) * 0.2, 0.15 + q * 0.24, f + 0.9, 0.36, 0.22, 12, 0x141414, F.RUBBER); d.boxMM(6, Y0, f + 0.4, 9, 1.4, f + 1.8, 0x7a4a2a, F.METAL); });
  colL(city, p, -W / 2, -f, W / 2, f, 7.4, undefined, 'building');
}

// ================================================================= THE FLAMINGO
const PINK = 0xffb3c7, ROSE = 0xe07a9c, CREAM = 0xfff1ea, PLUM = 0x3a1230;
// a neon flamingo out of glowing tube segments (x to the right, y up, feet at 0,0, about 9 units tall)
function flamingo(b, x, y, z, s, col = 0xff3f9a, t = 0.13) {
  const T = (pts, c, w = t) => { for (let i = 0; i < pts.length - 1; i++) { const [ax, ay] = pts[i], [bx, by] = pts[i + 1], dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy) || 1, nx = -dy / l * w, ny = dx / l * w; const P = (u, v) => [x + u * s, y + v * s, z]; b.quad(P(ax - nx, ay - ny), P(bx - nx, by - ny), P(bx + nx, by + ny), P(ax + nx, ay + ny), c, F.EMIT); } };
  const arc = (cx, cy, rx, ry, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]; });
  T(arc(0, 4.6, 1.9, 1.15, 0.35, Math.PI * 2 - 0.1, 18), col);                              // body
  T([[1.75, 5.0], [2.2, 5.9], [1.9, 6.8], [1.35, 7.4], [1.3, 8.2], [1.8, 8.8], [2.5, 8.75], [2.85, 8.3]], col); // neck + head
  T([[2.85, 8.3], [3.05, 7.75], [2.75, 7.5]], 0xffffff);                                     // beak
  T(arc(-0.3, 4.6, 1.2, 0.6, 2.6, 5.6, 9), 0xff9ac8); T([[-1.8, 4.9], [-2.7, 4.4], [-1.7, 4.2]], 0xff9ac8);
  T([[0.2, 3.5], [0.2, 0.1], [0.8, 0]], 0xff8a5a, t * 0.8); T([[-0.3, 3.5], [-0.9, 2.2], [0.15, 1.9]], 0xff8a5a, t * 0.8);
}
function statue(d, x, z, h, yaw) { // a flamingo sculpture on a plinth
  d.push(new THREE.Matrix4().makeTranslation(x, 0, z).multiply(new THREE.Matrix4().makeRotationY(yaw)));
  d.cyl(0, Y0, 0, 0.55, 0.55, 14, CREAM, F.STONE); const k = h / 2.4, y = 0.7;
  d.cyl(0.05, y, 0, 0.03 * k, 1.05 * k, 6, ROSE); d.sphere(0, y + 1.25 * k, 0, 0.5 * k, 0.3 * k, 0.28 * k, 12, 8, 0xff86ae); d.sphere(-0.45 * k, y + 1.3 * k, 0, 0.25 * k, 0.14 * k, 0.14 * k, 8, 6, 0xff9fc0);
  let P = [0.4, 1.35]; for (const Q of [[0.62, 1.62], [0.55, 1.9], [0.42, 2.1], [0.52, 2.32], [0.72, 2.32]]) { const dx = Q[0] - P[0], dy = Q[1] - P[1], L = Math.hypot(dx, dy); d.push(new THREE.Matrix4().makeTranslation(P[0] * k, y + P[1] * k, 0).multiply(new THREE.Matrix4().makeRotationZ(-Math.atan2(dx, dy)))); d.cyl(0, 0, 0, 0.055 * k, L * k * 1.1, 7, 0xff86ae); d.pop(); P = Q; }
  d.sphere(0.74 * k, y + 2.32 * k, 0, 0.11 * k, 0.09 * k, 0.08 * k, 8, 6, 0xff86ae); d.taper(0.88 * k, y + 2.12 * k, 0, 0.04 * k, 0.04 * k, 0.2 * k, 0.09 * k, 0.06 * k, 0x222222);
  d.pop();
}
// curved velvet booth: seat + padded back around a table, opening towards a0 + PI
function booth(d, x, z, r, a0, col = 0x8a1f4e) {
  const n = 9, P = (a, rr) => [x + Math.cos(a) * rr, z + Math.sin(a) * rr], span = 4.0;
  for (let i = 0; i < n; i++) {
    const a = a0 - span / 2 + span * (i + 1) / n, e = a0 - span / 2 + span * i / n, [ax, az] = P(a, r), [bx, bz] = P(e, r), [cx, cz] = P(e, r - 0.62), [dx, dz] = P(a, r - 0.62), [ox, oz] = P(a, r + 0.22), [qx, qz] = P(e, r + 0.22);
    const V = (u, y) => [u[0], y, u[1]], A = [ax, az], B = [bx, bz], C = [cx, cz], E = [dx, dz], O = [ox, oz], Q = [qx, qz];
    d.quad(V(E, 0.62), V(A, 0.62), V(B, 0.62), V(C, 0.62), col, F.CLOTH); d.quad(V(C, Y0), V(E, Y0), V(E, 0.62), V(C, 0.62), shade(col, 0.6), F.CLOTH);
    d.quad(V(B, 0.62), V(A, 0.62), V(A, 1.45), V(B, 1.45), i % 2 ? col : shade(col, 1.12), F.CLOTH); d.quad(V(A, 1.45), V(O, 1.5), V(Q, 1.5), V(B, 1.45), GOLD, F.METAL); d.quad(V(O, Y0), V(Q, Y0), V(Q, 1.5), V(O, 1.5), shade(col, 0.5), F.CLOTH);
  }
  cocktail(d, x, z, 0.62);
}
function cocktail(d, x, z, h = 0.95) { d.cyl(x, Y0, z, 0.3, 0.05, 14, GOLD, F.METAL); d.cyl(x, Y0, z, 0.05, h, 8, GOLD, F.METAL); d.cyl(x, Y0 + h, z, 0.5, 0.05, 18, 0x1a1018, F.GLASS); d.cyl(x, Y0 + h + 0.05, z, 0.07, 0.12, 8, 0xffb060, F.EMIT, 'y', 0.05); }
function potPalm(d, x, z, h = 2.6) { d.cyl(x, Y0, z, 0.42, 0.65, 12, CREAM, F.STONE, 'y', 0.5); d.cyl(x, 0.7, z, 0.07, h * 0.45, 6, 0x7a6248); for (let i = 0; i < 9; i++) { const a = i * 0.7, y = 0.7 + h * 0.45, L = 0.9 + (i % 3) * 0.2, c = Math.cos(a), s = Math.sin(a), g = i % 2 ? 0x3a8a3c : 0x4a9a44; const m = [x + c * L * 0.55, y + 0.55, z + s * L * 0.55], t = [x + c * L, y + 0.05, z + s * L], l = [m[0] - s * 0.16, m[1] - 0.06, m[2] + c * 0.16], r = [m[0] + s * 0.16, m[1] - 0.06, m[2] - c * 0.16], o = [x, y, z]; for (const q of [[o, l, m], [o, m, r], [m, l, t], [m, t, r]]) { d.tri(q[0], q[1], q[2], g, F.LEAF); d.tri(q[0], q[2], q[1], g, F.LEAF); } } }
function chandelier(d, x, y, z, r = 1.3) {
  d.cyl(x, y + 0.6, z, 0.03, 1.4, 6, GOLD, F.METAL);
  for (const [k, rr, yy] of [[0, r, 0], [1, r * 0.72, 0.34], [2, r * 0.42, 0.66]]) { const n = 18 - k * 4; d.cyl(x, y + yy, z, rr, 0.05, 20, GOLD, F.METAL, 'y', rr, false); for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, px = x + Math.cos(a) * rr, pz = z + Math.sin(a) * rr; d.boxMM(px - 0.045, y + yy - 0.34, pz - 0.045, px + 0.045, y + yy, pz + 0.045, i % 2 ? 0xfff0d8 : 0xffd9ec, F.EMIT, { bottom: true }); } }
}

export function buildCasinoExterior(city, p) {
  const W = p.W, D = p.D, H = 24, LD = 12, L = -W / 2, R = W / 2, front = D / 2, back = -D / 2, lz0 = front - LD;
  const b = city.B(p.cx, p.cz), d = city.D(p.cx, p.cz), gl = city.extra ? city.Gl(p.cx, p.cz) : null, P = (x, z) => poiToWorld(p, x, z);
  const all = (fn) => { for (const q of gl ? [b, d, gl] : [b, d]) q.push(mat(p.cx, p.cz, p.yaw)); fn(); for (const q of gl ? [b, d, gl] : [b, d]) q.pop(); };
  all(() => {
    // ---- the shell. The podium's walls are one-sided (seen from the street only), so the rooms inside stay clear
    const Wq = (x0, z0, x1, z1, y0, y1, c, fl) => b.quad([x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y1, z0], c, fl);
    Wq(R, back, L, back, Y0, 9.4, PINK, F.STUCCO); Wq(L, back, L, front, Y0, 9.4, PINK, F.STUCCO); Wq(R, front, R, back, Y0, 9.4, PINK, F.STUCCO);
    for (const s of [-1, 1]) for (let z = back + 2.4; z < front - 3; z += 4.2) { b.boxMM(s > 0 ? R : R * -1 - 0.35, Y0, z - 0.3, s > 0 ? R + 0.35 : L, 9.4, z + 0.3, CREAM, F.STUCCO); d.boxMM(s > 0 ? R + 0.02 : L - 0.08, 2, z + 1.2, s > 0 ? R + 0.08 : L - 0.02, 7.4, z + 2.7, 0x5a2238, F.EMIT); }
    b.boxMM(L - 0.5, 9.2, back - 0.5, R + 0.5, 10.1, front + 0.6, CREAM, 255, { bottom: true, topCol: 0x8a8577, topFlag: F.ROOF }); // podium cornice
    b.boxMM(L - 0.54, 9.45, back - 0.54, R + 0.54, 9.6, front + 0.64, 0xff2fa0, F.EMIT, { top: false });
    // the hotel wings, stepped back twice, and the tower in the middle
    b.boxMM(L + 2.5, 10.1, back + 1.5, R - 2.5, 21.6, front - 4, PINK, F.WIN + 1, { topCol: 0x8a8577, topFlag: F.ROOF });
    b.boxMM(L + 2.1, 21.4, back + 1.1, R - 2.1, 22.2, front - 3.6, CREAM, 255, { bottom: true, topCol: 0x8a8577, topFlag: F.ROOF });
    b.boxMM(L + 9, 22.2, back + 4, R - 9, 28.6, front - 7, PINK, F.WIN + 1, { topCol: 0x8a8577, topFlag: F.ROOF }); b.boxMM(L + 8.7, 28.4, back + 3.7, R - 8.7, 29.2, front - 6.7, CREAM, 255, { bottom: true }); b.boxMM(L + 8.66, 28.1, back + 3.66, R - 8.66, 28.3, front - 6.66, 0x29f0ff, F.EMIT, { top: false });
    for (let y = 14.7; y < 21; y += 3.5) for (const s of [-1, 1]) b.boxMM(s > 0 ? 8 : L + 2.2, y - 0.1, front - 4, s > 0 ? R - 2.2 : -8, y + 0.12, front - 3, CREAM, 255, { bottom: true }); // eyebrows
    const tz1 = front - 0.4, tz0 = front - 13;
    b.boxMM(-7.5, 10.1, tz0, 7.5, 40, tz1, CREAM, F.STUCCO); b.boxMM(-5.6, 40, tz0 + 1.6, 5.6, 44, tz1 - 1.6, CREAM, F.STUCCO); b.boxMM(-3.4, 44, tz0 + 3.4, 3.4, 47.5, tz1 - 3.4, PINK, F.STUCCO); b.cyl(0, 47.5, front - 6.7, 0.25, 9, 8, GOLD, F.METAL, 'y', 0.05);
    for (const [w, y, z0, z1] of [[7.5, 39.6, tz0, tz1], [5.6, 43.6, tz0 + 1.6, tz1 - 1.6], [3.4, 47.1, tz0 + 3.4, tz1 - 3.4]]) b.boxMM(-w - 0.08, y, z0 - 0.08, w + 0.08, y + 0.22, z1 + 0.08, 0xff2fa0, F.EMIT, { top: false });
    for (const s of [-1, 1]) { for (const x of [5.2, 6.1, 7.0]) b.boxMM(s * x - 0.16, 10.1, tz1, s * x + 0.16, 41.5 + (x - 6) * -1.2, tz1 + 0.5, s * x > 0 ? ROSE : ROSE); b.boxMM(s * 4.55 - 0.07, 11, tz1, s * 4.55 + 0.07, 39, tz1 + 0.12, 0x29f0ff, F.EMIT); b.boxMM(s > 0 ? 7.5 : -7.62, 12, tz1 - 6.5, s > 0 ? 7.62 : -7.5, 38, tz1 - 6.2, 0xff2fa0, F.EMIT); }
    b.boxMM(-4.3, 13, tz1, 4.3, 38.4, tz1 + 0.05, 0x2a1030, 255);
    flamingo(b, -0.35, 15.4, tz1 + 0.14, 2.35);
    // rounded corners on the podium
    for (const s of [-1, 1]) b.cyl(s * (R - 0.2), Y0, front - 0.2, 1.5, 9.3, 16, CREAM, F.STUCCO, 'y', 1.5, false);
    // ---- grand front: tall windows between fluted columns, a floating marquee, the carpet
    for (const s of [-1, 1]) {
      const a = s > 0 ? 3 : L + 1.2, c = s > 0 ? R - 1.2 : -3;
      if (gl) { gl.quad([a, 0.5, front - 0.12], [c, 0.5, front - 0.12], [c, 8, front - 0.12], [a, 8, front - 0.12], 0xffd9e6); } else fq(b, a, 0.5, c, 8, front - 0.1, 0x5a2c44, F.GLASS);
      b.boxMM(a, Y0, front - 0.3, c, 0.5, front + 0.05, PLUM, F.STONE); b.boxMM(a, 8, front - 0.4, c, 9.3, front, PINK, F.STUCCO, { bottom: true });
      for (let x = a; x <= c + 0.01; x += (c - a) / 10) d.boxMM(x - 0.05, 0.5, front - 0.18, x + 0.05, 8, front - 0.04, GOLD, F.METAL);
      d.boxMM(a, 4.4, front - 0.18, c, 4.55, front - 0.04, GOLD, F.METAL);
    }
    b.boxMM(-3, 4.6, front - 0.4, 3, 9.3, front, PINK, F.STUCCO, { bottom: true }); fq(b, -2.6, 4.75, 2.6, 7.9, front + 0.03, 0x7a3c5a, F.GLASS);
    for (let i = 0; i < 8; i++) { const x = L + 3 + i * (W - 6) / 7; b.cyl(x, Y0, front + 0.5, 0.62, 0.35, 16, CREAM, F.STONE); b.cyl(x, 0.45, front + 0.5, 0.46, 8.4, 14, CREAM, F.STUCCO, 'y', 0.42, false); b.cyl(x, 8.6, front + 0.5, 0.6, 0.6, 16, GOLD, F.METAL, 'y', 0.75); }
    // marquee: a rounded canopy with bulbs along its lip
    const mz = front + 4.6, my = 6.3; b.boxMM(-13, my, front, 13, my + 0.9, mz - 1.6, CREAM, 255, { bottom: true });
    for (let i = 0; i < 10; i++) { const a0 = Math.PI * i / 10, a1 = Math.PI * (i + 1) / 10, q = (a) => [Math.cos(a) * 13, mz - 1.6 + Math.sin(a) * 1.6]; const [ax, az] = q(a0), [bx, bz] = q(a1); b.quad([bx, my, bz], [ax, my, az], [ax, my + 0.9, az], [bx, my + 0.9, bz], CREAM); b.tri([0, my + 0.9, mz - 1.6], [bx, my + 0.9, bz], [ax, my + 0.9, az], CREAM); b.tri([0, my, mz - 1.6], [ax, my, az], [bx, my, bz], 0xf0d8c8); const n = (h) => b.quad([bx * 1.003, my + h, bz + 0.03], [ax * 1.003, my + h, az + 0.03], [ax * 1.003, my + h + 0.1, az + 0.03], [bx * 1.003, my + h + 0.1, bz + 0.03], 0xff2fa0, F.EMIT); n(0.08); n(0.72); }
    for (let i = 0; i < 40; i++) { const a = Math.PI * (i + 0.5) / 40, x = Math.cos(a) * 12.4, z = mz - 1.6 + Math.sin(a) * 1.3; d.boxMM(x - 0.09, my - 0.1, z - 0.09, x + 0.09, my, z + 0.09, 0xffe0a0, F.EMIT, { bottom: true }); }
    for (let x = -11; x <= 11; x += 2.2) for (let z = front + 0.8; z < mz - 1.8; z += 1.1) d.boxMM(x - 0.08, my - 0.06, z - 0.08, x + 0.08, my, z + 0.08, 0xffe0a0, F.EMIT, { bottom: true });
    up(b, -2.2, front, 2.2, front + 9, Y0 + 0.03, 0xa01238, F.CARPET); for (const s of [-1, 1]) { up(d, s * 2.2 - 0.12, front, s * 2.2 + 0.12, front + 9, Y0 + 0.035, GOLD, F.METAL); for (let z = front + 0.8; z < front + 9; z += 2.7) d.cyl(s * 2.55, Y0, z, 0.06, 0.95, 8, GOLD, F.METAL); d.boxMM(s * 2.55 - 0.03, 0.88, front + 0.8, s * 2.55 + 0.03, 0.96, front + 8.9, 0x9a0f42, F.CLOTH); }
    // round pools with flamingos either side
    for (const s of [-1, 1]) { const x = s * 9.4, z = front + 7; b.cyl(x, Y0, z, 2.6, 0.5, 24, CREAM, F.STONE); b.cyl(x, 0.5, z, 2.25, 0.17, 24, 0x35c6dc, F.EMIT); statue(d, x, z, 3.4, s > 0 ? Math.PI : 0); for (let i = 0; i < 8; i++) { const a = i * 0.785; d.cyl(x + Math.cos(a) * 1.7, 0.6, z + Math.sin(a) * 1.7, 0.04, 0.7, 5, 0xdff6ff, F.EMIT, 'y', 0.01); } }
    for (const x of [-21, -14.5, 14.5]) potPalm(d, x, front + 1.9, 3.4);
    // ---- lobby: dark polished marble, a brass ceiling, reception, art
    up(b, L + 0.3, lz0, R - 0.3, front - 0.3, Y0 + 0.02, 0x3a2430, F.STONE); for (let i = 0; i < 6; i++) { const r = 5.4 - i * 0.9; d.cyl(0, Y0 + 0.02, (lz0 + front) / 2, r, 0.01 + i * 0.002, 32, i % 2 ? 0x3a2430 : i === 4 ? GOLD : 0xe8d8d0, i === 4 ? F.METAL : F.STONE); }
    b.boxMM(L + 0.3, 8.15, lz0, R - 0.3, 8.45, front - 0.2, 0x4a2438, 255, { bottom: true, top: false });
    for (const [x0, x1] of [[L + 0.3, -6], [6, R - 0.3]]) { b.boxMM(x0, Y0, lz0 - 0.4, x1, 8.15, lz0, 0x5a2a42, F.STUCCO); for (let x = x0 + 1; x < x1 - 0.5; x += 2.1) d.boxMM(x - 0.06, 0.4, lz0, x + 0.06, 7.6, lz0 + 0.06, GOLD, F.METAL); d.boxMM(x0, 7.7, lz0, x1, 7.85, lz0 + 0.12, 0xff7ab8, F.EMIT); }
    b.boxMM(-6, 5.2, lz0 - 0.4, 6, 8.15, lz0, 0x5a2a42, F.STUCCO, { bottom: true });
    for (const s of [-1, 1]) { b.boxMM(s > 0 ? R - 0.3 : L, Y0, lz0, s > 0 ? R : L + 0.3, 8.15, front, 0x5a2a42, F.STUCCO); d.boxMM(s > 0 ? R - 0.42 : L + 0.3, 7.7, lz0, s > 0 ? R - 0.3 : L + 0.42, 7.85, front - 0.4, 0xff7ab8, F.EMIT); b.cyl(s * 6.2, Y0, lz0 - 0.2, 0.55, 5.1, 14, GOLD, F.METAL, 'y', 0.5, false); b.cyl(s * 8, Y0, front - 5.5, 0.55, 8, 14, 0xe8c8d0, F.STONE, 'y', 0.5, false); b.cyl(s * 8, Y0, front - 5.5, 0.75, 0.4, 14, GOLD, F.METAL); b.cyl(s * 8, 7.6, front - 5.5, 0.5, 0.55, 14, GOLD, F.METAL, 'y', 0.8); }
    for (let i = 0; i < 12; i++) { const a0 = Math.PI * i / 12, a1 = Math.PI * (i + 1) / 12; b.quad([Math.cos(a1) * 6, 5.2 + Math.sin(a1) * 1.5 - 1.5, lz0 + 0.02], [Math.cos(a0) * 6, 5.2 + Math.sin(a0) * 1.5 - 1.5, lz0 + 0.02], [Math.cos(a0) * 6.3, 5.5 + Math.sin(a0) * 1.5 - 1.5, lz0 + 0.02], [Math.cos(a1) * 6.3, 5.5 + Math.sin(a1) * 1.5 - 1.5, lz0 + 0.02], 0xff2fa0, F.EMIT); }
    text(d, 'THE SHOWROOM', 0, 6.0, lz0 + 0.03, 0.13, 0xffd27a, F.EMIT);
    b.boxMM(L + 3, Y0, lz0 + 2.4, L + 11, 1.15, lz0 + 3.3, PLUM, F.STONE); b.boxMM(L + 2.9, 1.15, lz0 + 2.3, L + 11.1, 1.24, lz0 + 3.4, GOLD, F.METAL); d.boxMM(L + 3, 0.95, lz0 + 3.3, L + 11, 1.02, lz0 + 3.34, 0xff7ab8, F.EMIT);
    for (const x of [L + 5, L + 9]) { d.boxMM(x - 0.3, 1.24, lz0 + 2.6, x + 0.3, 1.65, lz0 + 2.64, 0x111111); d.boxMM(x - 0.27, 1.27, lz0 + 2.58, x + 0.27, 1.62, lz0 + 2.6, 0x6ab4ff, F.EMIT); }
    flamingo(d, L + 7, 2.2, lz0 + 0.1, 0.5, 0xff3f9a, 0.12);
    statue(d, 3.8, front - 2, 2.6, Math.PI * 0.75); statue(d, -3.8, front - 2, 2.6, 0.7); for (const [x, z] of [[L + 1.4, front - 1.4], [R - 1.4, front - 1.4], [L + 1.4, lz0 + 1.2]]) potPalm(d, x, z, 3);
    for (const x of [-15, 15]) { d.boxMM(x - 1.8, Y0, front - 5.4, x + 1.8, 0.6, front - 4.3, 0x8a1f4e, F.CLOTH); d.boxMM(x - 1.8, 0.6, front - 5.4, x + 1.8, 1.15, front - 5.15, 0x8a1f4e, F.CLOTH); cocktail(d, x, front - 3.2, 0.42); }
    for (const x of [-15, 0, 15]) chandelier(d, x, 6.0, (lz0 + front) / 2, x ? 1.2 : 2.1);
    // UNDR + parking elevators
    const ex = R - 4, px2 = R - 9;
    for (const [x, lab, c] of [[ex, 'UNDR', 0x29f0ff], [px2, 'P1', 0x1d6fd8]]) { b.boxMM(x - 1.25, Y0, lz0, x + 1.25, 3.25, lz0 + 0.1, GOLD, F.METAL); b.boxMM(x - 1, Y0, lz0 + 0.02, x + 1, 3, lz0 + 0.12, 0xaab0b6, F.METAL); d.boxMM(x - 0.02, Y0, lz0 + 0.12, x + 0.02, 3, lz0 + 0.13, 0x333333); d.boxMM(x - 1.1, 3.4, lz0 + 0.02, x + 1.1, 4.1, lz0 + 0.14, 0x0e0a14); text(d, lab, x, 3.52, lz0 + 0.16, 0.09, c, F.EMIT); }
    d.boxMM(ex - 0.14, 4.3, lz0 + 0.04, ex + 0.14, 5.4, lz0 + 0.1, 0xff2fa0, F.EMIT); d.tri([ex - 0.4, 4.6, lz0 + 0.1], [ex, 4.1, lz0 + 0.1], [ex + 0.4, 4.6, lz0 + 0.1], 0xff2fa0, F.EMIT);
    // the garage entrance: a ramp down between the two right-hand columns, PARKING over it
    const gx0 = 17.2, gx1 = 22.2;
    b.boxMM(gx0, Y0, front - 0.05, gx1, 3.7, front + 0.06, 0x07070a); for (let k = 0; k < 12; k++) d.boxMM(gx0 + 0.15, 0.25 + k * 0.29, front + 0.06, gx1 - 0.15, 0.3 + k * 0.29, front + 0.09, 0x23252b, F.METAL);
    for (let k = 0; k < 9; k++) b.boxMM(gx0 + k * 0.555, 3.7, front + 0.02, gx0 + k * 0.555 + 0.555, 4.0, front + 0.14, k % 2 ? 0x111111 : 0xffd23f, F.EMIT);
    b.boxMM(gx0 + 0.3, 4.15, front + 0.02, gx1 - 0.3, 5.0, front + 0.16, 0x10131c); text(d, 'PARKING', (gx0 + gx1) / 2, 4.35, front + 0.18, 0.12, 0x6ab4ff, F.EMIT);
    for (const k of [0, 1, 2]) up(d, (gx0 + gx1) / 2 - 0.25, front + 2 + k * 2.2, (gx0 + gx1) / 2 + 0.25, front + 3.2 + k * 2.2, Y0 + 0.03, 0xf2f2f2);
    showroom(city, p, b, d, L, R, back, lz0);
  });
  // ---- colliders
  const C = (x0, z0, x1, z1, y0, y1) => colL(city, p, x0, z0, x1, z1, y1, y0);
  C(L, back, R, back + 0.6, -5, 26); C(L, back, L + 0.6, front, -5, 26); C(R - 0.6, back, R, front, -5, 26);
  C(L, front - 0.6, -2.4, front, -5, 26); C(2.4, front - 0.6, R, front, -5, 26); C(-2.4, front - 0.6, 2.4, front, 4.6, 26);
  C(L, lz0 - 0.5, -6, lz0, -5, 8.4); C(6, lz0 - 0.5, R, lz0, -5, 8.4); C(-6, lz0 - 0.5, 6, lz0, 5.0, 8.4);
  C(L, back, R, front, 8.15, 8.5); C(L + 2.5, back + 1.5, R - 2.5, front - 4, 10, 22); C(L + 9, back + 4, R - 9, front - 7, 22, 29); C(-7.5, front - 13, 7.5, front, 10, 45);
  for (let i = 0; i < 8; i++) { const x = L + 3 + i * (W - 6) / 7; C(x - 0.5, front, x + 0.5, front + 1, -1, 9); }
  for (const s of [-1, 1]) { C(s * 9.4 - 2.3, front + 4.7, s * 9.4 + 2.3, front + 9.3, -1, 0.7); C(s * 8 - 0.5, front - 6, s * 8 + 0.5, front - 5, -1, 8); C(s * 3.8 - 0.5, front - 2.5, s * 3.8 + 0.5, front - 1.5, -1, 2.5); }
  C(L + 3, lz0 + 2.4, L + 11, lz0 + 3.3, -1, 1.25);
  p.elev = P(R - 4, lz0 + 1.3); p.parkElev = P(R - 9, lz0 + 1.3);
  p.garageGate = { a: P(17.2, front), b: P(22.2, front + 5), out: P(19.7, front + 7), yaw: p.yaw };
  p.lights = []; for (const x of [-15, 0, 15]) { const [wx, wz] = P(x, (lz0 + front) / 2); p.lights.push(wx, 6, wz); }
  p.lights = p.lights.concat(p.floorLights);
  const rect = (x0, z0, x1, z1) => { const [a, c] = P(x0, z0), [e, g] = P(x1, z1); return { x0: Math.min(a, e), x1: Math.max(a, e), z0: Math.min(c, g), z1: Math.max(c, g) }; };
  p.lobbyRect = rect(L, lz0, R, front); p.floorRect = rect(L, back, R, front);
}

// what used to be the gaming floor: a supper club. A stage with a video wall at the back, booths on the left, a long bar on
// the right, a clear aisle up the middle. No games: casino.js only fills it with people
function showroom(city, p, b, d, L, R, back, lz0) {
  const z0 = back + 0.6, z1 = lz0 - 0.5, H = 8, WALL = 0x6a2a4c, P = (x, z) => poiToWorld(p, x, z), C = (x0, a, x1, c, y1, y0 = -1) => colL(city, p, x0, a, x1, c, y1, y0);
  up(b, L + 0.6, z0, R - 0.6, z1, Y0 + 0.02, 0x4a1030, F.CARPET);
  up(d, -1.5, -15.6, 1.5, z1 + 0.5, Y0 + 0.03, 0x8a1440, F.CARPET); for (const s of [-1, 1]) up(d, s * 1.62 - 0.1, -15.6, s * 1.62 + 0.1, z1 + 0.5, Y0 + 0.032, GOLD, F.METAL);
  for (let x = L + 3; x < R - 2; x += 3.2) for (let z = z0 + 1.4; z < z1; z += 3.2) if (Math.abs(x) > 2.4) { d.push(new THREE.Matrix4().makeTranslation(x, 0, z).multiply(new THREE.Matrix4().makeRotationY(Math.PI / 4))); up(d, -0.5, -0.5, 0.5, 0.5, Y0 + 0.028, 0x6a1a44, F.CARPET); up(d, -0.16, -0.16, 0.16, 0.16, Y0 + 0.031, GOLD, F.METAL); d.pop(); }
  b.boxMM(L + 0.3, H + Y0, z0 - 0.3, R - 0.3, H + 0.45, z1, 0x2b1424, 255, { bottom: true, top: false });
  // coffered ceiling with a pink glow
  for (let x = L + 2; x < R - 1; x += 6) { d.boxMM(x - 0.25, H - 0.3, z0, x + 0.25, H + Y0, z1, 0x3a1a30, 255, { bottom: true }); d.boxMM(x - 0.3, H - 0.2, z0, x - 0.26, H - 0.12, z1, 0xff5fae, F.EMIT); d.boxMM(x + 0.26, H - 0.2, z0, x + 0.3, H - 0.12, z1, 0xff5fae, F.EMIT); }
  // the inside faces of the outer walls (the shell itself is one-sided)
  for (const [a, e] of [[L + 0.3, L + 0.6], [R - 0.6, R - 0.3]]) b.boxMM(a, Y0, z0 - 0.3, e, H + 0.45, lz0, WALL, F.STUCCO);
  b.boxMM(L + 0.3, Y0, z0 - 0.3, R - 0.3, H + 0.45, z0, WALL, F.STUCCO);
  b.quad([-6, 5.2, lz0 - 0.42], [L + 0.6, 5.2, lz0 - 0.42], [L + 0.6, 8.15, lz0 - 0.42], [-6, 8.15, lz0 - 0.42], WALL, F.STUCCO); b.quad([R - 0.6, 5.2, lz0 - 0.42], [6, 5.2, lz0 - 0.42], [6, 8.15, lz0 - 0.42], [R - 0.6, 8.15, lz0 - 0.42], WALL, F.STUCCO);
  for (const s of [-1, 1]) for (let z = z0 + 2; z < z1 - 1; z += 3.6) { const x = s * (R - 0.62); d.boxMM(Math.min(x, x - s * 0.08), 0.5, z - 1.3, Math.max(x, x - s * 0.08), 6.6, z + 1.3, 0x6a2850, F.CLOTH); d.boxMM(Math.min(x - s * 0.08, x - s * 0.2), 3.2, z - 0.12, Math.max(x - s * 0.08, x - s * 0.2), 3.9, z + 0.12, 0xffc890, F.EMIT); }
  // columns
  for (const [x, z] of [[-9, -6], [9, -6], [-9, -14], [9, -14]]) { b.cyl(x, Y0, z, 0.55, H, 16, 0xe8c8d0, F.STONE, 'y', 0.55, false); d.cyl(x, Y0, z, 0.8, 0.45, 16, GOLD, F.METAL); d.cyl(x, H - 0.9, z, 0.56, 0.9, 16, GOLD, F.METAL, 'y', 1.0); d.cyl(x, 2.4, z, 0.6, 0.1, 16, 0xff5fae, F.EMIT, 'y', 0.6, false); C(x - 0.6, z - 0.6, x + 0.6, z + 0.6, H); }
  // the stage + video wall (casino.js animates the screen), curtains, footlights
  const sz = -16.75; b.boxMM(-8.4, Y0, z0, 8.4, 0.6, sz, 0x2a1420, F.WOOD); d.boxMM(-8.45, 0.45, sz, 8.45, 0.58, sz + 0.06, 0xffd27a, F.EMIT); C(-8.4, z0, 8.4, sz, 0.6);
  b.boxMM(-6.6, 1.1, z0, 6.6, 6.9, z0 + 0.12, 0x0a0810); for (const s of [-1, 1]) for (let i = 0; i < 8; i++) { const x = s * (6.8 + i * 0.36); d.cyl(x, 0.6, z0 + 0.3 + (i % 2) * 0.1, 0.2, 7.2, 8, i % 2 ? 0x9a1448 : 0x7a0f38, F.CLOTH, 'y', 0.2, false); } d.boxMM(-9.7, 7.0, z0 + 0.1, 9.7, 8.0, z0 + 0.8, 0x8a1240, F.CLOTH, { bottom: true }); for (let i = 0; i < 26; i++) d.cyl(-9.5 + i * 0.76, 7.0, z0 + 0.8, 0.36, 0.1, 10, GOLD, F.CLOTH, 'z');
  for (let i = 0; i < 9; i++) { const x = -7 + i * 1.75; d.cyl(x, 0.6, sz - 0.2, 0.1, 0.12, 8, [0xff2fa0, 0x29f0ff, 0xb05cff][i % 3], F.EMIT); d.cyl(x, H - 0.8, -15.4, 0.14, 0.4, 8, 0x1c1c22, F.METAL); d.cyl(x, H - 0.86, -15.4, 0.12, 0.06, 8, [0xff2fa0, 0x29f0ff, 0xffd27a][i % 3], F.EMIT); }
  // booths on the left, cocktail tables around the floor
  const seats = [], spots = [];
  for (const [x, z] of [[-21, -14], [-21, -8.2], [-21, -2.4], [-15, -11.2], [-15.2, -3.4]]) { booth(d, x, z, 1.9, Math.PI, [0x8a1f4e, 0x4a1f7a, 0x1f4a7a][seats.length % 3]); C(x - 2, z - 1.5, x - 0.7, z + 1.5, 1.4); C(x - 0.5, z - 0.5, x + 0.5, z + 0.5, 0.8); for (const a of [Math.PI - 0.9, Math.PI + 0.7]) seats.push({ at: P(x + Math.cos(a) * 1.55, z + Math.sin(a) * 1.55), yaw: p.yaw + Math.atan2(-Math.cos(a), -Math.sin(a)) }); spots.push(P(x, z)); }
  for (const [x, z] of [[-4.6, -10], [4.6, -10], [-4.8, -4.6], [4.8, -4.2], [12.5, -5.6], [13.6, 2.6], [-11, 2.6]]) { cocktail(d, x, z); C(x - 0.4, z - 0.4, x + 0.4, z + 0.4, 1.1); spots.push(P(x, z)); }
  // the Flamingo Bar, all down the right side
  const bx = 19.4; b.boxMM(bx - 0.45, Y0, -11, bx + 0.45, 1.12, 2.6, 0x2a1420, F.WOOD); b.boxMM(bx - 0.62, 1.12, -11.1, bx + 0.55, 1.22, 2.7, 0xe8c8d0, F.STONE); d.boxMM(bx - 0.5, 0.95, -11, bx - 0.45, 1.05, 2.6, 0xff2fa0, F.EMIT); d.boxMM(bx - 0.5, 0.3, -11, bx - 0.46, 0.36, 2.6, GOLD, F.METAL); C(bx - 0.55, -11, bx + 0.5, 2.6, 1.25);
  b.boxMM(R - 1.2, Y0, -11.4, R - 0.6, 5.6, 3, 0x2a1420, F.WOOD); for (let q = 0; q < 4; q++) { d.boxMM(R - 1.5, 1.4 + q * 0.95, -11, R - 1.2, 1.45 + q * 0.95, 2.6, GOLD, F.METAL); d.boxMM(R - 1.22, 1.46 + q * 0.95, -11, R - 1.2, 2.3 + q * 0.95, 2.6, q % 2 ? 0x7a2a9a : 0xb0206a, F.EMIT); for (let z = -10.7; z < 2.5; z += 0.34) { const c = [0x3dff8b, 0xffb040, 0xff5fa2, 0x9ae0ff, 0xf4f0e0][Math.floor((z + 20) * 7.3 + q) % 5]; d.cyl(R - 1.36, 1.45 + q * 0.95, z, 0.07, 0.34, 6, c, F.GLASS); d.cyl(R - 1.36, 1.79 + q * 0.95, z, 0.03, 0.14, 5, c, F.GLASS); } }
  for (let z = -10; z <= 2; z += 1.5) { d.cyl(bx - 1.25, Y0, z, 0.22, 0.04, 10, GOLD, F.METAL); d.cyl(bx - 1.25, Y0, z, 0.04, 0.75, 6, GOLD, F.METAL); d.cyl(bx - 1.25, 0.88, z, 0.24, 0.1, 12, 0x8a1f4e, F.CLOTH); }
  for (let z = -9; z <= 1; z += 2.5) { d.cyl(bx, 3.1, z, 0.02, 4.9, 5, GOLD, F.METAL); d.cyl(bx, 2.9, z, 0.22, 0.26, 12, 0xffb87a, F.EMIT, 'y', 0.08); }
  p.floorLights = []; for (const [x, z] of [[-16, -12], [-16, -4], [0, -12], [0, -4], [16, -12], [16, -4]]) { chandelier(d, x, H - 2.2, z, 1.35); const [wx, wz] = P(x, z); p.floorLights.push(wx, H - 2.6, wz); }
  // STAFF ONLY: the back door to the staff & security floor (the Loud way into the vault)
  b.boxMM(-23, Y0, back + 0.6, -21, 2.4, back + 0.68, 0x5a5f66, F.METAL); d.boxMM(-23.2, 2.5, back + 0.62, -20.8, 3.0, back + 0.72, 0x1a0a0e); text(d, 'STAFF ONLY', -22, 2.62, back + 0.73, 0.05, 0xff4040, F.EMIT);
  p.staffDoor = P(-22, back + 1.6);
  p.barAt = P(bx - 1.3, -3.2); p.barYaw = p.yaw; p.barman = [P(bx + 0.95, -6), P(bx + 0.95, 0)]; p.barStools = [-8.5, -5.5, -1, 0.5].map((z) => P(bx - 1.25, z));
  p.spots = spots.concat([P(bx, -8), P(bx, -4), P(bx, 0)]); p.seats = seats;
  p.stage = { y: 0.6, at: [-3.6, 0, 3.6].map((x) => P(x, -17.55)) };
  p.screenAt = P(0, z0 + 0.15); p.tables = [[-4.6, -10], [4.6, -10], [-4.8, -4.6], [4.8, -4.2], [12.5, -5.6], [13.6, 2.6], [-11, 2.6]].map(([x, z]) => P(x, z));
}

// ================================================================= INSIDE THE SHOPS
const BOTTLE = [0x2f6b34, 0x7a3a16, 0xd9b45a, 0x8fc7d8, 0x9a1f2a, 0xf0ead6];
const GOODS = {
  sunny: [0xff6b35, 0x2ec4b6, 0xffbf3c, 0xe63946, 0xf4f1ea], gas: [0xe63946, 0x1e6bff, 0xffbf3c, 0x2a9d48], bodega: [0xff9f1c, 0x2ec4b6, 0xd62828, 0xf4f1ea, 0x2a9d48],
  ammo: [0x3a3f33, 0x5a5f4a, 0x8a7a4a, 0x2a2a2a], pharm: [0xffffff, 0x14b8a6, 0xff6b6b, 0x9ad0ff], cell: [0x1c1c22, 0x3a8adf, 0xdddddd, 0xffffff], pawn: [0xd4af37, 0xb8bcc2, 0x8a5a3a, 0x2a2a30],
  vape: [0xb05cff, 0x29f0ff, 0xff5fa2, 0x2a2a30], cigar: [0x6b4226, 0x8a5a3a, 0xc9a75a, 0x3a2418], liquor: BOTTLE,
};
// counter, shelves, a middle island and a cooler along the back wall. The solid parts are the same in every shop
// (robbing them depends on it); what they look like and what is on them comes from the kind of shop
export function shopRoom(city, p, W, D, H, SUB) {
  const b = city.B(p.cx, p.cz), d = city.D(p.cx, p.cz), sub = p.sub, r = h01(p.id), k = -D / 2, f = D / 2, low = city.q.peds < 12;
  const food = ['donut', 'pizza', 'cafe2'].includes(sub), clothes = sub === 'tees' || sub === 'surf', dark = ['vape', 'pawn', 'cigar', 'liquor', 'ammo'].includes(sub);
  const wood = dark ? 0x4a2f20 : [0xb08256, 0xc79a6a, 0x8a5a33][Math.floor(r * 3)], goods = GOODS[sub] || GOODS.sunny, acc = SUB.sign;
  let n = Math.floor(r * 90); const rnd = () => { n = (n * 1103515245 + 12345) & 0x7fffffff; return (n >> 8 & 1023) / 1023; };
  colL(city, p, -6, -2.7, 0.5, -1.9, 1.2, 0.15); for (const s of [-1, 1]) colL(city, p, s > 0 ? 6.7 : -7.5, -1.2, s > 0 ? 7.5 : -6.7, f - 1.5, 2.05, 0.15);
  colL(city, p, 1.5, 0, 4.5, 3, 1.55, 0.15); colL(city, p, 2.5, k + 0.4, 7.4, k + 1.2, 2.45, 0.15);
  // one thing on a shelf: a bottle, a box, a tin
  const item = (x, y, z, along) => {
    const c = goods[Math.floor(rnd() * goods.length)], q = rnd();
    if (!low && (sub === 'liquor' || q < 0.35)) { d.cyl(x, y, z, 0.05, 0.2, 6, c, F.GLASS); d.cyl(x, y + 0.2, z, 0.02, 0.09, 5, shade(c, 0.7), F.GLASS); }
    else { const h = 0.13 + rnd() * 0.17, w = 0.07 + rnd() * 0.05; along === 'x' ? d.boxMM(x - w, y, z - 0.07, x + w, y + h, z + 0.07, c) : d.boxMM(x - 0.07, y, z - w, x + 0.07, y + h, z + w, c); }
  };
  local(b, p, () => { // counter
    b.boxMM(-6, Y0, -2.7, 0.5, 1.12, -1.9, wood, F.WOOD); b.boxMM(-6.08, 1.12, -2.78, 0.58, 1.2, -1.82, dark ? 0x1c1a1a : 0xeeeae2, F.STONE);
    b.boxMM(-W / 2 + 0.41, Y0, k + 0.4, W / 2 - 0.41, H, k + 0.44, shade(SUB.wall, dark ? 1.15 : 0.92), sub === 'cafe2' || sub === 'pizza' ? F.BRICK : F.STUCCO);
  });
  local(d, p, () => {
    d.boxMM(-6, 0.85, -1.9, 0.5, 0.93, -1.87, acc, F.EMIT); d.boxMM(-6, Y0, -1.9, 0.5, 0.3, -1.86, 0x2a2a2e, F.METAL); for (let x = -5.4; x < 0.4; x += 0.9) d.boxMM(x - 0.02, 0.32, -1.9, x + 0.02, 0.83, -1.87, shade(wood, 0.7), F.WOOD);
    d.boxMM(-2.55, 1.2, -2.6, -1.85, 1.32, -2.05, 0x25272b); d.boxMM(-2.45, 1.32, -2.5, -1.95, 1.72, -2.44, 0x15161a); d.boxMM(-2.42, 1.35, -2.52, -1.98, 1.69, -2.5, 0x7ad0ff, F.EMIT); d.boxMM(-1.6, 1.2, -2.2, -1.42, 1.34, -2.0, 0x3a3f46);
    // pendant lamps over the counter + a tiled band
    for (const x of [-5, -2.75, -0.5]) { d.cyl(x, 2.95, -2.3, 0.015, H - 2.9, 4, 0x222222); d.cyl(x, 2.7, -2.3, 0.24, 0.26, 12, dark ? 0x2a2a2e : acc, F.METAL, 'y', 0.07); d.cyl(x, 2.68, -2.3, 0.19, 0.03, 12, 0xffe6b8, F.EMIT); }
    d.boxMM(-W / 2 + 0.4, H - 0.55, k + 0.44, W / 2 - 0.4, H - 0.42, k + 0.5, acc, F.EMIT);
    // side units
    for (const s of [-1, 1]) {
      const bx = s * (W / 2 - 0.42), fx = s * (W / 2 - 1.26), X = (a, c) => [Math.min(a, c), Math.max(a, c)], z0 = -1.2, z1 = f - 1.5;
      if (food) { // a padded bench with little tables
        let [a, c] = X(bx, fx + s * 0.05); d.boxMM(a, Y0, z0, c, 0.6, z1, shade(acc, 0.7), F.CLOTH); [a, c] = X(bx, bx - s * 0.18); d.boxMM(a, 0.6, z0, c, 1.25, z1, shade(acc, 0.85), F.CLOTH);
        for (let z = z0 + 0.8; z < z1; z += 1.8) { const x = fx - s * 0.45; d.cyl(x, Y0, z, 0.04, 0.72, 6, 0x222222, F.METAL); d.cyl(x, 0.87, z, 0.36, 0.05, 14, wood, F.WOOD); d.cyl(x - s * 0.7, Y0, z, 0.03, 0.42, 5, 0x222222, F.METAL); d.cyl(x - s * 0.7, 0.57, z, 0.2, 0.06, 10, acc, F.CLOTH); }
        for (let i = 0; i < 3; i++) { const z = z0 + 1 + i * 1.7; [a, c] = X(bx, bx - s * 0.05); d.boxMM(a, 1.8, z - 0.5, c, 2.9, z + 0.5, 0x1c1a1a, F.WOOD); [a, c] = X(bx - s * 0.05, bx - s * 0.06); d.boxMM(a, 1.88, z - 0.42, c, 2.82, z + 0.42, [acc, 0xffd8a0, 0x9ad6d0][i], 255); }
      } else if (clothes) { // hanging rails under a shelf of folded shirts
        let [a, c] = X(bx, fx); d.boxMM(a, 1.95, z0, c, 2.03, z1, wood, F.WOOD); d.boxMM((bx + fx) / 2 - 0.02, 1.7, z0 + 0.1, (bx + fx) / 2 + 0.02, 1.74, z1 - 0.1, 0xb8bcc2, F.METAL); d.boxMM(a, Y0, z0, c, 0.4, z1, wood, F.WOOD);
        const pal = [0x2ec4b6, 0xff6b35, 0xffffff, 0xe63946, 0xffd23f, 0x1c1c22, 0xff8fc0]; for (let z = z0 + 0.25, i = 0; z < z1 - 0.2; z += low ? 0.3 : 0.14, i++) { const col = pal[Math.floor(i / 4 + r * 5) % 7], m = (bx + fx) / 2; d.taper(m, 0.85, z, 0.42, 0.05, 0.75, 0.5, 0.05, col, F.CLOTH); d.taper(m, 1.6, z, 0.5, 0.05, 0.1, 0.12, 0.03, col, F.CLOTH); }
        for (let z = z0 + 0.4; z < z1; z += 0.6) for (let q = 0; q < 3; q++) d.boxMM(Math.min(bx, fx) + 0.12, 2.03 + q * 0.07, z - 0.2, Math.max(bx, fx) - 0.12, 2.09 + q * 0.07, z + 0.2, pal[Math.floor(rnd() * 7)], F.CLOTH);
      } else { // stocked shelving
        let [a, c] = X(bx, bx - s * 0.06); d.boxMM(a, Y0, z0, c, 2.25, z1, dark ? 0x2a2420 : 0xe2e0da); [a, c] = X(bx, fx);
        for (let q = 0; q < 4; q++) { const y = 0.3 + q * 0.5; d.boxMM(a, y, z0, c, y + 0.04, z1, dark ? wood : 0xf4f4f2, dark ? F.WOOD : 255); const [e, g] = X(fx, fx - s * 0.02); d.boxMM(e, y - 0.02, z0, g, y + 0.06, z1, q === 3 ? acc : 0xd8d8d4); if (q < 4) for (let z = z0 + 0.16; z < z1 - 0.1; z += low ? 0.55 : 0.21) { item(fx + s * 0.16, y + 0.04, z, 'z'); if (!low && q > 0 && city.extra) item(fx + s * 0.42, y + 0.04, z + 0.05, 'z'); } }
        for (const z of [z0, (z0 + z1) / 2, z1]) d.boxMM(a, Y0, z - 0.03, c, 2.25, z + 0.03, dark ? wood : 0xe2e0da, dark ? F.WOOD : 255);
      }
      // framed posters + a picture light
      if (!food) for (let i = 0; i < 2; i++) { const z = 0.2 + i * 2.6; let [a, c] = X(bx, bx - s * 0.04); d.boxMM(a, 2.75, z - 0.7, c, 3.85, z + 0.7, 0x1c1c1e); [a, c] = X(bx - s * 0.04, bx - s * 0.05); d.boxMM(a, 2.83, z - 0.62, c, 3.77, z + 0.62, i ? shade(acc, 0.8) : shade(SUB.wall, 0.8)); d.boxMM(a, 3.0, z - 0.4, c, 3.3, z + 0.4, 0xf4f1ea); }
    }
    // the middle: an island, or tables
    if (food) for (const [x, z] of [[2.1, 0.7], [3.9, 2.3]]) { d.cyl(x, Y0, z, 0.3, 0.04, 12, 0x222222, F.METAL); d.cyl(x, Y0, z, 0.05, 0.75, 8, 0x222222, F.METAL); d.cyl(x, 0.88, z, 0.55, 0.05, 18, dark ? 0x2a2a2e : 0xf4f1ea, F.STONE); for (let i = 0; i < 3; i++) { const a = i * 2.1 + r, X = x + Math.cos(a) * 0.85, Z = z + Math.sin(a) * 0.85; d.cyl(X, Y0, Z, 0.03, 0.45, 5, 0x222222, F.METAL); d.cyl(X, 0.6, Z, 0.2, 0.06, 10, acc, F.CLOTH); } d.cyl(x, 0.93, z, 0.05, 0.12, 8, 0xffffff); }
    else {
      d.boxMM(1.5, Y0, 0, 4.5, 0.3, 3, shade(wood, 0.7), F.WOOD); d.boxMM(2.9, 0.3, 0, 3.1, 1.55, 3, dark ? 0x2a2420 : 0xe2e0da);
      if (sub === 'cell' || sub === 'pawn' || sub === 'vape') { d.boxMM(1.5, 0.3, 0, 4.5, 1.0, 3, wood, F.WOOD); d.boxMM(1.45, 1.0, -0.05, 4.55, 1.06, 3.05, 0xeeeae2, F.STONE); for (let x = 1.8; x < 4.4; x += 0.42) for (let z = 0.3; z < 2.9; z += 0.6) { d.boxMM(x - 0.06, 1.06, z - 0.04, x + 0.06, 1.2, z + 0.02, 0x1c1c22); d.boxMM(x - 0.05, 1.09, z + 0.02, x + 0.05, 1.19, z + 0.025, goods[Math.floor(rnd() * goods.length)], F.EMIT); } }
      else for (const y of [0.32, 0.72, 1.12]) { d.boxMM(1.55, y, 0, 4.45, y + 0.04, 3, dark ? wood : 0xf4f4f2, dark ? F.WOOD : 255); for (let z = 0.15; z < 2.95; z += low ? 0.5 : 0.23) for (const x of [1.72, 4.28]) item(x, y + 0.04, z, 'z'); }
      d.boxMM(1.5, 1.55, -0.02, 4.5, 1.8, 0.03, acc, F.EMIT);
    }
    // the back wall: coolers with glass doors, or an oven / espresso bar behind the counter
    d.boxMM(2.5, Y0, k + 0.44, 7.4, 2.45, k + 0.6, 0x20242a); d.boxMM(2.5, 2.3, k + 0.44, 7.4, 2.6, k + 1.22, dark ? 0x1c1a1a : acc); d.boxMM(2.5, Y0, k + 0.44, 7.4, 0.3, k + 1.2, 0x20242a);
    for (let i = 0; i < 5; i++) { const x = 2.5 + i * 0.98; d.boxMM(x, 0.3, k + 0.5, x + 0.05, 2.3, k + 1.2, 0x2a2e34, F.METAL); d.boxMM(x + 0.82, 0.9, k + 1.2, x + 0.86, 1.6, k + 1.26, 0xb8bcc2, F.METAL); d.boxMM(x + 0.07, 2.2, k + 0.62, x + 0.93, 2.28, k + 1.1, 0xeaf6ff, F.EMIT, { bottom: true }); for (let q = 0; q < 4; q++) { d.boxMM(x + 0.05, 0.34 + q * 0.47, k + 0.6, x + 0.95, 0.37 + q * 0.47, k + 1.15, 0xc8d4dc, F.METAL); for (let j = 0; j < (low ? 3 : 6); j++) { const c = [0xd62828, 0x2a9d48, 0xffbf3c, 0x1e6bff, 0xf4f1ea, 0xff7ab8][Math.floor(rnd() * 6)]; low ? d.boxMM(x + 0.12 + j * 0.27, 0.37 + q * 0.47, k + 0.95, x + 0.3 + j * 0.27, 0.65 + q * 0.47, k + 1.05, c) : d.cyl(x + 0.15 + j * 0.14, 0.37 + q * 0.47, k + 1.05, 0.05, 0.24, 6, c, F.GLASS); } } }
    d.boxMM(7.35, 0.3, k + 0.5, 7.4, 2.3, k + 1.2, 0x2a2e34, F.METAL);
    // behind the till
    if (food) { d.boxMM(-6, 2.2, k + 0.46, 0.6, 3.7, k + 0.52, 0x17181b); for (let i = 0; i < 4; i++) { d.boxMM(-5.8 + i * 1.62, 3.3, k + 0.53, -4.5 + i * 1.62, 3.5, k + 0.54, acc, F.EMIT); for (let q = 0; q < 4; q++) d.boxMM(-5.8 + i * 1.62, 3.08 - q * 0.2, k + 0.53, -4.9 + i * 1.62 + (q % 2) * 0.2, 3.13 - q * 0.2, k + 0.54, 0xe8e2d4, F.EMIT); }
      d.boxMM(-6, Y0, k + 0.5, 0.6, 1.05, k + 1.15, 0xb8bcc2, F.METAL); if (sub === 'pizza') { d.boxMM(-5.4, 1.05, k + 0.5, -2.6, 2.0, k + 1.2, 0x8a4a3a, F.BRICK); d.boxMM(-4.6, 1.2, k + 1.2, -3.4, 1.65, k + 1.22, 0xff8a2a, F.EMIT); } else { d.boxMM(-4.8, 1.05, k + 0.6, -3.6, 1.6, k + 1.1, 0xc9ccd0, F.METAL); for (const x of [-4.5, -3.9]) d.cyl(x, 1.1, k + 1.15, 0.05, 0.12, 8, 0xffffff); }
      // glass case on the counter with today's batch
      d.boxMM(-5.9, 1.2, -2.6, -3.0, 1.24, -2.0, 0xffffff); for (let x = -5.7; x < -3.1; x += 0.27) for (const z of [-2.45, -2.18]) sub === 'pizza' ? d.cyl(x, 1.24, z, 0.11, 0.03, 10, [0xe8a33a, 0xd6542a][Math.floor(rnd() * 2)]) : d.cyl(x, 1.24, z, 0.1, 0.06, 10, [0xff9ec7, 0xc68642, 0x6b4226, 0xffe066, 0xfff1e0][Math.floor(rnd() * 5)]); d.boxMM(-5.95, 1.62, -2.65, -2.95, 1.65, -1.95, 0xd8dce0, F.METAL); for (const x of [-5.93, -2.97]) for (const z of [-2.63, -1.97]) d.boxMM(x - 0.02, 1.2, z - 0.02, x + 0.02, 1.62, z + 0.02, 0xd8dce0, F.METAL);
    } else {
      for (let q = 0; q < 4; q++) { d.boxMM(-6, 1.0 + q * 0.55, k + 0.44, 1.6, 1.04 + q * 0.55, k + 0.78, wood, F.WOOD); if (sub !== 'ammo') for (let x = -5.8; x < 1.5; x += low ? 0.6 : 0.24) item(x, 1.04 + q * 0.55, k + 0.62, 'x'); }
      if (sub === 'ammo') for (let i = 0; i < 5; i++) for (let q = 0; q < 2; q++) { const x = -5.6 + i * 1.4, y = 1.75 + q * 0.6; d.boxMM(x, y, k + 0.8, x + 0.9, y + 0.06, k + 0.85, 0x22242a, F.METAL); d.boxMM(x + 0.75, y - 0.1, k + 0.8, x + 1.15, y + 0.04, k + 0.86, 0x5a3a22, F.WOOD); d.boxMM(x + 0.45, y - 0.18, k + 0.8, x + 0.53, y, k + 0.84, 0x22242a, F.METAL); }
      if (sub === 'surf') for (let i = 0; i < 4; i++) { const x = -5.4 + i * 1.7; d.sphere(x, 2.6, k + 0.86, 0.26, 1.35, 0.05, 10, 8, [0x2ec4b6, 0xffd23f, 0xff6b35, 0xffffff][i]); d.boxMM(x - 0.015, 1.4, k + 0.9, x + 0.015, 3.8, k + 0.92, 0x1c1c22); }
      if (sub === 'pharm') { d.boxMM(-3.3, 3.3, k + 0.46, -2.7, 4.3, k + 0.55, 0x14b86a, F.EMIT); d.boxMM(-3.5, 3.5, k + 0.46, -2.5, 4.1, k + 0.55, 0x14b86a, F.EMIT); }
    }
    d.boxMM(0.62, 1.2, -2.6, 1.4, 1.24, -2.0, wood, F.WOOD); d.boxMM(-1.4, 0.18, f - 1.7, 1.4, 0.2, f - 0.5, 0x2a2a2e, F.CARPET);
    d.boxMM(W / 2 - 1.0, H - 0.6, k + 0.6, W / 2 - 0.75, H - 0.45, k + 1.0, 0x15161a); d.boxMM(-W / 2 + 0.5, Y0, f - 1.2, -W / 2 + 0.95, 0.85, f - 0.75, 0x2a2e34); d.boxMM(W / 2 - 1.1, Y0, f - 1.2, W / 2 - 0.55, 0.65, f - 0.65, 0x8a5a33, F.WOOD); d.sphere(W / 2 - 0.82, 1.05, f - 0.92, 0.42, 0.5, 0.42, 8, 5, 0x3f8f3a, F.LEAF);
  });
  p.cashier = { lx: -2.5, lz: -3.6 };
}
// petrol station forecourt: a thin lit canopy on round columns, two islands of pumps, a price sign
export function forecourt(city, cp, col) {
  const b = city.B(cp.cx, cp.cz), d = city.D(cp.cx, cp.cz);
  local(b, cp, () => {
    up(b, -8.4, -4.6, 8.4, 4.6, 0.17, 0xaaa69c, F.WALK); b.boxMM(-8.4, 5.4, -4.4, 8.4, 6.3, 4.4, 0xf8f8f6, 255, { bottom: true, topCol: 0x8a8d90, topFlag: F.ROOF });
    b.boxMM(-8.44, 5.62, -4.44, 8.44, 6.1, 4.44, col, 255, { top: false }); b.boxMM(-8.46, 5.5, -4.46, 8.46, 5.58, 4.46, 0xffffff, F.EMIT, { top: false });
    for (const x of [-6, 6]) for (const z of [-3, 3]) { b.cyl(x, Y0, z, 0.24, 5.3, 12, 0xeceae4, F.METAL); b.cyl(x, Y0, z, 0.32, 0.9, 12, col); }
  });
  local(d, cp, () => {
    for (let x = -6; x <= 6; x += 3) for (const z of [-2.4, 2.4]) d.boxMM(x - 0.5, 5.36, z - 0.5, x + 0.5, 5.4, z + 0.5, 0xfff8e8, F.EMIT, { bottom: true });
    for (const x of [-3, 3]) {
      d.boxMM(x - 1.3, Y0, -0.6, x + 1.3, 0.32, 0.6, 0xe0ddd4, F.WALK); d.boxMM(x - 1.32, 0.2, -0.62, x + 1.32, 0.28, 0.62, 0xffd23f);
      d.boxMM(x - 0.45, 0.32, -0.32, x + 0.45, 1.95, 0.32, 0xf4f4f2); d.boxMM(x - 0.47, 1.6, -0.34, x + 0.47, 1.98, 0.34, col); for (const s of [-1, 1]) { d.boxMM(x - 0.3, 1.15, Math.min(s * 0.32, s * 0.34), x + 0.3, 1.5, Math.max(s * 0.32, s * 0.34), 0x9ae8c0, F.EMIT); for (const o of [-0.25, 0, 0.25]) d.boxMM(x + o - 0.05, 0.7, Math.min(s * 0.32, s * 0.4), x + o + 0.05, 1.0, Math.max(s * 0.32, s * 0.4), [0x1c1c22, 0x2a9d48, 0xd62828][Math.round(o * 4) + 1]); }
      d.cyl(x + 0.62, 0.32, 0, 0.03, 1.5, 5, 0x1c1c22, F.RUBBER); d.cyl(x - 1.0, 0.32, 0, 0.18, 0.6, 10, 0x2a2e34, F.METAL);
    }
    d.boxMM(9.0, Y0, 3.4, 9.3, 5.2, 3.7, 0xe2e0da, F.METAL); d.boxMM(8.2, 3.4, 3.38, 10.1, 6.4, 3.72, 0x15161a); d.boxMM(8.25, 5.6, 3.72, 10.05, 6.3, 3.76, col, F.EMIT);
    for (let i = 0; i < 3; i++) text(d, ['3.59', '3.89', '4.09'][i], 9.15, 5.0 - i * 0.6, 3.75, 0.085, [0x3dff8b, 0xffd23f, 0xff5a4a][i], F.EMIT);
  });
  for (const x of [-6, 6]) for (const z of [-3, 3]) colL(city, cp, x - 0.3, z - 0.3, x + 0.3, z + 0.3, 5.5, 0);
  for (const x of [-3, 3]) colL(city, cp, x - 0.55, -0.4, x + 0.55, 0.4, 2, 0); colL(city, cp, -8.4, -4.4, 8.4, 4.4, 6.3, 5.4);
}
// the screen on a bank counter: real glass where the preset draws it, otherwise just the brass rail
export function tellerGlass(city, p, x0, x1, z, y0, y1) {
  if (city.extra) { const g = city.Gl(p.cx, p.cz); local(g, p, () => fq(g, x0, y0, x1, y1, z, 0xbfe6ff)); }
  const d = city.D(p.cx, p.cz);
  local(d, p, () => { d.boxMM(x0, y1, z - 0.05, x1, y1 + 0.07, z + 0.05, GOLD, F.METAL); for (let x = x0 + 1.5; x < x1; x += 3) { d.boxMM(x - 0.35, y0, z - 0.02, x - 0.32, y1, z + 0.02, GOLD, F.METAL); d.boxMM(x + 0.32, y0, z - 0.02, x + 0.35, y1, z + 0.02, GOLD, F.METAL); } });
}
export function chandelierAt(city, p, x, y, z, r) { const d = city.D(p.cx, p.cz); local(d, p, () => chandelier(d, x, y, z, r)); }

// ---------------------------------------------------------------- the front and lobby of an apartment building (buildings.js)
// real windows you can look through, the name over the door, and a lobby that looks like somebody lives there.
export function homeLobby(city, H, W, D, lz0, LH) {
  const b = city.B(H.cx, H.cz), d = city.D(H.cx, H.cz), high = H.tier === 'high', mid = H.tier === 'mid', r = h01(H.id), L = -W / 2, R = W / 2, f = D / 2, dx = L + 4;
  const accent = high ? GOLD : [0xff7ab8, 0x35c6b4, 0xffa94d, 0x6ab4ff][Math.floor(r * 4)];
  const wall = high ? [0x2b2430, 0x20303a, 0x35302a][Math.floor(r * 3)] : mid ? 0xe6ddd0 : shade(accent, 0.95), wf = high ? F.STONE : F.STUCCO;
  glassFront(city, H, W, D, LH, { doorW: 4.2, wall, wallFlag: wf, base: high ? 0x17141b : shade(wall, 0.6), frame: high ? 0x8a6f3c : 0x2a2a30 });
  const nm = H.name.toUpperCase(), wide = Math.min(W - 3, high ? 8.4 : 9), px = textPx(nm, wide, high ? 0.5 : 0.72);
  local(b, H, () => {
    if (high) b.boxMM(-4.4, 4.42, f, 4.4, 5.04, f + 4.5, 0x17141b, 255, { bottom: true });                                        // canopy
    else { b.boxMM(-3.4, 3.5, f, 3.4, 3.72, f + 1.9, shade(wall, 0.5), 255, { bottom: true }); }
    // ---- the room
    const wl = high ? 0xe6dccb : mid ? 0xefe7da : 0xf3e3cf, y1 = LH - 0.02;
    up(b, L + 0.3, lz0, R - 0.3, f - 0.3, Y0 + 0.02, high ? 0xe4dccf : 0xd8c9b2, F.STONE);
    down(b, L + 0.3, lz0, R - 0.3, f - 0.3, y1, 0xf6f1e8);
    for (const s of [-1, 1]) { const x = s > 0 ? R : L; b.boxMM(s > 0 ? x - 0.3 : x, Y0, lz0, s > 0 ? x : x + 0.3, LH, f - 0.05, wl, F.STUCCO); d.boxMM(s > 0 ? x - 0.34 : x + 0.3, Y0, lz0, s > 0 ? x - 0.3 : x + 0.34, 1.0, f - 0.4, high ? 0x4a3226 : shade(accent, 0.7), high ? F.WOOD : 255); }
    if (!H.office) {
      b.boxMM(L + 0.3, Y0, lz0 - 0.4, R - 0.3, LH, lz0, high ? 0x4a3226 : wl, high ? F.WOOD : F.STUCCO);
      if (!high) b.boxMM(L + 0.3, Y0, lz0, R - 0.3, 1.0, lz0 + 0.03, shade(accent, 0.7));
    }
  });
  local(d, H, () => {
    if (high) {
      for (const s of [-1, 1]) d.cyl(s * 4.0, Y0, f + 4.1, 0.13, 4.3, 12, GOLD, F.METAL);
      d.boxMM(-4.45, 5.0, f, 4.45, 5.07, f + 4.55, GOLD, F.METAL); d.boxMM(-4.45, 4.38, f, 4.45, 4.44, f + 4.55, GOLD, F.METAL);
      text(d, nm, 0, 4.72 - px * 2.5, f + 4.53, px, 0xffe2a8, F.EMIT, 2);
      for (let x = -3.4; x <= 3.5; x += 1.7) for (const z of [f + 1.1, f + 3.2]) d.boxMM(x - 0.14, 4.39, z - 0.14, x + 0.14, 4.42, z + 0.14, 0xfff0cc, F.EMIT, { bottom: true });
      up(d, -1.5, f + 0.1, 1.5, f + 5.6, Y0 + 0.04, 0x6a1a36, F.CARPET); for (const s of [-1, 1]) up(d, s * 1.56 - 0.06, f + 0.1, s * 1.56 + 0.06, f + 5.6, Y0 + 0.041, GOLD);
      for (const s of [-1, 1]) potPalm(d, s * 5.6, f + 1.5, 3);
    } else {
      d.boxMM(-3.45, 3.68, f, 3.45, 3.76, f + 1.95, accent); for (const x of [-2, 0, 2]) d.boxMM(x - 0.16, 3.47, f + 0.8, x + 0.16, 3.5, f + 1.1, 0xfff0cc, F.EMIT, { bottom: true });
      text(d, nm, 0, 4.42 - px * 2.5 + 0.06, f + 0.06, px, high ? 0xffe2a8 : 0xffffff, F.EMIT, [2, 3, 0, 2][Math.floor(r * 4)]);
      for (const s of [-1, 1]) { d.boxMM(s * 3.2 - 0.5, Y0, f + 0.3, s * 3.2 + 0.5, 0.75, f + 1.0, shade(wall, 0.7), F.STONE); for (let i = 0; i < 5; i++) d.cyl(s * 3.2 - 0.36 + i * 0.18, 0.75, f + 0.65 + (i % 2 ? 0.12 : -0.12), 0.16, 0.5 + (i % 3) * 0.14, 6, [0x2f7d36, 0x3f8f3c][i % 2], F.LEAF, 'y', 0.05); }
      // buzzer panel by the door
      d.boxMM(2.62, 1.15, f + 0.04, 2.92, 1.75, f + 0.08, 0xb9c0c7, F.METAL); for (let i = 0; i < 4; i++) d.boxMM(2.68, 1.24 + i * 0.12, f + 0.08, 2.86, 1.3 + i * 0.12, f + 0.09, 0xffe9b0, F.EMIT);
    }
    // ---- inside: elevators
    if (!H.office) {
      for (const ex of [-1.6, 1.6]) {
        d.boxMM(ex - 1.08, Y0, lz0, ex + 1.08, 3.12, lz0 + 0.07, high ? GOLD : 0x6b625c, high ? F.METAL : F.STONE);
        for (const s of [-1, 1]) d.boxMM(ex + (s < 0 ? -0.9 : 0.015), Y0, lz0 + 0.05, ex + (s < 0 ? -0.015 : 0.9), 2.9, lz0 + 0.1, 0xc3c9ce, F.METAL);
        d.boxMM(ex - 0.34, 3.2, lz0 + 0.02, ex + 0.34, 3.46, lz0 + 0.08, 0x0b0b0d); text(d, ex < 0 ? '1' : '>', ex, 3.25, lz0 + 0.09, 0.032, 0xffa24a, F.EMIT);
      }
      d.boxMM(-0.12, 1.1, lz0 + 0.02, 0.12, 1.6, lz0 + 0.07, 0x1c1c22); d.boxMM(-0.05, 1.3, lz0 + 0.07, 0.05, 1.4, lz0 + 0.09, 0xffd23f, F.EMIT);
      if (high) for (let x = L + 1.2; x < R - 0.8; x += 1.5) if (Math.abs(x) > 3) d.boxMM(x - 0.03, 0.3, lz0, x + 0.03, LH - 0.4, lz0 + 0.04, GOLD, F.METAL);
    }
    // the desk, with a screen, a lamp and a key rack behind it
    d.boxMM(dx - 1.8, Y0, lz0 + 3, dx + 1.8, 1.08, lz0 + 3.9, high ? 0x1f1a22 : 0x8a5a3a, high ? F.STONE : F.WOOD); d.boxMM(dx - 1.92, 1.08, lz0 + 2.92, dx + 1.92, 1.16, lz0 + 4.0, high ? 0xf2ece2 : 0xe9e2d6, F.STONE);
    d.boxMM(dx - 1.7, 0.3, lz0 + 3.9, dx + 1.7, 0.36, lz0 + 3.93, accent, F.EMIT);
    d.boxMM(dx - 0.9, 1.16, lz0 + 3.3, dx - 0.4, 1.52, lz0 + 3.34, 0x111113); d.boxMM(dx - 0.86, 1.2, lz0 + 3.28, dx - 0.44, 1.49, lz0 + 3.3, 0x6ab4ff, F.EMIT);
    d.cyl(dx + 1.2, 1.16, lz0 + 3.4, 0.05, 0.4, 8, GOLD, F.METAL); d.cyl(dx + 1.2, 1.5, lz0 + 3.4, 0.2, 0.26, 12, 0xffe2b0, F.EMIT, 'y', 0.12);
    d.boxMM(dx - 1.3, 1.4, lz0, dx + 1.3, 2.7, lz0 + 0.08, 0x3a281e, F.WOOD); for (let i = 0; i < 8; i++) for (let j = 0; j < 3; j++) d.boxMM(dx - 1.14 + i * 0.29, 1.52 + j * 0.38, lz0 + 0.08, dx - 0.94 + i * 0.29, 1.78 + j * 0.38, lz0 + 0.1, (i * 3 + j * 5) % 4 ? 0x1c1410 : GOLD, F.METAL);
    // the sitting corner: rug, sofa, armchair, table with a plant
    const sx = R - 3.4, sz = lz0 + (f - lz0) * 0.45, sofa = high ? 0x274a4a : [0xb5562f, 0x2f6f78, 0xc79a3a, 0x7a3a5a][Math.floor(r * 40) % 4];
    if (W > 15) {
      up(d, sx - 2.3, sz - 1.9, sx + 2.3, sz + 1.9, Y0 + 0.035, high ? 0x3a2a3a : shade(sofa, 0.6), F.CARPET); up(d, sx - 2.0, sz - 1.6, sx + 2.0, sz + 1.6, Y0 + 0.04, high ? 0xcdbfa8 : 0xe6d6bd, F.CARPET);
      const S = (x0, z0, x1, z1, bz) => { d.boxMM(x0, 0.28, z0, x1, 0.6, z1, sofa, F.CLOTH); d.boxMM(x0, 0.6, bz ? z1 - 0.26 : z0, x1, 1.05, bz ? z1 : z0 + 0.26, sofa, F.CLOTH); };
      S(sx - 1.25, sz - 1.75, sx + 1.25, sz - 0.85, false); for (const s of [-1, 1]) d.boxMM(sx + s * 1.36 - 0.13, Y0, sz - 1.75, sx + s * 1.36 + 0.13, 0.82, sz - 0.85, shade(sofa, 0.9), F.CLOTH);
      for (const s of [-0.6, 0.6]) d.boxMM(sx + s - 0.24, 0.6, sz - 1.5, sx + s + 0.24, 0.95, sz - 1.36, accent, F.CLOTH);
      S(sx - 0.5, sz + 0.9, sx + 0.5, sz + 1.7, true);
      d.cyl(sx, Y0, sz + 0.05, 0.1, 0.36, 8, GOLD, F.METAL); d.cyl(sx, 0.5, sz + 0.05, 0.62, 0.05, 20, high ? 0xf2ece2 : 0x8a5a3a, high ? F.STONE : F.WOOD); d.cyl(sx + 0.15, 0.55, sz + 0.1, 0.09, 0.2, 8, 0xf4f1ea); for (let i = 0; i < 5; i++) d.boxMM(sx + 0.05 + i * 0.05, 0.75, sz + 0.02 + (i % 2) * 0.12, sx + 0.09 + i * 0.05, 1.02 + (i % 3) * 0.08, sz + 0.06 + (i % 2) * 0.12, 0x3f8f3c, F.LEAF);
    }
    // a picture on the back wall, mailboxes, palms
    const ax = R - 3.6; d.boxMM(ax - 1.5, 1.5, lz0 + 0.02, ax + 1.5, 3.5, lz0 + 0.07, high ? GOLD : 0x2a2a30, high ? F.METAL : 255);
    const sun = [[0x3a1a5e, 0xff5fa2, 0xffb35a], [0x0f3a5a, 0x35c6b4, 0xfff0b0], [0x5a1a3a, 0xff8a4a, 0xffe08a]][Math.floor(r * 30) % 3];
    for (let i = 0; i < 6; i++) fq(d, ax - 1.4, 1.6 + i * 0.3, ax + 1.4, 1.9 + i * 0.3, lz0 + 0.075, [sun[0], shade(sun[0], 1.5), sun[1], sun[1], sun[2], sun[1]][5 - i]);
    d.cyl(ax + 0.3, 2.55, lz0 + 0.075, 0.42, 0.012, 20, 0xfff3c8, 255, 'z'); d.boxMM(ax - 0.9, 1.6, lz0 + 0.09, ax - 0.84, 2.7, lz0 + 0.1, 0x120a18); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; d.tri([ax - 0.87, 2.7, lz0 + 0.1], [ax - 0.87 + Math.cos(a) * 0.55, 2.62 + Math.sin(a) * 0.25, lz0 + 0.1], [ax - 0.87 + Math.cos(a + 0.4) * 0.4, 2.66 + Math.sin(a + 0.4) * 0.3, lz0 + 0.1], 0x120a18); }
    if (!high) for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) d.boxMM(L + 0.34, 0.95 + j * 0.34, lz0 + 5.4 + i * 0.5, L + 0.4, 1.25 + j * 0.34, lz0 + 5.86 + i * 0.5, [0xb9c0c7, 0xa9b0b7][(i + j) % 2], F.METAL);
    for (const [x, z] of [[L + 1.1, f - 1.2], [R - 1.1, f - 1.2]]) potPalm(d, x, z, high ? 2.9 : 2.2);
    // lamps
    const cz = (lz0 + f) / 2;
    if (high) { chandelier(d, 0, 3.7, cz, 1.3); for (const x of [L + W * 0.2, R - W * 0.2]) chandelier(d, x, 3.8, cz, 0.8); }
    else for (const x of [-W * 0.28, 0, W * 0.28]) { d.boxMM(x - 0.02, 3.4, cz - 0.02, x + 0.02, LH, cz + 0.02, 0x1c1c1e); d.cyl(x, 3.02, cz, 0.34, 0.36, 16, 0xffe2b0, F.EMIT, 'y', 0.12); d.cyl(x, 3.36, cz, 0.13, 0.08, 12, accent); }
    for (const s of [-1, 1]) d.boxMM(s > 0 ? R - 0.5 : L + 0.32, LH - 0.16, lz0 + 0.2, s > 0 ? R - 0.32 : L + 0.5, LH - 0.08, f - 0.6, 0xffe2b0, F.EMIT, { bottom: true });
  });
}
