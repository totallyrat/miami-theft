// Qubebe: he drew the vault under the Flamingo Casino and never got paid for it. Early in the game he calls you with a
// plan and lends you one of his warehouses. It isn't yours: you can plan the Casino Heist and the Store Spree there, but
// not the AI Takedown. Do the casino once and he keeps half of the money, and hands you the keys.
import { G, bus } from './game.js';

const ORDER = ['wh2', 'wh3', 'wh1'];
export class Qubebe {
  constructor() { this.calm = 0; this.after = null; }
  get s() { const d = G.save.data; return d.qubebe || (d.qubebe = {}); }
  wh(id) { return G.heists.whs.find((w) => w.id === id); }
  quiet() { const P = G.player; return P && P.state === 'alive' && !P.cinematic && !G.cutscene.active && !G.facetime.active && !G.missions.active && !G.heists.job && !G.heists.lobby.open && !G.tutorial.on && !G.nit.on && G.save.data.nitDue === undefined && !G.police.stars && !G.ui.dialogOpen && !G.minimap.isOpen && !G.guides.on && !(G.races && G.races.active) && !(G.airRaces && G.airRaces.active) && !(P.char.vehicle && P.char.vehicle.def.air); }
  update(dt) {
    this.tick = (this.tick || 0) + dt; if (this.tick < 0.5) return; const e = this.tick; this.tick = 0;
    if (!this.after && this.s.called) return;
    if (!this.quiet()) return;
    if (this.after) { if ((this.after.t -= e) <= 0) { const w = this.after.w; this.after = null; this.thanks(w); } return; }
    this.calm += e; if (this.calm > 75) this.call();
  }
  // the call that starts it all
  call() {
    const d = G.save.data, own = (d.warehouses || []).length > 0, id = own ? null : ORDER.find((k) => this.wh(k)), w = id && this.wh(id), n = w ? w.name : '';
    this.s.called = 1; G.save.dirty();
    const go = () => {
      if (w && !this.s.loan) { this.s.loan = id; G.save.dirty(); bus.emit('sound', 'cash'); G.ui.toast(`${n} is on loan to you. Qubebe marked it on your map`, 6000); }
      const t = w || this.wh((d.warehouses || [])[0]); if (t) G.minimap.setRoute(t.walkDoor[0], t.walkDoor[1], t.name);
    };
    const deal = (line) => () => { go(); return { lines: line }; };
    G.facetime.call('qubebe', [
      d.nitSkip ? 'Hello, hello! Qubebe again. You said you know your way. So I have something for people who know their way.' : 'Hello, hello! So this is the new face everybody whispers about. Qubebe. A pleasure.',
      'I am an architect. The vault under the Flamingo Casino? Mine. Every bolt. And they never paid me.',
      own ? 'You have a warehouse already. Good taste! I put my plans on the big screen on your back wall.' : `So you will collect it for me. I lend you one of my warehouses, ${n}. It is a loan! It is not yours.`,
      own ? 'Walk up to it, press Plan Heist, and I come over and show you everything. Yes?' : 'On the back wall there is a very big screen. Press Plan Heist. The first time I keep half. After that, you keep the warehouse. Yes?',
    ], () => go(), [
      { label: 'Deal', fn: deal(['Ha! I knew it. It is on your map. Wear comfortable shoes, there will be a lot of not running.']) },
      { label: 'What do I need?', fn: deal(['Nothing! Uniforms, the van, your ID card, I have it all here. You bring the nerves. See you at the screen.']) },
    ]);
  }
  // the first casino job done from his place: his half is out already (heists.js), now the keys
  handOver(w) {
    const d = G.save.data; d.warehouses = d.warehouses || []; if (!d.warehouses.includes(w.id)) d.warehouses.push(w.id);
    this.s.loan = null; this.s.given = w.id; G.save.dirty(); this.after = { t: 4, w };
  }
  thanks(w) {
    G.facetime.call('qubebe', ['You did it. YOU did it! I am looking at my half right now. It is beautiful.', `And I keep my word. ${w.name} is yours. The keys, the screen, the forklift. Well. Not the forklift.`, 'My vault will be full again soon. When you want to go back, you know where the screen is.'], () => { if (G.guides) G.guides.show('warehouse', w.id); });
  }
  // when you call him
  line() {
    const s = this.s, w = s.loan && this.wh(s.loan);
    if (w) { G.minimap.setRoute(w.walkDoor[0], w.walkDoor[1], w.name); return [`${w.name}, the big screen on the back wall. Press Plan Heist and I come over. Half for me, and then the place is yours.`]; }
    return ['My friend! The vault is full again, as always. You know where the screen is.'];
  }
}
