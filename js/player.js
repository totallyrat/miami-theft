// The player: on-foot controller, driving, camera, weapons, tricks, death.
import { dress } from './garments.js';
import { deckOf } from './decks.js';
import * as THREE from './three.js';
import { G, clamp, lerp, smooth, angWrap, angDiff, bus, fmtMoney, rand } from './game.js';
import { Character } from './characters.js';
import { WEAPONS } from './weapons.js';
import { gunOf, steady, calm } from './attachkit.js';
import { VEH } from './vehicles.js';
import { toggleHat } from './clothes.js';
import { Boarding, mount, climb, grab, reach, standAt, stepAt, sit } from './seating.js';

const _v = new THREE.Vector3(), _d = new THREE.Vector3(), _hand = new THREE.Vector3();

export class Player {
  constructor(look) {
    this.char = new Character(look.model || 'male', 0, 0, 0);
    this.char.isPlayer = true;
    this.applyLook(look);
    this.char.health = this.maxHealth();
    this.camYaw = 0; this.camPitch = 0.12; this.camDist = 4.6;
    this.lookIdle = 0;
    this.camPos = new THREE.Vector3();
    this.camLook = new THREE.Vector3();
    this.equipped = 'none'; // empty hands: attacking does nothing until you pick fists or a gun
    this.fireCd = 0; this.reloadT = 0;
    this.aiming = false;
    this.aimDir = new THREE.Vector3(0, 0, 1);
    this.aimTarget = null;
    this.trick = null;        // { kind, t, money }
    this.regenT = 0;
    this.state = 'alive';     // alive | wasted | busted
    this.stateT = 0;
    // team lives (heists): a job can pick you back up instead of the hospital. Each hook returns null (not its job,
    // or the crew is out of lives) or { go() } that puts you back on your feet; it spends the life when it says yes
    this.reviveHooks = [];
    this.revive = null;
    this.nearVehicle = null;
    this.camMode = 0;
    this.interior = null;     // garage interior etc.
    this.activity = null;     // { type, t, dur, onDone, progress, label } workouts, sleeping, dancing, drinks
  }
  // fitness from the gyms: stamina adds health + sprint speed, strength adds punch damage
  fit() { return G.save.data.fitness || { str: 0, sta: 0 }; }
  maxHealth() { return 150 + Math.floor(this.fit().sta / 2); } // 150 base: tougher than the old 100

  applyLook(look) {
    dress(this.char, look);
  }

  get vehicle() { return this.char.vehicle; }
  get x() { return this.char.x; } get z() { return this.char.z; }

  spawnAt(x, z, yaw = 0) {
    const c = this.char;
    if (c.rag && G.ragdolls) G.ragdolls.stop(c, false); // respawned: no lying around
    c.pose.getup = 0;
    c.x = x; c.z = z; c.y = Math.max(0, G.map.groundY(x, z)); c.yaw = yaw; c.vx = c.vz = c.vy = 0;
    if (c.dead || this.state !== 'alive' || c.health <= 0) c.health = this.maxHealth(); // respawns heal, walking through doors doesn't
    c.dead = false; c.pose.state = 'stand'; c.pose.fall = 0; c.hidden = false;
    c.floorRef = null; c.deck = null; if (G.decks) G.decks.hop = null; this.activity = null; if (G.moves) G.moves.reset(); c.sneaking = false; c.pose.sneak = 0; c.pose.activity = null;
    this.camYaw = yaw; this.camPitch = 0.12;
    this.state = 'alive';
  }

  // ------------------------------------------------------------ inventory helpers
  inv() { return G.save.data.inv; }
  hasWeapon(id) { return id === 'fist' || id === 'none' || !!this.inv().weapons[id]; }
  equip(id) {
    if (id === 'drill' ? !this.inv().drill : !this.hasWeapon(id)) return;
    this.equipped = id; this.reloadT = 0;
    bus.emit('invChanged');
  }
  cycleWeapon(dir) {
    const inCar = !!(this.vehicle || (G.ride && G.ride.active));
    // in a car, on a bike or riding along: only the guns you can shoot from there (with ammo)
    const order = inCar ? ['pistol', 'smg', 'shotgun', 'rifle'].filter((w) => this.driveByOk(w))
      : ['none', 'fist', 'pistol', 'smg', 'shotgun', 'rifle', 'rpg', 'drill'].filter((w) => (w === 'drill' ? this.inv().drill : this.hasWeapon(w)));
    if (!order.length) { if (inCar) G.ui.toast('🔫 No gun with ammo for a drive-by'); return; }
    let i = order.indexOf(this.equipped);
    i = i < 0 ? (dir > 0 ? 0 : order.length - 1) : (i + dir + order.length) % order.length;
    this.equip(order[i]);
    if (inCar) { this.dbRestore = null; G.ui.toast(`${WEAPONS[order[i]].icon} ${WEAPONS[order[i]].name}`, 900); } // you chose it: you keep it when you get out
  }
  // pick a weapon from the bar / number keys while in a vehicle: guns you can fire from it, or put it away
  equipInCar(id) {
    if (id !== 'fist' && id !== 'none' && !this.driveByOk(id)) { G.ui.toast(WEAPONS[id] && WEAPONS[id].rocket ? '🚀 Not from inside a vehicle' : id === 'drill' ? 'Not while driving' : '🔫 No ammo for that one'); return; }
    this.equip(id); this.dbRestore = null;
  }
  isGun() { const w = WEAPONS[this.equipped]; return !!w && !w.melee; }

  useMedkit() {
    const inv = this.inv();
    if (inv.medkits <= 0) { G.ui.toast('No medkits. Order some on Zamazama 📱'); return; }
    if (this.char.health >= this.maxHealth()) { G.ui.toast('Already at full health'); return; }
    inv.medkits--; this.char.health = Math.min(this.maxHealth(), this.char.health + 90);
    G.ui.toast('🩹 Medkit used'); bus.emit('sound', 'heal'); bus.emit('invChanged'); G.save.dirty();
  }
  useArmor() {
    const inv = this.inv();
    if (inv.armor <= 0) return;
    if (this.char.armor >= 100) { G.ui.toast('Armor already full'); return; }
    inv.armor--; this.char.armor = 100; G.ui.toast('🦺 Body armor on'); bus.emit('invChanged'); G.save.dirty();
  }
  useSnack() {
    const inv = this.inv();
    if (inv.snacks <= 0) return;
    if (this.char.health >= this.maxHealth()) { G.ui.toast('Already at full health'); return; }
    inv.snacks--; this.char.health = Math.min(this.maxHealth(), this.char.health + 20); G.ui.toast('🌮 Delicious. +20 HP'); bus.emit('invChanged'); G.save.dirty();
  }

