// Equalix Part Two, chapters 12 to 15: "Cold Storage" (cold.js), "Insider Trading" (express.js), "Going Once" (auction.js) and
// "The Annual Meeting" (meeting.js). This file is what they
// share: the chapters as the story sees them, how a job starts in the Planning Room, what Jeffery says between jobs, Gustavo
// coming to fetch you, and what's on the big screen (hollow.js draws it, SLIDES has the pictures).
import { clamp, G } from './game.js';
import { P2, SLIDES } from './hollow.js';

const hollowWhere = () => ({ x: P2.LIFTC[0], z: P2.LIFTC[1] + 6, label: 'The Hollow' });
const OSW = 'Oswald, Impact, sans-serif', BAR = '"Barlow Condensed", "Arial Narrow", sans-serif', GOLDS = '#d4af37', INK = '#e9e4d6', DIM = '#8f8a7c', RED = '#e8503c', ICE = '#8fd0ea';
const SW = 1024, SH = 292;

// ================================================================ the big screen
const txt = (c, s, x, y, px, col = INK, font = OSW, al = 'left', w = 600) => { c.font = `${w} ${px}px ${font}`; c.fillStyle = col; c.textAlign = al; c.textBaseline = 'middle'; c.fillText(s, x, y); };
const bg = (c, a, b) => { const g = c.createLinearGradient(0, 0, SW, SH); g.addColorStop(0, a); g.addColorStop(1, b); c.fillStyle = g; c.fillRect(0, 0, SW, SH); };
const grid = (c, col) => { c.strokeStyle = col; c.lineWidth = 1; c.beginPath(); for (let x = 0; x <= SW; x += 32) { c.moveTo(x + 0.5, 0); c.lineTo(x + 0.5, SH); } for (let y = 0; y <= SH; y += 32) { c.moveTo(0, y + 0.5); c.lineTo(SW, y + 0.5); } c.stroke(); };
const ez = (k) => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); };
function drive(c, x, y, w, h, on) { c.fillStyle = on ? GOLDS : '#4a4232'; c.fillRect(x, y, w, h); c.fillStyle = on ? '#fff2b8' : '#5e5542'; c.fillRect(x, y, w, h * 0.16); c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(x + w * 0.12, y + h * 0.4, w * 0.76, h * 0.34); }

