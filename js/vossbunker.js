// Voss Dynamics, Site 9: the compound in South Dade (built into the city chunks like the base compounds) and the
// bunker under it, built far outside the map like the heist levels and only shown while you're down there:
//   the atrium (Voss is waiting), the blast door LUMEN slams shut, the camera hall (racks for cover, shoot the
//   cameras out before they find you), and the server room: LUMEN's core, the terminal, four coolant breakers.
// Plain geometry + named points: the mission logic lives in aitakedown.js.
import * as THREE from './three.js';
import { G } from './game.js';
import { GeoBuilder, F } from './models.js';
import { MAT, U } from './render.js';
import { text, textPx } from './archi.js';
import { VOSS } from './map.js';
import { box, wall, solid, sign, lamp, door, shell, rect, toW } from './casinobh.js';

export const VLEVEL = { id: 'V9', label: 'Voss Dynamics · Site 9', ox: 12000, oz: 0, W: 44, D: 120, H: 5.6, floor: 0x24262b, wall: 0x8e939a, camMax: 3.4 };
const STEEL = 0x3a3d42, DARK = 0x16181d, VIOLET = 0x7d8cff, YEL = 0xffd23f, RED = 0xff2a4a;
export const BREAKER_COLS = { red: '#ff3040', blue: '#3a7bff', amber: '#ffb020', green: '#3dff8b' };

