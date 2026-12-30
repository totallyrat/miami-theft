// Shops, banks, garages, dealerships, spray shops and pickups.
import * as THREE from './three.js';
import { G, clamp, rand, pick, chance, angDiff, dist, dist2, bus, fmtMoney } from './game.js';
import { Character } from './characters.js';
import { GeoBuilder, F } from './models.js';
import { MAT } from './render.js';
import { poiToWorld } from './map.js';
import { VEH } from './vehicles.js';
import { WEAPONS } from './weapons.js';
import { Jewelers } from './jewelers.js';
import { canBuy, openStore } from './storebuy.js';

const SHOP_LOOT = { sunny: [300, 700], liquor: [400, 900], gas: [350, 800], pharm: [500, 1100], ammo: [700, 1400], jewel: [2500, 5000],
  donut: [250, 600], cell: [600, 1300], bodega: [300, 700], cigar: [500, 1000], pawn: [1200, 2600], tees: [300, 650], surf: [400, 900], vape: [350, 800], pizza: [250, 550], cafe2: [200, 500], suits: [900, 1900], denim: [400, 900], sport: [500, 1100], boutique: [700, 1500], thrift: [200, 450] };
const SHOP_SHIRT = { sunny: [1, 0.75, 0.1], liquor: [0.7, 0.15, 0.2], gas: [0.1, 0.65, 0.3], pharm: [0.95, 0.95, 0.95], ammo: [0.35, 0.4, 0.25], jewel: [0.1, 0.1, 0.12], bank: [0.2, 0.3, 0.6],
  donut: [1, 0.55, 0.75], cell: [0.15, 0.4, 1], bodega: [0.85, 0.15, 0.15], cigar: [0.4, 0.25, 0.15], pawn: [0.12, 0.12, 0.12], tees: [0.2, 0.8, 0.8], surf: [0, 0.65, 0.65], vape: [0.5, 0.3, 0.9], pizza: [0.85, 0.2, 0.2], cafe2: [0.45, 0.3, 0.2], qbank: [0.06, 0.7, 0.35], suits: [0.12, 0.12, 0.16], denim: [0.25, 0.36, 0.55], sport: [1, 0.25, 0.5], boutique: [0.95, 0.63, 0.48], thrift: [0.45, 0.5, 0.25] };
const COOLDOWN = 240;

const frame = (p) => ({ cx: p.shopCx !== undefined ? p.shopCx : p.cx, cz: p.shopCz !== undefined ? p.shopCz : p.cz, yaw: p.yaw });

// ---------------------------------------------------------------- cashier / guard brains
class CashierBrain {
  constructor(char, place) { this.char = char; this.place = place; this.scared = 0; this.fightT = 0; this.fireCd = 0.8; }
  onHurt(from) { this.place.alarm = true; }
  update(dt) {
    const c = this.char, pl = this.place;
    if (c.dead) return;
    c.vx = c.vz = 0;
    c.pose.handsUp = this.scared > 0;
    this.scared -= dt;
    // AmmoStation clerks keep a shotgun under the counter
    if (pl.sub === 'ammo' && pl.robbing && pl.aimedT < -1.2) {
      const pc = G.player.char;
      c.pose.handsUp = false; c.pose.aim = true; c.pose.twoHand = true; c.weapon = 'shotgun';
      c.yaw += angDiff(Math.atan2(pc.x - c.x, pc.z - c.z), c.yaw) * Math.min(1, dt * 6);
      this.fireCd -= dt;
      if (this.fireCd <= 0 && dist(c.x, c.z, pc.x, pc.z) < 25) {
        this.fireCd = 1.1;
        const ox = c.x, oy = c.y + 1.45, oz = c.z;
        const dx = pc.x - ox, dy = pc.y + 1.1 - oy, dz = pc.z - oz, l = Math.hypot(dx, dy, dz);
        G.weapons.fire(c, 'shotgun', ox + dx / l * 0.6, oy, oz + dz / l * 0.6, dx / l, dy / l, dz / l, { dmgMul: 0.45 });
      }
    } else { c.pose.aim = false; c.yaw += angDiff(pl.faceYaw, c.yaw) * Math.min(1, dt * 3); }
  }
}

