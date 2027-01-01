// ULTRA graphics: physically based materials, sun shadows, sky reflections, street-light pools,
// interior-mapped windows, HDR bloom, filmic tone mapping and colour grading.
// Everything here is only created when the Ultra preset is picked, so slow devices never pay for it.
import * as THREE from './three.js';
import { G, clamp, lerp, smooth } from './game.js';
import { U, MAT, WATER_HOLES, WATER_SHORE, BAKED } from './render.js';

const toLin = (c) => c.clone().convertSRGBToLinear();
const _warm = new THREE.Color(1.0, 0.93, 0.83), _warmG = new THREE.Color(0.6, 0.545, 0.48), _mood = new THREE.Color(), _moodG = new THREE.Color();

// ---------------------------------------------------------------- shared GLSL
const ULTRA_VERT_PARS = /* glsl */`
attribute vec4 col;
uniform vec3 uPaint;
varying vec4 vCol;      // rgb = linear albedo, a = material flag (0..8)
varying float vSub;     // the raw flag byte: windows, curtain walls and plain surfaces carry a style in it (see FACES / F)
varying vec3 vPaint;
varying vec3 vMyWorld;
varying vec3 vMyWN;
`;
const ULTRA_VERT_COLOR = /* glsl */`
  vCol = vec4(pow(col.rgb, vec3(2.2)), floor(col.a * 8.0 + 0.5));
  vSub = floor(col.a * 255.0 + 0.5);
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
// the sky as a function of direction: the dome, the fog, the water and the reflections all use the same one, so the
// skyline melts into the actual sky behind it (sunset orange on one side, violet on the other)
export const SKY_BASE = /* glsl */`
uniform vec3 uSkyZ; uniform vec3 uSkyH; uniform vec3 uSkyS; uniform vec3 uSunV; uniform float uCloud;
vec3 skyBase(vec3 d) {
  float h = max(d.y, 0.0);
  float s = max(dot(d, uSunV), 0.0);
  float s2 = s * s, s8 = s2 * s2 * s2 * s2;
  // the sun side of the horizon glows, more so when it's low; the other side is already turning blue
  float low = 1.0 - smoothstep(0.0, 0.55, uSunV.y);
  float side = 0.5 + 0.5 * dot(d.xz, uSunV.xz) / max(length(d.xz) * length(uSunV.xz), 1e-3);
  vec3 far = mix(uSkyH, uSkyZ * 1.35 + uSkyH * 0.12, 0.72);
  vec3 c = mix(mix(uSkyH, far, low * (1.0 - smoothstep(0.35, 0.97, side)) * (1.0 - uCloud * 0.8)), uSkyZ, 1.0 - exp(-h * (3.4 + 2.4 * low)));
  c += uSkyS * (s8 * 0.32 + s2 * 0.10 * low) * exp(-h * 2.2 * low) * (1.0 - uCloud * 0.85);
  return c;
}
`;
const ULTRA_FRAG_PARS = /* glsl */`
#ifdef PHOTO
#define DET 2.0
#else
#define DET 1.0
#endif
uniform float uNight; uniform float uTime; uniform float uWet; uniform float uRain; uniform float uIndoor; uniform vec3 uSunDir;
varying vec4 vCol; varying float vSub; varying vec3 vPaint; varying vec3 vMyWorld; varying vec3 vMyWN;
float uHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float uNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(uHash(i), uHash(i + vec2(1, 0)), f.x), mix(uHash(i + vec2(0, 1)), uHash(i + vec2(1, 1)), f.x), f.y); }
float uFbm(vec2 p) { return uNoise(p) * 0.55 + uNoise(p * 2.17 + 7.3) * 0.28 + uNoise(p * 4.9 + 3.1) * 0.17; }
// soft-edged box: 1 inside x0..x1, the edge as wide as a pixel (w), so windows don't shimmer in the distance
float band(float v, float a, float b, float w) { return clamp((v - a) / w + 0.5, 0.0, 1.0) * clamp((b - v) / w + 0.5, 0.0, 1.0); }
${SKY_BASE}
`;

// windows on walls. Every style shares the 3.2 x 3.5 m grid the building kit lines its sills and piers up with:
// 0 sash window · 1 pairs of tall deco windows with an eyebrow · 2 ribbon windows · 3 french doors + shutters
// 4 factory grid · 5 big picture windows · 6 arched · 7 stone office with spandrels
const FACADE = /* glsl */`
      vec3 T = abs(N.x) > 0.5 ? vec3(0.0, 0.0, -sign(N.x)) : vec3(sign(N.z), 0.0, 0.0);
      float uu = dot(vMyWorld, T);
      vec2 cell = vec2(uu / 3.2, (vMyWorld.y - 0.6) / 3.5);
      vec2 f = fract(cell), id = floor(cell);
      vec2 fw = max(fwidth(cell), vec2(1e-4));
      float far = smoothstep(0.25, 0.9, max(fw.x, fw.y));
      float r = uHash(id + floor(vMyWorld.xz * 0.05) * 7.0 + 3.0);
      float up = step(1.0, cell.y);
      vec3 V = normalize(vMyWorld - cameraPosition);
      vec3 d = vec3(dot(V, T), V.y, max(dot(V, -N), 0.05));
      // the opening, in cell units (x0, x1, y0, y1)
      vec4 o = vec4(0.17, 0.83, 0.27, 0.86);
      float mulX = 0.5, mulY = 0.6, frW = 0.05, arch = 0.0, shut = 0.0, dark = 0.0;
      if (st < 0.5) {}
      else if (st < 1.5) { o = f.x < 0.5 ? vec4(0.14, 0.42, 0.24, 0.84) : vec4(0.58, 0.86, 0.24, 0.84); mulX = f.x < 0.5 ? 0.28 : 0.72; mulY = 0.42; frW = 0.035; }
      else if (st < 2.5) { o = vec4(-0.2, 1.2, 0.3, 0.8); mulX = 0.5; mulY = -1.0; frW = 0.04; dark = 1.0; }
      else if (st < 3.5) { o = vec4(0.3, 0.7, 0.1, 0.8); mulX = 0.5; mulY = 0.62; frW = 0.045; shut = 1.0; }
      else if (st < 4.5) { o = vec4(0.09, 0.91, 0.2, 0.92); mulX = 0.5; mulY = 0.5; frW = 0.035; dark = 1.0; }
      else if (st < 5.5) { o = vec4(0.05, 0.95, 0.1, 0.9); mulX = 0.36; mulY = -1.0; frW = 0.04; dark = 1.0; }
      else if (st < 6.5) { o = vec4(0.24, 0.76, 0.22, 0.88); mulX = 0.5; mulY = 0.6; frW = 0.045; arch = 1.0; }
      else { o = vec4(0.16, 0.84, 0.16, 0.9); mulX = 0.5; mulY = 0.34; frW = 0.045; dark = 1.0; }
      vec2 m = f;
      float top = o.w;
      if (arch > 0.5) { float ax = (m.x - 0.5) / 0.26; top = o.w - 0.16 * (1.0 - sqrt(max(1.0 - ax * ax, 0.0))); }
      float win = band(m.x, o.x, o.y, fw.x) * band(m.y, o.z, top, fw.y) * up;
      // glass sits 16 cm behind the wall: the reveal hides part of it, and the sun throws the lintel's shadow on it
      vec2 par = vec2(d.x / d.z / 3.2, d.y / d.z / 3.5) * 0.16;
      vec2 g = m + par;
      float glassR = band(g.x, o.x + frW, o.y - frW, fw.x) * band(g.y, o.z + frW, top - frW, fw.y);
      float grid = 1.0;
      if (st > 3.5 && st < 4.5) { vec2 q = abs(fract((g - o.xz) / vec2(0.205, 0.18)) - 0.5); grid = 1.0 - clamp(max(step(0.44, q.x), step(0.44, q.y)), 0.0, 1.0) * (1.0 - far); }
      else {
        grid = 1.0 - band(g.x, mulX - 0.014, mulX + 0.014, fw.x);
        if (mulY > 0.0) grid *= 1.0 - band(g.y, mulY - 0.012, mulY + 0.012, fw.y);
      }
      float gl = win * glassR * grid;
      float sN = max(dot(uSunDir, N), 0.0);
      vec2 sh = m + par + vec2(dot(uSunDir, T), uSunDir.y) / max(sN, 0.2) * vec2(0.16 / 3.2, 0.16 / 3.5);
      float lit3 = band(sh.x, o.x, o.y, fw.x) * band(sh.y, o.z, top, fw.y);
      if (win > 0.01) {
        // the room behind: walls on the cell edges, a back wall, curtains or blinds, a lamp
        vec2 p = g;
        float tx = (d.x > 0.0 ? 1.0 - p.x : -p.x) / (abs(d.x) < 1e-4 ? 1e-4 : d.x) * 1.0;
        float ty = (d.y > 0.0 ? 1.0 - p.y : -p.y) / (abs(d.y) < 1e-4 ? 1e-4 : d.y) * 1.0;
        float tz = 1.25 / d.z;
        vec3 wallC = r < 0.3 ? vec3(0.74, 0.66, 0.54) : r < 0.55 ? vec3(0.5, 0.6, 0.66) : r < 0.75 ? vec3(0.72, 0.52, 0.48) : vec3(0.68, 0.68, 0.64);
        vec3 room; float t;
        if (tz < tx && tz < ty) {
          t = tz; vec2 bp = p + d.xy * t;
          room = wallC * 0.85;
          float pic = band(bp.x, 0.3 + r * 0.2, 0.6 + r * 0.2, 0.01) * band(bp.y, 0.45, 0.72, 0.01);
          room = mix(room, mix(vec3(0.15, 0.2, 0.3), vec3(0.8, 0.4, 0.3), fract(r * 17.0)), pic * 0.8);
          if (bp.y < 0.3 && fract(r * 31.0) > 0.35) room *= 0.35 + 0.3 * step(0.24, bp.y);
        }
        else if (ty < tx) { t = ty; room = d.y > 0.0 ? vec3(0.8) : mix(vec3(0.32, 0.21, 0.13), vec3(0.42), fract(r * 13.0)); }
        else { t = tx; room = wallC; }
        float zd = clamp(t * d.z / 1.25, 0.0, 1.0);
        room *= 1.0 - 0.55 * zd;
        float cur = fract(r * 5.7);
        vec2 q2 = (g - o.xz) / max(o.yw - o.xz, vec2(0.01));
        float cloth = 0.0;
        if (cur < 0.34) cloth = clamp(step(q2.x, 0.1 + cur * 0.6) + step(0.9 - cur * 0.6, q2.x), 0.0, 1.0);
        else if (cur < 0.55) cloth = step(1.0 - (cur - 0.3) * 2.6, q2.y);
        vec3 clothC = mix(vec3(0.82, 0.78, 0.7), wallC, 0.4) * (0.75 + 0.25 * (cur < 0.34 ? sin(q2.x * 70.0) : sin(q2.y * 90.0)));
        float on = step(0.5, fract(r * 9.1)) * (0.2 + 0.95 * fract(r * 57.0) * fract(r * 57.0) + 0.2 * fract(r * 57.0)); // (a bright kitchen here, one lamp in a corner there)
        vec3 lamp = fract(r * 3.3) > 0.82 ? vec3(0.66, 0.8, 1.0) : mix(vec3(1.0, 0.56, 0.24), vec3(1.0, 0.78, 0.5), fract(r * 23.0));
        if (fract(r * 41.0) > 0.93) lamp = vec3(0.4, 0.55, 1.0) * (0.75 + 0.25 * sin(uTime * 9.0 + r * 60.0) * sin(uTime * 5.3)); // somebody's TV
        vec3 inside = mix(room, clothC * 0.7, cloth);
        vec3 alb = inside * 0.12;
        vec3 em = inside * lamp * on * smoothstep(0.15, 0.6, uNight) * 1.9 + inside * (1.0 - uNight) * 0.035;
        // average colour once the panes get smaller than a pixel
        alb = mix(alb, vec3(0.05), far); em = mix(em, lamp * 0.62 * on * smoothstep(0.15, 0.6, uNight), far);
        vec3 frameC = dark > 0.5 ? vec3(0.035, 0.038, 0.045) : vec3(0.72, 0.7, 0.66);
        float reveal = win * (1.0 - glassR);
        vec3 a2 = mix(frameC * mix(0.45, 1.0, lit3), alb, gl);
        myAlb = mix(myAlb, a2, win);
        myEmis = em * gl;
        myRough = mix(mix(0.82, 0.45, win), 0.05, gl);
        mySpec = mix(1.0, 1.0, gl);
        myOcc = mix(1.0, mix(0.55, 1.0, lit3), win * (1.0 - far));
        myTilt = (uHash(id * 1.7) - 0.5) * 0.05 * gl;
      } else {
        // the wall itself: plaster grain, rain streaks under the sills, a grubby base
        float n = uFbm(vec2(uu, vMyWorld.y) * 0.45), det = 1.0 - smoothstep(25.0 * DET, 90.0 * DET, distance(vMyWorld, cameraPosition));
        float streak = uNoise(vec2(uu * 2.6, vMyWorld.y * 0.12)) * smoothstep(0.35, 0.0, f.y) * up;
        myAlb *= 0.9 + 0.16 * n - 0.10 * streak;
        myAlb *= 1.0 - 0.05 * det * uNoise(vec2(uu, vMyWorld.y) * 14.0);
        if (st > 6.5) { // stone blocks
          vec2 bk = vec2(uu / 1.6 + floor(vMyWorld.y / 0.7) * 0.5, vMyWorld.y / 0.7), bf = fract(bk);
          myAlb *= 1.0 - 0.2 * det * (1.0 - band(bf.x, 0.012, 0.988, max(fwidth(bk.x), 0.004)) * band(bf.y, 0.03, 0.97, max(fwidth(bk.y), 0.01)));
          myAlb *= 0.94 + 0.12 * uHash(floor(bk));
        }
        if ((st > 3.5 && st < 4.5) || vCol.r > vCol.g * 2.6) { // brick
          vec2 bk = vec2(uu / 0.46 + floor(vMyWorld.y / 0.16) * 0.5, vMyWorld.y / 0.16), bf = fract(bk);
          float bd = 1.0 - smoothstep(14.0 * DET, 48.0 * DET, distance(vMyWorld, cameraPosition));
          myAlb *= 0.88 + 0.2 * uHash(floor(bk));
          myAlb = mix(myAlb, vec3(0.42, 0.39, 0.35), bd * 0.55 * (1.0 - band(bf.x, 0.03, 0.97, 0.02) * band(bf.y, 0.08, 0.92, 0.05)));
        }
        if (shut > 0.5) { // painted louvred shutters either side
          float s2 = band(f.x, 0.12, 0.285, fw.x) + band(f.x, 0.715, 0.88, fw.x);
          s2 *= band(f.y, 0.1, 0.8, fw.y) * up;
          vec3 sc = uHash(floor(vMyWorld.xz * 0.03)) > 0.5 ? vec3(0.03, 0.2, 0.2) : vec3(0.05, 0.12, 0.26);
          if (uHash(floor(vMyWorld.xz * 0.03) + 5.0) > 0.7) sc = vec3(0.62, 0.6, 0.55);
          myAlb = mix(myAlb, sc * (0.7 + 0.3 * step(0.4, fract(f.y * 22.0)) * (1.0 - far) + 0.15 * far), s2);
        }
        if (st > 0.5 && st < 1.5) myAlb *= 1.0 - 0.28 * band(f.y, 0.84, 0.9, 0.02) * band(fract(f.x * 2.0), 0.18, 0.92, 0.02) * up; // eyebrow shade
        // the band above each opening catches the ledge's shadow
        myOcc = 1.0 - 0.18 * smoothstep(0.985, 1.0, f.y) * up;
      }
