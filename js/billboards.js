// Billboards: big boards on the low roofs over the streets and monopoles along the two highways, all running
// fake ads. Every face in the city is ONE draw call (an ad atlas painted on a canvas once; each board flips
// through it like a tri-vision sign), the frames another one.
// LUMEN (The AI Takedown, aitakedown.js) can hijack them: a second, live canvas with its eye and whatever it
// wants Miami to read. Before you've dealt with it, a board glitches now and then.
import * as THREE from './three.js';
import { G, Rng, rand } from './game.js';
import { GeoBuilder, F } from './models.js';
import { MAT, U } from './render.js';
import { HIGHWAYS, VOSS } from './map.js';

const COLS = 2, ROWS = 5, N_ADS = COLS * ROWS;   // ad atlas: 1024 x 1024, 2 x 5 ads of 512 x 204
const AW = 512, AH = 1024 / ROWS;
const AI_W = 512, AI_H = 200;                     // the hijack screen
const FONT = '"Arial Black", "Helvetica Neue", Helvetica, Arial, sans-serif';
const ROOF_ARCH = new Set(['midrise', 'shops', 'loft']); // flat roofs with a parapet (see archi.js)
const FLIP = 9;                                    // seconds per ad

// ------------------------------------------------------------------ the ads (in-world brands only)
function fit(ctx, str, maxW, px, weight = 900, font = FONT) {
  let s = px;
  ctx.font = `${weight} ${s}px ${font}`;
  while (ctx.measureText(str).width > maxW && s > 10) { s -= 2; ctx.font = `${weight} ${s}px ${font}`; }
  return s;
}
function grad(ctx, x, y, w, h, a, b, vertical = true) {
  const g = vertical ? ctx.createLinearGradient(x, y, x, y + h) : ctx.createLinearGradient(x, y, x + w, y);
  g.addColorStop(0, a); g.addColorStop(1, b);
  ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
}
function txt(ctx, str, x, y, maxW, px, col, align = 'left', weight = 900, font = FONT) {
  fit(ctx, str, maxW, px, weight, font);
  ctx.fillStyle = col; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}
