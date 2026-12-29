// Walk-and-talk scenes. Unlike the letterboxed cutscenes, the story plays out around you: you keep control
// (walking pace, no phone, no weapons), people gesture while they talk, turn to whoever is speaking, walk you
// places, sit, lean, hand things over. Scripts are generator functions: `yield seconds` or `yield () => done`.
import { G, bus, dist, clamp, angDiff, rand, escapeHtml } from './game.js';
import { Character } from './characters.js';

const SPEAKERS = {
  tony: ['Tony', '#ff5fa2'], santo: ['El Santo', '#2bd46a'], chato: ['Chato', '#8be04e'], flaco: ['Flaco', '#c9d46a'], lupe: ['Lupe', '#ffb3d1'],
  reba: ['Reba', '#29f0ff'], pixel: ['Pixel', '#3dff8b'], wheels: ['Wheels', '#ffd23f'], knuckles: ['Knuckles', '#ff7b3a'], reyes: ['Captain Reyes', '#4da3ff'],
  manager: ['Mr. Whitmore', '#d9d4c7'], guard: ['Guard', '#9aa0a6'], homie: ['Homie', '#2bd46a'], hammer: ['Hammerhead', '#ff3b3b'], qubebe: ['Qubebe', '#ffb066'],
};

// ---------------------------------------------------------------- actors: NPCs that perform in scenes
export class ActorBrain {
  constructor(c) { this.char = c; this.goal = null; this.speed = 1.4; this.act = null; this.style = 0; this.face = null; this.talking = 0; this.waitFor = 0; }
  update(dt) {
    const c = this.char, P = c.pose;
    if (c.dead) return;
    if (P.state === 'ragdoll') { c.knockT -= dt; c.physics(dt, 0, 0, 3); if (c.knockT <= 0) { P.state = 'stand'; P.fall = 0; } return; }
    if (this.seated) { c.vx = c.vz = 0; P.activity = this.talking > 0 ? 'sittalk' : 'sit'; P.style = this.style; this.talking -= dt; this.turnTo(dt); return; }
    if (this.goal) {
      const pc = G.player.char;
      // walking someone somewhere: wait up if they fall behind
      if (this.waitFor && dist(c.x, c.z, pc.x, pc.z) > this.waitFor) { c.physics(dt, 0, 0); P.activity = 'wave'; this.face = 'player'; this.turnTo(dt); return; }
      const [gx, gz] = this.goal, dx = gx - c.x, dz = gz - c.z, d = Math.hypot(dx, dz);
      if (d < 0.25) { this.goal = null; c.vx = c.vz = 0; }
      else {
        const sp = Math.min(this.speed, 0.6 + d * 1.5);
        c.physics(dt, dx / d * sp, dz / d * sp, 8);
        c.yaw += angDiff(Math.atan2(dx, dz), c.yaw) * Math.min(1, dt * 8);
        P.activity = this.talking > 0 ? null : null;
        this.talking -= dt;
        return;
      }
    }
    c.physics(dt, 0, 0);
    this.talking -= dt;
    P.activity = this.talking > 0 ? 'talk' : this.act; P.style = this.style;
    this.turnTo(dt);
  }
  turnTo(dt) {
    const c = this.char, f = this.face;
    if (!f) return;
    const t = f === 'player' ? G.player.char : f.char || f;
    if (!t || t.x === undefined) return;
    c.yaw += angDiff(Math.atan2(t.x - c.x, t.z - c.z), c.yaw) * Math.min(1, dt * 4);
  }
}

export class Scenes {
  constructor() {
    this.active = null;
    this.el = document.getElementById('talksub');
    this.el.addEventListener('click', () => this.skipLine());
    this.el.addEventListener('touchstart', (e) => { e.preventDefault(); this.skipLine(); }, { passive: false });
  }
  get running() { return !!this.active; }