  // ------------------------------------------------------------ update
  update(dt, input) {
    const c = this.char;
    this._look = input.consumeLook();
    if (this.state !== 'alive') { this.updateDead(dt); return; }
    // dead is dead, whatever you were doing: riding in a friend's car, on a base lift, getting in a car...
    // (those all return early below, so the check at the bottom never saw a passenger's health hit 0)
    if (c.health <= 0 && !(G.cutscene && G.cutscene.active)) { this.wasted(); return; }
    if (G.cutscene && G.cutscene.active) { c.animate(dt); return; } // the cutscene drives us
    if (G.sports.on) { G.sports.on.step(dt, input); return; } // on the golf course, on the tennis court (sport.js)
    if (G.heists && G.heists.lobby.open) { c.physics(dt, 0, 0); c.animate(dt); return; } // standing in the heist lobby
    if (G.heistScreen && G.heistScreen.mode) { G.heistScreen.playerStep(dt); return; } // stepping aside from the planning screen
    if (G.endRoad && G.endRoad.mode) { G.endRoad.playerStep(dt); return; } // at Tony's screen (planning / the crew line-up)
    if (G.bases && G.bases.riding) { c.animate(dt); return; } // riding a base lift
    if (G.elevator && G.elevator.active) return; // in an elevator cabin (elevator.js stands us at the panel)
    if (G.metro && G.metro.riding) return; // aboard a Metrorail train (metro.js carries us)
    if (G.sea.dive) { G.sea.dive.step(dt, input); return; } // under water (dive.js)
    if (G.sea.fish && G.sea.stand(dt, input)) return; // a line in the water (sea.js)
    if (G.decks.hop) { G.decks.step(dt); return; } // climbing aboard, jumping off (decks.js)
    if (G.ride && G.ride.active) { G.ride.update(dt, input); return; } // a passenger in a friend's car
    if (this.trans) { this.updateTransition(dt); this.char.weapon = null; return; }
    if (G.choke && G.choke.busy) { G.choke.step(dt, input); return; }
    if (this.activity && !c.vehicle) { this.updateActivity(dt, input); return; }
    if (input.pressed.hat && !(G.heists && G.heists.job && G.heists.job.disguised)) toggleHat();
    if (input.pressed.camera) this.camMode = (this.camMode + 1) % 3;
    // switching weapons works mid-drive too (cars and bikes): Q / X, the mouse wheel, the D-pad or the bar
    const cv = c.vehicle, canCycle = !this.limited && !(G.emperor.gun >= 0) && (!cv || cv.kind === 'car' || cv.kind === 'bike');
    if (G.social.open) { if (input.pressed.nextWeapon) G.social.cycle(1); if (input.pressed.prevWeapon) G.social.cycle(-1); } // (who, in the interactions menu)
    else if (input.pressed.nextWeapon && canCycle) this.cycleWeapon(1);
    else if (input.pressed.prevWeapon && canCycle) this.cycleWeapon(-1);
    if (c.vehicle) this.updateDriving(dt, input);
    else this.updateFoot(dt, input);
    this.updateTricks(dt);
    // slow regen to 50 when not hurt for a while
    this.regenT += dt;
    const floor = this.maxHealth() * 0.4;
    if (this.regenT > 8 && c.health < floor && !c.dead) c.health = Math.min(floor, c.health + dt * 4);
    if (c.health <= 0 && this.state === 'alive') this.wasted();
  }

  // after vehicles have moved: seat the driver and place the camera (no one-frame lag)
  lateUpdate(dt, input) {
    const c = this.char, v = c.vehicle;
    if (v && this.state === 'alive') { v.placeDriver(c); c.pose.state = v.kind === 'bike' ? 'bike' : 'sit'; if (this.aiming) c.hidden = false; } // leaning out for a drive-by
    this.updateCamera(dt, this._look || { x: 0, y: 0 }, input);
  }

  updateFoot(dt, input) {
    const c = this.char;
    const P = c.pose;
    // recovering from a knock-down
    if (P.state === 'ragdoll') {
      c.knockT -= dt;
      c.physics(dt, c.vx * 0.9, c.vz * 0.9, 2);
      c.animate(dt);
      if (c.knockT <= 0 && !c.dead) { P.state = 'stand'; P.fall = 0; }
      return;
    }
    if (G.emperor.gun >= 0) { c.vx = c.vz = 0; c.weapon = null; P.aim = this.aiming = false; this.nearVehicle = null; if (input.pressed.enter) G.decks.up(); c.animate(dt); return; } // at a turret of the Sky Emperor
    if (P.getup > 0.12) { c.weapon = null; P.aim = this.aiming = false; c.physics(dt, 0, 0, 10); c.animate(dt); return; } // getting up again
    if (G.fists.step(dt, input)) return; // in a fist fight (fists.js)
    if (G.moves.step(dt, input)) return; // over a fence, falling from high up, under the parachute (moves.js)
    const mv = input.move;
    const yaw = this.camYaw;
    // camera-relative movement (camera looks along +Z rotated by camYaw)
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const rx = -Math.cos(yaw), rz = Math.sin(yaw);
    let wx = fx * mv.y + rx * mv.x, wz = fz * mv.y + rz * mv.x;
    const mag = Math.min(1, Math.hypot(wx, wz));
    const lim = this.limited; // walk-and-talk scenes: walking pace, hands empty
    const wantAim = !lim && (input.aimHeld || input.fireHeld) && this.equipped !== 'drill' && !c.swimming;
    this.aiming = wantAim && this.isGun();
    const sprint = input.held.sprint && !this.aiming && !lim;
    const speed = lim ? 1.9 : c.swimming ? 2.2 : c.sneaking && !this.aiming ? 2.3 : this.aiming ? gunOf(this.equipped).walk || 2.4 : sprint ? 7.2 + this.fit().sta * 0.012 : 4.6;
    if (mag > 0.01) { wx /= Math.max(mag, 1e-3); wz /= Math.max(mag, 1e-3); }
    const tv = speed * mag;
    const cov = G.cover.move(dt, input, wx, wz, mag, wantAim); // (behind something: cover.js moves you)
    if (!cov) this.walk(dt, c, wx, wz, mag, tv);
    // facing
    if (this.aiming || (wantAim && this.equipped === 'fist')) c.yaw += angDiff(this.camYaw, c.yaw) * Math.min(1, dt * 18);
    else if (mag > 0.1 && !cov) this.face(dt, c, Math.atan2(wx, wz));
    else this.yawV = smooth(this.yawV || 0, 0, 16, dt);
    // sneaking: quieter, lower, slower (sprinting, jumping or swimming ends it)
    if (input.pressed.lookBack && !lim) c.sneaking = !c.sneaking;
    if (c.sneaking && (sprint && mag > 0.1 || c.swimming || lim)) c.sneaking = false;
    if (!cov) P.sneak = smooth(P.sneak || 0, c.sneaking ? 1 : 0, 10, dt);
    if (input.pressed.jump && cov) G.cover.leave();
    if (input.pressed.jump && c.deck && !lim && c.deck.v.def.vtol && G.emperor.jump(c.deck)) return; // out of the back, up in the air
    if (input.pressed.jump && c.deck && !lim && !c.deck.v.def.vtol && G.decks.edge(0.95) && G.decks.dive()) return; // off the edge of the deck: a header
    if (input.pressed.jump && c.grounded && !lim && !c.swimming) { c.vy = 6.2; c.grounded = false; c.sneaking = false; }
    P.jumpY = 0;
    G.moves.land(dt); // how hard you came down
    // weapons
    P.aim = this.aiming; P.twoHand = !!(WEAPONS[this.equipped] && WEAPONS[this.equipped].twoHand);
    c.weapon = this.equipped === 'fist' || this.equipped === 'none' || c.swimming || lim ? null : this.equipped;
    P.drill = this.equipped === 'drill' && input.held.use;
    this.updateAimDir();
    P.aimPitch = clamp(-this.camPitch * 0.9, -1.0, 1.0);
    this.fireCd -= dt;
    if (this.reloadT > 0) { this.reloadT -= dt; if (this.reloadT <= 0) this.finishReload(); }
    if (input.pressed.reload) this.startReload();
    const w = gunOf(this.equipped);
    if (w && !c.swimming && !lim) {
      const wantFire = w.auto ? input.fireHeld : input.firePressed || (input.fireHeld && w.melee);
      if (wantFire && this.fireCd <= 0) this.shoot(w);
    }
    // interactions
    this.nearVehicle = lim || c.deck ? null : this.findVehicle();
    if (input.pressed.enter && this.nearVehicle) this.beginEnter(this.nearVehicle);
    else if (input.pressed.enter && !lim && G.decks.key()) { /* aboard, at the wheel, or up from a seat */ }
    else if (input.pressed.enter && G.ride) { const rc = G.ride.candidate(); if (rc) G.ride.join(rc); }
    if (input.slot >= 0) G.ui.slotKey(input.slot);
    c.animate(dt);
  }

