// Clothing: seven kinds of store with their own racks (garments.js cuts what's on them), a fitting that shows it going
// on, the wardrobe at home, and headwear you can put on and take off anywhere. A new outfit is a new description, as far
// as the police are concerned.
import { G, bus, fmtMoney, dist2, clamp, how } from './game.js';
import { HATS, hatOf } from './hats.js';
import { GARMENTS, SLOTS, worn, fitsOf } from './garments.js';
import { RACKS } from './clothesroom.js';
import { openShop } from './shopui.js';
import { SHIRTS, PANTS, LOOKS } from './buildings.js';
import { Character } from './characters.js';
import { CLOTHES_SUBS, poiToWorld } from './map.js';

const SLOT_TAB = { top: 'Tops', bottom: 'Trousers and shorts', shoes: 'Shoes' };
export const isClothes = (sub) => CLOTHES_SUBS.includes(sub);
const today = () => { const n = (G.save.data.day || 0) + 3, ids = Object.keys(GARMENTS), out = []; let s = n * 7919 + 11; while (out.length < 11) { s = (s * 16807) % 2147483647; const id = ids[s % ids.length]; if (!out.includes(id)) out.push(id); } return out; };

const same = (a, b) => a && b && a.every((v, i) => Math.abs(v - b[i]) < 0.02);
export const owned = () => G.save.data.inv.hats || (G.save.data.inv.hats = []);
export const closet = () => (Array.isArray(G.save.data.inv.clothes) ? G.save.data.inv.clothes : (G.save.data.inv.clothes = []));
const send = () => { if (G.net && G.net.connected) G.net.send({ t: 'look', look: G.save.data.look }); };
const undercover = () => !!((G.heists && G.heists.job && G.heists.job.disguised) || G.player.char.wear);

// put a hat on, or take it off (null); from the toolbar, B or the wardrobe
export function wear(id, quiet) {
  const look = G.save.data.look, P = G.player;
  if (look.hat === id) id = null;
  if (id) G.save.data.inv.lastHat = id;
  look.hat = id || null;
  P.applyLook(look); G.save.dirty(); bus.emit('invChanged'); bus.emit('sound', 'click'); send();
  if (!P.char.vehicle && !P.activity) { P.char.pose.activity = 'think'; setTimeout(() => { if (P.char.pose.activity === 'think' && !P.activity) P.char.pose.activity = null; }, 550); }
  if (!quiet) G.ui.toast(id ? `${hatOf(id).name} on` : `${(hatOf(G.save.data.inv.lastHat) || { name: 'Hat' }).name} off`, 1300);
  G.police.lookChanged();
}
export function toggleHat() {
  const own = owned();
  if (!own.length) { G.ui.toast('You don\'t own any headwear. Clothing stores sell it, they\'re on the map', 3200); return; }
  wear(G.save.data.look.hat || (own.includes(G.save.data.inv.lastHat) ? G.save.data.inv.lastHat : own[0]));
}

