// Minimap (top-left, rotates with the camera), the sat-nav banner under it, and the fullscreen Maps app: filters on
// the left (every place has a category and a type), place cards with Go, and turn-by-turn directions.
import { isleOutline } from './bay.js';
import { precinctMask } from './precincts.js';
import { G, clamp, dist, bus, escapeHtml } from './game.js';
import { WORLD, AIRPORT, CLOTHES_SUBS } from './map.js';
import { railPath, stationName } from './metro.js';
import { Hub } from './hub.js';
import { ico } from './icons.js';
import { plan, project, snap, fmtDist, fmtEta } from './route.js';

const S = 0.5; // pixels per metre on the pre-rendered map

// ------------------------------------------------------------ places: every one has a category and a type
export const CATS = [
  { id: 'story', name: 'Story & Races', ic: '⭐', col: '#ffb400' },
  { id: 'stores', name: 'Stores', ic: '🛒', col: '#e8a400' },
  { id: 'food', name: 'Food & Nightlife', ic: '🍹', col: '#e8417e' },
  { id: 'money', name: 'Banks & Jewelers', ic: '💰', col: '#2f9e44' },
  { id: 'cars', name: 'Cars & Garages', ic: '🚗', col: '#2a6fe0' },
  { id: 'property', name: 'Property', ic: '🏙', col: '#a8803a' },
  { id: 'city', name: 'City & Travel', ic: '🏛', col: '#6a4fd8' },
  { id: 'keys', name: 'Keys & Sea', ic: '🌴', col: '#0f9fb0' },
];
const CAT = Object.fromEntries(CATS.map((c) => [c.id, c]));
// type -> [category, name, icon, colour]
const SUBS = {
  sunny: ['stores', 'Sunny Mart', '🏪'], bodega: ['stores', 'Bodegas', '🥫'], liquor: ['stores', 'Soda shops', '🥤'], gas: ['stores', 'Gas-N-Go', '⛽'],
  pharm: ['stores', 'Pharmacies', '💊'], ammo: ['stores', 'AmmoStation', '🔫', '#b5541c'], cell: ['stores', 'CellFix', '📱'], pawn: ['stores', 'Pawn Kings', '💍'],
  clothing: ['stores', 'Clothing', '👕', '#d6457e'], vape: ['stores', 'Comic shops', '📚'], cigar: ['stores', 'Record shops', '🎵'],
  cafes: ['food', 'Cafés', '☕'], donut: ['food', 'Donut Daze', '🍩'], pizza: ['food', 'Pizza', '🍕'], taco: ['food', 'Tacos El Santo', '🌮'],
  patio: ['food', 'El Patio', '🌶'], club: ['food', 'Club Neon', '🎧', '#9b2fff'], hotel: ['food', 'Hotel Flamingo', '🏨'], casino: ['food', 'Flamingo Casino', '🦩', '#ff2fa0'],
  banks: ['money', 'Banks', '🏦'], reserve: ['money', 'Federal Reserve', '🏛', '#8a7322'], qb: ['money', 'QuickBuck', 'Q', '#10b65a'], jewel: ['money', 'Jewelers', '💎', '#1f9e9e'],
  garage: ['cars', 'Garages', 'P', '#3a4a66'], pgarage: ['cars', 'Private garages', 'P', '#5a3f8a'], dealer: ['cars', 'Sunset Motors', '🚗'], bikeshop: ['cars', 'Wheelie World', '🏍'],
  autoshop: ['cars', 'Auto Shops', '🔧'], spray: ['cars', 'Spray-N-Pray', '🎨'], chop: ['cars', "Rosa's Chop Shop", '🔩'], hopcity: ['cars', 'Hop City Customs', '🚙'],
  apartments: ['property', 'Apartments', '🏠'], offices: ['property', 'Offices', '💼'], towers: ['property', 'Landmark towers', '🗼'], gyms: ['property', 'Gyms', '💪'],
  warehouse: ['property', 'Warehouses', '📦'], bases: ['property', 'Bases', '⛁'], hangars: ['property', 'Hangars', '🛩'],
  hospital: ['city', 'Hospital', '✚', '#e03131'], police: ['city', 'Police', '👮', '#1c3fa8'], metro: ['city', 'Metrorail', '🚇', '#ff8a2a'], airport: ['city', 'Airport', '✈'],
  sights: ['city', 'Out of town', '🌴', '#4f8a3a'], ports: ['city', 'Ports', '⚓'], govtower: ['city', 'Government Tower', '🏛'], other: ['city', 'Other', '•'],
  races: ['story', 'Races', '🏁', '#111'],
  mansions: ['property', 'Mansions', '🏝', '#c0568c'], piers: ['keys', 'Piers & yachts', '⛵', '#0f9fb0'],
  keyshops: ['keys', 'Keys shops', '🎣', '#0f9fb0'], airfields: ['keys', 'Airfields', '🛫', '#2a6fe0'], fishspots: ['keys', 'Your fishing spots', '🐟', '#1c8fd6'], wrecks: ['keys', 'Wrecks (tips)', '⚓', '#8a6a2a'],
};
const DISTRICTS = [['WYNWOOD', -350, -620], ['DOWNTOWN', -80, -60], ['BRICKELL', -100, 480], ['LITTLE HAVANA', -750, 400], ['ALLAPATTAH', -950, -450], ['MIDTOWN', -490, -170], ['COCONUT GROVE', -100, 780], ['MIAMI BEACH', 850, -500], ['SOUTH BEACH', 850, 450], ['PORT', 400, 480], ['BISCAYNE BAY', 400, -480], ['FUERA STREETS', -1470, -560], ['THE EVERGLADES', -2320, -400], ['SOUTH DADE', -800, 1500]];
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
    this.sel = null; this.hits = []; this.openCats = new Set();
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
    const rect = (r, col) => { x.fillStyle = col; x.fillRect(X(r.x0), Z(r.z0), (r.x1 - r.x0) * S, (r.z1 - r.z0) * S); };
    x.fillStyle = '#0d5f7a'; x.fillRect(0, 0, W, H);
    for (const L of m.wild || []) rect(L, '#3f6b3a');
    for (const L of m.land) rect(L, '#2b2e35');
    for (const I of m.isles2 || []) { x.fillStyle = '#2f6b3f'; x.beginPath(); isleOutline(I).forEach(([px, pz], i) => (i ? x.lineTo(X(px), Z(pz)) : x.moveTo(X(px), Z(pz)))); x.fill(); }
    for (const M of m.marinas || []) for (const r of M.rects) rect(r, '#a5855c');
    for (const E of m.estates || []) { for (const r of E.dock) rect(r, '#8a6a48'); }
    for (const B of m.bases || []) { x.fillStyle = '#5c5a4e'; x.fillRect(X(B.x - 42), Z(B.z - 42), 84 * S, 84 * S); }
    // Cutler Point Port + Cayo Negro (Andresk's island)
    if (m.port) { const P = m.port; rect({ x0: P.x0, z0: P.z0, x1: 140, z1: P.z1 }, '#5d6068'); for (const r of P.piers) rect(r, '#8f96a1'); }
    if (m.island) {
      const I = m.island;
      for (const [m0, col] of [[0, '#c9b27a'], [10, '#3f6b3a']]) { x.fillStyle = col; x.beginPath(); for (let z = I.z0 + m0; z <= I.z1 - m0; z += 3) x.lineTo(X(I.shore(z)[1] - m0), Z(z)); for (let z = I.z1 - m0; z >= I.z0 + m0; z -= 3) x.lineTo(X(I.shore(z)[0] + m0), Z(z)); x.fill(); }
      rect(I.dock, '#8a6a48'); rect(I.house, '#d8d4cc');
      x.fillStyle = '#ffffff'; x.font = `bold ${Math.max(9, 22 * S)}px sans-serif`; x.textAlign = 'center';
      x.fillText('CAYO NEGRO', X(I.x), Z(1806));
      x.textAlign = 'left';
    }
    // the Keys: sand-rimmed islands, docks, the airfields (the highway + bridges come with the road rects below)
    for (const K of m.keys || []) { for (const [d, col] of [[0, '#c9b27a'], [9, '#3f6b3a']]) { x.fillStyle = col; x.beginPath(); for (let i = 0; i < K.pts.length; i++) x.lineTo(X(K.pts[i][0] - K.nor[i][0] * d), Z(K.pts[i][1] - K.nor[i][1] * d)); x.fill(); } for (const c of K.cuts || []) { x.save(); x.beginPath(); for (const p of K.pts) x.lineTo(X(p[0]), Z(p[1])); x.clip(); rect(c, '#0d5f7a'); x.restore(); } }
    for (const r of m.keysDocks || []) rect(r, '#8a6a48');
    for (const A of m.airfields || []) {
      rect(A.taxi, '#4a4d55'); rect(A.drive, '#5d6068'); rect(A.apron, '#5d6068'); rect({ x0: A.x0, z0: A.z - A.w / 2, x1: A.x1, z1: A.z + A.w / 2 }, '#9aa0aa');
      rect({ x0: A.hangar.x - A.hangar.w / 2, z0: A.hangar.z - A.hangar.d / 2, x1: A.hangar.x + A.hangar.w / 2, z1: A.hangar.z + A.hangar.d / 2 }, '#6f7884');
    }
    if (m.keys) {
      x.fillStyle = '#ffffff'; x.font = `bold ${Math.max(9, 20 * S)}px sans-serif`; x.textAlign = 'center';
      for (const K of m.keys) { const lx = (K.x0 + K.x1) / 2, side = K.id === 'largo' ? [K.x1 + 120, (K.z0 + K.z1) / 2] : [lx, K.z1 + 40]; x.fillText(K.name.toUpperCase(), X(side[0]), Z(side[1])); }
      x.font = `bold ${Math.max(10, 34 * S)}px sans-serif`; x.globalAlpha = 0.55; x.fillText('FLORIDA BAY', X(-1900), Z(2700)); x.fillText('ATLANTIC OCEAN', X(-300), Z(3900)); x.globalAlpha = 1;
      x.textAlign = 'left';
    }
    rect(m.sand, '#c9b27a');
    rect({ x0: 1007, z0: -900, x1: 1030, z1: 900 }, '#2f6b3f');
    for (const b of m.blocks) rect({ x0: b.x0 - 3, z0: b.z0 - 3, x1: b.x1 + 3, z1: b.z1 + 3 }, b.park ? '#2f6b3f' : '#3a3e47');
    for (const b of m.buildings) rect(b, b.kind === 'tower' ? '#565d6b' : '#4a4f5a');
    for (const p of m.pois) rect(p.rect, '#5a5468');
    // MIA: grass airfield, aprons, taxiway, runways, terminal and hangars
    { const A = AIRPORT;
      rect({ x0: A.land.x0, z0: A.land.z0, x1: A.land.x1, z1: A.fenceZ }, '#2f5a33');
      rect({ x0: A.apron.x0, z0: A.taxiway.z1, x1: A.apron.x1, z1: A.fenceZ }, '#5d6068');
      rect(A.taxiway, '#4a4d55');
      for (const lx of A.links) rect({ x0: lx - 11, z0: A.runways[1].z - 29, x1: lx + 11, z1: A.taxiway.z1 }, '#4a4d55');
      for (const r of A.runways) rect({ x0: r.x0, z0: r.z - r.w / 2, x1: r.x1, z1: r.z + r.w / 2 }, '#9aa0aa');
      { const N = A.north; for (const lx of [-1640, -440]) rect({ x0: lx - 13, x1: lx + 13, z0: N.runway.z, z1: -1583 }, '#4a4d55'); rect(N.cargoApron, '#565961'); rect(N.apron, '#5d6068'); rect(N.twyS, '#4a4d55'); rect(N.twyN, '#4a4d55'); rect({ x0: N.runway.x0, x1: N.runway.x1, z0: N.runway.z - 25, z1: N.runway.z + 25 }, '#9aa0aa'); rect(N.concourse, '#7d8796'); rect(N.cargo, '#6f7884'); rect({ x0: N.tower[0] - 15, x1: N.tower[0] + 15, z0: N.tower[1] - 11, z1: N.tower[1] + 11 }, '#7d8796'); }
      rect(A.terminal, '#7d8796');
      for (const h of A.hangars) rect({ x0: h.x - h.w / 2, z0: h.z - h.d / 2, x1: h.x + h.w / 2, z1: h.z + h.d / 2 }, '#6f7884');
      x.strokeStyle = '#c9ced6'; x.lineWidth = Math.max(1, S * 1.5); x.setLineDash([4, 3]);
      x.beginPath(); x.moveTo(X(A.land.x0), Z(A.fenceZ)); x.lineTo(X(A.land.x1), Z(A.fenceZ)); x.lineTo(X(A.land.x1), Z(A.land.z0)); x.stroke(); x.setLineDash([]); }
    for (const r of m.roadRects) rect(r, r.road.w >= 18 ? '#c7ccd4' : '#8f96a1');
    for (const r of m.bridges) rect(r, '#d8dce2');
    // Metrorail line + stations
    const rp = railPath();
    x.strokeStyle = '#ff8a2a'; x.lineWidth = Math.max(2, 3 * S); x.setLineDash([6 * S + 2, 3 * S + 1]);
    x.beginPath(); rp.pts.forEach(([px, pz], i) => (i ? x.lineTo(X(px), Z(pz)) : x.moveTo(X(px), Z(pz)))); x.stroke(); x.setLineDash([]);
    x.fillStyle = '#ffffff';
    for (const st of rp.stations) { const p = rp.at(st.s); x.beginPath(); x.arc(X(p.x), Z(p.z), Math.max(2.5, 5 * S), 0, Math.PI * 2); x.fill(); }
    this.img = c;
    this.W = W; this.H = H;
  }

  // ------------------------------------------------------------ the place catalogue
  get places() {
    if (this._places) return this._places;
    const m = G.map, out = [];
    const add = (o) => {
      const sd = SUBS[o.sub] || SUBS.other;
      o.cat = sd[0]; o.ic = o.ic || sd[2]; o.col = o.col || sd[3] || CAT[o.cat].col;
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
      add({ key: p.id, sub, name: p.name, x: p.cx, z: p.cz, gx: p.doorX, gz: p.doorZ, ic: p.ic, poi: p });
    }
    for (const H of m.homes || []) {
      const sub = H.office ? 'offices' : H.eqx || H.tores ? 'towers' : 'apartments';
      add({ key: 'h:' + H.id, sub, name: H.name, x: H.cx, z: H.cz, gx: H.doorX, gz: H.doorZ, home: H, ic: H.office ? '💼' : H.eqx ? '🏛' : H.tores ? '🗼' : H.tier === 'high' ? '🏙' : '🏠', col: H.tier === 'high' || H.office ? '#b8913f' : '#8a6a48' });
      if (H.gym) add({ key: 'gym:' + H.id, sub: 'gyms', name: H.name + ' gym', x: H.cx, z: H.cz, gx: H.doorX, gz: H.doorZ, home: H, quiet: true });
      if (H.garage) add({ key: 'pg:' + H.id, sub: 'pgarage', name: H.name + ' garage', x: H.garageX, z: H.garageZ, home: H });
    }
    for (const B of m.bases || []) add({ key: B.id, sub: 'bases', name: B.name, x: B.x, z: B.z });
    for (const h of AIRPORT.hangars) add({ key: h.id, sub: 'hangars', name: 'MIA ' + h.name, x: h.x, z: h.z, gx: h.x, gz: h.z + h.d / 2 + 6 });
    { const t = AIRPORT.terminal; add({ key: 'mia', sub: 'airport', name: 'Miami International (MIA)', x: (t.x0 + t.x1) / 2, z: (t.z0 + t.z1) / 2, gx: (t.x0 + t.x1) / 2, gz: t.z1 + 14 }); }
    if (m.newPort) add({ key: 'cutler', sub: 'ports', name: m.newPort.name, x: m.newPort.gate[0] + 50, z: m.newPort.gate[1], gx: m.newPort.gate[0], gz: m.newPort.gate[1] });
    for (const p of m.backPlaces || []) add({ key: 'bk:' + p.name, sub: 'sights', name: p.name, x: p.x, z: p.z, gx: p.gx, gz: p.gz, ic: p.ic });
    add({ key: 'pom', sub: 'ports', name: 'Port of Miami', x: 420, z: 405, gx: 420, gz: 365 });
    for (const A of m.airfields || []) add({ key: 'af:' + A.id, sub: 'airfields', name: A.name, x: (A.x0 + A.x1) / 2, z: A.z, gx: (A.drive.x0 + A.drive.x1) / 2, gz: (A.drive.z0 + A.drive.z1) / 2 });
    if (G.sea) for (const sp of G.sea.shopsList()) add({ key: 'ks:' + sp.id, sub: 'keyshops', name: sp.name, x: sp.x, z: sp.z, gx: sp.door[0], gz: sp.door[1], ic: sp.ic });
    if (G.marina) for (const p of G.marina.pins()) add(p);
    if (G.estates && G.estates.pins) for (const p of G.estates.pins()) add(p);
    const rp = railPath();
    for (const st of rp.stations) { const p = rp.at(st.s), k = st.kiosk; add({ key: 'rail:' + st.name, sub: 'metro', name: stationName(st.name) + ' station', x: p.x, z: p.z, gx: k ? k.door.x : p.x, gz: k ? k.door.z : p.z }); } // directions go to the street lift
    if (G.sea) this._places = out; // (not cached until the Keys shops exist)
    return out;
  }
  // story pins + race pins (they move and change, so they're collected fresh)
  dynPlaces() {
    const out = [];
    if (G.story) for (const tp of G.story.pins) out.push({ key: 'st:' + tp.name, sub: 'st:' + tp.name, cat: 'story', name: tp.name, label: tp.label, x: tp.x, z: tp.z, gx: tp.x, gz: tp.z, letter: tp.letter, ic: tp.letter, col: tp.color, story: true });
    if (G.sea) for (const p of G.sea.pins()) out.push(Object.assign({ cat: 'keys', gx: p.x, gz: p.z }, p, { ic: p.ic || this.subInfo(p.sub).ic, col: p.col || this.subInfo(p.sub).col }));
    if (G.races) for (const pn of G.races.pins()) out.push({ key: 'race:' + pn.name, sub: 'races', cat: 'story', name: pn.name, x: pn.x, z: pn.z, gx: pn.x, gz: pn.z, ic: pn.icon || '🏁', col: '#111', race: pn });
    return out;
  }
  subInfo(sub) {
    if (sub && sub.startsWith('st:')) { const n = sub.slice(3), p = G.story && G.story.pins.find((q) => q.name === n); return { cat: 'story', name: n, ic: p ? p.letter : '★', col: p ? p.color : '#ffb400' }; }
    const s = SUBS[sub] || SUBS.other; return { cat: s[0], name: s[1], ic: s[2], col: s[3] || CAT[s[0]].col };
  }
  get filt() { const d = G.save.data; if (!d.mapf || !Array.isArray(d.mapf.hide) || !Array.isArray(d.mapf.only)) d.mapf = { hide: [], only: [] }; return d.mapf; }
  vis(p) { const f = this.filt; if (f.only.length) return f.only.includes(p.sub); return !f.hide.includes(p.cat) && !p.quiet; }
  mine(p) {
    if (p.sub === 'garage') return !!(G.places && p.poi === G.places.myGarage());
    if (p.home && G.homes && p.sub !== 'gyms') return G.homes.ownsIn(p.home);
    return false;
  }

  // ------------------------------------------------------------ routing
  setRoute(x, z, label, user = false) {
    if (G.races && G.races.active) { if (user) G.ui.toast('🏁 No GPS during a race: follow the arrows'); return; }
    const o = this.route;
    // chases re-aim the route every second or so: keep it (and your progress) when the target barely moved
    if (o && !user && !o.user && o.label === (label || 'Waypoint') && dist(o.x, o.z, x, z) < 4) return;
    this.route = { x, z, label: label || 'Waypoint', user, i: 0, s: 0, cool: 0, offT: 0, wrongT: 0, nav: null };
    this.recompute();
    if (user) G.ui.toast(`📍 Route set${label ? ': ' + label : ''}`);
    this._navKey = null;
    if (this.isOpen) this.renderCard();
  }
  clearRoute() { this.route = null; this.turnEl.style.display = 'none'; this._navKey = null; if (this.isOpen) this.renderCard(); }
  inside() { const P = G.player; return !!(P.interior || (G.homes && G.homes.at) || P.char.x > WORLD.maxX + 150 || P.char.x < WORLD.minX - 50); }
  modeNow() {
    const v = G.player.char.vehicle;
    if (!v) return 'foot';
    return v.kind === 'heli' || v.kind === 'plane' ? 'air' : 'car';
  }
  heading() {
    const v = G.player.char.vehicle;
    if (!v || this.inside()) return { hx: 0, hz: 0, moving: false, speed: 40 };
    const s = v.speed < -2 ? -1 : 1;
    return { hx: Math.sin(v.yaw) * s, hz: Math.cos(v.yaw) * s, moving: Math.abs(v.speed) > 2, speed: v.def && v.def.max ? v.def.max : 40 };
  }
  recompute() {
    const r = this.route;
    if (!r) return;
    const c = G.player.char, inside = this.inside(), o = inside ? this.lastOut : c;
    const mode = inside ? 'foot' : this.modeNow();
    r.nav = plan(G.map, o.x, o.z, r.x, r.z, { mode, ...this.heading() });
    r.mode = mode; r.i = 0; r.s = 0; r.offT = 0; r.wrongT = 0; r.cool = 1.5;
  }

  updateRoute(dt) {
    const c = G.player.char, inside = this.inside();
    if (!inside) { this.lastOut.x = c.x; this.lastOut.z = c.z; }
    const r = this.route;
    if (!r) return;
    const v = c.vehicle, mode = this.modeNow();
    if (!r.nav || (!inside && r.mode !== mode)) this.recompute();
    if (inside) { this.banner(r, null); return; }
    const d = dist(c.x, c.z, r.x, r.z);
    if (d < (mode === 'air' ? 30 : v ? 14 : 8)) {
      if (r.user) { G.ui.toast(`📍 You have arrived${r.label && r.label !== 'Waypoint' ? ': ' + r.label : ''}`); bus.emit('sound', 'ui'); this.clearRoute(); return; }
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
    r.offT = mode !== 'air' && !offLeg && pr.d > (v ? 18 : 16) ? r.offT + dt : 0;
    if (v && mode === 'car' && Math.abs(v.speed) > 5 && pr.i < N.pts.length - 1) {
      const a = N.pts[pr.i], b = N.pts[pr.i + 1], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, s = Math.sign(v.speed);
      const dot = (Math.sin(v.yaw) * s * (b.x - a.x) + Math.cos(v.yaw) * s * (b.z - a.z)) / l;
      r.wrongT = dot < -0.5 && l > 8 ? r.wrongT + dt : 0;
    } else r.wrongT = 0;
    if (r.cool <= 0 && (r.offT > (v ? 0.8 : 2) || r.wrongT > 1.6)) { this.recompute(); r.rerouteT = 1.4; }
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
  // the sat-nav card under the minimap
  banner(r, pr) {
    const el = this.turnEl;
    let kind, big, line, then = '';
    const rem = this.remaining(r);
    if (!pr) { kind = 'straight'; big = fmtDist(rem.m); line = 'Head outside to start the route'; }
    else if (r.rerouteT > 0) { kind = 'uturn'; big = 'Rerouting'; line = 'Finding you a better way…'; }
    else if (r.here) { kind = 'arrive'; big = 'Here'; line = `You're at ${r.label}`; }
    else if (r.mode === 'air') { kind = 'straight'; big = fmtDist(rem.m); line = `Fly straight to ${r.label}`; }
    else {
      const n = this.nextStep(r);
      kind = n.step.kind; line = stepText(n.step, r.label);
      big = n.d < 25 && n.step.kind !== 'arrive' ? 'Now' : fmtDist(n.d);
      if (n.then) then = `<div class="nv-then">Then <i>${arrowSvg(n.then.kind)}</i>${escapeHtml(n.then.kind === 'arrive' ? 'you arrive' : n.then.road || '')}</div>`;
    }
    const foot = `<div class="nv-foot"><span>${escapeHtml(r.label)}</span><span>${fmtDist(rem.m)} · ${fmtEta(rem.s)}</span></div>`;
    const key = kind + big + line + then + foot;
    if (key !== this._navKey) {
      this._navKey = key;
      el.className = G.missions.active && !r.user ? 'job' : '';
      el.innerHTML = `<div class="nv-main"><i class="nv-ic">${arrowSvg(kind)}</i><div class="nv-tx"><b>${escapeHtml(big)}</b><span>${escapeHtml(line)}</span></div></div>${then}${foot}`;
    }
    el.style.display = 'block';
  }

  // ------------------------------------------------------------ drawing
  update(dt) {
    // (re)size lazily: the HUD is hidden while the menu is up, so the first measurement can be 0
    const r = this.cv.clientWidth;
    if (r && Math.abs(Math.round(r * this.dpr) - this.cv.width) > 1) this.resize();
    this.updateRoute(dt);
    if (this.isOpen) this.hub.update(dt);
    if (this.isOpen && this.anim) this.stepAnim(dt);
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
    const addPt = (x, z, off) => { if (!cur || cur.off !== off) { const last = cur && cur.pts[cur.pts.length - 1]; cur = { off, pts: last ? [last] : [] }; segs.push(cur); } cur.pts.push(proj(x, z)); };
    addPt(o.x, o.z, !!(N.legs[i0] && N.legs[i0].off));
    for (let i = i0 + 1; i < N.pts.length; i++) addPt(N.pts[i].x, N.pts[i].z, !!(N.legs[i - 1] && N.legs[i - 1].off));
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    const job = G.missions.active && !r.user;
    for (const pass of [0, 1]) {
      for (const sg of segs) {
        if (sg.pts.length < 2) continue;
        ctx.beginPath(); sg.pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
        ctx.setLineDash(sg.off || N.mode === 'air' ? [lw * 1.4, lw * 1.1] : []);
        ctx.lineWidth = pass ? lw : lw + 3.5 * dpr; ctx.strokeStyle = pass ? (job ? '#ffcc33' : '#c34dff') : (job ? '#5a4100' : '#3a0d5c');
        ctx.stroke();
      }
    }
    ctx.setLineDash([]);
  }
  draw() {
    const ctx = this.ctx, w = this.cv.width, h = this.cv.height, dpr = this.dpr;
    const P = G.player, tour = G.guides && G.guides.at, c = tour ? { x: tour[0], z: tour[1], yaw: 0, vehicle: null } : P.char;
    if (!tour && (P.interior || (G.homes && G.homes.at))) {
      const label = P.interior ? (P.interior.name || '🅿️ Garage') : '🏙️ ' + G.homes.at.H.name;
      ctx.fillStyle = P.interior && G.homes && P.interior === G.homes.club ? '#12091f' : '#20242b'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#fff'; ctx.font = `${13 * dpr}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(label, w / 2, h / 2); return;
    }
    const sp = c.vehicle ? Math.abs(c.vehicle.speed) : 0;
    const range = 120 + sp * 4; // metres from centre to edge
    const sc = (h * 0.5) / range;  // px per metre
    const rot = P.camYaw - Math.PI;
    const cx = w / 2, cy = h * 0.58;
    const T = (x, z) => this.worldToMini(x, z, c.x, c.z, rot, sc, cx, cy);
    ctx.save();
    ctx.fillStyle = '#0d5f7a'; ctx.fillRect(0, 0, w, h);
    ctx.translate(cx, cy); ctx.rotate(rot); ctx.scale(sc / S, sc / S);
    ctx.drawImage(this.img, -(c.x - WORLD.minX) * S, -(c.z - WORLD.minZ) * S);
    if (G.police && G.police.stars && G.police.zone) { ctx.globalAlpha = G.police.flash ? 0.62 + Math.sin(G.t * 5) * 0.3 : 0.9; ctx.drawImage(precinctMask(G.police.zone), -(c.x - WORLD.minX) * S, -(c.z - WORLD.minZ) * S, this.W, this.H); ctx.globalAlpha = 1; }
    ctx.restore();
    const r = this.route;
    if (r && r.nav) {
      this.strokeRoute(ctx, T, 4 * dpr, dpr);
      const n = r.mode !== 'air' && this.nextStep(r);
      if (n && n.step.kind !== 'arrive') this.turnArrow(ctx, r.nav, n.step, T, rot, 6.5 * dpr, dpr);
    }
    // places: bigger the closer they are, bigger still when you've filtered for them
    const only = this.filt.only.length > 0;
    let nearest = null, nd = Infinity;
    for (const p of this.places) {
      if (!this.vis(p)) continue;
      const d = dist(p.x, p.z, c.x, c.z);
      if (only && d < nd) { nd = d; nearest = p; }
      if (d > range * 1.6) continue;
      const [x, y] = T(p.x, p.z);
      if (x < -10 || y < -10 || x > w + 10 || y > h + 10) continue;
      const k = clamp(1.3 - 0.75 * d / (range * 1.4), 0.6, 1.3) * (only ? 1.3 : 1);
      this.icon(ctx, x, y, p, 7 * dpr * k, dpr, only);
    }
    // filtering for something that isn't on screen: the nearest one waits on the edge
    if (nearest && nd > range * 0.9) { const [x, y] = T(nearest.x, nearest.z); const e = clampEdge(x, y, w, h, 11 * dpr); this.icon(ctx, e[0], e[1], nearest, 8 * dpr, dpr, true); }
    // races: the pin while it's announced, the next checkpoint (+ the one after) as dots during the race
    const RC = G.races;
    if (RC && (only ? this.filt.only.includes('races') : !this.filt.hide.includes('story'))) for (const pn of RC.pins()) { const [x, y] = T(pn.x, pn.z); const e = clampEdge(x, y, w, h, 10 * dpr); this.flag(ctx, e[0], e[1], 9 * dpr); }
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
      if (only ? !this.filt.only.includes('st:' + tp.name) : this.filt.hide.includes('story')) continue;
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
    const a = 7 * dpr;
    ctx.beginPath(); ctx.moveTo(0, a); ctx.lineTo(a * 0.7, -a * 0.7); ctx.lineTo(0, -a * 0.3); ctx.lineTo(-a * 0.7, -a * 0.7); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
    // north indicator
    const [nx, ny] = T(c.x, c.z - range * 0.8);
    ctx.fillStyle = '#fff'; ctx.font = `bold ${10 * dpr}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const nn = clampEdge(nx, ny, w, h, 9 * dpr);
    ctx.fillText('N', nn[0], nn[1]);
  }

  // a white arrow at a turn, pointing down the road you'll take
  turnArrow(ctx, N, st, proj, rot, s, dpr) {
    const i = N.pts.findIndex((p) => p.x === st.x && p.z === st.z);
    if (i < 0 || i >= N.pts.length - 1) return;
    const a = N.pts[i], b = N.pts[i + 1];
    const [x, y] = proj(a.x, a.z);
    ctx.save(); ctx.translate(x, y);
    ctx.rotate(rot + Math.atan2(b.z - a.z, b.x - a.x));
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#3a0d5c'; ctx.lineWidth = 2 * dpr;
    ctx.beginPath(); ctx.moveTo(s, 0); ctx.lineTo(-s * 0.6, s * 0.75); ctx.lineTo(-s * 0.2, 0); ctx.lineTo(-s * 0.6, -s * 0.75); ctx.closePath(); ctx.stroke(); ctx.fill();
    ctx.restore();
  }
  tee(ctx, x, y, r, dpr, letter = 'T', color = '#ff5fa2') {
    ctx.fillStyle = color; dot(ctx, x, y, r);
    ctx.lineWidth = 2 * dpr; ctx.strokeStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = `bold ${r * 1.33}px Georgia, serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(letter, x, y + 0.5);
  }
  // chequered race flag pin
  flag(ctx, x, y, r) {
    ctx.fillStyle = '#111'; dot(ctx, x, y, r);
    ctx.fillStyle = '#fff'; ctx.font = `bold ${r * 1.2}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('🏁', x, y + 0.5);
  }
  // r = radius in canvas pixels. Small ones are just coloured dots; owned places get a gold ring
  icon(ctx, x, y, p, r, dpr, ring) {
    ctx.fillStyle = p.col; dot(ctx, x, y, r);
    if (this.mine(p)) { ctx.lineWidth = 2.2 * dpr; ctx.strokeStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(x, y, r + 1.2 * dpr, 0, Math.PI * 2); ctx.stroke(); }
    else if (ring) { ctx.lineWidth = 1.6 * dpr; ctx.strokeStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke(); }
    if (r < 4.6 * dpr) return;
    ctx.fillStyle = '#fff';
    ctx.font = `bold ${r * (p.ic.length > 1 ? 1.2 : 1.35)}px sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(p.ic, x, y + 0.5);
  }
  label(ctx, text, x, y, dpr, size = 10.5) {
    ctx.font = `600 ${size * dpr}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 3 * dpr; ctx.strokeStyle = 'rgba(10,10,14,0.85)'; ctx.fillStyle = '#fff';
    ctx.strokeText(text, x, y); ctx.fillText(text, x, y);
  }

  // ------------------------------------------------------------ fullscreen map: panel, card, gestures
  bindFull() {
    const f = this.full;
    f.innerHTML = `<div class="hub-pane on" data-pane="map"><canvas></canvas>
      <aside class="mp-side"><div class="mp-head"><b>Places</b><button data-m="fold" aria-label="Hide filters">‹</button></div>
        <input class="mp-search" type="search" placeholder="Search places or streets" autocomplete="off" spellcheck="false"><div class="mp-list"></div></aside>
      <button class="mp-unfold" data-m="unfold">Places</button>
      <div class="mp-card"></div>
      <div class="mapbtns"><button class="zin" aria-label="Zoom in">＋</button><button class="zout" aria-label="Zoom out">－</button><button class="me" aria-label="Find me">◎</button></div></div>
      <section class="hub-pane" data-pane="online" aria-label="Online"></section><section class="hub-pane" data-pane="progress" aria-label="Progress"></section>
      <header class="hub-bar"><svg class="hub-mark" role="img" aria-label="Miami Theft"><use href="#mark"/></svg><nav class="hub-tabs" role="tablist">${['map', 'online', 'progress'].map((t) => `<button role="tab" data-tab="${t}">${ico(t)}<span>${t[0].toUpperCase() + t.slice(1)}</span></button>`).join('')}<i class="hub-ink"></i></nav><div class="hub-info"></div><button class="close" aria-label="Close">${ico('x')}</button></header>`;
    const cv = this.fcv = f.querySelector('canvas'); this.fctx = cv.getContext('2d');
    this.side = f.querySelector('.mp-side'); this.list = f.querySelector('.mp-list'); this.card = f.querySelector('.mp-card'); this.search = f.querySelector('.mp-search');
    this.hub = new Hub(this);
    this.sideOpen = innerWidth >= WIDE && innerHeight >= 500; // on a phone the map comes first
    f.classList.toggle('folded', !this.sideOpen);
    const btn = (sel, fn) => f.querySelector(sel).addEventListener('click', fn);
    btn('.close', () => this.closeFull());
    btn('.zin', () => this.zoomBy(1.5));
    btn('.zout', () => this.zoomBy(1 / 1.5));
    btn('.me', () => { const o = this.inside() ? this.lastOut : G.player.char; this.flyTo(o.x, o.z, Math.max(this.zoom, 3)); });
    f.addEventListener('click', (e) => { const b = e.target.closest('[data-m]'); if (b) this.onMapUi(b.dataset.m, b.dataset.v); });
    // the panel and card scroll with a finger; keep their touches away from the map and the game
    for (const el of [this.side, this.card]) {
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
    const pinchState = () => { const [a, b] = [...pts.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }; };
    cv.addEventListener('pointerdown', (e) => {
      try { cv.setPointerCapture(e.pointerId); } catch (er) { /* not every browser */ }
      const p = css(e); pts.set(e.pointerId, p); this.anim = null;
      if (pts.size === 1) drag = { x: p.x, y: p.y, sx: p.x, sy: p.y, t: performance.now(), moved: false };
      else if (pts.size === 2) { const s = pinchState(); pinch = { ...s, zoom: this.zoom, w: this.screenToWorld(s.mx, s.my) }; if (drag) drag.moved = true; }
      if (document.activeElement === this.search) this.search.blur();
      e.preventDefault();
    });
    cv.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId)) return;
      const p = css(e); pts.set(e.pointerId, p);
      if (pinch && pts.size >= 2) {
        const s = pinchState();
        this.zoom = clamp(pinch.zoom * s.d / pinch.d, 0.8, 14); this.layoutScale();
        this.vx = pinch.w.x - (s.mx - p.w / 2) / this.fs; this.vz = pinch.w.z - (s.my - p.h / 2) / this.fs;
        this.clampView(); this.drawFull();
      } else if (drag) {
        if (!drag.moved && Math.hypot(p.x - drag.sx, p.y - drag.sy) > (e.pointerType === 'mouse' ? 4 : 10)) drag.moved = true;
        if (drag.moved) { this.vx -= (p.x - drag.x) / this.fs; this.vz -= (p.y - drag.y) / this.fs; this.clampView(); this.drawFull(); }
        drag.x = p.x; drag.y = p.y;
      }
      e.preventDefault();
    });
    const up = (e) => {
      if (!pts.has(e.pointerId)) return;
      const p = css(e);
      pts.delete(e.pointerId);
      if (pinch) { if (pts.size < 2) pinch = null; if (pts.size === 1) { const q = [...pts.values()][0]; drag = { x: q.x, y: q.y, sx: q.x, sy: q.y, t: 0, moved: true }; } else drag = null; return; }
      if (drag && !drag.moved && e.type === 'pointerup' && performance.now() - drag.t < 700) this.tap(p.x, p.y, e.pointerType !== 'mouse');
      if (!pts.size) drag = null;
    };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', (e) => { const p = css(e); this.zoomBy(e.deltaY < 0 ? 1.18 : 1 / 1.18, p.x, p.y); e.preventDefault(); }, { passive: false });
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  baseScale() { return Math.min(innerWidth / (WORLD.maxX - WORLD.minX), innerHeight / (WORLD.maxZ - WORLD.minZ)); }
  layoutScale() { this.fs = this.baseScale() * this.zoom; } // css px per metre
  screenToWorld(sx, sy) { const r = this.fcv.getBoundingClientRect(); return { x: this.vx + (sx - r.width / 2) / this.fs, z: this.vz + (sy - r.height / 2) / this.fs }; }
  clampView() { this.vx = clamp(this.vx, WORLD.minX, WORLD.maxX); this.vz = clamp(this.vz, WORLD.minZ, WORLD.maxZ); }
  zoomBy(f, sx, sy) {
    const r = this.fcv.getBoundingClientRect();
    if (sx === undefined) { sx = r.width / 2 + this.viewPad(); sy = r.height / 2; }
    const w = this.screenToWorld(sx, sy);
    this.zoom = clamp(this.zoom * f, 0.8, 14); this.layoutScale();
    this.vx = w.x - (sx - r.width / 2) / this.fs; this.vz = w.z - (sy - r.height / 2) / this.fs;
    this.anim = null; this.clampView(); this.drawFull();
  }
  // half the difference between what the panel and the card cover: things get centred in what's left
  viewPad() {
    if (innerWidth < WIDE) return 0;
    const L = this.sideOpen ? this.side.offsetWidth + 12 : 0, R = this.card.offsetWidth ? this.card.offsetWidth + 12 : 0;
    return (L - R) / 2;
  }
  flyTo(x, z, zoom) {
    const k = clamp(zoom || this.zoom, 0.8, 14);
    this.anim = { t: 0, x0: this.vx, z0: this.vz, k0: this.zoom, x1: x - this.viewPad() / (this.baseScale() * k), z1: z, k1: k };
  }
  fitTo(pts) {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const p of pts) { x0 = Math.min(x0, p.x); z0 = Math.min(z0, p.z); x1 = Math.max(x1, p.x); z1 = Math.max(z1, p.z); }
    const wide = innerWidth >= WIDE;
    const usableW = innerWidth - (wide ? (this.sideOpen ? this.side.offsetWidth : 0) + this.card.offsetWidth + 80 : 60);
    const usableH = innerHeight - (wide ? 140 : innerHeight * 0.5);
    const k = Math.min(Math.max(100, usableW) / Math.max(120, x1 - x0), Math.max(100, usableH) / Math.max(120, z1 - z0)) / this.baseScale();
    this.flyTo((x0 + x1) / 2, (z0 + z1) / 2 + (wide ? 0 : innerHeight * 0.18 / (this.baseScale() * clamp(k, 0.8, 8))), clamp(k, 0.8, 8));
  }
  stepAnim(dt) {
    const a = this.anim;
    a.t = Math.min(1, a.t + dt / 0.5);
    const e = 1 - Math.pow(1 - a.t, 3);
    // zoom in log space so it doesn't lurch
    this.zoom = Math.exp(Math.log(a.k0) + (Math.log(a.k1) - Math.log(a.k0)) * e); this.layoutScale();
    this.vx = a.x0 + (a.x1 - a.x0) * e; this.vz = a.z0 + (a.z1 - a.z0) * e;
    this.drawFull();
    if (a.t >= 1) this.anim = null;
  }
  // a tap on the map: a place, a pin, the route's end, or drop a pin on the spot
  tap(sx, sy, finger) {
    let best = null, bd = Infinity;
    for (const h of this.hits) { const d = Math.hypot(h.x - sx, h.y - sy) - h.r; if (d < (finger ? 14 : 6) && d < bd) { bd = d; best = h; } }
    if (best) { this.select(best.p); return; }
    const w = this.screenToWorld(sx, sy);
    const sn = snap(G.map, w.x, w.z);
    const name = sn && sn.d < 40 ? sn.edge.road.name : G.map.districtAt(w.x, w.z);
    this.select({ key: 'pin', pin: true, name: 'Dropped pin', label: name, x: w.x, z: w.z, gx: w.x, gz: w.z, ic: '📍', col: '#ff3b30', cat: null });
  }
  select(p) {
    this.sel = p; p._t = 0;
    const o = this.inside() ? this.lastOut : G.player.char;
    const mode = this.inside() ? 'foot' : this.modeNow();
    this.selPlan = p.dest ? null : plan(G.map, o.x, o.z, p.gx, p.gz, { mode, ...this.heading() });
    this.renderCard();
    if (!p.pin) this.flyTo(p.x, p.z, Math.max(this.zoom, 3.2));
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
        if (i < 0) { const all = [...this.places, ...this.dynPlaces()].filter((p) => p.sub === v); if (all.length > 1) this.fitTo(all); else if (all.length) this.flyTo(all[0].x, all[0].z, Math.max(this.zoom, 3)); }
        break;
      }
      case 'reset': f.only = []; f.hide = []; G.save.dirty(); this.renderList(); this.drawFull(); break;
      case 'place': { const p = [...this.places, ...this.dynPlaces()].find((q) => q.key === v); if (p) { if (innerWidth < WIDE) this.onMapUi('fold'); this.select(p); } break; }
      case 'road': {
        const c = this.inside() ? this.lastOut : G.player.char;
        let best = null, bd = Infinity;
        for (const e of G.map.edges) {
          if (e.road.name !== v) continue;
          const A = G.map.nodes[e.a], t = clamp((c.x - A.x) * e.dx + (c.z - A.z) * e.dz, 0, e.len), x = A.x + e.dx * t, z = A.z + e.dz * t, d = Math.hypot(x - c.x, z - c.z);
          if (d < bd) { bd = d; best = { x, z }; }
        }
        if (best) { if (innerWidth < WIDE) this.onMapUi('fold'); this.select({ key: 'road:' + v, pin: true, name: v, label: 'Street · ' + G.map.districtAt(best.x, best.z), x: best.x, z: best.z, gx: best.x, gz: best.z, ic: '🛣', col: '#555c69', cat: null }); this.flyTo(best.x, best.z, Math.max(this.zoom, 3.2)); }
        break;
      }
      case 'x': this.sel = null; this.renderCard(); break;
      case 'go': {
        const p = this.sel; if (!p) break;
        this.setRoute(p.gx, p.gz, p.key === 'pin' ? p.label : p.name, true);
        this.sel = null; this.renderCard();
        if (this.route && this.route.nav) this.fitTo(this.route.nav.pts);
        break;
      }
      case 'drive': this.closeFull(); break;
      case 'end': this.clearRoute(); this.sel = null; this.renderCard(); this.drawFull(); break;
      case 'step': { const st = this.route && this.route.nav && this.route.nav.steps[+v]; if (st) this.flyTo(st.x, st.z, Math.max(this.zoom, 5)); break; }
    }
  }
  // the filter panel: categories you can switch off, types inside them to show only those (plus nearest-first lists)
  renderList() {
    if (!this.isOpen) return;
    const q = this.search.value.trim().toLowerCase(), f = this.filt;
    const c = this.inside() ? this.lastOut : G.player.char;
    const all = [...this.places, ...this.dynPlaces()];
    const row = (p) => `<button class="mp-row" data-m="place" data-v="${escapeHtml(p.key)}"><i style="background:${p.col}">${escapeHtml(p.ic)}</i><span><b>${escapeHtml(p.name)}</b><small>${escapeHtml(p.label || this.subInfo(p.sub).name)} · ${escapeHtml(G.map.districtAt(p.x, p.z))}</small></span><em>${fmtDist(dist(c.x, c.z, p.x, p.z))}</em></button>`;
    let html = '';
    if (q) {
      const hits = all.filter((p) => !p.quiet && (p.name.toLowerCase().includes(q) || this.subInfo(p.sub).name.toLowerCase().includes(q) || (CAT[p.cat] && CAT[p.cat].name.toLowerCase().includes(q))));
      hits.sort((a, b) => (b.name.toLowerCase().startsWith(q) - a.name.toLowerCase().startsWith(q)) || dist(c.x, c.z, a.x, a.z) - dist(c.x, c.z, b.x, b.z));
      const roads = [...new Set(G.map.edges.map((e) => e.road.name))].filter((n) => n && n.toLowerCase().includes(q)).slice(0, 4);
      html += roads.map((n) => `<button class="mp-row" data-m="road" data-v="${escapeHtml(n)}"><i style="background:#555c69">🛣</i><span><b>${escapeHtml(n)}</b><small>Street</small></span></button>`).join('');
      html += hits.slice(0, 14).map(row).join('');
      this.list.innerHTML = html || '<p class="mp-empty">Nothing by that name in Miami.</p>';
      return;
    }
    if (f.only.length || f.hide.length) html += `<button class="mp-reset" data-m="reset">${f.only.length ? `Only ${f.only.length === 1 ? escapeHtml(this.subInfo(f.only[0]).name) : f.only.length + ' types'} · ` : ''}Show everything</button>`;
    if (f.only.length) {
      const near = all.filter((p) => f.only.includes(p.sub)).sort((a, b) => dist(c.x, c.z, a.x, a.z) - dist(c.x, c.z, b.x, b.z)).slice(0, 8);
      if (near.length) html += `<div class="mp-near"><h4>Nearest</h4>${near.map(row).join('')}</div>`;
    }
    for (const C of CATS) {
      const subs = new Map();
      for (const p of all) if (p.cat === C.id) subs.set(p.sub, (subs.get(p.sub) || 0) + 1);
      if (!subs.size) continue;
      const off = f.hide.includes(C.id), open = this.openCats.has(C.id) || [...subs.keys()].some((s) => f.only.includes(s));
      const n = [...subs.values()].reduce((a, b) => a + b, 0);
      html += `<div class="mp-cat${open ? ' open' : ''}${off ? ' off' : ''}" style="--c:${C.col}">
        <div class="mp-crow"><button class="mp-cname" data-m="cat" data-v="${C.id}"><i>${C.ic}</i><span>${C.name}</span><small>${n}</small><u>›</u></button><button class="mp-eye" data-m="eye" data-v="${C.id}" aria-label="Show or hide ${C.name}">${off ? '◌' : '●'}</button></div>
        <div class="mp-subs">${[...subs.entries()].map(([s, k]) => { const si = this.subInfo(s); return `<button class="mp-chip${f.only.includes(s) ? ' on' : ''}" data-m="sub" data-v="${escapeHtml(s)}"><i style="background:${si.col}">${escapeHtml(si.ic)}</i>${escapeHtml(si.name)}<small>${k}</small></button>`; }).join('')}</div></div>`;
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
      const sub = p.cat ? `${p.label ? escapeHtml(p.label) + ' · ' : ''}${escapeHtml(this.subInfo(p.sub).name)} · ${escapeHtml(G.map.districtAt(p.x, p.z))}` : escapeHtml(p.label || '');
      const how = P ? `${fmtDist(P.len)} · ${fmtEta(P.secs)} ${P.mode === 'air' ? 'flying' : P.mode === 'foot' ? 'on foot' : 'by car'}` : '';
      const meta = [how, this.mine(p) ? '<em>Yours</em>' : '', p.race ? `starts in ${Math.max(0, Math.ceil(p.race.t))} s` : ''].filter(Boolean).join(' · ');
      el.innerHTML = `<div class="mp-ctop"><i style="background:${p.col}">${escapeHtml(p.ic)}</i><div><b>${escapeHtml(p.name)}</b><small>${sub}</small></div><button data-m="x" aria-label="Close">✕</button></div>
        ${meta ? `<div class="mp-cmeta">${meta}</div>` : ''}
        <div class="mp-cbtns">${isDest ? '<button class="end" data-m="end">End route</button>' : `<button class="go" data-m="go">${arrowSvg('straight')} Go</button>`}</div>`;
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
    el.innerHTML = `<div class="mp-eta"><div><b>${fmtEta(rem.s)}</b><span>${fmtDist(rem.m)}${left > 0 ? ` · ${left} turn${left > 1 ? 's' : ''} to go` : ' · straight there'}</span></div><button class="end" data-m="end">End</button></div>
      <div class="mp-to">${N.mode === 'air' ? '✈ Flying' : N.mode === 'foot' ? '🚶 Walking' : '🚗 Driving'} to <b>${escapeHtml(r.label)}</b></div>
      <div class="mp-steps">${steps}</div>
      <button class="mp-drive" data-m="drive">${N.mode === 'air' ? 'Fly' : N.mode === 'foot' ? 'Walk' : 'Drive'} ▶</button>`;
    el.className = 'mp-card dir' + (was ? ' still' : ''); el.style.display = '';
    const nl = el.querySelector('.mp-steps');
    if (was) nl.scrollTop = keep;
  }
  openFull(tab) {
    if (this.isOpen) { if (tab) this.hub.go(tab); return; }
    this.isOpen = true; G.uiOpen = true; G.input.unlock();
    clearTimeout(this._closeT);
    this.full.classList.remove('closing'); this.full.classList.add('open');
    const o = this.inside() ? this.lastOut : G.player.char;
    this.anim = null; this.sel = null; this.search.value = '';
    this.zoom = 2.4; this.vx = o.x; this.vz = o.z;
    this.resizeFull(); this.layoutScale();
    this.renderList(); this.renderCard();
    if (this.route && this.route.nav) { this.fitTo([o, ...this.route.nav.pts.slice(this.route.i)]); this.stepAnim(1); }
    else this.vx -= this.viewPad() / this.fs;
    this.drawFull();
    this.hub.opened(tab);
  }
  closeFull() {
    if (!this.isOpen) return;
    this.hub.closed();
    this.isOpen = false; G.uiOpen = !!(G.phone && G.phone.open);
    if (document.activeElement === this.search) this.search.blur();
    G.input.blockKeys = false;
    this.full.classList.add('closing');
    clearTimeout(this._closeT);
    this._closeT = setTimeout(() => { if (!this.isOpen) this.full.classList.remove('open', 'closing'); }, 200);
  }
  toggleFull() { if (this.isOpen) this.closeFull(); else this.openFull(); }
  resizeFull() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.fcv.width = innerWidth * dpr; this.fcv.height = innerHeight * dpr; this.fdpr = dpr;
  }
  drawFull() {
    if (!this.isOpen) return;
    if (this.fcv.width !== Math.round(innerWidth * this.fdpr)) this.resizeFull();
    this.layoutScale();
    const ctx = this.fctx, w = this.fcv.width, h = this.fcv.height, dpr = this.fdpr, m = G.map;
    const k = this.fs * dpr, zoom = this.zoom;
    ctx.fillStyle = '#0d5f7a'; ctx.fillRect(0, 0, w, h);
    const ox = w / 2 - (this.vx - WORLD.minX) * k, oy = h / 2 - (this.vz - WORLD.minZ) * k;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.img, ox, oy, this.W / S * k, this.H / S * k);
    const pz = G.police && (G.police.stars ? G.police.zone : G.police.record && G.police.record.until > G.t ? G.police.record.zone : null);
    if (pz) { ctx.globalAlpha = G.police.stars ? 1 : 0.5; ctx.drawImage(precinctMask(pz), ox, oy, this.W / S * k, this.H / S * k); ctx.globalAlpha = 1; }
    const P = (x, z) => [ox + (x - WORLD.minX) * k, oy + (z - WORLD.minZ) * k];
    const vx0 = this.vx - w / 2 / k, vx1 = this.vx + w / 2 / k, vz0 = this.vz - h / 2 / k, vz1 = this.vz + h / 2 / k;
    const inView = (r) => r.x1 > vx0 && r.x0 < vx1 && r.z1 > vz0 && r.z0 < vz1;
    const rr = (r, col) => { ctx.fillStyle = col; ctx.fillRect(ox + (r.x0 - WORLD.minX) * k, oy + (r.z0 - WORLD.minZ) * k, (r.x1 - r.x0) * k, (r.z1 - r.z0) * k); };
    // zoomed in: crisp buildings and streets drawn over the (blurry when stretched) picture
    if (zoom >= 4.5) for (const b of m.buildings) if (inView(b)) rr(b, b.kind === 'tower' ? '#565d6b' : '#4a4f5a');
    if (zoom >= 2.6) { for (const r of m.roadRects) if (inView(r)) rr(r, r.road.w >= 18 ? '#c7ccd4' : '#8f96a1'); for (const r of m.bridges) if (inView(r)) rr(r, '#d8dce2'); }
    // labels never overlap: each one claims its box
    const boxes = [];
    const free = (x, y, hw, hh) => { for (const L of boxes) if (Math.abs(L[0] - x) < L[2] + hw && Math.abs(L[1] - y) < L[3] + hh) return false; boxes.push([x, y, hw, hh]); return true; };
    // street names
    if (zoom >= 3.4) {
      ctx.font = `600 ${10.5 * dpr}px sans-serif`;
      for (const r of m.roadRects) {
        if (!inView(r)) continue;
        const ns = r.road.dir === 'NS';
        const a = ns ? Math.max(r.z0, vz0) : Math.max(r.x0, vx0), b = ns ? Math.min(r.z1, vz1) : Math.min(r.x1, vx1);
        ctx.font = `600 ${10.5 * dpr}px sans-serif`;
        const tw = ctx.measureText(r.road.name).width;
        if ((b - a) * k < tw + 60 * dpr) continue;
        const mid = (a + b) / 2, [x, y] = ns ? P(r.road.at, mid) : P(mid, r.road.at);
        if (!free(x, y, ns ? 8 * dpr : tw / 2, ns ? tw / 2 : 8 * dpr)) continue;
        ctx.save(); ctx.translate(x, y); if (ns) ctx.rotate(-Math.PI / 2);
        this.label(ctx, r.road.name, 0, 0, dpr); ctx.restore();
      }
    }
    // districts (they fade as you zoom in)
    const da = clamp(1 - (zoom - 3) / 2.5, 0, 1);
    if (da > 0) {
      ctx.font = `800 ${13 * dpr}px sans-serif`; ctx.fillStyle = `rgba(255,255,255,${0.55 * da})`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (const [n, x, z] of DISTRICTS) { const [a, b] = P(x, z); ctx.fillText(n, a, b); }
      ctx.fillStyle = `rgba(255,255,255,${0.9 * da})`; { const A = AIRPORT.terminal; const [a, b] = P((A.x0 + A.x1) / 2, A.z1 + 40); ctx.fillText('✈ MIA', a, b); }
    }
    // the route: casing + a little parade of dots marching towards the destination
    const r = this.route, c = G.player.char, o = this.inside() ? this.lastOut : c;
    if (r && r.nav) {
      this.strokeRoute(ctx, P, 5 * dpr, dpr);
      const N = r.nav;
      ctx.save(); ctx.lineWidth = 2.2 * dpr; ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.setLineDash([0.1, 16 * dpr]); ctx.lineDashOffset = -G.t * 40 * dpr; ctx.lineCap = 'round';
      ctx.beginPath(); { let p = P(o.x, o.z); ctx.moveTo(p[0], p[1]); for (let i = r.i + 1; i < N.pts.length; i++) { p = P(N.pts[i].x, N.pts[i].z); ctx.lineTo(p[0], p[1]); } } ctx.stroke(); ctx.restore();
      if (zoom >= 2 && N.mode !== 'air') { const n = this.nextStep(r); for (const st of N.steps) if (st.kind !== 'depart' && st.kind !== 'arrive' && st.at > r.s - 2 && (st === (n && n.step) || zoom >= 4)) this.turnArrow(ctx, N, st, P, 0, 8.5 * dpr, dpr); }
    }
    // places: dots when you're zoomed out, icons as you get closer, names closer still. Filtered ones are bigger
    this.hits = [];
    const only = this.filt.only.length > 0;
    const base = clamp(2.6 + zoom * 1.9, 4, 14) * (only ? 1.3 : 1);
    const glyph = zoom >= 1.6 || only, names = zoom >= 4.2 || only;
    const sel = this.sel, named = [];
    for (const p of this.places) {
      if (!this.vis(p) || p === sel) continue;
      const [x, y] = P(p.x, p.z);
      if (x < -20 || y < -20 || x > w + 20 || y > h + 20) continue;
      const rad = (glyph ? base : 3.4) * dpr;
      this.icon(ctx, x, y, p, rad, dpr, only);
      this.hits.push({ x: x / dpr, y: y / dpr, r: Math.max(rad / dpr, 6), p });
      if (names) named.push([p, x, y, rad]);
    }
    for (const [p, x, y, rad] of named) {
      ctx.font = `600 ${10.5 * dpr}px sans-serif`;
      const tw = ctx.measureText(p.name).width;
      if (free(x, y + rad + 8 * dpr, tw / 2 + 2 * dpr, 7 * dpr)) this.label(ctx, p.name, x, y + rad + 8 * dpr, dpr);
    }
    // races, story pins, other players
    for (const p of this.dynPlaces()) {
      if (!this.vis(p)) continue;
      const [x, y] = P(p.x, p.z), rad = 12 * dpr;
      if (p.race) { this.flag(ctx, x, y, rad); const t = Math.max(0, p.race.t); this.label(ctx, `${p.name} · ${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`, x, y - 22 * dpr, dpr, 11); }
      else { this.tee(ctx, x, y, rad, dpr, p.letter, p.col); this.label(ctx, `${p.name}: ${p.label}`, x, y - 22 * dpr, dpr, 11); }
      this.hits.push({ x: x / dpr, y: y / dpr, r: 14, p });
    }
    const RC = G.races;
    if (RC && RC.race && RC.state !== 'done') { const a = RC.race.cps[RC.race.player.cp]; if (a) { const [x, y] = P(a.x, a.z); ctx.fillStyle = '#ffd23f'; dot(ctx, x, y, 7 * dpr); } }
    const AR = G.airRaces && G.airRaces.race;
    if (AR && G.airRaces.state !== 'done') { const q = AR.course.rings[AR.player.k]; if (q) { const [x, y] = P(q.x, q.z); ctx.fillStyle = '#ffd23f'; dot(ctx, x, y, 7 * dpr); } }
    if (G.net) for (const rp of G.net.remoteList()) {
      const [x, y] = P(rp.char.x, rp.char.z);
      ctx.fillStyle = rp.gangColor || '#fff'; dot(ctx, x, y, 5 * dpr); this.label(ctx, rp.name, x, y - 12 * dpr, dpr, 10);
      this.hits.push({ x: x / dpr, y: y / dpr, r: 8, p: { key: 'pl:' + rp.name, pin: true, name: rp.name, label: 'Online player', x: rp.char.x, z: rp.char.z, gx: rp.char.x, gz: rp.char.z, ic: '👤', col: rp.gangColor || '#555', cat: null } });
    }
    // the route's end
    if (r) {
      const [x, y] = P(r.x, r.z), bob = Math.sin(G.t * 3) * 2 * dpr, job = G.missions.active && !r.user;
      this.pin(ctx, x, y + bob, dpr, job ? '#ffb400' : '#c34dff', '★');
      this.hits.push({ x: x / dpr, y: (y - 24 * dpr) / dpr, r: 14, p: { key: 'dest', pin: true, dest: true, name: r.label, label: 'Your destination', x: r.x, z: r.z, gx: r.x, gz: r.z, ic: '★', col: job ? '#ffb400' : '#c34dff', cat: null } });
    }
    // the picked place: a big pin that drops in
    if (sel) {
      const [x, y] = P(sel.x, sel.z);
      sel._t = Math.min(1, (sel._t || 0) + 0.12);
      const drop = (1 - easeOutBack(sel._t)) * -40 * dpr, big = sel.cat && !sel.pin;
      if (big) this.icon(ctx, x, y, sel, base * 1.5 * dpr, dpr, true);
      this.pin(ctx, x, y + drop - (big ? base * 1.5 * dpr : 0), dpr, sel.col, sel.ic);
      if (big) this.label(ctx, sel.name, x, y + base * 1.5 * dpr + 10 * dpr, dpr, 12);
    }
    // you
    const [px, py] = P(o.x, o.z);
    ctx.fillStyle = 'rgba(77,163,255,0.22)'; dot(ctx, px, py, (16 + Math.sin(G.t * 4) * 3) * dpr);
    ctx.save(); ctx.translate(px, py); ctx.rotate(-(c.vehicle ? c.vehicle.yaw : c.yaw));
    const a = 9 * dpr;
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#0a3d8a'; ctx.lineWidth = 2 * dpr;
    ctx.beginPath(); ctx.moveTo(0, a); ctx.lineTo(a * 0.7, -a * 0.7); ctx.lineTo(0, -a * 0.3); ctx.lineTo(-a * 0.7, -a * 0.7); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  pin(ctx, x, y, dpr, col, glyph) {
    const r = 11 * dpr, top = y - r * 2.2;
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(x, y, r * 0.55, r * 0.2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = col; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2 * dpr;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.bezierCurveTo(x - r * 0.4, top + r * 1.6, x - r, top + r * 0.9, x - r, top); ctx.arc(x, top, r, Math.PI, 0); ctx.bezierCurveTo(x + r, top + r * 0.9, x + r * 0.4, top + r * 1.6, x, y); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = `bold ${r * 1.1}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(glyph || '', x, top + 0.5);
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
