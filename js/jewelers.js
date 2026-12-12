// Jewelry stores: smash-and-grab glass cases.
// Loud: walk in the front, smash a case, the alarm rings and the cops come straight away.
// Quiet: pick the back-door lock, cut the alarm panel in the staff room (the staff door only opens from that side),
// then you have 30 seconds before the monitoring company calls it in. Be gone by then and nobody comes.
import * as THREE from './three.js';
import { G, rand, pick, bus, fmtMoney, angDiff, clamp } from './game.js';
import { GeoBuilder, F } from './models.js';
import { MAT } from './render.js';
import { poiToWorld, JEWEL } from './map.js';

const RESET = 240, SILENT = 30;
const frame = (p) => ({ cx: p.shopCx !== undefined ? p.shopCx : p.cx, cz: p.shopCz !== undefined ? p.shopCz : p.cz, yaw: p.yaw });
const toLocal = (fr, x, z) => { const c = Math.cos(fr.yaw), s = Math.sin(fr.yaw), dx = x - fr.cx, dz = z - fr.cz; return [c * dx - s * dz, s * dx + c * dz]; };

let GEO = null;
function geos() {
  if (GEO) return GEO;
  // what sits on the velvet: rings, watches, necklaces on busts, loose stones (one tray, reused for every case)
  const trays = [];
  for (let k = 0; k < 3; k++) {
    const b = new GeoBuilder(), seed = [0.13, 0.57, 0.91][k];
    let r = seed;
    const rnd = () => { r = (r * 9301 + 49297) % 233280 / 233280 + 0.0001; return r % 1; };
    for (let i = 0; i < 9; i++) {
      const x = -0.32 + (i % 3) * 0.32, z = -0.5 + Math.floor(i / 3) * 0.5, kind = Math.floor(rnd() * 4);
      if (kind === 0) { // ring on a little stand
        b.box(x, 0, z, 0.07, 0.07, 0.07, 0x1a1a1a);
        b.cyl(x, 0.08, z, 0.045, 0.02, 8, 0xd4af37, F.METAL, 'z');
        b.box(x, 0.12, z, 0.03, 0.03, 0.03, rnd() < 0.5 ? 0xffffff : 0xff3b6b, F.EMIT);
      } else if (kind === 1) { // watch
        b.box(x, 0, z, 0.1, 0.02, 0.16, 0x2a2a2a);
        b.cyl(x, 0.02, z, 0.045, 0.02, 10, rnd() < 0.5 ? 0xd4af37 : 0xc0c0c8, F.METAL);
      } else if (kind === 2) { // necklace on a bust
        b.box(x, 0, z, 0.08, 0.2, 0.06, 0x111111);
        b.box(x, 0.12, z + 0.032, 0.11, 0.02, 0.01, 0xd4af37, F.METAL);
        b.box(x, 0.08, z + 0.034, 0.03, 0.04, 0.01, 0x9fe8ff, F.EMIT);
      } else { // loose stones
        for (let j = 0; j < 3; j++) b.box(x - 0.06 + j * 0.06, 0, z + (j - 1) * 0.03, 0.035, 0.035, 0.035, [0xffffff, 0x63c6ff, 0x3ddc84, 0xff4d6d][Math.floor(rnd() * 4)], F.EMIT);
      }
    }
    trays.push(b.build());
  }
  const door = new GeoBuilder();
  door.box(0, 0, 0, 1, 1, 1, 0x4a4f57, F.METAL); // unit box, scaled per door
  const panel = new GeoBuilder();
  panel.box(0, 0, 0, 0.42, 0.56, 0.07, 0xcfd2d6); panel.box(0, 0.1, 0.036, 0.32, 0.14, 0.01, 0x1e2a36, F.EMIT);
  for (let i = 0; i < 9; i++) panel.box(-0.09 + (i % 3) * 0.09, 0.3 - Math.floor(i / 3) * 0.08, 0.036, 0.06, 0.05, 0.012, 0x8a8f96);
  GEO = {
    trays, door: door.build(), panel: panel.build(), box: new THREE.BoxGeometry(1, 1, 1),
    glass: new THREE.MeshBasicMaterial({ color: 0xcfefff, transparent: true, opacity: 0.16, depthWrite: false }),
    shard: new THREE.MeshBasicMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide }),
  };
  return GEO;
}

