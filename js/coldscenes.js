// The scenes of "Cold Storage" (cold.js). Short lines, somebody always doing something, and an ice cream truck.
import * as THREE from './three.js';
import { G, bus, rand, clamp } from './game.js';
import { P2 } from './hollow.js';
import { placePassenger } from './crew.js';
import { MAT } from './render.js';
import { GeoBuilder, F } from './models.js';
import { face, both, cu, ots, two, on, stand } from './marginscenes.js';
import { HALL, w2, w3, BAY, DOORS, driveGeo } from './coldhall.js';

const J = 'Jeffery Equalix', HOLT = 'Agent Holt', PI = Math.PI;
export const HOLT_LOOK = { paint: [0.36, 0.37, 0.4], paint2: [0.2, 0.2, 0.23], skin: [0.72, 0.53, 0.4] };
const { dolly, track, cut, talk, until, tw8, go, fly, local, ease, easeIn, easeOut, fed, FEDS, you } = P2;
// the Planning Room, in its own coordinates
export const B2at = () => { const B = P2.B2; return { A3: (x, y, z) => [B.ox + x, y, B.oz + z], at: (x, z) => [B.ox + x, B.oz + z], pt: (x, z) => ({ x: B.ox + x, z: B.oz + z }) }; };
export const ME = [0.55, 3.15], JE = [-1.4, 3.0];
export const planOn = () => { const hl = G.hollow, lv = hl.ensure(), R = lv.b2.room; hl.dropJeff(); G.player.interior = lv.b2; hl.vis(); R.lamps(4); R.rise(1); R.dome(true); R.mail(false); hl.dim(0); return { hl, lv, R }; };
export const planOff = (j, slide) => { const hl = G.hollow, lv = hl.ensure(), P = G.player, { at } = B2at(); planOn(); hl.show(slide); P.spawnAt(...at(...ME), PI); P.char.hidden = false; P.char.pose.activity = null; if (j && !j.removed) { j.hidden = true; j.pose.activity = null; } hl.jeffAt = [...JE]; void lv; };
export const lookAt = (c, p) => { c.yaw = Math.atan2(p.x - c.x, p.z - c.z); };

// ================================================================ the job: a freezer, six gold bricks, a vehicle
export function coldBrief(C, done) {
  const P = G.player, pc = P.char, r = C.run, j = C.jeff(), { A3, at, pt } = B2at(); r.mood = 'plan'; const { hl, R } = planOn(); R.pin('docks'); hl.show('freezer', 0); if (pc.vehicle) P.exitVehicle(false);
  G.cutscene.play('cold0', function* () {
    const CS = this; stand(j, ...at(...JE), PI); stand(pc, ...at(4.6, 6.4), PI); pc.weapon = null; j.pose.activity = null; const w = go(CS, pc, ...at(...ME), 2.2, 4);
    dolly(CS, [...A3(-3.4, 1.15, 5.4), ...A3(0, 1.2, -1.2)], [...A3(-2.0, 2.3, 4.6), ...A3(0.2, 1.0, -1.2)], 4.2, ease); yield 0.5; yield* talk(CS, J, 'My drives are in a fish freezer.', 0.3); yield until(w, 3); both(pc, j);
    on(CS, cu(pc, 0.5, 1.5), cu(pc, 0.4, 1.25)); yield* talk(CS, you(), 'The FBI has a fish freezer?', 0.15);
    tw8(CS, 0, 1, 2.4, (k) => hl.show('freezer', k)); lookAt(j, pt(0, -13.8)); lookAt(pc, pt(0, -13.8)); j.pose.activity = 'point'; on(CS, [...A3(1.6, 2.0, 0.6), ...A3(0, 3.7, -13.8)], [...A3(1.0, 2.2, -2.6), ...A3(0, 3.8, -13.8)], 0.3); yield* talk(CS, J, 'It was cheaper than a warehouse. There were budget cuts. I may have voted for them.', 0.2); j.pose.activity = null;
    both(pc, j); on(CS, ots(pc, j, 0.5, 0.9), ots(pc, j, 0.42, 0.72)); yield* talk(CS, J, 'Six solid gold drives. Thirty years of everything I ever did.', 0.2);
    on(CS, ots(j, pc, 0.5, 0.95)); yield* talk(CS, you(), 'And you made backups.', 0.3); on(CS, cu(j, -0.45, 1.35), cu(j, -0.36, 1.1), 0.22); yield* talk(CS, J, "They're GOLD.", 0.55);
    on(CS, cu(pc, 0.4, 1.4)); yield* talk(CS, you(), 'How do we get in?', 0.1); j.pose.activity = 'talk'; j.pose.style = 1; on(CS, ots(pc, j, 0.5, 0.9), ots(pc, j, 0.42, 0.75)); yield* talk(CS, J, 'Gustavo found us a truck. Heavy, fast, completely unmarked.', 0.1);
    j.pose.activity = null; tw8(CS, 1, 2, 1.0, (k) => hl.show('freezer', k)); lookAt(j, pt(0, -13.8)); lookAt(pc, pt(0, -13.8)); bus.emit('sound', 'ping'); on(CS, [...A3(1.0, 2.2, -4.2), ...A3(0, 3.8, -13.8)], [...A3(0.6, 2.4, -5.6), ...A3(0, 3.8, -13.8)], 0.3); yield 1.3; yield* talk(CS, you(), 'It has a cone on the roof.', 0.4);
    both(pc, j); on(CS, two(pc, j, -1, 3.0, 1.55), two(pc, j, -1, 2.6, 1.5), 0.25); yield* talk(CS, J, "It's an UNMARKED cone.", 0.35); on(CS, cu(j, 0.45, 1.35), cu(j, 0.36, 1.1)); yield* talk(CS, J, "And I'm coming with you. They're my drives. Also, I called shotgun.", 0.25); on(CS, cu(pc, -0.4, 1.35)); yield* talk(CS, you(), "There's no one else here.", 0.2); CS.say(null); G.ui.fade(); yield 0.25;
  }, () => { planOff(j, 'freezer'); j.hidden = false; if (C.run) C.run.mood = null; done(); });
}

