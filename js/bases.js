// Underground Bases: two compounds out in the Everglades and South Dade (Dark Estates → Bases).
// Drive, walk or taxi onto the one huge round lift and ride it down: the platform sinks into the shaft with you on it,
// the blast doors slide shut overhead, and you come down through the ceiling of your own hangar (baseinside.js has the
// rooms). Cars park up on the gallery behind the lift, aircraft around it. Everyone who owns the same base has their own
// copy of it: friends standing on the lift (or sitting in your car) ride down with you and pick whose base they end up
// in. The gates in the fence only open for owners and for people whose gang has an owner in it.
// Upgrades (Dark Estates) open the rooms along the corridor (Living Area, Gym, Drone Room, Tunnel Access) or fill the
// aircraft stands and unlock the taxiway to the base's own airstrip.
import * as THREE from './three.js';
import { G, bus, dist, clamp, fmtMoney, escapeHtml } from './game.js';
import { MAT, U } from './render.js';
import { BASES, BASE_R } from './map.js';
import { VEH } from './vehicles.js';
import { BaseDrone } from './basedrone.js';
import { Character } from './characters.js';
import { buildInterior, liftDisc, hatchLeaf, LIFT_R, S, LT, LD, CAP, TUN } from './baseinside.js';

const RIDE_T = 6.4;                              // one lift ride: S metres down the surface shaft, LT metres down the base's
export const UPGRADES = [
  { id: 'living', name: 'Living Area', icon: '🛋️', price: 180000, desc: 'Bed (sleep till morning, full health), wardrobe, kitchen, a lounge with a stereo.' },
  { id: 'gym', name: 'Gym', icon: '🏋️', price: 140000, desc: 'Treadmills, benches, bags and weights: train strength and stamina for free.' },
  { id: 'drone', name: 'Drone Room', icon: '🛸', price: 350000, desc: 'Fly recon drones out of the lift shaft and all over Miami from the consoles.' },
  { id: 'hangar', name: 'Aircraft Stands', icon: '🛩️', price: 900000, desc: 'Three planes around the lift, three stands for your own, and the taxiway to the base\'s private airstrip.' },
  { id: 'tunnel', name: 'Tunnel Access', icon: '🚇', price: 500000, desc: 'A rail cart into the old service tunnels: fast travel to spots around Miami. One way only.' },
];
const HELI_BUY = 950000;
const MYPARK = 3; // stands for planes of your own
// what a broker pays for one of yours (the Halcyon: half what it cost)
const PLANE_SELL = { cessna: 60000, stunt: 90000, jet: 400000 };
// where the tunnels come out (snapped to the nearest sidewalk; named after the district they're in)
const STOPS = [[-160, 500], [110, 150], [1000, 60], [-325, -665], [-110, 720], [470, 410], [-640, -300], [-1000, -430], [790, 110]];

const ss = (u) => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
// the main lift: riders follow one eased curve over the whole LD-metre drop and change shafts at the depth where
// the two match (same speed either side). The empty platform at the other end fetches / goes home around them.
const invSS = (y) => { let a = 0, b = 1; for (let i = 0; i < 30; i++) { const m = (a + b) / 2; if (ss(m) < y) a = m; else b = m; } return (a + b) / 2; };
export const SWAP_DN = invSS(S / LD), SWAP_UP = invSS(LT / LD);
export function liftSurfY(dir, u) {
  if (dir < 0) return u <= SWAP_DN ? -LD * ss(u) : -S * (1 - ss((u - 0.75) / 0.5));
  return u <= SWAP_UP ? -S * ss(u / SWAP_UP) : LD * ss(u) - LD;
}
export function liftInnY(dir, u) {
  if (dir < 0) return u <= SWAP_DN ? LT * ss(u / SWAP_DN) : LD - LD * ss(u);
  return u <= SWAP_UP ? LD * ss(u) : LT * (1 - ss((u - 0.75) / 0.5));
}
// how shut the surface blast doors are at time u of a ride (0 open .. 1 shut). Down: they close over you once
// the platform is deep enough, and open again for the empty platform coming back up. Up: they close behind the
// platform going down to fetch you and open as you come up.
export function hatchShut(dir, u) {
  if (dir < 0) return u < 0.75 ? ss((u - (SWAP_DN - 0.15)) / 0.12) : 1 - ss((u - 0.78) / 0.14);
  return u < SWAP_UP ? ss((u - 0.3) / 0.2) : 1 - ss((u - (SWAP_UP + 0.03)) / 0.16);
}
// the light in each part of the base
const MOODS = {
  hangar: { sky: 0xeae4f0, amb: 1.5, lamp: 0xffe3c0, pow: 2.6, tint: [1.0, 0.96, 0.94] },
  sec: { sky: 0xcfd2ea, amb: 0.9, lamp: 0xeae4ff, pow: 0.8, tint: [0.9, 0.93, 1.02] },
  lob: { sky: 0xf2d2c4, amb: 0.95, lamp: 0xffc48c, pow: 1.0, tint: [1.04, 0.92, 0.86] },
  hall: { sky: 0xe4d4e4, amb: 0.9, lamp: 0xffd2a4, pow: 0.75, tint: [1.0, 0.92, 0.92] },
  living: { sky: 0xffe6cc, amb: 1.05, lamp: 0xffd0a0, pow: 1.0, tint: [1.04, 0.96, 0.88] },
  gym: { sky: 0xf0d4e6, amb: 1.35, lamp: 0xffd8ec, pow: 1.1, tint: [1.02, 0.93, 0.98] },
  drone: { sky: 0xc4dcff, amb: 1.3, lamp: 0xbcd8ff, pow: 1.1, tint: [0.88, 0.96, 1.08] },
  tunnel: { sky: 0xf0dcc4, amb: 1.05, lamp: 0xffd09a, pow: 1.1, tint: [1.02, 0.94, 0.86] },
  plan: { sky: 0xecc6d2, amb: 1.05, lamp: 0xffb98c, pow: 0.95, tint: [1.02, 0.88, 0.9] },
};
// the openings in the compound's fence: where the service road comes in, and the taxiway to the strip
export function gatesOf(B) {
  const r = B.road, side = r.dir === 'NS' ? (r.to > B.z ? 'S' : 'N') : (r.to > B.x ? 'E' : 'W'), at = { S: [0, 1, 0], N: [0, -1, Math.PI], E: [1, 0, Math.PI / 2], W: [-1, 0, -Math.PI / 2] }, g = (s, w) => ({ side: s, x: B.x + at[s][0] * BASE_R, z: B.z + at[s][1] * BASE_R, yaw: at[s][2], w });
  return B.strip ? [g(side, 11), g('W', 22)] : [g(side, 11)];
}