export class Jewelers {
  constructor(places) {
    this.places = places;
    this.stores = places.shops.filter((s) => s.sub === 'jewel').map((s) => {
      const p = s.poi, fr = frame(p), B = JEWEL.back, I = JEWEL.inner, D = p.D;
      const box = (lx0, lz0, lx1, lz1, h) => { const [ax, az] = poiToWorld(fr, lx0, lz0), [bx, bz] = poiToWorld(fr, lx1, lz1); return G.city.collider(ax, az, bx, bz, h, 'wall'); };
      const j = {
        s, fr, cases: JEWEL.cases.map((r, i) => ({ r, i, broken: false, taken: false })),
        back: { open: false, ang: 0, col: box(B.lx - B.w / 2, -D / 2, B.lx + B.w / 2, -D / 2 + 0.4, 2.4) },
        inner: { open: false, ang: 0, col: box(I.lx - I.w / 2, JEWEL.room.z1 - 0.2, I.lx + I.w / 2, JEWEL.room.z1, 2.4) },
        cut: false, alarm: false, alarmT: 0, silentT: -1, reset: 0, dirty: false, group: null, beep: 0,
      };
      s.jw = j;
      return j;
    });
  }

  update(dt) {
    const P = G.player, pc = P.char;
    for (const j of this.stores) {
      const d = Math.hypot(pc.x - j.fr.cx, pc.z - j.fr.cz);
      this.timers(j, dt, d);
      if (d < 70 && !j.group) this.build(j);
      else if (d > 110 && j.group) { this.places.scene.remove(j.group); j.group = null; }
      if (j.group) this.animate(j, dt);
      if (d < 30 && P.state === 'alive' && !pc.vehicle) this.interact(j, dt);
    }
  }

  // ---------------------------------------------------------------- alarm clock + reset
  timers(j, dt, d) {
    if (j.alarm) {
      j.alarmT += dt; j.beep -= dt;
      if (j.alarmT < 75 && j.beep <= 0) { j.beep = 0.55; bus.emit('sound', 'alarm', j.fr.cx, j.fr.cz); }
    }
    if (j.silentT > 0) {
      j.silentT -= dt;
      if (j.silentT <= 0) {
        j.silentT = 0;
        // the monitoring company calls it in. Still here? That's on you.
        if (d < 35) { G.police.crime('robJewel'); G.ui.toast('🚔 The silent alarm went through. Cops are on the way!'); }
        else if (d < 160) { G.police.atLeast(2); G.ui.toast('🚔 The cops are checking the area. Keep moving.'); }
        else G.ui.toast(`🤫 The cops showed up to an empty ${j.s.name}. Clean getaway.`);
      }
    }
    if (j.dirty) {
      j.reset -= dt;
      if (j.reset <= 0 && d > 90) this.restock(j);
    }
  }

  restock(j) {
    for (const c of j.cases) { c.broken = false; c.taken = false; }
    j.back.open = false; j.back.col.on = true; j.inner.open = false; j.inner.col.on = true;
    j.cut = false; j.alarm = false; j.alarmT = 0; j.silentT = -1; j.dirty = false;
    if (j.group) { this.places.scene.remove(j.group); j.group = null; }
  }

  // ---------------------------------------------------------------- meshes (only while you're close)
  build(j) {
    const g = geos(), fr = j.fr, grp = new THREE.Group(), D = j.s.poi.D;
    grp.position.set(fr.cx, 0, fr.cz); grp.rotation.y = fr.yaw;
    j.meshes = [];
    for (const c of j.cases) {
      const [x0, z0, x1, z1] = c.r, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, dd = z1 - z0;
      const glass = new THREE.Mesh(g.box, g.glass);
      glass.scale.set(w, 0.5, dd); glass.position.set(cx, 1.28, cz);
      const tray = new THREE.Mesh(g.trays[c.i % 3], MAT.lite);
      tray.position.set(cx, 1.03, cz);
      if (w > dd) tray.rotation.y = Math.PI / 2; // trays are laid out long along z
      tray.scale.set(Math.min(w, dd) / 1.0, 1, Math.max(w, dd) / 1.6);
      const shards = new THREE.Group();
      for (let k = 0; k < 6; k++) {
        const sh = new THREE.Mesh(g.box, g.shard), side = k % 4;
        const ex = side === 0 ? x0 : side === 1 ? x1 : cx + rand(-w / 3, w / 3), ez = side === 2 ? z0 : side === 3 ? z1 : cz + rand(-dd / 3, dd / 3);
        sh.position.set(ex - cx, rand(0.05, 0.16), ez - cz); sh.scale.set(side < 2 ? 0.01 : rand(0.15, 0.4), rand(0.08, 0.3), side < 2 ? rand(0.15, 0.4) : 0.01);
        sh.rotation.z = rand(-0.4, 0.4);
        shards.add(sh);
      }
      shards.position.set(cx, 1.0, cz);
      grp.add(glass, tray, shards);
      c.m = { glass, tray, shards };
    }
    const door = (lx, lz, w) => {
      const piv = new THREE.Group(), m = new THREE.Mesh(g.door, MAT.lite);
      m.scale.set(w - 0.04, 2.2, 0.07); m.position.set(w / 2, 0.15, 0);
      const knob = new THREE.Mesh(g.door, MAT.lite); knob.scale.set(0.06, 0.06, 0.16); knob.position.set(w - 0.15, 1.15, 0);
      piv.add(m, knob); piv.position.set(lx - w / 2, 0, lz); grp.add(piv);
      return piv;
    };
    j.back.m = door(JEWEL.back.lx, -D / 2 + 0.2, JEWEL.back.w);
    j.inner.m = door(JEWEL.inner.lx, JEWEL.room.z1 - 0.1, JEWEL.inner.w);
    const P = JEWEL.panel;
    const panel = new THREE.Mesh(g.panel, MAT.lite); panel.position.set(P.lx, P.y - 0.28, P.lz + 0.04); grp.add(panel);
    j.led = new THREE.Mesh(g.box, new THREE.MeshBasicMaterial({ color: 0xff2222 }));
    j.led.scale.set(0.05, 0.05, 0.02); j.led.position.set(P.lx + 0.15, P.y - 0.05, P.lz + 0.085); grp.add(j.led);
    j.strobe = new THREE.Mesh(g.box, new THREE.MeshBasicMaterial({ color: 0xff1a1a }));
    j.strobe.scale.set(0.4, 0.3, 0.3); j.strobe.position.set(6.9, 4.1, D / 2 + 0.2); grp.add(j.strobe);
    this.places.scene.add(grp);
    j.group = grp;
  }

