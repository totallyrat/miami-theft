// What you see through an open garage door. One flat panel, but every pixel looks along your line of sight into a room
// that isn't there, so it has real depth from any angle and costs next to nothing.
//   garageView: from the street into the garage      streetView: from inside the garage out onto the street
// Local space: the panel stands on y = 0, centred on x = 0, and faces +z. Call aim(mesh) once it stands where it belongs.
import * as THREE from './three.js';
import { G } from './game.js';
import { U } from './render.js';

const VERT = `uniform mat4 uInv; varying vec3 vP; varying vec3 vC;
  void main(){ vP = position; vC = (uInv * vec4(cameraPosition, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const HEAD = `precision highp float; uniform vec3 uAcc; uniform vec2 uSize; uniform float uLin; uniform float uNight; uniform vec3 uSunCol; uniform vec3 uAmb; uniform vec3 uFogColor; varying vec3 vP; varying vec3 vC;
  float h1(float n){ return fract(sin(n * 91.7) * 43758.5); }
  float bar(float x, float a, float b){ return step(a, x) * step(x, b); }
  void put(vec3 c){ gl_FragColor = vec4(mix(c, pow(c, vec3(2.2)) * 1.5, uLin), 1.0); }`;
const GARAGE = HEAD + `
  void main(){
    vec3 p = vP, d = normalize(vP - vC); vec3 s = vec3(d.x < 0.0 ? -1.0 : 1.0, d.y < 0.0 ? -1.0 : 1.0, -1.0); d = s * max(abs(d), vec3(1e-4));
    float X = uSize.x * 0.5, H = uSize.y, Z = 14.0;
    float tx = (s.x * X - p.x) / d.x, ty = ((d.y > 0.0 ? H : 0.0) - p.y) / d.y, tz = (-Z - p.z) / d.z, t = min(tx, min(ty, tz));
    vec3 q = p + d * t, c; float glow = 0.0, lamp = 0.72 + 0.28 * (0.5 + 0.5 * cos((q.z + 2.5) * 1.5708));
    if (t == ty && d.y < 0.0) {
      c = vec3(0.34, 0.36, 0.40) * (0.94 + 0.06 * step(0.5, fract((floor(q.x / 2.0) + floor(q.z / 2.0)) * 0.5)));
      c = mix(c, vec3(0.20, 0.21, 0.25), step(abs(q.x), 2.5)); float e = bar(abs(q.x), 2.44, 2.56); c = mix(c, uAcc, e); glow += e * 0.4;
      float v = fract((q.z + abs(q.x) * 0.9) / 3.4); c = mix(c, uAcc * 0.8, bar(v, 0.0, 0.12) * step(abs(q.x), 0.95));
    } else if (t == ty) {
      c = vec3(0.19, 0.20, 0.23); float l = step(abs(abs(q.x) - 1.9), 0.13) * bar(fract((q.z + 2.5) / 4.0 + 0.5), 0.2, 0.8); c = mix(c, vec3(1.0, 0.98, 0.93), l); glow += l * 1.2;
      c = mix(c, vec3(0.30, 0.31, 0.34), bar(abs(q.x), 3.0, 3.35)); lamp = 0.8;
    } else {
      float u = t == tx ? q.z : q.x; c = q.y < 1.1 ? vec3(0.16, 0.17, 0.21) : vec3(0.80, 0.81, 0.83) * (1.0 - 0.25 * bar(fract(u / 1.25), 0.0, 0.03));
      float e = bar(q.y, 1.1, 1.17); c = mix(c, uAcc, e); glow += e;
      if (t == tz) { // the way round to the bays: a dark opening with a striped beam over it and a lit arrow
        float o = step(abs(q.x), 2.7) * step(q.y, 2.7); c = mix(c, vec3(0.11, 0.12, 0.15) + 0.10 * smoothstep(2.7, 0.0, q.y), o); glow *= 1.0 - o; float b = step(abs(q.x), 2.9) * bar(q.y, 2.7, 2.98);
        c = mix(c, mix(vec3(0.08), vec3(0.95, 0.75, 0.18), step(0.5, fract((q.x + q.y) * 1.6))), b); float a = step(abs(q.y - 1.5), 0.42 - abs(q.x) * 0.55) * step(0.0, q.x) + step(abs(q.y - 1.5), 0.12) * bar(q.x, -0.8, 0.0); a = clamp(a, 0.0, 1.0) * o; c = mix(c, uAcc, a); glow += a; lamp = 0.85; }
    }
    vec3 day = uAmb * 0.55 + uSunCol * 0.45; float near = exp(q.z * 0.42);
    put(c * (vec3(1.0, 0.98, 0.95) * lamp * 0.92 + day * near * 0.5) * (1.0 - glow * 0.4) + c * glow);
  }`;
const STREET = HEAD + `
  void main(){
    vec3 p = vP, d = normalize(vP - vC); d.z = min(d.z, -1e-3);
    float day = 1.0 - uNight, F = 23.0; vec3 lit = uAmb * 0.75 + uSunCol * 0.55, c;
    float t = (-F - p.z) / d.z; vec3 q = p + d * t; float n = floor(q.x / 9.0), r = h1(n + 3.0), top = 8.0 + floor(r * 4.0) * 3.2;
    if (d.y < 0.0 && -p.y / d.y < t) {
      q = p + d * (-p.y / d.y); float z = -q.z;
      if (z < 4.0 || z > 15.0) { c = vec3(0.70, 0.67, 0.62) * (1.0 - 0.14 * max(bar(fract(q.x / 1.6), 0.0, 0.025), bar(fract(z / 1.6), 0.0, 0.03))); if (z < 4.0 && z > 3.75 || z > 15.0 && z < 15.25) c = vec3(0.58, 0.56, 0.53); }
      else { c = vec3(0.24, 0.25, 0.27); c = mix(c, vec3(0.95, 0.78, 0.25), bar(abs(z - 9.5), 0.10, 0.22)); c = mix(c, vec3(0.9), bar(fract(q.x / 5.5), 0.0, 0.02) * (bar(z, 4.0, 6.0) + bar(z, 13.0, 15.0))); }
      c *= lit;
      c += vec3(1.0, 0.8, 0.5) * uNight * 0.25 * exp(-0.12 * dot(q.xz - vec2(2.0, -5.0), q.xz - vec2(2.0, -5.0)));
    } else if (q.y < top) {
      vec3 w = r < 0.25 ? vec3(0.97, 0.80, 0.72) : r < 0.5 ? vec3(0.78, 0.90, 0.88) : r < 0.75 ? vec3(0.96, 0.93, 0.84) : vec3(0.98, 0.86, 0.62); float x = fract(q.x / 9.0) * 9.0; c = w * lit;
      if (q.y < 3.2) { float g = bar(x, 0.6, 8.4) * step(0.5, q.y); vec3 in0 = mix(vec3(0.20, 0.27, 0.33) * (0.5 + day), vec3(1.0, 0.82, 0.55), uNight * 0.85); c = mix(c, in0 * (0.85 + 0.15 * step(0.04, fract(x / 1.95))), g); }
      else if (q.y < 4.1) { vec3 a = r < 0.5 ? vec3(0.90, 0.32, 0.45) : vec3(0.16, 0.62, 0.62); c = mix(a, vec3(0.97), step(0.5, fract(x * 1.1))) * lit * bar(x, 0.4, 8.6) + c * (1.0 - bar(x, 0.4, 8.6)); }
      else { vec2 k = vec2(fract(x / 2.25), fract((q.y - 4.1) / 3.2)); float g = bar(k.x, 0.24, 0.76) * bar(k.y, 0.2, 0.72), on = step(0.55, h1(floor(q.x / 2.25) * 7.0 + floor((q.y - 4.1) / 3.2) * 13.0)) * uNight; c = mix(c, mix(vec3(0.32, 0.45, 0.55) * (0.35 + day * 0.9), vec3(1.0, 0.83, 0.55), on), g); }
      if (q.y > top - 0.4) c = vec3(0.95) * lit;
    } else c = mix(uFogColor, uFogColor * vec3(0.62, 0.80, 1.05), clamp(d.y * 1.6, 0.0, 1.0));
    float pt = (-3.2 - p.z) / d.z; vec3 pq = p + d * pt; float tr = step(abs(pq.x - 2.7 + sin(pq.y * 0.7) * 0.06), 0.15 - pq.y * 0.008); c = mix(c, vec3(0.50, 0.38, 0.27) * lit * (0.85 + 0.15 * step(0.5, fract(pq.y * 3.0))), tr);
    put(c);
  }`;
function panel(frag, w, h, acc) {
  const g = new THREE.PlaneGeometry(w, h); g.translate(0, h / 2, 0);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uInv: { value: new THREE.Matrix4() }, uAcc: { value: new THREE.Color(acc) }, uSize: { value: new THREE.Vector2(w, h) }, uLin: { value: G.R && G.R.ultra ? 1 : 0 }, uNight: U.uNight, uSunCol: U.uSunCol, uAmb: U.uAmb, uFogColor: U.uFogColor }, vertexShader: VERT, fragmentShader: frag,
    // keeps the picture's alpha as it was (Ultra stores something else in it)
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }));
  return m;
}
export const garageView = (w, h, acc) => panel(GARAGE, w, h, acc);
export const streetView = (w, h) => panel(STREET, w, h, 0xffffff);
export function aim(m) { m.updateMatrixWorld(true); m.material.uniforms.uInv.value.copy(m.matrixWorld).invert(); m.matrixAutoUpdate = false; return m; }
