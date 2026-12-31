// Minimap (top-left, rotates with the camera), the sat-nav banner under it, and the fullscreen Maps app: filters on
// the left (every place has a category and a type), place cards with Go, and turn-by-turn directions.
import { isleOutline } from './bay.js';
import { precinctMask } from './precincts.js';
import { G, clamp, dist, bus, escapeHtml, angWrap, angDiff, how } from './game.js';
import { WORLD, AIRPORT, CLOTHES_SUBS } from './map.js';
import { railPath, stationName } from './metro.js';
import { Hub } from './hub.js';
import { ico, ICON } from './icons.js';
import { plan, project, snap, turnKind, compass, fmtDist, fmtEta } from './route.js';
import { SeaChart, waterName } from './seachart.js';
import { HOLES, LAKE, POND, BUNKERS, COURTS, HOUSE, BARN, HELIPAD } from './aurelia.js';

const S = 0.5; // pixels per metre on the pre-rendered map

const FOV = 32 * Math.PI / 180, MINZ = 0.8, MAXZ = 20; // (FOV: the same as in map3d.js)
// the map's own colours: calm land, bright streets, water that gets lighter towards the shore
const MC = { sea: '#155379', shoal: '#1d6c8f', shallow: '#2b87a3', land: '#2d2f40', block: '#383b50', house: '#4b4f6a', tower: '#68709a', park: '#3c7d52', wild: '#4c7550', swamp: '#456b52', sand: '#dcc891', main: '#ece7f4', road: '#a6a4bd', pave: '#5f6276', dock: '#a5855c' };
const FONT = '"Barlow Condensed", sans-serif', HEAD = 'Oswald, "Barlow Condensed", sans-serif';

// ------------------------------------------------------------ places: every one has a category and a type
export const CATS = [
  { id: 'story', name: 'Story & Races', g: 'star', col: '#e08a00' },
  { id: 'stores', name: 'Stores', g: 'store', col: '#c77a00' },
  { id: 'food', name: 'Food & Nightlife', g: 'cup', col: '#e8417e' },
  { id: 'money', name: 'Banks & Jewelers', g: 'bank', col: '#2f9e44' },
  { id: 'cars', name: 'Cars & Garages', g: 'car', col: '#2a6fe0' },
  { id: 'property', name: 'Property', g: 'home', col: '#a8703a' },
  { id: 'city', name: 'City & Travel', g: 'tower', col: '#6a4fd8' },
  { id: 'keys', name: 'Keys & Sea', g: 'anchor', col: '#0f8fa0' },
];
const CAT = Object.fromEntries(CATS.map((c) => [c.id, c]));
// type -> [category, name, icon (or a letter), colour, how early it shows: 0 always, 1 a little closer, 2 up close]
const SUBS = {
  sunny: ['stores', 'Sunny Mart', 'store'], bodega: ['stores', 'Bodegas', 'store'], liquor: ['stores', 'Soda shops', 'cup'], gas: ['stores', 'Gas-N-Go', 'fuel'],
  pharm: ['stores', 'Pharmacies', 'cross', '#2f9e7a'], ammo: ['stores', 'AmmoStation', 'aim', '#b5541c'], cell: ['stores', 'CellFix', 'phone'], pawn: ['stores', 'Pawn Kings', 'ring'],
  clothing: ['stores', 'Clothing', 'shirt', '#d6457e'], vape: ['stores', 'Comic shops', 'book'], cigar: ['stores', 'Record shops', 'disc'],
  cafes: ['food', 'Cafés', 'cup'], donut: ['food', 'Donut Daze', 'disc'], pizza: ['food', 'Pizza', 'fork'], taco: ['food', 'Tacos El Santo', 'fork'],
  patio: ['food', 'El Patio', 'fork'], club: ['food', 'Club Neon', 'music', '#9b2fff', 1], hotel: ['food', 'Hotel Flamingo', 'bed', '', 1], casino: ['food', 'Flamingo Casino', 'star', '#ff2fa0', 0],
  banks: ['money', 'Banks', 'bank', '', 1], reserve: ['money', 'Federal Reserve', 'bank', '#8a7322', 1], qb: ['money', 'QuickBuck', 'Q', '#0f9f58'], jewel: ['money', 'Jewelers', 'gem', '#1f9e9e'],
  garage: ['cars', 'Garages', 'P', '#3a4a86'], pgarage: ['cars', 'Private garages', 'P', '#5a3f8a'], dealer: ['cars', 'Sunset Motors', 'car', '', 1], bikeshop: ['cars', 'Wheelie World', 'bike', '', 1],
  autoshop: ['cars', 'Auto Shops', 'wrench'], spray: ['cars', 'Spray-N-Pray', 'spray'], chop: ['cars', "Rosa's Chop Shop", 'gear', '', 1], hopcity: ['cars', 'Hop City Customs', 'wrench', '', 1],
  apartments: ['property', 'Apartments', 'home'], offices: ['property', 'Offices', 'office', '', 1], towers: ['property', 'Landmark towers', 'tower', '', 1], gyms: ['property', 'Gyms', 'gym'],
  warehouse: ['property', 'Warehouses', 'box', '', 1], nightclub: ['property', 'Nightclubs', 'music', '#b8328a', 1], bases: ['property', 'Bases', 'lock', '', 1], hangars: ['property', 'Hangars', 'plane'],
  hospital: ['city', 'Hospital', 'cross', '#e03131', 0], police: ['city', 'Police', 'shield', '#1c3fa8', 1], metro: ['city', 'Metrorail', 'train', '#e0701a'], airport: ['city', 'Airport', 'plane', '', 0],
  sights: ['city', 'Out of town', 'leaf', '#4f8a3a', 1], ports: ['city', 'Ports', 'anchor', '', 0], govtower: ['city', 'Government Tower', 'tower', '', 1], other: ['city', 'Other', 'pin'],
  races: ['story', 'Races', 'flag', '#1b1b22', 0],
  golf: ['city', 'Golf', 'golf', '#2f8f4a', 0], tennis: ['city', 'Tennis', 'tennis', '#c2702a', 1], ferry: ['keys', 'Car ferry', 'anchor', '#1f6f86', 0],
  mansions: ['property', 'Mansions', 'home', '#c0568c', 1], piers: ['keys', 'Piers & yachts', 'boat', '#0f8fa0', 0],
  keyshops: ['keys', 'Keys shops', 'fish', '#0f8fa0', 1], airfields: ['keys', 'Airfields', 'plane', '#2a6fe0', 1], fishspots: ['keys', 'Your fishing spots', 'fish', '#1c8fd6', 1], wrecks: ['keys', 'Wrecks (tips)', 'anchor', '#8a6a2a', 1],
};
// one tap: only these, the nearest one picked with its Go button. @mine and @jobs aren't types but questions (vis, below)
const QUICK = [
  { id: 'mine', name: 'Yours', g: 'home', subs: ['@mine'] }, { id: 'jobs', name: 'Jobs', g: 'star', subs: ['@jobs'] }, { id: 'wear', name: 'Clothes', g: 'shirt', subs: ['clothing'] },
  { id: 'cars', name: 'Garages', g: 'car', subs: ['garage', 'pgarage', 'autoshop', 'spray'] }, { id: 'food', name: 'Food', g: 'fork', subs: ['cafes', 'donut', 'pizza', 'taco', 'patio'] }, { id: 'money', name: 'Money', g: 'bank', subs: ['banks', 'qb', 'jewel', 'reserve'] },
  { id: 'health', name: 'Health', g: 'cross', subs: ['hospital', 'pharm'] }, { id: 'docks', name: 'Docks', g: 'boat', subs: ['piers', 'ports', 'keyshops', 'ferry'] }, { id: 'fly', name: 'Flying', g: 'plane', subs: ['airport', 'airfields', 'hangars'] }, { id: 'out', name: 'Explore', g: 'leaf', subs: ['sights', 'wrecks', 'fishspots'] },
];
const AFLOAT = ['piers', 'ferry', 'ports', 'keyshops', 'mansions', 'wrecks', 'fishspots']; // what matters from a boat
// names on the map: [name, x, z, 0 = a district, 1 = water]
export const NAMES = [['WYNWOOD', -350, -620], ['DOWNTOWN', -80, -60], ['BRICKELL', -100, 480], ['LITTLE HAVANA', -750, 400], ['ALLAPATTAH', -950, -450], ['MIDTOWN', -490, -170], ['COCONUT GROVE', -100, 780], ['MIAMI BEACH', 850, -500], ['SOUTH BEACH', 850, 450], ['PORT OF MIAMI', 405, 366], ['FUERA STREETS', -1470, 0], ['THE EVERGLADES', -2300, -420], ['SOUTH DADE', -760, 1500], ['MIA', -710, -1180],
  ['Biscayne Bay', 400, -480, 1], ['Biscayne Bay', 395, 700, 1], ['Florida Bay', -1500, 2560, 1], ['Atlantic Ocean', 420, 2700, 1], ['ISLA AURELIA', 720, -1650], ['Atlantic Ocean', -700, 4250, 1], ['The Gulf', -2350, 1500, 1]];
// what's drawn on a pin: white icons, made once from the icon set
const GLYPHS = {};
function glyph(k) {
  let i = GLYPHS[k]; if (i) return i.ok ? i : null; if (!ICON[k]) return null;
  i = GLYPHS[k] = new Image(); i.onload = () => { i.ok = true; }; i.src = 'data:image/svg+xml,' + encodeURIComponent(ICON[k].replace('<svg class="ico"', '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"').replace(/currentColor/g, '#fff')); return null;
}
const isLetter = (g) => typeof g === 'string' && g.length === 1;
const mark = (g) => (isLetter(g) ? escapeHtml(g) : ico(ICON[g] ? g : 'pin')); // the same thing in the lists
const titleCase = (s) => s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
const WIDE = 760; // narrower than this, the panel and card float over the map instead of sitting beside it

