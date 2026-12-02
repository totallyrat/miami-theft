// Military Ops: a storyline for base owners. A corrupt corner of the military (Colonel Hayes and his "unit")
// pays you for the jobs it can't be seen doing with its own people. You start each chapter at the planning board
// in your base, solo or with friends through the same heist lobby. Chapter 1 is briefed in person: their van
// comes down your lift, the suits get out and put a briefcase with $50,000 on your planning table. After that
// the Colonel FaceTimes you, and pays by QuickBuck.
//
// Online, every crew member runs the job on their own screen and the crew is kept in step: whoever finishes a
// step moves everyone on (the leftovers of that step disappear for the others), a pass or a fail is for everyone.
import * as THREE from './three.js';
import { G, bus, fmtMoney } from './game.js';
import { Character } from './characters.js';
import { GeoBuilder, F } from './models.js';
import { MAT } from './render.js';

const NAME = 'Colonel Hayes';
const OLIVE = 0x4b5a2c;
const UP = 11, DROP = 4.6;                   // where the van starts in the lift shaft, how long the lift takes
const SUIT = [[0.32, 0.33, 0.36], [0.07, 0.07, 0.09]];   // the Colonel's grey suit, the aides' black ones
const ss = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
// a point on the nearest road (open ground, room for a car), or the spot itself out in the wild
const road = (x, z, label) => () => { const r = G.map.nearestRoad(x, z); return r && r.d < 160 ? { x: r.x, z: r.z, label } : { x, z, label }; };
const home = (B, label) => () => ({ x: B.site.vanSpot[0], z: B.site.vanSpot[1], label: label || B.name });

