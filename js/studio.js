// The Photo Studio: the city stands still and you build a picture in it. People you can pose limb by limb, every vehicle,
// furniture, houses, signs, lamps, smoke, any weather and any time of day, a camera with real lenses, and photos you can
// save. Everything you put down is a line of plain data in this.items (so undo and saved scenes are just text); the things
// you see are made from it in sync(). The screen itself is studioui.js.
import * as THREE from './three.js';
import { G, clamp } from './game.js';
import { U } from './render.js';
import { CharRenderer, Character, ALL_PEOPLE } from './characters.js';
import { dress } from './garments.js';
import { VEH, Vehicle } from './vehicles.js';
import { settle } from './seating.js';
import { WX } from './weather.js';
import { MODELS } from './models.js';
import { HEAD, HAND_L, HAND_R, FOOT_L, FOOT_R, CHEST, LIMB, blankPose, poseWorlds, hipAt, root, reach, point, swing, jointAt, tipAt, mirror, takePose, bake } from './joints.js';
import { make, kitOf } from './studiokit.js';
import { POSES, poseAt, seatPose } from './studiopose.js';
import { Develop, Lamps, LOOK0, FXKINDS, dirOf, makeBeam, setBeam, makeFx, setFx, freeFx } from './studiofx.js';
import { StudioUI } from './studioui.js';

const PI = Math.PI, D2R = PI / 180, _v = new THREE.Vector3(), _w = new THREE.Vector3(), _u = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(), _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _one = new THREE.Vector3(1, 1, 1);
const DOTS = [HEAD, CHEST, 0, 2, 4, 6, 8, HAND_L, HAND_R, FOOT_L, FOOT_R], KEY = 'mt_studio', wrap = (a) => { while (a > PI) a -= PI * 2; while (a < -PI) a += PI * 2; return a; };
const r3 = (n) => Math.round(n * 1000) / 1000, hex = (a) => '#' + a.map((v) => Math.round(clamp(v, 0, 1) * 255).toString(16).padStart(2, '0')).join('');
export const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
export { hex };
export const HALL = [19000, 9000]; // the empty hall, far away from everything
export const SHAPES = { hd: ['16:9', 1920, 1080], uhd: ['16:9, 4K', 3840, 2160], tall: ['2:3', 800, 1200], square: ['Square', 800, 800], squarel: ['Square, large', 1600, 1600], phone: ['9:16', 1080, 1920], wide: ['Banner', 1920, 640], film: ['Film', 1920, 817] };
const ENV0 = () => ({ hour: 12, turn: 0, type: 'clear', cloud: 0.05, rain: 0, haze: 0.00016, wind: 0.5, wet: 0, flash: 0, reach: 0, shd: 45, people: 1, cars: 1, hall: null });

export class Studio {
  constructor() { this.on = false; this.items = []; this.rt = new Map(); this.look = Object.assign({}, LOOK0); this.env = ENV0(); this.shots = []; this.views = []; this.photo = { shape: 'hd', logo: false, fade: 'none', grid: false, where: 'left', size: 0.5 }; this.cam = { x: 0, y: 2, z: 0, yaw: 0, pitch: 0, roll: 0, fov: 50 }; this.sel = null; this.nid = 1; this.gone = new Set(); this.ptr = new Map(); }
  // why it can't open right now ('' = it can)
  why() {
    const P = G.player; if (!G.started) return 'Start the game first.'; if (G.net.connected) return 'The Photo Studio stops the clock, so it only works when you play alone.';
    if (P.state !== 'alive') return 'Not right now.'; if (G.cutscene && G.cutscene.active || P.cinematic || P.trans) return 'Wait until the scene is over.'; if (G.races.active || G.airRaces.active || G.raceShow.on || G.sports.on) return 'Finish what you are doing first.';
    if (G.heists && G.heists.lobby && G.heists.lobby.open || G.heistScreen && G.heistScreen.mode || G.endRoad && G.endRoad.mode || G.elevator && G.elevator.active) return 'Not right now.'; return '';
  }
  open() {
    const no = this.why(); if (no) { G.ui.toast('Photo Studio', no); return false; }
    const R = G.R, W = G.weather, P = G.player; if (G.phone.open) G.phone.toggle(false); if (G.ui.dialogOpen) G.ui.closeDialog(); if (G.minimap.isOpen) G.minimap.closeFull(); if (G.social.open) G.social.close(); G.input.unlock();
    const c = R.camera, d = c.getWorldDirection(_v); Object.assign(this.cam, { x: c.position.x, y: c.position.y, z: c.position.z, yaw: Math.atan2(d.x, d.z), pitch: Math.asin(clamp(d.y, -1, 1)), roll: 0, fov: 45 });
    this.was = { hour: R.hour, cur: Object.assign({}, W.cur), wet: W.wet, reach: R.reach, fov: c.fov, dyn: R.dyn, mt: G.t, turn: 0, lodDist: G.quality.lodDist };
    this.env = Object.assign(ENV0(), { hour: r3(R.hour), type: W.type, cloud: W.cur.cloud, rain: W.cur.rain, haze: W.cur.haze, wind: W.cur.wind, wet: W.wet }); this.look = Object.assign({}, LOOK0); this.items = []; this.gone.clear(); this.sel = null; this.undo = []; this.redo = []; this.orbit = false; this.clean = false; this.t = 0;
    this.people = new CharRenderer(R.scene, false, { cap: 16 }); this.dev = new Develop(R); this.lamps = R.fx ? new Lamps(R) : null; this.group = new THREE.Group(); R.scene.add(this.group); R.dyn = 1; R.post = this;
    this.on = true; G.uiOpen = true; G.paused = true; document.body.classList.add('studio'); this.ui = this.ui || new StudioUI(this); this.ui.show(); this.fit();
    if (P.vehicle || P.char.vehicle) this.me = false; else { this.me = true; this.takeOver(P.char, 'You'); }
    this.last = this.state(); this.keys(true); return true;
  }
  close() {
    if (!this.on) return; this.keep('Last time'); this.keys(false); for (const i of this.items) this.drop(i); this.items = []; const R = G.R, W = G.weather, w = this.was; this.on = false; R.post = null; R.box = null; if (R.fx) { R.fx.out = null; R.fx.trim = null; R.fx.view(null); }
    this.people.dispose(); this.dev.dispose(); if (this.lamps) this.lamps.dispose(); R.scene.remove(this.group); if (this.hall) { this.hall.geometry.dispose(); this.hall = null; } freeFx(); G.input.canvas.style.cssText = '';
    R.hour = w.hour; W.cur = w.cur; W.wet = w.wet; W.apply(0); R.reach = w.reach; U.uFlash.value = 0; R.camera.fov = w.fov; R.camera.up.set(0, 1, 0); R.sunTurn = 0; R.updateTime(0); if (G.glow.halo) G.glow.halo.visible = true; R.resize(); G.city.setDistances(G.quality);
    G.uiOpen = false; G.input.blockKeys = false; G.input.held = {}; G.input.consumeLook(); document.body.classList.remove('studio'); this.ui.hide(); G.vehicles.doorT.forEach((D, v) => { if (v.shot) G.vehicles.doorT.delete(v); });
  }

