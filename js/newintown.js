// New in Town: Qubebe shows you how the city works, right after the guide (tutorial.js) and before Tony calls. He lends
// you one of his warehouses, has you order something better from Zamazama, puts up a shooting range in the car bay
// (targets, a crate to hide behind, a machine that throws foam balls at you) and helps you buy your first home online.
// Nothing depends on it: skip it and his Q stays on the map, for when you change your mind.
import * as THREE from './three.js';
import { G, bus, dist, clamp, fmtMoney, pick, how } from './game.js';
import { Steps, touch, key, bar, PHONE } from './steps.js';
import { GeoBuilder, F } from './models.js';
import { MAT } from './render.js';
import { WEAPONS } from './weapons.js';
import { Character } from './characters.js';
import { ActorBrain } from './scenes.js';
import { QUBEBE } from './heistlead.js';
import { poiToWorld } from './map.js';

const WH = 'wh3', GUN = 'smg', HOME = 'mango', GIFT = 2600;
const FLOOR = 0.19, LINE = [-7, 7.4], CRATE = [-8.7, -5.3, 4.1, 5.0], CTOP = 1.08; // in the warehouse's own coordinates (its door is on +z)
const MACHINE = [-7.1, -9.1], SPOTS = [[-11.4, -4.2], [-9.7, -7.6], [-7.1, -5.4], [-5.5, -8.2], [-1.9, -7.4]];
const HERE = ['meet', 'shop', 'drone', 'aim', 'cover', 'lean']; // the steps with Qubebe in the room

