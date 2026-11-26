// Stylised Miami. Everything here is plain data (no three.js) so it can be reused anywhere.
// The layout is generated from a fixed seed: every player in a multiplayer session gets the same city.
import { Rng } from './game.js';

export const WORLD = { minX: -1760, maxX: 1180, minZ: -940, maxZ: 940 };
export const FUERA = { x0: -1740, z0: -600, x1: -1200, z1: 600 }; // the sketchy west side
// Reba's hideout: a warehouse on the Port of Miami docks
export const HIDEOUT = { x0: 452, z0: 326, x1: 478, z1: 350, door: [465, 350] }; // 26 x 24 m

// Apartment buildings. High-end towers get a bonus garage, most get a gym, some a rooftop bar / pool.
// size: S studio, M one-bed, L two-bed, XL penthouse (whole floor). floor: fraction of the tower height, or 'top'.
export const HOMES = [
  { id: 'icon', name: 'Icon Brickell', x: -60, z: 470, kind: 'tower', tier: 'high', minH: 120, gym: true, roof: 'pool', garage: true, color: 0xe8f1f6,
    units: [{ id: 'icon-14b', name: 'Unit 14B', size: 'M', floor: 0.3, price: 145000 }, { id: 'icon-28a', name: 'Unit 28A', size: 'L', floor: 0.6, price: 260000 }, { id: 'icon-ph', name: 'Sky Penthouse', size: 'XL', floor: 'top', price: 720000 }] },
  { id: 'palmera', name: 'Palmera Tower', x: -140, z: -60, kind: 'tower', tier: 'high', minH: 140, gym: true, roof: 'bar', garage: true, color: 0x2b3440,
    units: [{ id: 'palmera-21c', name: 'Unit 21C', size: 'L', floor: 0.45, price: 230000 }, { id: 'palmera-ph', name: 'The Crown Penthouse', size: 'XL', floor: 'top', price: 850000 }] },
  { id: 'bayfront', name: 'Bayfront Residences', x: 40, z: 230, kind: 'tower', tier: 'high', minH: 100, gym: true, roof: 'pool', garage: true, color: 0xf4efe6,
    units: [{ id: 'bayfront-9a', name: 'Unit 9A', size: 'M', floor: 0.3, price: 120000 }, { id: 'bayfront-ph', name: 'Bay Penthouse', size: 'XL', floor: 'top', price: 560000 }] },
  { id: 'startower', name: 'Star Tower', x: -230, z: 210, kind: 'tower', tier: 'high', minH: 110, gym: true, roof: 'bar', garage: true, color: 0x9fb8c8,
    units: [{ id: 'star-17d', name: 'Unit 17D', size: 'L', floor: 0.5, price: 210000 }, { id: 'star-ph', name: 'Star Penthouse', size: 'XL', floor: 'top', price: 640000 }] },
  { id: 'faena', name: 'Faena Ocean House', x: 950, z: -640, kind: 'deco', tier: 'high', minH: 62, gym: true, roof: 'pool', garage: true, color: 0xfff3e4,
    units: [{ id: 'faena-6', name: 'Ocean Suite 6', size: 'L', floor: 0.45, price: 300000 }, { id: 'faena-ph', name: 'Faena Penthouse', size: 'XL', floor: 'top', price: 900000 }] },
  { id: 'brickellst', name: 'Brickell Studios', x: -200, z: 560, kind: 'tower', tier: 'mid', minH: 40,
    units: [{ id: 'bstudio-4', name: 'Studio 4F', size: 'S', floor: 0.3, price: 48000 }, { id: 'bstudio-9', name: 'Unit 9A', size: 'M', floor: 0.7, price: 85000 }] },
  { id: 'decosuites', name: 'Deco Suites', x: 850, z: 420, kind: 'deco', tier: 'mid', minH: 18,
    units: [{ id: 'deco-3', name: 'Suite 3', size: 'M', floor: 0.6, price: 95000 }] },
  { id: 'midlofts', name: 'Midtown Lofts', x: -520, z: -200, kind: 'block', tier: 'mid', minH: 20,
    units: [{ id: 'loft-2', name: 'Loft 2', size: 'M', floor: 0.5, price: 65000 }] },
  { id: 'havanawalk', name: 'Calle Ocho Walk-up', x: -820, z: 250, kind: 'house', tier: 'low', minH: 9,
    units: [{ id: 'walkup-2', name: 'Studio 2', size: 'S', floor: 0.55, price: 28000 }] },
];
export const UNIT_SIZE = { S: [11, 9], M: [15, 11], L: [21, 14], XL: null };
export const SIDEWALK = 3;

const LAND = [
  { name: 'mainland', x0: -1200, z0: -900, x1: 140, z1: 900 },
  { name: 'beach', x0: 660, z0: -900, x1: 1120, z1: 900 },
  { name: 'star', x0: 330, z0: 25, x1: 470, z1: 115 },
  { name: 'port', x0: 250, z0: 262, x1: 560, z1: 470 },
  { name: 'ven1', x0: 250, z0: -292, x1: 330, z1: -208 },
  { name: 'ven2', x0: 400, z0: -292, x1: 480, z1: -208 },
  { name: 'ven3', x0: 545, z0: -292, x1: 610, z1: -208 },
  { name: 'fuera', x0: -1740, z0: -600, x1: -1200, z1: 600 },
];
const SAND = { x0: 1030, z0: -900, x1: 1120, z1: 900 };

