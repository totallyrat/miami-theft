// Auto-land (Underground Hangar owners). Near one of your bunker airstrips, hand it over and watch: a cutscene brings
// the plane in on final over the lift end, it touches down, rolls out, and then it's sitting on the plane lift going
// down into the hangar. Helicopters come in over the strip and settle straight onto the lift.
// (Every landing is westbound: the strips have their far end on the edge of the map.)
import * as THREE from './three.js';
import { G, clamp, angDiff, bus } from './game.js';
import { AERO, stallSpeed, initPlane } from './flight.js';

const GS = Math.tan(4 * Math.PI / 180), RANGE = 2600;
const _e = new THREE.Euler(0, 0, 0, 'YXZ');
const ease = (k) => k * k * (3 - 2 * k);

export class AutoLand {
  constructor() { this.run = null; }
  // your airstrips: a base you own with the Underground Hangar
  strips() { const b = G.bases; return b ? b.list.filter((B) => B.strip && b.owned(B) && b.ups(B.id).includes('hangar')) : []; }
  can(v) {
    if (v.destroyed || v.broken || v.removed) return false;
    if (v.kind === 'heli') return v.def.len <= 20;
    return v.kind === 'plane' && v.type !== 'airliner' && v.def.len <= 20 && (!v.parts || (v.parts.wingL && v.parts.wingR));
  }
  // the prompt while flying (bases.prompt): offer it near your strip
  prompt(v) {
    if (this.run || (G.cutscene && G.cutscene.active)) return !!this.run;
    if (v.grounded || v.y < 6 || !this.can(v)) return false;
    let best = null, bd = v.kind === 'heli' ? 700 : RANGE; // (helicopters: only close in, so it doesn't crowd out other pads' prompts)
    for (const B of this.strips()) { const d = Math.hypot(v.x - B.strip.pad[0], v.z - B.strip.pad[1]); if (d < bd) { bd = d; best = B; } }
    if (!best) return false;
    G.places.setPrompt(`🛬 Auto-land at ${best.name}'s airstrip`, () => this.start(best, v));
    return true;
  }

  start(B, v) {
    const CS = G.cutscene, self = this;
    if (this.run || CS.active || !this.can(v) || G.player.char.vehicle !== v) return;
    const st = B.strip, d = [Math.sin(st.yaw), Math.cos(st.yaw)], L = [d[1], -d[0]], pad = st.pad;
    const TD = [pad[0] + d[0] * 31, pad[1] + d[1] * 31];
    const runLen = Math.abs(d[0]) > Math.abs(d[1]) ? (d[0] < 0 ? TD[0] - st.x0 : st.x1 - TD[0]) : (d[1] < 0 ? TD[1] - st.z0 : st.z1 - TD[1]);
    const R = this.run = { B, v, st, d, L, TD, pad, runLen, gy: Math.max(0, G.map.groundY(TD[0], TD[1])) };
    v.frozen = true; v.auto = null;
    if (v.vel) v.vel.set(0, 0, 0);
    bus.emit('sound', 'click');
    CS.play('autoLand', function* () {
      G.ui.black(true);
      yield 0.6;
      if (v.kind === 'heli') yield* self.heliIn(CS, R); else yield* self.planeIn(CS, R);
      yield 0.6;
      G.ui.black(true);
      yield 0.45;
    }, () => self.finish(R));
  }

