// Metrorail: the elevated guideway (built into the city chunks) and the trains that run on it.
// Trains shuttle between MIA Airport and Brickell, stopping at every station, one track per direction.
import * as THREE from './three.js';
import { GeoBuilder, F } from './models.js';
import { G } from './game.js';
import { MAT } from './render.js';
import { RAIL } from './map.js';
import { text, textPx } from './archi.js';

const DECK = RAIL.y;          // top of the deck
const TRACK = 1.65;           // track offset from the centre line
const CAR = 14, GAPC = 1.0, CARS = 3;

// dense centre line with rounded corners, plus arc-length lookup
let PATH = null;
export function railPath() {
  if (PATH) return PATH;
  const P = RAIL.pts, R = RAIL.turn, pts = [];
  const push = (x, z) => { const l = pts[pts.length - 1]; if (!l || Math.hypot(l[0] - x, l[1] - z) > 0.01) pts.push([x, z]); };
  push(P[0][0], P[0][1]);
  for (let i = 1; i < P.length - 1; i++) {
    const [ax, az] = P[i - 1], [bx, bz] = P[i], [cx, cz] = P[i + 1];
    const l1 = Math.hypot(bx - ax, bz - az), l2 = Math.hypot(cx - bx, cz - bz);
    const d1 = [(bx - ax) / l1, (bz - az) / l1], d2 = [(cx - bx) / l2, (cz - bz) / l2];
    const s = [bx - d1[0] * R, bz - d1[1] * R], e = [bx + d2[0] * R, bz + d2[1] * R];
    // straight run with a sample every 10 m, then a quadratic curve through the corner
    const n0 = Math.ceil(Math.hypot(s[0] - pts[pts.length - 1][0], s[1] - pts[pts.length - 1][1]) / 10);
    const st = pts[pts.length - 1].slice();
    for (let k = 1; k <= n0; k++) push(st[0] + (s[0] - st[0]) * k / n0, st[1] + (s[1] - st[1]) * k / n0);
    for (let k = 1; k <= 10; k++) { const t = k / 10, u = 1 - t; push(u * u * s[0] + 2 * u * t * bx + t * t * e[0], u * u * s[1] + 2 * u * t * bz + t * t * e[1]); }
  }
  const end = P[P.length - 1], st = pts[pts.length - 1].slice();
  const n1 = Math.ceil(Math.hypot(end[0] - st[0], end[1] - st[1]) / 10);
  for (let k = 1; k <= n1; k++) push(st[0] + (end[0] - st[0]) * k / n1, st[1] + (end[1] - st[1]) * k / n1);
  const S = [0];
  for (let i = 1; i < pts.length; i++) S.push(S[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const len = S[S.length - 1];
  // position + heading at arc length s, shifted sideways by off (right of travel = +)
  const at = (s, off = 0) => {
    s = Math.max(0, Math.min(len, s));
    let lo = 0, hi = S.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S[m] <= s) lo = m; else hi = m; }
    const t = (s - S[lo]) / Math.max(1e-6, S[hi] - S[lo]);
    const dx = pts[hi][0] - pts[lo][0], dz = pts[hi][1] - pts[lo][1], l = Math.hypot(dx, dz) || 1;
    return { x: pts[lo][0] + dx * t - dz / l * off, z: pts[lo][1] + dz * t + dx / l * off, dx: dx / l, dz: dz / l };
  };
  // arc length of the point on the line closest to (x, z)
  const project = (x, z) => {
    let best = 0, bd = 1e18;
    for (let i = 1; i < pts.length; i++) {
      const [ax, az] = pts[i - 1], [bx, bz] = pts[i], vx = bx - ax, vz = bz - az, L2 = vx * vx + vz * vz || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / L2));
      const d = (ax + vx * t - x) ** 2 + (az + vz * t - z) ** 2;
      if (d < bd) { bd = d; best = S[i - 1] + Math.sqrt(L2) * t; }
    }
    return best;
  };
  const stations = RAIL.stations.map((st) => ({ ...st, s: project(st.x, st.z) })).sort((a, b) => a.s - b.s);
  PATH = { pts, S, len, at, project, stations };
  return PATH;
}

