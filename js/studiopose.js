// Poses for the Photo Studio: the game's own animations, stopped at any moment you like and turned into a pose you can
// go on working with (joints.js). Nothing here is drawn by hand twice: a new animation in the game is a new pose here.
import * as THREE from './three.js';
import { Character } from './characters.js';
import { sit, straddle } from './seating.js';
import { bake, takePose, clonePose, HEAD } from './joints.js';

const T2 = Math.PI * 2;
const act = (activity, style = 0, o) => (P, t, d) => { P.activity = activity; P.style = style; P.actT = P.idleT = t * d; Object.assign(P, o); };
const go = (walk, run, o) => (P, t) => { P.walk = walk; P.run = run; P.phase = t * T2; Object.assign(P, o); };
const box = (punK, punA) => (P, t) => { P.guard = 1; P.pun = 0.02 + t * 0.96; P.punK = punK; P.punA = punA || 0.35; };
const has = (o) => (P, t) => Object.assign(P, typeof o === 'function' ? o(t) : o);
// [name, how, how long the movement takes (s), the best moment 0..1, { hand: weapon, fists }]
export const POSES = [
  ['Standing', [
    ['Relaxed', has({}), 1, 0], ['Hands on hips', act('listen', 0), 4.8, 0], ['Arms crossed', act('listen', 1), 4.8, 0], ['Hand on hip', act('pose', 0), 1, 0], ['Casual', act('pose', 1), 1, 0], ['Power stance', act('pose', 2), 1, 0],
    ['Against a wall', act('lean'), 9, 0.1], ['Thinking', act('think'), 9, 0.2], ['Facepalm', act('facepalm'), 1, 0], ['Shrug', act('shrug'), 1.6, 0.5], ['On guard', act('guard'), 1, 0], ['Pointing', act('point'), 1, 0], ['Waving', act('wave'), 0.7, 0.2], ['Handshake', act('handshake'), 0.8, 0], ['Showing off', act('admire'), 0.9, 0.5],
  ]],
  ['Talking', [['Explaining', act('talk', 0), 1.43, 0.3], ['One hand', act('talk', 1), 2, 0.4], ['Open palms', act('talk', 2), 2, 0.3], ['Giving orders', act('talk', 3), 1.43, 0.3], ['On the phone', has({ phoneOut: true }), 1, 0, { left: 'phone' }], ['Phone in hand', act('type'), 1, 0, { right: 'phone' }]]],
  ['Moving', [
    ['Walking', go(1, 0), 1, 0.25], ['Jogging', go(1, 0.5), 1, 0.25], ['Sprinting', go(1, 1), 1, 0.25], ['Sneaking', go(1, 0, { sneak: 1 }), 1, 0.25], ['Crouching', has({ sneak: 1 }), 1, 0], ['Jumping', has({ airT: 1, jumpY: 0.6 }), 1, 0], ['Landing', has((t) => ({ squat: 1 - t })), 1, 0.1], ['Rolling', act('roll'), 1, 0.45],
    ['Over a wall', act('vault'), 1, 0.3], ['Over a rail', act('over'), 1, 0.45], ['Climbing a ladder', act('climb'), 1.5, 0.3], ['Pulling up', act('haul'), 1, 0.2], ['Sliding', has({ slide: 1 }), 1, 0], ['Swimming', (P, t) => { P.state = 'swim'; P.phase = t * T2; }, 1, 0.2], ['Diving in', has((t) => ({ activity: 'leap', leap: t })), 1, 1], ['Skydiving', act('sky', 0, { mB: 0 }), 1.4, 0], ['Head first', act('sky', 0, { mB: 1 }), 1.4, 0], ['Under a parachute', act('canopy'), 3.7, 0.2],
  ]],
  ['Weapons', [
    ['Aiming, one hand', has({ aimT: 1 }), 1, 0, { right: 'pistol' }], ['Aiming, two hands', has({ aimT: 1, twoHand: true }), 1, 0, { right: 'rifle' }], ['Aiming high', has({ aimT: 1, twoHand: true, aimPitch: 0.6 }), 1, 0, { right: 'rifle' }], ['Low ready', has({ holdT: 1 }), 1, 0, { right: 'pistol' }], ['Low ready, two hands', has({ holdT: 1, twoHand: true }), 1, 0, { right: 'rifle' }], ['Running with it', go(1, 0.8, { holdT: 1, twoHand: true }), 1, 0.25, { right: 'smg' }],
    ['Behind cover', has({ cov: 1, holdT: 1 }), 1, 0, { right: 'pistol' }], ['Back to the wall', has({ wall: 1, holdT: 1 }), 1, 0, { right: 'pistol' }], ['Drilling', has({ drill: true }), 1, 0, { right: 'drill' }],
  ]],
  ['Fighting', [['Fists up', has({ guard: 1 }), 1, 0, { fists: 1 }], ['Jab', box(1), 1, 0.36, { fists: 1 }], ['Straight right', box(2), 1, 0.36, { fists: 1 }], ['Left hook', box(3), 1, 0.36, { fists: 1 }], ['Right hook', box(5), 1, 0.36, { fists: 1 }], ['Uppercut', box(4), 1, 0.38, { fists: 1 }], ['Ducking', has((t) => ({ guard: 1, dodge: 0.1 + t * 0.8, dodgeS: 1 })), 1, 0.5, { fists: 1 }], ['Taking a hit', has((t) => ({ hit: 1 - t, hitF: 1, hitS: 0.6, hitZ: 1 })), 1, 0.16], ['Bag work', act('punch'), 0.62, 0.3, { fists: 1 }]]],
  ['Trouble', [['Hands up', has({ handsUp: true }), 1, 0], ['Handcuffed', has({ cuffed: true }), 1, 0], ['Cowering', has({ cower: 1 }), 1, 0], ['Kneeling', act('kneel'), 1, 0], ['Hurt', has({ sore: 1 }), 1, 0], ['Knocked down', has((t) => ({ state: 'dead', fall: t, fallDir: 1 })), 1, 1], ['Face down', has((t) => ({ state: 'dead', fall: t, fallDir: -1 })), 1, 1]]],
  ['Sitting and lying', [['On a chair', act('sit', 0), 1, 0], ['Arms on the backrest', act('sit', 1), 1, 0], ['Sitting and talking', act('sittalk'), 1.57, 0.3], ['At the wheel', has({ state: 'sit', sitBlend: 1 }), 1, 0], ['On a bike', has({ state: 'bike', sitBlend: 1 }), 1, 0], ['Lying down', act('sleep'), 1, 0], ['On the bench', act('bench'), 2.6, 0.3]]],
  ['Party', [['Hands in the air', act('dance', 0), 1.94, 0.12], ['Pumping', act('dance', 1), 1.94, 0.12], ['Wavy', act('dance', 2), 1.94, 0.12], ['Fist pump', act('dance', 3), 1.94, 0.12], ['Behind the decks', act('dj'), 1.94, 0.2], ['Cheering', act('celebrate'), 0.52, 0.5]]],
  ['Working', [['Carrying something', act('carry'), 1, 0], ['Typing', act('type'), 1, 0], ['Counting money', act('count'), 0.9, 0], ['Grabbing', act('grab'), 0.7, 0], ['Smashing', act('smash'), 0.9, 0.5], ['Drinking a soda', act('drink'), 1.6, 0.5], ['Fishing', act('fish'), 3.9, 0], ['Curls', act('curl'), 2.1, 0.2], ['Squats', act('squat'), 2.86, 0.5]]],
];
export const poseOf = (g, i) => POSES[g] && POSES[g][1][i];