const AD_PAINTERS = [
  // 0 Sunny Mart
  (c, w, h) => {
    grad(c, 0, 0, w, h, '#ffcf3a', '#ff7a1a');
    c.fillStyle = '#fff3b0';
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; c.beginPath(); c.moveTo(95, h / 2); c.lineTo(95 + Math.cos(a) * 92, h / 2 + Math.sin(a) * 92); c.lineTo(95 + Math.cos(a + 0.18) * 92, h / 2 + Math.sin(a + 0.18) * 92); c.fill(); }
    c.fillStyle = '#ffffff'; c.beginPath(); c.arc(95, h / 2, 46, 0, 7); c.fill();
    txt(c, 'SUNNY MART', 190, 72, 300, 58, '#7a1f00');
    txt(c, 'Open 24/7. Like your problems.', 192, 132, 300, 26, '#ffffff', 'left', 700);
  },
  // 1 Slice Slice Baby
  (c, w, h) => {
    c.fillStyle = '#c4161c'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#ffffff'; for (let x = 0; x < w; x += 40) for (let y = 0; y < h; y += 40) if (((x + y) / 40) % 2 === 0) c.fillRect(x, y, 20, 20);
    c.fillStyle = 'rgba(196,22,28,0.85)'; c.fillRect(24, 26, w - 48, h - 52);
    c.fillStyle = '#ffc02e'; c.beginPath(); c.moveTo(w - 150, 40); c.lineTo(w - 40, 40); c.lineTo(w - 95, h - 34); c.fill();
    c.fillStyle = '#c4161c'; for (const [x, y] of [[w - 110, 62], [w - 78, 70], [w - 96, 100]]) { c.beginPath(); c.arc(x, y, 9, 0, 7); c.fill(); }
    txt(c, 'SLICE SLICE BABY', 40, 78, 310, 50, '#ffffff');
    txt(c, 'Pizza so hot it\'s illegal in 3 states', 42, 134, 310, 22, '#ffe08a', 'left', 700);
  },
  // 2 QuickBuck
  (c, w, h) => {
    grad(c, 0, 0, w, h, '#0b7a3e', '#03311a');
    c.strokeStyle = '#3dff8b'; c.lineWidth = 10; c.beginPath(); c.arc(100, h / 2, 62, 0, 7); c.stroke();
    txt(c, '$', 100, h / 2 + 4, 90, 92, '#3dff8b', 'center');
    txt(c, 'QuickBuck', 200, 74, 290, 62, '#ffffff');
    txt(c, 'Send money. Ask nothing.', 202, 136, 290, 28, '#9dffc4', 'left', 700);
  },
  // 3 Flamingo Casino
  (c, w, h) => {
    grad(c, 0, 0, w, h, '#2a0628', '#ff2fa0');
    c.fillStyle = 'rgba(255,255,255,0.12)'; for (let i = 0; i < 9; i++) c.fillRect(i * 64, 0, 22, h);
    c.strokeStyle = '#ffd1ec'; c.lineWidth = 9; c.lineCap = 'round';
    c.beginPath(); c.moveTo(96, 160); c.lineTo(96, 120); c.quadraticCurveTo(96, 60, 120, 52); c.quadraticCurveTo(140, 46, 132, 70); c.stroke();
    c.fillStyle = '#ff8fc8'; c.beginPath(); c.ellipse(92, 128, 34, 20, -0.3, 0, 7); c.fill();
    txt(c, 'THE FLAMINGO', 170, 66, 320, 50, '#ffffff');
    txt(c, 'CASINO · STAR ISLAND', 172, 112, 320, 26, '#ffd23f', 'left', 800);
    txt(c, 'Please lose responsibly.', 172, 152, 320, 22, '#ffd1ec', 'left', 600);
  },
  // 4 Zamazama
  (c, w, h) => {
    c.fillStyle = '#16191d'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#c98a4a'; c.fillRect(40, 52, 110, 96); c.fillStyle = '#e0a868'; c.beginPath(); c.moveTo(40, 52); c.lineTo(95, 30); c.lineTo(150, 52); c.fill();
    c.strokeStyle = '#ff9900'; c.lineWidth = 7; c.beginPath(); c.moveTo(58, 120); c.quadraticCurveTo(95, 140, 132, 118); c.stroke();
    txt(c, 'zamazama', 180, 76, 300, 64, '#ffffff', 'left', 800, 'Arial, sans-serif');
    txt(c, 'Delivered before you regret it.', 182, 134, 300, 24, '#ff9900', 'left', 700);
  },
  // 5 Club Neon
  (c, w, h) => {
    c.fillStyle = '#07030d'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 14; i++) { c.strokeStyle = i % 2 ? 'rgba(41,240,255,0.35)' : 'rgba(255,47,160,0.35)'; c.lineWidth = 3; c.beginPath(); c.moveTo(i * 40 - 60, h); c.lineTo(i * 40 + 60, 0); c.stroke(); }
    c.shadowColor = '#29f0ff'; c.shadowBlur = 18;
    txt(c, 'CLUB NEON', w / 2, 80, 440, 74, '#29f0ff', 'center');
    c.shadowColor = '#ff2fa0';
    txt(c, 'WYNWOOD · TONIGHT · EVERY NIGHT', w / 2, 148, 440, 26, '#ff7ccc', 'center', 800);
    c.shadowBlur = 0;
  },
  // 6 Donut Daze
  (c, w, h) => {
    grad(c, 0, 0, w, h, '#ffe6f2', '#ffb8d9');
    c.fillStyle = '#d99a52'; c.beginPath(); c.arc(w - 105, h / 2, 74, 0, 7); c.fill();
    c.fillStyle = '#ff5fa2'; c.beginPath(); c.arc(w - 105, h / 2, 64, 0, 7); c.fill();
    c.fillStyle = '#ffb8d9'; c.beginPath(); c.arc(w - 105, h / 2, 22, 0, 7); c.fill();
    const sp = ['#3dff8b', '#29a3ff', '#ffd23f', '#ffffff']; for (let i = 0; i < 18; i++) { const a = i * 2.4, r = 32 + (i * 7) % 26; c.fillStyle = sp[i % 4]; c.fillRect(w - 105 + Math.cos(a) * r - 4, h / 2 + Math.sin(a) * r - 2, 9, 4); }
    txt(c, 'DONUT DAZE', 34, 78, 300, 56, '#7a1f4a');
    txt(c, 'Holes not included.', 36, 134, 300, 28, '#b8336a', 'left', 700);
  },
  // 7 Wave Riders Surf
  (c, w, h) => {
    grad(c, 0, 0, w, h, '#1d8fe0', '#0a3a7a');
    c.fillStyle = '#7fd8ff'; c.beginPath(); c.moveTo(0, h); for (let x = 0; x <= w; x += 8) c.lineTo(x, h - 46 - Math.sin(x / 38) * 18); c.lineTo(w, h); c.fill();
    c.fillStyle = '#ffffff'; c.beginPath(); c.moveTo(0, h); for (let x = 0; x <= w; x += 8) c.lineTo(x, h - 26 - Math.sin(x / 38 + 1) * 12); c.lineTo(w, h); c.fill();
    txt(c, 'WAVE RIDERS', 30, 60, 420, 56, '#ffffff');
    txt(c, 'Surf · South Beach · Since forever', 32, 110, 420, 24, '#ffe14d', 'left', 700);
  },
  // 8 Captain Reyes for Sheriff
  (c, w, h) => {
    c.fillStyle = '#14305a'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#d62828'; c.fillRect(0, h - 34, w, 34);
    c.fillStyle = '#ffffff'; for (let i = 0; i < 5; i++) { c.beginPath(); const x = w - 60 - i * 34, y = 34; for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, r = k % 2 ? 6 : 14; c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } c.fill(); }
    txt(c, 'REYES', 30, 76, 260, 78, '#ffffff');
    txt(c, 'FOR SHERIFF', 32, 128, 260, 34, '#ffd23f', 'left', 800);
    txt(c, 'Tough on crime. Mostly.', w / 2, h - 17, 460, 22, '#ffffff', 'center', 700);
  },
  // 9 Voss Dynamics (repainted after The AI Takedown)
  (c, w, h, state) => {
    if (state === 'spared') {
      c.fillStyle = '#f4f4f2'; c.fillRect(0, 0, w, h);
      txt(c, 'VOSS DYNAMICS', 34, 64, 440, 44, '#1a1d24');
      txt(c, 'LUMEN is offline. We\'re sorry, Miami.', 36, 118, 440, 26, '#5a6070', 'left', 700);
      txt(c, 'Your traffic lights are yours again.', 36, 156, 440, 20, '#8a90a0', 'left', 600);
      return;
    }
    if (state === 'shot') {
      c.fillStyle = '#0c0d10'; c.fillRect(0, 0, w, h);
      txt(c, 'VOSS DYNAMICS', 34, 70, 440, 44, '#e8e8ea');
      txt(c, 'Under new management.', 36, 124, 440, 30, '#8a90a0', 'left', 700);
      return;
    }
    grad(c, 0, 0, w, h, '#0d1020', '#1d2450');
    c.strokeStyle = '#7d8cff'; c.lineWidth = 5; c.beginPath(); c.ellipse(96, h / 2, 64, 36, 0, 0, 7); c.stroke();
    c.fillStyle = '#c8d0ff'; c.beginPath(); c.arc(96, h / 2, 18, 0, 7); c.fill();
    txt(c, 'LUMEN', 190, 66, 300, 64, '#ffffff');
    txt(c, 'The city that thinks for you.', 192, 122, 300, 26, '#aab4ff', 'left', 700);
    txt(c, 'by Voss Dynamics', 192, 158, 300, 18, '#7d8cff', 'left', 600);
  },
];

