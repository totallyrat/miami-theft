// Gym equipment, and a whole gym laid out in any room: the towers' resident gyms, the bases, Tony's place. One design,
// another colour each time. Drawn in the builder's current frame; the spots come back in that frame too.
import { F } from './models.js';
import { at, rbox, plant } from './furniture.js';
import * as K from './inkit.js';

const BLK = 0x17181c, CHR = 0xc3c8ce;
const box = (b, x0, y0, z0, x1, y1, z1, c, f = 255) => b.boxMM(x0, y0, z0, x1, y1, z1, c, f, { bottom: true });
export function treadmill(b, x, z, c) { // you run towards +z
  at(b, x, 0, z, 0, () => {
    rbox(b, -0.45, 0.02, -1.0, 0.45, 0.2, 0.95, 0.04, BLK); box(b, -0.33, 0.2, -0.95, 0.33, 0.215, 0.7, 0x2c2d33, F.RUBBER); for (const s of [-1, 1]) { box(b, s * 0.39 - 0.05, 0.2, -0.95, s * 0.39 + 0.05, 0.225, 0.75, c); b.cyl(s * 0.41, 0.2, 0.78, 0.035, 1.1, 10, CHR, F.METAL); box(b, s * 0.41 - 0.025, 0.98, 0.05, s * 0.41 + 0.025, 1.03, 0.8, BLK, F.RUBBER); }
    rbox(b, -0.42, 1.14, 0.72, 0.42, 1.62, 0.8, 0.03, BLK); box(b, -0.34, 1.24, 0.712, 0.34, 1.56, 0.722, 0x123a4a, F.EMIT); for (let i = 0; i < 6; i++) box(b, -0.28 + i * 0.1, 1.28, 0.708, -0.22 + i * 0.1, 1.33 + ((i * 5) % 4) * 0.05, 0.714, c, F.EMIT);
  });
}
export function bench(b, x, z, c) { // bench press, bar over the -z end
  at(b, x, 0, z, 0, () => {
    rbox(b, -0.17, 0.38, -0.95, 0.17, 0.48, 0.85, 0.04, c, F.CLOTH); for (const e of [-0.7, 0.6]) { box(b, -0.24, 0, e - 0.04, 0.24, 0.05, e + 0.04, BLK, F.METAL); box(b, -0.04, 0.05, e - 0.04, 0.04, 0.38, e + 0.04, BLK, F.METAL); }
    for (const s of [-1, 1]) { box(b, s * 0.55 - 0.035, 0, -0.98, s * 0.55 + 0.035, 1.24, -0.9, BLK, F.METAL); box(b, s * 0.55 - 0.03, 1.08, -0.9, s * 0.55 + 0.03, 1.13, -0.8, CHR, F.METAL); }
    b.cyl(-0.98, 1.16, -0.86, 0.016, 1.96, 8, CHR, F.METAL, 'x'); for (const s of [-1, 1]) for (const [o, r, col] of [[0.74, 0.225, BLK], [0.8, 0.225, c], [0.86, 0.16, BLK]]) b.cyl(s * o - 0.022, 1.16, -0.86, r, 0.044, 22, col, F.RUBBER, 'x');
  });
}
export function bag(b, x, z, H, c) { for (let k = 0; k < 4; k++) at(b, x, 0, z, k * Math.PI / 2, () => { box(b, 0.12, 2.06, -0.008, 0.136, 2.36, 0.008, CHR, F.METAL); }); b.cyl(x, 2.36, z, 0.02, H - 2.36, 8, CHR, F.METAL); b.cyl(x, 0.72, z, 0.2, 1.34, 20, c, F.CLOTH); for (const y of [0.72, 1.92]) b.cyl(x, y, z, 0.205, 0.14, 20, BLK, F.CLOTH); b.cyl(x, 2.06, z, 0.2, 0.03, 20, BLK, F.CLOTH, 'y', 0.12); }
export function dumbbells(b, x, z, a, w, c) { at(b, x, 0, z, a, () => { for (const s of [-1, 1]) box(b, s * w / 2 - 0.04, 0, 0.02, s * w / 2 + 0.04, 1.06, 0.5, BLK, F.METAL); [0.28, 0.62, 0.96].forEach((y, r) => { box(b, -w / 2, y - 0.03, 0.06, w / 2, y, 0.48, 0x33353c, F.METAL); const n = Math.floor(w / 0.42); for (let i = 0; i < n; i++) { const X = -w / 2 + (i + 0.5) * w / n, q = 0.045 + (2 - r) * 0.018 + i * 0.002; b.cyl(X, y + q, 0.14, 0.015, 0.26, 8, CHR, F.METAL, 'z'); for (const e of [0.1, 0.34]) b.cyl(X, y + q, e, q, 0.1, 12, i % 4 === 1 ? c : 0x24252b, F.RUBBER, 'z'); } }); }); }
export function squatRack(b, x, z, a, c) { at(b, x, 0, z, a, () => { for (const s of [-1, 1]) for (const e of [-0.6, 0.5]) box(b, s * 0.6 - 0.04, 0, e - 0.04, s * 0.6 + 0.04, 2.35, e + 0.04, BLK, F.METAL); for (const s of [-1, 1]) { box(b, s * 0.6 - 0.04, 2.27, -0.6, s * 0.6 + 0.04, 2.35, 0.5, c, F.METAL); box(b, s * 0.6 - 0.03, 0.72, -0.6, s * 0.6 + 0.03, 0.78, 0.5, c, F.METAL); box(b, s * 0.6 - 0.03, 1.4, 0.54, s * 0.6 + 0.03, 1.46, 0.66, CHR, F.METAL); } for (const e of [-0.6, 0.5]) box(b, -0.6, 2.27, e - 0.04, 0.6, 2.35, e + 0.04, c, F.METAL);
  b.cyl(-1.08, 1.5, 0.6, 0.016, 2.16, 8, CHR, F.METAL, 'x'); for (const s of [-1, 1]) for (const [o, r, col] of [[0.82, 0.225, c], [0.88, 0.225, BLK]]) b.cyl(s * o - 0.022, 1.5, 0.6, r, 0.044, 22, col, F.RUBBER, 'x'); box(b, -1.2, 0.0, -0.9, 1.2, 0.03, 1.9, 0x2a2b31, F.RUBBER); for (const s of [-1, 1]) for (let k = 0; k < 2; k++) b.cyl(s * 0.66 - (s < 0 ? 0.12 : 0), 0.5 + k * 0.5, -0.6, 0.2, 0.12, 18, k ? c : BLK, F.RUBBER, 'x'); }); }
