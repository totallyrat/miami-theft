// The clothing counter at Beach Bum Tees and the surf shops: headwear you can put on and take off anywhere, and new
// shirts and trousers. Both change what the police are looking for.
import { G, bus, fmtMoney, escapeHtml } from './game.js';
import { HATS, hatOf, hatIcon } from './hats.js';
import { SHIRTS, PANTS, LOOKS } from './buildings.js';

const css = (c) => `rgb(${c.map((v) => Math.round(Math.min(1, v) * 255)).join(',')})`, same = (a, b) => a && b && a.every((v, i) => Math.abs(v - b[i]) < 0.02);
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

export function openClothes(s) {
  let tab = 'hats';
  const draw = () => {
    const d = G.save.data, look = d.look, own = owned(), money = d.money;
    const hats = HATS.map((h) => { const has = own.includes(h.id), on = look.hat === h.id; return `<button class="cl-c${on ? ' on' : ''}" data-h="${h.id}"${!has && money < h.price ? ' data-poor' : ''}>${hatIcon(h)}<b>${escapeHtml(h.name)}</b><small>${on ? 'Wearing it' : has ? 'Yours, put it on' : fmtMoney(h.price)}</small></button>`; }).join('');
    const sw = (list, key) => `<div class="cl-sw">${list.map((c, i) => `<button data-s="${key}:${i}" class="${same(look[key], c) ? 'on' : ''}" style="background:${css(c)}" aria-label="${key} ${i + 1}"></button>`).join('')}</div>`;
    const plain = ['male', 'female'].includes(look.model);
    return `<h2>${escapeHtml(s ? s.name : 'Wardrobe')}</h2><div class="cl-tabs"><button data-t="hats" class="${tab === 'hats' ? 'on' : ''}">Headwear</button><button data-t="fit" class="${tab === 'fit' ? 'on' : ''}">Outfit</button><span>${fmtMoney(money)}</span></div>
      ${tab === 'hats' ? `<div class="cl-g">${hats}</div><p class="muted">Put it on or take it off with ${G.isTouch ? 'the cap button at the top right' : '<b>B</b>'} or the toolbar. If the cops can't see you do it, they'll be looking for somebody else.</p>`
        : `${plain ? '' : `<p class="muted">These colors go best with the Dude and Chica looks.</p>`}<h3>Shirt, ${s ? '$80' : 'free at home'}</h3>${sw(SHIRTS, 'shirt')}<h3>Trousers, ${s ? '$80' : 'free at home'}</h3>${sw(PANTS, 'pants')}${s ? '' : `<h3>Who you are</h3><div class="chips">${LOOKS.map((l) => (!l.rep || (d.gangStory || 0) >= l.rep ? `<button class="${look.model === l.model ? 'on' : ''}" data-m="${l.model}">${l.name}</button>` : `<button disabled>${l.name}, locked</button>`)).join('')}</div>`}`}`;
  };
  G.ui.dialog(`<div class="cl">${draw()}</div>`, (root) => {
    const el = root.querySelector('.cl'), redraw = () => { el.innerHTML = draw(); };
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      const d = G.save.data;
      if (b.dataset.t) { tab = b.dataset.t; redraw(); return; }
      if (b.dataset.h) {
        const h = hatOf(b.dataset.h), own = owned();
        if (!own.includes(h.id)) { if (!G.save.spend(h.price)) { G.ui.toast(`Not enough cash (${fmtMoney(h.price)})`); return; } own.push(h.id); bus.emit('sound', 'cash'); if (d.look.hat === h.id) d.look.hat = null; }
        wear(h.id, true); redraw(); return;
      }
      if (b.dataset.s) {
        const [k, i] = b.dataset.s.split(':'), c = (k === 'shirt' ? SHIRTS : PANTS)[+i];
        if (same(d.look[k], c)) return;
        if (s && !G.save.spend(80)) { G.ui.toast('Not enough cash ($80)'); return; }
        d.look[k] = c.slice(); G.homes.applyLook(); G.police.lookChanged(); redraw(); return;
      }
      if (b.dataset.m) { d.look.model = b.dataset.m; G.homes.applyLook(); G.police.lookChanged(); redraw(); }
    });
  }, true);
}
