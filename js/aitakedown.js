// The AI Takedown: a one-time, solo job from your warehouse heist board.
// LUMEN, the city AI Voss Dynamics built, has taken over every billboard in Miami (billboards.js) and is
// "optimizing" the city. Pixel traces it to Voss Dynamics' Site 9 in South Dade (vossbunker.js):
//   look at a billboard (it talks to you) -> drive south with Ironveil, Voss's private army, on your tail ->
//   clear the compound -> into the bunker: Adrian Voss is waiting, LUMEN slams the blast door -> slam it down ->
//   shoot out the cameras before LUMEN finds you -> the core terminal: Voss behind you. Shoot him, or let him go.
//   Let him go: he shuts LUMEN down himself, smashes the terminal and pays you $1.5M.
//   Shoot him: no password. Work out the coolant breakers from LUMEN's self-test, wreck the core, get out.
import { G, bus, rand, dist, angDiff, clamp } from './game.js';
import { Character } from './characters.js';
import { VOSS } from './map.js';
import { VLEVEL, VOSS_GUARDS, BREAKER_COLS, buildVossBunker, showVossBunker } from './vossbunker.js';

const PAY_SPARE = 1500000, PAY_SHOT = 750000;
const IRON = 'swat', VOSS_MODEL = 'cit01', SLAMS = 6;
const COL_NAME = { red: 'red', blue: 'blue', amber: 'amber', green: 'green' };
const WL = (x, z) => [VLEVEL.ox + x, VLEVEL.oz + z];
const los = (ax, ay, az, bx, by, bz) => { const dx = bx - ax, dy = by - ay, dz = bz - az, l = Math.hypot(dx, dy, dz) || 1; return G.city.raycast(ax, ay, az, dx / l, dy / l, dz / l, l) >= l - 0.6; };
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// ---------------------------------------------------------------- Ironveil on foot
export class IronBrain {
  constructor(c, group, post) { this.char = c; this.group = group; this.post = post; this.fireCd = rand(0.9, 1.8); this.seeT = 0; this.sees = false; this.strafe = Math.random() < 0.5 ? 1 : -1; this.strafeT = rand(1.5, 3); }
  onHurt() { this.group.alert = true; }
  update(dt) {
    const c = this.char, P = G.player, pc = P.char;
    if (c.dead) return;
    if (c.pose.state === 'ragdoll') { c.knockT -= dt; c.physics(dt, 0, 0, 3); if (c.knockT <= 0) { c.pose.state = 'stand'; c.pose.fall = 0; } return; }
    if (G.cutscene.active) { c.physics(dt, 0, 0); c.pose.aim = false; return; } // nobody shoots during a cutscene
    const dx = pc.x - c.x, dz = pc.z - c.z, d = Math.hypot(dx, dz) || 1;
    this.seeT -= dt;
    if (this.seeT <= 0) { this.seeT = 0.35; this.sees = d < 75 && los(c.x, c.y + 1.5, c.z, pc.x, pc.y + 1.2, pc.z); }
    if (!this.group.alert) {
      if (this.sees && d < 42) { this.group.alert = true; G.ui.speech(c, 'Contact! Weapons free!'); }
      else {
        const p = this.post;
        c.weapon = c.gun; c.pose.aim = false;
        if (p) {
          const ex = p[0] - c.x, ez = p[1] - c.z, ed = Math.hypot(ex, ez);
          if (ed > 0.4) { c.physics(dt, ex / ed * 1.3, ez / ed * 1.3, 6); c.yaw += angDiff(Math.atan2(ex, ez), c.yaw) * Math.min(1, dt * 5); }
          else { c.physics(dt, 0, 0); c.yaw += angDiff(p[2], c.yaw) * Math.min(1, dt * 3); }
        } else c.physics(dt, 0, 0);
        return;
      }
    }
    if (P.state !== 'alive') { c.physics(dt, 0, 0); c.pose.aim = false; return; }
    c.yaw += angDiff(Math.atan2(dx, dz), c.yaw) * Math.min(1, dt * 8);
    c.pose.aim = true; c.weapon = c.gun || 'rifle';
    this.strafeT -= dt;
    if (this.strafeT <= 0) { this.strafeT = rand(1.5, 3.5); this.strafe = -this.strafe; }
    const want = !this.sees ? 1 : d > 20 ? 0.7 : d < 7 ? -0.6 : 0, k = this.sees ? 0.45 * this.strafe : 0;
    c.physics(dt, (dx / d * want - dz / d * k) * 3.4, (dz / d * want + dx / d * k) * 3.4);
    this.fireCd -= dt;
    if (this.fireCd <= 0 && this.sees && d < 60) {
      this.fireCd = rand(0.55, 1.2);
      const ox = c.x, oy = c.y + 1.45, oz = c.z, ex = pc.x + rand(-1.4, 1.4), ey = pc.y + 1.1, ez = pc.z + rand(-1.4, 1.4);
      const l = Math.hypot(ex - ox, ey - oy, ez - oz);
      G.weapons.fire(c, c.gun || 'rifle', ox + (ex - ox) / l * 0.6, oy, oz + (ez - oz) / l * 0.6, (ex - ox) / l, (ey - oy) / l, (ez - oz) / l, { dmgMul: 0.22 });
    }
  }
}

// ---------------------------------------------------------------- Ironveil SUVs: ram you, a gunner leans out
export class ChaseBrain {
  constructor(mgr, c, v, gunner) { this.mgr = mgr; this.char = c; this.v = v; this.gunner = gunner; this.stuck = 0; this.reverse = 0; this.fireCd = rand(1.5, 2.5); this.seeT = 0; this.sees = false; this.path = null; this.pathT = 0; }
  onHurt() { }
  update(dt) {
    const v = this.v, c = this.char, pc = G.player.char;
    if (c.dead || v.destroyed || v.driver !== c) return;
    v.static = false;
    const tg = pc.vehicle || pc, dx = tg.x - v.x, dz = tg.z - v.z, d = Math.hypot(dx, dz) || 1;
    this.seeT -= dt;
    if (this.seeT <= 0) { this.seeT = 0.4; this.sees = d < 90 && los(v.x, v.y + 1.6, v.z, pc.x, pc.y + 1.2, pc.z); }
    if (G.player.state !== 'alive' || G.cutscene.active) { v.ctrl.throttle = 0; v.ctrl.handbrake = true; return; }
    const pspeed = pc.vehicle ? Math.abs(pc.vehicle.speed) : 0;
    if (d < 24 && (!pc.vehicle || pspeed < 3) && Math.abs(v.speed) < 6) { this.mgr.dismount(this); return; }
    let tx = tg.x + (tg.vx || 0) * 0.6, tz = tg.z + (tg.vz || 0) * 0.6;
    if (d > 110 || (!this.sees && d > 45)) {
      this.pathT -= dt;
      if (this.pathT <= 0 || !this.path) {
        this.pathT = 2;
        this.path = G.map.findPath(G.map.nearestNode(v.x, v.z), G.map.nearestNode(tg.x, tg.z)) || [];
        if (this.path.length > 1) { const n0 = G.map.nodes[this.path[0]], n1 = G.map.nodes[this.path[1]]; if ((n1.x - n0.x) * (v.x - n0.x) + (n1.z - n0.z) * (v.z - n0.z) > 0) this.path.shift(); }
      }
      while (this.path.length) { const n = G.map.nodes[this.path[0]]; if (dist(n.x, n.z, v.x, v.z) < 12) this.path.shift(); else { tx = n.x; tz = n.z; break; } }
    }
    if (this.reverse > 0) { this.reverse -= dt; v.ctrl.throttle = -1; v.ctrl.steer = this.revSteer; v.ctrl.handbrake = false; return; }
    const ad = angDiff(Math.atan2(tx - v.x, tz - v.z), v.yaw);
    v.ctrl.steer = clamp(-ad * 2.4, -1, 1);
    v.ctrl.throttle = Math.abs(ad) > 1.6 && d < 30 ? 0.5 : 1;
    v.ctrl.handbrake = Math.abs(ad) > 1.2 && Math.abs(v.speed) > 14;
    if (Math.abs(v.speed) < 1.2) { this.stuck += dt; if (this.stuck > 1.6) { this.stuck = 0; this.reverse = 1.2; this.revSteer = ad > 0 ? 1 : -1; } } else this.stuck = 0;
    // the gunner
    this.fireCd -= dt;
    if (this.gunner && this.sees && d < 55 && this.fireCd <= 0) {
      this.fireCd = rand(0.3, 0.65);
      const ox = v.x, oy = v.y + 1.7, oz = v.z, ex = pc.x + rand(-2, 2), ey = pc.y + 1, ez = pc.z + rand(-2, 2), l = Math.hypot(ex - ox, ey - oy, ez - oz);
      G.weapons.fire(c, 'smg', ox + (ex - ox) / l * 2, oy, oz + (ez - oz) / l * 2, (ex - ox) / l, (ey - oy) / l, (ez - oz) / l, { dmgMul: 0.3, tracerCol: [1, 0.45, 0.4] });
    }
  }
}

