// Miami International while you're in it: rooms that appear as you come near, escalators and walkways that carry you,
// bags going round, a departures board that follows the real flights outside, passengers, staff, announcements, and the
// things you can do there: fly to any airfield, rent a car, eat, shop, help yourself to a suitcase.
import * as THREE from './three.js';
import { G, bus, rand, pick, chance, angDiff, fmtMoney } from './game.js';
import { F, GeoBuilder } from './models.js';
import { MAT } from './render.js';
import { AIRPORT, AIRFIELDS } from './map.js';
import { Character, randomPedLook } from './characters.js';
import * as FN from './furniture.js';
import * as K from './inkit.js';
import { CX, ZN, ZS, ZW, U, OPEN_GATE } from './terminal.js';
import { ROOMS, buildRoom, BELTS, CAROUSELS, LINES, ARCHES, gx } from './terminalin.js';
import { place } from './airfields.js';
import { openShop } from './shopui.js';
import { openStore } from './storebuy.js';

const PI = Math.PI, T = AIRPORT.terminal, N = AIRPORT.north, PER = 600;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _c = new THREE.Color();
const CITY = ['HAVANA', 'NEW YORK', 'NASSAU', 'BOGOTA', 'CANCUN', 'MADRID', 'CHICAGO', 'SAN JUAN', 'LIMA', 'TORONTO', 'KINGSTON', 'SAO PAULO', 'ATLANTA', 'LISBON', 'MEXICO CITY', 'AUSTIN'];
const CODE = ['SJ', 'VA', 'GX', 'PA', 'FL', 'TR', 'CA', 'BW'];
const flight = (i) => ({ no: `${CODE[(i * 3) % 8]} ${103 + (i * 137) % 860}`, line: LINES[(i * 3) % 8][0], city: CITY[i % 16] });
const BAGS = [0x23344d, 0xc4232b, 0x2f6b3f, 0x8a5c3c, 0xffbf3c, 0x6b4de0, 0x18a6a0, 0xff6f9a, 0x2a2d33, 0xd9d2c4];

