import * as THREE from './three.js';
import { G, clamp, lerp } from './game.js';
import { ultraLite, ultraChar, ultraSkyMaterial, ultraWaterMaterial, UltraFX } from './ultra.js';

THREE.ColorManagement.enabled = false; // we work directly in display colours (cheaper + predictable)

// ---------------------------------------------------------------- quality presets
export const QUALITY = {
  low: { name: 'Low', res: 0.6, maxDpr: 1, draw: 240, traffic: 9, peds: 10, palms: 0.45, aa: false, lodDist: 45, charDist: 70 },
  medium: { name: 'Medium', res: 0.8, maxDpr: 1.5, draw: 360, traffic: 15, peds: 18, palms: 0.8, aa: false, lodDist: 70, charDist: 110 },
  high: { name: 'High', res: 1, maxDpr: 2, draw: 520, traffic: 22, peds: 28, palms: 1, aa: true, lodDist: 110, charDist: 160 },
  // Ultra: PBR + shadows + bloom + interior-mapped windows + hi-res models + cutscenes + smarter AI
  // Ultra (Performance): the Ultra look on a Low/Medium budget: heavy fog, low res, half-rate small shadows, cheap bloom, FXAA
  ultraperf: { name: 'Ultra (Performance)', res: 0.62, maxDpr: 1, draw: 260, traffic: 11, peds: 12, palms: 0.5, aa: false, lodDist: 50, charDist: 80, ultra: true, perf: true, details: false, fog: 0.12 },
  // maxMP: pixel budget (megapixels). A Retina iPad at full DPR is ~4 MP of PBR + shadows + bloom per frame,
  // which is what made Ultra crawl there; 2.2 MP is about 1080p and still looks sharp on a tablet. Desktop GPUs get
  // more room (4.6 MP covers 1440p).
  ultra: { name: 'Ultra', res: 1, maxDpr: 2, maxMP: 2.2, maxMPDesktop: 4.6, minDyn: 0.6, draw: 680, traffic: 26, peds: 32, palms: 1, aa: false, lodDist: 150, charDist: 220, ultra: true, details: true },
  // Ultra (Extra): for strong GPUs. Full device resolution (no 1080p budget), resolution only drops a little when
  // it has to, 4x MSAA everywhere, sharper and wider sun shadows, more street lamps lighting the scene, a richer
  // bloom with a light-shaft pass, the city drawn ~40% further with the fog pushed back, and busier streets.
  extra: { name: 'Ultra (Extra)', res: 1, maxDpr: 3, maxMP: 6, maxMPDesktop: 9, minDyn: 0.85, draw: 950, traffic: 36, peds: 44, palms: 1, aa: false, lodDist: 230, charDist: 300, ultra: true, details: true, extra: true, fog: 0.5 },
};
// Ultra, Ultra (Performance) and Ultra (Extra) build different lighting pipelines (shadow maps, lamps, MSAA): moving
// between them needs a fresh start, the same as going in or out of Ultra
export const qualityTier = (k) => { const q = QUALITY[k]; return !q || !q.ultra ? 'classic' : q.perf ? 'perf' : q.extra ? 'extra' : 'ultra'; };

