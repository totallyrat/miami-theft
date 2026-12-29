// The two panels beside a vault door (Casino Heist, Government Raid), made so you can't miss how they work:
//  * a number on each panel and a strip of light on the floor from there to the door. A panel that's held fills its strip;
//    when both strips reach the door, it opens
//  * on your own you carry a relay: clip it on one panel and it holds that one for RELAY seconds. You see it sitting there,
//    and the other strip runs to the panel you have to hold next
//  * once the door is open the strips run back out: it has to be shut again before the time is up
//  * a card on the screen with panel 1, the door and panel 2 that always says the next step
import * as THREE from './three.js';
import { G, bus, clamp, dist, noKeys, escapeHtml } from './game.js';
import { GeoBuilder, F } from './models.js';
import { MAT, U } from './render.js';
import * as FN from './furniture.js';
import { ico } from './icons.js';

export const RELAY = 15; // seconds the relay holds a panel (15 to 18 m to the other one, and running gets you noticed)
const GREEN = '#3dff8b', AMBER = '#ffcf5c', PINK = '#ff4fa8', RED = '#ff4d5e';
const inR = (r, x, z) => !!r && x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1;
const mmss = (s) => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

// nobody there to hold the other one: just you, friends who aren't in the job, or a crew that's down
export const alone = (J) => J.crew === 'solo' || (J.crew === 'online' && !J.mates.size) || (J.crew === 'bots' && !J.bots.some((b) => b.picked && b.char && !b.char.dead));
export const relayOn = (J) => !!J.relay && J.t - J.relay.t < RELAY;
export const front = (pts) => pts.antechamber || (pts.secure && pts.secure[1]); // the room in front of the vault

function stripMat() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime, uLen: { value: 7 }, uFlip: { value: 0 }, uFill: { value: 0 }, uFlow: { value: 1 }, uK: { value: 0 }, uCol: { value: new THREE.Color(AMBER) } }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xy + 0.5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    // x: 0 at the panel, 1 at the door. Rails along the sides, arrows running one way or the other, light up to uFill
    fragmentShader: `uniform float uTime, uLen, uFlip, uFill, uFlow, uK; uniform vec3 uCol; varying vec2 vP; void main(){ float x = mix(vP.x, 1.0 - vP.x, uFlip), y = abs(vP.y - 0.5) * 2.0, m = x * uLen;
      float rail = smoothstep(0.80, 0.86, y) * smoothstep(1.0, 0.95, y); float q = fract((m + y * 0.34 * sign(uFlow)) / 0.62 - uTime * uFlow); float chev = smoothstep(0.0, 0.08, q) * smoothstep(0.42, 0.34, q) * smoothstep(0.78, 0.70, y);
      float lit = step(x, uFill) * smoothstep(0.80, 0.70, y); float head = uFill > 0.001 && uFill < 0.999 ? exp(-abs(x - uFill) * uLen * 5.0) : 0.0;
      float a = clamp((rail * 0.9 + max(chev * abs(sign(uFlow)), lit) + head * 0.8) * uK, 0.0, 1.0), dark = 0.72 * smoothstep(1.0, 0.96, y) * min(1.0, uK * 1.6); gl_FragColor = vec4(mix(uCol, vec3(1.0), head * 0.6 + lit * 0.1) * a * 1.15, max(a, dark)); }` // (a dark runner under it: the floors are bright),
  });
}