  // you have weight, and grip: a moment to get going, a moment to stop, and you go where you're facing. What's left of the
  // old direction is gone within a step, so a turn never slides; a sharp one costs speed instead (gait.js does the legs)
  walk(dt, c, wx, wz, mag, tv) {
    if (!c.grounded || c.swimming) { c.physics(dt, wx * tv, wz * tv, c.grounded ? 14 : 2); return; }
    if (c.slow < 1) tv *= c.slow; const sp = Math.hypot(c.vx, c.vz), q = c.slow < 1 ? Math.max(0.05, c.slow) : 1; let nx, nz;
    if (this.aiming || mag <= 0.1) { // stopping, or stepping any which way behind a gun
      const tx = mag > 0.1 ? wx * tv : 0, tz = mag > 0.1 ? wz * tv : 0, dx = tx - c.vx, dz = tz - c.vz, l = Math.hypot(dx, dz), k = l > 1e-4 ? Math.min(1, (this.aiming ? 30 : 15 + sp * 2.4) * dt / l) : 1; nx = c.vx + dx * k; nz = c.vz + dz * k;
    } else {
      const d = angDiff(Math.atan2(wx, wz), c.yaw), a = Math.abs(d), k = clamp((sp - 0.5) / 1.5, 0, 1), dir = c.yaw + d * (1 - k), ux = Math.sin(dir), uz = Math.cos(dir), t = tv * (1 - k * 0.8 * clamp((a - 0.7) / 1.3, 0, 1));
      let f = c.vx * ux + c.vz * uz, r = c.vz * ux - c.vx * uz; f += clamp(t - f, -34 * dt, (20 - clamp((sp - 3.5) / 3.7, 0, 1) * 11) * dt); r -= clamp(r, -46 * dt, 46 * dt);
      nx = ux * f - uz * r; nz = uz * f + ux * r;
    }
    c.physics(dt, nx / q, nz / q, 400); // (physics takes care of being hurt: not twice)
  }
  face(dt, c, to) {
    const d = angDiff(to, c.yaw), sp = Math.hypot(c.vx, c.vz), max = 11 - clamp(sp / 7.2, 0, 1) * 3.6, want = clamp(d * 11, -max, max);
    this.yawV = smooth(this.yawV || 0, want, 24, dt); const s = this.yawV * dt; c.yaw += Math.abs(s) > Math.abs(d) && s * d > 0 ? d : s;
  }

  // workouts, sleeping, dancing, drinking: stand still and play the animation; move/jump/F to stop
  updateActivity(dt, input) {
    const a = this.activity, c = this.char, P = c.pose;
    a.t += dt;
    if (P.activity !== a.type) { P.activity = a.type; P.actT = 0; }
    P.style = a.style || 0;
    c.vx = c.vz = 0; c.weapon = null; P.aim = false; this.aiming = false;
    const mv = input.move;
    if ((Math.hypot(mv.x, mv.y) > 0.5 && a.t > 0.35) || input.pressed.jump || input.pressed.enter) { this.endActivity(false); return; }
    if (input.slot >= 0) G.ui.slotKey(input.slot);
    if (a.t >= a.dur) { this.endActivity(true); return; }
    c.animate(dt);
  }
  endActivity(done) {
    const a = this.activity, c = this.char;
    this.activity = null;
    c.pose.activity = null; c.pose.rootPitch = 0; c.pose.rootY = 0;
    if (a && a.lift) { c.y -= a.lift; c.vy = 0; } // off the bench / out of bed
    if (a && a.from) { c.x = a.from[0]; c.z = a.from[1]; }
    if (done && a && a.onDone) a.onDone();
  }

  updateAimDir() {
    // aim along the camera ray, converging on whatever the crosshair is over
    const cam = G.camera;
    cam.getWorldDirection(_d);
    const c = this.char;
    const g = this.aiming && gunOf(this.equipped), far = g && g.zoom > 1 ? 240 : 80; let tx = cam.position.x + _d.x * far, ty = cam.position.y + _d.y * far, tz = cam.position.z + _d.z * far;
    // aim assist on touch / gamepad: snap to the closest target near the crosshair
    this.aimTarget = null;
    if (this.aiming && (G.isTouch || G.pad.on || G.save.data.settings.aimAssist)) {
      let best = null, bestS = 0.2;
      const list = G.allChars(), myV = c.vehicle || (G.ride && G.ride.vehicle());
      for (const o of list) {
        if (o === c || o.dead || o.hidden || o.friendly || (myV && (o.vehicle === myV || o.rideVeh === myV))) continue;
        const dx = o.x - cam.position.x, dy = o.y + 1.2 - cam.position.y, dz = o.z - cam.position.z;
        const dl = Math.hypot(dx, dy, dz);
        if (dl > (far > 80 ? 110 : 55) || dl < 1) continue;
        const dot = (dx * _d.x + dy * _d.y + dz * _d.z) / dl;
        const s = (1 - dot) * (1 + dl / 60);
        if (dot > 0.965 && s < bestS && (o.hostile || o.isCop || o.cashier || o.remote || o.target)) { bestS = s; best = o; }
      }
      // shootable props (security cameras, LUMEN's core): same snap
      for (const tg of G.weapons.targets) {
        if (!tg.on || !tg.assist) continue;
        const dx = tg.x - cam.position.x, dy = tg.y - cam.position.y, dz = tg.z - cam.position.z, dl = Math.hypot(dx, dy, dz);
        if (dl > 60 || dl < 1) continue;
        const dot = (dx * _d.x + dy * _d.y + dz * _d.z) / dl, s = (1 - dot) * (1 + dl / 60);
        if (dot > 0.975 && s < bestS) { bestS = s; best = tg; }
      }
      if (best) { // it finds the person, how high is up to you: point at their head or their legs and that's what you hit
        tx = best.x; tz = best.z; this.aimTarget = best; const h = cam.position.y + _d.y / Math.max(0.05, Math.hypot(_d.x, _d.z)) * Math.hypot(best.x - cam.position.x, best.z - cam.position.z) - best.y; ty = best.isTarget ? best.y : best.y + (h > 0.1 && h < 1.95 && !best.vehicle ? clamp(h, 0.3, 1.68) : 1.25);
      }
    }
    if (!this.aimTarget) {
      const sk = c.deck && c.deck.v.freeCam ? this.camDist : 0; let hit = G.city.raycast(cam.position.x + _d.x * sk, cam.position.y + _d.y * sk, cam.position.z + _d.z * sk, _d.x, _d.y, _d.z, far - sk) + sk; // (freeCam: the camera may be inside the wall behind you)
      for (const tg of G.weapons.targets) { // converge on a prop under the crosshair, not the wall behind it
        if (!tg.on) continue;
        const ex = tg.x - cam.position.x, ey = tg.y - cam.position.y, ez = tg.z - cam.position.z, t = ex * _d.x + ey * _d.y + ez * _d.z;
        if (t > 0 && t < hit && ex * ex + ey * ey + ez * ez - t * t < tg.r * tg.r) hit = t;
      }
      if (g && g.sharp) { const q = G.weapons.trace(cam.position.x, cam.position.y, cam.position.z, _d.x, _d.y, _d.z, hit, c).t; if (q > this.camDist + 0.8 && q < hit) hit = q; } // (a sight: on the person, not on the wall behind them)
      if (hit < far) { tx = cam.position.x + _d.x * hit; ty = cam.position.y + _d.y * hit; tz = cam.position.z + _d.z * hit; }
    }
    const ox = c.x, oy = c.y + 1.45, oz = c.z;
    _v.set(tx - ox, ty - oy, tz - oz).normalize();
    this.aimDir.copy(_v);
    this.aimOrigin = [ox, oy, oz]; this.aimAt = [tx, ty, tz];
  }

