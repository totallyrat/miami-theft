// Tony's story, reworked: five chapters and End of the Road. A gold flamingo nobody should have known about, a leak
// in Tony's house, Lenny running for his life, Captain Reyes calling every cruiser in Miami, and the grand opening of
// the Flamingo Casino: fireworks, searchlights, the pink limo, and Valentina. Plus Tony's backroom behind the casino
// floor (a door beside the stage): his desk, his screen, a couch to rest on. Story missions brief and pay out there.
import * as THREE from './three.js';
import { G, bus, dist, rand, pick, angDiff, clamp, fmtMoney } from './game.js';
import { GeoBuilder, F } from './models.js';
import { MAT } from './render.js';
import { Character } from './characters.js';
import { poiToWorld } from './map.js';
import { box, wall, solid, sign } from './casinobh.js';
import { wbox } from './buildings.js';
import { tween } from './moray.js';
import { eotrSave } from './tonytower.js';
import { CONTACTS } from './missions.js';
import * as FN from './furniture.js';
import * as K from './inkit.js';

const BR = { id: 'BACKROOM', label: "Tony's backroom", ox: 31000, oz: 30000, W: 12, D: 9, H: 3.4, floor: 0x6a3a2c, wall: 0x7a3550, wf: F.STUCCO, camMax: 2.6, mood: { sky: 0xffd2dc, amb: 1.2, lamp: 0xffcf9a, pow: 1.4, tint: [1.05, 0.95, 0.96] } };
const br = (x, z) => [BR.ox + x, BR.oz + z];
const SW = 768, SH = 432, SCR = { x: -5.86, y: 1.75, z: -0.5, w: 3.2, h: 1.8 };
const CHAIR = [0, -3.25], DOOR_IN = [-4, 3.5], COUCH = [5.3, 0.2];
const PINK = 0xff5fa2, GOLD = 0xc9a75a;
const VAL = { paint: [0.72, 0.04, 0.14], paint2: [0.72, 0.04, 0.14], skin: [0.86, 0.66, 0.5] };
const CUDA = { paint: [0.1, 0.23, 0.36], paint2: [0.08, 0.08, 0.1] };
const SUIT = { paint: [0.07, 0.07, 0.08], paint2: [0.07, 0.07, 0.08], skin: [0.55, 0.37, 0.25] };
const ease = (k) => k * k * (3 - 2 * k);
const you = () => G.save.data.name || 'You';

// ---------------------------------------------------------------- places
const casinoP = () => G.map.poi('casino');
const cfr = () => { const p = casinoP(); return { cx: p.cx, cz: p.cz, yaw: p.yaw }; };
const cw = (lx, lz) => poiToWorld(cfr(), lx, lz);
const doorAt = () => { const p = casinoP(); return cw(13, -p.D / 2 + 1.6); };
const brDoor = (label) => () => { const [x, z] = doorAt(); return { x, z, label: label || "Tony's backroom (Flamingo Casino, beside the stage)" }; };
const poi = (id, label) => () => { const p = G.map.poi(id); return { x: p.doorX, z: p.doorZ, label: label || p.name }; };
const road = (x, z, label) => () => { const r = G.map.nearestRoad(x, z); return { x: r.x, z: r.z, label }; };
const home = (id, label) => () => { const H = G.map.homes.find((h) => h.id === id); const [x, z] = poiToWorld(H, 0, H.D / 2 + 3); return { x, z, label: label || H.name }; };
const carpet = () => () => { const p = casinoP(); const [x, z] = cw(0, p.D / 2 + 5); return { x, z, label: 'The red carpet, Flamingo Casino' }; };
const towahDoor = () => () => { const H = G.map.homes.find((h) => h.towah); const [x, z] = poiToWorld(H, 0, H.D / 2 + 3); return { x, z, label: "Tony Towah, top floor" }; };
const at = (k, label) => () => { const p = run[k] || [G.player.char.x, G.player.char.z]; return { x: p[0], z: p[1], label }; };

// state shared by the chapters' scripted steps (one story mission runs at a time)
const run = { ambush: null, port: null, star: null };

// a road route from A to B (the path finder, a lane to the right, corner speeds), like End of the Road's chase
function roadPath(x0, z0, x1, z1) {
  const ids = G.map.findPath(G.map.nearestNode(x0, z0), G.map.nearestNode(x1, z1)) || [];
  const raw = [[x0, z0]];
  for (const id of ids) { const n = G.map.nodes[id]; raw.push([n.x, n.z]); }
  raw.push([x1, z1]);
  if (raw.length > 3) { const [a, b2, c] = raw; if ((b2[0] - a[0]) * (c[0] - b2[0]) + (b2[1] - a[1]) * (c[1] - b2[1]) < 0 && Math.hypot(b2[0] - a[0], b2[1] - a[1]) < 40) raw.splice(1, 1); }
  const pts = raw.map((q, i) => {
    if (i === 0 || i === raw.length - 1) return q.slice();
    const a = raw[i - 1], c = raw[i + 1], l1 = Math.hypot(q[0] - a[0], q[1] - a[1]) || 1, l2 = Math.hypot(c[0] - q[0], c[1] - q[1]) || 1;
    const fx = (q[0] - a[0]) / l1 + (c[0] - q[0]) / l2, fz = (q[1] - a[1]) / l1 + (c[1] - q[1]) / l2, fl = Math.hypot(fx, fz) || 1;
    return [q[0] - fz / fl * 2.8, q[1] + fx / fl * 2.8];
  });
  const L = [0], vmax = [];
  for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  for (let i = 0; i < pts.length; i++) {
    if (i === 0 || i === pts.length - 1) { vmax.push(i ? 4 : 30); continue; }
    const a = pts[i - 1], q = pts[i], c = pts[i + 1], ang = Math.abs(angDiff(Math.atan2(c[0] - q[0], c[1] - q[1]), Math.atan2(q[0] - a[0], q[1] - a[1])));
    vmax.push(ang > 1.0 ? 11 : ang > 0.5 ? 17 : 30);
  }
  return { pts, L, vmax, total: L[L.length - 1] };
}
function onPath(P, s) {
  let i = 1; while (i < P.L.length - 1 && P.L[i] < s) i++;
  const a = P.pts[i - 1], b = P.pts[i], k = clamp((s - P.L[i - 1]) / Math.max(1e-3, P.L[i] - P.L[i - 1]), 0, 1);
  return { x: a[0] + (b[0] - a[0]) * k, z: a[1] + (b[1] - a[1]) * k, yaw: Math.atan2(b[0] - a[0], b[1] - a[1]), i };
}
// a step that waits for a cutscene: plays it on start, done when it ends
const cine = (text, fn, extra) => Object.assign({ type: 'custom', text, noMarker: true,
  onStart: (a) => { a.stepData.done = false; if (!fn(a, () => { a.stepData.done = true; })) a.stepData.done = true; },
  update: (a) => a.stepData.done }, extra || {});

// ---------------------------------------------------------------- the chapters
export const TONY_STORY = [
  { id: 'story1', title: 'Welcome to the Family', meet: 'cutscene', where: poi('cafe', 'Café Habana'), pay: 25000,
    intro: [
      "So you're the new face everybody's talking about. Sit. Have a cafecito.",
      'YOU: People say you run Miami.',
      'People exaggerate. I run Star Island, the port, and half the cops. The other half are on vacation.',
      'A man called Salazar thinks Miami should belong to his Barracudas. I disagree. Politely. So far.',
      "There's a package for me at the docks. Bring it to my casino, the back door beside the stage. Don't open it, don't drop it, don't ask.",
    ],
    desc: "Pick up Tony's package at the docks and bring it to his backroom at the Flamingo Casino.",
    steps: [
      { type: 'pickup', loc: road(420, 405, 'Port of Miami docks'), text: "Pick up Tony's package at the docks" },
      cine('Ambush!', (a, done) => G.tonyStory.ambushScene(done)),
      { type: 'kill', loc: at('ambush', 'Barracuda ambush'), count: 6, text: 'Barracudas! Keep the package', msg: "That van wasn't there by accident. Deal with them." },
      { type: 'goto', loc: brDoor(), text: "Bring the package to Tony's backroom: Flamingo Casino, the door beside the stage", msg: 'Bring it in through the casino. Back door, beside the stage.' },
    ],
    payout() { G.tonyStory.payScene('br1', this); } },

  { id: 'story2', title: 'Sky High', meet: 'custom', where: brDoor(), pay: 60000,
    meetFn: (ch, go) => G.tonyStory.brief('br2', go),
    desc: "Drive Tony's investor from Hotel Flamingo to Palmera Tower.",
    steps: [
      { type: 'passenger', loc: poi('hotel'), text: 'Pick up the investor at Hotel Flamingo (you need a car)' },
      { type: 'goto', loc: home('palmera', 'Palmera Tower'), text: 'Drive her to Palmera Tower', time: 170, vehicle: true, msg: "She's in. Palmera Tower, downtown. Don't scratch her pearls." },
      { type: 'kill', loc: home('palmera', 'Palmera Tower'), count: 5, boss: { name: 'Chico', hp: 130, model: 'cit06', weapon: 'pistol' }, text: "Chico's Barracudas were waiting at the tower. Take them out", msg: 'They KNEW you were coming! Chico is at the tower. Get her inside and deal with him!' },
      { type: 'goto', loc: brDoor(), text: "Back to Tony's backroom", msg: 'Come back to the casino. We need to talk.' },
    ],
    payout() { G.tonyStory.payScene('br2', this); } },

  { id: 'story3', title: 'The Ledger', meet: 'call', where: road(380, 330, 'Port of Miami'), pay: 90000,
    intro: [
      "Lenny ran. My accountant. Twenty years, and he takes my ledger and runs to Salazar's boys at the port.",
      'Every name, every payment, every cop is in that book.',
      'Take out his Barracuda babysitters. Then bring me Lenny. ALIVE. I want to hear it from him.',
    ],
    desc: 'Clear the Barracudas at the port, run Lenny down and find out who sold Tony out.',
    steps: [
      { type: 'kill', loc: road(470, 410, 'Port of Miami'), count: 6, text: "Take out Lenny's Barracuda babysitters" },
      { type: 'custom', text: 'Lenny is running! Catch him (on foot)', noMarker: true, onStart: (a) => G.tonyStory.lennyStart(a), update: (a, dt) => G.tonyStory.lennyUpdate(a, dt), onEnd: () => G.tonyStory.lennyEnd() },
      { type: 'goto', loc: brDoor(), text: "Bring the ledger to Tony's backroom", msg: 'Lenny sang? Bring me the book. Page forty.' },
    ],
    payout() { G.tonyStory.payScene('br3', this); } },

  { id: 'story4', title: 'Blue Betrayal', meet: 'call', where: road(400, 90, 'Star Island'), pay: 150000,
    intro: [
      "I invited Pedro to dinner. Star Island, neutral ground. He thinks it's about the opening.",
      "You watch from the road. If he reaches for anything but a menu, you're there.",
    ],
    desc: "Watch Tony's back while he confronts Captain Reyes on Star Island.",
    steps: [
      cine('Star Island', (a, done) => G.tonyStory.reyesScene(done)),
      { type: 'survive', stars: 4, seconds: 45, text: 'Every cruiser in Miami is coming. Survive' },
      { type: 'kill', loc: at('star', 'Captain Reyes'), count: 5, model: 'cop', boss: { name: 'Captain Reyes', hp: 220, model: 'cop', weapon: 'shotgun' }, text: 'Take down Captain Reyes', msg: "Reyes is still out there. Finish it, kid.",
        onEnd: () => setTimeout(() => G.scenes.chatter('reyes', "You think I was the only one? Salazar's family... is closer than you think..."), 600) },
      { type: 'lose', text: 'Lose the cops', msg: 'Now get out of there.' },
      { type: 'goto', loc: brDoor(), text: "Back to Tony's backroom", msg: "I'm at the casino. Come in the back." },
    ],
    payout() { G.tonyStory.payScene('br4', this); } },

  { id: 'story5', title: 'Flamingo Down', meet: 'custom', where: brDoor(), pay: 700000,
    meetFn: (ch, go) => G.tonyStory.brief('br5', go),
    desc: 'The grand opening of the Flamingo Casino. Be on the red carpet with Tony.',
    steps: [
      { type: 'goto', loc: carpet(), text: 'Grand opening: meet Tony on the red carpet out front', msg: 'Nine o\'clock. Red carpet. Wear something nice.' },
      cine('The grand opening', (a, done) => G.tonyStory.openingScene(a, done)),
      { type: 'custom', text: 'Chase Valentina', noMarker: true, onStart: (a) => G.tonyStory.chaseStart(a), update: (a, dt) => G.tonyStory.chaseUpdate(a, dt) },
      { type: 'kill', loc: at('port', 'Valentina'), count: 8, adopt: 'valentina', boss: { name: 'Valentina Salazar', hp: 260 }, text: "Valentina and her brother's Barracudas. Take her down", msg: 'She stopped at the port. She is not alone.' },
      { type: 'steal', vtype: 'secvan', loc: at('port', 'The payroll truck'), text: "Take the casino's payroll truck ($12M)", msg: "The truck with the opening night takings is right there. Twelve million. Take it." },
      { type: 'lose', text: 'Lose the cops', onStart: () => { if (G.police.stars < 3) G.police.set(3); }, msg: 'Lose the cops. Do NOT lose that truck.' },
      { type: 'bring', loc: () => { const g = casinoP().garageGate.out; return { x: g[0], z: g[1], label: 'Flamingo Casino garage' }; }, text: 'Bring the truck to the Flamingo Casino garage', msg: 'Bring it home. The casino garage.' },
      { type: 'goto', loc: brDoor(), text: 'Someone left the backroom light on...', msg: 'Backroom. Now. Come alone.' },
    ],
    payout() { G.tonyStory.payScene('br5', this); },
    reward() { const s = eotrSave(); s.called = true; G.save.dirty(); } },

  // the finale is End of the Road (endroad.js): it starts in the Tony Towah elevator, the pin just shows the way
  { id: 'eotr', title: 'End of the Road', meet: 'eotr', where: towahDoor(), pay: 0, desc: 'Tony Towah, top floor. End it.', steps: [] },
];