export function bike(b, x, z, a, c) { at(b, x, 0, z, a, () => { for (const e of [-0.45, 0.45]) box(b, -0.26, 0, e - 0.04, 0.26, 0.07, e + 0.04, BLK, F.METAL); box(b, -0.035, 0.07, -0.45, 0.035, 0.16, 0.45, BLK, F.METAL); b.cyl(-0.03, 0.38, 0.28, 0.25, 0.06, 24, c, F.METAL, 'x'); box(b, -0.035, 0.16, -0.24, 0.035, 0.86, -0.17, BLK, F.METAL); rbox(b, -0.11, 0.86, -0.36, 0.11, 0.93, -0.06, 0.03, 0x24252b, F.CLOTH); box(b, -0.035, 0.6, 0.24, 0.035, 1.12, 0.31, BLK, F.METAL); box(b, -0.24, 1.1, 0.2, 0.24, 1.14, 0.26, BLK, F.RUBBER); rbox(b, -0.13, 1.16, 0.28, 0.13, 1.34, 0.31, 0.01, BLK); box(b, -0.11, 1.18, 0.275, 0.11, 1.32, 0.281, 0x123a4a, F.EMIT); }); }
export function mirrors(b, w, y0, y1, c) { const n = Math.max(1, Math.round(w / 1.8)), s = w / n; for (let i = 0; i < n; i++) { box(b, -w / 2 + i * s + 0.01, y0, 0.01, -w / 2 + (i + 1) * s - 0.01, y1, 0.02, 0x9fb2be, F.METAL); } box(b, -w / 2, y1 + 0.03, 0, w / 2, y1 + 0.09, 0.05, c, F.EMIT); box(b, -w / 2, y0 - 0.06, 0, w / 2, y0 - 0.02, 0.04, BLK, F.METAL); }

