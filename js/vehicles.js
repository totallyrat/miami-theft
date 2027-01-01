// Vehicles: definitions, arcade physics (cars + bikes with wheelie balance), damage and instanced rendering.
import * as THREE from './three.js';
import { G, clamp, lerp, smooth, angWrap, rand, pick, bus, SpatialHash } from './game.js';
import { MODELS, vehicleGeo, bikeInfo, GeoBuilder, F, wheelSet, KIT } from './models.js';
import { steerMatrix } from './craft.js';
import { RACE_CARS, specFor } from './tuning.js';
import { updatePlane as flightStep, AERO, initPlane } from './flight.js';
import { planeParts } from './models.js';
import { MAT, U } from './render.js';
import { car, hasCar, carSize, carBody, carGlass, carLod, carMid, doorGeo, steerGeo } from './cars.js';
import { sit, straddle, standAt, seatInfo, doorMatrix } from './seating.js';
import { WORLD } from './map.js';
import { deckAt } from './bay.js';
import { ROTOR, FAN, blurDisc } from './heli.js';
import { vtolStep } from './vtol.js';
import { drawEmperor, emperorParts } from './emperormodel.js';

const C = (h) => h;
const CAR_COLS = [0xd62828, 0xf77f00, 0xfcbf49, 0x2a9d8f, 0x264653, 0xe9edf2, 0x1d1d1f, 0x8d99ae, 0x3a86ff, 0xff006e, 0x8338ec, 0x06d6a0, 0xb5838d, 0x6d6875, 0xa3c4f3];
const NEON = [0xff2fa0, 0x29f0ff, 0xb05cff, 0x3dff8b, 0xffe14d, 0xff7b3a, 0xffffff, 0x111111];

// kind: car | bike | heli | tank | plane.  speeds in m/s.  price 0 = not for sale
export const VEH = {
  hatch: { name: 'Brazuca Hatch', model: 'hatch', kind: 'car', cls: 'Economy', price: 3500, max: 33, acc: 8, grip: 7, steer: 0.62, len: 3.7, wid: 1.95, hp: 700, traffic: 9, cols: CAR_COLS, seat: [0.45, 0.6, 0.1] },
  sedan: { name: 'Palmetto Sedan', model: 'sedan', kind: 'car', cls: 'Economy', price: 6000, max: 36, acc: 9, grip: 7, steer: 0.6, len: 4.5, wid: 1.85, hp: 800, traffic: 12, cols: CAR_COLS },
  taxi: { name: 'Flamingo Cab', model: 'taxi', kind: 'car', cls: 'Economy', price: 7000, max: 37, acc: 9, grip: 7, steer: 0.6, len: 4.6, wid: 1.9, hp: 800, traffic: 6, cols: [0xffd23f, 0xff8fb8] },
  qbvan: { name: 'QuickBuck Van', model: 'qbvan', kind: 'car', cls: 'Utility', price: 0, max: 34, acc: 8, grip: 6.2, steer: 0.55, len: 5.2, wid: 2.05, hp: 1800, traffic: 1, cols: [0xf4f6f5] },
  van: { name: 'Sunshine Van', model: 'van', kind: 'car', cls: 'Utility', price: 9000, max: 32, acc: 7, grip: 6, steer: 0.55, len: 5.2, wid: 2.05, hp: 1000, traffic: 6, cols: [0xffffff, 0xf2e8cf, 0x7fb7be, 0xe76f51] },
  pickup: { name: 'Everglades Pickup', model: 'pickup', kind: 'car', cls: 'Utility', price: 14000, max: 38, acc: 10, grip: 6.5, steer: 0.55, len: 5.1, wid: 2.0, hp: 1000, traffic: 6, cols: CAR_COLS },
  suv: { name: 'Gator SUV', model: 'suv', kind: 'car', cls: 'Utility', price: 22000, max: 41, acc: 11, grip: 6.5, steer: 0.55, len: 4.8, wid: 2.0, hp: 1100, traffic: 6, cols: CAR_COLS },
  coupe: { name: 'Vice Coupe', model: 'coupe', kind: 'car', cls: 'Sport', price: 12000, max: 43, acc: 12, grip: 8, steer: 0.62, len: 4.3, wid: 1.85, hp: 750, traffic: 5, cols: CAR_COLS },
  muscle: { name: 'Bayside Stallion', model: 'muscle', kind: 'car', cls: 'Muscle', price: 18000, max: 47, acc: 14, grip: 6.5, steer: 0.58, len: 4.7, wid: 2.0, hp: 900, traffic: 4, cols: CAR_COLS },
  muscle2: { name: 'Hurricane SS', model: 'muscle2', kind: 'car', cls: 'Muscle', price: 35000, max: 53, acc: 16, grip: 6.8, steer: 0.58, len: 4.8, wid: 1.95, hp: 950, traffic: 2, cols: CAR_COLS },
  challenger: { name: 'Vigilante 392', model: 'challenger', kind: 'car', cls: 'Muscle', price: 48000, max: 57, acc: 17, grip: 7.2, steer: 0.56, len: 5.0, wid: 2.05, hp: 1050, traffic: 2, cols: CAR_COLS },
  datsun: { name: 'Kyoto 130', model: 'datsun', kind: 'car', cls: 'Classic', price: 9500, max: 39, acc: 9, grip: 7, steer: 0.6, len: 4.6, wid: 1.9, hp: 800, traffic: 6, cols: [0x6b4cff, 0xd62828, 0xf2e8cf, 0x2a9d8f, 0xf77f00, 0x1d1d1f, 0x8d99ae, 0xb5838d] },
  rotary: { name: 'Rotary RX', model: 'rotary', kind: 'car', cls: 'Sport', price: 26000, max: 51, acc: 15, grip: 9, steer: 0.62, len: 4.35, wid: 2.0, hp: 750, traffic: 2, cols: CAR_COLS },
  supercar: { name: 'Neon Diablo', model: 'supercar', kind: 'car', cls: 'Super', price: 120000, max: 64, acc: 21, grip: 11, steer: 0.6, len: 4.5, wid: 2.0, hp: 700, traffic: 1, cols: NEON },
  limo: { name: 'Ocean Drive Limo', model: 'limo', kind: 'car', cls: 'Luxury', price: 60000, max: 40, acc: 9, grip: 6.5, steer: 0.5, len: 7.0, wid: 1.95, hp: 1200, traffic: 1, cols: [0x111111, 0xffffff, 0xff8fb8] },
  icecream: { name: 'Mr. Freezy', model: 'icecream', kind: 'car', cls: 'Fun', price: 15000, max: 29, acc: 7, grip: 6, steer: 0.55, len: 5.2, wid: 2.05, hp: 1000, traffic: 1, cols: [0x9ad9f5, 0xffc9de] },
  buggy: { name: 'Dune Buggy', model: 'buggy', kind: 'car', cls: 'Fun', price: 11000, max: 41, acc: 14, grip: 6, steer: 0.65, len: 3.6, wid: 1.9, hp: 600, traffic: 1, cols: NEON, open: true, seat: [0.0, 0.5, -0.35] },
  golfcart: { name: 'Golf Cart', model: 'golfcart', kind: 'car', cls: 'Fun', price: 2500, max: 14, acc: 5, grip: 7, steer: 0.7, len: 2.3, wid: 1.25, hp: 400, traffic: 0, cols: [0xffffff, 0x3dff8b, 0xff8fb8], open: true, seat: [0.28, 0.5, -0.35] },
  monster: { name: 'Swamp Monster', model: 'monster', kind: 'car', cls: 'Fun', price: 85000, max: 41, acc: 13, grip: 7, steer: 0.5, len: 5.0, wid: 2.6, hp: 2000, traffic: 0, cols: CAR_COLS },
  bus: { name: 'Metro Bus', model: 'bus', kind: 'car', cls: 'Utility', price: 40000, max: 26, acc: 5, grip: 6, steer: 0.45, len: 11, wid: 2.6, hp: 2500, traffic: 2, cols: [0xff7b3a, 0x2a9d8f, 0xffffff] },
  lowrider: { name: 'Fuera Lowrider', model: 'lowrider', kind: 'car', cls: 'Lowrider', price: 28000, max: 37, acc: 9, grip: 6.5, steer: 0.52, len: 5.6, wid: 2.0, hp: 950, traffic: 0, cols: [0x7a1fa2, 0x0f7a5a, 0xc0392b, 0x1f5fbf, 0xd4ac0d, 0xe0e0e8, 0x111111, 0xff5fa2], hop: true },
  police: { name: 'Police Cruiser', model: 'police', kind: 'car', cls: 'Emergency', price: 0, max: 50, acc: 14, grip: 8, steer: 0.6, len: 4.9, wid: 2.0, hp: 1100, traffic: 0, cols: [0xffffff], police: true },
  swatvan: { name: 'SWAT Van', model: 'swat', kind: 'car', cls: 'Emergency', price: 0, max: 40, acc: 11, grip: 7, steer: 0.55, len: 5.2, wid: 2.05, hp: 1800, traffic: 0, cols: [0x14161c], police: true },
  tank: { name: 'Rhino Tank', model: 'tank', kind: 'tank', cls: 'Military', price: 2500000, max: 17, acc: 6, grip: 12, steer: 0.9, len: 6.8, wid: 3.2, hp: 9000, traffic: 0, cols: [0x4b5a32] },
  heli: { name: 'Police Helicopter', model: 'heli', kind: 'heli', cls: 'Emergency', price: 0, max: 40, acc: 10, grip: 1, steer: 1, len: 11, wid: 3, hp: 2500, traffic: 0, cols: [0x16233d], police: true },
  // ---------------------------------------------------- aircraft (hangars at MIA; stall = take-off speed, roll = bank rate)
  cessna: { name: 'Skyhawk 172', model: 'cessna', kind: 'plane', cls: 'Aircraft', price: 0, max: 62, acc: 7, grip: 2, steer: 0.7, len: 8.3, wid: 1.3, span: 11, hp: 900, traffic: 0, cols: [0x1d4fd8, 0xd62828, 0x1e6b52, 0xff8a00, 0x6b2d8a], stall: 24, roll: 1.8, climb: 0.8, prop: [0, 1.5, 3.98], seat: [0.3, 1.4, 1.3] },
  stunt: { name: 'Corkscrew 300', model: 'stunt', kind: 'plane', cls: 'Aircraft', price: 0, max: 86, acc: 13, grip: 2, steer: 0.75, len: 7.0, wid: 1.0, span: 8, hp: 800, traffic: 0, cols: [0xff2fa0, 0xffd23f, 0x29a3ff, 0xd62828, 0x3dff8b], stall: 26, roll: 3.4, climb: 1.5, prop: [0, 1.12, 3.52], seat: [0, 1.0, 0.0] },
  jet: { name: 'Vice Jet 650', model: 'jet', kind: 'plane', cls: 'Aircraft', price: 0, max: 140, acc: 16, grip: 2, steer: 0.5, len: 15, wid: 1.8, span: 13.5, hp: 1600, traffic: 0, cols: [0x1d3f8a, 0xd4af37, 0x111111, 0xd62828, 0x2a9d8f], stall: 45, roll: 2.0, climb: 0.9, seat: [0.35, 1.7, 5.2] },
  airliner: { name: 'Sunjet 737', model: 'airliner', kind: 'plane', cls: 'Aircraft', price: 0, max: 125, acc: 6.5, grip: 2, steer: 0.35, len: 38, wid: 4.0, span: 34, hp: 4000, traffic: 0, cols: [0x1d6fd8, 0xff7b1a, 0x2bb24c, 0xd62828, 0x6b2d8a], stall: 55, roll: 0.9, climb: 0.5, seat: [0.6, 3.6, 15] },
  // ---------------------------------------------------- bikes ($/s = money per second on one wheel)
  bmx: { name: 'BMX Bandit', model: 'bmx', kind: 'bike', cls: 'Bikes', price: 400, max: 13, acc: 4, grip: 9, steer: 0.75, len: 1.6, wid: 0.6, hp: 200, traffic: 0, cols: NEON, trick: 1, bal: 1.15, margin: 0.55, lift: 8, gk: 5, damp: 3.4 },
  scooter: { name: 'Zoomer 50', model: 'scooter', kind: 'bike', cls: 'Bikes', price: 1200, max: 20, acc: 6, grip: 9, steer: 0.7, len: 1.8, wid: 0.7, hp: 300, traffic: 2, cols: [0xff8fb8, 0x9ad9f5, 0xfff3b0, 0xffffff], trick: 2, bal: 1.05, margin: 0.4, lift: 7, gk: 6, damp: 3 },
  dirt: { name: 'Dirt Viper 250', model: 'dirt', kind: 'bike', cls: 'Bikes', price: 5500, max: 36, acc: 12, grip: 9, steer: 0.68, len: 2.1, wid: 0.8, hp: 400, traffic: 1, cols: [0xff7b3a, 0x3dff8b, 0x3a86ff, 0xffe14d], trick: 6, bal: 1.2, margin: 0.5, lift: 10, gk: 6, damp: 3.2 },
  chopper: { name: 'Highway Hog', model: 'chopper', kind: 'bike', cls: 'Bikes', price: 14000, max: 43, acc: 11, grip: 8, steer: 0.55, len: 2.5, wid: 0.9, hp: 600, traffic: 1, cols: [0x111111, 0xd62828, 0x6d6875, 0xd99a2b], trick: 5, bal: 1.0, margin: 0.28, lift: 9, gk: 7.5, damp: 2.4 },
  naked: { name: 'Street Fighter 600', model: 'naked', kind: 'bike', cls: 'Bikes', price: 9000, max: 48, acc: 15, grip: 10, steer: 0.65, len: 2.1, wid: 0.8, hp: 450, traffic: 1, cols: CAR_COLS, trick: 8, bal: 1.18, margin: 0.4, lift: 11, gk: 6.5, damp: 2.8 },
  sport: { name: 'Ninjette R', model: 'sport', kind: 'bike', cls: 'Bikes', price: 16000, max: 58, acc: 18, grip: 10.5, steer: 0.62, len: 2.1, wid: 0.8, hp: 450, traffic: 1, cols: [0x3dff8b, 0xff2fa0, 0x3a86ff, 0xd62828, 0x111111], trick: 12, bal: 1.15, margin: 0.33, lift: 12, gk: 7, damp: 2.4 },
  superbike: { name: 'Hyperion R1', model: 'superbike', kind: 'bike', cls: 'Bikes', price: 42000, max: 70, acc: 24, grip: 11, steer: 0.6, len: 2.1, wid: 0.8, hp: 500, traffic: 0, cols: [0x111111, 0xffffff, 0x29f0ff, 0xff2fa0], trick: 20, bal: 1.15, margin: 0.28, lift: 14, gk: 7.5, damp: 2.2 },
  policebike: { name: 'Police Bike', model: 'policebike', kind: 'bike', cls: 'Emergency', price: 0, max: 50, acc: 15, grip: 10, steer: 0.62, len: 2.1, wid: 0.8, hp: 500, traffic: 0, cols: [0xffffff], police: true, trick: 8, bal: 1.15, margin: 0.4, lift: 11, gk: 6.5, damp: 2.8 },
  // ---------------------------------------------------- helicopters you can fly (your receptionist sends one: offices.js)
  secvan: { name: 'Sentinel Armored Truck', model: 'armored', kind: 'car', cls: 'Utility', price: 0, max: 30, acc: 7, grip: 6.6, steer: 0.5, len: 6.2, wid: 2.3, hp: 3400, traffic: 0, cols: [0x9aa0a6, 0xe9e7e1], seat: [0.5, 1.0, 1.95], armored: true },
  // ---------------------------------------------------- boats (the Moray's tender lives in her moon pool: moray.js / port.js)
  speedboat: { name: 'Riptide 32', model: 'riptide', kind: 'boat', cls: 'Boats', price: 0, max: 31, acc: 8.5, grip: 1, steer: 1, len: 7.4, wid: 2.6, hp: 1400, traffic: 0, cols: [0x1d3f8a, 0x14161c, 0xd62828, 0x0f7a6a], open: true, seat: [0.52, 0.86, -1.32], air: 2.4 },
  halcyon: { name: 'Halcyon AH-4', model: 'exheli', kind: 'heli', fly: true, cls: 'Aircraft', price: 0, max: 46, acc: 9, grip: 1, steer: 1, len: 9.6, wid: 2.4, hp: 1800, traffic: 0, cols: [0x14161c, 0xf4f6f5, 0x1d3f8a, 0x7a1f2b], seat: [0.45, 1.22, 0.72], climb: 9, sink: 8 },
  // imported low-poly cars (assets/models_sf.bin, credits in the README); alt = the stand-in if that pack didn't load.
  // Kept at the end: the network sends vehicle types by their index in VEH
  boxer: { name: 'Biscayne Boxer', model: 'sf_sedan', alt: 'sedan', kind: 'car', cls: 'Economy', price: 5200, max: 34, acc: 8.5, grip: 7, steer: 0.62, len: 4.1, wid: 1.65, hp: 750, traffic: 7, cols: CAR_COLS, seat: [0.38, 0.55, 0.1] },
  fastback: { name: 'Overtown Fastback', model: 'sf_car1', alt: 'coupe', kind: 'car', cls: 'Sport', price: 11000, max: 44, acc: 12, grip: 7.8, steer: 0.62, len: 4.45, wid: 1.8, hp: 800, traffic: 5, cols: CAR_COLS, seat: [0.4, 0.42, -0.05] },
  hauler: { name: 'Homestead Hauler', model: 'sf_car2', alt: 'pickup', kind: 'car', cls: 'Utility', price: 12500, max: 37, acc: 9.5, grip: 6.5, steer: 0.55, len: 5.1, wid: 1.95, hp: 1000, traffic: 5, cols: CAR_COLS, seat: [0.45, 0.85, 0.3] },
  liftback: { name: 'Kendall Liftback', model: 'sf_car4', alt: 'sedan', kind: 'car', cls: 'Economy', price: 6800, max: 37, acc: 9, grip: 7, steer: 0.6, len: 4.75, wid: 1.8, hp: 800, traffic: 6, cols: CAR_COLS, seat: [0.4, 0.52, 0.0] },
  // the Keys: boats from Reel Deal Tackle & Marine (sea.js)
  skiff: { name: 'Flats Skiff 18', model: 'skiff', kind: 'boat', cls: 'Boats', price: 0, max: 24, acc: 7.5, grip: 1, steer: 1.25, len: 5.6, wid: 2.1, hp: 900, traffic: 0, cols: [0x9fd8e6, 0x1d3f8a, 0xf2efe6, 0x2f6f5e], open: true, seat: [0, 0.85, -0.75] },
  sportfish: { name: 'Conch Republic 38', model: 'sportfish', kind: 'boat', cls: 'Boats', price: 0, max: 26, acc: 5.5, grip: 1, steer: 0.8, len: 11.6, wid: 3.8, hp: 2600, traffic: 0, cols: [0x14233a, 0xf2efe6, 0x0f7a6a, 0x8a1c1c], open: true, seat: [0, 3.45, -0.3], air: 7.2 },
  // the yachts (marina.js sells them, yachts.js builds them, decks.js lets you walk on them)
  bahia: { name: 'Bahía 48', model: 'bahia', kind: 'boat', cls: 'Boats', price: 0, max: 24, acc: 5.2, grip: 1, steer: 0.7, len: 15.2, wid: 4.3, hp: 3400, traffic: 0, cols: [0x14233a, 0xf2efe6, 0x5a6a72, 0x8a1c1c, 0x0f5a5a, 0x1a1a1c], open: true, seat: [0.5, 1.45, 0.42], air: 3.7 },
  azucena: { name: 'Azucena 72', model: 'azucena', kind: 'boat', cls: 'Boats', price: 0, max: 19, acc: 3.2, grip: 1, steer: 0.5, len: 23.4, wid: 5.7, hp: 6000, traffic: 0, cols: [0xf2efe6, 0x14233a, 0x5a6a72, 0x0f5a5a, 0x1a1a1c, 0x6a3a2a], open: true, seat: [0.3, 4.52, 0.32], air: 6.5 },
  leviathan: { name: 'Leviathan 115', model: 'leviathan', kind: 'boat', cls: 'Boats', price: 0, max: 15, acc: 2, grip: 1, steer: 0.34, len: 36, wid: 7.8, hp: 14000, traffic: 0, cols: [0x14233a, 0xf2efe6, 0x5a6a72, 0x1a1a1c, 0x0f5a5a, 0x5a1a22], open: true, seat: [0, 5.76, 2.2], air: 9.9 },
  emperor: { name: 'Sky Emperor', model: 'emperor', kind: 'heli', fly: true, vtol: true, cls: 'Aircraft', price: 0, max: 100, acc: 9, grip: 1, steer: 1, len: 25, wid: 5, hp: 12000, traffic: 0, cols: [0xf0efe9, 0x1a1f2b, 0x3a1030, 0x1f3a34, 0x5a1a22, 0xc9a55a], seat: [0.78, 1.79, 8.95], climb: 10, sink: 9, armor: 0.2 },
};
// the car factory knows how big each car is and where you sit in it
for (const k in VEH) { const z = carSize(VEH[k].model); if (z) { VEH[k].seat = z.seat; VEH[k].len = z.len; VEH[k].wid = z.wid; } }
for (const k in VEH) { VEH[k].id = k; if (RACE_CARS[k]) { VEH[k].max = RACE_CARS[k].top; VEH[k].race = true; } }
// who you can see sitting inside: cars (see-through windows), open cars, bikes, the flyable helicopters
export const seatsShow = (v) => v.kind === 'car' || v.kind === 'bike' || !!v.def.open || !!v.def.fly;
export const TRAFFIC_TYPES = Object.keys(VEH).filter((k) => VEH[k].traffic > 0);
const TRAFFIC_W = TRAFFIC_TYPES.reduce((a, k) => a + VEH[k].traffic, 0);
export function randomTrafficType() {
  let r = Math.random() * TRAFFIC_W;
  for (const k of TRAFFIC_TYPES) { r -= VEH[k].traffic; if (r <= 0) return k; }
  return 'sedan';
}

