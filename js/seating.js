// Getting in, sitting and getting out. Everything is worked out in the car's own space (x+ = the driver's side,
// z+ = forward): where the hips, feet and hands are at every moment, then the arms and legs are solved to reach
// them (characters.js, solveLimb). So a hand really holds the handle, feet really step over the sill, the driver's
// hands go round with the wheel, and nobody passes through the roof.
import * as THREE from './three.js';
import { G, clamp, lerp } from './game.js';
import { car, doorOfSeat, steerR } from './cars.js';
import { steerMatrix } from './craft.js';

const _m = new THREE.Matrix4(), _v = new THREE.Vector3(), _e = new THREE.Euler(), _q = new THREE.Quaternion(), _qy = new THREE.Quaternion(), _hip = new THREE.Vector3(), _Y = new THREE.Vector3(0, 1, 0);
const ease = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
const span = (k, a, b) => ease((k - a) / (b - a));
export const DOOR_ANGLE = 1.15;

// a smooth curve through [k, value] keys (the slope at a key follows its neighbours, flat at the ends)
function track(keys, k) {
  const n = keys.length; if (k <= keys[0][0]) return keys[0][1]; if (k >= keys[n - 1][0]) return keys[n - 1][1];
  let i = 0; while (keys[i + 1][0] < k) i++;
  const a = keys[i], b = keys[i + 1], h = b[0] - a[0], t = (k - a[0]) / h;
  const sl = (j) => (j <= 0 || j >= n - 1 ? 0 : (keys[j + 1][1] - keys[j - 1][1]) / (keys[j + 1][0] - keys[j - 1][0]));
  const t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * a[1] + (t3 - 2 * t2 + t) * h * sl(i) + (-2 * t3 + 3 * t2) * b[1] + (t3 - t2) * h * sl(i + 1);
}

// limb targets on a pose, in world space. w = how much the limb follows it (0 = leave the animation alone)
function ikOf(P) {
  const I = P.ik || (P.ik = { f: -1, hL: new THREE.Vector4(), hR: new THREE.Vector4(), fL: new THREE.Vector4(), fR: new THREE.Vector4(), lean: 0, twist: 0, roll: 0 });
  I.f = G.frame; I.hL.w = I.hR.w = I.fL.w = I.fR.w = 0; I.lean = I.twist = I.roll = I.turn = I.side = 0; I.stand = false; return I;
}
function aim(t, M, x, y, z, w) { _v.set(x, y, z).applyMatrix4(M); t.set(_v.x, _v.y, _v.z, w); }

// everything about one seat: seat -1 = the driver, 0 = front passenger, 1 = behind the driver, 2 = behind the passenger
export function seatInfo(v, seat) {
  const C = v._seats || (v._seats = {}); if (C[seat]) return C[seat];
  const c = v.kind === 'car' ? car(v.def.model) : null, d = v.def.seat || [0.45, 0.55, 0.1], back = seat > 0, s = seat === -1 || seat === 1 ? 1 : -1, one = Math.abs(d[0]) < 0.15;
  const o = { c, s, back, x: one ? 0 : s * Math.abs(d[0]), y: d[1], z: d[2] - (back ? 1 : 0), rec: c ? (back ? 0.2 : c.rec || 0.1) : 0.05, floor: c ? c.floor : d[1] - 0.45, sill: c ? c.sill : 0.4, xo: c ? c.xDoor : v.def.wid / 2, door: c ? doorOfSeat(c, seat) : 0 };
  o.D = c ? c.doors[o.door] : null; o.hide = back && c && !c.spec.rear && !c.open;   // no back seats in there: nobody to see
  o.pz = c ? (back ? o.z + 0.5 : c.pedalZ) : o.z + 0.75; o.roof = c ? (c.spec.yr || 9) : 9; if (c && c.open) o.roof = 9;
  const dz = back && o.D && o.door < 2 ? 1 : 0; o.az = o.z + dz;                      // two doors: the back seats go in past the front one
  o.top = c && !c.open ? o.roof - 0.09 : 9;
  return (C[seat] = o);
}
export function doorMatrix(D, open, out) { // where a door is when it's this far open (0..1), in car space
  const e = open * open * (3 - 2 * open);
  if (D.slide) { const L = D.z1 - D.z0; return out.makeTranslation(D.hinge[0] + D.side * 0.07 * Math.min(1, e * 5), 0, D.hinge[2] - e * (L * 0.94)); }
  out.makeRotationY(-D.side * DOOR_ANGLE * e); out.elements[12] = D.hinge[0]; out.elements[14] = D.hinge[2]; return out;
}
const _dm = new THREE.Matrix4(), _dv = new THREE.Vector3();
function onDoor(D, open, p) { doorMatrix(D, open, _dm); _dv.set(p[0] - D.hinge[0], p[1], p[2] - D.hinge[2]).applyMatrix4(_dm); return _dv; }
const world = (v, x, z) => { const c = Math.cos(v.yaw), s = Math.sin(v.yaw); return [v.x + x * c + z * s, v.z - x * s + z * c]; };

