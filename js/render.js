import * as THREE from './three.js';
import { PIPE } from './three.js';
import { G, clamp, lerp } from './game.js';
import { ultraLite, ultraGlass, ultraChar, ultraSkyMaterial, ultraWaterMaterial, UltraFX } from './ultra.js';

THREE.ColorManagement.enabled = false; // we work directly in display colours (cheaper + predictable)

// ---------------------------------------------------------------- quality presets
export const QUALITY = {
  low: { name: 'Low', res: 0.6, maxDpr: 1, draw: 240, view: 1600, mid: 430, traffic: 11, peds: 20, palms: 0.45, aa: false, lodDist: 45, carNear: 7, charDist: 70, small: true, lite: true },
  medium: { name: 'Medium', res: 0.8, maxDpr: 1.5, draw: 360, view: 1900, mid: 600, traffic: 22, peds: 44, palms: 0.8, aa: false, lodDist: 70, carNear: 10, charDist: 110, lite: true },
  high: { name: 'High', res: 1, maxDpr: 2, draw: 520, view: 2800, mid: 900, traffic: 30, peds: 66, palms: 1, aa: true, lodDist: 110, carNear: 18, charDist: 160 },
  // Ultra: PBR + shadows + bloom + interior-mapped windows + hi-res models + cutscenes + smarter AI
  // Ultra (Performance): the Ultra look on a Low/Medium budget: heavy fog, low res, half-rate small shadows, cheap bloom, FXAA
  ultraperf: { name: 'Ultra (Performance)', res: 0.62, maxDpr: 1, draw: 260, view: 1700, mid: 450, traffic: 15, peds: 28, palms: 0.5, aa: false, lodDist: 50, carNear: 12, charDist: 80, ultra: true, perf: true, details: false, small: true, lite: true },
  // maxMP: pixel budget (megapixels). A Retina iPad at full DPR is ~4 MP of PBR + shadows + bloom per frame,
  // which is what made Ultra crawl there; 2.2 MP is about 1080p and still looks sharp on a tablet. Desktop GPUs get
  // more room (4.6 MP covers 1440p).
  ultra: { name: 'Ultra', res: 1, maxDpr: 2, maxMP: 2.2, maxMPDesktop: 4.6, minDyn: 0.6, minDynDesktop: 0.75, draw: 680, view: 3600, mid: 1250, traffic: 38, peds: 90, palms: 1, aa: false, lodDist: 150, carNear: 26, charDist: 220, ultra: true, details: true },
  // Ultra (Extra): for strong GPUs. Full device resolution (no 1080p budget), resolution only drops a little when
  // it has to, 4x MSAA everywhere, sharper and wider sun shadows, more street lamps lighting the scene, a richer
  // bloom with a light-shaft pass, the city drawn ~40% further with the fog pushed back, and busier streets.
  extra: { name: 'Ultra (Extra)', res: 1, maxDpr: 3, maxMP: 6, maxMPDesktop: 9, minDyn: 0.85, draw: 950, view: 4800, mid: 2000, traffic: 50, peds: 130, palms: 1, aa: false, lodDist: 230, carNear: 45, charDist: 300, ultra: true, details: true, extra: true },
  // Ultra (Photo): only inside the Photo Studio, where nothing moves and a frame may take as long as it wants. Extra's
  // pipeline with bigger shadow maps (and a second one for the whole city), reflections and contact shadows at full
  // resolution, cars that mirror what really stands around them, and a view twice as far. Never one of the slider's stops
  photo: { name: 'Ultra (Photo)', res: 1, maxDpr: 3, maxMP: 3.2, maxMPDesktop: 9, minDyn: 1, draw: 1900, view: 5200, mid: 5200, traffic: 36, peds: 44, palms: 1, aa: false, lodDist: 800, carNear: 120, charDist: 700, ultra: true, details: true, extra: true, photo: true, fog: 0.5 },
};
// Ultra, Ultra (Performance) and Ultra (Extra) build different lighting pipelines (shadow maps, lamps, MSAA): moving
// between them needs a fresh start, the same as going in or out of Ultra
// the sliders under Advanced Graphics (gfx.js): how much more or less than what the level itself has. 1 = as it comes
export const ADV = { traffic: 1, people: 1, parked: 1, events: 1, view: 1, detail: 1, res: 1, shade: true, mirror: true, glow: true };
export function tuned(q) {
  const a = Object.assign({}, ADV, G.save && G.save.data.settings.adv); if (q.photo) return Object.assign({ parked: 16, events: 0 }, q);
  return Object.assign({}, q, { traffic: Math.round(q.traffic * a.traffic), peds: Math.round(q.peds * a.people), parked: Math.round(q.traffic * 0.5 * a.parked), events: a.events, view: q.view * a.view, mid: q.mid * a.view, draw: q.draw * (1 + (a.view - 1) * 0.5), lodDist: q.lodDist * a.detail, carNear: q.carNear * a.detail, charDist: q.charDist * a.detail, detail: a.detail, res: q.res * a.res, shade: a.shade, mirror: a.mirror, glow: a.glow });
}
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
  // the sky (linear light, Ultra) and the weather (weather.js writes these, both pipelines read them)
  uSkyZ: { value: new THREE.Color() }, uSkyH: { value: new THREE.Color() }, uSkyS: { value: new THREE.Color() }, uSunL: { value: new THREE.Color(1, 1, 1) },
  uSunV: { value: new THREE.Vector3(0, 1, 0) },   // where the sun really is (uSunDir never dips under the horizon)
  tReal: { value: null }, uReal: { value: new THREE.Vector4(0, 0, 0, 0) }, uRealH: { value: 1 }, uRealN: { value: 1 }, // Ultra (Photo): a picture of what stands around (studiofx.js), where it was taken and how far it counts, how high over the ground
  uCloud: { value: 0.1 }, uWet: { value: 0 }, uRain: { value: 0 }, uFlash: { value: 0 }, uWind: { value: new THREE.Vector2() },
  tSunA: { value: null }, tSunB: { value: null }, tOpen: { value: null }, uBake: { value: new THREE.Vector4(0, 0, 1, 1) }, uBakeK: { value: new THREE.Vector3(0, 0, 4) }, // baked light (bakelight.js)
  uHaze: { value: 0.0002 }, uFogOwn: { value: 0 },
  uWb: { value: new THREE.Vector3(1, 1, 1) }, uLk: { value: new THREE.Vector3(0, 1, 0) }, // colour grading below Ultra (see GRADE)
  uInTint: { value: new THREE.Vector3(1, 1, 1) }, // the colour of the light in the room you're in (heist floors, lobbies)
  uIndoor: { value: 0 },   // 0 outside .. 1 inside a building (steady warm interior light, any time of day)
  // holes in the sea: the base lift shafts go below sea level, and the sea plane under the map showed through them
  // (from above, the shaft looked flooded). x, z, radius (0 = unused)
  uHoles: { value: [0, 1, 2, 3, 4, 5].map(() => new THREE.Vector4(0, 0, 0, 0)) },
  // the shallows + surf + boat wakes (water.js): a blurred land mask over the world, and the wake points
  uLand: { value: (() => { const t = new THREE.DataTexture(new Uint8Array([0]), 1, 1, THREE.RedFormat, THREE.UnsignedByteType); t.unpackAlignment = 1; t.needsUpdate = true; return t; })() },
  uLandBox: { value: new THREE.Vector4(0, 0, 0, 0) },
  uWake: { value: Array.from({ length: 20 }, () => new THREE.Vector4(0, 0, 0, 0)) },
};
// baked light: how much sun gets to a spot in the world, 0 to 1 (bakedGap: how deep in the shade it is, in metres), and
// how much sky it sees
export const BAKED = /* glsl */`
uniform sampler2D tSunA; uniform sampler2D tSunB; uniform sampler2D tOpen; uniform vec4 uBake; uniform vec3 uBakeK;
float bakedGap(vec3 w, vec3 n) {
  vec2 q = (w.xz + n.xz * uBakeK.z * 1.3 - uBake.xy) * uBake.zw; if (uBakeK.y < 0.5 || q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) return -50.0;
  return mix(texture2D(tSunA, q).r, texture2D(tSunB, q).r, uBakeK.x) - w.y - 0.35;
}
float bakedSun(vec3 w, vec3 n) { return 1.0 - smoothstep(0.0, 1.4, bakedGap(w, n)); }
float bakedSky(vec3 w, vec3 n) { vec2 q = (w.xz + n.xz * uBakeK.z * 1.3 - uBake.xy) * uBake.zw; if (uBakeK.y < 0.5 || q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) return 1.0; return mix(texture2D(tOpen, q).r, 1.0, smoothstep(0.0, 30.0, w.y)); }
`;
const WATER_HOLES = `uniform vec4 uHoles[6];
void holes(vec3 w) { for (int i = 0; i < 6; i++) { vec4 h = uHoles[i]; if (h.z > 0.0 && distance(w.xz, h.xy) < h.z) discard; } }
`;
export { WATER_HOLES };
// shore(p): x = how shallow (near land), y = foam (the surf line + boat wakes)
export const WATER_SHORE = `uniform sampler2D uLand; uniform vec4 uLandBox; uniform vec4 uWake[20];
float foamN(vec2 p) { return 0.5 + 0.5 * sin(p.x * 0.9 + sin(p.y * 0.7 + uTime * 0.6) * 2.0) * sin(p.y * 1.1 - uTime * 0.8 + sin(p.x * 0.5) * 1.5); }
vec2 shore(vec2 p) {
  float m = uLandBox.z > 0.0 ? texture2D(uLand, (p - uLandBox.xy) * uLandBox.zw).r : 0.0;
  float shallow = smoothstep(0.02, 0.5, m);
  float band = smoothstep(0.2, 0.4, m) * (1.0 - smoothstep(0.5, 0.7, m));
  float foam = band * (0.5 + 0.5 * sin(m * 40.0 - uTime * 1.7)) * smoothstep(0.3, 0.8, foamN(p * 0.6));
  // the wake is one shape round a boat's whole way: foam along its two edges, churned white close behind the stern
  float wk = 0.0;
  if (uWake[1].w > 0.0) {
    float m = 1e3, wa = 0.0, ws = 0.0, wd = 0.0, wr = 1.0;
    for (int i = 0; i < 19; i++) {
      vec4 a = uWake[i], b = uWake[i + 1];
      if (a.w <= 0.0 && b.w <= 0.0) break;
      if (a.w <= 0.0 || b.w <= 0.0) continue; // (between two boats)
      vec2 ab = b.xy - a.xy;
      float t = clamp(dot(p - a.xy, ab) / max(dot(ab, ab), 0.01), 0.0, 1.0), age = mix(a.z, b.z, t), d = length(p - a.xy - ab * t), r = 0.9 + age * 1.35;
      if (d - r < m) { m = d - r; wa = age; ws = mix(a.w, b.w, t); wd = d; wr = r; }
    }
    float edge = 1.0 - smoothstep(0.0, 0.45 + wa * 0.4, abs(m)), mid = (1.0 - smoothstep(wr * 0.25, wr * 0.9, wd)) * (1.0 - smoothstep(0.0, 2.6, wa));
    float n = 0.55 * foamN(p * 2.3) + 0.45 * foamN(p.yx * 5.1 + 7.0);
    wk = ws * max(edge * 0.7, mid) * smoothstep(wa * 0.14 - 0.3, wa * 0.14 + 0.3, n);
  }
  return vec2(shallow, clamp(foam + wk, 0.0, 1.0));
}
`;