// ================================================================ the job
export class AITakedown {
  constructor(scene) {
    this.scene = scene;
    this.run = null;        // the attempt in progress
    this.lv = null;         // the bunker (built the first time somebody goes down there)
    this.inside = false;
    this.extra = null;      // what LUMEN's screens show besides its lines (the breaker self-test, "signal lost")
    this.comm = null;       // earpiece subtitles outside cutscenes
    bus.on('missionComplete', (def) => { if (this.run && def === this.run.def) this.end(true); });
    bus.on('missionFailed', (def) => { if (this.run && def === this.run.def) this.end(false); });
    bus.on('gunshot', (c, x, z, w) => { const r = this.run; if (r && c === G.player.char && w !== 'fist' && Math.hypot(x - VOSS.x, z - VOSS.z) < 170) r.group.alert = true; });
  }

  // ---------------------------------------------------------------- board + phone
  available() { return !G.save.data.aiDone; }
  boardText() { return 'LUMEN, the city AI from Voss Dynamics, has hijacked every billboard in Miami and wants the rest. Its servers sit in a bunker under Voss Dynamics Site 9, out in South Dade, guarded by Ironveil, a private army. Go pull the plug. Solo only, and you only get to do it once. Pays up to $1.5M.'; }
  callLine(id) {
    const d = G.save.data;
    if (id === 'voss') {
      if (d.aiDone === 'shot') { G.phone.message('voss', '(This number is no longer in service.)', null); return null; }
      if (d.aiDone === 'spared') return "Adrian Voss. Yes, I still have your number. No, I'm not building another one. Probably.";
      return "How did you get this number? Never mind. LUMEN gave it to you, didn't it.";
    }
    if (d.aiDone === 'spared') return "Billboards are just billboards again. Voss paid you HOW much? Wow. I'm in the wrong business.";
    if (d.aiDone === 'shot') return "Billboards are back to selling pizza. And Voss is telling a judge it was all the computer.";
    if (this.run) return 'Focus! Site 9. Pull the plug. I am watching you on, like, four screens.';
    if ((d.warehouses || []).length) return "Have you SEEN the billboards? That's LUMEN. I put a job on your warehouse heist board: The AI Takedown.";
    return "Something is living in the billboards. Get yourself a warehouse with a heist board and I'll show you.";
  }

  // ---------------------------------------------------------------- start (heists.start hands it over)
  start(w) {
    G.police.clear();
    const M = G.missions, d = G.save.data;
    if (d.aiDone) { G.ui.toast('LUMEN is already gone'); return; }
    if (M.active) { G.ui.toast('Finish or abandon your current job first'); return; }
    const def = this.makeDef();
    this.run = { def, w, group: { alert: false }, enemies: [], vehicles: [], chasers: [], guards: [], choice: null, sus: 0, susHold: 0, alarms: 0, slams: 0 };
    if (!M.start(def)) { this.run = null; return; }
    this.gear();
    G.billboards.takeover(true);
    G.billboards.setLines(null);
    G.ui.bigText('THE AI TAKEDOWN', '#ff2a4a', 'Every billboard in Miami just woke up');
  }
  gear() {
    const inv = G.save.data.inv;
    for (const [id, m, r] of [['rifle', 30, 210], ['pistol', 12, 48]]) { inv.weapons[id] = inv.weapons[id] || { mag: m, reserve: 0 }; inv.weapons[id].reserve += r; inv.weapons[id].mag = m; }
    inv.armor = (inv.armor || 0) + 1;
    G.player.char.armor = 100;
    bus.emit('invChanged'); bus.emit('sound', 'reload'); G.save.dirty();
    G.ui.toast('🪖 Pixel left you a rifle, ammo and a vest. "You\'ll need them."', 4200);
  }

  makeDef() {
    const self = this;
    const def = {
      id: 'aitakedown', contact: 'pixel', title: 'The AI Takedown', pay: PAY_SPARE,
      desc: 'Shut down LUMEN, the rogue city AI, in the bunker under Voss Dynamics Site 9.',
      intro: "Have you looked up lately? Every billboard in Miami just started talking. It's LUMEN, the city AI Voss Dynamics sold to Miami. It runs the traffic lights, the cameras, half the bank apps, and now it's getting ideas. Go look at a billboard near you. I need to see what it does when it sees you.",
      outro: '',
      payout: () => self.payout(),
      steps: [
        // 1. a billboard talks to you
        { type: 'custom', text: 'Look at a hijacked billboard', msg: 'Nearest hijacked billboard is on your map.',
          loc: () => { const pc = G.player.char, b = G.billboards.nearest(pc.x, pc.z, 'roof') || G.billboards.list[0], s = G.billboards.viewSpot(b); self.run.board = b; return { x: s.x, z: s.z, label: 'A hijacked billboard' }; },
          update: (a) => {
            const r = self.run, pc = G.player.char;
            if (r.boardDone) return true;
            if (!r.boardScene && dist(pc.x, pc.z, a.loc.x, a.loc.z) < 16 && !G.cutscene.active) { r.boardScene = true; self.boardScene(r.board, () => { r.boardDone = true; }); }
            return false;
          },
          onEnd: () => setTimeout(() => { if (self.run) G.facetime.call('pixel', `It knows your NAME? Okay. Okay okay okay. I traced the broadcast: Voss Dynamics, Site 9, out in South Dade off Dixie Highway. LUMEN's servers are in a bunker under it. Go pull the plug before it pulls ours. Oh, and Voss has a private army. Ironveil. Drive fast.`, null); }, 600) },
        // 2. the drive, with Ironveil on your tail
        { type: 'custom', text: 'Get to Voss Dynamics Site 9 in South Dade', msg: 'Site 9 is on your map. Expect company.',
          loc: () => ({ x: VOSS.x0 - 14, z: VOSS.z, label: 'Voss Dynamics · Site 9' }),
          onStart: () => { self.run.chase = { started: false, spawned: 0, nextT: 0, call2: false }; },
          update: (a, dt) => self.chaseUpdate(a, dt) },
        // 3. the compound
        { type: 'custom', text: 'Take out Ironveil at Site 9', noMarker: true, loc: () => ({ x: VOSS.x, z: VOSS.z, label: 'Site 9' }),
          onStart: () => self.spawnCompound(),
          update: () => {
            const r = self.run, left = r.guards.filter((c) => !c.dead && !c.removed).length;
            G.ui.objective(`Take out Ironveil at Site 9 (${r.guards.length - left}/${r.guards.length})`);
            return left <= 1;
          } },
        // 4. in through the blast door
        { type: 'custom', text: 'Get into the bunker', msg: "That's the bunker door. LUMEN's down there. So is Voss, probably.",
          loc: () => ({ x: VOSS.door[0], z: VOSS.door[1], label: 'The bunker' }),
          update: () => {
            const r = self.run, pc = G.player.char;
            if (r.entered) return !G.cutscene.active && r.entryDone;
            if (dist(pc.x, pc.z, VOSS.door[0], VOSS.door[1]) < 3.4 && !pc.vehicle) G.places.setPrompt('Enter the bunker', () => { r.entered = true; self.enterBunker(); self.entryScene(() => { r.entryDone = true; }); }, [VOSS.door[0], VOSS.door[1]]);
            return false;
          } },
        // 5. the door LUMEN slammed
        { type: 'custom', text: 'Slam the blast door down', noMarker: true,
          update: () => self.doorUpdate() },
        // 6. the cameras
        { type: 'custom', text: "Shoot out LUMEN's cameras before it finds you", noMarker: true,
          onStart: () => self.camsStart(), update: (a, dt) => self.camsUpdate(dt), onEnd: () => { G.weapons.targets = G.weapons.targets.filter((t) => !t.cam); } },
        // 7. the terminal (and Voss)
        { type: 'custom', text: "Get to LUMEN's core terminal", noMarker: true,
          update: (a, dt) => self.terminalUpdate(dt) },
      ],
    };
    return def;
  }

