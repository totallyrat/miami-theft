// Stylised Miami. Everything here is plain data (no three.js) so it can be reused anywhere.
// The layout is generated from a fixed seed: every player in a multiplayer session gets the same city.
import { shape, BEACH, LOW } from './shores.js';
import { ISLES as BAY_ISLES, isleAt, BAY_ROADS, RAISED, raisedAt, DECK, ESTATES, MARINAS, onPier } from './bay.js';
import { ROADS as AUR_ROADS, FERRY, onAurelia, aureliaY, nearAurelia, AUR, NAME as AUR_NAME, DOCKS as AUR_DOCKS, PLOTS as AUR_PLOTS } from './aurelia.js';
import { Rng } from './game.js';

export const WORLD = { minX: -2900, maxX: 1180, minZ: -2310, maxZ: 4800 }; // (south of z 2200: the Keys)
// Outside the city: the Everglades to the west and South Dade to the south. Grass, cypress, swamp ponds and two
// highways (the Tamiami Trail ends at a ROAD CLOSED barrier; the Dixie Highway runs on into the Keys), plus the two
// Underground Bases.
export const WILD = [
  { name: 'glades', x0: -2900, z0: -1720, x1: -1740, z1: 900 },
  { name: 'southdade', x0: -1740, z0: 900, x1: 140, z1: 2200 },
  { name: 'fuerasouth', x0: -1740, z0: 600, x1: -1200, z1: 900 },
  { name: 'fueranorth', x0: -1740, z0: -900, x1: -1200, z1: -600 },
];
export const HIGHWAYS = [
  { id: 'tamiami', name: 'Tamiami Trail', dir: 'EW', at: 0, from: -2760, to: -1700, w: 22, end: [-2760, 0] },
  { id: 'dixie', name: 'Dixie Highway', dir: 'NS', at: -490, from: 880, to: 2200, w: 22 }, // (on into the Keys: KEYS_ROADS)
];
export const BASE_R = 42; // half the side of a base's fenced compound
export const BASES = [
  // strip: the base's private airstrip; the taxiway runs from the lift (pad) through the west gate straight onto it
  { id: 'base1', name: 'Everglades Base', price: 1250000, x: -2480, z: -300, road: { dir: 'NS', at: -2480, from: -276, to: 0, w: 10, name: 'Glades Service Road' },
    strip: { x0: -2870, x1: -2524, z0: -313, z1: -287, pad: [-2480, -300], yaw: -Math.PI / 2 } },
  { id: 'base2', name: 'South Dade Base', price: 1650000, x: -880, z: 1720, road: { dir: 'EW', at: 1720, from: -856, to: -490, w: 10, name: 'Homestead Service Road' },
    strip: { x0: -1270, x1: -924, z0: 1707, z1: 1733, pad: [-880, 1720], yaw: -Math.PI / 2 } },
];
// The Hollow: Jeffery Equalix's Cold War bunker in the middle of the Everglades (Equalix Part 2, hollow.js). No road
// leads there: a clearing in the cypress with a helicopter pad that sinks into the ground and a lift beside it.
// pad / lift: offsets from the centre and the half-size of their square shafts
export const HOLLOW = { x: -2265, z: 520, r: 34, pad: [-6, 0, 8.3], lift: [11.5, 0, 4.6] };
// Voss Dynamics' Site 9 in South Dade: a fenced compound east of the Dixie Highway with a bunker under it, where
// LUMEN's servers live (The AI Takedown, aitakedown.js). A gravel track leaves the highway at z = VOSS.z.
export const VOSS = { x: -300, z: 1560, x0: -352, x1: -248, z0: 1516, z1: 1604, door: [-302.2, 1551], track: { x0: -479, x1: -352, z0: 1555, z1: 1565 } };
// Cutler Point Port: a private deep-water port on the South Dade coast (Estates → Offices → Port), nothing to do
// with the Port of Miami. A covered berth between two piers holds a submarine you can't drive, but the crew can:
// it's the quiet way onto Cayo Negro and back (islandraid.js). Cutler Point Road leaves Dixie Highway at z = 1325.
export const PORT = {
  id: 'port-cutler', name: 'Cutler Point Port', price: 1200000, x0: 34, x1: 140, z0: 1264, z1: 1388,
  piers: [{ x0: 140, x1: 238, z0: 1306, z1: 1316 }, { x0: 140, x1: 238, z0: 1334, z1: 1344 }],
  sub: { x: 194, z: 1325 }, board: [176, 1313.5], office: { x: 108, z: 1284, door: [108, 1291.6] },
  road: { dir: 'EW', at: 1325, from: -490, to: 34, w: 10, name: 'Cutler Point Road' },
};
// Cayo Negro: Andresk's private island out in the bay, south-east of Cutler Point. Plain land rects like the city
// (flat, y = 0, so you can swim up to it and climb out anywhere). Built by island.js, raided in islandraid.js.
export const ISLAND = {
  name: 'Cayo Negro', x: 744, z: 1650,
  rects: [], // strips along z that follow the shore (filled in below)
  dock: { x0: 717, x1: 727, z0: 1470, z1: 1522 },
  house: { x0: 712, x1: 792, z0: 1676, z1: 1716, front: [752, 1674.6], back: [793.4, 1690] },
  towers: [[668, 1540], [816, 1764]],
  pad: [846, 1652], lz: [744, 1764], grotto: { x: 628, z: 1618, ledge: [648, 1618] },
  boatQuay: [557, 318], // the Port of Miami's east quay, where Andresk's supply boat loads
};
// its shoreline: at each z the west and east edge of the sand, smoothed in between. The land strips follow it closely.
const SHORE = [[1514, 712, 736], [1518, 700, 752], [1524, 686, 772], [1532, 672, 792], [1542, 660, 810], [1556, 650, 824], [1572, 642, 838], [1588, 637, 851], [1602, 639, 860], [1618, 641, 866], [1634, 639, 870], [1652, 634, 871], [1672, 634, 867], [1692, 638, 857], [1712, 644, 848], [1732, 649, 842], [1750, 655, 836], [1764, 663, 829], [1774, 674, 817], [1782, 692, 798], [1788, 716, 774], [1791, 735, 755]];
ISLAND.shore = (z) => {
  const n = SHORE.length; if (z <= SHORE[0][0]) return [SHORE[0][1], SHORE[0][2]]; if (z >= SHORE[n - 1][0]) return [SHORE[n - 1][1], SHORE[n - 1][2]];
  let i = 0; while (z > SHORE[i + 1][0]) i++;
  const a = SHORE[Math.max(0, i - 1)], b = SHORE[i], c = SHORE[i + 1], d = SHORE[Math.min(n - 1, i + 2)], h = c[0] - b[0], k = (z - b[0]) / h, k2 = k * k, k3 = k2 * k;
  return [1, 2].map((q) => { const m0 = (c[q] - a[q]) / (c[0] - a[0]) * h, m1 = (d[q] - b[q]) / (d[0] - b[0]) * h; return (2 * k3 - 3 * k2 + 1) * b[q] + (k3 - 2 * k2 + k) * m0 + (3 * k2 - 2 * k3) * c[q] + (k3 - k2) * m1; });
};
ISLAND.z0 = SHORE[0][0]; ISLAND.z1 = SHORE[SHORE.length - 1][0];
for (let z = ISLAND.z0; z < ISLAND.z1; z += 5) { const z1 = Math.min(ISLAND.z1, z + 5), [x0, x1] = ISLAND.shore((z + z1) / 2); ISLAND.rects.push({ x0, x1, z0: z, z1 }); }
// ---- The Keys: a chain of islands trailing off south-west of South Dade, Florida Bay on the north-west side, the
// reef and the open Atlantic to the south-east. Plain land rects (flat, y = 0). The Overseas Highway hops from key to
// key in axis-aligned legs; every stretch of it over water is a bridge (the Seven Mile Bridge is the long one).
// Towns, marinas, the tackle store and the dive shop are built by keys.js; fishing + diving live in sea.js.
export const KEYS = [
  // what has to stay dry (x0..z1), then the coast round it: how far it grows, how much it wanders, capes and coves
  // (mods), dredged canals (cuts). shores.js turns that into the shoreline.
  { id: 'largo', name: 'Key Largo', x0: -580, x1: -400, z0: 2290, z1: 3010, r: 70, seed: 3, amp: 9, mods: [{ x: -384, z: 2560, r: 46, d: -14 }, { x: -600, z: 2470, r: 60, d: 16 }, { x: -600, z: 2790, r: 40, d: -10 }, { x: -388, z: 2400, r: 60, d: 18 }],
    cuts: [2655, 2735, 2815].map((z) => ({ x0: -468, x1: -340, z0: z - 7, z1: z + 7 })) },
  { id: 'islamorada', name: 'Islamorada', x0: -1090, x1: -700, z0: 2900, z1: 3030, r: 60, seed: 7, amp: 8, mods: [{ x: -860, z: 3046, r: 44, d: -13 }, { x: -760, z: 3046, r: 50, d: 14 }, { x: -980, z: 2884, r: 50, d: 12 }, { x: -1010, z: 2884, r: 20, d: 0 }] },
  { id: 'longkey', name: 'Long Key', x0: -1080, x1: -940, z0: 3330, z1: 3480, r: 60, seed: 11, amp: 9, mods: [{ x: -925, z: 3400, r: 40, d: 18 }, { x: -1040, z: 3496, r: 34, d: -10 }] },
  { id: 'marathon', name: 'Marathon', x0: -1770, x1: -1230, z0: 3200, z1: 3500, r: 60, seed: 5, amp: 7, mods: [{ x: -1500, z: 3516, r: 42, d: -13 }, { x: -1300, z: 3516, r: 60, d: 16 }, { x: -1640, z: 3516, r: 50, d: 12 }] },
  { id: 'bahia', name: 'Bahia Honda', x0: -1800, x1: -1640, z0: 3880, z1: 4000, r: 60, seed: 13, amp: 8, grow: 24, mods: [{ x: -1720, z: 4030, r: 46, d: -14 }, { x: -1805, z: 4010, r: 40, d: 18 }, { x: -1640, z: 4010, r: 36, d: 20 }, { x: -1620, z: 3890, r: 36, d: 12 }] },
  { id: 'bigpine', name: 'Big Pine Key', x0: -2380, x1: -1900, z0: 3860, z1: 4080, r: 70, seed: 17, amp: 10, mods: [{ x: -2150, z: 3842, r: 60, d: 22 }, { x: -2060, z: 4098, r: 44, d: -12 }] },
  { id: 'sugarloaf', name: 'Sugarloaf Key', x0: -2380, x1: -2260, z0: 4180, z1: 4380, r: 55, seed: 19, amp: 8, mods: [{ x: -2242, z: 4260, r: 40, d: 16 }] },
  { id: 'keywest', name: 'Key West', x0: -2860, x1: -2480, z0: 4200, z1: 4704, r: 50, seed: 23, amp: 5, grow: 15, mods: [{ x: -2560, z: 4185, r: 40, d: -10 }, { x: -2875, z: 4560, r: 50, d: 6 }, { x: -2466, z: 4420, r: 60, d: 14 }] },
];
KEYS.forEach(shape);
// the Overseas Highway (continuing the Dixie Highway from the south coast) + Key West's two streets
export const KEYS_ROADS = [
  { name: 'Overseas Highway', w: 14, pts: [[-490, 2200], [-490, 2960], [-1010, 2960], [-1010, 3420], [-1720, 3420], [-1720, 3960], [-2320, 3960], [-2320, 4330], [-2840, 4330]] },
  { name: 'Duval Street', w: 10, town: true, pts: [[-2660, 4215], [-2660, 4250], [-2660, 4330], [-2660, 4390], [-2660, 4500]] },
  { name: 'Truman Avenue', w: 10, town: true, pts: [[-2845, 4450], [-2760, 4450], [-2660, 4450], [-2600, 4450], [-2495, 4450]] },
  { name: 'Whitehead Street', w: 10, town: true, pts: [[-2760, 4215], [-2760, 4250], [-2760, 4330], [-2760, 4390], [-2760, 4450], [-2760, 4505]] },
  { name: 'Caroline Street', w: 10, town: true, pts: [[-2845, 4250], [-2760, 4250], [-2660, 4250], [-2612, 4250]] },
  { name: 'Fleming Street', w: 10, town: true, pts: [[-2845, 4390], [-2760, 4390], [-2660, 4390], [-2600, 4390], [-2495, 4390]] },
  { name: 'Simonton Street', w: 10, town: true, pts: [[-2600, 4330], [-2600, 4390], [-2600, 4450]] },
  // Key Largo: the streets between the canals, the marina, and the bay side
  { name: 'Marina Road', w: 10, town: true, pts: [[-572, 2560], [-490, 2560], [-408, 2560]] },
  { name: 'Snook Lane', w: 10, town: true, pts: [[-490, 2695], [-412, 2695]] },
  { name: 'Tarpon Lane', w: 10, town: true, pts: [[-490, 2775], [-412, 2775]] },
  { name: 'Bonefish Lane', w: 10, town: true, pts: [[-572, 2855], [-490, 2855], [-412, 2855]] },
  // Marathon: down to the water
  { name: 'Sombrero Road', w: 10, town: true, pts: [[-1330, 3420], [-1330, 3492]] },
  { name: 'Boatyard Lane', w: 10, town: true, pts: [[-1600, 3420], [-1600, 3492]] },
  // Big Pine: a back road through the pines
  { name: 'Deer Run', w: 10, pts: [[-2140, 3872], [-2140, 3960], [-2140, 4068]] },
];
// The airfields (airfields.js): a runway along x with a taxiway, an apron, a tower and one huge hangar you can buy. side:
// which way the hangar lies from the runway (+1 = towards +z). hx: the hangar's middle. road: how you drive there.
export const HANGAR = { w: 68, d: 56, h: 15 };
export const AIRFIELDS = [
  { id: 'marathon', name: 'Marathon Airfield', short: 'Marathon', price: 1450000, x0: -1745, x1: -1255, z: 3232, w: 32, side: 1, hx: -1530, accent: 0x29a3d6, code: 'MTH' },
  { id: 'keywest', name: 'Key West International', short: 'Key West', price: 1950000, x0: -2845, x1: -2495, z: 4672, w: 32, side: -1, hx: -2600, accent: 0xff5fa2, code: 'EYW' },
  { id: 'redland', name: 'Redland Field', short: 'Redland', price: 950000, x0: -1660, x1: -1230, z: 2110, w: 32, side: -1, hx: -1400, accent: 0xe8542f, code: 'RDL', road: { dir: 'EW', at: 1934, from: -1440, to: -490, w: 12, name: 'Redland Road' } },
  { id: 'glades', name: 'Glades Airpark', short: 'Glades', price: 1150000, x0: -2790, x1: -2330, z: -1470, w: 32, side: 1, hx: -2470, accent: 0x3dbb6a, code: 'GLD', road: { dir: 'NS', at: -2400, from: -1294, to: 0, w: 12, name: 'Airpark Road' } },
];
for (const A of AIRFIELDS) {
  const s = A.side, z = (a, b) => ({ z0: Math.min(A.z + s * a, A.z + s * b), z1: Math.max(A.z + s * a, A.z + s * b) });
  A.taxi = { x0: A.x0 + 12, x1: A.x1 - 12, ...z(35, 49) };
  A.apron = { x0: A.hx - 78, x1: Math.min(A.hx + 104, A.x1 + 4), ...z(49, 92) };
  A.hangar = { x: A.hx, z: A.z + s * (92 + HANGAR.d / 2), w: HANGAR.w, d: HANGAR.d, yaw: s > 0 ? Math.PI : 0 }; // (its front looks at the runway)
  { const end = { marathon: 181, keywest: 217 }[A.id] || 182, q = z(140, end); A.drive = { x0: A.hx + 63, x1: A.hx + 77, ...q }; }                       // from its car park to the road
  A.lot = { x0: A.apron.x0 - 6, x1: A.apron.x1 + 6, ...z(-22, 92 + HANGAR.d + 10) };             // everything that belongs to it, runway aside
}
// the shops down there (doors face the highway)
export const KEYS_SHOPS = {
  tackle: { id: 'tackle', name: 'Reel Deal Tackle & Marine', x: -860, z: 2994, door: [-860, 2983], dock: [-860, 3060], key: 'islamorada' },
  dive: { id: 'dive', name: 'Doubloon Dive & Salvage', x: -2560, z: 4305, door: [-2560, 4316], dock: [-2560, 4180], key: 'keywest' },
};
// fishing spots you can buy at the tackle store (tier 1 flats .. 4 offshore); anywhere else only bites small stuff
export const FISH_SPOTS = [
  { id: 'bayflats', name: 'Biscayne Grass Flats', x: 300, z: 2050, r: 90, tier: 1, price: 5000 },
  { id: 'sound', name: 'Largo Sound Flats', x: -300, z: 2520, r: 80, tier: 1, price: 7500 },
  { id: 'mangrove', name: 'Florida Bay Mangroves', x: -900, z: 2640, r: 90, tier: 1, price: 9000 },
  { id: 'hump', name: 'Islamorada Hump', x: -840, z: 3260, r: 70, tier: 2, price: 22000 },
  { id: 'channel', name: 'Seven Mile Channel', x: -1560, z: 3700, r: 80, tier: 2, price: 30000 },
  { id: 'sombrero', name: 'Sombrero Reef', x: -1180, z: 3820, r: 80, tier: 3, price: 55000 },
  { id: 'sandkey', name: 'Sand Key Shoals', x: -2150, z: 4640, r: 80, tier: 3, price: 65000 },
  { id: 'stream', name: 'Gulf Stream Edge', x: -560, z: 4300, r: 110, tier: 4, price: 120000 },
];
// shipwrecks: the dive shop sells the tips that put them on your map (value = roughly what's down there, fresh)
export const WRECKS = [
  { id: 'belle', name: 'Biscayne Belle', what: '1926 smuggler\'s launch', x: 1010, z: -1960, tip: 1500, value: 11000 }, // (up north, past Isla Aurelia)
  { id: 'pelican', name: 'The Lucky Pelican', what: '1962 shrimp trawler', x: -250, z: 2800, tip: 3000, value: 14000 },
  { id: 'liberty', name: 'SS Coral Liberty', what: 'WWII Liberty ship', x: 120, z: 3050, tip: 10000, value: 48000 },
  { id: 'garza', name: 'La Garza Real', what: '1715 Spanish galleon', x: -700, z: 3460, tip: 18000, value: 85000 },
  { id: 'thornbury', name: 'HMS Thornbury', what: '1744 Royal Navy frigate', x: -1350, z: 3960, tip: 30000, value: 140000 },
  { id: 'benito', name: 'San Benito', what: '1622 treasure galleon', x: -2050, z: 4470, tip: 50000, value: 240000 },
  { id: 'marquesa', name: 'Marquesa Azul', what: '1733 fleet flagship', x: -380, z: 4420, tip: 85000, value: 420000 },
];
const KEYS_BRIDGES = [];
// wooden piers out over the water (walkable): the shops' docks + a marina in Key Largo and Marathon
export const KEYS_DOCKS = [
  { x0: -864, x1: -856, z0: 3026, z1: 3090 }, { x0: -900, x1: -820, z0: 3082, z1: 3090 },     // Reel Deal's dock (T)
  { x0: -2564, x1: -2556, z0: 4140, z1: 4206 }, { x0: -2600, x1: -2520, z0: 4140, z1: 4148 }, // Doubloon's pier (T)
  { x0: -404, x1: -340, z0: 2556, z1: 2564 }, { x0: -348, x1: -340, z0: 2520, z1: 2600 },     // Key Largo marina
  { x0: -1504, x1: -1496, z0: 3494, z1: 3560 }, { x0: -1540, x1: -1460, z0: 3552, z1: 3560 }, // Marathon marina
  { x0: -2760, x1: -2700, z0: 4166, z1: 4204, deck: 'sunset' },                                // the Sunset Pier (Key West)
  { x0: -2640, x1: -2636, z0: 4150, z1: 4206 }, { x0: -2676, x1: -2636, z0: 4164, z1: 4167 },  // the harbour walk
  { x0: -606, x1: -598, z0: 2560, z1: 2562.5 }, { x0: -650, x1: -590, z0: 2558, z1: 2564 }, { x0: -668, x1: -650, z0: 2550, z1: 2572 }, // the restaurant on stilts, Key Largo's bay side
  { x0: -1022, x1: -1019, z0: 2858, z1: 2896 }, { x0: -1034, x1: -1007, z0: 2850, z1: 2858 },  // the tiki bar's jetty, Islamorada
  { x0: -766, x1: -763, z0: 3050, z1: 3100 },                                                 // a fishing pier
  { x0: -1786, x1: -1783, z0: 4014, z1: 4058 },                                               // Bahia Honda's jetty
];
const ISLES = [...PORT.piers, ISLAND.dock];
// (one strip lookup instead of trying them all)
const onCayo = (x, z, m = 0) => { if (x < 600 - m || x > 900 + m || z < ISLAND.z0 - m || z > ISLAND.z1 + m) return false; const [a, b] = ISLAND.shore(z); return x >= a - m && x <= b + m; };

