// Sat-nav for the city's road graph. A turn-aware A* (it drives on the right: right turns are cheap, left turns
// cost a little, U-turns a lot, avenues and highways are faster), from the exact spot on the road you're on, the
// way you're facing, to the exact spot on the destination's own street. Out comes the line to draw, an ETA and
// turn-by-turn steps with street names. Aircraft fly straight; walkers don't care about turns.
import { angDiff } from './game.js';

const WALK = 5.2;                       // m/s, a jog with the odd sprint
const roadSpeed = (e) => (e.road && e.road.ferry ? 6 : e.highway ? 31 : e.w >= 20 ? 25 : e.w >= 18 ? 22 : e.w >= 14 ? 16 : 12.5); // m/s
const TURN = { car: { straight: 0, slight: 1, right: 4, left: 7, sharp: 9, uturn: 28 }, foot: { straight: 0, slight: 0.3, right: 0.6, left: 0.6, sharp: 0.8, uturn: 2 } };
const COMPASS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
export const compass = (hx, hz) => COMPASS[((Math.round(Math.atan2(hx, -hz) / (Math.PI / 4)) % 8) + 8) % 8];

// what kind of turn takes you from heading 1 to heading 2 (x east, z south: a positive cross is a right turn)
export function turnKind(h1x, h1z, h2x, h2z) {
  const dot = h1x * h2x + h1z * h2z, cross = h1x * h2z - h1z * h2x;
  if (dot > 0.94) return 'straight';
  if (dot < -0.94) return 'uturn';
  const side = cross > 0 ? 'right' : 'left';
  if (dot > 0.55) return 'slight-' + side;
  if (dot < -0.35) return 'sharp-' + side;
  return side;
}
const turnCost = (T, k) => (k === 'straight' ? T.straight : k === 'uturn' ? T.uturn : k.startsWith('slight') ? T.slight : k.startsWith('sharp') ? T.sharp : k === 'right' ? T.right : T.left);

export class Heap {
  constructor() { this.k = []; this.v = []; }
  get size() { return this.k.length; }
  push(k, v) {
    const K = this.k, V = this.v; let i = K.length; K.push(k); V.push(v);
    while (i > 0) { const p = (i - 1) >> 1; if (K[p] <= k) break; K[i] = K[p]; V[i] = V[p]; i = p; }
    K[i] = k; V[i] = v;
  }
  pop() {
    const K = this.k, V = this.v, top = V[0], lk = K.pop(), lv = V.pop(), n = K.length;
    if (n) {
      let i = 0;
      for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && K[c + 1] < K[c]) c++; if (K[c] >= lk) break; K[i] = K[c]; V[i] = V[c]; i = c; }
      K[i] = lk; V[i] = lv;
    }
    return top;
  }
}

// where on the road graph a point is. heading (hx, hz) lines junction ties up with the way you're facing
export function snap(m, x, z, hx = 0, hz = 0) {
  let best = null, bs = Infinity;
  for (const e of m.edges) {
    const A = m.nodes[e.a];
    const t = Math.max(0, Math.min(e.len, (x - A.x) * e.dx + (z - A.z) * e.dz));
    const px = A.x + e.dx * t, pz = A.z + e.dz * t, d = Math.hypot(px - x, pz - z);
    const sc = d - (hx || hz ? Math.abs(e.dx * hx + e.dz * hz) * 8 : 0);
    if (sc < bs) { bs = sc; best = { edge: e, t, x: px, z: pz, d }; }
  }
  return best;
}