// the freezer (k 0..1), and what you'll be driving through its door (k 1..2)
function slideFreezer(c, t, k) {
  bg(c, '#0a1a26', '#06090f'); grid(c, 'rgba(143,208,234,0.07)'); const a = ez(k * 1.4), b = ez(k - 1);
  txt(c, 'FEDERAL EVIDENCE, OVERFLOW', 40, 44, 40, '#fff'); txt(c, 'Formerly Biscayne Fish & Ice. Rented by the month.', 40, 84, 24, ICE, BAR, 'left', 500);
  // the hall from above, drawn in as he talks
  const x0 = 40, y0 = 112, W = 560, HH = 134; c.strokeStyle = ICE; c.lineWidth = 3; c.setLineDash([2 * (W + HH) * a, 4000]); c.strokeRect(x0, y0, W, HH); c.setLineDash([]); if (a > 0.6) { c.fillStyle = 'rgba(143,208,234,0.14)'; for (let i = 0; i < 6; i++) c.fillRect(x0 + 60 + i * 62, y0 + 16, 26, HH - 32); c.fillStyle = 'rgba(143,208,234,0.28)'; c.fillRect(x0 + W - 120, y0 + 14, 106, HH - 28); txt(c, 'DRIVES', x0 + W - 67, y0 + HH / 2, 24, '#fff', OSW, 'center'); txt(c, 'DOOR', x0 + 12, y0 + HH / 2, 20, RED, OSW); c.fillStyle = RED; c.fillRect(x0 - 5, y0 + 34, 8, HH - 68); }
  for (let i = 0; i < 40; i++) { const u = (i * 0.618 + t * 0.03 * (1 + i % 3)) % 1; c.fillStyle = `rgba(255,255,255,${0.12 + (i % 4) * 0.08})`; c.fillRect((i * 173) % SW + Math.sin(t + i) * 6, u * SH, 3, 3); }
  txt(c, '-40', 985, 100, 104, '#fff', OSW, 'right'); txt(c, 'degrees. Bring a coat.', 985, 164, 24, ICE, BAR, 'right', 500); for (let i = 0; i < 6; i++) drive(c, 706 + i * 47, 190, 40, 30, k > 0.35 + i * 0.09);
  if (b > 0) { // an unmarked vehicle
    const x = SW - SW * b; c.save(); c.translate(x, 0); const g = c.createLinearGradient(0, 0, 0, SH); g.addColorStop(0, '#ff9fc4'); g.addColorStop(1, '#ffd9a8'); c.fillStyle = g; c.fillRect(0, 0, SW, SH); txt(c, 'HEAVY. FAST.', 40, 62, 58, '#5a1f3a'); txt(c, 'UNMARKED.', 40, 126, 58, '#5a1f3a'); txt(c, 'Two scoops of plan.', 40, 186, 30, '#8a3a5a', BAR);
    c.translate(560, 44); c.fillStyle = '#fff'; c.fillRect(0, 42, 300, 140); c.fillStyle = '#7fd8c8'; c.fillRect(0, 142, 300, 14); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(300, 82); c.lineTo(356, 92); c.lineTo(382, 134); c.lineTo(382, 182); c.lineTo(300, 182); c.fill(); c.fillStyle = '#4a7a9a'; c.beginPath(); c.moveTo(312, 92); c.lineTo(350, 98); c.lineTo(370, 132); c.lineTo(312, 132); c.fill(); c.fillStyle = '#5a7a8a'; c.fillRect(70, 62, 150, 56); c.fillStyle = '#ff6f9f'; for (let i = 0; i < 6; i++) { c.beginPath(); c.moveTo(62 + i * 28, 62); c.lineTo(90 + i * 28, 62); c.lineTo(90 + i * 28, 78); c.arc(76 + i * 28, 78, 14, 0, Math.PI); c.fillStyle = i % 2 ? '#fff' : '#ff6f9f'; c.fill(); }
    c.fillStyle = '#e8a860'; c.beginPath(); c.moveTo(122, 8); c.lineTo(178, 8); c.lineTo(150, 58); c.fill(); c.fillStyle = '#ff8fb4'; c.beginPath(); c.arc(150, -4 + Math.sin(t * 3) * 1.5, 30, 0, 7); c.fill(); c.fillStyle = '#23242c'; for (const q of [66, 318]) { c.beginPath(); c.arc(q, 186, 27, 0, 7); c.fill(); } c.fillStyle = '#cfd4da'; for (const q of [66, 318]) { c.beginPath(); c.arc(q, 186, 12, 0, 7); c.fill(); } c.restore();
  } else P2.ticker(c, t, ['Lot 14: six gold hard drives, one owner, no visitors', 'Lot 15: 11 tonnes of mackerel', 'FBI warehouse budget down 80%', 'Staff reminder: the door opens inward'], '#3a7f9a');
}
// the password (0.1 typing, 0.2 no, 0.3 -> 1 yes)
function slideDecrypt(c, t, k) {
  bg(c, '#12100a', '#050506'); grid(c, 'rgba(212,175,55,0.06)'); const no = k > 0.15 && k < 0.3, ok = k >= 0.3, u = ez((k - 0.3) / 0.7); txt(c, 'SIX DRIVES. ONE PASSWORD.', SW / 2, 40, 34, INK, OSW, 'center');
  const sh = no ? Math.sin(t * 60) * 6 : 0, w = 620, x = (SW - w) / 2 + sh; c.fillStyle = '#000'; c.fillRect(x, 74, w, 74); c.strokeStyle = no ? RED : ok ? '#7fd89a' : GOLDS; c.lineWidth = 3; c.strokeRect(x, 74, w, 74);
  const s = ok ? 'Equalix Two' : k > 0.05 ? 'Equalix One' : ''; txt(c, s || (Math.floor(t * 2) % 2 ? '|' : ''), SW / 2 + sh, 112, 42, no ? RED : ok ? '#a8f0bc' : INK, BAR, 'center'); txt(c, no ? 'WRONG. You changed it yesterday.' : ok ? 'Welcome back, sir.' : 'Hint: it is not your birthday any more', SW / 2, 174, 24, no ? RED : DIM, BAR, 'center', 500);
  for (let i = 0; i < 6; i++) { const X = 142 + i * 128, q = Math.max(0, Math.min(1, u * 6 - i)); drive(c, X, 206, 100, 42, q > 0.02); if (q > 0 && q < 1) { c.fillStyle = 'rgba(255,255,255,0.5)'; c.fillRect(X + 100 * q - 4, 200, 8, 54); } c.fillStyle = '#22201a'; c.fillRect(X, 256, 100, 6); c.fillStyle = q >= 1 ? '#7fd89a' : GOLDS; c.fillRect(X, 256, 100 * q, 6); }
}
// follow the money; from k = 0.5 somebody's name comes with it
function slideMeridian(c, t, k) {
  bg(c, '#0b0d12', '#050608'); grid(c, 'rgba(255,255,255,0.035)'); txt(c, 'ESCROW 7', 40, 40, 38, GOLDS); txt(c, 'Night of the arrest', 984, 40, 26, DIM, BAR, 'right', 500);
  const B = [['EQUALIX', 'Escrow 7', GOLDS, 40], ['MERIDIAN', 'Private Trust', '#c8ccd6', 388], ['W. WHRIGHT', 'Bail, in cash', RED, 736]], T = ['21:04', '21:06', '00:11']; B.forEach(([n, u, col, x], i) => { c.fillStyle = '#14171e'; c.fillRect(x, 74, 248, 88); c.fillStyle = col; c.fillRect(x, 74, 6, 88); txt(c, n, x + 24, 104, 32, '#fff'); txt(c, u, x + 24, 138, 24, DIM, BAR, 'left', 500); txt(c, T[i], x + 236, 104, 20, DIM, BAR, 'right', 500); if (i < 2) { c.fillStyle = '#2a2e38'; c.fillRect(x + 252, 114, 92, 8); for (let q = 0; q < 3; q++) { const f = (t * 0.8 + q / 3) % 1; c.fillStyle = GOLDS; c.fillRect(x + 252 + f * 76, 112, 16, 12); } } });
  txt(c, '$50,000,000', 40, 218, 60, '#fff'); const a = ez((k - 0.5) * 2); if (a <= 0) { txt(c, 'Authorised by:', 520, 218, 30, DIM, BAR); if (Math.floor(t * 2) % 2) { c.fillStyle = INK; c.fillRect(700, 204, 3, 30); } } else { c.fillStyle = `rgba(232,80,60,${0.16 * a})`; c.fillRect(496, 178, 488, 84); c.strokeStyle = RED; c.lineWidth = 3; c.strokeRect(496, 178, 488 * a, 84); txt(c, 'Authorised by', 516, 200, 22, DIM, BAR, 'left', 500); c.save(); c.beginPath(); c.rect(500, 180, 480 * a, 80); c.clip(); txt(c, 'PRIYA NAIR', 516, 236, 44, '#fff'); txt(c, 'Head of Accounts, 9 years', 968, 238, 22, INK, BAR, 'right', 500); c.restore(); }
}
// the 6:40
const STOPS = ['BRICKELL', 'GOVERNMENT CENTER', 'OVERTOWN', 'ALLAPATTAH', 'MIA'];
function slideInsider(c, t) {
  bg(c, '#0d1220', '#050609'); grid(c, 'rgba(255,255,255,0.03)'); c.fillStyle = '#1d4f8a'; c.fillRect(0, 0, SW, 66); txt(c, 'AIRPORT EXPRESS', 40, 35, 40, '#fff'); txt(c, '6:40', 984, 35, 44, '#ffd77a', OSW, 'right');
  c.fillStyle = '#ffffff'; c.fillRect(70, 124, 884, 6); STOPS.forEach((s, i) => { const x = 70 + i * 221; c.fillStyle = i === 4 ? RED : '#fff'; c.beginPath(); c.arc(x, 127, i === 4 ? 15 : 11, 0, 7); c.fill(); c.fillStyle = '#0d1220'; c.beginPath(); c.arc(x, 127, 5, 0, 7); c.fill(); txt(c, s, x, 164, 21, INK, BAR, i === 0 ? 'left' : i === 4 ? 'right' : 'center'); }); const p = (t * 0.05) % 1; c.fillStyle = GOLDS; for (let q = 0; q < 6; q++) c.fillRect(70 + p * 800 + q * 17, 98, 14, 14);
  for (let i = 0; i < 313; i++) { const x = 40 + (i % 105) * 9, y = 192 + Math.floor(i / 105) * 11; c.fillStyle = i === 157 ? '#ffd77a' : '#5a606c'; c.fillRect(x, y, 6, 8); } txt(c, '312 tickets: Meridian Private Trust', 40, 242, 26, '#a8aeba', BAR); txt(c, '1 ticket: P. Nair. No return.', 984, 242, 26, '#ffd77a', BAR, 'right'); P2.ticker(c, t, ['Airport Express: all seats sold', 'Rooftop passengers travel at their own risk', 'Mind the gap', 'Six stations, one of them closed'], '#1d4f8a');
}
// six chairs
const CHAIRS = [['WHRIGHT', 'Property'], ['CASTELLANE', 'Auctions'], ['BRANDVOLD', 'Insurance'], ['BELLWEATHER', 'Newspapers'], ['STONE', 'Construction'], ['?', 'Empty since 1996']];
function slideBoard(c, t) {
  bg(c, '#0c0b0f', '#040405'); txt(c, 'MERIDIAN PRIVATE TRUST', 40, 40, 38, '#fff'); txt(c, 'Six chairs. Six very old families.', 984, 42, 26, DIM, BAR, 'right', 500); CHAIRS.forEach(([n, u], i) => { const x = 40 + i * 160, e = i === 5, on = e && Math.sin(t * 2) > -0.2; c.fillStyle = e ? '#2a1216' : '#15151a'; c.fillRect(x, 76, 144, 172); c.fillStyle = e ? (on ? RED : '#7a2a22') : '#6a6e7a'; c.fillRect(x, 76, 144, 4); c.fillStyle = e ? '#5a2a30' : '#33363f'; const m = x + 72; c.fillRect(m - 22, 96, 44, 66); c.fillRect(m - 28, 150, 56, 16); c.fillRect(m - 28, 166, 7, 20); c.fillRect(m + 21, 166, 7, 20); if (!e) { c.fillStyle = '#8a8e9a'; c.beginPath(); c.arc(m, 112, 13, 0, 7); c.fill(); c.beginPath(); c.ellipse(m, 150, 24, 22, 0, Math.PI, 0); c.fill(); } txt(c, n, m, 208, n.length > 8 ? 22 : 25, e ? RED : '#fff', OSW, 'center'); txt(c, u, m, 233, 19, DIM, BAR, 'center', 500); });
  P2.ticker(c, t, ['Annual meeting: all six chairs, one room, one hour', 'No phones. No police. No windows.', 'You have a chair, or you do not'], RED);
}

