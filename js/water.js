// The bay, a bit more alive: a land mask baked once from the map (a soft blurred copy, 6 m a texel) lets the water
// shaders tint the shallows turquoise near every shore and run a line of surf foam along it; boats leave a wake (a
// foam V that spreads and fades behind them) through the same shaders (uWake: where the stern of each boat near the
// camera was, oldest first, joined into segments; a zero between two boats).
import * as THREE from './three.js';
import { G } from './game.js';
import { U } from './render.js';
import { WORLD } from './map.js';

const S = 6, PAD = 60, N = 20, LIFE = 7;

export function buildLandMask(map) {
  const x0 = WORLD.minX - PAD, z0 = WORLD.minZ - PAD;
  const W = Math.ceil((WORLD.maxX + PAD - x0) / S), H = Math.ceil((WORLD.maxZ + PAD - z0) / S);
  let a = new Float32Array(W * H), b = new Float32Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) a[j * W + i] = map.dry(x0 + (i + 0.5) * S, z0 + (j + 0.5) * S) ? 1 : 0;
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
  constructor() { this.boats = new Map(); }
  // a boat's stern, every frame it's moving (vehicles.js updateBoat); k = how hard it's going (0..1)
  trail(v, x, z, k) {
    const cam = G.camera && G.camera.position;
    if (cam && (cam.x - x) ** 2 + (cam.z - z) ** 2 > 380 * 380) return;
    let b = this.boats.get(v); if (!b) this.boats.set(v, (b = { v, pts: [], n: 0 }));
    const l = b.pts[b.pts.length - 1], gap = 2.5 + Math.abs(v.speed || 0) * 0.22, d = l ? Math.hypot(x - l.x, z - l.z) : 1e9;
    Object.assign(b, { x, z, k: 0.4 + 0.6 * k, mine: !!(G.player && G.player.char.vehicle === v), t: G.t, part: Math.min(1, d / gap) });
    if (d < gap) return;
    if (l && d > gap * 4) b.pts.length = 0; // (it was put somewhere else)
    b.pts.push({ x, z, age: 0, k: b.k, n: b.n++ }); b.part = 0;
    if (b.pts.length > N - 1) b.pts.shift();
  }
  update(dt) {
    const W = U.uWake.value, cam = G.camera && G.camera.position, L = [];
    for (const b of this.boats.values()) {
      for (const p of b.pts) p.age += dt;
      while (b.pts.length && b.pts[0].age > LIFE) b.pts.shift();
      if (!b.pts.length) { this.boats.delete(b.v); continue; }
      b.d = b.mine || !cam ? -1 : (cam.x - b.x) ** 2 + (cam.z - b.z) ** 2; L.push(b);
    }
    L.sort((a, b) => a.d - b.d); if (L.length > 3) L.length = 3; // yours, then the nearest ones
    let i = 0;
    L.forEach((b, j) => {
      const last = j === L.length - 1, live = G.t - b.t < 0.2 && !b.v.removed, room = last ? N - i : ((N - i) >> 1) - 1, n = Math.min(12, room) - (live ? 1 : 0), end = b.pts[b.pts.length - 1].n - n + (live ? b.part : 0);
      for (const p of b.pts.slice(-n)) W[i++].set(p.x, p.z, p.age, Math.max(0.001, p.k * (1 - p.age / LIFE) * Math.min(1, Math.max(0, (p.n - end) / 3), (p.n + 0.2) / 3))); // (the far end fades out)
      if (live) W[i++].set(b.x, b.z, 0, b.k);
      if (!last) W[i++].set(0, 0, 0, 0);
    });
    for (; i < N; i++) W[i].set(0, 0, 0, 0);
  }
}
