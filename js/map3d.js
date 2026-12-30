// The map as a little model of the city (Ultra only): land with an edge to it, every building at its real height, bridges,
// trees and shadows. It has its own small canvas under the map's own one; pins, names and routes are drawn on top by
// minimap.js, which also says where the camera is. Nothing is modelled here: it's all built from the map's own data once,
// the first time the map opens.
import * as THREE from './three.js';
import { G, clamp } from './game.js';
import { AIRPORT, WORLD } from './map.js';
import { railPath } from './metro.js';

export const FOV = 32 * Math.PI / 180;
const SEA = -11; // how far down the water lies (exaggerated, so the coast has an edge)
const rgb = (h) => [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255], hex = (s) => (typeof s === 'number' ? s : parseInt(s.slice(1), 16));
const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const rnd = (a, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

class Mesh3 {
  constructor() { this.p = []; this.c = []; }
  tri(a, b, c, ca, cb, cc) { this.p.push(...a, ...b, ...c); this.c.push(...ca, ...(cb || ca), ...(cc || ca)); }
  quad(a, b, c, d, lo, hi) { hi = hi || lo; this.tri(a, b, c, lo, lo, hi); this.tri(a, c, d, lo, hi, hi); } // a, b at the bottom, c, d at the top
  flat(x0, z0, x1, z1, y, col) { this.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], col); }
  // walls get lighter towards the top, every side has its own light
  box(x0, z0, x1, z1, y0, y1, col, roof, foot = 0.62) {
    const side = (k) => [mul(col, k * foot), mul(col, k)];
    let s = side(0.98); this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], s[0], s[1]);
    s = side(0.7); this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], s[0], s[1]);
    s = side(0.8); this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], s[0], s[1]);
    s = side(0.9); this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], s[0], s[1]);
    this.flat(x0, z0, x1, z1, y1, roof || mixc(col, [1, 1, 1], 0.22));
  }
  tree(x, z, h, r, col) { for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2, b = (i + 1) / 5 * Math.PI * 2, k = 0.72 + 0.28 * Math.cos(a - 2.2); this.tri([x + Math.cos(b) * r, h * 0.18, z + Math.sin(b) * r], [x + Math.cos(a) * r, h * 0.18, z + Math.sin(a) * r], [x, h, z], mul(col, k * 0.7), mul(col, k * 0.7), mul(col, k * 1.15)); } }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.c), 3)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6); this.p = this.c = null; return g; }
}

const HAZE = `uniform vec3 uHaze; uniform float uD; vec3 haze(vec3 c, float d) { return mix(c, uHaze, smoothstep(uD * 1.25, uD * 4.0, d) * 0.72); }`;