function buildRoads() {
  const R = [];
  const add = (dir, at, from, to, w, name) => R.push({ id: R.length, dir, at, from, to, w, name });
  // mainland grid
  const mx = [-1150, -1040, -930, -820, -710, -600, -490, -380, -270, -160, -50, 110];
  const mxNames = { '-490': 'I-95 Boulevard', '-160': 'Brickell Avenue', '110': 'Biscayne Boulevard', '-1150': 'Red Road', '-710': 'Le Jeune Road', '-380': 'Miami Avenue' };
  for (const x of mx) add('NS', x, -880, 880, (x === -490 ? 24 : x === -160 || x === 110 ? 20 : 14), mxNames[x] || ('NW ' + (Math.abs(x / 10 | 0)) + ' Ave'));
  for (let z = -880; z <= 880; z += 110) {
    const name = z === 0 ? 'Flagler Street' : z === -440 ? '36th Street' : z === 440 ? 'Calle Ocho' : z === -770 ? 'Wynwood Way' : (z < 0 ? 'NW ' : 'SW ') + Math.abs(z / 10 | 0) + ' St';
    add('EW', z, Math.abs(z) <= 550 ? -1700 : -1150, 110, (z === 0 || z === -440 || z === 440 ? 18 : 14), name);
  }
  // Miami Beach
  const bx = { 700: 'Alton Road', 800: 'Washington Avenue', 900: 'Collins Avenue', 1000: 'Ocean Drive' };
  for (const x of [700, 800, 900, 1000]) add('NS', x, -880, 880, x === 900 ? 18 : 14, bx[x]);
  for (let z = -880; z <= 880; z += 110) add('EW', z, 700, 1000, 14, (z < 0 ? 'North ' : 'South ') + Math.abs(z / 10 | 0) + ' St');
  // causeways over the bay
  add('EW', -700, 110, 700, 18, 'Julia Tuttle Causeway');
  add('EW', -250, 110, 700, 16, 'Venetian Causeway');
  add('EW', 150, 110, 700, 20, 'MacArthur Causeway');
  // port + star island
  add('EW', 365, 110, 540, 16, 'Port Boulevard');
  for (const x of [300, 420, 520]) add('NS', x, 285, 450, 14, 'Dock Road');
  add('EW', 445, 300, 520, 14, 'Container Row');
  add('NS', 400, 70, 150, 12, 'Star Island Drive');
  add('EW', 70, 345, 455, 12, 'Star Island Loop');
  // Fuera Streets: narrow, potholed avenues west of Red Road (appended last so nothing else moves)
  const fx = { '-1260': 'Calle Fuera', '-1370': 'Lowrider Lane', '-1480': 'Avenida Santo', '-1590': 'Cuervo Street', '-1700': 'Rail Yard Road' };
  for (const x of [-1260, -1370, -1480, -1590, -1700]) add('NS', x, -550, 550, x === -1480 ? 14 : 12, fx[x]);
  return R;
}

export function district(x, z) {
  if (x < -1200) return 'fuera';
  if (x > 650) return 'beach';
  if (x > 245 && z > 255 && z < 480) return 'port';
  if (x > 320 && x < 480 && z > 20 && z < 120) return 'star';
  if (x > 240) return 'island';
  if (x > -270 && z > -330 && z < 330) return 'downtown';
  if (x > -270 && z >= 330 && z < 660) return 'brickell';
  if (x > -270 && z >= 660) return 'grove';
  if (z < -330 && x > -710) return 'wynwood';
  if (z < 0 && x <= -710) return 'industrial';
  if (z < 0) return 'midtown';
  return 'havana';
}

export const DISTRICT_NAMES = {
  beach: 'Miami Beach', port: 'Port of Miami', star: 'Star Island', island: 'Venetian Islands', downtown: 'Downtown',
  brickell: 'Brickell', grove: 'Coconut Grove', wynwood: 'Wynwood', industrial: 'Allapattah Docks', midtown: 'Midtown', havana: 'Little Havana',
  fuera: 'Fuera Streets',
};