// phones + tablets (iPadOS reports itself as a Mac with a touch screen)
export function isMobileDevice() {
  return /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

// Ultra is the standard now: it runs well on the phones, tablets and computers people play on (its pixel budget and
// dynamic resolution keep it smooth), and it falls back to High by itself where WebGL2 is missing. Only very weak
// phones start on Ultra (Performance). Ultra (Extra) is never picked for you: it's for people who know their GPU.
export function autoQuality() {
  const mobile = isMobileDevice();
  const cores = navigator.hardwareConcurrency || 4;
  if (mobile && cores <= 2) return 'ultraperf';
  return 'ultra';
}

// ---------------------------------------------------------------- shared uniforms
// One set of objects shared by every material: changing the time of day is a handful of writes.
export const U = {
  uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.3).normalize() },
  uSunCol: { value: new THREE.Color(1, 0.95, 0.85) },
  uAmb: { value: new THREE.Color(0.45, 0.5, 0.6) },
  uNight: { value: 0 },
  uFogColor: { value: new THREE.Color(0.75, 0.8, 0.9) },
  uFogNear: { value: 150 },
  uFogFar: { value: 360 },
  uTime: { value: 0 },
  uIndoor: { value: 0 },   // 0 outside .. 1 inside a building (steady warm interior light, any time of day)
  // holes in the sea: the base lift shafts go below sea level, and the sea plane under the map showed through them
  // (from above, the shaft looked flooded). x, z, radius (0 = unused)
  uHoles: { value: [0, 1, 2, 3, 4, 5].map(() => new THREE.Vector4(0, 0, 0, 0)) },
  // the shallows + surf + boat wakes (water.js): a blurred land mask over the world, and the wake points
  uLand: { value: (() => { const t = new THREE.DataTexture(new Uint8Array([0]), 1, 1, THREE.RedFormat, THREE.UnsignedByteType); t.unpackAlignment = 1; t.needsUpdate = true; return t; })() },
  uLandBox: { value: new THREE.Vector4(0, 0, 0, 0) },
  uWake: { value: Array.from({ length: 12 }, () => new THREE.Vector4(0, 0, 0, 0)) },
};
const WATER_HOLES = `uniform vec4 uHoles[6];
void holes(vec3 w) { for (int i = 0; i < 6; i++) { vec4 h = uHoles[i]; if (h.z > 0.0 && distance(w.xz, h.xy) < h.z) discard; } }
`;
export { WATER_HOLES };
// shore(p): x = how shallow (near land), y = foam (the surf line + boat wakes)
export const WATER_SHORE = `uniform sampler2D uLand; uniform vec4 uLandBox; uniform vec4 uWake[12];
float foamN(vec2 p) { return 0.5 + 0.5 * sin(p.x * 0.9 + sin(p.y * 0.7 + uTime * 0.6) * 2.0) * sin(p.y * 1.1 - uTime * 0.8 + sin(p.x * 0.5) * 1.5); }
vec2 shore(vec2 p) {
  float m = uLandBox.z > 0.0 ? texture2D(uLand, (p - uLandBox.xy) * uLandBox.zw).r : 0.0;
  float shallow = smoothstep(0.02, 0.5, m);
  float band = smoothstep(0.2, 0.4, m) * (1.0 - smoothstep(0.5, 0.7, m));
  float foam = band * (0.5 + 0.5 * sin(m * 40.0 - uTime * 1.7)) * smoothstep(0.3, 0.8, foamN(p * 0.6));
  float wk = 0.0;
  for (int i = 0; i < 11; i++) {
    vec4 a = uWake[i], b = uWake[i + 1];
    if (a.w > 0.0 && b.w > 0.0) {
      vec2 ab = b.xy - a.xy; float L2 = dot(ab, ab);
      if (L2 < 400.0) {
        float t = clamp(dot(p - a.xy, ab) / max(L2, 0.01), 0.0, 1.0);
        float age = mix(a.z, b.z, t), k = mix(a.w, b.w, t), d = length(p - a.xy - ab * t), r = 0.9 + age * 0.85;
        float edge = 1.0 - smoothstep(0.0, 0.5 + age * 0.3, abs(d - r));
        float mid = (1.0 - smoothstep(0.0, r * 0.7, d)) * (1.0 - smoothstep(0.0, 2.5, age));
        wk = max(wk, k * max(edge * 0.75, mid) * (0.65 + 0.35 * foamN(p * 2.3 + a.xy)));
      }
    }
  }
  return vec2(shallow, clamp(foam + wk, 0.0, 1.0));
}
`;