// ================================================================ in through the door
export function crashScene(C, done) {
  const P = G.player, pc = P.char, r = C.run, j = C.jeff(), v = C.truck(), lv = C.hall(), [bx] = w2(BAY[0], 0), at = (z) => HALL.oz + z; r.mood = 'crash'; r.stage = 'hall'; if (r.hole) r.hole.visible = true;
  if (pc.vehicle) P.exitVehicle(false); if (G.crew.get('jeffery') === j) G.crew.remove('jeffery', true); Object.assign(j, { brain: null, rideIn: null, vehicle: null }); C.room(); lv.group.visible = true; lv.door.visible = true; lv.torn.visible = false; lv.alarm.visible = false; Object.assign(v, { x: bx, z: at(40), y: 0, yaw: PI, vx: 0, vz: 0, speed: 0, static: true, noEnter: true, pitch: 0, roll: 0 }); lv.truckCol.on = lv.doorCol.on = false;
  G.cutscene.play('cold1', function* () {
    const CS = this; let inside = true; CS.tasks.push((dt) => { if (dt > 50 || !G.cutscene.active) return true; if (inside) { v.placeDriver(pc); pc.hidden = false; pc.pose.state = 'sit'; pc.pose.sitBlend = 1; } placePassenger(j, v, 0); return false; });
    // 1. lunch, minus eighteen
    const a = CS.spawnChar(FEDS[0], ...w2(-13.2, 11.2), 0, fed(0)), b = CS.spawnChar(FEDS[1], ...w2(-11.6, 11.8), 0, fed(1)); both(a, b); a.pose.activity = 'talk'; b.pose.activity = 'listen'; for (const c of [a, b]) c.weapon = null;
    on(CS, [...w3(-15.0, 1.5, 8.4), ...w3(-12.3, 1.42, 11.8)], [...w3(-14.4, 1.5, 8.9), ...w3(-12.3, 1.44, 11.8)], 0.3); yield 0.3; CS.say('FBI agent', 'Nobody ever comes here. That is the whole point of here.'); yield 2.0; bus.emit('horn', { type: 'icecream', kind: 'car', def: v.def, x: bx, z: at(20) }); yield 1.0; a.pose.activity = null; b.yaw = a.yaw = 0; CS.say('FBI agent', '...Do you hear an ice cream truck?'); yield 1.3;
    // 2. and then you do
    const w1 = go(CS, a, ...w2(-21.6, 12.6), 7, 2), wb = go(CS, b, ...w2(-7.8, 9.4), 7, 2); void w1; void wb; cut(CS, ...w3(-18.6, 1.0, 8.2), ...w3(BAY[0] + 0.5, 1.9, 19)); yield 0.35; lv.door.visible = false; lv.torn.visible = true; const x0 = bx; bus.emit('sound', 'crash3', x0, at(19)); bus.emit('sound', 'glass', x0, at(19)); bus.emit('sound', 'skid', x0, at(12)); CS.shake(0.2, 0.9); G.pad.shake(1, 1, 0.5); G.timeScale = 0.45;
    for (let i = 0; i < 26; i++) { G.weapons.smoke(x0 + rand(-3.4, 3.4), rand(0.3, 3.4), at(18.5) + rand(-1.5, 1), rand(1, 2.2), i % 3 === 0); if (i < 14) G.weapons.sparks(x0 + rand(-3.2, 3.2), rand(0.4, 4.4), at(18.8), 7); }
    const d = tw8(CS, 0, 1, 1.5, (k) => { const q = easeOut(k); v.z = at(23 - (23 - BAY[1]) * q); v.speed = 16 * (1 - k); v.vz = -v.speed; v.pitch = 0.06 * Math.sin(k * PI); v.yaw = PI + Math.sin(k * PI) * 0.12; if (Math.random() < 0.5) G.weapons.smoke(v.x + rand(-1, 1), 0.3, v.z + 2.6, 0.9, false); }); track(CS, () => [...w3(-18.6, 1.05, 8.0), v.x, 1.5, v.z - 0.6], 14); yield 0.55; G.timeScale = 1; yield until(d, 2); v.speed = 0; v.vz = 0; v.yaw = PI; v.pitch = 0; bus.emit('sound', 'thud', v.x, v.z); CS.shake(0.06, 0.3);
    // 3. nobody says anything
    lookAt(a, v); lookAt(b, v); on(CS, [bx + 3.4, 1.45, at(1.6), bx, 1.7, at(4.4)], [bx + 2.9, 1.5, at(2.1), bx, 1.75, at(4.4)], 0.25); yield 1.2; yield* talk(CS, J, 'Good afternoon! Who had the raspberry?', 0.35); lv.alarm.visible = true; bus.emit('sound', 'wanted', v.x, v.z);
    on(CS, [...w3(-18.2, 1.55, 9.6), ...w3(-21.6, 1.3, 12.6)], [...w3(-18.6, 1.5, 10.0), ...w3(-21.6, 1.35, 12.6)], 0.3); a.pose.activity = 'point'; CS.say('FBI agent', 'They came through the WALL!'); yield 0.9; go(CS, a, ...w2(-23, -4), 6, 3);
    // 4. off you go
    inside = false; stand(pc, bx + 2.3, at(4.6), PI); C.arm(); pc.weapon = P.equipped; bus.emit('sound', 'door', pc.x, pc.z); track(CS, () => [...cu(pc, 0.5, 2.2, 0.1)]); yield 0.2; CS.say(J, 'Six gold ones! Go, go! I\'ll guard the pistachio!'); yield 1.6; CS.say(null);
  }, () => { G.timeScale = 1; v.pitch = v.roll = 0; lv.truckCol.on = lv.doorCol.on = true; if (C.run) C.run.mood = null; done(); });
}

