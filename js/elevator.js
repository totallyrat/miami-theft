// The in-world elevator. Every floor picker (apartment towers, hotels, gyms, rooftop bars, offices, garages) is a cabin
// now: you step in, the camera sits right behind your back looking at the control panel, and the panel is a touchscreen.
// Tap (or click) the floor you want: the doors shut, the cabin rides with the counter running, a ding, the doors open
// and you walk out on your floor. "Stay here" on the screen takes you back out where you got in.
import * as THREE from './three.js';
import { G, bus, clamp } from './game.js';
import { GeoBuilder } from './models.js';

const CX = 26000, CZ = 26000;                   // where the cabin lives (well away from everything)
const W = 2.6, D = 2.4, H = 2.9;
const PANEL = { x: 0.8, y: 1.42, w: 0.66, h: 0.9 };
const CW = 512, CH = 700;                       // the screen's canvas

export class Elevator {
  constructor(scene) {
    this.scene = scene;
    this.active = null;
    const g = new THREE.Group();
    g.position.set(CX, 0, CZ);
    g.visible = false;
    scene.add(g);
    this.group = g;
    // the cabin: brushed steel walls, a dark floor, a lit ceiling (unlit material with the shading baked in, so it looks
    // the same on every quality setting and no light from outside gets in)
    const b = new GeoBuilder(), hw = W / 2, hd = D / 2, t = 0.08;
    b.boxMM(-hw - t, -0.1, -hd - t, hw + t, 0, hd + t, 0x2a2b30);                                   // floor
    b.boxMM(-hw + 0.25, 0.001, -hd + 0.25, hw - 0.25, 0.006, hd - 0.25, 0x3a3c44);                  // floor mat
    b.boxMM(-hw - t, H, -hd - t, hw + t, H + 0.1, hd + t, 0xd9dde4, 255, { top: false, bottom: true }); // ceiling
    b.boxMM(-0.8, H - 0.02, -0.7, 0.8, H, 0.7, 0xfff6e0, 255, { top: false, bottom: true });     // the light panel
    b.boxMM(-hw - t, 0, -hd, -hw, H, hd, 0x9aa0aa);                                                   // left wall
    b.boxMM(hw, 0, -hd, hw + t, H, hd, 0x8c929c);                                                     // right wall
    b.boxMM(-hw, 0, -hd - t, hw, H, -hd, 0x7d838d);                                                   // back wall
    b.boxMM(-hw + 0.3, 0.9, -hd, hw - 0.3, 2.3, -hd + 0.01, 0x5d6878);                                // back mirror
    for (const x of [-hw, hw - 0.05]) b.boxMM(x, 0.95, -hd + 0.3, x + 0.05, 1.0, hd - 0.3, 0xc8ccd2);  // handrails
    b.boxMM(-hw + 0.3, 0.95, -hd, hw - 0.3, 1.0, -hd + 0.05, 0xc8ccd2);
    // front wall: door opening on the left (x -1.0 .. 0.2), the panel on the right
    b.boxMM(-hw, 0, hd, -1.0, H, hd + t, 0x8a909a);
    b.boxMM(0.2, 0, hd, hw, H, hd + t, 0x8a909a);
    b.boxMM(-1.0, 2.25, hd, 0.2, H, hd + t, 0x8a909a);
    b.boxMM(PANEL.x - PANEL.w / 2 - 0.05, PANEL.y - PANEL.h / 2 - 0.05, hd - 0.03, PANEL.x + PANEL.w / 2 + 0.05, PANEL.y + PANEL.h / 2 + 0.05, hd, 0x1a1b1f);
    // what's outside the doors: a lit landing
    b.boxMM(-1.6, 0, hd + t, 0.8, 0.01, hd + 2.2, 0xcab79a);
    b.boxMM(-1.6, 0, hd + 2.2, 0.8, 2.8, hd + 2.3, 0xf4ead8);
    b.boxMM(-1.7, 0, hd + t, -1.6, 2.8, hd + 2.2, 0xe8dcc6); b.boxMM(0.8, 0, hd + t, 0.9, 2.8, hd + 2.2, 0xe8dcc6);
    b.boxMM(-1.6, 2.8, hd + t, 0.8, 2.9, hd + 2.2, 0xfff3dc, 255, { top: false, bottom: true });
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true });
    const geo = b.build();
    geo.setAttribute('color', geo.getAttribute('col'));
    g.add(new THREE.Mesh(geo, mat));
    // the doors (two leaves that slide apart)
    const db = new GeoBuilder();
    db.boxMM(0, 0, 0, 0.6, 2.25, 0.04, 0xb4bac4);
    db.boxMM(0.02, 1.0, -0.002, 0.58, 1.02, 0, 0x6c727c);
    const dg = db.build(); dg.setAttribute('color', dg.getAttribute('col'));
    this.doorL = new THREE.Mesh(dg, mat); this.doorR = new THREE.Mesh(dg, mat);
    for (const d of [this.doorL, this.doorR]) { d.position.set(0, 0, hd + 0.015); g.add(d); } // in the wall: they slide away behind it
    // the screen
    this.canvas = document.createElement('canvas'); this.canvas.width = CW; this.canvas.height = CH;
    this.ctx = this.canvas.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.canvas);
    if ('colorSpace' in this.tex) this.tex.colorSpace = THREE.SRGBColorSpace;
    this.screen = new THREE.Mesh(new THREE.PlaneGeometry(PANEL.w, PANEL.h), new THREE.MeshBasicMaterial({ map: this.tex, toneMapped: false }));
    this.screen.position.set(PANEL.x, PANEL.y, hd - 0.035); this.screen.rotation.y = Math.PI;
    g.add(this.screen);
    this.ray = new THREE.Raycaster(); this.ndc = new THREE.Vector2();
    // taps on the screen: a see-through layer over the game while you're in the cabin (nothing pops up)
    const tap = this.tap = document.createElement('div');
    tap.id = 'elevtap';
    tap.style.cssText = 'position:fixed;inset:0;z-index:40;display:none;cursor:pointer;touch-action:none';
    document.body.appendChild(tap);
    tap.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.click(e.clientX, e.clientY); });
    addEventListener('keydown', (e) => {
      const A = this.active;
      if (!A || A.phase !== 'pick') return;
      if (/^[1-9]$/.test(e.key)) { const i = +e.key - 1; if (i < A.opts.length) this.pick(i); }
      if (e.key === '0' || e.key === 'Backspace') this.pick(-1);
    });
    this.v3 = new THREE.Vector3();
  }

  // opts: [{ label, sub, ok, handoff }]; onPick(o) runs once you're out of the cabin (handoff: as soon as the doors shut). ride: false = no ride (the garages' own
  // elevator does the moving after you choose)
  open({ title, opts, onPick, ride = true }) {
    if (this.active || !opts || !opts.length) return;
    const P = G.player, pc = P.char;
    if (G.ui.dialogOpen && G.ui.closeDialog) G.ui.closeDialog();
    if (G.input && G.input.unlock) G.input.unlock();
    G.ui.fade();
    bus.emit('sound', 'door');
    this.active = { title: String(title || 'Elevator'), opts, onPick, ride, phase: 'pick', t: 0, sel: -1, flash: -1, back: { x: pc.x, y: pc.y, z: pc.z, yaw: pc.yaw, floorRef: pc.floorRef, camYaw: P.camYaw } };
    this.group.visible = true;
    pc.floorRef = null; pc.x = CX - 0.2; pc.z = CZ - 0.3; pc.y = 0; pc.yaw = 0; pc.vx = pc.vz = 0;
    pc.weapon = null; P.aiming = false;
    P.cinematic = true;
    this.doors(1);
    this.draw();
    this.tap.style.display = 'block';
  }
  doors(open) { const s = 0.6 * open; this.doorL.position.x = -1.0 - s; this.doorR.position.x = -0.4 + s; }

  click(cx, cy) {
    const A = this.active;
    if (!A || A.phase !== 'pick') return;
    this.ndc.set(cx / innerWidth * 2 - 1, -(cy / innerHeight) * 2 + 1);
    this.ray.setFromCamera(this.ndc, G.camera);
    const hit = this.ray.intersectObject(this.screen)[0];
    if (!hit || !hit.uv) return;
    const px = hit.uv.x * CW, py = (1 - hit.uv.y) * CH;
    const b = (A.btns || []).find((r) => px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h);
    if (b) this.pick(b.i);
  }
  pick(i) {
    const A = this.active;
    if (!A || A.phase !== 'pick') return;
    if (i < 0) { A.phase = 'leave'; A.t = 0; A.sel = -1; bus.emit('sound', 'ui'); this.draw(); return; }
    const o = A.opts[i];
    if (!o) return;
    if (o.ok === false) { A.flash = i; A.flashT = 1.2; bus.emit('sound', 'click'); this.draw(); return; }
    A.sel = i; A.phase = A.ride ? 'close' : 'leave'; A.t = 0;
    bus.emit('sound', 'ui');
    this.draw();
  }

  // ---------------------------------------------------------------- every frame
  update(dt) {
    const A = this.active;
    if (!A) return;
    const P = G.player, pc = P.char;
    if (P.state !== 'alive') { this.finish(false); return; }
    A.t += dt;
    if (A.flash >= 0 && (A.flashT -= dt) <= 0) { A.flash = -1; this.draw(); }
    let shake = 0;
    switch (A.phase) {
      case 'close': this.doors(1 - clamp(A.t / 0.8, 0, 1)); if (A.t > 0.85) { if (A.opts[A.sel] && A.opts[A.sel].handoff) { this.finish(true, true); return; } A.phase = 'ride'; A.t = 0; bus.emit('sound', 'elevator'); } break;
      case 'ride': shake = Math.sin(A.t * 37) * 0.004 * Math.min(1, A.t * 2) * Math.min(1, (2.4 - A.t) * 2); if (Math.floor(A.t * 6) !== A.tick) { A.tick = Math.floor(A.t * 6); this.draw(); } if (A.t > 2.4) { A.phase = 'open'; A.t = 0; bus.emit('sound', 'ping'); this.draw(); } break;
      case 'open': this.doors(clamp(A.t / 0.8, 0, 1)); if (A.t > 1.1) this.finish(true); break;
      case 'leave': if (A.t > 0.35) this.finish(A.sel >= 0); break;
    }
    if (!this.active) return;
    // you stand still facing the panel; the camera is just behind your back, looking at it
    pc.x = CX - 0.2; pc.z = CZ - 0.3; pc.y = 0; pc.yaw = 0; pc.vx = pc.vz = 0; pc.hidden = false;
    pc.pose.state = 'stand'; pc.pose.walk = 0; pc.pose.run = 0;
    pc.animate(dt);
    const cam = G.camera;
    if (Math.abs(cam.fov - 50) > 0.5) { cam.fov = 50; cam.updateProjectionMatrix(); } // (the cutscene lens: End of the Road hands over from here without a cut)
    cam.position.set(CX + 0.12, 1.74 + shake, CZ - 1.15);
    cam.lookAt(this.v3.set(CX + PANEL.x - 0.12, PANEL.y - 0.1 + shake, CZ + D / 2));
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
    P.cinematic = false;
    if (go && A.sel >= 0 && A.onPick) A.onPick(A.opts[A.sel]);
  }

  // ---------------------------------------------------------------- the screen
  draw() {
    const A = this.active, c = this.ctx;
    if (!A) return;
    c.fillStyle = '#05070c'; c.fillRect(0, 0, CW, CH);
    c.fillStyle = '#0d1422'; c.fillRect(0, 0, CW, 96);
    c.fillStyle = '#7fd4ff'; c.font = '700 22px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('🛗  ' + A.title.toUpperCase().slice(0, 30), CW / 2, 34);
    c.fillStyle = '#9aa7b8'; c.font = '500 18px system-ui, sans-serif';
    c.fillText(A.phase === 'pick' ? 'Tap a floor' : A.phase === 'leave' && A.sel < 0 ? 'Doors opening' : 'Going to', CW / 2, 70);
    if (A.phase !== 'pick' && A.sel >= 0) {
      // riding: big arrow, the floor, a progress bar
      const o = A.opts[A.sel], k = A.phase === 'ride' ? clamp(A.t / 2.4, 0, 1) : A.phase === 'open' || A.phase === 'leave' ? 1 : 0;
      c.fillStyle = '#ffd23f'; c.font = '900 150px system-ui, sans-serif';
      c.fillText(A.phase === 'open' ? '●' : (o.down ? '▼' : '▲'), CW / 2, 260 + (A.phase === 'ride' ? Math.sin(A.t * 8) * 8 : 0));
      c.fillStyle = '#fff'; c.font = '800 34px system-ui, sans-serif';
      this.text(stripEmoji(o.label), CW / 2, 430, CW - 40);
      c.fillStyle = '#1b2433'; c.fillRect(60, 500, CW - 120, 18);
      c.fillStyle = '#3dff8b'; c.fillRect(60, 500, (CW - 120) * k, 18);
      if (A.phase === 'open') { c.fillStyle = '#3dff8b'; c.font = '800 28px system-ui, sans-serif'; c.fillText('Arrived', CW / 2, 580); }
      A.btns = [];
      this.tex.needsUpdate = true;
      return;
    }
    const n = A.opts.length + 1, cols = n > 8 ? 2 : 1, rows = Math.ceil(n / cols);
    const top = 112, gap = 10, bh = Math.min(84, (CH - top - 16 - gap * (rows - 1)) / rows), bw = (CW - 32 - gap * (cols - 1)) / cols;
    A.btns = [];
    for (let i = 0; i < n; i++) {
      const col = Math.floor(i / rows), row = i % rows, x = 16 + col * (bw + gap), y = top + row * (bh + gap);
      const stay = i === n - 1, o = stay ? { label: 'Stay here', sub: '' } : A.opts[i];
      const off = !stay && o.ok === false, fl = i === A.flash;
      c.fillStyle = stay ? '#1a1d24' : fl ? '#5a1a1a' : off ? '#151820' : '#14304a';
      roundRect(c, x, y, bw, bh, 14); c.fill();
      c.strokeStyle = stay ? '#444b58' : off ? '#2a2f3a' : '#2f8fd8'; c.lineWidth = 2; c.stroke();
      c.textAlign = 'left';
      c.fillStyle = off ? '#5d6675' : '#ffffff'; c.font = `700 ${cols > 1 ? 20 : 25}px system-ui, sans-serif`;
      const num = stay ? '✕' : String(i + 1);
      c.fillText(num, x + 16, y + bh / 2);
      this.text(stripEmoji(o.label), x + 50, y + (o.sub || fl ? bh * 0.38 : bh / 2), bw - 62, 'left');
      if (o.sub || fl) { c.fillStyle = fl ? '#ff8a8a' : '#8fa0b5'; c.font = `500 ${cols > 1 ? 14 : 16}px system-ui, sans-serif`; this.text(fl ? 'Locked · ' + (o.sub || 'not for you') : o.sub, x + 50, y + bh * 0.72, bw - 62, 'left'); }
      c.textAlign = 'center';
      A.btns.push({ i: stay ? -1 : i, x, y, w: bw, h: bh });
    }
    this.tex.needsUpdate = true;
  }
  text(s, x, y, maxW, align = 'center') {
    const c = this.ctx;
    c.textAlign = align;
    let str = String(s || '');
    while (str.length > 3 && c.measureText(str).width > maxW) str = str.slice(0, -2);
    if (str !== String(s || '')) str = str.slice(0, -1) + '…';
    c.fillText(str, x, y);
  }
}
function roundRect(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
// the floor labels start with an emoji (they're shared with the old menus): the screen shows just the words
function stripEmoji(s) { return String(s || '').replace(/^[^\w(]+/u, '').trim(); }