// ---------------------------------------------------------------- where people walk (metres from the middle, z, floor)
const NODES = [], link = (a, b) => { NODES[a].to.push(b); NODES[b].to.push(a); }, node = (x, z, y = 0, o = {}) => { NODES.push(Object.assign({ x, z, y, to: [] }, o)); return NODES.length - 1; };
const chain = (xs, z, y) => { const id = {}; let p = -1; for (const x of xs) { id[x] = node(x, z, y); if (p >= 0) link(p, id[x]); p = id[x]; } return id; };
{
  const A = chain([-84, -71.5, -57, -29, -11, 11, 29, 57, 71.5, 84], -1010.2, 0), B = chain([-188, -168, -148, -120, -102, -88, -71.5, -57, -29, -12, 12, 29, 57, 71.5, 88, 102, 120, 148, 168, 188], -1040.4, 0);
  for (const x of [29, 57, 71.5]) for (const s of [-1, 1]) link(A[s * x], B[s * x]);
  for (const [x, a] of [[-63, -57], [-31.5, -29], [31.5, 29], [63, 57]]) { const q = node(x, -997, 0, { out: true }); link(q, A[a]); }
  { const q = node(0, -998, 0, { out: true }), m = node(0, -1006.5, 0); link(q, m); link(m, A[-11]); link(m, A[11]); }
  for (const s of [-1, 1]) { const q = node(s * 137.5, -1019, 0, { out: true }), m = node(s * 137.5, -1034, 0); link(q, m); link(m, B[s * 148]); link(m, B[s * 120]); }
  const C = chain([-19.5, -4, 4, 19.5], -1051.6, U), Wn = chain([-88.5, -55, -28], -1051.6, U), En = chain([28, 55, 88.5], -1051.6, U); link(C[-19.5], Wn[-28]); link(C[19.5], En[28]);
  for (const s of [-1, 1]) { const D = chain([20, 34, 49, 62, 88.5].map((x) => s * x), -1043.3, U); link(D[s * 20], C[s * 19.5]); link(D[s * 88.5], (s < 0 ? Wn : En)[s * 88.5]); const W = chain([94, 110, 124, 150, 168, 176].map((x) => s * x), -1047.4, U); link(W[s * 94], (s < 0 ? Wn : En)[s * 88.5]); }
  const top = node(0, -1038.6, U); for (const x of ARCHES) { const a = node(x, -1043, U), c = node(x, -1048.6, U); link(top, a); link(a, c); link(c, C[x < -8 ? -19.5 : x > 8 ? 19.5 : x]); }
}
class Pax { // somebody with a plane to catch, sooner or later
  constructor(c, n) { this.c = c; this.at = n; this.prev = -1; this.v = rand(1.05, 1.45); this.wait = chance(0.4) ? rand(1, 6) : 0; this.flee = 0; this.next(); }
  next() { const o = NODES[this.at].to.filter((k) => k !== this.prev), k = o.length ? pick(o) : this.prev; this.prev = this.at; this.to = k; const n = NODES[k]; this.tx = CX + n.x + rand(-0.7, 0.7); this.tz = n.z + rand(-0.45, 0.45); }
  scare() { if (this.flee > 0) return; this.flee = 14; this.wait = 0; this.c.pose.activity = null; if (chance(0.3)) bus.emit('sound', 'scream', this.c.x, this.c.z); }
  update(dt) {
    const c = this.c; if (c.dead) return; if (this.flee > 0) this.flee -= dt;
    if (this.wait > 0) { this.wait -= dt; c.physics(dt, 0, 0); if (this.wait <= 0) c.pose.activity = null; return; }
    let dx = this.tx - c.x, dz = this.tz - c.z; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
    if (d < 0.6) { this.at = this.to; this.next(); if (!(this.flee > 0) && chance(0.16)) { this.wait = rand(2, 9); c.pose.activity = pick([null, null, 'think', 'listen']); } return; }
    this.stuck = Math.hypot(c.vx, c.vz) < 0.25 ? (this.stuck || 0) + dt : 0; if (this.stuck > 2) { this.stuck = 0; const t = this.to; this.to = this.at; this.at = t; this.prev = -1; const n = NODES[this.to]; this.tx = CX + n.x; this.tz = n.z; }
    const v = this.flee > 0 ? 4.6 : this.v; c.physics(dt, dx * v, dz * v, 6); c.yaw += angDiff(Math.atan2(dx, dz), c.yaw) * Math.min(1, dt * 6);
  }
}
// staff at their desks, people waiting at the gates: { x, z, y, yaw, act, job }
const POSTS = []; { const add = (x, z, y, yaw, act, job, o) => POSTS.push(Object.assign({ x: CX + x, z, y, yaw, act, job }, o));
  add(0.2, -1014.9, 0, 0, null, 'info'); for (const [x, k] of [[-64, 1], [-36, 0], [36, 2], [64, 3]]) for (const e of [-1, 1]) for (const q of [0, 2, 3]) add(x + e * 1.1, -1031.3 + q * 3.25, 0.13, e * PI / 2, 'type', 'desk', { col: LINES[(k + (e > 0 ? 4 : 0)) % 8][1] });
  for (const [x, z, y, a] of [[45, ZN + 1.2, 0, 0], [73, ZN + 1.2, 0, 0], [-84, -1036.9, U, PI], [-56, -1036.9, U, PI], [42, -1036.9, U, PI], [75.5, -1037.2, U, PI], [-184.4, -1031, U, PI], [-21, ZN + 1.7, 0, 0]]) add(x, z, y, a, null, 'till');
  for (const x of [103, 121.5, 142.5, 163.5, 184.5]) add(x + 1, ZN + 2.4, 0, 0, null, 'cook'); for (const x of [-102, -121.5, -163.5, -184.5]) add(x, ZN + 2.4, 0, 0, 'type', 'till');
  for (const x of ARCHES) { add(x - 1.3, -1047.6, U, 0.3, 'guard', 'officer'); add(x + 3.4, -1046.6, U, -PI / 2, 'sit', 'officer'); }
  gx.forEach((g, i) => { add(g + 0.9, ZN + 2.2, U, 0, 'type', 'gate', { col: LINES[(i * 3 + 1) % 8][1] }); for (const [m, w] of [[g - 7.95, 11.1], [g + 12.75, 9.5]]) { if (Math.abs(m) > 188) continue; for (const [e, q, dz, a] of [[-1, 0, 2.45, PI], [1, 1, 2.45, PI], [-1, -2, 5.65, 0], [1, -1, 5.65, 0], [1, 2, 4.65, PI]]) add(m + e * w / 4 + q * 0.62, ZN + dz, U, a, (i + q) % 2 ? 'sit' : 'sittalk', 'sitter'); } });
  for (const [x, z] of [[-104, -1048], [-112, -1048], [-176, -1048], [-53.4, -1055]]) add(x + 0.62, z, 0, 0, 'sit', 'sitter'); for (const [x, z, a] of [[98.9, -1048.7, PI], [101, -1048.7, PI], [111.4, -1050.45, 0], [123.4, -1048.75, PI], [142.9, -1050.45, 0], [98, -1033.05, PI], [171, -1033.05, PI]]) add(x, z, 0, a, 'sittalk', 'sitter');
}
const GEAR = { desk: null, officer: [0.12, 0.2, 0.38], cook: [0.95, 0.95, 0.92], till: [0.2, 0.22, 0.28], info: [0.95, 0.4, 0.35], gate: null };
const rgb = (h) => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];

// ---------------------------------------------------------------- what's on offer
const RENT = [['hatch', 120, 'Cheap, small, gets there.'], ['sedan', 160, 'Four doors and a big boot.'], ['suv', 260, 'High up, for the sand and the kids.'], ['buggy', 340, 'No roof, no doors, no regrets.'], ['coupe', 520, 'The one on the poster.'], ['muscle2', 640, 'Loud from the car park to the beach.'], ['limo', 780, 'You sit in the back of life for once.'], ['supercar', 1900, 'Deposit not refundable. Neither is the paint.']];
const picFly = (c, code) => `<svg viewBox="0 0 120 76" width="100%" height="100%" aria-hidden="true"><defs><linearGradient id="f${code}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffb347"/><stop offset=".55" stop-color="#ff5f8a"/><stop offset="1" stop-color="${c}"/></linearGradient></defs><rect width="120" height="76" rx="8" fill="url(#f${code})"/><circle cx="86" cy="34" r="14" fill="#fff3d0"/><path d="M0 58h120v18H0z" fill="#0d3b52" opacity=".55"/><path d="M26 44l30-7 12-15 7 0-5 14 16-4 6-7 5 0-4 11-9 5-19 4-4 14-6 1-2-13-19 3z" fill="#fff"/><text x="10" y="70" font-size="13" font-weight="800" fill="#fff" font-family="system-ui">${code}</text></svg>`;

