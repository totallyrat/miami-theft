// Ryder: the ride-hailing app. Pick where you're going, see the fare (it goes by distance), and a driver comes to the
// nearest street to pick you up. Get in the back and they drive you there; the fare is charged when you get in.
import { G, bus, dist, pick, escapeHtml, fmtMoney } from './game.js';
import { Character } from './characters.js';
import { placePassenger } from './crew.js';

const CARS = [['sedan', [0x1c1d21, 0xf4f6f5, 0x7c8691, 0x1d3f8a]], ['suv', [0x14161c, 0xf4f6f5, 0x2b2e35]], ['hatch', [0xf4f6f5, 0xb11f24, 0x3a5d3b]], ['coupe', [0x14161c, 0x8a9096]]];
const DRIVERS = [['Yasmin', 'cit03'], ['Dario', 'cit01'], ['Keisha', 'cit05'], ['Tomás', 'cit02'], ['Priya', 'cit06'], ['Andre', 'cit04'], ['Lucía', 'cit03'], ['Marcus', 'cit08']];
export const fare = (d) => Math.round(12 + d * 0.045);

export class Ryder {
  constructor() { this.job = null; this.list = []; }
  places() { return G.offices ? G.offices.destinations() : []; }
  quote(dest) { const pc = G.player.char; return fare(dist(pc.x, pc.z, dest.x, dest.z)); }

  // returns an error line, or null when a car is on its way
  request(dest) {
    const P = G.player, pc = P.char;
    if (!dest) return 'Pick where you\'re going first.';
    if (this.job) return 'You already have a ride on the way.';
    if (G.homes.at || P.interior || pc.vehicle) return pc.vehicle ? 'Park that first and we\'ll find you a driver.' : 'Head out to the street first.';
    if (dist(pc.x, pc.z, dest.x, dest.z) < 150) return 'That\'s close enough to walk!';
    const f = this.quote(dest);
    if (G.save.data.money < f) return `This trip costs ${fmtMoney(f)}. Your card got declined.`;
    const path = G.cutscene.approachPath(pc.x, pc.z, 70);
    if (!path) return 'No drivers can reach you here. Walk to a street and try again.';
    const ap = G.cutscene.approachPath(dest.x, dest.z, 60);
    if (!ap) return 'Drivers can\'t get there by road.';
    const [type, cols] = pick(CARS), [name, model] = pick(DRIVERS);
    const [sx, sz] = path.pts[0];
    const car = G.vehicles.spawn(type, sx, sz, Math.atan2(path.dir[0], path.dir[1]), pick(cols));
    Object.assign(car, { keep: true, noEnter: true, static: true, service: true });
    const drv = new Character(model, car.x, car.z, car.yaw);
    Object.assign(drv, { keep: true, noCash: true, invulnerable: true, friendly: true, mission: true });
    drv.vehicle = car; car.driver = drv;
    G.npc.add(drv);
    this.job = { car, drv, path, ap, dest, fare: f, name, model: car.def.name, stage: 'coming', t: 0 };
    bus.emit('sound', 'ui');
    G.ui.toast(`🚗 ${name} is on the way in a ${car.def.name}. ${fmtMoney(f)} to ${dest.label.replace(/^\S+\s/, '')}.`, 3800);
    return null;
  }
  cancel() {
    const J = this.job;
    if (!J || J.stage === 'ride') return;
    if (J.stage === 'leave') return;
    J.stage = 'leave'; J.t = 0; J.leave = J.path.leave; J.pts = null;
    G.ui.toast('🚗 Ride cancelled. No charge.', 2500);
  }
  end() {
    const J = this.job;
    if (!J) return;
    if (J.drv && !J.drv.removed) G.npc.remove(J.drv);
    if (J.car && !J.car.removed) G.vehicles.remove(J.car);
    this.job = null;
  }
  eta() {
    const J = this.job;
    if (!J || J.stage !== 'coming' || !J.L) return 0;
    return (J.L[J.L.length - 1] - J.s) / 12;
  }
  update(dt) {
    const J = this.job;
    if (!J) return;
    const car = J.car, P = G.player, pc = P.char, O = G.offices;
    if (car.removed || car.destroyed) { this.end(); return; }
    J.t += dt;
    if (J.stage === 'coming') {
      if (O.follow(J, J.path.pts, 12, dt)) { J.stage = 'wait'; J.t = 0; G.ui.toast(`🚗 ${J.name} is here: get in the back`, 3200); bus.emit('sound', 'ui'); }
    } else if (J.stage === 'wait') {
      const [dx, dz] = car.doorPos(-1);
      if (dist(dx, dz, pc.x, pc.z) < 3.2 && !pc.vehicle && P.state === 'alive' && !(G.cutscene && G.cutscene.active)) G.places.setPrompt(`🚗 Ryder: get in the back (${fmtMoney(J.fare)})`, () => this.ride());
      if (J.t > 120 || dist(car.x, car.z, pc.x, pc.z) > 150) {
        J.stage = 'leave'; J.t = 0; J.leave = J.path.leave; J.pts = null;
        G.ui.toast(`🚗 ${J.name} couldn't wait any longer. No charge.`, 3000);
      }
    } else if (J.stage === 'leave') {
      if (O.follow(J, J.leave, 13, dt, false) || J.t > 12) this.end();
    }
  }
  ride() {
    const J = this.job, CS = G.cutscene, P = G.player, pc = P.char, self = this;
    if (!J || J.stage !== 'wait' || CS.active) return;
    if (G.save.data.money < J.fare) { G.ui.toast(`🚗 Card declined: the trip is ${fmtMoney(J.fare)}`, 3000); return; }
    G.save.spend(J.fare);
    if (G.qb) G.qb.log(J.fare, 'Ryder', `Trip with ${J.name}`, 'out');
    J.stage = 'ride';
    const car = J.car, ap = J.ap, dest = J.dest, seat = { on: true };
    CS.play('ryder', function* () {
      CS.tasks.push(() => { if (seat.on) { placePassenger(pc, car, 2); pc.hidden = false; } return !seat.on; });
      bus.emit('sound', 'door', car.x, car.z);
      const side = (s) => { const fx = Math.sin(car.yaw), fz = Math.cos(car.yaw); return [car.x - fz * 7 * s + fx * 4, car.z + fx * 7 * s + fz * 4]; };
      let [cx, cz] = side(1);
      CS.cut(cx, 1.6, cz, car.x, 1.0, car.z);
      CS.tasks.push(() => { CS.cam.tLook.set(car.x, 1.0, car.z); CS.cam.lerp = 6; return !seat.on; });
      yield 0.5;
      if (G.ui.speech) G.ui.speech(J.drv, pick(['Hey! Buckle up, the AC actually works today.', 'Hi there! Music okay? I can change it.', 'Evening! Traffic\'s not bad right now, we\'ll be quick.']));
      yield CS.driveAlong(car, J.path.leave.slice(0, 5), 12, false);
      G.ui.black(true);
      yield 0.8;
      // across town
      const [sx, sz] = ap.pts[0];
      car.x = sx; car.z = sz; car.yaw = Math.atan2(ap.dir[0], ap.dir[1]);
      P.spawnAt(sx, sz, car.yaw); placePassenger(pc, car, 2);
      [cx, cz] = side(-1);
      const [ex, ez] = ap.stop;
      CS.cut(ex - ap.dir[1] * 8 + ap.dir[0] * 9, 1.4, ez + ap.dir[0] * 8 + ap.dir[1] * 9, sx, 1, sz);
      yield 0.2;
      G.ui.black(false);
      yield CS.driveAlong(car, ap.pts, 12, true);
      yield 0.3;
      seat.on = false;
      bus.emit('sound', 'door', car.x, car.z);
    }, () => {
      seat.on = false;
      if (car.removed) { self.job = null; return; }
      const [dx, dz] = car.doorPos(-1);
      pc.pose.state = 'stand'; pc.pose.sitBlend = 1; pc.pose.rootPitch = 0; pc.pose.rootRoll = 0; pc.hidden = false;
      P.spawnAt(dx, dz, car.yaw);
      G.ui.black(false);
      J.stage = 'leave'; J.t = 0; J.leave = ap.leave; J.pts = null;
      G.ui.toast(`🚗 ${dest.label.replace(/^\S+\s/, '')}. "Thanks for riding! Five stars, yeah?"`, 3200);
      if (G.minimap.route && dist(G.minimap.route.x, G.minimap.route.z, dest.x, dest.z) < 5) G.minimap.clearRoute();
    });
  }

