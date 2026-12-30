// Where Jeffery's story ends up: EQUAL, a sandwich shop on the beach. One sandwich, cut in half; the other half is for
// whoever's next to you. It's built the day The Annual Meeting is over (meeting.js) and it stays: Jeffery behind the
// counter, Priya at a window with a view, and Biscuit, who used to work for the FBI.
import * as THREE from './three.js';
import { G, bus, dist, pick, rand } from './game.js';
import { GeoBuilder, F } from './models.js';
import { Character } from './characters.js';
import { MAT } from './render.js';
import { P2 } from './hollow.js';
import { PRIYA, PRI } from './express.js';
import { letterMesh } from './eqletters.js';
import * as FN from './furniture.js';
import * as K from './inkit.js';

const PI = Math.PI, PIH = PI / 2, CREAM = 0xfaf1dd, CORAL = 0xf07a5e, TEAL = 0x3f9c98, GOLD = 0xd9b03c, OAK = 0xb98a5a, J = 'Jeffery Equalix';
// in its own frame the shop looks at the sea (+z), and x runs along the beach
export const SHOP = { x: 1084, z: 196, yaw: PIH, W: 7.4, D: 4.4 };
export const s2 = (lx, lz) => [SHOP.x + lz, SHOP.z - lx];
export const s3 = (lx, y, lz) => [SHOP.x + lz, y, SHOP.z - lx];
export const JB = [-0.6, 0.9], PRW = [2.45, 1.05], SEATB = [0, 13.6]; // behind the counter, at the window, the bench by the water
const mesh = (fn) => { const b = new GeoBuilder(); fn(b); const m = new THREE.Mesh(b.build(), MAT.city); m.castShadow = true; return m; };