  animate(j, dt) {
    for (const c of j.cases) {
      c.m.glass.visible = !c.broken; c.m.shards.visible = c.broken; c.m.tray.visible = !c.taken;
    }
    for (const dr of [j.back, j.inner]) {
      dr.ang += ((dr.open ? 1.55 : 0) - dr.ang) * Math.min(1, dt * 4);
      dr.m.rotation.y = dr.ang;
    }
    const blink = (G.t * 2) % 1 < 0.5;
    j.led.material.color.setHex(j.cut ? 0x22dd55 : j.alarm ? (blink ? 0xff2222 : 0x330000) : ((G.t % 1.5) < 0.15 ? 0xff2222 : 0x551111));
    j.strobe.visible = j.alarm && j.alarmT < 75 && (G.t * 4) % 1 < 0.5;
  }

  // ---------------------------------------------------------------- the player
  interact(j, dt) {
    const P = G.player, pc = P.char, pl = this.places, D = j.s.poi.D;
    const [lx, lz] = toLocal(j.fr, pc.x, pc.z), R = JEWEL.room;
    const a = P.activity;
    // the swing lands: the glass goes
    if (a && a.jw === j && a.case && !a.case.broken && a.t >= 0.5) this.shatter(j, a.case);
    if (a && a.jw === j) { if (a.pick && Math.random() < dt * 7) bus.emit('sound', 'pick'); G.ui.robProgress({ label: a.jwLabel, progress: clamp(a.t / a.dur, 0, 1) }); return; }
    if (j.silentT > 0) G.ui.robProgress({ label: `🔕 Alarm cut — the cops get the call in ${Math.ceil(j.silentT)}s · 💎 ${j.cases.filter((c) => c.taken).length}/${j.cases.length}`, progress: j.silentT / SILENT });
    // back door, from the alley
    const B = JEWEL.back;
    if (!j.back.open && lz < -D / 2 && lz > -D / 2 - 2.2 && Math.abs(lx - B.lx) < 1.3) {
      pl.setPrompt('Pick the back door lock', () => this.start(j, { type: 'type', dur: 3, pick: true, jwLabel: '🔓 Picking the lock…', face: [B.lx, -D / 2],
        done: () => { j.back.open = true; j.back.col.on = false; j.dirty = true; j.reset = RESET; bus.emit('sound', 'door', pc.x, pc.z); } }));
      return;
    }
    const inRoom = lx > R.x0 && lx < R.x1 && lz > R.z0 && lz < R.z1;
    // the staff door: push bar on the storeroom side, keypad on the shop side
    const I = JEWEL.inner;
    if (!j.inner.open && Math.abs(lx - I.lx) < 1 && Math.abs(lz - R.z1) < 1.4) {
      if (inRoom) { j.inner.open = true; j.inner.col.on = false; bus.emit('sound', 'door', pc.x, pc.z); }
      else { pl.setPrompt('STAFF ONLY — locked from this side. Try the alley out back.', null); return; }
    }
    // the alarm panel
    const PN = JEWEL.panel;
    if (inRoom && Math.hypot(lx - PN.lx, lz - PN.lz) < 1.4) {
      if (j.alarm) pl.setPrompt('Too late — the alarm is already ringing', null);
      else if (j.cut) pl.setPrompt('Alarm panel: wires cut', null);
      else pl.setPrompt('Disable the alarm panel', () => this.start(j, { type: 'type', dur: 3.5, pick: true, jwLabel: '✂️ Cutting the alarm wires…', face: [PN.lx, PN.lz],
        done: () => {
          if (j.alarm) return;
          j.cut = true; j.silentT = SILENT; j.dirty = true; j.reset = RESET;
          bus.emit('sound', 'click');
          G.ui.bigText('ALARM CUT', '#7cf2a0', `${SILENT} seconds before the monitoring company calls it in`);
        } }));
      return;
    }
    // the cases
    let best = null, bd = 1.05;
    for (const c of j.cases) {
      if (c.taken) continue;
      const [x0, z0, x1, z1] = c.r, qx = clamp(lx, x0, x1), qz = clamp(lz, z0, z1), dd = Math.hypot(lx - qx, lz - qz);
      if (dd < bd) { bd = dd; best = c; }
    }
    if (best) {
      const c = best, cx = (c.r[0] + c.r[2]) / 2, cz = (c.r[1] + c.r[3]) / 2;
      const grab = () => this.start(j, { type: 'grab', dur: 0.9, case: null, jwLabel: '💎 Grabbing…', face: [cx, cz], done: () => this.loot(j, c) });
      if (c.broken) pl.setPrompt('Grab the jewelry', grab);
      else pl.setPrompt('Smash the case', () => this.start(j, { type: 'smash', dur: 1.5, case: c, jwLabel: '💎 Smash and grab!', face: [cx, cz], done: () => this.loot(j, c) }));
    }
  }

