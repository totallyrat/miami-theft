// Buying things over the counter: walk up to the till of an open store and shop. Instant, and 10% cheaper than
// having a Zamazama drone bring it.
import { G, bus, fmtMoney, pick, escapeHtml } from './game.js';
import { WEAPONS } from './weapons.js';
import { ZSHOPS } from './drones.js';
import { openClothes } from './clothes.js';
import { openShop } from './shopui.js';
import { hasPic } from './goods.js';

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

// each kind of shop has the colours of its own sign, and something to say
const SIGN = {
  ammo: [['#3a0d0d', '#b8261c'], 'Guns and rounds over the counter. No questions, no paperwork.'], pharm: [['#0b4f4a', '#14a08f'], 'Patch yourself up. Open all night.'],
  sunny: [['#8a3a06', '#f08a1c'], 'Everything you need, five minutes ago.'], bodega: [['#5c1238', '#d63a6a'], 'Abierto. Always.'], gas: [['#12324e', '#2f86c4'], 'Snacks, kits and scratch-offs.'],
  liquor: [['#2b1a4a', '#7a4bc4'], 'You drink it here or you drink it outside.'], donut: [['#a83266', '#f5859f'], 'Fresh at five, gone by ten.'], pizza: [['#7a1512', '#d8482a'], 'By the slice or by the pie.'],
  ice: [['#1f6f86', '#58c2cc'], 'Made here every morning.'], taco: [['#7d2a08', '#e88a22'], 'Straight off the plancha.'], juice: [['#2f5e12', '#86b82c'], 'Pressed while you wait.'], cafe2: [['#3a1f12', '#99602f'], 'Cuban coffee and something sweet.'],
};
const PIC = { sand: 'sandwich', box: 'dbox', medkit: 'medkit', fak: 'fak', cone: 'cone' };
const GUN = { pistol: ['Easy to carry, quick to draw', 0.3, 0.45, 0.4], smg: ['Sprays. Best up close', 0.35, 0.95, 0.35], shotgun: ['Ends arguments at arm\'s length', 0.9, 0.2, 0.15], rifle: ['Accurate a long way out', 0.6, 0.75, 0.9], rpg: ['For when it has to be gone', 1, 0.06, 0.8] };
export function openStore(s) {
  if (s.sub === 'tees' || s.sub === 'surf') { openClothes(s); return; }
  const items = STORE_MENU[s.sub](), inv = G.save.data.inv, [sign, line] = SIGN[s.sub] || [null, ''];
  const count = (it) => (it.id.startsWith('medkit') || it.id === 'fak' ? ['You carry', `${inv.medkits || 0}`] : it.id === 'armor' ? ['You carry', `${inv.armor || 0}`] : it.ammo && inv.weapons[it.ammo] ? ['You carry', `${inv.weapons[it.ammo].mag + inv.weapons[it.ammo].reserve} rounds`] : !it.now && it.give ? ['Snacks in your bag', `${inv.snacks || 0}`] : null);
  openShop({ id: 'store:' + (s.id || s.sub), name: s.name, line, sign, foot: 'You take it with you: no waiting for a drone, and 10% under Zamazama prices.', tabs: s.sub === 'ammo' ? [['guns', 'Guns'], ['ammo', 'Ammunition'], ['armor', 'Protection']] : null,
    items: (tab) => items.filter((it) => !tab || (tab === 'guns' ? it.weapon : tab === 'ammo' ? it.ammo : !it.weapon && !it.ammo)).map((it) => {
      const g = GUN[it.weapon];
      return { id: it.id, name: it.name, desc: escapeHtml(g ? `${g[0]}. ${it.desc}.` : it.desc), price: it.price, pic: it.weapon ? 'gun:' + it.weapon : hasPic(it.id) ? it.id : PIC[it.id], own: it.weapon && inv.weapons[it.weapon] ? 'You own it' : null, lock: it.ammo && !inv.weapons[it.ammo] ? `You need a ${WEAPONS[it.ammo].name} first` : null, specs: g ? [['Damage', '', g[1]], ['Fire rate', '', g[2]], ['Range', '', g[3]]] : [count(it)] };
    }),
    buy: (x) => { const it = items.find((i) => i.id === x.id); if (!buy(it)) return; if (it.now) { G.ui.closeDialog(); it.use(); return 'close'; } } });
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