  melee() { return WEAPONS.fist; }
  shoot(w) {
    const inv = this.inv();
    const c = this.char;
    if (w.melee) { G.fists.attack(w); return; } // (fists.js)
    const ws = inv.weapons[w.id];
    if (!ws) return;
    if (this.reloadT > 0) return;
    if (ws.mag <= 0) { if (ws.reserve > 0) this.startReload(); else { G.ui.toast('Out of ammo — buy more at AmmoStation on Zamazama'); this.fireCd = 0.5; bus.emit('sound', 'click'); } return; }
    ws.mag--;
    this.fireCd = 1 / w.rate;
    G.renderers.chars.handPos(c, _hand);
    const o = this.aimOrigin;
    const hx = _hand.x, hy = _hand.y, hz = _hand.z;
    if (w.sharp) { const a = this.aimAt, d = Math.hypot(a[0] - hx, a[1] - hy, a[2] - hz); if (d > 2.5) this.aimDir.set((a[0] - hx) / d, (a[1] - hy) / d, (a[2] - hz) / d); } // (a sight or a laser: from the barrel to exactly that spot)
    G.weapons.fire(c, w.id, hx, hy, hz, this.aimDir.x, this.aimDir.y, this.aimDir.z, { team: 'player', gun: w, calm, spreadMul: steady(w, this), lock: w.track ? G.attach.lock : null });
    if (G.net) G.net.sendShot(w.id, hx, hy, hz, this.aimDir.x, this.aimDir.y, this.aimDir.z, w.quiet);
    bus.emit('fired', w.id, ws.mag); // (what your hands feel: pad.js)
    if (ws.mag === 0 && ws.reserve > 0) this.startReload();
    bus.emit('invChanged');
  }
  startReload() {
    const w = gunOf(this.equipped);
    const ws = this.inv().weapons[this.equipped];
    if (!w || w.melee || !ws || ws.reserve <= 0 || ws.mag >= w.mag || this.reloadT > 0) return;
    this.reloadT = w.reload; bus.emit('reload', w.id, w.reloadK || 1);
  }
  finishReload() {
    const w = gunOf(this.equipped);
    const ws = this.inv().weapons[this.equipped];
    if (!w || !ws) return;
    const need = w.mag - ws.mag, take = Math.min(need, ws.reserve);
    ws.mag += take; ws.reserve -= take; bus.emit('invChanged'); G.save.dirty();
  }

  canEnter(v) { return !(v.static && !v.npcProxy || v.destroyed || v.kind === 'heli' && !v.def.fly || v.noEnter || v.auto || deckOf(v)); }
  findVehicle() {
    const c = this.char;
    let best = null, bd = 3.2;
    for (const v of G.vehicles.list) {
      if (!this.canEnter(v)) continue; // (boats: decks.js)
      const dx = c.x - v.x, dz = c.z - v.z;
      const cs = Math.cos(v.yaw), sn = Math.sin(v.yaw);
      const lx = dx * cs - dz * sn, lz = dx * sn + dz * cs;
      const ex = Math.max(0, Math.abs(lx) - v.def.wid / 2), ez = Math.max(0, Math.abs(lz) - v.def.len / 2);
      const d = Math.hypot(ex, ez);
      if (d < bd && Math.abs(c.y - v.y) < (v.kind === 'boat' ? 3.8 : 2.5)) { bd = d; best = v; } // (a boat: from a deck above it too)
    }
    return best;
  }

