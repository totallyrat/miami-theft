// ULTRA graphics: physically based materials, sun shadows, sky reflections, street-light pools,
// interior-mapped windows, HDR bloom, filmic tone mapping and colour grading.
// Everything here is only created when the Ultra preset is picked, so slow devices never pay for it.
import * as THREE from './three.js';
import { G, clamp, lerp, smooth } from './game.js';
import { U, MAT, WATER_HOLES, WATER_SHORE } from './render.js';

const toLin = (c) => c.clone().convertSRGBToLinear();
const _warm = new THREE.Color(1.0, 0.86, 0.68), _warmG = new THREE.Color(0.42, 0.33, 0.25);

// ---------------------------------------------------------------- shared GLSL
const ULTRA_VERT_PARS = /* glsl */`
attribute vec4 col;
uniform vec3 uPaint;
varying vec4 vCol;      // rgb = linear albedo, a = material flag (0..8)
varying vec3 vPaint;
varying vec3 vMyWorld;
varying vec3 vMyWN;
`;
const ULTRA_VERT_COLOR = /* glsl */`
  vCol = vec4(pow(col.rgb, vec3(2.2)), floor(col.a * 8.0 + 0.5));
  #ifdef USE_INSTANCING_COLOR
    vPaint = pow(instanceColor, vec3(2.2));
  #else
    vPaint = pow(uPaint, vec3(2.2));
  #endif
`;
const ULTRA_VERT_WORLD = /* glsl */`
  {
    vec4 myW = vec4(transformed, 1.0);
    vec3 myN = objectNormal;
    #ifdef USE_INSTANCING
      myW = instanceMatrix * myW;
      myN = mat3(instanceMatrix) * myN;
    #endif
    myW = modelMatrix * myW;
    vMyWorld = myW.xyz;
    vMyWN = normalize(mat3(modelMatrix) * myN);
  }
`;
const ULTRA_FRAG_PARS = /* glsl */`
uniform float uNight; uniform float uTime;
varying vec4 vCol; varying vec3 vPaint; varying vec3 vMyWorld; varying vec3 vMyWN;
float uHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float uNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(uHash(i), uHash(i + vec2(1, 0)), f.x), mix(uHash(i + vec2(0, 1)), uHash(i + vec2(1, 1)), f.x), f.y); }
`;
// sets myAlb, myRough, myMetal, myEmis, myCoat
const ULTRA_FRAG_SURFACE = /* glsl */`
  float flag = vCol.a;
  vec3 myAlb = vCol.rgb;
  float myRough = 0.82, myMetal = 0.0, myCoat = 0.0;
  vec3 myEmis = vec3(0.0);
  if (flag < 0.5) { myAlb *= vPaint; myRough = 0.38; myMetal = 0.15; myCoat = 1.0; }
  else if (flag < 1.5) {
    #ifdef WINDOWS
      // curtain wall: mirror glass with thin mullions + a spandrel at every slab; offices light up at night
      vec3 N = normalize(vMyWN);
      if (abs(N.y) < 0.5) {
        float uu = dot(vMyWorld.xz, normalize(vec2(-N.z, N.x)));
        vec2 cell = vec2(uu / 1.6, (vMyWorld.y - 0.6) / 3.5);
        vec2 f = fract(cell);
        float frame = clamp(step(f.x, 0.04) + step(0.96, f.x) + step(f.y, 0.18) * step(1.0, cell.y), 0.0, 1.0);
        float r = uHash(vec2(floor(cell.y), floor(uu / 9.6)) + floor(vMyWorld.xz * 0.02) * 3.0);
        if (frame > 0.5) { myAlb *= 0.5; myRough = 0.35; myMetal = 0.8; }
        else {
          myAlb = myAlb * 0.3; myRough = 0.04; myMetal = 0.75;
          float lit = step(0.55, r);
          myEmis = mix(vec3(1.0, 0.9, 0.74), vec3(0.8, 0.9, 1.0), step(0.85, r)) * lit * uNight * (0.9 + 0.5 * f.y);
        }
      } else { myRough = 0.7; }
    #else
      myAlb *= vPaint; myEmis = myAlb * 4.0;
    #endif
  }
  else if (flag < 2.5) { myAlb *= vPaint; myEmis = myAlb * 4.0; }
  else if (flag < 3.5) { myRough = 0.95; }
  else if (flag < 4.5) { myEmis = myAlb * mix(0.9, 5.0, uNight); }
  else if (flag < 5.5) { myRough = 0.2; myMetal = 1.0; }
  else if (flag < 6.5) {
    #ifdef WINDOWS
      vec3 N = normalize(vMyWN);
      if (abs(N.y) < 0.5) {
        // interior mapping: every window shows a little 3D room behind the glass
        vec3 T = abs(N.x) > 0.5 ? vec3(0.0, 0.0, -sign(N.x)) : vec3(sign(N.z), 0.0, 0.0);
        float uu = dot(vMyWorld, T);
        vec2 cell = vec2(uu / 3.2, (vMyWorld.y - 0.6) / 3.5);
        vec2 f = fract(cell);
        float win = step(0.14, f.x) * step(f.x, 0.86) * step(0.26, f.y) * step(f.y, 0.9) * step(1.0, cell.y);
        float r = uHash(floor(cell) + floor(vMyWorld.xz * 0.05) * 7.0);
        if (win > 0.5) {
          vec3 V = normalize(vMyWorld - cameraPosition);
          vec3 d = vec3(dot(V, T), V.y, max(dot(V, -N), 0.05));
          vec2 p = vec2((f.x - 0.14) / 0.72, (f.y - 0.26) / 0.64);
          float depth = 1.1;
          float tx = (d.x > 0.0 ? 1.0 - p.x : -p.x) / (abs(d.x) < 1e-4 ? 1e-4 : d.x);
          float ty = (d.y > 0.0 ? 1.0 - p.y : -p.y) / (abs(d.y) < 1e-4 ? 1e-4 : d.y);
          float tz = depth / d.z;
          vec3 wallC = mix(vec3(0.78, 0.72, 0.62), vec3(0.55, 0.66, 0.78), fract(r * 7.0));
          vec3 room;
          float t;
          if (tz < tx && tz < ty) { t = tz; room = wallC * 0.8; }
          else if (ty < tx) { t = ty; room = d.y > 0.0 ? vec3(0.92) : mix(vec3(0.35, 0.26, 0.18), vec3(0.5), fract(r * 13.0)); }
          else { t = tx; room = wallC; }
          float z = clamp(t * d.z / depth, 0.0, 1.0);
          room *= 0.55 + 0.45 * z;
          // furniture silhouettes + curtains
          vec3 hp = vec3(p, 0.0) + d * t;
          if (fract(r * 31.0) > 0.6 && hp.y < 0.35 && z > 0.5) room *= 0.4;
          float lit = step(0.42, r);
          vec3 lamp = mix(vec3(1.0, 0.78, 0.5), vec3(0.75, 0.85, 1.0), step(0.85, r));
          myAlb = room * 0.25 * (1.0 - uNight * 0.8);
          myEmis = room * lamp * lit * uNight * 2.2 + room * (1.0 - uNight) * 0.06;
          myRough = 0.04; myMetal = 0.0;
        } else { myRough = 0.7; }
      }
    #else
      myAlb *= vPaint; myRough = 0.6; // skin (characters reuse flag 6)
    #endif
  }
  else if (flag < 7.5) { myAlb *= 0.35; myRough = 0.04; myMetal = 0.2; }
  #ifdef GROUND_DETAIL
    if (vMyWN.y > 0.9) {
      float n = uNoise(vMyWorld.xz * 0.6) * 0.6 + uNoise(vMyWorld.xz * 3.1) * 0.4;
      myAlb *= 0.86 + 0.28 * n;
      myRough = min(myRough + 0.08 * n, 1.0);
    }
  #endif
`;

