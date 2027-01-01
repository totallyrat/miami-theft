// How you see so far. Around you stands the real city (stream.js). Behind it, out to a middle distance, every block is
// only its big shapes, all of them in one piece of geometry. Behind that a block is a picture (an impostor): its big
// shapes are photographed from where you are, once, and hung up as a flat picture in the right place. The picture stays
// until you've moved so far that it would look wrong, or until the light has changed; then a new one is taken, one or
// two a frame. Palms do the same: beyond where the real ones end they are pictures on a card, all in one draw call.
// Nothing of this is downloaded, it is all made from the city's own notes while the game starts.
import * as THREE from './three.js';
import { G } from './game.js';
import { U, MAT, GRADE } from './render.js';
import { GeoBuilder, palm, NATURE } from './models.js';
import { whole, palms } from './stream.js';
import { SKY_BASE } from './ultra.js';
import { BakeLight } from './bakelight.js';
import { FarTraffic } from './fartraffic.js';

const LAYER = 7, COLS = 16, ROWS = 16, PALMS = 4, _v = new THREE.Vector3(), _m = new THREE.Matrix4(), _pm = new THREE.Matrix4(), _f = new THREE.Frustum(), _s = new THREE.Sphere(), _c = new THREE.Color();

// what a picture of something far away looks like through the air in between: the same haze as everything else
const PARS = (lin) => `uniform sampler2D tPic; varying vec2 vT; varying float vD; varying vec3 vP; uniform float uFogNear; uniform float uFogFar; uniform vec3 uFogColor;
  ${lin ? SKY_BASE + 'uniform float uHaze; uniform float uFogOwn;' : GRADE}
  void main() {
    vec4 t = texture2D(tPic, vT); if (t.a < 0.06) discard; float ff = smoothstep(uFogNear, uFogFar, vD);
    ${lin ? 'vec3 fd = vP - cameraPosition; float fl = max(length(fd), 1e-3); fd /= fl; gl_FragColor = vec4(mix(t.rgb, uFogOwn > 0.5 ? uFogColor : skyBase(vec3(fd.x, max(fd.y, 0.015), fd.z)), max(ff, 1.0 - exp(-fl * uHaze))), 1.0);' : 'gl_FragColor = vec4(look(mix(t.rgb, uFogColor, ff)), 1.0);'}
  }`;

