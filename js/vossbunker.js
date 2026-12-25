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
import * as FN from './furniture.js';
import * as K from './inkit.js';

export const VLEVEL = { id: 'V9', label: 'Voss Dynamics · Site 9', ox: 12000, oz: 0, W: 44, D: 120, H: 5.6, floor: 0x3a3d46, ff: F.STONE, wall: 0xc4c6d0, wf: F.STUCCO, ceil: 0x33353e, lc: 0xeef0ff, camMax: 3.4, mood: { sky: 0xdfe2ff, amb: 1.2, lamp: 0xe6e8ff, pow: 1.2, tint: [0.95, 0.97, 1.05] } };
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
    if (city.q.ultra) d.boxMM(ax, 0.1, az, bx, 3.0, bz, 0x9aa0a6, F.GLASS); for (const y of [0.3, 0.8, 1.3, 1.8, 2.3, 2.8]) d.boxMM(Math.min(x0, x1) - 0.012, y, Math.min(z0, z1) - 0.012, Math.max(x0, x1) + 0.012, y + 0.024, Math.max(z0, z1) + 0.012, 0x9aa0a6, F.METAL);
    d.boxMM(ax, 3.2, az, bx, 3.28, bz, 0x2a2a2a);
    city.collider(ax - 0.1, az - 0.1, bx + 0.1, bz + 0.1, 3.4).climb = true;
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
  const L = lv.L, P = lv.pts, PI = Math.PI;
  const col = (x0, z0, x1, z1, h) => G.city.collider(wx(L, Math.min(x0, x1)), wz(L, Math.min(z0, z1)), wx(L, Math.max(x0, x1)), wz(L, Math.max(z0, z1)), h, 'wall', -1);
  shell(lv);
  // structure: atrium | corridor | camera hall | server room
  wall(lv, -22, 29.8, -2.6, 30.2); wall(lv, 2.6, 29.8, 22, 30.2); box(lv, -2.6, 29.8, 2.6, 30.2, 4.4, L.H, L.wall, L.wf, { bottom: true });
  wall(lv, -2.8, 18, -2.6, 29.8); wall(lv, 2.6, 18, 2.8, 29.8); wall(lv, -22, 17.8, -2.8, 18.2); wall(lv, 2.8, 17.8, 22, 18.2);
  wall(lv, -22, -24.2, -3.2, -23.8); wall(lv, 3.2, -24.2, 22, -23.8); box(lv, -3.2, -24.2, 3.2, -23.8, 4.2, L.H, L.wall, L.wf, { bottom: true });
  col(-17, 40, -8, 41.6, 1.1); for (const [x, z] of [[-19, 57], [19, 57], [-19, 33], [19, 33]]) col(x - 1.2, z - 1.2, x + 1.2, z + 1.2, 0.7); for (const z of [50, 37]) col(12, z - 0.2, 18, z + 0.8, 0.5);
  for (const x of [-15, -8.5, 8.5, 15]) for (const [z0, z1] of [[-19, -5.5], [-1.5, 12]]) col(x - 0.6, z0, x + 0.6, z1, 2.4); for (const [x, z] of [[-4.5, 6], [4.5, 6], [-4.5, -10], [4.5, -10]]) col(x - 0.4, z - 0.4, x + 0.4, z + 0.4, L.H);
  for (const s of [-1, 1]) for (const [z0, z1] of [[-58, -47], [-41, -33]]) col(s * 19 - 0.8, z0, s * 19 + 0.8, z1, 2.8); col(-2.9, -48.9, 2.9, -43.1, L.H); col(-2.4, -38.7, 2.4, -37.7, 1.0);
  K.inLevel(lv, (b) => {
    const H = L.H, INK = 0x1a1d28, VI = VIOLET, WH = 0xe4e4ec, circ = (cx, cz, r, w, y, c, y1 = y + 0.12, n = 48) => { for (let k = 0; k < n; k++) { const a = k / n * PI * 2, e = (k + 1) / n * PI * 2, p = (q, R, yy) => [cx + Math.cos(q) * R, yy, cz + Math.sin(q) * R]; b.quad(p(a, r, y), p(a, r + w, y), p(e, r + w, y), p(e, r, y), c, F.EMIT); b.quad(p(e, r + w, y1), p(e, r + w, y), p(a, r + w, y), p(a, r + w, y1), WH, F.METAL); b.quad(p(a, r, y1), p(a, r, y), p(e, r, y), p(e, r, y1), WH, F.METAL); } };
    // ---- the atrium: white terrazzo with a dark circle, floating rings of light, a wall that breathes violet
    K.floor(b, -22, 30.2, 22, 60, 0.024, 0xdadae2, F.STONE); for (let x = -16.5; x <= 16.5; x += 5.5) K.floor(b, x - 0.03, 30.2, x + 0.03, 60, 0.03, 0xa8a8b8, F.METAL); for (let z = 35; z < 60; z += 5) K.floor(b, -22, z - 0.03, 22, z + 0.03, 0.03, 0xa8a8b8, F.METAL); for (const [r, c] of [[6.2, INK], [5.9, 0xdadae2], [5.0, 0x5a5f9a], [4.86, 0xdadae2], [2.2, INK]]) K.disc(b, 0, 0.034 + (6.2 - r) * 0.002, 45, r, c, F.STONE, 56); circ(0, 45, 3.2, 0.16, 4.7, 0xe8e8ff); circ(0, 45, 5.0, 0.16, 4.3, 0xc4c8ff); circ(0, 45, 6.8, 0.16, 4.9, 0xe8e8ff);
    // the city that thinks for you: a glowing model under glass in the middle
    b.cyl(0, 0, 45, 1.5, 0.7, 40, INK, F.METAL); b.cyl(0, 0.7, 45, 1.62, 0.08, 40, WH, F.METAL); b.cyl(0, 0.1, 45, 1.52, 0.05, 40, VI, F.EMIT); col(-1.4, 43.6, 1.4, 46.4, 0.8); for (let i = 0; i < 46; i++) { const a = i * 2.4, r = 0.18 + (i % 23) / 23 * 1.2, h = 0.1 + ((i * 29) % 11) / 11 * (1.5 - r) * 0.7; b.boxMM(Math.cos(a) * r - 0.06, 0.78, 45 + Math.sin(a) * r - 0.06, Math.cos(a) * r + 0.06, 0.78 + h, 45 + Math.sin(a) * r + 0.06, i % 7 ? 0x4a55c8 : 0xc86ae0, F.EMIT); } K.glass(b, -1.1, 0.78, 43.9, 1.1, 2.0, 46.1);
    for (const s of [-1, 1]) K.onWall(b, s * 22, 45, -s * PI / 2, () => { b.boxMM(-14.8, 0, 0, 14.8, H, 0.05, WH, F.STUCCO); for (let k = 0; k < 13; k++) { const x = -14.4 + k * 2.4; FN.rbox(b, x - 0.16, 0, 0.02, x + 0.16, H, 0.4, 0.05, WH, F.STUCCO); if (k < 12) b.boxMM(x + 0.3, 0.12, 0.05, x + 2.1, 0.18, 0.08, VI, F.EMIT); } b.boxMM(-10, 2.4, 0.4, 10, 4.5, 0.5, INK, F.METAL); K.word(b, s < 0 ? 'VOSS DYNAMICS' : 'THE CITY THAT THINKS FOR YOU', 0, 3.1, 0.52, 18.6, s < 0 ? 0.95 : 0.7, s < 0 ? 0xffffff : 0xa8b0ff, true, 1); });
    FN.rbox(b, -17, 0, 40, -8, 1.02, 41.6, 0.16, 0xf0f0f6, F.STONE); FN.rbox(b, -17.15, 1.02, 39.85, -7.85, 1.1, 41.75, 0.03, INK, F.METAL); b.boxMM(-16.9, 0.05, 41.6, -8.1, 0.12, 41.66, VI, F.EMIT); for (const x of [-15, -12.5, -10]) { FN.at(b, x, 1.1, 40.5, 0, () => K.monitor(b, 0, 0.1, 0, 0.55, 0.34, x)); FN.officeChair(b, x, 0, 39.1, 0, 0x3a3f5a); }
    for (const [x, z] of [[-19, 57], [19, 57], [-19, 33], [19, 33]]) K.planter(b, x, z, 2.4, 0.7, 0xe4e4ec, 3); for (const [z, a] of [[50, PI], [37, 0]]) { FN.sofa(b, 15, 0, z + 0.3, a, { w: 5.4, col: 0x4a5080, pillow: 0xc8caff }); FN.table(b, 15, 0, z + (a ? -1.4 : 2), 0, { round: true, w: 1.1, h: 0.4, col: INK }); } FN.rug(b, 15, 0.04, 43.8, 0, 7, 9.6, 0x3a3f5a, 0x6a70a8);
    // the wall to the corridor: the blast-door opening in a hazard frame, the TV LUMEN takes over
    K.onWall(b, 0, 30.2, 0, () => { for (const s of [-1, 1]) { FN.rbox(b, s * 2.95 - 0.35, 0, 0, s * 2.95 + 0.35, 4.8, 0.3, 0.05, 0x3a3d48, F.METAL); for (let k = 0; k < 9; k++) b.quad([s * 2.95 - 0.33, 0.1 + k * 0.52, 0.31], [s * 2.95 + 0.33, 0.3 + k * 0.52, 0.31], [s * 2.95 + 0.33, 0.55 + k * 0.52, 0.31], [s * 2.95 - 0.33, 0.35 + k * 0.52, 0.31], YEL); b.boxMM(s * 2.62 - 0.03, 0, 0.1, s * 2.62 + 0.03, 4.4, 0.32, 0xffcf5a, F.EMIT); } FN.rbox(b, -3.3, 4.4, 0, 3.3, 5.1, 0.3, 0.05, 0x3a3d48, F.METAL); K.word(b, 'SITE 9', 0, 4.58, 0.31, 3, 0.34, 0xffffff, true, 1); FN.rbox(b, 4.35, 1.45, 0, 12.05, 4.85, 0.1, 0.05, INK, F.METAL); b.boxMM(-12, 0.8, 0, -4, 4.6, 0.04, INK, F.METAL); for (let k = 0; k < 24; k++) { const h = 0.4 + ((k * 37) % 13) / 13 * 2.6; b.boxMM(-11.7 + k * 0.32, 1.1, 0.04, -11.5 + k * 0.32, 1.1 + h, 0.06, k % 5 ? 0x5560d8 : 0xb04ae0, F.EMIT); } });
    // ---- the corridor: ribs of light like a throat
    K.floor(b, -2.6, 18, 2.6, 30.2, 0.026, INK, F.STONE); K.floor(b, -1.1, 18, 1.1, 30.2, 0.03, 0x4a4f66, F.METAL); for (let z = 19; z < 29.8; z += 1.8) { for (const s of [-1, 1]) { b.boxMM(s * 2.6 - (s > 0 ? 0.35 : 0), 0, z - 0.16, s * 2.6 + (s > 0 ? 0 : 0.35), 4.3, z + 0.16, 0x4a4f66, F.METAL); b.boxMM(s * 2.23 - 0.02, 0.1, z - 0.05, s * 2.23 + 0.02, 4.0, z + 0.05, 0xb4baff, F.EMIT); } b.boxMM(-2.6, 4.0, z - 0.16, 2.6, 4.36, z + 0.16, 0x4a4f66, F.METAL, { bottom: true }); b.boxMM(-2.2, 3.97, z - 0.05, 2.2, 4.0, z + 0.05, 0xb4baff, F.EMIT, { bottom: true }); }
    // ---- the camera hall: black cabinets in rows, blue floor lines, cable bridges, cold mist light
    K.checker(b, -22, -23.8, 22, 17.8, 1.2, 0x4a4e5c, 0x434755, F.METAL, 0.024); K.floor(b, -3.2, -18, 3.2, 16, 0.03, 0x2a2d3a, F.RUBBER); for (const x of [-3.3, 3.2]) K.floor(b, x, -18, x + 0.1, 16, 0.034, 0x5fb0ff, F.EMIT); for (const x of [-15, -8.5, 8.5, 15]) for (const [z0, z1] of [[-19, -5.5], [-1.5, 12]]) { K.rackRow(b, x, z0, z1, 1.2, 2.4, 0x3dff8b, 0x29a3ff, x | 0); K.tray(b, 'z', z0, z1, 3.4, x); for (const z of [z0 + 0.5, z1 - 0.5]) b.boxMM(x - 0.03, 2.4, z - 0.03, x + 0.03, 3.4, z + 0.03, 0x8a9096, F.METAL); }
    for (const [x, z] of [[-4.5, 6], [4.5, 6], [-4.5, -10], [4.5, -10]]) { FN.rbox(b, x - 0.4, 0, z - 0.4, x + 0.4, H, z + 0.4, 0.08, 0x9a9caa, F.STUCCO); b.boxMM(x - 0.42, 0.9, z - 0.42, x + 0.42, 1.0, z + 0.42, VI, F.EMIT); b.boxMM(x - 0.44, 0, z - 0.44, x + 0.44, 0.3, z + 0.44, INK, F.METAL); } for (const z of [-15, -3, 9]) K.duct(b, 'x', -21.6, 21.6, 4.5, z, 1.0, 0.6, 0x8a8fa0); for (const z of [-20, 15]) K.pipe(b, 'x', -21.6, 21.6, 5.0, z, 0.14, 0x4a7ac8);
    for (const [x, a] of [[-22, PI / 2], [22, -PI / 2]]) K.onWall(b, x, -3, a, () => { b.boxMM(-20.6, 0, 0, 20.6, 1.0, 0.06, INK, F.METAL); b.boxMM(-20.6, 1.0, 0, 20.6, 1.06, 0.09, 0x5fb0ff, F.EMIT); for (const q of [-14, -7, 7, 14]) K.ventGrate(b, q, 2.6, 2.2, 1.0); }); K.onWall(b, 0, 17.8, PI, () => { for (const s of [-1, 1]) { FN.rbox(b, s * 3.1 - 0.3, 0, 0, s * 3.1 + 0.3, 4.6, 0.3, 0.05, 0x3a3d48, F.METAL); K.word(b, s > 0 ? 'HALL A' : 'HALL B', s * 9, 3.2, 0.03, 5, 1, 0x5a5f7a, false, 1); } });
    // the way into the core: a red-lit portal
    K.onWall(b, 0, -23.8, 0, () => { for (const s of [-1, 1]) { FN.rbox(b, s * 3.6 - 0.4, 0, 0, s * 3.6 + 0.4, 4.6, 0.4, 0.06, 0x2a2430, F.METAL); b.boxMM(s * 3.22 - 0.03, 0, 0.1, s * 3.22 + 0.03, 4.2, 0.42, RED, F.EMIT); } FN.rbox(b, -4, 4.2, 0, 4, 5.0, 0.4, 0.06, 0x2a2430, F.METAL); K.word(b, 'CORE · AUTHORIZED PERSONNEL', 0, 4.46, 0.41, 7, 0.28, 0xff9aa4); b.boxMM(-3.2, 4.16, 0.1, 3.2, 4.2, 0.42, RED, F.EMIT, { bottom: true }); for (const s of [-1, 1]) K.onWall(b, 0, 0, 0, () => K.panelBox(b, s * 6, 1.1, 1.2, 1.6, INK)); });
    // ---- the core: black mirror floor with a circuit running to the machine, cabinets, coolant pipes, the terminal
    K.floor(b, -22, -60, 22, -24.2, 0.024, 0x262a38, F.STONE); for (let k = 0; k < 14; k++) { const z = -58 + k * 2.3, s = k % 2 ? 1 : -1, x1 = 4 + (k * 5 % 7); K.floor(b, s > 0 ? 3.6 : -17.6, z, s > 0 ? 17.6 : -3.6, z + 0.05, 0.03, k % 3 ? 0x2a6ab8 : 0xb82a4a, F.EMIT); K.floor(b, s * x1 - 0.025, z, s * x1 + 0.025, z + 2.3, 0.03, 0x2a6ab8, F.EMIT); b.cyl(s * x1, 0.026, z, 0.14, 0.01, 14, 0x5fb0ff, F.EMIT); }
    for (const s of [-1, 1]) for (const [z0, z1] of [[-58, -47], [-41, -33]]) K.rackRow(b, s * 19, z0, z1, 1.6, 2.8, 0xff2a4a, 0x29f0ff, s); for (const s of [-1, 1]) { K.pipe(b, 'z', -59.6, -24.6, 3.9, s * 20.6, 0.22, 0x4a7ac8); K.pipe(b, 'z', -59.6, -24.6, 4.5, s * 20.6, 0.16, 0xc83a4a); } for (const z of [-54, -46, -38, -30]) b.boxMM(-22, H - 0.5, z - 0.25, 22, H, z + 0.25, 0x4a4f66, F.METAL, { bottom: true });
    for (const [y, r, h, c] of [[0, 3.5, 0.18, 0x3a3d48], [0.18, 3.2, 0.18, 0x4a4f66], [0.36, 2.9, 0.14, 0x3a3d48]]) b.cyl(0, y, -46, r, h, 48, c, F.METAL); b.cyl(0, 0.5, -46, 2.55, 0.1, 48, RED, F.EMIT); b.cyl(0, H - 0.6, -46, 3.0, 0.6, 48, 0x3a3d48, F.METAL); b.cyl(0, H - 0.66, -46, 2.6, 0.06, 48, RED, F.EMIT); for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2, X = Math.cos(a) * 2.8, Z = -46 + Math.sin(a) * 2.8; b.cyl(X, 0.5, Z, 0.09, H - 1.1, 12, 0xb4b9c0, F.METAL); b.push(new THREE.Matrix4().makeTranslation(X, H - 0.5, Z).multiply(new THREE.Matrix4().makeRotationY(-a))); b.boxMM(0, 0, -0.14, 5, 0.24, 0.14, 0x3a3d48, F.METAL, { bottom: true }); b.pop(); }
    FN.rbox(b, -2.4, 0, -38.7, 2.4, 0.95, -37.7, 0.08, INK, F.METAL); FN.rbox(b, -2.55, 0.95, -38.85, 2.55, 1.03, -37.55, 0.03, WH, F.METAL); b.boxMM(-2.3, 0.06, -37.7, 2.3, 0.12, -37.66, VI, F.EMIT); b.cyl(0, 1.03, -38.4, 0.05, 0.32, 12, STEEL, F.METAL); for (const x of [-1.5, 1.5]) b.quad([x - 0.5, 1.04, -37.75], [x + 0.5, 1.04, -37.75], [x + 0.5, 1.12, -38.3], [x - 0.5, 1.12, -38.3], 0x4a55c8, F.EMIT); K.onWall(b, 0, -60, 0, () => { FN.rbox(b, -5.7, 0.5, 0, 5.7, 5.2, 0.16, 0.08, INK, F.METAL); for (const s of [-1, 1]) for (let k = 0; k < 5; k++) b.boxMM(s * (7 + k * 2.6) - 0.05, 0.4, 0, s * (7 + k * 2.6) + 0.05, 5, 0.1, k % 2 ? RED : 0x5fb0ff, F.EMIT); });
  });
  door(lv, 0, 59.95, 'N', 'SURFACE', STEEL); door(lv, -21.55, 36, 'E', 'PRIVATE', 0x2a2d33); door(lv, 21.95, 0, 'W', 'SECURITY', 0x4a4f56);
  // the four coolant breakers (west wall / east wall), a panel each
  P.breakers = [];
  for (const [x, z, s] of [[-21.8, -28.5, 1], [-21.8, -44, 1], [21.8, -28.5, -1], [21.8, -44, -1]]) {
    FN.rbox(lv.b, wx(L, x - 0.2), 0.7, wz(L, z - 0.95), wx(L, x + 0.2), 2.7, wz(L, z + 0.95), 0.04, 0x6a6f80, F.METAL); box(lv, x + s * 0.2, z - 0.7, x + s * 0.24, z + 0.7, 1.0, 2.4, 0x1a1d28, F.METAL); box(lv, x + s * 0.2, z - 0.85, x + s * 0.23, z + 0.85, 0.78, 0.88, 0xffcf5a, F.EMIT);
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
  const lv = { L, id: L.id, name: L.label, b: K.begin(new GeoBuilder()), pts: {}, lights: [], camMax: L.camMax, mood: L.mood };
  buildLevel(lv);
  lv.mesh = K.finish(scene, lv.b); lv.b = null;
  const P = lv.pts, parts = [];
  const add = (m) => { m.visible = false; scene.add(m); parts.push(m); return m; };
  // the blast door: hangs in the ceiling, slams down, gets knocked flat (pivot = its bottom north edge)
  {
    const db = new GeoBuilder();
    FN.rbox(db, -2.6, 0, 0, 2.6, 4.4, 0.5, 0.06, 0x6a6f80, F.METAL);
    for (let k = 0; k < 9; k++) { const x0 = -2.4 + k * 0.53; db.boxMM(x0, 0.2, 0.5, x0 + 0.26, 4.2, 0.53, k % 2 ? 0x111111 : YEL, F.EMIT); }
    db.boxMM(-2.2, 2.0, 0.53, 2.2, 2.4, 0.56, 0x2a2d33, F.METAL);
    const m = add(new THREE.Mesh(db.build(), MAT.lite));
    m.position.set(P.blast.x, 4.4, P.blast.z - 0.25);
    lv.blast = { m, col: null, state: 'open', hp: 0, fall: 0 };
  }
  // the server-room door (slides up into the ceiling)
  {
    const db = new GeoBuilder();
    FN.rbox(db, -3.2, 0, -0.2, 3.2, 4.2, 0.2, 0.05, 0x5a5f70, F.METAL); for (const s of [-1, 1]) for (let y = 0.5; y < 4; y += 0.75) FN.rbox(db, s * 1.65 - 1.35, y, 0.16, s * 1.65 + 1.35, y + 0.5, 0.26, 0.03, 0x444957, F.METAL);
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