// flags stored in the colour alpha channel, decoded as floor(alpha*8+0.5) (see tools/convert_models.py):
//   0 paint (tinted) · 2 tinted emissive (sirens) / pants on people · 3 rubber · 4 emissive · 5 metal
//   6 windows (city) / skin (people) · 7 glass · 8 plain
const VERT_COMMON = /* glsl */`
attribute vec4 col;
uniform vec3 uSunDir; uniform vec3 uSunCol; uniform vec3 uAmb; uniform float uNight; uniform float uIndoor; uniform vec3 uInTint; uniform float uFlash;
uniform float uFogNear; uniform float uFogFar;
varying vec3 vColor; varying float vFog;
${BAKED}
float gSun = 1.0; float gSky = 1.0;
void baked(vec3 w, vec3 n) { if (uIndoor < 0.99) { gSun = mix(bakedSun(w, n), 1.0, uIndoor); gSky = mix(0.7 + 0.3 * bakedSky(w, n), 1.0, uIndoor); } }
vec3 shade(vec3 base, vec3 wn, float emissive) {
  float diff = max(dot(wn, uSunDir), 0.0);
  vec3 light = uAmb * (0.66 + 0.16 * wn.y) * gSky + uSunCol * diff * 0.62 * gSun;
  // indoors: ceiling lights from above + warm bounce off the floor, the same at noon and at 3am
  vec3 inl = vec3(1.03, 0.985, 0.92) * (0.82 + 0.2 * wn.y) + vec3(0.14, 0.12, 0.1) * (1.0 - abs(wn.y));
  light = mix(light, inl * uInTint, uIndoor);
  light += vec3(0.5, 0.52, 0.6) * uFlash * (1.0 - uIndoor);
  vec3 c = base * light;
  if (emissive > 0.5) c = mix(c, base * 1.35, max(uNight, uIndoor) * 0.85 + 0.15);
  return c;
}
`;

