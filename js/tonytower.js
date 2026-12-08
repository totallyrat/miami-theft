// Tony Towah: Tony's new tower downtown. Pink, a flamingo-pink crown, TONY TOWAH in neon on all four sides, and the
// next tallest building in the city (map.js puts it just under the tallest). After your first heist Tony calls: he's
// proud of you, he has work, and there's a suite for you in his tower. The Flamingo Suite is small and full of toys
// that move: a record player, an espresso machine, a fish tank you can feed, a recliner, a punching bag, a putting
// green, motorised blinds and a neon flamingo. The top floor is Tony's office: End of the Road (endroad.js) starts in
// the elevator on the way down to his hideout.
import * as THREE from './three.js';
import { G, bus, rand, clamp } from './game.js';
import { GeoBuilder, F } from './models.js';
import { MAT } from './render.js';
import { frameOf, wbox, wtop, walls, box2, xz } from './buildings.js';
import { poiToWorld } from './map.js';

const PINK = 0xff7ab0, HOT = 0xff2f8a, GOLD = 0xc9a75a, CREAM = 0xfff3e6, WOOD = 0x5a3a28, BLACK = 0x121214, TEAL = 0x2ec8c8;
const SW = 15, SD = 11, CH = 3.2;                       // the suite: 15 x 11 m in the tower's front-right corner
export const towah = () => (G.map.homes || []).find((h) => h.towah);
export const eotrSave = () => { const d = G.save.data; return d.eotr || (d.eotr = { called: false, briefed: false, runs: 0, t: 0 }); };
const mesh = (fn) => { const b = new GeoBuilder(); fn(b); const m = new THREE.Mesh(b.build(), MAT.city); return m; };
const ease = (k) => k * k * (3 - 2 * k);

export class TonyTower {
  constructor(scene) {
    this.scene = scene;
    this.t = 0; this.checkT = 6; this.toys = null; this.music = false; this.blinds = 0; this.blindsTo = 0; this.neon = true; this.neonT = 0;
    this.buildTower();
    bus.on('heistDone', () => { this.checkT = Math.min(this.checkT, 9); });
    bus.on('missionComplete', (def) => { if (def && /raid|van|takedown|milops/i.test(def.id || '')) this.checkT = Math.min(this.checkT, 9); });
  }
  heistsDone() { const d = G.save.data; return (d.stats && d.stats.heists || 0) + (d.bunkerRaids || 0) + (d.islandRaids || 0) + (d.vanJobs || 0) + (d.milStory || 0); }
  // a gold T on the minimap until you've been up to see him
  pin() {
    const s = eotrSave(), H = towah();
    if (!H || !s.called || s.briefed) return null;
    const [x, z] = poiToWorld(frameOf(H), 0, H.D / 2 + 3);
    return { x, z, letter: 'T', color: '#ff5fa2', name: 'Tony Towah', label: "Tony's office, top floor" };
  }

