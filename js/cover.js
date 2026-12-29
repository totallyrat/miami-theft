// Cover. A low wall, a crate, a parked car, the corner of a building: get your back against it and whoever shoots from
// the other side can't hit you. Aim and you come up over it (or lean round the end of it if it's too tall to look over),
// let go and you're down again. Move along it with the stick, walk away from it to leave, jump to go over it.
// Getting there is one move, whatever you were doing: standing, crouched, walking or flat out. You keep the speed you had,
// brake, turn your back to it and sink down behind it (and at a run you slide the last bit). Press it in the air or in the
// middle of a roll and it happens as soon as you're on your feet.
//  * Z on a keyboard, circle on a controller, or tap the thing itself (worldtap.js)
//  * it only offers itself when you could use it: a gun in your hand, or somebody after you
import { G, bus, clamp, smooth, angDiff, dist } from './game.js';

const REACH = 2.6, OFF = 0.47, LOW = 1.42, MIN = 0.7; // how far you reach for it · from the face to the middle of you · you look over this · any lower is no use
const TRY = [0, 0.35, -0.35, 0.7, -0.7, 1.15, -1.15, 1.7, -1.7], _out = {};
const topOf = (k) => (k.vt !== undefined ? k.vt : k.h);
const ease = (a, b, t) => { const k = clamp((t - a) / (b - a || 1e-3), 0, 1); return k * k * k * (k * (6 * k - 15) + 10); };

export class Cover {
  constructor() {
    this.at = null; this.near = null; this.peek = 0; this.s = 0; this.side = 0; this.awayT = 0; this.t = 0; this.K = []; this.hurtT = -99; this.lesson = false;
    this.en = null; this.ask = 0; this.airT = 0; this.was = false; // on the way in · you asked for it (a moment ago) · off the ground for so long · crouched before
    const out = () => this.leave(); bus.on('playerWasted', out); bus.on('playerBusted', out); bus.on('sceneStart', out);
    bus.on('hitChar', (c) => { if (G.player && c === G.player.char) this.hurtT = G.t; });
  }
  get on() { return !!this.at; }
  // down behind it, or leaning out?
  get hidden() { return !!this.at && this.peek < 0.45 && (!this.en || this.en.t > this.en.T - 0.12); }
  // worth offering right now
  wanted() { const P = G.player; return this.lesson || P.isGun() || G.police.stars > 0 || G.t - this.hurtT < 8; }
  free(air) { const P = G.player, c = P.char; return P.state === 'alive' && c.pose.state === 'stand' && !P.limited && !c.vehicle && !c.deck && !c.swimming && (air || c.grounded) && !P.trans && !P.activity && !P.cinematic && !(G.moves && (G.moves.busy || G.moves.roll)) && !(G.choke && G.choke.s) && G.emperor.gun < 0; }

