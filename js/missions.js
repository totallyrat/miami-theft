// Missions: contacts give jobs over the phone, steps are small state machines.
import * as THREE from './three.js';
import { G, rand, pick, chance, dist, angDiff, bus, fmtMoney, clamp } from './game.js';
import { Character } from './characters.js';
import { GeoBuilder, F } from './models.js';
import { MAT } from './render.js';
import { poiToWorld } from './map.js';
import { VEH } from './vehicles.js';

export const CONTACTS = {
  tony: { name: 'Tony "Flamingo" Moretti', avatar: '🦩', color: '#ff5fa2', bio: 'Runs Star Island. Owns half the cops and all of the flamingos.' },
  rosa: { name: 'Rosa Delgado', avatar: '🔧', color: '#ff8a00', bio: 'Chop shop queen of Allapattah. Never asks where a car came from.' },
  mike: { name: 'Big Mike', avatar: '🏍️', color: '#3dff8b', bio: 'Owns Wheelie World. Has not touched the ground with his front wheel since 2009.' },
  neon: { name: 'DJ Neon', avatar: '🎧', color: '#29f0ff', bio: 'Runs Club Neon in Wynwood. Needs things moved. Quietly. Loudly.' },
  reyes: { name: 'Captain Reyes', avatar: '👮', color: '#4da3ff', bio: 'Miami PD. Very, very crooked.' },
  zz: { name: 'Zamazama Flex', avatar: '📦', color: '#ff9900', bio: 'Gig work. Pick it up, drop it off, get rated 5 stars.' },
};

// location helpers
const L = {
  poi: (id) => () => { const p = G.map.poi(id); return { x: p.doorX, z: p.doorZ, label: p.name }; },
  at: (x, z, label) => () => ({ x, z, label }),
};

