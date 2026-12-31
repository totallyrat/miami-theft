// The Photo Studio's darkroom: lamps you put down yourself, smoke and sparks that stand still, and the last pass over the
// picture (sharpness, colour, grain). On Ultra the lamps are real lights with shadows. Below that they are worked out from
// the depth of the finished picture, so no material in the game has to know about them.
import * as THREE from './three.js';
import { G, clamp } from './game.js';
import { U } from './render.js';

const D2R = Math.PI / 180, _v = new THREE.Vector3(), _w = new THREE.Vector3(), _c = new THREE.Color();
export const dirOf = (o, out) => { const p = (o.pitch || 0) * D2R, y = o.yaw || 0, c = Math.cos(p); return out.set(Math.sin(y) * c, Math.sin(p), Math.cos(y) * c); };
const SAFE = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };

// ---------------------------------------------------------------- lamps on Ultra
const step = (n, l) => { for (const k of l) if (n <= k) return k; return l[l.length - 1]; };
export class Lamps {
  constructor(R) { this.R = R; this.P = []; this.S = []; this.H = []; this.maxH = R.mobile || R.q.perf ? 1 : R.q.photo ? 6 : 3; }
  grow(list, n, f) { while (list.length < n) { const l = f(); this.R.scene.add(l); if (l.target) this.R.scene.add(l.target); list.push(l); } }
  // the number of lights only ever grows in steps: every new number means new shaders, which takes a moment
  update(items) {
    const on = items.filter((i) => i.k === 'light' && !i.off), p = on.filter((i) => i.type === 'point'), s = on.filter((i) => i.type !== 'point'), h = s.filter((i) => i.shadow).slice(0, this.maxH), n = s.filter((i) => !h.includes(i));
    this.grow(this.P, step(p.length, [0, 2, 4, 8, 12, 16]), () => new THREE.PointLight(0xffffff, 0, 20, 2));
    this.grow(this.S, step(n.length, [0, 2, 4, 8]), () => new THREE.SpotLight(0xffffff, 0, 20, 0.5, 0.5, 2));
    this.grow(this.H, step(h.length, [0, 1, 3, 6]), () => { const l = new THREE.SpotLight(0xffffff, 0, 20, 0.5, 0.5, 2); l.castShadow = true; l.shadow.mapSize.set(1024, 1024); l.shadow.camera.near = 0.15; l.shadow.bias = -0.0006; l.shadow.normalBias = 0.02; l.shadow.radius = 2; return l; });
    const put = (l, i) => {
      if (!i) { l.intensity = 0; return; } l.position.set(i.x, i.y, i.z); l.color.set(i.c).convertSRGBToLinear(); l.distance = i.range; l.intensity = i.pow * i.pow * (l.isSpotLight ? 2.2 : 1.7);
      if (l.isSpotLight) { l.angle = clamp(i.angle, 3, 85) * D2R; l.penumbra = clamp(i.soft, 0.02, 1); l.target.position.copy(l.position).add(dirOf(i, _v)); l.target.updateMatrixWorld(); if (l.castShadow) l.shadow.camera.far = Math.max(4, i.range); }
    };
    this.P.forEach((l, k) => put(l, p[k])); this.S.forEach((l, k) => put(l, n[k])); this.H.forEach((l, k) => put(l, h[k]));
  }
  dispose() { for (const l of [...this.P, ...this.S, ...this.H]) { this.R.scene.remove(l); if (l.target) this.R.scene.remove(l.target); if (l.shadow && l.shadow.map) { l.shadow.map.dispose(); l.shadow.map = null; } } this.P = []; this.S = []; this.H = []; }
}