// Miami International Airport: landside (terminal drive, parking) south of the fence, airside (aprons, taxiway,
// runways, hangars) north of it. Entering airside is trespassing unless you own a hangar.
// Metrorail: elevated guideway from the airport down Le Jeune Road, along 36th Street, down Brickell Avenue
export const RAIL = {
  pts: [[-710, -992], [-710, -440], [-160, -440], [-160, 600]], y: 9, turn: 14,
  stations: [{ name: 'MIA AIRPORT', x: -710, z: -962 }, { name: 'ALLAPATTAH', x: -710, z: -605 }, { name: 'WYNWOOD', x: -325, z: -440 },
    { name: 'GOVT CENTER', x: -160, z: 55 }, { name: 'BRICKELL', x: -160, z: 495 }],
};

export const AIRPORT = {
  land: { x0: -1740, z0: -2270, x1: -320, z1: -900 },
  fenceZ: -1066,
  terminal: { x0: -905, x1: -515, z0: -1062, z1: -1000 },
  gates: [{ id: 'west', x: -930, z: -1066 }, { id: 'east', x: -490, z: -1066 }],
  apron: { x0: -1700, x1: -350, z0: -1200, z1: -1066 },
  taxiway: { x0: -1690, x1: -390, z0: -1240, z1: -1214 },
  runways: [{ name: '09/27', x0: -1680, x1: -380, z: -1300, w: 46 }, { name: '08/26', x0: -1600, x1: -450, z: -1560, w: 46 }],
  links: [-1640, -1000, -440],                   // N-S taxiways joining the runways
  // the north field (mia.js): the long third runway, two more taxiways, Concourse N with 26 gates, cargo, the new tower
  north: {
    runway: { name: '10/28', x0: -1650, x1: -430, z: -2110, w: 50 }, twyS: { x0: -1653, x1: -427, z0: -1663, z1: -1637 }, twyN: { x0: -1653, x1: -427, z0: -2043, z1: -2017 },
    apron: { x0: -1365, x1: -590, z0: -1995, z1: -1663 }, cargoApron: { x0: -1625, x1: -1365, z0: -1995, z1: -1663 }, concourse: { x0: -1300, x1: -640, z0: -1845, z1: -1805 },
    gates: 13, gate0: -1270, gateStep: 50, standN: -1870, standS: -1780, laneN: -1927, laneNin: -1967, laneS: -1723, laneSin: -1685, in: -610, out: -1345,
    cargo: { x0: -1605, x1: -1405, z0: -1850, z1: -1795, door: [-1470, -1794], stand: [-1500, -1745] }, tower: [-545, -1830], fire: [-505, -1745],
  },
  hangars: [
    { id: 'h1', name: 'Hangar 1 (small)', price: 150000, plane: 'cessna', x: -1640, z: -1105, w: 30, d: 26 },
    { id: 'h2', name: 'Hangar 2 (small)', price: 220000, plane: 'cessna', x: -1590, z: -1105, w: 30, d: 26 },
    { id: 'h3', name: 'Hangar 3 (medium)', price: 400000, plane: 'stunt', x: -1530, z: -1108, w: 38, d: 32 },
    { id: 'h4', name: 'Hangar 4 (large)', price: 750000, plane: 'jet', x: -1450, z: -1112, w: 50, d: 40 },
    { id: 'h5', name: 'Hangar 5 (jumbo)', price: 1500000, plane: 'airliner', x: -1355, z: -1115, w: 62, d: 46 },
  ],
};
// Whright Aviation (equalix.js): a private hangar on the MIA apron, built by airport.js, not for sale
export const WHANGAR = { id: 'whright', name: 'Whright Aviation', private: true, x: -1230, z: -1112, w: 46, d: 36 };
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
  // the tutorial's first home (tutorial.js): one tiny studio round the corner from the first shop you rob
  { id: 'mango', starter: true, name: 'Casa Mango', x: -262, z: 66, kind: 'block', tier: 'low', minH: 11,
    units: [{ id: 'mango-3', name: 'Studio 3', size: 'S', floor: 0.6, price: 1500 }] },
  // Equalix Tower (equalix.js): Jeffery Equalix's gold tower, the tallest in Miami. No units: his penthouse is on top
  { id: 'equalix', eqx: true, name: 'Equalix Tower', x: -22, z: 184, kind: 'tower', tier: 'high', minH: 262, color: 0xc9a043, units: [] },
  // Tores Tower (bunkerraid.js): Rian Tores's black tower on the bay. No units, no way in: his bunker is far underneath
  { id: 'tores', tores: true, name: 'Tores Tower', x: 100, z: -330, kind: 'tower', tier: 'high', minH: 214, color: 0x1a1d22, units: [] },
  // Tony Towah (tonytower.js): Tony's new pink tower downtown, the second tallest in the city. One small suite for sale;
  // Tony's office is on top and his hideout (End of the Road) is in the basement
  { id: 'towah', towah: true, name: 'Tony Towah', x: -127, z: 190, kind: 'tower', tier: 'high', minH: 240, color: 0xf7b6cc,
    units: [{ id: 'towah-suite', name: 'The Flamingo Suite', size: 'S', floor: 0.55, price: 175000 }] },
  // Offices (offices.js): the same office up top in all three. The tower decides where you are, the garage underneath
  // and the price. office: basic (1 floor, 5 cars) / mid (1 floor, 10) / lux (2 floors, 20). Helipad on every roof.
  { id: 'off-midtown', office: 'basic', name: 'Midtown Works', x: -438, z: -79, kind: 'tower', tier: 'high', minH: 64, roof: 'helipad', garage: true, color: 0xa7a29a, price: 950000, units: [] },
  { id: 'off-brickell', office: 'mid', name: 'Brickell Exchange', x: -300, z: 340, kind: 'tower', tier: 'high', minH: 118, roof: 'helipad', garage: true, color: 0x5f7f99, price: 1650000, units: [] },
  { id: 'off-crown', office: 'lux', name: 'Biscayne Crown', x: 40, z: -80, kind: 'tower', tier: 'high', minH: 176, roof: 'helipad', garage: true, color: 0x1b2430, price: 2850000, units: [] },
];
export const OFFICE_TIERS = {
  basic: { floors: 1, spots: 5, stars: '★', garage: '5-car garage, bare concrete', where: 'Midtown: right by I-95, a long way from the bay' },
  mid: { floors: 1, spots: 10, stars: '★★', garage: '10-car garage, polished', where: 'Brickell: the money district, five minutes from everything' },
  lux: { floors: 2, spots: 20, stars: '★★★', garage: '20-car garage on 2 floors: gold, marble, a turntable', where: 'Downtown on the bay: the ports, the causeways and the beach on your doorstep' },
};
export const UNIT_SIZE = { S: [11, 9], M: [15, 11], L: [21, 14], XL: null };
export const SIDEWALK = 3;

