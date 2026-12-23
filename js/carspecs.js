// The measurements of every road car (metres; z = forwards, x = the driver's side). cars.js turns a page of this into a
// body, a cabin, doors and wheels. deco(K) adds what makes each one itself: lamps, grille, trims, scoops, wings.
//   belt: height of the shoulder line from tail to nose · cf/rf: bottom/top of the windscreen · rr/cr: top/bottom of the
//   back window · d1/d0/e0: hinge, end of the front door, end of the rear door · sx/sy/sz: the driver's hips
const HEAD = 0xfff4d6, DRL = 0xf4f9ff, TAIL = 0xe0141a, AMBER = 0xff8a00, CHROME = 0xd6d8dc, BLACK = 0x0c0c0e, GLOSS = 0x121317, REDL = 0x3c060a;
const EMIT = 128, METAL = 160, PAINT = 0, GLASS = 224;

// a dark lamp housing with a bright signature line and projector lenses
const led = (K, shape, o = {}) => {
  K.onSkin('F', shape, 0.004, GLOSS, METAL);
  const h = (k, a, b) => shape.map(([p, y0, y1]) => [p, y0 + (y1 - y0) * a, y0 + (y1 - y0) * b]);
  K.onSkin('F', h(0, o.a || 0.06, o.b || 0.24), 0.008, DRL, EMIT);
  if (K.hi) for (const [p, y, r] of o.eyes || []) K.lamp('F', p, y, r, { d: 0.012, ring: 0x3a3c42, col: HEAD, fwd: 0.6 });
  else K.onSkin('F', h(0, 0.35, 0.85), 0.007, HEAD, EMIT);
};
// a red lens with a lit bar inside
const rear = (K, shape, o = {}) => {
  K.onSkin('R', shape, 0.004, o.lens || REDL, METAL);
  const h = (a, b) => shape.map(([p, y0, y1]) => [p, y0 + (y1 - y0) * a, y0 + (y1 - y0) * b]);
  for (const [a, b] of o.bars || [[0.3, 0.75]]) K.onSkin('R', h(a, b), 0.008, TAIL, EMIT);
  if (o.white) K.onSkin('R', o.white, 0.009, 0xe9e9e2, 255);
};
const grille = (K, shape, o = {}) => {
  K.onSkin('F', shape, 0.003, 0x08080a);
  const y0 = Math.min(...shape.map((p) => p[1])), y1 = Math.max(...shape.map((p) => p[2])), n = o.slats || 0, at = (y) => shape.filter((p) => p[1] <= y && p[2] >= y).length ? Math.max(...shape.map((p, i) => { const q = shape[i + 1]; if (y >= p[1] && y <= p[2]) return p[0]; return q && y >= q[1] && y <= q[2] ? p[0] : 0; })) : 0;
  if (K.hi) for (let i = 0; i < n; i++) { const y = y0 + ((i + 0.5) / n) * (y1 - y0), w = at(y); if (w > 0.05) K.onSkin('F', [[0, y - (o.t || 0.006), y + (o.t || 0.006)], [w - 0.012, y - (o.t || 0.006), y + (o.t || 0.006)]], 0.012, o.col || 0x2c2e33, METAL, { thick: true }); }
  if (K.hi && o.bars) for (let p = o.bars; p < shape[shape.length - 1][0]; p += o.bars) K.onSkin('F', [[p - 0.004, y0 + 0.01, y1 - 0.01], [p + 0.004, y0 + 0.01, y1 - 0.01]], 0.012, o.col || 0x2c2e33, METAL);
  if (o.frame) for (let i = 0; i < 1; i++) { K.onSkin('F', shape.map(([p, , b]) => [p, b - 0.012, b + 0.008]), 0.014, o.frame, METAL, { thick: true }); K.onSkin('F', shape.map(([p, a]) => [p, a - 0.008, a + 0.012]), 0.014, o.frame, METAL, { thick: true }); const e = shape[shape.length - 1]; K.onSkin('F', [[e[0] - 0.012, e[1], e[2]], [e[0] + 0.012, e[1], e[2]]], 0.014, o.frame, METAL, { thick: true }); }
  if (o.badge && K.hi) K.lamp('F', 0, o.badge, 0.034, { d: 0.02, ring: CHROME, col: o.badgeCol || 0xb5122a, flag: METAL });
};
const exhaust = (K, x, y, r = 0.035, twin = 0) => { for (let i = 0; i <= twin; i++) { const xx = x + i * r * 2.4; K.B.cyl(xx, y, -K.L2 - 0.02, r, 0.14, 12, 0xa9acb2, METAL, 'z', r, false); K.B.cyl(xx, y, -K.L2 + 0.0, r * 0.98, 0.01, 12, 0x0a0a0a, 255, 'z'); } };
const sill = (K, off = 0.02, col = 0x141416, y1 = 0.075) => { const S = K.S, a = S.fz - S.r - 0.1, b = S.rz + S.r + 0.1; K.onSkin('S', [[b, S.sill - 0.015, S.sill + y1], [a, S.sill - 0.015, S.sill + y1]], off, col, 255, { thick: true }); };
const splitter = (K, w, off = 0.045, col = 0x111113) => K.onSkin('F', [[0, K.S.sill - 0.02, K.S.sill + 0.015], [w, K.S.sill - 0.02, K.S.sill + 0.015]], off, col, 255, { thick: true });
const diffuser = (K, w, y1) => { const s = K.S.sillR || K.S.sill + 0.06; K.onSkin('R', [[0, s, y1], [w, s, y1 - 0.03]], 0.006, 0x101012); if (K.hi) for (let p = 0.12; p < w; p += 0.16) K.onSkin('R', [[p - 0.006, s, y1 - 0.02], [p + 0.006, s, y1 - 0.02]], 0.03, 0x1d1d20, 255, { thick: true }); };
const beltTrim = (K, z0, z1, col = CHROME, y = 0.004) => K.onSkin('S', [[z0, K.belt(z0) - 0.022 + y, K.belt(z0) - 0.004 + y], [(z0 + z1) / 2, K.belt((z0 + z1) / 2) - 0.022 + y, K.belt((z0 + z1) / 2) - 0.004 + y], [z1, K.belt(z1) - 0.022 + y, K.belt(z1) - 0.004 + y]], 0.004, col, METAL);
const line = (K, z0, z1, y0, y1, t, off, col, flag = 255) => K.onSkin('S', [[z0, y0 - t, y0 + t], [z1, y1 - t, y1 + t]], off, col, flag, { thick: off > 0.01 });
const fin = (K) => { if (K.hi) { const p = K.roofAt(0, 0.06); K.A.taper(0, p[1] - 0.01, p[2], 0.04, 0.17, 0.07, 0.012, 0.05, 0xffffff, PAINT, -0.05); } };
const wing = (K, y, z, w, c, o = {}) => { // a boot spoiler on two stalks
  const p = K.deck(0.55, o.v || 0.7); K.rbox(K.B, -0.02, y, z - c / 2, w, y + 0.028, z + c / 2, 0.012, o.col || 0xffffff, o.col ? 255 : PAINT);
  K.rbox(K.B, w - 0.012, y - 0.06, z - c / 2 - 0.01, w + 0.012, y + 0.05, z + c / 2 + 0.01, 0.006, o.col || 0xffffff, o.col ? 255 : PAINT); K.bar(K.B, [w * 0.62, p[1] - 0.02, p[2]], [w * 0.62, y + 0.01, z + c * 0.1], 0.035, 0x17171a);
};
const lip = (K, h = 0.035) => { // a ducktail that grows out of the back of the boot lid
  const A = [], B = [], C = []; for (let i = 0; i <= 6; i++) { const u = (i / 6) * 0.95, p = K.deck(u, 0.93), q = K.deck(u, 0.99); A.push([p[0], p[1], p[2]]); B.push([q[0], q[1] + h * (1 - u ** 4 * 0.6), q[2] - 0.03]); C.push([q[0], q[1] - 0.02, q[2] - 0.01]); }
  for (let i = 0; i < 6; i++) { K.B.quad(A[i], A[i + 1], B[i + 1], B[i], 0xffffff, PAINT); K.B.quad(B[i], B[i + 1], C[i + 1], C[i], 0xffffff, PAINT); }
};
const indicator = (K, z, y) => K.onSkin('S', [[z - 0.05, y - 0.014, y + 0.014], [z + 0.05, y - 0.014, y + 0.014]], 0.005, 0xffa53a, METAL);
const filler = (K, z, y) => { if (K.hi) { const m = K.frameOn('S', z, y); K.B.push(m); K.B.cyl(0, 0, -0.004, 0.072, 0.006, 18, 0x0a0a0b, 255, 'z'); K.B.cyl(0, 0, -0.003, 0.068, 0.007, 18, 0xffffff, PAINT, 'z'); K.B.pop(); } };
const roofRails = (K, z0, z1) => { for (const [a, c] of [[z0, z1]]) { const f = (z) => { const y = K.yRail(z), x = K.xg(z, y); return [x - 0.06, y + 0.055, z]; }; K.bar(K.B, f(a), f(c), 0.028, 0x1b1b1e); if (K.hi) for (const t of [0, 0.5, 1]) { const p = f(a + (c - a) * t); K.B.box(p[0], p[1] - 0.05, p[2], 0.03, 0.05, 0.08, 0x1b1b1e); } } };

const FLAT = [[0, 0.09], [0.08, 0.02], [0.2, 0], [0.85, 0.012], [0.95, 0.03], [1, 0.07]];                 // upright noses and tails
const BOXSIDE = [[0, 0.06], [0.08, 0.02], [0.3, 0.004], [0.5, 0], [0.74, 0.0], [0.77, 0.014], [0.95, 0.03], [1, 0.062]];
const CURVY = [[0, 0.09], [0.1, 0.03], [0.35, 0], [0.6, 0], [0.8, 0.018], [0.93, 0.05], [1, 0.11]];

const sedanBase = {
  L: 4.5, W: 1.85, sill: 0.2, r: 0.335, w: 0.225, fz: 1.36, rz: -1.36, tyre: 0.72, rim: 'multi', belt: [[-2.25, 0.96], [-1.6, 0.98], [-0.3, 0.945], [0.95, 0.9], [1.7, 0.83], [2.25, 0.7]],
  yr: 1.44, cf: 1.0, rf: 0.2, rr: -0.82, cr: -1.68, xr: 0.59, xt: 0.05, d1: 0.78, d0: -0.3, e0: -1.18, sy: 0.48, sz: 0.02, sx: 0.39, rear: true, int: [0x2a2a2f, 0x55565e, 0x1a1a1d], blackA: true, caliper: 0x55585e,
  hl: [0.7, 0.66], tl: [0.7, 0.8],
};
const sedanDeco = (K) => {
  grille(K, [[0, 0.5, 0.69], [0.36, 0.52, 0.685], [0.44, 0.56, 0.67]], { slats: 5, frame: 0x8c9097, badge: 0.6 });
  led(K, [[0.48, 0.6, 0.655], [0.68, 0.585, 0.69], [0.95, 0.62, 0.725], [1.05, 0.67, 0.73]], { eyes: [[0.62, 0.64, 0.028], [0.74, 0.65, 0.028]] });
  K.onSkin('F', [[0, 0.3, 0.42], [0.55, 0.3, 0.42], [0.72, 0.34, 0.4]], 0.003, 0x0b0b0d); K.onSkin('F', [[0.66, 0.42, 0.45], [0.86, 0.43, 0.46]], 0.006, DRL, EMIT);
  rear(K, [[0.36, 0.79, 0.88], [0.62, 0.765, 0.9], [0.9, 0.79, 0.92], [1.06, 0.84, 0.92]], { bars: [[0.12, 0.3], [0.62, 0.85]], white: [[0.4, 0.825, 0.845], [0.56, 0.82, 0.845]] });
  K.onSkin('R', [[0, 0.84, 0.86], [0.36, 0.84, 0.86]], 0.006, CHROME, METAL); diffuser(K, 0.62, 0.42); exhaust(K, 0.52, 0.34);
  sill(K); beltTrim(K, -1.5, 0.9); line(K, -1.9, 1.7, 0.71, 0.66, 0.004, 0.002, 0xb8b8b8, PAINT); filler(K, -1.75, 0.8); fin(K); lip(K, 0.02);
};