export class Terminal {
  constructor(scene) {
    this.scene = scene; const R = G.city.airportRefs.term; this.rooms = ROOMS.map(() => null); this.q = 0;
    this.see = new THREE.Mesh(R.see.build(), K.glassMat()); this.far = new THREE.Mesh(R.far.build(), MAT.city); this.see.renderOrder = 3; for (const m of [this.see, this.far]) { m.matrixAutoUpdate = false; scene.add(m); } G.city.airportRefs.term = null;
    // stairs that move (and plates, on the walkways), one box each
    { const b = new GeoBuilder(); b.boxMM(-0.5, -0.3, -0.2, 0.5, 0, 0.2, 0x4a4f57, F.METAL); for (let k = 0; k < 7; k++) b.boxMM(-0.47 + k * 0.14, 0, -0.19, -0.4 + k * 0.14, 0.004, 0.19, 0x2a2d33); for (const z of [-0.2, 0.17]) b.boxMM(-0.5, 0.001, z, 0.5, 0.006, z + 0.03, 0xf2c230); this.steps = this.inst(b, 760); }
    { const b = new GeoBuilder(); FN.rbox(b, -0.21, 0.06, -0.13, 0.21, 0.66, 0.13, 0.05, 0xffffff, F.PAINT); for (let k = 0; k < 4; k++) b.boxMM(-0.14 + k * 0.085, 0.1, 0.13, -0.11 + k * 0.085, 0.62, 0.136, 0xdadada, F.PAINT); for (const e of [-1, 1]) { b.boxMM(e * 0.1 - 0.01, 0.66, -0.1, e * 0.1 + 0.01, 1.02, -0.08, 0xb9bec4, F.METAL); for (const z of [-0.1, 0.1]) b.cyl(e * 0.16 - 0.02, 0.04, z, 0.04, 0.04, 8, 0x17181c, F.RUBBER, 'x'); } b.boxMM(-0.12, 1.0, -0.11, 0.12, 1.04, -0.07, 0x17181c); this.cases = this.inst(b, 80); for (let i = 0; i < 80; i++) this.cases.setColorAt(i, _c.setHex(BAGS[(i * 7) % 10])); }
    this.board(); this.pax = []; this.staff = []; this.pt = 0; this.talk = rand(8, 20); this.bagOff = 0; this.taken = new Set();
    bus.on('gunshot', (who, x, z, w, quiet) => { if (this.inside) for (const c of this.staff) if (Math.hypot(c.x - x, c.z - z) < (quiet ? 8 : 30)) this.duck(c); });
  }
  inst(b, n) { const m = new THREE.InstancedMesh(b.build(), MAT.inst, n); m.setColorAt(0, _c.setHex(0xffffff)); for (let i = 0; i < n; i++) m.setColorAt(i, _c.setHex(0xffffff)); m.frustumCulled = false; m.count = 0; m.visible = false; m.receiveShadow = true; this.scene.add(m); return m; }
  // ---------------------------------------------------------------- the departures board
  board() {
    const cv = (this.cv = document.createElement('canvas')); cv.width = 1024; cv.height = 318; this.cx = cv.getContext('2d'); this.tex = new THREE.CanvasTexture(cv); this.tex.anisotropy = 4; this.rowsOn = []; this.bt = 0;
    const mat = new THREE.MeshBasicMaterial({ map: this.tex, toneMapped: false }), g = new THREE.PlaneGeometry(15.8, 4.9), s = new THREE.PlaneGeometry(6.4, 1.985), back = new THREE.MeshBasicMaterial({ color: 0x14181e }), bg = new THREE.BoxGeometry(6.7, 2.2, 0.16); this.boards = new THREE.Group();
    const put = (geo, x, y, z, yaw) => { const m = new THREE.Mesh(geo, mat); m.position.set(CX + x, y, z); m.rotation.y = yaw; this.boards.add(m); };
    put(g, 0, 11.9, -1035.83, 0); put(g, 0, 11.9, -1036.37, PI); for (const [x, y, z, yaw] of [[-30, 4.05, -1036.9, 0], [30, 4.05, -1036.9, 0], [-74, 4.05, -1036.9, 0], [74, 4.05, -1036.9, 0], [0, U + 5.5, -1045.7, 0]]) { put(s, x, y, z + 0.1, yaw); const f = new THREE.Mesh(bg, back); f.position.set(CX + x, y, z); this.boards.add(f); }
    this.boards.traverse((m) => { m.matrixAutoUpdate = false; m.updateMatrix(); }); this.boards.visible = false; this.scene.add(this.boards);
    const c = this.cx; c.fillStyle = '#0c0f13'; c.fillRect(0, 0, 1024, 318); c.fillStyle = '#f2b51d'; c.fillRect(0, 0, 1024, 34); c.fillStyle = '#14181e'; c.font = '800 21px system-ui, Arial'; c.textBaseline = 'middle'; [['DEPARTURES · SALIDAS', 14], ['FLIGHT', 128 + 300], ['GATE', 636], ['STATUS', 756]].forEach(([t, x]) => c.fillText(t, x, 18));
  }
  drawBoard() {
    const S = G.skies, t = S.clock(), rows = [], hr = (s) => { const h = (G.R.hour + s / 40 + 48) % 24; return `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`; };
    for (const f of S.f) { const u = (((t - f.land) % PER) + PER) % PER; let w = f.up - u; if (w < -25) w += PER; const k = Math.round((f.gx - N.gate0) / N.gateStep), o = flight(f.i); const st = w < 0 ? ['DEPARTED', '#8a96a6'] : w > f.up ? ['ARRIVING', '#7fd0ff'] : u < f.gnd.len ? ['LANDED', '#7fd0ff'] : u < f.push0 - 55 ? ['BOARDING', '#5dff9b'] : u < f.push0 ? ['FINAL CALL', '#ff8a5a'] : ['TAXIING', '#ffd23f']; rows.push([w, hr(Math.round(w / 5) * 5), o.no, o.city, `N${k * 2 + (f.s < 0 ? 1 : 2)}`, ...st]); }
    rows.sort((a, b) => a[0] - b[0]); const c = this.cx; let ch = false;
    for (let i = 0; i < 9; i++) { const r = rows[i], key = r.slice(1).join(); if (this.rowsOn[i] === key) continue; this.rowsOn[i] = key; ch = true; const y = 36 + i * 31.3; c.fillStyle = i % 2 ? '#11151b' : '#171c24'; c.fillRect(0, y, 1024, 31); const cell = (x, n, str, col) => { c.font = '700 21px ui-monospace, Menlo, Consolas, monospace'; c.textAlign = 'center'; for (let q = 0; q < n; q++) { c.fillStyle = '#232a34'; c.fillRect(x + q * 17.4, y + 3, 16, 25); c.fillStyle = '#0a0d11'; c.fillRect(x + q * 17.4, y + 15, 16, 1); const h = str[q]; if (h && h !== ' ') { c.fillStyle = col; c.fillText(h, x + q * 17.4 + 8, y + 16.5); } } c.textAlign = 'left'; };
      cell(10, 5, r[1], '#ffd23f'); cell(108, 16, r[3], '#ffffff'); cell(428, 6, r[2], '#bfe0ff'); cell(636, 3, r[4], '#ffd23f'); cell(756, 10, r[5], r[6]); }
    if (ch) this.tex.needsUpdate = true;
  }
  // ---------------------------------------------------------------- belts, bags
  move(dt, t, near) {
    const S = this.steps, on = near < 60; S.visible = on && BELTS.length > 0; let i = 0;
    if (on) for (const B of BELTS) { const L = B.hi - B.lo, off = ((t * B.v * B.dir) % B.step + B.step) % B.step, w = B.l1 - B.l0, mid = (B.l0 + B.l1) / 2; _q.setFromEuler(_e.set(0, B.ax === 'z' ? 0 : PI / 2, 0)); _s.set(w, B.esc ? 1 : 0.05, B.step / 0.4 * 0.985); for (let u = off; u < L && i < 760; u += B.step) { const y = B.y0 + (B.y1 - B.y0) * u / L + (B.esc ? 0.05 : 0.02); _p.set(CX + (B.ax === 'z' ? mid : B.lo + u), y, B.ax === 'z' ? B.lo + u : mid); S.setMatrixAt(i++, _m.compose(_p, _q, _s)); } }
    S.count = i; if (i) S.instanceMatrix.needsUpdate = true;
    const C = this.cases; C.visible = near < 60; let n = 0; if (!C.visible) return; _s.set(1, 1, 1); this.bagOff += dt * 0.55; const st = 13.8, r = 1.85, len = st * 2 + 2 * PI * r;
    for (let k = 0; k < 2; k++) for (let j = 0; j < 14; j++) { if (this.taken.has(k * 14 + j)) { n++; C.setMatrixAt(n - 1, _m.makeScale(0, 0, 0)); continue; } let u = (this.bagOff + (j + ((j * 5) % 3) * 0.2) * len / 14) % len, x, z, a; if (u < st) { x = -st / 2 + u; z = r; a = 0; } else if ((u -= st) < PI * r) { const q = u / r; x = st / 2 + Math.sin(q) * r; z = Math.cos(q) * r; a = q; } else if ((u -= PI * r) < st) { x = st / 2 - u; z = -r; a = PI; } else { const q = (u - st) / r; x = -st / 2 - Math.sin(q) * r; z = -Math.cos(q) * r; a = PI + q; }
      _q.setFromEuler(_e.set(-PI / 2, a + 0.6 + (j % 4) * 0.5, 0)); _p.set(CX + CAROUSELS[k] + x, 0.6, -1050 + z); C.setMatrixAt(n++, _m.compose(_p, _q, _s)); }
    for (const c of this.pax) { if (!c.bag || c.dead || n >= 80) continue; const mv = Math.hypot(c.vx, c.vz) > 0.3, b = mv ? 0.72 : 0.42, sx = Math.sin(c.yaw), cz = Math.cos(c.yaw); _q.setFromEuler(_e.set(mv ? 0.5 : 0, c.yaw, 0)); _p.set(c.x - sx * b - cz * 0.3, c.y + 0.01, c.z - cz * b + sx * 0.3); C.setMatrixAt(n++, _m.compose(_p, _q, _s)); }
    C.count = n; C.instanceMatrix.needsUpdate = true;
  }
  carry(dt, pc) { if (pc.vehicle || pc.dead || !pc.grounded || G.cutscene.active) return; const x = pc.x - CX, z = pc.z; for (const B of BELTS) { const l = B.ax === 'z' ? x : z, u = B.ax === 'z' ? z : x; if (l < B.l0 - 0.1 || l > B.l1 + 0.1 || u < B.lo || u > B.hi) continue; const y = B.y0 + (B.y1 - B.y0) * (u - B.lo) / (B.hi - B.lo); if (Math.abs(pc.y - y) > 0.6) continue; if (B.ax === 'z') pc.z += B.v * B.dir * dt; else pc.x += B.v * B.dir * dt; return; } }
  // ---------------------------------------------------------------- people
  crowd(dt, pc) {
    const q = G.R.q, cap = Math.round(q.peds * 0.55), sc = Math.round(q.peds * 0.75), up = pc.y > 3; this.pt -= dt; if (this.pt > 0) return; this.pt = 0.25;
    const drop = (L, r) => { for (let i = L.length - 1; i >= 0; i--) { const c = L[i], d = Math.hypot(c.x - pc.x, c.z - pc.z); if (!c.removed && !(c.dead && c.deadT > 40) && d < r && (c.y > 3) === up) continue; if (!c.removed && d < 30 && !c.dead && (c.y > 3) !== up && !(this.swap > 0)) continue; if (c.post) c.post.on = null; if (!c.removed) G.npc.remove(c); L.splice(i, 1); } };
    drop(this.pax, 85); drop(this.staff, 58);
    const first = this.pax.length < cap / 2; for (let k = 0; k < (first ? 4 : 1) && this.pax.length < cap; k++) { const o = []; NODES.forEach((n, i) => { const d = Math.hypot(CX + n.x - pc.x, n.z - pc.z); if ((n.y > 3) === up && d < 70 && d > (first && !this.seen ? 7 : 26)) o.push(i); }); if (!o.length) break; const i = pick(o), n = NODES[i], look = randomPedLook(), c = new Character(look.model, CX + n.x + rand(-0.6, 0.6), n.z + rand(-0.4, 0.4), rand(0, 6)); Object.assign(c, { paint: look.paint, paint2: look.paint2, skin: look.skin, hat: look.hat, y: n.y + 0.05, isPed: true, keep: true, bag: chance(0.62) }); c.brain = new Pax(c, i); G.npc.add(c); this.pax.push(c); }
    if (this.pax.length >= cap / 2) this.seen = true;
    if (this.staff.length < sc) { const near = POSTS.filter((p) => !p.on && !p.gone && (p.y > 3) === up).map((p) => [Math.hypot(p.x - pc.x, p.z - pc.z), p]).filter(([d]) => d < 46).sort((a, b) => a[0] - b[0]); for (const [, p] of near.slice(0, 4)) { if (this.staff.length >= sc) break; const l = randomPedLook(), c = new Character(l.model, p.x, p.z, p.yaw); c.y = p.y; c.keep = true; c.post = p; c.brain = { update: () => { if (!c.dead) { c.vx = c.vz = 0; } }, scare: () => this.duck(c) }; Object.assign(c, { paint: l.paint, paint2: l.paint2, skin: l.skin, isPed: true }); if (p.job !== 'sitter') { c.paint = p.col ? rgb(p.col) : GEAR[p.job] || c.paint; c.paint2 = [0.1, 0.11, 0.15]; } c.pose.activity = p.act; c.pose.style = Math.floor(Math.random() * 4); p.on = c; G.npc.add(c); this.staff.push(c); } }
  }
  duck(c) { if (c.dead || c.ducking) return; c.ducking = true; c.pose.activity = 'kneel'; c.pose.handsUp = true; setTimeout(() => { if (!c.removed && !c.dead) { c.ducking = false; c.pose.handsUp = false; c.pose.activity = c.post ? c.post.act : null; } }, 12000); }
  clear() { for (const L of [this.pax, this.staff]) { for (const c of L) { if (c.post) c.post.on = null; if (!c.removed) G.npc.remove(c); } L.length = 0; } this.seen = false; }
  // ---------------------------------------------------------------- things to do
  spots() {
    if (this._sp) return this._sp; const S = (this._sp = []), add = (x, z, y, r, text, fn) => S.push({ x: CX + x, z, y, r, text, fn }), shop = (x, z, y, sub, name, text) => add(x, z, y, 2.2, text, () => openStore({ sub, name, id: 'mia-' + sub + name.length }));
    const T0 = () => this.tickets();
    for (const s of [-1, 1]) { add(s * 15.7, -1006.4, 0, 3.2, 'Buy a ticket', T0); for (const x of [36, 64]) for (const e of [-1, 1]) for (const z of [-1031.3, -1024.8, -1018.3]) add(s * x + e * 3.1, z, 0, 2, 'Check in for a flight', T0); }
    gx.forEach((g, i) => { if (!OPEN_GATE(i)) return; add(g + 0.9, ZN + 4.6, U, 1.9, `Ask about flights at gate D${i + 1}`, T0); add(g + 2.7, ZN - 17.4, 3.05, 2.2, 'Board the plane', T0); });
    add(0, -1011.6, 0, 1.8, 'Ask for directions', () => this.directions());
    shop(45, ZN + 4.1, 0, 'tees', 'Sunshine Souvenirs', 'Browse the souvenirs'); shop(73, ZN + 4.1, 0, 'pharm', 'Terminal Pharmacy', 'Browse the pharmacy'); shop(42, -1039.6, U, 'sunny', 'Palm News', 'Browse Palm News'); shop(-84, -1039.6, U, 'liquor', 'Sunset Duty Free', 'Browse the duty free'); shop(-56, -1039.6, U, 'tees', 'Vice Optics', 'Browse the shades and shirts'); shop(75.5, -1039.6, U, 'liquor', 'Flamingo Lounge', 'Order at the bar'); shop(-184.4, -1033.4, U, 'liquor', 'Skyview Lounge', 'Order at the bar');
    [['cafe2', 'Cafecito', 'Order a cafecito'], ['taco', 'El Pastor', 'Order tacos'], ['pizza', 'Slice of Life', 'Order a slice'], ['juice', 'Pulp Juice', 'Order a juice'], ['ice', 'Two Scoops', 'Order ice cream']].forEach(([sub, name, text], i) => shop([103, 121.5, 142.5, 163.5, 184.5][i], ZN + 5, 0, sub, name, text));
    for (const x of [-102, -121.5, -163.5, -184.5]) add(x, ZN + 5, 0, 3, 'Rent a car', () => this.rental());
    CAROUSELS.forEach((c, k) => { for (const z of [-1046.7, -1053.3]) for (const e of [-1, 1]) add(c + e * 4.5, z, 0, 3.6, 'Take a suitcase that isn\'t yours', () => this.swipe(k, z)); });
    return S;
  }
  directions() { const t = pick(['Rental cars and taxis are down in the west wing. Food is in the east wing.', 'Gates are upstairs, straight up the stairs and through security.', 'The train leaves from the balcony. Take either ramp from the top of the stairs.', 'Check-in is A and B on your left, C and D on your right. Or use a kiosk.', 'If a suitcase isn\'t yours, please leave it on the belt. We do ask.']); const c = this.staff.find((q) => q.post && q.post.job === 'info'); if (c) { c.pose.activity = 'talk'; G.ui.speech(c, t); if (G.voice) G.voice.say('info', t, { prio: 0 }); setTimeout(() => { if (!c.removed) c.pose.activity = null; }, 5000); } else G.ui.toast('ℹ️ ' + t, 5000); }
  tickets() {
    if (G.police.stars > 0) { G.ui.toast('🚫 Nobody boards with the police behind them. Lose them first'); return; }
    openShop({ id: 'mia-fly', name: 'Departures', line: 'Hand luggage only. Whatever is in it is your business.', sign: ['#14304f', '#e0506f'], foot: 'You land on the apron of that airfield, about half an hour later.',
      items: () => AIRFIELDS.map((A, i) => { const d = Math.hypot(A.hx - CX, A.z + 1050), min = Math.round(12 + d / 160); return { id: A.id, name: A.short, desc: `${A.name}. A small plane, a big window${A.id === 'keywest' ? ' and the whole Overseas Highway underneath' : ''}.`, price: Math.round((60 + d * 0.035) / 5) * 5, art: picFly('#' + A.accent.toString(16).padStart(6, '0'), A.code), tag: `D${[1, 2, 5, 7][i]}`, cta: 'Board now', specs: [['In the air', `${min} min`, min / 60], ['Flight', flight(i * 3 + 1).no], ['Window seat', 'Yes']] }; }),
      buy: (it) => { if (!G.save.spend(it.price)) return; bus.emit('sound', 'cash'); const A = AIRFIELDS.find((q) => q.id === it.id); G.ui.closeDialog(); setTimeout(() => this.fly(A), 50); return 'close'; } });
  }
  // a short flight: A = where to (nothing: home to Miami)
  fly(A) {
    const S = G.skies, P = G.player, pc = P.char, CS = G.cutscene, self = this, f = S.f[A ? 3 : 6], o = {}, t0 = A ? f.up + 9 : -8; let t = 0, live = true; if (CS.active) return;
    const land = () => { if (A) { const [x, z] = place(A).at(58, 33); P.spawnAt(x, z, A.side > 0 ? PI : 0); } else { P.spawnAt(CX, -1050.5, PI); pc.y = U + 0.05; } };
    S.clock = () => 600000 + f.land + t0 + t; land(); this.clear(); pc.hidden = true;
    CS.play('flight', function* () {
      const C = CS.cam; CS.tasks.push((dt) => { t += Math.min(0.1, dt); return !live; });
      const ride = (dx, dy, dz, ly) => CS.tasks.push((dt) => { if (dt > 50 || !live) return true; S.at(f, t0 + t, o); C.tPos.set(o.x + dx, o.y + dy, o.z + dz); C.tLook.set(o.x, o.y + ly, o.z); C.lerp = 99; return false; });
      S.at(f, t0, o); if (A) { ride(30, 5, 38, 3); yield 4.2; live = false; yield 0.02; live = true; CS.tasks.push((dt) => { t += Math.min(0.1, dt); return !live; }); S.at(f, t0 + t + 3, o); const px = o.x + 60, pz = o.z + 46; CS.cut(px, 3, pz, o.x, o.y, o.z); CS.tasks.push((dt) => { if (dt > 50 || !live) return true; S.at(f, t0 + t, o); C.tPos.set(px, 3, pz); C.tLook.set(o.x, o.y + 2, o.z); C.lerp = 99; return false; }); yield 3.6; }
      else { S.at(f, 1.5, o); const px = o.x + 20, pz = o.z + 52; CS.tasks.push((dt) => { if (dt > 50 || !live) return true; S.at(f, t0 + t, o); C.tPos.set(px, 4, pz); C.tLook.set(o.x, o.y + 2, o.z); C.lerp = 99; return false; }); yield 7; }
      G.ui.black(true); yield 0.7; live = false;
    }, () => { live = false; delete S.clock; pc.hidden = false; land(); P.camYaw = pc.yaw; G.R.hour = (G.R.hour + 0.6) % 24; G.city.update(G.camera.position); setTimeout(() => G.ui.black(false), 250); G.ui.bigText(A ? A.short.toUpperCase() : 'MIAMI', '#ffd23f', A ? `Welcome to ${A.name}` : 'Miami International, gate D4'); });
  }
  rental() {
    openShop({ id: 'mia-rent', name: 'Rental cars', line: 'Full tank, no questions, a very short form.', sign: ['#0d4f4a', '#ff7a45'], foot: 'It waits at the kerb outside the arrivals door. It goes back when you leave it far enough behind.',
      items: () => RENT.map(([id, price, desc]) => ({ id, name: (G.vehicles.defs && G.vehicles.defs[id] && G.vehicles.defs[id].name) || { hatch: 'Brazuca Hatch', sedan: 'Palmetto Sedan', suv: 'Gator SUV', buggy: 'Dune Buggy', coupe: 'Vice Coupe', muscle2: 'Hurricane SS', limo: 'Ocean Drive Limo', supercar: 'Neon Diablo' }[id], desc, price, pic: 'veh:' + id, cta: `Rent for ${fmtMoney(price)}` })),
      buy: (it) => { if (!G.save.spend(it.price)) return; bus.emit('sound', 'cash'); if (this.hire && !this.hire.removed && this.hire !== G.player.vehicle) G.vehicles.remove(this.hire); const v = G.vehicles.spawn(it.id, CX - 137.5, -995.8, PI / 2); v.parked = true; v.ctrl.handbrake = true; this.hire = v; G.ui.closeDialog(); G.ui.toast(`🔑 Your ${it.name} is at the kerb, straight out of the arrivals door`, 5000); return 'close'; } });
  }
  swipe(k, z) {
    if (this.swiped > G.t) { G.ui.toast('Too many eyes on the belt right now. Give it a minute'); return; } this.swiped = G.t + 45; const P = G.player, c = P.char; c.yaw = z > -1050 ? PI : 0; let j = 0; while (this.taken.has(k * 14 + j) && j < 13) j++; this.taken.add(k * 14 + j); setTimeout(() => this.taken.delete(k * 14 + j), 90000);
    P.activity = { type: 'grab', t: 0, dur: 1.4, onDone: () => { const r = Math.random(), n = r < 0.05 ? 5000 : r < 0.3 ? Math.round(rand(400, 1400)) : r < 0.85 ? Math.round(rand(40, 320)) : 0; if (n) { G.save.addMoney(n); G.ui.moneyPop(n); bus.emit('sound', 'cash'); } G.ui.toast(n >= 5000 ? '🧳 A false bottom. Somebody is going to be very upset' : n ? pick(['🧳 Cash rolled up in the socks', '🧳 A camera, a watch and somebody\'s passport. The first two are worth something', '🧳 Travel money, still in the envelope']) : '🧳 Swimwear. Eleven sets of swimwear'); if (chance(0.3)) { bus.emit('sound', 'alarm'); G.police.atLeast(1); G.ui.toast('🚨 Somebody saw you take it'); } } };
  }
  arch(pc) { // through the scanner with a gun on you
    const z = pc.z, w = this.lz; this.lz = z; if (w === undefined || pc.y < U - 0.5 || Math.abs(z - w) > 2 || (z > -1046) === (w > -1046)) return; const x = pc.x - CX; if (!ARCHES.some((a) => Math.abs(a - x) < 0.8) || z > w) return;
    const inv = G.save.data.inv, armed = Object.keys(inv.weapons || {}).some((k) => k !== 'fist'); if (!armed) { bus.emit('sound', 'ping'); return; }
    if (pc.weapon) { bus.emit('sound', 'alarm'); G.police.atLeast(2); G.ui.toast('🚨 You walked through airport security with a gun in your hand', 5000); for (const c of this.pax) if (c.brain) c.brain.scare(); }
    else { bus.emit('sound', 'alarm'); const c = this.staff.find((q) => q.post && q.post.job === 'officer' && Math.hypot(q.x - pc.x, q.z - pc.z) < 6); if (!(this.beep > G.t)) { this.beep = G.t + 60; const s = pick(['Belt buckle? Sure. Go ahead.', 'It does that. Move along, please.', 'I finish in four minutes. I saw nothing.']); if (c) G.ui.speech(c, s); else G.ui.toast('🔔 ' + s); } }
  }
  announce(dt) {
    this.talk -= dt; if (this.talk > 0 || G.cutscene.active || G.ui.dialogOpen) return; this.talk = rand(32, 60); const S = G.skies, t = S.clock(), f = pick(S.f.filter((q) => { const u = (((t - q.land) % PER) + PER) % PER; return u > q.gnd.len && u < q.push0; })); bus.emit('sound', 'ping');
    const i = f ? f.i : 2, o = flight(i), k = f ? Math.round((f.gx - N.gate0) / N.gateStep) : 0, cap = (s) => s.toLowerCase().replace(/(^|\s)\S/g, (q) => q.toUpperCase()); const s = chance(0.7) && f ? `${cap(o.line)} flight ${o.no.replace(/\D/g, '').split('').join(' ')} to ${cap(o.city)} is now boarding at gate N ${k * 2 + (f.s < 0 ? 1 : 2)}.` : pick(['Please keep your bags with you at all times. Someone in Miami would love to have them.', 'The white zone is for loading and unloading only. The red zone is also for loading and unloading only.', 'Would the owner of a pink flamingo please return to security.', 'Skateboards, drones and alligators are not permitted in the terminal.']);
    if (G.voice) G.voice.say('pa', s, { prio: 0, vol: 0.7, rate: 0.95 });
  }
  // the car on its plinth in arrivals: yours, if you're quick
  show(near) { if (this.car && (this.car.removed || this.car.destroyed || Math.hypot(this.car.x - this.car.ox, this.car.z - this.car.oz) > 3)) { this.car.keep = false; this.car = null; this.carT = G.t + 600; } if (near && !this.car && !(this.carT > G.t)) { const v = G.vehicles.spawn('coupe', CX - 142.5, -1049, 0.7); v.keep = true; v.parked = true; v.ctrl.handbrake = true; v.ox = v.x; v.oz = v.z; this.car = v; } else if (!near && this.car && this.car !== G.player.vehicle) { G.vehicles.remove(this.car); this.car = null; } }
  update(dt) {
    const cam = G.camera.position, P = G.player, pc = P.char, away = cam.x > 4500 || !!P.interior, D = (x, y, z) => { const dx = Math.max(T.x0 - x, 0, x - T.x1), dz = Math.max(-1066 - z, 0, z + 984); return Math.hypot(dx, dz, Math.max(0, y - 30)); };
    const d = away ? 1e9 : D(cam.x, cam.y, cam.z), near = d < (G.city.low ? 60 : 170), show = d < G.R.q.draw * 1.1; this.see.visible = near; this.far.visible = show && !near; this.boards.visible = near;
    // rooms: one at a time as you come closer, the nearest first
    if (d < (G.city.low ? 80 : 210) && (this.q = (this.q + 1) % 3) === 0) { let b = -1, bd = 1e9; ROOMS.forEach(([x], i) => { if (this.rooms[i]) return; const e = Math.abs(CX + x - cam.x); if (e < bd) { bd = e; b = i; } }); if (b >= 0) this.rooms[b] = K.finish(this.scene, buildRoom(b), { show: true }); }
    this.rooms.forEach((m, i) => { if (m) m.visible = near && (!G.city.low || Math.abs(CX + ROOMS[i][0] - cam.x) < 130); });
    // coming home from an airfield
    if (!pc.vehicle && !P.interior && P.state === 'alive') for (const A of AIRFIELDS) { if (Math.abs(pc.x - A.hx) > 160 || Math.abs(pc.z - A.z) > 200) continue; const [x, z] = place(A).at(58, 28); if (Math.hypot(pc.x - x, pc.z - z) < 4) G.places.setPrompt('Fly to Miami International ($90)', () => { if (G.police.stars > 0) return G.ui.toast('🚫 Nobody boards with the police behind them. Lose them first'); if (!G.save.spend(90)) return G.ui.toast('Not enough cash ($90)'); bus.emit('sound', 'cash'); this.fly(null); }); }
    if (!near) { if (this.pax.length || this.staff.length) this.clear(); this.steps.visible = this.cases.visible = false; this.inside = false; this.show(false); return; }
    const pd = D(pc.x, 0, pc.z), inn = pc.x > T.x0 - 1 && pc.x < T.x1 + 1 && pc.z > ZN - 21 && pc.z < (Math.abs(pc.x - CX) < 90 ? ZS : ZW) + 1; this.inside = inn && !away;
    this.move(dt, G.t, d); this.bt -= dt; if (this.bt <= 0 && d < 90) { this.bt = 1; this.drawBoard(); } this.show(pd < 120);
    if (G.cutscene.active) return; if (pd < 45) this.crowd(dt, pc); else if (this.pax.length && pd > 70) this.clear();
    if (!this.inside) return; this.carry(dt, pc); this.arch(pc); this.announce(dt);
    if (pc.vehicle || P.state !== 'alive' || P.activity) return; let best = null, bd = 1e9; for (const s of this.spots()) { const e = Math.hypot(s.x - pc.x, s.z - pc.z); if (e < s.r && e < bd && Math.abs(s.y - pc.y) < 1.3) { bd = e; best = s; } } if (best) G.places.setPrompt(best.text, best.fn);
  }
}
