// Press the thing itself. A car door, an elevator, whoever is behind the till, something to hide behind: what you can
// press glows a little, and a label hangs next to it with the key on it (or nothing but the picture on a touch screen,
// where you tap it). The first few times it also says what happens. That way the screen stays empty.
//  * a prompt (places.js) that says where its thing is gets a label there; one that doesn't gets the strip at the bottom
//  * the car next to you, and your own when you've stopped; the cover next to you when you could use it (cover.js)
//  * hint(x, z): something to press further off, it only glows
import * as THREE from './three.js';
import { G, clamp, dist, noKeys, escapeHtml } from './game.js';
import { ico } from './icons.js';
import { U } from './render.js';
import { rayVehicle } from './weapons.js';

// prompts that want the button held down (vault consoles, loot, vents, locks, drills)
export const HOLD_RX = /hold|grabbing|clipping|syncing|holding|unscrewing|picking|drilling|together on|waiting for your crew/i;
const LEARN = 3; // so many times it explains itself
// what sort of thing it is, from what it says: the picture on it, and what it's called when it's new to you
const KINDS = [
  ['lift', /elevator|lift\b|ride (up|down)|to deck|ladder|stairs|climb/i, 'tower', 'Tap to ride'], ['shop', /shop at|browse|buy|order|for sale|residences|leasing|customs|tacos|reception|desk/i, 'store', 'Tap to look around'],
  ['talk', /talk|qubebe|marisol|jeffery|pixel|ruiz|marco/i, 'chat', 'Tap to talk'], ['bed', /sleep|couch|recliner|bunk|rest/i, 'bed', 'Tap to rest'], ['wear', /wardrobe/i, 'shirt', 'Tap to change'],
  ['door', /door|enter|go in|leave|slip inside|front/i, 'door', 'Tap to go through'], ['plan', /plan|board|screen/i, 'book', 'Tap to start'], ['food', /snack|drink|coffee|espresso|fridge/i, 'cup', 'Tap to have one'],
];
const kindOf = (t) => KINDS.find((k) => k[1].test(t)) || ['use', null, 'use', 'Tap it'];
const NOPIC = /^[^\p{L}\p{N}$"']+/u; // the little pictures in front of older lines
const _p = new THREE.Vector3(), _d = new THREE.Vector3();

// ---------------------------------------------------------------- the glow: a soft frame on a surface, or a halo behind something
function glowMat(mode) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime, uS: { value: new THREE.Vector2(1, 1) }, uK: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: mode ? 'uniform vec2 uS; varying vec2 vP; void main(){ vP = position.xy * 2.0; vec4 c = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); c.xy += position.xy * uS; gl_Position = projectionMatrix * c; }' : 'uniform vec2 uS; varying vec2 vP; void main(){ vP = position.xy * uS; gl_Position = projectionMatrix * modelViewMatrix * vec4(position.xy * uS, 0.0, 1.0); }',
    fragmentShader: `uniform float uTime; uniform vec2 uS; uniform float uK; varying vec2 vP; void main(){ float b = 0.72 + 0.28 * sin(uTime * 3.2), a;
      ${mode ? 'float r = length(vP); a = smoothstep(1.0, 0.25, r) * 0.34 + exp(-pow((r - 0.62) * 9.0, 2.0)) * 0.3; a *= smoothstep(1.0, 0.8, r);'
    : 'vec2 h = uS * 0.5 - 0.16, q = abs(vP) - h + 0.1; float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.1; a = exp(-abs(d) * 26.0) * 0.85 + exp(-abs(d) * 7.0) * 0.28 + (d < 0.0 ? 0.07 : 0.0); a *= smoothstep(0.16, 0.05, d);'}
      a = clamp(a * b * uK, 0.0, 1.0); vec3 c = mix(vec3(1.0, 0.62, 0.86), vec3(1.0, 0.95, 0.98), a); gl_FragColor = vec4(c * a, a * 0.35); }`,
  });
}