function patchStandard(mat, { windows = false, ground = false, char = false, key = 'u', glassCut = false } = {}) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uPaint = mat.userData.uPaint;
    shader.uniforms.uNight = U.uNight; shader.uniforms.uTime = U.uTime;
    if (char) { shader.uniforms.uBones = mat.userData.uBones; shader.uniforms.uBoneSize = mat.userData.uBoneSize; shader.uniforms.uCharMap = mat.userData.uCharMap; shader.uniforms.uUseMap = mat.userData.uUseMap; }
    if (windows) shader.defines.WINDOWS = 1;
    if (ground) shader.defines.GROUND_DETAIL = 1;
    if (glassCut) shader.defines.GLASS_CUT = 1;
    let vs = shader.vertexShader;
    vs = vs.replace('#include <common>', '#include <common>\n' + ULTRA_VERT_PARS + (char ? CHAR_PARS : ''));
    vs = vs.replace('#include <color_vertex>', '#include <color_vertex>\n' + ULTRA_VERT_COLOR + (char ? CHAR_COLOR : ''));
    if (char) {
      vs = vs.replace('#include <beginnormal_vertex>', CHAR_BONE + '\nvec3 objectNormal = normalize(mix(mat3(boneM) * normal, mat3(boneM2) * normal, aW));\n#ifdef USE_TANGENT\nvec3 objectTangent = vec3( tangent.xyz );\n#endif');
      vs = vs.replace('#include <begin_vertex>', CHAR_POS);
    }
    vs = vs.replace('#include <project_vertex>', '#include <project_vertex>\n' + ULTRA_VERT_WORLD);
    shader.vertexShader = vs;
    let fs = shader.fragmentShader;
    fs = fs.replace('#include <common>', '#include <common>\n' + ULTRA_FRAG_PARS + (char ? 'uniform sampler2D uCharMap; uniform float uUseMap; varying vec2 vCUv;\n' : ''));
    fs = fs.replace('#include <color_fragment>', '#include <color_fragment>\n' + ULTRA_FRAG_SURFACE + GLASS_CUT_FRAG
      + (char ? '\n  if (uUseMap > 0.5) { myAlb = pow(texture2D(uCharMap, vCUv).rgb, vec3(2.2)); myRough = 0.72; }' : '') + '\n  diffuseColor.rgb = myAlb;');
    fs = fs.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = myRough;');
    fs = fs.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n  metalnessFactor = myMetal;');
    fs = fs.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance = myEmis;');
    fs = fs.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n  #ifdef USE_CLEARCOAT\n  material.clearcoat *= myCoat;\n  #endif');
    shader.fragmentShader = fs;
  };
  mat.customProgramCacheKey = () => 'ultra-' + key + (windows ? 'w' : '') + (ground ? 'g' : '') + (char ? 'c' : '') + (glassCut ? 'x' : '');
  return mat;
}

