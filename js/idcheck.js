// The ID checks inside the casino and the Government Tower. Every check has a real door now: two glass flaps with a light
// bar, shut until somebody opens them for you. Step on the pad and a guard walks over and takes your card. Good enough:
// you get it back and the door swings open. Not good enough: it stays shut, and security comes after you.
import * as THREE from './three.js';
import { G, bus, dist, angDiff, pick, escapeHtml } from './game.js';
import { GeoBuilder, F } from './models.js';
import { MAT } from './render.js';
import { pic } from './goods.js';
import { leadOf, radio } from './heistlead.js';

const inRect = (r, x, z, m = 0) => x > r.x0 - m && x < r.x1 + m && z > r.z0 - m && z < r.z1 + m;
const DIR = { 'x-': [1, 0], 'x+': [-1, 0], 'z-': [0, 1], 'z+': [0, -1] }; // from the public side to the other

function leafGeo(w, s) { // a glass flap: its hinge at the origin, reaching w along s
  const b = new GeoBuilder(), X = (a, c) => [Math.min(a * s, c * s), Math.max(a * s, c * s)], bx = (a, c, y0, y1, d, col, f) => { const [q, r] = X(a, c); b.boxMM(q, y0, -d, r, y1, d, col, f, { bottom: true }); };
  bx(0, 0.08, 0.02, 2.2, 0.05, 0x2a2c34, F.METAL); bx(w - 0.05, w - 0.01, 0.1, 2.12, 0.03, 0x2a2c34, F.METAL); bx(0.08, w - 0.05, 0.1, 0.2, 0.03, 0x2a2c34, F.METAL); bx(0.08, w - 0.05, 2.04, 2.12, 0.03, 0x2a2c34, F.METAL); bx(0.08, w - 0.05, 0.98, 1.06, 0.035, 0xc3c8ce, F.METAL); bx(0.08, w - 0.05, 0.2, 2.04, 0.012, 0x9fd8ff, F.GLASS);
  return b.build();
}
function barGeo(w, s, col) { const b = new GeoBuilder(), a = Math.min(0.12 * s, (w - 0.08) * s), c = Math.max(0.12 * s, (w - 0.08) * s); for (const d of [-0.045, 0.035]) b.boxMM(a, 1.6, d, c, 1.68, d + 0.01, col, F.EMIT, { bottom: true }); return b.build(); }

