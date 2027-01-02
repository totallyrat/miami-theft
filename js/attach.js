// Your guns' attachments, wherever you are: pick a gun twice in a row (its number, a double click, a double tap) and the
// toolbar moves up; what you own for that gun comes in under it, to put on and take off. And what the fitted ones show you
// every frame: the laser, the heat sensor, the tracking sight. What there is and what it does: attachkit.js
import * as THREE from './three.js';
import { G, bus, clamp, angDiff, dist } from './game.js';
import { fillPics } from './goods.js';
import { PI } from './phoneui.js';
import { ATT, attOf, attOn, ownsAtt, fitsOn, gunOf, isGun, calm, owned } from './attachkit.js';

// ---------------------------------------------------------------- the bar, and everything that happens every frame
const V = new THREE.Vector3(), HEAT = 40, KBD = (i) => (i + 1) % 10;
const glow = () => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#fff'); g.addColorStop(0.35, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); };
export class Attach {
  constructor(scene) {
    this.scene = scene; this.open = false; this.tapId = null; this.tapT = -9999; this.idle = 0; this.key = ''; this.lock = null; this.turn = [];
    const hud = document.getElementById('hud'), add = (id) => { const e = document.createElement('div'); e.id = id; hud.appendChild(e); return e; };
    this.el = add('attbar'); this.ring = add('lockon'); this.glass = document.createElement('div'); this.glass.id = 'scope'; hud.insertBefore(this.glass, hud.firstChild);
    this.el.addEventListener('click', (e) => { const b = e.target.closest('[data-at]'); if (b) this.tap(b.dataset.at); });
    this.el.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
    bus.on('invChanged', () => { this.key = ''; if (this.open) this.draw(); });
    // a quiet shot right next to somebody: they don't know what it was, but they look
    bus.on('gunshot', (who, x, z, w, quiet) => { if (quiet && who && who.isPlayer) for (const c of G.npc.chars) if (Math.abs(c.y - who.y) < 2 && dist(c.x, c.z, x, z) < 6 && calm(c)) this.turn.push({ c, x, z, t: 1.3 }); });
  }
  get gun() { const P = G.player, id = P && P.equipped; return isGun(id) ? gunOf(id) : null; }
  isGun(id) { return isGun(id); }

  // ------------------------------------------------------------ open it, close it
  // a gun was picked: the second time in a row opens (or closes) this. True if it did
  again(id) { const n = performance.now(), two = this.tapId === id && n - this.tapT < 420; this.tapId = id; this.tapT = two ? -9999 : n; if (two) this.toggle(id); return two; }
  toggle(id) { this.tapT = -9999; if (this.open && (!id || id === G.player.equipped)) this.close(); else this.show(id); }
  show(id) {
    const P = G.player; if (!P || P.state !== 'alive' || P.limited || G.uiOpen) return;
    if (id && id !== P.equipped && P.hasWeapon(id)) { if (P.vehicle || G.ride && G.ride.active) P.equipInCar(id); else P.equip(id); }
    if (!this.gun) { G.ui.toast('Take out a gun first', 1800); return; }
    if (G.social) G.social.close(); this.open = true; this.idle = 0; this.key = ''; document.body.classList.add('attach'); bus.emit('sound', 'ui'); this.draw();
  }
  close() { if (!this.open) return; this.open = false; document.body.classList.remove('attach'); bus.emit('sound', 'ui'); }
  mine() { const id = G.player.equipped; return fitsOn(id).filter((a) => ownsAtt(id, a.id)); }
  draw() {
    const id = G.player.equipped, g = this.gun; if (!this.open || !g) return;
    const L = this.mine(), key = id + L.map((a) => a.id + attOn(id, a.id)).join(); if (key === this.key) return; this.key = key;
    const on = L.filter((a) => attOn(id, a.id)), say = on.length ? on.map((a) => (a.id === 'mag' ? `${g.mag} rounds` : a.say)).join(' · ') : L.length ? 'Nothing fitted' : 'No attachments for this one yet'; let was = L.length ? L[0].slot : '';
    this.el.innerHTML = `<div class="so-w"><span><b>${g.name}</b><small>${say}</small></span><button class="so-x" data-at="x" aria-label="Close"${G.isTouch ? '' : ' title="Esc"'}>${PI.x}</button></div>
      <div class="so-g">${L.map((a, i) => { const gap = a.slot !== was; was = a.slot; const o = attOn(id, a.id); return `<button data-at="${a.id}" class="at${o ? ' on' : ''}${gap ? ' gap' : ''}" aria-pressed="${o}"><kbd>${KBD(i)}</kbd><img data-pic="att:${id}:${a.id}" alt=""><span>${a.short || a.name}</span></button>`; }).join('')}${L.length < fitsOn(id).length ? `<button data-at="shop" class="shop${L.length ? ' gap' : ''}"><kbd>${KBD(L.length)}</kbd>${PI.pin}<span>${L.length ? 'More' : 'Gun store'}</span></button>` : ''}</div>`;
    fillPics(this.el);
  }
  digit(n) { const L = this.mine(); if (L[n]) this.tap(L[n].id); else if (n === L.length) this.tap('shop'); }
  tap(k) {
    this.idle = 0; if (k === 'x') { this.close(); return; }
    if (k === 'shop') { const c = G.player.char; let s = null, sd = 1e9; for (const p of G.map.pois) if (p.sub === 'ammo') { const d = dist(p.x, p.z, c.x, c.z); if (d < sd) { sd = d; s = p; } } if (s) { G.minimap.setRoute(s.x, s.z, 'Gun store', true); G.ui.toast(`The nearest gun store is ${Math.round(sd / 10) * 10} m away. It's on your map`, 3600); } this.close(); return; }
    if (attOf(k)) this.set(G.player.equipped, k, !attOn(G.player.equipped, k));
  }
  // on or off. One per place: what was there comes off
  set(wid, id, on) {
    const P = G.player, S = owned(), a = S[wid], ws = P.inv().weapons[wid]; if (!a || a[id] === undefined) return;
    if (on) for (const q of ATT) if (q.slot === attOf(id).slot && a[q.id] === 1) a[q.id] = 0; a[id] = on ? 1 : 0;
    const cap = gunOf(wid).mag; if (ws && ws.mag > cap) { ws.reserve += ws.mag - cap; ws.mag = cap; } // (the rounds that don't fit any more go in your pocket)
    bus.emit('sound', attOf(id).slot === 'mag' || attOf(id).slot === 'rnd' ? (on ? 'magin' : 'magout') : on ? 'slide' : 'cloth'); G.pad.shake(0.15, 0.6, 0.06);
    if (P.equipped === wid) { P.fireCd = Math.max(P.fireCd || 0, 0.35); P.reloadT = 0; if (on && attOf(id).slot === 'mag') P.startReload(); }
    bus.emit('invChanged'); G.save.dirty();
  }
  // bought: yours for this gun, and on it
  give(wid, id) { const S = owned(); (S[wid] || (S[wid] = {}))[id] = 0; this.set(wid, id, true); }