// ---------------------------------------------------------------- putting it on
// The camera comes round to look at you, you pull it on, and it's there. `str` = 'hoodie:3', or null to take the slot off
function change(slot, str) { const look = G.save.data.look; if (str) look[slot] = str; else delete look[slot]; if (!undercover()) { G.player.applyLook(look); send(); } G.save.dirty(); G.police.lookChanged(); }
export function putOn(slot, str) {
  const P = G.player, pc = P.char, CS = G.cutscene, busy = pc.vehicle || P.activity || CS.active || P.state !== 'alive' || undercover() || (G.police.stars && !G.police.searching);
  if (busy) { change(slot, str); return; }
  // where there's room for the camera: in front of you if possible, else whichever way is clear
  let yaw = pc.yaw, room = 0; const y = pc.y + 1.25;
  for (const o of [0, 0.5, -0.5, 1, -1, 1.7, -1.7, 2.4, -2.4, 3.14]) { const a = pc.yaw + o, d = G.city.raycast(pc.x, y, pc.z, Math.sin(a), 0, Math.cos(a), 3); if (d > room + 0.25) { room = d; yaw = a; } if (d >= 2.9) break; }
  const D = clamp(room - 0.35, 1.1, slot === 'shoes' ? 1.9 : 2.5), aim = { top: [1.35, 1.12], bottom: [1.05, 0.72], shoes: [0.75, 0.2] }[slot], pose = { top: 'dressup', bottom: 'dressdown', shoes: 'kneel' }[slot], w = worn(str);
  let done = false; const swap = () => { if (done) return; done = true; change(slot, str); bus.emit('sound', 'cut'); };
  CS.play('fitting', function* () {
    const at = (o, d, h) => [pc.x + Math.sin(yaw + o) * d, pc.y + h, pc.z + Math.cos(yaw + o) * d]; pc.vx = pc.vz = 0; pc.yaw = yaw; pc.weapon = null;
    const side = room > 2.4 ? 0.34 : 0.1; CS.cut(...at(side, D, aim[0]), pc.x, pc.y + aim[1], pc.z); CS.glide(...at(-side, D * 0.94, aim[0]), pc.x, pc.y + aim[1], pc.z, 0.9);
    CS.tasks.push((dt) => { pc.vx = pc.vz = 0; pc.pose.walk = pc.pose.run = 0; pc.animate(dt); return CS.active && CS.active.t > 9; });
    pc.pose.activity = pose; pc.pose.actT = 0; bus.emit('sound', 'grab'); yield 0.62; swap(); yield 0.6; pc.pose.activity = slot === 'shoes' ? null : 'admire'; pc.pose.actT = 0; if (w) G.ui.bigText(w.g.name, '#ff8fc4', ''); yield 1.0;
  }, () => { swap(); pc.pose.activity = null; P.camYaw = yaw + Math.PI; pc.yaw = yaw; });
}

// ---------------------------------------------------------------- the store, and the wardrobe at home
const num = (c) => (Math.round(Math.min(1, c[0]) * 255) << 16) | (Math.round(Math.min(1, c[1]) * 255) << 8) | Math.round(Math.min(1, c[2]) * 255), HIDE = (h) => (h >= 1 ? 'Completely' : h >= 0.5 ? 'A lot' : h >= 0.4 ? 'Some' : 'A little');
// what a colour is called
function colName(c) { const [r, g, b] = c.map((v) => Math.min(1, v)), mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; if (d < 0.09) return mx > 0.85 ? 'White' : mx > 0.6 ? 'Light grey' : mx > 0.3 ? 'Grey' : 'Black'; let h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; const n = h < 18 || h > 342 ? (mn > 0.45 ? 'Coral' : 'Red') : h < 42 ? (mx < 0.62 ? 'Brown' : mn > 0.5 ? 'Sand' : 'Orange') : h < 70 ? (mn > 0.5 ? 'Cream' : 'Yellow') : h < 160 ? (mn > 0.5 ? 'Mint' : 'Green') : h < 200 ? 'Teal' : h < 255 ? (mx < 0.45 ? 'Navy' : mn > 0.5 ? 'Sky blue' : 'Blue') : h < 290 ? 'Purple' : 'Pink'; return mx < 0.32 && n !== 'Navy' ? 'Dark ' + n.toLowerCase() : n; }
const lookKey = () => { const l = G.save.data.look; return [l.model, l.top, l.bottom, l.shoes, num(l.shirt || [1, 1, 1]), num(l.pants || [1, 1, 1])].join('_').replace(/:/g, '.'); };
const fitPic = (str) => `fit:${str}:${lookKey()}`;
const hatItem = (h) => { const has = owned().includes(h.id), on = G.save.data.look.hat === h.id; return { id: h.id, name: h.name, price: h.price, pic: 'hat:' + h.id, own: on ? 'Wearing it' : has ? 'Yours' : null, cta: on ? 'Take it off' : has ? 'Put it on' : null, specs: [['Hides your face', HIDE(h.hide), h.hide]] }; };

