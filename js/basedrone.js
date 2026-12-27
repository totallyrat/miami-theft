// The Drone Room's recon drone. You sit at the console in the base; the drone climbs out of the lift shaft and
// you fly it anywhere: stick / WASD to fly (relative to the camera), PULL UP / Shift to climb, DIVE / Space to
// sink, look around to turn. The battery lasts a few minutes; F (or the car button) brings you back to the console.
// While it flies the city lives around the drone (traffic and people spawn where it is), nobody sees it online.
import * as THREE from './three.js';
import { G, bus, clamp, smooth, angDiff, how } from './game.js';
import { GeoBuilder, F } from './models.js';
import { MAT } from './render.js';

const BATTERY = 180, SPEED = 22, CLIMB = 9, MAX_ALT = 160;

function droneGeo() {
  const b = new GeoBuilder();
  b.boxMM(-0.28, 0.0, -0.36, 0.28, 0.16, 0.36, 0x1c1d21, F.METAL, { bottom: true });
  b.boxMM(-0.12, -0.1, 0.18, 0.12, 0.0, 0.34, 0x111111, 255, { bottom: true });
  b.boxMM(-0.05, -0.08, 0.34, 0.05, -0.02, 0.36, 0x29f0ff, F.EMIT);
  for (const [x, z] of [[-0.55, -0.55], [0.55, -0.55], [-0.55, 0.55], [0.55, 0.55]]) {
    b.boxMM(Math.min(0, x) - 0.03, 0.06, Math.min(0, z) - 0.03, Math.max(0, x) + 0.03, 0.11, Math.max(0, z) + 0.03, 0x2a2c30);
    b.cyl(x, 0.11, z, 0.06, 0.08, 6, 0x111111);
    b.cyl(x, 0.19, z, 0.34, 0.015, 14, 0x6a6f76, 255, 'y', 0.34);
    b.boxMM(x - 0.03, 0.0, z - 0.03, x + 0.03, 0.04, z + 0.03, z > 0 ? 0x3dff8b : 0xff3b3b, F.EMIT, { bottom: true });
  }
  return b.build();
}

export class BaseDrone {
  constructor(B, onEnd) {
    this.B = B; this.onEnd = onEnd;
    this.mesh = new THREE.Mesh(droneGeo(), MAT.city);
    this.mesh.scale.setScalar(1.6);
    G.R.scene.add(this.mesh);
    this.x = B.x; this.z = B.z; this.y = 0.6; this.vx = this.vz = this.vy = 0;
    this.yaw = G.player.camYaw || 0; this.pitch = 0.25; this.tilt = 0; this.roll = 0;
    this.battery = BATTERY; this.t = 0; this.out = false;
    this.hud = document.createElement('div'); this.hud.id = 'dronehud';
    document.getElementById('hud').appendChild(this.hud);
    G.ui.fade();
    G.ui.toast(how('The stick flies, Up and Down change your height, and the door button lands', '🛸 WASD fly · Shift climb · Space sink · mouse to turn · F to land', '🛸 Left stick flies, right stick turns. {R2} climbs, {L2} sinks. {t} lands'), 5000);
    bus.emit('sound', 'elevator');
  }
  get alt() { return this.y - Math.max(0, G.map.groundY(this.x, this.z)); }
  update(dt, input) {
    this.t += dt;
    if (G.player.state !== 'alive') { this.end(); return; }
    // the first two seconds: straight up out of the shaft
    const rising = this.t < 2;
    const look = G.player._look || { x: 0, y: 0 };
    this.yaw -= look.x || 0;
    this.pitch = clamp(this.pitch + (look.y || 0) * (G.save.data.settings.invertY ? -1 : 1), -0.6, 1.3);
    const mx = rising ? 0 : input.move.x, my = rising ? 0 : input.move.y;
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), rx = -Math.cos(this.yaw), rz = Math.sin(this.yaw);
    const tvx = (fx * my + rx * mx) * SPEED, tvz = (fz * my + rz * mx) * SPEED;
    const up = rising ? 1 : (input.wheelieHeld ? 1 : 0) - (input.stoppieHeld ? 1 : 0);
    this.vx = smooth(this.vx, tvx, 3, dt); this.vz = smooth(this.vz, tvz, 3, dt); this.vy = smooth(this.vy, up * CLIMB, 4, dt);
    let nx = this.x + this.vx * dt, nz = this.z + this.vz * dt, ny = this.y + this.vy * dt;
    // buildings stop it (it slides along walls), the ground and the sky ceiling too
    if (!rising) {
      const out = { x: 0, z: 0, nx: 0, nz: 0, hit: 0 };
      if (G.city.collideCircle(nx, nz, 0.6, ny - 0.8, out)) { nx = out.x; nz = out.z; }
      const g = Math.max(G.map.groundY(nx, nz), -0.5);
      if (ny < g + 0.6) { ny = g + 0.6; this.vy = Math.max(0, this.vy); }
    }
    ny = Math.min(ny, MAX_ALT);
    this.x = nx; this.z = nz; this.y = ny;
    const W = G.map.world || null; void W;
    this.tilt = smooth(this.tilt, -(this.vx * fx + this.vz * fz) / SPEED * 0.35, 6, dt);
    this.roll = smooth(this.roll, (this.vx * rx + this.vz * rz) / SPEED * 0.35, 6, dt);
    this.mesh.position.set(this.x, this.y, this.z);
    this.mesh.rotation.set(this.tilt, this.yaw, this.roll, 'YXZ');
    this.battery -= dt;
    const pct = Math.max(0, Math.round(this.battery / BATTERY * 100));
    const home = Math.hypot(this.x - this.B.x, this.z - this.B.z);
    this.hud.innerHTML = `<b>DRONE</b><span>🔋 ${pct}%</span><span>ALT ${Math.round(this.alt)} m</span><span>${(home / 1000).toFixed(2)} km from base</span><small>${how('Door button', 'F', '{t}')}: back to the console</small>`;
    this.hud.classList.toggle('low', pct < 20);
    if (this.battery <= 0) { G.ui.toast('🔋 Drone battery flat'); this.end(); return; }
    if (input.pressed.enter && this.t > 1) this.end();
    void angDiff;
  }
  camera(dt) {
    const cam = G.camera, d = 4.2;
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    let cx = this.x - Math.sin(this.yaw) * cp * d, cy = this.y + sp * d + 0.6, cz = this.z - Math.cos(this.yaw) * cp * d;
    const g = Math.max(0, G.map.groundY(cx, cz));
    if (this.t > 2 && cy < g + 0.5) cy = g + 0.5;
    cam.position.set(cx, cy, cz);
    cam.lookAt(this.x, this.y + 0.3, this.z);
    if (Math.abs(cam.fov - 70) > 0.5) { cam.fov = smooth(cam.fov, 70, 4, dt || 0.016); cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();
  }
  end() {
    if (this.out) return;
    this.out = true;
    G.R.scene.remove(this.mesh); this.mesh.geometry.dispose();
    this.hud.remove();
    if (this.onEnd) this.onEnd();
  }
}