export const CHAPTERS = [
  { title: 'Off the Books', pay: 50000, target: 'Pier 7, Port of Miami',
    desc: 'Blackline, a private military contractor, lifted a crate of prototype rifles off a pier at the Port. Bring their truck, crate and all, back to your base.',
    intro: "It's Hayes. Blackline lifted a crate of our prototype rifles off Pier 7 at the Port. Bring their truck back to your base, crate and all. The briefcase is waiting.",
    outro: "Crate's back where nobody will ever look for it. The case is yours. I'll be in touch.",
    steps: (B) => [
      { type: 'goto', loc: road(430, 360, 'Pier 7, Port of Miami'), text: 'Go to Pier 7 at the Port of Miami' },
      { type: 'kill', count: 6, model: 'swat', boss: { name: 'Blackline Lead', hp: 220, weapon: 'rifle' }, loc: road(430, 360, 'Pier 7'), text: 'Take out the Blackline crew', msg: 'Blackline mercs. They shoot first. So do you.' },
      { type: 'steal', vtype: 'swatvan', paint: 0x1c1d21, loc: road(480, 410, 'Pier 7, the Blackline truck'), text: 'Get in the Blackline truck (the crate is in the back)' },
      { type: 'bring', loc: home(B), text: `Bring the truck back to ${B.name}`, msg: 'Crate secured. Bring it home. Nice and easy.' },
    ] },
  { title: 'Paper Trail', pay: 75000, target: 'Brickell, outside the federal building',
    desc: "An Inspector General audit is about to read the unit's paperwork. The files are in three vans outside the federal building in Brickell. Burn them, then disappear.",
    intro: "Hayes. An Inspector General is about to read things he shouldn't. The files are in three white vans outside the federal building in Brickell. Make sure nobody reads anything, ever.",
    outro: 'The audit just became a very short meeting. Good work.',
    steps: () => [
      { type: 'goto', loc: road(-160, -120, 'Brickell, the federal building'), text: 'Go to the federal building in Brickell' },
      { type: 'destroy', vtype: 'van', paint: 0xf2f2f2, count: 3, loc: road(-160, -120, 'The audit vans'), text: 'Destroy the three audit vans (the files are inside)', msg: 'Three white vans. Nothing gets out of them in one piece.' },
      { type: 'lose', text: 'Lose the cops', msg: 'The feds called it in. Lose them.', onStart: () => { if (G.police.stars < 3) G.police.set(3); } },
    ] },
  { title: 'Friendly Fire', pay: 100000, target: 'Fuera Streets, the handoff',
    desc: "The unit is selling some \"surplus\" to a buyer in Fuera, and Blackline wants it back. Guard the handoff until it's done.",
    intro: "Hayes. My people are handing some surplus to a buyer in Fuera. Blackline knows. Be there, and make sure the handoff happens. Whatever it takes.",
    outro: 'Buyer has the goods, Blackline has a bad day. That one paid for itself.',
    steps: () => [
      { type: 'goto', loc: road(-1460, 180, 'Fuera Streets, the handoff'), text: 'Get to the handoff in Fuera' },
      { type: 'defend', waves: 3, perWave: 3, model: 'swat', gun: 'smg', hp: 90, loc: road(-1460, 180, 'The handoff'), text: 'Hold off Blackline until the handoff is done', waveText: 'Blackline is here' },
      { type: 'lose', text: 'Lose the cops', onStart: () => { if (G.police.stars < 2) G.police.set(2); } },
    ] },
  { title: 'Black Box', pay: 125000, target: 'A crash site in the Everglades',
    desc: "One of the unit's surveillance drones went down in the Everglades. Get its black box before Blackline does, and bring it to your base.",
    intro: "Hayes. One of our drones went down in the Everglades, and its black box can't end up on a desk in Washington. Blackline is already on its way. Beat them to it.",
    outro: "That box just had a very sad accident with a degausser. Nobody saw anything. Thank you.",
    steps: (B) => [
      { type: 'goto', loc: road(-2150, -650, 'Crash site, the Everglades'), text: 'Get to the crash site in the Everglades' },
      { type: 'kill', count: 5, model: 'swat', boss: { name: 'Blackline Sniper', hp: 200, weapon: 'rifle' }, loc: road(-2150, -650, 'The crash site'), text: 'Clear Blackline out of the crash site' },
      { type: 'pickup', loc: () => { const p = road(-2150, -650)(); return { x: p.x + 4, z: p.z + 3, label: 'The black box' }; }, text: 'Grab the black box' },
      { type: 'goto', loc: home(B), text: `Bring the black box to ${B.name}`, msg: 'Got it? Good. Straight to your base.' },
    ] },
  { title: 'Clean Sweep', pay: 200000, target: 'Miami International cargo yard',
    desc: "Blackline has one of the unit's tanks at the airport cargo yard, about to fly out. Take it, drive it to your base, and keep it when they come for it.",
    intro: "Hayes. Last one, and it's a big one. Blackline has one of our tanks at the airport cargo yard. Take it, drive it home, and when they come for it, remember who has the bigger gun.",
    outro: "Blackline is out of business and the unit is square with you. If anyone ever asks, you've never met me.",
    steps: (B) => [
      { type: 'goto', loc: road(-900, -1050, 'Miami International, the cargo yard'), text: 'Go to the cargo yard at Miami International' },
      { type: 'kill', count: 6, model: 'swat', boss: { name: 'Blackline Commander', hp: 300, weapon: 'rifle' }, loc: road(-900, -1050, 'The cargo yard'), text: 'Take out the Blackline guards' },
      { type: 'steal', vtype: 'tank', paint: OLIVE, loc: road(-860, -1090, 'The tank'), text: 'Get in the tank' },
      { type: 'goto', vehicle: true, loc: home(B), text: `Drive the tank to ${B.name}`, msg: "Bring it home. They'll follow." },
      { type: 'defend', waves: 3, perWave: 4, model: 'swat', gun: 'rifle', hp: 100, loc: home(B), text: `Hold ${B.name}`, waveText: 'Blackline wants their tank back' },
    ] },
];

