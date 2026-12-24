// The world under the boat: the light down there, the seabed, coral, the wrecks, what's lying around in them, and what
// swims past. dive.js builds one of these when you go in and throws it away when you come up. The surface is y 0.
import * as THREE from './three.js';
import { G, clamp } from './game.js';
import { GeoBuilder, F } from './models.js';
import { U } from './render.js';
import { patch, rbox, pipe, T, RX, RY, RZ } from './cars.js';
import { rock } from './nature.js';

const PI = Math.PI, BT = { bottom: true };
export const X0 = 26000, Z0 = 0, SIZE = 170;
export const rnd = (seed) => { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };
const mid = (a, b, t) => a + (b - a) * t;

// ------------------------------------------------------------------ light under water
// Sun from above that loses its red first, a net of caustics moving over everything that faces up, fog the colour of
// the sea, and your lamp, which brings the real colours back where you point it.
export const SU = { uCam: { value: new THREE.Vector3() }, uLampP: { value: new THREE.Vector3() }, uLampD: { value: new THREE.Vector3(0, 0, 1) }, uLamp: { value: 1 }, uDay: { value: 1 }, uYou: { value: new THREE.Vector3() }, uLin: { value: 0 } };
const WATER = `
  uniform float uDay; uniform float uLin; uniform float uTime;
  vec3 sea(vec3 d, float y) { // what the water looks like in a direction, from a depth
    float up = clamp(d.y * 0.5 + 0.5, 0.0, 1.0), k = exp(y * 0.022);
    vec3 deep = vec3(0.02, 0.17, 0.27), blue = vec3(0.06, 0.40, 0.55), lit = vec3(0.34, 0.80, 0.88);
    vec3 c = mix(deep, blue, smoothstep(0.12, 0.62, up)); c = mix(c, lit, pow(smoothstep(0.45, 1.0, up), 2.2)); return c * mix(0.62, 1.0, k) * mix(0.28, 1.0, uDay);
  }
  vec3 outc(vec3 c) { return uLin > 0.5 ? pow(max(c, 0.0), vec3(2.2)) * 1.7 : c; }`;
const CAUST = `
  float net(vec2 p, float t) { float a = 0.0; vec2 q = p; for (int i = 0; i < 3; i++) { float f = float(i); q += vec2(sin(q.y * 1.3 + t * 0.9 + f * 1.7), cos(q.x * 1.2 - t * 0.8 + f * 2.3)) * 0.55; a += 1.0 / (0.06 + abs(sin(q.x + f) + cos(q.y * 1.1 - f))); q *= 1.35; } return clamp(a * 0.085 - 0.12, 0.0, 1.0); }`;
export function seaMat(o = {}) { // o: bend + len (a swimming body), sway (plants: an attribute, 0 at the root .. 1 at the tip), tint, double
  const L = (o.len || 1).toFixed(2);
  return new THREE.ShaderMaterial({
    side: o.double ? THREE.DoubleSide : THREE.FrontSide, defines: o.sway ? { SWAY: 1, CUT: 1 } : {}, uniforms: { uTime: U.uTime, uBend: { value: o.bend || 0 }, uTint: { value: new THREE.Color(o.tint === undefined ? 0xffffff : o.tint) }, uGlow: { value: 0 }, ...SU },
    vertexShader: `
      attribute vec4 col; varying vec3 vC; varying vec3 vN; varying vec3 vW; varying float vE; uniform float uTime; uniform float uBend; uniform vec3 uTint;
      #ifdef SWAY
        attribute float sway;
      #endif
      void main() {
        vec3 p = position; float fl = floor(col.w * 255.0 + 0.5); vC = col.rgb; vE = fl > 120.0 && fl < 160.0 ? 1.0 : 0.0; float ph = 0.0;
        if (fl < 32.0) {
          vC *= uTint;
          #ifdef USE_INSTANCING_COLOR
            vC *= instanceColor;
          #endif
        }
        #ifdef USE_INSTANCING
          ph = instanceMatrix[3].x * 1.7 + instanceMatrix[3].z;
        #endif
        if (uBend > 0.0) p.x += sin(uTime * uBend + p.z * 3.2 / ${L} + ph) * 0.11 * ${L} * smoothstep(0.35, -0.55, p.z / ${L});
        vec4 w = vec4(p, 1.0); vec3 n = normal;
        #ifdef USE_INSTANCING
          w = instanceMatrix * w; n = mat3(instanceMatrix) * n;
        #endif
        w = modelMatrix * w; n = mat3(modelMatrix) * n;
        #ifdef SWAY
          w.x += sin(uTime * 0.9 + w.z * 0.35 + w.x * 0.2) * 0.36 * sway; w.z += cos(uTime * 0.7 + w.x * 0.3) * 0.26 * sway;
        #endif
        vN = normalize(n); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `
      varying vec3 vC; varying vec3 vN; varying vec3 vW; varying float vE; uniform vec3 uCam; uniform vec3 uLampP; uniform vec3 uLampD; uniform float uLamp; uniform float uGlow; uniform vec3 uYou; ${WATER} ${CAUST}
      void main() {
        #ifdef CUT
          { vec3 ax = uYou - uCam, q = vW - uCam; float t = dot(q, ax) / dot(ax, ax); if (t < 0.8 && length(q - ax * clamp(t, 0.0, 1.0)) < 0.42 + 0.4 * fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453)) discard; } // timbers between the camera and you
        #endif
        vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N; float depth = max(0.0, -vW.y), sun = 0.34 + 0.66 * max(0.0, dot(N, normalize(vec3(0.25, 1.0, 0.18))));
        vec3 pass = exp(-depth * vec3(0.029, 0.008, 0.006));
        float dc = distance(uCam, vW), c = net(vW.xz * 0.95 + vW.y * 0.2, uTime * 1.1) * max(0.0, N.y * 0.85 + 0.15) * exp(-depth * 0.012) / (1.0 + dc * 0.045);
        vec3 light = pass * (sun * 1.02 + c * 0.62) * mix(0.2, 1.0, uDay) + vec3(0.03, 0.07, 0.09);
        vec3 L = uLampP - vW; float dl = length(L); L /= max(dl, 0.001); float cone = smoothstep(0.78, 0.96, dot(-L, uLampD)) * uLamp;
        light += cone * vec3(1.0, 0.93, 0.8) * (0.25 + 0.75 * max(0.0, dot(N, L))) * 2.1 / (1.0 + dl * dl * 0.028);
        vec3 c0 = vC * light + vC * vE * 1.2 + vec3(1.0, 0.8, 0.35) * uGlow;
        float d = dc, f = 1.0 - exp(-pow(d * 0.019, 1.35)); gl_FragColor = vec4(outc(mix(c0, sea(normalize(vW - uCam), uCam.y), f)), 1.0);
      }`,
  });
}
// the water all round you, brightest straight up, with the sun breaking on the surface
export function waterDome() {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { uTime: U.uTime, ...SU },
    vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vD; uniform vec3 uCam; ${WATER} ${CAUST}
      void main() { vec3 d = normalize(vD), c = sea(d, uCam.y); if (d.y > 0.12) { vec2 p = uCam.xz + d.xz / d.y * max(1.0, -uCam.y); float n = net(p * 0.16, uTime * 0.8) , w = smoothstep(0.12, 0.8, d.y), win = smoothstep(0.60, 0.74, d.y); c += vec3(0.55, 0.85, 0.9) * n * w * (0.2 + 0.55 * win) * exp(uCam.y * 0.03) * mix(0.25, 1.0, uDay); vec3 s = normalize(vec3(0.25, 1.0, 0.18)); c += vec3(1.0, 0.96, 0.8) * pow(max(0.0, dot(d, s)), 60.0) * (0.55 + n) * exp(uCam.y * 0.025) * uDay; } gl_FragColor = vec4(outc(c), 1.0); }` }));
  m.frustumCulled = false; m.renderOrder = -20; return m;
}
export function godRays(n = 12, seed = 5) { // soft shafts leaning with the sun
  const R = rnd(seed), P = [], A = []; for (let i = 0; i < n; i++) { const a = R() * PI * 2, r = 4 + R() * 38, x = Math.cos(a) * r, z = Math.sin(a) * r, w = 1.2 + R() * 2.6, q = R() * PI; const dx = Math.cos(q) * w, dz = Math.sin(q) * w, bx = -7, bz = -5, y1 = 0, y0 = -30; const V = [[x - dx * 0.4, y1, z - dz * 0.4, 0, 1], [x + dx * 0.4, y1, z + dz * 0.4, 1, 1], [x + dx * 1.7 + bx, y0, z + dz * 1.7 + bz, 1, 0], [x - dx * 1.7 + bx, y0, z - dz * 1.7 + bz, 0, 0]]; for (const k of [0, 1, 2, 0, 2, 3]) { P.push(V[k][0], V[k][1], V[k][2]); A.push(V[k][3], V[k][4], i * 1.7); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('q', new THREE.Float32BufferAttribute(A, 3));
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime, ...SU }, vertexShader: 'attribute vec3 q; varying vec3 vQ; varying float vD; void main() { vQ = q; vec4 v = modelViewMatrix * vec4(position, 1.0); vD = -v.z; gl_Position = projectionMatrix * v; }',
    fragmentShader: 'varying vec3 vQ; varying float vD; uniform float uTime; uniform float uDay; uniform float uLin; void main() { float e = sin(vQ.x * 3.1416), a = e * e * smoothstep(0.0, 0.5, vQ.y) * (0.5 + 0.5 * sin(uTime * 0.35 + vQ.z)) * smoothstep(1.5, 9.0, vD) * exp(-vD * 0.02) * 0.17 * uDay; gl_FragColor = vec4(vec3(0.62, 0.92, 0.95) * a * (uLin > 0.5 ? 0.35 : 1.0), 1.0); }' }));
  m.frustumCulled = false; m.renderOrder = 6; return m;
}