// flags stored in the colour alpha channel, decoded as floor(alpha*8+0.5) (see tools/convert_models.py):
//   0 paint (tinted) · 2 tinted emissive (sirens) / pants on people · 3 rubber · 4 emissive · 5 metal
//   6 windows (city) / skin (people) · 7 glass · 8 plain
const VERT_COMMON = /* glsl */`
attribute vec4 col;
uniform vec3 uSunDir; uniform vec3 uSunCol; uniform vec3 uAmb; uniform float uNight; uniform float uIndoor;
uniform float uFogNear; uniform float uFogFar;
varying vec3 vColor; varying float vFog;
vec3 shade(vec3 base, vec3 wn, float emissive) {
  float diff = max(dot(wn, uSunDir), 0.0);
  vec3 light = uAmb * (0.66 + 0.16 * wn.y) + uSunCol * diff * 0.62;
  // indoors: ceiling lights from above + warm bounce off the floor, the same at noon and at 3am
  vec3 inl = vec3(1.02, 0.95, 0.84) * (0.8 + 0.22 * wn.y) + vec3(0.16, 0.12, 0.09) * (1.0 - abs(wn.y));
  light = mix(light, inl, uIndoor);
  vec3 c = base * light;
  if (emissive > 0.5) c = mix(c, base * 1.35, max(uNight, uIndoor) * 0.85 + 0.15);
  return c;
}
`;

const FRAG_COMMON = /* glsl */`
uniform vec3 uFogColor; uniform float uNight;
varying vec3 vColor; varying float vFog;
`;

// Generic lit material for static + instanced meshes
function makeLite({ windows = false, paint = null, instPaint = false, side = THREE.FrontSide, glassCut = false } = {}) {
  const defines = {};
  if (windows) defines.WINDOWS = 1;
  if (glassCut) defines.GLASS_CUT = 1;
  if (instPaint) defines.INST_PAINT = 1;
  return new THREE.ShaderMaterial({
    defines,
    side,
    uniforms: Object.assign({}, U, { uPaint: { value: paint || new THREE.Color(1, 1, 1) } }),
    vertexShader: VERT_COMMON + /* glsl */`
      uniform vec3 uPaint;
      #ifdef INST_PAINT
      attribute vec3 aPaint;
      #endif
      #ifdef WINDOWS
      varying vec3 vWPos; varying vec3 vWN; varying float vFlag;
      #endif
      #ifdef GLASS_CUT
      varying float vGlass;
      #endif
      void main() {
        vec4 p = vec4(position, 1.0);
        vec3 n = normal;
        #ifdef USE_INSTANCING
          p = instanceMatrix * p;
          n = mat3(instanceMatrix) * n;
        #endif
        vec4 wp = modelMatrix * p;
        vec3 wn = normalize(mat3(modelMatrix) * n);
        float flag = floor(col.a * 8.0 + 0.5);
        vec3 base = col.rgb;
        if (flag < 2.5) { // 0 = paint, 2 = tinted emissive (siren lights)
          #ifdef USE_INSTANCING_COLOR
            base *= instanceColor;
          #elif defined(INST_PAINT)
            base *= aPaint;
          #else
            base *= uPaint;
          #endif
        }
        vColor = shade(base, wn, (flag > 1.5 && flag < 2.5) || (flag > 3.5 && flag < 4.5) ? 1.0 : 0.0);
        #ifdef GLASS_CUT
          vGlass = flag > 6.5 && flag < 7.5 ? 1.0 : 0.0;
        #endif
        #ifdef WINDOWS
          vWPos = wp.xyz; vWN = wn; vFlag = flag;
        #endif
        vec4 mv = viewMatrix * wp;
        gl_Position = projectionMatrix * mv;
        vFog = smoothstep(uFogNear, uFogFar, -mv.z);
      }`,
    fragmentShader: FRAG_COMMON + /* glsl */`
      #ifdef WINDOWS
      varying vec3 vWPos; varying vec3 vWN; varying float vFlag;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      #endif
      #ifdef GLASS_CUT
      varying float vGlass;
      #endif
      void main() {
        vec3 c = vColor;
        #ifdef GLASS_CUT
        // car windows: every other pixel is a hole, so you see who's sitting inside (no sorting, no blending)
        if (vGlass > 0.5) { if (mod(floor(gl_FragCoord.x) + floor(gl_FragCoord.y), 2.0) < 0.5) discard; c = c * 0.8 + vec3(0.05, 0.07, 0.09); }
        #endif
        #ifdef WINDOWS
        if (vFlag > 5.5 && vFlag < 6.5 && abs(vWN.y) < 0.5) {
          // procedural windows: no textures, no extra triangles
          float u = abs(vWN.x) > 0.5 ? vWPos.z : vWPos.x;
          vec2 cell = vec2(u / 3.2, (vWPos.y - 0.6) / 3.5);
          vec2 f = fract(cell);
          float win = step(0.16, f.x) * step(f.x, 0.84) * step(0.28, f.y) * step(f.y, 0.88) * step(1.0, cell.y);
          float r = hash(floor(cell) + floor(vWPos.xz * 0.05) * 7.0);
          vec3 glass = mix(vec3(0.16, 0.22, 0.3), vec3(0.45, 0.62, 0.75), (1.0 - uNight) * (0.4 + 0.4 * f.y));
          vec3 lit = vec3(1.0, 0.82, 0.5) * (0.8 + 0.4 * r);
          c = mix(c, mix(glass, lit, step(0.5, r) * uNight), win);
        }
        else if (vFlag > 0.5 && vFlag < 1.5 && abs(vWN.y) < 0.5) {
          // curtain wall: full-height glass panels, thin mullions and a spandrel at every floor slab
          float u = dot(vWPos.xz, normalize(vec2(-vWN.z, vWN.x)));
          vec2 cell = vec2(u / 1.6, (vWPos.y - 0.6) / 3.5);
          vec2 f = fract(cell);
          float frame = clamp(step(f.x, 0.05) + step(0.95, f.x) + step(f.y, 0.2) * step(1.0, cell.y), 0.0, 1.0);
          float r = hash(vec2(floor(cell.y), floor(u / 9.6)) + floor(vWPos.xz * 0.02) * 3.0);
          vec3 sky = mix(c * 0.5, vec3(0.6, 0.76, 0.9) * (0.45 + 0.55 * c), 0.35 + 0.45 * f.y) * (1.0 - uNight * 0.8);
          vec3 office = vec3(0.98, 0.92, 0.78) * (0.75 + 0.3 * f.y);
          c = mix(mix(sky, office, step(0.55, r) * uNight), c * 0.55, frame);
        }
        #endif
        gl_FragColor = vec4(mix(c, uFogColor, vFog), 1.0);
      }`,
  });
}