export class WorldTap {
  constructor(scene) {
    const quad = new THREE.PlaneGeometry(1, 1), mk = (mode) => { const m = new THREE.Mesh(quad, glowMat(mode)); m.visible = false; m.frustumCulled = false; m.renderOrder = 6; scene.add(m); return m; };
    this.door = mk(0); this.wall = mk(0); this.halos = [0, 1, 2, 3].map(() => mk(1)); this.hints = []; this.items = []; this.el = {};
    const hud = document.getElementById('hud'); this.root = document.createElement('div'); this.root.id = 'taps'; hud.appendChild(this.root);
    for (const k of ['prompt', 'car', 'cover']) { const e = document.createElement('div'); e.className = 'tp'; e.style.display = 'none'; this.root.appendChild(e); this.el[k] = e; this.bind(e, () => this.items.find((i) => i.k === k)); }
    this.bind(document.getElementById('prompt'), () => this.strip());
    this.key = {};
  }
  // a finger on a label (or on the strip): some things want to be held
  bind(e, get) {
    const I = () => G.input; let on = false;
    e.addEventListener('touchstart', (ev) => { ev.preventDefault(); ev.stopPropagation(); const it = get(); if (!it) return; e.classList.add('on'); if (it.hold) { on = true; I().held.use = true; I().press('use'); } else this.press(it); }, { passive: false });
    const up = () => { e.classList.remove('on'); if (on) { on = false; I().held.use = false; } }; e.addEventListener('touchend', up); e.addEventListener('touchcancel', up);
    e.addEventListener('click', () => { const it = get(); if (it && !it.hold && !G.isTouch) this.press(it); });
  }
  strip() { const p = G.places.prompt; if (p) return { k: 'prompt', fn: p.fn && (() => G.places.interact()), hold: !p.fn && HOLD_RX.test(p.text), kind: kindOf(p.text)[0] }; const P = G.player; return !P.char.vehicle && P.nearVehicle ? { k: 'car', kind: 'car', fn: () => P.beginEnter(P.nearVehicle) } : null; }
  press(it) { if (!it || !it.fn) return; const e = this.el[it.k]; if (e) { e.classList.remove('hit'); void e.offsetWidth; e.classList.add('hit'); } this.learn(it.kind); it.fn(); }
  learn(kind) { const d = G.save.data, t = d.taps || (d.taps = {}); if ((t[kind] || 0) < LEARN) { t[kind] = (t[kind] || 0) + 1; G.save.dirty(); } }
  isNew(kind) { const t = G.save.data.taps; return !t || (t[kind] || 0) < LEARN; }
  // is there a label for this one? Then the strip at the bottom stays away (ui.js)
  shows(k) { const it = this.items.find((i) => i.k === k); return !!it && it.seen; }
  hint(x, z, y) { if (this.hints.length < 3) this.hints.push([x, y === undefined ? G.player.char.y + 1.15 : y, z]); }

  // ---------------------------------------------------------------- every frame
  update() {
    const P = G.player, c = P.char, v = c.vehicle, touch = G.isTouch && !G.pad.on, L = this.items; L.length = 0;
    const off = !G.started || P.state !== 'alive' || P.cinematic || P.trans || P.activity || G.uiOpen || G.ui.dialogOpen || G.minimap.isOpen || (G.cutscene && G.cutscene.active) || G.scenes.running;
    if (!off) {
      const pr = G.places.prompt;
      if (pr && pr.at && !v && !G.moves.tip()) {
        const a = pr.at, body = !Array.isArray(a), K = kindOf(pr.text), y = c.y + 1.2;
        L.push({ k: 'prompt', kind: K[0], icon: K[2], how: K[3], text: noKeys(pr.text).replace(NOPIC, ''), hold: !pr.fn && HOLD_RX.test(pr.text), dead: !pr.fn && !HOLD_RX.test(pr.text), fn: pr.fn && (() => G.places.interact()), key: 'E', x: body ? a.x : a[0], y: body ? a.y + 2.02 : a.length > 2 ? a[1] : y, z: body ? a.z : a.length > 2 ? a[2] : a[1], body: body ? a : null });
      }
      const nv = !v && P.nearVehicle;
      if (nv && !(G.cover.on && P.aiming)) { const q = this.handle(nv); L.push({ k: 'car', kind: 'car', icon: 'car', how: nv.driver ? 'Tap to take it' : 'Tap the door to get in', text: (nv.driver ? 'Steal ' : 'Enter ') + nv.def.name, key: 'F', fn: () => P.beginEnter(nv), v: nv, ...q }); }
      else if (touch && v && v.driver === c && (v.kind === 'car' || v.kind === 'bike') && !v.def.hop && Math.abs(v.speed) < 2.5 && !P.aiming && v.grounded !== false) { const q = this.handle(v); L.push({ k: 'car', kind: 'out', icon: 'out', how: 'Tap the door to get out', text: 'Get out', key: 'F', fn: () => G.input.press('enter'), v, ...q }); }
      const cv = G.cover.near; if (cv && !nv || cv && G.cover.lesson) { const s = G.cover.spot(cv); L.push({ k: 'cover', kind: 'cover', icon: 'shield', how: 'Tap to hide behind it', text: 'Take cover', key: 'Z', fn: () => G.cover.go(G.cover.near), o: cv, ...s }); }
    }
    this.glow(L, touch); this.labels(L, touch); this.hints.length = 0;
  }
  // where the handle is: the driver's door, or the seat of a bike
  handle(v) {
    const d = v.def, c = Math.cos(v.yaw), s = Math.sin(v.yaw), car = v.kind === 'car' && !d.open, ox = car ? d.wid / 2 : 0, oz = car && d.seat ? d.seat[2] : 0, y = v.y + (car ? 0.82 : v.kind === 'bike' ? 0.95 : 1.3);
    return { x: v.x + ox * c + oz * s, y, z: v.z - ox * s + oz * c, car };
  }

