// The heist lobby for online crews. You see the room the job gets planned in (planroom.js): the plan on the wall, a model
// of the target on the table, and everybody who has joined, standing, leaning and sitting around it. People walk in
// through the door as they join. The panel has the job, the crew and the invites; the host starts the heist from here.
import * as THREE from './three.js';
import { G, bus, rand, fmtMoney, escapeHtml } from './game.js';
import { Character } from './characters.js';
import { buildRoom, SPOTS, DOOR, OX, OZ } from './planroom.js';
import { ico } from './icons.js';

const plain = (s) => String(s || '').replace(/\p{Extended_Pictographic}\uFE0F?\s?/gu, '').trim();

export class HeistLobby {
  constructor(mgr, scene) {
    this.mgr = mgr; this.scene = scene;
    this.open = false; this.stage = null; this.puppets = new Map();
    this.panel = document.createElement('div'); this.panel.id = 'lobbypanel'; this.panel.style.display = 'none';
    this.tags = document.createElement('div'); this.tags.id = 'lobbytags';
    document.body.append(this.tags, this.panel);
    this.panel.addEventListener('click', (e) => this.onClick(e));
    this.panel.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
    this.cam = { t: 0 }; this.v = new THREE.Vector3();
  }
  // state: { host: bool, leaderId, leaderName, plan, title, sub, take, whName, members: [{id, name, look}] }
  show(state) {
    if (!this.open && !this.eotr && G.police.stars) { G.police.clear(); G.ui.toast('Wanted level cleared: you\'re in a heist lobby', 2600); }
    if (state.plan && state.plan.kind === 'eotr' && G.endRoad) { this.eotr = true; G.endRoad.lobbyShow(state); return; } // drawn on Tony's screen
    const first = !this.open, was = this.state;
    this.state = state;
    if (first) {
      this.open = true;
      if (this.stage) this.stage.dispose();
      this.stage = buildRoom(this.scene, state);
      const P = G.player;
      this.prevInterior = P.interior; P.interior = this.stage;
      G.uiOpen = true; G.input.unlock && G.input.unlock();
      this.fov = G.camera.fov; this.cam.t = 0;
      G.ui.fade && G.ui.fade();
      this.panel.style.display = 'flex';
      document.body.classList.add('inlobby');
      bus.emit('sound', 'ui');
    } else if (was && JSON.stringify(was.plan) !== JSON.stringify(state.plan)) this.stage.redraw(state);
    this.syncPuppets(first);
    this.renderPanel();
  }
  close() {
    if (this.eotr) { this.eotr = false; if (G.endRoad) G.endRoad.lobbyClose(); }
    if (!this.open) return;
    this.open = false;
    for (const p of this.puppets.values()) { G.npc.remove(p.c); p.tag.remove(); }
    this.puppets.clear();
    const P = G.player;
    if (P.interior && P.interior.name === 'Lobby') P.interior = this.prevInterior || null;
    if (this.stage) { this.stage.dispose(); this.stage = null; }
    G.uiOpen = false;
    if (this.fov) { G.camera.fov = this.fov; G.camera.updateProjectionMatrix(); }
    this.panel.style.display = 'none';
    document.body.classList.remove('inlobby');
  }
  // people walk in through the door and find their spot around the table (whoever is there when you arrive already has one)
  syncPuppets(first) {
    const want = this.state.members;
    for (const [id, p] of this.puppets) if (!want.some((m) => m.id === id)) { G.npc.remove(p.c); p.tag.remove(); this.puppets.delete(id); }
    want.forEach((m, i) => {
      let p = this.puppets.get(m.id);
      const S = SPOTS[i % SPOTS.length];
      if (!p) {
        const L = m.look || {}, there = first && (i === 0 || i < want.length - 1);
        const c = new Character(L.model || 'male', OX + (there ? S[0] : DOOR[0]), OZ + (there ? S[1] : DOOR[1] + rand(-0.2, 0.2)), there ? S[2] : -Math.PI / 2);
        c.paint = L.shirt || [0.9, 0.9, 0.9]; c.paint2 = L.pants || [0.2, 0.2, 0.25]; c.skin = L.skin || [0.93, 0.74, 0.58];
        Object.assign(c, { keep: true, noCash: true, invulnerable: true, lobby: true });
        const tag = document.createElement('span'); this.tags.appendChild(tag);
        p = { c, slot: i, waved: there ? 9 : 0, way: there ? [] : S[5].slice(), tag };
        c.brain = { update: (dt) => this.walk(p, dt) };
        G.npc.add(c);
        this.puppets.set(m.id, p);
        if (!first) bus.emit('sound', 'door');
      } else if (p.slot !== i) p.way = [];
      p.slot = i;
      const html = `${m.id === this.state.leaderId ? '<i>Host</i>' : ''}${escapeHtml(m.name)}`;
      if (p.tag.innerHTML !== html) p.tag.innerHTML = html;
    });
  }
  walk(p, dt) {
    const c = p.c, S = SPOTS[p.slot % SPOTS.length], next = p.way[0], tx = OX + (next ? next[0] : S[0]), tz = OZ + (next ? next[1] : S[1]);
    const dx = tx - c.x, dz = tz - c.z, d = Math.hypot(dx, dz);
    const turn = (to, k) => { let a = to - c.yaw; while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; c.yaw += a * Math.min(1, dt * k); };
    if (next && d < 0.35) { p.way.shift(); return; }
    if (d > 0.12) {
      const v = next ? 1.7 : Math.min(1.7, d * 2.4 + 0.2);
      c.physics(dt, dx / d * v, dz / d * v, 8);
      turn(Math.atan2(dx, dz), 8); c.pose.activity = null; p.there = false;
    } else {
      c.physics(dt, 0, 0); c.vx = c.vz = 0;
      if (!p.there) { p.there = true; c.x = tx; c.z = tz; }
      const cam = G.camera, hello = p.waved < 1.7; p.waved += dt;
      turn(hello ? Math.atan2(cam.position.x - c.x, cam.position.z - c.z) : S[2], 5);
      // everyone does their own thing; now and then somebody else does the talking
      const beat = Math.floor(this.cam.t / 6.5), n = Math.max(1, this.puppets.size), talker = beat % n, sits = S[3] === 'sit' || S[3] === 'sittalk';
      c.pose.style = S[4]; c.pose.activity = hello ? (sits ? 'sittalk' : 'wave') : sits ? (talker === p.slot ? 'sittalk' : 'sit') : talker === p.slot ? 'talk' : S[3] === 'talk' ? 'listen' : S[3];
    }
  }
  // the camera: a slow drift, framed so the crew stands in the part of the screen the panel leaves free (runs after the player camera)
  camera(dt) {
    if (!this.open) return;
    this.cam.t += dt;
    const cam = G.camera, t = this.cam.t, asp = innerWidth / Math.max(1, innerHeight), up = asp < 0.8, sw = Math.sin(t * 0.21), sw2 = Math.sin(t * 0.13 + 1);
    const fov = up ? 60 : asp < 1.5 ? 56 : 50;
    if (cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix(); }
    if (up) { cam.position.set(OX + 0.9 + sw * 0.25, 2.2, OZ + 6.4); cam.lookAt(OX + 0.9 + sw * 0.1, -1.7, OZ - 1.6); }
    else {
      const D = 6.7, half = Math.tan(fov * Math.PI / 360) * asp * D, f = (this.panelW || 0) / innerWidth, x = -1.95 + (1 - 2 * f) * half;
      cam.position.set(OX + x + sw * 0.28, 1.72 + sw2 * 0.05, OZ + 5.5 - Math.min(1, t / 5) * 0.35); cam.lookAt(OX + x + 0.12 + sw * 0.1, 1.28, OZ - 1.4);
    }
    cam.updateMatrixWorld();
    if ((this.tagT = (this.tagT || 0) - dt) <= 0) { this.tagT = 1.5; this.panelW = this.panel.offsetLeft + this.panel.offsetWidth; const n = this.others().length; if (n !== this.lastOthers) this.renderPanel(); }
    for (const p of this.puppets.values()) {
      const S = SPOTS[p.slot % SPOTS.length], sits = p.there && (S[3] === 'sit' || S[3] === 'sittalk'), v = this.v.set(p.c.x, sits ? 1.42 : 1.98, p.c.z).project(cam);
      const x = (v.x + 1) / 2 * innerWidth, y = (1 - v.y) / 2 * innerHeight, off = v.z > 1 || (!up && x < (this.panelW || 0) + 10);
      p.tag.style.opacity = off ? 0 : 1; p.tag.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
    }
  }

