// FaceTime: mission givers call you. Their 3D face is drawn straight onto the game canvas,
// inside the phone's (transparent) screen, with a jaw that moves while the subtitles type out.
import { LiveCall } from './livecall.js';
import { FriendCalls } from './friendcall.js';
import { ACTORS } from './cutscene.js';
import { QUBEBE } from './heistlead.js';
import * as THREE from './three.js';
import { G, bus, clamp, rand, escapeHtml, smooth } from './game.js';
import { GeoBuilder, F, MODELS } from './models.js';
import { CONTACTS } from './missions.js';
import { PI, face } from './phoneui.js';

// per-contact look
const LOOKS = {
  tony: { skin: 0xd9a27c, hair: 0x151515, hairStyle: 'slick', shirt: 0xff5fa2, glasses: 'aviator', stache: 'thin', chain: true, bg: 'mansion' },
  rosa: { skin: 0xa86f4c, hair: 0x2a1a10, hairStyle: 'curly', shirt: 0xff8a00, bandana: 0xd62828, earrings: true, bg: 'garage', female: true },
  mike: { skin: 0xf0c2a0, hair: 0xb5562f, hairStyle: 'bald', beard: 0xb5562f, shirt: 0x1a1a1a, glasses: 'shades', bg: 'bikes' },
  neon: { skin: 0x6b4430, hair: 0xb05cff, hairStyle: 'mohawk', shirt: 0x111111, visor: 0x29f0ff, headphones: true, bg: 'club' },
  reyes: { skin: 0xc48b63, hair: 0x222222, hairStyle: 'short', shirt: 0x1c3fa8, cap: 0x15204a, stache: 'thick', badge: true, bg: 'office' },
  zz: { skin: 0xe8b894, hair: 0x5a3a22, hairStyle: 'short', shirt: 0xff9900, cap: 0xff9900, bg: 'warehouse' },
};

// contacts with a real (textured) character model: their FaceTime shows the actual person
const REAL = { dez: 'cit04', marisol: 'cit02', tony: 'tony', rosa: 'cit09', mike: 'cit03', neon: 'cit10', reyes: 'cop', zz: 'cit12', santo: 'boss', chato: 'homie2', reba: 'reba', pixel: 'cit03', wheels: 'cit10', knuckles: 'crew', colonel: 'cit04', voss: 'cit01', jeffery: 'cit06', whright: 'cit07', qubebe: 'cit11', ruiz: 'cit06', tores: 'cit08' };
const BG = { dez: 'club', marisol: 'office', tony: 'mansion', rosa: 'garage', mike: 'bikes', neon: 'club', reyes: 'office', zz: 'warehouse', santo: 'street', chato: 'street', reba: 'docks', pixel: 'docks', wheels: 'docks', knuckles: 'docks', colonel: 'office', voss: 'office', jeffery: 'office', qubebe: 'warehouse', whright: 'office', ruiz: 'docks', tores: 'office' };