export const SPECS = {
  // ---------------------------------------------------------------- everyday cars
  sedan: { ...sedanBase, deco: sedanDeco },
  taxi: { ...sedanBase, L: 4.6, W: 1.88, rim: 'steel', rimCol: 0xd9dade, tyre: 0.68, int: [0x1d1d20, 0x2c2c31, 0x161618], blackA: false, caliper: 0,
    belt: [[-2.3, 0.96], [-1.6, 0.98], [-0.3, 0.95], [0.95, 0.91], [1.7, 0.84], [2.3, 0.71]],
    deco: (K) => {
      sedanDeco(K);
      const p = K.roofAt(0, 0.55), y = p[1] - 0.01; K.A.box(0, y, p[2], 0.56, 0.03, 0.2, 0x17171a); K.A.taper(0, y + 0.03, p[2], 0.52, 0.17, 0.15, 0.44, 0.09, 0xfff0a8, EMIT);
      if (K.hi) { K.A.push(K.T(0, y + 0.065, p[2] + 0.072).multiply(K.RX(-0.26))); K.text(K.A, 'TAXI', 0, 0, 0, 0.014, 0x17171a, 255); K.A.pop(); K.A.push(K.T(0, y + 0.065, p[2] - 0.072).multiply(K.RY(Math.PI)).multiply(K.RX(-0.26))); K.text(K.A, 'TAXI', 0, 0, 0, 0.014, 0x17171a, 255); K.A.pop(); }
      if (K.hi) for (let i = 0; i < 26; i++) for (const j of [0, 1]) if ((i + j) % 2) { const z = -1.0 + i * 0.065; K.onSkin('S', [[z, 0.72 + j * 0.045, 0.765 + j * 0.045], [z + 0.065, 0.72 + j * 0.045, 0.765 + j * 0.045]], 0.003, 0x141416); }
      K.label(0.22, 0.5, 'FLAMINGO', 0.1, 0x141416, 255, 0); K.label(-0.72, 0.5, '305', 0.12, 0x141416, 255, 1);
    } },
  // a boxy little Brazilian hatch: flat panels, square lamps, black bumpers
  hatch: { L: 3.72, W: 1.66, sill: 0.22, r: 0.29, w: 0.18, fz: 1.17, rz: -1.13, tyre: 0.64, rim: 'steel', gap: 0.065, noseD: 0.3, noseN: 7, tailD: 0.25, tailN: 8, tf: 0.03, tr: 0.03, sp: BOXSIDE, fp: FLAT, rp: [[0, 0.09], [0.08, 0.02], [0.3, 0], [0.7, 0.03], [1, 0.12]],
    belt: [[-1.86, 0.93], [-0.4, 0.9], [0.85, 0.87], [1.86, 0.76]], yr: 1.39, cf: 0.86, rf: 0.24, rr: -1.18, cr: -1.68, xr: 0.58, xt: 0.02, rc: 0.03, hc: 0.02, dc: 0.02, wb: 0.05, rwb: 0.03, ap: 0.06, cp: 0.11, d1: 0.66, d0: -0.5, wins: [[-1.3, -0.6]], bp: 0.02,
    sy: 0.48, sz: -0.03, sx: 0.36, rear: true, dash: 'classic', steer: 'classic', stick: true, int: [0x4a4038, 0x7d6a52, 0x201c19], handle: 0x1a1a1c, mirCol: 0x1a1a1c, hl: [0.6, 0.64], tl: [0.62, 0.74], crown: 0.015, flare: 0.016, plateY: 0.56, liner: 0x8a8478,
    deco: (K) => {
      K.onSkin('F', [[0, 0.56, 0.71], [0.8, 0.56, 0.71]], 0.004, 0x101012); if (K.hi) for (let y = 0.58; y < 0.7; y += 0.024) K.onSkin('F', [[0, y, y + 0.007], [0.42, y, y + 0.007]], 0.011, 0x2b2c30, 255, { thick: true });
      K.onSkin('F', [[0.45, 0.575, 0.7], [0.69, 0.575, 0.7]], 0.012, 0xc9ccd2, METAL); K.onSkin('F', [[0.47, 0.59, 0.685], [0.67, 0.59, 0.685]], 0.016, HEAD, EMIT); K.onSkin('F', [[0.71, 0.575, 0.7], [0.82, 0.575, 0.7]], 0.012, 0xffa53a, METAL);
      K.onSkin('F', [[0, 0.33, 0.47], [0.95, 0.33, 0.47]], 0.05, 0x1a1a1c, 255, { thick: true }); K.onSkin('R', [[0, 0.33, 0.47], [0.95, 0.33, 0.47]], 0.05, 0x1a1a1c, 255, { thick: true });
      K.onSkin('R', [[0.5, 0.62, 0.86], [0.8, 0.62, 0.86]], 0.006, 0x8f1016, METAL); K.onSkin('R', [[0.52, 0.76, 0.845], [0.78, 0.76, 0.845]], 0.011, TAIL, EMIT); K.onSkin('R', [[0.52, 0.7, 0.75], [0.78, 0.7, 0.75]], 0.01, 0xffa53a, METAL); K.onSkin('R', [[0.52, 0.64, 0.69], [0.66, 0.64, 0.69]], 0.01, 0xe9e9e2);
      line(K, -1.5, 1.4, 0.56, 0.56, 0.026, 0.016, 0x1a1a1c); beltTrim(K, -1.3, 0.8, 0x1a1a1c); exhaust(K, 0.42, 0.24, 0.02); filler(K, -1.55, 0.78);
      if (K.hi) { K.bar(K.A, K.rwAt(0.0, 0.05), K.rwAt(-0.5, 0.42), 0.012, 0x0c0c0e); }
    } },
  // eighties compact saloon: upright, chrome strips, twin square lamps
  sf_sedan: { L: 4.1, W: 1.65, sill: 0.22, r: 0.3, w: 0.18, fz: 1.27, rz: -1.2, tyre: 0.64, rim: 'turbine', gap: 0.065, noseD: 0.28, noseN: 8, tailD: 0.28, tailN: 8, tf: 0.03, tr: 0.03, sp: BOXSIDE, fp: FLAT, rp: FLAT,
    belt: [[-2.05, 0.89], [-1.3, 0.92], [0, 0.9], [0.95, 0.87], [2.05, 0.78]], yr: 1.4, cf: 0.92, rf: 0.28, rr: -0.82, cr: -1.28, xr: 0.57, xt: 0.02, rc: 0.03, hc: 0.02, wb: 0.05, rwb: 0.05, ap: 0.06, cp: 0.1, d1: 0.74, d0: -0.26, e0: -1.02, bp: 0.035,
    sy: 0.48, sz: 0.04, sx: 0.36, rear: true, dash: 'classic', steer: 'classic', stick: true, wood: 0x6b4226, int: [0x7a5c3e, 0x9b7a56, 0x2a211a], liner: 0xa79d8c, handle: CHROME, mirCol: CHROME, chromeTrim: true, hl: [0.62, 0.66], tl: [0.62, 0.72], crown: 0.02, flare: 0.012, plateY: 0.52,
    deco: (K) => {
      grille(K, [[0, 0.56, 0.75], [0.36, 0.56, 0.75]], { slats: 7, frame: CHROME, col: 0x8f939a, t: 0.004 });
      for (const p of [0.5, 0.67]) { K.onSkin('F', [[p - 0.075, 0.59, 0.72], [p + 0.075, 0.59, 0.72]], 0.01, CHROME, METAL, { thick: true }); K.onSkin('F', [[p - 0.062, 0.603, 0.707], [p + 0.062, 0.603, 0.707]], 0.014, HEAD, EMIT); }
      K.onSkin('F', [[0, 0.35, 0.45], [0.95, 0.35, 0.45]], 0.055, CHROME, METAL, { thick: true }); K.onSkin('R', [[0, 0.35, 0.45], [0.95, 0.35, 0.45]], 0.055, CHROME, METAL, { thick: true }); K.onSkin('F', [[0.55, 0.48, 0.53], [0.76, 0.48, 0.53]], 0.008, 0xffa53a, METAL);
      K.onSkin('R', [[0.4, 0.6, 0.83], [0.79, 0.6, 0.83]], 0.006, CHROME, METAL); K.onSkin('R', [[0.42, 0.7, 0.815], [0.77, 0.7, 0.815]], 0.01, TAIL, EMIT); K.onSkin('R', [[0.42, 0.615, 0.69], [0.58, 0.615, 0.69]], 0.01, 0xe9e9e2); K.onSkin('R', [[0.59, 0.615, 0.69], [0.77, 0.615, 0.69]], 0.01, 0xffa53a, METAL);
      line(K, -1.8, 1.8, 0.6, 0.6, 0.011, 0.012, CHROME, METAL); beltTrim(K, -1.2, 0.9); exhaust(K, 0.42, 0.24, 0.02); if (K.hi) K.A.taper(0, K.hood(0, 0.97)[1], K.hood(0, 0.95)[2], 0.02, 0.05, 0.05, 0.006, 0.02, CHROME, METAL);
    } },
  // liftback: long roof, sloping tail, sensible
  sf_car4: { ...sedanBase, L: 4.72, W: 1.8, rim: 'five', belt: [[-2.36, 1.0], [-1.6, 1.0], [-0.3, 0.95], [0.95, 0.9], [1.75, 0.82], [2.36, 0.7]], yr: 1.46, cf: 1.05, rf: 0.3, rr: -1.2, cr: -2.12, fz: 1.42, rz: -1.42, d1: 0.82, d0: -0.26, e0: -1.18, wins: [[-1.62, -1.26]], xr: 0.58, dc: 0.02, adR: 0.06, sz: 0.06, int: [0x3b3f48, 0x6a7282, 0x1c1e23],
    deco: (K) => {
      grille(K, [[0, 0.56, 0.63], [0.5, 0.57, 0.64]], { slats: 2, badge: 0.6, badgeCol: 0x274c8f }); led(K, [[0.5, 0.58, 0.67], [0.75, 0.58, 0.71], [1.0, 0.64, 0.74]], { eyes: [[0.63, 0.635, 0.032], [0.78, 0.65, 0.032]] });
      K.onSkin('F', [[0, 0.28, 0.48], [0.5, 0.29, 0.47], [0.66, 0.34, 0.42]], 0.003, 0x0b0b0d); for (const y of [0.34, 0.4]) K.onSkin('F', [[0, y, y + 0.01], [0.56, y, y + 0.01]], 0.01, 0x26272b, 255, { hi: true });
      rear(K, [[0.42, 0.78, 0.86], [0.7, 0.72, 0.92], [0.98, 0.76, 0.96]], { bars: [[0.15, 0.4], [0.55, 0.85]] }); K.onSkin('R', [[0, 0.8, 0.82], [0.42, 0.8, 0.82]], 0.006, TAIL, EMIT); diffuser(K, 0.6, 0.4); sill(K); beltTrim(K, -1.7, 0.95, 0x141416); fin(K); filler(K, -1.85, 0.8); exhaust(K, 0.5, 0.33);
      line(K, -1.9, 1.7, 0.7, 0.64, 0.004, 0.002, 0xb8b8b8, PAINT);
    } },
  // ---------------------------------------------------------------- sporty
  coupe: { L: 4.32, W: 1.86, sill: 0.17, r: 0.335, w: 0.245, fz: 1.33, rz: -1.27, tyre: 0.76, rim: 'star', belt: [[-2.16, 0.9], [-1.5, 0.95], [-0.4, 0.89], [0.75, 0.83], [1.5, 0.78], [2.16, 0.62]], yr: 1.28, cf: 0.84, rf: 0.0, rr: -0.62, cr: -1.72, xr: 0.53, xt: 0.07, rc: 0.04, hc: 0.04, wb: 0.16, adR: 0.05, d1: 0.58, d0: -0.6, wins: [[-1.2, -0.7]], bp: 0.02,
    sy: 0.36, sz: -0.12, sx: 0.38, rec: 0.3, rear: true, sport: true, steer: 'sport', int: [0x1b1b1e, 0x8c1c26, 0x141416], glow: 0xff4a5e, blackA: true, caliper: 0xc01822, hip: 0.035, noseD: 0.75, noseN: 4, tailD: 0.5, tailN: 5, hl: [0.72, 0.58], tl: [0.6, 0.79], colTilt: 0.32, plateY: 0.46,
    deco: (K) => {
      grille(K, [[0, 0.27, 0.5], [0.42, 0.29, 0.5], [0.56, 0.36, 0.47]], { slats: 6, badge: 0.57, badgeCol: 0x15161a });
      led(K, [[0.52, 0.55, 0.585], [0.75, 0.53, 0.62], [1.02, 0.6, 0.69]], { b: 0.3, eyes: [[0.72, 0.58, 0.027], [0.84, 0.605, 0.027]] }); K.onSkin('F', [[0.62, 0.28, 0.44], [0.82, 0.32, 0.46]], 0.003, 0x0b0b0d); splitter(K, 0.95);
      rear(K, [[0, 0.77, 0.81], [0.5, 0.765, 0.825], [0.86, 0.77, 0.86], [1.02, 0.81, 0.87]], { bars: [[0.3, 0.7]] }); diffuser(K, 0.7, 0.4); exhaust(K, 0.46, 0.3, 0.042, 1); sill(K, 0.028); lip(K, 0.05); fin(K);
      line(K, -0.5, 1.0, 0.36, 0.5, 0.006, 0.002, 0x9a9a9a, PAINT); K.onSkin('S', [[0.86, 0.46, 0.64], [0.93, 0.44, 0.66]], 0.003, 0x0b0b0d); filler(K, -1.72, 0.78);
      if (K.hi) for (const v of [0.34, 0.4, 0.46]) K.lidStrip(K.hood, [[0.42, v], [0.6, v - 0.04]], 0.02, 0x0b0b0d);
    } },
  // nineties curves: soft nose, bubble cabin, a hoop of a rear wing
  rotary: { L: 4.3, W: 1.8, sill: 0.16, r: 0.325, w: 0.24, fz: 1.24, rz: -1.2, tyre: 0.72, rim: 'forged', rimCol: 0xc9ccd2, sp: CURVY, belt: [[-2.15, 0.82], [-1.5, 0.9], [-0.4, 0.84], [0.7, 0.8], [1.35, 0.8], [2.15, 0.56]], yr: 1.23, cf: 0.72, rf: -0.06, rr: -0.62, cr: -1.6, xr: 0.48, xt: 0.1, rc: 0.055, hc: 0.05, dc: 0.05, wb: 0.2, rwb: 0.16, adF: 0.05, adR: 0.06, d1: 0.5, d0: -0.7, bp: 0.02, wins: [[-1.1, -0.76]],
    sy: 0.34, sz: -0.2, sx: 0.36, rec: 0.32, sport: true, bucket: true, steer: 'sport', stick: true, dash: 'classic', int: [0x17171a, 0x2f3036, 0x121214], glow: 0xffb14a, hip: 0.05, noseD: 0.95, noseN: 3, tailD: 0.6, tailN: 3.6, waist: 0.02, hl: [0.6, 0.52], tl: [0.55, 0.68], caliper: 0xd8a21c, colTilt: 0.3, plateY: 0.42, flare: 0.02,
    fp: [[0, 0.12], [0.1, 0.03], [0.3, 0], [0.55, 0.02], [0.8, 0.1], [1, 0.26]],
    deco: (K) => {
      K.onSkin('F', [[0, 0.24, 0.4], [0.36, 0.25, 0.4], [0.5, 0.3, 0.37]], 0.003, 0x0a0a0c); if (K.hi) for (const y of [0.29, 0.34]) K.onSkin('F', [[0, y, y + 0.008], [0.42, y, y + 0.008]], 0.012, 0x2b2c30, METAL);
      K.onSkin('F', [[0.5, 0.45, 0.5], [0.72, 0.45, 0.54], [0.95, 0.5, 0.58]], 0.004, 0xb9c3cc, METAL); for (const p of [0.6, 0.73, 0.85]) K.lamp('F', p, 0.5 + (p - 0.6) * 0.14, 0.03, { d: 0.018, ring: CHROME }); K.onSkin('F', [[0.6, 0.3, 0.35], [0.76, 0.31, 0.36]], 0.006, 0xffa53a, METAL); splitter(K, 0.95, 0.05);
      K.onSkin('R', [[0, 0.63, 0.73], [0.6, 0.63, 0.73], [0.8, 0.65, 0.72]], 0.004, 0x23070a, METAL); for (const p of [0.35, 0.5, 0.65]) K.lamp('R', p, 0.68, 0.036, { d: 0.012, ring: 0x3a3a3e, col: TAIL });
      diffuser(K, 0.55, 0.36); exhaust(K, 0.42, 0.27, 0.055); sill(K, 0.03); wing(K, 1.02, -2.02, 0.72, 0.2); K.onSkin('S', [[0.8, 0.42, 0.52], [0.98, 0.42, 0.56]], 0.003, 0x0b0b0d); filler(K, -1.6, 0.72);
      if (K.hi) K.lidStrip(K.hood, [[0.0, 0.42], [0.3, 0.44]], 0.05, 0x0b0b0d);
    } },
  // Overtown Fastback: long bonnet, roof that runs to the tail
  sf_car1: { L: 4.46, W: 1.8, sill: 0.17, r: 0.33, w: 0.235, fz: 1.36, rz: -1.28, tyre: 0.72, rim: 'five', rimCol: 0x3a3d43, belt: [[-2.23, 0.88], [-1.6, 0.93], [-0.5, 0.87], [0.65, 0.84], [1.5, 0.79], [2.23, 0.68]], yr: 1.28, cf: 0.72, rf: -0.06, rr: -0.72, cr: -2.0, xr: 0.51, xt: 0.06, adR: 0.05, d1: 0.48, d0: -0.7, wins: [[-1.32, -0.78]], bp: 0.02, dc: 0.02,
    sy: 0.37, sz: -0.2, sx: 0.37, rec: 0.3, rear: true, sport: true, steer: 'sport', stick: true, int: [0x20201f, 0xb06a2c, 0x161514], blackA: true, caliper: 0x55585e, hip: 0.03, noseD: 0.5, noseN: 6, tailD: 0.4, tailN: 6, hl: [0.62, 0.62], tl: [0.6, 0.76], plateY: 0.46, colTilt: 0.32,
    deco: (K) => {
      grille(K, [[0, 0.54, 0.67], [0.82, 0.54, 0.67]], { slats: 4, t: 0.004 }); for (const p of [0.52, 0.69]) K.lamp('F', p, 0.605, 0.056, { ring: 0x5b5e65, d: 0.03 }); K.onSkin('F', [[0, 0.27, 0.42], [0.62, 0.27, 0.42]], 0.003, 0x0b0b0d); splitter(K, 0.9);
      K.onSkin('R', [[0, 0.7, 0.81], [0.84, 0.7, 0.81]], 0.004, 0x17171a, METAL); for (const p of [0.34, 0.5, 0.66]) K.onSkin('R', [[p - 0.06, 0.725, 0.785], [p + 0.06, 0.725, 0.785]], 0.01, TAIL, EMIT);
      diffuser(K, 0.62, 0.38); exhaust(K, 0.45, 0.29, 0.04, 1); sill(K, 0.025); lip(K, 0.055); line(K, -1.7, 0.8, 0.52, 0.52, 0.02, 0.003, 0x141416); K.label(0.0, 0.485, 'GT', 0.07, 0xd8dade, METAL, 0, 0.006); filler(K, -1.75, 0.77);
      if (K.hi) for (const s of [0]) K.lidStrip(K.hood, [[0.3, 0.5], [0.3, 0.72]], 0.09, 0x0b0b0d);
    } },
  // the wedge: cab forward, engine behind you, knife-edge nose
  supercar: { L: 4.52, W: 2.0, sill: 0.13, r: 0.34, w: 0.28, fz: 1.34, rz: -1.3, tyre: 0.8, rim: 'black', belt: [[-2.26, 0.86], [-1.5, 0.94], [-0.6, 0.86], [0.7, 0.74], [1.4, 0.72], [2.26, 0.42]], yr: 1.13, cf: 1.18, rf: 0.02, rr: -0.42, cr: -1.62, xr: 0.5, xt: 0.06, rc: 0.03, hc: 0.05, dc: 0.02, wb: 0.26, wt: 0.1, rwb: 0.03, adF: 0.03, adR: 0.04, ap: 0.08, cp: 0.24, d1: 0.72, d0: -0.52, bp: 0.02,
    sp: [[0, 0.07], [0.08, 0.02], [0.2, 0.0], [0.42, 0.03], [0.55, 0.035], [0.72, 0.0], [0.86, 0.004], [0.95, 0.04], [1, 0.11]], fp: [[0, 0.1], [0.12, 0.0], [0.4, 0.03], [0.7, 0.14], [1, 0.34]], rp: [[0, 0.24], [0.2, 0.08], [0.45, 0.03], [0.6, 0.05], [0.9, 0.02], [1, 0.06]],
    sy: 0.28, sz: 0.04, sx: 0.39, rec: 0.42, zb: -0.36, sport: true, bucket: true, steer: 'sport', int: [0x161618, 0xff5fa2, 0x101012], glow: 0xff3fa0, blackA: true, caliper: 0xff2fa0, hip: 0.05, waist: 0.03, noseD: 0.8, noseN: 4.2, tailD: 0.3, tailN: 8, flare: 0.02, hl: [0.72, 0.42], tl: [0.62, 0.72], sillR: 0.26, plateY: 0.4, colTilt: 0.26, wheelY: 0.28, crown: 0.02, tintR: 0x0c1016,
    deco: (K) => {
      K.onSkin('F', [[0, 0.16, 0.24], [0.3, 0.16, 0.24], [0.42, 0.18, 0.22]], 0.003, 0x0a0a0c); K.onSkin('F', [[0.46, 0.17, 0.32], [0.86, 0.2, 0.34], [0.98, 0.26, 0.32]], 0.003, 0x0a0a0c); splitter(K, 1.0, 0.07);
      K.onSkin('F', [[0.55, 0.37, 0.385], [0.78, 0.37, 0.46], [1.02, 0.45, 0.5]], 0.004, GLOSS, METAL); K.onSkin('F', [[0.57, 0.372, 0.386], [0.78, 0.375, 0.4], [1.0, 0.45, 0.468]], 0.009, DRL, EMIT); K.lamp('F', 0.76, 0.43, 0.022, { d: 0.012, ring: 0x3a3c42 }); K.lamp('F', 0.85, 0.44, 0.022, { d: 0.012, ring: 0x3a3c42 });
      K.onSkin('R', [[0, 0.62, 0.8], [0.9, 0.62, 0.8]], 0.003, 0x0b0b0d); K.onSkin('R', [[0.36, 0.73, 0.75], [0.62, 0.7, 0.72], [0.88, 0.73, 0.75]], 0.012, TAIL, EMIT); K.onSkin('R', [[0.46, 0.67, 0.685], [0.62, 0.655, 0.67], [0.8, 0.67, 0.685]], 0.012, TAIL, EMIT);
      if (K.hi) for (const y of [0.64, 0.66, 0.7]) K.onSkin('R', [[0, y, y + 0.006], [0.4, y, y + 0.006]], 0.01, 0x26272b, METAL); diffuser(K, 0.85, 0.46); exhaust(K, 0.12, 0.5, 0.055); sill(K, 0.05, 0x111113, 0.05);
      K.onSkin('S', [[-0.86, 0.36, 0.74], [-0.62, 0.42, 0.72], [-0.36, 0.5, 0.62]], 0.004, 0x09090b); K.onSkin('S', [[-0.86, 0.72, 0.745], [-0.36, 0.61, 0.63]], 0.012, 0xffffff, PAINT, { thick: true });
      if (K.hi) for (let i = 0; i < 5; i++) { const v = 0.1 + i * 0.15, a = K.rwAt(0, v), b = K.rwAt(0.72, v); K.B.quad([0, a[1] + 0.03, a[2]], [b[0], b[1] + 0.03, b[2]], [b[0], b[1] + 0.015, b[2] - 0.11], [0, a[1] + 0.015, a[2] - 0.11], 0x121317, METAL); }
      wing(K, 1.06, -2.1, 0.86, 0.26, { col: 0x141416, v: 0.6 }); if (K.hi) { K.lidStrip(K.hood, [[0.42, 0.5], [0.55, 0.78]], 0.08, 0x0b0b0d); }
    } },
  // ---------------------------------------------------------------- muscle
  muscle: { L: 4.72, W: 1.94, sill: 0.18, r: 0.355, w: 0.26, fz: 1.42, rz: -1.35, tyre: 0.74, rim: 'star', rimCol: 0x2a2c31, belt: [[-2.36, 0.93], [-1.5, 0.98], [-0.5, 0.92], [0.7, 0.91], [1.6, 0.87], [2.36, 0.76]], yr: 1.34, cf: 0.72, rf: -0.06, rr: -0.75, cr: -1.86, xr: 0.55, xt: 0.06, d1: 0.46, d0: -0.76, wins: [[-1.34, -0.86]], bp: 0.02, wb: 0.1,
    sy: 0.4, sz: -0.22, sx: 0.4, rec: 0.27, rear: true, sport: true, steer: 'sport', stick: true, int: [0x1c1c1e, 0x8a2a1c, 0x141414], blackA: true, caliper: 0xc01822, hip: 0.045, noseD: 0.45, noseN: 6, tailD: 0.35, tailN: 7, crown: 0.045, hl: [0.68, 0.66], tl: [0.6, 0.79], plateY: 0.5, bulge: (u, v) => 0.03 * Math.exp(-((u / 0.42) ** 4)) * Math.sin(Math.PI * Math.min(1, v * 1.05)) ** 0.6,
    fp: [[0, 0.12], [0.1, 0.03], [0.3, 0], [0.55, 0.01], [0.62, 0.05], [0.88, 0.055], [0.94, 0.02], [1, 0.07]],
    deco: (K) => {
      grille(K, [[0, 0.56, 0.72], [0.44, 0.56, 0.72], [0.54, 0.6, 0.7]], { slats: 6, t: 0.004 }); if (K.hi) K.lamp('F', 0, 0.64, 0.04, { d: 0.03, ring: CHROME, col: 0x15161a, flag: METAL });
      led(K, [[0.56, 0.62, 0.7], [0.72, 0.61, 0.715], [0.98, 0.65, 0.73]], { a: 0.7, b: 0.88, eyes: [[0.66, 0.65, 0.03], [0.78, 0.655, 0.03]] }); K.onSkin('F', [[0, 0.28, 0.44], [0.6, 0.28, 0.44], [0.7, 0.32, 0.42]], 0.003, 0x0b0b0d); for (const p of [0.78]) K.lamp('F', p, 0.38, 0.035, { ring: 0x3a3c42 }); splitter(K, 0.98, 0.05);
      K.onSkin('R', [[0, 0.7, 0.88], [0.92, 0.7, 0.88]], 0.004, 0x121216, METAL); for (const p of [0.44, 0.57, 0.7]) K.onSkin('R', [[p - 0.042, 0.72, 0.86], [p + 0.042, 0.72, 0.86]], 0.012, TAIL, EMIT, { thick: true }); if (K.hi) K.lamp('R', 0, 0.79, 0.045, { d: 0.02, ring: CHROME, col: 0x15161a, flag: METAL });
      diffuser(K, 0.66, 0.42); exhaust(K, 0.5, 0.31, 0.045, 1); sill(K, 0.028); lip(K, 0.05); K.onSkin('S', [[-1.18, 0.62, 0.7], [-0.86, 0.6, 0.66]], 0.003, 0x0b0b0d); line(K, -0.9, 1.0, 0.63, 0.6, 0.005, 0.002, 0xa8a8a8, PAINT); filler(K, -1.72, 0.8); K.label(1.02, 0.7, '5.0', 0.045, CHROME, METAL, -1, 0.006);
      if (K.hi) K.lidStrip(K.hood, [[0.3, 0.34], [0.33, 0.46]], 0.1, 0x0b0b0d);
    } },
  // sixty-something: stripes, chrome, a scoop that breathes
  muscle2: { L: 4.82, W: 1.92, sill: 0.2, r: 0.35, w: 0.25, fz: 1.45, rz: -1.35, tyre: 0.62, rim: 'muscle', belt: [[-2.41, 0.9], [-1.4, 0.98], [-0.6, 0.91], [0.6, 0.89], [1.6, 0.87], [2.41, 0.8]], yr: 1.32, cf: 0.6, rf: -0.02, rr: -0.72, cr: -1.7, xr: 0.55, xt: 0.04, rc: 0.035, d1: 0.38, d0: -0.82, wins: [[-1.24, -0.88]], bp: 0.0, wb: 0.12, chromeTrim: true, sp: CURVY,
    sy: 0.42, sz: -0.28, sx: 0.4, rec: 0.22, rear: true, steer: 'classic', stick: true, dash: 'classic', wood: 0x5a3420, int: [0x161617, 0x26262a, 0x121213], liner: 0x1f1f21, handle: CHROME, mirCol: CHROME, hip: 0.055, noseD: 0.3, noseN: 8, tailD: 0.3, tailN: 8, crown: 0.03, hl: [0.68, 0.66], tl: [0.6, 0.72], plateY: 0.42, fp: [[0, 0.1], [0.12, 0.02], [0.3, 0], [0.5, 0.04], [0.85, 0.045], [0.93, 0.01], [1, 0.05]], rp: [[0, 0.12], [0.14, 0.02], [0.4, 0.02], [0.6, 0.05], [0.88, 0.04], [0.95, 0.03], [1, 0.08]], arch: 0,
    deco: (K) => {
      grille(K, [[0, 0.55, 0.75], [0.86, 0.55, 0.75]], { slats: 5, t: 0.004, frame: CHROME, col: 0x55585e }); for (const p of [0.58, 0.76]) K.lamp('F', p, 0.65, 0.07, { d: 0.035 }); K.onSkin('F', [[0, 0.38, 0.47], [1.05, 0.38, 0.47]], 0.05, CHROME, METAL, { thick: true }); K.onSkin('F', [[0.5, 0.29, 0.34], [0.75, 0.29, 0.34]], 0.006, 0xffa53a, METAL);
      K.onSkin('R', [[0, 0.62, 0.82], [0.9, 0.62, 0.82]], 0.004, 0x18181b, METAL); for (const p of [0.4, 0.7]) { K.onSkin('R', [[p - 0.13, 0.645, 0.795], [p + 0.13, 0.645, 0.795]], 0.01, CHROME, METAL, { thick: true }); K.onSkin('R', [[p - 0.115, 0.66, 0.78], [p + 0.115, 0.66, 0.78]], 0.014, TAIL, EMIT); } K.onSkin('R', [[0, 0.46, 0.55], [1.0, 0.46, 0.55]], 0.05, CHROME, METAL, { thick: true });
      exhaust(K, 0.55, 0.27, 0.04, 1); beltTrim(K, -1.6, 0.6); line(K, -1.0, 1.05, 0.255, 0.255, 0.016, 0.01, CHROME, METAL); filler(K, -1.8, 0.74); if (K.hi) K.label(1.0, 0.73, '454', 0.05, CHROME, METAL, -1, 0.006);
      const h = K.hood(0, 0.45); K.rbox(K.A, -0.27, h[1] - 0.02, h[2] - 0.36, 0.27, h[1] + 0.085, h[2] + 0.28, 0.045, 0xffffff, PAINT); K.A.boxMM(-0.22, h[1] + 0.01, h[2] + 0.27, 0.22, h[1] + 0.065, h[2] + 0.285, 0x0a0a0c, 255, { bottom: true });
      for (const v of [[0.0, 0.0]]) { K.lidStrip(K.hood, [[0.3, 0.04], [0.3, 0.985]], 0.2, 0xf4f4f0, 255, 0.004); K.lidStrip(K.deck, [[0.3, 0.02], [0.3, 0.98]], 0.2, 0xf4f4f0, 255, 0.004); const r = []; for (let i = 0; i <= 8; i++) r.push(i / 8); for (let i = 0; i < 8; i++) { const a = K.roofAt(0.27, r[i]), b = K.roofAt(0.52, r[i]), c = K.roofAt(0.52, r[i + 1]), d = K.roofAt(0.27, r[i + 1]); for (const q of [a, b, c, d]) q[1] += 0.004; K.B.quad(b, a, d, c, 0xf4f4f0); } void v; }
    } },
  // a big retro bruiser: flat face, four lamps in a black slot, a shaker of a bonnet
  challenger: { L: 5.0, W: 1.98, sill: 0.2, r: 0.37, w: 0.27, fz: 1.5, rz: -1.45, tyre: 0.72, rim: 'five', rimCol: 0x232428, belt: [[-2.5, 0.99], [-1.6, 1.03], [-0.6, 0.98], [0.7, 0.96], [1.7, 0.94], [2.5, 0.86]], yr: 1.43, cf: 0.72, rf: 0.0, rr: -0.8, cr: -1.86, xr: 0.58, xt: 0.05, d1: 0.48, d0: -0.78, wins: [[-1.3, -0.84]], bp: 0.0, wb: 0.1,
    sy: 0.45, sz: -0.22, sx: 0.42, rec: 0.25, rear: true, sport: true, steer: 'sport', int: [0x1a1a1c, 0x34343a, 0x131314], blackA: true, caliper: 0xd8a21c, hip: 0.04, noseD: 0.4, noseN: 7, tailD: 0.35, tailN: 8, crown: 0.03, hl: [0.7, 0.74], tl: [0.6, 0.86], plateY: 0.52, fp: [[0, 0.12], [0.1, 0.03], [0.3, 0], [0.55, 0.0], [0.6, 0.05], [0.9, 0.055], [0.95, 0.0], [1, 0.05]], bulge: (u, v) => 0.04 * Math.exp(-((u / 0.45) ** 6)) * Math.min(1, v * 6) * Math.min(1, (1 - v) * 4),
    deco: (K) => {
      grille(K, [[0, 0.65, 0.83], [0.96, 0.65, 0.83]], { slats: 3, t: 0.005 }); for (const [p, r] of [[0.52, 0.062], [0.76, 0.07]]) { K.lamp('F', p, 0.74, r, { d: 0.02, ring: 0xf4f9ff, k: 0.7, core: 0xffffff }); } K.onSkin('F', [[0, 0.3, 0.46], [0.66, 0.3, 0.46], [0.78, 0.34, 0.42]], 0.003, 0x0b0b0d); splitter(K, 1.0, 0.055);
      K.onSkin('R', [[0, 0.78, 0.93], [0.95, 0.78, 0.93]], 0.004, 0x140508, METAL); K.onSkin('R', [[0.16, 0.8, 0.825], [0.93, 0.8, 0.825]], 0.012, TAIL, EMIT); K.onSkin('R', [[0.16, 0.885, 0.91], [0.93, 0.885, 0.91]], 0.012, TAIL, EMIT); K.onSkin('R', [[0.905, 0.8, 0.91], [0.93, 0.8, 0.91]], 0.012, TAIL, EMIT);
      diffuser(K, 0.66, 0.44); exhaust(K, 0.52, 0.32, 0.05, 1); sill(K, 0.03); lip(K, 0.045); K.onSkin('S', [[-1.9, 0.86, 0.95], [-1.2, 0.86, 0.955], [1.7, 0.83, 0.9]], 0.003, 0x141416); K.label(-1.68, 0.88, '392', 0.055, 0xf4f4f0, 255, -1, 0.008); filler(K, -1.8, 0.7);
      if (K.hi) for (const v of [0.5, 0.56, 0.62]) K.lidStrip(K.hood, [[0.22, v], [0.4, v]], 0.03, 0x0b0b0d);
    } },
  // seventies Kyoto: round lamps, long nose, chrome lips, black louvres
  datsun: { L: 4.4, W: 1.7, sill: 0.2, r: 0.31, w: 0.2, fz: 1.36, rz: -1.16, tyre: 0.64, rim: 'mesh', gap: 0.065, noseD: 0.36, noseN: 5, tailD: 0.3, tailN: 6, sp: CURVY, belt: [[-2.2, 0.84], [-1.4, 0.92], [-0.5, 0.86], [0.6, 0.84], [1.5, 0.81], [2.2, 0.72]], yr: 1.29, cf: 0.56, rf: 0.0, rr: -0.72, cr: -1.78, xr: 0.51, xt: 0.05, d1: 0.36, d0: -0.78, wins: [[-1.3, -0.84]], bp: 0.0, wb: 0.1, chromeTrim: true, dc: 0.02,
    sy: 0.4, sz: -0.26, sx: 0.35, rec: 0.25, rear: true, steer: 'classic', stick: true, dash: 'classic', int: [0x5a3018, 0x7d4a28, 0x1d1512], liner: 0x9a9184, handle: CHROME, mirCol: 0x1a1a1c, hip: 0.03, hl: [0.6, 0.6], tl: [0.6, 0.7], plateY: 0.44, crown: 0.035, mz: 0.7, mk: 0.8, rp: FLAT, flare: 0.02,
    deco: (K) => {
      grille(K, [[0, 0.5, 0.65], [0.42, 0.5, 0.65]], { slats: 6, t: 0.003, frame: CHROME }); K.lamp('F', 0.6, 0.6, 0.085, { d: 0.02, fwd: 0.8 }); K.onSkin('F', [[0, 0.38, 0.44], [0.98, 0.38, 0.44]], 0.045, CHROME, METAL, { thick: true }); K.onSkin('F', [[0.5, 0.46, 0.5], [0.72, 0.46, 0.5]], 0.008, 0xffa53a, METAL); K.onSkin('F', [[0, 0.24, 0.33], [0.5, 0.24, 0.33]], 0.003, 0x0b0b0d);
      K.onSkin('R', [[0, 0.62, 0.77], [0.82, 0.62, 0.77]], 0.004, 0x18181b, METAL); K.onSkin('R', [[0.36, 0.64, 0.75], [0.8, 0.64, 0.75]], 0.009, 0x6a0c12, METAL); K.onSkin('R', [[0.52, 0.65, 0.74], [0.78, 0.65, 0.74]], 0.012, TAIL, EMIT); K.onSkin('R', [[0.38, 0.65, 0.74], [0.5, 0.65, 0.74]], 0.012, 0xffa53a, METAL); K.onSkin('R', [[0, 0.5, 0.56], [0.95, 0.5, 0.56]], 0.045, CHROME, METAL, { thick: true });
      if (K.hi) for (let i = 0; i < 7; i++) { const v = 0.12 + i * 0.12, a = K.rwAt(0, v), b = K.rwAt(0.84, v); K.B.quad([0, a[1] + 0.045, a[2]], [b[0], b[1] + 0.045, b[2]], [b[0], b[1] + 0.02, b[2] - 0.1], [0, a[1] + 0.02, a[2] - 0.1], 0x101013); }
      beltTrim(K, -1.6, 0.5); line(K, -1.8, 1.8, 0.27, 0.27, 0.035, 0.003, 0x141416); exhaust(K, 0.44, 0.25, 0.028, 1); filler(K, -1.72, 0.7); splitter(K, 0.8, 0.03);
    } },
  // ---------------------------------------------------------------- long and low, long and black
  lowrider: { L: 5.6, W: 2.0, sill: 0.17, r: 0.31, w: 0.19, fz: 1.72, rz: -1.62, tyre: 0.72, ww: 1, rim: 'wire', gap: 0.07, noseD: 0.22, noseN: 10, tailD: 0.25, tailN: 10, sp: BOXSIDE, fp: FLAT, rp: FLAT, belt: [[-2.8, 0.82], [-1.8, 0.88], [-0.6, 0.85], [0.7, 0.84], [2.0, 0.82], [2.8, 0.78]], yr: 1.28, cf: 0.72, rf: 0.1, rr: -0.92, cr: -1.6, xr: 0.62, xt: 0.02, rc: 0.03, d1: 0.5, d0: -0.86, wins: [[-1.26, -0.92]], bp: 0.0, cp: 0.16, wb: 0.08, chromeTrim: true,
    sy: 0.42, sz: -0.3, sx: 0.43, rec: 0.32, rear: true, steer: 'classic', dash: 'classic', wood: 0x6b2f1c, int: [0xefe6d8, 0xc0392b, 0x5a1a16], liner: 0xc7b8a2, handle: CHROME, mirCol: CHROME, hl: [0.72, 0.6], tl: [0.72, 0.62], plateY: 0.42, crown: 0.02, roofCol: [0x141416, 255], flare: 0.006,
    deco: (K) => {
      grille(K, [[0, 0.48, 0.72], [0.5, 0.48, 0.72]], { slats: 3, bars: 0.045, frame: CHROME, col: CHROME, t: 0.004 }); for (const p of [0.62, 0.81]) { K.onSkin('F', [[p - 0.088, 0.52, 0.69], [p + 0.088, 0.52, 0.69]], 0.012, CHROME, METAL, { thick: true }); K.lamp('F', p, 0.605, 0.066, { d: 0.035 }); }
      K.onSkin('F', [[0, 0.3, 0.42], [1.1, 0.3, 0.42]], 0.06, CHROME, METAL, { thick: true }); K.onSkin('R', [[0, 0.3, 0.42], [1.1, 0.3, 0.42]], 0.06, CHROME, METAL, { thick: true });
      K.onSkin('R', [[0.5, 0.52, 0.72], [0.96, 0.52, 0.72]], 0.008, CHROME, METAL, { thick: true }); for (const p of [0.575, 0.73, 0.885]) K.onSkin('R', [[p - 0.062, 0.54, 0.7], [p + 0.062, 0.54, 0.7]], 0.013, TAIL, EMIT); K.onSkin('R', [[0, 0.55, 0.7], [0.48, 0.55, 0.7]], 0.004, CHROME, METAL);
      line(K, -2.55, 2.55, 0.5, 0.5, 0.016, 0.012, CHROME, METAL); line(K, -1.1, 1.2, 0.215, 0.215, 0.022, 0.01, CHROME, METAL); beltTrim(K, -2.4, 2.4); for (const y of [0.66, 0.68]) line(K, -2.4, 2.4, y, y - 0.015, 0.003, 0.003, 0xffe9b0, METAL); exhaust(K, 0.6, 0.23, 0.026, 1); if (K.hi) { K.A.taper(0, K.hood(0, 0.96)[1], K.hood(0, 0.94)[2], 0.03, 0.1, 0.07, 0.008, 0.03, CHROME, METAL, -0.03); for (const z of [2.1, 2.0, 1.9].slice(0, 0)) void z; }
      const a = [K.xg(-1.35, 1.0), 1.0, -1.36]; if (K.hi) { K.B.push(K.T(a[0] + 0.004, a[1], a[2])); K.B.cyl(0, 0.03, 0, 0.05, 0.008, 16, CHROME, METAL, 'x'); K.B.pop(); }
    } },
  limo: { ...sedanBase, L: 7.0, W: 1.95, r: 0.35, fz: 2.42, rz: -2.42, rim: 'turbine', belt: [[-3.5, 0.94], [-2.7, 0.97], [0, 0.95], [2.0, 0.93], [2.8, 0.88], [3.5, 0.76]], yr: 1.46, cf: 1.92, rf: 1.26, rr: -1.95, cr: -2.62, xr: 0.66, xt: 0.02, d1: 1.74, d0: 0.72, e0: undefined, wins: [[-0.62, 0.62], [-1.72, -0.74], [-2.3, -1.8]], bp: 0.02, sz: 1.0, sy: 0.5, sx: 0.42, zb: -2.0, noseD: 0.35, noseN: 7, tailD: 0.35, tailN: 8, fp: FLAT, int: [0x2a2422, 0x7a6a58, 0x171412], wood: 0x4a2a1a, tintS: 0x06070a, tintR: 0x06070a, chromeTrim: true, handle: CHROME, blackA: false, hl: [0.72, 0.68], tl: [0.7, 0.8],
    deco: (K) => {
      grille(K, [[0, 0.5, 0.76], [0.34, 0.5, 0.76]], { bars: 0.035, frame: CHROME, col: CHROME }); led(K, [[0.44, 0.6, 0.72], [0.84, 0.6, 0.73], [1.0, 0.63, 0.73]], { eyes: [[0.56, 0.66, 0.038], [0.72, 0.665, 0.038]] }); K.onSkin('F', [[0, 0.3, 0.4], [0.7, 0.3, 0.4]], 0.003, 0x0b0b0d); K.onSkin('F', [[0, 0.43, 0.445], [1.0, 0.43, 0.445]], 0.01, CHROME, METAL);
      rear(K, [[0.44, 0.72, 0.88], [0.9, 0.72, 0.89], [1.0, 0.76, 0.88]], { bars: [[0.12, 0.42], [0.58, 0.88]] }); K.onSkin('R', [[0, 0.79, 0.81], [0.44, 0.79, 0.81]], 0.008, CHROME, METAL); K.onSkin('R', [[0, 0.42, 0.435], [1.0, 0.42, 0.435]], 0.01, CHROME, METAL); exhaust(K, 0.56, 0.3); beltTrim(K, -2.5, 1.9); line(K, -1.95, 1.95, 0.3, 0.3, 0.014, 0.006, CHROME, METAL); line(K, -3.0, 3.0, 0.72, 0.7, 0.004, 0.002, 0xb8b8b8, PAINT); filler(K, -3.0, 0.8); fin(K);
      if (K.hi) { K.A.taper(0, K.hood(0, 0.97)[1], K.hood(0, 0.95)[2], 0.024, 0.06, 0.075, 0.006, 0.02, CHROME, METAL, -0.02); // the lounge: benches down one side, a bar with a strip of light down the other
        K.rbox(K.A, -0.78, 0.26, -1.9, -0.34, 0.5, 0.2, 0.05, 0x2a2422); K.rbox(K.A, -0.8, 0.45, -1.9, -0.68, 0.96, 0.2, 0.04, 0x2a2422); K.rbox(K.A, -0.6, 0.26, -2.0, 0.6, 0.5, -1.6, 0.05, 0x2a2422); K.rbox(K.A, 0.46, 0.26, -1.4, 0.78, 0.74, 0.1, 0.03, 0x4a2a1a, 250); K.A.boxMM(0.44, 0.7, -1.38, 0.46, 0.72, 0.08, 0xff4fa3, EMIT, { bottom: true }); K.A.boxMM(-0.8, 0.3, 0.42, 0.8, 1.38, 0.46, 0x171412); }
    } },
  // ---------------------------------------------------------------- big things
  suv: { L: 4.82, W: 1.98, sill: 0.4, r: 0.4, w: 0.26, fz: 1.44, rz: -1.42, tyre: 0.66, rim: 'truck', noseD: 0.36, noseN: 7, tailD: 0.28, tailN: 8, sp: BOXSIDE, fp: FLAT, rp: [[0, 0.1], [0.1, 0.02], [0.3, 0], [0.7, 0.02], [1, 0.05]], belt: [[-2.41, 1.24], [-0.5, 1.2], [1.0, 1.17], [2.41, 1.06]], yr: 1.86, cf: 1.02, rf: 0.42, rr: -2.06, cr: -2.3, xr: 0.7, xt: 0.02, adR: 0.03, rc: 0.03, hc: 0.02, wb: 0.07, rwb: 0.03, rwt: 0.02, d1: 0.86, d0: -0.16, e0: -1.12, wins: [[-2.06, -1.2]], cp: 0.1, bp: 0.04, arch: 0x1b1c1f, clad: 0.14,
    sy: 0.82, sz: 0.1, sx: 0.44, rec: 0.16, rear: true, steer: 'truck', int: [0x2a2521, 0x8a6a48, 0x191715], hl: [0.72, 0.9], tl: [0.84, 1.05], plateY: 0.78, crown: 0.025, flare: 0.02, mk: 1.15, sillR: 0.46, sillF: 0.44, caliper: 0x55585e,
    deco: (K) => {
      grille(K, [[0, 0.8, 1.0], [0.5, 0.8, 1.0], [0.54, 0.84, 0.98]], { slats: 3, t: 0.014, col: 0x2f3136, frame: 0x55585e }); led(K, [[0.58, 0.82, 0.99], [0.9, 0.82, 0.99], [1.0, 0.86, 0.98]], { a: 0.76, b: 0.92, eyes: [[0.68, 0.89, 0.042], [0.82, 0.89, 0.042]] }); K.onSkin('F', [[0, 0.46, 0.66], [1.0, 0.46, 0.66]], 0.04, 0x1b1c1f, 255, { thick: true }); K.onSkin('F', [[0, 0.44, 0.52], [0.42, 0.44, 0.52]], 0.055, 0xa9acb2, METAL, { thick: true }); K.lamp('F', 0.72, 0.57, 0.04, { d: 0.07, ring: 0x3a3c42 });
      K.onSkin('R', [[0.76, 0.82, 1.2], [0.98, 0.82, 1.2]], 0.006, 0x4a080c, METAL); K.onSkin('R', [[0.78, 1.02, 1.18], [0.96, 1.02, 1.18]], 0.012, TAIL, EMIT); K.onSkin('R', [[0.78, 0.92, 0.99], [0.96, 0.92, 0.99]], 0.011, 0xe9e9e2); K.onSkin('R', [[0.78, 0.84, 0.9], [0.96, 0.84, 0.9]], 0.011, 0xffa53a, METAL); K.onSkin('R', [[0, 0.5, 0.68], [1.0, 0.5, 0.68]], 0.045, 0x1b1c1f, 255, { thick: true });
      roofRails(K, -1.9, 0.3); beltTrim(K, -2.2, 0.95, 0x141416); filler(K, -1.95, 1.0); K.label(0.74, 0.98, 'GATOR', 0.05, CHROME, METAL, 0, 0.006); if (K.hi) { const m = K.frameOn('R', 0.0, 0.96); K.A.push(m); K.A.push(K.RY(-Math.PI / 2)); K.A.cyl(0.02, 0.06, 0, 0.33, 0.18, 20, 0x1b1b1e, 96, 'x'); K.A.cyl(0.18, 0.06, 0, 0.19, 0.026, 16, 0x9da2aa, METAL, 'x'); K.A.pop(); K.A.pop(); }
    } , plateText: 'GTR 024' },
  pickup: { L: 5.12, W: 1.98, sill: 0.42, r: 0.4, w: 0.27, fz: 1.6, rz: -1.52, tyre: 0.66, rim: 'truck', noseD: 0.34, noseN: 7, tailD: 0.16, tailN: 12, sp: BOXSIDE, fp: FLAT, rp: [[0, 0.06], [0.1, 0.01], [1, 0.01]], belt: [[-2.56, 1.16], [-0.6, 1.16], [1.1, 1.14], [2.56, 1.05]], yr: 1.8, cf: 1.16, rf: 0.56, rr: -0.44, cr: -0.5, xr: 0.7, xt: 0.02, rc: 0.03, hc: 0.02, dc: 0.0, wb: 0.07, rwb: 0.0, rwt: 0.0, d1: 0.98, d0: -0.18, bp: 0.02, cp: 0.14, bed: 0.72, arch: 0x1b1c1f, rwBow: 0,
    sy: 0.82, sz: 0.2, sx: 0.44, rec: 0.12, zb: -0.26, steer: 'truck', stick: true, int: [0x4a4038, 0x6e5f50, 0x1d1a18], hl: [0.74, 0.9], tl: [0.9, 0.95], plateY: 0.5, sillR: 0.44, crown: 0.025, flare: 0.02, mk: 1.2, plate: true,
    deco: (K) => {
      grille(K, [[0, 0.76, 0.98], [0.54, 0.76, 0.98]], { slats: 2, t: 0.018, col: 0xb6b9bf, frame: 0xb6b9bf, badge: 0.87, badgeCol: 0x1f6b3f }); led(K, [[0.6, 0.78, 0.98], [0.94, 0.78, 0.98]], { a: 0.04, b: 0.16, eyes: [[0.77, 0.89, 0.052]] }); K.onSkin('F', [[0, 0.46, 0.62], [1.02, 0.46, 0.62]], 0.055, 0xb6b9bf, METAL, { thick: true }); K.onSkin('F', [[0, 0.64, 0.72], [0.7, 0.64, 0.72]], 0.003, 0x0b0b0d);
      K.onSkin('R', [[0.84, 0.78, 1.1], [0.99, 0.78, 1.1]], 0.006, 0x4a080c, METAL); K.onSkin('R', [[0.855, 0.95, 1.08], [0.975, 0.95, 1.08]], 0.012, TAIL, EMIT); K.onSkin('R', [[0.855, 0.8, 0.9], [0.975, 0.8, 0.9]], 0.011, 0xe9e9e2); K.onSkin('R', [[0, 0.45, 0.6], [1.02, 0.45, 0.6]], 0.07, 0xb6b9bf, METAL, { thick: true }); K.onSkin('R', [[0, 1.0, 1.05], [0.14, 1.0, 1.05]], 0.008, 0x121214);
      if (K.hi) { K.A.push(K.frameOn('R', 0, 0.8)); K.text(K.A, 'EVERGLADES', 0, 0, 0.006, 0.02, 0x9a9da3, METAL); K.A.pop(); } beltTrim(K, -0.4, 1.1, 0x141416); filler(K, -1.0, 0.95); exhaust(K, 0.66, 0.42, 0.035);
    } },
  // the older farm truck: narrow, round shoulders, wooden bed rails
  sf_car2: { L: 5.05, W: 1.9, sill: 0.4, r: 0.38, w: 0.22, fz: 1.6, rz: -1.46, tyre: 0.6, rim: 'work', rimCol: 0xe6e2d4, noseD: 0.3, noseN: 6, tailD: 0.16, tailN: 12, sp: CURVY, fp: [[0, 0.1], [0.1, 0.02], [0.3, 0], [0.8, 0.02], [0.92, 0.07], [1, 0.16]], rp: [[0, 0.06], [0.1, 0.01], [1, 0.01]], belt: [[-2.52, 1.08], [-0.6, 1.08], [1.0, 1.1], [1.9, 1.08], [2.52, 1.0]], yr: 1.72, cf: 1.02, rf: 0.6, rr: -0.36, cr: -0.42, xr: 0.66, xt: 0.04, rc: 0.05, hc: 0.03, dc: 0, rwb: 0, rwt: 0, wb: 0.07, d1: 0.88, d0: -0.14, bp: 0.02, bed: 0.68, chromeTrim: true, cp: 0.16, rwBow: 0,
    sy: 0.8, sz: 0.18, sx: 0.42, rec: 0.1, zb: -0.22, steer: 'classic', dash: 'classic', stick: true, int: [0x6b4a2c, 0x8b6a44, 0x3a2a1e], liner: 0xa79d8c, handle: CHROME, mirCol: CHROME, hl: [0.72, 0.84], tl: [0.88, 0.8], plateY: 0.52, sillR: 0.42, crown: 0.06, flare: 0.045, bedCap: 0x6b4a2c,
    deco: (K) => {
      grille(K, [[0, 0.7, 0.92], [0.5, 0.7, 0.92]], { slats: 5, t: 0.012, col: CHROME, frame: CHROME }); K.lamp('F', 0.72, 0.83, 0.09, { d: 0.03, fwd: 0.8 }); K.onSkin('F', [[0.6, 0.64, 0.69], [0.8, 0.64, 0.69]], 0.008, 0xffa53a, METAL); for (const f of ['F', 'R']) K.onSkin(f, [[0, 0.46, 0.57], [1.0, 0.46, 0.57]], 0.06, CHROME, METAL, { thick: true });
      K.onSkin('R', [[0.84, 0.7, 0.96], [0.95, 0.7, 0.96]], 0.01, TAIL, EMIT, { thick: true }); K.onSkin('S', [[-2.3, 0.72, 0.9], [-0.5, 0.72, 0.9], [2.1, 0.72, 0.88]], 0.003, 0xf2ead6); beltTrim(K, -0.3, 0.95); if (K.hi) { K.A.push(K.frameOn('R', 0, 0.78)); K.text(K.A, 'HAULER', 0, 0, 0.006, 0.03, 0xf2ead6, 255); K.A.pop(); }
      for (const y of [1.18, 1.32]) { K.B.boxMM(0.82, y, -2.44, 0.86, y + 0.09, -0.5, 0x8a6238, 250); K.A.boxMM(-0.84, y, -0.56, 0.84, y + 0.09, -0.52, 0x8a6238, 250); } for (const z of [-2.4, -1.5, -0.6]) K.B.boxMM(0.8, 1.05, z - 0.03, 0.83, 1.43, z + 0.03, 0x5a4026, 250); exhaust(K, 0.6, 0.4, 0.028);
    } },
  monster: { L: 5.0, W: 1.98, base: 'pickup', lift: 0.95 },
  van: { L: 5.22, W: 2.02, sill: 0.3, r: 0.36, w: 0.23, fz: 1.95, rz: -1.62, tyre: 0.62, rim: 'steel', noseD: 0.4, noseN: 6, tailD: 0.14, tailN: 14, sp: BOXSIDE, fp: [[0, 0.1], [0.1, 0.02], [0.3, 0], [0.7, 0.03], [0.9, 0.09], [1, 0.16]], rp: [[0, 0.05], [0.1, 0.01], [1, 0.02]], belt: [[-2.61, 1.24], [0.8, 1.22], [1.7, 1.16], [2.61, 0.98]], yr: 2.2, cf: 2.02, rf: 1.16, rr: -2.5, cr: -2.56, xr: 0.9, xt: 0.02, rc: 0.05, hc: 0.02, dc: 0, wb: 0.12, wt: 0.05, rwb: 0, rwt: 0, adF: 0.05, adR: 0.0, ap: 0.08, cp: 0.62, d1: 1.5, d0: 0.46, e0: -0.7, slide: true, panelDoor: true, wins: [[1.58, 1.98]], bp: 0.035, rwBow: 0,
    sy: 0.86, sz: 0.8, sx: 0.48, rec: 0.08, zb: -2.35, rear: true, steer: 'truck', wheelY: 0.27, int: [0x3a3d44, 0x4b5058, 0x1d1e21], hl: [0.76, 0.76], tl: [0.94, 1.3], plateY: 0.62, sillR: 0.34, mk: 1.35, handleR: -0.4,
    deco: (K) => {
      grille(K, [[0, 0.68, 0.86], [0.48, 0.68, 0.86]], { slats: 3, t: 0.01 }); led(K, [[0.54, 0.68, 0.84], [0.84, 0.68, 0.9], [1.0, 0.74, 0.94]], { eyes: [[0.7, 0.77, 0.05]] }); K.onSkin('F', [[0, 0.33, 0.58], [1.06, 0.33, 0.58]], 0.03, 0x232427, 255, { thick: true }); K.onSkin('R', [[0, 0.34, 0.52], [1.06, 0.34, 0.52]], 0.05, 0x232427, 255, { thick: true });
      line(K, -2.3, 2.1, 0.62, 0.62, 0.03, 0.014, 0x232427); K.onSkin('R', [[0.9, 0.98, 1.22], [1.0, 0.98, 1.22]], 0.012, TAIL, EMIT, { thick: true }); K.onSkin('R', [[0.9, 0.78, 0.96], [1.0, 0.78, 0.96]], 0.01, 0xffa53a, METAL); beltTrim(K, 0.55, 1.95, 0x141416);
      vanBack(K); filler(K, -2.1, 0.95);
    } },
  // ---------------------------------------------------------------- lights and sirens
  police: { L: 4.92, W: 1.92, sill: 0.2, r: 0.355, w: 0.245, fz: 1.5, rz: -1.45, tyre: 0.7, rim: 'steel', rimCol: 0x4a4d54, belt: [[-2.46, 1.0], [-1.7, 1.03], [-0.3, 0.98], [1.0, 0.95], [1.8, 0.9], [2.46, 0.78]], yr: 1.49, cf: 1.04, rf: 0.28, rr: -0.92, cr: -1.82, xr: 0.61, xt: 0.04, d1: 0.82, d0: -0.3, e0: -1.26, noseD: 0.45, noseN: 6, tailD: 0.35, tailN: 7, sy: 0.5, sz: 0.04, sx: 0.41, rear: true, steer: 'sport', int: [0x17181b, 0x24262b, 0x141416], glow: 0x6ab4ff, hl: [0.74, 0.7], tl: [0.72, 0.86], plateText: 'MPD 911', plateY: 0.56, screen: 0.14,
    paintOf: (z, t, part) => (part === 'S' ? (z > -1.28 && z < 0.84 ? [0xffffff, PAINT] : [0x101116, PAINT]) : part === 'T' || part === 'P' || part === 'A' ? [0xffffff, PAINT] : [0x101116, PAINT]), hoodCol: [0x101116, PAINT], mirCol: 0x17181b,
    deco: (K) => {
      grille(K, [[0, 0.56, 0.74], [0.5, 0.57, 0.74], [0.56, 0.6, 0.72]], { slats: 4 }); led(K, [[0.58, 0.63, 0.74], [0.78, 0.62, 0.765], [1.02, 0.67, 0.79]], { eyes: [[0.7, 0.69, 0.034], [0.84, 0.7, 0.034]] }); K.onSkin('F', [[0, 0.3, 0.46], [0.68, 0.3, 0.46]], 0.003, 0x0b0b0d);
      for (const s of [0.34]) { K.pipe(K.B, [[s, 0.3, K.L2 + 0.0], [s, 0.42, K.L2 + 0.15], [s, 0.74, K.L2 + 0.15], [s, 0.84, K.L2 + 0.04]], 0.026, 8, 0x17181b); } for (const y of [0.44, 0.62, 0.76]) K.B.boxMM(0, y, K.L2 + 0.13, 0.36, y + 0.045, K.L2 + 0.17, 0x17181b);
      rear(K, [[0.44, 0.82, 0.92], [0.74, 0.8, 0.94], [1.0, 0.84, 0.96]], { bars: [[0.15, 0.4], [0.6, 0.85]] }); diffuser(K, 0.62, 0.42); exhaust(K, 0.52, 0.32, 0.04, 0); sill(K); lip(K, 0.03);
      K.onSkin('S', [[-2.1, 0.6, 0.645], [1.95, 0.56, 0.605]], 0.003, 0x1f5fd0); K.onSkin('S', [[-2.1, 0.575, 0.59], [1.95, 0.535, 0.55]], 0.003, 0xd4a23a, METAL); K.label(0.26, 0.69, 'POLICE', 0.15, 0x12131a, 255, 0); K.label(-0.78, 0.71, 'MIAMI', 0.09, 0x1f5fd0, 255, 1); K.label(-1.78, 0.74, '305', 0.1, 0xf4f4f0, 255);
      const p = K.roofAt(0, 0.5), y = p[1]; K.A.boxMM(-0.62, y - 0.005, p[2] - 0.15, 0.62, y + 0.03, p[2] + 0.15, 0x17181b); K.rbox(K.A, -0.6, y + 0.03, p[2] - 0.12, -0.06, y + 0.11, p[2] + 0.12, 0.025, 0x101f5a, METAL); K.rbox(K.A, 0.06, y + 0.03, p[2] - 0.12, 0.6, y + 0.11, p[2] + 0.12, 0.025, 0x5a0d14, METAL); K.A.boxMM(-0.06, y + 0.03, p[2] - 0.1, 0.06, y + 0.1, p[2] + 0.1, 0xd9dade);
      const m = K.wsAt(0.82, 0.12); if (K.hi) { K.A.sphere(m[0] + 0.08, m[1] + 0.06, m[2] - 0.02, 0.055, 0.055, 0.065, 10, 7, 0x17181b); K.A.cyl(m[0] + 0.08, m[1] + 0.06, m[2] + 0.03, 0.044, 0.02, 12, 0xe8ecf2, METAL, 'z'); K.A.boxMM(-0.56, 0.95, -0.58, 0.56, 1.36, -0.565, 0x2a2c31, 255, { bottom: true }); }
    }, lightbar: [1.55, -0.2] },
};