  // ------------------------------------------------------------ animated enter / exit
  beginEnter(v) {
    if (v.driver && v.driver.remote) { G.ui.toast("That's another player's ride!"); return; }
    if (v.npcProxy) { if (v.remote) return; v = G.net.takeVehicle(v); } // Ultra shared world: ask the host for it
    G.cover.leave(); this.trans = { type: 'enter', v, t: 0, phase: 'walk' };
    this.aiming = false; this.char.pose.aim = false;
  }
  beginExit() {
    const c = this.char, v = c.vehicle;
    if (!v) return;
    v.driver = null; c.vehicle = null;
    v.ctrl.throttle = 0; v.ctrl.steer = 0; v.ctrl.handbrake = true; v.ctrl.wheelie = false; v.ctrl.stoppie = false; v.ctrl.pitch = 0;
    v.siren = false;
    if (v.kind === 'bike' && v.fallen <= 0) v.roll = 0;
    const seat = { x: c.x, y: c.y, z: c.z, yaw: c.yaw, pitch: c.pose.rootPitch, roll: c.pose.rootRoll };
    const door = this.freeDoor(v);
    this.trans = { type: 'exit', v, t: 0, seat, door };
    if (v.kind === 'car') { // your own door, or across the seats and out of the other one when a wall is in the way
      const mine = Math.hypot(...((p) => [p[0] - door.x, p[1] - door.z])(v.doorPos(1))) < 0.1, other = !mine && Math.hypot(...((p) => [p[0] - door.x, p[1] - door.z])(v.doorPos(-1))) < 0.1;
      if (mine || other) this.trans.board = new Boarding(c, v, mine ? -1 : 0, true, door);
    }
    if (!this.trans.board) G.vehicles.door(v, 1);
    c.hidden = false;
    bus.emit('exitVehicle', v);
    bus.emit('invChanged');
  }
  freeDoor(v) {
    const tryPos = [v.doorPos(1), v.doorPos(-1), [v.x - Math.sin(v.yaw) * (v.def.len / 2 + 1), v.z - Math.cos(v.yaw) * (v.def.len / 2 + 1)]];
    for (const [x, z] of tryPos) {
      const out = { x: 0, z: 0, nx: 0, nz: 0, hit: 0 };
      if (!G.city.collideCircle(x, z, 0.4, v.y, out)) return { x, z };
    }
    return { x: tryPos[0][0], z: tryPos[0][1] };
  }
  updateTransition(dt) {
    const tr = this.trans, c = this.char, v = tr.v, P = c.pose;
    tr.t += dt;
    const ease = (k) => k * k * (3 - 2 * k);
    if (v.destroyed || v.removed) { this.trans = null; P.state = 'stand'; P.sitBlend = 1; c.hidden = false; G.vehicles.door(v, 0); return; }
    if (tr.board) { // seating.js does the rest: the door, the sill, the seat
      if (!tr.board.update(dt)) return;
      this.trans = null; P.sitBlend = 1; P.mount = 0; c.vx = c.vz = 0;
      if (tr.type === 'enter') { this.enterVehicle(v); return; }
      P.state = 'stand'; P.rootPitch = P.rootRoll = P.rootY = 0;
      return;
    }
    if (tr.type === 'enter') {
      const isCar = v.kind === 'car', [dx, dz] = isCar ? (v.hasDoor ? standAt(v, -1) : stepAt(v, -1, 0.5)) : v.kind === 'bike' ? [v.x + Math.cos(v.yaw) * 0.56 + Math.sin(v.yaw) * (v.bike.seatZ + 0.12), v.z - Math.sin(v.yaw) * 0.56 + Math.cos(v.yaw) * (v.bike.seatZ + 0.12)] : v.doorPos(1);
      if (tr.phase === 'walk') {
        const ex = dx - c.x, ez = dz - c.z, d = Math.hypot(ex, ez);
        if (d > 9) { this.trans = null; return; } // it drove off
        if (d < 0.35 || tr.t > 1.6) {
          tr.phase = v.driver || v.corpse ? 'jack' : 'open'; tr.t = 0; c.vx = c.vz = 0;
          if (isCar && tr.phase === 'open') { tr.board = new Boarding(c, v, -1); return; }
          c.x = dx; c.z = dz; G.vehicles.door(v, 1, isCar ? 0.12 : 0); // grab the handle: the door swings open past you
        }
        else { c.physics(dt, ex / d * 4, ez / d * 4, 16); c.yaw += angDiff(Math.atan2(ex, ez), c.yaw) * Math.min(1, dt * 12); }
        c.animate(dt);
        return;
      }
      if (isCar) { // a driver at the wheel: open the door, drag them out, take their seat
        const drv = tr.victim || v.driver || v.corpse, open = G.vehicles.doorOpen(v, -1), hold = v.hasDoor ? 0.46 : 0.12, [px, pz] = stepAt(v, -1, 0.5);
        c.yaw += angDiff(Math.atan2(v.x + Math.sin(v.yaw) * v.def.seat[2] - c.x, v.z + Math.cos(v.yaw) * v.def.seat[2] - c.z), c.yaw) * Math.min(1, dt * 14);
        const mv = clamp((tr.t - hold * 0.7) / 0.3, 0, 1), back = clamp((tr.t - hold - 0.2) / 0.35, 0, 1); c.vx = c.vz = 0; c.animate(dt); P.reach = 0;
        c.x = dx + (px - dx) * (mv - back * 0.75); c.z = dz + (pz - dz) * (mv - back * 0.75);
        if (tr.t < hold) reach(c, v, -1, ease(tr.t / 0.12), open);
        else {
          if (!drv || drv.remote) { this.trans = null; return; }
          if (!tr.victim) { tr.victim = drv; tr.dead = v.corpse === drv; if (tr.dead) { G.vehicles.dragOut(v); } else { v.driver = null; drv.hidden = false; drv.pose.slump = 0; } bus.emit('sound', 'door', v.x, v.z); }
          const k = (tr.t - hold) / 0.42;
          if (!tr.dead && !drv.dead) { if (k < 0.82) climb(drv, v, -1, 1 - k); else if (!tr.out) { tr.out = true; bus.emit('carjack', v, drv); drv.vehicle = null; } }
          if (k < 0.8) grab(c, drv, Math.min(1, k * 5));
          if (k >= 1) { if (!tr.out && !tr.dead) { bus.emit('carjack', v, drv); drv.vehicle = null; } tr.board = new Boarding(c, v, -1); tr.board.t = 0.2; tr.board.opened = true; }
        }
        return;
      }
      // face the car while opening the door / pulling the driver out
      c.yaw += angDiff(Math.atan2(v.x - c.x, v.z - c.z), c.yaw) * Math.min(1, dt * 14);
      c.x = dx; c.z = dz; c.vx = c.vz = 0;
      if (tr.phase === 'jack' || tr.phase === 'open') {
        P.reach = Math.min(1, tr.t / 0.4);
        if (tr.phase === 'jack' && tr.t > 0.3 && v.driver) {
          const drv = v.driver;
          bus.emit('carjack', v, drv);
          v.driver = null; drv.vehicle = null;
        }
        if (v.corpse && tr.t > 0.3) G.vehicles.dragOut(v); // a dead driver at the wheel: pull them out first
        const dur = v.kind === 'bike' ? 0.15 : v.hasDoor ? 0.5 : 0.4;
        if (tr.t >= dur) { tr.phase = 'in'; tr.t = 0; P.reach = 0; tr.from = { x: c.x, y: c.y, z: c.z, yaw: c.yaw }; if (v.kind === 'bike' && v.fallen > 0) { v.fallen = 0; v.roll = 0; } }
        c.animate(dt);
        return;
      }
      // sliding into the seat / swinging a leg over
      const dur = v.kind === 'bike' ? 0.72 : 0.6;
      const k = Math.min(1, tr.t / dur), e = ease(k);
      if (v.kind === 'bike') { v.roll = (v.roll || 0) * (1 - Math.min(1, dt * 7)); mount(c, v, k); if (k >= 1) { this.trans = null; this.enterVehicle(v); } return; }
      v.placeDriver(c); // where the seat is
      const f = tr.from;
      c.x = f.x + (c.x - f.x) * e; c.y = f.y + (c.y - f.y) * e; c.z = f.z + (c.z - f.z) * e;
      c.yaw = f.yaw + angDiff(c.yaw, f.yaw) * e;
      P.rootPitch *= e; P.rootRoll *= e;
      P.sitBlend = e; P.mount = v.kind === 'bike' ? k : 0;
      c.hidden = false;
      if (k >= 1) { this.trans = null; P.sitBlend = 1; P.mount = 0; this.enterVehicle(v); G.vehicles.door(v, 0, 0.12); }
      return;
    }
    // exit (the door opens first, then you climb out)
    const dur = v.kind === 'bike' ? 0.6 : 0.55, lag = v.hasDoor ? 0.18 : 0;
    const k = clamp((tr.t - lag) / dur, 0, 1), e = ease(k);
    const S = tr.seat, D = tr.door;
    if (v.kind === 'bike' && k < 1) { v.roll = (v.roll || 0) + ((v.fallen > 0 ? v.roll : 0.25) - (v.roll || 0)) * Math.min(1, dt * 6); mount(c, v, 1 - k); return; }
    if (v.kind === 'bike' && tr.t < dur + 0.26) { // a step away from it
      if (!tr.off) tr.off = { x: c.x, z: c.z }; const a = ease((tr.t - dur) / 0.26); P.state = 'stand'; P.rootPitch = P.rootRoll = P.rootY = 0; c.y = Math.max(G.map.groundY(D.x, D.z, v.y), v.y);
      c.x = tr.off.x + (D.x - tr.off.x) * a; c.z = tr.off.z + (D.z - tr.off.z) * a; c.vx = (D.x - tr.off.x) * 2.5; c.vz = (D.z - tr.off.z) * 2.5; c.animate(dt); return;
    }
    const gy = Math.max(G.map.groundY(D.x, D.z, v.y), v.y);
    c.x = S.x + (D.x - S.x) * e; c.z = S.z + (D.z - S.z) * e;
    c.y = S.y + (gy - S.y) * e;
    P.state = v.kind === 'bike' ? 'bike' : 'sit';
    P.sitBlend = 1 - e; P.mount = v.kind === 'bike' ? 1 - k : 0;
    P.rootPitch = S.pitch * (1 - e); P.rootRoll = S.roll * (1 - e);
    c.yaw = S.yaw;
    if (k >= 1) {
      this.trans = null;
      G.vehicles.door(v, 0, 0.2);
      P.state = 'stand'; P.sitBlend = 1; P.mount = 0; P.rootPitch = 0; P.rootRoll = 0; P.rootY = 0;
      c.x = D.x; c.z = D.z; c.y = gy; c.vx = c.vz = 0;
      if (v.kind === 'bike' && Math.abs(v.speed) < 3 && v.fallen <= 0) { v.roll = 0.25; }
    }
  }

  enterVehicle(v) {
    const c = this.char;
    if (v.driver && v.driver !== c) {
      const drv = v.driver;
      if (drv.remote) { G.ui.toast("That's another player's ride!"); return; }
      bus.emit('carjack', v, drv);
      v.driver = null; drv.vehicle = null;
    }
    if (v.kind === 'bike' && v.fallen > 0) { v.fallen = 0; v.roll = 0; }
    if (v.corpse) G.vehicles.dragOut(v);
    v.runaway = null;
    c.vehicle = v; v.driver = c;
    c.pose.aim = false;
    this.aiming = false;
    this.camYaw = v.yaw;
    v.touched = true; bus.emit('enterVehicle', v);
    bus.emit('invChanged');
  }