function texMat(model) {
  const m = new THREE.ShaderMaterial({
    uniforms: { uMap: { value: null }, uUse: { value: 0 } },
    vertexShader: `attribute vec4 col; attribute vec2 aUv; varying vec3 vC; varying vec3 vN; varying vec3 vV; varying vec2 vUv;
      void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = -mv.xyz; vC = col.rgb; vUv = aUv; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform sampler2D uMap; uniform float uUse; varying vec3 vC; varying vec3 vN; varying vec3 vV; varying vec2 vUv;
      void main(){ vec3 n = normalize(vN); vec3 v = normalize(vV);
        vec3 b = uUse > 0.5 ? texture2D(uMap, vUv).rgb : vC;
        float key = max(dot(n, normalize(vec3(0.6, 0.5, 0.8))), 0.0);
        float fill = max(dot(n, normalize(vec3(-0.7, 0.1, 0.6))), 0.0) * 0.35;
        float rim = pow(1.0 - max(dot(n, v), 0.0), 3.0) * 0.45;
        gl_FragColor = vec4(b * (0.42 + key * 0.75 + fill) + vec3(1.0, 0.9, 0.85) * rim * 0.35, 1.0); }`,
  });
  if (model.tex) new THREE.TextureLoader().load(`assets/people/${model.tex}${model.hd ? '_hd' : ''}.jpg`, (t) => { m.uniforms.uMap.value = t; m.uniforms.uUse.value = 1; });
  return m;
}
// head + shoulders of a real character in its rest pose (neck at the origin)
function bust(model) {
  const parts = model.parts.filter((p) => ['torso', 'uarmL', 'uarmR', 'farmL', 'farmR'].includes(p.name));
  let n = 0; for (const p of parts) n += p.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Uint8Array(n * 4), uv = new Uint16Array(n * 2);
  let o = 0;
  for (const p of parts) {
    const g = p.geo, a = g.attributes, c = p.count;
    for (let i = 0; i < c; i++) {
      for (let k = 0; k < 3; k++) { pos[(o + i) * 3 + k] = a.position.array[i * 3 + k] + p.pivot[k]; nor[(o + i) * 3 + k] = a.normal.array[i * 3 + k] / 127; }
    }
    col.set(a.col.array, o * 4);
    if (a.aUv) uv.set(a.aUv.array, o * 2);
    o += c;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('col', new THREE.BufferAttribute(col, 4, true));
  geo.setAttribute('aUv', new THREE.BufferAttribute(uv, 2, true));
  const me = new THREE.Mesh(geo, texMat(model));
  me.frustumCulled = false;
  me.position.y = -((model.height || 1.8) - 0.24);
  return me;
}

function mat() {
  // fixed studio lighting so faces look the same day or night
  return new THREE.ShaderMaterial({
    vertexShader: `attribute vec4 col; varying vec3 vC; varying vec3 vN; varying vec3 vV;
      void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = -mv.xyz;
        float f = floor(col.a * 8.0 + 0.5); vC = col.rgb * (f > 3.5 && f < 4.5 ? 2.0 : 1.0); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec3 vC; varying vec3 vN; varying vec3 vV;
      void main(){ vec3 n = normalize(vN); vec3 v = normalize(vV);
        float key = max(dot(n, normalize(vec3(0.6, 0.5, 0.8))), 0.0);
        float fill = max(dot(n, normalize(vec3(-0.7, 0.1, 0.6))), 0.0) * 0.35;
        float rim = pow(1.0 - max(dot(n, v), 0.0), 3.0) * 0.45;
        vec3 c = vC * (0.32 + key * 0.85 + fill) + vec3(1.0, 0.9, 0.85) * rim * 0.4;
        gl_FragColor = vec4(c, 1.0); }`,
  });
}

// where they're calling from, about a metre behind them
function backdrop(b, kind) {
  const Z = -1.15, E = F.EMIT, wall = { mansion: 0xe7a8bd, garage: 0x2f4a50, bikes: 0x1c1a26, club: 0x12081f, office: 0x4a3324, warehouse: 0x4d4440, street: 0x6b5040, docks: 0x26384a }[kind] || 0x4d4440;
  b.box(0, -1.2, Z - 0.05, 4, 3, 0.1, wall);
  if (kind === 'mansion') { // a tall window over the bay, a palm, a gold frame
    b.box(0.5, -0.45, Z, 0.5, 1.0, 0.02, 0xffa07a, E); b.box(0.5, -0.45, Z + 0.01, 0.5, 0.3, 0.02, 0x3a78b0, E); for (const x of [0.25, 0.5, 0.75]) b.box(x, -0.45, Z + 0.03, 0.02, 1.0, 0.02, 0xfff4ee); b.box(0.5, 0.1, Z + 0.03, 0.5, 0.02, 0.02, 0xfff4ee);
    b.box(-0.52, 0.02, Z + 0.01, 0.4, 0.4, 0.02, 0xd9a441, F.METAL); b.box(-0.52, 0.05, Z + 0.02, 0.33, 0.33, 0.02, 0xff5fa2); b.sphere(-0.5, 0.24, Z + 0.03, 0.06, 0.1, 0.01, 8, 6, 0xfff0f6);
  } else if (kind === 'garage') { // pegboard with tools, a red tool chest, a strip light
    b.box(-0.35, -0.12, Z, 0.95, 0.62, 0.02, 0xc98a3a); for (let i = 0; i < 7; i++) { b.box(-0.72 + i * 0.125, 0.0 - (i % 3) * 0.05, Z + 0.02, 0.022, 0.26 + (i % 2) * 0.08, 0.015, 0xc9ced4, F.METAL); b.box(-0.72 + i * 0.125, -0.06 - (i % 3) * 0.05, Z + 0.025, 0.034, 0.1, 0.02, [0xd62828, 0x1a1a1a, 0x2f6fde][i % 3]); }
    b.box(0.52, -0.7, Z + 0.1, 0.52, 0.62, 0.2, 0xc4232b); for (let i = 0; i < 4; i++) b.box(0.52, -0.62 + i * 0.13, Z + 0.21, 0.44, 0.015, 0.01, 0xe9e9e9, F.METAL); b.box(0, 0.62, Z + 0.1, 1.6, 0.03, 0.05, 0xfff1d6, E);
  } else if (kind === 'bikes') { // neon and a wheel on the wall
    for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2; b.box(-0.42 + Math.cos(a) * 0.26, 0.12 + Math.sin(a) * 0.26, Z, 0.07, 0.07, 0.04, 0x0b0b0f); } for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI; b.push(new THREE.Matrix4().makeRotationZ(a).setPosition(-0.42, 0.12, Z)); b.box(0, -0.22, 0, 0.012, 0.44, 0.012, 0xb9b9c4, F.METAL); b.pop(); }
    b.box(0.45, 0.3, Z, 0.62, 0.035, 0.03, 0x3dff8b, E); b.box(0.45, 0.2, Z, 0.44, 0.03, 0.03, 0xff2fa0, E); b.box(0.45, -0.5, Z + 0.05, 0.7, 0.5, 0.12, 0x33303f); for (let i = 0; i < 5; i++) b.cyl(0.2 + i * 0.125, 0.0, Z + 0.06, 0.03, 0.14, 8, [0xee3344, 0xf5c542, 0x3a78b0, 0x88aa44, 0xd62828][i]);
  } else if (kind === 'club') {
    const cs = [0xff2fa0, 0x29f0ff, 0xb05cff, 0xffe14d]; for (let i = 0; i < 14; i++) b.sphere(-0.95 + i * 0.15, 0.12 + Math.sin(i * 2.1) * 0.36, Z, 0.035 + (i % 3) * 0.014, 0.035 + (i % 3) * 0.014, 0.01, 8, 5, cs[i % 4], E); for (const x of [-0.6, 0.6]) { b.box(x, -0.9, Z + 0.05, 0.34, 0.8, 0.1, 0x09070d); b.cyl(x, -0.38, Z + 0.11, 0.12, 0.02, 14, 0x2a2436, 255, 'z'); }
  } else if (kind === 'office') { // a wall of books and a window with blinds
    for (let r = 0; r < 4; r++) { b.box(-0.46, -0.52 + r * 0.29, Z + 0.06, 0.78, 0.02, 0.12, 0x2c1d13, F.WOOD); let x = -0.82; for (let i = 0; x < -0.12; i++) { const w = 0.028 + ((i * 7 + r * 3) % 4) * 0.007, h = 0.17 + ((i * 5 + r) % 4) * 0.02; b.box(x + w / 2, -0.5 + r * 0.29, Z + 0.06, w - 0.004, h, 0.08, [0x7d2a2a, 0x2a4a6a, 0xc9a75a, 0x33513a, 0xd9cdb8, 0x5a3a6a][(i * 5 + r * 2) % 6]); x += w; } }
    b.box(0.5, -0.4, Z, 0.52, 0.98, 0.02, 0xffd9a8, E); for (let i = 0; i < 16; i++) b.box(0.5, -0.39 + i * 0.062, Z + 0.02, 0.54, 0.034, 0.012, 0xb8a48a);
  } else if (kind === 'warehouse') {
    for (let r = 0; r < 3; r++) { b.box(0, -0.6 + r * 0.42, Z + 0.08, 1.9, 0.03, 0.2, 0xd87a1d, F.METAL); for (let i = 0; i < 6; i++) if ((i * 3 + r) % 5) { const h = 0.2 + ((i + r) % 3) * 0.06; b.box(-0.8 + i * 0.31, -0.57 + r * 0.42, Z + 0.08, 0.26, h, 0.18, [0xc49a6c, 0xb0834f, 0xd9b483][(i + r) % 3]); b.box(-0.8 + i * 0.31, -0.57 + r * 0.42, Z + 0.175, 0.05, h, 0.004, 0xe8d9b8); } } for (const x of [-0.97, 0.97]) b.box(x, -1.2, Z + 0.08, 0.04, 2.2, 0.2, 0x2f5fa8, F.METAL);
  } else if (kind === 'street') { // a painted wall
    const cs = [0xff2fa0, 0x3dff8b, 0xffe14d, 0x29f0ff, 0xff7b3a]; for (let i = 0; i < 9; i++) b.sphere(-0.8 + i * 0.2, 0.02 + (i % 2) * 0.12, Z, 0.17, 0.2, 0.012, 10, 6, cs[i % 5]); for (let i = 0; i < 9; i++) b.sphere(-0.8 + i * 0.2, 0.02 + (i % 2) * 0.12, Z + 0.012, 0.1, 0.13, 0.01, 10, 6, 0x1c1220); b.box(0, 0.5, Z, 2.4, 0.03, 0.03, 0x8a8a8a, F.METAL); b.box(0, -0.62, Z, 4, 0.02, 0.03, 0x3a2b22);
  } else { // docks: stacked containers under a lamp
    for (let r = 0; r < 3; r++) for (let i = 0; i < 3; i++) { const c = [0xb5342b, 0x24639a, 0xc79a1e, 0x23854c, 0x6a4a8a][(i * 2 + r * 3) % 5], x = -0.75 + i * 0.75 + (r % 2) * 0.2; b.box(x, -0.75 + r * 0.42, Z + 0.05, 0.72, 0.4, 0.1, c); for (let k = 0; k < 9; k++) b.box(x - 0.32 + k * 0.08, -0.73 + r * 0.42, Z + 0.105, 0.02, 0.36, 0.012, c); } b.box(0.62, 0.56, Z + 0.1, 0.2, 0.05, 0.05, 0xffe9c0, E);
  }
}