class GuardBrain {
  constructor(char, bank) { this.char = char; this.bank = bank; this.fireCd = 1; }
  onHurt() { this.bank.alarm = true; }
  update(dt) {
    const c = this.char, b = this.bank, pc = G.player.char;
    if (c.dead) return;
    if (!b.alarm || G.player.state !== 'alive') { c.physics(dt, 0, 0); c.pose.aim = false; c.weapon = null; return; }
    c.weapon = 'pistol';
    const dx = pc.x - c.x, dz = pc.z - c.z, d = Math.hypot(dx, dz);
    c.yaw += angDiff(Math.atan2(dx, dz), c.yaw) * Math.min(1, dt * 8);
    c.pose.aim = true;
    c.physics(dt, d > 9 ? dx / d * 3 : 0, d > 9 ? dz / d * 3 : 0);
    this.fireCd -= dt;
    if (this.fireCd <= 0 && d < 40) {
      this.fireCd = rand(0.5, 1.1);
      const ox = c.x, oy = c.y + 1.45, oz = c.z;
      const ex = pc.x + rand(-1, 1), ey = pc.y + 1.1, ez = pc.z + rand(-1, 1);
      const l = Math.hypot(ex - ox, ey - oy, ez - oz);
      G.weapons.fire(c, 'pistol', ox + (ex - ox) / l * 0.6, oy, oz + (ez - oz) / l * 0.6, (ex - ox) / l, (ey - oy) / l, (ez - oz) / l, { dmgMul: 0.5 });
    }
  }
}