// ================================================================ the sixth one
export function holtScene(C, done) {
  const P = G.player, pc = P.char, r = C.run, lv = C.hall(), j = C.jeff(); r.mood = 'holt'; P.activity = null; C.clearFoes(); C.frost(0); for (const t of r.tgs) t.on = false; r.q.length = 0; const drv = C.own(new THREE.Mesh(C._dg || (C._dg = driveGeo()), MAT.city));
  G.cutscene.play('cold2', function* () {
    const CS = this, [hx, hz] = w2(DOORS.N[0], -18.0), h = CS.spawnChar(FEDS[0], hx, hz, 0, HOLT_LOOK); h.voice = 'holt'; h.weapon = null; let held = true; CS.tasks.push((dt) => { placePassenger(j, r.truck, 0); if (dt > 50 || !G.cutscene.active) return true; if (held) { const f = [Math.sin(h.yaw), Math.cos(h.yaw)]; drv.position.set(h.x + f[1] * 0.3 + f[0] * 0.04, h.y + 1.06, h.z - f[0] * 0.3 + f[1] * 0.04); drv.rotation.set(0, h.yaw, PI / 2); } return false; });
    stand(pc, ...w2(4.0, -11.4), PI); pc.weapon = P.equipped; pc.pose.aim = true; const ag = [[1.2, -17.4, 1], [7.2, -17.6, 2], [-0.6, -16.2, 3], [9.4, -15.6, 4]].map(([x, z, i]) => { const c = CS.spawnChar(FEDS[i % FEDS.length], ...w2(x, z), 0, fed(i)); lookAt(c, pc); c.weapon = 'pistol'; c.pose.aim = true; return c; });
    // 1. somebody walks in who isn't in a hurry
    bus.emit('sound', 'door', hx, hz); const wh = go(CS, h, ...w2(4.0, -14.6), 1.5, 4); on(CS, [...w3(6.2, 1.2, -10.6), ...w3(4, 1.5, -17)], [...w3(5.7, 1.35, -11.4), ...w3(4, 1.5, -15)], 0.4); yield 0.9; yield* talk(CS, HOLT, "That's enough. You're shooting the exhibits.", 0.2); lv.alarm.visible = false; for (const c of ag) c.pose.aim = false; yield until(wh, 3); both(h, pc); pc.pose.aim = false;
    on(CS, ots(pc, h, 0.5, 0.95), ots(pc, h, 0.42, 0.78)); yield* talk(CS, HOLT, "You're one short.", 0.4);
    on(CS, cu(pc, 0.5, 1.5), cu(pc, 0.4, 1.3)); yield* talk(CS, you(), "You're holding it.", 0.2);
    on(CS, cu(h, -0.45, 1.5), cu(h, -0.36, 1.2), 0.22); yield* talk(CS, HOLT, "I've been up since they came. I read all six. He writes little notes in the margins.", 0.25); yield* talk(CS, HOLT, 'He is a very silly man. But he adds up.', 0.3);
    on(CS, cu(h, 0.45, 1.3), cu(h, 0.36, 1.05), 0.2); yield* talk(CS, HOLT, 'There is one account in here that is not his. Somebody opened it in his name, moved fifty million dollars through it, and mailed me the evidence in a box with a bow on it.', 0.3);
    on(CS, ots(h, pc, 0.5, 1.0), ots(h, pc, 0.44, 0.85)); yield* talk(CS, you(), 'So go and arrest them.', 0.15); on(CS, cu(h, -0.4, 1.25), cu(h, -0.34, 1.05)); yield* talk(CS, HOLT, "I can't open the lock. It takes his password. And I am not allowed to ask a man I can't find.", 0.5);
    // 2. it slides across the floor and stops at your feet
    h.pose.activity = 'grab'; yield 0.35; held = false; drv.rotation.z = 0; const a = [drv.position.x, drv.position.z], b = [pc.x, pc.z - 0.75]; bus.emit('sound', 'cuff', h.x, h.z); cut(CS, b[0] + 1.1, 0.42, b[1] + 1.5, h.x, 0.7, h.z); yield tw8(CS, 0, 1, 1.0, (k) => { const q = easeOut(k); drv.position.set(a[0] + (b[0] - a[0]) * q, 1.0 * Math.max(0, 1 - k * 5) ** 2 + 0.02, a[1] + (b[1] - a[1]) * q); drv.rotation.y = q * 5; }); h.pose.activity = null; yield 0.4;
    on(CS, cu(pc, -0.45, 1.4), cu(pc, -0.38, 1.2)); yield* talk(CS, you(), 'You made a copy.', 0.15); on(CS, cu(h, 0.4, 1.35), cu(h, 0.34, 1.15)); yield* talk(CS, HOLT, "Of course I made a copy. I'm not an idiot. I want a name.", 0.35);
    pc.pose.activity = 'grab'; bus.emit('sound', 'ping', pc.x, pc.z); yield 0.3; drv.visible = false; pc.pose.activity = null; on(CS, two(pc, h, 1, 3.4, 1.5), two(pc, h, 1, 3.0, 1.5), 0.3); yield* talk(CS, HOLT, "You have until ten. I count fast.", 0.4);
    // 3. one, two
    r.mood = 'count'; on(CS, cu(h, 0.0, 1.5), cu(h, 0.0, 1.1), 0.5); CS.say(HOLT, 'One.'); bus.emit('sound', 'click'); yield 0.95; CS.say(HOLT, 'Two.'); bus.emit('sound', 'click'); yield 0.95; CS.say(HOLT, 'Nine.'); for (const c of ag) { lookAt(c, pc); c.pose.aim = true; } bus.emit('sound', 'reload', h.x, h.z); yield 0.55; r.mood = 'run'; lv.alarm.visible = true; bus.emit('sound', 'wanted', pc.x, pc.z); pc.yaw = -PI * 0.3; cut(CS, ...w3(0.3, 1.15, -10.35), pc.x + 0.6, 1.4, pc.z - 1.2); go(CS, pc, ...w2(0.4, -11.6), 6, 1); yield 0.5; CS.say(null);
  }, () => { drv.visible = false; for (const t of r.tgs) t.on = true; const [x, z] = w2(1.0, -11.8); P.spawnAt(x, z, -PI * 0.4); pc.floorRef = null; pc.weapon = P.equipped; if (C.run) C.run.mood = null; done(); });
}