function buildRig(id) {
  const realM = REAL[id] && MODELS[REAL[id]];
  if (realM) {
    const bg = new GeoBuilder();
    backdrop(bg, BG[id] || 'warehouse');
    const g = new THREE.Group(), headG = new THREE.Group();
    const bgm = new THREE.Mesh(bg.build(), mat()); bgm.frustumCulled = false;
    headG.add(bust(realM));
    headG.position.y = -0.12;
    g.add(bgm, headG);
    return { group: g, head: headG, jaw: null, lids: null, eyes: null, real: true };
  }
  const L = LOOKS[id] || LOOKS.zz;
  const head = new GeoBuilder(), jaw = new GeoBuilder(), lids = new GeoBuilder(), eyes = new GeoBuilder(), body = new GeoBuilder(), bg = new GeoBuilder();
  const skin = L.skin;
  // ---- body + shoulders
  body.taper(0, -0.72, 0, 0.64, 0.32, 0.5, 0.5, 0.26, L.shirt);
  body.cyl(0, -0.26, -0.01, 0.06, 0.12, 8, skin);
  if (L.chain) for (let i = 0; i < 9; i++) { const a = -0.9 + i * 0.22; body.box(Math.sin(a) * 0.1, -0.33 - Math.cos(a) * 0.05, 0.11 + Math.cos(a) * 0.03, 0.025, 0.025, 0.025, 0xf5c542, F.METAL); }
  if (L.badge) body.box(0.14, -0.42, 0.135, 0.06, 0.07, 0.01, 0xf5c542, F.METAL);
  body.box(-0.06, -0.31, 0.13, 0.08, 0.05, 0.02, L.shirt); body.box(0.06, -0.31, 0.13, 0.08, 0.05, 0.02, L.shirt); // collar
  // ---- head (neck pivot at origin, head centre ~0.12 up)
  const hy = 0.12;
  head.sphere(0, hy, -0.01, 0.112, 0.15, 0.105, 12, 9, skin, 255, 0, 0.62); // skull + upper face
  head.sphere(0, hy - 0.05, -0.005, 0.098, 0.07, 0.095, 12, 3, skin, 255, 0.5, 1); // cheeks
  head.taper(0, hy - 0.01, 0.1, 0.034, 0.035, 0.055, 0.018, 0.03, skin, 255, 0.014); // nose
  head.box(0, hy - 0.03, 0.096, 0.058, 0.011, 0.02, 0x8a443a); // upper lip
  for (const s of [1, -1]) head.sphere(s * 0.118, hy, -0.01, 0.022, 0.035, 0.02, 6, 4, skin); // ears
  head.box(0.045, hy + 0.052, 0.1, 0.048, 0.011, 0.015, L.hair); head.box(-0.045, hy + 0.052, 0.1, 0.048, 0.011, 0.015, L.hair); // brows
  // eyes: whites on the head, pupils + lids separate
  for (const s of [1, -1]) { head.sphere(s * 0.044, hy + 0.025, 0.088, 0.022, 0.015, 0.012, 8, 4, 0xf4f4f4); eyes.sphere(s * 0.044, hy + 0.025, 0.099, 0.0095, 0.0095, 0.004, 6, 3, 0x2b1a10); lids.box(s * 0.044, hy + 0.017, 0.096, 0.05, 0.02, 0.012, skin); }
  // hair styles
  if (L.hairStyle === 'slick') { head.sphere(0, hy + 0.025, -0.02, 0.12, 0.15, 0.112, 12, 4, L.hair, 255, 0, 0.33); }
  else if (L.hairStyle === 'short') head.sphere(0, hy + 0.02, -0.015, 0.118, 0.15, 0.11, 12, 3, L.hair, 255, 0, 0.27);
  else if (L.hairStyle === 'curly') { for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; head.sphere(Math.cos(a) * 0.12, hy + 0.06 + Math.sin(i * 1.7) * 0.03, Math.sin(a) * 0.1 - 0.04, 0.06, 0.06, 0.06, 6, 4, L.hair); } }
  else if (L.hairStyle === 'mohawk') head.box(0, hy + 0.13, -0.02, 0.035, 0.09, 0.22, L.hair, F.EMIT);
  if (L.bandana) head.sphere(0, hy + 0.04, -0.015, 0.122, 0.15, 0.114, 12, 2, L.bandana, 255, 0, 0.2);
  if (L.cap) { head.sphere(0, hy + 0.04, -0.015, 0.122, 0.15, 0.115, 12, 3, L.cap, 255, 0, 0.28); head.box(0, hy + 0.1, 0.12, 0.2, 0.012, 0.1, L.cap); if (L.badge) head.box(0, hy + 0.13, 0.13, 0.04, 0.04, 0.01, 0xf5c542, F.METAL); }
  if (L.earrings) for (const s of [1, -1]) head.cyl(s * 0.12, hy - 0.06, 0.0, 0.018, 0.005, 8, 0xf5c542, F.METAL, 'x');
  if (L.headphones) for (const s of [1, -1]) head.cyl(s * 0.115, hy, 0, 0.05, 0.03, 10, 0x222222, 255, 'x');
  if (L.headphones) head.box(0, hy + 0.15, 0, 0.26, 0.02, 0.04, 0x222222);
  if (L.glasses === 'aviator') for (const s of [1, -1]) { head.box(s * 0.045, hy + 0.003, 0.108, 0.06, 0.045, 0.006, 0x3a2a10, F.GLASS); head.box(s * 0.045, hy + 0.047, 0.109, 0.064, 0.006, 0.006, 0xf5c542, F.METAL); }
  if (L.glasses === 'shades') head.box(0, hy + 0.007, 0.108, 0.16, 0.04, 0.008, 0x050505, F.GLASS);
  if (L.visor) head.box(0, hy + 0.008, 0.109, 0.19, 0.035, 0.01, L.visor, F.EMIT);
  if (L.stache === 'thin') head.box(0, hy - 0.019, 0.104, 0.07, 0.009, 0.01, L.hair);
  if (L.stache === 'thick') head.box(0, hy - 0.022, 0.105, 0.085, 0.02, 0.015, L.hair);
  // ---- jaw: chin + lower lip + inside of the mouth (pivots under the ears)
  jaw.box(0, -0.03, 0.08, 0.06, 0.03, 0.03, 0x3a0d0d); // mouth cavity
  jaw.box(0, -0.022, 0.092, 0.048, 0.007, 0.01, 0xf2f2f2); // teeth
  jaw.box(0, -0.04, 0.094, 0.056, 0.011, 0.018, 0x8a443a); // lower lip
  jaw.sphere(0, -0.06, 0.035, 0.08, 0.05, 0.065, 12, 4, skin, 255, 0.35, 1);
  if (L.beard) { jaw.taper(0, -0.13, 0.03, 0.14, 0.1, 0.1, 0.18, 0.12, L.beard); jaw.box(0, -0.055, 0.085, 0.075, 0.03, 0.02, L.beard); head.box(0, hy - 0.02, 0.104, 0.09, 0.02, 0.02, L.beard); for (const s2 of [1, -1]) head.box(s2 * 0.1, hy - 0.02, 0.03, 0.02, 0.09, 0.06, L.beard); }
  backdrop(bg, L.bg);
  const m = mat();
  const g = new THREE.Group();
  const mk = (b) => { const me = new THREE.Mesh(b.build(), m); me.frustumCulled = false; return me; };
  const headG = new THREE.Group();
  const headM = mk(head), jawM = mk(jaw), lidM = mk(lids), eyeM = mk(eyes);
  jawM.position.set(0, hy - 0.02, -0.02);
  headG.add(headM, jawM, lidM, eyeM);
  headG.position.y = -0.1;
  g.add(mk(bg), mk(body), headG);
  return { group: g, head: headG, jaw: jawM, lids: lidM, eyes: eyeM };
}

