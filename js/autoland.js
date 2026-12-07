// Auto-land (Underground Hangar owners). Near one of your bunker airstrips, hand the plane over: it joins the circuit
// (downwind, a turn onto final, a 5° glide path), flares, rolls out, turns round on the runway and taxis back onto the
// plane lift. Tap the prompt again at any point to take the controls back.
// Both strips have their far (west) end on the edge of the map, so every landing is westbound: you come in over the
// lift end, touch down just past it and roll away from it.
import * as THREE from './three.js';
import { G, clamp, angDiff, bus } from './game.js';
import { AERO, stallSpeed, initPlane } from './flight.js';
import { WORLD } from './map.js';

const GR = 9.81, GS = Math.tan(5 * Math.PI / 180), RANGE = 2600, TAXI_R = 6.7;
const _e = new THREE.Euler(0, 0, 0, 'YXZ');

export class AutoLand {
  constructor() {
    this.run = null;
    bus.on('vehicleDestroyed', (v) => { if (this.run && this.run.v === v) this.stop(false); });
  }
  // your airstrips: a base you own with the Underground Hangar
  strips() { const b = G.bases; return b ? b.list.filter((B) => B.strip && b.owned(B) && b.ups(B.id).includes('hangar')) : []; }
  can(v) { return v.kind === 'plane' && v.type !== 'airliner' && !v.destroyed && !v.broken && v.parts && v.parts.wingL && v.parts.wingR; }
  // the prompt while flying (bases.prompt): offer it near your strip, or the way to take the controls back
  prompt(v) {
    const R = this.run;
    if (R) {
      if (R.v !== v) return false;
      G.places.setPrompt(`🛬 Auto-landing at ${R.B.name}: tap to take the controls`, () => this.stop(true));
      return true;
    }
    if (v.grounded || v.y < 6 || !this.can(v)) return false;
    let best = null, bd = RANGE;
    for (const B of this.strips()) { const d = Math.hypot(v.x - B.strip.pad[0], v.z - B.strip.pad[1]); if (d < bd) { bd = d; best = B; } }
    if (!best) return false;
    G.places.setPrompt(`🛬 Auto-land at ${best.name}'s airstrip`, () => this.start(best, v));
    return true;
  }

