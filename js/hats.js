// Headwear: caps, beanies, straw hats, a ski mask... sold at the clothing shops. Whatever you put on or take off while
// nobody's watching changes how you look to the cops (police.js). The geometry is built for a head of radius 1 around
// its own top, and sized to every character model when it's drawn (characters.js).
import { GeoBuilder, F } from './models.js';

// hide: how much of your face it covers (0 none .. 1 all of it)
export const HATS = [
  { id: 'cap', name: 'Pink ball cap', price: 60, c: 0xff4f9a, c2: 0xffffff, k: 'cap', hide: 0.4 },
  { id: 'capb', name: 'Black ball cap', price: 60, c: 0x1c1c22, c2: 0xc9a75a, k: 'cap', hide: 0.45 },
  { id: 'trucker', name: 'Trucker cap', price: 75, c: 0x2f8a9a, c2: 0xf6f0e4, k: 'trucker', hide: 0.4 },
  { id: 'beanie', name: 'Beanie', price: 55, c: 0x3a3f4e, c2: 0x4d5468, k: 'beanie', hide: 0.35 },
  { id: 'beanieo', name: 'Orange beanie', price: 55, c: 0xe8702a, c2: 0xf59048, k: 'beanie', hide: 0.35 },
  { id: 'bucket', name: 'Bucket hat', price: 90, c: 0xf2e2b8, c2: 0x2f9e8f, k: 'bucket', hide: 0.5 },
  { id: 'panama', name: 'Panama hat', price: 220, c: 0xf0e4c4, c2: 0x2a2228, k: 'panama', hide: 0.45 },
  { id: 'sun', name: 'Wide sun hat', price: 180, c: 0xe6cf98, c2: 0xff6fa8, k: 'sun', hide: 0.6 },
  { id: 'cowboy', name: 'Cowboy hat', price: 320, c: 0x7a4e2c, c2: 0x3a2418, k: 'cowboy', hide: 0.5 },
  { id: 'bandana', name: 'Bandana', price: 40, c: 0xc4232b, c2: 0xffffff, k: 'bandana', hide: 0.3 },
  { id: 'ski', name: 'Ski mask', price: 250, c: 0x17171c, c2: 0x2c2c34, k: 'ski', hide: 1 },
  { id: 'helmet', name: 'Moto helmet', price: 650, c: 0x8b45ff, c2: 0x101016, k: 'helmet', hide: 1 },
];
// work headgear: comes with a uniform, not for sale
const WORK = [{ id: 'hard', c: 0xff7b1a, c2: 0xffffff, k: 'hard', hide: 0.2 }, { id: 'peak', c: 0x16233c, c2: 0xe8c25a, k: 'peak', hide: 0.35 }, { id: 'tache', c: 0x2a1c14, c2: 0x3a281c, k: 'tache', hide: 0.1 }];
export const hatOf = (id) => HATS.find((h) => h.id === id) || WORK.find((h) => h.id === id) || null;

