// The in-world elevator. Every floor picker (apartment towers, hotels, gyms, rooftop bars, offices, garages) is a cabin:
// you step in and look at one big touchscreen that asks a plain question, "Where do you want to go?". One big button per
// place, locked ones say why, the bottom one lets you out again. Tap (or click, or press the number): the doors shut, the
// counter over them spins, a ding, and you walk out about a second later. Each building has its own cabin (THEMES): the
// light in it is worked out once, when it's built, so it looks the same on every quality setting.
import * as THREE from './three.js';
import { G, bus, clamp } from './game.js';
import { GeoBuilder, F } from './models.js';
import * as FN from './furniture.js';
import * as K from './inkit.js';

const CX = 26000, CZ = 26000;                   // where the cabin lives (well away from everything)
const W = 2.6, D = 2.4, H = 2.9, PI = Math.PI;
export const PANEL = { x: 0.76, y: 1.5, w: 0.86, h: 1.21 };
export const RIDE_VIEW = [0.02, 1.72, -1.14, 0.12, 1.5, D / 2]; // camera and target while it moves (endroad.js takes over from here)
const CW = 640, CH = 900;                       // the screen's canvas
const CLOSE = 0.32, RIDE = 0.8, OPEN = 0.3;     // seconds
const HEAD = 'Oswald, "Arial Narrow", Impact, sans-serif', BODY = '"Barlow Condensed", "Arial Narrow", system-ui, sans-serif';

// wall panels, trim, floor tiles a + b, the light in the walls, the accent on the screen
export const THEMES = {
  pink:   { wall: 0xd9769a, wood: 0xb0506f, trim: 0xe0b45e, a: 0xf4e6e4, b: 0xd98aa4, glow: 0xffd0dc, lit: 0xffb6cc, acc: ['#ff4f9a', '#a02fd0'] },
  gold:   { wall: 0x3c3532, wood: 0x6a4630, trim: 0xe0b45e, a: 0xefe6d6, b: 0x4a4240, glow: 0xffe2a6, lit: 0xffdf9e, acc: ['#d99a2c', '#a4581c'] },
  bunker: { wall: 0x5a6a5c, wood: 0x46564a, trim: 0xb9bec4, a: 0x6e7278, b: 0x5e6268, glow: 0xffe9b8, lit: 0xffe0a0, acc: ['#c9932a', '#7a5a1c'] },
  steel:  { wall: 0x9aa6b2, wood: 0x6f7c8a, trim: 0xd9dee3, a: 0x868c94, b: 0x747a82, glow: 0xd8f0ff, lit: 0xbfe6ff, acc: ['#2f9fe0', '#2a5ac8'] },
  marina: { wall: 0x2f6a78, wood: 0x8a5a3a, trim: 0xe0b45e, a: 0xf0ece2, b: 0x3f7a86, glow: 0xffe6bc, lit: 0xffdca8, acc: ['#ff4f9a', '#7a3fe0'] },
  palm:   { wall: 0xe6d6bc, wood: 0x8a5c3c, trim: 0xd9a050, a: 0xf4eee0, b: 0xc98a6a, glow: 0xffe8c4, lit: 0xffe0b0, acc: ['#ff6a5a', '#d02f8a'] },
};
const themeOf = (t) => (/tony/i.test(t) ? 'pink' : /equalix/i.test(t) ? 'gold' : /hollow/i.test(t) ? 'bunker' : /metrorail|garage/i.test(t) ? 'steel' : ['marina', 'palm', 'gold'][[...t].reduce((n, c) => n + c.charCodeAt(0), 0) % 3]);

