// The big houses of Isla Aurelia: five ways to spend too much money. Each one is drawn round the middle of its plot with the
// street at +z and the garden behind it. g is 1 or -1, so two houses of the same kind are never the same way round.
import * as THREE from './three.js';
import { F } from './models.js';
import { text, textPx } from './archi.js';
import * as KT from './keykit.js';

const { N, rod, rn, pickn, shade, rbox, win, door, hip, walls, railing, sheet } = KT;
const PI = Math.PI, M = F.METAL, E = F.EMIT, WD = F.WOOD, GL = F.GLASS, ST = F.STONE, SC = F.STUCCO, BT = { bottom: true }, NT = { top: false, bottom: false };
const WHITE = 0xfbf9f4, DK = 0x26272d, WARM = 0xffe2b0, OAKC = 0x9c6b43;
const mat = (x, y, z, a = 0) => new THREE.Matrix4().makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeRotationY(a));
export const mv = (S, x, z, fn, a = 0, y = 0) => { const m = mat(x, y, z, a); S.b.push(m); S.d.push(m); fn(); S.b.pop(); S.d.pop(); };
// a box that turns round with the house
const boxer = (g) => (b, x0, y0, z0, x1, y1, z1, c, f = 255, o) => b.boxMM(Math.min(g * x0, g * x1), y0, z0, Math.max(g * x0, g * x1), y1, z1, c, f, o);

// a wall of glass between slim posts (on a wall frame): lit rooms behind some of the panes
export function panes(S, x0, x1, y0, y1, n, o = {}) {
  const { b, d } = S, fr = o.fr === undefined ? DK : o.fr, W = (x1 - x0) / n, z = o.z || 0;
  b.boxMM(x0 - 0.08, y0 - 0.06, z, x1 + 0.08, y1 + 0.08, z + 0.05, fr, 255);
  for (let i = 0; i < n; i++) { const a = x0 + i * W + 0.045, e = a + W - 0.09, lit = o.lit === undefined ? rn(S.n + i * 3.7 + y0 * 5 + x0) < 0.3 : o.lit; b.quad([a, y0, z + 0.056], [e, y0, z + 0.056], [e, y1, z + 0.056], [a, y1, z + 0.056], lit ? 0x8f7044 : 0x2c4350, lit ? E : GL); if (o.mid && KT.lod()) d.boxMM(a, y0 + (y1 - y0) * o.mid - 0.02, z + 0.056, e, y0 + (y1 - y0) * o.mid + 0.02, z + 0.08, fr); }
}
// an opening with a round top: { col: the glass or the dark behind it, trim }
export function arch(S, x, y, w, h, o = {}) {
  const { b, d } = S, z = o.z || 0, n = 10, r = w / 2, P = (R, zz, k) => { const a = PI - k / n * PI; return [x + Math.cos(a) * R, y + h - r + Math.sin(a) * R, zz]; };
  const flat = (R, y0, zz, c, f) => { b.quad([x - R, y0, zz], [x + R, y0, zz], [x + R, y + h - r, zz], [x - R, y + h - r, zz], c, f); for (let k = 0; k < n; k++) b.tri([x, y + h - r, zz], P(R, zz, k + 1), P(R, zz, k), c, f); };
  if (o.trim !== null) flat(r + 0.16, y - 0.02, z + 0.03, o.trim || 0xefe2c6, ST); flat(r, y, z + 0.05, o.col === undefined ? 0x2c4350 : o.col, o.flag === undefined ? GL : o.flag);
  if (o.bars !== false && KT.lod()) { const c = o.fr || 0x5a3d28; d.boxMM(x - 0.025, y, z + 0.05, x + 0.025, y + h, z + 0.08, c); d.boxMM(x - r, y + h - r - 0.03, z + 0.05, x + r, y + h - r + 0.03, z + 0.08, c); if (w > 1.5) for (const s of [-0.5, 0.5]) d.boxMM(x + s * r - 0.02, y, z + 0.05, x + s * r + 0.02, y + h - r, z + 0.075, c); }
}
export function columnAt(b, x, z, y, h, r = 0.34, c = WHITE, fl = true) { b.boxMM(x - r * 1.45, y, z - r * 1.45, x + r * 1.45, y + 0.16, z + r * 1.45, c, ST); b.cyl(x, y + 0.16, z, r * 1.22, 0.14, 16, c, ST); b.cyl(x, y + 0.3, z, r, h - 0.68, KT.lod() ? 18 : 10, c, ST, 'y', r * 0.84); b.cyl(x, y + h - 0.38, z, r * 0.9, 0.2, 16, c, ST, 'y', r * 1.3); b.boxMM(x - r * 1.45, y + h - 0.18, z - r * 1.45, x + r * 1.45, y + h, z + r * 1.45, c, ST); void fl; }
// stone balusters under a rail
export function balustrade(S, x0, z0, x1, z1, y, c = 0xf3ead8, o = {}) {
  const { b, d } = S, L = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / L, uz = (z1 - z0) / L, w = 0.13, B = (g, a, e, y0, y1, t) => g.boxMM(Math.min(x0 + ux * a, x0 + ux * e) - (uz ? t : 0), y0, Math.min(z0 + uz * a, z0 + uz * e) - (ux ? t : 0), Math.max(x0 + ux * a, x0 + ux * e) + (uz ? t : 0), y1, Math.max(z0 + uz * a, z0 + uz * e) + (ux ? t : 0), c, ST, BT);
  B(b, 0, L, y, y + 0.14, w); B(b, 0, L, y + 0.86, y + 1.0, w + 0.03); const n = Math.max(1, Math.round(L / 3)); for (let i = 0; i <= n; i++) { const t = Math.min(L - 0.18, Math.max(0.18, i * L / n)); B(b, t - 0.2, t + 0.2, y, y + 1.08, 0.2); }
  if (KT.lod()) { const st = KT.lod() > 1 ? 0.26 : 0.42; for (let t = 0.35; t < L - 0.3; t += st) { const px = x0 + ux * t, pz = z0 + uz * t; d.cyl(px, y + 0.14, pz, 0.05, 0.3, 6, c, ST, 'y', 0.085); d.cyl(px, y + 0.44, pz, 0.085, 0.42, 6, c, ST, 'y', 0.045); } }
  if (o.solid !== false) S.col(x0 - (uz ? w : 0), z0 - (ux ? w : 0), x1 + (uz ? w : 0), z1 + (ux ? w : 0), y + 1.05, 'wall', y > 1 ? y - 0.3 : -5);
}
const iron = (S, x, y, w) => { // a small balcony of wrought iron under a window (on a wall frame)
  const { b, d } = S; b.boxMM(x - w / 2, y - 0.1, 0, x + w / 2, y, 0.7, 0xe9dcc0, ST, BT); for (const [a, z0, e, z1] of [[-w / 2, 0.66, w / 2, 0.66], [-w / 2, 0, -w / 2, 0.66], [w / 2, 0, w / 2, 0.66]]) rod(d, [x + a, y + 0.95, z0], [x + e, y + 0.95, z1], 0.045, DK, M); if (KT.lod()) for (let k = 0; k <= Math.round(w / 0.16); k++) { const X = x - w / 2 + k * w / Math.round(w / 0.16); d.boxMM(X - 0.01, y, 0.65, X + 0.01, y + 0.94, 0.67, DK, M, NT); }
};
const garageDoor = (S, x, w, h, c = 0xf2ede2, n = 5) => { const { b, d } = S; b.boxMM(x - w / 2 - 0.12, 0, 0, x + w / 2 + 0.12, h + 0.12, 0.05, shade(c, 0.85)); b.boxMM(x - w / 2, 0.02, 0.05, x + w / 2, h, 0.08, c, WD); for (let k = 1; k < n; k++) d.boxMM(x - w / 2, h * k / n - 0.015, 0.08, x + w / 2, h * k / n + 0.015, 0.095, shade(c, 0.7)); };
const col = (S, g, x0, z0, x1, z1, h, k = 'building', y0 = -5) => S.col(g * x0, z0, g * x1, z1, h, k, y0);