export class Bases {
  constructor(scene) {
    this.scene = scene;
    this.UPGRADES = UPGRADES;
    this.list = BASES.map((B, i) => ({ ...B, i, loc: 'base:' + B.id, ox: 10200 + i * 320, oz: 800 }));
    this.at = null;                       // the base you're inside
    this.inst = null;                     // whose copy of it: { owner, name, ups }
    this.ride = null;                     // the lift in motion (with you on it)
    this.spawned = [];                    // cars parked in the base right now
    this.planes = [];                     // planes parked in the hangar right now
    this.outPlanes = new Map();           // your kept planes that are out flying: rec -> vehicle
    this.trip = null;                     // a tunnel ride
    this.drone = null;                    // a drone in the air
    this.camHint = null;                  // what the player camera should do while the lift moves
    const geo = liftDisc();
    this.leafGeo = [hatchLeaf(-1), hatchLeaf(1)];
    // the shafts go below sea level: keep the sea plane out of them
    let hole = 0;
    const cut = (x, z, r) => { if (hole < U.uHoles.value.length) U.uHoles.value[hole++].set(x, z, r, 0); };
    for (const B of this.list) cut(B.x, B.z, 17);
    for (const B of this.list) {
      B.pad = new THREE.Mesh(geo, MAT.lite);
      B.pad.position.set(B.x, 0, B.z);
      scene.add(B.pad);
      B.hatch = this.makeHatch(B.x, 0, B.z, 0); scene.add(B.hatch);
      // what the heist system needs to know about it (like a warehouse)
      B.site = { id: B.id, name: B.name, base: true, cx: B.x, cz: B.z, yaw: 0, price: B.price,
        rect: { x0: B.x - BASE_R, x1: B.x + BASE_R, z0: B.z - BASE_R, z1: B.z + BASE_R }, vanSpot: [B.x + 20, B.z + 14], walkDoor: [B.x, B.z], board: null, locker: null };
    }
    this.shareLook();
    // the gates in the fence: owners, and anybody whose gang (or group) has an owner in it
    for (const B of this.list) for (const g of gatesOf(B)) G.doors.add({ x: g.x, z: g.z, yaw: g.yaw, w: g.w, h: 2.6, kind: 'gate', one: g.w < 14, exit: true, allow: () => this.access(B), friend: () => this.friendAt(B, g), why: () => `${B.name} is private. The gate opens for its owners and their gang` });
    // the shaft goes dark for a moment as the doors seal over you, then the base's lights come up
    this.dim = document.createElement('div'); this.dim.id = 'liftdim';
    this.dim.style.cssText = 'position:fixed;inset:0;background:#000;opacity:0;pointer-events:none;z-index:4;display:none';
    document.body.appendChild(this.dim);
    this.pick = document.createElement('div'); this.pick.id = 'liftpick'; this.pick.style.display = 'none';
    document.body.appendChild(this.pick);
    this.pick.addEventListener('click', (e) => { const b = e.target.closest('[data-o]'); if (b) this.choose(b.dataset.o); });
    this.pick.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
    bus.on('basesChanged', () => this.shareLook());
    bus.on('baseUpgrade', (bid) => { if (this.at && this.at.id === bid && this.mineHere()) { this.inst.ups = this.ups(bid); this.applyUps(this.at, this.inst.ups); } });
  }
  // the two blast-door leaves over a shaft. shut: 0 open (slid away under the ground) .. 1 shut
  makeHatch(x, y, z, shut) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    for (let i = 0; i < 2; i++) { const m = new THREE.Mesh(this.leafGeo[i], MAT.lite); m.castShadow = true; m.receiveShadow = true; g.add(m); }
    this.setHatch(g, shut);
    return g;
  }
  setHatch(g, shut) {
    const off = (LIFT_R + 1.2) * (1 - shut);
    g.children[0].position.x = -off; g.children[1].position.x = off;
    g.visible = shut > 0.001 || !!g.userData.always;
  }
  owned(B) { return (G.save.data.bases || []).includes(B.id); }
  access(B) {
    if (this.owned(B)) return true;
    if (G.net && G.net.connected) for (const r of G.net.remotes.values()) if (G.net.sameGang(r.id) && r.look && (r.look.bs || []).includes(B.id)) return true;
    const kb = G.save.data.gangBases || {};
    return !!(G.groups && G.groups.list.some((g) => g.members.some((m) => (kb[m.uid] || []).includes(B.id))));
  }
  friendAt(B, g) { if (G.net && G.net.connected) for (const r of G.net.remotes.values()) if (r.look && (r.look.bs || []).includes(B.id) && dist(r.char.x, r.char.z, g.x, g.z) < 16) return true; return false; }
  // your friends' games need to know which gates you can open
  shareLook() { const d = G.save.data; if (d.look) d.look.bs = (d.bases || []).slice(); if (G.net && G.net.connected) G.net.send({ t: 'look', look: d.look }); }
  sites() { return this.list.map((B) => B.site); }
  byId(id) { return this.list.find((B) => B.id === id) || null; }
  ups(bid) { const u = (G.save.data.baseUps || {})[bid]; return Array.isArray(u) ? u.slice() : []; }
  myId() { return G.net && G.net.connected ? G.net.myId : 'me'; }
  myInst(B) { return { owner: this.myId(), name: G.save.data.name || 'You', ups: this.ups(B.id) }; }
  mineHere() { return !!this.inst && (this.inst.owner === this.myId() || this.inst.owner === 'me'); }
  has(up) { return !!this.inst && this.inst.ups.includes(up); }
  instKey(B = this.at, inst = this.inst) { return B && inst ? `base:${B.id}:${inst.owner}` : ''; }
  get riding() { return !!(this.ride && !this.ride.pass) || !!this.trip || !!this.drone; }
  ensure(B) {
    if (!B.inside) {
      B.inside = buildInterior(this.scene, B.ox, B.oz, B.name);
      B.inPad = new THREE.Mesh(B.pad.geometry, MAT.lite); B.inPad.visible = false;
      B.inPad.position.set(B.inside.lift[0], 0, B.inside.lift[1]); this.scene.add(B.inPad);
      B.inHatch = this.makeHatch(B.inside.lift[0], LD, B.inside.lift[1], 1); B.inHatch.visible = false; this.scene.add(B.inHatch);
      B.site.board = B.inside.board; B.site.locker = B.inside.locker;
    }
    return B.inside;
  }
  stored(B) { return G.save.data.garage.filter((r) => r.loc === B.loc); }
  // where a heist's getaway car waits when the job starts in this base: down here, by the lift
  vanSpot(id) { const B = this.at; return B && B.id === id && B.inside ? B.inside.van : null; }
  // the doors of the upgrades this copy of the base has
  applyUps(B, ups) {
    const I = B.inside;
    if (!I) return;
    const here = this.at === B;
    for (const [id, bl] of Object.entries(I.blockers)) { const open = ups.includes(id); bl.mesh.visible = !open && here; bl.col.on = !open; }
    I.cart.visible = here && ups.includes('tunnel');
    if (I.cart.visible && !this.trip) { I.cart.position.set(I.cartHome[0], 0, I.cartHome[1]); I.cart.rotation.y = 0; }
    if (here && ups.includes('hangar')) this.spawnPlanes(B, this.arriving); else this.clearPlanes();
  }

  // ---------------------------------------------- prompts (called from places.update)
  prompt() {
    const P = G.player, pc = P.char, v = pc.vehicle;
    if (this.ride || this.riding || P.state !== 'alive') return;
    const px = v ? v.x : pc.x, pz = v ? v.z : pc.z, slow = !v || Math.abs(v.speed) < 1.5;
    if (!this.at) {
      if (v && (v.kind === 'plane' || v.kind === 'heli') && G.autoland && G.autoland.prompt(v)) return;
      for (const B of this.list) {
        if (dist(px, pz, B.x, B.z) > LIFT_R - 0.8 || (v ? v.y : pc.y) > 1.5 || (v ? v.y : pc.y) < -1.5) continue;
        if (!this.owned(B)) { G.places.setPrompt(this.access(B) ? `⛁ ${B.name}: ride down with its owner` : `⛁ ${B.name}: for sale on Dark Estates (${fmtMoney(B.price)})`, null); return; }
        if (v && (v.kind === 'plane' || v.kind === 'heli')) {
          if (!this.ups(B.id).includes('hangar')) { G.places.setPrompt(`🛩️ ${B.name} needs Aircraft Stands first (Dark Estates)`, null); return; }
          if (v.def.len > 20) { G.places.setPrompt(`🛩️ The ${v.def.name} is too big for the lift`, null); return; }
          if (!slow || !v.grounded && v.y > 1) { G.places.setPrompt('🛩️ Stop on the lift', null); return; }
          if (this.bayFull(B, v)) { G.places.setPrompt(`🛩️ Lift ↓ (stands full: make room for the ${v.def.name})`, () => this.swapMenu(B, v)); return; }
          G.places.setPrompt(`🛩️ Lift ↓ ${B.name}`, () => this.planeRide(B, -1, v)); return;
        }
        if (v && !this.canStore(B, v)) { G.places.setPrompt(this.stored(B).length >= CAP && !(v.ownedRec && v.ownedRec.loc === B.loc) ? `⛁ The ${B.name} car deck is full (${CAP}/${CAP})` : `⛁ That doesn't fit on the car deck`, null); return; }
        if (!slow) { G.places.setPrompt('⛁ Stop on the lift', null); return; }
        G.places.setPrompt(`⛁ Lift ↓ ${B.name}`, () => this.begin(B, -1, v || null, this.myInst(B))); return;
      }
      return;
    }
    const B = this.at, I = B.inside;
    if (dist(px, pz, I.lift[0], I.lift[1]) < LIFT_R - 0.8) { if (slow) G.places.setPrompt('⛁ Lift ↑ the surface', () => this.begin(B, 1, v || null, this.inst)); else G.places.setPrompt('⛁ Stop on the lift', null); return; }
    if (v) return;
    const mine = this.mineHere();
    if (dist(pc.x, pc.z, I.desk.x, I.desk.z + 2.6) < 1.9) { G.places.setPrompt('🛎️ Front desk', () => this.frontDesk(B)); return; }
    if (dist(pc.x, pc.z, I.board[0], I.board[1]) < 2.4) {
      const J = G.heists && G.heists.job, M = G.milops;
      if (!mine) G.places.setPrompt(`🗂️ ${this.inst.name}'s planning board`, null);
      else G.places.setPrompt(J ? '🗂️ Planning board: cancel the job' : `🗂️ Planning board: the Government Raid${M && M.available() ? ' · Military Ops' : ''}`, () => (J ? G.heists.confirmCancel() : G.heists.openBoard(B.site, M && M.available() ? ['gov', 'mil'] : ['gov'])));
    }
    const J = G.heists && G.heists.job;
    if (J && J.stage === 'gear' && dist(pc.x, pc.z, I.locker[0], I.locker[1]) < 2.4) G.places.setPrompt('🔫 Grab the gear (rifle, shotgun, armor)', () => G.heists.grabGear());
    // the upgrades
    for (const s of I.spots) {
      if (!this.has(s.up) || dist(s.x, s.z, pc.x, pc.z) > (s.r || 1.6)) continue;
      switch (s.k) {
        case 'bed': G.places.setPrompt('Sleep until morning', () => this.sleep(s)); return;
        case 'wardrobe': G.places.setPrompt('Wardrobe: change your look', () => G.homes.openWardrobe()); return;
        case 'fridge': G.places.setPrompt('Grab something from the fridge', () => { pc.health = P.maxHealth(); G.ui.toast('🥪 Full health'); bus.emit('sound', 'heal'); }); return;
        case 'tv': G.places.setPrompt(G.audio.homeRadio ? 'Turn the stereo off' : 'Turn on the stereo (Vice FM)', () => { G.audio.homeRadio = !G.audio.homeRadio; }); return;
        case 'gym': G.places.setPrompt(s.label, () => this.workout(s)); return;
        case 'drone': G.places.setPrompt(G.police.stars ? '🛸 Drone Room (lose the cops first)' : '🛸 Launch a drone', G.police.stars ? null : () => this.launchDrone(B, s)); return;
      }
    }
    if (this.has('hangar')) for (const pv of this.planes) {
      if (pv.removed || pv.driver || dist(pc.x, pc.z, pv.x, pv.z) > pv.def.len / 2 + 2.5) continue;
      // one of yours (in your own bays): fly it or sell it
      if (pv.planeRec && mine) { G.places.setPrompt(`🛩️ Your ${pv.def.name}: fly it or sell it`, () => this.bayMenu(B, pv)); return; }
      G.places.setPrompt(`🛩️ Fly the ${pv.def.name}: lift ↑ the airstrip`, () => this.planeRide(B, 1, pv)); return;
    }
    // an empty bay of your own: a helicopter dealer's brochure is taped to the floor marking
    if (this.has('hangar') && mine && this.myPlanes(B).length < MYPARK) {
      for (let i = 0; i < I.hangar.mine.length; i++) {
        const bay = I.hangar.mine[i];
        if (this.bayTaken(bay)) continue;
        if (dist(pc.x, pc.z, bay.x, bay.z) < 5) { G.places.setPrompt(`🚁 Empty stand: buy a Halcyon helicopter (${fmtMoney(HELI_BUY)})`, () => this.heliShop(B)); return; }
      }
    }
    if (this.has('tunnel') && dist(pc.x, pc.z, I.cartHome[0], I.cartHome[1]) < 2.8) G.places.setPrompt('🚇 Tunnel cart: pick a stop', () => this.tunnelMenu(B));
  }
  canStore(B, v) {
    if (!['car', 'bike'].includes(v.kind) || v.police || v.def.len > 7.5) return false;
    if (v.heist || v.mission) return true; // job cars ride the lift but never move into your garage
    if (v.ownedRec && v.ownedRec.loc === B.loc) return true;
    return this.stored(B).length < CAP;
  }
  sleep(s) {
    const P = G.player, pc = P.char;
    G.ui.fade();
    P.spawnAt(s.lie[0], s.lie[1], s.yaw); pc.y = 0.6;
    P.activity = { type: 'sleep', t: 0, dur: 3, lift: 0.6, from: [s.x, s.z], onDone: () => { G.R.hour = 8; pc.health = P.maxHealth(); G.ui.bigText('GOOD MORNING', '#ffd27a', '08:00 · fully rested'); G.save.dirty(); } };
  }
  workout(s) {
    const P = G.player, pc = P.char, d = G.save.data;
    const at = s.lie || [s.x, s.z];
    P.spawnAt(at[0], at[1], s.yaw); pc.y = s.lift || 0;
    P.activity = {
      type: s.type, t: 0, dur: 7, progress: true, label: s.label, lift: s.lift || 0, from: s.lie ? [s.x, s.z] : null,
      onDone: () => { const f = d.fitness, before = f[s.stat]; f[s.stat] = Math.min(100, f[s.stat] + 4); G.save.dirty(); G.ui.toast(`💪 ${s.stat === 'str' ? 'Strength' : 'Stamina'} ${before} → ${f[s.stat]}`); if (s.stat === 'sta') pc.health = Math.min(P.maxHealth(), pc.health + 10); },
    };
  }

  // ---------------------------------------------- the lift
  // start a ride. dir -1 goes down into the base (inst: whose copy), +1 up to the surface. o.guest: we're riding
  // along with someone else's ride (don't tell everyone again), o.pass: as a passenger in their car.
  begin(B, dir, v, inst, o = {}) {
    if (this.ride) return;
    const P = G.player;
    if (P.activity) P.activity = null;
    this.ride = { B, dir, t0: G.t, v: o.pass ? null : v, inst: Object.assign({}, inst), guest: !!o.guest, pass: !!o.pass, swapped: false };
    if (this.ride.v) { const rv = this.ride.v; rv.frozen = true; rv.vx = rv.vz = 0; rv.speed = 0; }
    B.anim = { dir, t0: G.t }; B.inAnim = { dir, t0: G.t };
    bus.emit('sound', 'elevator');
    if (!o.guest && G.net && G.net.connected) G.net.send({ t: 'blift', b: B.id, d: dir, o: inst.owner, on: inst.name, u: inst.ups });
    P.aiming = false;
  }
  // someone's lift started: the platforms move on every screen, and if you're standing on it you go with them
  onNet(m) {
    const B = this.byId(m.b);
    if (!B) return;
    const inst = { owner: String(m.o || ''), name: String(m.on || 'A friend').slice(0, 24), ups: Array.isArray(m.u) ? m.u.slice(0, 8) : [] };
        B.anim = { dir: m.d, t0: G.t };
    if (this.at === B && this.instKey() === this.instKey(B, inst)) B.inAnim = { dir: m.d, t0: G.t };
    const P = G.player, pc = P.char;
    if (this.ride || this.riding || P.state !== 'alive' || (G.heists && G.heists.lobby.open)) return;
    const pass = !!(G.ride && G.ride.active && G.ride.cur.r.id === m.from);
    const v = pass ? null : pc.vehicle, px = v ? v.x : pc.x, pz = v ? v.z : pc.z, py = v ? v.y : pc.y, slow = !v || Math.abs(v.speed) < 3;
    if (m.d < 0) {
      if (this.at) return;
      if (!pass && !(dist(px, pz, B.x, B.z) < LIFT_R - 0.3 && Math.abs(py) < 1.5 && slow)) return;
      this.begin(B, -1, v, inst, { guest: true, pass });
      if (!pass && this.owned(B) && inst.owner !== this.myId()) this.showPick(B, inst);
    } else {
      if (this.at !== B || this.instKey() !== this.instKey(B, inst)) return;
      const I = B.inside;
      if (!pass && !(dist(px, pz, I.lift[0], I.lift[1]) < LIFT_R - 0.3 && Math.abs(py) < 1.5 && slow)) return;
      this.begin(B, 1, v, this.inst, { guest: true, pass });
    }
  }
  // two people who both own this base: go down into theirs, or your own
  showPick(B, host) {
    this.pickFor = { B, host };
    this.pick.innerHTML = `<small>LIFT ↓ ${escapeHtml(B.name.toUpperCase())}</small><b>Whose base?</b><div><button class="on" data-o="host">${escapeHtml(host.name)}'s</button><button data-o="me">Mine</button></div>`;
    this.pick.style.display = 'block';
  }
  choose(which) {
    const R = this.ride, pf = this.pickFor;
    if (!R || !pf || R.swapped) return;
    R.inst = which === 'me' ? this.myInst(pf.B) : Object.assign({}, pf.host);
    this.pick.querySelectorAll('[data-o]').forEach((b) => b.classList.toggle('on', b.dataset.o === which));
    bus.emit('sound', 'ui');
  }
  hidePick() { this.pickFor = null; this.pick.style.display = 'none'; }

  update(dt) {
    this.animatePads();
    if (this.drone) this.drone.update(dt, G.input);
    if (this.at) this.live(dt);
    if (this.trip) this.updateTrip(dt);
    const R = this.ride;
    this.camHint = null;
    if (!R) return;
    const P = G.player, pc = P.char, v = R.v, B = R.B, u = (G.t - R.t0) / RIDE_T;
    if (P.state !== 'alive') { this.ride = null; this.hidePick(); if (v) v.frozen = false; this.dim.style.display = 'none'; return; }
    // halfway: from one shaft to the other (same spot on the platform, same camera angle)
    if (!R.swapped && u >= (R.dir < 0 ? SWAP_DN : SWAP_UP)) {
      R.swapped = true;
      this.hidePick();
      if (R.dir < 0) {
        const px = v ? v.x : pc.x, pz = v ? v.z : pc.z;
        this.enter(B, v, R.inst, R.pass ? null : [px - B.x, pz - B.z]);
      } else {
        const I = B.inside, px = v ? v.x : pc.x, pz = v ? v.z : pc.z;
        this.leave(B, v, R.pass ? null : [px - I.lift[0], pz - I.lift[1]]);
      }
    }
    const below = R.dir < 0 ? R.swapped : !R.swapped; // in the base's shaft (else the surface one)
    const y = u >= 1 ? 0 : below ? liftInnY(R.dir, u) : liftSurfY(R.dir, u);
    if (!R.pass) {
      if (v) { v.y = y; v.vx = v.vz = 0; v.speed = 0; v.vy = 0; }
      else { pc.y = y; pc.vx = pc.vz = 0; pc.vy = 0; }
    }
    // the camera closes in on the way, stays inside the shaft, never goes under the platform, then lets go
    const close = ss(Math.min(u, 1 - u) * 4);
    const cv = v || (R.pass && G.ride.vehicle());
    const near = cv ? cv.def.len * 0.45 + 2.8 : 2.9, far = cv ? 22 : 7;
    // under the blast doors the camera stays below them (it follows them as they slide, so it never jumps); in the
    // base's shaft, below the copy of them
    const hs = hatchShut(R.dir, u);
    const ceil = below ? LD - 0.75 : hs > 0.01 ? -0.75 + (1 - hs) * 6 : undefined;
    const inRoom = below && y < 4.2, sky = !below && R.dir > 0 && y > -4;
    this.camHint = { dist: far - (far - near) * close, pitch: cv ? 0.6 : 0.55, k: close, floor: y - 0.2, center: below && B.inside ? B.inside.lift : [B.x, B.z], r: inRoom || sky ? 40 : LIFT_R - 0.8, ceil: inRoom ? 12.4 : ceil };
    const us = R.dir < 0 ? SWAP_DN : SWAP_UP, dim = 0.45 * (u < us ? ss((u - (us - 0.035)) / 0.035) : 1 - ss((u - us) / 0.14));
    // look up and watch the doors: slide shut over you on the way down, open on the way up
    const watch = R.dir < 0 ? u > us - 0.22 && u < us - 0.01 : u > us + 0.005 && u < us + 0.22;
    if (watch) { this.camHint.pitch = -0.22; this.camHint.rate = 4.5; } else if (u > us - 0.3 && u < us + 0.3) this.camHint.rate = 3.2;
    this.dim.style.display = dim > 0.005 ? 'block' : 'none'; this.dim.style.opacity = dim.toFixed(3);
    if (u >= 1) {
      this.ride = null; this.camHint = null; this.dim.style.display = 'none';
      if (v) { v.frozen = false; v.y = 0; }
      if (v && (v.kind === 'plane' || v.kind === 'heli')) this.landed(B, R.dir, v);
      G.save.dirty();
    }
  }
  // both platforms of every base follow the last ride that moved them
  animatePads() {
    for (const B of this.list) {
      if (B.anim) { const u = (G.t - B.anim.t0) / RIDE_T; if (u > 1.3) { B.anim = null; B.pad.position.y = 0; this.setHatch(B.hatch, 0); } else { B.pad.position.y = liftSurfY(B.anim.dir, u); this.setHatch(B.hatch, hatchShut(B.anim.dir, u)); } }
      if (B.inPad && B.inAnim) { const u = (G.t - B.inAnim.t0) / RIDE_T; if (u > 1.3) { B.inAnim = null; B.inPad.position.y = 0; } else B.inPad.position.y = liftInnY(B.inAnim.dir, u); }
    }
  }
  // into a copy of the base. rel: where on the platform you are (kept, so the switch is seamless); null = don't move you
  enter(B, v, inst, rel) {
    const I = this.ensure(B), P = G.player, pc = P.char;
    this.at = B; this.inst = { owner: inst.owner, name: inst.name, ups: (inst.ups || []).slice() };
    I.netKey = this.instKey(B, this.inst); I.anchor = [B.x, B.z];
    I.mesh.visible = true; B.inPad.visible = true; B.inHatch.visible = true;
    P.interior = I;
    if (rel) {
      const x = I.lift[0] + rel[0], z = I.lift[1] + rel[1];
      if (v) {
        if (this.mineHere() && !v.heist && !v.mission && ['car', 'bike'].includes(v.kind)) { const rec = G.save.garageStore(v, B.loc); if (rec) { v.ownedRec = rec; v.owned = true; rec.out = true; } }
        v.x = x; v.z = z;
        if (v.kind === 'plane' || v.kind === 'heli') {
          if (this.mineHere()) this.keepPlane(B, v);
          if (v.planeRec) this.outPlanes.delete(v.planeRec);
          this.arriving = v; this.planes = [v]; v.basePlane = true; v.keep = true; v.owned = true;
        }
      } else { pc.x = x; pc.z = z; pc.vx = pc.vz = 0; }
    }
    this.applyUps(B, this.inst.ups);
    this.arriving = null; this.staff(B, true);
    if (this.mineHere()) this.spawnParked(B, v && (v.kind === 'plane' || v.kind === 'heli') ? null : v); else this.clearParked(v);
    G.ui.toast(this.mineHere() ? `⛁ ${B.name} · ${this.stored(B).length}/${CAP} cars on the deck` : `⛁ ${this.inst.name}'s ${B.name}`, 2500);
    bus.emit('enterBase', B);
  }
  leave(B, v, rel) {
    const P = G.player, pc = P.char, I = B.inside;
    I.mesh.visible = false; B.inPad.visible = false; B.inHatch.visible = false;
    for (const bl of Object.values(I.blockers)) bl.mesh.visible = false;
    I.cart.visible = false; this.staff(B, false);
    if (v && (v.kind === 'plane' || v.kind === 'heli')) { this.planes = this.planes.filter((p) => p !== v); if (v.planeRec) this.outPlanes.set(v.planeRec, v); }
    this.at = null; this.inst = null; P.interior = null;
    this.clearParked(v); this.clearPlanes(v);
    if (rel) {
      const x = B.x + rel[0], z = B.z + rel[1];
      if (v) { if (v.ownedRec) v.ownedRec.out = true; v.x = x; v.z = z; G.save.dirty(); }
      else { pc.x = x; pc.z = z; pc.vx = pc.vz = 0; }
    }
    bus.emit('leaveBase', B);
  }
  // straight into someone's copy of a base (heist lobbies): by the planning board
  visit(B, inst) {
    if (this.at) this.leave(this.at, null, null);
    this.enter(B, null, inst, null);
    const I = B.inside, P = G.player;
    P.spawnAt(I.board[0] - 1.5 + Math.random() * 3, I.board[1] + 2.0 + Math.random(), Math.PI);
  }
  // out of the base without the lift (the tunnels, a lobby somewhere else)
  exitQuiet() { if (this.at) this.leave(this.at, null, null); }
  clearParked(keep) { for (const s of this.spawned) if (s !== keep && !s.removed) G.vehicles.remove(s); this.spawned = []; }
  // the cars that live here, each in its own bay
  spawnParked(B, arriving) {
    const I = B.inside;
    this.clearParked(arriving);
    for (const rec of this.stored(B)) {
      if (arriving && arriving.ownedRec === rec) { rec.out = false; continue; }
      const bay = I.bays[rec.spot % CAP];
      if (!VEH[rec.type]) continue;
      const v = G.vehicles.spawn(rec.type, bay.x, bay.z, bay.yaw, rec.paint);
      v.ownedRec = rec; v.owned = true; v.keep = true;
      if (rec.tune) v.tune = rec.tune;
      rec.out = false;
      this.spawned.push(v);
    }
    if (arriving) { this.spawned.push(arriving); arriving.keep = true; }
    G.save.dirty();
  }

  // ---------------------------------------------- the aircraft stands
  spawnPlanes(B, arriving) {
    if (this.planes.some((p) => !p.removed && p !== arriving)) return;
    for (const p of B.inside.hangar.parks) {
      if (arriving && arriving.housePlane === p.type) continue;
      const v = G.vehicles.spawn(p.type, p.x, p.z, p.yaw);
      v.owned = true; v.keep = true; v.basePlane = true; v.housePlane = p.type;
      this.planes.push(v);
    }
    // your own planes, in your own copy of the base (not the ones out flying right now)
    if (!this.mineHere()) return;
    this.myPlanes(B).forEach((rec, i) => {
      const bay = B.inside.hangar.mine[i], out = this.outPlanes.get(rec);
      if (!bay || !VEH[rec.type] || (arriving && arriving.planeRec === rec)) return;
      if (out && !out.removed && !out.destroyed) return;
      this.outPlanes.delete(rec);
      const v = G.vehicles.spawn(rec.type, bay.x, bay.z, bay.yaw, rec.paint);
      v.owned = true; v.keep = true; v.basePlane = true; v.planeRec = rec; v.planeBase = B.id;
      this.planes.push(v);
    });
  }
  // the planes you keep in this base's hangar: [{ type, paint }]
  myPlanes(B) { const d = G.save.data; d.basePlanes = d.basePlanes || {}; return (d.basePlanes[B.id] = d.basePlanes[B.id] || []); }
  // a plane coming down this lift that would need one of your bays (not a house plane, not already kept here)
  needsBay(B, v) { return !v.housePlane && !(v.planeRec && v.planeBase === B.id && this.myPlanes(B).includes(v.planeRec)); }
  // file it in this hangar (moving it out of another base's, if it was kept there)
  keepPlane(B, v) {
    if (!this.needsBay(B, v)) return true;
    const list = this.myPlanes(B);
    if (list.length >= MYPARK) return false;
    if (v.planeRec && v.planeBase) { const old = this.myPlanes({ id: v.planeBase }); const i = old.indexOf(v.planeRec); if (i >= 0) old.splice(i, 1); }
    const rec = { type: v.type, paint: v.paint.getHex() };
    list.push(rec); v.planeRec = rec; v.planeBase = B.id;
    G.save.dirty();
    G.ui.toast(`🛩️ The ${v.def.name} lives in the ${B.name} hangar now (${list.length}/${MYPARK} of your own)`, 3200);
    return true;
  }
  bayFull(B, v) { return this.needsBay(B, v) && this.myPlanes(B).length >= MYPARK; }
  // ---------------------------------------------- helicopters in the hangar
  heliShop(B) {
    const d = G.save.data, cols = VEH.halcyon.cols;
    G.ui.dialog(`<h2>🚁 Halcyon AH-4</h2><p class="muted">A light utility helicopter for your own bay in the ${escapeHtml(B.name)} hangar. Take it up the plane lift and lift straight off the strip, land it back on the lift, or have it flown out to you from the Zamazama Car app.</p>
      <div class="dealer"><div class="vcard"><div class="vhead"><b>Halcyon AH-4</b><span class="etier">${fmtMoney(HELI_BUY)}</span></div><div class="stats">🚁 Lives in your hangar bay<br>📱 Delivered by a pilot anywhere you can land</div></div></div>
      <p class="muted">Paint:</p><div class="row" id="hcols">${cols.map((c, i) => `<button class="sw${i ? '' : ' on'}" data-c="${c}" style="background:#${c.toString(16).padStart(6, '0')};width:34px;height:28px"></button>`).join('')}</div>
      <p class="muted">You have ${fmtMoney(d.money)}.</p><div class="row"><button class="primary" id="hbuy" ${d.money < HELI_BUY ? 'disabled' : ''}>Buy for ${fmtMoney(HELI_BUY)}</button><button data-close>Not now</button></div>`, (root) => {
      let paint = cols[0];
      root.querySelectorAll('[data-c]').forEach((b) => b.addEventListener('click', () => { paint = +b.dataset.c; root.querySelectorAll('[data-c]').forEach((x) => x.classList.toggle('on', x === b)); }));
      root.querySelector('#hbuy').addEventListener('click', () => { G.ui.closeDialog(); this.buyHeli(B, paint); });
    });
  }
  // a bay with a plane standing in it right now (after a sale the rest keep their spots until you next come down)
  bayTaken(bay) { return this.planes.some((p) => !p.removed && dist(p.x, p.z, bay.x, bay.z) < 8); }
  sellValue(rec) { return rec.type === 'halcyon' ? HELI_BUY / 2 : PLANE_SELL[rec.type] || 30000; }
  bayMenu(B, pv) {
    const rec = pv.planeRec, n = this.sellValue(rec);
    G.ui.dialog(`<h2>🛩️ ${escapeHtml(pv.def.name)}</h2><p class="muted">Parked in your bay in the ${escapeHtml(B.name)} hangar.</p>
      <div class="row"><button class="primary" id="bfly">🛫 Fly it (plane lift ↑)</button><button id="bsell">💰 Sell for ${fmtMoney(n)}</button><button data-close>Not now</button></div>`, (root) => {
      root.querySelector('#bfly').addEventListener('click', () => { G.ui.closeDialog(); if (!pv.removed) this.planeRide(B, 1, pv); });
      root.querySelector('#bsell').addEventListener('click', () => { G.ui.closeDialog(); this.sellPlane(B, pv); });
    });
  }
  sellPlane(B, pv) { if (!pv.removed && !pv.driver) this.sellRec(B, pv.planeRec); }
  // sell one of yours by its record: from the hangar floor, or from the phone (even if it isn't standing in its bay)
  sellRec(B, rec) {
    const list = this.myPlanes(B), i = list.indexOf(rec);
    if (i < 0) return false;
    const o = this.outPlanes.get(rec);
    if (o && !o.removed && !o.destroyed) { G.ui.toast('🛩️ That one is out flying right now', 2500); return false; }
    const pv = this.planes.find((p) => p.planeRec === rec);
    if (pv && pv.driver) return false;
    const n = this.sellValue(rec), name = (VEH[rec.type] && VEH[rec.type].name) || 'plane';
    list.splice(i, 1); this.outPlanes.delete(rec);
    if (pv) { this.planes = this.planes.filter((p) => p !== pv); G.vehicles.remove(pv); }
    G.save.addMoney(n); if (G.qb) G.qb.log(n, 'Aircraft broker', name, 'in');
    G.save.dirty(); bus.emit('sound', 'cash');
    G.ui.toast(`💰 Sold the ${name} for ${fmtMoney(n)}. The bay's free`, 3000);
    return true;
  }
  buyHeli(B, paint) {
    const d = G.save.data, list = this.myPlanes(B), i = list.length, bay = B.inside.hangar.mine.find((b) => !this.bayTaken(b));
    if (!bay || d.money < HELI_BUY) { G.ui.toast(bay ? `You need ${fmtMoney(HELI_BUY)}` : 'No bay free'); return; }
    G.save.spend(HELI_BUY);
    if (G.qb) G.qb.log(HELI_BUY, 'Halcyon Aviation', 'Halcyon AH-4', 'out');
    const rec = { type: 'halcyon', paint };
    list.push(rec); G.save.dirty();
    const v = G.vehicles.spawn('halcyon', bay.x, bay.z, bay.yaw, paint);
    v.owned = true; v.keep = true; v.basePlane = true; v.planeRec = rec; v.planeBase = B.id;
    this.planes.push(v);
    bus.emit('sound', 'cash');
    G.ui.bigText('HALCYON AH-4', '#ffc21f', `Bay ${B.inside.hangar.mine.indexOf(bay) + 1} · ${B.name} hangar`);
    G.ui.toast('🚁 Take it up the plane lift, or have it delivered from the Zamazama Car app', 4000);
  }
  // a pilot flies one of your hangar helicopters out to you (Zamazama Car app)
  deliverHeli(id, i) {
    const B = this.list.find((b) => b.id === id), rec = B && this.myPlanes(B)[i];
    if (!rec || !G.offices) return;
    const o = this.outPlanes.get(rec);
    if (o && !o.removed && !o.destroyed) { G.ui.toast('🚁 That one\'s already out.', 2500); return; }
    if (this.at === B) { G.ui.toast('🚁 You\'re in the hangar with it. Take it up the plane lift.', 3000); return; }
    const before = G.offices.drop && G.offices.drop.v;
    G.offices.requestHeli(false, true, { type: rec.type, paint: rec.paint, rec, base: B.id, from: B.strip ? B.strip.pad : [B.x, B.z] });
    const D = G.offices.drop;
    if (D && D.v && D.v !== before) this.outPlanes.set(rec, D.v);
  }
  // full: pick one of yours to let go of
  swapMenu(B, v) {
    const list = this.myPlanes(B);
    G.ui.dialog(`<h2>🛩️ The hangar is full</h2><p class="muted">Two bays for your own planes, and both are taken. Let one go to make room for the ${escapeHtml(v.def.name)}:</p>
      <div class="pick-g">${list.map((r, i) => `<button class="pick-o" data-p="${i}"><b>${escapeHtml(VEH[r.type] ? VEH[r.type].name : r.type)}</b><small>Gone for good</small></button>`).join('')}</div>`, (root) => {
      root.querySelectorAll('[data-p]').forEach((b) => b.addEventListener('click', () => {
        const rec = list[+b.dataset.p];
        G.ui.closeDialog();
        if (!rec) return;
        list.splice(list.indexOf(rec), 1); this.outPlanes.delete(rec); G.save.dirty();
        this.planeRide(B, -1, v);
      }));
    }, true);
  }
  clearPlanes(keep) { for (const p of this.planes) if (p !== keep && !p.removed && p.driver !== G.player.char) G.vehicles.remove(p); this.planes = []; }
  // planes ride the same lift. From its stand (dir +1) a plane gets towed onto the platform first
  planeRide(B, dir, v) {
    const P = G.player, pc = P.char, I = this.ensure(B), st = B.strip;
    if (this.ride || !v) return;
    if (dir > 0) {
      G.ui.fade();
      if (pc.vehicle !== v) P.enterVehicle(v);
      v.x = I.lift[0]; v.z = I.lift[1]; v.yaw = st ? st.yaw : v.yaw;
    } else { v.x = B.x; v.z = B.z; }
    v.y = 0; v.vx = v.vz = v.vy = 0; v.speed = 0; v.pitch = v.roll = 0; v.thr = 0; if (v.vel) v.vel.set(0, 0, 0);
    if (v.q) v.q.setFromEuler(new THREE.Euler(0, v.yaw, 0, 'YXZ'));
    P.camYaw = v.yaw;
    this.begin(B, dir, v, dir > 0 ? this.inst : this.myInst(B));
  }
  // the ride is over: up top the taxi gate opens, down below the ground crew tows her to her stand
  landed(B, dir, v) {
    const P = G.player, pc = P.char;
    if (pc.vehicle !== v) return;
    if (dir > 0) { P.camYaw = v.yaw; G.ui.toast(v.kind === 'heli' ? `🚁 ${B.name}. Hold ▲ UP to lift off` : `🛩️ Straight ahead through the gate, that's your runway`, 3500); return; }
    const I = B.inside, bay = v.housePlane ? I.hangar.parks.find((p) => p.type === v.housePlane) : v.planeRec && v.planeBase === B.id ? I.hangar.mine[this.myPlanes(B).indexOf(v.planeRec)] : null;
    P.exitVehicle(false);
    if (!bay) return;
    G.ui.fade();
    v.x = bay.x; v.z = bay.z; v.y = 0; v.yaw = bay.yaw; v.vx = v.vz = 0; v.speed = 0; if (v.q) v.q.setFromEuler(new THREE.Euler(0, v.yaw, 0, 'YXZ'));
    const k = v.def.len / 2 + 2.4, x = bay.x + Math.sin(bay.yaw) * k, z = bay.z + Math.cos(bay.yaw) * k;
    P.spawnAt(x, z, bay.yaw + Math.PI); P.camYaw = bay.yaw + Math.PI;
    G.ui.toast(`🛩️ The ${v.def.name} is on its stand`, 2200);
  }

  // ---------------------------------------------- the people who work here, the light in each part of it
  staff(B, on) {
    for (const c of this.crew || []) G.npc.remove(c);
    this.crew = [];
    if (!on) return;
    const I = B.inside, put = (model, at, paint, paint2, hat, act) => {
      const c = new Character(model, at.x, at.z, at.yaw || 0);
      Object.assign(c, { paint, paint2, skin: [0.86, 0.64, 0.48], hat, keep: true, noCash: true, invulnerable: true, mission: true, friendly: true, y: Math.max(0, G.map.groundY(at.x, at.z)) });
      c.home = at.yaw || 0; c.act = act; G.npc.add(c); this.crew.push(c);
      return c;
    };
    put('cit02', I.desk, [0.95, 0.9, 0.86], [0.2, 0.16, 0.24], null, 'desk');
    put('cit04', I.guard, [0.12, 0.13, 0.18], [0.1, 0.1, 0.12], 'capb', 'guard');
    const m = I.bays[8], q = I.bays[9]; put('male', { x: (m.x + q.x) / 2, z: (m.z + q.z) / 2, yaw: m.yaw + Math.PI }, [0.9, 0.5, 0.15], [0.2, 0.24, 0.34], 'trucker', 'wrench');
    this.hello = 0;
  }
  live(dt) {
    const I = this.at.inside, pc = G.player.char, v = pc.vehicle, w = I.where(pc.x, pc.z), H = w === 'hangar';
    if (w !== I.area) { I.area = w; I.mood = MOODS[w]; }
    I.camMax = H ? (v ? (v.kind === 'plane' ? 17 : 11) : 7.5) : w === 'lob' ? 5 : w === 'plan' ? 5.2 : 3.6;
    I.parts.hangar.visible = pc.x - I.ox < 11; I.parts.rooms.visible = pc.x - I.ox > -40;
    for (const k of ['hangar', 'rooms']) for (const e of ['sign', 'glass']) if (I.parts[k][e]) I.parts[k][e].visible = I.parts[k].visible;
    for (const c of this.crew || []) {
      const d = dist(c.x, c.z, pc.x, pc.z), look = d < 6 ? Math.atan2(pc.x - c.x, pc.z - c.z) : c.home;
      c.pose.activity = d > 6 && c.act === 'desk' ? 'type' : null;
      c.yaw += Math.atan2(Math.sin(look - c.yaw), Math.cos(look - c.yaw)) * Math.min(1, dt * 4); c.vx = c.vz = 0; c.animate(dt);
      if (c.act === 'desk' && d < 5.5 && !(this.hello & 1)) { this.hello |= 1; G.ui.speech(c, this.mineHere() ? ['Welcome back, boss.', 'Morning, boss. Everything\'s quiet.', 'Good to see you. The planning room is ready.'][(Math.random() * 3) | 0] : `Welcome. ${this.inst.name} is expecting you.`); }
      if (c.act === 'guard' && d < 5 && !(this.hello & 2)) { this.hello |= 2; G.ui.speech(c, G.player.isGun() ? 'I\'ll pretend I didn\'t see that. Go on through.' : 'You\'re clean. Go on through.'); }
    }
  }
  // the receptionist's book: what's in the base, and what you could add
  frontDesk(B) {
    const mine = this.mineHere(), have = this.inst.ups, d = G.save.data;
    G.ui.dialog(`<h2>${escapeHtml(B.name)}</h2><p class="muted">${mine ? `Cars on the deck: ${this.stored(B).length} of ${CAP}.${have.includes('hangar') ? ` Your own aircraft: ${this.myPlanes(B).length} of ${MYPARK}.` : ''} You have ${fmtMoney(d.money)}.` : `You're ${escapeHtml(this.inst.name)}'s guest here.`}</p>
      <div class="pick-g">${UPGRADES.map((u) => `<button class="pick-o${have.includes(u.id) ? ' on' : ''}" data-u="${u.id}"${mine && !have.includes(u.id) ? '' : ' disabled'}><b>${escapeHtml(u.name)}</b><small>${have.includes(u.id) ? 'Installed' : mine ? fmtMoney(u.price) + '. ' + escapeHtml(u.desc) : 'Not installed'}</small></button>`).join('')}</div>`, (root) => {
      root.querySelectorAll('[data-u]').forEach((b) => b.addEventListener('click', () => { if (b.dataset.sure) { if (this.buyUp(B, b.dataset.u)) G.ui.closeDialog(); } else { b.dataset.sure = 1; b.querySelector('small').textContent = 'Click again to buy it'; } }));
    }, true);
  }
  buyUp(B, id) {
    const u = UPGRADES.find((x) => x.id === id), d = G.save.data; d.baseUps = d.baseUps || {}; const have = d.baseUps[B.id] || (d.baseUps[B.id] = []);
    if (!u || have.includes(id)) return false;
    if (!G.save.spend(u.price)) { G.ui.toast(`You need ${fmtMoney(u.price)}`); return false; }
    have.push(id); G.save.dirty(); bus.emit('sound', 'cash'); bus.emit('baseUpgrade', B.id, id);
    if (G.qb) G.qb.log(u.price, 'Dark Estates', `${u.name} · ${B.name}`, 'out');
    G.ui.toast(`${u.name} installed`, 2600);
    return true;
  }

  // ---------------------------------------------- Tunnel Access
  stops() {
    if (this._stops) return this._stops;
    const seen = new Set(), out = [];
    for (const [x, z] of STOPS) {
      const r = G.map.nearestRoad(x, z);
      if (!r || r.d > 60) continue;
      const e = r.edge, side = e.w / 2 + 1.6, sx = r.x - e.dz * side, sz = r.z + e.dx * side;
      const name = G.map.districtAt(sx, sz) || 'Miami';
      if (seen.has(name)) continue;
      seen.add(name);
      out.push({ name, x: sx, z: sz, yaw: Math.atan2(e.dx, e.dz) });
    }
    return (this._stops = out);
  }
  tunnelMenu(B) {
    const list = this.stops();
    G.ui.dialog(`<h2>🚇 Service tunnels</h2><p class="muted">The cart takes you to a maintenance hatch somewhere in the city. One way only: there's no way back down from there.</p>
      <div class="pick-g">${list.map((s, i) => `<button class="pick-o" data-t="${i}"><b>${escapeHtml(s.name)}</b><small>${(dist(B.x, B.z, s.x, s.z) / 1000).toFixed(1)} km from the base</small></button>`).join('')}</div>`, (root) => {
      root.querySelectorAll('[data-t]').forEach((b) => b.addEventListener('click', () => { G.ui.closeDialog(); this.tunnel(B, list[+b.dataset.t]); }));
    }, true);
  }
  tunnel(B, stop) {
    const P = G.player, pc = P.char, I = B.inside;
    if (!stop || this.trip || !I) return;
    this.trip = { B, stop, t0: G.t, faded: false };
    P.cinematic = true; P.activity = null; P.aiming = false;
    pc.vx = pc.vz = 0; pc.weapon = null;
    I.cart.visible = true;
    bus.emit('sound', 'elevator');
  }
  updateTrip(dt) {
    const T = this.trip, B = T.B, I = B.inside, P = G.player, pc = P.char, t = G.t - T.t0;
    const s = t < 0.6 ? 0 : Math.min(1, ((t - 0.6) / (TUN.T - 0.6)) ** 2), x = I.cartHome[0] + (I.tunnelEnd - 4 - I.cartHome[0]) * s;
    I.cart.position.set(x, 0, I.cartHome[1]); I.cart.rotation.y = 0; I.cart.updateMatrix();
    pc.x = x - 0.35; pc.z = I.cartHome[1]; pc.y = 0.95 - (pc.model_hipY || 0.9); pc.yaw = Math.PI / 2;
    pc.pose.state = 'sit'; pc.pose.sitBlend = 1; pc.pose.rootPitch = 0; pc.pose.rootRoll = 0;
    void dt;
    if (!T.faded && t > TUN.T - 0.5) { T.faded = true; G.ui.fade(); }
    if (t < TUN.T) return;
    this.trip = null;
    P.cinematic = false;
    pc.pose.state = 'stand'; pc.pose.sitBlend = 0;
    this.exitQuiet();
    P.spawnAt(T.stop.x, T.stop.z, T.stop.yaw);
    P.camYaw = T.stop.yaw;
    G.ui.bigText(T.stop.name.toUpperCase(), '#ffd23f', 'Out of a maintenance hatch');
    bus.emit('sound', 'door');
  }

  // ---------------------------------------------- the Drone Room
  launchDrone(B, s) {
    const P = G.player, pc = P.char;
    if (this.drone) return;
    P.spawnAt(s.x, s.z, s.yaw || 0);
    pc.pose.activity = 'type';
    P.cinematic = true;
    this.drone = new BaseDrone(B, () => { this.drone = null; P.cinematic = false; pc.pose.activity = null; G.ui.fade(); P.camYaw = s.yaw || 0; });
  }

  // the cameras that aren't the player's: the tunnel cart, the drone (runs after lateUpdate)
  camera(dt) {
    const cam = G.camera;
    if (this.drone) { this.drone.camera(dt); return; }
    if (this.trip) {
      const I = this.trip.B.inside, x = I.cart.position.x, z = I.cart.position.z, t = G.t - this.trip.t0;
      if (t < 0.8) cam.position.set(x - 4.5, 2.6, z - 3.2); else cam.position.set(x - 4.2, 2.1, z - 1.0);
      cam.lookAt(x + 3, 1.1, z);
      if (cam.fov !== 62) { cam.fov = 62; cam.updateProjectionMatrix(); }
      cam.updateMatrixWorld();
    }
  }
}
