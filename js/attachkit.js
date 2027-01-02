// What you can fit to your guns (attach.js is the bar you do it in, storebuy.js the shop that sells it).
// One thing per place on the gun (muzzle, sight, magazine, under the barrel, rounds), so you choose for the moment:
// a suppressor to stay unnoticed, or a long barrel for reach.
//  * gunOf(id): the gun as it is in YOUR hands, everybody else's guns are the plain ones in weapons.js
//  * calm(c): somebody who would fight you but has no idea you're there (one quiet shot and they're down, no alarm)
//  * attachGeo(gun, id): what it looks like, sat where it belongs in the same space as weaponGeo (characters.js)
import * as THREE from './three.js';
import { G } from './game.js';
import { GeoBuilder, F } from './models.js';
import { WEAPONS } from './weapons.js';

const ALL4 = ['pistol', 'smg', 'shotgun', 'rifle'];
export const SLOT = { muz: 'Muzzle', top: 'Sight', mag: 'Magazine', und: 'Under the barrel', rnd: 'Rounds' };
// the order is what goes over the network (one bit each): new ones at the end
export const ATT = [
  { id: 'sup', slot: 'muz', name: 'Suppressor', say: 'Quiet', fits: ALL4, price: 1400, text: 'For staying unnoticed. Guards and police don\'t hear your shots, and one who hasn\'t noticed you goes down at once without raising the alarm. Costs a little range and damage.' },
  { id: 'brl', slot: 'muz', name: 'Long barrel', say: 'Long barrel', fits: ALL4, price: 1000, text: 'For wide open streets. Reaches 40% further and hits 15% harder.' },
  { id: 'dot', slot: 'top', name: 'Red dot sight', say: 'Red dot', fits: ALL4, price: 500, text: 'For every day. Your shots land twice as close together.' },
  { id: 'scope', slot: 'top', name: 'Scope', say: 'Scope', fits: ['smg', 'rifle'], price: 1600, text: 'For rooftops and long roads. Zooms in while you aim, and the gun reaches 60% further.' },
  { id: 'mag', slot: 'mag', name: 'Extended magazine', short: 'Extended', say: 'More rounds', fits: ALL4, price: 800, text: 'For long fights. A lot more rounds before you have to reload, but reloading takes a little longer.' },
  { id: 'fast', slot: 'mag', name: 'Quick magazine', short: 'Quick mag', say: 'Quick reload', fits: ALL4, price: 600, text: 'For when there are more of them than of you. Reload in half the time.' },
  { id: 'grip', slot: 'und', name: 'Foregrip', say: 'Steady', fits: ['smg', 'shotgun', 'rifle'], price: 650, text: 'For holding the trigger down. The gun stays steady, and you walk faster while you aim.' },
  { id: 'laser', slot: 'und', name: 'Laser', say: 'Laser', fits: ALL4, price: 550, text: 'For shooting from cars and bikes and on the run. Shows where the shot will land, and it gets there.' },
  { id: 'sens', slot: 'und', name: 'Heat sensor', say: 'Heat sensor', fits: ALL4, price: 2200, text: 'For sneaking. Shows people through walls, up to 30 meters away, as long as the gun is in your hand.' },
  { id: 'ap', slot: 'rnd', name: 'Armor-piercing rounds', short: 'Piercing', say: 'Armor-piercing', fits: ['pistol', 'smg', 'rifle'], price: 900, text: 'For chases. More than twice the damage to cars, and body armor hardly helps against them. A little weaker against people without armor.' },
  { id: 'slug', slot: 'rnd', name: 'Slugs', say: 'Slugs', fits: ['shotgun'], price: 700, text: 'For distance. One heavy slug instead of a cloud of pellets: three times the range, but you have to aim.' },
  { id: 'track', slot: 'top', name: 'Tracking sight', say: 'Tracking', fits: ['rpg'], price: 9000, text: 'For helicopters. The rocket follows whatever vehicle you had in your sights.' },
];
const BY = {}; for (const a of ATT) BY[a.id] = a;
export const attOf = (id) => BY[id];
export const fitsOn = (wid) => ATT.filter((a) => a.fits.includes(wid));
const COST = { pistol: 1, smg: 1.5, shotgun: 1.5, rifle: 2.2, rpg: 1 };
export const attPrice = (wid, id) => Math.round(BY[id].price * COST[wid] / 50) * 50;
const BIG = { pistol: 20, smg: 50, shotgun: 10, rifle: 50 }, ZOOM = { smg: 2, rifle: 3.2 };
export const isGun = (id) => !!(WEAPONS[id] && !WEAPONS[id].melee && !WEAPONS[id].mounted);