// ------------------------------------------------------------------ the seabed
export function ground(seed, flat) { // height at a point, relative to the middle of the scene; the wreck lies on a flat patch
  const R = rnd(seed), hills = Array.from({ length: 9 }, () => { const a = R() * PI * 2, r = 30 + R() * 48; return [Math.cos(a) * r, Math.sin(a) * r, 7 + R() * 13, 2.5 + R() * 6.5]; }), p = R() * 9;
  return (x, z) => {
    const r = Math.hypot(x, z), k = clamp((r - flat) / 14, 0, 1); let h = -27 + Math.sin(x * 0.11 + p) * 0.5 + Math.cos(z * 0.09 - p) * 0.55 + Math.sin((x + z) * 0.31) * 0.12; let m = 0; for (const [hx, hz, w, H] of hills) m += H * Math.exp(-((x - hx) ** 2 + (z - hz) ** 2) / (w * w));
    h += m * k; if (r > 62) h += Math.pow((r - 62) / 24, 2) * 9; return h; // it climbs away at the edge, so nobody swims off the map
  };
}
const shade = (c, k) => { const q = (v) => Math.max(0, Math.min(255, Math.round(v * k))); return (q(c >> 16) << 16) | (q((c >> 8) & 255) << 8) | q(c & 255); };
function seabed(H, low) {
  const n = low ? 84 : 168, s = SIZE / n, m = n + 1, P = new Float32Array(m * m * 3), N = new Int8Array(m * m * 3), C = new Uint8Array(m * m * 4), I = new Uint32Array(n * n * 6), a = new THREE.Color(), c = new THREE.Color(), sm = (x, e0, e1) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
  const sand = new THREE.Color(0xf0dfb4), weed = new THREE.Color(0x8d9a62), dark = new THREE.Color(0xc2b083), rockc = new THREE.Color(0x857f6c), moss = new THREE.Color(0x7f9468);
  for (let i = 0, k = 0; i < m; i++) for (let j = 0; j < m; j++, k++) {
    const x = -SIZE / 2 + i * s, z = -SIZE / 2 + j * s, y = H(x, z), dx = (H(x + 0.5, z) - H(x - 0.5, z)), dz = (H(x, z + 0.5) - H(x, z - 0.5)), l = Math.hypot(dx, 1, dz), slope = Math.hypot(dx, dz), rip = Math.sin((x * 0.8 + z * 0.35) * 2.2 + Math.sin(z * 0.4) * 1.5) * 0.5 + 0.5, w = Math.sin(x * 0.17 + 1) * Math.cos(z * 0.15) + Math.sin((x - z) * 0.31) * 0.35;
    P.set([x, y, z], k * 3); N.set([-dx / l * 127, 127 / l, -dz / l * 127], k * 3); a.copy(sand).lerp(dark, rip * 0.35).lerp(weed, sm(w, 0.55, 0.95) * 0.75); c.copy(rockc).lerp(moss, sm(w, -0.4, 0.5)); a.lerp(c, sm(slope, 0.42, 0.8)); C.set([a.r * 255, a.g * 255, a.b * 255, 255], k * 4);
  }
  for (let i = 0, q = 0; i < n; i++) for (let j = 0; j < n; j++) { const k = i * m + j; I.set([k, k + 1, k + m + 1, k, k + m + 1, k + m], q); q += 6; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3, true)); g.setAttribute('col', new THREE.BufferAttribute(C, 4, true)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere(); return g;
}
// coral, sponges, fans, grass: every one a few hundred triangles at most
const CORAL = [0xe8647a, 0xf0914a, 0x9a5fd0, 0xf2c04a, 0x4fb8a8, 0xe48fb8, 0xd8d0b0];
const LF = F.LEAF;
function brain(b, x, y, z, r, c) { const n = 14, m = 7, V = []; for (let j = 0; j <= m; j++) { const e = j / m * PI / 2; V.push(Array.from({ length: n + 1 }, (_, i) => { const a = i / n * PI * 2, k = r * (1 + 0.05 * Math.sin(i * 3.1 + j * 2.2)); return [x + Math.cos(a) * Math.cos(e) * k, y + Math.sin(e) * k * 0.72, z + Math.sin(a) * Math.cos(e) * k]; })); } patch(V, (i, j) => [b, shade(c, (i + j) % 2 ? 0.8 : 1.08), 255], true); }
function staghorn(b, x, y, z, s, c, R, n = 5) { for (let i = 0; i < n; i++) { const a = i / n * 6.28 + R() * 0.9, l = s * (0.7 + R() * 0.6), t = 0.45 + R() * 0.5, p1 = [x + Math.cos(a) * l * t * 0.5, y + l * 0.55, z + Math.sin(a) * l * t * 0.5], p2 = [x + Math.cos(a) * l * t, y + l, z + Math.sin(a) * l * t]; pipe(b, [[x, y - 0.1, z], p1, p2], s * 0.055, 5, c); for (let k = 0; k < 2; k++) { const q = a + (k ? 0.9 : -0.9); pipe(b, [p1, [p1[0] + Math.cos(q) * l * 0.34, p1[1] + l * 0.4, p1[2] + Math.sin(q) * l * 0.34]], s * 0.042, 5, shade(c, 1.12)); } } }
function plate(b, x, y, z, r, c) { b.cyl(x, y - 0.1, z, r * 0.16, r * 0.55, 8, shade(c, 0.7)); b.cyl(x, y + r * 0.42, z, r * 0.3, r * 0.14, 14, shade(c, 0.85), 255, 'y', r); b.cyl(x, y + r * 0.56, z, r, 0.05, 14, c); }
function fan(b, x, y, z, s, a, c) { const n = 9, cx = Math.cos(a), sz = Math.sin(a); for (let i = 0; i < n; i++) { const u = (i / (n - 1) - 0.5) * 2.3, l = s * (1 - Math.abs(u) * 0.26); let p = [x, y, z]; for (let k = 1; k <= 3; k++) { const t = k / 3, e = u * t * 0.75, q = [x + cx * Math.sin(e) * l * t, y + Math.cos(e) * l * t, z + sz * Math.sin(e) * l * t], w = 0.05 * s * (1.2 - t) + 0.012; const o = [cx * w, 0, sz * w], A = [p[0] - o[0], p[1], p[2] - o[2]], B = [p[0] + o[0], p[1], p[2] + o[2]], C = [q[0] + o[0], q[1], q[2] + o[2]], D = [q[0] - o[0], q[1], q[2] - o[2]]; b.quad(A, B, C, D, shade(c, 0.8 + t * 0.35), LF); b.quad(D, C, B, A, shade(c, 0.7 + t * 0.35), LF); p = q; } } }
function tubes(b, x, y, z, s, c, R) { for (let i = 0; i < 5; i++) { const a = i * 1.26, r = s * 0.24, h = s * (0.5 + R() * 0.7), px = x + Math.cos(a) * r * (i ? 1 : 0), pz = z + Math.sin(a) * r * (i ? 1 : 0); b.cyl(px, y - 0.1, pz, s * 0.09, h, 9, c, 255, 'y', s * 0.13); b.cyl(px, y - 0.1 + h, pz, s * 0.085, 0.01, 9, 0x2a1430); } }
function grass(b, x, y, z, s, R, c = 0x4f8a4a) { for (let i = 0; i < 9; i++) { const a = R() * 6.28, r = R() * s * 0.5, h = s * (0.6 + R() * 0.8), px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, w = 0.035 * s, dx = Math.cos(a * 3) * w, dz = Math.sin(a * 3) * w, q = R() * 0.3 - 0.15; b.quad([px - dx, y, pz - dz], [px + dx, y, pz + dz], [px + dx * 0.3 + q, y + h, pz + dz * 0.3 + q], [px - dx * 0.3 + q, y + h, pz - dz * 0.3 + q], shade(c, 0.8 + R() * 0.4), LF); b.quad([px - dx * 0.3 + q, y + h, pz - dz * 0.3 + q], [px + dx * 0.3 + q, y + h, pz + dz * 0.3 + q], [px + dx, y, pz + dz], [px - dx, y, pz - dz], shade(c, 0.7 + R() * 0.4), LF); } }
function kelp(b, x, y, z, h, R) { let p = [x, y, z]; const n = Math.round(h / 0.9), a = R() * 6; for (let k = 1; k <= n; k++) { const q = [x + Math.sin(k * 0.8 + a) * 0.18, y + k * 0.9, z + Math.cos(k * 0.7 + a) * 0.18]; pipe(b, [p, q], 0.03, 4, 0x5a6a2a, LF); const e = a + k * 2.1, l = 0.75, d = [Math.cos(e) * l, 0.28, Math.sin(e) * l]; for (const f of [0, 1]) { const A = q, B = [q[0] + d[0] * 0.5 - d[2] * 0.14, q[1] + 0.2, q[2] + d[2] * 0.5 + d[0] * 0.14], C = [q[0] + d[0], q[1] + d[1], q[2] + d[2]], D = [q[0] + d[0] * 0.5 + d[2] * 0.14, q[1] + 0.1, q[2] + d[2] * 0.5 - d[0] * 0.14]; if (f) b.quad(A, B, C, D, 0x7a8a34, LF); else b.quad(D, C, B, A, 0x69782c, LF); } p = q; } }
function star(b, x, y, z, s, c) { for (let k = 0; k < 5; k++) { const a = k * 1.2566, e = a + 0.6283, f = a - 0.6283, P = (q, r, h) => [x + Math.cos(q) * r, y + h, z + Math.sin(q) * r]; b.tri(P(a, 0, 0.09 * s), P(e, s * 0.36, 0.03), P(a, s, 0.02), c); b.tri(P(a, 0, 0.09 * s), P(a, s, 0.02), P(f, s * 0.36, 0.03), shade(c, 0.85)); } }

