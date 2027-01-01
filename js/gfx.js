// The graphics slider (pause menu + the phone's Settings) and the choice a new player makes before the city is built.
// Six stops in two groups. Sliding inside a group happens live. Crossing into or out of Ultra means other materials,
// models and lighting, so that restarts the game: it says so while you're still dragging, and puts you back where you were.
import { G, escapeHtml } from './game.js';
import { QUALITY, ADV } from './render.js';

export const STOPS = ['low', 'medium', 'high', 'ultraperf', 'ultra', 'extra'];
const ABOUT = {
  low: 'The lightest. For old phones and tablets.',
  medium: 'More city in view, more people about.',
  high: 'Sharpest picture without the Ultra lighting.',
  ultraperf: 'Ultra light and weather at a low resolution.',
  ultra: 'Real shadows, reflections, wet streets and bloom.',
  extra: 'Everything, further and sharper. Strong graphics cards only.',
};
const SHORT = { low: 'Low', medium: 'Medium', high: 'High', ultraperf: 'Performance', ultra: 'Ultra', extra: 'Extra' };
const isUltra = (k) => !!QUALITY[k].ultra;
export const currentQuality = () => { const q = G.save.data.settings.quality; return q === 'auto' || !QUALITY[q] ? G.autoQ : q; };

export function gfxHtml() {
  const k = currentQuality(), i = STOPS.indexOf(k);
  return `<div class="gfx" style="--at:${i}">
    <div class="gfx-top"><b class="gfx-name">${QUALITY[k].name}</b><span class="gfx-tag">${k === G.autoQ ? 'Right for this device' : ''}</span></div>
    <div class="gfx-bar"><i class="gfx-fill"></i>${STOPS.map((s, n) => `<u class="${isUltra(s) ? 'u' : ''}" style="--n:${n}"></u>`).join('')}<input type="range" min="0" max="5" step="1" value="${i}" aria-label="Graphics" aria-valuetext="${QUALITY[k].name}"></div>
    <div class="gfx-ends">${STOPS.map((s) => `<span class="${s === k ? 'on' : ''}">${SHORT[s]}</span>`).join('')}</div>
    <p class="gfx-about">${ABOUT[k]}</p>
    <div class="gfx-warn" hidden></div></div>`;
}

// ---------------------------------------------------------------- Advanced Graphics
// Each slider says how much of something there is compared to what the level above comes with. Everything changes while
// you play. [key, name, lowest, highest, what it costs (0 little, 1 some, 2 a lot), what it does]
const SLIDE = [['traffic', 'Traffic', 0, 3, 1, 'Cars on the road'], ['people', 'People walking', 0, 3, 1, 'How full the sidewalks are'], ['parked', 'Parked cars', 0, 2.5, 0, 'Along the kerb'], ['events', 'Street life', 0, 3, 0, 'Crashes, arrests, robberies and whatever else happens'],
  ['view', 'View distance', 0.5, 1.6, 1, 'How far the city goes on'], ['detail', 'Detail distance', 0.5, 2, 2, 'How close things keep their small parts'], ['res', 'Sharpness', 0.5, 1, 2, 'Lower is faster and softer']];