  // ------------------------------------------------------------ the data and the things made from it
  get(id) { return this.items.find((i) => i.id === id) || null; }
  get cur() { return this.sel ? this.get(this.sel) : null; }
  state() { return JSON.stringify({ items: this.items, env: this.env, look: this.look }); }
  commit() { const s = this.state(); if (s === this.last) return; this.undo.push(this.last); if (this.undo.length > 60) this.undo.shift(); this.redo = []; this.last = s; this.ui.top(); }
  back(d) { const from = d < 0 ? this.undo : this.redo, to = d < 0 ? this.redo : this.undo; if (!from.length) return; const s = from.pop(); to.push(this.last); this.last = s; this.put(JSON.parse(s)); this.ui.draw(); }
  put(o) { // another state of the whole scene
    const old = new Map(this.items.map((i) => [i.id, JSON.stringify(i)])), now = new Set(o.items.map((i) => i.id)); for (const i of this.items) if (!now.has(i.id)) this.drop(i); this.items = o.items; this.env = Object.assign(ENV0(), o.env); this.look = Object.assign({}, LOOK0, o.look); this.nid = Math.max(this.nid, ...o.items.map((i) => i.id + 1), 1);
    for (const i of this.items) if (old.get(i.id) !== JSON.stringify(i)) this.sync(i); if (this.sel && !this.cur) this.sel = null; this.setHall();
  }
  drop(i) { // take what it's made of away
    const o = this.rt.get(i.id); if (!o) return; this.rt.delete(i.id); if (o.g) { this.group.remove(o.g); o.g.traverse((m) => { if (m.geometry) { m.geometry.dispose(); if (m.userData.tex) m.userData.tex.dispose(); } }); } if (o.m) { this.group.remove(o.m); o.m.geometry.dispose(); } if (o.beam) { this.group.remove(o.beam); o.beam.material.dispose(); } if (o.v) { o.v.removed = true; G.vehicles.doorT.delete(o.v); }
  }
  sync(i) {
    let o = this.rt.get(i.id);
    if (i.k === 'who') {
      if (!o) this.rt.set(i.id, (o = { c: new Character(i.look.model, i.x, i.z, i.yaw) })); const c = o.c; dress(c, i.look); c.wear = i.look.wear || null; c.x = i.x; c.y = i.y; c.z = i.z; c.yaw = i.yaw; c.pz = i.pose; c.right = i.right || null; c.left = i.left || null;
    } else if (i.k === 'car') {
      if (o && o.v.type !== i.type) { this.drop(i); o = null; } if (!o) this.rt.set(i.id, (o = { v: new Vehicle(i.type, i.x, i.z, i.yaw, i.paint) })); const v = o.v; v.shot = true; v.paint.set(i.paint); v.x = i.x; v.y = i.y; v.z = i.z; v.yaw = i.yaw; v.pitch = (i.pitch || 0) * D2R; v.roll = (i.roll || 0) * D2R; v.steerVis = (i.steer || 0) * D2R; v.lit = i.lit || 0; v.brakeLit = i.brake || 0; v.siren = !!i.siren; v.wheelie = (i.wheelie || 0) * D2R; v.spinF = v.spinR = i.spin || 0; v.rotor = (i.rotor || 0) * 0.35; v.spool = i.rotor ? 1 : 0; v.gearT = i.gear === undefined ? 1 : i.gear; v.turret = (i.turret || 0) * D2R; v.grounded = true;
      if (v.q) v.q.setFromEuler(_e.set(v.pitch, v.yaw, v.roll, 'YXZ')); const D = i.doors || []; if (D.some((d) => d > 0.01)) G.vehicles.doorT.set(v, [0, 1, 2, 3].map((k) => (D[k] > 0.01 ? { open: D[k], target: 1, delay: 0, hold: true } : null))); else G.vehicles.doorT.delete(v);
    } else if (i.k === 'prop') {
      const key = `${i.kit}|${i.c}|${i.t}`; if (o && o.key !== key) { this.drop(i); o = null; } if (!o) { const t = make(i.kit, i); if (!t) return; this.rt.set(i.id, (o = { g: t.group, box: t.box, key, def: t.def })); this.group.add(o.g); }
      const s = i.s || 1; o.g.position.set(i.x, i.y, i.z); o.g.quaternion.setFromEuler(_e.set((i.pitch || 0) * D2R, i.yaw, (i.roll || 0) * D2R, 'YXZ')); o.g.scale.set(s * (i.sx || 1), s * (i.sy || 1), s * (i.sz || 1)); o.g.matrixAutoUpdate = true; o.g.updateMatrixWorld(true);
    } else if (i.k === 'fx') { if (!o) { this.rt.set(i.id, (o = { m: makeFx(!!G.R.ultra) })); this.group.add(o.m); } this.place(o.m, i); setFx(o.m, i, i.t); }
    else if (i.k === 'light') { if (!o) { this.rt.set(i.id, (o = { beam: makeBeam() })); this.group.add(o.beam); } setBeam(o.beam, i, !!G.R.ultra); }
  }
  place(m, i) { m.position.set(i.x, i.y, i.z); m.quaternion.setFromEuler(_e.set(-(i.pitch || 0) * D2R, i.yaw || 0, 0, 'YXZ')); m.scale.setScalar(i.s || 1); m.updateMatrixWorld(true); }
  char(i) { const o = this.rt.get(i.id); return o ? o.c : null; }
  batch(i) { return this.people.batch(this.char(i).model); }
  worlds(i) { const b = this.batch(i); poseWorlds(b, this.char(i)); return b; }

