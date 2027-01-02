// How people move on their feet. Nothing here is a recorded animation: every step is worked out from how fast somebody
// goes and where to. A foot that's on the ground stays exactly where it is until it's lifted, then it swings to where the
// body will be when it lands. The hips ride on top of the legs, the chest turns against them, the arms follow, the head
// stays level and looks where they're going. Weight does the rest: leaning into a start, back on a stop, into a bend.
// Starting, stopping (one or two small steps until both feet are under you) and turning on the spot all come out of the
// same few rules, so there's never a cut between two animations.
// Also here: both hands on a gun, and a hand that really holds the phone.
import * as THREE from './three.js';
import { G, clamp, angDiff, smooth, bus } from './game.js';
import { HEAD, HAND_L, HAND_R, FOOT_L, FOOT_R, CHEST } from './joints.js';

const TAU = Math.PI * 2, ANKLE = 0.095, BALL = 0.12;
const ss = (x) => { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); };
// tables over speed in m/s: [speed, value]
const at = (K, v) => { let i = 0; while (i < K.length - 2 && v > K[i + 1][0]) i++; const a = K[i], b = K[i + 1], t = (v - a[0]) / (b[0] - a[0]); return a[1] + (b[1] - a[1]) * (t < 0 ? 0 : t > 1 ? 1 : t); };
const CAD = [[0, 0.6], [0.6, 0.86], [1.4, 1.14], [2.2, 1.42], [3, 1.62], [4.6, 1.86], [6, 2.04], [7.5, 2.25], [9.5, 2.45]];      // strides a second
const DUTY = [[0, 0.7], [1.4, 0.59], [2, 0.52], [2.7, 0.39], [4.6, 0.25], [7.2, 0.19], [9, 0.18]];                                // how much of a stride a foot is down
const LIFT = [[0, 0.04], [0.6, 0.055], [1.4, 0.075], [2.4, 0.13], [3, 0.18], [4.6, 0.26], [7.2, 0.37]], OFF = [[0.3, 0.25], [1.4, 0.58], [4.6, 0.82], [7.2, 0.95]], HEEL = [[0.3, 0.08], [1.4, 0.3], [2.4, 0.2], [4.6, 0.1], [7.2, 0]];
const SIDE = [[0, 0.1], [1.4, 0.075], [3, 0.055], [7.2, 0.035]], DROP = [[0, 0.001], [1.4, 0.016], [3, 0.038], [4.6, 0.046], [7.2, 0.062]], BOB = [[0, 0], [0.7, 0.01], [1.4, 0.018], [2.2, 0.002], [2.8, -0.014], [4.6, -0.026], [7.2, -0.032]];
const HIPY = [[0, 0], [1.4, 0.08], [4.6, 0.11], [7.2, 0.15]], HIPR = [[0, 0], [1.4, 0.05], [4.6, 0.045], [7.2, 0.05]], SWAY = [[0, 0], [1.4, 0.02], [4.6, 0.011]];
const CHESTY = [[0, 0], [1.4, 0.07], [4.6, 0.15], [7.2, 0.22]], SPINE = [[0, 0], [1.4, 0.02], [4.6, 0.09], [7.2, 0.17]], LEAN = [[0, 0], [1.4, 0.012], [4.6, 0.055], [7.2, 0.1]];
const ARM = [[0, 0], [0.6, 0.13], [1.4, 0.28], [2.4, 0.36], [4.6, 0.5], [7.2, 0.78]], ARMC = [[0, 0], [1.4, 0.03], [3, 0.14], [7.2, 0.14]], ELB = [[0, -0.13], [1.4, -0.27], [2.4, -0.66], [3.2, -1.2], [4.6, -1.48], [7.2, -1.62]];
export const cadence = (v, P) => at(CAD, v) * (1 + 0.45 * ((P && P.sneak) || 0)); // (crouched: short quick steps)