// where to stand: reaching for the handle, and in the opening once the door is out of the way
export function standAt(v, seat = -1) { const o = seatInfo(v, seat); return world(v, o.s * (o.xo + 0.52), o.D ? (o.D.slide ? o.D.z1 - 0.1 : o.D.z0 - 0.26) : o.az); }
export function stepAt(v, seat = -1, out = 0.36) { const o = seatInfo(v, seat); return world(v, o.s * (o.xo + out), o.az + 0.16); }

// the root of the person from hips in car space
function place(c, v, M, hx, hy, hz, yaw, level) {
  const P = c.pose; _v.set(hx, hy, hz).applyMatrix4(M);
  _e.set((v.pitch || 0) * level, v.yaw, (v.roll || 0) * level, 'YXZ'); _q.setFromEuler(_e).multiply(_qy.setFromAxisAngle(_Y, yaw));
  _e.setFromQuaternion(_q, 'YXZ'); _hip.set(0, c.model_hipY, 0).applyQuaternion(_q);
  c.x = _v.x - _hip.x; c.y = _v.y - _hip.y; c.z = _v.z - _hip.z; c.yaw = _e.y; P.rootPitch = _e.x; P.rootRoll = _e.z; P.rootX = P.rootY = P.rootZ = 0;
}
// hands on the wheel, both turning with it
function onWheel(v, o, M, I, wL, wR) {
  const c = o.c; if (!c || !c.wheelAt) return;
  const R = steerR(c.steer) * 1.0, a = -(v.steerVis || 0) * 1.7, ct = Math.cos(c.tilt), st = Math.sin(c.tilt), W = c.wheelAt;
  const p = (t, ang, w) => { const x = Math.cos(ang) * R, y = Math.sin(ang) * R; aim(t, M, W[0] + x, W[1] + y * ct + 0.012, W[2] + y * st - 0.03, w); };
  p(I.hL, 0.3 + a, wL); p(I.hR, Math.PI - 0.3 + a, wR);
}
const lapL = [0.12, 0.13, 0.3], lapR = [-0.1, 0.13, 0.27];

// sitting in the car, going along
export function sit(c, v, seat) {
  const o = seatInfo(v, seat), P = c.pose, M = v.bodyMatrix(_m); place(c, v, M, o.x, o.y, o.z, 0, 1);
  P.state = 'sit'; P.sitBlend = 1; P.carSeat = G.frame; if (o.hide) c.hidden = true;
  const I = ikOf(P); I.lean = -o.rec; if (P.slump) { I.f = -1; return; }
  const f = o.floor + 0.02, dr = seat === -1, b = c._boarded, since = b && b.v === v && b.seat === seat ? G.t - b.t : 9;
  if (dr) {
    const g = v.ctrl ? v.ctrl.throttle || 0 : 0, press = v.speed * g < 0 || (v.ctrl && v.ctrl.handbrake) ? 2 : g > 0.05 ? 1 : 0; // right foot: gas or brake
    aim(I.fR, M, o.x + (press === 2 ? 0.05 : -0.08), f + (press ? 0.075 : 0.1), o.pz + (press ? 0.0 : -0.035), 1); aim(I.fL, M, o.x + 0.15, f + 0.02, o.pz - 0.06, 1);
    onWheel(v, o, M, I, 1, 1);
  } else {
    aim(I.fL, M, o.x + 0.12, f, o.pz - (o.back ? 0 : 0.18), 1); aim(I.fR, M, o.x - 0.12, f, o.pz - (o.back ? 0.05 : 0.12), 1);
    aim(I.hL, M, o.x + lapL[0], o.y + lapL[1], o.z + lapL[2], 1); aim(I.hR, M, o.x + lapR[0], o.y + lapR[1], o.z + lapR[2], 1);
  }
  if (since < 0.45 && o.D) { // the hand that just pulled the door shut comes back
    const t = o.s > 0 ? I.hL : I.hR, k = ease(since / 0.45), tx = t.x, ty = t.y, tz = t.z; const q = onDoor(o.D, G.vehicles.doorOpen(v, seat), o.D.pull); aim(t, M, q.x, q.y, q.z, 1);
    t.set(lerp(t.x, tx, k), lerp(t.y, ty, k) + Math.sin(k * Math.PI) * 0.05, lerp(t.z, tz, k), 1);
  }
  if (P.aim) I.hR.w = 0;
}

