// Ultra cutscenes: scripted with generator functions. yield <seconds> waits, yield <() => bool> waits until true.
import * as THREE from './three.js';
import { G, bus, clamp, dist, angDiff, rand, fmtMoney, escapeHtml, lerp } from './game.js';
import { Character } from './characters.js';
import { CONTACTS } from './missions.js';
import { laneLine } from './npc.js';

// how each contact shows up in person
export const ACTORS = {
  tony: { model: 'tony', vehicle: 'limo', vpaint: 0xff8fb8 },
  rosa: { model: 'cit09', vehicle: 'pickup', vpaint: 0xff8a00 },
  mike: { model: 'cit03', vehicle: 'chopper', vpaint: 0x111111 },
  neon: { model: 'cit10', vehicle: 'supercar', vpaint: 0x29f0ff },
  reba: { model: 'reba', vehicle: 'coupe', vpaint: 0xe0e0e8 },
  santo: { model: 'boss', vehicle: 'lowrider', vpaint: 0x2a6b5a },
  reyes: { model: 'cop', vehicle: 'police' },
  jeffery: { model: 'cit06', vehicle: 'limo', vpaint: 0xd4af37, paint: [0.93, 0.9, 0.82], paint2: [0.93, 0.9, 0.82], skin: [0.86, 0.66, 0.5] },
};

const _v = new THREE.Vector3();