// ---------------------------------------------------------------- the backroom
function buildRoom(lv) {
  const L = lv.L, hw = L.W / 2, hd = L.D / 2, H = L.H, PI = Math.PI, col = (x0, z0, x1, z1, h) => G.city.collider(L.ox + x0, L.oz + z0, L.ox + x1, L.oz + z1, h, 'wall', -1);
  box(lv, -hw, -hd, hw, hd, -0.1, 0.01, L.floor, F.WOOD); box(lv, -hw, -hd, hw, hd, H, H + 0.2, 0x4a2434, 255, { top: false, bottom: true });
  wall(lv, -hw - 0.4, -hd - 0.4, hw + 0.4, -hd); wall(lv, -hw - 0.4, hd, hw + 0.4, hd + 0.4); wall(lv, -hw - 0.4, -hd, -hw, hd); wall(lv, hw, -hd, hw + 0.4, hd);
  for (const c of [[-1.4, -2.7, 1.4, -1.7, 0.78], [-3.6, -4.5, -1.9, -4.15, 2.2], [4.6, -4.45, 5.75, -3.5, 1.15], [5.0, -1.4, 5.95, 1.8, 0.45], [3.5, -0.5, 4.3, 0.9, 0.42]]) col(...c);
  K.inLevel(lv, (b) => {
    const WAL = 0x5a2f22, HOT = 0xff5fa8, OX = 0x8a2a4a;
    // herringbone under a round rug, burgundy damask over dark wainscot, a gold rail, a coffered pink ceiling
    FN.rug(b, 0.4, 0.016, 0.6, 0, 5.4, 5.4, OX, 0xd99aa8, true); for (const [x, z, a, w] of [[0, -hd, 0, L.W], [0, hd, PI, L.W], [-hw, 0, PI / 2, L.D], [hw, 0, -PI / 2, L.D]]) K.onWall(b, x, z, a, () => { K.wainscot(b, w, 1.1, WAL, GOLD); for (let k = 0; k < w / 0.5 - 1; k++) for (let r = 0; r < 4; r++) { const x = -w / 2 + 0.5 + k * 0.5 + (r % 2) * 0.25, y = 1.4 + r * 0.45; if (x > w / 2 - 0.2) continue; b.quad([x, y - 0.13, 0.012], [x + 0.08, y, 0.012], [x, y + 0.13, 0.012], [x - 0.08, y, 0.012], 0x9a4a66); } b.boxMM(-w / 2, H - 0.3, 0, w / 2, H - 0.12, 0.18, WAL, F.WOOD, { bottom: true }); b.boxMM(-w / 2, H - 0.12, 0.05, w / 2, H - 0.08, 0.15, 0xffb48a, F.EMIT); });
    K.coffers(b, -hw + 0.2, -hd + 0.2, hw - 0.2, hd - 0.2, H + 0.1, 4, 3, 0x5a2c40, 0xff9ac4);
    // the door back to the casino floor
    K.onWall(b, DOOR_IN[0], hd, PI, () => { K.doorSet(b, { w: 1.3, h: 2.2, n: 1, col: 0x8a2a4a, frame: 0xc9a75a, panels: true }); K.exitSign(b, 2.42, 'CASINO', 1.1); });
    // the desk: walnut and gold with an oxblood top, a banker's lamp, a phone, cigars, stacks he hasn't counted yet
    FN.rbox(b, -1.42, 0.7, -2.72, 1.42, 0.78, -1.68, 0.03, WAL, F.WOOD); FN.rbox(b, -1.44, 0.72, -2.74, 1.44, 0.75, -1.66, 0.01, GOLD, F.METAL); K.floor(b, -1.2, -2.6, 1.2, -1.8, 0.784, 0x7a2438, F.CLOTH); for (const s of [-1, 1]) { FN.rbox(b, s * 1.0 - 0.34, 0.06, -2.64, s * 1.0 + 0.34, 0.7, -1.76, 0.03, WAL, F.WOOD); for (let k = 0; k < 3; k++) { b.boxMM(s * 1.0 - 0.28, 0.12 + k * 0.19, -1.755, s * 1.0 + 0.28, 0.28 + k * 0.19, -1.74, K.shade(WAL, 1.2), F.WOOD); b.cyl(s * 1.0, 0.2 + k * 0.19, -1.74, 0.02, 0.03, 10, GOLD, F.METAL, 'z'); } } b.boxMM(-0.7, 0.14, -1.82, 0.7, 0.7, -1.78, K.shade(WAL, 1.1), F.WOOD); K.word(b, 'T', 0, 0.3, -1.77, 0.3, 0.26, GOLD, false, 2);
    b.cyl(-1.1, 0.78, -2.5, 0.09, 0.02, 20, GOLD, F.METAL); b.cyl(-1.1, 0.8, -2.5, 0.014, 0.28, 8, GOLD, F.METAL); FN.rbox(b, -1.3, 1.06, -2.6, -0.9, 1.14, -2.4, 0.04, 0x1f8a5a, F.EMIT); FN.rbox(b, -0.62, 0.78, -2.5, -0.34, 0.84, -2.24, 0.02, 0x17151c); FN.rbox(b, -0.66, 0.85, -2.42, -0.3, 0.9, -2.34, 0.02, 0x17151c); b.cyl(0.6, 0.78, -2.35, 0.09, 0.03, 20, 0xc3c8ce, F.GLASS); b.cyl(0.54, 0.82, -2.35, 0.012, 0.13, 8, 0x6a4028, 255, 'x'); for (let k = 0; k < 5; k++) b.boxMM(0.82 + (k % 2) * 0.22, 0.78 + ((k / 2) | 0) * 0.05, -2.6, 1.0 + (k % 2) * 0.22, 0.825 + ((k / 2) | 0) * 0.05, -2.2, 0x7ab07a);
    for (const x of [-0.7, 0.7]) FN.armchair(b, x, 0, -0.75, PI, { col: 0xb8486e });
    // the lit bottle wall, the safe, the velvet couch
    FN.rbox(b, -3.6, 0, -4.5, -1.9, 0.9, -4.12, 0.03, WAL, F.WOOD); K.onWall(b, -2.75, -hd, 0, () => { b.boxMM(-0.85, 0.9, 0, 0.85, 2.3, 0.04, 0x3a1a26); for (let r = 0; r < 3; r++) { b.boxMM(-0.84, 1.02 + r * 0.44, 0.02, 0.84, 1.05 + r * 0.44, 0.24, GOLD, F.METAL); b.boxMM(-0.82, 0.99 + r * 0.44, 0.03, 0.82, 1.02 + r * 0.44, 0.06, HOT, F.EMIT); for (let k = 0; k < 7; k++) { const h = 0.2 + ((k + r) % 3) * 0.04, x = -0.7 + k * 0.23; b.cyl(x, 1.05 + r * 0.44, 0.14, 0.045, h, 12, [0xb8621e, 0x3a7a5a, 0xd9b45a, 0x8a3a14][(k * 3 + r) % 4], F.GLASS); b.cyl(x, 1.05 + r * 0.44 + h, 0.14, 0.018, 0.06, 8, GOLD, F.METAL); } } });
    FN.rbox(b, 4.6, 0, -4.45, 5.75, 1.15, -3.5, 0.05, 0x3a4552, F.METAL); K.onWall(b, 5.18, -3.5, 0, () => { b.boxMM(-0.48, 0.1, 0, 0.48, 1.05, 0.03, 0x5a6876, F.METAL); K.vaultWheel(b, 0.05, 0.62, 0.02, 0.17, 5); b.boxMM(-0.36, 0.5, 0.03, -0.2, 0.74, 0.05, 0x17151c); b.boxMM(-0.34, 0.64, 0.05, -0.22, 0.71, 0.054, 0x3dff8b, F.EMIT); }); FN.at(b, 5.18, 1.15, -4, 0, () => K.flamingo(b, 0, 0, 0, 0.42));
    FN.sofa(b, 5.45, 0, 0.2, -PI / 2, { w: 3.2, d: 0.95, col: OX, pillow: 0xe0b45e }); FN.table(b, 3.9, 0, 0.2, 0, { w: 0.8, d: 1.4, h: 0.42, col: WAL }); b.cyl(3.8, 0.42, 0.0, 0.05, 0.22, 12, 0xb8621e, F.GLASS); for (const z of [0.3, 0.5]) b.cyl(4.0, 0.42, z, 0.035, 0.08, 12, 0xe9dcd0, F.GLASS); K.onWall(b, hw, 0.2, -PI / 2, () => { FN.art(b, 0, 1.35, 0.04, 0, 2.0, 1.2, 6); b.boxMM(-0.6, 2.66, 0.05, 0.6, 2.7, 0.18, 0xffe2b0, F.EMIT, { bottom: true }); });
    // the screen's frame (west wall), TONY in neon between two palms, plants, a chandelier
    FN.rbox(b, -6, SCR.y - SCR.h / 2 - 0.12, SCR.z - SCR.w / 2 - 0.12, -5.89, SCR.y + SCR.h / 2 + 0.12, SCR.z + SCR.w / 2 + 0.12, 0.03, 0x17101a, F.METAL); b.boxMM(-5.93, SCR.y - SCR.h / 2 - 0.17, SCR.z - SCR.w / 2 - 0.12, -5.88, SCR.y - SCR.h / 2 - 0.14, SCR.z + SCR.w / 2 + 0.12, HOT, F.EMIT); K.onWall(b, 0, -hd, 0, () => { FN.rbox(b, -1.25, 2.05, 0, 1.25, 2.95, 0.08, 0.05, 0x24121c, F.METAL); K.word(b, 'TONY', 0, 2.25, 0.1, 2.1, 0.5, HOT, true, 2); for (const s of [-1, 1]) { b.cyl(s * 1.62, 1.75, 0.08, 0.02, 0.9, 10, HOT, F.EMIT); for (let k = 0; k < 5; k++) { const a = PI * (0.08 + k * 0.21); b.push(new THREE.Matrix4().makeTranslation(s * 1.62, 2.65, 0.08).multiply(new THREE.Matrix4().makeRotationZ(a - PI / 2))); b.cyl(0, 0, 0, 0.014, 0.34, 8, 0x3dffb0, F.EMIT); b.pop(); } } });
    for (const [x, z, k] of [[-5.4, -4.0, 2], [5.4, 3.9, 2], [-5.4, 3.9, 0]]) FN.plant(b, x, 0, z, { kind: k, h: k ? 1.8 : 1.1 }); FN.shelf(b, 0.6, 0, hd - 0.2, PI, { w: 2.2, h: 2.1, col: WAL }); FN.barCart(b, 3.4, 0, 3.9, PI);
    b.cyl(0.4, H - 0.55, 0.6, 0.02, 0.6, 8, GOLD, F.METAL); for (const [r, y, n] of [[0.62, H - 0.6, 12], [0.36, H - 0.78, 7]]) { b.cyl(0.4, y, 0.6, r, 0.03, 32, GOLD, F.METAL); for (let k = 0; k < n; k++) { const a = k / n * PI * 2; b.cyl(0.4 + Math.cos(a) * r, y - 0.12, 0.6 + Math.sin(a) * r, 0.028, 0.12, 10, 0xffe2b0, F.EMIT); } }
    for (const [x, z] of [[-3.4, 1.2], [0, -2.2], [3.2, 1.8]]) lv.lights.push(L.ox + x, H - 0.7, L.oz + z);
  });
}