// ---------------------------------------------------------------- the cabin
// the lamps of the room, baked into the colours: each lamp falls off with distance, corners go darker, lit things stay lit
function bake(b, lamps, amb = 0.4) {
  const g = b.build(), P = g.attributes.position.array, N = g.attributes.normal.array, C = g.attributes.col.array, n = b.n, out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    let l = 1.08;
    if (C[i * 4 + 3] !== F.EMIT) {
      const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; l = amb + 0.1 * Math.max(0, -N[i * 3 + 1] / 127);
      for (const [a, h, c, k] of lamps) { const dx = a - x, dy = h - y, dz = c - z, d = Math.hypot(dx, dy, dz) || 1; l += k * Math.max(0.06, (dx * N[i * 3] + dy * N[i * 3 + 1] + dz * N[i * 3 + 2]) / 127 / d) / (0.7 + d * d * 0.3); }
      l *= 0.8 + 0.2 * clamp(y / 0.5, 0, 1); if (C[i * 4 + 3] === F.METAL) l = l * 1.12 + 0.05;
    }
    for (let k = 0; k < 3; k++) out[i * 3 + k] = Math.min(1.1, C[i * 4 + k] / 255 * l * (C[i * 4 + 3] === F.EMIT ? 1 : 0.84));
  }
  g.setAttribute('color', new THREE.BufferAttribute(out, 3));
  return g;
}
export const cabinMat = () => (G._cabinMat = G._cabinMat || new THREE.MeshBasicMaterial({ vertexColors: true }));
export function cabinShell(theme = 'marina', landing = false) {
  const T = THEMES[theme] || THEMES.marina, b = new GeoBuilder(), hw = W / 2, hd = D / 2, t = 0.08, X0 = -1.0, X1 = 0.2, DH = 2.25;
  // the floor: stone tiles, a metal border and a diamond in the middle
  b.boxMM(-hw - t, -0.1, -hd - t, hw + t, 0, hd + t, 0x2a2b30); K.checker(b, -hw, -hd, hw, hd, 0.325, T.a, K.shade(T.a, 0.95), 255, 0.004); K.border(b, -hw + 0.12, -hd + 0.12, hw - 0.12, hd - 0.12, 0.09, T.b, 255, 0.008); K.border(b, -hw + 0.24, -hd + 0.24, hw - 0.24, hd - 0.24, 0.02, T.trim, F.METAL, 0.009);
  for (const [r, c, y] of [[0.62, T.trim, 0.01], [0.58, T.b, 0.012], [0.34, T.trim, 0.014], [0.31, T.a, 0.016]]) b.quad([0, y, r], [r, y, 0], [0, y, -r], [-r, y, 0], c, 255);
  // padded lower panels, a round handrail, lit fluted glass above, slim metal fins between: both sides and the back
  const side = (n, w) => {
    for (let i = 0; i < n; i++) { const c = -w / 2 + (i + 0.5) * w / n, p = w / n / 2 - 0.045; for (let r = 0; r < 2; r++) FN.rbox(b, c - p, 0.16 + r * 0.38, 0, c + p, 0.51 + r * 0.38, 0.06, 0.03, r ? T.wood : K.shade(T.wood, 0.93), F.CLOTH); b.boxMM(c - p, 1.12, 0, c + p, H - 0.22, 0.02, T.wall); for (let k = 0; k < 7; k++) { const x = c - p + 0.03 + (k + 0.5) * (2 * p - 0.06) / 7; b.boxMM(x - 0.018, 1.16, 0.02, x + 0.018, H - 0.26, 0.035, K.shade(T.wall, k % 2 ? 1.16 : 1.08)); } b.boxMM(c - p, 1.12, 0.02, c + p, 1.145, 0.05, T.lit, F.EMIT); b.boxMM(c - p, H - 0.25, 0.02, c + p, H - 0.225, 0.05, T.lit, F.EMIT); }
    for (let i = 0; i <= n; i++) FN.rbox(b, -w / 2 + i * w / n - 0.028, 0, 0, -w / 2 + i * w / n + 0.028, H, 0.075, 0.012, T.trim, F.METAL);
    b.boxMM(-w / 2, 0, 0, w / 2, 0.13, 0.05, 0x26242c); b.boxMM(-w / 2, 0.93, 0, w / 2, 1.1, 0.05, 0x2a2730); b.cyl(-w / 2 + 0.1, 1.02, 0.14, 0.026, w - 0.2, 14, T.trim, F.METAL, 'x'); for (let i = 0; i < n; i++) b.cyl(-w / 2 + (i + 0.5) * w / n, 1.02, 0.04, 0.013, 0.1, 8, T.trim, F.METAL, 'z');
  };
  b.boxMM(-hw - t, 0, -hd, -hw, H, hd, T.wall); b.boxMM(hw, 0, -hd, hw + t, H, hd, T.wall); b.boxMM(-hw, 0, -hd - t, hw, H, -hd, T.wall);
  K.onWall(b, -hw, 0, PI / 2, () => side(3, D)); K.onWall(b, hw, 0, -PI / 2, () => side(3, D)); K.onWall(b, 0, -hd, 0, () => side(4, W));
  // the front: the doorway in a metal portal with light down its edges, a hood for the floor counter, the screen's frame
  for (const [x0, y0, x1, y1] of [[-hw, 0, X0, H], [X1, 0, hw, H], [X0, DH, X1, H]]) b.boxMM(x0, y0, hd, x1, y1, hd + t, T.wall, 255, { bottom: true });
  K.onWall(b, 0, hd, PI, () => { // (mirrored: +x here is -x in the cabin)
    for (const x of [-X0, -X1]) { FN.rbox(b, x - 0.06, 0, -t, x + 0.06, DH + 0.06, 0.05, 0.015, T.trim, F.METAL); b.boxMM(x - 0.012, 0.1, 0.05, x + 0.012, DH, 0.056, T.lit, F.EMIT); } FN.rbox(b, -X1 - 0.06, DH, -t, -X0 + 0.06, DH + 0.1, 0.05, 0.015, T.trim, F.METAL);
    FN.rbox(b, 0.0, 2.4, 0, 0.8, 2.72, 0.07, 0.03, 0x17151c, F.METAL); const c = -PANEL.x, w = PANEL.w / 2, h = PANEL.h / 2; FN.rbox(b, c - w - 0.06, PANEL.y - h - 0.06, 0, c + w + 0.06, PANEL.y + h + 0.06, 0.028, 0.03, 0x17151c, F.METAL); for (const s of [-1, 1]) b.boxMM(c - w - 0.06, PANEL.y + s * (h + 0.075) - 0.008, 0.01, c + w + 0.06, PANEL.y + s * (h + 0.075) + 0.008, 0.03, T.lit, F.EMIT);
    b.boxMM(-hw, 0, 0, -X1 - 0.06, 0.13, 0.04, 0x26242c); FN.rbox(b, -hw + 0.03, 0.2, 0, -X1 - 0.1, 0.74, 0.03, 0.02, T.wood, F.CLOTH); FN.rbox(b, -hw + 0.03, 2.3, 0, -X1 - 0.1, H - 0.16, 0.03, 0.02, T.wood, F.CLOTH);
  });
  // the ceiling: a raised ring of light in a coffer, four little downlights
  b.quad([-hw, H, -hd], [hw, H, -hd], [hw, H, hd], [-hw, H, hd], K.shade(T.a, 0.98)); for (const [r0, r1, y, c, f] of [[0.62, 0.76, H - 0.02, T.glow, F.EMIT], [0.76, 0.8, H - 0.05, T.trim, F.METAL], [0.58, 0.62, H - 0.05, T.trim, F.METAL]]) for (let k = 0; k < 48; k++) { const a = k / 48 * PI * 2, e = (k + 1) / 48 * PI * 2, p = (q, r) => [Math.cos(q) * r * 1.1, y, Math.sin(q) * r]; b.quad(p(a, r0), p(a, r1), p(e, r1), p(e, r0), c, f); }
  for (const x of [-1, 1]) for (const z of [-0.95, 0.95]) { b.cyl(x, H - 0.03, z, 0.075, 0.03, 20, T.trim, F.METAL); b.cyl(x, H - 0.034, z, 0.055, 0.006, 20, 0xfff6e4, F.EMIT); }
  // what's outside the doors: a lit landing with a picture, a plant and a runner
  if (landing) { const z0 = hd + t, z1 = hd + 2.4; K.checker(b, -2.2, z0, 1.4, z1, 0.6, T.a, K.shade(T.a, 0.93), 255, 0.002); b.boxMM(-2.2, 0, z1, 1.4, 2.8, z1 + 0.1, 0xf4ead8); b.boxMM(-2.3, 0, z0, -2.2, 2.8, z1, 0xeadfca); b.boxMM(1.4, 0, z0, 1.5, 2.8, z1, 0xeadfca); b.quad([-2.2, 2.8, z0], [1.4, 2.8, z0], [1.4, 2.8, z1], [-2.2, 2.8, z1], 0xfff6e6); K.floor(b, -2.2, hd + 0.9, 1.4, hd + 1.8, 0.01, T.b, F.CARPET); K.onWall(b, -0.4, z1, PI, () => { for (const [x0, x1] of [[-1.8, -0.62], [-0.58, 0.58], [0.62, 1.8]]) b.boxMM(x0, 0.14, 0, x1, 1.0, 0.03, T.wood, F.WOOD); b.boxMM(-1.8, 1.0, 0, 1.8, 1.05, 0.05, T.trim, F.METAL); FN.art(b, 0, 1.3, 0.04, 0, 1.1, 0.85, 3); b.boxMM(-0.3, 2.3, 0.04, 0.3, 2.33, 0.12, T.glow, F.EMIT, { bottom: true }); }); K.planter(b, -1.6, z1 - 0.5, 0.42, 0.45, T.wall, 1.1); }
  return bake(b, [[-0.55, 2.7, -0.4, 0.62], [0.55, 2.7, -0.4, 0.62], [0, 2.7, 0.5, 0.62], [0, 1.6, -0.6, 0.34], [-0.4, 2.5, hd + 1.2, 0.8]]);
}
// one door leaf, brushed with an inlaid sunrise line; it slides on x
export function doorLeaf(theme = 'marina') {
  const T = THEMES[theme] || THEMES.marina, b = new GeoBuilder(), c = 0x9aa2ac;
  FN.rbox(b, 0, 0, 0, 0.6, 2.25, 0.04, 0.008, c, F.METAL); K.onWall(b, 0.3, 0, PI, () => { for (let k = 0; k < 3; k++) b.boxMM(-0.15 + k * 0.15 - 0.009, 0.1, 0, -0.15 + k * 0.15 + 0.009, 2.15, 0.006, K.shade(c, 0.8)); b.boxMM(-0.3, 1.0, 0, 0.3, 1.05, 0.008, T.trim, F.METAL); b.boxMM(-0.3, 1.09, 0, 0.3, 1.1, 0.008, T.trim, F.METAL); });
  return bake(b, [[0.3, 2.2, -1.2, 1.1], [0.3, 1.2, -1.4, 0.9]], 0.45);
}
// the screen while the cabin moves (also Tony's, endroad.js): where you're going, arrows running that way, a bar filling
export function rideScreen(c, w, h, { title, name, sub, down, k = 0, done, acc = THEMES.marina.acc, t = 0 }) {
  const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#1c1428'); g.addColorStop(1, '#0d0a14'); c.fillStyle = g; c.fillRect(0, 0, w, h);
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#b9aecb'; c.font = `600 ${w * 0.05}px ${BODY}`; c.fillText(title, w / 2, h * 0.08);
  const ac = c.createLinearGradient(0, h * 0.2, w, h * 0.55); ac.addColorStop(0, acc[0]); ac.addColorStop(1, acc[1]);
  if (done) { c.strokeStyle = '#3dff8b'; c.lineWidth = w * 0.045; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); c.moveTo(w * 0.34, h * 0.35); c.lineTo(w * 0.46, h * 0.43); c.lineTo(w * 0.68, h * 0.26); c.stroke(); }
  else for (let i = 0; i < 3; i++) { const q = ((t * 1.8 + i / 3) % 1), y = h * (down ? 0.2 + q * 0.26 : 0.46 - q * 0.26), s = down ? 1 : -1; c.globalAlpha = Math.sin(q * PI); c.fillStyle = ac; c.beginPath(); c.moveTo(w * 0.28, y); c.lineTo(w * 0.5, y + s * h * 0.09); c.lineTo(w * 0.72, y); c.lineTo(w * 0.72, y + s * h * 0.055); c.lineTo(w * 0.5, y + s * h * 0.145); c.lineTo(w * 0.28, y + s * h * 0.055); c.closePath(); c.fill(); }
  c.globalAlpha = 1; c.fillStyle = '#fff'; fit(c, name, w * 0.88, w * 0.125, 700, HEAD); c.fillText(name, w / 2, h * 0.65); if (sub) { c.fillStyle = '#b9aecb'; fit(c, sub, w * 0.86, w * 0.058, 600, BODY); c.fillText(sub, w / 2, h * 0.735); }
  c.fillStyle = '#ffffff1c'; c.fillRect(w * 0.12, h * 0.84, w * 0.76, h * 0.016); c.fillStyle = done ? '#3dff8b' : ac; c.fillRect(w * 0.12, h * 0.84, w * 0.76 * clamp(k, 0, 1), h * 0.016);
}
const fit = (c, s, max, px, wt, fam) => { c.font = `${wt} ${px}px ${fam}`; const m = c.measureText(s).width; if (m > max) c.font = `${wt} ${px * max / m}px ${fam}`; };