  // ------------------------------------------------------------ new things
  ground(x, z, y) { const g = this.env.hall !== null && Math.hypot(x - HALL[0], z - HALL[1]) < 90 ? 0 : G.map.groundY(x, z, y === undefined ? 60 : y + 0.6); return g; }
  // where something new goes: in the middle of the picture, on the ground
  spot(far = 5) { const c = this.cam, d = this.dir(_v); let t = far; if (d.y < -0.06) { const g = this.ground(c.x + d.x * far, c.z + d.z * far, c.y); t = clamp((g - c.y) / d.y, 2, far * 2.4); } const x = c.x + d.x * t, z = c.z + d.z * t; return { x: r3(x), y: r3(this.floor(x, z, c.y)), z: r3(z) }; }
  floor(x, z, y) { const g = this.ground(x, z, y); return g < -0.5 ? Math.max(g, -0.9) : g; }
  dir(out) { const c = this.cam, k = Math.cos(c.pitch); return out.set(Math.sin(c.yaw) * k, Math.sin(c.pitch), Math.cos(c.yaw) * k); }
  add(i, quiet) { i.id = this.nid++; this.items.push(i); this.sync(i); if (!quiet) { this.sel = i.id; this.commit(); this.ui.draw('sel'); G.audio.play && G.audio.play('click'); } return i; }
  face() { return r3(wrap(this.cam.yaw + PI)); }
  addWho(model, at, quiet) {
    const n = this.items.filter((i) => i.k === 'who').length; if (n >= 40) { G.ui.toast('Photo Studio', '40 people is all that fits in one picture.'); return null; } const L = G.save.data.look || {}, mine = model === 'you', pal = () => [Math.random(), Math.random(), Math.random()].map((v) => 0.15 + v * 0.8);
    const look = mine ? JSON.parse(JSON.stringify(L)) : { model, shirt: pal(), pants: [0.16, 0.18, 0.26], skin: L.skin && Math.random() < 0.3 ? L.skin : [[0.93, 0.74, 0.58], [0.78, 0.56, 0.4], [0.55, 0.37, 0.26], [0.4, 0.26, 0.18]][Math.floor(Math.random() * 4)], hat: null };
    return this.add(Object.assign({ k: 'who', name: mine ? 'You' : 'Person ' + (n + 1), yaw: this.face(), g: 1, look, pose: blankPose() }, at || this.spot(4)), quiet);
  }
  addCar(type) { const d = VEH[type], p = this.spot(d.len > 9 ? d.len * 1.4 : 9); return this.add(Object.assign({ k: 'car', name: d.name, type, paint: '#' + new THREE.Color(d.cols ? d.cols[Math.floor(Math.random() * d.cols.length)] : 0xffffff).getHexString(), yaw: r3(this.cam.yaw + PI * 0.78), pitch: 0, roll: 0, g: 1 }, p, d.kind === 'boat' ? { y: -0.1, g: 0 } : null)); }
  addProp(kit) { const k = kitOf(kit), def = k[2] || {}, big = kit.startsWith('house.') ? (kit.includes('villa') ? 46 : 22) : kit === 'shape.backdropb' ? 14 : 5; return this.add(Object.assign({ k: 'prop', kit, name: k[0], c: def.c === undefined ? null : def.c, t: def.text || null, yaw: this.face(), pitch: 0, roll: 0, s: 1, g: 1 }, this.spot(big))); }
  addLight(type, o) { const d = this.dir(_v), c = this.cam; return this.add(Object.assign({ k: 'light', name: type === 'point' ? 'Lamp' : 'Spotlight', type, c: '#ffe2bd', pow: type === 'point' ? 3 : 4, range: type === 'point' ? 14 : 22, angle: 32, soft: 0.5, shadow: 1, beam: 0, x: r3(c.x + d.x * 0.5), y: r3(c.y + 0.4), z: r3(c.z + d.z * 0.5), yaw: r3(c.yaw), pitch: r3(c.pitch / D2R) }, o), !!o); }
  addFx(kind) { const p = this.spot(6), air = kind === 'flash' || kind === 'sparks'; return this.add(Object.assign({ k: 'fx', name: FXKINDS[kind][0], kind, c: '#' + FXKINDS[kind][1].toString(16).padStart(6, '0'), yaw: this.face(), pitch: 0, s: 1, t: { boom: 0.35, fireworks: 0.5, splash: 0.45 }[kind] || 0.3, n: 1, a: 1, seed: 0, live: 0, g: air ? 0 : 1 }, p, air ? { y: p.y + 1.2 } : null)); }
  copy(i) { const n = JSON.parse(JSON.stringify(i)); delete n.seat; delete n.hold; const r = this.dir(_v), rx = -r.z, rz = r.x, w = i.k === 'car' ? VEH[i.type].wid + 0.8 : 0.9; n.x = r3(n.x + rx * w); n.z = r3(n.z + rz * w); n.name = i.name.replace(/( copy)?$/, ' copy'); this.add(n); if (n.g) { n.y = r3(this.floor(n.x, n.z, n.y + 1)); this.sync(n); } }
  remove(i) { for (const q of this.items) { if (q.seat && q.seat.id === i.id) delete q.seat; if (q.hold && q.hold.id === i.id) delete q.hold; } this.drop(i); this.items = this.items.filter((q) => q !== i); if (this.sel === i.id) this.sel = null; this.commit(); this.ui.draw(); }
  // somebody from the street (or you): they stay exactly as they are, but now they're yours to move
  takeOver(c, name) {
    const b = this.people.batch(c.model), P = c.pose, W = this.people.worldOf(c), k = { x: c.x, y: c.y, z: c.z }, T = takePose(W, b.offsets[0].y); T.hip.x -= k.x; T.hip.y -= k.y; T.hip.z -= k.z; const pose = bake(T, _q.setFromEuler(_e.set(P.rootPitch || 0, c.yaw, P.rootRoll || 0, 'YXZ'))), yaw = pose.yaw; delete pose.yaw;
    const s = Math.sin(yaw), q = Math.cos(yaw), [hx, hz] = [pose.r[2], pose.r[4]]; pose.r[2] = hx * q - hz * s; pose.r[4] = hx * s + hz * q; this.gone.add(c);
    const fit = (w) => (c.fits || []).filter((f) => f.g.slot === w).map((f) => f.key)[0] || null, w = c._wShown || null; return this.add({ k: 'who', name: name || 'From the street', x: r3(k.x), y: r3(k.y), z: r3(k.z), yaw: r3(yaw), g: 1, look: { model: c.model, shirt: c.paint ? [...c.paint] : null, pants: c.paint2 ? [...c.paint2] : null, skin: c.skin ? [...c.skin] : null, hat: c.hat || null, wear: c.wear || null, top: fit('top'), bottom: fit('bottom'), shoes: fit('shoes') }, pose, right: w }, !!name);
  }
  takeCar(v) { this.gone.add(v); return this.add({ k: 'car', name: v.def.name, type: v.type, paint: '#' + v.paint.getHexString(), x: r3(v.x), y: r3(v.y), z: r3(v.z), yaw: r3(v.yaw), pitch: r3((v.pitch || 0) / D2R), roll: r3((v.roll || 0) / D2R), steer: r3((v.steerVis || 0) / D2R), g: 1 }); }
  crowd(n = 8) { const o = this.spot(9), P = POSES.flatMap((g, a) => (a === 0 || a === 1 || a === 7 ? g[1].map((x, b) => [a, b]) : [])); for (let k = 0; k < n; k++) { const a = Math.random() * PI * 2, q = 1.2 + Math.random() * 4, x = o.x + Math.cos(a) * q, z = o.z + Math.sin(a) * q, m = ALL_PEOPLE.filter((p) => MODELS[p] && !['cop', 'swat'].includes(p)), i = this.addWho(m[Math.floor(Math.random() * m.length)], { x: r3(x), y: r3(this.floor(x, z, o.y + 1)), z: r3(z) }, true); if (!i) break; i.yaw = r3(Math.random() * PI * 2); const [g, b] = P[Math.floor(Math.random() * P.length)]; this.pose(i, g, b, Math.random(), true); } this.commit(); this.ui.draw(); }