// ---------------------------------------------------------------- the screen
function slide(c, kind, t) {
  const W = SW, H = SH;
  c.save();
  c.fillStyle = '#0b0710'; c.fillRect(0, 0, W, H);
  c.textAlign = 'center'; c.textBaseline = 'middle';
  const title = (s, y = 60, col = '#ff5fa2') => { c.fillStyle = col; c.font = '900 40px system-ui, sans-serif'; c.fillText(s, W / 2, y); };
  const small = (s, y, col = '#d8cfe0', sz = 22) => { c.fillStyle = col; c.font = `600 ${sz}px system-ui, sans-serif`; c.fillText(s, W / 2, y); };
  const person = (x, y, s, body, head = '#c68642') => { c.fillStyle = body; c.fillRect(x - 40 * s, y, 80 * s, 120 * s); c.fillStyle = head; c.beginPath(); c.arc(x, y - 30 * s, 30 * s, 0, Math.PI * 2); c.fill(); };
  switch (kind) {
    case 'idle': {
      c.fillStyle = '#ff5fa2'; c.font = '120px serif'; c.fillText('🦩', W / 2, 170 + Math.sin(t * 2) * 6);
      title('THE FLAMINGO CASINO', 300); small('GRAND OPENING SOON · PINK AS FAR AS THE EYE CAN SEE', 350, '#ffd27a');
      break;
    }
    case 'investor': title('MRS. VANDERBILT-RUIZ'); person(W / 2, 170, 1.3, '#e8e2f0', '#f0c8a8');
      for (let i = 0; i < 9; i++) { c.fillStyle = '#fff'; c.beginPath(); c.arc(W / 2 - 40 + i * 10, 200 + Math.sin(i / 8 * Math.PI) * 18, 5, 0, Math.PI * 2); c.fill(); }
      small('$2,000,000 · HOTEL FLAMINGO → PALMERA TOWER', 395, '#7cf2a0'); break;
    case 'leak': title('WHO KNEW ABOUT THE BOX?');
      ['TONY', 'YOU', 'LENNY', 'CAPT. REYES'].forEach((n, i) => { const x = 120 + i * 176; person(x, 190, 0.8, i === 0 ? '#ff5fa2' : '#3a3550'); c.fillStyle = '#fff'; c.font = '800 22px system-ui'; c.fillText(n, x, 320); if (i > 1) { c.fillStyle = '#ff3b3b'; c.font = '900 60px system-ui'; c.fillText('?', x + 50, 150 + Math.sin(t * 4 + i) * 5); } });
      small('ONE OF THEM IS TALKING TO SALAZAR', 390, '#ff6b6b'); break;
    case 'lenny': title('LENNY "THE CALCULATOR"'); person(W / 2, 150, 1.4, '#6a5a3a', '#e8b89a');
      c.fillStyle = '#ff3b3b'; c.font = '900 34px system-ui'; c.save(); c.translate(W / 2, 260); c.rotate(-0.2); c.fillText('LEDGER MISSING', 0, 0); c.restore();
      small('NEW BOAT · NEW WATCH · NEW FRIENDS?', 390); break;
    case 'reyes': {
      c.fillStyle = '#f2ead8'; c.fillRect(40, 40, 330, 350); c.fillStyle = '#222'; c.font = '700 20px Georgia, serif'; c.textAlign = 'left'; c.fillText('— 40 —', 170, 70);
      for (let i = 0; i < 9; i++) { c.fillStyle = '#888'; c.fillRect(64, 110 + i * 30, 160 + (i * 37) % 90, 4); c.fillRect(280, 110 + i * 30, 60, 4); }
      c.fillStyle = 'rgba(255,230,0,0.55)'; c.fillRect(56, 222, 300, 26); c.fillStyle = '#111'; c.font = '700 17px Georgia, serif'; c.fillText('Capt. P. Reyes ...... $40,000 / mo  (S.)', 62, 236);
      c.fillStyle = '#20232a'; c.fillRect(400, 60, 330, 300); person(500, 170, 1.0, '#2a4a8a'); person(630, 170, 1.0, '#f2f2ee', '#c68642');
      c.textAlign = 'center'; c.fillStyle = '#fff'; c.font = '600 16px system-ui'; c.fillText('LA BRISA, TUESDAY, 1:14 PM', 565, 340);
      title('PAGE FORTY', 410, '#ffd27a'); break;
    }
    case 'opening': title('GRAND OPENING · TONIGHT · 9 PM');
      c.fillStyle = '#ff8fb8'; c.fillRect(W / 2 - 180, 200, 360, 70); c.fillRect(W / 2 - 120, 170, 200, 40); c.fillStyle = '#111'; for (const x of [-120, 110]) { c.beginPath(); c.arc(W / 2 + x, 275, 26, 0, Math.PI * 2); c.fill(); }
      for (let i = 0; i < 6; i++) { const a = t * 1.5 + i; c.strokeStyle = `hsl(${(i * 60 + t * 80) % 360},90%,65%)`; c.lineWidth = 3; c.beginPath(); c.arc(130 + i * 100, 120, 18 + 10 * Math.abs(Math.sin(a)), 0, Math.PI * 2); c.stroke(); }
      small('FIREWORKS · SEARCHLIGHTS · HALF OF MIAMI', 380, '#ffd27a'); break;
    case 'truck': title('PAYROLL TRUCK · $12,000,000');
      c.fillStyle = '#8a8f96'; c.fillRect(W / 2 - 170, 170, 300, 110); c.fillRect(W / 2 + 130, 205, 70, 75); c.fillStyle = '#111'; for (const x of [-120, 60, 160]) { c.beginPath(); c.arc(W / 2 + x, 285, 24, 0, Math.PI * 2); c.fill(); }
      small('OPENING NIGHT TAKINGS · CASINO → BANK', 380, '#7cf2a0'); break;
    case 'valentina': {
      c.fillStyle = '#16131c'; c.fillRect(W / 2 - 150, 30, 300, 380); c.fillStyle = '#0b0a10'; c.fillRect(W / 2 - 135, 60, 270, 330);
      c.textAlign = 'left'; c.font = '600 18px system-ui';
      const msg = (s, y, mine) => { c.fillStyle = mine ? '#ff5fa2' : '#3a3550'; c.fillRect(mine ? W / 2 - 40 : W / 2 - 125, y - 18, 165, 36); c.fillStyle = '#fff'; c.fillText(s, (mine ? W / 2 - 32 : W / 2 - 117), y); };
      c.fillStyle = '#9aa7b8'; c.fillText('Hermano 🐟', W / 2 - 50, 80);
      msg('Is it done?', 130, false); msg('Tomorrow.', 185, true); msg('The limo.', 230, true); msg('Ciao, Tony 💋', 290, true);
      c.textAlign = 'center'; title('VALENTINA SALAZAR', 410, '#ff3b3b'); break;
    }
    case 'dark': for (let i = 0; i < 260; i++) { c.fillStyle = `rgba(255,255,255,${Math.random() * 0.12})`; c.fillRect(Math.random() * W, Math.random() * H, 3, 2); } break;
    case 'towah': title('TONY TOWAH · TOP FLOOR');
      c.fillStyle = '#ff8fb8'; c.fillRect(W / 2 - 50, 110, 100, 260); c.fillStyle = '#fff3e6'; c.fillRect(W / 2 - 30, 80, 60, 30); c.fillRect(W / 2 - 4, 40, 8, 40);
      for (let y = 130; y < 360; y += 22) { c.fillStyle = (Math.floor(y / 22 + t * 2) % 3) ? '#ffd27a' : '#3a1a2a'; c.fillRect(W / 2 - 40, y, 80, 10); }
      small('END OF THE ROAD', 400, '#ffd27a'); break;
  }
  c.restore();
}

// ---------------------------------------------------------------- the runtime: door, room, scenes, chases
export class TonyStory {
  constructor(scene) {
    this.scene = scene; this.lv = null; this.tony = null; this.slideKind = 'idle'; this.slideT = 0; this.wake = false; this.wreck = null; this.restCd = 0;
    CONTACTS.unknown = CONTACTS.unknown || { name: 'Unknown number', avatar: '❔', color: '#9aa7b8', bio: 'No caller ID.', story: true };
    this.migrate();
    this.buildDoor();
    bus.on('missionFailed', (def, reason) => {
      if (def && def.line === 'tony' && /wasted/i.test(reason || '')) this.wake = true;
      if (def && def.line === 'tony') this.cleanupRun();
    });
    bus.on('missionComplete', (def) => { if (def && def.line === 'tony') this.cleanupRun(); });
    bus.on('playerRespawn', (busted) => {
      if (this.wake && !busted && this.unlocked && G.player.state === 'alive') { this.enter(false); G.ui.toast("🦩 Tony's guys carried you to the backroom. Rest up.", 3500); }
      this.wake = false;
    });
  }
  get unlocked() { return (G.save.data.story || 0) >= 1; }

  // old saves: 8 chapters → 5 + End of the Road (old 8 = everything, the Neon Diablo already in the garage)
  migrate() {
    const d = G.save.data;
    if (d.storyV === 2) return;
    const old = clamp(d.story || 0, 0, 8);
    d.story = [0, 1, 1, 2, 2, 3, 3, 4, 5][old];
    if (old >= 8) { d.tonyCar = true; const s = eotrSave(); s.called = true; if ((s.runs || 0) > 0) d.story = 6; }
    d.storyV = 2;
    G.save.dirty();
  }

  // ---------------------------------------------------------------- the door on the casino floor
  buildDoor() {
    const p = casinoP();
    if (!p) return;
    const fr = cfr(), back = -p.D / 2, b = new GeoBuilder();
    wbox(b, fr, 12.2, back + 0.6, 13.8, back + 0.66, 0.15, 2.45, 0x3a1810);
    wbox(b, fr, 12.05, back + 0.6, 13.95, back + 0.7, 2.45, 2.55, GOLD, F.METAL);
    for (const x of [12.05, 13.85]) wbox(b, fr, x, back + 0.6, x + 0.1, back + 0.7, 0.15, 2.45, GOLD, F.METAL);
    wbox(b, fr, 13.45, back + 0.66, 13.6, back + 0.72, 1.2, 1.28, GOLD, F.METAL);
    wbox(b, fr, 12.3, back + 0.62, 13.7, back + 0.68, 2.7, 3.05, PINK, F.EMIT);
    const m = new THREE.Mesh(b.build(), MAT.city); m.matrixAutoUpdate = false; m.updateMatrix();
    this.scene.add(m);
  }
  pin() {
    const t = G.story && G.story.by.tony, cur = t && t.current;
    if (!this.unlocked || G.missions.active || (cur && cur.meet === 'custom')) return null;
    const [x, z] = doorAt();
    return { x, z, letter: '⌂', color: '#ff5fa2', name: "Tony's backroom", label: "Tony's backroom" };
  }