export class FaceTime {
  constructor() {
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(32, 0.55, 0.05, 10);
    this.cam.position.set(0, 0.0, 1.25);
    this.cam.lookAt(0, -0.1, 0);
    this.rigs = {}; this.live = null; this.friends = new FriendCalls();
    this.active = null;
    this.queue = [];
    G.R.overlay = (r) => this.draw(r);
  }

  rig(id) {
    if (!this.rigs[id]) { this.rigs[id] = buildRig(id); }
    return this.rigs[id];
  }

  // a call about something that's waiting for you rings once, ever: miss it and they text you, and it won't ring again the
  // next time you play. True the first time you ask for this key; who = the contact (saves that remember a call count too)
  once(key, who) {
    const d = G.save.data, r = d.rang || (d.rang = {});
    const again = r[key] === 0; // (an admin put the story back)
    if (r[key]) return false;
    r[key] = 1; G.save.dirty();
    return again || !(who && Array.isArray(d.calls) && d.calls.some((c) => c.id === who));
  }
  // lines: array of strings. onEnd(answered)
  // choices: [{ label, fn() -> { lines, choices } }]: buttons once the lines run out (Marisol's menu)
  // opts: { out } = you're calling them (the Phone app): "Calling…", they pick up; { noAnswer } = they don't
  call(contactId, text, onEnd, choices, opts) {
    const lines = Array.isArray(text) ? text : String(text).match(/[^.!?]+[.!?]*\s*/g).map((s) => s.trim()).filter(Boolean);
    const out = !!((opts && opts.out) || this._dial); this._dial = false;
    // never ring over a cutscene: wait for it to end (give up waiting after ~40 s)
    if (G.cutscene && G.cutscene.active && (this._held = (this._held || 0) + 1) < 50) { setTimeout(() => this.call(contactId, lines, onEnd, choices, Object.assign({}, opts, { out })), 800); return; }
    this._held = 0;
    const c = { id: contactId, lines, idx: 0, chars: 0, t: 0, phase: 'ringing', ringT: 0, onEnd, mouth: 0, blink: 2, look: 0, choices: choices || null, out, noAnswer: !!(opts && opts.noAnswer), acts: opts && opts.acts, big: opts && opts.big };
    // the important ones show the whole person, in a place of their own (livecall.js)
    c.live = !c.noAnswer && !!(REAL[c.id] && MODELS[REAL[c.id]]) && (c.big !== undefined ? !!c.big : !out && lines.length >= 3);
    if (this.active) { if (out) { G.ui.toast("You're already on a call"); return; } this.queue.push(c); return; }
    this.start(c);
  }
  // outgoing = you rang them from the Phone app / a Messages thread (otherwise: they're calling you about a job)
  callFrom(id, outgoing) {
    if (outgoing && this.active) { G.ui.toast("You're already on a call"); return; }
    this._dial = !!outgoing;
    try { this.callFrom2(id, outgoing); } finally { this._dial = false; }
  }
  callFrom2(id, outgoing) {
    // calling a contact back: they tell you what they've got
    if (id === 'marisol' && G.offices) { G.offices.facetime(); return; }
    if (id === 'qubebe' && G.qubebe) { this.call(id, G.qubebe.line(), null, null, { out: outgoing }); return; }
    if (id === 'ruiz' && G.moray && G.moray.owned()) { G.moray.facetime(); return; }
    if (id === 'lumen') { G.phone.message('lumen', 'LUMEN does not take calls. LUMEN makes them.', null); return; }
    const m = G.missions.contactMissions(id).find((x) => !x.done && !x.locked);
    const C = CONTACTS[id];
    const line = id === 'ruiz' && G.moray ? G.moray.callLine() : id === 'tores' ? 'Rian Tores does not pick up for thieves.' : id === 'colonel' && G.milops ? G.milops.callLine() : (id === 'pixel' || id === 'voss') && G.aitakedown ? G.aitakedown.callLine(id) : G.story && G.story.lineFor(id) ? G.story.lineFor(id) : id === 'zz' ? "Zamazama Flex dispatch! There's always a gig. Check the Jobs app." : m ? `Hey. I've got something for you: "${m.m.title}". Sign up in your Jobs app if you're in.` : `You've done everything I asked. Respect. Enjoy Miami.`;
    if (line == null) { if (outgoing) this.call(id, [], null, null, { out: true, noAnswer: true }); return; } // nobody picks up
    this.call(id, line, null);
    void C;
  }
  start(c) {
    this.active = c;
    if (!c.live) {
      this.rig(c.id);
      for (const k in this.rigs) this.rigs[k].group.visible = false;
      this.scene.add(this.rigs[c.id].group);
      this.rigs[c.id].group.visible = true;
    }
    G.phone.app = 'facetime';
    if (!G.phone.open) G.phone.toggle(true); else G.phone.render();
    bus.emit('sound', 'ring');
    if (CONTACTS[c.id]) G.phone.know(c.id); // talking to someone = they're in your contacts now
  }