// uniforms: shells cut out of the wearer's own body, a finger wider than they are, so they fit anybody (characters.js draws them).
// bands go from the top of the head down, in metres: [from, to, colour, flag]; parts: 0 torso, 1-4 arms, 5-8 legs
const O = 0xff6a10, L = 0xe9ff5a, NV = 0x1b2c4e, BK = 0x12161f, EM = F.EMIT, CL = F.CLOTH;
export const WEAR = {
  ramp: { hat: 'hard', torso: [[0.29, 0.42, O, CL], [0.42, 0.47, L, EM], [0.47, 0.6, O, CL], [0.6, 0.65, L, EM], [0.65, 0.76, O, CL]] },
  sec: { hat: 'peak', torso: [[0.28, 0.72, NV, CL], [0.72, 0.77, BK, CL]], badge: 1 },
  waiter: { torso: [[0.25, 0.33, 0xf6f3ea, CL], [0.33, 0.74, 0x1b1a20, CL], [0.74, 0.79, 0xf6f3ea, CL]], arms: 0xf6f3ea, legs: 0x1b1a20 },
  secp: { hat: 'peak', torso: [[0.26, 0.74, NV, CL], [0.74, 0.79, BK, CL], [0.79, 1.4, BK, CL]], badge: 1, arms: NV, legs: BK },
};
export function wearGeo(id, parts, top) {
  const W = WEAR[id], out = []; if (!W) return out;
  const shell = (part, bands, grow) => { const g = part.geo, P = g.attributes.position.array, N = g.attributes.normal.array, k = N instanceof Int8Array ? 1 / 127 : 1, b = new GeoBuilder(); for (let i = 0; i < P.length; i += 9) { const T = [0, 3, 6].map((j) => { const q = i + j, nx = N[q] * k, ny = N[q + 1] * k, nz = N[q + 2] * k, l = Math.hypot(nx, ny, nz) || 1; return [P[q] + nx / l * grow, P[q + 1] + ny / l * grow * 0.4, P[q + 2] + nz / l * grow]; }); for (const [y1, y0, c, f] of bands) { let poly = T; for (const [lim, s] of [[y0, 1], [y1, -1]]) { const o = []; for (let j = 0; j < poly.length; j++) { const a = poly[j], e = poly[(j + 1) % poly.length], da = (a[1] - lim) * s, de = (e[1] - lim) * s; if (da >= 0) o.push(a); if ((da >= 0) !== (de >= 0)) { const t = da / (da - de); o.push([a[0] + (e[0] - a[0]) * t, lim, a[2] + (e[2] - a[2]) * t]); } } poly = o; if (poly.length < 3) break; } for (let j = 1; j + 1 < poly.length; j++) b.tri(poly[0], poly[j], poly[j + 1], c, f); } } return b; };
  const t = shell(parts[0], W.torso.map(([a, e, c, f]) => [top - a, top - e, c, f]), W.arms ? 0.018 : 0.034); // (a vest goes over whatever you're wearing)
  if (W.badge) { const P = parts[0].geo.attributes.position.array, y = top - 0.42; let z0 = 9, z1 = -9; for (let i = 0; i < P.length; i += 3) if (Math.abs(P[i + 1] - y) < 0.07 && Math.abs(P[i]) < 0.12) { z0 = Math.min(z0, P[i + 2]); z1 = Math.max(z1, P[i + 2]); } t.boxMM(0.05, y - 0.02, z1 + 0.012, 0.1, y + 0.045, z1 + 0.03, 0xf2c94a, F.METAL); t.boxMM(-0.13, y - 0.02, z0 - 0.03, 0.13, y + 0.05, z0 - 0.012, 0xffffff, CL); for (let i = 0; i < 8; i++) t.boxMM(-0.115 + i * 0.03, y - 0.004, z0 - 0.034, -0.097 + i * 0.03, y + 0.034, z0 - 0.028, NV, CL); }
  out.push([0, t.build()]);
  const limb = (i, c, keep) => { const p = parts[i]; if (!p) return; const P = p.geo.attributes.position.array; let lo = 0; for (let j = 1; j < P.length; j += 3) lo = Math.min(lo, P[j]); out.push([i, shell(p, [[9, lo * keep, c, CL]], 0.012).build()]); };
  if (W.arms) { limb(1, W.arms, 1.1); limb(3, W.arms, 1.1); limb(2, W.arms, 0.55); limb(4, W.arms, 0.55); } if (W.legs) { limb(5, W.legs, 1.1); limb(7, W.legs, 1.1); limb(6, W.legs, 0.8); limb(8, W.legs, 0.8); }
  return out;
}

