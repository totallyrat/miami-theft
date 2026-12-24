// Flight model: real forces instead of "fly where the nose points".
//  * thrust (props lose thrust with speed, jets keep most of it), gravity
//  * lift from the angle of attack (stalls past the critical angle), drag = parasite + induced + gear
//  * side force against sideslip; the plane weathervanes into the airflow and the nose follows the flight path
//  * control surfaces command pitch / roll / yaw rates, with authority that grows with airspeed
//  * wheels on the ground (nose-wheel steering, brakes, rotation for take-off) or a belly slide with the gear up
//  * a missing wing halves the lift and rolls you towards the missing side
// Also the autopilot used by AI pilots in plane races.
import * as THREE from './three.js';
import { G, clamp, angWrap, angDiff, bus } from './game.js';

const RHO = 1.225, GR = 9.81;
// m kg, S wing area m², cl0/cla lift curve, as stall angle (rad), cd0/k drag, Ts static thrust N, Vd design speed,
// rates in rad/s at full authority, vr rotation speed (m/s), span m
export const AERO = {
  cessna: { m: 1100, S: 16.2, cl0: 0.3, cla: 5.0, as: 0.27, cd0: 0.032, k: 0.06, Ts: 3600, Vd: 64, prop: true, pitch: 1.0, roll: 1.5, yaw: 0.55, gearCd: 0.016, span: 11, vr: 27, wy: 2.45 },
  stunt: { m: 950, S: 10.7, cl0: 0.05, cla: 5.4, as: 0.3, cd0: 0.03, k: 0.07, Ts: 6200, Vd: 92, prop: true, pitch: 1.9, roll: 2.8, yaw: 1.0, gearCd: 0.014, span: 8, vr: 30, wy: 0.8 },
  jet: { m: 7000, S: 33, cl0: 0.25, cla: 5.2, as: 0.26, cd0: 0.045, k: 0.05, Ts: 31000, Vd: 145, prop: false, pitch: 0.75, roll: 1.4, yaw: 0.35, gearCd: 0.02, span: 13.5, vr: 58, wy: 1.35 },
  airliner: { m: 60000, S: 125, cl0: 0.35, cla: 5.0, as: 0.27, cd0: 0.04, k: 0.045, Ts: 215000, Vd: 128, prop: false, pitch: 0.45, roll: 0.65, yaw: 0.22, gearCd: 0.02, span: 34, vr: 68, wy: 2.6 },
};
export const stallSpeed = (a, flap = 0) => Math.sqrt(2 * a.m * GR / (RHO * a.S * (a.cl0 + a.cla * a.as + FLAP_CL * flap)));
// flaps come out with the landing gear below ~75% of the design speed: more lift (lower stall and rotation speeds for
// short strips like the bunkers'), a bit more drag
const FLAP_CL = 0.35, FLAP_CD = 0.012;

const _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _ax = new THREE.Vector3();
const F = new THREE.Vector3(), FW = new THREE.Vector3(), UP = new THREE.Vector3(), LF = new THREE.Vector3(), VH = new THREE.Vector3(), LD = new THREE.Vector3();

export function initPlane(v) {
  if (v.q) return;
  v.q = new THREE.Quaternion().setFromEuler(_e.set(-(v.ap || 0), v.yaw, 0, 'YXZ'));
  v.w = new THREE.Vector3();
  v.vel = new THREE.Vector3(v.vx || 0, v.vy || 0, v.vz || 0);
  v.thr = v.thr || 0; v.gearDown = true; v.gearT = 1;
  v.parts = v.parts || { wingL: true, wingR: true };
  v.grounded = true; v.aoa = 0;
}

function liftCoef(a, al) {
  const amax = a.cl0 + a.cla * a.as, aa = Math.abs(al);
  if (aa <= a.as) return a.cl0 + a.cla * al;
  // past the critical angle the wing stalls: lift collapses, then behaves like a flat plate
  const post = (al > 0 ? amax : -(a.cla * a.as - a.cl0)) * Math.max(0.45, 1 - (aa - a.as) * 3.2);
  return aa > 0.7 ? 0.95 * Math.sin(2 * al) : post;
}

