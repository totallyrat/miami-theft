// The course itself: which streets are shut (concrete, red light), walls of running arrows on the outside of every turn,
// brake boards at 100 and 50 metres, the start under its gantry with working lights, painted grid boxes, and the finish.
import * as THREE from './three.js';
import { G } from './game.js';
import { GeoBuilder, F } from './models.js';
import { MAT } from './render.js';
import { text, textPx } from './archi.js';

const AD = ['ZAMAZAMA', 'QUICKBUCK', 'RYDER', 'HOP CITY', 'MIAMI RACE'], DK = 0x15151c, ST = 0x2b2c36, W = 0xffffff;
const place = (b, x, y, z, yaw, fn) => { b.push(new THREE.Matrix4().makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeRotationY(yaw))); fn(); b.pop(); };

// R = the race (races.js). Fills R.meshes and R.colliders; returns { tick(t, left) } to keep the lights running
export function buildTrack(scene, R, slots) {
  const m = G.map, route = R.route, b = new GeoBuilder(), seen = new Set(), last = route.ids.length - 1, e = R.e, col = new THREE.Color(R.col), hex = col.getHex();
  const arrows = [[], [], []]; // corners of the lit arrows, one list per step of the running light
  const width = (i) => { for (const id of m.nodes[route.ids[i]].edges) { const d = m.edges[id]; if (d.a === route.ids[i + 1] || d.b === route.ids[i + 1]) return d.w; } return 12; };
  for (let i = 0; i < route.ids.length; i++) {
    const id = route.ids[i]; if (seen.has(id)) continue; seen.add(id);
    const n = m.nodes[id]; if (route.def.type === 'sprint' && i === last) continue; // run-off past the finish line
    for (const eid of n.edges) {
      if (R.edgeSet.has(eid)) continue;
      const ed = m.edges[eid], on = m.nodes[ed.a === id ? ed.b : ed.a], L = Math.hypot(on.x - n.x, on.z - n.z) || 1, dx = (on.x - n.x) / L, dz = (on.z - n.z) / L, dd = (n.size || 9) + 2.5;
      shut(b, R, n.x + dx * dd, n.z + dz * dd, dx, dz, ed.w + 1);
    }
    // (a lap ends at the corner it started from: that one counts from the second time you get there)
    const q = i === 0 && route.laps > 1 ? route.lapIds.length - 1 : i, th = route.turn[q]; if (q <= 0 || q >= last || Math.abs(th) < 0.5) continue;
    const A = route.N[q - 1], L = Math.hypot(n.x - A.x, n.z - A.z), dx = (n.x - A.x) / L, dz = (n.z - A.z) / L, d = (n.size || 9) + 5, x = n.x + dx * d, z = n.z + dz * d;
    wall(b, arrows, x, m.groundY(x, z, 2), z, Math.atan2(-dx, -dz), th > 0 ? -1 : 1);
    // how far to the braking point
    const w = width(q - 1) / 2 + 0.9; for (const back of [100, 50]) { const D = L - (n.size || 9) - back; if (D < 30) continue; for (const s of [-1, 1]) { const px = A.x + dx * (L - (n.size || 9) - back) - dz * s * w, pz = A.z + dz * (L - (n.size || 9) - back) + dx * s * w; mark(b, px, m.groundY(px, pz, 2), pz, Math.atan2(-dx, -dz), String(back), hex); } }
  }
  // the start: gantry, chequered line, a box on the road for everybody, boards along both sides
  const y0 = m.groundY(e.x, e.z, 2), yaw = Math.atan2(e.dx, e.dz), w0 = width(0), gx = e.x + e.dx * 9, gz = e.z + e.dz * 9;
  gantry(b, gx, y0, gz, yaw, w0 + 3, 'START', hex); line(b, e.x + e.dx * 5.4, y0, e.z + e.dz * 5.4, yaw, w0 - 1);
  for (const s of slots) place(b, s.x, y0 + 0.035, s.z, yaw, () => { const l = R.kind === 'bike' ? 1.5 : 2.7, k = R.kind === 'bike' ? 0.8 : 1.35; flat(b, -k, l - 0.14, k, l, W); for (const q of [-1, 1]) flat(b, q * k - (q > 0 ? 0.14 : 0), l - 1.3, q * k + (q > 0 ? 0 : 0.14), l, W); });
  for (const s of [-1, 1]) for (let k = 0; k < 5; k++) { const f = 4 - k * 5.4, x = e.x + e.dx * f - e.dz * s * (w0 / 2 + 0.7), z = e.z + e.dz * f + e.dx * s * (w0 / 2 + 0.7); ad(b, x, y0, z, yaw + (s > 0 ? 1 : -1) * Math.PI / 2, AD[(k + (s > 0 ? 2 : 0)) % AD.length], k % 2 ? hex : DK, k % 2 ? DK : W); }
  // the finish, with flags on both sides
  const f0 = route.N[last], p1 = route.N[last - 1], fl = Math.hypot(f0.x - p1.x, f0.z - p1.z), fd = [(f0.x - p1.x) / fl, (f0.z - p1.z) / fl], fb = (f0.size || 9) + 2.5, f1 = { x: f0.x - fd[0] * fb, z: f0.z - fd[1] * fb }, fw = width(last - 1), fy = m.groundY(f1.x, f1.z, 2), fa = Math.atan2(fd[0], fd[1]);
  gantry(b, f1.x, fy, f1.z, fa, fw + 3, 'FINISH', hex, true); line(b, f1.x, fy, f1.z, fa, fw - 1);
  for (const s of [-1, 1]) for (let k = 0; k < 4; k++) { const q = -8 - k * 6, x = f1.x + fd[0] * q - fd[1] * s * (fw / 2 + 1), z = f1.z + fd[1] * q + fd[0] * s * (fw / 2 + 1); flag(b, x, m.groundY(x, z, 2), z, fa, s, k % 2 ? hex : W); }
  const add = (geo, mat) => { const M = new THREE.Mesh(geo, mat); M.frustumCulled = false; scene.add(M); R.meshes.push(M); return M; };
  add(b.build(), MAT.lite);
  const mats = arrows.map((v) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); const t = new THREE.MeshBasicMaterial({ color: hex, side: THREE.DoubleSide }); if (v.length) add(g, t); return t; });
  // three lamps on the gantry, on both faces
  const lamp = new THREE.SphereGeometry(0.42, 14, 10), lamps = [-1, 0, 1].map((k) => { const t = new THREE.MeshBasicMaterial({ color: 0x2a0a0e }), M = add(lamp, t); M.position.set(gx - Math.cos(yaw) * k * 1.5, y0 + 4.9, gz + Math.sin(yaw) * k * 1.5); return t; });
  R.mats = [...mats, ...lamps];
  return {
    tick(t, left) {
      for (let k = 0; k < 3; k++) { const p = ((t * 1.7 - k / 3) % 1 + 1) % 1, a = Math.max(0.12, 1 - p * 1.35); mats[k].color.copy(col).multiplyScalar(a); }
      for (let k = 0; k < 3; k++) lamps[k].color.setHex(left <= 0 ? 0x2bff7a : left <= 3 - k ? 0xff1f33 : 0x2a0a0e);
    },
  };
}
const flat = (b, x0, z0, x1, z1, c) => b.quad([x0, 0, z1], [x1, 0, z1], [x1, 0, z0], [x0, 0, z0], c, F.EMIT);
// a street that's closed: concrete, striped boards, a line of red light and lamps
function shut(b, R, cx, cz, dx, dz, w) {
  const px = -dz, pz = dx, y = G.map.groundY(cx, cz, 2);
  place(b, cx, y, cz, Math.atan2(dx, dz), () => {
    for (let x = -w / 2 + 1; x < w / 2; x += 2.4) {
      b.box(x, 0, 0, 2.3, 0.28, 0.72, 0xb9b6b2); b.box(x, 0.28, 0, 2.3, 0.5, 0.34, 0xd2cfca); b.box(x, 0.34, -0.19, 2.3, 0.1, 0.05, 0xff2338, F.EMIT);
      for (const s of [-1, 1]) b.box(x + s * 0.95, 0.78, 0, 0.1, 0.6, 0.1, ST);
      for (let k = 0; k < 4; k++) b.box(x - 0.825 + k * 0.55, 0.95, -0.07, 0.55, 0.36, 0.06, k % 2 ? W : 0xe0162b);
    }
    for (const s of [-1, 0, 1]) { b.box(s * (w / 2 - 0.6), 0.78, 0, 0.14, 1.1, 0.14, ST); b.box(s * (w / 2 - 0.6), 1.86, 0, 0.34, 0.34, 0.34, 0xff3b1f, F.EMIT); }
  });
  const h = w / 2; R.colliders.push(G.city.collider(cx - Math.abs(px) * h - Math.abs(dx) * 0.4, cz - Math.abs(pz) * h - Math.abs(dz) * 0.4, cx + Math.abs(px) * h + Math.abs(dx) * 0.4, cz + Math.abs(pz) * h + Math.abs(dz) * 0.4, 1.2, 'wall'));
}
// the wall on the outside of a turn: three black screens, two big arrows each, running the way you have to go (s = 1: to the right)
function wall(b, arrows, x, y, z, yaw, s) {
  const c = Math.cos(yaw), n = Math.sin(yaw), P = (lx, ly, lz) => [x + lx * c + lz * n, y + ly, z - lx * n + lz * c];
  place(b, x, y, z, yaw, () => {
    for (let k = -1; k <= 1; k++) { b.box(k * 4.5, 0.75, 0, 4.36, 2.6, 0.22, 0x08080c); b.box(k * 4.5, 3.35, 0, 4.36, 0.1, 0.3, W, F.EMIT); for (const q of [-1.7, 1.7]) { b.box(k * 4.5 + q, 0, -0.1, 0.16, 0.8, 0.16, ST); b.box(k * 4.5 + q, 0, -0.7, 0.16, 0.12, 1.2, ST); } }
    for (let k = 0; k < 12; k++) b.box(-6.1 + k * 1.11, 0.5, 0.02, 1.11, 0.25, 0.24, k % 2 ? W : 0xe0162b, F.EMIT);
  });
  for (let k = 0; k < 6; k++) {
    const cx = (-5.6 + k * 2.24) * s, a = 0.62 * s, t = 0.72 * s, A = arrows[k % 3], z0 = 0.13, y0 = 1.02, y1 = 2.05, y2 = 3.08, Q = (p, q, r, u) => A.push(...P(...p), ...P(...q), ...P(...r), ...P(...r), ...P(...q), ...P(...u));
    Q([cx - a, y0, z0], [cx - a + t, y0, z0], [cx + a - t * 0.5, y1, z0], [cx + a + t * 0.5, y1, z0]); Q([cx + a - t * 0.5, y1, z0], [cx + a + t * 0.5, y1, z0], [cx - a, y2, z0], [cx - a + t, y2, z0]);
  }
}
function mark(b, x, y, z, yaw, word, hex) { place(b, x, y, z, yaw, () => { b.box(0, 0, 0, 0.1, 1.3, 0.1, ST); b.box(0, 1.3, 0, 1.5, 1, 0.08, DK); b.box(0, 1.3, 0.03, 1.5, 0.1, 0.06, hex, F.EMIT); text(b, word, 0, 1.55, 0.05, 0.115, W, F.EMIT); }); }
function line(b, x, y, z, yaw, w) { place(b, x, y + 0.04, z, yaw, () => { const n = Math.max(6, Math.round(w / 0.8)), q = w / n; for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) flat(b, -w / 2 + i * q, -1.2 + j * 0.8, -w / 2 + (i + 1) * q, -0.4 + j * 0.8, (i + j) % 2 ? W : 0x0c0c10); }); }
function gantry(b, x, y, z, yaw, w, word, hex, fin) {
  place(b, x, y, z, yaw + Math.PI, () => {
    for (const s of [-1, 1]) { for (const q of [-0.3, 0.3]) { b.box(s * w / 2, 0, q, 0.16, 7.2, 0.16, ST); b.box(s * (w / 2 - 0.6), 0, q, 0.16, 7.2, 0.16, ST); } for (let k = 0; k < 7; k++) b.box(s * (w / 2 - 0.3), 0.5 + k, 0, 0.6, 0.1, 0.7, ST); b.box(s * (w / 2 - 0.3), 0, 0, 1.6, 0.4, 1.6, DK); b.box(s * (w / 2 - 0.3), 0.6, 0.38, 0.12, 5.2, 0.06, hex, F.EMIT); }
    b.box(0, 5.5, 0, w, 1.75, 0.5, 0x08080c); b.box(0, 7.25, 0, w, 0.12, 0.7, hex, F.EMIT); b.box(0, 5.4, 0, w, 0.1, 0.7, hex, F.EMIT);
    if (!fin) b.box(0, 4.35, 0, 5, 1.05, 0.4, 0x08080c);
  });
  for (const r of [0, Math.PI]) place(b, x, y, z, yaw + r, () => { // both faces
    const n = 5, q = 0.44; for (const s of [-1, 1]) for (let i = 0; i < (fin ? n + 3 : n); i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) b.box(s * (w / 2 - 0.45 - i * q), 5.5 + j * q, 0.26, q, q, 0.02, W, F.EMIT);
    text(b, word, 0, 5.87, 0.28, 0.2, hex, F.EMIT);
  });
}
function ad(b, x, y, z, yaw, word, bg, fg) { place(b, x, y, z, yaw, () => { b.box(0, 0, 0, 5.2, 0.95, 0.14, bg); b.box(0, 0.95, 0, 5.2, 0.05, 0.2, W, F.EMIT); for (const s of [-1, 1]) b.box(s * 2.2, 0, -0.35, 0.1, 0.1, 0.7, ST); text(b, word, 0, 0.21, 0.085, textPx(word, 4.4, 0.55), fg, F.EMIT); }); }
function flag(b, x, y, z, yaw, s, c) { place(b, x, y, z, yaw + Math.PI, () => { b.cyl(0, 0, 0, 0.05, 4.6, 6, 0xdadde2, F.METAL); b.box(0, 0, 0, 0.7, 0.1, 0.7, DK); for (let k = 0; k < 6; k++) b.box(s * (0.42 + 0.05 * Math.sin(k)), 1.3 + k * 0.54, 0, 0.8 - Math.abs(k - 2.6) * 0.05, 0.54, 0.03, k % 2 ? c : 0x101016, F.EMIT); }); }
