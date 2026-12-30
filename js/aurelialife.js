// What goes on at Isla Aurelia: the people (islanders.js), the cars that cost more than their garages and the golf carts by
// the barn. All of it only near you. The island's games, the ferry and your house have files of their own.
import { G, bus } from './game.js';
import { FERRY, HOME, HOLES, COURTS, HOUSE, CLUB } from './aurelia.js';
import { CARS, CARTS, LIFE, SPOTS } from './aureliabuild.js';
import { Folk } from './keyslife.js';
import { islanderLook } from './islanders.js';
import { VEH } from './vehicles.js';

const rn = (n) => { const s = Math.sin(n * 91.7 + 4.1) * 43758.5453; return s - Math.floor(s); };
const POSH = ['supercar', 'regent', 'supercar', 'limo', 'regent', 'rotary', 'supercar', 'challenger', 'regent'], PAINT = [0x111214, 0xf6f4ee, 0x1d2c44, 0x7a1f2b, 0x9aa3a8, 0xc9a75a, 0x1f4a38, 0xd8301f, 0xf2b51d];

export class AureliaLife {
  constructor() { this.folk = new Folk(LIFE, islanderLook); this.t = 0; this.out = new Map(); this.greeted = false; }
  update(dt) {
    const P = G.player, pc = P.char; if (!pc) return; const inside = !!P.interior || !!(G.homes && G.homes.at), here = !inside && G.map.nearAurelia(pc.x, pc.z, 90); this.folk.update(dt, pc, here);
    if ((this.t -= dt) <= 0) { this.t = 0.6; this.cars(pc, here); }
    if (here && !this.greeted && G.map.nearAurelia(pc.x, pc.z, -8) && pc.y < 3 && !G.save.data.aurSeen) { this.greeted = true; G.save.data.aurSeen = 1; G.save.dirty(); G.ui.bigText('ISLA AURELIA', '#f0d9a0', 'Golf carts only. Jackets after six.'); bus.emit('sound', 'cash'); }
  }
  // for the map: the club, its games, your house, and where the ferry leaves on both sides
  pins() {
    const [a, b] = FERRY.stop, T = COURTS[1], G1 = HOLES[0].tee, own = (G.save.data.mansions || []).includes('aurelia');
    return [{ key: 'fry:s', sub: 'ferry', name: 'Aurelia Ferry (Miami Beach)', x: a[0], z: a[1] - 6, gx: a[0], gz: a[1] + 12 }, { key: 'fry:n', sub: 'ferry', name: 'Aurelia Ferry (island)', x: b[0], z: b[1] + 6, gx: b[0], gz: b[1] - 8 },
      { key: 'aur:club', sub: 'golf', name: CLUB, x: HOUSE.x, z: HOUSE.z, gx: SPOTS.golf ? SPOTS.golf[0] : G1[0], gz: SPOTS.golf ? SPOTS.golf[1] : G1[1] }, { key: 'aur:tns', sub: 'tennis', name: 'Aurelia tennis courts', x: T.x, z: T.z, gx: SPOTS.tennis[0], gz: SPOTS.tennis[1] },
      { key: 'aur:home', sub: 'mansions', name: HOME.name, x: HOME.x, z: HOME.z, gx: HOME.x, gz: HOME.z0 - 3, mine: own }];
  }
  // the same car always stands in the same drive. Take one and it stays gone until you have been away for a while
  cars(pc, here) {
    const far = 165, me = pc.vehicle; if (G.net && G.net.ultraClient) return;
    for (const [s, v] of this.out) { const d = G.nearestPlayerD2(s.x, s.z), left = !v.removed && Math.hypot(v.x - s.x, v.z - s.z) > 3; if (v.removed || left) { if (d > 260 * 260) this.out.delete(s); if (left && v.keep) { v.keep = false; v.parked = false; } } else if (d > 210 * 210 && v !== me && !v.driver) { G.vehicles.remove(v); this.out.delete(s); } }
    if (!here || G.missions.active && G.missions.active.def.quiet) return;
    let n = 0; const put = (s, type, paint, k) => { if (this.out.has(s) || n > 1 || Math.hypot(s.x - pc.x, s.z - pc.z) > far) return; const v = G.vehicles.spawn(type, s.x, s.z, s.yaw, paint); v.parked = true; v.keep = true; v.ctrl.handbrake = true; v.lux = k; this.out.set(s, v); n++; };
    const low = !G.R.ultra && G.R.q.draw < 260; CARS.forEach((s, i) => { if (low && i % 3 === 2) return; let t = POSH[Math.floor(rn(i * 3 + 1) * POSH.length)]; if (!VEH[t]) t = 'supercar'; put(s, t, PAINT[Math.floor(rn(i * 5 + 2) * PAINT.length)], true); });
    this.carts = this.carts || CARTS.map(([x, z, yaw]) => ({ x, z, yaw })); this.carts.forEach((s, i) => put(s, 'golfcart', [0xffffff, 0x1f4a38, 0xf2ead8][i % 3], false));
  }
}