// sat-nav arrows (24x24, stroked)
const AR = {
  straight: 'M12 21V4M6 10l6-6 6 6',
  right: 'M7 21v-8a5 5 0 0 1 5-5h8M16 4l4 4-4 4', left: 'M17 21v-8a5 5 0 0 0-5-5H4M8 4L4 8l4 4',
  'slight-right': 'M9 21v-7l8-8M11 5h6v6', 'slight-left': 'M15 21v-7L7 6M13 5H7v6',
  'sharp-right': 'M8 3v10l9 7M17 13v7h-7', 'sharp-left': 'M16 3v10l-9 7M7 13v7h7',
  uturn: 'M17 21V10a5 5 0 0 0-10 0v7M3 13l4 4 4-4', off: 'M12 21v-3M12 14v-3M12 7V4M6 10l6-6 6 6',
};
export function arrowSvg(kind) {
  if (kind === 'arrive') return '<svg viewBox="0 0 24 24"><path d="M12 22s-7-6.6-7-12a7 7 0 0 1 14 0c0 5.4-7 12-7 12z" fill="currentColor"/><circle cx="12" cy="10" r="2.6" fill="#2a0d44"/></svg>';
  return `<svg viewBox="0 0 24 24"><path d="${AR[kind] || AR.straight}" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}
const stepText = (st, label) => (st.kind === 'arrive' ? `Arrive at ${label}${st.side ? `, on your ${st.side}` : ''}` : st.text);

export class Minimap {
  constructor() {
    this.cv = document.getElementById('minimap');
    this.ctx = this.cv.getContext('2d');
    this.full = document.getElementById('fullmap');
    this.turnEl = document.getElementById('turn');
    this.route = null; // { x, z, label, user, nav: plan(), i, s }
    this.t = 0;
    this.zoom = 2.4; this.vx = 0; this.vz = 0; this.fs = 1; this.fdpr = 1;
    this.sel = null; this.hits = []; this.openCats = new Set(); this.near = null;
    this.turn = 0; this.tiltK = 1; this.k3 = 0; // how the 3D map is held (Ultra): turned, tilted, and 0 = flat .. 1 = 3D
    this.chart = new SeaChart(G.map);
    this.lastOut = { x: 0, z: 0 };
    this.prerender();
    this.bindFull();
    this.resize();
    addEventListener('resize', () => this.resize());
    const open = (e) => { e.preventDefault(); this.openFull(); };
    for (const el of [this.cv, this.turnEl]) { el.addEventListener('click', open); el.addEventListener('touchstart', open, { passive: false }); }
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.cv.width = Math.max(1, Math.round(this.cv.clientWidth * dpr)); this.cv.height = Math.max(1, Math.round(this.cv.clientHeight * dpr));
    this.dpr = dpr;
    this.t = 0; // redraw right away (resizing clears the canvas)
    if (this.isOpen) this.drawFull();
  }

  prerender() {
    const m = G.map;
    const W = Math.ceil((WORLD.maxX - WORLD.minX) * S), H = Math.ceil((WORLD.maxZ - WORLD.minZ) * S);
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const x = c.getContext('2d');
    const X = (wx) => (wx - WORLD.minX) * S, Z = (wz) => (wz - WORLD.minZ) * S;
    // everything that's drawn is also written down: the 3D map (map3d.js) is made from the same list
    const L = this.layers = [];
    const rect = (r, col, tag, edge) => { x.fillStyle = col; x.fillRect(X(r.x0), Z(r.z0), (r.x1 - r.x0) * S, (r.z1 - r.z0) * S); L.push({ x0: r.x0, z0: r.z0, x1: r.x1, z1: r.z1, col, tag, edge }); };
    const poly = (pts, col, tag, edge) => { x.fillStyle = col; x.beginPath(); pts.forEach((p, i) => (i ? x.lineTo(X(p[0]), Z(p[1])) : x.moveTo(X(p[0]), Z(p[1])))); x.fill(); L.push({ pts, col, tag, edge }); };
    const round = (r, d) => { const o = []; for (const [cx, cz, a0] of [[r.x1, r.z0, -Math.PI / 2], [r.x1, r.z1, 0], [r.x0, r.z1, Math.PI / 2], [r.x0, r.z0, Math.PI]]) for (let i = 0; i <= 4; i++) { const a = a0 + i / 4 * Math.PI / 2; o.push([cx + Math.cos(a) * d, cz + Math.sin(a) * d]); } return o; };
    const out = (pts, d) => { const cx = pts.reduce((q, p) => q + p[0], 0) / pts.length, cz = pts.reduce((q, p) => q + p[1], 0) / pts.length; return pts.map(([px, pz]) => { const l = Math.hypot(px - cx, pz - cz) || 1; return [px + (px - cx) / l * d, pz + (pz - cz) / l * d]; }); };
    const oval = (o, k = 1) => { const p = []; for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2, ca = Math.cos(a) * o.a * k, sa = Math.sin(a) * o.c * k, q = o.q || 0; p.push([o.x + ca * Math.cos(q) - sa * Math.sin(q), o.z + ca * Math.sin(q) + sa * Math.cos(q)]); } return p; };
    const cayo = (d) => { const I = m.island, o = [], z0 = I.z0 - Math.min(0, d), z1 = I.z1 + Math.min(0, d); for (let z = z0; z <= z1; z += 6) o.push([I.shore(z)[1] + d, z]); for (let z = z1; z >= z0; z -= 6) o.push([I.shore(z)[0] - d, z]); return o; };
    x.fillStyle = MC.sea; x.fillRect(0, 0, W, H);
    // the shallows: lighter water along every coast, so a boat can see where it's getting tight
    for (const [d, col] of [[52, MC.shoal], [22, MC.shallow]]) {
      for (const r of [...(m.wild || []), ...m.land]) poly(round(r, d), col, 'shore');
      for (const I of m.isles2 || []) poly(out(isleOutline(I), d * 0.6), col, 'shore');
      for (const K of [...(m.keys || []), m.aurelia]) poly(K.pts.map((p, i) => [p[0] + K.nor[i][0] * d * 0.8, p[1] + K.nor[i][1] * d * 0.8]), col, 'shore');
      if (m.island) poly(cayo(d * 0.7), col, 'shore');
    }
    for (const r of m.wild || []) rect(r, r.name === 'glades' ? MC.swamp : MC.wild, 'land', '#6d7a56');
    for (const r of m.land) rect(r, MC.land, 'land', '#8f86a0');
    for (const f of m.fields || []) if (Number.isFinite(f.x0)) rect(f, '#6f8a4e');
    for (const w of m.wet || []) if (w.lake) poly(oval(w.lake), MC.shoal); else if (Number.isFinite(w.x0)) rect(w, MC.shoal);
    for (const I of m.isles2 || []) poly(isleOutline(I), MC.park, 'land', '#c9b27a');
    for (const M of m.marinas || []) for (const r of M.rects) rect(r, MC.dock);
    for (const E of m.estates || []) { for (const r of E.dock) rect(r, MC.dock); }
    for (const B of m.bases || []) rect({ x0: B.x - 42, z0: B.z - 42, x1: B.x + 42, z1: B.z + 42 }, '#6a6857');
    // Cutler Point Port + Cayo Negro (Andresk's island)
    if (m.port) { const P = m.port; rect({ x0: P.x0, z0: P.z0, x1: 140, z1: P.z1 }, MC.pave); for (const r of P.piers) rect(r, '#9aa0b2'); }
    if (m.island) { const I = m.island; poly(cayo(0), MC.sand, 'land', '#b79f6a'); poly(cayo(-10), MC.wild); rect(I.dock, MC.dock); rect(I.house, '#e6e0d8'); }
    // the Keys: sand-rimmed islands, docks, the airfields (the highway + bridges come with the road rects below)
    for (const K of m.keys || []) {
      for (const [d, col] of [[0, MC.sand], [9, MC.wild]]) poly(K.pts.map((p, i) => [p[0] - K.nor[i][0] * d, p[1] - K.nor[i][1] * d]), col, d ? undefined : 'land', '#c9b27a');
      for (const c of K.cuts || []) if (Number.isFinite(c.x0)) rect(c, MC.shallow);
    }
    for (const r of m.keysDocks || []) rect(r, MC.dock);
    // Isla Aurelia: sand, lawns, the plots along its streets, and all of the golf course
    { const K = m.aurelia; for (const [d, col] of [[0, MC.sand], [15, '#4a8a56']]) poly(K.pts.map((p, i) => [p[0] - K.nor[i][0] * d, p[1] - K.nor[i][1] * d]), col, d ? undefined : 'land', '#c9b27a');
      const spot = (px, pz, a, b, q, col) => poly(oval({ x: px, z: pz, a, c: b, q }), col), way = (H, w, col) => { for (let i = 1; i < H.line.length; i++) { const [ax, az] = H.line[i - 1], [bx, bz] = H.line[i], l = Math.hypot(bx - ax, bz - az), t = i === 1 ? Math.min(0.6, 34 / l) : 0, sx = ax + (bx - ax) * t, sz = az + (bz - az) * t, nx = (bz - az) / l * w, nz = -(bx - ax) / l * w; poly([[sx + nx, sz + nz], [bx + nx, bz + nz], [bx - nx, bz - nz], [sx - nx, sz - nz]], col); spot(sx, sz, w, w, 0, col); if (i < H.line.length - 1) spot(bx, bz, w, w, 0, col); } };
      for (const H of HOLES) if (H.pts.length) way(H, H.hw, '#66ad62'); for (const L2 of [LAKE, POND]) spot(L2.x, L2.z, L2.a, L2.b, 0, MC.shallow); for (const B of BUNKERS) spot(B[0], B[1], B[2] * B[3], B[2], B[4], '#ead9a6');
      for (const H of HOLES) { spot(...H.green, H.r + 1, H.r + 1, 0, '#9be08a'); spot(...H.tee, 5, 5, 0, '#8fd07f'); }
      for (const q of m.aurPlots) { rect({ x0: q.x0 + 1, z0: q.z0 + 1, x1: q.x1 - 1, z1: q.z1 - 1 }, '#5d9a63'); const s = q.yaw ? 1 : -1, w = Math.min(38, q.w * 0.62) / 2; rect({ x0: q.x - w, x1: q.x + w, z0: q.z + s * 4 - 9, z1: q.z + s * 4 + 9 }, '#e8e2d8'); }
      rect({ x0: HOUSE.x - HOUSE.w / 2, x1: HOUSE.x + HOUSE.w / 2, z0: HOUSE.z - HOUSE.d / 2, z1: HOUSE.z + HOUSE.d / 2 }, '#f0ead8'); rect({ x0: BARN.x - BARN.w / 2, x1: BARN.x + BARN.w / 2, z0: BARN.z - BARN.d / 2, z1: BARN.z + BARN.d / 2 }, '#d8cdb4'); for (const C of COURTS) rect({ x0: C.x - 8.5, x1: C.x + 8.5, z0: C.z - 17.5, z1: C.z + 17.5 }, '#c2703f');
      spot(HELIPAD.x, HELIPAD.z, 9, 9, 0, MC.pave); for (const r of m.aurDocks) rect(r, MC.dock); }
    for (const A of m.airfields || []) {
      rect(A.taxi, MC.pave); rect(A.drive, MC.pave); rect(A.apron, MC.pave); rect({ x0: A.x0, z0: A.z - A.w / 2, x1: A.x1, z1: A.z + A.w / 2 }, '#a7aabd');
      rect({ x0: A.hangar.x - A.hangar.w / 2, z0: A.hangar.z - A.hangar.d / 2, x1: A.hangar.x + A.hangar.w / 2, z1: A.hangar.z + A.hangar.d / 2 }, '#7a8098');
    }
    rect(m.sand, MC.sand);
    rect({ x0: 1007, z0: -900, x1: 1030, z1: 900 }, MC.park);
    for (const b of m.blocks) rect({ x0: b.x0 - 3, z0: b.z0 - 3, x1: b.x1 + 3, z1: b.z1 + 3 }, b.park ? MC.park : MC.block);
    for (const b of m.buildings) rect(b, b.kind === 'tower' ? MC.tower : MC.house);
    for (const p of m.pois) rect(p.rect, '#726590');
    // MIA: grass airfield, aprons, taxiway, runways, terminal and hangars
    { const A = AIRPORT;
      rect({ x0: A.land.x0, z0: A.land.z0, x1: A.land.x1, z1: A.fenceZ }, '#43704c');
      rect({ x0: A.apron.x0, z0: A.taxiway.z1, x1: A.apron.x1, z1: A.fenceZ }, MC.pave);
      rect(A.taxiway, '#4c4f62');
      for (const lx of A.links) rect({ x0: lx - 11, z0: A.runways[1].z - 29, x1: lx + 11, z1: A.taxiway.z1 }, '#4c4f62');
      for (const r of A.runways) rect({ x0: r.x0, z0: r.z - r.w / 2, x1: r.x1, z1: r.z + r.w / 2 }, '#a7aabd');
      { const N = A.north; for (const lx of [-1640, -440]) rect({ x0: lx - 13, x1: lx + 13, z0: N.runway.z, z1: -1583 }, '#4c4f62'); rect(N.cargoApron, '#565a6c'); rect(N.apron, MC.pave); rect(N.twyS, '#4c4f62'); rect(N.twyN, '#4c4f62'); rect({ x0: N.runway.x0, x1: N.runway.x1, z0: N.runway.z - 25, z1: N.runway.z + 25 }, '#a7aabd'); rect(N.concourse, '#8a92aa'); rect(N.cargo, '#7a8098'); }
      rect(A.terminal, '#8a92aa');
      for (const h of A.hangars) rect({ x0: h.x - h.w / 2, z0: h.z - h.d / 2, x1: h.x + h.w / 2, z1: h.z + h.d / 2 }, '#7a8098');
      x.strokeStyle = '#c9ced6'; x.lineWidth = Math.max(1, S * 1.5); x.setLineDash([4, 3]);
      x.beginPath(); x.moveTo(X(A.land.x0), Z(A.fenceZ)); x.lineTo(X(A.land.x1), Z(A.fenceZ)); x.lineTo(X(A.land.x1), Z(A.land.z0)); x.stroke(); x.setLineDash([]); }
    for (const r of m.roadRects) if (r.road.w < 18) rect(r, MC.road, 'road');
    for (const r of m.roadRects) if (r.road.w >= 18) rect(r, MC.main, 'road');
    for (const r of m.bridges) rect(r, MC.main, 'road');
    // Metrorail line
    const rp = railPath();
    x.strokeStyle = '#ff8a2a'; x.lineWidth = Math.max(2, 3 * S); x.setLineDash([6 * S + 2, 3 * S + 1]);
    x.beginPath(); rp.pts.forEach(([px, pz], i) => (i ? x.lineTo(X(px), Z(pz)) : x.moveTo(X(px), Z(pz)))); x.stroke(); x.setLineDash([]);
    this.img = c;
    this.W = W; this.H = H;
  }

  // ------------------------------------------------------------ the place catalogue
  get places() {
    if (this._places) return this._places;
    const m = G.map, out = [];
    const add = (o) => {
      const sd = SUBS[o.sub] || SUBS.other;
      o.cat = sd[0]; o.g = o.g || sd[2]; o.col = o.col || sd[3] || CAT[o.cat].col; o.tier = sd[4] === undefined ? 2 : sd[4];
      if (o.gx === undefined) { o.gx = o.x; o.gz = o.z; }
      o.key = o.key || o.sub + ':' + out.length;
      out.push(o); return o;
    };
    for (const p of m.pois) {
      let sub = p.type;
      if (p.type === 'shop') sub = p.sub === 'cafe2' ? 'cafes' : CLOTHES_SUBS.includes(p.sub) ? 'clothing' : p.sub;
      else if (p.type === 'landmark') sub = p.sub === 'cafe' ? 'cafes' : p.sub;
      else if (p.type === 'bank') sub = p.giant ? 'reserve' : p.small ? 'qb' : 'banks';
      if (!SUBS[sub]) sub = 'other';
      add({ key: p.id, sub, name: p.name, x: p.cx, z: p.cz, gx: p.doorX, gz: p.doorZ, poi: p });
    }
    for (const H of m.homes || []) {
      const sub = H.office ? 'offices' : H.eqx || H.tores ? 'towers' : 'apartments';
      add({ key: 'h:' + H.id, sub, name: H.name, x: H.cx, z: H.cz, gx: H.doorX, gz: H.doorZ, home: H, col: H.tier === 'high' || H.office ? '#a8803a' : '#8a6a48' });
      if (H.gym) add({ key: 'gym:' + H.id, sub: 'gyms', name: H.name + ' gym', x: H.cx, z: H.cz, gx: H.doorX, gz: H.doorZ, home: H, quiet: true });
      if (H.garage) add({ key: 'pg:' + H.id, sub: 'pgarage', name: H.name + ' garage', x: H.garageX, z: H.garageZ, home: H });
    }
    for (const B of m.bases || []) add({ key: B.id, sub: 'bases', name: B.name, x: B.x, z: B.z });
    for (const h of AIRPORT.hangars) add({ key: h.id, sub: 'hangars', name: 'MIA ' + h.name, x: h.x, z: h.z, gx: h.x, gz: h.z + h.d / 2 + 6 });
    { const t = AIRPORT.terminal; add({ key: 'mia', sub: 'airport', name: 'Miami International (MIA)', x: (t.x0 + t.x1) / 2, z: (t.z0 + t.z1) / 2, gx: (t.x0 + t.x1) / 2, gz: t.z1 + 14 }); }
    if (m.newPort) add({ key: 'cutler', sub: 'ports', name: m.newPort.name, x: m.newPort.gate[0] + 50, z: m.newPort.gate[1], gx: m.newPort.gate[0], gz: m.newPort.gate[1] });
    for (const p of m.backPlaces || []) add({ key: 'bk:' + p.name, sub: 'sights', name: p.name, x: p.x, z: p.z, gx: p.gx, gz: p.gz });
    add({ key: 'pom', sub: 'ports', name: 'Port of Miami', x: 420, z: 405, gx: 420, gz: 365 });
    for (const A of m.airfields || []) add({ key: 'af:' + A.id, sub: 'airfields', name: A.name, x: (A.x0 + A.x1) / 2, z: A.z, gx: (A.drive.x0 + A.drive.x1) / 2, gz: (A.drive.z0 + A.drive.z1) / 2 });
    if (G.sea) for (const sp of G.sea.shopsList()) add({ key: 'ks:' + sp.id, sub: 'keyshops', name: sp.name, x: sp.x, z: sp.z, gx: sp.door[0], gz: sp.door[1] });
    if (G.marina) for (const p of G.marina.pins()) add(p);
    if (G.aurelia) for (const p of G.aurelia.pins()) add(p);
    if (G.estates && G.estates.pins) for (const p of G.estates.pins()) add(p);
    const rp = railPath();
    for (const st of rp.stations) { const p = rp.at(st.s), k = st.kiosk; add({ key: 'rail:' + st.name, sub: 'metro', name: stationName(st.name) + ' station', x: p.x, z: p.z, gx: k ? k.door.x : p.x, gz: k ? k.door.z : p.z }); } // directions go to the street lift
    if (G.sea) this._places = out; // (not cached until the Keys shops exist)
    return out;
  }
  // story pins + race pins (they move and change, so they're collected fresh)
  dynPlaces() {
    const out = [];
    if (G.story) for (const tp of G.story.pins) out.push({ key: 'st:' + tp.name, sub: 'st:' + tp.name, cat: 'story', name: tp.name, label: tp.label, x: tp.x, z: tp.z, gx: tp.x, gz: tp.z, letter: tp.letter, g: tp.letter, tier: 0, col: tp.color, story: true });
    if (G.sea) for (const p of G.sea.pins()) out.push(Object.assign({ cat: 'keys', gx: p.x, gz: p.z }, p, { g: this.subInfo(p.sub).g, tier: 1, col: p.col || this.subInfo(p.sub).col }));
    if (G.races) for (const pn of G.races.pins()) out.push({ key: 'race:' + pn.name, sub: 'races', cat: 'story', name: pn.name, x: pn.x, z: pn.z, gx: pn.x, gz: pn.z, g: 'flag', tier: 0, col: '#1b1b22', race: pn });
    return out;
  }
  subInfo(sub) {
    if (sub && sub.startsWith('st:')) { const n = sub.slice(3), p = G.story && G.story.pins.find((q) => q.name === n); return { cat: 'story', name: n, g: p ? p.letter : 'star', col: p ? p.color : '#e08a00' }; }
    const q = sub && sub[0] === '@' && QUICK.find((k) => k.subs.includes(sub)); if (q) return { cat: '', name: q.name, g: q.g, col: '#b13a8e' };
    const s = SUBS[sub] || SUBS.other; return { cat: s[0], name: s[1], g: s[2], col: s[3] || CAT[s[0]].col };
  }
  get filt() { const d = G.save.data; if (!d.mapf || !Array.isArray(d.mapf.hide) || !Array.isArray(d.mapf.only)) d.mapf = { hide: [], only: [] }; return d.mapf; }
  is(p, sub) { return sub === '@mine' ? this.mine(p) : sub === '@jobs' ? p.cat === 'story' : p.sub === sub; }
  vis(p) { const f = this.filt; if (f.only.length) return f.only.some((s) => this.is(p, s)); return !f.hide.includes(p.cat) && !p.quiet; }
  mine(p) {
    const d = G.save.data;
    if (p.sub === 'garage') return !!(G.places && p.poi === G.places.myGarage());
    if (p.home && G.homes && p.sub !== 'gyms') return G.homes.ownsIn(p.home);
    const has = (l, id) => Array.isArray(l) && l.includes(id);
    if (p.sub === 'gyms') return has(d.homes.gyms, p.home.id);
    if (p.sub === 'warehouse') return has(d.warehouses, p.key) || !!(d.qubebe && d.qubebe.loan === p.key);
    if (p.sub === 'nightclub') return !!(d.clubs && d.clubs[p.key]);
    if (p.sub === 'bases') return has(d.bases, p.key); if (p.sub === 'hangars') return has(d.hangars, p.key); if (p.sub === 'airfields') return has(d.airfields, p.key.slice(3));
    if (p.key === 'cutler') return !!d.port; if (p.sub === 'mansions') return !!p.mine || !!p.yours;
    return false;
  }
  // which building stands at a pin (in 3D the pin floats above its roof)
  roof(p) {
    if (p._h !== undefined) return p._h; let h = 0; for (const b of G.map.buildings) if (p.x > b.x0 - 2 && p.x < b.x1 + 2 && p.z > b.z0 - 2 && p.z < b.z1 + 2) h = Math.max(h, b.h || 0);
    return (p._h = h || (p.poi || p.home ? 8 : 0));
  }
  // where a boat can tie up
  docks() { return this._docks || (this._docks = this.places.filter((p) => p.sub === 'piers' || p.sub === 'keyshops' || p.sub === 'ports')); }

  // ------------------------------------------------------------ routing
  setRoute(x, z, label, user = false) {
    if (G.races && G.races.active) { if (user) G.ui.toast('No GPS during a race: follow the arrows'); return; }
    const o = this.route;
    // chases re-aim the route every second or so: keep it (and your progress) when the target barely moved
    if (o && !user && !o.user && o.label === (label || 'Waypoint') && dist(o.x, o.z, x, z) < 4) return;
    this.route = { x, z, label: label || 'Waypoint', user, i: 0, s: 0, cool: 0, offT: 0, wrongT: 0, nav: null };
    this.recompute();
    if (user) G.ui.toast(`Route set${label ? ': ' + label : ''}`);
    this._navKey = null;
    if (this.isOpen) this.renderCard();
  }
  clearRoute() { this.route = null; this.turnEl.style.display = 'none'; document.body.classList.remove('nav'); this._navKey = null; if (this.isOpen) this.renderCard(); }
  inside() { const P = G.player; return !!(P.interior || (G.homes && G.homes.at) || P.char.x > WORLD.maxX + 150 || P.char.x < WORLD.minX - 50); }
  modeNow() {
    const v = G.player.char.vehicle;
    if (!v) return 'foot'; if (v.kind === 'boat' || v.kind === 'sub') return 'boat';
    return v.kind === 'heli' || v.kind === 'plane' ? 'air' : 'car';
  }
  heading() {
    const v = G.player.char.vehicle;
    if (!v || this.inside()) return { hx: 0, hz: 0, moving: false, speed: 40 };
    const s = v.speed < -2 ? -1 : 1;
    return { hx: Math.sin(v.yaw) * s, hz: Math.cos(v.yaw) * s, moving: Math.abs(v.speed) > 2, speed: v.def && v.def.max ? v.def.max : 40 };
  }
  // the way there: over the roads, over the water, or straight through the air
  planTo(o, gx, gz, mode) {
    if (mode !== 'boat') return plan(G.map, o.x, o.z, gx, gz, { mode, ...this.heading() });
    const v = G.player.char.vehicle, P = this.chart.plan(o.x, o.z, gx, gz, { air: v && v.def && v.def.air, speed: v && v.def && v.def.max, piers: this.docks() }); if (P) return P;
    const Q = plan(G.map, o.x, o.z, gx, gz, { mode: 'air', speed: 20 }); Q.mode = 'boat'; Q.rough = !this.chart.ready; return Q; // (the sea chart isn't filled in yet)
  }
  recompute() {
    const r = this.route;
    if (!r) return;
    const c = G.player.char, inside = this.inside(), o = inside ? this.lastOut : c;
    const mode = inside ? 'foot' : this.modeNow();
    r.nav = this.planTo(o, r.x, r.z, mode);
    r.mode = mode; r.i = 0; r.s = 0; r.offT = 0; r.wrongT = 0; r.cool = 1.5;
  }

  updateRoute(dt) {
    const c = G.player.char, inside = this.inside();
    if (!inside) { this.lastOut.x = c.x; this.lastOut.z = c.z; }
    const r = this.route, v = c.vehicle, mode = this.modeNow();
    if (!this.chart.ready && (mode === 'boat' || this.isOpen || G.t > 25)) this.chart.step(mode === 'boat' ? 5 : 0.8);
    if (!r) return;
    if (!r.nav || (!inside && r.mode !== mode) || (r.nav.rough && this.chart.ready)) this.recompute();
    if (inside) { this.banner(r, null); return; }
    const d = dist(c.x, c.z, r.x, r.z);
    if (d < (mode === 'air' ? 30 : mode === 'boat' ? 24 : v ? 14 : 8)) {
      if (r.user) { G.ui.toast(`You have arrived${r.label && r.label !== 'Waypoint' ? ': ' + r.label : ''}`); bus.emit('sound', 'ui'); this.clearRoute(); return; }
      r.here = true;
    } else r.here = false;
    // aircraft go straight: just keep the line starting at you
    if (mode === 'air' && (r.airT = (r.airT || 0) - dt) <= 0) { r.airT = 0.4; this.recompute(); }
    const N = r.nav;
    const pr = project(N, c.x, c.z, r.i - 1, 10);
    r.i = pr.i; r.s = pr.s;
    // off course? (too far from the line, or driving the wrong way along it) -> reroute
    r.cool -= dt;
    const offLeg = N.legs[pr.i] && N.legs[pr.i].off;
    r.offT = mode !== 'air' && !offLeg && pr.d > (mode === 'boat' ? 70 : v ? 18 : 16) ? r.offT + dt : 0;
    if (v && mode === 'car' && Math.abs(v.speed) > 5 && pr.i < N.pts.length - 1) {
      const a = N.pts[pr.i], b = N.pts[pr.i + 1], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, s = Math.sign(v.speed);
      const dot = (Math.sin(v.yaw) * s * (b.x - a.x) + Math.cos(v.yaw) * s * (b.z - a.z)) / l;
      r.wrongT = dot < -0.5 && l > 8 ? r.wrongT + dt : 0;
    } else r.wrongT = 0;
    if (r.cool <= 0 && (r.offT > (mode === 'boat' ? 2.5 : v ? 0.8 : 2) || r.wrongT > 1.6)) { this.recompute(); if (mode !== 'boat') r.rerouteT = 1.4; }
    if (r.rerouteT > 0) r.rerouteT -= dt;
    this.banner(r, pr);
  }
  // the next thing to do: {step, idx, d (metres to it), then}
  nextStep(r) {
    const N = r.nav;
    if (!N) return null;
    const st = N.steps;
    if (st[0] && st[0].kind === 'uturn' && r.s < 12) return { step: st[0], idx: 0, d: 0, then: st[1] && st[1].kind !== 'arrive' && st[1].at < 80 ? st[1] : null };
    for (let i = 1; i < st.length; i++) {
      if (st[i].at > r.s - 2) {
        const nx = st[i + 1];
        return { step: st[i], idx: i, d: Math.max(0, st[i].at - r.s), then: nx && nx.at - st[i].at < 90 ? nx : null };
      }
    }
    return { step: st[st.length - 1], idx: st.length - 1, d: 0 };
  }
  remaining(r) {
    const N = r.nav;
    if (!N) return { m: dist(this.lastOut.x, this.lastOut.z, r.x, r.z), s: 0 };
    const m = Math.max(0, N.len - r.s);
    return { m, s: N.len > 1 ? N.secs * m / N.len : 0 };
  }
  // the directions: one row at the top of the screen, next to the minimap. Everything else up there moves down for it
  banner(r, pr) {
    const el = this.turnEl;
    let kind, big, line, then = '', near = 0;
    const rem = this.remaining(r);
    if (!pr) { kind = 'straight'; big = fmtDist(rem.m); line = 'Head outside to start the route'; }
    else if (r.rerouteT > 0) { kind = 'uturn'; big = 'Rerouting'; line = 'Finding you a better way…'; }
    else if (r.here) { kind = 'arrive'; big = 'Here'; line = `You're at ${r.label}`; }
    else if (r.mode === 'air') { kind = 'straight'; big = fmtDist(rem.m); line = `Fly straight to ${r.label}`; }
    else if (r.mode === 'boat' && r.nav) { // there are no streets out here: which way to steer, and how far
      const N = r.nav, c = G.player.char, v = c.vehicle, last = N.pts.length - 1, end = N.shore > 0 ? N.shore : last; let i = Math.min(end, r.i + 1); while (i < end && dist(c.x, c.z, N.pts[i].x, N.pts[i].z) < 45) i++;
      const q = N.pts[i], dx = q.x - c.x, dz = q.z - c.z, l = Math.hypot(dx, dz) || 1, to = compass(dx / l, dz / l), st = N.steps.find((e) => e.x === q.x && e.z === q.z && e.kind !== 'arrive'), br = N.steps.find((e) => e.at >= r.s - 60 && e.at < r.s + 500 && / under /.test(e.text));
      if (N.shore > 0 && r.i >= N.shore) i = last; const near = i === end && l < 40;
      kind = near ? 'arrive' : v ? turnKind(Math.sin(v.yaw), Math.cos(v.yaw), dx / l, dz / l) : 'straight'; big = near ? 'Here' : fmtDist(l);
      line = near ? (N.shore > 0 ? (N.steps.find((e) => e.kind === 'off') || { text: 'Tie up here' }).text : `You're at ${r.label}`) : kind === 'straight' ? `Straight on, ${to}` : kind === 'uturn' ? `Turn around, ${to}` : `Steer ${kind.endsWith('left') ? 'left' : 'right'}, ${to}`;
      if (br && !near) then = `<div class="nv-then">${escapeHtml(br.text.replace(/^.* under /, 'Goes under '))}</div>`; else if (st && st.kind === 'off' && !near) then = `<div class="nv-then">${escapeHtml(st.text)}</div>`;
    }
    else {
      const n = this.nextStep(r);
      kind = n.step.kind; line = stepText(n.step, r.label);
      big = n.d < 25 && n.step.kind !== 'arrive' ? 'Now' : fmtDist(n.d);
      near = n.step.kind === 'arrive' ? 0 : clamp(1 - n.d / 260, 0, 1);
      if (n.then) then = `<div class="nv-then">Then <i>${arrowSvg(n.then.kind)}</i>${escapeHtml(n.then.kind === 'arrive' ? 'you arrive' : n.then.road || '')}</div>`;
    }
    const foot = `<div class="nv-foot"><b>${fmtEta(rem.s)}</b><span>${fmtDist(rem.m)}</span></div>`;
    const key = kind + big + line + then + foot;
    if (key !== this._navKey) {
      this._navKey = key;
      el.className = G.missions.active && !r.user ? 'job' : '';
      el.innerHTML = `<div class="nv-main"><i class="nv-ic">${arrowSvg(kind)}</i><div class="nv-tx"><b>${escapeHtml(big)}</b><span>${escapeHtml(line)}</span></div></div>${then}${foot}<u></u>`;
    }
    el.style.setProperty('--p', near.toFixed(2)); el.style.display = 'flex'; document.body.classList.add('nav');
  }

  // ------------------------------------------------------------ drawing
  update(dt) {
    // (re)size lazily: the HUD is hidden while the menu is up, so the first measurement can be 0
    const r = this.cv.clientWidth;
    if (r && Math.abs(Math.round(r * this.dpr) - this.cv.width) > 1) this.resize();
    this.updateRoute(dt);
    if (this.isOpen) this.hub.update(dt);
    if (this.isOpen && this.k3to !== undefined && this.k3 !== this.k3to) { this.k3 = clamp(this.k3 + Math.sign(this.k3to - this.k3) * dt / 0.5, 0, 1); if (!this.anim) this.drawFull(); }
    if ((this.isOpen || this.shut) && this.anim) this.stepAnim(dt);
    // Ultra: the model is made once, when things are quiet, so the map never has to wait for it
    if (!this.m3 && !this._m3w && !this.no3D && this.can3D && G.started && (this._idle = (this._idle || 0) + dt) > 4 && (this.want3D || G.save.data.settings.mini3d)) { this._idle = -60; this.ready3D(); }
    this.t -= dt;
    if (this.t > 0) return;
    this.t = 1 / 24; // the minimap doesn't need 60 fps
    this.draw();
    if (this.isOpen && this.hub.tab === 'map') { if (!this.anim) this.drawFull(); if ((this._cardT = (this._cardT || 0) - 1 / 24) <= 0) { this._cardT = 0.5; this.renderCard(true); } }
  }

  worldToMini(wx, wz, px, pz, rot, sc, cx, cy) {
    const dx = (wx - px) * sc, dz = (wz - pz) * sc;
    const c = Math.cos(rot), s = Math.sin(rot);
    return [cx + dx * c - dz * s, cy + dx * s + dz * c];
  }
  // the route from where you are on it, with a dark casing (dashed where you leave the road or fly)
  strokeRoute(ctx, proj, lw, dpr) {
    const r = this.route, N = r && r.nav;
    if (!N) return;
    const c = G.player.char, i0 = Math.min(r.i, N.pts.length - 2), inside = this.inside(), o = inside ? this.lastOut : c;
    const segs = [];
    let cur = null;
    const addPt = (x, z, off) => { if (!cur || cur.off !== off) { const last = cur && cur.pts[cur.pts.length - 1]; cur = { off, pts: last ? [last] : [] }; segs.push(cur); } cur.pts.push([x, z]); };
    const trace = proj.trace || ((q) => q.forEach((p, i) => { const e = proj(p[0], p[1]); if (i) ctx.lineTo(e[0], e[1]); else ctx.moveTo(e[0], e[1]); }));
    addPt(o.x, o.z, !!(N.legs[i0] && N.legs[i0].off));
    for (let i = i0 + 1; i < N.pts.length; i++) addPt(N.pts[i].x, N.pts[i].z, !!(N.legs[i - 1] && N.legs[i - 1].off));
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    const job = G.missions.active && !r.user;
    for (const pass of [0, 1]) {
      for (const sg of segs) {
        if (sg.pts.length < 2) continue;
        ctx.beginPath(); trace(sg.pts);
        ctx.setLineDash(sg.off || N.mode === 'air' ? [lw * 1.4, lw * 1.1] : []);
        ctx.lineWidth = pass ? lw : lw + 3.5 * dpr; ctx.strokeStyle = pass ? (job ? '#ffcc33' : '#c34dff') : (job ? '#5a4100' : '#3a0d5c');
        ctx.stroke();
      }
    }
    ctx.setLineDash([]);
  }
  // how many metres the little map shows, from you to its edge. On foot and in tight streets it's close, so you can read every
  // corner; the faster you go the further it looks, up in the air much further. Coming up to a turn it leans in again
  reach(c) {
    const v = c.vehicle, sp = v ? Math.abs(v.speed || 0) : Math.hypot(c.vx || 0, c.vz || 0), y = v ? v.y : c.y || 0, g = G.map.groundY(c.x, c.z, y), alt = Math.max(0, y - Math.max(g, -1.3)), mode = this.modeNow(), r = this.route; let R;
    if (v && (v.def.fly || v.kind === 'plane') && alt > 2.5) R = 280 + Math.min(alt, 420) * 3.1 + Math.max(sp, Math.hypot(v.vx || 0, v.vz || 0)) * 5.5;
    else if (!v && G.moves && G.moves.air) R = 150 + Math.min(alt, 400) * 1.7;
    else if (mode === 'boat') R = 230 + sp * 9;
    else {
      if ((this._stT = (this._stT || 0) - 1 / 24) <= 0) { this._stT = 0.5; const q = snap(G.map, c.x, c.z); this._st = q && q.d < 30 ? clamp(0.7 + (q.edge.road.w - 8) / 30, 0.76, 1.2) : 1; }
      R = (v ? 88 + sp * 4.7 : 70 + Math.min(sp, 8) * 2.2) * (this._st || 1);
      const n = r && r.nav && mode !== 'air' && !r.here && this.nextStep(r); if (n && n.d < 200 && !['arrive', 'depart', 'straight'].includes(n.step.kind)) R = Math.min(R, Math.max(58, n.d * 1.02 + 30));
    }
    return clamp(R, 56, 1900);
  }
  // close by, the little 3D map lowers the houses, so they don't stand in front of the street you're looking for
  low() { return 0.2 + 0.8 * clamp(((this.mr || 120) - 90) / 620, 0, 1); }
  get mini3() { return this.can3D && !!G.save.data.settings.mini3d && !!this.m3 && !this.isOpen && !this.shut; }
  // the bit of the route round a corner, in white: which street to take, at a glance
  bend(ctx, N, st, proj, lw, len) {
    const i = N.pts.findIndex((p) => p.x === st.x && p.z === st.z); if (i < 1 || i >= N.pts.length - 1) return; const L = [[N.pts[i].x, N.pts[i].z]];
    for (const d of [-1, 1]) { let left = len, j = i; while (left > 0.5 && N.pts[j + d]) { const a = N.pts[j], b = N.pts[j + d], l = Math.hypot(b.x - a.x, b.z - a.z) || 1e-3, t = Math.min(1, left / l), q = [a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t]; if (d < 0) L.unshift(q); else L.push(q); left -= l; j += d; } }
    ctx.beginPath(); if (proj.trace) proj.trace(L); else L.forEach((p, k) => { const e = proj(p[0], p[1]); if (k) ctx.lineTo(e[0], e[1]); else ctx.moveTo(e[0], e[1]); }); ctx.lineJoin = ctx.lineCap = 'round'; ctx.lineWidth = lw; ctx.strokeStyle = '#fff'; ctx.stroke();
  }
  draw() {
    if (this.shut || (this.isOpen && this.covers)) return; // (behind the big one)
    const ctx = this.ctx, w = this.cv.width, h = this.cv.height, dpr = this.dpr;
    const P = G.player, tour = G.guides && G.guides.at, c = tour ? { x: tour[0], z: tour[1], yaw: 0, vehicle: null } : P.char;
    if (!tour && (P.interior || (G.homes && G.homes.at))) {
      const label = P.interior ? (P.interior.name || 'Garage') : G.homes.at.H.name;
      ctx.fillStyle = P.interior && G.homes && P.interior === G.homes.club ? '#12091f' : '#20242b'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#fff'; ctx.font = `600 ${16 * dpr}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(label, w / 2, h / 2); return;
    }
    const sail = c.vehicle && this.modeNow() === 'boat', want = tour ? 150 : this.reach(c), was = this.mr || want, range = this.mr = Math.abs(Math.log(want / was)) > 2 ? want : was * Math.exp(Math.log(want / was) * (want > was ? 0.05 : 0.085)); // (in and out without a jolt)
    const sc = (h * 0.5) / range;  // px per metre
    const rot = P.camYaw - Math.PI, near = clamp((250 - range) / 180, 0, 1), zone = G.police && G.police.stars && G.police.zone, za = zone ? (G.police.flash ? 0.62 + Math.sin(G.t * 5) * 0.3 : 0.9) : 0, three = this.mini3 && !tour;
    let cx = w / 2, cy = h * 0.58, T = (x, z) => this.worldToMini(x, z, c.x, c.z, rot, sc, cx, cy);
    if (three) { // Ultra, if you like it: the same little city as the big map, seen from behind you
      const tilt = range < 420 ? 0.7 + clamp((range - 80) / 340, 0, 1) * 0.28 : clamp(1.1 - range / 3400, 0.6, 0.98), ahead = range * 0.3, fx = Math.sin(P.camYaw), fz = Math.cos(P.camYaw), flat = T, X = c.x + fx * ahead, Z = c.z + fz * ahead, L = this.lens(w, h, sc * 0.92, tilt, Math.PI - P.camYaw, X, Z);
      this.m3.setZone(zone ? precinctMask(zone) : null, za); this.m3.render({ x: X, z: Z, d: L.d, turn: L.turn, tilt, up: this.low() }, w / dpr, h / dpr, dpr); ctx.drawImage(this.m3.canvas, 0, 0, w, h);
      T = (x, z) => { const q = L(x, z); if (q) return q; const f = flat(x, z); return [cx + (f[0] - cx) * 9, cy + (f[1] - cy) * 9]; }; T.trace = (pts) => L.trace(ctx, pts); [cx, cy] = L(c.x, c.z) || [cx, h * 0.8];
    } else {
      ctx.save();
      ctx.fillStyle = MC.sea; ctx.fillRect(0, 0, w, h);
      ctx.translate(cx, cy); ctx.rotate(rot); ctx.scale(sc, sc); ctx.translate(-c.x, -c.z);
      ctx.drawImage(this.img, WORLD.minX, WORLD.minZ, this.W / S, this.H / S);
      if (sc > 0.8 * dpr) { // close enough to see that the picture is stretched: streets and houses drawn sharp on top of it
        const m = G.map, q = range * 2.2, seen = (b) => b.x1 > c.x - q && b.x0 < c.x + q && b.z1 > c.z - q && b.z0 < c.z + q, box = (b) => ctx.fillRect(b.x0, b.z0, b.x1 - b.x0, b.z1 - b.z0);
        for (const b of m.buildings) if (seen(b)) { ctx.fillStyle = b.kind === 'tower' ? MC.tower : MC.house; box(b); }
        for (const big of [false, true]) { ctx.fillStyle = big ? MC.main : MC.road; for (const b of m.roadRects) if ((b.road.w >= 18) === big && seen(b)) box(b); } ctx.fillStyle = MC.main; for (const b of m.bridges) if (seen(b)) box(b);
      }
      if (zone) { ctx.globalAlpha = za; ctx.drawImage(precinctMask(zone), WORLD.minX, WORLD.minZ, this.W / S, this.H / S); ctx.globalAlpha = 1; }
      ctx.restore();
    }
    const r = this.route;
    if (r && r.nav) {
      const lw = (3.8 + near * 3.2) * dpr, n = r.mode !== 'air' && this.nextStep(r), turning = n && !['arrive', 'depart', 'straight'].includes(n.step.kind);
      this.strokeRoute(ctx, T, lw, dpr); if (turning && near > 0.05) this.bend(ctx, r.nav, n.step, T, lw * 0.5, range * 0.26);
      if (n && n.step.kind !== 'arrive') this.turnArrow(ctx, r.nav, n.step, T, (6.5 + near * 4) * dpr, dpr, turning && near > 0.05 ? range * 0.26 : 0);
    }
    // places: bigger the closer they are, bigger still when you've filtered for them
    const only = this.filt.only.length > 0;
    // and the further it looks, the fewer: only the big ones and your own, none on top of another
    let nearest = null, nd = Infinity; const far = range > 420 ? 2 : range > 190 ? 1 : 0, took = [];
    for (const p of this.places) {
      if (!this.vis(p) || (sail && !only && !AFLOAT.includes(p.sub))) continue;
      const d = dist(p.x, p.z, c.x, c.z);
      if ((only || (sail && p.sub === 'piers')) && d < nd) { nd = d; nearest = p; }
      if (d > range * (three ? 2.6 : 1.6) || (far && !only && !this.mine(p) && (p.tier > 2 - far || (far > 1 && p.tier === undefined)))) continue;
      const [x, y] = T(p.x, p.z);
      if (x < -10 || y < -10 || x > w + 10 || y > h + 10) continue;
      const k = clamp(1.3 - 0.75 * d / (range * 1.4), 0.6, 1.3) * (only ? 1.3 : far ? 0.86 : 1), rr = 7 * dpr * k; if (far) { if (took.length > 26 || took.some((q) => Math.abs(q[0] - x) < rr * 1.7 && Math.abs(q[1] - y) < rr * 1.7) || Math.hypot(x - cx, y - cy) < rr * 2.2) continue; took.push([x, y]); }
      this.icon(ctx, x, y, p, rr, dpr, only);
    }
    // filtering for something that isn't on screen: the nearest one waits on the edge
    if (nearest && nd > range * 0.9) { const [x, y] = T(nearest.x, nearest.z); const e = clampEdge(x, y, w, h, 11 * dpr); this.icon(ctx, e[0], e[1], nearest, 8 * dpr, dpr, true); }
    // races: the pin while it's announced, the next checkpoint (+ the one after) as dots during the race
    const RC = G.races;
    if (RC && (only ? this.filt.only.some((s) => s === 'races' || s === '@jobs') : !this.filt.hide.includes('story'))) for (const pn of RC.pins()) { const [x, y] = T(pn.x, pn.z); const e = clampEdge(x, y, w, h, 10 * dpr); this.flag(ctx, e[0], e[1], 9 * dpr); }
    if (RC && RC.race && RC.state !== 'done') {
      const me = RC.race.player, a = RC.race.cps[me.cp], b2 = RC.race.cps[me.cp + 1];
      const Q = RC.race.route; ctx.beginPath(); for (let s = me.s, k = 0; k < 34 && s < Q.len; k++, s += 14) { const p = Q.at(s), [x, y] = T(p.x, p.z); if (k) ctx.lineTo(x, y); else ctx.moveTo(x, y); } ctx.lineJoin = ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(8,4,12,0.8)'; ctx.lineWidth = 7 * dpr; ctx.stroke(); ctx.strokeStyle = RC.race.col; ctx.lineWidth = 4 * dpr; ctx.stroke();
      if (b2) { const [x, y] = T(b2.x, b2.z); ctx.fillStyle = 'rgba(255,210,63,0.55)'; edgeDot(ctx, x, y, w, h, 3.5 * dpr); }
      if (a) { const [x, y] = T(a.x, a.z); ctx.fillStyle = '#ffd23f'; edgeDot(ctx, x, y, w, h, 6 * dpr, true); }
    }
    const AR = G.airRaces && G.airRaces.race;
    if (AR && G.airRaces.state !== 'done') {
      const rs = AR.course.rings, k = AR.player.k;
      if (rs[k + 1]) { const [x, y] = T(rs[k + 1].x, rs[k + 1].z); ctx.fillStyle = 'rgba(77,216,255,0.6)'; edgeDot(ctx, x, y, w, h, 3.5 * dpr); }
      if (rs[k]) { const [x, y] = T(rs[k].x, rs[k].z); ctx.fillStyle = k === rs.length - 1 ? '#3dff8b' : '#ffd23f'; edgeDot(ctx, x, y, w, h, 6 * dpr, true); }
    }
    // storyline markers: they stay on the edge so you can always find them
    if (G.story) for (const tp of G.story.pins) {
      if (only ? !this.filt.only.some((s) => s === '@jobs' || s === 'st:' + tp.name) : this.filt.hide.includes('story')) continue;
      const [x, y] = T(tp.x, tp.z); const e = clampEdge(x, y, w, h, 10 * dpr); this.tee(ctx, e[0], e[1], 9 * dpr, dpr, tp.letter, tp.color);
    }
    // vehicles with sirens, cops, remote players, mission blips
    for (const v of G.vehicles.list) {
      if (!v.police || v.destroyed) continue;
      const [x, y] = T(v.x, v.z);
      if (x < 0 || y < 0 || x > w || y > h) continue;
      ctx.fillStyle = (G.t * 4 | 0) % 2 ? '#ff3b3b' : '#3b7bff';
      dot(ctx, x, y, (v.kind === 'heli' || v.kind === 'tank' ? 5 : 3.5) * dpr);
    }
    for (const o of G.npc.chars) {
      if (o.dead || o.vehicle || !(o.isCop || o.hostile)) continue;
      const [x, y] = T(o.x, o.z);
      if (x < 0 || y < 0 || x > w || y > h) continue;
      ctx.fillStyle = o.hostile ? '#ff3b3b' : '#6fa8ff'; dot(ctx, x, y, 2.5 * dpr);
    }
    if (G.net) for (const rp of G.net.remoteList()) {
      const [x, y] = T(rp.char.x, rp.char.z);
      ctx.fillStyle = rp.gangColor || '#ffffff';
      edgeDot(ctx, x, y, w, h, 4 * dpr);
    }
    const m = G.missions.active;
    const tc = m && m.trackChar;
    if (tc && !tc.dead) { const [x, y] = T(tc.x, tc.z); ctx.fillStyle = tc.target ? '#ff3b3b' : '#3dff8b'; edgeDot(ctx, x, y, w, h, 5 * dpr); }
    if (r) { const [x, y] = T(r.x, r.z); ctx.fillStyle = m && !r.user ? '#ffd23f' : '#c34dff'; edgeDot(ctx, x, y, w, h, 5 * dpr, true); }
    // player arrow
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot - (c.vehicle ? c.vehicle.yaw : c.yaw));
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5 * dpr;
    const a = (three ? 8.5 : 7) * dpr; if (three) ctx.lineWidth = 2 * dpr;
    ctx.beginPath(); ctx.moveTo(0, a); ctx.lineTo(a * 0.7, -a * 0.7); ctx.lineTo(0, -a * 0.3); ctx.lineTo(-a * 0.7, -a * 0.7); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
    // north indicator
    const [nx, ny] = T(c.x, c.z - range * 0.8);
    ctx.fillStyle = '#fff'; ctx.font = `600 ${12 * dpr}px ${HEAD}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const nn = clampEdge(nx, ny, w, h, 9 * dpr);
    ctx.fillText('N', nn[0], nn[1]);
  }

  // a white arrow at a turn, pointing down the road you'll take
  turnArrow(ctx, N, st, proj, s, dpr, on = 0) {
    const i = N.pts.findIndex((p) => p.x === st.x && p.z === st.z);
    if (i < 0 || i >= N.pts.length - 1) return;
    const a = N.pts[i], b = N.pts[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, f = Math.min(on, l * 0.9), at = (d) => proj(a.x + (b.x - a.x) / l * d, a.z + (b.z - a.z) / l * d), p = at(f), q = at(f + 6); if (!p || !q) return; // (on: that far down the new street)
    ctx.save(); ctx.translate(p[0], p[1]);
    ctx.rotate(Math.atan2(q[1] - p[1], q[0] - p[0]));
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#3a0d5c'; ctx.lineWidth = 2 * dpr;
    ctx.beginPath(); ctx.moveTo(s, 0); ctx.lineTo(-s * 0.6, s * 0.75); ctx.lineTo(-s * 0.2, 0); ctx.lineTo(-s * 0.6, -s * 0.75); ctx.closePath(); ctx.stroke(); ctx.fill();
    ctx.restore();
  }
  // a storyline: its letter, always in view
  tee(ctx, x, y, r, dpr, letter = 'T', color = '#ff5fa2') {
    ctx.fillStyle = color; dot(ctx, x, y, r);
    ctx.lineWidth = 2 * dpr; ctx.strokeStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = `600 ${r * 1.3}px ${HEAD}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(letter, x, y + r * 0.06);
  }
  flag(ctx, x, y, r) { ctx.fillStyle = '#1b1b22'; dot(ctx, x, y, r); ctx.lineWidth = r * 0.16; ctx.strokeStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke(); this.sign(ctx, x, y, r, 'flag'); }
  // the white icon (or letter) on a pin
  sign(ctx, x, y, r, g) {
    if (isLetter(g)) { ctx.fillStyle = '#fff'; ctx.font = `600 ${r * 1.35}px ${HEAD}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(g, x, y + r * 0.08); return; }
    const im = glyph(ICON[g] ? g : 'pin'); if (im) { const s = r * 1.36; ctx.drawImage(im, x - s / 2, y - s / 2, s, s); }
  }
  // r = radius in canvas pixels. Small ones are just coloured dots; owned places get a gold ring
  icon(ctx, x, y, p, r, dpr, ring) {
    ctx.fillStyle = 'rgba(12,6,20,0.55)'; dot(ctx, x, y, r + 1.3 * dpr); ctx.fillStyle = p.col; dot(ctx, x, y, r);
    if (this.mine(p)) { ctx.lineWidth = 2.2 * dpr; ctx.strokeStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(x, y, r + 1.2 * dpr, 0, Math.PI * 2); ctx.stroke(); }
    else if (ring) { ctx.lineWidth = 1.6 * dpr; ctx.strokeStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke(); }
    if (r >= 4.6 * dpr) this.sign(ctx, x, y, r, p.g);
  }
  label(ctx, text, x, y, dpr, size = 13, col = '#fff', font = FONT) {
    ctx.font = `600 ${size * dpr}px ${font}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    ctx.lineWidth = 3.4 * dpr; ctx.strokeStyle = 'rgba(16,9,26,0.82)'; ctx.fillStyle = col;
    ctx.strokeText(text, x, y); ctx.fillText(text, x, y);
  }

  // ------------------------------------------------------------ fullscreen map: panel, card, gestures
  bindFull() {
    const f = this.full;
    f.innerHTML = `<div class="hub-pane on" data-pane="map"><canvas class="mp-cv"></canvas>
      <aside class="mp-side"><div class="mp-head"><b>All places</b><button data-m="fold" aria-label="Hide the list">${ico('x')}</button></div>
        <input class="mp-search" type="search" placeholder="Search places or streets" autocomplete="off" spellcheck="false"><div class="mp-list"></div></aside>
      <div class="mp-top"><button class="mp-unfold" data-m="unfold">${ico('search')}<span>Search</span></button><div class="mp-quick" role="group" aria-label="Show the nearest"></div></div>
      <div class="mp-card"></div>
      <div class="mp-foot"><div class="mp-scale"><i></i><span></span></div><small class="mp-hint"></small></div>
      <div class="mapbtns"><button class="m3d" data-m="3d" aria-label="3D map">3D</button><button class="north" data-m="north" aria-label="Turn the map north"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.6 16 12H8z" fill="#ff3f9e"/><path d="M12 21.400 8 12h8z" fill="#fff"/></svg></button><button class="zin" aria-label="Zoom in">${ico('plus')}</button><button class="zout" aria-label="Zoom out">${ico('minus')}</button><button class="me" aria-label="Find me">${ico('aim')}</button></div></div>
      <section class="hub-pane" data-pane="online" aria-label="Online"></section><section class="hub-pane" data-pane="progress" aria-label="Progress"></section>
      <header class="hub-bar"><svg class="hub-mark" role="img" aria-label="Miami Theft"><use href="#mark"/></svg><nav class="hub-tabs" role="tablist">${['map', 'online', 'progress'].map((t) => `<button role="tab" data-tab="${t}">${ico(t)}<span>${t[0].toUpperCase() + t.slice(1)}</span></button>`).join('')}<i class="hub-ink"></i></nav><div class="hub-info"></div><button class="close" aria-label="Close">${ico('x')}</button></header>`;
    const cv = this.fcv = f.querySelector('.mp-cv'); this.fctx = cv.getContext('2d');
    this.side = f.querySelector('.mp-side'); this.list = f.querySelector('.mp-list'); this.card = f.querySelector('.mp-card'); this.search = f.querySelector('.mp-search'); this.quick = f.querySelector('.mp-quick'); this.foot = { bar: f.querySelector('.mp-scale i'), txt: f.querySelector('.mp-scale span'), hint: f.querySelector('.mp-hint') };
    this.hub = new Hub(this);
    this.sideOpen = false; // the map comes first; the list slides in when you ask for it
    f.classList.toggle('folded', !this.sideOpen);
    const btn = (sel, fn) => f.querySelector(sel).addEventListener('click', fn);
    btn('.close', () => this.closeFull());
    btn('.zin', () => this.zoomBy(1.5));
    btn('.zout', () => this.zoomBy(1 / 1.5));
    btn('.me', () => { const o = this.inside() ? this.lastOut : G.player.char; this.flyTo(o.x, o.z, Math.max(this.zoom, 3)); });
    f.addEventListener('click', (e) => { const b = e.target.closest('[data-m]'); if (b) this.onMapUi(b.dataset.m, b.dataset.v); });
    // the panel and card scroll with a finger; keep their touches away from the map and the game
    for (const el of [this.side, this.card, this.quick]) {
      el.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
      el.addEventListener('pointerdown', (e) => e.stopPropagation());
      el.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
    }
    this.search.addEventListener('focus', () => (G.input.blockKeys = true));
    this.search.addEventListener('blur', () => (G.input.blockKeys = false));
    this.search.addEventListener('input', () => this.renderList());
    this.search.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { const b = this.list.querySelector('[data-m=place],[data-m=road]'); if (b) b.click(); this.search.blur(); } if (e.key === 'Escape') this.search.blur(); });
    // one pointer handler for mouse, finger and pencil: drag pans, two fingers pinch-zoom around the pinch, a tap picks.
    // (the old touch + mouse pair fired twice on iPad: the tap set a route, the fake mouse click right after cleared it)
    const pts = new Map();
    let drag = null, pinch = null;
    const css = (e) => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height }; };