const foot = () => ({ x: 0, z: 0, yaw: 0, h: 0, p: 0, on: true, k: -1, sx: 0, sz: 0, sy: 0, sh: 0, sp: 0, p0: 0, dur: 0.3, up: 0.05, bx: 0, bz: 0, was: 0, early: false });
function make(c) {
  return { f: -99, x: c.x, z: c.z, yaw: c.yaw, v: 0, go: false, fw: 0, af: 0, yr: 0, rx: 0, rz: 0, dx: Math.sin(c.yaw), dz: Math.cos(c.yaw), ph: 0, lastPh: -1, run: 0, still: 9, kf: 1,
    y: c.y, oy: 0, lp: 0, lpv: 0, lr: 0, lrv: 0, hy: -0.01, hv: 0, feetYaw: 0, air: false, lead: 0, ly: 0, lp2: 0, tw: 0, ik: 1, ikT: 1, seed: (c.id * 7.31) % TAU, phone: 0, feet: [foot(), foot()] };
}
// things people do with their arms only: the feet stay on the ground (and go on walking)
const FEET = new Set(['run', 'talk', 'listen', 'point', 'wave', 'shrug', 'count', 'type', 'carry', 'think', 'drink', 'handshake', 'facepalm', 'smoke', 'grab', 'curl', 'admire', 'guard']);
export const onFeet = (P) => !P.activity || FEET.has(P.activity);
// where a foot belongs when they just stand there: to the side, forward, turned out. Hands up for a fight or a gun raised: a stance
function stand(P, i, o) {
  const s = i ? -1 : 1, g = Math.max(P.guard || 0, (P.aimT || 0) * 0.7, (P.sneak || 0) * 0.6);
  o[0] = s * (0.105 + 0.035 * g); o[1] = (i ? -0.045 : 0.035) + (i ? -0.16 : 0.15) * g; o[2] = s * (i ? 0.2 : 0.12) + (i ? -0.25 : 0) * g; return o;
}
const _o = [0, 0, 0];
// a foot in the air, seen from the body: from where it was left behind to where it comes down, already going back a little
// when it does. (Flying straight to the spot where it lands had it far out in front halfway there: legs like a pair of scissors)
const herm = (q, a, b, m) => { const q2 = q * q, q3 = q2 * q; return a * (2 * q3 - 3 * q2 + 1) + b * (3 * q2 - 2 * q3) + m * (q3 * 2 - q2 * 3 + q); }, back = (v) => 0.85 - 0.55 * ss((v - 1.4) / 2.4);
// every foot where it would be at this moment of a stride, seen from the body (somebody who walks into view, a treadmill, a pose)
function place(c, g, v, ph, dx, dz) {
  const lx = Math.cos(c.yaw), lz = -Math.sin(c.yaw), cad = cadence(v, c.pose), duty = at(DUTY, v), S = v * duty / cad, L = v / cad, a = S * (0.42 - 0.08 * ss((v - 2) / 2)), side = at(SIDE, v), P = c.pose;
  for (let i = 0; i < 2; i++) {
    const F = g.feet[i], s = i ? -1 : 1; F.k = -1;
    if (v < 0.2) { stand(P, i, _o); F.x = c.x + lx * _o[0] + Math.sin(c.yaw) * _o[1]; F.z = c.z + lz * _o[0] + Math.cos(c.yaw) * _o[1]; F.yaw = c.yaw + _o[2]; F.h = F.p = 0; F.on = true; continue; }
    const p = (ph + i * 0.5) % 1; let u;
    if (p < duty) { const q = p / duty; u = a - S * q; F.on = true; F.h = 0; F.p = stancePitch(q, v, 1); }
    else { const q = (p - duty) / (1 - duty), go = L * (1 - duty); u = herm(q, a - S, a, -go * back(v)); F.on = false; F.bx = c.x - dx * go * q; F.bz = c.z - dz * go * q; F.p0 = duty; F.sh = offH(at(OFF, v)); F.sp = at(OFF, v); F.sx = c.x - dx * (S - a + L * (1 - duty) * q); F.sz = c.z - dz * (S - a + L * (1 - duty) * q); F.sy = c.yaw; F.h = F.sh * (1 - ss(q * 1.3)) + at(LIFT, v) * Math.sin(Math.PI * Math.pow(q, 0.85)); F.p = swingPitch(q, F.sp, v, 1); }
    F.x = c.x + dx * u + lx * side * s; F.z = c.z + dz * u + lz * side * s; F.yaw = c.yaw + s * 0.07;
  }
}
const stancePitch = (u, v, kf) => (kf > 0 ? -at(HEEL, v) * (1 - ss(u / 0.18)) * kf + at(OFF, v) * ss((u - 0.5) / 0.5) * kf : -kf * 0.3 * (1 - ss(u / 0.3)));
const swingPitch = (q, p0, v, kf) => p0 + (-at(HEEL, v) * Math.max(0, kf) + Math.max(0, -kf) * 0.3 - p0) * ss((q - 0.08) / 0.8);
const offH = (p) => (p > 0 ? ANKLE * (Math.cos(p) - 1) + BALL * Math.sin(p) : 0), offZ = (p) => (p > 0 ? BALL + ANKLE * Math.sin(p) - BALL * Math.cos(p) : 0); // the heel comes up over the ball of the foot: how far that moves the ankle