  // ------------------------------------------------------------ what there is
  // the best face to hide behind near here. dx, dz: the way you're looking (what's in front of you comes first)
  // ahead: you're moving that way, so it's got to be in front of you. Only what you can really get to, with room for you
  find(x, y, z, dx, dz, reach = REACH, ahead = false) {
    const L = []; const K = this.K; K.length = 0; G.city.around(x, z, reach, K);
    const take = (o, d) => { const px = o.px - x, pz = o.pz - z, l = Math.hypot(px, pz) || 1, front = (px * dx + pz * dz) / l; if (ahead && d > 1.4 && front < 0.3) return; o.d = d; o.score = d + (o.nx * dx + o.nz * dz) * 0.7 - (ahead ? front * 1.6 : 0); L.push(o); };
    for (const k of K) {
      const top = topOf(k); if (top < y + MIN || k.y0 > y + 0.4 || k.climb || k.on === false) continue;
      const px = clamp(x, k.x0, k.x1), pz = clamp(z, k.z0, k.z1), ex = x - px, ez = z - pz, d = Math.hypot(ex, ez); if (d < 1e-4 || d > reach) continue;
      const ax = Math.abs(ex) >= Math.abs(ez), half = (ax ? k.z1 - k.z0 : k.x1 - k.x0) / 2; if (half < 0.34) continue;
      const nx = ax ? Math.sign(ex) : 0, nz = ax ? 0 : Math.sign(ez);
      take({ k, cx: ax ? (nx > 0 ? k.x1 : k.x0) : (k.x0 + k.x1) / 2, cz: ax ? (k.z0 + k.z1) / 2 : nz > 0 ? k.z1 : k.z0, nx, nz, half, top, px, pz }, d);
    }
    for (const v of G.vehicles.list) {
      if (v.destroyed || v.removed || v.carried || Math.abs(v.x - x) > 7 || Math.abs(v.z - z) > 7 || !(v.kind === 'car') || Math.hypot(v.vx, v.vz) > 0.6 || Math.abs(v.y - y) > 1) continue;
      const o = this.ofCar(v, x, z); if (o && o.d <= reach) { o.px = o.cx; o.pz = o.cz; take(o, o.d + 0.25); }
    }
    L.sort((a, b) => a.score - b.score); for (let i = 0; i < L.length && i < 6; i++) if (this.fits(L[i], x, y, z)) return L[i];
    return null;
  }
  ofCar(v, x, z, face) {
    const c = Math.cos(v.yaw), s = Math.sin(v.yaw), rx = x - v.x, rz = z - v.z, lx = rx * c - rz * s, lz = rx * s + rz * c, W = v.def.wid / 2, L = v.def.len / 2, ex = Math.abs(lx) - W, ez = Math.abs(lz) - L;
    const f = face !== undefined ? face : ex >= ez ? (lx > 0 ? 0 : 1) : lz > 0 ? 2 : 3, n = f === 0 ? [1, 0] : f === 1 ? [-1, 0] : f === 2 ? [0, 1] : [0, -1], h = f < 2 ? W : L;
    const w = (a, b) => [a * c + b * s, -a * s + b * c], N = w(n[0], n[1]), C = w(n[0] * h, n[1] * h);
    return { v, f, cx: v.x + C[0], cz: v.z + C[1], nx: N[0], nz: N[1], half: f < 2 ? L : W, top: v.y + (v.def.len > 6 ? 2.6 : 1.3), d: Math.hypot(Math.max(0, ex), Math.max(0, ez)) };
  }

  // is there a place along it where you can stand, and nothing in between? The nearest one to where you're heading
  fits(o, x, y, z) {
    const c = G.player.char, E = this.end(o), tx = o.nz, tz = -o.nx, s0 = clamp((x + c.vx * 0.16 - o.cx) * tx + (z + c.vz * 0.16 - o.cz) * tz, -E, E);
    for (const q of TRY) {
      const s = s0 + q; if (Math.abs(s) > E + 1e-3) continue; const gx = o.cx + tx * s + o.nx * OFF, gz = o.cz + tz * s + o.nz * OFF, dx = gx - x, dz = gz - z, l = Math.hypot(dx, dz);
      G.city.collideCircle(gx, gz, 0.3, y, _out); if (Math.hypot(_out.x - gx, _out.z - gz) > 0.06) continue;
      if (l > 0.25 && (G.city.raycast(x, y + 0.45, z, dx / l, 0, dz / l, l) < l - 0.05)) continue; o.s0 = s; return true;
    }
    return false;
  }
  // the one you mean: running, what you're running at (from further off, too), else what you're looking at
  // far: you asked for it, so a few steps further is fine
  seek(far) {
    const P = G.player, c = P.char, sp = Math.hypot(c.vx, c.vz), y = P.camYaw; let o = null; if (sp > 2.2) o = this.find(c.x, c.y, c.z, c.vx / sp, c.vz / sp, REACH + Math.min(2.9, sp * 0.36), true);
    return o || this.find(c.x, c.y, c.z, Math.sin(y), Math.cos(y)) || (far ? this.find(c.x, c.y, c.z, Math.sin(y), Math.cos(y), 5, true) : null);
  }

