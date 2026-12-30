// Voices: every line of dialogue is read aloud by the device's own speech engine (Web Speech API; works on
// iPad Safari). No recordings: each speaker gets a profile (voice, accent, pitch, speed) so Tony doesn't sound
// like Reba. Speech starts only after a first tap/click (iOS rule), and follows the Sound slider + the Voices switch.
import { G } from './game.js';

// key: [gender m/f/x, accents in order of preference, pitch 0-2, rate, preferred voice names]
const PROFILES = {
  tony: ['m', ['en-US'], 0.82, 1.02, ['aaron']],
  salazar: ['m', ['en-GB', 'en-US'], 0.78, 0.92, ['arthur', 'daniel']],
  valentina: ['f', ['en-US', 'en-IE'], 1.05, 0.98, ['samantha']],
  paulie: ['m', ['en-US'], 1.0, 1.08, ['aaron']],
  reyes: ['m', ['en-US'], 0.92, 1.0, ['aaron']],
  ruiz: ['m', ['en-AU', 'en-GB'], 0.92, 1.0, ['gordon']],
  rosa: ['f', ['en-US'], 1.12, 1.06, ['nicky', 'samantha']],
  mike: ['m', ['en-US'], 0.76, 0.96, ['aaron']],
  neon: ['m', ['en-AU', 'en-US'], 1.1, 1.12, ['gordon']],
  zz: ['m', ['en-US'], 1.1, 1.12, ['aaron']],
  santo: ['m', ['en-GB', 'en-US'], 0.84, 0.94, ['daniel']],
  chato: ['m', ['en-US'], 1.15, 1.1, ['aaron']],
  flaco: ['m', ['en-IN', 'en-US'], 1.2, 1.08, ['rishi']],
  lupe: ['f', ['en-ZA', 'en-US'], 1.15, 1.05, ['tessa']],
  jeffery: ['m', ['en-GB'], 1.0, 1.0, ['daniel']],
  whright: ['m', ['en-GB'], 0.84, 0.94, ['arthur']],
  holt: ['m', ['en-US'], 0.84, 0.88, ['aaron']],
  castellane: ['f', ['fr-FR', 'en-GB', 'en-US'], 0.86, 0.9, ['amelie', 'serena', 'kate']],
  brandvold: ['m', ['en-GB', 'en-US'], 1.08, 1.04, ['daniel', 'arthur']],
  bellweather: ['f', ['en-GB', 'en-AU', 'en-US'], 0.92, 1.02, ['serena', 'martha', 'karen']],
  stone: ['m', ['en-IE', 'en-US'], 0.72, 0.9, ['aaron']],
  priya: ['f', ['en-GB', 'en-IN', 'en-US'], 0.98, 1.02, ['martha', 'serena', 'samantha']],
  reception: ['f', ['en-US'], 1.14, 1.0, ['nicky', 'samantha']],
  tores: ['m', ['en-GB', 'en-US'], 0.78, 0.94, ['daniel']],
  reba: ['f', ['en-AU', 'en-US'], 1.06, 1.06, ['karen']],
  qubebe: ['m', ['en-IN', 'en-GB', 'en-US'], 1.0, 1.02, ['rishi', 'daniel']],
  colonel: ['m', ['en-US'], 0.78, 0.95, ['aaron']],
  pixel: ['m', ['en-IN', 'en-US'], 1.25, 1.15, ['rishi']],
  voss: ['m', ['en-GB'], 0.8, 0.95, ['arthur']],
  marisol: ['f', ['en-US', 'en-GB'], 1.05, 1.0, ['nicky', 'samantha']],
  lumen: ['x', ['en-GB', 'en-US'], 0.75, 0.88, ['daniel']],
  andresk: ['m', ['en-GB', 'en-IE', 'en-US'], 0.8, 0.92, ['arthur']],
  wheels: ['m', ['en-US'], 1.05, 1.1, []],
  knuckles: ['m', ['en-AU', 'en-US'], 0.76, 0.92, ['gordon']],
  hammer: ['m', ['en-US'], 0.8, 1.0, []],
  manager: ['m', ['en-GB'], 1.0, 1.0, ['daniel']],
  officer: ['m', ['en-US'], 0.9, 1.05, []],
  guard: ['m', ['en-US'], 0.86, 1.0, []],
  pilot: ['m', ['en-GB', 'en-US'], 0.95, 1.06, []],
  deckhand: ['m', ['en-AU', 'en-US'], 0.95, 1.06, []],
  moray: ['x', ['en-US'], 0.8, 0.95, []],
  lenny: ['m', ['en-US'], 1.25, 1.2, ['aaron']],
  chico: ['m', ['en-US'], 1.0, 1.1, []],
  vanderbilt: ['f', ['en-GB', 'en-US'], 1.0, 0.95, ['martha']],
  valet: ['m', ['en-US'], 1.1, 1.08, []],
  dez: ['m', ['en-GB', 'en-US'], 0.95, 1.04, ['gordon', 'daniel']],
  nina: ['f', ['en-US'], 1.12, 1.1, ['nicky', 'samantha']],
  nobody: ['x', ['en-GB', 'en-US'], 0.62, 0.86, ['daniel']],
  krane: ['f', ['en-GB', 'en-IE', 'en-US'], 0.86, 0.92, ['moira', 'fiona', 'martha']],
  vance: ['m', ['en-US'], 0.72, 0.98, ['aaron']],
};
// names as they appear on screen -> profile
const ALIAS = { 'agent holt': 'holt', 'priya nair': 'priya', 'madame castellane': 'castellane', 'mr. brandvold': 'brandvold', 'mrs. bellweather': 'bellweather', 'mr. stone': 'stone', 'airport express': 'reception', 'dez okafor': 'dez', 'nina volt': 'nina', 'isolde krane': 'krane', 'colonel vance': 'vance', 'ironveil officer': 'guard', 'tony': 'tony', 'flamingo': 'tony', 'captain reyes': 'reyes', 'captain ruiz': 'ruiz', 'el santo': 'santo', 'big mike': 'mike', 'dj neon': 'neon', 'zamazama flex': 'zz', 'jeffery equalix': 'jeffery', 'whilliam whright': 'whright', 'rian tores': 'tores', 'tores security': 'guard', 'reba mcreba': 'reba', 'colonel hayes': 'colonel', 'adrian voss': 'voss', 'mr. whitmore': 'manager', 'the moray': 'moray', 'hammerhead': 'hammer', 'mrs. vanderbilt-ruiz': 'vanderbilt' };
const FEMALE_MODELS = new Set(['female', 'reba', 'cit02', 'cit05', 'cit09', 'cit13']);
const NOVELTY = /albert|bad news|bahh|bells|boing|bubbles|cellos|wobble|good news|jester|organ|superstar|trinoids|whisper|zarvox|deranged|hysterical|fred|junior|kathy|ralph|eddy|flo\b|grandma|grandpa|reed|rocko|sandy|shelley|eloquence/i;
const MALE = /\b(male|aaron|fred|daniel|arthur|gordon|rishi|jorge|juan|diego|carlos|luca|thomas|alex|tom|oliver|lee|reed|rocko|eddy|grandpa|ralph|junior|david|mark|guy|james|ryan|brian|eric|roger|christopher|andrew|william|george|matthew|steffan|liam|thomas|nathan|evan|martin|xander|aaron|tony|davis|jason|brandon|tim)\b/i;
const FEMALE = /\b(female|samantha|karen|moira|tessa|fiona|victoria|kathy|nicky|martha|catherine|serena|susan|kate|allison|ava|zoe|joelle|monica|mónica|paulina|angelica|isabela|soledad|alice|federica|amelie|audrey|anna|zira|hazel|aria|jenny|sonia|libby|michelle|emma|natasha|flo|sandy|shelley|grandma|vicki|princess|ellen|sara|nora|jane|nancy|amber|ashley|cora|elizabeth|ana)\b/i;

