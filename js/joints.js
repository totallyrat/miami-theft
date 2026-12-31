// More joints for the people in the Photo Studio. Everybody in the city is drawn from nine rigid parts; in the studio
// the same models also bend at the waist, the neck, the wrists and the ankles. No new models: the skin around each new
// joint just follows two bones instead of one (a second weight per corner, made here when a model is first posed).
import * as THREE from './three.js';

// 0 hips, 1-4 arms, 5-8 legs (characters.js), then the extra ones
export const HEAD = 9, HAND_L = 10, HAND_R = 11, FOOT_L = 12, FOOT_R = 13, CHEST = 14, BONES = 15;
export const PARENT = [-1, CHEST, 1, CHEST, 3, -1, 5, -1, 7, CHEST, 2, 4, 6, 8, 0];
export const ORDER = [0, CHEST, HEAD, 1, 2, HAND_L, 3, 4, HAND_R, 5, 6, FOOT_L, 7, 8, FOOT_R]; // parents first
export const FIST_R = 128;

const ss = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
// where this body bends: [from, to] is where the skin goes over from one bone to the other, piv is what it turns around
export function findJoints(parts, head) {
  const mid = (i, lo, hi) => { const p = parts[i].geo.attributes.position.array; let x = 0, z = 0, n = 0; for (let k = 0; k < p.length; k += 3) if (p[k + 1] > lo && p[k + 1] < hi) { x += p[k]; z += p[k + 2]; n++; } return n ? [x / n, z / n] : [0, 0]; };
  const low = (i) => { const p = parts[i].geo.attributes.position.array; let y = 0; for (let k = 1; k < p.length; k += 3) y = Math.min(y, p[k]); return y; };
  const J = {}, ny = head.y - 0.26, wy = 0.15;
  { const [x, z] = mid(0, ny - 0.03, ny + 0.05); J.neck = { from: ny - 0.045, to: ny + 0.04, piv: [head.x, ny, Math.abs(z - head.z) < 0.08 ? z - 0.012 : head.z - 0.03] }; }
  { const [x, z] = mid(0, wy - 0.06, wy + 0.06); J.waist = { from: wy - 0.1, to: wy + 0.12, piv: [x, wy, z - 0.02] }; }
  for (const [i, k] of [[2, 'handL'], [4, 'handR']]) { const y0 = low(i), f = Math.min(1.15, Math.max(0.8, -y0 / 0.46)), y = y0 + 0.188 * f, [x, z] = mid(i, y - 0.02, y + 0.03); J[k] = { from: y + 0.03, to: y - 0.022, piv: [x, y, z] }; }
  for (const [i, k] of [[6, 'footL'], [8, 'footR']]) { const y0 = low(i), y = y0 + 0.095, [x, z] = mid(i, y + 0.03, y + 0.09); J[k] = { from: y + 0.045, to: y - 0.03, piv: [x, y, z] }; }
  J.piv = []; J.piv[HEAD] = J.neck.piv; J.piv[CHEST] = J.waist.piv; J.piv[HAND_L] = J.handL.piv; J.piv[HAND_R] = J.handR.piv; J.piv[FOOT_L] = J.footL.piv; J.piv[FOOT_R] = J.footR.piv;
  return J;
}
// hand the corners of a model (or of the clothes cut for it) to the new bones. The new bones share their parent part's
// own space, so the corners themselves stay what they are
export function rebone(J, pos, part, part2, w, pos2, n) {
  const over = { 2: [J.handL, HAND_L], 4: [J.handR, HAND_R], 6: [J.footL, FOOT_L], 8: [J.footR, FOOT_R] };
  const own = (i) => { pos2[i * 3] = pos[i * 3]; pos2[i * 3 + 1] = pos[i * 3 + 1]; pos2[i * 3 + 2] = pos[i * 3 + 2]; };
  for (let i = 0; i < n; i++) {
    const p = part[i], y = pos[i * 3 + 1], x = pos[i * 3];
    if (p === 0) {
      const hk = ss(J.neck.from, J.neck.to, y) * (1 - ss(0.11, 0.17, Math.abs(x - J.neck.piv[0])) * (1 - ss(J.neck.to, J.neck.to + 0.08, y))), ck = ss(J.waist.from, J.waist.to, y);
      if (hk > 0.004) { part[i] = CHEST; part2[i] = HEAD; w[i] = hk; own(i); }
      else if (ck > 0.996) { part[i] = CHEST; }
      else if (w[i] > 0.03) { if (ck > 0.5) part[i] = CHEST; } // (a hip seam or the hem of a skirt: that one matters more)
      else if (ck > 0.004) { part2[i] = CHEST; w[i] = ck; own(i); }
    } else if (p === 1 || p === 3) { if (part2[i] === 0) part2[i] = CHEST; }
    else { const q = over[p]; if (!q) continue; const k = ss(q[0].from, q[0].to, y); if (k > 0.004) { part2[i] = q[1]; w[i] = k; own(i); } }
  }
}

