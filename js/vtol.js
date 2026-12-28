// How the Sky Emperor flies. Two ways, and everything in between while the rotors tilt:
//   up on its rotors it hangs in the air like a helicopter: stick to go, triggers (Shift / Space) up and down
//   with the rotors forward it's an aeroplane: twice as fast and more, it banks into its turns, and it can't stall
// It carries its own autopilot (v.ap), which is what keeps it up there while you walk around inside:
//   { m: 'hold', x, y, z }   hang there          { m: 'orbit', x, z, r, y }   fly a wide circle round a point
//   { m: 'goto', x, z, land } fly there, tilt back, stop over it (and set her down)      { m: 'land', x, z }
import { G, bus, clamp, smooth, angWrap } from './game.js';
import { WORLD } from './map.js';

export const TOP = { hover: 26, slow: 44, cruise: 64, fast: 100 };
const TILT = 2.4, CEIL = 400;                                             // seconds to tilt, how high it goes
const SPOTS = [[0, 0], [0, 7.4], [0, -5.2], [2.4, -4.6], [-2.4, -4.6]];
// what it can hit something with: [x, z, radius, height]
const HULL = [[0, -10, 1.7, 2.2], [0, -6.2, 2.2, 0.4], [0, -2.6, 2.3, 0.4], [0, 1, 2.3, 0.4], [0, 4.8, 2.3, 0.4], [0, 8.8, 2.0, 0.5], [7.2, -4.6, 2.3, 3.7], [-7.2, -4.6, 2.3, 3.7], [6.2, 5.2, 2.3, 3.4], [-6.2, 5.2, 2.3, 3.4]];
const _col = { x: 0, z: 0, nx: 0, nz: 0, hit: 0 };
const offMap = (x, z) => x > WORLD.maxX + 500 || x < WORLD.minX - 500 || z > WORLD.maxZ + 500 || z < WORLD.minZ - 500;
export const wrapSmooth = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };

export function vtolFloor(v) { // what the wheels come down on: the ground, a roof, the water
  const s = Math.sin(v.yaw), c = Math.cos(v.yaw); let f = -9;
  for (const [ox, oz] of SPOTS) { const x = v.x + ox * c + oz * s, z = v.z - ox * s + oz * c, g = G.map.groundY(x, z, v.y), r = G.city.topAt(x, z, 0.8, v.y + 0.9); f = Math.max(f, g < -1 ? -0.45 : g, r); }
  return f;
}
// the highest thing along a line, so the autopilot stays over it
function tallest(x0, z0, x1, z1, n = 8, r = 14) { let t = 0; for (let i = 0; i <= n; i++) t = Math.max(t, G.city.topAt(x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n, r)); return t; }
// hands off: the autopilot takes it from here
export function engage(v, to) {
  if (v.grounded && !(to && to.m === 'goto')) { v.ap = null; return; }
  if (to) { v.ap = to; return; }
  if (v.tiltTo) {
    const r = 300, s = 1, x = v.x + Math.cos(v.yaw) * r * s, z = v.z - Math.sin(v.yaw) * r * s, X = clamp(x, WORLD.minX + r + 90, WORLD.maxX - r - 90), Z = clamp(z, WORLD.minZ + r + 90, WORLD.maxZ - r - 90);
    let top = 0; for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2; top = Math.max(top, G.city.topAt(X + Math.cos(a) * r, Z + Math.sin(a) * r, 24)); }
    v.ap = { m: 'orbit', x: X, z: Z, r, y: clamp(Math.max(v.y, top + 32, 95), 0, CEIL - 20) };
  } else v.ap = { m: 'hold', x: v.x + v.vx * 1.4, y: Math.max(v.y, vtolFloor(v) + 5), z: v.z + v.vz * 1.4 };
}
// [forward, turn, up], all -1..1
function auto(v, vF, floor) {
  const a = v.ap, dx = a.x - v.x, dz = a.z - v.z, l = Math.hypot(dx, dz), lift = (y, k = 0.12) => clamp((y - v.y) * k - v.vy * 0.05, -1, 1);
  if (a.m === 'hold' || a.m === 'land') {
    v.tiltTo = 0; const near = l < 30 && Math.abs(vF) < 14; if (near) { v.x += dx * Math.min(1, v._dt * 0.45); v.z += dz * Math.min(1, v._dt * 0.45); }
    if (a.m === 'land') { if (v.grounded) { v.ap = null; bus.emit('emperorDown', v); return [0, 0, 0]; } return [0, 0, near && l < 5 ? -1 : 0]; } return [0, 0, lift(a.y, 0.25)];
  }
  if (a.m === 'orbit') {
    v.tiltTo = v.y - floor > 12 ? 1 : 0; const out = Math.atan2(-dx, -dz), off = clamp((l - a.r) / 90, -1, 1), want = out + Math.PI / 2 + off * 0.9, err = angWrap(want - v.yaw); // (round it to the left, like the seats look)
    return [a.fast ? 0.4 : -0.3, clamp(-err * 1.5, -0.62, 0.62), lift(a.y, 0.06)];
  }
  // goto: over the roofs, then slow down and stop above it
  const err = angWrap(Math.atan2(dx, dz) - v.yaw), far = l > (a.far ? 340 : 300), head = Math.max(0, Math.cos(err)); if (far) a.far = true; else if (l < 290) a.far = false;
  if ((a.lookT = (a.lookT || 0) - v._dt) <= 0) { a.lookT = 0.8; const s = Math.sin(v.yaw), c = Math.cos(v.yaw), q = Math.min(l, 420); a.top = tallest(v.x, v.z, v.x + s * q, v.z + c * q, 10, 16); if (l < 340) a.end = Math.max(0, G.city.topAt(a.x, a.z, 14)); }
  const cruise = Math.max(a.alt || 110, (a.top || 0) + 26);
  if (far) { v.tiltTo = v.y - floor > 26 && Math.abs(err) < 1.3 ? 1 : v.tiltTo; return [v.tilt > 0.5 ? (v.y < cruise - 40 ? 0 : 0.7) : head * 0.7, clamp(-err * 1.5, -0.8, 0.8), lift(cruise, 0.06)]; }
  v.tiltTo = 0; if (l < 5 && Math.abs(vF) < 4) { v.ap = a.land ? { m: 'land', x: a.x, z: a.z } : { m: 'hold', x: a.x, y: Math.max(floor + (a.hover || 26), (a.end || 0) + 14), z: a.z }; bus.emit('emperorThere', v, a); return [0, 0, 0]; }
  const y = Math.max((a.top || 0) + 18, floor + 30); return [clamp(l / 60, 0.06, 1) * head - (vF > l * 0.5 ? 0.6 : 0), clamp(-err * 1.6, -1, 1), lift(l < 40 ? Math.max((a.end || 0) + 16, floor + (a.hover || 26)) : y, 0.14)];
}