// back doors of a van: a seam, handles, hinges
function vanBack(K) {
  const z = -K.L2; K.B.boxMM(0, 0.6, z - 0.012, 0.006, 2.08, z + 0.03, 0x0a0a0b, 255, { bottom: true });
  if (!K.hi) return;
  K.B.boxMM(0.05, 1.12, z - 0.035, 0.09, 1.3, z, 0x1b1c1f, 255, { bottom: true }); for (const y of [0.8, 1.86]) K.B.boxMM(0.8, y, z - 0.03, 0.87, y + 0.07, z + 0.02, 0x1b1c1f, 255, { bottom: true });
}
const V = SPECS.van;
// QuickBuck's cash van: the bank's green band, a badge, amber beacons, steel plates on the doors
SPECS.qbvan = { ...V, deco: (K) => {
  V.deco(K); K.onSkin('S', [[-2.45, 0.74, 0.98], [2.0, 0.74, 0.98]], 0.004, 0x10b65a); K.label(-1.55, 0.8, 'QUICKBUCK', 0.13, 0xffffff, 255, -1, 0.012); K.label(-1.4, 1.5, 'QB', 0.32, 0x10b65a, 255, -1, 0.012);
  const p = K.roofAt(0, 0.93); K.A.boxMM(-0.6, p[1] - 0.01, p[2] - 0.1, 0.6, p[1] + 0.09, p[2] + 0.1, 0xffa020, EMIT); K.B.boxMM(0.04, 0.66, -K.L2 - 0.03, 0.88, 1.04, -K.L2, 0x8a8f96, METAL, { bottom: true });
} };
// Mr. Freezy: pink skirt, a serving hatch with an awning, a giant cone on the roof
SPECS.icecream = { ...V, rimCol: 0xfff3f8, deco: (K) => {
  V.deco(K); K.onSkin('S', [[-2.45, 0.33, 0.7], [2.0, 0.33, 0.7]], 0.005, 0xff9ec4); K.label(-1.75, 0.82, 'MR FREEZY', 0.16, 0xffffff, 255, -1, 0.012);
  for (const [z0, z1] of [[-2.1, -0.75]]) { const x = K.xg(-1.4, 1.7) + 0.006; K.A.boxMM(x - 0.02, 1.32, z0, x + 0.012, 1.98, z1, 0x2a2b30, 255); K.A.boxMM(x, 1.36, z0 + 0.04, x + 0.016, 1.94, z1 - 0.04, 0xffe9b0, EMIT); K.A.boxMM(x, 1.27, z0 - 0.02, x + 0.22, 1.31, z1 + 0.02, 0xf4f4f0, 255, { bottom: true });
    const n = K.hi ? 9 : 3; for (let i = 0; i < n; i++) { const a = z0 - 0.04 + ((z1 - z0 + 0.08) * i) / n, c = z0 - 0.04 + ((z1 - z0 + 0.08) * (i + 1)) / n, col = i % 2 ? 0xffffff : 0xff6f9f; K.A.quad([x, 2.02, a], [x + 0.5, 1.86, a], [x + 0.5, 1.86, c], [x, 2.02, c], col); K.A.quad([x, 2.02, a], [x, 2.02, c], [x + 0.5, 1.86, c], [x + 0.5, 1.86, a], col); } }
  const y = K.roofAt(0, 0.35)[1]; K.A.cyl(0, y - 0.02, -0.9, 0.05, 0.85, K.hi ? 18 : 8, 0xd9a35b, 255, 'y', 0.36); K.A.sphere(0, y + 0.92, -0.9, 0.4, 0.34, 0.4, K.hi ? 18 : 8, K.hi ? 12 : 5, 0xffb6d5); K.A.sphere(0.05, y + 1.28, -0.9, 0.27, 0.24, 0.27, K.hi ? 14 : 7, K.hi ? 10 : 4, 0xfff6e8); K.A.sphere(0.05, y + 1.56, -0.9, 0.075, 0.075, 0.075, 10, 7, 0xd81e3a);
} };
SPECS.swat = { ...V, rim: 'black', rimCol: 0x232428, tint: 0x0a0c10, deco: (K) => {
  V.deco(K); K.label(-1.4, 1.42, 'SWAT', 0.32, 0xe8e8e4, 255, -1, 0.012); K.label(1.1, 0.82, 'MPD', 0.12, 0xe8e8e4, 255, 0, 0.012);
  for (const s of [0.36, 0.7]) K.pipe(K.B, [[s, 0.36, K.L2 + 0.02], [s, 0.46, K.L2 + 0.2], [s, 0.94, K.L2 + 0.2], [s, 1.02, K.L2 + 0.02]], 0.03, 8, 0x0d0d0f); for (const y of [0.5, 0.72, 0.92]) K.B.boxMM(0, y, K.L2 + 0.175, 0.74, y + 0.06, K.L2 + 0.225, 0x0d0d0f, 255, { bottom: true });
  const p = K.roofAt(0, 0.4); K.A.boxMM(-0.5, p[1] - 0.02, -1.2, 0.5, p[1] + 0.06, -0.3, 0x1b1c1f); for (const x of [-0.7, 0.7]) K.A.boxMM(x - 0.02, p[1] + 0.02, -2.2, x + 0.02, p[1] + 0.07, 0.8, 0x1b1c1f, 255, { bottom: true });
}, lightbar: [2.3, 0.95] };
// Sentinel armoured truck: a short bonnet, thick little windows, a riveted steel box with two locked doors
SPECS.armored = { L: 6.2, W: 2.2, sill: 0.5, r: 0.48, w: 0.32, fz: 2.22, rz: -1.75, tyre: 0.6, rim: 'truck', noseD: 0.3, noseN: 9, tailD: 0.16, tailN: 14, sp: BOXSIDE, fp: FLAT, rp: [[0, 0.05], [0.1, 0.01], [1, 0.01]], belt: [[-3.1, 1.42], [1.0, 1.44], [2.1, 1.4], [3.1, 1.24]], yr: 2.42, cf: 2.12, rf: 1.72, rr: 0.72, cr: 0.68, xr: 0.92, xt: 0.0, rc: 0.02, hc: 0.02, dc: 0, wb: 0.05, wt: 0.02, rwb: 0, rwt: 0, rwBow: 0, wsBow: 0, ap: 0.12, cp: 0.4, rail: 0.13, frame: 0.05, d1: 1.58, d0: 0.8, bp: 0.03,
  sy: 1.06, sz: 1.12, sx: 0.5, rec: 0.05, zb: 0.86, steer: 'truck', wheelY: 0.28, int: [0x30343a, 0x3a3f46, 0x1a1c20], hl: [0.86, 1.0], tl: [0.95, 0.86], plateY: 0.72, sillR: 0.52, tint: 0x10181f, crown: 0.03, mk: 1.3, plateText: 'SNT 001', arch: 0x2a2d33, clad: 0.1,
  deco: (K) => {
    const B = K.B, GOLD = 0xc9a75a, STEEL = 0x9aa0a6; K.rbox(B, -0.05, 0.62, -3.12, 1.15, 2.82, 0.72, 0.05, 0xffffff, PAINT, 0.2); B.boxMM(0.0, 0.6, -3.14, 1.165, 0.78, 0.74, 0x2a2d33, METAL, { bottom: true });
    B.boxMM(1.14, 1.56, -3.0, 1.162, 1.86, 0.62, GOLD, 255, { bottom: true }); if (K.hi) { for (let z = -2.95; z < 0.7; z += 0.24) for (const y of [0.86, 2.68]) B.boxMM(1.15, y, z, 1.168, y + 0.035, z + 0.035, STEEL, METAL, { bottom: true }); for (const z of [-1.95, -0.7]) B.boxMM(1.148, 0.8, z, 1.153, 2.72, z + 0.012, 0x55585e, METAL); for (const s of [1, -1]) { K.A.push(K.T(s * 1.172, 2.02, -1.2).multiply(K.RY(s * Math.PI / 2))); K.text(K.A, 'SENTINEL', 0, 0, 0, 0.072, 0x1d2430); K.A.pop(); } }
    B.boxMM(0.02, 0.86, -3.17, 1.02, 2.66, -3.1, STEEL, METAL, { bottom: true }); B.boxMM(0, 0.86, -3.19, 0.014, 2.66, -3.16, 0x24272c); B.boxMM(0.1, 1.5, -3.23, 0.17, 1.86, -3.16, 0x24272c, METAL, { bottom: true }); B.boxMM(0.42, 2.0, -3.185, 0.72, 2.2, -3.17, 0x0c0f13, METAL); if (K.hi) for (const y of [1.0, 1.7, 2.4]) K.rbox(B, 0.96, y, -3.22, 1.1, y + 0.12, -3.14, 0.02, 0x3a3f46, METAL);
    B.boxMM(0, 0.5, -3.42, 0.95, 0.58, -3.1, 0x24272c, METAL, { bottom: true }); B.boxMM(0.62, 2.82, -2.9, 0.86, 2.95, -2.68, 0xffa020, EMIT); B.boxMM(0, 2.82, 0.3, 0.7, 2.93, 0.5, 0xffa020, EMIT); B.boxMM(0, 2.82, -1.4, 0.45, 2.96, -0.5, STEEL, METAL);
    grille(K, [[0, 0.86, 1.12], [0.55, 0.86, 1.12]], { slats: 4, t: 0.012, col: 0x55585e }); K.onSkin('F', [[0.68, 0.9, 1.1], [1.0, 0.9, 1.1]], 0.004, GLOSS, METAL); K.lamp('F', 0.8, 1.0, 0.07, { ring: 0x55585e }); K.onSkin('F', [[0.93, 0.92, 1.08], [1.02, 0.92, 1.08]], 0.01, 0xffa53a, METAL);
    K.rbox(B, -0.05, 0.5, K.L2 - 0.04, 1.12, 0.78, K.L2 + 0.16, 0.04, 0x24272c, METAL); for (const x of [0.34, 0.8]) K.pipe(B, [[x, 0.7, K.L2 + 0.12], [x, 1.2, K.L2 + 0.14]], 0.03, 8, 0x24272c, METAL); K.pipe(B, [[0, 1.18, K.L2 + 0.14], [0.86, 1.18, K.L2 + 0.14]], 0.03, 8, 0x24272c, METAL);
    K.onSkin('R', [[0.9, 0.66, 0.82], [1.06, 0.66, 0.82]], 0.06, TAIL, EMIT, { thick: true }); beltTrim(K, 0.75, 2.05, 0x2a2d33);
  } };
