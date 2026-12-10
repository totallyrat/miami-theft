// The bay, a bit more alive: a land mask baked once from the map (a soft blurred copy, 6 m a texel) lets the water
// shaders tint the shallows turquoise near every shore and run a line of surf foam along it; boats leave a wake (a
// foam V that spreads and fades behind them) through the same shaders (uWake: the last stern positions of any boat
// near the camera, oldest first, joined into segments).
import * as THREE from './three.js';
import { G } from './game.js';
import { U } from './render.js';
import { WORLD } from './map.js';

const S = 6, PAD = 60, N = 12, LIFE = 7;

export function buildLandMask(map) {
  const x0 = WORLD.minX - PAD, z0 = WORLD.minZ - PAD;
  const W = Math.ceil((WORLD.maxX + PAD - x0) / S), H = Math.ceil((WORLD.maxZ + PAD - z0) / S);
  let a = new Float32Array(W * H), b = new Float32Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) a[j * W + i] = map.groundY(x0 + (i + 0.5) * S, z0 + (j + 0.5) * S) > -1 ? 1 : 0;
  // a separable box blur, twice: about a 35 m falloff out from the shore
  const R = 3, n = 2 * R + 1;
  for (let pass = 0; pass < 2; pass++) {
    for (let j = 0; j < H; j++) { let s = 0; for (let i = -R; i <= R; i++) s += a[j * W + Math.min(W - 1, Math.max(0, i))]; for (let i = 0; i < W; i++) { b[j * W + i] = s / n; s += a[j * W + Math.min(W - 1, i + R + 1)] - a[j * W + Math.max(0, i - R)]; } }
    for (let i = 0; i < W; i++) { let s = 0; for (let j = -R; j <= R; j++) s += b[Math.min(H - 1, Math.max(0, j)) * W + i]; for (let j = 0; j < H; j++) { a[j * W + i] = s / n; s += b[Math.min(H - 1, j + R + 1) * W + i] - b[Math.max(0, j - R) * W + i]; } }
  }
  const out = new Uint8Array(W * H);
  for (let k = 0; k < out.length; k++) out[k] = Math.min(255, Math.round(a[k] * 255));
  const tex = new THREE.DataTexture(out, W, H, THREE.RedFormat, THREE.UnsignedByteType);
  tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping; tex.unpackAlignment = 1; tex.needsUpdate = true;
  U.uLand.value = tex;
  U.uLandBox.value.set(x0, z0, 1 / (W * S), 1 / (H * S));
  return { W, H };
}

export class Wake {
  constructor() { this.pts = []; this.last = new WeakMap(); this.head = null; }
  // a boat's stern, every frame it's moving (vehicles.js updateBoat); k = how hard it's going (0..1)
  trail(v, x, z, k) {
    const cam = G.camera && G.camera.position;
    if (cam && (cam.x - x) ** 2 + (cam.z - z) ** 2 > 380 * 380) return;
    const mine = G.player && G.player.char.vehicle === v;
    if (!this.head || mine || this.head.v === v || !this.head.mine) this.head = { v, x, z, k, mine, t: G.t };
    const l = this.last.get(v), gap = 2.5 + Math.abs(v.speed) * 0.22;
    if (l && (x - l.x) ** 2 + (z - l.z) ** 2 < gap * gap) return;
    const p = { x, z, age: 0, k: 0.4 + 0.6 * k };
    this.last.set(v, p); this.pts.push(p);
    if (this.pts.length > N - 1) this.pts.shift();
  }
  update(dt) {
    for (const p of this.pts) p.age += dt;
    while (this.pts.length && this.pts[0].age > LIFE) this.pts.shift();
    const W = U.uWake.value;
    let i = 0;
    for (const p of this.pts) W[i++].set(p.x, p.z, p.age, p.k * (1 - p.age / LIFE));
    const h = this.head;
    if (h && G.t - h.t < 0.2 && !h.v.removed) W[i++].set(h.x, h.z, 0, h.k);
    for (; i < N; i++) W[i].set(0, 0, 0, 0);
  }
}