const FLIP = [['shade', 'Shadows across the city', 'Every building shades the street, near and far'], ['mirror', 'Reflections', 'Water, wet streets and polished floors', 1], ['glow', 'Glow', 'Neon and lights bleed into the picture', 1]];
const adv = () => G.save.data.settings.adv || (G.save.data.settings.adv = Object.assign({}, ADV));
const amount = (k, v) => { if (k === 'events') return v < 0.05 ? 'Off' : v < 0.75 ? 'Quiet' : v < 1.4 ? 'Normal' : v < 2.3 ? 'Busy' : 'Non-stop'; const q = QUALITY[currentQuality()], n = { traffic: q.traffic, people: q.peds, parked: q.traffic * 0.5 }[k]; return n !== undefined ? (v < 0.03 ? 'None' : 'up to ' + Math.round(n * v)) : Math.round(v * 100) + '%'; };
const load = (a) => SLIDE.reduce((s, [k, , , , c]) => s + Math.max(0, a[k] - 1) * [0.4, 1, 1.6][c], 0);
export const advOpen = () => !!G._advOpen;
export function advHtml() {
  const a = Object.assign({}, ADV, G.save.data.settings.adv), own = Object.keys(ADV).some((k) => a[k] !== ADV[k]);
  return `<details class="adv"${G._advOpen ? ' open' : ''}><summary><b>Advanced Graphics</b><em>${own ? 'Changed by you' : 'Traffic, people, view distance and more'}</em></summary>
    ${SLIDE.map(([k, n, lo, hi, , d]) => `<label class="adv-r"><span>${n}<small>${d}</small></span><i>${amount(k, a[k])}</i><input type="range" data-adv="${k}" min="${lo}" max="${hi}" step="0.05" value="${a[k]}" aria-label="${n}"></label>`).join('')}
    ${FLIP.filter((f) => !f[3] || G.R.ultra).map(([k, n, d]) => `<label class="adv-t"><span>${n}<small>${d}</small></span><input type="checkbox" data-adv="${k}"${a[k] ? ' checked' : ''}></label>`).join('')}
    <div class="adv-b"><p class="adv-l"></p><button data-advx="0">Back to normal</button></div></details>`;
}
function bindAdv(root) {
  const el = root.querySelector('.adv'); if (!el || el._bound) return; el._bound = true; const say = el.querySelector('.adv-l'), sum = el.querySelector('summary em'); let t = 0;
  const show = () => { const a = adv(), l = load(a); say.textContent = l < 0.05 ? '' : l < 1.3 ? 'A little more work for this device.' : l < 3 ? 'Heavy. If it gets choppy, turn something down.' : 'Very heavy. Only for strong computers.'; el.classList.toggle('hot', l >= 1.3); sum.textContent = Object.keys(ADV).some((k) => a[k] !== ADV[k]) ? 'Changed by you' : 'Traffic, people, view distance and more'; for (const i of el.querySelectorAll('input[type=range]')) { const k = i.dataset.adv; i.previousElementSibling.textContent = amount(k, a[k]); i.style.setProperty('--v', ((i.value - i.min) / (i.max - i.min) * 100) + '%'); } };
  const use = () => { G.save.dirty(); clearTimeout(t); t = setTimeout(() => G.applyQuality(), 220); };
  el.addEventListener('toggle', () => { G._advOpen = el.open; });
  el.addEventListener('input', (e) => { const i = e.target, k = i.dataset.adv; if (!k) return; e.stopPropagation(); adv()[k] = i.type === 'checkbox' ? i.checked : Math.abs(+i.value - 1) < 0.03 ? 1 : +i.value; show(); use(); });
  for (const n of ['change', 'pointerdown', 'touchstart']) el.addEventListener(n, (e) => { if (e.target.dataset.adv) e.stopPropagation(); }, { passive: true });
  el.addEventListener('click', (e) => { if (!e.target.closest('[data-advx]')) return; e.preventDefault(); e.stopPropagation(); G.save.data.settings.adv = Object.assign({}, ADV); for (const i of el.querySelectorAll('[data-adv]')) { const v = ADV[i.dataset.adv]; if (i.type === 'checkbox') i.checked = v; else i.value = v; } show(); use(); });
  show();
}

