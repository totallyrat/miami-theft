// Life on the piers (piers.js builds them): the people in the shops, folks with a rod or an ice cream, boats tied up at
// the berths, Solana Yachts, and your own boats: buy one, have it painted, call it to any pier or stretch of shore.
//   save.data.marina = { boats: { <type>: { paint, paid } } }
import * as THREE from './three.js';
import { G, bus, clamp, dist, rand, pick, fmtMoney, escapeHtml, angDiff } from './game.js';
import { MARINAS } from './bay.js';
import { STALLS, alongside, onIt } from './piers.js';
import { Character, randomPedLook } from './characters.js';
import { VEH, vehicleParts } from './vehicles.js';
import { GeoBuilder, F } from './models.js';
import { MAT } from './render.js';
import { rod } from './bridges.js';
import { DECKS } from './decks.js';
import { openStore } from './storebuy.js';
import { openClothes } from './clothes.js';

// what Solana Yachts has on the books
export const YACHTS = [
  { type: 'speedboat', price: 145000, len: '32 ft', cabins: 'Open', blurb: 'Two big outboards and nowhere to hide. The fastest thing in the bay.' },
  { type: 'bahia', price: 420000, len: '48 ft', cabins: '1 cabin', blurb: 'An Italian day boat: teak all round, a sunbed over the engines, a wet bar. Slips under every bridge but the Venetian.' },
  { type: 'azucena', price: 1650000, len: '72 ft', cabins: '3 cabins', blurb: 'A flybridge you can dance on, a saloon you can walk into, a swim step for getting in and out of the water.' },
  { type: 'leviathan', price: 5900000, len: '115 ft', cabins: '5 cabins', blurb: 'Three decks and a wheelhouse. Bring everybody. She needs deep water, a long pier and a good reason.' },
];
const yacht = (t) => YACHTS.find((y) => y.type === t), REPAINT = 25000;
const LINES = {
  bait: ['Snapper are in close this week.', 'Fresh shrimp, tied my own rigs.', 'Fish off the end. Everybody fishes the wrong side.'], ice: ['Try the guava. Trust me.', 'Two scoops is the minimum.', 'It melts fast out here, eat!'],
  surf: ['No waves in the bay, but you\'ll look great.', 'Those shades were made for you.', 'Everything\'s half salt anyway.'], dive: ['Wrecks are calling.', 'Breathe slow, stay long.', 'I check every tank myself.'],
  taco: ['Al pastor, just off the spit!', 'Hot or very hot?', 'Lime on everything.'], juice: ['Mango, passion fruit, a little ginger.', 'Pressed a minute ago.', 'Drink your breakfast!'],
  bar: ['What are we drinking?', 'Sunset\'s on the house. Drinks aren\'t.', 'Happy hour is every hour.'], broker: ['Step aboard any of ours, shoes optional.', 'She handles like a dream.', 'Financing? We take cash.'],
};
const PROMPT = { bait: ['🎣 Hook & Sinker: rods, spots, sell your catch'], ice: ['🍦 Frostbite Gelato', 'ice'], surf: ['🏄 Low Tide Surf: clothes and hats'], dive: ['🤿 Bay Dive Station: gear, wreck tips, sell your finds'], taco: ['🌮 Tacos El Muelle', 'taco'], juice: ['🥭 Jugos Tropicales', 'juice'], bar: ['🍹 The Salty Flamingo'], broker: ['⚓ Solana Yachts: talk to Inés'] };

