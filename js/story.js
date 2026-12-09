// The Main Story: Tony "Flamingo" Moretti. Not in the Jobs app: each chapter waits for you at a pink "T" on the map.
// Walk (or drive) up to it and Tony either FaceTimes you or meets you in person (a short cutscene), then the job starts.
import * as THREE from './three.js';
import { G, bus, dist, fmtMoney } from './game.js';
import { GeoBuilder, F } from './models.js';
import { MAT } from './render.js';
import { poiToWorld } from './map.js';
import { GANG, REBA } from './stories.js';
import { EQX } from './equalix.js';
import { TONY_STORY } from './tonystory.js';

// location helpers (evaluated when used, after the map exists)
const poi = (id, label) => () => { const p = G.map.poi(id); return { x: p.doorX, z: p.doorZ, label: label || p.name }; };
const road = (x, z, label) => () => { const r = G.map.nearestRoad(x, z); return { x: r.x, z: r.z, label }; };
const home = (id, label) => () => { const H = G.map.homes.find((h) => h.id === id); const [x, z] = poiToWorld(H, 0, H.D / 2 + 3); return { x, z, label: label || H.name }; };
const casino = (label) => () => { const p = G.map.poi('casino'); const [x, z] = poiToWorld(p, 0, p.D / 2 + 6); return { x, z, label: label || p.name }; };

// Tony's chapters (and his backroom) live in tonystory.js
export const STORY = TONY_STORY;

// ---------------------------------------------------------------- the storyline engine
// Three storylines share it: Tony (T), San Fuerarara (S) and Reba McReba (R). Each chapter waits at a lettered
// marker. Arriving starts it with a FaceTime call, a letterboxed cutscene (Tony) or a walk-and-talk scene.
const LINES = [
  { key: 'tony', saveKey: 'story', name: 'Main Story', contact: 'tony', letter: 'T', icon: '🦩', color: '#ff5fa2', hex: 0xff5fa2, chapters: STORY },
  { key: 'gang', saveKey: 'gangStory', name: 'San Fuerarara', contact: 'chato', letter: 'S', icon: '🟢', color: '#2bd46a', hex: 0x2bd46a, chapters: GANG },
  { key: 'reba', saveKey: 'rebaStory', name: 'The Big One', contact: 'reba', letter: 'R', icon: '💎', color: '#29f0ff', hex: 0x29f0ff, chapters: REBA,
    unlock: () => (G.save.data.story || 0) + (G.save.data.gangStory || 0) >= 2 },
  // Equalix (equalix.js): the longest one, opens up once you've done a few story chapters anywhere
  { key: 'eqx', saveKey: 'eqxStory', name: 'Equalix', contact: 'jeffery', letter: 'E', icon: '🏛️', color: '#d4af37', hex: 0xd4af37, chapters: EQX,
    unlock: () => (G.save.data.story || 0) + (G.save.data.gangStory || 0) + (G.save.data.rebaStory || 0) >= 3 },
];
for (const L of LINES) for (const ch of L.chapters) { ch.story = true; ch.line = L.key; if (!ch.contact) ch.contact = L.contact; }