// ---------------------------------------------------------------- bikes: hands on the grips (they turn with the bars), feet on the pegs,
// one foot down when it stands still. The one on the back sits up and holds on to the rider.
const _sm = new THREE.Matrix4(), _bv = new THREE.Vector3(), _bq = new THREE.Quaternion();
function onGrip(t, M, b, S, s, w) { _bv.set(s * b.grip[0], b.grip[1] + 0.01, b.grip[2] - 0.02); if (S) _bv.applyMatrix4(S); aim(t, M, _bv.x, _bv.y, _bv.z, w); }
function hold(c, v, M, hx, hy, hz, yaw) { // hips in bike space, the body tilting with the bike
  const P = c.pose; _bv.set(hx, hy, hz).applyMatrix4(M); _bq.setFromRotationMatrix(M); if (yaw) _bq.multiply(_qy.setFromAxisAngle(_Y, yaw));
  _e.setFromQuaternion(_bq, 'YXZ'); _hip.set(0, c.model_hipY, 0).applyQuaternion(_bq); c.x = _bv.x - _hip.x; c.y = _bv.y - _hip.y; c.z = _bv.z - _hip.z; c.yaw = _e.y; P.rootPitch = _e.x; P.rootRoll = _e.z; P.rootX = P.rootY = P.rootZ = 0;
}
const crankAt = (b, a, s) => [s * 0.115, b.crank[0] + Math.cos(a) * b.crank[2] * s + 0.03, b.crank[1] + Math.sin(a) * b.crank[2] * s];
export function straddle(c, v, back = false) {
  const b = v.bike, P = c.pose, M = v.bodyMatrix(_m), S = steerMatrix(b, v.barAngle(), _sm), sp = Math.abs(v.speed || 0), I = ikOf(P);
  P.state = 'bike'; P.sitBlend = 1; P.mount = 0; P.pedal = false; P.tuck = 0;
  if (back) {
    hold(c, v, M, 0, b.seatY + 0.07, b.seatZ - 0.33, 0); I.lean = (b.lean || 0.2) * 0.75;
    aim(I.hL, M, 0.17, b.seatY + 0.2, b.seatZ + 0.05, 1); aim(I.hR, M, -0.17, b.seatY + 0.2, b.seatZ + 0.05, 1); const p = b.peg || [0.12, 0.3, -0.3]; aim(I.fL, M, p[0] + 0.02, p[1] + 0.1, p[2] - 0.24, 1); aim(I.fR, M, -p[0] - 0.02, p[1] + 0.1, p[2] - 0.24, 1); return;
  }
  const tuck = b.tuck ? clamp(sp / 45, 0, 1) * 0.16 : 0; hold(c, v, M, 0, b.seatY, b.seatZ, 0);
  I.lean = (b.lean || 0) + tuck + clamp(v.wheelie || 0, -0.3, 0.6) * 0.45; I.twist = (v.steerVis || 0) * 0.2; I.roll = -(v.roll || 0) * 0.18;
  onGrip(I.hL, M, b, S, 1, 1); onGrip(I.hR, M, b, S, -1, 1);
  if (b.crank) { const a = (v.spinR || 0) * b.crank[3], l = crankAt(b, a, 1), r = crankAt(b, a, -1); aim(I.fL, M, l[0], l[1], l[2], 1); aim(I.fR, M, r[0], r[1], r[2], 1); }
  else { const p = b.peg; aim(I.fL, M, p[0], p[1] + 0.03, p[2] + 0.02, 1); aim(I.fR, M, -p[0], p[1] + 0.03, p[2] + 0.02, 1); }
  // standing still: the left foot goes down
  const want = sp < 1.1 && v.grounded !== false && !(v.fallen > 0) && Math.abs(v.wheelie || 0) < 0.05 ? 1 : 0; if (v._footF !== G.frame) { v._footF = G.frame; v._foot = lerp(v._foot === undefined ? want : v._foot, want, 0.12); }
  const d = ease(v._foot || 0); if (d > 0.01) { const x = I.fL.x, y = I.fL.y, z = I.fL.z; _bv.set(0.3, 0, b.seatZ + 0.2).applyMatrix4(M); I.fL.set(lerp(x, _bv.x, d), lerp(y, (v.y || 0) + 0.03, d), lerp(z, _bv.z, d), 1); }
  if (P.aim) I.hR.w = 0;
}
// swinging a leg over: k 0 = standing beside it on the left, 1 = in the saddle
export function mount(c, v, k) {
  const b = v.bike, P = c.pose, M = v.bodyMatrix(_m), S = steerMatrix(b, v.barAngle(), _sm), H = c.model_hipY, sy = b.seatY, sz = b.seatZ, p = b.peg || [0.12, b.crank ? b.crank[0] : 0.3, 0];
  // the bike leans on its stand while you climb on: feet stay on the ground (world height)
  hold(c, v, M, track([[0, 0.5], [0.35, 0.3], [0.7, 0.03], [1, 0]], k), track([[0, H], [0.45, Math.max(sy, H) + 0.05], [0.75, sy + 0.05], [1, sy]], k), track([[0, sz + 0.12], [0.5, sz + 0.06], [1, sz]], k), track([[0, -0.75], [0.35, -0.35], [0.8, 0], [1, 0]], k));
  const I = ikOf(P), up = span(k, 0, 0.5); P.rootRoll *= up; P.state = 'bike'; P.sitBlend = span(k, 0.1, 0.8); P.mount = 0; P.pedal = false; P.aim = false; c.hidden = false;
  I.lean = track([[0, 0.05], [0.4, 0.42], [1, b.lean || 0]], k); I.roll = Math.sin(clamp(k / 0.8, 0, 1) * Math.PI) * 0.16;
  onGrip(I.hL, M, b, S, 1, span(k, 0, 0.22)); onGrip(I.hR, M, b, S, -1, span(k, 0.3, 0.62));
  _bv.set(0.34, 0, sz + 0.2).applyMatrix4(M); I.fL.set(_bv.x, (v.y || 0) + 0.03, _bv.z, 1);
  aim(I.fR, M, track([[0, 0.5], [0.22, 0.34], [0.46, 0.02], [0.68, -0.3], [1, -p[0]]], k), track([[0, 0.03], [0.22, 0.4], [0.46, sy + 0.2], [0.68, sy - 0.1], [1, p[1] + 0.03]], k), track([[0, sz + 0.05], [0.22, sz - 0.35], [0.46, sz - 0.5], [0.68, sz - 0.25], [1, p[2]]], k), 1);
}