export const MISSIONS = [
  // (Tony is the Main Story now: js/story.js)
  // ---------------------------------------------------------------- Rosa
  { id: 'rosa1', contact: 'rosa', title: 'Hot Wheels', pay: 1500, desc: 'Steal a Rotary RX parked in Wynwood and bring it to the chop shop.',
    intro: 'Mi amor, there\'s a Rotary RX parked in Wynwood. Red. Pretty. Bring it to my chop shop without scratching it too much.',
    steps: [
      { type: 'steal', vtype: 'rotary', paint: 0xd62828, loc: L.at(-325, -665, 'Wynwood, parked Rotary RX'), text: 'Steal the Rotary RX' },
      { type: 'bring', loc: L.poi('chop'), text: "Bring it to Rosa's Chop Shop", msg: 'Perfecto. Now bring it to the shop.' },
    ], outro: 'Ay, que bonito. Here, for your trouble.' },
  { id: 'rosa2', contact: 'rosa', title: 'Borrowed Blue', pay: 2500, desc: 'Steal a police cruiser from outside Miami PD Central.',
    intro: 'I have a buyer who wants a real police cruiser. There\'s one parked outside Miami PD Central. Yes, outside the police station. Be quick.',
    steps: [
      { type: 'steal', vtype: 'police', loc: () => { const p = G.map.poi('police1'); const [x, z] = poiToWorld(p, 12, p.D / 2 + 6); return { x, z, label: 'Miami PD Central' }; }, text: 'Steal the police cruiser' },
      { type: 'bring', loc: L.poi('chop'), text: 'Bring the cruiser to the chop shop', msg: 'LOCO! Bring it here before they find you!' },
    ], outro: 'You are crazy. I love it.' },
  { id: 'rosa3', contact: 'rosa', title: 'Brain Freeze', pay: 900, desc: 'Steal Mr. Freezy and drive it to the beach.',
    intro: 'My nephew\'s birthday is on the beach and the ice cream man canceled. Go "borrow" a Mr. Freezy from Coconut Grove.',
    steps: [
      { type: 'steal', vtype: 'icecream', loc: L.at(-110, 720, 'Coconut Grove'), text: 'Steal the ice cream truck' },
      { type: 'bring', loc: L.at(1012, -10, 'Lummus Park, South Beach'), text: 'Drive it to the party on South Beach (honk with H!)', msg: 'The kids are waiting at Lummus Park!' },
    ], outro: 'Best birthday ever. Here.' },
  // ---------------------------------------------------------------- Big Mike
  { id: 'mike1', contact: 'mike', title: 'Wheelie Rookie', pay: 500, desc: 'Come to Wheelie World, grab a bike, pull 5 seconds of wheelies.',
    intro: 'YO! Come by Wheelie World. I\'ll lend you a Dirt Viper. Hold SHIFT (or the WHEELIE button) with throttle to lift the front. Don\'t loop it!',
    steps: [
      { type: 'goto', loc: L.poi('bikes'), text: 'Go to Wheelie World', spawnBike: 'dirt' },
      { type: 'wheelie', kind: 'WHEELIE', seconds: 5, total: true, text: 'Do 5 seconds of wheelies', msg: 'Bike\'s yours to borrow. Hold the wheelie and feather it. Cops hate it, so watch out.' },
    ], outro: 'Natural talent! Every second on one wheel earns money. Better bikes pay better.' },
  { id: 'mike2', contact: 'mike', title: 'Ten Second Club', pay: 1500, desc: 'Hold one wheelie for 10 seconds straight.',
    intro: 'Real riders hold it. 10 seconds, one wheelie, no touching down. Any bike.',
    steps: [{ type: 'wheelie', kind: 'WHEELIE', seconds: 10, text: 'Hold a single wheelie for 10 seconds' }], outro: 'WELCOME TO THE CLUB 🏍️🔥' },
  { id: 'mike3', contact: 'mike', title: 'Stoppie Show', pay: 1000, desc: 'Pull a 2.5 second stoppie.',
    intro: 'Now the other way. Brake hard and lean forward (SPACE / STOPPIE button) at speed to lift the back wheel. 2.5 seconds!',
    steps: [{ type: 'wheelie', kind: 'STOPPIE', seconds: 2.5, text: 'Hold a stoppie for 2.5 seconds' }], outro: 'Clean! You\'re a natural.' },
  { id: 'mike4', contact: 'mike', title: 'Causeway Cruise', pay: 2000, desc: 'Race through the checkpoints on two wheels.',
    intro: 'Race time. Wynwood to South Beach over the Julia Tuttle. Bikes only. Clock starts at the first checkpoint.',
    steps: [{ type: 'race', bike: true, time: 150, text: 'Race! Hit every checkpoint', points: [[-400, -770], [110, -700], [700, -700], [900, -440], [1000, -110], [1000, 220]] }],
    outro: 'FAST. Respect.' },
  // ---------------------------------------------------------------- DJ Neon
  { id: 'neon1', contact: 'neon', title: 'VIP Pickup', pay: 1200, desc: 'Pick up a VIP at Hotel Flamingo and get them to Club Neon on time.',
    intro: 'Superstar DJ needs a ride from Hotel Flamingo to my club. Get a car, don\'t crash, don\'t be late.',
    steps: [
      { type: 'passenger', loc: L.poi('hotel'), text: 'Pick up the VIP at Hotel Flamingo (need a car)' },
      { type: 'goto', loc: L.poi('club'), text: 'Drive the VIP to Club Neon', time: 200, vehicle: true, msg: 'VIP is in. Club Neon, Wynwood. Clock is ticking!' },
    ], outro: 'The crowd went wild. You\'re on the guest list forever.' },
  { id: 'neon2', contact: 'neon', title: 'Street Race', pay: 1800, desc: 'Brickell to Ocean Drive, any vehicle, beat the clock.',
    intro: 'Some rich kid bet me nobody can do Brickell to Ocean Drive in under 2 minutes. Prove him wrong.',
    steps: [{ type: 'race', time: 130, text: 'Race! Hit every checkpoint', points: [[-160, 500], [-160, 150], [110, 150], [400, 150], [700, 150], [900, 150], [1000, 360]] }],
    outro: 'He paid up. Here\'s your half. ⚡' },
  // ---------------------------------------------------------------- Reyes
  { id: 'reyes1', contact: 'reyes', title: 'Evidence Run', pay: 2000, desc: 'Get the cops on you (3 stars), then lose them.',
    intro: 'I need my boys distracted while evidence goes missing. Get 3 stars of heat. Then lose them. Don\'t get caught — I can\'t help you.',
    steps: [
      { type: 'stars', n: 3, text: 'Get a 3 star wanted level' },
      { type: 'lose', text: 'Lose the cops', msg: 'Perfect. Now disappear.' },
    ], outro: 'Evidence? What evidence? Your envelope.' },
  { id: 'reyes2', contact: 'reyes', title: 'Dock Cleanup', pay: 3000, desc: 'Take out a gang at the Port of Miami.',
    intro: 'The Barracudas are moving product through the port. My hands are tied. Yours aren\'t. Bring a gun — they will.',
    steps: [{ type: 'kill', loc: L.at(470, 410, 'Port of Miami'), count: 5, text: 'Take out the Barracudas at the port' }],
    outro: 'Clean work. The port is quiet again.' },
];

