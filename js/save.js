// Save game (localStorage) + money/inventory/garage helpers.
import { G, bus, fmtMoney } from './game.js';
import { VEH } from './vehicles.js';
import { cg } from './cg.js';
import { FLOORS, SPOTS } from './garage.js';
import { OFFICE_TIERS } from './map.js';

const KEY = 'miamitheft_save_v1';

function defaults() {
  return {
    v: 1,
    name: 'Player' + Math.floor(Math.random() * 900 + 100),
    look: { model: 'male', shirt: [1, 0.3, 0.55], pants: [0.2, 0.3, 0.55], skin: [0.93, 0.74, 0.58] },
    money: 1500,
    inv: { weapons: { pistol: { mag: 12, reserve: 36 } }, medkits: 2, armor: 0, snacks: 1, drill: false, att: {} },
    garage: [
      { id: 1, type: 'hatch', paint: 0xf77f00, floor: 0, spot: 0, out: false },
      { id: 2, type: 'scooter', paint: 0xff8fb8, floor: 0, spot: 1, out: false },
    ],
    nextCarId: 3,
    garageIndex: 0,
    missions: { done: {}, zz: 0 },
    stats: { robberies: 0, vaults: 0, bestWheelie: 0, earned: 0, kills: 0, missions: 0 },
    settings: { quality: 'auto', fpsCap: 60, showFps: false, invertY: false, aimAssist: false, flightAssist: true, pedals: true, mini3d: false, tsize: 1, volume: 0.7, music: 0.45, score: true, sens: 1, padRumble: 0.8, padLight: true, padSteps: true, server: '', voices: true, takeover: true },
    pos: null,
    hour: 18.2,
    day: 0,
    wxSeed: 1 + Math.floor(Math.random() * 99999), // this Miami's weather (weather.js)
    tutorial: true,
    named: false,
    homes: { owned: [], gyms: [] },   // apartment unit ids, gym membership building ids
    airfields: [], fieldPlanes: {},   // airfield hangars you own (airfields.js) and the planes on their stands
    hangars: [],                       // MIA hangar ids (Zamazama Estates)
    warehouses: [],                    // Warehouse (heist HQ) ids (Dark Estates)
    bases: [],                         // Underground Base ids (Dark Estates)
    basePlanes: {},                    // base id -> planes you parked in its Underground Hangar [{ type, paint }]
    baseUps: {},                       // base id -> upgrades bought for it (living, gym, drone, hangar, tunnel)
    fitness: { str: 0, sta: 0 },
    story: 0,                          // Tony main story chapter
    gangStory: 0,                      // San Fuerarara chapter
    rebaStory: 0,                      // Reba McReba chapter
    milStory: 0,
    zcart: [], zbuys: {},              // Zamazama: the cart [{ id, q }], and what you've bought there { id: { n, t } }
    expressAir: false,                 // Zamazama ExpressAir ($50k, forever): items in 3 s, cars in 5 s
    miaT: 0, miaRuns: 0, miaMet: 0,    // the MIA Infiltration: last run (ms, 20-min cooldown), runs done, met Pixel in the planning room
    bunkerT: 0, bunkerRaids: 0,        // the Billionaire Bunker Raid: last run (ms, 20-min cooldown), runs done (moray: { heli } = the moon bay helicopter)
    eqxStory: 0,                       // Equalix chapters done (eqxCp: 'flight' = finale checkpoint)                       // Military Ops chapters done (base owners)
    qb: [],                            // QuickBuck activity feed
    casino: { chips: 0, wheelDay: -1, won: 0, lost: 0 },
    office: null,                      // { id, since, island: runs done, van: runs done } (offices.js)
    port: false,                       // Cutler Point Port (port.js): the submarine route onto Cayo Negro
    islandRaids: 0,                    // Island Raids finished (the first one pays $2M)
    vanJobs: 0,                        // Security Van Takedowns finished
    eotr: { called: false, briefed: false, runs: 0, t: 0 }, // Tony Towah / End of the Road: Tony called, briefed in the elevator, runs, last run (ms)
  };
}

export class Save {
  constructor() {
    this.data = defaults();
    try {
      const raw = cg.getItem(KEY);
      if (raw) {
        const d = JSON.parse(raw);
        const def = defaults();
        // nested objects: the save's keys on top of the defaults (merge BEFORE the top-level assign replaces them,
        // or a save from before a setting existed ends up with it undefined)
        const nested = {};
        for (const k of ['inv', 'settings', 'stats', 'missions', 'homes', 'fitness', 'casino']) nested[k] = Object.assign(def[k], d[k] || {});
        this.data = Object.assign(def, d, nested);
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
      cg.setItem(KEY, JSON.stringify(this.data));
      this._dirty = false;
    } catch (e) { /* storage full / private mode: just keep playing */ }
  }
  reset() { try { cg.removeItem(KEY); } catch (e) { } this.data = defaults(); }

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

  // loc: undefined = your main garage (5 floors), 'apt:<building id>' = a private apartment garage (1 floor),
  // 'off:<building id>' = an office garage (1 floor of 5 or 10, or 2 floors of 10: OFFICE_TIERS)
  capacity(loc) {
    if (!loc) return { floors: FLOORS, per: SPOTS, total: FLOORS * SPOTS };
    if (loc.startsWith('off:')) {
      const H = G.map && G.map.homes.find((h) => 'off:' + h.id === loc), T = H && OFFICE_TIERS[H.office];
      if (T) { const per = T.floors > 1 ? SPOTS : T.spots; return { floors: T.floors, per, total: T.floors * per }; }
    }
    if (loc.startsWith('man:')) return { floors: 1, per: 3, total: 3 }; // your mansion: the drive and the car gallery (mansions.js)
    return { floors: 1, per: SPOTS, total: SPOTS };
  }
  freeSpot(loc) {
    const L = loc || null, cap = this.capacity(L);
    const used = new Set(this.data.garage.filter((r) => (r.loc || null) === L).map((r) => r.floor * SPOTS + r.spot));
    for (let f = 0; f < cap.floors; f++) for (let s = 0; s < cap.per; s++) if (!used.has(f * SPOTS + s)) return { floor: f, spot: s };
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
