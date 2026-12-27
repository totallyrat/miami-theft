// The clothing stores from the inside: what each one sells, and a room to match. The till, the side units and the display
// in the middle are where every other shop has them (robbing and shopping depend on it); the rest is each store's own.
import { F } from './models.js';
import { GARMENTS } from './garments.js';
import { h01, local, colL } from './venues.js';

// what hangs where. `dolls`: what the mannequins wear, [top, bottom, shoes, hat]
export const RACKS = {
  tees: { line: 'Shirts for people who left their luggage at the airport.', sign: ['#8f1f5c', '#ff6a5a'], stock: ['tee', 'sun', 'palm', 'tank', 'ringer', 'stripe', 'shorts', 'jorts', 'swim', 'highs'], hats: ['cap', 'capb', 'trucker', 'bucket', 'sun'], dolls: [['sun:3', 'shorts:3', 'highs:3'], ['palm:1', 'jorts:0', 'highs:0'], ['ringer:2', 'shorts:2', 'highs:4', 'capb']] },
  surf: { line: 'Everything here dries in ten minutes.', sign: ['#0b4a66', '#21a0b8'], stock: ['rash', 'swim', 'tank', 'aloha', 'hoodie', 'palm', 'shorts', 'sneaks'], hats: ['bucket', 'sun', 'cap'], dolls: [['rash:1', 'swim:0', null], ['aloha:0', 'swim:3', null, 'sun'], ['tank:4', 'swim:1', null]] },
  suits: { line: 'Moreno and both sons. They already know your size.', sign: ['#14161f', '#8c7440'], stock: ['suit', 'tux', 'shirt', 'slacks', 'polo', 'chinos', 'loafers'], hats: ['panama'], dolls: [['suit:0', 'slacks:0', 'loafers:0'], ['suit:4', 'slacks:8', 'loafers:4', 'panama'], ['tux:0', 'slacks:2', 'loafers:0']] },
  denim: { line: 'Cut, washed and ripped on purpose.', sign: ['#17294a', '#4f7ab8'], stock: ['jeans', 'denimj', 'jorts', 'cargo', 'tee', 'leather', 'hoodie', 'boots', 'highs'], hats: ['cowboy', 'bandana', 'beanie'], dolls: [['denimj:0', 'jeans:3', 'boots:0'], ['leather:0', 'jeans:0', 'boots:1', 'bandana'], ['tee:0', 'jeans:1', 'highs:1']] },
  sport: { line: 'Home of the Heatwave. Shoes on the back wall.', sign: ['#3a0b2a', '#ff3f7e'], stock: ['jersey', 'soccer', 'track', 'hoodie', 'ball', 'joggers', 'sneaks', 'highs', 'rash'], hats: ['cap', 'capb', 'beanie', 'beanieo'], dolls: [['jersey:0', 'ball:0', 'sneaks:0'], ['track:0', 'joggers:0', 'sneaks:1', 'cap'], ['soccer:1', 'ball:4', 'sneaks:4']] },
  boutique: { line: 'Linen, silk, and nothing with a price tag showing.', sign: ['#7a2f3a', '#f2a07a'], stock: ['linen', 'aloha', 'polo', 'bomber', 'puffer', 'leather', 'chinos', 'shorts', 'loafers', 'sneaks'], hats: ['panama', 'sun'], dolls: [['linen:0', 'chinos:0', 'loafers:2'], ['aloha:2', 'shorts:2', 'loafers:4', 'panama'], ['bomber:4', 'chinos:4', 'sneaks:0']] },
  thrift: { line: 'Different racks every day, everything half price.', sign: ['#2f4a2a', '#b0a04a'], stock: null, hats: ['trucker', 'cowboy', 'bandana', 'beanie'], dolls: [['puffer:1', 'cargo:0', 'boots:3'], ['stripe:1', 'jeans:4', 'highs:5', 'beanie'], ['track:4', 'joggers:4', 'sneaks:6']] },
};
// wood, metal, counter top, curtain, rug
const STYLE = {
  tees: { wood: 0xc79a6a, metal: 0xe8e8ea, top: 0xfff4e0, curtain: 0xff6b35, rug: 0x2ec4b6 }, surf: { wood: 0xd8b98a, metal: 0xc9ccd0, top: 0xf6efe0, curtain: 0x21a0b8, rug: 0xe6d2a4 },
  suits: { wood: 0x3f2a1c, metal: 0xb8965a, top: 0x1b1a1c, curtain: 0x4a1220, rug: 0x5a1a26 }, denim: { wood: 0x7a5230, metal: 0x2a2c30, top: 0x8a6038, curtain: 0x2a3f68, rug: 0x8a4a2a },
  sport: { wood: 0xd0a468, metal: 0x1e2024, top: 0xffffff, curtain: 0xff3f7e, rug: 0x1c1c24 }, boutique: { wood: 0xe4cdb4, metal: 0xc9a75a, top: 0xf6f1ea, curtain: 0xf0c0a8, rug: 0xf0ddd0 },
  thrift: { wood: 0x8a6238, metal: 0x6a6e74, top: 0xb08a58, curtain: 0x7a9a5a, rug: 0xb0503a },
};
const dk = (c, k) => (Math.min(255, (c >> 16 & 255) * k) << 16) | (Math.min(255, (c >> 8 & 255) * k) << 8) | Math.min(255, (c & 255) * k);