// ---------------------------------------------------------------- Biscuit. He sits, stands and runs; the tail never stops
export function dogMesh() {
  const A = 0xc98a4a, W = 0xf6eddc, D = 0x7a4a28, N = 0x1c1614, g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const add = (par, x, y, z, fn) => { const m = mesh(fn); m.position.set(x, y, z); par.add(m); return m; };
  add(body, 0, 0, 0, (b) => { b.sphere(0, 0.36, 0.13, 0.115, 0.13, 0.17, 18, 12, A, F.CLOTH); b.sphere(0, 0.36, -0.12, 0.11, 0.115, 0.17, 18, 12, A, F.CLOTH); b.sphere(0, 0.395, 0, 0.1, 0.09, 0.2, 16, 10, D, F.CLOTH); b.sphere(0, 0.3, 0.17, 0.085, 0.1, 0.13, 14, 10, W, F.CLOTH); b.cyl(0, 0.4, 0.22, 0.075, 0.15, 14, A, F.CLOTH, 'y', 0.062); });
  const head = new THREE.Group(); head.position.set(0, 0.56, 0.26); body.add(head); const hd = mesh((b) => { b.sphere(0, 0, 0, 0.088, 0.085, 0.095, 18, 12, A, F.CLOTH); b.sphere(0, -0.022, 0.095, 0.048, 0.042, 0.075, 14, 10, W, F.CLOTH); b.sphere(0, 0.03, 0.055, 0.022, 0.05, 0.05, 10, 8, W, F.CLOTH); b.sphere(0, -0.004, 0.166, 0.02, 0.016, 0.014, 10, 8, N); for (const s of [-1, 1]) { b.sphere(s * 0.042, 0.022, 0.078, 0.013, 0.014, 0.01, 10, 8, N); b.sphere(s * 0.046, 0.028, 0.087, 0.004, 0.004, 0.003, 6, 5, 0xffffff, F.EMIT); } b.cyl(0, -0.105, -0.02, 0.07, 0.022, 18, CORAL, F.CLOTH); b.cyl(0, -0.125, 0.052, 0.017, 0.006, 14, GOLD, F.METAL, 'z'); }); head.add(hd);
  const ears = [-1, 1].map((s) => add(head, s * 0.076, 0.045, -0.01, (b) => b.sphere(s * 0.012, -0.06, 0, 0.018, 0.075, 0.045, 12, 8, D, F.CLOTH)));
  const legs = [[-0.07, 0.17], [0.07, 0.17], [-0.07, -0.18], [0.07, -0.18]].map(([x, z]) => add(g, x, 0.3, z, (b) => { b.cyl(0, -0.27, 0, 0.026, 0.29, 10, A, F.CLOTH, 'y', 0.038); b.sphere(0, -0.275, 0.014, 0.034, 0.026, 0.045, 10, 8, W, F.CLOTH); }));
  const tail = add(body, 0, 0.42, -0.26, (b) => { b.push(new THREE.Matrix4().makeRotationX(-0.55)); b.cyl(0, 0, 0, 0.022, 0.2, 10, A, F.CLOTH, 'y', 0.015); b.sphere(0, 0.21, 0, 0.018, 0.035, 0.018, 10, 8, W, F.CLOTH); b.pop(); }); let t = rand(0, 5);
  return { g, head, st: 'sit', put(x, y, z, yaw) { g.position.set(x, y, z); g.rotation.y = yaw; }, tick(dt, o = {}) { // o.at: a point he's looking at
    t += dt; const run = this.st === 'run', sit = this.st === 'sit'; tail.rotation.z = Math.sin(t * (run ? 9 : 13)) * (sit ? 0.55 : 0.75); body.rotation.x = sit ? -0.62 : run ? Math.sin(t * 15) * 0.09 : 0; body.position.set(0, sit ? -0.075 : run ? Math.abs(Math.sin(t * 7.5)) * 0.07 : Math.sin(t * 3) * 0.004, sit ? -0.05 : 0); head.rotation.x = sit ? 0.56 : 0; head.rotation.z = sit ? Math.sin(t * 0.7) * 0.2 : 0; let y = Math.sin(t * 0.43) * 0.25; if (o.at) { const a = Math.atan2(o.at[0] - g.position.x, o.at[1] - g.position.z) - g.rotation.y; y = Math.max(-1, Math.min(1, Math.atan2(Math.sin(a), Math.cos(a)))); } head.rotation.y += (y - head.rotation.y) * Math.min(1, dt * 6); ears.forEach((e, i) => { e.rotation.z = (i ? 1 : -1) * (run ? 0.6 + Math.sin(t * 15) * 0.4 : 0.05); });
    legs.forEach((l, i) => { const f = i < 2; l.rotation.x = run ? Math.sin(t * 15 + (f ? 0 : 2.4) + (i % 2) * 0.5) * 0.85 : sit ? (f ? 0.02 : -1.25) : 0; l.position.set(i % 2 ? 0.07 : -0.07, sit && !f ? 0.09 : 0.3 + (run ? body.position.y : 0), f ? (sit ? 0.09 : 0.17) : sit ? -0.13 : -0.18); });
  } };
}
// half a sandwich, for holding or for leaving on a bench
export const halfMesh = (s = 1) => mesh((b) => { for (const [y, h, c, w] of [[0, 0.02, 0xc8965a, 1], [0.02, 0.008, 0x6aa04a, 1.1], [0.028, 0.012, 0xf2c14e, 1.05], [0.04, 0.008, 0xd8432f, 1], [0.048, 0.02, 0xc8965a, 1]]) { const p = (x, z, q) => [x * w * s, (y + (q ? h : 0)) * s, z * w * s], A = [0, -0.075], B = [0, 0.075], C = [0.082, 0]; b.tri(p(...A, 1), p(...B, 1), p(...C, 1), c); b.tri(p(...A), p(...C), p(...B), c); for (const [m, n] of [[A, C], [C, B], [B, A]]) { b.quad(p(...m), p(...n), p(...n, 1), p(...m, 1), c); b.quad(p(...n), p(...m), p(...m, 1), p(...n, 1), c); } } });