export class NewInTown extends Steps {
  constructor(scene) {
    super(scene, { kick: 'New in Town', saveAs: 'nit', skip: 'Skip story', low: 0xffb066, high: 0xff3f9e });
    this.scene = scene; this.wait = 0; this.q = null; this.set = null; this.balls = []; this.hits = 0; this.said = {};
    this.titles = { go: 'Meet Qubebe', meet: 'Meet Qubebe', shop: 'Shopping', drone: 'Shopping', aim: 'Target practice', cover: 'Take cover', lean: 'Take cover', estate: 'A place of your own', home: 'A place of your own', up: 'A place of your own' };
    const d = () => G.save.data, app = (a) => `#phone [data-a=app][data-v=${a}]`, open = () => G.phone.open;
    this.steps = [
      { id: 'go', text: () => (this.riding() ? (this.close(16) ? 'Park here and walk in' : `Drive to ${this.w.name}. Follow the line`) : this.close(26) ? `Walk into ${this.w.name}` : how('Get a car: tap the door of any car, or call your own with ZZ Car on your phone', 'Get in a car. Any car, or call your own with ZZ Car on your phone')),
        foot: () => (touch() ? '' : this.riding() ? (this.close(16) ? key('F') : '') : this.close(26) ? '' : key('F')),
        at: () => ({ x: this.w.walkDoor[0], z: this.w.walkDoor[1], r: 2.4 }), route: () => this.w.name, done: () => !this.riding() && this.close(9) },
      { id: 'meet', text: () => 'Qubebe is waiting inside', at: () => (this.q ? { x: this.q.x, z: this.q.z, r: 1.1 } : null), start: () => { this.met = false; }, done: () => this.met, back: () => this.far() },
      { id: 'shop', text: () => (!open() ? 'Take out your phone' : G.phone.app !== 'zama' ? 'Open Zamazama. It sells nearly everything' : G.phone.zshop !== 'ammo' ? 'Go to AmmoStation' : `Order the ${WEAPONS[GUN].name}. Qubebe pays`),
        foot: () => (touch() || open() ? '' : key('Tab')), start: () => { const gap = WEAPONS[GUN].price - d().money; if (gap > 0 && !this.armed()) G.save.addMoney(gap); },
        hint: () => (!open() ? [PHONE()] : G.phone.app !== 'zama' ? [app('zama')] : G.phone.zshop !== 'ammo' ? ['#phone [data-a=zshop][data-v=ammo]'] : [`#phone [data-a=buy][data-v=${GUN}]`]), done: () => this.armed() || this.coming() },
      { id: 'drone', text: () => 'A drone brings it. They find you wherever you are', done: () => this.armed(), back: () => (!this.coming() && !this.armed() ? 'shop' : null) },
      { id: 'aim', text: () => (!this.onFloor() ? 'Go stand on the yellow line' : !G.player.isGun() ? (touch() ? bar.text('your new gun') : 'Take out your new gun') : `${how('Aim, then fire', 'Hold the right mouse button to aim, click to shoot')}. ${this.down} of ${SPOTS.length} targets`),
        foot: () => (touch() ? '' : !this.onFloor() ? '' : !G.player.isGun() ? key(String(Math.max(1, G.ui.slots.findIndex((s) => s.id === GUN) + 1))) : G.pad.on ? key('L2', 'R2') + key('R') : key('Hold right click') + key('Click') + key('R')),
        hint: () => (!touch() ? [] : G.player.isGun() ? (G.player.aiming ? ['.tbtn[data-act=fire]'] : ['.tbtn[data-act=aim]']) : !this.onFloor() ? [] : [bar.open() ? bar.slot(GUN) : '#invbar .sel']), tip: () => (touch() && this.onFloor() && !G.player.isGun() ? bar.tip(GUN) : null), at: () => (this.onFloor() ? null : this.spot(LINE[0], LINE[1], 1.2)),
        start: () => { if (G.phone.open) G.phone.toggle(false); this.load(); this.raise(5); this.tell('aim', 'There! Now the noise. Stand on the yellow line. Those boards never did anything to you, but still.'); }, done: () => this.down >= SPOTS.length, back: () => this.far() },
      { id: 'cover', text: () => how('Walk up to the crate and tap it to take cover', 'Walk up to the crate and press Z to take cover', 'Walk up to the crate and press {o} to take cover'), foot: () => (touch() ? '' : key('Z')), at: () => this.spot((CRATE[0] + CRATE[1]) / 2, CRATE[3] + 0.75, 0.9),
        start: () => { this.load(); this.tell('cover', 'Very good! But boards do not shoot back. My machine does. Quick, behind the crate!'); }, done: () => G.cover.on, back: () => this.far() },
      { id: 'lean', text: () => (!G.cover.on ? how('Back behind the crate: tap it', 'Back behind the crate') : `Aim to come up, let go to hide. ${this.down} of 4 targets`), foot: () => (touch() ? '' : !G.cover.on ? key('Z') : G.pad.on ? key('L2', 'R2') : key('Hold right click') + key('Click')),
        hint: () => (touch() && G.cover.on ? ['.tbtn[data-act=aim]'] : []), at: () => (G.cover.on ? null : this.spot((CRATE[0] + CRATE[1]) / 2, CRATE[3] + 0.75, 0.9)), start: () => { this.raise(2, 4); this.fireT = 1.6; }, done: () => this.down >= 4, back: () => this.far() },
      { id: 'estate', text: () => { const u = this.unit(); return !open() ? 'Now a bed. Take out your phone again' : G.phone.app !== 'homes' ? 'Open Estates: every home in the city, for sale online' : `Buy ${u.name} at ${this.home().name} for ${fmtMoney(u.price)}`; },
        foot: () => (touch() || open() ? '' : key('Tab')), hint: () => (!open() ? [PHONE()] : G.phone.app !== 'homes' ? [app('homes')] : [`#phone [data-a=ebuy][data-v="${this.unit().id}"]`]),
        start: () => { this.fold(); const gap = this.unit().price - d().money; if (gap > 0 && !this.owns()) { G.save.addMoney(gap); G.ui.moneyPop(gap); } this.tell('estate', 'Bravo! You shoot like an architect. Now you need a bed. You buy those on the phone too. I put in what is missing.'); }, done: () => this.owns() },
      { id: 'home', text: () => (this.riding() ? `Go home: ${this.home().name}` : `Go home: ${this.home().name}. Walk, or take a car`), at: () => ({ x: this.home().doorX, z: this.home().doorZ, r: 2.2 }), route: () => this.home().name, start: () => { if (G.phone.open) G.phone.toggle(false); }, done: () => !!G.homes.at || (!this.riding() && dist(G.player.char.x, G.player.char.z, this.home().doorX, this.home().doorZ) < 3.5) },
      { id: 'up', text: () => (this.inLobby() ? `Take the elevator up to ${this.unit().name}` : 'Go inside'), foot: () => (touch() ? '' : key('E')), at: () => (this.inLobby() ? null : { x: this.home().doorX, z: this.home().doorZ, r: 1.6 }), done: () => !!(G.homes.at && G.homes.at.H === this.home() && G.homes.at.dest && G.homes.at.dest.k !== 'lobby') },
    ];
  }