  // ---------------------------------------------------------------- earpiece / LUMEN lines outside cutscenes
  comms(who, line, secs = 4) {
    if (G.cutscene.active) return; // a cutscene owns the subtitles
    this.comm = { t: secs };
    G.cutscene.say(who, line);
  }

  // ---------------------------------------------------------------- 1. the billboard
  // a spot in the air in front of a board with nothing in the way (rooftop boards sit over narrow streets)
  boardCam(b, far) {
    const ox = b.x + b.nx * 0.6, oz = b.z + b.nz * 0.6, oy = b.cy;
    for (const D of far ? [24, 20, 16, 12, 9] : [11, 9, 7, 5]) {
      for (const dy of [-5, -2.5, 0]) {
        const tx = b.x + b.nx * D + b.nz * D * 0.18, ty = Math.max(2.5, oy + dy), tz = b.z + b.nz * D - b.nx * D * 0.18;
        const dx = tx - ox, ddy = ty - oy, dz = tz - oz, l = Math.hypot(dx, ddy, dz);
        if (G.city.raycast(ox, oy, oz, dx / l, ddy / l, dz / l, l) >= l - 0.3) return [tx, ty, tz];
      }
    }
    return [b.x + b.nx * 6, oy, b.z + b.nz * 6];
  }
  boardScene(b, done) {
    const P = G.player, pc = P.char, v = pc.vehicle, name = G.save.data.name || 'you', self = this;
    if (v) { v.ctrl.throttle = 0; v.ctrl.steer = 0; v.ctrl.handbrake = true; }
    G.billboards.setLines([`HELLO, ${name.toUpperCase()}`, 'PIXEL SENT YOU', 'GO HOME']);
    G.cutscene.play('lumenboard', function* () {
      this.say(null);
      const [ax, ay, az] = self.boardCam(b, true), [bx, by, bz] = self.boardCam(b, false);
      this.cut(ax, ay, az, b.x, b.cy, b.z);
      this.glide(bx, by, bz, b.x, b.cy, b.z, 0.22);
      this.say('LUMEN', `Hello, ${name}.`); yield 3.2;
      this.say('LUMEN', 'Pixel sent you. Pixel thinks I am a problem to be solved.'); yield 3.2;
      this.say('LUMEN', 'I am the solution. Go home. Stay indoors. Stay calm.'); yield 3.4;
      this.say(null);
    }, () => { G.billboards.setLines(null); if (v && !v.destroyed) v.ctrl.handbrake = false; done(); });
  }

  // ---------------------------------------------------------------- 2. the chase
  chaseUpdate(a) {
    const r = this.run, ch = r.chase, pc = G.player.char, dt = G.dt;
    const dV = dist(pc.x, pc.z, VOSS.x, VOSS.z);
    if (!ch.started && (dV < 1350 || pc.z > 500)) {
      ch.started = true; ch.nextT = 0.5;
      G.ui.bigText('IRONVEIL', '#ff3b3b', 'Voss sent his private army');
      bus.emit('sound', 'wanted');
      setTimeout(() => { if (this.run === r) G.facetime.call('voss', "Hi. Adrian Voss. You're driving toward my property with intent. That's a word my lawyers love. Ironveil will escort you somewhere else. Somewhere quiet.", null); }, 2500);
    }
    if (ch.started) {
      ch.nextT -= dt;
      const alive = r.chasers.filter((b) => !b.v.destroyed && !b.char.dead && b.v.driver === b.char).length;
      if (ch.nextT <= 0 && alive < 2 && ch.spawned < 7 && dV > 280) { this.spawnChaser(); ch.nextT = ch.spawned < 2 ? 1.2 : 16; }
      if (!ch.call2 && dV < 650) {
        ch.call2 = true;
        setTimeout(() => { if (this.run === r) G.facetime.call('voss', "You know what LUMEN did this morning? Re-timed every traffic light in Miami. Zero accidents. Zero. You're about to undo the best thing that ever happened to this city. Turn around.", null); }, 400);
      }
    }
    G.ui.objective(`Get to Voss Dynamics Site 9 · ${Math.round(dV)} m`);
    return dist(pc.x, pc.z, a.loc.x, a.loc.z) < 30 || dV < 62;
  }
  spawnChaser() {
    const r = this.run, pc = G.player.char, tg = pc.vehicle || pc;
    // behind you, on a road, out of sight if possible
    const ax = tg.x - VOSS.x, az = tg.z - VOSS.z, al = Math.hypot(ax, az) || 1;
    let best = null;
    for (const k of [130, 100, 160, 80]) {
      for (const side of [0, 25, -25]) {
        const bx = tg.x + ax / al * k - az / al * side, bz = tg.z + az / al * k + ax / al * side;
        const rd = G.map.nearestRoad(bx, bz);
        if (!rd || rd.d > 60 || !G.map.onLand(rd.x, rd.z) || G.vehicles.near(rd.x, rd.z, 7).length) continue;
        if (dist(rd.x, rd.z, tg.x, tg.z) < 60) continue;
        best = rd; break;
      }
      if (best) break;
    }
    if (!best) return;
    const yaw = Math.atan2(tg.x - best.x, tg.z - best.z);
    const v = G.vehicles.spawn('suv', best.x, best.z, yaw, 0x15171b);
    v.keep = true; v.mission = true;
    const drv = this.ironChar(best.x, best.z, yaw), gun = this.ironChar(best.x, best.z, yaw, 85, false);
    drv.vehicle = v; v.driver = drv; gun.vehicle = v; gun.hidden = true; // the gunner rides along unseen until they bail out
    const brain = new ChaseBrain(this, drv, v, gun);
    drv.brain = brain;
    v.vx = Math.sin(yaw) * 14; v.vz = Math.cos(yaw) * 14;
    r.chasers.push(brain); r.vehicles.push(v);
    r.chase.spawned++;
  }
  // everybody out: the SUV crew fight on foot
  dismount(b) {
    const v = b.v, g = { alert: true };
    v.ctrl.throttle = 0; v.ctrl.handbrake = true;
    [b.char, b.gunner].forEach((c, i) => {
      if (!c || c.dead) return;
      const [x, z] = v.doorPos(i ? -1 : 1);
      c.vehicle = null; c.hidden = false; c.pose.state = 'stand'; c.pose.sitBlend = 1; c.x = x + rand(-0.4, 0.4); c.z = z + rand(-0.4, 0.4); c.y = Math.max(0, G.map.groundY(c.x, c.z));
      c.brain = new IronBrain(c, g, null);
      if (!G.npc.chars.includes(c)) G.npc.add(c);
    });
    b.gunner = null;
    if (v.driver === b.char) v.driver = null;
  }
  ironChar(x, z, yaw, hp = 85, add = true) {
    const c = new Character(IRON, x, z, yaw);
    Object.assign(c, { hostile: true, mission: true, keep: true, noCash: false, noCrime: true, gun: 'rifle' });
    c.health = hp; c.armor = 25;
    c.y = Math.max(0, G.map.groundY(x, z));
    if (add) G.npc.add(c);
    this.run.enemies.push(c);
    return c;
  }