// somebody standing about on a pier. Trouble sends them running for the street
class Loiter {
  constructor(c, s) { this.c = c; this.s = s; this.t = rand(0, 20); this.run = 0; }
  scare(x, z, t = 7) { if (this.s.keeper) { this.duck = 5; return; } this.run = Math.max(this.run, t); }
  update(dt) {
    const c = this.c, s = this.s, p = c.pose; if (c.dead) return; this.t += dt;
    if (p.state === 'ragdoll') { p.activity = null; c.knockT -= dt; c.physics(dt, 0, 0, 3); if (c.knockT <= 0) { p.state = 'stand'; p.fall = 0; this.scare(c.x, c.z, 9); } return; }
    if (this.run > 0) { // off the planks, then away
      this.run -= dt; p.activity = null; this.gone = true; const g = s.gate, out = Math.abs(c.z - g[1]) > 6 && (g[2] > 0 ? c.x > 150 : c.x < 650), tx = out ? c.x + (g[2] > 0 ? -4 : 4) : g[0], tz = g[1], dx = tx - c.x, dz = tz - c.z, l = Math.hypot(dx, dz) || 1; c.yaw += angDiff(Math.atan2(dx, dz), c.yaw) * Math.min(1, dt * 8); c.physics(dt, dx / l * 5.2, dz / l * 5.2, 10); return;
    }
    if (this.gone) { c.physics(dt, 0, 0, 10); return; }
    const pc = G.player.char, d = dist(pc.x, pc.z, s.x, s.z); let yaw = s.yaw;
    if (s.keeper) { if (this.duck > 0) { this.duck -= dt; p.activity = 'kneel'; } else p.activity = this.wave > 0 ? 'wave' : null; if (this.wave > 0) this.wave -= dt; if (d < 9) yaw = clamp(angDiff(Math.atan2(pc.x - s.x, pc.z - s.z), s.yaw), -0.9, 0.9) + s.yaw; }
    else { p.activity = s.act; p.actT = this.t; p.style = s.style || 0; if (s.act === 'fish') p.fishK = 0; }
    c.vx = c.vz = 0; c.x = s.x; c.z = s.z; c.y = s.y || 0; c.grounded = true; c.yaw += angDiff(yaw, c.yaw) * Math.min(1, dt * 3);
  }
}

// how far a boat reaches along x and z, and whether two of them would touch
const reach = (yaw, d) => { const s = Math.abs(Math.sin(yaw)), c = Math.abs(Math.cos(yaw)); return [(s * d.len + c * d.wid) / 2, (c * d.len + s * d.wid) / 2]; };
const overlap = (o, at, d, m) => { const [ax, az] = reach(o.yaw, o.def), [bx, bz] = reach(at.yaw, d); return Math.abs(o.x - at.x) < ax + bx + m && Math.abs(o.z - at.z) < az + bz + m; };

export class Marina {
  constructor(scene) {
    this.scene = scene; this.tick = 0; this.here = null; this.folk = []; this.keepers = new Map(); this.boats = new Map(); this.coming = null; this.photos = {};
    this.built = G.city.marinaBuilt || {};
    // the city's stalls join the map's shops: the list the prompts go through
    this.shops = MARINAS.flatMap((Q) => (this.built[Q.id] ? this.built[Q.id].stalls : []).map((s) => Object.assign({ Q }, s)));
    // which boat lies where: always the same ones, so friends see what you see
    this.berths = MARINAS.flatMap((Q) => { let n = 0; return Q.berths.map((B, i) => {
      const small = ['speedboat', 'sportfish', 'bahia', 'skiff', 'speedboat'], type = Q.id === 'bayside' && i === 2 ? 'bahia' : B.len >= 30 ? 'leviathan' : B.len >= 20 ? 'azucena' : B.len >= 15 ? 'bahia' : small[(i * 2 + Q.id.length) % 5], sale = Q.big && yacht(type) && !this.sold(Q, type, n), cols = VEH[type].cols;
      if (sale) (this.taken = this.taken || {})[Q.id + type] = 1; n++; return { id: Q.id + i, Q, type, sale: !!sale, paint: cols[(i * 3 + Q.id.length) % cols.length], at: alongside(Q, B, VEH[type].wid) };
    }); });
  }
  sold(Q, type) { return !!(this.taken && this.taken[Q.id + type]); }
  get d() { const s = G.save.data; if (!s.marina) s.marina = {}; const m = s.marina; if (!m.boats) m.boats = {}; return m; }