export const GRADE = /* glsl */`
uniform vec3 uWb; uniform vec3 uLk;
vec3 look(vec3 c) {
  c = clamp((c * uWb - uLk.z) / (1.0 - uLk.z), 0.0, 1.0); c = mix(c, c * c * (3.0 - 2.0 * c), uLk.x);
  return mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, uLk.y);
}
`;
const FRAG_COMMON = GRADE + /* glsl */`
uniform vec3 uFogColor; uniform float uNight;
varying vec3 vColor; varying float vFog;
`;

// Generic lit material for static + instanced meshes
function makeLite({ windows = false, paint = null, instPaint = false, side = THREE.FrontSide } = {}) {
  const defines = {};
  if (windows) defines.WINDOWS = 1;
  if (instPaint) defines.INST_PAINT = 1;
  return new THREE.ShaderMaterial({
    defines,
    side,
    extensions: { derivatives: windows },
    uniforms: Object.assign({}, U, { uPaint: { value: paint || new THREE.Color(1, 1, 1) } }),
    vertexShader: VERT_COMMON + /* glsl */`
      uniform vec3 uPaint;
      #ifdef INST_PAINT
      attribute vec3 aPaint;
      #endif
      #ifdef WINDOWS
      varying vec3 vWPos; varying vec3 vWN; varying float vFlag; varying float vSub; varying vec3 vDim;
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
        #ifdef WINDOWS
        { vec3 one = shade(vec3(1.0), wn, 0.0); gSun = 0.0; vDim = shade(vec3(1.0), wn, 0.0) / max(one, vec3(0.01)); gSun = 1.0; } // (big walls: the shade is looked up per pixel)
        #else
        baked(wp.xyz, wn);
        #endif
        vColor = shade(base, wn, (flag > 1.5 && flag < 2.5) || (flag > 3.5 && flag < 4.5) ? 1.0 : 0.0);
        #ifdef WINDOWS
          vWPos = wp.xyz; vWN = wn; vFlag = flag; vSub = floor(col.a * 255.0 + 0.5);
        #endif
        vec4 mv = viewMatrix * wp;
        gl_Position = projectionMatrix * mv;
        vFog = smoothstep(uFogNear, uFogFar, -mv.z);
      }`,
    fragmentShader: FRAG_COMMON + /* glsl */`
      #ifdef WINDOWS
      varying vec3 vWPos; varying vec3 vWN; varying float vFlag; varying float vSub; varying vec3 vDim; uniform float uWet; uniform float uIndoor;
      ${BAKED}
      float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float bx(float v, float a, float b) { return step(a, v) * step(v, b); }
      #endif
      void main() {
        vec3 c = vColor;
        #ifdef WINDOWS
        if (uIndoor < 0.99) c *= mix(mix(vDim, vec3(1.0), bakedSun(vWPos, vWN)) * (0.72 + 0.28 * bakedSky(vWPos, vWN)), vec3(1.0), uIndoor);
        if (vFlag > 5.5 && vFlag < 6.5 && abs(vWN.y) < 0.5) {
          // procedural windows: no textures, no extra triangles. The same eight styles Ultra draws (ultra.js FACADE)
          float u = abs(vWN.x) > 0.5 ? vWPos.z * -sign(vWN.x) : vWPos.x * sign(vWN.z);
          float st = floor(vSub + 0.5) - 192.0;
          vec2 cell = vec2(u / 3.2, (vWPos.y - 0.6) / 3.5);
          vec2 f = fract(cell);
          vec4 o = vec4(0.17, 0.83, 0.27, 0.86); float mx = 0.5, dk = 0.0;
          if (st > 0.5) {
            if (st < 1.5) { o = f.x < 0.5 ? vec4(0.14, 0.42, 0.24, 0.84) : vec4(0.58, 0.86, 0.24, 0.84); mx = f.x < 0.5 ? 0.28 : 0.72; }
            else if (st < 2.5) { o = vec4(-0.2, 1.2, 0.3, 0.8); dk = 1.0; }
            else if (st < 3.5) o = vec4(0.3, 0.7, 0.1, 0.8);
            else if (st < 4.5) { o = vec4(0.09, 0.91, 0.2, 0.92); dk = 1.0; }
            else if (st < 5.5) { o = vec4(0.05, 0.95, 0.1, 0.9); mx = 0.36; dk = 1.0; }
            else if (st < 6.5) { o = vec4(0.24, 0.76, 0.22, 0.88); float ax = clamp((f.x - 0.5) / 0.26, -1.0, 1.0); o.w -= 0.16 * (1.0 - sqrt(1.0 - ax * ax)); }
            else { o = vec4(0.16, 0.84, 0.16, 0.9); dk = 1.0; }
          }
          float fa = smoothstep(0.28, 0.75, max(fwidth(cell.x), fwidth(cell.y))); // (windows smaller than a few pixels: their average colour, or they flicker)
          float win = bx(f.x, o.x, o.y) * bx(f.y, o.z, o.w) * step(1.0, cell.y);
          float pane = bx(f.x, o.x + 0.035, o.y - 0.035) * bx(f.y, o.z + 0.03, o.w - 0.03) * (1.0 - bx(f.x, mx - 0.014, mx + 0.014));
          if (st > 3.5 && st < 4.5) { vec2 q = abs(fract((f - o.xz) / vec2(0.205, 0.18)) - 0.5); pane *= step(max(q.x, q.y), 0.44); }
          if (st > 2.5 && st < 3.5) c = mix(c, vec3(0.16, 0.42, 0.44) * (0.55 + 0.6 * (1.0 - uNight)), (bx(f.x, 0.12, 0.285) + bx(f.x, 0.715, 0.88)) * bx(f.y, 0.1, 0.8) * step(1.0, cell.y));
          float r = hash(floor(cell) + floor(vWPos.xz * 0.05) * 7.0), on = mix(step(0.5, r), 0.5, fa); win = mix(win, min(1.0, o.y - o.x) * (o.w - o.z) * step(1.0, cell.y), fa); pane = mix(pane, 0.82, fa); r = mix(r, 0.5, fa);
          vec3 glass = mix(vec3(0.1, 0.15, 0.24), vec3(0.42, 0.6, 0.76), (1.0 - uNight) * (0.25 + 0.5 * f.y + 0.2 * r));
          vec3 lit = mix(vec3(1.0, 0.76, 0.42), vec3(0.8, 0.9, 1.0), step(0.85, fract(r * 3.3))) * (0.75 + 0.35 * r);
          vec3 fr = mix(vec3(0.9, 0.88, 0.84), vec3(0.16, 0.17, 0.2), dk) * (0.35 + 0.6 * (1.0 - uNight));
          c = mix(c * (0.95 + 0.07 * hash(floor(cell * 3.0))), mix(fr, mix(glass, lit, on * uNight), pane), win);
        }
        else if (vFlag > 0.5 && vFlag < 1.5 && abs(vWN.y) < 0.5) {
          // curtain walls (the five styles of ultra.js CURTAIN)
          float u = dot(vWPos.xz, normalize(vec2(-vWN.z, vWN.x)));
          float st = floor(vSub + 0.5) - 32.0;
          vec2 cell = vec2(u / (st < 0.5 ? 1.6 : st < 1.5 ? 1.07 : st < 2.5 ? 1.6 : 3.2), (vWPos.y - 0.6) / 3.5);
          vec2 f = fract(cell);
          float mu = st < 0.5 ? 0.04 : st < 1.5 ? 0.11 : 0.02, sp = st < 0.5 ? 0.17 : st < 1.5 ? 0.05 : st < 2.5 ? 0.34 : 0.07;
          float frame = clamp(step(f.x, mu) + step(1.0 - mu, f.x) + step(f.y, sp) * step(1.0, cell.y), 0.0, 1.0);
          if (st > 3.5) { vec2 d = abs(fract(vec2(u + vWPos.y * 0.55, u - vWPos.y * 0.55) / 9.6) - 0.5); frame = max(frame, step(0.46, max(d.x, d.y))); }
          float fa = smoothstep(0.28, 0.75, max(fwidth(cell.x), fwidth(cell.y))), r = hash(vec2(floor(cell.y), floor(u / 9.6)) + floor(vWPos.xz * 0.02) * 3.0); frame = mix(frame, st > 3.5 ? 0.24 : mu * 2.0 + sp, fa);
          vec3 sky = mix(c * 0.5, mix(uFogColor, vec3(0.5, 0.7, 0.92), 0.55) * (0.45 + 0.55 * c), 0.35 + 0.45 * f.y) * (1.0 - uNight * 0.8);
          vec3 office = vec3(0.98, 0.9, 0.74) * (0.7 + 0.3 * f.y);
          c = mix(mix(sky, office, step(0.55, r) * uNight), st > 1.5 && st < 2.5 ? c * 0.8 + 0.12 * (1.0 - uNight) : c * 0.55, frame);
        }
        else if (vFlag > 7.5) {
          float k = 255.0 - floor(vSub + 0.5); // surface kind (F.ASPH, F.WALK, ...): cheap grain and joints
          if (k > 0.5 && k < 1.5) c *= 0.93 + 0.12 * hash(floor(vWPos.xz * 0.45));
          else if (k > 1.5 && k < 2.5 && vWN.y > 0.5) { vec2 sf = fract(vWPos.xz / 1.5); c *= 0.97 + 0.05 * hash(floor(vWPos.xz / 1.5)) - 0.1 * step(vFog, 0.02) * clamp(step(sf.x, 0.025) + step(sf.y, 0.025), 0.0, 1.0); }
          else if (k > 2.5 && k < 4.5) c *= 0.94 + 0.1 * hash(floor(vWPos.xz * 0.8));
          else if (k > 5.5 && k < 6.5 && vWN.y > 0.25 && vWN.y < 0.97) { vec2 hd = normalize(vWN.xz + 1e-5), tv = vec2(dot(vWPos.xz, vec2(-hd.y, hd.x)) / 0.3, dot(vWPos.xz, hd) / 0.42); c *= 0.9 + 0.2 * hash(floor(tv)) - 0.22 * step(vFog, 0.02) * step(0.78, fract(tv.x)); }
          else if (k > 4.5 && k < 6.5) { float yy = abs(vWN.y) > 0.5 ? vWPos.x * 5.0 : vWPos.y * 6.0; c *= 0.86 + 0.2 * hash(vec2(floor(yy), 3.0)); }
          if (vWN.y > 0.6 && k > 0.5 && k < 9.5 && (k < 4.5 || k > 8.5)) c = mix(c, c * 0.55 + uFogColor * 0.16, uWet);
        }
        #endif
        gl_FragColor = vec4(look(mix(c, uFogColor, vFog)), 1.0);
      }`,
  });
}

