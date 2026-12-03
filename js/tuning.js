// Race Eligible cars (the real 3D-modelled ones), the stats every car drives with, and Auto Shop upgrades.
// carSpec() turns a vehicle definition + its installed upgrades into the numbers the physics, the engine
// sound, the Vehicle Info app and the race matchmaking all use.

// real-ish base figures for the Race Eligible cars (top speed in m/s, 0-100 km/h in s, grip/brake in g)
export const RACE_CARS = {
  hatch: { hp: 110, kg: 1080, drive: 'FWD', top: 48, t100: 9.8, grip: 0.92, brake: 0.95, gears: 5, redline: 6800, idle: 850, sound: 'i4' },
  datsun: { hp: 165, kg: 1240, drive: 'RWD', top: 56, t100: 8.0, grip: 0.93, brake: 0.92, gears: 5, redline: 6800, idle: 800, sound: 'i6' },
  muscle: { hp: 330, kg: 1560, drive: 'RWD', top: 66, t100: 5.6, grip: 0.95, brake: 0.98, gears: 5, redline: 6200, idle: 700, sound: 'v8' },
  rotary: { hp: 255, kg: 1280, drive: 'RWD', top: 69, t100: 5.4, grip: 1.02, brake: 1.02, gears: 5, redline: 8500, idle: 1000, sound: 'rotary' },
  challenger: { hp: 485, kg: 1890, drive: 'RWD', top: 75, t100: 4.6, grip: 0.98, brake: 1.0, gears: 6, redline: 6400, idle: 650, sound: 'v8' },
};
export const isRaceEligible = (type) => !!RACE_CARS[type];

// Auto Shop catalogue: [name, price, effect]
export const UPGRADES = [
  { id: 'engine', name: 'Engine', icon: '⚙️', levels: [['Stock', 0], ['Street tune', 4500, { power: 1.1 }], ['Sport build', 13000, { power: 1.22 }], ['Race build', 32000, { power: 1.38 }]] },
  { id: 'turbo', name: 'Forced induction', icon: '🌀', levels: [['None', 0], ['Turbo', 16000, { power: 1.15, turbo: 1 }], ['Twin turbo', 38000, { power: 1.3, turbo: 2 }]] },
  { id: 'trans', name: 'Transmission', icon: '🕹️', levels: [['Stock', 0], ['Short-shift kit', 5500, { shift: 0.7, accel: 1.03 }], ['Sequential race box', 17000, { shift: 0.4, accel: 1.07 }]] },
  { id: 'tires', name: 'Tyres', icon: '🛞', levels: [['Stock', 0], ['Sport', 2800, { grip: 0.06 }], ['Semi-slicks', 8500, { grip: 0.13 }], ['Race slicks', 19000, { grip: 0.22 }]] },
  { id: 'brakes', name: 'Brakes', icon: '🛑', levels: [['Stock', 0], ['Sport pads', 2500, { brake: 0.12 }], ['Big brake kit', 8000, { brake: 0.25 }], ['Carbon ceramics', 21000, { brake: 0.4 }]] },
  { id: 'susp', name: 'Suspension', icon: '🔩', levels: [['Stock', 0], ['Lowering springs', 3200, { grip: 0.03, steer: 1.05, roll: 0.7 }], ['Coilovers', 9500, { grip: 0.07, steer: 1.1, roll: 0.45 }]] },
  { id: 'weight', name: 'Weight reduction', icon: '🪶', levels: [['Stock', 0], ['Stage 1', 6000, { mass: 0.95 }], ['Stage 2', 15000, { mass: 0.9 }], ['Stage 3', 32000, { mass: 0.84 }]] },
];

const G0 = 9.81, ROLL = 0.15;
const DRIVE_SHARE = { FWD: 0.62, RWD: 0.7, AWD: 0.95 };

// time to reach vt with the drive model (traction limited low down, power limited up high, minus drag)
function accelTime(sp, vt, shifts = true) {
  let v = 0, t = 0, gear = 1;
  const dt = 0.02;
  while (v < vt && t < 60) {
    let a = Math.min(sp.trac, sp.pm / Math.max(v, 2)) * sp.accelMul - sp.c2 * v * v - ROLL;
    if (shifts && gear < sp.gears && v > sp.top * Math.pow(gear / sp.gears, 0.8) * 0.97) { gear++; t += sp.shift; }
    if (a <= 0.01) return 60;
    v += a * dt; t += dt;
  }
  return t;
}

