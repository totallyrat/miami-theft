// Weapons, hit detection, projectiles, explosions and a pooled GPU particle system.
import * as THREE from './three.js';
import { G, clamp, rand, bus } from './game.js';
import { U } from './render.js';
import { zoneOf } from './hurt.js';

export const WEAPONS = {
  fist: { id: 'fist', name: 'Fists', icon: '👊', dmg: 14, rate: 2.4, range: 1.8, melee: true },
  pistol: { id: 'pistol', name: 'Pistol', icon: '🔫', dmg: 27, rate: 4, range: 90, mag: 12, spread: 0.012, price: 600, ammo: 36, ammoPrice: 60, reload: 1.1 },
  smg: { id: 'smg', name: 'Micro SMG', icon: '🔫', dmg: 15, rate: 11, range: 60, mag: 30, spread: 0.04, auto: true, price: 2200, ammo: 90, ammoPrice: 120, reload: 1.4, twoHand: false },
  shotgun: { id: 'shotgun', name: 'Pump Shotgun', icon: '💥', dmg: 13, pellets: 8, rate: 1.15, range: 32, mag: 6, spread: 0.075, price: 1800, ammo: 24, ammoPrice: 90, reload: 2.0, twoHand: true },
  rifle: { id: 'rifle', name: 'Assault Rifle', icon: '🪖', dmg: 31, rate: 8, range: 130, mag: 30, spread: 0.02, auto: true, price: 5000, ammo: 90, ammoPrice: 200, reload: 1.8, twoHand: true },
  rpg: { id: 'rpg', name: 'Rocket Launcher', icon: '🚀', dmg: 260, rate: 0.6, range: 170, mag: 1, rocket: true, price: 15000, ammo: 3, ammoPrice: 1500, reload: 2.2, twoHand: true },
  turret: { id: 'turret', name: 'Turret', icon: '', dmg: 55, rate: 10, range: 420, mag: 1e9, spread: 0.007, auto: true, mounted: true, snd: 'rifle' }, // the Sky Emperor's (emperor.js)
};

