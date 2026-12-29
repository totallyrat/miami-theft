// The big planning screen: a wall of glass in every base's planning room (the Government Raid) and on the back wall of
// every warehouse (the Casino Heist). Walk up, press Plan Heist: you step aside, the camera floats up until the whole
// screen fills yours, and it slides to the planning page, where you pick everything by tapping it. Start opens the lobby
// (online) or brings in whoever leads the job for the last word: Reba for the raid, Qubebe for the casino.
//
// One screen, one canvas: it hangs on whichever of those walls is nearest to the camera.
import * as THREE from './three.js';
import { G, bus, clamp, dist, angDiff } from './game.js';
import { ICON } from './icons.js';
import { poiToWorld } from './map.js';
import { jobInfo, HOW, LOOK, stepsOf, blocker, tidyPlan, finalPlan } from './heistboard.js';
import { LEADS } from './heistlead.js';
import { ease } from './moray.js';

const SW = 1600, SH = 700, HEAD = 'Oswald, "Arial Narrow", sans-serif', BODY = '"Barlow Condensed", "Arial Narrow", sans-serif';
const TX = '#fbf3ff', DM = 'rgba(251,243,255,0.72)', LN = 'rgba(255,214,244,0.2)', OK = '#62e6a4', BAD = '#ff5566', GOLD = '#ffcf5c';