class Storyline {
  constructor(cfg, scene) {
    Object.assign(this, cfg);
    this.armed = true; this.waitT = 0;
    const b = new GeoBuilder();
    b.cyl(0, 0, 0, 1.4, 0.3, 22, cfg.hex, F.EMIT, 'y', 1.4, false);
    b.cyl(0, 0, 0, 0.16, 50, 6, cfg.hex, F.EMIT, 'y', 0.16, false);
    this.marker = new THREE.Mesh(b.build(), MAT.liteDouble);
    this.marker.visible = false;
    scene.add(this.marker);
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d');
    x.fillStyle = cfg.color; x.beginPath(); x.arc(64, 64, 58, 0, Math.PI * 2); x.fill();
    x.lineWidth = 8; x.strokeStyle = '#fff'; x.stroke();
    x.fillStyle = '#fff'; x.font = 'bold 82px Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(cfg.letter, 64, 70);
    this.sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true }));
    this.sprite.scale.set(2.2, 2.2, 1); this.sprite.renderOrder = 10; this.sprite.visible = false;
    scene.add(this.sprite);
  }
  get chapter() { return G.save.data[this.saveKey] || 0; }
  get current() { return this.chapters[this.chapter] || null; }
  get done() { return this.chapter >= this.chapters.length; }
  get unlocked() { return !this.unlock || this.unlock(); }
  get pin() {
    const ch = this.current;
    if (!ch || this.waitT > 0 || G.missions.active || !this.unlocked) return null;
    if (!this._pin || this._pinFor !== ch) { this._pin = ch.where(); this._pinFor = ch; }
    return this._pin;
  }
  update(dt) {
    const ch = this.current;
    if (this.waitT > 0) { this.waitT -= dt; if (this.waitT <= 0 && ch) { const w = ch.where(); if (ch.onReady) { ch.onReady(w); return; } G.ui.toast(`${this.icon} ${this.name}: a new chapter waits for you (look for the ${this.letter} on the map)`); G.phone.message(this.contact, this.key === 'eqx' ? `New job. Come to the ${w.label}. Look for the E.` : `Come see me. ${w.label}.`, w); } }
    if (this.unlocked && !this.announced && !this.done) this.announce();
    const p = this.pin;
    const show = !!p && G.started && !G.player.interior && !(G.homes && G.homes.at);
    this.marker.visible = this.sprite.visible = show;
    if (!show) return;
    const y = Math.max(0, G.map.groundY(p.x, p.z));
    const k = 1 + Math.sin(G.t * 3) * 0.08;
    this.marker.position.set(p.x, y + 0.05, p.z); this.marker.scale.set(k, 1, k);
    this.sprite.position.set(p.x, y + 3.2 + Math.sin(G.t * 2) * 0.25, p.z);
    const P = G.player, pc = P.char;
    const d = dist(p.x, p.z, pc.x, pc.z);
    if (d > 12) this.armed = true;
    if (ch.meet === 'eotr') { if (d < 6 && !G.player.interior) G.places.setPrompt('Tony Towah: take the elevator to the top floor', null); return; }
    if (!this.armed || d > (pc.vehicle ? 7 : 4) || P.state !== 'alive' || P.trans || G.cutscene.active || G.facetime.active || G.scenes.running || G.missions.active) return;
    if (pc.vehicle && (Math.abs(pc.vehicle.speed) > 4 || ch.meet === 'scene' || ch.meet === 'custom')) { G.places.setPrompt(ch.meet === 'scene' || ch.meet === 'custom' ? 'Get out and walk over' : 'Slow down', null); return; }
    if (G.police.stars > 0) { G.places.setPrompt('Lose the cops first', null); return; }
    this.armed = false;
    this.begin(ch);
  }
  // first time a storyline opens up, its contact reaches out
  announce() {
    this.announced = true;
    if (this.chapter > 0 || this.key === 'tony') return;
    const delay = this.key === 'gang' ? 150000 : this.key === 'eqx' ? 40000 : 6000;
    setTimeout(() => {
      if (this.chapter > 0) return;
      const w = this.pin || this.current.where();
      const busy = G.facetime.active || G.missions.active || G.cutscene.active;
      if (this.key === 'eqx') { const ln = ["Jeffery Equalix. Equalix Capital. You've made quite a name for yourself, and I collect names.", "Come up to my office. Equalix Tower, downtown. The gold one, the tallest. You can't miss it. That's the point."]; if (!busy) G.facetime.call('jeffery', ln, () => G.minimap.setRoute(w.x, w.z, 'Equalix Tower')); else G.phone.message('jeffery', ln.join(' '), w); return; }
      if (this.key === 'gang') G.phone.message('chato', "Ey. Word travels. Come to Fuera Streets, west of Red Road. Look for the green S. I'll find you.", w);
      else if (!busy) G.facetime.call('reba', ["You don't know me. That's how I like it.", "I'm putting together a crew for something big. Come to Pier 9 at the Port. Look for the R."], () => G.minimap.setRoute(w.x, w.z, 'Reba'));
      else G.phone.message('reba', "I'm putting together a crew for something big. Pier 9, at the Port. Look for the R.", w);
    }, delay);
  }
  begin(ch) {
    G.minimap.clearRoute();
    G.ui.bigText(ch.title.toUpperCase(), this.color, `${this.name} · Chapter ${this.chapter + 1}`);
    if (ch.req === 'drill' && !G.save.data.inv.drill) G.ui.toast('🪛 You will need a drill for this one (Zamazama → Hammer Depot)');
    if (ch.meet === 'scene') {
      G.scenes.play(ch.scene, { onEnd: (skip, actors) => { if (G.player.state === 'alive') G.missions.start(ch, { noCall: true, actors }); } });
    } else if (ch.meet === 'custom') {
      ch.meetFn(ch, () => G.missions.start(ch, { noCall: true }));
    } else if (ch.meet === 'cutscene') {
      G.cutscene.meetTony(ch, () => G.missions.start(ch, { noCall: true }));
    } else {
      G.missions.start(Object.assign({}, ch, { intro: (ch.intro || []).filter((l) => !l.startsWith('YOU:')) }));
    }
  }
  onComplete(def) {
    const i = this.chapters.findIndex((s) => s.id === def.id);
    if (i < 0 || i < this.chapter) return;
    G.save.data[this.saveKey] = i + 1;
    if (def.reward) def.reward();
    if (this.key === 'tony' && i + 1 >= this.chapters.length) {
      if (!G.save.data.tonyCar) {
        G.save.data.tonyCar = true;
        const give = () => {
          if (G.cutscene.active || G.facetime.active) { setTimeout(give, 2000); return; }
          const rec = G.save.garageAdd('supercar', 0xff5fa2);
          G.ui.bigText('KING OF MIAMI', '#ff5fa2', rec ? 'A pink Neon Diablo is waiting in your garage' : 'Make room in your garage for your Neon Diablo');
        };
        setTimeout(give, 6000);
      }
    } else if (i + 1 >= this.chapters.length) {
      if (this.key !== 'eqx') setTimeout(() => G.ui.bigText(this.key === 'gang' ? 'FAMILIA' : 'THE BIG ONE', this.color, `${this.name}: complete`), 5000); // (Equalix ends in its own scene)
    } else this.waitT = 25;
    this._pin = null;
    G.save.dirty();
  }
  callLine() {
    if (this.key === 'tony' && this.current && this.current.meet === 'eotr') return "Not on the phone, kid. Tony Towah, top floor. Take the elevator.";
    if (this.done) return this.key === 'tony' ? "You did it, kid. Miami is ours. Come by the backroom sometime." : this.key === 'gang' ? 'Familia. Come by El Patio, there\'s always food.' : this.key === 'eqx' ? "The Hollow is quiet, the coffee is terrible, and the FBI still can't find me. Get some sleep! I'll call you the second I have our next move." : "Lying low. You should too. I'll call.";
    if (this.key === 'eqx' && G.p2) { const l = G.p2.callLine(this.current); if (l) return l; }
    if (G.missions.active && G.missions.active.def.line === this.key) return 'What are you calling me for? Finish the job!';
    if (this.key === 'eqx' && this.current && this.current.id === 'eqx11') return "Please, just come to the tower! I'm looking out the window right now, and I really don't like what I'm seeing.";
    const p = this.pin;
    return p ? `Come and see me. ${p.label}. Look for the ${this.letter}.` : "Give me a minute, I'll call you when I need you.";
  }
}