// Metro bus: low floor, a wall of glass, rows of seats you can see from the street, a lit destination board
SPECS.bus = { L: 11, W: 2.56, sill: 0.34, r: 0.48, w: 0.3, fz: 3.5, rz: -3.2, tyre: 0.6, rim: 'steel', noseD: 0.35, noseN: 8, tailD: 0.25, tailN: 10, sp: [[0, 0.04], [0.08, 0.008], [1, 0.008]], fp: [[0, 0.06], [0.1, 0], [0.5, 0], [1, 0.06]], rp: [[0, 0.05], [0.1, 0.01], [1, 0.02]], belt: [[-5.5, 1.22], [5.5, 1.22]], yr: 2.98, cf: 5.3, rf: 5.02, rr: -5.28, cr: -5.42, xr: 1.2, xt: 0.02, rc: 0.08, hc: 0, dc: 0, wb: 0.12, wt: 0.08, rwb: 0, rwt: 0, adF: 0.03, adR: 0.03, ap: 0.09, cp: 0.35, rail: 0.22, frame: 0.03, flare: 0, wins: [[3.98, 4.96], [2.66, 3.86], [1.34, 2.54], [0.02, 1.22], [-1.3, -0.1], [-2.62, -1.42], [-3.94, -2.74], [-5.1, -4.06]],
  sy: 1.18, sz: 4.1, sx: 0.76, rec: 0.05, zb: -5.1, steer: 'truck', int: [0x24406a, 0x2f5aa0, 0x2a2c31], liner: 0xd8d8d4, console: false, screen: 0.08, hl: [0.95, 0.72], tl: [1.06, 1.0], plateY: 0.62, crown: 0, crownR: 0, plateText: 'BUS 305', dashY: 1.36, mirror: false,
  deco: (K) => {
    const B = K.B, A = K.A; K.onSkin('F', [[0.62, 0.62, 0.82], [1.12, 0.64, 0.84]], 0.004, GLOSS, METAL); for (const p of [0.76, 0.95]) K.lamp('F', p, 0.73, 0.062, { ring: 0x3a3c42 }); K.onSkin('F', [[1.06, 0.66, 0.82], [1.16, 0.67, 0.82]], 0.01, 0xffa53a, METAL); K.onSkin('F', [[0, 0.36, 0.52], [1.3, 0.36, 0.52]], 0.04, 0x1d1e21, 255, { thick: true }); K.onSkin('F', [[0, 0.9, 1.16], [1.18, 0.9, 1.16]], 0.004, 0x121317, METAL);
    K.onSkin('R', [[1.0, 0.72, 1.12], [1.14, 0.72, 1.12]], 0.008, TAIL, EMIT, { thick: true }); K.onSkin('R', [[0, 0.36, 0.5], [1.25, 0.36, 0.5]], 0.04, 0x1d1e21, 255, { thick: true }); if (K.hi) for (let y = 0.8; y < 1.15; y += 0.05) K.onSkin('R', [[0, y, y + 0.018], [0.7, y, y + 0.018]], 0.008, 0x1b1c20);
    K.onSkin('S', [[-5.2, 0.9, 1.06], [5.1, 0.9, 1.06]], 0.004, 0xffffff, 255); K.onSkin('S', [[-5.2, 0.84, 0.875], [5.1, 0.84, 0.875]], 0.004, 0xff4fa3, 255); if (K.hi) K.label(0.6, 0.93, 'MIAMI METRO', 0.1, 0x1c3a6e, 255, -1, 0.012);
    A.boxMM(-0.86, 2.62, 5.05, 0.86, 2.88, 5.1, 0x0b0b0d); A.boxMM(-0.84, 2.64, 5.1, 0.84, 2.86, 5.105, 0x1a1206, EMIT, { bottom: true }); if (K.hi) K.text(A, '305 OCEAN DRIVE', 0, 2.7, 5.108, 0.022, 0xffb300, EMIT);
    // folding doors on the kerb side, roof units, mirrors on stalks
    for (const [z0, z1] of [[4.0, 4.94], [-0.62, 0.62]]) { A.boxMM(-1.296, 0.36, z0, -1.24, 2.72, z1, 0x17181b, 255, { bottom: true }); const n = 2; for (let i = 0; i < n; i++) { const a = z0 + 0.05 + ((z1 - z0 - 0.05) * i) / n, c = z0 + ((z1 - z0 - 0.05) * (i + 1)) / n; A.boxMM(-1.302, 0.5, a, -1.29, 2.62, c, 0x223040, GLASS); } }
    B.boxMM(0, 3.02, -3.6, 0.8, 3.24, -1.4, 0xe6e6e2); B.boxMM(0, 3.02, 1.2, 0.7, 3.18, 2.8, 0xe6e6e2); K.pipe(B, [[1.2, 2.6, 5.1], [1.42, 2.62, 5.4], [1.44, 2.3, 5.44]], 0.022, 6, 0x17181b); K.rbox(B, 1.34, 1.86, 5.38, 1.56, 2.3, 5.5, 0.03, 0x17181b);
    if (K.hi) { for (let z = -4.5; z < 3.2; z += 0.86) { if (Math.abs(z + 3.2) < 0.5) continue; for (const x of [0.38, 0.84]) { K.rbox(B, x, 0.62, z, x + 0.42, 0.74, z + 0.42, 0.03, 0x24406a); K.rbox(B, x, 0.72, z - 0.06, x + 0.42, 1.3, z + 0.02, 0.03, 0x2f5aa0); } } for (const z of [3.0, 1.1, -0.9, -2.6]) K.pipe(B, [[0.32, 0.4, z], [0.32, 2.85, z]], 0.018, 6, 0xffd23f, METAL); K.pipe(B, [[0.32, 2.7, -4.8], [0.32, 2.7, 3.4]], 0.016, 6, 0xffd23f, METAL); B.boxMM(0.7, 2.86, -4.9, 0.95, 2.88, 4.4, 0xfff4e0, EMIT, { bottom: true }); }
  } };