// inputs: v.ctrl.throttle (W/S), steer (A/D: roll, nose wheel on the ground), wheelie (pull up), stoppie (push / brake)
// AI pilots fill v.ap_* overrides through autopilot() below
export function updatePlane(v, dt) {
  initPlane(v);
  const a = AERO[v.type] || AERO.cessna, c = v.ctrl, drv = !!v.driver;
  // sub-steps keep it stable at low frame rates
  const n = dt > 0.02 ? 3 : 2, h = dt / n;
  const pilot = v.autopilot;
  const thrIn = pilot ? pilot.thr : drv ? c.throttle : -1;
  if (pilot) v.thr = clamp(pilot.thr, 0, 1);
  else if (drv && !v.broken) v.thr = clamp(v.thr + thrIn * dt * 0.5, 0, 1);
  else v.thr = Math.max(0, v.thr - dt * 0.6);
  const pitchIn = pilot ? pilot.pitch : drv ? clamp((c.wheelie ? 1 : 0) - (c.stoppie ? 1 : 0) + (c.pitch || 0), -1, 1) : 0;
  const rollIn = pilot ? pilot.roll : drv ? c.steer : 0;
  const yawIn = pilot ? (pilot.yaw || 0) : drv ? c.steer * 0.35 : 0;
  const braking = pilot ? !!pilot.brake : drv && (c.stoppie || c.throttle < 0) && v.thr < 0.05;
  // landing gear moves over ~2 s
  v.gearT = clamp(v.gearT + (v.gearDown ? 1 : -1) * dt * 0.55, 0, 1);
  const wings = (v.parts.wingL ? 1 : 0) + (v.parts.wingR ? 1 : 0);
  // flight assist (Settings, on by default) for the person flying: see step()
  const assist = !pilot && drv && v.driver.isPlayer && G.save.data.settings.flightAssist !== false;
  if (pilot && pilot.script && wings === 2 && !v.broken) pilot.script(v, dt);       // the auto-land (autoland.js)
  else if (pilot && pilot.kin && !v.grounded && wings === 2 && !v.broken) guided(v, dt, pilot.kin);
  else for (let s = 0; s < n; s++) step(v, a, h, pitchIn, rollIn, yawIn, braking, wings, assist);
  // render angles + compatibility fields
  _e.setFromQuaternion(v.q, 'YXZ');
  v.pitch = _e.x; v.yaw = _e.y; v.roll = _e.z;
  v.vx = v.vel.x; v.vz = v.vel.z; v.vy = v.vel.y;
  FW.set(0, 0, 1).applyQuaternion(v.q);
  v.speed = v.vel.dot(FW);
  v.rotor += dt * (5 + v.thr * 55) * (v.broken ? 0.2 : 1);
  if (v.health < v.maxHealth * 0.3 && Math.random() < dt * 5 && G.weapons) G.weapons.smoke(v.x, v.y + 1.5, v.z, 0.9, v.health < v.maxHealth * 0.12);
}