// ---------------------------------------------------------------- a pose of your own
// c.pz = { a: 45 angles (x, y, z for every bone), r: [pitch, roll, hips x, y, z], s: size, fl, fr: fists, wl: in the left hand }
export const blankPose = () => ({ a: new Array(BONES * 3).fill(0), r: [0, 0, 0, 0, 0], s: 1, fl: 0, fr: 0 });
export const clonePose = (p) => ({ a: p.a.slice(), r: p.r.slice(), s: p.s, fl: p.fl, fr: p.fr });
const _e = new THREE.Euler(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _r = new THREE.Matrix4(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _v = new THREE.Vector3();
export const root = new THREE.Matrix4();
export const hipAt = (b, c, out) => { const r = c.pz.r, s = Math.sin(c.yaw), k = Math.cos(c.yaw); return out.set(c.x + r[2] * k + r[4] * s, c.y + b.offsets[0].y * c.pz.s + r[3], c.z - r[2] * s + r[4] * k); };
// every bone where the pose puts it (b.world). The body turns around the hips
export function poseWorlds(b, c) {
  const P = c.pz, h = b.offsets[0], W = b.world, J = b.joints.piv; hipAt(b, c, _p);
  _e.set(P.r[0], c.yaw, P.r[1], 'YXZ'); _q.setFromEuler(_e); root.compose(_p, _q, _s.setScalar(P.s)); root.multiply(_m.makeTranslation(-h.x, -h.y, -h.z));
  for (const i of ORDER) {
    const o = i * 3; _e.set(P.a[o], P.a[o + 1], P.a[o + 2], 'YXZ'); _r.makeRotationFromEuler(_e); const e = _r.elements, par = PARENT[i];
    if (i < 9) { const t = b.offsets[i]; e[12] = t.x; e[13] = t.y; e[14] = t.z; }
    else { const t = J[i]; _v.set(-t[0], -t[1], -t[2]).applyMatrix4(_r); e[12] = _v.x + t[0]; e[13] = _v.y + t[1]; e[14] = _v.z + t[2]; } // (turning around the joint, in its parent's own space)
    W[i].multiplyMatrices(par < 0 ? root : W[par], _r);
  }
}
const rotOf = (m, q) => { m.decompose(_v, q, _s); return q; };
// and back: whatever the bones are doing now, as angles in the pose. only: just these bones
const _pq = new THREE.Quaternion(), _bq = new THREE.Quaternion();
export function setBone(b, c, i, world) { // world: the turn this bone should have, in the world
  const par = PARENT[i]; rotOf(par < 0 ? root : b.world[par], _pq).invert(); _bq.multiplyQuaternions(_pq, world); _e.setFromQuaternion(_bq, 'YXZ'); const o = i * 3; c.pz.a[o] = _e.x; c.pz.a[o + 1] = _e.y; c.pz.a[o + 2] = _e.z;
}
export const boneTurn = (b, i, out) => rotOf(b.world[i], out);

// ---------------------------------------------------------------- pulling at somebody
const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), D = new THREE.Vector3(), Pl = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), K = new THREE.Vector3(), T = new THREE.Vector3();
const endOf = (b, lo) => (lo === 2 ? b.joints.piv[HAND_L] : lo === 4 ? b.joints.piv[HAND_R] : lo === 6 ? b.joints.piv[FOOT_L] : b.joints.piv[FOOT_R]);
export const LIMB = { [HAND_L]: [1, 2], [HAND_R]: [3, 4], [FOOT_L]: [5, 6], [FOOT_R]: [7, 8] };
// a hand or a foot to a place in the world: the elbow or the knee keeps to the side it's on. keep: the hand itself doesn't turn along
export function reach(b, c, end, to, keep = true) {
  const [up, lo] = LIMB[end], leg = up > 4, bend = leg ? 1 : -1; poseWorlds(b, c);
  const was = keep ? boneTurn(b, end, new THREE.Quaternion()) : null;
  A.setFromMatrixPosition(b.world[up]); B.setFromMatrixPosition(b.world[lo]); const e = endOf(b, lo); C.set(e[0], e[1], e[2]).applyMatrix4(b.world[lo]);
  const l1 = A.distanceTo(B), l2 = B.distanceTo(C); D.subVectors(to, A); let d = D.length(); if (d < 1e-4) return; D.multiplyScalar(1 / d); d = Math.min((l1 + l2) * 0.998, Math.max(Math.abs(l1 - l2) + 0.03 * c.pz.s, d));
  // which way it bends: where the joint is now, with a pull towards where knees and elbows like to be
  const oldD = K.subVectors(C, A).normalize(); _q.setFromUnitVectors(oldD, D); Pl.subVectors(B, A); Pl.addScaledVector(oldD, -Pl.dot(oldD)); const bent = Pl.length() / l1; Pl.applyQuaternion(_q);
  const re = (leg ? root : b.world[CHEST]).elements, z = bend, side = (leg ? 0.16 : 0.22) * (up === 1 || up === 5 ? 1 : -1);
  T.set(-re[4], -re[5], -re[6]).normalize(); _q2.setFromUnitVectors(T, D); Z.set(re[8] * z + re[0] * side, re[9] * z + re[1] * side, re[10] * z + re[2] * side).applyQuaternion(_q2); Z.addScaledVector(D, -Z.dot(D)).normalize();
  if (bent > 0.03) { Pl.normalize(); Pl.lerp(Z, Pl.dot(Z) < -0.6 ? 0.35 : 0.12); } else Pl.copy(Z);
  Pl.addScaledVector(D, -Pl.dot(D)); if (Pl.lengthSq() < 1e-6) return; Pl.normalize();
  const x = (l1 * l1 + d * d - l2 * l2) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  aim(b, c, up, lo, K.copy(A).addScaledVector(D, x).addScaledVector(Pl, h), T.copy(A).addScaledVector(D, d), Pl, bend); poseWorlds(b, c);
  if (was) { setBone(b, c, end, was); ease(c, end, leg ? 1.0 : 1.35); poseWorlds(b, c); }
}
// upper and lower limb so the joint is at k and the end at t
const Q1 = new THREE.Quaternion(), M1 = new THREE.Matrix4(), O = new THREE.Vector3();
function aim(b, c, up, lo, k, t, pole, bend) {
  A.setFromMatrixPosition(b.world[up]); D.subVectors(t, A).normalize(); if (bend > 0) X.crossVectors(pole, D); else X.crossVectors(D, pole); X.normalize();
  const line = (from, to, bone, off) => { // the way the bone itself lies in its part isn't always straight down
    O.set(off[0], off[1], off[2]).normalize(); Y.subVectors(from, to).normalize(); Z.crossVectors(X, Y).normalize(); M1.makeBasis(O.crossVectors(Y, Z).normalize().clone(), Y, Z); Q1.setFromRotationMatrix(M1);
    X.set(-off[0], -off[1], -off[2]).normalize(); K.set(0, 1, 0); _q2.setFromUnitVectors(X, K); return Q1.multiply(_q2);
  };
  const ax = X.clone(), o1 = b.offsets[lo], kk = k.clone(), tt = t.clone(); const q1 = line(A, kk, up, [o1.x, o1.y, o1.z]).clone(); setBone(b, c, up, q1); poseWorlds(b, c);
  X.copy(ax); B.setFromMatrixPosition(b.world[lo]); setBone(b, c, lo, line(B, tt, lo, endOf(b, lo)));
}
// a wrist only turns so far
function ease(c, i, max) { const o = i * 3, a = c.pz.a; for (let j = 0; j < 3; j++) a[o + j] = Math.max(-max, Math.min(max, a[o + j])); }
// an elbow or a knee to a place: the upper half points at it, the rest hangs on
export function point(b, c, lo, to) {
  const up = lo - 1; poseWorlds(b, c); A.setFromMatrixPosition(b.world[up]); B.setFromMatrixPosition(b.world[lo]); boneTurn(b, up, Q1); D.subVectors(to, A).normalize(); K.subVectors(B, A).normalize(); _q2.setFromUnitVectors(K, D); setBone(b, c, up, Q1.premultiply(_q2)); poseWorlds(b, c);
}
// turn a bone so the thing at `from` looks at `to` around its joint (the head, the chest, a hand)
export function swing(b, c, i, from, to, max) {
  poseWorlds(b, c); const par = PARENT[i]; const p = b.joints.piv[i]; A.set(p[0], p[1], p[2]).applyMatrix4(b.world[par]); D.subVectors(to, A).normalize(); K.subVectors(from, A).normalize(); if (!(D.lengthSq() > 0.5) || !(K.lengthSq() > 0.5)) return;
  boneTurn(b, i, Q1); _q2.setFromUnitVectors(K, D); setBone(b, c, i, Q1.premultiply(_q2)); if (max) ease(c, i, max); poseWorlds(b, c);
}
// where a joint is in the world (the dots you pull at)
export function jointAt(b, i, out) {
  if (i === HEAD) { const h = b.head; return out.set(h.x, h.y - 0.1, h.z).applyMatrix4(b.world[HEAD]); }
  if (i === CHEST) return out.set(b.joints.piv[HEAD][0], b.joints.piv[HEAD][1] - 0.06, b.joints.piv[HEAD][2] + 0.02).applyMatrix4(b.world[CHEST]);
  if (i === 0) return out.setFromMatrixPosition(b.world[0]);
  if (i < 9) return out.setFromMatrixPosition(b.world[i]);
  const p = b.joints.piv[i]; return out.set(p[0], p[1], p[2]).applyMatrix4(b.world[i]);
}
// the tip of a hand or a foot, for turning it
export function tipAt(b, i, out) { const p = b.joints.piv[i], hand = i === HAND_L || i === HAND_R; return out.set(p[0], p[1] - (hand ? 0.16 : 0.05), p[2] + (hand ? 0 : 0.17)).applyMatrix4(b.world[i]); }

