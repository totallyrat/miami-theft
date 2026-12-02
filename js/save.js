// Save game (localStorage) + money/inventory/garage helpers.
import { G, bus, fmtMoney } from './game.js';
import { VEH } from './vehicles.js';
import { FLOORS, SPOTS } from './garage.js';

const KEY = 'miamitheft_save_v1';

function defaults() {
  return {
    v: 1,
    name: 'Player' + Math.floor(Math.random() * 900 + 100),
    look: { model: 'male', shirt: [1, 0.3, 0.55], pants: [0.2, 0.3, 0.55], skin: [0.93, 0.74, 0.58] },
    money: 1500,
    inv: { weapons: { pistol: { mag: 12, reserve: 36 } }, medkits: 2, armor: 0, snacks: 1, drill: false },
    garage: [
      { id: 1, type: 'hatch', paint: 0xf77f00, floor: 0, spot: 0, out: false },
      { id: 2, type: 'scooter', paint: 0xff8fb8, floor: 0, spot: 1, out: false },
    ],
    nextCarId: 3,
    garageIndex: 0,
    missions: { done: {}, zz: 0 },
    stats: { robberies: 0, vaults: 0, bestWheelie: 0, earned: 0, kills: 0, missions: 0 },
    settings: { quality: 'auto', fpsCap: 60, showFps: false, invertY: false, aimAssist: false, volume: 0.7, music: 0.45, sens: 1, server: '' },
    pos: null,
    hour: 18.2,
    tutorial: true,
    named: false,
    homes: { owned: [], gyms: [] },   // apartment unit ids, gym membership building ids
    hangars: [],                       // MIA hangar ids (Zamazama Estates)
    warehouses: [],                    // Warehouse (heist HQ) ids (Dark Estates)
    bases: [],                         // Underground Base ids (Dark Estates)
    baseUps: {},                       // base id -> upgrades bought for it (living, gym, drone, hangar, tunnel)
    fitness: { str: 0, sta: 0 },
    story: 0,                          // Tony main story chapter
    gangStory: 0,                      // San Fuerarara chapter
    rebaStory: 0,                      // Reba McReba chapter
    milStory: 0,                       // Military Ops chapters done (base owners)
    qb: [],                            // QuickBuck activity feed
    casino: { chips: 0, wheelDay: -1, won: 0, lost: 0 },
  };
}

export class Save {
  constructor() {
    this.data = defaults();
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const d = JSON.parse(raw);
        const def = defaults();
        this.data = Object.assign(def, d);
        this.data.inv = Object.assign(def.inv, d.inv || {});
        this.data.settings = Object.assign(def.settings, d.settings || {});
        this.data.stats = Object.assign(def.stats, d.stats || {});
        this.data.missions = Object.assign(def.missions, d.missions || {});
        this.data.homes = Object.assign(def.homes, d.homes || {});
        this.data.fitness = Object.assign(def.fitness, d.fitness || {});
        this.data.casino = Object.assign(def.casino, d.casino || {});
        if (d.named === undefined) this.data.named = !!d.name && !/^Player\d+$/.test(d.name);
        this.data.garage = (d.garage || def.garage).filter((r) => VEH[r.type]);
        for (const r of this.data.garage) { r.out = false; r.parking = false; } // everything is back home after a restart
        this.loaded = true;
      }
    } catch (e) { console.warn('save load failed', e); }
    this._dirty = false;
    setInterval(() => { if (this._dirty) this.write(); }, 4000);
    addEventListener('pagehide', () => this.write());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.write(); });
  }
  dirty() { this._dirty = true; }
  write() {
    try {
      if (G.started && G.player && G.player.state === 'alive' && !G.player.interior && !G.player.char.floorRef) {
        const c = G.player.char;
        this.data.pos = { x: Math.round(c.x), z: Math.round(c.z), yaw: c.yaw };
      }
      if (G.R) this.data.hour = G.R.hour;
      localStorage.setItem(KEY, JSON.stringify(this.data));
      this._dirty = false;
    } catch (e) { /* storage full / private mode: just keep playing */ }
  }
  reset() { try { localStorage.removeItem(KEY); } catch (e) { } this.data = defaults(); }

  addMoney(n, quiet) {
    this.data.money = Math.max(0, Math.floor(this.data.money + n));
    if (n > 0) this.data.stats.earned += n;
    bus.emit('money', this.data.money, n, quiet);
    this.dirty();
  }
  spend(n) {
    if (this.data.money < n) return false;
    this.addMoney(-n);
    return true;
  }

  // loc: undefined = your main garage (5 floors), 'apt:<building id>' = a private apartment garage (1 floor)
  freeSpot(loc) {
    const L = loc || null, floors = L ? 1 : FLOORS;
    const used = new Set(this.data.garage.filter((r) => (r.loc || null) === L).map((r) => r.floor * SPOTS + r.spot));
    for (let i = 0; i < floors * SPOTS; i++) if (!used.has(i)) return { floor: Math.floor(i / SPOTS), spot: i % SPOTS };
    return null;
  }
  garageAdd(type, paint, loc) {
    const s = this.freeSpot(loc);
    if (!s) return null;
    const rec = { id: this.data.nextCarId++, type, paint, floor: s.floor, spot: s.spot, out: false };
    if (loc) rec.loc = loc;
    this.data.garage.push(rec);
    this.dirty();
    bus.emit('garageChanged');
    return rec;
  }
  // store a vehicle the player drove in (bought or "acquired")
  garageStore(v, loc) {
    const rec = v.ownedRec;
    if (rec && this.data.garage.includes(rec)) {
      if ((rec.loc || null) !== (loc || null)) { // moving it to another garage
        const s = this.freeSpot(loc);
        if (!s) return null;
        rec.floor = s.floor; rec.spot = s.spot;
        if (loc) rec.loc = loc; else delete rec.loc;
      }
      rec.out = false; rec.paint = v.paint.getHex(); this.dirty(); bus.emit('garageChanged'); return rec;
    }
    return this.garageAdd(v.type, v.paint.getHex(), loc);
  }
  garageRemove(rec) {
    this.data.garage = this.data.garage.filter((r) => r !== rec);
    this.dirty(); bus.emit('garageChanged');
  }
}
