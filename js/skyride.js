// Helicopter passenger: Captain Ruiz sends a helicopter with a pilot at the controls. Climb in the back, tell him where
// you're going, and he flies you there. The long middle of the trip happens while the screen is dark; you see the
// lift-off and the approach and touchdown at the other end. If the Moray's own helicopter is in the hangar he sends
// that one (and it goes home into the hull afterwards); otherwise it's the white charter Halcyon he hires.
import { G, bus, dist, clamp, angDiff, pick, escapeHtml } from './game.js';
import { placePassenger } from './crew.js';
import { PORT } from './map.js';
import { HELI_Z, DECK_Y } from './port.js';
import { stroll } from './moray.js';

const ROOF = 2.9;           // the hangar roof / the raised platform, sub-local
const ease = (k) => k * k * (3 - 2 * k);

export class SkyRide {
  constructor() { this.ride = null; }
  busy() { const R = this.ride; return !!(R && R.v && !R.v.removed && R.stage !== 'off'); }

  request() {
    if (this.busy()) {
      const s = this.ride.stage;
      return [s === 'coming' ? 'He\'s already on his way to you. Look up.' : s === 'wait' ? 'He\'s sitting there with the rotors turning. Climb in the back.' : 'You\'re in it!'];
    }
    const M = G.moray, O = G.offices;
    if (!O) return ['The radio\'s down. Try me again in a bit.'];
    const onLand = (v) => this.landed(v);
    const own = !!(M && M.heliOwned() && !M.heliOut());
    const before = O.drop && O.drop.v;
    const lines = own ? M.callHeli({ stay: true, onLand }) : O.requestHeli(true, true, { stay: true, onLand, free: true, type: 'halcyon', paint: 0xf4f6f5 });
    const D = O.drop;
    if (D && D.v && D.v !== before && D.onLand === onLand) {
      D.v.noEnter = true;
      this.ride = { v: D.v, pilot: D.pilot, stage: 'coming', t: 0, own };
      return own ? lines : ['Our helicopter\'s out, so I\'m sending the charter pilot we use. White Halcyon. He\'ll come down right next to you. Climb in the back and tell him where you want to go.'];
    }
    return lines;
  }
  landed(v) {
    const R = this.ride;
    if (!R || R.v !== v || R.stage !== 'coming') return;
    R.stage = 'wait'; R.t = 0;
    if (G.ui.speech && R.pilot) G.ui.speech(R.pilot, pick(['Hop in the back! Where are we going?', 'Evening! Climb in and tell me where to.', 'Ruiz says you\'re the boss. Where to, boss?']));
    G.ui.toast('🚁 Your ride is here: climb in the back', 3500);
    if (G.minimap.route && G.minimap.route.label === '🚁 Helicopter') G.minimap.clearRoute();
  }

  // where he can take you: the usual places, your bases, and the Moray wherever she's anchored
  destinations() {
    const out = G.offices ? G.offices.destinations().slice() : [];
    const port = G.port;
    if (G.moray && G.moray.owned() && port && !port.trip) {
      if (port.atHome()) out.push({ label: '⚓ The Moray (Cutler Point)', x: PORT.board[0], z: PORT.board[1] });
      else out.push({ label: `⚓ The Moray (${port.anchor.name})`, x: port.sub.position.x, z: port.sub.position.z, moray: true });
    }
    if (G.bases) for (const B of G.bases.list) if (G.bases.owned(B)) out.push({ label: `⛁ ${B.name}`, x: B.x, z: B.z });
    return out;
  }
  pick() {
    const R = this.ride;
    if (!R || R.stage !== 'wait') return;
    const list = this.destinations(), v = R.v;
    G.ui.dialog(`<h2>🚁 Where to?</h2><p class="muted">On Captain Ruiz. Sit back and enjoy the view.</p><div class="floors">${list.map((o, i) => `<button class="floor" data-i="${i}">${escapeHtml(o.label)}<small>${escapeHtml(o.moray ? 'Out on the water' : G.map.districtAt(o.x, o.z))} · ${(dist(v.x, v.z, o.x, o.z) / 1000).toFixed(1)} km</small></button>`).join('')}</div><div class="row"><button data-close>Not yet</button></div>`, (root) => {
      root.querySelectorAll('[data-i]').forEach((b) => b.addEventListener('click', () => { G.ui.closeDialog(); this.fly(list[+b.dataset.i]); }));
    });
  }
  // where she comes down: a clear patch near the place, or the Moray's hangar roof (her own platform, if it's hers)
  target(dest) {
    const port = G.port;
    if (dest.moray) { const p = port.toWorld(0, ROOF, HELI_Z); return { x: p.x, y: port.sub.position.y + ROOF, z: p.z, yaw: port.sub.rotation.y }; }
    return dest.spot;
  }
  cruise(sx, sz, T) {
    let roofs = T.y;
    for (let k = 0; k <= 1; k += 0.05) roofs = Math.max(roofs, G.city.topAt(sx + (T.x - sx) * k, sz + (T.z - sz) * k, 22));
    return clamp(Math.max(T.y + 40, roofs + 25), 55, 300);
  }

