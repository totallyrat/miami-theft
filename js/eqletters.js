// The seven gold letters that used to say EQUALIX on top of the tower. They're sold at the auction, swung across the bay
// under a helicopter, two of them end up in the water, and the other five say something else (auction.js, meeting.js, eqshop.js).
import * as THREE from './three.js';
import { GeoBuilder, F } from './models.js';
import { MAT } from './render.js';

const GOLDC = 0xd9b03c, SIDE = 0x9a7420, LIP = 0xfff0b8, PI = Math.PI;
export const WORD = ['E', 'Q', 'U', 'A', 'L', 'I', 'X'];
// a flat shape (points [x, y], any direction) pushed out from z0 to z1
export function prism(b, p, z0, z1, c = GOLDC, side = SIDE, f = F.METAL) {
  let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; } if (a < 0) p = [...p].reverse(); const n = p.length;
  for (let i = 1; i < n - 1; i++) { b.tri([...p[0], z1], [...p[i], z1], [...p[i + 1], z1], c, f); b.tri([...p[0], z0], [...p[i + 1], z0], [...p[i], z0], c, f); }
  for (let i = 0; i < n; i++) { const s = p[i], e = p[(i + 1) % n]; b.quad([...s, z0], [...e, z0], [...e, z1], [...s, z1], side, f); }
}
// one letter, h high, standing on y = 0 with its middle at x = 0
export function letter(b, ch, h = 2.2) {
  const w = h * 0.72, t = h * 0.2, d = h * 0.085, L = -w / 2, R = w / 2, P = (...p) => prism(b, p, -d, d), rect = (x0, y0, x1, y1) => P([x0, y0], [x1, y0], [x1, y1], [x0, y1]);
  if (ch === 'E') { rect(L, 0, L + t, h); rect(L + t, 0, R, t); rect(L + t, (h - t) / 2, R - t * 0.4, (h + t) / 2); rect(L + t, h - t, R, h); }
  else if (ch === 'L') { rect(L, 0, L + t, h); rect(L + t, 0, R, t); }
  else if (ch === 'I') rect(-t / 2, 0, t / 2, h);
  else if (ch === 'U') { rect(L, t, L + t, h); rect(R - t, t, R, h); P([L, t], [L + t * 0.7, 0], [R - t * 0.7, 0], [R, t]); }
  else if (ch === 'A') { P([L, 0], [L + t * 1.12, 0], [t * 0.5, h], [-t * 0.5, h]); P([R, 0], [R - t * 1.12, 0], [-t * 0.5, h], [t * 0.5, h]); prism(b, [[L + t * 1.3, h * 0.24], [R - t * 1.3, h * 0.24], [R - t * 1.62, h * 0.4], [L + t * 1.62, h * 0.4]], -d * 0.94, d * 0.94); }
  else if (ch === 'X') { P([L, 0], [L + t * 1.24, 0], [R, h], [R - t * 1.24, h]); prism(b, [[R, 0], [R - t * 1.24, 0], [L, h], [L + t * 1.24, h]], -d * 0.97, d * 0.97); }
  else if (ch === 'Q') { // (a ring you could sit in, if you had to)
    const n = 32, A = w * 0.56, B = h / 2, a = A - t * 0.94, c = B - t * 0.88, q = (k, x, y) => [Math.cos(k / n * PI * 2) * x, B + Math.sin(k / n * PI * 2) * y]; for (let k = 0; k < n; k++) P(q(k, A, B), q(k + 1, A, B), q(k + 1, a, c), q(k, a, c)); prism(b, [[w * 0.16, h * 0.26], [w * 0.36, h * 0.3], [w * 0.7, -h * 0.03], [w * 0.44, -h * 0.05]], -d * 1.12, d * 1.12); }
  // a thin line of light along the front, the way they made signs in 1996
  const lit = (x0, y0, x1, y1) => { for (const s of [-1, 1]) b.boxMM(x0, y0, s > 0 ? d : -d - 0.012, x1, y1, s > 0 ? d + 0.012 : -d, LIP, F.EMIT); }, o = t * 0.44, g = t * 0.12; if (ch === 'E' || ch === 'L') { lit(L + o, o, L + o + g, h - o); lit(L + o, o, R - o, o + g); } if (ch === 'E') lit(L + o, h - o - g, R - o, h - o); if (ch === 'I') lit(-g / 2, o, g / 2, h - o); if (ch === 'U') { lit(L + o, t, L + o + g, h - o); lit(R - o - g, t, R - o, h - o); }
}
const geos = {};
export function letterMesh(ch, h = 2.2) { const k = ch + h, g = geos[k] || (geos[k] = (() => { const b = new GeoBuilder(); letter(b, ch, h); return b.build(); })()), m = new THREE.Mesh(g, MAT.city); m.castShadow = true; m.userData.ch = ch; return m; }