function step(v, a, h, pitchIn, rollIn, yawIn, braking, wings, assist) {
  const q = v.q, vel = v.vel;
  FW.set(0, 0, 1).applyQuaternion(q); UP.set(0, 1, 0).applyQuaternion(q); LF.set(1, 0, 0).applyQuaternion(q);
  const V = vel.length(), qbar = 0.5 * RHO * V * V;
  const vf = vel.dot(FW), vu = vel.dot(UP), vl = vel.dot(LF);
  const al = Math.atan2(-vu, Math.max(Math.abs(vf), 0.5)) * (vf < 0 ? -1 : 1);
  const be = Math.atan2(vl, Math.max(Math.abs(vf), 0.5));
  v.aoa = al;
  const liftScale = wings * 0.5 + 0.04;
  const flap = v.gearDown && v.gearT > 0.5 && vf < a.Vd * 0.75 ? 1 : 0;
  v.flaps = flap;
  const CL = liftCoef(a, al) + (al > -0.1 && al < a.as ? FLAP_CL * flap : 0);
  const gear = v.gearT > 0.05 && (v.gearOk !== false);
  const CD = a.cd0 + a.k * CL * CL + (gear ? a.gearCd * v.gearT : 0) + FLAP_CD * flap + (Math.abs(al) > a.as ? 0.12 * (Math.abs(al) - a.as) * 4 : 0) + (2 - wings) * 0.02;
  F.set(0, -a.m * GR, 0);
  // thrust
  const thrust = v.broken ? 0 : a.Ts * v.thr * (a.prop ? clamp(1 - 0.62 * vf / a.Vd, 0.3, 1) : 1 - 0.12 * clamp(vf / a.Vd, 0, 1.3));
  F.addScaledVector(FW, thrust);
  if (V > 0.5) {
    VH.copy(vel).multiplyScalar(1 / V);
    LD.crossVectors(VH, LF);
    const ll = LD.length();
    if (ll > 1e-4) F.addScaledVector(LD, qbar * a.S * CL * liftScale / ll);
    F.addScaledVector(VH, -qbar * a.S * CD);
    F.addScaledVector(LF, -qbar * a.S * 0.35 * be);
  }
  // ---- attitude: rate commands + aerodynamic stability, authority grows with airspeed
  const vs = stallSpeed(a, flap);
  const eff = clamp(qbar / (0.5 * RHO * (vs * 1.1) ** 2), 0, 1.5);
  const stab = clamp(qbar / (0.5 * RHO * vs * vs), 0, 2);
  const w = v.w;
  // flight assist: the stick stops pulling at the edge of the stall
  // (and as the airspeed runs out: no zooming up until it stops flying)
  if (assist && pitchIn > 0 && !v.grounded) pitchIn *= clamp((a.as * 0.92 - al) / (a.as * 0.25), 0, 1) * clamp((V - vs * 1.1) / (vs * 0.35), 0, 1);
  let tx = -pitchIn * a.pitch * Math.min(eff, 1.15), ty = -yawIn * a.yaw * Math.min(eff, 1.2), tz = rollIn * a.roll * Math.min(eff, 1.2);
  // the nose follows the flight path (pitch stability) and swings into the wind (weathervane)
  let trim = 0.03;
  if (assist && !v.grounded && V > 5) {
    // hands off the stick, the assist trims for level flight: it holds the angle of attack that carries the weight
    // (more in a bank, so turns don't sink), levels off a climb or a dive, and keeps the wings within 60°
    // (the Corkscrew is an aerobatic plane: it still rolls all the way round)
    _e.setFromQuaternion(q, 'YXZ');
    const bank = _e.z, e1 = Math.min(eff, 1), CLl = a.m * GR / Math.max(qbar * a.S, 1);
    if (!pitchIn && Math.abs(bank) < 1.3) {
      const cb = Math.max(Math.cos(bank), 0.4);
      trim = clamp((CLl / cb - a.cl0 - FLAP_CL * flap) / a.cla, -0.05, a.as * 0.8);
      // the pitch rate a level turn at this bank needs (the nose has to keep coming round with the turn)
      tx -= GR * Math.sin(bank) * Math.tan(clamp(bank, -1.2, 1.2)) / V;
      tx += clamp(vel.y / V, -0.4, 0.4) * 1.6 * e1 * cb;
    }
    // near the stall the nose comes down whatever you do (and more firmly the deeper it goes); a steep climb that's
    // running out of speed gets pushed over before it gets there
    if (al > a.as * 0.8) tx += (al - a.as * 0.8) * 5;
    const gm = vel.y / V;
    if (V < vs * 1.45 && gm > 0.25) tx += (gm - 0.25) * 2.5 * clamp((vs * 1.45 - V) / (vs * 0.3), 0, 1);
    if (!rollIn && Math.abs(bank) < 1.4) tz += -bank * 1.3 * e1;  // let go and the wings come level
    // bank limit (~60°): the roll eases off as you get there, and it pulls back if you overshoot
    const maxB = v.type === 'stunt' ? 9 : 1.05;
    if (rollIn * bank > 0) {
      const room = maxB - Math.abs(bank + w.z * 0.3);           // where the roll is heading, not just where it is
      if (room < 0) tz = -Math.sign(bank) * Math.min(-room, 0.5) * 4; else if (room < 0.4) tz *= room / 0.4;
    }
  }
  tx += (al - trim) * 2.2 * stab;
  ty += be * 2.4 * stab;
  // one wing missing: the other one rolls you over
  if (wings === 1) tz += (v.parts.wingL ? 1 : -1) * 1.4 * Math.min(1, stab);
  // a stalled wing drops
  if (Math.abs(al) > a.as && V > 8) tz += Math.sin(G.t * 2.3 + v.id) * 0.6;
  // keyboards are all-or-nothing: a gentle wings-level tendency when you let go
  if (!rollIn && !v.autopilot && !assist) { _e.setFromQuaternion(q, 'YXZ'); if (Math.abs(_e.z) < 1.1) tz += -_e.z * 0.35 * Math.min(eff, 1); }
  const k = Math.min(1, h * 4);
  w.x += (tx - w.x) * k; w.y += (ty - w.y) * k; w.z += (tz - w.z) * k;
  // ---- ground: wheels (or belly)
  const gyRaw = G.map.groundY(v.x, v.z, v.y), water = gyRaw < -1, gy = water ? -1.3 : Math.max(gyRaw, 0);
  const onGround = v.y <= gy + 0.03 && vel.y <= 0.5;
  if (onGround && !water) {
    if (!v.grounded) { v.grounded = true; touchdown(v, a, Math.max(0, -vel.y)); if (v.destroyed) return; }
    const wheels = v.gearT > 0.95 && v.gearOk !== false;
    // normal force: keep it on the ground, no tipping sideways
    if (F.y < 0) F.y = 0;
    if (vel.y < 0) vel.y = 0;
    const fwdH = new THREE.Vector3(FW.x, 0, FW.z).normalize(), sideH = new THREE.Vector3(fwdH.z, 0, -fwdH.x);
    const vfh = vel.dot(fwdH), vsh = vel.dot(sideH);
    // tyres kill sideways slip; belly scraping kills everything
    vel.addScaledVector(sideH, -vsh * Math.min(1, h * (wheels ? 9 : 3)));
    const mu = wheels ? (braking ? 0.45 : 0.018) : 0.45;
    const fr = mu * GR * h;
    if (Math.abs(vfh) <= fr) vel.addScaledVector(fwdH, -vfh); else vel.addScaledVector(fwdH, -Math.sign(vfh) * fr);
    // nose-wheel steering at low speed, rudder takes over as you speed up
    if (wheels) w.y = -(v.autopilot ? v.autopilot.steer || 0 : v.ctrl.steer) * 0.7 / (1 + Math.abs(vfh) * 0.06) * Math.min(1, Math.abs(vfh) / 3 + 0.3) + w.y * Math.min(1, Math.abs(vfh) / 50);
    // pitch: rotate for take-off once fast enough, otherwise sit on the wheels; never roll on the ground
    _e.setFromQuaternion(q, 'YXZ');
    let pit = _e.x;
    const canRotate = wheels && Math.abs(vfh) > a.vr * (flap ? 0.78 : 0.85);
    w.z = 0;
    if (!canRotate) { pit += (0 - pit) * Math.min(1, h * 6); if (w.x < 0) w.x = 0; }
    pit = clamp(pit, -0.24, 0.02);
    _e.x = pit; _e.z += (0 - _e.z) * Math.min(1, h * 10);
    q.setFromEuler(_e);
    if (!wheels && Math.abs(vfh) > 4) { v.damage(Math.abs(vfh) * h * 6, null); if (Math.random() < h * 30 && G.weapons) G.weapons.emit(v.x, v.y + 0.2, v.z, (Math.random() - 0.5) * 3, 2, (Math.random() - 0.5) * 3, 0.5, 1, 0.8, 0.3, 0.1, 0.25, -6, 0.6); }
  }
  // integrate attitude (body rates) and motion
  const wl = w.length();
  if (wl > 1e-6) { _ax.copy(w).multiplyScalar(1 / wl); _q.setFromAxisAngle(_ax, wl * h); q.multiply(_q).normalize(); }
  vel.addScaledVector(F, h / a.m);
  if (vel.lengthSq() > 260 * 260) vel.setLength(260);
  v.x += vel.x * h; v.y += vel.y * h; v.z += vel.z * h;
  // touchdown
  if (v.y <= gy) {
    const vy = -vel.y;
    v.y = gy;
    if (water) { v.crashPlane(true); return; }
    if (!v.grounded) touchdown(v, a, vy);
    vel.y = 0;
    v.grounded = true;
  } else if (v.y > gy + 0.25) v.grounded = false;
  if (v.y > 900) { v.y = 900; if (vel.y > 0) vel.y = 0; }
}