export class Elevator {
  constructor(scene) {
    this.scene = scene; this.active = null; this.cabins = {}; this.hover = -9;
    const g = this.group = new THREE.Group(); g.position.set(CX, 0, CZ); g.visible = false; scene.add(g);
    const plane = (w, h, tex, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })); m.position.set(x, y, z); m.rotation.y = PI; g.add(m); return m; };
    const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
    // the screen, and the counter over the doors
    this.canvas = cv(CW, CH); this.ctx = this.canvas.getContext('2d'); this.tex = new THREE.CanvasTexture(this.canvas); this.tex.anisotropy = 4; this.screen = plane(PANEL.w, PANEL.h, this.tex, PANEL.x, PANEL.y, D / 2 - 0.035);
    this.dc = cv(320, 112); this.dctx = this.dc.getContext('2d'); this.dtex = new THREE.CanvasTexture(this.dc); plane(0.72, 0.252, this.dtex, -0.4, 2.56, D / 2 - 0.075);
    this.ray = new THREE.Raycaster(); this.ndc = new THREE.Vector2(); this.v3 = new THREE.Vector3();
    // taps on the screen: a see-through layer over the game while you're in the cabin, with one line of help on it
    const tap = this.tap = document.createElement('div'); tap.id = 'elevtap'; tap.style.cssText = 'position:fixed;inset:0;z-index:40;display:none;touch-action:none'; tap.innerHTML = '<div class="elevhint"></div>'; document.body.appendChild(tap);
    tap.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.click(e.clientX, e.clientY); });
    tap.addEventListener('pointermove', (e) => { const A = this.active; if (!A || A.phase !== 'pick' || e.pointerType === 'touch') return; const b = this.at(e.clientX, e.clientY), i = b ? b.i : -9; tap.style.cursor = b ? 'pointer' : 'default'; if (i !== this.hover) { this.hover = i; this.draw(); } });
    addEventListener('keydown', (e) => { const A = this.active; if (!A || A.phase !== 'pick') return; if (/^[1-9]$/.test(e.key)) { const i = +e.key - 1; if (i < A.opts.length) this.pick(i); } if (e.key === '0' || e.key === 'Backspace' || e.key === 'Escape') this.pick(-1); });
  }
  dress(k) { // the cabin of this building (built the first time you use it)
    for (const n in this.cabins) this.cabins[n].visible = false;
    if (!this.cabins[k]) { const m = this.cabins[k] = new THREE.Group(), dg = doorLeaf(k); m.add(new THREE.Mesh(cabinShell(k, true), cabinMat())); m.L = new THREE.Mesh(dg, cabinMat()); m.R = new THREE.Mesh(dg, cabinMat()); for (const d of [m.L, m.R]) { d.position.set(0, 0, D / 2 + 0.015); m.add(d); } this.group.add(m); }
    const m = this.cabins[k]; m.visible = true; this.doorL = m.L; this.doorR = m.R;
  }

  // opts: [{ label, sub, ok, down, handoff }]; onPick(o) runs once you're out of the cabin (handoff: as soon as the doors shut). ride: false = no ride (the garages' own
  // elevator does the moving after you choose)
  open({ title, opts, onPick, ride = true }) {
    if (this.active || !opts || !opts.length) return;
    const P = G.player, pc = P.char;
    if (G.ui.dialogOpen && G.ui.closeDialog) G.ui.closeDialog();
    if (G.input && G.input.unlock) G.input.unlock();
    G.ui.fade();
    bus.emit('sound', 'door');
    const name = String(title || 'Elevator'), theme = themeOf(name);
    this.active = { title: name, opts, onPick, ride, phase: 'pick', t: 0, all: 0, view: 0, sel: -1, flash: -1, acc: THEMES[theme].acc, back: { x: pc.x, y: pc.y, z: pc.z, yaw: pc.yaw, floorRef: pc.floorRef, camYaw: P.camYaw } };
    this.dress(theme); this.group.visible = true; this.hover = -9;
    pc.floorRef = null; this.stand(pc); pc.weapon = null; P.aiming = false; P.cinematic = true;
    this.doors(1); this.draw(); this.counter('OPEN');
    this.tap.style.display = 'block'; this.tap.style.cursor = 'default'; this.tap.firstChild.textContent = G.isTouch ? 'Tap where you want to go' : `Click where you want to go, or press 1–${Math.min(9, opts.length)}`; this.tap.firstChild.style.opacity = 1;
  }
  stand(pc) { pc.x = CX - 0.5; pc.z = CZ + 0.1; pc.y = 0; pc.yaw = 0; pc.vx = pc.vz = 0; pc.hidden = true; }
  doors(open) { const s = 0.6 * open; this.doorL.position.x = -1.0 - s; this.doorR.position.x = -0.4 + s; }
  at(cx, cy) { // the button under the pointer (a near miss counts: fingers are wide)
    const A = this.active; this.ndc.set(cx / innerWidth * 2 - 1, -(cy / innerHeight) * 2 + 1); this.ray.setFromCamera(this.ndc, G.camera);
    const hit = this.ray.intersectObject(this.screen)[0]; if (!hit || !hit.uv) return null;
    const px = hit.uv.x * CW, py = (1 - hit.uv.y) * CH; return (A.btns || []).find((r) => px >= r.x - 8 && px <= r.x + r.w + 8 && py >= r.y - 7 && py <= r.y + r.h + 7) || null;
  }
  click(cx, cy) { const A = this.active; if (!A || A.phase !== 'pick') return; const b = this.at(cx, cy); if (b) this.pick(b.i); }
  pick(i) {
    const A = this.active;
    if (!A || A.phase !== 'pick') return;
    if (i < 0) { A.phase = 'leave'; A.t = 0; A.sel = -1; bus.emit('sound', 'ui'); return; }
    const o = A.opts[i];
    if (!o) return;
    if (o.ok === false) { A.flash = i; A.flashT = 1.6; bus.emit('sound', 'click'); this.draw(); return; }
    A.sel = i; A.phase = A.ride ? 'close' : 'leave'; A.t = 0; this.tap.firstChild.style.opacity = 0; this.tap.style.cursor = 'default';
    bus.emit('sound', 'ui');
    if (A.ride) { bus.emit('sound', 'elevator'); this.draw(); this.counter(null, o.down); }
  }

  // ---------------------------------------------------------------- every frame
  update(dt) {
    const A = this.active;
    if (!A) return;
    const P = G.player, pc = P.char;
    if (P.state !== 'alive') { this.finish(false); return; }
    A.t += dt; A.all += dt;
    if (A.flash >= 0 && (A.flashT -= dt) <= 0) { A.flash = -1; this.draw(); }
    let shake = 0;
    switch (A.phase) {
      case 'close': this.doors(1 - ease(A.t / CLOSE)); if (A.t >= CLOSE) { if (A.opts[A.sel].handoff) { this.look(1, 0); this.finish(true, true); return; } A.phase = 'ride'; A.t = 0; } break;
      case 'ride': shake = Math.sin(A.t * 40) * 0.003 * Math.sin(clamp(A.t / RIDE, 0, 1) * PI); this.draw(); this.counter(null, A.opts[A.sel].down); if (A.t >= RIDE) { A.phase = 'open'; A.t = 0; bus.emit('sound', 'ping'); this.draw(); this.counter('OPEN'); } break;
      case 'open': this.doors(ease(A.t / OPEN)); if (A.t >= OPEN) this.finish(true); break;
      case 'leave': if (A.t > 0.12) this.finish(A.sel >= 0); break;
    }
    if (!this.active) return;
    // you see it through your own eyes: close to the screen first, then a step back to watch the doors
    this.stand(pc);
    A.view = A.phase === 'pick' || A.phase === 'leave' ? 0 : Math.min(1, A.view + dt / CLOSE);
    this.look(ease(A.view), shake);
  }
  look(k, shake) {
    const cam = G.camera, a = innerWidth / innerHeight, R = RIDE_VIEW;
    if (Math.abs(cam.fov - 50) > 0.5) { cam.fov = 50; cam.updateProjectionMatrix(); } // (the cutscene lens: End of the Road hands over from here without a cut)
    // the whole screen in the picture, as big as it goes: by height on a wide window, by width on a phone held upright
    const d = clamp(Math.max(PANEL.h / 0.933 / 0.74, PANEL.w / 0.933 / a / 0.86), 1.3, 2.33), px = PANEL.x - Math.min(0.26, a * 0.17), tx = PANEL.x - Math.min(0.3, a * 0.17), m = (p, q) => p + (q - p) * k;
    cam.position.set(CX + m(px, R[0]), m(PANEL.y + 0.05, R[1]) + shake, CZ + m(D / 2 - d, R[2])); cam.lookAt(this.v3.set(CX + m(tx, R[3]), m(PANEL.y - 0.02, R[4]) + shake, CZ + R[5]));
  }
  // quiet: no fade (a handoff: the doors are shut and the next scene starts in an identical cabin, endroad.js)
  finish(go, quiet) {
    const A = this.active;
    if (!A) return;
    this.active = null;
    this.tap.style.display = 'none';
    this.group.visible = false;
    const P = G.player, pc = P.char, bk = A.back;
    if (!quiet) G.ui.fade();
    // back where you got in (the destination moves you on from there)
    pc.x = bk.x; pc.y = bk.y; pc.z = bk.z; pc.yaw = bk.yaw; pc.floorRef = bk.floorRef; P.camYaw = bk.camYaw;
    P.cinematic = false; pc.hidden = false;
    if (go && A.sel >= 0 && A.onPick) A.onPick(A.opts[A.sel]);
  }

  // ---------------------------------------------------------------- the screen and the counter
  counter(str, down) {
    const c = this.dctx, A = this.active; c.fillStyle = '#0b0910'; c.fillRect(0, 0, 320, 112); c.textAlign = 'center'; c.textBaseline = 'middle';
    if (str) { c.fillStyle = '#3dff8b'; c.font = `700 58px ${HEAD}`; c.fillText(str, 160, 60); }
    else { const t = A ? A.all : 0; c.fillStyle = '#ffcf6a'; for (let i = 0; i < 3; i++) { const q = (t * 3 + i / 3) % 1, y = down ? 20 + q * 66 : 92 - q * 66, s = down ? 1 : -1; for (const x of [70, 250]) { c.globalAlpha = Math.sin(q * PI); c.beginPath(); c.moveTo(x - 24, y); c.lineTo(x, y + s * 20); c.lineTo(x + 24, y); c.fill(); } } c.globalAlpha = 1; c.font = `700 58px ${HEAD}`; c.fillText(down ? 'DOWN' : 'UP', 160, 60); }
    this.dtex.needsUpdate = true;
  }
  draw() {
    const A = this.active, c = this.ctx;
    if (!A) return;
    this.tex.needsUpdate = true;
    if (A.phase !== 'pick' && A.sel >= 0) { const o = A.opts[A.sel]; A.btns = []; rideScreen(c, CW, CH, { title: A.title, name: words(o.label), sub: A.phase === 'open' ? 'You have arrived' : o.down ? 'Going down' : 'Going up', down: o.down, k: A.phase === 'ride' ? A.t / RIDE : A.phase === 'open' ? 1 : 0, done: A.phase === 'open', acc: A.acc, t: A.all }); return; }
    const g = c.createLinearGradient(0, 0, 0, CH); g.addColorStop(0, '#1d152a'); g.addColorStop(1, '#0e0b16'); c.fillStyle = g; c.fillRect(0, 0, CW, CH);
    c.textBaseline = 'middle'; c.textAlign = 'left'; c.fillStyle = '#b9aecb'; fit(c, A.title, CW - 56, 27, 600, BODY); c.fillText(A.title, 28, 38); c.fillStyle = '#fff'; c.font = `600 47px ${HEAD}`; c.fillText('Where do you want to go?', 28, 88); c.fillStyle = A.acc[0]; c.fillRect(28, 122, 92, 6);
    const n = A.opts.length, cols = n > 7 ? 2 : 1, rows = Math.ceil(n / cols), top = 148, bot = CH - 116, gap = 12, bh = Math.min(118, (bot - top - gap * (rows - 1)) / rows), bw = (CW - 48 - gap * (cols - 1)) / cols;
    A.btns = [];
    A.opts.forEach((o, i) => {
      const x = 24 + Math.floor(i / rows) * (bw + gap), y = top + (i % rows) * (bh + gap), here = /you are here/i.test(o.sub || ''), off = o.ok === false, fl = i === A.flash, hv = i === this.hover && !off, s = bh - 24;
      if (off) c.fillStyle = fl ? '#6a1f34' : '#ffffff0d'; else { const q = c.createLinearGradient(x, y, x + bw, y + bh); q.addColorStop(0, A.acc[0]); q.addColorStop(1, A.acc[1]); c.fillStyle = q; }
      c.fillRect(x, y, bw, bh); if (hv) { c.fillStyle = '#ffffff30'; c.fillRect(x, y, bw, bh); c.strokeStyle = '#fff'; c.lineWidth = 5; c.strokeRect(x + 2.5, y + 2.5, bw - 5, bh - 5); }
      // the picture (or floor number) on the left, the place in big letters, what it is underneath
      c.fillStyle = off ? '#ffffff12' : '#00000038'; c.fillRect(x + 12, y + 12, s, s); const e = pic(o.label), txt = words(o.label), code = (txt.match(/\d+/) || [txt[0] || '?'])[0]; c.textAlign = 'center'; c.globalAlpha = off && !here ? 0.45 : 1; c.fillStyle = '#fff'; c.font = e ? `${s * 0.56}px system-ui, "Apple Color Emoji", sans-serif` : `700 ${s * 0.6}px ${HEAD}`; c.fillText(e || code, x + 12 + s / 2, y + bh / 2 + 2); c.globalAlpha = 1;
      const tx = x + s + 30, tw = bw - s - (cols > 1 ? 40 : 100), sub = fl && !here ? `Locked: ${o.sub || 'not for you'}` : o.sub; c.textAlign = 'left'; c.fillStyle = off ? '#a79fb8' : '#fff'; fit(c, txt, tw, Math.min(cols > 1 ? 32 : 42, bh * 0.4), 600, HEAD); c.fillText(txt, tx, y + (sub ? bh * 0.36 : bh / 2 + 2));
      if (sub) { c.fillStyle = here ? '#3dff8b' : fl ? '#ffb3c2' : off ? '#8d86a0' : '#ffffffd0'; fit(c, sub, tw, Math.min(cols > 1 ? 22 : 28, bh * 0.27), 600, BODY); c.fillText(sub, tx, y + bh * 0.72); }
      if (cols === 1) { const mx = x + bw - 40, my = y + bh / 2; if (off && !here) { c.strokeStyle = '#8d86a0'; c.lineWidth = 4; c.beginPath(); c.arc(mx, my - 6, 9, PI, 0); c.stroke(); c.fillStyle = '#8d86a0'; c.fillRect(mx - 14, my - 5, 28, 21); } else if (here) { c.fillStyle = '#3dff8b'; c.beginPath(); c.arc(mx, my, 10, 0, PI * 2); c.fill(); } else { c.fillStyle = '#fff'; const u = o.down ? 1 : -1; c.beginPath(); c.moveTo(mx - 15, my - u * 8); c.lineTo(mx + 15, my - u * 8); c.lineTo(mx, my + u * 13); c.closePath(); c.fill(); } }
      A.btns.push({ i, x, y, w: bw, h: bh });
    });
    const y = CH - 92, hv = this.hover === -1; c.strokeStyle = hv ? '#fff' : '#ffffff55'; c.lineWidth = 3; if (hv) { c.fillStyle = '#ffffff22'; c.fillRect(24, y, CW - 48, 68); } c.strokeRect(25.5, y + 1.5, CW - 51, 65); c.fillStyle = '#fff'; c.textAlign = 'center'; c.font = `600 31px ${HEAD}`; c.fillText('Stay here, let me out', CW / 2, y + 36); A.btns.push({ i: -1, x: 24, y, w: CW - 48, h: 68 });
  }
}
const ease = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
// the floor labels start with an emoji (they're shared with the old menus): the picture and the words, apart
const pic = (s) => (String(s || '').match(/^[^\w(]+/u) || [''])[0].trim(), words = (s) => String(s || '').replace(/^[^\w(]+/u, '').trim();