  // ---------------------------------------------------------------- what the steps look at
  // his warehouse: the one he lends you, one you own already, or Overtown Freight
  get w() { const d = G.save.data, id = (d.qubebe && d.qubebe.loan) || (d.warehouses || [])[0] || WH; return G.heists.whs.find((w) => w.id === id) || G.heists.whs[0]; }
  home() { return this._home || (this._home = G.map.homes.find((h) => h.id === HOME)); }
  unit() { return this.home().units[0]; }
  inLobby() { const H = this.home(), c = G.player.char, [x, z] = poiToWorld(H, 0, H.lobby.elevZ); return !!G.homes.at || dist(c.x, c.z, x, z) < dist(H.doorX, H.doorZ, x, z) - 1; }
  owns() { return G.save.data.homes.owned.includes(this.unit().id); }
  riding() { return !!G.player.char.vehicle; }
  close(r) { const c = G.player.char, w = this.w; return dist(c.x, c.z, w.walkDoor[0], w.walkDoor[1]) < r || this.inside(); }
  inside(c = G.player.char) { const r = this.w.rect; return c.x > r.x0 && c.x < r.x1 && c.z > r.z0 && c.z < r.z1 && c.y < 5; }
  far() { return this.close(45) ? null : 'go'; }
  armed() { return !!G.save.data.inv.weapons[GUN]; }
  coming() { return G.drones.orders.some((o) => o.items && o.items.some((q) => q.it.weapon === GUN)); }
  onFloor() { const [x, z] = this.local(G.player.char); return this.inside() && x < 0 && z > 3; }
  local(p) { const w = this.w, c = Math.cos(w.yaw), s = Math.sin(w.yaw), dx = p.x - w.cx, dz = p.z - w.cz; return [dx * c - dz * s, dx * s + dz * c]; }
  spot(lx, lz, r) { const [x, z] = poiToWorld(this.w, lx, lz); return { x, z, r, y: FLOOR + 0.03 }; }
  // nobody calls the police over practice in here
  practice(x, z) { return this.on && (this.id === 'aim' || this.id === 'cover' || this.id === 'lean') && this.inside({ x, z, y: 0 }); }
  tell(k, text) { if (this.said[k]) return; this.said[k] = 1; G.scenes.chatter('qubebe', text); if (this.q && this.q.brain) { this.q.brain.face = 'player'; this.q.brain.talking = clamp(text.length * 0.055, 2, 6); } }
  load() { const w = G.save.data.inv.weapons, W = WEAPONS[GUN]; if (w[GUN] && w[GUN].mag + w[GUN].reserve < W.mag * 3) { w[GUN].reserve = W.mag * 3; bus.emit('invChanged'); } }