  // script: function* (S) { ... } with S = this runner. opts: { onEnd, free, focus }
  play(script, opts = {}) {
    if (this.active) this.end(true);
    const P = G.player;
    if (P.vehicle && !opts.inCar) P.exitVehicle(false);
    this.active = { gen: null, wait: 0, until: null, onEnd: opts.onEnd, actors: {}, owned: [], t: 0, line: null, opts, tasks: [] };
    this.ctx = opts.ctx || null;
    this.active.gen = script.call(this, this, opts.ctx);
    if (!opts.free) P.limited = true;
    if (G.phone.open) G.phone.toggle(false);
    bus.emit('sceneStart');
  }
  end(skip) {
    const a = this.active;
    if (!a) return;
    this.active = null;
    for (const c of a.owned) if (!c.keepAfter) G.npc.remove(c);
    for (const k in a.actors) { const c = a.actors[k]; if (c.crewId && G.crew.get(c.crewId) === c) G.crew.rebrain(c.crewId); else if (c.keepAfter && !c.crewId && c.brain instanceof ActorBrain) c.brain.goal = null; }
    this.show(null);
    G.player.limited = false; G.player.camFocus = null;
    if (a.onEnd) a.onEnd(!!skip, a.actors);
    bus.emit('sceneEnd');
  }
  update(dt) {
    const a = this.active;
    if (!a) return;
    a.t += dt;
    if (G.player.state !== 'alive') { this.end(true); return; }
    if (G.input.pressed.jump && a.line) this.skipLine();
    for (let i = a.tasks.length - 1; i >= 0; i--) if (a.tasks[i](dt)) a.tasks.splice(i, 1);
    if (a.wait > 0) { a.wait -= dt; if (a.wait <= 0 && a.line && a.autoQuiet) this.show(null); return; }
    if (a.until) { if (!a.until()) return; a.until = null; }
    const r = a.gen.next();
    if (r.done) { this.end(false); return; }
    if (typeof r.value === 'number') a.wait = r.value;
    else if (typeof r.value === 'function') a.until = r.value;
  }
  skipLine() { const a = this.active; if (a && a.line && a.wait > 0.25) a.wait = 0.05; }

