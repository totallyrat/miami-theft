// Baked light. The simple version of the whole city (far.js) is drawn once from straight above, as a picture of heights.
// From that the graphics chip works out, for every spot in the city, up to which height it lies in the shadow of
// something: whatever is lower than that (the street, a wall, a car, a person) gets no sun. One look into a picture per
// pixel, so even the weakest level has buildings that throw shadows, and on Ultra the shadows don't stop where the sharp
// ones around you do. The sun moves, so every few seconds a new picture is made, one step a frame, and faded in.
// A second one, made once, holds how much sky each spot sees: alleys and the feet of towers are darker than a square.
// Nothing is downloaded for it.
import * as THREE from './three.js';
import { G } from './game.js';
import { U } from './render.js';
import { WORLD } from './map.js';

const VERT = 'varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
export class BakeLight {
  constructor(far) {
    const R = G.R, r = R.r, gl2 = r.capabilities.isWebGL2, can = gl2 && (r.extensions.has('EXT_color_buffer_float') || r.extensions.has('EXT_color_buffer_half_float')); this.ok = can; U.uBakeK.value.set(0, 0, 4); if (!can) return;
    const big = R.ultra && !R.mobile, W = this.W = big ? 1536 : 1024, H = this.H = big ? 2688 : 1792, x0 = WORLD.minX - 20, z0 = WORLD.minZ - 20, w = WORLD.maxX + 20 - x0, h = WORLD.maxZ + 20 - z0; this.px = w / W; U.uBake.value.set(x0, z0, 1 / w, 1 / h); this.iw = [1 / w, 1 / h];
    const rt = (type, depth) => new THREE.WebGLRenderTarget(W, H, { format: THREE.RedFormat, type, depthBuffer: !!depth, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
    this.h = rt(THREE.HalfFloatType); this.t = [0, 1, 2, 3].map(() => rt(THREE.HalfFloatType)); this.open = rt(THREE.UnsignedByteType);
    const fsq = (frag, uniforms) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false });
    this.cam = new THREE.Camera(); this.sc = new THREE.Scene(); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.sc.add(this.quad);
    // heights, from above (whatever is highest wins)
    const top = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uBake: U.uBake }, vertexShader: 'uniform vec4 uBake; varying float vH; void main(){ vH = position.y; gl_Position = vec4((position.xz - uBake.xy) * uBake.zw * 2.0 - 1.0, 0.5 - position.y / 800.0, 1.0); }', fragmentShader: 'varying float vH; void main(){ gl_FragColor = vec4(vH, 0.0, 0.0, 1.0); }' });
    const s = new THREE.Scene(), g = far.mesh.geometry, was = g.groups.slice(), m = new THREE.Mesh(g, top), sea = new THREE.PlaneGeometry(60000, 60000); sea.rotateX(-Math.PI / 2); sea.translate(0, -2, 0); m.frustumCulled = false; const p = new THREE.Mesh(sea, top); p.frustumCulled = false; s.add(p, m); g.clearGroups(); const deep = rt(THREE.HalfFloatType, true); this.draw(deep, s); for (const k of was) g.addGroup(k.start, k.count, k.materialIndex); sea.dispose(); top.dispose(); { const c = fsq('varying vec2 vUv; uniform sampler2D tA; void main(){ gl_FragColor = texture2D(tA, vUv); }', { tA: { value: deep.texture } }); this.pass(c, this.h); c.dispose(); deep.dispose(); }
    // how much of the sky a spot sees: the highest thing in twelve directions
    this.pass(fsq(`varying vec2 vUv; uniform sampler2D tH; uniform vec2 uM; void main(){ float h = max(texture2D(tH, vUv).r, 0.0), sum = 0.0;
      for (int i = 0; i < 12; i++) { float a = (float(i) + 0.5) * 0.5236, t = 0.0; vec2 d = vec2(cos(a), sin(a)); for (int k = 0; k < 5; k++) { float r = 5.0 * pow(1.9, float(k)); t = max(t, (texture2D(tH, vUv + d * r * uM).r - h) / r); } sum += t * t / (1.0 + t * t); }
      gl_FragColor = vec4(1.0 - sum / 12.0, 0.0, 0.0, 1.0); }`, { tH: { value: this.h.texture }, uM: { value: new THREE.Vector2(...this.iw) } }), this.open);
    // one step: what the spot twice as far towards the sun knows, minus how much lower the sunlight is by here
    this.mat = fsq('varying vec2 vUv; uniform sampler2D tA; uniform vec3 uO; uniform float uFirst; void main(){ float b = texture2D(tA, vUv + uO.xy).r - uO.z; gl_FragColor = vec4(uFirst > 0.5 ? b : max(texture2D(tA, vUv).r, b), 0.0, 0.0, 1.0); }', { tA: { value: null }, uO: { value: new THREE.Vector3() }, uFirst: { value: 0 } });
    this.steps = Math.ceil(Math.log2(1000 / this.px)); U.tOpen.value = this.open.texture; U.uBakeK.value.set(0, 1, this.px); this.dir = new THREE.Vector3(); this.now = [0, 1]; this.job = null; this.fade = 1;
    this.all(); U.tSunA.value = U.tSunB.value = this.t[this.now[1]].texture;
  }
  draw(to, scene) { const r = G.R.r, t = r.getRenderTarget(), ac = r.autoClear, sh = r.shadowMap.autoUpdate; r.autoClear = true; r.shadowMap.autoUpdate = false; r.setRenderTarget(to); r.render(scene, this.cam); r.setRenderTarget(t); r.autoClear = ac; r.shadowMap.autoUpdate = sh; }
  pass(m, to) { this.quad.material = m; this.draw(to, this.sc); }
  start() { const d = U.uSunDir.value, l = Math.hypot(d.x, d.z) || 1e-3, free = [0, 1, 2, 3].filter((i) => !this.now.includes(i)); this.dir.copy(d); this.job = { k: 0, x: d.x / l, z: d.z / l, t: d.y / l, a: free[0], b: free[1] }; }
  step() {
    const j = this.job, u = this.mat.uniforms, s = j.k ? this.px * 2 ** (j.k - 1) : this.px * 1.5; u.tA.value = j.k ? this.t[j.a].texture : this.h.texture; u.uO.value.set(j.x * s * this.iw[0], j.z * s * this.iw[1], j.t * s); u.uFirst.value = j.k ? 0 : 1; this.pass(this.mat, this.t[j.b]); [j.a, j.b] = [j.b, j.a];
    if (++j.k > this.steps) { this.now = [this.now[1], j.a]; U.tSunA.value = this.t[this.now[0]].texture; U.tSunB.value = this.t[this.now[1]].texture; this.fade = 0; this.job = null; }
  }
  all() { this.start(); while (this.job) this.step(); this.fade = 1; }
  update(dt) {
    if (!this.ok) return; const K = U.uBakeK.value, d = U.uSunDir.value, off = this.dir.dot(d); K.y = G.quality.photo || G.quality.shade === false || (G.studio && G.studio.on) ? 0 : 1;
    if (this.job) this.step(); else if (this.fade < 1) this.fade = Math.min(1, this.fade + dt / (off < 0.995 ? 0.6 : 2.5)); else if (off < 0.99996) this.start(); K.x = this.fade;
  }
}