export class VaultPanels {
  constructor(scene) {
    this.scene = scene; this.root = null; this.on = false; this.kind = null; this.sh = [{ f: 0 }, { f: 0 }]; this.tickT = 0; this.warnT = 0; this.key = ''; this.said = {};
    this.card = document.createElement('div'); this.card.id = 'duo'; document.getElementById('hud').appendChild(this.card);
  }
  build() {
    const g = this.root = new THREE.Group(), quad = new THREE.PlaneGeometry(1, 1);
    // a small number on the front of each panel (the card and the texts say "panel 1" and "panel 2")
    this.plates = [0, 1].map((i) => {
      const cv = document.createElement('canvas'); cv.width = cv.height = 128; const c = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv); tex.anisotropy = 4; c.fillStyle = '#120a1c'; c.fillRect(0, 0, 128, 128); c.strokeStyle = AMBER; c.lineWidth = 7; c.strokeRect(6, 6, 116, 116);
      c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 92px Oswald, sans-serif'; c.fillText(String(i + 1), 64, 70); const m = new THREE.Mesh(quad, new THREE.MeshBasicMaterial({ map: tex })); m.scale.set(0.3, 0.3, 1); g.add(m); return m;
    });
    this.strips = [0, 1].map((i) => { const m = new THREE.Mesh(quad, stripMat()); m.rotation.x = -Math.PI / 2; m.renderOrder = 6; m.material.uniforms.uFlip.value = i; g.add(m); return m; });
    // the relay: a yellow box with two clamps, an aerial and a cable down into the panel
    const r = new GeoBuilder(); FN.rbox(r, -0.2, 0, -0.12, 0.2, 0.16, 0.12, 0.03, 0xf2b51d); r.boxMM(-0.15, 0.161, -0.08, 0.15, 0.166, 0.08, 0x17121e); for (const s of [-1, 1]) { r.boxMM(s * 0.23 - 0.03, -0.06, -0.05, s * 0.23 + 0.03, 0.12, 0.05, 0x2a2d33, F.METAL); r.cyl(s * 0.23, 0.12, 0, 0.022, 0.05, 10, 0xc3c8ce, F.METAL); } r.cyl(0.14, 0.16, -0.08, 0.011, 0.34, 8, 0x2a2d33); r.boxMM(-0.03, -0.24, 0.115, 0.03, 0.05, 0.135, 0x2a2d33);
    this.relay = new THREE.Mesh(r.build(), MAT.lite); const l = new GeoBuilder(); l.sphere(0.14, 0.52, -0.08, 0.04, 0.04, 0.04, 12, 8, 0x3dff8b, F.EMIT); l.boxMM(-0.13, 0.168, -0.06, 0.07, 0.172, 0.06, 0x3dff8b, F.EMIT); this.lamp = new THREE.Mesh(l.build(), MAT.lite); this.relay.add(this.lamp); g.add(this.relay);
    this.scene.add(g);
  }
  place(pts) {
    const D = pts.vaultDoor; pts.consoles.forEach(([x, z], i) => {
      this.plates[i].position.set(x, 0.79, z - 0.885);
      const len = Math.abs(D.x - x), s = this.strips[i]; s.position.set((D.x + x) / 2, 0.062, z + 0.5); s.scale.set(len, 0.7, 1); s.material.uniforms.uLen.value = len; // (in front of the round door's rail)
    });
  }

  // ---------------------------------------------------------------- what's going on: one look at the job says it all
  state(H, J, pts) {
    const c = G.player.char, now = Date.now(), me = now - (J.holdAt || 0) < 180 ? J.holdI : -1, solo = alone(J), S = { k: 'idle', a: [['hold'], ['hold']], f: [0, 0], fl: [1, 1], left: 0, t: '', s: '' }, E = noKeys('Hold E');
    if (J.vault === 'open') {
      if (H.site().vaultDoor.busy) return Object.assign(S, { k: 'opening', a: [['held'], ['held']], f: [1, 1], t: 'The vault is opening', s: J.loud ? 'Get in, take what you can, then shut it again' : 'Go in, take what you can, then shut it again' });
      const cap = J.bag >= H.bagCap(), more = pts.loot.some((t) => !J.looted.has(t.i)), inside = inR(pts.vaultRoom, c.x, c.z), full = cap || !more, went = !inside && H.canShut(), first = !J.wasIn || (!J.took && more), k = H.job.shutK || 0, who = went && H.anyoneInVault(), q = J.vaultT < 30;
      Object.assign(S, { k: 'shut', left: J.vaultT, hot: q, fl: [k > 0 ? 1 : -1, k > 0 ? 1 : -1], f: [k, k], go: went, a: [['shut'], ['shut']] });
      if (k > 0) { S.t = 'Keep holding'; S.s = 'The door is about to shut'; return S; }
      S.t = first ? 'Take something, then shut the door' : full && inside ? 'Walk out and shut the door' : 'Shut the door before the time is up';
      S.s = first ? (J.loud ? 'If it is still open when the time is up, SWAT comes down' : 'If it is still open when the time is up, the alarm goes off') : went ? (who ? `${who} is still inside. Everybody out first` : `${E} at the door, or at either panel`) : full ? (cap ? 'Your bag is full' : 'There is nothing left to take') : J.loud ? 'Bag what you can. A shut door keeps SWAT away' : 'Bag what you can. If it is still open then, the alarm goes off';
      return S;
    }
    if (J.vault !== 'closed') { S.k = J.vault; S.a = J.vault === 'late' ? [['late'], ['late']] : [['done'], ['done']]; S.f = J.vault === 'late' ? [0, 0] : [1, 1]; return S; }
    if (solo) {
      if (relayOn(J)) {
        const r = J.relay.i, o = 1 - r, sy = clamp(J.sync / 0.8, 0, 1); S.k = me === o ? 'sync' : 'go'; S.left = RELAY - (J.t - J.relay.t); S.hot = S.left < 5; S.a[r] = ['relay']; S.a[o] = [me === o ? 'held' : 'now']; S.f[r] = 1; S.f[o] = me === o ? sy : 0; S.fl[o] = me === o ? 1 : -1; S.to = o;
        S.t = me === o ? 'Keep holding' : `Now go and hold panel ${o + 1}`; S.s = me === o ? 'Both panels are held. The door is opening' : `The relay holds panel ${r + 1} for you until the time runs out`; return S;
      }
      const lost = J.relay && J.t - J.relay.t < RELAY + 9;
      if (me >= 0) { S.k = 'clip'; S.a[me] = ['clip']; S.f[me] = clamp((J.clipT || 0) / 1.2, 0, 1); S.t = 'Clipping the relay on'; S.s = `Keep holding. Then go straight to panel ${2 - me}`; return S; }
      S.t = lost ? 'The relay ran out' : 'Both panels have to be held together'; S.s = lost ? 'Clip it on again, then go straight to the other panel' : `You have a relay for that. ${E} at one panel to clip it on, then hold the other one`; S.k = lost ? 'lost' : 'idle'; return S;
    }
    // with a crew: who's on which panel right now
    const names = [null, null];
    if (J.crew === 'bots') { for (const b of J.bots) if (b.picked && b.char && !b.char.dead) pts.consoles.forEach((q, i) => { if (dist(b.char.x, b.char.z, q[0], q[1]) < 1.2) names[i] = b.m.name; }); }
    else for (const i of [0, 1]) if (now - J.remoteHold[i] < 700) names[i] = J.mates.get(J.holdBy && J.holdBy[i]) || 'Your partner';
    const bot = J.crew === 'bots' && J.bots.find((b) => b.picked && b.char && !b.char.dead), need = J.crew === 'bots' ? 3 : 0.4;
    for (const i of [0, 1]) if (i === me || names[i]) { S.a[i] = ['held']; S.f[i] = i === me && J.sync > 0 || me >= 0 && names[i] ? clamp(J.sync / need, 0.15, 1) : 0.5; }
    const at = names[0] ? 0 : names[1] ? 1 : -1;
    if (me >= 0) { const o = 1 - me; S.k = names[o] ? 'sync' : 'wait'; if (!names[o]) { S.a[o] = ['now']; S.fl[o] = -1; } S.t = names[o] ? 'Keep holding' : `Holding panel ${me + 1}`; S.s = names[o] ? 'Both panels are held. The door is opening' : bot ? `${bot.m.name} is on the way to panel ${o + 1}` : `Somebody has to hold panel ${o + 1} at the same time`; }
    else if (at >= 0) { const o = 1 - at; S.k = 'go'; S.a[o] = ['now']; S.fl[o] = -1; S.t = `Now go and hold panel ${o + 1}`; S.s = `${names[at]} is at panel ${at + 1}. Both have to be held together`; }
    else { S.t = 'Both panels have to be held together'; S.s = bot ? `${E} at one panel. ${bot.m.name} takes the other one` : `One of you at each panel, then ${E.replace('H', 'h')} at the same time`; }
    return S;
  }

  // ---------------------------------------------------------------- every frame
  update(dt, H) {
    const J = H.job, on = !!J && H.isHeist(J) && !!H.level && H.level === H.vaultId();
    if (!on) { if (this.on) { this.on = false; this.root.visible = false; } this.show(null); if (!J) { this.kind = null; this.said = {}; } else this.away(dt, H, J); return; }
    if (!this.root) this.build(); const pts = H.lvl(H.level).pts; if (this.kind !== H.level) { this.kind = H.level; this.place(pts); } this.on = this.root.visible = true;
    const c = G.player.char, S = this.state(H, J, pts), shut = S.k === 'shut', near = inR(front(pts), c.x, c.z);
    // the strips
    for (const i of [0, 1]) {
      const u = this.strips[i].material.uniforms, st = S.a[i][0], h = this.sh[i], col = st === 'relay' || st === 'held' || st === 'done' || st === 'clip' ? GREEN : st === 'now' ? PINK : shut ? (S.hot ? RED : S.go ? PINK : AMBER) : st === 'late' ? RED : AMBER;
      h.f += (S.f[i] - h.f) * Math.min(1, dt * (S.f[i] < h.f ? 7 : 14)); u.uFill.value = h.f < 0.004 ? 0 : h.f; u.uCol.value.set(col); u.uFlow.value = st === 'relay' || st === 'done' || st === 'late' ? 0 : S.fl[i] * (st === 'now' || S.go ? 1.7 : 0.7);
      const k = st === 'now' || S.go ? 1 : S.k === 'done' ? 0.45 : st === 'late' ? 0.3 : shut ? 0.5 : S.k === 'go' || S.k === 'clip' || S.k === 'sync' ? 0.9 : 0.72; u.uK.value += (k - u.uK.value) * Math.min(1, dt * 6);
    }
    // the relay, on the panel it's clipped to
    const R = alone(J) && J.vault === 'closed' && relayOn(J) ? J.relay : null; this.relay.visible = !!R;
    if (R) { const q = pts.consoles[R.i], a = J.t - R.t, d = Math.max(0, 0.18 - a) * 1.6; this.relay.position.set(q[0], 1.27 + d, q[1] - 1.12); this.relay.rotation.set(0.28, 0, 0); this.lamp.visible = Math.sin(a * (S.hot ? 26 : 11)) > -0.2; }
    // it ticks, faster towards the end
    if (S.k === 'go' && S.left > 0) { if ((this.tickT -= dt) <= 0) { this.tickT = S.hot ? 0.33 : 1; bus.emit('sound', S.hot ? 'ping' : 'click'); G.pad.shake(S.hot ? 0.35 : 0.12, 0.2, 0.05); } } else if (shut && S.left < 10) { if ((this.tickT -= dt) <= 0) { this.tickT = 1; bus.emit('sound', 'ping'); G.pad.shake(0.3, 0.3, 0.06); } } else this.tickT = 0;
    if (shut) this.warn(H, J, near || inR(pts.vaultRoom, c.x, c.z), dt);
    this.show(shut || ((J.vault === 'closed' || S.k === 'opening') && near) ? S : null);
  }
  // you've walked off and it's still open
  away(dt, H, J) { if (J.vault === 'open' && H.isHeist(J)) this.warn(H, J, false, dt); }
  warn(H, J, there, dt) {
    const w = this.said; if (J.vaultT <= 30 && !w.half) { w.half = true; if (J.vaultT > 5) { G.ui.bigText('30 SECONDS', '#ff3b3b', J.loud ? 'Shut the vault door, or SWAT comes down' : 'Shut the vault door, or the alarm goes off'); bus.emit('sound', 'ping'); } }
    this.warnT -= dt; if (there || this.warnT > 0 || H.anyoneInVault()) return; this.warnT = 14; if (J.vaultT > 3) G.ui.bigText('THE VAULT IS STILL OPEN', '#ff3b3b', `Go back and shut the door. ${mmss(J.vaultT)} left`); bus.emit('sound', 'ping');
  }

  // ---------------------------------------------------------------- the card: 1, the door, 2, and what to do
  show(S) {
    const e = this.card; if (!S) { if (this.key) { this.key = ''; e.style.display = 'none'; document.body.classList.remove('duo'); } return; }
    const st = (i) => S.a[i][0], cls = { relay: 'ok', held: 'ok', clip: 'ok', now: 'now', hold: '', shut: '' }, key = [S.k, st(0), st(1), S.t, S.s, S.hot, S.go].join('|');
    if (key !== this.key) {
      this.key = key; e.style.display = 'block'; document.body.classList.add('duo'); e.className = `${S.k}${S.hot ? ' hot' : ''}${S.go ? ' go' : ''}`;
      const P = (i) => `<b class="${cls[st(i)] || ''}">${i + 1}${st(i) === 'relay' || st(i) === 'clip' ? `<i>${ico('bolt')}</i>` : ''}</b>`;
      e.innerHTML = `<div class="du-r">${P(0)}<u class="${st(0)}"><s></s></u><span>${ico(S.k === 'shut' || S.k === 'opening' ? 'door' : 'lock')}</span><u class="r ${st(1)}"><s></s></u>${P(1)}<em></em></div><h4>${escapeHtml(S.t)}</h4><p>${escapeHtml(S.s)}</p>`;
      this.bars = [...e.querySelectorAll('s')]; this.num = e.querySelector('em');
    }
    for (const i of [0, 1]) this.bars[i].style.transform = `scaleX(${this.sh[i].f.toFixed(3)})`;
    const n = S.k === 'shut' ? mmss(S.left) : S.left > 0 ? `${Math.ceil(S.left)} s` : ''; if (n !== this.numT) { this.numT = n; } if (this.num.textContent !== n) this.num.textContent = n;
  }
}
