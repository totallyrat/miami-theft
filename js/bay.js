// Biscayne Bay: the numbers. The four big islands between downtown and the beach (three Venetian Islands + Star
// Island), their streets, the 32 estates on them, the raised bridges (boats go underneath), and every pier and marina.
// Plain data and maths, no drawing: map.js builds the ground from it, bridges.js / estates.js / marina.js draw it.

// ------------------------------------------------------------------ the islands: rectangles with round corners
const V = (id, name, street, x) => ({ id, name, street, x, z: -250, a: 48, b: 150, r: 30, kind: 'ven' });
export const ISLES = [
  V('ven1', 'Isla Rivo', 'Rivo Drive', 253), V('ven2', 'Isla Lido', 'Lido Drive', 400), V('ven3', 'Isla Marino', 'Marino Drive', 547),
  { id: 'star', name: 'Star Island', street: 'Star Island Drive', x: 400, z: 19, a: 115, b: 99, r: 50, kind: 'star' },
];
export const inIsle = (I, x, z, m = 0) => {
  const dx = Math.abs(x - I.x), dz = Math.abs(z - I.z);
  if (dx > I.a + m || dz > I.b + m) return false;
  const qx = dx - (I.a - I.r), qz = dz - (I.b - I.r);
  return qx <= 0 || qz <= 0 || qx * qx + qz * qz <= (I.r + m) * (I.r + m);
};
export const isleAt = (x, z, m = 0) => { if (x < 200 - m || x > 600 + m || z < -402 - m || z > 120 + m) return null; for (const I of ISLES) if (inIsle(I, x, z, m)) return I; return null; };
// half width of an island at height z on the map (0 = past the end)
export const isleHalf = (I, z) => { const q = Math.abs(z - I.z) - (I.b - I.r); return q <= 0 ? I.a : q >= I.r ? 0 : I.a - I.r + Math.sqrt(I.r * I.r - q * q); };
export function isleOutline(I, m = 0, n = 10) { // clockwise seen from above
  const out = [], r = I.r - m;
  for (const [sx, sz, a0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let k = 0; k <= n; k++) {
    const a = (a0 + k / n) * Math.PI / 2;
    out.push([I.x + sx * (I.a - I.r) + Math.cos(a) * r, I.z + sz * (I.b - I.r) + Math.sin(a) * r]);
  }
  return out;
}

// ------------------------------------------------------------------ streets added on them (after the city is laid out)
export const BAY_ROADS = [
  ...ISLES.slice(0, 3).map((I) => ({ dir: 'NS', at: I.x, from: I.z - 128, to: I.z + 128, w: 10, name: I.street, isle: I.id, cross: -250 })),
  { dir: 'NS', at: 345, from: -35, to: 70, w: 12, name: 'Star Island Loop', isle: 'star' },
  { dir: 'NS', at: 455, from: -35, to: 70, w: 12, name: 'Star Island Loop', isle: 'star' },
  { dir: 'EW', at: -35, from: 345, to: 455, w: 12, name: 'Star Island Loop', isle: 'star' },
];

// ------------------------------------------------------------------ the bridges: height of the deck along the road
const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
// one raised stretch: up over `up` metres, flat over the top, down again
const span = (a, b, H, up) => ({ a, b, H, up });
export const RAISED = [
  { name: 'Julia Tuttle Causeway', z: -700, style: 'cable', spans: [span(143, 657, 10.6, 165)] },
  { name: 'Venetian Causeway', z: -250, style: 'deco', spans: [span(141, 204, 2.5, 30), span(302, 351, 2.2, 24), span(449, 498, 2.2, 24), span(596, 659, 2.5, 30)] },
  { name: 'MacArthur Causeway', z: 150, style: 'arch', spans: [span(144, 384, 10.6, 114), span(416, 656, 10.6, 114)] },
  { name: 'Port Boulevard', z: 365, style: 'port', spans: [span(143, 248, 4.2, 46)] },
];
export const DECK = 0.7; // how thick a deck is
export function deckAt(br, x) { for (const s of br.spans) if (x > s.a && x < s.b) return s.H * smooth(Math.min(x - s.a, s.b - x) / s.up); return 0; }
// the raised deck over a point, or null (half = half the road's width, filled in by map.js)
export function raisedAt(x, z) {
  if (x < 140 || x > 660) return null;
  for (const br of RAISED) if (Math.abs(z - br.z) <= br.half) { for (const s of br.spans) if (x > s.a && x < s.b) return { br, h: s.H * smooth(Math.min(x - s.a, s.b - x) / s.up) }; }
  return null;
}

// ------------------------------------------------------------------ the estates
// Every plot has its own frame: +z is the street, -z the water, x runs along the street (poiToWorld in map.js).
// w along the street, d from the street to the sea wall. style 0 white modern, 1 Mediterranean, 2 deco, 3 tropical.
// tier 1..3: how rich, how well guarded.
const NAMES = ['Villa Azul', 'Casa Marfil', 'The Alabaster', 'Palmera House', 'Villa Coralina', 'Casa Bahía', 'Mirador', 'The Conch House', 'Villa Orquídea', 'Casa del Sol', 'La Perla', 'The Boathouse',
  'Villa Serena', 'Casa Rosada', 'Sea Grape', 'The Pavilion', 'Villa Estrella', 'Casa Tropical', 'Buena Vista', 'The Glass House', 'Villa Lucía', 'Casa Marina', 'Las Olas', 'The Sandbar',
  'Villa Diamante', 'Casa Imperial', 'The Commodore', 'Villa Magnífica', 'Casa Estrella', 'The Lighthouse', 'Villa Monarca', 'Palacio Real'];
export const ESTATES = [];
{
  const add = (I, x, z, yaw, w, d) => {
    const i = ESTATES.length, star = I.kind === 'star';
    const tier = star ? (i % 3 === 0 ? 2 : 3) : [1, 2, 1, 2, 2, 1, 3, 1][i % 8];
    ESTATES.push({ id: 'est' + i, i, name: NAMES[i], isle: I.id, isleName: I.name, cx: x, cz: z, yaw, w, d, tier, style: [0, 1, 3, 2, 0, 2, 1, 3, 1, 0, 2][i % 11], mir: (i * 7) % 3 === 0 ? -1 : 1, seed: 1013 + i * 37 });
  };
  for (const I of ISLES.slice(0, 3)) for (const side of [-1, 1]) for (const [z0, z1] of [[-376, -320], [-318, -262], [-238, -182], [-180, -124]]) {
    const d = I.a - 7.5; // street kerb + pavement to the sea wall
    add(I, I.x + side * (7.5 + d / 2), (z0 + z1) / 2, side > 0 ? -Math.PI / 2 : Math.PI / 2, z1 - z0, d);
  }
  const S = ISLES[3];
  for (const side of [-1, 1]) for (const [z0, z1] of [[-30, 17], [19, 66]]) add(S, 400 + side * (63.5 + 51.5 / 2), (z0 + z1) / 2, side > 0 ? -Math.PI / 2 : Math.PI / 2, z1 - z0, 51.5);
  for (const side of [-1, 1]) add(S, 400 + side * 44, (78.5 + 118) / 2, Math.PI, 70, 39.5);         // south of the loop
  for (const side of [-1, 1]) add(S, 400 + side * 28, (-43.5 - 80) / 2, 0, 54, 36.5);                // north of it
}
export const estateWorld = (E, lx, lz) => { const c = Math.cos(E.yaw), s = Math.sin(E.yaw); return [E.cx + lx * c + lz * s, E.cz - lx * s + lz * c]; };
export const estateLocal = (E, x, z) => { const c = Math.cos(E.yaw), s = Math.sin(E.yaw), dx = x - E.cx, dz = z - E.cz; return [dx * c - dz * s, dx * s + dz * c]; };
export const inEstate = (E, x, z, m = 0) => { const [lx, lz] = estateLocal(E, x, z); return Math.abs(lx) < E.w / 2 + m && Math.abs(lz) < E.d / 2 + m; };
export const estateRect = (E, x0, z0, x1, z1) => { const [ax, az] = estateWorld(E, x0, z0), [bx, bz] = estateWorld(E, x1, z1); return { x0: Math.min(ax, bx), x1: Math.max(ax, bx), z0: Math.min(az, bz), z1: Math.max(az, bz) }; };
// each one has a little dock at the bottom of the garden (local rects, then world ones for the ground)
for (const E of ESTATES) {
  const x = E.mir * (E.w > 60 ? 16 : 12), z = -E.d / 2;
  E.dockX = x;
  E.dock = [estateRect(E, x - 1.6, z - 9, x + 1.6, z + 0.2), estateRect(E, x - 7, z - 11.6, x + 7, z - 8.8)];
  E.berth = { lx: x, lz: z - 14.2 };
}

// ------------------------------------------------------------------ piers and marinas
// rects: walkable planks (y 0). berths: where a boat lies alongside { x, z, yaw, len }. stalls: what's sold where.
const B = (x, z, yaw, len) => ({ x, z, yaw, len });
export const MARINAS = [
  { id: 'bayside', name: 'Flamingo Pier', sub: 'Bayfront, Downtown', big: true, side: 1, at: [150, 44], gate: [133, 44], yaw: Math.PI / 2,
    rects: [{ x0: 138, x1: 214, z0: 33, z1: 55 }, { x0: 206, x1: 236, z0: 25, z1: 63 },            // the shopping pier + the round end
      { x0: 138, x1: 222, z0: -26, z1: -22 }, { x0: 138, x1: 222, z0: 98, z1: 102 }, { x0: 218, x1: 222, z0: -40, z1: -8 }], // yacht docks
    stalls: [['broker', 226, 55, Math.PI], ['bait', 160, 52, Math.PI], ['ice', 172, 52, Math.PI], ['surf', 188, 51.5, Math.PI], ['dive', 160, 36, 0], ['taco', 172, 36, 0], ['juice', 186, 36, 0], ['bar', 220, 32, 0]],
    berths: [B(166, -30.5, Math.PI / 2, 24), B(196, -31.5, Math.PI / 2, 24), B(160, -18.6, Math.PI / 2, 13), B(180, -18.6, Math.PI / 2, 13), B(200, -18.6, Math.PI / 2, 13), B(180, 107, Math.PI / 2, 38), B(163, 94.6, Math.PI / 2, 14), B(186, 94.6, Math.PI / 2, 14), B(207, 94.6, Math.PI / 2, 14)],
    call: [B(243, 44, 0, 38)] },
  { id: 'edgewater', name: 'Edgewater Pier', sub: 'North of Downtown', side: 1, at: [150, -495], gate: [133, -495], yaw: Math.PI / 2,
    rects: [{ x0: 138, x1: 204, z0: -500, z1: -490 }, { x0: 198, x1: 208, z0: -516, z1: -474 }],
    stalls: [['bait', 152, -492.6, Math.PI], ['ice', 164, -492.6, Math.PI], ['taco', 178, -492.6, Math.PI]],
    berths: [B(172, -486, Math.PI / 2, 14), B(172, -505, Math.PI / 2, 14)], call: [B(214, -495, 0, 38)] },
  { id: 'grove', name: 'Dinner Key Docks', sub: 'Coconut Grove', side: 1, at: [150, 715], gate: [133, 715], yaw: Math.PI / 2,
    rects: [{ x0: 138, x1: 196, z0: 710, z1: 720 }, { x0: 190, x1: 200, z0: 690, z1: 740 }],
    stalls: [['bait', 152, 717.4, Math.PI], ['juice', 164, 717.4, Math.PI], ['surf', 178, 717.4, Math.PI]],
    berths: [B(168, 705.6, Math.PI / 2, 14), B(168, 725, Math.PI / 2, 14)], call: [B(207, 715, 0, 38)] },
  { id: 'sunset', name: 'Sunset Harbour', sub: 'Miami Beach, bay side', big: true, side: -1, at: [650, 0], gate: [668, 0], yaw: -Math.PI / 2,
    rects: [{ x0: 604, x1: 662, z0: -8, z1: 8 }, { x0: 598, x1: 612, z0: -26, z1: 26 }],
    stalls: [['broker', 605, 20, Math.PI], ['bait', 642, 5.4, Math.PI], ['ice', 630, 5.4, Math.PI], ['juice', 642, -5.6, 0], ['taco', 630, -5.6, 0]],
    berths: [B(636, -14.6, Math.PI / 2, 16), B(636, 14.6, Math.PI / 2, 16)], call: [B(591, 0, 0, 38)] },
];
export const PIER_RECTS = [...MARINAS.flatMap((m) => m.rects), ...ESTATES.flatMap((e) => e.dock)];
export const onPier = (x, z, m = 0) => { for (const r of PIER_RECTS) if (x >= r.x0 - m && x <= r.x1 + m && z >= r.z0 - m && z <= r.z1 + m) return r; return null; };