// points of interest: type, target position (snapped to a block edge facing a road), size W x D
const POI_DEFS = [
  { id: 'sunny1', type: 'shop', sub: 'sunny', name: 'Sunny Mart', x: -300, z: -600 },
  { id: 'sunny2', type: 'shop', sub: 'sunny', name: 'Sunny Mart', x: -700, z: 300 },
  { id: 'sunny3', type: 'shop', sub: 'sunny', name: 'Sunny Mart', x: 850, z: -200 },
  { id: 'sunny4', type: 'shop', sub: 'sunny', name: 'Sunny Mart', x: -200, z: 120 },
  { id: 'liquor1', type: 'shop', sub: 'liquor', name: 'Liquor Barn', x: -950, z: 600 },
  { id: 'liquor2', type: 'shop', sub: 'liquor', name: 'Liquor Barn', x: 760, z: 500 },
  { id: 'gas1', type: 'shop', sub: 'gas', name: 'Gas-N-Go', x: -900, z: -400 },
  { id: 'gas2', type: 'shop', sub: 'gas', name: 'Gas-N-Go', x: -150, z: 560 },
  { id: 'jewel', type: 'shop', sub: 'jewel', name: 'Bling Bling Jewelers', x: 950, z: 150 },
  { id: 'pharm1', type: 'shop', sub: 'pharm', name: 'MediQuick Pharmacy', x: -500, z: -150 },
  { id: 'pharm2', type: 'shop', sub: 'pharm', name: 'MediQuick Pharmacy', x: 850, z: -650 },
  { id: 'ammo1', type: 'shop', sub: 'ammo', name: 'AmmoStation', x: -1000, z: -100 },
  { id: 'ammo2', type: 'shop', sub: 'ammo', name: 'AmmoStation', x: -450, z: 750 },
  { id: 'bank1', type: 'bank', name: 'Biscayne National Bank', x: 0, z: -100, big: true },
  { id: 'bank2', type: 'bank', name: 'Ocean Trust Bank', x: 850, z: 300 },
  { id: 'bank3', type: 'bank', name: 'Havana Savings', x: -800, z: 450 },
  { id: 'dealer', type: 'dealer', name: 'Sunset Motors', x: -400, z: -450 },
  { id: 'bikes', type: 'bikeshop', name: 'Wheelie World', x: -650, z: 560 },
  { id: 'hospital', type: 'hospital', name: 'Palm Memorial Hospital', x: -620, z: -160 },
  { id: 'police1', type: 'police', name: 'Miami PD Central', x: -250, z: -420 },
  { id: 'police2', type: 'police', name: 'Miami Beach PD', x: 950, z: -420 },
  { id: 'spray1', type: 'spray', name: "Spray-N-Pray", x: -820, z: -620 },
  { id: 'spray2', type: 'spray', name: "Spray-N-Pray", x: 760, z: 180 },
  { id: 'club', type: 'landmark', sub: 'club', name: 'Club Neon', x: -150, z: -800 },
  { id: 'cafe', type: 'landmark', sub: 'cafe', name: 'Café Habana', x: -850, z: 150 },
  { id: 'hotel', type: 'landmark', sub: 'hotel', name: 'Hotel Flamingo', x: 960, z: -100 },
  { id: 'chop', type: 'landmark', sub: 'chop', name: "Rosa's Chop Shop", x: -1100, z: -620 },
  { id: 'casino', type: 'casino', name: 'The Flamingo Casino', x: 850, z: -500 },
  // ---- added later: placed after everything above, so the older city keeps its layout
  { id: 'patio', type: 'landmark', sub: 'patio', name: 'El Patio (San Fuerarara)', x: -1430, z: 40 },
  { id: 'fliquor', type: 'shop', sub: 'liquor', name: 'Fuera Liquors', x: -1320, z: 330 },
  { id: 'taco', type: 'landmark', sub: 'taco', name: 'Tacos El Santo', x: -1540, z: -280 },
  { id: 'hopcity', type: 'landmark', sub: 'hopcity', name: 'Hop City Customs', x: -1320, z: -420 },
  { id: 'reserve', type: 'bank', name: 'Gold Coast Federal Reserve', x: -110, z: 260, giant: true },
];
const GARAGE_SPOTS = [[-100, -210], [850, 0], [-600, -700], [-1000, -300], [-900, 400], [-400, 650], [0, 760], [760, -760], [900, 700], [-350, -300]];
const POI_SIZE = {
  shop: [16, 12], bank: [30, 24], dealer: [44, 34], bikeshop: [32, 24], hospital: [46, 34], police: [36, 26], spray: [16, 14],
  garage: [30, 36], casino: [52, 38], club: [26, 20], cafe: [14, 12], hotel: [30, 22], chop: [22, 18], gas: [18, 26], jewel: [16, 12], bigbank: [36, 26],
  patio: [34, 30], taco: [14, 12], hopcity: [26, 20], giantbank: [56, 44],
};

