// Works out sounds beside the game, so nothing on screen has to wait for them (bank.js sends the orders).
import { render } from './synth.js';
self.onmessage = ({ data: [id, name, v, mono] }) => {
  let r = null; try { r = render(name, v); } catch (e) { /* that one stays silent */ }
  if (r && mono && r.ch.length > 1) { const [a, b] = r.ch; for (let i = 0; i < a.length; i++) a[i] = (a[i] + b[i]) * 0.6; r.ch = [a]; }
  if (r) r.ch = r.ch.map((c) => (c.byteOffset || c.buffer.byteLength !== c.byteLength ? new Float32Array(c) : c));
  self.postMessage([id, r], r ? r.ch.map((c) => c.buffer) : []);
};