export class Story {
  constructor(scene) {
    this.lines = LINES.map((cfg) => new Storyline(cfg, scene));
    this.by = {}; for (const l of this.lines) this.by[l.key] = l;
    bus.on('missionComplete', (def) => {
      if (def.story && this.by[def.line]) this.by[def.line].onComplete(def);
      const t = this.by.tony;
      if (def && def.id === 'endroad' && t.current && t.current.meet === 'eotr') t.onComplete(t.current);
    });
  }
  get pins() { const out = []; for (const l of this.lines) { const p = l.pin; if (p) out.push({ ...p, letter: l.letter, color: l.color, name: l.name }); } const sh = G.equalix && this.by.eqx.unlocked && G.equalix.safePin(); if (sh) out.push(sh); const t = this.by.tony, tp = G.tonyTower && !(t.current && t.current.meet === 'eotr') && G.tonyTower.pin(); if (tp) out.push(tp); const bp = G.tonyStory && G.tonyStory.pin(); if (bp) out.push(bp); const hp = G.hollow && G.hollow.pin(); if (hp) out.push(hp); return out; }
  get pin() { return this.by.tony.pin; }
  update(dt) { for (const l of this.lines) l.update(dt); }
  // right after the welcome screen
  introCall() {
    if (this.by.tony.chapter > 0 || G.facetime.active) return;
    G.facetime.call('tony', [
      "Hey. You don't know me, but I know you. Everybody knows everybody in Miami.",
      "Name's Tony. Tony Flamingo. I could use someone new, someone nobody's watching.",
      "Come see me. Look for the pink T on your map.",
    ], () => { const p = this.by.tony.pin; if (p) G.minimap.setRoute(p.x, p.z, 'Tony'); });
  }
  // what a story contact says when you FaceTime them from Messages
  lineFor(id) {
    if (id === 'whright') return (G.save.data.eqxStory || 0) >= EQX.length ? null : 'You have some nerve calling me. Tell Equalix he can\'t hide behind you forever.';
    const l = id === 'tony' ? this.by.tony : id === 'chato' || id === 'santo' ? this.by.gang : id === 'reba' ? this.by.reba : id === 'jeffery' ? this.by.eqx : null;
    return l ? l.callLine() : null;
  }
}

export function storyFmt(ch) { return `${ch.title} · ${fmtMoney(ch.pay)}`; }