// ---------------------------------------------------------------- hostile gang member
class HostileBrain {
  constructor(c) { this.char = c; this.fireCd = rand(0.5, 1.5); this.alert = false; }
  onHurt() { this.alert = true; }
  update(dt) {
    const c = this.char, pc = G.player.char;
    if (c.dead) return;
    if (c.pose.state === 'ragdoll') { c.knockT -= dt; c.physics(dt, 0, 0, 3); if (c.knockT <= 0) { c.pose.state = 'stand'; c.pose.fall = 0; } return; }
    const dx = pc.x - c.x, dz = pc.z - c.z, d = Math.hypot(dx, dz);
    if (d < 45) this.alert = true;
    if (!this.alert || G.player.state !== 'alive') { c.physics(dt, 0, 0); return; }
    c.yaw += angDiff(Math.atan2(dx, dz), c.yaw) * Math.min(1, dt * 8);
    c.pose.aim = true; c.weapon = c.gun || 'pistol';
    const want = d > 16 ? 1 : d < 8 ? -0.5 : 0;
    c.physics(dt, dx / d * want * 4, dz / d * want * 4);
    this.fireCd -= dt;
    if (this.fireCd <= 0 && d < 50) {
      this.fireCd = rand(0.5, 1.2);
      const ox = c.x, oy = c.y + 1.45, oz = c.z;
      const ex = pc.x + rand(-1.5, 1.5), ey = pc.y + 1.1, ez = pc.z + rand(-1.5, 1.5);
      const l = Math.hypot(ex - ox, ey - oy, ez - oz);
      G.weapons.fire(c, c.gun || 'pistol', ox + (ex - ox) / l * 0.6, oy, oz + (ez - oz) / l * 0.6, (ex - ox) / l, (ey - oy) / l, (ez - oz) / l, { dmgMul: 0.4 });
    }
  }
}

export class Missions {
  constructor(scene) {
    this.active = null;
    // marker: glowing ring + beam (emissive, visible from far away)
    const b = new GeoBuilder();
    b.cyl(0, 0, 0, 1, 0.25, 20, 0xffd23f, F.EMIT, 'y', 1, false);
    b.cyl(0, 0, 0, 0.12, 40, 6, 0xffd23f, F.EMIT, 'y', 0.12, false);
    this.marker = new THREE.Mesh(b.build(), MAT.liteDouble);
    this.marker.visible = false;
    scene.add(this.marker);
    bus.on('robbed', (s) => this.event('robbed', s));
    bus.on('vaultOpened', (s) => this.event('vault', s));
    bus.on('lostCops', () => this.event('lost'));
    bus.on('playerWasted', () => this.active && this.fail('You got wasted.'));
    bus.on('playerBusted', () => this.active && this.fail('You got busted.'));
    bus.on('trickDone', (t) => this.event('trick', t));
  }