// interiors (base hangars, garages, offices) are built far outside the map: the map-edge rules don't apply in there,
// or a plane parked in a hangar gets dragged out over the sea
const offMap = (x, z) => x > WORLD.maxX + 500 || x < WORLD.minX - 500 || z > WORLD.maxZ + 500 || z < WORLD.minZ - 500;
const _col = { x: 0, z: 0, nx: 0, nz: 0, hit: 0 };
const _fw = new THREE.Vector3(), _upv = new THREE.Vector3(), _lf = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
const _hip = new THREE.Vector3();
const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1);
let NEXT_ID = 1;
const _dm = new THREE.Matrix4(), _dt = new THREE.Matrix4(), _dr = new THREE.Matrix4();

export class Vehicle {
  constructor(type, x, z, yaw = 0, paint) { this.init(type, x, z, yaw, paint); }
  // an old car off the street becomes the next one (npc.js keeps a pool of them)
  again(type, x, z, yaw, paint) { const c = this.paint, k2 = this.ctrl; for (const k in this) this[k] = undefined; this.paint = c; this.ctrl = k2; this.init(type, x, z, yaw, paint); return this; }
  init(type, x, z, yaw = 0, paint) {
    const d = VEH[type];
    this.id = NEXT_ID++;
    this.type = type; this.def = d;
    this.kind = d.kind;
    this.x = x; this.y = G.map ? Math.max(0, G.map.groundY(x, z)) : 0; this.z = z; this.yaw = yaw;
    this.vx = 0; this.vz = 0; this.vy = 0; this.yawRate = 0;
    this.speed = 0;
    this.health = d.hp; this.maxHealth = d.hp;
    this.paint = (this.paint || new THREE.Color()).set(paint !== undefined ? paint : pick(d.cols));
    this.ctrl = Object.assign(this.ctrl || {}, { throttle: 0, steer: 0, handbrake: false, wheelie: false, stoppie: false });
    this.driver = null;
    this.pitch = 0; this.roll = 0;
    this.wheelie = 0; this.wv = 0; // bike balance angle (+ wheelie, - stoppie)
    this.fallen = 0;
    this.grounded = true;
    this.destroyed = false; this.fireT = 0;
    this.siren = false;
    this.police = !!d.police;
    this.wheelbase = d.len * 0.62;
    this.turret = 0; // tank turret yaw (relative)
    this.rotor = 0;
    this.alt = 0; // heli altitude
    this.static = false;
    this.lastImpact = 0;
    this.horn = 0;
    // collision circles along the length
    const r = d.kind === 'bike' ? 0.45 : d.wid / 2;
    const n = d.kind === 'bike' ? 2 : Math.max(2, Math.round(d.len / d.wid));
    this.circR = r;
    this.circles = [];
    for (let i = 0; i < n; i++) this.circles.push(n === 1 ? 0 : -d.len / 2 + r + (i / (n - 1)) * (d.len - 2 * r));
    if (d.kind === 'bike') { this.bike = bikeInfo(d.model); this.circles = [-0.5, 0.5]; }
    if (d.fly) { this.circles = d.vtol ? [-6.5, -2, 2.5, 7.5] : [-5.8, -3.6, -1.2, 1.2]; this.circR = d.vtol ? 2.5 : 1.15; this.spool = 0; this.grounded = true; }
  }

  // driving stats (power, weight, grip, brakes, gears) incl. Auto Shop upgrades on cars + bikes you own
  get spec() {
    const t = (this.ownedRec && this.ownedRec.tune) || this.tune || null;
    if (this._spec && this._specT === t && (!t || this._specV === t.v)) return this._spec;
    this._specT = t; this._specV = t && t.v;
    return (this._spec = specFor(this.def, t));
  }
  get forwardX() { return Math.sin(this.yaw); }
  get forwardZ() { return Math.cos(this.yaw); }

  update(dt) {
    const d = this.def;
    if (this.bumpT > 0) this.bumpT -= dt;
    if (this.static) return;
    if (this.kind === 'boat') return this.updateBoat(dt);
    if (d.vtol) return vtolStep(this, dt);
    if (this.kind === 'heli') return d.fly ? this.updateFly(dt) : this.updateHeli(dt);
    if (this.kind === 'plane') return this.updatePlane(dt);
    if (this.frozen) { // held on a race grid: you can rev it, it doesn't move
      this.vx = this.vz = 0; this.speed = 0; this.yawRate = 0;
      if (this.kind === 'car') {
        const s = this.spec, t = this.driver ? clamp(this.ctrl.throttle, 0, 1) : 0;
        this.thrEff = t; this.gear = 1;
        this.rpm = (this.rpm || s.idle) + (s.idle + (s.redline * 0.9 - s.idle) * t - (this.rpm || s.idle)) * Math.min(1, dt * 6);
      }
      return;
    }
    if (this.destroyed) {
      this.vx *= Math.exp(-2 * dt); this.vz *= Math.exp(-2 * dt);
      this.x += this.vx * dt; this.z += this.vz * dt;
      this.fireT += dt;
      if (this.fireT < 15 && Math.random() < dt * 8) G.weapons && G.weapons.smoke(this.x, this.y + 1.2, this.z, 1.2, true);
      return;
    }
    const c = this.ctrl;
    if (d.hop) { // hit the switches: WHEELIE pumps the nose, STOPPIE rocks it side to side
      this.hopT = (this.hopT || 0) + dt;
      const on = this.driver && (c.wheelie || c.stoppie);
      const k = Math.min(1, dt * (on ? 8 : 4));
      const tY = c.wheelie ? Math.abs(Math.sin(this.hopT * 7)) * 0.55 : 0, tP = c.wheelie ? -Math.abs(Math.sin(this.hopT * 7)) * 0.16 : 0, tR = c.stoppie ? Math.sin(this.hopT * 6) * 0.13 : 0;
      this.hopY = (this.hopY || 0) + (tY - (this.hopY || 0)) * k; this.hopP = (this.hopP || 0) + (tP - (this.hopP || 0)) * k; this.hopR = (this.hopR || 0) + (tR - (this.hopR || 0)) * k;
      if (on && Math.random() < dt * 3) bus.emit('sound', 'thud', this.x, this.z);
    }
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    const rx = -Math.cos(this.yaw), rz = Math.sin(this.yaw); // driver's right
    let vF = this.vx * fx + this.vz * fz, vR = this.vx * rx + this.vz * rz;
    const thr = (this.driver || this.runaway) && !this.broken ? clamp(c.throttle, -1, 1) : 0;
    // the player's steering wheel turns at a human speed (keys are all-or-nothing), and comes back quicker
    if (this.driver && this.driver.isPlayer) {
      const want = c.steer, cur = this.steerS || 0;
      // (a bike's bars snap over quicker at town speeds: tight turns at junctions)
      const quick = this.kind === 'bike' ? 1 + 1.2 * (1 - clamp((Math.abs(vF) - 6) / 16, 0, 1)) : 1;
      const rate = (Math.abs(want) < Math.abs(cur) || want * cur < 0 ? 6.5 : 3.4) * quick;
      this.steerS = cur + clamp(want - cur, -rate * dt, rate * dt);
    } else this.steerS = c.steer;
    const water = this.y < -0.8;
    const bike = this.kind === 'bike';
    const groundedish = this.grounded && !water && this.fallen <= 0;
    if (groundedish && !bike && G.R.ultra && this.kind === 'car') {
      // Ultra: tyre-slip model (see tirePhysics)
      const res = this.tirePhysics(dt, thr, vF, vR);
      vF = res.vF; vR = res.vR;
    } else if (groundedish && this.kind === 'car') {
      const res = this.carDrive(dt, thr, vF, vR);
      vF = res.vF; vR = res.vR;
    } else if (groundedish) {
      const bs = bike ? this.spec : null; // (a bike's Auto Shop parts)
      const acc = bs ? bs.acc : d.acc;
      const max = (bs ? bs.max : d.max) * (this.health < d.hp * 0.25 ? 0.6 : 1);
      if (thr > 0) {
        if (vF < -0.5) vF += 20 * thr * dt;
        else vF += acc * thr * dt * Math.max(0, 1 - (vF / max) * (vF / max));
      } else if (thr < 0) {
        if (vF > 0.5) vF += (bs ? bs.brake : 22) * thr * dt;
        else if (vF > -max * 0.35) vF += acc * 0.6 * thr * dt;
      } else {
        vF -= Math.sign(vF) * Math.min(Math.abs(vF), (1.2 + Math.abs(vF) * 0.06) * dt);
      }
      if (c.handbrake && !bike) vF -= Math.sign(vF) * Math.min(Math.abs(vF), 9 * dt);
      // steering (bicycle model), less lock at speed. Uses the eased steering (the player's input ramps in like a
      // car's wheel). A bike's sideways grip limits the turn rate: lots of it at town speeds (quick turns at
      // junctions, U-turns), fading to ~1.6 g from 30 m/s (108 km/h) up, so it stays calm flat out
      const av = Math.abs(vF);
      let steerMax = d.steer * (bs ? bs.steerMul : 1) / (1 + av * (bike ? 0.05 : 0.045));
      if (bike && Math.abs(this.wheelie) > 0.15) steerMax *= 0.35;
      const sa = this.steerS * steerMax;
      let target = -(vF / this.wheelbase) * Math.tan(sa);
      const town = bike ? 1 - clamp((av - 14) / 16, 0, 1) : 0; // 1 up to 50 km/h, 0 from 108 km/h
      if (bike && av > 2) { const lat = (15.5 + 12.5 * town) * bs.gripMul / av; target = clamp(target, -lat, lat); }
      this.yawRate = smooth(this.yawRate, target, c.handbrake ? 6 : bike ? 8 + 4 * town : 12, dt);
      // lateral grip (handbrake = drift)
      const grip = c.handbrake && !bike ? d.grip * 0.18 : d.grip * (bs ? bs.gripMul : 1);
      vR *= Math.exp(-grip * dt);
      const sp = Math.abs(vF);
      this.skid = !bike ? clamp(Math.max((Math.abs(vR) - 2.2) / 3, c.handbrake && sp > 5 ? 0.8 : 0, thr < -0.5 && vF > 12 ? 0.6 : 0, thr > 0.85 && sp < 7 && d.acc > 12 ? 0.7 : 0), 0, 1) : 0;
    } else if (water) {
      vF *= Math.exp(-2.5 * dt); vR *= Math.exp(-2.5 * dt); this.yawRate *= Math.exp(-3 * dt);
    } else if (this.fallen > 0) {
      vF *= Math.exp(-1.8 * dt); vR *= Math.exp(-1.8 * dt); this.yawRate *= Math.exp(-3 * dt);
    }
    this.yaw = angWrap(this.yaw + this.yawRate * dt);
    const nfx = Math.sin(this.yaw), nfz = Math.cos(this.yaw), nrx = -Math.cos(this.yaw), nrz = Math.sin(this.yaw);
    this.vx = nfx * vF + nrx * vR; this.vz = nfz * vF + nrz * vR;
    this.speed = vF;
    if (this.kind === 'car') this.drivetrain(dt, vF, thr);
    else if (bike) this.rollWheels(dt, this.fallen > 0 ? vF * 0.3 : vF, this.ctrl.handbrake && thr <= 0);
    // integrate position
    let nx = this.x + this.vx * dt, nz = this.z + this.vz * dt;
    // ground + ramps + water
    const gy = G.map.groundY(nx, nz, this.y);
    this.vy -= 22 * dt;
    let ny = this.y + this.vy * dt;
    if (gy < -1) { // over water
      if (ny < -1.9) { ny = -1.9; this.vy = 0; if (!this.sinking) { this.sinking = true; this.sinkT = 0; bus.emit('splash', this); } }
      this.grounded = false;
    } else if (ny <= gy + 0.02) {
      if (!this.grounded && this.vy < -6) { this.damage(Math.max(0, -this.vy - 8) * 30, null); bus.emit('land', this, -this.vy); }
      // ramps launch: keep vertical speed from the slope (curbs just snap)
      const up = G.map.raisedAt(nx, nz), onRamp = G.map.rampAt(nx, nz) || (up && this.kind !== 'boat' && Math.abs(vF) > 27 && up.br.style === 'deco');
      this.slope = up ? -Math.atan((deckAt(up.br, nx + 1.5) - deckAt(up.br, nx - 1.5)) / 3 * nfx) : 0; // nose up going up the bridge
      const slopeVy = onRamp ? (gy - this.y) / Math.max(dt, 1e-3) : 0;
      ny = gy; this.vy = Math.max(0, Math.min(slopeVy, 14)); this.grounded = true;
    } else {
      const prevG = this.grounded;
      this.grounded = ny - gy < 0.25 && this.vy <= 0.5;
      if (this.grounded) { ny = gy; this.vy = 0; }
      if (prevG && !this.grounded) this.airT = 0;
    }
    if (!this.grounded && gy > -1) this.airT = (this.airT || 0) + dt; else if (this.grounded) { if (this.airT > 0.4) bus.emit('airtime', this, this.airT); this.airT = 0; }
    if (this.sinking) { this.sinkT += dt; if (this.sinkT > 2.5 && !this.destroyed) { this.health = 0; this.destroyed = true; bus.emit('sunk', this); } }
    // static collision (circles)
    let impact = 0;
    for (let i = 0; i < this.circles.length; i++) {
      const off = this.circles[i];
      const cx = nx + nfx * off, cz = nz + nfz * off;
      if (G.city.collideCircle(cx, cz, this.circR, ny + 0.3, _col)) {
        nx += _col.x - cx; nz += _col.z - cz;
        const vn = this.vx * _col.nx + this.vz * _col.nz;
        if (vn < 0) {
          this.vx -= vn * 1.25 * _col.nx; this.vz -= vn * 1.25 * _col.nz;
          impact = Math.max(impact, -vn);
          if (-vn > 4 && this.kind === 'car') this.carImpact(cx - _col.nx * this.circR, cz - _col.nz * this.circR, _col.nx, _col.nz, -vn);
          // a glancing hit at the nose spins the car a bit
          const side = _col.nx * nrx + _col.nz * nrz;
          this.yawRate += side * Math.sign(off) * -vn * 0.08;
          this.r = (this.r || 0) + side * Math.sign(off) * -vn * 0.08;
        }
      }
    }
    if (impact > 5) this.crash(impact, null);
    this.x = nx; this.y = ny; this.z = nz;
    // visuals: body pitch on accel/brake, roll in corners
    const accel = (vF - (this.lastVF || 0)) / Math.max(dt, 1e-3);
    this.lastVF = vF;
    if (bike) {
      this.updateWheelie(dt, thr, vF);
      const lean = clamp(-this.yawRate * Math.abs(vF) * 0.075, -0.75, 0.75);
      this.roll = this.fallen > 0 ? smooth(this.roll, 1.45 * Math.sign(this.roll || 1), 6, dt) : smooth(this.roll, lean, 8, dt);
      this.pitch = smooth(this.pitch, this.slope || 0, 9, dt);
    } else {
      const rk = this.kind === 'car' ? this.spec.rollMul : 1;
      this.pitch = smooth(this.pitch, clamp(-accel * 0.0055, -0.075, 0.075) + (this.slope || 0), this.slope ? 9 : 5, dt);
      this.roll = smooth(this.roll, clamp(this.yawRate * vF * 0.011 * rk, -0.09 * rk, 0.09 * rk), 4.5, dt);
      if (!this.grounded) this.pitch = smooth(this.pitch, clamp(-this.vy * 0.03, -0.35, 0.35), 3, dt);
    }
    if (this.health < this.maxHealth * 0.3 && Math.random() < dt * (this.health < this.maxHealth * 0.12 ? 10 : 3)) G.weapons && G.weapons.smoke(this.x + fx * this.def.len * 0.35, this.y + 1.0, this.z + fz * this.def.len * 0.35, 0.6, this.health < this.maxHealth * 0.12);
    if (this.health <= 0 && !this.destroyed) this.breakdown(dt);
    if (this.horn > 0) this.horn -= dt;
    // tyre marks + smoke
    if (G.skids && this.kind === 'car' && this.grounded && !water && (this.skid || 0) > 0.3 && Math.abs(vF) > 1) {
      const lx = this.def.wid / 2 - 0.3, rz = -this.def.len * 0.3;
      const cs = Math.cos(this.yaw), sn = Math.sin(this.yaw);
      const wx1 = this.x + cs * lx + sn * rz, wz1 = this.z - sn * lx + cs * rz;
      const wx2 = this.x - cs * lx + sn * rz, wz2 = this.z + sn * lx + cs * rz;
      G.skids.add(this, wx1, wz1, wx2, wz2, this.y);
      if (Math.random() < this.skid * dt * 14 && G.quality.name !== 'Low' && (this === G.player.vehicle || this.skid > 0.5 && G.nearestPlayerD2(this.x, this.z) < 2500)) { const me = this === G.player.vehicle; G.weapons.emit(wx1, this.y + 0.3, wz1, (Math.random() - 0.5), 1, (Math.random() - 0.5), me ? 1.4 : 0.9, me ? 0.9 : 0.5, 0.85, 0.85, 0.85, me ? 0.35 : 0.2, -0.3, me ? 1.8 : 1); }
      if (this.driver && this.driver.isPlayer && Math.random() < dt * 4) bus.emit('sound', 'skid', this.x, this.z);
    } else this.skidLast = null;
  }