// floors above the ground (upstairs in the mansions, their stairs, decks): flat rects, or slopes from y0 to y1 along ax
export class Plats {
  constructor() { this.grid = new Map(); }
  add(r) { // { x0, z0, x1, z1, y } or { ..., ax: 'x' | 'z', y0, y1 } (y0 at the low coordinate)
    for (let i = Math.floor(r.x0 / 16); i <= Math.floor(r.x1 / 16); i++) for (let j = Math.floor(r.z0 / 16); j <= Math.floor(r.z1 / 16); j++) { const k = i * 100000 + j, a = this.grid.get(k); if (a) a.push(r); else this.grid.set(k, [r]); }
    return r;
  }
  at(x, z, top) { // the highest one no higher than `top`
    const a = this.grid.get(Math.floor(x / 16) * 100000 + Math.floor(z / 16)); let best = -Infinity;
    if (a) for (const r of a) {
      if (x < r.x0 || x > r.x1 || z < r.z0 || z > r.z1) continue;
      const h = r.ax ? r.y0 + (r.y1 - r.y0) * (r.ax === 'x' ? (x - r.x0) / (r.x1 - r.x0) : (z - r.z0) / (r.z1 - r.z0)) : r.y;
      if (h <= top && h > best) best = h;
    }
    return best;
  }
}

const LAND = [
  { name: 'mainland', x0: -1200, z0: -900, x1: 140, z1: 900 },
  { name: 'beach', x0: 660, z0: -900, x1: 1120, z1: 900 },
  { name: 'port', x0: 250, z0: 262, x1: 560, z1: 470 },
  { name: 'fuera', x0: -1740, z0: -600, x1: -1200, z1: 600 },
  { name: 'airport', x0: -1740, z0: -2270, x1: -320, z1: -900 },
];
// the bay islands as they used to be: the city still rolls its dice over these (so not one building moves), then
// throws the result away. The real ones are in bay.js.
const OLD_ISLES = [{ name: 'star', x0: 330, z0: 25, x1: 470, z1: 115 }, { name: 'ven1', x0: 250, z0: -292, x1: 330, z1: -208 }, { name: 'ven2', x0: 400, z0: -292, x1: 480, z1: -208 }, { name: 'ven3', x0: 545, z0: -292, x1: 610, z1: -208 }];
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
  // the airport (appended last): terminal drive, two gate roads
  add('NS', -710, -985, -880, 18, 'Le Jeune Road');
  add('NS', -490, -1060, -880, 16, 'Airport Expressway');
  add('EW', -985, -930, -490, 16, 'Central Terminal Drive');
  add('NS', -930, -1060, -985, 12, 'West Gate Road');
  return R;
}