// everything must go
const LOTB = [['1', 'Front door, revolving', '$4,000'], ['14', 'Telescope, solid gold', '$12,000'], ['31', 'Dog bed. No dog', '$900'], ['57', 'Fish tank, 9,000 litres', '$20,000'], ['72', 'Bust of the owner', '$3,000'], ['88', 'Sign. Seven letters', '$1,000,000'], ['95', 'Bunk bed, engraved', '$150']];
function slideAuction(c, t) {
  bg(c, '#2a0f18', '#0c0508'); c.fillStyle = 'rgba(212,175,55,0.10)'; for (let i = 0; i < 9; i++) c.fillRect(40 + i * 108, 0, 1, SH); txt(c, 'CASTELLANE & DAUGHTERS', 40, 44, 42, '#f4e9d0'); txt(c, 'Tonight, eight o\'clock. Everything must go.', 40, 84, 25, '#d9b7a8', BAR, 'left', 500);
  c.save(); c.beginPath(); c.rect(40, 104, 600, 146); c.clip(); const o = (t * 16) % (LOTB.length * 38); for (let i = 0; i < LOTB.length * 2; i++) { const L = LOTB[i % LOTB.length], y = 124 + i * 38 - o; if (y < 90 || y > 268) continue; const s = L[0] === '88'; if (s) { c.fillStyle = 'rgba(212,175,55,0.22)'; c.fillRect(40, y - 18, 600, 36); } txt(c, L[0], 84, y, 25, GOLDS, OSW, 'right'); txt(c, L[1], 104, y, 27, s ? '#fff' : INK, BAR); txt(c, L[2], 628, y, 25, s ? GOLDS : '#b79a8e', OSW, 'right'); } c.restore();
  const k = Math.floor(t * 0.7) % 4; c.fillStyle = '#12070b'; c.fillRect(680, 104, 304, 146); c.fillStyle = GOLDS; c.fillRect(680, 104, 304, 4); txt(c, 'Lot 96', 832, 146, 44, '#fff', OSW, 'center'); txt(c, 'Not in the catalogue', 832, 186, 26, '#e8a08c', BAR, 'center'); txt(c, ['Do not ask', 'Do not ask', 'We said do not ask', ''][k], 832, 222, 23, DIM, BAR, 'center', 500); P2.ticker(c, t, ['Paddles must be raised, not thrown', 'All sales are final', 'The aquarium comes without the fish', 'Canapes: one each'], '#8a1c30');
}
// six chairs, one of them free
function slideMeeting(c, t) {
  bg(c, '#0d1512', '#050706'); grid(c, 'rgba(255,255,255,0.03)'); txt(c, 'THE ANNUAL MEETING', 40, 44, 42, GOLDS); txt(c, 'Today, noon. Equalix Tower, room B7.', 40, 86, 27, '#cfe0d4', BAR, 'left', 500);
  const X = 800, Y = 138, R = 62; c.fillStyle = '#1d4034'; c.beginPath(); c.arc(X, Y, R, 0, 7); c.fill(); c.strokeStyle = GOLDS; c.lineWidth = 3; c.stroke(); c.lineWidth = 4; c.beginPath(); c.arc(X, Y, 20, 0, 7); c.moveTo(X, Y - 30); c.lineTo(X, Y + 30); c.stroke();
  const L = [['Construction', 'STONE'], ['Newspapers', 'BELLWEATHER'], ['Nobody', ''], ['Auctions', 'CASTELLANE'], ['Insurance', 'BRANDVOLD'], ['Property', 'WHRIGHT']]; L.forEach(([a, n], i) => { const q = -Math.PI / 2 + i * Math.PI / 3, x = X + Math.cos(q) * (R + 28), y = Y + Math.sin(q) * (R + 26), e = !n, on = !e || Math.sin(t * 4) > -0.2; c.fillStyle = on ? (e ? RED : '#3a4a42') : '#4a1a14'; c.beginPath(); c.arc(x, y, 14, 0, 7); c.fill(); if (i % 3) { const r = Math.cos(q) > 0; txt(c, a, x + (r ? 24 : -24), y, 19, e ? '#ff9a86' : INK, BAR, r ? 'left' : 'right'); } void n; });
  ['No windows', 'No telephones', 'No minutes since 1871', 'One waiter'].forEach((s, i) => { const k = clamp(t * 1.4 - i * 0.6, 0, 1); c.globalAlpha = k; c.fillStyle = i === 3 ? GOLDS : '#3a4a42'; c.fillRect(40, 122 + i * 34, 6, 24); txt(c, s, 60, 135 + i * 34, 27, i === 3 ? GOLDS : INK, BAR); c.globalAlpha = 1; }); P2.ticker(c, t, ['Lunch for six. Room B7. Noon. G.', 'Moving the meeting takes six votes', 'Umbrella: still down there', 'Please do not feed the board'], '#1d4034');
}
// what there is to show for it
function slideEqual(c, t) {
  bg(c, '#ffd9b0', '#f39a7a'); c.fillStyle = '#fff3d6'; c.beginPath(); c.arc(770, 150, 66 + Math.sin(t) * 2, 0, 7); c.fill(); c.fillStyle = '#3f9c98'; c.fillRect(0, 176, SW, 80); for (let i = 0; i < 16; i++) { c.fillStyle = 'rgba(255,255,255,0.35)'; c.fillRect((i * 97 + t * 14) % SW, 184 + (i % 5) * 14, 46, 3); } txt(c, 'EQUAL', 40, 70, 92, '#9a5a10'); txt(c, 'Miami Beach. We open at eleven.', 40, 138, 34, '#5a2a1a', BAR);
  c.fillStyle = '#c8965a'; for (const s of [-1, 1]) { const g = 14 + 6 * Math.sin(t * 1.2), x = 560 + s * g; c.beginPath(); c.moveTo(x, 60); c.lineTo(x, 150); c.lineTo(x + s * 58, 105); c.closePath(); c.fill(); } P2.ticker(c, t, ['Today: ham', 'Yesterday: ham', 'Sold: forty-one. Halves', 'Biscuit is not for petting. Biscuit is lying. Pet Biscuit', 'The X: closed on Mondays'], '#c0563a');
}

