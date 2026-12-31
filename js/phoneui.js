// What every phone app is built from: the icons, the app list, contact photos, list rows, buttons, and the little
// pictures (vehicles, towers, the sky). The looks are in css/phone.css.
import { G, escapeHtml } from './game.js';
import { CONTACTS } from './missions.js';

// ---- line icons (24×24, text colour, round ends)
const P = (d) => d.split('|').map((p) => `<path d="${p}"/>`).join('');
const L = (d, x = '') => `<svg class="pi" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d ? P(d) : ''}${x}</svg>`;
const D = (d, x = '') => `<svg class="pi" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${P(d)}${x}</svg>`;
const O = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}"/>`;
const dot = (x, y, r = 1.1) => `<circle cx="${x}" cy="${y}" r="${r}" fill="currentColor" stroke="none"/>`;
const HANDSET = 'M7.2 2.8h2.9l1.6 4.3-2.2 1.6a11.6 11.6 0 0 0 5.8 5.8l1.6-2.2 4.3 1.6v2.9a2.4 2.4 0 0 1-2.4 2.4A16.2 16.2 0 0 1 4.8 5.2a2.4 2.4 0 0 1 2.4-2.4z';
const BUBBLE = 'M12 3.2c-5.4 0-9.8 3.5-9.8 7.9 0 2.4 1.3 4.5 3.4 6l-.9 3.7 4.2-2.1c1 .3 2 .4 3.1.4 5.4 0 9.8-3.5 9.8-8S17.4 3.2 12 3.2z';
export const PI = {
  back: L('M14.8 5.2 8 12l6.8 6.8'), go: L('M9.4 5.6 15.8 12l-6.4 6.4'), plus: L('M12 5v14|M5 12h14'), x: L('M6.4 6.4l11.2 11.2|M17.6 6.4 6.4 17.6'),
  check: L('M4.8 12.8 9.8 17.6 19.4 7'), up: L('M12 19V5.6|M6 11.4l6-6 6 6'), down: L('M12 5v13.4|M6 12.6l6 6 6-6'),
  call: D(HANDSET), chat: D(BUBBLE), video: D('M5.4 6h6.2A3.4 3.4 0 0 1 15 9.4v5.2a3.4 3.4 0 0 1-3.4 3.4H5.4A3.4 3.4 0 0 1 2 14.6V9.4A3.4 3.4 0 0 1 5.4 6z|M16.4 10.5l4.2-2.6a.9.9 0 0 1 1.4.8v6.6a.9.9 0 0 1-1.4.8l-4.2-2.6z'),
  pin: L('M12 21c-4.2-4.7-6.4-8.2-6.4-11.2a6.4 6.4 0 0 1 12.8 0c0 3-2.2 6.5-6.4 11.2z', O(12, 9.8, 2.2)), route: D('M20.4 2.9 3.9 9.9c-1 .4-.9 1.8.1 2l6.7 1.4 1.4 6.7c.2 1 1.6 1.1 2 .1l7-16.5c.3-.5-.2-1-.7-.7z'),
  car: L('M4.6 11.6l1.5-4.2A2.2 2.2 0 0 1 8.2 6h7.6a2.2 2.2 0 0 1 2.1 1.4l1.5 4.2|M5 11.6h14a2 2 0 0 1 2 2v3.8H3v-3.8a2 2 0 0 1 2-2z|M5.8 17.6v1.6|M18.2 17.6v1.6', dot(6.8, 14.5) + dot(17.2, 14.5)),
  bike: L('M5.6 16.2l4-5.4h5.2l3.6 5.4|M9.6 10.8 12 16.2h2.4|M13.8 7.4h2.6l1.2 3.4', O(5.4, 16.2, 3.2) + O(18.6, 16.2, 3.2)),
  heli: L('M4 4.8h15|M11.5 4.8v3|M5.4 7.8H13a6 6 0 0 1 6 6v1.4h-8.4a5.4 5.4 0 0 1-5.2-5.4z|M13 7.8v4.6h6|M8 19h10|M11 15.2V19|M15.6 15.2V19'),
  plane: D('M12 2.4c.9 0 1.5 1.3 1.5 3v3.8l7.5 4.6v2l-7.5-2.3v4.1l2.3 1.8v1.5L12 19.8l-3.8 1.1v-1.5l2.3-1.8v-4.1L3 15.8v-2l7.5-4.6V5.4c0-1.7.6-3 1.5-3z'),
  boat: L('M3 14.6h18l-2.3 4.6H5.9z|M6 14.6l1.4-5h6.8l3 5|M10.6 9.6V5.4h2.8'), box: L('M12 3l8 4.3v9.4L12 21l-8-4.3V7.3z|M4.2 7.4 12 11.6l7.8-4.2|M12 11.6V21'),
  drone: L('M8.4 10.4h7.2v4.2H8.4z|M8.4 11 5 8|M15.6 11 19 8|M2.4 8h5.2|M16.4 8h5.2|M10 14.6v2.8h4v-2.8'), bag: L('M5 8.4h14l1 11.4H4z|M8.6 11V7a3.4 3.4 0 0 1 6.8 0v4'),
  home: L('M4 11.2 12 4.4l8 6.8|M6 9.8V19h12V9.8|M10 19v-4.8h4V19'), tower: L('M6 20.6V5.4L14 3v17.6|M14 9l4.6 1.8v9.8|M3.6 20.6h16.8|M9 8.6h2|M9 12h2|M9 15.4h2'),
  gym: L('M7 7.6v8.8|M4 9.6v4.8|M17 7.6v8.8|M20 9.6v4.8|M7 12h10'), hangar: L('M3 20v-9c0-3.6 4-6.6 9-6.6s9 3 9 6.6v9|M7 20v-7.2h10V20|M7 16.4h10'),
  anchor: L('M12 7.2V20|M8.2 10.6h7.6|M4.5 13.4c.4 4 3.4 6.6 7.5 6.6s7.1-2.6 7.5-6.6', O(12, 5.2, 2)), key: L('M10.8 12.8 19 4.6|M16.2 7.4l2.4 2.4', O(8, 15.6, 3.8)),
  lock: L('M6.4 10.6h11.2a1.6 1.6 0 0 1 1.6 1.6v6.2a1.6 1.6 0 0 1-1.6 1.6H6.4a1.6 1.6 0 0 1-1.6-1.6v-6.2a1.6 1.6 0 0 1 1.6-1.6z|M8 10.4V7.6a4 4 0 0 1 8 0v2.8'),
  crown: D('M4.4 18.4 3 7.8l5.2 3.8L12 5l3.8 6.6L21 7.8l-1.4 10.6z'), trophy: L('M7.5 4h9v5a4.5 4.5 0 0 1-9 0z|M7.5 5.5H4.4c0 3 1.2 4.6 3.3 4.9|M16.5 5.5h3.1c0 3-1.2 4.6-3.3 4.9|M12 13.6V17|M8.4 20h7.2|M9.6 17h4.8'),
  flag: L('M6 21V4|M6 4.8c4-2 7 2 12 0v8c-5 2-8-2-12 0'), person: L('M4.8 20c.4-3.9 3.2-6 7.2-6s6.8 2.1 7.2 6', O(12, 8, 3.7)), people: L('M2.8 19.4c.3-3.4 2.6-5.2 5.9-5.2s5.6 1.8 5.9 5.2|M15.4 5.2a3.2 3.2 0 0 1 0 6|M17 14.5c2.4.4 3.9 2 4.2 4.9', O(8.7, 8.2, 3.3)),
  wrench: L('M14.7 6.6a4.2 4.2 0 0 0-5.6 5.2l-5.3 5.3a1.9 1.9 0 0 0 2.7 2.7l5.3-5.3a4.2 4.2 0 0 0 5.2-5.6l-2.6 2.6-2.4-.7-.7-2.4z'), bolt: D('M13.8 2 5 13.4h5.8l-1.2 8.4L18.6 10h-6z'),
  clock: L('M12 7.2V12l3.2 2', O(12, 12, 8.8)), star: D('M12 2.6l2.8 6 6.6.8-4.9 4.5 1.3 6.5L12 17.2l-5.8 3.2 1.3-6.5L2.6 9.4l6.6-.8z'), sound: L('M4 9.6h3.4L12 5.6v12.8l-4.6-4H4z|M15.4 9a4.4 4.4 0 0 1 0 6|M18 6.4a8 8 0 0 1 0 11.2'),
  music: L('M9 17.6V6.2l10-2v11.2', O(6.6, 17.6, 2.4) + O(16.6, 15.4, 2.4)), look: L('M2.6 12c2.2-4.2 5.3-6.4 9.4-6.4s7.2 2.2 9.4 6.4c-2.2 4.2-5.3 6.4-9.4 6.4S4.8 16.2 2.6 12z', O(12, 12, 2.8)),
  invert: L('M8 4.4V19|M4.6 7.8 8 4.4l3.4 3.4|M16 19.6V5|M12.6 16.2l3.4 3.4 3.4-3.4'), aim: L('M12 2.4V6|M12 18v3.6|M2.4 12H6|M18 12h3.6', O(12, 12, 6.2) + dot(12, 12, 1.5)), chart: L('M4 4.6V19h16|M7.6 14.6l3.4-4 3 2.4 5-6'),
  gauge: L('M4.9 17.4a8.6 8.6 0 1 1 14.2 0|M12 13.2l4-3.8', dot(12, 13.2, 1.5)), help: L('M9.5 9.5a2.5 2.5 0 1 1 3.7 2.2c-.8.4-1.2.9-1.2 1.8', O(12, 12, 8.8) + dot(12, 16.6)), pause: L('M9 6v12|M15 6v12'),
  trash: L('M5 7h14|M9.4 7V4.6h5.2V7|M7 7l.8 12.4h8.4L17 7'), info: L('M12 11.2v5', O(12, 12, 8.8) + dot(12, 7.9)), edit: L('M4.6 19.4l1-4.4L16 4.7a1.8 1.8 0 0 1 2.6 0l.7.7a1.8 1.8 0 0 1 0 2.6L9 18.4z'),
  drop: L('M12 3.6c3.6 4.2 5.4 7.2 5.4 9.8a5.4 5.4 0 0 1-10.8 0c0-2.6 1.8-5.6 5.4-9.8z'), wind: L('M3 9h10.5a2.6 2.6 0 1 0-2.5-3.4|M3 13h15a2.7 2.7 0 1 1-2.6 3.6|M3 17h7.4a1.9 1.9 0 1 1-1.8 2.5'),
  rise: L('M3 18.4h18|M6.6 18.4a5.4 5.4 0 0 1 10.8 0|M12 9.4V3.8|M9.4 6.2 12 3.6l2.6 2.6'), set: L('M3 18.4h18|M6.6 18.4a5.4 5.4 0 0 1 10.8 0|M12 3.6v5.8|M9.4 7 12 9.6 14.6 7'), road: L('M8 4 4 20|M16 4l4 16|M12 5v2.6|M12 10.8v2.6|M12 16.6V19'),
  mask: L('M3.4 8.6c2.9-1.5 5.7-1.5 8.6.4 2.9-1.9 5.7-1.9 8.6-.4 0 4.8-1.7 7.6-4.6 7.6-1.9 0-3.1-1.2-4-2.6-.9 1.4-2.1 2.6-4 2.6-2.9 0-4.6-2.8-4.6-7.6z', dot(8, 11.6, 1.3) + dot(16, 11.6, 1.3)),
  cash: L('M4.4 6.4h15.2A1.8 1.8 0 0 1 21.4 8v8a1.8 1.8 0 0 1-1.8 1.8H4.4A1.8 1.8 0 0 1 2.6 16V8a1.8 1.8 0 0 1 1.8-1.6z', O(12, 12, 2.6)), gem: L('M7 4.6h10l4 5.2L12 20 3 9.8z|M3 9.8h18|M9 9.8 12 20l3-10.2-3-5.2z'), palette: L('M12 3.4a8.6 8.6 0 1 0 0 17.2c1.6 0 2-1 1.6-2.2-.5-1.4.3-2.6 1.8-2.6h1.8c2 0 3.4-1.3 3.4-3.6 0-5-3.9-8.8-8.6-8.8z', dot(8, 9, 1.3) + dot(12.4, 7.2, 1.3) + dot(16.4, 9.4, 1.3) + dot(7.4, 13.4, 1.3)),
  heart: D('M12 20.6C6 16 3 12.8 3 9.2a4.7 4.7 0 0 1 9-2 4.7 4.7 0 0 1 9 2c0 3.6-3 6.8-9 11.4z'), send: D('M4 4.4 21 12 4 19.6l2.2-6.4 7.4-1.2-7.4-1.2z'), door: L('M6 20.4V4.4h10v16|M3.6 20.4h16.8', dot(13.2, 12.6)), sub: L('M3 14.4c0-2.6 2-4 5-4h7.6c3.4 0 5.4 1.6 5.4 4s-2 4-5.4 4H8c-3 0-5-1.4-5-4z|M10 10.4V7h4v3.4|M12 7V4.6h2.4', dot(8, 14.4) + dot(12, 14.4) + dot(16, 14.4)),
};
export const pi = (k) => PI[k] || '';