// ------------------------------------------------------------------ the compound above ground
export function buildVossExterior(city) {
  const V = VOSS, b = city.B(V.x, V.z), d = city.D(V.x, V.z);
  const col = (x0, z0, x1, z1, h, kind = 'wall') => city.collider(x0, z0, x1, z1, h, kind);
  city.groundRect(V.x0, V.z0, V.x1, V.z1, 0.014, 0x8e8c86);
  city.groundRect(V.track.x0, V.track.z0, V.track.x1, V.track.z1, 0.013, 0x6b675e);
  for (let x = V.x0 + 6; x < V.x1 - 4; x += 8) city.groundRect(x, V.z - 0.15, x + 4, V.z + 0.15, 0.016, 0xe8e2d0);
  // the fence: posts, chain-link, barbed wire; the gate gap on the west side
  const fence = (x0, z0, x1, z1) => {
    const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / 4));
    for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n; d.box(x, 0, z, 0.14, 3.4, 0.14, 0x6a6f76, F.METAL); }
    const t = 0.04, ax = Math.min(x0, x1) - (x0 === x1 ? t : 0), bx = Math.max(x0, x1) + (x0 === x1 ? t : 0), az = Math.min(z0, z1) - (z0 === z1 ? t : 0), bz = Math.max(z0, z1) + (z0 === z1 ? t : 0);
    d.boxMM(ax, 0.1, az, bx, 3.0, bz, 0x9aa0a6, F.GLASS);
    d.boxMM(ax, 3.2, az, bx, 3.28, bz, 0x2a2a2a);
    col(ax - 0.1, az - 0.1, bx + 0.1, bz + 0.1, 3.4);
  };
  fence(V.x0, V.z0, V.x1, V.z0); fence(V.x0, V.z1, V.x1, V.z1); fence(V.x1, V.z0, V.x1, V.z1);
  fence(V.x0, V.z0, V.x0, V.z - 7); fence(V.x0, V.z + 7, V.x0, V.z1);
  // gate booth + a raised barrier arm
  b.box(V.x0 + 3.5, 0, V.z - 10, 3.2, 2.8, 3.2, 0xd8d4cc, F.WIN); b.box(V.x0 + 3.5, 2.8, V.z - 10, 3.8, 0.25, 3.8, DARK);
  col(V.x0 + 1.9, V.z - 11.6, V.x0 + 5.1, V.z - 8.4, 3);
  d.box(V.x0 + 1, 0, V.z - 6.6, 0.35, 1.1, 0.35, 0xd8d8d8);
  d.push(new THREE.Matrix4().makeTranslation(V.x0 + 1, 1.1, V.z - 6.6).multiply(new THREE.Matrix4().makeRotationX(-1.15)));
  for (let i = 0; i < 6; i++) d.box(0, -0.08, 0.6 + i * 1.2, 0.14, 0.16, 1.2, i % 2 ? 0xffffff : 0xd62828);
  d.pop();
  // the sign by the track
  {
    const sx = V.x0 - 9, sz = V.z + 10;
    b.push(new THREE.Matrix4().makeTranslation(sx, 0, sz).multiply(new THREE.Matrix4().makeRotationY(-Math.PI / 2)));
    for (const s of [-1, 1]) b.box(s * 2.8, 0, 0, 0.25, 3.4, 0.25, 0x6a6f76, F.METAL);
    b.box(0, 1.6, 0, 7, 2.2, 0.2, 0x0d1020);
    text(b, 'VOSS DYNAMICS', 0, 2.75, 0.11, textPx('VOSS DYNAMICS', 6.4, 0.7), 0xffffff, F.EMIT);
    text(b, 'SITE 9 · AUTHORIZED ONLY', 0, 1.95, 0.11, textPx('SITE 9 · AUTHORIZED ONLY', 6.2, 0.4), VIOLET, F.EMIT);
    b.pop();
    col(sx - 0.3, sz - 3, sx + 0.3, sz + 3, 3.8);
  }
  // the bunker head house: concrete, a blast door on its west face, the LUMEN eye over it
  const hx0 = -300, hx1 = -274, hz0 = 1538, hz1 = 1564;
  b.boxMM(hx0, 0, hz0, hx1, 6, hz1, 0x9a9890);
  b.boxMM(hx0 - 0.2, 6, hz0 - 0.2, hx1 + 0.2, 6.7, hz1 + 0.2, 0x85837c);
  col(hx0, hz0, hx1, hz1, 6.7, 'building');
  const dz0 = V.door[1] - 5, dz1 = V.door[1] + 5;
  b.boxMM(hx0 - 0.12, 0, dz0, hx0, 4.5, dz1, STEEL, F.METAL);
  for (let z = dz0 + 0.6; z < dz1; z += 1.2) b.boxMM(hx0 - 0.16, 0.3, z, hx0 - 0.12, 4.2, z + 0.12, 0x2a2d33, F.METAL);
  for (let k = 0; k < 12; k++) { const z = dz0 - 0.6 + k * (dz1 - dz0 + 1.2) / 12; b.boxMM(hx0 - 0.2, 4.5, z, hx0 - 0.1, 5.0, z + (dz1 - dz0 + 1.2) / 12, k % 2 ? 0x111111 : YEL, F.EMIT); }
  for (const z of [dz0 - 0.6, dz1]) b.boxMM(hx0 - 0.2, 0, z, hx0 - 0.1, 4.5, z + 0.6, YEL, F.EMIT);
  b.push(new THREE.Matrix4().makeTranslation(hx0 - 0.22, 0, (hz0 + hz1) / 2).multiply(new THREE.Matrix4().makeRotationY(-Math.PI / 2)));
  text(b, 'VOSS DYNAMICS · SITE 9', 0, 5.12, 0, textPx('VOSS DYNAMICS · SITE 9', 16, 0.55), 0xffffff, F.EMIT);
  b.pop();
  b.cyl(hx0 - 0.3, 3.4, hz1 - 2.6, 0.9, 0.12, 20, RED, F.EMIT, 'x'); b.cyl(hx0 - 0.36, 3.4, hz1 - 2.6, 0.35, 0.08, 12, 0x111111, 255, 'x');
  // on the roof: dishes and vents
  for (const [x, z] of [[-292, 1544], [-282, 1558]]) {
    d.cyl(x, 6.7, z, 0.18, 1.4, 6, 0x8a8f96, F.METAL);
    d.push(new THREE.Matrix4().makeTranslation(x, 8.3, z).multiply(new THREE.Matrix4().makeRotationZ(0.8)));
    d.cyl(0, 0, 0, 1.6, 0.3, 14, 0xe8e8e8, F.METAL, 'y', 0.2); d.pop();
  }
  for (const z of [1541, 1561]) d.box(-277, 6.7, z, 1.6, 1.6, 1.6, 0x7a7d82, F.METAL);
  // the helipad
  city.groundRect(-331, 1531, -313, 1549, 0.018, 0x3a3d42);
  city.groundRect(-325, 1535, -324, 1545, 0.022, 0xffffff); city.groundRect(-320, 1535, -319, 1545, 0.022, 0xffffff); city.groundRect(-324, 1539.5, -320, 1540.5, 0.022, 0xffffff);
  for (const [x, z] of [[-331, 1531], [-313, 1531], [-331, 1549], [-313, 1549]]) d.box(x, 0, z, 0.3, 0.25, 0.3, 0x3dff8b, F.EMIT);
  // shipping containers (cover), cooling units, a comms mast, two guard towers, floodlights
  const container = (x0, z0, x1, z1, c) => { b.boxMM(x0, 0, z0, x1, 2.6, z1, c, F.METAL); const lx = x1 - x0 > z1 - z0; for (let t = (lx ? x0 : z0) + 0.4; t < (lx ? x1 : z1); t += 0.5) d.boxMM(lx ? t : x0 - 0.04, 0.1, lx ? z0 - 0.04 : t, lx ? t + 0.12 : x1 + 0.04, 2.5, lx ? z1 + 0.04 : t + 0.12, c, F.METAL); col(x0, z0, x1, z1, 2.6); };
  container(-332, 1584, -320, 1586.4, 0x1d4f8a); container(-292, 1574, -280, 1576.4, 0xd2641e); container(-262.4, 1540, -260, 1552, 0x6a6f76);
  for (const x of [-268, -261, -254]) { b.box(x, 0, 1572, 3, 2.4, 3, 0xbfc3c8, F.METAL); d.cyl(x, 2.4, 1572, 1.1, 0.12, 12, 0x2a2a2a); col(x - 1.5, 1570.5, x + 1.5, 1573.5, 2.5); }
  {
    const mx = -262, mz = 1526, H = 32;
    for (const [ox, oz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) d.push(new THREE.Matrix4().makeTranslation(mx + ox * 1.3, 0, mz + oz * 1.3)), d.box(0, 0, 0, 0.18, H, 0.18, 0xc8c8c8, F.METAL), d.pop();
    for (let y = 3; y < H; y += 3) { d.boxMM(mx - 1.3, y, mz - 1.35, mx + 1.3, y + 0.1, mz - 1.25, 0xc8c8c8, F.METAL); d.boxMM(mx - 1.3, y, mz + 1.25, mx + 1.3, y + 0.1, mz + 1.35, 0xc8c8c8, F.METAL); d.boxMM(mx - 1.35, y, mz - 1.3, mx - 1.25, y + 0.1, mz + 1.3, 0xc8c8c8, F.METAL); d.boxMM(mx + 1.25, y, mz - 1.3, mx + 1.35, y + 0.1, mz + 1.3, 0xc8c8c8, F.METAL); }
    d.box(mx, H, mz, 0.5, 0.5, 0.5, 0xff2020, F.EMIT);
    for (const y of [12, 20, 27]) d.cyl(mx + 1.4, y, mz, 0.7, 0.2, 10, 0xe8e8e8, F.METAL, 'x');
    col(mx - 1.5, mz - 1.5, mx + 1.5, mz + 1.5, H);
  }
  for (const [tx, tz] of [[-345, 1523], [-255, 1597]]) {
    for (const [ox, oz] of [[-1.6, -1.6], [1.6, -1.6], [1.6, 1.6], [-1.6, 1.6]]) { b.box(tx + ox, 0, tz + oz, 0.3, 6, 0.3, 0x6a6f76, F.METAL); col(tx + ox - 0.2, tz + oz - 0.2, tx + ox + 0.2, tz + oz + 0.2, 6); }
    b.box(tx, 6, tz, 4, 0.3, 4, 0x5a5d62); b.box(tx, 6.3, tz - 1.9, 4, 1.1, 0.2, 0x4a4d52); b.box(tx, 6.3, tz + 1.9, 4, 1.1, 0.2, 0x4a4d52); b.box(tx - 1.9, 6.3, tz, 0.2, 1.1, 4, 0x4a4d52); b.box(tx + 1.9, 6.3, tz, 0.2, 1.1, 4, 0x4a4d52);
    for (const [ox, oz] of [[-1.8, -1.8], [1.8, -1.8], [1.8, 1.8], [-1.8, 1.8]]) d.box(tx + ox, 7.4, tz + oz, 0.12, 1.3, 0.12, 0x6a6f76, F.METAL);
    b.box(tx, 8.7, tz, 4.6, 0.25, 4.6, DARK);
    d.box(tx, 7.6, tz, 0.6, 0.4, 0.6, 0xfff2cc, F.EMIT);
  }
  for (const [x, z] of [[-340, 1600], [-251, 1560], [-300, 1519], [-345, 1575]]) { d.box(x, 0, z, 0.22, 8, 0.22, 0x6a6f76, F.METAL); d.box(x, 8, z, 1.2, 0.4, 0.6, 0xfff2cc, F.EMIT, { bottom: true }); col(x - 0.15, z - 0.15, x + 0.15, z + 0.15, 8, 'pole'); }
}