// the tower from the side, all the way down
function slideLot96(c, t) {
  bg(c, '#0c0f16', '#050407'); grid(c, 'rgba(255,255,255,0.03)'); txt(c, 'EQUALIX TOWER', 40, 44, 42, GOLDS); txt(c, 'What it says on the plans: six basements.', 40, 88, 26, DIM, BAR, 'left', 500); txt(c, 'What the lift says: seven.', 40, 124, 30, '#fff', BAR);
  const x = 640, w = 200; c.fillStyle = '#23262f'; c.fillRect(x, 0, w, 74); c.fillStyle = '#ffd77a'; for (let i = 0; i < 3; i++) for (let q = 0; q < 8; q++) if ((i * 7 + q * 3 + Math.floor(t * 0.3)) % 4) c.fillRect(x + 14 + q * 23, 8 + i * 22, 13, 11); c.fillStyle = '#3a5a3a'; c.fillRect(560, 74, 424, 5); for (let i = 0; i < 6; i++) { c.fillStyle = '#1b1e26'; c.fillRect(x, 82 + i * 21, w, 18); txt(c, 'B' + (i + 1), x + 12, 92 + i * 21, 15, DIM, OSW); } const on = Math.sin(t * 3) > -0.4; c.fillStyle = on ? RED : '#5a2018'; c.fillRect(x - 40, 214, w + 80, 34); txt(c, 'B7', x - 26, 232, 24, '#fff'); for (let i = 0; i < 6; i++) { c.fillStyle = '#fff'; c.fillRect(x + 52 + i * 26, 224, 11, 16); c.fillRect(x + 52 + i * 26, 220, 3, 22); }
  const a = (t * 0.16) % 1, y = 10 + 222 * (a < 0.5 ? ez(a * 2) : 1 - ez(a * 2 - 1)); c.fillStyle = '#0a0b10'; c.fillRect(x + 152, 0, 20, 246); c.fillStyle = GOLDS; c.fillRect(x + 154, y - 8, 16, 18); txt(c, 'One key. One hour. Six chairs.', 40, 176, 30, INK, BAR); txt(c, 'And whoever brings the sandwiches.', 40, 212, 30, GOLDS, BAR); P2.ticker(c, t, ['Annual meeting: tomorrow, noon', 'Electricity bill for B7: paid, by you, since 1996', 'Umbrella found'], RED);
}

