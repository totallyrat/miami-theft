// The clothing counter at Beach Bum Tees and the surf shops: headwear you can put on and take off anywhere, and new
// shirts and trousers. Both change what the police are looking for.
import { G, bus, fmtMoney } from './game.js';
import { HATS, hatOf } from './hats.js';
import { openShop } from './shopui.js';
import { SHIRTS, PANTS, LOOKS } from './buildings.js';

const same = (a, b) => a && b && a.every((v, i) => Math.abs(v - b[i]) < 0.02);
export const owned = () => G.save.data.inv.hats || (G.save.data.inv.hats = []);

// put a hat on, or take it off (null); from the toolbar, B or the wardrobe
export function wear(id, quiet) {
  const look = G.save.data.look, P = G.player;
  if (look.hat === id) id = null;
  if (id) G.save.data.inv.lastHat = id;
  look.hat = id || null;
  P.applyLook(look); G.save.dirty(); bus.emit('invChanged'); bus.emit('sound', 'click');
  if (G.net && G.net.connected) G.net.send({ t: 'look', look });
  if (!P.char.vehicle && !P.activity) { P.char.pose.activity = 'think'; setTimeout(() => { if (P.char.pose.activity === 'think' && !P.activity) P.char.pose.activity = null; }, 550); }
  if (!quiet) G.ui.toast(id ? `${hatOf(id).name} on` : `${(hatOf(G.save.data.inv.lastHat) || { name: 'Hat' }).name} off`, 1300);
  G.police.lookChanged();
}
export function toggleHat() {
  const own = owned();
  if (!own.length) { G.ui.toast('You don\'t own any headwear. Clothing shops sell it (Beach Bum Tees on the map)', 3200); return; }
  wear(G.save.data.look.hat || (own.includes(G.save.data.inv.lastHat) ? G.save.data.inv.lastHat : own[0]));
}

const num = (c) => (Math.round(Math.min(1, c[0]) * 255) << 16) | (Math.round(Math.min(1, c[1]) * 255) << 8) | Math.round(Math.min(1, c[2]) * 255), HIDE = (h) => (h >= 1 ? 'Completely' : h >= 0.5 ? 'A lot' : h >= 0.4 ? 'Some' : 'A little');
// what a colour is called
function colName(c) { const [r, g, b] = c.map((v) => Math.min(1, v)), mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; if (d < 0.09) return mx > 0.85 ? 'White' : mx > 0.6 ? 'Light grey' : mx > 0.3 ? 'Grey' : 'Black'; let h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; const n = h < 18 || h > 342 ? (mn > 0.45 ? 'Coral' : 'Red') : h < 42 ? (mx < 0.62 ? 'Brown' : mn > 0.5 ? 'Sand' : 'Orange') : h < 70 ? (mn > 0.5 ? 'Cream' : 'Yellow') : h < 160 ? (mn > 0.5 ? 'Mint' : 'Green') : h < 200 ? 'Teal' : h < 255 ? (mx < 0.45 ? 'Navy' : mn > 0.5 ? 'Sky blue' : 'Blue') : h < 290 ? 'Purple' : 'Pink'; return mx < 0.32 && n !== 'Navy' ? 'Dark ' + n.toLowerCase() : n; }
export function openClothes(s) {
  const d = G.save.data, plain = () => ['male', 'female'].includes(d.look.model);
  const fit = (key, list, what) => list.map((c, i) => { const on = same(d.look[key], c); return { id: `${key}:${i}`, name: `${colName(c)} ${what}`, desc: plain() ? (s ? 'Try it on, walk out in it.' : 'Out of your own closet.') : 'Goes best with the Dude and Chica looks.', price: on ? undefined : s ? 80 : 0, pic: `${what === 'shirt' ? 'shirt' : 'pants'}:${num(c)}`, own: on ? 'Wearing it' : null, cta: on ? null : s ? 'Buy and wear it for $80' : 'Put it on' }; });
  openShop({ id: s ? 'cl:' + s.id : 'wardrobe', name: s ? s.name : 'Wardrobe', line: s ? 'A new look is a new face, as far as the police are concerned.' : 'Everything you own, and who you feel like today.', sign: s ? s.sub === 'surf' ? ['#0b4a66', '#21a0b8'] : ['#8f1f5c', '#ff6a5a'] : ['#2b2036', '#5a4470'],
    tabs: [['hats', 'Headwear'], ['shirt', 'Shirts'], ['pants', 'Trousers']].concat(s ? [] : [['who', 'Who you are']]),
    foot: `Put your hat on or take it off with ${G.isTouch ? 'the cap button at the top right' : 'B'} or the toolbar. If the cops can't see you do it, they'll be looking for somebody else.`,
    items: (tab) => (tab === 'hats' ? HATS.map((h) => { const has = owned().includes(h.id), on = d.look.hat === h.id; return { id: h.id, name: h.name, price: h.price, pic: 'hat:' + h.id, own: on ? 'Wearing it' : has ? 'Yours' : null, cta: on ? 'Take it off' : has ? 'Put it on' : null, specs: [['Hides your face', HIDE(h.hide), h.hide]] }; })
      : tab === 'shirt' ? fit('shirt', SHIRTS, 'shirt') : tab === 'pants' ? fit('pants', PANTS, 'trousers')
        : LOOKS.map((l) => ({ id: 'm:' + l.model, name: l.name, desc: 'Changes the whole of you: face, build and voice stay with the look.', own: d.look.model === l.model ? 'This is you' : null, lock: l.rep && (d.gangStory || 0) < l.rep ? 'Locked for now' : null, price: d.look.model === l.model ? undefined : 0, cta: d.look.model === l.model ? null : 'Be them', art: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="24" cy="15" r="8"/><path d="M8 43c1-11 7-16 16-16s15 5 16 16"/></svg>' }))),
    buy: (it) => {
      const [k, i] = it.id.split(':');
      if (k === 'shirt' || k === 'pants') { const c = (k === 'shirt' ? SHIRTS : PANTS)[+i]; if (same(d.look[k], c)) return; if (s && !G.save.spend(80)) { G.ui.toast('Not enough cash ($80)'); return; } d.look[k] = c.slice(); if (s) bus.emit('sound', 'cash'); G.homes.applyLook(); G.police.lookChanged(); return; }
      if (k === 'm') { d.look.model = i; G.homes.applyLook(); G.police.lookChanged(); return; }
      const h = hatOf(it.id), own = owned(); if (!own.includes(h.id)) { if (!G.save.spend(h.price)) { G.ui.toast(`Not enough cash (${fmtMoney(h.price)})`); return; } own.push(h.id); bus.emit('sound', 'cash'); if (d.look.hat === h.id) d.look.hat = null; }
      wear(h.id, true);
    } });
}