// ------------------------------------------------------------------ the wrecks
// each returns { spots: [[x, y, z, kind]], cols: [[x0, x1, y0, y1, z0, z1]] } in the wreck's own frame (y 0 = seabed)
const OLD = [0x5a4632, 0x4a3a2a, 0x66503a, 0x3f3226], RUST = [0x7a4a34, 0x5f4a40, 0x8a5a3a, 0x4a4a46], GREEN = 0x5f7a5a;
function plank(b, a, c, w, t, col, up = [0, 1, 0]) { const d = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], L = Math.hypot(...d) || 1, m = new THREE.Matrix4().lookAt(new THREE.Vector3(...c), new THREE.Vector3(...a), new THREE.Vector3(...up)).setPosition(...a); b.push(m); b.boxMM(-w / 2, -t / 2, 0, w / 2, t / 2, L, col, 255, BT); b.pop(); }
function cannon(b, x, y, z, yaw, tilt = 0.06, wheels = false) { b.push(T(x, y, z).multiply(RY(yaw)).multiply(RX(-tilt))); const c = 0x4a5048; b.cyl(0, 0, -1.1, 0.2, 1.0, 12, c, 255, 'z', 0.17); b.cyl(0, 0, -0.1, 0.165, 1.3, 12, c, 255, 'z', 0.12); b.cyl(0, 0, 1.18, 0.16, 0.1, 12, shade(c, 1.2), 255, 'z'); b.cyl(0, 0, -1.2, 0.09, 0.12, 10, c, 255, 'z'); for (const q of [-1.05, -0.3, 0.4]) b.cyl(0, 0, q, 0.215, 0.07, 12, shade(c, 0.8), 255, 'z'); b.cyl(0, 0, 1.282, 0.07, 0.004, 10, 0x0a0c0a, 255, 'z'); if (wheels) { b.boxMM(-0.3, -0.42, -1.0, 0.3, -0.12, 0.2, OLD[1]); for (const s of [-1, 1]) for (const q of [-0.8, 0]) b.cyl(s * 0.36 - 0.05, -0.42, q, 0.17, 0.1, 12, OLD[0], 255, 'x'); } b.pop(); }
function anchor(b, x, y, z, s, yaw) { b.push(T(x, y, z).multiply(RY(yaw)).multiply(RZ(1.15))); const c = 0x55503f; pipe(b, [[0, 0, 0], [0, 2.6 * s, 0]], 0.1 * s, 8, c); pipe(b, [[-0.95 * s, 0.75 * s, 0], [-0.55 * s, 0.15 * s, 0], [0, 0, 0], [0.55 * s, 0.15 * s, 0], [0.95 * s, 0.75 * s, 0]], 0.1 * s, 8, c); pipe(b, [[0, 2.3 * s, -0.9 * s], [0, 2.3 * s, 0.9 * s]], 0.09 * s, 8, OLD[1]); for (let k = 0; k < 14; k++) { const a = k / 13 * PI * 2, e = (k + 1) / 13 * PI * 2; if (k < 13) pipe(b, [[Math.cos(a) * 0.2 * s, 2.8 * s + Math.sin(a) * 0.2 * s, 0], [Math.cos(e) * 0.2 * s, 2.8 * s + Math.sin(e) * 0.2 * s, 0]], 0.04 * s, 5, c); } b.pop(); }
// a wooden ship three centuries down: the keel and ribs, planking left on one side, decks fallen in, the stern cabin still up
function woodWreck(b, R, o) {
  const L = o.L, W = o.W, H = o.H, spots = [], cols = [], w = (t) => W * Math.pow(Math.sin(clamp(0.08 + t * 0.92, 0, 1) * PI), 0.45), lean = 0.3;
  const at = (t, u, k = 1) => { // t along the ship, u -1..1 round the hull from rail to rail
    const q = w(t), a = Math.abs(u), x = Math.sign(u) * q * Math.pow(a, 0.62) * k, y = H * Math.pow(a, 2.1) * (0.85 + 0.35 * Math.pow(Math.abs(t - 0.45) * 2, 2)), z = (t - 0.5) * L; return [x * Math.cos(lean) + y * Math.sin(lean), y * Math.cos(lean) - x * Math.sin(lean) * 0.55 + 0.35, z]; };
  plank(b, [0, 0.1, -L / 2], [0, 0.1, L / 2 + 1], 0.7, 0.6, OLD[3]);
  const N = Math.round(L / 1.25); for (let i = 0; i <= N; i++) { const t = i / N, top = [0.62 + R() * 0.38, 0.7 + R() * 0.3]; if (R() < 0.08 && i > 3) continue; for (const s of [-1, 1]) { const e = i > N * 0.75 ? 1 : top[s > 0 ? 0 : 1], n = 6; let p = at(t, 0); for (let k = 1; k <= n; k++) { const q = at(t, s * e * k / n); plank(b, p, q, 0.3, 0.3, OLD[(i + k) % 4], [0, 0, 1]); p = q; } } }
  // planking: whole low down on the side she lies on, patchy higher up
  for (let r = 1; r < 13; r++) for (const s of [-1, 1]) { let run = null, left = 0, on = true; for (let i = 0; i <= N; i++) { const u = s * r / 13, solid = s > 0 ? r < 9 : r < 5; if (--left <= 0) { on = !on || solid; left = on ? 4 + R() * 9 : 1 + R() * (s > 0 ? 3 : r - 2); } if (on && i < N) { if (run === null) run = i; } else if (run !== null) { for (let k = run; k < i; k++) { const A = at(k / N, u - 0.0384, 1.03), B = at(k / N, u + 0.0384, 1.03), C = at((k + 1) / N, u + 0.0384, 1.03), D = at((k + 1) / N, u - 0.0384, 1.03), c = shade(OLD[(r + k) % 4], 0.85 + (r * 7 % 5) * 0.07); b.quad(A, B, C, D, c); b.quad(D, C, B, A, shade(c, 0.75)); } run = null; } } }
  // what's left of a deck, and the beams that held it
  for (let i = 2; i < N - 1; i++) { const t = i / N; if (R() < 0.25) continue; const A = at(t, -0.72), B = at(t, 0.72); if (R() < 0.7) plank(b, A, B, 0.26, 0.26, OLD[i % 4]); else plank(b, A, [mid(A[0], B[0], 0.6), 0.5, A[2] + 0.8], 0.24, 0.24, OLD[2]); }
  for (let i = Math.round(N * 0.12); i < N * 0.42; i++) for (let k = 0; k < 7; k++) { if (R() < 0.22) continue; const A = at(i / N, -0.72), B = at(i / N, 0.72), C = at((i + 1) / N, -0.72), D = at((i + 1) / N, 0.72), p = (P, Q, u) => [mid(P[0], Q[0], u), mid(P[1], Q[1], u) + 0.17, mid(P[2], Q[2], u)], a = p(A, B, k / 7), c = p(A, B, (k + 0.94) / 7), d = p(C, D, (k + 0.94) / 7), e = p(C, D, k / 7); b.quad(e, d, c, a, shade(OLD[(i + k) % 4], 1.05)); b.quad(a, c, d, e, OLD[3]); }
  // the stern castle: a cabin with a row of windows and a hole you can swim in through
  { const z0 = -L / 2 - 0.4, z1 = -L / 2 + 5.2, h0 = H * 0.98, cw = W * 0.8; b.push(T(H * 0.29, h0 * 0.96, 0).multiply(RZ(-lean * 0.62))); const wall = (x0, y0, za, x1, y1, zb, c) => b.boxMM(x0, y0, za, x1, y1, zb, c, 255, BT); for (let k = 0; k < 9; k++) { const x = -cw + k * cw * 2 / 9; wall(x, -0.05, z0, x + cw * 2 / 9 - 0.05, 0.1, z1, OLD[k % 4]); if (k !== 3 && k !== 6) wall(x, 2.7, z0 - 0.3, x + cw * 2 / 9 - 0.05, 2.84, z1 + (k % 3) * 0.3, OLD[(k + 1) % 4]); }
    for (const s of [-1, 1]) for (let y = 0; y < 9; y++) { const g = y > 2 && y < 6; for (const [a, e] of g ? [[z0, z0 + 1.2], [z0 + 2.3, z0 + 3.2], [z0 + 4.4, z1]] : [[z0, z1 - (y > 6 ? R() * 1.6 : 0)]]) wall(s * cw - 0.08, 0.1 + y * 0.29, a, s * cw + 0.08, 0.36 + y * 0.29, e, OLD[(y + (s > 0 ? 1 : 0)) % 4]); }
    for (let k = 0; k <= 5; k++) wall(-cw + k * cw * 0.4 - 0.1, 0.1, z0 - 0.12, -cw + k * cw * 0.4 + 0.1, 2.75, z0 + 0.12, 0x7a5a34); wall(-cw, 0.1, z0 - 0.08, cw, 0.8, z0 + 0.08, OLD[0]); wall(-cw, 2.1, z0 - 0.08, cw, 2.75, z0 + 0.08, OLD[2]); for (let k = 0; k < 5; k++) if (k !== 2) { const x = -cw + (k + 0.5) * cw * 0.4; wall(x - 0.03, 0.8, z0 - 0.04, x + 0.03, 2.1, z0 + 0.04, 0x9a7a44); wall(x - cw * 0.17, 1.42, z0 - 0.04, x + cw * 0.17, 1.48, z0 + 0.04, 0x9a7a44); }
    wall(-0.9, 0.1, z0 + 2.0, 0.9, 0.85, z0 + 3.0, OLD[1]); b.pop(); // the captain's table
    const lx = (x, y, z) => { const c = Math.cos(-lean * 0.62), s = Math.sin(-lean * 0.62); return [H * 0.29 + x * c - y * s, h0 * 0.96 + x * s + y * c, z]; }; spots.push([...lx(-cw + 0.8, 0.12, z0 + 0.9), 'big'], [...lx(cw - 0.8, 0.12, z0 + 1.2), ''], [...lx(0, 0.88, z0 + 2.5), ''], [...lx(0.6, 0.12, z1 - 0.7), '']);
    cols.push([H * 0.29 - cw - 0.3, H * 0.29 + cw + 0.3, h0 - 1.0, h0 + 0.1, z0, z1], [H * 0.29 - cw - 0.3, H * 0.29 - cw + 0.3, h0, h0 + 2.9, z0, z1], [H * 0.29 + cw - 0.3, H * 0.29 + cw + 0.3, h0 - 0.6, h0 + 2.5, z0, z1]); }
  // masts: one still standing (broken off), one across the sand with its yard, a crow's nest
  { const p = at(0.52, 0); plank(b, [p[0], 0, p[2]], [p[0] + 1.9, 7.4, p[2] + 0.5], 0.5, 0.5, OLD[2], [0, 0, 1]); b.cyl(p[0] + 1.75, 6.4, p[2] + 0.45, 0.75, 0.6, 12, OLD[0], 255, 'y', 0.95); const q = at(0.74, 0); plank(b, [q[0] - 1, 1.2, q[2]], [q[0] - W - 9, 0.35, q[2] + 5], 0.5, 0.5, OLD[0]); plank(b, [q[0] - W - 4.6, 0.45, q[2] - 1.6], [q[0] - W - 3.2, 0.9, q[2] + 8], 0.26, 0.26, OLD[2]); spots.push([q[0] - W - 6.5, 0.1, q[2] + 4.4, 'sand']); cols.push([p[0] - 0.4, p[0] + 1.7, 0, 7, p[2] - 0.5, p[2] + 0.8]); }
  for (let i = 0; i < 60; i++) { const t = 0.3 + R() * 0.4, u = (R() - 0.5) * 0.5, p = at(t, u); b.sphere(p[0], p[1] + 0.18, p[2], 0.2 + R() * 0.16, 0.16 + R() * 0.1, 0.2 + R() * 0.16, 6, 4, shade(0x7a7a70, 0.8 + R() * 0.4)); } // ballast
  for (let i = 0; i < o.guns; i++) { const s = i % 2 ? 1 : -1, t = 0.2 + 0.6 * (i / o.guns); if (R() < 0.5) { const p = at(t, s * 0.66); cannon(b, p[0], p[1] + 0.6, p[2], s * PI / 2, 0.1, true); } else cannon(b, s * (W + 2 + R() * 5), 0.15, (t - 0.5) * L + R() * 3, R() * 6, 0.05); }
  anchor(b, W + 3.6, 0.3, L * 0.42, 1.3, 0.7); for (let i = 0; i < 9; i++) { const p = at(0.35 + R() * 0.35, (R() - 0.5) * 0.7); b.cyl(p[0] - 0.4, p[1] + 0.4, p[2], 0.3, 0.8, 10, OLD[i % 4], 255, i % 2 ? 'x' : 'z'); }
  for (let i = 0; i < 16; i++) { const a = R() * 6.28, r = W + 1 + R() * 8, x = Math.cos(a) * r, z = Math.sin(a) * L * 0.6; plank(b, [x, 0.1, z], [x + (R() - 0.5) * 3, 0.15 + R() * 0.5, z + (R() - 0.5) * 3], 0.3, 0.12, OLD[i % 4]); }
  for (let i = 0; i < 6; i++) { const p = at(0.3 + i * 0.09, (R() - 0.5) * 0.4); spots.push([p[0], p[1] + 0.35, p[2], i === 2 ? 'big' : '']); } for (let i = 0; i < 7; i++) { const a = R() * 6.28; spots.push([Math.cos(a) * (W + 2.5 + R() * 6), 0.05, Math.sin(a) * L * 0.55, 'sand']); }
  cols.push([-0.9, 1.6, 0, 1.0, -L / 2, L / 2], [W * 0.75, W + 1.7, 0, H * 0.7, -L * 0.36, L * 0.36]); return { spots, cols, flat: L * 0.62 };
}
// a steel ship: a hull with holes in it, a wheelhouse, a funnel, derricks. broken = she lies in two pieces
function steelWreck(b, R, o) {
  const L = o.L, W = o.W, H = o.H, spots = [], cols = [], roll = 0.22, parts = o.broken ? [[-0.5, 0.04, 0], [0.12, 0.5, 5]] : [[-0.5, 0.5, 0]];
  const shape = (t) => (t > 0.25 ? Math.pow(Math.max(0, 1 - Math.pow((t - 0.25) / 0.255, 2.2)), 0.6) : t < -0.36 ? 0.72 + (t + 0.5) * 2 : 1);
  for (const [t0, t1, off] of parts) {
    b.push(T(off, o.broken && t0 > 0 ? -0.6 : 0, o.broken && t0 > 0 ? 4 : 0).multiply(RY(o.broken && t0 > 0 ? 0.42 : 0)).multiply(RZ(-roll)).multiply(T(0, 0.3, 0)));
    const n = Math.round((t1 - t0) * L / 1.5), m = 7, P = (i, j, s) => { const t = mid(t0, t1, i / n), k = shape(t), y = j / m * H * (1 + Math.max(0, t) * 0.5), u = Math.min(1, Math.pow(j / 2.1, 0.5)); return [s * Math.max(0.06, W * k * (0.55 + 0.45 * u) * (j === 0 ? 0.55 : 1)), y, t * L]; };
    for (const s of [-1, 1]) for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const hole = R() < 0.05 || (o.broken && (t0 < 0 ? i > n - 2 : i < 1) && R() < 0.6) || (s > 0 && j > 1 && j < 5 && Math.abs(i - n * 0.55) < 1.6); if (hole) continue; const A = P(i, j, s), B = P(i, j + 1, s), C = P(i + 1, j + 1, s), D = P(i + 1, j, s), q = Math.sin(i * 0.55 + j * 0.9 + s) * 0.5 + Math.sin(i * 0.23 - j * 0.6) * 0.5, c = shade(j < 2 || q > 0.45 ? 0x7d4f38 : q > 0.1 ? 0x75594a : 0x6b665c, 0.94 + R() * 0.12); if (s > 0) { b.quad(A, B, C, D, c); b.quad(D, C, B, A, shade(c, 0.55)); } else { b.quad(D, C, B, A, c); b.quad(A, B, C, D, shade(c, 0.55)); } }
    for (let i = 0; i < n; i++) { const A = P(i, 0, -1), B = P(i, 0, 1), C = P(i + 1, 0, 1), D = P(i + 1, 0, -1); b.quad(D, C, B, A, RUST[3]); b.quad(A, B, C, D, RUST[1]); if (i % 2 === 0) for (const s of [-1, 1]) for (let j = 0; j < m; j++) plank(b, P(i, j, s * 0.985), P(i, j + 1, s * 0.985), 0.14, 0.2, RUST[1], [0, 0, 1]); }
    for (let i = 0; i < n; i++) { const t = mid(t0, t1, (i + 0.5) / n), hatch = t > -0.2 && t < -0.04 || t > 0.14 && t < 0.28, A = P(i, m, -1), B = P(i, m, 1), D = P(i + 1, m, -1), C = P(i + 1, m, 1), dy = -H * 0.14; const strip = (x0, x1, x2, x3) => { const c = shade([0x6a5a48, 0x5a5a50][i % 2], 0.9 + R() * 0.2); b.quad([x3, D[1] + dy, D[2]], [x2, C[1] + dy, C[2]], [x1, B[1] + dy, B[2]], [x0, A[1] + dy, A[2]], c); b.quad([x0, A[1] + dy, A[2]], [x1, B[1] + dy, B[2]], [x2, C[1] + dy, C[2]], [x3, D[1] + dy, D[2]], shade(c, 0.6)); }; if (hatch) { strip(A[0], A[0] * 0.55, D[0] * 0.55, D[0]); strip(B[0] * 0.55, B[0], C[0], C[0] * 0.55); } else if (R() > 0.06) strip(A[0], B[0], C[0], D[0]); }
    b.pop();
  }
  const cr = Math.cos(roll), sr = Math.sin(roll), w = (x, y, z) => [x * cr + (y + 0.3) * sr, (y + 0.3) * cr - x * sr, z], DY = H * 0.86;
  // the wheelhouse aft (trawler: forward of the middle)
  { const z0 = L * o.house, d = o.hd, hw = W * 0.72, hh = 2.7; b.push(T(0, 0, 0).multiply(RZ(-roll)).multiply(T(0, 0.3 + DY, z0))); for (let f = 0; f < o.floors; f++) { const y = f * hh, q = 1 - f * 0.14, W1 = hw * q, d0 = -d / 2 * q, d1 = d / 2 * q; const seg = (x0, za, x1, zb, g) => { b.boxMM(x0, y, za, x1, y + 0.95, zb, 0x8a8a7e, 255, BT); b.boxMM(x0, y + 1.9, za, x1, y + hh, zb, 0x7e7a6c, 255, BT); if (!g) b.boxMM(x0, y + 0.95, za, x1, y + 1.9, zb, 0x84806f, 255, BT); };
      for (const s of [-1, 1]) for (let k = 0; k < 5; k++) { const a = mid(d0, d1, k / 5), e = mid(d0, d1, (k + 1) / 5); if (k === 2 && s < 0) { b.boxMM(s * W1 - 0.06, y + 2.05, a, s * W1 + 0.06, y + hh, e, 0x7e7a6c, 255, BT); continue; } seg(s * W1 - 0.06, a, s * W1 + 0.06, e, k % 2); } for (const zz of [d0, d1]) for (let k = 0; k < 5; k++) { const a = mid(-W1, W1, k / 5), e = mid(-W1, W1, (k + 1) / 5); if (zz === d0 && k === 2) continue; seg(a, zz - 0.06, e, zz + 0.06, zz === d1 || k % 2); } b.boxMM(-W1 - 0.2, y + hh, d0 - 0.2, W1 + 0.2, y + hh + 0.12, d1 + 0.2, 0x6a5a48, 255, BT); }
    b.boxMM(-0.7, 0, d * 0.22, 0.7, 1.0, d * 0.36, RUST[2]); b.cyl(0, 1.0, d * 0.2, 0.4, 0.05, 16, 0x6a5030, 255, 'z'); b.cyl(0, o.floors * hh, -d * 0.1, 0.55, 2.4, 14, RUST[2], 255, 'y', 0.5); b.cyl(0, o.floors * hh + 0.9, -d * 0.1, 0.56, 0.4, 14, 0xb8482a); b.pop(); spots.push([...w(-hw * 0.6, DY + 0.05, z0 + d * 0.3), 'big'], [...w(hw * 0.5, DY + 0.05, z0 - d * 0.3), ''], [...w(0, DY + 1.05, z0 + d * 0.29), ''], [...w(-hw * 0.4, DY + (o.floors > 1 ? hh + 0.15 : 0.05), z0), '']);
    const c = w(0, DY + o.floors * hh / 2, z0); for (const s of [-1, 1]) cols.push([c[0] + s * hw - 0.3, c[0] + s * hw + 0.3, c[1] - o.floors * hh / 2, c[1] + o.floors * hh / 2, z0 - d / 2, z0 + d / 2]); }
  // masts, booms, nets, chain
  for (const [t, h] of o.masts) { const a = w(0, DY, t * L), e = w(0, DY + h, t * L); pipe(b, [a, e], 0.17, 9, RUST[1]); for (const s of [-1, 1]) pipe(b, [w(0, DY + 0.9, t * L), w(s * W * 0.8, DY + h * 0.62, t * L + 4.4)], 0.09, 7, RUST[2]); pipe(b, [w(-W * 0.6, DY + h * 0.7, t * L), w(W * 0.6, DY + h * 0.7, t * L)], 0.08, 7, RUST[1]); }
  for (let i = 0; i < 12; i++) { const p = w((R() - 0.5) * W * 0.9, 0.6, (R() * 0.3 - 0.22) * L), s = 0.5 + R() * 0.5; b.push(T(...p).multiply(RY(R() * 3)).multiply(RZ(R() * 0.5 - 0.25))); b.boxMM(-s, 0, -s * 0.7, s, s, s * 0.7, [0x6a5a3a, 0x5a5a48, 0x74603a][i % 3]); b.pop(); } anchor(b, W * 1.1 + 2.4, 0.3, L * 0.34, 0.9, 1.4);
  for (let i = 0; i < 14; i++) { const a = R() * 6.28, x = Math.cos(a) * (W + 2 + R() * 6), z = Math.sin(a) * L * 0.55; plank(b, [x, 0.05, z], [x + (R() - 0.5) * 3, 0.2 + R(), z + (R() - 0.5) * 3], 1.0, 0.06, RUST[i % 4]); }
  for (let i = 0; i < 6; i++) spots.push([...w((R() - 0.5) * W * 0.9, 0.55, (-0.2 + i * 0.05) * L), i === 3 ? 'big' : '']); for (let i = 0; i < 7; i++) { const a = R() * 6.28; spots.push([Math.cos(a) * (W + 3 + R() * 6), 0.05, Math.sin(a) * L * 0.5, 'sand']); }
  for (const s of [-1, 1]) cols.push([s * W * 0.95 - 0.5 + H * 0.12, s * W * 0.95 + 0.5 + H * 0.12, 0, H * 0.86 - s * W * sr * 0.8, -L * 0.42, o.broken ? 0 : L * 0.27]); return { spots, cols, flat: L * 0.6 };
}