  contactMissions(cid) {
    const done = G.save.data.missions.done;
    return MISSIONS.filter((m) => m.contact === cid).map((m, i, arr) => ({ m, done: !!done[m.id], locked: i > 0 && !done[arr[i - 1].id] }));
  }

  // endless courier gigs
  makeZZ() {
    const pois = G.map.pois.filter((p) => p.type === 'shop' || p.type === 'landmark');
    const a = pick(pois);
    let b = pick(G.map.buildings.filter((x) => x.kind === 'house' || x.kind === 'deco' || x.kind === 'block'));
    const bx = (b.x0 + b.x1) / 2, bz = b.z1 + 4;
    const d = dist(a.doorX, a.doorZ, bx, bz);
    const pay = Math.round(150 + d * 0.35);
    return { id: 'zz', contact: 'zz', title: 'Courier gig', pay, desc: `Pick up at ${a.name}, drop off in ${G.map.districtAt(bx, bz)}.`,
      intro: `New gig! 📦 Pickup at ${a.name}. Drop-off in ${G.map.districtAt(bx, bz)}. Tip included if you're fast.`,
      steps: [
        { type: 'pickup', loc: () => ({ x: a.doorX, z: a.doorZ, label: a.name }), text: `Pick up the parcel at ${a.name}` },
        { type: 'goto', loc: () => ({ x: bx, z: bz, label: 'Customer, ' + G.map.districtAt(bx, bz) }), text: 'Deliver the parcel', time: Math.round(40 + d / 9), msg: 'Customer is waiting! Deliver before the timer runs out ⏱️' },
      ], outro: 'Delivered! ⭐⭐⭐⭐⭐ Customer rated you 5 stars.', repeat: true };
  }

  start(def, opts = {}) {
    if (this.active) { G.ui.toast('Finish or abandon your current mission first'); return false; }
    if (def.req === 'drill' && !G.save.data.inv.drill) G.ui.toast('Tip: buy a drill on Zamazama → Hammer Depot');
    this.active = { def, step: -1, t: 0, data: {}, spawned: [] };
    const a = this.active;
    if (opts.noCall) { bus.emit('missionStart', def); this.next(); return true; } // briefed in person (cutscene)
    // the contact FaceTimes you with the briefing; the job starts when the call ends
    G.facetime.call(def.contact, def.intro, () => { if (this.active === a && a.step < 0) this.next(); });
    G.ui.objective(`📹 ${CONTACTS[def.contact].name} is calling…`);
    bus.emit('missionStart', def);
    return true;
  }