// the briefcase on the planning table: shut, then open and full of cash
function caseGeo(open) {
  const b = new GeoBuilder();
  const BLK = 0x18191c, AL = 0xb8bcc2;
  if (!open) {
    b.boxMM(-0.28, 0, -0.2, 0.28, 0.13, 0.2, BLK, F.METAL, { bottom: true });
    b.boxMM(-0.285, 0.06, -0.205, 0.285, 0.075, 0.205, AL, F.METAL);
    for (const x of [-0.18, 0.18]) b.boxMM(x - 0.03, 0.05, 0.2, x + 0.03, 0.09, 0.215, AL, F.METAL);
    b.boxMM(-0.09, 0.05, 0.215, -0.07, 0.08, 0.25, 0x111111); b.boxMM(0.07, 0.05, 0.215, 0.09, 0.08, 0.25, 0x111111);
    b.boxMM(-0.09, 0.08, 0.23, 0.09, 0.1, 0.25, 0x111111);
    return b.build();
  }
  // the tray, the lid standing up at the back, the money
  b.boxMM(-0.28, 0, -0.2, 0.28, 0.07, 0.2, BLK, F.METAL, { bottom: true });
  b.boxMM(-0.26, 0.02, -0.18, 0.26, 0.068, 0.18, 0x2a1a1a);
  b.boxMM(-0.28, 0.07, -0.215, 0.28, 0.5, -0.185, BLK, F.METAL);
  b.boxMM(-0.26, 0.09, -0.186, 0.26, 0.48, -0.18, 0x2a1a1a);
  b.boxMM(-0.285, 0.065, -0.2, 0.285, 0.075, 0.205, AL, F.METAL);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) {
    const x = -0.24 + i * 0.122, z = -0.165 + j * 0.068, h = 0.11 + ((i * 7 + j * 3) % 3) * 0.008;
    b.boxMM(x, 0.04, z, x + 0.112, h, z + 0.06, 0x5f8f4a);
    b.boxMM(x + 0.045, 0.04, z - 0.002, x + 0.067, h + 0.002, z + 0.062, 0xe8e2c8);
  }
  return b.build();
}

export class MilOps {
  constructor(scene) {
    this.scene = scene;
    this.cur = null;                       // the chapter being played: { ch, def, B, member, lead, mates, step, pending }
    this.props = { van: null, men: [], at: null };
    this.cases = null;
    const d = G.save.data;
    if (typeof d.milStory !== 'number') d.milStory = 0;
    bus.on('leaveBase', () => this.clearProps());
    bus.on('missionComplete', (def) => {
      const c = this.cur;
      if (!c || def !== c.def) return;
      if (!c.remoteDone) this.send('mdone');
      this.cur = null;
    });
    bus.on('missionFailed', (def, why) => {
      const c = this.cur;
      if (!c || def !== c.def) return;
      if (!c.quietFail) this.send('mfail', { why: String(why || '').slice(0, 80), name: G.save.data.name || 'A crew member' });
      this.cur = null;
      this.clearProps();
    });
  }
  get chapter() { return Math.min(CHAPTERS.length, (G.save.data.milStory || 0) + 1); }
  // the planning board offers it in your own base while chapters are left
  available() { return !!(G.bases && G.bases.mineHere() && (G.save.data.milStory || 0) < CHAPTERS.length); }
  boardTitle() { const n = this.chapter; return `Chapter ${n}/${CHAPTERS.length}: ${CHAPTERS[n - 1].title}`; }
  boardText() {
    const n = this.chapter, C = CHAPTERS[n - 1];
    return `${C.desc} Pays ${fmtMoney(C.pay)} each${n === 1 ? ', cash, in a briefcase' : ', by QuickBuck'}. Solo, or bring friends online.`;
  }
  lobbyInfo(plan) {
    const n = Math.max(1, Math.min(CHAPTERS.length, plan.ch || 1)), C = CHAPTERS[n - 1];
    return { title: 'Military Ops', sub: `Chapter ${n}: ${C.title}`, target: C.target, approach: 'Whatever it takes. Nobody can ever know.', take: `${fmtMoney(C.pay)} each`,
      theme: { board: 0x2a3a1a, line: 0xb8d06a, title: 'Military Ops' } };
  }
  // what the Colonel says when you FaceTime him
  callLine() {
    const d = G.save.data;
    if ((d.milStory || 0) >= CHAPTERS.length) return "We're square. You've never met me. Have a good life.";
    if (!(d.bases || []).length) return "Wrong number. Unless you own somewhere quiet and underground. Then maybe call back.";
    return `Not on an open line. When you're ready for "${CHAPTERS[this.chapter - 1].title}", go to the planning board in your base.`;
  }
  def(ch, B) {
    const C = CHAPTERS[ch - 1];
    return { id: 'mil' + ch, contact: 'colonel', title: `Military Ops: ${C.title}`, pay: C.pay, mil: ch, desc: C.desc, intro: C.intro, outro: C.outro,
      steps: C.steps(B), payout: () => this.payout(ch) };
  }