  // ---------------------------------------------------------------- how it starts and ends
  after(sec) { const d = G.save.data; if (d.nitDone || this.on) { this.tony(5); return; } d.nitDue = 1; G.save.dirty(); this.wait = sec; }
  tony(sec) { setTimeout(() => { if (G.story && !G.tutorial.on && !this.on) G.story.introCall(); }, sec * 1000); }
  call() {
    const d = G.save.data; delete d.nitDue; G.save.dirty(); let chose = 0;
    const yes = () => { chose = 1; this.accept(); return { lines: [`Wonderful! ${this.w.name}, it is on your map. I put the coffee on.`] }; }, no = () => { chose = 2; return { lines: ['Ha! Confident. I like it. If you change your mind, look for the Q on your map.'] }; };
    G.facetime.call('qubebe', [`Hello, hello! ${d.name || 'My friend'}, yes? I am Qubebe. I draw buildings, and I lend them to people I like.`, 'You are new here. I can tell, you walk like a tourist.', 'Come to my warehouse! I show you how this city works. Shopping, shooting, a bed of your own. Ten minutes. Yes?'],
      (answered) => { if (chose === 1) return; if (answered && !chose) this.accept(); else this.decline(); }, [{ label: 'Show me', fn: yes }, { label: 'I know my way', fn: no }]);
  }
  accept() {
    const d = G.save.data, s = d.qubebe || (d.qubebe = {}); if (!(d.warehouses || []).length && !s.loan) s.loan = WH; s.called = 1; delete d.nitSkip; G.save.dirty(); this.begin(0);
  }
  decline() { const d = G.save.data; d.nitSkip = 1; G.save.dirty(); this.tony(5); }
  // (from the Q on the map, the Progress page or the admin cheats)
  restart(i = 0) { this.said = {}; delete G.save.data.nitDone; this.accept(); if (i) this.begin(i); }
  begin(i) { if (this.on) this.release(); this.said = {}; super.begin(i); }
  ended(done) {
    const d = G.save.data; this.fold();
    if (!done) { d.nitSkip = 1; G.save.dirty(); G.ui.toast('Story skipped. The Q on your map brings it back'); this.tony(6); return; }
    d.nitDone = 1; delete d.nitSkip; G.save.dirty(); G.ui.bigText('Welcome home', '#ff3f9e', 'Miami is yours now. Go and take it'); bus.emit('sound', 'passed');
    setTimeout(() => G.ui.toast('This is where you change clothes, sleep and get your health back', 6000), 4200);
    setTimeout(() => G.phone.message('qubebe', `You have a gun, a bed and a friend. That is a good first day! ${this.w.name} stays open for you. On the back wall is a very big screen: press Plan Heist when you want something bigger.`, null), 11000);
    this.tony(24);
  }
  // his letter on the map, for as long as you said no
  get pin() { const d = G.save.data; if (this.on || d.nitDone || !d.nitSkip) return null; const w = this.w; return { x: w.walkDoor[0], z: w.walkDoor[1], letter: 'Q', color: '#ffb066', name: 'Qubebe', label: 'New in Town: how this city works' }; }
  // for the Progress page: it looks like the other stories there
  get line() { const d = G.save.data, n = 3; if (!this.on && !d.nitDone && !d.nitSkip) return null; const k = d.nitDone ? n : !this.on ? 0 : this.i < 4 ? 0 : this.i < 7 ? 1 : 2; return { key: 'nit', letter: 'Q', color: '#ffb066', name: 'Qubebe', unlocked: true, done: !!d.nitDone, chapter: k, chapters: [1, 2, 3], current: { title: this.on ? this.titleOf(this.id) : 'New in Town' }, pin: this.pin || (this.on ? this.steps[this.i].at && this.steps[this.i].at() : null) }; }

