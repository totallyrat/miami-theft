// Guides: buy a place and the camera takes you round it, once. What it shows depends on what you bought (a flat, an
// office, a warehouse, a base, a hangar, an airfield, the port), and the box beside the map tells you what everything is
// for, a size larger than usual. You stay where you are: only the camera travels, so it works on every quality setting.
//   G.guides.show(kind, id)    kinds: home, gym, office, warehouse, base, hangar, airfield, port
import { G, bus, clamp, escapeHtml } from './game.js';
import { poiToWorld, AIRPORT, PORT } from './map.js';
import { frameOf } from './buildings.js';
import { ico } from './icons.js';
import { dolly } from './moray.js';
import { MANSION } from './mansions.js';
import { HOME } from './aurelia.js';
import { toWorld } from './aureliamansion.js';

const E = escapeHtml, SIZE = { S: 'A studio', M: 'One bedroom', L: 'Two bedrooms', XL: 'The whole top floor' };
// a shot: [from, to, seconds, title, text, icon]; from / to: camera x y z, then what it looks at x y z
const words = (t) => clamp(2.3 + t.length * 0.047, 3.6, 7.5);

export class Guides {
  constructor() {
    this.queue = null; this.on = false; this.zoneOn = false; this.zone = null; this.at = null;
    this.box = document.createElement('div'); this.box.id = 'guide'; this.box.style.display = 'none';
  }
  // after buying: wait until the shop is closed and nothing else is going on, then go
  show(kind, id) { this.queue = { kind, id, t: 0.5 }; if (G.ui.dialogOpen) setTimeout(() => { if (this.queue && G.ui.dialogOpen) G.ui.closeDialog(); }, 350); }
  ready() {
    const P = G.player, v = P.vehicle; if (P.state !== 'alive' || G.cutscene.active || G.ui.dialogOpen || G.minimap.isOpen || G.police.stars > 0 || P.cinematic) return false;
    if ((G.heists && (G.heists.job || G.heists.lobby.open)) || (G.missions && G.missions.active) || (G.races && G.races.active) || (G.airRaces && G.airRaces.active) || G.facetime.state || (G.endRoad && G.endRoad.mode) || (G.sea && G.sea.dive)) return false;
    return !v || ((!v.def.fly || v.grounded) && Math.abs(v.speed) < 3) || !!(v.driver && v.driver !== P.char);
  }
  update(dt) {
    const q = this.queue; if (q && !this.on) { q.t -= dt; q.age = (q.age || 0) + dt; if (q.age > 900) this.queue = null; else if (q.t <= 0) { if (this.ready()) { this.queue = null; this.play(q.kind, q.id); } else q.t = 0.4; } }
    if (this.on && this.zoneOn) { const c = G.camera.position; this.zone = this.room ? this.room(c.x, c.z, c.y) : this.near(c); }
  }
  // which room the camera is in (main.js asks for it, so a room is lit the way it is when you stand in it)
  near(c) { for (const r of G.indoors) if (c.x > r.x0 && c.x < r.x1 && c.z > r.z0 && c.z < r.z1 && c.y < r.h && (!r.test || r.test(c.x, c.z))) return r; return null; }
  play(kind, id) {
    const T = TOURS[kind] && TOURS[kind](id); if (!T) return false;
    const CS = G.cutscene, self = this, P = G.player, n = T.shots.length;
    if (G.phone.open) G.phone.toggle(false);
    this.on = true; this.zoneOn = true; this.room = null; this.zone = null; this.at = T.at; this.undo = []; document.body.classList.add('guide');
    const host = document.getElementById('hud'); if (this.box.parentNode !== host) host.appendChild(this.box);
    CS.play('guide', function* () {
      const a = this.active; let first = true;
      for (let i = 0; i < n; i++) {
        const s = T.shots[i], secs = s.secs || words(s.text);
        if (s.before && !a.skipping) { if (!first) { G.ui.fade(); } s.before(self); }
        self.room = s.room || null;
        const c = s.cam; CS.cut(...c[0]); self.say(T, s, i, n); first = false;
        if (c.length === 2) dolly(CS, c[0], c[1], secs + 0.6); else if (c.length > 2) glideBy(CS, c, secs + 0.6);
        yield secs;
      }
    }, () => { while (self.undo.length) self.undo.pop()(); self.on = self.zoneOn = false; self.zone = self.room = self.at = null; self.box.style.display = 'none'; document.body.classList.remove('guide'); G.ui.fade(); P.aiming = false; if (T.after) T.after(); });
    return true;
  }
  say(T, s, i, n) {
    const b = this.box; b.style.display = 'flex';
    b.innerHTML = `<em>${ico(s.icon || T.icon)}</em><div><small>${E(T.name)}</small><h4>${E(s.title)}</h4><p>${E(s.text)}</p><i>${Array.from({ length: n }, (_, k) => `<u${k <= i ? ' class="on"' : ''}></u>`).join('')}</i></div>`;
    if (b.animate) b.animate([{ transform: 'translateX(-22px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 320, easing: 'cubic-bezier(0.2, 0.8, 0.25, 1)' });
    bus.emit('sound', 'click');
  }
  // things a tour switches on have to go off again afterwards
  lend(o, k, v) { if (!o) return; const was = o[k]; if (was === v) return; o[k] = v; this.undo.push(() => { o[k] = was; }); }
}
// through several points at one speed, softly round the corners
function glideBy(CS, pts, secs) {
  let t = 0; const c = CS.cam, n = pts.length - 1, at = (i, k) => pts[clamp(i, 0, n)][k];
  CS.tasks.push((dt) => { t = Math.min(secs, t + dt); const q = t / secs, e = q * q * (3 - 2 * q) * 0.5 + q * 0.5, u = e * n, i = Math.min(n - 1, Math.floor(u)), f = u - i, f2 = f * f, f3 = f2 * f, v = [];
    for (let k = 0; k < 6; k++) { const p0 = at(i - 1, k), p1 = at(i, k), p2 = at(i + 1, k), p3 = at(i + 2, k); v.push(0.5 * (2 * p1 + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f2 + (3 * p1 - p0 - 3 * p2 + p3) * f3)); }
    c.tPos.set(v[0], v[1], v[2]); c.tLook.set(v[3], v[4], v[5]); c.lerp = 99; return t >= secs; });
}

// ================================================================ the tours
const local = (fr, Y = 0) => (lx, y, lz, tx, ty, tz) => { const [a, b] = poiToWorld(fr, lx, lz), [c, d] = poiToWorld(fr, tx, tz); return [a, Y + y, b, c, Y + ty, d]; };
const homeOf = (id) => G.map.homes.find((h) => h.id === id);
// a tower from the street: up the front to the floor that's yours
function towerShot(H, Y, title, text, icon) {
  const c = local(frameOf(H)), r = Math.max(H.W, H.D) * 0.5, y = Math.min(Y + 6, H.h + 14);
  return { title, text, icon, secs: Math.max(5, words(text)), cam: [c(r + 26, 5, H.D / 2 + 40, 0, Math.min(14, H.h * 0.4), 0), c(r + 20, 8 + y * 0.45, H.D / 2 + 34, 0, y * 0.5, 0), c(r + 8, y + 3, H.D / 2 + 24, 0, Y + 1, 0)] };
}
// show an upstairs floor (homes, offices) while the camera is in it
const floorOn = (H, key, make) => (g) => { const fl = G.homes.floor(H, key, make); g.lend(fl.mesh, 'visible', true); if (fl.glass) g.lend(fl.glass, 'visible', true); g.fl = fl; };

const TOURS = {
  mansion() {
    const c = (x, y, z, tx, ty, tz) => { const [a, b] = toWorld(x, z), [e, f] = toWorld(tx, tz); return [a, y, b, e, ty, f]; }, on = (g) => { G.mansions.keep = true; G.mansions.wake(); g.undo.push(() => { G.mansions.keep = false; }); };
    return { name: MANSION.name, icon: 'home', at: [HOME.x, HOME.z], after: () => G.minimap.setRoute(...G.mansions.pad, MANSION.name, true), shots: [
      { before: on, title: MANSION.name, text: 'Yours, from the street down to the dock. Come by ferry with your car, by boat, or land in the garden.', icon: 'home', cam: [c(34, 9, 44, 4, 4, 8), c(20, 5.5, 32, 0, 4, 8), c(2, 3.2, 26, 0, 4, 9)], secs: 6.6 },
      { title: 'The gate and the drive', text: 'The gate opens for you and for nobody else. A car you leave on the space marked in brass, or in the car gallery, is there again next time.', icon: 'car', cam: [c(16, 5, 27, 13.4, 0.6, 18), c(21, 3.4, 22, 28, 1.4, 5)], secs: 6.6 },
      { title: 'The great room', text: 'Through the hall, under the bridge, and there is the sea. The kitchen is on one side, the spa on the other.', icon: 'home', cam: [c(0, 2.2, 9.2, 0, 2.2, 0), c(0, 2.4, 3.2, 1.4, 2.0, -6), c(-6.6, 3.2, -6.2, 3, 2.2, -1)], secs: 7 },
      { title: 'Upstairs', text: 'Your bedroom looks over the water. Sleep until morning, change in the dressing room next door, or order something at the juice bar across the bridge.', icon: 'bed', cam: [c(-20.6, 5.9, -6.6, -12, 4.7, -2.4), c(-15, 5.7, 0.8, -12, 4.9, -7.8)], secs: 6.6 },
      { title: 'The garden', text: 'A long pool, a pavilion, a fire bowl, and steps down to a dock where your boat fits.', icon: 'palm', cam: [c(-26, 9, -44, 0, 1, -14), c(16, 7, -40, 0, 3, -8)], secs: 6.6 },
    ] };
  },
  home(id) {
    let H = null, u = null; for (const h of G.map.homes) for (const q of h.units) if (q.id === id) { H = h; u = q; } if (!H) return null;
    const B = G.homes, Y = B.unitY(H, u), R = H.W / 2 - 0.65, Fz = H.D / 2 - 0.65, SZ = { S: [11, 9], M: [15, 11], L: [21, 14], XL: [28, 22] }[u.size], x1 = R, z1 = Fz, x0 = Math.max(-R, R - SZ[0]), z0 = Math.max(-Fz, Fz - SZ[1]), w = x1 - x0, d = z1 - z0;
    const c = local(frameOf(H), Y), on = floorOn(H, 'unit:' + u.id, () => B.makeUnit(H, u)), room = () => B.floor(H, 'unit:' + u.id, () => B.makeUnit(H, u)), lz = z0 + d * 0.62, kx = x0 + 3.2 + Math.max(3.5, w * 0.35) / 2, mine = B.ownsIn(H);
    const s = [towerShot(H, Y, u.name, `${SIZE[u.size]} in ${G.map.districtAt(H.cx, H.cz) || 'Miami'}, ${u.floor === 'top' ? 'at the very top of the building' : `on floor ${B.floorNumber(H, u)}`}. The elevator in the lobby takes you up.`, 'home')];
    s.push({ before: on, room, title: 'The living room', text: `Yours to come back to. The stereo plays Vice FM, and the fridge in the kitchen gives you some health back.`, icon: 'home', cam: [c(x0 + w * 0.62, 2.1, z0 + d * 0.42, x0 + 1.6, 1.0, lz), c(x0 + w * 0.5, 1.9, z1 - 1.3, x0 + 2.4, 1.0, z0 + d * 0.4), c(x0 + w * 0.42, 1.8, z1 - 1.5, kx, 1.1, z0 + 0.8)] });
    s.push({ room, title: 'Bed and wardrobe', text: 'Sleep until morning to skip the night. Everything you buy in a clothes store hangs in the wardrobe.', icon: 'star', cam: [c(x1 - 5.2, 2.0, z1 - 0.9, x1 - 2.2, 0.8, z1 - 3.2), c(x1 - 4.6, 1.8, z0 + d * 0.5, x1 - 0.8, 1.1, z0 + 4.6)] });
    if (H.roof && H.roofElev) { const e = local(frameOf(H), H.h), k = Math.max(H.W, H.D) / 2; s.push({ before: (g) => { g.zoneOn = false; g.zone = null; }, title: H.roof === 'pool' ? 'The rooftop pool' : 'The rooftop terrace', text: `One more stop up in the elevator. ${H.roof === 'pool' ? 'Go for a swim, or ' : 'Look at the city, or '}jump off with a parachute if you have one.`, icon: 'star', cam: [e(k + 14, 13, k + 12, 0, 0, 0), e(-k * 0.2 + 6, 9, k + 15, 0, 0.5, 0)] }); }
    if (H.garage && mine) { s.push({ ...towerShot(H, 4, 'Private parking', 'There is a garage for ten cars under the building, only for people who live here. Drive up to the P sign by the door, or take the elevator down.', 'car'), cam: [local(frameOf(H))(H.W / 2 + 14, 4, H.D / 2 + 22, 0, 3, H.D / 2), local(frameOf(H))(-H.W / 4, 3.2, H.D / 2 + 20, 0, 2.6, H.D / 2)], secs: 5.2 }); s[s.length - 1].before = (g) => { g.zoneOn = true; }; }
    return { name: H.name, icon: 'home', at: [H.cx, H.cz], shots: s, after: () => G.minimap.setRoute(H.doorX, H.doorZ, H.name, true) };
  },
  gym(id) {
    const H = homeOf(id); if (!H) return null; const Y = G.homes.gymY(), c = local(frameOf(H), Y), R = Math.min(12, H.W / 2 - 0.65), Fz = H.D / 2 - 0.65, z0 = Math.max(-Fz, Fz - 16), key = 'gym', make = () => G.homes.makeGym(H);
    return { name: H.name, icon: 'bolt', at: [H.cx, H.cz], shots: [{ before: floorOn(H, key, make), room: () => G.homes.floor(H, key, make), title: 'The gym', text: 'Walk up to any machine and train. The more you do, the longer you can run and the harder you hit. The elevator in the lobby has a button for it now.', icon: 'bolt', cam: [c(R - 1.4, 2.3, Fz - 1.4, -R * 0.4, 0.9, z0 + 4), c(0, 2.0, Fz - 1.6, -R * 0.5, 0.9, z0 + 3), c(-R + 1.6, 2.2, Fz - 2.0, R * 0.5, 0.9, z0 + 4)] }] };
  },
  office(id) {
    const H = homeOf(id), O = G.offices; if (!H) return null; const Y = G.homes.unitY(H, { floor: 'top' }), R = H.W / 2 - 0.65, Fz = H.D / 2 - 0.65, x0 = -R, x1 = R, z0 = -Fz, z1 = Fz, c = local(frameOf(H), Y), make = () => O.buildFloor(H, Y), T = O.tier(H);
    const on = (g) => { floorOn(H, 'office', make)(g); O.showUp(H); g.undo.push(() => { if (!O.inOffice()) O.showUp(null); }); }, room = () => G.homes.floor(H, 'office', make);
    return { name: H.name, icon: 'book', at: [H.cx, H.cz], after: () => G.minimap.setRoute(H.doorX, H.doorZ, H.name, true), shots: [
      towerShot(H, Y, 'Your office', `The top floor of ${H.name}. The elevator in the lobby takes you up, and your company's name goes on the wall.`, 'book'),
      { before: on, room, title: 'Reception', text: 'Marisol runs the front desk. Call or text her and she sends a helicopter to wherever you are, or a car to take you anywhere.', icon: 'chat', cam: [c(3.4, 1.9, z0 + 4.4, 0, 1.2, z0 + 8.4), c(3.9, 2.0, z0 + 9.8, -0.6, 1.3, z0 + 7.6)] },
      { room, title: 'The planning screen', text: 'The big jobs start here: the Island Raid and the Security Van. Walk up to the screen to choose how you go in and who comes along.', icon: 'mask', cam: [c(x0 + 9.2, 2.2, 3.6, x0 + 1, 1.6, -2), c(x0 + 6.6, 1.9, -2.4, x0 + 1, 1.6, -2)] },
      { room, title: 'Your desk and the lounge', text: 'The computer on your desk is where you run the company, and the safe keeps count of what it made. On the other side there is a sofa, a bar and a wardrobe.', icon: 'cash', cam: [c(x0 + 11, 2.3, z1 - 1.8, x0 + 5.6, 0.9, 7.8), c(0.5, 2.3, z1 - 7.4, x1 - 5, 0.9, 0)] },
      { ...towerShot(H, 6, 'The garage', `${T.garage}, straight under the building. Your cars can live here, and the elevator goes down to them.`, 'car'), before: (g) => { g.room = null; }, secs: 4.8, cam: [local(frameOf(H))(H.W / 2 + 15, 4.5, H.D / 2 + 24, 0, 3, H.D / 2), local(frameOf(H))(-H.W / 3, 3.2, H.D / 2 + 20, 0, 2.6, H.D / 2)] },
    ] };
  },
  warehouse(id) {
    const p = G.map.pois.find((q) => q.type === 'warehouse' && q.id === id); if (!p) return null; const c = local(p), W = p.W / 2, D = p.D / 2;
    return { name: p.name, icon: 'mask', at: [p.cx, p.cz], after: () => G.minimap.setRoute(p.walkDoor[0], p.walkDoor[1], p.name, true), shots: [
      { title: 'Your warehouse', text: `Heist headquarters in ${G.map.districtAt(p.cx, p.cz) || 'Miami'}. The getaway car for every job waits by the roller door.`, cam: [c(W + 18, 11, D + 26, 0, 4, 0), c(4, 6.5, D + 21, 1, 4.2, D), c(9.5, 2.2, D + 8, 9.5, 1.8, D)], secs: 6.4 },
      { title: 'The big screen', text: 'Every heist starts on the back wall. Walk up, press Plan heist and go through the slides: how you go in, who comes along, and how not to get caught.', icon: 'mask', cam: [c(8.6, 2.4, D - 3, 5.75, 2.4, -D), c(5.9, 2.6, -D + 8.4, 5.75, 2.6, -D)] },
      { title: 'The gear lockers', text: 'On a loud job you load up here first: a rifle, a shotgun and armor for everybody.', icon: 'rifle', cam: [c(4.2, 2.1, -D + 7.4, W - 0.5, 1.4, -D + 4), c(8.6, 1.9, -D + 7.0, W - 0.5, 1.5, -D + 3.6)] },
      { title: 'The car bay', text: 'A lift, tools and a floor big enough for a van. After a job, bring everything back here to get paid.', icon: 'car', cam: [c(1.4, 2.6, 3.4, -8, 1.2, 1), c(-1.2, 3.0, 8.8, -8.5, 1.2, -3)] },
    ] };
  },
  nightclub(id) {
    const p = G.clubs.poi(id); if (!p) return null; const c = local(p), D = p.D / 2, H = 12;
    return { name: p.name, icon: 'music', at: [p.cx, p.cz], after: () => G.minimap.setRoute(p.clubDoor[0], p.clubDoor[1], p.name, true), shots: [
      { title: 'Your nightclub', text: `${G.map.districtAt(p.cx, p.cz) || 'Miami'}. Dez comes with the building and is waiting inside. One job, and the doors open.`, cam: [c(24, 9, D + 30, 0, 6, D), c(6, 4, D + 20, 0, 6.5, D), c(-4, 2.2, D + 11, 0, 4.5, D)], secs: 6.4 },
      { title: 'It earns while you play', text: 'More when it is popular and more at night. DJs, posters and sets you play yourself keep people coming. The money waits in the safe in the office.', icon: 'cash', cam: [c(-15, 3, D + 14, 0, 4, D), c(-7, 2.4, D + 9, 0, 3, D)] },
      { title: 'The roof opens', text: 'The whole of it. Forty metres down is the Sky Hangar: a pad for the Sky Emperor, a planning room and a terminal nobody will explain.', icon: 'heli', cam: [c(26, H + 18, D + 18, 0, H, 0), c(10, H + 26, 14, 0, H, 0)] },
    ] };
  },
  base(id) {
    const S = G.bases, B = S && S.byId(id); if (!B) return null; const o = [B.ox, B.oz], c = (x, y, z, tx, ty, tz) => [o[0] + x, y, o[1] + z, o[0] + tx, ty, o[1] + tz], s = (x, y, z, tx, ty, tz) => [B.x + x, y, B.z + z, B.x + tx, ty, B.z + tz];
    const room = (x, z) => S.roomAt(B, x, z), on = (g) => { const I = S.ensure(B); for (const m of [I.mesh, B.inPad, B.inHatch]) g.lend(m, 'visible', true); S.applyUps(B, S.at === B && S.inst ? S.inst.ups : (G.save.data.baseUps || {})[id] || []); };
    return { name: B.name, icon: 'lock', at: [B.x, B.z], after: () => G.minimap.setRoute(B.x, B.z, B.name, true), shots: [
      { title: 'The way in', text: 'From above it is a fence, a road and a round steel plate. Drive, land or walk onto the plate and it takes you down.', icon: 'lock', cam: [s(58, 34, 62, 0, 0, 0), s(30, 13, 34, 0, 0, 0)], secs: 6 },
      { before: on, room, title: 'The hangar', text: 'The lift comes out in the middle of it. Aircraft stand around the lift, and up on the gallery there is room for ten cars.', icon: 'car', cam: [c(-20, 4.5, 20, -52, 2, -8), c(-32, 7.5, 27, -60, 3, -10), c(-48, 9, 28, -52, 3, -14)] },
      { room, title: 'Front desk', text: 'Through the blast door and past security. Only you and the people you bring get this far.', icon: 'door', cam: [c(9.8, 2.6, 6.5, 19, 1.4, -8), c(16, 2.2, 3.5, 19.5, 1.6, -8.5)] },
      { room, title: 'Rooms you can add', text: 'Living quarters, a gym, a drone room and tunnels across the map. They are for sale as upgrades in the Dark Estates app.', icon: 'star', cam: [c(32, 2.2, 0, 50, 1.6, 0), c(56, 2.2, 0, 82, 1.6, 0)] },
      { room, title: 'The planning room', text: 'The Government Raid starts at the big screen on this wall. Walk up to it and press Plan heist: Reba takes it from there.', icon: 'mask', cam: [c(88, 3.4, 9, 97, 2.6, -13), c(97, 2.8, -3.4, 97, 2.9, -13.6)] },
    ] };
  },
  hangar(id) {
    const h = AIRPORT.hangars.find((q) => q.id === id); if (!h) return null; const x = h.x, z = h.z, z0 = z - h.d / 2, r = h.w;
    return { name: h.name, icon: 'flag', at: [x, z], after: () => G.minimap.setRoute(x, z0 - 6, h.name, true), shots: [
      { title: 'Your hangar at MIA', text: 'Right on the apron. The airfield gates open for you from now on, so you can drive straight in.', cam: [[x + r * 0.95, 13, z0 - 34, x, 5, z], [x + 4, 7, z0 - r * 0.95, x, 5, z]], secs: 5.6 },
      { title: 'What stands in it', text: `The plane comes with the hangar and is always back on its spot. ${h.w > 36 ? 'There is a workshop, an office with a loft and somewhere to sit.' : 'There is a workshop and a small office at the back.'}`, cam: [[x + r * 0.34, 4.2, z0 + 1.5, x - 1, 2.4, z + 3], [x - r * 0.3, 5.0, z0 + 3, x + 2, 2.2, z + 4]] },
      { title: 'Taking off', text: 'Roll out of the door, over the taxiway and onto runway 09/27. Fly over to an airfield down in the Keys, or just take a look at the city from above.', icon: 'flag', cam: [[x + 10, 9, z0 + 2, x + 16, 2, -1300], [x + 30, 24, z0 - 40, x + 60, 0, -1300]], secs: 5 },
    ] };
  },
  airfield(id) {
    const F0 = G.airfields && G.airfields.byId(id); if (!F0) return null; const { A, P } = F0, c = (dx, y, lz, tx, ty, tz) => { const [a, b] = P.at(dx, lz), [e, f] = P.at(tx, tz); return [a, y, b, e, ty, f]; };
    return { name: A.name, icon: 'flag', at: [A.hx, A.z], after: () => G.minimap.setRoute(A.hangar.x, A.hangar.z, A.name, true), shots: [
      { title: 'The field', text: 'A lit runway, a terminal, fuel and one enormous hangar, and the hangar is yours. The big door opens when you roll up to it.', cam: [c(74, 44, 118, 0, 4, 30), c(30, 20, 86, 0, 6, 28)], secs: 6 },
      { title: 'Three stands', text: 'A Cessna comes with it. Order other planes at the desk by the car door, and they are on a free stand before you hang up.', cam: [c(27, 6.4, 24, -6, 1.6, 2), c(-6, 7.4, 25, 4, 1.6, -4)] },
      { title: 'Upstairs', text: 'An office, a lounge and bunks on the mezzanine, with a catwalk all the way round and a bridge under the roof.', icon: 'home', cam: [c(-20, 8.6, 6, -14, 6, -22), c(14, 9.4, 4, 16, 6, -22)] },
      { title: 'The glass lift', text: 'Down below is Pixel\'s planning room, with the plan for the MIA Infiltration on a very long screen.', icon: 'mask', cam: [c(7.5, 3.2, -8, 0, 2.4, -24), c(2.6, 2.4, -13.5, 0, 2.6, -25)] },
    ] };
  },
  port() {
    const S = PORT.sub, o = PORT.office;
    return { name: PORT.name, icon: 'flag', at: [S.x, S.z], shots: [
      { title: 'The Moray', text: 'Your submarine: 44 metres, with a crew of four. Go below through the hatch, and Captain Ruiz takes her to any of four places on the bay.', cam: [[S.x + 34, 8, S.z + 20, S.x, 1, S.z], [S.x + 12, 5, S.z + 30, S.x, 1, S.z]] },
      { title: 'The piers', text: 'Tie up your boats here. The gate is where you board the submarine.', icon: 'flag', cam: [[S.x - 34, 9, S.z + 3, S.x + 20, 0, S.z - 6], [S.x - 14, 6, S.z - 2, S.x + 30, 0, S.z - 6]] },
      { title: 'Ashore', text: 'A shed, an office and the road to the Dixie Highway. In the Island Raid, pick the submarine as your way in: nobody guards the sea grotto.', icon: 'home', cam: [[o.x + 30, 10, o.z + 34, o.x, 3, o.z], [o.x + 8, 6, o.z + 30, o.x, 3, o.z]] },
    ] };
  },
};