// opts: { mode: 'car' | 'foot' | 'air', hx, hz (unit heading, 0 if none), speed (m/s, for aircraft), moving }
export function plan(m, sx, sz, gx, gz, opts = {}) {
  const mode = opts.mode || 'car';
  if (mode === 'air') return airPlan(sx, sz, gx, gz, opts.speed || 40);
  const T = TURN[mode === 'foot' ? 'foot' : 'car'];
  const sp = mode === 'foot' ? (e) => (e.road && e.road.ferry ? 6 : WALK) : roadSpeed;
  const hx = opts.hx || 0, hz = opts.hz || 0, faced = !!(hx || hz);
  const from = snap(m, sx, sz, mode === 'car' && opts.moving ? hx : 0, mode === 'car' && opts.moving ? hz : 0);
  const to = snap(m, gx, gz);
  if (!from || !to) return airPlan(sx, sz, gx, gz, WALK);
  const E = m.edges, N = m.nodes, nE = E.length, GOAL = nE * 2;
  // a state is "arrived at a node along a directed edge": 2*edge + 0 (a -> b, at b) or + 1 (b -> a, at a)
  const g = new Float64Array(GOAL + 1).fill(Infinity), came = new Int32Array(GOAL + 1).fill(-1), done = new Uint8Array(GOAL + 1);
  const head = (d) => (d & 1 ? E[d >> 1].a : E[d >> 1].b);
  const hdx = (d) => (d & 1 ? -E[d >> 1].dx : E[d >> 1].dx), hdz = (d) => (d & 1 ? -E[d >> 1].dz : E[d >> 1].dz);
  const vmax = mode === 'foot' ? WALK : 31;
  const hGoal = (n) => Math.hypot(N[n].x - to.x, N[n].z - to.z) / vmax;
  const H = new Heap();
  // turning round where you stand: a car that's facing (let alone driving) the other way pays for it
  const back = mode === 'car' && faced ? (opts.moving ? T.uturn : T.uturn * 0.4) : 0;
  const es = from.edge, ve = sp(es);
  const seed = (d, cost) => { if (cost < g[d]) { g[d] = cost; came[d] = -2; H.push(cost + hGoal(head(d)), d); } };
  seed(es.id * 2, (es.len - from.t) / ve + (es.dx * hx + es.dz * hz < -0.2 ? back : 0));
  seed(es.id * 2 + 1, from.t / ve + (-es.dx * hx - es.dz * hz < -0.2 ? back : 0));
  // the destination is on the road I'm on
  if (to.edge === es) {
    const fwd = to.t >= from.t, ahead = fwd ? es.dx * hx + es.dz * hz : -es.dx * hx - es.dz * hz;
    const c = Math.abs(to.t - from.t) / ve + (ahead < -0.2 ? back : 0);
    if (c < g[GOAL]) { g[GOAL] = c; came[GOAL] = -2; H.push(c, GOAL); }
  }
  const eg = to.edge, vg = sp(eg);
  while (H.size) {
    const d = H.pop();
    if (done[d]) continue;
    done[d] = 1;
    if (d === GOAL) break;
    const n = head(d), ix = hdx(d), iz = hdz(d), gd = g[d];
    // the destination's own street starts here
    if (n === eg.a || n === eg.b) {
      const along = n === eg.a ? 0 : 1, ox = along ? -eg.dx : eg.dx, oz = along ? -eg.dz : eg.dz;
      const c = gd + turnCost(T, turnKind(ix, iz, ox, oz)) + (along ? eg.len - to.t : to.t) / vg;
      if (c < g[GOAL]) { g[GOAL] = c; came[GOAL] = d; H.push(c, GOAL); }
    }
    for (const eid of N[n].edges) {
      const e = E[eid], nd = eid * 2 + (e.a === n ? 0 : 1);
      if (done[nd]) continue;
      const k = turnKind(ix, iz, nd & 1 ? -e.dx : e.dx, nd & 1 ? -e.dz : e.dz);
      // U-turns only where the road ends (or on foot)
      if (k === 'uturn' && mode === 'car' && N[n].edges.length > 1) continue;
      const c = gd + turnCost(T, k) + e.len / sp(e);
      if (c < g[nd]) { g[nd] = c; came[nd] = d; H.push(c + hGoal(head(nd)), nd); }
    }
  }
  if (!isFinite(g[GOAL])) return airPlan(sx, sz, gx, gz, mode === 'foot' ? WALK : 15, true);
  const seq = [];
  for (let d = came[GOAL]; d >= 0; d = came[d]) seq.push(d);
  seq.reverse();
  // the polyline: (walk to the road) -> along the roads -> the spot on the destination's street -> (off-road leg)
  const pts = [], legs = [];
  const push = (x, z, road, off, stub) => { const p = pts[pts.length - 1]; if (p && Math.hypot(p.x - x, p.z - z) < 0.5) return; if (p) legs.push({ road, off: !!off, stub: !!stub }); pts.push({ x, z }); };
  pts.push({ x: sx, z: sz });
  // a few metres from the kerb to the road (or the road to the door) aren't worth a step of their own
  if (from.d > 0.5) push(from.x, from.z, from.d > 12 ? null : es.road, from.d > 12, from.d <= 12);
  for (let i = 0; i < seq.length; i++) { const nn = N[head(seq[i])]; push(nn.x, nn.z, i === 0 ? es.road : E[seq[i] >> 1].road); }
  push(to.x, to.z, seq.length ? eg.road : es.road);
  const offEnd = Math.hypot(gx - to.x, gz - to.z);
  if (offEnd > 0.5) push(gx, gz, offEnd > 12 ? null : eg.road, offEnd > 12, offEnd <= 12);
  return finish(pts, legs, g[GOAL] + (from.d + offEnd) / WALK * (mode === 'foot' ? 1 : 0.6), mode, mode === 'car' && faced ? [hx, hz] : null);
}

function airPlan(sx, sz, gx, gz, v, off) {
  const pts = [{ x: sx, z: sz }, { x: gx, z: gz }];
  return finish(pts, [{ road: null, off: !!off, air: !off }], Math.hypot(gx - sx, gz - sz) / v, off ? 'foot' : 'air');
}