const pinchState = () => { const [a, b] = [...pts.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, a: Math.atan2(b.y - a.y, b.x - a.x), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }; };
    const follow = (sx, sy, w) => { const q = this.screenToWorld(sx, sy); this.vx += w.x - q.x; this.vz += w.z - q.z; this.clampView(); };
    cv.addEventListener('pointerdown', (e) => {
      try { cv.setPointerCapture(e.pointerId); } catch (er) { /* not every browser */ }
      const p = css(e); pts.set(e.pointerId, p); this.anim = null;
      if (pts.size === 1) drag = { x: p.x, y: p.y, sx: p.x, sy: p.y, t: performance.now(), moved: false, w: this.screenToWorld(p.x, p.y), hold: this.in3D && (e.button === 2 || e.ctrlKey || e.shiftKey) };
      else if (pts.size === 2) { const s = pinchState(); pinch = { ...s, zoom: this.zoom, turn0: this.turn, tilt0: this.tiltK, how: '', w: this.screenToWorld(s.mx, s.my) }; if (drag) drag.moved = true; }
      if (document.activeElement === this.search) this.search.blur();
      e.preventDefault();
    });
    cv.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId)) return;
      const p = css(e); pts.set(e.pointerId, p);
      if (pinch && pts.size >= 2) {
        const s = pinchState(), da = angDiff(s.a, pinch.a);
        // 3D: two fingers up or down together tilt the map, turning them turns it
        if (this.in3D && !pinch.how) { if (Math.abs(s.d / pinch.d - 1) > 0.07 || Math.abs(da) > 0.14) pinch.how = 'zoom'; else if (Math.abs(s.my - pinch.my) > 14) pinch.how = 'tilt'; }
        if (pinch.how === 'tilt') { this.tiltK = clamp(pinch.tilt0 - (s.my - pinch.my) / 170, 0, 1.3); this.drawFull(); e.preventDefault(); return; }
        this.zoom = clamp(pinch.zoom * s.d / pinch.d, MINZ, MAXZ); this.layoutScale(); if (this.in3D) this.turn = angWrap(pinch.turn0 - (Math.abs(da) > 0.14 ? da - Math.sign(da) * 0.14 : 0));
        follow(s.mx, s.my, pinch.w); this.drawFull();
      } else if (drag) {
        if (!drag.moved && Math.hypot(p.x - drag.sx, p.y - drag.sy) > (e.pointerType === 'mouse' ? 4 : 10)) drag.moved = true;
        if (drag.moved) { if (drag.hold) { this.turn = angWrap(this.turn + (p.x - drag.x) * 0.006); this.tiltK = clamp(this.tiltK - (p.y - drag.y) / 220, 0, 1.3); } else follow(p.x, p.y, drag.w); this.drawFull(); }
        drag.x = p.x; drag.y = p.y;
      }
      e.preventDefault();
    });
    const up = (e) => {
      if (!pts.has(e.pointerId)) return;
      const p = css(e);
      pts.delete(e.pointerId);
      if (pinch) { if (pts.size < 2) pinch = null; if (pts.size === 1) { const q = [...pts.values()][0]; drag = { x: q.x, y: q.y, sx: q.x, sy: q.y, t: 0, moved: true, w: this.screenToWorld(q.x, q.y) }; } else drag = null; return; }
      if (drag && !drag.moved && !drag.hold && e.type === 'pointerup' && performance.now() - drag.t < 700) this.tap(p.x, p.y, e.pointerType !== 'mouse');
      if (!pts.size) drag = null;
    };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', (e) => { const p = css(e); this.zoomBy(e.deltaY < 0 ? 1.18 : 1 / 1.18, p.x, p.y); e.preventDefault(); }, { passive: false });
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  baseScale() { return Math.min(innerWidth / (WORLD.maxX - WORLD.minX), innerHeight / (WORLD.maxZ - WORLD.minZ)); }
  layoutScale() { this.fs = this.baseScale() * this.zoom; } // css px per metre
  get in3D() { return this.k3 > 0.01 && !!this.m3; }
  // the closer you look, the further the map leans over
  get tilt() { const q = clamp((Math.log(this.zoom) - Math.log(0.95)) / (Math.log(4.5) - Math.log(0.95)), 0, 1); return this.in3D ? this.k3 * clamp(this.tiltK * (0.5 + 0.44 * q * q * (3 - 2 * q)), 0, 1.04) : 0; }
  // where a spot in the world is on the screen (canvas pixels), and back. Seen from straight above, or like map3d.js sees it
  camera() { return this.lens(this.fcv.width, this.fcv.height, this.fs * this.fdpr, this.tilt, this.in3D ? this.turn * this.k3 : 0, this.vx, this.vz); }
  // W, H: the picture · k: its pixels per metre · X, Z: what's in the middle of it
  lens(W, H, k, tilt, turn, X, Z) {
    const F = H / 2 / Math.tan(FOV / 2), D = F / k;
    const st = Math.sin(tilt), ct = Math.cos(tilt), sa = Math.sin(turn), ca = Math.cos(turn), low = D * 0.08, depth = (x, z) => ((x - X) * sa - (z - Z) * ca) * st + D;
    const P = (x, z, y = 0) => { const dx = x - X, dz = z - Z, r = dx * ca + dz * sa, u = dx * sa - dz * ca, h = tilt ? y : 0, q = u * st - h * ct + D; if (q < low) return null; const s = F / q; return [W / 2 + r * s, H / 2 - (u * ct + h * st) * s, s / k]; };
    P.back = (sx, sy) => { const a = sx - W / 2, b = H / 2 - sy, u = b * D / Math.max(1e-3, F * ct - b * st), r = a * (u * st + D) / F; return { x: X + r * ca + u * sa, z: Z + r * sa - u * ca }; };
    // a line on the ground, cut off where it runs behind you
    P.trace = (ctx, pts) => { let pen = false; for (let i = 1; i < pts.length; i++) { let [ax, az] = pts[i - 1], [bx, bz] = pts[i]; const qa = depth(ax, az), qb = depth(bx, bz); if (qa < low * 1.1 && qb < low * 1.1) { pen = false; continue; } if (qa < low * 1.1 || qb < low * 1.1) { const t = (low * 1.1 - qa) / (qb - qa), mx = ax + (bx - ax) * t, mz = az + (bz - az) * t; if (qa < qb) { ax = mx; az = mz; pen = false; } else { bx = mx; bz = mz; } } const a = P(ax, az), b = P(bx, bz); if (!a || !b) { pen = false; continue; } if (!pen) ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); pen = true; } };
    P.d = D; P.tilt = tilt; P.turn = turn; P.flat = !tilt && !turn; return P;
  }
  screenToWorld(sx, sy) { this.layoutScale(); return this.camera().back(sx * this.fdpr, sy * this.fdpr); }
  clampView() { this.vx = clamp(this.vx, WORLD.minX, WORLD.maxX); this.vz = clamp(this.vz, WORLD.minZ, WORLD.maxZ); }
  zoomBy(f, sx, sy) {
    const r = this.fcv.getBoundingClientRect();
    if (sx === undefined) { sx = r.width / 2 + this.viewPad(); sy = r.height / 2; }
    const w = this.screenToWorld(sx, sy);
    this.zoom = clamp(this.zoom * f, MINZ, MAXZ);
    const q = this.screenToWorld(sx, sy); this.vx += w.x - q.x; this.vz += w.z - q.z;
    this.anim = null; this.clampView(); this.drawFull();
  }
  // half the difference between what the panel and the card cover: things get centred in what's left
  viewPad() {
    if (innerWidth < WIDE) return 0;
    const L = this.sideOpen ? this.side.offsetWidth + 12 : 0, R = this.card.offsetWidth ? this.card.offsetWidth + 12 : 0;
    return (L - R) / 2;
  }
  flyTo(x, z, zoom) {
    const k = clamp(zoom || this.zoom, MINZ, MAXZ), pad = this.viewPad() / (this.baseScale() * k), t = this.in3D ? this.turn : 0;
    this.anim = { t: 0, x0: this.vx, z0: this.vz, k0: this.zoom, x1: x - pad * Math.cos(t), z1: z - pad * Math.sin(t), k1: k };
  }
  fitTo(pts) {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const p of pts) { x0 = Math.min(x0, p.x); z0 = Math.min(z0, p.z); x1 = Math.max(x1, p.x); z1 = Math.max(z1, p.z); }
    const wide = innerWidth >= WIDE;
    const usableW = innerWidth - (wide ? (this.sideOpen ? this.side.offsetWidth : 0) + this.card.offsetWidth + 80 : 60);
    const usableH = innerHeight - (wide ? 140 : innerHeight * 0.5);
    const k = Math.min(Math.max(100, usableW) / Math.max(120, x1 - x0), Math.max(100, usableH) / Math.max(120, z1 - z0)) / this.baseScale();
    this.flyTo((x0 + x1) / 2, (z0 + z1) / 2 + (wide ? 0 : innerHeight * 0.18 / (this.baseScale() * clamp(k, MINZ, 8))), clamp(k, MINZ, 8));
  }
  stepAnim(dt) {
    const a = this.anim;
    a.t = Math.min(1, a.t + dt / (a.dur || 0.5));
    if (a.grow) { this.stepGrow(a); return; }
    const e = 1 - Math.pow(1 - a.t, 3);
    // zoom in log space so it doesn't lurch
    this.zoom = Math.exp(Math.log(a.k0) + (Math.log(a.k1) - Math.log(a.k0)) * e); this.layoutScale();
    this.vx = a.x0 + (a.x1 - a.x0) * e; this.vz = a.z0 + (a.z1 - a.z0) * e;
    this.drawFull();
    if (a.t >= 1) this.anim = null;
  }
  // ---- Ultra: the big map grows out of the little one, and goes back into it. You stay put on the screen between the two
  // (that's what's worked out here), while the picture zooms, turns and leans
  stepGrow(a) {
    const e = a.t < 0.5 ? 4 * a.t ** 3 : 1 - Math.pow(-2 * a.t + 2, 3) / 2, mix = (p, q) => p + (q - p) * e; this.zoom = Math.exp(mix(Math.log(a.k0), Math.log(a.k1))); this.turn = mix(a.t0, a.t1); this.tiltK = mix(a.l0, a.l1); a.up = mix(a.h0, a.h1); this.layoutScale();
    const f = this.fs, t = this.in3D ? this.turn * this.k3 : 0, x = mix(a.s0[0], a.s1[0]) / f, y = mix(a.s0[1], a.s1[1]) / f, ca = Math.cos(t), sa = Math.sin(t); this.vx = a.px - x * ca - y * sa; this.vz = a.pz - x * sa + y * ca;
    this.drawFull(); if (a.t >= 1) this.anim = null;
  }
  // where the little map is on the screen, and how it looks at the world right now
  small() {
    const b = this.cv.getBoundingClientRect(); if (b.width < 30 || b.bottom < 0) return null; const m3 = this.can3D && G.save.data.settings.mini3d && this.m3, sc = b.height * 0.5 / (this.mr || 120);
    return { b, inset: `inset(${b.top}px ${Math.max(0, innerWidth - b.right)}px ${Math.max(0, innerHeight - b.bottom)}px ${b.left}px)`, k: sc / this.baseScale(), turn: this.in3D ? angWrap(Math.PI - G.player.camYaw) : 0, lean: m3 ? 0.8 : 0, at: [b.left + b.width / 2 - innerWidth / 2, innerHeight / 2 - (b.top + b.height * (m3 ? 0.78 : 0.58))] };
  }
  // where you are from the middle of the big map (css pixels: right, up), flat
  mid(o) { const f = this.fs, t = this.in3D ? this.turn * this.k3 : 0, dx = o.x - this.vx, dz = o.z - this.vz, ca = Math.cos(t), sa = Math.sin(t); return [(dx * ca + dz * sa) * f, (dx * sa - dz * ca) * f]; }
  get grows() { return this.can3D && !!this.full.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches; }
  growIn(o) {
    const q = this.small(); if (!q) return; const s1 = this.mid(o); this.anim = { grow: true, t: 0, dur: 0.62, px: o.x, pz: o.z, s0: q.at, s1, k0: q.k, k1: this.zoom, t0: q.turn, t1: 0, l0: q.lean, l1: 1, h0: this.low(), h1: 1 };
    const f = this.full, E = 'cubic-bezier(0.62, 0.02, 0.2, 1)'; f.classList.add('grow'); f.animate([{ clipPath: q.inset }, { clipPath: 'inset(0px 0px 0px 0px)' }], { duration: 560, easing: E });
    const come = (sel, from, delay) => { for (const el of f.querySelectorAll(sel)) el.animate([{ transform: from, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 420, delay, easing: 'cubic-bezier(0.2, 0.9, 0.25, 1)', fill: 'backwards' }); };
    f.querySelector('.hub-bar').animate([{ transform: 'translateY(-102%)' }, { transform: 'none' }], { duration: 460, delay: 330, easing: 'cubic-bezier(0.2, 0.95, 0.25, 1)', fill: 'backwards' });
    [...f.querySelectorAll('.hub-tabs button')].forEach((el, i) => el.animate([{ transform: 'translateY(-46px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 420, delay: 400 + i * 60, easing: 'cubic-bezier(0.2, 1.1, 0.3, 1)', fill: 'backwards' }));
    come('.mp-top', 'translateY(-18px)', 480); come('.mp-foot', 'translateY(18px)', 480); come('.mapbtns', 'translateX(26px)', 480); come('.mp-card', 'translateX(26px)', 480);
  }
  growOut() {
    const q = this.small(); if (!q) return false; const o = this.inside() ? this.lastOut : G.player.char, f = this.full; this.k3to = this.k3; this.shut = true;
    this.anim = { grow: true, t: 0, dur: 0.4, px: o.x, pz: o.z, s0: this.mid(o), s1: q.at, k0: this.zoom, k1: q.k, t0: this.turn, t1: this.turn + angDiff(q.turn, this.turn), l0: this.tiltK, l1: q.lean, h0: 1, h1: this.low() };
    f.querySelector('.hub-bar').animate([{ transform: 'none' }, { transform: 'translateY(-102%)' }], { duration: 170, easing: 'ease-in', fill: 'forwards' }); const go = []; for (const el of f.querySelectorAll('.mp-top, .mp-foot, .mapbtns, .mp-card, .mp-side')) go.push(el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 130, fill: 'forwards' }));
    const a = f.animate([{ clipPath: 'inset(0px 0px 0px 0px)', opacity: 1 }, { opacity: 1, offset: 0.86 }, { clipPath: q.inset, opacity: 0 }], { duration: 430, easing: 'cubic-bezier(0.5, 0, 0.2, 1)', fill: 'forwards' });
    const end = () => { this.ended = null; clearTimeout(this._closeT); this.shut = false; this.anim = null; for (const el of [f, ...f.querySelectorAll('.hub-bar, .mp-top, .mp-foot, .mapbtns, .mp-card, .mp-side')]) for (const n of el.getAnimations()) if (!(window.CSSTransition && n instanceof window.CSSTransition)) n.cancel(); f.classList.remove('grow', 'closing'); if (!this.isOpen) f.classList.remove('open'); this.t = 0; };
    this.ended = end; a.onfinish = () => { if (this.ended === end) end(); }; this._closeT = setTimeout(() => { if (this.ended === end) end(); }, 650); return true;
  }
  // a tap on the map: a place, a pin, the route's end, or drop a pin on the spot
  tap(sx, sy, finger) {
    let best = null, bd = Infinity;
    for (const h of this.hits) { const d = Math.hypot(h.x - sx, h.y - sy) - h.r; if (d < (finger ? 14 : 6) && d < bd) { bd = d; best = h; } }
    if (best) { this.near = null; this.select(best.p); return; }
    const w = this.screenToWorld(sx, sy);
    const sn = snap(G.map, w.x, w.z), sea = this.chart.ready ? this.chart.wet(w.x, w.z) : false;
    const name = sea ? waterName(w.x, w.z).replace(/^the/, 'The') : sn && sn.d < 40 ? sn.edge.road.name : G.map.districtAt(w.x, w.z);
    this.near = null; this.select({ key: 'pin', pin: true, name: sea ? 'A spot on the water' : 'Dropped pin', label: name, x: w.x, z: w.z, gx: w.x, gz: w.z, g: 'pin', col: '#e0344c', cat: null });
  }
  select(p, stay) {
    this.sel = p; p._t = 0;
    const o = this.inside() ? this.lastOut : G.player.char;
    const mode = this.inside() ? 'foot' : this.modeNow();
    const S = this.selPlan = p.dest ? null : this.planTo(o, p.gx, p.gz, mode);
    // over the water, and you're not in a boat: say so, and where the nearest one can pick you up
    this.selBoat = null; if (S && mode !== 'boat' && mode !== 'air' && this.chart.ready) { const n = S.pts.length, a = S.pts[n - 2], b = S.pts[n - 1]; if (a && S.legs[n - 2].off) { let wet = 0; for (let i = 1; i < 12; i++) if (this.chart.wet(a.x + (b.x - a.x) * i / 12, a.z + (b.z - a.z) * i / 12)) wet++; if (wet && Math.hypot(b.x - a.x, b.z - a.z) > 30) this.selBoat = this.places.filter((q) => q.sub === 'piers').sort((q, w) => dist(o.x, o.z, q.x, q.z) - dist(o.x, o.z, w.x, w.z))[0] || null; } }
    this.renderCard();
    if (!p.pin && !stay) this.flyTo(p.x, p.z, Math.max(this.zoom, 3.2));
    bus.emit('sound', 'ui');
  }
  onMapUi(a, v) {
    const f = this.filt;
    switch (a) {
      case 'fold': this.sideOpen = false; this.full.classList.add('folded'); break;
      case 'unfold': this.sideOpen = true; this.full.classList.remove('folded'); this.renderList(); break;
      case 'cat': if (this.openCats.has(v)) this.openCats.delete(v); else this.openCats.add(v); this.renderList(); break;
      case 'eye': {
        const i = f.hide.indexOf(v);
        if (i >= 0) f.hide.splice(i, 1); else { f.hide.push(v); f.only = f.only.filter((s) => this.subInfo(s).cat !== v); }
        G.save.dirty(); this.renderList(); this.drawFull(); break;
      }
      case 'sub': {
        const i = f.only.indexOf(v);
        if (i >= 0) f.only.splice(i, 1); else f.only.push(v);
        G.save.dirty(); this.renderList(); this.drawFull();
        // show me where they are
        if (i < 0) { const all = [...this.places, ...this.dynPlaces()].filter((p) => this.is(p, v)); if (all.length > 1) this.fitTo(all); else if (all.length) this.flyTo(all[0].x, all[0].z, Math.max(this.zoom, 3)); }
        break;
      }
      // one tap: only these on the map, and the nearest one picked
      case 'quick': {
        const Q = QUICK.find((q) => q.id === v), on = Q && this.quickOn(Q); f.only = on || !Q ? [] : [...Q.subs]; G.save.dirty(); this.sel = null; this.near = null;
        if (!on && Q) { this.findNear(); if (this.near) this.pickNear(0); else G.ui.toast(v === 'mine' ? 'You don\'t own a place yet' : 'Nothing like that right now'); }
        this.renderList(); this.renderCard(); this.drawFull(); break;
      }
      case 'near': this.pickNear((this.near ? this.near.i : 0) + +v); break;
      case 'boat': { const b = this.selBoat; if (b) { this.near = null; this.select(b); } break; }
      case '3d': this.set3D(!this.want3D); break;
      case 'north': { const a = this.turn, b = this.tiltK, t0 = performance.now(), go = () => { const t = Math.min(1, (performance.now() - t0) / 320), e = 1 - (1 - t) ** 3; this.turn = a * (1 - e); this.tiltK = b + (1 - b) * e; if (this.isOpen) this.drawFull(); if (t < 1) requestAnimationFrame(go); }; go(); break; }
      case 'reset': this.near = null; f.only = []; f.hide = []; G.save.dirty(); this.renderList(); this.drawFull(); break;
      case 'place': { const p = [...this.places, ...this.dynPlaces()].find((q) => q.key === v); if (p) { if (innerWidth < WIDE) this.onMapUi('fold'); this.near = null; this.select(p); } break; }
      case 'road': {
        const c = this.inside() ? this.lastOut : G.player.char;
        let best = null, bd = Infinity;
        for (const e of G.map.edges) {
          if (e.road.name !== v) continue;
          const A = G.map.nodes[e.a], t = clamp((c.x - A.x) * e.dx + (c.z - A.z) * e.dz, 0, e.len), x = A.x + e.dx * t, z = A.z + e.dz * t, d = Math.hypot(x - c.x, z - c.z);
          if (d < bd) { bd = d; best = { x, z }; }
        }
        if (best) { if (innerWidth < WIDE) this.onMapUi('fold'); this.select({ key: 'road:' + v, pin: true, name: v, label: 'Street in ' + G.map.districtAt(best.x, best.z), x: best.x, z: best.z, gx: best.x, gz: best.z, g: 'road', col: '#5a5f78', cat: null }); this.flyTo(best.x, best.z, Math.max(this.zoom, 3.2)); }
        break;
      }
      case 'x': this.sel = null; if (this.near) { this.near = null; f.only = []; G.save.dirty(); this.renderList(); } this.renderCard(); break;
      case 'go': {
        const p = this.sel; if (!p) break;
        this.setRoute(p.gx, p.gz, p.key === 'pin' ? p.label : p.name, true);
        this.sel = null; if (this.near) { this.near = null; f.only = []; G.save.dirty(); this.renderList(); } this.renderCard();
        if (this.route && this.route.nav) this.fitTo(this.route.nav.pts);
        break;
      }
      case 'drive': this.closeFull(); break;
      case 'end': this.clearRoute(); this.sel = null; this.renderCard(); this.drawFull(); break;
      case 'step': { const st = this.route && this.route.nav && this.route.nav.steps[+v]; if (st) this.flyTo(st.x, st.z, Math.max(this.zoom, 5)); break; }
    }
  }
  quickOn(q) { const o = this.filt.only; return o.length === q.subs.length && q.subs.every((x) => o.includes(x)); }
  findNear() { const c = this.inside() ? this.lastOut : G.player.char, l = [...this.places, ...this.dynPlaces()].filter((p) => this.vis(p)).sort((a, b) => dist(c.x, c.z, a.x, a.z) - dist(c.x, c.z, b.x, b.z)); this.near = l.length ? { l, i: 0 } : null; }
  pickNear(i) { const n = this.near; if (!n) return; n.i = (i + n.l.length) % n.l.length; const p = n.l[n.i], o = this.inside() ? this.lastOut : G.player.char; this.select(p, true); this.fitTo([o, p]); }
  renderQuick() {
    const h = QUICK.map((q) => `<button data-m="quick" data-v="${q.id}" class="${this.quickOn(q) ? 'on' : ''}" aria-pressed="${this.quickOn(q)}">${ico(q.g)}<span>${q.name}</span></button>`).join(''); if (h === this._qk) return; this._qk = h; const x = this.quick.scrollLeft; this.quick.innerHTML = h; this.quick.scrollLeft = x;
  }
  // ---- 3D, on Ultra: map3d.js draws the city under this canvas
  get can3D() { return !!(G.R && G.R.ultra); }
  get want3D() { return this.can3D && G.save.data.settings.map3d !== false; }
  set3D(on) { G.save.data.settings.map3d = !!on; G.save.dirty(); bus.emit('sound', 'ui'); this.ready3D(); }
  async ready3D() {
    const f = this.full, on = this.want3D; f.classList.toggle('can3d', this.can3D); f.querySelector('.m3d').classList.toggle('on', on);
    if (!this.can3D && this.m3) { this.m3.dispose(); this.m3.canvas.remove(); this.m3 = null; this.k3 = 0; }
    if ((on || (this.can3D && G.save.data.settings.mini3d)) && !this.m3 && !this._m3w && !this.no3D) {
      this._m3w = true; const cv = document.createElement('canvas'); cv.className = 'mp-3d'; this.fcv.before(cv);
      try { const { Map3D } = await import('./map3d.js'); await new Promise((r) => setTimeout(r, 60)); this.m3 = new Map3D(cv, this.layers); } catch (e) { console.warn('3D map', e); cv.remove(); this.no3D = true; } this._m3w = false;
    }
    this.k3to = on && this.m3 ? 1 : 0; this.hint();
  }
  setMini3D() { this.mr = 0; this.ready3D(); }
  hint() { this.foot.hint.textContent = this.k3to || G.pad.on ? (how('Two fingers turn and tilt the map', 'Drag with the right mouse button to turn and tilt', 'The right stick moves the map, {L2} and {R2} zoom')) : ''; }
  // the filter panel: categories you can switch off, types inside them to show only those (plus nearest-first lists)
  renderList() {
    if (!this.isOpen) return; this.renderQuick();
    const q = this.search.value.trim().toLowerCase(), f = this.filt;
    const c = this.inside() ? this.lastOut : G.player.char;
    const all = [...this.places, ...this.dynPlaces()];
    const row = (p) => `<button class="mp-row" data-m="place" data-v="${escapeHtml(p.key)}"><i style="background:${p.col}">${mark(p.g)}</i><span><b>${escapeHtml(p.name)}</b><small>${escapeHtml(p.label || this.subInfo(p.sub).name)}, ${escapeHtml(G.map.districtAt(p.x, p.z))}</small></span><em>${fmtDist(dist(c.x, c.z, p.x, p.z))}</em></button>`;
    let html = '';
    if (q) {
      const hits = all.filter((p) => !p.quiet && (p.name.toLowerCase().includes(q) || this.subInfo(p.sub).name.toLowerCase().includes(q) || (CAT[p.cat] && CAT[p.cat].name.toLowerCase().includes(q))));
      hits.sort((a, b) => (b.name.toLowerCase().startsWith(q) - a.name.toLowerCase().startsWith(q)) || dist(c.x, c.z, a.x, a.z) - dist(c.x, c.z, b.x, b.z));
      const roads = [...new Set(G.map.edges.map((e) => e.road.name))].filter((n) => n && n.toLowerCase().includes(q)).slice(0, 4);
      html += roads.map((n) => `<button class="mp-row" data-m="road" data-v="${escapeHtml(n)}"><i style="background:#5a5f78">${ico('road')}</i><span><b>${escapeHtml(n)}</b><small>Street</small></span></button>`).join('');
      html += hits.slice(0, 14).map(row).join('');
      this.list.innerHTML = html || '<p class="mp-empty">Nothing by that name in Miami.</p>';
      return;
    }
    if (f.only.length || f.hide.length) html += `<button class="mp-reset" data-m="reset">${f.only.length ? `Only ${f.only.length === 1 ? escapeHtml(this.subInfo(f.only[0]).name.toLowerCase()) : f.only.length + ' types'}. ` : ''}Show everything</button>`;
    if (f.only.length) {
      const near = all.filter((p) => f.only.some((o) => this.is(p, o))).sort((a, b) => dist(c.x, c.z, a.x, a.z) - dist(c.x, c.z, b.x, b.z)).slice(0, 8);
      if (near.length) html += `<div class="mp-near"><h4>Nearest</h4>${near.map(row).join('')}</div>`;
    }
    for (const C of CATS) {
      const subs = new Map();
      for (const p of all) if (p.cat === C.id) subs.set(p.sub, (subs.get(p.sub) || 0) + 1);
      if (!subs.size) continue;
      const off = f.hide.includes(C.id), open = this.openCats.has(C.id) || [...subs.keys()].some((s) => f.only.includes(s));
      const n = [...subs.values()].reduce((a, b) => a + b, 0);
      html += `<div class="mp-cat${open ? ' open' : ''}${off ? ' off' : ''}" style="--c:${C.col}">
        <div class="mp-crow"><button class="mp-cname" data-m="cat" data-v="${C.id}"><i style="background:${C.col}">${ico(C.g)}</i><span>${C.name}</span><small>${n}</small></button><button class="mp-eye" data-m="eye" data-v="${C.id}" aria-pressed="${!off}" aria-label="Show ${C.name}"><i class="sw3${off ? '' : ' on'}"></i></button></div>
        <div class="mp-subs">${[...subs.entries()].map(([s, k]) => { const si = this.subInfo(s); return `<button class="mp-chip${f.only.includes(s) ? ' on' : ''}" data-m="sub" data-v="${escapeHtml(s)}"><i style="background:${si.col}">${mark(si.g)}</i>${escapeHtml(si.name)}<small>${k}</small></button>`; }).join('')}</div></div>`;
    }
    const keep = this.list.scrollTop;
    this.list.innerHTML = html;
    this.list.scrollTop = keep;
  }
  // the card: a picked place (with Go), or the route's turn-by-turn directions
  renderCard(live) {
    if (!this.isOpen) return;
    const el = this.card, p = this.sel, r = this.route;
    if (live && (p || !r)) return; // only the directions need live updates
    if (p) {
      const P = this.selPlan, isDest = r && dist(r.x, r.z, p.gx, p.gz) < 6;
      const kind = p.cat ? this.subInfo(p.sub).name : '', sub = [p.label || (kind !== p.name ? kind : ''), p.cat ? G.map.districtAt(p.x, p.z) : ''].filter(Boolean).map(escapeHtml).join(', ');
      const how = P ? `<b>${fmtEta(P.secs)}</b> ${P.mode === 'air' ? 'flying' : P.mode === 'boat' ? 'by boat' : P.mode === 'foot' ? 'on foot' : 'by car'}, ${fmtDist(P.len)}` : '';
      const meta = [how, this.mine(p) ? '<em>Yours</em>' : '', p.race ? `Starts in ${Math.max(0, Math.ceil(p.race.t))} s` : ''].filter(Boolean).map((t) => `<span>${t}</span>`).join('');
      const n = this.near, step = n && n.l.length > 1 && n.l[n.i] === p ? `<div class="mp-next"><button data-m="near" data-v="-1" aria-label="The one before">${arrowSvg('straight')}</button><span>${n.i ? `${n.i + 1} of ${n.l.length}, nearest first` : `Nearest of ${n.l.length}`}</span><button data-m="near" data-v="1" aria-label="The next one">${arrowSvg('straight')}</button></div>` : '';
      const boat = this.selBoat ? `<div class="mp-boat">${ico('boat')}<span>There's water in between. You can call a boat to ${escapeHtml(this.selBoat.name)}.</span><button data-m="boat">Show pier</button></div>` : '';
      el.innerHTML = `<div class="mp-ctop"><i style="background:${p.col}">${mark(p.g)}</i><div><b>${escapeHtml(p.name)}</b><small>${sub}</small></div><button data-m="x" aria-label="Close">${ico('x')}</button></div>
        ${meta ? `<div class="mp-cmeta">${meta}</div>` : ''}${boat}
        <div class="mp-cbtns">${isDest ? '<button class="end" data-m="end">End route</button>' : `<button class="go" data-m="go">${arrowSvg('straight')} Go</button>`}</div>${step}`;
      el.className = 'mp-card place'; el.style.display = ''; this._cardKey = null;
      return;
    }
    if (!r || !r.nav) { el.style.display = 'none'; el.innerHTML = ''; this._cardKey = null; return; }
    const N = r.nav, rem = this.remaining(r), n = this.nextStep(r);
    const left = n ? N.steps.slice(n.idx).filter((st) => st.kind !== 'arrive' && st.kind !== 'depart').length : 0;
    const key = N.steps.length + ':' + (n ? n.idx : -1) + ':' + Math.round(rem.m / 10) + ':' + r.label + ':' + N.mode;
    if (live && key === this._cardKey) return;
    this._cardKey = key;
    const steps = N.steps.map((st, i) => {
      const prev = i ? N.steps[i - 1] : null, done = n && i < n.idx, cur = n && i === n.idx;
      return `<button class="mp-step${done ? ' done' : ''}${cur ? ' cur' : ''}" data-m="step" data-v="${i}"><i>${arrowSvg(st.kind)}</i><span>${escapeHtml(stepText(st, r.label))}</span><small>${prev ? fmtDist(st.at - prev.at) : ''}</small></button>`;
    }).join('');
    const ol = el.querySelector('.mp-steps'), keep = ol ? ol.scrollTop : 0, was = el.classList.contains('dir');
    el.innerHTML = `<div class="mp-eta"><div><b>${fmtEta(rem.s)}</b><span>${fmtDist(rem.m)}${left > 0 ? `, ${left} turn${left > 1 ? 's' : ''} to go` : ', straight there'}</span></div><button class="end" data-m="end">End</button></div>
      <div class="mp-to">${ico(N.mode === 'air' ? 'plane' : N.mode === 'boat' ? 'boat' : N.mode === 'foot' ? 'sprint' : 'car')} ${N.mode === 'air' ? 'Flying' : N.mode === 'boat' ? 'Sailing' : N.mode === 'foot' ? 'Walking' : 'Driving'} to <b>${escapeHtml(r.label)}</b></div>
      <div class="mp-steps">${steps}</div>
      <button class="mp-drive" data-m="drive">${N.mode === 'air' ? 'Fly' : N.mode === 'boat' ? 'Sail' : N.mode === 'foot' ? 'Walk' : 'Drive'}</button>`;
    el.className = 'mp-card dir' + (was ? ' still' : ''); el.style.display = '';
    const nl = el.querySelector('.mp-steps');
    if (was) nl.scrollTop = keep;
  }
  openFull(tab) {
    if (this.isOpen) { if (tab) this.hub.go(tab); return; }
    if (this.ended) this.ended();
    this.isOpen = true; this._openAt = performance.now(); G.uiOpen = true; G.input.unlock();
    clearTimeout(this._closeT);
    const grow = this.grows; this.full.classList.remove('closing'); this.full.classList.toggle('grow', grow); this.full.classList.add('open');
    const o = this.inside() ? this.lastOut : G.player.char;
    this.anim = null; this.sel = null; this.search.value = '';
    this.near = null; if (this.filt.only.length) { this.filt.only = []; } // (a filter is for one look: everything's back the next time)
    this.turn = 0; this.tiltK = 1; this.zoom = this.modeNow() === 'boat' && !this.inside() ? 2 : 3; this.vx = o.x; this.vz = o.z;
    this.resizeFull(); this.layoutScale(); this.ready3D(); if (this.m3) this.k3 = this.k3to = this.want3D ? 1 : 0;
    this.renderList(); this.renderCard();
    if (this.route && this.route.nav) { this.fitTo([o, ...this.route.nav.pts.slice(this.route.i)]); this.stepAnim(1); }
    else this.vx -= this.viewPad() / this.fs;
    if (grow) { if (!this.m3) this.k3 = 0; this.growIn(o); if (this.anim) this.stepAnim(1e-4); }
    this.drawFull();
    this.hub.opened(tab);
  }
  get covers() { return this.isOpen && performance.now() - this._openAt > 700; }
  closeFull() {
    if (!this.isOpen) return;
    this.hub.closed(); const grow = this.grows && this.hub.tab === 'map' && G.player.state === 'alive';
    this.isOpen = false; G.uiOpen = !!(G.phone && G.phone.open);
    if (document.activeElement === this.search) this.search.blur();
    G.input.blockKeys = false;
    clearTimeout(this._closeT); this.full.classList.add('closing'); if (grow && this.growOut()) return; this.full.classList.remove('grow');
    this._closeT = setTimeout(() => { if (!this.isOpen) this.full.classList.remove('open', 'closing'); }, 200);
  }
  toggleFull() { if (this.isOpen) this.closeFull(); else this.openFull(); }
  resizeFull() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.fcv.width = innerWidth * dpr; this.fcv.height = innerHeight * dpr; this.fdpr = dpr;
  }
  drawFull() {
    if (!this.isOpen && !this.shut) return;
    if (this.fcv.width !== Math.round(innerWidth * this.fdpr)) this.resizeFull();
    this.layoutScale();
    const ctx = this.fctx, w = this.fcv.width, h = this.fcv.height, dpr = this.fdpr, m = G.map, P = this.camera(), three = this.in3D;
    const k = this.fs * dpr, zoom = this.zoom, pz = G.police && (G.police.stars ? G.police.zone : G.police.record && G.police.record.until > G.t ? G.police.record.zone : null);
    if (three) {
      this.m3.setZone(pz ? precinctMask(pz) : null, G.police && G.police.stars ? 1 : 0.5); this.m3.render({ x: this.vx, z: this.vz, d: P.d, turn: P.turn, tilt: P.tilt, up: this.anim && this.anim.up !== undefined ? this.anim.up : 1 }, innerWidth, innerHeight, dpr); ctx.clearRect(0, 0, w, h);
    } else {
      ctx.fillStyle = MC.sea; ctx.fillRect(0, 0, w, h);
      const ox = w / 2 - (this.vx - WORLD.minX) * k, oy = h / 2 - (this.vz - WORLD.minZ) * k;
      ctx.imageSmoothingEnabled = true; ctx.drawImage(this.img, ox, oy, this.W / S * k, this.H / S * k);
      if (pz) { ctx.globalAlpha = G.police.stars ? 1 : 0.5; ctx.drawImage(precinctMask(pz), ox, oy, this.W / S * k, this.H / S * k); ctx.globalAlpha = 1; }
    }
    // what's in view, as a box on the ground
    const cs = [P.back(0, 0), P.back(w, 0), P.back(0, h), P.back(w, h)], vx0 = Math.min(...cs.map((q) => q.x)), vx1 = Math.max(...cs.map((q) => q.x)), vz0 = Math.min(...cs.map((q) => q.z)), vz1 = Math.max(...cs.map((q) => q.z));
    const inView = (r) => r.x1 > vx0 && r.x0 < vx1 && r.z1 > vz0 && r.z0 < vz1;
    if (!three) { // zoomed in: crisp buildings and streets drawn over the (blurry when stretched) picture
      const rr = (r, col) => { const [x, y] = P(r.x0, r.z0); ctx.fillStyle = col; ctx.fillRect(x, y, (r.x1 - r.x0) * k, (r.z1 - r.z0) * k); };
      if (zoom >= 4.5) for (const b of m.buildings) if (inView(b)) rr(b, b.kind === 'tower' ? MC.tower : MC.house);
      if (zoom >= 2.6) { for (const big of [false, true]) for (const r of m.roadRects) if ((r.road.w >= 18) === big && inView(r)) rr(r, big ? MC.main : MC.road); for (const r of m.bridges) if (inView(r)) rr(r, MC.main); }
    }
    // nothing overlaps: everything claims its spot, the most important things first
    const boxes = [], hit = (x, y, hw, hh) => { for (const L of boxes) if (Math.abs(L[0] - x) < L[2] + hw && Math.abs(L[1] - y) < L[3] + hh) return true; return false; };
    const free = (x, y, hw, hh) => { if (hit(x, y, hw, hh)) return false; boxes.push([x, y, hw, hh]); return true; };
    const wide = (t, size, font = FONT) => { ctx.font = `600 ${size * dpr}px ${font}`; return ctx.measureText(t).width; };
    const r = this.route, c = G.player.char, o = this.inside() ? this.lastOut : c, sel = this.sel, only = this.filt.only.length > 0, sail = this.modeNow() === 'boat' && !this.inside();
    const me = P(o.x, o.z); if (me) boxes.push([me[0], me[1], 13 * dpr, 13 * dpr]);

    // ---- pins: which ones, and where. Big things show from far away, shops once you're closer, and never on top of each other
    this.hits = []; const pins = [], base = clamp(6.5 + zoom * 1.05, 8, 14) * (only ? 1.2 : 1), dyn = this.dynPlaces();
    const spot = (p) => { const t = three ? this.roof(p) : 0, q = P(p.x, p.z, t > 10 ? t + 6 : 0); return q && q[0] > -30 * dpr && q[1] > -30 * dpr && q[0] < w + 30 * dpr && q[1] < h + 40 * dpr ? { x: q[0], y: q[1], foot: t > 10 ? P(p.x, p.z, t) : null } : null; };
    if (sel) { const q = spot(sel); if (q) { boxes.push([q.x, q.y - 14 * dpr, 17 * dpr, 26 * dpr]); sel._at = q; } else sel._at = null; }
    if (r) { const q = P(r.x, r.z); if (q) boxes.push([q[0], q[1] - 14 * dpr, 14 * dpr, 22 * dpr]); }
    const order = [...dyn.filter((p) => p.cat === 'story'), ...this.places.filter((p) => this.mine(p)), ...(only ? this.near ? this.near.l : [] : [])], got = new Set(order.map((p) => p.key)), rest = [...dyn, ...this.places].filter((p) => !got.has(p.key));
    for (const tier of [0, 1, 2]) for (const p of tier ? rest : [...order, ...rest]) {
      if (sel && p.key === sel.key) continue; const early = only || order.includes(p) || (sail && AFLOAT.includes(p.sub)) ? 0 : sail && zoom < 5 ? 2 : p.tier;
      if (early !== tier || !this.vis(p) || (tier === 1 && zoom < 1.35) || (tier === 2 && zoom < 2.7)) continue;
      const q = spot(p); if (!q) continue; const st = !!p.story || !!p.race, rad = (st ? 12 : base * (tier === 2 ? 0.86 : 1)) * dpr;
      if (hit(q.x, q.y, rad * 0.86, rad * 0.86) && !st && !(only && zoom > 3)) continue;
      boxes.push([q.x, q.y, rad, rad]); pins.push([p, q, rad, st, tier]);
    }
    // ---- names: the pins' own first, then streets, parts of town and waters, wherever there's room left
    boxes.push([w / 2, 88 * dpr, w / 2, 30 * dpr], [90 * dpr, h - 34 * dpr, 200 * dpr, 34 * dpr], [w - 130 * dpr, h - 40 * dpr, 140 * dpr, 34 * dpr]); // (not under the buttons)
    const words = [], say = (t, x, y, size, col, font, a = 1, ang = 0) => words.push([t, x, y, size, col, font, a, ang]);
    for (const [p, q, rad, st, tier] of pins) {
      const text = st ? (p.race ? `${p.name} ${Math.floor(Math.max(0, p.race.t) / 60)}:${String(Math.floor(Math.max(0, p.race.t) % 60)).padStart(2, '0')}` : zoom > 2.2 ? `${p.name}: ${p.label}` : p.name) : p.name;
      if (!(st ? zoom >= 1.2 : only || tier === 0 && zoom >= 1.9 || tier === 1 && zoom >= 2.9 || zoom >= 4.6)) continue;
      const tw = wide(text, 13.5) / 2 + 3 * dpr, y = q.y + rad + 9 * dpr; if (free(q.x, y, tw, 7 * dpr)) say(text, q.x, y, 13.5);
    }
    if (zoom >= 3.2) for (const s2 of m.roadRects) {
      if (!inView(s2)) continue; const ns = s2.road.dir === 'NS', big = s2.road.w >= 18; if (!big && zoom < 4.4) continue;
      const a = ns ? Math.max(s2.z0, vz0) : Math.max(s2.x0, vx0), b = ns ? Math.min(s2.z1, vz1) : Math.min(s2.x1, vx1), tw = wide(s2.road.name, 12.5); if ((b - a) * k < tw + 60 * dpr) continue;
      for (const f of three ? [0.5, 0.32, 0.68] : [0.5]) { const mid = a + (b - a) * f, A = ns ? P(s2.road.at, mid - 8) : P(mid - 8, s2.road.at), B = ns ? P(s2.road.at, mid + 8) : P(mid + 8, s2.road.at); if (!A || !B || A[0] < 0 || A[0] > w || A[1] < 60 * dpr || A[1] > h) continue;
        let g = Math.atan2(B[1] - A[1], B[0] - A[0]); if (g > Math.PI / 2 - 0.01) g -= Math.PI; if (g < -Math.PI / 2 - 0.01) g += Math.PI; if (ns && P.flat) g = -Math.PI / 2; const x = (A[0] + B[0]) / 2, y = (A[1] + B[1]) / 2, cg = Math.abs(Math.cos(g)), sg = Math.abs(Math.sin(g)); if (free(x, y, tw / 2 * cg + 8 * dpr * sg, tw / 2 * sg + 8 * dpr * cg)) { say(s2.road.name, x, y, 12.5, '#fff', FONT, 1, g); break; } }
    }
    const da = clamp(1 - (zoom - 5) / 2, 0, 1); if (da > 0) for (const [n, x, z, water] of [...NAMES, ...(m.keys || []).map((K) => [K.name, (K.x0 + K.x1) / 2, (K.z0 + K.z1) / 2 + 26]), ['Cayo Negro', m.island.x, m.island.z]]) { const q = P(x, z); if (!q) continue; const size = water ? 16 : n === n.toUpperCase() ? 15 : 13.5, tw = wide(n, size, water ? FONT : HEAD) / 2; if (free(q[0], q[1], tw, 9 * dpr)) say(n, q[0], q[1], size, water ? '#a9dcec' : '#fff', water ? FONT : HEAD, (water ? 0.85 : 0.8) * da); }
    for (const [t, x, y, size, col, font, a, ang] of words) if (font === HEAD || a < 1 || ang) { ctx.globalAlpha = a; ctx.save(); ctx.translate(x, y); if (ang) ctx.rotate(ang); this.label(ctx, t, 0, 0, dpr, size, col, font); ctx.restore(); ctx.globalAlpha = 1; }

    // ---- the route: casing + a little parade of dots marching towards the destination
    if (r && r.nav) {
      P.trace0 = P.trace; P.trace = (pts) => P.trace0(ctx, pts); this.strokeRoute(ctx, P, 5.5 * dpr, dpr);
      const N = r.nav;
      ctx.save(); ctx.lineWidth = 2.2 * dpr; ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.setLineDash([0.1, 16 * dpr]); ctx.lineDashOffset = -G.t * 40 * dpr; ctx.lineCap = 'round';
      ctx.beginPath(); P.trace([[o.x, o.z], ...N.pts.slice(r.i + 1).map((p) => [p.x, p.z])]); ctx.stroke(); ctx.restore();
      if (zoom >= 2 && N.mode !== 'air') { const n = this.nextStep(r); for (const st of N.steps) if (st.kind !== 'depart' && st.kind !== 'arrive' && st.at > r.s - 2 && (st === (n && n.step) || zoom >= 4)) this.turnArrow(ctx, N, st, P, 8.5 * dpr, dpr); }
    }
    // ---- and now draw them, the ones at the back first
    pins.sort((a, b) => a[1].y - b[1].y);
    for (const [p, q, rad, st] of pins) {
      if (q.foot) { ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1.6 * dpr; ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(q.foot[0], q.foot[1]); ctx.stroke(); }
      if (p.race) this.flag(ctx, q.x, q.y, rad); else if (st) this.tee(ctx, q.x, q.y, rad, dpr, p.letter, p.col); else this.icon(ctx, q.x, q.y, p, rad, dpr, only);
      this.hits.push({ x: q.x / dpr, y: q.y / dpr, r: Math.max(rad / dpr, 8), p });
    }
    for (const [t, x, y, size, col, font, a, ang] of words) if (!(font === HEAD || a < 1 || ang)) this.label(ctx, t, x, y, dpr, size, col || '#fff');
    const RC = G.races;
    if (RC && RC.race && RC.state !== 'done') { const a = RC.race.cps[RC.race.player.cp], q = a && P(a.x, a.z); if (q) { ctx.fillStyle = '#ffd23f'; dot(ctx, q[0], q[1], 7 * dpr); } }
    const AR = G.airRaces && G.airRaces.race;
    if (AR && G.airRaces.state !== 'done') { const a = AR.course.rings[AR.player.k], q = a && P(a.x, a.z); if (q) { ctx.fillStyle = '#ffd23f'; dot(ctx, q[0], q[1], 7 * dpr); } }
    if (G.net) for (const rp of G.net.remoteList()) {
      const q = P(rp.char.x, rp.char.z); if (!q) continue; const [x, y] = q;
      ctx.fillStyle = '#fff'; dot(ctx, x, y, 7.5 * dpr); ctx.fillStyle = rp.gangColor || '#8b45ff'; dot(ctx, x, y, 5.5 * dpr); this.label(ctx, rp.name, x, y - 15 * dpr, dpr, 13);
      this.hits.push({ x: x / dpr, y: y / dpr, r: 9, p: { key: 'pl:' + rp.name, pin: true, name: rp.name, label: 'Online player', x: rp.char.x, z: rp.char.z, gx: rp.char.x, gz: rp.char.z, g: 'people', col: rp.gangColor || '#8b45ff', cat: null } });
    }
    // the route's end
    if (r) { const q = P(r.x, r.z); if (q) {
      const [x, y] = q, bob = Math.sin(G.t * 3) * 2 * dpr, job = G.missions.active && !r.user, col = job ? '#e08a00' : '#c34dff';
      this.pin(ctx, x, y + bob, dpr, col, 'star');
      this.hits.push({ x: x / dpr, y: (y - 24 * dpr) / dpr, r: 14, p: { key: 'dest', pin: true, dest: true, name: r.label, label: 'Your destination', x: r.x, z: r.z, gx: r.x, gz: r.z, g: 'star', col, cat: null } });
    } }
    // the picked place: a big pin that drops in
    if (sel && sel._at) {
      const { x, y, foot } = sel._at; if (foot) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2 * dpr; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(foot[0], foot[1]); ctx.stroke(); }
      sel._t = Math.min(1, (sel._t || 0) + 0.12);
      this.pin(ctx, x, y - (1 - easeOutBack(sel._t)) * 40 * dpr, dpr * 1.35, sel.col, sel.g || 'pin');
      this.label(ctx, sel.name, x, y + 11 * dpr, dpr, 15);
    }
    // you
    if (me) {
      const [px, py] = me, yaw = c.vehicle ? c.vehicle.yaw : c.yaw, q = P(o.x + Math.sin(yaw) * 5, o.z + Math.cos(yaw) * 5) || [px, py + 1];
      ctx.fillStyle = 'rgba(77,163,255,0.26)'; dot(ctx, px, py, (17 + Math.sin(G.t * 4) * 3) * dpr);
      ctx.save(); ctx.translate(px, py); ctx.rotate(Math.atan2(q[1] - py, q[0] - px) - Math.PI / 2);
      const a = 10 * dpr;
      ctx.fillStyle = '#fff'; ctx.strokeStyle = '#1257c4'; ctx.lineWidth = 2.6 * dpr; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(0, a); ctx.lineTo(a * 0.75, -a * 0.75); ctx.lineTo(0, -a * 0.35); ctx.lineTo(-a * 0.75, -a * 0.75); ctx.closePath(); ctx.stroke(); ctx.fill();
      ctx.restore();
    }
    // how far is that? A bar as long as a round number of metres
    const F = this.foot; let len = 50; for (const q of [50, 100, 200, 500, 1000, 2000]) if (q * this.fs < 130) len = q; const key = len + ':' + Math.round(len * this.fs);
    if (key !== F.key) { F.key = key; F.bar.style.width = Math.round(len * this.fs) + 'px'; F.txt.textContent = len >= 1000 ? len / 1000 + ' km' : len + ' m'; }
    const nb = this._north || (this._north = this.full.querySelector('.north')); nb.style.setProperty('--turn', `${(-P.turn * 180 / Math.PI).toFixed(1)}deg`); nb.classList.toggle('show', three);
  }
  pin(ctx, x, y, dpr, col, g) {
    const r = 11 * dpr, top = y - r * 2.2;
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(x, y, r * 0.55, r * 0.2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = col; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2 * dpr;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.bezierCurveTo(x - r * 0.4, top + r * 1.6, x - r, top + r * 0.9, x - r, top); ctx.arc(x, top, r, Math.PI, 0); ctx.bezierCurveTo(x + r, top + r * 0.9, x + r * 0.4, top + r * 1.6, x, y); ctx.closePath(); ctx.fill(); ctx.stroke();
    this.sign(ctx, x, top, r * 0.94, g);
  }
}

function easeOutBack(t) { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); }
function dot(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
function clampEdge(x, y, w, h, m) { return [clamp(x, m, w - m), clamp(y, m, h - m)]; }
function edgeDot(ctx, x, y, w, h, r, ring) {
  const [cx, cy] = clampEdge(x, y, w, h, r + 2);
  dot(ctx, cx, cy, r);
  if (ring) { ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke(); }
}
