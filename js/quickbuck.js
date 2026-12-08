// QuickBuck: the bank everyone uses now (and the Wallet app became its app). Payouts from jobs and heists land
// here as QuickBucks, and online you can QuickBuck money to your friends.
import { G, bus, fmtMoney, escapeHtml } from './game.js';

export class QuickBuck {
  constructor() {
    const d = G.save.data;
    if (!Array.isArray(d.qb)) d.qb = [];
  }
  get feed() { return G.save.data.qb; }
  // a line in the activity feed (money has already moved, or moves with receive/send)
  log(amount, who, note, dir = 'in') {
    const f = this.feed;
    f.unshift({ t: Date.now(), a: Math.round(amount), w: String(who || '').slice(0, 32), n: String(note || '').slice(0, 60), d: dir });
    if (f.length > 40) f.length = 40;
    G.save.dirty();
    if (G.phone && G.phone.open && G.phone.app === 'stats') G.phone.render();
  }
  // money in, with the QuickBuck notification
  receive(amount, who, note) {
    if (!(amount > 0)) return;
    G.save.addMoney(amount);
    this.log(amount, who, note, 'in');
    G.ui.toast(`💸 QuickBuck: +${fmtMoney(amount)} from ${who}`, 3600);
    bus.emit('sound', 'cash');
  }
  // QuickBuck a friend in your session
  send(toId, amount) {
    const n = G.net, d = G.save.data;
    amount = Math.floor(+amount);
    if (!n || !n.connected) { G.ui.toast('QuickBuck to friends works online'); return false; }
    const r = n.remoteList().find((p) => p.id === toId);
    if (!r) { G.ui.toast('They left the session'); return false; }
    if (!(amount > 0)) { G.ui.toast('Type an amount'); return false; }
    if (amount > d.money) { G.ui.toast(`You only have ${fmtMoney(d.money)}`); return false; }
    G.save.spend(amount);
    n.send({ t: 'qbpay', to: toId, amount, name: d.name || 'A friend' });
    this.log(amount, r.name, 'QuickBuck sent', 'out');
    G.ui.toast(`💸 Sent ${fmtMoney(amount)} to ${r.name}`);
    bus.emit('sound', 'cash');
    return true;
  }
  onNet(m) { const a = Math.floor(+m.amount); if (a > 0 && a <= 100000000) this.receive(a, m.name || 'A friend', 'QuickBuck from a friend'); }
  ago(t) { const s = (Date.now() - t) / 1000; return s < 60 ? 'now' : s < 3600 ? `${Math.floor(s / 60)}m` : s < 86400 ? `${Math.floor(s / 3600)}h` : `${Math.floor(s / 86400)}d`; }
  // the app's screen (phone app 'stats')
  html(sendTo) {
    const d = G.save.data, s = d.stats, net = G.net && G.net.connected ? G.net.remoteList() : [];
    const feed = this.feed.slice(0, 20).map((x) => `<div class="qbrow"><i class="${x.d}">${x.d === 'in' ? '↓' : '↑'}</i><div><b>${escapeHtml(x.w)}</b><small>${escapeHtml(x.n)} · ${this.ago(x.t)}</small></div><span class="${x.d}">${x.d === 'in' ? '+' : '−'}${fmtMoney(x.a)}</span></div>`).join('');
    return `<div class="qbhead"><div class="qblogo">Quick<b>Buck</b></div><small>Balance</small><div class="qbbal">${fmtMoney(d.money)}</div><small>${escapeHtml(d.name || '')}</small></div>
      <div class="qbsec">QuickBuck a friend</div>
      ${net.length ? `<div class="qbsend">${net.map((p) => `<button class="qbp${sendTo === p.id ? ' on' : ''}" data-a="qbto" data-v="${p.id}">${escapeHtml(p.name)}</button>`).join('')}</div>
        ${sendTo ? `<div class="qbamt"><input id="qbamt" type="text" inputmode="numeric" placeholder="Amount"><button data-a="qbsend">Send</button></div>` : '<small class="qbhint">Pick who to send to</small>'}`
      : '<small class="qbhint">Friends in your online session show up here.</small>'}
      <div class="qbsec">Activity</div>
      <div class="qbfeed">${feed || '<small class="qbhint">No QuickBucks yet. Job payouts land here.</small>'}</div>
      <div class="wl"><div class="ws">Career</div>
      <div class="wrow">Total earned <b>${fmtMoney(s.earned)}</b></div><div class="wrow">Stores robbed <b>${s.robberies}</b></div><div class="wrow">Vaults cracked <b>${s.vaults}</b></div>
      <div class="wrow">Heists <b>${s.heists || 0}</b></div><div class="wrow">Jobs done <b>${s.missions}</b></div><div class="wrow">Cars owned <b>${d.garage.length}</b></div>
      <div class="wrow">🦩 Tony <b>${Math.min(d.story || 0, 8)}/8</b></div><div class="wrow">🟢 San Fuerarara <b>${Math.min(d.gangStory || 0, 7)}/7</b></div><div class="wrow">💎 Reba <b>${Math.min(d.rebaStory || 0, 6)}/6</b></div><div class="wrow">🎖️ Military Ops <b>${Math.min(d.milStory || 0, 5)}/5</b></div><div class="wrow">🏛️ Equalix <b>${Math.min(d.eqxStory || 0, 10)}/10</b></div></div>
      <div class="wl"><div class="ws">Fitness</div><div class="wrow">💪 Strength <b>${d.fitness.str}/100</b></div><div class="wrow">🏃 Stamina <b>${d.fitness.sta}/100</b></div><div class="wrow">❤️ Max health <b>${G.player.maxHealth()}</b></div></div>`;
  }
}
