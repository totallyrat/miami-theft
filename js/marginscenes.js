// The scenes of "Margin Call" (margin.js): what happens between the fights. Short lines, somebody always doing something.
import * as THREE from './three.js';
import { G, bus, rand, clamp } from './game.js';
import { HOLLOW } from './map.js';
import { P2 } from './hollow.js';
import { placePassenger } from './crew.js';
import { tower, T, T3, HATCH, LIFT } from './margintower.js';

const J = 'Jeffery Equalix', HOLT = 'Agent Holt', RECEPTION = 'Reception', PI = Math.PI;
const HOLT_LOOK = { paint: [0.36, 0.37, 0.4], paint2: [0.2, 0.2, 0.23], skin: [0.72, 0.53, 0.4] };
const { dolly, track, cut, glide, talk, until, tw8, go, fly, local, ease, easeIn, easeOut, fed, FEDS, you } = P2;

// ---------------------------------------------------------------- where the camera goes when people talk
export const face = (a, b) => { a.yaw = Math.atan2(b.x - a.x, b.z - a.z); };
export const both = (a, b) => { face(a, b); face(b, a); };
export const cu = (c, side = 0.5, d = 1.5, up = 0) => { const f = [Math.sin(c.yaw), Math.cos(c.yaw)]; return [c.x + f[0] * d + f[1] * side, c.y + 1.62 + up, c.z + f[1] * d - f[0] * side, c.x, c.y + 1.53, c.z]; };            // his face, from in front
export const ots = (a, b, side = 0.5, back = 0.95) => { side *= 1.55; const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, x = dx / l, z = dz / l; return [a.x - x * back - z * side, a.y + 1.72, a.z - z * back + x * side, b.x, b.y + 1.52, b.z]; }; // over a's shoulder at b
export const two = (a, b, side = 1, d = 3, h = 1.5) => { const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, y = (a.y + b.y) / 2; return [mx - dz / l * d * side, y + h, mz + dx / l * d * side, mx, y + 1.35, mz]; };
// a shot that keeps creeping in
export const on = (CS, a, b, sp = 0.3) => { cut(CS, ...a); if (b) glide(CS, ...b, sp); };
export const stand = (c, x, z, yaw, y = 0) => { Object.assign(c, { x, z, y, yaw, vx: 0, vz: 0, vy: 0, hidden: false }); c.pose.state = 'stand'; c.pose.sitBlend = 0; c.pose.aim = false; };
function sign(txt, w, h, col, bg) { const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * h / w); const x = c.getContext('2d'); if (bg) { x.fillStyle = bg; x.fillRect(0, 0, 512, c.height); } x.fillStyle = col; x.font = `700 ${Math.round(c.height * 0.72)}px Oswald, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, 256, c.height * 0.54); return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: !bg })); }

// ================================================================ 1: "Nobody got flowers"
export function openScene(M, done) {
  const H = tower(), P = G.player, pc = P.char, r = M.run, j = r.j, PY = M.PY, z1 = H.D / 2 - 0.65; r.mood = 'office'; let sg = null, cp = null;
  const inside = () => { const fl = M.penthouse(); M.put(j, ...T(-2.2, z1 - 2.15), H.yaw, fl); M.put(pc, ...T(-4.8, 8.6), H.yaw, fl); pc.weapon = null; return fl; };
  G.cutscene.play('margin1', function* () {
    const CS = this, q = G.map.nearestRoad(...T(0, H.D / 2 + 12)), e = q.edge; let n = [-e.dz, e.dx]; if (n[0] * (H.cx - q.x) + n[1] * (H.cz - q.z) < 0) n = [-n[0], -n[1]]; const k = e.w / 2 - 1.5, yaw = Math.atan2(e.dx, e.dz), at = (t, o = k) => [q.x + e.dx * t + n[0] * o, q.z + e.dz * t + n[1] * o];
    // 1. down in the street: the cars
    pc.hidden = true; const cars = [['suv', -8], ['suv', 0], ['van', 8.6]].map(([ty, t], i) => CS.spawnCar(ty, ...at(t), yaw, i < 2 ? 0x0b0c10 : 0xf4f0e6)), van = cars[2]; sg = sign('FLOWERS', 2.6, 0.6, '#c4486a'); sg.position.set(van.x - n[0] * 1.04, 1.5, van.z - n[1] * 1.04); sg.rotation.y = Math.atan2(-n[0], -n[1]); M.scene.add(sg);
    const a = at(-14, k - 3.4); dolly(CS, [a[0], 0.7, a[1], ...T3(0, 60, 0)], [a[0] + e.dx * 3, 0.9, a[1] + e.dz * 3, ...T3(0, 120, 0)], 5.4, ease); yield 0.9;
    yield* talk(CS, J, "Eleven o'clock. One car.", 0.7);
    const b = at(-5, k - 4.6), c = at(3, k - 4.2); dolly(CS, [b[0], 1.35, b[1], ...((p) => [p[0], 1.0, p[1]])(at(-5))], [c[0], 1.35, c[1], ...((p) => [p[0], 1.0, p[1]])(at(4))], 5.6, ease);
    yield* talk(CS, J, 'Noon. Two cars. The people in the first one had lunch in it.', 0.4);
    const d = at(11, k - 5); on(CS, [d[0], 1.4, d[1], van.x, 1.3, van.z], [d[0] - e.dx * 0.8 + n[0] * 0.9, 1.4, d[1] - e.dz * 0.8 + n[1] * 0.9, van.x, 1.35, van.z], 0.25);
    yield* talk(CS, J, 'Three o\'clock, a van that says FLOWERS. Eight people got out of it.', 0.5);
    // 2. two hundred and fifty metres up, at the telescope
    M.scene.remove(sg); sg = null; pc.hidden = false; inside(); for (const v of cars) v.hidden = true; j.pose.activity = 'think';
    on(CS, [...T3(0.6, PY + 1.35, z1 - 0.7), ...T3(-2.2, PY + 1.5, z1 - 2.2)], [...T3(0.2, PY + 1.4, z1 - 0.8), ...T3(-2.2, PY + 1.52, z1 - 2.2)], 0.2);
    yield* talk(CS, J, 'Nobody got flowers.', 0.5); j.pose.activity = null;
    const w = go(CS, pc, ...T(-3.6, z1 - 4.9), 1.7, 7); on(CS, [...T3(1.7, PY + 1.6, z1 - 0.9), ...T3(-3.0, PY + 1.25, z1 - 3.7)], [...T3(1.0, PY + 1.6, z1 - 1.0), ...T3(-3.0, PY + 1.3, z1 - 3.7)], 0.22);
    yield* talk(CS, you(), "Maybe they're here for somebody else.", 0); yield until(w, 3); face(pc, j); face(j, pc);
    on(CS, ots(pc, j, 0.5, 0.9), ots(pc, j, 0.42, 0.75)); yield* talk(CS, J, "It's my building. There isn't anybody else.", 0.35);
    // 3. the desk buzzes
    bus.emit('sound', 'ping'); face(j, { x: T(0, z1 - 7)[0], z: T(0, z1 - 7)[1] }); face(pc, { x: T(0, z1 - 7)[0], z: T(0, z1 - 7)[1] }); on(CS, [...T3(1.0, PY + 1.5, z1 - 1.7), ...T3(-3.0, PY + 1.3, z1 - 3.7)], [...T3(0.6, PY + 1.5, z1 - 1.9), ...T3(-3.0, PY + 1.32, z1 - 3.7)], 0.25);
    yield* talk(CS, RECEPTION, "Mr. Equalix? There's an Agent Holt down here, from the FBI. No appointment.", 0.15);
    on(CS, cu(j, -0.5, 1.4), cu(j, -0.4, 1.2)); yield* talk(CS, J, "Tell them I'm in a meeting.", 0.15); on(CS, cu(pc, 0.5, 1.5), cu(pc, 0.4, 1.3)); yield* talk(CS, RECEPTION, "They say they'd like to join it.", 0.5);
    // 4. something comes up outside the window
    cp = CS.spawnCar('heli', ...T(-0.6, z1 + 17), PI, 0x16233d); cp.y = PY - 26; CS.tasks.push((dt) => { if (dt > 50 || cp.removed) return true; cp.rotor = (cp.rotor || 0) + dt * 32; cp.yaw = H.yaw + PI + Math.sin(G.t * 0.7) * 0.05; cp.roll = Math.sin(G.t * 0.9) * 0.04; if (cp.y > PY - 5) { const [lx, ly, lz] = local(cp, 0, 0.3, 2.7); G.hollow.aimBeam([lx, ly, lz], T3(-6.5, PY + 0.6, z1 - 3)); } return false; });
    face(j, cp); face(pc, cp); tw8(CS, 0, 1, 3.4, (u) => { cp.y = PY - 26 + 28.5 * easeOut(u); }); on(CS, [...T3(-1.2, PY + 1.45, z1 - 6.0), ...T3(-1.5, PY + 1.9, z1 + 8)], [...T3(-1.2, PY + 1.5, z1 - 5.0), ...T3(-1.4, PY + 2.2, z1 + 8)], 0.3); CS.shake(0.03, 3.2); yield 2.2;
    yield* talk(CS, HOLT, 'Mr. Equalix. This is the FBI. Please step away from the telescope.', 0.45);
    on(CS, cu(j, 0.55, 1.35), cu(j, 0.45, 1.15)); yield* talk(CS, J, "...They're very polite.", 0.35);
    // 5. the elevator
    bus.emit('sound', 'elevator'); on(CS, [...T3(0.4, PY + 1.6, -9.5), ...T3(0, PY + 1.5, -19)], [...T3(0.2, PY + 1.55, -11.5), ...T3(0, PY + 1.5, -19)], 0.5); yield 1.3; both(pc, j);
    on(CS, ots(pc, j, 0.5, 0.9)); j.pose.activity = 'point'; yield* talk(CS, J, 'I need two minutes with my safe.', 0.1); j.pose.activity = null; pc.weapon = 'smg'; bus.emit('sound', 'reload'); on(CS, cu(pc, 0.45, 1.35), cu(pc, 0.35, 1.1), 0.5); yield* talk(CS, you(), "You've got one.", 0.35); CS.say(null);
  }, () => { if (sg) M.scene.remove(sg); if (G.hollow.cone) G.hollow.cone.visible = false; pc.hidden = false; if (M.run) M.run.mood = null; done(); });
}

// ================================================================ 2: the safe
export function safeScene(M, done) {
  const H = tower(), P = G.player, pc = P.char, r = M.run, j = r.j, PY = M.PY, z1 = H.D / 2 - 0.65, fl = M.penthouse(), [sx, sz] = M.safe.at; r.mood = 'empty';
  G.cutscene.play('margin2', function* () {
    const CS = this, s = M.safe, SG = s.g.position; M.clearFoes(); M.put(j, ...T(sx, sz - 1.15), H.yaw, fl); M.put(pc, ...T(sx - 1.5, sz - 2.1), H.yaw, fl); pc.weapon = 'smg'; j.pose.handsUp = false; face(pc, { x: SG.x, z: SG.z }); j.pose.activity = 'kneel';
    // 1. from inside the safe: the door opens on his face
    bus.emit('sound', 'vwheel', SG.x, SG.z); cut(CS, ...T3(sx + 0.1, PY + 1.1, sz + 0.16), ...T3(sx, PY + 1.45, sz - 1.2)); yield 0.9; bus.emit('sound', 'vbolt', SG.x, SG.z); yield 0.4; bus.emit('sound', 'door', SG.x, SG.z); tw8(CS, 0, 1, 1.5, (k) => { s.hinge.rotation.y = -2.0 * ease(k); }); yield 1.0; j.pose.activity = null; yield 1.3;
    yield* talk(CS, J, "It's empty.", 0.7);
    on(CS, [...T3(sx + 1.7, PY + 1.6, sz - 2.6), ...T3(sx - 0.2, PY + 1.1, sz - 0.3)], [...T3(sx + 1.5, PY + 1.55, sz - 2.4), ...T3(sx - 0.2, PY + 1.05, sz - 0.3)], 0.25); yield* talk(CS, you(), 'What was in it?', 0.2);
    both(j, pc); on(CS, ots(pc, j, 0.5, 0.9), ots(pc, j, 0.42, 0.7), 0.3); yield* talk(CS, J, 'Six hard drives. Everything I own is on them. Everything I know about everybody else is on them too.', 0.2);
    on(CS, cu(pc, 0.5, 1.5)); yield* talk(CS, you(), 'So the FBI has them.', 0.15);
    on(CS, cu(j, -0.45, 1.4), cu(j, -0.35, 1.2)); yield* talk(CS, J, "The FBI got here five minutes ago. That's a safe that takes ten.", 0.55);
    on(CS, ots(j, pc, 0.5, 0.9)); yield* talk(CS, you(), 'Who has the code?', 0.15); on(CS, cu(j, 0.45, 1.35)); j.pose.activity = 'shrug'; yield* talk(CS, J, "Nobody! It's my birthday.", 0.35); j.pose.activity = null;
    on(CS, cu(pc, -0.45, 1.4), cu(pc, -0.4, 1.25)); yield* talk(CS, you(), 'Jeffery. You rent a billboard for your birthday.', 0.7); on(CS, cu(j, 0.4, 1.2), cu(j, 0.35, 1.1), 0.2); yield* talk(CS, J, "...It's a very tasteful billboard.", 0.4);
    // 2. no way up, no way down
    bus.emit('sound', 'elevator'); const el = { x: T(0, -18)[0], z: T(0, -18)[1] }; face(j, el); face(pc, el); on(CS, [...T3(sx + 0.8, PY + 1.6, sz + 0.2), ...T3(0, PY + 1.4, -16)], [...T3(sx + 0.7, PY + 1.6, sz - 0.1), ...T3(0, PY + 1.4, -16)], 0.3); yield 0.7;
    yield* talk(CS, J, "The roof's full of them. The lobby's full of them. That leaves the window cleaners.", 0.2); both(j, pc); on(CS, ots(j, pc, -0.5, 0.95)); yield* talk(CS, you(), 'The what?', 0.1);
    on(CS, ots(pc, j, -0.5, 0.95), ots(pc, j, -0.42, 0.8)); yield* talk(CS, J, "Floor sixty. They've been doing my windows for eleven years. I pay them not to finish. I like having people around.", 0.35);
    // 3. behind the statue
    const st = T(9.0, z1 - 2.5), a = go(CS, j, ...st, 4.6, 4), b = go(CS, pc, ...T(7.6, z1 - 3.4), 4.6, 4); on(CS, [...T3(5.0, PY + 1.7, z1 - 6.4), ...T3(9.8, PY + 1.3, z1 - 2)], [...T3(5.4, PY + 1.65, z1 - 6), ...T3(9.9, PY + 1.3, z1 - 2)], 0.3); yield 0.4;
    yield* talk(CS, J, "There's a staircase behind my statue.", 0); yield until(() => a() && b(), 2); j.yaw = Math.atan2(T(10.4, z1 - 1.8)[0] - j.x, T(10.4, z1 - 1.8)[1] - j.z); face(pc, j); j.pose.activity = 'point'; bus.emit('sound', 'vault', j.x, j.z); CS.shake(0.03, 0.8); yield* talk(CS, you(), 'Of course there is.', 0.35); j.pose.activity = null; CS.say(null); G.ui.fade(); yield 0.3;
  }, () => { M.safe.hinge.rotation.y = -2.0; if (M.run) M.run.mood = null; done(); });
}

// ================================================================ 3: out of the window
export function boardScene(M, done) {
  const H = tower(), P = G.player, pc = P.char, r = M.run, j = r.j, FY = M.FY, fl = M.trading(), x0 = -(H.W / 2 - 0.65); r.mood = 'floor2'; let cp = null;
  G.cutscene.play('margin3', function* () {
    const CS = this, L = M.L; M.clearFoes(); M.put(pc, ...T(x0 + 1.5, HATCH - 0.7), -PI / 2, fl); M.put(j, ...T(x0 + 1.4, HATCH + 0.7), -PI / 2, fl); pc.weapon = null; M.liftAt(FY - 0.05);
    // 1. looking down
    bus.emit('sound', 'door'); on(CS, [...T3(x0 + 4.4, FY + 1.75, HATCH + 1.6), ...T3(x0, FY + 1.25, HATCH)], [...T3(x0 + 3.5, FY + 1.75, HATCH + 1.1), ...T3(x0, FY + 1.1, HATCH)], 0.35); yield 0.6; yield* talk(CS, you(), "That's a long way down.", 0.2); both(j, pc);
    on(CS, ots(pc, j, 0.5, 0.95), ots(pc, j, 0.42, 0.8)); yield* talk(CS, J, 'Two hundred and fifty metres. I had it measured for the brochure.', 0.25);
    // 2. aboard: the two of them on a plank, a very big tower and the whole of the west
    G.ui.fade(); M.board(); L.board(pc, 0.1, 0, -0.9); L.board(j, 0.15, 0, 0.7); L.place(0); let v = 0, to = 0; CS.tasks.push((dt) => { if (dt > 50 || !G.cutscene.active) return true; v += (to - v) * Math.min(1, dt * 3); L.y -= v * dt; L.roll = Math.sin(G.t * 1.3) * 0.012; for (const c of M.lm.cables) c.scale.y = Math.max(0.1, 262 - L.y - 2.6); L.place(dt); return false; });
    pc.yaw = 0; j.yaw = PI; dolly(CS, [L.x - 15, L.y + 6, L.z - 15, L.x, L.y + 0.5, L.z], [L.x - 11, L.y + 2.6, L.z - 9, L.x, L.y + 0.9, L.z], 4.6, ease); yield 0.9; yield* talk(CS, J, 'You press the green one.', 0.1); bus.emit('sound', 'click'); yield 0.35; bus.emit('sound', 'rattle', L.x, L.z); to = 1.5; CS.shake(0.05, 0.3); yield 0.9;
    j.pose.activity = 'shrug'; track(CS, () => { const f = cu(j, 0.6, 1.5); return f; }, 0); yield* talk(CS, J, 'You see? Perfectly civilised.', 0.05); j.pose.activity = null;
    // 3. and there it is again
    cp = CS.spawnCar('heli', L.x - 46, L.z + 44, 0, 0x16233d); cp.y = L.y - 6; let u = 0; CS.tasks.push((dt) => { if (dt > 50 || cp.removed) return true; u = Math.min(1, u + dt / 2.6); const k = easeOut(u); cp.x = L.x - 46 + 19 * k; cp.z = L.z + 44 - 32 * k; cp.y = L.y - 6 + 9 * k; cp.yaw = Math.atan2(L.x - cp.x, L.z - cp.z) + 0.3; cp.roll = -0.25 * (1 - k); cp.rotor = (cp.rotor || 0) + dt * 32; const [a, b, c] = local(cp, 0, 0.35, 2.7); G.hollow.aimBeam([a, b, c], [L.x, L.y + 1, L.z]); return false; });
    face(j, { x: L.x - 30, z: L.z + 14 }); face(pc, { x: L.x - 30, z: L.z + 14 }); track(CS, () => [L.x + 1.1, L.y + 1.95, L.z - 3.5, L.x - 5, L.y + 1.5, L.z + 6], 0); CS.shake(0.04, 2.6); yield 2.3; pc.weapon = 'smg'; CS.say(null); bus.emit('sound', 'reload'); yield 0.5;
  }, () => { if (G.hollow.cone) G.hollow.cone.visible = false; j.pose.activity = null; if (M.run) M.run.mood = null; done(); });
}

// ================================================================ 4: the red part
export function fallScene(M, done) {
  const P = G.player, pc = P.char, r = M.run, j = r.j; r.mood = 'stuck';
  G.cutscene.play('margin4', function* () {
    const CS = this, L = M.L, cl = M.lm.clutch; for (const q of r.rides) { if (q.m) M.scene.remove(q.m); G.npc.remove(q.c); } r.rides = []; for (const c of r.chars) if (!c.removed) G.npc.remove(c); r.chars = []; if (r.cp5) { r.cp5.y += 60; r.cp5.x -= 60; } if (G.hollow.cone) G.hollow.cone.visible = false;
    if (!L.has(pc)) L.board(pc, 0, 0, 0); L.board(j, 0.25, 0, 0.9); L.board(pc, 0.15, 0, -0.7); if (L.y > 96 || L.y < 60) L.y = 88; L.pitch = 0.15; L.roll = 0; L.place(0); pc.pose.aim = false; pc.weapon = null; j.sneaking = false; both(j, pc);
    const spark = (n = 14) => { const [x, y, z] = L.world(0, 1.84, LIFT.len / 2 - 0.42); G.weapons.sparks(x, y, z, n); }; let v = 0, st = 0;
    CS.tasks.push((dt) => {
      if (dt > 50 || !G.cutscene.active) return true; for (const c of M.lm.cables) c.scale.y = Math.max(0.1, 262 - L.y - 2.6);
      if (st === 1) { v += 11.5 * dt; L.pitch *= 1 - Math.min(1, dt * 3); L.roll = Math.sin(G.t * 9) * 0.03; for (let i = 0; i < 2; i++) G.weapons.emit(L.x + rand(-3, 1), L.y - 9, L.z + rand(-5, 5), 0, 6, 0, 0.5, 0.05, 1, 1, 1, 0.35, 0, 0); }
      if (st === 2) { const d = Math.max(0.05, L.y - 0.34); v = Math.max(0.7, v - v * v / (2 * d) * dt * 1.02); for (const s of [-1, 1]) { const [x, y, z] = L.world(1.2, 0.4, s * 3.3); G.weapons.sparks(x, y, z, 3); if (Math.random() < 0.4) G.weapons.smoke(x, y, z, 0.7, false); } if (L.y < 0.36) { st = 3; v = 0; L.y = 0.34; } }
      if (st === 1 || st === 2) L.y = Math.max(0.34, L.y - v * dt); L.place(dt); const up = st === 1 ? clamp(v / 26, 0, 0.35) : 0; for (const c of [pc, j]) if (up && c.deck) { c.y += up; c.pose.activity = 'wave'; } return false;
    });
    // 1. nothing. For a moment
    track(CS, () => { const [x, y, z] = L.world(-0.75, 1.75, 1.9); return [x, y, z, ...L.world(0, 1.84, LIFT.len / 2 - 0.42)]; }); spark(40); bus.emit('sound', 'crash1', L.x, L.z); CS.shake(0.06, 0.4); yield 0.7;
    track(CS, () => two(pc, j, 1, 2.6, 1.55).map((q, i) => (i === 0 ? L.x - 2.7 : q))); yield 0.5; yield* talk(CS, J, "Nothing's happening.", 0.55); bus.emit('sound', 'rattle', L.x, L.z); cl.visible = false; spark(30); yield 0.35;
    // 2. and then it does
    st = 1; r.mood = 'fall'; bus.emit('sound', 'whoosh'); G.pad.shake(1, 0.8, 3); track(CS, () => [L.x - 5.2, L.y - 7.5, L.z - 5.6, L.x, L.y + 0.8, L.z]); CS.shake(0.05, 3.4); yield 0.8; CS.say(J, 'I REGRET THIS! I REGRET THIS!'); yield 0.9;
    track(CS, () => [L.x - 0.9, L.y + 2.2, L.z - 2.9, j.x + 0.1, L.y + 1.5, j.z]); yield 0.75; CS.say(you(), 'THE LEVER! PULL THE LEVER!'); yield () => L.y < 27 || st > 1; bus.emit('sound', 'crash2', L.x, L.z);
    // 3. the brakes: from the street, looking up at what's coming
    st = 2; j.pose.activity = 'grab'; pc.pose.activity = null; cut(CS, L.x - 6.5, 0.55, L.z - 7.5, L.x, 13, L.z); track(CS, () => [L.x - 6.5, 0.55, L.z - 7.5, L.x, Math.min(16, L.y + 1.2), L.z], 9); CS.shake(0.1, 1.6); yield until(() => st === 3, 4); st = 3; L.y = 0.34; CS.shake(0.22, 0.5); G.pad.shake(1, 1, 0.3); bus.emit('sound', 'thud', L.x, L.z); bus.emit('sound', 'vhiss', L.x, L.z); for (let i = 0; i < 16; i++) G.weapons.smoke(L.x + rand(-2, 1), 0.3, L.z + rand(-4.4, 4.4), rand(0.9, 1.7), false); r.mood = 'stuck'; pc.pose.activity = j.pose.activity = null; for (const c of [pc, j]) c.deck && (c.deck.y = 0); yield 1.5;
    // 4. quiet
    both(j, pc); cut(CS, ...two(pc, j, 1, 2.7, 1.45).map((q, i) => (i === 0 ? L.x - 3.4 : q))); yield 0.6; yield* talk(CS, J, 'Are we dead?', 0.35); on(CS, ots(j, pc, 0.45, 0.8)); yield* talk(CS, you(), "We're on Fifth Avenue.", 0.5); on(CS, ots(pc, j, -0.45, 0.8), ots(pc, j, -0.4, 0.65)); yield* talk(CS, J, "That isn't an answer.", 0.4); bus.emit('sound', 'wanted');
    const car = M.coupe(); face(j, car); face(pc, car); j.pose.activity = 'point'; const A = Math.atan2(L.x - car.x, L.z - car.z), near = (a, d, y) => [car.x + Math.sin(A + a) * d, y, car.z + Math.cos(A + a) * d, car.x, 0.75, car.z]; on(CS, near(0.55, 6.4, 1.15), near(0.2, 5.4, 0.95), 0.4); yield* talk(CS, J, "That's my car. The keys are in it. They're always in it.", 0.2); CS.say(null);
  }, () => { j.pose.activity = pc.pose.activity = null; M.lm.clutch.visible = false; if (M.run) M.run.mood = null; done(); });
}

// ================================================================ 5: the beach, the sign, the swamp
export function flightScene(M, done) {
  const P = G.player, pc = P.char, r = M.run, j = r.j, H = tower(), hl = G.hollow, h = M.heliAt(), lv = hl.ensure(), S = hl.S, B1 = P2.B1, { PADC, PADH, PADTOP, DEEP, UP, HPAD, setDoors, lw, ELEV } = P2, HX = HOLLOW.x, HZ = HOLLOW.z, BX = h.x, BZ = h.z; r.mood = 'beach';
  const pv = pc.vehicle; if (pv) P.exitVehicle(false); if (G.crew.get('jeffery') === j) G.crew.remove('jeffery', true); Object.assign(j, { brain: null, rideIn: null, vehicle: null }); for (const c of r.chars) if (!c.removed) G.npc.remove(c); r.chars = []; for (const v of r.vehs) if (v.type === 'suv' && !v.removed) G.vehicles.remove(v); hl.heli = h; G.police.clear(); G.R.hour = Math.max(G.R.hour, 18.75);
  let seated = false, spin = 0.5, dust = 0; const sit = () => { if (!seated || h.removed) return; h.placeDriver(j); j.pose.state = 'sit'; j.pose.sitBlend = 1; j.hidden = false; placePassenger(pc, h, 0); pc.hidden = false; };
  const cone = () => { if (hl.cone) hl.cone.visible = false; };
  G.cutscene.play('margin5', function* () {
    const CS = this; for (const m of S.padLights) m.visible = false; CS.tasks.push((dt) => { if (dt > 50) return true; h.rotor = (h.rotor || 0) + dt * spin * 32; sit(); if (spin > 0.4 && h.y < 12 && h.x < 4500 && (dust -= dt) < 0) { dust = 0.09; const a = rand(0, 6.28), d = rand(3, 8); G.weapons.smoke(h.x + Math.cos(a) * d, 0.3, h.z + Math.sin(a) * d, rand(1, 1.8), false); } return false; });
    // 1. running for it, the rotor already going
    const [dx, dz] = h.doorPos(1); stand(pc, BX - 5, BZ + 19, PI); stand(j, BX - 7.5, BZ + 17.4, PI); pc.weapon = null; pc.pose.activity = j.pose.activity = null; const gj = go(CS, j, dx - 0.6, dz + 1.2, 5.6, 5), gp = go(CS, pc, dx + 1.7, dz + 1.7, 5.4, 5);
    const cars = [['suv', -46, 30, -19, 19.5], ['police', -52, 2, -20, 3], ['police', -40, 48, -9, 26]].map(([ty, ax, az, bx, bz]) => { const v = CS.spawnCar(ty, BX + ax, BZ + az, Math.atan2(bx - ax, bz - az), ty === 'suv' ? 0x0b0c10 : 0xffffff); v.siren = true; return CS.driveAlong(v, [[BX + ax, BZ + az], [BX + (ax + bx) / 2, BZ + (az + bz) / 2], [BX + bx, BZ + bz]], 17, true); });
    on(CS, [BX + 9, 1.1, BZ - 8, BX - 4, 1.9, BZ + 10], [BX + 7.5, 1.3, BZ - 7, BX - 4, 1.7, BZ + 8], 0.35); yield 0.7; yield* talk(CS, J, "Don't stop! And mind the paint!", 0); yield gj; yield gp; yield until(() => cars.every((f) => f()), 3);
    // 2. Holt. No gun, no hurry
    const [hx, hz] = [BX - 13, BZ + 13], ho = CS.spawnChar(FEDS[0], hx, hz, 0, HOLT_LOOK); face(ho, j); face(j, ho); face(pc, ho); const ag = [[-17.6, 14.8], [-10.6, 17.8], [-17, 10.6]].map(([x, z], i) => { const c = CS.spawnChar(FEDS[i + 2], BX + x, BZ + z, 0, fed(i + 2)); face(c, j); c.weapon = 'pistol'; c.pose.aim = true; return c; });
    on(CS, [hx - 1.5, 1.5, hz + 2.8, h.x - 1, 1.7, h.z], [hx - 1.2, 1.55, hz + 2.3, h.x - 1, 1.7, h.z], 0.25); yield 0.6; yield* talk(CS, HOLT, "Put those down. Nobody's shooting anybody on a beach.", 0.2); for (const c of ag) c.pose.aim = false;
    on(CS, cu(ho, 0.5, 1.6), cu(ho, 0.4, 1.35), 0.3); yield* talk(CS, HOLT, "Mr. Equalix. Come and sit in my car. It's quiet. We'll talk.", 0.2);
    on(CS, cu(j, -0.5, 1.5), cu(j, -0.4, 1.3)); yield* talk(CS, J, "I've seen your car! There's lunch in it!", 0.3);
    on(CS, cu(ho, 0.25, 1.15), cu(ho, 0.2, 1.0), 0.2); yield* talk(CS, HOLT, "If you fly away, I have to come after you. That's all right. I've got time.", 0.25);
    on(CS, cu(j, 0.4, 1.3), cu(j, 0.3, 1.1)); yield* talk(CS, J, 'Somebody robbed me this morning! Before you did! Why don\'t you go and arrest THEM?', 0.1); seated = true; sit(); tw8(CS, 0.5, 1, 1.5, (k) => { spin = k; });
    on(CS, cu(ho, -0.45, 1.3), cu(ho, -0.35, 1.05), 0.2); yield 0.5; yield* talk(CS, HOLT, '...Before we did?', 0.3); CS.say(null);
    // 3. up, over him, and out over the bay
    r.mood = 'fly'; const up = tw8(CS, 0, 1, 3.4, (k) => { h.y = 17 * easeIn(k); h.pitch = -0.05 * Math.sin(k * PI); h.roll = 0.03 * Math.sin(k * 6); }); on(CS, [hx - 2.4, 0.8, hz + 2.6, h.x, 4, h.z], [hx - 2.8, 0.9, hz + 3, h.x, 13, h.z], 0.9); yield up;
    let view = (v) => { const f = [Math.sin(v.yaw), Math.cos(v.yaw)], s = [f[1], -f[0]]; return [v.x - f[0] * 21 + s[0] * 8, v.y + 5.5, v.z - f[1] * 21 + s[1] * 8, v.x + f[0] * 34, v.y - 4, v.z + f[1] * 34, 3]; }; const cabJ = (v) => [...local(v, -0.12, 1.64, 2.42), ...local(v, 0.34, 1.62, 0.5)], cabP = (v) => [...local(v, 0.12, 1.64, 2.42), ...local(v, -0.34, 1.62, 0.5)];
    const bay = fly(CS, h, [[h.x, 17, h.z], [h.x - 30, 26, h.z - 2], [h.x - 110, 42, h.z - 8], [h.x - 230, 56, h.z - 16], [h.x - 390, 64, h.z - 22], [h.x - 560, 70, h.z - 24]], 11, { eo: false, cam: (v) => view(v) }); yield 2.6; view = cabP; yield* talk(CS, you(), 'You can fly this?', 0.1); view = cabJ; yield* talk(CS, J, "I own it. It's basically the same thing.", 0.3); yield until(bay, 2);
    // 4. past his tower. Somebody finds the switch
    const R = 78, Y = 200, a0 = Math.atan2(h.z - H.cz, h.x - H.cx), arc = []; for (let i = 0; i <= 14; i++) { const a = a0 + i / 14 * 2; arc.push([H.cx + Math.cos(a) * R, Y + Math.sin(i / 14 * PI) * 6, H.cz + Math.sin(a) * R]); } [h.x, h.y, h.z] = arc[0]; h.yaw = Math.atan2(arc[1][0] - arc[0][0], arc[1][2] - arc[0][2]); r.mood = 'sign';
    const far = [H.cx + Math.cos(a0 + 0.9) * 190, 214, H.cz + Math.sin(a0 + 0.9) * 190]; view = (v) => [...far, (v.x + H.cx) / 2, 232, (v.z + H.cz) / 2]; const orbit = fly(CS, h, arc, 19, { ei: false, eo: false, cam: (v) => view(v) }), E = G.equalix, sm = E.signMat; yield 2.0;
    if (sm) for (const o of [0.25, 1, 0.15, 0.8, 0]) { sm.opacity = o; if (o < 0.5) bus.emit('sound', 'click'); yield 0.16 + Math.random() * 0.2; } bus.emit('sound', 'thud'); yield 0.9;
    view = cabJ; yield* talk(CS, J, 'They turned off my sign.', 0.5); view = cabP; yield* talk(CS, you(), "It's a sign, Jeffery.", 0.45); view = cabJ; yield* talk(CS, J, 'It was MY sign.', 0.6); view = (v) => [...far, (v.x + H.cx) / 2, 232, (v.z + H.cz) / 2]; yield 1.4;
    // 5. nothing at all, in every direction
    G.ui.fade(); r.mood = 'fly'; const gl = [[-1500, 82, 452], [-1700, 72, 466], [-1900, 62, 482], [-2080, 52, 500], [HX + 70, 44, HZ + 4]]; [h.x, h.y, h.z] = gl[0]; h.yaw = Math.atan2(gl[1][0] - gl[0][0], gl[1][2] - gl[0][2]); h.roll = 0;
    view = (v) => { const f = [Math.sin(v.yaw), Math.cos(v.yaw)], s = [f[1], -f[0]]; return [v.x + f[0] * 18 + s[0] * 4, v.y - 3.5, v.z + f[1] * 18 + s[1] * 4, v.x, v.y + 0.5, v.z, 4]; }; const fl = fly(CS, h, gl, 21, { ei: false, cam: (v) => view(v) }); yield 1.4; yield* talk(CS, you(), "There's nothing out here.", 0.2); view = cabJ; yield* talk(CS, J, 'In 1962 the government dug a hole out here, to sit out the end of the world. In 2009 I bought it. Gustavo did the paperwork.', 0.15);
    view = cabP; yield* talk(CS, you(), "Who's Gustavo?", 0.15); view = cabJ; yield* talk(CS, J, "I've never met him. He sends sandwiches.", 0.4); view = (v) => { const f = [Math.sin(v.yaw), Math.cos(v.yaw)], s = [f[1], -f[0]]; return [v.x - s[0] * 14 - f[0] * 14, v.y + 4, v.z - s[1] * 14 - f[1] * 14, v.x + f[0] * 20, v.y - 5, v.z + f[1] * 20]; }; yield until(fl, 9);
    // 6. down, and further down
    const [px, pz] = PADC; r.mood = 'hollow'; dolly(CS, [HX + 26, 62, HZ + 50, px, 0, pz], [px + 17, 3.6, pz + 19, px, 2.6, pz], 9, ease); yield fly(CS, h, [[h.x, h.y, h.z], [px + 14, 26, pz], [px, 17, pz]], 4, { ei: false }); for (let i = 0; i < 4; i++) { S.padLights[i].visible = true; bus.emit('sound', 'click'); yield 0.2; }
    yield tw8(CS, 0, 1, 3.8, (k) => { h.y = 17 - (17 - PADTOP) * easeOut(k); h.pitch *= 0.95; h.roll *= 0.95; }); h.y = PADTOP; h.pitch = h.roll = 0; tw8(CS, 1, 0.35, 2, (k) => { spin = k; }); yield 0.4; bus.emit('sound', 'vault'); let flash = true; CS.tasks.push((dt) => { if (dt > 50 || !flash) { S.beacons.visible = false; return true; } hl.blink += dt; S.beacons.visible = Math.floor(hl.blink * 5) % 2 === 0; return false; });
    cut(CS, px + PADH + 2.6, 4.8, pz + PADH + 3.2, px, -3, pz); glide(CS, px + PADH + 2.2, 5.6, pz + PADH + 2.6, px, -6, pz, 0.35); const sink = tw8(CS, 0, 1, 3.6, (k) => { S.pad.position.y = -DEEP * easeIn(k); h.y = S.pad.position.y + PADTOP; setDoors(S.padDoors, PADC, PADH, ease(clamp((k - 0.72) / 0.28, 0, 1))); }); yield 0.8; yield* talk(CS, J, 'Welcome to the Hollow.', 0); yield sink;
    flash = false; S.beacons.visible = false; S.pad.position.y = 0; setDoors(S.padDoors, PADC, PADH, 0); P.interior = lv.b1; hl.vis(); const lx = B1.ox + HPAD[0], lz = B1.oz + HPAD[1]; h.x = lx; h.z = lz; lv.b1.pad.position.y = UP; h.y = UP + PADTOP;
    cut(CS, lx + 17, 1.3, lz + 13, lx, 6.5, lz); glide(CS, lx + 15.5, 1.5, lz + 12, lx, 3.5, lz, 0.4); yield tw8(CS, 0, 1, 3.2, (k) => { lv.b1.pad.position.y = UP * (1 - easeOut(k)); h.y = lv.b1.pad.position.y + PADTOP; }); CS.shake(0.09, 0.45); bus.emit('sound', 'door'); for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) G.weapons.smoke(lx + a * (PADH - 0.6), 0.4, lz + b * (PADH - 0.6), 1.6, false); tw8(CS, 0.35, 0, 2, (k) => { spin = k; }); yield 0.7;
    seated = false; const [d1, e1] = h.doorPos(1), [d2, e2] = h.doorPos(-1); stand(j, d1, e1, h.yaw + PI / 2, PADTOP); stand(pc, d2, e2, h.yaw - PI / 2, PADTOP); const [ex, ez] = lw(B1, ELEV.b1[0] - 1.2, ELEV.b1[1]); go(CS, j, ex, ez - 0.6, 2.0, 14); go(CS, pc, ex - 0.4, ez + 0.8, 1.9, 14);
    on(CS, [h.x + 9, 2.1, h.z + 9, h.x + 2, 1.4, h.z], [h.x + 11, 2.2, h.z + 9.5, h.x + 7, 1.4, h.z + 3], 0.4); yield 0.5; yield* talk(CS, J, 'You see that? A perfect landing. Write that down somewhere.', 0.4); CS.say(null); G.ui.fade(); yield 0.35;
  }, () => {
    seated = false; cone(); S.beacons.visible = false; S.pad.position.y = 0; setDoors(S.padDoors, PADC, PADH, 0); for (const m of S.padLights) m.visible = true; lv.b1.pad.position.y = 0;
    Object.assign(h, { x: B1.ox + HPAD[0], z: B1.oz + HPAD[1], y: PADTOP, pitch: 0, roll: 0, static: true, keep: true, noEnter: false, vx: 0, vz: 0, vy: 0 }); hl.save().heli = 'hangar'; G.save.dirty(); P.interior = lv.b1; hl.vis();
    const [ex, ez] = lw(B1, ELEV.b1[0] - 1.2, ELEV.b1[1]); P.spawnAt(ex, ez, ELEV.b1[2]); pc.hidden = false; stand(j, ex - 0.2, ez - 1.2, ELEV.b1[2]); j.pose.activity = null; G.police.clear(); if (M.run) M.run.mood = null; done();
  });
}

// ================================================================ 6: the planning room
export function planScene(M, done) {
  const P = G.player, pc = P.char, r = M.run, j = r.j, hl = G.hollow, lv = hl.ensure(), b2 = lv.b2, R = b2.room, B2 = P2.B2, A3 = (x, y, z) => [B2.ox + x, y, B2.oz + z], at = (x, z) => [B2.ox + x, B2.oz + z], pt = (x, z) => ({ x: B2.ox + x, z: B2.oz + z }), SC = pt(0, -13.8), ME = [2.5, 3.2], JE = [-1.4, 3.0]; r.mood = 'dark';
  P.interior = b2; hl.vis(); R.lamps(0); R.rise(0); R.dome(false); hl.show('off'); hl.dim(0.72);
  G.cutscene.play('margin6', function* () {
    const CS = this; stand(pc, ...at(-0.8, 11.5), PI); stand(j, ...at(0.8, 11.5), PI); pc.pose.activity = j.pose.activity = null; pc.weapon = null; bus.emit('sound', 'elevator');
    // 1. dark. He claps
    on(CS, [...A3(0.5, 1.7, 6.4), ...A3(0, 1.45, 11.5)], [...A3(0.4, 1.7, 7.4), ...A3(0, 1.5, 11.5)], 0.25); yield 1.0; const clap = () => { j.pose.activity = 'celebrate'; bus.emit('sound', 'clap', j.x, j.z); }; clap(); yield 0.45; bus.emit('sound', 'clap', j.x, j.z); yield 0.5; j.pose.activity = null; yield 1.1; yield* talk(CS, you(), 'Is something supposed to happen?', 0.15); yield* talk(CS, J, "It's an old clap.", 0.25); clap(); yield 0.4; bus.emit('sound', 'clap', j.x, j.z); yield 0.4; j.pose.activity = null;
    // 2. ring by ring, and the city comes up out of the table
    r.mood = 'hollow'; cut(CS, ...A3(0.2, 1.7, 10.4), ...A3(0, 3.6, -4)); for (let i = 1; i <= 4; i++) { R.lamps(i); hl.dim(0.72 * (1 - i / 4)); bus.emit('sound', 'vbolt', B2.ox, B2.oz); CS.shake(0.015, 0.12); yield 0.55; } hl.dim(0);
    const wp = go(CS, pc, ...at(...ME), 1.7, 8), wj = go(CS, j, ...at(...JE), 1.7, 8); dolly(CS, [...A3(-6.5, 1.1, 6.4), ...A3(0, 1.1, -1)], [...A3(-3.6, 3.6, 5.6), ...A3(0, 0.7, -1.2)], 8.5, ease); bus.emit('sound', 'gatemotor', B2.ox, B2.oz); tw8(CS, 0, 1, 4.6, (k) => R.rise(ease(k))); yield 1.0; yield* talk(CS, J, 'The Planning Room. Nobody has ever planned anything in it.', 0.4); yield until(() => wp() && wj(), 4); both(pc, j);
    on(CS, ots(j, pc, 0.5, 0.95)); yield* talk(CS, you(), 'So what do you do in here?', 0.25); j.yaw = PI; on(CS, [...A3(0.6, 1.3, -1.5), ...A3(JE[0], 1.45, JE[1])], [...A3(0.35, 1.32, -0.9), ...A3(JE[0], 1.5, JE[1])], 0.2); yield* talk(CS, J, "I come down and look at the city. It's quieter when it's small.", 0.8);
    // 3. lunch
    R.dome(false); on(CS, [...A3(4.5, 1.35, 7.2), ...A3(5.6, 0.95, 5.6)], [...A3(4.8, 1.25, 6.8), ...A3(5.6, 0.95, 5.6)], 0.3); face(pc, pt(5.6, 5.6)); yield 0.5; bus.emit('sound', 'cuff'); R.dome(true); yield* talk(CS, you(), 'There are two sandwiches. And a card. "Welcome. One is for your friend. G."', 0.3); both(pc, j); on(CS, cu(j, 0.45, 1.4), cu(j, 0.35, 1.2)); yield* talk(CS, J, "I didn't tell him I was bringing anybody.", 0.7);
    // 4. the news
    bus.emit('sound', 'ping'); r.mood = 'news'; hl.show('news'); j.yaw = Math.atan2(SC.x - j.x, SC.z - j.z); pc.yaw = Math.atan2(SC.x - pc.x, SC.z - pc.z); dolly(CS, [...A3(0.6, 1.9, 6.2), ...A3(0, 3.4, -13.8)], [...A3(0.4, 2.2, 3.4), ...A3(0, 3.7, -13.8)], 5, ease); yield 1.6; yield* talk(CS, J, 'They used the bad photo.', 0.5);
    bus.emit('sound', 'wanted'); tw8(CS, 0, 1, 4, (k) => hl.show('bail', k)); on(CS, [...A3(3.0, 2.0, -2.4), ...A3(0, 3.8, -13.8)], [...A3(1.6, 2.2, -5.4), ...A3(0, 3.8, -13.8)], 0.22); yield 0.9; yield* talk(CS, J, 'Whilliam. They let Whilliam out.', 0.4);
    const sj = Math.atan2(pc.x - j.x, pc.z - j.z); on(CS, cu(j, -0.5, 1.5), cu(j, -0.35, 1.1), 0.25); yield* talk(CS, J, "Fifty million, in cash. He doesn't have fifty million. I should know, I took it.", 0.3); j.yaw = sj; face(pc, j);
    // 5. you do the sum
    on(CS, cu(pc, 0.5, 1.6), cu(pc, 0.35, 1.15), 0.18); pc.pose.activity = 'talk'; pc.pose.style = 1; yield* talk(CS, you(), 'Somebody empties your safe at noon. The FBI knocks at six. Whilliam walks out at seven.', 0.4); pc.pose.activity = null; on(CS, cu(j, 0.4, 1.2), cu(j, 0.35, 1.05), 0.2); yield* talk(CS, J, "That's terrible luck.", 0.6); on(CS, cu(pc, -0.4, 1.15), cu(pc, -0.35, 1.0), 0.2); r.mood = 'sum'; yield* talk(CS, you(), "That's a schedule.", 1.0);
    on(CS, two(pc, j, -1, 3.4, 1.6), two(pc, j, -1, 2.8, 1.55), 0.25); yield* talk(CS, you(), "Who's Meridian Private Trust?", 0.2); on(CS, ots(pc, j, 0.5, 0.9), ots(pc, j, 0.4, 0.7), 0.25); yield* talk(CS, J, "I've never heard of them. And I've heard of everyone. I keep a book.", 0.6);
    // 6. mail
    bus.emit('sound', 'vhiss', ...at(-13, 13)); bus.emit('sound', 'thud', ...at(-13, 13)); face(j, pt(-13, 13)); face(pc, pt(-13, 13)); R.mail(true); on(CS, [...A3(-10.4, 1.9, 10.4), ...A3(-13, 1.35, 13.5)], [...A3(-12.0, 1.45, 11.9), ...A3(-13, 1.12, 13.5)], 0.5); yield 1.5; yield* talk(CS, you(), '"Found your drives. The FBI got them in the post this morning. Bring a coat. G."', 0.3); R.mail(false); both(pc, j); R.pin('docks');
    on(CS, ots(j, pc, 0.5, 0.95)); yield* talk(CS, you(), 'He works for you?', 0.2); on(CS, cu(j, 0.45, 1.4), cu(j, 0.38, 1.2)); yield* talk(CS, J, "I used to think so. Lately I think I might work for him.", 0.5);
    // 7. the two of them and a very small city
    j.yaw = PI; pc.yaw = PI; hl.show('next'); CS.say(null); r.mood = 'end'; dolly(CS, [...A3(1.2, 1.3, -4.6), ...A3(0.3, 1.2, 2.4)], [...A3(0.4, 6.0, -8.6), ...A3(0.2, 0.9, 1.4)], 7.5, ease); yield 2.0; yield* talk(CS, J, "There's a bunk downstairs with your name on it. I had it engraved. Months ago, actually. I was hoping you'd come.", 1.6);
  }, () => {
    R.lamps(4); R.rise(1); R.dome(true); R.mail(false); R.pin('docks'); hl.dim(0); hl.show('next'); P.interior = b2; hl.vis(); P.spawnAt(...at(...ME), PI); pc.pose.activity = null; if (j && !j.removed) { j.hidden = true; hl.jeffAt = [...JE]; } if (M.run) M.run.mood = null; G.save.dirty(); done();
  });
}
