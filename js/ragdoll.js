// Ragdolls: when somebody dies, gets run over or knocked flat, a little physics skeleton takes over from the
// animation. 15 joint particles joined by sticks (Verlet), gravity, ground + wall collisions, water, friction.
// Each of the 9 rigid body parts is then posed from its joints, so it renders exactly like a normal character.
// Bodies settle and fall asleep (zero cost); people who were only knocked down get back up.
import * as THREE from './three.js';
import { G, clamp, rand } from './game.js';
import { MODELS } from './models.js';

const N = 15;
const PEL = 0, NECK = 1, HEAD = 2, SHL = 3, ELL = 4, HAL = 5, SHR = 6, ELR = 7, HAR = 8, HPL = 9, KNL = 10, ANL = 11, HPR = 12, KNR = 13, ANR = 14;
const STICKS = [[PEL, NECK], [NECK, HEAD], [NECK, SHL], [NECK, SHR], [SHL, SHR], [PEL, HPL], [PEL, HPR], [HPL, HPR],
  [SHL, HPL], [SHR, HPR], [SHL, HPR], [SHR, HPL], [HEAD, SHL], [HEAD, SHR], [HEAD, PEL],
  [SHL, ELL], [ELL, HAL], [SHR, ELR], [ELR, HAR], [HPL, KNL], [KNL, ANL], [HPR, KNR], [KNR, ANR]];
// soft limits: limbs can bend but not fold flat through themselves
const MINS = [[SHL, HAL, 0.5], [SHR, HAR, 0.5], [HPL, ANL, 0.62], [HPR, ANR, 0.62], [HAL, HPL, 0.0], [ANL, ANR, 0.0]];
const RAD = [0.13, 0.1, 0.12, 0.08, 0.06, 0.06, 0.08, 0.06, 0.06, 0.09, 0.07, 0.06, 0.09, 0.07, 0.06];
const PART = [0, 0, 0, 1, 2, 2, 3, 4, 4, 5, 6, 6, 7, 8, 8];          // the body part each joint rides on
const LIMB = { 1: [SHL, ELL], 2: [ELL, HAL], 3: [SHR, ELR], 4: [ELR, HAR], 5: [HPL, KNL], 6: [KNL, ANL], 7: [HPR, KNR], 8: [KNR, ANR] };
const UPPER = [0, 1.25, 1.35, 1.2, 1.1, 1.05, 1.2, 1.1, 1.05, 0.9, 0.7, 0.6, 0.9, 0.7, 0.6]; // where a bullet / punch pushes
const LOWER = [1.0, 0.8, 0.7, 0.85, 0.8, 0.8, 0.85, 0.8, 0.8, 1.15, 1.35, 1.45, 1.15, 1.35, 1.45]; // where a bumper pushes
const HEADW = [0.35, 1.5, 1.9, 1.1, 0.8, 0.7, 1.1, 0.8, 0.7, 0.3, 0.1, 0, 0.3, 0.1, 0]; // a hit to the head: it goes back, the rest follows
const LEGW = [0.35, -0.25, -0.3, -0.2, -0.1, 0, -0.2, -0.1, 0, 0.8, 1.7, 1.9, 0.6, 1.3, 1.5]; // the legs go, and the rest of you comes down over them
const WHERE = { upper: UPPER, lower: LOWER, head: HEADW, legs: LEGW };
const STEP = 1 / 60, MAX_AWAKE = 10;
const _v = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
const _m = new THREE.Matrix4(), _r = new THREE.Matrix4(), _col = { x: 0, z: 0, nx: 0, nz: 0, hit: 0 };