// ---------------------------------------------------------------- drawing helpers
const icons = {};
function icon(c, name, x, y, size, col) {
  let q = icons[name];
  if (!q) {
    const s = ICON[name] || '', fill = /^<svg[^>]*fill="currentColor"/.test(s);
    q = icons[name] = { fill, d: [...s.matchAll(/<path[^>]*?\sd="([^"]+)"/g)].map((m) => new Path2D(m[1])), o: [...s.matchAll(/<circle cx="([\d.]+)" cy="([\d.]+)" r="([\d.]+)"([^>]*)/g)].map((m) => [+m[1], +m[2], +m[3], /fill="currentColor"/.test(m[4])]) };
  }
  c.save(); c.translate(x, y); c.scale(size / 24, size / 24); c.fillStyle = c.strokeStyle = col; c.lineWidth = 1.8; c.lineCap = 'square'; c.lineJoin = 'miter';
  for (const p of q.d) if (q.fill) c.fill(p, 'evenodd'); else c.stroke(p);
  for (const [cx, cy, r, f] of q.o) { c.beginPath(); c.arc(cx, cy, r, 0, 7); if (f || q.fill) c.fill(); else c.stroke(); }
  c.restore();
}
function txt(c, s, x, y, px, col = TX, o = {}) {
  c.font = `${o.w || (o.head ? 600 : 500)} ${px}px ${o.head ? HEAD : BODY}`; c.fillStyle = col; c.textAlign = o.align || 'left'; c.textBaseline = 'alphabetic';
  if (o.max) { let w = c.measureText(s).width; if (w > o.max) { px *= o.max / w; c.font = `${o.w || (o.head ? 600 : 500)} ${px}px ${o.head ? HEAD : BODY}`; } }
  c.fillText(s, x, y); c.textAlign = 'left';
}
function wrap(c, s, x, y, w, lh, px, col, o = {}) {
  c.font = `${o.w || 500} ${px}px ${o.head ? HEAD : BODY}`; c.fillStyle = col; c.textAlign = o.align || 'left'; c.textBaseline = 'alphabetic';
  let line = '', n = 0;
  for (const word of String(s).split(' ')) {
    const t = line ? line + ' ' + word : word;
    if (line && c.measureText(t).width > w) { c.fillText(line, x, y + n * lh); line = word; if (++n >= (o.lines || 9)) { c.textAlign = 'left'; return y + n * lh; } } else line = t;
  }
  if (line) { c.fillText(line, x, y + n * lh); n++; }
  c.textAlign = 'left';
  return y + n * lh;
}
const dusk = (c, x0, x1, a = '#ff3f9e', b = '#7d42ff') => { const g = c.createLinearGradient(x0, 0, x1, 0); g.addColorStop(0, a); g.addColorStop(1, b); return g; };

// a person, drawn in thick rounded strokes: feet at (x, y), h tall. pose: stand, walk, run, gun, show
function man(c, x, y, h, pose, t, col, flip = 1) {
  const u = h / 100, L = (ax, ay, a, len) => [ax + Math.sin(a) * len, ay + Math.cos(a) * len];
  c.save(); c.translate(x, y); c.scale(u * flip, u); c.strokeStyle = c.fillStyle = col; c.lineCap = 'round'; c.lineJoin = 'round';
  const run = pose === 'run', go = run || pose === 'walk', p = t * (run ? 10 : 5.5), A = go ? Math.sin(p) : 0;
  if (run) { c.translate(0, -Math.abs(Math.cos(p)) * 4); c.rotate(0.2); }
  const seg = (pts, w) => { c.lineWidth = w; c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]); c.stroke(); };
  const leg = (a, bend, ox) => { const k = L(ox, -46, a, 22), f = L(k[0], k[1], a - bend, 22); seg([[ox, -46], k, f], 10); };
  const arm = (a, bend, ox) => { const k = L(ox, -73, a, 16), f = L(k[0], k[1], a + bend, 15); seg([[ox, -73], k, f], 7.5); return f; };
  const amp = run ? 0.95 : 0.42;
  leg(A * amp, go ? (run ? 0.5 + Math.max(0, -A) * 1.0 : Math.max(0, -A) * 0.5) : 0, -3); leg(-A * amp, go ? (run ? 0.5 + Math.max(0, A) * 1.0 : Math.max(0, A) * 0.5) : 0, 3);
  seg([[0, -72], [0, -50]], 17);
  if (pose === 'gun') { arm(-0.15, 0.1, -6); const f = arm(1.45, 0.12, 5); c.fillRect(f[0] - 1, f[1] - 6, 17, 5); c.fillRect(f[0], f[1] - 5, 5, 9); }
  else if (pose === 'show') { arm(-0.15, 0.1, -6); arm(0.9, 0.8, 5); }
  else if (go) { arm(-A * amp, run ? 1.3 : 0.25, -5); arm(A * amp, run ? 1.3 : 0.25, 5); }
  else { arm(-0.16, 0.1, -6); arm(0.16, -0.1, 6); }
  c.beginPath(); c.arc(run ? 2 : 0, -90, 9.5, 0, 7); c.fill();
  c.restore();
}
// the round mark on a rule: a cross or a tick
function mark(c, x, y, r, ok) {
  c.fillStyle = ok ? OK : BAD; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.strokeStyle = '#14081e'; c.lineWidth = r * 0.26; c.lineCap = 'round'; c.beginPath();
  if (ok) { c.moveTo(x - r * 0.42, y + r * 0.04); c.lineTo(x - r * 0.1, y + r * 0.36); c.lineTo(x + r * 0.45, y - r * 0.32); } else { c.moveTo(x - r * 0.36, y - r * 0.36); c.lineTo(x + r * 0.36, y + r * 0.36); c.moveTo(x + r * 0.36, y - r * 0.36); c.lineTo(x - r * 0.36, y + r * 0.36); }
  c.stroke();
}
// the picture of a job: an evening sky, a skyline and the building in question
function art(c, kind, x, y, w, h) {
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
  const g = c.createLinearGradient(0, y, 0, y + h), gov = kind === 'gov' || kind === 'mil';
  for (const [k, q] of gov ? [[0, '#141a4a'], [0.55, '#5a3f9a'], [1, '#e8769a']] : [[0, '#3a1458'], [0.5, '#c22a7a'], [1, '#ffb066']]) g.addColorStop(k, q);
  c.fillStyle = g; c.fillRect(x, y, w, h);
  const by = y + h * 0.86, u = h / 100, bx = x + w * 0.56;
  c.fillStyle = gov ? '#ffd9b0' : '#ffe08a'; c.beginPath(); c.arc(x + w * (gov ? 0.22 : 0.3), y + h * 0.56, h * 0.2, 0, 7); c.fill();
  c.fillStyle = gov ? '#2a2668' : '#6a1a68'; for (let i = 0; i < 26; i++) { const q = x + (i / 26) * w, k = 14 + ((i * 37) % 31); c.fillRect(q, by - k * u, w / 26 - 2, k * u + 1); }
  if (gov) {
    c.fillStyle = '#e8e2d4'; c.fillRect(bx - 34 * u, by - 14 * u, 68 * u, 14 * u); c.fillStyle = '#d2cabb'; c.fillRect(bx - 14 * u, by - 76 * u, 28 * u, 62 * u); c.fillRect(bx - 9 * u, by - 82 * u, 18 * u, 6 * u); c.fillStyle = '#8a8f96'; c.fillRect(bx - 0.6 * u, by - 92 * u, 1.2 * u, 10 * u);
    for (let r = 0; r < 12; r++) for (let q = 0; q < 6; q++) { c.fillStyle = (r * 5 + q * 3) % 7 < 3 ? '#ffd98a' : '#2f5d8a'; c.fillRect(bx - 12.4 * u + q * 4.3 * u, by - 73 * u + r * 4.7 * u, 3 * u, 2.9 * u); }
    c.fillStyle = '#b9b09c'; for (let q = 0; q < 8; q++) c.fillRect(bx - 32 * u + q * 8.7 * u, by - 12 * u, 2.6 * u, 12 * u); c.fillStyle = GOLD; c.beginPath(); c.arc(bx, by - 18 * u, 4.4 * u, 0, 7); c.fill(); c.fillStyle = '#14305a'; c.beginPath(); c.arc(bx, by - 18 * u, 3.1 * u, 0, 7); c.fill();
  } else {
    c.fillStyle = '#2b1230'; c.fillRect(bx - 46 * u, by - 30 * u, 92 * u, 30 * u); c.fillStyle = '#f7a8c8'; c.fillRect(bx - 46 * u, by - 33 * u, 92 * u, 3 * u); c.fillStyle = '#3d1a44'; c.fillRect(bx - 16 * u, by - 56 * u, 32 * u, 26 * u);
    for (let r = 0; r < 3; r++) for (let q = 0; q < 17; q++) { c.fillStyle = (r * 7 + q * 5) % 6 < 3 ? '#ffd98a' : '#7a2f6a'; c.fillRect(bx - 43 * u + q * 5.1 * u, by - 26 * u + r * 6.4 * u, 3.4 * u, 4 * u); }
    c.save(); c.shadowColor = '#ff3f9e'; c.shadowBlur = 18; txt(c, 'FLAMINGO', bx, by - 38 * u, 12 * u, '#ffd1e6', { head: 1, align: 'center' }); c.restore(); c.fillStyle = '#ffcf5c'; c.fillRect(bx - 7 * u, by - 9 * u, 14 * u, 9 * u);
  }
  c.strokeStyle = '#180a20'; for (const [px, k] of [[0.08, 1], [0.9, 0.8], [0.97, 1.1]]) { const X = x + w * px, H = 42 * u * k; c.lineWidth = 2.4 * u; c.beginPath(); c.moveTo(X, by + 2); c.quadraticCurveTo(X + 3 * u, by - H * 0.5, X + 1 * u, by - H); c.stroke(); c.lineWidth = 2 * u; for (let i = 0; i < 7; i++) { const a = -Math.PI + (i / 6) * Math.PI; c.beginPath(); c.moveTo(X + u, by - H); c.quadraticCurveTo(X + Math.cos(a) * 9 * u, by - H + Math.sin(a) * 9 * u - 2 * u, X + Math.cos(a) * 16 * u, by - H + Math.sin(a) * 9 * u + 6 * u); c.stroke(); } }
  c.fillStyle = '#180a20'; c.fillRect(x, by, w, h);
  c.restore();
}