  // ------------------------------------------------------------ into it and out again
  // a tap or a key: now, or as soon as you can
  go(o) { if (this.at) return true; if (this.free() && (this.take(o || this.seek(true)))) return true; this.ask = 0.75; return false; }
  // t runs along the face (to the right of somebody with their back to it), s: how far along you are
  take(o) {
    const c = G.player.char; if (!o || !this.free() || !this.fits(o, c.x, c.y, c.z)) return false;
    this.at = o; o.tx = o.nz; o.tz = -o.nx; this.s = o.s0; this.ask = this.airT = 0; this.was = c.sneaking;
    this.peek = 0; this.side = 0; this.awayT = 0; this.t = 0; this.low = o.top - c.y < LOW; this.near = null; this.fresh = true; this.plan(o); bus.emit('cover', o);
    const d = G.save.data; d.coverN = (d.coverN || 0) + 1; if (d.coverN === 1) G.save.dirty(); return true;
  }
  // up and away. You stay down if you were down before (keep), and every pose flows on into the next
  leave(keep) { if (!this.at) return; this.at = this.en = null; this.peek = 0; const c = G.player.char, S = c.pose; c.sneaking = !!keep && this.was; if (S.state === 'stand' && !c.vehicle) { S.soft = Math.max(S.soft || 0, 15); G.moves.softT = 0.3; } }
  // the way in: a curve that starts out the way you're already going, at the speed you're going, and stops against it.
  // tab: how far along you are every 60th of a second
  plan(o) {
    const c = G.player.char, S = c.pose, gx = o.cx + o.tx * this.s + o.nx * OFF, gz = o.cz + o.tz * this.s + o.nz * OFF, v0 = Math.min(8, Math.hypot(c.vx, c.vz)), d = Math.hypot(gx - c.x, gz - c.z), q = Math.min(0.17, d * 0.4 / (v0 || 1)), mx = c.x + c.vx * q, mz = c.z + c.vz * q;
    const D = Math.max(0.02, (d + Math.hypot(mx - c.x, mz - c.z) + Math.hypot(gx - mx, gz - mz)) / 2), slow = (S.sneak || 0) > 0.5 && d < 2.2, V = Math.max(v0, slow ? 2.7 : 3.7), slide = this.low && v0 > 5 && D > 1.9, B = slide ? 2 : clamp(V * 0.2, 0.3, 1.3), a = V * V / (2 * B), tab = [0];
    let r = D, v = Math.max(v0, 0.6); while (r > 0.004 && tab.length < 170) { v = Math.max(0.3, Math.min(v + 24 / 60, V, Math.sqrt(2 * a * r))); r = Math.max(0, r - v / 60); tab.push(D - r); } tab[tab.length - 1] = D;
    const T0 = (tab.length - 1) / 60, T = Math.max(T0, 0.4); this.en = { t: 0, T, rate: T0 / T * 60, tab, D, x: c.x, z: c.z, mx, mz, v0, slide, s0: S.sneak || 0, w0: S.wall || 0, ya: null, dy: 0, hit: false }; S.soft = Math.max(S.soft || 0, 20); G.moves.softT = 0;
  }
  way(t, gx, gz) { const E = this.en, i = Math.min(E.tab.length - 1, t * E.rate), n = Math.floor(i), a = E.tab[n], b = E.tab[Math.min(n + 1, E.tab.length - 1)], u = (a + (b - a) * (i - n)) / E.D, w = 1 - u; return [w * w * E.x + 2 * w * u * E.mx + u * u * gx, w * w * E.z + 2 * w * u * E.mz + u * u * gz]; }
  // one step of the way in. The turn, the crouch and the slide are all timed from the moment you get there (T)
  enter(dt, wantAim) {
    const E = this.en, c = G.player.char, S = c.pose, o = this.at, T = E.T, gx = o.cx + o.tx * this.s + o.nx * OFF, gz = o.cz + o.tz * this.s + o.nz * OFF; E.t += dt; const t = E.t, aim = wantAim && G.player.isGun();
    const [px, pz] = this.way(t, gx, gz), ex = px - c.x, ez = pz - c.z, l = Math.hypot(ex, ez), v = Math.min(l / Math.max(dt, 0.001), 9.5), x0 = c.x, z0 = c.z; c.physics(dt, l > 1e-4 ? ex / l * v : 0, l > 1e-4 ? ez / l * v : 0, 60);
    const dg = Math.hypot(gx - c.x, gz - c.z); if (t > T && dg > 0.04) { const k = 1 - Math.exp(-12 * dt); c.x += (gx - c.x) * k; c.z += (gz - c.z) * k; } // caught on something: you still get there
    if (!aim) {
      const W = E.slide ? 0.52 : 0.44, vx = (c.x - x0) / Math.max(dt, 0.001), vz = (c.z - z0) / Math.max(dt, 0.001);
      if (t < T - W) { if (Math.hypot(vx, vz) > 1) c.yaw += clamp(angDiff(Math.atan2(vx, vz), c.yaw) * (1 - Math.exp(-13 * dt)), -9 * dt, 9 * dt); }
      else { if (E.ya === null) { E.ya = c.yaw; E.dy = angDiff(Math.atan2(o.nx, o.nz), c.yaw); bus.emit('sound', 'cloth', c.x, c.z); } const k = clamp((t - T + W) / (W + 0.05), 0, 1); c.yaw = E.ya + E.dy * k * k * (3 - 2 * k); }
    } else E.ya = null;
    this.peek = smooth(this.peek, aim && this.low && t > T - 0.1 ? 1 : 0, 11, dt); const dn = 1 - this.peek, low = this.low ? 1 : 0, in1 = ease(T - 0.24, T + 0.16, t) + Math.sin(clamp((t - T) / 0.26, 0, 1) * Math.PI) * 0.07;
    S.sneak = low ? (E.s0 + (1 - E.s0) * ease(T - 0.46, T - 0.04, t)) * dn : E.s0 * (1 - ease(0, Math.min(0.4, T), t)); S.cov = low * in1 * dn; S.wall = Math.max(low ? 0 : aim ? 0 : in1, E.w0 * (1 - ease(0, 0.2, t))); S.slide = smooth(S.slide || 0, E.slide && !aim && t > T - 0.56 && t < T - 0.04 ? 1 : 0, 17, dt);
    c.sneaking = !!low && S.sneak > 0.5; if (!E.hit && t >= T - 0.03) { E.hit = true; bus.emit('sound', E.v0 > 3.4 ? 'land' : 'cloth', c.x, c.z); }
    if (t > T + 0.27) { this.en = null; G.moves.softT = 0.25; }
  }
  end(o) { return Math.max(0, o.half - 0.3); }
  // still there?
  holds(o) {
    if (o.v) { const v = o.v; if (v.destroyed || v.removed || v.carried || Math.hypot(v.vx, v.vz) > 1.2) return false; const n = this.ofCar(v, 0, 0, o.f); o.cx = n.cx; o.cz = n.cz; o.nx = n.nx; o.nz = n.nz; o.tx = o.nz; o.tz = -o.nx; return true; }
    return o.k.on !== false;
  }
  // which way the cover is from you: jumping goes over it
  get inYaw() { return Math.atan2(-this.at.nx, -this.at.nz); }