// characters: rigid skinning from a float texture (see characters.js)
const CHAR_PARS = /* glsl */`
attribute float aPart; attribute float aInst; attribute vec3 aPaint; attribute vec3 aPaint2; attribute vec3 aSkin;
attribute vec2 aUv; varying vec2 vCUv;
attribute float aPart2; attribute float aW; attribute vec3 aPos2;
uniform sampler2D uBones; uniform vec2 uBoneSize;
vec4 bfetch(float x, float y) { return texture2D(uBones, (vec2(x, y) + 0.5) / uBoneSize); }
`;
const CHAR_COLOR = /* glsl */`
  vCUv = aUv;
  {
    float cf = floor(col.a * 8.0 + 0.5);
    if (cf < 0.5) vCol.rgb *= pow(aPaint, vec3(2.2));
    else if (cf < 2.5) { vCol.rgb *= pow(aPaint2, vec3(2.2)); vCol.a = 8.0; }
    if (cf > 5.5 && cf < 6.5) { vCol.rgb *= pow(aSkin, vec3(2.2)); vCol.a = 8.0; }
    if (cf < 0.5) vCol.a = 8.0;
  }
`;
const CHAR_BONE = /* glsl */`
  float bx = aPart * 3.0;
  vec4 r0 = bfetch(bx, aInst), r1 = bfetch(bx + 1.0, aInst), r2 = bfetch(bx + 2.0, aInst);
  mat4 boneM = mat4(r0.x, r1.x, r2.x, 0.0, r0.y, r1.y, r2.y, 0.0, r0.z, r1.z, r2.z, 0.0, r0.w, r1.w, r2.w, 1.0);
  float bx2 = aPart2 * 3.0;
  vec4 q0 = bfetch(bx2, aInst), q1 = bfetch(bx2 + 1.0, aInst), q2 = bfetch(bx2 + 2.0, aInst);
  mat4 boneM2 = mat4(q0.x, q1.x, q2.x, 0.0, q0.y, q1.y, q2.y, 0.0, q0.z, q1.z, q2.z, 0.0, q0.w, q1.w, q2.w, 1.0);
`;
// skin stretched across joints (see jointBlend in characters.js)
const CHAR_POS = 'vec3 transformed = mix((boneM * vec4(position, 1.0)).xyz, (boneM2 * vec4(aPos2, 1.0)).xyz, aW);';

// car windows (flag 7): every other pixel is a hole, so the people inside show through (no sorting, no blending)
const GLASS_CUT_FRAG = /* glsl */`
  #ifdef GLASS_CUT
  if (flag > 6.5 && flag < 7.5) {
    if (mod(floor(gl_FragCoord.x) + floor(gl_FragCoord.y), 2.0) < 0.5) discard;
    myAlb = mix(myAlb, vec3(0.32, 0.42, 0.52), 0.45); myRough = 0.06; myMetal = 0.6; // what's left reads as glass
  }
  #endif
`;
export function ultraLite({ windows = false, paint = null, side = THREE.FrontSide, physical = false, ground = false, glassCut = false } = {}) {
  const m = physical
    ? new THREE.MeshPhysicalMaterial({ roughness: 0.5, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.08, side })
    : new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0, side });
  m.userData.uPaint = { value: paint || new THREE.Color(1, 1, 1) };
  m.uniforms = { uPaint: m.userData.uPaint }; // lets old code write material.uniforms.uPaint.value
  m.envMapIntensity = 1;
  return patchStandard(m, { windows, ground, key: physical ? 'p' : 's', glassCut });
}

export function ultraChar(boneTex, w, h) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.65, metalness: 0 });
  m.userData.uPaint = { value: new THREE.Color(1, 1, 1) };
  m.userData.uBones = { value: boneTex };
  m.userData.uBoneSize = { value: new THREE.Vector2(w, h) };
  m.userData.uCharMap = { value: null }; m.userData.uUseMap = { value: 0 };
  m.userData.setMap = (t) => { m.userData.uCharMap.value = t; m.userData.uUseMap.value = 1; };
  patchStandard(m, { char: true, key: 'char' });
  // shadow caster needs the same skinning
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  d.onBeforeCompile = (shader) => {
    shader.uniforms.uBones = m.userData.uBones; shader.uniforms.uBoneSize = m.userData.uBoneSize;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\n' + CHAR_PARS)
      .replace('#include <begin_vertex>', CHAR_BONE + '\n' + CHAR_POS);
  };
  d.customProgramCacheKey = () => 'ultra-char-depth';
  m.userData.depth = d;
  return m;
}