// ---- app icons: white glyphs on a colour wash; the brand apps keep their wordmarks
const svg = (body, vb = 24) => `<svg class="gi" viewBox="0 0 ${vb} ${vb}" aria-hidden="true">${body}</svg>`;
export const ICONS = {
  studio: svg('<path fill="#fff" fill-rule="evenodd" d="M8.900 4.600h6.200l1.500 2.300h2.900A1.900 1.900 0 0 1 21.400 8.800v8.700a1.900 1.900 0 0 1-1.900 1.900h-15a1.900 1.900 0 0 1-1.900-1.900V8.800a1.900 1.900 0 0 1 1.900-1.900h2.900zM12 8.700a4.400 4.400 0 1 0 0 8.800 4.400 4.400 0 0 0 0-8.800z"/><circle cx="12" cy="13.100" r="2.500" fill="#fff"/>'),
  phone: svg(`<path fill="#fff" d="${HANDSET}"/>`),
  messages: svg(`<path fill="#fff" d="${BUBBLE}"/>`),
  missions: svg('<path fill="#fff" d="M9 4.2h6a1.8 1.8 0 0 1 1.8 1.8v1.4h2.4A1.8 1.8 0 0 1 21 9.2v3.2a30 30 0 0 1-18 0V9.200a1.800 1.800 0 0 1 1.800-1.800h2.400V6A1.800 1.800 0 0 1 9 4.200zm.4 3.200h5.200V6.200H9.400z"/><path fill="#fff" fill-opacity=".82" d="M3 14.400a31.600 31.600 0 0 0 18 0v3.800a1.800 1.800 0 0 1-1.800 1.800H4.800A1.800 1.800 0 0 1 3 18.200z"/>'),
  gangs: svg('<path fill="#fff" d="M4 17c4-.9 6.900-5 7.900-12.800 3.200 2.900 6 7.100 6.800 12.800z"/><path d="M2 20.200c2 0 2-1.200 4-1.200s2 1.200 4 1.200 2-1.200 4-1.200 2 1.200 4 1.200 2-1.200 4-1.200" fill="none" stroke="#fff" stroke-width="1.700" stroke-linecap="round"/>'),
  zcar: svg('<path fill="#fff" d="M3.500 15.600l2-5h13l2 5v3.200h-2.100a2.300 2.300 0 0 1-4.500 0h-3.800a2.300 2.300 0 0 1-4.500 0H3.500z"/><rect x="4" y="3.600" width="16" height="1.700" rx=".85" fill="#fff"/><rect x="11.150" y="3.600" width="1.700" height="6" fill="#fff"/><path d="M7.400 11.200h9.200l.9 2.400H6.500z" fill="#d95f00"/>'),
  vinfo: svg('<path d="M4.400 17.600a8.600 8.600 0 1 1 15.200 0" fill="none" stroke="#fff" stroke-width="2.200" stroke-linecap="round"/><path d="M12 13.800l4.400-4.200" stroke="#ff4d8f" stroke-width="2.300" stroke-linecap="round"/><circle cx="12" cy="13.800" r="1.900" fill="#fff"/>'),
  race: svg('<rect x="4.200" y="2.800" width="1.800" height="18.600" rx=".9" fill="#fff"/><path d="M6 3.800h13.400l-2.200 4.400 2.200 4.400H6z" fill="#fff"/><path d="M8.400 3.800h2.600v2.900H8.400zM13.600 3.800h2.600v2.900h-2.600zM11 6.700h2.600v2.900H11zM8.400 9.600h2.600v3H8.400zM13.600 9.600h2.600v3h-2.600z" fill="#c4121c"/>'),
  homes: svg('<path fill="#fff" d="M4.200 21V8.400L12.400 4v17z"/><path fill="#fff" fill-opacity=".76" d="M13.600 21V9.400l6.200 2.800V21z"/><path d="M6.800 10.600h1.500M9.600 10.600H11M6.800 13.600h1.500M9.600 13.600H11M6.800 16.600h1.500M9.600 16.600H11" stroke="#b4641a" stroke-width="1.500"/>'),
  map: svg('<path d="M2.800 6.400l6-2.100 6.400 2.100 6-2.100v13.500l-6 2.100-6.400-2.100-6 2.100z" fill="#fff"/><path d="M8.800 4.300v13.500M15.200 6.400v13.500" stroke="#9cc9ef" stroke-width="1.300"/><path d="M16.200 2.600a3.600 3.600 0 0 0-3.600 3.600c0 2.700 3.600 6.200 3.600 6.200s3.600-3.500 3.600-6.200a3.600 3.600 0 0 0-3.600-3.600z" fill="#ff3f7e"/><circle cx="16.200" cy="6.200" r="1.300" fill="#fff"/>'),
  mp: svg('<g fill="none" stroke="#fff" stroke-width="1.800"><circle cx="12" cy="12" r="8.800"/><ellipse cx="12" cy="12" rx="3.900" ry="8.800"/><path d="M3.200 12h17.600M4.800 7.300h14.400M4.800 16.700h14.400"/></g>'),
  weather: svg('<circle cx="8.600" cy="8.800" r="4.400" fill="#ffd23f"/><path d="M8.200 19.800a4.300 4.300 0 0 1-.2-8.600 5.700 5.700 0 0 1 10.900 1.600 3.600 3.600 0 0 1-.3 7z" fill="#fff"/>'),
  settings: svg(`<g fill="#fff">${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => `<rect x="10.500" y="1.600" width="3" height="5" rx="1.100" transform="rotate(${i * 45} 12 12)"/>`).join('')}<circle cx="12" cy="12" r="7.200"/></g><circle cx="12" cy="12" r="3.100" fill="#6b6678"/>`),
  harbor: svg('<path fill="#fff" d="M12.600 2.600v10.200h7.200C19.200 8 16.600 4.400 12.600 2.600z"/><path fill="#fff" fill-opacity=".72" d="M11 5.200v7.600H5.200C5.800 9.600 7.800 7 11 5.200z"/><path fill="#fff" d="M3 14.400h18c-.7 2.300-2 3.600-3.800 4.200H6.800C5 18 3.700 16.700 3 14.400z"/><path d="M3.600 21.200c1.400 0 1.400-.8 2.800-.8s1.400.8 2.800.8 1.400-.8 2.800-.8 1.400.8 2.800.8 1.400-.8 2.800-.8 1.400.8 2.800.8" stroke="#bff3ff" stroke-width="1.300" fill="none"/>'),
  concierge: svg('<path d="M3.800 16.600a8.200 8.200 0 0 1 16.400 0z" fill="#e6c983"/><rect x="2.400" y="17.300" width="19.200" height="2.300" rx="1.150" fill="#e6c983"/><rect x="10.600" y="6.200" width="2.800" height="2.400" rx="1" fill="#e6c983"/><circle cx="12" cy="5.400" r="1.400" fill="#e6c983"/>'),
  club: svg('<circle cx="12" cy="12.6" r="7.400" fill="#fff"/><path d="M4.800 11.200h14.400M5.200 15h13.600M12 5.200c-3.400 4.400-3.400 10.400 0 14.800M12 5.200c3.400 4.400 3.400 10.400 0 14.800" stroke="#8a1f6a" stroke-width="1.300" fill="none"/><path d="M12 5.200V2.400" stroke="#fff" stroke-width="1.800" stroke-linecap="round"/>'),
  dark: svg('<path d="M3 8.200h18" stroke="#fff" stroke-width="1.800" stroke-linecap="round"/><path fill="#ff4d5e" d="M6.400 10.400h11.200v3H6.400z"/><path fill="#ff4d5e" fill-opacity=".72" d="M7.800 14.400h8.400v2.800H7.800z"/><path fill="#ff4d5e" fill-opacity=".45" d="M9.200 18.200h5.600v2.600H9.200z"/><path fill="#fff" d="M9.400 7V4.600L12 3l2.600 1.600V7z"/>'),
};
export const APPS = [ // (the home screen shows them in this order; tag: a word under the name for what it's for)
  { id: 'zama', name: 'Zamazama', icon: '<b class="zlogo">z<i>.</i></b>', bg: 'linear-gradient(170deg,#fff,#e6e2ea)', tag: 'Shop' },
  { id: 'phone', name: 'Phone', icon: ICONS.phone, bg: 'linear-gradient(165deg,#5ee68a,#0f9f4d)' },
  { id: 'messages', name: 'Messages', icon: ICONS.messages, bg: 'linear-gradient(150deg,#ff6ab4,#8b45ff)' },
  { id: 'missions', name: 'Jobs', icon: ICONS.missions, bg: 'linear-gradient(160deg,#ff7a5c,#dc1746)' },
  { id: 'map', name: 'Maps', icon: ICONS.map, bg: 'linear-gradient(165deg,#5cc6ff,#1a5fe0)' },
  { id: 'weather', name: 'Weather', icon: ICONS.weather, bg: 'linear-gradient(165deg,#54bdff,#2554d6)' },
  { id: 'zcar', name: 'ZZ Car', icon: ICONS.zcar, bg: 'linear-gradient(165deg,#ffb84a,#f06400)' },
  { id: 'ryder', name: 'Ryder', icon: '<b class="rylogo">R<i>.</i></b>', bg: 'linear-gradient(165deg,#2a2a31,#0b0b0e)' },
  { id: 'harbor', name: 'Harbor', icon: ICONS.harbor, bg: 'linear-gradient(165deg,#1fd0c8,#0b4f8f)' },
  { id: 'homes', name: 'Estates', icon: ICONS.homes, bg: 'linear-gradient(165deg,#ffc46e,#b4641a)' },
  { id: 'stats', name: 'QuickBuck', icon: '<b class="qbicon">Q<i>$</i></b>', bg: 'linear-gradient(165deg,#3fe290,#07854a)' },
  { id: 'race', name: 'Race', icon: ICONS.race, bg: 'linear-gradient(165deg,#ff5561,#ab0a24)' },
  { id: 'gangs', name: 'Gangs', icon: ICONS.gangs, bg: 'linear-gradient(165deg,#9d6bff,#4a1cc4)' },
  { id: 'studio', name: 'Photo Studio', icon: ICONS.studio, bg: 'linear-gradient(165deg,#ff8ac4,#d61f7a 60%,#7a1ad0)' },
  { id: 'vinfo', name: 'Vehicle Info', icon: ICONS.vinfo, bg: 'linear-gradient(165deg,#4a4356,#17131e)' },
  { id: 'mp', name: 'Online', icon: ICONS.mp, bg: 'linear-gradient(165deg,#6c86ff,#2a2cc8)' },
  { id: 'club', name: 'After Dark', icon: ICONS.club, bg: 'linear-gradient(165deg,#ff7a4a,#8a1f6a 60%,#2a0f3a)' },
  { id: 'concierge', name: 'Concierge', icon: ICONS.concierge, bg: 'linear-gradient(165deg,#3a3022,#100d08)' },
  { id: 'dark', name: 'Dark Estates', icon: ICONS.dark, bg: 'linear-gradient(165deg,#2b1a20,#0b0709)' },
  { id: 'settings', name: 'Settings', icon: ICONS.settings, bg: 'linear-gradient(165deg,#a9a4b6,#55505f)' },
];
export const DOCK = ['phone', 'messages', 'missions', 'map']; // (no names down here)