export class Cutscenes {
  constructor() {
    this.active = null;
    this.bars = document.getElementById('letterbox');
    this.sub = document.getElementById('cutsub');
    this.skipBtn = document.getElementById('cutskip');
    this.skipBtn.addEventListener('click', () => this.skip());
    this.skipBtn.addEventListener('touchstart', (e) => { e.preventDefault(); this.skip(); }, { passive: false });
    document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && this.active && this.active.mouse) { e.preventDefault(); this.skip(); } });
    this.tasks = [];
    this.cam = { pos: new THREE.Vector3(), look: new THREE.Vector3(), tPos: new THREE.Vector3(), tLook: new THREE.Vector3(), lerp: 1 };
  }

  get enabled() { return !!(G.R.ultra && (!G.net || !G.net.connected || G.net.ultraSync)); } // MP: only when the host runs Ultra

  // o.mouse: a short look at something, the mouse stays yours (Enter skips it)
  play(name, genFn, onEnd, o = {}) {
    if (this.active) { if (onEnd) onEnd(true); return; }
    this.active = { name, gen: genFn.call(this), wait: 0, until: null, onEnd, spawned: [], t: 0, mouse: !!o.mouse };
    this.tasks = []; this.shakeT = 0; this.skipBtn.textContent = o.mouse && !G.isTouch ? 'Enter: Skip ▸' : 'Skip ▸';
    document.body.classList.add('cutscene');
    G.player.cinematic = true;
    if (!o.mouse) G.input.unlock();
    if (G.phone.open) G.phone.toggle(false);
  }

  skip() {
    const a = this.active;
    if (!a || a.noSkip) return;
    a.skipping = true;
    // run the script to its end instantly (scripts check this.skipping to do the important bits)
    let guard = 0;
    while (this.active === a && guard++ < 500) { this.tasks.forEach((t) => t(99)); this.tasks = []; a.wait = 0; a.until = null; this.stepGen(a); }
  }

  stepGen(a) {
    const r = a.gen.next();
    if (r.done) { this.end(); return; }
    if (typeof r.value === 'number') a.wait = a.skipping ? 0 : r.value;
    else if (typeof r.value === 'function') a.until = r.value;
  }

  end() {
    const a = this.active;
    if (!a) return;
    for (const o of a.spawned) {
      if (o.isVehicle) G.vehicles.remove(o.ref);
      else G.npc.remove(o.ref);
    }
    this.active = null;
    this.tasks = [];
    document.body.classList.remove('cutscene');
    this.say(null);
    if (a.skipping && G.voice) G.voice.stop();
    G.player.cinematic = false;
    G.timeScale = 1;
    if (a.onEnd) a.onEnd(!!a.skipping);
  }

  update(dt) {
    const a = this.active;
    if (!a) return;
    a.t += dt;
    for (let i = this.tasks.length - 1; i >= 0; i--) if (this.tasks[i](dt)) this.tasks.splice(i, 1);
    if (a.wait > 0) a.wait -= dt;
    else if (a.until) { if (a.until()) a.until = null; }
    else this.stepGen(a);
    // camera
    const c = this.cam, cam = G.camera;
    const k = 1 - Math.exp(-c.lerp * dt);
    c.pos.lerp(c.tPos, c.lerp >= 50 ? 1 : k); c.look.lerp(c.tLook, c.lerp >= 50 ? 1 : k);
    cam.position.copy(c.pos); cam.lookAt(c.look);
    if (this.shakeT > 0) { // a hit, a slam, a blast: the camera jolts and settles
      this.shakeT -= dt;
      const amp = this.shakeAmp * Math.min(1, this.shakeT / 0.35), tt = a.t * 47;
      cam.position.x += Math.sin(tt * 1.7) * amp; cam.position.y += Math.sin(tt * 2.3 + 1) * amp * 0.7; cam.position.z += Math.sin(tt * 1.3 + 2) * amp;
      cam.rotation.z += Math.sin(tt * 1.9) * amp * 0.04;
    }
    cam.updateMatrixWorld();
    if (Math.abs(cam.fov - 50) > 0.5) { cam.fov = 50; cam.updateProjectionMatrix(); }
  }

  // ------------------------------------------------------------ helpers
  shake(amp = 0.12, secs = 0.6) { bus.emit('csShake', amp, secs); this.shakeAmp = Math.max(amp, this.shakeT > 0 ? this.shakeAmp || 0 : 0); this.shakeT = Math.max(secs, this.shakeT || 0); }
  cut(px, py, pz, lx, ly, lz) { const c = this.cam; c.tPos.set(px, py, pz); c.tLook.set(lx, ly, lz); c.pos.copy(c.tPos); c.look.copy(c.tLook); c.lerp = 99; }
  glide(px, py, pz, lx, ly, lz, speed = 1.2) { const c = this.cam; c.tPos.set(px, py, pz); c.tLook.set(lx, ly, lz); c.lerp = speed; }
  say(name, line) {
    if (!name) { this.sub.style.display = 'none'; return; }
    this.sub.style.display = 'block';
    this.sub.innerHTML = `<b>${escapeHtml(name)}:</b> ${escapeHtml(line)}`;
    if (G.voice && line && !(this.active && this.active.skipping)) G.voice.say(name, line);
  }
  spawnChar(model, x, z, yaw, look) {
    const c = new Character(model, x, z, yaw);
    if (look) { c.paint = look.paint; c.paint2 = look.paint2; c.skin = look.skin; if (look.fits) c.fits = look.fits; if (look.hat) c.hat = look.hat; }
    c.keep = true; c.noCash = true; c.invulnerable = true; c.mission = true;
    c.y = Math.max(0, G.map.groundY(x, z));
    G.npc.add(c);
    this.active.spawned.push({ ref: c });
    return c;
  }
  spawnCar(type, x, z, yaw, paint) {
    const v = G.vehicles.spawn(type, x, z, yaw, paint);
    v.keep = true; v.noEnter = true; v.static = true;
    this.active.spawned.push({ ref: v, isVehicle: true });
    return v;
  }
  // walk a character to a point (task), returns a "done?" function for yield
  walkTo(c, x, z, speed = 1.5) {
    let done = false;
    this.tasks.push((dt) => {
      const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz);
      if (d < 0.15 || dt > 50) { c.x = dt > 50 ? x : c.x; c.z = dt > 50 ? z : c.z; c.vx = c.vz = 0; done = true; return true; }
      c.yaw += angDiff(Math.atan2(dx, dz), c.yaw) * Math.min(1, dt * 8);
      c.physics(dt, (dx / d) * speed, (dz / d) * speed, 10);
      return false;
    });
    return () => done;
  }
  // kinematic drive along points (no traffic physics during cutscenes)
  driveAlong(v, pts, speed = 11, stop = true) {
    let s = 0, done = false;
    const L = [0];
    for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + dist(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]));
    const total = L[L.length - 1];
    this.tasks.push((dt) => {
      const remain = total - s;
      const sp = stop ? Math.min(speed, 1.5 + remain * 0.9) : speed;
      s = Math.min(total, s + sp * Math.min(dt, 0.1));
      if (dt > 50) s = total;
      let i = 1; while (i < L.length - 1 && L[i] < s) i++;
      const a = pts[i - 1], b = pts[i], k = (s - L[i - 1]) / Math.max(1e-3, L[i] - L[i - 1]);
      v.x = a[0] + (b[0] - a[0]) * k; v.z = a[1] + (b[1] - a[1]) * k; v.y = Math.max(0, G.map.groundY(v.x, v.z));
      v.yaw += angDiff(Math.atan2(b[0] - a[0], b[1] - a[1]), v.yaw) * Math.min(1, dt * 5);
      v.speed = sp; v.vx = Math.sin(v.yaw) * sp; v.vz = Math.cos(v.yaw) * sp;
      if (v.driver) v.placeDriver(v.driver);
      if (s >= total) { v.speed = 0; v.vx = v.vz = 0; done = true; return true; }
      return false;
    });
    return () => done;
  }
  // a road lane near (x,z): points arriving from `back` metres behind, stopping beside the target
  approachPath(x, z, back = 55) {
    const r = G.map.nearestRoad(x, z);
    if (!r || r.d > 35) return null;
    const e = r.edge;
    // use the lane on the player's side of the road
    const fwd = (x - r.x) * -e.dz + (z - r.z) * e.dx > 0;
    const L = laneLine(e, fwd, 0);
    const t = clamp((r.x - L.sx) * L.dx + (r.z - L.sz) * L.dz, 0, L.len);
    const pts = [];
    for (let k = -back; k <= 0; k += 5) { const tt = t + k; pts.push([L.sx + L.dx * tt, L.sz + L.dz * tt]); }
    const leave = [];
    for (let k = 8; k <= 80; k += 8) { const tt = t + k; leave.push([L.sx + L.dx * Math.min(tt, L.len + 40), L.sz + L.dz * Math.min(tt, L.len + 40)]); }
    return { pts, leave, stop: pts[pts.length - 1], dir: [L.dx, L.dz] };
  }

  // ------------------------------------------------------------ scenes
  payout(def, giveMoney) {
    const id = def.contact, A = ACTORS[id], C = CONTACTS[id];
    const P = G.player, pc = P.char;
    if (P.vehicle) P.exitVehicle(false);
    const path = A && this.approachPath(pc.x, pc.z, 32); // short drive-up: get to the talking sooner
    if (!A || !path || P.interior) { giveMoney(); return false; }
    const self = this;
    this.play('payout', function* () {
      const car = self.spawnCar(A.vehicle, path.pts[0][0], path.pts[0][1], Math.atan2(path.dir[0], path.dir[1]), A.vpaint);
      const giver = self.spawnChar(A.model, car.x, car.z, car.yaw, A);
      giver.vehicle = car; car.driver = giver; car.siren = id === 'reyes';
      const [sx, sz] = path.stop;
      // shot 1: low wide shot as the car rolls up
      const side = [-path.dir[1], path.dir[0]];
      self.cut(sx + side[0] * 9 + path.dir[0] * 10, 1.0, sz + side[1] * 9 + path.dir[1] * 10, car.x, 1, car.z);
      self.tasks.push(() => { self.cam.tLook.set(car.x, 1, car.z); self.cam.lerp = 4; return !self.active; });
      yield self.driveAlong(car, path.pts, id === 'mike' ? 13 : 10);
      self.tasks = [];
      yield 0.4;
      // shot 2: they get out and walk over
      car.driver = null; giver.vehicle = null; giver.hidden = false; giver.pose.state = 'stand'; giver.pose.sitBlend = 1;
      const [dx, dz] = car.doorPos(1);
      giver.x = dx; giver.z = dz; giver.y = Math.max(0, G.map.groundY(dx, dz));
      const tx = pc.x + (dx - pc.x) * (1.6 / Math.max(1.6, dist(dx, dz, pc.x, pc.z))), tz = pc.z + (dz - pc.z) * (1.6 / Math.max(1.6, dist(dx, dz, pc.x, pc.z)));
      pc.yaw = Math.atan2(dx - pc.x, dz - pc.z);
      const bx = pc.x - Math.sin(pc.yaw) * 2.6 + Math.cos(pc.yaw) * 0.9, bz = pc.z - Math.cos(pc.yaw) * 2.6 - Math.sin(pc.yaw) * 0.9;
      self.cut(bx, 1.9, bz, (pc.x + dx) / 2, 1.3, (pc.z + dz) / 2);
      yield self.walkTo(giver, tx, tz, 1.6);
      giver.yaw = Math.atan2(pc.x - giver.x, pc.z - giver.z);
      // shot 3: two-shot while they talk
      const mx = (pc.x + giver.x) / 2, mz = (pc.z + giver.z) / 2;
      const nx = -(giver.z - pc.z), nz = giver.x - pc.x, nl = Math.hypot(nx, nz) || 1;
      self.cut(mx + (nx / nl) * 3.4, 1.55, mz + (nz / nl) * 3.4, mx, 1.35, mz);
      self.glide(mx + (nx / nl) * 2.7, 1.6, mz + (nz / nl) * 2.7, mx, 1.4, mz, 0.4);
      const lines = String(def.outro).match(/[^.!?]+[.!?]*\s*/g) || [def.outro];
      for (const l of lines) {
        self.say(C.name, l.trim());
        giver.pose.reach = 0.5;
        yield 1.2 + l.length * 0.045;
      }
      // the cash
      giver.pose.reach = 0.5; self.say(C.name, `Here's your cut. ${fmtMoney(def.pay)}.`);
      yield 0.6;
      giveMoney();
      G.weapons.cash(pc.x, pc.y + 1.3, pc.z);
      yield 1.4;
      self.say(null);
      // shot 4: they leave
      self.glide(mx + (nx / nl) * 7, 3, mz + (nz / nl) * 7, car.x, 1, car.z, 0.8);
      yield self.walkTo(giver, dx, dz, 1.8);
      giver.vehicle = car; car.driver = giver; giver.hidden = false;
      yield 0.3;
      yield self.driveAlong(car, [[car.x, car.z], ...path.leave], 14, false);
    }, null);
    return true;
  }

  // Main Story: Tony walks up to you with two bodyguards and briefs you in person.
  // Works on every quality (one or three extra characters, no vehicles). onDone runs when it ends or is skipped.
  meetTony(def, onDone) {
    const P = G.player, pc = P.char, A = ACTORS.tony;
    if (P.vehicle) P.exitVehicle(false);
    // find open ground in front of us for Tony to stand on
    const out = { x: 0, z: 0, nx: 0, nz: 0, hit: 0 };
    let dir = pc.yaw;
    for (let k = 0; k < 8; k++) {
      const ang = pc.yaw + k * Math.PI / 4, tx = pc.x + Math.sin(ang) * 2.2, tz = pc.z + Math.cos(ang) * 2.2;
      if (!G.city.collideCircle(tx, tz, 0.5, pc.y, out) && !G.city.collideCircle(pc.x + Math.sin(ang) * 7, pc.z + Math.cos(ang) * 7, 0.5, pc.y, out) && G.map.groundY(tx, tz) > -1) { dir = ang; break; }
    }
    const fx = Math.sin(dir), fz = Math.cos(dir), rx = Math.cos(dir), rz = -Math.sin(dir);
    const self = this, you = (G.save.data.name || 'You');
    this.play('tony', function* () {
      pc.yaw = dir; pc.vx = pc.vz = 0; pc.pose.aim = false; pc.weapon = null;
      const tx = pc.x + fx * 2.1, tz = pc.z + fz * 2.1;
      const tony = self.spawnChar(A.model, pc.x + fx * 9, pc.z + fz * 9, dir + Math.PI, A);
      const suit = { paint: [0.07, 0.07, 0.08], paint2: [0.07, 0.07, 0.08], skin: [0.55, 0.37, 0.25] };
      const g1 = self.spawnChar('cit04', pc.x + fx * 10 + rx * 1.4, pc.z + fz * 10 + rz * 1.4, dir + Math.PI, suit);
      const g2 = self.spawnChar('cit01', pc.x + fx * 10 - rx * 1.4, pc.z + fz * 10 - rz * 1.4, dir + Math.PI, suit);
      // shot 1: low wide, Tony strolls in with his guys
      self.cut(pc.x - fx * 1.5 + rx * 5.5, 0.9, pc.z - fz * 1.5 + rz * 5.5, tony.x, 1.3, tony.z);
      self.tasks.push(() => { self.cam.tLook.set(tony.x, 1.3, tony.z); self.cam.lerp = 3; return !self.active || tony.vx * tony.vx + tony.vz * tony.vz < 0.01 && self.active.t > 1; });
      self.walkTo(g1, tx + fx * 2.4 + rx * 1.5, tz + fz * 2.4 + rz * 1.5, 1.5);
      self.walkTo(g2, tx + fx * 2.4 - rx * 1.5, tz + fz * 2.4 - rz * 1.5, 1.5);
      yield self.walkTo(tony, tx, tz, 1.4);
      tony.yaw = dir + Math.PI; g1.yaw = g2.yaw = dir + Math.PI;
      const mx = (pc.x + tx) / 2, mz = (pc.z + tz) / 2;
      // the conversation: two-shot, then over-the-shoulder on whoever talks
      self.cut(mx + rx * 3.6, 1.6, mz + rz * 3.6, mx, 1.4, mz);
      self.glide(mx + rx * 2.9, 1.65, mz + rz * 2.9, mx, 1.45, mz, 0.35);
      let i = 0;
      for (const raw of def.intro) {
        const mine = raw.startsWith('YOU:'), line = mine ? raw.slice(4).trim() : raw;
        if (i > 0) {
          if (mine) self.cut(tx + fx * 1.2 + rx * 0.6, 1.75, tz + fz * 1.2 + rz * 0.6, pc.x, 1.55, pc.z);
          else if (i % 2) self.cut(pc.x - fx * 1.3 - rx * 0.6, 1.75, pc.z - fz * 1.3 - rz * 0.6, tx, 1.6, tz);
          else { self.cut(mx + rx * 3.2, 1.6, mz + rz * 3.2, mx, 1.45, mz); self.glide(mx + rx * 2.6, 1.6, mz + rz * 2.6, mx, 1.45, mz, 0.3); }
        }
        self.say(mine ? you : 'Tony', line);
        (mine ? pc : tony).pose.reach = 0.35;
        yield 1.3 + line.length * 0.05;
        i++;
      }
      self.say(null);
      // Tony and the guys walk off
      self.glide(mx + rx * 6 - fx * 3, 3.2, mz + rz * 6 - fz * 3, tx + fx * 4, 1.2, tz + fz * 4, 0.6);
      self.walkTo(g1, tx + fx * 12 + rx * 1.4, tz + fz * 12 + rz * 1.4, 1.6);
      self.walkTo(g2, tx + fx * 12 - rx * 1.4, tz + fz * 12 - rz * 1.4, 1.6);
      self.walkTo(tony, tx + fx * 11, tz + fz * 11, 1.5);
      yield 2.2;
    }, () => onDone && onDone());
    return true;
  }

  busted(onDone) {
    const P = G.player, pc = P.char;
    const path = this.approachPath(pc.x, pc.z, 45);
    if (!path || P.interior) return false;
    const self = this;
    this.play('busted', function* () {
      self.active.noSkip = false;
      pc.pose.handsUp = true;
      // the arresting officer
      let cop = G.npc.chars.find((c) => c.isCop && !c.dead && !c.vehicle && dist(c.x, c.z, pc.x, pc.z) < 25);
      if (!cop) { cop = self.spawnChar('cop', pc.x + Math.sin(pc.yaw) * 6, pc.z + Math.cos(pc.yaw) * 6, pc.yaw + Math.PI); }
      cop.brain = null; cop.weapon = 'pistol'; cop.pose.aim = true; cop.invulnerable = true;
      self.cut(pc.x + 4, 1.3, pc.z + 3, pc.x, 1.2, pc.z);
      self.glide(pc.x + 2.6, 1.7, pc.z + 2.2, pc.x, 1.3, pc.z, 0.6);
      const behindX = pc.x - Math.sin(pc.yaw) * 0.9, behindZ = pc.z - Math.cos(pc.yaw) * 0.9;
      yield self.walkTo(cop, behindX, behindZ, 2.2);
      cop.pose.aim = false; cop.weapon = null; cop.yaw = pc.yaw;
      pc.pose.handsUp = false; pc.pose.cuffed = true;
      bus.emit('sound', 'cuff');
      self.say('Officer', "You have the right to remain silent. Use it.");
      yield 2.2;
      self.say(null);
      // a cruiser rolls up
      const car = self.spawnCar('police', path.pts[0][0], path.pts[0][1], Math.atan2(path.dir[0], path.dir[1]));
      car.siren = true;
      const drv = self.spawnChar('cop', car.x, car.z, car.yaw); drv.vehicle = car; car.driver = drv; drv.hidden = true;
      self.cut(path.stop[0] + path.dir[1] * 8, 1.2, path.stop[1] - path.dir[0] * 8, car.x, 1, car.z);
      self.tasks.push(() => { self.cam.tLook.set(car.x, 1, car.z); self.cam.lerp = 5; return !self.active || car.speed === 0 && car.x === path.stop[0]; });
      yield self.driveAlong(car, path.pts, 12);
      self.tasks = [];
      const [ddx, ddz] = car.doorPos(-1);
      self.glide(ddx + path.dir[0] * 6, 2.2, ddz + path.dir[1] * 6, ddx, 1, ddz, 0.8);
      const w1 = self.walkTo(pc, ddx, ddz, 1.3), w2 = self.walkTo(cop, ddx - path.dir[0] * 0.9, ddz - path.dir[1] * 0.9, 1.3);
      yield () => w1() && w2();
      pc.hidden = true; cop.hidden = true;
      yield 0.5;
      self.glide(path.stop[0] + path.dir[1] * 14, 4, path.stop[1] - path.dir[0] * 14, path.leave[3][0], 1, path.leave[3][1], 0.7);
      yield self.driveAlong(car, [[car.x, car.z], ...path.leave], 13, false);
    }, () => { pc.hidden = false; pc.pose.cuffed = false; pc.pose.handsUp = false; if (onDone) onDone(); });
    return true;
  }

  vault(bank) {
    const p = bank.poi;
    const self = this;
    this.play('vault', function* () {
      const [vx, vz] = [p.cx, p.cz];
      const v = bank.vault.door;
      if (!v) return;
      const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
      self.cut(v.position.x + fx * 5 + fz * 2, 2.2, v.position.z + fz * 5 - fx * 2, v.position.x, 2, v.position.z);
      self.glide(v.position.x + fx * 3.6 + fz * 1.2, 2.0, v.position.z + fz * 3.6 - fx * 1.2, v.position.x, 1.9, v.position.z, 0.5);
      yield 2.6;
      void vx; void vz;
    }, null);
  }

  wasted() {
    const P = G.player, pc = P.char;
    const self = this;
    G.timeScale = 0.35;
    this.play('wasted', function* () {
      self.active.noSkip = true;
      self.cut(pc.x + 2, 2, pc.z + 2, pc.x, 0.3, pc.z);
      self.glide(pc.x + 3, 9, pc.z + 3, pc.x, 0.3, pc.z, 0.35);
      yield 1.6;
      G.timeScale = 1;
    }, null);
  }
}