  fly(dest) {
    const R = this.ride, CS = G.cutscene, P = G.player, pc = P.char, port = G.port, self = this;
    if (!R || R.stage !== 'wait' || CS.active) return;
    const v = R.v;
    if (dest.moray) {
      if (!port.owned() || port.trip || port.atHome()) { G.ui.toast('🚁 "The Moray\'s moving. Pick somewhere else for now."', 3000); return; }
      port.hold = Math.max(port.hold, 120); port.cancelClose(); // she comes up and waits for us
    } else {
      dest.spot = G.offices.clearSpot(dest.x, dest.z, 10, 160);
      if (!dest.spot) { G.ui.toast('🚁 "There\'s nowhere I can put her down there. Pick somewhere else."', 3200); return; }
    }
    const T0 = this.target(dest);
    if (dist(v.x, v.z, T0.x, T0.z) < 120) { G.ui.toast('🚁 "That\'s practically here. You can walk it!"', 3000); return; }
    R.stage = 'fly'; R.dest = dest; R.stow = !!(dest.moray && R.own);
    const seat = { on: true }, st = { dark: false, low: false, down: false }, clock = { t: 0 };
    const say = (t) => { if (G.ui.speech && R.pilot && !R.pilot.removed) G.ui.speech(R.pilot, t); };
    CS.play('skyRide', function* () {
      CS.tasks.push((dt) => { clock.t += dt; if (seat.on) placePassenger(pc, v, 1); return !seat.on; });
      CS.tasks.push((dt) => { if (v.static) v.rotor = (v.rotor || 0) + dt * (v.spool || 1) * 30; return !seat.on; });
      bus.emit('sound', 'door', v.x, v.z);
      // up and away: a side shot as she lifts and noses over
      v.static = false; v.grounded = false; v.spool = Math.max(v.spool || 0, 0.7);
      const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw), a = Math.atan2(T0.x - v.x, T0.z - v.z);
      CS.cut(v.x - fz * 16 + fx * 6, v.y + 2.5, v.z + fx * 16 + fz * 6, v.x, v.y + 2, v.z);
      CS.tasks.push(() => { CS.cam.tLook.set(v.x, v.y + 1.5, v.z); CS.cam.lerp = 5; return !seat.on || st.dark; });
      v.auto = { x: v.x + Math.sin(a) * 600, z: v.z + Math.cos(a) * 600, cruise: v.y + 60 };
      yield 1.2;
      say(pick(['Hold on to something. The first bit\'s a little bumpy.', 'Ruiz says you tip well. No pressure.', 'Beautiful evening for it. Sit back.']));
      yield 3.4;
      G.ui.black(true); st.dark = true;
      yield 0.9;
      // the other end: she comes in from the side we left from
      const T = self.target(dest);
      const ang = Math.atan2(v.x - T.x, v.z - T.z), far = 240;
      const sx = T.x + Math.sin(ang) * far, sz = T.z + Math.cos(ang) * far, cruise = self.cruise(sx, sz, T);
      Object.assign(v, { x: sx, z: sz, y: cruise, vx: 0, vz: 0, vy: 0, pitch: 0, roll: 0, grounded: false, auto: null, spool: 1 });
      v.yaw = Math.atan2(T.x - sx, T.z - sz);
      P.spawnAt(sx, sz, v.yaw); placePassenger(pc, v, 1);
      if (!dest.moray) {
        v.auto = { x: T.x, z: T.z, cruise, yaw: T.yaw };
        // a chase shot from behind and off to one side
        CS.tasks.push(() => {
          const gx = Math.sin(v.yaw), gz = Math.cos(v.yaw);
          CS.cam.tPos.set(v.x - gx * 24 + gz * 7, v.y + 7, v.z - gz * 24 - gx * 7); CS.cam.tLook.set(v.x + gx * 12, v.y, v.z + gz * 12); CS.cam.lerp = 3;
          return !seat.on || st.low;
        });
        CS.cut(v.x - Math.sin(v.yaw) * 24, v.y + 7, v.z - Math.cos(v.yaw) * 24, v.x, v.y, v.z);
        yield 0.2;
        G.ui.black(false);
        yield () => dist(v.x, v.z, T.x, T.z) < 85 || clock.t > 40;
        // the touchdown, from the ground
        st.low = true;
        const px = -Math.cos(ang), pz = Math.sin(ang);
        CS.glide(T.x + px * 26 + Math.sin(ang) * 12, T.y + 3.5, T.z + pz * 26 + Math.cos(ang) * 12, T.x, T.y + 4, T.z, 1.2);
        CS.tasks.push(() => { CS.cam.tLook.set(v.x, v.y + 1.5, v.z); return !seat.on; });
        yield () => (!v.auto && v.grounded) || clock.t > 60;
        st.down = !v.auto;
        yield 0.8;
      } else {
        // out over the water to the Moray, then down onto her hangar (her own platform comes up to meet her)
        v.static = true;
        if (R.stow) { port.want.doors = 1; port.want.plat = 1; }
        const cam = port.toWorld(-24, 9, HELI_Z + 20);
        CS.cut(cam.x, cam.y, cam.z, v.x, v.y, v.z);
        CS.tasks.push(() => { CS.cam.tLook.set(v.x, v.y + 1.2, v.z); CS.cam.lerp = 3; return !seat.on; });
        yield 0.2;
        G.ui.black(false);
        const s0 = { x: v.x, y: v.y, z: v.z, yaw: v.yaw }, secs = 8.5;
        let t = 0, done = false;
        CS.tasks.push((dt) => {
          t = Math.min(secs, t + dt);
          const k = ease(t / secs), M = self.target(dest);
          v.x = s0.x + (M.x - s0.x) * k; v.z = s0.z + (M.z - s0.z) * k; v.y = s0.y + (M.y + 9 - s0.y) * k;
          v.yaw = s0.yaw + angDiff(M.yaw, s0.yaw) * clamp(k * 2 - 1, 0, 1); v.pitch = 0.12 * Math.sin(k * Math.PI); v.roll = 0;
          if (t >= secs) { done = true; return true; }
          return false;
        });
        yield () => done;
        yield () => !R.stow || (port.doors > 0.98 && port.plat > 0.99) || clock.t > 50;
        t = 0; done = false;
        CS.tasks.push((dt) => {
          t = Math.min(3.2, t + dt);
          const M = self.target(dest);
          v.x = M.x; v.z = M.z; v.yaw = M.yaw; v.y = M.y + 9 * (1 - ease(t / 3.2)); v.pitch = 0;
          if (t >= 3.2) { done = true; return true; }
          return false;
        });
        yield () => done;
        bus.emit('sound', 'door', v.x, v.z); CS.shake(0.03, 0.3);
        st.down = true;
        if (R.stow) port.platHeli = v;
        yield 0.6;
        // out of the door and down off the roof onto the deck
        seat.on = false; self.stand(pc);
        const s = port.toWorld(-1.7, ROOF, HELI_Z + 1.5), d = port.toWorld(0, DECK_Y, -2.4);
        pc.x = s.x; pc.z = s.z; pc.y = port.sub.position.y + ROOF; pc.yaw = port.sub.rotation.y;
        const c2 = port.toWorld(-6, DECK_Y + 2.2, 4);
        CS.glide(c2.x, c2.y, c2.z, d.x, port.sub.position.y + DECK_Y + 0.8, d.z, 1.0);
        yield* stroll(CS, pc, d.x, d.z, port.sub.position.y + DECK_Y, 1.8);
      }
      seat.on = false;
    }, () => {
      seat.on = false;
      const T = self.target(dest);
      self.stand(pc); pc.hidden = false;
      G.ui.black(false);
      if (v.removed) { this.ride = null; return; }
      if (!st.down) Object.assign(v, { x: T.x, z: T.z, y: T.y, yaw: T.yaw, vx: 0, vz: 0, vy: 0, pitch: 0, roll: 0, auto: null, grounded: true });
      if (dest.moray) {
        v.static = true;
        if (R.stow) { port.platHeli = v; port.want.doors = 1; port.want.plat = 1; port.plat = 1; port.doors = 1; }
        port.setCols(true);
        const d = port.toWorld(0, DECK_Y, -2.4);
        P.spawnAt(d.x, d.z, port.sub.rotation.y); pc.y = port.deckY();
        G.ui.toast(`⚓ On the Moray's deck at ${port.anchor.name}. The hatch is up front.`, 3500);
      } else {
        v.static = false;
        const [dx, dz] = v.doorPos(-1);
        P.spawnAt(dx, dz, Math.atan2(dx - v.x, dz - v.z));
        G.ui.toast(`🚁 ${dest.label.replace(/^\S+\s/, '')}. "Watch your head on the way out!"`, 3200);
        if (G.minimap.route && dist(G.minimap.route.x, G.minimap.route.z, dest.x, dest.z) < 5) G.minimap.clearRoute();
      }
      R.stage = 'drop'; R.t = 0;
    });
  }
  stand(c) { const P = c.pose; P.state = 'stand'; P.sitBlend = 1; P.rootPitch = 0; P.rootRoll = 0; P.rootY = 0; c.hidden = false; }

  // off he goes, back where he came from (the charter), or home to the hangar (the Moray's own, from the Moray)
  sendOff() {
    const R = this.ride;
    if (!R) return;
    const v = R.v, pc = G.player.char, a = Math.atan2(v.x - pc.x, v.z - pc.z) || 0;
    if (G.port && G.port.platHeli === v) G.port.platHeli = null;
    v.static = false; v.grounded = false; v.spool = Math.max(v.spool || 0, 0.8);
    v.auto = { x: v.x + Math.sin(a) * 1800, z: v.z + Math.cos(a) * 1800, cruise: Math.max(v.y + 70, 90) };
    R.stage = 'off'; R.t = 0;
  }
  abort() {
    const R = this.ride;
    this.ride = null;
    if (!R) return;
    if (G.port && G.port.platHeli === R.v) G.port.platHeli = null;
    if (R.v && !R.v.removed && G.player.char.vehicle !== R.v) G.vehicles.remove(R.v);
    if (R.pilot && !R.pilot.removed) G.npc.remove(R.pilot);
  }
  update(dt) {
    const R = this.ride;
    if (!R) return;
    const v = R.v, P = G.player, pc = P.char, port = G.port;
    if (R.stage === 'fly') return; // the cutscene has it
    if (!v || v.removed || v.destroyed) { this.abort(); return; }
    R.t += dt;
    switch (R.stage) {
      case 'coming': if (R.t > 150) this.abort(); break;
      case 'wait': {
        const [dx, dz] = v.doorPos(-1);
        if (dist(dx, dz, pc.x, pc.z) < 3.4 && !pc.vehicle && P.state === 'alive' && !G.cutscene.active) G.places.setPrompt('🚁 Helicopter: climb in the back', () => this.pick(), [dx, dz]);
        if (R.t > 180 || dist(v.x, v.z, pc.x, pc.z) > 260) { if (G.ui.speech) G.ui.speech(R.pilot, 'I can\'t wait around all day. Call Ruiz if you still need me.'); this.sendOff(); }
        break;
      }
      case 'drop':
        if (R.dest && R.dest.moray && !R.stow) { const T = this.target(R.dest); v.x = T.x; v.z = T.z; v.y = T.y; v.yaw = T.yaw; v.rotor = (v.rotor || 0) + dt * 30; }
        if (R.t > 2.5) { if (R.stow) { R.stage = 'stow'; R.t = 0; port.want.plat = 0; } else this.sendOff(); }
        break;
      case 'stow': // the platform takes her down into the hull, then the doors shut over her
        port.hold = Math.max(port.hold, 5);
        if (port.platHeli !== v) port.platHeli = v;
        v.spool = Math.max(0, (v.spool || 0) - dt * 0.4);
        if (port.plat < 0.01 || R.t > 20) {
          port.platHeli = null; port.want.doors = 0;
          G.vehicles.remove(v);
          if (R.pilot && !R.pilot.removed) G.npc.remove(R.pilot);
          this.ride = null;
        }
        break;
      case 'off': if (R.t > 25 || dist(v.x, v.z, pc.x, pc.z) > 700) this.abort(); break;
    }
  }
}