// ---------------------------------------------------------------- what you own and what's on
export const owned = () => { const i = G.save.data.inv; return i.att || (i.att = {}); };
export const ownsAtt = (wid, id) => { const a = owned()[wid]; return !!a && a[id] !== undefined; };
export const attOn = (wid, id) => { const a = owned()[wid]; return !!a && a[id] === 1; };
const NONE = [];
export function onOf(wid) { const a = G.save && G.save.data.inv.att && G.save.data.inv.att[wid]; if (!a) return NONE; const l = ATT.filter((q) => a[q.id] === 1); return l.length ? l.map((q) => q.id) : NONE; }
// online: which ones are on as one number, and back again
export const maskOf = (wid) => { let m = 0; ATT.forEach((a, i) => { if (attOn(wid, a.id)) m |= 1 << i; }); return m; };
const lists = new Map();
export const listOf = (m) => { m |= 0; if (!m) return null; let l = lists.get(m); if (!l) lists.set(m, (l = ATT.filter((a, i) => m & (1 << i)).map((a) => a.id))); return l; };

const made = new Map();
export const gunOf = (wid) => build(wid, WEAPONS[wid] ? onOf(wid) : NONE);
export const with1 = (wid, id) => build(wid, [id]); // (with only this on it: the shop)
function build(wid, on) {
  const w = WEAPONS[wid]; if (!on.length) return w;
  const key = wid + on.join(); let g = made.get(key); if (g) return g;
  const has = (id) => on.includes(id);
  g = Object.assign({}, w, { aimK: 1, moveK: 1, zoom: 1 });
  if (has('sup')) { g.quiet = true; g.range *= 0.85; g.dmg *= 0.92; }
  if (has('brl')) { g.range *= 1.4; g.dmg *= 1.15; }
  if (has('slug')) { g.slug = true; g.pellets = 1; g.dmg *= 6.6; g.range *= 3; g.spread = 0.014; }
  if (has('dot')) g.aimK *= 0.5;
  if (has('scope')) { g.aimK *= 0.3; g.range *= 1.6; g.zoom = ZOOM[wid]; }
  if (has('mag')) { g.mag = BIG[wid]; g.reload *= 1.2; }
  if (has('fast')) g.reload *= 0.5;
  if (has('grip')) { g.aimK *= 0.6; g.walk = 3.5; if (wid === 'shotgun') g.rate *= 1.2; }
  if (has('laser')) { g.moveK = 0.4; g.laser = true; }
  if (has('sens')) g.sens = true;
  if (has('ap')) { g.ap = true; g.dmg *= 0.88; }
  if (has('track')) g.track = true;
  g.reloadK = g.reload / w.reload; g.sharp = has('dot') || has('scope') || has('laser');
  made.set(key, g); return g;
}
// how wide the shots go, for how you're standing right now
export function steady(g, P) {
  let k = (P.aimTarget ? 0.6 : 1) * (g.aimK || 1); const c = P.char;
  if (g.moveK) k *= c.vehicle || G.ride && G.ride.active || Math.hypot(c.vx, c.vz) > 2 ? g.moveK : Math.sqrt(g.moveK);
  return k;
}

// somebody who came to fight, or is paid to keep you out, and hasn't got a clue yet
export function calm(c) {
  if (!c || c.isPlayer || c.dead || c.vehicle || c.invulnerable || c.pose.aim || c.health > 240 || G.hurt.civ(c)) return false;
  if (c.estOwner !== undefined) { const r = G.estates.runs.get(c.estI); return !!r && !r.alarm; } // (a guard on somebody else's game)
  const B = c.brain; if (!B || c.remote || c.npcProxy) return false;
  const r = B.r || (B.mgr && (B.mgr.run || B.mgr.job));
  if (B.alert || B.group && B.group.alert || r && (r.alarm || r.loud || r.exposed)) return false;
  return !(c.isCop && G.police.stars > 0);
}