  // ---------------------------------------------------------------- starting a chapter (heists.start hands it over)
  start(w, plan, asMember) {
    const M = G.missions, B = G.bases && G.bases.byId(w.id);
    if (!B) return;
    if (M.active) { G.ui.toast('Finish or abandon your current job first'); return; }
    const ch = Math.max(1, Math.min(CHAPTERS.length, plan.ch || this.chapter));
    const me = G.net && G.net.connected ? G.net.myId : 'me';
    const def = this.def(ch, B);
    this.cur = { ch, def, B, member: !!asMember, lead: asMember ? asMember.leader : me, mates: (plan.mates || []).filter((id) => id !== me), step: -1, pending: 0 };
    const c = this.cur;
    const go = (call) => { if (this.cur !== c || c.cancel || M.active) return; M.start(def, { noCall: !call }); };
    if (ch === 1 && G.bases.at === B) this.briefing(B, () => go(false));
    else go(true);                           // the Colonel FaceTimes the briefing
  }

  // ---------------------------------------------------------------- crew sync
  send(ev, extra) {
    const c = this.cur;
    if (!c || !c.mates.length || !G.net || !G.net.connected) return;
    for (const id of c.mates) G.net.send(Object.assign({ t: 'heist', to: id, ev, ch: c.ch, lead: c.lead }, extra || {}));
  }
  onNet(m) {
    if (m.ev !== 'mstep' && m.ev !== 'mdone' && m.ev !== 'mfail') return false;
    const c = this.cur, M = G.missions;
    if (!c || m.ch !== c.ch || m.lead !== c.lead) return true;
    const running = M.active && M.active.def === c.def;
    if (m.ev === 'mstep') { if (running) this.skipTo(m.n | 0); else c.pending = Math.max(c.pending, m.n | 0); }
    else if (m.ev === 'mdone') { c.remoteDone = true; if (running) this.skipTo(c.def.steps.length); else c.pending = c.def.steps.length; }
    else {
      c.quietFail = true;
      if (running) M.fail(`${m.name || 'Your crew'}: ${m.why || 'the job went wrong.'}`);
      else { c.cancel = true; this.cur = null; G.ui.toast(`🎖️ ${m.name || 'Your crew'} failed the job`); }
    }
    return true;
  }
  // someone else finished a step: tidy up what's left of it here and move on with them
  skipTo(n) {
    const c = this.cur, M = G.missions;
    let a = M.active, guard = 0;
    c.quiet = true;
    while (a && a.def === c.def && a.step < n && guard++ < 20) {
      this.tidy(a);
      M.next();
      a = M.active;
    }
    if (a && a.def === c.def) c.step = a.step;
    c.quiet = false;
  }
  tidy(a) {
    const s = a.def.steps[a.step], sd = a.stepData || {}, pc = G.player.char;
    if (!s) return;
    if ((s.type === 'kill' || s.type === 'defend') && sd.enemies) { for (const e of sd.enemies) if (!e.dead) G.npc.remove(e); sd.enemies = []; if (sd.queue) sd.queue = []; }
    if (s.type === 'destroy' && sd.targets) for (const v of sd.targets) if (!v.destroyed && !v.removed) G.vehicles.remove(v);
    if (s.type === 'steal' && sd.v && pc.vehicle !== sd.v) { G.vehicles.remove(sd.v); a.missionVehicle = { ghost: true }; } // they're driving theirs
  }
  update() {
    const c = this.cur, M = G.missions, a = M.active;
    if (!c || !a || a.def !== c.def) return;
    if (c.pending > a.step) { const n = c.pending; c.pending = 0; this.skipTo(n); return; }
    if (a.step !== c.step) { c.step = a.step; if (!c.quiet && a.step > 0) this.send('mstep', { n: a.step }); }
  }

