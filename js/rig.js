// Things that move and have people standing on them: the window cleaners' lift on Equalix Tower, the cars of a train.
// A rig has a deck plan like the boats do (decks.js: floors and walls in its own coordinates), so everybody aboard walks,
// aims and takes cover in the rig's frame and it carries them along. Whoever owns the rig moves it, then calls place().
import * as THREE from './three.js';
import { G, angDiff } from './game.js';
import { world } from './decks.js';

const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1);

export class Rig {
  // o: { plan: { floors, walls }, len, wid, mesh, name }
  constructor(o) {
    Object.assign(this, { kind: 'rig', rig: true, type: 'rig', plan: o.plan, def: { len: o.len || 8, wid: o.wid || 3, name: o.name || '' }, mesh: o.mesh || null, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, vx: 0, vy: 0, vz: 0, ctrl: {}, riders: new Set(), list: null });
  }
  bodyMatrix(m) { _e.set(this.pitch, this.yaw, this.roll, 'YXZ'); return m.compose(_v.set(this.x, this.y, this.z), _q.setFromEuler(_e), _one); }
  world(x, y, z) { return world(this, x, y, z); }
  // somebody steps on (x, y, z: where on the rig)
  board(c, x, y, z) {
    if (c.isPlayer) G.decks.put(c, this, x, y, z);
    else { c.deck = { v: this, x, y, z, yaw: this.yaw, f: null, seat: null }; c.vx = c.vz = c.vy = 0; c.grounded = true; [c.x, c.y, c.z] = this.world(x, y, z); }
    c.floorRef = null; this.riders.add(c); return c;
  }
  leave(c) { this.riders.delete(c); if (c.deck && c.deck.v === this) c.deck = null; }
  has(c) { return !!(c.deck && c.deck.v === this); }
  // it has moved: everything that's on it moves too (dt 0: just put them back where they belong)
  place(dt) {
    const P = G.player;
    if (dt > 0) { this.vx = (this.x - (this.ox === undefined ? this.x : this.ox)) / dt; this.vy = (this.y - (this.oy === undefined ? this.y : this.oy)) / dt; this.vz = (this.z - (this.oz === undefined ? this.z : this.oz)) / dt; }
    this.ox = this.x; this.oy = this.y; this.oz = this.z;
    if (this.mesh) { this.mesh.position.set(this.x, this.y, this.z); this.mesh.rotation.order = 'YXZ'; this.mesh.rotation.set(this.pitch, this.yaw, this.roll); this.mesh.updateMatrixWorld(true); }
    for (const c of this.riders) {
      const K = c.deck; if (!K || K.v !== this || c.removed) { this.riders.delete(c); continue; }
      const dy = angDiff(this.yaw, K.yaw); K.yaw = this.yaw; c.yaw += dy; if (c.isPlayer && !P.cinematic) P.camYaw += dy;
      [c.x, c.y, c.z] = this.world(K.x, K.y, K.z); K.px = c.x; K.pz = c.z;
    }
  }
  clear() { for (const c of [...this.riders]) this.leave(c); if (this.mesh) this.mesh.visible = false; }
}