  accept() { const c = this.active; if (!c) return; if (c.peer) { this.friends.send('ok'); this.friends.connect(); return; } c.phase = 'talking'; c.t = 0; c.chars = 0; if (c.live) this.goLive(c); G.phone.render(); }
  goLive(c) {
    if (!this.live) this.live = new LiveCall();
    if (c.peer) { const r = this.friends.peer(c.peer); if (r) this.live.open({ peer: r.char }); }
    else this.live.open({ model: REAL[c.id], look: c.id === 'qubebe' ? QUBEBE.look() : ACTORS[c.id], bg: BG[c.id] });
  }
  decline() {
    const c = this.active;
    if (!c) return;
    if (c.peer) { this.friends.send(c.out || c.phase === 'talking' ? 'end' : 'no'); this.finish(false); return; }
    if (c.out) { this.finish(false); return; }
    // they text you instead
    G.phone.message(c.id, c.lines.join(' '), null);
    this.finish(false);
  }
  hangup() { if (this.active) { if (this.active.peer) this.friends.send('end'); this.finish(true); } }
  choose(i) {
    const c = this.active, ch = c && c.choices && c.choices[i];
    if (!ch || c.phase !== 'talking') return;
    const r = ch.fn() || {};
    c.lines = r.lines || []; c.choices = r.choices || null; c.idx = 0; c.chars = 0; c.endT = 0; c.shown = false;
    bus.emit('sound', 'ui');
    G.phone.render();
  }
  finish(answered) {
    const c = this.active;
    this.active = null;
    if (c && c.spoke && G.voice) G.voice.stop();
    if (c) G.phone.logCall(c.id, c.out ? (c.noAnswer || c.phase === 'ringing' ? 'noanswer' : 'out') : answered && c.phase !== 'ringing' ? 'in' : 'missed');
    if (c && c.out && c.noAnswer) G.ui.toast(`${CONTACTS[c.id].name} didn't pick up`);
    if (c && this.rigs[c.id]) this.scene.remove(this.rigs[c.id].group);
    G.phone.app = 'home';
    if (G.phone.open) G.phone.render();
    if (c && c.onEnd) c.onEnd(answered);
    if (this.queue.length) setTimeout(() => this.start(this.queue.shift()), 600);
  }