  // a car hit at a point: dent there, and a hard hit next to a wheel can rip it off
  carImpact(wx, wz, nx, nz, speed) {
    this.dentWorld(wx, this.y + 0.65, wz, nx, 0, nz, speed);
    if (speed < 13) return;
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw), dx = wx - this.x, dz = wz - this.z;
    const lx = dx * c - dz * s, lz = dx * s + dz * c;
    for (const w of wheelSet(this.def.model)) {
      if (Math.hypot(w.pivot[0] - lx, w.pivot[2] - lz) < 1.1 && Math.random() < (speed - 13) / 14) {
        this.breakPart((w.front ? 'F' : 'R') + (w.left ? 'L' : 'R'), speed);
        break;
      }
    }
  }

  // ------------------------------------------------------------ cars: power, weight, grip and brakes from carSpec()
  driveAccel(vF, thr) {
    const s = this.spec;
    if (this.shiftT > 0) return 0; // no drive while the clutch is in
    return Math.min(s.trac, s.pm / Math.max(Math.abs(vF), 2)) * s.accelMul * thr * (this.health < this.def.hp * 0.25 ? 0.6 : 1);
  }
  // longitudinal acceleration for the throttle/brake input (drag and rolling resistance included)
  longAccel(vF, thr, handbrake) {
    const s = this.spec, av = Math.abs(vF), sg = Math.sign(vF);
    const drag = s.c2 * vF * av + 0.15 * sg;
    // ordinary traffic drives defensively (brakes harder than the stats) so it doesn't pile up at lights
    const bk = s.brake * 9.81 * (this.driver && !this.driver.isPlayer && !this.racer ? 1.7 : 1);
    let a;
    if (thr > 0) a = vF < -0.5 ? bk * thr : this.driveAccel(vF, thr) - drag;
    else if (thr < 0) a = vF > 0.5 ? -(bk * -thr) - drag : vF > -s.top * 0.22 ? 3.4 * thr - drag : -drag;
    else a = -(drag + sg * (0.3 + av * 0.012)); // coasting: drag + engine braking
    if (handbrake) a -= sg * 7.5;
    return a;
  }
  carDrive(dt, thr, vF, vR) {
    const s = this.spec, d = this.def, c = this.ctrl;
    const a = this.longAccel(vF, thr, c.handbrake);
    // braking / coasting stops at zero instead of flipping the direction
    const nv = vF + a * dt;
    const slowing = thr < 0 ? vF > 0.5 : thr > 0 ? vF < -0.5 : true;
    vF = slowing && nv * vF < 0 ? 0 : nv;
    const av = Math.abs(vF);
    // steering with less lock at speed; the tyres only give so much sideways grip (past that you understeer)
    const steerMax = d.steer * s.steerMul / (1 + av * 0.045);
    let target = -(vF / this.wheelbase) * Math.tan(this.steerS * steerMax);
    const wet = this.driver && this.driver.isPlayer && G.weather ? G.weather.grip : 1; // wet roads slide a bit more
    const latMax = s.grip * 9.81 * (c.handbrake ? 1.35 : 1.05) * wet;
    if (av > 2) target = clamp(target, -latMax / av, latMax / av);
    const yk = 11 * clamp(1250 / s.mass, 0.55, 1.25); // heavier cars take longer to turn in
    this.yawRate = smooth(this.yawRate, target, c.handbrake ? 5 : yk, dt);
    let gripK = wet;
    if (this.lostWheels && this.lostWheels.size) {
      // scraping on a bare hub: less grip, lots of drag, it pulls towards the missing corner, sparks
      gripK *= Math.pow(0.65, this.lostWheels.size);
      vF -= Math.sign(vF) * Math.min(Math.abs(vF), 3.2 * this.lostWheels.size * dt);
      for (const k of this.lostWheels) this.yawRate += (k[1] === 'L' ? 1 : -1) * Math.min(av, 18) * 0.01 * dt * 60 * 0.02;
      if (av > 3 && Math.random() < dt * 25 && G.weapons) G.weapons.emit(this.x, this.y + 0.2, this.z, (Math.random() - 0.5) * 3, 2, (Math.random() - 0.5) * 3, 0.5, 1, 0.8, 0.3, 0.1, 0.25, -6, 0.6);
    }
    vR *= Math.exp(-(c.handbrake ? s.grip * 1.5 : s.grip * 7.4 * gripK) * dt);
    const spin = thr > 0.85 && av < 12 && s.pm / Math.max(av, 2) > s.trac * 1.3 ? 0.7 : 0;
    this.skid = clamp(Math.max((Math.abs(vR) - 2.2) / 3, c.handbrake && av > 5 ? 0.8 : 0, thr < -0.5 && vF > 12 ? 0.6 : 0, spin), 0, 1);
    return { vF, vR };
  }
  // automatic gearbox: gear, revs, shift pauses (used by the physics and the engine sound), wheel spin + steer angle
  drivetrain(dt, vF, thr) {
    const s = this.spec, n = s.gears, v = Math.abs(vF);
    if (this.gear === undefined) { this.gear = 1; this.rpm = s.idle; this.shiftT = 0; this.spinF = 0; this.spinR = 0; }
    const gTop = (i) => s.top * 1.03 * Math.pow(i / n, 0.8);
    if (this.shiftT > 0) this.shiftT -= dt;
    else if (vF > 0 && this.gear < n && v > gTop(this.gear) * 0.97 && thr > 0.2) { this.gear++; this.shiftT = s.shift; this.shifted = 1; }
    else if (this.gear > 1 && v < gTop(this.gear - 1) * 0.6) { this.gear--; this.shiftT = s.shift * 0.4; }
    let want = s.idle + (s.redline - s.idle) * clamp(v / gTop(this.gear), 0, 1.02);
    if (this.gear === 1 && thr > 0.1 && v < gTop(1) * 0.4) want = Math.max(want, s.idle + (s.redline - s.idle) * (0.3 + 0.3 * thr)); // slipping the clutch off the line
    if ((this.skid || 0) > 0.5 && thr > 0.5) want = Math.max(want, s.redline * 0.88); // wheelspin
    if (this.shiftT > 0 && this.gear > 1) want *= 0.8;
    if (vF < -0.5) want = s.idle + (s.redline - s.idle) * clamp(v / (s.top * 0.22), 0, 1);
    if (!this.driver && !this.runaway) want = 0; // engine off
    this.rpm += (Math.min(want, s.redline * 1.01) - this.rpm) * Math.min(1, dt * (this.shiftT > 0 ? 16 : 8));
    this.reverse = vF < -0.5;
    this.thrEff = thr;
    // wheels: spin from road speed (driven wheels spin up in a burnout, rears lock on the handbrake)
    if (!this.wheelR) { const ws = wheelSet(this.def.model); this.wheelR = (ws[0] && ws[0].r) || 0.34; }
    const burn = (this.skid || 0) > 0.5 && thr > 0.5 && v < 12 ? 14 : 0;
    const rearDriven = s.drive !== 'FWD';
    this.spinF = (this.spinF + (vF + (rearDriven ? 0 : burn)) * dt / this.wheelR) % (Math.PI * 2);
    this.spinR = this.ctrl.handbrake ? this.spinR : (this.spinR + (vF + (rearDriven ? burn : 0)) * dt / this.wheelR) % (Math.PI * 2);
    this.steerVis = -this.steerS * Math.min(0.6, this.def.steer * 0.85);
  }

  // wheels turn with the road (bikes, and other players' cars + bikes whose physics run on their screen)
  rollWheels(dt, vF, lockRear = false) {
    if (!this.wheelR) { const ws = wheelSet(this.def.model); this.wheelR = (ws[0] && ws[0].r) || 0.34; }
    const a = vF * dt / this.wheelR;
    this.spinF = ((this.spinF || 0) + a) % (Math.PI * 2);
    if (!lockRear) this.spinR = ((this.spinR || 0) + a) % (Math.PI * 2);
  }

  // ------------------------------------------------------------ Ultra car physics
  // Two-axle "bicycle" model with slip angles, saturating tyres, weight transfer and yaw inertia.
  // Handbrake drops rear grip (drifts), strong cars can kick the tail out, a light stability assist keeps it fun.
  tirePhysics(dt, thr, vF, vR) {
    const d = this.def, c = this.ctrl, sp = this.spec;
    const L = this.wheelbase, a = L * 0.47, b = L * 0.53;
    const mu = sp.grip, g = 9.81;
    const Cs = (mu * g) / 0.13;
    const Iz = (a * a + b * b) * 0.55 * Math.sqrt(sp.mass / 1250); // heavier cars rotate more lazily
    let vL = -vR, r = this.r || 0;
    const steerMax = d.steer * sp.steerMul / (1 + Math.abs(vF) * 0.032);
    const delta = -this.steerS * steerMax;
    const n = 4, h = dt / n;
    let dyaw = 0, slip = 0, spin = 0;
    for (let i = 0; i < n; i++) {
      let ax = this.longAccel(vF, thr, c.handbrake);
      const slowing = thr < 0 ? vF > 0.5 : thr > 0 ? vF < -0.5 : true;
      if (slowing && (vF + ax * h) * vF < 0) ax = -vF / h;
      if (vF < 3) {
        // parking speeds: plain kinematic steering
        vF += ax * h;
        const rk = (vF * Math.tan(delta)) / L;
        r += (rk - r) * Math.min(1, 14 * h);
        vL *= Math.exp(-10 * h);
      } else {
        const af = Math.atan2(vL + r * a, vF) - delta;
        const ar = Math.atan2(vL - r * b, vF);
        const wt = clamp(ax * 0.025, -0.14, 0.14);
        const Nf = 0.5 - wt, Nr = 0.5 + wt;
        const powerSlide = thr > 0.9 && vF < 14 && sp.drive !== 'FWD' && sp.pm / Math.max(vF, 2) > sp.trac * 1.2 ? 0.82 : 1;
        const rearMu = c.handbrake ? 0.36 : powerSlide;
        const Ff = clamp(-Cs * Nf * af, -mu * g * Nf, mu * g * Nf);
        const Fr = clamp(-Cs * Nr * ar, -mu * g * Nr * rearMu, mu * g * Nr * rearMu);
        const cd = Math.cos(delta), sd = Math.sin(delta);
        vF += (ax - Ff * sd + r * vL) * h;
        vL += (Ff * cd + Fr - r * vF) * h;
        r += ((a * Ff * cd - b * Fr) / Iz) * h;
        if (!c.handbrake) { // stability assist pulls the yaw rate toward what the wheels ask for
          const lim = (mu * g) / Math.max(vF, 1);
          const rk = clamp((vF * Math.tan(delta)) / L, -lim, lim);
          r += (rk - r) * Math.min(1, 1.5 * h);
        }
        slip = Math.max(slip, Math.abs(ar), Math.abs(af) * 0.6);
      }
      dyaw += r * h;
    }
    if (thr > 0.85 && Math.abs(vF) < 9 && sp.pm / Math.max(Math.abs(vF), 2) > sp.trac * 1.3) spin = 0.7; // burnout
    this.r = r;
    this.yawRate = dyaw / dt;
    this.skid = clamp(Math.max((slip - 0.11) / 0.18, spin, c.handbrake && vF > 5 ? 0.8 : 0, thr < -0.5 && vF > 12 ? 0.6 : 0), 0, 1);
    return { vF, vR: -vL };
  }

  // ------------------------------------------------------------ bike balance physics
  updateWheelie(dt, thr, vF) {
    const d = this.def, c = this.ctrl;
    let th = this.wheelie, w = this.wv;
    const T = Math.max(0, thr), B = Math.max(0, -thr);
    const LB = c.wheelie && this.driver && this.grounded, LF = c.stoppie && this.driver && this.grounded;
    let torque = 0;
    if (this.fallen > 0 || !this.grounded) { this.wheelie = smooth(th, 0, 3, dt); this.wv = 0; return; }
    if (th > 0 || (LB && vF > -0.5)) {
      // inverted pendulum about the rear axle: balanced at d.bal
      torque -= d.gk * Math.cos(th + (Math.PI / 2 - d.bal));
      // tuned so the front rises over ~1 s: enough time to react on a touch screen
      if (LB) torque += d.lift * (0.3 + 0.5 * T);
      if (T > 0 && th > 0.05) torque += d.lift * 0.15 * T;
      if (B > 0) torque -= 9 * B;
      if (LF) torque -= d.lift * 0.6;
      torque -= w * (d.damp + 1.2);
      w += torque * dt; th += w * dt;
      if (th <= 0) { th = 0; if (w < -2.5) bus.emit('bikeLand', this, -w); w = 0; }
      if (th > d.bal + d.margin) { this.crashOff(-1); return; }
    } else if (th < 0 || (LF && vF > 3)) {
      // stoppie: pendulum about the front axle; needs speed
      const balS = 0.95;
      torque += 6.5 * Math.cos(-th + (Math.PI / 2 - balS));
      if (LF) torque -= (d.lift * 0.9) * (0.4 + 0.6 * Math.min(1, B + 0.5)) * (vF > 1.5 ? 1 : 0.2);
      if (T > 0) torque += 6 * T;
      if (LB) torque += d.lift * 0.5;
      torque -= w * d.damp;
      w += torque * dt; th += w * dt;
      if (LF && vF > 0) { const s = Math.min(vF, 7 * dt); this.vx -= Math.sin(this.yaw) * s; this.vz -= Math.cos(this.yaw) * s; }
      if (th >= 0) { th = 0; w = 0; }
      if (th < -(balS + 0.38)) { this.crashOff(1); return; }
    }
    this.wheelie = th; this.wv = w;
  }

  crashOff(dir) {
    // rider goes flying, bike falls over
    this.wheelie = 0; this.wv = 0;
    this.fallen = 1;
    this.roll = Math.random() < 0.5 ? 0.3 : -0.3;
    const drv = this.driver;
    if (drv) bus.emit('bikeCrash', this, drv, dir);
  }

  crash(impact, other) {
    if (this.destroyed) return;
    this.damage(Math.max(0, impact - 5) * 22, other && other.driver);
    // nobody at the wheel (shot driver): a hard hit sometimes finishes the engine off. Sometimes it just stops.
    if (this.corpse && impact > 11 && !this.broken && !this.boomRolled) { this.boomRolled = true; if (Math.random() < 0.35) this.health = 0; }
    if (this.runaway && impact > 7) this.runaway.t = Math.min(this.runaway.t, 0.3); // the foot slips off the pedal
    bus.emit('crash', this, impact, other);
    if (this.kind === 'bike' && impact > 9 && this.driver) this.crashOff(1);
  }

  damage(amount, by) {
    if (this.destroyed || amount <= 0) return;
    this.health -= amount * (this.def.armor || 1);
    if (by) this.lastHitBy = by;
    if (this.health <= 0) { this.health = 0; }
  }

  explode() {
    if (this.destroyed) return;
    this.destroyed = true; this.health = 0;
    this.paint.setRGB(0.12, 0.11, 0.1);
    this.vy = 6;
    if (G.weapons) G.weapons.explode(this.x, this.y + 0.8, this.z, 8, 140, this.lastHitBy || null);
    bus.emit('vehicleDestroyed', this);
  }

  // ------------------------------------------------------------ aeroplanes (forces + attitude in flight.js)
  updatePlane(dt) {
    initPlane(this);
    if (this.destroyed) {
      if (!this.grounded) {
        this.vel.y -= 16 * dt; this.x += this.vel.x * dt; this.y += this.vel.y * dt; this.z += this.vel.z * dt;
        this.roll += dt * 1.4; this.pitch = Math.min(1.2, this.pitch + dt * 0.7);
        const gy = Math.max(-1.6, G.map.groundY(this.x, this.z, this.y));
        if (this.y <= gy) { this.y = gy; this.grounded = true; this.vel.set(0, 0, 0); if (G.weapons) G.weapons.explode(this.x, this.y + 1, this.z, 10, 160, null); }
      }
      this.fireT += dt;
      if (this.fireT < 25 && Math.random() < dt * 8 && G.weapons) G.weapons.smoke(this.x, this.y + 1.5, this.z, 1.8, true);
      return;
    }
    if (this.frozen) { // lined up on a plane race grid: brakes on, you can spin the prop up
      this.vel.set(0, 0, 0); this.speed = 0;
      this.thr = clamp(this.thr + (this.driver && this.ctrl.throttle > 0 ? dt : -dt) * 0.8, 0, 1);
      this.rotor += dt * (5 + this.thr * 55);
      return;
    }
    flightStep(this, dt);
    if (this.destroyed) return;
    // the edge of the map turns you around
    const m = 40;
    if (!offMap(this.x, this.z) && (this.x < WORLD.minX + m || this.x > WORLD.maxX - m || this.z < WORLD.minZ + m || this.z > WORLD.maxZ - m)) {
      this.x = clamp(this.x, WORLD.minX + m, WORLD.maxX - m); this.z = clamp(this.z, WORLD.minZ + m, WORLD.maxZ - m);
      const cx = -this.x, cz = -this.z, l = Math.hypot(cx, cz) || 1, sp = Math.hypot(this.vel.x, this.vel.z);
      this.vel.x = cx / l * sp; this.vel.z = cz / l * sp;
      this.q.premultiply(new THREE.Quaternion().setFromAxisAngle(_up, angWrap(Math.atan2(cx, cz) - this.yaw)));
    }
    this.planeCollisions();
    if (this.health <= 0) { if (!this.grounded && !this.broken) { this.broken = true; bus.emit('vehicleBroken', this); } this.breakdown(dt); }
  }
  // fuselage + wingtips against buildings, poles, the guideway: wings snap off, noses dent, fast hits are fatal
  planeCollisions() {
    const a = AERO[this.type] || AERO.cessna, q = this.q;
    _fw.set(0, 0, 1).applyQuaternion(q); _upv.set(0, 1, 0).applyQuaternion(q); _lf.set(1, 0, 0).applyQuaternion(q);
    const V = this.vel.length();
    const pts = this.circles.map((off) => [0, a.wy * 0.6, off, null]);
    for (const [s, part] of [[1, 'wingL'], [-1, 'wingR']]) if (this.parts[part]) { pts.push([s * a.span * 0.46, a.wy, 0.2, part]); pts.push([s * a.span * 0.25, a.wy, 0.2, part]); }
    for (const [lx, ly, lz, part] of pts) {
      const px = this.x + _lf.x * lx + _upv.x * ly + _fw.x * lz, py = this.y + _lf.y * lx + _upv.y * ly + _fw.y * lz, pz = this.z + _lf.z * lx + _upv.z * ly + _fw.z * lz;
      if (py < G.map.groundY(px, pz, py) + 0.3 && part && !this.grounded && V > 12) { if (!this.easyT || this.easyT < G.t - 0.2) this.hitWing(part, V * 0.7); continue; } // wingtip into the ground
      if (!G.city.collideCircle(px, pz, part ? 0.5 : this.circR, py - 0.5, _col)) continue;
      const vn = -(this.vel.x * _col.nx + this.vel.z * _col.nz);
      if (vn > (part ? 999 : 46) && !this.grounded) { this.crashPlane(false); return; }
      this.x += _col.x - px; this.z += _col.z - pz;
      if (part) { if (V > 9) this.hitWing(part, V); if (vn > 0) this.shove(_col.nx * vn * 0.7, _col.nz * vn * 0.7, 0.9); continue; } // a wing glances off and swings you clear
      if (vn > 0) {
        this.shove(_col.nx * vn * 1.3, _col.nz * vn * 1.3, 0.7);
        if (vn > 3) { this.damage(vn * vn * 1.1, null); this.dentWorld(px, py, pz, _col.nx, 0, _col.nz, vn); bus.emit('crash', this, vn, null); }
      }
    }
  }
  shove(x, z, keep) { this.vel.x += x; this.vel.z += z; if (this.easyT > G.t - 0.2 && this.ev !== undefined) { this.kx += x; this.kz += z; this.ev *= keep; } } // (kx, ev: flight.js, easy)
  // wings take a beating before they go: a scrape at taxi speed is nothing, it takes several real knocks to lose one
  hitWing(part, speed) {
    initPlane(this); if (!this.parts[part] || G.t < (this.wingT || 0)) return;
    const W = this.wingHp || (this.wingHp = { wingL: 1, wingR: 1 }), k = clamp((speed - 24) / 130, 0, 0.45); this.wingT = G.t + 0.7;
    this.damage(Math.max(4, speed * 0.7), null); this.jolt(clamp(speed / 60, 0.15, 0.8), part === 'wingL' ? 1 : -1, 0, 0); bus.emit('sound', 'crash', this.x, this.z); if (!k) return;
    W[part] -= k; if (W[part] <= 0) this.breakPart(part, speed); else if (W[part] < 0.5 && this.driver && this.driver.isPlayer) G.ui.toast(`Your ${part === 'wingL' ? 'left' : 'right'} wing won't take much more of that`);
  }
  crashPlane(water) {
    if (this.destroyed) return;
    this.destroyed = true; this.health = 0; this.fireT = 0; this.thr = 0;
    this.paint.setRGB(0.12, 0.11, 0.1);
    const gy = G.map.groundY(this.x, this.z, this.y);
    this.grounded = this.y <= Math.max(gy, -1.2) + 1;
    if (this.vel) { if (water) this.vel.multiplyScalar(0.2); if (this.grounded) this.vel.set(0, 0, 0); }
    if (water) bus.emit('splash', this);
    if (G.weapons && !water) G.weapons.explode(this.x, this.y + 1.2, this.z, Math.min(16, 7 + this.def.len * 0.2), 200, this.lastHitBy || null);
    bus.emit('vehicleDestroyed', this);
  }
  toggleGear() {
    initPlane(this);
    if (this.grounded && this.gearDown) { G.ui && G.ui.toast("Can't raise the landing gear on the ground"); return; }
    if (this.gearOk === false) { G.ui && G.ui.toast('The landing gear is wrecked'); return; }
    this.gearDown = !this.gearDown; this.gearMan = true;
    bus.emit('sound', 'cardoor', this.x, this.z);
    if (this.driver && this.driver.isPlayer) G.ui.toast(this.gearDown ? '🛬 Gear down' : '🛫 Gear up');
  }

  // ------------------------------------------------------------ damage: dents, parts that break off, the bump, the breakdown
  // world contact point + direction pointing INTO the vehicle
  dentWorld(wx, wy, wz, nx, ny, nz, speed) {
    if (speed < 3.5) return;
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw), dx = wx - this.x, dz = wz - this.z;
    const lx = dx * c - dz * s, lz = dx * s + dz * c, ly = wy - this.y;
    const dlx = nx * c - nz * s, dlz = nx * s + nz * c;
    this.addDent(lx, ly, lz, dlx, ny, dlz, clamp((speed - 3) * 0.022, 0.03, 0.42));
    this.jolt(Math.min(1, speed / 18), dlx, ny, dlz);
  }
  addDent(lx, ly, lz, nx, ny, nz, depth) {
    const D = this.dents || (this.dents = []);
    // stack onto a nearby dent instead of piling up hundreds
    const near = D.find((d) => Math.hypot(d.p[0] - lx, d.p[1] - ly, d.p[2] - lz) < 0.6);
    if (near) near.depth = Math.min(0.5, near.depth + depth * 0.6);
    else { D.push({ p: [lx, ly, lz], n: [nx, ny, nz], depth }); if (D.length > 14) D.shift(); }
    this.dentVer = (this.dentVer || 0) + 1;
  }
  // a visible thump: the body rocks away from the hit, the camera shakes if it's you
  jolt(k, dx = 0, dy = 0, dz = -1) {
    this.bumpT = 0.45; this.bumpK = k; this.bumpX = dx; this.bumpZ = dz;
    if (this.driver && this.driver.isPlayer && G.weapons) G.weapons.shake = Math.max(G.weapons.shake, k * 0.55);
  }
  // wings (planes) and wheels (cars) come off and fly away as debris
  breakPart(part, speed = 10) {
    if (this.kind === 'plane') {
      initPlane(this);
      if (!this.parts[part]) return;
      this.parts[part] = false;
      const pp = planeParts(this.def.model), s = part === 'wingL' ? 1 : -1, a = AERO[this.type] || AERO.cessna;
      _lf.set(1, 0, 0).applyQuaternion(this.q);
      G.vehicles.addDebris({ key: this.def.model + ':' + part, geo: pp[part], color: this.paint.clone(), x: this.x, y: this.y, z: this.z, q: this.q.clone(),
        vx: this.vel.x * 0.7 + _lf.x * s * 6, vy: this.vel.y * 0.7 + 4, vz: this.vel.z * 0.7 + _lf.z * s * 6, spin: [Math.random() * 4 - 2, Math.random() * 3, s * 5] });
      this.damage(Math.min(this.health - 1, this.maxHealth * 0.25), null);
      this.jolt(1, s, 0, 0);
      bus.emit('sound', 'crash', this.x, this.z);
      if (this.driver && this.driver.isPlayer) G.ui.bigText(part === 'wingL' ? 'LEFT WING GONE' : 'RIGHT WING GONE', '#ff3b3b', 'Keep it in the air!');
      void a;
      return;
    }
    if (this.kind !== 'car') return;
    const L = this.lostWheels || (this.lostWheels = new Set());
    if (L.has(part)) return;
    const w = wheelSet(this.def.model).find((x) => x.key.endsWith(part) || (x.front === (part[0] === 'F') && x.left === (part[1] === 'L')));
    if (!w) return;
    L.add(part);
    const c = Math.cos(this.yaw), sn = Math.sin(this.yaw);
    const wx = this.x + w.pivot[0] * c + w.pivot[2] * sn, wz = this.z - w.pivot[0] * sn + w.pivot[2] * c;
    const sx = (w.left ? 1 : -1);
    G.vehicles.addDebris({ key: w.key, geo: w.geo, color: this.paint.clone(), x: wx, y: this.y + w.pivot[1], z: wz, q: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, this.yaw, 0)),
      vx: this.vx * 0.8 + sx * c * 4, vy: 3 + Math.random() * 2, vz: this.vz * 0.8 - sx * sn * 4, spin: [9, 0, Math.random() * 2] });
    this.damage(60, null);
    bus.emit('sound', 'crash', this.x, this.z);
  }
  // as good as new: wheels back on, no dents, engine running
  mend(health = this.maxHealth) {
    if (this.lostWheels) this.lostWheels.clear(); if (this.dents && this.dents.length) { this.dents.length = 0; this.dentVer = (this.dentVer || 0) + 1; }
    this.health = Math.max(this.health, health); this.broken = false; this.boomT = undefined; this.fireT = 0; this.destroyed = false;
  }
  // health hits zero: the engine dies, it smokes and blinks red for 10 seconds, then it goes up
  breakdown(dt) {
    if (this.destroyed || this.health > 0) return;
    if (this.racing) { this.health = this.maxHealth * 0.3; return; } // (races.js: a race car limps on, it doesn't blow up)
    if (this.boomT === undefined) {
      this.broken = true; this.boomT = 10;
      bus.emit('vehicleBroken', this);
      if (this.driver && this.driver.isPlayer) G.ui.bigText('WARNING!', '#ff3b3b', 'It\'s going to blow: get out!');
    }
    this.boomT -= dt;
    if (Math.random() < dt * 9 && G.weapons) G.weapons.smoke(this.x, this.y + 1.2, this.z, 1.1, true);
    if (this.boomT <= 0) { if (this.kind === 'plane') this.crashPlane(false); else this.explode(); }
  }

  // ------------------------------------------------------------ helicopters you fly (def.fly): an arcade hover model
  // The stick flies you forward / back (the nose dips) and turns you. PULL UP (Shift) climbs, DIVE (Space) comes down,
  // let go of both and it holds its height. The rotor spools up before it lifts. The skids rest on the ground, on
  // roofs and on the water; the fuselage and the rotor disc hit buildings. It flares by itself just above the ground,
  // so landings are soft unless it's falling (shot down, or nobody's flying it).
  updateFly(dt) {
    const d = this.def, c = this.ctrl;
    if (this.frozen) { this.vx = this.vz = this.vy = 0; this.speed = 0; this.rotor += dt * this.spool * 30; this.spool = Math.max(0, this.spool - dt / 5); return; } // on a lift
    const pilot = !!this.driver && !this.broken && !this.destroyed;
    if (pilot || this.auto) this.spool = Math.min(1, this.spool + dt / 2.4);
    else if (this.grounded || this.destroyed) this.spool = Math.max(0, this.spool - dt / 7);
    this.rotor += dt * (this.spool * 30 + (this.broken && !this.grounded ? 12 : 0));
    if (this.destroyed) {
      if (!this.grounded) {
        this.vy -= 15 * dt; this.x += this.vx * dt; this.y += this.vy * dt; this.z += this.vz * dt; this.yaw += dt * 3;
        const f = this.flyFloor();
        if (this.y <= f) { this.y = f; this.vy = 0; this.vx *= 0.3; this.vz *= 0.3; this.grounded = true; }
      }
      this.fireT += dt;
      if (this.fireT < 25 && Math.random() < dt * 8 && G.weapons) G.weapons.smoke(this.x, this.y + 1.6, this.z, 1.6, true);
      return;
    }
    let fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), lx = Math.cos(this.yaw), lz = -Math.sin(this.yaw); // forward, local +x
    let vF = this.vx * fx + this.vz * fz, vL = this.vx * lx + this.vz * lz;
    let thr = 0, steer = 0, up = 0;
    if (this.auto) [thr, steer, up] = this.autoPilot(vF);
    else if (pilot) { thr = clamp(c.throttle, -1, 1); steer = clamp(c.steer, -1, 1); up = (c.wheelie ? 1 : 0) - (c.stoppie ? 1 : 0); }
    const lift = this.spool > 0.78 && !this.broken; const hands = pilot && !this.auto && this.driver.isPlayer;
    const floor = this.flyFloor(), h = this.y - floor;
    // up / down
    if (this.broken && !this.grounded) this.vy -= 11 * dt; // the engine's gone: it autorotates down, hard
    else {
      let want = !lift ? (this.grounded ? 0 : -6) : !pilot && !this.auto ? -3.5 : up > 0 ? d.climb * (hands ? 1.05 + 0.3 * clamp(vF / 25, 0, 1) : 1) : up < 0 ? -(this.auto ? 22 : d.sink) : 0;
      if (want < 0) want = Math.max(want, -(1.6 + h * 0.85)); // the flare
      if (this.grounded && want < 0) want = 0;
      this.vy = smooth(this.vy, want, this.grounded ? 6 : 2.2, dt);
    }
    // forward / turn: in the air the velocity follows the nose; on the skids it doesn't roll
    if (!this.grounded) {
      const top = d.max * (thr >= 0 ? 1 : 0.35) * (lift ? 1 : 0.3);
      if (hands) { // it goes where the disc is tilted: lean on it and it gathers way, let go and it flares and stops in a hover
        const tilt = Math.tan(this.pitch), k = FLY_ACC * Math.tan(FLY_TILT) / (d.max * d.max * 1.25); vF += (FLY_ACC * tilt * (lift ? 1 : 0.4) - k * vF * Math.abs(vF) - vF * (thr ? 0.03 : 0.22)) * dt; if (vF < -top && thr < 0) vF = smooth(vF, -top, 2, dt);
        vL = smooth(vL, 0, 0.55 + 0.5 * clamp(Math.abs(vF) / 20, 0, 1), dt); // it slides out of a turn a little
      } else { vF = smooth(vF, thr * top, thr ? 0.75 : 0.5, dt); vL = smooth(vL, 0, 1.4, dt); }
      const turn = this.broken ? 3 : -steer * (1.45 - 0.55 * clamp(Math.abs(vF) / d.max, 0, 1));
      this.yawRate = smooth(this.yawRate, turn, this.broken ? 1.2 : 4, dt);
    } else {
      vF = smooth(vF, 0, 6, dt); vL = smooth(vL, 0, 6, dt);
      this.yawRate = smooth(this.yawRate, lift && pilot ? -steer * 0.7 : 0, 4, dt);
    }
    this.yaw = angWrap(this.yaw + this.yawRate * dt);
    fx = Math.sin(this.yaw); fz = Math.cos(this.yaw); lx = Math.cos(this.yaw); lz = -Math.sin(this.yaw);
    this.vx = fx * vF + lx * vL; this.vz = fz * vF + lz * vL;
    this.x += this.vx * dt; this.z += this.vz * dt; this.y = Math.min(this.y + this.vy * dt, 330);
    // the edge of the map
    const m = 60;
    if (!offMap(this.x, this.z)) { this.x = clamp(this.x, WORLD.minX + m, WORLD.maxX - m); this.z = clamp(this.z, WORLD.minZ + m, WORLD.maxZ - m); }
    // buildings: the rotor disc and the fuselage
    let hitV = 0, rotorHit = false;
    const pts = [[-0.35, 4.2, 2.35]];
    for (const o of this.circles) pts.push([o, this.circR, 0.2]);
    for (let i = 0; i < pts.length; i++) {
      const [off, r, hy] = pts[i], px = this.x + fx * off, pz = this.z + fz * off;
      if (!G.city.collideCircle(px, pz, r, this.y + hy, _col)) continue;
      this.x += _col.x - px; this.z += _col.z - pz;
      const vn = -(this.vx * _col.nx + this.vz * _col.nz);
      if (vn > 0) { this.vx += _col.nx * vn * 1.5; this.vz += _col.nz * vn * 1.5; if (vn > hitV) { hitV = vn; rotorHit = i === 0; } }
    }
    if (hitV > 3) {
      this.damage(hitV * hitV * (rotorHit ? 3 : 2.5), null);
      this.jolt(Math.min(1, hitV / 14), -this.vx, 0, -this.vz);
      bus.emit('crash', this, hitV, null);
      if (rotorHit && G.weapons) G.weapons.sparks && G.weapons.sparks(this.x + fx * -0.35, this.y + 2.6, this.z + fz * -0.35, 10);
    }
    // touching down (ground, a roof, the water)
    const f2 = this.flyFloor();
    if (this.y <= f2 + 0.02) {
      const imp = -this.vy;
      this.y = f2; if (this.vy < 0) this.vy = 0;
      if (!this.grounded) {
        this.grounded = true;
        if (this.broken || imp > 12) { this.explode(); return; }
        if (imp > 6.5) { this.damage((imp - 6.5) * (imp - 6.5) * 40 + 80, null); this.jolt(Math.min(1, imp / 12), 0, -1, 0); bus.emit('crash', this, imp, null); }
        else bus.emit('sound', 'cardoor', this.x, this.z);
        if (f2 < -0.1) bus.emit('splash', this);
      }
    } else if (h > 0.25 || this.vy > 0.5) this.grounded = false;
    // the nose dips as you speed up, it banks into turns
    const air = !this.grounded;
    if (hands) {
      const brake = thr ? 0 : clamp(-vF * 0.018, -0.24, 0.16), t = (G.t || 0) + (this.x & 7), hang = air ? clamp(1 - Math.abs(vF) / 9, 0, 1) : 0; // hanging in a hover it's never quite still
      this.pitch = smooth(this.pitch, air ? (thr > 0 ? thr * FLY_TILT : thr * 0.24) + brake + Math.sin(t * 1.3) * 0.009 * hang : 0, air ? 2.4 : 4, dt);
      this.roll = smooth(this.roll, air ? clamp(steer * (0.09 + 0.42 * clamp(Math.abs(vF) / 30, 0, 1)) + vL * 0.012 + Math.sin(t * 0.9 + 2) * 0.012 * hang, -0.52, 0.52) : 0, air ? 2.3 : 4, dt);
    } else {
      this.pitch = smooth(this.pitch, air ? clamp(thr * 0.16 + (thr * d.max - vF) * 0.0035, -0.25, 0.3) : 0, 2.6, dt);
      this.roll = smooth(this.roll, air ? clamp(steer * (0.08 + 0.24 * clamp(Math.abs(vF) / 25, 0, 1)) + vL * 0.01, -0.38, 0.38) : 0, 2.6, dt);
    }
    if (this.spool > 0.6 && h < 13) this.wash(dt, f2, h);
    this.speed = vF; this.alt = h;
    if (this.health <= 0 && !this.broken) {
      this.broken = true; bus.emit('vehicleBroken', this);
      if (this.driver && this.driver.isPlayer) G.ui.bigText('MAYDAY!', '#ff3b3b', this.grounded ? "It's going to blow: get out!" : 'The engine\'s gone: brace for impact');
    }
    if (this.broken && this.grounded) this.breakdown(dt);
    else if (this.broken && Math.random() < dt * 10 && G.weapons) G.weapons.smoke(this.x, this.y + 2, this.z, 1.3, true);
  }
  // the downwash: a ring of dust blown out along the ground, or of spray on the water
  wash(dt, floor, h) {
    const W = G.weapons, k = (1 - h / 13) * (0.3 + 0.7 * this.spool); if (!W || !G.quality || G.nearestPlayerD2(this.x, this.z) > 120 * 120) return; const wet = floor < -0.1, sand = !wet && floor < 0.4 && this.x > G.map.sand.x0 && this.x < G.map.sand.x1 && this.z > G.map.sand.z0 && this.z < G.map.sand.z1;
    this.washT = (this.washT || 0) + dt * k * (wet ? 46 : sand ? 34 : 13); for (; this.washT > 1; this.washT--) {
      const a = Math.random() * 6.283, r = 2.2 + Math.random() * 3.2, c = Math.cos(a), s = Math.sin(a), v = 6 + Math.random() * 7 * k; if (wet) W.emit(this.x + c * r, -1.0, this.z + s * r, c * v, 0.7 + Math.random() * 1.8, s * v, 0.5 + Math.random() * 0.5, 0.1 + Math.random() * 0.14, 0.86, 0.94, 0.98, 0.3 * k, 5, 1.1);
      else W.emit(this.x + c * r, floor + 0.12, this.z + s * r, c * v, 0.25 + Math.random() * 0.7, s * v, 0.6 + Math.random() * 0.5, 0.35 + Math.random() * 0.4, 0.74, 0.69, 0.6, (sand ? 0.32 : 0.16) * k, 0.4, 2.6);
    }
  }
  // what the skids come down on under you: a roof just below, the ground, or the water's surface
  flyFloor() {
    const gy = G.map.groundY(this.x, this.z, this.y);
    const roof = G.city.topAt(this.x, this.z, 1.1, this.y + 0.9);
    return Math.max(gy < -1 ? -0.25 : gy, roof);
  }
  // somebody else at the controls (the drop-off pilot): cruise in over the roofs, stop over the spot, straight down,
  // set it on its skids. this.auto = { x, z, cruise, yaw }
  autoPilot(vF) {
    const a = this.auto;
    if (a.via && a.via.length) { // waypoints first (out of the sub's pen, low under its roof): fly through them at their height
      const w = a.via[0], wx = w[0] - this.x, wz = w[2] - this.z, wl = Math.hypot(wx, wz);
      if (wl < 8) a.via.shift();
      const err = angWrap(Math.atan2(wx, wz) - this.yaw);
      return [clamp(wl / 40, 0.15, 0.6) * Math.max(0, Math.cos(err)), clamp(-err * 1.8, -1, 1), this.y < w[1] - 1 ? 1 : this.y > w[1] + 1.5 ? -1 : 0];
    }
    const dx = a.x - this.x, dz = a.z - this.z, l = Math.hypot(dx, dz);
    const want = l > 4 ? Math.atan2(dx, dz) : a.yaw !== undefined ? a.yaw : this.yaw;
    const err = angWrap(want - this.yaw);
    const steer = clamp(-err * 1.8, -1, 1);
    let thr = l > 4 ? clamp(l / 110, 0.06, 0.85) * Math.max(0, Math.cos(err)) : clamp(-vF * 0.12, -0.5, 0.5);
    const cruise = a.cruise || 70;
    let up = this.y < cruise - 2 ? 1 : this.y > cruise + 6 ? -1 : 0;
    if (l > 30 && this.y < cruise - 15) thr *= 0.3; // climb clear first
    if (l < 7 && Math.abs(vF) < 3.5) up = -1;
    if (this.grounded && l < 12) { this.auto = null; bus.emit('heliLanded', this); }
    return [thr, steer, up];
  }

  // ------------------------------------------------------------ boats: they float on the bay, plane at speed, lean into
  // turns and slide; the shore and the causeways stop them (they don't drive up the beach). this.auto = { x, z } is
  // somebody else at the wheel (the deckhand bringing the boat round): steer for the spot, ease off, stop
  updateBoat(dt) {
    const d = this.def, c = this.ctrl;
    this.bt = (this.bt || 0) + dt;
    if (this.destroyed) { // she goes down by the stern
      this.vx *= Math.exp(-1.5 * dt); this.vz *= Math.exp(-1.5 * dt); this.x += this.vx * dt; this.z += this.vz * dt;
      this.y = Math.max(-4.2, this.y - dt * 0.35); this.pitch = smooth(this.pitch, -0.3, 0.4, dt);
      this.fireT += dt;
      if (this.fireT < 12 && Math.random() < dt * 6 && G.weapons) G.weapons.smoke(this.x, this.y + 1.2, this.z, 1.2, true);
      return;
    }
    let fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    const rx = -Math.cos(this.yaw), rz = Math.sin(this.yaw);
    let vF = this.vx * fx + this.vz * fz, vR = this.vx * rx + this.vz * rz;
    let thr = 0, steer = 0;
    if (this.auto) [thr, steer] = this.boatPilot(vF);
    else if (this.driver && !this.broken) { thr = clamp(c.throttle, -1, 1); steer = clamp(c.steer, -1, 1); }
    this.steerS = smooth(this.steerS || 0, steer, 5, dt);
    const map = G.map, wet = (x, z) => map.groundY(x, z, -1) < -1 && map.headroom(x, z) + 1.1 > (d.air || 2.6) + 0.15; // water, and room under the bridge
    const afloat = map.groundY(this.x, this.z, -1) < -1;
    const av = Math.abs(vF);
    if (afloat) {
      const top = d.max * (this.health < d.hp * 0.25 ? 0.6 : 1);
      if (thr > 0) vF += d.acc * thr * dt * Math.max(0, 1 - (vF / top) * (vF / top));
      else if (thr < 0) vF += (vF > 1 ? 11 : d.acc * 0.55) * thr * dt * (vF < -top * 0.3 ? 0 : 1);
      vF -= vF * (thr ? 0.12 : 0.42) * dt;                                              // the water holds her back
      vR *= Math.exp(-(1.1 + av * 0.04) * dt);                                           // she slides in a turn
      const bite = clamp(av / 9, 0.18, 1) * Math.sign(vF || 1);                          // a rudder needs speed
      this.yawRate = smooth(this.yawRate, -this.steerS * d.steer * 0.95 * bite / (1 + av * 0.018), 3.2, dt);
    } else { vF *= Math.exp(-5 * dt); vR *= Math.exp(-5 * dt); this.yawRate *= Math.exp(-5 * dt); }
    // the velocity stays where it was pointing while the hull swings round (it decays sideways next frame): the slide
    this.vx = fx * vF + rx * vR; this.vz = fz * vF + rz * vR;
    this.yaw = angWrap(this.yaw + this.yawRate * dt);
    fx = Math.sin(this.yaw); fz = Math.cos(this.yaw);
    const nrx = -Math.cos(this.yaw), nrz = Math.sin(this.yaw);
    vF = this.vx * fx + this.vz * fz;
    this.speed = vF;
    let nx = this.x + this.vx * dt, nz = this.z + this.vz * dt;
    // the shore / a causeway: bump off it
    const L = d.len * 0.48, ahead = vF >= 0 ? L : -L;
    if (afloat && (!wet(nx + fx * ahead, nz + fz * ahead) || !wet(nx, nz)) && !(wet(nx + fx * ahead * 1.3, nz + fz * ahead * 1.3) && !wet(this.x + fx * ahead, this.z + fz * ahead))) {
      const hit = Math.abs(vF);
      nx = this.x; nz = this.z; vF = -vF * 0.25; this.vx = fx * vF; this.vz = fz * vF;
      if (hit > 4) { this.jolt(Math.min(1, hit / 16), -fx, 0, -fz); bus.emit('crash', this, hit, null); if (hit > 9) this.damage((hit - 9) * 40, null); }
    }
    if (!offMap(nx, nz)) { nx = clamp(nx, WORLD.minX + 20, WORLD.maxX - 8); nz = clamp(nz, WORLD.minZ + 20, WORLD.maxZ - 20); }
    // piers, pillars, the sub's hull
    let impact = 0;
    for (const off of this.circles) {
      const cx = nx + fx * off, cz = nz + fz * off;
      if (!G.city.collideCircle(cx, cz, this.circR, this.y + 0.3, _col)) continue;
      nx += _col.x - cx; nz += _col.z - cz;
      const vn = this.vx * _col.nx + this.vz * _col.nz;
      if (vn < 0) { this.vx -= vn * 1.4 * _col.nx; this.vz -= vn * 1.4 * _col.nz; impact = Math.max(impact, -vn); this.yawRate += (_col.nx * nrx + _col.nz * nrz) * Math.sign(off) * -vn * 0.05; }
    }
    if (impact > 5) this.crash(impact, null);
    this.x = nx; this.z = nz;
    // riding the swell: she climbs onto the plane between 8 and 18 m/s (bow up), then flattens out and skips
    const plane = clamp((av - 6) / 12, 0, 1), hump = Math.sin(plane * Math.PI);
    const swell = Math.sin(this.bt * 1.3 + this.x * 0.07) * 0.05 + Math.sin(this.bt * 2.1 + this.z * 0.09) * 0.035;
    const gy = map.groundY(this.x, this.z, -1);
    const wantY = gy > -1 ? gy - 0.35 : -1.1 + swell + plane * 0.12;
    this.y = smooth(this.y, wantY, 5, dt); this.vy = 0;
    const slap = av > 12 ? Math.sin(this.bt * 9.3) * 0.012 * plane : 0;
    const big = Math.min(1, 9 / d.len); // the longer the boat, the less she moves
    this.pitch = smooth(this.pitch, (-0.085 * hump - 0.025 * plane + Math.cos(this.bt * 1.3 + this.x * 0.07) * 0.02 + slap) * big, 3, dt);
    this.roll = smooth(this.roll, (clamp(-this.yawRate * vF * 0.016, -0.2, 0.2) + Math.sin(this.bt * 1.7) * 0.015) * big, 3, dt);
    this.grounded = !afloat;
    // spray off the bow + the wake at the stern
    if (afloat && av > 4 && G.weapons && G.quality.name !== 'Low' && Math.random() < dt * (av * 1.4)) {
      const sx = this.x - fx * d.len * 0.5, sz = this.z - fz * d.len * 0.5;
      G.weapons.emit(sx + (Math.random() - 0.5) * 1.6, -1.0, sz + (Math.random() - 0.5) * 1.6, -fx * 1.5 + (Math.random() - 0.5) * 2, 1.4 + Math.random() * 1.2, -fz * 1.5 + (Math.random() - 0.5) * 2, 0.7, 0.9, 0.93, 0.97, 1.0, 0.55, 7, 1.2);
      if (av > 14) for (const sd of [1, -1]) G.weapons.emit(this.x + fx * 1.6 + nrx * sd * 1.3, -0.9, this.z + fz * 1.6 + nrz * sd * 1.3, nrx * sd * 3, 1.8, nrz * sd * 3, 0.55, 0.8, 0.95, 0.97, 1.0, 0.5, 8, 0.9);
    }
    if (G.wake && afloat && av > 2) G.wake.trail(this, this.x - fx * d.len * 0.5, this.z - fz * d.len * 0.5, clamp(av / d.max, 0, 1));
    if (this.health <= 0) { this.destroyed = true; this.health = 0; bus.emit('vehicleDestroyed', this); if (G.weapons) G.weapons.explode(this.x, this.y + 1, this.z, 6, 120, null); if (this.driver && this.driver.isPlayer) G.player.exitVehicle(false); }
  }
  // the deckhand at the wheel: head for the spot (round the outside), throttle back as it gets close
  boatPilot(vF) {
    const a = this.auto, dx = a.x - this.x, dz = a.z - this.z, l = Math.hypot(dx, dz);
    const err = angWrap(Math.atan2(dx, dz) - this.yaw);
    if (l < 3.5 && Math.abs(vF) < 1.2) { this.auto = null; bus.emit('boatArrived', this); return [0, 0]; }
    const want = l < 4 ? 0 : clamp(l / 6, 2, this.def.max * 0.7);
    return [clamp((want - vF) * 0.35, -1, 1) * (Math.abs(err) > 1.4 && l > 12 ? 0.4 : 1), clamp(-err * 2, -1, 1)];
  }

  // ------------------------------------------------------------ helicopter (AI only)
  updateHeli(dt) {
    this.rotor += dt * 30;
    const c = this.ctrl;
    if (this.destroyed) {
      this.vy -= 15 * dt; this.y += this.vy * dt; this.yaw += dt * 4;
      if (this.y < 0) { this.y = 0; if (!this.crashed) { this.crashed = true; G.weapons && G.weapons.explode(this.x, 1, this.z, 10, 160, null); } }
      return;
    }
    // ctrl.target {x,y,z}
    const t = c.target;
    if (t) {
      const dx = t.x - this.x, dz = t.z - this.z, dy = t.y - this.y;
      const l = Math.hypot(dx, dz);
      const sp = clamp(l * 0.6, 0, this.def.max);
      this.vx = smooth(this.vx, (dx / (l || 1)) * sp, 1.2, dt);
      this.vz = smooth(this.vz, (dz / (l || 1)) * sp, 1.2, dt);
      this.vy = smooth(this.vy, clamp(dy, -6, 6), 1.5, dt);
      const want = c.face !== undefined ? c.face : Math.atan2(this.vx, this.vz);
      this.yaw += angWrap(want - this.yaw) * Math.min(1, dt * 1.5);
    }
    this.x += this.vx * dt; this.y += this.vy * dt; this.z += this.vz * dt;
    const fwd = this.vx * Math.sin(this.yaw) + this.vz * Math.cos(this.yaw);
    this.pitch = smooth(this.pitch, clamp(fwd * 0.012, -0.3, 0.3), 3, dt);
    if (this.health <= 0) { this.destroyed = true; this.vy = 0; bus.emit('vehicleDestroyed', this); }
  }

  // seat transform for the driver
  placeDriver(c) {
    const d = this.def;
    const P = c.pose;
    if (this.kind === 'car') {
      P.steer = this.ctrl.steer; P.tuck = 0; P.pedal = false; c.hidden = false;
      sit(c, this, -1); c.vx = this.vx; c.vz = this.vz; return;
    }
    if (this.kind === 'bike') { P.steer = this.ctrl.steer; c.hidden = false; straddle(c, this); c.vx = this.vx; c.vz = this.vz; return; }
    {
      P.state = 'sit'; P.steer = this.ctrl.steer; P.tuck = 0; P.pedal = false; P.carSeat = G.frame;
      const s = d.seat || [0.45, 0.55, 0.1];
      const M = this.bodyMatrix(_m4);
      _v.set(s[0], s[1], s[2]).applyMatrix4(M);
      c.x = _v.x; c.y = _v.y - c.model_hipY; c.z = _v.z; c.yaw = this.yaw;
      P.rootX = 0; P.rootY = 0; P.rootZ = 0; P.rootPitch = this.pitch; P.rootRoll = this.roll;
      c.hidden = !seatsShow(this); // cars have see-through windows + an interior now; planes and tanks keep theirs hidden
    }
    c.vx = this.vx; c.vz = this.vz;
  }

  // full render transform including wheelie rotation about the rear (or front) axle
  bodyMatrix(out) {
    let bp = 0, br = 0, by = 0;
    if (this.bumpT > 0) { const t = this.bumpT; bp = Math.sin(t * 28) * t * 0.22 * this.bumpK * (this.bumpZ || -1); br = Math.sin(t * 28) * t * 0.22 * this.bumpK * -(this.bumpX || 0); by = Math.sin(t * 22) * t * 0.12 * this.bumpK; }
    if (this.lostWheels && this.lostWheels.size) for (const k of this.lostWheels) { bp += k[0] === 'F' ? 0.05 : -0.05; br += k[1] === 'L' ? 0.06 : -0.06; by -= 0.07; }
    if (bp || br || by) {
      _e.set(this.pitch + bp, this.yaw, this.roll + br, 'YXZ'); _q.setFromEuler(_e); _v.set(this.x, this.y + by, this.z); out.compose(_v, _q, _one);
      return out;
    }
    _e.set(this.pitch, this.yaw, this.roll, 'YXZ');
    _q.setFromEuler(_e);
    _v.set(this.x, this.y, this.z);
    out.compose(_v, _q, _one);
    if (this.hopY || this.hopP || this.hopR) { // lowrider hydraulics
      out.multiply(new THREE.Matrix4().makeTranslation(0, this.hopY || 0, 0)).multiply(new THREE.Matrix4().makeRotationFromEuler(_e.set(this.hopP || 0, 0, this.hopR || 0, 'YXZ')));
      _e.set(this.pitch, this.yaw, this.roll, 'YXZ');
    }
    if (this.kind === 'bike' && this.wheelie !== 0) {
      const b = this.bike;
      const az = this.wheelie > 0 ? b.rz : b.fz;
      const piv = new THREE.Matrix4().makeTranslation(0, b.r, az);
      const rot = new THREE.Matrix4().makeRotationX(-this.wheelie);
      const back = new THREE.Matrix4().makeTranslation(0, -b.r, -az);
      out.multiply(piv).multiply(rot).multiply(back);
    }
    return out;
  }

  // how far the bars are turned: a lot when crawling along or parked, hardly at all at speed (it leans instead)
  barAngle() {
    if (this._barF !== G.frame) {
      const sp = Math.abs(this.speed || 0), to = this.fallen > 0 ? 0.5 : (this.steerVis || 0) * (0.15 + 0.7 / (1 + sp * 0.22)) + (!this.driver && sp < 0.3 ? 0.4 : 0);
      this._barF = G.frame; this._bar = this._bar === undefined ? to : this._bar + (to - this._bar) * 0.16;
    }
    return this._bar;
  }
  // cars with a door that opens (not bikes, buggies, the bus or the tank)
  get hasDoor() { return this.kind === 'car' && !!car(this.def.model) && !!car(this.def.model).doors[0]; }
  // where you stand to open the driver's door: just behind it, so it swings past you
  doorStand(seat = -1) { return standAt(this, seat); }
  // door position (driver side = local +X)
  doorPos(side = 1) {
    const d = this.def;
    const ox = side * (d.wid / 2 + 0.7), oz = this.kind === 'car' && !d.open ? d.seat[2] : 0, c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    return [this.x + ox * c + oz * s, this.z - ox * s + oz * c];
  }
}