// y = 0 is the top of the head, 1 = the radius of the head; the brow sits around y = -0.95, the chin around -2.3
export function hatGeo(id) {
  const h = hatOf(id), b = new GeoBuilder(), c = h.c, c2 = h.c2, f = F.CLOTH, dk = (q) => ((q >> 16 & 255) * 0.72 << 16) | ((q >> 8 & 255) * 0.72 << 8) | ((q & 255) * 0.72);
  const dome = (r, y0, top, col, n = 18, m = 5) => { let py = y0, pr = r; for (let i = 1; i <= m; i++) { const a = i / m * Math.PI / 2, y = y0 + (top - y0) * Math.sin(a), q = Math.max(0.02, r * Math.cos(a)); b.cyl(0, py, 0, pr, y - py, n, col, f, 'y', q); py = y; pr = q; } };
  const visor = (col, L = 1.05, w = 0.95) => { const N = 10, y = -0.82; for (let i = 0; i < N; i++) { const p = (t) => { const a = (t / N - 0.5) * Math.PI; return [Math.sin(a) * w * 1.06, y - Math.cos(a) * 0.17, 0.52 + Math.cos(a) * L]; }, q = (t) => { const a = (t / N - 0.5) * Math.PI; return [Math.sin(a) * 1.06, y + 0.05, 0.5 + Math.cos(a) * 0.62]; }; b.quad(p(i), p(i + 1), q(i + 1), q(i), col, f); b.quad(q(i), q(i + 1), p(i + 1), p(i), dk(col), f); } };
  const brim = (r, y, droop, col) => { const N = 26; for (let i = 0; i < N; i++) { const A = i / N * Math.PI * 2, B = (i + 1) / N * Math.PI * 2, o = (a, s) => [Math.cos(a) * r * s, y - droop * (typeof droop === 'number' ? 1 : 1), Math.sin(a) * r], q = (a) => [Math.cos(a) * 1.0, y, Math.sin(a) * 1.0]; b.quad(o(A, 1), q(A), q(B), o(B, 1), col, f); b.quad(o(B, 1), q(B), q(A), o(A, 1), dk(col), f); } };
  switch (h.k) {
    case 'cap': dome(1.13, -0.95, 0.2, c); b.cyl(0, -0.97, 0, 1.15, 0.14, 18, dk(c), f); visor(c); b.cyl(0, 0.18, 0, 0.1, 0.06, 8, c2, f); b.boxMM(-0.3, -0.5, 1.0, 0.3, -0.12, 1.08, c2, f); break;
    case 'trucker': dome(1.14, -0.95, 0.32, c2); b.cyl(0, -0.97, 0, 1.16, 0.14, 18, c, f); for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.32; b.boxMM(Math.sin(a) * 1.0 - 0.2, -0.85, Math.cos(a) * 1.0 - 0.02, Math.sin(a) * 1.0 + 0.2, 0.02, Math.cos(a) * 1.0 + 0.14, c, f); } visor(c, 1.1); break;
    case 'beanie': dome(1.16, -0.9, 0.36, c); b.cyl(0, -1.02, 0, 1.2, 0.42, 20, c2, f); b.cyl(0, -0.62, 0, 1.2, 0.05, 20, c2, f, 'y', 1.12); break;
    case 'bucket': b.cyl(0, -0.75, 0, 1.12, 0.95, 20, c, f, 'y', 0.98); b.cyl(0, -0.72, 0, 1.14, 0.2, 20, c2, f); b.cyl(0, -1.2, 0, 1.75, 0.48, 22, c, f, 'y', 1.1); break;
    case 'panama': b.cyl(0, -0.8, 0, 1.12, 0.98, 20, c, f, 'y', 0.94); b.boxMM(-0.08, 0.1, -0.7, 0.08, 0.2, 0.7, dk(c), f); b.cyl(0, -0.8, 0, 1.14, 0.24, 20, c2, f); brim(2.0, -0.78, 0.06, c); break;
    case 'sun': dome(1.13, -0.85, 0.25, c); b.cyl(0, -0.85, 0, 1.15, 0.24, 20, c2, f); brim(2.7, -0.82, 0.34, c); break;
    case 'cowboy': b.cyl(0, -0.8, 0, 1.13, 1.15, 18, c, f, 'y', 0.86); b.boxMM(-0.1, 0.25, -0.75, 0.1, 0.38, 0.75, dk(c), f); b.cyl(0, -0.8, 0, 1.15, 0.18, 18, c2, f);
      for (let i = 0; i < 28; i++) { const A = i / 28 * Math.PI * 2, B = (i + 1) / 28 * Math.PI * 2, o = (a) => [Math.cos(a) * 1.95, -0.86 + Math.abs(Math.cos(a)) ** 2 * 0.62, Math.sin(a) * 2.15], q = (a) => [Math.cos(a) * 1.0, -0.8, Math.sin(a) * 1.0]; b.quad(o(A), q(A), q(B), o(B), c, f); b.quad(o(B), q(B), q(A), o(A), dk(c), f); } break;
    case 'bandana': dome(1.12, -0.85, 0.1, c); b.cyl(0, -0.98, 0, 1.14, 0.2, 18, dk(c), f); b.boxMM(-0.16, -1.05, -1.3, 0.16, -0.8, -1.05, c, f); b.boxMM(-0.3, -1.6, -1.28, -0.08, -0.95, -1.16, c, f); b.boxMM(0.08, -1.7, -1.28, 0.3, -0.95, -1.16, c, f); for (let i = 0; i < 9; i++) { const a = i * 0.7; b.sphere(Math.cos(a) * 0.98, -0.45, Math.sin(a) * 0.98, 0.07, 0.07, 0.07, 6, 4, c2, f); } break;
    case 'ski': dome(1.17, -0.95, 0.14, c); b.cyl(0, -1.0, 0, 1.17, 0.06, 20, c, f); for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2, B = (i + 1) / 20 * Math.PI * 2, fr = Math.cos((a + B) / 2) > 0.62; const p = (t, y, r) => [Math.sin(t) * r, y, Math.cos(t) * r * 1.08]; if (!fr) b.quad(p(a, -1.35, 1.17), p(B, -1.35, 1.17), p(B, -0.98, 1.17), p(a, -0.98, 1.17), c, f); b.quad(p(a, -2.5, 0.92), p(B, -2.5, 0.92), p(B, -1.35, 1.17), p(a, -1.35, 1.17), c, f); } b.boxMM(-0.3, -1.95, 1.08, 0.3, -1.85, 1.2, c2, f); break;
    case 'hard': dome(1.24, -0.86, 0.34, c, 20, 6); b.boxMM(-0.13, 0.05, -1.0, 0.13, 0.42, 1.0, c, f); brim(1.42, -0.84, 0.05, c); visor(c, 1.05, 1.1); b.boxMM(-0.34, -0.56, 1.05, 0.34, -0.2, 1.17, c2, f); break;
    case 'peak': b.cyl(0, -0.96, 0, 1.13, 0.34, 20, dk(c), f); b.cyl(0, -0.62, 0, 1.13, 0.46, 20, c, f, 'y', 1.52); b.cyl(0, -0.16, 0, 1.52, 0.14, 20, c, f, 'y', 1.24); b.cyl(0, -0.94, 0, 1.15, 0.09, 20, c2, F.METAL); visor(0x0c0f16, 0.86, 0.94); b.cyl(0, -0.42, 1.2, 0.2, 0.12, 12, c2, F.METAL, 'z'); break;
    case 'tache': for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { const u = i / 8; b.sphere(s * (0.06 + u * 0.66), -1.77 - Math.sin(u * 2.2) * 0.13 + u * u * 0.3, 1.1 - u * u * 0.34, 0.15 * (1 - u * 0.62), 0.125 * (1 - u * 0.55), 0.12, 8, 6, i % 2 ? c2 : c, f); } break; // (Hendrik. Cheese)
    case 'helmet': dome(1.42, -0.9, 0.42, c, 22, 6); b.cyl(0, -1.75, 0, 1.36, 0.86, 22, c, F.METAL, 'y', 1.42); b.cyl(0, -2.45, 0, 1.12, 0.72, 22, c, F.METAL, 'y', 1.36); b.cyl(0, -1.55, 0.1, 1.38, 0.72, 22, c2, F.GLASS, 'y', 1.38); b.boxMM(-0.1, -0.6, -1.42, 0.1, 0.46, 1.2, 0xffffff, F.METAL); break;
  }
  return b.build();
}