// Character material: all body parts of all characters of one model in ONE draw call.
// Part matrices live in a float texture ("rigid skinning"), looked up in the vertex shader.
function makeCharMat(boneTex, w, h) {
  const m = new THREE.ShaderMaterial({
    uniforms: Object.assign({}, U, { uBones: { value: boneTex }, uBoneSize: { value: new THREE.Vector2(w, h) }, uMap: { value: null }, uUseMap: { value: 0 } }),
    vertexShader: VERT_COMMON + /* glsl */`
      attribute float aPart; attribute float aInst; attribute vec3 aPaint; attribute vec3 aPaint2; attribute vec3 aSkin;
      attribute vec2 aUv; varying vec2 vUv; varying vec3 vLight;
      attribute float aPart2; attribute float aW; attribute vec3 aPos2;
      uniform sampler2D uBones; uniform vec2 uBoneSize;
      vec4 bfetch(float x, float y) { return texture2D(uBones, (vec2(x, y) + 0.5) / uBoneSize); }
      void main() {
        float x = aPart * 3.0;
        vec4 r0 = bfetch(x, aInst), r1 = bfetch(x + 1.0, aInst), r2 = bfetch(x + 2.0, aInst);
        mat4 m = mat4(r0.x, r1.x, r2.x, 0.0, r0.y, r1.y, r2.y, 0.0, r0.z, r1.z, r2.z, 0.0, r0.w, r1.w, r2.w, 1.0);
        vec4 wp = m * vec4(position, 1.0);
        vec3 wn = normalize(mat3(m) * normal);
        if (aW > 0.001) { // stretch the skin across the joint: also follow the neighbouring body part
          float x2 = aPart2 * 3.0;
          vec4 s0 = bfetch(x2, aInst), s1 = bfetch(x2 + 1.0, aInst), s2 = bfetch(x2 + 2.0, aInst);
          mat4 m2 = mat4(s0.x, s1.x, s2.x, 0.0, s0.y, s1.y, s2.y, 0.0, s0.z, s1.z, s2.z, 0.0, s0.w, s1.w, s2.w, 1.0);
          wp = mix(wp, m2 * vec4(aPos2, 1.0), aW);
          wn = normalize(mix(wn, normalize(mat3(m2) * normal), aW));
        }
        float flag = floor(col.a * 8.0 + 0.5);
        vec3 base = col.rgb;
        if (flag < 0.5) base *= aPaint;
        else if (flag < 2.5) base *= aPaint2;
        else if (flag > 5.5 && flag < 6.5) base *= aSkin;
        vColor = shade(base, wn, flag > 3.5 && flag < 4.5 ? 1.0 : 0.0);
        vLight = shade(vec3(1.0), wn, 0.0); vUv = aUv;
        vec4 mv = viewMatrix * wp;
        gl_Position = projectionMatrix * mv;
        vFog = smoothstep(uFogNear, uFogFar, -mv.z);
      }`,
    fragmentShader: FRAG_COMMON + /* glsl */`
      uniform sampler2D uMap; uniform float uUseMap; varying vec2 vUv; varying vec3 vLight;
      void main(){
        vec3 c = vColor;
        if (uUseMap > 0.5) c = texture2D(uMap, vUv).rgb * vLight; // real textures on the new people
        gl_FragColor = vec4(mix(c, uFogColor, vFog), 1.0);
      }`,
  });
  m.userData.setMap = (t) => { m.uniforms.uMap.value = t; m.uniforms.uUseMap.value = 1; };
  return m;
}

