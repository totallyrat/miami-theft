// Equalix: the longest solo storyline. Jeffery Equalix (Equalix Capital, the gold tower downtown) against his rival
// Whilliam Whright (Whright Holdings, Whright Aviation). Ten chapters at the gold "E" on the map.
// Chapter 1 is in Jeffery's penthouse office at the top of Equalix Tower (a floor built inside the real tower, like
// the offices, with the city out of every window). After that you work out of safe houses that move as Whright
// finds them: Little Havana -> Wynwood -> Coconut Grove -> Allapattah. The current one is on the map; rest there
// (full health), and if an Equalix job gets you killed you wake up there instead of the hospital.
// The finale, "Wheels Up": storm Whright's hangar at MIA, his jet powers up, chase it down the runway in his car,
// climb on the roof and jump onto the plane, beat Whright up in the cabin (fists only: a stray bullet up here and
// the cabin depressurises), throw him and his pilot out (they get parachutes), fly the jet back and land at MIA,
// where Jeffery is waiting with the money. To be continued.
import * as THREE from './three.js';
import { G, bus, dist, rand, clamp, angDiff, fmtMoney } from './game.js';
import { GeoBuilder, F } from './models.js';
import { MAT } from './render.js';
import { poiToWorld, AIRPORT as A, WHANGAR } from './map.js';
import { Character } from './characters.js';
import { frameOf, wbox, wtop, walls, box2, xz } from './buildings.js';
import { text, textPx } from './archi.js';
import { initPlane } from './flight.js';
import { IronBrain } from './aitakedown.js';
import { box, wall, solid, shell } from './casinobh.js';
import { MARGIN_CALL } from './hollow.js';
import { COLD_STORAGE, INSIDER_TRADING } from './hollow2.js';

const GOLD = 0xd4af37, GOLDS = '#d4af37';
export const EQX_PAY = 1500000;
// Whright Aviation: a private hangar on the MIA apron (built by airport.js), the jet's taxi route and take-off roll
const JET_PATH = [[-1230, -1110], [-1230, -1214], [-1222, -1225], [-1205, -1227], [-1012, -1227], [-1001, -1238], [-1000, -1290], [-1012, -1300], [-1720, -1300]];
const ROLL_FROM = 7;            // JET_PATH index where the take-off roll starts (on runway 09/27)
const LIFT_X = -1570;           // not caught by here: it lifts off
const JEFF_SPOT = [-1120, -1185]; // Jeffery and his limo wait on the apron
// safe houses, in story order; which one is "home" depends on how far you are
const SAFE = [
  { name: 'Little Havana safe house', at: [-740, 440] },
  { name: 'Wynwood loft', at: [-300, -600] },
  { name: 'Coconut Grove boathouse', at: [-50, 800] },
  { name: 'Allapattah garage', at: [-900, -500] },
];
const SAFE_AFTER = [-1, 0, 0, 0, 1, 1, 1, 2, 3, 3, 3]; // chapters done -> current safe house
const JEFF_LOOK = { model: 'cit06', paint: [0.93, 0.9, 0.82], paint2: [0.93, 0.9, 0.82], skin: [0.86, 0.66, 0.5] };   // the cream suit
const WHRIGHT_LOOK = { model: 'cit07', paint: [0.08, 0.12, 0.3], paint2: [0.08, 0.12, 0.3], skin: [0.93, 0.76, 0.62] }; // navy
const SUIT = { paint: [0.07, 0.07, 0.08], paint2: [0.07, 0.07, 0.08] };

const tower = () => (G.map.homes || []).find((h) => h.eqx);
const towerDoor = (label = 'Equalix Tower') => () => { const H = tower(); const [x, z] = poiToWorld(frameOf(H), 0, H.D / 2 + 3); return { x, z, label }; };
const road = (x, z, label) => () => { const r = G.map.nearestRoad(x, z); return { x: r.x, z: r.z, label }; };
const hangarFront = (label = 'Whright Aviation, MIA') => () => ({ x: WHANGAR.x + 14, z: WHANGAR.z - WHANGAR.d / 2 - 12, label });
// the safe houses are real buildings in the city (map.js SPOTS, built by spots.js): the door is in the front wall,
// you stand on the sidewalk in front of it, and the chapter marker waits a few metres along the front
function safeSpot(i) {
  const s = SAFE[i];
  if (!s.spot) {
    const m = G.map.spot('safe' + i);
    if (m) s.spot = { x: m.out[0], z: m.out[1], yaw: m.yaw, along: m.along, door: m.door };
    else { const r = G.map.nearestRoad(s.at[0], s.at[1]), e = r.edge, off = e.w / 2 + 2.6; s.spot = { x: r.x - e.dz * off, z: r.z + e.dx * off, yaw: Math.atan2(-e.dz, e.dx), along: [e.dx, e.dz], door: [r.x - e.dz * (off + 1.8), r.z + e.dx * (off + 1.8)] }; }
  }
  return s.spot;
}
const safe = (i, pin) => () => { const p = safeSpot(i); return pin ? { x: p.x + p.along[0] * 6, z: p.z + p.along[1] * 6, label: SAFE[i].name } : { x: p.x, z: p.z, label: SAFE[i].name }; };