// ---------------------------------------------------------------- the four ways to get caught (in both heists)
const RULES = [
  { t: 'NO RUNNING', d: 'Walk. Guards and cameras notice anyone in a hurry.', n: 'run' },
  { t: 'NO WEAPONS OUT', d: 'Keep your hands empty. One look at a gun and the alarm goes.', n: 'gun' },
  { t: 'NO WRONG CHECKPOINTS', d: 'A check reads your ID. If it is not good enough, security comes after you.', n: 'gate' },
  { t: 'NO LASERS', d: 'They blink. Wait until they go dark, then walk across.', n: 'laser' },
];
function rulePic(c, n, x, y, w, h, t) {
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
  const fl = y + h - 26, mx = x + w / 2; c.fillStyle = 'rgba(255,214,244,0.05)'; c.fillRect(x, y, w, h); c.fillStyle = 'rgba(255,214,244,0.16)'; c.fillRect(x, fl + 2, w, 3);
  if (n === 'run') {
    man(c, x + w * 0.3, fl, 150, 'run', t, BAD); c.strokeStyle = 'rgba(255,85,102,0.55)'; c.lineWidth = 5; c.lineCap = 'round'; for (let i = 0; i < 3; i++) { const q = (t * 2 + i * 0.33) % 1; c.beginPath(); c.moveTo(x + w * 0.16 - q * 30, fl - 110 + i * 34); c.lineTo(x + w * 0.16 - q * 30 - 26, fl - 110 + i * 34); c.stroke(); }
    man(c, x + w * 0.74, fl, 150, 'walk', t, OK); mark(c, x + w * 0.3, y + 34, 21, false); mark(c, x + w * 0.74, y + 34, 21, true);
  } else if (n === 'gun') {
    man(c, x + w * 0.28, fl, 150, 'gun', t, BAD); man(c, x + w * 0.76, fl, 150, 'stand', t, OK); mark(c, x + w * 0.28, y + 34, 21, false); mark(c, x + w * 0.76, y + 34, 21, true);
  } else if (n === 'gate') {
    const wrong = (t % 5) < 2.5, col = wrong ? BAD : OK, open = wrong ? 0 : clamp(((t % 5) - 3.1) * 2, 0, 1);
    man(c, x + w * 0.24, fl, 145, 'show', t, wrong ? '#ffd1e0' : '#d8ffe9'); c.fillStyle = TX; c.fillRect(x + w * 0.39, fl - 96, 34, 22); c.fillStyle = col; c.fillRect(x + w * 0.39 + 4, fl - 92, 10, 14); c.fillRect(x + w * 0.39 + 17, fl - 91, 13, 3); c.fillRect(x + w * 0.39 + 17, fl - 84, 9, 3);
    c.fillStyle = '#3a2f48'; for (const s of [0, 1]) c.fillRect(x + w * 0.55 + s * w * 0.27, fl - 168, 12, 168); c.fillRect(x + w * 0.55, fl - 176, w * 0.27 + 12, 12); c.fillStyle = col; c.fillRect(x + w * 0.55 + 16, fl - 173, w * 0.27 - 20, 6); c.globalAlpha = 0.5; c.fillRect(x + w * 0.55 + 12, fl - 160, (w * 0.27) * (1 - open * 0.86), 158); c.globalAlpha = 1;
    man(c, x + w * 0.92, fl, 145, 'stand', t, '#8a7aa8', -1); mark(c, x + w * 0.24, y + 34, 21, !wrong);
  } else {
    const on = (t % 3) < 1.6; c.fillStyle = '#3a2f48'; for (const s of [0.3, 0.7]) c.fillRect(x + w * s - 7, fl - 170, 14, 170);
    for (let i = 0; i < 4; i++) { const Y = fl - 26 - i * 38; c.fillStyle = on ? '#ff5566' : '#5a3a48'; for (const s of [0.3, 0.7]) { c.beginPath(); c.arc(x + w * s, Y, 6, 0, 7); c.fill(); } if (on) { c.strokeStyle = 'rgba(255,60,80,0.35)'; c.lineWidth = 11; c.beginPath(); c.moveTo(x + w * 0.3, Y); c.lineTo(x + w * 0.7, Y); c.stroke(); c.strokeStyle = '#ff8a96'; c.lineWidth = 3; c.stroke(); } }
    const k = on ? 0 : ((t % 3) - 1.6) / 1.4; man(c, x + w * (on ? 0.14 : 0.14 + k * 0.72), fl, 145, on ? 'stand' : 'walk', t, on ? '#ffd1e0' : OK); mark(c, mx, y + 34, 21, !on);
  }
  c.restore();
}

