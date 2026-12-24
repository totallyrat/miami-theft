// Buying things over the counter: walk up to the till of an open store and shop. Instant, and 10% cheaper than
// having a Zamazama drone bring it.
import { G, bus, fmtMoney, pick, escapeHtml } from './game.js';
import { WEAPONS } from './weapons.js';
import { ZSHOPS } from './drones.js';
import { openClothes } from './clothes.js';

const z = (shop, id) => ZSHOPS.find((s) => s.id === shop).items.find((i) => i.id === id);
const off = (it) => Object.assign({}, it, { price: Math.round(it.price * 0.9) });
const snack = (id, icon, name, price, n = 1) => ({ id, icon, name, desc: n > 1 ? `${n} snacks · +20 HP each` : '+20 HP, keep it for later', price, give: (inv) => { inv.snacks += n; } });
const drink = (id, icon, name, price, hp, line) => ({ id, icon, name, desc: `Drink it now · +${hp} HP`, price, now: true, use: () => {
  const P = G.player, pc = P.char;
  P.activity = { type: 'drink', t: 0, dur: 1.6, onDone: () => { pc.health = Math.min(P.maxHealth(), pc.health + hp); G.ui.toast(line); bus.emit('sound', 'heal'); } };
} });
const firstAid = { id: 'fak', icon: '🩹', name: 'First aid kit', desc: 'Heals 65 HP', price: 150, give: (inv) => { inv.medkits++; } };
const lotto = { id: 'lotto', icon: '🎟️', name: 'Scratch-off ticket', desc: 'Win up to $25,000', price: 20, now: true, use: () => {
  const r = Math.random();
  const win = r < 0.0002 ? 25000 : r < 0.0042 ? 1000 : r < 0.0242 ? 200 : r < 0.1442 ? 40 : 0; // the house always wins (~$18 back per $20)
  if (win) { G.save.addMoney(win); G.ui.moneyPop(win); bus.emit('sound', 'cash'); G.ui.toast(win >= 1000 ? `🎉 JACKPOT! The ticket pays ${fmtMoney(win)}!` : `🎟️ Winner! ${fmtMoney(win)}`); }
  else G.ui.toast(pick(['🎟️ Nothing. Try again?', '🎟️ So close. (Not really.)', '🎟️ Better luck next time']));
} };
const ammoStore = () => [
  ...['pistol', 'smg', 'shotgun', 'rifle', 'rpg'].map((w) => ({ id: w, icon: WEAPONS[w].icon, name: WEAPONS[w].name, desc: `Comes with ${WEAPONS[w].ammo} rounds`, price: Math.round(WEAPONS[w].price * 0.9), weapon: w })),
  ...['pistol', 'smg', 'shotgun', 'rifle', 'rpg'].map((w) => ({ id: w + '_ammo', icon: '📦', name: WEAPONS[w].name + ' ammo', desc: `+${WEAPONS[w].ammo} rounds`, price: Math.round(WEAPONS[w].ammoPrice * 0.9), ammo: w })),
  off(z('pharmacy', 'armor')),
];
const mart = () => [snack('sand', '🥪', 'Cuban sandwich', 25), snack('pack', '🍫', 'Snack pack', 65, 3), drink('energy', '🥤', 'Energy drink', 12, 12, '⚡ Wide awake. +12 HP'), firstAid, lotto];
export const STORE_MENU = {
  ammo: ammoStore,
  pharm: () => [off(z('pharmacy', 'medkit')), off(z('pharmacy', 'medkit3')), off(z('pharmacy', 'armor')), snack('bar', '🍫', 'Protein bar', 20), drink('vit', '🧃', 'Vitamin water', 10, 10, '💧 Hydrated. +10 HP')],
  sunny: mart, bodega: mart, gas: mart,
  liquor: () => [drink('rum', '🥃', 'Shot of rum', 30, 15, '🥃 Smooth. +15 HP'), drink('beer', '🍺', 'Cold beer', 12, 8, '🍺 Refreshing. +8 HP'), snack('chips', '🥨', 'Bag of chips', 15), lotto],
  donut: () => [snack('donut', '🍩', 'Glazed donut', 8), snack('box', '📦', 'Box of six', 42, 6), drink('coffee', '☕', 'Coffee', 6, 6, '☕ Hot. +6 HP')],
  pizza: () => [snack('slice', '🍕', 'Pizza slice', 6), snack('pie', '🍕', 'Whole pie', 40, 8), drink('soda', '🥤', 'Soda', 5, 5, '🥤 Fizzy. +5 HP')],
  ice: () => [snack('scoop', '🍨', 'Two scoops', 9), snack('cone', '🍦', 'Guava cone', 11), snack('tub', '🍨', 'Family tub', 38, 5), drink('shake', '🥤', 'Coconut shake', 12, 14, '🥤 Cold and sweet. +14 HP')],
  taco: () => [snack('pastor', '🌮', 'Taco al pastor', 6), snack('fishtaco', '🌮', 'Fish taco', 8), snack('dozen', '🌮', 'A dozen, mixed', 72, 12), drink('horchata', '🥛', 'Horchata', 6, 8, '🥛 Cinnamon. +8 HP')],
  juice: () => [drink('mango', '🥭', 'Mango and lime', 9, 18, '🥭 Straight from the fruit. +18 HP'), drink('green', '🥝', 'Green one', 11, 24, '🥝 Tastes healthy. +24 HP'), snack('coco', '🥥', 'Fresh coconut', 8), snack('fruit', '🍍', 'Fruit cup', 10)],
  cafe2: () => [drink('cafecito', '☕', 'Cafecito', 3, 10, '☕ ¡Qué rico! +10 HP'), snack('pastel', '🥐', 'Pastelito', 5), snack('cubano', '🥪', 'Cubano', 25)],
};