`;

// curtain walls: 0 mirror grid · 1 vertical blades · 2 light spandrel bands · 3 big frameless panes · 4 diagrid
const CURTAIN = /* glsl */`
        float uu = dot(vMyWorld.xz, normalize(vec2(-N.z, N.x)));
        vec2 size = st < 0.5 ? vec2(1.6, 3.5) : st < 1.5 ? vec2(1.07, 3.5) : st < 2.5 ? vec2(1.6, 3.5) : st < 3.5 ? vec2(3.2, 3.5) : vec2(1.6, 3.5);
        vec2 cell = vec2(uu / size.x, (vMyWorld.y - 0.6) / size.y);
        vec2 fw = max(fwidth(cell), vec2(1e-4));
        float far = smoothstep(0.3, 1.0, max(fw.x, fw.y));
        vec2 f = fract(cell), id = floor(cell);
        float frX = st < 0.5 ? 0.03 : st < 1.5 ? 0.1 : st < 2.5 ? 0.02 : 0.008;
        float spd = st < 0.5 ? 0.16 : st < 1.5 ? 0.04 : st < 2.5 ? 0.34 : st < 3.5 ? 0.05 : 0.12;
        float frame = 1.0 - band(f.x, frX, 1.0 - frX, fw.x);
        if (st > 3.5) { vec2 dg = vec2(uu + vMyWorld.y * 0.55, uu - vMyWorld.y * 0.55) / 9.6; vec2 df = abs(fract(dg) - 0.5); vec2 dw = fwidth(dg); frame = max(frame * 0.4, 1.0 - clamp((min(0.5 - df.x, 0.5 - df.y) - 0.035) / max(dw.x, 0.002) + 0.5, 0.0, 1.0)); }
        float span = band(f.y, -0.5, spd, fw.y) * step(1.0, cell.y);
        float r = uHash(vec2(id.y, floor(uu / 9.6)) + floor(vMyWorld.xz * 0.02) * 3.0);
        float r2 = uHash(id + 11.0);
        vec3 tint = myAlb;
        float bright = dot(tint, vec3(0.33));
        // glass: a tinted mirror with a little of the office behind it
        vec3 V = normalize(vMyWorld - cameraPosition);
        float inz = max(dot(V, -N), 0.08);
        float ceilT = (1.0 - f.y) / max(V.y / inz, 0.02);
        float ceilG = clamp(1.0 - ceilT * 0.25, 0.0, 1.0);
        float dimr = fract(r * 37.0), lit = step(0.56, r) * step(0.12, r2) * (0.13 + 0.87 * dimr * dimr); // (cleaners on one floor, a deadline on the next)
        vec3 office = mix(mix(vec3(1.0, 0.68, 0.36), vec3(1.0, 0.84, 0.6), fract(r * 19.0)), vec3(0.66, 0.84, 1.0), step(0.8, fract(r * 7.0)));
        float strip = 0.55 + 0.45 * step(0.5, fract(uu / 2.4 + (V.x + V.z) * 2.0)) * step(0.55, f.y);
        vec3 gA = tint * 0.55;
        vec3 fc = st > 1.5 && st < 2.5 ? mix(vec3(0.62), tint * 1.4 + 0.12, 0.5) : tint * 0.5 + 0.02;
        float solid = clamp(max(frame, span), 0.0, 1.0);
        myAlb = mix(gA, fc, solid);
        myMetal = mix(0.78, st > 1.5 && st < 2.5 ? 0.1 : 0.7, solid);
        myRough = mix(0.045 + 0.03 * r2, 0.38, solid);
        myEmis = office * lit * smoothstep(0.15, 0.6, uNight) * (0.55 + 0.75 * f.y) * strip * (1.0 - solid) * 1.15;
        myEmis = mix(myEmis, office * lit * uNight * 0.62, far);
        myTilt = (r2 - 0.5) * 0.035 * (1.0 - solid) * (1.0 - far);
`;

// ground + plain surfaces, by the kind byte (F.ASPH, F.WALK, ... in models.js)
const GROUND = /* glsl */`
    float kind = 255.0 - vSub;       // 0 plain, 1 asphalt, 2 sidewalk, 3 grass, 4 sand, 5 wood, 6 brick, 7 stucco, 8 polished stone, 9 roof, 10 leaves, 11 cloth, 12 carpet
    vec2 wxz = vMyWorld.xz;
    float cd = distance(vMyWorld, cameraPosition), near = 1.0 - smoothstep(18.0 * DET, 70.0 * DET, cd), mid = 1.0 - smoothstep(60.0 * DET, 260.0 * DET, cd);
    float upF = step(0.75, vMyWN.y), wetK = 0.0, pud = 0.0;
    if (kind > 0.5 && kind < 1.5 && upF > 0.5) {
      // asphalt: aggregate, patched squares, sealed cracks, darker where the tyres run
      float n1 = uFbm(wxz * 0.11), n2 = uNoise(wxz * 9.0), n3 = uNoise(wxz * 31.0);
      float patchy = step(0.93, uHash(floor(wxz / vec2(5.5, 7.5)))) * band(fract(wxz.x / 5.5), 0.1, 0.8, 0.01) * band(fract(wxz.y / 7.5), 0.15, 0.7, 0.01);
      float crack = 1.0 - smoothstep(0.0, 0.035, abs(uFbm(wxz * 0.35 + 40.0) - 0.5));
      myAlb *= 0.72 + 0.5 * n1;
      myAlb *= 1.0 + near * (0.34 * (n3 - 0.5) + 0.2 * (n2 - 0.5));
      myAlb *= 1.0 - patchy * 0.3 * mid; myAlb *= 1.0 - crack * 0.3 * near * smoothstep(0.55, 0.75, uNoise(wxz * 0.045 + 77.0));
      myRough = 0.92 - 0.1 * n2; wetK = 1.0;
      myBump = near * 0.35 * vec2(n3 - 0.5, uNoise(wxz * 31.0 + 19.0) - 0.5);
      pud = smoothstep(0.54, 0.62, uFbm(wxz * 0.16 + 9.0)) * uWet;
    } else if (kind > 1.5 && kind < 2.5 && upF > 0.5) {
      // concrete pavement: 1.5 m slabs, joints, stains
      vec2 sl = wxz / 1.5, sf = fract(sl), sw = max(fwidth(sl), vec2(0.004));
      float joint = 1.0 - band(sf.x, 0.012, 0.988, sw.x) * band(sf.y, 0.012, 0.988, sw.y);
      float n1 = uFbm(wxz * 0.5), n2 = uNoise(wxz * 22.0);
      myAlb *= 0.8 + 0.24 * n1 + mid * 0.09 * (uHash(floor(sl)) - 0.5);
      myAlb *= 1.0 - joint * 0.42 * mid; myAlb *= 1.0 + near * 0.16 * (n2 - 0.5);
      myAlb *= 1.0 - 0.3 * near * smoothstep(0.86, 0.9, uNoise(wxz * 2.7 + 50.0)) * 0.6;
      myRough = 0.86; wetK = 0.75; myBump = near * 0.12 * vec2(n2 - 0.5, uNoise(wxz * 22.0 + 8.0) - 0.5);
      pud = smoothstep(0.62, 0.7, uFbm(wxz * 0.3 + 21.0)) * uWet * 0.7;
    } else if (kind > 2.5 && kind < 3.5) {
      // grass: blades, mown stripes, dry spots
      float n1 = uFbm(wxz * 0.22), n2 = uNoise(wxz * vec2(26.0, 11.0)), n3 = uNoise(wxz * vec2(9.0, 34.0) + 5.0);
      myAlb *= mix(vec3(0.62, 0.62, 0.5), vec3(1.02, 0.86, 0.66), n1);
      myAlb = mix(myAlb, vec3(0.32, 0.27, 0.11), 0.35 * smoothstep(0.66, 0.86, uFbm(wxz * 0.13 + 30.0)));
      myAlb *= 1.0 + near * 0.75 * (n2 * n3 * 2.0 - 0.5);
      myRough = 0.95; myBump = near * 0.8 * vec2(n2 - 0.5, n3 - 0.5); wetK = 0.35;
    } else if (kind > 3.5 && kind < 4.5) {
      float n1 = uFbm(wxz * 0.3), rp = sin(wxz.x * 5.0 + uNoise(wxz * 0.8) * 7.0 + wxz.y * 1.6);
      myAlb *= 0.88 + 0.2 * n1; myAlb *= 1.0 + near * (0.06 * rp + 0.14 * (uNoise(wxz * 40.0) - 0.5));
      myRough = 0.96; myBump = near * vec2(0.22 * cos(wxz.x * 5.0 + uNoise(wxz * 0.8) * 7.0 + wxz.y * 1.6), 0.5 * (uNoise(wxz * 6.0) - 0.5)); wetK = 0.8;
    } else if (kind > 4.5 && kind < 5.5) {
      vec2 q = abs(vMyWN.y) > 0.5 ? wxz : vec2(vMyWorld.x + vMyWorld.z, vMyWorld.y);
      vec2 pl = vec2(q.x / 1.9 + uHash(vec2(floor(q.y / 0.17), 3.0)) * 3.0, q.y / 0.17), pf = fract(pl);
      float gr = uNoise(vec2(q.x * 2.2, q.y * 40.0) + uHash(floor(pl)) * 20.0);
      myAlb *= 0.72 + 0.34 * uHash(floor(pl)) + 0.22 * (gr - 0.5) * near;
      myAlb *= 1.0 - near * 0.5 * (1.0 - band(pf.y, 0.035, 0.965, 0.03) * band(pf.x, 0.004, 0.996, 0.005));
      myRough = 0.42 + 0.2 * gr;
    } else if (kind > 5.5 && kind < 6.5 && vMyWN.y > 0.25 && vMyWN.y < 0.97) {
      // a sloping roof: rows of barrel tiles running down the slope
      vec2 hd = normalize(vMyWN.xz + 1e-5), tv = vec2(dot(wxz, vec2(-hd.y, hd.x)) / 0.3, dot(wxz, hd) / 0.42);
      vec2 tf = fract(tv), ti = floor(tv); float bl = 1.0 - smoothstep(20.0 * DET, 90.0 * DET, cd);
      myAlb *= 0.84 + 0.3 * uHash(ti) + 0.16 * (uFbm(wxz * 0.6) - 0.5);
      myAlb *= mix(1.0, (0.62 + 0.5 * sin(tf.x * 3.14159)) * (1.0 - 0.45 * smoothstep(0.8, 1.0, tf.y)), bl);
      myRough = 0.72;
    } else if (kind > 5.5 && kind < 6.5) {
      vec2 q = abs(vMyWN.y) > 0.5 ? wxz : vec2(abs(vMyWN.x) > 0.5 ? vMyWorld.z : vMyWorld.x, vMyWorld.y);
      vec2 bk = vec2(q.x / 0.46 + floor(q.y / 0.16) * 0.5, q.y / 0.16), bf = fract(bk);
      myAlb *= 0.8 + 0.36 * uHash(floor(bk));
      myAlb = mix(myAlb, vec3(0.45, 0.42, 0.38), (0.15 + 0.6 * near) * (1.0 - band(bf.x, 0.03, 0.97, 0.03) * band(bf.y, 0.08, 0.92, 0.06)));
      myRough = 0.9;
    } else if (kind > 6.5 && kind < 7.5) {
      vec2 q = abs(vMyWN.y) > 0.5 ? wxz : vec2(abs(vMyWN.x) > 0.5 ? vMyWorld.z : vMyWorld.x, vMyWorld.y);
      myAlb *= 0.9 + 0.18 * uFbm(q * 0.5) - 0.08 * uNoise(vec2(q.x * 2.4, q.y * 0.15)); myAlb *= 1.0 + near * 0.12 * (uNoise(q * 17.0) - 0.5); myRough = 0.88;
    } else if (kind > 7.5 && kind < 8.5) {
      vec2 q = abs(vMyWN.y) > 0.5 ? wxz : vec2(abs(vMyWN.x) > 0.5 ? vMyWorld.z : vMyWorld.x, vMyWorld.y);
      float vein = 1.0 - smoothstep(0.0, 0.05, abs(uFbm(q * 0.7 + uFbm(q * 0.5) * 2.0) - 0.5));
      vec2 tl = q / 1.2, tf = fract(tl);
      myAlb *= 0.94 + 0.1 * uHash(floor(tl)); myAlb *= 1.0 - 0.22 * vein; myAlb *= 1.0 - 0.3 * near * (1.0 - band(tf.x, 0.006, 0.994, 0.006) * band(tf.y, 0.006, 0.994, 0.006));
      myRough = 0.12; myRefl = 0.35 * upF;
    } else if (kind > 8.5 && kind < 9.5) {
      myAlb *= 0.76 + 0.34 * uFbm(wxz * 0.35); myAlb *= 1.0 + near * 0.35 * (uNoise(wxz * 24.0) - 0.5); myRough = 0.95; wetK = 0.7; pud = smoothstep(0.55, 0.64, uFbm(wxz * 0.2)) * uWet;
    } else if (kind > 9.5 && kind < 10.5) {
      myAlb *= 0.72 + 0.6 * uNoise(vMyWorld.xz * 6.0 + vMyWorld.y * 5.0); myRough = 0.75; myEmis = myAlb * 0.05 * (1.0 - uNight);
    } else if (kind > 10.5 && kind < 11.5) {
      vec2 q = abs(vMyWN.y) > 0.5 ? wxz : vec2(vMyWorld.x + vMyWorld.z, vMyWorld.y);
      myAlb *= 0.88 + 0.12 * step(0.5, fract(q.x * 45.0)) + 0.12 * (uNoise(q * 9.0) - 0.5); myRough = 0.95;
    } else if (kind > 11.5 && kind < 12.5) {
      myAlb *= 0.86 + 0.28 * uNoise(wxz * 48.0); myRough = 1.0;
    } else {
      // everything unmarked: a whisper of grain so nothing is one flat colour
      vec2 q = abs(vMyWN.y) > 0.5 ? wxz : vec2(abs(vMyWN.x) > 0.5 ? vMyWorld.z : vMyWorld.x, vMyWorld.y);
      myAlb *= 0.94 + 0.12 * uFbm(q * 0.8);
      myRough = 0.78;
    }
    if (wetK > 0.0 && uWet > 0.001) {
      float w = uWet * wetK;
      myAlb *= mix(1.0, 0.5, w); myRough = mix(myRough, 0.3, w); myBump *= 1.0 - 0.6 * w;
      pud *= upF * wetK;
      myRough = mix(myRough, 0.03, pud); myAlb *= 1.0 - 0.45 * pud; myBump *= 1.0 - pud;
      myRefl = max(myRefl, w * 0.24 + pud * 0.6);
      if (uRain > 0.01 && near > 0.0) { // rings where drops land
        vec2 rc = wxz * 2.2, ri = floor(rc), rf = fract(rc) - 0.5; float rh = uHash(ri), rt = fract(uTime * 1.4 + rh * 7.0);
        float rr = length(rf - (vec2(uHash(ri + 3.0), uHash(ri + 8.0)) - 0.5) * 0.5), ring = sin((rr - rt * 0.42) * 46.0) * (1.0 - smoothstep(0.0, 0.07, abs(rr - rt * 0.42))) * (1.0 - rt);
        myBump += normalize(rf + 1e-4) * ring * 0.5 * uRain * near * (0.4 + pud);
      }
    }