// =================================================================== renderer
const CAPS = { sedan: 40, hatch: 40, taxi: 28, van: 24, pickup: 24, suv: 24, coupe: 20, muscle: 18, police: 16, policebike: 6, swatvan: 6 };
export class VehicleRenderer {
  constructor(scene) {
    this.scene = scene;
    this.meshes = {};
    this.frustum = new THREE.Frustum(); this.pm = new THREE.Matrix4();
    this.sph = new THREE.Sphere();
    this.m = new THREE.Matrix4();
    this.flash = 0;
    this.dented = new Map(); // vehicle -> its own crumpled body mesh
  }
  mesh(key, geoFn, cap, glass = false) {
    let m = this.meshes[key];
    if (!m) {
      m = new THREE.InstancedMesh(geoFn(), glass ? MAT.glass : MAT.veh || MAT.inst, cap);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      if (!glass) { m.setColorAt(0, new THREE.Color(1, 1, 1)); m.instanceColor.setUsage(THREE.DynamicDrawUsage); }
      m.frustumCulled = false; m.empty = !m.geometry.attributes.position || !m.geometry.attributes.position.count;
      m.receiveShadow = !!G.R.ultra; m.castShadow = m.receiveShadow && !glass; if (glass) m.renderOrder = 3;
      m.count = 0;
      m.cap = cap;
      this.scene.add(m);
      this.meshes[key] = m;
    }
    return m;
  }
  // see-through windows: their own mesh, drawn after everything solid
  glass(key, geoFn, cap, matrix) {
    const m = this.mesh(key, geoFn, cap, true);
    if (!m.empty && m.count < m.cap) m.setMatrixAt(m.count++, matrix);
  }
  // planes, boats, helicopters...: the same model in two halves, solid and glass
  split(model, geo) {
    const S = this.splits || (this.splits = {}), e = S[model]; if (e && e.src === geo) return e;
    return (S[model] = Object.assign(splitGlass(geo), { src: geo }));
  }
  modelGeo(model, lod) {
    if (MODELS[model]) return MODELS[model].parts[lod && MODELS[model].parts[1] ? 1 : 0].geo;
    return vehicleGeo(model);
  }
  drawDented(v, base, color, glass = null) {
    let e = this.dented.get(v);
    if (!e || e.ver !== v.dentVer || e.base !== base) {
      const mat = e ? e.mesh.material : MAT.makeLite({ paint: new THREE.Color(), physical: true });
      if (e) { this.scene.remove(e.mesh); e.mesh.geometry.dispose(); if (e.glass) { this.scene.remove(e.glass); e.glass.geometry.dispose(); } }
      const mesh = new THREE.Mesh(deformGeo(base, v.dents), mat);
      mesh.matrixAutoUpdate = false; mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = !!G.R.ultra;
      this.scene.add(mesh);
      let gm = null;
      if (glass && glass.attributes.position && glass.attributes.position.count) { gm = new THREE.Mesh(deformGeo(glass, v.dents), MAT.glass); gm.matrixAutoUpdate = false; gm.frustumCulled = false; gm.renderOrder = 3; this.scene.add(gm); }
      e = { mesh, glass: gm, ver: v.dentVer, base }; this.dented.set(v, e);
    }
    if (e.glass) { e.glass.matrix.copy(this.m); e.glass.matrixWorldNeedsUpdate = true; e.glass.visible = true; }
    e.mesh.matrix.copy(this.m); e.mesh.matrixWorldNeedsUpdate = true; e.mesh.visible = true; e.used = true;
    const u = e.mesh.material.uniforms && e.mesh.material.uniforms.uPaint;
    if (u) u.value.copy(color);
  }
  begin(cam, dt) {
    for (const k in this.meshes) this.meshes[k].count = 0;
    this.pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.pm);
    this.cam = cam.position;
    this.flash += dt;
  }
  pushRaw(key, geoFn, cap, matrix, color) {
    const m = this.mesh(key, geoFn, cap);
    if (m.count >= m.cap) return false;
    m.setMatrixAt(m.count, matrix);
    m.setColorAt(m.count, color);
    m.count++;
    return true;
  }
  // a rotor on its shaft, and its blur once it's up to speed
  spin(v, at, name, axis, k) {
    const s = v.spool === undefined ? 1 : v.spool, q = axis === 'y' ? 'makeRotationY' : 'makeRotationX'; _tmp.makeTranslation(at[0], at[1], at[2]);
    const fast = s > 0.8, part = fast && axis === 'y' ? 'rotorhub' : name;
    this.pushRaw(part, () => vehicleGeo(part), 8, _wm.copy(this.m).multiply(_tmp).multiply(_tmp2[q](v.rotor * k)), _white);
    if (fast) this.blur(_wm.copy(this.m).multiply(_tmp).multiply(_tmp2[q](v.rotor * (v.shot ? k : 0.21))), axis); // (it seems to creep round, like on film; in a photo the smears sit on the blades)
  }
  blur(matrix, axis) {
    const key = 'blur:' + axis; let m = this.meshes[key];
    if (!m) { const [g, mat] = blurDisc(axis); m = this.meshes[key] = new THREE.InstancedMesh(g, mat, 20); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.renderOrder = 4; m.count = 0; m.cap = 20; this.scene.add(m); }
    if (m.count < m.cap) m.setMatrixAt(m.count++, matrix);
  }
  push(v) {
    const d = v.def;
    const dx = v.x - this.cam.x, dz = v.z - this.cam.z;
    const d2 = dx * dx + dz * dz;
    if (d2 > G.quality.draw * G.quality.draw) return;
    this.sph.center.set(v.x, v.y + 1, v.z); this.sph.radius = d.len * 0.6 + 1;
    if (!v.shot && !this.frustum.intersectsSphere(this.sph)) return; // (in the Photo Studio your own cars are always there: other things mirror them)
    if (!v.shot && d2 > 144 && G.occ && G.occ.on && G.occ.ball(v.x, v.y + 1, v.z, d.len * 0.55 + (G.quality.ultra && d2 < 6400 ? 3 : 0.3), d.len > 9 || d.fly ? 5 : 1.6)) return; // (behind a building)
    const lod = d2 > G.quality.lodDist * G.quality.lodDist && !!MODELS[d.model];
    const key = d.model + (lod ? '_lod' : '');
    const cap = CAPS[v.type] || 12;
    v.bodyMatrix(this.m);
    if (hasCar(d.model)) { this.pushCar(v, d2, cap); return; }
    if (d.vtol) { drawEmperor(this, v, d2 < (G.quality.lite ? 45 * 45 : 80 * 80)); return; }
    if (d.fly) { // flyable: the generic body path below, plus the main + tail rotors
      const sp = this.split(d.model, this.modelGeo(d.model, false));
      this.pushRaw(key, () => sp.body, 4, this.m, v.broken && !v.destroyed && Math.floor((G.t || 0) * 6) % 2 ? _warn : v.paint); this.glass(key + ':g', () => sp.glass, 4, this.m);
      this.spin(v, ROTOR, 'mainrotor', 'y', 1); this.spin(v, FAN, 'tailfan', 'x', 1.9);
      return;
    }
    if (v.kind === 'heli' && MODELS.copter) {
      const cp = MODELS.copter.parts, rp = cp.find((p) => p.name === 'rotor'); if (rp && !cp.fan) cp.fan = tailRotor(cp[0], rp);
      this.pushRaw('copter', () => cp[0].geo, 4, this.m, _white);
      if (cp.fan) this.pushRaw('copterFan', () => cp.fan, 4, _wm.copy(this.m).multiply(_tmp.makeTranslation(...COPTER_FAN)).multiply(_tmp2.makeRotationX(v.rotor * 1.9)), _white);
      if (rp) {
        const r = new THREE.Matrix4().makeTranslation(rp.pivot[0], rp.pivot[1], rp.pivot[2]).multiply(new THREE.Matrix4().makeRotationY(v.rotor));
        this.pushRaw('copterRotor', () => rp.geo, 4, this.m.clone().multiply(r), _white);
        this.blur(_wm.copy(this.m).multiply(_tmp.makeTranslation(rp.pivot[0], rp.pivot[1], rp.pivot[2])).multiply(_tmp2.makeRotationY(v.rotor * 0.21)), 'y');
      }
      return;
    }
    if (v.kind === 'heli') {
      this.pushRaw('heli', () => vehicleGeo('heli'), 4, this.m, v.paint);
      const r = new THREE.Matrix4().makeTranslation(0, 2.35, -0.3).multiply(new THREE.Matrix4().makeRotationY(v.rotor));
      this.pushRaw('rotor', () => vehicleGeo('rotor'), 4, this.m.clone().multiply(r), _white);
      const t = new THREE.Matrix4().makeTranslation(0.2, 1.2, -6.3).multiply(new THREE.Matrix4().makeRotationX(v.rotor * 1.3)).multiply(new THREE.Matrix4().makeScale(0.13, 0.13, 0.13)).multiply(new THREE.Matrix4().makeRotationZ(Math.PI / 2));
      this.pushRaw('rotor', () => vehicleGeo('rotor'), 4, this.m.clone().multiply(t), _white);
      return;
    }
    // a broken-down car blinks red before it blows
    const col = v.broken && !v.destroyed && Math.floor((G.t || 0) * (v.boomT < 3 ? 9 : 4)) % 2 ? _warn : v.paint;
    // dented bodies get their own deformed copy (only up close, only a few at a time)
    if (v.dents && v.dents.length && !lod && d2 < 75 * 75 && (this.dented.has(v) || this.dented.size < 10)) { const sp = this.split(d.model, this.modelGeo(d.model, false)); this.drawDented(v, sp.body, col, sp.glass); }
    else { const sp = this.split(key, this.modelGeo(d.model, lod)); this.pushRaw(key, () => sp.body, cap, this.m, col); this.glass(key + ':g', () => sp.glass, cap, this.m); }
    if (v.kind === 'plane') {
      const pp = planeParts(d.model);
      if (pp) {
        if (!v.parts || v.parts.wingL) this.pushRaw(d.model + ':wingL', () => pp.wingL, cap, this.m, col);
        if (!v.parts || v.parts.wingR) this.pushRaw(d.model + ':wingR', () => pp.wingR, cap, this.m, col);
        const gt = v.gearT === undefined ? 1 : v.gearOk === false ? 0.35 : v.gearT;
        if (gt > 0.03) {
          _wm.copy(this.m).multiply(_tmp.makeTranslation(0, pp.gearTop, 0)).multiply(_tmp2.makeScale(1, gt, 1)).multiply(_gm.makeTranslation(0, -pp.gearTop, 0));
          this.pushRaw(d.model + ':gear', () => pp.gear, cap, _wm, _white);
        }
      }
    }
    // separate wheels that roll with the road and steer (the far LOD of imported cars has them baked in)
    if (!(lod && MODELS[d.model]) && (v.kind === 'car' || v.kind === 'bike')) {
      const ws = wheelSet(d.model), bk = v.kind === 'bike' && !(MODELS[d.model] && MODELS[d.model].bike) ? KIT.bike(d.model) : null, kb = bk && steerMatrix(bk.info, v.barAngle(), _tmp2);
      if (bk) this.pushRaw(d.model + ':front', () => bk.front, cap, _wm.copy(this.m).multiply(kb), col);
      for (let i = 0; i < ws.length; i++) {
        const w = ws[i];
        if (v.lostWheels && v.lostWheels.has((w.front ? 'F' : 'R') + (w.left ? 'L' : 'R'))) continue;
        _wm.copy(this.m).multiply(_tmp.makeTranslation(w.pivot[0], w.pivot[1], w.pivot[2]));
        if (w.front && kb) _wm.copy(this.m).multiply(kb).multiply(_tmp.makeTranslation(w.pivot[0], w.pivot[1], w.pivot[2]));
        _wm.multiply(_tmp.makeRotationX((w.front ? v.spinF || 0 : v.spinR || 0) * (w.ratio || 1)));
        const g = w.geo;
        this.pushRaw(w.key, () => g, cap * 2, _wm, v.paint);
      }
    }
    if (d.prop) {
      const pm = this.m.clone().multiply(_tmp.makeTranslation(d.prop[0], d.prop[1], d.prop[2])).multiply(_tmp2.makeRotationZ(v.rotor));
      this.pushRaw('prop', () => vehicleGeo('prop'), 16, pm, _white);
    }
    if (v.kind === 'tank') {
      const t = new THREE.Matrix4().makeTranslation(0, 1.4, -0.3).multiply(new THREE.Matrix4().makeRotationY(v.turret));
      this.pushRaw('tankTurret', () => vehicleGeo('tankTurret'), 4, this.m.clone().multiply(t), v.paint);
    }
    if (v.police && v.type !== 'heli') this.siren(v, barOf(v));
  }
  // the light bar: blue and red take turns, and at night they light up the street around them
  siren(v, [y, z, w, k]) {
    if (G.studio && G.studio.on) { this.siren2(v, y, z, w, k); return; }
    const on = v.siren || v.lights ? (Math.floor(this.flash * 6 + v.id) % 2) : -1; // (lights: without the noise)
    for (const s of [1, -1]) {
      const lm = _wm.copy(this.m).multiply(_tmp.makeTranslation(s * w, y, z)), lit = on >= 0 && (on === 0) === (s > 0); if (k) lm.multiply(_tmp.makeScale(k, 0.8, k * 1.6));
      this.pushRaw('light', lightBox, 160, lm, lit ? (s > 0 ? _red : _blue) : (s > 0 ? _dimR : _dimB));
      if (lit && G.glow) { const e = lm.elements; if (s > 0) G.glow.add(e[12], e[13] + 0.1, e[14], 1.5, 1.6, 0.12, 0.16); else G.glow.add(e[12], e[13] + 0.1, e[14], 1.5, 0.16, 0.3, 1.8); }
    }
  }
  // in the Photo Studio: a bar of separate lamps that flash twice a side, fade like real ones and glare. The light they throw
  // on everything around them comes from studio.js (beacons)
  siren2(v, y, z, w, k) {
    const p = v.sq ? Math.min(1.5, 0.45 + v.sq.pow * 0.55) : 1, f = k ? 1 : 3;
    for (const s of [1, -1]) {
      const a = sirenLevel(v, this.flash, s); _sc.copy(s > 0 ? _dimR : _dimB).lerp(s > 0 ? _hotR : _hotB, a * p);
      for (let n = 0; n < f; n++) {
        const lm = _wm.copy(this.m).multiply(_tmp.makeTranslation(k ? s * w : s * (w * 0.32 + n * w * 0.52), y + (k ? 0 : 0.015), z)); lm.multiply(k ? _tmp.makeScale(k, 0.8, k * 1.6) : _tmp.makeScale(w * 0.98, 0.72, 1.08)); this.pushRaw('light', lightBox, 160, lm, _sc);
        if (a > 0.02 && G.glow && n === f - 1) { const e = lm.elements, q = a * p * (0.35 + 0.65 * U.uNight.value); if (s > 0) { G.glow.add(e[12], e[13] + 0.04, e[14], 1.45, 0.5 * q, 0.02 * q, 0.03 * q); G.glow.add(e[12], e[13] + 0.04, e[14], 0.34, 0.9 * q, 0.1 * q, 0.08 * q); } else { G.glow.add(e[12], e[13] + 0.04, e[14], 1.45, 0.02 * q, 0.06 * q, 0.62 * q); G.glow.add(e[12], e[13] + 0.04, e[14], 0.34, 0.08 * q, 0.2 * q, 1.1 * q); } }
      }
    }
  }
  // cars.js cars: up close the full model with its interior, doors that open and glass you look through; a simpler one
  // further out, and one solid shell in the distance
  pushCar(v, d2, cap) {
    const model = v.def.model, c = car(model), q = G.quality, near = q.carNear || 16, st = v.destroyed ? null : G.vehicles.doorsOf(v), mine = v.shot || v.driver && v.driver.isPlayer;
    const lod = d2 > q.lodDist * q.lodDist && !mine && !st, full = !lod && (d2 < near * near || mine || (st && d2 < 70 * 70));
    const col = v.broken && !v.destroyed && Math.floor((G.t || 0) * (v.boomT < 3 ? 9 : 4)) % 2 ? _warn : v.paint;
    let mask = 0; if (st && full) for (let i = 0; i < 4; i++) if (st[i] && st[i].open > 0) mask |= 1 << i;
    const dent = v.dents && v.dents.length && !lod && (full || d2 < 45 * 45) && (this.dented.has(v) || this.dented.size < 10);
    let hi = full;
    if (dent) this.drawDented(v, carBody(model, mask), col, v.destroyed ? null : carGlass(model, mask));
    else if (hi && !this.pushRaw(model + '#' + mask, () => carBody(model, mask), mask ? 3 : 8, this.m, col)) hi = false;
    if (dent) hi = true;
    else if (hi) { if (!v.destroyed) this.glass(model + '#g' + mask, () => carGlass(model, mask), mask ? 3 : 8, this.m); }
    else if (!lod) { const M = carMid(model); this.pushRaw(model + '_mid', () => M.body, cap, this.m, col); if (!v.destroyed) this.glass(model + '_midg', () => M.glass, cap, this.m); }
    else this.pushRaw(model + '_lod', () => carLod(model), cap * 2, this.m, col);
    if (hi) {
      if (c.wheelAt) this.pushRaw('steer:' + c.steer, () => steerGeo(c.steer), 24, _wm.copy(this.m).multiply(_tmp.makeTranslation(c.wheelAt[0], c.wheelAt[1], c.wheelAt[2])).multiply(_tmp2.makeRotationX(c.tilt)).multiply(_tmp.makeRotationZ(-(v.steerVis || 0) * 1.7)), _white);
      for (let i = 0; i < 4; i++) if (mask & (1 << i)) {
        const D = c.doors[i]; if (!D) continue;
        _wm.copy(this.m).multiply(doorMatrix(D, st[i].open, _tmp));
        this.pushRaw(model + ':d' + i, () => doorGeo(model, i, false), 4, _wm, col); this.glass(model + ':dg' + i, () => doorGeo(model, i, true), 4, _wm);
      }
    }
    for (const w of c.wheels) {
      if (v.lostWheels && v.lostWheels.has((w.front ? 'F' : 'R') + (w.left ? 'L' : 'R'))) continue;
      _wm.copy(this.m).multiply(_tmp.makeTranslation(w.pivot[0], w.pivot[1], w.pivot[2]));
      if (w.front && v.steerVis) _wm.multiply(_tmp2.makeRotationY(v.steerVis));
      _wm.multiply(_tmp.makeRotationX(w.front ? v.spinF || 0 : v.spinR || 0));
      if (hi) this.pushRaw(w.key, () => w.geo, 48, _wm, v.paint); else this.pushRaw(w.lodKey, () => w.lodGeo, 160, _wm, v.paint);
    }
    if (c.spec.lightbar) this.siren(v, barOf(v));
    if (!v.destroyed && G.glow) this.carLights(v, c, d2);
  }
  // headlights and tail lights glow at night, brake lights any time; you only see the ones pointing your way
  carLights(v, c, d2) {
    const night = U.uNight.value, k = Math.min(1, Math.max(0, (night - 0.25) * 2.2, U.uRain.value * 0.8)), on = v.lit ? Math.max(k, v.lit) : (v.driver || v.corpse) && k > 0 ? k : 0;
    const brake = v.brakeLit || v.driver && (v.ctrl.handbrake || v.ctrl.throttle * v.speed < -0.2 || (v.brain && Math.abs(v.speed) < 0.4)) ? 1 : 0;
    if ((!on && !brake) || d2 > 240 * 240) return;
    const e = this.m.elements, dx = this.cam.x - e[12], dz = this.cam.z - e[14], l = Math.hypot(dx, dz) || 1, face = (e[8] * dx + e[10] * dz) / l;
    const put = (p, s, size, r, g, b) => { const x = p[0] * s * 0.9; G.glow.add(e[0] * x + e[4] * p[1] + e[8] * p[2] + e[12], e[1] * x + e[5] * p[1] + e[9] * p[2] + e[13], e[2] * x + e[6] * p[1] + e[10] * p[2] + e[14], size, r, g, b); };
    if (on && face > 0.08) { const a = on * Math.min(1, (face - 0.08) * 1.6); for (const s of [1, -1]) put(c.head, s, 0.24 + Math.min(0.75, l * 0.012) * a, 1.0 * a, 0.93 * a, 0.76 * a); }
    if (face < -0.08) { const a = Math.min(1, (-face - 0.08) * 1.8) * (brake ? 0.55 + 0.45 * on : 0.4 * on); if (a > 0.02) for (const s of [1, -1]) put(c.tail, s, (brake ? 0.26 : 0.18) + Math.min(0.3, l * 0.006), 1.25 * a, 0.08 * a, 0.07 * a); }
  }
  end() {
    for (const [v, e] of this.dented) {
      if (!e.used) {
        e.mesh.visible = false; if (e.glass) e.glass.visible = false;
        if (v.removed || v.destroyed) { this.scene.remove(e.mesh); e.mesh.geometry.dispose(); e.mesh.material.dispose(); if (e.glass) { this.scene.remove(e.glass); e.glass.geometry.dispose(); } this.dented.delete(v); }
      }
      e.used = false;
    }
    for (const k in this.meshes) {
      const m = this.meshes[k];
      if (m.count) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
      m.visible = m.count > 0;
    }
  }
}
const FLY_ACC = 45, FLY_TILT = 0.36; // how hard a tilted rotor pulls (m/s²), how far it tilts flat out
const _tmp = new THREE.Matrix4(), _tmp2 = new THREE.Matrix4(), _wm = new THREE.Matrix4();
const _dq = new THREE.Quaternion(), _dax = new THREE.Vector3(), _dv = new THREE.Vector3(), _gm = new THREE.Matrix4();
const _warn = new THREE.Color(1.8, 0.08, 0.06);
// a vehicle as ordinary meshes in a given paint, lit by whatever lights the scene has (pictures: marina.js)
export function vehicleParts(type, paint) {
  const d = VEH[type], S = splitGlass(MODELS[d.model] ? MODELS[d.model].parts[0].geo : vehicleGeo(d.model)), P = new THREE.Color(paint), Q = new THREE.Color(), out = [];
  for (const [src, glass] of [[S.body, false], [S.glass, true]]) {
    if (!src.attributes.position || !src.attributes.position.count) continue; const g = new THREE.BufferGeometry(), C = src.attributes.col.array, n = C.length / 4, c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const k = Math.floor((C[i * 4 + 3] / 255) * 8 + 0.5); if (k === 0) Q.copy(P); else Q.setRGB(C[i * 4] / 255, C[i * 4 + 1] / 255, C[i * 4 + 2] / 255, THREE.SRGBColorSpace); c[i * 3] = Q.r; c[i * 3 + 1] = Q.g; c[i * 3 + 2] = Q.b; }
    g.setAttribute('position', src.attributes.position.clone()); g.setAttribute('normal', src.attributes.normal.clone()); g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    out.push(new THREE.Mesh(g, glass ? new THREE.MeshStandardMaterial({ color: 0x1d3442, roughness: 0.12, metalness: 0.2, transparent: true, opacity: 0.86 }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.05 })));
  }
  return out;
}
// everything a vehicle is drawn from, standing still: [geometry, where it goes] (pictures in the shops: goods.js)
export function vehicleAll(type) {
  const d = VEH[type], I = new THREE.Matrix4(), T = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z), out = [];
  if (hasCar(d.model)) { const c = car(d.model); out.push([carBody(d.model, 0), I], [carGlass(d.model, 0), I]); for (const w of c.wheels) out.push([w.geo, T(...w.pivot)]); if (c.wheelAt) out.push([steerGeo(c.steer), T(...c.wheelAt).multiply(new THREE.Matrix4().makeRotationX(c.tilt))]); return out; }
  out.push([MODELS[d.model] ? MODELS[d.model].parts[0].geo : vehicleGeo(d.model), I]);
  const pp = d.kind === 'plane' && planeParts(d.model); if (pp) out.push([pp.wingL, I], [pp.wingR, I], [pp.gear, I]);
  if (d.kind === 'bike') { const bk = MODELS[d.model] && MODELS[d.model].bike ? null : KIT.bike(d.model); if (bk) out.push([bk.front, I]); }
  if (d.kind === 'car' || d.kind === 'bike') for (const w of wheelSet(d.model)) out.push([w.geo, T(...w.pivot)]);
  if (d.prop) out.push([vehicleGeo('prop'), T(...d.prop).multiply(new THREE.Matrix4().makeRotationZ(0.5))]);
  if (d.kind === 'tank') out.push([vehicleGeo('tankTurret'), T(0, 1.4, -0.3)]);
  if (d.vtol) out.push(...emperorParts()); else if (d.fly) out.push([vehicleGeo('mainrotor'), T(...ROTOR).multiply(new THREE.Matrix4().makeRotationY(0.6))], [vehicleGeo('tailfan'), T(...FAN)]);
  return out;
}
// The police helicopter's model came with its tail rotor in two pieces: one blade fixed to the tail, the other one in
// the main rotor, which swung it round the mast, six metres out. Both on one shaft, it turns where it belongs
const COPTER_FAN = [-0.235, 3.545, -5.13];
function tailRotor(body, rotor) {
  const got = { position: [], normal: [], col: [] }, names = Object.keys(got);
  for (const [part, on] of [[body, (x, y, z) => x < -0.215 && y > 2.4 && z < -4.95], [rotor, (x, y, z) => z + rotor.pivot[2] < -4]]) {
    const src = part.geo, P = src.attributes.position, rest = { position: [], normal: [], col: [] };
    for (let t = 0; t < P.count; t += 3) { let all = true; for (let k = 0; k < 3; k++) all = all && on(P.getX(t + k), P.getY(t + k), P.getZ(t + k)); for (const n of names) { const a = src.attributes[n], to = (all ? got : rest)[n]; for (let k = t * a.itemSize; k < (t + 3) * a.itemSize; k++) to.push(a.array[k] + (all && n === 'position' ? part.pivot[k % 3] - COPTER_FAN[k % 3] : 0)); } }
    part.geo = geoOf(rest, src);
  }
  return got.position.length ? geoOf(got, body.geo) : null;
}
const geoOf = (o, like) => { const g = new THREE.BufferGeometry(); for (const n in o) { const a = like.attributes[n]; g.setAttribute(n, new THREE.BufferAttribute(new a.array.constructor(o[n]), a.itemSize, a.normalized)); } g.computeBoundingSphere(); return g; };
// one model -> its solid triangles and its windows (material flag 7)
function splitGlass(src) {
  const geo = src.index ? src.toNonIndexed() : src, C = geo.attributes.col.array, n = C.length / 12, tris = [[], []];
  for (let t = 0; t < n; t++) tris[Math.floor((C[t * 12 + 3] / 255) * 8 + 0.5) === 7 ? 1 : 0].push(t);
  if (!tris[1].length) return { body: src, glass: new THREE.BufferGeometry() };
  const [body, glass] = tris.map((T) => {
    const g = new THREE.BufferGeometry();
    for (const k in geo.attributes) { const a = geo.attributes[k], w = a.itemSize * 3, out = new a.array.constructor(T.length * w); T.forEach((t, i) => out.set(a.array.subarray(t * w, t * w + w), i * w)); g.setAttribute(k, new THREE.BufferAttribute(out, a.itemSize, a.normalized)); }
    return g;
  });
  return { body, glass };
}
// crumple a copy of the body where it was hit (position-hashed so shared corners move together)
function deformGeo(base, dents) {
  const P = base.attributes.position.array.slice(), N = new Int8Array(base.attributes.normal.array), C = base.attributes.col.array;
  const moved = new Uint8Array(Math.ceil(P.length / 9));
  for (const dn of dents) {
    const R = 0.45 + dn.depth * 2.2, R2 = R * R;
    for (let i = 0; i < P.length; i += 3) {
      const dx = P[i] - dn.p[0], dy = P[i + 1] - dn.p[1], dz = P[i + 2] - dn.p[2], dd = dx * dx + dy * dy + dz * dz;
      if (dd > R2) continue;
      const hsh = Math.abs(Math.sin(Math.round(P[i] * 40) * 12.9898 + Math.round(P[i + 1] * 40) * 78.233 + Math.round(P[i + 2] * 40) * 37.719) * 43758.5453) % 1;
      const f = 1 - Math.sqrt(dd) / R, k = dn.depth * f * f * (0.75 + 0.5 * hsh);
      P[i] += dn.n[0] * k; P[i + 1] += dn.n[1] * k; P[i + 2] += dn.n[2] * k;
      moved[(i / 9) | 0] = 1;
    }
  }
  for (let t = 0; t < moved.length; t++) {
    if (!moved[t]) continue;
    const o = t * 9;
    const ax = P[o + 3] - P[o], ay = P[o + 4] - P[o + 1], az = P[o + 5] - P[o + 2], bx = P[o + 6] - P[o], by = P[o + 7] - P[o + 1], bz = P[o + 8] - P[o + 2];
    let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    for (let k = 0; k < 3; k++) { N[o + k * 3] = Math.round(nx * 127); N[o + k * 3 + 1] = Math.round(ny * 127); N[o + k * 3 + 2] = Math.round(nz * 127); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3, true));
  g.setAttribute('col', new THREE.BufferAttribute(C, 4, true));
  g.computeBoundingSphere();
  return g;
}
const _white = new THREE.Color(1, 1, 1), _red = new THREE.Color(2.2, 0.15, 0.15), _blue = new THREE.Color(0.2, 0.4, 2.4), _dimR = new THREE.Color(0.45, 0.08, 0.08), _dimB = new THREE.Color(0.08, 0.12, 0.5), _hotR = new THREE.Color(3.0, 0.07, 0.09), _hotB = new THREE.Color(0.08, 0.24, 3.8), _sc = new THREE.Color();
// where the light bar of a police vehicle is: [height, along, how far out, size for the small ones on a bike], null = it has none
export function barOf(v) { const c = v.kind === 'car' && hasCar(v.def.model) ? car(v.def.model) : null, b = c && c.spec.lightbar; if (c) return b ? [b[0], b[1], b[2] || 0.3] : null; return v.def.police && v.type !== 'heli' ? (v.kind === 'bike' ? [1.07, -0.73, 0.075, 0.24] : [1.6, -0.3, 0.28]) : null; }
// how bright one side of it is at moment t in the Photo Studio, 0 to 1. s: 1 red, -1 blue. Each side flashes twice, then the other one
const SQ = { both: false, rate: 1.5, at: 0 };
export function sirenLevel(v, t, s) { if (!v.siren) return 0; const q = v.sq || SQ; if (q.both) return 1; const p = (((t * q.rate + q.at + (v.sq ? 0 : (v.id || 0) * 0.37)) % 1) + 1) % 1, u = s > 0 ? p : (p + 0.5) % 1; return u >= 0.5 ? 0 : Math.min(1, Math.sin(((u * 4) % 1) * Math.PI) * 1.8); }
let _lb = null;
function lightBox() {
  if (_lb) return _lb;
  const b = new GeoBuilder();
  b.box(0, 0, 0, 0.5, 0.16, 0.24, 0xffffff, F.PAINT2);
  return (_lb = b.build());
}