  // ------------------------------------------------------------ poses
  pose(i, g, k, t, quiet) { const c = this.char(i), r = poseAt(this.people, c.model, g, k, t === undefined ? POSES[g][1][k][3] : t); if (!r) return; delete r.pose.yaw; r.pose.s = i.pose.s; i.pose = r.pose; i.at = [g, k, r3(t === undefined ? POSES[g][1][k][3] : t)]; if (r.give.right) i.right = r.give.right; if (r.give.left) i.left = r.give.left; if (r.give.fists) { i.right = null; } delete i.seat; this.sync(i); if (!quiet) this.commit(); }
  mirror(i) { mirror(i.pose); const r = i.right; i.right = i.left; i.left = r; this.sync(i); this.commit(); }
  lookAt(i, p) { const b = this.worlds(i), c = this.char(i), f = _v.set(0, 0, 1).transformDirection(b.world[HEAD]), n = jointAt(b, HEAD, new THREE.Vector3()); swing(b, c, HEAD, _w.copy(n).addScaledVector(f, 1).clone(), p, 1.25); }
  // both feet flat where the ground is
  feet(i) {
    const c = this.char(i), b = this.worlds(i); for (const f of [FOOT_L, FOOT_R]) { const p = jointAt(b, f, new THREE.Vector3()), y = this.floor(p.x, p.z, i.y + 0.5) + 0.085 * i.pose.s; reach(b, c, f, p.setY(y), false); const k = f * 3, up = _v.set(0, 1, 0).transformDirection(b.world[f]); _q.setFromUnitVectors(up, _w.set(0, 1, 0)); b.world[f].decompose(_u, _q2, _w); this.turnTo(b, c, f, _q.multiply(_q2)); i.pose.a[k] = clamp(i.pose.a[k], -1, 1); } this.commit();
  }
  turnTo(b, c, bone, q) { const par = _m.copy(b.world[LIMB[bone][1]]); par.decompose(_u, _q2, _w); const l = _q2.invert().multiply(q); _e.setFromQuaternion(l, 'YXZ'); const o = bone * 3; c.pz.a[o] = _e.x; c.pz.a[o + 1] = _e.y; c.pz.a[o + 2] = _e.z; poseWorlds(b, c); }
  // into a seat: it goes along wherever the car goes
  sit(i, carId, seat) { const v = this.rt.get(carId).v, c = this.char(i), r = seatPose(this.people, c.model, v, seat, null); r.pose.s = 1; i.pose = r.pose; i.x = r.at.x; i.y = r.at.y; i.z = r.at.z; i.yaw = r.at.yaw; i.g = 0; i.right = i.left = null; this.sync(i); i.seat = { id: carId, n: seat, m: this.rel(v, i) }; this.commit(); this.ui.draw(); }
  rel(v, i) { const b = this.batch(i), c = this.char(i); poseWorlds(b, c); v.bodyMatrix(_m); _q.setFromEuler(_e.set(i.pose.r[0], i.yaw, i.pose.r[1], 'YXZ')); hipAt(b, c, _v); _m2.compose(_v, _q, _one); return _m.invert().multiply(_m2).toArray().map((n) => Math.round(n * 1e5) / 1e5); }
  hold(i, whoId, hand) { const w = this.get(whoId), b = this.worlds(w), o = this.rt.get(i.id), q = hand === 'left' ? HAND_L : HAND_R; _v.set(0, b.handY, 0.05).applyMatrix4(b.world[q]); i.x = _v.x; i.y = _v.y - Math.min(0.09, (o.box.max.y - o.box.min.y) * 0.4 * (i.s || 1)); i.z = _v.z; i.yaw = w.yaw; i.pitch = i.roll = 0; i.g = 0; this.sync(i); i.hold = { id: whoId, hand, m: this.inHand(i, b, q) }; w[hand] = null; this.sync(w); this.commit(); this.ui.draw(); }
  inHand(i, b, q) { const g = this.rt.get(i.id).g; g.updateMatrixWorld(true); return _m.copy(b.world[q]).invert().multiply(g.matrixWorld).toArray().map((n) => Math.round(n * 1e5) / 1e5); }
  // everything that hangs on something else
  follow() {
    for (const i of this.items) if (i.seat && !(this.drag && this.drag.id === i.id)) { const o = this.rt.get(i.seat.id); if (!o || !o.v) { delete i.seat; continue; } o.v.bodyMatrix(_m); _m.multiply(_m2.fromArray(i.seat.m)).decompose(_v, _q, _w); _e.setFromQuaternion(_q, 'YXZ'); i.yaw = _e.y; i.pose.r[0] = _e.x; i.pose.r[1] = _e.z; const c = this.char(i), b = this.batch(i); c.yaw = i.yaw; hipAt(b, c, _w); i.x += _v.x - _w.x; i.y += _v.y - _w.y; i.z += _v.z - _w.z; c.x = i.x; c.y = i.y; c.z = i.z; }
    for (const i of this.items) if (i.hold && !(this.drag && this.drag.id === i.id)) { const w = this.get(i.hold.id), o = this.rt.get(i.id); if (!w || !o) { delete i.hold; continue; } const b = this.worlds(w); o.g.matrixAutoUpdate = false; o.g.matrix.copy(b.world[i.hold.hand === 'left' ? HAND_L : HAND_R]).multiply(_m2.fromArray(i.hold.m)); o.g.updateMatrixWorld(true); o.g.matrix.decompose(_v, _q, _w); i.x = _v.x; i.y = _v.y; i.z = _v.z; _e.setFromQuaternion(_q, 'YXZ'); i.yaw = _e.y; i.pitch = _e.x / D2R; i.roll = _e.z / D2R; }
  }
  down(i) { i.y = r3(this.floor(i.x, i.z, i.y + 0.4)); i.g = 1; this.sync(i); this.commit(); }

  // ------------------------------------------------------------ time, weather, the hall
  sky() {
    const E = this.env, R = G.R, W = G.weather; R.hour = E.hour; W.cur.cloud = E.cloud; W.cur.rain = E.rain; W.cur.haze = E.haze; W.cur.wind = E.wind; W.wet = E.wet; W.apply(0); U.uFlash.value = E.flash; R.sunTurn = E.turn * D2R; R.updateTime(0); if ((R.reach || 0) !== (E.reach || 0)) { R.reach = E.reach || 0; G.city.setDistances(E.reach ? Object.assign({}, G.quality, { draw: Math.max(G.quality.draw, E.reach) }) : G.quality); }
    if (R.fx) R.fx.trim = this.look; else { U.uSunCol.value.multiplyScalar(this.look.sun); U.uAmb.value.multiplyScalar(this.look.amb); }
  }
  weather(t) { const w = WX[t]; Object.assign(this.env, { type: t, cloud: w.cloud, rain: w.rain, haze: w.haze, wind: w.wind, wet: w.rain > 0 ? 1 : 0 }); this.commit(); }
  setHall() {
    const c = this.env.hall; if (c === null) { if (this.hall) { this.group.remove(this.hall); this.hall.geometry.dispose(); this.hall = null; } return; } if (this.hall && this.hall.userData.c === c) return; if (this.hall) { this.group.remove(this.hall); this.hall.geometry.dispose(); }
    const t = make('shape.floor', { c: parseInt(c.slice(1), 16) }), m = t.group.children[0]; m.geometry.scale(12, 1, 12); m.position.set(HALL[0], -0.04, HALL[1]); m.matrixAutoUpdate = true; m.updateMatrix(); m.userData.c = c; this.hall = m; this.group.add(m);
  }
  goHall() { this.env.hall = this.env.hall || '#e9e4ec'; this.setHall(); this.move(HALL[0], 0, HALL[1]); }
  // take the camera somewhere else. Your own things stay where they are, unless you bring them along
  move(x, y, z, bring) { const c = this.cam, d = { x: x - c.x, y: 0, z: z - c.z }; if (bring) { for (const i of this.items) if (!i.seat && !i.hold) { i.x = r3(i.x + d.x); i.z = r3(i.z + d.z); if (i.g) i.y = r3(this.floor(i.x, i.z)); this.sync(i); } } c.x = x; c.z = z; c.y = y + 1.7; if (c.pitch > 0.4 || c.pitch < -0.6) c.pitch = -0.08; G.city.update(G.R.camera.position); this.commit(); }

