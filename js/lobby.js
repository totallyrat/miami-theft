// The pre-heist lobby for online crews. Your info on the left (the job, the take, the crew, invites, Start),
// and on the right everybody standing in a line in the planning room: people walk in and take their place
// as they join. The host invites anyone in the session (they get it in their Jobs app, no property needed)
// and starts the heist from here.
import * as THREE from './three.js';
import { G, bus, rand, fmtMoney, escapeHtml } from './game.js';
import { GeoBuilder, F } from './models.js';
import { MAT } from './render.js';
import { Character } from './characters.js';
import { text, textPx } from './archi.js';

const OX = 9700, OZ = 0;                                   // the stage, far outside the map like the other interiors
const SLOTS = [0, 1.7, -1.7, 3.4, -3.4, 5.1, -5.1, 6.8];
const DOOR = [OX - 9.5, OZ - 1.5];

function buildStage(scene, theme) {
  const b = new GeoBuilder(), W = 26, D = 14, H = 6;
  const box = (x0, z0, x1, z1, y0, y1, col, flag = 255, o) => b.boxMM(OX + x0, y0, OZ + z0, OX + x1, y1, OZ + z1, col, flag, o);
  box(-W / 2, -D / 2, W / 2, D / 2, -0.1, 0.02, 0x2a2c30);
  box(-W / 2, -D / 2, W / 2, D / 2, H, H + 0.2, 0x111215, 255, { top: false, bottom: true });
  box(-W / 2, -D / 2 - 0.3, W / 2, -D / 2, 0, H, 0x3a3d42);
  box(-W / 2 - 0.3, -D / 2, -W / 2, D / 2, 0, H, 0x34373c); box(W / 2, -D / 2, W / 2 + 0.3, D / 2, 0, H, 0x34373c);
  // the big board behind the crew: the target's colour, blueprint lines, the job's name
  box(-9, -D / 2, 9, -D / 2 + 0.12, 1.3, 5.2, 0x0f1012);
  box(-8.7, -D / 2 + 0.12, 8.7, -D / 2 + 0.14, 1.5, 5.0, theme.board, F.EMIT);
  for (let i = 0; i < 9; i++) box(-8.5 + i * 2.1, -D / 2 + 0.14, -8.45 + i * 2.1, -D / 2 + 0.16, 1.6, 4.9, theme.line, F.EMIT);
  for (let j = 0; j < 4; j++) box(-8.6, -D / 2 + 0.14, 8.6, -D / 2 + 0.16, 1.9 + j * 0.95, 1.95 + j * 0.95, theme.line, F.EMIT);
  const nm = theme.title.toUpperCase(), px = textPx(nm, 15, 1.1);
  b.push(new THREE.Matrix4().makeTranslation(OX, 0, OZ - D / 2 + 0.18)); text(b, nm, 0, 3.3, 0, px, 0xffffff, F.EMIT); b.pop();
  // floor marks for the line-up, a side door they walk in through, overhead light bars
  for (const s of SLOTS) box(s - 0.45, -0.45, s + 0.45, 0.45, 0.02, 0.03, 0xffffff, F.EMIT, { bottom: false });
  box(DOOR[0] - OX - 0.9, -D / 2 + 3.2, DOOR[0] - OX + 0.9, -D / 2 + 3.25, 0, 2.4, 0x1c1d21);
  for (const x of [-8, 0, 8]) box(x - 2.5, 1, x + 2.5, 1.3, H - 0.15, H - 0.05, 0xfff6e0, F.EMIT, { bottom: true });
  const mesh = new THREE.Mesh(b.build(), MAT.city);
  mesh.matrixAutoUpdate = false; mesh.updateMatrix();
  scene.add(mesh);
  return { mesh, lights: [OX - 8, H - 0.4, OZ + 1, OX, H - 0.4, OZ + 1, OX + 8, H - 0.4, OZ + 1], camMax: 9, name: 'Lobby' };
}

