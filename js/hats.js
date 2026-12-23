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
export const hatOf = (id) => HATS.find((h) => h.id === id) || null;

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