// a flat little drawing of it for the shop and the toolbar
export function hatIcon(h) {
  const a = '#' + h.c.toString(16).padStart(6, '0'), z = '#' + h.c2.toString(16).padStart(6, '0'), W = (s) => `<svg class="hat-i" viewBox="0 0 64 48">${s}</svg>`;
  switch (h.k) {
    case 'cap': return W(`<path d="M10 32C9 16 18 7 31 7s21 8 21 22v3z" fill="${a}"/><path d="M46 29c8 0 14 2 16 7-6 1-13 1-20-1L30 32z" fill="${a}" stroke="#0004"/><circle cx="31" cy="7" r="2.500" fill="${z}"/><rect x="36" y="16" width="10" height="7" rx="1" fill="${z}"/>`);
    case 'trucker': return W(`<path d="M10 32C9 15 18 5 31 5s21 8 21 24v3z" fill="${z}"/><path d="M32 5c13 0 20 8 20 24v3H33z" fill="${a}"/><path d="M46 29c8 0 14 2 16 7-6 1-13 1-20-1L30 32z" fill="${a}" stroke="#0004"/>`);
    case 'beanie': return W(`<path d="M12 30C11 13 20 5 32 5s21 8 20 25z" fill="${a}"/><rect x="9" y="27" width="46" height="13" rx="3" fill="${z}"/><path d="M17 28v11M25 28v11M33 28v11M41 28v11M49 28v11" stroke="#0003" stroke-width="2"/>`);
    case 'bucket': return W(`<path d="M18 28l3-19h22l3 19z" fill="${a}"/><path d="M17 24h30l1 6H16z" fill="${z}"/><path d="M16 29h32l9 12H7z" fill="${a}" stroke="#0003"/>`);
    case 'panama': case 'sun': return W(`<path d="M18 30l2-18c5-4 19-4 24 0l2 18z" fill="${a}"/><path d="M17 24h30v7H17z" fill="${z}"/><path d="M2 ${h.k === 'sun' ? 40 : 34}c8-7 52-7 60 0-10 3-50 3-60 0z" fill="${a}" stroke="#0003"/>`);
    case 'cowboy': return W(`<path d="M18 31l4-22c4-3 7 1 10 1s6-4 10-1l4 22z" fill="${a}"/><path d="M17 26h30v6H17z" fill="${z}"/><path d="M2 24c4 12 18 15 30 15s26-3 30-15c1 14-14 20-30 20S1 38 2 24z" fill="${a}" stroke="#0003"/>`);
    case 'bandana': return W(`<path d="M12 31C11 15 20 8 32 8s21 7 20 23z" fill="${a}"/><path d="M12 28l-8 14 8-2 4-9z" fill="${a}" stroke="#0003"/><g fill="${z}"><circle cx="24" cy="18" r="2"/><circle cx="34" cy="15" r="2"/><circle cx="43" cy="22" r="2"/><circle cx="30" cy="25" r="2"/></g>`);
    case 'ski': return W(`<path d="M14 46V22C14 10 22 3 32 3s18 7 18 19v24z" fill="${a}"/><rect x="19" y="18" width="26" height="9" rx="4.500" fill="#e8b98f"/><circle cx="26" cy="22.500" r="2" fill="#222"/><circle cx="38" cy="22.500" r="2" fill="#222"/>`);
    default: return W(`<path d="M9 44V24C9 10 19 3 32 3s23 7 23 21v13l-9 7z" fill="${a}"/><path d="M26 17h29v14H30c-4 0-5-3-5-7z" fill="${z}"/><path d="M29 20h22" stroke="#ffffff66" stroke-width="2"/>`);
  }
}