export function openClothes(s) { if (s) openRacks(s); else openCloset(); }
function openRacks(s) {
  const R = RACKS[s.sub] || RACKS.tees, stock = R.stock || today(), k = s.sub === 'thrift' ? 0.5 : 1, look = G.save.data.look;
  const tabs = SLOTS.slice().reverse().filter((sl) => stock.some((id) => GARMENTS[id].slot === sl)).map((sl) => [sl, SLOT_TAB[sl]]); tabs.sort((a, b) => ['top', 'bottom', 'shoes'].indexOf(a[0]) - ['top', 'bottom', 'shoes'].indexOf(b[0]));
  openShop({ id: 'cl:' + s.id, name: s.name, line: R.line, sign: R.sign, tabs: tabs.concat([['hats', 'Headwear']]),
    foot: 'Whatever you buy also hangs in the wardrobe in any home of yours. New clothes are a new description: if the cops can\'t see you change, they\'re looking for somebody else.',
    items: (tab) => (tab === 'hats' ? HATS.filter((h) => R.hats.includes(h.id) || R.hats.some((x) => h.id.startsWith(x))).map(hatItem) : stock.map((id) => GARMENTS[id]).filter((g) => g.slot === tab).map((g) => {
      const price = Math.round(g.price * k / 5) * 5, cols = g.cols.map((c) => c[0] * 32 + g.cols.indexOf(c)), idx = (c) => c % 32;
      return { id: g.id, name: g.name, desc: g.d, cols, swatch: (c) => g.cols[idx(c)], pic: `wear:${g.id}:$`, picCol: idx, price, was: k < 1 ? g.price : 0,
        by: (c) => { const str = `${g.id}:${idx(c)}`, on = look[g.slot] === str, has = closet().includes(str); return { bigPic: fitPic(str), own: on ? 'Wearing it' : has ? 'In your closet' : null, cta: on ? 'Take it off' : has ? 'Put it on' : `Buy and put on for ${fmtMoney(price)}`, more: has || G.save.data.money < price ? null : [['keep', 'Buy it for later']] }; } };
    })),
    buy: (it, how) => {
      if (hatOf(it.id) && !GARMENTS[it.id]) return buyHat(it.id);
      const g = GARMENTS[it.id], str = `${g.id}:${how.col % 32}`, C = closet();
      if (!C.includes(str)) { const price = it.price; if (!G.save.spend(price)) { G.ui.toast(`Not enough cash (${fmtMoney(price)})`); return; } C.push(str); bus.emit('sound', 'cash'); G.save.dirty(); if (G.qb) G.qb.log(price, s.name, g.name, 'out'); if (how.act === 'keep') { G.ui.toast(`${g.name}: it's in your closet`); return; } }
      G.ui.closeDialog(); putOn(g.slot, look[g.slot] === str ? null : str); return 'close';
    } });
}
function buyHat(id) { const h = hatOf(id), own = owned(); if (!own.includes(h.id)) { if (!G.save.spend(h.price)) { G.ui.toast(`Not enough cash (${fmtMoney(h.price)})`); return; } own.push(h.id); bus.emit('sound', 'cash'); if (G.save.data.look.hat === h.id) G.save.data.look.hat = null; } wear(h.id, true); }
function openCloset() {
  const d = G.save.data, plain = ['male', 'female'].includes(d.look.model), C = closet(), hang = (slot) => C.map(worn).filter((w) => w && w.g.slot === slot);
  const tint = (key, list, what) => list.map((c, i) => { const on = same(d.look[key], c); return { id: `${key}:${i}`, name: `${colName(c)} ${what}`, desc: 'What you wear when you wear nothing from a store.', price: on ? undefined : 0, pic: `${what === 'shirt' ? 'shirt' : 'pants'}:${num(c)}`, own: on ? 'Your colour' : null, cta: on ? null : 'Change to this' }; });
  openShop({ id: 'wardrobe', name: 'Wardrobe', line: 'Everything you own, and who you feel like today.', sign: ['#2b2036', '#5a4470'],
    tabs: [['top', 'Tops'], ['bottom', 'Trousers and shorts'], ['shoes', 'Shoes'], ['hats', 'Headwear']].concat(plain ? [['base', 'Basics']] : [], [['who', 'Who you are']]), none: 'Nothing here yet. Clothing stores are all over the city, look for the shirt on the map.',
    foot: `Put your hat on or take it off with ${how('the cap button at the top right', 'B', '{down}')} or the toolbar. If the cops can't see you change, they'll be looking for somebody else.`,
    items: (tab) => (tab === 'hats' ? HATS.filter((h) => owned().includes(h.id)).map(hatItem) : tab === 'base' ? tint('shirt', SHIRTS, 'shirt').concat(tint('pants', PANTS, 'trousers'))
      : tab === 'who' ? LOOKS.map((l) => ({ id: 'm:' + l.model, name: l.name, desc: 'Changes the whole of you: face, build and voice stay with the look. Your clothes come along.', own: d.look.model === l.model ? 'This is you' : null, lock: l.rep && (d.gangStory || 0) < l.rep ? 'Locked for now' : null, price: d.look.model === l.model ? undefined : 0, cta: d.look.model === l.model ? null : 'Be them', pic: 'who:' + l.model }))
        : hang(tab).map((w) => { const on = d.look[tab] === w.key; return { id: 'w:' + w.key, name: w.g.name, desc: w.g.d, pic: `wear:${w.key}`, bigPic: fitPic(w.key), own: on ? 'Wearing it' : 'Yours', cta: on ? 'Take it off' : 'Put it on' }; })),
    buy: (it) => {
      const [k, i, j] = it.id.split(':');
      if (k === 'w') { const w = worn(`${i}:${j}`); if (!w) return; G.ui.closeDialog(); putOn(w.g.slot, d.look[w.g.slot] === w.key ? null : w.key); return 'close'; }
      if (k === 'shirt' || k === 'pants') { d.look[k] = (k === 'shirt' ? SHIRTS : PANTS)[+i].slice(); G.homes.applyLook(); G.police.lookChanged(); return; }
      if (k === 'm') { d.look.model = i; G.homes.applyLook(); G.police.lookChanged(); return; }
      buyHat(it.id);
    } });
}