// =================================================================== manager
export class Vehicles {
  constructor(scene) {
    this.list = [];
    this.renderer = new VehicleRenderer(scene);
    this.hash = new SpatialHash(12);
    this.tmp = [];
    this.doorT = new Map(); // vehicle -> [driver's, front passenger's, rear left, rear right] door: { open 0..1, target, delay }
    this.debris = [];
  }
  // ------------------------------------------------------------ opening doors
  // seat -1 = the driver's door; 0 front passenger, 1 rear on the driver's side, 2 rear on the other (see ride.js)
  door(v, open, delay = 0, seat = -1) {
    if (!v || !v.hasDoor) return;
    const i = seatInfo(v, seat).door; if (!car(v.def.model).doors[i]) return;
    let D = this.doorT.get(v);
    if (!D) { if (!open) return; this.doorT.set(v, (D = [null, null, null, null])); }
    if (!D[i]) { if (!open) return; D[i] = { open: 0, target: 1, delay: 0 }; }
    D[i].target = open ? 1 : 0; D[i].delay = delay;
    if (open) bus.emit('sound', 'cardoor', v.x, v.z);
  }
  doorsOf(v) { return this.doorT.get(v) || null; }
  doorOpen(v, seat = -1) { const D = this.doorT.get(v), s = D && D[seatInfo(v, seat).door]; return s ? s.open : 0; }
  updateDoors(dt) {
    for (const [v, D] of this.doorT) {
      if (v.removed || v.destroyed) { this.doorT.delete(v); continue; }
      let any = false;
      for (let i = 0; i < 4; i++) {
        const st = D[i]; if (!st) continue; any = true; if (st.hold) continue;
        if (st.delay > 0) { st.delay -= dt; continue; }
        const was = st.open;
        st.open = st.target ? Math.min(1, st.open + dt * 3) : Math.max(0, st.open - dt * 3.8);
        if (!st.target && was > 0 && st.open === 0) { D[i] = null; bus.emit('sound', 'cardoor', v.x, v.z); }
      }
      if (!any) this.doorT.delete(v);
    }
  }
  spawn(type, x, z, yaw, paint, old) {
    const v = old ? old.again(type, x, z, yaw, paint) : new Vehicle(type, x, z, yaw, paint);
    this.list.push(v);
    return v;
  }
  remove(v) {
    const i = this.list.indexOf(v);
    if (i >= 0) this.list.splice(i, 1);
    v.removed = true;
    if (v.driver && v.driver !== G.player.char) { v.driver.vehicle = null; }
    if (v.corpse) { const c = v.corpse; v.corpse = null; c.vehicle = null; if (G.npc) G.npc.remove(c); }
  }
  // the driver got shot through the window: they slump over in the seat with a foot still on the gas and nobody
  // steering. The car carries on until it hits something or rolls to a stop. Whether it blows up is up to the crash.
  slump(v, c) {
    if (v.driver === c) v.driver = null;
    v.corpse = c; c.vehicle = v; c.brain = null; c.pose.slump = 1; c.hidden = false;
    v.brain = null; v.ctrl.handbrake = false; v.ctrl.wheelie = v.ctrl.stoppie = false; v.siren = false;
    const fast = Math.abs(v.speed) > 4;
    v.runaway = { t: fast ? rand(2.5, 6) : rand(0.4, 2), thr: fast ? rand(0.35, 0.95) : rand(0.1, 0.5), drift: rand(-0.45, 0.45) };
    bus.emit('driverShot', v, c);
  }
  // someone gets in a car with a dead driver: drag them out onto the road first
  dragOut(v) {
    const c = v.corpse;
    if (!c) return;
    v.corpse = null; v.runaway = null;
    const [x, z] = v.doorPos(1);
    c.vehicle = null; c.x = x; c.z = z; c.y = Math.max(0, G.map.groundY(x, z)); c.vx = c.vz = 0;
    c.pose.slump = 0; c.pose.state = 'dead'; c.pose.fall = 1; c.pose.sitBlend = 0; c.deadT = 0; c.wakes = !c.isCop && !c.hostile;
  }
  update(dt) {
    const L = this.list;
    for (let i = 0; i < L.length; i++) {
      const v = L[i], R = v.runaway;
      if (R) { // nobody at the wheel: the throttle stays where the foot fell, the wheel wanders
        if (v.driver || v.destroyed) v.runaway = null;
        else {
          R.t -= dt; R.drift = clamp(R.drift + rand(-1, 1) * dt * 0.9, -0.75, 0.75);
          v.ctrl.throttle = R.t > 0 ? R.thr : 0; v.ctrl.steer = R.drift; v.ctrl.handbrake = false;
          if (R.t < -20) v.runaway = null;
        }
      }
      v.update(dt);
    }
    // vehicle vs vehicle
    this.hash.clear();
    for (const v of L) if (!v.static || true) this.hash.insert(v, v.x, v.z);
    for (const a of L) {
      if (a.kind === 'heli' && !a.def.fly) continue;
      const near = this.hash.query(a.x, a.z, a.kind === 'plane' ? 40 : 8, this.tmp);
      for (const b of near) {
        if (b.id <= a.id || b.kind === 'heli' && !b.def.fly) continue;
        if (a.racer && b.racer && a.kind === 'plane' && b.kind === 'plane' && a.driver !== G.player.char && b.driver !== G.player.char) continue; // AI pilots don't wreck each other
        if ((a.kind === 'plane' || b.kind === 'plane') && Math.abs(a.y - b.y) < 25) planePair(a, b);
        if (Math.abs(a.y - b.y) > 2 || a.carried || b.carried || a.def.vtol || b.def.vtol) continue;
        collidePair(a, b);
      }
    }
    // the big ship: longer than a cell of the hash, so it looks further round itself
    for (const a of L) if (a.def.vtol && !a.destroyed && a.frozen !== 'lift') for (const b of L) if (b !== a && !b.carried && !b.destroyed && Math.abs(b.y - a.y) < 3 && Math.abs(b.x - a.x) < 20 && Math.abs(b.z - a.z) < 20 && (b.kind !== 'heli' || b.def.fly) && !b.def.vtol) collidePair(a, b);
    this.updateDebris(dt);
  }
  // parts that broke off: tumble, bounce, slide to a stop, vanish after a while
  addDebris(d) { d.t = 0; d.w = new THREE.Vector3(...(d.spin || [0, 0, 0])); this.debris.push(d); if (this.debris.length > 24) this.debris.shift(); }
  updateDebris(dt) {
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i];
      d.t += dt;
      if (d.t > 45) { this.debris.splice(i, 1); continue; }
      if (d.rest) continue;
      d.vy -= 18 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
      const wl = d.w.length();
      if (wl > 1e-3) d.q.multiply(_dq.setFromAxisAngle(_dax.copy(d.w).multiplyScalar(1 / wl), wl * dt));
      const gy = Math.max(G.map.groundY(d.x, d.z, d.y), -2);
      if (d.y < gy + 0.25) {
        d.y = gy + 0.25;
        if (d.vy < -2) { d.vy *= -0.35; bus.emit('sound', 'crash', d.x, d.z); } else d.vy = 0;
        d.vx *= Math.exp(-3 * dt); d.vz *= Math.exp(-3 * dt); d.w.multiplyScalar(Math.exp(-2.5 * dt));
        if (Math.hypot(d.vx, d.vz) < 0.2 && Math.abs(d.vy) < 0.1) d.rest = true;
        if (gy < -1) { d.vy = -0.5; if (d.y < -3) this.debris.splice(i, 1); }
      }
    }
  }
  render(cam, dt) {
    const r = this.renderer;
    r.begin(cam, dt);
    const S = G.studio && G.studio.on ? G.studio : null; // (the photo studio hides some and brings its own)
    for (const v of this.list) if (!S || S.shows(v)) r.push(v);
    if (S) for (const v of S.cars()) r.push(v);
    this.updateDoors(dt);
    if (G.net) G.net.renderVehicles(r);
    if (G.drones) G.drones.render(r);
    if (G.moves) G.moves.render(r); // parachutes
    if (G.emperor) G.emperor.render(r); // the ones on cars
    for (const d of this.debris) { _dm.compose(_dv.set(d.x, d.y, d.z), d.q, _one); r.pushRaw(d.key, () => d.geo, 16, _dm, d.color); }
    r.end();
  }
  near(x, z, rad, out) { return this.hash.query(x, z, rad, out || []); }
}