{ // Swamp Monster: the pickup's body on a lifted frame (every height moves up with it)
  const P = SPECS.pickup, up = 0.98, r = 0.82;
  SPECS.monster = { ...P, L: 5.0, W: 1.98, sill: P.sill + up, sillR: P.sillR + up, belt: P.belt.map(([z, y]) => [z, y + up]), yr: P.yr + up, sy: P.sy + up, bed: P.bed + up, plateY: P.plateY + up, hl: [0.74, 0.9 + up], tl: [0.9, 0.95 + up], r, w: 0.62, tyre: 0.5, rim: 'truck', rimCol: 0xffd400, fz: 1.6, rz: -1.52, monster: up,
    deco: (K) => {
      const F2 = (pts) => pts.map(([p, a, b]) => [p, a + up, b + up]);
      grille(K, F2([[0, 0.76, 0.98], [0.54, 0.76, 0.98]]), { slats: 2, t: 0.018, col: 0x26272b, frame: 0x26272b }); led(K, F2([[0.6, 0.78, 0.98], [0.94, 0.78, 0.98]]), { eyes: [[0.77, 0.89 + up, 0.052]] }); K.onSkin('F', F2([[0, 0.46, 0.62], [1.02, 0.46, 0.62]]), 0.055, 0x17181b, 255, { thick: true });
      K.onSkin('R', F2([[0.855, 0.8, 1.08], [0.975, 0.8, 1.08]]), 0.012, TAIL, EMIT); K.onSkin('S', F2([[-2.4, 0.62, 0.7], [-1.0, 0.68, 0.95], [0.4, 0.62, 0.7], [2.0, 0.66, 0.78]]), 0.004, 0xb6ff3a);
      for (const z of [1.6, -1.52]) { K.B.cyl(0, r, z, 0.09, 0.95, 10, 0x3a3c42, METAL, 'x'); K.B.sphere(0, r, z, 0.22, 0.2, 0.2, 10, 7, 0x3a3c42, METAL); for (const s of [0.35, -0.35]) { K.pipe(K.B, [[0.72, r + 0.05, z + s * 0.2], [0.55, 1.42, z + s]], 0.045, 8, 0xffd400); K.pipe(K.B, [[0.66, r + 0.05, z + s * 0.1], [0.5, 1.42, z + s * 0.6]], 0.075, 8, 0xc01822); } }
      K.B.boxMM(0.42, 1.18, -2.3, 0.56, 1.36, 2.3, 0x1b1c1f, 255, { bottom: true }); for (const z of [-2, -0.6, 0.6, 2]) K.B.boxMM(0, 1.2, z - 0.06, 0.5, 1.32, z + 0.06, 0x1b1c1f, 255, { bottom: true });
      const y = K.yRail(-0.4) + 0.02, x = K.S.xr - 0.02; K.pipe(K.B, [[0.82, 2.1, -0.62], [x, y + 0.05, -0.62], [x - 0.1, y + 0.12, -0.62], [0, y + 0.12, -0.62]], 0.04, 8, 0x17181b); for (const p of [0.16, 0.46]) { K.B.cyl(p, y + 0.24, -0.62, 0.09, 0.05, 14, 0x26272b, METAL, 'z'); K.B.cyl(p, y + 0.24, -0.57, 0.075, 0.012, 14, HEAD, EMIT, 'z'); } K.pipe(K.B, [[0.62, 1.7, -0.7], [0.62, y + 0.3, -0.72], [0.62, y + 0.42, -0.86]], 0.05, 8, CHROME, METAL);
    } };
}