  next() {
    const a = this.active;
    this.cleanupStep();
    a.step++;
    if (a.step >= a.def.steps.length) return this.complete();
    const s = a.def.steps[a.step];
    a.t = 0; a.timer = s.time || 0; a.stepData = {};
    const loc = s.loc ? s.loc() : null;
    a.loc = loc;
    if (s.type === 'race') { a.stepData.cp = 0; a.timer = 0; a.raceStarted = false; const p = s.points[0]; a.loc = { x: p[0], z: p[1], label: 'Checkpoint 1' }; }
    // message with a location link -> auto-route
    const linkLoc = a.loc;
    const text = s.msg || (a.step === 0 ? null : s.text);
    if (a.step === 0) G.phone.message(a.def.contact, s.text + '.', linkLoc);
    else if (text) G.phone.message(a.def.contact, text, linkLoc);
    if (linkLoc) G.minimap.setRoute(linkLoc.x, linkLoc.z, linkLoc.label);
    // step setup
    if (s.type === 'pickup') {
      const k = { kind: 'package', x: loc.x, y: 0.3, z: loc.z, t: -999, onPick: () => { a.stepData.got = true; } };
      G.places.pickups.push(k); a.stepData.pickup = k;
    }
    if (s.type === 'steal') {
      const r = G.map.nearestRoad(loc.x, loc.z);
      const e = r.edge;
      const x = r.x - e.dz * (e.w / 2 - 1.4), z = r.z + e.dx * (e.w / 2 - 1.4);
      const v = G.vehicles.spawn(s.vtype, x, z, Math.atan2(e.dx, e.dz), s.paint);
      v.mission = true; v.keep = true;
      a.stepData.v = v; a.missionVehicle = v;
      a.loc = { x, z, label: loc.label };
      G.minimap.setRoute(x, z, loc.label);
    }
    if (s.type === 'kill') {
      a.stepData.enemies = [];
      for (let i = 0; i < s.count; i++) {
        const c = new Character('pedC', loc.x + rand(-14, 14), loc.z + rand(-10, 10), rand(0, 6.28));
        c.paint = [0.85, 0.1, 0.12]; c.paint2 = [0.1, 0.1, 0.1]; c.skin = pick([[0.78, 0.56, 0.4], [0.55, 0.37, 0.25], [0.93, 0.74, 0.58]]);
        c.hostile = true; c.mission = true; c.keep = true; c.health = 80;
        if (s.boss && i === 0) { // the named target: tougher, different clothes, maybe a bigger gun
          c.health = s.boss.hp || 150; c.paint = s.boss.paint || c.paint; c.gun = s.boss.weapon || null; c.bossName = s.boss.name; a.stepData.boss = c;
          c.x = loc.x + rand(-4, 4); c.z = loc.z + rand(-4, 4);
        }
        c.y = Math.max(0, G.map.groundY(c.x, c.z));
        c.brain = new HostileBrain(c);
        G.npc.add(c);
        a.stepData.enemies.push(c); a.spawned.push(c);
      }
    }
    if (s.type === 'passenger') a.stepData.need = true;
    if (s.type === 'destroy') { // park the targets along the nearest road
      const r = G.map.nearestRoad(loc.x, loc.z), e = r.edge;
      a.stepData.targets = [];
      for (let i = 0; i < s.count; i++) {
        const t = (i - (s.count - 1) / 2) * 8;
        const x = r.x + e.dx * t - e.dz * (e.w / 2 - 1.4), z = r.z + e.dz * t + e.dx * (e.w / 2 - 1.4);
        const v = G.vehicles.spawn(s.vtype, x, z, Math.atan2(e.dx, e.dz), s.paint);
        v.mission = true; v.keep = true; v.noEnter = true;
        a.stepData.targets.push(v);
      }
    }
    if (s.type === 'survive') { a.stepData.left = s.seconds; G.police.set(s.stars); }
    this.updateMarker();
    G.ui.objective(s.text);
  }

  cleanupStep() {
    const a = this.active;
    if (!a || !a.stepData) return;
    if (a.stepData.pickup) G.places.pickups = G.places.pickups.filter((k) => k !== a.stepData.pickup);
  }

  event(kind, arg) {
    const a = this.active;
    if (!a) return;
    const s = a.def.steps[a.step];
    if (!s) return;
    if (kind === 'robbed' && s.type === 'rob' && (arg.id === s.shop || s.shop === 'any')) this.next();
    else if (kind === 'vault' && s.type === 'vault' && arg.id === s.bank) this.next();
    else if (kind === 'lost' && s.type === 'lose') this.next();
    else if (kind === 'trick' && s.type === 'wheelie' && s.total && arg.kind === s.kind) {
      a.stepData.acc = (a.stepData.acc || 0) + arg.t;
      if (a.stepData.acc >= s.seconds) this.next();
    }
  }

