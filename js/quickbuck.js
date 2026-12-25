// QuickBuck: the bank everyone uses now (and the Wallet app became its app). Payouts from jobs and heists land
// here as QuickBucks, and online you can QuickBuck money to your friends.
import { G, bus, fmtMoney } from './game.js';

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
    G.ui.toast(`💸 QuickBuck: +${fmtMoney(amount)} from ${who}`, 3600, 'stats');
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
    G.ui.toast(`💸 Sent ${fmtMoney(amount)} to ${r.name}`, 0, 'stats');
    bus.emit('sound', 'cash');
    return true;
  }
  onNet(m) { const a = Math.floor(+m.amount); if (a > 0 && a <= 100000000) this.receive(a, m.name || 'A friend', 'QuickBuck from a friend'); }
  ago(t) { const s = (Date.now() - t) / 1000; return s < 60 ? 'now' : s < 3600 ? `${Math.floor(s / 60)}m` : s < 86400 ? `${Math.floor(s / 3600)}h` : `${Math.floor(s / 86400)}d`; }
}