const _e = new THREE.Euler();
// one of those, at a moment 0..1, for somebody with this body
export function poseAt(chars, model, g, i, t, keep) {
  const p = poseOf(g, i); if (!p) return null; const c = new Character(model, 0, 0, 0), P = c.pose; c.y = 0; P.idleT = t * p[2]; P.phase = 0; p[1](P, t, p[2]);
  chars.worldOf(c); // (how far the whole body leans is only known after the first go)
  const W = chars.worldOf(c), b = chars.batch(model), out = bake(takePose(W, b.offsets[0].y), new THREE.Quaternion().setFromEuler(_e.set(P.rootPitch, 0, P.rootRoll, 'YXZ')), keep), x = p[4] || {};
  out.r[0] = P.rootPitch; out.r[1] = P.rootRoll; if (x.fists) out.fl = out.fr = 1; else if (!keep) out.fl = out.fr = 0; if (P.phoneOut) { out.a[HEAD * 3] = 0.2; }
  if (Math.abs(P.rootPitch) > 1) { out.a[HEAD * 3] = P.state === 'swim' || p[0] === 'Skydiving' ? -0.5 : 0; } // (looking where they're going)
  return { pose: out, give: x };
}
// in a car, on a bike or at the helm: hips in the seat, hands on the wheel. Returns the pose and where they are in the world
export function seatPose(chars, model, v, seat, keep) {
  const c = new Character(model, 0, 0, 0), P = c.pose; c.y = 0; if (v.kind === 'bike') straddle(c, v, seat >= 0); else sit(c, v, seat); const b = chars.batch(model), W = chars.worldOf(c), T = takePose(W, b.offsets[0].y);
  const out = bake(T, new THREE.Quaternion().setFromEuler(_e.set(P.rootPitch, c.yaw, P.rootRoll, 'YXZ')), keep ? Object.assign(clonePose(keep), { fl: 0, fr: 0 }) : null); if (seat < 0) out.fl = out.fr = 1;
  const at = { x: T.hip.x, y: T.hip.y - T.hipY, z: T.hip.z, yaw: out.yaw }; out.r[2] = out.r[3] = out.r[4] = 0; delete out.yaw; return { pose: out, at };
}
