// Night lights that cost almost nothing: a halo on every street lamp, a pool of light on the ground under it
// (both one draw call for the whole city), and a per-frame list of glows for cars, beacons and anything else.
import * as THREE from './three.js';
import { G } from './game.js';
import { U } from './render.js';

const MAXD = 420;
const BLEND = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
const quadGeo = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };

export class Glow {
  constructor(scene, city) {
    const ultra = G.R.ultra, n = city.lampPos.length / 3;
    const lamps = new THREE.InstancedBufferAttribute(new Float32Array(city.lampPos), 3);
    const g1 = quadGeo(); g1.setAttribute('aP', lamps); g1.instanceCount = n;
    const g2 = quadGeo(); g2.setAttribute('aP', lamps); g2.instanceCount = n;
    const uni = { uNight: U.uNight, uFogFar: U.uFogFar, uRain: U.uRain, uHaze: U.uHaze };
    const halo = new THREE.ShaderMaterial(Object.assign({ uniforms: uni,
      vertexShader: `attribute vec3 aP; uniform float uNight; uniform float uFogFar; uniform float uHaze; varying vec2 vQ; varying float vA;
        void main(){ vQ = position.xy; vec4 c = viewMatrix * vec4(aP, 1.0); float d = -c.z; vA = smoothstep(0.25, 0.7, uNight) * (1.0 - smoothstep(uFogFar * 0.55, uFogFar * 0.95, d)) * smoothstep(0.5, 3.0, d);
          c.xy += position.xy * (0.75 + d * 0.011 + uHaze * 180.0); c.z += 0.5; gl_Position = vA < 0.01 ? vec4(2.0) : projectionMatrix * c; }`,
      fragmentShader: `varying vec2 vQ; varying float vA; void main(){ float r = length(vQ); float k = max(0.0, 1.0 - r); k = k * k * k * 0.42 + smoothstep(0.2, 0.08, r) * 0.9; gl_FragColor = vec4(vec3(1.0, 0.72, 0.42) * k * vA * ${ultra ? '1.6' : '0.75'}, 0.0); }` }, BLEND));
    const pool = new THREE.ShaderMaterial(Object.assign({ uniforms: uni, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      vertexShader: `attribute vec3 aP; uniform float uNight; uniform float uFogFar; varying vec2 vQ; varying float vA;
        void main(){ vQ = position.xy; vec4 c = viewMatrix * vec4(aP.x + position.x * 9.0, 0.19, aP.z - position.y * 9.0, 1.0); float d = -c.z; vA = smoothstep(0.25, 0.8, uNight) * (1.0 - smoothstep(uFogFar * 0.4, uFogFar * 0.85, d))${ultra ? ' * smoothstep(16.0, 60.0, d)' : ''}; gl_Position = vA < 0.01 ? vec4(2.0) : projectionMatrix * c; }`,
      fragmentShader: `varying vec2 vQ; varying float vA; void main(){ float k = max(0.0, 1.0 - dot(vQ, vQ)); gl_FragColor = vec4(vec3(1.0, 0.62, 0.32) * k * k * vA * ${ultra ? '0.075' : '0.26'}, 0.0); }` }, BLEND));
    this.halo = new THREE.Mesh(g1, halo); this.pool = new THREE.Mesh(g2, pool);
    for (const m of [this.halo, this.pool]) { m.frustumCulled = false; m.renderOrder = 4; scene.add(m); }
    // dynamic glows
    this.N = 320;
    this.aP = new THREE.InstancedBufferAttribute(new Float32Array(this.N * 4), 4); this.aC = new THREE.InstancedBufferAttribute(new Float32Array(this.N * 3), 3);
    this.aP.setUsage(THREE.DynamicDrawUsage); this.aC.setUsage(THREE.DynamicDrawUsage);
    const g3 = quadGeo(); g3.setAttribute('aP', this.aP); g3.setAttribute('aC', this.aC); g3.instanceCount = 0;
    this.dyn = new THREE.Mesh(g3, new THREE.ShaderMaterial(Object.assign({ uniforms: {},
      vertexShader: 'attribute vec4 aP; attribute vec3 aC; varying vec2 vQ; varying vec3 vC; void main(){ vQ = position.xy; vC = aC; vec4 c = viewMatrix * vec4(aP.xyz, 1.0); c.xy += position.xy * aP.w * (1.0 - c.z * 0.012); c.z += 0.25; gl_Position = projectionMatrix * c; }',
      fragmentShader: `varying vec2 vQ; varying vec3 vC; void main(){ float r = length(vQ), k = max(0.0, 1.0 - r); gl_FragColor = vec4(vC * (k * k * k * 0.6 + smoothstep(0.3, 0.05, r) * 0.7) * ${ultra ? '1.7' : '0.8'}, 0.0); }` }, BLEND)));
    this.dyn.frustumCulled = false; this.dyn.renderOrder = 4; scene.add(this.dyn);
    this.n = 0;
  }
  // called while the frame is put together; everything added is drawn once
  add(x, y, z, size, r, g, b) {
    if (this.n >= this.N) return;
    const c = G.camera.position, dx = x - c.x, dz = z - c.z;
    if (dx * dx + dz * dz > MAXD * MAXD) return;
    this.aP.setXYZW(this.n, x, y, z, size); this.aC.setXYZ(this.n++, r, g, b);
  }
  flush() {
    const on = U.uNight.value > 0.2 && U.uIndoor.value < 0.6;
    this.halo.visible = this.pool.visible = on;
    this.dyn.geometry.instanceCount = this.n; this.dyn.visible = this.n > 0;
    if (this.n) { this.aP.needsUpdate = this.aC.needsUpdate = true; }
    this.n = 0;
  }
}