// between standing in the opening (k = 0) and sitting (k = 1)
export function climb(c, v, seat, k) {
  const o = seatInfo(v, seat), P = c.pose, M = v.bodyMatrix(_m), s = o.s, H = c.model_hipY, L = Math.min(1, k * 1.3), high = o.y > H - 0.12;
  const x0 = s * (o.xo + 0.36), xm = s * lerp(Math.abs(o.x), o.xo, 0.52);
  const hx = track([[0, x0], [0.2, s * (o.xo + 0.27)], [0.48, xm], [0.76, o.x], [1, o.x]], k), hz = track([[0, o.az + 0.16], [0.45, lerp(o.az, o.z, 0.5) + 0.06], [0.78, o.z + 0.02], [1, o.z]], k);
  const hy = track([[0, H], [0.16, H - 0.02], [0.5, high ? o.y + 0.06 : lerp(H, o.y, 0.66)], [0.78, o.y + 0.015], [1, o.y]], k) + (high ? Math.sin(Math.min(1, k / 0.6) * Math.PI) * 0.06 : 0);
  const yaw = track([[0, -s * 1.0], [0.3, -s * 0.62], [0.62, -s * 0.3], [1, 0]], k);
  place(c, v, M, hx, hy, hz, yaw, L);
  // duck: lean far enough that the head (0.84 m above the hips) clears the edge of the roof while it passes under it
  const head = clamp((o.top - 0.05 - hy) / 0.86, 0.3, 1), duck = Math.acos(head), under = span(k, 0.12, 0.4) * (1 - span(k, 0.62, 0.95));
  const I = ikOf(P); I.lean = lerp(track([[0, 0.05], [0.35, 0.3], [0.65, 0.2], [1, -o.rec]], k), Math.min(0.85, duck), under * (duck > 0.3 ? 1 : 0)); I.twist = -yaw * 0.25; I.roll = s * 0.3 * under;
  P.state = 'sit'; P.sitBlend = span(k, 0.05, 0.6); P.carSeat = G.frame; P.steer = 0; P.aim = false; c.hidden = !!(o.hide && k > 0.8);
  // feet: the inside one steps in first, the hips follow, then the outside one lifts over the sill
  const f = o.floor + 0.02, inner = s > 0 ? I.fR : I.fL, outer = s > 0 ? I.fL : I.fR, dr = seat === -1;
  const foot = (t, gx, gz, ex, ez, a, b, lift) => { const e = span(k, a, b), up = Math.sin(clamp((k - a) / (b - a), 0, 1) * Math.PI); aim(t, M, lerp(gx, ex, e), lerp(0.01, f, e) + up * lift, lerp(gz, ez, e), 1); };
  const lift = Math.max(0.12, o.sill - 0.08);
  foot(inner, s * (o.xo + 0.26), o.az + 0.24, o.x - s * (dr ? 0.08 : 0.12), o.pz - 0.05, 0.04, 0.44, lift);
  foot(outer, s * (o.xo + 0.4), o.az + 0.1, o.x + s * (dr ? 0.15 : 0.12), o.pz - (o.back ? 0 : 0.1), 0.52, 0.9, lift + 0.06);
  // hands: outside one stays with the door, inside one finds the wheel (or the lap)
  const hi = s > 0 ? I.hR : I.hL, ho = s > 0 ? I.hL : I.hR, open = G.vehicles.doorOpen(v, seat);
  if (dr) { onWheel(v, o, M, I, 0, 0); hi.w = span(k, 0.3, 0.62); ho.w = 0; } else aim(hi, M, o.x - s * 0.1, o.y + 0.13, o.z + 0.3, span(k, 0.55, 0.95));
  if (o.D && open > 0.02) { const q = onDoor(o.D, open, o.D.pull); aim(ho, M, q.x, q.y, q.z, span(k, 0.02, 0.2)); }
  else if (dr) { onWheel(v, o, M, I, span(k, 0.7, 1), hi.w); }
}