// ---------------------------------------------------------------- what stands around, for paint and glass to mirror
// Ultra (Photo): the scene is photographed all the way round from one spot next to the subject, one side at a time, and
// shiny things near it reflect that picture (realRefl in ultra.js) instead of a made-up skyline
export class Mirror {
  constructor(R) { this.R = R; const n = R.mobile ? 256 : 512, mk = () => new THREE.WebGLCubeRenderTarget(n, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }); this.a = mk(); this.b = mk(); this.cam = new THREE.CubeCamera(0.5, 900, this.b); this.f = 0; this.t = 0; this.at = new THREE.Vector4(); this.h = 1; }
  // p: where from, near: what is closer than this is left out (the subject itself), h: how high over the ground
  aim(p, near, h) { this.next = { x: p.x, y: p.y, z: p.z, near, h }; }
  start() { const q = this.next, c = this.cam, r = this.R.r; if (c.coordinateSystem !== r.coordinateSystem) { c.coordinateSystem = r.coordinateSystem; c.updateCoordinateSystem(); } c.position.set(q.x, q.y, q.z); for (const k of c.children) { k.near = q.near; k.far = 900; k.updateProjectionMatrix(); } c.updateMatrixWorld(true); this.at.set(q.x, q.y, q.z, 46); this.h = q.h; this.n = q.near * 1.06; }
  side() {
    const { R, cam } = this, r = R.r, sky = R.sky, w = sky.position.clone(), auto = r.shadowMap.autoUpdate, t = U.tReal.value, k = U.uReal.value.w; if (this.f === 0) this.start();
    r.shadowMap.autoUpdate = false; U.tReal.value = null; U.uReal.value.w = 0; sky.position.copy(cam.position); this.b.texture.generateMipmaps = this.f === 5; r.setRenderTarget(this.b, this.f); r.render(R.scene, cam.children[this.f]); r.setRenderTarget(null); sky.position.copy(w); r.shadowMap.autoUpdate = auto; U.tReal.value = t; U.uReal.value.w = k;
    this.f = (this.f + 1) % 6; if (this.f === 0) { [this.a, this.b] = [this.b, this.a]; U.tReal.value = this.a.texture; U.uReal.value.copy(this.at); U.uRealH.value = this.h; U.uRealN.value = this.n; }
  }
  update() { // one side every third frame; after a jump somewhere else a whole new round at once
    const q = this.next, a = this.at; if (!q) return; if (this.f === 0 || a.w > 0) { const d = Math.hypot(q.x - a.x, q.y - a.y, q.z - a.z); if (d > 6) { this.all(); return; } } if (++this.t % 3 === 0) this.side();
  }
  all() { if (!this.next) return; this.f = 0; do this.side(); while (this.f); }
  dispose() { U.tReal.value = null; U.uReal.value.set(0, 0, 0, 0); this.a.dispose(); this.b.dispose(); }
}

// the beam you can see in the air, and the lamp itself
const beamGeo = () => { const n = 40, p = [], q = []; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, b = (i + 1) / n * Math.PI * 2; for (const [t, k] of [[a, 0], [b, 0], [b, 1], [a, 0], [b, 1], [a, 1]]) { p.push(Math.cos(t), Math.sin(t), k); q.push(k); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); return g; };
let BG = null;
export function makeBeam() {
  BG = BG || beamGeo();
  const m = new THREE.Mesh(BG, new THREE.ShaderMaterial(Object.assign({ side: THREE.DoubleSide, uniforms: { uC: { value: new THREE.Vector3() }, uR: { value: 1 }, uL: { value: 1 } },
    vertexShader: 'uniform float uR; uniform float uL; varying float vK; varying vec3 vN; varying vec3 vV; void main(){ vK = position.z; vec3 p = vec3(position.xy * uR * (0.02 + position.z * 0.98), position.z * uL); vec4 v = modelViewMatrix * vec4(p, 1.0); vV = -v.xyz; vN = normalMatrix * normalize(vec3(position.xy, -uR / uL)); gl_Position = projectionMatrix * v; }',
    fragmentShader: 'uniform vec3 uC; varying float vK; varying vec3 vN; varying vec3 vV; void main(){ float f = abs(dot(normalize(vN), normalize(vV))); float a = pow(f, 1.6) * (1.0 - vK) * (1.0 - vK) * smoothstep(0.0, 0.02, vK); gl_FragColor = vec4(uC * a, 0.0); }' }, SAFE)));
  m.frustumCulled = false; m.renderOrder = 5; return m;
}
export function setBeam(m, i, lin) {
  const L = Math.min(i.range, 14); m.material.uniforms.uL.value = L; m.material.uniforms.uR.value = Math.tan(clamp(i.angle, 3, 70) * D2R) * L; _c.set(i.c); if (lin) _c.convertSRGBToLinear(); const k = i.beam * (lin ? 0.5 : 0.42) * Math.min(1.6, 0.4 + i.pow * 0.18); m.material.uniforms.uC.value.set(_c.r * k, _c.g * k, _c.b * k);
  m.position.set(i.x, i.y, i.z); m.lookAt(_w.set(i.x, i.y, i.z).add(dirOf(i, _v))); m.visible = !i.off && i.type !== 'point' && i.beam > 0.01;
}