export class IdChecks {
  constructor(H, scene) {
    this.H = H; this.scene = scene; this.gates = {}; this.busy = null;
    const cb = new GeoBuilder(); cb.boxMM(-0.075, -0.048, -0.004, 0.075, 0.048, 0.004, 0xf6f1ea, 255, { bottom: true }); for (const z of [-0.0055, 0.0045]) { cb.boxMM(-0.075, 0.026, z, 0.075, 0.048, z + 0.001, 0xff3f9e, 255, { bottom: true }); cb.boxMM(-0.064, -0.036, z, -0.024, 0.016, z + 0.001, 0x6a4a8a, 255, { bottom: true }); for (const y of [0.006, -0.01, -0.026]) cb.boxMM(-0.012, y, z, 0.06, y + 0.007, z + 0.001, 0x8a8494, 255, { bottom: true }); }
    this.card = new THREE.Mesh(cb.build(), MAT.lite); this.card.visible = false; this.card.frustumCulled = false; scene.add(this.card);
    const el = this.el = document.createElement('div'); el.id = 'idcard'; document.body.appendChild(el);
  }
  // the doors of a floor, made the first time you get there
  of(id) {
    if (this.gates[id]) return this.gates[id];
    const pts = this.H.lvl(id).pts;
    return (this.gates[id] = (pts.checks || (pts.check ? [pts.check] : [])).map((ck) => {
      const g = ck.gate, lx = g.x1 - g.x0 > g.z1 - g.z0, cx = (g.x0 + g.x1) / 2, cz = (g.z0 + g.z1) / 2, w = (lx ? g.x1 - g.x0 : g.z1 - g.z0) / 2, d = DIR[ck.side], G0 = new THREE.Group();
      G0.position.set(cx, 0, cz); G0.rotation.y = lx ? 0 : Math.PI / 2; G0.visible = false; this.scene.add(G0);
      const leaves = [-1, 1].map((s) => { const p = new THREE.Group(); p.position.x = -s * (w - 0.04); const m = new THREE.Mesh(leafGeo(w - 0.05, s), MAT.lite), r = new THREE.Mesh(barGeo(w - 0.05, s, 0xff3040), MAT.lite), n = new THREE.Mesh(barGeo(w - 0.05, s, 0x3dff8b), MAT.lite); p.add(m, r, n); G0.add(p); return { p, r, n, s }; });
      // which way is "in", in the door's own frame (it turns 90° when the opening runs along z)
      const inward = lx ? d[1] : d[0];
      const col = G.city.collider(lx ? g.x0 : cx - 0.12, lx ? cz - 0.12 : g.z0, lx ? g.x1 : cx + 0.12, lx ? cz + 0.12 : g.z1, 2.2, 'wall', -1);
      return { ck, id, group: G0, leaves, col, open: 0, inward, cx, cz, d };
    }));
  }
  show(id) { for (const k in this.gates) for (const g of this.gates[k]) { g.group.visible = k === id; if (k !== id) { g.open = 0; g.col.on = true; } } }
  isPublic(ck, x, z) { const g = ck.gate, s = ck.side; return s === 'x-' ? x < (g.x0 + g.x1) / 2 : s === 'x+' ? x > (g.x0 + g.x1) / 2 : s === 'z-' ? z < (g.z0 + g.z1) / 2 : z > (g.z0 + g.z1) / 2; }
  // every frame on a floor with checks: who may the doors open for, and is somebody standing on a pad?
  update(dt, id) {
    const H = this.H, J = H.job, pc = G.player.char; if (!id) return;
    for (const g of this.of(id)) {
      const ck = g.ck, mine = !!(J && J.checked[ck.id]), free = !J || J.loud || J.exposed || mine, pub = this.isPublic(ck, pc.x, pc.z), dp = dist(pc.x, pc.z, g.cx, g.cz);
      // the way out always opens; crew members get let through on their own cards
      let want = free || (!pub && dp < 3.2) || (g.open > 0.2 && inRect(ck.gate, pc.x, pc.z, 0.55));
      if (!want && J) { for (const b of J.bots) if (b.char && !b.char.dead && dist(b.char.x, b.char.z, g.cx, g.cz) < 2.4) want = true; if (J.mates.size) for (const m of J.mates.keys()) { const r = G.net && G.net.remotes && G.net.remotes.get(m), c = r && (r.char || r); if (c && typeof c.x === 'number' && dist(c.x, c.z, g.cx, g.cz) < 2.4 && dp > 3.4) want = true; } }
      if (this.busy === g) want = !!this.letIn;
      if (want && g.open < 0.05 && g.group.visible && dp < 14) bus.emit('sound', 'door', g.cx, g.cz);
      g.open += ((want ? 1 : 0) - g.open) * Math.min(1, dt * 4); g.col.on = !want && g.open < 0.5; g.group.visible = true;
      for (const l of g.leaves) { l.p.rotation.y = -l.s * g.inward * g.open * 1.5; l.n.visible = want; l.r.visible = !want; }
      // on the pad (on foot, the quiet way)
      if (!J || J.loud || J.exposed || !H.isHeist(J) || mine || this.busy || pc.vehicle || G.player.state !== 'alive' || G.cutscene.active) continue;
      if (ck.deep && pub && dp < 7.5) { J.nearDeep = G.t; if (dp < 6) radio(H, 'near'); }
      if (pub && inRect(ck.pad, pc.x, pc.z)) this.scenes(g);
    }
  }
  // the scene: card over, a look at it, a yes or a no
  scenes(g) {
    const H = this.H, J = H.job, ck = g.ck, P = G.player, pc = P.char, self = this, gd = J.guards.find((q) => q.spec.check === ck.id && !q.c.dead), ok = !ck.deep && J.disguised;
    if (!gd) { if (ok) { J.checked[ck.id] = true; G.ui.toast('Nobody at the desk. You buzz yourself in'); } return; }
    const gc = gd.c, d = g.d, n = [d[1], -d[0]], first = !J.seenCheck; J.seenCheck = true; this.busy = g; this.letIn = false;
    // you stand 2.4 m from the door, the guard walks up between you and it
    const along = Math.max(-0.7, Math.min(0.7, (pc.x - g.cx) * n[0] + (pc.z - g.cz) * n[1])), X = (f, s) => [g.cx - d[0] * f + n[0] * (s + along), g.cz - d[1] * f + n[1] * (s + along)], me = X(2.35, 0), him = X(1.12, 0);
    const free = (s) => G.city.raycast(me[0], 1.5, me[1], n[0] * s, 0, n[1] * s, 4), side = free(1) >= free(-1) ? 1 : -1, room = Math.min(2.5, Math.max(0.9, free(side) - 0.35));
    const back = { x: gc.x, z: gc.z, yaw: gc.yaw }, brain = gc.brain; gc.brain = { update() {} };
    let over = false;
    const end = () => {
      if (over) return; over = true; self.card.visible = false; self.el.classList.remove('on'); self.busy = null; gc.brain = brain; gc.pose.activity = null; pc.pose.activity = null;
      if (H.job !== J) return;
      if (ok) { J.checked[ck.id] = true; J.sus = 0; radio(H, H.level + 'b'); } else { J.susWhy = 'Your ID was refused'; H.expose('Your ID was refused'); }
    };
    P.aiming = false; pc.weapon = null; pc.vx = pc.vz = 0;
    G.cutscene.play('idcheck', function* () {
      const CS = this, F2 = (c, x, z) => Math.atan2(x - c.x, z - c.z), at = (f, s) => X(f, s * side), cut = (a, ay, b, by) => CS.cut(a[0], ay, a[1], b[0], by, b[1]), mid = X(1.75, 0), say = (s) => CS.say('Guard', s);
      const turn = (c, x, z) => { CS.tasks.push((dt) => { const y = F2(c, x, z); c.yaw += angDiff(y, c.yaw) * Math.min(1, dt * 9); return Math.abs(angDiff(y, c.yaw)) < 0.03; }); };
      // the card and the hands: whoever holds it has it up in front of them, and it changes hands halfway between the two
      const E = (k) => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); }, H1 = { holder: pc, go: null, t: 0 }, own = (c) => { const s = Math.sin(c.yaw), k = Math.cos(c.yaw), f = c === gc ? 0.36 : 0.3, r = c === gc ? 0.07 : 0.16; return [c.x + s * f - k * r, c.y + (c === gc ? 1.3 : 1.08), c.z + k * f + s * r]; };
      const hand = (c, q, w) => { const V = () => new THREE.Vector4(), I = c.pose.ik || (c.pose.ik = { f: -1, hL: V(), hR: V(), fL: V(), fR: V(), lean: 0, twist: 0, roll: 0 }); I.f = G.frame; I.hL.w = I.fL.w = I.fR.w = 0; I.lean = I.twist = I.roll = I.turn = I.side = 0; I.stand = true; I.hR.set(q[0], q[1], q[2], w); };
      const lerp = (p, q, k) => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k];
      const show = (q, c) => { self.card.visible = true; self.card.position.set(q[0], q[1] + 0.06, q[2]); self.card.rotation.set(-0.55, c.yaw + Math.PI, 0, 'YXZ'); };
      CS.tasks.push((dt) => {
        if (dt > 9) return true; const go = H1.go; if (!H1.holder) return false;
        if (!go) { if (H1.out) { const q = own(H1.holder); hand(H1.holder, q, 1); show(q, H1.holder); } return false; }
        H1.t += dt; const t = H1.t, a = H1.holder, M = [(pc.x + gc.x) / 2, pc.y + 1.17, (pc.z + gc.z) / 2], qa = lerp(own(a), M, E(t / 0.5)), qb = lerp(M, own(go), E((t - 0.75) / 0.45));
        hand(a, qa, (H1.out ? 1 : E(t / 0.35)) * (1 - E((t - 0.72) / 0.4))); hand(go, qb, E((t - 0.2) / 0.4)); show(t < 0.68 ? qa : qb, t < 0.68 ? a : go);
        if (t > 1.2) { H1.holder = go; H1.go = null; H1.out = true; } return false;
      });
      const give = (c) => { H1.go = c; H1.t = 0; }, away = () => { H1.holder = null; self.card.visible = false; };
      const s0 = X(1.12, dist(gc.x, gc.z, ...X(1.12, 1.3)) < dist(gc.x, gc.z, ...X(1.12, -1.3)) ? 1.3 : -1.3); gc.x = s0[0]; gc.z = s0[1]; gc.y = pc.y; gc.weapon = null;
      cut(at(1.75, room), 1.62, mid, 1.32);
      const w = CS.walkTo(gc, him[0], him[1], 1.7), w2 = CS.walkTo(pc, me[0], me[1], 1.7), t0 = CS.active.t; say(first ? pick(['Good evening. ID, please.', 'Hold it there. ID, please.', 'Card, please. Everybody shows it.']) : pick(['ID, please.', 'Card, please.']));
      yield () => (w() && w2()) || CS.active.t - t0 > 1.6;
      gc.x = him[0]; gc.z = him[1]; pc.x = me[0]; pc.z = me[1]; gc.vx = gc.vz = pc.vx = pc.vz = 0; turn(gc, pc.x, pc.z); turn(pc, gc.x, gc.z);
      yield 0.25; give(gc); yield 1.15;
      cut(at(2.55, 0.5), 1.68, [gc.x, gc.z], 1.42); self.showCard(J, ok); yield 0.7; say(ok ? pick(['Hm. Let me see.', 'New face.', 'One moment.']) : pick(['Hm.', 'Let me see that.', 'This one is for the lobby...'])); yield first || !ok ? 1.5 : 0.9;
      self.stamp(ok); bus.emit('sound', ok ? 'ui' : 'wanted'); yield first || !ok ? 0.9 : 0.6;
      if (ok) {
        say(pick(['All good. Here you go.', 'That is you. Have a good shift.', 'Thank you. Go ahead.'])); cut(at(1.75, room), 1.62, mid, 1.32); self.el.classList.remove('on'); give(pc); yield 1.35; away();
        const aside = CS.walkTo(gc, ...X(0.95, -1.25 * side), 1.6); cut(at(4.1, 0.85), 2.0, [g.cx, g.cz], 1.2); self.letIn = true; const t1 = CS.active.t; yield () => aside() && CS.active.t - t1 > 0.9 || CS.active.t - t1 > 1.8; turn(gc, pc.x, pc.z); yield 0.25;
      } else {
        away(); say(pick(['This does not open this door. Who are you?', 'Level three only. Stay right where you are.', 'Nice try. Security!'])); const h = X(0.4, 0.5); CS.cut(h[0], 1.75, h[1], pc.x, 1.5, pc.z); self.el.classList.remove('on'); CS.shake(0.03, 0.4); yield 1.5; pc.pose.activity = 'shrug';
        const p = X(3.9, 0.9); CS.cut(p[0], 1.9, p[1], gc.x, 1.4, gc.z); gc.pose.activity = 'point'; bus.emit('sound', 'wanted'); yield 1.2;
      }
    }, () => { void back; end(); });
  }
  showCard(J, ok) {
    const gov = J.kind === 'gov', nm = G.save.data.name || 'You', el = this.el, key = 'who:' + (G.player.char.modelName || G.save.data.look.model || 'male');
    el.className = gov ? 'gov' : ''; el.innerHTML = `<header>${gov ? 'CITY OF MIAMI' : 'FLAMINGO CASINO'}<i>${gov ? 'Government Tower' : 'Staff'}</i></header><div><figure><img alt=""></figure><p><b>${escapeHtml(nm)}</b><span>${gov ? 'Office of Permits' : 'Floor service'}</span><em>Access level <u>1</u></em></p></div><s></s><strong>${ok ? 'CLEARED' : 'NO ACCESS'}</strong>`;
    const im = el.querySelector('img'), set = (u) => { if (u) { im.src = u; im.classList.add('in'); } }; try { const u = pic(key, set); if (u) set(u); } catch (e) { void e; }
    void el.offsetWidth; el.classList.add('on');
  }
  stamp(ok) { this.el.classList.add(ok ? 'ok' : 'bad'); }
}
export { leadOf };
