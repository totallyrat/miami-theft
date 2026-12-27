// One shop window for every shop in the city: the shop's own sign across the top, what it sells as pictures you pick
// from, and the thing you picked big on the right with what it does, what it costs and what you'd have left. On a phone
// the right side becomes a bar along the bottom.
//
// openShop({ id, name, line, sign: [colour, colour, ink], tabs: [[id, label, count]], tab, items: (tab) => [item], buy: (item, how) => 'close' | any, foot })
// item: { id, name, desc, price, was, pic, art, tag, specs: [[label, value, 0..1]], cols, col, own, lock, cta, sure, more: [[id, label]], head }
import { G, bus, fmtMoney, escapeHtml, clamp } from './game.js';
import { fillPics, hasPic } from './goods.js';

const E = escapeHtml, hex = (c) => '#' + (c >>> 0).toString(16).padStart(6, '0');
let last = null;

export function openShop(o) {
  const S = { tab: o.tab || (o.tabs && o.tabs[0][0]) || '', sel: o.sel || null, col: {}, sure: null, top: 0 };
  // opening the same shop again (after buying) keeps your place
  if (last && last.id === o.id && performance.now() - last.t < 600) { S.tab = o.tab || last.S.tab; S.sel = o.sel || last.S.sel; S.top = last.S.top; Object.assign(S.col, last.S.col); }
  const picOf = (it) => (it.pic ? it.pic.replace('$', String(it.picCol ? it.picCol(colOf(it)) : colOf(it))) : ''), colOf = (it) => (S.col[it.id] !== undefined ? S.col[it.id] : it.col !== undefined ? it.col : it.cols ? it.cols[0] : 0);
  // an item that is different in every colour (yours in black, not in red) says so in by(colour)
  const res = (it) => (it && it.by ? Object.assign({}, it, it.by(colOf(it))) : it), hexOf = (it, c) => { const q = it.swatch ? it.swatch(c) : [c]; return q.length > 1 ? `linear-gradient(135deg, ${hex(q[0])} 62%, ${hex(q[1])} 62%)` : hex(q[0]); };
  const big = (it) => (it.bigPic && hasPic(it.bigPic) ? `<img data-pic="${E(it.bigPic)}" alt="">` : img(it));
  const img = (it) => (it.pic && hasPic(it.pic) ? `<img data-pic="${E(picOf(it))}" alt="">` : it.art || '');
  const list = () => o.items(S.tab).filter(Boolean);
  let L = list();
  const cur = () => L.find((i) => i.id === S.sel) || L.find((i) => !i.own && !i.lock) || L[0];
  const priceTag = (it) => (it.own ? `<em class="own">${E(it.own === true ? 'Yours' : it.own)}</em>` : it.price === undefined ? '' : it.price === 0 ? '<em>Free</em>' : `<em${it.lock || G.save.data.money < it.price ? ' class="no"' : ''}>${fmtMoney(it.price)}</em>`);
  const tile = (it0, on, it = res(it0)) => `${it.head ? `<h4>${E(it.head)}</h4>` : ''}<button class="sh-it${on ? ' on' : ''}${it.own ? ' got' : ''}${it.lock ? ' lock' : ''}" data-i="${E(it.id)}" aria-pressed="${on}"><span class="sh-pic">${img(it)}${it.tag ? `<i>${E(it.tag)}</i>` : ''}</span><b>${E(it.name)}</b>${priceTag(it)}</button>`;
  const side = (it) => {
    if (!it) return `<div class="sh-none">${o.none || 'Nothing here right now.'}</div>`;
    const m = G.save.data.money, short = it.price !== undefined && !it.own && m < it.price, sure = S.sure === it.id, spec = (it.specs || []).filter(Boolean);
    const cta = it.lock ? it.lock : it.own && !it.cta ? (it.own === true ? 'Yours' : it.own) : short ? `${fmtMoney(it.price - m)} short` : sure ? 'Tap again to buy' : it.cta || (it.price ? `Buy for ${fmtMoney(it.price)}` : 'Take it');
    return `<div class="sh-big${it.bigPic ? ' tall' : ''}">${big(it)}</div><div class="sh-tx"><h3>${E(it.name)}</h3>${it.desc ? `<p>${it.desc}</p>` : ''}
      ${it.cols ? `<div class="sh-cols" role="group" aria-label="Colour">${it.cols.map((c) => `<button data-c="${c}" class="${c === colOf(it) ? 'on' : ''}" style="background:${hexOf(it, c)}" aria-label="Colour ${hexOf(it, c)}"></button>`).join('')}</div>` : ''}
      ${spec.length ? `<dl>${spec.map(([k, v, f]) => `<div><dt>${E(k)}</dt><dd>${E(String(v))}</dd>${f === undefined ? '' : `<i style="--v:${(clamp(f, 0.03, 1) * 100).toFixed(1)}%"></i>`}</div>`).join('')}</dl>` : ''}</div>
      <div class="sh-pay">${it.price !== undefined && !it.own ? `<div class="sh-sum"><span>${it.was ? `<s>${fmtMoney(it.was)}</s>` : ''}<b>${it.price ? fmtMoney(it.price) : 'Free'}</b></span><small>${it.lock ? '' : short ? `You have ${fmtMoney(m)}` : `Leaves you ${fmtMoney(m - it.price)}`}</small></div>` : ''}
      <button class="primary" data-buy="buy"${it.lock || short || (it.own && !it.cta) ? ' disabled' : ''}>${E(cta)}</button>${(it.more || []).filter(Boolean).map(([k, t, off]) => `<button class="sh-more" data-buy="${E(k)}"${off ? ' disabled' : ''}>${E(t)}</button>`).join('')}</div>`;
  };
  const sg = o.sign || ['#5a1f6e', '#a12a6a', '#fff'];
  const html = `<div class="sh" style="--s1:${sg[0]};--s2:${sg[1]};--si:${sg[2] || '#fff'}"><header><div><h2>${E(o.name)}</h2>${o.line ? `<small>${o.line}</small>` : ''}</div><b class="sh-cash">${fmtMoney(G.save.data.money)}</b></header>
    ${o.tabs && o.tabs.length > 1 ? '<nav></nav>' : ''}<div class="sh-main"><div class="sh-grid"></div><aside></aside></div>${o.foot ? `<p class="sh-foot">${o.foot}</p>` : ''}</div>`;
  G.ui.dialog(html, (root) => {
    const q = (s) => root.querySelector(s), nav = q('.sh nav'), grid = q('.sh-grid'), aside = q('.sh aside');
    const draw = (all) => {
      if (!root.contains(grid)) return; const it = cur(); S.sel = it ? it.id : null; last = { id: o.id, t: performance.now(), S };
      if (all) {
        q('.sh-cash').textContent = fmtMoney(G.save.data.money);
        if (nav) nav.innerHTML = o.tabs.map(([id, n, c]) => `<button data-t="${id}" class="${id === S.tab ? 'on' : ''}">${E(n)}${c ? `<i>${c}</i>` : ''}</button>`).join('');
        grid.classList.toggle('few', L.length < 5); grid.classList.toggle('mid', L.length > 4 && L.length < 7); grid.innerHTML = L.map((x) => tile(x, x === it)).join(''); grid.scrollTop = S.top;
      } else grid.querySelectorAll('.sh-it').forEach((b) => { const on = b.dataset.i === S.sel; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); if (on && it.cols) { const im = b.querySelector('img'); if (im) im.dataset.pic = picOf(it); } });
      aside.innerHTML = side(res(it)); fillPics(root);
    };
    grid.addEventListener('scroll', () => { S.top = grid.scrollTop; }, { passive: true });
    q('.sh').addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b || b.disabled) return; const it = res(cur());
      if (b.dataset.t) { if (b.dataset.t === S.tab) return; S.tab = b.dataset.t; S.sel = null; S.sure = null; S.top = 0; L = list(); bus.emit('sound', 'ui'); draw(true); }
      else if (b.dataset.i) { S.sel = b.dataset.i; S.sure = null; bus.emit('sound', 'ui'); draw(); }
      else if (b.dataset.c) { S.col[it.id] = +b.dataset.c; draw(!!it.by); }
      else if (b.dataset.buy && it) {
        const k = b.dataset.buy; if (k === 'buy' && it.sure && !it.own && S.sure !== it.id) { S.sure = it.id; draw(); return; }
        S.sure = null; const before = G.save.data.money, r = o.buy(it, { act: k, col: colOf(it) }); last = { id: o.id, t: performance.now(), S };
        if (r === 'close') { if (root.contains(grid)) G.ui.closeDialog(); return; }
        if (!root.contains(grid)) return; L = list(); draw(true); if (G.save.data.money < before) { const c = q('.sh-cash'); c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop'); }
      }
    });
    // arrow keys walk through the shelf, Enter buys
    root.firstElementChild.addEventListener('keydown', (e) => {
      const d = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 0, ArrowUp: 0 }[e.key]; if (d === undefined || !L.length) return;
      const cols = Math.max(1, Math.round(grid.clientWidth / ((grid.querySelector('.sh-it') || grid).offsetWidth + 8))), i = L.indexOf(cur()), n = clamp(i + (d || (e.key === 'ArrowDown' ? cols : -cols)), 0, L.length - 1);
      e.preventDefault(); S.sel = L[n].id; S.sure = null; draw(); const t = grid.querySelectorAll('.sh-it')[n]; if (t) { t.focus(); t.scrollIntoView({ block: 'nearest' }); }
    });
    draw(true);
  }, 'shop');
}