// car, boat and aircraft windows: you look through them, they mirror a little of the sky, more of it at a slant.
// (blending keeps the target's alpha: Ultra stores something else there)
export const GLASS_BLEND = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
function makeGlass() {
  return new THREE.ShaderMaterial(Object.assign({
    uniforms: Object.assign({}, U),
    vertexShader: VERT_COMMON + /* glsl */`
      varying vec3 vN; varying vec3 vP;
      void main() {
        vec4 p = vec4(position, 1.0); vec3 n = normal;
        #ifdef USE_INSTANCING
          p = instanceMatrix * p; n = mat3(instanceMatrix) * n;
        #endif
        vec4 wp = modelMatrix * p; vP = wp.xyz; vN = normalize(mat3(modelMatrix) * n); vColor = col.rgb;
        vec4 mv = viewMatrix * wp; gl_Position = projectionMatrix * mv; vFog = smoothstep(uFogNear, uFogFar, -mv.z);
      }`,
    fragmentShader: FRAG_COMMON + /* glsl */`
      uniform vec3 uSunDir; uniform vec3 uSunCol; uniform vec3 uAmb; uniform float uIndoor; varying vec3 vN; varying vec3 vP;
      void main() {
        vec3 n = normalize(vN), v = normalize(cameraPosition - vP), r = reflect(-v, n);
        float f = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 4.0);
        vec3 sky = mix(uFogColor, uFogColor * vec3(0.55, 0.75, 1.0), clamp(r.y * 1.6, 0.0, 1.0)) * mix(0.45, 1.0, smoothstep(-0.12, 0.12, r.y));
        sky = mix(sky, vec3(0.4, 0.37, 0.33), uIndoor);
        float k = 0.12 + 0.6 * f, tint = 0.3 + 0.5 * (1.0 - clamp(dot(vColor, vec3(1.7)), 0.0, 1.0));
        vec3 c = sky * k + uSunCol * pow(max(dot(r, uSunDir), 0.0), 220.0) * 1.4 * (1.0 - uIndoor);
        gl_FragColor = vec4(look(mix(c, uFogColor, vFog)), max(max(tint, k), vFog));
      }`,
  }, GLASS_BLEND));
}