export function district(x, z) {
  if (z > 2210) { const k = KEYS.find((r) => x > r.x0 - 160 && x < r.x1 + 160 && z > r.z0 - 160 && z < r.z1 + 160); return k ? 'k_' + k.id : 'keys'; }
  if (z > 1440 && x > 560) return 'cayo';
  if (z > 1240 && z < 1400 && x > 20 && x < 245) return 'cutler';
  if (x < -1745 || (x < -1200 && (z > 600 || (z < -600 && z > -900)))) return x < -1745 ? 'glades' : z > 0 ? 'southdade' : 'glades';
  if (z > 905) return 'southdade';
  if (z < -1125 && x > 340) return 'aurelia';
  if (z < -900) return 'airport';
  if (x < -1200) return 'fuera';
  if (x > 650) return 'beach';
  if (x > 245 && z > 255 && z < 480) return 'port';
  if (x > 270 && x < 530 && z > -95 && z < 135) return 'star';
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
  fuera: 'Fuera Streets', airport: 'Miami International Airport', glades: 'The Everglades', southdade: 'South Dade',
  cayo: 'Cayo Negro', cutler: 'Cutler Point', keys: 'The Keys', aurelia: AUR_NAME,
};
for (const k of KEYS) DISTRICT_NAMES['k_' + k.id] = k.name;