export function buildMap() {
  const rng = new Rng(20261125);
  const roads = buildRoads();
  // ------------------------------------------------ graph
  const nodes = [], nodeKey = new Map();
  const getNode = (x, z) => {
    const k = Math.round(x) + ',' + Math.round(z);
    let n = nodeKey.get(k);
    if (!n) { n = { id: nodes.length, x, z, edges: [] }; nodes.push(n); nodeKey.set(k, n); }
    return n;
  };
  const NS = roads.filter((r) => r.dir === 'NS'), EW = roads.filter((r) => r.dir === 'EW');
  const onRoad = new Map(); // road id -> nodes
  const addOn = (r, n) => { let a = onRoad.get(r.id); if (!a) onRoad.set(r.id, (a = [])); if (!a.includes(n)) a.push(n); };
  for (const a of NS) for (const b of EW) {
    if (a.at >= b.from - 0.1 && a.at <= b.to + 0.1 && b.at >= a.from - 0.1 && b.at <= a.to + 0.1) {
      const n = getNode(a.at, b.at); addOn(a, n); addOn(b, n);
    }
  }
  for (const r of roads) {
    const p0 = r.dir === 'NS' ? [r.at, r.from] : [r.from, r.at];
    const p1 = r.dir === 'NS' ? [r.at, r.to] : [r.to, r.at];
    addOn(r, getNode(p0[0], p0[1])); addOn(r, getNode(p1[0], p1[1]));
  }
  const edges = [];
  for (const r of roads) {
    const ns = onRoad.get(r.id);
    ns.sort((p, q) => (r.dir === 'NS' ? p.z - q.z : p.x - q.x));
    for (let i = 0; i < ns.length - 1; i++) {
      const A = ns[i], B = ns[i + 1];
      const len = Math.hypot(B.x - A.x, B.z - A.z);
      if (len < 1) continue;
      const e = { id: edges.length, a: A.id, b: B.id, road: r, w: r.w, len, dx: (B.x - A.x) / len, dz: (B.z - A.z) / len, lanes: r.w >= 18 ? 2 : 1 };
      edges.push(e); A.edges.push(e.id); B.edges.push(e.id);
    }
  }
  // node "size" = widest road through it (used to keep markings out of junctions)
  for (const n of nodes) n.size = Math.max(...n.edges.map((id) => edges[id].w)) / 2 + 1.5;
  // signalised crossroads (Ultra traffic lights): proper 3/4-way junctions of a N-S and an E-W road on land
  for (const n of nodes) {
    const es = n.edges.map((id) => edges[id]);
    const ns = es.filter((e) => e.road.dir === 'NS'), ew = es.filter((e) => e.road.dir === 'EW');
    if (es.length < 3 || !ns.length || !ew.length) continue;
    if (!LAND.some((r) => n.x > r.x0 + 5 && n.x < r.x1 - 5 && n.z > r.z0 + 5 && n.z < r.z1 - 5)) continue;
    n.signal = true;
    n.sigOff = ((n.id * 7919) % 220) / 10;
    n.wNS = Math.max(...ns.map((e) => e.w)); n.wEW = Math.max(...ew.map((e) => e.w));
    n.corners = [[1, 1], [-1, -1], [1, -1], [-1, 1]];
  }

  // ------------------------------------------------ land / water helpers
  const inRect = (r, x, z, m = 0) => x >= r.x0 - m && x <= r.x1 + m && z >= r.z0 - m && z <= r.z1 + m;
  const onLandRect = (x, z) => LAND.some((r) => inRect(r, x, z));
  // road rects for bridges + driving surface
  const roadRects = roads.map((r) => (r.dir === 'NS'
    ? { x0: r.at - r.w / 2, x1: r.at + r.w / 2, z0: r.from - r.w / 2, z1: r.to + r.w / 2, road: r }
    : { x0: r.from - r.w / 2, x1: r.to + r.w / 2, z0: r.at - r.w / 2, z1: r.at + r.w / 2, road: r }));
  // bridge segments = parts of roads over water
  const bridges = [];
  for (const rr of roadRects) {
    const r = rr.road;
    let start = null;
    const step = 2;
    for (let t = r.from; t <= r.to + step; t += step) {
      const x = r.dir === 'NS' ? r.at : Math.min(t, r.to), z = r.dir === 'NS' ? Math.min(t, r.to) : r.at;
      const wet = !onLandRect(x, z);
      if (wet && start === null) start = t - step;
      if ((!wet || t >= r.to) && start !== null) {
        const a = Math.max(start, r.from - r.w / 2), b = Math.min(t, r.to + r.w / 2);
        if (b - a > 3) bridges.push(r.dir === 'NS' ? { x0: r.at - r.w / 2, x1: r.at + r.w / 2, z0: a, z1: b, road: r } : { x0: a, x1: b, z0: r.at - r.w / 2, z1: r.at + r.w / 2, road: r });
        start = null;
      }
    }
  }

  // ------------------------------------------------ blocks
  const blocks = [];
  const linesFor = (land) => {
    const xs = [{ v: land.x0, w: 0 }], zs = [{ v: land.z0, w: 0 }];
    const spans = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0) > 0.5 * (b1 - b0);
    for (const r of NS) if (r.at > land.x0 && r.at < land.x1 && spans(r.from, r.to, land.z0, land.z1)) xs.push({ v: r.at, w: r.w, road: r });
    for (const r of EW) if (r.at > land.z0 && r.at < land.z1 && spans(r.from, r.to, land.x0, land.x1)) zs.push({ v: r.at, w: r.w, road: r });
    xs.push({ v: land.x1, w: 0 }); zs.push({ v: land.z1, w: 0 });
    xs.sort((a, b) => a.v - b.v); zs.sort((a, b) => a.v - b.v);
    return { xs, zs };
  };
  for (const land of [LAND[0], LAND[1], LAND.find((l) => l.name === 'fuera')]) {
    const { xs, zs } = linesFor(land);
    for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < zs.length - 1; j++) {
      const L = xs[i], Rr = xs[i + 1], T = zs[j], B = zs[j + 1];
      const inset = (l) => (l.w ? l.w / 2 + SIDEWALK : 5);
      let b = { x0: L.v + inset(L), x1: Rr.v - inset(Rr), z0: T.v + inset(T), z1: B.v - inset(B), roadW: !!L.w, roadE: !!Rr.w, roadN: !!T.w, roadS: !!B.w, land: land.name };
      // the beach island: keep the sand + Lummus Park free
      if (land.name === 'beach' && b.x0 > 1000) continue;
      if (land.name === 'mainland' && b.x0 >= 110) continue; // bayfront promenade
      if (b.x1 - b.x0 < 14 || b.z1 - b.z0 < 14) continue;
      // a road that doesn't bound this cell runs through it (causeway landings): leave it as street
      if (roadRects.some((rr) => rr.x0 < b.x1 + SIDEWALK && rr.x1 > b.x0 - SIDEWALK && rr.z0 < b.z1 + SIDEWALK && rr.z1 > b.z0 - SIDEWALK)) continue;
      b.cx = (b.x0 + b.x1) / 2; b.cz = (b.z0 + b.z1) / 2;
      b.district = district(b.cx, b.cz);
      b.reserved = [];
      blocks.push(b);
    }
  }

  // ------------------------------------------------ POIs
  const pois = [];
  const used = new Set();
  const placePoi = (def) => {
    const key = def.type === 'landmark' ? def.sub : def.type === 'shop' ? (def.sub === 'gas' ? 'gas' : def.sub === 'jewel' ? 'jewel' : 'shop') : def.giant ? 'giantbank' : def.big ? 'bigbank' : def.type;
    const [W, D] = POI_SIZE[key];
    let best = null, bestD = 1e18;
    for (const b of blocks) {
      if (used.has(b)) continue;
      const bw = b.x1 - b.x0, bd = b.z1 - b.z0;
      for (const side of ['S', 'N', 'E', 'W']) {
        const hasRoad = side === 'S' ? b.roadS : side === 'N' ? b.roadN : side === 'E' ? b.roadE : b.roadW;
        if (!hasRoad) continue;
        const along = side === 'S' || side === 'N' ? bw : bd, deep = side === 'S' || side === 'N' ? bd : bw;
        if (along < W + 2 || deep < D + 1) continue;
        // front centre
        let fx, fz;
        if (side === 'S') { fx = Math.min(Math.max(def.x, b.x0 + W / 2 + 1), b.x1 - W / 2 - 1); fz = b.z1; }
        else if (side === 'N') { fx = Math.min(Math.max(def.x, b.x0 + W / 2 + 1), b.x1 - W / 2 - 1); fz = b.z0; }
        else if (side === 'E') { fz = Math.min(Math.max(def.z, b.z0 + W / 2 + 1), b.z1 - W / 2 - 1); fx = b.x1; }
        else { fz = Math.min(Math.max(def.z, b.z0 + W / 2 + 1), b.z1 - W / 2 - 1); fx = b.x0; }
        const d = (fx - def.x) ** 2 + (fz - def.z) ** 2;
        if (d < bestD) { bestD = d; best = { b, side, fx, fz }; }
      }
    }
    if (!best) { console.warn('no spot for', def.id); return null; }
    const { b, side, fx, fz } = best;
    const yaw = { S: 0, E: Math.PI / 2, N: Math.PI, W: -Math.PI / 2 }[side];
    const fwdX = Math.sin(yaw), fwdZ = Math.cos(yaw);
    const cx = fx - fwdX * (D / 2 + 0.5), cz = fz - fwdZ * (D / 2 + 0.5);
    const rect = side === 'S' || side === 'N' ? { x0: cx - W / 2, x1: cx + W / 2, z0: cz - D / 2, z1: cz + D / 2 } : { x0: cx - D / 2, x1: cx + D / 2, z0: cz - W / 2, z1: cz + W / 2 };
    const poi = Object.assign({}, def, { key, W, D, cx, cz, yaw, side, rect, block: b,
      doorX: fx + fwdX * 1.5, doorZ: fz + fwdZ * 1.5 });
    b.reserved.push(rect);
    // big POIs take the whole block so nothing pokes into them
    if (W * D > 600 || key === 'shop' || key === 'jewel' || key === 'gas') used.add(b);
    pois.push(poi);
    return poi;
  };
  for (const d of POI_DEFS) placePoi(d);
  GARAGE_SPOTS.forEach(([x, z], i) => placePoi({ id: 'garage' + i, type: 'garage', name: 'Garage #' + (i + 1), index: i, x, z }));

  // ------------------------------------------------ lots + buildings
  const rngF = new Rng(4242); // Fuera Streets has its own dice so the rest of the city never changes
  const STYLE = {
    downtown: { nx: 2, nz: 2, gap: 6 }, brickell: { nx: 2, nz: 2, gap: 8 }, midtown: { nx: 2, nz: 2, gap: 5 },
    wynwood: { nx: 2, nz: 3, gap: 3 }, industrial: { nx: 2, nz: 2, gap: 6 }, havana: { nx: 3, nz: 3, gap: 4 },
    grove: { nx: 3, nz: 3, gap: 7 }, beach: { nx: 2, nz: 3, gap: 3 }, fuera: { nx: 3, nz: 3, gap: 4 },
  };
  const buildings = [];
  const parks = [];
  const overlaps = (a, b, m = 0) => a.x0 < b.x1 + m && a.x1 > b.x0 - m && a.z0 < b.z1 + m && a.z1 > b.z0 - m;
  for (const b of blocks) {
    const st = STYLE[b.district] || STYLE.midtown;
    if (b.land === 'fuera') { fueraBlock(rngF, b, st, buildings, parks, overlaps); continue; }
    const isPark = !b.reserved.length && (rng.chance(b.district === 'grove' ? 0.18 : b.district === 'downtown' ? 0.1 : 0.06) ||
      (b.district === 'downtown' && b.x1 > 90 && b.cz > -100 && b.cz < 150));
    if (isPark) { b.park = true; parks.push(b); continue; }
    const nx = st.nx, nz = st.nz;
    const lw = (b.x1 - b.x0) / nx, ld = (b.z1 - b.z0) / nz;
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const lot = { x0: b.x0 + i * lw, x1: b.x0 + (i + 1) * lw, z0: b.z0 + j * ld, z1: b.z0 + (j + 1) * ld };
      if (b.reserved.some((r) => overlaps(lot, r, 2))) continue;
      if (rng.chance(0.06)) continue; // empty lot / parking
      const g = st.gap / 2;
      const fp = { x0: lot.x0 + g, x1: lot.x1 - g, z0: lot.z0 + g, z1: lot.z1 - g };
      if (fp.x1 - fp.x0 < 6 || fp.z1 - fp.z0 < 6) continue;
      buildings.push(makeBuilding(rng, b.district, fp, b));
    }
  }
  // Venetian + Star island mansions, port containers
  for (const land of LAND.slice(2)) {
    if (land.name === 'port' || land.name === 'fuera') continue;
    const roadZ = land.name === 'star' ? 70 : -250;
    for (let x = land.x0 + 12; x < land.x1 - 12; x += 26) {
      for (const side of [-1, 1]) {
        const z = side < 0 ? (land.name === 'star' ? land.z0 + 12 : land.z0 + 13) : land.z1 - 13;
        if (Math.abs(z - roadZ) < 16) continue;
        const fp = { x0: x - 9, x1: x + 9, z0: z - 8, z1: z + 8 };
        if (land.name === 'star' && x > 385 && x < 415) continue;
        buildings.push(Object.assign(makeBuilding(rng, 'mansion', fp, null), { mansion: true }));
      }
    }
  }
  // apartment towers: claim real buildings near each target, make the fancy ones taller
  const homes = [];
  for (const H of HOMES) {
    let best = null, bd = 1e18;
    for (const b of buildings) {
      if (b.home || b.mansion) continue;
      const okKind = H.kind === b.kind || (H.kind === 'tower' && b.kind === 'block' && H.tier !== 'high');
      if (!okKind) continue;
      const w = b.x1 - b.x0, d = b.z1 - b.z0;
      if (H.tier === 'high' && (w < 26 || d < 26)) continue;
      if (w < 14 || d < 12) continue;
      const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
      const dd = (cx - H.x) ** 2 + (cz - H.z) ** 2;
      if (dd < bd) { bd = dd; best = b; }
    }
    if (!best) { console.warn('no building for', H.id); continue; }
    best.home = H;
    best.h = Math.max(best.h || 0, H.minH);
    if (H.tier === 'high') best.col = H.color;
    // the lobby faces the closest street
    const cx = (best.x0 + best.x1) / 2, cz = (best.z0 + best.z1) / 2;
    const sides = [['S', cx, best.z1, 0], ['N', cx, best.z0, Math.PI], ['E', best.x1, cz, Math.PI / 2], ['W', best.x0, cz, -Math.PI / 2]];
    let side = sides[0], sd = 1e18;
    for (const sdf of sides) {
      const f = [Math.sin(sdf[3]), Math.cos(sdf[3])];
      // distance from a point 6 m outside this face to the nearest road centreline
      const px = sdf[1] + f[0] * 6, pz = sdf[2] + f[1] * 6;
      let md = 1e18;
      for (const r of roadRects) { const dx = Math.max(r.x0 - px, 0, px - r.x1), dz = Math.max(r.z0 - pz, 0, pz - r.z1); md = Math.min(md, dx * dx + dz * dz); }
      if (md < sd) { sd = md; side = sdf; }
    }
    const yaw = side[3], fx = Math.sin(yaw), fz = Math.cos(yaw);
    const W = side[0] === 'S' || side[0] === 'N' ? best.x1 - best.x0 : best.z1 - best.z0;
    const D = side[0] === 'S' || side[0] === 'N' ? best.z1 - best.z0 : best.x1 - best.x0;
    const home = Object.assign({}, H, { b: best, yaw, W, D, cx, cz, doorX: side[1] + fx * 1.8, doorZ: side[2] + fz * 1.8, h: best.h });
    // the garage ramp sits at the right-hand end of the front
    if (H.garage) { const rx = Math.cos(yaw), rz = -Math.sin(yaw); home.garageX = side[1] + rx * (W / 2 - 5) + fx * 2.5; home.garageZ = side[2] + rz * (W / 2 - 5) + fz * 2.5; }
    best.home = home;
    homes.push(home);
  }

  // ramps for bike stunts + jumps
  const ramps = [
    { x: 1075, z: -300, yaw: 0, w: 5, len: 9, h: 2.4 }, { x: 1075, z: 250, yaw: Math.PI, w: 5, len: 9, h: 2.4 },
    { x: 1060, z: 600, yaw: 0, w: 6, len: 12, h: 3.5 }, { x: 405, z: 300, yaw: Math.PI / 2, w: 7, len: 14, h: 4 },
    { x: -560, z: -823, yaw: -Math.PI / 2, w: 5, len: 8, h: 2 }, { x: 1080, z: -720, yaw: Math.PI, w: 5, len: 10, h: 3 },
  ];

  const map = {
    roads, nodes, edges, blocks, buildings, pois, parks, bridges, ramps, land: LAND, sand: SAND, roadRects, homes,
    onLandRect, inRect,
  };
  // ------------------------------------------------ queries
  // x > 4500 is the "interior dimension" (garage interiors live out there)
  map.onLand = (x, z) => x > 4500 || onLandRect(x, z) || bridges.some((r) => inRect(r, x, z));
  map.rampAt = (x, z) => {
    for (const r of ramps) {
      const dx = x - r.x, dz = z - r.z;
      const c = Math.cos(r.yaw), s = Math.sin(r.yaw);
      const lx = dx * c - dz * s, lz = dx * s + dz * c;
      if (Math.abs(lx) < r.w / 2 && lz > -r.len / 2 && lz < r.len / 2) return { r, h: r.h * (lz + r.len / 2) / r.len };
    }
    return null;
  };
  map.groundY = (x, z) => {
    if (x > 4500) return 0;
    const rp = ramps.length ? map.rampAt(x, z) : null;
    if (rp) return rp.h;
    return map.onLand(x, z) ? 0 : -1.6;
  };
  map.nearestNode = (x, z) => {
    let best = null, bd = 1e18;
    for (const n of nodes) { const d = (n.x - x) ** 2 + (n.z - z) ** 2; if (d < bd) { bd = d; best = n; } }
    return best;
  };
  // nearest point on any road edge: {edge, t, x, z, d}
  map.nearestRoad = (x, z) => {
    let best = null, bd = 1e18;
    for (const e of edges) {
      const A = nodes[e.a];
      const t = Math.max(0, Math.min(e.len, (x - A.x) * e.dx + (z - A.z) * e.dz));
      const px = A.x + e.dx * t, pz = A.z + e.dz * t;
      const d = (px - x) ** 2 + (pz - z) ** 2;
      if (d < bd) { bd = d; best = { edge: e, t, x: px, z: pz, d: Math.sqrt(d) }; }
    }
    return best;
  };
  map.findPath = (fromNode, toNode, plain = false) => aStar(nodes, edges, fromNode, toNode, plain); // plain: shortest distance, no avenue preference
  map.districtAt = (x, z) => DISTRICT_NAMES[district(x, z)] || 'Miami';
  map.poi = (id) => pois.find((p) => p.id === id);
  return map;
}

