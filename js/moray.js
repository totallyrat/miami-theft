// The Moray, inside. Own Cutler Point Port and you can walk aboard: the hatch on her foredeck, a ladder down, and
// she's a lot bigger in here than she looks from the pier. Two decks, built far outside the map like the heist levels:
//   Deck 1   the hatch well and the crew bunks, the planning room (Pixel lives aboard now; the holo table plans the
//            Billionaire Bunker Raid, bunkerraid.js) and the bridge (Captain Ruiz, the helm, the periscope, the
//            viewport onto the water)
//   Deck 2   the moon bay: a moon pool in the floor and a helicopter lift. Buy a helicopter here; then text Captain
//            Ruiz from anywhere and it launches through the roof doors and comes down next to you.
// Also shared with bunkerraid.js: the sea + water shaders, the ladder climb, the eased camera dolly, the deck hatch.
import * as THREE from './three.js';
import { G, bus, dist, angDiff, fmtMoney, pick, clamp, escapeHtml } from './game.js';
import { GeoBuilder, F } from './models.js';
import { VEH } from './vehicles.js';
import { MAT } from './render.js';
import { Character } from './characters.js';
import { PORT } from './map.js';
import { ANCHORS, HELI_Z, PLAT_HI, BAY_Z, BAY_OUT } from './port.js';
import { box, wall, solid, sign, lamp } from './casinobh.js';
import { glowMat } from './vossbunker.js';
import * as FN from './furniture.js';
import * as K from './inkit.js';

export const DECK1 = { id: 'MORAY1', label: 'The Moray · Deck 1', ox: 16000, oz: 0, W: 9, D: 34, H: 3.0, floor: 0x2b3036, wall: 0xe6e0d2, wf: F.STUCCO, camMax: 2.4, mood: { sky: 0xe0f0f6, amb: 1.1, lamp: 0xffd6a0, pow: 1.4, tint: [1.02, 0.99, 0.96] } };
export const DECK2 = { id: 'MORAY2', label: 'The Moray · Moon Bay', ox: 16000, oz: 80, W: 16, D: 30, H: 7.5, floor: 0x4a525a, wall: 0xb4bec4, wf: F.STUCCO, camMax: 4.2, mood: { sky: 0xd4eef6, amb: 1.1, lamp: 0xffe2b8, pow: 1.7, tint: [0.97, 1.0, 1.01] } };
export const HELI_PRICE = 1250000, BOAT_PRICE = 220000;
export const HATCH_Z = 12;   // the deck hatch, sub-local (the bow is +z)
export const DECK_Y = 2.06;  // the top of her hull, sub-local
const STEEL = 0x4a5058, DARK = 0x15181c, YEL = 0xffc21f, CYAN = 0x29f0ff;
const RUIZ = 'cit06', PIXEL = 'cit03', HAND = 'cit05';
export const ease = (k) => k * k * (3 - 2 * k);
const W1 = (x, z) => [DECK1.ox + x, DECK1.oz + z], W2 = (x, z) => [DECK2.ox + x, DECK2.oz + z];