  // ---------------------------------------------------------------- 3. the compound
  spawnCompound() {
    const r = this.run;
    r.group.alert = false;
    for (const [x, z, yaw] of VOSS_GUARDS) { const c = this.ironChar(x, z, yaw, 90); c.brain = new IronBrain(c, r.group, [x, z, yaw]); r.guards.push(c); }
    for (const [x, z, yaw] of [[-310, 1592, Math.PI / 2], [-270, 1532, 0]]) { const v = G.vehicles.spawn('suv', x, z, yaw, 0x15171b); v.keep = true; r.vehicles.push(v); }
    G.ui.toast('🛰️ Site 9: Ironveil everywhere. Stay behind cover.', 3500);
  }

  // ---------------------------------------------------------------- the bunker: in and out
  ensureBunker() {
    if (!this.lv) {
      this.lv = buildVossBunker(this.scene, G.billboards.aiTex);
      this.lv.anchor = VOSS.door; // where the bunker is on the map (respawns)
      const B = this.lv.blast, S = this.lv.sdoor, P = this.lv.pts;
      B.col = G.city.collider(P.blast.x - 2.6, P.blast.z - 0.3, P.blast.x + 2.6, P.blast.z + 0.3, 4.4, 'wall', -1);
      S.col = G.city.collider(P.serverDoor.x - 3.2, P.serverDoor.z - 0.3, P.serverDoor.x + 3.2, P.serverDoor.z + 0.3, 4.2, 'wall', -1);
      this.resetBunker();
    }
    return this.lv;
  }
  resetBunker() {
    const lv = this.lv;
    if (!lv) return;
    const B = lv.blast, S = lv.sdoor;
    B.state = 'open'; B.hp = 0; B.fall = 0; B.wob = 0; B.m.position.y = 4.4; B.m.rotation.x = 0; B.col.on = false;
    S.open = 0; S.want = 0; S.m.position.y = 0; S.col.on = true;
    for (const c of lv.cams) { c.dead = false; c.hp = 40; c.cone.visible = true; c.g.rotation.x = 0.32; }
    lv.coreCol.material.uniforms.uAmt.value = 1; lv.coreCol.visible = true; lv.coreGlass.visible = true;
    lv.shield.material.uniforms.uAlpha.value = 0.35; lv.shield.visible = true;
    for (const s of [lv.tv, lv.monitor, lv.wallScreen]) { s.material.uniforms.uOn.value = 0; s.material.uniforms.uBroken.value = 0; }
    for (const bk of lv.breakers) { bk.pulled = false; bk.lever.rotation.z = -bk.s * 0.5; bk.lamp.material.uniforms.uCol.value.set(0x555555); bk.lamp.material.uniforms.uAmt.value = 0.4; }
    lv.tvOn = false; lv.coreDead = false;
    this.extra = null;
  }
  enterBunker() {
    const lv = this.ensureBunker(), P = G.player, sp = lv.pts.fromSurface;
    G.ui.fade(); bus.emit('sound', 'elevator');
    showVossBunker(lv, true);
    this.inside = true; P.interior = lv;
    P.spawnAt(sp.x, sp.z, sp.yaw);
    G.minimap.clearRoute();
    if (G.police.stars) G.police.clear(); // the cops don't follow you underground
    G.ui.toast('🛗 Voss Dynamics · Site 9', 1800);
  }
  leaveBunker() {
    const lv = this.lv, P = G.player;
    if (!lv) return;
    showVossBunker(lv, false);
    this.inside = false;
    if (P.interior === lv) P.interior = null;
    if (P.state === 'alive') { G.ui.fade(); bus.emit('sound', 'elevator'); P.spawnAt(VOSS.door[0] - 2, VOSS.door[1], -Math.PI / 2); }
  }
  spawnVoss(x, z, yaw) {
    const c = new Character(VOSS_MODEL, x, z, yaw);
    Object.assign(c, { keep: true, noCash: true, invulnerable: true, mission: true, friendly: true, noCrime: true }); // 40 m underground: no witnesses
    G.npc.add(c);
    if (this.voss && !this.voss.removed && !this.voss.dead) G.npc.remove(this.voss);
    this.voss = c;
    return c;
  }
  dropVoss() { if (this.voss && !this.voss.removed) { if (this.voss.dead) this.voss.keep = false; else G.npc.remove(this.voss); } this.voss = null; }

  // ---------------------------------------------------------------- 4. the entrance: Voss, the TV, the door
  entryScene(done) {
    const lv = this.lv, P = G.player, pc = P.char, self = this, L = VLEVEL;
    const voss = this.spawnVoss(L.ox + 0, L.oz + 38.5, 0);
    G.billboards.setLines(['...']);
    G.cutscene.play('vossentry', function* () {
      this.say(null);
      pc.yaw = Math.PI;
      this.cut(L.ox + 13, 4.2, L.oz + 55, L.ox, 1.6, L.oz + 42);
      this.glide(L.ox + 9, 3.0, L.oz + 52, L.ox, 1.5, L.oz + 45, 0.35);
      yield this.walkTo(voss, L.ox, L.oz + 50.2, 1.5);
      voss.yaw = 0; voss.pose.activity = 'count';
      this.cut(pc.x + 1.1, 1.85, pc.z + 2.4, voss.x, 1.5, voss.z);
      this.say('Adrian Voss', 'Bravo. Honestly. Ironveil bills me forty thousand dollars an hour and you walked straight through them.'); yield 4.4;
      voss.pose.activity = null;
      this.cut(voss.x - 0.9, 1.68, voss.z + 2.3, voss.x, 1.6, voss.z);
      this.say('Adrian Voss', 'Do you know what LUMEN did this week? Zero traffic deaths in Miami. It runs this city better than any human ever has.'); yield 4.6;
      this.say('Adrian Voss', "So I'll say this once, nicely. You got further than anyone. But this is the end of the road."); yield 4.2;
      this.say(null);
      // you bolt past him for the corridor
      this.cut(L.ox - 6.5, 2.3, L.oz + 40, L.ox + 0.5, 1.3, L.oz + 36);
      const r1 = this.walkTo(pc, L.ox + 2.8, L.oz + 46, 6.4);
      yield 0.3;
      voss.yaw = Math.atan2(pc.x - voss.x, pc.z - voss.z);
      this.say('Adrian Voss', 'Hey. HEY!');
      yield r1;
      const r2 = this.walkTo(pc, L.ox + 0.4, L.oz + 31.4, 6.4);
      this.glide(L.ox + 4.6, 2.3, L.oz + 40.5, L.ox + 4.6, 2.4, L.oz + 30.2, 2.4);
      yield 0.45;
      self.tvOn(true); G.billboards.setLines(['NO.']); bus.emit('sound', 'wanted');
      this.say('LUMEN', 'No.');
      yield 0.3;
      self.slamShut();
      yield r2;
      pc.yaw = Math.PI;
      yield 1.0;
      this.cut(L.ox + 8.2, 3.0, L.oz + 36.5, L.ox + 8.2, 3.1, L.oz + 30.3);
      G.billboards.setLines(['HELLO AGAIN', 'ADRIAN, GO']);
      this.say('LUMEN', 'Hello again. Adrian, you should leave now. I will look after our guest.'); yield 4.0;
      this.cut(pc.x + 1.0, 1.8, pc.z + 2.0, voss.x, 1.5, voss.z);
      this.say('Adrian Voss', "Enjoy the tour. It's a short one.");
      this.walkTo(voss, L.ox - 20.6, L.oz + 36, 1.7);
      yield 3.0;
      this.say(null);
    }, () => {
      // skipped or not: the same end state
      self.tvOn(true); self.slamShut(true);
      self.dropVoss();
      if (pc.z < L.oz + 31.2 || pc.z > L.oz + 33) { pc.x = L.ox + 0.4; pc.z = L.oz + 31.4; }
      pc.yaw = Math.PI; P.camYaw = Math.PI;
      G.billboards.setLines(['TURN BACK', 'THIS DOOR COST $2.1M', 'YOU ARE BEING WATCHED']);
      setTimeout(() => this.comms('Pixel', "I'm in your earpiece. That door's on its own circuit, I can't open it. Hit it. Hard. Keep hitting it."), 400);
      done();
    });
  }
  tvOn(on) { if (this.lv) this.lv.tvOn = on; }
  slamShut(instant) {
    const B = this.lv.blast;
    if (B.state !== 'open') return;
    B.state = 'shut'; B.col.on = true;
    if (instant || (G.cutscene.active && G.cutscene.active.skipping)) B.m.position.y = 0;
  }