// ------------------------------------------------------------------ static geometry
export function buildMetro(city) {
  const P = railPath(), m = city.map;
  const nearNode = (x, z) => m.nodes.some((n) => Math.abs(n.x - x) < (n.size || 8) + 3 && Math.abs(n.z - z) < (n.size || 8) + 3);
  const CONC = 0xbdb8ae, DARK = 0x8f8a82;
  for (let i = 1; i < P.pts.length; i++) {
    const [ax, az] = P.pts[i - 1], [bx, bz] = P.pts[i];
    const mx = (ax + bx) / 2, mz = (az + bz) / 2, len = Math.hypot(bx - ax, bz - az), yaw = Math.atan2(bx - ax, bz - az);
    const b = city.B(mx, mz);
    b.push(new THREE.Matrix4().makeTranslation(mx, 0, mz).multiply(new THREE.Matrix4().makeRotationY(yaw)));
    b.box(0, DECK - 0.5, 0, 5.4, 0.5, len + 0.06, CONC);                         // deck slab
    b.box(0, DECK - 1.6, 0, 3.0, 1.1, len + 0.06, DARK, 255, { top: false });     // box girder
    b.box(-2.55, DECK, 0, 0.3, 0.75, len + 0.06, CONC, 255, { bottom: false });   // parapets
    b.box(2.55, DECK, 0, 0.3, 0.75, len + 0.06, CONC, 255, { bottom: false });
    for (const t of [-TRACK, TRACK]) for (const r of [-0.72, 0.72]) b.box(t + r, DECK, 0, 0.09, 0.16, len + 0.06, 0x6e6a66, F.METAL, { bottom: false });
    b.pop();
    // the guideway is solid for helicopters and planes, cars drive underneath
    const pad = 2.8;
    city.collider(Math.min(ax, bx) - pad, Math.min(az, bz) - pad, Math.max(ax, bx) + pad, Math.max(az, bz) + pad, DECK + 0.75, 'rail', DECK - 1.7);
  }
  // T-shaped piers in the middle of the road, never inside an intersection
  for (let s = 6; s < P.len - 2; s += 24) {
    const p = P.at(s);
    if (nearNode(p.x, p.z)) continue;
    const yaw = Math.atan2(p.dx, p.dz), b = city.B(p.x, p.z);
    b.push(new THREE.Matrix4().makeTranslation(p.x, 0, p.z).multiply(new THREE.Matrix4().makeRotationY(yaw)));
    b.box(0, 0, 0, 1.3, DECK - 2.6, 1.3, CONC);
    b.taper(0, DECK - 2.6, 0, 1.3, 1.3, 1.0, 4.6, 1.6, CONC);
    b.box(0, 0, 0, 1.7, 0.45, 1.7, 0xd8d2c4, 255, { bottom: false }); // crash barrier around the base
    b.pop();
    city.collider(p.x - 0.75, p.z - 0.75, p.x + 0.75, p.z + 0.75, DECK - 1.6, 'pole');
  }
  // stations: side platforms, a long canopy, glass wind screens and the name on both ends
  for (const st of P.stations) {
    const p = P.at(st.s), yaw = Math.atan2(p.dx, p.dz);
    const b = city.B(p.x, p.z), d = city.D(p.x, p.z), L = 46;
    const M = new THREE.Matrix4().makeTranslation(p.x, 0, p.z).multiply(new THREE.Matrix4().makeRotationY(yaw));
    b.push(M); d.push(M);
    for (const sd of [-1, 1]) {
      const x = sd * 4.3;
      b.box(x, DECK - 0.5, 0, 3.4, 1.4, L, 0xd8d2c4, 255, { bottom: true });        // platform
      d.box(sd * 2.75, DECK + 0.89, 0, 0.5, 0.02, L, 0xffd23f);                     // yellow edge
      b.box(sd * 6.05, DECK + 0.9, 0, 0.1, 2.4, L, 0x9fc4d8, F.GLASS, { bottom: false }); // wind screen
      for (let z = -L / 2 + 2; z <= L / 2 - 2; z += 7) {
        d.box(x + sd * 1.2, DECK + 0.9, z, 0.25, 4.0, 0.25, 0x2a5a8a, F.METAL, { bottom: false, top: false });
        if (Math.abs(z) < L / 2 - 4) { d.box(x - sd * 0.2, DECK + 0.9, z + 3.5, 1.8, 0.45, 0.45, 0x8a5a33, 255, { bottom: false }); }
      }
    }
    // the station sits on two wide T-piers in the middle of the road (out of the traffic lanes)
    for (const z of [-L / 2 + 5, L / 2 - 5]) { b.box(0, 0, z, 1.4, DECK - 2.6, 1.4, 0xbdb8ae); b.taper(0, DECK - 2.6, z, 1.4, 1.4, 1.1, 11.5, 2.2, 0xbdb8ae); b.box(0, 0, z, 1.8, 0.45, 1.8, 0xd8d2c4, 255, { bottom: false }); }
    // canopy (white wave roof) + lights underneath
    b.hexa([[-6.6, DECK + 4.9, -L / 2], [6.6, DECK + 4.9, -L / 2], [6.6, DECK + 4.9, L / 2], [-6.6, DECK + 4.9, L / 2],
      [-6.6, DECK + 5.3, -L / 2], [6.6, DECK + 5.3, -L / 2], [6.6, DECK + 5.3, L / 2], [-6.6, DECK + 5.3, L / 2]], 0xf4f4f0, 255, { bottom: true });
    b.hexa([[-3.2, DECK + 5.3, -L / 2], [3.2, DECK + 5.3, -L / 2], [3.2, DECK + 5.3, L / 2], [-3.2, DECK + 5.3, L / 2],
      [-1.4, DECK + 6.5, -L / 2], [1.4, DECK + 6.5, -L / 2], [1.4, DECK + 6.5, L / 2], [-1.4, DECK + 6.5, L / 2]], 0xf4f4f0, 255);
    for (let z = -L / 2 + 3; z < L / 2 - 2; z += 6) d.box(0, DECK + 4.82, z, 8, 0.08, 0.6, 0xfff2d0, F.EMIT, { top: false });
    for (const ez of [-L / 2 - 0.02, L / 2 + 0.02]) {
      const sgn = ez < 0 ? -1 : 1;
      d.push(new THREE.Matrix4().makeTranslation(0, 0, ez).multiply(new THREE.Matrix4().makeRotationY(sgn < 0 ? Math.PI : 0)));
      d.box(0, DECK + 3.4, 0.05, 10, 1.3, 0.12, 0x1d4f8a, 255, { back: false });
      const px = textPx(st.name, 9, 0.8);
      text(d, st.name, 0, DECK + 3.4 + (1.3 - px * 5) / 2, 0.12, px, 0xffffff, F.EMIT);
      d.pop();
    }
    b.pop(); d.pop();
    city.collider(p.x - 8, p.z - 8, p.x + 8, p.z + 8, DECK + 6.5, 'rail', DECK - 2.7);
    for (const z of [-L / 2 + 5, L / 2 - 5]) { const q = P.at(st.s + z); city.collider(q.x - 0.9, q.z - 0.9, q.x + 0.9, q.z + 0.9, DECK - 1.6, 'pole'); }
  }
}