// the whole room. o = { col, wall, floor, n treadmills, shell: true draws the floor and walls' trim too }
export function gymRoom(b, x0, z0, x1, z1, H, o = {}) {
  const c = o.col || 0xff4f9a, W = x1 - x0, zc = (z0 + z1) / 2, spots = [], solids = [], sp = (type, stat, label, x, z, yaw, e) => spots.push(Object.assign({ k: 'gym', type, stat, label, x, z, yaw, r: 1.2 }, e)), so = (a0, b0, a1, b1, h) => solids.push([a0, b0, a1, b1, h]);
  // rubber tiles with a coloured lifting zone, mirrors down one side, light lines overhead
  K.checker(b, x0, z0, x1, z1, 1.5, 0x2b2c32, 0x303138, F.RUBBER, 0.022); K.floor(b, x0 + W * 0.52, z0 + 1, x1 - 1, z1 - 4.2, 0.03, K.shade(c, 0.34), F.RUBBER); K.border(b, x0 + W * 0.52, z0 + 1, x1 - 1, z1 - 4.2, 0.09, c, 255, 0.034);
  for (let i = 0; i < 3; i++) { const z = z0 + (i + 0.5) * (z1 - z0) / 3; b.boxMM(x0 + 0.8, H - 0.12, z - 0.07, x1 - 0.8, H - 0.05, z + 0.07, 0xf4f2ff, F.EMIT, { bottom: true }); b.boxMM(x0 + 0.8, H - 0.06, z + 0.55, x1 - 0.8, H - 0.03, z + 0.59, c, F.EMIT, { bottom: true }); }
  K.onWall(b, x1, zc, -Math.PI / 2, () => mirrors(b, (z1 - z0) - 1.2, 0.5, Math.min(H - 0.7, 2.7), c)); K.onWall(b, x0, zc, Math.PI / 2, () => { box(b, -(z1 - z0) / 2, 0, 0, (z1 - z0) / 2, 1.1, 0.02, 0x24252b); box(b, -(z1 - z0) / 2, 1.1, 0, (z1 - z0) / 2, 1.16, 0.03, c, F.EMIT); K.word(b, o.word || 'NO DAYS OFF', 0, 1.62, 0.03, Math.min(7, (z1 - z0) * 0.6), 0.6, c, true); });
  const n = o.n || Math.min(5, Math.floor((W - 3) / 1.7)); // cardio row, looking out
  for (let i = 0; i < n; i++) { const x = x0 + 1.9 + i * 1.7, z = z1 - 2.1; if (i === n - 1 && n > 2) { bike(b, x, z, 0, c); so(x - 0.3, z - 0.5, x + 0.3, z + 0.5, 1.1); continue; } treadmill(b, x, z, c); so(x - 0.45, z + 0.6, x + 0.45, z + 0.9, 1.5); sp('run', 'sta', 'Run on the treadmill (stamina)', x, z - 0.2, 0, { r: 1, lift: 0.22 }); }
  for (let i = 0; i < 2; i++) { const x = x0 + W * 0.64 + i * 2.5, z = zc - 0.4; if (x > x1 - 2.2) break; bench(b, x, z, c); so(x - 0.62, z - 1.0, x + 0.62, z - 0.8, 1.3); sp('bench', 'str', 'Bench press (strength)', x + 0.8, z + 0.2, 0, { lie: [x, z + 0.75], r: 1.1, lift: 0.5 }); }
  for (let i = 0; i < 2; i++) { const x = x0 + 1.9 + i * 2.1, z = zc - 0.6; bag(b, x, z, H, i ? 0x24252b : c); so(x - 0.2, z - 0.2, x + 0.2, z + 0.2, 2.1); sp('punch', 'str', 'Hit the bag (strength)', x, z + 0.8, Math.PI, { r: 1 }); }
  { const z = z0 + (z1 - z0) * 0.3, w = Math.min(3.4, (z1 - z0) * 0.4); dumbbells(b, x1 - 0.05, z, -Math.PI / 2, w, c); so(x1 - 0.55, z - w / 2, x1, z + w / 2, 1); sp('curl', 'str', 'Dumbbell curls (strength)', x1 - 1.4, z, Math.PI / 2, { r: 1.4 }); }
  { const x = x0 + 2.0, z = z0 + 1.1; squatRack(b, x, z, 0, c); so(x - 0.65, z - 0.65, x + 0.65, z + 0.1, 2.3); sp('squat', 'sta', 'Squats (stamina)', x, z + 1.3, Math.PI, { r: 1.4 }); }
  // kettlebells, balls, mats, water, towels
  for (let i = 0; i < 5; i++) { const x = x0 + W * 0.36 + i * 0.32; b.sphere(x, 0.13, z0 + 0.5, 0.1 + i * 0.008, 0.1 + i * 0.008, 0.1 + i * 0.008, 12, 8, i % 2 ? c : BLK, F.METAL); b.cyl(x - 0.05, 0.27, z0 + 0.5, 0.016, 0.1, 8, BLK, F.METAL, 'x'); }
  b.sphere(x0 + 0.6, 0.36, zc + 1.6, 0.35, 0.35, 0.35, 20, 14, c, F.CLOTH); b.sphere(x0 + 0.55, 0.3, zc + 2.5, 0.29, 0.29, 0.29, 20, 14, 0x35c6b4, F.CLOTH);
  at(b, x1 - 0.32, 0, z1 - 0.9, -Math.PI / 2, () => { rbox(b, -0.18, 0, -0.16, 0.18, 0.95, 0.16, 0.03, 0xe9ebee); b.cyl(0, 0.95, 0, 0.13, 0.4, 16, 0x8fc6e8, F.GLASS); box(b, -0.08, 0.66, 0.16, 0.08, 0.78, 0.2, 0x3a3f46); }); plant(b, x0 + 0.5, 0, z0 + 0.5, { kind: 1, h: 1.3, pot: K.shade(c, 0.7) });
  return { spots, solids };
}