// ------------------------------------------------------------------ things worth taking (origin = where they rest)
const GOLD = 0xf2c23a, SILVER = 0xc9d0d4, BRASS = 0xc9983a;
const LOOT = {
  coins(b, c = GOLD) { const R = rnd(9); for (let i = 0; i < 26; i++) { const a = R() * 6.28, r = Math.sqrt(R()) * 0.3; b.push(T(Math.cos(a) * r, 0.02 + (0.3 - r) * 0.42 * R() + 0.01, Math.sin(a) * r).multiply(RX((R() - 0.5) * 0.9)).multiply(RZ((R() - 0.5) * 0.9))); b.cyl(0, 0, 0, 0.055, 0.013, 10, shade(c, 0.8 + R() * 0.4)); b.pop(); } },
  silver(b) { LOOT.coins(b, SILVER); },
  bar(b, c = GOLD) { for (const [x, y, z, a] of [[0, 0, 0, 0.2], [0.17, 0, 0.05, -0.3], [0.07, 0.09, 0.02, 0.9]]) { b.push(T(x - 0.08, y, z).multiply(RY(a))); b.hexa([[-0.15, 0, -0.06], [0.15, 0, -0.06], [0.15, 0, 0.06], [-0.15, 0, 0.06], [-0.13, 0.08, -0.04], [0.13, 0.08, -0.04], [0.13, 0.08, 0.04], [-0.13, 0.08, 0.04]], c, 255, BT); b.pop(); } },
  sbar(b) { LOOT.bar(b, SILVER); },
  gem(b) { for (const [x, z, s] of [[0, 0, 1], [0.12, 0.05, 0.7], [-0.1, 0.07, 0.6]]) { const P = (i, r, y) => [x + Math.cos(i * PI / 3) * r * s, y * s, z + Math.sin(i * PI / 3) * r * s]; for (let i = 0; i < 6; i++) { b.tri([x, 0, z], P(i, 0.09, 0.1), P(i + 1, 0.09, 0.1), 0x1f9a5a); b.quad(P(i + 1, 0.09, 0.1), P(i, 0.09, 0.1), P(i, 0.055, 0.15), P(i + 1, 0.055, 0.15), 0x3fe08a); b.tri([x, 0.15 * s, z], P(i + 1, 0.055, 0.15), P(i, 0.055, 0.15), 0x8affc0); } } },
  chain(b) { for (let i = 0; i < 26; i++) { const a = i / 26 * PI * 2, r = 0.2 + 0.04 * Math.sin(a * 3); b.sphere(Math.cos(a) * r, 0.03, Math.sin(a) * r * 0.8, 0.022, 0.022, 0.022, 6, 4, GOLD); } b.cyl(0.2, 0.01, 0.09, 0.06, 0.02, 12, GOLD); b.sphere(0.2, 0.035, 0.09, 0.03, 0.02, 0.03, 6, 4, 0xd0203a); },
  astro(b) { b.push(T(0, 0.17, 0).multiply(RX(-0.5))); for (const [r, t] of [[0.17, 0.03], [0.12, 0.02]]) for (let i = 0; i < 22; i++) { const a = i / 22 * PI * 2, e = (i + 1) / 22 * PI * 2; pipe(b, [[Math.cos(a) * r, Math.sin(a) * r, 0], [Math.cos(e) * r, Math.sin(e) * r, 0]], t / 2, 5, BRASS); } b.boxMM(-0.17, -0.012, -0.012, 0.17, 0.012, 0.012, BRASS); b.boxMM(-0.012, -0.17, -0.012, 0.012, 0.2, 0.012, GOLD); b.pop(); b.cyl(0, 0, 0, 0.09, 0.03, 12, BRASS); },
  bell(b) { const L = [[0.2, 0], [0.17, 0.06], [0.13, 0.2], [0.1, 0.27], [0.03, 0.3]], G0 = L.map(([r, y]) => Array.from({ length: 19 }, (_, i) => { const a = i / 18 * PI * 2; return [Math.cos(a) * r, y, Math.sin(a) * r]; })); patch(G0, () => [b, BRASS, 255], true); b.cyl(0, 0.3, 0, 0.03, 0.06, 8, BRASS); b.cyl(0, 0.0, 0, 0.19, 0.01, 18, 0x2a2010); },
  port(b) { b.push(RX(-0.25)); for (let i = 0; i < 20; i++) { const a = i / 20 * PI * 2, e = (i + 1) / 20 * PI * 2; pipe(b, [[Math.cos(a) * 0.2, 0.06, Math.sin(a) * 0.2], [Math.cos(e) * 0.2, 0.06, Math.sin(e) * 0.2]], 0.035, 6, BRASS); } b.cyl(0, 0.05, 0, 0.17, 0.02, 18, 0x9fd0d8); for (let i = 0; i < 6; i++) b.cyl(Math.cos(i * 1.047) * 0.2, 0.08, Math.sin(i * 1.047) * 0.2, 0.02, 0.03, 6, GOLD); b.pop(); },
  compass(b) { b.cyl(0, 0, 0, 0.14, 0.34, 12, 0x6a4a2a, 255, 'y', 0.11); b.cyl(0, 0.34, 0, 0.15, 0.07, 16, BRASS); b.sphere(0, 0.41, 0, 0.12, 0.09, 0.12, 12, 6, 0xbfe8ee); for (const s of [-1, 1]) b.sphere(s * 0.2, 0.36, 0, 0.05, 0.05, 0.05, 8, 6, 0x8a2a20); },
  crate(b) { rbox(b, -0.32, 0, -0.22, 0.32, 0.34, 0.22, 0.01, 0x8a6a3a); for (const x of [-0.28, 0.24]) b.boxMM(x, 0, -0.235, x + 0.05, 0.35, 0.235, 0x6a4e2a); for (let i = 0; i < 4; i++) b.cyl(-0.18 + i * 0.12, 0.3, 0.02, 0.035, 0.16, 8, 0x5a3a1a, 255, 'y', 0.02); },
  watch(b) { b.cyl(0, 0.02, 0, 0.07, 0.025, 16, GOLD); b.cyl(0, 0.046, 0, 0.058, 0.004, 16, 0xf4efe0); for (let i = 0; i < 12; i++) b.sphere(0.09 + i * 0.024, 0.03, Math.sin(i * 0.7) * 0.05, 0.012, 0.012, 0.012, 5, 4, GOLD); },
  chestB(b) { rbox(b, -0.48, 0, -0.32, 0.48, 0.42, 0.32, 0.02, 0x6a4526); for (const x of [-0.44, -0.05, 0.34]) b.boxMM(x, -0.01, -0.34, x + 0.1, 0.43, 0.34, 0x8a7a4a); b.boxMM(-0.45, 0.37, -0.29, 0.45, 0.425, 0.29, GOLD); const R = rnd(4); for (let i = 0; i < 40; i++) { b.push(T((R() - 0.5) * 0.8, 0.42 + R() * 0.06, (R() - 0.5) * 0.5).multiply(RX((R() - 0.5) * 1.2)).multiply(RZ((R() - 0.5) * 1.2))); b.cyl(0, 0, 0, 0.05, 0.012, 9, shade(GOLD, 0.8 + R() * 0.4)); b.pop(); } for (let i = 0; i < 6; i++) b.sphere((R() - 0.5) * 0.7, 0.45, (R() - 0.5) * 0.4, 0.04, 0.04, 0.04, 6, 5, [0xd0203a, 0x2fd07a, 0x3a7ae0][i % 3]); },
  chestL(b) { const n = 8, A = [], B = []; for (let k = 0; k <= n; k++) { const a = k / n * PI, p = [0, Math.sin(a) * 0.26, 0.32 - Math.cos(a) * 0.32]; A.push([-0.48, p[1], p[2]]); B.push([0.48, p[1], p[2]]); } for (let k = 0; k < n; k++) { b.quad(A[k + 1], B[k + 1], B[k], A[k], 0x74502e); b.quad(A[k], B[k], B[k + 1], A[k + 1], 0x3a2614); b.tri([-0.48, 0, 0.32], A[k], A[k + 1], 0x5f3e22); b.tri([0.48, 0, 0.32], B[k + 1], B[k], 0x5f3e22); for (const x of [-0.44, -0.05, 0.34]) { const q = 1.03, f = (p) => [p[1] * q, (p[2] - 0.32) * q + 0.32]; const [y0, z0] = f(A[k]), [y1, z1] = f(A[k + 1]); b.quad([x, y1, z1], [x + 0.1, y1, z1], [x + 0.1, y0, z0], [x, y0, z0], 0x9a8a54); } } b.boxMM(-0.07, -0.12, 0.62, 0.07, 0.06, 0.68, BRASS, 255, BT); },
  safeB(b) { rbox(b, -0.36, 0, -0.34, 0.36, 0.86, 0.3, 0.03, 0x4a5a52); b.boxMM(-0.3, 0.06, 0.2, 0.3, 0.8, 0.31, 0x14181a); for (let i = 0; i < 6; i++) b.boxMM(-0.22 + (i % 3) * 0.16, 0.1 + (i / 3 | 0) * 0.1, 0.26, -0.09 + (i % 3) * 0.16, 0.18 + (i / 3 | 0) * 0.1, 0.32, GOLD); },
  safeL(b) { rbox(b, 0, -0.38, 0, 0.62, 0.38, 0.09, 0.02, 0x5a6a60); b.cyl(0.42, 0.06, 0.09, 0.08, 0.05, 18, BRASS, 255, 'z'); b.boxMM(0.2, -0.12, 0.09, 0.24, 0.12, 0.13, BRASS); },
  mound(b) { const n = 14; for (let i = 0; i < n; i++) { const a = i / n * PI * 2, e = (i + 1) / n * PI * 2, P = (q, r, h) => [Math.cos(q) * r, h, Math.sin(q) * r * 0.85]; b.quad(P(e, 0.62, -0.04), P(a, 0.62, -0.04), P(a, 0.3, 0.17), P(e, 0.3, 0.17), shade(0xe6d5a6, 0.92 + (i % 3) * 0.05)); b.tri([0, 0.24, 0], P(e, 0.3, 0.17), P(a, 0.3, 0.17), 0xeadbb0); } },
};
const cache = {};
export const lootGeo = (k) => { if (!cache[k]) { const b = new GeoBuilder(); LOOT[k](b); cache[k] = b.build(); } return cache[k]; };