  // ------------------------------------------------------------ the camera
  fit() { // where the picture goes on the screen
    const f = this.ui.free(), [, W, H] = SHAPES[this.photo.shape], a = W / H; let w = f.w, h = w / a; if (h > f.h) { h = f.h; w = h * a; } w = Math.max(80, Math.round(w)); h = Math.max(80, Math.round(h)); const x = Math.round(f.x + (f.w - w) / 2), y = Math.round(f.y + (f.h - h) / 2);
    this.box = { x, y, w, h }; G.R.box = { w, h }; if (!G.R.fx) G.R.box.pr = Math.min(devicePixelRatio || 1, Math.max(0.8, Math.sqrt((G.R.mobile ? 0.75e6 : 1.5e6) / (w * h)))); G.R.resize(); /* the world stands still in here, so it can be sharp on any device */ const s = G.input.canvas.style; s.left = x + 'px'; s.top = y + 'px'; s.right = s.bottom = 'auto'; this.ui.stage(this.box);
  }
  aim() { const c = this.cam, C = G.R.camera, d = this.dir(_v); C.position.set(c.x, c.y, c.z); C.up.set(0, 1, 0); C.lookAt(c.x + d.x, c.y + d.y, c.z + d.z); if (c.roll) C.rotateZ(c.roll * D2R); if (Math.abs(C.fov - c.fov) > 1e-3) { C.fov = c.fov; C.updateProjectionMatrix(); } C.updateMatrixWorld(true); }
  middle(i, out) { // the point you look at when you look at it
    if (i.k === 'who') { const b = this.worlds(i); return jointAt(b, CHEST, out); } if (i.k === 'car') return out.set(i.x, i.y + Math.min(1.6, VEH[i.type].len * 0.16), i.z); if (i.k === 'prop') { const o = this.rt.get(i.id); if (o) return o.box.getCenter(out).applyMatrix4(o.g.matrixWorld); } return out.set(i.x, i.y + (i.k === 'fx' ? 0.8 : 0), i.z);
  }
  size(i) { if (i.k === 'who') return 1.8 * i.pose.s; if (i.k === 'car') return VEH[i.type].len; if (i.k === 'prop') { const o = this.rt.get(i.id); return o ? o.box.getSize(_u).length() * 0.62 * (i.s || 1) : 1; } return 2; }
  lookTo(p) { const c = this.cam, x = p.x - c.x, y = p.y - c.y, z = p.z - c.z; c.yaw = Math.atan2(x, z); c.pitch = Math.atan2(y, Math.hypot(x, z)); }
  // ready-made shots of whatever is picked: from: turn (0 = from the front), up (deg), how much of it fills the picture
  frameUp(i, turn, up, fill, part) {
    const c = this.cam, p = this.middle(i, new THREE.Vector3()); let s = this.size(i); if (part === 'face' && i.k === 'who') { jointAt(this.worlds(i), HEAD, p); s = 0.34 * i.pose.s; } else if (part === 'half' && i.k === 'who') { s = 0.95 * i.pose.s; p.y += 0.02; } else if (i.k === 'who') p.y = i.y + 0.95 * i.pose.s;
    const [, W, H] = SHAPES[this.photo.shape], v = Math.tan(c.fov * D2R / 2), hw = v * W / H, d = i.k === 'who' ? s / 2 / fill / v : s / 2 / fill / Math.min(v, hw), a = (i.yaw || 0) + turn * D2R, e = up * D2R; c.x = p.x + Math.sin(a) * Math.cos(e) * d; c.z = p.z + Math.cos(a) * Math.cos(e) * d; c.y = Math.max(this.ground(c.x, c.z, p.y + 1) + 0.12, p.y + Math.sin(e) * d); c.roll = 0; this.lookTo(p); if (this.look.dof) this.look.focus = r3(d); this.ui.draw();
  }
  focusNow() { return this.look.focus; }
  fly(dt, input) {
    const c = this.cam, H = input.held, fast = (H.sprint ? 4 : 1) * (this.speed || 1) * 4 * dt, d = this.dir(_v).clone(), rx = -Math.cos(c.yaw), rz = Math.sin(c.yaw); let f = input.move.y, s = input.move.x, u = (H.use ? 1 : 0) - (H.prevWeapon ? 1 : 0); const j = this.ui.stick; if (j) { s += j.x; f -= j.y; } if (G.input.blockKeys) f = s = u = 0;
    const g = G.pad.on && G.pad.gp; if (g) { f = s = 0; const ax = (n) => { const a = g.axes[n] || 0; return Math.abs(a) < 0.14 ? 0 : a; }, b = (n) => (g.buttons[n] ? g.buttons[n].value : 0); if (this.ui.over(G.pad.c.x, G.pad.c.y)) { c.yaw -= ax(2) * dt * 1.7; c.pitch = clamp(c.pitch - ax(3) * dt * 1.3, -1.54, 1.54); f = b(7) - b(6); } }
    if (f || s || u) { c.x += (d.x * f + rx * s) * fast; c.z += (d.z * f + rz * s) * fast; c.y += (d.y * f + u) * fast; }
    const lo = this.env.hall !== null ? 0.05 : -60; c.y = clamp(c.y, lo, 900);
  }

  // ------------------------------------------------------------ from the screen into the world and back
  ray(x, y) { const b = this.box, C = G.R.camera; _w.set(((x - b.x) / b.w) * 2 - 1, 1 - ((y - b.y) / b.h) * 2, 0.5).unproject(C).sub(C.position).normalize(); return { o: C.position.clone(), d: _w.clone() }; }
  onScreen(p, out = {}) { _u.copy(p).project(G.R.camera); const b = this.box; out.x = b.x + (_u.x + 1) / 2 * b.w; out.y = b.y + (1 - _u.y) / 2 * b.h; out.z = _u.z; out.ok = _u.z < 1 && _u.z > -1; return out; }
  boxOf(i) { const o = this.rt.get(i.id); if (i.k === 'car') { const d = VEH[i.type], h = d.kind === 'plane' || d.kind === 'heli' ? Math.max(3, d.len * 0.24) : d.kind === 'bike' ? 1.2 : d.kind === 'boat' ? Math.max(2.4, d.len * 0.26) : d.len > 6 ? 2.7 : 1.6; o.v.bodyMatrix(_m); return { m: _m, a: [-d.wid / 2, 0, -d.len / 2], b: [d.wid / 2, h, d.len / 2] }; } const b = o.box; return { m: _m.copy(o.g.matrixWorld), a: [b.min.x, b.min.y, b.min.z], b: [b.max.x, b.max.y, b.max.z] }; }
  hitBox(r, B) { const inv = _m2.copy(B.m).invert(), o = _v.copy(r.o).applyMatrix4(inv), d = _u.copy(r.o).add(r.d).applyMatrix4(inv).sub(o); let t0 = 0, t1 = Infinity; for (const [k, i] of [['x', 0], ['y', 1], ['z', 2]]) { const p = 0.04; if (Math.abs(d[k]) < 1e-7) { if (o[k] < B.a[i] - p || o[k] > B.b[i] + p) return Infinity; continue; } let a = (B.a[i] - p - o[k]) / d[k], b = (B.b[i] + p - o[k]) / d[k]; if (a > b) [a, b] = [b, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t0 > t1) return Infinity; } return t0; }
  hitWorld(r, b) { let best = Infinity; const J = (n) => jointAt(b, n, new THREE.Vector3()), H = J(HEAD), C = J(CHEST), O = J(0), segs = [[H, H, 0.17], [C, O, 0.2]]; for (const [e, [u, l]] of Object.entries(LIMB)) { const E1 = J(+e), U1 = J(u), L1 = J(l); segs.push([U1, L1, 0.1], [L1, E1, 0.1]); } for (const [p, q, w] of segs) for (let k = 0; k <= 4; k++) { _u.lerpVectors(p, q, k / 4).sub(r.o); const t = _u.dot(r.d); if (t < 0.05) continue; const s = Math.sqrt(Math.max(0, _u.lengthSq() - t * t)); if (s < w && t < best) best = t; } return best; }
  pick(x, y) {
    const r = this.ray(x, y), P = {}; let best = null, bt = Infinity; const take = (o, t) => { if (t < bt) { bt = t; best = o; } };
    for (const i of this.items) { if (i.k === 'light' || i.k === 'fx') { const s = this.onScreen(_v.set(i.x, i.y, i.z), P); if (s.ok && Math.hypot(s.x - x, s.y - y) < 20) take({ i }, 0.1); } else if (i.k === 'who') take({ i }, this.hitWorld(r, this.worlds(i))); else if (this.rt.get(i.id)) { let t = this.hitBox(r, this.boxOf(i)); if (t !== Infinity && i.k === 'prop' && /backdrop|floor|checker|parquet|mirror|pool|house\./.test(i.kit)) t += 500; take({ i }, t); } }
    if (this.env.people) for (const c of this.street()) { if (c.hidden || c.vehicle || Math.hypot(c.x - r.o.x, c.z - r.o.z) > 60) continue; _v.set(c.x, c.y + 0.9, c.z).sub(r.o); if (_v.dot(r.d) < 0) continue; this.people.worldOf(c); const b = this.people.batch(c.model), O = _w.setFromMatrixPosition(b.world[0]).clone(), t = O.sub(r.o).dot(r.d); let d = Infinity; for (let k = 0; k < 9; k++) { _u.setFromMatrixPosition(b.world[k]).sub(r.o); const q = _u.dot(r.d); d = Math.min(d, Math.sqrt(Math.max(0, _u.lengthSq() - q * q))); } if (d < 0.22) take({ c }, t); }
    if (this.env.cars) for (const v of G.vehicles.list) { if (this.gone.has(v) || Math.hypot(v.x - r.o.x, v.z - r.o.z) > 90) continue; v.bodyMatrix(_m); const d = v.def; take({ v }, this.hitBox(r, { m: _m, a: [-d.wid / 2, 0, -d.len / 2], b: [d.wid / 2, d.len > 6 ? 2.7 : 1.5, d.len / 2] })); }
    return best && bt < Infinity ? best : null;
  }
  // the little handles of whatever is picked: where they are in the world
  handles(i) {
    const out = [], V = (x, y, z) => new THREE.Vector3(x, y, z); if (!i) return out;
    if (i.k === 'who' && this.limbs !== false) {
      const b = this.worlds(i), S = this.onScreen(jointAt(b, HEAD, V(0, 0, 0))), F = this.onScreen(V(i.x, i.y, i.z)), tall = Math.hypot(S.x - F.x, S.y - F.y);
      if (tall > 110) for (const j of DOTS) out.push({ t: 'joint', j, p: jointAt(b, j, V(0, 0, 0)), r: j === HAND_L || j === HAND_R || j === FOOT_L || j === FOOT_R || j === HEAD ? 7 : 5.5 });
      if (tall > 110) { const f = V(0, 0, 1).transformDirection(b.world[HEAD]); out.push({ t: 'face', p: jointAt(b, HEAD, V(0, 0, 0)).addScaledVector(f, 0.34 * i.pose.s), from: jointAt(b, HEAD, V(0, 0, 0)), r: 5 }); }
      if (tall > 330) for (const j of [HAND_L, HAND_R, FOOT_L, FOOT_R]) out.push({ t: 'tip', j, p: tipAt(b, j, V(0, 0, 0)), from: jointAt(b, j, V(0, 0, 0)), r: 4.5 });
    }
    if (i.k === 'light') { const d = dirOf(i, V(0, 0, 0)); if (i.type !== 'point') out.push({ t: 'aim', p: V(i.x, i.y, i.z).addScaledVector(d, 1.4), from: V(i.x, i.y, i.z), r: 7 }); }
    const h = i.k === 'who' ? 2.1 * i.pose.s : i.k === 'car' ? Math.min(3.4, 1 + VEH[i.type].len * 0.2) : i.k === 'prop' && this.rt.get(i.id) ? Math.min(6, this.rt.get(i.id).box.max.y * (i.s || 1) + 0.3) : 0.45; out.push({ t: 'up', p: V(i.x, i.y + h, i.z), r: 8 });
    if (i.k !== 'light') { const q = this.ringR(i); out.push({ t: 'turn', p: V(i.x + Math.sin(i.yaw) * q, i.y + 0.02, i.z + Math.cos(i.yaw) * q), r: 7 }); }
    return out;
  }
  ringR(i) { return i.k === 'who' ? 0.62 * i.pose.s : i.k === 'car' ? Math.min(6, VEH[i.type].len * 0.62) : i.k === 'prop' && this.rt.get(i.id) ? clamp(Math.max(this.rt.get(i.id).box.max.x, this.rt.get(i.id).box.max.z) * (i.s || 1) + 0.3, 0.3, 9) : 0.6; }