  others() { const net = G.net && G.net.connected, inside = new Set(this.state.members.map((m) => m.id)); return net ? G.net.remoteList().filter((p) => !inside.has(p.id)) : []; }
  renderPanel() {
    const S = this.state, others = this.others(), invited = this.mgr.invitedOut || new Set(), max = S.max || 8, E = escapeHtml;
    this.lastOthers = others.length;
    const spots = []; for (let i = 0; i < max; i++) { const m = S.members[i]; spots.push(m ? `<div class="in"><i>${i + 1}</i><b>${E(m.name)}</b>${m.id === S.leaderId ? `<span>Host</span>` : ico('check')}</div>` : `<div><i>${i + 1}</i><b>Open</b></div>`); }
    const old = this.panel.querySelector('.lb-body'), top = old ? old.scrollTop : 0;
    this.panel.innerHTML = `<div class="lb-top"><small>${S.host ? 'Your heist lobby' : `${E(S.leaderName)}'s heist lobby`}</small><h2>${E(S.title)}</h2><p>${E(plain(S.sub))}</p></div>
      <div class="lb-body">
        <div class="lb-take">${ico('cash')}<span>The take<b>${E(plain(S.take).replace(/~/g, ''))}</b></span></div>
        <dl class="lb-facts"><dt>Target</dt><dd>${E(plain(S.target))}</dd><dt>Approach</dt><dd>${E(plain(S.approach))}</dd><dt>Planned at</dt><dd>${E(S.whName)}</dd></dl>
        <h3>Crew<em>${S.members.length} of ${max}</em></h3><div class="lb-crew">${spots.join('')}</div>
        ${S.host ? `<h3>On this server${others.some((p) => !invited.has(p.id)) ? '<button data-l="inviteall">Invite all</button>' : ''}</h3>
        <div class="lb-inv">${others.length ? others.map((p) => `<div><b>${E(p.name)}</b>${invited.has(p.id) ? '<span>Invited</span>' : `<button data-l="invite" data-v="${p.id}">Invite</button>`}</div>`).join('') : '<p>Nobody else is here right now. Friends join with your server code from the map.</p>'}</div>
        <button class="lb-open" data-l="open"><span>Open lobby<small>Anyone on this server can join from Online</small></span><b class="sw3${G.coop && G.coop.open ? ' on' : ''}"></b></button>` : ''}
      </div>
      <div class="lb-foot">${S.host ? '<button class="lb-go" data-l="start">Start the heist</button><button data-l="cancel">Cancel</button>' : `<p><u></u>Waiting for ${E(S.leaderName)} to start</p><button data-l="leave">Leave</button>`}</div>`;
    const b = this.panel.querySelector('.lb-body'); if (b) b.scrollTop = top;
  }
  onClick(e) {
    const b = e.target.closest('[data-l]');
    if (!b) return;
    bus.emit('sound', 'ui');
    this.mgr.lobbyAction(b.dataset.l, b.dataset.v);
  }
}
export { fmtMoney };