// ------------------------------------------------------------------ what swims (nose at +z, about 1 unit long)
function body(b, prof, c, belly, sides = 10) { const G0 = prof.map(([z, w, h, yo = 0]) => Array.from({ length: sides + 1 }, (_, k) => { const a = k / sides * PI * 2; return [Math.cos(a) * w, yo + Math.sin(a) * h, z]; })); patch(G0, (i, j) => { const a = (j + 0.5) / sides; const top = a < 0.5; return [b, typeof c === 'function' ? c(i, a, top) : top ? c : belly, typeof c === 'function' ? 255 : top ? 0 : 255]; }, false, true); }
const fin = (b, p, c) => { for (let i = 1; i < p.length - 1; i++) { b.tri(p[0], p[i], p[i + 1], c, 0); b.tri(p[0], p[i + 1], p[i], c, 0); } };
export const FISH = {
  small(b) { body(b, [[-0.42, 0.012, 0.03], [-0.25, 0.05, 0.11], [0.05, 0.085, 0.19], [0.3, 0.07, 0.15], [0.46, 0.03, 0.05], [0.5, 0.004, 0.01]], 0xffffff, 0xf4f0e0, 8); fin(b, [[0, 0, -0.38], [0, 0.17, -0.6], [0, 0, -0.5], [0, -0.17, -0.6]], 0xffffff); fin(b, [[0, 0.17, 0.12], [0, 0.29, -0.08], [0, 0.1, -0.26]], 0xffffff); for (const s of [-1, 1]) b.sphere(s * 0.058, 0.04, 0.34, 0.012, 0.02, 0.02, 6, 4, 0x101010); },
  grouper(b) { body(b, [[-0.42, 0.03, 0.06], [-0.2, 0.1, 0.15], [0.1, 0.16, 0.22], [0.32, 0.14, 0.18], [0.46, 0.07, 0.08], [0.5, 0.02, 0.02]], (i, a, t) => (((i * 5 + a * 30) | 0) % 3 ? (t ? 0x7a5a42 : 0xb09a80) : 0x5a3f30), 0, 12); fin(b, [[0, 0, -0.38], [0, 0.14, -0.55], [0, -0.14, -0.55]], 0x6a4a36); fin(b, [[0, 0.19, 0.2], [0, 0.3, 0], [0, 0.22, -0.25], [0, 0.1, -0.25]], 0x6a4a36); for (const s of [-1, 1]) { b.sphere(s * 0.12, 0.07, 0.33, 0.02, 0.03, 0.03, 6, 4, 0x101010); fin(b, [[s * 0.14, -0.02, 0.14], [s * 0.3, -0.1, 0.02], [s * 0.14, -0.1, 0.02]], 0x7a5a42); } },
  shark(b) { body(b, [[-0.42, 0.018, 0.025, 0.02], [-0.25, 0.045, 0.06], [0, 0.085, 0.1], [0.22, 0.09, 0.1], [0.38, 0.065, 0.065], [0.47, 0.03, 0.03, 0.012], [0.5, 0.006, 0.006, 0.014]], (i, a, t) => (t || a < 0.56 || a > 0.94 ? 0x5f7078 : 0xdfe4e2), 0, 14); fin(b, [[0, 0.03, -0.38], [0, 0.23, -0.56], [0, 0.04, -0.46], [0, -0.1, -0.52]], 0x54646c); fin(b, [[0, 0.09, 0.1], [0, 0.24, -0.04], [0, 0.09, -0.06]], 0x54646c); for (const s of [-1, 1]) { fin(b, [[s * 0.07, -0.04, 0.2], [s * 0.3, -0.11, 0.02], [s * 0.08, -0.05, 0.06]], 0x54646c); b.sphere(s * 0.063, 0.018, 0.365, 0.005, 0.008, 0.009, 6, 4, 0x050505); for (let k = 0; k < 4; k++) b.boxMM(s > 0 ? 0.084 : -0.092, -0.03, 0.235 + k * 0.016, s > 0 ? 0.092 : -0.084, 0.03, 0.239 + k * 0.016, 0x3a4a50); } for (const [w, z, c] of [[0.045, 0.385, 0x2c2226], [0.034, 0.388, 0xd8dcd8], [0.03, 0.391, 0x1c1214]]) b.boxMM(-w, -0.046, z - 0.05, w, -0.036, z, c, 255, BT); },
  cuda(b) { body(b, [[-0.44, 0.012, 0.02], [-0.2, 0.035, 0.05], [0.15, 0.045, 0.058], [0.35, 0.035, 0.045], [0.5, 0.012, 0.012]], 0x8fa6b3, 0xe4ecee, 10); fin(b, [[0, 0, -0.42], [0, 0.11, -0.55], [0, 0, -0.48], [0, -0.11, -0.55]], 0x3a4a54); fin(b, [[0, 0.05, -0.12], [0, 0.12, -0.22], [0, 0.04, -0.25]], 0x4a5a64); for (const s of [-1, 1]) b.sphere(s * 0.033, 0.015, 0.36, 0.008, 0.013, 0.013, 6, 4, 0x101010); },
  turtle(b) { for (let j = 0; j < 5; j++) for (let i = 0; i < 12; i++) { const P = (q, e) => { const a = q / 12 * PI * 2, k = e / 5 * PI / 2; return [Math.cos(a) * Math.cos(k) * 0.3, Math.sin(k) * 0.16, Math.sin(a) * Math.cos(k) * 0.38]; }; b.quad(P(i + 1, j), P(i, j), P(i, j + 1), P(i + 1, j + 1), (i + j) % 2 ? 0x6a5a34 : 0x4f5a34); } b.cyl(0, -0.05, 0, 0.28, 0.05, 12, 0xd8cc9a, 255, 'y', 0.3); b.sphere(0, 0.03, 0.46, 0.075, 0.07, 0.1, 8, 6, 0x7a7a4a); for (const s of [-1, 1]) { fin(b, [[s * 0.24, 0, 0.22], [s * 0.66, 0.06, 0.02], [s * 0.6, 0.04, -0.08], [s * 0.26, 0, 0.06]], 0x5f6a3f); fin(b, [[s * 0.16, 0, -0.3], [s * 0.34, 0, -0.5], [s * 0.14, 0, -0.4]], 0x5f6a3f); } },
  ray(b) { const c = 0x3a4650, W = [[0, 0.09, 0.42], [0.3, 0.05, 0.2], [0.62, 0.02, -0.08], [0.3, 0.03, -0.2], [0, 0.06, -0.34]]; for (const s of [-1, 1]) { const q = W.map(([x, , z]) => [s * x, 0, z]), up = [0, 0.09, 0.05]; for (let i = 0; i < 4; i++) { const A = q[i], B = q[i + 1]; if (s > 0) { b.tri(up, A, B, c); b.tri([0, -0.06, 0.05], B, A, 0xe8ecec); } else { b.tri(up, B, A, c); b.tri([0, -0.06, 0.05], A, B, 0xe8ecec); } } } pipe(b, [[0, 0.01, -0.3], [0, 0.03, -1.0]], 0.012, 5, c); for (const s of [-1, 1]) fin(b, [[s * 0.05, 0, 0.4], [s * 0.1, 0, 0.53], [s * 0.1, 0, 0.4]], c); },
};
export const fishGeo = (k) => { const n = 'f:' + k; if (!cache[n]) { const b = new GeoBuilder(); FISH[k](b); cache[n] = b.build(); } return cache[n]; };