// ---- people: contacts get a photo of their real character (facetime.js takes it once), everybody else a coloured initial
const initials = (n) => String(n).replace(/"[^"]*"/g, ' ').replace(/[^\p{L}\p{N} ]/gu, ' ').trim().split(/\s+/).slice(0, 2).map((w) => w[0] || '').join('').toUpperCase() || '?';
// somebody's own picture, and their initials when it doesn't load
export const picture = (url, alt) => `<img src="${escapeHtml(url)}" alt="${escapeHtml(alt)}" referrerpolicy="no-referrer" draggable="false" onerror="this.replaceWith(Object.assign(document.createElement('i'),{textContent:this.alt}))">`;
export function face(o, cls = '') { // o = a contact id, a message thread or { name, color, icon }
  const id = typeof o === 'string' ? o : o.id, C = CONTACTS[id], c = C || o;
  const pic = !C && (o.pic || (typeof id === 'string' && id.startsWith('p:') && G.net ? G.net.picOf(id.slice(2)) : null)); if (pic) return `<span class="av ${cls}" style="--c:${c.color || '#6d5b86'}">${picture(pic, initials(c.name || '?'))}</span>`;
  const img = C && G.facetime && G.facetime.portrait ? G.facetime.portrait(id) : null;
  const glyph = o.icon ? PI[o.icon] : id === 'all' ? PI.people : id === 'gang' || (o.group && id) ? PI.people : null;
  return `<span class="av ${cls}" style="--c:${c.color || '#6d5b86'}">${img ? `<img src="${img}" alt="">` : glyph || `<i>${escapeHtml(initials(c.name || '?'))}</i>`}</span>`;
}