// Fuera Streets: small run-down houses with fenced yards, a few corner stores, empty lots with burnt-out cars
function fueraBlock(rng, b, st, buildings, parks, overlaps) {
  if (!b.reserved.length && rng.chance(0.12)) { b.park = true; b.court = true; parks.push(b); return; } // basketball court / dirt lot
  const lw = (b.x1 - b.x0) / st.nx, ld = (b.z1 - b.z0) / st.nz;
  for (let i = 0; i < st.nx; i++) for (let j = 0; j < st.nz; j++) {
    const lot = { x0: b.x0 + i * lw, x1: b.x0 + (i + 1) * lw, z0: b.z0 + j * ld, z1: b.z0 + (j + 1) * ld };
    if (b.reserved.some((r) => overlaps(lot, r, 2))) continue;
    if (rng.chance(0.14)) { b.lots = b.lots || []; b.lots.push(lot); continue; } // empty lot
    const g = st.gap / 2;
    const fp = { x0: lot.x0 + g, x1: lot.x1 - g, z0: lot.z0 + g, z1: lot.z1 - g };
    if (fp.x1 - fp.x0 < 7 || fp.z1 - fp.z0 < 7) continue;
    const bd = makeBuilding(rng, 'fuera', fp, b);
    bd.lot = lot;
    buildings.push(bd);
  }
}

