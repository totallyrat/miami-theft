// Stolen money. What you take in a robbery is on you, not in your account, until the cops are off your back: lose them
// and it's yours, get caught and it's gone. The number under your cash shows what you're still carrying.
import { G, bus, fmtMoney } from './game.js';

export class Loot {
  constructor() {
    const d = G.save.data;
    if (d.hot) { const n = (d.hot.cash || 0) + (d.hot.jewels || 0); delete d.hot; if (n > 0) setTimeout(() => { G.save.addMoney(n); G.ui.toast(`Your marked bills and jewelry are clean now: ${fmtMoney(n)}`, 4200); }, 6000); } // (saves from before)
    if (!(d.loot > 0)) d.loot = 0;
    this.t = 0;
    bus.on('playerBusted', () => this.lose('The cops took'));
    bus.on('playerWasted', (revived) => { if (!revived) this.lose('You dropped'); });
    const m = document.getElementById('money');
    if (m) { this.el = document.createElement('div'); this.el.id = 'hot'; m.after(this.el); }
    this.draw();
  }
  get held() { return G.save.data.loot || 0; }
  set held(n) { G.save.data.loot = Math.max(0, Math.round(n)); G.save.dirty(); this.draw(); }
  add(n) {
    if (!(n > 0)) return;
    this.held += n; this.t = 1.5;
    G.ui.lootPop && G.ui.lootPop(n);
    if (!this.told) { this.told = true; G.ui.toast('Lose the cops and the money is yours', 4200); }
  }
  lose(how) { const n = this.held; if (!n) return; this.held = 0; setTimeout(() => G.ui.toast(`${how} the ${fmtMoney(n)} you were carrying`, 4200), 2500); }
  draw() { if (this.el) { const n = this.held; this.el.innerHTML = n ? `<span>+${fmtMoney(n)}</span><small>when you escape</small>` : ''; this.el.style.display = n ? '' : 'none'; } }
  update(dt) {
    if (!this.held) return;
    if (this.t > 0) { this.t -= dt; return; }
    if (G.police.stars > 0 || G.player.state !== 'alive' || (G.estates && G.estates.inside)) return; // (still on their property)
    const n = this.held; this.held = 0;
    G.save.addMoney(n); G.ui.moneyPop(n); bus.emit('sound', 'cash');
    if (G.qb && G.qb.log) G.qb.log(n, 'Cash', 'Clean getaway', 'in');
    G.ui.toast(`Clean getaway: ${fmtMoney(n)} is yours`, 3200);
  }
}