// points of interest: type, target position (snapped to a block edge facing a road), size W x D
const POI_DEFS = [
  { id: 'sunny1', type: 'shop', sub: 'sunny', name: 'Sunny Mart', x: -300, z: -600 },
  { id: 'sunny2', type: 'shop', sub: 'sunny', name: 'Sunny Mart', x: -700, z: 300 },
  { id: 'sunny3', type: 'shop', sub: 'sunny', name: 'Sunny Mart', x: 850, z: -200 },
  { id: 'sunny4', type: 'shop', sub: 'sunny', name: 'Sunny Mart', x: -200, z: 120 },
  { id: 'liquor1', type: 'shop', sub: 'liquor', name: 'Soda Barn', x: -950, z: 600 },
  { id: 'liquor2', type: 'shop', sub: 'liquor', name: 'Soda Barn', x: 760, z: 500 },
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
  { id: 'fliquor', type: 'shop', sub: 'liquor', name: 'Fuera Sodas', x: -1320, z: 330 },
  { id: 'taco', type: 'landmark', sub: 'taco', name: 'Tacos El Santo', x: -1540, z: -280 },
  { id: 'hopcity', type: 'landmark', sub: 'hopcity', name: 'Hop City Customs', x: -1320, z: -420 },
  { id: 'reserve', type: 'bank', name: 'Gold Coast Federal Reserve', x: -110, z: 260, giant: true },
];
const GARAGE_SPOTS = [[-100, -210], [850, 0], [-600, -700], [-1000, -300], [-900, 400], [-400, 650], [0, 760], [760, -760], [900, 700], [-350, -300]];
const POI_SIZE = {
  shop: [16, 12], bank: [30, 24], dealer: [44, 34], bikeshop: [32, 24], hospital: [46, 34], police: [36, 26], spray: [16, 14],
  garage: [30, 36], casino: [52, 38], club: [26, 20], cafe: [14, 12], hotel: [30, 22], chop: [22, 18], gas: [18, 26], jewel: [16, 12], bigbank: [36, 26],
  patio: [34, 30], taco: [14, 12], hopcity: [26, 20], giantbank: [56, 44], autoshop: [30, 22], smallbank: [20, 16], warehouse: [30, 24], govtower: [44, 44], nightclub: [30, 26],
};
// Corner stores, QuickBuck bank branches and the Warehouses (heist HQs): squeezed in between the existing
// buildings with soft reservations (the lot they land on is skipped, every other building stays put)
export const STORE_KINDS = {
  donut: 'Donut Daze', cell: 'CellFix', bodega: 'Bodega La Esquina', cigar: 'Calle Ocho Records', pawn: 'Pawn Kings', tees: 'Beach Bum Tees',
  surf: 'Wave Riders Surf', vape: 'Cloud 9 Comics', pizza: 'Slice Slice Baby', cafe2: 'Cafecito Express', sunny: 'Sunny Mart', liquor: 'Soda Barn', pharm: 'MediQuick Pharmacy', ammo: 'AmmoStation',
  suits: 'Moreno & Sons', denim: 'Bluebird Denim', sport: 'Full Court', boutique: 'Casa Coral', thrift: 'Second Wind',
};
// the clothing stores (clothes.js). The newer ones are placed after everything else, so nothing older moves for them
export const CLOTHES_SUBS = ['tees', 'surf', 'suits', 'denim', 'sport', 'boutique', 'thrift'];
const CLOTHES_STORES = [
  ['suits', -100, 330], ['suits', -150, -200], ['denim', -420, -560], ['denim', -720, 300], ['sport', -520, -200], ['sport', -950, 200], ['sport', 840, -200],
  ['boutique', 860, 480], ['boutique', -60, 620], ['thrift', -480, -820], ['thrift', -1100, 350], ['tees', -200, 640],
];
const MORE_STORES = [
  ['donut', -560, -420], ['cell', -250, -380], ['bodega', -620, 420], ['cigar', -880, 330], ['pawn', -1060, -240], ['tees', 880, -350],
  ['surf', 900, 600], ['vape', -330, -820], ['pizza', -980, 420], ['cafe2', -420, 180], ['sunny', -1150, 100], ['sunny', -80, 680],
  ['sunny', 820, 80], ['liquor', -300, 300], ['liquor', -700, -560], ['pharm', -860, 150], ['pharm', -200, -560], ['donut', 780, -100],
  ['cell', -640, 640], ['bodega', -1250, -150], ['pawn', -1380, 480], ['tees', 820, 300], ['vape', -500, 520], ['pizza', -950, -700],
  ['cafe2', -640, -330], ['bodega', -450, -700], ['ammo', -1200, -600], ['sunny', -1550, 300], ['cigar', -560, 300], ['surf', 700, 640],
  ['cell', -260, 760], ['donut', -780, -250],
];
// more jewelers (squeezed in like the corner stores), and every jeweler's layout: glass cases to smash, a staff
// storeroom at the back with the alarm panel, a back door off a cleared alley
const JEWELERS = [['Diamond District', -150, -400], ['Havana Gold', -760, -120], ['Ice Box Jewelry', -330, 470]];
export const JEWEL = {
  cases: [[-7.45, -0.7, -6.55, 0.9], [-7.45, 1.5, -6.55, 3.1], [6.55, -1.9, 7.45, -0.3], [6.55, 0.3, 7.45, 1.9], [6.55, 2.5, 7.45, 4.1],
    [-2.1, 0.6, -0.4, 1.4], [0.4, 0.6, 2.1, 1.4]],
  back: { lx: 5.4, w: 1.3 }, inner: { lx: 4.9, w: 1.2, lz: -3.5 }, room: { x0: 2.6, x1: 7.6, z0: -5.6, z1: -3.4 }, panel: { lx: 3.3, lz: -5.5, y: 1.45 },
};
const QB_BANKS = [[-380, -480], [-650, 230], [-420, 620], [900, -250], [-1000, -500], [-300, 50], [780, 400], [-850, 520], [-1300, -50], [-50, -600]];
export const WAREHOUSES = [
  { id: 'wh1', name: 'Wynwood Warehouse', price: 350000, x: -420, z: -650 },
  { id: 'wh2', name: 'Allapattah Depot', price: 250000, x: -880, z: -560 },
  { id: 'wh3', name: 'Overtown Freight', price: 450000, x: -560, z: -60 },
];
// the nightclubs (nightclubs.js): placed after everything else, so nothing older moves for them
export const NIGHTCLUBS = [
  { id: 'nc1', name: 'Paper Moon', price: 750000, x: -620, z: 330 },
  { id: 'nc2', name: 'Voltage', price: 950000, x: -430, z: -780 },
  { id: 'nc3', name: 'Halcyon', price: 1250000, x: -60, z: 60 },
  { id: 'nc4', name: 'Solstice', price: 1750000, x: 880, z: 240 },
];
// Mission places (Salazar's warehouse, La Brisa, the Equalix safe houses): real city buildings, claimed like the
// apartment towers and rebuilt by spots.js on the same footprint, so each one stands on its own lot with its door on
// its own street. They're claimed after everything else is generated and roll no dice, so nothing else moves.
export const SPOTS = [
  { id: 'barracuda', look: 'warehouse', name: 'Barracuda Imports', x: -760, z: -470, arch: ['warehouse'], min: 13, max: 40, H: 9.5 },
  { id: 'brisa', look: 'cafe', name: 'La Brisa', x: -240, z: -520, arch: ['shops'], min: 12, max: 24, H: 5.2 },
  { id: 'safe0', look: 'house', name: 'Little Havana safe house', x: -740, z: 440, arch: ['house', 'shops'], min: 9, max: 26, H: 6.6 },
  { id: 'safe1', look: 'loft', name: 'Wynwood loft', x: -300, z: -600, arch: ['loft', 'warehouse'], min: 10, max: 32, H: 12 },
  { id: 'safe2', look: 'boathouse', name: 'Coconut Grove boathouse', x: -50, z: 800, arch: ['house'], min: 9, max: 26, H: 4.8 },
  { id: 'safe3', look: 'garage', name: 'Allapattah garage', x: -900, z: -500, arch: ['warehouse', 'garage', 'shops'], min: 12, max: 32, H: 6.2 },
  { id: 'fbiev', look: 'evidence', name: 'Federal Evidence Storage', x: -1178, z: -799, arch: ['warehouse'], min: 18, max: 40, H: 9 }, // Equalix Part Two, chapter 12
];
// Auto Shops: placed with "soft" reservations so the city around them keeps its layout
const AUTOSHOPS = [
  { id: 'auto1', type: 'autoshop', name: 'Allapattah Performance', x: -1060, z: -360 },
  { id: 'auto2', type: 'autoshop', name: 'Calle Ocho Speed', x: -560, z: 520 },
  { id: 'auto3', type: 'autoshop', name: 'South Beach Tuning', x: 780, z: 620 },
];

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
      const e = { id: edges.length, a: A.id, b: B.id, road: r, w: r.w, len, dx: (B.x - A.x) / len, dz: (B.z - A.z) / len, lanes: r.w >= 18 ? 2 : 1, med: r.w >= 24 }; // med: a planted strip down the middle (roads.js)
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
  const onLandRect = (x, z) => { for (let i = 0; i < LAND.length; i++) if (inRect(LAND[i], x, z)) return true; return !!isleAt(x, z); };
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

  for (const br of RAISED) {
    const r = roads.find((q) => q.name === br.name); br.half = r.w / 2; br.road = r;
    for (const b of bridges) if (b.road === r) b.raised = br;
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
    const key = def.type === 'landmark' ? def.sub : def.type === 'shop' ? (def.sub === 'gas' ? 'gas' : def.sub === 'jewel' ? 'jewel' : 'shop') : def.giant ? 'giantbank' : def.big ? 'bigbank' : def.small ? 'smallbank' : def.type;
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
        if (d >= bestD) continue;
        if (def.avoid) { // newer squeezed-in POIs: keep clear of everything already reserved in that block
          const yw = { S: 0, E: Math.PI / 2, N: Math.PI, W: -Math.PI / 2 }[side], ccx = fx - Math.sin(yw) * (D / 2 + 0.5), ccz = fz - Math.cos(yw) * (D / 2 + 0.5);
          const rc = side === 'S' || side === 'N' ? { x0: ccx - W / 2, x1: ccx + W / 2, z0: ccz - D / 2, z1: ccz + D / 2 } : { x0: ccx - D / 2, x1: ccx + D / 2, z0: ccz - W / 2, z1: ccz + W / 2 };
          if (b.reserved.some((r) => rc.x0 < r.x1 + 3 && rc.x1 > r.x0 - 3 && rc.z0 < r.z1 + 3 && rc.z1 > r.z0 - 3)) continue;
          if (pois.some((q) => q.type === 'casino' && Math.hypot(q.cx - ccx, q.cz - ccz) < 60)) continue;
        }
        bestD = d; best = { b, side, fx, fz };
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
    b.reserved.push(def.soft ? Object.assign({ soft: true }, rect) : rect);
    // big POIs take the whole block so nothing pokes into them
    if (!def.soft && (W * D > 600 || key === 'shop' || key === 'jewel' || key === 'gas')) used.add(b);
    pois.push(poi);
    return poi;
  };
  for (const d of POI_DEFS) placePoi(d);
  GARAGE_SPOTS.forEach(([x, z], i) => placePoi({ id: 'garage' + i, type: 'garage', name: 'Garage #' + (i + 1), index: i, x, z }));
  for (const d of AUTOSHOPS) placePoi(Object.assign({ soft: true }, d));
  for (const w of WAREHOUSES) placePoi(Object.assign({ type: 'warehouse', soft: true, avoid: true }, w));
  MORE_STORES.forEach(([sub, x, z], i) => placePoi({ id: 'st' + i, type: 'shop', sub, name: STORE_KINDS[sub], x, z, soft: true, avoid: true }));
  QB_BANKS.forEach(([x, z], i) => placePoi({ id: 'qb' + i, type: 'bank', name: 'QuickBuck', small: true, ic: 'Q', x, z, soft: true, avoid: true }));
  placePoi({ id: 'govtower', type: 'govtower', name: 'Government Tower', ic: '🏛', x: -210, z: 55, soft: true, avoid: true });
  JEWELERS.forEach(([name, x, z], i) => placePoi({ id: 'jw' + i, type: 'shop', sub: 'jewel', name, x, z, soft: true, avoid: true }));
  CLOTHES_STORES.forEach(([sub, x, z], i) => placePoi({ id: 'cs' + i, type: 'shop', sub, name: STORE_KINDS[sub], x, z, soft: true, avoid: true }));
  for (const c of NIGHTCLUBS) placePoi(Object.assign({ type: 'nightclub', soft: true, avoid: true }, c));
  // the alley behind every jeweler (and a walkway down its right side) stays clear so the back door is reachable
  for (const p of pois) if (p.sub === 'jewel') {
    const box = (lx0, lz0, lx1, lz1) => { const [ax, az] = poiToWorld(p, lx0, lz0), [bx, bz] = poiToWorld(p, lx1, lz1); return { soft: true, x0: Math.min(ax, bx), x1: Math.max(ax, bx), z0: Math.min(az, bz), z1: Math.max(az, bz) }; };
    p.block.reserved.push(box(-p.W / 2 - 2, -p.D / 2 - 6, p.W / 2 + 5, -p.D / 2), box(p.W / 2, -p.D / 2 - 6, p.W / 2 + 5, p.D / 2));
  }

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
    const hard = b.reserved.filter((r) => !r.soft);
    const isPark = !hard.length && (rng.chance(b.district === 'grove' ? 0.16 : b.district === 'downtown' ? 0.08 : 0.05) ||
      (b.district === 'downtown' && b.x1 > 90 && b.cz > -100 && b.cz < 150));
    if (isPark) { b.park = true; parks.push(b); continue; }
    // every block is cut into lots of different widths (sometimes one lot = the whole block)
    const L = LOTS[b.district] || LOTS.midtown;
    const lots = (L.mega && !hard.length && rng.chance(L.mega)) ? [{ x0: b.x0, x1: b.x1, z0: b.z0, z1: b.z1, mega: true }] : splitLots(rng, { x0: b.x0, x1: b.x1, z0: b.z0, z1: b.z1 }, L.min, L.max);
    b.plazas = [];
    for (const lot of lots) {
      if (hard.some((r) => overlaps(lot, r, 2))) continue;
      const soft = b.reserved.some((r) => r.soft && overlaps(lot, r, 2)); // still rolls the dice so nothing else moves
      if (rng.chance(L.plaza)) { if (!soft) b.plazas.push(lot); continue; } // plaza / pocket park / parking lot
      const g = st.gap / 2 + rng.range(0, L.setback);
      const fp = { x0: lot.x0 + g, x1: lot.x1 - g, z0: lot.z0 + g, z1: lot.z1 - g };
      if (fp.x1 - fp.x0 < 6 || fp.z1 - fp.z0 < 6) continue;
      const bd = makeBuilding(rng, b.district, fp, b, lot);
      if (soft) continue;
      // which sides face a street (storefronts, murals, signs)
      bd.bk = [b.x0, b.z0, b.x1, b.z1];
      bd.front = { S: b.roadS && lot.z1 >= b.z1 - 0.5, N: b.roadN && lot.z0 <= b.z0 + 0.5, E: b.roadE && lot.x1 >= b.x1 - 0.5, W: b.roadW && lot.x0 <= b.x0 + 0.5 };
      buildings.push(bd);
    }
  }
  // Venetian + Star island mansions, port containers
  for (const land of OLD_ISLES) {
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

  // Tony Towah is the next tallest building in the city: just under whatever the tallest one is
  { const tw = homes.find((h) => h.towah);
    if (tw) { let top = 0; for (const b of buildings) if (b !== tw.b && (b.h || 0) > top) top = b.h; tw.b.h = tw.h = Math.max(tw.minH, top - 14); } }

  const spans = makeSpans(rng, buildings, roads);

  // the mission places (see SPOTS): the closest building with a street front, preferably of a fitting type. Never one
  // billboards.js could put a roof board on (that would reshuffle every billboard in town).
  const spots = {};
  for (const S of SPOTS) {
    let best = null, bs = 1e18;
    for (const b of buildings) {
      if (b.home || b.mansion || b.span || b.spot || !b.front || !b.arch) continue;
      if (!['S', 'N', 'E', 'W'].some((k) => b.front[k])) continue;
      const w = b.x1 - b.x0, d = b.z1 - b.z0;
      if (Math.min(w, d) < S.min || Math.max(w, d) > S.max) continue;
      if (['midrise', 'shops', 'loft'].includes(b.arch) && Math.min(w, d) >= 13 && b.h >= 7.5) continue;
      const sc = Math.hypot((b.x0 + b.x1) / 2 - S.x, (b.z0 + b.z1) / 2 - S.z) + (S.arch.includes(b.arch) ? 0 : 35);
      if (sc < bs) { bs = sc; best = b; }
    }
    if (!best) { console.warn('no building for', S.id); continue; }
    const b = best, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
    // the door goes on the street side closest to a road
    let side = null, sd = 1e18;
    for (const [k, yw] of [['S', 0], ['N', Math.PI], ['E', Math.PI / 2], ['W', -Math.PI / 2]]) {
      if (!b.front[k]) continue;
      const half = k === 'S' || k === 'N' ? (b.z1 - b.z0) / 2 : (b.x1 - b.x0) / 2;
      const px = cx + Math.sin(yw) * (half + 6), pz = cz + Math.cos(yw) * (half + 6);
      let md = 1e18;
      for (const r of roadRects) { const dx = Math.max(r.x0 - px, 0, px - r.x1), dz = Math.max(r.z0 - pz, 0, pz - r.z1); md = Math.min(md, dx * dx + dz * dz); }
      if (md < sd) { sd = md; side = [k, yw]; }
    }
    const yaw = side[1], ns = side[0] === 'S' || side[0] === 'N';
    const W = ns ? b.x1 - b.x0 : b.z1 - b.z0, D = ns ? b.z1 - b.z0 : b.x1 - b.x0;
    const doorLx = S.look === 'warehouse' ? W / 2 - 3 : S.look === 'garage' ? W / 2 - 2.2 : S.look === 'boathouse' ? W / 2 - 2.4 : 0;
    const fr = { cx, cz, yaw };
    const [dx, dz] = poiToWorld(fr, doorLx, D / 2), fx = Math.sin(yaw), fz = Math.cos(yaw);
    // how much sidewalk there is between the front wall and the road
    let walk = 2;
    for (let t = 0.5; t < 16; t += 0.25) { const qx = dx + fx * t, qz = dz + fz * t; if (roadRects.some((r) => qx >= r.x0 && qx <= r.x1 && qz >= r.z0 && qz <= r.z1)) { walk = t; break; } walk = t; }
    const spot = Object.assign({}, S, { b, side: side[0], yaw, cx, cz, W, D, doorLx, door: [dx, dz], out: [dx + fx * 1.8, dz + fz * 1.8], along: [Math.cos(yaw), -Math.sin(yaw)], walk });
    b.spot = spot; b.arch = 'spot'; b.h = S.H; b.mural = false;
    spots[S.id] = spot;
  }

  for (let i = buildings.length - 1; i >= 0; i--) if (buildings[i].mansion) buildings.splice(i, 1); // (estates.js builds the real ones)

  // ramps for bike stunts + jumps
  const ramps = [
    { x: 1075, z: -300, yaw: 0, w: 5, len: 9, h: 2.4 }, { x: 1075, z: 250, yaw: Math.PI, w: 5, len: 9, h: 2.4 },
    { x: 1060, z: 600, yaw: 0, w: 6, len: 12, h: 3.5 }, { x: 405, z: 300, yaw: Math.PI / 2, w: 7, len: 14, h: 4 },
    { x: -560, z: -823, yaw: -Math.PI / 2, w: 5, len: 8, h: 2 }, { x: 1080, z: -720, yaw: Math.PI, w: 5, len: 10, h: 3 },
  ];

  // ------------------------------------------------ the outskirts: appended after the city is generated, so nothing in it moves
  const addRoad = (r) => { const road = Object.assign({ id: roads.length }, r); roads.push(road); return road; };
  const link = (road, pts, highway = true) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const A = getNode(pts[i][0], pts[i][1]), B = getNode(pts[i + 1][0], pts[i + 1][1]);
      const len = Math.hypot(B.x - A.x, B.z - A.z);
      const e = { id: edges.length, a: A.id, b: B.id, road, w: road.w, len, dx: (B.x - A.x) / len, dz: (B.z - A.z) / len, lanes: road.w >= 18 ? 2 : 1, highway };
      edges.push(e); A.edges.push(e.id); B.edges.push(e.id);
      for (const n of [A, B]) n.size = Math.max(...n.edges.map((id) => edges[id].w)) / 2 + 1.5;
    }
    roadRects.push(road.dir === 'NS' ? { x0: road.at - road.w / 2, x1: road.at + road.w / 2, z0: road.from - road.w / 2, z1: road.to + road.w / 2, road } : { x0: road.from - road.w / 2, x1: road.to + road.w / 2, z0: road.at - road.w / 2, z1: road.at + road.w / 2, road });
  };
  // the bay islands' streets: one down each Venetian island across the causeway, the loop round Star Island
  for (const r of BAY_ROADS) {
    const road = addRoad({ dir: r.dir, at: r.at, from: r.from, to: r.to, w: r.w, name: r.name, isle: r.isle });
    if (r.cross !== undefined) { // it crosses the causeway: a junction in the middle of that stretch of road
      const e = edges.find((q) => q.road.dir === 'EW' && q.road.at === r.cross && Math.min(nodes[q.a].x, nodes[q.b].x) < r.at - 1 && Math.max(nodes[q.a].x, nodes[q.b].x) > r.at + 1), N = getNode(r.at, r.cross), B2 = nodes[e.b];
      const e2 = Object.assign({}, e, { id: edges.length, a: N.id, b: B2.id, len: Math.hypot(B2.x - N.x, B2.z - N.z) });
      e.b = N.id; e.len = Math.hypot(N.x - nodes[e.a].x, N.z - nodes[e.a].z);
      B2.edges[B2.edges.indexOf(e.id)] = e2.id; N.edges.push(e.id, e2.id); edges.push(e2);
    }
    link(road, r.dir === 'NS' ? (r.cross !== undefined ? [[r.at, r.from], [r.at, r.cross], [r.at, r.to]] : [[r.at, r.from], [r.at, r.to]]) : [[r.from, r.at], [r.to, r.at]], false);
  }
  for (const h of HIGHWAYS) {
    const road = addRoad(Object.assign({ highway: true }, h));
    const pts = [];
    for (let t = h.dir === 'EW' ? h.to : h.from; h.dir === 'EW' ? t >= h.from - 1 : t <= h.to + 1; t += h.dir === 'EW' ? -220 : 220) pts.push(h.dir === 'EW' ? [Math.max(t, h.from), h.at] : [h.at, Math.min(t, h.to)]);
    const last = h.dir === 'EW' ? [h.from, h.at] : [h.at, h.to];
    if (Math.hypot(pts[pts.length - 1][0] - last[0], pts[pts.length - 1][1] - last[1]) > 1) pts.push(last);
    // the base access roads join the highway at their own junction
    for (const b of [...BASES, ...AIRFIELDS.filter((q) => q.road)]) { const r = b.road, jx = r.dir === 'NS' ? r.at : r.to, jz = r.dir === 'NS' ? r.to : r.at; if ((h.dir === 'EW' && jz === h.at) || (h.dir === 'NS' && jx === h.at)) { pts.push([jx, jz]); } }
    if (h.id === 'dixie') { for (let i = pts.length - 1; i >= 0; i--) if (Math.abs(pts[i][1] - PORT.road.at) < 15) pts.splice(i, 1); pts.push([PORT.road.from, PORT.road.at]); } // Cutler Point Road
    pts.sort((a, b) => (h.dir === 'EW' ? b[0] - a[0] : a[1] - b[1]));
    link(road, pts.filter((p, i) => i === 0 || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > 1));
  }
  for (const b of BASES) {
    const r = addRoad(Object.assign({ highway: true, service: true }, b.road));
    link(r, r.dir === 'NS' ? [[r.at, r.from], [r.at, r.to]] : [[r.from, r.at], [r.to, r.at]]);
  }
  for (const A of AIRFIELDS) if (A.road) { const r = addRoad(Object.assign({ highway: true, country: true }, A.road)), L = r.to - r.from, n = Math.round(L / 240), pts = []; for (let k = 0; k <= n; k++) { const t = r.from + L * k / n; pts.push(r.dir === 'NS' ? [r.at, t] : [t, r.at]); } link(r, pts); }
  { const r = addRoad(Object.assign({ highway: true, service: true }, PORT.road)); link(r, [[r.from, r.at], [r.to, r.at]]); }
  // the Keys: the Overseas Highway + Key West's streets, nodes every ~220 m and wherever another Keys road meets the
  // leg; a bridge over every stretch that leaves the land
  {
    const onKey = (x, z) => KEYS.some((K) => K.has(x, z, BEACH + 2)) || WILD.some((r) => inRect(r, x, z)); // (a bridge reaches in over the beach)
    const all = KEYS_ROADS.flatMap((R) => R.pts);
    for (const R of KEYS_ROADS) for (let i = 0; i < R.pts.length - 1; i++) {
      const [ax, az] = R.pts[i], [bx, bz] = R.pts[i + 1], ns = ax === bx;
      const road = addRoad({ name: R.name, town: R.town, dir: ns ? 'NS' : 'EW', at: ns ? ax : az, from: ns ? Math.min(az, bz) : Math.min(ax, bx), to: ns ? Math.max(az, bz) : Math.max(ax, bx), w: R.w, highway: true, keys: true });
      const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 220)), ts = [];
      for (let k = 0; k <= n; k++) ts.push(k / n);
      for (const [px, pz] of all) {
        const t = ns ? (pz - az) / (bz - az) : (px - ax) / (bx - ax);
        if ((ns ? px === ax : pz === az) && t > 0.001 && t < 0.999) ts.push(t);
      }
      ts.sort((a, b) => a - b);
      link(road, ts.filter((t, k) => !k || t - ts[k - 1] > 0.004).map((t) => [ax + (bx - ax) * t, az + (bz - az) * t]));
      let start = null;
      for (let t = road.from; t <= road.to + 2; t += 2) {
        const tt = Math.min(t, road.to), wet = !onKey(ns ? road.at : tt, ns ? tt : road.at);
        if (wet && start === null) start = t - 2;
        if ((!wet || t >= road.to) && start !== null) {
          const a = Math.max(start, road.from - road.w / 2), b = Math.min(t, road.to + road.w / 2), h = road.w / 2;
          if (b - a > 3) { const br = ns ? { x0: road.at - h, x1: road.at + h, z0: a, z1: b, road } : { x0: a, x1: b, z0: road.at - h, z1: road.at + h, road }; bridges.push(br); KEYS_BRIDGES.push(br); }
          start = null;
        }
      }
    }
  }
  // Isla Aurelia: its own streets, joined to Miami Beach by the ferry only. The crossing is an edge as well, so the sat-nav
  // can send you to the landing; nobody drives along it (road.ferry)
  {
    const pts = { 'Harbour Way': [-1372, -1286, -1192], 'Aurelia Drive': [430, 584, 700, 800, 928, 1050], 'Club Drive': [430, 584, 700, 800, 928, 1050] };
    for (const r of AUR_ROADS) { const a = Math.min(r.from, r.to), b = Math.max(r.from, r.to), road = addRoad({ name: r.name, dir: r.dir, at: r.at, from: a, to: b, w: r.w, aur: true }); link(road, (pts[r.name] || [a, b]).map((t) => (r.dir === 'NS' ? [r.at, t] : [t, r.at])), false); }
    link(addRoad({ name: 'Ferry Landing', dir: 'NS', at: FERRY.x, from: -925, to: -880, w: 13, aur: true, landing: true }), [[FERRY.x, -925], [FERRY.x, -880]], false);
    link(addRoad({ name: 'Aurelia Ferry', dir: 'NS', at: FERRY.x, from: -1192, to: -925, w: 12, aur: true, ferry: true }), [[FERRY.x, -1192], [FERRY.x, -925]], false); roadRects.pop();
    for (const n of nodes) if (n.z < -900 && n.x > 350) n.aur = true;
  }
  const map = {
    roads, nodes, edges, blocks, buildings, pois, parks, bridges, ramps, land: LAND, sand: SAND, roadRects, homes, spans, spots,
    onLandRect, inRect,
  };
  // ------------------------------------------------ queries
  // x > 4500 is the "interior dimension" (garage interiors live out there)
  const north = (x, z) => x > 350 && z < -890 && z > -1830; // (Isla Aurelia and its ferry)
  map.ferry = null; // where the ferry's deck is just now (ferry.js): you stand and drive on it like on a pier
  const fixed = (x, z) => x > 4500 || onLandRect(x, z) || bridges.some((r) => inRect(r, x, z)) || WILD.some((r) => inRect(r, x, z)) || ISLES.some((r) => inRect(r, x, z)) || (x > 136 && x < 664 && !!onPier(x, z)) || onCayo(x, z) || (z > 2200 && (KEYS.some((K) => K.has(x, z)) || KEYS_DOCKS.some((r) => inRect(r, x, z)))) || (north(x, z) && onAurelia(x, z));
  map.onLand = (x, z) => fixed(x, z) || (map.ferry !== null && x > 350 && inRect(map.ferry, x, z));
  map.aurelia = AUR; map.aurDocks = AUR_DOCKS; map.aurPlots = AUR_PLOTS; map.nearAurelia = nearAurelia; map.aurEdges = edges.filter((e) => e.road.aur && !e.road.ferry && !e.road.landing);
  map.keys = KEYS; map.keysBridges = KEYS_BRIDGES; map.airfields = AIRFIELDS; map.keysDocks = KEYS_DOCKS;
  map.onKey = (x, z, m = 0) => KEYS.some((K) => K.has(x, z, -m));
  map.keyAt = (x, z, m = 0) => KEYS.find((K) => K.has(x, z, -m)) || null;
  // the beach slopes into the water (not under roads and docks)
  const keyRoads = roadRects.filter((r) => r.road.keys);
  map.beachY = (x, z) => {
    for (const K of KEYS) { if (x < K.bx0 || x > K.bx1 || z < K.bz0 || z > K.bz1) continue; const d = K.sd(x, z); if (d <= 0 || d >= BEACH) continue; for (const r of keyRoads) if (inRect(r, x, z, 0.4)) return 0; for (const r of KEYS_DOCKS) if (inRect(r, x, z)) return 0; return LOW * (1 - d / BEACH); }
    return 0;
  };
  // town streets down there have pavements and people
  const towns = keyRoads.filter((r) => r.road.town || (r.road.name === 'Overseas Highway' && r.road.dir === 'EW'));
  map.keysTown = (x, z) => z > 2280 && towns.some((r) => inRect(r, x, z, 4)) && KEYS.some((K) => K.has(x, z, BEACH));
  map.wild = WILD; map.highways = HIGHWAYS; map.bases = BASES; map.isles = ISLES; map.port = PORT; map.island = ISLAND;
  map.newPort = { name: PORT.name, gate: [PORT.x0 - 6, PORT.road.at] }; // Car Service drops you at the gate
  map.onIsland = (x, z, m = 0) => onCayo(x, z, m) || inRect(ISLAND.dock, x, z, m);
  map.inWild = (x, z) => WILD.some((r) => inRect(r, x, z)) && !onLandRect(x, z);
  map.rampAt = (x, z) => {
    for (const r of ramps) {
      const dx = x - r.x, dz = z - r.z;
      const c = Math.cos(r.yaw), s = Math.sin(r.yaw);
      const lx = dx * c - dz * s, lz = dx * s + dz * c;
      if (Math.abs(lx) < r.w / 2 && lz > -r.len / 2 && lz < r.len / 2) return { r, h: r.h * (lz + r.len / 2) / r.len };
    }
    return null;
  };
  // y (optional) = where whoever is asking is: under a raised bridge that means the water, on the first floor of a house
  // that floor. Without it you get the top: the bridge's deck, the ground.
  map.plats = new Plats();
  map.pools = [];   // garden pools { x0, z0, x1, z1, y } (y = the water)
  // lakes and canals out in the country (backcountry.js adds them): { x0, z0, x1, z1, y, hit(x, z) }, found through a 60 m grid
  map.wet = []; const wetGrid = new Map(); map.addWet = (w) => { map.wet.push(w); for (let i = Math.floor(w.x0 / 60); i <= Math.floor(w.x1 / 60); i++) for (let k = Math.floor(w.z0 / 60); k <= Math.floor(w.z1 / 60); k++) { const q = i * 4096 + k; if (!wetGrid.has(q)) wetGrid.set(q, []); wetGrid.get(q).push(w); } };
  map.wetAt = (x, z) => { const l = wetGrid.get(Math.floor(x / 60) * 4096 + Math.floor(z / 60)); if (l) for (const w of l) if (w.hit(x, z)) return w; return null; };
  map.poolAt = (x, z) => { if (z < -1190 && x > 350) { for (const p of map.pools) if (p.z1 < -1190 && x > p.x0 && x < p.x1 && z > p.z0 && z < p.z1) return p; return null; } if ((x < 200 || x > 600) && z < 2200) return x < -1200 || z > 900 ? map.wetAt(x, z) : null; for (const p of map.pools) if (x > p.x0 && x < p.x1 && z > p.z0 && z < p.z1) return p; return null; };
  map.raisedAt = raisedAt; map.isles2 = BAY_ISLES; map.marinas = MARINAS; map.estates = ESTATES;
  // land you can stand on that isn't a raised bridge (the water's edge: foam, shallows, where a boat may go)
  map.dry = (x, z) => { const u = raisedAt(x, z); return u ? u.h < 0.5 && fixed(x, z) : fixed(x, z); };
  // how high something on the water may stick up here (Infinity: open sky)
  map.headroom = (x, z) => { const u = raisedAt(x, z); return u ? u.h - DECK : Infinity; };
  map.groundY = (x, z, y) => {
    if (x > 4500) { const F = map.inFloors; if (F) for (const f of F) if (x > f.x0 && x < f.x1 && z > f.z0 && z < f.z1) return f.fn(x, z); return 0; } // (interiors: flat, unless a room brings its own floors)
    const rp = ramps.length ? map.rampAt(x, z) : null;
    if (rp) return rp.h;
    let g;
    const u = raisedAt(x, z);
    if (u && u.h > 0) g = y !== undefined && y < u.h - 1.45 ? -1.6 : u.h;
    else g = map.onLand(x, z) ? (z > 2270 ? map.beachY(x, z) : north(x, z) && !(map.ferry && inRect(map.ferry, x, z)) && !onLandRect(x, z) ? aureliaY(x, z) : 0) : -1.6;
    if (y === undefined) return g;
    if (g === 0 && map.pools.length && map.poolAt(x, z)) g = -1.6;
    const p = map.plats.at(x, z, y + 0.55);
    return p > g ? p : g;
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
  map.spot = (id) => spots[id] || null;
  return map;
}