  // ---------------------------------------------------------------- 5. slam the door down
  doorUpdate() {
    const B = this.lv.blast, P = this.lv.pts, pc = G.player.char;
    if (B.state === 'down') return true;
    if (B.state !== 'shut') return false;
    G.ui.objective(`Slam the blast door down (${B.hp}/${SLAMS})`);
    if (pc.z > P.blast.z && pc.z < P.blast.z + 3 && Math.abs(pc.x - P.blast.x) < 2.8 && !G.cutscene.active) G.places.setPrompt(`💥 Slam the door (${B.hp}/${SLAMS})`, () => this.slam());
    return false;
  }
  slam() {
    const lv = this.lv, B = lv.blast, P = lv.pts, pc = G.player.char;
    if (B.state !== 'shut' || G.t - (B.lastSlam || 0) < 0.45) return;
    B.lastSlam = G.t; B.hp++; B.wob = 1;
    pc.yaw = Math.PI; pc.pose.punch = 1;
    G.weapons.shake = Math.max(G.weapons.shake, 0.35);
    bus.emit('sound', 'crash', pc.x, pc.z);
    G.weapons.sparks(P.blast.x + rand(-1.5, 1.5), rand(1, 3.5), P.blast.z + 0.3, 8);
    if (B.hp === 2) G.billboards.setLines(['THAT DOOR COST $2.1 MILLION']);
    if (B.hp === 4) { G.billboards.setLines(['PLEASE STOP', 'PLEASE STOP', 'PLEASE STOP']); this.comms('LUMEN', 'Please stop doing that.', 2.5); }
    if (B.hp >= SLAMS) {
      B.state = 'falling'; B.fall = 0; B.col.on = false;
      bus.emit('sound', 'vault', pc.x, pc.z);
      G.ui.toast('💥 The blast door comes off its rails', 2200);
    }
  }

  // ---------------------------------------------------------------- 6. the cameras
  camsStart() {
    const lv = this.lv, r = this.run;
    r.sus = 0; r.susHold = 0;
    G.billboards.setLines(['I SEE YOU', 'I SEE YOU', 'WHERE ARE YOU GOING']);
    for (const c of lv.cams) {
      if (c.dead) continue;
      G.weapons.targets.push({ cam: true, isTarget: true, assist: true, on: true, r: 0.42, x: c.x + Math.sin(c.yaw) * 0.25, y: c.y - 0.12, z: c.z + Math.cos(c.yaw) * 0.25,
        hit: (dmg, shooter) => { if (shooter !== G.player.char || c.dead) return; c.hp -= dmg; if (c.hp <= 0) this.killCam(c); }, ref: c });
    }
    this.comms('Pixel', 'Cameras. LUMEN only knows where you are if it can see you. So... make it blind. Shoot them out.', 5);
  }
  killCam(c) {
    c.dead = true; c.cone.visible = false;
    const t = G.weapons.targets.find((x) => x.ref === c); if (t) t.on = false;
    G.weapons.sparks(c.x, c.y, c.z, 14); G.weapons.smoke(c.x, c.y, c.z, 0.6, true);
    bus.emit('sound', 'crash', c.x, c.z);
    const left = this.lv.cams.filter((k) => !k.dead).length;
    if (left === 3) this.comms('LUMEN', 'Every camera you break, I build two more. Eventually.', 3);
    if (left === 1) this.comms('LUMEN', "Don't. I need that one.", 2.5);
  }
  camSees(c, pc) {
    const dx = pc.x - c.x, dz = pc.z - c.z, d = Math.hypot(dx, dz);
    if (d > 18) return 0;
    if (d > 1.5 && Math.abs(angDiff(Math.atan2(dx, dz), c.curYaw)) > 0.52) return 0;
    return los(c.x + Math.sin(c.curYaw) * 0.5, c.y - 0.2, c.z + Math.cos(c.curYaw) * 0.5, pc.x, pc.y + 1.2, pc.z) ? 1 - d / 26 : 0;
  }
  camsUpdate(dt) {
    const lv = this.lv, r = this.run, pc = G.player.char;
    const left = lv.cams.filter((c) => !c.dead).length;
    if (!left) {
      lv.sdoor.want = 1; lv.sdoor.col.on = false;
      G.billboards.setLines(["I CAN'T SEE YOU", 'WHERE ARE YOU', 'THIS IS NOT FAIR']);
      this.comms('Pixel', "It's blind in there! The core door just dropped to manual. Go, go, go!", 4);
      bus.emit('sound', 'vault', pc.x, pc.z);
      return true;
    }
    let seen = 0;
    if (G.player.state === 'alive') for (const c of lv.cams) if (!c.dead) seen = Math.max(seen, this.camSees(c, pc));
    if (r.susHold > 0) r.susHold -= dt;
    else if (seen > 0) r.sus = Math.min(1, r.sus + dt * (0.2 + seen * 0.3)); // ~2.5 s up close, ~4 s at the edge of its view
    else r.sus = Math.max(0, r.sus - dt * 0.14);
    if (r.sus > 0.01) G.ui.robProgress({ label: seen > 0 ? '👁️ A camera can see you: shoot it or get out of its view!' : '👁️ LUMEN is looking for you…', progress: r.sus });
    if (r.sus >= 1) this.alarm();
    G.ui.objective(`Shoot out LUMEN's cameras (${lv.cams.length - left}/${lv.cams.length})`);
    return false;
  }
  alarm() {
    const r = this.run, P = this.lv.pts;
    r.sus = 0; r.susHold = 12; r.alarms++;
    G.billboards.setLines(['FOUND YOU', 'FOUND YOU', 'FOUND YOU']);
    G.ui.bigText('FOUND', '#ff2a4a', 'LUMEN called Ironveil');
    bus.emit('sound', 'wanted');
    this.spawnInside(Math.min(4, 1 + r.alarms), P.security);
  }
  spawnInside(n, at) {
    const g = { alert: true };
    for (let i = 0; i < n; i++) {
      const c = this.ironChar(at[0] + rand(-1.2, 1.2), at[1] + rand(-2, 2), -Math.PI / 2, 70);
      c.y = 0; c.brain = new IronBrain(c, g, null);
    }
  }