// root: whatever holds one gfxHtml()
export function bindGfx(root) {
  bindAdv(root); const el = root.querySelector('.gfx');
  if (!el || el._bound) return;
  el._bound = true;
  const inp = el.querySelector('input'), name = el.querySelector('.gfx-name'), tag = el.querySelector('.gfx-tag'), about = el.querySelector('.gfx-about'), warn = el.querySelector('.gfx-warn');
  let live = STOPS.indexOf(currentQuality()), told = false;
  const crosses = (n) => isUltra(STOPS[n]) !== !!G.R.ultra;
  const show = (n) => {
    const k = STOPS[n];
    el.style.setProperty('--at', n);
    name.textContent = QUALITY[k].name; about.textContent = ABOUT[k]; tag.textContent = k === G.autoQ ? 'Right for this device' : '';
    inp.setAttribute('aria-valuetext', QUALITY[k].name);
    el.querySelectorAll('.gfx-ends span').forEach((s, m) => s.classList.toggle('on', m === n));
    const x = crosses(n);
    el.classList.toggle('cross', x);
    if (x) {
      const up = isUltra(k);
      warn.innerHTML = `<b>${up ? 'Ultra restarts the game' : 'Leaving Ultra restarts the game'}</b><span>It loads a different engine. You come back in the same spot${G.net && G.net.connected ? ' and on the same server' : ''}.</span><div><button data-gfx="go">Restart in ${escapeHtml(QUALITY[k].name)}</button><button data-gfx="no" class="ghost">Keep ${escapeHtml(QUALITY[STOPS[live]].name)}</button></div>`;
      if (!told) { told = true; G.ui.toast(up ? 'Ultra levels restart the game' : 'Leaving Ultra restarts the game'); }
    } else told = false;
    warn.hidden = !x;
  };
  inp.addEventListener('input', (e) => { e.stopPropagation(); show(+inp.value); });
  inp.addEventListener('change', (e) => {
    e.stopPropagation();
    const n = +inp.value;
    if (crosses(n) || n === live) return; // crossing waits for the button
    live = n;
    G.save.data.settings.quality = STOPS[n]; G.save.write(); G.applyQuality(); const A = root.querySelector('.adv'); if (A) { const d = document.createElement('div'); d.innerHTML = advHtml(); A.replaceWith(d.firstChild); bindAdv(root); } // (the numbers belong to the level)
    if (G.R.ultra) G.ui.toast(`Graphics: ${QUALITY[STOPS[n]].name}`);
  });
  warn.addEventListener('click', (e) => {
    const b = e.target.closest('[data-gfx]');
    if (!b) return;
    e.stopPropagation();
    if (b.dataset.gfx === 'no') { inp.value = live; show(live); return; }
    G.save.data.settings.quality = STOPS[+inp.value];
    G.applyQuality();
  });
}

// ---------------------------------------------------------------- restart and carry on
const KEY = 'mt-resume';
export function restartInto(key, say) {
  const P = G.player, c = P && P.char, v = c && c.vehicle, r = { name: QUALITY[key].name, say };
  if (v && (v.kind === 'car' || v.kind === 'bike') && !P.interior && !v.mission && !v.heist) {
    const id = v.ownedRec ? v.ownedRec.id : null;
    r.veh = { type: v.type, paint: v.paint.getHex(), x: v.x, z: v.z, yaw: v.yaw, id };
  }
  const N = G.net; if (N && N.connected && N.code) { if (!N.isHost || N.S.heir) r.join = N.code; else r.host = { pub: N.pub, code: N.code }; } // (the host hands the server over and comes back as a player; alone, it starts it again)
  G.save.write();
  try { sessionStorage.setItem(KEY, JSON.stringify(r)); } catch (e) { /* private mode: a plain restart */ }
  const L = document.getElementById('loading'), t = document.getElementById('loadtxt'), b = document.getElementById('loadbar');
  t.textContent = say || `Switching to ${r.name}...`; b.style.width = '0%'; L.classList.remove('done');
  setTimeout(() => location.reload(), 420);
}
export function takeResume() {
  try { const r = JSON.parse(sessionStorage.getItem(KEY) || 'null'); sessionStorage.removeItem(KEY); return r; } catch (e) { return null; }
}

// ---------------------------------------------------------------- first start: before anything is built
export function askLook(webgl2) {
  return new Promise((done) => {
    const box = document.getElementById('firstlook'), weak = G.autoQ === 'ultraperf', cores = navigator.hardwareConcurrency || 4;
    const smooth = weak ? 'low' : /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || cores <= 4 ? 'medium' : 'high';
    const rec = weak || !webgl2 ? 'smooth' : 'ultra';
    const card = (id, title, text, img) => `<button class="fl-card${rec === id ? ' rec' : ''}" data-q="${id === 'ultra' ? G.autoQ : smooth}"><span class="fl-pic" style="background-image:url(${img})"></span><span class="fl-t"><b>${title}</b>${rec === id ? '<em>Right for this device</em>' : ''}</span><small>${text}</small></button>`;
    box.innerHTML = `<h1>How should Miami look?</h1><div class="fl-row">${card('smooth', 'Smooth', 'Lighter graphics. Best for older phones, tablets and laptops.', 'assets/look-smooth.jpg')}${webgl2 ? card('ultra', 'Ultra', 'Shadows, reflections, neon and rain on the streets.', 'assets/look-ultra.jpg') : ''}</div><p>You can change this later in Settings.</p>`;
    document.getElementById('loading').classList.add('asking');
    box.addEventListener('click', (e) => {
      const b = e.target.closest('[data-q]');
      if (!b) return;
      document.getElementById('loading').classList.remove('asking');
      box.innerHTML = '';
      done(b.dataset.q);
    });
  });
}