  // ------------------------------------------------------------ your boats
  fleet() {
    const d = G.save.data, out = [];
    for (const y of YACHTS) if (this.d.boats[y.type]) out.push({ key: 'm:' + y.type, type: y.type, name: VEH[y.type].name, paint: this.d.boats[y.type].paint, where: 'Solana Yachts, looked after' });
    if (d.sea && d.sea.boat) out.push({ key: 'keys', type: d.sea.boat.type, name: VEH[d.sea.boat.type].name, paint: d.sea.boat.paint, where: 'Reel Deal dock, Islamorada' });
    if (d.moray && d.moray.boat) out.push({ key: 'moray', type: 'speedboat', name: VEH.speedboat.name, paint: d.moray.boatPaint || 0x1d3f8a, where: 'The Moray\'s moon pool' });
    for (const b of out) { const v = this.live(b.key); if (v) { b.live = v; b.where = v.driver === G.player.char ? 'You\'re at the wheel' : `On the water, ${Math.round(dist(v.x, v.z, G.player.char.x, G.player.char.z))} m from you`; } }
    return out;
  }
  flag(key) { return key === 'keys' ? 'keysBoat' : key === 'moray' ? 'morayBoat' : 'mb_' + key.slice(2); }
  live(key) { return G.port.boatLive(this.flag(key)); }
  // the pier you're on or nearest to
  nearest(x, z) { let best = null, bd = 1e9; for (const Q of MARINAS) for (const r of Q.rects) { const d = Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.z0 - z, 0, z - r.z1)); if (d < bd) { bd = d; best = Q; } } return { Q: best, d: bd }; }
  // bring one of your boats: to this pier if you're at one, else to the nearest shore she fits. Returns what they say
  bring(key) {
    const P = G.player, pc = P.char, own = key.startsWith('m:') ? this.d.boats[key.slice(2)] : null, f = this.fleet().find((b) => b.key === key);
    if (!f) return 'That one isn\'t yours.';
    const v = f.live; if (v && (v.driver === pc || pc.deck && pc.deck.v === v)) return 'You\'re aboard her already.'; if (v && v.driver) return 'Somebody else is at her wheel right now.';
    if (this.coming || G.port.delivery) return 'One\'s already on her way. Watch the water.'; if (P.interior || G.homes.at) return 'Get down to the water first, then call.';
    if (key === 'moray' && G.moray && G.moray.inside()) return 'She\'s right here in the moon pool.';
    const def = VEH[f.type], near = this.nearest(pc.x, pc.z);
    if (near.d < 130) return this.dock(near.Q, f, def, v);
    const r = key === 'moray' && f.type === 'speedboat' ? G.port.bringBoat() : G.port.bringBoat({ type: f.type, paint: f.paint, flag: this.flag(key), marina: !!own }), msg = Array.isArray(r) ? r.join(' ') : r;
    if (G.port.delivery || this.live(key) !== v) return msg;
    G.minimap.setRoute(near.Q.gate[0], near.Q.gate[1], near.Q.name, true); return `There's no room for her here. Call again from ${near.Q.name}: it's on your map.`;
  }
  // she comes in along the pier under her own way, and the hand steps off
  dock(Q, f, def, old) {
    const B = Q.call[0], at = alongside(Q, B, def.wid), blockers = G.vehicles.list.filter((o) => o !== old && !o.removed && o.kind === 'boat' && overlap(o, at, def, 0.5));
    for (const o of blockers) { if (o.driver || o.remote || G.decks.on === o) return 'The visitors\' berth is taken. Move that boat first.'; } for (const o of blockers) G.vehicles.remove(o);
    if (old) G.vehicles.remove(old);
    const clear = (s) => { for (let q = 0; q <= 88; q += 4) for (const e of [-1, 1]) { const x = at.x + e * def.wid / 2, z = at.z - s * q; if (G.map.groundY(x, z, -1) > -1 || G.map.headroom(x, z) + 1.1 < (def.air || 2.6) + 0.15) return false; } return true; };
    const s = clear(1) ? 1 : clear(-1) ? -1 : 0, D = s ? 88 : 0, yaw = s < 0 ? Math.PI : 0;
    const v = G.vehicles.spawn(f.type, at.x, at.z - (s || 1) * D, yaw, f.paint), hand = new Character('cit05', v.x, v.z, yaw); Object.assign(v, { keep: true, owned: true, noEnter: true, [this.flag(f.key)]: true, marinaBoat: f.key.startsWith('m:') }); v.y = -1.1;
    Object.assign(hand, { keep: true, noCash: true, invulnerable: true, friendly: true, mission: true, paint: [0.95, 0.55, 0.1] }); hand.vehicle = v; v.driver = hand; G.npc.add(hand);
    const land = [at.x - Q.side * (def.wid / 2 + 1.7), at.z + clamp(def.len * 0.2, 0, 5)]; G.port.delivery = { v, hand, spot: { x: at.x, z: at.z, land }, t: 0, stage: 'coming' };
    this.coming = { v, x: at.x, z: at.z, s: s || 1, D, t: 0, T: D ? 15 : 0.2 }; G.minimap.setRoute(at.x - Q.side * (def.wid / 2 + 1.5), at.z, '🚤 Your boat'); bus.emit('horn', v);
    return `The ${def.name} is coming in to ${Q.name} now. She'll be alongside in a few seconds.`;
  }
  come(dt) {
    const C = this.coming, v = C.v; if (v.removed || v.destroyed) { this.coming = null; return; }
    C.t += dt; const u = Math.min(1, C.t / C.T), d = C.D * (1 - u) * (1 - u); v.x = C.x; v.z = C.z - C.s * d; v.vx = 0; v.vz = C.s * 2 * C.D * (1 - u) / C.T; v.yaw = C.s < 0 ? Math.PI : 0; v.yawRate = 0;
    if (u >= 1) { v.vz = 0; this.coming = null; G.port.boatHere(v); }
  }

  // ------------------------------------------------------------ every frame
  update(dt) {
    const P = G.player, pc = P.char; if (this.coming) this.come(dt);
    if ((this.tick -= dt) <= 0) { this.tick = 0.5; this.manage(pc, !!P.interior); }
    if (!this.here || P.interior || P.state !== 'alive' || G.uiOpen || pc.vehicle || pc.deck || (G.cutscene && G.cutscene.active) || G.sea.fish || G.sea.dive || pc.y > 2) return;
    for (const s of this.shops) {
      if (Math.abs(pc.x - s.x) > 9 || Math.abs(pc.z - s.z) > 9) continue; const c = Math.cos(s.yaw), n = Math.sin(s.yaw), dx = pc.x - s.x, dz = pc.z - s.z, lx = dx * c - dz * n, lz = dx * n + dz * c;
      if (Math.abs(lx) > (s.kind === 'broker' ? 2.6 : s.w / 2 + 0.2) || lz < (s.kind === 'broker' ? -1.6 : 0.5) || lz > (s.kind === 'broker' ? 1.6 : 2.7)) continue;
      const k = this.keepers.get(s.id); if (k && k.c.dead) { G.places.setPrompt(`${STALLS[s.kind].name.split(' ').map((w) => w[0] + w.slice(1).toLowerCase()).join(' ')}: nobody's serving`, null); return; }
      G.places.setPrompt(PROMPT[s.kind][0], () => this.shop(s)); return;
    }
    const call = this.built[this.here.id] && this.built[this.here.id].call;
    if (call && dist(pc.x, pc.z, call.x, call.z) < 1.8) G.places.setPrompt(this.fleet().length ? '🔔 Call one of your boats to this pier' : '🔔 Ring for your boat: you need to own one first', () => (this.fleet().length ? this.callUI() : this.broker()));
  }
  say(s, line) { const k = this.keepers.get(s.id); if (k && !k.c.dead && !k.c.removed && G.ui.speech) { k.c.brain.wave = 1.2; G.ui.speech(k.c, line); } }
  shop(s) {
    this.say(s, pick(LINES[s.kind])); const n = STALLS[s.kind].name, nice = n[0] + n.slice(1).toLowerCase().replace(/(^|[ &])\w/g, (m) => m.toUpperCase());
    if (s.kind === 'bait') G.sea.tackleShop('rods', { name: 'Hook & Sinker', where: s.Q.name, say: (l) => this.say(s, l), tabs: ['rods', 'spots', 'sell'] });
    else if (s.kind === 'dive') G.sea.diveShop('gear', { name: 'Bay Dive Station', where: s.Q.name, say: (l) => this.say(s, l) });
    else if (s.kind === 'surf') openClothes({ name: 'Low Tide Surf' }); else if (s.kind === 'bar') G.homes.openBar(); else if (s.kind === 'broker') this.broker(); else openStore({ sub: PROMPT[s.kind][1], name: nice });
  }

  // people and boats come and go with you
  manage(pc, inside) {
    let near = null; if (!inside && !G.sea.dive) { const n = this.nearest(pc.x, pc.z); if (n.d < 230) near = n.Q; }
    const Q = near, q = G.R.q, low = !G.R.ultra && q.draw < 260; this.here = Q;
    // the shops
    const on = new Set(); if (Q && this.nearest(pc.x, pc.z).d < 130) for (const s of this.shops) if (s.Q === Q) on.add(s.id);
    for (const s of this.shops) {
      const k = this.keepers.get(s.id), dead = k && (k.c.dead || k.c.removed);
      if (dead) { if (!k.back) k.back = Date.now() + 90e3; if (Date.now() > k.back) { if (!k.c.removed) G.npc.remove(k.c); this.keepers.delete(s.id); } } // somebody else takes over the shop after a while
      else if (on.has(s.id) && !k) { const c = new Character(STALLS[s.kind].look, s.kx, s.kz, s.yaw), br = s.kind === 'broker'; Object.assign(c, { keep: true, noCash: true, friendly: br, invulnerable: br }); c.brain = new Loiter(c, { x: s.kx, z: s.kz, yaw: s.yaw, keeper: true, gate: [s.Q.gate[0], s.Q.gate[1], s.Q.side] }); G.npc.add(c); this.keepers.set(s.id, { c }); }
      else if (!on.has(s.id) && k) { G.npc.remove(k.c); this.keepers.delete(s.id); }
    }
    // people
    const want = on.size ? Q.id : null; if (this.folkAt !== want) {
      for (const c of this.folk) if (!c.removed) G.npc.remove(c); this.folk = []; this.folkAt = want;
      if (want) { const all = (this.built[Q.id].spots || []).filter((s) => !s.rare); let n = 0; const max = low ? 4 : G.R.ultra ? 16 : 9;
        const rank = (s) => (s.act === 'fish' ? 0 : s.act === 'talk' || s.act === 'listen' ? 1 : s.act === 'sit' ? 3 : 2);
        for (const s of all.slice().sort((a, b) => rank(a) - rank(b))) { if (n >= max || s.act === 'sit' && Math.random() < 0.45) continue; const k = randomPedLook(), c = new Character(k.model, s.x, s.z, s.yaw); Object.assign(c, { paint: k.paint, paint2: k.paint2, skin: k.skin, hat: k.hat, keep: true }); c.brain = new Loiter(c, Object.assign({ gate: [Q.gate[0], Q.gate[1], Q.side], style: (n * 7) % 4 }, s)); G.npc.add(c); this.folk.push(c); n++; } }
    }
    // boats at the berths
    for (const b of this.berths) {
      let v = this.boats.get(b.id); const d = dist(pc.x, pc.z, b.at.x, b.at.z), show = !inside && d < (low ? 190 : 300) && !(low && !b.sale && b.id.charCodeAt(b.id.length - 1) % 2);
      if (v && (v.removed || v.destroyed || v.taken)) { if (d > 330 || inside) { this.boats.delete(b.id); } continue; }
      if (show && !v) {
        if (G.vehicles.list.some((o) => !o.removed && o.kind === 'boat' && overlap(o, b.at, VEH[b.type], 0.3))) continue;
        v = G.vehicles.spawn(b.type, b.at.x, b.at.z, b.at.yaw, b.paint); Object.assign(v, { static: true, keep: true, noSync: true, moored: b, forSale: b.sale }); v.y = -1.1; v.lines = this.moor(b, v); this.boats.set(b.id, v);
      } else if (!show && v && d > (low ? 210 : 330) && !(pc.deck && pc.deck.v === v)) { this.untie(v); G.vehicles.remove(v); this.boats.delete(b.id); }
    }
  }
  // two lines from the boat to the cleats
  moor(b, v) {
    const B = new GeoBuilder(), Q = b.Q, L = v.def.len, w = v.def.wid / 2, ew = Math.abs(Math.sin(b.at.yaw)) > 0.7, side = ew ? (onIt(Q, b.at.x, b.at.z + w + 1) ? 1 : -1) : (onIt(Q, b.at.x + w + 1, b.at.z) ? 1 : -1), h = clamp(L * 0.045, 0.6, 1.5) - 1.1;
    for (const e of [-1, 1]) { const a = e * L * 0.36, p = ew ? [b.at.x + a, h + 0.35, b.at.z + side * w * 0.86] : [b.at.x + side * w * 0.86, h + 0.35, b.at.z + a], g = e * (L * 0.36 + 1.6), q = ew ? [b.at.x + g, 0.09, b.at.z + side * (w + 0.75)] : [b.at.x + side * (w + 0.75), 0.09, b.at.z + g]; let o = p; for (let i = 1; i <= 6; i++) { const t = i / 6, n = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t - Math.sin(t * Math.PI) * 0.12, p[2] + (q[2] - p[2]) * t]; rod(B, o, n, 0.034, 0xf2ead8, F.CLOTH); o = n; } if (onIt(Q, q[0], q[2])) { B.cyl(q[0], 0.01, q[2], 0.05, 0.1, 8, 0xaab0b5, F.METAL); B.cyl(q[0], 0.012, q[2], 0.15, 0.05, 12, 0xf2ead8, F.CLOTH); } }
    if (b.sale) { const x = ew ? b.at.x : b.at.x + side * (w + 1.0), z = ew ? b.at.z + side * (w + 1.0) : b.at.z, a = ew ? (side > 0 ? 0 : Math.PI) : side > 0 ? Math.PI / 2 : -Math.PI / 2; B.push(new THREE.Matrix4().makeTranslation(x, 0, z).multiply(new THREE.Matrix4().makeRotationY(a))); for (const f of [1, -1]) { B.push(new THREE.Matrix4().makeRotationX(f * 0.24)); B.boxMM(-0.34, 0, f * 0.24 - 0.015, 0.34, 0.95, f * 0.24 + 0.015, 0x16283c, F.WOOD); B.pop(); } B.boxMM(-0.3, 0.36, 0.13, 0.3, 0.82, 0.16, 0xf6f3ec); B.boxMM(-0.24, 0.7, 0.161, 0.24, 0.74, 0.166, 0x16283c); B.boxMM(-0.24, 0.56, 0.161, 0.1, 0.59, 0.166, 0xd8b35a); B.boxMM(-0.24, 0.47, 0.161, 0.18, 0.5, 0.166, 0x8a9096); B.pop(); }
    const m = new THREE.Mesh(B.build(), MAT.lite); this.scene.add(m); return m;
  }
  untie(v) { if (v.lines) { this.scene.remove(v.lines); v.lines.geometry.dispose(); v.lines = null; } }
  // somebody takes the wheel of a moored boat: for sale = talk to Inés; anybody else's = you're stealing it
  helm(v) {
    if (v.forSale) { this.broker(v.type); return false; }
    v.static = false; v.taken = true; v.moored = null; v.noSync = false; this.untie(v); setTimeout(() => { G.police.crime('carjack', v.x, v.z); G.ui.toast(`🚤 You cast off in somebody's ${v.def.name}`, 2600); }, 50); return true;
  }

  // ------------------------------------------------------------ Solana Yachts
  // a side-on picture of a boat in the paint you picked (drawn once, by the game's own renderer)
  photo(type, paint) {
    const id = type + paint; if (this.photos[id]) return this.photos[id];
    try {
      const W = 600, H = 250, r = G.R.r, rt = new THREE.WebGLRenderTarget(W, H, { samples: 4 }), sc = new THREE.Scene(), def = VEH[type], L = def.len, top = Math.max(2.2, (def.air || 2.6) * 0.98), cam = new THREE.PerspectiveCamera(16, W / H, 0.5, 400), parts = vehicleParts(type, paint);
      sc.add(new THREE.HemisphereLight(0xffffff, 0xb9a890, 2.4)); const sun = new THREE.DirectionalLight(0xfff1dc, 2.6); sun.position.set(6, 9, 7); sc.add(sun); for (const m of parts) sc.add(m);
      const D = Math.max(L * 1.13 / (2 * Math.tan(8 * Math.PI / 180) * (W / H)), top * 1.5 / (2 * Math.tan(8 * Math.PI / 180))) + def.wid; cam.position.set(D * 0.93, top * 0.62 + D * 0.07, D * 0.36); cam.lookAt(0, top * 0.42, 0);
      const was = r.getRenderTarget(), ac = r.autoClear, cc = new THREE.Color(), ca = r.getClearAlpha(); r.getClearColor(cc); r.autoClear = false; r.setRenderTarget(rt); r.setClearColor(0x000000, 0); r.clear(true, true, true); r.render(sc, cam);
      const buf = new Uint8Array(W * H * 4); r.readRenderTargetPixels(rt, 0, 0, W, H, buf); r.setRenderTarget(was); r.autoClear = ac; r.setClearColor(cc, ca); rt.dispose();
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const cx = cv.getContext('2d'), im = cx.createImageData(W, H), lut = new Uint8ClampedArray(256); for (let i = 0; i < 256; i++) lut[i] = 255 * Math.pow(i / 255, 1 / 2.2);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const a = ((H - 1 - y) * W + x) * 4, o = (y * W + x) * 4; im.data[o] = lut[buf[a]]; im.data[o + 1] = lut[buf[a + 1]]; im.data[o + 2] = lut[buf[a + 2]]; im.data[o + 3] = buf[a + 3]; }
      cx.putImageData(im, 0, 0); for (const m of parts) { m.geometry.dispose(); m.material.dispose(); } return (this.photos[id] = cv.toDataURL('image/png'));
    } catch (e) { console.warn('boat photo', e); return (this.photos[id] = ''); }
  }
  broker(pickType) {
    const d = G.save.data, own = this.d.boats; this.pick = pickType || this.pick || 'bahia'; const Y = yacht(this.pick) || YACHTS[1], V = VEH[Y.type], mine = own[Y.type], col = this.col && this.col.t === Y.type ? this.col.c : mine ? mine.paint : V.cols[0], D = DECKS[Y.type];
    const spec = [['Length', Y.len], ['Top speed', `${Math.round(V.max * 1.94)} knots`], ['Below deck', Y.cabins], ['Fish box', `${(D && D.cooler) || 10} fish`]], sees = this.berths.find((b) => b.sale && b.type === Y.type && (!this.here || b.Q === this.here)) || this.berths.find((b) => b.sale && b.type === Y.type);
    G.ui.dialog(`<div class="yb"><header><div><h2>Solana Yachts</h2><small>Flamingo Pier · Sunset Harbour</small></div><b>${fmtMoney(d.money)}</b></header>
      <nav>${YACHTS.map((y) => `<button data-t="${y.type}" class="${y === Y ? 'on' : ''}">${escapeHtml(VEH[y.type].name)}<small>${own[y.type] ? 'Yours' : fmtMoney(y.price)}</small></button>`).join('')}</nav>
      <div class="yb-pic"><img src="${this.photo(Y.type, col)}" alt="${escapeHtml(V.name)}"></div>
      <div class="yb-info"><div><h3>${escapeHtml(V.name)}</h3><p>${escapeHtml(Y.blurb)}</p></div><dl>${spec.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl></div>
      <div class="yb-cols"><span>Hull colour</span>${V.cols.map((c) => `<button data-c="${c}" class="${c === col ? 'on' : ''}" style="background:#${c.toString(16).padStart(6, '0')}" aria-label="Colour"></button>`).join('')}</div>
      <footer>${mine ? `<button class="primary" data-a="bring">Bring her round</button>${col !== mine.paint ? `<button data-a="paint" ${d.money < REPAINT ? 'disabled' : ''}>Repaint for ${fmtMoney(REPAINT)}</button>` : ''}<button data-a="sell">Sell her back for ${fmtMoney(Math.round(Y.price * 0.6))}</button>` : `<button class="primary" data-a="buy" ${d.money < Y.price ? 'disabled' : ''}>${d.money < Y.price ? `${fmtMoney(Y.price - d.money)} short` : `Buy her for ${fmtMoney(Y.price)}`}</button>${sees ? '<button data-a="see">Walk aboard first</button>' : ''}`}</footer></div>`, (root) => {
      root.querySelectorAll('[data-t]').forEach((b) => b.addEventListener('click', () => { this.col = null; bus.emit('sound', 'ui'); this.broker(b.dataset.t); }));
      root.querySelectorAll('[data-c]').forEach((b) => b.addEventListener('click', () => { this.col = { t: Y.type, c: +b.dataset.c }; this.broker(Y.type); }));
      root.querySelectorAll('[data-a]').forEach((b) => b.addEventListener('click', () => {
        const a = b.dataset.a;
        if (a === 'see') { G.ui.closeDialog(); G.minimap.setRoute(sees.at.x, sees.at.z, `${V.name}, for sale`); G.ui.toast(`⚓ The ${V.name} is tied up at ${sees.Q.name}. Step aboard and look around`, 4200); }
        else if (a === 'buy') this.buy(Y, col); else if (a === 'bring') { G.ui.closeDialog(); G.ui.toast(this.bring('m:' + Y.type), 4200); }
        else if (a === 'paint') { if (G.save.spend(REPAINT)) { mine.paint = col; const v = this.live('m:' + Y.type); if (v) v.paint = col; if (G.qb) G.qb.log(REPAINT, 'Solana Yachts', 'Repaint', 'out'); bus.emit('sound', 'spray'); G.save.dirty(); this.broker(Y.type); } }
        else if (a === 'sell') { if (!this.sure) { this.sure = true; b.textContent = 'Sure? Tap again'; setTimeout(() => { this.sure = false; }, 3500); return; } this.sure = false; const v = this.live('m:' + Y.type); if (v && (v.driver || G.decks.on === v)) { G.ui.toast('Bring her in and step off first'); return; } if (v) G.vehicles.remove(v); const n = Math.round(Y.price * 0.6); delete own[Y.type]; G.save.addMoney(n); G.ui.moneyPop(n); if (G.qb) G.qb.log(n, 'Solana Yachts', V.name, 'in'); bus.emit('sound', 'cash'); G.save.dirty(); this.broker(Y.type); }
      }));
    }, true);
  }
  buy(Y, col) {
    const V = VEH[Y.type]; if (this.d.boats[Y.type]) return; if (!G.save.spend(Y.price)) { G.ui.toast(`You need ${fmtMoney(Y.price)}`); return; }
    this.d.boats[Y.type] = { paint: col, paid: Y.price }; if (G.qb) G.qb.log(Y.price, 'Solana Yachts', V.name, 'out'); bus.emit('sound', 'cash'); G.save.dirty(); G.ui.closeDialog(); G.ui.bigText(V.name.toUpperCase(), '#29f0ff', 'She\'s yours');
    const s = this.shops.find((q) => q.kind === 'broker' && q.Q === this.here); if (s) this.say(s, 'Congratulations. She\'s coming round to the end of the pier.'); setTimeout(() => { const m = this.bring('m:' + Y.type); G.ui.toast(m, 4600); }, 1600);
  }
  // for the phone (phoneapps.js): what the broker has that you don't, and where his nearest desk is; the piers by distance
  forSale() { const pc = G.player.char, s = this.shops.filter((q) => q.kind === 'broker').sort((a, b) => dist(pc.x, pc.z, a.x, a.z) - dist(pc.x, pc.z, b.x, b.z))[0]; return s ? YACHTS.filter((y) => !this.d.boats[y.type]).map((y) => ({ type: y.type, len: y.len, price: y.price, x: s.x, z: s.z })) : []; }
  piers() { const pc = G.player.char; return MARINAS.map((Q) => ({ name: Q.name, what: Q.big ? 'Shops and yachts' : 'Bait and food', x: Q.gate[0], z: Q.gate[1], d: dist(pc.x, pc.z, Q.at[0], Q.at[1]) })).sort((a, b) => a.d - b.d); }
  // the bell on the pier
  callUI() {
    const f = this.fleet(); G.ui.dialog(`<div class="yb"><header><div><h2>Call a boat</h2><small>${escapeHtml(this.here ? this.here.name : '')}</small></div></header><div class="yb-list">${f.map((b) => `<div><img src="${this.photo(b.type, b.paint)}" alt=""><span><b>${escapeHtml(b.name)}</b><small>${escapeHtml(b.where)}</small></span><button class="primary" data-k="${b.key}">Bring her in</button></div>`).join('')}</div></div>`, (root) => root.querySelectorAll('[data-k]').forEach((b) => b.addEventListener('click', () => { G.ui.closeDialog(); G.ui.toast(this.bring(b.dataset.k), 4200); })), true);
  }
  pins() { return MARINAS.map((Q) => ({ key: 'pier:' + Q.id, sub: 'piers', name: Q.name, label: Q.big ? 'Shops, Solana Yachts, boat calling' : 'Bait shop, food, boat calling', x: Q.at[0], z: Q.at[1], gx: Q.gate[0], gz: Q.gate[1] })); }
}