const CACHE = new Map();
export function carSpec(def, tune) {
  const key = def.id + '|' + (tune ? UPGRADES.map((u) => tune[u.id] | 0).join('') : '');
  let sp = CACHE.get(key);
  if (sp) return sp;
  const rc = RACE_CARS[def.id];
  const base = rc || {
    hp: Math.round(def.acc * def.max * 0.9), kg: def.mass || Math.round(Math.min(3500, Math.max(800, def.len * def.wid * 150))),
    drive: def.cls === 'Utility' && def.len > 5 ? 'RWD' : def.cls === 'Fun' ? 'RWD' : 'FWD', top: def.max, t100: null,
    grip: 0.78 + (def.grip || 7) * 0.026, brake: 0.9, gears: def.max > 50 ? 6 : 5, redline: def.max > 50 ? 7200 : 6200, idle: 800,
    sound: def.cls === 'Muscle' || def.cls === 'Emergency' ? 'v8' : def.cls === 'Super' ? 'v12' : def.len > 5 ? 'diesel' : 'i4',
  };
  // effects of installed upgrades
  const fx = { power: 1, mass: 1, grip: 0, brake: 0, shift: 1, accel: 1, steer: 1, roll: 1, turbo: 0 };
  const installed = {};
  if (tune) for (const u of UPGRADES) {
    const lv = tune[u.id] | 0;
    if (!lv || !u.levels[lv]) continue;
    installed[u.id] = lv;
    const e = u.levels[lv][2] || {};
    if (e.power) fx.power *= e.power;
    if (e.mass) fx.mass *= e.mass;
    if (e.grip) fx.grip += e.grip;
    if (e.brake) fx.brake += e.brake;
    if (e.shift) fx.shift *= e.shift;
    if (e.accel) fx.accel *= e.accel;
    if (e.steer) fx.steer *= e.steer;
    if (e.roll) fx.roll *= e.roll;
    if (e.turbo) fx.turbo = e.turbo;
  }
  const grip = base.grip + fx.grip;
  sp = {
    id: def.id, race: !!rc, mass: base.kg * fx.mass, hp: Math.round(base.hp * fx.power), drive: base.drive,
    grip, brake: base.brake + fx.brake, gears: base.gears, redline: base.redline, idle: base.idle, sound: base.sound,
    turbo: fx.turbo, shift: 0.24 * fx.shift, steerMul: fx.steer, rollMul: fx.roll, accelMul: fx.accel,
    trac: grip * G0 * DRIVE_SHARE[base.drive], c2: 0, pm: 0, top: base.top, installed,
  };
  // calibrate drag so the stock car hits its quoted 0-100 (or, for ordinary cars, its old arcade pace a bit slower)
  const stock = Object.assign({}, sp, { trac: base.grip * G0 * DRIVE_SHARE[base.drive], accelMul: 1, shift: 0.24 });
  const vt = Math.min(27.78, base.top * 0.85);
  let want = base.t100;
  if (!want) { let v = 0, t = 0; while (v < vt && t < 60) { v += def.acc * (1 - (v / def.max) ** 2) * 0.02; t += 0.02; } want = t * 1.12; }
  // (time vs drag isn't monotonic once traction is the limit, so scan instead of bisecting)
  let best = 1e9;
  for (let i = 0; i <= 120; i++) {
    const c2 = 1e-5 * Math.pow(2000, i / 120);
    stock.c2 = c2; stock.pm = c2 * base.top ** 3 + ROLL * base.top;
    const e = Math.abs(accelTime(stock, vt) - want);
    if (e < best - 1e-3) { best = e; sp.c2 = c2; }
  }
  // power per kg with the upgrades; the top speed follows from power vs drag
  sp.pm = (sp.c2 * base.top ** 3 + ROLL * base.top) * fx.power / fx.mass;
  let top = base.top;
  for (let i = 0; i < 30; i++) top = Math.cbrt(Math.max(1, (sp.pm - ROLL * top) / sp.c2));
  sp.top = top;
  sp.t100 = accelTime(sp, 27.78);
  // the speed you actually see on a long straight (the asymptotic top speed takes forever)
  { let v = 0; for (let t = 0; t < 45; t += 0.05) v += Math.max(0, Math.min(sp.trac, sp.pm / Math.max(v, 2)) * sp.accelMul - sp.c2 * v * v - ROLL) * 0.05; sp.vmax = v; }
  sp.stop100 = 27.78 * 27.78 / (2 * sp.brake * G0); // 100-0 km/h braking distance in metres
  sp.pi = perfIndex(sp);
  sp.cls = piClass(sp.pi);
  CACHE.set(key, sp);
  return sp;
}

const nrm = (v, a, b) => Math.max(0, Math.min(1, (v - a) / (b - a)));
export function perfIndex(sp) {
  const s = 0.35 * nrm(sp.vmax || sp.top, 38, 84) + 0.3 * nrm(12 - Math.min(sp.t100, 12), 0, 9) + 0.2 * nrm(sp.grip, 0.85, 1.32) + 0.15 * nrm(sp.brake, 0.85, 1.5);
  return Math.round(100 + 899 * s);
}
export const CLASSES = [['D', 0, '#4dabf7'], ['C', 300, '#51cf66'], ['B', 450, '#fcc419'], ['A', 600, '#ff922b'], ['S', 750, '#f03e3e']];
export function piClass(pi) { let c = CLASSES[0]; for (const k of CLASSES) if (pi >= k[1]) c = k; return { letter: c[0], color: c[2] }; }