  update(dt) {
    const a = this.active;
    if (!a) { this.marker.visible = false; return; }
    const s = a.def.steps[a.step];
    if (!s) return;
    const P = G.player, pc = P.char;
    a.t += dt;
    if (a.timer > 0) {
      a.timer -= dt;
      G.ui.missionTimer(a.timer);
      if (a.timer <= 0) return this.fail('Out of time.');
    } else G.ui.missionTimer(-1);
    const near = (r) => a.loc && dist(a.loc.x, a.loc.z, pc.x, pc.z) < r;
    switch (s.type) {
      case 'goto':
        if (near(s.vehicle ? 7 : 5) && (!s.vehicle || pc.vehicle)) {
          if (s.spawnBike) { const v = G.vehicles.spawn(s.spawnBike, a.loc.x + 3, a.loc.z + 3, 0); v.keep = true; G.ui.toast('🏍️ Mike left a bike for you'); }
          this.next();
        }
        break;
      case 'pickup': if (a.stepData.got) { G.ui.toast('📦 Got the package'); this.next(); } break;
      case 'steal': {
        const v = a.stepData.v;
        if (v.destroyed) return this.fail('The vehicle was destroyed.');
        if (pc.vehicle === v) this.next();
        break;
      }
      case 'bring': {
        const v = a.missionVehicle;
        if (!v || v.destroyed || v.sinking) return this.fail('The vehicle was destroyed.');
        if (pc.vehicle === v && near(8)) {
          P.exitVehicle(false);
          v.noEnter = true;
          setTimeout(() => G.vehicles.remove(v), 1500);
          this.next();
        }
        break;
      }
      case 'wheelie': {
        const tr = P.trick;
        if (tr && tr.kind === s.kind) {
          const val = s.total ? (a.stepData.acc || 0) + tr.t : tr.t;
          G.ui.objective(`${s.text}: ${val.toFixed(1)} / ${s.seconds}s`);
          if (val >= s.seconds) { this.next(); break; }
        }
        break;
      }
      case 'stars': if (G.police.stars >= s.n) this.next(); else G.ui.objective(`${s.text} (${G.police.stars}/${s.n})`); break;
      case 'lose': if (!G.police.stars && a.t > 1) this.next(); break;
      case 'kill': {
        const left = a.stepData.enemies.filter((c) => !c.dead).length;
        const boss = a.stepData.boss;
        G.ui.objective(`${s.text} (${s.count - left}/${s.count})${boss && !boss.dead ? ` · ${boss.bossName} ❤ ${Math.ceil(boss.health)}` : ''}`);
        if (!left) this.next();
        break;
      }
      case 'destroy': {
        const left = a.stepData.targets.filter((v) => !v.destroyed && !v.removed).length;
        G.ui.objective(`${s.text} (${s.count - left}/${s.count})`);
        if (!left) this.next();
        break;
      }
      case 'survive':
        a.stepData.left -= dt;
        if (G.police.stars < s.stars) G.police.set(s.stars); // they keep coming
        G.ui.missionTimer(Math.max(0, a.stepData.left));
        G.ui.objective(`${s.text}: ${Math.ceil(Math.max(0, a.stepData.left))}s`);
        if (a.stepData.left <= 0) { G.ui.missionTimer(-1); this.next(); }
        break;
      case 'undr': if (G.homes && G.homes.club && P.interior === G.homes.club) this.next(); break;
      case 'dance':
        if (P.activity && P.activity.type === 'dance') a.stepData.acc = (a.stepData.acc || 0) + dt;
        G.ui.objective(`${s.text} (${Math.min(s.seconds, a.stepData.acc || 0).toFixed(1)} / ${s.seconds}s)`);
        if ((a.stepData.acc || 0) >= s.seconds) this.next();
        break;
      case 'passenger':
        if (pc.vehicle && pc.vehicle.kind === 'car' && near(10) && Math.abs(pc.vehicle.speed) < 3) { G.ui.toast('🕶️ The VIP hops in'); this.next(); }
        else if (near(10) && !pc.vehicle) G.ui.objective('Get a car — the VIP will not walk!');
        break;
      case 'race': {
        if (s.bike && pc.vehicle && pc.vehicle.kind !== 'bike') { G.ui.objective('Bikes only! Get on a bike'); break; }
        if (!pc.vehicle) { G.ui.objective('Get a vehicle and hit the checkpoints'); }
        if (near(9) && pc.vehicle) {
          if (!a.raceStarted) { a.raceStarted = true; a.timer = s.time; }
          a.stepData.cp++;
          bus.emit('sound', 'ui');
          if (a.stepData.cp >= s.points.length) { this.next(); break; }
          const p = s.points[a.stepData.cp];
          a.loc = { x: p[0], z: p[1], label: 'Checkpoint ' + (a.stepData.cp + 1) };
          G.minimap.setRoute(p[0], p[1], a.loc.label);
          this.updateMarker();
          G.ui.objective(`${s.text} (${a.stepData.cp}/${s.points.length})`);
        }
        break;
      }
    }
    // marker animation
    if (this.marker.visible) {
      const k = 1 + Math.sin(G.t * 4) * 0.08;
      this.marker.scale.set(this.markerR * k, 1, this.markerR * k);
    }
  }