function makeBuilding(rng, d, fp, block) {
  const w = fp.x1 - fp.x0, dd = fp.z1 - fp.z0;
  const b = { x0: fp.x0, x1: fp.x1, z0: fp.z0, z1: fp.z1, style: d, seed: rng.next() };
  const P = (arr) => rng.pick(arr);
  switch (d) {
    case 'downtown': {
      const centre = Math.max(0, 1 - Math.hypot(b.x0 + w / 2 + 60, b.z0 + dd / 2) / 420);
      b.h = 30 + rng.range(10, 70) + centre * rng.range(40, 130);
      b.col = P([0x9fb8c8, 0x7fa6bd, 0xc9d6df, 0x6f8fa3, 0xb9c4cc, 0x8fb0b8, 0xdfe6ea]);
      b.kind = 'tower'; break;
    }
    case 'fuera': b.h = rng.chance(0.2) ? rng.range(8, 12) : rng.range(4.2, 6.5); b.col = P([0xd9a7a0, 0x9fc4b8, 0xe0c98f, 0xc9b6d9, 0xb8b0a0, 0xe8b48c, 0x8fb0c4, 0xcfc6b8]); b.kind = 'fuera'; break;
    case 'brickell': b.h = 25 + rng.range(10, 110); b.col = P([0xf4f1ea, 0xe7efe9, 0xdfe9f0, 0xf3e3d3, 0xcfe3e6]); b.kind = 'tower'; break;
    case 'midtown': b.h = rng.range(10, 38); b.col = P([0xd9c8b0, 0xc4b59c, 0xe2d6c3, 0xb7c4c9, 0xe8dcc8]); b.kind = 'block'; break;
    case 'wynwood': b.h = rng.range(6, 13); b.col = P([0xff4f8b, 0x2ec4b6, 0xffbf3c, 0x7b5cff, 0xff6b35, 0x23a6f0, 0x9be564, 0xf15bb5]); b.kind = 'mural'; break;
    case 'industrial': b.h = rng.range(7, 15); b.col = P([0xa9a9a0, 0x8d9aa3, 0xc2b8a3, 0x9aa38f, 0xb5a58d]); b.kind = 'warehouse'; break;
    case 'havana': b.h = rng.chance(0.25) ? rng.range(7, 12) : rng.range(4, 6.5); b.col = P([0xf6c6a8, 0xf9e2a6, 0xb8e0d2, 0xf4b6c2, 0xd8c3f0, 0xfff0c9, 0xa8d8ea]); b.kind = 'house'; break;
    case 'grove': b.h = rng.range(4, 7); b.col = P([0xfff5e1, 0xe9f5db, 0xf7e1d7, 0xdde5f0]); b.kind = 'house'; b.trees = true; break;
    case 'beach': {
      const north = (b.z0 + dd / 2) < -300;
      b.h = north && rng.chance(0.45) ? rng.range(28, 60) : rng.range(8, 22);
      b.col = P([0xffb3c7, 0xa8e6cf, 0xffd3b6, 0xd5c6ff, 0xfff3b0, 0x9ad9f5, 0xffc9de, 0xc2f0e0]);
      b.neon = P([0xff2fa0, 0x29f0ff, 0xb05cff, 0xffe14d, 0x3dff8b]);
      b.kind = 'deco'; break;
    }
    case 'mansion': b.h = rng.range(6, 10); b.col = P([0xffffff, 0xf6efe6, 0xfde8e8]); b.kind = 'mansion'; break;
    default: b.h = rng.range(8, 20); b.col = 0xcccccc; b.kind = 'block';
  }
  return b;
}

