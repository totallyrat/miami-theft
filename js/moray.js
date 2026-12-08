// The Moray, inside. Own Cutler Point Port and you can walk aboard: the hatch on her foredeck, a ladder down, and
// she's a lot bigger in here than she looks from the pier. Two decks, built far outside the map like the heist levels:
//   Deck 1   the hatch well and the crew bunks, the planning room (Pixel lives aboard now; the holo table plans the
//            Billionaire Bunker Raid, bunkerraid.js) and the bridge (Captain Ruiz, the helm, the periscope, the
//            viewport onto the water)
//   Deck 2   the moon bay: a moon pool in the floor and a helicopter lift. Buy a helicopter here; then text Captain
//            Ruiz from anywhere and it launches through the roof doors and comes down next to you.
// Also shared with bunkerraid.js: the sea + water shaders, the ladder climb, the eased camera dolly, the deck hatch.
import * as THREE from './three.js';
import { G, bus, dist, angDiff, fmtMoney, pick } from './game.js';
import { GeoBuilder, F } from './models.js';
import { MAT } from './render.js';
import { Character } from './characters.js';
import { PORT } from './map.js';
import { box, wall, solid, sign, lamp } from './casinobh.js';
import { glowMat } from './vossbunker.js';

export const DECK1 = { id: 'MORAY1', label: 'The Moray · Deck 1', ox: 16000, oz: 0, W: 9, D: 34, H: 3.0, floor: 0x2b3036, wall: 0x9aa1a8, camMax: 2.4 };
export const DECK2 = { id: 'MORAY2', label: 'The Moray · Moon Bay', ox: 16000, oz: 80, W: 16, D: 30, H: 7.5, floor: 0x33383e, wall: 0x7d858d, camMax: 4.2 };
export const HELI_PRICE = 1250000;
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
  box(lv, -hw, -hd, hw, hd, L.H, L.H + 0.3, 0x50555c, 255, { top: false, bottom: true });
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
  // the roof doors over the lift (closed), rotating beacons on the walls (separate meshes)
  box(lv, LP[0], LP[1], 0, LP[3], L.H - 0.05, L.H, 0x3a3f46, F.METAL); box(lv, 0, LP[1], LP[2], LP[3], L.H - 0.05, L.H, 0x353a40, F.METAL);
  box(lv, -0.05, LP[1], 0.05, LP[3], L.H - 0.08, L.H - 0.04, YEL, F.EMIT);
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
export class Moray {
  constructor(scene) {
    this.scene = scene;
    this.d1 = null; this.d2 = null; this.npcs = []; this.heliV = null; this.t = 0; this.parts = [];
    this.lid = G.port ? addHatch(G.port.sub) : null;
  }
  owned() { return !!G.save.data.port; }
  heliOwned() { return !!(G.save.data.moray && G.save.data.moray.heli); }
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
  // who's aboard: Ruiz at the helm, Pixel at his desk (unless he's out on the raid), a deckhand by the lift
  syncNpcs(n) {
    for (const c of this.npcs) G.npc.remove(c);
    this.npcs = []; this.ruiz = this.pixel = null;
    if (this.heliV) { G.vehicles.remove(this.heliV); this.heliV = null; }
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
      if (this.heliOwned()) this.spawnHeli(0);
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

  // ------------------------------------------------------------ in + out
  board() {
    const CS = G.cutscene, P = G.player, pc = P.char, S = G.port.sub, self = this, Q = PORT;
    if (CS.active || !this.owned() || G.port.away) return;
    this.ensure();
    if (P.vehicle) P.exitVehicle(false);
    const hx = S.position.x + HATCH_Z, hz = S.position.z;
    G.port.anim = true; this.atHatch = false;
    CS.play('morayIn', function* () {
      S.position.y = 0; S.rotation.z = 0;
      // the gangway, then along the deck to the hatch (the camera tracking alongside)
      CS.cut(Q.board[0] - 7, 3.2, Q.board[1] - 4, Q.board[0] + 2, 1.6, Q.board[1] + 6);
      yield* stroll(CS, pc, Q.board[0], Q.sub.z - 2.6, DECK_Y, 2.4);
      follow(CS, pc, [-2.5, 2.6, -7.5], [3, 1.0, 1.2], () => self.atHatch, 4);
      yield* stroll(CS, pc, Q.sub.x - 2.5, Q.sub.z - 1.5, 1.75, 3.6);
      yield* stroll(CS, pc, hx - 2.6, Q.sub.z - 1.5, 1.75, 3.6);
      yield* stroll(CS, pc, hx - 1.0, hz, DECK_Y, 2.2);
      self.atHatch = true;
      pc.yaw = Math.PI / 2;
      // crouch, spin the wheel, the lid swings up
      CS.cut(hx - 3.4, DECK_Y + 1.4, hz - 2.6, hx, DECK_Y + 0.3, hz);
      pc.pose.reach = 0.01;
      CS.tasks.push((dt) => { pc.pose.reach = Math.min(1, pc.pose.reach + dt * 1.4); if (pc.pose.reach >= 1 || dt > 50) { pc.pose.reach = 0; return true; } return false; });
      yield 0.5;
      yield swingLid(CS, self.lid, true);
      CS.glide(hx - 2.2, DECK_Y + 2.6, hz - 1.6, hx, DECK_Y - 0.4, hz, 1.6);
      // in and down
      yield* stroll(CS, pc, hx, hz, DECK_Y, 1.4);
      yield* climb(CS, pc, hx, hz, Math.PI / 2, DECK_Y, DECK_Y - 2.0, 1.4);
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
      G.port.anim = false; self.atHatch = false; self.lid.rotation.x = 0;
      pc.hidden = false; pc.pose.activity = null; pc.pose.reach = 0;
      self.show(1);
      P.interior = self.d1;
      const U = self.d1.pts.up;
      P.spawnAt(U.x, U.z + 1.4, 0);
    });
  }
  leave() {
    const CS = G.cutscene, P = G.player, pc = P.char, S = G.port.sub, self = this, Q = PORT;
    if (CS.active) return;
    const U = this.d1.pts.upLadder, hx = S.position.x + HATCH_Z, hz = S.position.z;
    G.port.anim = true;
    CS.play('morayOut', function* () {
      CS.cut(U.x + 1.7, 1.0, U.z + 3.2, U.x, 1.9, U.z);
      yield* stroll(CS, pc, U.x, U.z + 0.1, 0, 1.4);
      CS.glide(U.x + 1.2, 0.4, U.z + 2.2, U.x, 3.4, U.z, 1.0);
      yield* climb(CS, pc, U.x, U.z, Math.PI, 0, DECK1.H + 0.4, 2.0);
      G.ui.black(true); yield 0.35;
      // out on the deck: the lid swings up, you come up through it
      self.hide();
      P.interior = null;
      S.position.y = 0;
      CS.cut(hx + 3.2, DECK_Y + 1.3, hz + 2.4, hx, DECK_Y + 0.6, hz);
      G.ui.black(false);
      pc.hidden = true; pc.x = hx; pc.z = hz; pc.y = DECK_Y - 2;
      yield swingLid(CS, self.lid, true);
      pc.hidden = false;
      yield* climb(CS, pc, hx, hz, -Math.PI / 2, DECK_Y - 1.9, DECK_Y, 1.3);
      CS.glide(hx + 4.5, DECK_Y + 1.8, hz + 3.6, hx - 3, DECK_Y + 0.8, hz, 1.1);
      yield* stroll(CS, pc, hx - 1.4, hz, DECK_Y, 1.6);
      swingLid(CS, self.lid, false, 0.7);
      CS.cut(Q.board[0] + 4, 2.8, Q.board[1] - 3, Q.board[0] - 1, 1.6, Q.sub.z - 1);
      pc.x = Q.board[0] + 0.2; pc.z = Q.sub.z - 2.4; pc.y = DECK_Y;
      yield* stroll(CS, pc, Q.board[0], Q.board[1], 0.05, 2.4);
    }, () => {
      G.port.anim = false; self.lid.rotation.x = 0;
      self.hide();
      if (P.interior === self.d1 || P.interior === self.d2) P.interior = null;
      pc.hidden = false; pc.pose.activity = null;
      P.spawnAt(Q.board[0], Q.board[1], Math.PI);
    });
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
    const x = S.position.x + 5.2, z = S.position.z, y = 8.4;
    document.body.classList.add('scope');
    CS.play('morayScope', function* () {
      let a = Math.PI * 0.5;
      CS.cut(x, y, z, x + Math.sin(a) * 50, y - 1, z + Math.cos(a) * 50);
      CS.say('Captain Ruiz', 'Up periscope. Have a look.');
      yield tween(CS, a, a + Math.PI * 2, 9, (v) => { a = v; CS.cam.tPos.set(x, y, z); CS.cam.tLook.set(x + Math.sin(a) * 50, y - 1.2, z + Math.cos(a) * 50); CS.cam.lerp = 99; });
    }, () => { document.body.classList.remove('scope'); CS.say(null); });
  }

  // ------------------------------------------------------------ the moon bay helicopter
  openLift() {
    const d = G.save.data;
    if (this.heliOwned()) {
      G.ui.dialog(`<h2>🚁 Heli Lift</h2><p class="muted">The Halcyon AH-4 is aboard and fuelled. Text <b>Captain Ruiz</b> (Messages) from anywhere in Miami: she launches through the roof doors and comes down right next to you.</p><div class="row"><button class="primary" id="lcall">Text Ruiz now</button><button data-close>OK</button></div>`, (root) => {
        root.querySelector('#lcall').addEventListener('click', () => { G.ui.closeDialog(); G.ui.toast('⚓ "Not from inside the boat, boss. Go up top first."', 3200); });
      });
      return;
    }
    G.ui.dialog(`<h2>🚁 Moon Bay Helicopter</h2><p class="muted">A Halcyon AH-4, kept on the lift in the Moray's moon bay. Once she's aboard, text <b>Captain Ruiz</b> from anywhere and she launches and comes down right next to you.</p>
      <div class="dealer"><div class="vcard"><div class="vhead"><b>Halcyon AH-4</b><span class="etier">${fmtMoney(HELI_PRICE)}</span></div><div class="stats">🚁 Call it in anywhere (Messages → Captain Ruiz)<br>⚓ Lives in the moon bay</div></div></div>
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
    setTimeout(() => G.phone.message('ruiz', "Helicopter's aboard. Text me when you want her and she'll come to you. Anywhere.", null, 'Captain Ruiz'), 9000);
  }
  // the lift sinks into its pit, comes back up with a helicopter on it, the rotors turn over once
  liftScene() {
    const CS = G.cutscene, self = this, Lf = this.d2.pts.lift, pc = G.player.char;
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
      CS.say('Deckhand', "Halcyon's aboard and fuelled, boss. Text the captain when you want her: she goes up through the roof doors.");
      yield tween(CS, 0.35, 0, 2.2, (s) => { v.spool = s; });
      yield 1.4;
    }, () => {
      self.beaconOn = 0; self.lift.position.y = 0; CS.say(null);
      if (self.deck === 2) { if (!self.heliV) self.spawnHeli(0); else { self.heliV.y = 0; self.heliV.spool = 0; } }
      void pc;
    });
  }
  // Messages → Captain Ruiz
  replies() {
    if (!this.heliOwned()) return '<div class="qreplies"><small>Buy the helicopter in the Moray\'s moon bay and Ruiz will send it to you.</small></div>';
    return '<div class="qreplies"><small>Text Captain Ruiz:</small><button class="qr" data-a="ruizq" data-v="heli">🚁 Send the helicopter</button><button class="qr" data-a="ruizq" data-v="chat">⚓ How\'s the boat?</button></div>';
  }
  reply(id) {
    G.phone.message('ruiz', id === 'heli' ? 'Send me the helicopter.' : "How's the boat?", null, 'me');
    setTimeout(() => {
      const lines = id === 'heli' ? this.callHeli() : [pick(["She's fine. She's always fine.", 'Pixel keeps unplugging the sonar to charge his phone.', "Quiet. I like quiet.", 'Forty metres of water under her and not a scratch.'])];
      G.phone.message('ruiz', lines.join(' '), G.offices && G.offices.lastLink || null, 'Captain Ruiz');
      if (G.offices) G.offices.lastLink = null;
    }, 1100);
  }
  callLine() { return this.heliOwned() ? "Moray. If you want the helicopter, text me. I don't do phone calls." : "Moray. We're at Cutler Point. The moon bay's empty if you ever want a helicopter aboard."; }
  callHeli() {
    if (!this.heliOwned()) return ['Buy one first. The moon bay lift is empty.'];
    if (this.inside()) return ['Not from inside the boat, boss. Go up top first.'];
    if (!G.offices) return ['Radio\'s down.'];
    const before = G.offices.drop && G.offices.drop.v;
    const lines = G.offices.requestHeli(true, true) || [];
    const D = G.offices.drop;
    if (D && D.v && D.v !== before && D.v.auto) { D.v.paint.set(0x1b2a3a); return ['Roof doors open. She\'s on her way: she\'ll come down right next to you.']; }
    return lines;
  }

  // ------------------------------------------------------------ per frame
  update(dt) {
    this.t += dt;
    if (this.heliV && !this.heliV.removed) this.heliV.rotor = (this.heliV.rotor || 0) + dt * (this.heliV.spool || 0) * 30; // (static: we spin it)
    if (!this.d1 || !this.deck) return;
    if (this.view && this.view.visible) this.view.material.uniforms.uT.value = this.t;
    if (this.pool && this.pool.visible) this.pool.material.uniforms.uT.value = this.t;
    if (this.holo && this.holo.visible) {
      this.holo.rotation.y += dt * 0.35;
      this.holoMats.vault.uniforms.uAlpha.value = 0.45 + Math.sin(this.t * 3) * 0.2;
      this.holoSub.position.x = -0.85 + ((this.t * 0.12) % 1) * 0.9;
    }
    for (const m of this.beacons || []) { m.rotation.y += dt * 9; m.material.uniforms.uAmt.value = this.beaconOn ? 0.6 + 0.6 * Math.max(0, Math.sin(this.t * 12)) : 0.15; }
    const P = G.player, pc = P.char, CS = G.cutscene;
    if (CS.active || P.state !== 'alive' || !this.inside()) return;
    // the crew turn to look at you as you walk past
    for (const c of this.npcs) { if (c.pose.activity === 'type') continue; const d = dist(c.x, c.z, pc.x, pc.z); if (d < 4) c.yaw += angDiff(Math.atan2(pc.x - c.x, pc.z - c.z), c.yaw) * Math.min(1, dt * 3); }
    if (P.interior === this.d1) {
      const p = this.d1.pts;
      if (dist(pc.x, pc.z, p.up.x, p.up.z) < 1.3) G.places.setPrompt('🪜 Up the ladder, out onto the deck', () => this.leave());
      else if (dist(pc.x, pc.z, p.down.x, p.down.z) < 1.1) G.places.setPrompt('🪜 Down to the moon bay', () => this.downTo2());
      else if (Math.abs(pc.x - p.table.x) < 2.6 && Math.abs(pc.z - p.table.z) < 2.3) G.places.setPrompt('🗺️ The Billionaire Bunker Raid', () => G.bunker && G.bunker.openPlan());
      else if (dist(pc.x, pc.z, p.scope.x, p.scope.z) < 1.1) G.places.setPrompt('🔭 Periscope', () => this.periscope());
      else if (this.ruiz && dist(pc.x, pc.z, this.ruiz.x, this.ruiz.z) < 2.0) G.places.setPrompt('⚓ Captain Ruiz', () => G.ui.speech(this.ruiz, pick(['Welcome aboard.', 'Mind the hatch. Everybody hits their head once.', 'Forty-four metres outside. Don\'t ask me about the inside.', G.bunker && G.bunker.coolLeft() > 0 ? `Tores is still on alert. Give it ${Math.ceil(G.bunker.coolLeft() / 60)} minutes.` : 'The planning table is Pixel\'s. I just drive.'])));
      else if (this.pixel && dist(pc.x, pc.z, this.pixel.x, this.pixel.z) < 1.9) G.places.setPrompt('💻 Pixel', () => G.ui.speech(this.pixel, pick(['I live here now. Ruiz says I can\'t rename her.', 'Rian Tores built a bunker under his tower with its own submarine door. A SUBMARINE DOOR. We have a submarine. Do the math.', 'The hologram\'s mine. I\'m very proud of it.', G.bunker && G.bunker.coolLeft() > 0 ? 'Ironveil is all over Tores Tower right now. Stay away from it for a bit.' : 'The table, when you\'re ready. Three million, give or take.'])));
    } else if (P.interior === this.d2) {
      const p = this.d2.pts;
      if (dist(pc.x, pc.z, p.up.x, p.up.z) < 1.2) G.places.setPrompt('🪜 Up to Deck 1', () => this.upTo1());
      else if (dist(pc.x, pc.z, p.term.x, p.term.z) < 1.4) G.places.setPrompt(this.heliOwned() ? '🚁 Heli lift: your Halcyon' : `🚁 Heli lift: buy a helicopter (${fmtMoney(HELI_PRICE)})`, () => this.openLift());
    }
  }
}