export function buildShop(scene) {
  const g = new THREE.Group(), w = SHOP.W / 2, d = SHOP.D / 2, H = 3.0; g.position.set(SHOP.x, 0, SHOP.z); g.rotation.y = SHOP.yaw; g.visible = false; scene.add(g);
  g.add(mesh((b) => {
    // a deck with steps of rope and shells round it, walls in stripes, a roof you could dry a towel on
    for (let i = 0; i < 30; i++) b.boxMM(-w - 1.4 + i * 0.34, -0.2, -d - 0.3, -w - 1.4 + i * 0.34 + 0.325, 0.06, 6.6, i % 3 ? 0xc9a77a : 0xbd9a6c, F.WOOD); for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const x = s * (w + 1.45), z = -d + 0.2 + i * 2.1; b.cyl(x, -0.2, z, 0.06, 1.05, 12, 0xf2ead8, F.WOOD); b.sphere(x, 0.88, z, 0.075, 0.06, 0.075, 12, 8, TEAL); if (i < 4) for (let q = 0; q < 8; q++) { const y = (t) => 0.72 - Math.sin(t * PI) * 0.2; b.push(new THREE.Matrix4().makeTranslation(x, y((q + 0.5) / 8), z + (q + 0.5) * 2.1 / 8).multiply(new THREE.Matrix4().makeRotationX(Math.atan2(y(q / 8) - y((q + 1) / 8), 2.1 / 8)))); b.boxMM(-0.02, -0.02, -0.14, 0.02, 0.02, 0.14, 0xe6d6b4, F.CLOTH); b.pop(); } }
    for (let i = 0; i < 20; i++) { const x = -w + i * SHOP.W / 20, c = i % 2 ? CREAM : 0xf8c9a8; b.boxMM(x, 0, -d, x + SHOP.W / 20, H, -d + 0.14, c, F.WOOD); } for (const s of [-1, 1]) for (let i = 0; i < 12; i++) { const z = -d + i * SHOP.D / 12; b.boxMM(s > 0 ? w - 0.14 : -w, 0, z, s > 0 ? w : -w + 0.14, H, z + SHOP.D / 12, i % 2 ? CREAM : 0xf8c9a8, F.WOOD); }
    const post = (x0, x1, y0, y1, c = CREAM) => b.boxMM(x0, y0, d - 0.14, x1, y1, d, c, F.WOOD); post(-w, -w + 0.2, 0, H); post(-2.35, -2.15, 0, H); post(1.15, 1.4, 0, H); post(w - 0.2, w, 0, H); post(-w, w, 2.45, H); for (let i = 0; i < 10; i++) post(-2.15 + i * 0.33, -2.15 + (i + 1) * 0.33, 0, 1.0, i % 2 ? 0xfff8ea : TEAL); for (let i = 0; i < 7; i++) post(1.4 + i * 0.3, Math.min(w - 0.2, 1.4 + (i + 1) * 0.3), 0, 0.85, i % 2 ? 0xfff8ea : TEAL);
    FN.rbox(b, -2.3, 1.0, d - 0.42, 1.3, 1.08, d + 0.3, 0.03, OAK, F.WOOD); FN.rbox(b, 1.35, 0.85, d - 0.36, w - 0.1, 0.91, d + 0.12, 0.02, OAK, F.WOOD); FN.rbox(b, 1.35, 0.72, 0.95, w - 0.2, 0.78, d - 0.14, 0.02, OAK, F.WOOD); b.boxMM(-w, 0.03, -d, w, 0.04, d, 0xe9dcc0, F.WOOD);
    FN.rbox(b, -w - 0.18, H, -d - 0.18, w + 0.18, H + 0.16, d + 0.24, 0.04, 0xfff8ea, F.WOOD); b.boxMM(-w - 0.05, H - 0.06, d, w + 0.05, H, d + 0.06, 0xffe0a8, F.EMIT);
    // awning
    for (let i = 0; i < 22; i++) { const x0 = -w - 0.1 + i * (SHOP.W + 0.2) / 22, x1 = x0 + (SHOP.W + 0.2) / 22, c = i % 2 ? 0xfff8ea : CORAL, a = [x0, 2.92, d + 0.05], e = [x1, 2.92, d + 0.05], f = [x1, 2.38, d + 1.75], h = [x0, 2.38, d + 1.75]; b.quad(a, h, f, e, c, F.CLOTH); b.quad(e, f, h, a, c, F.CLOTH); b.boxMM(x0, 2.2, d + 1.73, x1, 2.39, d + 1.76, c, F.CLOTH); }
    // inside: bread, more bread, a board that says all there is to say
    for (const y of [1.25, 1.75]) { FN.rbox(b, -2.0, y, -d + 0.14, 1.9, y + 0.05, -d + 0.5, 0.01, OAK, F.WOOD); for (let i = 0; i < 9; i++) if ((i * 7 + Math.round(y * 4)) % 5) b.sphere(-1.8 + i * 0.44, y + 0.13, -d + 0.32, 0.18, 0.09, 0.11, 14, 8, [0xc98e4e, 0xb97a3c, 0xd9a868][i % 3], F.CLOTH); } FN.rbox(b, -2.0, 0, -d + 0.14, 1.9, 0.92, -d + 0.75, 0.03, 0xf4ead6, F.WOOD); FN.rbox(b, -2.05, 0.92, -d + 0.14, 1.95, 0.98, -d + 0.8, 0.02, 0xe9e2d2, F.STONE);
    K.onWall(b, -0.05, -d + 0.16, 0, () => { FN.rbox(b, -1.5, 2.0, 0, 1.5, 2.86, 0.05, 0.02, 0x22322c, F.WOOD); K.word(b, 'ONE SANDWICH', 0, 2.6, 0.056, 1.7, 0.16, 0xfff4d8, true, 2); K.word(b, 'TWO HALVES', 0, 2.36, 0.056, 1.4, 0.15, 0xffc9a0, true, 2); K.word(b, 'ONE IS YOURS', 0, 2.12, 0.056, 1.5, 0.13, 0xfff4d8, true, 2); });
    // on the counter: a bell, a tin for tips, paper
    b.cyl(0.9, 1.08, d - 0.05, 0.05, 0.012, 16, 0x2a2a2e, F.METAL); b.sphere(0.9, 1.092, d - 0.05, 0.045, 0.04, 0.045, 16, 8, GOLD, F.METAL, 0, 0.5); b.cyl(-1.9, 1.08, d - 0.05, 0.07, 0.16, 18, 0x9fd0e0, F.GLASS); b.cyl(-1.9, 1.085, d - 0.05, 0.06, 0.05, 16, GOLD, F.METAL); b.boxMM(0.3, 1.08, d - 0.25, 0.62, 1.1, d + 0.02, 0xfffaf0);
    // her desk: a laptop, and a flower in a glass
    b.boxMM(2.2, 0.78, 1.15, 2.6, 0.795, 1.42, 0x3a3c42, F.METAL); b.push(new THREE.Matrix4().makeTranslation(2.4, 0.795, 1.42).multiply(new THREE.Matrix4().makeRotationX(0.3))); b.boxMM(-0.2, 0, 0, 0.2, 0.25, 0.012, 0x3a3c42, F.METAL); b.boxMM(-0.18, 0.02, -0.002, 0.18, 0.23, 0, 0x9fe0ff, F.EMIT); b.pop(); b.cyl(3.05, 0.78, 1.3, 0.03, 0.12, 12, 0x9fd0e0, F.GLASS); b.cyl(3.05, 0.84, 1.3, 0.005, 0.2, 6, 0x4a8a4a); b.sphere(3.05, 1.06, 1.3, 0.045, 0.045, 0.045, 12, 8, CORAL, F.CLOTH);
    // lot one: the front door of the tower. It didn't fit, so it's next to the door
    K.onWall(b, -2.86, d - 0.02, 0, () => { FN.rbox(b, -0.5, 0.03, 0, 0.5, 2.36, 0.12, 0.03, GOLD, F.METAL); FN.rbox(b, -0.38, 0.2, 0.1, 0.38, 2.2, 0.14, 0.02, 0xb88a22, F.METAL); b.cyl(0, 1.2, 0.14, 0.03, 0.05, 16, 0xfff0c0, F.METAL, 'z'); K.word(b, 'E', 0, 1.6, 0.145, 0.3, 0.36, 0x7a5410, false, 2); });
    // three tables, each with room for two
    for (const [x, z] of [[-3.4, 5.1], [0.3, 5.5], [3.6, 5.0]]) { b.cyl(x, 0.03, z, 0.28, 0.03, 20, 0xfff8ea, F.METAL); b.cyl(x, 0.06, z, 0.035, 2.6, 12, 0xfff8ea, F.METAL); b.cyl(x, 0.72, z, 0.46, 0.04, 28, OAK, F.WOOD); for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2, e = (i + 1) / 12 * PI * 2, c = i % 2 ? 0xfff8ea : TEAL, p = (q) => [x + Math.cos(q) * 1.35, 2.3, z + Math.sin(q) * 1.35], t = [x, 2.78, z]; b.tri(t, p(e), p(a), c, F.CLOTH); b.tri(t, p(a), p(e), c, F.CLOTH); } for (const s of [-1, 1]) FN.stool(b, x + s * 0.78, 0.03, z + 0.1, 0.46, CORAL); }
    // two pots, and a string of lamps
    for (const s of [-1, 1]) K.planter(b, s * (w + 0.75), d + 0.4, 0.7, 0.5, 0xfff8ea, 1.3); for (let i = 0; i <= 14; i++) { const u = i / 14, x = -w - 1.45 + u * (SHOP.W + 2.9), y = 3.0 - Math.sin(u * PI) * 0.35; b.sphere(x, y - 0.06, 6.3, 0.05, 0.06, 0.05, 10, 8, 0xffd890, F.EMIT); if (i < 14) { const x1 = -w - 1.45 + (u + 1 / 14) * (SHOP.W + 2.9), y1 = 3.0 - Math.sin((u + 1 / 14) * PI) * 0.35; b.quad([x, y, 6.3], [x1, y1, 6.3], [x1, y1 + 0.015, 6.3], [x, y + 0.015, 6.3], 0x2a2a2a); b.quad([x1, y1, 6.3], [x, y, 6.3], [x, y + 0.015, 6.3], [x1, y1 + 0.015, 6.3], 0x2a2a2a); } } for (const s of [-1, 1]) b.cyl(s * (w + 1.45), 0, 6.3, 0.05, 3.05, 12, 0xf2ead8, F.WOOD);
    // the bench by the water, for one boy, or two
    { const z = SEATB[1]; for (let k = 0; k < 4; k++) b.boxMM(-0.95, 0.44, z - 0.22 + k * 0.12, 0.95, 0.48, z - 0.12 + k * 0.12, 0xb98a5a, F.WOOD); for (let k = 0; k < 3; k++) b.boxMM(-0.95, 0.6 + k * 0.14, z - 0.3 - k * 0.025, 0.95, 0.7 + k * 0.14, z - 0.27 - k * 0.025, 0xb98a5a, F.WOOD); for (const s of [-1, 1]) { b.boxMM(s * 0.8 - 0.04, 0, z - 0.3, s * 0.8 + 0.04, 0.98, z - 0.24, 0x3a4a48, F.METAL); b.boxMM(s * 0.8 - 0.04, 0, z + 0.16, s * 0.8 + 0.04, 0.44, z + 0.22, 0x3a4a48, F.METAL); b.boxMM(s * 0.8 - 0.04, 0.4, z - 0.28, s * 0.8 + 0.04, 0.44, z + 0.22, 0x3a4a48, F.METAL); } }
  }));
  // five letters that don't mind being small
  const L = ['E', 'Q', 'U', 'A', 'L'].map((ch, i) => { const m = letterMesh(ch, 1.05); m.position.set(-2.3 + i * 1.15, H + 0.18, d - 0.35); g.add(m); return m; }); void L;
  const cols = [], C = (x0, z0, x1, z1, h) => { const [ax, az] = s2(x0, z0), [bx, bz] = s2(x1, z1), c = G.city.collider(Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz), h, 'wall', -1); c.on = false; cols.push(c); }; C(-w, -d, w, -d + 0.2, H); C(-w, -d, -w + 0.2, d, H); C(w - 0.2, -d, w, d, H); C(-w, d - 0.4, w, d + 0.28, H); for (const [x, z] of [[-3.4, 5.1], [0.3, 5.5], [3.6, 5.0]]) C(x - 0.4, z - 0.4, x + 0.4, z + 0.4, 0.8); C(-0.95, SEATB[1] - 0.3, 0.95, SEATB[1] + 0.2, 0.5); const dog = dogMesh(); dog.g.visible = false; scene.add(dog.g);
  return { g, dog, show(on) { g.visible = on; dog.g.visible = on; for (const c of cols) c.on = on; } };
}

