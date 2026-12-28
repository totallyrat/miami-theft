// What a controller does with your hands apart from the shots and the crashes in pad.js: a helicopter coming closer, your
// own footsteps (a switch in Settings), jumping, climbing and coming down, the fall, the parachute, the fish on your line
// and what you find on the sea bed. Everything here is the vibration that goes on by itself; one-offs go through pad.shake.
import { G, bus, clamp } from './game.js';
import { FX } from './dualsense.js';
import { X0, Z0 } from './reef.js';

const PI = Math.PI, OFF = FX.off();
export class Feelings {
  constructor(pad) {
    this.pad = pad; this.t = 0; this.step = 0; this.heli = 0; this.wasUp = true; this.vy = 0; this.reel = 0; this.beat = 0;
    const me = () => G.player && G.player.char, on = (v) => G.emperor && G.emperor.with(v), S = (...a) => pad.shake(...a);
    bus.on('tilted', (v) => { if (on(v)) { S(0.8, 0.5, 0.12); S(0.3, 0.2, 0.3, 0.08); } }); bus.on('emperorTouch', (v, imp) => { if (on(v)) { const k = clamp(imp / 7, 0.35, 1); S(k, 0.4, 0.2); S(k * 0.5, 0.15, 0.3, 0.16); } });
    bus.on('carDrop', () => { S(0.9, 0.9, 0.3); S(0.2, 0.6, 0.6, 0.2); }); bus.on('emperorJump', () => S(0.5, 0.8, 0.3));
    bus.on('csShake', (amp, secs) => { const k = clamp(amp * 3.4, 0.12, 1); S(k, k * 0.7, Math.max(0.15, secs)); }); // (cutscene.js: what the camera feels, you feel)
    bus.on('csBeat', (a, b, secs = 0.15, after = 0) => S(a, b, secs, after));
    bus.on('sound', (n) => { const c = me(); if (c && c.isPlayer && n === 'chute' && G.moves.open) { S(1, 0.8, 0.35); S(0.4, 0.2, 0.5, 0.3); } });
  }
  // the deep beat of a rotor, felt before you see it. Louder when it's low over you; your own ship has a softer one
  rotor(c, rt) {
    let k = 0; const inside = G.player.interior || c.y < -4, mine = G.emperor && G.emperor.on; if (!inside) for (const v of G.vehicles.list) {
      if (v.kind !== 'heli' || v === c.vehicle || v === mine || v.destroyed || v.carried || v.def.fly && !((v.spool || 0) > 0.4)) continue; const d = Math.hypot(v.x - c.x, (v.y - c.y) * 0.8, v.z - c.z), r = v.def.vtol ? 120 : 95; if (d < r) k = Math.max(k, Math.pow(1 - d / r, 1.5) * (v.def.vtol ? 0.95 : 0.8)); }
    this.heli += (k - this.heli) * Math.min(1, rt * 4); if (this.heli < 0.012) return [0, 0]; const f = (this.t * 9.5) % 1, b = f < 0.42 ? Math.sin(f / 0.42 * PI) : 0; return [this.heli * b * 0.75, this.heli * (0.12 + b * 0.3)];
  }
  hum(rt, c, v) {
    this.t += rt; const P = G.player, M = G.moves, D = G.sea && G.sea.dive, F = G.sea && G.sea.fish, pad = this.pad, wob = (f) => 0.5 + 0.5 * Math.sin(this.t * f) * Math.sin(this.t * f * 1.7 + 1); let [S, W] = this.rotor(c, rt); const max = (a, b) => { S = Math.max(S, a); W = Math.max(W, b); };
    if (D) { this.diving(D, rt, max); return [S, W]; }
    if (F) { this.fishing(F, rt, max, wob); return [S, W]; }
    const E = G.emperor, E1 = E && E.on; if (E1 && !E1.grounded) { // the ship you're on: a hum that goes up when the rotors work hard
      const sp = Math.hypot(E1.vx, E1.vz), fly = c.vehicle === E1; max(0.03 + (E1.broken ? 0.35 * wob(20) : 0), (fly ? 0.06 : 0.035) + clamp((sp - 60) / 60, 0, 0.12) * wob(40)); const low = fly && E1.tilt > 0.6 && E1.alt < 32 ? 1 - E1.alt / 32 : 0; if (low > 0) max(low * 0.35 * wob(26), low * 0.25); // (skimming the sea)
    }
    const drop = E && E.drops.find((d) => d.b === v); if (drop) { max(drop.open ? 0.06 + Math.abs(drop.turn || 0) * 0.2 : 0.3, drop.open ? 0.16 * wob(12) + 0.06 : 0.6 * wob(30)); return [S, W]; }
    if (v || c.vehicle) return [S, W];
    // falling: the wind pulls at you harder the faster you go. Under the parachute: gusts, and the lines when you turn
    if (M.sky) { const k = clamp(Math.hypot(c.vx, c.vy, c.vz) / 52, 0, 1); max(k * k * 0.35 * wob(18), k * 0.55 * (0.5 + 0.5 * wob(33))); return [S, W]; }
    if (M.open) { const O = M.open, tu = Math.abs(O.turn || 0), br = G.input.move.y < -0.3 ? 1 : 0; max(tu * 0.16 + br * 0.14 * wob(9), 0.05 + 0.14 * Math.pow(wob(3.1), 3) + tu * 0.22 + (M.h < 8 ? 0.14 : 0)); return [S, W]; }
    if (M.v) { // hands on a wall, a leg over it
      const kind = M.v.kind; if (this.on !== M.v) { this.on = M.v; pad.shake(kind === 'over' ? 0.4 : 0.6, 0.45, 0.09); this.pull = 0; } this.pull += rt; if (kind === 'scale' ? this.pull > 0.24 : kind === 'haul' && this.pull > 0.3) { this.pull = kind === 'scale' ? 0 : -9; pad.shake(0.45, 0.35, 0.08); } this.air = true; return [S, W];
    }
    this.on = null; if (M.roll > 0) max(0.4 * wob(22), 0.2);
    // off the ground and back on it
    const up = c.grounded || c.swimming || !!c.deck; if (!up) { if (this.wasUp && c.vy > 2) pad.shake(0.55, 0.4, 0.1); this.vy = Math.min(this.vy, c.vy); } else if (!this.wasUp) { const k = clamp(-this.vy / 13, this.air ? 0.4 : 0.3, 1); pad.shake(k, k * 0.55, 0.09 + k * 0.1); this.vy = 0; this.air = false; this.step = Math.floor((c.pose.phase || 0) / PI); } this.wasUp = up;
    // every step: the lightest tap there is, a little more when you run, next to nothing when you sneak
    if (this.pad.set.padSteps !== false && up && !c.swimming) { const n = Math.floor((c.pose.phase || 0) / PI), sp = Math.hypot(c.vx || 0, c.vz || 0); if (n !== this.step && sp > 0.6) { const k = c.sneaking ? 0.4 : sp > 5.5 ? 1.5 : 1; pad.shake(0.07 * k * (n & 1 ? 1.25 : 1), 0.15 * k, 0.035); } this.step = n; }
    return [S, W];
  }
  // the float nods now and then, the bite knocks twice, and then the fish is in your hands: calm while it's in the
  // green, a real fight when it isn't, with a tick for every turn of the reel
  fishing(F, rt, max, wob) {
    const pad = this.pad; if (F.stage !== this.stage) { this.stage = F.stage; if (F.stage === 'bite') { pad.shake(0.9, 0.7, 0.12); pad.shake(1, 0.8, 0.14, 0.2); pad.shake(0.6, 0.6, 0.3, 0.42); } else if (F.stage === 'fight') pad.shake(0.8, 0.4, 0.25); else this.nib = 1.5; }
    if (F.stage === 'wait') { if ((this.nib -= rt) < 0) { this.nib = 1.4 + Math.random() * 2.6; if (F.t > 0.8 && F.t < F.bite - 0.7) pad.shake(0, 0.22, 0.05); } if (F.plop && !this.plop) pad.shake(0.15, 0.3, 0.06); this.plop = F.plop; return; }
    if (F.stage !== 'fight') return; const inn = F.f > F.z && F.f < F.z + F.zw, wild = clamp(F.wild || 0.5, 0.3, 1.3), v = Math.abs(F.fv || 0); max(inn ? 0.05 + v * 0.12 : 0.25 + 0.4 * wild * wob(14), inn ? 0.06 : 0.2 * wob(30)); if (F.hold && (this.reel += rt) > (inn ? 0.075 : 0.13)) { this.reel = 0; pad.shake(0, inn ? 0.32 : 0.2, 0.025); }
    if (F.ft !== this.dart) { this.dart = F.ft; pad.shake(0.35 * wild + 0.15, 0.25, 0.09); }
  }
  // under water: something valuable close by beats like a pulse, quicker the nearer you are. Digging shakes, a find rings,
  // and when the air runs low your chest does the talking
  diving(D, rt, max) {
    const pad = this.pad, c = G.player.char; max(0, D.fast ? 0.06 : 0); let best = 24; for (const it of D.items || []) if (!it.got) best = Math.min(best, Math.hypot(X0 + it.x - c.x, it.y - c.y, Z0 + it.z - c.z) / (it.big ? 1.4 : 1)); if (best < 11 && !D.busy) { const k = 1 - best / 11; this.beat -= rt; if (this.beat <= 0) { this.beat = 1.25 - k; pad.shake(0.06 + k * 0.22, 0.15 + k * 0.3, 0.06); } } else this.beat = 0.2;
    if (D.busy) max(0.3 + 0.2 * Math.sin(this.t * 19), 0.35 + 0.2 * Math.sin(this.t * 31)); if (D.got !== this.got) { if (D.got > (this.got || 0)) { pad.shake(0.8, 0.5, 0.12); pad.shake(0.2, 0.9, 0.3, 0.14); pad.flash = [[255, 200, 40], 0.8]; } this.got = D.got; }
    if (D.jabT > 0.5) pad.shake(0.5, 0.5, 0.08); if (D.hurtT > 0.6) pad.shake(1, 0.8, 0.25);
    const full = D.max || (this.full = Math.max(this.full || 0, D.air)), low = D.air / full; if (low < 0.25 && !D.ending) { const p = low <= 0 ? 0.5 : 0.75 + low * 1.6, q = this.t % p; if (q < 0.07) max(0.55, 0.1); else if (q > 0.16 && q < 0.22) max(0.35, 0.05); } if (D.air > this.lastAir) this.full = D.air; this.lastAir = D.air;
  }
  // the triggers when it isn't a gun: the reel gets heavier the harder it fights, the turret hammers, the brakes of a
  // parachute, and a knife through water
  triggers() {
    const F = G.sea && G.sea.fish, D = G.sea && G.sea.dive, M = G.moves, E = G.emperor, I = G.input;
    if (F) { if (F.stage === 'bite') return { r: FX.buzz(0, 6, 14), l: OFF }; if (F.stage !== 'fight') return { r: FX.pedal(0.5, 1.5), l: OFF }; const inn = F.f > F.z && F.f < F.z + F.zw, w = clamp(F.wild || 0.5, 0.3, 1.3); return { r: inn ? FX.pedal(1, 2.2 + w * 2) : FX.pedal(2 + w * 2.5, 4 + w * 3.4), l: OFF }; }
    if (D) return { r: FX.gun(2, 5, 3), l: OFF }; if (E && E.gun >= 0) return { r: I.fireHeld ? FX.buzz(2, 7, 11) : FX.gun(2, 4, 4), l: FX.pedal(0.8, 2) };
    if (M && M.open) return { r: FX.pedal(1, 3.5), l: FX.pedal(1, 3.5) }; return null;
  }
}