function massOf(v) { return v.kind === 'car' ? v.spec.mass : v.kind === 'plane' ? (AERO[v.type] || AERO.cessna).m : v.kind === 'bike' ? 260 : v.def.hp * 1.5; }
// a plane's wingtip hitting another plane (or a car) loses that wing; fuselages bump and dent
function planePair(a, b) {
  for (const [p, o] of [[a, b], [b, a]]) {
    if (p.kind !== 'plane' || !p.q || p.destroyed) continue;
    const A = AERO[p.type] || AERO.cessna;
    _fw.set(0, 0, 1).applyQuaternion(p.q); _upv.set(0, 1, 0).applyQuaternion(p.q); _lf.set(1, 0, 0).applyQuaternion(p.q);
    const ofw = o.q ? new THREE.Vector3(0, 0, 1).applyQuaternion(o.q) : new THREE.Vector3(Math.sin(o.yaw), 0, Math.cos(o.yaw));
    const oy = o.y + (o.kind === 'plane' ? (AERO[o.type] || AERO.cessna).wy * 0.6 : 0.8);
    const ovel = o.vel || new THREE.Vector3(o.vx, o.vy || 0, o.vz);
    const rel = p.vel.clone().sub(ovel).length();
    for (const [sgn, part] of [[1, 'wingL'], [-1, 'wingR']]) {
      if (!p.parts[part]) continue;
      for (const f of [0.45, 0.25]) {
        const tx = p.x + _lf.x * sgn * A.span * f + _upv.x * A.wy, ty = p.y + _lf.y * sgn * A.span * f + _upv.y * A.wy, tz = p.z + _lf.z * sgn * A.span * f + _upv.z * A.wy;
        // distance to the other's fuselage line
        const rx = tx - o.x, ry = ty - oy, rz = tz - o.z;
        const t = clamp(rx * ofw.x + ry * ofw.y + rz * ofw.z, -o.def.len / 2, o.def.len / 2);
        const dd = Math.hypot(rx - ofw.x * t, ry - ofw.y * t, rz - ofw.z * t);
        if (dd < o.def.wid / 2 + 0.7 && rel > 4) {
          p.hitWing(part, rel);
          o.damage(rel * 18, p.driver); o.dentWorld(tx, ty, tz, -(_lf.x * sgn), 0, -(_lf.z * sgn), rel);
          break;
        }
      }
    }
  }
}
function collidePair(a, b) {
  const afx = Math.sin(a.yaw), afz = Math.cos(a.yaw), bfx = Math.sin(b.yaw), bfz = Math.cos(b.yaw);
  // smooth sides: the nearest points of the two bodies' centre lines (rows of circles used to hook into each other side by side)
  const a0 = a.circles[0], a1 = a.circles[a.circles.length - 1], b0 = b.circles[0], b1 = b.circles[b.circles.length - 1];
  const aLo = Math.min(a0, a1), aHi = Math.max(a0, a1), bLo = Math.min(b0, b1), bHi = Math.max(b0, b1);
  {
    const ex = b.x - a.x, ez = b.z - a.z, k = afx * bfx + afz * bfz, da = ex * afx + ez * afz, db = ex * bfx + ez * bfz, den = 1 - k * k;
    let oa, ob;
    if (den > 0.02) { oa = clamp((da - k * db) / den, aLo, aHi); ob = clamp(oa * k - db, bLo, bHi); oa = clamp(da + ob * k, aLo, aHi); }
    else { const p = da + bLo * k, q = da + bHi * k; oa = clamp((Math.max(aLo, Math.min(p, q)) + Math.min(aHi, Math.max(p, q))) / 2, aLo, aHi); ob = clamp(oa * k - db, bLo, bHi); } // side by side: push in the middle
    const ax = a.x + afx * oa, az = a.z + afz * oa, bx = b.x + bfx * ob, bz = b.z + bfz * ob;
    let dx = bx - ax, dz = bz - az, d2 = dx * dx + dz * dz;
    const R = a.circR + b.circR;
    if (d2 >= R * R) return;
    if (d2 < 1e-4) { dx = ex + 1e-3; dz = ez; d2 = dx * dx + dz * dz; }
    const d = Math.sqrt(d2), nx = dx / d, nz = dz / d, pen = Math.max(0, R - d);
    const ma = a.static ? 1e9 : massOf(a), mb = b.static ? 1e9 : massOf(b);
    const ta = mb / (ma + mb), tb = ma / (ma + mb);
    if (!a.static) { a.x -= nx * pen * ta; a.z -= nz * pen * ta; }
    if (!b.static) { b.x += nx * pen * tb; b.z += nz * pen * tb; }
    const rv = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
    if (rv < 0) {
      const j = -1.3 * rv;
      if (!a.static) { a.vx -= nx * j * ta; a.vz -= nz * j * ta; }
      if (!b.static) { b.vx += nx * j * tb; b.vz += nz * j * tb; }
      // off-centre hits spin the cars
      const px = (ax + bx) / 2, pz = (az + bz) / 2;
      for (const [v, s2, t2] of [[a, -1, ta], [b, 1, tb]]) {
        if (v.static || v.kind !== 'car') continue;
        const rx = px - v.x, rz = pz - v.z, dvx = s2 * nx * j * t2, dvz = s2 * nz * j * t2;
        const dw = clamp((rz * dvx - rx * dvz) * 6 / (v.def.len * v.def.len), -2.5, 2.5);
        v.yawRate += dw; v.r = (v.r || 0) + dw;
      }
      if (-rv > 4) {
        if (a.kind === 'car') a.carImpact(px, pz, -nx, -nz, -rv * tb * 1.2);
        if (b.kind === 'car') b.carImpact(px, pz, nx, nz, -rv * ta * 1.2);
      }
      if (-rv > 5) { a.crash(-rv * tb * 1.2, b); b.crash(-rv * ta * 1.2, a); bus.emit('vcollide', a, b, -rv); }
    }
  }
}