// ------------------------------------------------------------------ trains
function carGeometry() {
  const b = new GeoBuilder();
  const W = 3.05, H = 3.5, L = CAR, y0 = 0.7;
  const silver = 0xd6dbe0;
  b.box(0, y0, 0, W, H, L, silver, F.METAL, { bottom: true });
  // window band, stripes, doors
  for (const s of [-1, 1]) {
    const x = s * (W / 2 + 0.01);
    const q = (z0, z1, ya, yb, col, flag = 255) => s > 0
      ? b.quad([x, ya, z1], [x, ya, z0], [x, yb, z0], [x, yb, z1], col, flag)
      : b.quad([x, ya, z0], [x, ya, z1], [x, yb, z1], [x, yb, z0], col, flag);
    q(-L / 2 + 0.6, L / 2 - 0.6, y0 + 1.75, y0 + 2.75, 0x1b2a3a, F.EMIT);
    q(-L / 2, L / 2, y0 + 1.1, y0 + 1.3, 0xff7b1a);
    q(-L / 2, L / 2, y0 + 0.85, y0 + 1.05, 0x2bb24c);
    for (const dz of [-L / 4, L / 4]) q(dz - 0.75, dz + 0.75, y0 + 0.2, y0 + 3.0, 0xaeb4ba, F.METAL);
  }
  // cab windows + lights at both ends
  for (const s of [-1, 1]) {
    const z = s * (L / 2 + 0.01);
    const q = (x0, x1, ya, yb, col, flag = 255) => s > 0
      ? b.quad([x0, ya, z], [x1, ya, z], [x1, yb, z], [x0, yb, z], col, flag)
      : b.quad([x1, ya, z], [x0, ya, z], [x0, yb, z], [x1, yb, z], col, flag);
    q(-1.3, 1.3, y0 + 1.8, y0 + 2.9, 0x1b2a3a, F.EMIT);
    q(-1.3, -0.9, y0 + 0.6, y0 + 0.85, 0xfff2c0, F.EMIT); q(0.9, 1.3, y0 + 0.6, y0 + 0.85, 0xfff2c0, F.EMIT);
  }
  // roof units + bogies
  b.box(0, y0 + H, -L / 4, 1.6, 0.4, 2.4, 0xaeb4ba, F.METAL);
  b.box(0, y0 + H, L / 4, 1.6, 0.4, 2.4, 0xaeb4ba, F.METAL);
  for (const z of [-L / 2 + 2.5, L / 2 - 2.5]) b.box(0, 0.05, z, 2.4, 0.7, 2.6, 0x2a2a2a);
  return b.build();
}