`;

// sets myAlb, myRough, myMetal, myEmis, myCoat, myOcc (ambient occlusion), myRefl (screen-space reflections), myBump
const ULTRA_FRAG_SURFACE = /* glsl */`
  float flag = floor(vCol.a + 0.5);
  vec3 myAlb = vCol.rgb;
  float myRough = 0.82, myMetal = 0.0, myCoat = 0.0, myOcc = 1.0, myRefl = 0.0, mySpec = 1.0, myTilt = 0.0;
  vec2 myBump = vec2(0.0);
  vec3 myEmis = vec3(0.0);
  if (flag < 0.5) { myAlb *= vPaint; myRough = 0.42; myMetal = 0.35; myCoat = 1.0;
    #ifdef PHOTO
    myRough = 0.34;
    #endif
  }
  else if (flag < 1.5) {
    #ifdef WINDOWS
      vec3 N = normalize(vMyWN);
      float st = floor(vSub + 0.5) - 32.0;
      if (abs(N.y) < 0.5) {
        ${CURTAIN}
      } else { myRough = 0.7; }
    #else
      myAlb *= vPaint; myEmis = myAlb * 4.0;
    #endif
  }
  else if (flag < 2.5) { myAlb *= vPaint; myEmis = myAlb * 4.0; }
  else if (flag < 3.5) { myRough = 0.92; }
  else if (flag < 4.5) { myEmis = myAlb * mix(0.9, 5.0, max(uNight, uIndoor * 0.55)); myAlb *= 0.4; }
  else if (flag < 5.5) { myRough = 0.24; myMetal = 1.0; }
  else if (flag < 6.5) {
    #ifdef WINDOWS
      vec3 N = normalize(vMyWN);
      float st = floor(vSub + 0.5) - 192.0;
      if (abs(N.y) < 0.5) {
        ${FACADE}
      }
    #else
      myAlb *= vPaint; myRough = 0.55; // skin (characters reuse flag 6)
    #endif
  }
  else if (flag < 7.5) { myAlb *= 0.35; myRough = 0.04; myMetal = 0.2; }
  else {
  #ifdef GROUND_DETAIL
    ${GROUND}
    #ifdef PHOTO
    // grain you only see from close by: grit in the asphalt, pores in stone and plaster
    { float mk = 1.0 - smoothstep(3.0, 14.0, cd); if (mk > 0.0 && pud < 0.4 && ((kind > 0.5 && kind < 4.5) || (kind > 5.5 && kind < 7.5))) {
      vec2 mp = upF > 0.5 ? wxz : vec2(vMyWorld.x + vMyWorld.z, vMyWorld.y); float m0 = uNoise(mp * 84.0); myAlb *= 1.0 + mk * 0.16 * (m0 - 0.5); myBump += mk * 0.16 * vec2(m0 - 0.5, uNoise(mp * 84.0 + 23.0) - 0.5); } }
    #endif
  #endif
  }
`;

const SKY_UNIFORMS = ['uSkyZ', 'uSkyH', 'uSkyS', 'uSunV', 'uCloud'];
const FOG_FRAG = /* glsl */`
#ifdef USE_FOG
  {
    vec3 fd = vMyWorld - cameraPosition; float fl = max(length(fd), 1e-3); fd /= fl;
    float ff = smoothstep(fogNear, fogFar, vFogDepth);
    float hz = (1.0 - exp(-fl * uHaze)) * (1.0 - uIndoor);
    vec3 fc = uFogOwn > 0.5 ? fogColor : skyBase(vec3(fd.x, max(fd.y, 0.015), fd.z));
  #ifdef SEE_THROUGH
    hz *= 0.3;
  #endif
    myRefl *= 1.0 - ff;
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fc, max(ff, hz));
  }
#endif
#ifdef SEE_THROUGH
  {
    float fz = 1.0 - clamp(abs(dot(normalize(cameraPosition - vMyWorld), normalize(vMyWN))), 0.0, 1.0);
    float tint = mix(0.7, 0.2, clamp(dot(vCol.rgb, vec3(9.0)), 0.0, 1.0));
    gl_FragColor.a = clamp(max(tint, 0.1 + 0.75 * fz * fz * fz * fz), 0.0, 1.0);
  #ifdef USE_FOG
    gl_FragColor.a = max(gl_FragColor.a, smoothstep(fogNear, fogFar, vFogDepth));
  #endif
  }
#endif
#ifdef GROUND_DETAIL
  { // how mirror-like this pixel is, for the reflection pass (1 = not at all)
    float fz = 1.0 - clamp(dot(normalize(cameraPosition - vMyWorld), normalize(vMyWN)), 0.0, 1.0);
    gl_FragColor.a = 1.0 - 0.9 * clamp(myRefl * (0.3 + 1.2 * fz * fz * fz), 0.0, 1.0);
  }
#endif
`;
const NORMAL_FRAG = /* glsl */`
  #ifdef WINDOWS
  if (abs(myBump.x) + abs(myBump.y) + abs(myTilt) > 1e-4) {
    vec3 wn = normalize(vMyWN), tt = normalize(cross(abs(wn.y) > 0.5 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0), wn)), bb = cross(wn, tt);
    normal = normalize((viewMatrix * vec4(normalize(wn + tt * (myBump.x + myTilt) + bb * (myBump.y + myTilt * 0.6)), 0.0)).xyz);
  }
  #endif
`;
// Ultra (Photo) only. Two shadow maps for the sun: a fine one around the subject and a wide one for the rest of the city
const FAR_SHADE = /* glsl */`#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
  getDirectionalLightInfo( directionalLights[ 0 ], directLight );
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
  if (receiveShadow) {
    vec2 q0 = abs(vDirectionalShadowCoord[0].xy / vDirectionalShadowCoord[0].w - 0.5); float e0 = max(q0.x, q0.y), s0 = 1.0;
    if (e0 < 0.5) s0 = getShadow( directionalShadowMap[ 0 ], directionalLightShadows[ 0 ].shadowMapSize, directionalLightShadows[ 0 ].shadowBias, directionalLightShadows[ 0 ].shadowRadius, vDirectionalShadowCoord[ 0 ] );
    #if NUM_DIR_LIGHT_SHADOWS > 1
    if (e0 > 0.44) { vec2 q1 = abs(vDirectionalShadowCoord[1].xy / vDirectionalShadowCoord[1].w - 0.5);
      float s1 = getShadow( directionalShadowMap[ 1 ], directionalLightShadows[ 1 ].shadowMapSize, directionalLightShadows[ 1 ].shadowBias, directionalLightShadows[ 1 ].shadowRadius, vDirectionalShadowCoord[ 1 ] );
      s0 = mix(s0, mix(s1, 1.0, smoothstep(0.44, 0.5, max(q1.x, q1.y))), smoothstep(0.44, 0.49, e0)); }
    #endif
    directLight.color *= s0;
  }
  #endif
  RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif
`;
const lightsBegin = (photo) => { const c = THREE.ShaderChunk.lights_fragment_begin, a = c.indexOf('#if ( NUM_DIR_LIGHTS > 0 )'), b = c.indexOf('#if ( NUM_RECT_AREA_LIGHTS > 0 )'); return a > 0 && b > a ? c.slice(0, a) + (photo ? FAR_SHADE : NEAR_SHADE) + c.slice(b) : c; };
// every other Ultra level: sharp shadows around you, and where those end the baked ones (bakelight.js). Close by the
// baked ones only add what stands too far away to be in the sharp map
const NEAR_SHADE = /* glsl */`#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
  getDirectionalLightInfo( directionalLights[ 0 ], directLight );
  {
    float s0 = 1.0, gap = uIndoor > 0.99 ? -50.0 : bakedGap(vMyWorld, normalize(vMyWN)), far0 = 1.0 - smoothstep(0.0, 1.4, gap);
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
    vec2 q0 = abs(vDirectionalShadowCoord[0].xy / vDirectionalShadowCoord[0].w - 0.5); float e0 = max(q0.x, q0.y);
    if (receiveShadow) { if (e0 < 0.5) s0 = getShadow( directionalShadowMap[ 0 ], directionalLightShadows[ 0 ].shadowMapSize, directionalLightShadows[ 0 ].shadowBias, directionalLightShadows[ 0 ].shadowRadius, vDirectionalShadowCoord[ 0 ] ); }
    else e0 = 1.0;
    s0 = mix(min(s0, 1.0 - smoothstep(4.0, 9.0, gap)), far0, smoothstep(0.43, 0.49, e0));
  #else
    s0 = far0;
  #endif
    directLight.color *= mix(s0, 1.0, uIndoor * step(0.99, uIndoor));
  }
  RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif
`;
// paint, chrome and glass near the subject mirror what really stands there: a picture taken all the way round from one
// spot (studiofx.js Mirror). Rays are bent as if the surroundings stood on a ball around that spot, with a flat floor
const REAL_PARS = /* glsl */`
uniform samplerCube tReal; uniform vec4 uReal; uniform float uRealH; uniform float uRealN;
vec3 realRefl(vec3 rel, vec3 n, vec3 v, float ro) {
  vec3 d = inverseTransformDirection(reflect(-v, n), viewMatrix); float S = 30.0, b = dot(rel, d), c = dot(rel, rel) - S * S, t = c < 0.0 ? sqrt(b * b - c) - b : S;
  if (d.y < -0.001) t = min(t, max(0.02, (rel.y + uRealH) / -d.y));
  vec3 p = rel + d * t; float m = max(abs(p.x), abs(p.z)); if (p.y < 0.0 && max(m, -p.y) < uRealN) p.xz = m < 0.01 ? vec2(uRealN, 0.0) : p.xz * (uRealN / m); // (the floor right under the subject isn't in the picture: take it from beside it)
  return min(textureLod(tReal, p, ro * (1.7 - 0.7 * ro) * 7.0).rgb, vec3(14.0));
}
`;
function patchStandard(mat, { windows = false, ground = false, char = false, key = 'u', glass = false } = {}) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uPaint = mat.userData.uPaint;
    for (const k of ['uNight', 'uTime', 'uWet', 'uRain', 'uIndoor', 'uSunDir', 'uHaze', 'uFogOwn', 'tSunA', 'tSunB', 'tOpen', 'uBake', 'uBakeK', ...SKY_UNIFORMS]) shader.uniforms[k] = U[k];
    if (char) { shader.uniforms.uBones = mat.userData.uBones; shader.uniforms.uBoneSize = mat.userData.uBoneSize; shader.uniforms.uCharMap = mat.userData.uCharMap; shader.uniforms.uUseMap = mat.userData.uUseMap; }
    if (windows) shader.defines.WINDOWS = 1;
    if (ground) shader.defines.GROUND_DETAIL = 1;
    if (glass) shader.defines.SEE_THROUGH = 1;
    const photo = !!(G.quality && G.quality.photo); if (photo) for (const k of ['tReal', 'uReal', 'uRealH', 'uRealN']) shader.uniforms[k] = U[k]; // (PHOTO goes into the text below, never into defines: those belong to the material and would stay)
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
    fs = fs.replace('#include <common>', '#include <common>\n' + (photo ? '#define PHOTO\n' : '') + ULTRA_FRAG_PARS + 'uniform float uHaze; uniform float uFogOwn;\n' + (photo ? REAL_PARS : BAKED) + (char ? 'uniform sampler2D uCharMap; uniform float uUseMap; varying vec2 vCUv;\n' : ''));
    fs = fs.replace('#include <color_fragment>', '#include <color_fragment>\n' + ULTRA_FRAG_SURFACE
      + (char ? '\n  if (uUseMap > 0.5) { myAlb = pow(texture2D(uCharMap, vCUv).rgb, vec3(2.2)); myRough = 0.7; }' : '') + '\n  diffuseColor.rgb = myAlb;');
    fs = fs.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = myRough;');
    fs = fs.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n  metalnessFactor = myMetal;');
    fs = fs.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + NORMAL_FRAG);
    fs = fs.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance = myEmis;');
    fs = fs.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n  #ifdef USE_CLEARCOAT\n  material.clearcoat *= myCoat;\n' + (photo ? '  material.clearcoatF0 = vec3(0.085); material.clearcoatRoughness = 0.0525;\n' : '') + '  #endif');
    // the reflected sky doesn't reach indoors: rooms are lit by their own lamps
    fs = fs.replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
  #ifdef USE_ENVMAP
    iblIrradiance = mix(vec3(dot(iblIrradiance, vec3(0.2126, 0.7152, 0.0722))), iblIrradiance, 0.45) * mix(vec3(1.02, 1.0, 0.98), vec3(0.34, 0.325, 0.3), uIndoor); // (shade is a neutral grey, not navy)
    radiance *= mix(1.0, 0.4, uIndoor);
    #ifdef USE_CLEARCOAT
    clearcoatRadiance *= mix(1.0, 0.45, uIndoor);
    #endif
    #if defined(PHOTO) && defined(RE_IndirectSpecular)
    if (uReal.w > 0.0) { vec3 rel = vMyWorld - uReal.xyz; float rk = 1.0 - smoothstep(uReal.w * 0.5, uReal.w, length(rel));
      if (rk > 0.0) { radiance = mix(radiance, realRefl(rel, geometryNormal, geometryViewDir, material.roughness), rk);
        #ifdef USE_CLEARCOAT
        clearcoatRadiance = mix(clearcoatRadiance, realRefl(rel, geometryClearcoatNormal, geometryViewDir, material.clearcoatRoughness), rk);
        #endif
      } }
    #endif
  #endif`);
    fs = fs.replace('#include <lights_fragment_begin>', lightsBegin(photo));
    fs = fs.replace('#include <aomap_fragment>', '#include <aomap_fragment>\n  float own = myOcc; ' + (photo ? '' : 'if (uIndoor < 0.99) myOcc *= mix(0.62 + 0.38 * bakedSky(vMyWorld, normalize(vMyWN)), 1.0, uIndoor); ') + 'reflectedLight.indirectDiffuse *= myOcc; reflectedLight.indirectSpecular *= myOcc; reflectedLight.directDiffuse *= 0.35 + 0.65 * own;'
      + (char ? '\n  { float rim = 1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0); reflectedLight.indirectDiffuse += diffuseColor.rgb * rim * rim * rim * 0.9 * mix(uSkyH, vec3(0.5, 0.4, 0.3), uIndoor); }' : ''));
    fs = fs.replace('#include <fog_fragment>', FOG_FRAG);
    shader.fragmentShader = fs;
  };
  mat.customProgramCacheKey = () => 'ultra-' + key + (windows ? 'w' : '') + (ground ? 'g' : '') + (char ? 'c' : '') + (glass ? 'x' : '') + (G.quality && G.quality.photo ? '*' : '');
  return mat;
}