// ---------------------------------------------------------------- per-model rest skeleton (cached)
const REST = {};
function restOf(model) {
  if (REST[model]) return REST[model];
  const m = MODELS[model];
  if (!m || m.parts.length < 9) return null;
  const P = (i) => new THREE.Vector3(...m.parts[i].pivot);
  const pel = P(0), shL = P(1), elL = P(2), shR = P(3), elR = P(4), hipL = P(5), knL = P(6), hipR = P(7), knR = P(8);
  const haL = m.wrist ? new THREE.Vector3(...m.wrist[0]) : elL.clone().add(elL.clone().sub(shL).multiplyScalar(0.95));
  const haR = m.wrist ? new THREE.Vector3(...m.wrist[1]) : elR.clone().add(elR.clone().sub(shR).multiplyScalar(0.95));
  const anL = new THREE.Vector3(knL.x, 0.08, knL.z + 0.02), anR = new THREE.Vector3(knR.x, 0.08, knR.z + 0.02);
  const neck = shL.clone().add(shR).multiplyScalar(0.5); neck.y += 0.07;
  const head = new THREE.Vector3(pel.x, (m.height || 1.8) - 0.12, neck.z + 0.02);
  const J = [pel, neck, head, shL, elL, haL, shR, elR, haR, hipL, knL, anL, hipR, knR, anR];
  const local = J.map((j, i) => j.clone().sub(P(PART[i])));
  const len = STICKS.map(([a, b]) => J[a].distanceTo(J[b]));
  const mins = MINS.map(([a, b, k]) => [a, b, k ? J[a].distanceTo(J[b]) * k : 0.28]);
  // rest orientation of every part (to rotate the mesh from rest to wherever its joints are now)
  const rest = [];
  rest[0] = torsoBasis(J[PEL], J[NECK], J[SHL], J[SHR], J[HPL], J[HPR], new THREE.Matrix4());
  const fwd0 = new THREE.Vector3().setFromMatrixColumn(rest[0], 2);
  for (let i = 1; i <= 8; i++) { const [p, c] = LIMB[i]; rest[i] = limbBasis(J[p], J[c], fwd0, new THREE.Matrix4()); }
  const restInv = rest.map((r) => r.clone().invert());
  return (REST[model] = { J, local, len, mins, restInv });
}
function torsoBasis(pel, neck, shL, shR, hipL, hipR, out) {
  const up = _a.copy(neck).sub(pel).normalize();
  const side = _b.copy(shL).sub(shR).add(_c.copy(hipL).sub(hipR)).normalize();
  const fwd = _c.crossVectors(side, up).normalize();
  side.crossVectors(up, fwd).normalize();
  return out.makeBasis(side, up, fwd);
}
function limbBasis(p, c, ref, out) {
  const y = _a.copy(p).sub(c).normalize();                 // rest limbs point down: local +y runs back up the limb
  let x = _b.crossVectors(y, ref);
  if (x.lengthSq() < 1e-4) x = _b.set(1, 0, 0);
  x.normalize();
  const z = _c.crossVectors(x, y).normalize();
  return out.makeBasis(x, y, z);
}