  updateMarker() {
    const a = this.active;
    const s = a && a.def.steps[a.step];
    if (!a || !a.loc || !s || ['lose', 'stars', 'wheelie', 'survive', 'dance'].includes(s.type) || (s.type === 'steal')) { this.marker.visible = false; return; }
    this.marker.visible = true;
    this.marker.position.set(a.loc.x, Math.max(0, G.map.groundY(a.loc.x, a.loc.z)) + 0.05, a.loc.z);
    this.markerR = s.type === 'race' ? 9 : s.vehicle || s.type === 'bring' || s.type === 'passenger' || s.type === 'destroy' ? 6 : 2.5;
  }

  complete() {
    const a = this.active;
    const def = a.def;
    this.cleanupAll();
    this.active = null;
    this.marker.visible = false;
    G.minimap.clearRoute();
    if (def.id === 'zz') G.save.data.missions.zz++;
    else G.save.data.missions.done[def.id] = true;
    G.save.data.stats.missions++;
    G.save.dirty();
    G.ui.objective(null); G.ui.missionTimer(-1);
    G.ui.bigText('MISSION PASSED', '#ffd23f', `+${fmtMoney(def.pay)}`);
    bus.emit('sound', 'passed');
    let paid = false;
    const give = () => { if (paid) return; paid = true; G.save.addMoney(def.pay); G.ui.moneyPop(def.pay); };
    // Ultra: they come and hand you the money in person. Otherwise they FaceTime you.
    if (!(G.cutscene.enabled && def.contact !== 'zz' && G.cutscene.payout(def, give))) {
      give();
      if (def.contact === 'zz') G.phone.message(def.contact, `${def.outro} (+${fmtMoney(def.pay)})`, null);
      else setTimeout(() => G.facetime.call(def.contact, def.outro + ` I sent you ${fmtMoney(def.pay)}.`, null), 2500);
    }
    bus.emit('missionComplete', def);
    // a little later, somebody else has work for you
    setTimeout(() => {
      if (this.active || (G.facetime && G.facetime.active)) return;
      const open = Object.keys(CONTACTS).filter((cid) => cid !== 'zz' && this.contactMissions(cid).some((x) => !x.done && !x.locked));
      if (open.length) G.facetime.callFrom(pick(open));
    }, 50000);
  }

  fail(reason) {
    const a = this.active;
    if (!a) return;
    this.cleanupAll();
    this.active = null;
    this.marker.visible = false;
    G.minimap.clearRoute();
    G.phone.message(a.def.contact, `Mission failed: ${reason} Try again when you're ready.`, null);
    G.ui.bigText('MISSION FAILED', '#ff3b3b', reason);
    G.ui.objective(null); G.ui.missionTimer(-1);
    bus.emit('sound', 'failed');
  }
  abandon() { if (this.active) this.fail('Abandoned.'); }

  cleanupAll() {
    const a = this.active;
    if (!a) return;
    this.cleanupStep();
    for (const c of a.spawned) if (!c.dead) G.npc.remove(c); else c.keep = false;
    if (a.stepData && a.stepData.targets) for (const v of a.stepData.targets) { v.mission = false; v.keep = false; }
    if (a.missionVehicle && !a.missionVehicle.removed) { a.missionVehicle.mission = false; a.missionVehicle.keep = false; }
  }
}