// once a frame for everybody you can see
export function gait(c) {
  const P = c.pose, F0 = G.frame; let g = c.gait; if (g && g.f === F0) return g;
  const fresh = !g; if (!g) g = c.gait = make(c);
  const gap = F0 - g.f; g.f = F0; const dt = clamp(G.dt || 0.016, 0.001, 0.05);
  let mx = c.x - g.x, mz = c.z - g.z; g.x = c.x; g.z = c.z; const own = c.animF >= F0 - 1, tread = P.activity === 'run', still = c.animF === undefined && !c.remote;
  const sy = Math.sin(c.yaw), cy = Math.cos(c.yaw);
  if (tread || still && fresh) { // (a pose, a treadmill: the same step without going anywhere)
    const v = tread ? 4.4 : P.run > 0.02 ? 2.2 + 3 * P.run : (P.walk || 0) * 1.6; g.v = v; g.run = ss((v - 2.1) / 1.4); g.ph = angPos(P.phase); g.go = v > 0.3; g.dx = sy; g.dz = cy; g.kf = 1; place(c, g, v, g.ph, sy, cy); g.phone = P.phoneOut ? 1 : 0; g.hy = -at(DROP, v); g.lp = at(LEAN, v); g.ik = onFeet(P) ? (1 - Math.max(P.cov || 0, P.wall || 0, P.slide || 0)) * (1 - Math.min(1, P.airT || 0)) : 0; return g;
  }
  let vx, vz;
  const K = c.deck; if (!own && K) { const s = K.v ? K.v.yaw : 0, lx0 = K.x - (g.kx === undefined ? K.x : g.kx), lz0 = K.z - (g.kz === undefined ? K.z : g.kz); g.ex = lx0 * Math.cos(s) + lz0 * Math.sin(s); g.ez = lz0 * Math.cos(s) - lx0 * Math.sin(s); } else { g.ex = mx; g.ez = mz; } if (K) { g.kx = K.x; g.kz = K.z; } else g.kx = undefined;
  if (own || still) { vx = c.vx; vz = c.vz; } else if (!(P.walk > 0.08)) { vx = vz = g.rx = g.rz = 0; } else {
    const lim = (P.run > 0.02 ? 2.2 + 3 * P.run : P.walk * 1.6) * 1.9 + 1, l = Math.hypot(g.ex, g.ez) / dt, q = l > lim ? lim / l : 1; g.rx = smooth(g.rx, g.ex / dt * q, 10, dt); g.rz = smooth(g.rz, g.ez / dt * q, 10, dt); vx = g.rx; vz = g.rz; }
  const sp = Math.hypot(vx, vz), jump = gap > 4 || mx * mx + mz * mz > 2.2;
  // speed, and how it changes
  const fw = vx * sy + vz * cy, yr = angDiff(c.yaw, g.yaw) / dt; g.yaw = c.yaw;
  if (jump) { g.v = sp; g.af = g.yr = g.lp = g.lpv = g.lr = g.lrv = g.hv = 0; g.fw = fw; }
  g.af = smooth(g.af, clamp((fw - g.fw) / dt, -22, 22), 9, dt); g.fw = fw; g.yr = smooth(g.yr, clamp(yr, -9, 9), 11, dt); g.v = smooth(g.v, sp, sp > g.v ? 13 : 9, dt); g.run = ss((g.v - 2.1) / 1.4);
  if (sp > 0.1) { const k = jump ? 1 : 1 - Math.exp(-14 * dt); let dx = g.dx + (vx / sp - g.dx) * k, dz = g.dz + (vz / sp - g.dz) * k; const l = Math.hypot(dx, dz); if (l > 0.05) { g.dx = dx / l; g.dz = dz / l; } else { g.dx = vx / sp; g.dz = vz / sp; } }
  g.kf = clamp(g.dx * sy + g.dz * cy, -1, 1); if (!g.go) g.kf = 1;
  const v = g.v, cad = cadence(v, P), duty = at(DUTY, v), lx = cy, lz = -sy;
  // the step goes round: animate() turns it for us, for people somebody else moves it turns here
  if (!own && P.phase === g.lastPh && sp > 0.25) P.phase = (P.phase || 0) + dt * TAU * cad;
  const air = (c.grounded === false && !c.deck && (P.airT || 0) > 0.25);
  if (!g.go && sp > 0.35) { // off you go: the foot that's further back leaves first
    g.go = true; if (!jump && own) { const d = (F) => (F.x - c.x) * g.dx + (F.z - c.z) * g.dz, i = g.feet[0].k >= 0 ? 0 : g.feet[1].k >= 0 ? 1 : d(g.feet[0]) < d(g.feet[1]) ? 0 : 1; P.phase = TAU * (Math.floor((P.phase || 0) / TAU) + ((duty + 0.5 * (1 - duty) - i * 0.5 + 1) % 1)); } // (half a step to begin with: a whole one from standing still is a lunge)
  } else if (g.go && sp < 0.22) { // and stop: whatever is in the air comes down next to the other one
    g.go = false; g.still = 0; for (const F of g.feet) if (!F.on) begin(F, 0.24, 0.03); else F.p = Math.max(0, F.p);
  }
  g.ph = angPos(P.phase); g.lastPh = P.phase; g.still += dt;
  if (jump) place(c, g, g.go ? v : 0, g.ph, g.dx, g.dz);
  else { // carried along (a boat under you, somebody pushing): the feet go with you
    const px = own ? mx - vx * dt : mx - g.ex, pz = own ? mz - vz * dt : mz - g.ez; if (Math.abs(px) + Math.abs(pz) > 0.002) for (const F of g.feet) { F.x += px; F.z += pz; F.sx += px; F.sz += pz; F.bx += px; F.bz += pz; }
  }
  // steps and kerbs: the ground jumps, they don't
  { const dy = c.y - g.y; g.y = c.y; if (!air && !jump && Math.abs(dy) > 0.02 + sp * dt * 0.7 && Math.abs(dy) < 0.5) g.oy -= dy; g.oy *= Math.exp(-13 * dt); if (jump || air) g.oy = 0; }
  const H = c.model_hipY;
  g.ikT = onFeet(P) && !air ? 1 - Math.max(P.cov || 0, P.wall || 0, P.slide || 0) : 0; g.ik = jump ? g.ikT : smooth(g.ik, g.ikT, g.ikT > g.ik ? 20 : 16, dt);
  if (air) { if (!g.air) g.lead = g.go ? (g.feet[0].on ? 1 : 0) : 0; g.air = true; g.feet.forEach((F, i) => { F.on = false; F.k = -1; F.x = c.x + lx * (i ? -0.09 : 0.09); F.z = c.z + lz * (i ? -0.09 : 0.09); F.yaw = c.yaw; F.h = 0.1; F.p = 0.3; }); }
  else if (g.air) { // down again: on one foot if you're moving, on both if not, and the knees give
    g.air = false; g.hv = -clamp(1.9 + (P.squat || 0) * 1.5, 0, 3); if (g.go) { const i = g.lead; P.phase = TAU * (Math.ceil((P.phase || 0) / TAU) + (i ? 0.5 : 0.0)) + 0.02; g.ph = angPos(P.phase); g.lastPh = P.phase; place(c, g, v, g.ph, g.dx, g.dz); } else place(c, g, 0, 0, g.dx, g.dz);
  } else if (g.go) {
    const T = 1 / cad, S = sp * duty * T, a = S * (0.42 - 0.08 * ss((v - 2) / 2)), side = at(SIDE, v) + 0.03 * (1 - Math.abs(g.kf)), lift = at(LIFT, v) * (1 - 0.35 * (P.sneak || 0)), rim = Math.max(0.3, S * 0.62 + 0.15);
    for (let i = 0; i < 2; i++) {
      const F = g.feet[i], s = i ? -1 : 1, p = (g.ph + i * 0.5) % 1; F.k = -1; const O = g.feet[1 - i], r0 = Math.hypot(F.x - c.x, F.z - c.z);
      // left behind (a turn, a sudden start): it's picked up early instead of being dragged along
      if (p < (F.was || 0)) F.early = false; F.was = p; if (p < duty && p > duty * 0.35 && !F.early && F.on && O.on && r0 > rim) F.early = true;
      if (p < duty && !F.early) {
        F.on = true; F.h = 0; F.p = stancePitch(p / duty, v, g.kf);
        const rx = F.x - c.x, rz = F.z - c.z, d = Math.hypot(rx, rz); if (d > rim) { F.x = c.x + rx * rim / d; F.z = c.z + rz * rim / d; } // (never further behind than a leg reaches)
        const w = angDiff(c.yaw + s * 0.07, F.yaw); if (Math.abs(w) > 0.7) F.yaw += (w - Math.sign(w) * 0.7); // (on the ball of the foot, round with you)
      } else {
        if (F.on) { const q = F.p; F.on = false; F.sx = F.x + Math.sin(F.yaw) * offZ(q); F.sz = F.z + Math.cos(F.yaw) * offZ(q); F.sy = F.yaw; F.sh = offH(q); F.sp = q; F.p0 = p; F.bx = c.x; F.bz = c.z; }
        const q = clamp((p - F.p0) / Math.max(0.05, 1 - F.p0), 0, 1), e = ss(q), m = -(1 - F.p0) * T * back(v);
        F.x = c.x + herm(q, F.sx - F.bx, g.dx * a + lx * side * s, vx * m); F.z = c.z + herm(q, F.sz - F.bz, g.dz * a + lz * side * s, vz * m); F.yaw = F.sy + angDiff(c.yaw + clamp(g.yr * 0.08, -0.4, 0.4) + s * 0.07, F.sy) * e; F.h = F.sh * (1 - ss(q * 1.3)) + lift * Math.sin(Math.PI * Math.pow(q, 0.85)); F.p = swingPitch(q, F.sp, v, g.kf);
      }
    }
  } else {
    for (let i = 0; i < 2; i++) {
      const F = g.feet[i], O = g.feet[1 - i]; stand(P, i, _o); const X = c.x + lx * _o[0] + sy * _o[1], Z = c.z + lz * _o[0] + cy * _o[1], Y = c.yaw + _o[2];
      if (F.k >= 0) { F.k += dt / F.dur; const e = ss(F.k); F.x = F.sx + (X - F.sx) * e; F.z = F.sz + (Z - F.sz) * e; F.yaw = F.sy + angDiff(Y, F.sy) * e; F.h = F.sh * (1 - e) + F.up * Math.sin(Math.PI * Math.min(1, F.k)); F.p = F.sp * (1 - e) + 0.35 * Math.sin(Math.PI * Math.min(1, F.k * 1.5)) * (F.k < 0.667 ? 1 : 0); if (F.k >= 1) { F.k = -1; F.on = true; F.x = X; F.z = Z; F.yaw = Y; F.h = F.p = 0; } continue; }
      F.on = true; F.h = 0; F.p = smooth(F.p, 0, 16, dt);
      const d = Math.hypot(X - F.x, Z - F.z), w = Math.abs(angDiff(Y, F.yaw)), e = d + w * 0.22;
      // a step when it's off: soon after stopping, or once you've turned a good bit. One foot at a time, the worst one first
      if (O.k < 0 && e > (g.still < 0.7 ? 0.05 : 0.15)) { stand(P, 1 - i, _o); const od = Math.hypot(c.x + lx * _o[0] + sy * _o[1] - O.x, c.z + lz * _o[0] + cy * _o[1] - O.z) + Math.abs(angDiff(c.yaw + _o[2], O.yaw)) * 0.22; if (e >= od) begin(F, clamp(0.2 + e * 0.22, 0.22, 0.36), clamp(0.025 + e * 0.1, 0.03, 0.1)); }
      else if (d > 0.75) { F.x += (X - F.x) * 0.5; F.z += (Z - F.z) * 0.5; }
    }
  }
  // weight: forward on a start, back on a stop (and a little over, and back), into a bend
  const kf = g.kf, tp = clamp(g.af * 0.0075, -0.12, 0.1) + at(LEAN, v) * Math.max(0, kf) - at(LEAN, v) * 0.6 * Math.max(0, -kf), tr = -clamp(v * g.yr * 0.016, -0.15, 0.15) * Math.max(0.2, kf);
  g.lpv += ((tp - g.lp) * 85 - g.lpv * 10.5) * dt; g.lp += g.lpv * dt; g.lrv += ((tr - g.lr) * 110 - g.lrv * 15) * dt; g.lr += g.lrv * dt;
  g.tw = smooth(g.tw, clamp(g.yr * 0.06, -0.24, 0.24), 9, dt);
  // the hips: never higher than the legs on the ground reach
  let top = -at(DROP, v); const L = (H - ANKLE) * 0.9985, hx = c.x + sy * Math.sin(g.lp) * H, hz = c.z + cy * Math.sin(g.lp) * H;
  for (let i = 0; i < 2; i++) { const F = g.feet[i]; if (!F.on && F.k < 0) continue; const s = i ? -0.11 : 0.11, z = offZ(F.p), r = Math.hypot(F.x + Math.sin(F.yaw) * z - hx - lx * s, F.z + Math.cos(F.yaw) * z - hz - lz * s); top = Math.min(top, ANKLE + offH(F.p) + F.h + Math.sqrt(Math.max(0.2, L * L - r * r)) - H); }
  top = Math.max(top, -0.13); g.hv += ((top - g.hy) * 420 - g.hv * 30) * dt; g.hy = clamp(g.hy + g.hv * dt, -0.42, 0.01);
  g.feetYaw = g.go ? smooth(g.feetYaw, 0, 8, dt) : smooth(g.feetYaw, clamp((angDiff(g.feet[0].yaw - 0.12, c.yaw) + angDiff(g.feet[1].yaw + 0.2, c.yaw)) / 2, -0.9, 0.9) * (1 - Math.max(P.guard || 0, P.aimT || 0) * 0.7), 14, dt);
  look(c, P, g, dt, sy, cy);
  g.phone = clamp(g.phone + (P.phoneOut && !P.handsUp && !P.cuffed ? dt / 0.42 : -dt / 0.34), 0, 1);
  return g;
}
const angPos = (ph) => { const x = (ph || 0) / TAU; return x - Math.floor(x); };
const begin = (F, dur, up) => { F.k = 0; F.on = false; F.dur = dur; F.up = up; F.sx = F.x + (F.on ? Math.sin(F.yaw) * offZ(F.p) : 0); F.sz = F.z + (F.on ? Math.cos(F.yaw) * offZ(F.p) : 0); F.sy = F.yaw; F.sh = F.h; F.sp = F.p; };