// Character material: all body parts of all characters of one model in ONE draw call.
// Part matrices live in a float texture ("rigid skinning"), looked up in the vertex shader.
function makeCharMat(boneTex, w, h) {
  const m = new THREE.ShaderMaterial({
    uniforms: Object.assign({}, U, { uBones: { value: boneTex }, uBoneSize: { value: new THREE.Vector2(w, h) }, uMap: { value: null }, uUseMap: { value: 0 } }),
    vertexShader: VERT_COMMON + /* glsl */`
      attribute float aPart; attribute float aInst; attribute vec3 aPaint; attribute vec3 aPaint2; attribute vec3 aSkin;
      attribute vec2 aUv; varying vec2 vUv; varying vec3 vLight; attribute vec4 aTuck; attribute float aHide;
      attribute float aPart2; attribute float aW; attribute vec3 aPos2;
      uniform sampler2D uBones; uniform vec2 uBoneSize;
      vec4 bfetch(float x, float y) { return texture2D(uBones, (vec2(x, y) + 0.5) / uBoneSize); }
      void main() {
        float x = aPart * 3.0;
        vec4 r0 = bfetch(x, aInst), r1 = bfetch(x + 1.0, aInst), r2 = bfetch(x + 2.0, aInst);
        mat4 m = mat4(r0.x, r1.x, r2.x, 0.0, r0.y, r1.y, r2.y, 0.0, r0.z, r1.z, r2.z, 0.0, r0.w, r1.w, r2.w, 1.0);
        vec3 pos = position; if (aTuck.x > 0.5 && mod(floor(aHide / aTuck.x), 2.0) > 0.5) { if (aTuck.w < -5.0) pos = vec3(aTuck.y, -aTuck.w - 10.0, aTuck.z); else pos.xz = mix(aTuck.yz, pos.xz, aTuck.w); } // tucked in under bought clothes (garments.js)
        vec4 wp = m * vec4(pos, 1.0);
        vec3 wn = normalize(mat3(m) * normal);
        if (aW > 0.001) { // stretch the skin across the joint: also follow the neighbouring body part
          float x2 = aPart2 * 3.0;
          vec4 s0 = bfetch(x2, aInst), s1 = bfetch(x2 + 1.0, aInst), s2 = bfetch(x2 + 2.0, aInst);
          mat4 m2 = mat4(s0.x, s1.x, s2.x, 0.0, s0.y, s1.y, s2.y, 0.0, s0.z, s1.z, s2.z, 0.0, s0.w, s1.w, s2.w, 1.0);
          wp = mix(wp, m2 * vec4(aPos2 + pos - position, 1.0), aW);
          wn = normalize(mix(wn, normalize(mat3(m2) * normal), aW));
        }
        float flag = floor(col.a * 8.0 + 0.5);
        vec3 base = col.rgb;
        if (flag < 0.5) base *= aPaint;
        else if (flag < 2.5) base *= aPaint2;
        else if (flag > 5.5 && flag < 6.5) base *= abs(aSkin);
        if (aSkin.x < 0.0) base = -aSkin; // a mannequin: one colour all over
        baked(wp.xyz, wn); vColor = shade(base, wn, flag > 3.5 && flag < 4.5 ? 1.0 : 0.0);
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
        gl_FragColor = vec4(look(mix(c, uFogColor, vFog)), 1.0);
      }`,
  });
  m.userData.setMap = (t) => { m.uniforms.uMap.value = t; m.uniforms.uUseMap.value = 1; };
  return m;
}

