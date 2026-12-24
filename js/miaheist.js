import { G } from './game.js';
import { GeoBuilder } from './models.js';
import * as K from './inkit.js';
import { AIRPORT } from './map.js';
import { LA, LB, LC, buildCargo, buildBags, buildVault } from './mialevels.js';
const N = AIRPORT.north;
function mk(scene, L, fn) { const lv = { L, id: L.id, name: L.label, b: K.begin(new GeoBuilder()), pts: {}, lights: [], camMax: L.camMax, mood: L.mood, anchor: [N.cargo.door[0], N.cargo.door[1] - 14] }; fn(lv); lv.mesh = K.finish(scene, lv.b); lv.b = null; lv.mesh.visible = false; return lv; }
export class MiaHeist {
  constructor(scene) { this.scene = scene; this.run = null; }
  levels() { if (!this.lvs) this.lvs = [[LA, buildCargo], [LB, buildBags], [LC, buildVault]].map(([L, f]) => mk(this.scene, L, f)); return this.lvs; }
  coolLeft() { return 0; }
  start() { G.ui.toast('Pixel is still packing. The infiltration itself comes next', 3500); }
  update() {}
}