// ---- building blocks
export const btn = (label, a, v, cls = '', x = '') => `<button class="btn ${cls}" data-a="${a}"${v === undefined || v === null ? '' : ` data-v="${escapeHtml(String(v))}"`} ${x}>${label}</button>`;
export const route = (x, z, label, text = 'Route', cls = 'q sm') => `<button class="btn ${cls}" data-a="route" data-x="${Math.round(x)}" data-z="${Math.round(z)}" data-l="${escapeHtml(label || '')}">${PI.route}${text}</button>`;
export const sec = (t, right = '') => `<div class="sec"><span>${t}</span>${right}</div>`;
export const big = (t, right = '') => `<header class="big"><h1>${t}</h1>${right}</header>`;
export const tile = (label, val, sub = '', ic = '') => `<div class="tl">${ic ? `<em>${PI[ic] || ic}</em>` : ''}<small>${label}</small><b>${val}</b>${sub ? `<span>${sub}</span>` : ''}</div>`;
export const chip = (t, cls = '') => `<span class="chip ${cls}">${t}</span>`;
export const none = (ic, t, sub = '') => `<div class="none">${PI[ic] || ''}<b>${t}</b>${sub ? `<p>${sub}</p>` : ''}</div>`;
// one list row. t/s are plain text; S is ready-made HTML for the second line; end goes on the right
export function li({ lead = '', t, T, s, S, end = '', a, v, x = '', cls = '' }) {
  const inner = `${lead}<span class="tx"><b>${T || escapeHtml(t)}</b>${s || S ? `<small>${S || escapeHtml(s)}</small>` : ''}</span>${end}`;
  const at = a ? ` data-a="${a}"${v === undefined ? '' : ` data-v="${escapeHtml(String(v))}"`}` : '';
  return a && !/<button/.test(end) ? `<button class="li ${cls}"${at} ${x}>${inner}</button>` : `<div class="li ${cls}${a ? ' tap' : ''}"${at} ${x}>${inner}</div>`;
}
export const sq = (ic, bg) => `<span class="sq" style="background:${bg}">${PI[ic] || ic}</span>`; // the little rounded icon in front of a row
export const tabbar = (items, on, act) => `<nav class="tabs">${items.map(([k, l, ic, a]) => `<button class="${k === on ? 'on' : ''}" data-a="${a || act}" data-v="${k}">${PI[ic]}<span>${l}</span></button>`).join('')}</nav>`;
export const hex = (n) => '#' + (n >>> 0).toString(16).padStart(6, '0');

