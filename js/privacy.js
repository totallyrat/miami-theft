// What the game sends and saves, in plain words: a page you can always open (pause menu, phone settings, the Online tab), and a
// small line about it for somebody new. The line never gets in the way of the game and goes away by itself.
import { G } from './game.js';
import { BROKERS } from './relay.js';

const WHO = { 'broker.hivemq.com': 'HiveMQ', 'test.mosquitto.org': 'Eclipse Mosquitto', 'broker.emqx.io': 'EMQX' };
const list = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} or ${l[l.length - 1]}`);
export function privacyHtml() {
  const cg = G.cg.on, own = BROKERS.some((u) => !WHO[new URL(u).hostname]), pub = list(BROKERS.map((u) => WHO[new URL(u).hostname]).filter(Boolean));
  const p = (h, ...t) => `<h3>${h}</h3>${t.filter(Boolean).map((x) => `<p>${x}</p>`).join('')}`;
  return `<div class="priv"><h2>Privacy</h2>
    ${p('Playing alone', `The game sends nothing to other players. Your progress is saved ${cg ? 'with your CrazyGames account, or in this browser if you\'re not logged in' : 'in this browser and nowhere else'}.`)}
    ${p('Playing online', `The others get your name${cg ? ', your CrazyGames picture' : ''}, your character, what you do in the city, what you write in chat and a random number that tells your game apart from theirs.`,
    `It all goes through a relay, a server that hands messages on. ${!own ? `It's run by ${pub}.` : `It's our own${pub ? `, or one run by ${pub} if ours can't be reached` : ''}.`} Like any website, a relay can see your internet address. The game itself keeps your messages only in the games of the people who got them.`,
    'If you start a public server, everybody can see your name in the list.')}
    ${p('Chat isn\'t private', 'Don\'t write your real name, your address, your school, a phone number or a password there. You can mute anybody: open Interactions next to them.')}
    ${cg ? p('CrazyGames', 'The page around the game, the ads and your account are theirs, and their privacy policy covers those.') : p('Other sites', 'The game loads its 3D library from jsDelivr and its letters from Google Fonts, and it plays a video from YouTube when somebody picks one at a DJ booth.')}
    ${p('Deleting it', 'Start over, at the bottom of Settings on your phone, erases your save.')}
    <button data-close class="cta">Close</button></div>`;
}
export function openPrivacy() { if (G.phone && G.phone.open) G.phone.toggle(false); if (G.minimap && G.minimap.isOpen) G.minimap.closeFull(); G.ui.dialog(privacyHtml()); }

// once, for somebody who hasn't seen it
export function privacyNote() {
  const d = G.save.data; if (d.priv || document.getElementById('privnote')) return;
  const e = document.createElement('div'); e.id = 'privnote'; e.setAttribute('role', 'status');
  e.innerHTML = `<p>Online, other players see your name, your character and your chat.</p><button data-p="more">Privacy</button><button data-p="ok">Got it</button>`;
  const off = () => { if (!e.isConnected) return; d.priv = 1; G.save.dirty(); e.classList.add('out'); setTimeout(() => e.remove(), 300); };
  for (const t of ['pointerdown', 'mousedown', 'touchstart']) e.addEventListener(t, (ev) => ev.stopPropagation());
  e.addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (!b) return; ev.stopPropagation(); off(); if (b.dataset.p === 'more') openPrivacy(); });
  document.body.appendChild(e); setTimeout(off, 20000);
}