// ---------------------------------------------------------------- the chapters
export const EQX = [
  { id: 'eqx1', title: 'Equalix Capital', meet: 'custom', where: towerDoor('Equalix Tower'), pay: 25000,
    meetFn: (ch, done) => G.equalix.meetScene(ch, done),
    intro: [
      "Come in, come in. Mind the floor. It's Italian. The marble, not the floor.",
      "Jeffery Equalix. Equalix Capital. You've seen the tower. Everybody has. That's the point.",
      'YOU: Nice view.',
      "Best view in Miami. And one man wants it: Whilliam Whright. Whright Holdings, Whright Aviation, Whright everything.",
      "Last week he stole the port terminal deal out from under me. Bribed half the council, scared the other half.",
      "His courier is driving the signed contracts across town right now. A silver Whright Holdings car. Take it.",
      "Don't bring it here. I have a place in Little Havana nobody knows about. It's your safe house now.",
    ],
    desc: "Steal Whright's courier car with the contracts and bring it to the Little Havana safe house.",
    steps: [
      { type: 'steal', vtype: 'sedan', paint: 0xc0c4c8, loc: road(-150, 60, "Whright's courier car"), text: "Steal Whright's courier car" },
      { type: 'bring', loc: safe(0), text: 'Bring it to the Little Havana safe house', msg: 'Little Havana. The door with the gold light. Nobody followed you? Good.' },
    ],
    outro: "The contracts are confetti, the council is confused and Whright is furious. Wonderful. Lie low at the safe house. I'll call." },

  { id: 'eqx2', title: 'Paper Trail', meet: 'call', where: safe(0, true), pay: 30000,
    intro: [
      "Whright has an accountant. Marvin Kettle. Marvin keeps everything on one hard drive, because Marvin is an idiot.",
      "He's leaving Whright Holdings in Brickell right now. Tail him. Don't let him see you. Then take that drive.",
    ],
    desc: "Tail Whright's accountant, deal with his bodyguards and take the hard drive.",
    steps: [
      { type: 'goto', loc: road(75, 420, 'Whright Holdings, Brickell'), vehicle: true, text: 'Drive to Whright Holdings in Brickell', msg: "Park down the street from Whright Holdings and wait. Marvin drives a navy sedan." },
      { type: 'follow', drive: true, vtype: 'sedan', paint: 0x1d3f8a, model: 'cit08', mode: 'tail', from: road(75, 330, 'Whright Holdings'), to: road(-950, -700, 'Allapattah warehouse'), text: 'Tail Marvin Kettle (stay back, keep him in sight)', spotted: 'Marvin spotted you and floored it.', lost: 'You lost Marvin.' },
      { type: 'kill', loc: road(-950, -700, 'Allapattah warehouse'), count: 5, boss: { name: 'Marvin Kettle', hp: 60, model: 'cit08' }, model: 'cit04', text: "Take out Marvin and Whright's muscle" },
      { type: 'pickup', loc: road(-950, -700, 'The hard drive'), text: 'Grab the hard drive', msg: 'The drive! Grab it before somebody else does.' },
      { type: 'goto', loc: safe(0), text: 'Take the drive to the safe house', msg: 'Safe house. And maybe drive like a normal person for once.' },
    ],
    outro: "Offshore accounts, a yacht in his mother's name and a payment to a city councilman called 'Dinner'. Marvin really was an idiot." },

  { id: 'eqx3', title: 'Grounded', meet: 'call', where: safe(0, true), pay: 35000,
    intro: [
      "Whright loves his limousines. Four of them, white, parked under Whright Holdings like trophies.",
      "I want them gone. Not stolen. Gone. Then lose whoever comes running.",
    ],
    desc: "Wreck Whright's four white limousines, then lose the cops.",
    steps: [
      { type: 'destroy', vtype: 'limo', paint: 0xf2f2f2, count: 4, loc: road(40, 360, "Whright's limos"), text: "Wreck Whright's limos" },
      { type: 'lose', text: 'Lose the cops', msg: 'Ha! I can hear him screaming from here. Now shake the cops.' },
    ],
    outro: "He's taking taxis. WHILLIAM WHRIGHT is taking TAXIS. Best day of my year." },

  { id: 'eqx4', title: 'Burn Notice', meet: 'call', where: safe(0, true), pay: 45000,
    intro: [
      "Listen to me. Whright's people found the Little Havana house. They're on their way. Right now.",
      "Hold them off, then get out. I've got a loft in Wynwood. That's home now.",
    ],
    desc: "Hold off Whright's security at the safe house, then move to the Wynwood loft.",
    steps: [
      { type: 'defend', perWave: 4, waves: 2, model: 'cit04', gun: 'pistol', hp: 70, loc: safe(0), text: "Hold off Whright's security", waveText: 'Whright Security!', onStart: () => G.ui.bigText('BURN NOTICE', GOLDS, 'They found the safe house') },
      { type: 'goto', loc: safe(1), time: 170, text: 'Get to the new safe house in Wynwood', msg: 'Wynwood. The loft with the gold light over the door. Go, before more show up.' },
    ],
    outro: "New house, new rules. Nobody comes to the door but you. Not even pizza." },

  { id: 'eqx5', title: 'The Inside Man', meet: 'call', where: safe(1, true), pay: 50000,
    intro: [
      "Whright's personal assistant, Priya, wants out. She knows his schedule, his passwords and his shoe size.",
      "She's waiting at Hotel Flamingo. Pick her up and bring her to my tower. Quickly: if Whright notices she's gone, she's gone.",
    ],
    desc: "Pick up Whright's assistant at Hotel Flamingo and get her to Equalix Tower.",
    steps: [
      { type: 'passenger', loc: () => { const p = G.map.poi('hotel'); return { x: p.doorX, z: p.doorZ, label: 'Hotel Flamingo' }; }, text: 'Pick up Priya at Hotel Flamingo (you need a car)' },
      { type: 'goto', loc: towerDoor(), time: 180, vehicle: true, text: 'Drive Priya to Equalix Tower', msg: 'She\'s in? Equalix Tower. The gold one. You can\'t miss it, that\'s the point.' },
    ],
    outro: "Priya says Whright keeps a private jet at MIA, fuelled, crewed, ready to go. A man who keeps a jet ready is a man who plans to run." },

  { id: 'eqx6', title: 'Hostile Takeover', meet: 'call', where: safe(1, true), pay: 60000,
    intro: [
      "Priya gave us Whright's server password. It's 'Whright1'. Of course it is.",
      "Plug into the terminal at Whright Holdings and copy everything. His security will not like it. Hold them off until it's done.",
    ],
    desc: "Copy Whright's files from the terminal at Whright Holdings while his security tries to stop you.",
    steps: [
      { type: 'hack', loc: road(75, 330, 'Whright Holdings terminal'), seconds: 35, label: 'Copying Whright\'s files', enemies: 3, every: 9, model: 'cit04', hp: 80, gun: 'pistol', text: "Copy Whright's files (stay near the terminal)" },
      { type: 'lose', text: 'Lose the cops', msg: 'Got it all. Every file. Now disappear.' },
    ],
    outro: "Forty thousand files and every single one is a crime. I'm going to frame some of these." },

  { id: 'eqx7', title: 'Smoke Out', meet: 'call', where: safe(1, true), pay: 70000,
    intro: [
      "The loft is on fire. Whright again. The men who did it are still standing outside, admiring their work.",
      "Make them regret it. Then go to Coconut Grove: there's a boathouse. Our last spare. Please don't burn this one too.",
    ],
    desc: "Take out the arsonists at the Wynwood loft, then move to the Coconut Grove boathouse.",
    steps: [
      { type: 'kill', loc: safe(1), count: 6, model: 'cit04', text: "Take out Whright's arsonists" },
      { type: 'goto', loc: safe(2), time: 220, text: 'Get to the boathouse in Coconut Grove', msg: 'Coconut Grove. The boathouse with the gold light. Smells like fish. Nobody looks there.' },
    ],
    outro: "He's scared. Scared men make mistakes. And Whright is about to make the biggest one of his life." },

  { id: 'eqx8', title: 'The Manifest', meet: 'call', where: safe(2, true), pay: 80000,
    intro: [
      "Priya says Whright filed a flight plan. His jet, one way, to somewhere with no extradition treaty.",
      "The manifest is in the Whright Aviation hangar at MIA. Take it. Airport security will call the cops, so plan on a chase.",
      "And don't go back to the boathouse after. I've got a garage in Allapattah. Whright doesn't know it exists.",
    ],
    desc: "Steal the flight manifest from Whright Aviation at MIA, survive the heat, then move to the Allapattah garage.",
    steps: [
      { type: 'pickup', loc: hangarFront('Whright Aviation hangar, MIA'), text: 'Grab the flight manifest at the Whright Aviation hangar (MIA)' },
      { type: 'survive', seconds: 45, stars: 2, text: 'Survive the airport police', msg: 'Got it! Now airport security called EVERYONE. Stay alive.' },
      { type: 'goto', loc: safe(3), text: 'Get to the new safe house in Allapattah', msg: 'Allapattah. The garage with the gold light. Lose the tail first.' },
    ],
    outro: "Tomorrow night. Wheels up at nine. Whright's leaving the country with everything he stole from this city. Not if I can help it." },

  { id: 'eqx9', title: 'Dutch', meet: 'call', where: safe(3, true), pay: 90000,
    intro: [
      "Whright's head of security, Dutch Vandermolen. Ex-military, ex-mercenary, ex-a-lot-of-things.",
      "Tomorrow night Dutch runs the guard at the hangar. If Dutch is gone, the guard is half as good. He's at the port tonight. Go.",
    ],
    desc: "Take out Dutch Vandermolen and his crew at the Port of Miami.",
    steps: [
      { type: 'kill', loc: road(470, 410, 'Port of Miami'), count: 7, model: 'cit04', boss: { name: 'Dutch Vandermolen', hp: 220, model: 'crew', weapon: 'rifle' }, text: 'Take out Dutch and his crew' },
      { type: 'goto', loc: safe(3), text: 'Back to the Allapattah safe house', msg: 'Dutch is done. Get back to the garage and sleep. Tomorrow is the big one.' },
    ],
    outro: "Get some rest. Tomorrow we take Whilliam Whright's whole world away from him." },

  { id: 'eqx10', title: 'Wheels Up', meet: 'call', where: safe(3, true), pay: EQX_PAY,
    intro: [
      "It's tonight. Whright is at his hangar at MIA with every guard he has left. The jet's fuelled.",
      "I left you a rifle, ammo and a vest. Don't let that plane leave the ground. And if it does... improvise.",
    ],
    desc: "Stop Whilliam Whright from leaving Miami on his private jet.",
    get steps() { return !G.equalix ? [] : G.save.data.eqxCp === 'flight' ? G.equalix.flightSteps : G.equalix.finaleSteps; },
    payout: () => G.equalix.finalPayout(),
    outro: '' },
];
EQX.push(MARGIN_CALL);   // Part Two (hollow.js): the FBI raid, the escape, the Hollow
EQX.push(COLD_STORAGE, INSIDER_TRADING); // (hollow2.js): the evidence warehouse, then Priya on the Metrorail
export const EQX_ICON = '🏛️';

// ---------------------------------------------------------------- Whright in the cabin: a brawler
class Brawler {
  constructor(c, run) { this.char = c; this.run = run; this.cd = 1.4; this.back = 0; this.side = Math.random() < 0.5 ? 1 : -1; }
  onHurt() { if (Math.random() < 0.3) this.back = 0.4; }
  update(dt) {
    const c = this.char, pc = G.player.char;
    if (c.dead || this.run.beaten) return;
    if (G.cutscene.active || G.player.state !== 'alive') { c.physics(dt, 0, 0); return; }
    const dx = pc.x - c.x, dz = pc.z - c.z, d = Math.hypot(dx, dz) || 1;
    c.yaw += angDiff(Math.atan2(dx, dz), c.yaw) * Math.min(1, dt * 8);
    this.cd -= dt; this.back -= dt;
    const sp = this.back > 0 ? -1.8 : d > 1.15 ? 2.6 : 0;
    c.physics(dt, dx / d * sp + (this.back > 0 ? -dz / d * this.side : 0), dz / d * sp + (this.back > 0 ? dx / d * this.side : 0), 10);
    if (d < 1.45 && this.cd <= 0) {
      this.cd = rand(0.85, 1.45);
      c.pose.punch = 1;
      bus.emit('hitChar', pc, rand(7, 11), c, 'fist', dx / d, dz / d);
      bus.emit('sound', 'punch', c.x, c.z);
      if (Math.random() < 0.35) this.back = 0.45;
    }
  }
}

export class Equalix {
  constructor(scene) {
    this.scene = scene;
    this.run = null;            // the finale in progress
    this.jeff = null;           // Jeffery at his desk while you're upstairs
    this.restCd = 0;
    this.wakeSafe = false;
    this.cabin = null;
    this.buildTower();
    this.buildSafeMarker();
    bus.on('missionFailed', (def, reason) => {
      if (def.line === 'eqx' && /wasted/i.test(reason || '')) this.wakeSafe = true;
      if (def.id === 'eqx10') { if (this.run && this.run.stage === 'flight') { G.save.data.eqxCp = 'flight'; G.save.dirty(); } this.endRun(); }
    });
    bus.on('missionComplete', (def) => {
      if (def.id === 'eqx10') { delete G.save.data.eqxCp; G.save.dirty(); }
      if (def.id === 'eqx3') setTimeout(() => G.phone.message('whright', "Those were CUSTOM limousines. Whoever you are, Equalix can't protect you forever.", null), 9000);
      if (def.id === 'eqx7') setTimeout(() => G.phone.message('whright', "Enjoy the boathouse. I know where you sleep. Everywhere you sleep.", null), 9000);
    });
    bus.on('playerRespawn', (busted) => {
      if (this.wakeSafe && !busted && G.player.state === 'alive') {
        const s = this.safeNow();
        if (s) { const p = safeSpot(s.i); G.player.spawnAt(p.x + p.along[0] * 2, p.z + p.along[1] * 2, p.yaw); G.ui.toast(`🏠 Jeffery's people brought you to the ${SAFE[s.i].name}`, 3500); }
      }
      this.wakeSafe = false;
    });
    this.finaleSteps = this.makeFinale();
    this.flightSteps = this.makeFlight(true);
  }