// ------------------------------------------------------------------ face shader
const FACE_VERT = /* glsl */`
attribute vec2 aUv; attribute vec3 aInfo;
uniform float uFogNear; uniform float uFogFar;
varying vec2 vUv; varying vec3 vInfo; varying float vFog;
void main() {
  vUv = aUv; vInfo = aInfo;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  vFog = smoothstep(uFogNear, uFogFar, -mv.z);
}`;
const FACE_FRAG = /* glsl */`
uniform sampler2D uAds; uniform sampler2D uAi;
uniform float uTime; uniform float uNight; uniform float uHijack; uniform float uGlitchId; uniform float uGlitch;
uniform vec3 uFogColor;
varying vec2 vUv; varying vec3 vInfo; varying float vFog;
float h21(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 ad(float slot, vec2 uv) {
  float col = mod(slot, ${COLS}.0), row = floor(slot / ${COLS}.0);
  return texture2D(uAds, vec2((col + uv.x) / ${COLS}.0, 1.0 - (row + 1.0 - uv.y) / ${ROWS}.0)).rgb;
}
void main() {
  // tri-vision: twelve louvres flip one after another to the next ad
  float t = uTime / ${FLIP}.0 + vInfo.y * 7.0, k = floor(t), f = fract(t);
  float strip = floor(vUv.x * 12.0);
  float p = clamp((f - 0.9) * 14.0 - strip / 12.0 * 0.4, 0.0, 1.0);
  float s0 = mod(vInfo.x + k, ${N_ADS}.0), s1 = mod(vInfo.x + k + 1.0, ${N_ADS}.0);
  vec3 c = p < 0.5 ? ad(s0, vUv) : ad(s1, vUv);
  c *= 1.0 - 0.75 * sin(p * 3.14159);
  c *= 0.93 + 0.07 * smoothstep(0.0, 0.08, fract(vUv.x * 12.0)); // louvre seams
  // LUMEN: everywhere at once, or one board glitching
  float g = max(uHijack, abs(vInfo.z - uGlitchId) < 0.5 ? uGlitch : 0.0);
  if (g > 0.001) {
    float blk = h21(floor(vUv * vec2(24.0, 9.0)) + floor(uTime * 14.0));
    float m = step(blk, g * 1.25 - 0.12);
    vec2 au = vUv; au.x += (h21(vec2(floor(vUv.y * 30.0), floor(uTime * 20.0))) - 0.5) * 0.04 * (1.0 - g);
    vec3 ai = texture2D(uAi, au).rgb;
    ai *= 0.86 + 0.14 * sin(vUv.y * 420.0); // scanlines
    c = mix(c, ai, m);
    c += vec3(0.35, 0.0, 0.05) * step(0.985, h21(vec2(floor(vUv.y * 60.0), floor(uTime * 30.0)))) * g;
  }
  #ifdef ULTRA
    c = pow(c, vec3(2.2)) * mix(1.15, 3.2, uNight);
    gl_FragColor = vec4(mix(c, pow(uFogColor, vec3(2.2)), vFog), 1.0);
  #else
    c *= mix(0.97, 1.12, uNight);
    gl_FragColor = vec4(mix(c, uFogColor, vFog), 1.0);
  #endif
}`;

