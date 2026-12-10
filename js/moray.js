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

export const DECK1 = { id: 'MORAY1', label: 'The Moray · Deck 1', ox: 16000, oz: 0, W: 9, D: 34, H: 3.0, floor: 0x2b3036, wall: 0x9aa1a8, camMax: 2.4 };
export const DECK2 = { id: 'MORAY2', label: 'The Moray · Moon Bay', ox: 16000, oz: 80, W: 16, D: 30, H: 7.5, floor: 0x33383e, wall: 0x7d858d, camMax: 4.2 };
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
function buildDeck1(lv) {
  const L = lv.L, hw = L.W / 2, hd = L.D / 2, b = lv.b, P = lv.pts;
  // the shell, but with a hole in the floor for the ladder down to the moon bay
  const HX0 = -3.6, HX1 = -2.2, HZ0 = -12.2, HZ1 = -10.8;
  box(lv, -hw, -hd, hw, HZ0, 0, 0.02, L.floor); box(lv, -hw, HZ1, hw, hd, 0, 0.02, L.floor);
  box(lv, -hw, HZ0, HX0, HZ1, 0, 0.02, L.floor); box(lv, HX1, HZ0, hw, HZ1, 0, 0.02, L.floor);
  box(lv, -hw, -hd, hw, hd, L.H, L.H + 0.3, 0x5a5f66, 255, { top: false, bottom: true });
  wall(lv, -hw - 0.4, -hd - 0.4, hw + 0.4, -hd); wall(lv, -hw - 0.4, hd, hw + 0.4, hd + 0.4);
  wall(lv, -hw - 0.4, -hd, -hw, hd); wall(lv, hw, -hd, hw + 0.4, hd);
  // the shaft down + its railing (a gap on the +z side to step onto the ladder)
  for (const [x0, z0, x1, z1] of [[HX0, HZ0, HX0 + 0.05, HZ1], [HX1 - 0.05, HZ0, HX1, HZ1], [HX0, HZ0, HX1, HZ0 + 0.05], [HX0, HZ1 - 0.05, HX1, HZ1]]) box(lv, x0, z0, x1, z1, -2.6, 0, 0x22262b, F.METAL);
  box(lv, HX0, HZ0, HX1, HZ1, -2.6, -2.55, 0x0b0c0e);
  for (const [x0, z0, x1, z1] of [[HX0 - 0.05, HZ0 - 0.05, HX0, HZ1], [HX1, HZ0 - 0.05, HX1 + 0.05, HZ1], [HX0 - 0.05, HZ0 - 0.05, HX1 + 0.05, HZ0]]) {
    box(lv, x0, z0, x1, z1, 1.0, 1.06, YEL, F.METAL);
    G.city.collider(L.ox + x0, L.oz + z0, L.ox + x1, L.oz + z1, 1.1, 'wall', -1);
  }
  for (const [x, z] of [[HX0, HZ0], [HX1, HZ0], [HX0, HZ1], [HX1, HZ1]]) box(lv, x - 0.03, z - 0.03, x + 0.03, z + 0.03, 0, 1.0, YEL, F.METAL);
  // the gate in the railing is the open +z side; close most of it (a 0.8 m gap by the ladder)
  box(lv, HX0, HZ1 - 0.03, HX0 + 0.3, HZ1 + 0.03, 1.0, 1.06, YEL, F.METAL); G.city.collider(L.ox + HX0, L.oz + HZ1 - 0.05, L.ox + HX0 + 0.3, L.oz + HZ1 + 0.05, 1.1, 'wall', -1);
  box(lv, HX1 - 0.3, HZ1 - 0.03, HX1, HZ1 + 0.03, 1.0, 1.06, YEL, F.METAL); G.city.collider(L.ox + HX1 - 0.3, L.oz + HZ1 - 0.05, L.ox + HX1, L.oz + HZ1 + 0.05, 1.1, 'wall', -1);
  ladder(b, L.ox + (HX0 + HX1) / 2, L.oz + HZ0 + 0.1, 0, -2.6, 1.1);
  P.down = { x: L.ox + (HX0 + HX1) / 2, z: L.oz + HZ1 + 0.5 }; P.downLadder = { x: L.ox + (HX0 + HX1) / 2, z: L.oz + HZ0 + 0.45 };
  // the hatch well: a collar in the ceiling, dark inside, a ladder up into it
  b.cyl(L.ox, L.H - 0.3, L.oz - 14.6, 0.75, 0.3, 18, STEEL, F.METAL); b.cyl(L.ox, L.H - 0.31, L.oz - 14.6, 0.6, 0.02, 18, 0x050607);
  ladder(b, L.ox, L.oz - 15.25, 0, 0, L.H + 0.2);
  P.up = { x: L.ox, z: L.oz - 14.3 }; P.upLadder = { x: L.ox, z: L.oz - 14.85 };
  // floor: a darker walkway down the middle, pipes along the ceiling, yellow bulkhead trim
  box(lv, -1.1, -hd, 1.1, hd, 0.02, 0.03, 0x22262b);
  for (const s of [-1, 1]) { b.cyl(L.ox + s * (hw - 0.35), L.H - 0.35, L.oz - hd, 0.09, L.D, 8, 0x8a7a5a, F.METAL, 'z'); b.cyl(L.ox + s * (hw - 0.6), L.H - 0.25, L.oz - hd, 0.06, L.D, 8, 0x6a8aa0, F.METAL, 'z'); }
  // crew bunks (starboard), lockers (port)
  for (const z of [-16.4, -13.9]) { solid(lv, hw - 1.0, z, hw, z + 2.2, 0.5, 0x3a4048); box(lv, hw - 0.95, z + 0.1, hw - 0.05, z + 2.1, 0.5, 0.62, 0x5a6a80); box(lv, hw - 1.0, z, hw, z + 2.2, 1.45, 1.55, 0x3a4048); box(lv, hw - 0.95, z + 0.1, hw - 0.05, z + 2.1, 1.55, 1.66, 0x6a5a80); }
  for (let k = 0; k < 4; k++) { const z = -16.6 + k * 0.75; solid(lv, -hw, z, -hw + 0.6, z + 0.7, 2.1, 0x5a6470); box(lv, -hw + 0.6, z + 0.3, -hw + 0.62, z + 0.4, 1.0, 1.3, 0xc8ccd2, F.METAL); }
  // bulkheads with round-cornered doors (yellow trim)
  for (const bz of [-8, 6]) {
    wall(lv, -hw, bz - 0.2, -0.85, bz + 0.2, 0x8a9198); wall(lv, 0.85, bz - 0.2, hw, bz + 0.2, 0x8a9198);
    box(lv, -0.85, bz - 0.2, 0.85, bz + 0.2, 2.15, L.H, 0x8a9198);
    for (const s of [-1, 1]) box(lv, s * 0.85 - 0.06, bz - 0.24, s * 0.85 + 0.06, bz + 0.24, 0, 2.15, YEL, F.METAL);
    box(lv, -0.91, bz - 0.24, 0.91, bz + 0.24, 2.1, 2.22, YEL, F.METAL);
    box(lv, -0.85, bz - 0.21, 0.85, bz + 0.21, 0, 0.12, 0x2a2e33, F.METAL); // the sill
  }
  sign(lv, 'BRIDGE', 0, 2.35, 5.75, 'N', 1.6, 0xffffff, 0x1d2a3a, 0.4);
  sign(lv, 'PLANNING', 0, 2.35, -8.25, 'N', 1.8, 0xffffff, 0x1d2a3a, 0.4);
  sign(lv, 'HATCH', 0, 2.35, -7.75, 'S', 1.4, 0xffffff, 0x1d2a3a, 0.4);
  // ---- the planning room: the holo table, the wall screens, Pixel's desk
  solid(lv, -1.7, -2.1, 1.7, 0.1, 0.92, 0x23272d);
  box(lv, -1.75, -2.15, 1.75, 0.15, 0.92, 0.96, 0x0a2a34, F.EMIT);
  box(lv, -1.6, -2.0, 1.6, 0.0, 0.961, 0.965, 0x0d4650, F.EMIT); // a dim glass top + a grid, so the hologram reads
  for (let k = 0; k <= 8; k++) box(lv, -1.6 + k * 0.4 - 0.01, -2.0, -1.6 + k * 0.4 + 0.01, 0.0, 0.966, 0.968, CYAN, F.EMIT);
  for (let k = 0; k <= 5; k++) box(lv, -1.6, -2.0 + k * 0.4 - 0.01, 1.6, -2.0 + k * 0.4 + 0.01, 0.966, 0.968, CYAN, F.EMIT);
  P.table = { x: L.ox, z: L.oz - 1.0 };
  sign(lv, 'TORES TOWER', -hw + 0.06, 2.05, -1.5, 'E', 3.0, 0xff4060, 0x0c0e12, 0.6);
  box(lv, -hw + 0.02, -4.6, -hw + 0.06, 1.6, 0.8, 1.7, 0x0b1520, F.EMIT);
  for (let k = 0; k < 6; k++) box(lv, -hw + 0.06, -4.3 + k * 1.0, -hw + 0.07, -3.6 + k * 1.0, 1.0 + (k % 3) * 0.18, 1.12 + (k % 3) * 0.18, k % 2 ? CYAN : 0xff4060, F.EMIT);
  // Pixel's corner: a desk, three monitors (green), a chair
  solid(lv, hw - 0.9, 1.2, hw, 4.0, 0.76, 0x2a2420);
  for (let k = 0; k < 3; k++) { box(lv, hw - 0.2, 1.5 + k * 0.85, hw - 0.12, 2.2 + k * 0.85, 1.0, 1.5, 0x3dff8b, F.EMIT); box(lv, hw - 0.12, 1.5 + k * 0.85, hw - 0.05, 2.2 + k * 0.85, 0.95, 1.55, DARK); }
  P.pixel = { x: L.ox + hw - 1.25, z: L.oz + 2.6, yaw: Math.PI / 2 };
  lamp(lv, 0, -4.5); lamp(lv, 0, 2.5);
  // ---- the bridge: the helm, the periscope, the sonar, the viewport
  solid(lv, -1.7, 14.2, 1.7, 15.3, 1.0, 0x23272d);
  box(lv, -1.65, 14.25, 1.65, 15.25, 1.0, 1.05, 0x0a2a34, F.EMIT);
  for (let k = 0; k < 5; k++) box(lv, -1.4 + k * 0.6, 14.4, -1.1 + k * 0.6, 14.7, 1.051, 1.06, [0x3dff8b, YEL, 0xff4060, CYAN, 0x3dff8b][k], F.EMIT);
  b.cyl(L.ox, 1.05, L.oz + 14.0, 0.05, 0.3, 8, 0x8a8f96, F.METAL);
  b.cyl(L.ox, 1.25, L.oz + 13.92, 0.36, 0.05, 18, 0xb8a070, F.METAL, 'z');
  for (let k = 0; k < 6; k++) { b.push(new THREE.Matrix4().makeTranslation(L.ox, 1.25, L.oz + 13.9).multiply(new THREE.Matrix4().makeRotationZ(k * Math.PI / 3))); b.box(0.22, -0.02, 0, 0.32, 0.04, 0.04, 0xb8a070, F.METAL); b.pop(); }
  for (const s of [-1, 1]) { solid(lv, s * 1.2 - 0.3, 12.2, s * 1.2 + 0.3, 12.8, 0.5, 0x3a3f46); box(lv, s * 1.2 - 0.3, 12.15, s * 1.2 + 0.3, 12.25, 0.5, 1.2, 0x3a3f46); }
  b.cyl(L.ox, 0, L.oz + 9.6, 0.17, L.H, 10, 0x5a5f66, F.METAL);
  b.box(L.ox, 1.45, L.oz + 9.6, 0.42, 0.34, 0.5, 0x3a3f46, F.METAL);
  for (const s of [-1, 1]) b.box(L.ox + s * 0.32, 1.55, L.oz + 9.6, 0.24, 0.06, 0.06, DARK);
  P.scope = { x: L.ox, z: L.oz + 9.0 };
  solid(lv, -hw, 9.0, -hw + 0.9, 12.0, 1.0, 0x23272d);
  b.cyl(L.ox - hw + 0.45, 1.0, L.oz + 10.5, 0.4, 0.02, 20, 0x0a3a1a, F.EMIT);
  solid(lv, hw - 1.0, 9.0, hw, 11.6, 0.9, 0x3a3226);
  box(lv, hw - 0.95, 9.1, hw - 0.05, 11.5, 0.9, 0.92, 0xd8c8a0);
  // the viewport frame (the glass is a separate mesh: it shows the water)
  box(lv, -3.8, hd - 0.2, 3.8, hd, 0, 0.85, 0x23272d); box(lv, -3.8, hd - 0.2, 3.8, hd, 2.65, L.H, 0x23272d);
  for (const x of [-3.8, -1.3, 1.25, 3.7]) box(lv, x, hd - 0.25, x + 0.1, hd, 0.85, 2.65, 0x3a3f46, F.METAL);
  P.view = { x: L.ox, y: 1.75, z: L.oz + hd - 0.12, w: 7.6, h: 1.8 };
  P.ruiz = { x: L.ox, z: L.oz + 12.9, yaw: 0 };
  lamp(lv, 0, 9.5); lamp(lv, 0, -12.5);
}
function buildDeck2(lv) {
  const L = lv.L, hw = L.W / 2, hd = L.D / 2, b = lv.b, P = lv.pts;
  // floor around the moon pool (-3.5..3.5, -7..3) and the heli pit (-7.6..7.6, 5..14.6)
  const MP = [-3.5, -7, 3.5, 3], LP = [-7.6, 5, 7.6, 14.6];
  box(lv, -hw, -hd, hw, MP[1], 0, 0.02, L.floor);
  box(lv, -hw, MP[1], MP[0], MP[3], 0, 0.02, L.floor); box(lv, MP[2], MP[1], hw, MP[3], 0, 0.02, L.floor);
  box(lv, -hw, MP[3], hw, LP[1], 0, 0.02, L.floor);
  box(lv, -hw, LP[1], LP[0], hd, 0, 0.02, L.floor); box(lv, LP[2], LP[1], hw, hd, 0, 0.02, L.floor); box(lv, LP[0], LP[3], LP[2], hd, 0, 0.02, L.floor);
  // the ceiling, with the roof doors' opening over the lift (the doors are their own meshes: they slide apart)
  for (const [x0, z0, x1, z1] of [[-hw, -hd, hw, LP[1]], [-hw, LP[3], hw, hd], [-hw, LP[1], LP[0], LP[3]], [LP[2], LP[1], hw, LP[3]]]) box(lv, x0, z0, x1, z1, L.H, L.H + 0.3, 0x50555c, 255, { top: false, bottom: true });
  wall(lv, -hw - 0.4, -hd - 0.4, hw + 0.4, -hd); wall(lv, -hw - 0.4, hd, hw + 0.4, hd + 0.4);
  wall(lv, -hw - 0.4, -hd, -hw, hd); wall(lv, hw, -hd, hw + 0.4, hd);
  // the moon pool: steel sides going down, lights under the water, a railing all round
  for (const [x0, z0, x1, z1] of [[MP[0], MP[1], MP[0] + 0.1, MP[3]], [MP[2] - 0.1, MP[1], MP[2], MP[3]], [MP[0], MP[1], MP[2], MP[1] + 0.1], [MP[0], MP[3] - 0.1, MP[2], MP[3]]]) box(lv, x0, z0, x1, z1, -3, 0, 0x2a3036, F.METAL);
  box(lv, MP[0], MP[1], MP[2], MP[3], -3, -2.95, 0x0a2a30, F.EMIT);
  for (let k = 0; k < 4; k++) { box(lv, MP[0] + 0.1, MP[1] + 1 + k * 2.4, MP[0] + 0.14, MP[1] + 1.6 + k * 2.4, -1.6, -1.3, 0x8ff8ff, F.EMIT); box(lv, MP[2] - 0.14, MP[1] + 1 + k * 2.4, MP[2] - 0.1, MP[1] + 1.6 + k * 2.4, -1.6, -1.3, 0x8ff8ff, F.EMIT); }
  const rail = (x0, z0, x1, z1) => { box(lv, x0, z0, x1, z1, 1.0, 1.06, YEL, F.METAL); box(lv, x0, z0, x1, z1, 0.5, 0.54, YEL, F.METAL); G.city.collider(L.ox + Math.min(x0, x1) - 0.05, L.oz + Math.min(z0, z1) - 0.05, L.ox + Math.max(x0, x1) + 0.05, L.oz + Math.max(z0, z1) + 0.05, 1.1, 'wall', -1); };
  rail(MP[0] - 0.3, MP[1] - 0.33, MP[2] + 0.3, MP[1] - 0.27); rail(MP[0] - 0.3, MP[3] + 0.27, MP[2] + 0.3, MP[3] + 0.33);
  rail(MP[0] - 0.33, MP[1] - 0.3, MP[0] - 0.27, MP[3] + 0.3); rail(MP[2] + 0.27, MP[1] - 0.3, MP[2] + 0.33, MP[3] + 0.3);
  for (const x of [MP[0] - 0.3, 0, MP[2] + 0.3]) for (const z of [MP[1] - 0.3, MP[3] + 0.3]) box(lv, x - 0.03, z - 0.03, x + 0.03, z + 0.03, 0, 1.0, YEL, F.METAL);
  P.pool = { x: L.ox, z: L.oz + (MP[1] + MP[3]) / 2, w: MP[2] - MP[0], d: MP[3] - MP[1] };
  // a little crane over the pool (for divers + the submersible), a winch drum
  for (const s of [-1, 1]) box(lv, s * 4.4 - 0.15, MP[1] - 0.15, s * 4.4 + 0.15, MP[1] + 0.15, 0, L.H, 0x8a7a2a, F.METAL);
  box(lv, -4.6, MP[1] - 0.2, 4.6, MP[1] + 0.2, L.H - 0.8, L.H - 0.4, YEL, F.METAL);
  b.box(L.ox, L.H - 1.6, L.oz + MP[1], 0.5, 0.8, 0.5, 0x3a3f46, F.METAL); b.box(L.ox, 2.2, L.oz + MP[1], 0.03, L.H - 3.8, 0.03, 0x111111);
  // the heli pit: walls down to the deck below, hazard edge; the platform is its own mesh
  for (const [x0, z0, x1, z1] of [[LP[0], LP[1], LP[0] + 0.1, LP[3]], [LP[2] - 0.1, LP[1], LP[2], LP[3]], [LP[0], LP[1], LP[2], LP[1] + 0.1], [LP[0], LP[3] - 0.1, LP[2], LP[3]]]) box(lv, x0, z0, x1, z1, -6.2, 0, 0x22262b, F.METAL);
  box(lv, LP[0], LP[1], LP[2], LP[3], -6.2, -6.15, 0x101214);
  // light bars + hazard stripes down the pit walls, so the shaft reads when the lift drops
  for (const y of [-1.4, -3.4, -5.4]) {
    box(lv, LP[0] + 0.1, LP[1] + 1.2, LP[0] + 0.14, LP[3] - 1.2, y, y + 0.12, 0xfff2cc, F.EMIT); box(lv, LP[2] - 0.14, LP[1] + 1.2, LP[2] - 0.1, LP[3] - 1.2, y, y + 0.12, 0xfff2cc, F.EMIT);
    box(lv, LP[0] + 1.2, LP[3] - 0.14, LP[2] - 1.2, LP[3] - 0.1, y, y + 0.12, 0xfff2cc, F.EMIT);
  }
  for (let k = 0; k < 8; k++) { const z0 = LP[1] + 0.5 + k * 1.2; box(lv, LP[0] + 0.1, z0, LP[0] + 0.13, z0 + 0.6, -0.5, -0.2, k % 2 ? DARK : YEL); box(lv, LP[2] - 0.13, z0, LP[2] - 0.1, z0 + 0.6, -0.5, -0.2, k % 2 ? DARK : YEL); }
  for (let k = 0; k < 16; k++) { const x0 = LP[0] - 0.35 + k * 1.0; box(lv, x0, LP[1] - 0.35, x0 + 0.5, LP[1] - 0.05, 0.02, 0.03, k % 2 ? DARK : YEL); }
  P.lift = { x: L.ox, z: L.oz + (LP[1] + LP[3]) / 2, w: LP[2] - LP[0], d: LP[3] - LP[1] };
  // rotating beacons on the walls (separate meshes)
  P.beacons = [[-hw + 0.25, 3.0, 4.8], [hw - 0.25, 3.0, 4.8], [-hw + 0.25, 3.0, 14.6], [hw - 0.25, 3.0, 14.6]].map(([x, y, z]) => ({ x: L.ox + x, y, z: L.oz + z }));
  // the lift terminal (starboard), the dive lockers + suits (port), crates
  solid(lv, hw - 0.8, -3.0, hw, -1.0, 1.1, 0x23272d);
  box(lv, hw - 0.82, -2.8, hw - 0.78, -1.2, 1.25, 2.0, 0x0b1520, F.EMIT); box(lv, hw - 0.83, -2.6, hw - 0.82, -1.4, 1.5, 1.8, YEL, F.EMIT);
  P.term = { x: L.ox + hw - 1.4, z: L.oz - 2.0 };
  for (let k = 0; k < 4; k++) {
    const z = -5.8 + k * 1.6;
    box(lv, -hw, z, -hw + 0.25, z + 1.2, 0.3, 2.6, 0x3a4048);
    b.cyl(L.ox - hw + 0.55, 0.6, L.oz + z + 0.6, 0.24, 1.0, 10, 0xffb21f); b.box(L.ox - hw + 0.55, 1.6, L.oz + z + 0.6, 0.36, 0.36, 0.36, 0xc8ccd2, F.METAL); b.box(L.ox - hw + 0.55, 1.68, L.oz + z + 0.79, 0.22, 0.14, 0.02, 0x111111, F.GLASS);
  }
  G.city.collider(L.ox - hw, L.oz - 5.8, L.ox - hw + 0.85, L.oz + 0.6, 2.6, 'wall', -1);
  for (const [x, z, s] of [[hw - 1.0, -13.8, 1], [hw - 2.2, -13.8, 0.8], [hw - 1.0, -12.4, 0.9]]) solid(lv, x - 0.6 * s, z - 0.6 * s, x + 0.6 * s, z + 0.6 * s, 1.2 * s, 0x6a5a3a);
  // the ladder up to Deck 1 (port side, at the back), the hatch collar above it
  ladder(b, L.ox - hw + 0.22, L.oz - 12.6, Math.PI / 2, 0, L.H + 0.2);
  b.cyl(L.ox - hw + 0.75, L.H - 0.3, L.oz - 12.6, 0.75, 0.3, 18, STEEL, F.METAL); b.cyl(L.ox - hw + 0.75, L.H - 0.31, L.oz - 12.6, 0.6, 0.02, 18, 0x050607);
  P.up = { x: L.ox - hw + 1.3, z: L.oz - 12.6 }; P.upLadder = { x: L.ox - hw + 0.6, z: L.oz - 12.6 };
  sign(lv, 'MOON BAY', 0, 5.2, -hd + 0.08, 'S', 4.0, 0xffffff, 0x1d2a3a, 0.9);
  sign(lv, 'HELI LIFT', hw - 0.08, 2.4, -2.0, 'W', 2.0, 0x111111, YEL, 0.5);
  for (const [x, z] of [[-4, -10], [4, -10], [-4, 0], [4, 0], [-4, 9], [4, 9]]) lamp(lv, x, z);
}
function buildLevel(L, builder) {
  const lv = { L, id: L.id, name: L.label, b: new GeoBuilder(), pts: {}, lights: [], camMax: L.camMax, anchor: [PORT.board[0], PORT.board[1]] };
  builder(lv);
  const mesh = new THREE.Mesh(lv.b.build(), MAT.city);
  mesh.matrixAutoUpdate = false; mesh.updateMatrix(); mesh.receiveShadow = true; mesh.visible = false;
  lv.mesh = mesh; lv.b = null;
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
    pb.box(0, -0.4, 0, Lf.w - 0.1, 0.42, Lf.d - 0.1, 0x3a3f46, F.METAL);
    pb.box(0, 0.02, 0, Lf.w - 0.6, 0.01, Lf.d - 0.6, 0x2a2e33);
    for (let k = 0; k < 3; k++) pb.box(-1.6 + k * 1.6, 0.03, 0, k === 1 ? 2.2 : 0.4, 0.01, k === 1 ? 0.4 : 4.4, 0xf2f2ee, F.EMIT);
    for (let k = 0; k < 14; k++) pb.box(-Lf.w / 2 + 0.6 + k * 1.05, 0.03, Lf.d / 2 - 0.3, 0.5, 0.01, 0.3, k % 2 ? DARK : YEL);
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
  replies() { return `<div class="qreplies"><small>Text Captain Ruiz:</small>${this.options().map((o) => `<button class="qr" data-a="ruizq" data-v="${o.id}">${escapeHtml(o.label)}</button>`).join('')}</div>`; }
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
