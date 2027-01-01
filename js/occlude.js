// Things behind buildings aren't drawn. The big solid boxes of the city (stream.js notes them while it's built) are
// drawn into a tiny picture of distances first, by the processor, no graphics chip involved: 160 by 90 squares. A piece
// of the city, a car or a person whose whole outline lies behind what's in there can't be seen, so it's left out.
// It always errs on the safe side: a square only counts as covered when a box covers all of it, at the box's furthest
// corner, so nothing ever disappears that you could have seen.
import * as THREE from './three.js';

const W = 160, H = 90, MAX = 44, NEAR = 0.35;
const Z = new Float32Array(W * H), E = [0, 1, 1, 3, 3, 2, 2, 0, 4, 5, 5, 7, 7, 6, 6, 4, 0, 4, 1, 5, 2, 6, 3, 7]; // (corners: bit 0 x, bit 1 z, bit 2 y)
const sx = new Float64Array(8), sy = new Float64Array(8), sw = new Float64Array(8), hx = new Float64Array(24), hy = new Float64Array(24), ord = new Uint8Array(24), hull = new Uint8Array(48), L = new Float64Array(H + 1), R = new Float64Array(H + 1);
const M = new THREE.Matrix4();

export class Occluder {
  constructor() { this.on = false; this.use = true; this.list = []; this.n = 0; this.hid = 0; this.cand = []; }
  // what hides things, seen from here. items: the pieces of the city (stream.js)
  update(cam, items) {
    this.on = false; this.n = 0; this.hid = 0; if (!this.use || cam.position.y > 70) return;
    cam.updateMatrixWorld(); M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); const e = this.e = M.elements, p = cam.position, C = this.cand; let n = 0;
    for (const it of items) {
      const o = it.rec.occ; if (!o || it.far > 230 || it.d > 0) continue;
      for (let i = 0; i < o.length; i += 24) { // (the biggest from here: height times width over distance)
        const ax = (o[i] + o[i + 9]) / 2, az = (o[i + 2] + o[i + 11]) / 2, hw = (Math.abs(o[i + 9] - o[i]) + Math.abs(o[i + 11] - o[i + 2])) / 2, hh = o[i + 13] - o[i + 1], dx = ax - p.x, dz = az - p.z, d = Math.sqrt(dx * dx + dz * dz), q = Math.max(4, d - hw * 0.7);
        if (d > 260 || e[3] * ax + e[7] * p.y + e[11] * az + e[15] < -hw * 1.5) continue; const c = C[n] || (C[n] = { o: null, i: 0, s: 0 }); c.o = o; c.i = i; c.s = hw * Math.min(hh, 60) / (q * q); n++;
      }
    }
    if (!n) return; const A = C.slice(0, n).sort((a, b) => b.s - a.s); Z.fill(1e9); for (let k = 0; k < n && this.n < MAX; k++) { if (A[k].s < 0.02) break; if (this.draw(A[k].o, A[k].i, p)) this.n++; } this.on = this.n > 0;
  }
  draw(o, i, p) {
    { // standing in it: then it hides nothing
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let k = 0; k < 4; k++) { const x = o[i + k * 3], z = o[i + k * 3 + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; } if (p.x > x0 - 0.6 && p.x < x1 + 0.6 && p.z > z0 - 0.6 && p.z < z1 + 0.6 && p.y > o[i + 1] - 0.6 && p.y < o[i + 13] + 0.6) return false;
    }
    const e = this.e; let n = 0, far = 0, front = 0; const add = (x, y, w) => { hx[n] = (x / w * 0.5 + 0.5) * W; hy[n] = (0.5 - y / w * 0.5) * H; n++; if (w > far) far = w; };
    for (let k = 0; k < 8; k++) { const x = o[i + k * 3], y = o[i + k * 3 + 1], z = o[i + k * 3 + 2]; sx[k] = e[0] * x + e[4] * y + e[8] * z + e[12]; sy[k] = e[1] * x + e[5] * y + e[9] * z + e[13]; sw[k] = e[3] * x + e[7] * y + e[11] * z + e[15]; if (sw[k] > NEAR) { front++; add(sx[k], sy[k], sw[k]); } }
    if (!front) return false; if (front < 8) for (let k = 0; k < 24; k += 2) { const a = E[k], b = E[k + 1]; if (sw[a] > NEAR !== sw[b] > NEAR) { const t = (NEAR - sw[a]) / (sw[b] - sw[a]); add(sx[a] + (sx[b] - sx[a]) * t, sy[a] + (sy[b] - sy[a]) * t, NEAR); } }
    // the outline round all of them
    for (let k = 0; k < n; k++) { let j = k - 1; while (j >= 0 && (hx[ord[j]] > hx[k] || (hx[ord[j]] === hx[k] && hy[ord[j]] > hy[k]))) { ord[j + 1] = ord[j]; j--; } ord[j + 1] = k; }
    const cr = (a, b, c) => (hx[b] - hx[a]) * (hy[c] - hy[a]) - (hy[b] - hy[a]) * (hx[c] - hx[a]); let m = 0;
    for (let k = 0; k < n; k++) { while (m > 1 && cr(hull[m - 2], hull[m - 1], ord[k]) <= 0) m--; hull[m++] = ord[k]; } const lo = m + 1; for (let k = n - 2; k >= 0; k--) { while (m >= lo && cr(hull[m - 2], hull[m - 1], ord[k]) <= 0) m--; hull[m++] = ord[k]; } m--; if (m < 3) return false;
    let y0 = 1e9, y1 = -1e9; for (let k = 0; k < m; k++) { const y = hy[hull[k]]; if (y < y0) y0 = y; if (y > y1) y1 = y; } const a = Math.max(0, Math.ceil(y0)), b = Math.min(H, Math.floor(y1)); if (b - a < 1) return false;
    for (let y = a; y <= b; y++) { L[y] = 1e9; R[y] = -1e9; }
    for (let k = 0; k < m; k++) { let u = hull[k], v = hull[(k + 1) % m]; if (hy[u] > hy[v]) { const t = u; u = v; v = t; } const d = hy[v] - hy[u]; if (d < 1e-9) continue; for (let y = Math.max(a, Math.ceil(hy[u])); y <= b && y <= hy[v]; y++) { const x = hx[u] + (hx[v] - hx[u]) * (y - hy[u]) / d; if (x < L[y]) L[y] = x; if (x > R[y]) R[y] = x; } }
    for (let y = a; y < b; y++) { const l = Math.max(0, Math.ceil(Math.max(L[y], L[y + 1]))), r = Math.min(W, Math.floor(Math.min(R[y], R[y + 1]))); for (let x = y * W + l, q = y * W + r; x < q; x++) if (Z[x] > far) Z[x] = far; }
    return true;
  }
  // is this box (in the world) behind all that?
  hides(x0, y0, z0, x1, y1, z1) {
    if (!this.on) return false; const e = this.e; let a = 1e9, b = -1e9, c = 1e9, d = -1e9, near = 1e9;
    for (let k = 0; k < 8; k++) { const x = k & 1 ? x1 : x0, y = k & 4 ? y1 : y0, z = k & 2 ? z1 : z0, w = e[3] * x + e[7] * y + e[11] * z + e[15]; if (w < NEAR) return false; const X = (e[0] * x + e[4] * y + e[8] * z + e[12]) / w, Y = (e[1] * x + e[5] * y + e[9] * z + e[13]) / w; if (X < a) a = X; if (X > b) b = X; if (Y < c) c = Y; if (Y > d) d = Y; if (w < near) near = w; }
    const u0 = Math.max(0, Math.floor((a * 0.5 + 0.5) * W)), u1 = Math.min(W - 1, Math.floor((b * 0.5 + 0.5) * W)), v0 = Math.max(0, Math.floor((0.5 - d * 0.5) * H)), v1 = Math.min(H - 1, Math.floor((0.5 - c * 0.5) * H)); if (u1 < u0 || v1 < v0) return false; // (outside the picture: the camera's own test does that)
    for (let v = v0; v <= v1; v++) for (let u = v * W + u0, q = v * W + u1; u <= q; u++) if (Z[u] >= near) return false; this.hid++; return true;
  }
  ball(x, y, z, r, up = r) { return this.on && this.hides(x - r, y - up, z - r, x + r, y + up, z + r); }
}