  // ---------------------------------------------------------------- script helpers
  // spawn (or adopt) an actor. who: key in SPEAKERS; returns the Character
  actor(who, model, x, z, yaw = 0, opts = {}) {
    const a = this.active;
    let c = opts.adopt;
    if (c && c.rideIn) { // a buddy riding with you hops out for the scene
      const v = c.rideIn; c.rideIn = null; c.hidden = false; c.pose.state = 'stand'; c.pose.rootPitch = c.pose.rootRoll = 0;
      const [dx, dz] = v.doorPos(-1); c.x = dx; c.z = dz; c.y = Math.max(0, G.map.groundY(dx, dz));
    }
    if (c) { c.pose.state = 'stand'; c.pose.sitBlend = 1; c.pose.aim = false; c.weapon = null; }
    if (!c) {
      c = new Character(model, x, z, yaw);
      c.y = opts.y !== undefined ? opts.y : Math.max(0, G.map.groundY(x, z)) + (opts.indoor ? 0.15 : 0);
      c.keep = true; c.noCash = true; c.invulnerable = true; c.friendly = true; c.mission = true;
      G.npc.add(c); a.owned.push(c);
      if (opts.keepAfter) c.keepAfter = true;
    }
    c.brain = new ActorBrain(c);
    if (opts.act) c.brain.act = opts.act;
    if (opts.style !== undefined) c.brain.style = opts.style;
    if (opts.sit) this.sit(c, opts.sit);
    c.speaker = who;
    a.actors[who] = c;
    return c;
  }
  get(who) { return this.active && this.active.actors[who]; }
  // a line of dialogue. who = actor key, or 'you'
  say(who, text, dur) {
    const a = this.active, c = who === 'you' ? G.player.char : a.actors[who];
    const [name, col] = who === 'you' ? [G.save.data.name || 'You', '#ffffff'] : SPEAKERS[who] || [who, '#ffffff'];
    const d = dur || clamp(1.4 + text.length * 0.052, 2, 7);
    a.line = { who, text };
    this.show(name, text, col);
    if (G.voice) G.voice.say(who === 'you' ? 'you' : who, text, { model: c && c.model });
    // everyone turns to the speaker; the speaker gestures
    for (const k in a.actors) { const o = a.actors[k]; if (o === c || !o.brain) continue; if (!o.brain.lockFace) o.brain.face = c || 'player'; }
    if (c && c.brain) { c.brain.talking = d; if (!c.brain.lockFace) c.brain.face = this.listenerFor(who); c.brain.style = (c.brain.style + 1) % 4; }
    if (c && who !== 'you') G.player.camFocus = c;
    return d;
  }
  listenerFor(who) { return who === 'you' ? null : 'player'; }
  show(name, text, col) {
    if (!name) { this.el.style.display = 'none'; if (this.active) this.active.line = null; return; }
    this.el.style.display = 'block';
    this.el.innerHTML = `<b style="color:${col}">${escapeHtml(name)}</b><span>${escapeHtml(text)}</span><i>▶</i>`;
  }
  quiet() { this.show(null); }
  // lines spoken while you're busy driving / walking (no limits, no actors needed)
  chatter(who, text) {
    if (this.active) return;
    const [name, col] = who === 'you' ? [G.save.data.name || 'You', '#ffffff'] : SPEAKERS[who] || [who, '#ffffff'];
    this.show(name, text, col);
    if (G.voice) G.voice.say(who === 'you' ? 'you' : who, text);
    clearTimeout(this._ct);
    this._ct = setTimeout(() => { if (!this.active) this.show(null); }, clamp(1600 + text.length * 55, 2500, 7000));
  }
  walk(who, x, z, opts = {}) {
    const c = this.active.actors[who];
    if (!c) return () => true;
    const b = c.brain; b.goal = [x, z]; b.speed = opts.speed || 1.45; b.waitFor = opts.waitFor || 0; b.face = null;
    if (c.brain.seated) this.stand(c);
    return () => !b.goal;
  }
  // walk the player somewhere: the actor leads along points (in the background) and waits if you fall behind.
  // returns a "done?" function you can yield after a few lines of dialogue
  lead(who, points, opts = {}) {
    const c = this.active.actors[who];
    let i = 0, done = false;
    if (c && c.brain.seated) this.stand(c);
    this.active.tasks.push(() => {
      if (!c || c.dead) { done = true; return true; }
      if (!c.brain.goal) {
        if (i >= points.length) { if (dist(c.x, c.z, G.player.char.x, G.player.char.z) < (opts.arrive || 7)) { done = true; return true; } return false; }
        c.brain.goal = points[i++]; c.brain.speed = opts.speed || 1.45; c.brain.waitFor = opts.waitFor || 10;
      }
      return false;
    });
    return () => done;
  }
  // a whole exchange in one go: [['santo', 'line'], ['you', 'line'], ...]
  *talk(lines) { for (const [who, text, d] of lines) yield this.say(who, text, d); this.quiet(); }
  // walk through several points in turn (around furniture); returns a "done?" function
  walkPath(who, points, opts = {}) {
    const c = this.active.actors[who];
    if (!c) return () => true;
    if (c.brain.seated) this.stand(c);
    let i = 0, done = false;
    this.active.tasks.push(() => {
      if (c.dead) { done = true; return true; }
      if (!c.brain.goal) { if (i >= points.length) { done = true; return true; } c.brain.goal = points[i++]; c.brain.speed = opts.speed || 1.45; c.brain.waitFor = 0; c.brain.face = null; }
      return false;
    });
    return () => done;
  }
  act(who, activity, style = 0) { const c = this.active.actors[who]; if (c) { c.brain.act = activity; c.brain.style = style; } }
  face(who, target) { const c = this.active.actors[who]; if (c) { c.brain.face = target === 'player' ? 'player' : this.active.actors[target] || target; c.brain.lockFace = true; } }
  sit(c, at) { c.brain.seated = true; c.x = at[0]; c.z = at[1]; c.y = (at[2] || 0.15); c.pose.activity = 'sit'; if (at[3] !== undefined) c.yaw = at[3]; c.brain.face = null; }
  stand(c) { c.brain.seated = false; c.pose.activity = null; }
  // wait until the player is near a point (they keep control during scenes)
  near(x, z, r = 4) { return () => dist(x, z, G.player.char.x, G.player.char.z) < r; }
  // the player answers with a pose (their spoken lines go through say('you', ...))
  youAct(activity, t = 1.4) { G.player.char.pose.activity = activity; G.player.char.pose.actT = 0; setTimeout(() => { if (G.player.char.pose.activity === activity) G.player.char.pose.activity = null; }, t * 1000); }
}
void rand;