// ================================================================ the screen
export class HeistScreen {
  constructor(scene) {
    this.scene = scene; this.mode = null; this.wall = null; this.t = 0; this.btns = [];
    this.id = 'idle'; this.from = null; this.k = 1; this.focus = -1; this.kinds = ['casino']; this.drawT = 0;
    const cv = this.cv = document.createElement('canvas'), low = G.quality === 'low'; this.res = low ? 0.64 : 1;
    cv.width = Math.round(SW * this.res); cv.height = Math.round(SH * this.res); this.c = cv.getContext('2d');
    this.tex = new THREE.CanvasTexture(cv); this.tex.anisotropy = 4;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.tex, toneMapped: false }));
    this.mesh.visible = false; this.mesh.frustumCulled = false; scene.add(this.mesh);
    const tap = this.tap = document.createElement('div');
    tap.style.cssText = 'position:fixed;inset:0;z-index:40;display:none;cursor:pointer;touch-action:none'; document.body.appendChild(tap);
    tap.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.click(e.clientX, e.clientY); });
    addEventListener('keydown', (e) => { if (!this.mode) return; if (e.key === 'Escape') { if (this.id === 'plan') this.close(); else this.slide('plan'); } else if (e.key === 'Enter' && this.id === 'plan' && !blocker()) this.go(); });
    this.ray = new THREE.Raycaster(); this.ndc = new THREE.Vector2(); this.p0 = new THREE.Vector3(); this.q0 = new THREE.Vector3(); this.pos = new THREE.Vector3(); this.look = new THREE.Vector3(); this.v3 = new THREE.Vector3();
    if (document.fonts && document.fonts.load) Promise.all([document.fonts.load('600 40px Oswald'), document.fonts.load('500 24px "Barlow Condensed"')]).then(() => this.wall && this.draw()).catch(() => 0);
  }
  // ---------------------------------------------------------------- the walls it can hang on
  walls() {
    if (!this._wh) { this._wh = []; this._base = {}; for (const p of G.map.pois) if (p.type === 'warehouse') { const [x, z] = poiToWorld(p, 5.75, -p.D / 2 + 0.74); this._wh.push({ kind: 'casino', id: p.id, w: p, x, z, y: 3.1, W: 9.6, H: 4.2, yaw: p.yaw || 0, room: 18 }); } }
    const L = this._wh.slice();
    if (G.bases) for (const s of G.bases.sites()) { const B = G.bases.byId(s.id), I = B && B.inside; if (I && I.screen) L.push(this._base[s.id] || (this._base[s.id] = { kind: 'gov', id: s.id, w: s, x: I.screen[0], z: I.screen[1], y: 3.5, W: 11.2, H: 4.9, yaw: 0, room: 19 })); }
    return L;
  }
  wallOf(id) { return this.walls().find((q) => q.id === id) || null; }
  // a point in front of the screen: r to the right as you look at it, o out from the wall
  at(r, o, S = this.wall) { const nx = Math.sin(S.yaw), nz = Math.cos(S.yaw); return [S.x + nz * r + nx * o, S.z - nx * r + nz * o]; }
  hang(S) {
    if (this.wall === S) return;
    this.wall = S; this.mesh.visible = !!S;
    if (!S) return;
    this.mesh.position.set(S.x, S.y, S.z); this.mesh.rotation.y = S.yaw; this.mesh.scale.set(S.W, S.H, 1);
    this.id = 'idle'; this.from = null; this.k = 1; this.kinds = [S.kind]; this.draw();
  }
  // ---------------------------------------------------------------- slides
  slide(id, focus = -1) {
    if (id === this.id) { if (focus !== this.focus) { this.focus = focus; this.draw(); } return; }
    this.from = this.id; this.id = id; this.k = 0; this.focus = focus; this.btns = []; this.draw();
  }
  draw() {
    const c = this.c, k = ease(clamp(this.k, 0, 1));
    c.setTransform(this.res, 0, 0, this.res, 0, 0); c.fillStyle = '#0c0612'; c.fillRect(0, 0, SW, SH);
    if (this.from && k < 1) { c.save(); c.translate(-k * SW, 0); this.page(this.from); c.restore(); c.save(); c.translate((1 - k) * SW, 0); this.page(this.id); c.restore(); } else this.page(this.id);
    this.tex.needsUpdate = true;
  }
  sel() { return G.heists.plan || { kind: this.kinds[0], approach: 'stealth', crew: 'solo', lineup: 'pros' }; }
  back(kind) { const c = this.c, L = LOOK[kind] || LOOK.casino, g = c.createLinearGradient(0, 0, SW, SH); g.addColorStop(0, '#1c0e2a'); g.addColorStop(1, '#0c0612'); c.fillStyle = g; c.fillRect(0, 0, SW, SH); c.fillStyle = dusk(c, 0, SW, L[0], L[1]); c.fillRect(0, 0, SW, 86); }
  title(kind, s, right) { this.back(kind); txt(this.c, s, 36, 60, 46, TX, { head: 1, max: right ? 900 : 1500 }); if (right) txt(this.c, right, SW - 36, 58, 34, TX, { head: 1, align: 'right', max: 600 }); }
  page(id) {
    const c = this.c, w = this.wall;
    this.btns = id === this.id ? [] : this.btns;
    const live = id === this.id, B = (...a) => this.btn(live, ...a);
    if (id === 'idle' || id === 'title') {
      const kind = id === 'title' ? this.sel().kind : w ? w.kind : 'casino', J = jobInfo(kind, G.heists), L = LOOK[kind];
      art(c, kind, 0, 0, SW, SH); const g = c.createLinearGradient(0, 0, 0, SH); g.addColorStop(0, 'rgba(12,6,18,0.72)'); g.addColorStop(0.45, 'rgba(12,6,18,0.1)'); g.addColorStop(1, 'rgba(12,6,18,0.86)'); c.fillStyle = g; c.fillRect(0, 0, SW, SH);
      c.fillStyle = dusk(c, 60, 300, L[0], '#ff3f9e'); c.fillRect(60, 60, 190, 10); txt(c, J.n.toUpperCase(), 58, 168, 96, TX, { head: 1, max: 1480 }); txt(c, J.s, 60, 222, 38, DM);
      txt(c, id === 'title' ? `Led by ${(LEADS[kind] || LEADS.casino).name}` : 'Walk up to the screen and press Plan Heist', 60, SH - 48, 38, TX, { w: 600 }); txt(c, J.take, SW - 60, SH - 46, 48, GOLD, { head: 1, align: 'right' });
      return;
    }
    if (id === 'plan') { this.plan(B); return; }
    const st = this.sel(), loud = st.approach === 'loud', t = this.t;
    if (id === 'how') {
      const S = stepsOf(st.kind, loud), n = S.length, gap = 18, cw = (SW - 72 - gap * (n - 1)) / n;
      this.title(st.kind, 'HOW IT GOES', HOW[st.kind] ? (loud ? 'LOUD' : 'STEALTHY') : '');
      S.forEach(([ic, n1, d], i) => {
        const x = 36 + i * (cw + gap), y = 124, h = 420, off = this.focus >= 0 && this.focus < i; c.globalAlpha = off ? 0.22 : 1;
        c.fillStyle = 'rgba(255,214,244,0.07)'; c.fillRect(x, y, cw, h); c.fillStyle = dusk(c, 36, SW - 36); c.fillRect(x, y, cw, 8);
        txt(c, String(i + 1), x + 24, y + 104, 84, 'rgba(255,214,244,0.24)', { head: 1 }); icon(c, ic, x + cw - 116, y + 34, 88, TX);
        wrap(c, n1, x + 24, y + 176, cw - 40, 44, 38, TX, { head: 1, w: 600, lines: 2 }); wrap(c, d, x + 24, y + 262, cw - 44, 33, 29, DM, { lines: 5 });
        c.globalAlpha = 1; if (i < n - 1) { c.fillStyle = GOLD; c.beginPath(); c.moveTo(x + cw + 2, y + 196); c.lineTo(x + cw + gap - 2, y + 210); c.lineTo(x + cw + 2, y + 224); c.fill(); }
      });
      txt(c, 'The goal stands at the top left of your screen the whole time, and an arrow hangs over the spot you need.', 36, 604, 30, DM);
    } else if (id === 'caught') {
      this.title(st.kind, 'HOW NOT TO GET CAUGHT', 'FOUR THINGS');
      RULES.forEach((R, i) => {
        const gap = 18, cw = (SW - 72 - gap * 3) / 4, x = 36 + i * (cw + gap), y = 116, h = 446, on = this.focus === i; c.globalAlpha = this.focus >= 0 && !on ? 0.3 : 1;
        c.fillStyle = 'rgba(255,214,244,0.06)'; c.fillRect(x, y, cw, h); rulePic(c, R.n, x, y, cw, 250, t); c.fillStyle = BAD; c.fillRect(x, y + 250, cw, 6);
        txt(c, R.t, x + 18, y + 304, 36, TX, { head: 1, max: cw - 36 }); wrap(c, R.d, x + 18, y + 344, cw - 34, 32, 28, DM, { lines: 4 });
        if (on) { c.strokeStyle = GOLD; c.lineWidth = 6; c.strokeRect(x - 3, y - 3, cw + 6, h + 6); } c.globalAlpha = 1;
      });
      icon(c, 'eye', 36, 586, 44, GOLD); wrap(c, 'The eye on your screen fills up while somebody is looking at you. When it is full, the alarm goes.', 96, 602, this.mode ? 1080 : 1440, 32, 30, DM, { lines: 2 });
    } else if (id === 'loud') {
      this.title(st.kind, 'GOING IN LOUD', 'BE QUICK');
      [['armor', 'VEST FIRST', 'Rifle, shotgun and vests are in the lockers. Take them before you leave.'], ['people', 'THEY SHOOT BACK', 'Clear a room before you walk into the next one. Use the corners.'], ['clock', 'SWAT IS COMING', `${st.kind === 'gov' ? 'Two and a half minutes' : 'Two minutes'} after the vault opens. Be out by then.`], ['star', 'COPS OUTSIDE', 'Lose them first. Nobody leads the police back home.']].forEach(([ic, a, b], i) => {
        const gap = 18, cw = (SW - 72 - gap * 3) / 4, x = 36 + i * (cw + gap), y = 116, h = 446; c.globalAlpha = this.focus >= 0 && this.focus !== i ? 0.3 : 1; c.fillStyle = 'rgba(255,214,244,0.06)'; c.fillRect(x, y, cw, h); icon(c, ic, x + cw / 2 - 80, y + 44, 160, i === 2 ? GOLD : TX); c.fillStyle = GOLD; c.fillRect(x, y + 250, cw, 6); txt(c, a, x + 18, y + 304, 36, TX, { head: 1, max: cw - 36 }); wrap(c, b, x + 18, y + 344, cw - 34, 32, 28, DM, { lines: 4 }); c.globalAlpha = 1;
      });
    }
    if (this.mode && live) { const o = id === 'how' ? (loud ? 'loud' : 'caught') : 'how', k = HOW[st.kind] && (st.kind === 'gov' || st.kind === 'casino'); if (k) B('p:' + o, SW - 36 - 262 - 14 - 270, 600, 270, 74, id === 'how' ? (loud ? 'Going in loud' : 'Not getting caught') : 'How it goes'); B('p:plan', SW - 36 - 262, 600, 262, 74, 'Back to the plan', { hot: 1 }); }
  }
  btn(live, id, x, y, w, h, label, o = {}) {
    const c = this.c; c.fillStyle = o.off ? 'rgba(255,214,244,0.05)' : o.hot ? dusk(c, x, x + w) : 'rgba(255,214,244,0.11)'; c.fillRect(x, y, w, h);
    if (!o.hot) { c.strokeStyle = LN; c.lineWidth = 2; c.strokeRect(x + 1, y + 1, w - 2, h - 2); }
    txt(c, label, x + w / 2, y + h / 2 + (o.px || 30) * 0.36, o.px || 30, o.off ? 'rgba(251,243,255,0.4)' : TX, { head: 1, align: 'center', max: w - 24 });
    if (live && !o.off) this.btns.push({ id, x, y, w, h });
  }
  // one thing you can pick: an icon, a name, a line about it; the picked one wears the dusk
  opt(live, id, x, y, w, h, ic, label, sub, on, off) {
    const c = this.c; c.fillStyle = on ? 'rgba(255,63,158,0.24)' : 'rgba(255,214,244,0.07)'; c.fillRect(x, y, w, h); if (on) { c.fillStyle = dusk(c, x, x + w); c.fillRect(x, y, w, 6); } c.strokeStyle = on ? '#ff8ac4' : LN; c.lineWidth = 2; c.strokeRect(x + 1, y + 1, w - 2, h - 2);
    c.globalAlpha = off ? 0.42 : 1; icon(c, ic, x + 18, y + h / 2 - 24, 48, on ? '#ffd1e6' : TX); txt(c, label, x + 84, y + 44, 32, TX, { head: 1, max: w - 130 }); wrap(c, sub, x + 84, y + 72, w - 100, 25, 24, DM, { lines: Math.floor((h - 50) / 25) }); c.globalAlpha = 1;
    if (on) icon(c, 'check', x + w - 44, y + 14, 30, OK);
    if (live && !off) this.btns.push({ id, x, y, w, h });
  }
  plan(B) {
    const c = this.c, H = G.heists, st = this.sel(), k = st.kind, J = jobInfo(k, H), live = this.id === 'plan', O = (...a) => this.opt(live, ...a), net = !!(G.net && G.net.connected), X = 440, W = SW - 36 - X, why = blocker(), stealthy = st.approach !== 'loud';
    this.title(k, J.n.toUpperCase());
    txt(c, J.take, SW - 36, 60, 40, GOLD, { head: 1, align: 'right', max: 420 });
    // left: the picture, the jobs this screen knows
    art(c, k, 36, 108, 380, 206); for (let i = 0; i < 5; i++) icon(c, 'star', 48 + i * 34, 274, 30, i < J.hot ? GOLD : 'rgba(255,255,255,0.28)');
    let y = 330;
    if (this.kinds.length > 1) for (const q of this.kinds) { const Q = jobInfo(q, H), on = q === k; c.fillStyle = on ? 'rgba(255,63,158,0.24)' : 'rgba(255,214,244,0.07)'; c.fillRect(36, y, 380, 66); c.fillStyle = on ? dusk(c, 36, 416) : 'rgba(0,0,0,0)'; c.fillRect(36, y, 6, 66); txt(c, Q.n, 56, y + 31, 28, TX, { head: 1, max: 350 }); txt(c, Q.s, 56, y + 56, 23, DM, { max: 350 }); if (live) this.btns.push({ id: 'k:' + q, x: 36, y, w: 380, h: 66 }); y += 74; }
    wrap(c, H.loaned && H.loaned(this.wall && this.wall.id) && k === 'casino' ? 'Qubebe lends you this place. Do the casino once: he keeps half of the money, you keep the warehouse.' : J.p, 36, y + 28, 380, 30, 26, DM, { lines: Math.floor((676 - y - 20) / 30) });
    // right: how, who, which crew
    const lab = (s, yy) => txt(c, s, X, yy, 25, '#ff8ac4', { head: 1 });
    let yy = 128;
    if (HOW[k]) { lab('HOW DO YOU GO IN?', yy); HOW[k].forEach(([v, ic, n, d], i) => O('a:' + v, X + i * (W / 2 + 7), yy + 14, W / 2 - 7, 132, ic, n, d, st.approach === v)); yy += 184; }
    else { lab('HOW IT GOES', yy); const S = stepsOf(k), cw = (W - 14 * (S.length - 1)) / S.length; S.forEach(([ic, n, d], i) => { const x = X + i * (cw + 14); c.fillStyle = 'rgba(255,214,244,0.07)'; c.fillRect(x, yy + 14, cw, 132); icon(c, ic, x + 14, yy + 26, 32, GOLD); txt(c, n, x + 54, yy + 52, 25, TX, { head: 1, max: cw - 64 }); wrap(c, d, x + 16, yy + 84, cw - 26, 25, 23, DM, { lines: 3 }); }); yy += 184; }
    lab('WHO COMES ALONG?', yy);
    const who = k === 'ai' ? [['solo', 'hand', 'Just you', 'LUMEN listens to every phone in Miami. This one is solo.', false]] : [['solo', 'hand', 'Just you', k === 'casino' || k === 'gov' ? 'One bag. A relay holds one vault panel while you hold the other.' : 'Nobody to split with.', false], ...(k === 'mil' ? [] : [['bots', 'people', 'Hired crew', 'Pick them up on the way. They carry bags and take a cut.', false]]), ['online', 'online', 'Online crew', net ? 'Opens a lobby. Up to eight of you.' : 'Join a server first: Map, Online tab.', !net]];
    who.forEach(([v, ic, n, d, off], i) => O('c:' + v, X + i * (W + 14) / 3, yy + 14, (W - 28) / 3, 108, ic, n, d, k === 'ai' || st.crew === v, off)); yy += 160;
    if (st.crew === 'bots' && k !== 'ai' && k !== 'mil') { lab('WHICH CREW?', yy); H.lineups().forEach((l, i) => O('l:' + l.id, X + i * (W + 14) / 3, yy + 14, (W - 28) / 3, 84, 'star', l.name, `${l.members.map((m) => m.name).join(', ')} · ${Math.round(l.cut * 100)}% each`, st.lineup === l.id)); }
    else { lab('GOOD TO KNOW', yy); wrap(c, k === 'casino' || k === 'gov' ? (stealthy ? 'Three team lives. Never seen and the vault shut behind you: a 10% bonus on top. Tap "Not getting caught" for the rules.' : 'Three team lives. The alarm goes the moment you walk in, so there is no quiet way back.') : 'You can call it off at this screen at any time.', X, yy + 44, W, 32, 28, DM, { lines: 2 }); }
    // the bottom row
    const g = k === 'casino' || k === 'gov', by = 600;
    if (why) txt(c, why, X, by - 8, 26, BAD, { w: 600 });
    B('go', X, by, 400, 76, st.crew === 'online' && k !== 'ai' ? 'OPEN THE LOBBY' : 'START THE HEIST', { hot: !why, off: !!why, px: 34 });
    if (HOW[k]) { B('p:how', X + 414, by, 210, 76, 'How it goes'); if (g) B('p:' + (stealthy ? 'caught' : 'loud'), X + 638, by, 280, 76, stealthy ? 'Not getting caught' : 'Going in loud'); }
    B('back', SW - 36 - 192, by, 192, 76, 'Leave');
  }
  // ---------------------------------------------------------------- using it
  open(w, kinds) {
    const S = this.wallOf(w.id);
    if (!S || this.mode || G.cutscene.active) return;
    this.hang(S);
    this.kinds = kinds.filter((k) => (k === 'mil' ? G.milops : k === 'ai' ? G.aitakedown : true));
    tidyPlan(G.heists, this.kinds, ['island', 'van']);
    const P = G.player, pc = P.char;
    P.activity = null; P.aiming = false; pc.weapon = null;
    this.mode = 'plan'; this.ct = 0; this.p0.copy(G.camera.position); G.camera.getWorldDirection(this.v3); this.q0.copy(this.p0).addScaledVector(this.v3, 6);
    const [x, z] = this.at(S.W / 2 + 0.95, 2.0); this.walkTo = { x, z, yaw: Math.atan2(S.x - x, S.z - z) };
    P.cinematic = true; G.input.unlock && G.input.unlock(); if (G.phone.open) G.phone.toggle(false);
    document.body.classList.add('inlobby'); this.tap.style.display = 'block'; bus.emit('sound', 'ui');
    this.slide('plan');
  }
  close(quiet) {
    if (!this.mode) return;
    this.mode = null; this.tap.style.display = 'none'; document.body.classList.remove('inlobby'); G.player.cinematic = false;
    if (!quiet) this.slide('idle');
  }
  click(cx, cy) {
    if (!this.mode || this.k < 1 || this.ct < 0.7) return;
    this.ndc.set(cx / innerWidth * 2 - 1, -(cy / innerHeight) * 2 + 1); this.ray.setFromCamera(this.ndc, G.camera);
    const hit = this.ray.intersectObject(this.mesh)[0]; if (!hit || !hit.uv) return;
    const px = hit.uv.x * SW, py = (1 - hit.uv.y) * SH, b = this.btns.find((r) => px >= r.x - 4 && px <= r.x + r.w + 4 && py >= r.y - 4 && py <= r.y + r.h + 4);
    if (!b) return;
    bus.emit('sound', 'ui');
    const [k, v] = b.id.split(':'), st = this.sel();
    if (k === 'back') { this.close(); return; }
    if (k === 'go') { this.go(); return; }
    if (k === 'p') { this.slide(v); return; }
    if (k === 'k') st.kind = v; else if (k === 'a') st.approach = v; else if (k === 'c') st.crew = v; else if (k === 'l') st.lineup = v;
    tidyPlan(G.heists, this.kinds, ['island', 'van']); this.draw();
  }
  go() {
    if (blocker()) return;
    const H = G.heists, w = this.wall.w, plan = finalPlan(this.sel());
    if (plan.crew === 'online' && plan.kind !== 'ai') { this.close(); H.hostLobby(w, plan); return; }
    if ((plan.kind === 'gov' || plan.kind === 'casino') && LEADS[plan.kind]) { this.close(true); this.brief(plan, () => H.start(w, plan)); return; }
    this.close(); H.start(w, plan);
  }
  // whoever leads the job walks in, says their piece in front of the slides, and off you go
  brief(plan, done) {
    const S = this.wall, L = LEADS[plan.kind], self = this, loud = plan.approach === 'loud', d = G.save.data, seen = d.briefed || (d.briefed = {}), key = plan.kind + (loud ? 'L' : 'S'), short = !!seen[key], pc = G.player.char;
    let over = false; const end = () => { if (over) return; over = true; seen[key] = 1; G.save.dirty(); self.slide('idle'); const [x, z] = self.at(S.W / 2 + 0.95, 2.0); if (dist(pc.x, pc.z, x, z) > 2.5) { pc.x = x; pc.z = z; } done(); };
    G.cutscene.play('brief', function* () {
      const CS = this, P = (r, o) => self.at(r, o), full = self.span(S), l0 = P(-S.W / 2 - (S.kind === 'gov' ? 5.2 : 0.9), S.kind === 'gov' ? 9.6 : 8.2), l1 = P(-S.W / 2 - 0.45, 2.1);
      const A = CS.spawnChar(L.model, l0[0], l0[1], S.yaw + Math.PI, L.look && L.look()); A.y = pc.y;
      const scr = () => { const q = P(0, full); CS.cut(q[0], S.y, q[1], S.x, S.y, S.z); }, two = () => { const a = P(0.4, 6.4), b = P(-S.W / 2 + (innerWidth < innerHeight ? -0.4 : 1.2), 0.6); CS.cut(a[0], 1.9, a[1], b[0], 2.3, b[1]); }, close = () => { const a = P(-S.W / 2 + 1.5, 4.3); CS.cut(a[0], 1.72, a[1], A.x, 1.55, A.z); };
      const say = (s) => CS.say(L.name, s), secs = (s) => 1.0 + s.length * 0.052;
      self.slide('title');
      { const a = P(S.W / 2 - 0.6, 7.6), b = P(-S.W / 2 - 0.6, 3); CS.cut(a[0], 2.1, a[1], b[0], 1.6, b[1]); }
      const px = P(S.W / 2 + 0.95, 2.0); CS.walkTo(pc, px[0], px[1], 1.6);
      const walk = CS.walkTo(A, l1[0], l1[1], 1.9), t0 = CS.active.t, T = L.talk(loud, short);
      say(T.hello); const h = secs(T.hello); yield () => CS.active.t - t0 > h && (walk() || CS.active.t - t0 > 7);
      A.x = l1[0]; A.z = l1[1]; A.vx = A.vz = 0; const face = S.yaw + 0.5; CS.tasks.push((dt) => { A.yaw += angDiff(face, A.yaw) * Math.min(1, dt * 6); return Math.abs(angDiff(face, A.yaw)) < 0.03; }); pc.yaw = Math.atan2(A.x - pc.x, A.z - pc.z);
      for (const q of T.part) { close(); A.pose.activity = 'talk'; say(q); yield secs(q); }
      A.pose.activity = 'point'; const n = stepsOf(plan.kind, loud).length; self.slide('how', 0); scr();
      for (let i = 0, m = T.how.length; i < m; i++) { say(T.how[i]); const a = Math.floor(i * n / m), b = Math.floor((i + 1) * n / m); for (let q = a; q < b; q++) { self.slide('how', q); yield secs(T.how[i]) / (b - a); } }
      const page = loud ? 'loud' : 'caught'; self.slide(page); if (T.four) { two(); say(T.four); yield secs(T.four); } scr();
      for (let i = 0; i < T.rules.length; i++) { self.slide(page, i); say(T.rules[i]); yield secs(T.rules[i]) + 0.25; }
      self.slide(page); close(); A.pose.activity = 'talk'; say(T.bye); yield secs(T.bye);
    }, end);
  }
  // how far back you have to stand to see all of it
  span(S) { const t = Math.tan(50 * Math.PI / 360), a = innerWidth / Math.max(1, innerHeight); return Math.min(S.room, Math.max(S.H / 2 / t, S.W / 2 / (t * a)) * 1.05 + 0.1); }
  playerStep(dt) {
    const pc = G.player.char, w = this.walkTo, dx = w.x - pc.x, dz = w.z - pc.z, d = Math.hypot(dx, dz);
    if (d > 0.15 && this.ct < 6) { const v = Math.min(2.2, 0.5 + d * 2.2); pc.physics(dt, dx / d * v, dz / d * v, 10); pc.yaw += angDiff(Math.atan2(dx, dz), pc.yaw) * Math.min(1, dt * 8); } else { pc.physics(dt, 0, 0); pc.yaw += angDiff(w.yaw, pc.yaw) * Math.min(1, dt * 5); }
    pc.animate(dt);
  }
  // the camera floats up over your shoulder and back until the whole screen is in the picture
  camera(dt) {
    const S = this.wall, cam = G.camera; this.ct += dt;
    const k = ease(clamp(this.ct / 1.7, 0, 1)), [x, z] = this.at(0, this.span(S));
    this.pos.set(x, S.y, z).lerp(this.p0, 1 - k); this.pos.y += Math.sin(k * Math.PI) * 0.7; this.look.set(S.x, S.y, S.z).lerp(this.q0, 1 - k);
    cam.position.copy(this.pos); cam.lookAt(this.look); if (Math.abs(cam.fov - 50) > 0.5) { cam.fov = 50; cam.updateProjectionMatrix(); } cam.updateMatrixWorld();
  }
  update(dt) {
    this.t += dt;
    if (!this.mode && (this.lookT = (this.lookT || 0) - dt) <= 0) {
      this.lookT = 0.4;
      const p = G.camera.position; let best = null, bd = 60; for (const S of this.walls()) { const d = dist(p.x, p.z, S.x, S.z); if (d < bd) { bd = d; best = S; } }
      if (!G.cutscene.active || !this.wall || best) this.hang(best);
    }
    if (!this.wall) return;
    if (this.k < 1) { this.k = Math.min(1, this.k + dt * 2.1); this.draw(); return; }
    if ((this.id === 'caught') && (this.drawT -= dt) <= 0) { this.drawT = G.quality === 'low' ? 0.12 : 0.05; this.draw(); }
  }
}
