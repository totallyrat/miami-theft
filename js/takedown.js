// Stealth takedowns. Crouch up behind somebody who hasn't noticed you and get an arm round their neck: they struggle, and
// you have three seconds to decide. Put to sleep: slower and silent, their uniform stays clean. Knock down: quick, but
// somebody misses them. Say nothing and it's the second. Missions offer their own guards (offer), anybody else out on the street works too.
import { G, bus, dist, angDiff, clamp } from './game.js';

const los = (ax, ay, az, bx, by, bz) => { const dx = bx - ax, dy = by - ay, dz = bz - az, l = Math.hypot(dx, dy, dz) || 1; return G.city.raycast(ax, ay, az, dx / l, dy / l, dz / l, l) >= l - 0.6; };
const WAIT = 3, GAP = 0.36, END = { ko: 1.5, kill: 0.5 };

export class Takedown {
  constructor() {
    this.s = null; const el = (this.el = document.createElement('div')); el.id = 'choke'; el.style.display = 'none';
    el.innerHTML = '<button class="ck ko" data-m="ko"><kbd>E</kbd><b>Put to sleep</b><small>Quiet, clean uniform</small></button><div class="ck-ring"><i></i><span></span></div><button class="ck kill" data-m="kill"><kbd>F</kbd><b>Knock down</b><small>Quick, but it gets noticed</small></button>';
    document.body.appendChild(el); for (const b of el.querySelectorAll('button')) { const go = (e) => { e.preventDefault(); e.stopPropagation(); this.choose(b.dataset.m); }; b.addEventListener('pointerdown', go); }
    this.ring = el.querySelector('.ck-ring'); this.num = el.querySelector('.ck-ring span');
  }
  get busy() { return !!this.s; }
  // is this person takeable right now? (from behind, close, on their feet, level with you)
  behind(c, d = 1.7) {
    const p = G.player.char; if (c.dead || c.vehicle || c.choked || c.pose.state === 'ragdoll' || Math.abs(c.y - p.y) > 0.9) return false; const q = dist(p.x, p.z, c.x, c.z);
    return q < d && q > 0.05 && Math.abs(angDiff(Math.atan2(p.x - c.x, p.z - c.z), c.yaw)) > 1.75;
  }
  // a mission's guard: sets the prompt and says true if there's something to do. done('ko' | 'kill') once it's over
  offer(c, done, brain) {
    const p = G.player, pc = p.char; if (this.s) return true; if (pc.vehicle || p.activity || p.state !== 'alive' || !this.behind(c)) return false;
    if (!pc.sneaking) { G.places.setPrompt(G.isTouch && !G.pad.on ? 'Crouch to take them down' : 'Crouch (C) to take them down', () => { pc.sneaking = true; }); return true; }
    G.places.setPrompt('Take them down (E)', () => this.start(c, done, brain)); return true;
  }
  start(c, done, brain) {
    if (this.s || c.dead) return; const pc = G.player.char; this.s = { c, done, brain, t: 0, mode: null, e: 0, yaw: c.yaw, x: c.x, z: c.z, px: pc.x, pz: pc.z, back: 0, room: 0.5 }; c.choked = true; if (brain) brain.update = () => {};
    { const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw); if (!los(pc.x, pc.y + 1, pc.z, pc.x - fx * 1.0, pc.y + 1, pc.z - fz * 1.0)) this.s.room = 0; }
    pc.sneaking = false; pc.vx = pc.vz = 0; G.player.aiming = false; pc.weapon = null; bus.emit('sound', 'grab', c.x, c.z); 
    this.el.style.display = 'flex'; this.el.classList.toggle('touch', !!G.isTouch && !G.pad.on); this.el.querySelectorAll('kbd').forEach((k, i) => { k.innerHTML = G.pad.on ? G.pad.chip(i ? 't' : 's') : i ? 'F' : 'E'; }); this.el.classList.remove('picked'); if (!G.save.data.choked) { G.save.data.choked = 1; G.save.dirty(); G.ui.toast('You have three seconds to choose. Do nothing and you knock them down', 3600); }
  }
  choose(m) { const s = this.s; if (!s || s.mode || s.t < 0.25) return; s.mode = m; this.el.classList.add('picked'); this.el.dataset.m = m; if (m === 'kill') setTimeout(() => bus.emit('sound', 'punch', s.c.x, s.c.z), 180); }
  // let go: you died, or the person did
  drop() { const s = this.s; if (!s) return; this.s = null; this.el.style.display = 'none'; s.c.choked = false; if (s.brain) delete s.brain.update; if (!s.c.dead) { s.c.pose.activity = null; s.c.pose.rootPitch = 0; s.c.pose.rootY = 0; } this.free(); }
  free() { const p = G.player.char.pose; p.activity = null; p.rootPitch = 0; p.rootY = 0; }
  // while it lasts this runs instead of the player's own controls
  step(dt, input) {
    const s = this.s, P = G.player, pc = P.char, c = s.c; if (P.state !== 'alive' || c.dead || c.removed || pc.vehicle) { this.drop(); return; }
    s.t += dt; if (input) { if (input.pressed.use) this.choose('ko'); else if (input.pressed.enter) this.choose('kill'); }
    const left = WAIT - s.t; if (!s.mode) { this.ring.style.setProperty('--k', clamp(left / WAIT, 0, 1)); const n = String(Math.max(1, Math.ceil(left))); if (this.num.textContent !== n) this.num.textContent = n; if (left <= 0) this.choose('kill'); } else s.e += dt;
    // drag them back a step while they fight it
    s.back = Math.min(s.room, s.back + dt * (s.mode ? 0.1 : 0.22)); const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw), tx = s.x - fx * s.back, tz = s.z - fz * s.back, w = s.mode ? 0 : Math.sin(s.t * 9) * 0.02, k = Math.min(1, s.t / 0.22);
    c.x = tx + fz * w; c.z = tz - fx * w; c.yaw = s.yaw + w * 3; c.vx = c.vz = 0; c.weapon = null; pc.x = s.px + (tx - fx * GAP - s.px) * k; pc.z = s.pz + (tz - fz * GAP - s.pz) * k; pc.yaw = pc.yaw + angDiff(s.yaw, pc.yaw) * Math.min(1, dt * 14); pc.vx = pc.vz = 0;
    const L = s.mode ? clamp(s.e / END[s.mode], 0, 1) : 0; for (const [q, a] of [[pc, 'choke'], [c, 'choked']]) { q.pose.activity = a; q.pose.actT = s.t; q.pose.limp = s.mode === 'ko' ? L : 0; q.pose.snap = 0; q.pose.aim = false; q.pose.sneak = 0; q.animate(dt); }
    if (s.mode && s.e >= END[s.mode]) this.finish();
  }
  finish() {
    const s = this.s, c = s.c, m = s.mode; this.s = null; this.el.style.display = 'none'; c.choked = false; if (s.brain) delete s.brain.update; this.free(); c.pose.activity = null; c.pose.limp = c.pose.snap = 0; G.player.char.sneaking = true;
    c.koed = m === 'ko'; c.lastDir = m === 'ko' ? [Math.sin(s.yaw) * 0.22, Math.cos(s.yaw) * 0.22] : [Math.cos(s.yaw) * 0.3, -Math.sin(s.yaw) * 0.3]; bus.emit('sound', 'thud', c.x, c.z);
    if (s.done) s.done(m); else { c.health = 0; c.die(G.player.char, 'fist'); } bus.emit('takedown', c, m);
  }
  // anybody you can creep up on out in the world (missions deal with their own guards first)
  world() {
    const P = G.player, pc = P.char; if (this.s || !pc.sneaking || pc.vehicle || P.activity || P.state !== 'alive' || G.cutscene.active) return;
    for (const c of G.npc.chars) { if (!(c.isCop || c.brain && c.brain.scare) || c.pose.aim || c.pose.activity === 'sit' || c.hidden || !this.behind(c, 1.35) || Math.hypot(c.vx, c.vz) > 3) continue; G.places.setPrompt('Take them down (E)', () => this.start(c, null, c.brain && c.brain.update ? c.brain : null)); return; }
  }
}