// ---------------------------------------------------------------- what they look like
// where things go on each gun: x, y, z (and how thick the barrel is)
const AT = {
  pistol: { muz: [-0.003, 0.079, 0.143, 0.009], top: [-0.003, 0.094, -0.012], und: [-0.003, 0.055, 0.108], mag: [0, -0.028, -0.022] },
  smg: { muz: [0, 0.012, 0.273, 0.0125], top: [0, 0.052, 0.075], und: [0, -0.021, 0.178], grip: [0, -0.021, 0.172], mag: [0, -0.22, -0.011] },
  shotgun: { muz: [0, 0.026, 0.617, 0.014], top: [0, 0.045, 0.075], und: [0, -0.019, 0.515], grip: [0, -0.027, 0.38], mag: [0, -0.004, 0.55] },
  rifle: { muz: [0.0045, 0.156, 0.592, 0.0105], top: [0.004, 0.2, 0.125], und: [0.004, 0.146, 0.415], grip: [0.004, 0.146, 0.335], mag: [0.004, -0.116, 0.2] },
  rpg: { top: [-0.075, 0.07, 0.12] },
};
const LEN = { sup: { pistol: 0.13, smg: 0.16, shotgun: 0.2, rifle: 0.2 }, brl: { pistol: 0.075, smg: 0.12, shotgun: 0.17, rifle: 0.16 } };
// how much further out the shot leaves the gun
export const muzzleOut = (l, wid) => { if (!l) return 0; const k = l.includes('sup') ? 'sup' : l.includes('brl') ? 'brl' : null; return k ? LEN[k][wid] || 0 : 0; };
export const hasShape = (id) => id !== 'ap' && id !== 'slug'; // (rounds are inside the gun: you only see them in the shop)
const K0 = 0x15161a, K1 = 0x24262c, K2 = 0x3b3f47, M = F.METAL, BT = { bottom: true };
const box = (b, x, y, z, w, h, d, c, f = 255) => b.boxMM(x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, c, f, BT);
export function attachGeo(wid, id) {
  const b = new GeoBuilder(), A = AT[wid], [x, y, z, r] = A[id === 'grip' && A.grip ? 'grip' : BY[id].slot] || [0, 0, 0];
  switch (id) {
    case 'sup': {
      const L = LEN.sup[wid], R = r + (wid === 'pistol' ? 0.0055 : 0.0075);
      b.cyl(x, y, z - 0.006, R * 0.8, 0.014, 20, K2, M, 'z'); b.cyl(x, y, z + 0.008, R, L - 0.012, 22, K0, M, 'z'); b.cyl(x, y, z + L - 0.004, R * 0.93, 0.005, 22, K2, M, 'z'); b.cyl(x, y, z + L + 0.0006, r * 0.55, 0.001, 14, 0x020203, 255, 'z');
      for (let i = 0; i < 5; i++) b.cyl(x, y, z + 0.016 + i * 0.007, R * 1.03, 0.003, 22, K1, M, 'z'); break; }
    case 'brl': {
      const L = LEN.brl[wid]; b.cyl(x, y, z - 0.004, r * 1.05, L - 0.03, 20, K1, M, 'z'); b.cyl(x, y, z + L - 0.05, r * 1.55, 0.05, 20, K2, M, 'z');
      for (let i = 0; i < 3; i++) b.boxMM(x - r * 1.6, y - r * 0.55, z + L - 0.043 + i * 0.014, x + r * 1.6, y + r * 0.55, z + L - 0.036 + i * 0.014, 0x060608, 255, BT); b.cyl(x, y, z + L + 0.0006, r * 0.75, 0.001, 14, 0x020203, 255, 'z'); break; }
    case 'dot': {
      const s = wid === 'pistol' ? 0.82 : 1, W = 0.03 * s; box(b, x, y, z, W * 0.9, 0.009 * s, 0.046 * s, K1, M); const y0 = y + 0.009 * s, H = 0.03 * s;
      for (const q of [-1, 1]) box(b, x + q * W / 2, y0, z + 0.012, 0.0032, H, 0.014, K0, M); box(b, x, y0 + H, z + 0.012, W + 0.0032, 0.0032, 0.014, K0, M);
      b.boxMM(x - W / 2 + 0.001, y0, z + 0.011, x + W / 2 - 0.001, y0 + H, z + 0.0125, 0x7a2a3a, F.GLASS, BT); b.boxMM(x - 0.0013, y0 + H * 0.5 - 0.0013, z + 0.0095, x + 0.0013, y0 + H * 0.5 + 0.0013, z + 0.0105, 0xff2030, F.EMIT, BT); box(b, x, y0, z - 0.014, 0.008, 0.005, 0.008, K2); break; }
    case 'scope': {
      const s = wid === 'smg' ? 0.8 : 1, yc = y + 0.034 * s, L = 0.2 * s, z0 = z - L * 0.45; for (const q of [-0.045, 0.045]) { box(b, x, y, z + q * s, 0.014, 0.024 * s, 0.014, K2, M); b.cyl(x, yc, z + q * s - 0.007, 0.0172 * s, 0.014, 20, K2, M, 'z'); }
      b.cyl(x, yc, z0, 0.0145 * s, L, 22, K0, M, 'z'); b.cyl(x, yc, z0 - 0.004, 0.0185 * s, 0.04 * s, 22, K0, M, 'z', 0.0165 * s); b.cyl(x, yc, z0 + L - 0.03 * s, 0.016 * s, 0.05 * s, 22, K0, M, 'z', 0.0225 * s);
      b.cyl(x, yc + 0.012 * s, z, 0.0075 * s, 0.014 * s, 14, K2, M); b.cyl(x + 0.012 * s, yc, z, 0.0075 * s, 0.014 * s, 14, K2, M, 'x'); b.cyl(x, yc, z0 + L + 0.0202 * s, 0.0205 * s, 0.001, 22, 0x3a6ea8, M, 'z'); b.cyl(x, yc, z0 - 0.005, 0.0155 * s, 0.001, 22, 0x14202c, M, 'z'); break; }
    case 'mag': {
      if (wid === 'pistol') { box(b, x, y - 0.036, z, 0.017, 0.037, 0.046, K0, M); box(b, x, y - 0.041, z, 0.021, 0.006, 0.052, K2); } else if (wid === 'smg') { box(b, x, y - 0.1, z, 0.0235, 0.1, 0.034, K0, M); box(b, x, y - 0.106, z, 0.027, 0.008, 0.04, K2); for (let i = 0; i < 3; i++) b.boxMM(x - 0.0125, y - 0.085 + i * 0.026, z - 0.014, x + 0.0125, y - 0.078 + i * 0.026, z + 0.014, K2, 255, BT); }
      else if (wid === 'shotgun') { b.cyl(x, y, z, 0.0155, 0.11, 18, K0, M, 'z'); b.cyl(x, y, z + 0.11, 0.0175, 0.014, 18, K2, M, 'z'); box(b, x, y - 0.016, z + 0.03, 0.03, 0.06, 0.012, K2, M); }
      else { let py = y + 0.012, pz = z; for (let i = 0; i < 4; i++) { b.push(new THREE.Matrix4().makeTranslation(x, py, pz).multiply(new THREE.Matrix4().makeRotationX(-0.16 - i * 0.1))); b.boxMM(-0.0125, -0.03, -0.031, 0.0125, 0.002, 0.031, i === 3 ? K2 : K0, M, BT); if (i < 3) b.boxMM(-0.0138, -0.019, -0.026, 0.0138, -0.012, 0.026, K2, 255, BT); b.pop(); py -= 0.027; pz += 0.006 + i * 0.003; } }
      break; }
    case 'fast': {
      const C = 0xff5a3c; if (wid === 'pistol') { box(b, x, y - 0.012, z, 0.02, 0.013, 0.05, C); box(b, x, y - 0.03, z + 0.016, 0.006, 0.019, 0.014, K1); }
      else if (wid === 'shotgun') for (let i = 0; i < 5; i++) { const q = -0.03 + i * 0.03; b.cyl(0.0305, 0.0, 0.05 + q, 0.0092, 0.036, 14, 0xb8322a, 255, 'y'); b.cyl(0.0305, -0.012, 0.05 + q, 0.0095, 0.013, 14, 0xd8b35a, M, 'y'); b.boxMM(0.02, 0.006, 0.05 + q - 0.011, 0.041, 0.018, 0.05 + q + 0.011, K0, 255, BT); }
      else { const s = wid === 'smg', H = s ? 0.1 : 0.15, d = s ? 0.034 : 0.056, w = s ? 0.023 : 0.025, q = s ? 0.026 : 0.029; box(b, x + q, y + 0.004, z, w, H, d, K0, M); box(b, x + q, y - 0.004, z, w + 0.003, 0.01, d + 0.004, C); box(b, x + q / 2, y + H * 0.35, z, w + q + 0.004, 0.018, d + 0.005, K2); }
      break; }
    case 'grip': { const s = wid === 'smg' ? 0.85 : 1; box(b, x, y - 0.01, z, 0.026, 0.012, 0.05 * s, K2, M); b.push(new THREE.Matrix4().makeTranslation(x, y - 0.008, z).multiply(new THREE.Matrix4().makeRotationX(0.1))); b.cyl(0, -0.088 * s, 0, 0.0135, 0.088 * s, 18, K0, 255, 'y', 0.0155); b.cyl(0, -0.094 * s, 0, 0.0155, 0.008, 18, K2); for (let i = 0; i < 4; i++) b.cyl(0, (-0.076 + i * 0.016) * s, 0, 0.0158, 0.005, 18, K1); b.pop(); break; }
    case 'laser': { const s = wid === 'pistol' ? 0.8 : 1; box(b, x, y - 0.022 * s, z, 0.022 * s, 0.022 * s, 0.05 * s, K1, M); b.cyl(x, y - 0.012 * s, z + 0.025 * s, 0.0065 * s, 0.005, 16, K2, M, 'z'); b.cyl(x, y - 0.012 * s, z + 0.025 * s + 0.0052, 0.004 * s, 0.001, 14, 0xff2030, F.EMIT, 'z'); box(b, x + 0.0112 * s, y - 0.014 * s, z - 0.01, 0.001, 0.006, 0.014, 0xff5a3c); break; }
    case 'sens': { const s = wid === 'pistol' ? 0.75 : 1; box(b, x, y - 0.034 * s, z, 0.038 * s, 0.034 * s, 0.052 * s, K1, M); for (const q of [-1, 1]) { b.cyl(x + q * 0.0092 * s, y - 0.017 * s, z + 0.026 * s, 0.0078 * s, 0.006, 16, K2, M, 'z'); b.cyl(x + q * 0.0092 * s, y - 0.017 * s, z + 0.026 * s + 0.0062, 0.0056 * s, 0.001, 14, 0x3fd0ff, F.EMIT, 'z'); } b.boxMM(x - 0.014 * s, y - 0.029 * s, z - 0.0275 * s, x + 0.014 * s, y - 0.006 * s, z - 0.026 * s, 0xff7a3c, F.EMIT, BT); break; }
    case 'track': { box(b, x, y, z, 0.045, 0.07, 0.15, K1, M); b.boxMM(x + 0.02, y + 0.01, z - 0.02, -0.045, y + 0.03, z + 0.02, K2, M, BT); b.cyl(x, y + 0.035, z + 0.075, 0.021, 0.02, 22, K0, M, 'z'); b.cyl(x, y + 0.035, z + 0.0952, 0.016, 0.001, 20, 0x3a6ea8, M, 'z'); b.cyl(x, y + 0.035, z - 0.097, 0.013, 0.022, 18, K0, M, 'z'); box(b, x, y + 0.07, z - 0.03, 0.012, 0.004, 0.012, 0xff3040, F.EMIT); break; }
    case 'ap': for (const [i, q] of [[-1, 0.02], [0, 0], [1, 0.02]]) { b.cyl(i * 0.026, 0, q, 0.0098, 0.05, 18, 0xd8b35a, M); b.cyl(i * 0.026, 0.05, q, 0.0098, 0.012, 18, 0xd8b35a, M, 'y', 0.0066); b.cyl(i * 0.026, 0.062, q, 0.0062, 0.014, 16, 0xb06a3c, M); b.cyl(i * 0.026, 0.076, q, 0.0062, 0.018, 16, K0, M, 'y', 0.0008); } break;
    case 'slug': for (const [i, q] of [[-1, 0.022], [0, 0], [1, 0.022]]) { b.cyl(i * 0.03, 0, q, 0.0128, 0.016, 18, 0xd8b35a, M); b.cyl(i * 0.03, 0.016, q, 0.0122, 0.042, 18, 0x2f6a3a); b.cyl(i * 0.03, 0.058, q, 0.0105, 0.012, 18, 0x8a9096, M, 'y', 0.004); } break;
    default: break;
  }
  return b.build();
}