// ================================================================ between the jobs
export class PartTwo {
  constructor() { this.pickup = null; Object.assign(SLIDES, { freezer: slideFreezer, decrypt: slideDecrypt, meridian: slideMeridian, insider: slideInsider, board: slideBoard, auction: slideAuction, lot96: slideLot96, meeting: slideMeeting, equal: slideEqual }); }
  get chapter() { return G.save.data.eqxStory || 0; }
  bind() { return P2; }
  // what the giant screen shows when nobody's using it
  slide() { const k = this.chapter; return k >= 15 ? 'equal' : k >= 14 ? 'lot96' : k >= 13 ? 'auction' : k >= 12 ? 'insider' : k >= 11 ? 'freezer' : null; }
  jeffLines() {
    const k = this.chapter; if (k === 11) return ["It's been two days and I miss my drives. Is that normal? They're very good listeners.", 'Gustavo found us a truck! He says to dress warm. He says it on a napkin.', "I've put a second sweater on. I'm ready. I've never been to a crime before."];
    if (k === 12) return ["I looked at the transfer again. It still says Priya. I keep thinking it'll say somebody else.", 'I picked that view for her. You could see the whole bay. She had to move the plant to see it, but you could see it.', "Ask her nicely. And then ask her why. In that order, please. I've practised it."];
    if (k >= 15) return ["I still come down here on Sundays. It's quiet. The big table's very good for cutting bread.", 'We open at eleven! Half past eleven! We open when Biscuit wakes up!', "Gustavo hasn't sent a napkin in weeks. I think that means he's all right.", 'Have you eaten? You look like you have only eaten half.'];
    if (k === 14) return ["I've been paying for their ELECTRICITY. For thirty years. I looked it up. They leave the lights on.", "We put the letters by the pad. I say good morning to them. Two of them are at the bottom of the bay. I say good morning to those a bit louder.", "Priya's been to look at the plans. My tower has seven basements. I only ever paid for six."];
    if (k >= 13) return ["Priya reorganised the fridge. By date. By DATE! I've been eating at random for thirty years.", "She says nobody's allowed to sit in my thinking chair any more. Not even me. She's put a rope round it.", 'Six old families in one room for one hour. I went to a party like that once. There was a very small quiche.'];
    return null;
  }
  // the job that's waiting: talk to Jeffery at the table
  nextChapter() { const L = G.story && G.story.by.eqx, ch = L && L.current; return !ch || !ch.hollowMeet || !L.unlocked || L.waitT > 0 || G.missions.active || G.cutscene.active ? null : ch; }
  start(ch) { const L = G.story.by.eqx; L.armed = false; L.begin(ch); }
  announce() {
    const L = G.story.by.eqx, ch = L.current, P = G.player; if (!ch) return; const inside = P.interior && P.interior.hollow, cp = G.save.data.p2cp; G.ui.toast(`Equalix, Part Two: "${ch.title}" is ready. Talk to Jeffery in the Planning Room.`, 4200, 'missions');
    if (cp) return; G.phone.message('jeffery', inside && ch.id !== 'eqx15' ? "I'm at the big table! There's something on the screen. Bring a sweater." : ch.id === 'eqx15' ? "It's today! The meeting! Priya's got a plan and I've had an idea, and they're not the same thing. Come to the Hollow, or call me and Gustavo will fetch you." : ch.id === 'eqx14' ? "They're selling my SIGN! Tonight! Come to the Hollow, or call me and Gustavo will fetch you. I've bought a disguise." : ch.id === 'eqx13' ? "The 6:40 leaves in a bit. Come to the Hollow, or call me and Gustavo will fetch you." : "I've got a plan! Come to the Hollow, or just call me and Gustavo will fetch you.", hollowWhere());
  }
  // call him from the city and Gustavo comes to get you
  callLine(ch) {
    const P = G.player; if (G.missions.active || !ch || !ch.hollowMeet || this.nextChapter() !== ch) return null; if (P.interior && P.interior.hollow) return "I can hear you through the floor! Planning Room. Elevator to B2."; if (G.police.stars) return "Lose the police first! Gustavo doesn't like to be photographed.";
    const v = P.char.vehicle; if (v && v.def.fly && !v.grounded) return "You're in the sky! Land first, then call me back."; this.pickup = { t: 0 }; return "Don't move. Gustavo's on his way. He's always on his way.";
  }
  update(dt) {
    const p = this.pickup, P = G.player; if (!p || G.facetime.active) return; p.t += dt; if (p.k === undefined && p.t > 1.2) { if (P.state !== 'alive' || G.cutscene.active || G.missions.active) { this.pickup = null; return; } p.k = 0; G.ui.black(true); }
    else if (p.k === 0 && p.t > 2.6) { p.k = 1; if (P.char.vehicle) P.exitVehicle(false); G.hollow.toFloor('b2'); G.ui.black(false); G.ui.toast('Gustavo flew you to the Hollow. You never saw his face. There was a sandwich on your seat.', 4600); } else if (p.k === 1 && p.t > 3.9) { this.pickup = null; const ch = this.nextChapter(); if (ch && P.interior && P.interior.hollow) this.start(ch); }
  }
}