// ------------------------------------------------------------------ 0: glass, white decks, a little warm wood
export function glassHouse(S, g, q) {
  const { b, d } = S, bx = boxer(g), W = pickn([0xf7f5f0, 0xeeebe4, 0xf4f1ea], q), wood = pickn([0x9c6b43, 0x7d5334, 0xb98a5c], q + 1), stone = pickn([0xbfb3a0, 0x9a958c, 0xcfc2ab], q + 2);
  bx(b, -17, 0, -8, 17, 0.3, 9, 0xd9d2c4, ST);
  // below: stone at the entrance, glass to the right, the garage on the left
  bx(b, -9, 0.3, -7, 15, 4.0, 6, W, SC); bx(b, -9.2, 0.3, 5.9, -2.2, 4.0, 7.2, stone, ST); bx(b, -9.2, 4.0, 5.8, -2.0, 5.2, 7.3, stone, ST);
  bx(b, -20, 0, -5, -9, 3.5, 6.4, shade(W, 0.96), SC); bx(b, -20.5, 3.5, -5.5, -8.8, 3.85, 7.2, W, SC, BT); bx(d, -20.2, 3.46, 6.9, -9.2, 3.5, 7.0, WARM, E, BT);
  mv(S, 0, 6.4, () => { garageDoor(S, g * -17.2, 4.4, 2.8, DK, 7); garageDoor(S, g * -12, 4.4, 2.8, DK, 7); });
  mv(S, 0, 6, () => { panes(S, Math.min(g * 1.2, g * 14.6), Math.max(g * 1.2, g * 14.6), 0.35, 3.7, 6); });
  // the front door: tall, bronze, off its middle
  bx(b, -1.9, 0.3, 5.9, 0.7, 3.8, 6.1, 0x3a3028, 255); bx(b, -1.7, 0.3, 6.0, -0.1, 3.6, 6.16, wood, WD); bx(b, 0.0, 0.3, 6.0, 0.55, 3.6, 6.12, 0x8f7044, E); bx(d, -0.35, 0.8, 6.16, -0.28, 2.9, 6.24, 0xc9a75a, M);
  for (let k = 0; k < 3; k++) bx(b, -3 + k * 0.1, 0, 6 + 3 - k * 0.45, 2 - k * 0.1, 0.1 + k * 0.1, 9.6 - k * 0.45, 0xe6dfd1, ST);
  // above: a long white frame pushed out over the terrace, wood behind it
  bx(b, -7, 4.0, -8.5, 18, 4.4, 8.6, W, SC, BT); bx(b, -7, 7.7, -8.5, 18, 8.1, 8.6, W, SC, BT); bx(b, 17.6, 4.4, -8.5, 18, 7.7, 8.6, W, SC); bx(b, -7, 4.4, -8.5, -6.6, 7.7, 8.6, W, SC);
  bx(b, -6.6, 4.4, -6.6, 17.6, 7.7, 5.6, shade(W, 0.97), SC); bx(b, -6.6, 4.4, 5.6, 1.6, 7.7, 5.8, wood, WD); if (KT.lod()) for (let x = -6.4; x < 1.5; x += KT.lod() > 1 ? 0.22 : 0.5) bx(d, x, 4.4, 5.8, x + 0.08, 7.7, 5.88, shade(wood, 1.16), WD, NT);
  mv(S, 0, 5.6, () => { panes(S, Math.min(g * 2, g * 17.2), Math.max(g * 2, g * 17.2), 4.45, 7.5, 6); win(S, g * -4, 5.3, 1.6, 1.5, { trim: DK, z: 0.2 }); }); bx(d, 2, 7.66, 7.9, 17.4, 7.7, 8.0, WARM, E, BT);
  mv(S, 0, 8.3, () => glassRail(S, Math.min(g * 1.8, g * 17.6), Math.max(g * 1.8, g * 17.6), 4.4));
  // the garden side is glass from end to end
  mv(S, 0, -7, () => panes(S, Math.min(-g * -8.6, -g * 14.6), Math.max(-g * -8.6, -g * 14.6), 0.35, 3.7, 9), PI); mv(S, 0, -6.6, () => panes(S, Math.min(-g * -6.2, -g * 17.2), Math.max(-g * -6.2, -g * 17.2), 4.45, 7.5, 9), PI); mv(S, 0, -8.3, () => glassRail(S, Math.min(-g * -6.6, -g * 17.6), Math.max(-g * -6.6, -g * 17.6), 4.4), PI);
  for (const x of [-6, 1.8, 9.6, 17.4]) bx(b, x - 0.16, 0.3, -8.3, x + 0.16, 4.0, -7.98, W, SC, NT);
  walls(S, 0, 0, () => 0, []); mv(S, g * 15, 0, () => win(S, 0, 1.0, 4, 1.7, { trim: DK }), g * PI / 2);
  // on the roof: a deck behind glass, a white sail
  bx(b, 2, 8.1, -5, 15, 8.2, 4, 0xb08d64, WD); for (const [x, z] of [[4, -4], [13, -4], [4, 3], [13, 3]]) bx(b, x - 0.06, 8.2, z - 0.06, x + 0.06, 10.6, z + 0.06, WHITE); { const a = g * 4, e = g * 13; b.quad([Math.min(a, e), 10.5, 3], [Math.max(a, e), 10.7, 3], [Math.max(a, e), 10.5, -4], [Math.min(a, e), 10.7, -4], WHITE, F.CLOTH); b.quad([Math.max(a, e), 10.7, 3], [Math.min(a, e), 10.5, 3], [Math.min(a, e), 10.7, -4], [Math.max(a, e), 10.5, -4], 0xe9e4d8, F.CLOTH); }
  bx(b, -5, 8.1, -4, -1.6, 10.2, 1, stone, ST);
  col(S, g, -9.2, -7, 15, 7.2, 4.05); col(S, g, -20, -5, -9, 6.4, 3.85); col(S, g, -7, -8.5, 18, 8.6, 8.1, 'building', 4.0); col(S, g, -5, -4, -1.6, 1, 10.2);
  S.light(g * 6, 3.4, 8); S.light(g * -14, 3.2, 7.6); return { w: 40, z0: -8.5, z1: 9.6, drive: g * -14.6 };
}
export const glassRail = (S, x0, x1, y) => { const { b, d } = S; b.quad([x0, y + 0.08, 0], [x1, y + 0.08, 0], [x1, y + 1.0, 0], [x0, y + 1.0, 0], 0xbfd6dc, GL); b.quad([x1, y + 0.08, -0.02], [x0, y + 0.08, -0.02], [x0, y + 1.0, -0.02], [x1, y + 1.0, -0.02], 0xbfd6dc, GL); b.boxMM(x0, y + 1.0, -0.04, x1, y + 1.05, 0.03, 0xc9ced2, M); for (let x = x0; x <= x1 + 0.01; x += (x1 - x0) / Math.max(1, Math.round((x1 - x0) / 2.4))) d.boxMM(x - 0.02, y, -0.03, x + 0.02, y + 1.0, 0.02, 0xc9ced2, M); };

