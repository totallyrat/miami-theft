// The graphics slider (pause menu + the phone's Settings) and the choice a new player makes before the city is built.
// Six stops in two groups. Sliding inside a group happens live. Crossing into or out of Ultra means other materials,
// models and lighting, so that restarts the game: it says so while you're still dragging, and puts you back where you were.
import { G, escapeHtml } from './game.js';
import { QUALITY } from './render.js';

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

// root: whatever holds one gfxHtml()
export function bindGfx(root) {
  const el = root.querySelector('.gfx');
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
    G.save.data.settings.quality = STOPS[n]; G.save.write(); G.applyQuality();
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