// where they look: you along the camera, everybody else ahead into the bend, at somebody who matters, or at you when you come close
function look(c, P, g, dt, sy, cy) {
  let y = clamp(g.yr * 0.16, -0.55, 0.55), p = 0;
  if (c.isPlayer) { const pl = G.player; if (pl && !pl.cinematic && !(G.cutscene && G.cutscene.active) && !P.activity) { const d = angDiff(pl.camYaw, c.yaw), k = (1 - ss((Math.abs(d) - 1.7) / 0.6)) * (1 - 0.65 * g.run) * (1 - (P.aimT || 0)); y = y * (1 - k) + clamp(d, -1.05, 1.05) * 0.85 * k; p = clamp((pl.camPitch || 0) * 0.55, -0.45, 0.5) * k; } }
  if (P.phoneOut && !P.activity) { const k = g.phone * (1 - 0.6 * g.run), f = g.call || 0; y += (0.16 - y) * k; p += ((0.4 - 0.34 * f) * (1 - 0.25 * Math.min(1, g.v)) - p) * k; }
  else if (!c.isPlayer && c.gaze && c.gaze.t > G.t) { const o = c.gaze, d = angDiff(Math.atan2(o.x - c.x, o.z - c.z), c.yaw); if (Math.abs(d) < 1.9) y = clamp(d, -1.15, 1.15); }
  else if (!c.isPlayer && c.isPed && c.id % 2 && G.player) { const o = G.player.char, dx = o.x - c.x, dz = o.z - c.z, r = dx * dx + dz * dz; if (r < 30 && r > 0.4 && !o.vehicle && !(P.aimT > 0.1)) { const d = angDiff(Math.atan2(dx, dz), c.yaw); if (Math.abs(d) < 1.5) y = clamp(d, -1.1, 1.1); } }
  if (!(G.hurt && P.sore > 0.3)) { g.ly = smooth(g.ly, y, 5.5, dt); g.lp2 = smooth(g.lp2, p, 5.5, dt); }
}

