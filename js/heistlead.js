// Who leads which heist, and what they say. Reba McReba runs the Government Raid, Qubebe the Casino Heist: they show you
// the plan on the big screen (heistscreen.js) and stay on the radio the whole way down. The arrow over the spot you
// need to be is here too.
import * as THREE from './three.js';
import { G, dist } from './game.js';
import { GeoBuilder, F } from './models.js';
import { MAT } from './render.js';
import { fitsOf } from './garments.js';
import { alone, relayOn } from './vaultpanels.js';

export const QUBEBE = { model: 'cit11', look: () => ({ hat: 'panama' }) };
export const LEADS = {
  gov: {
    id: 'reba', name: 'Reba', model: 'reba',
    talk: (loud, short) => ({
      hello: short ? 'Again. Good.' : 'This one is mine. I lead, you walk.',
      part: short ? [] : ['I sit in their camera room. Well. In a van, with their pictures.', 'I see what they see, so when I talk in your ear, listen.'],
      how: loud ? ['Loud. Fine. Gear up, black SUV, front doors.', 'Three floors down, two panels, one vault. Then run.'] : ['Suit on, black SUV, in through the front. Your ID opens the lobby check.', 'After that it opens nothing. Go around: vents, the fire door, the lasers.', 'Two panels open the vault, held together. Alone? Clip a relay on one, hold the other.', 'Two and a half minutes inside. Shut the door before they are up, or they know.'],
      four: loud || short ? '' : 'Four things get people caught. I have seen all four.',
      rules: loud ? ['Take a vest.', 'Clear the room before you leave it.', 'When the time runs out, SWAT comes down.', 'And lose the cops before you come home.'] : ['Running.', 'Showing a weapon.', 'Walking into a checkpoint you cannot pass.', 'And the lasers. They blink. Wait for the dark.'],
      bye: loud ? 'Go. Be fast.' : 'So do none of that. Go.',
    }),
    radio: {
      G1: 'You are in. Yellow pad, hand over the ID. This is the one check it is good for.', G1b: 'Lovely. Far corner, staff stairs, up.',
      G2: 'Red check ahead. Your ID does not open it, so do not step on the pad. Restroom vent on the left, or the fire door at the far end.', G2b: 'You are behind them. Vault stairs, east wall. Slowly.',
      GV: 'Vault floor. Another red check. There is a vent by the stairs, or take the laser corridor.', GVb: 'That is the vault. Two panels, one each side of the door. Hold both together.', GVbSolo: 'That is the vault. Clip your relay on one panel. It holds that one while you walk over and hold the other.', laser: 'Lasers. They blink. Wait for the dark, then walk.',
      eyes: 'Somebody is looking at you. Stop what you are doing and walk away.', near: 'Careful. That check is not for you.', open: 'Two and a half minutes. Bag it, walk out, and shut that door. If it is still open then, they know.', out: 'Door is shut and nobody knows. Same way back. Walk.',
      loud: 'They know. Down to the vault, fast.', caught: 'They made you. Take what you can and get out.',
    },
  },
  casino: {
    id: 'qubebe', name: 'Qubebe', model: QUBEBE.model, look: QUBEBE.look,
    talk: (loud, short) => ({
      hello: short ? 'Once more? I like you. Come, come.' : 'There you are! Come in, stand there, do not touch the forklift.',
      part: short ? [] : ['The Flamingo. I drew that vault, you know. Every single bolt.', 'They never paid the bill. So tonight we collect it.'],
      how: loud ? ['Loud? In MY vault? Fine. Lockers, front doors, all the way to the back.', 'Two floors down, both panels, bags full, and out before SWAT.'] : ['Staff uniform, QuickBuck van, down into the garage.', 'Three ID checks. Your card is good for all of them, I made it myself.', 'Then my lasers, and two panels that open the vault together. Alone, you clip a relay on one.', 'And shut my door again inside two minutes, or it tells everybody.'],
      four: loud || short ? '' : 'Now. Four things I do NOT want to hear about.',
      rules: loud ? ['Take a vest. Please.', 'One room at a time.', 'Two minutes. Then it gets crowded.', 'And do not bring the police to my friends.'] : ['No running. You are staff. Staff never runs.', 'No weapons. You carry towels.', 'No walking through a check before you have your card back.', 'And the beams at the vault. They blink. Go when they are dark.'],
      bye: loud ? 'Off you go. Try not to scratch it.' : 'That is all. Off you go!',
    }),
    radio: {
      P2: 'Park in the yellow bay and walk to the booth. Slowly. You are staff.', P2b: 'See? A beautiful card. Stairs behind the booth.', B1: 'Second check, on your left. Stand on the pad, smile.', B1b: 'Through! All the way down the hall, then the stairs.',
      B2: 'Last check. After this it is only my vault.', B2b: 'My lasers. Wait until they go dark, then walk through.', B2c: 'There she is. Two panels, one each side. Hold both together.', B2cSolo: 'There she is. Clip my relay on one panel, it holds that one for you. Then walk over and hold the other.', eyes: 'They are looking! Walk. Hands empty. Look bored.', open: 'Two minutes! And shut my door when you leave. If it is still open then, it tells everybody.', out: 'Shut, and silent. Back to the van. Walk, walk.',
      loud: 'So much noise. Down, down, quick.', caught: 'Oh no. They know. Grab what you can and run.',
    },
  },
};
export const leadOf = (J) => (J && LEADS[J.kind]) || null;
// a line in your ear, once a job: a message on the phone and their voice
export function radio(H, key) {
  const J = H.job, L = leadOf(J); if (!L || !L.radio[key]) return; if (L.radio[key + 'Solo'] && alone(J)) key += 'Solo';
  J.heard = J.heard || new Set(); if (J.heard.has(key)) return; J.heard.add(key);
  H.say(L.radio[key], null, L.name); if (G.voice) G.voice.say(L.name, L.radio[key]);
}