  // ---------------------------------------------------------------- the tower outside
  buildTower() {
    const H = towah();
    if (!H) return;
    const fr = frameOf(H), b = new GeoBuilder(), top = H.h, hw = H.W / 2, hd = H.D / 2;
    // white fins up the corners, pink neon bands every 30 m, a stepped crown, a pink spire with a beacon
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) wbox(b, fr, sx * hw - 0.7, sz * hd - 0.7, sx * hw + 0.7, sz * hd + 0.7, 5.4, top + 3, CREAM);
    for (let y = 30; y < top - 20; y += 30) wbox(b, fr, -hw - 0.25, -hd - 0.25, hw + 0.25, hd + 0.25, y, y + 0.5, HOT, F.EMIT);
    for (let k = 0; k < 4; k++) wbox(b, fr, -hw - 0.35, -hd - 0.35, hw + 0.35, hd + 0.35, top - 14 + k * 3.4, top - 13.3 + k * 3.4, PINK, F.EMIT);
    wbox(b, fr, -hw * 0.75, -hd * 0.75, hw * 0.75, hd * 0.75, top, top + 5, CREAM);
    wbox(b, fr, -hw * 0.75 - 0.1, -hd * 0.75 - 0.1, hw * 0.75 + 0.1, hd * 0.75 + 0.1, top + 4.4, top + 5, HOT, F.EMIT);
    wbox(b, fr, -hw * 0.45, -hd * 0.45, hw * 0.45, hd * 0.45, top + 5, top + 10, PINK);
    const c = xz(fr, 0, 0);
    b.cyl(c.x, top + 10, c.z, 1.0, 26, 8, CREAM, 255, 'y', 0.2);
    b.cyl(c.x, top + 36, c.z, 0.8, 1.6, 8, HOT, F.EMIT);
    // a pink-and-gold canopy over the front door, flamingo-pink planters
    wbox(b, fr, -7, hd + 0.1, 7, hd + 4.6, 4.9, 5.25, HOT, F.EMIT);
    wbox(b, fr, -7.1, hd + 4.45, 7.1, hd + 4.7, 4.6, 5.3, GOLD, F.METAL);
    for (const s of [-1, 1]) { wbox(b, fr, s * 6.7 - 0.16, hd + 4.2, s * 6.7 + 0.16, hd + 4.5, 0, 4.9, GOLD, F.METAL); wbox(b, fr, s * 9 - 0.8, hd + 1.2, s * 9 + 0.8, hd + 2.8, 0, 0.8, PINK); wbox(b, fr, s * 9 - 0.6, hd + 1.4, s * 9 + 0.6, hd + 2.6, 0.8, 2.2, 0x2f7a3a); }
    const m = new THREE.Mesh(b.build(), MAT.city);
    m.matrixAutoUpdate = false; m.updateMatrix();
    this.scene.add(m);
    // TONY TOWAH in pink neon on all four faces, near the top, and over the door
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 192;
    const x = cv.getContext('2d');
    x.shadowColor = '#ff3d9a'; x.shadowBlur = 30; x.fillStyle = '#ffd1e6'; x.font = 'italic 900 118px Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('TONY TOWAH', 512, 98);
    const tex = new THREE.CanvasTexture(cv), mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false });
    for (let k = 0; k < 4; k++) {
      const yaw = H.yaw + k * Math.PI / 2, depth = (k % 2 ? hw : hd) + 0.8, w = Math.min(H.W, H.D) * 0.9;
      const s = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.19), mat);
      s.position.set(c.x + Math.sin(yaw) * depth, top - 22, c.z + Math.cos(yaw) * depth); s.rotation.y = yaw;
      this.scene.add(s);
    }
    const d = xz(fr, 0, hd + 4.75), s2 = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.7), mat);
    s2.position.set(d.x, 6.3, d.z); s2.rotation.y = H.yaw; this.scene.add(s2);
  }

  // ---------------------------------------------------------------- the elevator (lobby, suite, Tony's office / hideout)
  openElevator(H, from) {
    const s = eotrSave(), own = G.homes.owned('towah-suite'), u = H.units[0];
    const opts = [];
    if (from !== 'lobby') opts.push({ k: 'lobby', label: '🛎️ Lobby', ok: true, down: true });
    if (u && from !== 'tsuite') opts.push({ k: 'tsuite', u, label: `🏠 ${u.name}`, sub: own ? 'your home' : 'buy it at the lobby desk', ok: own, down: from === 'office' });
    if (s.briefed) opts.push({ k: 'hideout', label: "🎬 Tony's hideout · basement", sub: 'End of the Road', ok: true, down: true, handoff: true });
    else opts.push({ k: 'office', label: "👔 Tony's office · top floor", sub: s.called ? 'he is expecting you' : 'by appointment only', ok: s.called, handoff: true });
    G.elevator.open({ title: 'Tony Towah', opts, onPick: (o) => this.go(H, o) });
  }
  go(H, o) {
    if (o.k === 'office' || o.k === 'hideout') { if (G.endRoad) G.endRoad.arrive(o.k === 'office'); return; }
    G.homes.travel(H, o);
    if (o.k === 'tsuite') { G.ui.toast(`🏠 ${o.u.name} · Tony Towah`, 2200); if (!eotrSave().suiteSeen) { eotrSave().suiteSeen = true; G.save.dirty(); G.ui.toast('🦩 Everything in here moves. Walk up to things and see.', 4200); } }
  }
  inSuite() { const at = G.homes && G.homes.at; return !!(at && at.H.towah && at.dest.k === 'tsuite'); }

  // ---------------------------------------------------------------- the Flamingo Suite
  buildSuite(H, Y) {
    const fr = frameOf(H), b = new GeoBuilder(), g = new GeoBuilder(), cols = [], spots = [], lights = [];
    const R = H.W / 2 - 0.65, Fz = H.D / 2 - 0.65, x1 = R, x0 = Math.max(-R, R - SW), z1 = Fz, z0 = Math.max(-Fz, Fz - SD);
    this.S = { x0, x1, z0, z1, Y };
    const col = (ax, az, bx, bz, h = 1.2) => cols.push(box2(fr, ax, az, bx, bz, Y - 0.6, Y + h));
    // terrazzo floor, a pink rug, a white ceiling with a gold cove light
    wtop(b, fr, x0, z0, x1, z1, Y + 0.01, 0xeee6dc);
    for (let i = 0; i < 40; i++) { const px = x0 + 0.4 + ((i * 3.7) % (SW - 0.8)), pz = z0 + 0.4 + ((i * 2.3) % (SD - 0.8)); wtop(b, fr, px, pz, px + 0.08, pz + 0.08, Y + 0.012, [PINK, GOLD, 0x9ad8d8][i % 3]); }
    wtop(b, fr, x0 + 2.6, z0 + 5.2, x0 + 7.4, z1 - 1.4, Y + 0.02, 0xffb3cf);
    wbox(b, fr, x0, z0, x1, z1, Y + CH, Y + CH + 0.15, 0xfafafa, 255, { bottom: true, top: false });
    wbox(b, fr, x0 + 1, z0 + 1, x1 - 1, z0 + 1.15, Y + CH - 0.05, Y + CH, 0xffe9c8, F.EMIT, { bottom: true });
    wbox(b, fr, x0 + 1, z1 - 1.15, x1 - 1, z1 - 1, Y + CH - 0.05, Y + CH, 0xffe9c8, F.EMIT, { bottom: true });
    for (const [lx, lz] of [[x0 + 4, z0 + 4], [x1 - 4, z0 + 4], [x0 + 4, z1 - 3], [x1 - 4, z1 - 3]]) { const p = xz(fr, lx, lz); lights.push(p.x, Y + CH - 0.5, p.z); }
    walls(b, g, fr, cols, x0, z0, x1, z1, Y, CH, { front: 'window', right: 'window', back: 'solid', left: 'solid' }, 0xfbeff2);
    // a pink wainscot on the solid walls
    wbox(b, fr, x0 + 0.18, z0 + 0.18, x1, z0 + 0.22, Y, Y + 1.0, 0xffc6da); wbox(b, fr, x0 + 0.18, z0 + 0.18, x0 + 0.22, z1, Y, Y + 1.0, 0xffc6da);
    // the elevator (back wall, left)
    const ex = x0 + 2.2;
    wbox(b, fr, ex - 0.9, z0 + 0.2, ex + 0.9, z0 + 0.26, Y, Y + 2.4, 0xd8c08a, F.METAL);
    wbox(b, fr, ex - 0.03, z0 + 0.26, ex + 0.03, z0 + 0.27, Y, Y + 2.4, 0x6a5a3a);
    wbox(b, fr, ex + 1.05, z0 + 0.22, ex + 1.25, z0 + 0.3, Y + 1.1, Y + 1.5, BLACK); wbox(b, fr, ex + 1.1, z0 + 0.3, ex + 1.2, z0 + 0.31, Y + 1.25, Y + 1.35, HOT, F.EMIT);
    spots.push({ k: 'elev', ...xz(fr, ex, z0 + 1.3), r: 1.3 });
    // the blinds switch by the door
    wbox(b, fr, ex + 1.6, z0 + 0.22, ex + 1.85, z0 + 0.28, Y + 1.2, Y + 1.5, CREAM);
    spots.push({ k: 'blinds', ...xz(fr, ex + 1.75, z0 + 1.0), r: 0.9 });
    // the kitchenette along the back wall: a pink counter, the espresso machine, the fridge
    const kx0 = x0 + 4.6, kx1 = x0 + 9.4;
    wbox(b, fr, kx0, z0 + 0.2, kx1, z0 + 0.85, Y, Y + 0.9, 0xf7a8c6); wbox(b, fr, kx0 - 0.02, z0 + 0.18, kx1 + 0.02, z0 + 0.88, Y + 0.9, Y + 0.95, 0xf4f1ea);
    wbox(b, fr, kx0, z0 + 0.2, kx1, z0 + 0.5, Y + 1.5, Y + 2.2, 0xf7a8c6);
    wbox(b, fr, kx1 + 0.1, z0 + 0.2, kx1 + 1.0, z0 + 0.9, Y, Y + 2.0, 0xe8e8ea); wbox(b, fr, kx1 + 0.85, z0 + 0.9, kx1 + 0.9, z0 + 0.94, Y + 0.6, Y + 1.6, 0x8a8a90, F.METAL);
    col(kx0, z0, kx1 + 1.0, z0 + 0.95, 2.0);
    spots.push({ k: 'espresso', ...xz(fr, kx0 + 1.2, z0 + 1.5), r: 1.0 });
    spots.push({ k: 'fridge', ...xz(fr, kx1 + 0.55, z0 + 1.6), r: 0.9 });
    // the bed (back right) on a gold frame, a pink headboard, the wardrobe on the left wall
    const bx = x1 - 2.2, bz = z0 + 1.6;
    wbox(b, fr, bx - 1.1, z0 + 0.25, bx + 1.1, z0 + 2.9, Y, Y + 0.32, GOLD, F.METAL);
    wbox(b, fr, bx - 1.05, z0 + 0.3, bx + 1.05, z0 + 2.85, Y + 0.32, Y + 0.55, 0xffffff);
    wbox(b, fr, bx - 1.05, z0 + 1.7, bx + 1.05, z0 + 2.86, Y + 0.55, Y + 0.6, 0xff9ac0);
    wbox(b, fr, bx - 1.2, z0 + 0.2, bx + 1.2, z0 + 0.35, Y, Y + 1.3, HOT);
    col(bx - 1.1, z0 + 0.2, bx + 1.1, z0 + 2.9, 0.6);
    spots.push({ k: 'bed', ...xz(fr, bx - 1.6, bz + 0.6), lie: xz(fr, bx, bz), yaw: H.yaw, r: 1.6 });
    wbox(b, fr, x0 + 0.2, z0 + 2.6, x0 + 0.85, z0 + 4.6, Y, Y + 2.3, WOOD); wbox(b, fr, x0 + 0.85, z0 + 3.58, x0 + 0.87, z0 + 3.62, Y + 0.2, Y + 2.1, GOLD, F.METAL);
    col(x0, z0 + 2.6, x0 + 0.9, z0 + 4.6, 2.3);
    spots.push({ k: 'wardrobe', ...xz(fr, x0 + 1.5, z0 + 3.6), r: 1.0 });
    // the living room: a curved pink sofa facing the TV on the left wall
    const tz = z0 + 7.2;
    wbox(b, fr, x0 + 0.2, tz - 1.4, x0 + 0.3, tz + 1.4, Y + 1.0, Y + 2.5, BLACK);
    wbox(b, fr, x0 + 0.2, tz - 1.6, x0 + 0.7, tz + 1.6, Y, Y + 0.5, WOOD); col(x0, tz - 1.6, x0 + 0.7, tz + 1.6, 0.5);
    const sx = x0 + 5.2;
    wbox(b, fr, sx - 0.5, tz - 1.6, sx + 0.4, tz + 1.6, Y, Y + 0.45, 0xff8fb8); wbox(b, fr, sx + 0.2, tz - 1.6, sx + 0.5, tz + 1.6, Y + 0.45, Y + 0.95, 0xff8fb8);
    for (const s of [-1, 1]) wbox(b, fr, sx - 0.5, tz + s * 1.6 - 0.25, sx + 0.5, tz + s * 1.6 + 0.25, Y, Y + 0.65, 0xff8fb8);
    col(sx - 0.5, tz - 1.85, sx + 0.5, tz + 1.85, 0.95);
    spots.push({ k: 'sofa', ...xz(fr, sx - 0.9, tz), seat: xz(fr, sx - 0.1, tz), yaw: H.yaw - Math.PI / 2, r: 1.1 });
    wbox(b, fr, x0 + 2.6, tz - 0.6, x0 + 3.6, tz + 0.6, Y, Y + 0.38, GOLD, F.METAL); wbox(b, fr, x0 + 2.55, tz - 0.65, x0 + 3.65, tz + 0.65, Y + 0.38, Y + 0.42, 0xf4f1ea);
    col(x0 + 2.6, tz - 0.6, x0 + 3.6, tz + 0.6, 0.42);
    // the record cabinet in the front-left corner, two speakers
    const rx = x0 + 1.0, rz = z1 - 1.2;
    wbox(b, fr, rx - 0.6, rz - 0.45, rx + 0.6, rz + 0.45, Y, Y + 0.8, WOOD); col(rx - 0.6, rz - 0.45, rx + 0.6, rz + 0.45, 0.8);
    for (const s of [-1, 1]) { wbox(b, fr, rx + s * 1.05 - 0.25, rz - 0.25, rx + s * 1.05 + 0.25, rz + 0.25, Y, Y + 1.1, BLACK); b.cyl(...(() => { const p = xz(fr, rx + s * 1.05, rz - 0.26); return [p.x, Y + 0.65, p.z]; })(), 0.16, 0.02, 12, 0x3a3a40, 255, 'z'); }
    spots.push({ k: 'records', ...xz(fr, rx + 0.2, rz - 1.0), r: 1.0 });
    // the recliner facing the front window
    const cx = x0 + 9.0, cz = z1 - 2.6;
    spots.push({ k: 'recliner', ...xz(fr, cx - 0.9, cz), seat: xz(fr, cx, cz), yaw: H.yaw, r: 1.0 });
    col(cx - 0.45, cz - 0.55, cx + 0.45, cz + 0.3, 0.9);
    // the fish tank on a cabinet: a room divider between the bed and the living room
    const fx = x1 - 3.4, fz = z0 + 4.6;
    wbox(b, fr, fx - 1.6, fz - 0.35, fx + 1.6, fz + 0.35, Y, Y + 0.75, WOOD);
    wbox(b, fr, fx - 1.62, fz - 0.37, fx + 1.62, fz + 0.37, Y + 1.85, Y + 1.95, BLACK);
    wtop(b, fr, fx - 1.55, fz - 0.3, fx + 1.55, fz + 0.3, Y + 0.8, 0xe8d8a8);
    g.quad(...[[fx - 1.6, fz + 0.35], [fx + 1.6, fz + 0.35], [fx + 1.6, fz + 0.35], [fx - 1.6, fz + 0.35]].map(([a, c2], i) => { const p = xz(fr, a, c2); return [p.x, Y + (i < 2 ? 0.75 : 1.85), p.z]; }), 0xffffff);
    col(fx - 1.6, fz - 0.4, fx + 1.6, fz + 0.4, 1.95);
    spots.push({ k: 'fish', ...xz(fr, fx, fz + 1.0), r: 1.0 });
    // the punching bag (front right corner) and the putting green along the front window
    spots.push({ k: 'bag', ...xz(fr, x1 - 1.6, z1 - 3.3), yaw: H.yaw, r: 0.9 });
    wtop(b, fr, x0 + 10.4, z1 - 1.4, x1 - 2.6, z1 - 0.5, Y + 0.03, 0x2fa04a);
    spots.push({ k: 'putt', ...xz(fr, x0 + 10.9, z1 - 0.95), yaw: H.yaw + Math.PI / 2, r: 0.9 });
    // the neon flamingo switch under the sign (back wall, over the counter)
    spots.push({ k: 'neon', ...xz(fr, kx0 + 3.4, z0 + 1.5), r: 0.9 });
    // a little bar cart by the window
    wbox(b, fr, x0 + 7.6, z1 - 0.9, x0 + 8.6, z1 - 0.4, Y, Y + 0.85, GOLD, F.METAL); for (let i = 0; i < 4; i++) wbox(b, fr, x0 + 7.7 + i * 0.22, z1 - 0.75, x0 + 7.8 + i * 0.22, z1 - 0.65, Y + 0.85, Y + 1.15, [0x3dff8b, 0xffd23f, HOT, TEAL][i], F.EMIT);
    col(x0 + 7.6, z1 - 0.9, x0 + 8.6, z1 - 0.4, 0.9);
    spots.push({ k: 'bar', ...xz(fr, x0 + 8.1, z1 - 1.5), r: 0.8 });
    const [cx0, cz0] = poiToWorld(fr, x0, z0), [cx1, cz1] = poiToWorld(fr, x1, z1);
    const spawn = poiToWorld(fr, ex, z0 + 1.5);
    this.buildToys(H, Y);
    return { geo: b.build(), glassGeo: g.build(), cols, spots, lights, y: Y, spawn, spawnYaw: H.yaw, floorRef: { y: Y, x0: Math.min(cx0, cx1), x1: Math.max(cx0, cx1), z0: Math.min(cz0, cz1), z1: Math.max(cz0, cz1) } };
  }

  // the moving parts, in the tower's frame (a group turned like the tower; children use suite-local coordinates)
  buildToys(H, Y) {
    const S = this.S, grp = new THREE.Group();
    grp.position.set(H.cx, Y, H.cz); grp.rotation.y = H.yaw; grp.visible = false;
    this.scene.add(grp);
    const add = (m, x, y, z) => { m.position.set(x, y, z); grp.add(m); return m; };
    const T = this.toys = { grp };
    // record player: a spinning platter with a label, a tonearm on a pivot
    const rx = S.x0 + 1.0, rz = S.z1 - 1.2;
    add(mesh((b) => { b.box(0, 0, 0, 0.62, 0.08, 0.46, 0x2a1a12); b.box(0.24, 0.08, -0.16, 0.06, 0.02, 0.06, 0xc0c0c0, F.METAL); }), rx, 0.8, rz);
    T.platter = add(mesh((b) => { b.cyl(0, 0, 0, 0.17, 0.02, 20, 0x0c0c0c); b.box(0.06, 0.021, 0, 0.12, 0.002, 0.03, 0x2a2a2a); b.cyl(0, 0.02, 0, 0.055, 0.004, 14, HOT, F.EMIT); }), rx - 0.06, 0.88, rz);
    T.arm = add(mesh((b) => { b.box(0, 0, -0.1, 0.018, 0.018, 0.22, 0xd0d0d0, F.METAL); b.box(0, -0.01, -0.21, 0.03, 0.02, 0.04, 0x202020); }), rx + 0.2, 0.9, rz + 0.12);
    T.notes = [];
    for (let i = 0; i < 6; i++) { const n = add(mesh((b) => { b.box(0, 0, 0, 0.05, 0.05, 0.02, [HOT, TEAL, 0xffd23f][i % 3], F.EMIT); b.box(0.022, 0.05, 0, 0.012, 0.12, 0.012, [HOT, TEAL, 0xffd23f][i % 3], F.EMIT); }), rx, 1.0, rz); n.visible = false; n.userData.t = i / 6; T.notes.push(n); }
    // espresso machine: a chrome body, a cup that slides under the spout, a puff of steam
    const kx0 = S.x0 + 4.6;
    add(mesh((b) => { b.box(0, 0, 0, 0.42, 0.42, 0.34, 0xd8d8dc, F.METAL); b.box(0, 0.42, 0.02, 0.44, 0.04, 0.36, 0x2a2a2e); b.box(0, 0.22, 0.18, 0.08, 0.06, 0.06, 0x202020); b.box(-0.12, 0.33, 0.175, 0.06, 0.04, 0.01, HOT, F.EMIT); }), kx0 + 1.2, 0.95, S.z0 + 0.5);
    T.cup = add(mesh((b) => { b.cyl(0, 0, 0, 0.045, 0.07, 10, 0xffffff); b.cyl(0, 0.065, 0, 0.04, 0.006, 10, 0x4a2a14); }), kx0 + 1.6, 0.95, S.z0 + 0.62);
    T.steam = [];
    for (let i = 0; i < 5; i++) { const s = add(new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 5), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false })), kx0 + 1.2, 1.2, S.z0 + 0.72); s.visible = false; T.steam.push(s); }
    // the neon flamingo over the counter: on / off versions
    const flamingo = (lit) => mesh((b) => {
      const c = lit ? HOT : 0x5a3040, f = lit ? F.EMIT : 255, seg = (x, y, w, h) => b.box(x, y, 0, w, h, 0.04, c, f);
      seg(0, 0, 0.04, 0.55); seg(0.08, 0, 0.04, 0.45); seg(0.04, 0.5, 0.5, 0.26); seg(0.32, 0.62, 0.12, 0.12); seg(0.37, 0.72, 0.04, 0.5); seg(0.3, 1.2, 0.18, 0.08); seg(0.22, 1.14, 0.08, 0.05);
      if (lit) b.box(0.6, 0.2, 0.01, 0.04, 1.1, 0.02, TEAL, F.EMIT);
    });
    T.neonOn = add(flamingo(true), kx0 + 3.0, 1.55, S.z0 + 0.25); T.neonOff = add(flamingo(false), kx0 + 3.0, 1.55, S.z0 + 0.25); T.neonOff.visible = false;
    // fish: little bright boxes that swim lengths of the tank; flakes that fall when you feed them
    const fx = S.x1 - 3.4, fz = S.z0 + 4.6;
    T.tank = { x: fx, z: fz }; T.fish = [];
    for (let i = 0; i < 7; i++) { const f = add(mesh((b) => { b.box(0, 0, 0, 0.16, 0.08, 0.04, [0xff8a1a, 0xffe14a, TEAL, HOT][i % 4], F.EMIT); b.box(-0.1, 0.0, 0, 0.05, 0.08, 0.02, [0xff8a1a, 0xffe14a, TEAL, HOT][i % 4], F.EMIT); }), fx, 1.2, fz); f.userData = { ph: i * 1.7, sp: rand(0.35, 0.6), y: 1.0 + (i % 4) * 0.2, z: rand(-0.2, 0.2), feed: 0 }; T.fish.push(f); }
    T.flakes = [];
    for (let i = 0; i < 8; i++) { const f = add(mesh((b) => b.box(0, 0, 0, 0.03, 0.01, 0.03, 0xffd27a)), fx, 1.8, fz); f.visible = false; T.flakes.push(f); }
    // recliner: a seat, a back that tips, a footrest that swings up
    const cx = S.x0 + 9.0, cz = S.z1 - 2.6;
    add(mesh((b) => { b.box(0, 0, 0, 0.85, 0.45, 0.75, 0x7a2a4a); b.box(-0.47, 0, 0, 0.12, 0.65, 0.75, 0x7a2a4a); b.box(0.47, 0, 0, 0.12, 0.65, 0.75, 0x7a2a4a); }), cx, 0, cz);
    T.back = add(mesh((b) => b.box(0, 0, -0.06, 0.82, 0.75, 0.14, 0x7a2a4a)), cx, 0.45, cz - 0.33);
    T.foot = add(mesh((b) => b.box(0, -0.06, 0.25, 0.7, 0.1, 0.5, 0x7a2a4a)), cx, 0.38, cz + 0.36);
    // punching bag on a chain
    T.bag = add(mesh((b) => { b.box(0, -1.4, 0, 0.02, 1.4, 0.02, 0x888888, F.METAL); b.cyl(0, -2.35, 0, 0.2, 0.95, 12, 0xb0101f); b.cyl(0, -1.46, 0, 0.21, 0.06, 12, 0x1a1a1a); }), S.x1 - 1.6, CH - 0.05, S.z1 - 2.6);
    // putting green: a cup, a flag, the ball
    T.cupPos = { x: S.x1 - 3.0, z: S.z1 - 0.95 };
    add(mesh((b) => { b.cyl(0, 0.031, 0, 0.06, 0.004, 12, 0x111111); b.box(0, 0.03, 0, 0.01, 0.6, 0.01, 0xffffff); b.box(0.06, 0.48, 0, 0.12, 0.1, 0.005, HOT, F.EMIT); }), T.cupPos.x, 0, T.cupPos.z);
    T.ball = add(new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff })), S.x0 + 11.2, 0.055, S.z1 - 0.95);
    // the TV picture: a little canvas that keeps drawing while you watch
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 144; T.tvCtx = cv.getContext('2d'); T.tvTex = new THREE.CanvasTexture(cv);
    T.tv = add(new THREE.Mesh(new THREE.PlaneGeometry(2.7, 1.42), new THREE.MeshBasicMaterial({ map: T.tvTex, toneMapped: false })), S.x0 + 0.31, 1.75, S.z0 + 7.2);
    T.tv.rotation.y = Math.PI / 2; T.tv.visible = false;
    // the blinds: one panel per window bay that rolls down from the top
    T.blinds = [];
    const bl = (x, z, w, rotY) => { const m = add(mesh((b) => { b.box(0, -2.0, 0, w, 2.0, 0.03, 0xf3ece2); for (let k = 0; k < 10; k++) b.box(0, -0.2 * k - 0.1, 0.017, w, 0.012, 0.004, 0xd8cfc2); }), x, 2.75, z); m.rotation.y = rotY; m.scale.y = 0.001; T.blinds.push(m); };
    for (let x = S.x0 + 1.3; x < S.x1 - 0.6; x += 2.6) bl(x, S.z1 - 0.12, 2.6, 0);
    for (let z = S.z0 + 1.3; z < S.z1 - 0.6; z += 2.6) bl(S.x1 - 0.12, z, 2.6, Math.PI / 2);
    T.bagSwing = 0; T.bagV = 0; T.foldT = 0; T.putt = null; T.feedT = 0; T.coffee = null; T.recordArm = 0;
  }

  // ---------------------------------------------------------------- the toys, when you walk up to them
  spot(H, s) {
    const P = G.player, pc = P.char, T = this.toys;
    if (!T) return;
    const sit = (seat, yaw, type, dur, label, onDone) => { P.spawnAt(seat.x, seat.z, yaw); pc.floorRef = G.homes.at.fl.floorRef; pc.y = G.homes.at.fl.y; P.activity = { type, t: 0, dur, label, onDone, from: [s.x, s.z] }; };
    switch (s.k) {
      case 'records': G.places.setPrompt(this.music ? '🎶 Lift the needle' : '🎶 Put a record on', () => {
        this.music = !this.music; G.audio.homeRadio = this.music; bus.emit('sound', 'click');
        if (this.music) { P.activity = { type: 'dj', t: 0, dur: 2.2, label: 'Dropping the needle' }; G.ui.toast('🎶 "Flamingo Nights", side A', 2200); }
      }); break;
      case 'espresso': G.places.setPrompt('☕ Make an espresso', () => {
        if (T.coffee) return;
        T.coffee = { t: 0 }; bus.emit('sound', 'click');
        P.activity = { type: 'type', t: 0, dur: 3.2, label: 'Pulling a shot', onDone: () => { P.activity = { type: 'drink', t: 0, dur: 2.4, label: 'Espresso', onDone: () => { pc.health = Math.min(P.maxHealth(), pc.health + 15); G.ui.toast('☕ Perfect crema. +15 HP', 2200); } }; } };
      }); break;
      case 'fish': G.places.setPrompt('🐠 Feed the fish', () => { T.feedT = 4; T.flakes.forEach((f, i) => { f.visible = true; f.position.set(T.tank.x + rand(-1, 1), 1.82, T.tank.z + rand(-0.2, 0.2)); f.userData.d = i * 0.1; }); P.activity = { type: 'count', t: 0, dur: 1.2, label: 'Feeding time' }; pc.pose.reach = 0.6; bus.emit('sound', 'click'); }); break;
      case 'recliner': G.places.setPrompt('🛋️ Kick back in the recliner', () => sit(s.seat, s.yaw, 'sit', 30, 'Kicking back', null)); break;
      case 'sofa': G.places.setPrompt('📺 Watch TV on the sofa', () => sit(s.seat, s.yaw, 'sit', 40, 'Watching the Flamingo Channel', null)); break;
      case 'bag': G.places.setPrompt('🥊 Hit the bag', () => { P.spawnAt(s.x, s.z, s.yaw + Math.PI / 4); pc.floorRef = G.homes.at.fl.floorRef; pc.y = G.homes.at.fl.y; P.activity = { type: 'punch', t: 0, dur: 6, progress: true, label: 'Working the bag', onDone: () => { const f = G.save.data.fitness; if (f) { f.str = Math.min(100, f.str + 1); G.save.dirty(); G.ui.toast(`💪 Strength ${f.str}`, 1800); } } }; }); break;
      case 'putt': G.places.setPrompt('⛳ Sink a putt', () => {
        if (T.putt) return;
        const make = Math.random() < 0.6;
        T.ball.position.set(this.S.x0 + 11.2, 0.055, this.S.z1 - 0.95);
        T.putt = { t: 0, make, wob: rand(-0.12, 0.12) };
        P.activity = { type: 'think', t: 0, dur: 0.9, label: 'Lining it up' }; bus.emit('sound', 'click');
      }); break;
      case 'blinds': G.places.setPrompt(this.blindsTo ? '🪟 Open the blinds' : '🪟 Close the blinds', () => { this.blindsTo = this.blindsTo ? 0 : 1; bus.emit('sound', 'door'); }); break;
      case 'neon': G.places.setPrompt(this.neon ? '🦩 Switch the neon off' : '🦩 Switch the neon on', () => { this.neon = !this.neon; this.neonT = this.neon ? 0.9 : 0; bus.emit('sound', 'click'); }); break;
    }
  }

  // ---------------------------------------------------------------- per frame
  update(dt) {
    this.t += dt;
    // (Tony's invitation is the end of his story now: Flamingo Down, in tonystory.js)
    const T = this.toys, here = this.inSuite();
    if (!T) return;
    T.grp.visible = here;
    if (!here) { if (this.music && G.audio.homeRadio) { G.audio.homeRadio = false; this.music = false; } return; }
    const P = G.player, pc = P.char, t = this.t;
    // record: the arm swings in, the platter spins, notes drift up
    T.recordArm += ((this.music ? 1 : 0) - T.recordArm) * Math.min(1, dt * 3);
    T.arm.rotation.y = T.recordArm * 0.45;
    if (this.music) T.platter.rotation.y -= dt * 3.5;
    for (const n of T.notes) { n.visible = this.music; if (!this.music) continue; n.userData.t = (n.userData.t + dt * 0.35) % 1; const k = n.userData.t; n.position.set(this.S.x0 + 1.0 + Math.sin(k * 9 + n.id) * 0.25, 1.0 + k * 1.3, this.S.z1 - 1.2 + Math.cos(k * 7 + n.id) * 0.2); n.scale.setScalar(Math.sin(k * Math.PI) + 0.01); }
    // espresso: the cup slides under the spout, a stream, steam, back out
    if (T.coffee) {
      const c = T.coffee; c.t += dt;
      const k = clamp(c.t / 0.6, 0, 1) - clamp((c.t - 3.2) / 0.6, 0, 1), kx0 = this.S.x0 + 4.6;
      T.cup.position.x = kx0 + 1.6 - ease(clamp(k, 0, 1)) * 0.4;
      T.steam.forEach((s, i) => { const on = c.t > 0.8 && c.t < 4.2; s.visible = on; if (!on) return; const p = ((c.t * 0.8 + i / 5) % 1); s.position.set(kx0 + 1.2 + Math.sin(p * 6 + i) * 0.05, 1.2 + p * 0.5, this.S.z0 + 0.72); s.scale.setScalar(0.5 + p); s.material.opacity = 0.45 * (1 - p); });
      if (c.t > 4.4) { T.coffee = null; T.steam.forEach((s) => (s.visible = false)); }
    }
    // neon: flickers on, steady glow
    if (this.neonT > 0) this.neonT -= dt;
    const lit = this.neon && (this.neonT <= 0 || Math.sin(this.neonT * 47) > 0.2);
    T.neonOn.visible = lit; T.neonOff.visible = !lit;
    // fish: swim lengths; when fed they race to the flakes at the top
    if (T.feedT > 0) T.feedT -= dt;
    for (const f of T.fish) {
      const u = f.userData, ph = t * u.sp + u.ph, x = Math.sin(ph) * 1.35, feeding = T.feedT > 0;
      const tx = feeding ? clamp(x * 0.4, -0.8, 0.8) : x, ty = feeding ? 1.65 + Math.sin(t * 5 + u.ph) * 0.05 : u.y + Math.sin(ph * 2.3) * 0.08;
      f.position.x += (T.tank.x + tx - f.position.x) * Math.min(1, dt * (feeding ? 3 : 8));
      f.position.y += (ty - f.position.y) * Math.min(1, dt * 2.5);
      f.position.z = T.tank.z + u.z;
      f.rotation.y = Math.cos(ph) > 0 ? 0 : Math.PI;
    }
    for (const f of T.flakes) { if (!f.visible) continue; f.userData.d -= dt; if (f.userData.d > 0) continue; f.position.y = Math.max(1.55, f.position.y - dt * 0.12); f.position.x += Math.sin(t * 3 + f.id) * dt * 0.05; if (T.feedT <= 0) f.visible = false; }
    // recliner: the back tips and the footrest swings up while you're in it
    const inChair = P.activity && P.activity.type === 'sit' && P.activity.label === 'Kicking back';
    T.foldT += ((inChair && P.activity.t > 0.6 ? 1 : 0) - T.foldT) * Math.min(1, dt * 3);
    T.back.rotation.x = -T.foldT * 0.5; T.foot.rotation.x = -T.foldT * 1.25;
    if (inChair) { pc.pose.rootPitch = -T.foldT * 0.25; }
    // TV: on while you're on the sofa
    const watching = P.activity && P.activity.type === 'sit' && P.activity.label === 'Watching the Flamingo Channel';
    T.tv.visible = watching || (P.activity && P.activity.label === 'Kicking back');
    if (T.tv.visible) this.drawTV(t);
    // punching bag: every punch knocks it back; it swings on its chain
    const punching = P.activity && P.activity.type === 'punch';
    if (punching && Math.floor(P.activity.t * 2.4) !== T.lastHit) { T.lastHit = Math.floor(P.activity.t * 2.4); T.bagV += 1.6; bus.emit('sound', 'punch'); }
    T.bagV += (-T.bagSwing * 9 - T.bagV * 1.2) * dt; T.bagSwing += T.bagV * dt;
    T.bag.rotation.x = T.bagSwing * 0.5; T.bag.rotation.z = T.bagSwing * 0.2;
    // putt: the ball rolls to the cup and drops (or lips out)
    if (T.putt) {
      const p = T.putt; p.t += dt;
      if (p.t > 0.9) {
        const k = clamp((p.t - 0.9) / 2.2, 0, 1), x0 = this.S.x0 + 11.2, x1 = T.cupPos.x + (p.make ? 0 : 0.35);
        T.ball.position.x = x0 + (x1 - x0) * (1 - (1 - k) * (1 - k));
        T.ball.position.z = this.S.z1 - 0.95 + Math.sin(k * Math.PI) * p.wob + (p.make ? 0 : k * 0.08);
        if (k >= 1 && !p.done) {
          p.done = true;
          if (p.make) { T.ball.position.y = 0.02; G.ui.toast('⛳ In the cup!', 1800); bus.emit('sound', 'ping'); P.activity = { type: 'celebrate', t: 0, dur: 1.6, label: 'Nice putt' }; }
          else { G.ui.toast('⛳ Lipped out', 1800); P.activity = { type: 'facepalm', t: 0, dur: 1.4, label: 'So close' }; }
        }
      }
      if (p.t > 4.8) { T.putt = null; T.ball.position.set(this.S.x0 + 11.2, 0.055, this.S.z1 - 0.95); }
    }
    // blinds roll down / up
    this.blinds += (this.blindsTo - this.blinds) * Math.min(1, dt * 1.4);
    for (const m of T.blinds) m.scale.y = Math.max(0.001, ease(clamp(this.blinds, 0, 1)));
  }
  drawTV(t) {
    const T = this.toys, c = T.tvCtx;
    if (Math.floor(t * 12) === T.tvF) return;
    T.tvF = Math.floor(t * 12);
    const ch = Math.floor(t / 8) % 3;
    if (ch === 0) { // the sunset channel: a pink sun sinking, palm silhouettes
      const g = c.createLinearGradient(0, 0, 0, 144); g.addColorStop(0, '#2a0a3a'); g.addColorStop(0.6, '#ff5fa2'); g.addColorStop(1, '#ffb347'); c.fillStyle = g; c.fillRect(0, 0, 256, 144);
      c.fillStyle = '#ffe14a'; c.beginPath(); c.arc(128, 70 + (t % 8) * 4, 30, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#1a0a1a'; c.fillRect(0, 112, 256, 32); for (const x of [30, 210]) { c.fillRect(x, 50, 5, 64); c.beginPath(); c.ellipse(x + 2, 50, 26, 8, Math.sin(t) * 0.2, 0, Math.PI * 2); c.fill(); }
    } else if (ch === 1) { // horse racing, Tony's favourite
      c.fillStyle = '#1f7a3a'; c.fillRect(0, 0, 256, 144); c.fillStyle = '#e8e0c8'; c.fillRect(0, 40, 256, 70);
      for (let i = 0; i < 4; i++) { const x = ((t * (40 + i * 7)) % 300) - 30; c.fillStyle = ['#ff2f8a', '#2ec8c8', '#ffd23f', '#ffffff'][i]; c.fillRect(x, 50 + i * 15, 22, 10); c.fillRect(x + 18, 46 + i * 15 + Math.sin(t * 14 + i) * 2, 8, 6); }
      c.fillStyle = '#fff'; c.font = 'bold 14px sans-serif'; c.fillText('HIALEAH PARK · RACE 6', 8, 20);
    } else { // the news: Tony cutting a ribbon
      c.fillStyle = '#0d1f3a'; c.fillRect(0, 0, 256, 144); c.fillStyle = '#ff5fa2'; c.fillRect(60, 30, 130, 80); c.fillStyle = '#fff'; c.font = 'bold 13px sans-serif'; c.fillText('TONY TOWAH OPENS', 70, 70);
      c.fillStyle = '#b0101f'; c.fillRect(0, 118, 256, 26); c.fillStyle = '#fff'; c.font = 'bold 12px sans-serif'; c.fillText('BREAKING · "IT\'S PINK" SAYS LOCAL MAN · ' + 'NEXT TALLEST IN MIAMI ·', 256 - ((t * 40) % 520), 136);
    }
    T.tvTex.needsUpdate = true;
  }

  // ---------------------------------------------------------------- Tony's call after your first heist
  checkCall(dt) {
    const s = eotrSave();
    if (s.called) return;
    if ((this.checkT -= dt) > 0) return;
    this.checkT = 5;
    const P = G.player;
    if (this.heistsDone() < 1 || P.state !== 'alive' || G.cutscene.active || G.facetime.active || G.missions.active || P.interior || (G.heists && (G.heists.job || G.heists.lobby.open)) || (G.bunker && G.bunker.run)) return;
    s.called = true; G.save.dirty();
    G.facetime.call('tony', [
      "Kid! I heard about the job. Clean, quiet, nobody crying on the news. I'm proud of you. I mean it.",
      "Listen. I got work for you. Real work, the kind I don't give to just anybody.",
      "And you can't keep living like a tourist. I built a tower downtown: Tony Towah. Next tallest building in the city. Pink. Obviously.",
      "There's a little suite in there with your name on it, if you want it. The desk downstairs knows you.",
      "Come up to my office. Top floor. Take the elevator, I'll be waiting. Don't make me wait.",
    ], () => G.ui.toast("🦩 Tony Towah is on your map (T). Lobby → elevator → Tony's office", 5000));
  }
}