// guard posts for the fight outside (x, z, yaw)
export const VOSS_GUARDS = [
  [-342, 1553, -Math.PI / 2], [-342, 1567, -Math.PI / 2], [-326, 1581, -Math.PI / 2], [-317, 1546, -Math.PI / 2],
  [-305, 1566, -Math.PI / 2], [-286, 1571, 0], [-266, 1547, -Math.PI / 2], [-258, 1590, Math.PI],
];

// ------------------------------------------------------------------ glow + screen materials (Ultra-aware)
export function glowMat(hex, { transparent = false, additive = false } = {}) {
  return new THREE.ShaderMaterial({
    defines: G.R.ultra ? { ULTRA: 1 } : {},
    uniforms: { uCol: { value: new THREE.Color(hex) }, uAmt: { value: 1 }, uAlpha: { value: 1 } },
    vertexShader: 'varying vec3 vN; varying vec3 vP; void main(){ vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vP = mv.xyz; gl_Position = projectionMatrix * mv; }',
    fragmentShader: `uniform vec3 uCol; uniform float uAmt; uniform float uAlpha; varying vec3 vN; varying vec3 vP;
      void main(){ float rim = 1.0 - abs(dot(normalize(vN), normalize(-vP)));
        vec3 c = uCol * uAmt * (0.75 + 0.5 * rim);
        #ifdef ULTRA
          c = pow(max(c, 0.0), vec3(2.2)) * 3.0;
        #endif
        gl_FragColor = vec4(c, uAlpha * (0.3 + 0.7 * rim)); }`,
    transparent, depthWrite: !transparent, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, side: transparent ? THREE.DoubleSide : THREE.FrontSide,
  });
}
// a screen showing LUMEN's live canvas (billboards.js); uOn 0 = off, 0..1 = switching on (static), 1 = on
export function screenMat(tex) {
  return new THREE.ShaderMaterial({
    defines: G.R.ultra ? { ULTRA: 1 } : {},
    uniforms: { uAi: { value: tex }, uOn: { value: 0 }, uTime: U.uTime, uBroken: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D uAi; uniform float uOn; uniform float uTime; uniform float uBroken; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main(){
        vec3 off = vec3(0.025, 0.03, 0.035) + 0.04 * smoothstep(0.2, 1.0, vUv.y + vUv.x * 0.3);
        vec3 img = texture2D(uAi, vUv).rgb * (0.9 + 0.1 * sin(vUv.y * 300.0));
        float n = h(floor(vUv * vec2(48.0, 20.0)) + floor(uTime * 24.0));
        float m = smoothstep(0.35, 1.0, uOn);
        vec3 c = uOn > 0.02 ? mix(vec3(n * 0.7), img, m) : off;
        if (uBroken > 0.5) { vec2 q = vUv - vec2(0.42, 0.55); float a = atan(q.y, q.x); float cr = step(0.93, fract(a * 2.2 + length(q) * 3.0)) * step(length(q), 0.6);
          c = off * 0.7 + vec3(0.25) * cr; }
        #ifdef ULTRA
          c = pow(c, vec3(2.2)) * (1.0 + 1.6 * m);
        #endif
        gl_FragColor = vec4(c, 1.0); }`,
  });
}

// ------------------------------------------------------------------ the bunker
const wx = (L, x) => L.ox + x, wz = (L, z) => L.oz + z;
function buildLevel(lv) {
  const L = lv.L, P = lv.pts;
  shell(lv);
  // ---- the atrium (z 30..60): polished floor, the company on the walls, reception off to the side
  box(lv, -22, 30.2, 22, 60, 0.02, 0.03, 0xd8d6d0);
  for (let x = -20; x <= 20; x += 5) box(lv, x - 0.04, 30.2, x + 0.04, 60, 0.03, 0.035, 0xb8b6b0);
  door(lv, 0, 59.95, 'N', '↑ SURFACE', STEEL);
  solid(lv, -17, 40, -8, 41.6, 1.1, DARK); box(lv, -17.1, 39.9, -7.9, 41.7, 1.1, 1.16, VIOLET, F.EMIT);
  sign(lv, 'VOSS DYNAMICS', -21.9, 3.0, 46, 'E', 12, 0xffffff, 0x0d1020, 1.3);
  sign(lv, 'THE CITY THAT THINKS FOR YOU', 21.9, 3.3, 46, 'W', 13, VIOLET, 0x0d1020, 0.8);
  for (const [x, z] of [[-19, 57], [19, 57], [-19, 33], [19, 33]]) { solid(lv, x - 1.2, z - 1.2, x + 1.2, z + 1.2, 0.7, 0x2a2d33); box(lv, x - 1.0, z - 1.0, x + 1.0, z + 1.0, 0.7, 2.1, 0x2f7d36); }
  for (const z of [50, 37]) { solid(lv, 12, z, 18, z + 0.8, 0.5, 0x4a4f56); }
  door(lv, -21.95, 36, 'E', 'PRIVATE', 0x2a2d33);
  // the wall to the corridor: the blast-door opening, a hazard frame, the TV LUMEN takes over
  wall(lv, -22, 29.8, -2.6, 30.2); wall(lv, 2.6, 29.8, 22, 30.2);
  box(lv, -2.6, 29.8, 2.6, 30.2, 4.4, L.H, L.wall);
  for (let k = 0; k < 10; k++) box(lv, -2.6 + k * 0.52, 30.2, -2.6 + (k + 1) * 0.52, 30.26, 4.4, 4.75, k % 2 ? 0x111111 : YEL, F.EMIT);
  for (const s of [-1, 1]) box(lv, s * 2.6 - 0.25, 30.2, s * 2.6 + 0.25, 30.3, 0, 4.4, YEL, F.EMIT);
  box(lv, 4.5, 30.2, 11.9, 30.32, 1.6, 4.7, 0x0b0c0f);
  // ---- the corridor (z 18..30)
  wall(lv, -2.8, 18, -2.6, 29.8); wall(lv, 2.6, 18, 2.8, 29.8);
  box(lv, -2.6, 18, 2.6, 29.8, 0.02, 0.03, 0x34373c);
  for (let z = 19; z < 29.5; z += 2) { box(lv, -2.58, z, -2.55, z + 1, 0.2, 0.3, VIOLET, F.EMIT); box(lv, 2.55, z, 2.58, z + 1, 0.2, 0.3, VIOLET, F.EMIT); }
  // ---- the camera hall (z -24..18): rack rows for cover, pillars, the security door
  wall(lv, -22, 17.8, -2.8, 18.2); wall(lv, 2.8, 17.8, 22, 18.2);
  for (const x of [-15, -8.5, 8.5, 15]) for (const [z0, z1] of [[-19, -5.5], [-1.5, 12]]) {
    solid(lv, x - 0.6, z0, x + 0.6, z1, 2.4, 0x1c1d21);
    for (let z = z0 + 0.3; z < z1 - 0.3; z += 0.9) for (let y = 0.4; y < 2.2; y += 0.45) { const c = ((z * 7 + y * 13) | 0) % 3 ? 0x3dff8b : 0x29a3ff; box(lv, x - 0.62, z, x - 0.6, z + 0.1, y, y + 0.06, c, F.EMIT); box(lv, x + 0.6, z, x + 0.62, z + 0.1, y, y + 0.06, c, F.EMIT); }
  }
  for (const [x, z] of [[-4.5, 6], [4.5, 6], [-4.5, -10], [4.5, -10]]) solid(lv, x - 0.4, z - 0.4, x + 0.4, z + 0.4, L.H, 0x7a7f86);
  door(lv, 21.95, 0, 'W', 'SECURITY', 0x4a4f56);
  box(lv, -3.2, -18, 3.2, 16, 0.02, 0.03, 0x2a2d33);
  // the server-room wall + door frame
  wall(lv, -22, -24.2, -3.2, -23.8); wall(lv, 3.2, -24.2, 22, -23.8);
  box(lv, -3.2, -24.2, 3.2, -23.8, 4.2, L.H, L.wall);
  for (const s of [-1, 1]) box(lv, s * 3.2 - 0.2, -23.7, s * 3.2 + 0.2, -23.6, 0, 4.2, RED, F.EMIT);
  sign(lv, 'CORE · AUTHORIZED PERSONNEL', 0, 4.4, -23.7, 'S', 6, 0xffffff, 0x3a0a12, 0.55);
  // ---- the server room (z -60..-24): racks down both sides, the core, the terminal, the big screen
  box(lv, -22, -60, 22, -24.2, 0.02, 0.03, 0x15171b);
  for (let z = -58; z < -26; z += 4) box(lv, -18, z, 18, z + 0.06, 0.03, 0.035, 0x1d4f8a, F.EMIT);
  for (const s of [-1, 1]) {
    for (const [z0, z1] of [[-58, -47], [-41, -33]]) {
      solid(lv, s * 19 - 0.8, z0, s * 19 + 0.8, z1, 2.8, 0x1c1d21);
      for (let z = z0 + 0.4; z < z1 - 0.4; z += 0.8) for (let y = 0.3; y < 2.6; y += 0.5) box(lv, s * 19 - s * 0.82, z, s * 19 - s * 0.8, z + 0.1, y, y + 0.06, ((z * 3 + y * 7) | 0) % 2 ? 0xff2a4a : 0x29f0ff, F.EMIT);
    }
  }
  lv.b.push(new THREE.Matrix4().makeTranslation(wx(L, 0), 0, wz(L, -46)));
  lv.b.cyl(0, 0, 0, 3.4, 0.5, 24, 0x2a2d33, F.METAL); lv.b.cyl(0, 0.5, 0, 2.5, 0.1, 24, RED, F.EMIT);
  lv.b.cyl(0, L.H - 0.6, 0, 3.0, 0.6, 24, 0x2a2d33, F.METAL);
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; lv.b.box(Math.cos(a) * 2.75, 0.5, Math.sin(a) * 2.75, 0.18, L.H - 1.1, 0.18, 0x8a8f96, F.METAL); }
  lv.b.pop();
  G.city.collider(wx(L, -2.9), wz(L, -48.9), wx(L, 2.9), wz(L, -43.1), L.H, 'wall', -1);
  solid(lv, -2.4, -38.7, 2.4, -37.7, 1.0, DARK); box(lv, -2.5, -38.8, 2.5, -37.6, 1.0, 1.05, VIOLET, F.EMIT);
  box(lv, -0.1, -38.5, 0.1, -38.3, 1.05, 1.3, STEEL, F.METAL);
  box(lv, -5.4, -59.95, 5.4, -59.8, 0.7, 5.0, 0x0b0c0f);
  // the four coolant breakers (west wall / east wall), a panel each
  P.breakers = [];
  for (const [x, z, s] of [[-21.8, -28.5, 1], [-21.8, -44, 1], [21.8, -28.5, -1], [21.8, -44, -1]]) {
    box(lv, x - 0.2, z - 0.9, x + 0.2, z + 0.9, 0.8, 2.6, 0x4a4f56, F.METAL);
    box(lv, x + s * 0.2, z - 0.7, x + s * 0.24, z + 0.7, 1.0, 2.4, 0x2a2d33, F.METAL);
    P.breakers.push({ x: wx(L, x + s * 0.3), z: wz(L, z), s, at: toW(L, x + s * 1.3, z) });
  }
  for (const [x, z] of [[-12, 52], [12, 52], [0, 44], [-12, 36], [12, 36], [0, 24], [-14, 10], [0, 10], [14, 10], [-14, -6], [0, -6], [14, -6], [-14, -18], [0, -18], [14, -18], [-12, -30], [12, -30], [-12, -54], [12, -54], [0, -56]]) lamp(lv, x, z);
  // ---- points
  P.fromSurface = { x: wx(L, 0), z: wz(L, 56.8), yaw: Math.PI };
  P.lift = toW(L, 0, 58.6);
  P.privateDoor = toW(L, -21, 36);
  P.blast = { x: wx(L, 0), z: wz(L, 30) };
  P.tv = { x: wx(L, 8.2), y: 3.15, z: wz(L, 30.34) };
  P.cams = [
    { x: wx(L, -4.5), z: wz(L, 6.45), y: 4.4, yaw: 0, sweep: 0.75 },
    { x: wx(L, 0), z: wz(L, -23.4), y: 4.6, yaw: 0, sweep: 0.6 },
    { x: wx(L, -21.4), z: wz(L, 0), y: 4.4, yaw: Math.PI / 2, sweep: 0.5 },
    { x: wx(L, 21.4), z: wz(L, -12), y: 4.4, yaw: -Math.PI / 2, sweep: 0.5 },
    { x: wx(L, 4.5), z: wz(L, -10.45), y: 4.4, yaw: Math.PI, sweep: 0.7 },
    { x: wx(L, 21.4), z: wz(L, 14), y: 4.4, yaw: -Math.PI / 2 - 0.5, sweep: 0.4 },
  ];
  P.hall = rect(L, -22, -24, 22, 18);
  P.corridor = rect(L, -2.6, 18, 2.6, 30);
  P.security = toW(L, 19.6, 0);
  P.serverDoor = { x: wx(L, 0), z: wz(L, -24) };
  P.serverRoom = rect(L, -22, -60, 22, -24.2);
  P.core = { x: wx(L, 0), y: 2.6, z: wz(L, -46) };
  P.terminal = { x: wx(L, 0), z: wz(L, -36.7), yaw: Math.PI };
  P.monitor = { x: wx(L, 0), y: 1.72, z: wz(L, -38.35) };
  P.wallScreen = { x: wx(L, 0), y: 2.85, z: wz(L, -59.78) };
  P.atriumMid = toW(L, 0, 45);
}

export function buildVossBunker(scene, aiTex) {
  const L = VLEVEL;
  const lv = { L, id: L.id, name: L.label, b: new GeoBuilder(), pts: {}, lights: [], camMax: L.camMax };
  buildLevel(lv);
  const mesh = new THREE.Mesh(lv.b.build(), MAT.city);
  mesh.matrixAutoUpdate = false; mesh.updateMatrix(); mesh.receiveShadow = true; mesh.visible = false;
  scene.add(mesh);
  lv.mesh = mesh; lv.b = null;
  const P = lv.pts, parts = [];
  const add = (m) => { m.visible = false; scene.add(m); parts.push(m); return m; };
  // the blast door: hangs in the ceiling, slams down, gets knocked flat (pivot = its bottom north edge)
  {
    const db = new GeoBuilder();
    db.boxMM(-2.6, 0, 0, 2.6, 4.4, 0.5, 0x5a5f66, F.METAL);
    for (let k = 0; k < 9; k++) { const x0 = -2.4 + k * 0.53; db.boxMM(x0, 0.2, 0.5, x0 + 0.26, 4.2, 0.53, k % 2 ? 0x111111 : YEL, F.EMIT); }
    db.boxMM(-2.2, 2.0, 0.53, 2.2, 2.4, 0.56, 0x2a2d33, F.METAL);
    const m = add(new THREE.Mesh(db.build(), MAT.lite));
    m.position.set(P.blast.x, 4.4, P.blast.z - 0.25);
    lv.blast = { m, col: null, state: 'open', hp: 0, fall: 0 };
  }
  // the server-room door (slides up into the ceiling)
  {
    const db = new GeoBuilder();
    db.boxMM(-3.2, 0, -0.2, 3.2, 4.2, 0.2, 0x3a3d42, F.METAL);
    db.boxMM(-0.05, 0.2, 0.2, 0.05, 4.0, 0.24, RED, F.EMIT);
    const m = add(new THREE.Mesh(db.build(), MAT.lite));
    m.position.set(P.serverDoor.x, 0, P.serverDoor.z);
    lv.sdoor = { m, col: null, open: 0, want: 0 };
  }
  // the cameras: separate so they can be shot down; each with a faint red view cone
  {
    const cb = new GeoBuilder();
    cb.box(0, -0.06, -0.3, 0.12, 0.12, 0.3, 0x8a8f96, F.METAL);
    cb.box(0, -0.14, 0.12, 0.26, 0.26, 0.5, 0xe8e8e8); cb.box(0, -0.08, 0.38, 0.14, 0.14, 0.04, 0x111111); cb.box(0.08, 0.04, 0.37, 0.05, 0.05, 0.05, 0xff2020, F.EMIT);
    const cg = cb.build();
    const coneG = new THREE.ConeGeometry(Math.tan(0.5) * 9, 9, 18, 1, true);
    coneG.translate(0, -4.5, 0); coneG.rotateX(-Math.PI / 2); // apex at the lens, opening along +z
    const coneM = glowMat(0xff2a3a, { transparent: true, additive: true });
    coneM.uniforms.uAlpha.value = G.R.ultra ? 0.028 : 0.085; // Ultra: emissive x3 + bloom, so much fainter
    lv.cams = P.cams.map((c) => {
      const g = new THREE.Group(), body = new THREE.Mesh(cg, MAT.lite), cone = new THREE.Mesh(coneG, coneM);
      g.add(body, cone); g.position.set(c.x, c.y, c.z); g.rotation.order = 'YXZ'; g.rotation.y = c.yaw;
      add(g);
      return Object.assign({}, c, { g, body, cone, dead: false, hp: 40, curYaw: c.yaw });
    });
  }
  // the TV, the terminal monitor, the big wall screen: all show LUMEN's live canvas
  const screen = (w, h, p, yaw) => { const m = add(new THREE.Mesh(new THREE.PlaneGeometry(w, h), screenMat(aiTex))); m.position.set(p.x, p.y, p.z); m.rotation.y = yaw; return m; };
  lv.tv = screen(7.2, 2.8, P.tv, 0);
  lv.monitor = screen(1.9, 0.74, P.monitor, 0);
  lv.wallScreen = screen(10.4, 4.05, P.wallScreen, 0);
  // the core: a glowing column inside glass, and a shield around it
  {
    const C = P.core;
    lv.coreCol = add(new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, L.H - 1.2, 20, 1, false), glowMat(0xff2a4a)));
    lv.coreCol.position.set(C.x, 0.6 + (L.H - 1.2) / 2, C.z);
    const glassM = glowMat(0x9fd8ff, { transparent: true }); glassM.uniforms.uAlpha.value = 0.22;
    lv.coreGlass = add(new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.5, L.H - 1.2, 28, 1, true), glassM));
    lv.coreGlass.position.copy(lv.coreCol.position);
    const shM = glowMat(0x29f0ff, { transparent: true, additive: true }); shM.uniforms.uAlpha.value = 0.35;
    lv.shield = add(new THREE.Mesh(new THREE.CylinderGeometry(2.95, 2.95, L.H - 1.0, 28, 1, true), shM));
    lv.shield.position.copy(lv.coreCol.position);
  }
  // breakers: a lever + a lamp each
  {
    const lb = new GeoBuilder();
    lb.box(0, -0.05, 0, 0.12, 0.7, 0.12, 0xc8c8c8, F.METAL); lb.box(0, 0.6, 0, 0.3, 0.14, 0.14, 0x111111);
    const lg = lb.build();
    lv.breakers = P.breakers.map((bk) => {
      const lever = add(new THREE.Mesh(lg, MAT.lite));
      lever.position.set(bk.x, 1.5, bk.z); lever.rotation.z = -bk.s * 0.5;
      const lamp = add(new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8), glowMat(0xffffff)));
      lamp.position.set(bk.x + bk.s * 0.05, 2.25, bk.z);
      return Object.assign(bk, { lever, lamp, pulled: false, color: null });
    });
  }
  lv.parts = parts;
  return lv;
}

export function showVossBunker(lv, on) {
  lv.mesh.visible = on;
  for (const m of lv.parts) m.visible = on;
  if (on) {
    lv.blast.m.visible = true;
    for (const c of lv.cams) c.g.visible = true;
  }
}