// ---------------------------------------------------------------- the manager
export class Ragdolls {
  constructor() { this.list = []; this.acc = 0; this.stars = null; }
  // little stars going round the head of anybody who's out cold
  drawStars() {
    let S = this.stars;
    if (!S) {
      const p = [], ix = []; for (let i = 0; i < 10; i++) { const a = i / 10 * 6.2832, r = i % 2 ? 0.032 : 0.075; p.push(Math.sin(a) * r, Math.cos(a) * r, 0); } p.push(0, 0, 0.022, 0, 0, -0.022);
      for (let i = 0; i < 10; i++) { const j = (i + 1) % 10; ix.push(10, j, i, 11, i, j); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix);
      S = this.stars = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: 0xffe14a }), 48); S.frustumCulled = false; G.R.scene.add(S);
    }
    let n = 0; const cam = G.camera.position, t = G.t;
    for (const c of this.list) {
      if (!c.dead || !c.rag || c.hidden || c.deadT > 14 || n > 44) continue; const p = c.rag.p, x = p[HEAD * 3], y = p[HEAD * 3 + 1], z = p[HEAD * 3 + 2]; if ((x - cam.x) ** 2 + (z - cam.z) ** 2 > 3000) continue;
      for (let i = 0; i < 4; i++) { const a = t * 3.4 + i * 1.5708; _m.makeRotationY(-a * 1.7); _m.setPosition(x + Math.cos(a) * 0.27, y + 0.32 + Math.sin(t * 5 + i * 1.9) * 0.03, z + Math.sin(a) * 0.27); S.setMatrixAt(n++, _m); }
    }
    S.count = n; S.visible = n > 0; if (n) S.instanceMatrix.needsUpdate = true;
  }

  // imp = [x, y, z] extra velocity, where = 'upper' (shots, punches, blasts) | 'lower' (cars)
  start(c, imp = [0, 0, 0], where = 'upper') {
    if (c.rag) { this.kick(c, imp, where); return true; }
    const R = restOf(c.model);
    if (!R || c.vehicle || !G.renderers) return false;
    const world = G.renderers.chars.worldOf(c); // the body parts where they are right now
    const p = new Float32Array(N * 3), pp = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      _v.copy(R.local[i]).applyMatrix4(world[PART[i]]);
      p[i * 3] = pp[i * 3] = _v.x; p[i * 3 + 1] = pp[i * 3 + 1] = _v.y; p[i * 3 + 2] = pp[i * 3 + 2] = _v.z;
    }
    c.rag = { R, p, pp, sleep: 0, asleep: false, t: 0, world: Array.from({ length: 9 }, () => new THREE.Matrix4()) };
    c._wShown = null; c.weapon = null; c.pose.aim = false;
    this.kick(c, [imp[0] + (c.vx || 0) * 0.9, imp[1], imp[2] + (c.vz || 0) * 0.9], where);
    this.list.push(c);
    // keep it cheap: the oldest bodies freeze where they lie
    const awake = this.list.filter((o) => o.rag && !o.rag.asleep);
    if (awake.length > MAX_AWAKE) awake[0].rag.asleep = true;
    return true;
  }
  kick(c, imp, where) {
    const r = c.rag;
    if (!r) return;
    if (G.t - (c.kickT || -9) < 0.3) return; // a car rolling over a body only shoves it once
    c.kickT = G.t;
    r.asleep = false; r.sleep = 0; r.snap = null;
    const W = WHERE[where] || UPPER, twist = rand(-0.6, 0.6);
    for (let i = 0; i < N; i++) {
      const k = W[i] * STEP;
      r.pp[i * 3] -= imp[0] * k + (i === HEAD || i === NECK ? imp[2] * twist * 0.15 * STEP : 0);
      r.pp[i * 3 + 1] -= imp[1] * k;
      r.pp[i * 3 + 2] -= imp[2] * k - (i === HEAD || i === NECK ? imp[0] * twist * 0.15 * STEP : 0);
    }
  }
  // is there a floor here that the body knows about? (not on towers, roofs, boats)
  fits(c) { return Math.abs(groundAt(c, c.x, c.z) - c.y) < 0.65; }
  // down but not out: a knee comes up, a hand goes to where it hurts, they roll over a little
  stir(c) {
    const r = c.rag; if (!r) return; r.asleep = false; r.sleep = 0; r.snap = null;
    const push = (i, x, y, z) => { r.pp[i * 3] -= x * STEP; r.pp[i * 3 + 1] -= y * STEP; r.pp[i * 3 + 2] -= z * STEP; }, p = r.p, to = (i, j, v, up) => { const x = p[j * 3] - p[i * 3], z = p[j * 3 + 2] - p[i * 3 + 2], l = Math.hypot(x, z) || 1; push(i, x / l * v, up, z / l * v); };
    const L = Math.random() < 0.5, q = Math.random();
    if (q < 0.45) { push(L ? KNL : KNR, 0, rand(1.6, 2.4), 0); to(L ? ANL : ANR, PEL, 1.5, 0.3); } else if (q < 0.8) to(L ? HAL : HAR, PEL, 2.2, 1.5); else { push(L ? SHL : SHR, 0, 1.9, 0); push(L ? HPL : HPR, 0, 1.2, 0); }
  }
  // knocked-down people get back up: hand the pose back to the animation, lying the way the body landed
  stop(c, getUp = true) {
    const r = c.rag;
    if (!r) return;
    if (getUp && !c.hidden) c.fromRag = { k: 1, W: this.partWorlds(c).map((m) => m.clone()) }; // (the pose takes over from exactly how they lie: characters.js)
    c.rag = null;
    this.list = this.list.filter((o) => o !== c);
    if (!getUp) return;
    const p = r.p, hx = p[NECK * 3] - p[PEL * 3], hz = p[NECK * 3 + 2] - p[PEL * 3 + 2];
    torsoBasis(V(p, PEL), V(p, NECK), V(p, SHL), V(p, SHR), V(p, HPL), V(p, HPR), _m);
    const faceDown = _m.elements[9] < 0; // torso forward (column 2) points at the ground
    c.x = p[PEL * 3]; c.z = p[PEL * 3 + 2];
    c.yaw = faceDown ? Math.atan2(hx, hz) : Math.atan2(-hx, -hz);
    c.pose.getup = 1; c.pose.fallDir = faceDown ? -1 : 1; c.vx = c.vz = 0;
  }

  update(dt) {
    if (!this.list.length) { if (this.stars) this.stars.visible = false; return; }
    this.acc = Math.min(this.acc + dt, STEP * 3);
    let steps = 0;
    while (this.acc >= STEP) { this.acc -= STEP; steps++; }
    for (let k = this.list.length - 1; k >= 0; k--) {
      const c = this.list[k], r = c.rag;
      if (!r || c.removed) { this.list.splice(k, 1); if (c.rag) c.rag = null; continue; }
      // a knock-down is over when the character's own logic stands them back up
      if (!c.dead && c.pose.state !== 'ragdoll' && c.pose.state !== 'dead') { this.stop(c, true); continue; }
      r.t += dt;
      // sidewalks + floors sit 0.15 above the road: find out which one this body is lying on now and then
      if ((r.gT = (r.gT || 0) - dt) <= 0) { r.gT = 0.3; r.gOff = c.x > 4500 || G.map.roadRects.some((q) => c.x > q.x0 && c.x < q.x1 && c.z > q.z0 && c.z < q.z1) ? 0 : 0.15; }
      if (!r.asleep) for (let s = 0; s < steps; s++) this.step(c, r);
      // keep the character's position on the body (camera, culling, pickups, despawning)
      c.x = r.p[PEL * 3]; c.z = r.p[PEL * 3 + 2]; c.y = Math.max(r.p[PEL * 3 + 1] - 0.25, groundAt(c, c.x, c.z));
      c.vx = c.vz = 0;
    }
    this.drawStars();
  }

  step(c, r) {
    const p = r.p, pp = r.pp, R = r.R, g = 22 * STEP * STEP;
    let moved = 0;
    for (let i = 0; i < N * 3; i += 3) {
      const vx = (p[i] - pp[i]) * 0.996, vy = (p[i + 1] - pp[i + 1]) * 0.996, vz = (p[i + 2] - pp[i + 2]) * 0.996;
      pp[i] = p[i]; pp[i + 1] = p[i + 1]; pp[i + 2] = p[i + 2];
      p[i] += vx; p[i + 1] += vy - g; p[i + 2] += vz;
      moved = Math.max(moved, Math.abs(vx) + Math.abs(vy) + Math.abs(vz));
    }
    for (let it = 0; it < 6; it++) {
      for (let s = 0; s < STICKS.length; s++) {
        const [a, b] = STICKS[s];
        stick(p, a, b, R.len[s], 1);
      }
      for (const [a, b, mn] of R.mins) { // only pushes apart
        const dx = p[b * 3] - p[a * 3], dy = p[b * 3 + 1] - p[a * 3 + 1], dz = p[b * 3 + 2] - p[a * 3 + 2];
        const l = Math.hypot(dx, dy, dz);
        if (l < mn && l > 1e-5) stick(p, a, b, mn, 1);
      }
      this.collide(c, p, pp, it === 5);
    }
    // settle: compare against where the joints were half a second ago (per-step speed never quite hits zero
    // because gravity and the sticks keep nudging resting joints by a hair)
    if (++r.sleep >= 30) {
      r.sleep = 0;
      if (r.snap) { let mx = 0; for (let i = 0; i < N * 3; i++) mx = Math.max(mx, Math.abs(p[i] - r.snap[i])); if (mx < 0.015 && r.t > 1.2) r.asleep = true; }
      r.snap = Float32Array.from(p);
    }
    void moved;
  }

  collide(c, p, pp, walls) {
    for (let i = 0; i < N; i++) {
      const j = i * 3, rad = RAD[i];
      const gy = groundAt(c, p[j], p[j + 2]);
      if (gy < -1) { // water: bodies float face-up-ish and drift to a stop
        const wl = -1.2;
        if (p[j + 1] < wl) { p[j + 1] += (wl - p[j + 1]) * 0.15; pp[j] += (p[j] - pp[j]) * 0.08; pp[j + 2] += (p[j + 2] - pp[j + 2]) * 0.08; pp[j + 1] = p[j + 1] - (p[j + 1] - pp[j + 1]) * 0.5; }
        continue;
      }
      if (p[j + 1] < gy + rad) {
        p[j + 1] = gy + rad;
        // ground friction: scrub off horizontal speed, kill the bounce
        pp[j] += (p[j] - pp[j]) * 0.32; pp[j + 2] += (p[j + 2] - pp[j + 2]) * 0.32;
        pp[j + 1] = p[j + 1]; // no bounce
      }
      if (walls && G.city && G.city.collideCircle(p[j], p[j + 2], rad, p[j + 1] - 0.5, _col)) {
        p[j] = _col.x; p[j + 2] = _col.z;
        pp[j] += (p[j] - pp[j]) * 0.5; pp[j + 2] += (p[j + 2] - pp[j + 2]) * 0.5;
      }
    }
  }

  // the 9 body-part matrices for the renderer
  partWorlds(c) {
    const r = c.rag, p = r.p, R = r.R, W = r.world;
    torsoBasis(V(p, PEL), V(p, NECK), V(p, SHL), V(p, SHR), V(p, HPL), V(p, HPR), _r);
    const fwd = new THREE.Vector3().setFromMatrixColumn(_r, 2);
    W[0].multiplyMatrices(_r, R.restInv[0]).setPosition(p[0], p[1], p[2]);
    for (let i = 1; i <= 8; i++) {
      const [a, b] = LIMB[i];
      limbBasis(V(p, a), V(p, b), fwd, _r);
      W[i].multiplyMatrices(_r, R.restInv[i]).setPosition(p[a * 3], p[a * 3 + 1], p[a * 3 + 2]);
    }
    return W;
  }
}

const _V = Array.from({ length: N }, () => new THREE.Vector3());
function V(p, i) { return _V[i].set(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]); }
function stick(p, a, b, L, k) {
  const ia = a * 3, ib = b * 3;
  const dx = p[ib] - p[ia], dy = p[ib + 1] - p[ia + 1], dz = p[ib + 2] - p[ia + 2];
  const l = Math.hypot(dx, dy, dz);
  if (l < 1e-6) return;
  const f = ((l - L) / l) * 0.5 * k;
  p[ia] += dx * f; p[ia + 1] += dy * f; p[ia + 2] += dz * f;
  p[ib] -= dx * f; p[ib + 1] -= dy * f; p[ib + 2] -= dz * f;
}
function groundAt(c, x, z) {
  const fr = c.floorRef;
  if (fr && !fr.swim && x > fr.x0 - 1 && x < fr.x1 + 1 && z > fr.z0 - 1 && z < fr.z1 + 1) return fr.y;
  const g = G.map.groundY(x, z, c.rag && c.rag.p ? c.rag.p[1] + 0.4 : c.y);
  return g < -1 ? g : g + (c.rag ? c.rag.gOff || 0 : 0);
}
void clamp;