// ------------------------------------------------------------------
export class Billboards {
  constructor(scene) {
    this.scene = scene;
    this.ultra = !!G.R.ultra;
    this.list = [];
    this.hijack = 0; this.hijackTo = 0;
    this.lines = null; this.lineI = 0; this.lineT = 0;
    this.glitchT = rand(25, 45); this.glitch = 0; this.glitchId = -1;
    this.aiT = 0; this.aiDirty = true;
    this.pickSpots();
    this.paintAds();
    this.aiCanvas = document.createElement('canvas');
    this.aiCanvas.width = AI_W; this.aiCanvas.height = AI_H;
    this.aiTex = new THREE.CanvasTexture(this.aiCanvas);
    this.drawAi(0);
    this.build();
  }

  // -------------------------------------------------------------- where they stand
  pickSpots() {
    const rng = new Rng(9091), map = G.map, out = this.list;
    const cand = [];
    for (const bd of map.buildings) {
      if (!ROOF_ARCH.has(bd.arch) || !bd.front || typeof bd.top !== 'number') continue;
      if (bd.top < 9 || bd.top > 42) continue;
      const w = bd.x1 - bd.x0, d = bd.z1 - bd.z0;
      if (w < 13 || d < 13) continue;
      const sides = ['S', 'N', 'E', 'W'].filter((s) => bd.front[s]);
      if (!sides.length) continue;
      cand.push({ bd, side: sides[Math.floor(rng.next() * sides.length)], k: rng.next() });
    }
    cand.sort((a, b) => a.k - b.k);
    for (const c of cand) {
      if (out.length >= 34) break;
      const { bd, side } = c, w = bd.x1 - bd.x0, d = bd.z1 - bd.z0, cx = (bd.x0 + bd.x1) / 2, cz = (bd.z0 + bd.z1) / 2;
      const len = side === 'S' || side === 'N' ? w : d;
      const W = Math.min(14, len - 4), H = W / 2.6;
      const inset = 1.3;
      const [x, z, yaw] = side === 'S' ? [cx, bd.z1 - inset, 0] : side === 'N' ? [cx, bd.z0 + inset, Math.PI] : side === 'E' ? [bd.x1 - inset, cz, Math.PI / 2] : [bd.x0 + inset, cz, -Math.PI / 2];
      if (out.some((o) => Math.hypot(o.x - x, o.z - z) < 120)) continue;
      out.push({ kind: 'roof', x, z, yaw, W, H, y0: bd.top - 0.6, base: bd.top - 0.6 + 2.4 });
    }
    // monopoles along the highways, both directions on one board
    for (const h of HIGHWAYS) {
      const ns = h.dir === 'NS', s0 = ns ? 960 : h.from + 40, s1 = ns ? h.to - 60 : -1790;
      let side = 1;
      for (let t = s0 + 60; t < s1; t += 230) {
        if (ns && (Math.abs(t - VOSS.z) < 40 || Math.abs(t - 1720) < 40)) continue;
        const off = side * (h.w / 2 + 13), x = ns ? h.at + off : t, z = ns ? t : h.at + off;
        const yaw = (ns ? 0 : Math.PI / 2) + side * 0.3;
        out.push({ kind: 'pole', x, z, yaw, W: 12, H: 4.6, y0: 0, base: 9.5, twin: true });
        side = -side;
      }
    }
    out.forEach((b, i) => { b.i = i; b.slot = i % N_ADS; b.seed = rng.next(); b.nx = Math.sin(b.yaw); b.nz = Math.cos(b.yaw); b.cy = b.base + b.H / 2; });
  }