function makeWater() {
  return new THREE.ShaderMaterial({
    uniforms: Object.assign({}, U),
    vertexShader: /* glsl */`
      uniform float uFogNear; uniform float uFogFar;
      varying vec3 vW; varying float vFog;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vW = wp.xyz;
        vec4 mv = viewMatrix * wp;
        gl_Position = projectionMatrix * mv;
        vFog = smoothstep(uFogNear, uFogFar, -mv.z);
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uFogColor; uniform float uNight; uniform float uTime; uniform vec3 uSunCol; uniform vec3 uAmb;
      varying vec3 vW; varying float vFog;
      ${WATER_HOLES}
      ${WATER_SHORE}
      void main() {
        holes(vW);
        float w = sin(vW.x * 0.11 + uTime * 0.9) + sin(vW.z * 0.13 - uTime * 0.7) + sin((vW.x + vW.z) * 0.05 + uTime * 0.4);
        vec3 deep = vec3(0.02, 0.32, 0.45); vec3 shallow = vec3(0.1, 0.62, 0.68);
        vec3 c = mix(deep, shallow, 0.5 + 0.12 * w);
        vec2 sh = shore(vW.xz);
        c = mix(c, vec3(0.2, 0.78, 0.74), sh.x * 0.6);
        c *= (uAmb + uSunCol * 0.6);
        c += vec3(0.9, 0.85, 0.7) * smoothstep(2.4, 2.9, w) * 0.25 * (1.0 - uNight);
        c = mix(c, vec3(0.95, 0.97, 1.0) * (uAmb + uSunCol * 0.7), sh.y * 0.8);
        gl_FragColor = vec4(mix(c, uFogColor, vFog), 1.0);
      }`,
  });
}

export const MAT = {};