const MAXP = 700;
export class Weapons {
  constructor(scene) {
    this.scene = scene;
    this.projectiles = [];
    this.shake = 0;
    this.targets = []; // shootable things that aren't people or cars: { x, y, z, r, on, hit(dmg, shooter, kind) }
    // ---------------------------------------------------------- particles (one Points draw for all)
    const geo = new THREE.BufferGeometry();
    this.pPos = new Float32Array(MAXP * 3);
    this.pCol = new Float32Array(MAXP * 4);
    this.pSize = new Float32Array(MAXP);
    geo.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('pcol', new THREE.BufferAttribute(this.pCol, 4).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('psize', new THREE.BufferAttribute(this.pSize, 1).setUsage(THREE.DynamicDrawUsage));
    this.pts = new THREE.Points(geo, new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 300 }, uFogNear: U.uFogNear, uFogFar: U.uFogFar },
      vertexShader: `attribute vec4 pcol; attribute float psize; uniform float uScale; uniform float uFogNear; uniform float uFogFar; varying vec4 vC; varying vec2 vS;
        void main(){ float size = floor(psize) * 0.001; vS = vec2(fract(psize) * 97.0, smoothstep(0.22, 0.6, size)); vec4 mv = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(size * uScale / max(-mv.z, 0.5), 1.0, 256.0); vC = pcol; vC.a *= 1.0 - smoothstep(uFogNear, uFogFar, -mv.z); }`,
      // (small ones are dots; anything bigger is smoke or dust: torn at the edges, thicker here and thinner there)
      fragmentShader: `varying vec4 vC; varying vec2 vS; float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
        float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y); }
        void main() { vec2 d = gl_PointCoord - 0.5; float r = dot(d, d); if (r > 0.25) discard; float a = 1.0 - r * 3.2;
          if (vS.y > 0.0) { float w = n2(d * 4.5 + vS.x) * 0.62 + n2(d * 10.0 + vS.x * 1.7) * 0.38; a = mix(a, (1.0 - smoothstep(0.0, 0.21, r + (0.5 - w) * 0.22)) * (0.4 + 0.9 * w), vS.y); }
          gl_FragColor = vec4(vC.rgb, vC.a * clamp(a, 0.0, 1.0)); }`,
      transparent: true, depthWrite: false,
    }));
    this.pts.frustumCulled = false;
    this.pts.renderOrder = 5;
    scene.add(this.pts);
    this.parts = [];
    for (let i = 0; i < MAXP; i++) this.parts.push({ life: 0 });
    this.pi = 0;
    // ---------------------------------------------------------- tracers
    const tg = new THREE.BufferGeometry();
    this.tPos = new Float32Array(64 * 6);
    this.tCol = new Float32Array(64 * 6);
    tg.setAttribute('position', new THREE.BufferAttribute(this.tPos, 3).setUsage(THREE.DynamicDrawUsage));
    tg.setAttribute('color', new THREE.BufferAttribute(this.tCol, 3).setUsage(THREE.DynamicDrawUsage));
    this.tracerMesh = new THREE.LineSegments(tg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.tracerMesh.frustumCulled = false;
    this.tracerMesh.renderOrder = 6;
    scene.add(this.tracerMesh);
    this.tracers = [];
    for (let i = 0; i < 64; i++) this.tracers.push({ life: 0, a: [0, 0, 0], b: [0, 0, 0] });
    this.ti = 0;
  }

  // ------------------------------------------------------------ particles
  emit(x, y, z, vx, vy, vz, life, size, r, g, b, a, grav = 0, grow = 0) {
    const p = this.parts[this.pi];
    this.pi = (this.pi + 1) % MAXP;
    p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.life = life; p.max = life; p.size = size;
    p.r = r; p.g = g; p.b = b; p.a = a; p.grav = grav; p.grow = grow;
  }
  smoke(x, y, z, size = 1, black = false) {
    const c = black ? 0.12 : 0.55;
    this.emit(x + rand(-0.3, 0.3), y, z + rand(-0.3, 0.3), rand(-0.4, 0.4), rand(1.2, 2.4), rand(-0.4, 0.4), rand(1.4, 2.4), size, c, c, c * 1.05, 0.55, -0.2, 1.4);
  }
  sparks(x, y, z, n = 6, col = [1, 0.8, 0.3]) {
    for (let i = 0; i < n; i++) this.emit(x, y, z, rand(-4, 4), rand(1, 5), rand(-4, 4), rand(0.2, 0.45), 0.12, col[0], col[1], col[2], 1, 14);
  }
  fistPuff(x, y, z) { for (let i = 0; i < 5; i++) this.emit(x, y, z, rand(-1.6, 1.6), rand(-0.4, 1.5), rand(-1.6, 1.6), 0.2, 0.05, 0.95, 0.93, 0.9, 0.42, 3, 0.35); }
  hitPuff(x, y, z) { for (let i = 0; i < 3; i++) this.emit(x, y, z, rand(-0.9, 0.9), rand(0.2, 1.2), rand(-0.9, 0.9), 0.32, 0.2, 0.92, 0.9, 0.86, 0.5, 1.5, 1.2); }
  dust(x, y, z) { for (let i = 0; i < 3; i++) this.emit(x, y, z, rand(-1, 1), rand(0.5, 1.5), rand(-1, 1), 0.6, 0.35, 0.7, 0.66, 0.58, 0.5, 2, 1); }
  muzzle(x, y, z) { this.emit(x, y, z, 0, 0, 0, 0.06, 0.55, 1, 0.85, 0.4, 1); this.emit(x, y, z, 0, 0.3, 0, 0.12, 0.3, 1, 0.6, 0.2, 0.8); }
  puff(x, y, z) { for (let i = 0; i < 2; i++) this.emit(x, y, z, rand(-0.3, 0.3), rand(0.2, 0.7), rand(-0.3, 0.3), 0.35, 0.09, 0.8, 0.8, 0.82, 0.3, -0.3, 0.5); } // (a suppressor: a wisp of smoke, no flash)
  cash(x, y, z) { for (let i = 0; i < 8; i++) this.emit(x, y, z, rand(-2, 2), rand(2, 5), rand(-2, 2), 0.9, 0.2, 0.3, 0.95, 0.4, 1, 9); }
  fireball(x, y, z, s = 1) {
    for (let i = 0; i < 26 * s; i++) this.emit(x + rand(-1, 1) * s, y + rand(0, 1) * s, z + rand(-1, 1) * s, rand(-6, 6) * s, rand(1, 8) * s, rand(-6, 6) * s, rand(0.4, 0.9), rand(1.2, 2.4) * s, 1, rand(0.35, 0.7), 0.1, 1, -2, 2);
    for (let i = 0; i < 14 * s; i++) this.smoke(x + rand(-2, 2) * s, y + rand(0, 2), z + rand(-2, 2) * s, 2.2 * s, true);
    this.sparks(x, y + 0.5, z, 16);
  }

  // ------------------------------------------------------------ shooting
  // shooter: Character (or {x,y,z}); returns hit info. opts.gun: yours, with what you've fitted to it (attachkit.js)
  fire(shooter, wid, ox, oy, oz, dx, dy, dz, opts = {}) {
    const w = opts.gun || WEAPONS[wid], quiet = !!opts.gun && !!w.quiet;
    const team = opts.team || 'none';
    if (w.rocket) {
      this.projectiles.push({ x: ox + dx, y: oy + dy, z: oz + dz, vx: dx * 55, vy: dy * 55, vz: dz * 55, life: opts.lock ? 7 : 4, shooter, dmg: w.dmg, team, radius: 7, lock: opts.lock || null });
      if (G.net && G.net.isAuthority && shooter && !shooter.isPlayer && !shooter.remote) G.net.send({ t: 'nshot', w: wid, o: [ox, oy, oz], d: [dx, dy, dz] });
      this.muzzle(ox, oy, oz);
      bus.emit('sound', 'rocket', ox, oz);
      return null;
    }
    const pellets = w.pellets || 1;
    let last = null;
    for (let p = 0; p < pellets; p++) {
      const sp = (w.spread || 0) * (opts.spreadMul || 1);
      let ddx = dx + rand(-sp, sp), ddy = dy + rand(-sp, sp) * 0.7, ddz = dz + rand(-sp, sp);
      const l = Math.hypot(ddx, ddy, ddz); ddx /= l; ddy /= l; ddz /= l;
      const hit = this.trace(ox, oy, oz, ddx, ddy, ddz, w.range, shooter);
      const ex = ox + ddx * hit.t, ey = oy + ddy * hit.t, ez = oz + ddz * hit.t;
      if (!w.melee) this.tracer(ox, oy, oz, ex, ey, ez, opts.tracerCol);
      if (hit.char) {
        const zone = hit.glass ? (ey > hit.char.y + (hit.char.model_hipY || 0.95) + 0.62 ? 'head' : 'body') : zoneOf(hit.char, ey, hit.off);
        const dmg = w.dmg * (zone === 'head' ? 2.2 : 1) * (opts.dmgMul || 1); hit.char.zone = zone; // (hurt.js: what it does to them)
        // (hush: 2 never saw it coming and goes down at once, 1 it was quiet, but they know now. ap: straight through the vest)
        if (w.ap && hit.char.armor > 0 && !hit.char.remote) hit.char.armor = Math.max(0, hit.char.armor - dmg);
        hit.char.hush = quiet ? (opts.calm && opts.calm(hit.char) ? 2 : 1) : 0;
        bus.emit('hitChar', hit.char, dmg, shooter, wid, ddx, ddz); if (!hit.char.dead) hit.char.hush = 0;
        this.hitPuff(ex, ey, ez); if (!w.melee) bus.emit('impact', 'body', ex, ey, ez);
      } else if (hit.veh) {
        hit.veh.damage(w.dmg * (w.ap ? 2.1 : 0.8) * (opts.dmgMul || 1), shooter);
        bus.emit('hitVehicle', hit.veh, shooter);
        this.sparks(ex, ey, ez, 4); if (p < 3) bus.emit('impact', 'metal', ex, ey, ez);
      } else if (hit.target) {
        hit.target.hit(w.dmg * (opts.dmgMul || 1), shooter, wid);
        this.sparks(ex, ey, ez, 6); bus.emit('impact', 'metal', ex, ey, ez);
      } else if (hit.t < w.range) {
        this.sparks(ex, ey, ez, 3, [0.9, 0.85, 0.7]); if (p < 2 && !w.melee) bus.emit('impact', 'stone', ex, ey, ez);
      }
      last = hit;
    }
    if (!w.melee) { if (quiet) this.puff(ox, oy, oz); else this.muzzle(ox, oy, oz); bus.emit('sound', quiet ? (wid === 'rifle' || wid === 'shotgun' ? 'hush2' : 'hush') : w.snd || wid, ox, oz); }
    if (G.net && G.net.isAuthority && shooter && !shooter.isPlayer && !shooter.remote && !w.melee) G.net.send({ t: 'nshot', w: wid, o: [ox, oy, oz].map((n) => Math.round(n * 100) / 100), d: [dx, dy, dz].map((n) => Math.round(n * 1000) / 1000) });
    if (G.coop && G.coop.crew.size && shooter && shooter.mission && !w.melee && !w.rocket && !G.net.isAuthority) for (const to of G.coop.crew.keys()) G.net.send({ t: 'nshot', to, w: wid, o: [ox, oy, oz].map((n) => Math.round(n * 100) / 100), d: [dx, dy, dz].map((n) => Math.round(n * 1000) / 1000) });
    bus.emit('gunshot', shooter, ox, oz, wid, quiet);
    return last;
  }

  // nearest hit along a ray: characters, vehicles, city
  trace(ox, oy, oz, dx, dy, dz, maxD, ignore) {
    let best = { t: maxD, char: null, veh: null };
    const cityT = G.city.raycast(ox, oy, oz, dx, dy, dz, maxD);
    if (cityT < best.t) best.t = cityT;
    // ground
    if (dy < -0.001) { const tg = (0.05 - oy) / dy; if (tg > 0 && tg < best.t) best.t = tg; }
    const chars = G.allChars ? G.allChars() : [];
    // the shooter's own ride: the car they drive, or the one they're a passenger in (drive-bys)
    const iv = ignore ? ignore.vehicle || ignore.rideVeh || ignore.ship || (ignore.deck && ignore.deck.v) || (ignore.onDeck) || (ignore.isPlayer && G.ride && G.ride.vehicle()) || null : null;
    for (let i = 0; i < chars.length; i++) {
      const c = chars[i];
      if (c === ignore || c.dead || c.hidden || (iv && (c.vehicle === iv || c.rideVeh === iv))) continue;
      const cx = c.x - ox, cz = c.z - oz;
      const t = cx * dx + cz * dz;
      if (t < 0 || t > best.t + 1) continue;
      // closest approach in 2D, then check height
      const hd = Math.hypot(dx, dz) || 1e-6;
      const t2 = (cx * dx + cz * dz) / (hd * hd);
      const px = ox + dx * t2 - c.x, pz = oz + dz * t2 - c.z;
      const r = c.pose.state === 'dead' ? 0.6 : 0.42;
      if (px * px + pz * pz > r * r) continue;
      const py = oy + dy * t2;
      const lying = c.pose.state === 'ragdoll';
      if (py < c.y - 0.1 || py > c.y + (lying ? 0.7 : c.low ? 1.2 : 1.85)) continue; // (low: down behind something, squad.js)
      if (t2 < best.t) best = { t: t2, char: c, veh: null, off: Math.hypot(px, pz) };
    }
    for (const tg of this.targets) {
      if (!tg.on) continue;
      const ex = tg.x - ox, ey = tg.y - oy, ez = tg.z - oz, t = ex * dx + ey * dy + ez * dz;
      if (t < 0 || t > best.t + tg.r) continue;
      const d2 = ex * ex + ey * ey + ez * ez - t * t;
      if (d2 > tg.r * tg.r) continue;
      const th = Math.max(0, t - Math.sqrt(tg.r * tg.r - d2));
      if (th < best.t) best = { t: th, char: null, veh: null, target: tg };
    }
    const vs = G.vehicles.list;
    for (let i = 0; i < vs.length; i++) {
      const v = vs[i];
      if (iv && v === iv) continue;
      const t = rayVehicle(ox, oy, oz, dx, dy, dz, v);
      if (t < best.t) best = { t, char: null, veh: v };
    }
    if (G.net) { const r = G.net.traceRemote(ox, oy, oz, dx, dy, dz, best.t); if (r) best = r; }
    // into a car: a shot through the window can hit whoever sits behind it (players shooting; NPC gunmen keep
    // hitting the bodywork, so the cops don't suddenly get deadly at drivers)
    if (best.veh && ignore && (ignore.isPlayer || ignore.remote)) { const o = this.throughGlass(ox, oy, oz, dx, dy, dz, best, chars); if (o) best = o; }
    return best;
  }
  // the people sitting in v: the driver, a slumped corpse, passengers (players riding along, NPC guards)
  occupants(v, chars) {
    const out = [];
    for (const c of chars) if (!c.hidden && !c.isPlayer && (c.vehicle === v || c.rideVeh === v || c.rideIn === v)) out.push(c);
    const pc = G.player.char;
    if (!pc.hidden && (pc.vehicle === v || (G.ride && G.ride.vehicle() === v))) out.push(pc);
    return out;
  }
  throughGlass(ox, oy, oz, dx, dy, dz, best, chars) {
    const v = best.veh;
    if (v.kind !== 'car' || v.def.armorGlass) return null;
    let hit = null, ht = best.t + 3.5;
    for (const c of this.occupants(v, chars)) {
      if (c.dead && c !== v.corpse) continue;
      // their upper body: a capsule from the chest to the head, above the door line
      const hy = c.y + (c.model_hipY || 0.95);
      const ax = c.x, ay = hy + 0.25, az = c.z, bx = c.x, by = hy + 0.85, bz = c.z;
      // closest points between the ray and the segment
      const ux = bx - ax, uy = by - ay, uz = bz - az, wx = ox - ax, wy = oy - ay, wz = oz - az;
      const a = dx * dx + dy * dy + dz * dz, b = dx * ux + dy * uy + dz * uz, cc = ux * ux + uy * uy + uz * uz, d = dx * wx + dy * wy + dz * wz, e = ux * wx + uy * wy + uz * wz;
      const den = a * cc - b * b;
      let sc = den > 1e-6 ? (b * e - cc * d) / den : 0, tc = den > 1e-6 ? (a * e - b * d) / den : 0;
      tc = clamp(tc, 0, 1); if (den <= 1e-6) sc = -d / a;
      sc = Math.max(0, (b * tc - d) / a);
      if (sc < best.t - 0.05 || sc > ht) continue;      // (the bullet must actually reach the car first)
      const px = ox + dx * sc - (ax + ux * tc), py = oy + dy * sc - (ay + uy * tc), pz = oz + dz * sc - (az + uz * tc);
      if (px * px + py * py + pz * pz > 0.3 * 0.3) continue;
      ht = sc; hit = c;
    }
    if (!hit) return null;
    // glass bits where it went in
    const gx = ox + dx * best.t, gy = oy + dy * best.t, gz = oz + dz * best.t;
    this.sparks(gx, gy, gz, 5, [0.75, 0.9, 1]);
    bus.emit('glassHit', v, gx, gy, gz);
    return { t: ht, char: hit, veh: null, glass: v };
  }

  tracer(ax, ay, az, bx, by, bz, col) {
    const t = this.tracers[this.ti];
    this.ti = (this.ti + 1) % this.tracers.length;
    t.a[0] = ax; t.a[1] = ay; t.a[2] = az; t.b[0] = bx; t.b[1] = by; t.b[2] = bz; t.life = 0.06; t.col = col || [1, 0.85, 0.45];
  }

  explode(x, y, z, radius, dmg, source) {
    this.fireball(x, y, z, radius / 8);
    this.shake = Math.max(this.shake, clamp(1.2 - Math.hypot(G.camera.position.x - x, G.camera.position.z - z) / 80, 0, 1));
    bus.emit('sound', 'explosion', x, z);
    bus.emit('explosion', x, y, z, radius, source);
    const chars = G.allChars ? G.allChars() : [];
    for (const c of chars) {
      if (c.dead) continue;
      const d = Math.hypot(c.x - x, c.y - y, c.z - z);
      if (d < radius) {
        const k = 1 - d / radius;
        c.zone = null; bus.emit('hitChar', c, dmg * k, source, 'explosion', (c.x - x) / (d || 1), (c.z - z) / (d || 1));
      }
    }
    for (const tg of this.targets) if (tg.on && Math.hypot(tg.x - x, tg.y - y, tg.z - z) < radius + tg.r) tg.hit(dmg, source, 'explosion');
    for (const v of G.vehicles.list) {
      if (v.def.vtol) { if (dmg > 0 && shipDist(v, x, y, z) < 3.2) G.emperor.rocket(v, source); continue; } // four of these and she's done
      const d = Math.hypot(v.x - x, v.z - z);
      if (d < radius * 1.3 && Math.abs(v.y - y) < radius) {
        const k = 1 - d / (radius * 1.3);
        v.damage(dmg * 6 * k, source);
        if (!v.static && v.kind !== 'heli' && v.kind !== 'tank') { v.vx += (v.x - x) / (d || 1) * 10 * k; v.vz += (v.z - z) / (d || 1) * 10 * k; v.vy += 6 * k; v.grounded = false; }
        if (v.health <= 0 && !v.destroyed && k > 0.4) v.fireT = 3;
      }
    }
  }

  // a rocket with a tracking sight: round towards what it was locked on to, and a bit faster than the others
  steer(p, dt) {
    const v = p.lock; if (v.destroyed || v.removed) { p.lock = null; return; }
    const dx = v.x - p.x, dy = v.y + Math.min(1.4, v.def.len * 0.2) - p.y, dz = v.z - p.z, d = Math.hypot(dx, dy, dz) || 1, k = Math.min(1, dt * 5), sp = Math.min(95, Math.hypot(p.vx, p.vy, p.vz) + dt * 60);
    const x = p.vx / sp + (dx / d - p.vx / sp) * k, y = p.vy / sp + (dy / d - p.vy / sp) * k, z = p.vz / sp + (dz / d - p.vz / sp) * k, l = Math.hypot(x, y, z) || 1; p.vx = x / l * sp; p.vy = y / l * sp; p.vz = z / l * sp;
  }

  update(dt) {
    // projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      if (p.lock) this.steer(p, dt);
      const sx = p.vx * dt, sy = p.vy * dt, sz = p.vz * dt;
      const len = Math.hypot(sx, sy, sz);
      const hit = this.trace(p.x, p.y, p.z, sx / len, sy / len, sz / len, len, p.shooter);
      if (hit.t < len || p.life <= 0) {
        const t = Math.min(hit.t, len);
        this.explode(p.x + sx / len * t, p.y + sy / len * t, p.z + sz / len * t, p.radius, p.dmg, p.shooter);
        this.projectiles.splice(i, 1);
        continue;
      }
      p.x += sx; p.y += sy; p.z += sz;
      this.emit(p.x, p.y, p.z, 0, 0, 0, 0.5, 0.7, 0.6, 0.6, 0.6, 0.5, -1, 2);
      this.emit(p.x, p.y, p.z, 0, 0, 0, 0.05, 0.5, 1, 0.7, 0.2, 1);
    }
    // particles
    let n = 0;
    const P = this.pPos, Cc = this.pCol, S = this.pSize;
    for (let i = 0; i < MAXP; i++) {
      const p = this.parts[i];
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) continue;
      p.vy -= p.grav * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < 0.05 && p.grav > 0) { p.y = 0.05; p.vy *= -0.3; p.vx *= 0.6; p.vz *= 0.6; }
      p.size += p.grow * dt;
      const f = p.life / p.max;
      P[n * 3] = p.x; P[n * 3 + 1] = p.y; P[n * 3 + 2] = p.z;
      Cc[n * 4] = p.r; Cc[n * 4 + 1] = p.g; Cc[n * 4 + 2] = p.b; Cc[n * 4 + 3] = p.a * Math.min(1, f * 2);
      S[n] = Math.round(p.size * 1000) + (i % 97 + 0.5) / 98; // (its size, and behind the comma which one it is)
      n++;
    }
    const g = this.pts.geometry;
    g.setDrawRange(0, n);
    if (n) { g.attributes.position.needsUpdate = true; g.attributes.pcol.needsUpdate = true; g.attributes.psize.needsUpdate = true; }
    this.pts.material.uniforms.uScale.value = G.renderer.domElement.height * 0.9;
    // tracers
    let m = 0;
    const T = this.tPos, TC = this.tCol;
    for (const t of this.tracers) {
      if (t.life <= 0) continue;
      t.life -= dt;
      T.set(t.a, m * 6); T.set(t.b, m * 6 + 3);
      TC[m * 6] = t.col[0]; TC[m * 6 + 1] = t.col[1]; TC[m * 6 + 2] = t.col[2];
      TC[m * 6 + 3] = t.col[0] * 0.3; TC[m * 6 + 4] = t.col[1] * 0.3; TC[m * 6 + 5] = t.col[2] * 0.3;
      m++;
    }
    const tg = this.tracerMesh.geometry;
    tg.setDrawRange(0, m * 2);
    if (m) { tg.attributes.position.needsUpdate = true; tg.attributes.color.needsUpdate = true; }
    this.shake = Math.max(0, this.shake - dt * 1.8);
  }
}