  start(j, o) {
    const P = G.player, pc = P.char;
    const [fx, fz] = poiToWorld(j.fr, o.face[0], o.face[1]);
    pc.yaw = Math.atan2(fx - pc.x, fz - pc.z);
    P.activity = { type: o.type, t: 0, dur: o.dur, jw: j, case: o.case, pick: o.pick, jwLabel: o.jwLabel, onDone: o.done };
  }

  shatter(j, c) {
    c.broken = true; j.dirty = true; j.reset = RESET;
    const [x, z] = poiToWorld(j.fr, (c.r[0] + c.r[2]) / 2, (c.r[1] + c.r[3]) / 2);
    bus.emit('sound', 'glass', x, z);
    for (let i = 0; i < 22; i++) G.weapons.emit(x + rand(-0.4, 0.4), 1.3, z + rand(-0.4, 0.4), rand(-2.5, 2.5), rand(0.5, 3), rand(-2.5, 2.5), rand(0.5, 1.1), rand(0.03, 0.08), 0.8, 0.93, 1, 0.9, 12);
    // the clerk ducks behind the counter
    const s = j.s;
    if (s.cashiers) for (const k of s.cashiers) if (!k.dead && k.brain) { k.brain.scared = 30; if (!j.said) { j.said = true; G.ui.speech(k, j.cut ? 'The alarm... why is it not going off?!' : pick(['Not the Rolex case!', 'Help! Somebody help!', "They're smashing everything!"])); } }
    if (!j.cut && !j.alarm) {
      j.alarm = true; j.alarmT = 0; j.beep = 0;
      G.police.crime('robJewel');
      G.ui.toast('🚨 The alarm is ringing! Grab what you can and go!');
    }
  }

  loot(j, c) {
    if (c.taken) return;
    c.taken = true;
    const amt = Math.floor(rand(1600, 3400) / 10) * 10;
    if (G.fences) G.fences.add('jewels', amt); else { G.save.addMoney(amt); G.ui.moneyPop(amt); }
    bus.emit('sound', 'cash');
    const [x, z] = poiToWorld(j.fr, (c.r[0] + c.r[2]) / 2, (c.r[1] + c.r[3]) / 2);
    G.weapons.cash(x, 1.3, z);
    const n = j.cases.filter((k) => k.taken).length;
    if (n === j.cases.length) {
      G.ui.toast(`💎 Cleaned out ${j.s.name}!`);
      G.save.data.stats.robberies = (G.save.data.stats.robberies || 0) + 1;
      bus.emit('robbed', j.s);
    } else G.ui.toast(`💎 ${fmtMoney(amt)} in jewelry (fence it) · ${n}/${j.cases.length} cases`, 1600);
    G.save.dirty();
  }
}