// ================================================================ backwards through what's left of the door
export function leaveScene(C, done) {
  const P = G.player, pc = P.char, r = C.run, j = C.jeff(), v = C.truck(), lv = C.hall(), s = C.spot(), [bx, bz] = w2(...BAY); r.mood = 'crash'; for (const t of r.tgs) t.on = false; C.clearFoes(); C.frost(0); r.q.length = 0; lv.truckCol.on = lv.doorCol.on = false; Object.assign(v, { x: bx, z: bz, y: 0, yaw: PI, static: true, noEnter: true }); if (r.hole) r.hole.visible = true;
  G.cutscene.play('cold3', function* () {
    const CS = this; CS.tasks.push((dt) => { if (dt > 50 || !G.cutscene.active) return true; v.placeDriver(pc); pc.hidden = false; pc.pose.state = 'sit'; pc.pose.sitBlend = 1; placePassenger(j, v, 0); return false; }); pc.weapon = null; pc.pose.aim = false;
    track(CS, () => [...local(v, 0.1, 2.0, 3.6), ...local(v, 0, 1.65, 0.4)]); bus.emit('sound', 'door', v.x, v.z); yield 0.4; yield* talk(CS, J, 'You took AGES. I had four.', 0.1); CS.say(you(), 'Hold on.'); yield 0.6;
    const ag = [[-10, 0.4], [-17.4, 1.2], [-13, -1.4]].map(([x, z], i) => { const c = CS.spawnChar(FEDS[i + 1], ...w2(x, z), 0, fed(i + 1)); lookAt(c, v); c.weapon = 'pistol'; c.pose.aim = true; go(CS, c, ...w2(x * 0.5 - 7, 8), 5.4, 4); return c; }); void ag; bus.emit('sound', 'skid', v.x, v.z); cut(CS, ...w3(-10.4, 0.9, 16.6), bx, 1.4, bz); bus.emit('horn', v); track(CS, () => [...w3(-10.6, 0.8, 17.2), v.x, 1.5, v.z], 10);
    const back = tw8(CS, 0, 1, 1.35, (k) => { v.z = bz + 20 * easeIn(k); v.speed = -16 * k; v.vz = 16 * k; if (Math.random() < 0.6) G.weapons.smoke(v.x + rand(-1, 1), 0.3, v.z - 2.4, 0.8, false); }); yield until(back, 2);
    // the street: it comes out backwards, and turns round without stopping
    C.room(false); lv.group.visible = false; const yaw = Math.atan2(-s.n[0], -s.n[1]), q = [s.n[1], -s.n[0]], p = (o, t) => [s.x + s.n[0] * o + q[0] * t, s.z + s.n[1] * o + q[1] * t]; let t = 0; const R = C.goal(), a = R.along(Math.max(14, R.where(...p(14, 0)) + 16)), y1 = Math.atan2(a.dx, a.dz), turn = ((y1 - yaw + PI * 3) % (PI * 2)) - PI; [v.x, v.z] = p(-2, 0); v.y = 0; v.yaw = yaw; bus.emit('sound', 'crash3', ...p(0, 0)); CS.shake(0.14, 0.6); G.pad.shake(1, 0.8, 0.4); for (let i = 0; i < 18; i++) { const [x, z] = p(rand(0, 1.6), rand(-3, 3)); G.weapons.smoke(x, rand(0.4, 3.4), z, rand(0.9, 1.9), i % 3 === 0); if (i < 8) G.weapons.sparks(x, rand(0.5, 4), z, 8); }
    const cp = p(17, 7.5); track(CS, () => [cp[0], 1.0, cp[1], v.x, 1.5, v.z], 12); CS.say(J, 'THE OTHER WAY! WE\'RE GOING THE OTHER WAY!'); let hon = false; yield tw8(CS, 0, 1, 1.9, (k) => { t = k; const o = -2 + 14.5 * easeOut(Math.min(1, k * 1.25)), y = clamp((k - 0.35) / 0.6, 0, 1); [v.x, v.z] = p(o, 0); v.y = Math.max(0, G.map.groundY(v.x, v.z)); v.yaw = yaw + turn * ease(y); v.roll = Math.sin(y * PI) * 0.09 * Math.sign(turn || 1); if (y > 0 && y < 1) { if (!hon) { hon = true; bus.emit('sound', 'skid', v.x, v.z); } if (Math.random() < 0.7) G.weapons.smoke(v.x + rand(-1.6, 1.6), 0.3, v.z + rand(-1.6, 1.6), rand(0.7, 1.3), false); } }); void t; v.roll = 0; yield 0.2; CS.say(null);
  }, () => { v.roll = v.pitch = 0; if (C.run) C.run.mood = null; done(); });
}