// ---------------------------------------------------------------- the body on top of the feet
// X: extra angles for head, hands, feet and chest (joints.js), 3 each from HEAD on. B: the hips by themselves [turn, tilt, to the side]
export const X = new Float32Array(18), B = new Float32Array(3);
const H0 = (HEAD - 9) * 3, C0 = (CHEST - 9) * 3;
export function gaitPose(c, P, g, set) {
  const v = g.v, w = P.walk, kf = g.kf, ph = g.ph * TAU, co = Math.cos(ph), si = Math.sin(ph - 0.12), t = P.idleT + g.seed, rest = 1 - ss(v / 0.7), calm = 1 - 0.75 * (P.aimT || 0);
  // standing: breathing, the weight slowly going from one leg to the other
  const br = Math.sin(t * 1.9), sh = (Math.sin(t * 0.43) + 0.5 * Math.sin(t * 0.91 + 1)) * 0.66 * rest * (1 - (P.guard || 0)) * calm, fy = g.feetYaw;
  const hy = -at(HIPY, v) * co * kf, ro = at(HIPR, v) * si + sh * 0.035, cw = at(CHESTY, v) * co * kf * calm, sl = at(SPINE, v) * (kf > 0 ? kf : kf * 0.4);
  B[0] = (hy * calm + fy * 0.55); B[1] = ro; B[2] = at(SWAY, v) * si + sh * 0.022;
  X[C0] = br * 0.012 * rest; X[C0 + 1] = -B[0] + cw + g.tw; X[C0 + 2] = -ro * 1.1;
  X[H0] = -g.lp * 0.62 - br * 0.008 * rest + g.lp2 + Math.cos(ph * 2) * 0.012 * w; X[H0 + 1] = -cw * 0.85 - g.tw + g.ly; X[H0 + 2] = -g.lr * 0.55 + clamp(g.ly, -1, 1) * -0.05;
  set(0, sl, 0, 0);
  const A = at(ARM, v) * (kf > 0 ? 1 : 0.7) * (0.35 + 0.65 * Math.abs(kf)), ac = at(ARMC, v), E = at(ELB, v), r = g.run, lag = Math.cos(ph - 0.25);
  set(1, ac + A * co + br * 0.012 * rest - 0.03, -0.2 * r, 0.075 + 0.05 * r + sh * 0.02); set(3, ac - A * co - br * 0.012 * rest - 0.02, 0.2 * r, -0.075 - 0.05 * r + sh * 0.02);
  set(2, E * (1 - 0.22 * lag) - (rest * 0.06), 0, 0); set(4, E * (1 + 0.22 * lag), 0, 0);
  // (the legs are put on the ground afterwards: these are for when they can't be)
  set(5, 0, 0, 0.03); set(6, 0.05, 0, 0); set(7, 0, 0, -0.03); set(8, 0.05, 0, 0);
  P.rootPitch = g.lp; P.rootRoll = g.lr; P.rootY = g.oy + g.hy + at(BOB, v) * Math.cos(2 * (ph - Math.PI * at(DUTY, v))) + (P.jumpY || 0);
}
// in the air: off one foot with a long stride, or off both with the knees coming up. t: -1 going up, 1 coming down
export function airPose(c, P, g, k, mixA, arms) {
  const t = clamp(-(c.vy || 0) / 6.2, -1, 1), u = ss((t + 1) / 1.1), d = ss(t), run = ss((Math.hypot(c.vx, c.vz) - 1.8) / 2.4), L = g.lead ? 7 : 5, R = g.lead ? 5 : 7, m = (a, b, e) => a + (b - a) * u + (e - b) * d, z = g.lead ? -1 : 1;
  const mix = (a, b) => a + (b - a) * run;
  mixA(L, mix(m(0.08, -0.85, -0.38), m(-1.25, -1.05, -0.62)), 0, 0.06 * z, k); mixA(L + 1, mix(m(0.05, 1.25, 0.42), m(1.35, 0.72, 0.2)), 0, 0, k);
  mixA(R, mix(m(0.1, -0.62, -0.3), m(0.6, 0.42, 0.02)), 0, -0.08 * z, k); mixA(R + 1, mix(m(0.08, 1.05, 0.5), m(0.22, 1.0, 0.75)), 0, 0, k);
  X[C0] += mix(m(-0.1, 0.16, 0.12), m(0.02, 0.1, 0.14)) * k; X[H0] -= 0.1 * d * k; // (chest over the knees, eyes on the landing)
  if (!arms) return; const a = g.lead ? 3 : 1, b = g.lead ? 1 : 3, s = (i) => (i === 1 ? 1 : -1);
  mixA(a, mix(m(-1.9, -0.75, -0.15), m(0.75, 0.35, 0.25)), 0, s(a) * mix(m(0.25, 0.62, 0.72), m(0.2, 0.6, 0.55)), k); mixA(a + 1, mix(m(-0.5, -0.75, -0.55), m(-1.1, -0.9, -0.7)), 0, 0, k);
  mixA(b, mix(m(-1.8, -0.65, -0.1), m(-1.25, -0.7, -0.2)), 0, s(b) * mix(m(0.25, 0.62, 0.72), m(0.15, 0.55, 0.7)), k); mixA(b + 1, mix(m(-0.5, -0.7, -0.5), m(-1.2, -0.8, -0.6)), 0, 0, k);
}