// characters: rigid skinning from a float texture (see characters.js)
const CHAR_PARS = /* glsl */`
attribute float aPart; attribute float aInst; attribute vec3 aPaint; attribute vec3 aPaint2; attribute vec3 aSkin;
attribute vec2 aUv; varying vec2 vCUv;
attribute float aPart2; attribute float aW; attribute vec3 aPos2; attribute vec4 aTuck; attribute float aHide;
uniform sampler2D uBones; uniform vec2 uBoneSize;
vec4 bfetch(float x, float y) { return texture2D(uBones, (vec2(x, y) + 0.5) / uBoneSize); }
`;
const CHAR_COLOR = /* glsl */`
  vCUv = aUv;
  {
    float cf = floor(col.a * 8.0 + 0.5);
    if (cf < 0.5) vCol.rgb *= pow(aPaint, vec3(2.2));
    else if (cf < 2.5) { vCol.rgb *= pow(aPaint2, vec3(2.2)); vCol.a = 8.0; }
    if (cf > 5.5 && cf < 6.5) { vCol.rgb *= pow(abs(aSkin), vec3(2.2)); vCol.a = 8.0; }
    if (aSkin.x < 0.0) { vCol.rgb = pow(-aSkin, vec3(2.2)); vCol.a = 8.0; }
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
const CHAR_POS = 'vec3 tuck0 = vec3(0.0); if (aTuck.x > 0.5 && mod(floor(aHide / aTuck.x), 2.0) > 0.5) { if (aTuck.w < -5.0) tuck0 = vec3(aTuck.y, -aTuck.w - 10.0, aTuck.z) - position; else tuck0.xz = (aTuck.yz - position.xz) * (1.0 - aTuck.w); } vec3 transformed = mix((boneM * vec4(position + tuck0, 1.0)).xyz, (boneM2 * vec4(aPos2 + tuck0, 1.0)).xyz, aW);';

// windows you look through: only the reflection is added, what's behind is tinted (more at a slant, more on dark glass)
export function ultraGlass() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.04, metalness: 0, transparent: true, depthWrite: false, blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  m.userData.uPaint = { value: new THREE.Color(1, 1, 1) }; m.uniforms = { uPaint: m.userData.uPaint }; m.envMapIntensity = 1.25;
  return patchStandard(m, { key: 'glass', glass: true });
}
export function ultraLite({ windows = false, paint = null, side = THREE.FrontSide, physical = false, ground = false } = {}) {
  const m = physical
    ? new THREE.MeshPhysicalMaterial({ roughness: 0.5, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.08, side })
    : new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0, side });
  m.userData.uPaint = { value: paint || new THREE.Color(1, 1, 1) };
  m.uniforms = { uPaint: m.userData.uPaint }; // lets old code write material.uniforms.uPaint.value
  m.envMapIntensity = 1;
  return patchStandard(m, { windows, ground, key: physical ? 'p' : 's' });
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

// ---------------------------------------------------------------- sky (HDR, clouds lit by the sun, stars, moon, lightning)
export function ultraSkyMaterial() {
  return new THREE.ShaderMaterial({
    defines: { OCT: G.quality && G.quality.perf ? 3 : 4 },
    uniforms: Object.assign({ uZen: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3() }, uSunC: { value: new THREE.Color() }, uMoon: { value: new THREE.Vector3(-0.3, 0.6, 0.4).normalize() } },
      Object.fromEntries(['uNight', 'uTime', 'uFlash', 'uWind', ...SKY_UNIFORMS].map((k) => [k, U[k]]))),
    vertexShader: `varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }`,
    fragmentShader: /* glsl */`
      uniform float uNight; uniform float uTime; uniform float uFlash; uniform vec2 uWind; uniform vec3 uMoon;
      varying vec3 vD;
      ${SKY_BASE}
      float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < OCT; i++) { s += a * n(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; } return s; }
      void main(){
        vec3 d = normalize(vD);
        vec3 c = skyBase(d);
        float s = max(dot(d, uSunV), 0.0), clear = 1.0 - uCloud;
        // the disc and its glare
        c += uSkyS * (smoothstep(0.99972, 0.99985, s) * 60.0 + pow(s, 1400.0) * 9.0 + pow(s, 90.0) * 0.7) * (0.04 + 0.96 * clear * clear);
        float cov = 0.0;
        if (d.y > 0.01) {
          vec2 uv = d.xz / (d.y + 0.12) * 1.25 + uWind;
          float thr = mix(0.66, 0.2, uCloud), soft = mix(0.2, 0.3, uCloud);
          float n0 = fbm(uv);
          cov = smoothstep(thr, thr + soft, n0);
          // a second sample a step toward the sun: where it's thinner, light comes through the edge
          vec2 sd = normalize(uSunV.xz + 1e-3) * 0.16;
          float n1 = fbm(uv + sd);
          float edge = clamp((n0 - n1) * 3.2 + 0.45, 0.0, 1.0);
          vec3 amb = mix(uSkyZ, uSkyH, 0.55) * mix(1.12, 0.62, uCloud);
          vec3 lit = uSkyS * (0.55 + 0.5 * pow(s, 5.0)) + uSkyH * 0.35;
          vec3 cc = mix(amb, amb * 0.6 + lit, edge * (1.0 - uCloud * 0.7));
          cc *= 1.0 - 0.35 * smoothstep(thr + soft * 0.6, thr + soft * 2.0, n0) * (0.4 + uCloud);
          cc += uSkyS * pow(s, 40.0) * 1.4 * (1.0 - cov) * clear;
          c = mix(c, cc, cov * smoothstep(0.01, 0.16, d.y) * 0.94);
          // high thin cirrus catching the last light
          float ci = smoothstep(0.5, 0.95, fbm(uv * vec2(0.35, 1.6) + 40.0)) * (1.0 - uCloud);
          c += (uSkyS * 0.22 + uSkyH * 0.12) * ci * smoothstep(0.08, 0.35, d.y) * (1.0 - cov);
        }
        // stars + moon
        if (uNight > 0.01 && d.y > 0.0) {
          float open = smoothstep(0.4, 0.95, uNight) * (1.0 - cov) * clear;
          vec2 sp = d.xz / (d.y + 1.0) * 240.0; vec2 si = floor(sp); float sh = h(si);
          float st = step(0.9945, sh) * (1.0 - smoothstep(0.1, 0.5, length(fract(sp) - 0.5))) * (0.6 + 0.4 * sin(uTime * (1.0 + sh * 3.0) + sh * 400.0)) * (0.4 + 3.0 * fract(sh * 517.0));
          c += mix(vec3(1.0, 0.85, 0.7), vec3(0.7, 0.85, 1.0), fract(sh * 91.0)) * st * open * 0.9 * smoothstep(0.03, 0.3, d.y);
          float m = max(dot(d, uMoon), 0.0);
          float disc = smoothstep(0.99915, 0.9993, m);
          c += (vec3(0.95, 0.96, 1.0) * disc * (0.75 + 0.35 * n(d.xy * 90.0)) * 2.4 + vec3(0.45, 0.55, 0.85) * (pow(m, 900.0) * 0.5 + pow(m, 40.0) * 0.06)) * uNight * (1.0 - 0.8 * cov) * (0.15 + 0.85 * clear);
        }
        c += vec3(0.7, 0.75, 1.0) * uFlash * (0.25 + 1.2 * cov);
        if (d.y < 0.0) c = mix(c, uSkyH * 0.55, smoothstep(0.0, -0.25, d.y));
        gl_FragColor = vec4(c, 1.0);
      }`,
    side: THREE.BackSide, depthWrite: false,
  });
}

export function ultraWaterMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: Object.assign({}, U),
    vertexShader: `varying vec3 vW; void main(){ vec4 wp = modelMatrix * vec4(position,1.0); vW = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`,
    // the haze is worked out per pixel: the sheet of water has corners kilometres apart, and haze worked out at the
    // corners painted the whole bay in the colour of the horizon
    fragmentShader: /* glsl */`
      uniform vec3 uFogColor; uniform float uFogOwn; uniform float uNight; uniform float uTime; uniform float uRain; uniform float uFlash; uniform float uFogNear; uniform float uFogFar; uniform float uHaze;
      varying vec3 vW;
      ${SKY_BASE}
      vec2 wave(vec2 p, vec2 dir, float fr, float sp, float amp) { float ph = dot(p, dir) * fr + uTime * sp; return dir * cos(ph) * amp * fr; }
      float wh(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float wn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(wh(i), wh(i + vec2(1, 0)), f.x), mix(wh(i + vec2(0, 1)), wh(i + vec2(1, 1)), f.x), f.y); }
      ${WATER_HOLES}
      ${WATER_SHORE}
      void main() {
        holes(vW);
        vec2 p = vW.xz;
        vec2 sh = shore(p);
        float cd = distance(vW, cameraPosition), near = 1.0 - smoothstep(20.0, 160.0, cd), vFog = max(smoothstep(uFogNear * 1.15, uFogFar * 1.7, cd), 1.0 - exp(-cd * uHaze));
        vec2 g = wave(p, normalize(vec2(1.0, 0.3)), 0.12, 1.1, 0.35) + wave(p, normalize(vec2(-0.4, 1.0)), 0.21, 1.6, 0.18)
               + wave(p, normalize(vec2(0.7, -0.7)), 0.47, 2.3, 0.07) + wave(p, normalize(vec2(-0.9, -0.2)), 1.3, 3.1, 0.02);
        // small chop, only where you can see it
        vec2 q = p * 1.4 + vec2(uTime * 0.7, uTime * 0.4), e = vec2(0.35, 0.0);
        float a0 = wn(q) + wn(q * 2.3 - uTime * 0.5) * 0.5;
        g += vec2(wn(q + e.xy) + wn((q + e.xy) * 2.3 - uTime * 0.5) * 0.5 - a0, wn(q + e.yx) + wn((q + e.yx) * 2.3 - uTime * 0.5) * 0.5 - a0) * (0.32 + 0.5 * uRain) * near;
        g *= mix(1.0, 0.45, smoothstep(120.0, 420.0, cd));
        vec3 N = normalize(vec3(-g.x, 1.0, -g.y));
        vec3 V = normalize(cameraPosition - vW);
        vec3 R = reflect(-V, N); float lowS = (1.0 - smoothstep(0.0, 0.4, uSunV.y)) * (1.0 - uNight), gust = wn(p * 0.011 + uTime * 0.02) * 0.65 + wn(p * 0.037 - uTime * 0.03) * 0.35;
        R = normalize(vec3(R.x, abs(R.y) + 0.1 + (0.12 + 0.16 * lowS) * gust * 1.6, R.z)); // (waves lean every way: on the whole they show a higher bit of sky, more so where a gust ruffles the bay)
        vec3 sky = skyBase(R) * mix(1.0, 0.8, uCloud) * mix(vec3(1.0), vec3(0.62, 0.72, 0.92), lowS); // (a low sun: the bay keeps some blue)
        float fres = 0.02 + 0.76 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
        vec3 day = uSkyH * 0.55 + uSkyS * 0.3 + uSkyZ * 0.25;
        // clear tropical water: turquoise over the sand, blue-green in the bay, light scattering through the crests
        vec3 body = mix(vec3(0.004, 0.075, 0.115), vec3(0.012, 0.19, 0.22), 0.35 + 0.35 * clamp(g.x + g.y + 0.5, 0.0, 1.0));
        body = mix(body, vec3(0.05, 0.5, 0.46), sh.x * 0.72) * day;
        body += vec3(0.02, 0.22, 0.2) * uSkyS * pow(max(dot(V, -vec3(uSunV.x, 0.0, uSunV.z)), 0.0), 3.0) * clamp(g.x * 1.5 + 0.2, 0.0, 1.0) * 0.4;
        body += vec3(0.006, 0.012, 0.03) * uNight;
        vec3 c = mix(body, sky, fres * (1.0 - sh.y));
        float sp = max(dot(R, uSunV), 0.0);
        c += uSkyS * (pow(sp, 500.0) * 26.0 + pow(sp, 60.0) * 0.5) * (1.0 - uCloud * 0.9);
        vec3 M = normalize(vec3(-0.3, 0.6, 0.4));
        c += vec3(0.5, 0.6, 0.9) * pow(max(dot(R, M), 0.0), 220.0) * uNight * 1.5 * (1.0 - uCloud);
        c = mix(c, vec3(0.8, 0.86, 0.88) * (mix(day, vec3(dot(day, vec3(0.3, 0.55, 0.15))), 0.6) + 0.02), sh.y * 0.85); // surf + wakes (white, even under an orange sky)
        c += vec3(0.6, 0.7, 1.0) * uFlash * fres * 0.6;
        vec3 fd = -V; vec3 fogC = uFogOwn > 0.5 ? pow(uFogColor, vec3(2.2)) : skyBase(vec3(fd.x, 0.015, fd.z));
        gl_FragColor = vec4(mix(c, fogC, vFog), 1.0 - 0.9 * clamp(fres * 1.3 + 0.05, 0.0, 1.0) * (1.0 - smoothstep(uFogFar * 0.45, uFogFar * 0.8, cd)) * (1.0 - sh.y));
      }`,
  });
}

// what cars, glass towers and puddles reflect besides the sky: sunlit ground below, a ring of buildings on the horizon
function envCity() {
  const u = Object.fromEntries(['uNight', ...SKY_UNIFORMS].map((k) => [k, U[k]]));
  const ground = new THREE.Mesh(new THREE.CircleGeometry(9.8, 24).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: u, vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uNight; varying vec3 vP; ${SKY_BASE} void main(){ vec3 l = uSkyS * max(uSunV.y, 0.0) * 0.55 + uSkyZ * 0.35 + uSkyH * 0.25; gl_FragColor = vec4(vec3(0.27, 0.26, 0.245) * l + vec3(0.03, 0.022, 0.016) * uNight, 1.0); }` }));
  ground.position.y = -0.9;
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(9.4, 9.4, 6, 48, 1, true), new THREE.ShaderMaterial({ uniforms: u, side: THREE.BackSide,
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uNight; varying vec3 vP; ${SKY_BASE}
      float h1(float n) { return fract(sin(n * 91.7) * 4371.3); }
      void main(){
        float a = atan(vP.z, vP.x) / 6.28318 * 46.0, b = floor(a), y = vP.y + 0.9;
        float top = 0.5 + 2.6 * h1(b) * h1(b + 7.0) + 0.5 * h1(b * 3.0);
        if (y > top || y < 0.0) discard;
        vec3 n = normalize(vec3(-vP.x, 0.0, -vP.z));
        vec3 l = uSkyS * max(dot(n, uSunV), 0.0) * 0.8 + uSkyH * 0.3 + uSkyZ * 0.25;
        vec3 alb = mix(vec3(0.5, 0.42, 0.36), vec3(0.3, 0.42, 0.5), h1(b + 3.0));
        vec2 w = vec2(fract(a) * 7.0, y * 9.0); float lit = step(0.6, h1(floor(w.x) + floor(w.y) * 13.0 + b * 7.0)) * step(0.25, fract(w.x)) * step(0.3, fract(w.y));
        vec3 neon = h1(b + 5.0) > 0.7 ? vec3(1.2, 0.15, 0.7) : h1(b + 5.0) > 0.5 ? vec3(0.1, 0.8, 1.0) : vec3(0.0);
        gl_FragColor = vec4(alb * l + (vec3(1.0, 0.72, 0.42) * lit * 0.9 + neon * smoothstep(top - 0.14, top - 0.06, y)) * uNight, 1.0);
      }` }));
  ring.position.y = 0;
  return [ground, ring];
}

// ---------------------------------------------------------------- post processing
const FSQ_VERT = `varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
function fsq(frag, uniforms, defines) {
  return new THREE.ShaderMaterial({ vertexShader: FSQ_VERT, fragmentShader: frag, uniforms, defines: defines || {}, depthTest: false, depthWrite: false });
}
const DEPTH_GLSL = /* glsl */`
uniform highp sampler2D tDepth; uniform vec4 uPinv; // 1/proj00, 1/proj11, near, far
float vz(vec2 uv) { float d = texture2D(tDepth, uv).r; return (uPinv.z * uPinv.w) / ((uPinv.w - uPinv.z) * d - uPinv.w); }
vec3 vpos(vec2 uv, float z) { return vec3((uv * 2.0 - 1.0) * uPinv.xy * -z, z); }
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
`;
// The looks (colour grading), one per situation; update() blends them by where the sun is, the clouds and whether you're
// inside. wb: white balance (red, green, blue, on the light itself) · exp: exposure · bp: where black starts · con: how
// much of the film curve · sat: saturation · vib: extra for dull colours only (neon and skin stay as they are)
// lo, mid, hi: tints for shadows, middle tones and highlights · bloom: glow · vig: darker corners
export const LOOKS = {
  day: { wb: [1.02, 1.0, 0.965], exp: 1.12, bp: 0.045, con: 0.5, sat: 1.04, vib: 0.3, lo: [-0.004, 0.002, 0.01], mid: [0.004, 0.002, -0.004], hi: [0.014, 0.01, -0.006], bloom: 0.28, vig: 0.3 },
  gold: { wb: [1.07, 1.0, 0.9], exp: 1.2, bp: 0.04, con: 0.48, sat: 1.04, vib: 0.26, lo: [-0.01, 0.002, 0.02], mid: [0.01, 0.003, -0.012], hi: [0.026, 0.012, -0.024], bloom: 0.36, vig: 0.36 },
  dusk: { wb: [1.0, 1.0, 1.0], exp: 1.3, bp: 0.03, con: 0.42, sat: 1.0, vib: 0.2, lo: [-0.018, 0.0, 0.03], mid: [0.0, -0.002, 0.004], hi: [0.024, 0.008, -0.02], bloom: 0.42, vig: 0.4 },
  night: { wb: [1.04, 1.0, 0.95], exp: 1.75, bp: 0.024, con: 0.36, sat: 1.02, vib: 0.18, lo: [-0.008, 0.002, 0.018], mid: [0.004, 0.0, 0.0], hi: [0.018, 0.006, -0.006], bloom: 0.5, vig: 0.42 },
  storm: { wb: [1.01, 1.0, 0.985], exp: 1.42, bp: 0.06, con: 0.55, sat: 1.08, vib: 0.3, lo: [-0.008, 0.0, 0.008], mid: [0.0, 0.001, 0.0], hi: [0.006, 0.004, 0.0], bloom: 0.4, vig: 0.42 },
  wetnight: { wb: [1.02, 1.0, 0.98], exp: 2.15, bp: 0.026, con: 0.36, sat: 1.04, vib: 0.2, lo: [-0.01, 0.004, 0.02], mid: [0.0, 0.002, 0.002], hi: [0.016, 0.006, -0.002], bloom: 0.58, vig: 0.42 },
  room: { wb: [1.0, 1.0, 0.985], exp: 1.12, bp: 0.034, con: 0.42, sat: 1.03, vib: 0.22, lo: [0.0, 0.0, 0.006], mid: [0.004, 0.001, -0.004], hi: [0.012, 0.008, -0.006], bloom: 0.34, vig: 0.34 },
};
const lookCopy = (o, L) => { for (const k in L) o[k] = Array.isArray(L[k]) ? L[k].slice() : L[k]; return o; };
const mixLook = (o, L, k) => { if (k <= 0) return; for (const q in L) { if (Array.isArray(L[q])) for (let i = 0; i < 3; i++) o[q][i] = lerp(o[q][i], L[q][i], k); else o[q] = lerp(o[q], L[q], k); } };
// how strong the lights themselves are: the sun and the moon, the light from the sky by day and by night
export const LIGHT = { sun: 5.1, moon: 0.85, sky: 1.0, skyN: 2.7, bounce: 0.5 };
const _bounce = new THREE.Color(0.6, 0.555, 0.5), _gray = new THREE.Color();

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
    this.objs = [];
    const add = (o) => { scene.add(o); this.objs.push(o); return o; };
    // lights
    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.sun.castShadow = true;
    const sc = this.sun.shadow;
    const perf = this.perf = !!R.q.perf;
    // Ultra (Extra): a 4096 map over a 120 m box: shadows reach about 60% further and are still sharper up close
    const extra = this.extra = !!R.q.extra;
    const photo = this.photo = !!R.q.photo; // (Ultra (Photo) is Extra with everything that would be too slow while you play)
    const ms = perf ? 1024 : photo && !R.mobile ? Math.min(6144, r.capabilities.maxTextureSize) : extra ? 4096 : 2048;
    sc.mapSize.set(ms, ms);
    const ext = perf ? 42 : extra ? 120 : 75;
    if (perf) { sc.autoUpdate = false; this.shadowTick = 0; } // shadows refresh at half rate
    sc.camera.left = -ext; sc.camera.right = ext; sc.camera.top = ext; sc.camera.bottom = -ext;
    sc.camera.near = 1; sc.camera.far = 600;
    sc.bias = -0.0004; sc.normalBias = 0.05; sc.radius = perf ? 1 : photo ? 2.6 : extra ? 2 : 1.6;
    this.shadowExt = ext;
    add(this.sun); add(this.sun.target);
    if (photo && !R.mobile) { // the second shadow map: 900 m of city around you. It gives no light of its own (see FAR_SHADE) and is only drawn again when something changed
      const f = this.far = new THREE.DirectionalLight(0x000000, 0), s = f.shadow, e = 460; f.castShadow = true; s.mapSize.set(4096, 4096); s.camera.left = s.camera.bottom = -e; s.camera.right = s.camera.top = e; s.camera.near = 1; s.camera.far = 2600; s.bias = -0.00025; s.normalBias = 0.35; s.radius = 1.2; s.autoUpdate = false; s.needsUpdate = true; this.farAt = ''; add(f); add(f.target);
    }
    this.hemi = add(new THREE.HemisphereLight(0x8899bb, 0x443322, 0.9));
    // street light pool (fixed count -> no shader recompiles). Every point light is paid for by every lit pixel,
    // so 4 (the nearest) on Ultra: the 5th and 6th nearest pools barely showed
    this.lamps = [];
    for (let i = 0; i < (this.perf ? 2 : photo && !R.mobile ? 12 : extra ? 8 : 4); i++) this.lamps.push(add(new THREE.PointLight(0xffb768, 0, 26, 2)));
    // the headlight stays in the light list at intensity 0 when it's off: switching it in and out changed the
    // light count, which recompiled every material on screen (a stutter each time you got in a car at night)
    this.head = add(new THREE.SpotLight(0xfff1d6, 0, 70, 0.5, 0.6, 1.4));
    add(this.head.target);
    // environment map from the sky + a rough city around you
    this.pmrem = new THREE.PMREMGenerator(r);
    this.envScene = new THREE.Scene();
    this.envSky = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), R.skyMat);
    this.envScene.add(this.envSky, ...envCity());
    this.envT = 999; this.env = null;
    // render targets. MSAA only on desktops at ordinary pixel densities: a 4x half-float multisample buffer has to
    // be written out and resolved every frame, which is a lot of memory traffic for a tablet GPU, and on a high-DPI
    // screen the extra pixels already smooth the edges. Everyone else gets the cheap FXAA in the composite pass.
    const w = 4, h = 4;
    this.msaa = extra || (!this.perf && !R.mobile && R.basePixelRatio() < 1.4); // Extra: MSAA everywhere
    this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: this.msaa ? 4 : 0, depthBuffer: true });
    this.rt.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    this.rt.depthTexture.minFilter = this.rt.depthTexture.magFilter = THREE.NearestFilter;
    const half = () => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false });
    this.bl = (extra ? [0, 1, 2, 3] : [0, 1, 2]).map(() => [half(), half()]);
    this.ao = [half(), half()];
    this.ssr = perf ? null : half(); this.ssr2 = perf ? null : half();
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.qScene = new THREE.Scene(); this.qScene.add(this.quad);
    this.qCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.pinv = { value: new THREE.Vector4() };
    const dep = { tDepth: { value: this.rt.depthTexture }, uPinv: this.pinv };
    // ambient occlusion: the soft dark where walls meet the street, under cars, in door frames (from the depth buffer)
    this.mAO = fsq(/* glsl */`
      varying vec2 vUv; uniform vec2 uPx; uniform vec2 uFull; uniform float uK;
      ${DEPTH_GLSL}
      // this pass runs at half size: always read the exact centre of a depth texel, or flat walls get stripes
      vec2 sn(vec2 uv) { return (floor(uv * uFull) + 0.5) / uFull; }
      void main(){
        vec2 cUv = sn(vUv); float z = vz(cUv);
        if (z < -160.0) { gl_FragColor = vec4(1.0, -z, 0.0, 1.0); return; }
        vec3 P = vpos(cUv, z);
        // the flatter neighbour on each axis gives a clean normal at edges
        vec2 ex = vec2(1.0 / uFull.x, 0.0), ey = vec2(0.0, 1.0 / uFull.y);
        float zl = vz(cUv - ex), zr = vz(cUv + ex), zd = vz(cUv - ey), zu = vz(cUv + ey);
        vec3 dx = abs(zr - z) < abs(z - zl) ? vpos(cUv + ex, zr) - P : P - vpos(cUv - ex, zl);
        vec3 dy = abs(zu - z) < abs(z - zd) ? vpos(cUv + ey, zu) - P : P - vpos(cUv - ey, zd);
        vec3 N = normalize(cross(dx, dy));
        float R = 1.5, r2 = R * R, rs = clamp(R / -z / uPinv.y * 0.5, uPx.y * 3.0, 0.22);
        float ang = ign(gl_FragCoord.xy) * 6.28318, sum = 0.0, asp = uPx.x / uPx.y;
        for (int i = 0; i < NS; i++) {
          float k = (float(i) + 0.5) / float(NS), a = ang + k * 6.28318 * 3.0;
          vec2 uv = sn(vUv + vec2(cos(a) * asp, sin(a)) * rs * k);
          vec3 v = vpos(uv, vz(uv)) - P; float vv = dot(v, v), vn = dot(v, N);
          float f = max(r2 - vv, 0.0);
          sum += f * f * f * max((vn - 0.02 - 0.0015 * -z) / (0.02 + vv), 0.0);
        }
        float ao = max(0.0, 1.0 - sum * uK / (r2 * r2 * r2) * 3.6 / float(NS));
        ao = mix(1.0, ao, smoothstep(0.02, 0.16, abs(dot(N, normalize(P))))); // edge-on walls have too few texels to trust
        gl_FragColor = vec4(mix(ao, 1.0, smoothstep(90.0, 160.0, -z)), -z, 0.0, 1.0);
      }`, Object.assign({ uPx: { value: new THREE.Vector2() }, uFull: { value: new THREE.Vector2(1, 1) }, uK: { value: 1 } }, dep), { NS: perf ? 6 : photo ? 26 : extra ? 14 : 9 });
    this.mAOBlur = fsq(/* glsl */`
      varying vec2 vUv; uniform sampler2D tIn; uniform vec2 uPx;
      void main(){
        vec2 c = texture2D(tIn, vUv).rg; float w = 1.0, s = c.r;
        for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) {
          if (x == 0 && y == 0) continue;
          vec2 q = texture2D(tIn, vUv + vec2(float(x), float(y)) * uPx * 1.6).rg;
          float k = max(0.0, 1.0 - abs(q.g - c.g) / (0.25 + c.g * 0.03)); s += q.r * k; w += k;
        }
        gl_FragColor = vec4(s / w, c.g, 0.0, 1.0);
      }`, { tIn: { value: null }, uPx: { value: new THREE.Vector2() } });
    // screen-space reflections: the bay, wet streets, puddles and polished floors mirror whatever is on screen.
    // The scene's alpha channel says how reflective a pixel is, so everything else costs one texture read.
    this.mSSR = perf ? null : fsq(/* glsl */`
      varying vec2 vUv; uniform sampler2D tScene; uniform mat4 uProj; uniform mat4 uView; uniform mat4 uInvView; uniform float uTime; uniform float uRain; uniform float uIndoor;
      ${DEPTH_GLSL}
      float hh(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float nn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hh(i), hh(i + vec2(1, 0)), f.x), mix(hh(i + vec2(0, 1)), hh(i + vec2(1, 1)), f.x), f.y); }
      void main(){
        gl_FragColor = vec4(0.0, 0.0, 0.0, -1.0); // (-1: no mirror here, the smoothing below leaves it out)
        float refl = (1.0 - texture2D(tScene, vUv).a) / 0.9;
        if (refl < 0.03) return;
        gl_FragColor = vec4(0.0);
        float z = vz(vUv); vec3 P = vpos(vUv, z), W = (uInvView * vec4(P, 1.0)).xyz;
        vec2 g;
        if (W.y < -0.5) { // the sea: swell + chop
          vec2 q = W.xz * 1.4 + vec2(uTime * 0.7, uTime * 0.4); float a0 = nn(q);
          g = vec2(nn(q + vec2(0.35, 0.0)) - a0, nn(q + vec2(0.0, 0.35)) - a0) * 0.22 + vec2(cos(dot(W.xz, vec2(0.96, 0.29)) * 0.47 + uTime * 1.6), cos(dot(W.xz, vec2(-0.37, 0.93)) * 0.61 + uTime * 1.9)) * 0.012;
          g *= mix(1.0, 0.35, smoothstep(40.0, 260.0, -z));
        } else { vec2 q = W.xz * 7.0; float a0 = nn(q); g = vec2(nn(q + vec2(0.4, 0.0)) - a0, nn(q + vec2(0.0, 0.4)) - a0) * mix(0.03, 0.005, uIndoor); } // (polished floors are flat: bumps drew the lamps as lines on a map)
        vec3 N = normalize((uView * vec4(normalize(vec3(-g.x, 1.0, -g.y)), 0.0)).xyz);
        vec3 R = reflect(normalize(P), N);
        float t = 0.25 + 0.012 * -z, j = ign(gl_FragCoord.xy + fract(uTime) * 57.0), pt = t, hit = 0.0; t *= 0.8 + 0.5 * j;
        vec2 uv = vUv;
        for (int i = 0; i < STEPS; i++) {
          vec3 Q = P + R * t;
          if (Q.z > -uPinv.z) break;
          vec4 c = uProj * vec4(Q, 1.0); uv = c.xy / c.w * 0.5 + 0.5;
          if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) break;
          float df = vz(uv) - Q.z;
          if (df > 0.02 && df < 1.2 + t * 0.3) { hit = 1.0; break; }
          pt = t; t *= GROW;
        }
        if (hit < 0.5) return;
        float lo = pt, hi = t;
        for (int i = 0; i < 5; i++) {
          float m = (lo + hi) * 0.5; vec3 Q = P + R * m; vec4 c = uProj * vec4(Q, 1.0); uv = c.xy / c.w * 0.5 + 0.5;
          if (vz(uv) - Q.z > 0.0) hi = m; else lo = m;
        }
        // further things smear downwards on a rough mirror
        float sp = 0.0016 + 0.0009 * min(hi, 14.0);
        float top = W.y < -0.5 ? 2.5 : 4.0;
        vec3 col = min(texture2D(tScene, uv).rgb, top) * 0.4 + min(texture2D(tScene, uv + vec2(0.0, sp)).rgb, top) * 0.3 + min(texture2D(tScene, uv - vec2(0.0, sp)).rgb, top) * 0.3;
        vec2 e = smoothstep(vec2(0.0), vec2(0.09, 0.12), uv) * smoothstep(vec2(0.0), vec2(0.09, 0.05), 1.0 - uv);
        float k = e.x * e.y;
        if (W.y < -0.5) { k *= 0.6; col *= vec3(0.78, 0.87, 0.97); } // open water is a rough mirror: its own blue stays in it
        gl_FragColor = vec4(col * k, k);
      }`, Object.assign({ tScene: { value: this.rt.texture }, uProj: { value: new THREE.Matrix4() }, uView: { value: new THREE.Matrix4() }, uInvView: { value: new THREE.Matrix4() }, uTime: U.uTime, uRain: U.uRain, uIndoor: U.uIndoor }, dep), { STEPS: photo ? 78 : extra ? 34 : 24, GROW: photo ? '1.1' : extra ? '1.2' : '1.3' });
    // the rays hit or miss pixel by pixel, which left dotted edges and thin jagged lines. Two soft passes (across, then
    // down) melt them together: a little on a polished floor, more on the bay, where waves smear a mirror image downwards
    this.mSSRB = perf ? null : fsq(/* glsl */`
      varying vec2 vUv; uniform sampler2D tIn; uniform vec2 uPx; uniform float uDown; uniform mat4 uInvView;
      ${DEPTH_GLSL}
      void main(){
        vec2 one = uDown > 0.5 ? vec2(0.0, uPx.y) : vec2(uPx.x, 0.0); vec4 c0 = texture2D(tIn, vUv);
        gl_FragColor = vec4(0.0, 0.0, 0.0, uDown - 1.0);
        if (c0.a < 0.0 && texture2D(tIn, vUv + one).a < 0.0 && texture2D(tIn, vUv - one).a < 0.0) return;
        float z = vz(vUv), y = (uInvView * vec4(vpos(vUv, z), 1.0)).y, far = smoothstep(8.0, 140.0, -z);
        float rad = y < -0.5 ? (uDown > 0.5 ? mix(0.017, 0.004, far) : mix(0.006, 0.0018, far)) : (uDown > 0.5 ? 0.0036 : 0.0022); // in screen heights
        vec2 d = one * max(rad / uPx.y, 1.5) / float(TAPS); vec4 s = vec4(0.0); float w = 0.0;
        for (int i = -TAPS; i <= TAPS; i++) {
          float f = float(i) / float(TAPS); vec4 c = texture2D(tIn, vUv + d * float(i)); if (c.a < 0.0) continue;
          float g = exp(-2.2 * f * f) / (1.0 + max(c.r, max(c.g, c.b))); s += c * g; w += g; // (a single hot pixel counts for less)
        }
        if (w > 0.0) gl_FragColor = s / w;
      }`, Object.assign({ tIn: { value: null }, uPx: { value: new THREE.Vector2() }, uDown: { value: 0 }, uInvView: { value: new THREE.Matrix4() } }, dep), { TAPS: photo ? 10 : extra ? 6 : 4 });
    this.mBright = fsq(`uniform sampler2D tIn; uniform float uThresh; uniform vec2 uPx; varying vec2 vUv;
      void main(){ vec3 c = vec3(0.0); // 4 taps + a soft knee: single bright pixels don't sparkle
        for (int i = 0; i < 4; i++) { vec2 o = vec2(i == 0 || i == 2 ? -1.0 : 1.0, i < 2 ? -1.0 : 1.0); vec3 t = min(texture2D(tIn, vUv + o * uPx).rgb, 24.0); c += t / (1.0 + 0.12 * max(t.r, max(t.g, t.b))); }
        c *= 0.25; float l = max(c.r, max(c.g, c.b)), k = clamp((l - uThresh * 0.55) / (uThresh * 0.9), 0.0, 1.0); gl_FragColor = vec4(c * k * k, 1.0); }`, { tIn: { value: null }, uThresh: { value: 1.0 }, uPx: { value: new THREE.Vector2() } });
    this.mBlur = fsq(`uniform sampler2D tIn; uniform vec2 uDir; varying vec2 vUv;
      void main(){ vec3 c = texture2D(tIn, vUv).rgb * 0.227;
        c += (texture2D(tIn, vUv + uDir * 1.385).rgb + texture2D(tIn, vUv - uDir * 1.385).rgb) * 0.316;
        c += (texture2D(tIn, vUv + uDir * 3.231).rgb + texture2D(tIn, vUv - uDir * 3.231).rgb) * 0.07;
        gl_FragColor = vec4(c, 1.0); }`, { tIn: { value: null }, uDir: { value: new THREE.Vector2() } });
    // light shafts: a radial blur of the blurred bright pass toward the sun's spot on screen, so the sun breaking
    // between towers (or through palms) throws rays. Done at quarter resolution, then added on top.
    this.mRays = fsq(`uniform sampler2D tIn; uniform vec2 uSun; uniform float uAspect; varying vec2 vUv;
      void main(){ vec2 d = (uSun - vUv) / float(NR); vec2 p = vUv; float w = 1.0; vec3 acc = vec3(0.0);
        for (int i = 0; i < NR; i++) { p += d; acc += texture2D(tIn, clamp(p, 0.001, 0.999)).rgb * w; w *= DEC; }
        float fall = 1.0 - smoothstep(0.0, 1.1, length((vUv - uSun) * vec2(uAspect, 1.0)));
        gl_FragColor = vec4(min(acc / float(NR), vec3(4.0)) * fall * fall, 1.0); }`, { tIn: { value: null }, uSun: { value: new THREE.Vector2(0.5, 0.5) }, uAspect: { value: 1 } }, { NR: extra ? 32 : 16, DEC: extra ? '0.955' : '0.91' });
    this.rays = perf ? null : half();
    this.mComp = fsq(/* glsl */`
      uniform sampler2D tScene; uniform sampler2D tB0; uniform sampler2D tB1; uniform sampler2D tB2; uniform sampler2D tB3; uniform sampler2D tRays; uniform sampler2D tAO; uniform sampler2D tSSR;
      uniform float uB3; uniform float uRays; uniform float uFxaa; uniform float uBloom; uniform vec3 uExposure; uniform float uSat; uniform float uVib; uniform float uCon; uniform float uBp; uniform vec3 uLo; uniform vec3 uMid; uniform vec3 uHi;
      uniform float uGray; uniform float uTime; uniform float uVig; uniform float uAO; uniform vec2 uRes;
      varying vec2 vUv;
      const vec3 LU = vec3(0.2126, 0.7152, 0.0722);
      // AgX-style tone curve: neon stays pink on its way to white instead of clipping to flat magenta
      vec3 agx(vec3 v) {
        const mat3 A = mat3(0.842479062253094, 0.0423282422610123, 0.0423756549057051, 0.0784335999999992, 0.878468636469772, 0.0784336, 0.0792237451477643, 0.0791661274605434, 0.879142973793104);
        const mat3 B = mat3(1.19687900512017, -0.0528968517574562, -0.0529716355144438, -0.0980208811401368, 1.15190312990417, -0.0980434501171241, -0.0990297440797205, -0.0989611768448433, 1.15107367264116);
        v = clamp((log2(max(A * v, 1e-10)) + 12.47393) / 16.5, 0.0, 1.0);
        vec3 x2 = v * v, x4 = x2 * x2;
        v = 15.5 * x4 * x2 - 40.14 * x4 * v + 31.96 * x4 - 6.868 * x2 * v + 0.4298 * x2 + 0.1191 * v - 0.00232;
        v = pow(max(v, 0.0), vec3(1.28)); float l = dot(v, LU); v = l + 1.32 * (v - l); // "punchy"
        return clamp(B * v, 0.0, 1.0);
      }
      vec3 sc(vec2 uv) { return texture2D(tScene, uv).rgb; }
      float lm(vec3 c) { float l = dot(c, LU); return l / (1.0 + l); }
      void main() {
        vec2 px = 1.0 / uRes;
        vec4 c0 = texture2D(tScene, vUv); vec3 c = c0.rgb;
        vec3 n = sc(vUv + vec2(0.0, px.y)), s2 = sc(vUv - vec2(0.0, px.y)), e = sc(vUv + vec2(px.x, 0.0)), w = sc(vUv - vec2(px.x, 0.0));
        float lc = lm(c), ln = lm(n), ls = lm(s2), le = lm(e), lw = lm(w);
        float mn = min(lc, min(min(ln, ls), min(le, lw))), mx = max(lc, max(max(ln, ls), max(le, lw)));
        if (uFxaa > 0.5 && mx - mn > max(0.02, mx * 0.12)) {
          // edge: blend along it (FXAA)
          float nw = lm(sc(vUv + vec2(-px.x, px.y))), ne = lm(sc(vUv + px)), sw = lm(sc(vUv - px)), se = lm(sc(vUv + vec2(px.x, -px.y)));
          vec2 dir = vec2(-((nw + ne) - (sw + se)), (nw + sw) - (ne + se));
          float red = max((nw + ne + sw + se) * 0.03, 0.008), rc = 1.0 / (min(abs(dir.x), abs(dir.y)) + red);
          dir = clamp(dir * rc, -6.0, 6.0) * px;
          vec3 a = 0.5 * (sc(vUv + dir * (1.0 / 3.0 - 0.5)) + sc(vUv + dir * (2.0 / 3.0 - 0.5)));
          vec3 b = a * 0.5 + 0.25 * (sc(vUv - dir * 0.5) + sc(vUv + dir * 0.5));
          float lb = lm(b); c = (lb < mn || lb > mx) ? a : b;
        } else {
          vec3 av = (n + s2 + e + w) * 0.25; // a touch of sharpening everywhere else
          c = max(c + (c - av) * 0.22 * (1.0 - smoothstep(0.1, 0.4, mx - mn)), 0.0);
        }
        #ifdef SSR
          float rk = (1.0 - c0.a) / 0.9;
          if (rk > 0.02) { vec4 rf = texture2D(tSSR, vUv); c = c * (1.0 - rf.a * rk) + rf.rgb * rk; }
        #endif
        float ao = texture2D(tAO, vUv).r;
        float bright = smoothstep(0.7, 2.6, max(c.r, max(c.g, c.b)));
        c *= mix(1.0, mix(ao, 1.0, bright), uAO) + (1.0 - ao) * vec3(0.05, 0.025, 0.06) * uAO; // the dark keeps a little colour
        vec3 bloom = texture2D(tB0, vUv).rgb * 0.42 + texture2D(tB1, vUv).rgb * 0.7 + texture2D(tB2, vUv).rgb * 0.95;
        if (uB3 > 0.0) bloom += texture2D(tB3, vUv).rgb * uB3;
        c += bloom * uBloom;
        if (uRays > 0.0) c += texture2D(tRays, vUv).rgb * uRays;
        c = agx(c * uExposure);
        float gn = max(c.g - max(c.r, c.b), 0.0); c += vec3(0.1, -0.2, 0.02) * gn; // grass and palms: a shade less neon
        c = max(c - uBp, 0.0) / (1.0 - uBp);               // black is black, not grey
        c = mix(c, c * c * (3.0 - 2.0 * c), uCon);          // the film curve: soft at both ends, steep in the middle
        float l = dot(c, LU), ch = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
        c = max(mix(vec3(l), c, uSat + uVib * (1.0 - smoothstep(0.05, 0.6, ch))), 0.0);
        c += uLo * (1.0 - l) * (1.0 - l) * smoothstep(0.0, 0.16, l) + uMid * 4.0 * l * (1.0 - l) + uHi * l;
        c = mix(c, vec3(l) * vec3(1.0, 0.97, 0.92), uGray);
        vec2 q = vUv - 0.5;
        c *= 1.0 - dot(q, q) * uVig;
        c += (fract(sin(dot(vUv * uRes + uTime, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.012;
        gl_FragColor = vec4(c, 1.0);
      }`, { tScene: { value: null }, tB0: { value: null }, tB1: { value: null }, tB2: { value: null }, tB3: { value: null }, tRays: { value: null }, tAO: { value: null }, tSSR: { value: null },
      uBloom: { value: 0.5 }, uExposure: { value: new THREE.Vector3(1, 1, 1) }, uSat: { value: 1 }, uVib: { value: 0 }, uCon: { value: 0.4 }, uBp: { value: 0.03 }, uLo: { value: new THREE.Vector3() }, uMid: { value: new THREE.Vector3() }, uHi: { value: new THREE.Vector3() }, uGray: { value: 0 }, uTime: { value: 0 }, uVig: { value: 0.42 },
      uAO: { value: 1 }, uRes: { value: new THREE.Vector2(1, 1) }, uFxaa: { value: 0 }, uB3: { value: 0 }, uRays: { value: 0 } }, perf ? {} : { SSR: 1 });
    this.mComp.uniforms.uFxaa.value = this.msaa ? 0 : 1;
    if (extra) this.mComp.uniforms.uB3.value = 0.8; // a wide fourth glow: neon and headlights carry further
    this.sunScr = new THREE.Vector3(); this.camDir = new THREE.Vector3();
    this.look = lookCopy({}, LOOKS.day); G.looks = { LOOKS, LIGHT };
    this.gray = 0; this.kick = 0;
    this.size = new THREE.Vector2();
    if (this.msaa) r.properties.get(this.rt).__ignoreDepthValues = false; // resolve the depth too: AO + reflections read it
  }

  // swap in another Ultra level without a restart (render.js setQuality)
  dispose() {
    for (const o of this.objs) { this.R.scene.remove(o); if (o.shadow && o.shadow.map) o.shadow.map.dispose(); if (o.dispose) o.dispose(); }
    this.rt.depthTexture.dispose(); this.rt.dispose();
    for (const p of this.bl) for (const t of p) t.dispose();
    for (const t of [...this.ao, this.ssr, this.ssr2, this.rays]) if (t) t.dispose();
    for (const m of [this.mAO, this.mAOBlur, this.mSSR, this.mSSRB, this.mBright, this.mBlur, this.mRays, this.mComp]) if (m) m.dispose();
    if (this.env) this.env.dispose();
    this.pmrem.dispose(); this.R.scene.environment = null;
  }

  resize() {
    const r = this.R.r;
    r.getDrawingBufferSize(this.size);
    const w = Math.max(4, this.size.x), h = Math.max(4, this.size.y);
    this.rt.setSize(w, h);
    let bw = w >> (this.perf ? 2 : 1), bh = h >> (this.perf ? 2 : 1);
    for (const [a, b] of this.bl) { a.setSize(Math.max(2, bw), Math.max(2, bh)); b.setSize(Math.max(2, bw), Math.max(2, bh)); bw >>= 1; bh >>= 1; }
    const hw = Math.max(2, this.photo ? w : w >> 1), hh = Math.max(2, this.photo ? h : h >> 1);
    for (const t of this.ao) t.setSize(hw, hh);
    if (this.ssr) { this.ssr.setSize(hw, hh); this.ssr2.setSize(hw, hh); this.mSSRB.uniforms.uPx.value.set(1 / hw, 1 / hh); }
    if (this.rays) this.rays.setSize(Math.max(2, w >> 2), Math.max(2, h >> 2));
    this.mAO.uniforms.uPx.value.set(1 / hw, 1 / hh); this.mAO.uniforms.uFull.value.set(w, h); this.mAOBlur.uniforms.uPx.value.set(1 / hw, 1 / hh);
    this.mBright.uniforms.uPx.value.set(0.75 / w, 0.75 / h);
    this.mComp.uniforms.uRes.value.set(w, h);
  }

  // shadows around another place than you, over a bigger (or smaller) square: the golf course from above, the photo studio
  view(x, z, ext) {
    const was = this.shadowExt, base = this.baseExt || (this.baseExt = was); if (x === null) { this.focus = null; ext = base; } else this.focus = { x, z };
    if (Math.abs(ext - was) < was * 0.12 && x !== null) return; if (ext === was) return; const s = this.sun.shadow, c = s.camera; this.shadowExt = ext; c.left = c.bottom = -ext; c.right = c.top = ext; c.updateProjectionMatrix(); s.normalBias = 0.05 * Math.max(1, ext / base);
  }

  // per frame: sun, sky light, lamps, environment, the look
  update(dt) {
    const R = this.R, cam = R.camera;
    const sd = U.uSunDir.value;
    const night = U.uNight.value, cloud = U.uCloud.value, flash = U.uFlash.value;
    const focus = this.focus || (G.player ? G.player.char : cam.position);
    // shadow box follows the player, snapped to texels so shadows don't shimmer
    const texel = (this.shadowExt * 2) / this.sun.shadow.mapSize.x;
    const fx = Math.round(focus.x / texel) * texel, fz = Math.round(focus.z / texel) * texel;
    this.sun.target.position.set(fx, 0, fz);
    this.sun.position.set(fx + sd.x * 250, sd.y * 250, fz + sd.z * 250);
    if (this.far) {
      cam.getWorldDirection(this.camDir); const F = this.far, k = 40, ax = Math.round((cam.position.x + this.camDir.x * 300) / k) * k, az = Math.round((cam.position.z + this.camDir.z * 300) / k) * k, now = ax + ',' + az + ',' + sd.x.toFixed(4) + ',' + sd.y.toFixed(4);
      F.target.position.set(ax, 0, az); F.position.set(ax + sd.x * 1200, sd.y * 1200, az + sd.z * 1200); this.farT = (this.farT || 0) + 1; if (now !== this.farAt || this.farT % 45 === 0) { this.farAt = now; F.shadow.needsUpdate = true; }
    }
    this.sun.color.copy(U.uSunL.value);
    // clouds take the hard light away and spread it over the sky
    this.sun.intensity = lerp(LIGHT.sun, LIGHT.moon, night) * (1 - cloud * 0.88);
    this.hemi.color.copy(U.uSkyZ.value).lerp(U.uSkyH.value, 0.3); { const c = this.hemi.color, g = (c.r + c.g + c.b) / 3; c.lerp(_gray.setRGB(g, g, g), 0.3); }
    // the sun bounces off pale sand and concrete: shade in Miami is warm and bright, not blue
    const bnc = (1 - night) * (1 - cloud * 0.6); this.hemi.color.lerp(_bounce, LIGHT.bounce * bnc); this.hemi.groundColor.setRGB(0.16 + 0.34 * bnc, 0.14 + 0.27 * bnc, 0.13 + 0.17 * bnc);
    this.hemi.intensity = lerp(LIGHT.sky + cloud * 0.14, LIGHT.skyN, night) + flash * 3.5;
    // indoors: warm, even light from the ceiling no matter the time of day
    const ind = U.uIndoor.value;
    if (ind > 0.001) {
      const mz = R.indoorZone && R.indoorZone.mood; // a room can bring its own light: { sky, amb, lamp, pow }
      if (mz && mz.sky !== undefined) { _mood.set(mz.sky); _moodG.copy(_mood).multiply(_warmG).multiplyScalar(1.25); this.hemi.color.lerp(_mood, ind); this.hemi.groundColor.lerp(_moodG, ind); }
      else { this.hemi.color.lerp(_warm, ind); this.hemi.groundColor.lerp(_warmG, ind); }
      this.hemi.intensity = lerp(this.hemi.intensity, mz && mz.amb ? mz.amb : 1.25, ind);
      this.sun.intensity *= 1 - ind * 0.45;
    }
    // fog (three's own uniforms still carry the distances; the colour comes from the sky in the shader)
    R.scene.fog.color.copy(U.uFogColor.value).convertSRGBToLinear();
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
    const mood = inside && inside.mood, lampC = mood && mood.lamp !== undefined ? mood.lamp : inside ? 0xffdfb8 : 0xffb768;
    if (this.lampC !== lampC) { this.lampC = lampC; for (const l of this.lamps) l.color.set(lampC); }
    for (const l of this.lamps) { l.intensity = lampsOn && l.userData.on ? (inside ? (this.photo ? 34 * Math.min(1, 0.45 + 2.6 / Math.max(1, this.lamps.reduce((n, q) => n + (q.userData.on ? 1 : 0), 0))) : 34) * (mood && mood.pow || 1) : 66 * clamp((night - 0.25) * 2, 0, 1)) : 0; l.distance = inside ? 20 : 27; }
    // headlights of the player's car
    const v = G.player && G.player.vehicle;
    if (v && (night > 0.3 || cloud > 0.75) && v.kind !== 'heli') {
      const fx2 = Math.sin(v.yaw), fz2 = Math.cos(v.yaw);
      this.head.position.set(v.x + fx2 * v.def.len * 0.5, v.y + 0.8, v.z + fz2 * v.def.len * 0.5);
      this.head.target.position.set(v.x + fx2 * 30, v.y - 1, v.z + fz2 * 30);
      this.head.intensity = 190 * Math.max(night, 0.4);
    } else this.head.intensity = 0;
    // environment map from the sky. One game hour is 40 s, so every 20 s is plenty (each refresh is ~20 render
    // passes plus a new render target: it was a small hitch every 6 s)
    // ...but straight away when the sky jumped (sleeping until 08:00, a cutscene changing the time, a storm rolling in)
    this.envT += dt;
    const hr = R.hour;
    let jumped = false;
    if (this.envHour !== undefined) {
      const d = (((hr - this.envHour) % 24) + 24) % 24;
      jumped = Math.min(d, 24 - d) > 0.75 || Math.abs(night - this.envNight) > 0.12 || Math.abs(cloud - this.envCloud) > 0.2;
    }
    if (this.envT > (this.perf ? 30 : 20) || jumped) {
      this.envT = 0; this.envHour = hr; this.envNight = night; this.envCloud = cloud;
      const old = this.env;
      const fl = U.uFlash.value; U.uFlash.value = 0;
      this.env = this.pmrem.fromScene(this.envScene, 0, 0.1, 100);
      U.uFlash.value = fl;
      R.scene.environment = this.env.texture;
      if (old) old.dispose();
    }
    const u = this.mComp.uniforms;
    if (this.rays) {
      // where the sun is on screen, and how strongly it shafts: daytime, outdoors, roughly in front of the camera
      cam.getWorldDirection(this.camDir);
      const facing = this.camDir.dot(U.uSunV.value);
      this.sunScr.copy(U.uSunV.value).multiplyScalar(1000).add(cam.position).project(cam);
      const k = facing > 0.1 ? clamp((facing - 0.1) * 2.5, 0, 1) * (1 - night) * (1 - ind) * (1 - cloud) * clamp(U.uSunV.value.y * 9 + 0.2, 0, 1) : 0;
      u.uRays.value = k * 0.5;
      this.mRays.uniforms.uSun.value.set(this.sunScr.x * 0.5 + 0.5, this.sunScr.y * 0.5 + 0.5);
      this.mRays.uniforms.uAspect.value = cam.aspect;
    }
    // the look: a hot clear day, gold before sunset, orange against blue at dusk, a dark blue night with warm lights, slate
    // and silver in the rain, rooms with clean whites. A room can bring changes of its own (zone.look)
    const L = lookCopy(this.look, LOOKS.day), sy = U.uSunV.value.y, dark = smoothK(night, 0.35, 0.95), grey = smoothK(cloud, 0.55, 0.95);
    mixLook(L, LOOKS.gold, (1 - smoothK(sy, 0.16, 0.52)) * (1 - cloud * 0.7));
    mixLook(L, LOOKS.dusk, (1 - smoothK(sy, -0.02, 0.14)) * (1 - cloud * 0.6));
    mixLook(L, LOOKS.night, dark);
    mixLook(L, LOOKS.storm, grey * (1 - dark)); mixLook(L, LOOKS.wetnight, grey * dark);
    mixLook(L, LOOKS.room, ind); if (ind > 0.01 && R.indoorZone && R.indoorZone.look) mixLook(L, R.indoorZone.look, ind);
    u.uTime.value = (u.uTime.value + 1.3) % 100;
    u.uExposure.value.set(...L.wb).multiplyScalar(L.exp * 1.45); u.uSat.value = L.sat; u.uVib.value = L.vib; u.uCon.value = L.con; u.uBp.value = L.bp;
    u.uLo.value.set(...L.lo); u.uMid.value.set(...L.mid); u.uHi.value.set(...L.hi);
    u.uBloom.value = R.q.glow === false ? 0 : L.bloom; u.uVig.value = L.vig;
    this.gray = smooth(this.gray, G.player && G.player.state === 'wasted' ? 0.85 : 0, 2, dt);
    u.uGray.value = this.gray;
    if (this.trim) { this.sun.intensity *= this.trim.sun; this.hemi.intensity *= this.trim.amb; u.uBloom.value *= this.trim.bloom; } // (the photo studio's own sliders)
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
    const veh = new THREE.InstancedMesh(geo, MAT.veh, 1); veh.setColorAt(0, new THREE.Color(1, 1, 1));
    const dent = new THREE.Mesh(geo, ultraLite({ paint: new THREE.Color(), physical: true })), gl = new THREE.InstancedMesh(geo, MAT.glass, 1);
    for (const m of [inst, veh, dent, gl]) { m.castShadow = m !== gl; m.receiveShadow = true; m.frustumCulled = false; scene.add(m); }
    for (const on of [true, false]) { for (const l of this.lamps) l.visible = on; r.compile(scene, cam); }
    for (const m of [inst, veh, dent, gl]) scene.remove(m);
    dent.material.dispose(); inst.dispose(); veh.dispose(); gl.dispose(); geo.dispose();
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
    const pe = cam.projectionMatrix.elements;
    this.pinv.value.set(1 / pe[0], 1 / pe[5], cam.near, cam.far);
    // ambient occlusion
    this.pass(this.mAO, this.ao[0]);
    this.mAOBlur.uniforms.tIn.value = this.ao[0].texture; this.pass(this.mAOBlur, this.ao[1]);
    const u = this.mComp.uniforms;
    u.tAO.value = this.ao[1].texture;
    // reflections
    if (this.ssr && this.R.q.mirror === false) { if (!this.blank) { this.blank = new THREE.DataTexture(new Uint8Array(4), 1, 1); this.blank.needsUpdate = true; } u.tSSR.value = this.blank; }
    else if (this.ssr) {
      const su = this.mSSR.uniforms;
      su.uProj.value.copy(cam.projectionMatrix); su.uView.value.copy(cam.matrixWorldInverse); su.uInvView.value.copy(cam.matrixWorld);
      this.pass(this.mSSR, this.ssr); u.tSSR.value = this.ssr.texture;
      const sb = this.mSSRB.uniforms; sb.uInvView.value.copy(cam.matrixWorld);
      sb.tIn.value = this.ssr.texture; sb.uDown.value = 0; this.pass(this.mSSRB, this.ssr2); sb.tIn.value = this.ssr2.texture; sb.uDown.value = 1; this.pass(this.mSSRB, this.ssr);
    }
    // bloom: bright pass -> 3 blurred mips
    this.mBright.uniforms.tIn.value = this.rt.texture;
    this.mBright.uniforms.uThresh.value = 1.25;
    this.pass(this.mBright, this.bl[0][0]);
    const levels = this.perf ? 2 : this.extra ? 4 : 3;
    for (let i = 0; i < levels; i++) {
      const [a, b] = this.bl[i];
      if (i > 0) { this.mBlur.uniforms.tIn.value = this.bl[i - 1][0].texture; this.mBlur.uniforms.uDir.value.set(0, 0); this.pass(this.mBlur, a); }
      this.mBlur.uniforms.tIn.value = a.texture; this.mBlur.uniforms.uDir.value.set(1 / a.width, 0); this.pass(this.mBlur, b);
      this.mBlur.uniforms.tIn.value = b.texture; this.mBlur.uniforms.uDir.value.set(0, 1 / a.height); this.pass(this.mBlur, a);
    }
    u.tScene.value = this.rt.texture; u.tB0.value = this.bl[0][0].texture; u.tB1.value = this.bl[1][0].texture; u.tB2.value = this.bl[Math.min(2, levels - 1)][0].texture;
    if (this.extra) u.tB3.value = this.bl[3][0].texture;
    if (this.rays) {
      if (u.uRays.value > 0.001) { this.mRays.uniforms.tIn.value = this.bl[1][0].texture; this.pass(this.mRays, this.rays); }
      u.tRays.value = this.rays.texture;
    }
    this.pass(this.mComp, this.out || null);
  }
}
const smoothK = (v, a, b) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