// cumulative distances + the turn-by-turn list. face: the car's heading, to tell you to turn round first
function finish(pts, legs, secs, mode, face) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
  const len = cum[cum.length - 1];
  const hd = (i) => { const a = pts[i], b = pts[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z) || 1; return [(b.x - a.x) / l, (b.z - a.z) / l]; };
  const name = (L) => (L.road ? L.road.name : null);
  const steps = [];
  const S = legs.map((L, i) => i).filter((i) => !legs[i].stub);
  if (!S.length) { steps.push({ kind: 'arrive', side: '', text: '', x: pts[pts.length - 1].x, z: pts[pts.length - 1].z, at: len }); return { pts, legs, cum, len, secs, steps, mode }; }
  // depart
  { const i0 = S[0], [x0, z0] = hd(i0), L = legs[i0], nx = S[1] !== undefined ? legs[S[1]] : null;
    const turn = face && !L.off && x0 * face[0] + z0 * face[1] < -0.3;
    const text = L.air ? `Fly ${compass(x0, z0)}` : L.off ? (nx && name(nx) ? `Head ${compass(x0, z0)} to ${name(nx)}` : `Head ${compass(x0, z0)}`) : `${turn ? 'Turn around and head' : 'Head'} ${compass(x0, z0)} on ${name(L)}`;
    steps.push({ kind: turn ? 'uturn' : L.air ? 'fly' : 'depart', text, road: name(L), x: pts[i0].x, z: pts[i0].z, at: cum[i0] }); }
  for (let j = 1; j < S.length; j++) {
    const ia = S[j - 1], ib = S[j], A = legs[ia], B = legs[ib];
    const [ax, az] = hd(ia), [bx, bz] = hd(ib);
    const k = turnKind(ax, az, bx, bz);
    const same = name(A) === name(B) && !A.off === !B.off;
    if (same && (k === 'straight' || k.startsWith('slight'))) continue;
    let text;
    if (B.off) text = `Leave the road, head ${compass(bx, bz)}`;
    else if (A.off) text = `Join ${name(B)}${k === 'straight' ? '' : ', heading ' + compass(bx, bz)}`;
    else if (k === 'uturn') text = same ? 'Make a U-turn' : `Make a U-turn onto ${name(B)}`;
    else if (k === 'straight') text = `Continue onto ${name(B)}`;
    else text = `${k.startsWith('slight') ? 'Bear' : k.startsWith('sharp') ? 'Turn sharp' : 'Turn'} ${k.endsWith('left') ? 'left' : 'right'} onto ${name(B)}`;
    steps.push({ kind: B.off ? 'off' : A.off ? 'join' : k, text, road: name(B), x: pts[ib].x, z: pts[ib].z, at: cum[ib] });
  }
  // arrive (which side of the street is the door on?)
  { const n = pts.length, il = S[S.length - 1], last = legs[il];
    let side = '';
    if (!last.off && !last.air) {
      const a = pts[il], b = pts[il + 1], c = pts[n - 1];
      const cr = (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x);
      side = Math.abs(cr) < 1 ? '' : cr > 0 ? 'right' : 'left';
    }
    steps.push({ kind: 'arrive', side, text: '', x: pts[n - 1].x, z: pts[n - 1].z, at: len }); }
  return { pts, legs, cum, len, secs, steps, mode };
}

// where along a plan a point is, searching segments [i0, i0 + span): {i, t, s, d, x, z}
export function project(P, x, z, i0 = 0, span = 8) {
  let best = null;
  const pts = P.pts;
  for (let i = Math.max(0, i0); i < Math.min(pts.length - 1, i0 + span); i++) {
    const a = pts[i], b = pts[i + 1], ex = b.x - a.x, ez = b.z - a.z, L2 = ex * ex + ez * ez || 1;
    const t = Math.max(0, Math.min(1, ((x - a.x) * ex + (z - a.z) * ez) / L2));
    const px = a.x + ex * t, pz = a.z + ez * t, d = Math.hypot(px - x, pz - z);
    if (!best || d < best.d - 0.5) best = { i, t, s: P.cum[i] + (P.cum[i + 1] - P.cum[i]) * t, d, x: px, z: pz };
  }
  return best || { i: 0, t: 0, s: 0, d: Math.hypot(pts[0].x - x, pts[0].z - z), x: pts[0].x, z: pts[0].z };
}

export const fmtDist = (m) => (m >= 995 ? `${(m / 1000).toFixed(m >= 9950 ? 0 : 1)} km` : `${Math.max(10, Math.round(m / 10) * 10)} m`);
export const fmtEta = (s) => (s < 90 ? '1 min' : s < 3600 ? `${Math.round(s / 60)} min` : `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min`);
export { angDiff };