export class Map3D {
  constructor(canvas, layers) {
    this.canvas = canvas;
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: true, stencil: true, powerPreference: 'high-performance' });
    r.outputColorSpace = THREE.LinearSRGBColorSpace; r.toneMapping = THREE.NoToneMapping; // (the colours are what's on the screen)
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(FOV * 180 / Math.PI, 1, 1, 1000);
    this.u = { uHaze: { value: new THREE.Color().setRGB(0.18, 0.42, 0.56) }, uD: { value: 1000 }, uT: { value: 0 }, uUp: { value: 1 } }; // (uUp: how much of their height the houses show)
    r.setClearColor(this.u.uHaze.value, 1);
    this.build(layers);
  }
  mat(o = {}) {
    return new THREE.ShaderMaterial(Object.assign({ uniforms: this.u, side: THREE.DoubleSide,
      vertexShader: 'attribute vec3 color; uniform float uUp; varying vec3 vC; varying float vD; void main() { vC = color; vec4 p = modelViewMatrix * vec4(position.x, position.y > 0.0 ? position.y * uUp : position.y, position.z, 1.0); vD = -p.z; gl_Position = projectionMatrix * p; }',
      fragmentShader: `varying vec3 vC; varying float vD; ${HAZE} void main() { gl_FragColor = vec4(haze(vC, vD), 1.0); }` }, o));
  }
  add(geo, mat, order) { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = order; m.matrixAutoUpdate = false; this.scene.add(m); return m; }

  build(layers) {
    const m = G.map, W = WORLD;
    // ---- the sea
    { const g = new THREE.BufferGeometry(), R = 26000; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-R, SEA, R, R, SEA, R, R, SEA, -R, -R, SEA, R, R, SEA, -R, -R, SEA, -R]), 3));
      this.add(g, new THREE.ShaderMaterial({ uniforms: this.u, depthTest: false, depthWrite: false,
        vertexShader: 'varying vec2 vP; varying float vD; void main() { vP = position.xz; vec4 p = modelViewMatrix * vec4(position, 1.0); vD = -p.z; gl_Position = projectionMatrix * p; }',
        fragmentShader: `varying vec2 vP; varying float vD; uniform float uT; ${HAZE}
          float wv(vec2 p) { return sin(p.x * 0.021 + uT * 0.5 + sin(p.y * 0.017) * 2.0) * sin(p.y * 0.026 - uT * 0.35 + sin(p.x * 0.013) * 2.4); }
          void main() { float a = wv(vP) * 0.5 + wv(vP * 2.7 + 90.0) * 0.5, near = 1.0 - smoothstep(1500.0, 5200.0, vD); vec3 c = mix(vec3(0.075, 0.33, 0.5), vec3(0.1, 0.4, 0.565), 0.5 + 0.5 * a * near); c += vec3(0.3, 0.42, 0.45) * smoothstep(0.62, 0.95, a) * near * 0.4; gl_FragColor = vec4(haze(c, vD), 1.0); }` }), 0); }

    // ---- the ground: painted from back to front in the same order as the flat map, so nothing flickers. First the shallows
    // on the water, then every edge of the land, then all that lies on top
    const g = new Mesh3(), raised = m.bridges.filter((b) => b.raised), poly = (pts, y, col) => { const v = pts.map(([x, z]) => new THREE.Vector2(x, z)); for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(v, [])) g.tri([v[a].x, y, v[a].y], [v[b].x, y, v[b].y], [v[c].x, y, v[c].y], col); };
    for (const L of layers) if (L.tag === 'shore') { const c = rgb(hex(L.col)); if (L.pts) poly(L.pts, SEA, c); else g.flat(L.x0, L.z0, L.x1, L.z1, SEA, c); }
    for (const L of layers) if (L.tag === 'land') {
      const p = L.pts || [[L.x0, L.z0], [L.x1, L.z0], [L.x1, L.z1], [L.x0, L.z1]], c = rgb(hex(L.edge || '#8a7a5e'));
      for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, k = 0.72 + 0.2 * Math.abs((b[0] - a[0]) / l); g.quad([a[0], SEA, a[1]], [b[0], SEA, b[1]], [b[0], 0, b[1]], [a[0], 0, a[1]], mul(c, k * 0.7), mul(c, k)); }
    }
    for (const L of layers) {
      if (L.tag === 'shore') continue; const c = rgb(hex(L.col));
      if (L.pts) { poly(L.pts, 0, c); continue; }
      // a road over a high bridge isn't on the ground
      let parts = [[L.x0, L.z0, L.x1, L.z1]];
      if (L.tag === 'road') for (const b of raised) parts = parts.flatMap((q) => { if (q[2] <= b.x0 || q[0] >= b.x1 || q[3] <= b.z0 + 2 || q[1] >= b.z1 - 2) return [q]; const o = [], ew = b.x1 - b.x0 > b.z1 - b.z0; if ((q[2] - q[0] > q[3] - q[1]) !== ew) return [q]; if (ew) { if (q[0] < b.x0) o.push([q[0], q[1], b.x0, q[3]]); if (q[2] > b.x1) o.push([b.x1, q[1], q[2], q[3]]); } else { if (q[1] < b.z0) o.push([q[0], q[1], q[2], b.z0]); if (q[3] > b.z1) o.push([q[0], b.z1, q[2], q[3]]); } return o; });
      for (const q of parts) g.flat(q[0], q[1], q[2], q[3], 0, c);
    }
    this.add(g.geo(), this.mat({ depthTest: false, depthWrite: false }), 1);
    // the searched area while the police are after you (minimap.js hands over the picture)
    this.zone = this.add(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide }), 2); this.zone.visible = false;
    this.zone.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([W.minX, 0, W.minZ, W.maxX, 0, W.minZ, W.maxX, 0, W.maxZ, W.minX, 0, W.minZ, W.maxX, 0, W.maxZ, W.minX, 0, W.maxZ]), 3)); this.zone.geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 1, 1, 1, 1, 0, 0, 1, 1, 0, 0, 0]), 2));

    // ---- what stands on it
    const s = new Mesh3(), sh = new Mesh3(), dark = [0, 0, 0], DX = 0.5, DZ = 0.34;
    const shade = (x0, z0, x1, z1, h) => { const u = Math.min(h, 190) * DX, v = Math.min(h, 190) * DZ, P = [[x0, z0], [x1, z0], [x1 + u, z0 + v], [x1 + u, z1 + v], [x0 + u, z1 + v], [x0, z1]].map(([x, z]) => [x, 0, z]); for (let i = 1; i < 5; i++) sh.tri(P[0], P[i], P[i + 1], dark); };
    const seen = new Set(), key = (x, z) => Math.round(x / 6) + ':' + Math.round(z / 6);
    const put = (x0, z0, x1, z1, h, col, roof) => { s.box(x0, z0, x1, z1, 0, h, col, roof); shade(x0, z0, x1, z1, h); };
    const PASTEL = [0xf4b9c8, 0xf8dcae, 0xaee0d8, 0xcdbdf0, 0xf6c7a2, 0xb9d9f2].map(rgb), KIND = { block: 0xb6a9c6, house: 0xe0b8a4, fuera: 0xc9a68c, warehouse: 0x8d98ad, mural: 0xe58fb4, deco: 0xf4b9c8, tower: 0x8fa9d8 };
    for (const b of m.buildings) {
      const h = Math.max(3.5, b.h || 6), w = b.x1 - b.x0, d = b.z1 - b.z0, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, r = rnd(cx, cz); seen.add(key(cx, cz));
      let col = rgb(KIND[b.kind] || KIND.block); if (b.kind === 'deco') col = PASTEL[r * PASTEL.length | 0]; if (typeof b.col === 'number') col = mixc(col, rgb(b.col), 0.42); col = mul(col, 0.86 + r * 0.16);
      if (h > 60) { // the skyline: glass that catches the evening, a step near the top, a mast on the tallest
        col = mixc(col, rgb(0x6f8fe0), 0.35); const top = h * (0.8 + r * 0.08), i = Math.min(w, d) * 0.14; s.box(b.x0, b.z0, b.x1, b.z1, 0, top, col, mul(col, 0.9), 0.5); s.box(b.x0 + i, b.z0 + i, b.x1 - i, b.z1 - i, top, h, mixc(col, rgb(0xff9ad0), 0.45), mixc(col, [1, 1, 1], 0.4), 0.8); shade(b.x0, b.z0, b.x1, b.z1, h);
        for (let y = h * 0.14; y < top - 6; y += Math.max(14, h * 0.09)) { const e = 0.5; s.quad([b.x0, y, b.z1 + e], [b.x1, y, b.z1 + e], [b.x1, y + 2.4, b.z1 + e], [b.x0, y + 2.4, b.z1 + e], mixc(col, [1, 0.92, 0.75], 0.55)); s.quad([b.x1 + e, y, b.z1], [b.x1 + e, y, b.z0], [b.x1 + e, y + 2.4, b.z0], [b.x1 + e, y + 2.4, b.z1], mixc(col, [1, 0.92, 0.75], 0.35)); }
        if (h > 140) s.box(cx - 1.4, cz - 1.4, cx + 1.4, cz + 1.4, h, h * 1.13, [0.95, 0.95, 1]);
      } else put(b.x0, b.z0, b.x1, b.z1, h, col, b.kind === 'house' ? rgb(r < 0.5 ? 0xb4604e : 0xc98a5a) : null);
    }
    // everything else that's solid and house-sized: the Keys, the airport, the ports, villas, places out of town
    const big = (G.city.colliders || []).filter((c) => c.h > 3.4 && c.h < 330 && (c.y0 || 0) < 2.5 && c.x0 > W.minX && c.x1 < W.maxX + 40 && c.z1 < W.maxZ && Math.min(c.x1 - c.x0, c.z1 - c.z0) >= 3.6 && (c.x1 - c.x0) * (c.z1 - c.z0) > 26 && (c.x1 - c.x0) * (c.z1 - c.z0) < 40000);
    for (const c of big) { const k = key((c.x0 + c.x1) / 2, (c.z0 + c.z1) / 2); if (seen.has(k)) continue; seen.add(k); const keys = c.z0 > 2250, air = c.z1 < -900 && c.x0 > -1740, r = rnd(c.x0, c.z0); put(c.x0, c.z0, c.x1, c.z1, c.h, mul(keys ? PASTEL[r * PASTEL.length | 0] : air ? rgb(0xb4bdd0) : rgb(0xcbbfae), 0.86 + r * 0.14), keys ? rgb(0xe9e4dc) : null); }
    // shops and other places you can go into are hollow in the world: a block with a roof in the colour of their pin
    for (const p of G.minimap.places) if (p.poi && p.poi.rect) { const R = p.poi.rect, cx = (R.x0 + R.x1) / 2, cz = (R.z0 + R.z1) / 2, k = key(cx, cz); if (seen.has(k)) continue; seen.add(k); let h = 6; for (const c of G.city.colliders) if (c.x0 < R.x1 && c.x1 > R.x0 && c.z0 < R.z1 && c.z1 > R.z0 && (c.y0 || 0) < 3 && c.h < 90) h = Math.max(h, c.h); const col = mixc(rgb(0xd8cfe0), rgb(hex(/^#[0-9a-f]{6}$/i.test(p.col) ? p.col : '#8a80a0')), 0.45); put(R.x0, R.z0, R.x1, R.z1, Math.min(h, 60), col, mixc(col, rgb(hex(/^#[0-9a-f]{6}$/i.test(p.col) ? p.col : '#8a80a0')), 0.6)); }
    { const A = AIRPORT, w = rgb(0xd5dbe8), T = A.north.tower; for (const [q, h] of [[A.terminal, 16], [A.north.concourse, 13], [A.north.cargo, 12]]) if (!seen.has(key((q.x0 + q.x1) / 2, (q.z0 + q.z1) / 2))) put(q.x0, q.z0, q.x1, q.z1, h, w); for (const q of A.hangars) if (!seen.has(key(q.x, q.z))) put(q.x - q.w / 2, q.z - q.d / 2, q.x + q.w / 2, q.z + q.d / 2, 12, mul(w, 0.85)); put(T[0] - 4, T[1] - 4, T[0] + 4, T[1] + 4, 42, w); s.box(T[0] - 8, T[1] - 8, T[0] + 8, T[1] + 8, 42, 49, rgb(0x5f7fc0)); }
    // the villas on the islands: a house in two steps, a pool on the water side
    for (const E of m.estates || []) {
      const f = [Math.round(Math.sin(E.yaw)), Math.round(Math.cos(E.yaw))], W2 = E.w * 0.25, D2 = E.d * 0.2, r = rnd(E.cx, E.cz), col = mixc(PASTEL[r * PASTEL.length | 0], [1, 1, 1], 0.45), at = (a, b, w, d) => { const x = E.cx + f[0] * b + f[1] * a, z = E.cz + f[1] * b - f[0] * a, hx = Math.abs(f[1]) * w + Math.abs(f[0]) * d, hz = Math.abs(f[1]) * d + Math.abs(f[0]) * w; return [x - hx, z - hz, x + hx, z + hz]; };
      const A = at(0, 2, W2, D2), B = at((E.mir ? -1 : 1) * W2 * 0.35, 2, W2 * 0.6, D2 * 0.8), P = at(0, -E.d * 0.34, W2 * 0.55, 3); put(...A, 5, col, [0.97, 0.95, 0.94]); s.box(B[0], B[1], B[2], B[3], 5, 9.4, col, [0.98, 0.96, 0.95]); s.flat(P[0], P[1], P[2], P[3], 0.6, rgb(0x5fd8ea));
    }
    // trees: where they really stand, a share of them (they'd be a green carpet otherwise)
    { const GR = [0x3f8a4c, 0x4f9a55, 0x2f7a48].map(rgb); let n = 0; for (const c of G.city.colliders) { if (n > 5200) break; const w = c.x1 - c.x0, d = c.z1 - c.z0; if (c.h < 2.5 || c.h > 14 || w > 1.7 || d > 1.7 || Math.abs(w - d) > 0.05 || !/tree|palm|trunk/i.test(String(c.kind))) continue; n++; s.tree((c.x0 + c.x1) / 2, (c.z0 + c.z1) / 2, 9 + rnd(c.x0) * 4, 4.2, GR[n % 3]); }
      const spread = (R, step, dens) => { for (let x = R.x0 + step / 2; x < R.x1; x += step) for (let z = R.z0 + step / 2; z < R.z1; z += step) { const q = rnd(x, z), px = x + (rnd(z, x) - 0.5) * step, pz = z + (q - 0.5) * step; if (q > dens) continue; if (!m.onLand(px, pz) || m.nearestRoad(px, pz).d < 16 || (m.wetAt && m.wetAt(px, pz)) || big.some((c) => px > c.x0 - 6 && px < c.x1 + 6 && pz > c.z0 - 6 && pz < c.z1 + 6)) continue; if (px > AIRPORT.land.x0 && px < AIRPORT.land.x1 && pz < AIRPORT.land.z1) continue; s.tree(px, pz, 11 + q * 9, 6 + q * 3, GR[(q * 97 | 0) % 3]); } };
      if (n < 900) { for (const b of m.blocks) if (b.park) spread(b, 16, 0.75); for (const R of m.wild || []) spread(R, 46, 0.42); for (const K of m.keys || []) spread(K, 34, 0.4); } { const A = m.aurelia; spread({ x0: A.bx0, x1: A.bx1, z0: A.bz0, z1: A.bz1 }, 30, 0.5); } }
    // high bridges, with pillars, and the masts of the cable bridge
    for (const b of raised) {
      const ew = b.x1 - b.x0 > b.z1 - b.z0, a0 = ew ? b.x0 : b.z0, a1 = ew ? b.x1 : b.z1, mid = ew ? (b.z0 + b.z1) / 2 : (b.x0 + b.x1) / 2, hw = (ew ? b.z1 - b.z0 : b.x1 - b.x0) / 2, n = Math.max(2, Math.round((a1 - a0) / 14)), H = (t) => { const q = clamp(t, a0 + 0.5, a1 - 0.5), y = ew ? m.groundY(q, mid) : m.groundY(mid, q); return Math.max(0, y); }, V = (t, y, o) => (ew ? [t, y, mid + o] : [mid + o, y, t]), top = rgb(0xe9e4f2), wall = rgb(0x9a93b4);
      for (let i = 0; i < n; i++) { const t0 = a0 + (a1 - a0) * i / n, t1 = a0 + (a1 - a0) * (i + 1) / n, y0 = H(t0) + 0.4, y1 = H(t1) + 0.4; s.quad(V(t0, y0, hw), V(t1, y1, hw), V(t1, y1, -hw), V(t0, y0, -hw), top); for (const o of [hw, -hw]) s.quad(V(t0, y0 - 2.6, o), V(t1, y1 - 2.6, o), V(t1, y1, o), V(t0, y0, o), mul(wall, o > 0 ? 0.95 : 0.7)); if (i % 3 === 1 && y0 > 2.5) { const p = V(t0, 0, 0); s.box(p[0] - 2, p[2] - 2, p[0] + 2, p[2] + 2, SEA, y0 - 2.4, wall); } }
      if (b.raised.style === 'cable') for (const f of [0.33, 0.67]) { const t = a0 + (a1 - a0) * f, y = H(t), p = V(t, 0, 0); for (const o of [hw + 1, -hw - 1]) { const q = V(t, 0, o); s.box(q[0] - 1.6, q[2] - 1.6, q[0] + 1.6, q[2] + 1.6, SEA, y + 52, [0.96, 0.95, 1]); for (const k of [-3, -2, -1, 1, 2, 3]) { const e = t + k * 26, A = V(t, y + 50, o), B = V(e, H(e) + 1, o), C = V(e + 1.6, H(e) + 1, o); s.tri(A, B, C, [0.98, 0.9, 0.96]); } } void p; }
    }
    // the Metrorail, up on its beam
    { const P = railPath().pts, or = rgb(0xff9a45); for (let i = 0; i + 1 < P.length; i++) { const [ax, az] = P[i], [bx, bz] = P[i + 1], l = Math.hypot(bx - ax, bz - az) || 1, nx = -(bz - az) / l * 2.4, nz = (bx - ax) / l * 2.4; s.quad([ax + nx, 9, az + nz], [bx + nx, 9, bz + nz], [bx - nx, 9, bz - nz], [ax - nx, 9, az - nz], or); s.quad([ax + nx, 7, az + nz], [bx + nx, 7, bz + nz], [bx + nx, 9, bz + nz], [ax + nx, 9, az + nz], mul(or, 0.7)); for (let d = 0; d < l; d += 40) { const x = ax + (bx - ax) * d / l, z = az + (bz - az) * d / l; s.box(x - 0.9, z - 0.9, x + 0.9, z + 0.9, 0, 7, mul(or, 0.6)); } } }
    this.add(sh.geo(), this.mat({ transparent: true, depthTest: false, depthWrite: false, stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.ReplaceStencilOp, fragmentShader: 'void main() { gl_FragColor = vec4(0.05, 0.02, 0.12, 0.3); }' }), 3);
    this.add(s.geo(), this.mat(), 4);
  }

  setZone(img, a) { const z = this.zone; z.visible = !!img; if (!img) return; if (this._img !== img) { this._img = img; if (z.material.map) z.material.map.dispose(); z.material.map = new THREE.CanvasTexture(img); z.material.map.colorSpace = THREE.NoColorSpace; z.material.needsUpdate = true; } z.material.opacity = a; }
  // v: { x, z, d (how far away), turn, tilt } — the same numbers minimap.js puts its pins with
  render(v, w, h, dpr) {
    if (this.w !== w || this.h !== h || this.dpr !== dpr) { this.w = w; this.h = h; this.dpr = dpr; this.r.setPixelRatio(dpr); this.r.setSize(w, h, false); this.cam.aspect = w / h; }
    const c = this.cam, st = Math.sin(v.tilt), ct = Math.cos(v.tilt), ux = Math.sin(v.turn), uz = -Math.cos(v.turn);
    c.near = Math.max(2, v.d * 0.06); c.far = v.d * 7 + 6000; c.position.set(v.x - ux * st * v.d, ct * v.d, v.z - uz * st * v.d); c.up.set(ux * ct, st, uz * ct); c.lookAt(v.x, 0, v.z); c.updateProjectionMatrix();
    this.u.uUp.value = v.up === undefined ? 1 : v.up; this.u.uD.value = v.d; this.u.uT.value = performance.now() / 1000 % 1000; this.r.render(this.scene, c);
  }
  dispose() { this.scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); this.r.dispose(); this.r.forceContextLoss(); }
}