// how far a point is from the hull or the wings of the Sky Emperor
const box = (x, y, z, b) => Math.hypot(Math.max(b[0] - x, 0, x - b[1]), Math.max(b[2] - y, 0, y - b[3]), Math.max(b[4] - z, 0, z - b[5]));
const HULL = [-2.5, 2.5, 0.6, 4.4, -13.4, 12.4], WING = [-8.2, 8.2, 3.8, 4.9, -6.4, 6.4];
function shipDist(v, x, y, z) { const c = Math.cos(v.yaw), s = Math.sin(v.yaw), dx = x - v.x, dz = z - v.z, lx = dx * c - dz * s, lz = dx * s + dz * c; return Math.min(box(lx, y - v.y, lz, HULL), box(lx, y - v.y, lz, WING)); }
// ray vs a vehicle's oriented box
export function rayVehicle(ox, oy, oz, dx, dy, dz, v) {
  const d = v.def;
  const rx = ox - v.x, rz = oz - v.z;
  // quick reject
  const t0 = rx * -dx + rz * -dz;
  const c = Math.cos(v.yaw), s = Math.sin(v.yaw);
  // into local: local x = (1,0,0) rotated = (c, -s)
  const lx = rx * c - rz * s, lz = rx * s + rz * c, ly = oy - v.y;
  const ldx = dx * c - dz * s, ldz = dx * s + dz * c, ldy = dy;
  if (d.vtol) return Math.min(rayBox(lx, ly, lz, ldx, ldy, ldz, HULL), rayBox(lx, ly, lz, ldx, ldy, ldz, WING));
  const hx = d.wid / 2, hz = d.len / 2, h = d.kind === 'bike' ? 1.3 : d.kind === 'heli' ? 2.4 : d.len > 6 ? 3 : 1.6;
  let tmin = 0, tmax = Infinity;
  const slab = (o, dd, lo, hi) => {
    if (Math.abs(dd) < 1e-9) return o >= lo && o <= hi;
    let a = (lo - o) / dd, b = (hi - o) / dd;
    if (a > b) { const t = a; a = b; b = t; }
    tmin = Math.max(tmin, a); tmax = Math.min(tmax, b);
    return tmax >= tmin;
  };
  if (!slab(lx, ldx, -hx, hx) || !slab(ly, ldy, 0.15, h) || !slab(lz, ldz, -hz, hz)) return Infinity;
  return tmin;
}
function rayBox(x, y, z, dx, dy, dz, b) {
  let t0 = 0, t1 = Infinity;
  for (const [o, d, lo, hi] of [[x, dx, b[0], b[1]], [y, dy, b[2], b[3]], [z, dz, b[4], b[5]]]) {
    if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) return Infinity; continue; }
    const p = (lo - o) / d, q = (hi - o) / d; t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q)); if (t1 < t0) return Infinity;
  }
  return t0;
}