export class Far {
  constructor(city, items, scene) {
    const R = G.R, phone = !!R.mobile, lin = this.lin = !!R.ultra; this.city = city; this.scene = scene; this.phone = phone;
    this.list = items.filter((i) => i.kind === 'b').sort((a, b) => a.cx - b.cx || a.cz - b.cz);
    const w = whole(this.list.map((i) => i.rec), phone ? 3.6 : 2.2); this.at = w.at; this.bytes = w.bytes; this.tris = w.tris;
    this.mesh = new THREE.Mesh(w.g, [MAT.city]); this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.mesh.receiveShadow = lin; this.mesh.layers.enable(LAYER); this.mesh.renderOrder = 0.5; scene.add(this.mesh);
    // the pictures: one big sheet of them
    this.tw = phone || !lin ? 128 : 192; this.th = this.tw / 2; this.free = []; for (let i = COLS * ROWS - 1; i >= 0; i--) this.free.push(i);
    const sheet = (x, y, mip) => { const t = new THREE.WebGLRenderTarget(x, y, { type: lin ? THREE.HalfFloatType : THREE.UnsignedByteType, depthBuffer: true, generateMipmaps: !!mip, minFilter: mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter, magFilter: THREE.LinearFilter }); t.scissorTest = true; return t; };
    this.rt = sheet(this.tw * COLS, this.th * ROWS); this.cam = new THREE.PerspectiveCamera(); this.cam.layers.set(LAYER); this.cam.matrixAutoUpdate = false;
    this.pics = this.list.map(() => null); // { slot, ex, ey, ez (from where), d, light }
    const uni = (t) => Object.assign({ tPic: { value: t.texture } }, lin ? Object.fromEntries(['uSkyZ', 'uSkyH', 'uSkyS', 'uSunV', 'uCloud', 'uHaze', 'uFogOwn', 'uFogNear', 'uFogFar', 'uFogColor'].map((k) => [k, U[k]])) : { uFogNear: U.uFogNear, uFogFar: U.uFogFar, uFogColor: U.uFogColor, uWb: U.uWb, uLk: U.uLk });
    const inst = (g, n, size) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * size), size); a.setUsage(THREE.DynamicDrawUsage); return a; }, quad = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = 0; return g; };
    // (aA its lower left corner, aB along the bottom, aC up the side, all in the world. It's drawn as if it stood at the
    // front of its block, so the sea doesn't cut into it)
    const g = quad(); for (const [k, s] of [['aA', 4], ['aB', 3], ['aC', 3], ['aT', 2]]) g.setAttribute(k, this[k] = inst(g, COLS * ROWS, s));
    const pad = [0.5 / (this.tw * COLS), 0.5 / (this.th * ROWS)];
    this.cards = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: uni(this.rt), fragmentShader: PARS(lin), vertexShader: `attribute vec4 aA; attribute vec3 aB; attribute vec3 aC; attribute vec2 aT; varying vec2 vT; varying float vD; varying vec3 vP;
      void main() { vec2 q = position.xy; vP = aA.xyz + aB * q.x + aC * q.y; vT = aT + mix(vec2(${pad}), vec2(${1 / COLS}, ${1 / ROWS}) - vec2(${pad}), q); vD = -(viewMatrix * vec4(vP, 1.0)).z; gl_Position = projectionMatrix * viewMatrix * vec4(cameraPosition + (vP - cameraPosition) * aA.w, 1.0); }` }));
    this.cards.frustumCulled = false; this.cards.renderOrder = 0.6; scene.add(this.cards);
    this.bake = new BakeLight(this); this.cars = new FarTraffic(city, scene);
    // palms: four of them side by side, standing straight; the card leans where the real one does
    const P = palms(items); this.palms = P.length / 7; const by = new Map(); for (let i = 0; i < P.length; i += 7) { const k = P[i + 6]; if (!by.has(k)) by.set(k, []); by.get(k).push(P[i], P[i + 1], P[i + 2], P[i + 3], P[i + 4], P[i + 5]); }
    this.groves = [...by].map(([k, l]) => ({ it: items[k], l })); this.pt = sheet(512, 256, true);
    { const b = new GeoBuilder(), was = NATURE.lod; NATURE.lod = 1; for (let i = 0; i < PALMS; i++) palm(b, i * 12, 0, 10, 0, 0.4 + i * 1.3); NATURE.lod = was; this.pm = new THREE.Mesh(b.build(), MAT.city); this.pm.layers.set(LAYER); this.pm.frustumCulled = false; this.pm.visible = false; this.pm.position.y = 400; scene.add(this.pm); }
    const n = Math.min(4000, this.palms), pg = quad(); pg.setAttribute('aQ', this.aQ = inst(pg, n, 4)); pg.setAttribute('aL', this.aL = inst(pg, n, 3)); this.maxPalms = n;
    this.trees = new THREE.Mesh(pg, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: uni(this.pt), fragmentShader: PARS(lin).replace('0.06', '0.35').replace('texture2D(tPic, vT)', 'texture2D(tPic, vT); t.rgb /= max(t.a, 0.2)'), vertexShader: `attribute vec4 aQ; attribute vec3 aL; varying vec2 vT; varying float vD; varying vec3 vP;
      void main() { vec2 q = position.xy, r = normalize(vec2(cameraPosition.z - aQ.z, aQ.x - cameraPosition.x)); float h = aQ.w * 1.36; vP = vec3(aQ.x + r.x * (q.x - 0.5) * 9.0 + aL.x * q.y, aQ.y + h * q.y, aQ.z + r.y * (q.x - 0.5) * 9.0 + aL.y * q.y); vT = vec2((aL.z + q.x) / ${PALMS}.0, q.y); vec4 v = viewMatrix * vec4(vP, 1.0); vD = -v.z; gl_Position = projectionMatrix * v; }` }));
    this.trees.frustumCulled = false; this.trees.renderOrder = 0.6; scene.add(this.trees); this.key = ''; this.pkey = -1; this.palmT = null; this.n = { mid: 0, far: 0, palms: 0, shots: 0 };
  }
  // what the light is like, as one number: pictures taken in another light have to be taken again
  light() { const c = U.uSunCol.value, s = U.uSunDir.value; return U.uNight.value * 6 + U.uCloud.value * 2 + c.r + c.g * 2 + c.b * 3 + s.x * 0.8; }

  // every frame, right before it's drawn
  update(cam) {
    const q = G.R.q, view = this.view = G.R.reach ? Math.max(G.R.reach, q.view || q.draw) : q.view || q.draw, studio = !!(G.studio && G.studio.on), all = studio || q.photo, mid = all ? view : Math.min(view, (q.mid || 600)), on = view > q.draw && U.uFogOwn.value < 0.5; this.mesh.visible = this.cards.visible = this.trees.visible = on; this.cars.update(cam.position, view); if (!on) { this.cars.mesh.visible = false; return; }
    cam.updateMatrixWorld(); _f.setFromProjectionMatrix(_pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const p = cam.position, L = this.list, at = this.at, g = this.mesh.geometry, O = this.city.occ, N = this.n; g.clearGroups(); N.mid = N.far = 0;
    const light = this.light(), lim = this.phone ? 0.05 : 0.032, want = this.want || (this.want = []), show = this.show || (this.show = []); want.length = show.length = 0; let from = -1, to = -1; const flush = () => { if (from >= 0) g.addGroup(from, to - from, 0); from = -1; };
    for (let i = 0; i < L.length; i++) {
      const it = L[i], r = it.rec; if (it.d <= 0 && it.at >= 0) continue; const dx = Math.max(r.x0 - p.x, 0, p.x - r.x1), dz = Math.max(r.z0 - p.z, 0, p.z - r.z1), d = Math.sqrt(dx * dx + dz * dz); if (d > view || !at[i * 2 + 1]) continue;
      _s.copy(it.sph); const seen = all || _f.intersectsSphere(_s); let card = false;
      if (d > mid) {
        const k = this.pics[i], c = it.sph.center; let n = 0;
        if (k) { const ax = c.x - k.ex, ay = c.y - k.ey, az = c.z - k.ez, bx = c.x - p.x, by = c.y - p.y, bz = c.z - p.z, a = Math.sqrt(ax * ax + ay * ay + az * az), b = Math.sqrt(bx * bx + by * by + bz * bz), cs = (ax * bx + ay * by + az * bz) / (a * b), off = Math.sqrt(Math.max(0, 2 - 2 * cs)); n = off / lim + Math.abs(a / b - 1) * 3 + Math.abs(light - k.light) * 4; card = off < lim * 5; k.used = G.frame; if (card) show.push(i); }
        if (!k || n > 1) want.push([(seen ? 100 : 0) + (k ? Math.min(n, 50) : 60) - d * 0.002, i]);
      }
      if (card || !seen) continue; if (O && O.on && d > 1 && O.hides(r.x0, r.y0, r.z0, r.x1, r.y1, r.z1)) continue;
      N.mid++; const a = at[i * 2], b = a + at[i * 2 + 1]; if (from >= 0 && a === to) to = b; else { flush(); from = a; to = b; }
    }
    flush(); N.far = show.length;
    const groups = g.groups.slice(); let moved = false;
    if (!studio && U.uIndoor.value < 0.03 && U.uFlash.value < 0.01 && (want.length || this.palmOld(light, p))) {
      want.sort((a, b) => b[0] - a[0]); const most = this.rush > 0 ? 12 : this.phone ? 1 : 2; if (this.rush > 0) this.rush--; this.studio(() => { if (this.palmOld(light, p)) this.grove(light, p); let n = 0; for (const [, i] of want) { if (n >= most) break; if (!this.shoot(i, p, light)) break; n++; moved = true; N.shots++; if (!show.includes(i)) show.push(i); } });
      g.clearGroups(); for (const k of groups) g.addGroup(k.start, k.count, 0);
    }
    const key = show.length + ':' + show[0] + ':' + show[show.length - 1] + ':' + show.reduce((a, b) => (a * 31 + b) | 0, 7); if (moved || key !== this.key) { this.key = key; this.hang(show); }
    this.plant(p, view);
  }
  // pictures are taken with the haze, the grading and the lightning off, in a place only this camera sees
  studio(fn) {
    const R = G.R, r = R.r, sc = this.scene, fog = sc.fog, keep = [U.uFogNear.value, U.uFogFar.value, U.uHaze.value, U.uWet.value], wb = U.uWb.value.clone(), lk = U.uLk.value.clone(), t = r.getRenderTarget(), ac = r.autoClear, sh = r.shadowMap.autoUpdate, need = r.shadowMap.needsUpdate, ca = r.getClearAlpha(), cc = _c.clone(); r.getClearColor(cc); const fn0 = fog && [fog.near, fog.far], mu = sc.matrixWorldAutoUpdate;
    U.uFogNear.value = 1e6; U.uFogFar.value = 2e6; U.uHaze.value = 0; U.uWet.value = 0; U.uWb.value.set(1, 1, 1); U.uLk.value.set(0, 1, 0); if (fog) { fog.near = 1e6; fog.far = 2e6; } r.shadowMap.autoUpdate = false; r.shadowMap.needsUpdate = false; r.autoClear = true; sc.matrixWorldAutoUpdate = false;
    if (R.fx) for (const o of R.fx.objs) o.layers.enable(LAYER); r.setClearColor(U.uFogColor.value, 0);
    try { fn(); } finally {
      [U.uFogNear.value, U.uFogFar.value, U.uHaze.value, U.uWet.value] = keep; U.uWb.value.copy(wb); U.uLk.value.copy(lk); if (fog) [fog.near, fog.far] = fn0; r.shadowMap.autoUpdate = sh; r.shadowMap.needsUpdate = need; r.autoClear = ac; sc.matrixWorldAutoUpdate = mu; r.setClearColor(cc, ca); r.setRenderTarget(t);
    }
  }
  slot() {
    if (this.free.length) return this.free.pop(); let o = -1, t = G.frame - 30; this.pics.forEach((k, i) => { if (k && k.used < t) { t = k.used; o = i; } }); if (o < 0) return -1; const s = this.pics[o].slot; this.pics[o] = null; return s;
  }
  shoot(i, p, light) {
    const it = this.list[i], r = it.rec, c = it.sph.center, C = this.cam, k = this.pics[i] || { slot: this.slot(), used: G.frame }; if (k.slot < 0) return false; this.pics[i] = k;
    C.position.copy(p); C.up.set(0, 1, 0); C.lookAt(c); C.updateMatrix(); C.matrixWorld.copy(C.matrix); _m.copy(C.matrixWorld).invert(); C.matrixWorldInverse.copy(_m); C.matrixWorldAutoUpdate = false;
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, n = 1e9, f = 0; for (let j = 0; j < 8; j++) { _v.set(j & 1 ? r.x1 : r.x0, j & 2 ? r.y1 : Math.max(-1.3, r.y0), j & 4 ? r.z1 : r.z0).applyMatrix4(_m); const z = Math.max(1, -_v.z), x = _v.x / z, y = _v.y / z; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < n) n = z; if (z > f) f = z; }
    n *= 0.95; f *= 1.05; C.projectionMatrix.makePerspective(x0 * n, x1 * n, y1 * n, y0 * n, n, f); C.projectionMatrixInverse.copy(C.projectionMatrix).invert(); C.near = n; C.far = f;
    const X = (k.slot % COLS) * this.tw, Y = Math.floor(k.slot / COLS) * this.th, g = this.mesh.geometry, R = G.R.r; this.rt.viewport.set(X, Y, this.tw, this.th); this.rt.scissor.set(X, Y, this.tw, this.th); g.clearGroups(); g.addGroup(this.at[i * 2], this.at[i * 2 + 1], 0); R.setRenderTarget(this.rt); R.render(this.scene, C);
    const d = Math.sqrt((c.x - p.x) ** 2 + (c.y - p.y) ** 2 + (c.z - p.z) ** 2), e = C.matrixWorld.elements, on = (x, y, o, w) => { for (let a = 0; a < 3; a++) o[a] = (e[a] * x + e[4 + a] * y) * d + w * (e[12 + a] - e[8 + a] * d); return o; };
    k.ex = p.x; k.ey = p.y; k.ez = p.z; k.light = light; k.A = on(x0, y0, k.A || [0, 0, 0], 1); k.B = on(x1 - x0, 0, k.B || [0, 0, 0], 0); k.C = on(0, y1 - y0, k.C || [0, 0, 0], 0); k.pull = Math.max(0.5, 1 - it.sph.radius / d); return true;
  }
  hang(show) {
    const { aA, aB, aC, aT } = this; let n = 0; for (const i of show) { const k = this.pics[i]; if (!k) continue; aA.setXYZW(n, k.A[0], k.A[1], k.A[2], k.pull); aB.setXYZ(n, k.B[0], k.B[1], k.B[2]); aC.setXYZ(n, k.C[0], k.C[1], k.C[2]); aT.setXY(n, (k.slot % COLS) / COLS, Math.floor(k.slot / COLS) / ROWS); n++; }
    for (const a of [aA, aB, aC, aT]) { a.clearUpdateRanges && a.clearUpdateRanges(); a.needsUpdate = true; } this.cards.geometry.instanceCount = n;
  }
  // the four palms, photographed from the side you look from
  palmOld(light, p) { const t = this.palmT, y = G.player ? G.player.camYaw : 0; return this.palms > 0 && (!t || Math.abs(light - t.light) * 2.5 > 1 || Math.cos(y - t.yaw) < 0.9); }
  grove(light) {
    const C = this.cam, yaw = G.player ? G.player.camYaw : 0, r = G.R.r; this.palmT = { light, yaw }; this.pm.visible = true; this.mesh.visible = false; this.pm.updateMatrixWorld();
    for (let i = 0; i < PALMS; i++) {
      _v.set(i * 12, 400 + 6.8, 0); C.position.set(_v.x - Math.sin(yaw) * 400, _v.y + 12, _v.z - Math.cos(yaw) * 400); C.up.set(0, 1, 0); C.lookAt(_v); C.updateMatrix(); C.matrixWorld.copy(C.matrix); C.matrixWorldInverse.copy(C.matrixWorld).invert(); C.matrixWorldAutoUpdate = false; const k = 395 / 400; C.projectionMatrix.makePerspective(-4.5 * k, 4.5 * k, 6.8 * k, -6.8 * k, 395, 406); C.projectionMatrixInverse.copy(C.projectionMatrix).invert(); C.near = 395; C.far = 406;
      const w = 512 / PALMS; this.pt.viewport.set(i * w, 0, w, 256); this.pt.scissor.set(i * w, 0, w, 256); r.setRenderTarget(this.pt); r.render(this.scene, C);
    }
    this.pm.visible = false; this.mesh.visible = true;
  }
  plant(p, view) {
    if (!this.palms) return; const far = Math.min(view * 0.5, 1300); let key = 0; const L = this.near || (this.near = []); L.length = 0;
    for (const v of this.groves) { const it = v.it, r = it.rec; if (it.d <= 0 && it.at >= 0) continue; const dx = Math.max(r.x0 - p.x, 0, p.x - r.x1), dz = Math.max(r.z0 - p.z, 0, p.z - r.z1); if (dx * dx + dz * dz > far * far) continue; L.push(v); key = (key * 31 + it.cx * 7 + it.cz) | 0; }
    if (key === this.pkey) return; this.pkey = key; const { aQ, aL } = this; let n = 0;
    for (const v of L) for (let i = 0; i < v.l.length && n < this.maxPalms; i += 6) { const l = v.l; aQ.setXYZW(n, l[i], l[i + 1], l[i + 2], l[i + 3]); aL.setXYZ(n, l[i + 4], l[i + 5], (Math.abs(Math.round(l[i] * 3 + l[i + 2] * 7)) % PALMS)); n++; }
    aQ.needsUpdate = aL.needsUpdate = true; this.trees.geometry.instanceCount = n; this.n.palms = n;
  }
}