  // ------------------------------------------------------------ grabbing
  press(x, y, b, id) {
    this.ptr.set(id, { x, y }); if (this.ptr.size === 2) { this.drag = null; const [p, q] = [...this.ptr.values()]; this.pinch = { d: Math.hypot(p.x - q.x, p.y - q.y), x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }; return; } if (this.ptr.size > 2) return;
    const i = this.cur, big = G.isTouch ? 10 : 4; this.moved = 0; this.t0 = performance.now();
    if (b === 0 && i && !this.clean) { let best = null, bd = Infinity; for (const h of this.handles(i)) { const s = this.onScreen(h.p); if (!s.ok) continue; const d = Math.hypot(s.x - x, s.y - y) - h.r; if (d < big && d < bd) { bd = d; best = { h, s: { x: s.x, y: s.y } }; } } if (best) { this.grab(best, x, y); return; }
      const hit = this.pick(x, y); if (hit && hit.i === i) { const s = this.onScreen(_v.set(i.x, i.y, i.z)); this.drag = { t: 'move', id: i.id, dx: x - s.x, dy: y - s.y }; return; } }
    this.drag = { t: b === 0 ? 'look' : 'pan', x, y };
  }
  grab({ h, s }, x, y) { const i = this.cur, C = G.R.camera, z = _v.copy(h.p).sub(C.position).dot(C.getWorldDirection(_w)); this.drag = { t: h.t, j: h.j, id: i.id, dx: x - s.x, dy: y - s.y, depth: z, p: h.p.clone(), from: h.from && h.from.clone(), y0: i.y - h.p.y, feet: null }; if (h.t === 'joint' && h.j === 0) { const b = this.worlds(i); this.drag.feet = [FOOT_L, FOOT_R].map((f) => jointAt(b, f, new THREE.Vector3())); } }
  // the point under the pointer, as far away from the camera as the thing was when you took it
  atDepth(x, y, z) { const r = this.ray(x, y), f = G.R.camera.getWorldDirection(_w); return r.o.addScaledVector(r.d, z / Math.max(0.05, r.d.dot(f))); }
  motion(x, y, id) {
    const p = this.ptr.get(id); if (!p) return; const mx = x - p.x, my = y - p.y; p.x = x; p.y = y; const c = this.cam, D = this.drag;
    if (this.ptr.size === 2 && this.pinch) { const [a, b] = [...this.ptr.values()], d = Math.hypot(a.x - b.x, a.y - b.y), cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2, k = this.near(); this.slide(-(cx - this.pinch.x) * k, (cy - this.pinch.y) * k); this.dolly((d - this.pinch.d) * k * 2.2); this.pinch = { d, x: cx, y: cy }; return; }
    if (!D) return; this.moved += Math.abs(mx) + Math.abs(my); const i = D.id ? this.get(D.id) : null; if (D.id && !i) { this.drag = null; return; } if (this.moved < 4 && D.t !== 'look') return;
    if (D.t === 'look') { const k = c.fov * D2R / this.box.h; if (this.orbit && this.cur) { this.around(-mx * 0.007, my * 0.007); return; } c.yaw = wrap(c.yaw + mx * k * (G.isTouch ? 1.25 : 1)); c.pitch = clamp(c.pitch + my * k * (G.isTouch ? 1.25 : 1), -1.54, 1.54); return; }
    if (D.t === 'pan') { const k = this.near(); this.slide(-mx * k, my * k); return; }
    const px = x - D.dx, py = y - D.dy;
    if (D.t === 'move') { const r = this.ray(px, py), h = i.y - r.o.y; let q = null; if (Math.abs(r.d.y) > 0.012 && Math.abs(h) > 0.2) { const t = h / r.d.y; if (t > 0.2 && t < 140) q = r.o.clone().addScaledVector(r.d, t); } if (!q && Math.abs(h) <= 0.2) { q = this.atDepth(px, py, _v.set(i.x, i.y, i.z).sub(G.R.camera.position).dot(G.R.camera.getWorldDirection(_u))); q.y = i.y; } if (!q) return; i.x = r3(q.x); i.z = r3(q.z); if (i.g) i.y = r3(this.floor(i.x, i.z, i.y + 0.5)); }
    else if (D.t === 'up') { const r = this.ray(px, py), n = _v.set(r.o.x - i.x, 0, r.o.z - i.z).normalize(), t = _u.set(i.x, 0, i.z).sub(_w.copy(r.o).setY(0)).dot(n) / Math.min(-0.05, _w.copy(r.d).setY(0).dot(n)); i.y = r3(clamp(r.o.y + r.d.y * t + D.y0, -8, 400)); i.g = 0; const f = this.floor(i.x, i.z, i.y + 0.4); if (Math.abs(i.y - f) < 0.05) { i.y = r3(f); i.g = 1; } }
    else if (D.t === 'turn') { const r = this.ray(px, py), t = (i.y - r.o.y) / r.d.y; if (!(t > 0)) return; const X = r.o.x + r.d.x * t - i.x, Zz = r.o.z + r.d.z * t - i.z; let a = Math.atan2(X, Zz); if (G.input.held.sprint) a = Math.round(a / (PI / 12)) * PI / 12; i.yaw = r3(a); }
    else if (D.t === 'aim') { const q = this.atDepth(px, py, D.depth), X = q.x - i.x, Y = q.y - i.y, Zz = q.z - i.z; i.yaw = r3(Math.atan2(X, Zz)); i.pitch = r3(Math.atan2(Y, Math.hypot(X, Zz)) / D2R); }
    else this.bend(i, D, this.atDepth(px, py, D.depth));
    this.after(i);
  }
  after(i) { // it moved: whatever hangs on it, or what it hangs on, has to know
    if (i.seat) { const o = this.rt.get(i.seat.id); this.sync(i); if (o) i.seat.m = this.rel(o.v, i); } else if (i.hold) { const w = this.get(i.hold.id); this.sync(i); if (w) i.hold.m = this.inHand(i, this.worlds(w), i.hold.hand === 'left' ? HAND_L : HAND_R); } else this.sync(i);
  }
  bend(i, D, to) {
    const c = this.char(i), b = this.batch(i), j = D.j; delete i.at; poseWorlds(b, c);
    if (D.t === 'face') { const n = jointAt(b, HEAD, new THREE.Vector3()), f = _v.set(0, 0, 1).transformDirection(b.world[HEAD]); swing(b, c, HEAD, n.clone().addScaledVector(f, 0.34), to, 1.3); }
    else if (D.t === 'tip') swing(b, c, j, tipAt(b, j, new THREE.Vector3()), to, 1.4);
    else if (LIMB[j]) reach(b, c, j, to, j === FOOT_L || j === FOOT_R); else if (j === 2 || j === 4 || j === 6 || j === 8) point(b, c, j, to);
    else if (j === HEAD) swing(b, c, HEAD, jointAt(b, HEAD, new THREE.Vector3()), to, 1.0); else if (j === CHEST) swing(b, c, CHEST, jointAt(b, CHEST, new THREE.Vector3()), to, 1.3);
    else if (j === 0) { const h = hipAt(b, c, _v), d = _w.subVectors(to, h), s = Math.sin(i.yaw), k = Math.cos(i.yaw), r = i.pose.r; r[2] = clamp(r[2] + d.x * k - d.z * s, -1.4, 1.4); r[4] = clamp(r[4] + d.x * s + d.z * k, -1.4, 1.4); r[3] = clamp(r[3] + d.y, -0.95 * i.pose.s, 1.5); poseWorlds(b, c); D.feet.forEach((f, n) => reach(b, c, n ? FOOT_R : FOOT_L, f.clone(), true)); }
  }
  lift(x, y, id) {
    this.ptr.delete(id); if (this.ptr.size) { this.pinch = null; this.drag = null; return; } const D = this.drag; this.drag = null; this.pinch = null; if (!D) return; if (D.t !== 'look' && D.t !== 'pan') { if (this.moved >= 4) this.commit(); this.ui.tick(true); return; }
    if (D.t === 'look' && this.moved < 7 && performance.now() - this.t0 < 600) { const h = this.pick(x, y); this.offer = null; if (h && h.i) { this.sel = h.i.id; this.ui.draw('sel'); } else if (h) { this.offer = h; this.sel = null; this.ui.draw('sel'); } else if (this.sel) { this.sel = null; this.ui.draw(); } }
  }
  wheel(d, x, y) { const D = this.drag; if (D && D.depth) { D.depth = Math.max(0.3, D.depth * (1 - d * 0.03)); this.motion(x, y, [...this.ptr.keys()][0]); return; } this.dolly(-d * this.near() * 60); }
  near() { const i = this.cur; let d = 6; if (i) d = clamp(this.middle(i, _v).distanceTo(G.R.camera.position), 0.6, 60); return d * Math.tan(this.cam.fov * D2R / 2) * 2 / this.box.h; }
  slide(x, y) { const c = this.cam, e = G.R.camera.matrixWorld.elements; c.x += e[0] * x + e[4] * y; c.y += e[1] * x + e[5] * y; c.z += e[2] * x + e[6] * y; }
  dolly(k) { const d = this.dir(_v), c = this.cam; c.x += d.x * k; c.y += d.y * k; c.z += d.z * k; }
  around(a, b) { const p = this.middle(this.cur, new THREE.Vector3()), c = this.cam, x = c.x - p.x, y = c.y - p.y, z = c.z - p.z, r = Math.hypot(x, y, z), yaw = Math.atan2(x, z) + a, el = clamp(Math.asin(y / r) + b, -1.2, 1.5); c.x = p.x + Math.sin(yaw) * Math.cos(el) * r; c.z = p.z + Math.cos(yaw) * Math.cos(el) * r; c.y = Math.max(this.ground(c.x, c.z, p.y + 1) + 0.08, p.y + Math.sin(el) * r); this.lookTo(p); }

