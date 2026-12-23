// The Flamingo: a supper club, not a gambling hall. The building itself is in venues.js; this fills it with people, runs
// the show on the stage, the video wall behind it, the neon name over the door and the Flamingo Bar.
import * as THREE from './three.js';
import { G, dist, pick } from './game.js';
import { Character, CITIZENS } from './characters.js';
import { poiToWorld } from './map.js';

const COL = [[1, 0.25, 0.65], [0.2, 0.9, 1], [0.7, 0.35, 1], [1, 0.75, 0.35]];

export class Casino {
  constructor(scene) {
    this.scene = scene; this.p = G.map.poi('casino'); this.npcs = []; this.t = 0; this.scrT = 0;
    const p = this.p;
    if (!p || !p.floorRect) return;
    // the name in neon script, standing on the marquee
    const c = document.createElement('canvas'); c.width = 1024; c.height = 256;
    const x = c.getContext('2d'); x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    x.font = 'italic 700 190px "Snell Roundhand","Brush Script MT","Segoe Script",cursive';
    for (const [w, col, blur] of [[16, 'rgba(255,47,160,.35)', 34], [9, '#ff3fa8', 18], [3, '#ffd9ee', 0]]) { x.lineWidth = w; x.strokeStyle = col; x.shadowColor = '#ff2fa0'; x.shadowBlur = blur; x.strokeText('The Flamingo', 512, 128, 960); }
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(21, 5.25), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    const [sx, sz] = poiToWorld(p, 0, p.D / 2 + 3.1); sign.position.set(sx, 9.6, sz); sign.rotation.y = p.yaw; scene.add(sign);
    // the video wall behind the stage
    this.scr = document.createElement('canvas'); this.scr.width = 512; this.scr.height = 224;
    this.scrTex = new THREE.CanvasTexture(this.scr);
    const sm = new THREE.Mesh(new THREE.PlaneGeometry(13, 5.7), new THREE.MeshBasicMaterial({ map: this.scrTex }));
    sm.position.set(p.screenAt[0], 4.0, p.screenAt[1]); sm.rotation.y = p.yaw; scene.add(sm);
    this.drawScreen();
  }

  inside() { const r = this.p && this.p.floorRect, pc = G.player.char; return !!r && pc.x > r.x0 && pc.x < r.x1 && pc.z > r.z0 && pc.z < r.z1 && pc.y < 7 && !G.player.interior; }

  update(dt) {
    const p = this.p; if (!p || !p.floorRect) return;
    const inside = this.inside(), pc = G.player.char;
    if (inside && !this.npcs.length) this.spawnFloor();
    else if (!inside && this.npcs.length && dist(p.cx, p.cz, pc.x, pc.z) > 80) { for (const c of this.npcs) G.npc.remove(c); this.npcs = []; }
    if (!inside) return;
    this.t += dt; this.scrT -= dt;
    if (this.scrT <= 0) { this.scrT = 0.07; this.drawScreen(); }
    if (G.glow) p.stage.at.forEach(([x, z], i) => { const k = COL[(i + Math.floor(this.t / 2)) % 4], b = 0.5 + 0.5 * Math.sin(this.t * 5 + i * 2); G.glow.add(x, 7, z, 1.6 + b, k[0] * b, k[1] * b, k[2] * b); });
    if (G.player.state !== 'alive' || pc.vehicle || G.ui.dialogOpen) return;
    const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), dx = pc.x - p.barAt[0], dz = pc.z - p.barAt[1]; // anywhere along the bar
    if (Math.abs(dx * fz - dz * fx) < 1.5 && Math.abs(dx * fx + dz * fz) < 6.4) G.places.setPrompt('Order a drink', () => G.homes.openBar());
  }

  // a sunset over water that moves with the music, the club's name on top
  drawScreen() {
    const x = this.scr.getContext('2d'), W = 512, H = 224, t = this.t, g = x.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#1a0838'); g.addColorStop(0.45, '#8a1a78'); g.addColorStop(0.62, '#ff5a8a'); g.addColorStop(0.63, '#2a0a3a'); g.addColorStop(1, '#0a0418');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    const sg = x.createLinearGradient(0, 50, 0, 140); sg.addColorStop(0, '#ffe08a'); sg.addColorStop(1, '#ff3f9a'); x.fillStyle = sg; x.beginPath(); x.arc(256, 140, 74, Math.PI, 0); x.fill();
    x.fillStyle = 'rgba(42,10,58,.55)'; for (let i = 0; i < 5; i++) x.fillRect(180, 92 + i * 10 + (t * 6) % 10, 152, 1.5 + i * 0.7);
    x.strokeStyle = 'rgba(255,122,200,.5)'; x.lineWidth = 1; for (let i = 0; i < 9; i++) { const y = 141 + Math.pow((i + (t * 0.8) % 1) / 9, 2) * 83; x.beginPath(); x.moveTo(0, y); x.lineTo(W, y); x.stroke(); } for (let i = -9; i <= 9; i++) { x.beginPath(); x.moveTo(256 + i * 16, 141); x.lineTo(256 + i * 74, H); x.stroke(); }
    for (let i = 0; i < 32; i++) { const h = (0.35 + 0.65 * Math.abs(Math.sin(t * (2.1 + (i % 5) * 0.6) + i))) * 44; x.fillStyle = i % 2 ? '#29f0ff' : '#ff7ac8'; x.fillRect(i * 16 + 3, H - h, 10, h); }
    x.textAlign = 'center'; x.font = 'italic 700 46px "Snell Roundhand","Brush Script MT",cursive'; x.fillStyle = '#fff0f8'; x.fillText('The Flamingo', 256, 44); x.font = '600 13px sans-serif'; x.fillStyle = '#ffd27a'; x.fillText('L I V E   T O N I G H T', 256, 68);
    this.scrTex.needsUpdate = true;
  }

  spawnFloor() {
    const p = this.p, add = (model, at, yaw, act, opt = {}) => {
      const c = new Character(model, at[0], at[1], yaw), style = Math.floor(Math.random() * 4);
      c.y = opt.y !== undefined ? opt.y : 0.17; c.keep = c.noCash = c.invulnerable = c.friendly = true;
      c.brain = { update: () => { c.vx = c.vz = 0; c.yaw = yaw; if (opt.y !== undefined) c.y = opt.y; c.pose.activity = act; c.pose.style = style; } };
      G.npc.add(c); this.npcs.push(c);
    };
    const right = p.yaw + Math.PI / 2;
    for (const s of p.barman) add(pick(['cit04', 'cit01', 'cit08']), s, right + Math.PI, 'listen');
    for (const s of p.stage.at) add(pick(['cit07', 'cit13', 'cit02', 'female']), s, p.yaw, 'dance', { y: p.stage.y });
    for (const s of p.seats) if (Math.random() < 0.6) add(pick(CITIZENS), s.at, s.yaw, 'sit');
    p.barStools.forEach((s, i) => { if (i !== 1 && Math.random() < 0.75) add(pick(CITIZENS), s, right, 'listen'); });
    for (const [x, z] of p.tables) if (Math.random() < 0.7) { const a = Math.random() * 6.28; for (const o of [0, Math.PI]) add(pick(CITIZENS), [x + Math.sin(a + o) * 0.95, z + Math.cos(a + o) * 0.95], a + o + Math.PI, pick(['talk', 'listen', 'think'])); }
  }
}