  // ---------------------------------------------------------------- the money
  payout(ch) {
    const C = CHAPTERS[ch - 1], c = this.cur, d = G.save.data;
    if (!c || !c.member) { d.milStory = Math.max(d.milStory || 0, ch); G.save.dirty(); }
    let paid = false;
    if (ch === 1) { // the briefcase from the planning table
      G.save.addMoney(C.pay); G.ui.moneyPop(C.pay);
      if (G.qb) G.qb.log(C.pay, NAME, 'The briefcase (cash)');
      G.ui.toast(`💼 The briefcase is yours: ${fmtMoney(C.pay)} cash`, 4200);
      if (this.cases) for (const m of this.cases) m.visible = false;
      setTimeout(() => G.facetime.call('colonel', C.outro, null), 2600);
      return;
    }
    const pay = () => { if (paid) return; paid = true; if (G.qb) G.qb.receive(C.pay, NAME, `Military Ops: ${C.title}`); else { G.save.addMoney(C.pay); G.ui.moneyPop(C.pay); } };
    setTimeout(() => G.facetime.call('colonel', `${C.outro} Sending you ${fmtMoney(C.pay)} by QuickBuck now.`, pay), 2600);
    setTimeout(pay, 45000); // the money comes even if you never pick up
  }

  // ---------------------------------------------------------------- chapter 1: they come to you
  clearProps() {
    const p = this.props;
    if (p.van && !p.van.removed) G.vehicles.remove(p.van);
    for (const m of p.men) G.npc.remove(m);
    p.van = null; p.men = []; p.at = null;
    if (this.cases) for (const m of this.cases) m.visible = false;
  }
  briefcase(x, z, open) {
    if (!this.cases) {
      this.cases = [caseGeo(false), caseGeo(true)].map((g) => { const m = new THREE.Mesh(g, MAT.city); m.visible = false; this.scene.add(m); return m; });
    }
    this.cases.forEach((m, i) => { m.position.set(x, 0.92, z); m.rotation.y = 0; m.visible = (i === 1) === open; });
  }
  suit(model, x, z, yaw, look) {
    const c = new Character(model, x, z, yaw);
    c.paint = look; c.paint2 = SUIT[1]; c.skin = [0.93, 0.74, 0.58];
    c.keep = true; c.noCash = true; c.invulnerable = true; c.mission = true; c.friendly = true;
    c.y = 0; c.hidden = true;
    G.npc.add(c);
    this.props.men.push(c);
    return c;
  }
  briefing(B, onDone) {
    const I = B.inside, P = G.player, pc = P.char, CS = G.cutscene, self = this;
    const [lx, lz] = I.lift, ps = I.parkSpot, [tx, tz] = I.table;
    const ox = tx - 27, oz = tz;
    if (pc.vehicle) P.exitVehicle(false);
    P.activity = null; P.aiming = false; pc.pose.aim = false;
    this.clearProps();
    this.props.at = B;
    const caseAt = [tx + 5.2, tz + 2.7], me = [tx + 4.3, tz + 5.3];
    const spot = [[tx + 7.3, tz + 3.1], [tx + 8.2, tz + 0.4], [tx + 7.6, tz + 5.6]];
    const you = G.save.data.name || 'You';
    CS.play('milops', function* () {
      // shot 1: the lift comes down the shaft with an olive van on it
      const van = G.vehicles.spawn('swatvan', lx, lz, Math.PI / 2, OLIVE);
      van.keep = true; van.noEnter = true; van.static = true; van.mission = true; van.y = UP;
      self.props.van = van;
      const men = [self.suit('cit04', lx, lz, 0, SUIT[0]), self.suit('male', lx, lz, 0, SUIT[1]), self.suit('male', lx, lz, 0, SUIT[1])];
      B.inAnim = null; B.inPad.position.y = UP;
      pc.x = me[0]; pc.z = me[1]; pc.vx = pc.vz = 0; pc.y = 0;
      bus.emit('sound', 'elevator');
      let t = 0;
      CS.tasks.push((dt) => {
        t += dt > 50 ? DROP : Math.min(dt, 0.1);
        const y = UP * (1 - ss(t / DROP));
        B.inPad.position.y = y; van.y = y;
        return t >= DROP;
      });
      CS.cut(lx + 13, 1.3, lz + 8.5, lx, UP * 0.7, lz);
      CS.glide(lx + 11.5, 1.7, lz + 7.5, lx, 1.2, lz, 0.55);
      yield () => t >= DROP;
      B.inPad.position.y = 0; van.y = 0;
      yield 0.5;
      // shot 2: it drives off the lift and parks
      CS.cut(ps.x + 3, 2.1, ps.z + 8, lx + 4, 1.2, lz);
      let parked = false;
      CS.tasks.push(() => { CS.cam.tLook.set(van.x, 1.2, van.z); CS.cam.lerp = 3; return parked || !CS.active; });
      yield CS.driveAlong(van, [[lx, lz], [lx + 7, lz + 1], [ps.x - 7, ps.z], [ps.x, ps.z]], 7);
      parked = true;
      yield 0.6;
      // shot 3: three suits get out
      const back = van.def.len / 2 + 0.9;
      const out = [van.doorPos(1), van.doorPos(-1), [van.x - Math.sin(van.yaw) * back, van.z - Math.cos(van.yaw) * back]];
      G.vehicles.door(van, 1, 0, 0); G.vehicles.door(van, 1, 0.15, 1); G.vehicles.door(van, 1, 0.3, 2);
      bus.emit('sound', 'door', van.x, van.z);
      men.forEach((m, i) => { m.x = out[i][0]; m.z = out[i][1]; m.y = 0; m.hidden = false; m.pose.state = 'stand'; m.yaw = Math.PI / 2; });
      CS.cut(ps.x + 7.5, 1.4, ps.z - 4.5, ps.x, 1.3, ps.z);
      CS.glide(ps.x + 8.5, 1.6, ps.z - 3.5, ps.x + 2, 1.4, ps.z, 0.5);
      yield 0.5;
      CS.walkTo(men[0], ox + 14, oz + 1.2, 1.5); CS.walkTo(men[1], ox + 13.2, oz - 0.6, 1.5); CS.walkTo(men[2], ox + 12.4, oz + 0.4, 1.5);
      men[0].pose.reach = 0.3;
      yield 2.6;
      // shot 4 (cut): the planning room, the Colonel puts the case on the table
      CS.tasks = []; // stop the walks from shot 3 (they'd keep pulling the men back to the doorway)
      men.forEach((m, i) => { m.x = spot[i][0] - (i ? 0 : 1.8); m.z = spot[i][1] + (i ? 0 : 1.2); m.vx = m.vz = 0; m.yaw = Math.atan2(me[0] - m.x, me[1] - m.z); });
      pc.x = me[0]; pc.z = me[1]; pc.yaw = Math.atan2(spot[0][0] - me[0], spot[0][1] - me[1]);
      const mx = (me[0] + spot[0][0]) / 2, mz = (me[1] + spot[0][1]) / 2;
      CS.cut(mx - 3.6, 1.75, mz + 3.4, mx, 1.3, mz);
      CS.glide(mx - 3.0, 1.7, mz + 2.9, mx, 1.35, mz, 0.3);
      yield CS.walkTo(men[0], spot[0][0], spot[0][1], 1.3);
      men[0].yaw = Math.atan2(caseAt[0] - men[0].x, caseAt[1] - men[0].z); men[0].pose.reach = 0.7;
      yield 0.5;
      self.briefcase(caseAt[0], caseAt[1], false);
      bus.emit('sound', 'ui');
      yield 0.4;
      men[0].pose.reach = 0; men[0].yaw = Math.atan2(me[0] - men[0].x, me[1] - men[0].z);
      const line = function* (who, text, extra = 0) { CS.say(who, text); yield 1.2 + text.length * 0.042 + extra; };
      yield* line(NAME, "So this is the hole everyone's been whispering about. Deep. Quiet. Nobody looking. I like it.");
      yield* line(NAME, "Colonel Hayes. Officially, I'm at a budget meeting in Virginia right now.");
      CS.cut(spot[0][0] + 1.6, 1.7, spot[0][1] - 1.4, me[0], 1.45, me[1]);
      yield* line(NAME, "My unit has problems it can't fix with its own people. Paperwork. Oversight. Inspectors. You don't have any of those.");
      // you're not sold
      CS.cut(me[0] - 1.2, 1.65, me[1] - 1.7, me[0], 1.5, me[1]);
      pc.yaw += 0.7;
      yield* line(you, "Look... soldiers in my base, a colonel with no name tag. This is the kind of thing people disappear over. I don't know, man.");
      CS.cut(spot[1][0] - 1.5, 1.7, spot[1][1] + 1.2, spot[1][0], 1.55, spot[1][1]);
      yield* line('Aide', "Told you, sir. Civilians get cold feet.");
      CS.cut(mx - 3.0, 1.7, mz + 2.9, mx, 1.35, mz);
      pc.yaw -= 0.7;
      yield* line(NAME, "Everybody does. Until they see what's in the case.");
      // the case opens: it's full of money
      men[0].pose.reach = 0.6;
      CS.cut(caseAt[0] - 0.7, 1.75, caseAt[1] + 0.95, caseAt[0], 0.98, caseAt[1] - 0.05);
      CS.glide(caseAt[0] - 0.5, 1.55, caseAt[1] + 0.75, caseAt[0], 1.0, caseAt[1] - 0.05, 0.4);
      yield 0.5;
      self.briefcase(caseAt[0], caseAt[1], true);
      bus.emit('sound', 'cash');
      yield 0.6;
      men[0].pose.reach = 0;
      yield* line(NAME, 'Fifty thousand. Cash. For one evening of work.', 0.4);
      CS.cut(me[0] - 1.2, 1.65, me[1] - 1.7, me[0], 1.5, me[1]);
      yield* line(you, "...Okay. I'm listening.");
      CS.cut(mx - 3.6, 1.8, mz + 3.4, spot[0][0], 1.45, spot[0][1]);
      yield* line(NAME, 'Blackline. Private contractors. They lifted a crate of our prototype rifles off Pier 7 at the Port. On paper, that crate never left the armory.');
      yield* line(NAME, 'Bring their truck back here with the crate in it. The case stays on this table until you do.');
      CS.say(null);
    }, () => {
      // skipped or not, everything ends up where the scene leaves it
      const van = self.props.van;
      if (van && !van.removed) { van.x = ps.x; van.z = ps.z; van.yaw = ps.yaw; van.y = 0; van.speed = 0; van.vx = van.vz = 0; for (const s of [0, 1, 2]) G.vehicles.door(van, 0, 0, s); }
      self.props.men.forEach((m, i) => { m.hidden = false; m.x = spot[i][0]; m.z = spot[i][1]; m.y = 0; m.vx = m.vz = 0; m.pose.reach = 0; m.yaw = Math.atan2(me[0] - m.x, me[1] - m.z); });
      B.inPad.position.y = 0;
      self.briefcase(caseAt[0], caseAt[1], true);
      pc.x = me[0]; pc.z = me[1]; pc.y = 0; pc.vx = pc.vz = 0;
      if (onDone) onDone();
    });
  }
}