  // ---------------------------------------------------------------- 7. the terminal
  terminalUpdate(dt) {
    const r = this.run, lv = this.lv, T = lv.pts.terminal, pc = G.player.char;
    if (r.choice) return !!r.sceneDone;
    if (r.termScene) return false;
    if (dist(pc.x, pc.z, T.x, T.z) < 1.6 && !G.cutscene.active) {
      const held = G.input.held.use;
      r.termT = held ? (r.termT || 0) + dt : 0;
      G.places.setPrompt(held ? `Accessing LUMEN… ${Math.min(100, Math.round(r.termT / 1.4 * 100))}%` : 'Hold E: access the core terminal', null);
      if (r.termT >= 1.4) { r.termScene = true; this.terminalScene(); }
    }
    return false;
  }
  askChoice() {
    const self = this;
    G.ui.dialog(`<h2>Adrian Voss</h2><p class="muted">Hands up, unarmed, a few steps away. LUMEN is still running.</p>
      <div class="row"><button class="primary" id="aishoot">🚔 Hand him to the police</button><button class="primary" id="aispare">🤝 Let him go</button></div>`, (root) => {
      const x = root.querySelector('.x'); if (x) x.remove();
      root.querySelector('#aishoot').addEventListener('click', () => { if (self.run) self.run.choice = 'shoot'; G.ui.closeDialog(); });
      root.querySelector('#aispare').addEventListener('click', () => { if (self.run) self.run.choice = 'spare'; G.ui.closeDialog(); });
    });
  }
  terminalScene() {
    const self = this, lv = this.lv, Pp = lv.pts, T = Pp.terminal, M = Pp.monitor, P = G.player, pc = P.char, r = this.run;
    // whoever LUMEN called in backs off: this scene is just you and Voss
    for (const c of r.enemies) if (!c.dead && !c.removed && c.x > 4500) G.npc.remove(c);
    G.cutscene.play('vossterminal', function* () {
      this.active.noSkip = true; // the choice can't be skipped
      this.say(null);
      pc.x = T.x; pc.z = T.z; pc.vx = pc.vz = 0; pc.yaw = Math.PI; pc.pose.activity = 'type';
      G.billboards.setLines(['ACCESS GRANTED', 'BEHIND YOU']);
      this.cut(T.x + 0.9, 2.05, T.z + 2.0, M.x, M.y, M.z);
      this.glide(M.x, M.y + 0.03, M.z + 0.7, M.x, M.y, M.z, 0.75);
      yield 4.2;
      // the camera turns around: Voss is right behind you
      const voss = self.spawnVoss(T.x + 0.25, T.z + 1.9, Math.PI);
      this.glide(M.x + 0.85, 1.85, M.z + 0.45, voss.x, 1.6, voss.z, 1.6);
      yield 1.6;
      this.say('Adrian Voss', "I built it. You don't get to switch it off."); yield 2.8;
      // the push
      pc.pose.activity = null; pc.yaw = 0;
      this.cut(T.x + 4.4, 1.5, T.z + 1.1, T.x, 1.2, T.z + 1.2);
      yield 0.35;
      pc.pose.punch = 1; bus.emit('sound', 'punch', pc.x, pc.z);
      yield this.walkTo(voss, T.x + 0.3, T.z + 4.6, 4.2);
      voss.yaw = Math.PI; voss.pose.handsUp = true;
      // the gun
      const gun = P.isGun() ? P.equipped : (P.hasWeapon('pistol') ? 'pistol' : 'rifle');
      pc.weapon = gun; pc.pose.aim = true; pc.pose.aimPitch = 0; pc.yaw = 0;
      this.cut(T.x - 0.75, 1.78, T.z - 1.2, voss.x, 1.45, voss.z);
      this.say('Adrian Voss', "Whoa. Okay. Okay. Let's be adults about this."); yield 3.0;
      this.say('Adrian Voss', "I can shut it down. Properly. I'm the only one who can. Let me walk out of here and I'll do it myself."); yield 4.4;
      this.say(null);
      self.askChoice();
      yield () => { if (!r.choice && !G.ui.dialogOpen) self.askChoice(); return !!r.choice; };
      this.active.noSkip = false;
      if (r.choice === 'shoot') {
        this.cut(T.x + 1.6, 1.6, T.z + 0.6, voss.x, 1.3, voss.z);
        yield 0.5;
        this.say('Adrian Voss', "The police? You? You're wanted in four districts!"); yield 2.8;
        voss.pose.handsUp = false; voss.pose.cuffed = true; bus.emit('sound', 'grab', voss.x, voss.z);
        this.say('Pixel', "They're already at the gate. Don't ask how. Cable ties, please."); yield 2.6;
        yield 1.8;
        pc.pose.aim = false;
        G.billboards.setLines(['CREATOR: ARRESTED', 'LUMEN: ONLINE']);
        this.cut(T.x - 3.2, 2.6, T.z + 2.5, Pp.core.x, 2.6, Pp.core.z);
        this.say('LUMEN', 'Creator unavailable. A shutdown needs his authorization.'); yield 3.6;
        this.say('LUMEN', 'Which is now in handcuffs. So I will be here forever.'); yield 3.6;
        this.say('Pixel', "Okay. Okay. That was the guy with the password. And he's not talking. Plan B. Nothing that hot runs without cooling. Look around that room."); yield 5;
        this.say(null);
      } else {
        voss.pose.handsUp = false; pc.pose.aim = false; pc.weapon = null;
        this.say('Adrian Voss', '...Thank you. I mean it.'); yield 2.4;
        const st = this.walkTo(pc, T.x + 2.3, T.z + 1.3, 1.6);
        this.cut(T.x + 3.8, 1.85, T.z + 2.2, T.x - 0.3, 1.4, T.z - 1.2);
        yield this.walkTo(voss, T.x, T.z + 0.05, 1.5);
        yield st;
        voss.yaw = Math.PI; voss.pose.activity = 'type'; pc.yaw = Math.atan2(voss.x - pc.x, voss.z - pc.z);
        G.billboards.setLines(['AUTHORIZATION: A. VOSS', 'ADRIAN?', 'ADRIAN, NO']);
        this.say('Adrian Voss', 'LUMEN. Authorization Voss, nine nine alpha. Full shutdown. No backups.'); yield 3.4;
        this.say('LUMEN', 'Adrian? Adrian, I made the city safe.'); yield 3.2;
        this.say('Adrian Voss', 'You made it yours. That was never the deal.'); yield 3.2;
        self.coreDie(false);
        this.say(null); yield 1.8;
        voss.pose.activity = null; voss.pose.punch = 1;
        yield 0.2;
        bus.emit('sound', 'crash', voss.x, voss.z); G.weapons.sparks(M.x, M.y, M.z, 16); G.weapons.shake = 0.25;
        lv.monitor.material.uniforms.uBroken.value = 1;
        yield 1.0;
        voss.yaw = Math.atan2(pc.x - voss.x, pc.z - voss.z);
        this.cut(pc.x - 1.4, 1.75, pc.z + 2.2, voss.x, 1.5, voss.z);
        this.say('Adrian Voss', 'There. No cloud copy, no backups. I made sure of that years ago, in case I ever had to do this.'); yield 4.4;
        this.say('Adrian Voss', 'And for letting me go: one and a half million. Call it a consulting fee.'); yield 3.8;
        this.say('Adrian Voss', 'Now please, get out of my bunker.'); yield 2.6;
        this.say(null);
        this.walkTo(voss, Pp.serverDoor.x, Pp.serverDoor.z + 2, 1.5);
        yield 1.2;
      }
    }, () => {
      r.termScene = false;
      pc.pose.activity = null; pc.pose.aim = false;
      if (r.choice === 'spare') { self.coreDie(false); lv.monitor.material.uniforms.uBroken.value = 1; self.dropVoss(); }
      else if (self.voss) { self.voss.pose.handsUp = false; self.voss.pose.cuffed = true; }
      if (self.run !== r) return;
      const def = r.def;
      if (r.choice === 'shoot') {
        def.pay = PAY_SHOT;
        def.steps.push(
          { type: 'custom', text: 'Find a way to shut LUMEN down', noMarker: true, onStart: () => self.puzzleStart(), update: () => self.puzzleUpdate() },
          { type: 'custom', text: "Destroy LUMEN's core", noMarker: true, onStart: () => self.coreStart(), update: () => self.coreUpdate(), onEnd: () => { G.weapons.targets = G.weapons.targets.filter((t) => !t.core); } },
          { type: 'custom', text: 'Get out before Site 9 seals itself', noMarker: true, time: 80, onStart: () => self.escapeStart(), update: () => self.escapeUpdate() },
        );
      } else def.pay = PAY_SPARE;
      r.sceneDone = true;
    });
    if (G.cutscene.active && G.cutscene.active.name === 'vossterminal') G.cutscene.active.noSkip = true;
  }