export class Metro {
  constructor(scene) {
    this.P = railPath();
    const st = this.P.stations;
    // three trains spread over the line
    this.trains = [
      { s: st[0].s, dir: 1, v: 0, wait: 4 },
      { s: st[2].s, dir: -1, v: 0, wait: 2 },
      { s: st[st.length - 1].s, dir: -1, v: 0, wait: 6 },
    ];
    for (const t of this.trains) t.target = this.nextStop(t);
    this.mesh = new THREE.InstancedMesh(carGeometry(), MAT.inst, this.trains.length * CARS);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = !!(G.R && G.R.ultra);
    scene.add(this.mesh);
    this.m4 = new THREE.Matrix4();
    this.place();
  }
  nextStop(t) {
    const st = this.P.stations;
    const ahead = st.filter((x) => (x.s - t.s) * t.dir > 0.5).sort((a, b) => (a.s - b.s) * t.dir);
    if (ahead.length) return ahead[0].s;
    t.dir = -t.dir; // end of the line: change ends
    return this.nextStop(t);
  }
  update(dt) {
    for (const t of this.trains) {
      if (t.wait > 0) { t.wait -= dt; if (t.wait <= 0) t.target = this.nextStop(t); continue; }
      const left = (t.target - t.s) * t.dir;
      t.v = Math.min(17, Math.sqrt(2 * 1.0 * Math.max(0, left)) + 0.3, t.v + 1.3 * dt);
      const step = t.v * dt;
      if (step >= left) { t.s = t.target; t.v = 0; t.wait = 9; }
      else t.s += step * t.dir;
    }
    this.place();
  }
  place() {
    const P = this.P, m4 = this.m4;
    let i = 0;
    for (const t of this.trains) {
      const off = TRACK * t.dir; // keep right
      for (let k = 0; k < CARS; k++) {
        const sc = t.s - t.dir * (CAR / 2 + k * (CAR + GAPC));
        const a = P.at(sc - 5, off), b = P.at(sc + 5, off);
        const yaw = Math.atan2(b.x - a.x, b.z - a.z);
        m4.makeRotationY(yaw).setPosition((a.x + b.x) / 2, DECK + 0.16, (a.z + b.z) / 2);
        this.mesh.setMatrixAt(i++, m4);
      }
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