// ------------------------------------------------------------------ 1: a palazzo with a tower, arches and a tiled roof
export function palazzo(S, g, q) {
  const { b, d } = S, bx = boxer(g), W = pickn([0xf3dcb0, 0xf6e7cb, 0xefc9a2, 0xf5d9c0], q), roof = pickn([0xb5573a, 0xa84c32, 0xc06a45], q + 1), tr = 0xefe2c6, sh = pickn([0x3f5a4a, 0x5a3d28, 0x35506a], q + 2), rf = { col: roof, flag: F.ROOF, tin: false, eave: 0.9, t: 0.2 };
  bx(b, -21, 0, -7.6, 21, 0.35, 8, 0xe3cfa6, ST);
  bx(b, -13, 0.35, -6, 13, 7.6, 6, W, SC); for (const s of [-1, 1]) bx(b, s < 0 ? -21 : 13, 0.35, -4.6, s < 0 ? -13 : 21, 4.3, 5, shade(W, 0.98), SC);
  for (const [x, z] of [[-13, 6], [13, 6], [-13, -6], [13, -6]]) for (let k = 0; k < 12; k++) { const w = k % 2 ? 0.5 : 0.75; bx(d, x - (x > 0 ? w : 0) - 0.05 * Math.sign(x) * 0, 0.4 + k * 0.6, z > 0 ? z - w : z - 0.05, x + (x > 0 ? 0.05 : w), 0.94 + k * 0.6, z > 0 ? z + 0.05 : z + w, tr, ST); bx(d, x > 0 ? x : x - 0.05, 0.4 + k * 0.6, z > 0 ? z - w : z, x > 0 ? x + 0.05 : x, 0.94 + k * 0.6, z > 0 ? z : z + w, tr, ST); }
  bx(b, -13.12, 3.95, -6.12, 13.12, 4.2, 6.12, tr, ST, BT); bx(b, -13.2, 7.35, -6.2, 13.2, 7.62, 6.2, tr, ST, BT);
  hip(S, 26, 12, 7.62, 2.6, rf); for (const s of [-1, 1]) mv(S, s * 17, 0.2, () => hip(S, 8, 9.6, 4.3, 1.6, rf));
  // the entrance: a taller bay with a big arch, a loggia above it, and over that the tower
  bx(b, -3.4, 0.35, 6, 3.4, 8.2, 8, W, SC); bx(b, -3.55, 4.15, 7.9, 3.55, 4.4, 8.15, tr, ST, BT); bx(b, -3.6, 7.95, 5.9, 3.6, 8.25, 8.2, tr, ST, BT); mv(S, 0, 7, () => hip(S, 7, 3, 8.25, 1.2, { ...rf, eave: 0.6 }));
  mv(S, 0, 8, () => { arch(S, 0, 0.35, 2.6, 3.5, { col: 0x6a452c, flag: WD, fr: 0x3a2818 }); arch(S, 0, 4.75, 1.7, 2.7, { lit: true, col: 0x8f7044, flag: E }); for (const s of [-1, 1]) { arch(S, s * 2.2, 4.75, 1.0, 2.4); d.sphere(s * 1.85, 2.9, 0.22, 0.13, 0.2, 0.13, 8, 6, WARM, E); d.boxMM(s * 1.85 - 0.1, 3.05, 0, s * 1.85 + 0.1, 3.12, 0.34, DK, M); } iron(S, 0, 4.72, 5.6); });
  const tx = g * -9.5; b.boxMM(tx - 2.6, 7, -3, tx + 2.6, 13, 2.2, W, SC); b.boxMM(tx - 2.75, 10.1, -3.15, tx + 2.75, 10.35, 2.35, tr, ST, BT); b.boxMM(tx - 2.75, 12.8, -3.15, tx + 2.75, 13.05, 2.35, tr, ST, BT); mv(S, tx, -0.4, () => { hip(S, 5.2, 5.2, 13.05, 1.7, rf); walls(S, 5.2, 5.2, () => { for (const x of [-1.5, 0, 1.5]) arch(S, x, 10.6, 1.05, 1.95, { col: 0x3a2c22, flag: 255, bars: false }); }); }); S.col(tx - 2.6, -3, tx + 2.6, 2.2, 14, 'building', 7);
  // arched windows below, shutters above
  walls(S, 26, 12, (h, k) => { const n = Math.round(h * 2 / 3.6); for (let i = 0; i < n; i++) { const x = -h + (i + 0.5) * h * 2 / n; if (k === 0 && Math.abs(x) < 4) continue; if (k === 1 || k === 3) { win(S, x, 4.9, 1.1, 1.8, { trim: tr, shut: sh }); continue; } arch(S, x, 0.9, 1.5, 2.7, k === 2 ? { col: 0x2c4350 } : {}); win(S, x, 4.85, 1.15, 1.95, { trim: tr, shut: sh }); if (k === 0) iron(S, x, 4.78, 2.0); } });
  for (const s of [-1, 1]) mv(S, s * 17, 5, () => { if (s * g < 0) { garageDoor(S, -1.9, 3.2, 2.7, 0x6a452c); garageDoor(S, 1.9, 3.2, 2.7, 0x6a452c); } else for (const x of [-2.2, 0, 2.2]) arch(S, x, 0.9, 1.3, 2.5); }); for (const s of [-1, 1]) mv(S, s * 17, -4.6, () => { for (const x of [-2.2, 0, 2.2]) arch(S, x, 0.5, 1.5, 3, {}); }, PI);
  // behind: a loggia on columns
  bx(b, -9, 4.2, -9.6, 9, 4.5, -6, tr, ST, BT); for (let k = 0; k < 6; k++) columnAt(b, -8.6 + k * 3.44, -9.2, 0.35, 3.85, 0.24, 0xf3e6cc); bx(b, -9.4, 0, -10, 9.4, 0.35, -7.6, 0xe3cfa6, ST); balustrade(S, -9, -9.4, 9, -9.4, 4.5, 0xf3e6cc);
  if (KT.lod()) { d.push(mat(g * 11.2, 0, 6.02)); N.climber(d, 3, 6.4, q * 3 + 1, 0xe85a9a); d.pop(); d.push(mat(g * -11.4, 0, 6.02)); N.climber(d, 2.6, 4, q * 3 + 5, 0xe85a9a); d.pop(); }
  for (const s of [-1, 1]) { b.cyl(s * 4.5, 0.35, 9.2, 0.42, 0.7, 14, 0xb96a45, ST, 'y', 0.55); d.sphere(s * 4.5, 1.6, 9.2, 0.6, 0.75, 0.6, 9, 7, 0x3f7434, F.LEAF); }
  for (let k = 0; k < 2; k++) b.boxMM(-4 + k * 0.3, 0, 8, 4 - k * 0.3, 0.17 * (k + 1), 9.4 - k * 0.5, 0xe3cfa6, ST);
  col(S, g, -13, -6, 13, 6, 9.4); col(S, g, -3.4, 6, 3.4, 8, 8.8); col(S, g, -21, -4.6, -13, 5, 5.2); col(S, g, 13, -4.6, 21, 5, 5.2); S.light(0, 3, 9.6); S.light(g * 17, 3, 6.4); S.light(g * -17, 3, 6.4); return { w: 42, z0: -10, z1: 9.4, drive: g * -17 };
}