  // ---------------------------------------------------------------- him, and the range
  each(dt) {
    if (this.id === 'meet' && this.q && !this.met && !this.riding() && !G.police.stars && G.player.char.grounded && dist(G.player.char.x, G.player.char.z, this.q.x, this.q.z) < 5.5 && !this.busy() && !G.phone.open) this.hello();
    if (this.set) this.range(dt);
  }
  update(dt) {
    const d = G.save.data, P = G.player;
    if (!this.on && d.nitDue) { if (this.wait <= 0) this.wait = 4; if (this.calm() && (this.wait -= dt) <= 0) this.call(); }
    const pin = !this.on && this.pin, want = pin || (this.on && HERE.includes(this.id)), near = this.close(70);
    if (want && near && !this.q) this.arrive(); if (this.q && (!near || (!want && !this.close(24)))) this.leave();
    G.cover.lesson = this.on && (this.id === 'cover' || this.id === 'lean');
    if (this.on && ['shop', 'drone', 'aim', 'cover', 'lean'].includes(this.id) && near) this.unfold(); else if (this.set && !this.on) this.fold();
    if (pin && this.q && !P.char.vehicle && P.state === 'alive' && !this.busy() && dist(P.char.x, P.char.z, this.q.x, this.q.z) < 2.6) G.places.setPrompt('Talk to Qubebe', () => { this.restart(this.at('meet')); }, this.q);
    super.update(dt);
  }
  calm() { const P = G.player; return P.state === 'alive' && !P.cinematic && !this.busy() && !G.police.stars && !G.ui.dialogOpen && !G.minimap.isOpen && !G.heists.lobby.open && !G.tutorial.on && !(G.races && G.races.active) && !(P.char.vehicle && P.char.vehicle.def.air); }
  arrive() {
    const w = this.w, [x, z] = poiToWorld(w, 5.6, 6.4), c = this.q = new Character(QUBEBE.model, x, z, w.yaw); c.hat = QUBEBE.look().hat;
    c.y = FLOOR; c.keep = true; c.noCash = true; c.invulnerable = true; c.friendly = true; c.mission = true; c.brain = new ActorBrain(c); c.brain.face = 'player'; c.brain.act = null; G.npc.add(c);
    if (this.on && this.i > this.at('meet')) this.stand();
  }
  stand() { const [x, z] = poiToWorld(this.w, -1.6, 8.6); if (this.q && this.q.brain) { this.q.brain.goal = [x, z]; this.q.brain.speed = 1.6; this.q.brain.waitFor = 0; } }
  leave() { G.npc.remove(this.q); this.q = null; }
  hello() {
    const me = this; this.met = null;
    G.scenes.play(function* (S) {
      S.actor('qubebe', null, 0, 0, 0, { adopt: me.q }); S.act('qubebe', 'wave');
      yield S.say('qubebe', 'There you are! Come in, come in. Do not touch the forklift.'); S.act('qubebe', null);
      yield S.say('qubebe', 'So. In this city there are three things. What you carry, where you hide, and where you sleep.');
      yield S.say('qubebe', `We start with the first. That little pistol? For shops. You want a ${WEAPONS[GUN].name}.`);
      if (!me.armed()) { G.save.addMoney(GIFT); G.ui.moneyPop(GIFT); }
      yield S.say('qubebe', `Nobody goes to a store anymore. You order it. Here is ${fmtMoney(GIFT)}. Zamazama, AmmoStation. Go on!`);
    }, { onEnd: () => { this.met = true; if (this.q) { this.q.brain.face = 'player'; this.q.brain.act = null; this.stand(); } } });
  }

