// Real lettering for the city: every shop name, road sign and mural used to be 3x5 pixel blocks. The letters now come
// from one small font atlas (system fonts, drawn at start-up) and are merged into one mesh per city chunk.
import * as THREE from './three.js';
import { U } from './render.js';

const CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789&><^-!'·.,/$%:+#?\"()ÑÉ©";
const FONTS = [
  '800 {s}px "Avenir Next Condensed","Roboto Condensed","Arial Narrow","Helvetica Neue",Arial,sans-serif',
  '900 {s}px "Avenir Next","Arial Black","Segoe UI Black","Helvetica Neue",Arial,sans-serif',
  '700 {s}px "Didot","Bodoni 72","Playfair Display",Georgia,"Times New Roman",serif',
  '700 {s}px "Futura","Century Gothic","Trebuchet MS","Avenir Next",sans-serif',
];
const CELL = 96, COLS = 21, CAP = 62, BASE = 76, PAD = 5, AW = 2048, AH = 1152;
let AT = null, MATS = null;
function atlas() {
  if (AT) return AT;
  const c = document.createElement('canvas'); c.width = AW; c.height = AH;
  const x = c.getContext('2d', { willReadFrequently: false }), g = FONTS.map(() => ({}));
  x.textBaseline = 'alphabetic'; x.fillStyle = '#fff';
  let n = 0;
  FONTS.forEach((f, fi) => {
    x.font = f.replace('{s}', '100');
    const size = CAP / Math.max(0.5, (x.measureText('H').actualBoundingBoxAscent || 72) / 100);
    x.font = f.replace('{s}', size.toFixed(1));
    for (const ch of CHARS) {
      const cx = (n % COLS) * CELL, cy = Math.floor(n / COLS) * CELL, w = x.measureText(ch).width, k = Math.min(1, (CELL - PAD * 2) / w);
      x.save(); x.beginPath(); x.rect(cx, cy, CELL, CELL); x.clip(); x.translate(cx + PAD, cy + BASE); x.scale(k, 1); x.fillText(ch, 0, 0); x.restore();
      const cw = Math.min(CELL, w * k + PAD * 2);
      g[fi][ch] = { a: w / CAP, l: PAD / CAP * (1 / k), w: cw / CAP / k, u0: cx / AW, u1: (cx + cw) / AW, v0: 1 - (cy + CELL) / AH, v1: 1 - cy / AH };
      n++;
    }
  });
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return (AT = { g, t });
}
export class SignBuilder {
  constructor() { this.P = []; this.U = []; this.C = []; }
  // same box as the old pixel text: centred on cx, baseline at y, letters 5 px tall, never wider than the old text was
  text(b, str, cx, y, z, px, col, emit, font) {
    const G = atlas().g[font || 0], cap = px * 5, max = (str.length * 4 - 1) * px * 1.02, v = new THREE.Vector3();
    let nat = 0; for (const ch of str) nat += G[ch] ? G[ch].a : 0.36;
    let tr = 0.05; const free = max / cap - nat - tr * (str.length - 1);
    if (free > 0 && str.length > 2) tr += Math.min(0.1, free / (str.length - 1) * 0.5);
    const tot = nat + tr * (str.length - 1), k = Math.min(1, max / cap / tot) * cap, r = (col >> 16 & 255) / 255, gg = (col >> 8 & 255) / 255, bl = (col & 255) / 255, e = emit ? 1 : 0;
    let x = cx - tot * k / 2;
    const y0 = y - (CELL - BASE) / CAP * cap, y1 = y + BASE / CAP * cap;
    for (const ch of str) {
      const q = G[ch];
      if (!q) { x += (0.36 + tr) * k; continue; }
      const x0 = x - q.l * k, x1 = x0 + q.w * k, add = (px_, py, u, vv) => { v.set(px_, py, z); if (b.mat) v.applyMatrix4(b.mat); this.P.push(v.x, v.y, v.z); this.U.push(u, vv); this.C.push(r, gg, bl, e); };
      add(x0, y0, q.u0, q.v0); add(x1, y0, q.u1, q.v0); add(x1, y1, q.u1, q.v1); add(x0, y0, q.u0, q.v0); add(x1, y1, q.u1, q.v1); add(x0, y1, q.u0, q.v1);
      x += (q.a + tr) * k;
    }
  }
  mesh(ultra) {
    if (!this.P.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.U, 2)); g.setAttribute('aC', new THREE.Uint8BufferAttribute(this.C.map((c) => Math.round(c * 255)), 4, true));
    const m = new THREE.Mesh(g, signMat(ultra)); m.renderOrder = 2; m.matrixAutoUpdate = false; m.updateMatrix(); return m;
  }
}
function signMat(ultra) {
  if (MATS) return MATS;
  return (MATS = new THREE.ShaderMaterial({
    uniforms: { map: { value: atlas().t }, uNight: U.uNight, uFogFar: U.uFogFar, uIndoor: U.uIndoor, uFlash: U.uFlash },
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: 'attribute vec4 aC; uniform float uFogFar; varying vec2 vU; varying vec4 vC; varying float vA; void main(){ vU = uv; vC = aC; vec4 p = modelViewMatrix * vec4(position, 1.0); vA = 1.0 - smoothstep(uFogFar * 0.5, uFogFar * 0.95, -p.z); gl_Position = projectionMatrix * p; }',
    fragmentShader: `uniform sampler2D map; uniform float uNight; uniform float uIndoor; uniform float uFlash; varying vec2 vU; varying vec4 vC; varying float vA;
      void main(){ float a = texture2D(map, vU).a; a = smoothstep(0.25, 0.7, a) * vA; if (a < 0.01) discard;
        float paint = mix(mix(1.0, 0.3, uNight), 0.85, uIndoor) + uFlash * 0.4;
        ${ultra ? 'vec3 c = pow(vC.rgb, vec3(2.2)) * mix(paint * 1.05, 1.35 + uNight * 0.9, vC.a);' : 'vec3 c = vC.rgb * mix(paint, 1.0 + uNight * 0.12, vC.a);'}
        gl_FragColor = vec4(c, a); }`,
  }));
}