// standing by the door with a hand on the handle while it swings open (w = how much of the grip, 0..1)
export function reach(c, v, seat, w, open) {
  const o = seatInfo(v, seat), P = c.pose, I = ikOf(P); if (!o.D) return;
  const M = v.bodyMatrix(_m), q = onDoor(o.D, open, o.D.handle); aim(o.s > 0 ? I.hL : I.hR, M, q.x, q.y, q.z, w); I.stand = true; I.lean = 0.12 * w;
}

// both hands on somebody (dragging a driver out)
export function grab(c, o, w) {
  const I = ikOf(c.pose), y = o.y + o.model_hipY + 0.32, dx = c.x - o.x, dz = c.z - o.z, l = Math.hypot(dx, dz) || 1; I.stand = true; I.lean = 0.28 * w;
  I.hL.set(o.x + dx / l * 0.12 + dz / l * 0.16, y, o.z + dz / l * 0.12 - dx / l * 0.16, w); I.hR.set(o.x + dx / l * 0.12 - dz / l * 0.16, y, o.z + dz / l * 0.12 + dx / l * 0.16, w);
}
// everybody riding along sits where the car is this frame
export function settle(all) {
  for (const c of all) { const r = c.ridingAt; if (!r || r[2] !== G.frame || r[0].kind !== 'car' || r[0].def.open || c.pose.state !== 'sit') continue; const h = c.hidden; sit(c, r[0], r[1]); c.hidden = h || c.hidden; }
}