// ------------------------------------------------------------------ 2: six white columns and black shutters
export function colonnade(S, g, q) {
  const { b, d } = S, bx = boxer(g), W = pickn([0xfaf6ec, 0xf6efe2, 0xe9e4da], q), roof = pickn([0x4a4d55, 0x5a4a42, 0x3f474a], q + 1), sh = pickn([0x1f2a26, 0x23303f, 0x2a2622], q + 2), rf = { col: roof, flag: F.ROOF, tin: false, eave: 0.7, t: 0.2 };
  bx(b, -16.4, 0, -7.4, 16.4, 0.6, 7.4, 0xd8cfbe, F.BRICK); bx(b, -15, 0.6, -6, 15, 8.2, 6, W, WD); for (const s of [-1, 1]) { bx(b, s < 0 ? -23 : 15, 0, -4.4, s < 0 ? -15 : 23, 4.6, 4.4, W, WD); }
  bx(b, -15.3, 7.9, -6.3, 15.3, 8.5, 6.3, WHITE, 255, BT); if (KT.lod()) for (let x = -15; x < 15; x += 0.5) for (const z of [-6.3, 6.3]) d.boxMM(x, 7.72, z - (z < 0 ? 0 : 0.14), x + 0.24, 7.9, z + (z < 0 ? 0.14 : 0), WHITE); bx(b, -15.1, 4.3, -6.1, 15.1, 4.5, 6.1, WHITE, 255, BT);
  hip(S, 30, 12, 8.5, 2.9, rf); for (const x of [-8.5, 8.5]) mv(S, x, 3.9, () => { b.boxMM(-0.8, 8.9, -1.2, 0.8, 10.6, 0.9, W, WD); KT.gableZ(S, 1.7, 2.2, 10.6, 0.75, { col: roof, wall: W, tin: false, flag: F.ROOF, eave: 0.2, over: 0.15 }); mv(S, 0, 0.9, () => win(S, 0, 9.25, 0.9, 1.15, {})); });
  for (const x of [-12.6, 12.6]) { b.boxMM(x - 0.6, 7.5, -0.9, x + 0.6, 12.6, 0.3, 0xa8543f, F.BRICK); b.boxMM(x - 0.72, 12.6, -1.02, x + 0.72, 12.85, 0.42, 0xd8cfbe, ST); }
  for (const s of [-1, 1]) { const x = s * 19; b.boxMM(x - 4.2, 4.6, -4.6, x + 4.2, 4.85, 4.6, WHITE, 255, BT); balustrade(S, x - 4, 4.35, x + 4, 4.35, 4.85, WHITE); balustrade(S, x - 4, -4.35, x + 4, -4.35, 4.85, WHITE); balustrade(S, x + s * 4, -4.35, x + s * 4, 4.35, 4.85, WHITE); }
  // the portico
  bx(b, -8.6, 0, 6, 8.6, 0.6, 10.6, 0xe9e2d4, ST); for (let k = 0; k < 6; k++) columnAt(b, -7.6 + k * 3.04, 10, 0.6, 7.3, 0.42, WHITE); for (const s of [-1, 1]) b.boxMM(s * 7.6 - 0.4, 0.6, 6, s * 7.6 + 0.4, 7.9, 6.25, WHITE);
  b.boxMM(-8.5, 7.9, 6, 8.5, 8.9, 10.7, WHITE, 255, BT); b.boxMM(-8.8, 8.9, 5.8, 8.8, 9.15, 11, WHITE, 255, BT); mv(S, 0, 8.4, () => { const X = 8.8, H = 2.7, Z = 2.6; sheet(b, [-X, 9.15, Z], [0, 9.15 + H, Z], [0, 9.15 + H, -5], [-X, 9.15, -5], 0.2, roof, F.ROOF); sheet(b, [0, 9.15 + H, Z], [X, 9.15, Z], [X, 9.15, -5], [0, 9.15 + H, -5], 0.2, roof, F.ROOF); b.tri([-X + 0.7, 9.17, Z - 0.35], [X - 0.7, 9.17, Z - 0.35], [0, 9.0 + H, Z - 0.35], WHITE); b.cyl(0, 10.1, Z - 0.35, 0.5, 0.05, 20, sh, 255, 'z'); b.cyl(0, 10.1, Z - 0.3, 0.42, 0.03, 20, 0x8f7044, E, 'z'); });
  for (let k = 0; k < 4; k++) b.boxMM(-5 - k * 0.35, 0, 10.6 + k * 0.38, 5 + k * 0.35, 0.6 - 0.15 * k - 0.0, 10.98 + k * 0.38, 0xe9e2d4, ST); S.ramp(-5, 10.6, 0.6, 5, 12.1, 0); S.plat(-8.6, 6, 8.6, 10.6, 0.6);
  mv(S, 0, 6, () => { door(S, -0.62, 0.62, { w: 1.2, h: 2.7, col: sh }); door(S, 0.62, 0.62, { w: 1.2, h: 2.7, col: sh }); arch(S, 0, 2.75, 2.5, 1.9, { col: 0x8f7044, flag: E, trim: WHITE, fr: WHITE }); d.cyl(0, 5.2, 2.4, 0.02, 2.6, 6, 0xc9a75a, M); rbox(d, -0.3, 4.5, 2.1, 0.3, 5.25, 2.7, 0.06, WARM, E); d.boxMM(-0.36, 5.25, 2.04, 0.36, 5.32, 2.76, DK, M); railing(S, -3, 0.9, 3, 0.9, 4.6, { col: WHITE, y0: 4.4 }); b.boxMM(-3.1, 4.45, 0, 3.1, 4.6, 1.0, WHITE, 255, BT); win(S, 0, 4.7, 1.8, 2.6, { lit: true }); });
  walls(S, 30, 12, (h, k) => { const n = Math.round(h * 2 / 3.4); for (let i = 0; i < n; i++) { const x = -h + (i + 0.5) * h * 2 / n; if (k === 0 && Math.abs(x) < 2.6) continue; if ((k === 1 || k === 3) && true) { win(S, x, 5.2, 1.1, 1.9, { shut: sh }); continue; } win(S, x, 1.3, 1.25, 2.3, { shut: sh }); win(S, x, 5.1, 1.2, 2.0, { shut: sh }); } });
  for (const s of [-1, 1]) mv(S, s * 19, 4.4, () => { if (s * g < 0) { garageDoor(S, -1.9, 3.2, 2.7); garageDoor(S, 1.9, 3.2, 2.7); } else for (const x of [-2.4, 0, 2.4]) win(S, x, 1.1, 1.2, 2.3, { shut: sh }); }); for (const s of [-1, 1]) mv(S, s * 19, -4.4, () => { for (const x of [-2.4, 0, 2.4]) win(S, x, 0.6, 1.4, 2.9, {}); }, PI);
  // the back porch
  bx(b, -10, 0, -9.6, 10, 0.6, -6, 0xe9e2d4, ST); for (let k = 0; k < 7; k++) columnAt(b, -9.6 + k * 3.2, -9.2, 0.6, 3.6, 0.22, WHITE); b.boxMM(-10.2, 4.2, -9.8, 10.2, 4.6, -6, WHITE, 255, BT); balustrade(S, -10, -9.6, 10, -9.6, 4.6, WHITE);
  for (const s of [-1, 1]) for (const k of [0, 1, 2]) { d.sphere(s * (9.6 + k * 2.1), 0.75, 7.6, 0.85, 0.85, 0.85, 10, 7, 0x3a6b34, F.LEAF); }
  col(S, g, -15, -6, 15, 6, 10.6); col(S, g, -23, -4.4, -15, 4.4, 4.9); col(S, g, 15, -4.4, 23, 4.4, 4.9); for (let k = 0; k < 6; k++) S.col(-7.6 + k * 3.04 - 0.4, 9.6, -7.6 + k * 3.04 + 0.4, 10.4, 7.9, 'pole'); S.col(-8.8, 5.8, 8.8, 11, 11, 'deck', 7.9); S.light(0, 4.4, 8.6); S.light(g * 19, 3, 6); return { w: 46, z0: -9.8, z1: 12.2, drive: g * -19 };
}