// --------------------------------------------------------------- A*
function aStar(nodes, edges, start, goal, plain) {
  if (!start || !goal) return null;
  if (start === goal) return [start.id];
  const N = nodes.length;
  const g = new Float64Array(N).fill(Infinity), f = new Float64Array(N).fill(Infinity);
  const came = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
  const open = [start.id];
  g[start.id] = 0; f[start.id] = Math.hypot(start.x - goal.x, start.z - goal.z);
  while (open.length) {
    let bi = 0;
    for (let i = 1; i < open.length; i++) if (f[open[i]] < f[open[bi]]) bi = i;
    const cur = open[bi];
    open[bi] = open[open.length - 1]; open.pop();
    if (cur === goal.id) {
      const path = [cur];
      let c = cur;
      while (came[c] >= 0) { c = came[c]; path.push(c); }
      return path.reverse();
    }
    closed[cur] = 1;
    for (const eid of nodes[cur].edges) {
      const e = edges[eid];
      const nb = e.a === cur ? e.b : e.a;
      if (closed[nb]) continue;
      // prefer wide roads a little (like a sat-nav would)
      const cost = g[cur] + e.len * (e.w >= 18 && !plain ? 0.85 : 1);
      if (cost < g[nb]) {
        if (g[nb] === Infinity) open.push(nb);
        came[nb] = cur; g[nb] = cost; f[nb] = cost + Math.hypot(nodes[nb].x - goal.x, nodes[nb].z - goal.z) * 0.85;
      }
    }
  }
  return null;
}

// local (building space, door at +z) -> world
export function poiToWorld(poi, lx, lz) {
  const c = Math.cos(poi.yaw), s = Math.sin(poi.yaw);
  return [poi.cx + lx * c + lz * s, poi.cz - lx * s + lz * c];
}