// ---------------------------------------------------------------- smoke, fire, confetti: a moment of it, as long as you like
const rnd = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
const FXN = 260;
export const FXKINDS = { smoke: ['Smoke', 0xb9b4c4], mist: ['Fog on the ground', 0xc9d2e4], fire: ['Fire', 0xff8a2a], boom: ['Explosion', 0xffa040], sparks: ['Sparks', 0xffc060], flash: ['Muzzle flash', 0xffc873], money: ['Money in the air', 0x86b27c], confetti: ['Confetti', 0xff4f9a], splash: ['Splash', 0xd8f0ff], bokeh: ['Floating lights', 0xff7ad0], fireworks: ['Fireworks', 0xff5fae], dust: ['Dust', 0xd8c09a] };
// one particle: where it is (own metres), how big, colour, alpha, glow (0 = it covers, 1 = it only adds light), turn, shape (0 soft, 1 card, 2 streak)
const RULES = {
  smoke: [130, (r, t, o, T) => { const l = (r[0] + t * 1.0) % 1, a = r[1] * 6.283; o.p = [Math.cos(a) * (0.12 + l * 0.7) * r[2] + l * l * 0.7, l * 3.4, Math.sin(a) * (0.12 + l * 0.7) * r[2]]; o.s = 0.17 + l * 0.85; o.a = 0.62 * Math.min(1, l * 8) * Math.pow(1 - l, 1.1); o.g = 0; o.v = 0.62 + r[3] * 0.45; }],
  mist: [80, (r, t, o) => { const a = r[1] * 6.283 + t * 0.6, q = Math.sqrt(r[2]) * 5; o.p = [Math.cos(a) * q, 0.15 + r[3] * 0.4, Math.sin(a) * q]; o.s = 1.1 + r[0] * 1.3; o.a = 0.13 * (1 - q / 6.2); o.g = 0; o.v = 1; }],
  fire: [110, (r, t, o) => { const l = (r[0] + t * 2.0) % 1, a = r[1] * 6.283, w = 0.34 * (1 - l * 0.75); o.p = [Math.cos(a) * w * r[2] + Math.sin(l * 7 + r[3] * 9) * 0.05, l * 1.5 * (0.6 + r[3] * 0.6), Math.sin(a) * w * r[2]]; o.s = (0.3 - l * 0.2) * (0.7 + r[3] * 0.6); o.a = 0.5 * Math.min(1, l * 9) * (1 - l); o.g = 0.94; o.h = l * 0.55; o.v = 1.5; if (r[3] > 0.86) { o.p[1] *= 1.7; o.s = 0.014; o.a = 1; o.g = 1; o.v = 2; } }],
  boom: [230, (r, t, o, T, i) => { const e = 1 - Math.pow(1 - t, 3), a = r[1] * 6.283, b = Math.acos(1 - 1.35 * r[2]); if (i < 150) { const d = e * (1.2 + r[0] * 1.5) * (0.35 + 0.65 * Math.cbrt(r[3])), hot = r[4] * 0.6 + t; o.p = [Math.cos(a) * Math.sin(b) * d, Math.max(0.1, Math.cos(b) * d + 0.3 + t * 0.8), Math.sin(a) * Math.sin(b) * d]; o.s = 0.45 + e * (0.5 + r[4] * 0.55); const cool = clamp((hot - 0.45) * 2.2, 0, 1); o.g = 1 - cool; o.a = (0.55 - cool * 0.12) * (1 - Math.max(0, t - 0.7) * 2.6); o.h = Math.min(0.6, hot * 0.5); o.v = cool > 0.5 ? 0.24 : 1.7 - cool; o.dark = cool; } else { const d = e * (3 + r[0] * 4.5); o.p = [Math.cos(a) * Math.sin(b) * d, Math.max(0.03, Math.cos(b) * d + 0.3 - t * t * 2.2 * r[3]), Math.sin(a) * Math.sin(b) * d]; o.s = 0.03 + r[3] * 0.03; o.k = 2; o.d = [Math.cos(a) * Math.sin(b), Math.cos(b) - t * 0.8, Math.sin(a) * Math.sin(b)]; o.len = 0.24 * (1 - t * 0.6); o.a = 1 - t * 0.8; o.g = 1; o.v = 2; } }],
  sparks: [130, (r, t, o) => { const l = (r[0] * 0.8 + t) % 1, a = (r[1] - 0.5) * 1.5, b = (r[2] - 0.5) * 1.3, v = 2.2 + r[3] * 3.2; o.p = [Math.sin(a) * v * l * 0.6, Math.sin(b + 0.5) * v * l * 0.6 - l * l * 2.0, Math.cos(a) * v * l * 0.6]; o.d = [Math.sin(a) * v, Math.sin(b + 0.5) * v - 6 * l, Math.cos(a) * v]; o.k = 2; o.s = 0.0085; o.len = 0.05 + 0.13 * (1 - l) * r[3]; o.a = Math.pow(1 - l, 0.7); o.g = 1; o.h = l * 0.35; o.v = 2.2; }],
  flash: [26, (r, t, o, T, i) => { if (i < 5) { o.p = [0, 0, 0.05 + i * 0.05]; o.s = 0.17 - i * 0.022; o.a = 0.9; } else { const a = i * 2.399, q = 0.06 + r[0] * 0.12; o.p = [Math.cos(a) * q * 0.5, Math.sin(a) * q * 0.5, 0.06 + r[1] * 0.3]; o.d = [Math.cos(a), Math.sin(a), 1.8 + r[2]]; o.k = 2; o.len = 0.1 + r[3] * 0.14; o.s = 0.022; o.a = 0.9; } o.g = 1; o.v = 2.3; }],
  money: [90, (r, t, o) => { const l = (r[0] + t * 0.6) % 1, a = r[1] * 6.283, q = Math.sqrt(r[2]) * 2.1; o.p = [Math.cos(a) * q + Math.sin(l * 9 + r[3] * 9) * 0.18, 3.4 * (1 - l) + 0.02, Math.sin(a) * q]; o.k = 1; o.s = 0.078; o.t = [r[3] * 6 + l * 7, r[4] * 6 + l * 4, r[1] * 6]; o.a = 1; o.g = 0; o.v = 1; }],
  confetti: [240, (r, t, o, T, i) => { const l = (r[0] + t * 0.6) % 1, a = r[1] * 6.283, q = Math.sqrt(r[2]) * 2.4; o.p = [Math.cos(a) * q + Math.sin(l * 11 + r[3] * 9) * 0.1, 3.6 * (1 - l) + 0.02, Math.sin(a) * q]; o.k = 3; o.s = 0.026 + r[4] * 0.018; o.t = [r[3] * 6 + l * 14, r[4] * 6 + l * 9, r[1] * 6]; o.a = 1; o.g = 0; o.v = 1; o.pick = i % 5; }],
  splash: [150, (r, t, o) => { const a = r[1] * 6.283, v = 1.4 + r[2] * 1.8, u = 2.4 + r[3] * 3, s = t * 0.85 + r[0] * 0.12, y = u * s - 4.9 * s * s; o.p = [Math.cos(a) * v * s, Math.max(0.01, y), Math.sin(a) * v * s]; if (r[4] < 0.35) { o.s = 0.1 + s * 0.4; o.a = 0.24 * (1 - t); } else { o.s = 0.016 + r[4] * 0.024; o.a = 0.85; } o.g = 0.35; o.v = 1.15; }],
  bokeh: [46, (r, t, o) => { const a = r[1] * 6.283 + t * 0.8, q = 0.6 + Math.sqrt(r[2]) * 3.4; o.p = [Math.cos(a) * q, 0.2 + r[3] * 2.8 + Math.sin(t * 6 + r[0] * 9) * 0.1, Math.sin(a) * q]; o.s = 0.03 + r[0] * 0.07; o.a = 0.35 + r[4] * 0.5; o.g = 1; o.v = 1.2; o.k = 4; }],
  fireworks: [240, (r, t, o, T, i) => { const b0 = Math.floor(i / 80), e = 1 - Math.pow(1 - clamp(t * 1.25 - b0 * 0.12, 0, 1), 3), a = r[1] * 6.283, b = Math.acos(1 - 2 * r[2]), d = e * (2.6 + r[0] * 0.5); const c = [[0, 9, 0], [-4.2, 7.2, -1.5], [4, 7.6, 1.5]][b0]; o.d = [Math.cos(a) * Math.sin(b), Math.cos(b) - t * 0.4, Math.sin(a) * Math.sin(b)]; o.p = [c[0] + o.d[0] * d, c[1] + o.d[1] * d - t * t * 0.8, c[2] + o.d[2] * d]; o.k = 2; o.len = 0.22 * (1.15 - t); o.s = 0.02; o.a = clamp(e * 9, 0, 1) * (1 - Math.max(0, t - 0.55) * 1.9); o.g = 1; o.v = 2; o.pick = b0; }],
  dust: [60, (r, t, o) => { const l = clamp(r[0] * 0.5 + t * 0.6, 0, 1), a = r[1] * 6.283; o.p = [Math.cos(a) * l * 1.3 * r[2], 0.1 + l * 0.7 * r[3], Math.sin(a) * l * 1.3 * r[2] - l * 1.2]; o.s = 0.2 + l * 0.7; o.a = 0.3 * (1 - l) * Math.min(1, l * 6 + 0.2); o.g = 0; o.v = 0.95; }],
};
const PAPER = [0xff4f9a, 0xffd23f, 0x35c6e0, 0x8b5cff, 0xf6f3ec], ROCKET = [0xff5fae, 0x53d8ff, 0xffd23f];
let FM = null;
function fxMat(lin) {
  return FM || (FM = new THREE.ShaderMaterial(Object.assign({ side: THREE.DoubleSide, uniforms: { uDay: { value: 1 } },
    vertexShader: `attribute vec4 aP; attribute vec4 aC; attribute vec4 aT; attribute float aK; varying vec2 vQ; varying vec4 vC; varying float vK; varying float vG; varying float vS;
      mat3 rx(float a){ float c = cos(a), s = sin(a); return mat3(1.,0.,0., 0.,c,s, 0.,-s,c); } mat3 ry(float a){ float c = cos(a), s = sin(a); return mat3(c,0.,-s, 0.,1.,0., s,0.,c); }
      void main(){ vQ = position.xy; vC = aC; vK = aK; vS = aT.x; vG = aK == 2.0 ? 1.0 : aT.w; vec4 w = modelMatrix * vec4(aP.xyz, 1.0); float sc = length(modelMatrix[1].xyz), s = aP.w * sc; vec4 v;
        if (aK == 1.0 || aK == 3.0) { vec3 q = ry(aT.y) * rx(aT.x) * vec3(position.x * s, position.y * s * (aK == 1.0 ? 0.43 : 0.7), 0.0); v = viewMatrix * (w + vec4(q, 0.0)); }
        else if (aK == 2.0) { v = viewMatrix * w; vec3 d = (viewMatrix * vec4(normalize((modelMatrix * vec4(aT.xyz + 1e-5, 0.0)).xyz), 0.0)).xyz; vec2 a = length(d.xy) > 1e-3 ? normalize(d.xy) : vec2(0.0, 1.0); v.xyz += d * position.y * aT.w; v.xy += vec2(a.y, -a.x) * position.x * s; }
        else { v = viewMatrix * w; v.xy += position.xy * s; }
        gl_Position = projectionMatrix * v; }`,
    fragmentShader: `uniform float uDay; varying vec2 vQ; varying vec4 vC; varying float vK; varying float vG; varying float vS;
      float hs(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 4375.85); } float no(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hs(i), hs(i + vec2(1.0, 0.0)), f.x), mix(hs(i + vec2(0.0, 1.0)), hs(i + vec2(1.0)), f.x), f.y); }
      void main(){ float r = length(vQ), a; vec3 c = vC.rgb;
        if (vK == 1.0) { a = 1.0; vec2 q = abs(vQ); if (q.x > 0.93 || q.y > 0.86) c *= 0.72; else if (length(vQ * vec2(2.2, 1.0)) < 0.55) c = mix(c, vec3(0.93, 0.9, 0.8), 0.55); if (abs(vQ.x - 0.62) < 0.07) c *= 0.8; if (!gl_FrontFacing) c *= 0.86; c *= uDay; }
        else if (vK == 3.0) { a = 1.0; c *= gl_FrontFacing ? uDay : uDay * 0.78; }
        else if (vK == 2.0) { a = max(0.0, 1.0 - abs(vQ.x)) * smoothstep(1.0, 0.2, abs(vQ.y)); }
        else if (vK == 4.0) { a = smoothstep(1.0, 0.86, r) * (0.55 + 0.45 * smoothstep(0.5, 0.95, r)); }
        else { vec2 q = vQ + vS * 7.3; float n = no(q * 2.1) * 0.6 + no(q * 4.7) * 0.28 + no(q * 9.5) * 0.12; a = max(0.0, 1.0 - r); a = a * a * (3.0 - 2.0 * a); a *= mix(smoothstep(0.24, 0.66, n + (1.0 - r) * 0.12), 1.0, vG * 0.5); c *= mix(uDay * (0.74 + 0.3 * n + 0.22 * vQ.y), 0.8 + 0.4 * n, vG); }
        a *= vC.a; ${lin ? 'c = pow(max(c, 0.0), vec3(2.2));' : ''} gl_FragColor = vec4(c * a, a * (1.0 - vG)); if (a < 0.003) discard; }` }, SAFE)));
}
export function makeFx(lin) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  for (const [n, s] of [['aP', 4], ['aC', 4], ['aT', 4], ['aK', 1]]) g.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(FXN * s), s));
  const m = new THREE.Mesh(g, fxMat(lin)); m.frustumCulled = false; m.renderOrder = 6; return m;
}
const _r = [0, 0, 0, 0, 0], HOT = new THREE.Color(0xfff0b0), RED = new THREE.Color(0xd83a10), _a = new THREE.Color();
export function setFx(m, i, t) {
  const R = RULES[i.kind] || RULES.smoke, g = m.geometry, n = Math.min(FXN, Math.max(1, Math.round(R[0] * (i.n === undefined ? 1 : i.n)))), P = g.attributes.aP.array, C = g.attributes.aC.array, T = g.attributes.aT.array, K = g.attributes.aK.array; _c.set(i.c);
  for (let j = 0; j < n; j++) {
    for (let k = 0; k < 5; k++) _r[k] = rnd(j + 1 + (i.seed || 0) * 37, k + 1); const o = { p: [0, 0, 0], s: 0.1, a: 1, g: 0, k: 0, v: 1 }; R[1](_r, t, o, t, j);
    _a.copy(_c); if (o.pick !== undefined) { _a.set(i.kind === 'confetti' ? (o.pick ? PAPER[o.pick] : i.c) : (o.pick ? ROCKET[o.pick] : i.c)); } if (o.h !== undefined) { if (o.h < 0.22) _a.lerp(HOT, 0.75 - o.h * 3.4); else _a.lerp(RED, (o.h - 0.22) * 2); } if (o.dark) _a.lerp(HOT.clone().setRGB(0.5, 0.46, 0.46), o.dark);
    P.set([o.p[0], o.p[1], o.p[2], o.s], j * 4); C.set([_a.r * o.v, _a.g * o.v, _a.b * o.v, Math.max(0, o.a) * (i.a === undefined ? 1 : i.a)], j * 4); K[j] = o.k;
    if (o.k === 2) T.set([o.d[0], o.d[1], o.d[2], o.len * (i.s || 1)], j * 4); else if (o.t) T.set([o.t[0], o.t[1], 0, 0], j * 4); else T.set([_r[4] * 9, 0, 0, o.g], j * 4);
  }
  g.instanceCount = n; for (const k in g.attributes) if (k !== 'position') g.attributes[k].needsUpdate = true; m.material.uniforms.uDay.value = 1 - 0.72 * U.uNight.value * (1 - U.uIndoor.value * 0.7);
}