const wrap = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
const OPEN = 0.62, IN = 0.86, UNLATCH = 0.24, OUT = 0.8, AWAY = 0.3;
// the whole move, one frame at a time. out = false: from beside the car into the seat; true: the other way round
export class Boarding {
  constructor(c, v, seat, out = false, to = null) {
    this.c = c; this.v = v; this.seat = seat; this.out = out; this.t = 0; this.to = to; this.o = seatInfo(v, seat); this.from = [c.x, c.z, c.yaw];
    this.skip = !this.o.D; if (!this.skip && !out) this.t = -0.02; if (out) c.hidden = false; this.opened = false; this.fast = 1;
  }
  update(dt) {
    const { c, v, seat, o } = this, P = c.pose; this.t += dt * this.fast; if (this.t > 0.08) { c._wShown = null; P.holdT = 0; P.drawT = 0; } P.reach = 0; P.aimT = 0; const t = this.t, Vs = G.vehicles; c.vx = c.vz = 0;
    if (!this.out) {
      const T0 = this.skip ? 0.22 : OPEN;
      if (t < T0) { // hand on the handle, the door swings past you, step round into the opening
        if (!this.skip && !this.opened && t > 0.13) { this.opened = true; Vs.door(v, 1, 0, seat); }
        const [sx, sz] = stepAt(v, seat), k = this.skip ? ease(t / T0) : span(t, 0.26, T0), face = v.yaw - o.s * lerp(1.35, 1.0, k), oy = c.y;
        c.x = lerp(this.from[0], sx, k); c.z = lerp(this.from[1], sz, k); c.y = lerp(oy, Math.max(G.map.groundY(c.x, c.z, v.y), v.y), 0.3); c.yaw += wrap(face - c.yaw) * Math.min(1, dt * 13);
        c.vx = 0; P.state = 'stand'; P.sitBlend = 0; const mv = this.skip ? 1 : Math.sin(clamp((t - 0.26) / (T0 - 0.26), 0, 1) * Math.PI); P.walk = mv * 0.8; P.run = 0; P.phase += dt * 8 * mv; P.idleT += dt;
        if (!this.skip) reach(c, v, seat, span(t, 0, 0.13) * (1 - span(t, 0.36, 0.5)), Vs.doorOpen(v, seat)); return false;
      }
      const k = (t - T0) / IN; if (k > 0.86 && !this.shut && !this.skip) { this.shut = true; Vs.door(v, 0, 0, seat); }
      if (k >= 1) { c._boarded = { v, seat, t: G.t }; sit(c, v, seat); return true; }
      climb(c, v, seat, k); return false;
    }
    const T0 = this.skip ? 0 : UNLATCH;
    if (t < T0) { if (!this.opened) { this.opened = true; Vs.door(v, 1, 0.08, seat); } climb(c, v, seat, 0.999); const I = P.ik, D = o.D, q = onDoor(D, Vs.doorOpen(v, seat), D.pull); aim(o.s > 0 ? I.hL : I.hR, v.bodyMatrix(_m), q.x, q.y, q.z, ease(t / 0.14)); return false; }
    const k = (t - T0) / OUT; if (k < 1) { climb(c, v, seat, 1 - k); return false; }
    // out and standing: a step clear of the door while it swings shut
    if (!this.shut && !this.skip) { this.shut = true; Vs.door(v, 0, 0.12, seat); }
    const j = clamp((t - T0 - OUT) / AWAY, 0, 1), [ax, az] = stepAt(v, seat), to = this.to || stepAt(v, seat, 0.95), e = ease(j);
    c.x = lerp(ax, to[0] !== undefined ? to[0] : to.x, e); c.z = lerp(az, to[1] !== undefined ? to[1] : to.z, e); c.y = Math.max(G.map.groundY(c.x, c.z, v.y), v.y); P.rootPitch = P.rootRoll = 0;
    P.state = 'stand'; P.sitBlend = 0; P.walk = Math.sin(j * Math.PI) * 0.7; P.phase += dt * 8; if (j >= 1) { P.walk = 0; P.sitBlend = 1; return true; } return false;
  }
}