// ---------------------------------------------------------------- arms and legs that reach a place
const A = new THREE.Vector3(), D = new THREE.Vector3(), Po = new THREE.Vector3(), Hx = new THREE.Vector3(), Yw = new THREE.Vector3(), Zw = new THREE.Vector3(), K = new THREE.Vector3(), T = new THREE.Vector3(), V = new THREE.Vector3(), M = new THREE.Matrix4(), R0 = new THREE.Matrix4();
// how every bone lies in its own part, once per model (they don't all point straight down)
function bones(b) {
  const J = b.joints.piv, v = (p) => new THREE.Vector3(p[0], p[1], p[2]), E = { 1: b.offsets[2], 2: v(J[HAND_L]), 3: b.offsets[4], 4: v(J[HAND_R]), 5: b.offsets[6], 6: v(J[FOOT_L]), 7: b.offsets[8], 8: v(J[FOOT_R]) }, out = {};
  for (const i in E) { const r = E[i], l = r.length(), y = r.clone().multiplyScalar(-1 / l), x = new THREE.Vector3(1, 0, 0).addScaledVector(y, -y.x).normalize(), z = new THREE.Vector3().crossVectors(x, y); out[i] = { l, end: r.clone(), inv: new THREE.Matrix4().makeBasis(x, y, z).transpose() }; }
  return (b.bones = out);
}
function turnBone(m, dir, bone, from) { Yw.copy(dir).multiplyScalar(-1); Zw.crossVectors(Hx, Yw); m.makeBasis(Hx, Yw, Zw).multiply(bone.inv); m.setPosition(from); }
// upper and lower limb so that its end is at T (the world). Po: which way the knee or elbow goes. w: how much of it
function limb(b, up, lo, knee, w) {
  const q = b.bones || bones(b), b1 = q[up], b2 = q[lo], W = b.world; A.setFromMatrixPosition(W[up]);
  if (w < 1) { V.copy(b2.end).applyMatrix4(W[lo]); T.lerp(V, 1 - w); }
  D.subVectors(T, A); let d = D.length(); if (d < 1e-4) return; D.multiplyScalar(1 / d); d = Math.min((b1.l + b2.l) * 0.9992, Math.max(Math.abs(b1.l - b2.l) + 0.02, d));
  if (w < 1) { K.setFromMatrixPosition(W[lo]).sub(A); K.addScaledVector(D, -K.dot(D)); if (K.lengthSq() > 1e-5) Po.normalize().lerp(K.normalize(), 1 - w); }
  Po.addScaledVector(D, -Po.dot(D)); if (Po.lengthSq() < 1e-7) return; Po.normalize();
  const x = (b1.l * b1.l + d * d - b2.l * b2.l) / (2 * d), h = Math.sqrt(Math.max(0, b1.l * b1.l - x * x)); if (knee) Hx.crossVectors(Po, D); else Hx.crossVectors(D, Po);
  K.copy(A).addScaledVector(D, x).addScaledVector(Po, h); T.copy(A).addScaledVector(D, d);
  V.subVectors(K, A).normalize(); turnBone(W[up], V, b1, A); V.subVectors(T, K).normalize(); turnBone(W[lo], V, b2, K);
}
// both legs to where the feet are, and the feet flat on the ground (or up on the toes)
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), ea = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1);
export function legs(b, c, g, w) {
  for (let i = 0; i < 2; i++) {
    const F = g.feet[i], s = i ? -1 : 1, up = i ? 7 : 5, lo = up + 1, end = i ? FOOT_R : FOOT_L, pv = b.joints.piv[end], st = F.on ? F.p : 0, oz = offZ(st), y = F.yaw, yk = c.yaw + angDiff(y, c.yaw) * 0.55;
    T.set(F.x + Math.sin(y) * oz, c.y + g.oy + ANKLE + offH(st) + F.h + (F.p < 0 ? -F.p * 0.03 : 0), F.z + Math.cos(y) * oz);
    Po.set(Math.sin(yk) + Math.cos(yk) * s * 0.13, 0, Math.cos(yk) - Math.sin(yk) * s * 0.13); limb(b, up, lo, true, w);
    const W = b.world; ea.set(F.p, y, 0, 'YXZ'); qa.setFromEuler(ea); if (w < 1) { qb.setFromRotationMatrix(W[lo]); qa.slerpQuaternions(qb, qa.clone(), w); }
    A.set(pv[0], pv[1], pv[2]).applyMatrix4(W[lo]); W[end].makeRotationFromQuaternion(qa); V.set(-pv[0], -pv[1], -pv[2]).applyMatrix4(W[end]); W[end].setPosition(A.x + V.x, A.y + V.y, A.z + V.z); b.own[end] = true;
  }
}