// ================================================================ a magnet
export function liftScene(C, done) {
  const P = G.player, pc = P.char, r = C.run, j = r.j, v = r.truck; r.mood = 'lift'; r.q.length = 0; const R = r.route, rope = C.own(new THREE.Mesh((() => { const b = new GeoBuilder(); b.cyl(0, 0, 0, 0.05, 1, 8, 0x2a2c30, F.METAL); return b.build(); })(), MAT.city)), mag = C.own(new THREE.Mesh((() => { const b = new GeoBuilder(); b.cyl(0, 0, 0, 1.25, 0.42, 32, 0xf2c14e, F.METAL); b.cyl(0, -0.1, 0, 1.0, 0.1, 32, 0x3a3f48, F.METAL); b.cyl(0, 0.42, 0, 0.3, 0.5, 16, 0x3a3f48, F.METAL); for (let k = 0; k < 8; k++) { const a = k * PI / 4; b.box(Math.cos(a) * 1.24, 0.21, Math.sin(a) * 1.24, 0.2, 0.2, 0.2, k % 2 ? 0x1a1a1e : 0xf2c14e); } return b.build(); })(), MAT.city));
  if (pc.vehicle) P.exitVehicle(false); if (G.crew.get('jeffery') === j) G.crew.remove('jeffery', true); Object.assign(j, { brain: null, rideIn: null, vehicle: null }); for (const q of C.hunters()) G.vehicles.remove(q); C.clearFoes(); r.vehs = r.vehs.filter((q) => !q.removed); G.police.clear(); for (const p of r.scoops) C.scene.remove(p.m); r.scoops = [];
  Object.assign(v, { static: true, noEnter: true, vx: 0, vz: 0, pitch: 0, roll: 0 });
  G.cutscene.play('cold4', function* () {
    const CS = this, s0 = Math.max(6, Math.min(R.len - 150, R.where(v.x, v.z) - 40)), A = R.along(R.len - 70), D = [A.dx, A.dz], N = [-A.dz, A.dx], [lx, lz] = R.lane(R.len - 70), at = (t, o = 0) => [lx + D[0] * t + N[0] * o, lz + D[1] * t + N[1] * o], yaw = Math.atan2(D[0], D[1]); void s0; [v.x, v.z] = at(-70); v.yaw = yaw; v.y = Math.max(0, G.map.groundY(v.x, v.z));
    const h = CS.spawnCar('halcyon', ...at(-120, 0), yaw, 0xd4af37); h.y = 26; let up = false, drop = 11, sw = 0;
    CS.tasks.push((dt) => { if (dt > 50 || !G.cutscene.active) return true; h.rotor = (h.rotor || 0) + dt * 32; v.placeDriver(pc); pc.hidden = false; pc.pose.state = 'sit'; pc.pose.sitBlend = 1; placePassenger(j, v, 0); return false; });
    const hang = (dt) => { if (dt > 50 || !G.cutscene.active) return true; const [ax, ay, az] = local(h, 0, 0.4, 0); if (up) { sw += dt; v.x = ax; v.z = az; v.y = ay - drop - 2.95; v.yaw = h.yaw + Math.sin(sw * 0.7) * 0.1; v.pitch = Math.sin(sw * 1.3) * 0.05; v.roll = Math.sin(sw * 1.7) * 0.06; } const my = up ? v.y + 2.95 : ay - drop; mag.position.set(ax, my, az); rope.position.set(ax, my + 0.7, az); rope.scale.y = Math.max(0.1, ay - my - 0.7); return false; };
    // 1. down the road, five cars behind, something gold overhead
    const cars = [[-84, 0.6], [-93, -1.2], [-101, 1.6]].map(([t, o], i) => { const c = CS.spawnCar(i === 1 ? 'police' : 'suv', ...at(t, o), yaw, i === 1 ? 0xffffff : 0x0b0c10); c.siren = true; CS.driveAlong(c, [at(t, o), at(t + 40, o), at(t + 112 - i * 5, o)], 21, true); return c; }); void cars;
    CS.tasks.push(hang); CS.driveAlong(v, [at(-70), at(-30), at(40)], 21, false); const f1 = fly(CS, h, [[...at(-120), 0], [...at(-40), 0], [...at(35), 0]].map(([x, z], i) => [x, [26, 15.4, 14.4][i], z]), 5.0, { ei: false, eo: false }); track(CS, () => [...((p) => [p[0], 1.2, p[1]])(at((v.x - lx) * D[0] + (v.z - lz) * D[1] + 15, 5.4)), v.x, 3.6, v.z], 0); bus.emit('sound', 'whoosh'); yield 1.1; CS.say(J, 'There he is! Hi, Gustavo!'); yield 1.5;
    track(CS, () => { const q = local(v, 5.2, 4.4, 2.5); return [...q, v.x, 4.2, v.z]; }); yield until(f1, 2.2); void f1;
    // 2. clunk
    [h.x, h.z] = [v.x, v.z]; h.y = v.y + 2.95 + drop - 0.4; bus.emit('sound', 'crash1', v.x, v.z); bus.emit('sound', 'vault', v.x, v.z); CS.shake(0.13, 0.4); G.pad.shake(1, 0.6, 0.2); G.weapons.sparks(v.x, v.y + 3, v.z, 30); up = true; const y0 = h.y, g = [h.x, h.z]; r.mood = 'air';
    const f2 = fly(CS, h, [[...g, 0], [g[0] + D[0] * 26, g[1] + D[1] * 26, 1], [g[0] + D[0] * 70, g[1] + D[1] * 70, 2], [g[0] + D[0] * 150, g[1] + D[1] * 150, 3]].map(([x, z, i]) => [x, [y0, y0 + 9, y0 + 26, y0 + 42][i], z]), 9, { eo: false }); const lk = [g[0] + D[0] * 9 + N[0] * 8, g[1] + D[1] * 9 + N[1] * 8]; track(CS, () => [lk[0], 1.3, lk[1], v.x, v.y + 1.2, v.z]); yield 1.5;
    const o = CS.spawnChar(FEDS[2], g[0] - D[0] * 7 + N[0] * 3, g[1] - D[1] * 7 + N[1] * 3, yaw, fed(2)); lookAt(o, v); o.pose.activity = 'think'; on(CS, [o.x + D[0] * 2.2 + N[0] * 0.6, 1.5, o.z + D[1] * 2.2 + N[1] * 0.6, o.x, 1.62, o.z]); CS.say('FBI agent', "Sir? The ice cream truck is flying."); yield 1.5; CS.say(HOLT, 'Of course it is.'); yield 1.3;
    // 3. the cab
    track(CS, () => [...local(v, 0.9, 2.0, 3.3), ...local(v, -0.1, 1.62, 0.5)]); yield* talk(CS, J, "Don't look down.", 0.2); yield* talk(CS, you(), "I'm not looking down.", 0.25); yield* talk(CS, J, "I'm looking down!", 0.5); bus.emit('horn', v); yield 0.7; yield* talk(CS, J, 'Did you see him? Gustavo? What does he look like?', 0.1); yield* talk(CS, you(), 'The windows are tinted.', 0.3); track(CS, () => [h.x - D[0] * 30 + N[0] * 22, h.y - 4, h.z - D[1] * 30 + N[1] * 22, h.x, h.y - 7, h.z], 3); CS.say(null); yield 1.7; G.ui.fade(); yield 0.25;
  }, () => { mag.visible = rope.visible = false; v.hidden = true; v.pitch = v.roll = 0; r.mood = null; done(); });
}