// ---------------------------------------------------------------- sky + time of day
const SKY_KEYS = [
  // hour, zenith, horizon, sun colour, ambient, night amount
  [0, 0x0b0f2a, 0x2a1d4a, 0x223355, 0x262c48, 1],
  [5, 0x101640, 0x3a2c5c, 0x332e55, 0x2a2e4c, 1],
  [6.3, 0x3b4c9a, 0xff8a6a, 0xff9a70, 0x5a5070, 0.5],
  [8, 0x4f8fdc, 0xffd2a8, 0xffe2c0, 0x7a8098, 0],
  [12, 0x3d8be8, 0xbfe4ff, 0xfff4e0, 0x8e98ac, 0],
  [17, 0x4a86d8, 0xffd8b0, 0xffe0b8, 0x8a8aa0, 0],
  [19, 0x5a3f9a, 0xff6f61, 0xff7a50, 0x6a5078, 0.35],
  [20.3, 0x1c1c55, 0xb04080, 0x5a3a70, 0x3c3a60, 0.85],
  [22, 0x0e1236, 0x34225a, 0x263060, 0x2a2e50, 1],
  [24, 0x0b0f2a, 0x2a1d4a, 0x223355, 0x262c48, 1],
];
const ca = new THREE.Color(), cb = new THREE.Color();
function lerpHex(out, h1, h2, t) { ca.setHex(h1); cb.setHex(h2); out.copy(ca).lerp(cb, t); return out; }

export class Renderer {
  constructor(canvas, qualityKey) {
    this.canvas = canvas;
    this.mobile = isMobileDevice();
    this.setQuality(qualityKey, true);
    const r = new THREE.WebGLRenderer({ canvas, antialias: this.q.aa, powerPreference: 'high-performance', stencil: false, alpha: false });
    if (this.q.ultra && !r.capabilities.isWebGL2) { this.setQuality(this.q.perf ? 'medium' : 'high', true); this.ultraUnsupported = true; } // Ultra needs WebGL2
    this.ultra = !!this.q.ultra;
    r.outputColorSpace = THREE.LinearSRGBColorSpace;
    r.sortObjects = true; // front-to-back for early-z; sky + water drawn last
    this.r = r;
    r.info.autoReset = false; // we reset once per frame so the FPS overlay shows every pass
    G.renderer = r;
    this.scene = new THREE.Scene();
    this.scene.matrixWorldAutoUpdate = true;
    this.camera = new THREE.PerspectiveCamera(65, 1, 0.3, this.q.draw);
    this.dyn = 1;               // dynamic resolution multiplier
    this.frameTimes = [];
    this.hour = 18.2;           // start at golden hour, very Miami
    this.daySpeed = 1 / 40;     // game hours per real second (1 hour = 40 s)
    this.sunDisc = null;
    if (this.ultra) {
      MAT.city = ultraLite({ windows: true, ground: true });
      MAT.lite = ultraLite();
      MAT.liteDouble = ultraLite({ side: THREE.DoubleSide });
      MAT.inst = ultraLite({ physical: true });
      MAT.veh = ultraLite({ physical: true, glassCut: true });
      MAT.makeLite = ultraLite;
      MAT.makeCharMat = ultraChar;
    } else {
      MAT.city = makeLite({ windows: true });
      MAT.lite = makeLite();
      MAT.liteDouble = makeLite({ side: THREE.DoubleSide });
      MAT.inst = makeLite();
      MAT.veh = makeLite({ glassCut: true });
      MAT.makeLite = makeLite;
      MAT.makeCharMat = makeCharMat;
    }
    MAT.basicLite = makeLite; // cheap unlit-ish material (phone FaceTime scene etc.)
    this.buildSky();
    MAT.water = this.ultra ? ultraWaterMaterial(this.skyMat) : makeWater();
    this.buildWater();
    if (this.ultra) this.fx = new UltraFX(this);
    this.resize();
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('orientationchange', () => setTimeout(() => this.resize(), 300));
  }