  // -------------------------------------------------------------- the ad atlas (painted once, repainted when LUMEN is gone)
  paintAds() {
    if (!this.adCanvas) { this.adCanvas = document.createElement('canvas'); this.adCanvas.width = AW * COLS; this.adCanvas.height = 1024; }
    const c = this.adCanvas.getContext('2d'), state = G.save.data.aiDone || null;
    for (let i = 0; i < N_ADS; i++) {
      const x = (i % COLS) * AW, y = Math.floor(i / COLS) * AH;
      c.save(); c.beginPath(); c.rect(x, y, AW, AH); c.clip(); c.translate(x, y);
      AD_PAINTERS[i](c, AW, AH, state);
      c.restore();
    }
    if (this.adTex) this.adTex.needsUpdate = true;
    else {
      this.adTex = new THREE.CanvasTexture(this.adCanvas);
      this.adTex.anisotropy = Math.min(4, G.R.r.capabilities.getMaxAnisotropy());
    }
  }

  // -------------------------------------------------------------- geometry: frames (lit) + faces (one shader)
  build() {
    const fb = new GeoBuilder();
    const pos = [], uv = [], info = [];
    const face = (b, back) => {
      const yaw = b.yaw + (back ? Math.PI : 0), c = Math.cos(yaw), s = Math.sin(yaw);
      const off = b.kind === 'pole' ? 0.42 : 0.36;
      const px = b.x + s * off, pz = b.z + c * off, hw = b.W / 2 - 0.25;
      const y0 = b.base + 0.25, y1 = b.base + b.H - 0.25;
      // local +x = (c, -s) in world (three.js rotationY)
      const ax = px - c * hw, az = pz + s * hw, bx = px + c * hw, bz = pz - s * hw;
      pos.push(ax, y0, az, bx, y0, bz, bx, y1, bz, ax, y0, az, bx, y1, bz, ax, y1, az);
      uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
      const slot = back ? (b.slot + 5) % N_ADS : b.slot;
      for (let k = 0; k < 6; k++) info.push(slot, b.seed, b.i);
    };
    for (const b of this.list) {
      fb.push(new THREE.Matrix4().makeTranslation(b.x, 0, b.z).multiply(new THREE.Matrix4().makeRotationY(b.yaw)));
      const W = b.W, H = b.H, base = b.base, steel = 0x3a3d42;
      if (b.kind === 'roof') {
        const y0 = b.y0;
        for (const lx of [-W * 0.32, W * 0.32]) { fb.box(lx, y0, -0.2, 0.3, base - y0, 0.3, steel, F.METAL); fb.box(lx, y0, -1.6, 0.22, base - y0 + 0.6, 0.22, steel, F.METAL); }
        fb.box(0, base - 0.2, -0.9, W + 0.6, 0.12, 1.6, 0x55585d, F.METAL);                     // catwalk
        fb.box(0, base - 0.1, -1.7, W + 0.6, 0.9, 0.05, 0x8a8f96, F.METAL, { top: false, bottom: false });
      } else {
        fb.cyl(0, 0, 0, 0.55, base, 10, 0x8a8f96, F.METAL);
        fb.box(0, base - 0.25, 0, W * 0.7, 0.3, 0.5, steel, F.METAL);
        fb.box(0, base - 0.25, 0.95, W + 0.4, 0.1, 1.0, 0x55585d, F.METAL); fb.box(0, base - 0.25, -0.95, W + 0.4, 0.1, 1.0, 0x55585d, F.METAL);
      }
      // the board: a steel box with a lit trim, three lamps on arms over each face
      fb.box(0, base, 0, W, H, b.kind === 'pole' ? 0.8 : 0.66, 0x2a2d33, F.METAL);
      fb.box(0, base + H, 0, W + 0.2, 0.12, 0.9, 0xd8d8d8, F.METAL);
      for (const sd of b.twin ? [1, -1] : [1]) for (const lx of [-W / 3, 0, W / 3]) {
        fb.box(lx, base + H + 0.05, sd * 0.9, 0.08, 0.08, 1.2, steel, F.METAL);
        fb.box(lx, base + H - 0.1, sd * 1.5, 0.5, 0.14, 0.3, 0xfff2d0, F.EMIT);
      }
      fb.pop();
      face(b, false);
      if (b.twin) face(b, true);
      if (b.kind === 'pole') G.city.collider(b.x - 0.6, b.z - 0.6, b.x + 0.6, b.z + 0.6, b.base, 'pole');
    }
    const frames = new THREE.Mesh(fb.build(), MAT.lite);
    frames.matrixAutoUpdate = false; frames.updateMatrix();
    frames.castShadow = this.ultra && !G.R.q.perf; frames.receiveShadow = this.ultra;
    this.scene.add(frames);
    this.frames = frames;

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aUv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('aInfo', new THREE.Float32BufferAttribute(info, 3));
    g.computeBoundingSphere();
    this.mat = new THREE.ShaderMaterial({
      defines: this.ultra ? { ULTRA: 1 } : {},
      uniforms: {
        uAds: { value: this.adTex }, uAi: { value: this.aiTex },
        uTime: U.uTime, uNight: U.uNight, uFogColor: U.uFogColor, uFogNear: U.uFogNear, uFogFar: U.uFogFar,
        uHijack: { value: 0 }, uGlitchId: { value: -1 }, uGlitch: { value: 0 },
      },
      vertexShader: FACE_VERT, fragmentShader: FACE_FRAG,
    });
    this.faces = new THREE.Mesh(g, this.mat);
    this.faces.matrixAutoUpdate = false;
    this.scene.add(this.faces);
  }