// ================================================================ six drives and a name
export function drivesScene(C, done) {
  const P = G.player, pc = P.char, r = C.run, j = r.j, { A3, at, pt } = B2at(); r.mood = 'drives'; if (pc.vehicle) P.exitVehicle(false); const v = r.truck; if (v && !v.removed) { G.vehicles.remove(v); r.vehs = r.vehs.filter((q) => q !== v); } const { hl, R } = planOn(), SC = pt(0, -13.8); hl.show('decrypt', 0); R.pin(null); const st = C.stack(...A3(-0.2, 0.84, 1.1)); st.rotation.y = 0.1; Object.assign(j, { brain: null, rideIn: null, vehicle: null });
  G.cutscene.play('cold5', function* () {
    const CS = this; stand(j, ...at(-1.2, 2.5), PI); stand(pc, ...at(0.75, 2.8), PI); pc.weapon = null; pc.pose.activity = null; j.pose.activity = 'type';
    // 1. the password
    dolly(CS, [...A3(1.6, 1.25, -0.6), ...A3(-0.4, 0.95, 1.6)], [...A3(0.9, 1.55, -1.4), ...A3(-0.4, 1.2, 1.9)], 5, ease); yield 0.8; yield* talk(CS, J, 'All six. They still smell of fish.', 0.3); lookAt(pc, SC); lookAt(j, SC); on(CS, ots(pc, j, 0.5, 0.95)); yield* talk(CS, you(), "What's the password?", 0.2); j.pose.activity = null; face(j, pc); on(CS, cu(j, 0.45, 1.35), cu(j, 0.38, 1.15)); yield* talk(CS, J, "I can't tell you. It's a secret.", 0.4);
    lookAt(j, SC); j.pose.activity = 'type'; bus.emit('sound', 'click'); hl.show('decrypt', 0.1); on(CS, [...A3(1.2, 2.0, -2.0), ...A3(0, 3.8, -13.8)], [...A3(0.8, 2.2, -4.2), ...A3(0, 3.8, -13.8)], 0.3); yield 0.7; bus.emit('sound', 'wanted'); hl.show('decrypt', 0.2); yield* talk(CS, J, '...Equalix Two.', 0.15); bus.emit('sound', 'ping'); tw8(CS, 0.3, 1, 2.2, (k) => hl.show('decrypt', k)); r.mood = 'open'; yield 2.4;
    // 2. follow the money
    j.pose.activity = null; hl.show('meridian', 0); on(CS, [...A3(-0.7, 2.0, -0.9), ...A3(0, 3.8, -13.8)], [...A3(-0.4, 2.2, -2.4), ...A3(0, 3.8, -13.8)], 0.2); yield 0.4; yield* talk(CS, you(), 'Escrow seven. Fifty million, out to Meridian Private Trust. Three hours later, Whilliam makes bail.', 0.3);
    both(pc, j); on(CS, cu(j, -0.45, 1.35), cu(j, -0.36, 1.1), 0.25); yield* talk(CS, J, 'Escrow seven is MINE.', 0.4); on(CS, ots(j, pc, 0.5, 0.95)); yield* talk(CS, you(), 'You paid his bail.', 0.35); on(CS, cu(j, 0.42, 1.25), cu(j, 0.35, 1.05)); yield* talk(CS, J, "I paid his BAIL? I don't even send him a birthday card!", 0.35);
    // 3. somebody signed for it
    tw8(CS, 0.5, 1, 0.6, (k) => hl.show('meridian', k)); bus.emit('sound', 'vbolt'); r.mood = 'name'; lookAt(j, SC); lookAt(pc, SC); on(CS, [...A3(1.0, 2.4, -5.0), ...A3(1.4, 3.4, -13.8)], [...A3(1.4, 2.6, -7.2), ...A3(1.9, 3.2, -13.8)], 0.25); yield 1.2; yield* talk(CS, you(), 'It needed a signature.', 0.5); CS.say(null); on(CS, cu(j, 0.3, 1.35), cu(j, 0.22, 1.0), 0.18); yield 1.0; yield* talk(CS, J, 'Priya.', 0.7); yield* talk(CS, J, 'Nine years. I gave her the office with the window. I picked the view myself.', 0.6);
    face(pc, j); on(CS, cu(pc, -0.4, 1.35), cu(pc, -0.34, 1.15)); yield* talk(CS, you(), 'Holt has a copy. Same drives, same name, no password.', 0.25); face(j, pc); on(CS, ots(pc, j, 0.5, 0.9), ots(pc, j, 0.42, 0.72)); yield* talk(CS, J, 'How long would it take somebody to guess my password?', 0.4); yield* talk(CS, you(), 'We should hurry.', 0.4);
    // 4. mail
    bus.emit('sound', 'vhiss', ...at(-13, 13)); bus.emit('sound', 'thud', ...at(-13, 13)); R.mail(true); lookAt(j, pt(-13, 13)); lookAt(pc, pt(-13, 13)); on(CS, [...A3(-10.6, 1.8, 10.8), ...A3(-13, 1.3, 13.5)], [...A3(-12.0, 1.42, 12.0), ...A3(-13, 1.12, 13.5)], 0.5); yield 0.9; r.mood = 'end'; yield* talk(CS, you(), '"She is on the 6:40 Airport Express. One suitcase, no return ticket. Bring a parachute. G."', 0.35); R.mail(false); R.pin('mia'); hl.show('insider'); both(pc, j);
    on(CS, two(pc, j, -1, 3.0, 1.5), two(pc, j, -1, 2.5, 1.45), 0.25); yield* talk(CS, J, 'Bring her here. I want her to say it to my face.', 0.3); on(CS, ots(j, pc, 0.5, 0.95)); yield* talk(CS, you(), "Why do I need a parachute for a train?", 0.4); on(CS, cu(j, 0.45, 1.35), cu(j, 0.36, 1.1), 0.2); yield* talk(CS, J, "He's never been wrong yet.", 0.7); CS.say(null); G.ui.fade(); yield 0.25;
  }, () => { planOff(j, 'insider'); R.pin('mia'); if (C.run) C.run.mood = null; G.save.dirty(); done(); });
}
