// The Photo Studio's Environments: every room, building and neighborhood of the game as one list you can jump to. Rooms that
// only exist while you're in them (flats, vaults, bases, bunkers) are switched on when you go in and off again afterwards;
// the studio itself (studio.js enter / leave) keeps track of which one is on.
//   go() -> { cam, zone, floor, off, keep }   cam: where the camera starts · zone: how it's lit (the room itself, or a function of
//   the camera) · floor: a floor high up in a tower { y, x0, x1, z0, z1 } · off: how to leave it · keep: leave it switched on
import { G } from './game.js';
import { poiToWorld, AIRPORT, PORT, KEYS } from './map.js';
import { frameOf } from './buildings.js';
import { NAMES } from './minimap.js';
import { HOME, NEIGHBOR } from './aurelia.js';
import { toWorld } from './aureliamansion.js';

import { plan as housePlan } from './estates.js';
import { showVossBunker } from './vossbunker.js';
import { buildInside as clubInside, showInside, dropInside, lightInside, ROOM as CLUB } from './clubbuild.js';
import { opsRoom } from './ironbuild.js';
import { buildTrade } from './margintower.js';
import { buildRoom, OX as LX, OZ as LZ } from './planroom.js';
import { s3 as shopAt } from './eqshop.js';

const PI = Math.PI;
export const GROUPS = [['area', 'Neighborhoods'], ['build', 'Buildings'], ['home', 'Homes'], ['office', 'Offices'], ['garage', 'Garages'], ['shop', 'Shops and banks'], ['night', 'Nightlife'], ['villa', 'Mansions'], ['base', 'Bases'], ['heist', 'Heists'], ['story', 'Story'], ['air', 'Airport and sea']];
const at = (x, y, z, tx, ty, tz) => ({ x, y, z, yaw: Math.atan2(tx - x, tz - z), pitch: Math.atan2(ty - y, Math.hypot(tx - x, tz - z)) });
const local = (fr, Y = 0) => (lx, y, lz, tx, ty, tz) => { const [a, b] = poiToWorld(fr, lx, lz), [c, d] = poiToWorld(fr, tx, tz); return at(a, Y + y, b, c, Y + ty, d); };
const inL = (L) => (x, y, z, tx, ty, tz) => at(L.ox + x, y, L.oz + z, L.ox + tx, ty, L.oz + tz);
const near = (x, y, z) => G.indoors.find((r) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1 && y < r.h && (!r.test || r.test(x, z))) || null;
const mine = (lv) => G.player.interior === lv; // you're standing in it yourself: then it's on already, and stays on
const say = (s) => (s === 'MIA' ? s : s.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase()).replace(/ Of /g, ' of '));

// a level somewhere far away: switch it on, look from there
const level = (get, view, on, off) => () => { const lv = get(); if (!lv) return null; const own = mine(lv); if (!own && on) on(lv); return { cam: view(lv), zone: lv, off: own || !off ? null : () => off(lv) }; };
const from = (p, y = 1.85, pitch = -0.05) => ({ x: p.x, y, z: p.z, yaw: p.yaw, pitch });
const grp = (on) => (lv) => { (lv.group || lv.mesh).visible = on; };