  // -------------------------------------------------------------- LUMEN's screen
  // lines: what it says (rotates every few seconds); null = the default creepy rotation
  setLines(lines) { this.lines = lines && lines.length ? lines : null; this.lineI = 0; this.lineT = 0; this.aiDirty = true; }
  takeover(on) { this.hijackTo = on ? 1 : 0; }
  defaultLines() {
    const n = (G.save.data.name || 'YOU').toUpperCase();
    return ['LUMEN IS LISTENING', 'MIAMI IS BEING OPTIMIZED', 'ALL TRAFFIC LIGHTS: MINE', 'STAY INDOORS. STAY CALM.', `I SEE YOU, ${n}`, 'RESISTANCE IS INEFFICIENT'];
  }
  // extras: { seq: [colours] } shows a colour sequence (the breaker puzzle), { dead: true } the shutdown
  drawAi(t, extra) {
    const c = this.aiCanvas.getContext('2d'), w = AI_W, h = AI_H;
    const lines = this.lines || this.defaultLines(), line = lines[this.lineI % lines.length];
    const dead = extra && extra.dead;
    c.fillStyle = '#050507'; c.fillRect(0, 0, w, h);
    if (dead) {
      c.fillStyle = '#1a1a1e'; c.fillRect(0, h / 2 - 2, w, 4);
      txt(c, 'SIGNAL LOST', w / 2, h / 2 + 40, 300, 20, '#55585d', 'center', 700, 'monospace');
      this.aiTex.needsUpdate = true;
      return;
    }
    const rg = c.createRadialGradient(100, h / 2, 10, 100, h / 2, 190);
    rg.addColorStop(0, 'rgba(255,30,60,0.45)'); rg.addColorStop(1, 'rgba(255,30,60,0)');
    c.fillStyle = rg; c.fillRect(0, 0, w, h);
    // the eye: rings, an iris that breathes, a pupil that looks around
    const ex = 100, ey = h / 2, pulse = 0.5 + 0.5 * Math.sin(t * 2.2);
    c.strokeStyle = '#ff2a4a'; c.lineWidth = 4;
    c.beginPath(); c.ellipse(ex, ey, 78, 46, 0, 0, 7); c.stroke();
    c.lineWidth = 2; c.strokeStyle = 'rgba(255,42,74,0.5)';
    for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2 + t * 0.4; c.beginPath(); c.moveTo(ex + Math.cos(a) * 52, ey + Math.sin(a) * 52 * 0.6); c.lineTo(ex + Math.cos(a) * 64, ey + Math.sin(a) * 64 * 0.6); c.stroke(); }
    const lx = Math.sin(t * 0.9) * 14, ly = Math.sin(t * 1.3) * 6;
    c.fillStyle = `rgba(255,${40 + pulse * 60 | 0},70,1)`; c.beginPath(); c.arc(ex + lx, ey + ly, 26 + pulse * 6, 0, 7); c.fill();
    c.fillStyle = '#000'; c.beginPath(); c.arc(ex + lx, ey + ly, 10, 0, 7); c.fill();
    c.fillStyle = '#ffe0e6'; c.beginPath(); c.arc(ex + lx - 6, ey + ly - 6, 3, 0, 7); c.fill();
    if (extra && extra.seq) {
      // the "self-test" sequence: colour blocks lighting up one after another
      txt(c, 'SELF-TEST', 330, 34, 300, 22, '#ff6a80', 'center', 700, 'monospace');
      const n = extra.seq.length, cur = Math.floor(t * 1.4) % (n + 2);
      for (let i = 0; i < n; i++) {
        const x = 210 + i * 62, on = i === cur;
        c.fillStyle = on ? extra.seq[i] : 'rgba(255,255,255,0.08)';
        c.fillRect(x, 70, 50, 70);
        c.strokeStyle = extra.seq[i]; c.lineWidth = 3; c.strokeRect(x, 70, 50, 70);
      }
      txt(c, `${extra.done || 0}/${n}`, 330, 170, 200, 20, '#ffb0bc', 'center', 700, 'monospace');
    } else {
      // the line, with a chromatic glitch
      const gx = Math.random() < 0.15 ? rand(-6, 6) : 0;
      const words = line.split(' '), rowsOut = [];
      let cur = '';
      c.font = `900 40px ${FONT}`;
      for (const wd of words) { const tryS = cur ? cur + ' ' + wd : wd; if (c.measureText(tryS).width > 290 && cur) { rowsOut.push(cur); cur = wd; } else cur = tryS; }
      if (cur) rowsOut.push(cur);
      const rows = rowsOut.slice(0, 3), y0 = h / 2 - (rows.length - 1) * 22;
      rows.forEach((r, i) => {
        txt(c, r, 340 + gx - 3, y0 + i * 44, 300, 40, 'rgba(0,240,255,0.7)', 'center');
        txt(c, r, 340 + gx + 3, y0 + i * 44, 300, 40, 'rgba(255,0,60,0.8)', 'center');
        txt(c, r, 340 + gx, y0 + i * 44, 300, 40, '#ffffff', 'center');
      });
    }
    txt(c, 'LUMEN', 16, h - 16, 100, 14, '#ff2a4a', 'left', 700, 'monospace');
    c.fillStyle = 'rgba(0,0,0,0.25)'; for (let y = 0; y < h; y += 4) c.fillRect(0, y, w, 1);
    this.aiTex.needsUpdate = true;
  }

  nearest(x, z, kind) {
    let best = null, bd = 1e18;
    for (const b of this.list) { if (kind && b.kind !== kind) continue; const d = (b.x - x) ** 2 + (b.z - z) ** 2; if (d < bd) { bd = d; best = b; } }
    return best;
  }
  // a road spot in front of a board, where you can read it
  viewSpot(b) {
    const fx = b.x + b.nx * 20, fz = b.z + b.nz * 20, r = G.map.nearestRoad(fx, fz);
    return r && r.d < 900 ? { x: r.x, z: r.z } : { x: fx, z: fz };
  }

  update(dt) {
    const u = this.mat.uniforms, done = !!G.save.data.aiDone;
    this.hijack += Math.sign(this.hijackTo - this.hijack) * Math.min(Math.abs(this.hijackTo - this.hijack), dt * 0.6);
    u.uHijack.value = this.hijack;
    // before The AI Takedown is done: a random board glitches for a moment now and then
    if (!done && this.hijackTo === 0) {
      this.glitchT -= dt;
      if (this.glitchT <= 0 && this.glitch <= 0) {
        const pc = G.player.char, near = this.list.filter((b) => Math.hypot(b.x - pc.x, b.z - pc.z) < 260);
        if (near.length) { this.glitchId = near[Math.floor(Math.random() * near.length)].i; this.glitch = 2.2; this.aiDirty = true; }
        this.glitchT = rand(35, 70);
      }
    }
    if (this.glitch > 0) { this.glitch -= dt; u.uGlitchId.value = this.glitchId; u.uGlitch.value = Math.min(1, Math.min(this.glitch, 2.2 - this.glitch) * 3); }
    else u.uGlitch.value = 0;
    // the live screen only redraws while somebody can see it (~10 fps)
    const live = this.hijack > 0 || this.glitch > 0 || (G.aitakedown && G.aitakedown.screensLive());
    if (live) {
      this.lineT += dt;
      if (this.lineT > 3.2) { this.lineT = 0; this.lineI++; this.aiDirty = true; }
      this.aiT -= dt;
      if (this.aiT <= 0 || this.aiDirty) { this.aiT = 0.1; this.aiDirty = false; this.drawAi(G.t, G.aitakedown && G.aitakedown.screenExtra()); }
    }
  }
}