  setQuality(key, initial) {
    this.qKey = key;
    this.q = QUALITY[key] || QUALITY.medium;
    G.quality = this.q;
    this.altH = 0;
    if (!initial) {
      this.camera.far = this.q.draw;
      this.camera.updateProjectionMatrix();
      this.dyn = 1;
      this.resize();
    }
    U.uFogFar.value = this.q.draw * 0.98;
    U.uFogNear.value = this.q.draw * (this.q.fog !== undefined ? this.q.fog : 0.42);
  }

  // the pixel ratio before dynamic resolution: device DPR, the preset's scale and its pixel budget
  basePixelRatio() {
    let pr = Math.min(window.devicePixelRatio || 1, this.q.maxDpr) * this.q.res;
    const mp = this.mobile ? this.q.maxMP : this.q.maxMPDesktop || this.q.maxMP;
    if (mp) {
      const css = Math.max(1, window.innerWidth * window.innerHeight);
      pr = Math.min(pr, Math.sqrt(mp * 1e6 / css));
    }
    return pr;
  }
  pixelRatio() { return clamp(this.basePixelRatio() * this.dyn, 0.35, 3); }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.r.setPixelRatio(this.pixelRatio());
    this.r.setSize(w, h, true);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (this.fx) this.fx.resize();
  }

  buildSky() {
    const geo = new THREE.SphereGeometry(1, this.ultra ? 32 : 16, this.ultra ? 20 : 10);
    this.skyMat = this.ultra ? ultraSkyMaterial() : new THREE.ShaderMaterial({
      uniforms: { uZen: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3() }, uSunC: { value: new THREE.Color() } },
      vertexShader: `varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }`,
      fragmentShader: `uniform vec3 uZen; uniform vec3 uHor; uniform vec3 uSun; uniform vec3 uSunC; varying vec3 vD;
        void main(){ vec3 d = normalize(vD); float h = max(d.y, 0.0);
          vec3 c = mix(uHor, uZen, pow(h, 0.55));
          float s = max(dot(d, uSun), 0.0);
          c += uSunC * (pow(s, 600.0) * 1.5 + pow(s, 12.0) * 0.25);
          if (d.y < 0.0) c = uHor * 0.9;
          gl_FragColor = vec4(c, 1.0); }`,
      side: THREE.BackSide, depthWrite: false,
    });
    this.sky = new THREE.Mesh(geo, this.skyMat);
    this.sky.frustumCulled = false;
    this.sky.renderOrder = 2;
    this.sky.scale.setScalar(100);
    this.scene.add(this.sky);
  }

  buildWater() {
    const geo = new THREE.PlaneGeometry(1, 1);
    geo.rotateX(-Math.PI / 2);
    this.water = new THREE.Mesh(geo, MAT.water);
    this.water.scale.set(this.q.draw * 2.6, 1, this.q.draw * 2.6);
    this.water.position.y = -1.1;
    this.water.frustumCulled = false;
    this.water.renderOrder = 1;
    this.scene.add(this.water);
  }

  updateTime(dt) {
    this.hour = (this.hour + dt * this.daySpeed) % 24;
    const h = this.hour;
    let i = 0;
    while (i < SKY_KEYS.length - 2 && SKY_KEYS[i + 1][0] <= h) i++;
    const a = SKY_KEYS[i], b = SKY_KEYS[i + 1];
    const t = clamp((h - a[0]) / (b[0] - a[0]), 0, 1);
    const su = this.skyMat.uniforms;
    lerpHex(su.uZen.value, a[1], b[1], t);
    lerpHex(su.uHor.value, a[2], b[2], t);
    lerpHex(U.uSunCol.value, a[3], b[3], t);
    lerpHex(U.uAmb.value, a[4], b[4], t);
    U.uNight.value = lerp(a[5], b[5], t);
    U.uFogColor.value.copy(su.uHor.value).lerp(su.uZen.value, 0.25);
    if (this.fogOverride) U.uFogColor.value.copy(this.fogOverride); // e.g. 40 m under the bay
    // sun arc: rises east (+x), sets west
    const ang = ((h - 6) / 12) * Math.PI;
    const sd = U.uSunDir.value.set(Math.cos(ang), Math.max(Math.sin(ang), 0.15), 0.35).normalize();
    if (h < 5.5 || h > 20.5) sd.set(-0.3, 0.7, 0.4).normalize(); // moonlight
    su.uSun.value.set(Math.cos(ang), Math.sin(ang), 0.35).normalize();
    su.uSunC.value.copy(U.uSunCol.value).multiplyScalar(h > 6 && h < 19.8 ? 1 : 0);
  }

  // dynamic resolution: keeps the frame rate up on weak devices.
  // Judged against the frame budget actually asked for: with the 30 FPS battery saver, 33 ms frames are on target
  // (it used to read them as "slow" and sank to half resolution). Decides about once a second, drops faster the
  // further behind it is, and only climbs back after a run of comfortable windows, so it doesn't bounce (every
  // change reallocates the render targets, which is a hitch of its own).
  adapt(frameMs) {
    this.frameTimes.push(frameMs);
    this.adaptT = (this.adaptT || 0) + frameMs;
    if (this.adaptT < 1000 || this.frameTimes.length < 20) return;
    const ft = this.frameTimes.slice().sort((a, b) => a - b);
    const avg = ft.reduce((a, b) => a + b, 0) / ft.length;
    const p80 = ft[Math.floor(ft.length * 0.8)];
    this.frameTimes.length = 0; this.adaptT = 0;
    this.fps = 1000 / avg;
    const cap = (G.save && G.save.data.settings.fpsCap) || 60;
    const budget = 1000 / Math.min(cap, 60);
    const minDyn = this.q.minDyn || 0.5;
    let nd = this.dyn;
    // did the last drop help? If not, the GPU isn't the bottleneck (iOS Low Power Mode caps Safari at 30 FPS, or
    // the CPU is busy): put the sharpness back and leave it alone for a while
    if (this.dropCheck) {
      const d = this.dropCheck; this.dropCheck = null;
      if (avg > d.avg * 0.95) { this.dyn = d.dyn; this.r.setPixelRatio(this.pixelRatio()); this.holdOff = 20; return; }
    }
    if (this.holdOff > 0) { this.holdOff--; return; }
    if (avg > budget * 1.3) {
      nd = Math.max(minDyn, this.dyn * clamp(Math.sqrt(budget / avg), 0.8, 0.95)); this.goodRuns = 0;
      if (nd < this.dyn - 0.01) this.dropCheck = { avg, dyn: this.dyn };
    }
    else if (p80 < budget * 1.08) { this.goodRuns = (this.goodRuns || 0) + 1; if (this.goodRuns >= 3) { nd = Math.min(1, this.dyn + 0.05); this.goodRuns = 0; } }
    else this.goodRuns = 0;
    if (Math.abs(nd - this.dyn) > 0.01) { this.dyn = nd; this.r.setPixelRatio(this.pixelRatio()); }
  }

  render(dt) {
    U.uTime.value += dt;
    this.r.info.reset();
    const cam = this.camera;
    this.sky.position.copy(cam.position);
    this.water.position.x = Math.round(cam.position.x / 20) * 20;
    this.water.position.z = Math.round(cam.position.z / 20) * 20;
    // up in a helicopter or a plane: the far plane and the fog stretch with height so the ground under you stays in
    // view (its reach across the ground stays what it is on foot, so no more of the city gets drawn)
    const q = this.q, h = Math.max(0, cam.position.y - 30);
    if (Math.abs(h - (this.altH || 0)) > 3 || (h === 0 && this.altH)) {
      this.altH = h;
      const k = Math.hypot(1, h / q.draw);
      cam.far = q.draw * k; cam.updateProjectionMatrix();
      U.uFogFar.value = q.draw * 0.98 * k; U.uFogNear.value = q.draw * (q.fog !== undefined ? q.fog : 0.42) * k;
    }
    if (this.fx) { this.fx.update(dt); this.fx.render(this.scene, cam); }
    else this.r.render(this.scene, cam);
    if (this.overlay) this.overlay(this.r); // phone FaceTime etc. drawn straight onto the canvas
  }
}