// AI race pilots, once airborne: fly straight at the guide point with a 3.2 g turn limit, banking into the turn.
// (Loses a wing or the engine? updatePlane drops them back into the full model above and they go down for real.)
const _gf = new THREE.Vector3(), _gd = new THREE.Vector3(), _ga = new THREE.Vector3();
function guided(v, dt, k) {
  const vel = v.vel, V = Math.max(vel.length(), 20);
  _gf.copy(vel).multiplyScalar(1 / V);
  _gd.set(k.tx - v.x, k.ty - v.y, k.tz - v.z);
  const dl = _gd.length();
  if (dl > 1) _gd.multiplyScalar(1 / dl); else _gd.copy(_gf);
  _gd.y = clamp(_gd.y, -0.45, 0.45);
  if (v.y - Math.max(G.map.groundY(v.x, v.z, v.y), 0) < 15) _gd.y = Math.max(_gd.y, 0.2); // never dive into the ground
  _gd.normalize();
  // turn the flight path towards it at no more than 3.2 g (a target right behind: turn flat, round the vertical)
  const ang = Math.acos(clamp(_gf.dot(_gd), -1, 1)), wmax = GR * 3.2 / V;
  if (ang > 1e-4) {
    _ax.crossVectors(_gf, _gd);
    if (_ax.lengthSq() < 1e-6) _ax.set(0, 1, 0); else _ax.normalize();
    _gd.copy(_gf).applyAxisAngle(_ax, Math.min(ang, wmax * dt)).normalize();
  }
  const Vn = V + clamp(k.speed - V, -2.5 * dt, 4 * dt);
  _ga.copy(_gd).multiplyScalar(Vn).sub(vel).multiplyScalar(1 / Math.max(dt, 1e-3));
  vel.copy(_gd).multiplyScalar(Vn);
  v.x += vel.x * dt; v.y += vel.y * dt; v.z += vel.z * dt;
  const yaw = Math.atan2(_gd.x, _gd.z), pit = -Math.asin(clamp(_gd.y, -1, 1));
  const aLeft = _ga.x * Math.cos(yaw) - _ga.z * Math.sin(yaw);
  v.kroll = (v.kroll || 0) + (clamp(-Math.atan2(aLeft, GR), -1.3, 1.3) - (v.kroll || 0)) * Math.min(1, dt * 5);
  v.q.setFromEuler(_e.set(pit - 0.05, yaw, v.kroll, 'YXZ'));
  v.w.set(0, 0, 0); v.aoa = 0.05;
  v.thr = clamp(0.6 + (k.speed - V) * 0.1, 0.2, 1);
  const gy = Math.max(G.map.groundY(v.x, v.z, v.y), 0);
  if (v.y <= gy + 0.5) { v.y = gy; v.crashPlane(G.map.groundY(v.x, v.z, v.y) < -1); }
}