function makeWater() {
  return new THREE.ShaderMaterial({
    uniforms: Object.assign({}, U),
    vertexShader: /* glsl */`
      varying vec3 vW;
      void main() { vec4 wp = modelMatrix * vec4(position, 1.0); vW = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: /* glsl */`
      ${GRADE}
      uniform vec3 uFogColor; uniform float uNight; uniform float uTime; uniform vec3 uSunCol; uniform vec3 uAmb; uniform float uCloud; uniform float uFogNear; uniform float uFogFar;
      varying vec3 vW;
      ${WATER_HOLES}
      ${WATER_SHORE}
      void main() {
        holes(vW);
        float vFog = smoothstep(uFogNear, uFogFar, distance(vW, cameraPosition)); // (per pixel: the sheet's corners are kilometres apart)
        float w = sin(vW.x * 0.11 + uTime * 0.9) + sin(vW.z * 0.13 - uTime * 0.7) + sin((vW.x + vW.z) * 0.05 + uTime * 0.4);
        vec3 deep = vec3(0.02, 0.3, 0.44); vec3 shallow = vec3(0.08, 0.56, 0.64);
        vec3 c = mix(deep, shallow, 0.5 + 0.12 * w);
        vec2 sh = shore(vW.xz);
        c = mix(c, vec3(0.2, 0.78, 0.74), sh.x * 0.6);
        c *= (uAmb + uSunCol * 0.6);
        c = mix(c, uFogColor * 0.7, uCloud * 0.45);
        c += vec3(0.9, 0.85, 0.7) * smoothstep(2.4, 2.9, w) * 0.25 * (1.0 - uNight) * (1.0 - uCloud);
        c = mix(c, vec3(0.95, 0.97, 1.0) * (uAmb + uSunCol * 0.7), sh.y * 0.8);
        gl_FragColor = vec4(look(mix(c, uFogColor, vFog)), 1.0);
      }`,
  });
}

export const MAT = {};

// ---------------------------------------------------------------- sky + time of day
const SKY_KEYS = [
  // hour, zenith, horizon, sun colour, ambient, night amount
  [0, 0x0a1430, 0x263058, 0x3c5086, 0x3e4666, 1],
  [5, 0x0e1a3c, 0x343862, 0x46507c, 0x424868, 1],
  [6.3, 0x34549e, 0xf29a70, 0xffa070, 0x62606e, 0.5],
  [8, 0x3f86dc, 0xf6d4ac, 0xffe4c0, 0x7e8494, 0],
  [12, 0x2a7ae0, 0xa8d8f6, 0xfff6e4, 0x929aa8, 0],
  [16.5, 0x3a80d6, 0xcfe0ea, 0xfff0d0, 0x8e92a0, 0],
  [18, 0x4470bc, 0xffc080, 0xffc078, 0x86849a, 0],
  [19, 0x3c4c94, 0xff8a5c, 0xff9058, 0x746c8c, 0.35],
  [20.3, 0x1c2a60, 0x6a4a7c, 0x6a5a86, 0x545074, 0.85],
  [22, 0x0c1634, 0x283260, 0x3c5088, 0x42496a, 1],
  [24, 0x0a1430, 0x263058, 0x3c5086, 0x3e4666, 1],
];
// Low, Medium and High have no pass over the finished picture, so every material does its own bit of grading (GRADE):
// white balance, then [film curve, saturation, where black starts]. Ultra leaves these alone (ultra.js LOOKS)
const LITE_LOOKS = { day: [1.13, 1.1, 1.07, 0.32, 1.1, 0.015], gold: [1.24, 1.16, 1.1, 0.3, 1.1, 0.015], night: [1.38, 1.34, 1.3, 0.16, 1.06, 0.004], storm: [1.24, 1.24, 1.22, 0.34, 1.04, 0.03], room: [1.0, 1.0, 0.985, 0.2, 1.06, 0.015] };
const _lk = [0, 0, 0, 0, 0, 0], lkMix = (L, k) => { for (let i = 0; i < 6; i++) _lk[i] = lerp(_lk[i], L[i], k); };
// Ultra's sky, in linear light: hour, zenith, horizon, sun glow, sun light, brightness of the sky, of the glow
const SKY_HDR = [
  [0, 0x0d1a3c, 0x2a3260, 0x000000, 0x9db4e8, 0.62, 0],
  [5, 0x101c42, 0x333564, 0x000000, 0x9db0e0, 0.6, 0],
  [5.8, 0x26387c, 0xa8627c, 0xff6a40, 0xe08a70, 0.68, 0.9],
  [6.4, 0x3a5cb0, 0xf09a72, 0xff8a48, 0xffa066, 0.8, 1.6],
  [7.4, 0x3f7ad0, 0xf8c79a, 0xffb270, 0xffc48c, 0.98, 1.6],
  [9, 0x2f78d8, 0xb4d6f2, 0xffe2b8, 0xffecd2, 1.05, 1.1],
  [13, 0x1f68d4, 0x9ccdf2, 0xfff2dc, 0xfff6e6, 1.1, 1.0],
  [16, 0x2a70d0, 0xb9d2e6, 0xffe4b8, 0xffe9c4, 1.06, 1.2],
  [17.4, 0x3a72c4, 0xf2c890, 0xffbe6c, 0xffc47c, 1.04, 1.6],
  [18.3, 0x3f66b4, 0xffb06a, 0xff9238, 0xffa04c, 1.0, 1.9],
  [18.9, 0x3a5098, 0xff8c5a, 0xff6c28, 0xff7e3a, 0.9, 2.0],
  [19.5, 0x283c82, 0xc4687a, 0xff5238, 0xb0707c, 0.72, 1.1],
  [20.4, 0x14245a, 0x54407a, 0x50203c, 0x8090cc, 0.62, 0.2],
  [21.6, 0x0d1a3e, 0x2c3464, 0x000000, 0x9db4e8, 0.62, 0],
  [24, 0x0d1a3c, 0x2a3260, 0x000000, 0x9db4e8, 0.62, 0],
];
const _up = new THREE.Vector3(0, 1, 0), _gray = new THREE.Color(), _tmpC = new THREE.Color();
const ca = new THREE.Color(), cb = new THREE.Color();
function lerpHex(out, h1, h2, t) { ca.setHex(h1); cb.setHex(h2); out.copy(ca).lerp(cb, t); return out; }

G.skyKeys = SKY_HDR;
export class Renderer {
  constructor(canvas, qualityKey) {
    this.canvas = canvas;
    this.mobile = isMobileDevice();
    this.setQuality(qualityKey, true);
    const r = new THREE.WebGLRenderer({ canvas, antialias: this.q.aa, powerPreference: 'high-performance', stencil: false, alpha: false });
    if (this.q.ultra && !r.capabilities.isWebGL2) { this.setQuality(this.q.perf ? 'medium' : 'high', true); this.ultraUnsupported = true; } // Ultra needs WebGL2
    this.ultra = PIPE.linear = !!this.q.ultra;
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
      MAT.veh = ultraLite({ physical: true });
      MAT.glass = ultraGlass();
      MAT.makeLite = ultraLite;
      MAT.makeCharMat = ultraChar;
    } else {
      MAT.city = makeLite({ windows: true });
      MAT.lite = makeLite();
      MAT.liteDouble = makeLite({ side: THREE.DoubleSide });
      MAT.inst = makeLite();
      MAT.veh = makeLite();
      MAT.glass = makeGlass();
      MAT.makeLite = makeLite;
      MAT.makeCharMat = makeCharMat;
    }
    MAT.basicChar = makeCharMat;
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
    this.q = tuned(QUALITY[key] || QUALITY.medium);
    G.quality = this.q;
    this.altH = 0; this.drawn = 0;
    if (!initial && this.fx && (this.fx.perf !== !!this.q.perf || this.fx.extra !== !!this.q.extra || this.fx.photo !== !!this.q.photo)) { // another Ultra level: new shadow maps, lamps and buffers, no restart
      this.fx.dispose();
      this.fx = new UltraFX(this); if (this.skyMat.defines) this.skyMat.defines.OCT = this.q.photo ? 6 : this.q.perf ? 3 : 4;
      this.scene.traverse((o) => { const m = o.material; if (m) for (const x of Array.isArray(m) ? m : [m]) x.needsUpdate = true; });
    }
    if (!initial) {
      this.dyn = 1;
      this.resize();
    }
  }

  // the pixel ratio before dynamic resolution: device DPR, the preset's scale and its pixel budget
  basePixelRatio() {
    if (this.box && this.box.pr) return this.box.pr; // a photo, exactly as many pixels as asked for
    let pr = Math.min(window.devicePixelRatio || 1, this.q.maxDpr) * this.q.res;
    const mp = this.mobile ? this.q.maxMP : this.q.maxMPDesktop || this.q.maxMP;
    if (mp) {
      const css = Math.max(1, (this.box ? this.box.w * this.box.h : window.innerWidth * window.innerHeight));
      pr = Math.min(pr, Math.sqrt(mp * 1e6 / css));
    }
    return pr;
  }
  pixelRatio() { return this.box && this.box.pr ? this.box.pr : clamp(this.basePixelRatio() * this.dyn, 0.35, 3); }

  resize() {
    const w = this.box ? this.box.w : window.innerWidth, h = this.box ? this.box.h : window.innerHeight; // (box: the photo studio shows the world in a frame)
    this.r.setPixelRatio(this.pixelRatio());
    this.r.setSize(w, h, true);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (this.fx) this.fx.resize();
  }

  buildSky() {
    const geo = new THREE.SphereGeometry(1, this.ultra ? 32 : 16, this.ultra ? 20 : 10);
    this.skyMat = this.ultra ? ultraSkyMaterial() : new THREE.ShaderMaterial({
      uniforms: { uZen: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3() }, uSunC: { value: new THREE.Color() }, uFogColor: U.uFogColor, uCloud: U.uCloud, uNight: U.uNight, uFlash: U.uFlash, uWind: U.uWind, uWb: U.uWb, uLk: U.uLk },
      vertexShader: `varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }`,
      fragmentShader: `${GRADE} uniform vec3 uZen; uniform vec3 uHor; uniform vec3 uSun; uniform vec3 uSunC; uniform vec3 uFogColor; uniform float uCloud; uniform float uNight; uniform float uFlash; uniform vec2 uWind; varying vec3 vD;
        float hh(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hh(i), hh(i + vec2(1.0, 0.0)), f.x), mix(hh(i + vec2(0.0, 1.0)), hh(i + vec2(1.0, 1.0)), f.x), f.y); }
        void main(){ vec3 d = normalize(vD); float h = max(d.y, 0.0);
          vec3 c = mix(uHor, uZen, pow(h, 0.55));
          float s = max(dot(d, uSun), 0.0);
          c += uSunC * (pow(s, 600.0) * 1.5 + pow(s, 12.0) * 0.25) * (1.0 - uCloud * 0.9);
          if (d.y > 0.02) { vec2 u = d.xz / (d.y + 0.14) * 1.3 + uWind; float cl = n(u) * 0.6 + n(u * 2.3 + 4.0) * 0.4;
            cl = smoothstep(mix(0.6, 0.12, uCloud), mix(0.86, 0.6, uCloud), cl) * smoothstep(0.02, 0.2, d.y);
            c = mix(c, mix(uHor, vec3(1.0), 0.45 * (1.0 - uNight) * (1.0 - uCloud * 0.7)) * mix(1.0, 0.8, uCloud), cl * 0.75); }
          c += vec3(0.5, 0.55, 0.7) * uFlash;
          c = mix(uFogColor, c, smoothstep(-0.01, 0.1, d.y)); // (the haze over the horizon: what is furthest away melts into it)
          gl_FragColor = vec4(look(c), 1.0); }`,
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
    // clouds: the blue goes grey, the sun goes flat
    const cloud = U.uCloud.value, day = 1 - U.uNight.value;
    if (!this.ultra && cloud > 0.01) {
      const k = cloud * 0.8;
      su.uZen.value.lerp(_gray.setRGB(0.10 + 0.36 * day, 0.11 + 0.39 * day, 0.16 + 0.42 * day), k);
      su.uHor.value.lerp(_gray.setRGB(0.15 + 0.50 * day, 0.14 + 0.54 * day, 0.20 + 0.56 * day), k);
      U.uSunCol.value.multiplyScalar(1 - cloud * 0.72);
      U.uAmb.value.lerp(_gray.setRGB(0.16 + 0.36 * day, 0.17 + 0.38 * day, 0.25 + 0.38 * day), k * 0.7);
    }
    if (!this.ultra) {
      const ind = U.uIndoor.value, sun = Math.sin(((h - 6) / 12.9) * Math.PI); _lk.splice(0, 6, ...LITE_LOOKS.day);
      lkMix(LITE_LOOKS.gold, clamp((0.45 - sun) * 3, 0, 1) * (1 - cloud)); lkMix(LITE_LOOKS.storm, clamp((cloud - 0.55) * 2.5, 0, 1)); lkMix(LITE_LOOKS.night, U.uNight.value); lkMix(LITE_LOOKS.room, ind);
      U.uWb.value.set(_lk[0], _lk[1], _lk[2]); U.uLk.value.set(_lk[3], _lk[4], _lk[5]);
    }
    U.uFogColor.value.copy(su.uHor.value).lerp(su.uZen.value, 0.25);
    U.uFogOwn.value = this.fogOverride ? 1 : 0;
    if (this.fogOverride) U.uFogColor.value.copy(this.fogOverride); // e.g. 40 m under the bay
    // sun arc: rises east (+x), sets west
    const ang = ((h - 6) / 12.9) * Math.PI;
    const sd = U.uSunDir.value.set(Math.cos(ang), Math.max(Math.sin(ang), 0.15), 0.35).normalize();
    if (h < 5.5 || h > 20) sd.set(-0.3, 0.7, 0.4).normalize(); // moonlight
    U.uSunV.value.set(Math.cos(ang), Math.sin(ang), 0.35).normalize();
    if (this.sunTurn) { sd.applyAxisAngle(_up, this.sunTurn); U.uSunV.value.applyAxisAngle(_up, this.sunTurn); }
    su.uSun.value.copy(U.uSunV.value);
    su.uSunC.value.copy(U.uSunCol.value).multiplyScalar(h > 6 && h < 19.8 ? 1 : 0);
    if (this.ultra) this.skyHDR(h, cloud);
  }

  // the same clock for Ultra, in linear light
  skyHDR(h, cloud) {
    let i = 0;
    while (i < SKY_HDR.length - 2 && SKY_HDR[i + 1][0] <= h) i++;
    const a = SKY_HDR[i], b = SKY_HDR[i + 1], t = clamp((h - a[0]) / (b[0] - a[0]), 0, 1);
    const mix = (c, k) => { c.setHex(a[k]).convertSRGBToLinear(); _tmpC.setHex(b[k]).convertSRGBToLinear(); return c.lerp(_tmpC, t); };
    const sb = lerp(a[5], b[5], t), day = 1 - U.uNight.value;
    const Z = mix(U.uSkyZ.value, 1).multiplyScalar(sb), H = mix(U.uSkyH.value, 2).multiplyScalar(sb);
    mix(U.uSkyS.value, 3).multiplyScalar(lerp(a[6], b[6], t) * (1 - cloud * 0.8));
    mix(U.uSunL.value, 4);
    // the dip between sunset and moonrise: the light fades out and in again instead of jumping across the sky
    const gap = Math.min(Math.abs(h - 20), Math.abs(h - 5.5));
    U.uSunL.value.multiplyScalar(clamp(gap / 0.5, 0, 1));
    if (cloud > 0.01) {
      const k = cloud * 0.85, l = 0.012 + 0.34 * day;
      Z.lerp(_gray.setRGB(l * 0.84, l * 0.9, l * 1.0), k);
      H.lerp(_gray.setRGB(l * 1.24 + 0.006 * (1 - day), l * 1.24, l * 1.27 + 0.01 * (1 - day)), k);
      U.uSunL.value.lerp(_gray.setRGB(0.75, 0.8, 0.9), k * 0.7);
    }
  }

  // dynamic resolution: keeps the frame rate up on weak devices.
  // Judged against the frame budget actually asked for: with the 30 FPS battery saver, 33 ms frames are on target
  // (it used to read them as "slow" and sank to half resolution). Decides about once a second, drops faster the
  // further behind it is, and only climbs back after a run of comfortable windows, so it doesn't bounce (every
  // change reallocates the render targets, which is a hitch of its own).
  // It only looks at ordinary frames: a hidden window (one frame a second), a single stall (something loading), the
  // moments after a jump across town and the first seconds say nothing about what the graphics chip can do, and used to
  // leave the picture blurry for half a minute. It takes two slow seconds in a row, and sharpness comes back quickly.
  adapt(frameMs) {
    const calm = this.calmT = (this.calmT || 0) + frameMs, S = G.city && G.city.stream;
    if (document.hidden || frameMs >= 240 || (S && S.hurry > 0) || calm < 4000) { if (frameMs >= 240 || document.hidden) this.calmT = 2500; this.frameTimes.length = 0; this.adaptT = 0; this.slow = 0; this.dropCheck = null; return; }
    if (frameMs > 90 && (this.lastMs || 0) < 60) { this.lastMs = frameMs; return; }
    this.lastMs = frameMs;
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
    const minDyn = (!this.mobile && this.q.minDynDesktop) || this.q.minDyn || 0.5;
    let nd = this.dyn;
    // did the last drop help? If not, the GPU isn't the bottleneck (iOS Low Power Mode caps Safari at 30 FPS, or
    // the CPU is busy): put the sharpness back and leave it alone for a while
    if (this.dropCheck) {
      const d = this.dropCheck; this.dropCheck = null;
      if (avg > d.avg * 0.95) { this.dyn = d.dyn; this.r.setPixelRatio(this.pixelRatio()); this.holdOff = 20; return; }
    }
    if (this.holdOff > 0) { this.holdOff--; return; }
    if (avg > budget * 1.3) {
      if (++this.slow < 2 && avg < budget * 2.2) { this.goodRuns = 0; return; }
      nd = Math.max(minDyn, this.dyn * clamp(Math.sqrt(budget / avg), 0.8, 0.95)); this.goodRuns = 0;
      if (nd < this.dyn - 0.01) this.dropCheck = { avg, dyn: this.dyn };
    }
    else if (p80 < budget * 1.08) { this.goodRuns = (this.goodRuns || 0) + 1; this.slow = 0; if (this.goodRuns >= 2) { nd = Math.min(1, this.dyn + 0.1); this.goodRuns = 0; } }
    else { this.goodRuns = 0; this.slow = 0; }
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
    // (reach: something wants to see further than this level of graphics shows, like the golf course from above)
    // (view: how far the simple city behind the real one goes, far.js. Heavy rain swallows half of it)
    const q = this.q, h = Math.max(0, cam.position.y - 30), own = !!this.fogOverride, D = own ? q.draw : Math.max(this.view || q.view || q.draw, this.reach || 0), k = Math.hypot(1, h / D), rain = clamp((U.uRain.value || 0) * 0.5, 0, 0.5) * (this.reach ? 0 : 1), f = this.reach ? 0.85 : own ? 0.42 : q.fog !== undefined ? q.fog : 0.12; // (own: deep under the sea)
    if (D !== this.drawn) { this.drawn = D; this.altH = -1; this.water.scale.set(D * 2.6, 1, D * 2.6); }
    if (Math.abs(h - this.altH) > 3 || (h === 0 && this.altH)) { this.altH = h; cam.far = D * k; cam.updateProjectionMatrix(); }
    U.uFogFar.value = D * 0.98 * k * (1 - rain); U.uFogNear.value = D * f * k * (1 - rain);
    if (G.city && G.city.far) { G.city.far.bake.update(dt); G.city.far.update(cam); }
    if (this.fx) this.fx.update(dt);
    if (this.post) this.post.drawScene(this.scene, cam); // (the photo studio finishes the picture itself)
    else if (this.fx) this.fx.render(this.scene, cam);
    else this.r.render(this.scene, cam);
    if (G.city) G.city.stream.shown();
    if (this.overlay) this.overlay(this.r); // phone FaceTime etc. drawn straight onto the canvas
  }
}