  // ------------------------------------------------------------ one frame
  street() { const out = []; for (const c of G.npc.chars) if (!this.gone.has(c) && !(c.vehicle && (this.gone.has(c.vehicle) || !this.env.cars))) out.push(c); for (const c of G.dolls.chars) out.push(c); const P = G.player.char; if (P.vehicle && !this.gone.has(P.vehicle)) out.push(P); return out; }
  shows(v) { return this.env.cars && !this.gone.has(v); }
  cars() { const l = []; for (const i of this.items) if (i.k === 'car') { const o = this.rt.get(i.id); if (o) l.push(o.v); } return l; }
  zone() { const c = this.cam; if (this.env.hall !== null && Math.hypot(c.x - HALL[0], c.z - HALL[1]) < 200) return null; const P = G.player; if (P.interior && Math.hypot(P.char.x - c.x, P.char.z - c.z) < 120) return P.interior; for (const r of G.indoors) if (c.x > r.x0 && c.x < r.x1 && c.z > r.z0 && c.z < r.z1 && c.y < r.h && (!r.test || r.test(c.x, c.z))) return r; return null; }
  frame(dt, ms, input) {
    const R = G.R; this.t += dt; input.update(dt); G.paused = true; if (input.pressed.menu) this.ui.esc(); if (!this.on) return; this.ui.padMouse(dt); this.fly(dt, input); input.consumeLook();
    this.sky(); for (const i of this.items) if (i.k === 'fx' && i.live) { const o = this.rt.get(i.id); if (o) setFx(o.m, i, (i.t + this.t * 0.35) % 1); } this.follow(); this.aim(); const z = R.indoorZone = this.zone(); if (z) { const m = z.mood && z.mood.tint; U.uInTint.value.set(m ? m[0] : 1, m ? m[1] : 1, m ? m[2] : 1); } const k = z && z.k !== undefined ? z.k * U.uNight.value : z ? (z.day ? z.day + (1 - z.day) * U.uNight.value : 1) : 0; U.uIndoor.value += (k - U.uIndoor.value) * Math.min(1, dt * 6);
    this.world(dt); this.ui.frame(dt); G.audio.update(dt); this.shot(null, dt); input.endFrame();
  }
  world(dt) { // everything that stands in the picture
    const R = G.R; G.city.update(R.camera.position); const cr = G.renderers.chars, st = this.env.people ? this.street() : []; settle(st); cr.begin(R.camera); for (const c of st) cr.push(c); cr.end();
    this.people.begin(R.camera); const own = []; for (const i of this.items) if (i.k === 'who') { const c = this.char(i); if (!c) continue; this.people.push(c); if (!i.seat && i.y - this.floor(i.x, i.z, i.y + 0.3) < 0.2) own.push(c); } this.people.end();
    G.vehicles.render(R.camera, dt); if (G.blobs) G.blobs.update(st.concat(own)); if (G.lights) G.lights.render(R.scene); for (const i of this.items) if (i.k === 'light' && !i.off && i.halo) { const c = rgb(i.c), q = i.halo * (R.ultra ? 1.4 : 1); G.glow.add(i.x, i.y, i.z, 0.25 + i.halo * 0.7, c[0] * q, c[1] * q, c[2] * q); } G.glow.flush();
    if (R.fx) { this.lamps.update(this.items); const i = this.cur; R.fx.view(this.cam.x + Math.sin(this.cam.yaw) * 14, this.cam.z + Math.cos(this.cam.yaw) * 14, this.env.shd || 45); this.lampT = (this.lampT || 0) + 1; if (this.lampT % 20 === 0) R.fx.lampInit = false; }
  }
  // render.js hands the last step over to this
  drawScene(scene, cam) { this.dev.render(scene, cam, this); }
  shot(size, dt) { G.R.render(dt); }