// a hard landing hurts, a very hard (or sideways / gear-up at speed) one breaks things
function touchdown(v, a, vy) {
  _e.setFromQuaternion(v.q, 'YXZ');
  const bank = Math.abs(_e.z), hs = Math.hypot(v.vel.x, v.vel.z);
  const wheels = v.gearT > 0.95 && v.gearOk !== false;
  bus.emit('land', v, vy);
  if (vy > 12 || bank > 0.9) { v.crashPlane(false); return; }
  if (bank > 0.35 && hs > 15) v.breakPart(_e.z > 0 ? 'wingR' : 'wingL', 0);   // dragged a wingtip
  if (!wheels && vy > 4) v.damage((vy - 4) * 120, null);
  if (wheels && vy > 5) { v.damage((vy - 5) * 90, null); if (vy > 8.5) { v.gearOk = false; bus.emit('sound', 'crash', v.x, v.z); } }
  if (vy > 3) v.jolt(Math.min(1, vy / 8), 0, -1, 0);
}

// AI race pilots in the air: hand the flying over to guided() above
export function guide(v, tx, ty, tz, speed) {
  initPlane(v);
  const ap = v.autopilot || (v.autopilot = { thr: 0, pitch: 0, roll: 0, yaw: 0, steer: 0, brake: false });
  ap.thr = 1; ap.pitch = 0; ap.roll = 0; ap.yaw = 0; ap.steer = 0; ap.brake = false;
  ap.kin = ap.kin || {};
  ap.kin.tx = tx; ap.kin.ty = ty; ap.kin.tz = tz; ap.kin.speed = speed;
}