  exitVehicle(bail) {
    const c = this.char, v = c.vehicle;
    if (!v) return;
    v.driver = null; c.vehicle = null;
    v.ctrl.throttle = 0; v.ctrl.steer = 0; v.ctrl.handbrake = true; v.ctrl.wheelie = false; v.ctrl.stoppie = false; v.ctrl.pitch = 0;
    v.siren = false;
    c.hidden = false;
    this.endDriveBy();
    c.pose.state = 'stand'; c.pose.rootPitch = 0; c.pose.rootRoll = 0; c.pose.rootY = 0; c.pose.sitBlend = 1; c.pose.mount = 0;
    this.trans = null;
    // driver door first, then passenger side, then on top of the roof as a last resort
    const tryPos = [v.doorPos(1), v.doorPos(-1), [v.x - Math.sin(v.yaw) * (v.def.len / 2 + 1), v.z - Math.cos(v.yaw) * (v.def.len / 2 + 1)]];
    let placed = false;
    for (const [x, z] of tryPos) {
      const out = { x: 0, z: 0, nx: 0, nz: 0, hit: 0 };
      if (!G.city.collideCircle(x, z, 0.4, v.y, out)) { c.x = x; c.z = z; placed = true; break; }
    }
    if (!placed) { c.x = tryPos[0][0]; c.z = tryPos[0][1]; }
    c.y = Math.max(G.map.groundY(c.x, c.z, v.y), v.y);
    c.yaw = v.yaw;
    if (v.kind === 'bike') { if (Math.abs(v.speed) < 3 && v.fallen <= 0) { v.fallen = 0; v.roll = 0.25; v.static = false; } }
    if (bail) { c.knock(v.vx * 0.8, v.vz * 0.8, 1.4); this.hurt(Math.min(40, Math.abs(v.speed) * 1.5), null); }
    else { c.vx = v.vx * 0.3; c.vz = v.vz * 0.3; }
    bus.emit('exitVehicle', v);
    bus.emit('invChanged');
  }

  updateDriving(dt, input) {
    const c = this.char, v = c.vehicle;
    if (v.destroyed || v.removed) { this.exitVehicle(false); return; }
    const mv = input.move;
    v.ctrl.throttle = mv.y;
    // bikes at speed: a softer curve near the centre of the stick (fine corrections on touch / gamepad), straight
    // response in town so a quick flick still turns you; keys stay full lock
    const ex = 1 + 0.6 * clamp((Math.abs(v.speed) - 10) / 15, 0, 1);
    v.ctrl.steer = v.kind === 'bike' ? Math.sign(mv.x) * Math.pow(Math.min(1, Math.abs(mv.x)), ex) : mv.x;
    v.ctrl.handbrake = v.kind !== 'bike' && !!input.held.jump;
    v.ctrl.wheelie = (v.kind === 'bike' || v.kind === 'plane' || !!v.def.hop || !!v.def.fly) && input.wheelieHeld;
    v.ctrl.stoppie = (v.kind === 'bike' || v.kind === 'plane' || !!v.def.hop || !!v.def.fly) && input.stoppieHeld;
    v.ctrl.pitch = v.kind === 'plane' || v.def.vtol ? input.pitch || 0 : 0; // the touch flight stick
    if (G.raceShow.auto) { v.ctrl.throttle = v.speed > 1.5 ? -0.55 : 0; v.ctrl.steer = 0; } // over the finish line: it slows down by itself
    if (v.carried && G.emperor.inBay(v)) { G.emperor.bayDrive(v, input); return; } // in the back of the Sky Emperor
    if (v.def.vtol) { if (input.pressed.gear) G.emperor.tilt(v); if (input.pressed.horn) G.emperor.ramp(v); }
    else if (input.pressed.horn) { v.horn = 0.4; bus.emit('horn', v); }
    if (input.pressed.gear && v.kind === 'plane') v.toggleGear();
    if (v.police && input.pressed.horn) v.siren = !v.siren;
    if (input.pressed.enter && !v.def.vtol && G.moves.bail(v)) return; // out of a plane or a helicopter, up in the air
    if (input.pressed.enter && G.decks.stand()) return; // up from a boat's wheel: you're on her deck
    if (input.pressed.enter) {
      if (Math.abs(v.speed) > 9) this.exitVehicle(true);
      else if (Math.abs(v.speed) > 3) this.exitVehicle(false);
      else this.beginExit();
      return;
    }
    if (input.slot >= 0) G.ui.slotKey(input.slot);
    if (v.def.vtol) { G.emperor.pilotGun(v, input, dt); return; }
    this.updateDriveBy(dt, input, v);
  }

  // drive-bys: hold aim / fire in a car or on a bike, or riding along in a friend's car. The camera stays yours and
  // the shot goes where the crosshair is, like on foot: you turn in the seat and stick your arm out of the window.
  // Any gun but the rocket launcher, driving or riding along: the one in your hand, else the best one you have ammo for.
  driveByOk(id) { const w = WEAPONS[id], s = this.inv().weapons[id]; return !!w && !w.melee && !w.rocket && !!s && (s.mag > 0 || s.reserve > 0); }
  driveByGun(v) {
    if (!v || !(v.kind === 'car' || v.kind === 'bike' || v.def.fly) || this.limited) return null;
    if (this.driveByOk(this.equipped)) return this.equipped;
    for (const id of ['smg', 'rifle', 'shotgun', 'pistol']) if (this.driveByOk(id)) return id;
    return null;
  }
  updateDriveBy(dt, input, v) {
    const c = this.char, P = c.pose;
    this.fireCd -= dt;
    if (this.reloadT > 0) { this.reloadT -= dt; if (this.reloadT <= 0) this.finishReload(); }
    // a click with the mouse and no gun in your hand is only somebody getting rid of the cursor: nothing comes out for it.
    // Pick a gun first (the toolbar, Q, X or the wheel). Touch and controllers have a button of their own for it
    const gun = WEAPONS[this.equipped], idle = (!gun || gun.melee) && !G.isTouch && !input.gpFire && !input.gpAim;
    const want = (input.aimHeld || input.fireHeld) && !idle;
    const id = want ? this.driveByGun(v) : null;
    if (!id) {
      if (want && input.firePressed && !(this.dbHintT > G.t) && v && (v.kind === 'car' || v.kind === 'bike' || v.def.fly)) {
        this.dbHintT = G.t + 6;
        G.ui.toast('🔫 No gun with ammo for a drive-by');
      }
      if (this.aiming) { this.aiming = false; P.aimTwist = 0; this.aimTarget = null; }
      P.aim = false; c.weapon = null;
      return;
    }
    if (id !== this.equipped) { if (!this.dbRestore) this.dbRestore = this.equipped; this.equip(id); }
    this.aiming = true;
    c.weapon = id; c._wShown = id; P.aim = true; P.twoHand = false;
    this.updateAimDir();
    const d = this.aimDir;
    P.aimTwist = clamp(angDiff(Math.atan2(d.x, d.z), v.yaw), -1.35, 1.35);
    P.aimPitch = clamp(Math.asin(clamp(d.y, -1, 1)), -0.7, 0.9);
    if (input.pressed.reload) this.startReload();
    const w = gunOf(id);
    if ((w.auto ? input.fireHeld : input.firePressed) && this.fireCd <= 0) this.shoot(w);
  }
  // out of the car (or a friend's): arm back in, and the gun you had before the drive-by back in your hand
  endDriveBy() {
    const P = this.char.pose;
    this.aiming = false; P.aim = false; P.aimTwist = 0; this.aimTarget = null;
    const r = this.dbRestore;
    this.dbRestore = null;
    if (r && r !== this.equipped && (r === 'drill' ? this.inv().drill : this.hasWeapon(r))) this.equip(r);
  }

  // ------------------------------------------------------------ tricks: wheelies pay the bills
  updateTricks(dt) {
    const v = this.vehicle;
    let kind = null;
    if (v && !v.destroyed && v.fallen <= 0) {
      if (v.kind === 'bike' && v.grounded && Math.abs(v.speed) > 2.5) {
        if (v.wheelie > 0.18) kind = 'WHEELIE';
        else if (v.wheelie < -0.15) kind = 'STOPPIE';
      }
      if (!v.grounded && v.airT > 0.35 && v.y > -0.5) kind = 'AIR';
    }
    const t = this.trick;
    if (kind) {
      if (!t || t.kind !== kind) { if (t) this.endTrick(); this.trick = { kind, t: 0, money: 0, acc: 0 }; }
      const tr = this.trick;
      tr.t += dt;
      const base = v.kind === 'bike' ? v.def.trick : 8;
      const mult = 1 + Math.min(tr.t / 3, 3);
      const rate = base * (kind === 'STOPPIE' ? 1.5 : kind === 'AIR' ? 2 : 1) * mult;
      tr.acc += rate * dt;
      if (tr.acc >= 1) { const whole = Math.floor(tr.acc); tr.acc -= whole; tr.money += whole; G.save.addMoney(whole, true); }
      tr.rate = rate;
    } else if (t) this.endTrick();
  }
  endTrick() {
    const t = this.trick;
    this.trick = null;
    if (t && t.money > 0) G.ui.trickDone(t);
    if (t) bus.emit('trickDone', t);
  }

