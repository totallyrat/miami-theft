// Cutler Point Port (Estates → Offices, or the sales desk at the port office): a private port on the South Dade
// coast with a submarine, the Moray, in a covered pen. You can't drive it. In the Island Raid it's the quiet way
// onto Cayo Negro and back (islandraid.js drives it in cutscenes): the sub drops you in the sea grotto on the west
// side of the island, the side nobody guards.
import { G, bus, dist, fmtMoney, escapeHtml } from './game.js';
import { PORT } from './map.js';
import { subMesh } from './island.js';

export class Port {
  constructor(scene) {
    this.scene = scene;
    this.sub = subMesh();
    this.sub.position.set(PORT.sub.x, -8, PORT.sub.z); this.sub.rotation.y = Math.PI / 2; // bow out to sea
    this.sub.visible = false;
    scene.add(this.sub);
    this.subY = -8;     // where it sits (cutscenes move it; the bob is added on top)
    this.away = false;  // out at sea (on an Island Raid)
    this.t = 0;
    this.sync();
  }
  owned() { return !!G.save.data.port; }
  sync() { const own = this.owned(); if (!this.away) { this.subY = own ? 0 : -8; this.sub.position.set(PORT.sub.x, this.subY, PORT.sub.z); this.sub.rotation.y = Math.PI / 2; } this.sub.visible = own; }
  // the sub's resting pose at the berth
  home() { this.away = false; this.subY = 0; this.sub.position.set(PORT.sub.x, 0, PORT.sub.z); this.sub.rotation.y = Math.PI / 2; this.sub.rotation.z = 0; this.sub.visible = this.owned(); }

  update(dt) {
    this.t += dt;
    if (this.sub.visible && !this.anim) { this.sub.position.y = this.subY + Math.sin(this.t * 0.7) * 0.08; this.sub.rotation.z = Math.sin(this.t * 0.5) * 0.008; }
    const pc = G.player.char;
    if (pc.vehicle || (G.cutscene && G.cutscene.active) || G.player.interior) return;
    if (Math.abs(pc.x - 120) > 200 || Math.abs(pc.z - PORT.road.at) > 200) return;
    const o = PORT.office.door;
    if (dist(pc.x, pc.z, o[0], o[1]) < 2.2) {
      if (this.owned()) G.places.setPrompt('⚓ Cutler Point Port: yours', () => G.ui.toast('⚓ The Moray is yours. She sails for the Island Raid: plan it on the screen in your office.', 4200));
      else G.places.setPrompt(`⚓ Buy Cutler Point Port (${fmtMoney(PORT.price)})`, () => this.openSale());
      return;
    }
    if (this.owned() && dist(pc.x, pc.z, PORT.board[0], PORT.board[1]) < 2.4 && !(G.islandRaid && G.islandRaid.wantsSub())) {
      G.places.setPrompt('🌊 The Moray', () => G.ui.toast('🌊 The Moray only sails for the Island Raid. Plan it on the screen in your office.', 4200));
    }
  }
  openSale() {
    const d = G.save.data;
    G.ui.dialog(`<h2>⚓ ${escapeHtml(PORT.name)}</h2><p class="muted">A private port on the South Dade coast, off the Dixie Highway. Two piers and a covered pen with a submarine in it: the <b>Moray</b>. You can't drive her, but your crew can: in the <b>Island Raid</b> she's the quiet way onto Andresk's island and back (in through a sea grotto on the side nobody guards).</p>
      <div class="dealer"><div class="vcard"><div class="vhead"><b>Cutler Point Port</b><span class="etier">${fmtMoney(PORT.price)}</span></div><div class="stats">🌊 The Moray: the submarine way in and out of the Island Raid<br>⚓ Two piers, a shed, the port office</div></div></div>
      <p class="muted">You have ${fmtMoney(d.money)}.</p><div class="row"><button class="primary" id="pbuy" ${d.money < PORT.price ? 'disabled' : ''}>Buy for ${fmtMoney(PORT.price)}</button><button data-close>Not now</button></div>`, (root) => {
      root.querySelector('#pbuy').addEventListener('click', () => { G.ui.closeDialog(); this.buy(); });
    });
  }
  buy() {
    const d = G.save.data;
    if (this.owned()) return;
    if (d.money < PORT.price) { G.ui.toast(`You need ${fmtMoney(PORT.price)}`); return; }
    G.save.spend(PORT.price);
    if (G.qb) G.qb.log(PORT.price, PORT.name, 'Bought the port', 'out');
    d.port = true; G.save.dirty();
    bus.emit('sound', 'cash');
    this.surfaceScene();
    G.phone.message('marisol', 'Cutler Point Port is yours. The Moray\'s fuelled and her crew says she\'s ready whenever you are. Plan the Island Raid on the screen upstairs and pick the submarine way in.', { x: PORT.board[0], z: PORT.board[1], label: '⚓ Cutler Point Port' }, 'Marisol');
  }
  // the Moray comes up in her pen
  surfaceScene() {
    const CS = G.cutscene, self = this, S = PORT.sub;
    this.sub.visible = true; this.subY = -8; this.sub.position.y = -8;
    if (CS.active) { this.subY = 0; return; }
    let y = -8;
    CS.play('portBuy', function* () {
      CS.cut(S.x + 46, 12, S.z + 30, S.x, 0, S.z);
      CS.glide(S.x + 30, 7, S.z + 16, S.x, 1, S.z, 0.4);
      G.ui.bigText('CUTLER POINT PORT', '#29f0ff', 'Yours');
      yield 1.0;
      self.anim = true;
      CS.tasks.push((dt) => { y = Math.min(0, y + dt * (dt > 50 ? 99 : 1.9)); self.sub.position.y = y; return y >= 0; });
      yield () => y >= -0.01;
      self.anim = false;
      CS.say('The Moray', 'Diesel-electric, 44 metres, crew of four. She doesn\'t go anywhere you don\'t send her.');
      yield 3.2;
    }, () => { this.anim = false; this.subY = 0; this.sub.position.y = 0; CS.say(null); });
  }
}