// lot sizes per district: min/max lot side, chance of an open plaza, extra setback, chance of one huge building per block
const LOTS = {
  downtown: { min: 22, max: 52, plaza: 0.06, setback: 2, mega: 0.14 }, brickell: { min: 24, max: 56, plaza: 0.05, setback: 3, mega: 0.12 },
  midtown: { min: 20, max: 42, plaza: 0.06, setback: 1.5, mega: 0.06 }, wynwood: { min: 16, max: 36, plaza: 0.05, setback: 0.5, mega: 0.05 },
  industrial: { min: 24, max: 54, plaza: 0.08, setback: 2, mega: 0.1 }, havana: { min: 15, max: 28, plaza: 0.05, setback: 1, mega: 0 },
  grove: { min: 17, max: 28, plaza: 0.08, setback: 2, mega: 0 }, beach: { min: 17, max: 36, plaza: 0.05, setback: 0.5, mega: 0.08 },
};
function splitLots(rng, r, min, max, depth = 0) {
  const w = r.x1 - r.x0, d = r.z1 - r.z0;
  const small = w <= max && d <= max;
  if ((small && (rng.chance(0.7) || depth > 4)) || (w < min * 2 && d < min * 2)) return [r];
  const alongX = w >= d ? w >= min * 2 : d < min * 2;
  const len = alongX ? w : d, t = rng.range(0.3, 0.7);
  const cut = Math.max(min, Math.min(len - min, len * t));
  const a = alongX ? { x0: r.x0, x1: r.x0 + cut, z0: r.z0, z1: r.z1 } : { x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z0 + cut };
  const b = alongX ? { x0: r.x0 + cut, x1: r.x1, z0: r.z0, z1: r.z1 } : { x0: r.x0, x1: r.x1, z0: r.z0 + cut, z1: r.z1 };
  return [...splitLots(rng, a, min, max, depth + 1), ...splitLots(rng, b, min, max, depth + 1)];
}
// two towers on facing blocks joined by a bridge over the street (the building "takes two blocks")
function makeSpans(rng, buildings, roads) {
  const spans = [];
  for (const r of roads) {
    if (r.dir !== 'EW' || r.w > 14 || r.from > -900) continue;
    const south = buildings.filter((b) => !b.home && b.h >= 20 && b.h < 400 && Math.abs(b.z0 - (r.at + r.w / 2)) < 9 && ['downtown', 'brickell', 'midtown'].includes(b.style));
    const north = buildings.filter((b) => !b.home && b.h >= 20 && Math.abs(b.z1 - (r.at - r.w / 2)) < 9 && ['downtown', 'brickell', 'midtown'].includes(b.style));
    for (const a of north) for (const c of south) {
      const x0 = Math.max(a.x0, c.x0) + 2, x1 = Math.min(a.x1, c.x1) - 2;
      if (x1 - x0 < 12 || a.span || c.span || !rng.chance(0.5)) continue;
      const y0 = 13.6, y1 = Math.min(a.h - 1, c.h - 1, y0 + rng.int(2, 3) * 3.5);
      if (y1 - y0 < 6) continue;
      const bw = rng.range(8, 13), mx = (x0 + x1) / 2 + rng.range(-1, 1) * Math.max(0, (x1 - x0 - bw) / 2);
      const sp = { x0: Math.max(x0, mx - bw / 2), x1: Math.min(x1, mx + bw / 2), z0: a.z1, z1: c.z0, y0, y1, col: a.col, a, c };
      a.span = c.span = sp; spans.push(sp);
    }
  }
  return spans;
}