  glow(L, touch) {
    this.door.visible = this.wall.visible = false; let h = 0; const hal = (x, y, z, w, t, k) => { const m = this.halos[h++]; if (!m) return; m.visible = true; m.position.set(x, y, z); m.material.uniforms.uS.value.set(w, t); m.material.uniforms.uK.value = k; };
    for (const it of L) {
      const k = (this.isNew(it.kind) ? 1.15 : 0.72) * (touch ? 1.1 : 0.85);
      if (it.k === 'car') {
        if (it.car) { const v = it.v, m = this.door; m.visible = true; m.position.set(it.x + Math.cos(v.yaw) * 0.035, it.y - 0.02, it.z - Math.sin(v.yaw) * 0.035); m.rotation.set(0, v.yaw + Math.PI / 2, 0); m.material.uniforms.uS.value.set(1.42, 1.12); m.material.uniforms.uK.value = k; }
        else hal(it.x, it.y - 0.2, it.z, 1.7, 1.5, k);
      } else if (it.k === 'cover') {
        const o = it.o, c = G.player.char, w = Math.min(o.half * 2, 2.6), hh = clamp(o.top - c.y, 0.7, 1.7), tx = o.nz, tz = -o.nx, s = clamp((c.x - o.cx) * tx + (c.z - o.cz) * tz, -(o.half - w / 2), o.half - w / 2), m = this.wall;
        m.visible = true; m.position.set(o.cx + tx * s + o.nx * 0.03, c.y + hh / 2 + 0.05, o.cz + tz * s + o.nz * 0.03); m.rotation.set(0, Math.atan2(o.nx, o.nz), 0); m.material.uniforms.uS.value.set(w + 0.2, hh + 0.12); m.material.uniforms.uK.value = k * 0.8;
      } else if (it.body) { // somebody: a halo round them, a step behind
        const b = it.body, cam = G.camera.position, dx = b.x - cam.x, dz = b.z - cam.z, l = Math.hypot(dx, dz) || 1; hal(b.x + dx / l * 0.4, b.y + 1.0, b.z + dz / l * 0.4, 1.7, 2.9, k);
      } else hal(it.x, it.y - 0.05, it.z, 1.35, 1.35, k);
    }
    for (const q of this.hints) hal(q[0], q[1], q[2], 1.3, 1.3, 0.5);
    for (; h < this.halos.length; h++) this.halos[h].visible = false;
  }