// ---------------------------------------------------------------- the mannequins: only there while you're close enough to see them
const DOLL = { model: 'male', skin: [-0.86, -0.83, -0.79], shirt: [0.95, 0.93, 0.9], pants: [0.95, 0.93, 0.9] };
export class Mannequins {
  constructor() { this.on = new Map(); this.chars = []; this.t = 0; }
  update(dt) {
    this.t -= dt; if (this.t > 0) return; this.t = 0.5; const pc = G.player.char, far = G.R.ultra ? 60 : 38; let was = false;
    for (const p of this.list || (this.list = G.map.pois.filter((q) => q.dolls && RACKS[q.sub]))) {
      const cx = p.shopCx === undefined ? p.cx : p.shopCx, cz = p.shopCz === undefined ? p.cz : p.shopCz, near = dist2(cx, cz, pc.x, pc.z) < far * far, L = this.on.get(p);
      if (near && !L) { was = true; this.on.set(p, p.dolls.map(([lx, lz, y, a], i) => {
        const [x, z] = poiToWorld({ cx, cz, yaw: p.yaw }, lx, lz), o = RACKS[p.sub].dolls[(i + (p.sub === 'thrift' ? (G.save.data.day || 0) : 0)) % 3], c = new Character('male', x, z, p.yaw + a);
        Object.assign(c, { y, paint: DOLL.shirt, paint2: DOLL.pants, skin: DOLL.skin, hat: o[3] || null, fits: fitsOf({ top: o[0], bottom: o[1], shoes: o[2] }) });
        c.pose.activity = 'pose'; c.pose.style = i; return c;
      })); } else if (!near && L) { was = true; this.on.delete(p); }
    }
    if (was) this.chars = [...this.on.values()].flat();
  }
}