// ---------------------------------------------------------------- where you need to be, on the floors under the casino and the tower
const mid = (r) => [(r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2];
const near = (list, pc) => list.reduce((a, b) => (!a || dist(b[0], b[1], pc.x, pc.z) < dist(a[0], a[1], pc.x, pc.z) ? b : a), null);
export function spotOf(H) {
  const J = H.job, id = H.level; if (!J || !id || !H.isHeist(J)) return null;
  const pts = H.lvl(id).pts, pc = G.player.char, out = J.vault === 'done' || J.vault === 'late' || J.stage === 'escape', loud = J.loud;
  const vault = () => {
    if (J.vault === 'open') { const T = pts.loot.filter((t) => !J.looted.has(t.i)).map((t) => [t.x, t.z]); const D = pts.vaultDoor, r = pts.vaultRoom, inn = pc.x > r.x0 && pc.x < r.x1 && pc.z > r.z0 && pc.z < r.z1; return J.bag >= H.bagCap() || !T.length || (!inn && J.bag > 0) ? [D.x, D.z + 2.4] : near(T, pc); }
    if (alone(J)) return relayOn(J) ? pts.consoles[1 - J.relay.i] : near(pts.consoles, pc); const h = J.remoteHold.findIndex((t) => Date.now() - t < 700); return h >= 0 ? pts.consoles[1 - h] : near(pts.consoles, pc);
  };
  if (J.kind === 'casino') {
    if (id === 'P1') return mid(out ? pts.exitZone : pts.downZone);
    if (id === 'P2') { if (out) return loud || !J.van || J.van.destroyed ? mid(pts.upZone) : pc.vehicle ? mid(pts.upZone) : [J.van.x, J.van.z]; if (loud || J.checked.A) return pts.stairs; return pc.vehicle ? mid(pts.bay) : mid(pts.check.pad); }
    if (id === 'B1') return out ? (loud && !J.exposed ? pts.staffDoor : pts.upStairs) : loud || J.checked.B ? pts.downStairs : mid(pts.check.pad);
    if (out) return pts.upStairs; if (!loud && !J.checked.C) return mid(pts.check.pad);
    if (J.vault === 'closed' && pc.z > mid(pts.antechamber)[1] + 11.5) return [mid(pts.antechamber)[0], mid(pts.antechamber)[1] + 9]; return vault();
  }
  const link = (q) => { const l = pts.links.find((k) => (q === 'exit' ? k.exit : k.to === q)); return l && l.at; }, L = H.lvl(id).L;
  if (id === 'G1') return out ? link('exit') : loud || J.checked.A ? link('G2') : mid(pts.checks[0].pad);
  if (id === 'G2') { if (out) return link('G1'); const past = pc.x > L.ox + 0.5 || (pc.x > L.ox - 6 && pc.z < L.oz - 20.4); return loud || past ? link('GV') : J.picked.has('fire') ? [L.ox - 5, L.oz - 21.7] : near([pts.vents[0].a, pts.locks[0].at], pc); }
  if (out) return link('G2'); if (loud) return vault();
  const ante = pc.z < L.oz + 16 && pc.x < L.ox + 24; if (ante) return vault();
  if (pc.x < L.ox - 24) return [L.ox - 18, L.oz + 14]; return near([pts.vents[0].a, mid(pts.lasers.zone)], pc);
}
export class Beacon {
  constructor(scene) {
    const b = new GeoBuilder(), C = 0xffcf5c, r = 0.24;
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4, e = a + Math.PI / 2, p = (q) => [Math.cos(q) * r, 0.34, Math.sin(q) * r]; b.tri(p(a), [0, 0, 0], p(e), k % 2 ? C : 0xffe08a, F.EMIT); b.tri(p(e), [0, 0, 0], p(a), k % 2 ? C : 0xffe08a, F.EMIT); } b.quad([-0.17, 0.34, 0.17], [0.17, 0.34, 0.17], [0.17, 0.34, -0.17], [-0.17, 0.34, -0.17], C, F.EMIT);
    this.arrow = new THREE.Mesh(b.build(), MAT.lite);
    const q = new GeoBuilder(); for (let k = 0; k < 28; k++) { const a = k / 28 * Math.PI * 2, e = (k + 0.62) / 28 * Math.PI * 2, p = (t, s) => [Math.cos(t) * s, 0, Math.sin(t) * s]; q.quad(p(a, 0.62), p(e, 0.62), p(e, 0.54), p(a, 0.54), C, F.EMIT); q.quad(p(a, 0.54), p(e, 0.54), p(e, 0.62), p(a, 0.62), C, F.EMIT); }
    this.ring = new THREE.Mesh(q.build(), MAT.lite);
    for (const m of [this.arrow, this.ring]) { m.visible = false; m.frustumCulled = false; scene.add(m); } this.t = 0;
  }
  update(dt, at) {
    this.t += dt; const on = !!at && !G.cutscene.active; this.arrow.visible = this.ring.visible = on; if (!on) return;
    this.arrow.position.set(at[0], 2.15 + Math.sin(this.t * 3) * 0.12, at[1]); this.arrow.rotation.y = this.t * 1.6; this.ring.position.set(at[0], 0.07, at[1]); const s = 1 + Math.sin(this.t * 3) * 0.08; this.ring.scale.set(s, 1, s); this.ring.rotation.y = -this.t * 0.5;
  }
}