  // ---------------------------------------------------------------- the tower: gold crown, spire, signs
  buildTower() {
    const H = tower();
    if (!H) return;
    const fr = frameOf(H), b = new GeoBuilder(), top = H.h, hw = H.W / 2, hd = H.D / 2;
    // gold fins up the four corners, a lit crown band, a stepped gold top and a spire with a beacon
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) wbox(b, fr, sx * hw - 0.6, sz * hd - 0.6, sx * hw + 0.6, sz * hd + 0.6, 6, top + 4, GOLD, F.METAL);
    for (let k = 0; k < 3; k++) wbox(b, fr, -hw - 0.3, -hd - 0.3, hw + 0.3, hd + 0.3, top - 12 + k * 4.6, top - 11.4 + k * 4.6, 0xffe08a, F.EMIT);
    wbox(b, fr, -hw * 0.7, -hd * 0.7, hw * 0.7, hd * 0.7, top, top + 6, GOLD, F.METAL);
    wbox(b, fr, -hw * 0.4, -hd * 0.4, hw * 0.4, hd * 0.4, top + 6, top + 11, GOLD, F.METAL);
    const c = xz(fr, 0, 0);
    b.cyl(c.x, top + 11, c.z, 0.9, 34, 8, GOLD, F.METAL, 'y', 0.15);
    b.cyl(c.x, top + 45, c.z, 0.7, 1.4, 8, 0xff3030, F.EMIT);
    // a gold lobby canopy so the front door is obvious from the street
    wbox(b, fr, -6, hd + 0.1, 6, hd + 4.4, 4.9, 5.2, GOLD, F.METAL);
    for (const s of [-1, 1]) wbox(b, fr, s * 5.7 - 0.15, hd + 4.1, s * 5.7 + 0.15, hd + 4.4, 0, 4.9, GOLD, F.METAL);
    const m = new THREE.Mesh(b.build(), MAT.city);
    m.matrixAutoUpdate = false; m.updateMatrix();
    this.scene.add(m);
    // EQUALIX in lit gold letters on all four faces, near the top
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 192;
    const x = cv.getContext('2d');
    x.shadowColor = '#ffcf5a'; x.shadowBlur = 28; x.fillStyle = '#ffd77a'; x.font = '900 128px Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('EQUALIX', 512, 100);
    const tex = new THREE.CanvasTexture(cv), mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false });
    for (let k = 0; k < 4; k++) {
      const yaw = H.yaw + k * Math.PI / 2, depth = (k % 2 ? hw : hd) + 0.7, w = Math.min(H.W, H.D) * 0.8;
      const s = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.19), mat);
      s.position.set(c.x + Math.sin(yaw) * depth, top - 20, c.z + Math.cos(yaw) * depth); s.rotation.y = yaw;
      this.scene.add(s);
    }
  }

  // ---------------------------------------------------------------- safe houses
  safeNow() {
    const k = G.save.data.eqxStory || 0;
    if (k >= 11) return null;                        // Part Two: the Hollow is home now (hollow.js)
    const i = SAFE_AFTER[Math.min(k, SAFE_AFTER.length - 1)];
    if (i < 0 || (k >= 10 && !G.save.data.eqxKeep)) return k >= 10 ? { i: 3 } : null;
    return { i };
  }
  safePin() { const s = this.safeNow(); if (!s) return null; const p = safeSpot(s.i); return { x: p.x, z: p.z, letter: '⌂', color: GOLDS, name: 'Safe house', label: SAFE[s.i].name }; }
  buildSafeMarker() {
    const b = new GeoBuilder();
    b.box(0, 0, 0, 1.8, 2.5, 0.25, 0x2a1d12);                 // a dark door in a gold frame, a lamp over it
    b.box(-1.0, 0, 0, 0.2, 2.75, 0.32, GOLD, F.METAL); b.box(1.0, 0, 0, 0.2, 2.75, 0.32, GOLD, F.METAL); b.box(0, 2.6, 0, 2.2, 0.2, 0.32, GOLD, F.METAL);
    b.box(0, 2.95, 0.25, 0.5, 0.3, 0.3, 0xffe08a, F.EMIT);
    b.cyl(0, 0.02, 1.4, 1.2, 0.04, 16, GOLD, F.EMIT, 'y', 1.2);
    this.safeMesh = new THREE.Mesh(b.build(), MAT.lite);
    this.safeMesh.visible = false;
    this.scene.add(this.safeMesh);
  }
  updateSafe(dt) {
    const s = this.safeNow(), P = G.player, pc = P.char;
    this.restCd -= dt;
    const show = !!s && G.started && !P.interior && !(G.homes && G.homes.at);
    this.safeMesh.visible = show;
    if (!show) return;
    const p = safeSpot(s.i);
    this.safeMesh.position.set(p.door[0] + Math.sin(p.yaw) * 0.16, Math.max(0, G.map.groundY(p.x, p.z)) + 0.15, p.door[1] + Math.cos(p.yaw) * 0.16); // gold frame + lamp on the door
    this.safeMesh.rotation.y = p.yaw;
    if (pc.vehicle || P.state !== 'alive' || G.cutscene.active || dist(p.x, p.z, pc.x, pc.z) > 2.4) return;
    G.places.setPrompt(this.restCd > 0 ? '🏠 Safe house (rested)' : `🏠 ${SAFE[s.i].name}: rest up`, this.restCd > 0 ? null : () => {
      G.ui.fade(); this.restCd = 60;
      pc.health = P.maxHealth(); if (G.police.stars) G.police.clear();
      bus.emit('sound', 'heal'); G.save.dirty();
      G.ui.toast(`🏠 Rested at the ${SAFE[s.i].name}. Health full, game saved.`, 3000);
    });
  }

  // ---------------------------------------------------------------- Jeffery's penthouse (a floor at the top of the tower)
  buildFloor(H, Y) {
    const fr = frameOf(H), b = new GeoBuilder(), g = new GeoBuilder(), cols = [], spots = [];
    const R = H.W / 2 - 0.65, Fz = H.D / 2 - 0.65, x0 = -R, x1 = R, z0 = -Fz, z1 = Fz, CH = 5.6;
    const MARBLE = 0xefebe3, BLACK = 0x0c0c0e, LEATHER = 0xf2efe8, WALNUT = 0x3a2a20;
    wtop(b, fr, x0, z0, x1, z1, Y + 0.01, MARBLE);
    for (let lx = x0 + 4; lx < x1; lx += 4) wtop(b, fr, lx - 0.04, z0, lx + 0.04, z1, Y + 0.015, GOLD, F.METAL);  // gold inlay
    wtop(b, fr, -3.2, -1.2, 3.2, 5.2, Y + 0.018, 0x14110c); wtop(b, fr, -2.8, -0.8, 2.8, 4.8, Y + 0.02, GOLD, F.METAL); wtop(b, fr, -2.4, -0.4, 2.4, 4.4, Y + 0.022, 0x14110c);
    wbox(b, fr, x0, z0, x1, z1, Y + CH, Y + CH + 0.15, 0xf8f5ee, 255, { bottom: true, top: false });
    // a gold light ring in the ceiling
    for (const [ax, az, bx, bz] of [[x0 + 2, z0 + 2, x1 - 2, z0 + 2.3], [x0 + 2, z1 - 2.3, x1 - 2, z1 - 2], [x0 + 2, z0 + 2, x0 + 2.3, z1 - 2], [x1 - 2.3, z0 + 2, x1 - 2, z1 - 2]]) wbox(b, fr, ax, az, bx, bz, Y + CH - 0.06, Y + CH, 0xffe9b0, F.EMIT, { bottom: true });
    const lights = [];
    for (let lx = x0 + 5; lx < x1 - 2; lx += 9) for (let lz = z0 + 5; lz < z1 - 2; lz += 9) { const p = xz(fr, lx, lz); lights.push(p.x, Y + CH - 0.6, p.z); }
    walls(b, g, fr, cols, x0, z0, x1, z1, Y, CH, { front: 'window', back: 'window', left: 'window', right: 'window' }, 0x1a1712);
    // the elevator core at the back, a gold EQUALIX wall on its front face
    const zc = z0 + 3.2;
    wbox(b, fr, -4.6, z0, -1.05, zc, Y, Y + CH, 0x17140f); wbox(b, fr, 1.05, z0, 4.6, zc, Y, Y + CH, 0x17140f); wbox(b, fr, -1.05, z0, 1.05, zc, Y + 3.0, Y + CH, 0x17140f);
    for (const s of [-1, 1]) wbox(b, fr, s * 1.05 - 0.12, zc, s * 1.05 + 0.12, zc + 0.08, Y, Y + 3.2, GOLD, F.METAL);
    wbox(b, fr, -1.25, zc, 1.25, zc + 0.08, Y + 3.0, Y + 3.2, GOLD, F.METAL);
    wbox(b, fr, -0.95, z0 + 0.25, 0.95, z0 + 0.3, Y + 0.0, Y + 3.0, 0xc9b27a, F.METAL);
    cols.push(box2(fr, -4.6, z0, -1.05, zc + 0.1, Y - 0.6, Y + CH)); cols.push(box2(fr, 1.05, z0, 4.6, zc + 0.1, Y - 0.6, Y + CH)); cols.push(box2(fr, -1.05, z0, 1.05, z0 + 0.4, Y - 0.6, Y + CH));
    spots.push({ k: 'eqxelev', ...xz(fr, 0, zc + 0.9), r: 1.2 });
    const lp = xz(fr, 0, zc + 0.1), px = textPx('EQUALIX', 7.6, 1.1);
    b.push(new THREE.Matrix4().makeTranslation(lp.x, 0, lp.z).multiply(new THREE.Matrix4().makeRotationY(H.yaw)));
    text(b, 'EQUALIX', 0, Y + 3.7, 0.02, px, 0xffd77a, F.EMIT);
    b.pop();
    // Jeffery's desk near the front windows: black glass on gold, a tall white chair, two guest chairs
    const dz = z1 - 7;
    wbox(b, fr, -2.8, dz - 0.9, 2.8, dz + 0.9, Y + 0.76, Y + 0.84, BLACK);
    for (const s of [-1, 1]) wbox(b, fr, s * 2.5 - 0.12, dz - 0.8, s * 2.5 + 0.12, dz + 0.8, Y, Y + 0.76, GOLD, F.METAL);
    wbox(b, fr, -0.6, dz + 1.3, 0.6, dz + 2.0, Y, Y + 0.55, LEATHER); wbox(b, fr, -0.6, dz + 1.85, 0.6, dz + 2.1, Y + 0.55, Y + 1.9, LEATHER);
    wbox(b, fr, -0.5, dz - 0.3, 0.5, dz + 0.1, Y + 0.84, Y + 1.4, 0x111111); wbox(b, fr, -0.45, dz - 0.31, 0.45, dz - 0.3, Y + 0.89, Y + 1.35, 0xffd23f, F.EMIT);
    for (const s of [-1, 1]) { wbox(b, fr, s * 1.4 - 0.4, dz - 2.4, s * 1.4 + 0.4, dz - 1.7, Y, Y + 0.48, 0x1a1712); wbox(b, fr, s * 1.4 - 0.4, dz - 2.5, s * 1.4 + 0.4, dz - 2.3, Y + 0.48, Y + 1.1, 0x1a1712); }
    cols.push(box2(fr, -2.8, dz - 0.9, 2.8, dz + 0.9, Y - 0.6, Y + 0.84));
    spots.push({ k: 'eqxjeff', ...xz(fr, 0, dz - 1.6), r: 2.2 });
    // the left wall: a long aquarium (lit), with fish
    const ax = x0 + 1.2;
    wbox(b, fr, ax - 0.5, -9, ax + 0.5, 9, Y, Y + 0.6, BLACK); wbox(b, fr, ax - 0.45, -8.9, ax + 0.45, 8.9, Y + 0.6, Y + 3.6, 0x1f7fd0, F.EMIT); wbox(b, fr, ax - 0.5, -9, ax + 0.5, 9, Y + 3.6, Y + 3.8, GOLD, F.METAL);
    for (let i = 0; i < 14; i++) { const fz = -8 + (i * 7.3) % 16, fy = Y + 1 + (i * 1.7) % 2.4; wbox(b, fr, ax + 0.46, fz, ax + 0.48, fz + 0.35, fy, fy + 0.16, i % 3 ? 0xff8a1a : 0xffe14a, F.EMIT); }
    cols.push(box2(fr, ax - 0.5, -9, ax + 0.5, 9, Y - 0.6, Y + 3.8));
    // the right side: a lounge of white sofas, a black grand piano, a gold statue of guess who
    const lx = x1 - 6;
    wtop(b, fr, lx - 3.6, -6, lx + 3.6, 2, Y + 0.03, 0x1a1712);
    wbox(b, fr, lx - 3, -5.4, lx - 2.1, 1.4, Y, Y + 0.45, LEATHER); wbox(b, fr, lx - 3, -5.4, lx - 2.7, 1.4, Y + 0.45, Y + 0.95, LEATHER);
    wbox(b, fr, lx - 3, 1.4, lx + 2.6, 2.2, Y, Y + 0.45, LEATHER); wbox(b, fr, lx - 3, 1.9, lx + 2.6, 2.2, Y + 0.45, Y + 0.95, LEATHER);
    wbox(b, fr, lx - 1.2, -3, lx + 1, -0.6, Y, Y + 0.38, GOLD, F.METAL); wbox(b, fr, lx - 1.25, -3.05, lx + 1.05, -0.55, Y + 0.38, Y + 0.42, BLACK);
    cols.push(box2(fr, lx - 3, -5.4, lx - 2.1, 2.2, Y - 0.6, Y + 0.95)); cols.push(box2(fr, lx - 3, 1.4, lx + 2.6, 2.2, Y - 0.6, Y + 0.95));
    wbox(b, fr, lx - 1.5, -12, lx + 1.2, -9.6, Y + 0.6, Y + 1.0, BLACK); for (const [a, c2] of [[-1.3, -11.8], [1, -11.8], [-0.2, -9.8]]) wbox(b, fr, lx + a - 0.06, c2 - 0.06, lx + a + 0.06, c2 + 0.06, Y, Y + 0.6, BLACK);
    cols.push(box2(fr, lx - 1.5, -12, lx + 1.2, -9.6, Y - 0.6, Y + 1.0));
    const st = xz(fr, x1 - 2.2, z1 - 2.2);
    wbox(b, fr, x1 - 2.8, z1 - 2.8, x1 - 1.6, z1 - 1.6, Y, Y + 1.0, BLACK);
    b.cyl(st.x, Y + 1.0, st.z, 0.32, 1.1, 10, GOLD, F.METAL, 'y', 0.42); b.cyl(st.x, Y + 2.15, st.z, 0.24, 0.42, 10, GOLD, F.METAL);
    cols.push(box2(fr, x1 - 2.8, z1 - 2.8, x1 - 1.6, z1 - 1.6, Y - 0.6, Y + 1.2));
    // a gold bar along the back right, walnut shelves
    wbox(b, fr, x1 - 9.5, z0 + 4.5, x1 - 3, z0 + 5.4, Y, Y + 1.1, BLACK); wbox(b, fr, x1 - 9.55, z0 + 4.45, x1 - 2.95, z0 + 5.45, Y + 1.1, Y + 1.18, GOLD, F.METAL);
    wbox(b, fr, x1 - 9.5, z0 + 0.4, x1 - 3, z0 + 0.8, Y + 1.2, Y + 3.2, WALNUT); wbox(b, fr, x1 - 9.4, z0 + 0.8, x1 - 3.1, z0 + 0.82, Y + 1.6, Y + 1.65, 0xffe9b0, F.EMIT);
    cols.push(box2(fr, x1 - 9.55, z0 + 4.45, x1 - 2.95, z0 + 5.45, Y - 0.6, Y + 1.18));
    spots.push({ k: 'bar', ...xz(fr, x1 - 6.2, z0 + 6.6), r: 2.0 });
    // tall plants in the corners
    for (const [px2, pz2] of [[x0 + 1.2, z1 - 1.2], [x0 + 1.2, z0 + 1.2], [x1 - 1.2, z0 + 1.2]]) { wbox(b, fr, px2 - 0.4, pz2 - 0.4, px2 + 0.4, pz2 + 0.4, Y, Y + 0.7, GOLD, F.METAL); wbox(b, fr, px2 - 0.6, pz2 - 0.6, px2 + 0.6, pz2 + 0.6, Y + 0.7, Y + 2.8, 0x2f7d36); }
    const [cx0, cz0] = poiToWorld(fr, x0, z0), [cx1, cz1] = poiToWorld(fr, x1, z1);
    const spawn = poiToWorld(fr, 0, zc + 1.6);
    return { geo: b.build(), glassGeo: g.build(), cols, spots, lights, y: Y, spawn, spawnYaw: H.yaw, floorRef: { y: Y, x0: Math.min(cx0, cx1), x1: Math.max(cx0, cx1), z0: Math.min(cz0, cz1), z1: Math.max(cz0, cz1) } };
  }
  inPenthouse() { const at = G.homes && G.homes.at; return !!(at && at.H.eqx); }
  // the lobby elevator (and the one upstairs): the penthouse is by appointment only until you've met him
  openElevator(H, from) {
    const met = (G.save.data.eqxStory || 0) >= 1, sealed = (G.save.data.eqxStory || 0) >= 11;
    const opts = from === 'lobby' ? [{ k: 'eqx', label: '🏛️ Penthouse', sub: sealed ? 'sealed by the FBI' : met ? 'Equalix Capital' : 'by appointment only', ok: met && !sealed }] : [{ k: 'lobby', label: '🛎️ Lobby', ok: true, down: true }];
    G.elevator.open({ title: 'Equalix Tower', opts, onPick: (o) => this.go(H, o) });
  }
  go(H, o) { G.homes.travel(H, o); if (o.k === 'eqx') { this.placeJeff(H); G.ui.toast('🏛️ Equalix Capital · Penthouse', 2200); } else this.dropJeff(); }
  spot(H, s) {
    if (s.k === 'eqxelev') G.places.setPrompt('Elevator', () => this.openElevator(H, 'up'));
    else if (s.k === 'eqxjeff' && this.jeff) G.places.setPrompt('Talk to Jeffery', () => { G.ui.speech(this.jeff, this.jeffLine()); this.jeff.pose.reach = 0.4; });
  }
  jeffLine() {
    const k = G.save.data.eqxStory || 0;
    if (k >= 10) return pickLine(["Whright's gone. His friends aren't. Keep your phone on.", 'You know what the best thing about this view is? Whright can\'t see it anymore.', 'Look out for my calls. I have more work. Always more work.']);
    const s = this.safeNow();
    return s ? `Shouldn't you be at the ${SAFE[s.i].name}? I'll call when I need you.` : 'Welcome to Equalix Capital.';
  }
  placeJeff(H) {
    this.dropJeff();
    const fr = frameOf(H), Fz = H.D / 2 - 0.65, Y = G.homes.at.fl.y, p = poiToWorld(fr, 0.4, Fz - 5.2);
    const c = new Character(JEFF_LOOK.model, p[0], p[1], H.yaw + Math.PI);
    Object.assign(c, { keep: true, noCash: true, invulnerable: true, mission: true, friendly: true, noCrime: true });
    c.paint = JEFF_LOOK.paint; c.paint2 = JEFF_LOOK.paint2; c.skin = JEFF_LOOK.skin;
    c.y = Y; c.floorRef = G.homes.at.fl.floorRef;
    G.npc.add(c);
    this.jeff = c; c.voice = 'jeffery';
  }
  dropJeff() { if (this.jeff) { G.npc.remove(this.jeff); this.jeff = null; } }

  // chapter 1: up to the penthouse, Jeffery turns from the window and makes his pitch, then back down to the street
  meetScene(ch, done) {
    const H = tower(), P = G.player, pc = P.char, self = this;
    if (!H) { done(); return; }
    if (pc.vehicle) P.exitVehicle(false);
    G.homes.travel(H, { k: 'eqx' });
    this.placeJeff(H);
    const fr = frameOf(H), Fz = H.D / 2 - 0.65, Y = G.homes.at.fl.y, j = this.jeff, you = G.save.data.name || 'You';
    const W = (lx, lz) => poiToWorld(fr, lx, lz);
    const [wx, wz] = W(0.4, Fz - 1.6); j.x = wx; j.z = wz; j.yaw = H.yaw; // looking out of the window
    G.cutscene.play('eqxmeet', function* () {
      const [sx, sz] = W(0, -Fz + 5);
      pc.x = sx; pc.z = sz; pc.y = Y; pc.yaw = H.yaw; pc.weapon = null;
      // wide: the whole floor, Jeffery a silhouette against Miami
      const [c1x, c1z] = W(-8, -Fz + 3), [l1x, l1z] = W(0, Fz - 3);
      this.cut(c1x, Y + 4.2, c1z, l1x, Y + 1.8, l1z);
      this.glide(...(() => { const [a, b] = W(-5, -Fz + 7); return [a, Y + 3.2, b]; })(), l1x, Y + 1.5, l1z, 0.35);
      const [tx, tz] = W(0, Fz - 9.2);
      const r = this.walkTo(pc, tx, tz, 1.4);
      yield 2.4;
      j.yaw = H.yaw + Math.PI;
      const [jx, jz] = W(0, Fz - 8.2);
      yield this.walkTo(j, jx, jz, 1.3);
      yield r;
      pc.yaw = H.yaw; j.yaw = H.yaw + Math.PI;
      const mx = (pc.x + j.x) / 2, mz = (pc.z + j.z) / 2, rx = Math.cos(H.yaw), rz = -Math.sin(H.yaw), fx = Math.sin(H.yaw), fz = Math.cos(H.yaw);
      this.cut(mx + rx * 3.4, Y + 1.6, mz + rz * 3.4, mx, Y + 1.4, mz);
      this.glide(mx + rx * 2.8, Y + 1.65, mz + rz * 2.8, mx, Y + 1.45, mz, 0.3);
      let i = 0;
      for (const raw of ch.intro) {
        const mine = raw.startsWith('YOU:'), line = mine ? raw.slice(4).trim() : raw;
        if (i > 0) {
          if (mine) this.cut(j.x - fx * 1.2 + rx * 0.6, Y + 1.75, j.z - fz * 1.2 + rz * 0.6, pc.x, Y + 1.55, pc.z);
          else if (i % 2) this.cut(pc.x - fx * 1.3 - rx * 0.6, Y + 1.75, pc.z - fz * 1.3 - rz * 0.6, j.x, Y + 1.6, j.z);
          else { this.cut(mx + rx * 3.2, Y + 1.6, mz + rz * 3.2, mx, Y + 1.45, mz); this.glide(mx + rx * 2.6, Y + 1.6, mz + rz * 2.6, mx, Y + 1.45, mz, 0.3); }
        }
        this.say(mine ? you : 'Jeffery Equalix', line);
        (mine ? pc : j).pose.reach = 0.35;
        yield 1.4 + line.length * 0.05;
        i++;
      }
      this.say(null);
    }, () => {
      // either way: back down to the street, the job starts
      self.dropJeff();
      G.homes.travel(H, { k: 'lobby' });
      G.ui.toast('🏛️ "Mr. Equalix will see you again when it\'s done."', 3000);
      done();
    });
  }

  // ---------------------------------------------------------------- the finale
  makeFinale() {
    const self = this;
    return [
      { type: 'custom', text: 'Get to Whright Aviation at MIA', loc: hangarFront(),
        onStart: () => self.startRun(),
        update: () => { const r = self.run, pc = G.player.char; if (!r) return false; const d = dist(pc.x, pc.z, WHANGAR.x, WHANGAR.z); if (d < 260 && !r.spawned) self.spawnHangar(); return d < 110; } },
      { type: 'custom', text: "Take out Whright's guards", noMarker: true,
        onStart: () => { G.ui.bigText('WHEELS UP', GOLDS, 'Whright is at the hangar'); self.whrightBoards(); },
        update: () => { const r = self.run, left = r.guards.filter((c) => !c.dead && !c.removed).length; G.ui.objective(`Take out Whright's guards (${r.guards.length - left}/${r.guards.length})`); return left === 0; } },
      { type: 'custom', text: "Chase the jet in Whright's car!", noMarker: true,
        onStart: () => self.powerUp(),
        update: (a, dt) => self.chaseUpdate(dt) },
      { type: 'custom', text: 'Beat up Whilliam Whright', noMarker: true,
        onStart: () => self.cabinStart(),
        update: () => self.fightUpdate() },
      ...this.makeFlight(false),
    ];
  }
  makeFlight(checkpoint) {
    const self = this;
    const steps = [
      { type: 'custom', text: 'Fly the jet back to MIA and land it', loc: () => ({ x: -1030, z: -1300, label: 'MIA runway 09/27' }),
        onStart: () => { if (!self.run) self.startRun(true); if (checkpoint || !self.run.jet2) self.toTheSky(checkpoint); self.run.stage = 'flight'; },
        update: () => self.flightUpdate() },
    ];
    return steps;
  }
  startRun(quiet) {
    this.endRun();
    this.run = { stage: 'go', guards: [], group: { alert: false }, chars: [], vehs: [], spawned: false };
    if (quiet) return;
    const inv = G.save.data.inv;
    for (const [id, m, r] of [['rifle', 30, 180], ['pistol', 12, 48]]) { inv.weapons[id] = inv.weapons[id] || { mag: m, reserve: 0 }; inv.weapons[id].reserve += r; inv.weapons[id].mag = m; }
    inv.armor = (inv.armor || 0) + 1; G.player.char.armor = 100;
    bus.emit('invChanged'); bus.emit('sound', 'reload'); G.save.dirty();
    G.ui.toast('🪖 Jeffery left you a rifle, ammo and a vest at the safe house', 3800);
  }
  npc(look, x, z, yaw, extra) {
    const c = new Character(look.model || 'cit04', x, z, yaw);
    if (look.paint) { c.paint = look.paint; c.paint2 = look.paint2; } if (look.skin) c.skin = look.skin;
    Object.assign(c, { keep: true, noCash: true, mission: true, noCrime: true }, extra || {});
    c.y = Math.max(0, G.map.groundY(x, z));
    G.npc.add(c);
    this.run.chars.push(c);
    return c;
  }
  spawnHangar() {
    const r = this.run, h = WHANGAR, z0 = h.z - h.d / 2;
    r.spawned = true;
    // the jet inside, nose out; Whright and his pilot beside it; his car by the door; the guards
    const jet = G.vehicles.spawn('jet', JET_PATH[0][0], JET_PATH[0][1], Math.PI, 0x1d3f8a);
    Object.assign(jet, { keep: true, mission: true, noEnter: true, static: true });
    r.jet = jet; r.vehs.push(jet);
    const car = G.vehicles.spawn('supercar', h.x + h.w / 2 + 6, z0 - 6, Math.PI, 0xe8e8ec);
    car.keep = true; car.mission = true; r.car = car; r.vehs.push(car);
    r.whright = this.npc(WHRIGHT_LOOK, h.x - 4, h.z + 2, Math.PI, { invulnerable: true, friendly: true }); r.whright.voice = 'whright';
    r.pilot = this.npc({ model: 'cit02', paint: [0.95, 0.95, 0.97], paint2: [0.1, 0.1, 0.12] }, h.x - 5.5, h.z + 3, Math.PI, { invulnerable: true, friendly: true });
    const posts = [[-14, 4], [14, 4], [-10, -10], [10, -10], [-18, -22], [18, -22], [0, -26], [-6, -34], [8, -34], [26, -12], [-26, -8], [4, 10]];
    for (const [ox, oz] of posts) {
      const x = h.x + ox, z = h.z + oz;
      const c = this.npc(Object.assign({ model: 'cit04' }, SUIT), x, z, Math.atan2(-ox, -oz), { hostile: true, noCash: false, gun: Math.random() < 0.45 ? 'rifle' : 'pistol' });
      c.health = 85; c.armor = 20;
      c.brain = new IronBrain(c, r.group, [x, z, c.yaw]);
      r.guards.push(c);
    }
    G.ui.toast("✈️ Whright Aviation: guards everywhere. The jet's inside.", 3500);
  }
  // Whright and the pilot walk up the airstairs and vanish into the jet
  whrightBoards() {
    const r = this.run;
    if (!r || !r.jet) return;
    r.boardT = 0;
    if (r.whright) G.ui.speech(r.whright, "Equalix sent you? Get me out of here. NOW.");
  }
  boardUpdate(dt) {
    const r = this.run;
    if (!r || r.boardT === undefined || !r.jet) return;
    r.boardT += dt;
    const door = this.jetDoor(r.jet, 2.2);
    for (const c of [r.whright, r.pilot]) {
      if (!c || c.removed || c.hidden) continue;
      const dx = door[0] - c.x, dz = door[1] - c.z, d = Math.hypot(dx, dz);
      if (d < 0.6 || r.boardT > 14) { c.hidden = true; c.x = r.jet.x; c.z = r.jet.z; continue; }
      c.yaw += angDiff(Math.atan2(dx, dz), c.yaw) * Math.min(1, dt * 6);
      c.physics(dt, dx / d * 2.6, dz / d * 2.6, 10);
    }
  }
  // the door on the jet's left side, a little behind the cockpit (off = metres out from the fuselage)
  jetDoor(v, off = 1.4) { const f = [Math.sin(v.yaw), Math.cos(v.yaw)], l = [Math.cos(v.yaw), -Math.sin(v.yaw)]; return [v.x + f[0] * 3.2 + l[0] * off, v.z + f[1] * 3.2 + l[1] * off]; }

  powerUp() {
    const r = this.run, jet = r.jet, pc = G.player.char;
    r.stage = 'chase'; r.s = 0; r.speed = 0; r.lift = 0;
    r.pathL = [0]; for (let i = 1; i < JET_PATH.length; i++) r.pathL.push(r.pathL[i - 1] + dist(JET_PATH[i - 1][0], JET_PATH[i - 1][1], JET_PATH[i][0], JET_PATH[i][1]));
    for (const c of [r.whright, r.pilot]) if (c && !c.removed) { c.hidden = true; c.x = jet.x; c.z = jet.z; }
    r.boardT = undefined;
    bus.emit('sound', 'plane');
    const self = this;
    G.cutscene.play('eqxpower', function* () {
      const f = [Math.sin(jet.yaw), Math.cos(jet.yaw)];
      this.cut(jet.x + f[0] * 22 + 6, 1.4, jet.z + f[1] * 22 + 3, jet.x, 2, jet.z);
      this.glide(jet.x + f[0] * 16 + 4, 1.2, jet.z + f[1] * 16 + 2, jet.x, 1.8, jet.z, 0.5);
      this.say('Whilliam Whright', "(over the PA) Equalix's errand boy. You're too late. Enjoy the runway.");
      r.go = true;
      yield 3.6;
      if (r.car && !r.car.destroyed) { this.cut(r.car.x + 5, 2.2, r.car.z - 6, r.car.x, 0.8, r.car.z); this.say(null); G.ui.toast("🔑 Whright's car. Keys are in it.", 2600); yield 1.6; }
      this.say(null);
    }, () => { r.go = true; if (r.car && !r.car.destroyed) G.minimap.setRoute(r.car.x, r.car.z, "Whright's car"); void self; void pc; });
  }
  // the jet follows its route: taxi at 14 m/s, then the take-off roll, then up and away if you're not on it
  jetUpdate(dt) {
    const r = this.run;
    if (!r || !r.jet || !r.go || r.caught || r.jet.removed) return;
    const v = r.jet, L = r.pathL, total = L[L.length - 1];
    const rolling = r.s >= L[ROLL_FROM];
    r.speed = rolling ? Math.min(62, r.speed + dt * 2.1) : Math.min(14, r.speed + dt * 3);
    if (!rolling && r.s > L[ROLL_FROM] - 30) r.speed = Math.min(r.speed, 8);
    r.s = Math.min(total, r.s + r.speed * dt);
    let i = 1; while (i < L.length - 1 && L[i] < r.s) i++;
    const a = JET_PATH[i - 1], b = JET_PATH[i], k = (r.s - L[i - 1]) / Math.max(1e-3, L[i] - L[i - 1]);
    v.x = a[0] + (b[0] - a[0]) * k; v.z = a[1] + (b[1] - a[1]) * k;
    v.yaw += angDiff(Math.atan2(b[0] - a[0], b[1] - a[1]), v.yaw) * Math.min(1, dt * 3);
    if (v.x < LIFT_X) { r.lift += dt; v.pitch = Math.max(-0.2, -r.lift * 0.12); }
    v.y = Math.max(0, G.map.groundY(v.x, v.z)) + Math.max(0, r.lift - 0.8) * r.lift * 4;
    v.speed = r.speed; v.vx = Math.sin(v.yaw) * r.speed; v.vz = Math.cos(v.yaw) * r.speed;
    r.rolling = rolling;
  }
  chaseUpdate() {
    const r = this.run, pc = G.player.char, v = pc.vehicle;
    if (r && r.caughtDone) return true;
    if (!r || !r.jet || r.caught) return false;
    if (r.lift > 4.5) { G.missions.fail('Whright got away.'); return false; }
    if (!r.go) return false;
    const d = dist(pc.x, pc.z, r.jet.x, r.jet.z);
    G.ui.objective(!v ? "Get in Whright's car and chase the jet!" : !r.rolling ? 'Stay with the jet. It\'s heading for the runway' : d > 40 ? `Catch the jet! (${Math.round(d)} m)` : 'Pull up alongside the jet!');
    if (v && v.kind === 'car' && r.rolling && d < 12 && Math.abs(v.speed) > 8) { r.caught = true; this.jumpScene(v); }
    return false;
  }
  // the stunt: up through the window onto the roof, along the runway at 150 km/h, and the leap onto the wing root
  jumpScene(car) {
    const r = this.run, jet = r.jet, P = G.player, pc = P.char, self = this;
    r.stage = 'jump';
    const look = { paint: pc.paint, paint2: pc.paint2, skin: pc.skin };
    G.cutscene.play('eqxjump', function* () {
      const sp = Math.max(30, r.speed), f = () => [Math.sin(jet.yaw), Math.cos(jet.yaw)], l = () => [Math.cos(jet.yaw), -Math.sin(jet.yaw)];
      car.static = true; car.speed = sp;
      // both of them roll on together (kinematic) while this plays
      this.tasks.push((dt) => {
        if (dt > 50) return true;
        const F2 = f(), L2 = l();
        jet.x += F2[0] * sp * dt; jet.z += F2[1] * sp * dt; jet.vx = F2[0] * sp; jet.vz = F2[1] * sp; jet.speed = sp;
        car.x = jet.x + F2[0] * 1.5 + L2[0] * 4.2; car.z = jet.z + F2[1] * 1.5 + L2[1] * 4.2; car.yaw = jet.yaw; car.vx = jet.vx; car.vz = jet.vz;
        if (car.driver) car.placeDriver(car.driver);
        return !self.run || self.run.stage !== 'jump';
      });
      const cam = (bx, by, bz, lx, ly, lz) => { this.tasks.push(() => { const F2 = f(), L2 = l(); const C = this.cam; C.tPos.set(jet.x + F2[0] * bx + L2[0] * bz, by, jet.z + F2[1] * bx + L2[1] * bz); C.tLook.set(jet.x + F2[0] * lx + L2[0] * lz, ly, jet.z + F2[1] * lx + L2[1] * lz); C.lerp = 99; return !self.run || self.run.camTag !== tag; }); };
      let tag = 1; r.camTag = 1;
      cam(9, 1.3, 9, 1, 1.2, 3.5);
      this.say(null);
      yield 1.4;
      // out of the window and up on the roof (a stand-in: you're still "in" the car until the jump)
      pc.hidden = true;
      const me = this.spawnChar(pc.model || 'male', car.x, car.z, car.yaw, look);
      me.invulnerable = true;
      let phase = 'roof', jt = 0;
      this.tasks.push((dt) => {
        if (dt > 50) return true;
        const F2 = f(), L2 = l();
        if (phase === 'roof') { me.x = car.x - F2[0] * 0.3; me.z = car.z - F2[1] * 0.3; me.y = car.y + 1.42; me.yaw = jet.yaw - Math.PI / 2 + 0.3; me.pose.state = 'stand'; me.pose.walk = 0; }
        else if (phase === 'jump') {
          jt = Math.min(1, jt + dt / 0.85);
          const ax = car.x, az = car.z, ay = car.y + 1.42, d2 = self.jetDoor(jet, 0.9), by = jet.y + 2.0;
          me.x = ax + (d2[0] - ax) * jt; me.z = az + (d2[1] - az) * jt; me.y = ay + (by - ay) * jt + Math.sin(jt * Math.PI) * 1.6;
          me.pose.fall = 0.6;
        } else { const d2 = self.jetDoor(jet, 0.9); me.x = d2[0]; me.z = d2[1]; me.y = jet.y + 2.0; }
        void L2;
        return !self.run || self.run.stage !== 'jump';
      });
      r.camTag = ++tag; cam(-2.5, 3.2, 8, 0.5, 2.0, 3.6);
      this.say(G.save.data.name || 'You', '...this is a terrible idea.');
      yield 2.2;
      r.camTag = ++tag; cam(6, 0.6, 7.5, -1, 2.4, 2.5);
      this.say(null);
      phase = 'jump'; bus.emit('sound', 'jump');
      yield 0.9;
      phase = 'hold';
      r.camTag = ++tag; cam(2, 2.6, 2.8, 3.2, 2.2, 0.5);
      yield 1.1;
      G.ui.black(true);
      yield 0.6;
    }, () => {
      // the car is left behind, the jet is "in the air" now: the next part is in the cabin
      const run = self.run;
      if (!run) return;
      run.stage = 'cabin'; run.caughtDone = true;
      if (P.vehicle) P.exitVehicle(false);
      pc.hidden = false;
      if (car && !car.destroyed) { car.static = false; car.ctrl.throttle = 0; car.ctrl.handbrake = true; car.speed *= 0.6; }
      if (run.jet && !run.jet.removed) { G.vehicles.remove(run.jet); run.vehs = run.vehs.filter((x) => x !== run.jet); run.jet = null; }
    });
  }

  // ---------------------------------------------------------------- the cabin (built far off the map, like the heist floors)
  ensureCabin() {
    if (this.cabin) return this.cabin;
    const L = { id: 'WJET', label: 'Whright One', ox: 14000, oz: 600, W: 4.6, D: 15, H: 2.5, floor: 0x3a2c22, wall: 0xece4d4, camMax: 2.3 };
    const lv = { L, b: new GeoBuilder(), pts: {}, lights: [], camMax: L.camMax, anchor: [-1300, -1300] };
    shell(lv);
    const hw = L.W / 2, hd = L.D / 2, CREAM = 0xf2ead8, WOOD = 0x5a3a22;
    // carpet runner, wood trim, little oval windows (lit: it's bright up here) both sides
    box(lv, -0.9, -hd, 0.9, hd, 0.02, 0.03, 0x6a1f2a);
    for (const s of [-1, 1]) {
      box(lv, s * hw - 0.06, -hd, s * hw + 0.06, hd, 0.85, 0.95, WOOD, F.METAL);
      for (let z = -hd + 1.8; z < hd - 1.5; z += 1.35) box(lv, s * (hw - 0.03) - 0.02, z - 0.26, s * (hw - 0.03) + 0.02, z + 0.26, 1.15, 1.6, 0xd8ecff, F.EMIT);
    }
    // club seats at the back, a sofa and a table in the middle (open floor for the fight), two seats up front
    for (const [x, z] of [[-1.55, -5.2], [1.55, -5.2], [-1.55, -3.4], [1.55, -3.4], [-1.55, 4.6], [1.55, 4.6]]) solid(lv, x - 0.42, z - 0.42, x + 0.42, z + 0.42, 0.5, CREAM);
    for (const [x, z] of [[-1.55, -5.65], [1.55, -5.65], [-1.55, 4.15], [1.55, 4.15]]) box(lv, x - 0.42, z - 0.08, x + 0.42, z + 0.08, 0.5, 1.15, CREAM);
    solid(lv, hw - 0.6, -1.4, hw - 0.05, 1.6, 0.5, CREAM); box(lv, hw - 0.2, -1.4, hw - 0.05, 1.6, 0.5, 1.0, CREAM);
    solid(lv, -0.4, -4.6, 0.4, -4.0, 0.72, WOOD);
    // the cockpit door (front) and the main door (back left), gold trim
    box(lv, -0.55, hd - 0.08, 0.55, hd - 0.02, 0, 2.05, WOOD); box(lv, -0.62, hd - 0.1, 0.62, hd - 0.04, 2.05, 2.12, GOLD, F.METAL);
    box(lv, -hw + 0.02, -hd + 1.0, -hw + 0.08, -hd + 2.0, 0, 2.0, 0xd0d4da, F.METAL);
    lv.pts.door = { x: L.ox - hw + 0.6, z: L.oz - hd + 1.5 };
    lv.pts.cockpit = { x: L.ox, z: L.oz + hd - 0.7 };
    lv.pts.you = { x: L.ox - 0.8, z: L.oz - hd + 2.2 };
    lv.pts.whright = { x: L.ox + 0.3, z: L.oz + 1.6 };
    lv.mesh = new THREE.Mesh(lv.b.build(), MAT.city);
    lv.mesh.matrixAutoUpdate = false; lv.mesh.updateMatrix(); lv.mesh.visible = false;
    this.scene.add(lv.mesh); lv.b = null;
    // the open door: a white slab of sky, only shown while it's open
    const dm = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 2.0), new THREE.MeshBasicMaterial({ color: 0xeaf6ff }));
    dm.position.set(L.ox - hw + 0.1, 1.0, L.oz - hd + 1.5); dm.rotation.y = Math.PI / 2; dm.visible = false;
    this.scene.add(dm); lv.sky = dm;
    this.cabin = lv;
    return lv;
  }
  showCabin(on) { const lv = this.cabin; if (!lv) return; lv.mesh.visible = on; if (!on) lv.sky.visible = false; if (!on && G.player.interior === lv) G.player.interior = null; }
  cabinStart() {
    const r = this.run, lv = this.ensureCabin(), P = G.player, pc = P.char, L = lv.L, self = this;
    r.stage = 'cabin';
    this.showCabin(true);
    P.interior = lv;
    if (P.vehicle) P.exitVehicle(false);
    P.spawnAt(lv.pts.you.x, lv.pts.you.z, 0);
    pc.floorRef = null;
    G.ui.black(false); G.ui.fade();
    if (G.police.stars) G.police.clear();
    G.minimap.clearRoute();
    // Whright stands up to meet you; the pilot stays in the cockpit
    for (const c of [r.whright, r.pilot]) if (c && !c.removed) G.npc.remove(c);
    const w = r.whright = this.npc(WHRIGHT_LOOK, lv.pts.whright.x, lv.pts.whright.z, Math.PI, { hostile: false, invulnerable: true }); w.voice = 'whright';
    w.health = 200;
    r.pilot = null;
    if (P.equipped !== 'fist') P.equip('fist');
    G.cutscene.play('eqxcabin', function* () {
      this.cut(L.ox + 1.6, 1.8, L.oz - 4.6, L.ox - 0.2, 1.3, L.oz + 0.6);
      this.say('Whilliam Whright', 'You. You jumped onto a moving plane. Who DOES that?');
      yield 3.0;
      this.cut(L.ox - 0.3, 1.6, L.oz + 0.2, pc.x, 1.5, pc.z);
      this.say(G.save.data.name || 'You', 'Jeffery says hi.');
      yield 2.0;
      this.cut(pc.x + 0.4, 1.7, pc.z - 1.2, w.x, 1.5, w.z);
      this.say('Whilliam Whright', "Equalix. Of course. Fine. No guns up here, genius. One stray bullet and we ALL go out the window.");
      w.pose.reach = 0.4;
      yield 4.2;
      this.say('Whilliam Whright', 'So we do this the old way.');
      yield 2.0;
      this.say(null);
    }, () => {
      w.invulnerable = false; w.hostile = true; w.friendly = false;
      w.brain = new Brawler(w, r);
      r.fight = true;
      G.ui.toast('👊 Fists only up here', 2200);
      void self;
    });
  }
  fightUpdate() {
    const r = this.run, P = G.player, w = r && r.whright;
    if (r && r.thrown) return true;
    if (!r || !w) return false;
    if (!r.fight || G.cutscene.active) return false;
    if (P.equipped !== 'fist') { P.equip('fist'); G.ui.toast('👊 No guns! One bullet and the cabin depressurises', 1800); }
    const left = Math.max(0, w.health - 60);
    G.ui.objective(`Beat up Whilliam Whright · ❤ ${Math.ceil(left / 140 * 100)}%`);
    if (w.health <= 60 && !r.beaten) { r.beaten = true; this.throwScene(); }
    return false;
  }
  throwScene() {
    const r = this.run, lv = this.cabin, L = lv.L, P = G.player, pc = P.char, w = r.whright, self = this;
    w.brain = null; w.invulnerable = true; w.hostile = false;
    const pilot = this.npc({ model: 'cit02', paint: [0.95, 0.95, 0.97], paint2: [0.1, 0.1, 0.12] }, lv.pts.cockpit.x, lv.pts.cockpit.z, Math.PI, { invulnerable: true, friendly: true });
    r.pilot = pilot;
    const door = lv.pts.door, you = G.save.data.name || 'You';
    G.cutscene.play('eqxthrow', function* () {
      w.pose.state = 'ragdoll'; w.knockT = 99;
      this.cut(L.ox + 1.7, 1.9, L.oz - 1.5, w.x, 0.6, w.z);
      this.say('Whilliam Whright', 'Okay! Okay. You win. Whatever he pays you, I double it.');
      yield 3.0;
      pilot.pose.handsUp = true;
      this.cut(L.ox - 1.2, 1.7, L.oz + 2.8, pilot.x, 1.5, pilot.z);
      this.say('Pilot', 'Whoa, whoa! I just fly the plane!');
      yield 2.4;
      this.say(you, 'Not anymore.');
      yield 1.6;
      // the door: wind, light, a lot of noise
      lv.sky.visible = true; bus.emit('sound', 'explosion');
      this.cut(L.ox + 1.6, 1.8, L.oz - 2.2, door.x, 1.2, door.z);
      this.say(you, "Parachutes are under the seats. You'll figure it out.");
      w.pose.state = 'stand'; w.knockT = 0; w.pose.handsUp = true;
      const wd = this.walkTo(w, door.x + 0.5, door.z, 2.2);
      yield wd;
      // out he goes
      let t = 0; this.tasks.push((dt) => { t += Math.min(dt, 0.1); w.x = door.x + 0.5 - t * 9; w.y = 1 - t * t * 6; if (t > 0.5 || dt > 50) { w.hidden = true; return true; } return false; });
      this.say('Whilliam Whright', 'EQUALIIIIIX!');
      yield 1.6;
      pilot.pose.handsUp = true;
      yield this.walkTo(pilot, door.x + 0.5, door.z, 2.4);
      let t2 = 0; this.tasks.push((dt) => { t2 += Math.min(dt, 0.1); pilot.x = door.x + 0.5 - t2 * 9; pilot.y = 1 - t2 * t2 * 6; if (t2 > 0.5 || dt > 50) { pilot.hidden = true; return true; } return false; });
      this.say('Pilot', 'I hate this jooooob!');
      yield 1.4;
      lv.sky.visible = false;
      this.cut(L.ox - 0.8, 1.7, L.oz - 3, L.ox, 1.4, L.oz + L.D / 2);
      this.say(you, '...so who is flying the plane?');
      yield 2.0;
      this.say(null);
      G.ui.black(true);
      yield 0.5;
    }, () => {
      const run = self.run;
      if (!run) return;
      for (const c of [w, pilot]) if (c && !c.removed) G.npc.remove(c);
      run.whright = run.pilot = null;
      run.thrown = true;
      G.ui.black(false);
      self.toTheSky(false);
    });
  }
  // the cockpit: you're in the left seat of Whright's jet, west of Miami, over the bay, heading home
  toTheSky(checkpoint) {
    const r = this.run, P = G.player, pc = P.char;
    if (!r) return;
    this.showCabin(false);
    if (P.interior === this.cabin) P.interior = null;
    G.ui.fade();
    const yaw = -Math.PI / 2, V = 78, x = 1500, z = -1300, y = 230;
    const v = G.vehicles.spawn('jet', x, z, yaw, 0x1d3f8a);
    v.keep = true; v.mission = true;
    v.y = y; v.vx = Math.sin(yaw) * V; v.vz = Math.cos(yaw) * V; v.vy = 0;
    initPlane(v);
    v.grounded = false; v.gearDown = false; v.gearT = 0; v.thr = 0.45;
    r.jet2 = v; r.vehs.push(v);
    if (pc.vehicle) P.exitVehicle(false);
    pc.x = x; pc.z = z; pc.y = y; pc.floorRef = null;
    P.enterVehicle(v);
    r.stage = 'flight';
    G.ui.bigText(checkpoint ? 'CHECKPOINT' : 'WHRIGHT ONE', GOLDS, 'Fly it home. Land at MIA');
    setTimeout(() => { if (this.run === r && !G.facetime.active) G.facetime.call('jeffery', ["Tell me that's you flying Whright's jet. It's you? Of course it's you.", "Bring it home. MIA, runway 09/27. Gear down, nice and slow. I'm waiting on the apron."], null); }, 2500);
  }
  flightUpdate() {
    const r = this.run, pc = G.player.char, v = r && r.jet2;
    if (!r || !v) return false;
    if (v.destroyed || v.removed) { G.missions.fail("You wrecked Whright's jet."); return false; }
    if (pc.vehicle !== v && !v.grounded) return false;
    const land = A.land, onAirport = v.x > land.x0 && v.x < land.x1 && v.z > land.z0 && v.z < land.z1;
    G.ui.objective(v.grounded && onAirport ? 'Brake to a stop' : v.grounded ? 'Land at MIA' : `Fly back to MIA and land (${Math.round(dist(v.x, v.z, -1030, -1300))} m)`);
    return v.grounded && onAirport && Math.abs(v.speed || Math.hypot(v.vx, v.vz)) < 6;
  }
  // the end: Jeffery and his limo on the apron, the big payout, "look out for more calls"
  finalPayout() {
    const r = this.run, P = G.player, pc = P.char, self = this, def = EQX[EQX.length - 1];
    let paid = false;
    const give = () => { if (paid) return; paid = true; G.save.addMoney(def.pay); G.ui.moneyPop(def.pay); if (G.qb) G.qb.log(def.pay, 'Jeffery Equalix', def.title); };
    const v = r && r.jet2;
    if (P.vehicle) P.exitVehicle(false);
    G.ui.fade();
    // the jet rolls to a stop next to Jeffery (fade), you climb out
    const jx = JEFF_SPOT[0], jz = JEFF_SPOT[1];
    if (v && !v.destroyed) { v.x = jx - 14; v.z = jz - 16; v.y = Math.max(0, G.map.groundY(v.x, v.z)); v.yaw = Math.PI / 2; if (v.q) v.q.setFromEuler(new THREE.Euler(0, v.yaw, 0, 'YXZ')); if (v.vel) v.vel.set(0, 0, 0); v.vx = v.vz = 0; v.speed = 0; v.thr = 0; }
    P.spawnAt(jx - 6, jz - 8, Math.atan2(6, 8));
    G.cutscene.play('eqxend', function* () {
      const limo = this.spawnCar('limo', jx + 6, jz + 2, -Math.PI / 2, GOLD);
      const j = this.spawnChar(JEFF_LOOK.model, jx, jz, Math.atan2(pc.x - jx, pc.z - jz), JEFF_LOOK);
      const g1 = this.spawnChar('cit04', jx + 2.5, jz + 1.5, j.yaw, SUIT), g2 = this.spawnChar('cit04', jx - 2.5, jz + 1.5, j.yaw, SUIT);
      void limo; void g1; void g2;
      this.cut(jx - 18, 3.5, jz - 6, jx - 8, 2, jz - 10);
      this.glide(jx - 12, 2.2, jz - 2, jx - 4, 1.4, jz - 5, 0.4);
      yield this.walkTo(pc, jx - 1.6, jz - 1.8, 1.6);
      pc.yaw = Math.atan2(jx - pc.x, jz - pc.z); j.yaw = Math.atan2(pc.x - jx, pc.z - jz);
      const mx = (pc.x + jx) / 2, mz = (pc.z + jz) / 2, nx = -(jz - pc.z), nz = jx - pc.x, nl = Math.hypot(nx, nz) || 1;
      this.cut(mx + nx / nl * 3.3, 1.6, mz + nz / nl * 3.3, mx, 1.4, mz);
      this.glide(mx + nx / nl * 2.6, 1.6, mz + nz / nl * 2.6, mx, 1.45, mz, 0.3);
      const lines = [
        "You brought me Whilliam Whright's jet. Without Whilliam Whright in it. I could kiss you. I won't.",
        "He landed in the Everglades, by the way. Alive. Very muddy. The police are picking him up as we speak. Forty thousand files will do that.",
        `Here. ${fmtMoney(def.pay)}. And the jet's paperwork has already been... misplaced.`,
      ];
      for (const l of lines) { this.say('Jeffery Equalix', l); j.pose.reach = 0.45; yield 1.4 + l.length * 0.045; }
      give(); G.weapons.cash(pc.x, pc.y + 1.3, pc.z);
      this.say('Jeffery Equalix', "This isn't over. Whright had friends, and friends have grudges. Keep your phone on. Look out for more calls.");
      yield 5.0;
      this.say(null);
      this.glide(mx + nx / nl * 9, 4, mz + nz / nl * 9, jx + 6, 1, jz + 2, 0.5);
      yield this.walkTo(j, jx + 5, jz + 0.5, 1.5);
      yield 0.6;
    }, () => {
      give();
      if (v && !v.destroyed) { v.mission = false; v.noEnter = false; }
      self.endRun(true);
      setTimeout(() => G.ui.bigText('EQUALIX', GOLDS, 'Part One complete · Jeffery will call you soon'), 1500);
    });
  }
  endRun(keepJet) {
    const r = this.run;
    if (!r) return;
    this.run = null;
    for (const c of r.chars) if (!c.removed) { if (c.dead) c.keep = false; else G.npc.remove(c); }
    for (const v of r.vehs) if (!v.removed && !(keepJet && v === r.jet2) && !(v === r.car && G.player.char.vehicle === v)) { if (v === r.car || v === r.jet2) { v.mission = false; v.keep = false; } else G.vehicles.remove(v); }
    if (this.cabin) { this.showCabin(false); if (G.player.interior === this.cabin) G.player.interior = null; }
    G.ui.black(false);
  }

  // ---------------------------------------------------------------- per frame
  update(dt) {
    this.updateSafe(dt);
    if (this.run) { this.boardUpdate(dt); this.jetUpdate(dt); }
    // street level: the lobby elevator of Equalix Tower
    const H = tower(), P = G.player, pc = P.char;
    if (!H || !H.lobby || P.state !== 'alive' || pc.vehicle || P.interior || (G.homes && G.homes.at) || G.cutscene.active) { if (this.jeff && !this.inPenthouse()) this.dropJeff(); return; }
    if (Math.abs(pc.x - H.cx) > H.W + 10 || Math.abs(pc.z - H.cz) > H.D + 10) return;
    const fr = frameOf(H), [ex, ez] = poiToWorld(fr, 0, H.lobby.elevZ), [dx, dz] = poiToWorld(fr, H.lobby.deskL, H.lobby.lz0 + 5.0);
    if (dist(ex, ez, pc.x, pc.z) < 3) G.places.setPrompt('Elevator', () => this.openElevator(H, 'lobby'));
    else if (dist(dx, dz, pc.x, pc.z) < 2.6) G.places.setPrompt('Equalix Capital: reception', () => G.ui.toast((G.save.data.eqxStory || 0) >= 11 ? '🏛️ "The FBI sealed the upper floors. Mr. Equalix is... not available. Please stop asking."' : (G.save.data.eqxStory || 0) >= 1 ? '🏛️ "Mr. Equalix is expecting you. Penthouse, take the elevator."' : '🏛️ "Mr. Equalix sees people by appointment only."', 3000));
  }
}
function pickLine(a) { return a[Math.floor(Math.random() * a.length)]; }