const JL = ["You came! It's free. Everything's free for you. Priya says I have to stop saying that.", 'I sold forty-one today! Halves! So, twenty and a half!', "I sleep upstairs. There isn't an upstairs. I sleep on the roof. It's got my name on it, mostly.", "Somebody asked for the manager. I said there isn't one. There's two of us and it's equal.", "The X washed up again this morning. I've told it we're closed on Mondays."], PL = ['I have a window. I have counted the ocean twice. It is all there.', 'We made nine dollars today. It is the first money of his I have ever been able to explain.', 'He has ordered eleven hundred napkins. Nobody has eleven hundred laps.', 'The books balance. I check them for fun now. I know what that says about me.'], GL = ['An order came in this morning. "Two. Cut in half." No name on it.', 'I left one out on the bench for him last night. This morning there was half.'];
export class EqShop {
  constructor(scene) { this.scene = scene; this.s = null; this.staff = null; this.force = false; this.cd = 0; }
  get open() { return (G.save.data.eqxStory || 0) >= 15; }
  ensure() { return this.s || (this.s = buildShop(this.scene)); }
  // (the last scene opens it a little before the story says so)
  show(on) { this.force = on; if (on) this.ensure().show(true); else if (this.s && !this.open) this.s.show(false); }
  who(look, voice, lx, lz, yaw) { const [x, z] = s2(lx, lz), c = new Character(look.model, x, z, yaw); Object.assign(c, { keep: true, noCash: true, invulnerable: true, friendly: true, noCrime: true, voice, paint: look.paint, paint2: look.paint2, skin: look.skin, brain: null }); G.npc.add(c); return c; }
  crew(on) { if (on === !!this.staff) return; if (!on) { for (const k of ['j', 'p']) if (!this.staff[k].removed) G.npc.remove(this.staff[k]); this.staff = null; return; } this.staff = { j: this.who(P2.JEFF, 'jeffery', ...JB, PIH), p: this.who(PRIYA, 'priya', ...PRW, PIH) }; this.t = 0; }
  update(dt) {
    const pc = G.player.char, d = dist(pc.x, pc.z, SHOP.x, SHOP.z), mt = G.meeting && G.meeting.run && !this.force; if (this.force && this.open && !G.cutscene.active) this.force = false; const near = !G.player.interior && !mt && (this.force || d < 900 && this.open); if (near && !this.s) this.ensure(); if (!this.s) return; if (this.s.g.visible !== near) this.s.show(near); if (!near || this.force) { this.crew(false); return; }
    this.crew(d < (this.staff ? 95 : 75) && !G.cutscene.active); const S = this.staff; if (!S) return; this.t += dt; this.cd -= dt; const dog = this.s.dog, [bx, bz] = s2(-1.6, 3.6); if (d < 60) { const close = dist(pc.x, pc.z, bx, bz) < 9; dog.st = 'sit'; dog.put(bx, 0.03, bz, PIH + 0.5); dog.tick(dt, close ? { at: [pc.x, pc.z] } : {}); }
    for (const [c, l] of [[S.j, JB], [S.p, PRW]]) { const [x, z] = s2(...l); Object.assign(c, { x, z, y: 0.03, vx: 0, vz: 0, grounded: true }); const a = dist(pc.x, pc.z, x, z) < 7 ? Math.atan2(pc.x - x, pc.z - z) : PIH; c.yaw += Math.atan2(Math.sin(a - c.yaw), Math.cos(a - c.yaw)) * Math.min(1, dt * 4); } if (!S.p.pose.activity) S.p.pose.activity = 'listen'; S.p.pose.style = 1; if ((S.jt = (S.jt || 0) - dt) < 0) { S.jt = rand(4, 8); S.j.pose.activity = S.j.pose.activity === 'grab' ? null : 'grab'; }
    if (pc.vehicle || G.cutscene.active || G.player.state !== 'alive') return; const [jx, jz] = s2(JB[0], 3.0), [px, pz] = s2(PRW[0], 2.9);
    if (dist(pc.x, pc.z, jx, jz) < 1.7) G.places.setPrompt('Get a sandwich', () => { if (this.cd > 0) return; this.cd = 2.5; pc.health = G.player.maxHealth(); bus.emit('sound', 'ring', jx, jz); G.ui.toast('Half a sandwich. You feel much better', 2200); G.scenes.chatter(J, pick(Math.random() < 0.3 ? GL : JL)); }, [jx, jz]);
    else if (dist(pc.x, pc.z, px, pz) < 1.6) G.places.setPrompt('Talk to Priya', () => { if (this.cd > 0) return; this.cd = 2.5; G.scenes.chatter(PRI, pick(PL)); }, [px, pz]);
    else if (dist(pc.x, pc.z, bx, bz) < 1.4) G.places.setPrompt('Pat Biscuit', () => { if (this.cd > 0) return; this.cd = 1.5; pc.yaw = Math.atan2(bx - pc.x, bz - pc.z); G.player.activity = { type: 'kneel', t: 0, dur: 1.4, progress: false, onDone: () => {} }; G.ui.toast('Biscuit approves', 1600); }, [bx, bz]);
  }
}