export function canBuy(sub) { return !!STORE_MENU[sub] || sub === 'tees' || sub === 'surf'; }

export function openStore(s) {
  if (s.sub === 'tees' || s.sub === 'surf') { openClothes(s); return; }
  const items = STORE_MENU[s.sub]();
  const inv = G.save.data.inv;
  const card = (it) => {
    const owned = it.weapon && inv.weapons[it.weapon], noGun = it.ammo && !inv.weapons[it.ammo];
    return `<div class="vcard" data-id="${it.id}">
      <div class="vhead"><b>${it.icon} ${escapeHtml(it.name)}</b></div>
      <div class="muted">${escapeHtml(owned ? 'You own this' : noGun ? `Needs a ${WEAPONS[it.ammo].name}` : it.desc)}</div>
      <button class="buy" ${owned || noGun ? 'disabled style="opacity:.45"' : ''}>${owned ? 'Owned' : fmtMoney(it.price)}</button></div>`;
  };
  const html = `<h2>${escapeHtml(s.name)}</h2><p class="muted">Over the counter: instant, 10% under Zamazama prices. Cash: <b class="cash">${fmtMoney(G.save.data.money)}</b></p>
    <div class="dealer">${items.map(card).join('')}</div>`;
  G.ui.dialog(html, (root) => {
    root.querySelectorAll('.vcard').forEach((el) => el.querySelector('.buy').addEventListener('click', () => {
      const it = items.find((i) => i.id === el.dataset.id);
      if (buy(it)) {
        if (it.now || it.weapon) { G.ui.closeDialog(); if (it.use) it.use(); return; }
        const c = root.querySelector('.cash'); if (c) c.textContent = fmtMoney(G.save.data.money);
      }
    }));
  }, items.length > 6);
}

function buy(it) {
  const inv = G.save.data.inv;
  if (it.weapon && inv.weapons[it.weapon]) { G.ui.toast('You already own that — buy ammo instead'); return false; }
  if (it.ammo && !inv.weapons[it.ammo]) { G.ui.toast(`You need a ${WEAPONS[it.ammo].name} first`); return false; }
  if (!G.save.spend(it.price)) { G.ui.toast(`Not enough cash (${fmtMoney(it.price)})`); bus.emit('sound', 'click'); return false; }
  if (it.weapon) { inv.weapons[it.weapon] = { mag: WEAPONS[it.weapon].mag, reserve: WEAPONS[it.weapon].ammo - WEAPONS[it.weapon].mag }; G.player.equip(it.weapon); G.ui.toast(`🔫 ${it.name} — locked and loaded`); }
  else if (it.ammo) { inv.weapons[it.ammo].reserve += WEAPONS[it.ammo].ammo; G.ui.toast(`📦 +${WEAPONS[it.ammo].ammo} ${WEAPONS[it.ammo].name} rounds`, 1400); }
  else if (it.give) { it.give(inv); G.ui.toast(`🛍️ ${it.name}`, 1400); }
  bus.emit('sound', 'cash');
  bus.emit('invChanged');
  G.save.dirty();
  return true;
}