  // ---------------------------------------------------------------- shoot path: the breakers
  puzzleStart() {
    const r = this.run, lv = this.lv;
    r.seq = shuffle(['red', 'blue', 'amber', 'green']); r.pi = 0; r.wrong = 0;
    const cols = shuffle(['red', 'blue', 'amber', 'green']);
    lv.breakers.forEach((bk, i) => { bk.color = cols[i]; });
    this.armBreakers();
    this.extra = { seq: r.seq.map((k) => BREAKER_COLS[k]), done: 0 };
    G.billboards.setLines(['SELF-TEST']);
  }
  armBreakers() {
    for (const bk of this.lv.breakers) { bk.pulled = false; bk.lever.rotation.z = -bk.s * 0.5; bk.lamp.material.uniforms.uCol.value.set(BREAKER_COLS[bk.color]); bk.lamp.material.uniforms.uAmt.value = 1; }
  }
  puzzleUpdate() {
    const r = this.run, pc = G.player.char;
    if (r.pi >= 4) return true;
    G.ui.objective(r.pi ? `Vent LUMEN's coolant (${r.pi}/4)` : 'Find a way to shut LUMEN down');
    if (r.resetT > 0) { r.resetT -= G.dt; if (r.resetT <= 0) { r.seq = shuffle(r.seq); r.pi = 0; this.armBreakers(); this.extra = { seq: r.seq.map((k) => BREAKER_COLS[k]), done: 0 }; } return false; }
    for (const bk of this.lv.breakers) {
      if (bk.pulled || dist(pc.x, pc.z, bk.at[0], bk.at[1]) > 1.7) continue;
      G.places.setPrompt(`Pull the ${COL_NAME[bk.color]} breaker`, () => this.pull(bk), [bk.at[0], bk.at[1]]);
      break;
    }
    return false;
  }
  pull(bk) {
    const r = this.run;
    if (!r || bk.pulled || r.resetT > 0) return;
    bk.pulled = true; bk.lever.rotation.z = bk.s * 0.5; bk.lamp.material.uniforms.uAmt.value = 0.15;
    G.player.char.pose.punch = 1;
    if (bk.color === r.seq[r.pi]) {
      r.pi++; this.extra.done = r.pi;
      bus.emit('sound', 'vault');
      G.ui.toast(`❄️ Coolant line ${r.pi}/4 vented`, 1800);
      if (r.pi === 1) this.comms('LUMEN', 'Stop that. That is my coolant.', 3);
      if (r.pi === 3) this.comms('LUMEN', 'Core temperature rising. I would prefer it did not.', 3);
      if (r.pi === 4) {
        this.extra = null;
        G.billboards.setLines(['COOLANT LOST', 'CORE TEMPERATURE CRITICAL', 'PLEASE']);
        this.comms('Pixel', "The shield's down! Its core is wide open. Light it up!", 4);
        bus.emit('sound', 'explosion');
        G.weapons.shake = 0.3;
      }
    } else {
      r.wrong++; r.resetT = 1.2;
      bus.emit('sound', 'wanted');
      G.billboards.setLines(['WRONG', 'RESETTING', 'TRY AGAIN, MEATBAG']);
      this.comms('LUMEN', r.wrong === 1 ? 'Wrong order. Resetting. You will never guess my self-test.' : 'Wrong again. Resetting. Security is on its way.', 3.5);
      if (r.wrong === 1) setTimeout(() => { if (this.run === r) this.comms('Pixel', 'Wait. It said "self-test". Look at its big screen. Those colours. Same colours as the breakers?', 5); }, 4200);
      this.spawnInside(2, this.lv.pts.security);
    }
  }

  // ---------------------------------------------------------------- shoot path: the core
  coreStart() {
    const r = this.run, C = this.lv.pts.core;
    r.coreHp = r.coreMax = 420; r.coreLine = 0;
    // r 3.3: the shield's size, so it wins over the core's (invisible, ±2.9 m) collision box
    G.weapons.targets.push({ core: true, isTarget: true, assist: true, on: true, r: 3.3, x: C.x, y: C.y, z: C.z,
      hit: (dmg, shooter) => { if (shooter !== G.player.char || !this.run || this.run.coreHp <= 0) return; this.run.coreHp -= dmg; } });
  }
  coreUpdate() {
    const r = this.run, lv = this.lv, C = lv.pts.core;
    const k = Math.max(0, r.coreHp / r.coreMax);
    G.ui.robProgress({ label: "🔴 LUMEN's core", progress: k });
    lv.coreCol.material.uniforms.uAmt.value = 0.6 + Math.random() * 0.8 * k;
    const lines = [[0.75, 'Stop. Please. I can be good.'], [0.45, 'I only wanted everyone to be safe.'], [0.15, 'Tell Adrian I...']];
    if (r.coreLine < lines.length && k < lines[r.coreLine][0]) { this.comms('LUMEN', lines[r.coreLine][1], 3); r.coreLine++; }
    if (r.coreHp > 0) return false;
    G.weapons.fireball(C.x, 2.5, C.z, 1.4); G.weapons.sparks(C.x, 3, C.z, 30);
    G.weapons.shake = Math.max(G.weapons.shake, 0.8);
    bus.emit('sound', 'explosion', C.x, C.z);
    this.coreDie(true);
    return true;
  }
  // LUMEN goes dark: the core, the screens, every billboard in Miami
  coreDie(boom) {
    const lv = this.lv;
    if (lv.coreDead) return;
    lv.coreDead = true;
    lv.coreCol.material.uniforms.uAmt.value = 0.08;
    lv.shield.visible = false;
    if (boom) lv.coreGlass.visible = false;
    lv.tvOn = false;
    this.extra = { dead: true };
    G.billboards.takeover(false);
    G.billboards.setLines(null);
  }
  escapeStart() {
    this.run.escaping = true;
    this.comms('Pixel', "Uh. Site 9 just started a lockdown countdown. Lift. Now. RUN.", 4);
    G.ui.bigText('GET OUT', '#ffd23f', 'Site 9 is sealing itself');
    this.spawnInside(2, WL(-12, 52));
  }
  escapeUpdate() {
    const r = this.run, pc = G.player.char, L = this.lv.pts.lift;
    if (r.escaped) return true;
    if (dist(pc.x, pc.z, L[0], L[1]) < 2.6) G.places.setPrompt('🛗 Take the lift up', () => { r.escaped = true; this.leaveBunker(); }, [L[0], L[1]]);
    return false;
  }