  start(B, v) {
    if (this.run || !this.can(v)) return;
    initPlane(v);
    const st = B.strip, a = AERO[v.type] || AERO.cessna, vs = stallSpeed(a);
    const d = [Math.sin(st.yaw), Math.cos(st.yaw)], pad = st.pad;
    const TD = [pad[0] + d[0] * 31, pad[1] + d[1] * 31];
    const Vapp = vs * 1.25, Vp = Vapp * 1.15;
    const r = Vp * Vp / (GR * Math.tan(0.75));                 // the turn onto final, banked ~43°
    const Sf = Math.max(650, r * 2.2), hF = Sf * GS;
    // fly the circuit on whichever side has room for it
    let side = 1, room = -Infinity;
    for (const sd of [1, -1]) {
      const L = [d[1] * sd, -d[0] * sd];
      const m = Math.min(...[[0, 2 * r], [-Sf - r, r], [-Sf, 2 * r], [-Sf - r, 0]].map(([s, c]) => {
        const x = TD[0] + d[0] * s + L[0] * c, z = TD[1] + d[1] * s + L[1] * c;
        return Math.min(x - WORLD.minX, WORLD.maxX - x, z - WORLD.minZ, WORLD.maxZ - z);
      }));
      if (m > room) { room = m; side = sd; }
    }
    const L = [d[1] * side, -d[0] * side], gy0 = Math.max(0, G.map.groundY(TD[0], TD[1]));
    // how much runway there is past the touchdown point
    const runLen = Math.abs(d[0]) > Math.abs(d[1]) ? (d[0] < 0 ? TD[0] - st.x0 : st.x1 - TD[0]) : (d[1] < 0 ? TD[1] - st.z0 : st.z1 - TD[1]);
    // the path: downwind (abeam the runway, flying the other way), a half circle onto final, final down to the runway
    const pts = [], P = (s, c, h) => pts.push([TD[0] + d[0] * s + L[0] * c, TD[1] + d[1] * s + L[1] * c, gy0 + h]);
    P(Math.min(r * 1.2, runLen * 0.6), 2 * r, hF); P(-Sf, 2 * r, hF);
    for (let k = 1; k < 12; k++) { const u = Math.PI * k / 12; P(-Sf - r * Math.sin(u), r + r * Math.cos(u), hF); }
    P(-Sf, 0, hF); const iFinal = pts.length - 1;
    P(0, 0, 0); const iTD = pts.length - 1;
    P(runLen, 0, 0);
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const vel = v.vel, V = Math.max(vel.length(), vs * 1.05);
    _e.setFromQuaternion(v.q, 'YXZ');
    const R = this.run = {
      B, v, a, d, L, TD, pad, gy0, runLen, Vapp, Vp, r, Sf, hF, pts, cum, iFinal, iTD,
      side, phase: 'path', seg: 0, prog: 0, goArounds: 0, thr: v.thr,
      V, psi: Math.atan2(vel.x, vel.z), gam: Math.asin(clamp(vel.y / V, -1, 1)), om: 0, bank: _e.z, nose: 0,
    };
    if (Math.hypot(vel.x, vel.z) < 1) R.psi = _e.y;
    this.pickJoin(R);
    v.autopilot = { thr: v.thr, pitch: 0, roll: 0, yaw: 0, steer: 0, brake: false, script: (pv, dt) => this.step(pv, dt) };
    G.ui.toast(`🛬 Auto-land: ${B.name}'s airstrip. Sit back`, 3000);
    bus.emit('sound', 'click');
  }
  // where to join: east of the runway and heading its way, straight in on final; anything else flies the circuit
  // from the downwind leg (if that means turning round near the edge of the map, the turn is a tight one)
  pickJoin(R) {
    const v = R.v, { s } = this.local(R, v.x, v.z), yd = Math.atan2(R.d[0], R.d[1]);
    if (Math.cos(angDiff(yd, R.psi)) > 0.2 && s < -R.Sf * 0.6) this.joinAt(R, R.iFinal, R.iFinal);
    else this.joinAt(R, 0, R.iFinal - 1);
  }
  joinAt(R, i0, i1) {
    const v = R.v, P = R.pts;
    let best = Infinity;
    for (let i = i0; i <= i1; i++) {
      const A = P[i], B = P[i + 1], ex = B[0] - A[0], ez = B[1] - A[1], l2 = ex * ex + ez * ez || 1;
      const t = clamp(((v.x - A[0]) * ex + (v.z - A[1]) * ez) / l2, 0, 1), dd = (v.x - A[0] - ex * t) ** 2 + (v.z - A[1] - ez * t) ** 2;
      if (dd < best) { best = dd; R.seg = i; R.prog = R.cum[i] + t * Math.sqrt(l2); }
    }
    R.phase = 'path';
  }
  // runway frame: s along the landing direction from the touchdown point, c to the circuit side
  local(R, x, z) { const rx = x - R.TD[0], rz = z - R.TD[1]; return { s: rx * R.d[0] + rz * R.d[1], c: rx * R.L[0] + rz * R.L[1] }; }
  world(R, s, c) { return [R.TD[0] + R.d[0] * s + R.L[0] * c, R.TD[1] + R.d[1] * s + R.L[1] * c]; }
  // how far along the path we are (only ever forwards)
  project(R) {
    const v = R.v, P = R.pts;
    let best = Infinity, bi = R.seg, bs = R.prog;
    for (let i = R.seg; i < Math.min(R.seg + 4, P.length - 1); i++) {
      const A = P[i], B = P[i + 1], ex = B[0] - A[0], ez = B[1] - A[1], l2 = ex * ex + ez * ez || 1;
      const t = clamp(((v.x - A[0]) * ex + (v.z - A[1]) * ez) / l2, 0, 1), dd = (v.x - A[0] - ex * t) ** 2 + (v.z - A[1] - ez * t) ** 2;
      if (dd < best) { best = dd; bi = i; bs = R.cum[i] + t * Math.sqrt(l2); }
    }
    // (no skipping ahead: overshoot the downwind leg across the final approach and you're still on the downwind leg)
    const cap = R.prog + R.V * (1 / 30) * 2 + 3;
    if (bs > cap) { bs = cap; while (bi > R.seg && R.cum[bi] > bs) bi--; }
    R.seg = bi; R.prog = Math.max(R.prog, bs); R.off = Math.sqrt(best);
  }
  // a point (and height) the given distance along the path
  at(R, s) {
    const P = R.pts, C = R.cum;
    if (s >= C[C.length - 1]) { const p = P[P.length - 1]; return [p[0], p[1], p[2]]; }
    let i = 0;
    while (i < C.length - 2 && C[i + 1] < s) i++;
    const t = clamp((s - C[i]) / (C[i + 1] - C[i] || 1), 0, 1), A = P[i], B = P[i + 1];
    return [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t];
  }