export class HeistLobby {
  constructor(mgr, scene) {
    this.mgr = mgr; this.scene = scene;
    this.open = false; this.stage = null; this.puppets = new Map();
    this.panel = document.createElement('div'); this.panel.id = 'lobbypanel'; this.panel.style.display = 'none';
    document.body.appendChild(this.panel);
    this.panel.addEventListener('click', (e) => this.onClick(e));
    this.panel.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
    this.cam = { t: 0 };
  }
  // state: { host: bool, leaderId, leaderName, plan, title, sub, take, whName, members: [{id, name, look}] }
  show(state) {
    if (!this.open && !this.eotr && G.police.stars) { G.police.clear(); G.ui.toast('🚔 Wanted level cleared: you\'re in a heist lobby', 2600); }
    if (state.plan && state.plan.kind === 'eotr' && G.endRoad) { this.eotr = true; G.endRoad.lobbyShow(state); return; } // drawn on Tony's screen
    const first = !this.open;
    this.state = state;
    if (first) {
      this.open = true;
      if (this.stage) this.scene.remove(this.stage.mesh);
      this.stage = buildStage(this.scene, state.theme);
      const P = G.player;
      this.prevInterior = P.interior; P.interior = this.stage;
      G.uiOpen = true; G.input.unlock && G.input.unlock();
      this.fov = G.camera.fov;
      this.panel.style.display = 'block';
      document.body.classList.add('inlobby');
      bus.emit('sound', 'ui');
    }
    this.syncPuppets();
    this.renderPanel();
  }
  close() {
    if (this.eotr) { this.eotr = false; if (G.endRoad) G.endRoad.lobbyClose(); }
    if (!this.open) return;
    this.open = false;
    for (const p of this.puppets.values()) G.npc.remove(p.c);
    this.puppets.clear();
    if (this.stage) { this.scene.remove(this.stage.mesh); this.stage.mesh.geometry.dispose(); this.stage = null; }
    const P = G.player;
    if (P.interior && P.interior.name === 'Lobby') P.interior = this.prevInterior || null;
    G.uiOpen = false;
    if (this.fov) { G.camera.fov = this.fov; G.camera.updateProjectionMatrix(); }
    this.panel.style.display = 'none';
    document.body.classList.remove('inlobby');
  }
  // people walk in through the side door and take the next free mark
  syncPuppets() {
    const want = this.state.members;
    for (const [id, p] of this.puppets) if (!want.some((m) => m.id === id)) { G.npc.remove(p.c); this.puppets.delete(id); }
    want.forEach((m, i) => {
      let p = this.puppets.get(m.id);
      if (!p) {
        const L = m.look || {};
        const c = new Character(L.model || 'male', DOOR[0], DOOR[1] + rand(-0.3, 0.3), Math.PI / 2);
        c.paint = L.shirt || [0.9, 0.9, 0.9]; c.paint2 = L.pants || [0.2, 0.2, 0.25]; c.skin = L.skin || [0.93, 0.74, 0.58];
        Object.assign(c, { keep: true, noCash: true, invulnerable: true, lobby: true });
        p = { c, slot: i, waved: 0 };
        c.brain = { update: (dt) => this.walk(p, dt) };
        G.npc.add(c);
        this.puppets.set(m.id, p);
      }
      p.slot = i;
    });
  }
  walk(p, dt) {
    const c = p.c, tx = OX + SLOTS[p.slot % SLOTS.length], tz = OZ + (p.slot >= SLOTS.length ? 1.2 : 0);
    const dx = tx - c.x, dz = tz - c.z, d = Math.hypot(dx, dz);
    if (d > 0.15) {
      const v = Math.min(2.2, d * 2);
      c.physics(dt, dx / d * v, dz / d * v, 8);
      c.yaw += (Math.atan2(dx, dz) - c.yaw) * Math.min(1, dt * 8);
      c.pose.activity = null;
    } else {
      c.physics(dt, 0, 0);
      let a = 0 - c.yaw; while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI;
      c.yaw += a * Math.min(1, dt * 5);
      p.waved += dt;
      c.pose.activity = p.waved < 1.6 ? 'wave' : null;
    }
  }
  // the camera holds a wide shot of the line-up (runs after the player camera)
  camera(dt) {
    if (!this.open) return;
    this.cam.t += dt;
    const cam = G.camera, t = this.cam.t;
    cam.position.set(OX + 1.6 + Math.sin(t * 0.25) * 0.6, 1.75, OZ + 8.2);
    cam.lookAt(OX + 1.6 + Math.sin(t * 0.25) * 0.3, 1.25, OZ);
    if (cam.fov !== 48) { cam.fov = 48; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();
  }

  renderPanel() {
    const S = this.state, net = G.net && G.net.connected;
    const inLobby = new Set(S.members.map((m) => m.id));
    const others = net ? G.net.remoteList().filter((p) => !inLobby.has(p.id)) : [];
    const invited = this.mgr.invitedOut || new Set();
    this.panel.innerHTML = `<div class="lp-h"><small>${S.host ? 'Heist lobby, you are hosting' : 'Heist lobby'}</small><b>${escapeHtml(S.title)}</b><span>${escapeHtml(S.sub)}</span></div>
      <div class="lp-rows">
        <div><span>Target</span><b>${escapeHtml(S.target)}</b></div>
        <div><span>Approach</span><b>${escapeHtml(S.approach)}</b></div>
        <div><span>Potential take</span><b>${escapeHtml(S.take)}</b></div>
        <div><span>Planned at</span><b>${escapeHtml(S.whName)}</b></div>
        <div><span>Host</span><b>${escapeHtml(S.leaderName)}</b></div>
      </div>
      <div class="lp-sec">Crew ${S.members.length}/${S.max || 8}</div>
      <div class="lp-crew">${S.members.map((m, i) => `<div><i>${i + 1}</i><b>${escapeHtml(m.name)}</b><span>${m.id === S.leaderId ? 'Host' : 'Ready'}</span></div>`).join('')}</div>
      ${S.host ? `<div class="lp-sec">Invite people on this server</div>
        <div class="lp-inv">${others.length ? others.map((p) => `<div><b>${escapeHtml(p.name)}</b>${invited.has(p.id) ? '<span>Invited</span>' : `<button data-l="invite" data-v="${p.id}">Invite</button>`}</div>`).join('') : '<p>Nobody else is in your session right now.</p>'}</div>
        ${others.some((p) => !invited.has(p.id)) ? '<button class="lp-wide" data-l="inviteall">Invite everyone</button>' : ''}
        <label class="lp-open" data-l="open"><span>Open to everyone here<small>People on this server can join from the Online tab</small></span><b class="sw3${G.coop && G.coop.open ? ' on' : ''}"></b></label>
        <button class="lp-go" data-l="start">Start the heist</button><button class="lp-wide" data-l="cancel">Cancel</button>`
      : `<p class="lp-wait">Waiting for ${escapeHtml(S.leaderName)} to start the heist…</p><button class="lp-wide" data-l="leave">Leave the lobby</button>`}`;
  }
  onClick(e) {
    const b = e.target.closest('[data-l]');
    if (!b) return;
    bus.emit('sound', 'ui');
    this.mgr.lobbyAction(b.dataset.l, b.dataset.v);
  }
}
export { fmtMoney };