// a room in the city itself, seen from just inside its front door
function indoors(p, side = 0.7) {
  const sx = -Math.sin(p.yaw), sz = -Math.cos(p.yaw); let t = 0, r = null; for (; t < 14 && !r; t += 0.25) r = near(p.doorX + sx * t, 1.5, p.doorZ + sz * t); if (!r) return null;
  let far = t; while (far < t + 26 && near(p.doorX + sx * far, 1.5, p.doorZ + sz * far) === r) far += 0.5; const a = t + Math.min(1.1, (far - t) * 0.15), b = t + (far - t) * 0.72, x = p.doorX, z = p.doorZ; return at(x + sx * a - sz * side, 2.05, z + sz * a + sx * side, x + sx * b + sz * side * 0.6, 1.25, z + sz * b - sx * side * 0.6);
}
const city = (view) => () => ({ cam: view(), zone: null, out: true });
const reach = (x, y, z, a, max) => G.city.raycast(x, y, z, Math.sin(a), 0, Math.cos(a), max);
// in front of a building: back from its front (fx, fz) as far as the street allows, straight on or from the side
function front(fx, fz, yaw, d, up, ty, side = 0.25) {
  let best = null; for (const o of [side, -side, 0, 0.55, -0.55, 0.85, -0.85]) { const a = yaw + o; let r = Math.min(d, reach(fx, 1.6, fz, a, d + 1) - 0.8), x, z; for (;; r -= 1.5) { x = fx + Math.sin(a) * r; z = fz + Math.cos(a) * r; if (r < 9 || Math.min(reach(x, 1.6, z, a + PI / 2, 5), reach(x, 1.6, z, a - PI / 2, 5)) > 4.5) break; } const s = r - Math.abs(o) * d * 0.12; if (!best || s > best.s + 0.5) best = { s, x, z }; if (r >= d * 0.97) break; }
  return at(best.x, Math.max(0, G.map.groundY(best.x, best.z, 60)) + up, best.z, fx, ty, fz);
}
// a neighborhood: the nearest open spot to its middle, looking down the street
function street(x, z) {
  let best = null; for (let r = 0; r <= 90; r += 9) { const n = r ? Math.max(6, Math.round(r / 5)) : 1; for (let i = 0; i < n; i++) {
    const a = (i / n) * PI * 2, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r, g = G.map.groundY(px, pz, 60); if (g < -0.4 || g > 6 || near(px, g + 1.5, pz)) continue; let lo = 99, far = 0, yaw = 0, sum = 0; for (let k = 0; k < 12; k++) { const b = (k / 12) * PI * 2, d = reach(px, g + 1.6, pz, b, 90); lo = Math.min(lo, d); sum += Math.min(d, 40); if (d > far) { far = d; yaw = b; } }
    if (lo < 4) continue; const s = Math.min(far, 80) + sum * 0.05 - r * 0.7; if (!best || s > best.s) best = { s, x: px, y: Math.max(0, g) + 1.75, z: pz, yaw }; } if (best && best.s > 60 - r * 0.2) break; }
  return best ? { x: best.x, y: best.y, z: best.z, yaw: best.yaw, pitch: 0.02 } : { x, y: Math.max(0, G.map.groundY(x, z, 60)) + 1.7, z, yaw: 0, pitch: 0 };
}
// a floor upstairs in a tower
const upstairs = (H, key, make, view, after) => () => {
  const at0 = G.homes.at, fl = G.homes.floor(H, key, make), own = at0 && at0.fl === fl; if (!own) { fl.mesh.visible = true; if (fl.glass) fl.glass.visible = true; } const more = after && after(fl, own); return { cam: view(fl), zone: fl, floor: fl.floorRef, off: own ? null : () => { fl.mesh.visible = false; if (fl.glass) fl.glass.visible = false; if (more) more(); } };
};

let LIST = null;
export const rooms = () => LIST || (LIST = build());
export const roomOf = (k) => rooms().find((r) => r.k === k) || null;