  // ------------------------------------------------------------ every step on foot (player.js), instead of walking. wx, wz: where you push
  move(dt, input, wx, wz, mag, wantAim) {
    if (!this.at) { if (!(input.pressed.cover || this.ask > 0) || !this.free() || !this.take(this.seek(true))) return false; input.pressed.cover = input.pressed.lookBack = false; }
    if (this.fresh) { this.fresh = false; this.kept = mag > 0.1; } // still pushing the way you were running: that doesn't count as leaving until you've let go once
    const P = G.player, c = P.char, o = this.at, S = c.pose; this.t += dt;
    this.airT = c.grounded ? 0 : this.airT + dt;
    if (!this.holds(o) || !this.free(true) || this.airT > 0.4 || this.t > 0.2 && (input.pressed.cover || input.pressed.lookBack)) { input.pressed.cover = input.pressed.lookBack = false; this.leave(true); return false; }
    const away = (wx * o.nx + wz * o.nz) * mag, along = (wx * o.tx + wz * o.tz) * mag; if (away < 0.4 && !(this.en && mag > 0.1)) this.kept = false; this.awayT = away > 0.55 && !this.kept ? this.awayT + dt : 0;
    if (this.awayT > (this.en ? 0.25 : input.held.sprint ? 0.06 : 0.2)) { this.leave(!input.held.sprint); return false; }
    if (this.en) { this.enter(dt, wantAim); return true; }
    // aiming: over the top, or round the nearest end. In the middle of a long wall there's nothing to lean round: you step off it
    const E = this.end(o), aim = wantAim && P.isGun(); if (!aim && Math.abs(along) > 0.3) this.side = Math.sign(along);
    let to = 0, want = clamp(this.s + along * 2.3 * dt, -E, E);
    if (aim) { if (this.low) to = 1; else { const q = E - Math.abs(this.s) < 1.5 ? Math.sign(this.s) || this.side || 1 : 0; if (!q) { this.leave(); return false; } to = 1; this.lean = q; } }
    this.peek = smooth(this.peek, to, to ? 11 : 9, dt); this.s = want;
    const out = this.low ? 0 : this.peek * (this.lean || 0) * (o.half + 0.4 - Math.abs(this.s)), a = this.s + out, off = OFF + (this.low ? 0 : 0.05);
    const gx = o.cx + o.tx * a + o.nx * off, gz = o.cz + o.tz * a + o.nz * off, ex = gx - c.x, ez = gz - c.z, l = Math.hypot(ex, ez), v = Math.min(l / Math.max(dt, 0.001), 4.2);
    c.physics(dt, l > 0.004 ? ex / l * v : 0, l > 0.004 ? ez / l * v : 0, 40);
    if (dist(c.x, c.z, gx, gz) > 1.6) { this.leave(); return false; } // something's in the way
    const tall = this.low ? 1 - this.peek : 0; S.sneak = smooth(S.sneak || 0, tall, 12, dt); c.sneaking = this.low && this.peek < 0.5; // (crouched for everybody else too)
    let down = 0;
    if (!aim) { // your back to it; creeping along you look where you're going
      const go = Math.abs(along) > 0.3 && E > 0.05 && Math.abs(want) < E - 0.01, y = go ? Math.atan2(o.tx * Math.sign(along), o.tz * Math.sign(along)) : Math.atan2(o.nx, o.nz); c.yaw += angDiff(y, c.yaw) * Math.min(1, dt * 11);
      down = go ? 0 : 1;
    }
    S.slide = smooth(S.slide || 0, 0, 14, dt); S.wall = smooth(S.wall || 0, this.low ? 0 : down * (1 - this.peek), 11, dt);
    S.cov = smooth(S.cov || 0, this.low ? down * (1 - this.peek) : 0, 11, dt);
    return true;
  }