const hash = (s) => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; };

export class Voice {
  constructor() {
    this.ok = typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
    this.voices = []; this.cache = {}; this.unlocked = false; this.prio = 0; this.until = 0;
    if (!this.ok) return;
    const S = window.speechSynthesis;
    const load = () => { this.voices = S.getVoices().filter((v) => /^en/i.test(v.lang)); this.cache = {}; };
    load();
    if (S.addEventListener) S.addEventListener('voiceschanged', load); else S.onvoiceschanged = load;
    // iOS only lets speech start from a tap: say nothing, silently, on the first one
    const unlock = () => {
      if (this.unlocked) return;
      this.unlocked = true;
      try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; S.speak(u); } catch (e) { /* no speech */ }
      if (!this.voices.length) load();
      for (const k of ['touchend', 'click', 'keydown']) window.removeEventListener(k, unlock, true);
    };
    for (const k of ['touchend', 'click', 'keydown']) window.addEventListener(k, unlock, true);
  }
  get on() {
    const s = G.save && G.save.data && G.save.data.settings;
    return this.ok && !(G.cg && G.cg.quiet) && (!s || (s.voices !== false && s.volume > 0));
  }
  // a display name ("Captain Reyes (radio)", "Tony", the player's own name) -> a profile key
  key(name) {
    const n = String(name || '').replace(/\(.*?\)/g, '').replace(/[^\p{L}\s.'-]/gu, '').trim().toLowerCase();
    if (!n) return null;
    if (G.save && G.save.data && n === String(G.save.data.name || '').trim().toLowerCase()) return 'you';
    if (n === 'you') return 'you';
    if (PROFILES[n]) return n;
    if (ALIAS[n]) return ALIAS[n];
    const first = n.split(/\s+/)[0];
    return PROFILES[first] ? first : ALIAS[first] || n;
  }
  profile(k, model) {
    if (k === 'you') { const m = model || (G.player && G.player.char && G.player.char.model); return FEMALE_MODELS.has(m) ? ['f', ['en-US'], 1.02, 1.05, []] : ['m', ['en-US'], 0.95, 1.05, []]; }
    if (PROFILES[k]) return PROFILES[k];
    // somebody without a profile (a guard, a passer-by): a stable random voice from the name / model
    const h = hash(k + (model || '')), fem = model ? FEMALE_MODELS.has(model) : false;
    return [fem ? 'f' : 'm', ['en-US', 'en-GB', 'en-AU'], (fem ? 1.0 : 0.75) + (h % 7) * 0.06, 0.98 + (h % 5) * 0.04, []];
  }
  pick(k, pr) {
    if (this.cache[k] !== undefined) return this.cache[k];
    const [g, langs, , , prefer] = pr, all = this.voices;
    const usable = all.filter((v) => !NOVELTY.test(v.name));
    const gOf = (v) => MALE.test(v.name) ? 'm' : FEMALE.test(v.name) ? 'f' : '?';
    let v = null;
    for (const p of prefer) { v = usable.find((x) => x.name.toLowerCase().includes(p)); if (v) break; }
    if (!v) {
      for (const lang of langs) {
        const L = usable.filter((x) => x.lang.replace('_', '-').toLowerCase().startsWith(lang.toLowerCase()));
        let c = L.filter((x) => gOf(x) === g);
        if (!c.length) c = L.filter((x) => gOf(x) === '?');
        if (c.length) { v = c[hash(k) % c.length]; break; }
      }
    }
    if (!v) { const c = usable.filter((x) => gOf(x) === g); v = c.length ? c[hash(k) % c.length] : usable[0] || null; }
    // only one voice on the device and it's the wrong gender: pitch does the rest
    this.cache[k] = v;
    return v;
  }
  // speak a line. opts: { model, prio (0 chatter, 1 dialogue), vol }
  say(name, text, opts = {}) {
    if (!this.on || !text) return;
    const S = window.speechSynthesis, prio = opts.prio === undefined ? 1 : opts.prio;
    const now = performance.now();
    if (prio < this.prio && now < this.until && S.speaking) return; // don't talk over a story line with a passer-by
    const clean = String(text).replace(/[\u{1F300}-\u{1FAFF}☀-➿️]/gu, '').replace(/\*/g, '').replace(/…/g, '...').replace(/\s+/g, ' ').trim();
    if (!clean || !/[a-z0-9]/i.test(clean)) return;
    const k = this.key(name) || 'x', pr = this.profile(k, opts.model);
    const v = this.pick(k + (opts.model && !PROFILES[k] ? opts.model : ''), pr);
    let [gender, , pitch, rate] = pr;
    if (v && gender !== 'x' && (MALE.test(v.name) ? 'm' : FEMALE.test(v.name) ? 'f' : gender) !== gender) pitch *= gender === 'm' ? 0.75 : 1.3;
    try {
      const u = new SpeechSynthesisUtterance(clean);
      if (v) { u.voice = v; u.lang = v.lang; } else u.lang = pr[1][0];
      // stay well inside the pitch / speed range iPad's engine handles cleanly (extremes crackle and beep)
      u.pitch = Math.max(0.75, Math.min(1.35, pitch)); u.rate = Math.max(0.85, Math.min(1.25, rate * (opts.rate || 1)));
      const s = G.save && G.save.data.settings;
      u.volume = Math.max(0, Math.min(1, (s ? s.volume / 0.7 : 1) * (opts.vol === undefined ? 1 : opts.vol)));
      this.prio = prio; this.until = now + 600 + clean.length * 70;
      this.speaking = true;
      u.onend = u.onerror = () => { if (this.cur !== u) return; this.speaking = false; setTimeout(() => { if (!this.speaking) this.duck(false); }, 250); };
      this.cur = u;
      // cutting a line off mid-word and starting the next in the same instant is what glitches: stop, breathe, go
      const busy = S.speaking || S.pending;
      if (busy) S.cancel();
      clearTimeout(this._go);
      const go = () => { if (this.cur === u) { S.speak(u); this.duck(true); } };
      if (busy) this._go = setTimeout(go, 90); else go();
    } catch (e) { this.speaking = false; }
  }
  // still reading the last line? (FaceTime waits for it before moving on)
  busy() { return this.on && this.speaking && window.speechSynthesis.speaking; }
  stop() { if (this.ok) { try { window.speechSynthesis.cancel(); } catch (e) { /* */ } } this.speaking = false; this.prio = 0; this.duck(false); }
  // game sounds dip while someone talks and fade back in afterwards. On iPad the speech engine takes over the
  // audio output; when it hands it back, the game's always-running synths (engine, siren, radio) came back at full
  // volume in one go: a loud beep. Fading them in from quiet hides that.
  duck(on) {
    const A = G.audio, ctx = A && A.ctx;
    if (!ctx || !A.master || this.ducked === on) return;
    this.ducked = on;
    try {
      if (!on && ctx.state !== 'running') ctx.resume();
      const s = G.save && G.save.data.settings, base = A.level(), g = A.master.gain, t = ctx.currentTime, low = base * 0.45;
      g.cancelScheduledValues(t);
      g.setValueAtTime(on ? g.value : Math.min(g.value, low), t);
      g.linearRampToValueAtTime(on ? low : base, t + (on ? 0.12 : 1.0));
    } catch (e) { /* no audio */ }
  }
}