// Fuera Streets (built by fuerahood.js): two rows of narrow lots back to back with an alley between them. Houses behind a
// yard, walk-up apartments, stores on the corners, now and then an empty lot; some blocks are a basketball court
let hoodNo = 0;
function fueraBlock(rng, b, st, buildings, parks, overlaps) {
  const W = b.x1 - b.x0, D = b.z1 - b.z0, res = b.reserved;
  if (!res.length && W > 40 && rng.chance(0.11)) { b.park = true; b.court = true; parks.push(b); return; } // basketball court
  const deep = D > 60, al = 2.2, rows = deep ? [['N', b.z0, b.cz - al], ['S', b.cz + al, b.z1]] : [[b.cz < 0 ? 'S' : 'N', b.z0, b.z1]]; b.alley = deep ? al : 0; b.lots = []; b.pads = [];
  for (const [face, z0, z1] of rows) {
    const n = Math.max(1, Math.round(W / 15.2)), lw = W / n, L = (i, k = 1) => ({ x0: b.x0 + i * lw, x1: b.x0 + (i + k) * lw, z0, z1, face }), free = (q) => !res.some((r) => overlaps(q, r, 1.5)), S = face === 'S' ? 1 : -1;
    for (let i = 0; i < n; i++) {
      const lot = L(i), k = rng.next(), seed = rng.next(), edge = n > 1 && (i === 0 || i === n - 1), cx = (lot.x0 + lot.x1) / 2;
      if (!free(lot)) { b.pads.push(lot); continue; }
      const add = (type, q, w, d, set, h, x = (q.x0 + q.x1) / 2) => { const zf = S > 0 ? q.z1 - set : q.z0 + set, bd = { kind: 'fuera', style: 'fuera', type, x0: x - w / 2, x1: x + w / 2, z0: S > 0 ? zf - d : zf, z1: S > 0 ? zf : zf + d, h, col: 0xd9c9b0, seed, lot: q, face, no: hoodNo++, front: { [face]: 1 } }; buildings.push(bd); };
      if (edge && k < 0.46) add('store', lot, lw - 1.2, 12.5, 0.6, 4.6);
      else if (i + 1 < n && k < 0.62 && k > 0.47 && free(L(i + 1)) && !(edge && i)) { add('flats', L(i, 2), lw * 2 - 7, 8, 7.5, k < 0.53 ? 9.6 : 6.4, L(i, 2).x0 + lw - 1.9); i++; }
      else if (k > 0.89) b.lots.push(lot);
      else if (seed < 0.4) add('shotgun', lot, 6.8, 11.5, 6.4, 4.6, cx - 1.2);
      else if (seed < 0.6) add('duplex', lot, Math.min(11.4, lw - 3), 9.5, 6.2, 3.6);
      else add('box', lot, Math.min(9.4, lw - 4.6), 9, 6, 3.4, cx - (seed < 0.8 ? 1 : -1) * 1.4);
    }
  }
}