export class Places {
  constructor(map, scene) {
    this.map = map; this.scene = scene;
    this.shops = map.pois.filter((p) => p.type === 'shop' || p.type === 'bank').map((p) => ({
      poi: p, id: p.id, sub: p.type === 'bank' ? (p.small ? 'qbank' : 'bank') : p.sub, bank: p.type === 'bank', name: p.name,
      cooldown: 0, robbing: false, progress: 0, aimedT: 0, cashier: null, alarm: false,
      faceYaw: p.yaw, vault: p.type === 'bank' ? { state: 'closed', drill: 0, door: null, collider: null, cash: [], reset: 0 } : null,
    }));
    this.pickups = [];
    this.prompt = null;
    this.garages = map.pois.filter((p) => p.type === 'garage').sort((a, b) => a.index - b.index);
    this.dealers = map.pois.filter((p) => p.type === 'dealer' || p.type === 'bikeshop');
    this.sprays = map.pois.filter((p) => p.type === 'spray');
    this.interior = null;   // active garage interior
    this.interiorBuilt = {};
    this.displayVehicles = [];
    this.tick = 0;
    // vault colliders (start closed)
    for (const s of this.shops) if (s.bank) {
      const p = s.poi, vz = p.vault.lz;
      const [ax, az] = poiToWorld(p, -2, vz - 0.4), [bx, bz] = poiToWorld(p, 2, vz + 0.4);
      s.vault.collider = G.city.collider(ax, az, bx, bz, 6, 'vault');
    }
    // pickup meshes
    const cb = new GeoBuilder();
    cb.box(0, 0, 0, 0.36, 0.18, 0.2, 0x2f9e44); cb.box(0, 0, 0, 0.1, 0.185, 0.205, 0xf2f2f2);
    this.cashMesh = new THREE.InstancedMesh(cb.build(), MAT.inst, 96);
    const pb = new GeoBuilder();
    pb.box(0, 0, 0, 0.6, 0.45, 0.6, 0xc49a6c); pb.box(0, 0.452, 0, 0.62, 0.02, 0.12, 0xff8a00); pb.box(0, 0, 0, 0.62, 0.3, 0.02, 0xff8a00);
    this.pkgMesh = new THREE.InstancedMesh(pb.build(), MAT.inst, 16);
    for (const m of [this.cashMesh, this.pkgMesh]) { m.frustumCulled = false; m.count = 0; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); }
    this.vaultGeo = (() => { const b = new GeoBuilder(); b.cyl(0, 0, 0, 1.9, 0.5, 14, 0x9aa0a6, 255, 'z'); b.cyl(0, 0, 0.5, 0.5, 0.25, 8, 0x5a5f66, 255, 'z'); for (let i = 0; i < 4; i++) { b.rotZ(i * Math.PI / 2); b.box(0.9, -0.08, 0.6, 1.0, 0.16, 0.16, 0x5a5f66); b.pop(); } return b.build(); })();
    this.jewelers = new Jewelers(this);
    bus.on('npcKilled', (c) => { if (c.cashier && c.place) { c.place.robbing = false; c.place.cooldown = COOLDOWN; c.place.alarm = true; } });
  }

  // ---------------------------------------------------------------- helpers
  myGarageIndex() { return G.net && G.net.connected ? G.net.garageNo() : (G.save.data.garageIndex || 0); }
  myGarage() { return this.garages[this.myGarageIndex()] || this.garages[0]; }
  enterGarage(g) { G.garage.enter(g, null); }

  dropCash(x, z, amount) {
    if (this.pickups.length > 80) this.pickups.shift();
    this.pickups.push({ kind: 'cash', x, y: Math.max(0, G.map.groundY(x, z)) + 0.15, z, amount, t: 0 });
  }

  // ---------------------------------------------------------------- per frame
  update(dt) {
    const P = G.player, pc = P.char;
    this.prompt = null;
    this.tick -= dt;
    if (this.tick <= 0) { this.tick = 0.5; this.manageActors(); }
    this.jewelers.update(dt);
    if (P.state !== 'alive') { this.renderPickups(); return; }
    // which shop / bank are we standing in (Ultra lights it from the ceiling)
    this.inside = null;
    for (const s of this.shops) { const r = s.poi.rect; if (pc.x > r.x0 && pc.x < r.x1 && pc.z > r.z0 && pc.z < r.z1) { this.inside = s.poi; break; } }
    // robberies
    for (const s of this.shops) this.updateShop(s, dt);
    if (this.inside && !pc.vehicle && !P.activity && !P.aiming) this.counter(this.shops.find((s) => s.poi === this.inside));
    // pickups
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const k = this.pickups[i];
      k.t += dt;
      if (!pc.vehicle && dist2(k.x, k.z, pc.x, pc.z) < 1.6 && Math.abs(k.y - pc.y) < 2) {
        if (k.kind === 'cash') {
          if (k.vault) G.loot.add(k.amount); else { G.save.addMoney(k.amount); G.ui.moneyPop(k.amount); } // vault cash is yours once you get away
          G.weapons.cash(k.x, k.y + 0.3, k.z); bus.emit('sound', 'cash');
        }
        if (k.onPick) k.onPick(k);
        bus.emit('pickup', k);
        this.pickups.splice(i, 1);
      } else if (k.t > 120 && k.kind === 'cash') this.pickups.splice(i, 1);
    }
    this.renderPickups();
    // interactions
    G.garage.update(dt);
    if (G.garage.interior) return;
    const v = pc.vehicle;
    for (const dl of this.dealers) {
      const [x, z] = poiToWorld(dl, dl.desk.lx, dl.desk.lz + 2);
      if (!v && dist(x, z, pc.x, pc.z) < 4) this.setPrompt(`Browse ${dl.name}`, () => G.ui.openDealer(dl.type === 'bikeshop' ? 'bikes' : 'cars', dl.name), [x, z]);
    }
    for (const sp of this.sprays) {
      if (v && dist(sp.doorX, sp.doorZ, v.x, v.z) < 8) {
        if (Math.abs(v.speed) < 4) this.setPrompt(`Respray + repair ($500)${G.police.stars ? ' — loses the cops' : ''}`, () => this.respray(v));
      }
    }
    if (G.autoshops) G.autoshops.update();
    if (G.airRaces) G.airRaces.prompt();
    if (G.heists) G.heists.prompt();
    if (G.bases) G.bases.prompt();
    if (G.estates) G.estates.prompt();
    G.emperor.update(dt); G.emperor.bayPrompt(); G.decks.prompt();
    if (G.ride) G.ride.prompt();
    if (G.metro) G.metro.prompt();
    // the bank vault drill
    for (const s of this.shops) if (s.bank) this.updateVault(s, dt);
  }

  // at: where the thing is, for the glow and the label on it (worldtap.js): [x, z], [x, y, z] or somebody
  setPrompt(text, fn, at) { if (!this.prompt || (fn && !this.prompt.fn)) this.prompt = { text, fn, at }; }
  interact() { if (this.prompt && this.prompt.fn) { const f = this.prompt.fn; this.prompt = null; f(); return true; } return false; }

  // spawn cashiers + guards only near the player (saves CPU everywhere else)
  manageActors() {
    const pc = G.player.char;
    this.updateDisplays();
    for (const s of this.shops) {
      const fr = frame(s.poi);
      const near = dist2(fr.cx, fr.cz, pc.x, pc.z) < 130 * 130;
      if (near && !s.cashier) {
        const spots = s.bank ? s.poi.tellers : [s.poi.cashier];
        s.cashiers = spots.map((loc, i) => {
          const [x, z] = poiToWorld(fr, loc.lx, loc.lz);
          const model = s.bank ? pick(['cit01', 'cit04', 'cit05', 'cit08']) : pick(['cit02', 'cit06', 'cit07', 'cit10', 'cit11', 'cit12', 'cit13', 'cit14']);
          const c = new Character(model, x, z, s.poi.yaw);
          c.paint = SHOP_SHIRT[s.sub]; c.paint2 = [0.15, 0.15, 0.2]; c.skin = pick([[1, 0.86, 0.72], [0.78, 0.56, 0.4], [0.55, 0.37, 0.25]]);
          c.cashier = true; c.place = s; c.keep = true; c.y = 0.15; c.noCash = true;
          c.brain = new CashierBrain(c, s);
          G.npc.add(c);
          return c;
        });
        s.cashier = s.cashiers[0];
        if (s.bank) {
          const [gx, gz] = poiToWorld(fr, s.poi.W / 2 - 3, s.poi.D / 2 - 3);
          const g = new Character('cop', gx, gz, s.poi.yaw + Math.PI);
          g.keep = true; g.guard = true; g.noCash = true; g.health = 120;
          g.brain = new GuardBrain(g, s);
          G.npc.add(g); s.guard = g;
        }
      } else if (!near && s.cashier && dist2(fr.cx, fr.cz, pc.x, pc.z) > 190 * 190 && !s.robbing) {
        for (const c of s.cashiers) G.npc.remove(c);
        if (s.guard) G.npc.remove(s.guard);
        s.cashier = null; s.cashiers = null; s.guard = null; s.alarm = false;
      }
    }
  }

  // walk up to the till of an open store to buy things
  counter(s) {
    if (!s || s.bank || !canBuy(s.sub) || s.robbing || s.alarm || s.cooldown > 0 || !s.cashiers || s.cashiers[0].dead) return;
    const fr = frame(s.poi), pc = G.player.char, c = Math.cos(fr.yaw), sn = Math.sin(fr.yaw), dx = pc.x - fr.cx, dz = pc.z - fr.cz;
    const lx = c * dx - sn * dz, lz = sn * dx + c * dz;
    if (lx > -6.3 && lx < 0.8 && lz > -1.9 && lz < 0.4 && !(G.tutorial.on && G.tutorial.id === 'rob')) this.setPrompt(`Shop at ${s.name}`, () => openStore(s), s.cashiers[0]);
  }

  // ---------------------------------------------------------------- robbing a store / teller
  updateShop(s, dt) {
    if (s.cooldown > 0) { s.cooldown -= dt; if (s.cooldown <= 0) { s.alarm = false; if (s.cashiers) for (const c of s.cashiers) { if (c.dead) { G.npc.remove(c); } } if (s.cashiers && s.cashiers.some((c) => c.dead)) { s.cashier = null; s.cashiers = null; } } }
    if (!s.cashiers) return;
    const P = G.player, pc = P.char;
    let aimed = null;
    if (P.aiming && P.isGun()) {
      for (const c of s.cashiers) {
        if (c.dead) continue;
        const dx = c.x - pc.x, dy = c.y + 1.2 - (pc.y + 1.45), dz = c.z - pc.z;
        const d = Math.hypot(dx, dy, dz);
        if (d > 16) continue;
        const dot = (dx * P.aimDir.x + dy * P.aimDir.y + dz * P.aimDir.z) / d;
        if (dot > 0.96 || P.aimTarget === c) { aimed = c; break; }
      }
    }
    if (aimed) {
      if (s.cooldown > 0) { if (!s.saidEmpty) { G.ui.speech(aimed, 'We were JUST robbed! The safe is empty!'); s.saidEmpty = true; } aimed.brain.scared = 1; return; }
      if (!s.robbing) {
        s.robbing = true; s.progress = 0; s.alarm = true;
        G.ui.speech(aimed, pick(["Don't shoot! Take it!", 'Okay okay! Here!', "Please, I've got kids!", 'Not again...']));
        G.police.crime('robStart');
        bus.emit('robStart', s);
      }
      aimed.brain.scared = 2;
      s.aimedT = Math.max(0, s.aimedT) + dt;
      const dur = s.bank ? 9 : s.sub === 'jewel' ? 10 : 7;
      s.progress = Math.min(1, s.progress + dt / dur);
      if (s.progress >= 1) this.finishRobbery(s, aimed);
    } else if (s.robbing) {
      s.aimedT = Math.min(0, s.aimedT) - dt;
      s.progress = Math.max(0, s.progress - dt * 0.05);
      if (dist2(pc.x, pc.z, s.cashier.x, s.cashier.z) > 40 * 40) { s.robbing = false; s.progress = 0; }
    }
    if (s.robbing) G.ui.robProgress(s);
  }

  finishRobbery(s, c) {
    s.robbing = false; s.cooldown = COOLDOWN; s.saidEmpty = false;
    const [a, b] = SHOP_LOOT[s.sub] || [3000, 5500];
    const amount = Math.floor(rand(a, b) * (s.bank ? 1 : 1));
    const loot = s.bank ? Math.floor(rand(3000, 5500)) : amount;
    s.lastLoot = loot;
    G.loot.add(loot); // (loot.js: it's yours once you've lost the cops)
    G.weapons.cash(c.x, c.y + 1.2, c.z);
    bus.emit('sound', 'cash');
    G.ui.toast(`Robbed ${s.name}: ${fmtMoney(loot)}. Now lose the cops`);
    G.police.crime(s.bank ? 'robTeller' : s.sub === 'jewel' ? 'robJewel' : 'robShop');
    G.save.data.stats.robberies = (G.save.data.stats.robberies || 0) + 1;
    bus.emit('robbed', s);
    G.save.dirty();
  }

  // ---------------------------------------------------------------- the vault
  updateVault(s, dt) {
    const vt = s.vault, p = s.poi;
    const [vx, vz] = poiToWorld(p, 0, p.vault.lz + 1.2);
    const pc = G.player.char;
    const d = dist(vx, vz, pc.x, pc.z);
    if (vt.state === 'open') {
      vt.reset -= dt;
      if (vt.reset <= 0 && d > 60) { vt.state = 'closed'; vt.collider.on = true; vt.drill = 0; this.pickups = this.pickups.filter((k) => k.vault !== s); }
    }
    if (d < 40 && !vt.door) {
      vt.door = new THREE.Mesh(this.vaultGeo, MAT.lite);
      const [dx, dz] = poiToWorld(p, 0, p.vault.lz);
      vt.door.position.set(dx, 2.1, dz);
      vt.door.rotation.y = p.yaw;
      this.scene.add(vt.door);
    } else if (d > 80 && vt.door) { this.scene.remove(vt.door); vt.door = null; }
    if (vt.door) {
      const target = vt.state === 'open' ? -1.9 : 0;
      vt.door.rotation.y += (p.yaw + target - vt.door.rotation.y) * Math.min(1, dt * 1.5);
      if (vt.state === 'open') { const [ox, oz] = poiToWorld(p, -1.7, p.vault.lz + 1.2); vt.door.position.x += (ox - vt.door.position.x) * dt; vt.door.position.z += (oz - vt.door.position.z) * dt; }
      else { const [dx, dz] = poiToWorld(p, 0, p.vault.lz); vt.door.position.set(dx, 2.1, dz); }
    }
    if (vt.state !== 'closed' || d > 3 || pc.vehicle) return;
    if (p.giant && !(G.heist && G.heist.vaultOpen)) { this.setPrompt('Federal Reserve vault: time-locked. You would need a crew and a plan.', null); return; }
    const inv = G.save.data.inv;
    if (!inv.drill) { this.setPrompt('Vault door — you need a drill (Zamazama → Hammer Depot, $500)', null); return; }
    if (G.player.equipped !== 'drill') { this.setPrompt('Equip your drill to crack the vault', () => G.player.equip('drill')); return; }
    const holding = G.input.held.use;
    this.setPrompt(holding ? `Drilling... ${Math.floor(vt.drill * 100)}%` : 'Hold USE to drill the vault', null);
    if (holding) {
      const big = !!p.big;
      if (vt.drill === 0) { G.police.crime(big ? 'robVault' : 'robTeller'); s.alarm = true; bus.emit('vaultStart', s); }
      vt.drill = Math.min(1, vt.drill + dt / (big ? 15 : 11));
      pc.yaw += angDiff(p.yaw + Math.PI, pc.yaw) * Math.min(1, dt * 8);
      if (Math.random() < dt * 30) { const [sx, sz] = poiToWorld(p, rand(-0.4, 0.4), p.vault.lz + 0.6); G.weapons.sparks(sx, 1.4 + rand(-0.3, 0.3), sz, 2); }
      if (Math.random() < dt * 8) bus.emit('sound', 'drill', pc.x, pc.z);
      G.ui.robProgress({ name: 'Vault', progress: vt.drill, drill: true });
      if (vt.drill >= 1) this.openVault(s);
    }
  }

  openVault(s) {
    const vt = s.vault, p = s.poi;
    vt.state = 'open'; vt.collider.on = false; vt.reset = 360;
    G.police.crime(p.big ? 'robBigVault' : 'robVault');
    G.ui.toast('🔓 The vault is open! Grab the cash!');
    bus.emit('sound', 'vault');
    const n = p.giant ? 16 : p.big ? 10 : 7;
    for (let i = 0; i < n; i++) {
      const lx = -p.W / 2 + 2 + (i % 5) * ((p.W - 4) / 5) + 1, lz = p.vault.inner.lz0 + 1 + Math.floor(i / 5) * 2.2;
      const [x, z] = poiToWorld(p, lx * 0.5, lz);
      this.pickups.push({ kind: 'cash', x, y: 0.4, z, amount: Math.floor(rand(1800, 3200) * (p.giant ? 4 : p.big ? 1.4 : 1)), t: -999, vault: s });
    }
    bus.emit('vaultOpened', s);
    if (G.cutscene && G.cutscene.enabled) G.cutscene.vault(s);
    G.save.data.stats.vaults = (G.save.data.stats.vaults || 0) + 1;
  }

  renderPickups() {
    const m4 = this._m4 || (this._m4 = new THREE.Matrix4());
    const q = this._q || (this._q = new THREE.Quaternion());
    const e = this._e || (this._e = new THREE.Euler());
    const pos = this._p || (this._p = new THREE.Vector3()), one = this._one || (this._one = new THREE.Vector3(1, 1, 1));
    let nc = 0, np = 0;
    for (const k of this.pickups) {
      const bob = Math.sin(G.t * 3 + k.x) * 0.08;
      e.set(0, G.t * 1.5 + k.z, 0); q.setFromEuler(e);
      pos.set(k.x, k.y + 0.25 + bob, k.z);
      m4.compose(pos, q, one);
      if (k.kind === 'cash' && nc < 96) this.cashMesh.setMatrixAt(nc++, m4);
      else if (k.kind === 'package' && np < 16) this.pkgMesh.setMatrixAt(np++, m4);
    }
    this.cashMesh.count = nc; this.pkgMesh.count = np;
    if (nc) this.cashMesh.instanceMatrix.needsUpdate = true;
    if (np) this.pkgMesh.instanceMatrix.needsUpdate = true;
  }

  // ---------------------------------------------------------------- spray shop
  respray(v) {
    if (!G.save.spend(500)) { G.ui.toast("You can't afford a respray ($500)"); return; }
    const cols = v.def.cols.length > 1 ? v.def.cols : [0xd62828, 0x3a86ff, 0x06d6a0, 0xffd23f, 0xff006e, 0x111111, 0xffffff];
    v.paint.setHex(pick(cols.filter((c) => c !== v.paint.getHex())) || cols[0]);
    v.mend(); v.known = null;
    if (v.ownedRec) { v.ownedRec.paint = v.paint.getHex(); G.save.dirty(); }
    if (G.police.stars) { G.police.clear(); G.ui.toast('🎨 New paint, new you. The cops lost you.'); }
    else G.ui.toast('🎨 Fresh paint + repaired');
    bus.emit('sound', 'spray');
  }

  // ---------------------------------------------------------------- garages
  // dealership displays: static showroom vehicles while you're close
  updateDisplays() {
    const pc = G.player.char;
    for (const dl of this.dealers) {
      const near = dist2(dl.cx, dl.cz, pc.x, pc.z) < 120 * 120;
      if (near && !dl.shown) {
        dl.shown = [];
        const list = Object.values(VEH).filter((d) => d.price > 0 && (dl.type === 'bikeshop' ? d.kind === 'bike' : d.kind === 'car')).sort((a, b) => b.price - a.price);
        dl.displays.forEach((s, i) => {
          const d = list[i % list.length];
          const [x, z] = poiToWorld(dl, s.lx, s.lz);
          const v = G.vehicles.spawn(d.id, x, z, dl.yaw + Math.PI * 0.85);
          v.y = 0.27; v.static = true; v.noEnter = true; v.keep = true;
          dl.shown.push(v);
        });
      } else if (!near && dl.shown) { for (const v of dl.shown) G.vehicles.remove(v); dl.shown = null; }
    }
  }
}
