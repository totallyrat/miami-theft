// Getting hit. What a shot does depends on who takes it and where:
//  * anybody off the street goes down on the first one, wherever it lands. They come round and get up again, slowly
//  * people who came to fight go down at once from a hit to the head or the legs. Anywhere else they stagger, and it takes
//    two to four before they drop. Down isn't out: some stay down, the others get back on their feet
//  * the big names (hundreds of health) only flinch
// npc.js asks holds() before anybody's own brain gets a turn: as long as you're down, getting up, staggering, in shock or in
// a fist fight (fists.js) you have other things on your mind. All of it is made of poses everybody online already sees.
import { G, bus, clamp, rand, angDiff, pick } from './game.js';

const WEIGHT = { pistol: 1, rifle: 1, smg: 0.7, shotgun: 0.3, turret: 4 }; // how much of a shot one hit counts for (a shotgun: per pellet)
const LEG = 0.8, WIDE = 0.24;           // below this it's a leg; further than this from the middle it's a shoulder or an arm
const SHOCK = 3;                        // punched off the street: this long before their legs remember how to run
const HELP = ['Help! Somebody!', 'Okay! Okay!', 'What did I do?!', 'Please, just go!', 'Stop! Stop it!'], UPS = ['Ow... ow ow ow', 'I need to get out of here', 'My leg...', 'Is it over?'];

// which part of them a hit landed on: y up from their feet, off = how far beside their middle
export function zoneOf(c, y, off = 0) {
  if (c.vehicle || c.pose.state !== 'stand') return 'body';
  const low = (c.pose.sneak || 0) * 0.42, h = y - c.y + low;
  if (h > 1.52) return off < WIDE ? 'head' : 'arm';
  if (h < LEG) return 'legs';
  return off > WIDE ? 'arm' : 'body';
}

export class Hurt {
  of(c) { return c.hz || (c.hz = { n: 0, nT: 0, need: this.need(c), stag: 0, shock: 0, rise: 1.6, shot: 0, spared: false, tough: c.health > 160 && !c.isCop, hits: 0, downs: 0, thud: 0, sore: 0 }); }
  need(c) { return Math.min(4, 2 + Math.floor(Math.random() * 2.3) + ((c.armor || 0) > 30 || c.health > 130 ? 1 : 0)); }
  // somebody off the street, or somebody who came for a fight?
  civ(c) { return !(c.hostile || c.isCop || c.guard || c.mission || c.secGuard || c.gang || c.gun || c.weapon || c.racer); }
  // the body needs a floor it knows: not on boats, towers or in the water
  canFall(c) { return !!G.ragdolls && !c.vehicle && !c.deck && !c.onDeck && !c.swimming && !c.choked && !c.racer && G.ragdolls.fits(c); }