// every building gets an architectural type (arch) for its look, and a family (kind) the apartment system uses
const ARCH = {
  downtown: [['glass', 5], ['tiered', 3], ['round', 1.5], ['twist', 1], ['podium', 3], ['slab', 2], ['garage', 1], ['midrise', 1.5]],
  brickell: [['glass', 4], ['tiered', 3], ['round', 1.5], ['twist', 1.2], ['podium', 2], ['slab', 2.5], ['midrise', 1]],
  midtown: [['midrise', 5], ['shops', 3], ['garage', 1.2], ['slab', 2], ['loft', 1.5], ['podium', 1]],
  wynwood: [['loft', 4], ['shops', 3], ['warehouse', 2], ['midrise', 1]],
  industrial: [['warehouse', 6], ['loft', 1.5], ['garage', 0.8], ['shops', 0.8]],
  havana: [['house', 5], ['shops', 4], ['midrise', 1.2], ['church', 0.25]],
  grove: [['house', 8], ['shops', 1], ['midrise', 0.5]],
  beach: [['deco', 6], ['hotel', 2.5], ['shops', 1.5], ['glass', 0.6]],
};
const PAL = {
  glass: [0x7fa6bd, 0x9fb8c8, 0x5f8fa8, 0x88b4b0, 0xa7b8d0, 0x6c7f96, 0xb9c9d6, 0x4f6f86, 0xc2d3c9],
  stone: [0xe8dcc8, 0xd9c8b0, 0xc4b59c, 0xb7c4c9, 0xe2d6c3, 0xf1ebdf, 0xd8cfc0, 0xcfc3b0],
  brick: [0x9a4a3a, 0xa85a44, 0x8a3f30, 0xb06a4f, 0x7a4636],
  stucco: [0xf6c6a8, 0xf9e2a6, 0xb8e0d2, 0xf4b6c2, 0xd8c3f0, 0xfff0c9, 0xa8d8ea, 0xffd6a5, 0xcaffbf],
  deco: [0xffb3c7, 0xa8e6cf, 0xffd3b6, 0xd5c6ff, 0xfff3b0, 0x9ad9f5, 0xffc9de, 0xc2f0e0],
  ind: [0xa9a9a0, 0x8d9aa3, 0xc2b8a3, 0x9aa38f, 0xb5a58d, 0x7f8c8d],
  accent: [0x29f0ff, 0xff2fa0, 0xb05cff, 0x3dff8b, 0xffe14d, 0xff7b3a, 0xffffff],
};
function pickW(rng, list) { let t = 0; for (const [, w] of list) t += w; let r = rng.next() * t; for (const [k, w] of list) { r -= w; if (r <= 0) return k; } return list[0][0]; }
function makeBuilding(rng, d, fp, block, lot) {
  const w = fp.x1 - fp.x0, dd = fp.z1 - fp.z0, small = Math.min(w, dd);
  const b = { x0: fp.x0, x1: fp.x1, z0: fp.z0, z1: fp.z1, style: d, seed: rng.next() };
  const P = (arr) => rng.pick(arr);
  if (d === 'fuera') { b.h = rng.chance(0.2) ? rng.range(8, 12) : rng.range(4.2, 6.5); b.col = P([0xd9a7a0, 0x9fc4b8, 0xe0c98f, 0xc9b6d9, 0xb8b0a0, 0xe8b48c, 0x8fb0c4, 0xcfc6b8]); b.kind = 'fuera'; return b; }
  if (d === 'mansion') { b.h = rng.range(6, 10); b.col = P([0xffffff, 0xf6efe6, 0xfde8e8]); b.kind = 'mansion'; return b; }
  let arch = pickW(rng, ARCH[d] || ARCH.midtown);
  if (lot && lot.mega) arch = d === 'industrial' ? 'warehouse' : (d === 'downtown' || d === 'brickell') ? 'podium' : 'slab';
  if (['round', 'twist'].includes(arch) && small < 20) arch = 'glass';
  if (['glass', 'tiered', 'podium'].includes(arch) && small < 14) arch = 'midrise';
  const centre = Math.max(0, 1 - Math.hypot(fp.x0 + w / 2 + 60, fp.z0 + dd / 2) / 420);
  const tall = d === 'downtown' ? 1 + centre * 1.6 : d === 'brickell' ? 1.3 : d === 'beach' ? ((fp.z0 + dd / 2) < -300 ? 1 : 0.5) : 0.6;
  b.arch = arch; b.accent = P(PAL.accent); b.mega = !!(lot && lot.mega);
  switch (arch) {
    case 'glass': b.h = (35 + rng.range(0, 60)) * tall; b.col = P(PAL.glass); b.kind = 'tower'; b.tiers = rng.chance(0.45) ? rng.int(1, 2) : 0; b.spire = rng.chance(0.25); break;
    case 'tiered': b.h = (45 + rng.range(0, 50)) * tall; b.col = P(PAL.stone); b.kind = 'tower'; b.tiers = rng.int(3, 5); break;
    case 'round': b.h = (40 + rng.range(0, 60)) * tall; b.col = P(PAL.glass); b.kind = 'tower'; break;
    case 'twist': b.h = (60 + rng.range(0, 70)) * tall; b.col = P(PAL.glass); b.kind = 'tower'; b.twist = rng.range(0.6, 1.4) * (rng.chance(0.5) ? 1 : -1); break;
    case 'podium': b.h = (40 + rng.range(0, 55)) * tall; b.col = P(PAL.glass); b.podCol = P(PAL.stone); b.kind = 'tower'; b.podH = rng.range(10, 16); break;
    case 'slab': b.h = rng.range(22, 55) * Math.max(0.7, tall * 0.8); b.col = P(rng.chance(0.5) ? PAL.stone : PAL.stucco); b.kind = b.h > 32 ? 'tower' : 'block'; b.balconies = rng.chance(0.7); break;
    case 'garage': b.h = rng.int(4, 7) * 3.1; b.col = 0xb9b5ac; b.kind = 'block'; break;
    case 'midrise': b.h = rng.range(13, 30); b.col = P(rng.chance(0.3) ? PAL.brick : PAL.stone); b.kind = 'block'; b.shops = rng.chance(0.65); break;
    case 'shops': b.h = rng.chance(0.4) ? rng.range(7.5, 10) : rng.range(4.5, 6); b.col = P(d === 'havana' || d === 'beach' ? PAL.stucco : PAL.stone); b.kind = 'block'; b.shops = true; break;
    case 'loft': b.h = rng.range(9, 18); b.col = P(PAL.brick); b.kind = d === 'wynwood' ? 'mural' : 'block'; b.tank = rng.chance(0.45); break;
    case 'warehouse': b.h = rng.range(7, 14); b.col = P(PAL.ind); b.kind = 'warehouse'; b.saw = rng.chance(0.5); break;
    case 'house': b.h = rng.chance(0.25) ? rng.range(7, 10) : rng.range(4, 6.5); b.col = P(PAL.stucco); b.kind = 'house'; b.trees = d === 'grove'; b.porch = rng.chance(0.5); break;
    case 'church': b.h = rng.range(9, 12); b.col = P([0xfff5e1, 0xf9e2a6, 0xffffff]); b.kind = 'house'; break;
    case 'deco': b.h = rng.range(8, 22) * (tall > 0.8 ? 1.4 : 1); b.col = P(PAL.deco); b.neon = P(PAL.accent); b.kind = 'deco'; b.round = rng.chance(0.35); break;
    case 'hotel': b.h = rng.range(26, 60) * tall; b.col = P([0xffffff, 0xf4f1ea, ...PAL.deco]); b.neon = P(PAL.accent); b.kind = 'deco'; break;
  }
  b.h = Math.max(4, b.h);
  // murals on blank side walls (Wynwood is covered in them)
  b.mural = b.h < 20 && rng.chance(d === 'wynwood' ? 0.9 : d === 'havana' || d === 'industrial' ? 0.2 : 0.1);
  b.muralSeed = rng.next();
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
      if (closed[nb] || e.road.ferry) continue;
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