// ================================================================ the chapters (EQX in equalix.js picks them up). A restart begins where it went wrong: p2cp
const chapter = (o) => ({ meet: 'custom', hollowMeet: true, where: hollowWhere, onReady: () => G.p2.announce(), intro: [], outro: '', ...o });
export const COLD_STORAGE = Object.defineProperty(chapter({
  id: 'eqx12', title: 'Cold Storage', pay: 120000, pinAt: () => 'docks', meetFn: (ch, done) => G.cold.meet(ch, done),
  desc: "Equalix, Part Two. Jeffery's six gold hard drives are in an FBI fish freezer in the docks. You're going in by ice cream truck.",
}), 'steps', { get() { const s = G.cold ? G.cold.steps : [], cp = G.save.data.p2cp; return cp === 'hall' ? s.slice(1) : cp === 'truck' ? s.slice(3) : s; }, enumerable: true });
export const INSIDER_TRADING = Object.defineProperty(chapter({
  id: 'eqx13', title: 'Insider Trading', pay: 140000, pinAt: () => 'mia', meetFn: (ch, done) => G.express.meet(ch, done),
  desc: 'Equalix, Part Two. Priya Nair is on the 6:40 Airport Express, and Meridian bought all the other tickets. Take a parachute.',
}), 'steps', { get() { const s = G.express ? G.express.steps : [], cp = G.save.data.p2cp; return cp === 'inside' ? s.slice(1) : cp === 'front' ? s.slice(3) : s; }, enumerable: true });
export const GOING_ONCE = Object.defineProperty(chapter({
  id: 'eqx14', title: 'Going Once', pay: 160000, pinAt: () => [750, 55], meetFn: (ch, done) => G.auction.meet(ch, done),
  desc: 'Equalix, Part Two. Everything from the tower is being auctioned, down to the sign. One lot is not in the catalogue. Bid on everything, buy nothing.',
}), 'steps', { get() { const s = G.auction ? G.auction.steps : [], cp = G.save.data.p2cp; return cp === 'fight' ? s.slice(1) : cp === 'sling' ? s.slice(2) : s; }, enumerable: true });
export const ANNUAL_MEETING = Object.defineProperty(chapter({
  id: 'eqx15', title: 'The Annual Meeting', pay: 300000, pinAt: () => [-22, 184], meetFn: (ch, done) => G.meeting.meet(ch, done),
  desc: "Equalix, Part Two. The last one. Meridian meets once a year, seven floors under Jeffery's own tower. Six chairs, no windows, and somebody has to bring lunch.",
}), 'steps', { get() { const s = G.meeting ? G.meeting.steps : [], cp = G.save.data.p2cp; return cp === 'rise' ? s.slice(1) : cp === 'bay' ? s.slice(2) : s; }, enumerable: true });