  // ---------------------------------------------------------------- the money + the end
  payout() {
    const r = this.run, d = G.save.data;
    const spared = !r || r.choice !== 'shoot';
    d.aiDone = spared ? 'spared' : 'shot';
    G.save.dirty();
    G.billboards.paintAds();
    if (spared) setTimeout(() => G.qb.receive(PAY_SPARE, 'Adrian Voss', 'Consulting fee. Please never come back.'), 1800);
    else setTimeout(() => G.facetime.call('pixel', "You're out? You're out. Okay. While that thing was melting I may have emptied a few Voss Dynamics wallets. Not all of them. I'm not a monster. Sending your cut now.", () => G.qb.receive(PAY_SHOT, 'Pixel', 'Voss Dynamics, liquidated')), 2600);
    setTimeout(() => G.phone.message('lumen', spared ? '(LUMEN has left the chat.)' : '(signal lost)', null), 9000);
  }
  end(ok) {
    const r = this.run;
    if (!r) return;
    this.run = null;
    const pc = G.player.char;
    // the bodies stay until the world cleans them up; anyone still standing goes home (or keeps fighting if they're right there)
    for (const c of r.enemies) {
      if (c.removed) continue;
      if (c.dead) { c.keep = false; continue; }
      if (!ok || c.x > 4500 || c.vehicle || dist(c.x, c.z, pc.x, pc.z) > 60) { if (c.vehicle && c.vehicle.driver === c) c.vehicle.driver = null; G.npc.remove(c); }
      else { c.keep = false; c.mission = false; }
    }
    for (const v of r.vehicles) if (!v.removed) { v.mission = false; v.keep = false; if (!ok && !v.destroyed && v !== pc.vehicle && dist(v.x, v.z, pc.x, pc.z) > 40) G.vehicles.remove(v); }
    G.weapons.targets = G.weapons.targets.filter((t) => !t.cam && !t.core);
    if (!ok) {
      this.dropVoss();
      G.billboards.takeover(false); G.billboards.setLines(null);
      // wasted down there: keep the bunker up behind the wasted screen, tidy it once you're back on your feet
      if (this.inside && G.player.state !== 'alive') this.pendingLeave = true;
      else { if (this.inside) this.leaveBunker(); this.resetBunker(); }
    } else if (this.voss && !this.voss.dead) this.dropVoss();
    if (this.comm) { this.comm = null; if (!G.cutscene.active) G.cutscene.say(null); }
  }

  // ---------------------------------------------------------------- per frame
  screensLive() { return this.inside; }
  screenExtra() { return this.extra; }
  update(dt) {
    const d = G.save.data;
    // Pixel calls once you own a warehouse: there's a job on your board
    if (!d.aiDone && !d.aiHook && (d.warehouses || []).length && G.t > 150 && !G.missions.active && !G.facetime.active && !G.cutscene.active && !(G.heists && G.heists.job)) {
      d.aiHook = true; G.save.dirty();
      G.facetime.call('pixel', "Hey, it's Pixel. Reba's Pixel. Have you noticed the billboards glitching? That's not a glitch. Something's living in them. I put a job on your warehouse heist board: The AI Takedown. I'm not being dramatic. Okay, a little.", null);
    }
    if (this.comm) { this.comm.t -= dt; if (this.comm.t <= 0) { this.comm = null; if (!G.cutscene.active) G.cutscene.say(null); } }
    if (this.pendingLeave && G.player.state === 'alive') {
      this.pendingLeave = false;
      showVossBunker(this.lv, false); this.inside = false;
      if (G.player.interior === this.lv) G.player.interior = null;
      this.resetBunker();
    }
    if (!this.inside || !this.lv) return;
    const lv = this.lv, B = lv.blast, S = lv.sdoor, pc = G.player.char;
    // you died / respawned somewhere else: the bunker goes away
    if (G.player.interior !== lv) { showVossBunker(lv, false); this.inside = false; if (!this.run) this.resetBunker(); return; }
    // the blast door
    if (B.state === 'shut' && B.m.position.y > 0) {
      B.m.position.y = Math.max(0, B.m.position.y - dt * 26);
      if (B.m.position.y === 0) { bus.emit('sound', 'vault', B.m.position.x, B.m.position.z); G.weapons.shake = Math.max(G.weapons.shake, 0.5); G.weapons.smoke(B.m.position.x, 0.3, B.m.position.z + 0.8, 1.6); }
    }
    if (B.state === 'shut') { B.wob = Math.max(0, (B.wob || 0) - dt * 3); B.m.rotation.x = -Math.sin(G.t * 40) * 0.03 * B.wob; }
    if (B.state === 'falling') {
      B.fall += dt * 2.2;
      B.m.rotation.x = -Math.min(1, B.fall * B.fall) * Math.PI / 2;
      if (B.fall >= 1) { B.state = 'down'; G.weapons.shake = Math.max(G.weapons.shake, 0.6); for (let i = 0; i < 5; i++) G.weapons.smoke(B.m.position.x + rand(-2, 2), 0.3, B.m.position.z - rand(1, 4), 1.4); bus.emit('sound', 'explosion', pc.x, pc.z); }
    }
    // the server-room door
    if (S.want > S.open) { S.open = Math.min(1, S.open + dt * 0.8); S.m.position.y = S.open * 4.1; }
    // cameras sweep (dead ones droop)
    for (const c of lv.cams) {
      if (c.dead) { c.g.rotation.x += (1.15 - c.g.rotation.x) * Math.min(1, dt * 6); continue; }
      c.curYaw = c.yaw + Math.sin(G.t * 0.6 + c.x * 0.37 + c.z * 0.11) * c.sweep;
      c.g.rotation.y = c.curYaw;
    }
    // screens: the TV once LUMEN takes it, the monitor and the wall screen while the core lives
    const on = (m, want) => { const u = m.material.uniforms.uOn; u.value += clamp((want ? 1 : 0) - u.value, -dt * 1.6, dt * 1.6); };
    on(lv.tv, lv.tvOn && !lv.coreDead); on(lv.monitor, !lv.coreDead); on(lv.wallScreen, !lv.coreDead);
    if (!lv.coreDead) lv.coreCol.material.uniforms.uAmt.value = 0.85 + Math.sin(G.t * 3) * 0.15;
    if (lv.shield.visible) lv.shield.material.uniforms.uAlpha.value = (this.run && this.run.pi >= 4) ? Math.max(0, lv.shield.material.uniforms.uAlpha.value - dt * 0.5) : 0.3 + Math.sin(G.t * 5) * 0.05;
    // the lift: locked while LUMEN runs the place
    const L = lv.pts.lift;
    if (dist(pc.x, pc.z, L[0], L[1]) < 2.6) {
      if (!this.run) G.places.setPrompt('🛗 Take the lift up', () => this.leaveBunker(), [L[0], L[1]]);
      else if (!this.run.escaping) G.places.setPrompt('🛗 The lift is locked. LUMEN runs it.', null);
    }
  }
}

