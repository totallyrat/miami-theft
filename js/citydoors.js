// The front doors of the city: shops, banks, lobbies and the warehouses. They open when you walk up:
// most are regular doors that swing away from you, a few modern places have sliding ones. In good
// weather some places leave them standing open; the worse it gets, the fewer do. They lock when the police of that
// precinct are after you (unless they're looking for somebody who doesn't look like you) and after a robbery. You can
// always get out, and you always have the key to a building you own something in.
import { G } from './game.js';
import { poiToWorld } from './map.js';
import { precinctAt } from './precincts.js';

const AIRY = { clear: 0.55, fair: 0.55, cloudy: 0.45, overcast: 0.3, fog: 0.22, drizzle: 0.14, rain: 0.06, storm: 0 };
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return ((h ^ (h >>> 13)) >>> 0) % 1000 / 1000; };

// true while the police of the precinct this door is in are looking for you, as you look now
export function hunted(x, z) {
  const P = G.police; if (!P || !P.stars || (P.zone && P.zone !== precinctAt(x, z))) return false;
  return !(P.disguised && P.searching);
}
const onTheJob = () => !!((G.missions && G.missions.active) || (G.heists && G.heists.job)); // a job never gets stuck at a door

export function addCityDoors() {
  const add = (p, o) => {
    const [x, z] = poiToWorld(p, o.lx || 0, p.D / 2 - (o.slide ? 0.46 : 0.2)), luck = hash(p.id), name = o.name || p.name;
    const locked = () => {
      if (onTheJob() || (o.key && o.key())) return false;
      const why = o.shut && o.shut(); if (why) return why;
      return hunted(x, z) ? `🔒 ${name} locked the doors: the police are looking for you` : false;
    };
    G.doors.add({ x, z, y: 0.15, yaw: p.yaw, w: o.w, h: o.h, kind: o.kind, swing: !o.slide, sp: o.slide ? 2.6 : 3.2, npcR: 1.1, cops: true, locked, stay: () => {
      const h = G.R.hour, night = h < 7 || h >= 22; return luck < (AIRY[G.weather.type] || 0) * o.airy * (night ? 0.25 : 1) && !locked();
    } });
  };
  for (const s of G.places.shops) { // corner shops and banks
    const p = s.poi, d = p.slide; if (!d) continue;
    add(p, { w: d.w, h: d.h, slide: s.sub === 'qbank' || /pharm|cell/.test(s.sub) || hash(p.id + 's') > 0.8, kind: s.sub === 'bank' ? 'bronze' : s.bank ? 'white' : hash(p.id + 'f') > 0.5 ? 'glass' : 'white', airy: s.bank ? 0.35 : /donut|cafe2|surf|gas|fruit/.test(s.sub) ? 1.4 : 1, shut: () => (s.cooldown > 0 || s.alarm ? `🔒 ${p.name} is closed: it was just robbed` : false) });
  }
  for (const p of G.map.pois) if (p.slide && p.type !== 'shop' && p.type !== 'bank') add(p, { w: p.slide.w, h: p.slide.h, kind: 'bronze', airy: 0.3 }); // the Reserve
  for (const H of G.map.homes) if (H.slide) add(H, { w: H.slide.w, h: H.slide.h, kind: H.tier === 'high' ? 'bronze' : 'glass', airy: 0.3, key: () => H.units.some((u) => G.homes.owned(u.id)) || !!(H.office && G.offices && G.offices.mine() === H) });
  for (const p of G.map.pois) if (p.type === 'warehouse' && p.doorway) add(p, { lx: p.doorway.lx, w: p.doorway.w, h: p.doorway.h, kind: 'steel', airy: 0, key: () => (G.save.data.warehouses || []).includes(p.id) });
}