// left becomes right
const SWAP = [0, 3, 4, 1, 2, 7, 8, 5, 6, HEAD, HAND_R, HAND_L, FOOT_R, FOOT_L, CHEST];
export function mirror(P) {
  const a = P.a, n = new Array(BONES * 3); for (let i = 0; i < BONES; i++) { const o = i * 3, s = SWAP[i] * 3; n[o] = a[s]; n[o + 1] = -a[s + 1]; n[o + 2] = -a[s + 2]; }
  P.a = n; P.r[1] = -P.r[1]; P.r[2] = -P.r[2]; const f = P.fl; P.fl = P.fr; P.fr = f; return P;
}
// a pose the game's own animation left in the bones (somebody standing at 0, 0, 0, facing south), as a pose of your own
const Q0 = new THREE.Quaternion();
export function takePose(world, hipY) {
  const q = []; for (let i = 0; i < 9; i++) q[i] = rotOf(world[i], new THREE.Quaternion());
  return { q, hip: new THREE.Vector3().setFromMatrixPosition(world[0]), hipY };
}
export function bake(T0, rootTurn, keep) {
  const P = keep ? clonePose(keep) : blankPose(), a = P.a, put = (i, q) => { _e.setFromQuaternion(q, 'YXZ'); a[i * 3] = _e.x; a[i * 3 + 1] = _e.y; a[i * 3 + 2] = _e.z; }; a.fill(0);
  const R = Q0.copy(rootTurn), inv = R.clone().invert(); _e.setFromQuaternion(R, 'YXZ'); P.r[0] = _e.x; P.r[1] = _e.z; const yaw = _e.y;
  P.r[2] = T0.hip.x; P.r[3] = T0.hip.y - T0.hipY; P.r[4] = T0.hip.z;
  // half of what the back does goes into the waist: the hips lean a little, the chest does the rest
  const back = new THREE.Quaternion().multiplyQuaternions(inv, T0.q[0]), half = new THREE.Quaternion().slerp(back, 0.42), rest = half.clone().invert().multiply(back); put(0, half); put(CHEST, rest);
  const rel = (i, p) => put(i, T0.q[p].clone().invert().multiply(T0.q[i])); rel(1, 0); rel(3, 0); rel(2, 1); rel(4, 3); rel(6, 5); rel(8, 7);
  put(5, inv.clone().multiply(T0.q[5])); put(7, inv.clone().multiply(T0.q[7]));
  // the head stays up when the body leans
  _e.setFromQuaternion(back, 'YXZ'); a[HEAD * 3] = -_e.x * 0.5; a[HEAD * 3 + 2] = -_e.z * 0.5;
  P.yaw = yaw; return P;
}