// ------------------------------------------------------------------ 3: pavilions under steep shingle roofs, teak and stone
export function pavilions(S, g, q) {
  const { b, d } = S, bx = boxer(g), roof = pickn([0x6f5a48, 0x5c4c40, 0x7d6450], q), wall = pickn([0xf1e6d2, 0xe9dcc4, 0xf6efe0], q + 1), wood = 0x8a5a38, stone = 0x9d9284;
  bx(b, -21, 0, -8.6, 21, 0.45, 8.6, 0xcabda6, ST);
  const pav = (x, z, w, dp, h, rise, big) => mv(S, x, z, () => {
    b.boxMM(-w / 2, 0.45, -dp / 2, w / 2, h, dp / 2, wall, SC); hip(S, w, dp, h, rise, { col: roof, flag: F.ROOF, tin: false, eave: big ? 2.3 : 1.7, t: 0.22 }); if (KT.lod()) for (const s of [-1, 1]) for (let k = -w / 2 - 1; k <= w / 2 + 1; k += 1.1) d.boxMM(k - 0.05, h - 0.62, s * (dp / 2 + 0.9) - 0.9, k + 0.05, h - 0.46, s * (dp / 2 + 0.9) + 0.9, wood, WD, BT);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const X = sx * (w / 2 + (big ? 1.7 : 1.2)), Z = sz * (dp / 2 + (big ? 1.7 : 1.2)); b.boxMM(X - 0.13, 0.45, Z - 0.13, X + 0.13, h - 0.5, Z + 0.13, wood, WD); b.boxMM(X - 0.24, 0, Z - 0.24, X + 0.24, 0.9, Z + 0.24, stone, ST); }
    b.boxMM(-w / 2 - 0.06, 0.45, -dp / 2 - 0.06, w / 2 + 0.06, 1.15, dp / 2 + 0.06, stone, ST, NT);
    walls(S, w, dp, (e, k) => { if (big && k === 0) { panes(S, -e + 0.9, -1.5, 0.5, h - 0.9, 3, { fr: wood, mid: 0.72 }); panes(S, 1.5, e - 0.9, 0.5, h - 0.9, 3, { fr: wood, mid: 0.72 }); door(S, -0.6, 0.46, { w: 1.15, h: 2.9, col: wood, trim: wood }); door(S, 0.6, 0.46, { w: 1.15, h: 2.9, col: wood, trim: wood }); } else panes(S, -e + 1, e - 1, k === 2 ? 0.5 : 1.3, h - 0.9, Math.max(2, Math.round(e)), { fr: wood, mid: 0.72 }); });
  });
  pav(0, 0, 13, 12, 5.4, 4.6, true); pav(-g * 15, -1.4, 9, 9.6, 4.0, 3.4); pav(g * 15, 1.2, 9, 9.6, 4.0, 3.4);
  for (const s of [-1, 1]) { const a = s * 6.5, e = s * 10.5; b.boxMM(Math.min(a, e), 0.45, -1.6, Math.max(a, e), 3.1, 1.6, wall, SC); b.boxMM(Math.min(a, e) - 0.2, 3.1, -2.2, Math.max(a, e) + 0.2, 3.35, 2.2, wood, WD, BT); mv(S, (a + e) / 2, 1.6, () => panes(S, -1.7, 1.7, 0.5, 2.9, 3, { fr: wood })); }
  // still water either side of the way in, stepping stones, fire bowls
  for (const s of [-1, 1]) { const x0 = s < 0 ? -7.4 : 2.2, x1 = s < 0 ? -2.2 : 7.4; b.boxMM(x0 - 0.25, 0, 8.7, x1 + 0.25, 0.32, 12.6, stone, ST); b.quad([x0, 0.335, 12.35], [x1, 0.335, 12.35], [x1, 0.335, 8.95], [x0, 0.335, 8.95], 0x2f7f86, GL); for (let k = 0; k < 5; k++) d.cyl(x0 + 0.7 + rn(q + k) * (x1 - x0 - 1.4), 0.34, 9.4 + rn(q + k * 3) * 2.5, 0.24, 0.015, 9, 0x4f8a45, F.LEAF); b.cyl(s * 8.4, 0, 11, 0.5, 0.75, 14, stone, ST, 'y', 0.7); d.cyl(s * 8.4, 0.72, 11, 0.55, 0.05, 14, 0x2a2622); for (let k = 0; k < 4; k++) d.sphere(s * 8.4 + (rn(k) - 0.5) * 0.4, 0.95 + rn(k + 2) * 0.2, 11 + (rn(k + 5) - 0.5) * 0.4, 0.13, 0.3, 0.13, 7, 5, k % 2 ? 0xffb347 : 0xff7a2a, E); S.col(x0 - 0.25, 8.7, x1 + 0.25, 12.6, 0.4); S.col(s * 8.4 - 0.6, 10.4, s * 8.4 + 0.6, 11.6, 1); S.light(s * 8.4, 1.6, 11); }
  b.boxMM(-1.7, 0, 8.6, 1.7, 0.22, 13, 0xcabda6, ST);
  KT.banana(d, g * 10.6, 9.2, 3.6, q); KT.banana(d, -g * 9.8, 8.8, 3.2, q + 4); for (const [x, z] of [[-18, 9.4], [18, 9.6], [12, 10.4]]) N.agave(d, x, z, 1.2, q + x, 0x5d8f6a);
  S.col(-6.5, -6, 6.5, 6, 7.6, 'building'); for (const [x, z] of [[-g * 15, -1.4], [g * 15, 1.2]]) S.col(x - 4.5, z - 4.8, x + 4.5, z + 4.8, 5.6, 'building'); S.col(-10.5, -1.6, 10.5, 1.6, 3.35, 'building'); S.light(0, 3.6, 8); return { w: 44, z0: -9, z1: 13, drive: -g * 17 };
}