// =================================================================== skid marks (one draw call, ring buffer)
const SKID_MAX = 700;
export class SkidMarks {
  constructor(scene) {
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(SKID_MAX * 4 * 3);
    const idx = new Uint16Array(SKID_MAX * 6);
    for (let i = 0; i < SKID_MAX; i++) { const v = i * 4, k = i * 6; idx[k] = v; idx[k + 1] = v + 2; idx[k + 2] = v + 1; idx[k + 3] = v + 1; idx[k + 4] = v + 2; idx[k + 5] = v + 3; }
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x0c0c0c, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    scene.add(this.mesh);
    this.n = 0; this.head = 0; this.dirty = false;
  }
  quad(ax, az, bx, bz, y) {
    const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz);
    if (l < 0.05 || l > 4) return;
    const px = (-dz / l) * 0.13, pz = (dx / l) * 0.13;
    const o = this.head * 12, P = this.pos;
    P[o] = ax - px; P[o + 1] = y; P[o + 2] = az - pz; P[o + 3] = ax + px; P[o + 4] = y; P[o + 5] = az + pz;
    P[o + 6] = bx - px; P[o + 7] = y; P[o + 8] = bz - pz; P[o + 9] = bx + px; P[o + 10] = y; P[o + 11] = bz + pz;
    this.head = (this.head + 1) % SKID_MAX; this.n = Math.min(this.n + 1, SKID_MAX); this.dirty = true;
  }
  add(v, x1, z1, x2, z2, vy) {
    const y = Math.max(G.map.groundY(x1, z1, vy), vy) + 0.02;
    const L = v.skidLast;
    if (L) { this.quad(L[0], L[1], x1, z1, y); this.quad(L[2], L[3], x2, z2, y); }
    v.skidLast = [x1, z1, x2, z2];
  }
  update() {
    if (!this.dirty) return;
    this.dirty = false;
    this.mesh.geometry.attributes.position.needsUpdate = true;
    this.mesh.geometry.setDrawRange(0, this.n * 6);
  }
}