// ---- vehicles, side on, in the colour they're painted
const WH = (x, r = 4.6, y = 20.6) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#0b0810"/><circle cx="${x}" cy="${y}" r="${r * 0.5}" fill="#a9a3b4"/>`;
const SHAPE = {
  sedan: ['M3 19c0-4 1-5.400 5-6.200l8-1.600C20 7.400 24 5.600 30 5.600h6c6 0 9 2 12.600 5.800l7.400 1.300c4 .8 5 2.300 5 5.300v2.600H3z', ['M19.500 11.400c3-2.700 6-3.900 10-3.900h1.400v3.900z', 'M33 7.500h3c4 0 6.600 1.200 9.400 3.900H33z'], [14.500, 48.500]],
  coupe: ['M2.500 19.400c0-3.600 1.400-5 5.400-5.600l10-1.400C23 8.600 27.600 7.200 33 7.200c7 0 11 1.600 15 4.800l8.600 1.500c3.600.7 4.900 2 4.900 4.600v2.200h-59z', ['M21.500 12.400c3.400-2.400 7-3.400 11.600-3.400 5 0 8.600 1 11.600 3.200z'], [14, 49.500]],
  hatch: ['M4 19c0-4.400 1-6 5-6.800l7-1.400C20 6.800 24 5 30 5h10c7 0 11 2.600 13.600 7.400l3 1c2.600.8 3.400 2 3.400 4.600v2.400H4z', ['M19 11c3-2.800 6-4 10.400-4H31v4z', 'M33.400 7H40c4.400 0 7.400 1.300 9.600 4H33.400z'], [15, 48]],
  suv: ['M3 19.200v-5c0-1.800 1-2.800 3-3.200l9-1.400 5-5c1-1 2-1.400 3.400-1.400H52c3 0 4.400 1 5.400 3.600L60 12v8.400H3z', ['M19 9.600l4.200-4h6.200v4z', 'M31.600 5.600h8.600v4h-8.600z', 'M42.400 5.600h9c1.400 0 2 .6 2.600 2l.8 2H42.400z'], [14, 48.500, 5.400]],
  van: ['M3 20v-6.400c0-1.600.8-2.600 2.400-3l5.400-1.200L17 4.200c1-1 2-1.400 3.600-1.400H58c1.800 0 3 1 3 3v14.600H3z', ['M13.800 9.600l4.600-4c.6-.5 1-.7 2-.7h4.400v4.700z'], [14, 50]],
  pickup: ['M3 19v-5c0-1.800 1-2.800 3-3.200l8-1.200 4.600-5c1-1 2-1.400 3.400-1.400H34c2 0 3 1 3 3v4.400h23v9.400H3z', ['M18 9.600l4-4h10.400v4z'], [14, 48.500, 5.200]],
  tank: ['M4 14h56l-3 8H8zM16 13l3-6h20l4 6zM38 8h22v2H38z', [], []],
};
const LOOK = { hatch: 'hatch', liftback: 'hatch', golfcart: 'hatch', boxer: 'hatch', suv: 'suv', monster: 'suv', buggy: 'suv', van: 'van', qbvan: 'van', icecream: 'van', bus: 'van', swatvan: 'van', secvan: 'van', pickup: 'pickup', hauler: 'pickup', tank: 'tank', sedan: 'sedan', taxi: 'sedan', police: 'sedan', limo: 'sedan', lowrider: 'sedan' };
export function ride(type, paint, kind) {
  const c = hex(paint === undefined || paint === null ? 0x8a8296 : paint);
  if (kind === 'heli' || kind === 'plane') return `<span class="ride ic" style="color:${c}">${PI[kind]}</span>`;
  if (kind === 'boat') return `<svg class="ride" viewBox="0 0 64 27"><path fill="${c}" d="M3 12.500h58c-2 6.500-6 9.500-12 9.500H14C8 22 4 19 3 12.500z"/><path fill="${c}" d="M18 12l4.500-6h12l6 6z"/><path fill="#1a1322" d="M22 11l3-3.600h8.400l3.800 3.600z"/><path d="M3 14.500h57" stroke="#fff" stroke-opacity=".5" stroke-width="1"/></svg>`;
  if (kind === 'bike') return `<svg class="ride" viewBox="0 0 64 27"><g fill="none" stroke="#0b0810" stroke-width="3"><circle cx="14" cy="18.600" r="6"/><circle cx="50" cy="18.600" r="6"/></g><g fill="none" stroke="#a9a3b4" stroke-width="1"><circle cx="14" cy="18.600" r="4.300"/><circle cx="50" cy="18.600" r="4.300"/></g><path d="M14 18.600 24 11M50 18.600 42.500 6.500 39 5.400" fill="none" stroke="#8a8296" stroke-width="2.200" stroke-linecap="round"/><path fill="#2b2434" d="M23 13h17l-3.500 7.500h-10z"/><path fill="${c}" d="M12 9.500c5-.5 9 .2 12 1.700 1.500-3.600 5-5 9.500-4.800 4 .2 6.500 1.400 8.500 4l1.500 4H27l-6-1.600c-3-1.600-6-2.400-9-3.300z"/></svg>`;
  const S = SHAPE[LOOK[type] || 'coupe'];
  return `<svg class="ride" viewBox="0 0 64 27"><path fill="${c}" d="${S[0]}"/><path fill="#fff" fill-opacity=".16" d="${S[0]}" transform="translate(0 0)" style="clip-path:inset(0 0 58% 0)"/>${S[1].map((d) => `<path fill="#120c18" fill-opacity=".86" d="${d}"/>`).join('')}${S[2].length ? WH(S[2][0], S[2][2] || 4.600) + WH(S[2][1], S[2][2] || 4.600) : [12, 21, 30, 39, 48].map((x) => WH(x, 3.600, 21)).join('')}</svg>`;
}