  // the phone app
  html() {
    const J = this.job;
    let h = '<div class="zcbanner" style="background:#0d0d10"><div class="zl">Ryder<span class="zdot">.</span></div><small>Rides across Miami, any time. Fares go by distance.</small></div>';
    if (J) {
      const st = J.stage === 'coming' ? `On the way · about ${Math.max(5, Math.round(this.eta() / 5) * 5)} s` : J.stage === 'wait' ? 'Waiting for you at the curb' : J.stage === 'ride' ? 'On your trip' : 'Trip over';
      h += `<div class="ocard"><div class="ot">🚗 ${escapeHtml(J.name)} · ${escapeHtml(J.model)}</div><p>${st}<br>To <b>${escapeHtml(J.dest.label.replace(/^\S+\s/, ''))}</b> · ${fmtMoney(J.fare)}</p>${J.stage === 'coming' || J.stage === 'wait' ? '<button class="ob danger" data-a="rycancel">Cancel ride</button>' : ''}</div>`;
      return h;
    }
    const pc = G.player.char;
    this.list = this.places();
    if (!this.list.length) return h + '<p class="muted">Nowhere to go yet. Drop a pin on the map and it shows up here.</p>';
    h += '<p class="muted">Where to?</p>';
    h += this.list.map((o, i) => {
      const d = dist(pc.x, pc.z, o.x, o.z);
      return `<div class="zcard"><div><b>${escapeHtml(o.label)}</b><small>${escapeHtml(G.map.districtAt(o.x, o.z))} · ${(d / 1000).toFixed(1)} km</small></div>${d < 150 ? '<span class="tick">Here</span>' : `<button class="zbuy" data-a="ryreq" data-v="${i}">${fmtMoney(fare(d))}</button>`}</div>`;
    }).join('');
    return h;
  }
}