// ---------------------------------------------------------------- sky (HDR, clouds, stars)
export function ultraSkyMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uZen: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3() }, uSunC: { value: new THREE.Color() }, uNight: U.uNight, uTime: U.uTime, uMoon: { value: new THREE.Vector3(-0.3, 0.6, 0.4).normalize() } },
    vertexShader: `varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }`,
    fragmentShader: /* glsl */`
      uniform vec3 uZen; uniform vec3 uHor; uniform vec3 uSun; uniform vec3 uSunC; uniform float uNight; uniform float uTime; uniform vec3 uMoon;
      varying vec3 vD;
      float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * n(p); p *= 2.03; a *= 0.5; } return s; }
      void main(){
        vec3 d = normalize(vD);
        float hgt = max(d.y, 0.0);
        vec3 zen = pow(uZen, vec3(2.2)), hor = pow(uHor, vec3(2.2)), sunc = pow(uSunC, vec3(2.2));
        vec3 c = mix(hor, zen, pow(hgt, 0.5));
        float s = max(dot(d, normalize(uSun)), 0.0);
        c += sunc * (pow(s, 900.0) * 40.0 + pow(s, 32.0) * 0.6 + pow(s, 4.0) * 0.15);
        // clouds on a flat layer
        if (d.y > 0.02) {
          vec2 uv = d.xz / (d.y + 0.08) * 1.6 + vec2(uTime * 0.006, uTime * 0.002);
          float cl = smoothstep(0.52, 0.78, fbm(uv));
          vec3 cc = mix(vec3(1.0, 0.96, 0.92), hor * 1.4 + sunc * 0.5, 0.35) * (1.0 - uNight * 0.85);
          cc += sunc * pow(s, 6.0) * 0.6;
          c = mix(c, cc, cl * smoothstep(0.02, 0.2, d.y) * 0.85);
        }
        // stars + moon
        if (uNight > 0.01 && d.y > 0.0) {
          vec2 sp = d.xz / (d.y + 1.0) * 220.0;
          float st = step(0.996, h(floor(sp))) * (0.5 + 0.5 * sin(uTime * 3.0 + h(floor(sp)) * 40.0));
          c += vec3(st) * uNight * 1.6 * smoothstep(0.05, 0.3, d.y);
          float m = max(dot(d, uMoon), 0.0);
          c += vec3(0.9, 0.95, 1.0) * (smoothstep(0.9993, 0.9996, m) * 3.0 + pow(m, 60.0) * 0.12) * uNight;
        }
        if (d.y < 0.0) c = hor * 0.8;
        gl_FragColor = vec4(c, 1.0);
      }`,
    side: THREE.BackSide, depthWrite: false,
  });
}

export function ultraWaterMaterial(skyMat) {
  return new THREE.ShaderMaterial({
    uniforms: Object.assign({}, U, { uZen: skyMat.uniforms.uZen, uHor: skyMat.uniforms.uHor, uSunV: skyMat.uniforms.uSun, uSunC: skyMat.uniforms.uSunC }),
    vertexShader: `uniform float uFogNear; uniform float uFogFar; varying vec3 vW; varying float vFog;
      void main(){ vec4 wp = modelMatrix * vec4(position,1.0); vW = wp.xyz; vec4 mv = viewMatrix * wp; gl_Position = projectionMatrix * mv; vFog = smoothstep(uFogNear, uFogFar, -mv.z); }`,
    fragmentShader: /* glsl */`
      uniform vec3 uFogColor; uniform float uNight; uniform float uTime; uniform vec3 uZen; uniform vec3 uHor; uniform vec3 uSunV; uniform vec3 uSunC;
      varying vec3 vW; varying float vFog;
      vec2 wave(vec2 p, vec2 dir, float fr, float sp, float amp) { float ph = dot(p, dir) * fr + uTime * sp; return dir * cos(ph) * amp * fr; }
      ${WATER_HOLES}
      ${WATER_SHORE}
      void main() {
        holes(vW);
        vec2 p = vW.xz;
        vec2 sh = shore(p);
        vec2 g = wave(p, normalize(vec2(1.0, 0.3)), 0.12, 1.1, 0.35) + wave(p, normalize(vec2(-0.4, 1.0)), 0.21, 1.6, 0.18)
               + wave(p, normalize(vec2(0.7, -0.7)), 0.47, 2.3, 0.07) + wave(p, normalize(vec2(-0.9, -0.2)), 1.3, 3.1, 0.02);
        vec3 N = normalize(vec3(-g.x, 1.0, -g.y));
        vec3 V = normalize(cameraPosition - vW);
        vec3 R = reflect(-V, N);
        vec3 zen = pow(uZen, vec3(2.2)), hor = pow(uHor, vec3(2.2)), sunc = pow(uSunC, vec3(2.2));
        vec3 sky = mix(hor, zen, pow(max(R.y, 0.0), 0.5));
        float fres = 0.02 + 0.98 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
        vec3 deep = vec3(0.004, 0.06, 0.09), shallow = vec3(0.02, 0.22, 0.24);
        vec3 body = mix(deep, shallow, 0.4 + 0.3 * N.y) * (hor * 0.8 + 0.2);
        body = mix(body, vec3(0.05, 0.42, 0.38) * (hor * 0.8 + 0.2), sh.x * 0.65);   // the shallows over the sand
        vec3 c = mix(body, sky, fres * (1.0 - sh.y));
        float sp = pow(max(dot(R, normalize(uSunV)), 0.0), 400.0);
        c += sunc * sp * 30.0;
        // moonlight / city glow at night
        c += vec3(0.25, 0.18, 0.35) * uNight * fres * 0.4;
        c = mix(c, vec3(0.85, 0.9, 0.92) * (hor * 0.9 + 0.1 + sunc * 0.25), sh.y * 0.85); // surf + wakes
        vec3 fogC = pow(uFogColor, vec3(2.2));
        gl_FragColor = vec4(mix(c, fogC, vFog), 1.0);
      }`,
  });
}