// ---- a property photo: the sky, the neighbours, and the building itself in its own colour and proportions
export function property({ h = 60, color = 0xe8dccb, id = '', dark = false, low = false, shed = false }) {
  let s = 7; for (const ch of id) s = (s * 31 + ch.charCodeAt(0)) >>> 0;
  const r = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const sky = dark ? ['#1b0f16', '#5a1b2c'] : [['#3a1d78', '#ff7eb0'], ['#22509e', '#ffb58a'], ['#5a2394', '#ffab7a'], ['#1d3f86', '#f58ec6']][s % 4];
  const far = Array.from({ length: 11 }, (_, i) => { const hh = 14 + r() * 34; return `<rect x="${i * 30 - 6}" y="${96 - hh}" width="${20 + r() * 12}" height="${hh}"/>`; }).join('');
  const H = Math.min(84, low ? 30 + h * 0.6 : 34 + h * 0.36), W = low ? 124 : 40 + r() * 16, x = 150 - W / 2, y = 96 - H, cols = Math.round(W / 8), rows = Math.floor((H - 8) / 6.500);
  let win = '';
  if (shed) { // a warehouse: a pitched roof, one roller door with light under it
    win = `<path d="M${x - 4} ${y + 1}L150 ${y - 11}L${x + W + 4} ${y + 1}z" fill="#2a2430"/><rect x="128" y="${y + 9}" width="44" height="${H - 9}" fill="#241d2a"/>${[0, 1, 2, 3].map((i) => `<rect x="128" y="${y + 12 + i * 6}" width="44" height="1.2" fill="#6b6376"/>`).join('')}<rect x="128" y="90" width="44" height="3" fill="#ffb45e"/><rect x="${x + 10}" y="${y + 9}" width="14" height="7" fill="#ffd9a0"/><rect x="${x + W - 24}" y="${y + 9}" width="14" height="7" fill="#ffd9a0"/>`;
  } else for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const on = r() > 0.42; win += `<rect x="${(x + 3 + j * ((W - 6) / cols)).toFixed(1)}" y="${(y + 5 + i * 6.500).toFixed(1)}" width="${((W - 6) / cols - 2).toFixed(1)}" height="3.600" fill="${on ? '#ffe2a6' : '#1c1230'}" fill-opacity="${on ? 0.95 : 0.5}"/>`; }
  const palm = (px, ph) => `<g transform="translate(${px} 96)" stroke="#140a1c" fill="none" stroke-linecap="round"><path d="M0 0q2 ${-ph / 2} 0 ${-ph}" stroke-width="2"/><path stroke-width="1.700" d="M0 ${-ph}q-6-5-11 1M0 ${-ph}q6-5 11 1M0 ${-ph}q-4-8-10-7M0 ${-ph}q4-8 10-7M0 ${-ph}q-3 3-7 7M0 ${-ph}q3 3 7 7"/></g>`;
  const g = 'pg' + (s % 100000);
  return `<svg class="pic" viewBox="0 0 300 96" preserveAspectRatio="xMidYMax slice"><defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky[0]}"/><stop offset="1" stop-color="${sky[1]}"/></linearGradient></defs><rect width="300" height="96" fill="url(#${g})"/>${dark ? '' : `<circle cx="${70 + (s % 160)}" cy="78" r="20" fill="#fff" fill-opacity=".3"/>`}<g fill="#1f1034" fill-opacity=".55">${far}</g><rect x="${x}" y="${y}" width="${W}" height="${H}" fill="${hex(color)}"/><rect x="${x}" y="${y}" width="${W * 0.34}" height="${H}" fill="#000" fill-opacity=".16"/>${win}<rect y="93" width="300" height="3" fill="#140a1c"/>${palm(x - 22, 24)}${palm(x + W + 18, 30)}${palm(x + W + 44, 20)}</svg>`;
}