// ------------------------------------------------------------------ one dive site
const KINDS = { belle: ['wood', { L: 22, W: 3.4, H: 3.9, guns: 0 }], pelican: ['steel', { L: 21, W: 3.1, H: 3.4, house: 0.13, hd: 4.4, floors: 1, masts: [[-0.16, 6.5]] }], liberty: ['steel', { L: 52, W: 6.2, H: 7.4, house: -0.27, hd: 8.5, floors: 2, masts: [[-0.04, 10], [0.2, 9]], broken: true }], garza: ['wood', { L: 28, W: 4.4, H: 5.0, guns: 8 }], thornbury: ['wood', { L: 34, W: 4.9, H: 5.6, guns: 20 }], benito: ['wood', { L: 32, W: 5.2, H: 5.8, guns: 12 }], marquesa: ['wood', { L: 38, W: 5.6, H: 6.4, guns: 24 }] };
export function buildSite(id, low) {
  const seed = id.split('').reduce((a, c) => a * 31 + c.charCodeAt(0), 7) >>> 0, R = rnd(seed), [kind, o] = KINDS[id] || KINDS.garza, H = ground(seed + 5, o.L * 0.58), b = new GeoBuilder(), yaw = R() * 6.28;
  const base = -27.3, cy = Math.cos(yaw), sy = Math.sin(yaw), at = (x, y, z) => [x * cy + z * sy, base + y, -x * sy + z * cy], inv = (x, z) => [x * cy - z * sy, x * sy + z * cy];
  b.push(T(0, base, 0).multiply(RY(yaw))); const W = kind === 'steel' ? steelWreck(b, R, o) : woodWreck(b, R, o); b.pop();
  // growth on and round the wreck, then reefs on the mounds
  const clear = (x, z) => { const [lx, lz] = inv(x, z); return Math.abs(lx) > o.W + 2.2 || Math.abs(lz) > o.L * 0.56; }, thing = (x, z, s) => { const y = H(x, z), c = CORAL[(R() * CORAL.length) | 0], q = R(); if (q < 0.2) brain(b, x, y - 0.1, z, s * 0.55, c); else if (q < 0.4) staghorn(b, x, y, z, s, c, R); else if (q < 0.52) plate(b, x, y, z, s * 0.8, c); else if (q < 0.7) fan(b, x, y, z, s * 1.4, R() * 3, c); else if (q < 0.82) tubes(b, x, y, z, s * 1.2, c, R); else grass(b, x, y - 0.05, z, s * 1.1, R); };
  const N = low ? 90 : 330; for (let i = 0; i < N; i++) { const a = R() * 6.28, r = 7 + Math.pow(R(), 1.15) * 60, x = Math.cos(a) * r, z = Math.sin(a) * r; if (!clear(x, z)) continue; const y = H(x, z), k = R(); if (k < 0.2) rock(b, x, y + 0.2, z, 0.6 + R() * 1.8, 0.5 + R() * 1.3, 0.6 + R() * 1.6, i + 1, 0x77756a, 8, 5); if (k < 0.75 || y > -24) thing(x + R(), z + R(), 0.6 + R() * 0.9); else if (k < 0.87) grass(b, x, y - 0.05, z, 1.2, R); else if (k < 0.93) star(b, x, y + 0.03, z, 0.22 + R() * 0.15, [0xe06a3a, 0xb03a5a, 0xe8b04a][i % 3]); else kelp(b, x, y, z, 4 + R() * 6, R); }
  for (let i = 0; i < (low ? 14 : 40); i++) { const s = W.spots[(R() * W.spots.length) | 0], [x, y, z] = at(s[0] + (R() - 0.5) * 5, s[1] + 0.05, s[2] + (R() - 0.5) * 7), g = H(x, z), yy = Math.max(g, y - 1.2), c = CORAL[(R() * CORAL.length) | 0]; if (R() < 0.5) fan(b, x, yy, z, 0.9, R() * 3, c); else tubes(b, x, yy, z, 0.6, c, R); }
  const geo = b.build(), P = geo.attributes.position.array, C = geo.attributes.col.array, sw = new Float32Array(P.length / 3);
  for (let i = 0; i < sw.length; i++) if (C[i * 4 + 3] === LF) sw[i] = clamp((P[i * 3 + 1] - H(P[i * 3], P[i * 3 + 2])) * 0.45, 0, 1); // rooted at the bottom, free at the tip
  geo.setAttribute('sway', new THREE.BufferAttribute(sw, 1)); const mesh = new THREE.Mesh(geo, seaMat({ sway: true })), bed = new THREE.Mesh(seabed(H, low), seaMat()); mesh.position.set(X0, 0, Z0); mesh.add(bed);
  return { id, seed, H, yaw, at, inv, base, mesh, spots: W.spots, cols: W.cols, kind, o, R };
}