  // ------------------------------------------------------------ damage / death
  // hit by a car: thrown + ragdoll, back up with half your health, never killed by it
  runOver(v, sp) {
    const c = this.char;
    if (this.state !== 'alive' || c.vehicle || G.t - (this._roT || -9) < 1.5) return;
    this._roT = G.t;
    if (!G.save.data.settings.god) c.health = Math.max(Math.min(c.health, this.maxHealth()) * 0.5, 8);
    this.regenT = 0;
    G.ui.hurtFlash(35);
    c.lastDir = [v.vx / (sp || 1), v.vz / (sp || 1)]; c.lastKind = 'car';
    c.knock(v.vx * 0.7, v.vz * 0.7, 2.2);
    bus.emit('sound', 'punch', c.x, c.z);
  }
  hurt(amount, from) {
    if (this.state !== 'alive' || amount <= 0) return;
    if (G.save.data.settings.god) return;
    this.char.damage(amount, from);
    this.regenT = 0;
    G.ui.hurtFlash(amount); bus.emit('padHurt', amount);
  }
  wasted() {
    if (this.vehicle) this.exitVehicle(false);
    this.trans = null; // died half-way into / out of a car: the respawn mustn't finish getting in
    this.char.die(); this.state = 'wasted'; this.stateT = 0;
    this.revive = null;
    for (const h of this.reviveHooks) { const r = h(); if (r) { this.revive = r; break; } }
    if (G.cutscene && G.cutscene.enabled) G.cutscene.wasted();
    this.endTrick();
    bus.emit('playerWasted', !!this.revive); // true: a team life was spent, the job carries on
    G.ui.bigText('KNOCKED OUT', '#ff3b3b');
    bus.emit('sound', 'wasted');
  }
  busted() {
    if (this.state !== 'alive') return;
    if (this.vehicle) this.exitVehicle(false);
    this.trans = null;
    this.state = 'busted'; this.stateT = 0;
    this.char.pose.handsUp = true; this.char.vx = this.char.vz = 0;
    // Ultra: get cuffed and driven off (the respawn waits for the cutscene)
    if (G.cutscene && G.cutscene.enabled && G.cutscene.busted(() => { this.waitCut = false; this.stateT = 99; })) this.waitCut = true;
    this.endTrick();
    bus.emit('playerBusted');
    G.ui.bigText('BUSTED', '#4da3ff');
    bus.emit('sound', 'busted');
  }
  updateDead(dt) {
    const c = this.char;
    if (this.waitCut) { c.animate(dt); return; }
    this.stateT += dt;
    if (this.state === 'busted') { c.pose.handsUp = true; c.pose.walk = 0; }
    c.animate(dt);
    if (this.stateT > 4.5 && this.state === 'wasted' && this.revive) {
      const rv = this.revive; this.revive = null;
      c.pose.handsUp = false;
      rv.go();
      if (this.state !== 'alive') this.spawnAt(c.x, c.z, c.yaw); // (the job couldn't place you: right here, then)
      bus.emit('playerRespawn', false);
      return;
    }
    if (this.stateT > 4.5) {
      const busted = this.state === 'busted';
      const pois = G.map.pois.filter((p) => p.type === (busted ? 'police' : 'hospital'));
      const [mx, mz] = this.mapPos();
      let best = pois[0], bd = 1e18;
      for (const p of pois) { const d = (p.doorX - mx) ** 2 + (p.doorZ - mz) ** 2; if (d < bd) { bd = d; best = p; } }
      const fee = busted ? Math.min(Math.floor(G.save.data.money * 0.1), 5000) : Math.min(G.save.data.money, 250);
      G.save.addMoney(-fee);
      G.ui.toast(busted ? `👮 Released from custody. Bail: ${fmtMoney(fee)}` : `🏥 Patched up at ${best.name}. Bill: ${fmtMoney(fee)}`);
      c.pose.handsUp = false;
      this.leaveInteriors();
      this.spawnAt(best.doorX + Math.sin(best.yaw) * 3, best.doorZ + Math.cos(best.yaw) * 3, best.yaw);
      bus.emit('playerRespawn', busted);
      G.cg.midgame();
    }
  }
  // where you are on the map, even from inside one of the far-off "interior dimensions" (heist floors, garages, bases)
  mapPos() {
    const I = this.interior, c = this.char;
    const a = I && (I.anchor || (I.poi && I.poi.doorX !== undefined ? [I.poi.doorX, I.poi.doorZ] : null));
    return a || [c.x, c.z];
  }
  // waking up in hospital / walking out of custody: out of every interior, and out of a friend's car
  leaveInteriors() {
    if (G.ride && G.ride.active) G.ride.cur = null;
    if (G.metro) G.metro.leave();
    if (G.heists) G.heists.dropLevel();
    if (G.garage && G.garage.interior) G.garage.close();
    if (G.bases && G.bases.at) G.bases.exitQuiet();
    if (G.homes && G.homes.at) G.homes.leaveAll();
    this.interior = null;
    this.char.floorRef = null;
  }