// ---- the sky, in colour
const CL = (f, dx = 0, dy = 0, k = 1) => `<path transform="translate(${dx} ${dy}) scale(${k})" d="M9.400 24a6 6 0 0 1-.3-12 8 8 0 0 1 15.300 2.200A5 5 0 0 1 24 24z" fill="${f}"/>`;
const SUN = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#ffcb3d"/><g stroke="#ffcb3d" stroke-width="2" stroke-linecap="round">${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => { const a = (i * Math.PI) / 4, c = Math.cos(a), s = Math.sin(a); return `<path d="M${(x + c * (r + 2.600)).toFixed(1)} ${(y + s * (r + 2.600)).toFixed(1)}L${(x + c * (r + 5)).toFixed(1)} ${(y + s * (r + 5)).toFixed(1)}"/>`; }).join('')}</g>`;
const MOON = (x, y, k) => `<path transform="translate(${x} ${y}) scale(${k})" d="M7 1.500A8 8 0 1 0 15 11 6.500 6.500 0 0 1 7 1.500z" fill="#efe9ff"/>`;
const DR = (xs, len, c = '#62cdff') => `<g stroke="${c}" stroke-width="2.200" stroke-linecap="round">${xs.map((x, i) => `<path d="M${x} ${25.500 + (i % 2)}l-${len * 0.35} ${len}"/>`).join('')}</g>`;
export function sky(type, night) {
  const W = '#f3eefb', G2 = '#a59db8', b = {
    clear: night ? MOON(7, 7, 1.150) : SUN(16, 16, 6.500), fair: (night ? MOON(3, 2, 0.850) : SUN(11.500, 11, 4.600)) + CL(W, 5, 4, 0.920), cloudy: CL(G2, 8, -2, 0.800) + CL(W, 0, 2, 0.980),
    overcast: CL('#8f87a3', 8, -3, 0.820) + CL('#cfc8dd', 0, 2, 0.980), drizzle: CL('#cfc8dd', 1, -4, 0.950) + DR([11, 19], 3), rain: CL('#b9b1cb', 1, -4, 0.950) + DR([9, 15, 21], 4.500),
    storm: CL('#8f87a3', 1, -5, 0.950) + '<path d="M17 15.500l-5.500 7h4L13.500 30l7-8.600h-4.300l2.600-5.900z" fill="#ffd23f"/>', fog: `${CL('#cfc8dd', 1, -6, 0.900)}<g stroke="#b9b1cb" stroke-width="2.200" stroke-linecap="round"><path d="M6 21.500h18M9 25.500h16M6 29.500h14"/></g>`,
  }[type] || '';
  return `<svg class="wxi" viewBox="0 0 32 32" aria-hidden="true">${b}</svg>`;
}