  // ------------------------------------------------------------ every frame
  update(dt) {
    const P = G.player; if (this.open) {
      this.idle += dt; if (!this.gun || P.state !== 'alive' || P.limited || G.uiOpen || G.cutscene && G.cutscene.active || this.idle > 12 || P.aiming && this.idle > 0.4 && !G.isTouch) this.close(); else if (!this.key) this.draw();
    }
    for (let i = this.turn.length - 1; i >= 0; i--) { const q = this.turn[i], c = q.c; q.t -= dt; if (q.t <= 0 || c.dead || c.removed || c.choked || c.pose.aim) { this.turn.splice(i, 1); continue; } c.vx *= 0.5; c.vz *= 0.5; c.yaw += angDiff(Math.atan2(q.x - c.x, q.z - c.z), c.yaw) * Math.min(1, dt * 7); }
  }
  // after the camera: what the gun itself shows you
  late() {
    const P = G.player, c = P.char, g = P.state === 'alive' && !c.swimming ? this.gun : null, out = !!g && c.weapon === g.id, aim = out && P.aiming && !P.cinematic;
    const z = aim && !c.vehicle && g.zoom > 1 && G.camera.fov < 40; if (z !== this.zoomed) { this.zoomed = z; document.body.classList.toggle('scoped', z); }
    this.beam(aim && g.laser, g); this.heat(out && g.sens && !P.cinematic); this.target(aim && g.track, g);
  }
  // the laser: from the gun to the first thing in the way
  beam(on, g) {
    if (!on) { if (this.line) this.line.visible = this.spot.visible = false; return; }
    if (!this.line) {
      const geo = new THREE.BufferGeometry(), sp = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3)); geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array([1, 0.1, 0.16, 0.25, 0.02, 0.04]), 3)); sp.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3));
      this.line = new THREE.Line(geo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false })); this.tex = this.tex || glow();
      this.spot = new THREE.Points(sp, new THREE.PointsMaterial({ color: 0xff2a3a, map: this.tex, size: 15, sizeAttenuation: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); for (const m of [this.line, this.spot]) { m.frustumCulled = false; m.renderOrder = 7; this.scene.add(m); }
    }
    const P = G.player, c = P.char, d = P.aimDir; G.renderers.chars.handPos(c, V); const q = P.aimAt && Math.hypot(P.aimAt[0] - V.x, P.aimAt[1] - V.y, P.aimAt[2] - V.z); let dx = d.x, dy = d.y, dz = d.z; if (q > 2.5) { dx = (P.aimAt[0] - V.x) / q; dy = (P.aimAt[1] - V.y) / q; dz = (P.aimAt[2] - V.z) / q; }
    const t = Math.max(0.1, G.weapons.trace(V.x, V.y, V.z, dx, dy, dz, g.range, c).t - 0.05), a = this.line.geometry.attributes.position, s = this.spot.geometry.attributes.position; a.setXYZ(0, V.x, V.y - 0.02, V.z); a.setXYZ(1, V.x + dx * t, V.y + dy * t, V.z + dz * t); s.setXYZ(0, V.x + dx * t, V.y + dy * t, V.z + dz * t); a.needsUpdate = s.needsUpdate = true; this.line.visible = true; this.spot.visible = t < g.range - 0.2;
  }
  // the heat sensor: three soft spots for everybody near you, drawn over the walls
  heat(on) {
    if (!on) { if (this.pts) this.pts.visible = false; return; }
    if (!this.pts) {
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(HEAT * 9), 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(HEAT * 12), 4).setUsage(THREE.DynamicDrawUsage)); this.tex = this.tex || glow();
      this.pts = new THREE.Points(geo, new THREE.PointsMaterial({ map: this.tex, vertexColors: true, size: 0.8, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false, fog: false })); this.pts.frustumCulled = false; this.pts.renderOrder = 30; this.scene.add(this.pts);
    }
    const c = G.player.char, p = this.pts.geometry.attributes.position, q = this.pts.geometry.attributes.color, pulse = 0.85 + Math.sin(G.t * 4) * 0.15; let n = 0;
    for (const o of G.allChars()) {
      if (o === c || o.dead || o.hidden || n >= HEAT) continue; const d = Math.hypot(o.x - c.x, o.y - c.y, o.z - c.z); if (d > 30) continue;
      const k = pulse * Math.min(1, (30 - d) / 6), foe = o.isCop || !G.hurt.civ(o) && !o.friendly, lie = o.pose.state === 'ragdoll', low = (o.pose.sneak || 0) * 0.4, sit = o.vehicle || o.pose.state === 'sit' ? 0.5 : 0;
      for (const [h, w] of [[1.62, 0.7], [1.2, 1], [0.72, 0.8]]) { const i = n * 3 + (h > 1.5 ? 0 : h > 1 ? 1 : 2); p.setXYZ(i, o.x, o.y + (lie ? 0.3 : Math.max(0.35, h - low - sit * (h > 1 ? 0.35 : 0))), o.z); q.setXYZW(i, foe ? 1 : 0.05, foe ? 0.16 : 0.62, foe ? 0.06 : 1, w * k); }
      n++;
    }
    this.pts.visible = n > 0; this.pts.geometry.setDrawRange(0, n * 3); p.needsUpdate = q.needsUpdate = true;
  }
  // the tracking sight: the vehicle closest to the middle of the screen
  target(on, g) {
    let best = null; const cam = G.camera, P = G.player;
    if (on && !(P.reloadT > 0)) {
      cam.getWorldDirection(V); const dx = V.x, dy = V.y, dz = V.z; let bs = 0.975;
      for (const v of G.vehicles.list) { if (v.destroyed || v.removed || v === P.vehicle || v.parked && !v.driver) continue; const x = v.x - cam.position.x, y = v.y + 1 - cam.position.y, z = v.z - cam.position.z, d = Math.hypot(x, y, z); if (d < 9 || d > g.range * 1.3) continue; const s = (x * dx + y * dy + z * dz) / d; if (s > bs && G.city.raycast(cam.position.x, cam.position.y, cam.position.z, x / d, y / d, z / d, d) > d - 3) { bs = s; best = v; } }
    }
    if (best && best !== this.lock) { bus.emit('sound', 'click'); G.pad.shake(0, 0.5, 0.04); } this.lock = best; const r = this.ring.style; if (!best) { if (r.display !== 'none') r.display = 'none'; return; }
    V.set(best.x, best.y + 1, best.z).project(cam); r.display = 'block'; r.transform = `translate(${((V.x + 1) / 2 * innerWidth).toFixed(1)}px, ${((1 - V.y) / 2 * innerHeight).toFixed(1)}px)`;
  }
  // what the cops and the rest of the street can't have noticed, they don't report. Did anybody see this?
  seen(c) {
    for (const o of G.npc.chars) {
      if (o === c || o.dead || o.hidden || o.pose.state === 'ragdoll') continue; const d = dist(o.x, o.z, c.x, c.z); if (d > (o.isCop ? 34 : 18) || Math.abs(o.y - c.y) > 4) continue;
      if (!o.isCop && Math.abs(angDiff(Math.atan2(c.x - o.x, c.z - o.z), o.yaw)) > 1.9 && d > 6) continue; // (behind their back)
      const l = d || 1; if (G.city.raycast(o.x, o.y + 1.5, o.z, (c.x - o.x) / l, 0, (c.z - o.z) / l, l) >= l - 0.6) return true;
    }
    return false;
  }
  // how far the scope on this gun zooms in
  get zoom() { const g = this.gun; return g && g.zoom > 1 ? clamp(g.zoom, 1, 6) : 1; }
}