// ------------------------------------------------------------ AI pilot: fly to a point in 3D
// writes v.autopilot = { thr, pitch, roll, yaw, steer, brake }
export function autopilot(v, tx, ty, tz, cruise, dt, holdGround = false, follow = false) {
  initPlane(v);
  const a = AERO[v.type] || AERO.cessna, ap = v.autopilot || (v.autopilot = { thr: 0, pitch: 0, roll: 0, yaw: 0, steer: 0, brake: false });
  ap.kin = null;
  const vs = stallSpeed(a);
  _e.setFromQuaternion(v.q, 'YXZ');
  const yaw = _e.y, bank = _e.z, V = v.vel.length();
  const dx = tx - v.x, dz = tz - v.z, dh = Math.hypot(dx, dz);
  if (holdGround) { ap.thr = 0; ap.pitch = 0; ap.roll = 0; ap.steer = 0; ap.brake = true; return; }
  ap.brake = false;
  if (v.grounded) {
    // take-off roll: full power, keep straight, rotate at Vr
    ap.thr = 1;
    ap.steer = clamp(-angDiff(Math.atan2(dx, dz), yaw) * 1.5, -1, 1);
    ap.pitch = V > a.vr ? 1 : 0;
    ap.roll = 0; ap.yaw = 0;
    return;
  }
  ap.steer = 0;
  // lateral: bank towards the target, more error = more bank (max ~60°)
  let herr = angDiff(Math.atan2(dx, dz), yaw);                 // + = target is to the left
  // a target inside our turning circle can't be reached by turning: fly on straight, then come round
  const maxB = follow ? 1.15 : 1.05, rT = V * V / (GR * Math.tan(maxB * 0.85));
  // (not when following a line: the point we chase is always just ahead)
  if (!follow && dh * dh < 2 * Math.abs(Math.sin(herr)) * dh * rT && Math.abs(herr) < 2.4) herr *= 0.05;
  const wantBank = clamp(-herr * 1.8, -maxB, maxB) * (V < vs * 1.3 ? 0.5 : 1);
  ap.roll = clamp((wantBank - bank) * 2.2 - v.w.z * 0.5, -1, 1);
  ap.yaw = clamp(-herr * 0.4, -0.4, 0.4);
  // vertical: aim the flight path at the target, pull a bit more in turns
  const gamma = Math.asin(clamp(v.vel.y / Math.max(V, 1), -1, 1));
  const want = clamp(Math.atan2(ty - v.y, Math.max(dh, 30)) * 1.3, -0.35, 0.4);
  let pitch = (want - gamma) * 3 + Math.abs(Math.sin(bank)) * 0.7;
  if (v.y < 25) pitch = Math.max(pitch, 0.4);                  // don't fly into the ground
  if (V < vs * 1.25) pitch = Math.min(pitch, 0.05);              // stall protection
  ap.pitch = clamp(pitch, -1, 1);
  // speed
  ap.thr = clamp(0.55 + (cruise - V) * 0.08 + (want - gamma) * 0.6, 0, 1);
}