  labels(L, touch) {
    const W = innerWidth, H = innerHeight, u = G.input.touch.u || 1, cam = G.camera; let ny = 1e9;
    for (const k in this.el) if (!L.some((i) => i.k === k)) { if (this.key[k]) { this.key[k] = ''; this.el[k].style.display = 'none'; } }
    for (const it of L) {
      const e = this.el[it.k], fresh = this.isNew(it.kind); _p.set(it.x, it.y, it.z).project(cam); if (_p.z > 1 || _p.z < -1) it.how = 'It\'s behind you. Tap here'; let x = (_p.x * 0.5 + 0.5) * W, y = (-_p.y * 0.5 + 0.5) * H; const back = _p.z > 1 || _p.z < -1;
      it.seen = !back && x > -40 && x < W + 40 && y > -60 && y < H + 60 || touch && it.k !== 'prompt';
      if (!it.seen) { if (this.key[it.k]) { this.key[it.k] = ''; e.style.display = 'none'; } continue; }
      if (back) { x = W / 2; y = H * 0.62; }
      const top = 66, low = 104 * (touch ? u : 1); x = clamp(x, 46, W - 60); y = clamp(y, top, H - low);
      if (touch && x > W - 210 * u && y > H - 230 * u) x = W - 210 * u - 20; // (not under your thumb)
      if (Math.abs(y - ny) < 58 && Math.abs(x - this.nx) < 190) y = ny - 60; ny = y; this.nx = x; it.sx = x; it.sy = y;
      // a car or a wall you've tapped a few times: just the ring. A prompt always says what it does
      const mini = touch && !fresh && it.k !== 'prompt', key = [it.text, it.how, touch, mini, fresh, it.hold, it.dead, G.pad.on && G.pad.kind].join('|');
      if (key !== this.key[it.k]) {
        this.key[it.k] = key; e.style.display = 'flex'; e.className = `tp${mini ? ' mini' : ''}${fresh ? ' new' : ''}${touch ? ' tch' : ''}${it.hold ? ' hold' : ''}${it.dead ? ' dead' : ''}`;
        const face = touch ? ico(it.dead ? 'lock' : it.icon) : it.dead ? ico('lock') : G.pad.on ? G.pad.key(it.key) : it.key;
        e.innerHTML = `<i class="tp-r"><span>${face}</span></i>${mini ? '' : `<span class="tp-t"><b>${escapeHtml(it.text)}</b>${fresh && touch && !it.dead ? `<small>${it.hold ? 'Hold it down' : it.how}</small>` : ''}</span>`}`;
      }
      e.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    }
  }

  // ---------------------------------------------------------------- a tap on the world (touch.js). True: it did something
  tap(x, y) {
    const P = G.player, c = P.char, v = c.vehicle; let best = null, bd = 62;
    for (const it of this.items) { if (it.sx === undefined || !it.fn || it.hold) continue; const d = Math.hypot(it.sx - x, it.sy - y); if (d < bd) { bd = d; best = it; } }
    if (best) { this.press(best); return true; }
    if (P.state !== 'alive' || P.trans || P.limited || G.uiOpen || P.cinematic) return false;
    // what's under your finger
    const cam = G.camera, o = cam.position; _d.set(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2, 0.5).unproject(cam).sub(o).normalize(); const wall = G.city.raycast(o.x, o.y, o.z, _d.x, _d.y, _d.z, 40); let hit = null, ht = wall + 0.4;
    for (const q of G.vehicles.list) { if (q.destroyed || Math.abs(q.x - c.x) > 16 || Math.abs(q.z - c.z) > 16) continue; const t = rayVehicle(o.x, o.y, o.z, _d.x, _d.y, _d.z, q); if (t < ht) { ht = t; hit = q; } }
    if (hit && v) { // your own car: once when you've stopped, twice when you're moving
      const now = performance.now(), dbl = now - (this.tapT || 0) < 420; this.tapT = now; if (hit !== v || v.driver !== c || !(v.kind === 'car' || v.kind === 'bike') || (Math.abs(v.speed) > 4 && !dbl)) return false;
      this.learn('out'); G.input.press('enter'); return true;
    }
    if (hit && P.canEnter(hit) && dist(hit.x, hit.z, c.x, c.z) < hit.def.len / 2 + 5) { this.learn('car'); P.beginEnter(hit); return true; }
    if (!v && !hit && wall < 39 && G.cover.free()) {
      const hx = o.x + _d.x * wall, hz = o.z + _d.z * wall, dx = hx - c.x, dz = hz - c.z, d = Math.hypot(dx, dz); if (d > 4.4) return false;
      const f = G.cover.find(c.x, c.y, c.z, dx / (d || 1), dz / (d || 1), 3.6); if (!f || !G.cover.wanted() && f.top - c.y > 1.42) return false; // (every wall of every house isn't cover, unless you need it)
      const px = clamp((hx - f.cx) * f.nz - (hz - f.cz) * f.nx, -f.half, f.half), at = Math.hypot(hx - f.cx - f.nz * px, hz - f.cz + f.nx * px); if (at > 0.9) return false;
      this.learn('cover'); return G.cover.go(f);
    }
    return false;
  }
}