function build() {
  const out = [], add = (g, k, n, s, i, go) => out.push({ g, k, n, s, i, go, q: (n + ' ' + s).toLowerCase() }), M = G.map, homes = M.homes, area = (x, z) => M.districtAt(x, z) || 'Miami', seen = new Set();
  // ---------------------------------------------------------- outside
  for (const [n, x, z, deep] of NAMES) if (!deep) add('area', 'n:' + n, say(n), 'Neighborhood', 'home', city(() => street(x, z)));
  for (const k of KEYS) { const x = (k.x0 + k.x1) / 2, z = (k.z0 + k.z1) / 2; add('area', 'key:' + k.name, k.name, 'The Keys', 'palm', city(() => street(x, z))); }
  add('area', 'aurelia', 'Isla Aurelia from above', 'Over the golf course', 'palm', city(() => at(HOME.x + 40, 46, HOME.z - 210, HOME.x + 90, 0, HOME.z - 40)));
  for (const H of homes) { add('build', 'o:' + H.id, H.name, area(H.cx, H.cz), 'tower', city(() => { const s = Math.sin(H.yaw), c = Math.cos(H.yaw); return front(H.doorX + s * 1.5, H.doorZ + c * 1.5, H.yaw, 40, 3.4, Math.min(13, H.h * 0.24), 0.4); })); seen.add(H.name); }
  for (const p of M.pois) if (p.doorX !== undefined && p.type !== 'garage' && !seen.has(p.name)) { seen.add(p.name); const sx = Math.sin(p.yaw), sz = Math.cos(p.yaw), d = Math.max(12, Math.min(30, (p.W || 14) * 0.85)); add('build', 'p:' + p.id, p.name, area(p.doorX, p.doorZ), { bank: 'bank', shop: 'store', police: 'shield' }[p.type] || 'store', city(() => front(p.doorX + sx * 1.2, p.doorZ + sz * 1.2, p.yaw, d, 2, 2.8))); }
  for (const [n, P] of [['Casa Aurelia', HOME], ['Whitlock House', NEIGHBOR]]) add('build', 'v:' + n, n, 'Isla Aurelia', 'home', city(() => at(P.x + 6, 3, P.z - 44, P.x, 4, P.z)));

  // ---------------------------------------------------------- homes and offices
  const SZ = { S: [11, 9], M: [15, 11], L: [21, 14], XL: [28, 22] }, KIND = { S: 'Studio', M: 'One bedroom', L: 'Two bedrooms', XL: 'Penthouse' };
  for (const H of homes) {
    const R = H.W / 2 - 0.65, Fz = H.D / 2 - 0.65, off = !!H.office || /^off-/.test(H.id), g = off ? 'office' : 'home', TOP = { floor: 'top' };
    if (off) add('office', 'off:' + H.id, H.name, 'The office upstairs', 'book', () => { const Y = G.homes.unitY(H, TOP); return upstairs(H, 'office', () => G.offices.buildFloor(H, Y), () => local(frameOf(H), Y)(-R + 2, 2.4, Fz - 9, R * 0.4, 1, -Fz * 0.5), (fl, own) => { if (own) return null; G.offices.showUp(H); return () => { if (!G.offices.inOffice()) G.offices.showUp(null); }; })(); });
    for (const u of H.units || []) {
      if (H.id === 'towah') { add('home', 'suite', u.name, H.name, 'star', () => { const Y = G.homes.unitY(H, u), T = G.tonyTower; return upstairs(H, 'tsuite', () => T.buildSuite(H, Y), (fl) => (fl.spawn ? Object.assign({ x: fl.spawn[0], z: fl.spawn[1], yaw: fl.spawnYaw || 0, pitch: -0.06 }, { y: Y + 1.85 }) : local(frameOf(H), Y)(0, 2, Fz - 2, 0, 1.2, -Fz)), (fl, own) => { const t = T.toys && T.toys.grp, was = t && t.visible; if (t) t.visible = true; return () => { if (t) t.visible = was; }; })(); }); continue; }
      add('home', 'u:' + u.id, u.name, `${H.name}, ${KIND[u.size]}`, 'home', () => { const Y = G.homes.unitY(H, u), s = SZ[u.size], x0 = Math.max(-R, R - s[0]), z0 = Math.max(-Fz, Fz - s[1]), w = R - x0, d = Fz - z0; return upstairs(H, 'unit:' + u.id, () => G.homes.makeUnit(H, u), () => local(frameOf(H), Y)(x0 + w * 0.62, 1.95, Fz - 1.2, x0 + 2.4, 0.95, z0 + d * 0.4))(); });
    }
    if (H.gym) add('home', 'gym:' + H.id, H.name + ' gym', area(H.cx, H.cz), 'bolt', () => { const Y = G.homes.gymY(), r = Math.min(12, R), z0 = Math.max(-Fz, Fz - 16); return upstairs(H, 'gym', () => G.homes.makeGym(H), () => local(frameOf(H), Y)(r - 1.4, 2.3, Fz - 1.4, -r * 0.4, 0.9, z0 + 4))(); });
    if (H.id === 'equalix') {
      add('office', 'eqx', 'Equalix headquarters', H.name, 'tower', () => { const Y = G.homes.unitY(H, TOP) - 2.2; return upstairs(H, 'eqx', () => G.equalix.buildFloor(H, Y), (fl) => ({ x: fl.spawn[0], y: fl.y + 1.85, z: fl.spawn[1], yaw: fl.spawnYaw || 0, pitch: -0.05 }))(); });
      add('office', 'eqxtrade', 'The trading floor', H.name, 'cash', () => upstairs(H, 'eqxtrade', () => buildTrade(H, G.margin.FY), (fl) => ({ x: fl.spawn[0], y: fl.y + 1.85, z: fl.spawn[1], yaw: fl.spawnYaw || 0, pitch: -0.05 }))());
    }
    add(g, 'lob:' + H.id, H.name + ' lobby', area(H.cx, H.cz), 'door', city(() => indoors(H) || local(frameOf(H))(1.5, 2.1, H.D / 2 - 1.5, 0, 1.3, H.D / 2 - 9)));
    if (H.roof && H.roofElev) add(g, 'roof:' + H.id, H.name + ' roof', H.roof === 'pool' ? 'The rooftop pool' : H.roof === 'bar' ? 'The rooftop bar' : 'The roof', 'sun', () => { const Y = H.h, c = local(frameOf(H), Y), q = [[-1, -1], [1, 1], [-1, 1], [1, -1]].map(([a, b]) => poiToWorld(frameOf(H), a * (H.W / 2 - 0.4), b * (H.D / 2 - 0.4))), X = q.map((v) => v[0]), Z = q.map((v) => v[1]); return { cam: c(H.W * 0.36, 2.4, H.D * 0.36, -H.W * 0.2, 0.7, -H.D * 0.2), zone: () => null, floor: { y: Y, x0: Math.min(...X), x1: Math.max(...X), z0: Math.min(...Z), z1: Math.max(...Z) } }; });
  }

  // ---------------------------------------------------------- garages, shops, banks
  const garage = (g) => () => { const it = G.garage.build(g.index, g); return { cam: at(it.ox - it.W * 0.36, 2.6, it.oz + it.D * 0.42, it.ox + 2, 1.2, it.oz - it.D * 0.2), zone: it, keep: true }; };
  for (const g of G.garage.list) add('garage', 'g:' + g.index, g.name, area(g.cx, g.cz), 'garage', garage(g)); for (const g of G.garage.bonus) add('garage', 'g:' + g.index, g.name.replace(/ garage$/, '') + ' garage', g.office ? 'Under the office' : 'For residents', 'garage', garage(g));
  const had = new Set(); for (const p of M.pois) if (/^(shop|bank|autoshop|warehouse)$/.test(p.type) && p.doorX !== undefined && !had.has(p.name)) { if (p.type === 'warehouse') continue; had.add(p.name); if (!indoors(p)) continue; add('shop', 'i:' + p.id, p.name, { bank: 'Bank, vault door', autoshop: 'Car workshop' }[p.type] || area(p.cx, p.cz), p.type === 'bank' ? 'bank' : p.type === 'autoshop' ? 'garage' : 'store', city(() => indoors(p, p.type === 'shop' ? 1.4 : 2))); }
  add('shop', 'eqshop', 'Equalix store', 'What Part Two leaves behind', 'store', () => { const own = G.eqshop.open; if (!own) G.eqshop.show(true); return { cam: at(...shopAt(2.7, 2, 1.5), ...shopAt(-1.6, 1.1, -1.4)), zone: null, off: own ? null : () => G.eqshop.show(false) }; });

  // ---------------------------------------------------------- nightlife
  const cas = M.pois.find((p) => p.type === 'casino'), pat = M.pois.find((p) => p.sub === 'patio'), hop = M.pois.find((p) => p.sub === 'hopcity');
  if (cas) add('night', 'casino', cas.name, 'The casino floor', 'star', city(() => indoors(cas, 2) || local(cas)(3, 2.6, cas.D / 2 - 3, 0, 1.4, -cas.D / 4)));
  if (pat) add('night', 'patio', pat.name, area(pat.cx, pat.cz), 'music', city(() => { const r = pat.hq.rect; return at(r.x0 + (r.x1 - r.x0) * 0.86, 2.2, r.z0 + (r.z1 - r.z0) * 0.86, r.x0 + (r.x1 - r.x0) * 0.3, 1.2, r.z0 + (r.z1 - r.z0) * 0.3); }));
  if (hop) add('night', 'hop', hop.name, area(hop.cx, hop.cz), 'garage', city(() => indoors(hop, 2) || local(hop)(2, 2.2, hop.D / 2 - 2, 0, 1.2, -2)));
  add('night', 'undr', 'UNDR', 'Under the city', 'music', () => { const H = G.homes, own = !!H.club && mine(H.club), cl = own ? H.club : H.showClub(true); return { cam: { x: cl.spawn[0] + 1.5, y: 2.3, z: cl.spawn[1] - 1, yaw: PI - 0.12, pitch: -0.06 }, zone: cl, off: own ? null : () => H.showClub(false) }; });
  for (const p of G.clubs.list) add('night', 'nc:' + p.id, p.name, area(p.cx, p.cz), 'music', () => {
    const C = G.clubs, sc = C.scene; if (C.at && C.at.id !== p.id) { G.ui.toast('Photo Studio', 'You are standing in another nightclub. Leave that one first.'); return null; } const own = !!C.at; if (!own && C.built && C.built.id !== p.id) { dropInside(sc, C.built); C.built = null; } const I = C.built || (C.built = clubInside(sc, p));
    if (!own) { I.open = true; showInside(I, true, true); C.people(I, true); lightInside(I, 17.35, 0.8, 1); } return { cam: at(CLUB.ox + 9, 2.6, CLUB.oz + 14.6, CLUB.ox - 2, 1.9, CLUB.oz - 8), zone: I, off: own ? null : () => { for (const c of I.npcs) G.npc.remove(c); I.npcs = []; C.dez = null; showInside(I, false, true); } };
  });

  // ---------------------------------------------------------- mansions
  const casa = (k, n, s, a) => add('villa', k, n, s, 'home', () => { const Q = G.mansions, was = !!Q.I; Q.keep = true; Q.wake(); const [x, z] = toWorld(a[0], a[2]), [tx, tz] = toWorld(a[3], a[5]); return { cam: at(x, a[1], z, tx, a[4], tz), zone: null, off: () => { Q.keep = false; if (!was) Q.sleepHouse(); } }; });
  casa('casa', 'Casa Aurelia, great room', 'Isla Aurelia', [0, 2.2, 9.2, 0, 2.2, 0]); casa('casa2', 'Casa Aurelia, bedroom', 'Isla Aurelia', [-20.6, 5.9, -6.6, -12, 4.7, -2.4]); casa('casa3', 'Casa Aurelia, garden', 'Isla Aurelia', [16, 4, -38, 0, 3, -8]);
  for (const E of M.estates || []) add('villa', 'est:' + E.i, E.name, E.isleName, 'home', () => {
    const Q = G.estates, open = Q.open, own = open && open.E === E, had0 = Q.runs.has(E.i); if (!own) Q.show(E); const P = housePlan(E), [x, z] = P.at(P.H - 1.6, -P.Q + 1.6), [tx, tz] = P.at(-P.H * 0.35, P.Q * 0.4);
    return { cam: at(x, 2.1, z, tx, 1.3, tz), zone: null, off: own ? null : () => { const r = Q.open; if (r && r.E === E) Q.hide(); if (!had0 && Q.runs.has(E.i)) Q.drop(Q.runs.get(E.i)); if (open) Q.show(open.E); } };
  });
  for (const [k, n, a] of [['casanegra', 'Casa Negra, the hall', [0, 2.3, -17, 0, 1.6, 0]], ['casanegra2', 'Casa Negra, the study', [-24, 2.4, -16, -10, 1.4, 0]], ['casanegra3', 'Casa Negra, the vault', [1.2, 1.9, 2.7, 3.7, 1.8, 8]]]) add('villa', k, n, k === 'casanegra3' ? 'The Island Raid, vault door' : 'The Island Raid', 'mask', level(() => G.islandRaid.ensureHouse(), (l) => inL(l.L)(...a), () => G.islandRaid.showHouse(true), () => G.islandRaid.showHouse(false)));

  // ---------------------------------------------------------- bases
  for (const B of G.bases.list) for (const [k, n, i, a] of [['h', 'the hangar', 'heli', [-20, 4.5, 20, -52, 2, -8]], ['l', 'front desk', 'door', [9.8, 2.6, 6.5, 19, 1.4, -8]], ['c', 'the corridor', 'door', [32, 2.2, 0, 50, 1.6, 0]], ['p', 'planning room', 'mask', [88, 3.4, 9, 97, 2.6, -13]]]) add('base', 'b:' + B.id + k, `${B.name}, ${n}`, 'Underground', i, () => {
    const S = G.bases, own = S.at === B, I = S.ensure(B), real = () => (S.at === B && S.inst ? S.inst.ups : (G.save.data.baseUps || {})[B.id] || []), parts = [I.mesh, B.inPad, B.inHatch]; if (!own) { for (const m of parts) if (m) m.visible = true; S.applyUps(B, S.UPGRADES.map((u) => u.id || u.k || u)); }
    return { cam: at(B.ox + a[0], a[1], B.oz + a[2], B.ox + a[3], a[4], B.oz + a[5]), zone: (c) => S.roomAt(B, c.x, c.z), off: own ? null : () => { for (const m of parts) if (m) m.visible = false; S.applyUps(B, real()); } };
  });
  add('base', 'hideout', 'The hideout', 'Under Wynwood', 'lock', city(() => at(465, 2.4, 348.5, 465, 1.2, 330)));
  add('base', 'skyhangar', 'Sky Hangar', 'Under the nightclubs', 'heli', () => { const Q = G.hangar, own = mine(Q.room); if (!own) Q.show(true); return { cam: at(7600, 5, 400 + 26, 7600, 3, 400 - 10), zone: Q.room, off: own ? null : () => Q.show(false) }; });
  add('base', 'veil', 'Station Veil, operations', 'Ironveil', 'aim', () => { const Q = G.ironveil, own = mine(Q.room); Q.ops = Q.ops || opsRoom(Q.scene); if (!own) Q.ops.show(true); return { cam: at(7600, 2.4, 800 + 15.4, 7600, 1.8, 800 - 8), zone: Q.room, off: own ? null : () => Q.ops.show(false) }; });

  // ---------------------------------------------------------- heists
  for (const p of M.pois) if (p.type === 'warehouse') add('heist', 'w:' + p.id, p.name, 'Heist headquarters', 'mask', city(() => local(p)(8.6, 2.4, p.D / 2 - 3, 3, 2.2, -p.D / 2)));
  const H0 = { casino: 'The loft', spree: 'The back of a garage', gov: 'The operations room', mil: 'The field bunker', island: 'The office', bunker: 'The submarine room' };
  for (const k in H0) add('heist', 'lob:' + k, H0[k], 'Where the crew gets ready', 'people', () => { const me = { id: 'me', name: 'You', look: G.save.data.look }, S = G.heists.lobbyState(true, 'me', 'You', { kind: k, approach: 'stealth', stores: [] }, 'Wynwood Warehouse', [me]), st = buildRoom(G.R.scene, S); return { cam: at(LX + 4.6, 2.3, LZ + 3.9, LX - 0.6, 1.3, LZ - 2.8), zone: st, off: () => st.dispose() }; });
  const lvl = (id, n, s, view) => add('heist', 'l:' + id, n, s, 'lock', level(() => G.heists.lvl(id), view, () => { G.heists.showAll(id); if (id === 'B2' || id === 'GV') G.heists.ensureLootMeshes(id, new Set()); }, () => { G.heists.showAll(null); if (id === 'B2' || id === 'GV') G.heists.dropLoot(); }));
  lvl('P1', 'Casino parking, level 1', 'Casino Heist', (l) => from(l.pts.fromStreet)); lvl('P2', 'Casino parking, level 2', 'Casino Heist', (l) => from(l.pts.fromP1)); lvl('B1', 'Casino back rooms', 'Casino Heist', (l) => from(l.pts.fromP2)); lvl('B2', 'The casino vault', 'Casino Heist, vault door', (l) => inL(l.L)(9, 2.6, 13, 0, 1.9, -6));
  lvl('G1', 'Government Tower, lobby', 'Government Raid', (l) => from(l.pts.fromStreet)); lvl('G2', 'Government Tower, offices', 'Government Raid', (l) => from(l.pts.fromG1)); lvl('GV', 'The government vault', 'Government Raid, vault door', (l) => inL(l.L)(10, 2.7, 13, 0, 2, -8));
  const voss = (k, n, view) => add('heist', 'voss' + k, n, 'The AI Takedown', 'bolt', level(() => G.aitakedown.ensureBunker(), view, (l) => showVossBunker(l, true), (l) => showVossBunker(l, false)));
  voss('a', 'Voss Dynamics, atrium', (l) => from(l.pts.fromSurface)); voss('b', 'Voss Dynamics, the core', (l) => inL(l.L)(9, 2.6, -30, 0, 2.2, -46));
  const bunk = (k, n, w, view) => add('heist', k, n, k === 'bk2' ? 'The Bunker Raid, vault door' : 'The Bunker Raid', w === 'sea' ? 'boat' : 'lock', level(() => { G.bunker.ensure(); return w === 'sea' ? G.bunker.sea : G.bunker.bk; }, view, () => G.bunker.show(w), () => G.bunker.show(null)));
  bunk('bk1', 'Tores bunker, submarine pen', 'bunk', (l) => inL(l.L)(-12, 4.2, -26, 4, 1.5, -46)); bunk('bk2', 'Tores bunker, the vault', 'bunk', (l) => inL(l.L)(-4, 2.4, 34, 1, 1.8, 52)); bunk('sea', 'The sea bed', 'sea', (l) => inL(l.L)(6, 7, 84, 0, 5, 112));
  add('heist', 'miaplan', 'Pixel\'s planning room', 'MIA Infiltration', 'mask', level(() => { G.miaplan.ensure(); return G.miaplan.lv; }, (l) => inL(l.L)(0, 2.3, 11.2, 0, 1.9, -4), () => G.miaplan.show(true), () => G.miaplan.show(false)));
  const mia = (w, n, view, k = w) => add('heist', 'mia' + k, n, k === 'V' ? 'MIA Infiltration, vault door' : 'MIA Infiltration', 'box', level(() => { G.miaheist.ensure(); return G.miaheist.lv(w); }, view, () => G.miaheist.show(w), () => G.miaheist.show(null)));
  mia('A', 'MIA, cargo hall', (l) => inL(l.L)(-10, 5.5, 16, 8, 1, -10)); mia('B', 'MIA, baggage hall', (l) => inL(l.L)(-6, 2.6, 12, 10, 1.4, -6)); mia('C', 'MIA, level -3', (l) => inL(l.L)(4, 2.6, 34, 0, 1.8, 6)); mia('C', 'MIA, the vault', (l) => inL(l.L)(3.4, 2.1, -11, -0.6, 2.6, -22), 'V');
  const mor = (n, k, t, view) => add('heist', k, t, 'Your submarine', 'boat', level(() => { G.moray.ensure(); return n === 1 ? G.moray.d1 : G.moray.d2; }, view, () => G.moray.show(n), () => G.moray.hide()));
  mor(1, 'mor1', 'The Moray, bridge', (l) => inL(l.L)(0.3, 2, 8, 0, 1.3, 16)); mor(2, 'mor2', 'The Moray, moon pool', (l) => inL(l.L)(5.6, 3.4, 11, -1, 0.6, -4));
  add('heist', 'salazar', 'Salazar\'s warehouse', 'End of the Road', 'mask', level(() => { G.endRoad.ensure(); return G.endRoad.wh; }, (l) => inL(l.L)(3, 2.4, 15, -4, 1.6, -6), grp(true), grp(false)));
  add('heist', 'cold', 'Federal evidence storage', 'Cold Storage', 'box', level(() => G.cold.hall(), (l) => inL(l.L)(-20, 3, 15, 0, 1.6, -4), grp(true), grp(false)));
  add('heist', 'auction', 'Castellane & Daughters', 'The auction house', 'gem', level(() => G.auction.hall(), (l) => inL(l.L)(9, 3, 14, -2, 2, -8), grp(true), grp(false)));

  // ---------------------------------------------------------- story
  add('story', 'tonyhq', 'Tony\'s hideout', 'End of the Road', 'home', level(() => { G.endRoad.ensure(); return G.endRoad.hq; }, (l) => inL(l.L)(-0.4, 2.3, -12.8, 1, 1.4, 4), () => G.endRoad.set('hq'), () => G.endRoad.set(null)));
  add('story', 'backroom', 'Tony\'s backroom', 'Tony\'s story', 'door', level(() => { G.tonyStory.ensure(); return G.tonyStory.lv; }, (l) => inL(l.L)(4.4, 2, 3.2, -2, 1.1, -2), () => { G.tonyStory.group.visible = true; }, () => { G.tonyStory.group.visible = false; }));
  add('story', 'jet', 'Whright One', 'The private jet', 'plane', level(() => { G.equalix.ensureCabin(); return G.equalix.cabin; }, (l) => inL(l.L)(0, 1.75, 5.4, 0, 1.0, -5), () => G.equalix.showCabin(true), () => G.equalix.showCabin(false)));
  const hol = (b, n, view) => add('story', 'hol' + b, n, 'The Hollow', 'lock', level(() => { G.hollow.ensure(); return G.hollow.lv[b]; }, view, (l) => { grp(true)(l); if (b === 'b2') G.hollow.lightsOn(l, 4); }, grp(false)));
  hol('b1', 'The Hollow, hangar', (l) => inL(l.L)(-26, 4.5, 18, 2, 2, -4)); hol('b2', 'The Hollow, planning room', (l) => inL(l.L)(12, 3, 11, -3, 1.6, -4)); hol('b3', 'The Hollow, living quarters', (l) => inL(l.L)(-14, 2.4, -10, -4, 1.2, 0));
  add('story', 'b7', 'Lunch for six', 'The last meeting', 'people', level(() => G.meeting.hall(), (l) => inL(l.L)(6.6, 2.4, 6.6, -1.5, 1.1, -1.5), grp(true), grp(false)));

  // ---------------------------------------------------------- airport, trains, boats
  add('air', 't1', 'MIA terminal, the hall', 'Miami International', 'plane', city(() => at(-782, 3.4, -1008, -712, 2.6, -1046))); add('air', 't2', 'MIA terminal, upstairs', 'Miami International', 'plane', city(() => at(-640, 8.6, -1042, -712, 7.4, -1056))); add('air', 't3', 'MIA terminal, the gates', 'Concourse D', 'plane', city(() => at(-812, 8.2, -1034, -872, 7.2, -1052)));
  for (const h of AIRPORT.hangars) add('air', 'hg:' + h.id, h.name, 'Miami International', 'plane', city(() => { const z0 = h.z - h.d / 2; return at(h.x + h.w * 0.34, 4.2, z0 + 1.5, h.x - 1, 2.4, h.z + 3); }));
  for (const A of G.airfields.list) { const f = () => G.airfields.byId(A.id || (A.A && A.A.id)); const F0 = f(); if (!F0) continue; for (const [k, n, a] of [['a', 'the hangar', [27, 6.4, 24, -6, 1.6, 2]], ['b', 'upstairs', [-20, 8.6, 6, -14, 6, -22]]]) add('air', 'af' + k + ':' + F0.A.id, `${F0.A.name}, ${n}`, 'Airfield', 'plane', city(() => { const { P } = f(), [x, z] = P.at(a[0], a[2]), [tx, tz] = P.at(a[3], a[5]); return at(x, a[1], z, tx, a[4], tz); })); }
  for (const [k, n, r, z] of [['x1', 'Airport Express, first class', 'front', -7.6], ['x2', 'Airport Express, the lounge', 'front', 7.6], ['x3', 'Airport Express, the buffet car', 'rear', 7.6], ['x4', 'Airport Express, economy', 'rear', -7.6]]) add('air', k, n, 'On the metro line', 'people', () => {
    const T = G.express.train(), own = T.front.mesh.visible; if (!own) { T.show(true); T.jump(T.lo + 420, 0); } const g = T[r].mesh; g.updateMatrixWorld(true); const V = (x, y, q) => g.position.clone().set(x, y, q).applyMatrix4(g.matrixWorld), a = V(0.05, 2.55, z - 5.6), b = V(0, 1.9, z + 5), L = []; for (let i = -6; i <= 6; i += 3) { const p = V(0, 3.2, z + i); L.push(p.x, p.y, p.z); }
    return { cam: at(a.x, a.y, a.z, b.x, b.y, b.z), zone: { lights: L, mood: { sky: 0xdfe8f4, amb: 1.1, lamp: 0xfff0dc, pow: 0.5 }, near: [a.x, a.z, 16] }, floor: { y: a.y - 1.6, x0: Math.min(a.x, b.x) - 8, x1: Math.max(a.x, b.x) + 8, z0: Math.min(a.z, b.z) - 8, z1: Math.max(a.z, b.z) + 8 }, off: own ? null : () => T.show(false) };
  });
  add('air', 'port', PORT.name, 'The container port', 'boat', city(() => at(PORT.sub.x + 14, 4, PORT.sub.z + 28, PORT.sub.x, 1, PORT.sub.z)));
  return out;
}
