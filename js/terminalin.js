// Inside Miami International: everything you find when you walk in.
import * as THREE from './three.js';
import { G } from './game.js';
import { MAT } from './render.js';
import { AIRPORT } from './map.js';
import * as K from './inkit.js';

const T = AIRPORT.terminal;
export class Terminal {
  constructor(scene) {
    this.scene = scene; const R = G.city.airportRefs.term;
    this.see = new THREE.Mesh(R.see.build(), K.glassMat()); this.far = new THREE.Mesh(R.far.build(), MAT.city);
    this.see.renderOrder = 3; for (const m of [this.see, this.far]) { m.matrixAutoUpdate = false; scene.add(m); }
  }
  update() {
    const cam = G.camera.position, dx = Math.max(T.x0 - cam.x, 0, cam.x - T.x1), dz = Math.max(-1066 - cam.z, 0, cam.z + 984), d = Math.hypot(dx, dz, Math.max(0, cam.y - 30));
    const near = d < (G.city.low ? 70 : 170), show = d < G.R.q.draw * 1.1 && cam.x < 4500 && !G.player.interior;
    this.see.visible = show && near; this.far.visible = show && !near;
  }
}