  // ------------------------------------------------------------ camera
  updateCamera(dt, look, input) {
    if (this.cinematic) return; // a cutscene / auto-park owns the camera
    if (G.metro && G.metro.riding) { G.metro.camera(dt, look); return; } // riding the Metrorail: orbit the train
    const c = this.char, v = c.vehicle || (G.ride && G.ride.vehicle());
    const cam = G.camera;
    const sensY = G.save.data.settings.invertY ? -1 : 1;
    if (Math.abs(look.x) + Math.abs(look.y) > 0) this.lookIdle = 0; else this.lookIdle += dt;
    const zk = this.aiming && !v && cam.fov < 46 ? cam.fov / 46 : 1; // (through a scope: slower, so you can hold it still)
    this.camYaw -= look.x * zk;
    this.camPitch = clamp(this.camPitch + look.y * sensY * zk * (G.emperor.gun >= 0 ? 1 - G.emperor.zoom * 0.6 : 1), G.emperor.gun >= 0 ? -1.4 : -0.9, G.emperor.gun >= 0 ? 1.45 : 1.2);
    let tx, ty, tz, dist, height, zoom = 1;
    if (v) {
      // chase cam swings back behind the car when you stop looking around
      const sp = Math.hypot(v.vx, v.vz);
      if (this.lookIdle > 1.2 && (sp > 3 || this.lookIdle > 3) && !this.aiming) {
        const behind = v.speed < -2 ? v.yaw + Math.PI : v.yaw;
        const pl = v.kind === 'plane'; this.camYaw += angDiff(behind, this.camYaw) * Math.min(1, dt * (pl ? 3.4 : 2.4));
        this.camPitch = smooth(this.camPitch, v.def.fly && !v.grounded ? 0.34 : pl && !v.grounded ? clamp(0.24 - (v.vel ? v.vel.y / Math.max(20, sp) : 0) * 0.7, -0.15, 0.6) : 0.18, 1.5, dt); if (v.camHint) this.camPitch = smooth(this.camPitch, v.camHint.p, 2.5, dt); // flying: look down a little more
      }
      const big = v.def.len;
      dist = [big * 0.75 + 3.6, big * 0.5 + 2.2, big * 1.2 + 6][this.camMode] + Math.min(sp * 0.05, 2);
      height = 1.3 + big * 0.12;
      if (v.def.fly) { dist = [15, 10.5, 24][this.camMode] + Math.min(sp * 0.06, 3); height = 4.4; } if (v.camHint) { dist = v.camHint.d + Math.min(sp * 0.06, 3); height = v.camHint.h; } // up over the rotor, clear of the tail fin (or down, to see what's hanging under it)
      if (v.def.vtol) { dist = [31, 22, 46][this.camMode] + Math.min(sp * 0.06, 6); height = 6.2; }
      tx = v.x; ty = v.y + height; tz = v.z;
      if (this.aiming) { ty += 0.9; dist *= 0.85; } // drive-by: the crosshair sits above the roof, not on it
      if (input.held.lookBack && !this.aiming) { this.camYaw = v.yaw + Math.PI; }
    } else {
      const aim = this.aiming; zoom = aim ? G.attach.zoom : 1;
      dist = aim ? (zoom > 1 ? 0.75 : 2.1) : [4.4, 3.0, 7.0][this.camMode];
      height = 1.62 - (c.pose.sneak || 0) * 0.42;
      const P = c.pose;
      const lying = P.state === 'ragdoll' || P.state === 'dead';
      tx = c.x; ty = c.y + (lying ? 0.6 : height - (P.getup || 0) * 0.9); tz = c.z;
      if (aim) { // over the right shoulder
        tx += -Math.cos(this.camYaw) * 0.65; tz += Math.sin(this.camYaw) * 0.65;
      }
      const fk = G.fists.k, foe = G.fists.foe; if (fk > 0) { // a fist fight: in close, over your shoulder, the other one in the picture
        dist = lerp(dist, 2.25, fk); ty -= 0.16 * fk; tx += -Math.cos(this.camYaw) * 0.6 * fk; tz += Math.sin(this.camYaw) * 0.6 * fk;
        if (foe) { const d = Math.hypot(foe.x - c.x, foe.z - c.z), m = Math.min(0.34, 0.34 * d / 1.6) * fk; tx += (foe.x - c.x) / (d || 1) * m; tz += (foe.z - c.z) / (d || 1) * m; if (this.lookIdle > 0.3) { this.camYaw += angDiff(Math.atan2(foe.x - c.x, foe.z - c.z) + 0.4, this.camYaw) * Math.min(1, dt * 3.4); this.camPitch = smooth(this.camPitch, 0.1, 2.2, dt); } }
      }
    }
    const chute = v && G.emperor && G.emperor.drops.find((d) => d.b === v && d.open); if (chute) { dist += 8 * Math.min(1, chute.t / 2.5); ty += 2.6; } // under its parachutes: far enough back to see them
    const mvC = v ? null : G.moves.cam(this, dt); if (mvC) { dist = mvC[0]; ty = c.y + mvC[1]; } // falling, or under the parachute
    if (this.interior) dist = Math.min(dist, this.interior.camMax || 3.2);
    else if (!v && G.R.indoorZone && (G.R.indoorZone.estate || G.R.indoorZone.near)) dist = Math.min(dist, G.R.indoorZone.near || 3.1); // in a mansion
    // riding a base lift: in close, looking down at you, inside the shaft and never under the platform
    const lh = G.bases && G.bases.camHint;
    if (lh) { dist = Math.min(dist, lh.dist); if (this.lookIdle > 0.6) this.camPitch = smooth(this.camPitch, lh.pitch, lh.rate || 0.6 + lh.k * 2.4, dt); }
    const dkF = !v && c.deck && c.deck.f; if (dkF && dkF[7]) dist = Math.min(dist, 2.5); // below deck, in the saloon
    const fl = c.floorRef;
    const roofed = fl && !fl.open && !(G.homes.at && G.homes.at.dest.k === 'roof'); if (roofed) dist = Math.min(dist, 2.9);
    const foc = this.camFocus;
    if (foc && !v && this.lookIdle > 0.8 && foc.x !== undefined) { // scenes: drift towards whoever is talking
      const mx = (foc.x + c.x) / 2, mz = (foc.z + c.z) / 2;
      this.camYaw += angDiff(Math.atan2(mx - c.x, mz - c.z) + 0.5, this.camYaw) * Math.min(1, dt * 1.2);
    }
    this.camDist = smooth(this.camDist, dist, 8, dt);
    const cp = Math.cos(this.camPitch), sp = Math.sin(this.camPitch);
    let dx = -Math.sin(this.camYaw) * cp, dy = sp, dz = -Math.cos(this.camYaw) * cp;
    // collide camera with buildings
    const RS = v && G.raceShow ? G.raceShow.chase(v, dt) : null; // racing: further back and wider with speed, and the bounce at GO (raceshow.js)
    let d = this.camDist; if (RS) { d = Math.max(2.4, d + RS.d); tx += RS.x; ty += RS.y; }
    const hit = !v && c.deck && c.deck.v.freeCam ? 99 : G.city.raycast(tx, ty, tz, dx, dy, dz, d + 0.4);
    if (hit < d + 0.4) d = Math.max(0.6, hit - 0.4);
    let cx = tx + dx * d, cy = ty + dy * d, cz = tz + dz * d;
    if (lh) {
      const ex = cx - lh.center[0], ez = cz - lh.center[1], rr = Math.hypot(ex, ez), lim = lh.r + (1 - lh.k) * 30;
      if (rr > lim) { cx = lh.center[0] + ex / rr * lim; cz = lh.center[1] + ez / rr * lim; }
    }
    const g = lh ? lh.floor : fl ? fl.y : G.map.groundY(cx, cz, v ? v.y + 1 : c.y + 0.6);
    if (cy < g + 0.4) cy = g + 0.4;
    if (roofed && cy > fl.y + 2.75) cy = fl.y + 2.75; // under the ceiling
    if (!v && c.deck && c.deck.v.def.vtol) [cx, cy, cz] = G.emperor.keepIn(c.deck, cx, cy, cz, tx, ty, tz);
    else if (!v && c.deck && c.deck.v.keepIn) { const k = c.deck.v.keepIn(c.deck, cx, cy, cz, tx, ty, tz); [cx, cy, cz] = k; if (k.length > 3) [tx, ty, tz] = [k[3], k[4], k[5]]; } // (a rig with walls of its own)
    else if (!v && c.deck) { cy = Math.max(cy, -0.75, c.y + 0.25); if (dkF && dkF[7]) cy = Math.min(cy, c.y + dkF[7] - 0.2); }
    const iz = this.interior;
    if (iz && iz.ceil && !lh) { const top = iz.ceil(cx, cz) - 0.25; if (cy > top) cy = Math.max(top, g + 0.4); } // under the room's own ceiling
    if (lh && lh.ceil !== undefined && cy > lh.ceil) cy = Math.max(lh.ceil, g + 0.4); // under a base lift's blast doors
    // shake
    const sh = G.weapons.shake;
    if (sh > 0) { cx += rand(-1, 1) * sh * 0.3; cy += rand(-1, 1) * sh * 0.3; cz += rand(-1, 1) * sh * 0.3; }
    cam.position.set(cx, cy, cz);
    this.camLook.set(tx, ty + (v ? 0 : 0.05), tz);
    cam.lookAt(this.camLook);
    const fovT = RS ? 66 : v ? (this.aiming ? 58 : 66) + clamp(Math.abs(v.speed) * 0.25, 0, 14) : this.aiming ? (zoom > 1 ? 2 * Math.atan(Math.tan(26 * Math.PI / 180) / zoom) * 180 / Math.PI : 52) : mvC ? mvC[2] : 65 - 12 * G.fists.k;
    if (RS) { cam.fov = this.fovB = smooth(this.fovB || cam.fov, fovT, 4, dt); cam.fov += RS.f; cam.updateProjectionMatrix(); } else if ((this.fovB = 0, Math.abs(cam.fov - fovT) > 0.2)) { cam.fov = smooth(cam.fov, fovT, zoom > 1 || cam.fov < 46 ? 13 : 4, dt); cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();
  }
}