export function clothesRoom(city, p, W, D, H, SUB) {
  const b = city.B(p.cx, p.cz), d = city.D(p.cx, p.cz), sub = p.sub, S = STYLE[sub] || STYLE.tees, r = h01(p.id), k = -D / 2, f = D / 2, low = city.q.peds < 12, acc = SUB.sign, Y = 0.15;
  let n = Math.floor(r * 90000) + 7; const rnd = () => { n = (n * 1103515245 + 12345) & 0x7fffffff; return (n >> 8 & 1023) / 1023; }, one = (l) => l[Math.floor(rnd() * l.length) % l.length];
  // the colours on the rails are the colours it sells
  const ids = (RACKS[sub] && RACKS[sub].stock) || ['tee', 'stripe', 'puffer', 'track', 'cargo', 'jeans', 'denimj', 'highs', 'boots'], pal = (slot) => { const o = []; for (const id of ids) if (GARMENTS[id] && GARMENTS[id].slot === slot) for (const c of GARMENTS[id].cols) o.push(c[0]); return o.length ? o : [0xffffff, acc, 0x2a2a30]; };
  const TOP = pal('top'), LEG = pal('bottom'), SHOE = pal('shoes');
  colL(city, p, -6, -2.7, 0.5, -1.9, 1.2, 0.15); for (const s of [-1, 1]) colL(city, p, s > 0 ? 6.7 : -7.5, -1.2, s > 0 ? 7.5 : -6.7, f - 2.1, 2.05, 0.15);
  colL(city, p, 1.5, 0, 4.5, 3, 0.6, 0.15); colL(city, p, 2.4, k + 0.4, 7.5, k + 0.7, 2.45, 0.15); for (const x of [2.4, 4.05, 5.7, 7.35]) colL(city, p, x - 0.04, k + 0.4, x + 0.12, k + 2.1, 2.3, 0.15);
  for (const s of [-1, 1]) colL(city, p, s * 4.6 - 1.7, f - 1.35, s * 4.6 + 1.7, f - 0.4, 0.42, 0.15);

  const shirt = (x, y, z, across, col, long) => { // one on a hanger; across: 'x' = its shoulders run along x
    const h = long ? 0.95 : 0.74, w0 = long ? 0.3 : 0.42, w1 = long ? 0.3 : 0.48, t = 0.055;
    if (across === 'x') { d.taper(x, y - h - 0.1, z, w0, t, h, w1, t, col, F.CLOTH); d.taper(x, y - 0.1, z, w1, t, 0.08, 0.13, 0.03, col, F.CLOTH); if (!low) d.boxMM(x - 0.006, y - 0.03, z - 0.006, x + 0.006, y + 0.03, z + 0.006, S.metal, F.METAL); }
    else { d.taper(x, y - h - 0.1, z, t, w0, h, t, w1, col, F.CLOTH); d.taper(x, y - 0.1, z, t, w1, 0.08, 0.03, 0.13, col, F.CLOTH); if (!low) d.boxMM(x - 0.006, y - 0.03, z - 0.006, x + 0.006, y + 0.03, z + 0.006, S.metal, F.METAL); }
  };
  const folded = (x, y, z, w, l, m, cols) => { let h = y; for (let i = 0; i < m; i++) { const t = 0.045 + rnd() * 0.02, c = one(cols), j = (rnd() - 0.5) * 0.02; d.boxMM(x - w + j, h, z - l, x + w + j, h + t, z + l, c, F.CLOTH); if (!low) d.boxMM(x - w * 0.5 + j, h + t, z + l * 0.2, x + w * 0.5 + j, h + t + 0.004, z + l * 0.9, dk(c, 0.82), F.CLOTH); h += t; } return h; };
  const shoe = (x, y, z, s, along, c) => { const q = along === 'x' ? (a0, b0, a1, b1) => [x + a0, z + b0, x + a1, z + b1] : (a0, b0, a1, b1) => [x + Math.min(b0 * s, b1 * s), z + a0, x + Math.max(b0 * s, b1 * s), z + a1]; for (const o of [-0.06, 0.06]) { let e = q(o - 0.042, -0.13, o + 0.042, 0.13); d.boxMM(e[0], y, e[1], e[2], y + 0.035, e[3], 0xf4f2ee); d.boxMM(e[0] + 0.004, y + 0.035, e[1] + 0.004, e[2] - 0.004, y + 0.075, e[3] - 0.004, c, F.CLOTH); e = q(o - 0.036, -0.12, o + 0.036, 0); d.boxMM(e[0], y + 0.075, e[1], e[2], y + 0.13, e[3], c, F.CLOTH); } };

  local(b, p, () => {
    b.boxMM(-6, Y, -2.7, 0.5, 1.12, -1.9, S.wood, F.WOOD); b.boxMM(-6.08, 1.12, -2.78, 0.58, 1.2, -1.82, S.top, sub === 'denim' || sub === 'thrift' ? F.WOOD : F.STONE);
    b.boxMM(-W / 2 + 0.41, Y, k + 0.4, W / 2 - 0.41, H, k + 0.44, sub === 'denim' ? 0x8a4a36 : sub === 'suits' ? 0x34231a : dk(SUB.wall, 0.94), sub === 'denim' ? F.BRICK : sub === 'suits' ? F.WOOD : F.STUCCO);
  });
  local(d, p, () => {
    // the till, a lamp over it, bags with the store's colour
    d.boxMM(-6, Y, -1.9, 0.5, 0.28, -1.86, dk(S.wood, 0.55), F.WOOD); for (let x = -5.9; x < 0.4; x += sub === 'sport' ? 0.32 : 0.65) d.boxMM(x, 0.34, -1.9, x + (sub === 'sport' ? 0.03 : 0.56), 1.05, -1.875, sub === 'sport' ? acc : dk(S.wood, 0.86), sub === 'sport' ? F.EMIT : F.WOOD);
    d.boxMM(-2.55, 1.2, -2.6, -1.85, 1.3, -2.05, 0x25272b); d.boxMM(-2.42, 1.3, -2.5, -1.98, 1.66, -2.46, 0x15161a); d.boxMM(-2.39, 1.33, -2.52, -2.01, 1.63, -2.5, 0x9ae0ff, F.EMIT); d.boxMM(-1.6, 1.2, -2.2, -1.42, 1.34, -2.0, 0x3a3f46);
    for (let i = 0; i < 3; i++) { const x = -5.6 + i * 0.42; d.taper(x, 1.2, -2.35, 0.3, 0.14, 0.36, 0.32, 0.17, i % 2 ? S.top : acc); d.boxMM(x - 0.07, 1.56, -2.36, x + 0.07, 1.64, -2.34, dk(acc, 0.6)); }
    folded(-0.6, 1.2, -2.3, 0.19, 0.15, 4, TOP);
    for (const x of [-5, -2.75, -0.5]) { d.cyl(x, 2.95, -2.3, 0.014, H - 2.9, 4, 0x222222); if (sub === 'suits' || sub === 'boutique') { d.sphere(x, 2.8, -2.3, 0.17, 0.17, 0.17, 10, 8, 0xffe9c4, F.EMIT); d.cyl(x, 2.93, -2.3, 0.07, 0.06, 10, S.metal, F.METAL); } else { d.cyl(x, 2.7, -2.3, 0.24, 0.26, 12, sub === 'denim' ? 0x22262c : acc, F.METAL, 'y', 0.07); d.cyl(x, 2.68, -2.3, 0.19, 0.03, 12, 0xffe6b8, F.EMIT); } }
    d.boxMM(-1.5, 0.17, -1.4, 1.2, 0.19, f - 1.5, S.rug, F.CARPET); d.boxMM(-1.38, 0.19, -1.28, 1.08, 0.194, f - 1.62, dk(S.rug, 1.18), F.CARPET);
    // light rails under the ceiling, pointing at the walls
    for (const s of [-1, 1]) { d.boxMM(s * 5 - 0.03, H - 0.35, -4, s * 5 + 0.03, H - 0.3, 4.6, 0x1c1c1e, F.METAL); for (let z = -3.4; z < 4.6; z += 1.6) { d.cyl(s * 5, H - 0.55, z, 0.07, 0.2, 8, 0x1c1c1e, F.METAL); d.cyl(s * 5, H - 0.57, z, 0.055, 0.02, 8, 0xfff0d0, F.EMIT); } }

    // the two side walls: rails, shelves over them, shoes below
    for (const s of [-1, 1]) {
      const bx = s * (W / 2 - 0.42), fx = s * (W / 2 - 1.26), z0 = -1.2, z1 = f - 2.1, a = Math.min(bx, fx), c = Math.max(bx, fx), m = (bx + fx) / 2;
      d.boxMM(a, Y, z0, c, 0.32, z1, S.wood, F.WOOD); for (const z of [z0, (z0 + z1) / 2, z1]) sub === 'denim' ? (d.cyl(m, 0.32, z, 0.025, 1.7, 6, S.metal, F.METAL)) : d.boxMM(a, 0.32, z - 0.025, c, 2.02, z + 0.025, S.wood, F.WOOD);
      d.boxMM(a, 2.0, z0, c, 2.05, z1, S.wood, F.WOOD); d.cyl(m, 1.86, z0, 0.015, z1 - z0, 6, S.metal, F.METAL, 'z');
      for (const [q0, q1] of [[z0 + 0.12, (z0 + z1) / 2 - 0.12], [(z0 + z1) / 2 + 0.12, z1 - 0.12]]) { const legs = s < 0 && q0 > 0.5, set = legs ? LEG : TOP; let col = one(set), left = 4; for (let z = q0; z < q1; z += low ? 0.24 : 0.105) { if (!left--) { col = one(set); left = 2 + Math.floor(rnd() * 3); } shirt(m, 1.86, z, 'x', col, legs); } }
      for (let z = z0 + 0.32; z < z1; z += 0.52) folded(m, 2.05, z, 0.3, 0.2, 3 + Math.floor(rnd() * 3), s > 0 ? TOP : LEG);
      for (let z = z0 + 0.25; z < z1 - 0.1; z += low ? 0.5 : 0.34) shoe(m, 0.32, z, -s, 'z', one(SHOE));
      // a picture over it, lit from above
      for (let i = 0; i < 2; i++) { const z = 0.1 + i * 2.3, X = (q, w) => [Math.min(bx - s * q, bx - s * (q + w)), Math.max(bx - s * q, bx - s * (q + w))]; let [e, g] = X(0, 0.04); d.boxMM(e, 2.85, z - 0.75, g, 4.05, z + 0.75, S.metal, F.METAL); [e, g] = X(0.04, 0.01); d.boxMM(e, 2.91, z - 0.69, g, 3.99, z + 0.69, i ? acc : dk(S.curtain, 0.9)); const [e2, g2] = X(0.05, 0.012), w = one([0xffffff, 0xffe3b0, 0x1c1c24]); d.boxMM(e2, 3.05, z - 0.24, g2, 3.62, z + 0.24, w, F.CLOTH); d.boxMM(e2, 3.4, z - 0.42, g2, 3.62, z + 0.42, w, F.CLOTH); d.boxMM(e2, 3.62, z - 0.08, g2, 3.68, z + 0.08, w, F.CLOTH); }
    }

    // the display in the middle: a low table on a step, stacks round somebody in the full outfit
    d.boxMM(1.5, Y, 0, 4.5, 0.55, 3, S.wood, F.WOOD); d.boxMM(1.44, 0.55, -0.06, 4.56, 0.6, 3.06, S.top, sub === 'thrift' ? F.WOOD : F.STONE);
    for (const [x, z] of [[1.95, 0.45], [4.05, 0.45], [1.95, 2.55], [4.05, 2.55]]) folded(x, 0.6, z, 0.24, 0.2, 4 + Math.floor(rnd() * 4), rnd() > 0.5 ? TOP : LEG);
    for (const [x, z] of [[1.9, 1.5], [4.1, 1.5]]) shoe(x, 0.6, z, 1, 'x', one(SHOE)); d.cyl(3, 0.6, 1.5, 0.48, 0.1, 20, S.top, F.STONE);
    // the window
    for (const s of [-1, 1]) { d.boxMM(s * 4.6 - 1.7, Y, f - 1.35, s * 4.6 + 1.7, 0.4, f - 0.45, S.wood, F.WOOD); d.boxMM(s * 4.6 - 1.74, 0.4, f - 1.39, s * 4.6 + 1.74, 0.43, f - 0.43, S.top); d.boxMM(s * 4.6 - 1.5, H - 0.5, f - 0.8, s * 4.6 + 1.5, H - 0.44, f - 0.7, 0xfff0d0, F.EMIT, { bottom: true }); folded(s * 4.6 - 1.2, 0.43, f - 0.9, 0.22, 0.18, 5, TOP); shoe(s * 4.6 + 1.2, 0.43, f - 0.9, 1, 'x', one(SHOE)); }

    // fitting rooms with a curtain each, one of them open, and a mirror
    for (const x of [2.4, 4.05, 5.7, 7.35]) d.boxMM(x - 0.04, Y, k + 0.44, x + 0.12, 2.35, k + 2.1, dk(S.wood, 1.05), F.WOOD);
    d.boxMM(2.36, 2.35, k + 0.44, 7.47, 2.75, k + 2.16, dk(S.wood, 0.8), F.WOOD); d.cyl(2.45, 2.27, k + 2.02, 0.018, 4.95, 6, S.metal, F.METAL, 'x'); d.boxMM(4.0, 2.44, k + 2.16, 5.9, 2.66, k + 2.18, acc, F.EMIT);
    for (let i = 0; i < 3; i++) { const x = 2.52 + i * 1.65, open = i === Math.floor(r * 3), w = open ? 0.36 : 1.5; for (let q = 0; q < (open ? 5 : 11); q++) { const u = x + (q + 0.5) * w / (open ? 5 : 11); d.boxMM(u - w / (open ? 11 : 23), 0.28, k + 1.98 + (q % 2) * 0.045, u + w / (open ? 9 : 21), 2.26, k + 2.05 + (q % 2) * 0.045, q % 2 ? S.curtain : dk(S.curtain, 0.86), F.CLOTH); } d.boxMM(x + 0.25, 0.3, k + 0.47, x + 1.2, 2.2, k + 0.49, 0x9fb4c0, F.METAL); d.boxMM(x + 0.35, Y, k + 0.55, x + 1.1, 0.62, k + 0.95, S.rug, F.CLOTH); }
    d.boxMM(1.0, Y, k + 0.46, 2.1, 2.5, k + 0.54, S.metal, F.METAL); d.boxMM(1.07, 0.25, k + 0.54, 2.03, 2.43, k + 0.55, 0xa9bcc8, F.METAL);

    // behind the till: what the place is about
    const z = k + 0.44;
    if (sub === 'surf') { for (let i = 0; i < 4; i++) { const x = -5.4 + i * 1.7, c = [0x2ec4b6, 0xffd23f, 0xff6b35, 0xffffff][i]; d.sphere(x, 2.55, z + 0.16, 0.28, 1.5, 0.05, 12, 10, c); d.boxMM(x - 0.012, 1.15, z + 0.2, x + 0.012, 3.95, z + 0.215, 0x1c1c22); d.boxMM(x - 0.2, 2.1, z + 0.2, x + 0.2, 2.3, z + 0.212, dk(c, 0.6)); } }
    else if (sub === 'suits') { // bolts of cloth, ties, a tape measure of gold
      for (let q = 0; q < 4; q++) { d.boxMM(-6, 1.3 + q * 0.62, z, -1.6, 1.35 + q * 0.62, z + 0.42, dk(S.wood, 1.2), F.WOOD); for (let x = -5.8; x < -1.7; x += 0.24) d.cyl(x, 1.45 + q * 0.62, z + 0.04, 0.095, 0.36, 9, one([0x1c1e28, 0x2c3a5a, 0x6a6e78, 0x4a3a2c, 0x7a2233, 0xd8cdb8, 0x23402f]), F.CLOTH, 'z'); }
      for (let x = -1.3; x < 0.7; x += 0.16) { const c = one([0x7a1430, 0x1c2f5a, 0xc9a75a, 0x23402f, 0xd8d8dc, 0xd6457e]); d.taper(x, 1.75, z + 0.08, 0.1, 0.015, 1.05, 0.06, 0.015, c, F.CLOTH); } d.cyl(-1.35, 2.82, z + 0.09, 0.014, 2.1, 6, S.metal, F.METAL, 'x');
    } else if (sub === 'denim') for (let q = 0; q < 5; q++) { d.boxMM(-6, 1.0 + q * 0.6, z, 0.7, 1.05 + q * 0.6, z + 0.44, S.wood, F.WOOD); for (let x = -5.65; x < 0.6; x += 0.62) if (q < 4) folded(x, 1.05 + q * 0.6, z + 0.22, 0.25, 0.19, 5 + Math.floor(rnd() * 4), LEG.slice(0, 6)); if (q < 4) for (let x = -6; x < 0.8; x += 1.24) d.boxMM(x, 1.05 + q * 0.6, z, x + 0.04, 1.6 + q * 0.6, z + 0.44, S.wood, F.WOOD); }
    else if (sub === 'sport') { // the shoe wall and a scoreboard
      for (let q = 0; q < 4; q++) for (let x = -5.8; x < 0.6; x += 0.62) { d.boxMM(x - 0.2, 1.35 + q * 0.5, z, x + 0.2, 1.375 + q * 0.5, z + 0.3, 0xffffff); d.boxMM(x - 0.2, 1.355 + q * 0.5, z + 0.3, x + 0.2, 1.37 + q * 0.5, z + 0.305, acc, F.EMIT); shoe(x, 1.375 + q * 0.5, z + 0.16, 1, 'x', one(SHOE)); }
      d.boxMM(-4.2, 3.7, z, -1.2, 4.6, z + 0.1, 0x14141a); d.boxMM(-3.9, 3.95, z + 0.1, -3.0, 4.35, z + 0.11, 0xff8a2a, F.EMIT); d.boxMM(-2.4, 3.95, z + 0.1, -1.5, 4.35, z + 0.11, 0xff3f7e, F.EMIT);
      d.boxMM(-0.5, 3.35, f - 0.62, 0.5, 4.1, f - 0.58, 0xf8f8f8); d.cyl(0, 3.45, f - 0.88, 0.23, 0.02, 14, 0xff5a1f, F.METAL, 'y', 0.23);
    } else if (sub === 'boutique') for (let i = 0; i < 4; i++) { const x = -5.3 + i * 1.6; d.boxMM(x - 0.55, 1.2, z, x + 0.55, 2.7, z + 0.03, 0xfffaf4); d.cyl(x, 2.7, z + 0.015, 0.55, 0.03, 20, 0xfffaf4, 255, 'z'); for (const y of [1.65, 2.25]) { d.boxMM(x - 0.5, y, z + 0.03, x + 0.5, y + 0.03, z + 0.36, S.metal, F.METAL); shoe(x - 0.22, y + 0.03, z + 0.2, 1, 'x', one(SHOE)); d.taper(x + 0.22, y + 0.03, z + 0.2, 0.26, 0.12, 0.18, 0.2, 0.08, one([0xd9804a, 0xf0c0a8, 0x2a2228, 0xf6f1ea]), F.CLOTH); } }
    else { // rows of shirts, front on (and in the thrift store, whatever came in today)
      for (let q = 0; q < 2; q++) { d.cyl(-6, 2.35 + q * 1.05, z + 0.12, 0.014, 6.6, 6, S.metal, F.METAL, 'x'); for (let x = -5.7; x < 0.6; x += 0.68) { shirt(x, 2.35 + q * 1.05, z + 0.12, 'x', one(TOP)); if (sub === 'tees') d.cyl(x, 1.98 + q * 1.05, z + 0.15, 0.085, 0.006, 12, one([0xffd23f, 0xff5f6d, 0xffffff, 0x2ec4b6]), F.CLOTH, 'z'); } }
      if (sub === 'thrift') { for (let i = 0; i < 26; i++) { const u = i / 25, x = -W / 2 + 0.8 + u * (W - 1.6), y = 4.35 - Math.sin(u * Math.PI * 3) ** 2 * 0.35; d.sphere(x, y, 0.8, 0.045, 0.06, 0.045, 6, 4, [0xffd98a, 0xff9a8a, 0x9ae0ff][i % 3], F.EMIT); } for (let i = 0; i < 2; i++) { d.boxMM(-5.6 + i * 0.8, Y, 0.6, -4.95 + i * 0.8, 0.62, 1.2, 0x9a7040, F.WOOD); for (let x = 0; x < 9; x++) d.boxMM(-5.55 + i * 0.8 + x * 0.062, 0.3, 0.66, -5.52 + i * 0.8 + x * 0.062, 0.7, 1.14, one([0xd62828, 0x2c3a5a, 0xf0e6d2, 0x3f6b3a, 0x1c1c22])); } colL(city, p, -5.6, 0.6, -4.15, 1.2, 0.7, 0.15); }
    }
    if (sub === 'boutique' || sub === 'surf') for (const x of [-7.05, 1.55]) { const pz = x < 0 ? -2.2 : k + 1.2; if (x > 0 && sub === 'surf') continue; d.cyl(x, Y, pz, 0.24, 0.5, 12, S.top, F.STONE, 'y', 0.19); for (let i = 0; i < 7; i++) { const a = i * 0.9 + r * 6; d.sphere(x + Math.cos(a) * 0.24, 1.05 + (i % 3) * 0.2, pz + Math.sin(a) * 0.24, 0.24, 0.3, 0.16, 6, 4, i % 2 ? 0x3f8f3a : 0x2f7a3a, F.LEAF); } }
  });
  p.cashier = { lx: -2.5, lz: -3.6 };
  p.dolls = [[-4.6, f - 0.9, 0.43, 0], [4.6, f - 0.9, 0.43, 0], [3, 1.5, 0.7, r > 0.5 ? 0.35 : -0.35]];
}