  // ------------------------------------------------------------ what it's for: does this shot stop at the cover?
  saves(from, kind) {
    if (!this.hidden || !from || kind === 'explosion' || kind === 'fist' || kind === 'knife' || kind === 'bat' || from.x === undefined) return false;
    const c = G.player.char, o = this.at, dx = from.x - c.x, dz = from.z - c.z, d = Math.hypot(dx, dz); if (d < 1.6 || (dx * o.nx + dz * o.nz) / d > -0.12) return false;
    if (G.t - (this.hitAt || 0) > 0.09) { this.hitAt = G.t; const x = c.x - o.nx * OFF + (Math.random() - 0.5) * 0.9 * Math.abs(o.tx), z = c.z - o.nz * OFF + (Math.random() - 0.5) * 0.9 * Math.abs(o.tz); G.weapons.sparks(x, Math.min(o.top, c.y + 1.1), z, 5); bus.emit('impact', o.v ? 'metal' : 'stone', x, o.top, z); }
    this.hurtT = G.t; return true;
  }

  // ------------------------------------------------------------ what's on offer
  update(dt) {
    const P = G.player, c = P.char, S = c.pose, I = G.input; if (this.at) { this.near = null; if (c.vehicle || P.state !== 'alive') this.leave(); return; }
    for (const k of ['cov', 'wall', 'slide']) if (S[k]) S[k] = S[k] < 0.004 ? 0 : smooth(S[k], 0, 12, dt); if (P.trans && S.sneak) S.sneak = smooth(S.sneak, 0, 10, dt);
    if (I.pressed.cover) this.ask = 0.75; else if (this.ask > 0) this.ask -= dt; // (in the air, rolling, just out of reach: a moment later will do)
    if ((this.tick = (this.tick || 0) - dt) > 0) return; this.tick = 0.12;
    this.near = this.wanted() && this.free() ? this.seek() : null;
  }
  // where you'd press: the middle of what you can reach of it, near the top
  spot(o) { const c = G.player.char, tx = o.nz, tz = -o.nx, s = clamp((c.x - o.cx) * tx + (c.z - o.cz) * tz, -this.end(o), this.end(o)); return { x: o.cx + tx * s + o.nx * 0.03, y: Math.min(o.top - 0.22, c.y + 1.15), z: o.cz + tz * s + o.nz * 0.03 }; }
}