// ---------------------------------------------------------------- bikes
// Every bike can race (in Bike Races, never against cars) and be tuned. Same Auto Shop parts at 60% of the car
// price; a pedal bike only takes the parts that make sense without an engine.
export const isBikeRaceEligible = (def) => !!def && def.kind === 'bike';
const PEDAL = { bmx: true };
const BIKE_BASE = { bmx: [0, 11], scooter: [4, 95], dirt: [30, 115], chopper: [75, 310], naked: [80, 190], sport: [100, 175], superbike: [200, 200], policebike: [110, 260] }; // [hp, kg]
export function upgradesFor(def) { return def && PEDAL[def.id] ? UPGRADES.filter((u) => u.id !== 'engine' && u.id !== 'turbo' && u.id !== 'trans') : UPGRADES; }
export function partPrice(def, u, lv) { const p = u.levels[lv][1]; return def && def.kind === 'bike' ? Math.round(p * 0.6 / 100) * 100 : p; }

const BCACHE = new Map();
export function bikeSpec(def, tune) {
  const ups = upgradesFor(def);
  const key = def.id + '|' + (tune ? ups.map((u) => tune[u.id] | 0).join('') : '');
  let sp = BCACHE.get(key);
  if (sp) return sp;
  const fx = { power: 1, mass: 1, grip: 0, brake: 0, accel: 1, steer: 1, turbo: 0 }, installed = {};
  if (tune) for (const u of ups) {
    const lv = tune[u.id] | 0;
    if (!lv || !u.levels[lv]) continue;
    installed[u.id] = lv;
    const e = u.levels[lv][2] || {};
    if (e.power) fx.power *= e.power;
    if (e.mass) fx.mass *= e.mass;
    if (e.grip) fx.grip += e.grip;
    if (e.brake) fx.brake += e.brake;
    if (e.accel) fx.accel *= e.accel;
    if (e.steer) fx.steer *= e.steer;
    if (e.turbo) fx.turbo = e.turbo;
  }
  const [hp, kg] = BIKE_BASE[def.id] || [Math.round(def.acc * def.max * 0.12), 200];
  const gripMul = 1 + fx.grip * 1.1;
  sp = {
    id: def.id, bike: true, race: true, pedal: !!PEDAL[def.id], installed, turbo: fx.turbo,
    hp: Math.round(hp * fx.power), mass: kg * fx.mass,
    max: def.max * Math.cbrt(fx.power / fx.mass), // more power against the same drag: a higher top end
    // (the launch is grip/wheelie limited: power shows up mostly at the top end, the pull gains up to +12 m/s^2)
    acc: Math.min(def.acc * (1 + (fx.power * fx.accel / fx.mass - 1) * 0.4), def.acc + 12),
    brake: 22 * (1 + fx.brake * 0.8), // m/s^2
    gripMul, steerMul: fx.steer, grip: 0.16 * (def.grip || 10) * gripMul, // (g, for the stats)
  };
  // the physics: dv/dt = acc * (1 - (v/max)^2)
  let v = 0, t = 0;
  while (v < 27.78 && t < 60) { v += sp.acc * (1 - (v / sp.max) ** 2) * 0.02; t += 0.02; if (sp.max <= 27.8 && v >= sp.max * 0.995) { t = 60; break; } }
  sp.t100 = t;
  v = 0; for (let k = 0; k < 900; k++) v += sp.acc * Math.max(0, 1 - (v / sp.max) ** 2) * 0.05;
  sp.vmax = v; sp.top = sp.max;
  sp.stop100 = 27.78 * 27.78 / (2 * sp.brake);
  sp.pi = bikePI(sp);
  sp.cls = piClass(sp.pi);
  BCACHE.set(key, sp);
  return sp;
}
export function bikePI(sp) {
  const s = 0.4 * nrm(sp.vmax, 10, 90) + 0.3 * nrm(8 - Math.min(sp.t100, 8), 0, 7) + 0.15 * nrm(sp.grip, 1.2, 2.6) + 0.15 * nrm(sp.brake / G0, 1.8, 3.6);
  return Math.round(100 + 899 * s);
}
// stats for anything you can race: cars -> carSpec, bikes -> bikeSpec
export const specFor = (def, tune) => (def.kind === 'bike' ? bikeSpec(def, tune) : carSpec(def, tune));

// value of everything installed (for the Vehicle Info app)
export function tuneValue(tune, def) {
  let v = 0;
  if (tune) for (const u of upgradesFor(def)) { const lv = tune[u.id] | 0; for (let i = 1; i <= lv; i++) v += partPrice(def, u, i); }
  return v;
}