  // ---------------------------------------------------------------- every frame (from flight.updatePlane)
  step(v, dt) {
    const R = this.run;
    if (!R || R.v !== v) { v.autopilot = null; return; }
    const air = R.phase === 'path' || R.phase === 'flare';
    if (air) this.air(R, v, dt); else this.ground(R, v, dt);
    if (!this.run) return;
    const cg = Math.cos(R.gam);
    v.vel.set(R.V * cg * Math.sin(R.psi), R.V * Math.sin(R.gam), R.V * cg * Math.cos(R.psi));
    v.x += v.vel.x * dt; v.y += v.vel.y * dt; v.z += v.vel.z * dt;
    const gy = Math.max(0, G.map.groundY(v.x, v.z));
    if (!air || v.y <= gy) { v.y = gy; v.vel.y = 0; v.grounded = true; } else if (v.y > gy + 0.3) v.grounded = false;
    // bank into the turn rate (left turn = yaw going up = roll negative), nose a little above the flight path
    R.bank += (clamp(-Math.atan(R.V * R.om / GR), -1.25, 1.25) * (air ? 1 : 0) - R.bank) * Math.min(1, dt * 3);
    v.q.setFromEuler(_e.set(-R.gam - R.nose, R.psi, R.bank, 'YXZ'));
    v.w.set(0, 0, 0); v.aoa = R.nose;
    if (this.run) this.run.v.autopilot.thr = R.thr;
  }
  air(R, v, dt) {
    const a = R.a, agl = v.y - Math.max(0, G.map.groundY(v.x, v.z));
    let tx, ty, tz, Vt, look = 0;
    if (R.phase === 'path') {
      this.project(R);
      look = clamp(R.V * 3, 110, 260);
      [tx, tz, ty] = this.at(R, R.prog + look);
      Vt = R.prog < R.cum[R.iFinal] - 100 ? R.Vp : R.Vapp;
      if (R.off > 900) Vt = clamp(R.V, R.Vp, R.Vp * 1.6);              // still a long way off: no hurry to slow down
      if (R.prog > R.cum[R.iFinal] - 600) v.gearDown = true;
      // short final: lined up and on the glide path, or go round and try again
      const toTD = R.cum[R.iTD] - R.prog, { s, c } = this.local(R, v.x, v.z), yd = Math.atan2(R.d[0], R.d[1]);
      if (R.seg >= R.iFinal && toTD < 220 && toTD > 30 && (Math.abs(c) > 20 || Math.abs(v.y - R.gy0 - Math.max(0, -s) * GS) > 20 || Math.abs(angDiff(yd, R.psi)) > 0.35)) {
        if (++R.goArounds > 2) { G.ui.toast("🛬 Couldn't line up. You have the controls", 3500); this.stop(false); return; }
        G.ui.toast('🛬 Going around', 2200);
        R.gam = Math.max(R.gam, 0.05);
        this.pickJoin(R); this.project(R);
        [tx, tz, ty] = this.at(R, R.prog + look);
      } else if (R.seg >= R.iFinal && (toTD < 45 || agl < 4)) R.phase = 'flare';
    }
    if (R.phase === 'flare') {
      const { s } = this.local(R, v.x, v.z);
      [tx, tz] = this.world(R, s + 80, 0);
      Vt = R.Vapp * 0.9;
      const sink = s > R.runLen * 0.35 ? 4 : clamp(agl * 0.7, 0.6, 3);
      R.gam += (-Math.asin(clamp(sink / R.V, 0, 0.3)) - R.gam) * Math.min(1, dt * 3);
      R.nose += (0.1 - R.nose) * Math.min(1, dt * 2);
      this.turn(R, tx, tz, dt, 0.35);
      R.V += clamp(Vt - R.V, -3 * dt, 1 * dt);
      R.thr = 0.05;
      if (agl < 0.08 + R.V * dt * Math.abs(Math.sin(R.gam)) * 1.2) {
        bus.emit('land', v, sink * 0.5);
        R.phase = 'roll'; R.gam = 0; R.om = 0;
      }
      return;
    }
    if (!this.run || R.phase === 'flare') return;
    // fly at (tx, ty, tz): heading (no more than maxB of bank) and flight path angle
    const dh = Math.hypot(tx - v.x, tz - v.z);
    this.turn(R, tx, tz, dt, 0.8, R.off > look * 1.5);
    let gd = clamp(Math.atan2(ty - v.y, Math.max(dh, 60)), -0.22, 0.18);
    if (agl < 25 && R.prog < R.cum[R.iFinal]) gd = Math.max(gd, 0.06);   // never sink into the ground out on the circuit
    R.gam += clamp(gd - R.gam, -0.3 * dt, 0.3 * dt);
    R.V += clamp(Vt - R.V, -3 * dt, 2.5 * dt);
    R.nose += ((R.V < R.Vp * 1.05 ? 0.07 : 0.04) - R.nose) * Math.min(1, dt * 2);
    R.thr = clamp(0.35 + (Vt - R.V) * 0.06 - R.gam * 1.5, 0.05, 1);
  }
  // turn towards (tx, tz). Still intercepting the path (reach): a point inside the turning circle is flown past and
  // come back to. Heading for the edge of the map: turn as tight as it takes.
  turn(R, tx, tz, dt, maxB, reach) {
    let herr = angDiff(Math.atan2(tx - R.v.x, tz - R.v.z), R.psi), wmax = GR * Math.tan(maxB) / Math.max(R.V, 8);
    const de = this.edgeDist(R.v.x, R.v.z, R.psi);
    if (de < 1.4 * R.V / wmax) { wmax = Math.max(wmax, R.V / Math.max(de * 0.6, 25)); reach = false; }
    if (reach) { const dh = Math.hypot(tx - R.v.x, tz - R.v.z); if (dh < 2 * (R.V / wmax) * Math.abs(Math.sin(herr)) && Math.abs(herr) < 2.6) herr = 0; }
    const om = clamp(herr * 1.1, -wmax, wmax);
    R.om += (om - R.om) * Math.min(1, dt * 2.2);
    R.psi += R.om * dt;
  }
  // how far you can fly on this heading before the edge of the map
  edgeDist(x, z, psi) {
    const dx = Math.sin(psi), dz = Math.cos(psi), m = 80;
    let t = 1e9;
    if (dx < -1e-3) t = Math.min(t, (x - WORLD.minX - m) / -dx); else if (dx > 1e-3) t = Math.min(t, (WORLD.maxX - m - x) / dx);
    if (dz < -1e-3) t = Math.min(t, (z - WORLD.minZ - m) / -dz); else if (dz > 1e-3) t = Math.min(t, (WORLD.maxZ - m - z) / dz);
    return Math.max(t, 0);
  }
  ground(R, v, dt) {
    const { s, c: cs } = this.local(R, v.x, v.z), c = cs * R.side, yd = Math.atan2(R.d[0], R.d[1]);   // c: to the left of the runway
    R.nose += (0 - R.nose) * Math.min(1, dt * 3);
    v.gearDown = true;
    const steer = (want, rate) => { R.om = clamp(angDiff(want, R.psi) * 1.5, -rate, rate); R.psi += R.om * dt; };
    if (R.phase === 'roll') {
      // brake to a stop near the far end, drifting over to one side so the turn round fits on the runway
      const stopS = R.runLen - 45;
      const cw = R.V < 9 ? -TAXI_R : 0;
      steer(yd + clamp((cw - c) * 0.05, -0.3, 0.3), 0.35 * Math.min(1, R.V / 4));
      const dec = clamp(R.V * R.V / (2 * Math.max(stopS - s, 4)), 2, 9);
      R.V = Math.max(3, R.V - dec * dt);
      R.thr = 0;
      if (R.V <= 3.01 && (s > stopS - 10 || Math.abs(c - cw) < 1)) R.phase = 'turn';
      return;
    }
    if (R.phase === 'turn') {
      R.V = 3; R.thr = 0.12;
      R.om = 3 / TAXI_R; R.psi += R.om * dt;
      if (Math.abs(angDiff(yd + Math.PI, R.psi)) < 0.06) { R.psi = yd + Math.PI; R.phase = 'taxi'; }
      return;
    }
    // taxi back down the centreline onto the lift
    const sPad = -31, left = s - sPad;
    const [tx, tz] = left > 30 ? this.world(R, s - 30, 0) : R.pad;
    steer(Math.atan2(tx - v.x, tz - v.z), 0.5 * Math.min(1, R.V / 2 + 0.2));
    const Vt = Math.min(12, Math.sqrt(2 * 1.2 * Math.max(left - 0.3, 0)));
    R.V = Math.max(0, R.V + clamp(Vt - R.V, -2.5 * dt, 1.5 * dt));
    R.thr = R.V < Vt ? 0.25 : 0.05;
    if (left < 0.8 && R.V < 0.8) this.done(R, v);
  }
  done(R, v) {
    v.x = R.pad[0]; v.z = R.pad[1]; R.V = 0; R.om = 0; R.gam = 0;
    v.vel.set(0, 0, 0); v.thr = 0; v.grounded = true;
    this.run = null; v.autopilot = null;
    v.q.setFromEuler(_e.set(0, R.psi, 0, 'YXZ'));
    G.ui.toast('🛬 Landed. You\'re on the plane lift', 3000);
  }
  // hand the controls back (byPlayer: tapped the prompt)
  stop(byPlayer) {
    const R = this.run;
    if (!R) return;
    this.run = null;
    const v = R.v;
    v.autopilot = null;
    if (v.w) v.w.set(0, 0, 0);
    if (byPlayer) G.ui.toast('✈️ You have the controls', 2000);
  }
  // the plane got hurt, or you're not in it any more: give up
  update() {
    const R = this.run;
    if (!R) return;
    const v = R.v, pc = G.player.char;
    if (v.removed || !this.can(v) || pc.vehicle !== v || G.player.state !== 'alive') this.stop(false);
  }
}