  // ---------------------------------------------------------------- the room (built the first time you go in)
  ensure() {
    if (this.lv) return;
    const lv = this.lv = { L: BR, id: BR.id, name: BR.label, b: K.begin(new GeoBuilder()), pts: {}, lights: [], camMax: BR.camMax, mood: BR.mood, anchor: null };
    buildRoom(lv);
    this.lights = lv.lights.slice();
    const g = this.group = new THREE.Group(); lv.mesh = K.finish(g, lv.b, { show: true }); lv.b = null;
    // the swivel chair (it turns), the money counter (bills flip)
    const cb = new GeoBuilder();
    cb.cyl(0, 0.03, 0, 0.3, 0.04, 24, GOLD, F.METAL); cb.cyl(0, 0.06, 0, 0.04, 0.3, 14, GOLD, F.METAL); FN.rbox(cb, -0.33, 0.34, -0.3, 0.33, 0.47, 0.3, 0.05, 0x8a2a4a, F.CLOTH); FN.rbox(cb, -0.35, 0.45, -0.4, 0.35, 1.5, -0.24, 0.08, 0x8a2a4a, F.CLOTH); for (let k = 0; k < 6; k++) cb.sphere(-0.15 + (k % 2) * 0.3, 0.75 + ((k / 2) | 0) * 0.24, -0.235, 0.02, 0.02, 0.012, 10, 6, GOLD, F.METAL); for (const s of [-1, 1]) FN.rbox(cb, s * 0.37 - 0.05, 0.62, -0.28, s * 0.37 + 0.05, 0.7, 0.24, 0.03, 0x5a2f22, F.WOOD);
    const [chx, chz] = br(...CHAIR);
    this.chair = new THREE.Mesh(cb.build(), MAT.city); this.chair.position.set(chx, 0, chz);
    g.add(this.chair);
    const mb = new GeoBuilder(); mb.box(0, 0, 0, 0.36, 0.2, 0.28, 0x1a1a1a); mb.box(0, 0.2, -0.08, 0.28, 0.07, 0.05, 0x3dff8b, F.EMIT);
    const counter = new THREE.Mesh(mb.build(), MAT.city); counter.position.set(BR.ox + 1.0, 0.8, BR.oz - 2.2); g.add(counter);
    this.bills = new THREE.Mesh((() => { const b = new GeoBuilder(); b.box(0, 0, 0, 0.26, 0.004, 0.13, 0x7ac27a); return b.build(); })(), MAT.city);
    this.bills.position.set(BR.ox + 1.0, 1.02, BR.oz - 2.2); g.add(this.bills);
    // the screen
    this.sc = document.createElement('canvas'); this.sc.width = SW; this.sc.height = SH; this.sctx = this.sc.getContext('2d');
    this.stex = new THREE.CanvasTexture(this.sc);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(SCR.w, SCR.h), new THREE.MeshBasicMaterial({ map: this.stex, toneMapped: false }));
    scr.position.set(BR.ox + SCR.x, SCR.y, BR.oz + SCR.z); scr.rotation.y = Math.PI / 2; g.add(scr);
    g.visible = false;
    this.scene.add(g);
    const [ax, az] = doorAt(); lv.anchor = [ax, az];
    this.show('idle');
  }
  show(kind) { this.ensure(); this.slideKind = kind; slide(this.sctx, kind, G.t || 0); this.stex.needsUpdate = true; }
  dark(on) { this.lv.lights.length = 0; if (!on) this.lv.lights.push(...this.lights); }

  enter(fade = true) {
    this.ensure();
    const P = G.player;
    if (P.char.vehicle) P.exitVehicle(false);
    if (G.homes && G.homes.at) G.homes.leaveAll();
    if (P.interior && P.interior !== this.lv) P.leaveInteriors();
    P.interior = this.lv;
    this.group.visible = true;
    P.spawnAt(...br(DOOR_IN[0], DOOR_IN[1] - 0.6), Math.PI);
    if (fade) G.ui.fade();
  }
  leave(fade = true) {
    const P = G.player;
    if (P.interior === this.lv) P.interior = null;
    if (this.group) this.group.visible = false;
    this.dropTony();
    const p = casinoP(), [x, z] = cw(13, -p.D / 2 + 1.9);
    P.spawnAt(x, z, p.yaw);
    if (fade) G.ui.fade();
  }
  get inside() { return this.lv && G.player.interior === this.lv; }

  // Tony at his desk between chapters
  sitTony() {
    if (this.tony) return;
    const [x, z] = br(CHAIR[0], CHAIR[1] + 0.06);
    const c = this.tony = new Character('tony', x, z, 0);
    Object.assign(c, { keep: true, noCash: true, invulnerable: true, mission: true, friendly: true });
    c.y = 0; c.pose.activity = 'sit'; c.brain = null;
    G.npc.add(c);
    this.chair.rotation.y = 0;
  }
  dropTony() { if (this.tony) { G.npc.remove(this.tony); this.tony = null; } }

  update(dt) {
    if ((G.save.data.storyV || 0) !== 2) this.migrate();
    const P = G.player, pc = P.char;
    // the burning limo outside the casino
    if (this.wreck) {
      const w = this.wreck; w.t += dt;
      if (w.t < 60 && Math.random() < dt * 10) { G.weapons.fireball(w.v.x + rand(-1.5, 1.5), w.v.y + 0.4, w.v.z + rand(-1.5, 1.5), 0.6); G.weapons.smoke(w.v.x, w.v.y + 1, w.v.z, 1.6, true); }
      if (w.t > 90 && dist(w.v.x, w.v.z, pc.x, pc.z) > 120) { G.vehicles.remove(w.v); this.wreck = null; }
    }
    if (P.state !== 'alive' || G.cutscene.active) return;
    // the door on the casino floor
    if (!P.interior && !pc.vehicle && casinoP()) {
      const [x, z] = doorAt();
      if (dist(x, z, pc.x, pc.z) < 1.8 && Math.abs(pc.y - 0.15) < 1.5) {
        if (G.heists && (G.heists.job || G.heists.lobby.open)) G.places.setPrompt('PRIVATE', null, [x, z]);
        else if (!this.unlocked) G.places.setPrompt("PRIVATE. Tony's people only.", null);
        else G.places.setPrompt("Tony's backroom", () => this.enter());
      }
    }
    if (!this.inside) { if (this.tony) this.dropTony(); return; }
    // inside
    this.slideT += dt;
    if (this.slideT > 0.5) { this.slideT = 0; slide(this.sctx, this.slideKind, G.t); this.stex.needsUpdate = true; }
    this.bills.rotation.y += dt * 9; this.bills.position.y = 1.02 + Math.abs(Math.sin(G.t * 14)) * 0.03;
    const ch = G.save.data.story || 0;
    if (ch >= 1 && ch <= 4 && !G.missions.active) {
      this.sitTony();
      const d = dist(this.tony.x, this.tony.z, pc.x, pc.z);
      this.tony.yaw += angDiff(d < 4 ? Math.atan2(pc.x - this.tony.x, pc.z - this.tony.z) * 0.25 : 0, this.tony.yaw) * Math.min(1, dt * 2);
      this.chair.rotation.y = this.tony.yaw;
      if (d < 3 && (this.tonyLineT = (this.tonyLineT || 0) - dt) <= 0) {
        this.tonyLineT = 18;
        G.ui.speech(this.tony, pick(["Sit, sit. The couch is good for the back.", "My casino. Can you smell the money? That's the carpet. Also the money.", "Valentina picked the carpet. Pink. Of course pink.", "Somebody in my house is talking, kid. Keep your ears open.", "You hungry? There's cafecito. There's always cafecito."]));
      }
    } else if (this.tony) this.dropTony();
    const [dx, dz] = br(DOOR_IN[0], DOOR_IN[1]);
    if (dist(dx, dz, pc.x, pc.z) < 1.4) G.places.setPrompt('Back to the casino floor', () => this.leave(), [dx, dz]);
    const [cx, cz] = br(COUCH[0] - 0.6, COUCH[1]);
    this.restCd -= dt;
    if (dist(cx, cz, pc.x, pc.z) < 1.5 && !P.activity) G.places.setPrompt('Rest on the couch', () => {
      const [lx, lz] = br(...COUCH);
      P.spawnAt(lx, lz, 0); pc.y += 0.45;
      P.activity = { type: 'sleep', t: 0, dur: 3, lift: 0.45, from: [cx, cz], onDone: () => { pc.health = P.maxHealth(); G.ui.toast('😴 Good as new. Tony put a blanket on you.', 2500); G.save.dirty(); } };
    }, [cx, cz]);
  }

  // ---------------------------------------------------------------- scenes in the backroom
  // put everyone in place: Tony in his chair, you in front of the desk, optionally Valentina by the screen
  stage(CS, opts = {}) {
    const P = G.player, pc = P.char;
    this.dropTony();
    if (P.interior !== this.lv) this.enter(false);
    this.group.visible = true;
    pc.x = BR.ox + 0.2; pc.z = BR.oz - 0.5; pc.y = 0; pc.yaw = Math.PI; pc.vx = pc.vz = 0; pc.weapon = null; P.aiming = false; pc.pose.aim = false;
    const cast = {};
    if (opts.tony !== false) {
      const [tx, tz] = br(CHAIR[0], CHAIR[1] + 0.06);
      cast.tony = CS.spawnChar('tony', tx, tz, opts.tonyYaw || 0); cast.tony.y = 0; cast.tony.pose.activity = 'sit'; cast.tony.sitting = true;
      this.chair.rotation.y = opts.tonyYaw || 0;
    }
    if (opts.val) { const [vx, vz] = br(-3.6, -0.2); cast.val = CS.spawnChar('cit13', vx, vz, Math.PI / 2, VAL); cast.val.y = 0; cast.val.pose.activity = 'listen'; cast.val.pose.style = 1; }
    return cast;
  }
  *talk(CS, c, name, text) {
    const pc = G.player.char;
    CS.say(name, text);
    const who = c || pc;
    who.pose.activity = who.sitting ? 'sittalk' : 'talk'; who.pose.style = ((who.pose.style || 0) + 1) % 4;
    yield 1.3 + text.length * 0.052;
    who.pose.activity = who.sitting ? 'sit' : who === pc ? null : 'listen';
  }
  // camera spots
  camWide(CS) { CS.cut(BR.ox - 4.4, 2.5, BR.oz + 3.6, BR.ox + 0.2, 1.0, BR.oz - 2.4); }
  camTony(CS) { CS.cut(BR.ox + 0.75, 1.5, BR.oz - 0.25, BR.ox, 1.15, BR.oz - 3.2); }
  camYou(CS) { const pc = G.player.char; CS.cut(BR.ox - 0.4, 1.35, BR.oz - 1.9, pc.x, 1.55, pc.z); }
  camVal(CS, c) { CS.cut(c.x + 1.6, 1.6, c.z + 0.9, c.x, 1.5, c.z); }
  camScreen(CS) { CS.cut(BR.ox - 3.0, 1.75, BR.oz + 1.5, BR.ox + SCR.x, SCR.y, BR.oz + SCR.z); }

  // chapter briefings that happen in the room (Sky High, Flamingo Down): the job starts at the door afterwards
  brief(which, go) {
    const self = this, CS = G.cutscene;
    this.enter(true);
    CS.play(which, function* () {
      if (which === 'br2') {
        const c = self.stage(CS);
        self.show('idle'); self.camWide(CS); CS.glide(BR.ox - 3.2, 2.1, BR.oz + 2.4, BR.ox + 0.2, 1.1, BR.oz - 2.4, 0.4);
        yield* self.talk(CS, c.tony, 'Tony', 'Kid! Come in, come in. Close the door, the flamingos get jealous.');
        const [vx, vz] = br(-3.6, -0.2), [sx, sz] = br(DOOR_IN[0], DOOR_IN[1] - 0.4);
        c.val = CS.spawnChar('cit13', sx, sz, Math.PI, VAL); c.val.y = 0;
        CS.cut(BR.ox - 1.2, 1.6, BR.oz + 1.6, sx, 1.45, sz);
        CS.tasks.push(() => { CS.cam.tLook.set(c.val.x, 1.5, c.val.z); CS.cam.lerp = 4; return !CS.active || Math.hypot(c.val.x - vx, c.val.z - vz) < 0.3; });
        yield CS.walkTo(c.val, vx, vz, 1.2);
        c.val.yaw = Math.PI / 2; c.val.pose.activity = 'listen';
        yield* self.talk(CS, c.tony, 'Tony', 'Valentina! My heart. Kid, my fiancée. Valentina is running the grand opening.');
        self.camVal(CS, c.val);
        yield* self.talk(CS, c.val, 'Valentina', "Charmed. Tony says you're the only one he trusts now. That's a very short list.");
        self.show('investor'); self.camScreen(CS);
        yield* self.talk(CS, c.tony, 'Tony', 'My investor. Mrs. Vanderbilt-Ruiz. Two million for the casino, if she likes what she sees.');
        self.camYou(CS);
        yield* self.talk(CS, null, you(), 'And Salazar?');
        self.camTony(CS);
        yield* self.talk(CS, c.tony, 'Tony', "Salazar's boys will try to scare her off. Pick her up at Hotel Flamingo, drive her to Palmera Tower. Fast. In one piece.");
        self.camVal(CS, c.val);
        yield* self.talk(CS, c.val, 'Valentina', "And don't scratch her pearls, darling.");
      } else {
        const c = self.stage(CS, { tony: false, val: true });
        self.show('truck'); self.camWide(CS);
        c.val.pose.activity = 'lean';
        yield 0.8;
        self.camVal(CS, c.val);
        yield* self.talk(CS, c.val, 'Valentina', "Tony's at the tailor. Something pink, he says. He wanted me to brief you.");
        self.camScreen(CS);
        yield* self.talk(CS, c.val, 'Valentina', 'Tonight the casino opens. The takings go to the bank by armored truck. Twelve million.');
        self.show('opening');
        yield* self.talk(CS, c.val, 'Valentina', "Fireworks, cameras, half of Miami. Tony wants you on the red carpet with him. Nine o'clock, out front.");
        self.camYou(CS);
        yield* self.talk(CS, null, you(), "Who's driving him?");
        CS.cut(c.val.x + 0.9, 1.62, c.val.z + 0.35, c.val.x, 1.58, c.val.z);
        yield* self.talk(CS, c.val, 'Valentina', 'The limo, of course. Pink. I picked it myself.');
        yield 0.8;
      }
      CS.say(null);
    }, () => { self.show('idle'); self.leave(true); go(); });
  }

  // payouts: Tony pays in the room, and the story moves a step
  payScene(which, def) {
    const self = this, CS = G.cutscene;
    let paid = false;
    const pay = () => { if (paid) return; paid = true; G.save.addMoney(def.pay); G.ui.moneyPop(def.pay); bus.emit('sound', 'cash'); if (G.qb) G.qb.log(def.pay, 'Tony "Flamingo" Moretti', def.title); };
    this.enter(true);
    CS.play(which, function* () { yield* self[which](CS, pay); CS.say(null); },
      () => { pay(); self.dark(false); self.show('idle'); if (self.box) { self.scene.remove(self.box); self.box = null; } if (which === 'br1') G.ui.toast("🦩 Tony's backroom unlocked: the door beside the stage, Flamingo Casino. Rest on the couch any time.", 6000); });
  }
  *br1(CS, pay) {
    const c = this.stage(CS), pc = G.player.char;
    this.camWide(CS); CS.glide(BR.ox - 3.0, 2.0, BR.oz + 2.2, BR.ox, 1.0, BR.oz - 2.2, 0.4);
    yield* this.talk(CS, c.tony, 'Tony', 'There he is. Put it on the desk. Gently.');
    // the box: on the desk, the lid comes up, a gold flamingo
    const g = this.box = new THREE.Group(); g.position.set(BR.ox + 0.1, 0.8, BR.oz - 2.1);
    const bb = new GeoBuilder(); bb.box(0, 0, 0, 0.5, 0.36, 0.5, 0xc49a6c); bb.box(0, 0, 0, 0.52, 0.2, 0.05, 0xff8a00);
    const lb = new GeoBuilder(); lb.box(0, 0, 0.25, 0.52, 0.04, 0.52, 0xc49a6c);
    const fb = new GeoBuilder(); fb.box(0, 0.18, 0, 0.1, 0.12, 0.2, 0xffd700, F.METAL); fb.cyl(0, 0.28, 0.06, 0.02, 0.2, 6, 0xffd700, F.METAL); fb.box(0, 0.46, 0.08, 0.05, 0.05, 0.08, 0xffd700, F.METAL); fb.cyl(0.02, 0, 0, 0.012, 0.18, 5, 0xffd700, F.METAL); fb.cyl(-0.02, 0, 0, 0.012, 0.18, 5, 0xffd700, F.METAL);
    const boxM = new THREE.Mesh(bb.build(), MAT.city), lid = new THREE.Mesh(lb.build(), MAT.city), fl = new THREE.Mesh(fb.build(), MAT.city);
    lid.position.set(0, 0.36, -0.25); fl.position.set(0, 0.05, 0); fl.scale.setScalar(0.01);
    g.add(boxM, lid, fl); this.scene.add(g);
    pc.pose.activity = 'grab'; yield 0.8; pc.pose.activity = null;
    CS.cut(BR.ox + 1.0, 1.35, BR.oz - 1.2, BR.ox + 0.1, 1.0, BR.oz - 2.1);
    c.tony.pose.activity = 'sittalk';
    yield tween(CS, 0, 1, 1.2, (k) => { lid.rotation.x = -k * 2.0; });
    bus.emit('sound', 'ping');
    yield tween(CS, 0.01, 1, 1.4, (k) => { fl.scale.setScalar(k); fl.position.y = 0.05 + k * 0.32; fl.rotation.y = k * 3; });
    for (let i = 0; i < 12; i++) G.weapons.emit(g.position.x, 1.35, g.position.z, rand(-0.6, 0.6), rand(0.2, 1.2), rand(-0.6, 0.6), 0.9, 0.05, 1, 0.85, 0.3, 1, 0);
    yield* this.talk(CS, c.tony, 'Tony', 'Solid gold. A gift from me to me, for the grand opening. Beautiful, no?');
    this.camYou(CS);
    yield* this.talk(CS, null, you(), 'The Barracudas were waiting for me at the docks.');
    this.show('leak'); this.camScreen(CS); yield 1.2;
    this.camTony(CS);
    yield* this.talk(CS, c.tony, 'Tony', 'Only four people knew about this box. Me. You. Lenny, my accountant. And Captain Reyes.');
    yield* this.talk(CS, c.tony, 'Tony', 'Somebody told Salazar. And I know it was not me.');
    this.camWide(CS);
    yield* this.talk(CS, c.tony, 'Tony', "Welcome to the family, kid. This is my backroom. Now it's yours too. The couch is good, the door is always open.");
    c.tony.pose.activity = 'count'; pay(); yield 1.8;
  }
  *br2(CS, pay) {
    const c = this.stage(CS, { val: true });
    this.camWide(CS);
    yield* this.talk(CS, c.tony, 'Tony', 'She signed! Two million. The casino opens, the flamingo flies.');
    this.show('leak'); this.camScreen(CS);
    yield* this.talk(CS, c.tony, 'Tony', 'But Chico was waiting at the tower. Which tower. Which minute. He KNEW.');
    this.camTony(CS);
    yield* this.talk(CS, c.tony, 'Tony', 'Somebody in my house is talking.');
    this.camVal(CS, c.val);
    yield* this.talk(CS, c.val, 'Valentina', "Lenny's been acting funny, my love. A new boat. A new watch. Who pays an accountant that much?");
    this.show('lenny'); this.camTony(CS);
    yield* this.talk(CS, c.tony, 'Tony', 'Lenny... Twenty years. Okay. Okay.');
    c.tony.pose.activity = 'count'; pay();
    yield* this.talk(CS, c.tony, 'Tony', "Get some rest, kid. I'll call when I know where he's hiding.");
  }
  *br3(CS, pay) {
    const c = this.stage(CS, { val: true }), pc = G.player.char;
    this.camWide(CS);
    pc.pose.activity = 'grab'; yield 0.7; pc.pose.activity = null;
    this.show('reyes'); this.camScreen(CS); yield 1.4;
    this.camTony(CS);
    yield* this.talk(CS, c.tony, 'Tony', 'Page forty. Captain Pedro Reyes. Forty grand a month. From Salazar.');
    yield* this.talk(CS, c.tony, 'Tony', 'Twenty years he eats at my table. He kissed my mother at her birthday. TWICE.');
    this.camVal(CS, c.val);
    yield* this.talk(CS, c.val, 'Valentina', 'What will you do, Tony?');
    this.camTony(CS);
    yield* this.talk(CS, c.tony, 'Tony', 'What I always do. Invite him to dinner. Star Island.');
    // she's on her phone
    c.val.pose.activity = 'type';
    CS.cut(c.val.x + 0.7, 1.5, c.val.z - 0.5, c.val.x + 0.1, 1.25, c.val.z);
    yield 2.0;
    this.camTony(CS);
    yield* this.talk(CS, c.tony, 'Tony', 'Valentina, darling. Who are you texting?');
    this.camVal(CS, c.val); c.val.pose.activity = 'listen';
    yield* this.talk(CS, c.val, 'Valentina', 'The florist, my love. Pink roses. For the opening.');
    this.camWide(CS); c.tony.pose.activity = 'count'; pay(); yield 1.8;
  }
  *br4(CS, pay) {
    const c = this.stage(CS, { val: true });
    this.camWide(CS);
    yield* this.talk(CS, c.tony, 'Tony', "You're alive. I'm alive. Pedro is... not. To us.");
    this.camYou(CS);
    yield* this.talk(CS, null, you(), "Before they took him away, Reyes said Salazar's family is closer than you think.");
    this.camTony(CS); c.tony.pose.activity = 'sittalk';
    yield* this.talk(CS, c.tony, 'Tony', "Ha! Salazar's family is in Havana. A mother and a sister who hate him. Who cares.");
    // Valentina looks away
    CS.cut(c.val.x + 1.1, 1.6, c.val.z + 0.6, c.val.x, 1.55, c.val.z);
    c.val.yaw = Math.PI; c.val.pose.activity = 'smoke'; yield 1.8;
    this.show('opening'); this.camScreen(CS);
    yield* this.talk(CS, c.tony, 'Tony', 'Tomorrow night: the grand opening. Cameras. Fireworks. Half of Miami. And you on the red carpet with me.');
    this.camVal(CS, c.val); c.val.yaw = Math.PI / 2;
    yield* this.talk(CS, c.val, 'Valentina', "I'll have the limo ready, my love. Pink, of course.");
    this.camTony(CS);
    yield* this.talk(CS, c.tony, 'Tony', 'OF COURSE PINK!');
    c.tony.pose.activity = 'count'; pay(); yield 1.6;
  }
  *br5(CS, pay) {
    const pc = G.player.char;
    // dark. The chair faces the wall.
    this.dark(true); this.show('dark');
    const c = this.stage(CS, { tonyYaw: Math.PI });
    c.tony.pose.activity = 'smoke';
    CS.cut(BR.ox - 3.6, 1.8, BR.oz + 2.6, BR.ox, 1.1, BR.oz - 3.0); CS.glide(BR.ox - 2.4, 1.6, BR.oz + 1.4, BR.ox, 1.1, BR.oz - 3.0, 0.25);
    yield 2.2;
    { const ln = 'You drive a truck like my mother.'; CS.sub.style.display = 'block'; CS.sub.innerHTML = `<b>???:</b> ${ln}`; if (G.voice) G.voice.say('tony', ln); } // (his voice, nobody on screen)
    yield 3.0;
    this.camYou(CS);
    yield* this.talk(CS, null, you(), '...Tony?');
    // the chair turns
    CS.cut(BR.ox + 0.5, 1.35, BR.oz - 0.6, BR.ox, 1.2, BR.oz - 3.2);
    bus.emit('sound', 'door');
    yield tween(CS, Math.PI, 0, 2.2, (y) => { this.chair.rotation.y = y; c.tony.yaw = y; const [tx, tz] = br(CHAIR[0] + Math.sin(y) * 0.06, CHAIR[1] + Math.cos(y) * 0.06); c.tony.x = tx; c.tony.z = tz; });
    this.dark(false);
    yield 0.6;
    yield* this.talk(CS, c.tony, 'Tony', 'Surprised? Me too. The first time I disappeared, I was surprised too.');
    this.camYou(CS);
    yield* this.talk(CS, null, you(), 'I SAW the limo blow up!');
    this.camTony(CS);
    yield* this.talk(CS, c.tony, 'Tony', 'You saw Paulie blow up. My cousin Paulie. My double. Armored limo, the bomb was under the trunk.');
    yield* this.talk(CS, c.tony, 'Tony', "He's fine. No eyebrows, but fine. He's in the Bahamas now. He says hi.");
    this.show('valentina'); this.camScreen(CS); yield 1.6;
    this.camTony(CS);
    yield* this.talk(CS, c.tony, 'Tony', 'Reyes said Salazar\'s family was closer than I think. So I read my fiancée\'s phone.');
    yield* this.talk(CS, c.tony, 'Tony', 'Valentina SALAZAR. Two years engaged to me. Two years! The florist. Ha.');
    this.camWide(CS); c.tony.pose.activity = 'count';
    yield* this.talk(CS, c.tony, 'Tony', 'Twelve million in that truck. Seven hundred grand of it is yours.');
    pay();
    this.show('towah'); this.camTony(CS);
    yield* this.talk(CS, c.tony, 'Tony', "A man who's gone can go anywhere, kid. Salazar thinks I'm gone. Let him think.");
    yield* this.talk(CS, c.tony, 'Tony', 'Tony Towah. Top floor. Come see me when you are ready. We end this.');
    pc.pose.activity = null;
  }

  // ---------------------------------------------------------------- ch1: the ambush at the docks
  ambushScene(done) {
    const CS = G.cutscene, P = G.player, pc = P.char, self = this;
    run.ambush = [pc.x, pc.z];
    const path = CS.approachPath(pc.x, pc.z, 60);
    const van = path ? G.vehicles.spawn('van', path.pts[0][0], path.pts[0][1], Math.atan2(path.dir[0], path.dir[1]), 0x1b3a5c) : null;
    if (van) Object.assign(van, { static: true, noEnter: true, keep: true });
    CS.play('ambush', function* () {
      if (pc.vehicle) P.exitVehicle(false);
      pc.vx = pc.vz = 0;
      if (van) {
        const st = path.stop;
        CS.cut(pc.x - path.dir[1] * 6 + path.dir[0] * 4, 1.0, pc.z + path.dir[0] * 6 + path.dir[1] * 4, van.x, 1.2, van.z);
        CS.tasks.push((dt) => { if (dt > 50 || !CS.active) return true; CS.cam.tLook.set(van.x, 1.2, van.z); CS.cam.lerp = 6; return van.speed === 0 && Math.hypot(van.x - st[0], van.z - st[1]) < 0.5; });
        yield CS.driveAlong(van, path.pts, 21);
        bus.emit('sound', 'skid', van.x, van.z); CS.shake(0.06, 0.4);
        const out = [];
        for (let i = 0; i < 3; i++) {
          const [dx, dz] = van.doorPos(i % 2 ? 1 : -1);
          const g = CS.spawnChar('gangster', dx, dz, Math.atan2(pc.x - dx, pc.z - dz), CUDA); g.weapon = 'pistol'; out.push(g);
          CS.walkTo(g, dx + (pc.x - dx) * 0.3 + (i - 1) * 1.4, dz + (pc.z - dz) * 0.3, 2.4);
        }
        yield 0.9;
        const g0 = out[0];
        CS.cut(g0.x + Math.sin(g0.yaw) * 2.2 + 0.6, 1.6, g0.z + Math.cos(g0.yaw) * 2.2, g0.x, 1.5, g0.z);
        g0.pose.aim = true; g0.pose.activity = 'point';
        CS.say('Barracuda', "That's Tony's box! Take it!"); yield 2.3;
        CS.cut(pc.x - Math.sin(pc.yaw) * 2.4 + 0.7, 1.7, pc.z - Math.cos(pc.yaw) * 2.4, g0.x, 1.3, g0.z);
        pc.weapon = G.save.data.inv.weapons.pistol ? 'pistol' : null; pc.pose.aim = !!pc.weapon;
        CS.say(you(), 'Come and get it.'); yield 1.6;
        for (const g of out) run.ambush = [g.x, g.z];
      } else { CS.say('Barracuda', "That's Tony's box! Take it!"); yield 2; }
      CS.say(null);
    }, () => { if (van) { van.static = false; van.noEnter = false; van.keep = false; } pc.pose.aim = false; done(); });
    return true;
  }

  // ---------------------------------------------------------------- ch3: Lenny runs
  lennyStart(a) {
    const pc = G.player.char;
    const ang = Math.atan2(pc.x - 250, pc.z - 150) + Math.PI, sx = pc.x + Math.sin(ang) * 14, sz = pc.z + Math.cos(ang) * 14;
    const c = new Character('cit08', sx, sz, ang);
    Object.assign(c, { keep: true, mission: true, noCash: true, invulnerable: true, name: 'Lenny' });
    c.paint = [0.42, 0.35, 0.22]; c.brain = null; c.y = Math.max(0, G.map.groundY(sx, sz));
    G.npc.add(c);
    a.stepData.lenny = c; a.stepData.path = roadPath(sx, sz, 250, 150); a.stepData.s = 0; a.stepData.far = 0; a.stepData.run = 0; a.stepData.routeT = 0; a.stepData.sayT = 1;
    G.scenes.chatter('Lenny', "I didn't do anything! Tell Tony it's not what he thinks!");
    a.spawned.push(c);
  }
  lennyUpdate(a, dt) {
    const S = a.stepData, c = S.lenny, pc = G.player.char;
    if (S.done) return true;
    if (S.caught) return false;
    const d = dist(c.x, c.z, pc.x, pc.z);
    S.run += dt;
    if (d < 2.2 && !pc.vehicle) {
      S.caught = true; c.vx = c.vz = 0;
      this.confession(c, () => { S.done = true; });
      return false;
    }
    if (pc.vehicle && d < 6) G.ui.objective('Get out and grab him!');
    else G.ui.objective(`Lenny is running! Catch him (on foot) · ${Math.round(d)} m${S.run > 22 ? ' · he\'s out of breath!' : ''}`);
    // he runs along the road, tires after a while, slows when you fall back
    const want = S.run > 22 ? 3.4 : d < 14 ? 5.8 : d < 60 ? 5.0 : 3.6;
    const P = S.path, tgt = onPath(P, Math.min(P.total, S.s + 4));
    const dx = tgt.x - c.x, dz = tgt.z - c.z, l = Math.hypot(dx, dz) || 1;
    if (l < 3) S.s = Math.min(P.total, S.s + want * dt * 1.5);
    if (S.s >= P.total - 1) { const away = Math.atan2(c.x - pc.x, c.z - pc.z); c.physics(dt, Math.sin(away) * want, Math.cos(away) * want, 10); c.yaw += angDiff(away, c.yaw) * Math.min(1, dt * 6); }
    else { c.physics(dt, dx / l * want, dz / l * want, 10); c.yaw += angDiff(Math.atan2(dx, dz), c.yaw) * Math.min(1, dt * 6); }
    // he only gets so far ahead of where the path says he is
    const me = onPath(P, S.s); if (Math.hypot(me.x - c.x, me.z - c.z) < 2.5) S.s = Math.min(P.total, S.s + want * dt);
    if ((S.sayT -= dt) <= 0) { S.sayT = 7; G.scenes.chatter('Lenny', pick(['My heart! My HEART!', "I'm an accountant, not an athlete!", 'Leave me alone! I have a boat!', "It wasn't me! It was never me!"])); }
    if ((S.routeT -= dt) <= 0) { S.routeT = 1; G.minimap.setRoute(c.x, c.z, 'Lenny'); }
    if (d > 120) { S.far += dt; if (Math.floor(S.far) !== Math.floor(S.far - dt)) G.ui.toast(`🏃 You're losing Lenny! ${Math.ceil(8 - S.far)}`, 900); } else S.far = 0;
    if (S.far > 8) G.missions.fail('Lenny got away.');
    return false;
  }
  lennyEnd() {}
  confession(c, done) {
    const CS = G.cutscene, pc = G.player.char, self = this;
    CS.play('lenny', function* () {
      pc.vx = pc.vz = 0;
      c.yaw = Math.atan2(pc.x - c.x, pc.z - c.z); pc.yaw = c.yaw + Math.PI;
      c.pose.handsUp = true;
      const mx = (c.x + pc.x) / 2, mz = (c.z + pc.z) / 2, rx = Math.cos(c.yaw), rz = -Math.sin(c.yaw);
      CS.cut(mx + rx * 3, 1.2, mz + rz * 3, mx, 1.2, mz); CS.glide(mx + rx * 2.4, 1.4, mz + rz * 2.4, mx, 1.3, mz, 0.4);
      pc.weapon = G.save.data.inv.weapons.pistol ? 'pistol' : null; pc.pose.aim = !!pc.weapon;
      CS.say('Lenny', "Okay! OKAY! Don't shoot! I just move the money! I'm a calculator with legs!"); yield 3.4;
      CS.cut(c.x - Math.sin(c.yaw) * 1.6 + rx * 0.4, 1.7, c.z - Math.cos(c.yaw) * 1.6 + rz * 0.4, pc.x, 1.5, pc.z);
      CS.say(you(), "Who's talking to Salazar?"); yield 2.2;
      CS.cut(pc.x + Math.sin(pc.yaw) * 1.5 - rx * 0.4, 1.45, pc.z + Math.cos(pc.yaw) * 1.5 - rz * 0.4, c.x, 1.35, c.z);
      CS.shake(0.03, 0.3);
      CS.say('Lenny', "Reyes! Captain Reyes! Salazar pays him DOUBLE what Tony does!"); yield 3.2;
      CS.say('Lenny', "It's all in the ledger. Page forty. I just wrote it down! I write everything down!"); yield 3.6;
      CS.say('Lenny', "...Is Tony mad? Tell him I'm sorry about the boat."); yield 2.6;
      CS.say(null);
    }, () => { pc.pose.aim = false; c.pose.handsUp = false; G.ui.fade(); G.npc.remove(c); G.ui.toast("📒 Got the ledger. Tony's guys picked Lenny up.", 3000); done(); });
  }

  // ---------------------------------------------------------------- ch4: Reyes on Star Island
  reyesScene(done) {
    const CS = G.cutscene, P = G.player, pc = P.char;
    if (pc.vehicle) P.exitVehicle(false);
    const path = CS.approachPath(pc.x, pc.z, 60);
    if (!path) return false;
    run.star = [pc.x, pc.z];
    const [fx, fz] = path.dir, rx = -fz, rz = fx; // along the road, and across it
    const side = ((pc.x - path.stop[0]) * rx + (pc.z - path.stop[1]) * rz) > 0 ? 1 : -1;
    CS.play('reyes', function* () {
      pc.vx = pc.vz = 0;
      // Tony's limo already parked ahead, Tony + two guards beside it
      const lx = path.stop[0] + fx * 16, lz = path.stop[1] + fz * 16;
      const limo = CS.spawnCar('limo', lx, lz, Math.atan2(fx, fz), 0xff8fb8);
      const drv = CS.spawnChar('cit04', lx, lz, limo.yaw, SUIT); drv.vehicle = limo; limo.driver = drv; drv.hidden = true;
      const sx = lx + rx * side * 2.6, sz = lz + rz * side * 2.6;
      const tony = CS.spawnChar('tony', sx - fx * 3, sz - fz * 3, Math.atan2(-fx, -fz));
      const g1 = CS.spawnChar('cit04', sx - fx * 1.2 + rx * side * 1.2, sz - fz * 1.2 + rz * side * 1.2, Math.atan2(-fx, -fz), SUIT);
      const g2 = CS.spawnChar('cit01', sx + fx * 0.5 + rx * side * 0.4, sz + fz * 0.5 + rz * side * 0.4, Math.atan2(-fx, -fz), SUIT);
      g1.pose.activity = g2.pose.activity = 'listen';
      // the cruiser rolls in from behind
      const car = CS.spawnCar('police', path.pts[0][0], path.pts[0][1], Math.atan2(fx, fz));
      const cd = CS.spawnChar('cop', car.x, car.z, car.yaw); cd.vehicle = car; car.driver = cd; cd.hidden = true;
      CS.cut(sx + rx * side * 7 - fx * 5, 1.4, sz + rz * side * 7 - fz * 5, car.x, 1.0, car.z);
      CS.tasks.push((dt) => { if (dt > 50 || !CS.active) return true; CS.cam.tLook.set(car.x, 1.1, car.z); CS.cam.lerp = 4; return car.speed === 0 && car.x === path.stop[0]; });
      yield CS.driveAlong(car, path.pts, 12);
      const [ddx, ddz] = car.doorPos(side);
      const reyes = CS.spawnChar('cop', ddx, ddz, Math.atan2(tony.x - ddx, tony.z - ddz));
      cd.hidden = true;
      yield CS.walkTo(reyes, tony.x - fx * 2.0, tony.z - fz * 2.0, 1.3);
      reyes.yaw = Math.atan2(tony.x - reyes.x, tony.z - reyes.z); tony.yaw = reyes.yaw + Math.PI;
      const mx = (tony.x + reyes.x) / 2, mz = (tony.z + reyes.z) / 2;
      CS.cut(mx + rx * side * 3.2, 1.6, mz + rz * side * 3.2, mx, 1.4, mz);
      tony.pose.activity = 'talk'; CS.say('Tony', 'Pedro. Twenty years. You came.'); yield 2.6;
      CS.cut(tony.x - fx * 0.6 + rx * side * 0.5, 1.75, tony.z - fz * 0.6 + rz * side * 0.5, reyes.x, 1.6, reyes.z);
      tony.pose.activity = 'listen'; reyes.pose.activity = 'talk';
      CS.say('Reyes', "You said dinner, Tony. I don't see food."); yield 2.6;
      CS.cut(reyes.x + fx * 0.6 - rx * side * 0.5, 1.75, reyes.z + fz * 0.6 - rz * side * 0.5, tony.x, 1.6, tony.z);
      reyes.pose.activity = 'listen'; tony.pose.activity = 'point';
      CS.say('Tony', 'Page forty, Pedro.'); yield 2.4;
      // a long beat, then the radio
      CS.cut(reyes.x + rx * side * 1.4, 1.65, reyes.z + rz * side * 1.4, reyes.x, 1.6, reyes.z);
      reyes.pose.activity = null; yield 1.2;
      reyes.pose.activity = 'talk';
      CS.say('Reyes', "...It's not personal, Tony. Salazar pays better. And his family is closer to you than you think."); yield 4.2;
      reyes.pose.activity = 'smoke';
      CS.say('Reyes', 'All units. Now.'); bus.emit('sound', 'wanted'); yield 1.8;
      // sirens everywhere: Tony runs for the limo
      CS.shake(0.04, 0.5);
      CS.cut(pc.x - fx * 4 + rx * side * 1.5, 1.5, pc.z - fz * 4 + rz * side * 1.5, tony.x, 1.3, tony.z);
      tony.pose.activity = null; CS.say('Tony', 'KID! Keep them off me!');
      const [tdx, tdz] = limo.doorPos(side);
      const w1 = CS.walkTo(tony, tdx, tdz, 4.2); CS.walkTo(g1, tdx - fx * 1.5, tdz - fz * 1.5, 4); CS.walkTo(g2, tdx + fx * 1.5, tdz + fz * 1.5, 4);
      CS.walkTo(reyes, ddx, ddz, 3.5);
      g1.weapon = g2.weapon = 'pistol'; g1.pose.aim = g2.pose.aim = true;
      yield w1;
      tony.hidden = true; g1.hidden = true; g2.hidden = true;
      CS.say(null);
      CS.glide(lx + rx * side * 10 - fx * 6, 3.2, lz + rz * side * 10 - fz * 6, lx + fx * 30, 1, lz + fz * 30, 0.8);
      CS.driveAlong(limo, [[limo.x, limo.z], ...path.leave.map((q) => [q[0] + fx * 16, q[1] + fz * 16])], 22, false);
      yield 2.2;
    }, () => { done(); });
    return true;
  }

  // ---------------------------------------------------------------- ch5: the grand opening
  openingScene(a, done) {
    const CS = G.cutscene, P = G.player, pc = P.char, self = this, p = casinoP(), front = p.D / 2;
    if (pc.vehicle) P.exitVehicle(false);
    G.ui.fade(); G.R.hour = 21;
    // where the limo stops: the road at the end of the carpet, on the casino side
    const [ex, ez] = cw(0, front + 12), r = G.map.nearestRoad(ex, ez), e = r.edge;
    let px = -e.dz, pz = e.dx; if ((p.cx - r.x) * px + (p.cz - r.z) * pz < 0) { px = -px; pz = -pz; }
    const lx = r.x + px * 2.4, lz = r.z + pz * 2.4, lyaw = Math.atan2(e.dx, e.dz);
    const limo = G.vehicles.spawn('limo', lx, lz, lyaw, 0xff8fb8);
    if (!limo) return false;
    Object.assign(limo, { static: true, noEnter: true, keep: true, mission: true });
    run.limo = limo;
    // ropes + stanchions, two searchlights
    const rb = new GeoBuilder(), fr = cfr();
    for (const s of [-1, 1]) for (let k = 0; k <= 4; k++) { const [x, z] = cw(s * 2.7, front + 1 + k * 2); rb.cyl(x, 0, z, 0.06, 1.0, 6, GOLD, F.METAL); if (k < 4) { const [x2, z2] = cw(s * 2.7, front + 3 + k * 2); rb.boxMM(Math.min(x, x2) - 0.03, 0.82, Math.min(z, z2) - 0.03, Math.max(x, x2) + 0.03, 0.88, Math.max(z, z2) + 0.03, 0xb0101f); } }
    const props = run.props = new THREE.Group(); props.add(new THREE.Mesh(rb.build(), MAT.city));
    const coneMat = new THREE.MeshBasicMaterial({ color: 0xbfe0ff, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const coneGeo = new THREE.ConeGeometry(5, 90, 16, 1, true); coneGeo.translate(0, -45, 0); coneGeo.rotateX(Math.PI);
    const lights = [];
    for (const s of [-1, 1]) { const [x, z] = cw(s * 14, front + 4); const m = new THREE.Mesh(coneGeo, coneMat); m.position.set(x, 0.5, z); props.add(m); lights.push({ m, s }); }
    self.scene.add(props);
    CS.play('opening', function* () {
      const fx = Math.sin(fr.yaw), fz = Math.cos(fr.yaw), rx = Math.cos(fr.yaw), rz = -Math.sin(fr.yaw);
      // the crowd behind the ropes, the player at the rope line
      const crowd = [], MODELS = ['cit01', 'cit02', 'cit03', 'cit05', 'cit07', 'cit09', 'cit10', 'cit11', 'cit12', 'cit13', 'cit14', 'female'];
      for (let i = 0; i < 14; i++) {
        const s = i % 2 ? 1 : -1, k = Math.floor(i / 2), [x, z] = cw(s * (3.4 + (k % 2) * 0.7), front + 1.6 + k * 1.15);
        const c = CS.spawnChar(MODELS[i % MODELS.length], x, z, fr.yaw - s * Math.PI / 2);
        c.pose.activity = i % 3 ? 'wave' : 'celebrate'; c.pose.style = i % 4; crowd.push(c);
      }
      const [ux, uz] = cw(3.2, front + 9.2); pc.x = ux; pc.z = uz; pc.yaw = fr.yaw - Math.PI / 2; pc.vx = pc.vz = 0; pc.weapon = null;
      const [d0x, d0z] = cw(-0.6, front + 0.6), [d1x, d1z] = cw(0.6, front + 0.6);
      const tony = CS.spawnChar('tony', d0x, d0z, fr.yaw);
      const val = CS.spawnChar('cit13', d1x, d1z, fr.yaw, VAL);
      // searchlights sweep, fireworks, camera flashes
      let fw = 0, flash = 0, boom = false;
      CS.tasks.push((dt) => {
        if (!CS.active) return true;
        for (const L of lights) { L.m.rotation.z = Math.sin(G.t * 0.6 + L.s) * 0.45 * L.s; L.m.rotation.x = Math.cos(G.t * 0.45 + L.s * 2) * 0.3; }
        if ((fw -= dt) <= 0) {
          fw = rand(0.5, 1.0);
          const [bx, bz] = cw(rand(-22, 22), -p.D / 2 + rand(-10, 10)), by = rand(32, 48), col = pick([[1, 0.3, 0.6], [1, 0.85, 0.3], [0.3, 0.9, 1], [1, 1, 1]]);
          for (let i = 0; i < 46; i++) { const th = rand(0, Math.PI * 2), ph = rand(-1, 1), sp = rand(9, 13); G.weapons.emit(bx, by, bz, Math.cos(th) * Math.sqrt(1 - ph * ph) * sp, ph * sp, Math.sin(th) * Math.sqrt(1 - ph * ph) * sp, rand(1.1, 1.6), 0.45, col[0], col[1], col[2], 1, 4); }
          bus.emit('sound', 'punch', bx, bz);
        }
        if (!boom && (flash -= dt) <= 0) { flash = rand(0.08, 0.3); const c = pick(crowd); G.weapons.emit(c.x, 1.7, c.z, 0, 0.1, 0, 0.12, 0.5, 1, 1, 1, 1, 0); }
        return false;
      });
      // 1. the crane: high and wide over the boulevard, down to the carpet
      const [hx, hz] = cw(16, front + 34), [lx2, lz2] = cw(6, front + 15), [fx0, fz0] = cw(0, front - 2);
      CS.cut(hx, 26, hz, fx0, 8, fz0);
      CS.say(null);
      const dl = (() => { let t = 0; return (dt) => { t = Math.min(6, t + dt); const k = ease(t / 6); CS.cam.tPos.set(hx + (lx2 - hx) * k, 26 + (3.2 - 26) * k, hz + (lz2 - hz) * k); const [tx, tz] = cw(0, front + 3 * k); CS.cam.tLook.set(tx, 8 - 6.6 * k, tz); CS.cam.lerp = 99; return t >= 6 || !CS.active; }; })();
      CS.tasks.push(dl);
      yield 5.8;
      // 2. tracking: Tony and Valentina down the carpet
      const [cx1, cz1] = cw(0.5, front + 9.6), [cx0, cz0] = cw(-0.5, front + 9.6);
      const wT = CS.walkTo(tony, cx0, cz0, 1.15), wV = CS.walkTo(val, cx1, cz1, 1.15);
      CS.tasks.push(() => { if (!CS.active) return true; const mx = (tony.x + val.x) / 2, mz = (tony.z + val.z) / 2; CS.cam.tPos.set(mx + rx * 4.2 + fx * 1.2, 1.55, mz + rz * 4.2 + fz * 1.2); CS.cam.tLook.set(mx, 1.4, mz); CS.cam.lerp = 4; return wT() && wV(); });
      yield 1.2;
      tony.pose.activity = 'wave';
      CS.say('Tony', 'MIAMI! Look at this! Pink, as far as the eye can see!'); yield 3.2;
      CS.say('Valentina', 'Smile for the cameras, my love. Tonight is your night.'); yield 3.0;
      yield () => wT() && wV();
      tony.pose.activity = null; CS.say(null);
      // 3. the limo door: Tony gets in, Valentina remembers her clutch
      const doorSide = Math.hypot(limo.doorPos(1)[0] - cx0, limo.doorPos(1)[1] - cz0) < Math.hypot(limo.doorPos(-1)[0] - cx0, limo.doorPos(-1)[1] - cz0) ? 1 : -1;
      const [tdx, tdz] = limo.doorPos(doorSide);
      CS.cut(cx0 + rx * 3 + fx * 4.5, 1.4, cz0 + rz * 3 + fz * 4.5, tdx, 1.2, tdz);
      yield CS.walkTo(tony, tdx, tdz, 1.2);
      tony.yaw = Math.atan2(pc.x - tony.x, pc.z - tony.z); tony.pose.activity = 'wave';
      CS.say('Tony', 'Kid! The after-party! Follow us. Valentina, you coming?'); yield 2.8;
      CS.cut(val.x + rx * 1.4 + fx * 1.0, 1.62, val.z + rz * 1.4 + fz * 1.0, val.x, 1.55, val.z);
      val.yaw = Math.atan2(tony.x - val.x, tony.z - val.z); val.pose.activity = 'talk';
      CS.say('Valentina', 'In a minute, darling. I forgot my clutch.'); yield 2.6;
      tony.hidden = true; bus.emit('sound', 'door', limo.x, limo.z);
      // she walks back up the carpet, takes out her phone
      val.pose.activity = null;
      const [vbx, vbz] = cw(0.4, front + 2.4);
      const wv = CS.walkTo(val, vbx, vbz, 1.3);
      CS.cut(vbx - rx * 1.2 + fx * 2.2, 1.6, vbz - rz * 1.2 + fz * 2.2, vbx, 1.5, vbz);
      yield wv;
      val.yaw = fr.yaw; val.pose.activity = 'type';
      CS.cut(val.x + fx * 0.75 + rx * 0.3, 1.6, val.z + fz * 0.75 + rz * 0.3, val.x, 1.58, val.z);
      CS.say('Valentina', 'Ciao, Tony.'); yield 2.0;
      CS.say(null);
      // 4. the limo pulls away... and goes up. Slow motion.
      const [wx, wz] = cw(-9, front + 6);
      CS.cut(wx, 1.6, wz, limo.x, 1.2, limo.z);
      CS.driveAlong(limo, [[limo.x, limo.z], [limo.x + e.dx * 6, limo.z + e.dz * 6]], 3, false);
      yield 1.4;
      boom = true;
      G.timeScale = 0.25;
      const bx = limo.x, bz = limo.z;
      bus.emit('sound', 'explosion', bx, bz); bus.emit('sound', 'explosion');
      for (let i = 0; i < 5; i++) G.weapons.fireball(bx + rand(-1.5, 1.5), 1 + rand(0, 1.5), bz + rand(-1.5, 1.5), 1.6 + i * 0.3);
      G.weapons.sparks(bx, 1.2, bz, 30); G.weapons.smoke(bx, 2, bz, 3, true);
      CS.shake(0.35, 1.4);
      // the blast throws everyone near it
      { const dx = pc.x - bx, dz = pc.z - bz, l = Math.hypot(dx, dz) || 1; pc.knock(dx / l * 7, dz / l * 7, 2.2); }
      const by = limo.y, sx = limo.x, sz = limo.z;
      CS.cut(sx + px * 13 - e.dx * 7, 1.0, sz + pz * 13 - e.dz * 7, sx, 2.5, sz);
      yield tween(CS, 0, 1, 1.0, (k) => {
        limo.y = by + Math.sin(k * Math.PI) * 4.5 + 1.45 * k; limo.roll = Math.PI * ease(k); limo.pitch = Math.sin(k * Math.PI) * 0.4; limo.yaw = lyaw + k * 0.6;
        limo.x = sx - px * 3 * k; limo.z = sz - pz * 3 * k;
        if (Math.random() < 0.6) G.weapons.fireball(limo.x, limo.y + 0.5, limo.z, 0.7);
      });
      bus.emit('sound', 'crash', limo.x, limo.z); CS.shake(0.25, 0.8); G.weapons.sparks(limo.x, 0.5, limo.z, 24);
      for (let i = 0; i < 3; i++) G.weapons.fireball(limo.x + rand(-2, 2), 1.2, limo.z + rand(-2, 2), 1.2);
      yield 0.35;
      G.timeScale = 1;
      // panic
      for (const c of crowd) { c.pose.activity = null; c.pose.handsUp = Math.random() < 0.5; const dx = c.x - bx, dz = c.z - bz, l = Math.hypot(dx, dz) || 1; CS.walkTo(c, c.x + dx / l * 30, c.z + dz / l * 30, rand(3.5, 5.5)); }
      for (let i = 0; i < 4; i++) setTimeout(() => bus.emit('sound', 'scream', bx, bz), i * 400);
      CS.tasks.push(() => { if (!CS.active) return true; if (Math.random() < 0.3) { G.weapons.fireball(limo.x + rand(-1.5, 1.5), limo.y + 0.2, limo.z + rand(-1.5, 1.5), 0.8); G.weapons.smoke(limo.x, limo.y + 1, limo.z, 2, true); } return false; });
      // 5. from the ground: the wreck burning, Valentina walks into frame, not a hair out of place
      CS.cut(pc.x + 0.6, 0.45, pc.z + 0.4, limo.x, 1.2, limo.z);
      yield 2.2;
      pc.pose.state = 'stand';
      const vnx = pc.x + fx * 1.6, vnz = pc.z + fz * 1.6;
      const wv2 = CS.walkTo(val, vnx, vnz, 1.1);
      CS.cut(pc.x - fx * 0.4 + rx * 0.8, 0.7, pc.z - fz * 0.4 + rz * 0.8, val.x, 1.5, val.z);
      CS.tasks.push(() => { if (!CS.active) return true; CS.cam.tLook.set(val.x, 1.6, val.z); CS.cam.lerp = 3; return wv2(); });
      yield wv2;
      val.yaw = Math.atan2(pc.x - val.x, pc.z - val.z); val.pose.activity = 'talk';
      CS.say('Valentina', 'My brother sends his regards.'); yield 2.6;
      CS.cut(pc.x + rx * 0.6, 0.9, pc.z + rz * 0.6, val.x, 1.65, val.z);
      CS.say('Valentina', 'Tell the city the Flamingo is finished.'); yield 2.8;
      CS.say(you(), '...Your BROTHER?'); yield 1.8;
      // the white SUV
      const sp = CS.approachPath(val.x, val.z, 45);
      const suv = G.vehicles.spawn('suv', sp ? sp.pts[0][0] : val.x + 30, sp ? sp.pts[0][1] : val.z, sp ? Math.atan2(sp.dir[0], sp.dir[1]) : 0, 0xf2f2f2);
      if (suv) Object.assign(suv, { static: true, noEnter: true, keep: true, mission: true });
      run.suv = suv;
      const vv = run.val = new Character('cit13', val.x, val.z, val.yaw);
      Object.assign(vv, VAL, { keep: true, mission: true, noCash: true, invulnerable: true, name: 'Valentina' }); vv.hidden = true; vv.brain = null; G.npc.add(vv);
      if (sp && suv) {
        CS.glide(sp.stop[0] + px * 8, 2.0, sp.stop[1] + pz * 8, sp.stop[0], 1.0, sp.stop[1], 1.2);
        yield CS.driveAlong(suv, sp.pts, 16);
        const [sdx, sdz] = suv.doorPos(-1);
        val.pose.activity = null;
        yield CS.walkTo(val, sdx, sdz, 1.6);
        val.hidden = true; bus.emit('sound', 'door', suv.x, suv.z);
        yield 0.6;
      }
      CS.say(null);
    }, () => {
      G.timeScale = 1;
      pc.pose.state = 'stand'; pc.hidden = false;
      if (run.props) { self.scene.remove(run.props); run.props = null; }
      limo.static = true; self.wreck = { v: limo, t: 0 }; run.limo = null;
      if (limo.y < 1) { limo.y = 1.45; limo.roll = Math.PI; }
      // it's not Tony on the phone any more
      if (G.missions.active === a) a.def = Object.assign({}, a.def, { contact: 'unknown' });
      done();
    });
    return true;
  }

  // the white SUV runs for the port; Valentina shoots out the back
  chaseStart(a) {
    const S = a.stepData, suv = run.suv;
    if (!suv) { run.port = null; S.done = true; return; }
    const [tx, tz] = (() => { const r = G.map.nearestRoad(470, 410); return [r.x, r.z]; })();
    Object.assign(S, roadPath(suv.x, suv.z, tx, tz), { s: 0, v: 0, far: 0, fireCd: 2, routeT: 0 });
    G.ui.toast('🚙 Valentina is getting away! Stay on her!', 3000);
  }
  chaseUpdate(a, dt) {
    const S = a.stepData, car = run.suv, pc = G.player.char;
    if (S.done) return true;
    if (!car || car.removed || car.destroyed || car.health <= 0) return this.chaseEnd(a);
    const d = dist(pc.x, pc.z, car.x, car.z);
    let want = d > 160 ? 8 : d > 90 ? 15 : d > 45 ? 21 : 26;
    let i = 1; while (i < S.L.length - 1 && S.L[i] < S.s) i++;
    want = Math.min(want, Math.sqrt(S.vmax[i] ** 2 + 2 * 8 * Math.max(0, S.L[i] - S.s)));
    S.v += clamp(want - S.v, -14 * dt, 7 * dt);
    S.s = Math.min(S.total, S.s + S.v * dt);
    const q = onPath(S, S.s);
    car.x = q.x; car.z = q.z; car.y = Math.max(0, G.map.groundY(car.x, car.z));
    car.yaw += angDiff(q.yaw, car.yaw) * Math.min(1, dt * 5);
    car.speed = S.v; car.vx = Math.sin(car.yaw) * S.v; car.vz = Math.cos(car.yaw) * S.v;
    if (car.rollWheels) car.rollWheels(dt, S.v);
    if (run.val) { run.val.x = car.x; run.val.z = car.z; }
    S.fireCd -= dt;
    if (S.fireCd <= 0 && d < 55 && d > 6 && run.val) {
      S.fireCd = rand(0.8, 1.5);
      const ox = car.x - Math.sin(car.yaw) * 2.4, oz = car.z - Math.cos(car.yaw) * 2.4, oy = 1.5, ex = pc.x + rand(-1.5, 1.5), ey = pc.y + 1.0, ez = pc.z + rand(-1.5, 1.5), l = Math.hypot(ex - ox, ey - oy, ez - oz);
      G.weapons.fire(run.val, 'smg', ox, oy, oz, (ex - ox) / l, (ey - oy) / l, (ez - oz) / l, { dmgMul: 0.12 });
    }
    if ((S.routeT -= dt) <= 0) { S.routeT = 1; G.minimap.setRoute(car.x, car.z, 'Valentina'); }
    G.ui.objective(`Chase Valentina · ${Math.round(d)} m`);
    if (d > 330) { S.far += dt; if (Math.floor(S.far) !== Math.floor(S.far - dt)) G.ui.toast(`🚙 You're losing her! ${Math.ceil(12 - S.far)}`, 900); } else S.far = 0;
    if (S.far > 12) { G.missions.fail('Valentina got away.'); return false; }
    if (S.s >= S.total - 0.5) return this.chaseEnd(a);
    return false;
  }
  chaseEnd(a) {
    const car = run.suv, v = run.val;
    if (car) { car.speed = 0; car.vx = car.vz = 0; }
    if (v && car) {
      const [x, z] = car.doorPos ? car.doorPos(-1) : [car.x + 2, car.z];
      Object.assign(v, { hidden: false, x, z, gun: 'smg', weapon: 'smg' });
      v.y = Math.max(0, G.map.groundY(x, z));
      a.sceneActors.valentina = v;
      run.port = [x, z];
    } else run.port = car ? [car.x, car.z] : [G.player.char.x, G.player.char.z];
    if (v) a.spawned.push(v);
    run.val = null;
    G.scenes.chatter('Valentina', "You should have stayed on the carpet, darling.");
    a.stepData.done = true;
    return true;
  }

  cleanupRun() {
    if (run.props) { this.scene.remove(run.props); run.props = null; }
    if (run.limo) { G.vehicles.remove(run.limo); run.limo = null; }
    if (run.suv && !run.suv.removed) { run.suv.static = false; run.suv.keep = false; run.suv.mission = false; run.suv.noEnter = false; }
    run.suv = null;
    if (run.val && !run.val.dead) G.npc.remove(run.val);
    run.val = null;
    G.timeScale = 1;
  }
}