export function vtolStep(v, dt) {
  const d = v.def, c = v.ctrl; v._dt = dt; v.tilt = v.tilt || 0; v.tiltTo = v.tiltTo || 0; if (v.gearT === undefined) v.gearT = 1;
  if (v.frozen) { v.vx = v.vz = v.vy = 0; v.speed = 0; v.rotor += dt * v.spool * 26; v.spool = clamp(v.spool + (v.frozen === 'hot' ? dt / 3 : -dt / 6), 0, 1); v.tilt = Math.max(0, v.tilt - dt / TILT); v.tiltTo = 0; v.gearT = Math.min(1, v.gearT + dt); v.pitch = smooth(v.pitch, 0, 4, dt); v.roll = smooth(v.roll, 0, 4, dt); return; }
  const pilot = !!v.driver && !(v.ap && v.ap.cs) && !v.broken && !v.destroyed, ap = !pilot && !v.broken && !v.destroyed ? v.ap : null; if (pilot) v.ap = null;
  if (pilot || ap) v.spool = Math.min(1, v.spool + dt / 2.8); else if (v.grounded || v.destroyed) v.spool = Math.max(0, v.spool - dt / 8);
  v.rotor += dt * (v.spool * 26 + (v.broken && !v.grounded ? 9 : 0));
  if (v.destroyed) {
    if (!v.grounded) { v.vy -= 15 * dt; v.x += v.vx * dt; v.y += v.vy * dt; v.z += v.vz * dt; v.yaw += dt * 0.9; v.roll += dt * 0.5; const f = vtolFloor(v); if (v.y <= f) { v.y = f; v.vy = 0; v.vx *= 0.2; v.vz *= 0.2; v.grounded = true; if (G.weapons) G.weapons.explode(v.x, v.y + 2, v.z, 12, 160, null); } }
    v.fireT += dt; if (v.fireT < 25 && Math.random() < dt * 14 && G.weapons) G.weapons.smoke(v.x + (Math.random() - 0.5) * 8, v.y + 3, v.z + (Math.random() - 0.5) * 8, 2.2, true); return;
  }
  let fx = Math.sin(v.yaw), fz = Math.cos(v.yaw), lx = fz, lz = -fx, vF = (v.vx * fx + v.vz * fz) / (v._cg || 1), vL = v.vx * lx + v.vz * lz; // (_cg: climbing, less of its speed goes forward)
  const floor = vtolFloor(v), h = v.y - floor, lift = v.spool > 0.8 && !v.broken;
  let thr = 0, steer = 0, up = 0; if (ap) [thr, steer, up] = auto(v, vF, floor); else if (pilot) { thr = clamp(c.throttle, -1, 1); steer = clamp(c.steer, -1, 1); up = clamp((c.wheelie ? 1 : 0) - (c.stoppie ? 1 : 0) + (c.pitch || 0), -1, 1); }
  // ---- the rotors tilt
  if (v.broken) v.tiltTo = 0; const t0 = v.tilt; v.tilt = clamp(v.tilt + clamp(v.tiltTo - v.tilt, -dt / TILT, dt / TILT), 0, 1); if (t0 !== v.tilt && (v.tilt === 0 || v.tilt === 1)) bus.emit('tilted', v);
  const w = wrapSmooth(v.tilt), g0 = v.gearT; v.gearT = clamp(v.gearT + (v.tilt > 0.5 || h > 45 ? -1 : 1) * dt * 0.8, 0, 1); if (g0 !== v.gearT && (v.gearT === 0 || v.gearT === 1)) bus.emit('sound', 'cardoor', v.x, v.z);
  // ---- along and round
  if (v.grounded) { vF = smooth(vF, 0, 5, dt); vL = smooth(vL, 0, 6, dt); v.yawRate = smooth(v.yawRate, lift && pilot ? -steer * 0.4 : 0, 4, dt); v.gam = 0; }
  else {
    const want = thr * (thr > 0 ? TOP.hover : 11) * (lift ? 1 : 0.3), aH = vF > want + 6 ? -Math.min(15, 3 + (vF - want) * 0.32) : clamp((want - vF) * 0.75, -8, 7), Vt = thr > 0 ? TOP.cruise + (TOP.fast - TOP.cruise) * thr : TOP.cruise + (TOP.cruise - TOP.slow) * thr, aP = clamp((Vt - vF) * 0.6, -8, 13);
    vF += (aH * (1 - w) + aP * w) * dt; vL = smooth(vL, 0, 0.7 + w * 2.2, dt);
    // the nose: it climbs and dives, and pulls up by itself before it touches anything
    const low = clamp((26 - h) / 14, 0, 1) * w, gam = up > 0 ? up * 0.48 : up * 0.44 * (1 - low); v.gam = smooth(v.gam || 0, Math.max(gam, low > 0.6 ? 0.16 : -1) * w * (v.y > CEIL - 12 ? 0 : 1), 1.7, dt);
    const turn = v.broken ? 1.1 : -steer * ((1.05 - 0.3 * clamp(Math.abs(vF) / 26, 0, 1)) * (1 - w) + 0.66 * w); v.yawRate = smooth(v.yawRate, turn, v.broken ? 1 : ap ? 1.4 : 2.6, dt);
  }
  // ---- up and down
  if (v.broken && !v.grounded) v.vy = Math.max(-26, v.vy - 7 * dt);
  else {
    let hov = !lift ? (v.grounded ? 0 : -5) : !pilot && !ap ? -2.5 : up > 0 ? up * d.climb : up * d.sink; if (hov < 0) hov = Math.max(hov, -(1.3 + h * 0.75)); if (v.grounded && hov < 0) hov = 0;
    v.vy = smooth(v.vy, hov * (1 - w) + vF * Math.sin(v.gam || 0) * w, v.grounded ? 5 : 2 + w, dt);
  }
  v.yaw = angWrap(v.yaw + v.yawRate * dt); fx = Math.sin(v.yaw); fz = Math.cos(v.yaw); lx = fz; lz = -fx; const cg = v._cg = 1 - (1 - Math.cos(v.gam || 0)) * w;
  v.vx = fx * vF * cg + lx * vL; v.vz = fz * vF * cg + lz * vL; v.x += v.vx * dt; v.z += v.vz * dt; v.y = Math.min(v.y + v.vy * dt, CEIL);
  if (!offMap(v.x, v.z)) { const m = 70; v.x = clamp(v.x, WORLD.minX + m, WORLD.maxX - m); v.z = clamp(v.z, WORLD.minZ + m, WORLD.maxZ - m); }
  // ---- walls
  let hit = 0; for (const [ox, oz, r, hy] of HULL) {
    const px = v.x + lx * ox + fx * oz, pz = v.z + lz * ox + fz * oz; if (!G.city.collideCircle(px, pz, r, v.y + hy, _col)) continue; v.x += _col.x - px; v.z += _col.z - pz; const vn = -(v.vx * _col.nx + v.vz * _col.nz);
    if (vn > 0) { v.vx += _col.nx * vn * 1.4; v.vz += _col.nz * vn * 1.4; hit = Math.max(hit, vn); }
  }
  if (hit > 4 && !(v.hitT > G.t)) { v.hitT = G.t + 0.25; v.bump = Math.min(1, hit / 30); v.damage(hit * hit * 1.1, null); bus.emit('crash', v, Math.min(20, hit * 0.6), null); if (G.weapons.sparks) G.weapons.sparks(_col.x || v.x, v.y + 3, _col.z || v.z, 12); if (hit > 26) v.tiltTo = 0; }
  // ---- down
  const f2 = vtolFloor(v); if (v.y <= f2 + 0.02) {
    const imp = -v.vy; v.y = f2; if (v.vy < 0) v.vy = 0;
    if (!v.grounded) { v.grounded = true; if (v.broken) { v.explode(); return; } if (imp > 9) { v.damage((imp - 9) * 90, null); bus.emit('crash', v, imp, null); } bus.emit('sound', 'thud', v.x, v.z); bus.emit('emperorTouch', v, imp); if (f2 < -0.1) bus.emit('splash', v); }
  } else if (h > 0.3 || v.vy > 0.5) v.grounded = false;
  // ---- how it hangs in the air
  const air = !v.grounded, calm = ap ? 0.42 : 1, t = G.t || 0, hang = air ? (1 - w) * clamp(1 - Math.abs(vF) / 10, 0, 1) : 0, slow = clamp((vF - thr * TOP.hover) / 30, -0.4, 1) * (1 - w);
  v.pitch = smooth(v.pitch, air ? ((thr * 0.13 - slow * 0.14) * (1 - w) - (v.gam || 0) * 0.9 * w) * calm + Math.sin(t * 0.9) * 0.006 * hang : 0, air ? 2 : 4, dt);
  v.roll = smooth(v.roll, air ? (steer * (0.1 * (1 - w) + 0.82 * w) + vL * 0.006) * calm + Math.sin(t * 0.7 + 2) * 0.007 * hang : 0, air ? 1.9 : 4, dt);
  if (v.spool > 0.6 && v.tilt < 0.5 && h < 16) { v.wash(dt, f2, h * 0.8); v.wash(dt, f2, h * 0.8); }
  v.speed = vF; v.alt = h;
  if (v.health <= 0 && !v.broken) { v.broken = true; bus.emit('vehicleBroken', v); }
  if (v.broken && v.grounded) v.breakdown(dt); else if (v.broken && Math.random() < dt * 14 && G.weapons) G.weapons.smoke(v.x + (Math.random() - 0.5) * 10, v.y + 4, v.z + (Math.random() - 0.5) * 6, 2, true);
}
