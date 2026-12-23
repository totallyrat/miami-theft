// The "go here" marker: a soft wall of light around the spot, a glow on the ground and a thin beam that fades into the
// sky. One draw call, no depth writes. Every mission, story contact and the tutorial share the geometry and shader.
import * as THREE from './three.js';
import { G } from './game.js';
import { U } from './render.js';

let geo = null;
function build() {
  // aK: 0 the wall, 1 the ground, 2 the beam (a quad that turns to face the camera)
  const p = [], k = [], ix = [], N = 36;
  const v = (x, y, z, t) => { p.push(x, y, z); k.push(t); return k.length - 1; };
  for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); v(c, 0, s, 0); v(c, 1, s, 0); v(c * 1.25, 0, s * 1.25, 1); v(c * 0.02, 0, s * 0.02, 1); }
  for (let i = 0; i < N; i++) { const a = i * 4, b = a + 4; ix.push(a, b, a + 1, b, b + 1, a + 1, a + 2, a + 3, b + 2, b + 2, a + 3, b + 3); }
  const q = [v(-1, 0, 0, 2), v(1, 0, 0, 2), v(1, 1, 0, 2), v(-1, 1, 0, 2)]; ix.push(q[0], q[1], q[2], q[0], q[2], q[3]);
  geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.setAttribute('aK', new THREE.Float32BufferAttribute(k, 1)); geo.setIndex(ix);
}

export function makeMarker(scene, low = 0xff3f9e, high = 0x8b45ff) {
  if (!geo) build();
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime, uA: { value: new THREE.Color(low) }, uB: { value: new THREE.Color(high) }, uBoost: { value: G.R.ultra ? 1.5 : 1.05 } },
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: `attribute float aK; varying float vK; varying vec3 vP; varying float vN;
      void main(){ vK = aK; vP = position; vec4 w;
        if (aK > 1.5) { vec4 c = viewMatrix * modelMatrix * vec4(0.0, position.y * 60.0, 0.0, 1.0); c.x += position.x * (0.1 - c.z * 0.0035); vN = smoothstep(3.0, 16.0, -c.z); gl_Position = projectionMatrix * c; }
        else { vec4 c = viewMatrix * modelMatrix * vec4(position.x, position.y * 1.15, position.z, 1.0); vN = 1.0; gl_Position = projectionMatrix * c; } }`,
    fragmentShader: `uniform float uTime; uniform vec3 uA; uniform vec3 uB; uniform float uBoost; varying float vK; varying vec3 vP; varying float vN;
      void main(){ float a; vec3 c = mix(uA, uB, clamp(vP.y * 1.1, 0.0, 1.0));
        if (vK > 1.5) { float h = 1.0 - vP.y; a = (1.0 - vP.x * vP.x) * h * h * 0.5 * vN; }
        else if (vK > 0.5) { float r = length(vP.xz); a = r < 1.0 ? pow(r, 6.0) * 0.55 + 0.07 : (1.25 - r) * 1.6; float p = fract(uTime * 0.55); a += smoothstep(0.09, 0.0, abs(r - p)) * (1.0 - p) * 0.35; }
        else { float h = 1.0 - vP.y; a = h * h * 0.62 + smoothstep(0.93, 1.0, h) * 0.38; }
        a = clamp(a, 0.0, 1.0); gl_FragColor = vec4(c * uBoost * a, a * 0.7); }`,
  });
  const m = new THREE.Mesh(geo, mat); m.visible = false; m.renderOrder = 5; m.frustumCulled = false; scene.add(m);
  return m;
}