  // ------------------------------------------------------------ what a hit costs (before it's taken off their health)
  before(c, dmg, from, kind, zone) {
    if (c.vehicle || c.dead || kind === 'car' || kind === 'explosion') return dmg;
    const H = this.of(c), lying = c.pose.state === 'ragdoll';
    if (c.hush === 2) return c.health + (c.armor || 0) + 10; // (a suppressor, and no idea you were there: attachkit.js)
    if (kind === 'fist') return G.fists.before(c, dmg, from, zone);
    if (zone === 'legs') dmg *= 0.7;
    if (this.civ(c) && !lying && this.canFall(c)) { // the first shot puts them on the ground and that's all it does
      if (!H.shot || G.t - H.shot < 0.12) { H.shot = H.shot || G.t; return Math.min(dmg, Math.max(0, c.health - 14)); }
      return dmg;
    }
    if (lying) return dmg * 1.4;
    // this would be it. Now and then they only go down, and there's a bit of fight left in them
    if (!H.tough && !H.spared && !(c.armor > 0) && c.health - dmg <= 0 && this.canFall(c) && Math.random() < 0.38) { H.spared = H.fall = true; return Math.max(0, c.health - rand(20, 38)); }
    return dmg;
  }
  // ------------------------------------------------------------ and what it does to them
  after(c, dmg, from, kind, zone, dx, dz) {
    if (c.dead || c.vehicle) return;
    const H = this.of(c), P = c.pose; H.from = from;
    if (kind === 'car' || kind === 'explosion') { H.rise = this.civ(c) ? 2.6 : 1.8; H.stag = H.shock = 0; return; }
    if (kind === 'fist') { G.fists.took(c, from, zone, dx, dz); return; }
    if (P.state === 'ragdoll') { if (c.rag) G.ragdolls.kick(c, [dx * 1.3, 0.5, dz * 1.3], 'upper'); c.knockT = Math.max(c.knockT, 1) + 0.5; return; }
    const fall = this.canFall(c), force = kind === 'shotgun' ? 3.6 : kind === 'rifle' || kind === 'turret' ? 3.1 : 2.3;
    if (this.civ(c)) {
      if (fall) this.down(c, dx, dz, zone, force, rand(3.4, 5.2), rand(2.6, 3.2)); else this.stagger(c, zone, dx, dz, 0.6);
      H.sore = Math.max(H.sore, zone === 'legs' ? 14 : 9); H.lame = zone === 'legs'; return;
    }
    if (G.t - H.nT > 7) H.n = 0;        // (they've had time to catch their breath)
    H.nT = G.t; H.n += kind === 'shotgun' && dmg > 45 ? 2 : WEIGHT[kind] || 1; // (a slug isn't a pellet)
    const crit = zone === 'head' || zone === 'legs' || H.fall; H.fall = false;
    if (fall && !H.tough && (crit || H.n >= H.need)) {
      this.down(c, dx, dz, zone, force, rand(2.3, 3.7), rand(1.4, 1.9)); if (zone === 'legs') { H.sore = 8; H.lame = true; } else H.sore = Math.max(H.sore, 3);
    } else if (!(H.tough && G.t < (H.calm || 0))) { this.stagger(c, zone, dx, dz, H.tough ? 0.22 : 0.42); H.calm = G.t + 1.4; }
  }

  // off their feet. zone: where it landed, so the body folds the right way. lie: how long they stay there, rise: how long
  // it takes them to get up
  down(c, dx, dz, zone, force, lie, rise, up = 0.8) {
    const H = this.of(c), P = c.pose;
    P.state = 'ragdoll'; P.fall = 0; P.getup = 0; P.fallDir = Math.random() < 0.5 ? 1 : -1; P.activity = null; P.handsUp = P.aim = false; P.pun = P.hit = P.dodge = 0; P.guardTo = P.cowerTo = 0;
    c.knockT = lie; H.rise = rise; H.stag = H.shock = 0; H.n = H.hits = 0; H.need = this.need(c); H.downs++; H.thud = 0.42; H.turn = rand(0.9, 1.6);
    if (G.ragdolls) G.ragdolls.start(c, [dx * force, up, dz * force], zone === 'head' ? 'head' : zone === 'legs' ? 'legs' : 'upper');
    bus.emit('sound', 'grunt', c.x, c.z); bus.emit('npcDown', c, H.from);
  }
  // still standing, but it shows: the part that was hit gives, they step back and their gun drops for a moment
  stagger(c, zone, dx, dz, secs) {
    const H = this.of(c), P = c.pose; this.flinch(c, zone, dx, dz); H.stag = Math.max(H.stag, secs); P.aim = false; P.activity = null;
    if (this.canFall(c)) { c.vx += dx * 1.9; c.vz += dz * 1.9; }
    if (Math.random() < 0.5) bus.emit('sound', 'grunt', c.x, c.z);
  }
  flinch(c, zone, dx, dz, k = 1) {
    const P = c.pose, s = Math.sin(c.yaw), q = Math.cos(c.yaw);
    P.hit = k; P.hitZ = zone === 'head' ? 1 : zone === 'arm' ? 2 : zone === 'legs' ? 3 : 0; P.hitF = clamp(-(dx * s + dz * q), -1, 1); P.hitS = clamp(dx * q - dz * s, -1, 1) || (Math.random() < 0.5 ? 0.3 : -0.3);
  }
  // punched out of nowhere: hands up, wobbly, and no way they're running yet
  shock(c, from) { const H = this.of(c); if (!(H.shock > 0) && Math.random() < 0.6) G.ui.speech(c, pick(HELP)); H.shock = SHOCK; H.from = from; }