// ---------------------------------------------------------------- post processing
const FSQ_VERT = `varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
function fsq(frag, uniforms) {
  const m = new THREE.ShaderMaterial({ vertexShader: FSQ_VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false });
  return m;
}

export class UltraFX {
  constructor(R) {
    this.R = R;
    const r = R.r;
    r.shadowMap.enabled = true;
    // PCF with a radius: 17 shadow-map taps per pixel. PCFSoft was 9 bilinear lookups of 9 taps each, and for
    // almost the same soft edge
    r.shadowMap.type = THREE.PCFShadowMap;
    r.toneMapping = THREE.NoToneMapping; // we tone map ourselves in the composite pass
    const scene = R.scene;
    scene.fog = new THREE.Fog(0xffffff, 100, 400);
    // lights
    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.sun.castShadow = true;
    const sc = this.sun.shadow;
    const perf = this.perf = !!R.q.perf;
    // Ultra (Extra): a 4096 map over a 120 m box: shadows reach about 60% further and are still sharper up close
    const extra = this.extra = !!R.q.extra;
    const ms = perf ? 1024 : extra ? 4096 : 2048;
    sc.mapSize.set(ms, ms);
    const ext = perf ? 42 : extra ? 120 : 75;
    if (perf) { sc.autoUpdate = false; this.shadowTick = 0; } // shadows refresh at half rate
    sc.camera.left = -ext; sc.camera.right = ext; sc.camera.top = ext; sc.camera.bottom = -ext;
    sc.camera.near = 1; sc.camera.far = 600;
    sc.bias = -0.0004; sc.normalBias = 0.05; sc.radius = perf ? 1 : extra ? 2 : 1.6;
    this.shadowExt = ext;
    scene.add(this.sun); scene.add(this.sun.target);
    this.hemi = new THREE.HemisphereLight(0x8899bb, 0x443322, 0.9);
    scene.add(this.hemi);
    // street light pool (fixed count -> no shader recompiles). Every point light is paid for by every lit pixel,
    // so 4 (the nearest) on Ultra: the 5th and 6th nearest pools barely showed
    this.lamps = [];
    for (let i = 0; i < (this.perf ? 2 : extra ? 8 : 4); i++) { const l = new THREE.PointLight(0xffc27a, 0, 26, 2); scene.add(l); this.lamps.push(l); }
    // the headlight stays in the light list at intensity 0 when it's off: switching it in and out changed the
    // light count, which recompiled every material on screen (a stutter each time you got in a car at night)
    this.head = new THREE.SpotLight(0xfff1d6, 0, 60, 0.5, 0.5, 1.5);
    scene.add(this.head); scene.add(this.head.target);
    // environment map from the sky
    this.pmrem = new THREE.PMREMGenerator(r);
    this.envScene = new THREE.Scene();
    this.envSky = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), R.skyMat);
    this.envScene.add(this.envSky);
    const ground = new THREE.Mesh(new THREE.CircleGeometry(9, 16).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x1a1d22 }));
    ground.position.y = -1;
    this.envScene.add(ground);
    this.envT = 999; this.env = null;
    // render targets. MSAA only on desktops at ordinary pixel densities: a 4x half-float multisample buffer has to
    // be written out and resolved every frame, which is a lot of memory traffic for a tablet GPU, and on a high-DPI
    // screen the extra pixels already smooth the edges. Everyone else gets the cheap FXAA in the composite pass.
    const w = 4, h = 4;
    this.msaa = extra || (!this.perf && !R.mobile && R.basePixelRatio() < 1.4); // Extra: MSAA everywhere
    this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: this.msaa ? 4 : 0, depthBuffer: true });
    this.bl = (extra ? [0, 1, 2, 3] : [0, 1, 2]).map(() => [new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType }), new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType })]);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.qScene = new THREE.Scene(); this.qScene.add(this.quad);
    this.qCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.mBright = fsq(`uniform sampler2D tIn; uniform float uThresh; varying vec2 vUv;
      void main(){ vec3 c = texture2D(tIn, vUv).rgb; float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(uThresh, uThresh * 2.0, l), 1.0); }`, { tIn: { value: null }, uThresh: { value: 1.0 } });
    this.mBlur = fsq(`uniform sampler2D tIn; uniform vec2 uDir; varying vec2 vUv;
      void main(){ vec3 c = texture2D(tIn, vUv).rgb * 0.227;
        c += (texture2D(tIn, vUv + uDir * 1.385).rgb + texture2D(tIn, vUv - uDir * 1.385).rgb) * 0.316;
        c += (texture2D(tIn, vUv + uDir * 3.231).rgb + texture2D(tIn, vUv - uDir * 3.231).rgb) * 0.07;
        gl_FragColor = vec4(c, 1.0); }`, { tIn: { value: null }, uDir: { value: new THREE.Vector2() } });
    // Ultra (Extra): light shafts. A radial blur of the blurred bright pass toward the sun's spot on screen, so the
    // sun breaking between towers (or through palms) throws rays. Done at quarter resolution, then added on top.
    this.mRays = fsq(`uniform sampler2D tIn; uniform vec2 uSun; uniform float uAspect; varying vec2 vUv;
      void main(){ vec2 d = (uSun - vUv) / 32.0; vec2 p = vUv; float w = 1.0; vec3 acc = vec3(0.0);
        for (int i = 0; i < 32; i++) { p += d; acc += texture2D(tIn, clamp(p, 0.001, 0.999)).rgb * w; w *= 0.955; }
        float fall = 1.0 - smoothstep(0.0, 1.1, length((vUv - uSun) * vec2(uAspect, 1.0)));
        gl_FragColor = vec4(min(acc / 32.0, vec3(4.0)) * fall * fall, 1.0); }`, { tIn: { value: null }, uSun: { value: new THREE.Vector2(0.5, 0.5) }, uAspect: { value: 1 } });
    this.rays = extra ? new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType }) : null;
    this.mComp = fsq(/* glsl */`
      uniform sampler2D tScene; uniform sampler2D tB0; uniform sampler2D tB1; uniform sampler2D tB2; uniform sampler2D tB3; uniform sampler2D tRays; uniform float uB3; uniform float uRays; uniform float uFxaa;
      uniform float uBloom; uniform float uExposure; uniform float uSat; uniform float uGray; uniform float uTime; uniform float uVig; uniform vec2 uRes;
      varying vec2 vUv;
      vec3 aces(vec3 x) { const float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14; return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0); }
      void main() {
        vec3 c = texture2D(tScene, vUv).rgb;
        if (uFxaa > 0.5) {
          // cheap FXAA-style edge blend (Ultra Performance has no MSAA)
          vec2 px = 1.0 / uRes;
          vec3 n = texture2D(tScene, vUv + vec2(0.0, px.y)).rgb, s2 = texture2D(tScene, vUv - vec2(0.0, px.y)).rgb;
          vec3 e = texture2D(tScene, vUv + vec2(px.x, 0.0)).rgb, w = texture2D(tScene, vUv - vec2(px.x, 0.0)).rgb;
          vec3 L = vec3(0.299, 0.587, 0.114);
          float ln = dot(n, L), ls = dot(s2, L), le = dot(e, L), lw = dot(w, L), lc = dot(c, L);
          float range = max(max(ln, ls), max(max(le, lw), lc)) - min(min(ln, ls), min(min(le, lw), lc));
          if (range > 0.08 * max(lc, 0.1)) c = mix(c, (n + s2 + e + w) * 0.25, 0.55);
        }
        vec3 bloom = texture2D(tB0, vUv).rgb * 0.5 + texture2D(tB1, vUv).rgb * 0.7 + texture2D(tB2, vUv).rgb * 0.9;
        if (uB3 > 0.0) bloom += texture2D(tB3, vUv).rgb * uB3;
        c += bloom * uBloom;
        if (uRays > 0.0) c += texture2D(tRays, vUv).rgb * uRays;
        c *= uExposure;
        c = aces(c);
        c = pow(c, vec3(1.0 / 2.2));
        float l = dot(c, vec3(0.299, 0.587, 0.114));
        c = mix(vec3(l), c, uSat);
        // gentle Miami grade: teal shadows, warm highlights
        c += vec3(-0.01, 0.0, 0.025) * (1.0 - l) + vec3(0.02, 0.008, -0.015) * l;
        c = mix(c, vec3(l) * vec3(1.0, 0.97, 0.92), uGray);
        vec2 q = vUv - 0.5;
        c *= 1.0 - dot(q, q) * uVig;
        c += (fract(sin(dot(vUv * uRes + uTime, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.018;
        gl_FragColor = vec4(c, 1.0);
      }`, { tScene: { value: null }, tB0: { value: null }, tB1: { value: null }, tB2: { value: null }, uBloom: { value: 0.6 }, uExposure: { value: 1 }, uSat: { value: 1.12 }, uGray: { value: 0 }, uTime: { value: 0 }, uVig: { value: 0.9 }, uRes: { value: new THREE.Vector2(1, 1) }, uFxaa: { value: 0 }, tB3: { value: null }, tRays: { value: null }, uB3: { value: 0 }, uRays: { value: 0 } });
    this.mComp.uniforms.uFxaa.value = this.msaa ? 0 : 1;
    if (extra) this.mComp.uniforms.uB3.value = 0.8; // a wide fourth glow: neon and headlights carry further
    this.sunScr = new THREE.Vector3(); this.camDir = new THREE.Vector3();
    this.gray = 0;
    this.size = new THREE.Vector2();
  }

  resize() {
    const r = this.R.r;
    r.getDrawingBufferSize(this.size);
    const w = Math.max(4, this.size.x), h = Math.max(4, this.size.y);
    this.rt.setSize(w, h);
    let bw = w >> (this.perf ? 2 : 1), bh = h >> (this.perf ? 2 : 1);
    for (const [a, b] of this.bl) { a.setSize(Math.max(2, bw), Math.max(2, bh)); b.setSize(Math.max(2, bw), Math.max(2, bh)); bw >>= 1; bh >>= 1; }
    if (this.rays) this.rays.setSize(Math.max(2, w >> 2), Math.max(2, h >> 2));
    this.mComp.uniforms.uRes.value.set(w, h);
  }

  // per frame: sun, sky light, lamps, environment
  update(dt) {
    const R = this.R, cam = R.camera;
    const sd = U.uSunDir.value;
    const night = U.uNight.value;
    const focus = G.player ? G.player.char : cam.position;
    // shadow box follows the player, snapped to texels so shadows don't shimmer
    const texel = (this.shadowExt * 2) / this.sun.shadow.mapSize.x;
    const fx = Math.round(focus.x / texel) * texel, fz = Math.round(focus.z / texel) * texel;
    this.sun.target.position.set(fx, 0, fz);
    this.sun.position.set(fx + sd.x * 250, sd.y * 250, fz + sd.z * 250);
    this.sun.color.copy(toLin(U.uSunCol.value));
    this.sun.intensity = lerp(3.2, 0.35, night);
    this.hemi.color.copy(toLin(R.skyMat.uniforms.uZen.value)).lerp(toLin(U.uAmb.value), 0.5);
    this.hemi.groundColor.setRGB(0.12, 0.1, 0.09);
    this.hemi.intensity = lerp(1.15, 0.45, night);
    // indoors: warm, even light from the ceiling no matter the time of day
    const ind = U.uIndoor.value;
    if (ind > 0.001) {
      this.hemi.color.lerp(_warm, ind); this.hemi.groundColor.lerp(_warmG, ind);
      this.hemi.intensity = lerp(this.hemi.intensity, 1.35, ind);
      this.sun.intensity *= 1 - ind * 0.35;
    }
    // fog matches the sky
    const fc = toLin(U.uFogColor.value);
    R.scene.fog.color.copy(fc);
    R.scene.fog.near = U.uFogNear.value; R.scene.fog.far = U.uFogFar.value;
    // street-light pools near the camera at night
    const zone = R.indoorZone; // set by main.js: shops, banks, garages, lobbies, flats, the casino, UNDR, El Patio, Pier 9...
    const inside = zone && zone.lights && zone.lights.length ? zone : null;
    const lampsOn = night > 0.25 || !!inside;
    const lampList = inside ? inside.lights : G.city && G.city.lampPos;
    if (this.lastInside !== inside) { this.lastInside = inside; this.lampInit = false; }
    if (lampsOn && lampList && (G.frame % 15 === 0 || !this.lampInit)) {
      this.lampInit = true;
      const px = cam.position.x, pz = cam.position.z;
      const best = [];
      for (let i = 0; i < lampList.length; i += 3) {
        const dx = lampList[i] - px, dz = lampList[i + 2] - pz, d2 = dx * dx + dz * dz;
        if (d2 > 90 * 90) continue;
        best.push([d2, i]);
      }
      best.sort((a, b) => a[0] - b[0]);
      this.lamps.forEach((l, k) => {
        const b = best[k];
        if (b) { l.position.set(lampList[b[1]], lampList[b[1] + 1] - 0.4, lampList[b[1] + 2]); l.userData.on = 1; } else l.userData.on = 0;
      });
    }
    // lights that aren't needed are removed from the shaders entirely (programs for both setups get cached)
    for (const l of this.lamps) l.visible = lampsOn;
    for (const l of this.lamps) { l.intensity = lampsOn && l.userData.on ? (inside ? 34 : 60 * clamp((night - 0.25) * 2, 0, 1)) : 0; l.distance = inside ? 20 : 26; }
    // headlights of the player's car
    const v = G.player && G.player.vehicle;
    if (v && night > 0.3 && v.kind !== 'heli') {
      const fx2 = Math.sin(v.yaw), fz2 = Math.cos(v.yaw);
      this.head.position.set(v.x + fx2 * v.def.len * 0.5, v.y + 0.8, v.z + fz2 * v.def.len * 0.5);
      this.head.target.position.set(v.x + fx2 * 30, v.y - 1, v.z + fz2 * 30);
      this.head.intensity = 160;
    } else this.head.intensity = 0;
    // environment map from the sky. One game hour is 40 s, so every 20 s is plenty (each refresh is ~20 render
    // passes plus a new render target: it was a small hitch every 6 s)
    // ...but straight away when the sky jumped (sleeping until 08:00, a cutscene changing the time)
    this.envT += dt;
    const hr = R.hour;
    let jumped = false;
    if (this.envHour !== undefined) {
      const d = (((hr - this.envHour) % 24) + 24) % 24;
      jumped = Math.min(d, 24 - d) > 0.75 || Math.abs(night - this.envNight) > 0.12;
    }
    if (this.envT > (this.perf ? 30 : 20) || jumped) {
      this.envT = 0; this.envHour = hr; this.envNight = night;
      const old = this.env;
      this.env = this.pmrem.fromScene(this.envScene, 0, 0.1, 100);
      R.scene.environment = this.env.texture;
      if (old) old.dispose();
    }
    if (this.rays) {
      // where the sun is on screen, and how strongly it shafts: daytime, outdoors, roughly in front of the camera
      cam.getWorldDirection(this.camDir);
      const facing = this.camDir.dot(sd);
      this.sunScr.copy(sd).multiplyScalar(1000).add(cam.position).project(cam);
      const k = facing > 0.1 ? clamp((facing - 0.1) * 2.5, 0, 1) * (1 - night) * (1 - U.uIndoor.value) * clamp(sd.y * 6, 0, 1) : 0;
      this.mComp.uniforms.uRays.value = k * 0.55;
      this.mRays.uniforms.uSun.value.set(this.sunScr.x * 0.5 + 0.5, this.sunScr.y * 0.5 + 0.5);
      this.mRays.uniforms.uAspect.value = cam.aspect;
    }
    this.mComp.uniforms.uTime.value = (this.mComp.uniforms.uTime.value + 1.3) % 100;
    this.mComp.uniforms.uExposure.value = lerp(1.0, 1.35, night);
    this.gray = smooth(this.gray, G.player && G.player.state === 'wasted' ? 0.85 : 0, 2, dt);
    this.mComp.uniforms.uGray.value = this.gray;
  }

  // Hand both light setups to the driver while the loading screen is still up: "street lamps on" (night, or inside
  // anywhere) and "off" (outside by day) each need their own version of every lit material. Without this the
  // first nightfall or the first shop you walked into froze the game while ~10 shaders compiled.
  // Cars are drawn as instanced meshes that only appear when a car type first spawns, and a crash swaps in a
  // dented copy with its own material: two invisible stand-ins get those variants compiled now as well.
  warmup(scene, cam) {
    const r = this.R.r;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(9), 3, true));
    geo.setAttribute('col', new THREE.BufferAttribute(new Uint8Array(12), 4, true));
    const inst = new THREE.InstancedMesh(geo, MAT.inst, 1); inst.setColorAt(0, new THREE.Color(1, 1, 1));
    const dent = new THREE.Mesh(geo, ultraLite({ paint: new THREE.Color(), physical: true }));
    for (const m of [inst, dent]) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; scene.add(m); }
    for (const on of [true, false]) { for (const l of this.lamps) l.visible = on; r.compile(scene, cam); }
    for (const m of [inst, dent]) scene.remove(m);
    dent.material.dispose(); inst.dispose(); geo.dispose();
  }

  pass(mat, target) {
    this.quad.material = mat;
    this.R.r.setRenderTarget(target);
    this.R.r.render(this.qScene, this.qCam);
  }

  render(scene, cam) {
    const r = this.R.r;
    r.getDrawingBufferSize(this.size);
    if (this.size.x !== this.rt.width || this.size.y !== this.rt.height) this.resize();
    if (this.perf) { this.shadowTick = (this.shadowTick + 1) % 2; this.sun.shadow.needsUpdate = this.shadowTick === 0; }
    r.setRenderTarget(this.rt);
    r.render(scene, cam);
    // bloom: bright pass -> 3 blurred mips
    this.mBright.uniforms.tIn.value = this.rt.texture;
    this.mBright.uniforms.uThresh.value = 1.1;
    this.pass(this.mBright, this.bl[0][0]);
    const levels = this.perf ? 2 : this.extra ? 4 : 3;
    for (let i = 0; i < levels; i++) {
      const [a, b] = this.bl[i];
      if (i > 0) { this.mBlur.uniforms.tIn.value = this.bl[i - 1][0].texture; this.mBlur.uniforms.uDir.value.set(0, 0); this.pass(this.mBlur, a); }
      this.mBlur.uniforms.tIn.value = a.texture; this.mBlur.uniforms.uDir.value.set(1 / a.width, 0); this.pass(this.mBlur, b);
      this.mBlur.uniforms.tIn.value = b.texture; this.mBlur.uniforms.uDir.value.set(0, 1 / a.height); this.pass(this.mBlur, a);
    }
    const u = this.mComp.uniforms;
    u.tScene.value = this.rt.texture; u.tB0.value = this.bl[0][0].texture; u.tB1.value = this.bl[1][0].texture; u.tB2.value = this.bl[Math.min(2, levels - 1)][0].texture;
    if (this.extra) {
      u.tB3.value = this.bl[3][0].texture;
      if (u.uRays.value > 0.001) { this.mRays.uniforms.tIn.value = this.bl[1][0].texture; this.pass(this.mRays, this.rays); }
      u.tRays.value = this.rays.texture;
    }
    this.pass(this.mComp, null);
  }
}
