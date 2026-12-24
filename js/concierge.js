// The Concierge (comes with your office; phone app in phone.js): your office garage's cars brought round, the
// helicopter, Car Service, your boats to the nearest shore, any of your aircraft flown in to the nearest airfield
// (MIA hangars + the base hangars). Marisol still answers the phone.
import { G, dist, fmtMoney } from './game.js';
import { AIRFIELDS, AIRPORT } from './map.js';
import { VEH } from './vehicles.js';

const HOUSE = ['stunt', 'cessna', 'jet'];   // the planes that come with a base's Underground Hangar (bases.js PLANES)

export class Concierge {
  unlocked() { return !!(G.offices && G.offices.mine()); }
  // every airfield you can have something flown to: spawn near the east end, pointing down the runway
  fields() {
    const out = AIRFIELDS.map((A) => ({ id: A.id, name: A.name, x: A.x1 - 45, z: A.z, yaw: -Math.PI / 2 }));
    const r = AIRPORT.runways[0];
    out.push({ id: 'mia', name: 'Miami International', x: r.x1 - 70, z: r.z, yaw: -Math.PI / 2 });
    const Bs = G.bases;
    if (Bs) for (const B of Bs.list) if (B.strip && Bs.owned(B) && Bs.ups(B.id).includes('hangar')) out.push({ id: B.id, name: `${B.name} airstrip`, x: B.strip.pad[0] - 62, z: B.strip.pad[1], yaw: -Math.PI / 2 });
    return out;
  }
  nearestField() {
    const pc = G.player.char, o = G.player.interior || (G.homes && G.homes.at) ? G.minimap.lastOut : pc;
    let best = null, bd = 1e18;
    for (const F of this.fields()) { const d = dist(F.x, F.z, o.x, o.z); if (d < bd) { bd = d; best = F; } }
    return best && Object.assign({ d: bd }, best);
  }
  // your aircraft: { key, type, name, where, out }
  planes() {
    const out = [], Bs = G.bases, A = G.airport;
    if (A) for (const id of A.owned()) {
      const h = AIRPORT.hangars.find((q) => q.id === id), v = A.hangarPlanes[id];
      out.push({ key: 'mia:' + id, type: h.plane, where: 'MIA ' + h.name.replace(/ \(.*\)/, ''), out: !!(v && !v.removed && !v.destroyed && v.driver) });
    }
    const Fs = G.airfields; if (Fs) for (const id of Fs.ids()) Fs.planes(id).forEach((rec, i) => { const o = Fs.out.get(rec); out.push({ key: `field:${id}:${i}`, type: rec.type, paint: rec.paint, where: AIRFIELDS.find((q) => q.id === id).name, out: !!(o && !o.removed && !o.destroyed && o.driver) }); });
    if (Bs) for (const B of Bs.list) {
      if (!Bs.owned(B) || !Bs.ups(B.id).includes('hangar')) continue;
      for (const t of HOUSE) out.push({ key: `house:${B.id}:${t}`, type: t, where: B.name });
      Bs.myPlanes(B).forEach((rec, i) => {
        if (VEH[rec.type] && VEH[rec.type].kind === 'plane') { const o = Bs.outPlanes.get(rec); out.push({ key: `rec:${B.id}:${i}`, type: rec.type, paint: rec.paint, where: B.name, out: !!(o && !o.removed && !o.destroyed && o.driver) }); }
      });
    }
    for (const p of out) p.name = (VEH[p.type] || {}).name || p.type;
    return out;
  }
  helis() {
    const out = [], Bs = G.bases;
    if (Bs) for (const B of Bs.list) if (Bs.owned(B)) Bs.myPlanes(B).forEach((rec, i) => { if (rec.type === 'halcyon') out.push({ key: `${B.id}:${i}`, name: VEH.halcyon.name, where: B.name }); });
    return out;
  }
  // fly one of yours in: it's waiting at the end of the nearest runway
  deliverPlane(key) {
    const P = G.player, F = this.nearestField();
    if (!F) return 'No airfield anywhere near you.';
    const [kind, a, b] = key.split(':');
    let type, paint, link = null;
    if (kind === 'mia') {
      const h = AIRPORT.hangars.find((q) => q.id === a), cur = G.airport.hangarPlanes[a];
      if (!h) return 'That hangar isn\'t yours.';
      if (cur && !cur.removed && !cur.destroyed && cur.driver) return 'Somebody\'s flying that one right now.';
      if (cur && !cur.removed) G.vehicles.remove(cur);
      type = h.plane; link = (v) => { v.airport = true; v.hangar = a; G.airport.hangarPlanes[a] = v; };
    } else if (kind === 'field') {
      const rec = G.airfields.planes(a)[+b], o = rec && G.airfields.out.get(rec); if (!rec) return 'Can\'t find that one.';
      if (o && !o.removed && !o.destroyed && o.driver) return 'That one\'s already in the air.'; if (o && !o.removed) G.vehicles.remove(o);
      type = rec.type; paint = rec.paint; link = (v) => { v.field = a; G.airfields.out.set(rec, v); };
    } else if (kind === 'house') { type = b; link = (v) => { v.housePlane = b; }; }
    else {
      const B = G.bases.byId(a), rec = B && G.bases.myPlanes(B)[+b];
      if (!rec) return 'Can\'t find that one.';
      if (G.bases.at === B) return 'You\'re in that hangar right now. Take it up the plane lift.';
      const o = G.bases.outPlanes.get(rec);
      if (o && !o.removed && !o.destroyed && o.driver) return 'That one\'s already in the air.';
      if (o && !o.removed) G.vehicles.remove(o);
      type = rec.type; paint = rec.paint; link = (v) => { v.planeRec = rec; v.planeBase = B.id; G.bases.outPlanes.set(rec, v); };
    }
    if (!VEH[type]) return 'Can\'t find that one.';
    // clear the end of the runway (a plane we brought earlier and nobody's in goes back), then find room
    for (const v of G.vehicles.list.slice()) if (v.conciergeAt === F.id && !v.driver && !v.removed) G.vehicles.remove(v);
    let x = F.x;
    for (const off of [0, 35, 70, 105]) { x = F.x - off; if (!(G.vehicles.near && G.vehicles.near(x, F.z, 12, []).length) && dist(x, F.z, P.char.x, P.char.z) > 10) break; }
    const v = G.vehicles.spawn(type, x, F.z, F.yaw, paint);
    Object.assign(v, { owned: true, keep: true, conciergeAt: F.id });
    link(v);
    G.minimap.setRoute(x, F.z + 18, `🛩️ Your ${v.def.name}`);
    return `A ferry pilot is bringing your ${v.def.name} to ${F.name}. It'll be sitting at the end of the runway${F.d > 600 ? ` (${(F.d / 1000).toFixed(1)} km from you)` : ''}.`;
  }
  boats() {
    return G.marina ? G.marina.fleet() : [];
  }
  deliverBoat(key) { return G.marina.bring(key); }
  money(n) { return fmtMoney(n); }
}