// ---------------------------------------------------------------- the last pass
export const LOOK0 = { exp: 0, con: 0, sat: 0, warm: 0, tint: 0, fade: 0, tone: 0, lo: '#5a2bff', hi: '#ff5fae', vig: 0, grain: 0, ca: 0, sharp: 0, soft: 0, dof: 0, focus: 5, bloom: 1, sun: 1, amb: 1 };
const VS = 'varying vec2 vU; void main(){ vU = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }', MAXL = 8;
const Z = 'uniform sampler2D tD; uniform vec4 uP; float zAt(vec2 u){ float d = texture2D(tD, u).x; return uP.z * uP.w / (uP.w - d * (uP.w - uP.z)); }';
export class Develop {
  constructor(R) {
    this.R = R; const r = R.r; this.gl2 = r.capabilities.isWebGL2; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.sc = new THREE.Scene(); this.q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.q.frustumCulled = false; this.sc.add(this.q); this.size = new THREE.Vector2(); this.rts = {};
    const mat = (uniforms, fragmentShader) => new THREE.ShaderMaterial({ uniforms, vertexShader: VS, fragmentShader, depthTest: false, depthWrite: false }), vec = (n) => Array.from({ length: n }, () => new THREE.Vector4());
    this.P = new THREE.Vector4();
    this.mL = mat({ tC: { value: null }, tD: { value: null }, uP: { value: this.P }, uPx: { value: new THREE.Vector2() }, uN: { value: 0 }, uLP: { value: vec(MAXL) }, uLD: { value: vec(MAXL) }, uLC: { value: vec(MAXL) } }, `varying vec2 vU; uniform sampler2D tC; uniform vec2 uPx; uniform int uN; uniform vec4 uLP[${MAXL}]; uniform vec4 uLD[${MAXL}]; uniform vec4 uLC[${MAXL}]; ${Z}
      vec3 at(vec2 u){ float z = zAt(u); return vec3((u * 2.0 - 1.0) * uP.xy * z, -z); }
      void main(){ vec3 c = texture2D(tC, vU).rgb, p = at(vU); if (-p.z > uP.w * 0.98) { gl_FragColor = vec4(c, 1.0); return; }
        vec3 a = at(vU + vec2(uPx.x, 0.0)) - p, b = p - at(vU - vec2(uPx.x, 0.0)), d = at(vU + vec2(0.0, uPx.y)) - p, e = p - at(vU - vec2(0.0, uPx.y)); vec3 X = abs(a.z) < abs(b.z) ? a : b, Y = abs(d.z) < abs(e.z) ? d : e, n = normalize(cross(X, Y)), L = vec3(0.0);
        for (int i = 0; i < ${MAXL}; i++) { if (i >= uN) break; vec3 l = uLP[i].xyz - p; float q = length(l), f = clamp(1.0 - pow(q / uLP[i].w, 4.0), 0.0, 1.0); l /= q; float k = f * f / (0.12 + q * q) * clamp(dot(n, l) * 0.9 + 0.1, 0.0, 1.0); if (uLD[i].w > -1.5) k *= smoothstep(uLD[i].w, uLC[i].w, dot(-l, uLD[i].xyz)); L += uLC[i].rgb * k; }
        float g = dot(c, vec3(0.3, 0.55, 0.15)); vec3 al = c / max(0.12, max(c.r, max(c.g, c.b))) * mix(0.35, 0.9, smoothstep(0.0, 0.35, g)); vec3 o = c + al * L * (1.0 - c * 0.45); o = min(o, vec3(0.75)) + (1.0 - exp(-max(o - 0.75, 0.0) * 2.4)) * 0.25; gl_FragColor = vec4(o, 1.0); }`);
    this.mD = mat({ tC: { value: null }, tD: { value: null }, uP: { value: this.P }, uPx: { value: new THREE.Vector2() }, uF: { value: 5 }, uA: { value: 0 }, uM: { value: 12 } }, `varying vec2 vU; uniform sampler2D tC; uniform vec2 uPx; uniform float uF; uniform float uA; uniform float uM; ${Z}
      float coc(float z){ return clamp(abs(1.0 / uF - 1.0 / z) * uF * uA, 0.0, 1.0) * uM; }
      void main(){ float z0 = zAt(vU), c0 = coc(z0); vec3 s = texture2D(tC, vU).rgb; float tot = 1.0, a = 0.0, r = 0.6; vec3 col = s;
        for (int i = 0; i < ${R.mobile ? 44 : 110}; i++) { a += 2.39996; r = sqrt((float(i) + 0.5) / ${R.mobile ? '44.0' : '110.0'}) * uM; vec2 u = vU + vec2(cos(a), sin(a)) * uPx * r; vec3 t = texture2D(tC, u).rgb; float z = zAt(u), k = coc(z); if (z > z0) k = min(k, c0 * 2.0); float m = smoothstep(r - 1.0, r + 1.0, k), h = 1.0 + 3.0 * pow(max(t.r, max(t.g, t.b)), 6.0); col += mix(col / tot, t, m) * h; tot += h; }
        gl_FragColor = vec4(col / tot, 1.0); }`);
    this.mG = mat({ tC: { value: null }, uPx: { value: new THREE.Vector2() }, uA: { value: new THREE.Vector4() }, uB: { value: new THREE.Vector4() }, uC: { value: new THREE.Vector4() }, uD: { value: new THREE.Vector4() }, uLo: { value: new THREE.Color() }, uHi: { value: new THREE.Color() }, uS: { value: 0 }, uR: { value: 1 } }, `varying vec2 vU; uniform sampler2D tC; uniform vec2 uPx; uniform vec4 uA; uniform vec4 uB; uniform vec4 uC; uniform vec4 uD; uniform vec3 uLo; uniform vec3 uHi; uniform float uS; uniform float uR;
      float h(vec2 p){ p = fract(p * vec2(443.897, 441.423)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x); }
      void main(){ vec2 q = vU - 0.5; vec3 c = texture2D(tC, vU).rgb; if (uC.y > 0.001) { vec2 o = q * dot(q, q) * uC.y * 0.05; c.r = texture2D(tC, vU + o).r; c.b = texture2D(tC, vU - o).b; }
        if (uC.z > 0.001) { vec3 b = (texture2D(tC, vU + vec2(uPx.x, 0.0)).rgb + texture2D(tC, vU - vec2(uPx.x, 0.0)).rgb + texture2D(tC, vU + vec2(0.0, uPx.y)).rgb + texture2D(tC, vU - vec2(0.0, uPx.y)).rgb) * 0.25; c = max(c + (c - b) * uC.z * 1.6, 0.0); }
        if (uC.w > 0.001) { vec3 b = vec3(0.0); for (int i = 0; i < 12; i++) { float a = float(i) * 2.39996, r = sqrt(float(i) + 0.5) * 0.0042; b += texture2D(tC, vU + vec2(cos(a), sin(a) * uR) * r).rgb; } b /= 12.0; c = mix(c, 1.0 - (1.0 - c) * (1.0 - b * 0.6), uC.w); }
        vec3 l = pow(max(c, 0.0), vec3(2.2)) * exp2(uA.x) * vec3(1.0 + uB.x * 0.32, 1.0 - uB.y * 0.16, 1.0 - uB.x * 0.34); l = l / (1.0 + max(l - 0.8, 0.0) * 0.55); c = pow(l, vec3(1.0 / 2.2));
        c = (c - 0.44) * (1.0 + uA.y) + 0.44; float g = dot(c, vec3(0.299, 0.587, 0.114)); c = mix(vec3(g), c, 1.0 + uA.z); c = mix(c, c * mix(uLo * 1.55, uHi * 1.35, smoothstep(0.1, 0.8, g)) + uLo * 0.1 * (1.0 - g), uB.w); c = mix(c, c * 0.78 + 0.13, uB.z);
        float d = length(q * vec2(uD.x, 1.0)) * 1.32; c *= 1.0 - uC.x * smoothstep(0.35, 1.15, d); c += (h(vU * 91.7 + uS) - 0.5) * uD.y * 0.2 * (1.0 - g * 0.5); gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0); }`);
  }
  rt(name, o) { const s = this.size; let t = this.rts[name]; if (!t) { t = this.rts[name] = new THREE.WebGLRenderTarget(s.x, s.y, Object.assign({ depthBuffer: false, type: THREE.HalfFloatType }, o)); if (o && o.depth) { t.depthTexture = new THREE.DepthTexture(s.x, s.y, THREE.UnsignedIntType); t.depthTexture.minFilter = t.depthTexture.magFilter = THREE.NearestFilter; } } if (t.width !== s.x || t.height !== s.y) t.setSize(s.x, s.y); return t; }
  graded(L) { return !!(L.exp || L.con || L.sat || L.warm || L.tint || L.fade || L.tone || L.vig || L.grain || L.ca || L.sharp || L.soft); }
  pass(m, out) { this.q.material = m; const r = this.R.r; r.setRenderTarget(out); r.render(this.sc, this.cam); }
  // draws the whole picture (render.js hands over to this while the studio is open)
  render(scene, cam, S) {
    const R = this.R, r = R.r, fx = R.fx, L = S.look, lights = fx ? 0 : this.lightsIn(S, cam), dof = this.gl2 && L.dof > 0.005, grade = this.graded(L); r.getDrawingBufferSize(this.size);
    if (!dof && !grade && !lights) { if (fx) { fx.out = null; fx.render(scene, cam); } else { r.setRenderTarget(null); r.render(scene, cam); } return; }
    let c, d; const pe = cam.projectionMatrix.elements; this.P.set(1 / pe[0], 1 / pe[5], cam.near, cam.far);
    if (fx) { fx.out = this.rt('c'); fx.render(scene, cam); fx.out = null; c = this.rts.c.texture; d = fx.rt.depthTexture; }
    else if (this.gl2) { const t = this.rt('s', { depthBuffer: true, samples: R.q.aa || R.mobile === false ? 4 : 0, depth: 1 }); r.setRenderTarget(t); const pr = r.properties.get(t); pr.__ignoreDepthValues = false; r.render(scene, cam); r.setRenderTarget(null); c = t.texture; d = t.depthTexture; }
    else { const t = this.rt('o', { depthBuffer: true, type: THREE.UnsignedByteType }); r.setRenderTarget(t); r.render(scene, cam); c = t.texture; }
    const px = [1 / this.size.x, 1 / this.size.y];
    if (lights && d) { const u = this.mL.uniforms; u.tC.value = c; u.tD.value = d; u.uPx.value.set(...px); u.uN.value = lights; const o = dof || grade ? this.rt('l') : null; this.pass(this.mL, o); if (!o) return; c = o.texture; }
    if (dof) { const u = this.mD.uniforms; u.tC.value = c; u.tD.value = d; u.uPx.value.set(...px); u.uF.value = Math.max(0.2, S.focusNow()); u.uA.value = L.dof * 2.2; u.uM.value = clamp(this.size.y * (0.008 + 0.02 * L.dof), 3, 90); const o = grade ? this.rt('d') : null; this.pass(this.mD, o); if (!o) return; c = o.texture; }
    const u = this.mG.uniforms; u.tC.value = c; u.uPx.value.set(...px); u.uA.value.set(L.exp, L.con, L.sat, 0); u.uB.value.set(L.warm, L.tint, L.fade, L.tone); u.uC.value.set(L.vig, L.ca, L.sharp, L.soft); u.uD.value.set(this.size.x / this.size.y * 0.62, L.grain, 0, 0); u.uLo.value.set(L.lo); u.uHi.value.set(L.hi); u.uR.value = this.size.x / this.size.y; u.uS.value = L.grain ? Math.random() * 7 : 0; this.pass(this.mG, null);
  }
  lightsIn(S, cam) {
    if (!this.gl2) return 0; const u = this.mL.uniforms; let n = 0; cam.updateMatrixWorld();
    for (const i of S.items.concat(S.beacons())) { if (i.k !== 'light' || i.off || !i.pow || n >= MAXL) continue; _v.set(i.x, i.y, i.z).applyMatrix4(cam.matrixWorldInverse); u.uLP.value[n].set(_v.x, _v.y, _v.z, i.range); dirOf(i, _v).transformDirection(cam.matrixWorldInverse); const sp = i.type !== 'point', a = clamp(i.angle, 3, 85) * D2R; u.uLD.value[n].set(_v.x, _v.y, _v.z, sp ? Math.cos(a) : -2); _c.set(i.c); const k = i.pow * i.pow * (sp ? 1.5 : 1.0); u.uLC.value[n].set(_c.r * k, _c.g * k, _c.b * k, Math.cos(a * (1 - clamp(i.soft, 0.03, 1))) + 1e-4); n++; }
    return n;
  }
  dispose() { for (const k in this.rts) { const t = this.rts[k]; if (t.depthTexture) t.depthTexture.dispose(); t.dispose(); } this.rts = {}; for (const m of [this.mL, this.mD, this.mG]) m.dispose(); this.q.geometry.dispose(); }
}
export const freeFx = () => { if (FM) { FM.dispose(); FM = null; } if (BG) { BG.dispose(); BG = null; } };