// ---------------------------------------------------------------- shaders
// looking out at the water: a waterline + light rays near the surface, black-blue and drifting snow deep down
export function seaMat() {
  return new THREE.ShaderMaterial({
    defines: G.R.ultra ? { ULTRA: 1 } : {},
    uniforms: { uT: { value: 0 }, uDepth: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uT; uniform float uDepth; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main(){
        vec2 uv = vUv;
        float line = 0.74 + 0.025 * sin(uv.x * 14.0 + uT * 1.4) + 0.012 * sin(uv.x * 37.0 - uT * 2.1) + uDepth * 0.7;
        vec3 deep = mix(vec3(0.02, 0.17, 0.24), vec3(0.0, 0.025, 0.06), uDepth);
        vec3 shal = mix(vec3(0.07, 0.38, 0.47), vec3(0.01, 0.07, 0.13), uDepth);
        vec3 c = mix(deep, shal, smoothstep(0.0, 1.0, uv.y));
        float rays = pow(max(0.0, sin(uv.x * 8.0 + sin(uv.y * 3.0 + uT * 0.4) * 1.4 + uT * 0.2)), 8.0) * uv.y * (1.0 - uDepth * 0.85);
        c += vec3(0.25, 0.45, 0.5) * rays * 0.4;
        vec2 g = vec2(uv.x * 34.0, uv.y * 20.0 + uT * 0.5); vec2 id = floor(g); vec2 f = fract(g) - 0.5;
        float s = step(0.9, h(id)) * smoothstep(0.14, 0.0, length(f + vec2(sin(uT * 0.7 + h(id) * 6.0) * 0.25, 0.0)));
        c += vec3(0.55, 0.65, 0.65) * s * (0.25 + 0.35 * uDepth);
        if (uv.y > line) c = mix(vec3(0.45, 0.52, 0.56), vec3(0.62, 0.7, 0.74), clamp((uv.y - line) * 4.0, 0.0, 1.0));
        c += vec3(0.4, 0.7, 0.8) * smoothstep(0.014, 0.0, abs(uv.y - line)) * (1.0 - uDepth);
        #ifdef ULTRA
          c = pow(max(c, 0.0), vec3(2.2)) * 1.6;
        #endif
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
}
// a pool / basin surface: slow interference ripples, caustic highlights, a little see-through
export function waterMat(hex = 0x0b4a56) {
  return new THREE.ShaderMaterial({
    defines: G.R.ultra ? { ULTRA: 1 } : {},
    uniforms: { uT: { value: 0 }, uCol: { value: new THREE.Color(hex) } },
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float uT; uniform vec3 uCol; varying vec3 vW;
      void main(){
        vec2 p = vW.xz * 0.45;
        float w = sin(p.x * 2.3 + uT * 1.2) * sin(p.y * 1.9 - uT * 0.9) + 0.5 * sin((p.x - p.y) * 3.7 + uT * 1.7) + 0.25 * sin((p.x + p.y) * 6.1 - uT * 2.6);
        float hi = smoothstep(0.6, 1.3, w);
        vec3 c = uCol * (0.6 + 0.22 * w) + vec3(0.35, 0.75, 0.8) * hi * 0.32;
        #ifdef ULTRA
          c = pow(max(c, 0.0), vec3(2.2)) * 1.5;
        #endif
        gl_FragColor = vec4(c, 0.93);
      }`,
    transparent: true, depthWrite: false,
  });
}

// ---------------------------------------------------------------- cutscene helpers (shared)
// an eased camera move: starts and ends at rest. from/to = [px, py, pz, lx, ly, lz]; returns a done flag for yield
export function dolly(CS, from, to, secs) {
  let t = 0, done = false;
  const c = CS.cam;
  CS.tasks.push((dt) => {
    t = Math.min(secs, t + dt);
    const k = ease(t / secs);
    c.tPos.set(from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k, from[2] + (to[2] - from[2]) * k);
    c.tLook.set(from[3] + (to[3] - from[3]) * k, from[4] + (to[4] - from[4]) * k, from[5] + (to[5] - from[5]) * k);
    c.lerp = 99;
    if (t >= secs) { done = true; return true; }
    return false;
  });
  return () => done;
}
// the camera rides along with something: off = offset from it, look = look offset; stops when stop() says so
export function follow(CS, obj, off, look, stop, smooth = 5) {
  const c = CS.cam;
  CS.tasks.push((dt) => {
    if (dt > 50 || stop()) return true;
    const p = obj.position || obj, y = p.y || 0;
    c.tPos.set(p.x + off[0], y + off[1], p.z + off[2]); c.tLook.set(p.x + look[0], y + look[1], p.z + look[2]); c.lerp = smooth;
    return false;
  });
}
// walk a character (no physics: decks, gangplanks, ladders) at a steady pace, turning smoothly; y blends along
export function* stroll(CS, c, x, z, y, speed = 1.6) {
  const x0 = c.x, z0 = c.z, y0 = c.y, d = Math.hypot(x - x0, z - z0) || 0.01, secs = d / speed;
  let t = 0, done = false;
  const want = Math.atan2(x - x0, z - z0);
  CS.tasks.push((dt) => {
    t = Math.min(secs, t + dt);
    const k = t / secs;
    c.x = x0 + (x - x0) * k; c.z = z0 + (z - z0) * k; c.y = y0 + (y - y0) * k;
    c.vx = (x - x0) / secs; c.vz = (z - z0) / secs;
    c.yaw += angDiff(want, c.yaw) * Math.min(1, dt * 9);
    if (t >= secs) { c.vx = c.vz = 0; c.yaw = want; done = true; return true; }
    return false;
  });
  yield () => done;
}
// up or down a ladder: hand over hand, a little surge on every rung, eased in and out
export function* climb(CS, c, x, z, yaw, y0, y1, secs) {
  c.x = x; c.z = z; c.y = y0; c.yaw = yaw; c.vx = c.vz = 0;
  c.pose.activity = 'climb'; c.pose.actT = 0; c.pose.climbDir = y1 > y0 ? 1 : -1; c.weapon = null;
  const rungs = Math.max(2, Math.round(Math.abs(y1 - y0) / 0.55));
  let t = 0, done = false;
  CS.tasks.push((dt) => {
    t = Math.min(secs, t + dt);
    const k = t / secs;
    c.y = y0 + (y1 - y0) * ease(k) + Math.sin(k * Math.PI * 2 * rungs) * 0.03 * Math.sin(k * Math.PI);
    if (t >= secs) { c.y = y1; c.pose.activity = null; c.pose.rootPitch = 0; c.pose.rootY = 0; done = true; return true; }
    return false;
  });
  yield () => done;
}
// a value that eases from a to b over secs (set(v) each frame); returns a done flag
export function tween(CS, a, b, secs, set, curve = ease) {
  let t = 0, done = false;
  CS.tasks.push((dt) => {
    t = Math.min(secs, t + dt);
    set(a + (b - a) * curve(t / secs));
    if (t >= secs) { done = true; return true; }
    return false;
  });
  return () => done;
}
// the round hatch on a sub's foredeck (a coaming + a lid on a hinge); returns the lid (rotation.x 0 shut, 1.95 open)
export function addHatch(sub) {
  const g = new THREE.Group();
  g.position.set(0, DECK_Y, HATCH_Z);
  const cb = new GeoBuilder();
  cb.cyl(0, -0.12, 0, 0.64, 0.28, 18, 0x2a2e33, F.METAL); cb.cyl(0, 0.155, 0, 0.5, 0.02, 18, 0x050607);
  g.add(new THREE.Mesh(cb.build(), MAT.lite));
  const lid = new THREE.Group();
  lid.position.set(0, 0.16, 0.6); // hinged on the bow side
  const lb = new GeoBuilder();
  lb.cyl(0, 0, -0.6, 0.6, 0.1, 18, 0x3a3f46, F.METAL);
  lb.cyl(0, 0.1, -0.6, 0.26, 0.05, 12, 0x8a8f96, F.METAL); lb.box(0, 0.1, -0.6, 0.62, 0.05, 0.06, 0x8a8f96, F.METAL); lb.box(0, 0.1, -0.6, 0.06, 0.05, 0.62, 0x8a8f96, F.METAL);
  lb.box(0, -0.04, -0.02, 0.4, 0.14, 0.14, 0x2a2e33, F.METAL); // the hinge
  lid.add(new THREE.Mesh(lb.build(), MAT.lite));
  g.add(lid);
  sub.add(g);
  return lid;
}
// open / shut the lid with a bit of weight to it (swings, overshoots, settles)
export function swingLid(CS, lid, open, secs = 0.9) {
  const a = lid.rotation.x, b = open ? 1.95 : 0;
  bus.emit('sound', 'door');
  return tween(CS, a, b, secs, (v) => { lid.rotation.x = v; }, (k) => { const e = 1 - Math.pow(1 - k, 3); return e + Math.sin(k * Math.PI) * 0.06; });
}
// a ladder (two rails + rungs) between y0 and y1, facing the way the climber faces (yaw)
function ladder(b, x, z, yaw, y0, y1) {
  b.push(new THREE.Matrix4().makeTranslation(x, 0, z).multiply(new THREE.Matrix4().makeRotationY(yaw)));
  for (const s of [-1, 1]) b.box(s * 0.24, y0, 0, 0.05, y1 - y0, 0.05, 0xa8adb4, F.METAL);
  for (let y = y0 + 0.3; y < y1 - 0.05; y += 0.32) b.box(0, y, 0, 0.48, 0.035, 0.035, 0xc8ccd2, F.METAL);
  b.pop();
}

// ---------------------------------------------------------------- the decks
const TEAK = 0x9a6a40, WAL = 0x5e3c2a, BRASS = 0xc9a050, HULLC = 0xe6e0d2, TEAL = 0x2f6a74, WARM = 0xffdca0, PI = Math.PI;
// a brass porthole with the sea in it (inside K.onWall)
function porthole(b, x, y, r = 0.32, seed = 0) { b.cyl(x, y, 0.0, r * 1.35, 0.05, 30, BRASS, F.METAL, 'z'); b.cyl(x, y, 0.05, r * 1.18, 0.04, 30, K.shade(BRASS, 0.8), F.METAL, 'z'); b.cyl(x, y, 0.09, r, 0.006, 30, 0x1a6f8a, F.EMIT, 'z'); b.cyl(x - r * 0.1, y + r * 0.3, 0.096, r * 0.62, 0.003, 24, 0x2f93ac, F.EMIT, 'z'); for (let k = 0; k < 8; k++) { const a = k / 8 * PI * 2; b.cyl(x + Math.cos(a) * r * 1.26, y + Math.sin(a) * r * 1.26, 0.05, 0.025, 0.025, 8, 0xe9d08a, F.METAL, 'z'); } const fx = x + ((seed * 7) % 5 - 2) * r * 0.16, fy = y - r * 0.15; b.sphere(fx, fy, 0.1, r * 0.24, r * 0.11, 0.004, 12, 6, seed % 2 ? 0xffb04a : 0x0f4a5e, F.EMIT); b.tri([fx - r * 0.2, fy, 0.103], [fx - r * 0.42, fy + r * 0.13, 0.103], [fx - r * 0.42, fy - r * 0.13, 0.103], seed % 2 ? 0xffb04a : 0x0f4a5e, F.EMIT); }
// a watertight door standing open: an oval brass-edged frame in a bulkhead, the leaf folded back on the wall with its wheel
function bulkhead(b, z, hw, H, name, back) {
  for (const s of [-1, 1]) { b.boxMM(s > 0 ? 0.85 : -hw, 0, z - 0.2, s > 0 ? hw : -0.85, H, z + 0.2, HULLC, F.STUCCO); FN.rbox(b, s * 0.93 - 0.1, 0, z - 0.27, s * 0.93 + 0.1, 2.25, z + 0.27, 0.05, BRASS, F.METAL); for (const f of [-1, 1]) { K.onWall(b, 0, z + f * 0.2, f > 0 ? 0 : PI, () => { b.boxMM(s > 0 ? 1.05 : -hw, 0, 0, s > 0 ? hw : -1.05, 0.95, 0.03, TEAK, F.WOOD); b.boxMM(s > 0 ? 1.05 : -hw, 0.95, 0, s > 0 ? hw : -1.05, 1.0, 0.05, BRASS, F.METAL); }); } }
  b.boxMM(-0.85, 2.15, z - 0.2, 0.85, H, z + 0.2, HULLC, F.STUCCO, { bottom: true }); FN.rbox(b, -1.03, 2.12, z - 0.27, 1.03, 2.32, z + 0.27, 0.05, BRASS, F.METAL); for (const s of [-1, 1]) for (const f of [-1, 1]) { b.push(new THREE.Matrix4().makeTranslation(s * 0.75, 2.05, z).multiply(new THREE.Matrix4().makeRotationZ(s * PI / 4))); if (f > 0) b.boxMM(-0.14, -0.04, -0.24, 0.14, 0.04, 0.24, BRASS, F.METAL, { bottom: true }); b.pop(); } b.boxMM(-0.85, 0, z - 0.24, 0.85, 0.05, z + 0.24, 0x8a9096, F.METAL);
  K.onWall(b, 1.75, z + (back ? 0.2 : -0.2), back ? 0 : PI, () => { FN.rbox(b, -0.62, 0.22, 0.05, 0.62, 2.1, 0.14, 0.05, 0xc3c8ce, F.METAL); FN.rbox(b, -0.5, 0.36, 0.14, 0.5, 1.96, 0.17, 0.05, 0xb1b7be, F.METAL); K.vaultWheel(b, 0, 1.2, 0.18, 0.24, 5, BRASS); });
  for (const f of [-1, 1]) K.onWall(b, 0, z + f * 0.28, f > 0 ? 0 : PI, () => K.plate(b, f > 0 ? name[1] : name[0], 2.4, 1.5, 0.3, 0xffe2a8, 0x24303a));
}
function buildDeck1(lv) {
  const L = lv.L, hw = L.W / 2, hd = L.D / 2, P = lv.pts, H = L.H, HX0 = -3.6, HX1 = -2.2, HZ0 = -12.2, HZ1 = -10.8;
  const col = (x0, z0, x1, z1, h) => G.city.collider(L.ox + x0, L.oz + z0, L.ox + x1, L.oz + z1, h, 'wall', -1);
  // the hull (what you can't walk through) and a floor with a hole in it for the ladder down to the moon bay
  for (const [x0, z0, x1, z1] of [[-hw, -hd, hw, HZ0], [-hw, HZ1, hw, hd], [-hw, HZ0, HX0, HZ1], [HX1, HZ0, hw, HZ1]]) box(lv, x0, z0, x1, z1, -0.1, 0.005, L.floor);
  box(lv, -hw, -hd, hw, hd, H, H + 0.3, 0xe6e0d2, F.STUCCO, { top: false, bottom: true });
  wall(lv, -hw - 0.4, -hd - 0.4, hw + 0.4, -hd); wall(lv, -hw - 0.4, hd, hw + 0.4, hd + 0.4); wall(lv, -hw - 0.4, -hd, -hw, hd); wall(lv, hw, -hd, hw + 0.4, hd);
  for (const bz of [-8, 6]) { col(-hw, bz - 0.2, -0.85, bz + 0.2, H); col(0.85, bz - 0.2, hw, bz + 0.2, H); }
  for (const c of [[HX0 - 0.05, HZ0 - 0.05, HX0, HZ1, 1.1], [HX1, HZ0 - 0.05, HX1 + 0.05, HZ1, 1.1], [HX0 - 0.05, HZ0 - 0.05, HX1 + 0.05, HZ0, 1.1], [HX0, HZ1 - 0.05, HX0 + 0.3, HZ1 + 0.05, 1.1], [HX1 - 0.3, HZ1 - 0.05, HX1, HZ1 + 0.05, 1.1], [hw - 1, -16.4, hw, -14.2, 0.6], [hw - 1, -13.9, hw, -11.7, 0.6], [-hw, -16.6, -hw + 0.6, -13.65, 2.1], [-1.7, -2.1, 1.7, 0.1, 0.96], [hw - 0.9, 1.2, hw, 4.0, 0.76], [-1.7, 14.2, 1.7, 15.3, 1.05], [-1.5, 12.15, -0.9, 12.8, 0.6], [0.9, 12.15, 1.5, 12.8, 0.6], [-0.2, 9.4, 0.2, 9.8, H], [-hw, 9, -hw + 0.9, 12, 1], [hw - 1, 9, hw, 11.6, 0.9]]) col(...c);
  P.down = { x: L.ox + (HX0 + HX1) / 2, z: L.oz + HZ1 + 0.5 }; P.downLadder = { x: L.ox + (HX0 + HX1) / 2, z: L.oz + HZ0 + 0.45 };
  P.up = { x: L.ox, z: L.oz - 14.3 }; P.upLadder = { x: L.ox, z: L.oz - 14.85 };
  P.table = { x: L.ox, z: L.oz - 1.0 }; P.pixel = { x: L.ox + hw - 1.25, z: L.oz + 2.6, yaw: Math.PI / 2 }; P.scope = { x: L.ox, z: L.oz + 9.0 };
  P.view = { x: L.ox, y: 1.75, z: L.oz + hd - 0.12, w: 7.6, h: 1.8 }; P.ruiz = { x: L.ox, z: L.oz + 12.9, yaw: 0 };
  ladder(lv.b, L.ox + (HX0 + HX1) / 2, L.oz + HZ0 + 0.1, 0, -2.6, 1.1); ladder(lv.b, L.ox, L.oz - 15.25, 0, 0, H + 0.2);
  for (const [x, z] of [[0, -14.5], [0, -10], [0, -5], [0, 0.5], [0, 4.5], [0, 8.5], [0, 13]]) lv.lights.push(L.ox + x, H - 0.5, L.oz + z);
  K.inLevel(lv, (b) => {
    // teak planks with black seams, a brass-edged grating with light under it down each side
    for (let x = -hw, k = 0; x < hw - 0.01; x += 0.225, k++) for (const [z0, z1] of [[-hd, HZ0], [HZ0, HZ1], [HZ1, hd]]) { if (z0 === HZ0 && x + 0.2 > HX0 && x < HX1) continue; b.boxMM(x + 0.008, 0, z0, x + 0.217, 0.014, z1, K.shade(TEAK, 0.9 + ((k * 5) % 7) * 0.035), F.WOOD); }
    for (const s of [-1, 1]) { K.floor(b, s * 1.25 - 0.05, -hd, s * 1.25 + 0.05, hd, 0.018, WARM, F.EMIT); K.floor(b, s * 1.25 - 0.09, -hd, s * 1.25 - 0.05, hd, 0.02, BRASS, F.METAL); K.floor(b, s * 1.25 + 0.05, -hd, s * 1.25 + 0.09, hd, 0.02, BRASS, F.METAL); }
    // the pressure hull: walls that curve into the ceiling, a rib every two metres, teak below a brass rail, portholes
    const arc = [[hw, 1.75], [hw - 0.07, 2.15], [hw - 0.28, 2.5], [hw - 0.62, 2.76], [hw - 1.1, 2.93], [hw - 1.6, 2.985]];
    for (const s of [-1, 1]) {
      for (let k = 1; k < arc.length; k++) { const [x0, y0] = arc[k - 1], [x1, y1] = arc[k], p = [s * x0, y0, -hd], q = [s * x1, y1, -hd], r = [s * x1, y1, hd], u = [s * x0, y0, hd]; if (s > 0) b.quad(p, u, r, q, HULLC, F.STUCCO); else b.quad(p, q, r, u, HULLC, F.STUCCO); for (let z = -hd + 1; z < hd; z += 2) { const w = 0.07, d = 0.09, f = (i) => [s * (arc[i][0] - d * (i < 3 ? 1 : 0.4)), arc[i][1] - d * (i < 2 ? 0 : i < 4 ? 0.7 : 1)], [a0, b0] = f(k - 1), [a1, b1] = f(k), P4 = [[a0, b0, z - w], [a0, b0, z + w], [a1, b1, z + w], [a1, b1, z - w]]; b.quad(...(s > 0 ? P4 : P4.reverse()), 0xc3c8ce, F.METAL); for (const e of [-1, 1]) { const S4 = [[s * x0, y0, z + e * w], [a0, b0, z + e * w], [a1, b1, z + e * w], [s * x1, y1, z + e * w]]; b.quad(...S4, 0x9aa0a6); b.quad(...S4.slice().reverse(), 0x9aa0a6); } } }
      K.onWall(b, s * hw, 0, -s * PI / 2, () => { for (let z = -hd + 1; z < hd; z += 2) b.boxMM(z - 0.07, 0, 0, z + 0.07, 1.75, 0.09, 0xc3c8ce, F.METAL); b.boxMM(-hd, 0, 0, hd, 0.95, 0.045, TEAK, F.WOOD); for (let z = -hd + 0.25; z < hd; z += 0.25) b.boxMM(z - 0.006, 0.1, 0.045, z + 0.006, 0.9, 0.05, WAL, F.WOOD); b.boxMM(-hd, 0.95, 0, hd, 1.0, 0.1, BRASS, F.METAL); b.boxMM(-hd, 0, 0, hd, 0.09, 0.07, WAL, F.WOOD); });
    }
    // pipework in brass and copper, a light trough down the middle, valves
    for (const s of [-1, 1]) { b.cyl(s * 2.55, H - 0.14, -hd, 0.055, L.D, 12, 0xb8703a, F.METAL, 'z'); b.cyl(s * 2.36, H - 0.1, -hd, 0.035, L.D, 10, BRASS, F.METAL, 'z'); b.cyl(s * 2.22, H - 0.09, -hd, 0.03, L.D, 10, 0x3a7a8a, F.METAL, 'z'); for (let z = -15; z < 16; z += 4) { b.boxMM(s * 2.38 - 0.28, H - 0.06, z - 0.05, s * 2.38 + 0.28, H, z + 0.05, 0x8a9096, F.METAL, { bottom: true }); b.cyl(s * 2.55, H - 0.14, z + 1.4 - 0.08, 0.08, 0.16, 12, 0xd98a4a, F.METAL, 'z'); } } for (let z = -hd + 1; z < hd - 1; z += 2) { FN.rbox(b, -0.34, H - 0.07, z + 0.2, 0.34, H, z + 1.8, 0.03, 0x8a9096, F.METAL); b.boxMM(-0.28, H - 0.08, z + 0.26, 0.28, H - 0.069, z + 1.74, 0xfff0d2, F.EMIT, { bottom: true }); }
    // ---- the hatch well + the crew cabin: bunks with curtains and reading lamps, lockers, a brass bell, the ship's plate
    b.cyl(0, H - 0.32, -14.6, 0.82, 0.32, 32, BRASS, F.METAL); b.cyl(0, H - 0.33, -14.6, 0.66, 0.02, 32, 0x0c1216); K.border(b, -0.9, -15.5, 0.9, -13.7, 0.08, HAZY, F.EMIT, 0.022);
    for (const z of [-16.4, -13.9]) { FN.rbox(b, hw - 1.02, 0.08, z, hw - 0.05, 0.42, z + 2.2, 0.03, WAL, F.WOOD); FN.rbox(b, hw - 0.98, 0.42, z + 0.04, hw - 0.06, 0.6, z + 2.16, 0.06, 0xf0e9dc, F.CLOTH); FN.rbox(b, hw - 0.99, 0.5, z + 0.04, hw - 0.05, 0.64, z + 1.5, 0.05, TEAL, F.CLOTH); FN.rbox(b, hw - 0.85, 0.6, z + 1.65, hw - 0.2, 0.74, z + 2.08, 0.06, 0xffffff, F.CLOTH); FN.rbox(b, hw - 1.02, 1.42, z, hw - 0.05, 1.56, z + 2.2, 0.03, WAL, F.WOOD); FN.rbox(b, hw - 0.98, 1.56, z + 0.04, hw - 0.06, 1.72, z + 2.16, 0.06, 0xf0e9dc, F.CLOTH); FN.rbox(b, hw - 0.99, 1.62, z + 0.04, hw - 0.05, 1.76, z + 1.5, 0.05, 0x8a3a3a, F.CLOTH); for (const e of [0.02, 2.14]) FN.rbox(b, hw - 1.04, 0, z + e - 0.03, hw - 0.96, 2.35, z + e + 0.09, 0.02, WAL, F.WOOD); for (const y of [1.36, 2.3]) b.boxMM(hw - 0.4, y, z + 1.7, hw - 0.12, y + 0.03, z + 2.0, WARM, F.EMIT, { bottom: true }); for (let k = 0; k < 4; k++) b.cyl(hw - 1.03, 0.7, z + 0.12 + k * 0.09, 0.045, 0.72, 8, k % 2 ? TEAL : K.shade(TEAL, 0.85), F.CLOTH); }
    K.onWall(b, -hw, -15.1, PI / 2, () => { K.lockers(b, 6, 0x3f6a74, 1.95, true); b.boxMM(-1.6, 1.98, 0.0, 1.6, 2.02, 0.5, WAL, F.WOOD); }); K.onWall(b, 0, -hd, 0, () => { FN.rbox(b, -1.5, 1.15, 0.0, -0.75, 1.65, 0.05, 0.02, BRASS, F.METAL); K.word(b, 'MORAY', -1.12, 1.42, 0.055, 0.6, 0.13, 0x3a2a14, false, 2); K.word(b, 'M-05', -1.12, 1.24, 0.055, 0.34, 0.08, 0x3a2a14, false); b.taper(1.3, 1.5, 0.22, 0.34, 0.34, 0.3, 0.16, 0.16, BRASS, F.METAL); b.boxMM(1.27, 1.8, 0, 1.33, 1.86, 0.25, WAL, F.WOOD); for (const x of [-3.2, 3.2]) porthole(b, x, 1.6, 0.34, x > 0 ? 1 : 2); });
    // the shaft down to the moon bay and its brass railing
    for (const [x0, z0, x1, z1] of [[HX0, HZ0, HX0 + 0.05, HZ1], [HX1 - 0.05, HZ0, HX1, HZ1], [HX0, HZ0, HX1, HZ0 + 0.05], [HX0, HZ1 - 0.05, HX1, HZ1]]) b.boxMM(x0, -2.6, z0, x1, 0.01, z1, 0x4a565e, F.METAL); b.boxMM(HX0, -2.6, HZ0, HX1, -2.55, HZ1, 0x1a5f70, F.EMIT); K.border(b, HX0 - 0.12, HZ0 - 0.12, HX1 + 0.12, HZ1 + 0.12, 0.12, HAZY, 255, 0.02);
    for (const y of [0.55, 1.02]) { for (const x of [HX0 - 0.03, HX1 + 0.03]) b.cyl(x, y, HZ0, 0.022, HZ1 - HZ0, 10, BRASS, F.METAL, 'z'); b.cyl(HX0 - 0.03, y, HZ0 - 0.03, 0.022, HX1 - HX0 + 0.06, 10, BRASS, F.METAL, 'x'); for (const x of [HX0, HX1 - 0.3]) b.cyl(x, y, HZ1 + 0.02, 0.022, 0.3, 10, BRASS, F.METAL, 'x'); } for (const [x, z] of [[HX0 - 0.03, HZ0 - 0.03], [HX1 + 0.03, HZ0 - 0.03], [HX0 - 0.03, HZ1 + 0.02], [HX1 + 0.03, HZ1 + 0.02], [HX0 + 0.3, HZ1 + 0.02], [HX1 - 0.3, HZ1 + 0.02]]) { b.cyl(x, 0, z, 0.028, 1.05, 10, BRASS, F.METAL); b.sphere(x, 1.07, z, 0.045, 0.045, 0.045, 10, 8, BRASS, F.METAL); }
    // the galley, across from the shaft: a counter, a coffee machine, mugs on hooks
    K.onWall(b, hw, -9.8, -PI / 2, () => { FN.rbox(b, -1.4, 0, 0.0, 1.4, 0.9, 0.6, 0.03, TEAL); FN.rbox(b, -1.45, 0.9, 0, 1.45, 0.95, 0.65, 0.015, 0xf4f0e8, F.STONE); FN.rbox(b, -1.1, 0.95, 0.12, -0.6, 1.4, 0.5, 0.04, 0xc3c8ce, F.METAL); b.boxMM(-0.98, 1.2, 0.5, -0.72, 1.3, 0.51, 0xff7a3a, F.EMIT); b.boxMM(-0.2, 1.6, 0.05, 1.3, 1.63, 0.1, BRASS, F.METAL); for (let k = 0; k < 6; k++) b.cyl(-0.1 + k * 0.25, 1.46, 0.12, 0.05, 0.1, 12, [0xf4f1ea, 0xe0556a, 0x2f8fb0][k % 3]); }); col(hw - 0.65, -11.25, hw, -8.35, 0.95);
    bulkhead(b, -8, hw, H, ['PLANNING', 'CREW'], false); bulkhead(b, 6, hw, H, ['BRIDGE', 'PLANNING'], false);
    // ---- the planning room: the holo table, the wall of screens, Pixel's corner, a long sofa
    FN.rbox(b, -1.7, 0.1, -2.1, 1.7, 0.86, 0.1, 0.1, WAL, F.WOOD); b.boxMM(-1.6, 0, -2.0, 1.6, 0.1, 0.0, 0x1c1f24); b.boxMM(-1.62, 0.2, -2.11, 1.62, 0.23, 0.11, CYAN, F.EMIT); FN.rbox(b, -1.8, 0.86, -2.2, 1.8, 0.955, 0.2, 0.04, BRASS, F.METAL); b.boxMM(-1.66, 0.955, -2.06, 1.66, 0.962, 0.06, 0x0d3a44, F.EMIT); for (let k = 0; k <= 8; k++) b.boxMM(-1.6 + k * 0.4 - 0.008, 0.962, -2.0, -1.6 + k * 0.4 + 0.008, 0.966, 0.0, 0x1f9ab0, F.EMIT); for (let k = 0; k <= 5; k++) b.boxMM(-1.6, 0.962, -2.0 + k * 0.4 - 0.008, 1.6, 0.966, -2.0 + k * 0.4 + 0.008, 0x1f9ab0, F.EMIT);
    K.onWall(b, -hw + 0.05, -1.5, PI / 2, () => { FN.rbox(b, -3.2, 0.72, 0, 3.2, 1.86, 0.1, 0.04, 0x1a1e24, F.METAL); for (let k = 0; k < 4; k++) K.monitor(b, -2.35 + k * 1.57, 1.28, 0.1, 1.45, 0.85, k + 2); b.boxMM(-1.6, 2.0, 0.1, 1.6, 2.4, 0.16, 0x1a1e24); K.word(b, 'TORES TOWER', 0, 2.1, 0.165, 2.8, 0.22, 0xff5a70, true, 2); });
    K.onWall(b, hw, -4.4, -PI / 2, () => { FN.sofa(b, 0, 0, 0.5, 0, { w: 4.4, d: 0.85, col: TEAL, pillow: 0xe0a04a }); for (const x of [-1.4, 0, 1.4]) porthole(b, x, 1.5, 0.28, x + 3); }); col(hw - 0.95, -6.6, hw, -2.2, 0.5);
    K.onWall(b, hw, 2.6, -PI / 2, () => { FN.rbox(b, -1.42, 0.7, 0, 1.42, 0.76, 0.92, 0.02, TEAK, F.WOOD); for (const s of [-1, 1]) FN.rbox(b, s * 1.2 - 0.18, 0, 0.05, s * 1.2 + 0.18, 0.7, 0.8, 0.02, 0x2a3038); for (let k = 0; k < 3; k++) K.monitor(b, -0.86 + k * 0.86, 1.18, 0.22, 0.78, 0.48, k * 2 + 1); b.boxMM(-0.35, 0.76, 0.5, 0.25, 0.785, 0.7, 0x17181d); for (let k = 0; k < 3; k++) b.cyl(0.75 + (k % 2) * 0.16, 0.76, 0.55 + k * 0.1, 0.035, 0.13, 12, [0x3dff8b, 0xff5fa2, 0x3dff8b][k], F.METAL); b.boxMM(-1.3, 1.55, 0.12, 1.3, 1.57, 0.14, 0x3dff8b, F.EMIT); });
    for (const x of [-hw + 0.5]) { K.rack(b, x, 3.4, PI / 2, 2, 0x3dff8b); K.rack(b, x, 4.3, PI / 2, 5, CYAN); col(-hw, 2.9, -hw + 0.95, 4.8, 2.1); }
    // ---- the bridge: the wrap-round helm under the big window, two chairs, the periscope, sonar and charts
    K.onWall(b, 0, 14.75, PI, () => { FN.rbox(b, -1.7, 0, -0.5, 1.7, 0.72, 0.45, 0.06, WAL, F.WOOD); b.hexa([[-1.75, 0.72, -0.55], [1.75, 0.72, -0.55], [1.75, 0.72, 0.58], [-1.75, 0.72, 0.58]].concat([[-1.75, 1.08, -0.55], [1.75, 1.08, -0.55], [1.75, 0.9, 0.58], [-1.75, 0.9, 0.58]]).map(([x, y, z]) => [x, y, -z]).reduce((o, v, i) => { o[[3, 2, 1, 0, 7, 6, 5, 4][i]] = v; return o; }, []), 0x24303a); });
    for (let k = 0; k < 5; k++) { b.boxMM(-1.55 + k * 0.63, 1.0, 14.62, -1.0 + k * 0.63, 1.05, 15.1, 0x0d3a44, F.EMIT); b.boxMM(-1.5 + k * 0.63, 1.05, 14.7 + (k % 3) * 0.08, -1.2 + (k % 2) * 0.12 + k * 0.63, 1.053, 14.76 + (k % 3) * 0.08, [0x3dff8b, 0xffc21f, 0xff6a70, CYAN, 0x3dff8b][k], F.EMIT); } for (let k = 0; k < 14; k++) b.cyl(-1.5 + k * 0.23, 0.93, 14.32, 0.03, 0.04, 10, [0xff6a5a, 0x3dff8b, 0xffc21f, 0xe9e9ec][k % 4], k % 3 ? 255 : F.EMIT);
    b.cyl(0, 0.95, 14.05, 0.05, 0.34, 12, BRASS, F.METAL); for (let k = 0; k < 28; k++) { const a = k / 28 * PI * 2; b.push(new THREE.Matrix4().makeTranslation(Math.cos(a) * 0.34, 1.25 + Math.sin(a) * 0.34, 13.92).multiply(new THREE.Matrix4().makeRotationZ(a))); b.cyl(0, -0.04, 0, 0.022, 0.08, 7, WAL, F.WOOD); b.pop(); } for (let k = 0; k < 8; k++) { b.push(new THREE.Matrix4().makeTranslation(0, 1.25, 13.92).multiply(new THREE.Matrix4().makeRotationZ(k * PI / 4))); b.cyl(0, 0.05, 0, 0.014, 0.4, 8, BRASS, F.METAL); b.sphere(0, 0.46, 0, 0.026, 0.04, 0.026, 8, 6, WAL, F.WOOD); b.pop(); } b.cyl(0, 1.25, 13.88, 0.07, 0.08, 18, BRASS, F.METAL, 'z');
    for (const s of [-1, 1]) FN.at(b, s * 1.2, 0, 12.5, 0, () => { b.cyl(0, 0, 0, 0.24, 0.04, 24, 0xc3c8ce, F.METAL); b.cyl(0, 0.04, 0, 0.06, 0.42, 14, 0xc3c8ce, F.METAL); FN.rbox(b, -0.28, 0.44, -0.24, 0.28, 0.58, 0.28, 0.05, TEAL, F.CLOTH); FN.rbox(b, -0.28, 0.56, -0.34, 0.28, 1.35, -0.2, 0.06, TEAL, F.CLOTH); for (const q of [-1, 1]) FN.rbox(b, q * 0.32 - 0.04, 0.72, -0.24, q * 0.32 + 0.04, 0.78, 0.2, 0.02, WAL, F.WOOD); });
    b.cyl(0, 0, 9.6, 0.17, H, 26, 0xd9dde2, F.METAL); b.cyl(0, 0, 9.6, 0.42, 0.05, 30, BRASS, F.METAL); b.cyl(0, H - 0.12, 9.6, 0.4, 0.12, 30, BRASS, F.METAL); FN.rbox(b, -0.24, 1.38, 9.28, 0.24, 1.82, 9.86, 0.06, BRASS, F.METAL); for (const s of [-1, 1]) { b.cyl(s * 0.09, 1.62, 9.18, 0.055, 0.12, 14, 0x17181c, F.RUBBER, 'z'); b.cyl(s > 0 ? 0.24 : -0.52, 1.48, 9.55, 0.028, 0.28, 10, 0x17181c, F.RUBBER, 'x'); }
    K.onWall(b, -hw, 10.5, PI / 2, () => { FN.rbox(b, -1.5, 0, 0, 1.5, 0.95, 0.88, 0.05, WAL, F.WOOD); FN.rbox(b, -1.52, 0.95, 0, 1.52, 1.0, 0.9, 0.02, 0x24303a, F.METAL); b.cyl(-0.4, 1.0, 0.45, 0.4, 0.02, 32, BRASS, F.METAL); b.cyl(-0.4, 1.02, 0.45, 0.36, 0.006, 32, 0x0d4a2a, F.EMIT); for (const r of [0.12, 0.24, 0.35]) for (let k = 0; k < 24; k++) { const a = k / 24 * PI * 2, e = (k + 1) / 24 * PI * 2, p = (q, R) => [-0.4 + Math.cos(q) * R, 1.03, 0.45 + Math.sin(q) * R]; b.quad(p(e, r), p(e, r + 0.008), p(a, r + 0.008), p(a, r), 0x3dff8b, F.EMIT); } b.tri([-0.4, 1.032, 0.45], [-0.12, 1.032, 0.3], [-0.2, 1.032, 0.18], 0x2aa060, F.EMIT); b.tri([-0.4, 1.032, 0.45], [-0.2, 1.032, 0.18], [-0.12, 1.032, 0.3], 0x2aa060, F.EMIT); K.monitor(b, 0.85, 1.42, 0.2, 0.9, 0.55, 3); K.monitor(b, -0.4, 1.55, 0.1, 0.8, 0.42, 6); });
    K.onWall(b, hw, 10.3, -PI / 2, () => { FN.rbox(b, -1.3, 0, 0, 1.3, 0.86, 0.98, 0.04, WAL, F.WOOD); for (let k = 0; k < 4; k++) { b.boxMM(-1.2, 0.14 + k * 0.17, 0.98, 1.2, 0.28 + k * 0.17, 0.995, K.shade(WAL, 1.2), F.WOOD); for (const s of [-1, 1]) b.boxMM(s * 0.6 - 0.09, 0.2 + k * 0.17, 0.995, s * 0.6 + 0.09, 0.22 + k * 0.17, 1.01, BRASS, F.METAL); } FN.rbox(b, -1.34, 0.86, 0, 1.34, 0.9, 1.02, 0.015, TEAK, F.WOOD); K.floor(b, -1.15, 0.12, 0.95, 0.92, 0.905, 0xe6dab4); for (let k = 0; k < 6; k++) b.sphere(-0.9 + k * 0.32, 0.906, 0.4 + ((k * 5) % 4) * 0.1, 0.14, 0.004, 0.09, 12, 4, k % 2 ? 0x9ab07a : 0x7ab0b8); b.cyl(1.12, 0.9, 0.5, 0.09, 0.05, 20, BRASS, F.METAL); FN.at(b, -1.18, 0.9, 0.2, 0, () => { b.cyl(0, 0, 0, 0.07, 0.03, 16, BRASS, F.METAL); b.cyl(0, 0.03, 0, 0.012, 0.36, 8, BRASS, F.METAL); b.taper(0.05, 0.34, 0.06, 0.24, 0.24, 0.12, 0.1, 0.1, 0x1f6a4a); b.boxMM(-0.05, 0.335, -0.04, 0.15, 0.345, 0.16, WARM, F.EMIT, { bottom: true }); }); porthole(b, -0.55, 1.55, 0.28, 1); porthole(b, 0.6, 1.55, 0.28, 4); });
    // the big window's frame: riveted brass round three panes (the glass is its own mesh and shows the water)
    b.boxMM(-hw, 0, hd - 0.2, hw, 0.85, hd, HULLC, F.STUCCO); b.boxMM(-hw, 2.65, hd - 0.2, hw, H, hd, HULLC, F.STUCCO); for (const s of [-1, 1]) b.boxMM(s > 0 ? 3.8 : -hw, 0.85, hd - 0.2, s > 0 ? hw : -3.8, 2.65, hd, HULLC, F.STUCCO); K.onWall(b, 0, hd - 0.2, PI, () => { for (const [x0, y0, x1, y1] of [[-3.95, 0.72, 3.95, 0.88], [-3.95, 2.62, 3.95, 2.78], [-3.95, 0.72, -3.76, 2.78], [3.76, 0.72, 3.95, 2.78], [-1.34, 0.85, -1.2, 2.65], [1.2, 0.85, 1.34, 2.65]]) FN.rbox(b, x0, y0, -0.02, x1, y1, 0.08, 0.03, BRASS, F.METAL); for (let k = 0; k < 24; k++) for (const y of [0.8, 2.7]) b.cyl(-3.8 + k * 0.33, y, 0.08, 0.025, 0.02, 8, 0xe9d08a, F.METAL, 'z'); b.boxMM(-hw, 0, 0, hw, 0.68, 0.03, TEAK, F.WOOD); });
  });
}
const HAZY = 0xf2b51d;
function buildDeck2(lv) {
  const L = lv.L, hw = L.W / 2, hd = L.D / 2, P = lv.pts, H = L.H, MP = [-3.5, -7, 3.5, 3], LP = [-7.6, 5, 7.6, 14.6];
  const col = (x0, z0, x1, z1, h) => G.city.collider(L.ox + x0, L.oz + z0, L.ox + x1, L.oz + z1, h, 'wall', -1);
  // the floor round the moon pool and the helicopter lift, the ceiling with the roof doors' opening, the hull
  const plates = [[-hw, -hd, hw, MP[1]], [-hw, MP[1], MP[0], MP[3]], [MP[2], MP[1], hw, MP[3]], [-hw, MP[3], hw, LP[1]], [-hw, LP[1], LP[0], hd], [LP[2], LP[1], hw, hd], [LP[0], LP[3], LP[2], hd]]; for (const r of plates) box(lv, ...r, -0.1, 0.01, L.floor);
  for (const [x0, z0, x1, z1] of [[-hw, -hd, hw, LP[1]], [-hw, LP[3], hw, hd], [-hw, LP[1], LP[0], LP[3]], [LP[2], LP[1], hw, LP[3]]]) box(lv, x0, z0, x1, z1, H, H + 0.3, 0x8a969c, 255, { top: false, bottom: true });
  wall(lv, -hw - 0.4, -hd - 0.4, hw + 0.4, -hd); wall(lv, -hw - 0.4, hd, hw + 0.4, hd + 0.4); wall(lv, -hw - 0.4, -hd, -hw, hd); wall(lv, hw, -hd, hw + 0.4, hd);
  for (const c of [[MP[0] - 0.35, MP[1] - 0.38, MP[2] + 0.35, MP[1] - 0.22, 1.1], [MP[0] - 0.35, MP[3] + 0.22, MP[2] + 0.35, MP[3] + 0.38, 1.1], [MP[0] - 0.38, MP[1] - 0.35, MP[0] - 0.22, MP[3] + 0.35, 1.1], [MP[2] + 0.22, MP[1] - 0.35, MP[2] + 0.38, MP[3] + 0.35, 1.1], [hw - 0.8, -3.0, hw, -1.0, 1.1], [-hw, -5.8, -hw + 0.85, 0.6, 2.6], [hw - 1.7, -14.5, hw, -11.7, 1.3]]) col(...c);
  P.pool = { x: L.ox, z: L.oz + (MP[1] + MP[3]) / 2, w: MP[2] - MP[0], d: MP[3] - MP[1] }; P.lift = { x: L.ox, z: L.oz + (LP[1] + LP[3]) / 2, w: LP[2] - LP[0], d: LP[3] - LP[1] };
  P.beacons = [[-hw + 0.25, 3.0, 4.8], [hw - 0.25, 3.0, 4.8], [-hw + 0.25, 3.0, 14.6], [hw - 0.25, 3.0, 14.6]].map(([x, y, z]) => ({ x: L.ox + x, y, z: L.oz + z }));
  P.term = { x: L.ox + hw - 1.4, z: L.oz - 2.0 }; P.up = { x: L.ox - hw + 1.3, z: L.oz - 12.6 }; P.upLadder = { x: L.ox - hw + 0.6, z: L.oz - 12.6 };
  ladder(lv.b, L.ox - hw + 0.22, L.oz - 12.6, Math.PI / 2, 0, H + 0.2);
  for (const [x, z] of [[-4.5, -11], [4.5, -11], [-5.5, -2], [5.5, -2], [0, 4], [-5, 9.8], [5, 9.8]]) lv.lights.push(L.ox + x, 5.4, L.oz + z);
  K.inLevel(lv, (b) => {
    // non-slip deck in big plates with a lit edge, teak duckboards by the pool
    for (const [x0, z0, x1, z1] of plates) for (let x = x0; x < x1 - 0.05; x += 2) for (let z = z0; z < z1 - 0.05; z += 2) { const a = Math.min(x1, x + 2), e = Math.min(z1, z + 2); K.floor(b, x + 0.02, z + 0.02, a - 0.02, e - 0.02, 0.014, K.shade(0x5a656e, 0.94 + (((x * 3 + z * 5) | 0) & 3) * 0.035)); } for (const [x0, z0, x1, z1] of [[MP[0] - 1.6, MP[1] - 1.6, MP[2] + 1.6, MP[1] - 0.4], [MP[0] - 1.6, MP[1] - 0.4, MP[0] - 0.4, MP[3] + 0.4], [MP[2] + 0.4, MP[1] - 0.4, MP[2] + 1.6, MP[3] + 0.4], [MP[0] - 1.6, MP[3] + 0.4, MP[2] + 1.6, MP[3] + 1.6]]) { const ax = x1 - x0 > z1 - z0; for (let q = ax ? x0 : z0, k = 0; q < (ax ? x1 : z1) - 0.05; q += 0.2, k++) if (ax) b.boxMM(q + 0.015, 0, z0, q + 0.185, 0.03, z1, K.shade(TEAK, 0.88 + (k % 4) * 0.06), F.WOOD); else b.boxMM(x0, 0, q + 0.015, x1, 0.03, q + 0.185, K.shade(TEAK, 0.88 + (k % 4) * 0.06), F.WOOD); }
    // the pressure hull: deep steel frames with light in them, portholes, teal below a brass rail
    for (const s of [-1, 1]) K.onWall(b, s * hw, 0, -s * PI / 2, () => { b.boxMM(-hd, 0, 0, hd, 1.15, 0.05, TEAL); b.boxMM(-hd, 1.15, 0, hd, 1.21, 0.1, BRASS, F.METAL); for (let z = -hd + 1.5; z < hd; z += 3) { FN.rbox(b, z - 0.17, 0, 0, z + 0.17, H - 0.6, 0.24, 0.05, 0xd4dade); b.boxMM(z - 0.03, 1.4, 0.24, z + 0.03, H - 1.2, 0.25, WARM, F.EMIT); b.push(new THREE.Matrix4().makeTranslation(z, H - 0.65, 0.1).multiply(new THREE.Matrix4().makeRotationX(0.8))); FN.rbox(b, -0.17, 0, -0.1, 0.17, 1.1, 0.12, 0.04, 0xd4dade); b.pop(); } }); for (const s of [-1, 1]) K.onWall(b, s * hw, 0, -s * PI / 2, () => { for (const z of [-12, -9, 0, 3, 6, 9]) if (!(s < 0 && z === 12)) porthole(b, z * s * -1, 3.3, 0.5, z + 20); });
    for (let z = -hd + 1.5; z < LP[1]; z += 3) { FN.rbox(b, -hw, H - 0.5, z - 0.17, hw, H, z + 0.17, 0.05, 0xd4dade); } for (const x of [-5.6, 5.6]) { b.cyl(x, H - 0.75, -hd, 0.16, LP[1] + hd, 18, 0xb8703a, F.METAL, 'z'); b.cyl(x + 0.36, H - 0.7, -hd, 0.08, LP[1] + hd, 14, BRASS, F.METAL, 'z'); } for (const [x, z] of [[-4.5, -11], [4.5, -11], [-5.5, -2], [5.5, -2], [0, 4.2]]) { b.cyl(x, H - 1.4, z, 0.03, 1.0, 8, 0x3a4248, F.METAL); b.cyl(x, H - 1.72, z, 0.46, 0.34, 26, 0x3a4248, F.METAL, 'y', 0.14); b.cyl(x, H - 1.73, z, 0.38, 0.02, 24, 0xfff0d2, F.EMIT); }
    // the moon pool: tiled sides, light under the water, a brass and glass balustrade
    for (const [x0, z0, x1, z1] of [[MP[0], MP[1], MP[0] + 0.1, MP[3]], [MP[2] - 0.1, MP[1], MP[2], MP[3]], [MP[0], MP[1], MP[2], MP[1] + 0.1], [MP[0], MP[3] - 0.1, MP[2], MP[3]]]) b.boxMM(x0, -3, z0, x1, 0.02, z1, 0x3a7a86); b.boxMM(MP[0], -3, MP[1], MP[2], -2.95, MP[3], 0x0f5a68, F.EMIT); for (const y of [-0.35, -1.5]) for (const s of [0, 1]) { b.boxMM(s ? MP[2] - 0.14 : MP[0] + 0.1, y, MP[1] + 0.3, s ? MP[2] - 0.1 : MP[0] + 0.14, y + 0.07, MP[3] - 0.3, 0x8ff8ff, F.EMIT); b.boxMM(MP[0] + 0.3, y, s ? MP[3] - 0.14 : MP[1] + 0.1, MP[2] - 0.3, y + 0.07, s ? MP[3] - 0.1 : MP[1] + 0.14, 0x8ff8ff, F.EMIT); }
    const fence = (x0, z0, x1, z1) => { const ax = x0 === x1 ? 'z' : 'x', len = Math.abs(ax === 'x' ? x1 - x0 : z1 - z0), n = Math.round(len / 1.7); b.cyl(x0, 1.06, z0, 0.035, len, 12, BRASS, F.METAL, ax); b.cyl(x0, 0.14, z0, 0.02, len, 8, BRASS, F.METAL, ax); for (let k = 0; k <= n; k++) { const x = ax === 'x' ? x0 + len * k / n : x0, z = ax === 'z' ? z0 + len * k / n : z0; b.cyl(x, 0, z, 0.032, 1.06, 10, BRASS, F.METAL); if (k < n) K.glass(b, ax === 'x' ? x + 0.08 : x - 0.01, 0.2, ax === 'z' ? z + 0.08 : z - 0.01, ax === 'x' ? x + len / n - 0.08 : x + 0.01, 0.98, ax === 'z' ? z + len / n - 0.08 : z + 0.01); } }; fence(MP[0] - 0.3, MP[1] - 0.3, MP[2] + 0.3, MP[1] - 0.3); fence(MP[0] - 0.3, MP[3] + 0.3, MP[2] + 0.3, MP[3] + 0.3); fence(MP[0] - 0.3, MP[1] - 0.3, MP[0] - 0.3, MP[3] + 0.3); fence(MP[2] + 0.3, MP[1] - 0.3, MP[2] + 0.3, MP[3] + 0.3);
    // the travelling crane over it with a little two-seat submersible on the hook
    for (const s of [-1, 1]) { FN.rbox(b, s * 4.7 - 0.2, 0, MP[1] - 0.6, s * 4.7 + 0.2, H - 1.0, MP[1] - 0.2, 0.05, HAZY); b.cyl(s * 4.7, 0, MP[1] - 0.4, 0.4, 0.08, 20, 0x3a4248, F.METAL); col(s * 4.7 - 0.22, MP[1] - 0.62, s * 4.7 + 0.22, MP[1] - 0.18, H); } FN.rbox(b, -5, H - 1.1, MP[1] - 0.65, 5, H - 0.6, MP[1] - 0.15, 0.06, HAZY); K.onWall(b, 0, MP[1] - 0.14, 0, () => { K.word(b, 'MORAY 5T', 0, H - 0.98, 0, 2.2, 0.26, 0x24282e, false); }); FN.rbox(b, 2.4, H - 1.5, MP[1] - 0.7, 3.4, H - 1.05, MP[1] - 0.1, 0.05, 0x3a4248, F.METAL); b.cyl(2.9, 3.6, MP[1] - 0.4, 0.02, H - 5.1, 6, 0x24282e, F.METAL);
    FN.at(b, 2.9, 3.0, MP[1] - 0.4, 0.5, () => { b.sphere(0, 0, 0.1, 0.62, 0.55, 0.7, 26, 16, 0x9fe0ea, F.GLASS); b.sphere(0, 0, -0.35, 0.66, 0.58, 0.85, 26, 16, HAZY); for (const s of [-1, 1]) { b.cyl(s * 0.62, -0.42, -0.95, 0.15, 1.5, 16, 0x3a4248, F.METAL, 'z'); b.cyl(s * 0.4, 0.42, 0.42, 0.08, 0.1, 14, 0xfff6e0, F.EMIT, 'z'); b.cyl(s * 0.75, 0.1, -0.95, 0.2, 0.16, 18, 0x24282e, F.METAL, 'z'); } b.cyl(0, 0.5, -0.3, 0.22, 0.12, 18, 0x3a4248, F.METAL); });
    // the lift shaft: lit steel, hazard edge
    for (const [x0, z0, x1, z1] of [[LP[0], LP[1], LP[0] + 0.1, LP[3]], [LP[2] - 0.1, LP[1], LP[2], LP[3]], [LP[0], LP[1], LP[2], LP[1] + 0.1], [LP[0], LP[3] - 0.1, LP[2], LP[3]]]) b.boxMM(x0, -6.2, z0, x1, 0.012, z1, 0x55606a); b.boxMM(LP[0], -6.2, LP[1], LP[2], -6.15, LP[3], 0x24282e); for (const y of [-1.4, -3.4, -5.4]) for (const s of [0, 1]) { b.boxMM(s ? LP[2] - 0.14 : LP[0] + 0.1, y, LP[1] + 0.6, s ? LP[2] - 0.1 : LP[0] + 0.14, y + 0.1, LP[3] - 0.6, 0xfff0d2, F.EMIT); b.boxMM(LP[0] + 0.6, y, s ? LP[3] - 0.14 : LP[1] + 0.1, LP[2] - 0.6, y + 0.1, s ? LP[3] - 0.1 : LP[1] + 0.14, 0xfff0d2, F.EMIT); } K.hazard(b, LP[0] - 0.1, LP[1] - 0.6, LP[2] + 0.1, LP[1] - 0.06, 0.02); K.hazard(b, LP[0] - 0.1, LP[3] + 0.04, LP[2] + 0.1, LP[3] + 0.36, 0.02);
    // the lift terminal, the dive lockers with suits on stands, tanks in a rack, crates, a workbench
    K.onWall(b, hw, -2, -PI / 2, () => { b.hexa([[-1, 0, 0], [1, 0, 0], [1, 0, 0.8], [-1, 0, 0.8], [-1, 1.25, 0], [1, 1.25, 0], [1, 0.95, 0.8], [-1, 0.95, 0.8]], 0x3a4650); for (let k = 0; k < 6; k++) b.cyl(-0.75 + k * 0.3, 1.02, 0.62, 0.05, 0.05, 14, [0x3dff8b, 0xff6a5a, 0xffc21f][k % 3], F.EMIT); K.monitor(b, 0, 1.85, 0.12, 1.7, 0.85, 4); K.plate(b, 'HELI LIFT', 2.5, 2.0, 0.44, 0x24282e, HAZY, false); });
    for (let k = 0; k < 4; k++) FN.at(b, -hw + 0.45, 0, -5.2 + k * 1.6, PI / 2, () => { FN.rbox(b, -0.6, 0, -0.42, 0.6, 2.55, -0.3, 0.03, TEAK, F.WOOD); b.boxMM(-0.5, 2.4, -0.3, 0.5, 2.43, -0.1, WARM, F.EMIT, { bottom: true }); const C = k % 2 ? 0xe0752a : 0x24303a; b.cyl(0, 0, 0, 0.3, 0.06, 20, 0x8a9096, F.METAL); FN.rbox(b, -0.27, 0.9, -0.15, 0.27, 1.55, 0.15, 0.09, C, F.CLOTH); for (const s of [-1, 1]) { FN.rbox(b, s * 0.14 - 0.11, 0.08, -0.12, s * 0.14 + 0.11, 0.95, 0.12, 0.06, C, F.CLOTH); FN.rbox(b, s * 0.36 - 0.08, 0.95, -0.1, s * 0.36 + 0.08, 1.5, 0.1, 0.05, C, F.CLOTH); } b.sphere(0, 1.8, 0, 0.23, 0.25, 0.23, 24, 16, 0xe9e2d0); b.sphere(0, 1.8, 0.09, 0.17, 0.15, 0.16, 20, 12, 0x1f5a6a, F.GLASS); for (const s of [-1, 1]) b.cyl(s * 0.12, 0.95, -0.24, 0.09, 0.6, 14, HAZY, F.METAL); }); K.onWall(b, -hw, -2.6, PI / 2, () => K.plate(b, 'DIVE GEAR', 2.75, 2.4, 0.42, 0xffe2a8, 0x24303a));
    for (const [x, z, s, c] of [[hw - 1.0, -13.8, 1.2, 0x7a6a4a], [hw - 1.0, -12.4, 1.0, 0x5a6a3a]]) K.crate(b, x, 0, z, 0, s, s, s, c); K.crate(b, hw - 1.05, 1.2, -13.8, 0.3, 0.9, 0.6, 0.7, 0x5a6a3a); K.onWall(b, 3.2, -hd, 0, () => { FN.rbox(b, -1.6, 0.85, 0, 1.6, 0.93, 0.75, 0.02, TEAK, F.WOOD); for (const s of [-1, 1]) FN.rbox(b, s * 1.3 - 0.25, 0, 0.05, s * 1.3 + 0.25, 0.85, 0.7, 0.02, 0xb03a2a, F.METAL); b.boxMM(-1.6, 1.15, 0, 1.6, 2.2, 0.03, 0x8a9096, F.METAL); for (let k = 0; k < 11; k++) { b.boxMM(-1.4 + k * 0.28, 1.35, 0.03, -1.36 + k * 0.28, 1.6 + (k % 4) * 0.12, 0.06, k % 3 ? 0xc3c8ce : 0xd23a2a, F.METAL); b.cyl(-1.38 + k * 0.28, 1.6 + (k % 4) * 0.12, 0.03, 0.045, 0.03, 10, 0xc3c8ce, F.METAL, 'z'); } }); col(1.5, -hd, 4.9, -hd + 0.8, 0.95);
    K.onWall(b, 0, hd, PI, () => { b.boxMM(-hw, 0, 0, hw, 1.15, 0.05, TEAL); b.boxMM(-hw, 1.15, 0, hw, 1.21, 0.1, BRASS, F.METAL); for (const x of [-7, -3.5, 3.5, 7]) { FN.rbox(b, x - 0.17, 0, 0, x + 0.17, H - 0.3, 0.24, 0.05, 0xd4dade); b.boxMM(x - 0.03, 1.4, 0.24, x + 0.03, H - 1, 0.25, WARM, F.EMIT); } for (const x of [-5.2, 5.2]) porthole(b, x, 3.4, 0.7, x + 30); K.word(b, 'HALCYON', 0, 4.4, 0.03, 5.2, 0.8, 0x2f6a74, false, 2); K.word(b, 'LANDING LIFT', 0, 3.7, 0.03, 3.4, 0.32, 0x5a656e, false); });
    // the ladder's hatch and the bay's name
    b.cyl(-hw + 0.75, H - 0.32, -12.6, 0.85, 0.32, 32, BRASS, F.METAL); b.cyl(-hw + 0.75, H - 0.33, -12.6, 0.66, 0.02, 30, 0x0c1216); K.border(b, -hw + 0.1, -13.5, -hw + 1.7, -11.7, 0.08, HAZY, F.EMIT, 0.02); K.onWall(b, 0, -hd, 0, () => { FN.rbox(b, -3.4, 4.5, 0, 3.4, 5.9, 0.12, 0.05, 0x24303a, F.METAL); K.word(b, 'MOON BAY', 0, 4.85, 0.13, 6.0, 0.72, 0x8ff8ff, true, 2); for (const x of [-5.4, -0.6]) porthole(b, x, 2.2, 0.5, x + 9); K.extinguisher(b, 6.6); });
  });
}
function buildLevel(L, builder) {
  const lv = { L, id: L.id, name: L.label, b: K.begin(new GeoBuilder()), pts: {}, lights: [], camMax: L.camMax, mood: L.mood, anchor: [PORT.board[0], PORT.board[1]] };
  builder(lv);
  lv.mesh = K.finish(G.R.scene, lv.b); lv.b = null;
  return lv;
}

// ================================================================ the Moray
const CHAT = ["She's fine. She's always fine.", 'Pixel keeps unplugging the sonar to charge his phone.', 'Quiet. I like quiet.', 'Forty metres of water under her and not a scratch.', 'The crew wants to know if we can anchor somewhere with a view. I told them the view is water.'];
export class Moray {
  constructor(scene) {
    this.scene = scene;
    this.d1 = null; this.d2 = null; this.npcs = []; this.heliV = null; this.boatV = null; this.t = 0; this.parts = [];
    this.roof = 0; this.roofWant = 0; this.depth = 0; this.pendingTrip = null; this.lastLink = null;
    this.lid = G.port ? addHatch(G.port.sub) : null;
  }
  owned() { return !!G.save.data.port; }
  heliOwned() { return !!(G.save.data.moray && G.save.data.moray.heli); }
  boatOwned() { return !!(G.save.data.moray && G.save.data.moray.boat); }
  // the Halcyon is out flying (or parked) somewhere in the world
  heliOut() { return G.vehicles.list.find((v) => v.morayHeli && !v.removed && !v.destroyed) || null; }
  liftBusy() { return this.heliOwned() && !this.heliOut(); }
  boatInBay() { return this.boatOwned() && !(G.port && G.port.boatLive()); }
  hatch() { return G.port.toWorld(0, DECK_Y, HATCH_Z); }
  ensure() {
    if (this.d1) return;
    const sc = this.scene, add = (m) => { m.visible = false; sc.add(m); this.parts.push(m); return m; };
    this.d1 = buildLevel(DECK1, buildDeck1); this.d2 = buildLevel(DECK2, buildDeck2);
    sc.add(this.d1.mesh); sc.add(this.d2.mesh);
    const P1 = this.d1.pts, P2 = this.d2.pts;
    // the viewport onto the water
    this.view = add(new THREE.Mesh(new THREE.PlaneGeometry(P1.view.w, P1.view.h), seaMat()));
    this.view.position.set(P1.view.x, P1.view.y, P1.view.z); this.view.rotation.y = Math.PI;
    this.view.userData.deck = 1;
    // the hologram over the planning table: Tores Tower, the bunker under it, the tunnel out to sea, a little sub
    const holo = new THREE.Group();
    const hm = (hex, a) => { const m = glowMat(hex, { transparent: true, additive: true }); m.uniforms.uAlpha.value = a; return m; };
    this.holoMats = { tower: hm(0xff4060, 0.5), bunker: hm(0x29f0ff, 0.45), tunnel: hm(0x29f0ff, 0.35), vault: hm(0xffd23f, 0.55), sub: hm(0x3dff8b, 0.7) };
    const part = (w, h, d, x, y, z, mat) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); holo.add(m); return m; };
    part(0.34, 0.9, 0.34, 0.3, 0.6, 0, this.holoMats.tower);
    part(0.12, 0.2, 0.12, 0.3, 1.15, 0, this.holoMats.tower);
    part(1.9, 0.012, 1.1, 0, 0.14, 0, this.holoMats.tunnel);
    part(0.5, 0.08, 0.16, 0.3, 0.02, -0.05, this.holoMats.bunker);
    part(0.12, 0.08, 0.6, 0.12, 0.02, 0.2, this.holoMats.bunker);
    part(0.22, 0.1, 0.2, 0.3, 0.02, 0.4, this.holoMats.vault);
    part(1.1, 0.06, 0.1, -0.5, -0.02, -0.05, this.holoMats.tunnel);
    this.holoSub = part(0.22, 0.05, 0.06, -0.85, -0.02, -0.05, this.holoMats.sub);
    holo.position.set(P1.table.x, 1.2, P1.table.z); holo.scale.setScalar(1.1);
    this.holo = add(holo); holo.userData.deck = 1;
    // the heli lift platform + the rotating beacons in the moon bay
    const pb = new GeoBuilder(), Lf = P2.lift;
    pb.box(0, -0.4, 0, Lf.w - 0.1, 0.4, Lf.d - 0.1, 0x3a444c); pb.box(0, 0, 0, Lf.w - 0.2, 0.02, Lf.d - 0.2, 0x525d66); K.disc(pb, 0, 0.02, 0, 4.1, HAZY, 255, 48); K.disc(pb, 0, 0.026, 0, 3.8, 0x424c54, 255, 48);
    for (const x of [-1.5, 1.5]) K.floor(pb, x - 0.3, -2.1, x + 0.3, 2.1, 0.04, 0xf4f4f0); K.floor(pb, -1.2, -0.3, 1.2, 0.3, 0.04, 0xf4f4f0); for (const s of [-1, 1]) { K.hazard(pb, -Lf.w / 2 + 0.2, s * (Lf.d / 2 - 0.4) - 0.2, Lf.w / 2 - 0.2, s * (Lf.d / 2 - 0.4) + 0.2, 0.03); for (let k = 0; k < 7; k++) pb.cyl(-Lf.w / 2 + 1 + k * (Lf.w - 2) / 6, 0.02, s * (Lf.d / 2 - 0.85), 0.09, 0.05, 12, k % 2 ? 0x3dff8b : 0xfff4d8, F.EMIT); }
    this.lift = add(new THREE.Mesh(pb.build(), MAT.lite)); this.lift.userData.deck = 2;
    this.lift.position.set(Lf.x, 0, Lf.z);
    // the roof doors over the lift: two leaves that slide apart into the ceiling
    this.roofLeaves = [-1, 1].map((s) => {
      const rb = new GeoBuilder();
      rb.boxMM(s < 0 ? -Lf.w / 2 : 0, -0.12, -Lf.d / 2, s < 0 ? 0 : Lf.w / 2, 0, Lf.d / 2, s < 0 ? 0x3a3f46 : 0x353a40, F.METAL);
      rb.boxMM(s < 0 ? -0.08 : 0, -0.15, -Lf.d / 2, s < 0 ? 0 : 0.08, -0.12, Lf.d / 2, YEL, F.EMIT);
      const m = add(new THREE.Mesh(rb.build(), MAT.lite)); m.position.set(Lf.x, DECK2.H, Lf.z); m.userData.deck = 2; m.userData.s = s;
      return m;
    });
    const bg = new THREE.BoxGeometry(0.2, 0.14, 0.2);
    this.beacons = P2.beacons.map((p) => { const m = add(new THREE.Mesh(bg, glowMat(0xffa01f))); m.position.set(p.x, p.y, p.z); m.userData.deck = 2; m.userData.beacon = true; return m; });
    this.beaconOn = 0;
    // the moon pool surface
    this.pool = add(new THREE.Mesh(new THREE.PlaneGeometry(P2.pool.w, P2.pool.d), waterMat(0x0a5a66)));
    this.pool.rotation.x = -Math.PI / 2; this.pool.position.set(P2.pool.x, -0.7, P2.pool.z); this.pool.userData.deck = 2;
  }
  show(n) {
    this.ensure();
    this.d1.mesh.visible = n === 1; this.d2.mesh.visible = n === 2;
    for (const m of this.parts) m.visible = m.userData.deck === n;
    this.deck = n;
    this.syncNpcs(n);
  }
  hide() {
    if (!this.d1) return;
    this.d1.mesh.visible = this.d2.mesh.visible = false;
    for (const m of this.parts) m.visible = false;
    this.deck = 0;
    this.syncNpcs(0);
  }
  inside() { const P = G.player; return !!(this.d1 && (P.interior === this.d1 || P.interior === this.d2)); }
  // who's aboard: Ruiz at the helm, Pixel at his desk (unless he's out on the raid), a deckhand by the lift; the
  // Halcyon on its lift and the Riptide in the moon pool (when they're home)
  syncNpcs(n) {
    for (const c of this.npcs) G.npc.remove(c);
    this.npcs = []; this.ruiz = this.pixel = null;
    if (this.heliV) { G.vehicles.remove(this.heliV); this.heliV = null; }
    if (this.boatV) { G.vehicles.remove(this.boatV); this.boatV = null; }
    if (!n) return;
    const mk = (model, x, z, yaw, act, look) => {
      const c = new Character(model, x, z, yaw);
      Object.assign(c, { keep: true, noCash: true, invulnerable: true, friendly: true, mission: true });
      if (look) Object.assign(c, look);
      c.pose.activity = act; G.npc.add(c); this.npcs.push(c); return c;
    };
    if (n === 1) {
      const P1 = this.d1.pts;
      G.phone.know('ruiz'); if (!(G.bunker && G.bunker.run)) G.phone.know('pixel'); // you've met the crew
      this.ruiz = mk(RUIZ, P1.ruiz.x, P1.ruiz.z, 0, 'guard', { paint: [0.1, 0.14, 0.22], paint2: [0.12, 0.12, 0.14] }); if (this.ruiz) this.ruiz.voice = 'ruiz';
      const raid = G.bunker && G.bunker.run;
      if (!raid) this.pixel = mk(PIXEL, P1.pixel.x, P1.pixel.z, P1.pixel.yaw, 'type', { paint: [0.2, 0.75, 0.35] }); if (this.pixel) this.pixel.voice = 'pixel';
    } else {
      const P2 = this.d2.pts;
      mk(HAND, P2.term.x - 0.2, P2.term.z + 1.4, -Math.PI / 2 + 0.4, 'lean', { paint: [0.95, 0.55, 0.1] });
      if (this.heliOwned() && !this.heliOut()) this.spawnHeli(0);
      if (this.boatOwned() && !(G.port && G.port.boatLive())) this.spawnBoat();
    }
  }
  spawnHeli(y) {
    const Lf = this.d2.pts.lift;
    const v = G.vehicles.spawn('halcyon', Lf.x, Lf.z, Math.PI / 2, 0x1b2a3a);
    Object.assign(v, { keep: true, static: true, noEnter: true, noSync: true, spool: 0 });
    v.y = y;
    this.heliV = v;
    return v;
  }
  spawnBoat() {
    const Pp = this.d2.pts.pool, m = G.save.data.moray || {};
    const v = G.vehicles.spawn('speedboat', Pp.x, Pp.z + 0.3, 0, m.boatPaint || 0x1d3f8a);
    Object.assign(v, { keep: true, static: true, noEnter: true, noSync: true });
    v.y = -0.75;
    this.boatV = v;
    return v;
  }
  // a world helicopter / boat in her hangar / boat bay (port.js moves it with the platform / the slide)
  worldHeli(port) {
    const p = port.toWorld(0, PLAT_HI + 0.2, HELI_Z);
    const v = G.vehicles.spawn('halcyon', p.x, p.z, port.sub.rotation.y, 0x1b2a3a);
    Object.assign(v, { keep: true, static: true, morayHeli: true, owned: true, spool: 0.35 });
    v.y = p.y; port.platHeli = v;
    return v;
  }
  worldBoat(port) {
    const m = G.save.data.moray || {}, p = port.toWorld(BAY_OUT, 0, BAY_Z);
    const v = G.vehicles.spawn('speedboat', p.x, p.z, port.sub.rotation.y, m.boatPaint || 0x1d3f8a);
    Object.assign(v, { keep: true, static: true, owned: true, morayBoat: true });
    v.y = -1.1; port.bayBoat = v; port.bayK = 0;
    return v;
  }

  // ------------------------------------------------------------ in + out
  // from the pier at Cutler Point (fromDeck: you're already standing on her deck, anywhere she is)
  board(fromDeck) {
    const CS = G.cutscene, P = G.player, pc = P.char, port = G.port, S = port.sub, self = this, Q = PORT;
    if (CS.active || !this.owned() || port.away || !port.surfaced()) return;
    if (!fromDeck && !port.atHome()) return;
    this.ensure();
    if (P.vehicle) P.exitVehicle(false);
    const W = (lx, ly, lz) => { const p = port.toWorld(lx, ly, lz); return [p.x, p.y, p.z]; };
    const H = this.hatch(), hx = H.x, hz = H.z, dy = H.y, yawIn = S.rotation.y;
    port.anim = true; this.atHatch = false;
    CS.play('morayIn', function* () {
      S.position.y = port.subY; S.rotation.z = 0;
      if (!fromDeck) {
        // the gangway, then along the deck to the hatch (the camera tracking alongside)
        CS.cut(Q.board[0] - 7, 3.2, Q.board[1] - 4, Q.board[0] + 2, 1.6, Q.board[1] + 6);
        yield* stroll(CS, pc, Q.board[0], Q.sub.z - 2.6, DECK_Y, 2.4);
        follow(CS, pc, [-2.5, 2.6, -7.5], [3, 1.0, 1.2], () => self.atHatch, 4);
        yield* stroll(CS, pc, Q.sub.x - 2.5, Q.sub.z - 1.5, 1.75, 3.6);
        yield* stroll(CS, pc, hx - 2.6, Q.sub.z - 1.5, 1.75, 3.6);
      } else CS.cut(...W(2.2, DECK_Y + 2.2, HATCH_Z - 6), ...W(0, DECK_Y + 0.6, HATCH_Z));
      const a = W(0, DECK_Y, HATCH_Z - 1.0);
      yield* stroll(CS, pc, a[0], a[2], dy, 2.2);
      self.atHatch = true;
      pc.yaw = yawIn;
      // crouch, spin the wheel, the lid swings up
      CS.cut(...W(2.6, DECK_Y + 1.4, HATCH_Z - 3.4), ...W(0, DECK_Y + 0.3, HATCH_Z));
      pc.pose.reach = 0.01;
      CS.tasks.push((dt) => { pc.pose.reach = Math.min(1, pc.pose.reach + dt * 1.4); if (pc.pose.reach >= 1 || dt > 50) { pc.pose.reach = 0; return true; } return false; });
      yield 0.5;
      yield swingLid(CS, self.lid, true);
      CS.glide(...W(1.6, DECK_Y + 2.6, HATCH_Z - 2.2), ...W(0, DECK_Y - 0.4, HATCH_Z), 1.6);
      // in and down
      yield* stroll(CS, pc, hx, hz, dy, 1.4);
      yield* climb(CS, pc, hx, hz, yawIn, dy, dy - 2.0, 1.4);
      pc.hidden = true;
      // inside: from the bottom of the shaft, looking up as you come down the ladder
      self.show(1);
      P.interior = self.d1;
      const U = self.d1.pts.upLadder, L = DECK1;
      CS.cut(U.x + 1.6, 0.5, U.z + 2.6, U.x, 2.4, U.z);
      pc.hidden = false;
      CS.glide(U.x + 1.9, 1.3, U.z + 3.4, U.x, 1.2, U.z, 0.9);
      yield* climb(CS, pc, U.x, U.z, Math.PI, L.H + 0.3, 0, 2.4);
      bus.emit('sound', 'door');
      self.lid.rotation.x = 0;
      pc.yaw = 0;
      yield* stroll(CS, pc, U.x, U.z + 1.6, 0, 1.4);
      G.ui.bigText('THE MORAY', '#29f0ff', 'Bridge forward · Planning · Moon bay below');
      yield 0.6;
    }, () => {
      port.anim = false; self.atHatch = false; self.lid.rotation.x = 0;
      pc.hidden = false; pc.pose.activity = null; pc.pose.reach = 0;
      self.show(1);
      P.interior = self.d1;
      const U = self.d1.pts.up;
      P.spawnAt(U.x, U.z + 1.4, 0);
    });
  }
  boardFromDeck() { this.board(true); }
  leave() {
    const CS = G.cutscene, P = G.player, pc = P.char, port = G.port, S = port.sub, self = this, Q = PORT;
    if (CS.active) return;
    if (!port.surfaced()) { G.ui.toast('⚓ "We\'re under way, boss. Wait till we surface."', 3000); return; }
    const W = (lx, ly, lz) => { const p = port.toWorld(lx, ly, lz); return [p.x, p.y, p.z]; };
    const U = this.d1.pts.upLadder, H = this.hatch(), hx = H.x, hz = H.z, dy = H.y, home = port.atHome(), yawOut = S.rotation.y + Math.PI;
    port.anim = true;
    CS.play('morayOut', function* () {
      CS.cut(U.x + 1.7, 1.0, U.z + 3.2, U.x, 1.9, U.z);
      yield* stroll(CS, pc, U.x, U.z + 0.1, 0, 1.4);
      CS.glide(U.x + 1.2, 0.4, U.z + 2.2, U.x, 3.4, U.z, 1.0);
      yield* climb(CS, pc, U.x, U.z, Math.PI, 0, DECK1.H + 0.4, 2.0);
      G.ui.black(true); yield 0.35;
      // out on the deck: the lid swings up, you come up through it
      self.hide();
      P.interior = null;
      S.position.y = port.subY;
      CS.cut(...W(-2.4, DECK_Y + 1.3, HATCH_Z + 3.2), ...W(0, DECK_Y + 0.6, HATCH_Z));
      G.ui.black(false);
      pc.hidden = true; pc.x = hx; pc.z = hz; pc.y = dy - 2;
      yield swingLid(CS, self.lid, true);
      pc.hidden = false;
      yield* climb(CS, pc, hx, hz, yawOut, dy - 1.9, dy, 1.3);
      CS.glide(...W(-3.6, DECK_Y + 1.8, HATCH_Z + 4.5), ...W(0, DECK_Y + 0.8, HATCH_Z - 3), 1.1);
      const a = W(0, DECK_Y, HATCH_Z - 1.4);
      yield* stroll(CS, pc, a[0], a[2], dy, 1.6);
      swingLid(CS, self.lid, false, 0.7);
      if (home) {
        CS.cut(Q.board[0] + 4, 2.8, Q.board[1] - 3, Q.board[0] - 1, 1.6, Q.sub.z - 1);
        pc.x = Q.board[0] + 0.2; pc.z = Q.sub.z - 2.4; pc.y = DECK_Y;
        yield* stroll(CS, pc, Q.board[0], Q.board[1], 0.05, 2.4);
      } else yield 0.7;
    }, () => {
      port.anim = false; self.lid.rotation.x = 0;
      self.hide();
      if (P.interior === self.d1 || P.interior === self.d2) P.interior = null;
      pc.hidden = false; pc.pose.activity = null;
      if (home) P.spawnAt(Q.board[0], Q.board[1], Math.PI);
      else {
        port.setCols(true);
        const a = W(0, DECK_Y, HATCH_Z - 1.6);
        P.spawnAt(a[0], a[2], yawOut); pc.y = port.deckY();
        G.ui.toast(`⚓ On deck at ${port.anchor.name}. Dive in, call the boat or the helicopter, or go back down the hatch.`, 4500);
      }
    });
  }
  // up her side from the water (or step across from a boat alongside), onto the deck
  climbAboard(v) {
    const CS = G.cutscene, P = G.player, pc = P.char, port = G.port;
    if (CS.active || !port.surfaced()) return;
    if (v) P.exitVehicle(false);
    const L = port.toLocal(pc.x, pc.z), side = L.x >= 0 ? 1 : -1;
    let lz = clamp(L.z, -22, 19);
    if (lz > -18.2 && lz < -4.3) lz = lz < -11 ? -19.5 : -3.6; // not over the hangar
    if (lz > 0.9 && lz < 9.1) lz = lz < 5 ? 0.3 : 9.8;        // not into the sail
    const e = port.toWorld(side * 2.85, 0, lz), on = port.toWorld(side * 0.8, 0, lz), dy = port.deckY();
    const yaw = Math.atan2(on.x - e.x, on.z - e.z), y0 = v ? -0.4 : -1.3;
    CS.play('morayClimb', function* () {
      const c = port.toWorld(side * 9, 3.2, lz - 7);
      CS.cut(c.x, c.y, c.z, e.x, dy - 0.6, e.z);
      yield* climb(CS, pc, e.x, e.z, yaw, y0, dy, 1.7);
      yield* stroll(CS, pc, on.x, on.z, dy, 1.4);
    }, () => { pc.pose.activity = null; pc.hidden = false; port.setCols(true); P.spawnAt(on.x, on.z, yaw); pc.y = dy; });
  }
  // between the decks: down the shaft into the moon bay, or back up
  downTo2() {
    const CS = G.cutscene, P = G.player, pc = P.char, self = this;
    if (CS.active) return;
    const D = this.d1.pts.downLadder, U2 = this.d2.pts.upLadder;
    CS.play('morayDown', function* () {
      CS.cut(D.x + 1.4, 2.4, D.z + 2.2, D.x, 0, D.z);
      yield* stroll(CS, pc, D.x, D.z + 0.55, 0, 1.4);
      pc.yaw = Math.PI;
      CS.glide(D.x + 0.9, 2.6, D.z + 1.4, D.x, -2.0, D.z, 1.1);
      yield* climb(CS, pc, D.x, D.z, Math.PI, 0, -2.4, 1.5);
      G.ui.black(true); yield 0.25;
      self.show(2);
      P.interior = self.d2;
      // the moon bay from the floor, looking up the long ladder
      CS.cut(U2.x + 3.6, 0.6, U2.z + 3.2, U2.x, 4.6, U2.z);
      G.ui.black(false);
      CS.glide(U2.x + 5.0, 1.8, U2.z + 5.2, U2.x + 1, 1.8, U2.z, 0.7);
      yield* climb(CS, pc, U2.x, U2.z, -Math.PI / 2, DECK2.H - 0.6, 0, 3.0);
      pc.yaw = Math.PI / 2;
      yield* stroll(CS, pc, U2.x + 1.5, U2.z + 0.2, 0, 1.4);
      if (!G.save.data.morayBay) { G.save.data.morayBay = true; G.save.dirty(); G.ui.bigText('THE MOON BAY', '#ffc21f', self.heliOwned() ? 'Your helicopter lives here' : 'A moon pool, a dive locker, an empty helicopter lift'); }
    }, () => {
      pc.hidden = false; pc.pose.activity = null;
      self.show(2); P.interior = self.d2;
      P.spawnAt(U2.x + 1.5, U2.z + 0.2, Math.PI / 2);
    });
  }
  upTo1() {
    const CS = G.cutscene, P = G.player, pc = P.char, self = this;
    if (CS.active) return;
    const U2 = this.d2.pts.upLadder, D = this.d1.pts.downLadder;
    CS.play('morayUp', function* () {
      CS.cut(U2.x + 4, 1.2, U2.z + 3.5, U2.x, 2.5, U2.z);
      yield* stroll(CS, pc, U2.x + 0.3, U2.z, 0, 1.4);
      CS.glide(U2.x + 3.4, 3.6, U2.z + 2.4, U2.x, 6.4, U2.z, 0.8);
      yield* climb(CS, pc, U2.x, U2.z, -Math.PI / 2, 0, DECK2.H - 0.4, 3.0);
      G.ui.black(true); yield 0.25;
      self.show(1);
      P.interior = self.d1;
      CS.cut(D.x + 1.6, 1.9, D.z + 2.8, D.x, 0.2, D.z);
      G.ui.black(false);
      yield* climb(CS, pc, D.x, D.z, Math.PI, -2.2, 0, 1.4);
      pc.yaw = 0;
      yield* stroll(CS, pc, D.x, D.z + 1.4, 0, 1.4);
    }, () => {
      pc.hidden = false; pc.pose.activity = null;
      self.show(1); P.interior = self.d1;
      const d = self.d1.pts.down;
      P.spawnAt(d.x, d.z + 0.9, 0);
    });
  }
  // the periscope: a slow look round from the top of the sail
  periscope() {
    const CS = G.cutscene, S = G.port.sub;
    if (CS.active) return;
    const top = G.port.toWorld(0, 8.4, 5.2), x = top.x, z = top.z, y = top.y;
    document.body.classList.add('scope');
    CS.play('morayScope', function* () {
      let a = Math.PI * 0.5;
      CS.cut(x, y, z, x + Math.sin(a) * 50, y - 1, z + Math.cos(a) * 50);
      CS.say('Captain Ruiz', 'Up periscope. Have a look.');
      yield tween(CS, a, a + Math.PI * 2, 9, (v) => { a = v; CS.cam.tPos.set(x, y, z); CS.cam.tLook.set(x + Math.sin(a) * 50, y - 1.2, z + Math.cos(a) * 50); CS.cam.lerp = 99; });
    }, () => { document.body.classList.remove('scope'); CS.say(null); void S; });
  }
  // she sails with you aboard: the bridge as she dives, a look from outside as she comes up at the anchorage
  travelScene(id) {
    const CS = G.cutscene, self = this, port = G.port, A = ANCHORS.find((a) => a.id === id), P = G.player;
    if (CS.active || !A || !this.d1) return;
    const wasDeck = this.deck, P1 = this.d1.pts, V = P1.view;
    const bridge = () => CS.cut(P1.ruiz.x - 2.2, 1.75, P1.ruiz.z - 3.4, V.x, 1.5, V.z);
    CS.play('morayTrip', function* () {
      if (self.deck !== 1) { self.show(1); P.interior = self.d1; }
      bridge();
      CS.say('Captain Ruiz', pick(['Clear the deck. Dive, dive.', 'Flood the tanks. Take her down to thirty metres.', 'Hatch is shut. Taking her down.']));
      bus.emit('sound', 'elevator');
      yield tween(CS, 0, 1, 3.2, (k) => { self.depth = k; });
      CS.shake(0.025, 1.6);
      CS.glide(P1.ruiz.x + 1.4, 1.6, P1.ruiz.z - 2.0, V.x, 1.4, V.z, 0.5);
      CS.say('Captain Ruiz', `Course set for ${A.name}. Steady as she goes.`);
      yield 2.8;
      G.ui.black(true); yield 0.3;
      port.arrive(id);
      port.anim = true;
      const S = port.sub, c = port.toWorld(-34, 0, 20);
      S.position.y = -8;
      CS.cut(c.x, 5, c.z, S.position.x, 0, S.position.z);
      G.ui.black(false); CS.say(null);
      G.ui.bigText(A.name.toUpperCase(), '#29f0ff', A.where);
      yield tween(CS, -8, port.subY, 4.5, (y) => { S.position.y = y; }, (k) => 1 - Math.pow(1 - k, 3));
      bus.emit('sound', 'splash', S.position.x, S.position.z);
      yield 1.0;
      port.anim = false;
      G.ui.black(true); yield 0.3;
      bridge();
      G.ui.black(false);
      yield tween(CS, 1, 0, 1.6, (k) => { self.depth = k; });
      CS.say('Captain Ruiz', id === 'home' ? 'Home. Back in the pen.' : 'Surfaced. The deck\'s all yours: up the ladder whenever you\'re ready.');
      yield 2.4;
    }, () => {
      CS.say(null); self.depth = 0; port.anim = false; port.arrive(id);
      if (wasDeck && self.deck !== wasDeck) { self.show(wasDeck); P.interior = wasDeck === 1 ? self.d1 : self.d2; }
    });
  }

  // ------------------------------------------------------------ the moon bay helicopter
  openLift() {
    const d = G.save.data;
    if (this.heliOwned()) {
      const out = this.heliOut();
      G.ui.dialog(`<h2>🚁 Heli Lift</h2><p class="muted">${out ? 'The Halcyon is out. Fly her back over the Moray and she lands in the hangar, or leave her: the crew fetches her if you leave her far away.' : 'The Halcyon AH-4 is aboard and fuelled. Fly her out through the roof, or call <b>Captain Ruiz</b> from anywhere: near the Moray you\'ll see her come up out of the hangar.'}</p><div class="row">${out ? '' : '<button class="primary" id="lfly">🚁 Fly her out</button>'}<button data-close>Close</button></div>`, (root) => {
        const b = root.querySelector('#lfly'); if (b) b.addEventListener('click', () => { G.ui.closeDialog(); this.flyOut(); });
      });
      return;
    }
    G.ui.dialog(`<h2>🚁 Moon Bay Helicopter</h2><p class="muted">A Halcyon AH-4, kept on the lift in the Moray's moon bay. Fly her out through the roof doors, land her back in the hangar, or call <b>Captain Ruiz</b> from anywhere and she comes to you (or sends a pilot to fly you around).</p>
      <div class="dealer"><div class="vcard"><div class="vhead"><b>Halcyon AH-4</b><span class="etier">${fmtMoney(HELI_PRICE)}</span></div><div class="stats">🚁 Call it in anywhere (Captain Ruiz)<br>🛩️ Or ride as a passenger: he sends a pilot<br>⚓ Lives in the moon bay, launches through the roof</div></div></div>
      <p class="muted">You have ${fmtMoney(d.money)}.</p><div class="row"><button class="primary" id="hbuy" ${d.money < HELI_PRICE ? 'disabled' : ''}>Buy for ${fmtMoney(HELI_PRICE)}</button><button data-close>Not now</button></div>`, (root) => {
      root.querySelector('#hbuy').addEventListener('click', () => { G.ui.closeDialog(); this.buyHeli(); });
    });
  }
  buyHeli() {
    const d = G.save.data;
    if (this.heliOwned()) return;
    if (d.money < HELI_PRICE) { G.ui.toast(`You need ${fmtMoney(HELI_PRICE)}`); return; }
    G.save.spend(HELI_PRICE);
    if (G.qb) G.qb.log(HELI_PRICE, 'Moray moon bay', 'Halcyon AH-4', 'out');
    d.moray = Object.assign({}, d.moray, { heli: true }); G.save.dirty();
    bus.emit('sound', 'cash');
    this.liftScene();
    setTimeout(() => G.phone.message('ruiz', "Helicopter's aboard. Call me when you want her and she'll come to you. Anywhere. Or I send a pilot and you sit in the back.", null, 'Captain Ruiz'), 9000);
  }
  // the lift sinks into its pit, comes back up with a helicopter on it, the rotors turn over once
  liftScene() {
    const CS = G.cutscene, self = this, Lf = this.d2.pts.lift;
    if (CS.active) { this.syncNpcs(2); return; }
    let v = null;
    CS.play('morayLift', function* () {
      CS.cut(Lf.x - 9, 5.5, Lf.z - 9.5, Lf.x, 0, Lf.z);
      self.beaconOn = 1; bus.emit('sound', 'wanted');
      G.ui.bigText('HELI LIFT', '#ffc21f', 'Stand clear');
      yield 1.2;
      CS.glide(Lf.x - 6, 6.6, Lf.z - 6.5, Lf.x, -3, Lf.z, 0.6);
      yield tween(CS, 0, -6.0, 3.0, (y) => { self.lift.position.y = y; });
      yield 0.8;
      v = self.spawnHeli(-6.0);
      CS.cut(Lf.x - 7.5, 0.4, Lf.z - 7, Lf.x, 0.6, Lf.z);
      bus.emit('sound', 'elevator');
      CS.glide(Lf.x - 9.5, 2.6, Lf.z - 8.5, Lf.x, 1.6, Lf.z, 0.35);
      yield tween(CS, -6.0, 0, 4.6, (y) => { self.lift.position.y = y; v.y = y; }, (k) => 1 - Math.pow(1 - k, 3));
      self.beaconOn = 0;
      CS.shake(0.05, 0.4); bus.emit('sound', 'door');
      // systems check: the rotors turn over and wind back down
      CS.cut(Lf.x + 6.5, 2.2, Lf.z - 6.0, Lf.x, 1.8, Lf.z);
      CS.glide(Lf.x + 7.5, 3.2, Lf.z - 3.5, Lf.x, 1.8, Lf.z, 0.3);
      yield tween(CS, 0, 0.35, 1.6, (s) => { v.spool = s; });
      CS.say('Deckhand', "Halcyon's aboard and fuelled, boss. Take her up through the roof from the terminal, or call the captain and she comes to you.");
      yield tween(CS, 0.35, 0, 2.2, (s) => { v.spool = s; });
      yield 1.4;
    }, () => {
      self.beaconOn = 0; self.lift.position.y = 0; CS.say(null);
      if (self.deck === 2) { if (!self.heliV) self.spawnHeli(0); else { self.heliV.y = 0; self.heliV.spool = 0; } }
    });
  }
  // up through the roof: you climb in, the roof doors slide open, the lift takes you up; outside the hangar doors
  // fold open, the platform brings her up, the rotors wind up and she lifts off with you at the controls
  flyOut() {
    const CS = G.cutscene, P = G.player, pc = P.char, self = this, port = G.port, Lf = this.d2.pts.lift, hv = this.heliV;
    if (CS.active || !hv) return;
    if (!port.surfaced()) { G.ui.toast('⚓ "Not while we\'re under way, boss."', 3000); return; }
    const home = port.atHome();
    const spin = { on: true };
    let v = null;
    port.hold = 45; port.cancelClose();
    CS.play('morayFlyOut', function* () {
      CS.cut(Lf.x - 8.5, 2.6, Lf.z - 8, Lf.x, 1.4, Lf.z);
      yield* stroll(CS, pc, Lf.x + 0.2, Lf.z - 2.4, 0, 2.2);
      bus.emit('sound', 'door'); pc.hidden = true;
      self.beaconOn = 1; bus.emit('sound', 'wanted');
      G.ui.bigText('ROOF DOORS', '#ffc21f', 'Stand clear of the lift');
      CS.glide(Lf.x - 10, 3.2, Lf.z - 9.5, Lf.x, 6.5, Lf.z, 0.45);
      self.roofWant = 1;
      yield () => self.roof > 0.97;
      bus.emit('sound', 'elevator');
      yield tween(CS, 0, 0.35, 1.2, (s) => { hv.spool = s; });
      yield tween(CS, 0, DECK2.H, 3.4, (y) => { self.lift.position.y = y; hv.y = y; });
      G.ui.black(true); yield 0.3;
      // outside
      self.beaconOn = 0; self.hide(); P.interior = null; pc.hidden = false;
      v = self.worldHeli(port);
      P.enterVehicle(v);
      port.doors = 1; port.want.doors = 1; port.plat = 0.3; port.want.plat = 1;
      const c1 = port.toWorld(-17, 6.5, HELI_Z + 13), c2 = port.toWorld(0, PLAT_HI + 1.8, HELI_Z);
      CS.cut(c1.x, c1.y, c1.z, c2.x, c2.y, c2.z);
      G.ui.black(false);
      yield () => port.plat > 0.995;
      bus.emit('sound', 'door', v.x, v.z);
      yield tween(CS, 0.35, 1, 2.2, (s) => { v.spool = s; });
      port.platHeli = null;
      CS.tasks.push((dt) => { v.rotor += dt * 30; return !spin.on; });
      CS.tasks.push(() => { CS.cam.tLook.set(v.x, v.y + 1.2, v.z); CS.cam.lerp = 5; return !spin.on; });
      const y0 = v.y;
      yield tween(CS, 0, 1, 3.0, (k) => { v.y = y0 + (home ? 5 : 15) * k; });
      if (home) { // out from under the pen roof, nose first
        const a = { x: v.x, z: v.z }, o = port.toWorld(0, 0, 80), y1 = v.y;
        CS.glide(o.x + 25, 14, o.z + 25, o.x, 12, o.z, 0.4);
        yield tween(CS, 0, 1, 4.0, (k) => { v.x = a.x + (o.x - a.x) * k; v.z = a.z + (o.z - a.z) * k; v.y = y1 + 9 * k * k; v.pitch = 0.12 * Math.sin(k * Math.PI); });
      }
      yield 0.3;
    }, () => {
      spin.on = false; self.beaconOn = 0; self.roof = 0; self.roofWant = 0; if (self.lift) self.lift.position.y = 0;
      if (self.inside()) { self.hide(); P.interior = null; }
      if (!v) { v = self.worldHeli(port); P.enterVehicle(v); }
      port.platHeli = null;
      v.static = false; v.grounded = false; v.spool = 1; v.vx = v.vz = v.vy = 0; v.pitch = 0;
      if (pc.vehicle !== v) P.enterVehicle(v);
      pc.hidden = false;
      port.closeUp(2.5); port.hold = 15;
      G.ui.toast('🚁 You have the controls. Hold ▲ UP to climb. Fly back over the Moray to land her in the hangar.', 4500);
    });
  }
  // down through the roof: hover over the hangar, the doors open, set her on the platform, down into the hull; then
  // the moon bay lift comes down from the roof with her on it
  landHeli(v) {
    const CS = G.cutscene, P = G.player, pc = P.char, self = this, port = G.port;
    if (CS.active || !port.surfaced() || this.liftBusy()) return;
    this.ensure();
    const old = this.heliOut();
    if (old && old !== v) { if (old.driver) { G.ui.toast('🚁 Somebody\'s flying the Moray\'s own helicopter.', 3000); return; } G.vehicles.remove(old); }
    const d = G.save.data;
    if (!this.heliOwned()) { d.moray = Object.assign({}, d.moray, { heli: true }); G.save.dirty(); }
    const home = port.atHome(), spin = { on: true };
    port.hold = 60; port.cancelClose();
    CS.play('morayFlyIn', function* () {
      v.static = true; v.vx = v.vz = v.vy = 0; v.speed = 0; v.auto = null; v.morayHeli = true;
      CS.tasks.push((dt) => { v.rotor += dt * (v.spool || 0) * 30; return !spin.on; });
      port.want.doors = 1; port.want.plat = 1;
      const pad = port.toWorld(0, PLAT_HI + 0.2, HELI_Z), yawT = port.sub.rotation.y;
      const hov = { x: pad.x, y: pad.y + (home ? 5 : 12), z: pad.z };
      const cam = port.toWorld(-24, 10, HELI_Z + 18);
      CS.cut(cam.x, cam.y, cam.z, v.x, v.y, v.z);
      CS.tasks.push(() => { CS.cam.tLook.set(v.x, v.y + 1, v.z); CS.cam.lerp = 4; return !spin.on; });
      const legs = [];
      if (home && dist(v.x, v.z, port.sub.position.x, port.sub.position.z) > 40) { const o = port.toWorld(0, 0, 80); legs.push({ x: o.x, y: 9, z: o.z, yaw: null }); }
      legs.push(Object.assign({ yaw: yawT }, hov));
      for (const Lg of legs) {
        const a = { x: v.x, y: v.y, z: v.z, yaw: v.yaw }, secs = clamp(Math.hypot(Lg.x - a.x, Lg.z - a.z) / 14, 2.5, 7);
        const yawL = Lg.yaw !== null ? Lg.yaw : Math.atan2(Lg.x - a.x, Lg.z - a.z);
        yield tween(CS, 0, 1, secs, (k) => { v.x = a.x + (Lg.x - a.x) * k; v.y = a.y + (Lg.y - a.y) * k; v.z = a.z + (Lg.z - a.z) * k; v.yaw = a.yaw + angDiff(yawL, a.yaw) * Math.min(1, k * 1.5); v.pitch = 0.1 * Math.sin(k * Math.PI); v.roll = 0; });
      }
      yield () => port.plat > 0.99 && port.doors > 0.98;
      yield tween(CS, hov.y, pad.y, 3.2, (y) => { v.y = y; });
      bus.emit('sound', 'door', v.x, v.z); CS.shake(0.04, 0.3);
      yield tween(CS, v.spool || 1, 0, 2.0, (s) => { v.spool = s; });
      // down into the hull
      port.platHeli = v; port.want.plat = 0;
      yield () => port.plat < 0.01;
      port.want.doors = 0;
      yield 0.6;
      G.ui.black(true); yield 0.35;
      // inside: down the lift from the roof
      spin.on = false; port.platHeli = null;
      P.exitVehicle(false);
      G.vehicles.remove(v);
      self.show(2); P.interior = self.d2;
      const hv = self.heliV, Lf = self.d2.pts.lift;
      self.roof = 1; self.roofWant = 1; self.lift.position.y = DECK2.H; if (hv) hv.y = DECK2.H;
      pc.hidden = true;
      CS.cut(Lf.x - 9.5, 1.6, Lf.z - 9, Lf.x, 5.5, Lf.z);
      G.ui.black(false);
      self.beaconOn = 1;
      CS.glide(Lf.x - 10, 2.2, Lf.z - 9.5, Lf.x, 1.5, Lf.z, 0.4);
      yield tween(CS, DECK2.H, 0, 4.2, (y) => { self.lift.position.y = y; if (hv) hv.y = y; }, (k) => 1 - Math.pow(1 - k, 3));
      self.roofWant = 0; self.beaconOn = 0; CS.shake(0.04, 0.3); bus.emit('sound', 'door');
      pc.hidden = false; pc.x = Lf.x + 0.2; pc.z = Lf.z - 2.4; pc.y = 0; pc.yaw = Math.PI;
      yield* stroll(CS, pc, Lf.x - 0.6, Lf.z - 6.2, 0, 1.6);
      G.ui.bigText('PARKED', '#ffc21f', 'The Halcyon is back in the moon bay');
      yield 0.8;
    }, () => {
      spin.on = false; self.beaconOn = 0;
      if (!v.removed) { if (pc.vehicle === v) P.exitVehicle(false); G.vehicles.remove(v); }
      port.platHeli = null; port.want.plat = 0; port.want.doors = 0;
      if (self.deck !== 2) self.show(2);
      P.interior = self.d2; self.roof = 0; self.roofWant = 0; if (self.lift) self.lift.position.y = 0; if (self.heliV) self.heliV.y = 0;
      const Lf = self.d2.pts.lift;
      pc.hidden = false; pc.pose.activity = null;
      P.spawnAt(Lf.x - 0.6, Lf.z - 6.4, Math.PI);
    });
  }
  callLine() { return this.heliOwned() ? 'Moray. Ruiz.' : "Moray. Ruiz. The moon bay's empty if you ever want a helicopter aboard."; }
  // Send my helicopter: near the Moray you watch it come up out of the hangar; anywhere else it flies in
  callHeli(passenger) {
    if (!this.heliOwned()) return ['Buy one first. The moon bay lift is empty.'];
    if (this.inside()) return ['You\'re standing next to it. Use the lift terminal in the moon bay and take her up yourself.'];
    if (!G.offices) return ['Radio\'s down.'];
    const pc = G.player.char, old = this.heliOut();
    if (old && old.driver === pc) return ['You\'re flying it!'];
    if (old && old.auto) return ['She\'s already on her way. Look up.'];
    if (old && !old.driver) G.vehicles.remove(old);
    else if (old) return ['Somebody else has her up. Not my problem who.'];
    const port = G.port, near = port.near(pc.x, pc.z, 650);
    const opts = { paint: 0x1b2a3a, moray: true, launch: near ? () => port.launchHeli(0x1b2a3a) : null };
    if (passenger) Object.assign(opts, passenger);
    const before = G.offices.drop && G.offices.drop.v;
    const lines = G.offices.requestHeli(true, true, opts) || [];
    const D = G.offices.drop;
    if (D && D.v && D.v !== before) {
      if (passenger) return [near ? 'Roof doors are opening. Watch the Moray: the pilot\'s bringing her straight over to you.' : 'Pilot\'s on his way. Climb in the back when he lands and tell him where to.'];
      return [near ? 'Roof doors are opening. Look out at the Moray: she\'ll come up out of the hangar and straight to you.' : 'She\'s on her way. She\'ll come down right next to you.'];
    }
    return lines;
  }

  // ------------------------------------------------------------ the moon pool boat
  openPool() {
    const d = G.save.data;
    if (this.boatOwned()) {
      const out = G.port.boatLive();
      G.ui.dialog(`<h2>🚤 The Riptide 32</h2><p class="muted">${out ? 'She\'s out on the water somewhere. Call Captain Ruiz and the crew brings her round to the shore nearest you, or drive her back alongside the boat bay door to put her away.' : 'Fuelled, in the moon pool. Take her out through the boat bay door, or call Captain Ruiz from anywhere and a deckhand brings her to the nearest shore.'}</p><div class="row">${out ? '' : '<button class="primary" id="bout">🚤 Take her out</button>'}<button data-close>Close</button></div>`, (root) => {
        const b = root.querySelector('#bout'); if (b) b.addEventListener('click', () => { G.ui.closeDialog(); this.boatOut(); });
      });
      return;
    }
    const cols = VEH.speedboat.cols;
    G.ui.dialog(`<h2>🚤 A boat for the moon pool</h2><p class="muted">The Riptide 32: a deep-V speedboat with twin outboards, kept in the Moray's moon pool. She goes out through the boat bay door in the hull. Call Captain Ruiz and a deckhand brings her to the nearest shore, so you can always get out to the Moray wherever she's anchored.</p>
      <div class="dealer"><div class="vcard"><div class="vhead"><b>Riptide 32</b><span class="etier">${fmtMoney(BOAT_PRICE)}</span></div><div class="stats">🚤 Top speed ~110 km/h, planes at speed<br>⚓ Docks in the Moray's boat bay</div></div></div>
      <p class="muted">Hull colour:</p><div class="row" id="bcols">${cols.map((c, i) => `<button class="sw${i ? '' : ' on'}" data-c="${c}" style="background:#${c.toString(16).padStart(6, '0')};width:34px;height:28px"></button>`).join('')}</div>
      <p class="muted">You have ${fmtMoney(d.money)}.</p><div class="row"><button class="primary" id="bbuy" ${d.money < BOAT_PRICE ? 'disabled' : ''}>Buy for ${fmtMoney(BOAT_PRICE)}</button><button data-close>Not now</button></div>`, (root) => {
      let paint = cols[0];
      root.querySelectorAll('[data-c]').forEach((b) => b.addEventListener('click', () => { paint = +b.dataset.c; root.querySelectorAll('[data-c]').forEach((x) => x.classList.toggle('on', x === b)); }));
      root.querySelector('#bbuy').addEventListener('click', () => { G.ui.closeDialog(); this.buyBoat(paint); });
    });
  }
  buyBoat(paint) {
    const d = G.save.data;
    if (this.boatOwned()) return;
    if (d.money < BOAT_PRICE) { G.ui.toast(`You need ${fmtMoney(BOAT_PRICE)}`); return; }
    G.save.spend(BOAT_PRICE);
    if (G.qb) G.qb.log(BOAT_PRICE, 'Moray moon pool', 'Riptide 32', 'out');
    d.moray = Object.assign({}, d.moray, { boat: true, boatPaint: paint }); G.save.dirty();
    bus.emit('sound', 'cash');
    if (this.deck === 2) this.syncNpcs(2);
    const bv = this.boatV, CS = G.cutscene, Pp = this.d2.pts.pool;
    if (bv && !CS.active) CS.play('morayBoatBuy', function* () {
      CS.cut(Pp.x + 6, 2.8, Pp.z - 7, Pp.x, -0.4, Pp.z);
      G.ui.bigText('RIPTIDE 32', '#29f0ff', 'In the moon pool');
      yield tween(CS, -2.6, -0.75, 2.6, (y) => { bv.y = y; }, (k) => 1 - Math.pow(1 - k, 3));
      CS.say('Deckhand', 'There she is. Take her out through the bay door, or call the captain and I\'ll bring her round to wherever you are.');
      yield 3.4;
    }, () => { if (bv && !bv.removed) bv.y = -0.75; CS.say(null); });
  }
  // into the boat in the moon pool; outside, the bay door drops and she slides out onto the water with you at the wheel
  boatOut() {
    const CS = G.cutscene, P = G.player, pc = P.char, self = this, port = G.port, bv = this.boatV, Pp = this.d2.pts.pool;
    if (CS.active || !bv) return;
    if (!port.surfaced()) { G.ui.toast('⚓ "Not while we\'re under way, boss."', 3000); return; }
    let v = null;
    port.hold = 40;
    CS.play('morayBoatOut', function* () {
      CS.cut(Pp.x + 6, 3.0, Pp.z - 7, Pp.x, 0, Pp.z);
      yield* stroll(CS, pc, Pp.x + 4.1, Pp.z - 1.5, 0, 2.0);
      bus.emit('sound', 'door'); pc.hidden = true;
      CS.say('Deckhand', 'Flooding the bay. Hold on to something.');
      CS.glide(Pp.x + 5, 2.0, Pp.z - 6, Pp.x, -0.4, Pp.z, 0.5);
      yield tween(CS, 0, 1, 1.8, (k) => { bv.y = -0.75 - 0.3 * k; bv.roll = Math.sin(k * 6) * 0.03; });
      G.ui.black(true); yield 0.35;
      self.hide(); P.interior = null; pc.hidden = false; CS.say(null);
      v = self.worldBoat(port); port.bayK = 0;
      P.enterVehicle(v);
      port.want.bay = 1;
      const c = port.toWorld(15, 3.5, BAY_Z - 10), l = port.toWorld(3, -0.6, BAY_Z);
      CS.cut(c.x, c.y, c.z, l.x, l.y, l.z);
      G.ui.black(false);
      yield () => port.bayDoor > 0.98;
      bus.emit('sound', 'splash', v.x, v.z);
      yield tween(CS, 0, 1, 3.0, (k) => { port.bayK = k; });
      port.want.bay = 0;
      yield 0.4;
    }, () => {
      CS.say(null);
      if (self.inside()) { self.hide(); P.interior = null; }
      if (!v) v = self.worldBoat(port);
      port.bayBoat = null; port.want.bay = 0;
      const p = port.toWorld(BAY_OUT, 0, BAY_Z); v.x = p.x; v.z = p.z; v.y = -1.1; v.yaw = port.sub.rotation.y; v.roll = 0;
      v.static = false; v.noEnter = false;
      if (pc.vehicle !== v) P.enterVehicle(v);
      pc.hidden = false;
      G.ui.toast('🚤 The Riptide is yours on the water. Bring her back alongside the boat bay door to put her away.', 4500);
    });
  }
  // alongside the boat bay: the door drops, she slides in sideways; inside she's bobbing in the moon pool
  dockBoat(v) {
    const CS = G.cutscene, P = G.player, pc = P.char, self = this, port = G.port;
    if (CS.active || !port.surfaced()) return;
    this.ensure();
    const old = port.boatLive();
    if (old && old !== v && !old.driver) G.vehicles.remove(old);
    const d = G.save.data;
    if (!this.boatOwned()) { d.moray = Object.assign({}, d.moray, { boat: true, boatPaint: v.paint.getHex() }); G.save.dirty(); }
    port.hold = 40;
    CS.play('morayDock', function* () {
      v.static = true; v.vx = v.vz = 0; v.speed = 0; v.auto = null; v.morayBoat = true;
      port.want.bay = 1;
      const out = port.toWorld(BAY_OUT, 0, BAY_Z), yawT = port.sub.rotation.y, c = port.toWorld(17, 4, BAY_Z - 13);
      CS.cut(c.x, c.y, c.z, v.x, -0.4, v.z);
      const look = { on: true };
      CS.tasks.push(() => { CS.cam.tLook.set(v.x, -0.4, v.z); CS.cam.lerp = 4; return !look.on; });
      const a = { x: v.x, z: v.z, yaw: v.yaw };
      yield tween(CS, 0, 1, clamp(dist(a.x, a.z, out.x, out.z) / 5, 2, 5), (k) => { v.x = a.x + (out.x - a.x) * k; v.z = a.z + (out.z - a.z) * k; v.yaw = a.yaw + angDiff(yawT, a.yaw) * k; v.y = -1.1; v.pitch = 0; v.roll = 0; });
      yield () => port.bayDoor > 0.98;
      port.bayBoat = v; port.bayK = 1;
      yield tween(CS, 1, 0, 3.0, (k) => { port.bayK = k; });
      look.on = false;
      port.want.bay = 0;
      yield 0.6;
      G.ui.black(true); yield 0.35;
      port.bayBoat = null; P.exitVehicle(false); G.vehicles.remove(v);
      self.show(2); P.interior = self.d2;
      const Pp = self.d2.pts.pool, bv = self.boatV;
      pc.hidden = true;
      CS.cut(Pp.x + 6, 2.6, Pp.z + 6.5, Pp.x, -0.4, Pp.z);
      G.ui.black(false);
      if (bv) yield tween(CS, 0, 1, 1.6, (k) => { bv.y = -1.05 + 0.3 * k; bv.roll = Math.sin(k * 5) * 0.03 * (1 - k); });
      pc.hidden = false; pc.x = Pp.x + 4.1; pc.z = Pp.z - 1.5; pc.y = 0; pc.yaw = Math.PI / 2;
      yield* stroll(CS, pc, Pp.x + 5.2, Pp.z - 1.5, 0, 1.4);
      G.ui.bigText('THE MOON POOL', '#29f0ff', 'The Riptide is home');
      yield 0.6;
    }, () => {
      port.bayBoat = null; port.want.bay = 0;
      if (!v.removed) { if (pc.vehicle === v) P.exitVehicle(false); G.vehicles.remove(v); }
      if (self.deck !== 2) self.show(2);
      P.interior = self.d2; pc.hidden = false;
      if (self.boatV) { self.boatV.y = -0.75; self.boatV.roll = 0; }
      const Pp = self.d2.pts.pool;
      P.spawnAt(Pp.x + 5.2, Pp.z - 1.5, Math.PI / 2);
    });
  }

  // ------------------------------------------------------------ Captain Ruiz: on the bridge, on the phone, by text
  options() {
    const o = [{ id: 'move', label: '⚓ Move the Moray', text: 'I need the boat somewhere else.' }];
    if (this.heliOwned()) o.push({ id: 'heli', label: '🚁 Send my helicopter', text: 'Send me the helicopter.' }, { id: 'ride', label: '🛩️ Helicopter passenger', text: 'Send a pilot, I need a lift.' });
    if (this.boatOwned()) o.push({ id: 'boat', label: '🚤 Bring the boat', text: 'Bring the boat round to me.' });
    o.push({ id: 'chat', label: '💬 How\'s the boat?', text: "How's the boat?" });
    return o;
  }
  answer(id) {
    switch (id) {
      case 'heli': return this.callHeli();
      case 'ride': return G.skyride ? G.skyride.request() : ['No pilot today.'];
      case 'boat': return G.port.bringBoat();
      case 'move': return [this.whereLine(), 'Where do you want her?'];
      default: return [pick(CHAT)];
    }
  }
  whereLine() { const p = G.port, A = p.anchor; return p.trip ? `We're under way to ${A.name}, about ${p.eta()} seconds out.` : A.id === 'home' ? 'She\'s in her pen at Cutler Point.' : `She's sitting at ${A.name}, ${A.where}.`; }
  moveChoices() {
    const p = G.port, cur = p.trip ? null : p.anchor.id;
    return ANCHORS.filter((a) => a.id !== cur).map((a) => ({ label: `${a.id === 'home' ? '🏠' : '📍'} ${a.name}`, fn: () => ({ lines: this.moveTo(a.id), choices: null }) }));
  }
  moveTo(id) {
    const A = ANCHORS.find((a) => a.id === id), p = G.port;
    if (!A) return ['Where?'];
    if (p.away || (G.islandRaid && G.islandRaid.wantsSub && G.islandRaid.wantsSub())) return ['Not now. The crew has her ready for the job, she stays in the pen till it\'s done.'];
    if (!p.trip && p.anchor.id === id) return [`We're already at ${A.name}.`];
    if (this.inside()) { this.pendingTrip = id; return [`${A.name}. Hold on to something, we're diving.`]; }
    const eta = p.move(id);
    this.lastLink = { x: Math.round(A.x), z: Math.round(A.z), label: `⚓ The Moray, ${A.name}` };
    return [`Setting a course for ${A.name}. Give us about ${eta} seconds.`, id === 'home' ? 'She\'ll be back in her pen at Cutler Point.' : 'She\'ll wait under the water out there and come up when you get close.'];
  }
  facetime() {
    const choices = () => this.options().map((o) => ({ label: o.label, fn: () => (o.id === 'move' ? { lines: this.answer('move'), choices: this.moveChoices() } : { lines: this.answer(o.id) || ['Aye.'], choices: o.id === 'chat' ? choices() : null }) }));
    G.facetime.call('ruiz', ['Moray. Ruiz.', 'What do you need?'], null, choices());
  }
  // on the bridge
  talk() {
    const ops = this.options();
    G.ui.dialog(`<h2>⚓ Captain Ruiz</h2><p class="muted">"${escapeHtml(this.whereLine())}"</p><div class="floors">${ops.map((o, i) => `<button class="floor" data-i="${i}">${escapeHtml(o.label)}</button>`).join('')}</div>`, (root) => {
      root.querySelectorAll('[data-i]').forEach((b) => b.addEventListener('click', () => {
        G.ui.closeDialog();
        const id = ops[+b.dataset.i].id;
        if (id === 'move') { this.moveDialog(); return; }
        const lines = this.answer(id) || [];
        if (this.ruiz && G.ui.speech) G.ui.speech(this.ruiz, lines[0]);
        G.ui.toast(`⚓ ${lines.join(' ')}`, 5200);
      }));
    });
  }
  moveDialog() {
    const p = G.port, cur = p.trip ? null : p.anchor.id, aboard = this.inside();
    G.ui.dialog(`<h2>⚓ Move the Moray</h2><p class="muted">${escapeHtml(this.whereLine())} ${aboard ? 'You\'re aboard: you go with her.' : 'She sails out, dives, and waits under the water at the anchorage. She comes up when you get close.'}</p><div class="floors">${ANCHORS.map((a, i) => `<button class="floor" data-i="${i}" ${a.id === cur ? 'disabled' : ''}>${a.id === 'home' ? '🏠' : '📍'} ${escapeHtml(a.name)}<small>${escapeHtml(a.where)}${a.id === cur ? ' · she\'s here' : ''}</small></button>`).join('')}</div>`, (root) => {
      root.querySelectorAll('[data-i]').forEach((b) => b.addEventListener('click', () => {
        G.ui.closeDialog();
        const lines = this.moveTo(ANCHORS[+b.dataset.i].id);
        if (aboard && this.ruiz && G.ui.speech) G.ui.speech(this.ruiz, lines[0]);
        G.ui.toast(`⚓ ${lines.join(' ')}`, 5000);
        if (this.lastLink && G.minimap) { G.minimap.setRoute(this.lastLink.x, this.lastLink.z, this.lastLink.label); this.lastLink = null; }
      }));
    });
  }
  // Messages → Captain Ruiz
  replies() { return `<div class="qreplies"><small>Text Captain Ruiz</small>${this.options().map((o) => `<button class="qr" data-a="ruizq" data-v="${o.id}">${escapeHtml(o.label)}</button>`).join('')}</div>`; }
  reply(id) {
    const o = this.options().find((x) => x.id === id);
    if (!o) return;
    if (id === 'move') { this.moveDialog(); return; }
    G.phone.message('ruiz', o.text, null, 'me');
    setTimeout(() => {
      const lines = this.answer(id) || [];
      G.phone.message('ruiz', lines.join(' '), this.lastLink || (G.offices && G.offices.lastLink) || null, 'Captain Ruiz');
      this.lastLink = null; if (G.offices) G.offices.lastLink = null;
    }, 1100);
  }

  // ------------------------------------------------------------ per frame
  update(dt) {
    this.t += dt;
    if (this.heliV && !this.heliV.removed) this.heliV.rotor = (this.heliV.rotor || 0) + dt * (this.heliV.spool || 0) * 30; // (static: we spin it)
    const CS = G.cutscene;
    if (this.pendingTrip && !CS.active && !(G.facetime && G.facetime.active) && !G.phone.open) { const id = this.pendingTrip; this.pendingTrip = null; if (this.inside()) this.travelScene(id); else G.port.move(id); }
    if (!this.d1 || !this.deck) return;
    if (this.view && this.view.visible) { this.view.material.uniforms.uT.value = this.t; this.view.material.uniforms.uDepth.value = this.depth; }
    if (this.pool && this.pool.visible) this.pool.material.uniforms.uT.value = this.t;
    if (this.holo && this.holo.visible) {
      this.holo.rotation.y += dt * 0.35;
      this.holoMats.vault.uniforms.uAlpha.value = 0.45 + Math.sin(this.t * 3) * 0.2;
      this.holoSub.position.x = -0.85 + ((this.t * 0.12) % 1) * 0.9;
    }
    for (const m of this.beacons || []) { m.rotation.y += dt * 9; m.material.uniforms.uAmt.value = this.beaconOn ? 0.6 + 0.6 * Math.max(0, Math.sin(this.t * 12)) : 0.15; }
    this.roof = clamp(this.roof + clamp(this.roofWant - this.roof, -dt / 2.4, dt / 2.4), 0, 1);
    if (this.roofLeaves) { const Lf = this.d2.pts.lift; for (const m of this.roofLeaves) m.position.x = Lf.x + m.userData.s * ease(this.roof) * (Lf.w / 2 + 0.3); }
    if (this.boatV && !this.boatV.removed && !CS.active) { this.boatV.y = -0.75 + Math.sin(this.t * 1.1) * 0.03; this.boatV.roll = Math.sin(this.t * 0.8) * 0.015; }
    const P = G.player, pc = P.char;
    if (CS.active || P.state !== 'alive' || !this.inside()) return;
    // the crew turn to look at you as you walk past
    for (const c of this.npcs) { if (c.pose.activity === 'type') continue; const d = dist(c.x, c.z, pc.x, pc.z); if (d < 4) c.yaw += angDiff(Math.atan2(pc.x - c.x, pc.z - c.z), c.yaw) * Math.min(1, dt * 3); }
    if (P.interior === this.d1) {
      const p = this.d1.pts;
      if (dist(pc.x, pc.z, p.up.x, p.up.z) < 1.3) G.places.setPrompt(G.port.surfaced() ? '🪜 Up the ladder, out onto the deck' : '🪜 The hatch (we\'re under way)', G.port.surfaced() ? () => this.leave() : null);
      else if (dist(pc.x, pc.z, p.down.x, p.down.z) < 1.1) G.places.setPrompt('🪜 Down to the moon bay', () => this.downTo2());
      else if (Math.abs(pc.x - p.table.x) < 2.6 && Math.abs(pc.z - p.table.z) < 2.3) G.places.setPrompt('🗺️ The Billionaire Bunker Raid', () => G.bunker && G.bunker.openPlan());
      else if (dist(pc.x, pc.z, p.scope.x, p.scope.z) < 1.1) G.places.setPrompt('🔭 Periscope', () => this.periscope());
      else if (this.ruiz && dist(pc.x, pc.z, this.ruiz.x, this.ruiz.z) < 2.0) G.places.setPrompt('⚓ Captain Ruiz: move the boat, the helicopter, the speedboat', () => this.talk());
      else if (this.pixel && dist(pc.x, pc.z, this.pixel.x, this.pixel.z) < 1.9) G.places.setPrompt('💻 Pixel', () => G.ui.speech(this.pixel, pick(['I live here now. Ruiz says I can\'t rename her.', 'Rian Tores built a bunker under his tower with its own submarine door. A SUBMARINE DOOR. We have a submarine. Do the math.', 'The hologram\'s mine. I\'m very proud of it.', G.bunker && G.bunker.coolLeft() > 0 ? 'Ironveil is all over Tores Tower right now. Stay away from it for a bit.' : 'The table, when you\'re ready. Three million, give or take.'])));
    } else if (P.interior === this.d2) {
      const p = this.d2.pts;
      if (dist(pc.x, pc.z, p.up.x, p.up.z) < 1.2) G.places.setPrompt('🪜 Up to Deck 1', () => this.upTo1());
      else if (dist(pc.x, pc.z, p.term.x, p.term.z) < 1.4) G.places.setPrompt(this.heliOwned() ? (this.heliOut() ? '🚁 Heli lift: the Halcyon is out' : '🚁 Heli lift: fly the Halcyon out') : `🚁 Heli lift: buy a helicopter (${fmtMoney(HELI_PRICE)})`, () => this.openLift());
      else if (Math.abs(pc.x - p.pool.x) < p.pool.w / 2 + 1.6 && Math.abs(pc.z - p.pool.z) < p.pool.d / 2 + 1.6) G.places.setPrompt(this.boatOwned() ? (G.port.boatLive() ? '🚤 The moon pool: the Riptide is out' : '🚤 The moon pool: take the Riptide out') : `🚤 The moon pool: buy a speedboat (${fmtMoney(BOAT_PRICE)})`, () => this.openPool());
    }
  }
}