// ------------------------------------------------------------------ 4: an ocean liner that ran aground in 1938
export function liner(S, g, q) {
  const { b, d } = S, bx = boxer(g), W = pickn([0xfaf4ea, 0xf7e3dc, 0xe2efe9, 0xf8ecc6], q), ac = pickn([0x2f8f96, 0xe07a5a, 0x3f6fa0, 0xd8604f], q + 1), H = 7.4;
  bx(b, -19, 0, -7, 20.6, 0.35, 7.4, 0xe6ddcc, ST); bx(b, -12, 0.35, -6, 12, H, 6, W, SC, { top: true }); b.cyl(g * 12, 0.35, 0, 6, H - 0.35, 36, W, SC);
  bx(b, -19, 0, -4.6, -12, 3.7, 5.6, shade(W, 0.97), SC); bx(b, -19.3, 3.7, -4.9, -11.8, 4.0, 5.9, W, SC, BT); mv(S, 0, 5.6, () => garageDoor(S, g * -15.5, 5.2, 2.8, ac, 6));
  // ribbons of glass that run round the bow, fins between them
  for (const y of [1.3, 4.9]) { mv(S, 0, 6, () => panes(S, Math.min(g * -2.4, g * 12), Math.max(g * -2.4, g * 12), y, y + 1.5, 9, { fr: W })); mv(S, 0, -6, () => panes(S, Math.min(-g * -11, -g * 12), Math.max(-g * -11, -g * 12), y - (y < 2 ? 0.9 : 0), y + 1.5, 12, { fr: W }), PI); b.cyl(g * 12, y, 0, 6.05, 1.5, 36, 0x2c4350, GL, 'y', 6.05, false); if (KT.lod()) for (let k = 0; k <= 10; k++) { const a = -PI / 2 + k / 10 * PI, X = g * (12 + Math.cos(a) * 6.07), Z = Math.sin(a) * 6.07; d.boxMM(X - 0.05, y, Z - 0.05, X + 0.05, y + 1.5, Z + 0.05, W); } }
  for (const y of [0.95, 3.1, 3.6, 4.1, 6.7, 7.2]) { const o = y === 3.6 || y === 7.2 ? 0.55 : 0.16, c = y === 3.6 ? ac : W; bx(b, -12 - o * 0.3, y, -6 - o, 12, y + 0.16, 6 + o, c, SC, BT); b.cyl(g * 12, y, 0, 6 + o, 0.16, 36, c, SC); }
  // the bridge on top, portholes, a mast and a stair tower with glass bricks
  bx(b, -4, H, -3.6, 8, H + 2.9, 3, W, SC); b.cyl(g * 8, H, -0.3, 3.3, 2.9, 28, W, SC); bx(b, -4.3, H + 2.9, -4, 8, H + 3.1, 3.4, W, SC, BT); b.cyl(g * 8, H + 2.9, -0.3, 3.7, 0.2, 28, ac, SC); mv(S, 0, 3, () => panes(S, Math.min(-g * 3, g * 8), Math.max(-g * 3, g * 8), H + 0.9, H + 2.2, 7, { fr: W })); b.cyl(g * 8, H + 0.9, -0.3, 3.34, 1.3, 28, 0x2c4350, GL, 'y', 3.34, false);
  bx(b, -10.4, 0.35, 5, -5.4, 12.4, 8.4, W, SC); for (const s of [-1, 1]) bx(b, -7.9 + s * 1.1 - 0.12, 0.35, 8.4, -7.9 + s * 1.1 + 0.12, 13.4, 8.9, ac, SC); bx(b, -8.7, 3.6, 8.38, -7.1, 11.8, 8.46, 0x9fb9a8, E); if (KT.lod()) for (let k = 0; k < 20; k++) bx(d, -8.75, 3.6 + k * 0.41, 8.46, -7.05, 3.65 + k * 0.41, 8.5, W); bx(b, -8.6, 0.35, 8.38, -7.2, 2.9, 8.5, 0x3a3028, 255); bx(b, -8.45, 0.35, 8.44, -7.35, 2.75, 8.54, ac, WD); d.cyl(g * -7.9, 1.75, 8.54, 0.26, 0.04, 18, WARM, E, 'z');
  b.cyl(g * -7.9, 3.0, 8.6, 2.5, 0.22, 28, W, SC); b.cyl(g * -7.9, 3.06, 8.6, 2.56, 0.08, 28, ac, 255); for (const s of [-1, 1]) b.cyl(g * -7.9 + s * 1.7, 0.35, 10.2, 0.09, 2.65, 10, 0xd9dcdc, M);
  mv(S, 0, 6, () => { for (const y of [2.05, 5.65]) { b.cyl(g * -3.9, y, 0, 0.62, 0.06, 24, ac, 255, 'z'); b.cyl(g * -3.9, y, 0.06, 0.5, 0.03, 24, 0x8f7044, E, 'z'); } }); d.cyl(g * 3, H + 3.1, -1, 0.07, 6, 8, 0xe9e6dc, M, 'y', 0.03); d.boxMM(g * 3 - 1.4, H + 6.8, -1.04, g * 3 + 1.4, H + 6.88, -0.96, 0xe9e6dc, M); for (const s of [-1, 1]) rod(d, [g * 3, H + 8.8, -1], [g * 3 + s * 7, H + 1, -1], 0.02, 0xe9e6dc, M);
  // the deck rail: three bars, like a ship's
  { const R = [[g * -5, 5.7], [g * 12, 5.7]]; for (let k = 0; k <= 12; k++) { const a = PI / 2 - k / 12 * PI; R.push([g * (12 + Math.cos(a) * 5.7), Math.sin(a) * 5.7]); } R.push([g * -11.7, -5.7], [g * -11.7, 4.8]); for (let i = 1; i < R.length; i++) for (const y of [0.4, 0.7, 1.0]) rod(d, [R[i - 1][0], H + y, R[i - 1][1]], [R[i][0], H + y, R[i][1]], 0.035, 0xf2efe6, M); for (const p of R) d.cyl(p[0], H, p[1], 0.03, 1.02, 6, 0xf2efe6, M); }
  mv(S, g * -12, -2, () => win(S, 0, 4.8, 1.6, 1.6, { trim: W }), -g * PI / 2);
  col(S, g, -12, -6, 15.5, 6, H); S.col(Math.min(g * 15.5, g * 17.8), -3.6, Math.max(g * 15.5, g * 17.8), 3.6, H, 'building'); col(S, g, -19, -4.6, -12, 5.6, 4); col(S, g, -4, -3.6, 11, 3, H + 3); col(S, g, -10.4, 5, -5.4, 8.4, 12.4); S.light(g * -7.9, 2.8, 9.6); S.light(g * 5, 3.3, 7.4); return { w: 40, z0: -7, z1: 11, drive: g * -15.5 };
}
export const STYLES = [glassHouse, palazzo, colonnade, pavilions, liner];
void OAKC; void text; void textPx;