  // on final, down the glide path, a little flare, the mains touch, then she rolls out and stops
  *planeIn(CS, R) {
    const v = R.v, { d, L, TD, gy } = R;
    initPlane(v);
    const a = AERO[v.type] || AERO.cessna, Vapp = clamp(stallSpeed(a) * 1.3, 24, 62);
    const yaw = Math.atan2(d[0], d[1]), stopS = clamp(R.runLen - 40, 60, 170), dec = Vapp * Vapp / (2 * stopS);
    const k = { s: -470, V: Vapp, pitch: 0.06, down: false, stopped: false };
    v.gearDown = true; v.gearT = 1; v.thr = 0.35;
    const place = (dt) => {
      if (k.s < 0) k.s = Math.min(0.001, k.s + k.V * dt);
      else { k.V = Math.max(0, k.V - dec * dt); k.s += k.V * dt; }
      if (!k.down && k.s >= 0) {
        k.down = true; CS.shake(0.035, 0.3); bus.emit('sound', 'skid', v.x, v.z);
        if (G.weapons) for (let i = 0; i < 10; i++) G.weapons.emit(v.x + L[0] * (i % 2 ? 1.6 : -1.6), gy + 0.2, v.z + L[1] * (i % 2 ? 1.6 : -1.6), (Math.random() - 0.5) * 2, 0.6 + Math.random(), (Math.random() - 0.5) * 2, 1.4, 1.2, 0.8, 0.8, 0.8, 0.5, -0.3, 2.2);
      }
      // height: the glide slope, flattening out over the last 60 m
      const u = clamp(-k.s / 60, 0, 1), h = k.s < -60 ? -k.s * GS : GS * 60 * u * u * (2 - u);
      const want = k.s < -60 ? 0.06 : k.s < 0 ? 0.06 + 0.08 * (1 - u) : k.V > Vapp * 0.6 ? 0.12 : 0;
      k.pitch += (want - k.pitch) * Math.min(1, dt * 2.5);
      v.x = TD[0] + d[0] * k.s; v.z = TD[1] + d[1] * k.s; v.y = gy + h;
      v.yaw = yaw; v.q.setFromEuler(_e.set(-k.pitch, yaw, 0, 'YXZ'));
      v.grounded = k.s >= 0; v.thr = k.s < -60 ? 0.35 : k.s < 0 ? 0.15 : 0;
      v.rotor = (v.rotor || 0) + dt * (5 + v.thr * 55);
      if (k.s >= 0 && k.V <= 0.05) k.stopped = true;
      return k.stopped || dt > 50;
    };
    place(0);
    // a chase shot down the approach
    const chase = () => { CS.cam.tPos.set(v.x - d[0] * 42 + L[0] * 14, v.y + 7, v.z - d[1] * 42 + L[1] * 14); CS.cam.tLook.set(v.x + d[0] * 20, v.y, v.z + d[1] * 20); CS.cam.lerp = 4; return k.s > -170; };
    CS.cut(v.x - d[0] * 42 + L[0] * 14, v.y + 7, v.z - d[1] * 42 + L[1] * 14, v.x, v.y, v.z);
    CS.tasks.push(place);
    CS.tasks.push(chase);
    yield 0.25;
    G.ui.black(false);
    yield () => k.s > -170;
    // the touchdown, from beside the runway
    const cx = TD[0] + d[0] * 50 + L[0] * 30, cz = TD[1] + d[1] * 50 + L[1] * 30;
    CS.cut(cx, gy + 2.4, cz, v.x, v.y, v.z);
    CS.tasks.push(() => { CS.cam.tLook.set(v.x, v.y + 1.2, v.z); CS.cam.lerp = 6; return k.stopped; });
    yield () => k.stopped;
  }
  // a helicopter: in over the strip, a hover over the lift, down onto it
  *heliIn(CS, R) {
    const v = R.v, { d, L, pad } = R, py = Math.max(0, G.map.groundY(pad[0], pad[1]));
    const ang = Math.atan2(v.x - pad[0], v.z - pad[1]) || 0, far = 220;
    const s0 = { x: pad[0] + Math.sin(ang) * far, y: py + 45, z: pad[1] + Math.cos(ang) * far };
    const yaw0 = Math.atan2(pad[0] - s0.x, pad[1] - s0.z), yaw1 = R.st.yaw + Math.PI;
    Object.assign(v, { x: s0.x, y: s0.y, z: s0.z, yaw: yaw0, pitch: 0, roll: 0, vx: 0, vz: 0, vy: 0, grounded: false, spool: 1 });
    const cx = pad[0] + L[0] * 32 + d[0] * 22, cz = pad[1] + L[1] * 32 + d[1] * 22;
    CS.cut(cx, py + 3, cz, v.x, v.y, v.z);
    const look = { on: true };
    CS.tasks.push((dt) => { v.spool = 1; v.rotor = (v.rotor || 0) + dt * 30; CS.cam.tLook.set(v.x, v.y + 1.2, v.z); CS.cam.lerp = 5; return !look.on || dt > 50; });
    yield 0.25;
    G.ui.black(false);
    let t = 0, done = false;
    CS.tasks.push((dt) => {
      t = Math.min(7, t + dt);
      const k = ease(t / 7);
      v.x = s0.x + (pad[0] - s0.x) * k; v.z = s0.z + (pad[1] - s0.z) * k; v.y = s0.y + (py + 14 - s0.y) * k;
      v.yaw = yaw0 + angDiff(yaw1, yaw0) * clamp(k * 2 - 1, 0, 1); v.pitch = 0.12 * Math.sin(k * Math.PI);
      if (t >= 7) { done = true; return true; }
      return false;
    });
    yield () => done;
    t = 0; done = false;
    CS.tasks.push((dt) => {
      t = Math.min(3.6, t + dt);
      v.x = pad[0]; v.z = pad[1]; v.yaw = yaw1; v.pitch = 0; v.y = py + 14 * (1 - ease(t / 3.6));
      if (t >= 3.6) { done = true; return true; }
      return false;
    });
    yield () => done;
    v.grounded = true; CS.shake(0.03, 0.25);
    yield 0.4;
    look.on = false;
  }

  // she's on the lift, nose back the way she came: down she goes (or the hangar's full: pick one to let go)
  finish(R) {
    const v = R.v, B = R.B, st = R.st, bases = G.bases;
    this.run = null;
    G.ui.black(false);
    if (v.removed || v.destroyed) { v.frozen = false; return; }
    Object.assign(v, { x: st.pad[0], z: st.pad[1], y: Math.max(0, G.map.groundY(st.pad[0], st.pad[1])), yaw: st.yaw + Math.PI, vx: 0, vz: 0, vy: 0, speed: 0, pitch: 0, roll: 0, grounded: true, thr: 0 });
    if (v.q) v.q.setFromEuler(_e.set(0, v.yaw, 0, 'YXZ'));
    if (v.vel) v.vel.set(0, 0, 0);
    if (G.player.char.vehicle !== v || !bases) { v.frozen = false; return; }
    if (bases.bayFull(B, v)) { v.frozen = false; bases.swapMenu(B, v); return; }
    v.frozen = false;
    bases.planeRide(B, -1, v);
  }
  stop() {}
  update() {}
}