// ---------------------------------------------------------------- hands with something in them
const gx = new THREE.Vector3(), gy = new THREE.Vector3(), gz = new THREE.Vector3(), gp = new THREE.Vector3(), S = new THREE.Vector3(), Mid = new THREE.Vector3(), E1 = new THREE.Vector3(), E2 = new THREE.Vector3(), E3 = new THREE.Vector3(), Q = new THREE.Vector3(), cf = new THREE.Vector3(), cl = new THREE.Vector3(), cu = new THREE.Vector3();
// hand: put its own point p (in the hand's space) at gp, turned to the axes in E1 E2 E3, elbow towards Po
function hand(b, side, px, py, pz, w) {
  const end = side > 0 ? HAND_L : HAND_R, up = side > 0 ? 1 : 3, lo = up + 1, pv = b.joints.piv[end], W = b.world; R0.makeBasis(E1, E2, E3);
  T.set(px - pv[0], py - pv[1], pz - pv[2]).applyMatrix4(R0); T.subVectors(gp, T); limb(b, up, lo, false, w);
  if (w < 1) { qa.setFromRotationMatrix(R0); qb.setFromRotationMatrix(W[lo]); qb.slerp(qa, w); R0.makeRotationFromQuaternion(qb); }
  A.set(pv[0], pv[1], pv[2]).applyMatrix4(W[lo]); W[end].copy(R0); V.set(-pv[0], -pv[1], -pv[2]).applyMatrix4(R0); W[end].setPosition(A.x + V.x, A.y + V.y, A.z + V.z); b.own[end] = true;
}
const FORE = { rifle: 0.27, shotgun: 0.36, smg: 0.15, rpg: 0.2 };
bus.on('gunshot', (who) => { if (who) who.shotT = G.t; });
const square = (x, y, z) => { z.normalize(); x.crossVectors(y, z).normalize(); y.crossVectors(z, x); };
// a gun: low and ready, across the chest at a run, or up and aimed. hold, aim: how much of each
export function gunHands(b, c, P, g, hold, aim) {
  const id = c._wShown, two = FORE[id], W = b.world, w = Math.max(hold, aim); if (!id || id === 'drill' || w < 0.01) return 0;
  const ch = W[CHEST]; Mid.setFromMatrixPosition(W[1]); S.setFromMatrixPosition(W[3]); Mid.lerp(S, 0.5); const e = ch.elements; cl.set(e[0], e[1], e[2]); cu.set(e[4], e[5], e[6]); cf.set(e[8], e[9], e[10]);
  const a = w > 0 ? aim / (aim + hold) : 0, yaw = c.yaw + (P.aimTwist || 0), pit = P.aimPitch || 0, kick = c.shotT !== undefined ? Math.exp(-(G.t - c.shotT) * 15) * (G.t - c.shotT >= 0 ? 1 : 0) : 0;
  if (!two && a < 0.02) return 0; // (a pistol just hangs in a hand that swings along)
  const r = g ? g.run * (1 - a) : 0, sw = g ? Math.cos(g.ph * TAU) * 0.05 * Math.min(1, g.v / 1.4) : 0;
  // low ready, or across the chest
  gp.copy(S).addScaledVector(cl, 0.05 + 0.05 * r).addScaledVector(cu, -0.33 + 0.07 * r).addScaledVector(cf, 0.2 + 0.03 * r);
  gz.copy(cf).multiplyScalar(0.84 - 0.3 * r).addScaledVector(cl, 0.42 + 0.36 * r + sw).addScaledVector(cu, -0.42 + 0.66 * r + sw * 0.5).normalize(); gy.copy(cu);
  if (a > 0) { // up: the stock in the shoulder, or both arms out with a pistol
    const cp = Math.cos(pit + kick * 0.05); V.set(Math.sin(yaw) * cp, Math.sin(pit + kick * 0.05), Math.cos(yaw) * cp); const lx = Math.cos(yaw), lz = -Math.sin(yaw);
    if (two) { Q.copy(S).addScaledVector(V, (id === 'rpg' ? 0.16 : id === 'smg' ? 0.3 : 0.25) - kick * 0.045); Q.x += lx * 0.045; Q.z += lz * 0.045; Q.y += id === 'rpg' ? 0.05 : -0.035; }
    else { Q.copy(Mid).addScaledVector(V, 0.5 - kick * 0.05); Q.x -= lx * 0.045; Q.z -= lz * 0.045; Q.y += 0.02; }
    const k = two ? ss(a) : 1; gp.lerp(Q, k); gz.lerp(V, k); gy.lerp(Q.set(0, 1, 0), k);
  }
  square(gx, gy, gz); const grip = E1.copy(gp).clone(), W0 = two ? w : aim;
  E1.copy(gx); E2.copy(gz).multiplyScalar(-1); E3.copy(gy); Po.copy(cl).multiplyScalar(-0.75).addScaledVector(cu, -0.75).addScaledVector(cf, -0.25 * (1 - a)); hand(b, -1, 0, b.handY, 0.03, W0);
  // the other hand under the barrel, or round the first one
  if (two) { gp.copy(grip).addScaledVector(gz, two).addScaledVector(gy, -0.015); E1.copy(gy).multiplyScalar(-0.86).addScaledVector(gx, 0.5); E2.copy(gz).multiplyScalar(-0.62).addScaledVector(gx, 0.72); }
  else { gp.copy(grip).addScaledVector(gx, 0.03).addScaledVector(gy, -0.035).addScaledVector(gz, 0.005); E1.copy(gx).multiplyScalar(0.9).addScaledVector(gy, -0.35); E2.copy(gz).multiplyScalar(-0.85).addScaledVector(gx, 0.5); }
  E1.normalize(); E2.addScaledVector(E1, -E1.dot(E2)).normalize(); E3.crossVectors(E1, E2); Po.copy(cl).multiplyScalar(0.55).addScaledVector(cu, -0.85).addScaledVector(cf, -0.1); hand(b, 1, -0.022, b.handY, 0.005, W0);
  return W0;
}
// the phone: out of the pocket, up in front of you, screen to your eyes. The other hand taps on it when you stand still
export function phoneHand(b, c, P, g) {
  const k = ss((g.phone - 0.12) / 0.88); if (k <= 0.001) return; const W = b.world, call = c.isPlayer && G.facetime && G.facetime.active ? 1 : 0, e = W[CHEST].elements, wgt = ss(g.phone / 0.3);
  Mid.setFromMatrixPosition(W[1]); S.setFromMatrixPosition(W[3]); Mid.lerp(S, 0.5); cl.set(e[0], e[1], e[2]); cu.set(e[4], e[5], e[6]); cf.set(e[8], e[9], e[10]);
  g.call = smooth(g.call || 0, call, 8, Math.min(0.05, G.dt || 0.016)); const q = g.call, t = P.idleT + g.seed;
  gp.copy(Mid).addScaledVector(cl, 0.2 + (0.065 - 0.03 * q - 0.2) * k).addScaledVector(cu, -0.56 + (0.3 + 0.24 * q) * k + Math.sin(t * 1.3) * 0.004).addScaledVector(cf, 0.05 + (0.25 + 0.1 * q) * k + Math.sin(k * Math.PI) * 0.08);
  const h = b.head; Q.set(h.x, h.y - 0.13, h.z + 0.07).applyMatrix4(W[HEAD]); gz.subVectors(Q, gp).normalize(); gz.lerp(V.copy(cl).multiplyScalar(-1), 1 - k).normalize(); gy.copy(cu); gy.addScaledVector(cf, 0.25); square(gx, gy, gz);
  const n = E3.copy(gz).clone(), at0 = gp.clone(), up = gy.clone(), rt = gx.clone();
  E1.copy(n).multiplyScalar(-1); E2.copy(up).multiplyScalar(-1); E3.copy(rt).multiplyScalar(-1); Po.copy(cl).multiplyScalar(0.5).addScaledVector(cu, -0.9).addScaledVector(cf, -0.2); hand(b, 1, -0.03, b.handY, 0, wgt);
  // a thumb would be smaller than you can see; a finger of the other hand isn't
  const free = !c._wShown && !(P.aimT > 0.05) && q < 0.3 ? (1 - ss(g.v / 0.8)) * ss((g.phone - 0.8) / 0.2) : 0; g.tap = smooth(g.tap || 0, free, 6, Math.min(0.05, G.dt || 0.016)); if (g.tap < 0.01) return;
  const beat = Math.max(0, Math.sin(t * 7.5)) * (Math.sin(t * 0.8) > -0.35 ? 1 : 0), sx = Math.sin(Math.floor(t * 1.2) * 2.4) * 0.018, sy = Math.cos(Math.floor(t * 1.2) * 1.7) * 0.035;
  gp.copy(at0).addScaledVector(n, 0.045 - beat * 0.028).addScaledVector(rt, sx).addScaledVector(up, sy); E2.copy(n).multiplyScalar(0.75).addScaledVector(rt, 0.5).addScaledVector(up, -0.35).normalize(); // (fingers go the other way from E2)
  E1.copy(up).multiplyScalar(0.4).addScaledVector(n, 0.6).addScaledVector(rt, -0.35); E1.addScaledVector(E2, -E1.dot(E2)).normalize(); E3.crossVectors(E1, E2); Po.copy(cl).multiplyScalar(-0.6).addScaledVector(cu, -0.85); hand(b, -1, 0, b.handY - 0.075, 0.01, g.tap * 0.96);
}
// the phone lies in the palm, screen out (characters.js multiplies this onto the hand). Left hand, right hand
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
export const PHONE_IN_HAND = [new THREE.Matrix4().makeBasis(V3(0, 0, -1), V3(0, -1, 0), V3(-1, 0, 0)), new THREE.Matrix4().makeBasis(V3(0, 0, 1), V3(0, -1, 0), V3(1, 0, 0))];