  // ------------------------------------------------------------ taking the picture
  async take() {
    if (this.busy) return; this.busy = true; const R = G.R, r = R.r, [name, W0, H0] = SHAPES[this.photo.shape]; let W = W0, H = H0; const lim = Math.min(r.capabilities.maxTextureSize, R.mobile ? 2048 : 8192); if (Math.max(W, H) > lim) { const k = lim / Math.max(W, H); W = Math.round(W * k); H = Math.round(H * k); }
    this.ui.flash(); let cv = null;
    try {
      const box = R.box; R.box = { w: W, h: H, pr: 1 }; R.resize(); this.follow(); this.aim(); for (let k = 0; k < (R.fx ? 2 : 1); k++) { this.world(0); R.render(0); } cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d'); x.drawImage(G.input.canvas, 0, 0, W, H); R.box = box;
      await this.overlay(x, W, H);
    } catch (e) { console.error(e); cv = null; } finally { this.fit(); this.busy = false; }
    if (!cv) { G.ui.toast('Photo Studio', 'That did not work. Try a smaller size.'); return; }
    const blob = await new Promise((k) => cv.toBlob(k, 'image/png')); if (!blob) return; const p = { url: URL.createObjectURL(blob), blob, w: W, h: H, name: `miami-theft-${W}x${H}-${this.shots.length + 1}.png`, n: name }; this.shots.unshift(p); while (this.shots.length > 12) URL.revokeObjectURL(this.shots.pop().url); this.ui.shotTaken(p);
  }
  // your logo and the pink fade, if you want them
  async overlay(x, W, H) {
    const P = this.photo, side = P.where; if (P.fade !== 'none') { const w = W * 0.62, right = side === 'right', g = x.createLinearGradient(right ? W : 0, 0, right ? W - w : w, 0), C = { pink: '255,47,150', violet: '96,40,214', dark: '14,7,22' }[P.fade]; g.addColorStop(0, `rgba(${C},0.94)`); g.addColorStop(0.45, `rgba(${C},0.5)`); g.addColorStop(1, `rgba(${C},0)`); x.fillStyle = g; x.fillRect(0, 0, W, H); }
    if (!P.logo) return; const im = await this.logo(); if (!im) return; const w = Math.min(W * P.size, H * 0.86 * 555 / 222), h = w * 222 / 555, m = Math.min(W, H) * 0.06, px = side === 'right' ? W - w - m : side === 'left' ? m : (W - w) / 2, py = side === 'bottom' ? H - h - m : side === 'top' ? m : (H - h) / 2; x.shadowColor = 'rgba(20,4,30,0.55)'; x.shadowBlur = H * 0.03; x.shadowOffsetY = H * 0.008; x.drawImage(im, px, py, w, h); x.shadowColor = 'transparent';
  }
  async logo() { if (this._logo) return this._logo; const s = document.getElementById('logo'); if (!s) return null; let defs = ''; document.querySelectorAll('svg defs').forEach((d) => { defs += d.outerHTML; }); const src = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 555 222" width="2220" height="888">${defs}${s.innerHTML}</svg>`, im = new Image(); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(src); try { await im.decode(); } catch (e) { return null; } return (this._logo = im); }

  // ------------------------------------------------------------ scenes you keep
  store() { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { return []; } }
  write(l) { try { localStorage.setItem(KEY, JSON.stringify(l)); return true; } catch (e) { G.ui.toast('Photo Studio', 'There is no room left to keep this scene. Delete an old one.'); return false; } }
  keep(name) { if (!this.items.length) return; const l = this.store().filter((s) => s.name !== name), s = { name, at: Date.now(), d: JSON.parse(this.state()), cam: Object.assign({}, this.cam), views: this.views, photo: this.photo }; l.unshift(s); return this.write(l.slice(0, 24)); }
  load(s) { this.put(JSON.parse(JSON.stringify(s.d))); this.last = this.state(); this.undo = []; this.redo = []; Object.assign(this.cam, s.cam); this.views = s.views || []; Object.assign(this.photo, s.photo); this.sel = null; if (this.me) this.gone.add(G.player.char); this.fit(); this.ui.draw(); }
  forget(name) { this.write(this.store().filter((s) => s.name !== name)); this.ui.draw(); }
  clear() { for (const i of this.items) this.drop(i); this.items = []; this.sel = null; this.commit(); this.ui.draw(); }

  // ------------------------------------------------------------ keys of its own
  keys(on) {
    if (!on) { if (this._k) window.removeEventListener('keydown', this._k, true); this._k = null; return; }
    this._k = (e) => {
      if (!this.on || !e.isTrusted) return; const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && e.target.type !== 'range' && e.target.type !== 'checkbox' && e.target.type !== 'color'; if (typing) { if (e.code === 'Enter') e.target.blur(); return; } const i = this.cur, cmd = e.ctrlKey || e.metaKey, c = e.code; let did = true;
      if (cmd && c === 'KeyZ') this.back(e.shiftKey ? 1 : -1); else if (cmd && c === 'KeyY') this.back(1); else if (cmd && c === 'KeyD') { if (i) this.copy(i); } else if (cmd) return; else if ((c === 'Delete' || c === 'Backspace') && i) this.remove(i); else if (c === 'KeyF' && i) this.frameUp(i, (this.cam.yaw + PI - i.yaw) / D2R, 8, 0.7); else if (c === 'KeyG' && i) this.down(i); else if (c === 'KeyH') this.ui.fold(); else if (c === 'KeyC') { this.orbit = !this.orbit; this.ui.top(); } else if (c === 'Enter' || c === 'KeyP') this.take(); else did = false;
      if (did) { e.preventDefault(); e.stopImmediatePropagation(); }
    };
    window.addEventListener('keydown', this._k, true);
  }
}