  // ------------------------------------------------------------ every frame, before their own brain: true if it has to wait
  holds(c, dt) {
    const P = c.pose, H = c.hz;
    if (c.dead || c.vehicle || c.choked || c.racer) return false;
    if (P.state === 'ragdoll') {
      c.knockT -= dt; c.physics(dt, 0, 0, 3);
      if (H) { if (H.thud > 0 && (H.thud -= dt) <= 0) bus.emit('sound', 'thud', c.x, c.z); if (c.rag && c.knockT > 0.5 && (H.turn = (H.turn || 1) - dt) <= 0) { H.turn = rand(0.7, 1.5); G.ragdolls.stir(c); } } // (they're awake: you can tell from the ones who aren't)
      if (c.knockT <= 0) this.rise(c);
      return true;
    }
    if (P.getup > 0.03) { c.physics(dt, 0, 0, 10); return true; }
    if (!H) return false;
    if (c.invulnerable) { this.clear(c); return false; } // (a scene has them now)
    if (H.up) { H.up = false; this.awake(c); }
    if (H.sore > 0) { H.sore -= dt; P.soreTo = H.sore > 0 ? 1 : 0; P.lame = !!H.lame; c.slow = H.sore > 0 ? (H.lame ? 0.45 : 0.62) : 1; if (H.sore <= 0) H.lame = false; }
    if (H.stag > 0) { H.stag -= dt; P.aim = false; c.physics(dt, 0, 0, 5); return true; }
    if (H.shock > 0) { this.stunned(c, H, dt); return true; }
    return G.fists.drives(c, dt);
  }
  stunned(c, H, dt) {
    const P = c.pose, f = H.from || G.player.char; H.shock -= dt; P.cowerTo = 1; P.activity = null; P.handsUp = false; P.aim = false;
    const dx = c.x - f.x, dz = c.z - f.z, d = Math.hypot(dx, dz) || 1, back = d < 1.9 ? 0.75 : 0; // a shuffle back, eyes on you
    const slip = P.dodge > 0 ? (P.dodgeS || 0) * 2.4 : 0; c.physics(dt, dx / d * back - dz / d * slip, dz / d * back + dx / d * slip, 8);
    c.yaw += angDiff(Math.atan2(-dx, -dz), c.yaw) * Math.min(1, dt * 6);
    if (H.shock <= 0) { P.cowerTo = 0; if (H.brave) G.fists.brawl(c, f); else this.flee(c); }
  }
  flee(c) { const H = c.hz, b = c.brain, f = (H && H.from) || G.player.char; if (b && b.scare) b.scare(f.x, f.z, 11); else if (b && b.scared !== undefined) b.scared = 5; if (Math.random() < 0.4) bus.emit('pedScream', c); }
  rise(c) {
    const P = c.pose, H = this.of(c); P.state = 'stand'; P.fall = 0; P.getRate = 1 / H.rise; H.up = true;
    if (c.rag) G.ragdolls.stop(c, true); else P.getup = 1;
  }
  // back on their feet
  awake(c) {
    const H = c.hz; c.vx = c.vz = 0; H.stag = 0;
    if (c.brawl) return;
    if (this.civ(c) || !c.hostile && c.brain && c.brain.scare) { if (H.from && Math.random() < 0.35) G.ui.speech(c, pick(UPS)); this.flee(c); }
  }
  clear(c) { const P = c.pose; c.hz = null; c.brawl = null; c.slow = 1; P.soreTo = P.cowerTo = P.guardTo = 0; }
}