  html() {
    const c = this.active;
    if (!c) return '';
    const C = CONTACTS[c.id] || c, B = (cls, a, ic, l) => `<div><button class="${cls}" data-a="${a}" aria-label="${l}">${PI[ic]}</button><small>${l}</small></div>`;
    if (c.phase === 'ringing') return `<div class="ftring${c.out ? ' out' : ''}" style="--c:${C.color}">${face(c.peer ? { name: c.name, color: c.color } : c.id, 'xl')}<h1>${escapeHtml(C.name)}</h1><p>${c.out ? 'Calling…' : 'Video call'}</p>
      <div class="ftbtns">${c.out ? B('no', 'ftend', 'call', 'End') : B('no', 'ftdecline', 'call', 'Decline') + B('ok', 'ftaccept', 'video', 'Accept')}</div></div>`;
    if (c.peer) return `<div class="ftlive fr"><div class="fttop"><b>${escapeHtml(c.name)}</b><small class="ftclock">0:00</small></div><i class="ftme"></i>${this.friends.html(c)}<button class="ftend" data-a="ftend" aria-label="End call">${PI.call}</button></div>`;
    const ch = c.choices && c.idx >= c.lines.length ? `<div class="ftch">${c.choices.map((o, i) => `<button data-a="ftchoice" data-v="${i}">${escapeHtml(o.label.replace(/^[^\p{L}\p{N}"']+/u, ''))}</button>`).join('')}</div>` : '';
    return `<div class="ftlive${ch ? ' choosing' : ''}"><div class="fttop"><b>${escapeHtml(C.name)}</b><small class="ftclock">0:00</small></div>${c.live ? '<i class="ftme"></i>' : ''}<div class="ftsub" data-a="ftnext"></div>${ch}<button class="ftend" data-a="ftend" aria-label="End call">${PI.call}</button></div>`;
  }

  // a contact's photo: their real character, shot once in front of their own backdrop. Returns the picture, or null while
  // it's still being taken ('portrait' goes out on the bus when it's ready). Only made for people the phone is showing.
  portrait(id) {
    const P = this.photos || (this.photos = {});
    if (P[id] === undefined) { P[id] = null; (this.shoot || (this.shoot = [])).push(id); }
    return P[id];
  }
  shootNext() {
    const id = this.shoot[0], S = 144;
    if (!this.studio) {
      this.studio = { scene: new THREE.Scene(), cam: new THREE.PerspectiveCamera(20, 1, 0.05, 10), rt: new THREE.WebGLRenderTarget(S, S), buf: new Uint8Array(S * S * 4), cv: document.createElement('canvas'), rig: null, id: null, wait: 0 };
      this.studio.cam.position.set(0.14, 0.03, 1.2); this.studio.cam.lookAt(0, 0.0, 0);
      this.studio.cv.width = this.studio.cv.height = S;
    }
    const T = this.studio;
    if (T.id !== id) { T.id = id; T.wait = 0; try { T.rig = buildRig(id); T.rig.group.visible = true; T.scene.add(T.rig.group); } catch (e) { T.rig = null; } return; }
    let ready = !!T.rig;
    if (T.rig) T.rig.group.traverse((o) => { const u = o.material && o.material.uniforms; if (u && u.uUse && !u.uUse.value) ready = false; });
    if (!ready && ++T.wait < 120) return; // its texture is still loading
    if (T.rig) {
      const r = G.R.r, was = r.getRenderTarget(), ac = r.autoClear;
      T.rig.head.rotation.y = 0.12; if (T.rig.lids) { T.rig.lids.scale.y = 0.15; T.rig.lids.position.y = 0.11; }
      r.autoClear = false; r.setRenderTarget(T.rt); r.setClearColor(0x2a1a3a, 1); r.clear(true, true, true); r.render(T.scene, T.cam);
      r.readRenderTargetPixels(T.rt, 0, 0, S, S, T.buf);
      r.setRenderTarget(was); r.autoClear = ac;
      const cx = T.cv.getContext('2d'), im = cx.createImageData(S, S);
      for (let y = 0; y < S; y++) im.data.set(T.buf.subarray((S - 1 - y) * S * 4, (S - y) * S * 4), y * S * 4);
      cx.putImageData(im, 0, 0);
      this.photos[id] = T.cv.toDataURL('image/jpeg', 0.86);
      T.scene.remove(T.rig.group);
      T.rig.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) { const u = o.material.uniforms; if (u && u.uMap && u.uMap.value) u.uMap.value.dispose(); o.material.dispose(); } });
      T.rig = null; bus.emit('portrait', id);
    }
    T.id = null; this.shoot.shift();
  }

  updateUI() {
    const c = this.active;
    if (!c || c.phase !== 'talking') return;
    const el = G.phone.screen.querySelector('.ftsub');
    if (el) { const line = c.lines[c.idx] || (c.choices ? c.lines[c.lines.length - 1] || '' : ''); const all = !c.lines[c.idx]; el.innerHTML = `<b>${escapeHtml(CONTACTS[c.id].name.split(' ')[0].replace(/"/g, ''))}:</b> ${escapeHtml(all ? line : line.slice(0, Math.floor(c.chars)))}`; }
    const ck = G.phone.screen.querySelector('.ftclock');
    if (ck) { const s = Math.floor(c.t); ck.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
  }

  update(dt) {
    const c = this.active;
    if (!c) { if (this.shoot && this.shoot.length && G.phone.open) this.shootNext(); return; }
    if (c.peer) { this.friends.update(dt, c); return; }
    if (c.phase === 'ringing') {
      c.ringT += dt;
      if (Math.floor(c.ringT * 1.2) !== Math.floor((c.ringT - dt) * 1.2)) bus.emit('sound', 'ring');
      if (c.out) { if (c.noAnswer ? c.ringT > 7 : c.ringT > 2.2) { if (c.noAnswer) this.finish(false); else this.accept(); } return; } // they pick up (or don't)
      if (c.ringT > 14) this.decline();
      return;
    }
    c.t += dt;
    const line = c.lines[c.idx];
    if (!line && c.choices) { // waiting for you to pick
      c.mouth = smooth(c.mouth, 0, 12, dt);
      if (!c.shown) { c.shown = true; G.phone.render(); }
      this.animate(dt); return;
    }
    if (!line) { c.endT = (c.endT || 0) + dt; c.mouth = smooth(c.mouth, 0, 12, dt); if (c.endT > 0.8) { this.finish(true); return; } this.animate(dt); return; } // (finished: nothing left to animate)
    const prev = Math.floor(c.chars);
    if (c.spoke !== line) { c.spoke = line; if (G.voice) G.voice.say(c.id, line); }
    c.chars += dt * 17;
    const ch = line[Math.min(Math.floor(c.chars), line.length - 1)] || ' ';
    const talking = c.chars < line.length;
    const vowel = /[aeiouyAEIOUY]/.test(ch) ? 1 : /[a-zA-Z]/.test(ch) ? 0.45 : 0.05;
    c.mouth = smooth(c.mouth, talking ? vowel * (0.75 + 0.25 * Math.sin(c.t * 23)) : 0, 18, dt);
    if (c.chars > line.length + 10 && !(G.voice && G.voice.busy() && c.chars < line.length + 90)) { c.idx++; c.chars = 0; } // wait for the voice to finish the line
    void prev;
    this.animate(dt);
  }
  skipLine() { const c = this.active; if (c && c.phase === 'talking') { const l = c.lines[c.idx] || ''; if (c.chars < l.length) c.chars = l.length; else { c.idx++; c.chars = 0; } } }

  animate(dt) {
    const c = this.active, R = this.rigs[c.id]; if (c.live) { this.live.step(dt, c); return; }
    c.blink -= dt;
    const bl = c.blink < 0.12 ? 1 : 0;
    if (c.blink < 0) c.blink = rand(2, 5);
    if (R.jaw) R.jaw.rotation.x = c.mouth * 0.32;
    if (R.lids) { R.lids.scale.y = 0.15 + bl * 1.6; R.lids.position.y = (1 - (0.15 + bl * 1.6)) * 0.13; }
    if (R.eyes) R.eyes.position.x = Math.sin(c.t * 0.4) * 0.004;
    // real people talk with their head and shoulders: nods on the words, a little sway
    const talk = R.real ? 2.2 : 1;
    R.head.rotation.y = Math.sin(c.t * 0.7) * 0.12 + Math.sin(c.t * 1.9) * 0.03 * talk;
    R.head.rotation.x = Math.sin(c.t * 0.9) * 0.05 - c.mouth * 0.04 * talk;
    R.head.rotation.z = Math.sin(c.t * 0.5) * 0.04;
    if (R.real) R.head.position.y = -0.12 + Math.sin(c.t * 1.6) * 0.004;
    // handheld camera wobble
    this.cam.position.x = Math.sin(c.t * 1.3) * 0.015; this.cam.position.y = Math.sin(c.t * 1.7) * 0.01;
    this.cam.lookAt(0, -0.1, 0);
  }

  // the picture is a square-cornered patch of the canvas, the phone's glass is round: the four corners get a depth in front
  // of everything, so nothing is drawn there and the world stays where it was
  corners(r, scr, H) {
    const q = clamp(44 * scr.width / 318, 8, 90), k = scr.width + 'x' + scr.height;
    if (!this.mask) { this.mask = { s: new THREE.Scene(), c: new THREE.OrthographicCamera(0, 1, 1, 0, 0, 2), m: null, k: '' }; }
    const M = this.mask;
    if (M.k !== k) {
      M.k = k; if (M.m) { M.s.remove(M.m); M.m.geometry.dispose(); } const P = [], w = scr.width, h = scr.height, N = 8;
      for (const [cx, cy, sx, sy] of [[0, 0, 1, 1], [w, 0, -1, 1], [0, h, 1, -1], [w, h, -1, -1]]) for (let i = 0; i < N; i++) { const a = i / N * Math.PI / 2, e = (i + 1) / N * Math.PI / 2, X = (t) => [cx + sx * (q - Math.cos(t) * q), cy + sy * (q - Math.sin(t) * q)]; P.push(cx, cy, 0, ...X(a), 0, ...X(e), 0); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); M.m = new THREE.Mesh(g, M.mat || (M.mat = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide, depthFunc: THREE.AlwaysDepth }))); M.m.frustumCulled = false; M.s.add(M.m);
      M.c.right = w; M.c.top = h; M.c.near = 0; M.c.far = 2; M.c.updateProjectionMatrix();
    }
    r.setViewport(scr.left, H - scr.bottom, scr.width, scr.height); r.setScissor(scr.left, H - scr.bottom, scr.width, scr.height); r.clear(false, true, false); r.render(M.s, M.c);
  }
  draw(r) {
    const c = this.active;
    if (!c || c.phase !== 'talking' || !G.phone.open || G.phone.app !== 'facetime') return;
    const scr = G.phone.screen.getBoundingClientRect();
    if (scr.width < 10) return;
    const H = innerHeight; if (c.live) { if (this.live) this.live.draw(r, scr, H, () => this.corners(r, scr, H)); return; }
    this.cam.aspect = scr.width / scr.height; this.cam.updateProjectionMatrix();
    const ac = r.autoClear;
    r.autoClear = false;
    r.setRenderTarget(null);
    r.setScissorTest(true);
    r.setViewport(scr.left, H - scr.bottom, scr.width, scr.height);
    r.setScissor(scr.left, H - scr.bottom, scr.width, scr.height);
    r.setClearColor(0x000000, 1);
    this.corners(r, scr, H);
    r.render(this.scene, this.cam);
    r.setScissorTest(false);
    r.setViewport(0, 0, innerWidth, innerHeight);
    r.autoClear = ac;
  }
}