  // the range: five boards on hinges, a crate, a yellow line and the machine
  unfold() {
    if (this.set) return; const w = this.w, g = new THREE.Group(); g.position.set(w.cx, 0, w.cz); g.rotation.y = w.yaw; this.scene.add(g);
    const mesh = (fn) => { const b = new GeoBuilder(); fn(b); const m = new THREE.Mesh(b.build(), MAT.city); m.castShadow = m.receiveShadow = true; return m; };
    g.add(mesh((b) => {
      const [x0, x1, z0, z1] = CRATE, W = 0xa9793f, D = 0x7d5628, y = FLOOR; b.boxMM(x0 + 0.05, y, z0 + 0.05, x1 - 0.05, y + CTOP - FLOOR - 0.03, z1 - 0.05, W, F.WOOD);
      for (const z of [z0, z1 - 0.06]) { b.boxMM(x0, y + 0.02, z, x1, y + 0.16, z + 0.06, D, F.WOOD); b.boxMM(x0, CTOP - 0.17, z, x1, CTOP - 0.02, z + 0.06, D, F.WOOD); for (let k = 0; k <= 4; k++) { const x = x0 + (x1 - x0 - 0.14) * k / 4; b.boxMM(x, y, z - 0.005, x + 0.14, CTOP - 0.02, z + 0.065, D, F.WOOD); } }
      for (const x of [x0, x1 - 0.06]) { b.boxMM(x, y, z0, x + 0.06, CTOP - 0.02, z1, D, F.WOOD); } b.boxMM(x0 - 0.02, CTOP - 0.04, z0 - 0.02, x1 + 0.02, CTOP, z1 + 0.02, W, F.WOOD);
      b.boxMM(-10.6, FLOOR + 0.012, LINE[1] - 0.08, -3.4, FLOOR + 0.022, LINE[1] + 0.08, 0xffd23f, 255);
      const [mx, mz] = MACHINE; b.boxMM(mx - 0.42, FLOOR, mz - 0.36, mx + 0.42, 0.95, mz + 0.36, 0x2fb6c8, F.METAL); b.boxMM(mx - 0.46, 0.92, mz - 0.4, mx + 0.46, 0.99, mz + 0.4, 0xf4efe2, F.METAL); b.cyl(mx, 1.18, mz + 0.42, 0.15, 0.85, 22, 0xf4efe2, F.METAL, 'z'); b.cyl(mx, 1.18, mz + 0.85, 0.115, 0.012, 22, 0x16181c, 255, 'z');
      b.cyl(mx, 1.0, mz - 0.1, 0.22, 0.42, 24, 0xffd23f, F.METAL, 'y', 0.4); for (const s of [-1, 1]) b.cyl(mx + s * 0.44, FLOOR + 0.17, mz - 0.1, 0.17, 0.08, 20, 0x17181c, F.RUBBER, 'x');
    }));
    const board = () => mesh((b) => { b.boxMM(-0.04, 0, -0.03, 0.04, 0.72, 0.03, 0x8a6a42, F.WOOD); const R = [[0.46, 0xf6f1e4], [0.36, 0xff4fa0], [0.25, 0xf6f1e4], [0.13, 0xff4fa0]]; R.forEach(([r, c], i) => b.cyl(0, 1.12, i * 0.008, r, 0.05, 36, c, F.WOOD, 'z')); });
    const S = this.set = { g, boards: [], ball: new THREE.SphereGeometry(0.075, 14, 10), mat: new THREE.MeshLambertMaterial({ color: 0xffe04a }) };
    for (const [x, z] of SPOTS) {
      const m = board(); m.position.set(x, FLOOR, z); m.rotation.x = -1.5; g.add(m); const [wx, wz] = poiToWorld(w, x, z), o = { m, k: 0, up: false };
      o.tg = { isTarget: true, assist: true, on: false, r: 0.5, x: wx, y: FLOOR + 1.12, z: wz, hit: (dmg, who) => { if (who === G.player.char) this.hitBoard(o); } }; G.weapons.targets.push(o.tg); S.boards.push(o);
    }
    const a = poiToWorld(w, CRATE[0], CRATE[2]), c = poiToWorld(w, CRATE[1], CRATE[3]); S.col = G.city.collider(a[0], a[1], c[0], c[1], CTOP, 'wall');
    if (this.id === 'aim') this.raise(5); if (this.id === 'lean') this.raise(2, 4);
  }
  fold() {
    const S = this.set; if (!S) return; this.set = null; G.cover.leave(); G.city.removeCollider(S.col); for (const o of S.boards) { const i = G.weapons.targets.indexOf(o.tg); if (i >= 0) G.weapons.targets.splice(i, 1); }
    this.scene.remove(S.g); S.g.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); S.ball.dispose(); S.mat.dispose(); this.balls = [];
  }
  // so many of them stand up at once, until you've had `need`
  raise(n, need = SPOTS.length) { this.down = 0; this.need = need; if (!this.set) return; for (const o of this.set.boards) o.up = o.tg.on = false; for (let i = 0; i < n; i++) this.pop(); }
  pop() { const L = this.set.boards.filter((o) => !o.up && o !== this.last); const o = pick(L); if (o) { o.up = true; o.tg.on = true; } }
  hitBoard(o) {
    if (!o.up || (this.id === 'lean' && !G.cover.on)) return; o.up = o.tg.on = false; this.last = o; this.down++; bus.emit('sound', 'ping'); bus.emit('sound', 'thud', o.tg.x, o.tg.z); G.weapons.sparks(o.tg.x, o.tg.y, o.tg.z, 8, [1, 0.45, 0.75]);
    if (this.id === 'lean' && this.down + this.set.boards.filter((q) => q.up).length < this.need) setTimeout(() => { if (this.set && this.id === 'lean') this.pop(); }, 500);
    this.load();
  }
  range(dt) {
    const S = this.set, w = this.w; for (const o of S.boards) { o.k += ((o.up ? 1 : 0) - o.k) * Math.min(1, dt * (o.up ? 9 : 14)); o.m.rotation.x = -1.5 * (1 - o.k); }
    // the machine: a ball whenever it can see you
    const pc = G.player.char, [lx, lz] = this.local(pc);
    if (this.id === 'lean' && !this.busy() && this.inside() && (this.fireT -= dt) <= 0) {
      this.fireT = G.cover.hidden ? 1.9 : 1.15; const [mx, mz] = MACHINE, dx = lx - mx, dz = lz - mz - 0.9, l = Math.hypot(dx, dz) || 1, v = 15, m = new THREE.Mesh(S.ball, S.mat); m.position.set(mx, 1.18, mz + 0.9); S.g.add(m);
      this.balls.push({ m, vx: dx / l * v, vz: dz / l * v, vy: 1.6 + (Math.random() - 0.5) * 0.5, t: 0 }); const [sx, sz] = poiToWorld(w, mx, mz); bus.emit('sound', 'hop', sx, sz);
    }
    for (let i = this.balls.length - 1; i >= 0; i--) {
      const b = this.balls[i], p = b.m.position; b.t += dt; b.vy -= 5.5 * dt; const z0 = p.z; p.x += b.vx * dt; p.y += b.vy * dt; p.z += b.vz * dt;
      if (p.y < FLOOR + 0.08) { p.y = FLOOR + 0.08; b.vy = Math.abs(b.vy) * 0.55; b.vx *= 0.8; b.vz *= 0.8; }
      if (p.y < CTOP && z0 <= CRATE[2] - 0.05 && p.z > CRATE[2] - 0.08 && p.x > CRATE[0] && p.x < CRATE[1]) { p.z = CRATE[2] - 0.09; b.vz *= -0.35; bus.emit('sound', 'hop', pc.x, pc.z); }
      if (!b.done && b.t < 2 && Math.hypot(p.x - lx, p.z - lz) < 0.5 && p.y < pc.y + (G.cover.hidden ? 0.95 : 1.85)) { b.done = true; b.vz *= -0.3; b.vx *= 0.4; b.vy = 1.5; G.weapons.shake = Math.max(G.weapons.shake, 0.25); bus.emit('sound', 'punch', pc.x, pc.z); if (this.q) G.ui.speech(this.q, pick(['Bonk!', 'That one was a bullet!', 'Down! Get down!', 'Ouch. Foam, but still.'])); }
      if (b.t > 4.5 || Math.abs(p.z) > 11.4 || Math.abs(p.x) > 14.4) { S.g.remove(b.m); this.balls.splice(i, 1); }
    }
  }
}
