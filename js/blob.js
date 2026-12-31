// Soft contact shadows for the lower graphics levels (Ultra has real ones): one draw call of dark, blurry patches
// under cars and people, so nothing looks like it floats.
import * as THREE from './three.js';
import { G } from './game.js';
import { U } from './render.js';

const CAP = 140, _m = new THREE.Matrix4(), _s = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _k = new THREE.Vector3();
export class Blobs {
  constructor(scene) {
    const g = new THREE.PlaneGeometry(2, 2); g.rotateX(-Math.PI / 2);
    const m = new THREE.ShaderMaterial({
      uniforms: { uNight: U.uNight, uCloud: U.uCloud }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
      vertexShader: `varying vec2 vU; void main() { vU = position.xz; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); w.xyz += normalize(cameraPosition - w.xyz) * 0.03; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `varying vec2 vU; uniform float uNight; uniform float uCloud;
        void main() { vec2 a = max(abs(vU) - 0.5, 0.0) * 2.0; float d = 1.0 - smoothstep(0.0, 1.0, length(a)); gl_FragColor = vec4(0.02, 0.015, 0.05, d * (0.5 - 0.14 * uNight - 0.08 * uCloud)); }`,
    });
    this.mesh = new THREE.InstancedMesh(g, m, CAP); this.mesh.frustumCulled = false; this.mesh.renderOrder = 2; this.mesh.count = 0; this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(this.mesh);
  }
  update(chars) {
    const M = this.mesh, cam = G.camera.position, far = Math.min(90, G.quality.lodDist * 1.2), f2 = far * far, c2 = 45 * 45; let n = 0;
    const S = G.studio && G.studio.on ? G.studio : null, cars = S ? G.vehicles.list.filter((v) => S.shows(v)).concat(S.cars().filter((v) => v.y < G.map.groundY(v.x, v.z, v.y + 1) + 0.3)) : G.vehicles.list;
    for (const v of cars) {
      if (n >= CAP) break; const dx = v.x - cam.x, dz = v.z - cam.z, d = v.def; if (dx * dx + dz * dz > f2 || v.removed || d.kind === 'boat' || v.grounded === false || (d.kind === 'heli' && v.y > 0.5)) continue;
      const bike = d.kind === 'bike', w = bike ? 0.34 : d.wid / 2 + 0.12, l = d.len / 2 + (bike ? 0 : 0.12);
      _e.set(v.pitch || 0, v.yaw, bike ? 0 : v.roll || 0, 'YXZ'); M.setMatrixAt(n++, _m.compose(_p.set(v.x, v.y + 0.03, v.z), _q.setFromEuler(_e), _k.set(w * 1.12, 1, l * 1.06)));
    }
    for (const c of chars) {
      if (n >= CAP) break; const dx = c.x - cam.x, dz = c.z - cam.z; if (c.hidden || c.vehicle || c.swimming || c.rag || c.ridingAt && c.ridingAt[2] >= G.frame - 1 || dx * dx + dz * dz > c2) continue;
      const y = c.grounded === false ? null : c.y; if (y === null) continue;
      M.setMatrixAt(n++, _s.makeScale(0.36, 1, 0.36).setPosition(c.x, y + 0.025, c.z));
    }
    M.count = n; if (n) M.instanceMatrix.needsUpdate = true;
  }
}
