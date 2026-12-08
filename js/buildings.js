// Apartment towers, lobbies, elevators, apartments, gyms, rooftops, the Casino and the UNDR club.
// Exteriors + lobbies are merged into the city at load; upper floors and the club are built when you go there.
import * as THREE from './three.js';
import { G, bus, clamp, dist, rand, pick, fmtMoney, escapeHtml, angDiff, Rng } from './game.js';
import { GeoBuilder, F } from './models.js';
import { MAT } from './render.js';
import { UNIT_SIZE, poiToWorld } from './map.js';
import { Character, randomPedLook } from './characters.js';
import { text, textPx } from './archi.js';

const LOBBY_H = 5, FLOOR_H = 3.5;
export const LOOKS = [
  { id: 'male', name: 'Dude', model: 'male' },
  { id: 'female', name: 'Chica', model: 'female' },
  { id: 'cit01', name: 'Grey suit', model: 'cit01' }, { id: 'cit04', name: 'Black suit', model: 'cit04' },
  { id: 'cit05', name: 'Business', model: 'cit05' }, { id: 'cit08', name: 'Smart casual', model: 'cit08' },
  { id: 'cit03', name: 'Rocker', model: 'cit03' }, { id: 'cit06', name: 'Red jacket', model: 'cit06' },
  { id: 'cit10', name: 'Green shirt', model: 'cit10' }, { id: 'cit11', name: 'Denim', model: 'cit11' },
  { id: 'cit12', name: 'Casual', model: 'cit12' }, { id: 'cit02', name: 'White blouse', model: 'cit02' },
  { id: 'cit07', name: 'Summer dress', model: 'cit07' }, { id: 'cit09', name: 'Orange skirt', model: 'cit09' },
  { id: 'cit13', name: 'Pink skirt', model: 'cit13' }, { id: 'cit14', name: 'Belted', model: 'cit14' },
  { id: 'gangster', name: 'Red hoodie', model: 'gangster' }, { id: 'homie1', name: 'Fuera colors', model: 'homie1', rep: 3 },
];
export const SHIRTS = [[1, 0.3, 0.55], [0.2, 0.75, 0.9], [1, 0.85, 0.2], [0.95, 0.95, 0.95], [0.15, 0.15, 0.18], [0.55, 0.35, 0.9], [1, 0.5, 0.2], [0.3, 0.8, 0.45], [0.85, 0.1, 0.12], [0.1, 0.25, 0.5]];
export const PANTS = [[0.2, 0.3, 0.55], [0.15, 0.15, 0.17], [0.75, 0.68, 0.5], [0.9, 0.9, 0.88], [0.4, 0.25, 0.15], [0.95, 0.45, 0.6]];
export const SKINS = [[1, 0.86, 0.72], [0.93, 0.74, 0.58], [0.78, 0.56, 0.4], [0.55, 0.37, 0.25], [0.4, 0.27, 0.18]];
export const GYM_PRICE = 2500;
const DRINKS = [
  { id: 'water', name: 'Sparkling water', icon: '💧', price: 3, hp: 5 },
  { id: 'cafe', name: 'Cafecito', icon: '☕', price: 4, hp: 8 },
  { id: 'mojito', name: 'Mojito', icon: '🍹', price: 16, hp: 12, buzz: 18 },
  { id: 'cubalibre', name: 'Cuba Libre', icon: '🥃', price: 18, hp: 10, buzz: 22 },
  { id: 'shot', name: 'Tequila shot', icon: '🥂', price: 12, hp: 4, buzz: 30 },
  { id: 'champagne', name: 'Bottle of champagne', icon: '🍾', price: 450, hp: 30, buzz: 40, rain: true },
];

// ---------------------------------------------------------------- frame helpers
export const frameOf = (H) => ({ cx: H.cx, cz: H.cz, yaw: H.yaw });
export function wbox(b, fr, lx0, lz0, lx1, lz1, y0, y1, col, flag = 255, o) {
  const [ax, az] = poiToWorld(fr, lx0, lz0), [bx, bz] = poiToWorld(fr, lx1, lz1);
  b.boxMM(Math.min(ax, bx), y0, Math.min(az, bz), Math.max(ax, bx), y1, Math.max(az, bz), col, flag, o);
}
export function wcol(city, fr, lx0, lz0, lx1, lz1, y0, y1, kind = 'wall') {
  const [ax, az] = poiToWorld(fr, lx0, lz0), [bx, bz] = poiToWorld(fr, lx1, lz1);
  return city.collider(Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz), y1, kind, y0);
}
// outward-facing wall quad between two local points (single sided: invisible from inside, so you can see out)
function wquad(b, fr, lx0, lz0, lx1, lz1, y0, y1, col, flag) {
  const [ax, az] = poiToWorld(fr, lx0, lz0), [bx, bz] = poiToWorld(fr, lx1, lz1);
  b.quad([ax, y0, az], [bx, y0, bz], [bx, y1, bz], [ax, y1, az], col, flag);
}
export function wtop(b, fr, lx0, lz0, lx1, lz1, y, col, flag = 255) {
  const p = [poiToWorld(fr, lx0, lz1), poiToWorld(fr, lx1, lz1), poiToWorld(fr, lx1, lz0), poiToWorld(fr, lx0, lz0)];
  b.quad([p[0][0], y, p[0][1]], [p[1][0], y, p[1][1]], [p[2][0], y, p[2][1]], [p[3][0], y, p[3][1]], col, flag);
}

// ================================================================= EXTERIORS (called by city.js at load)
export function buildHomeExterior(city, bd) {
  const H = bd.home, fr = frameOf(H);
  const W = H.W, D = H.D, h = H.h, y0 = 0.15;
  const high = H.tier === 'high';
  const b = city.B(H.cx, H.cz), d = city.D(H.cx, H.cz);
  const facade = high ? H.color : bd.col;
  const wf = bd.kind === 'house' ? 255 : F.WIN;
  // shell: outward quads only, so the inside is see-through from the apartments
  const front = D / 2, back = -D / 2, L = -W / 2, R = W / 2;
  wquad(b, fr, R, back, L, back, y0, h, facade, wf);      // back
  wquad(b, fr, L, back, L, front, y0, h, facade, wf);     // left
  wquad(b, fr, R, front, R, back, y0, h, facade, wf);     // right
  wquad(b, fr, L, front, R, front, LOBBY_H + y0, h, facade, wf); // front above the lobby
  wtop(b, fr, L, back, R, front, h, high ? 0x5d6168 : 0x6b6e73);
  // lobby front: glass both sides of the door, lintel, canopy
  const LD = H.LD = Math.min(14, D - 4);
  wbox(b, fr, L + 0.3, front - 0.15, -2.4, front, y0, LOBBY_H + y0, 0x2a3b4d, F.EMIT);
  wbox(b, fr, 2.4, front - 0.15, R - 0.3, front, y0, LOBBY_H + y0, 0x2a3b4d, F.EMIT);
  wbox(b, fr, -2.4, front - 0.15, 2.4, front, 4.2, LOBBY_H + y0, high ? 0xc9a75a : 0xdedad2, high ? F.METAL : 255);
  for (const lx of [L + 0.15, -2.5, 2.5, R - 0.15]) wbox(b, fr, lx - 0.15, front - 0.25, lx + 0.15, front + 0.05, y0, LOBBY_H + y0, high ? 0xc9a75a : 0x8d9096, F.METAL);
  if (high) {
    // entrance canopy on gold posts, planters, crown lights
    wbox(b, fr, -4, front, 4, front + 4.5, 4.4, 4.7, 0x1c1c22);
    wbox(b, fr, -4, front + 4.3, 4, front + 4.5, 4.2, 4.4, 0xffd27a, F.EMIT);
    for (const lx of [-3.7, 3.7]) wbox(b, fr, lx - 0.12, front + 4.2, lx + 0.12, front + 4.45, y0, 4.4, 0xc9a75a, F.METAL);
    for (const lx of [-6, 6]) { wbox(d, fr, lx - 0.8, front + 0.6, lx + 0.8, front + 2.2, y0, 0.8, 0x3a3f46); wbox(d, fr, lx - 0.6, front + 0.8, lx + 0.6, front + 2.0, 0.8, 1.6, 0x2f7d36); }
    const crown = [0x29f0ff, 0xff2fa0, 0xffd27a, 0xb05cff][H.id.length % 4];
    wbox(b, fr, L - 0.05, back - 0.05, R + 0.05, front + 0.05, h - 1.4, h - 0.9, crown, F.EMIT, { top: false, bottom: false });
    // glass balconies on the front for some swagger
    for (let y = LOBBY_H + 4; y < h - 4; y += FLOOR_H * 2) {
      wbox(d, fr, L + 2, front, R - 2, front + 1.3, y, y + 0.18, 0xf2f2f2);
      wbox(d, fr, L + 2, front + 1.22, R - 2, front + 1.3, y + 0.18, y + 1.1, 0xbfe6ff, F.GLASS);
    }
    // vertical light fins on the corners
    for (const lx of [L + 0.2, R - 0.2]) wbox(b, fr, lx - 0.2, front - 0.2, lx + 0.2, front + 0.2, LOBBY_H + y0, h - 1.4, crown, F.EMIT);
  }
  // roof parapet (+ glass rail on the fancy towers)
  wbox(b, fr, L, back, R, back + 0.3, h, h + 1.1, high ? 0xbfe6ff : 0x8d9096, high ? F.GLASS : 255);
  wbox(b, fr, L, front - 0.3, R, front, h, h + 1.1, high ? 0xbfe6ff : 0x8d9096, high ? F.GLASS : 255);
  wbox(b, fr, L, back, L + 0.3, front, h, h + 1.1, high ? 0xbfe6ff : 0x8d9096, high ? F.GLASS : 255);
  wbox(b, fr, R - 0.3, back, R, front, h, h + 1.1, high ? 0xbfe6ff : 0x8d9096, high ? F.GLASS : 255);
  // garage portal
  if (H.garage) {
    const gx = R - 5;
    wbox(b, fr, gx - 4.4, front - 0.05, gx + 4.4, front + 0.06, y0, 4.3, 0x111111);
    for (let i = 0; i < 6; i++) wbox(b, fr, gx - 4.4 + i * 1.5, front + 0.06, gx - 3.65 + i * 1.5, front + 0.08, 4.3, 4.6, i % 2 ? 0x111111 : 0xffc107);
    wbox(b, fr, gx + 2.8, front + 0.08, gx + 4.2, front + 0.15, 4.7, 6.1, 0x8f5cff, F.EMIT);
    wbox(b, fr, gx + 3.2, front + 0.16, gx + 3.45, front + 0.18, 4.9, 5.9, 0xffffff, F.EMIT);
    wbox(b, fr, gx + 3.2, front + 0.16, gx + 3.9, front + 0.18, 5.6, 5.9, 0xffffff, F.EMIT);
    wbox(b, fr, gx + 3.65, front + 0.16, gx + 3.9, front + 0.18, 5.25, 5.9, 0xffffff, F.EMIT);
    wbox(b, fr, gx + 3.2, front + 0.16, gx + 3.9, front + 0.18, 5.25, 5.45, 0xffffff, F.EMIT);
  }
  // ----- the lobby inside (inward geometry)
  const lz0 = front - LD;
  wtop(b, fr, L + 0.3, lz0, R - 0.3, front - 0.2, y0 + 0.02, high ? 0xe9e4da : 0xcfc8bb);
  if (high) for (let lx = L + 1; lx < R - 1; lx += 4) for (let lz = lz0 + 1; lz < front - 1; lz += 4) if (((lx + lz) | 0) % 8 === 0) wtop(d, fr, lx, lz, lx + 2, lz + 2, y0 + 0.03, 0x2a2a30);
  wbox(b, fr, L + 0.3, lz0, R - 0.3, front - 0.2, LOBBY_H + y0, LOBBY_H + y0 + 0.2, high ? 0xf4efe6 : 0xe6e2da, 255, { bottom: true, top: false });
  if (H.office) { // one big elevator with a real opening: the doors slide (offices.js), the cab is behind
    wbox(b, fr, L + 0.3, lz0 - 0.4, -1.05, lz0, y0, LOBBY_H + y0, 0x2b2f36); wbox(b, fr, 1.05, lz0 - 0.4, R - 0.3, lz0, y0, LOBBY_H + y0, 0x2b2f36);
    wbox(b, fr, -1.05, lz0 - 0.4, 1.05, lz0, 2.95 + y0, LOBBY_H + y0, 0x2b2f36);
    officeCab(b, fr, 0, lz0 - 0.4, y0, H);
    wbox(b, fr, -1.25, lz0, 1.25, lz0 + 0.06, 2.95 + y0, 3.15 + y0, 0xc9a75a, F.METAL);              // gold frame
    for (const s of [-1, 1]) wbox(b, fr, s * 1.05 - 0.1, lz0, s * 1.05 + 0.1, lz0 + 0.06, y0, 3.15 + y0, 0xc9a75a, F.METAL);
    wbox(b, fr, 1.4, lz0, 1.62, lz0 + 0.07, 1.15, 1.6, 0x1c1c22); wbox(b, fr, 1.46, lz0 + 0.07, 1.56, lz0 + 0.09, 1.3, 1.42, 0xffd23f, F.EMIT); // call button
    wbox(b, fr, -0.45, lz0, 0.45, lz0 + 0.06, 3.3 + y0, 3.65 + y0, 0x050505); wbox(b, fr, -0.35, lz0 + 0.06, 0.35, lz0 + 0.07, 3.36 + y0, 3.58 + y0, 0xff5a2a, F.EMIT);
  } else wbox(b, fr, L + 0.3, lz0 - 0.4, R - 0.3, lz0, y0, LOBBY_H + y0, high ? 0x3a3f46 : 0xb8b2a6);       // back wall
  wbox(b, fr, L, lz0, L + 0.3, front, y0, LOBBY_H + y0, high ? 0xd9d2c4 : 0xc9c4b8);                   // side walls
  wbox(b, fr, R - 0.3, lz0, R, front, y0, LOBBY_H + y0, high ? 0xd9d2c4 : 0xc9c4b8);
  // elevators on the back wall
  for (const ex of H.office ? [] : [-1.6, 1.6]) {
    wbox(b, fr, ex - 0.9, lz0, ex + 0.9, lz0 + 0.08, y0, 2.9, 0xb9c0c7, F.METAL);
    wbox(b, fr, ex - 0.03, lz0 + 0.08, ex + 0.03, lz0 + 0.1, y0, 2.9, 0x6a6f74);
    wbox(b, fr, ex - 0.3, lz0 + 0.08, ex + 0.3, lz0 + 0.1, 3.1, 3.4, 0xff5a2a, F.EMIT);
  }
  if (!H.office) wbox(b, fr, 3.0, lz0 + 0.08, 3.3, lz0 + 0.1, 1.2, 1.6, 0xffd23f, F.EMIT);
  // concierge desk + art + seating + chandelier + mailboxes
  const dx = L + 4;
  wbox(b, fr, dx - 1.8, lz0 + 3, dx + 1.8, lz0 + 3.9, y0, 1.1, high ? 0x1c1c22 : 0x8a5a3a);
  wbox(b, fr, dx - 1.9, lz0 + 2.95, dx + 1.9, lz0 + 3.95, 1.1, 1.18, high ? 0xc9a75a : 0xeeeeee, high ? F.METAL : 255);
  wbox(d, fr, dx - 0.4, lz0 + 3.3, dx + 0.1, lz0 + 3.6, 1.18, 1.5, 0x111111); wbox(d, fr, dx - 0.35, lz0 + 3.31, dx + 0.05, lz0 + 3.32, 1.22, 1.46, 0x3aa0ff, F.EMIT);
  wbox(d, fr, R - 6, lz0 + 0.42, R - 2, lz0 + 0.45, 1.4, 3.6, [0xff5fa2, 0x29f0ff, 0xffd23f][H.id.length % 3], F.EMIT);
  for (const lz of [front - 6, front - 3.2]) { wbox(d, fr, R - 4.5, lz, R - 1.2, lz + 1.1, y0, 0.55, high ? 0x2b2b33 : 0x6a4a3a); wbox(d, fr, R - 4.5, lz + 0.9, R - 1.2, lz + 1.1, 0.55, 1.0, high ? 0x2b2b33 : 0x6a4a3a); }
  wbox(d, fr, R - 3.6, front - 4.6, R - 2.1, front - 3.8, y0, 0.45, 0xffffff);
  for (const lx of [L + 1, R - 1]) { wbox(d, fr, lx - 0.45, front - 1.4, lx + 0.45, front - 0.5, y0, 0.7, 0x3a3f46); wbox(d, fr, lx - 0.5, front - 1.45, lx + 0.5, front - 0.45, 0.7, 2.2, 0x2f7d36); }
  wbox(d, fr, -1.2, (lz0 + front) / 2 - 1.2, 1.2, (lz0 + front) / 2 + 1.2, LOBBY_H - 1.2, LOBBY_H - 0.2, 0xfff2cc, F.EMIT);
  if (!high) for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) wbox(d, fr, L + 0.3, lz0 + 6 + i * 0.7, L + 0.36, lz0 + 6.6 + i * 0.7, 1 + j * 0.5, 1.4 + j * 0.5, 0x9aa0a6, F.METAL);
  // ----- colliders: hollow shell (so you can walk into the lobby; at height they're the outer walls)
  const hh = h + 3;
  wcol(city, fr, L, back, R, back + 0.6, -5, hh);
  wcol(city, fr, L, back, L + 0.6, front, -5, hh);
  wcol(city, fr, R - 0.6, back, R, front, -5, hh);
  wcol(city, fr, L, front - 0.6, -2.3, front, -5, hh);
  wcol(city, fr, 2.3, front - 0.6, R, front, -5, hh);
  wcol(city, fr, -2.3, front - 0.6, 2.3, front, 4.2, hh);
  wcol(city, fr, L, lz0 - 0.4, R, lz0, -5, LOBBY_H + 0.2);      // lobby back wall (the core behind is solid)
  wcol(city, fr, L, back, R, lz0 - 0.4, -5, LOBBY_H + 0.1);     // the building core at street level
  wcol(city, fr, L, lz0, R, front, LOBBY_H + 0.15, LOBBY_H + 0.45); // lobby ceiling (camera)
  wcol(city, fr, dx - 1.8, lz0 + 3, dx + 1.8, lz0 + 3.9, -1, 1.2);
  if (H.roof !== 'pool') wcol(city, fr, L, back, R, front, h - 0.45, h); // the roof slab: helicopters land on it (not over a rooftop pool you swim in)
  // fancy rooftops
  if (H.roof) buildRooftop(city, H, d, fr);
  H.lobby = { lz0, front, deskL: dx, elevZ: lz0 + 1.2 };
}

function buildRooftop(city, H, d, fr) {
  const W = H.W, D = H.D, y = H.h, L = -W / 2, R = W / 2, back = -D / 2, front = D / 2;
  if (H.roof === 'helipad') return buildHelipad(city, H, d, fr);
  // decking, elevator kiosk, string lights
  wtop(d, fr, L + 1, back + 1, R - 1, front - 1, y + 0.03, 0x8a6a48);
  wbox(d, fr, -2.4, back + 0.5, 2.4, back + 4.2, y, y + 3.2, 0x2b2f36);
  wbox(d, fr, -1, back + 4.2, 1, back + 4.25, y, y + 2.5, 0xb9c0c7, F.METAL);
  wbox(d, fr, -2.6, back + 0.3, 2.6, back + 4.4, y + 3.2, y + 3.4, 0xffffff);
  wcol(city, fr, -2.4, back + 0.5, 2.4, back + 4.2, y - 0.5, y + 3.3);
  for (let lx = L + 2; lx < R - 1; lx += 2.2) for (const lz of [back + 0.6, front - 0.6]) wbox(d, fr, lx - 0.1, lz - 0.1, lx + 0.1, lz + 0.1, y + 2.6, y + 2.8, 0xffe7a8, F.EMIT);
  if (H.roof === 'pool') {
    const px0 = L + 3, px1 = R - 3, pz0 = back + 7, pz1 = Math.min(front - 7, back + 7 + 14);
    wbox(d, fr, px0 - 0.4, pz0 - 0.4, px1 + 0.4, pz1 + 0.4, y, y + 0.35, 0xf2f2f2);
    wbox(d, fr, px0, pz0, px1, pz1, y + 0.05, y + 0.3, 0x2ec8e8, F.EMIT, { bottom: false });
    for (let lx = px0 + 1; lx < px1 - 1; lx += 3) { wbox(d, fr, lx, pz1 + 1.2, lx + 1, pz1 + 3.2, y, y + 0.4, 0xffffff); wbox(d, fr, lx, pz1 + 2.7, lx + 1, pz1 + 3.2, y + 0.4, y + 0.8, 0xffffff); }
    const [a, b2] = poiToWorld(fr, px0, pz0), [c, e] = poiToWorld(fr, px1, pz1);
    H.pool = { x0: Math.min(a, c), x1: Math.max(a, c), z0: Math.min(b2, e), z1: Math.max(b2, e), y: y - 1.1 };
  }
  // the bar (every rooftop has one)
  const bz = front - 4;
  wbox(d, fr, L + 2, bz, L + 9, bz + 1, y, y + 1.1, 0x1c1c22);
  wbox(d, fr, L + 1.95, bz - 0.05, L + 9.05, bz + 1.05, y + 1.1, y + 1.18, 0xc9a75a, F.METAL);
  wbox(d, fr, L + 2, bz + 2.6, L + 9, bz + 3, y, y + 2.4, 0x2b2b33);
  for (let i = 0; i < 10; i++) wbox(d, fr, L + 2.3 + i * 0.65, bz + 2.5, L + 2.5 + i * 0.65, bz + 2.6, y + 1.3 + (i % 3) * 0.35, y + 1.6 + (i % 3) * 0.35, [0x3dff8b, 0xffd23f, 0xff5fa2, 0x29f0ff][i % 4], F.EMIT);
  for (let i = 0; i < 4; i++) wbox(d, fr, L + 2.6 + i * 1.7, bz - 1.0, L + 3.1 + i * 1.7, bz - 0.5, y, y + 0.8, 0xc9a75a, F.METAL);
  wcol(city, fr, L + 2, bz, L + 9, bz + 1, y - 0.5, y + 1.15);
  H.bar = poiToWorld(fr, L + 5.5, bz - 1.2);
  H.roofElev = poiToWorld(fr, 0, back + 5.2);
}

// the office roof: a lit pad with the H, an elevator kiosk, a windsock
function buildHelipad(city, H, d, fr) {
  const W = H.W, D = H.D, y = H.h, L = -W / 2, R = W / 2, back = -D / 2, front = D / 2;
  wtop(d, fr, L + 0.6, back + 0.6, R - 0.6, front - 0.6, y + 0.02, 0x4a4d52);
  const pz = (back + 5 + front) / 2, r = Math.min(W, D - 5) / 2 - 2.2;
  for (let i = 0; i < 24; i++) { // the circle (a ring of segments) + edge lights
    const a0 = i / 24 * Math.PI * 2, a1 = (i + 1) / 24 * Math.PI * 2;
    const p = (a, rr) => poiToWorld(fr, Math.cos(a) * rr, pz + Math.sin(a) * rr);
    const [ax, az] = p(a0, r), [bx, bz] = p(a1, r), [cx, cz] = p(a1, r - 0.6), [ex, ez] = p(a0, r - 0.6);
    d.quad([ax, y + 0.05, az], [bx, y + 0.05, bz], [cx, y + 0.05, cz], [ex, y + 0.05, ez], 0xffd23f);
    if (i % 3 === 0) { const [lx, lz] = poiToWorld(fr, Math.cos(a0) * (r + 0.5), pz + Math.sin(a0) * (r + 0.5)); d.boxMM(lx - 0.15, y, lz - 0.15, lx + 0.15, y + 0.22, lz + 0.15, 0x3dff8b, F.EMIT); }
  }
  // the H
  wbox(d, fr, -2.4, pz - 3, -1.5, pz + 3, y + 0.02, y + 0.06, 0xffffff); wbox(d, fr, 1.5, pz - 3, 2.4, pz + 3, y + 0.02, y + 0.06, 0xffffff); wbox(d, fr, -1.5, pz - 0.45, 1.5, pz + 0.45, y + 0.02, y + 0.06, 0xffffff);
  // elevator kiosk at the back
  wbox(d, fr, -2.4, back + 0.5, 2.4, back + 4.2, y, y + 3.2, 0x2b2f36);
  wbox(d, fr, -1, back + 4.2, 1, back + 4.25, y, y + 2.5, 0xb9c0c7, F.METAL);
  wbox(d, fr, -2.6, back + 0.3, 2.6, back + 4.4, y + 3.2, y + 3.4, 0xffffff);
  wbox(d, fr, -0.8, back + 4.25, 0.8, back + 4.3, y + 2.6, y + 3.0, 0xff5a2a, F.EMIT);
  wcol(city, fr, -2.4, back + 0.5, 2.4, back + 4.2, y - 0.5, y + 3.3);
  // windsock on a pole in the corner
  wbox(d, fr, R - 1.6, front - 1.6, R - 1.45, front - 1.45, y, y + 4.2, 0xdedad2, F.METAL);
  wbox(d, fr, R - 3.2, front - 1.65, R - 1.5, front - 1.4, y + 3.6, y + 4.1, 0xff7b3a);
  H.pad = poiToWorld(fr, 0, pz); H.padYaw = H.yaw + Math.PI;
  H.roofElev = poiToWorld(fr, 0, back + 5.2);
}
// the office elevator cab behind the lobby opening (back wall at lz0b): a lit box, mirror, rail, buttons
function officeCab(b, fr, cx, lz0b, y0, H) {
  const z1 = lz0b, z0 = lz0b - 2.3;
  wbox(b, fr, cx - 1.15, z0, cx + 1.15, z1, y0 - 0.05, y0 + 0.01, 0x3a2a22);
  wbox(b, fr, cx - 1.3, z0 - 0.15, cx + 1.3, z0, y0, y0 + 3.0, 0xc8c2b6); wbox(b, fr, cx - 1.3, z0, cx - 1.15, z1, y0, y0 + 3.0, 0xc8c2b6); wbox(b, fr, cx + 1.15, z0, cx + 1.3, z1, y0, y0 + 3.0, 0xc8c2b6);
  wbox(b, fr, cx - 1.15, z0, cx + 1.15, z1, y0 + 2.95, y0 + 3.0, 0xfff6e0, F.EMIT, { bottom: true });
  wbox(b, fr, cx - 0.9, z0, cx + 0.9, z0 + 0.03, y0 + 0.9, y0 + 2.4, 0xd8dde3, F.METAL);
  wbox(b, fr, cx - 1.1, z0 + 0.05, cx + 1.1, z0 + 0.1, y0 + 0.92, y0 + 0.97, 0xc9a75a, F.METAL);
  wbox(b, fr, cx + 1.06, z1 - 0.9, cx + 1.15, z1 - 0.5, y0 + 1.1, y0 + 1.6, 0x29f0ff, F.EMIT);
  void H;
}

export function buildCasinoExterior(city, p) {
  // big flamingo-pink casino. The gaming floor is closed; the lobby is open and the elevator goes down to UNDR.
  const fr = { cx: p.cx, cz: p.cz, yaw: p.yaw }, W = p.W, D = p.D, y0 = 0.15, H = 24, LD = 12;
  const b = city.B(p.cx, p.cz), d = city.D(p.cx, p.cz);
  const L = -W / 2, R = W / 2, front = D / 2, back = -D / 2;
  wquad(b, fr, R, back, L, back, y0, H, 0xffb3c7, 255); wquad(b, fr, L, back, L, front, y0, H, 0xffb3c7, 255);
  wquad(b, fr, R, front, R, back, y0, H, 0xffb3c7, 255); wquad(b, fr, L, front, R, front, 8 + y0, H, 0xffb3c7, F.WIN);
  wtop(b, fr, L, back, R, front, H, 0x6b6e73);
  // grand front: gold columns, glass, marquee sign + bulbs, red carpet
  wbox(b, fr, L + 0.5, front - 0.2, -3, front, y0, 8 + y0, 0x3a1f2e, F.EMIT); wbox(b, fr, 3, front - 0.2, R - 0.5, front, y0, 8 + y0, 0x3a1f2e, F.EMIT);
  wbox(b, fr, -3, front - 0.2, 3, front, 4.6, 8 + y0, 0xc9a75a, F.METAL);
  for (let i = 0; i < 8; i++) { const lx = L + 3 + i * (W - 6) / 7; wbox(b, fr, lx - 0.5, front, lx + 0.5, front + 1, y0, 9, 0xe8c76a, F.METAL); }
  wbox(b, fr, L + 1, front, R - 1, front + 2, 9, 10.2, 0xffffff);
  wbox(b, fr, -14, front + 1.9, 14, front + 2.1, 10.4, 15.5, 0x18080f);
  for (let i = 0; i < 36; i++) { const lx = -13.6 + i * 0.78; wbox(b, fr, lx - 0.1, front + 2.1, lx + 0.1, front + 2.2, 10.5, 10.7, 0xffe7a8, F.EMIT); wbox(b, fr, lx - 0.1, front + 2.1, lx + 0.1, front + 2.2, 15.2, 15.4, 0xffe7a8, F.EMIT); }
  wtop(d, fr, -2.2, front, 2.2, front + 9, y0 + 0.03, 0xb0101f);
  for (const lx of [-9, 9]) { wbox(d, fr, lx - 2.6, front + 4, lx + 2.6, front + 9, y0, 0.7, 0xf2f2f2); wbox(d, fr, lx - 2.3, front + 4.3, lx + 2.3, front + 8.7, 0.3, 0.68, 0x2ec8e8, F.EMIT); }
  // lobby
  const lz0 = front - LD;
  wtop(b, fr, L + 0.3, lz0, R - 0.3, front - 0.2, y0 + 0.02, 0x2a1820);
  for (let lx = L + 2; lx < R - 2; lx += 3) wtop(d, fr, lx, lz0 + 1, lx + 1.5, front - 1, y0 + 0.03, 0x4a2030);
  wbox(b, fr, L + 0.3, lz0, R - 0.3, front - 0.2, 8 + y0, 8.3 + y0, 0x2b1520, 255, { bottom: true, top: false });
  wbox(b, fr, L + 0.3, lz0 - 0.4, -6, lz0, y0, 8 + y0, 0x3a1f2e); wbox(b, fr, 6, lz0 - 0.4, R - 0.3, lz0, y0, 8 + y0, 0x3a1f2e);
  wbox(b, fr, -6, lz0 - 0.4, 6, lz0, 5.2, 8 + y0, 0x3a1f2e);
  wbox(b, fr, L, lz0, L + 0.3, front, y0, 8 + y0, 0x3a1f2e); wbox(b, fr, R - 0.3, lz0, R, front, y0, 8 + y0, 0x3a1f2e);
  // the casino is open: a gold arch into the gaming floor
  for (const lx of [-6.4, 6]) wbox(b, fr, lx, lz0 - 0.5, lx + 0.4, lz0 + 0.1, y0, 5.4, 0xc9a75a, F.METAL);
  wbox(b, fr, -6.4, lz0 - 0.5, 6.4, lz0 + 0.1, 5.0, 5.4, 0xc9a75a, F.METAL);
  wbox(b, fr, -4, lz0 + 0.12, 4, lz0 + 0.16, 5.5, 6.3, 0xff2fa0, F.EMIT);
  buildGamingFloor(city, p, fr, b, d, L, R, back, lz0, y0);
  // UNDR elevator on the right with a neon arrow
  const ex = R - 4;
  wbox(b, fr, ex - 1, lz0, ex + 1, lz0 + 0.08, y0, 3, 0x111111);
  wbox(b, fr, ex - 1.2, lz0 + 0.08, ex + 1.2, lz0 + 0.12, 3.2, 3.9, 0x29f0ff, F.EMIT);
  wbox(b, fr, ex - 0.15, lz0 + 0.08, ex + 0.15, lz0 + 0.12, 4.0, 5.2, 0xff2fa0, F.EMIT);
  // chandeliers
  for (const lx of [-10, 0, 10]) wbox(d, fr, lx - 1.5, (lz0 + front) / 2 - 1.5, lx + 1.5, (lz0 + front) / 2 + 1.5, 6.4, 7.6, 0xfff2cc, F.EMIT);
  // colliders
  wcol(city, fr, L, back, R, back + 0.6, -5, H + 2); wcol(city, fr, L, back, L + 0.6, front, -5, H + 2); wcol(city, fr, R - 0.6, back, R, front, -5, H + 2);
  wcol(city, fr, L, front - 0.6, -2.4, front, -5, H + 2); wcol(city, fr, 2.4, front - 0.6, R, front, -5, H + 2); wcol(city, fr, -2.4, front - 0.6, 2.4, front, 4.6, H + 2);
  wcol(city, fr, L, lz0 - 0.5, -6, lz0, -5, 8.4); wcol(city, fr, 6, lz0 - 0.5, R, lz0, -5, 8.4); wcol(city, fr, -6, lz0 - 0.5, 6, lz0, 5.0, 8.4);
  wcol(city, fr, L, back, R, front, 8.15, 8.5);
  for (let i = 0; i < 8; i++) { const lx = L + 3 + i * (W - 6) / 7; wcol(city, fr, lx - 0.5, front, lx + 0.5, front + 1, -1, 9); }
  p.elev = poiToWorld(fr, ex, lz0 + 1.3);
  // the parking elevator (down to P1) next to UNDR's
  const px2 = R - 9;
  wbox(b, fr, px2 - 1, lz0, px2 + 1, lz0 + 0.08, y0, 3, 0x2a2a30);
  wbox(b, fr, px2 - 1.2, lz0 + 0.08, px2 + 1.2, lz0 + 0.12, 3.2, 3.9, 0x1d6fd8, F.EMIT);
  p.parkElev = poiToWorld(fr, px2, lz0 + 1.3);
  // the garage entrance: a ramp down between the two right-hand columns, PARKING over it
  const gx0 = 17.2, gx1 = 22.2;
  wbox(b, fr, gx0, front, gx1, front + 0.06, y0, 3.7, 0x07070a);
  for (let k = 0; k < 5; k++) wbox(d, fr, gx0 + 0.2, front + 0.07, gx1 - 0.2, front + 0.09, 0.3 + k * 0.5, 0.42 + k * 0.5, 0x15161a);
  for (let k = 0; k < 9; k++) wbox(b, fr, gx0 + k * 0.555, front + 0.06, gx0 + k * 0.555 + 0.555, front + 0.12, 3.7, 4.1, k % 2 ? 0x111111 : 0xffd23f, F.EMIT);
  wbox(b, fr, gx0 + 0.6, front + 0.06, gx1 - 0.6, front + 0.14, 4.25, 5.0, 0x1d6fd8, F.EMIT);
  { const [sx, sz] = poiToWorld(fr, (gx0 + gx1) / 2, front + 0.16); const px = textPx('PARKING', gx1 - gx0 - 1.6, 0.6); b.push(new THREE.Matrix4().makeTranslation(sx, 0, sz).multiply(new THREE.Matrix4().makeRotationY(fr.yaw))); text(b, 'PARKING', 0, 4.25 + (0.75 - px * 5) / 2, 0, px, 0xffffff, F.EMIT); b.pop(); }
  for (const k of [0, 1, 2]) wtop(d, fr, (gx0 + gx1) / 2 - 0.25, front + 2 + k * 2.2, (gx0 + gx1) / 2 + 0.25, front + 3.2 + k * 2.2, y0 + 0.03, 0xf2f2f2);
  p.garageGate = { a: poiToWorld(fr, gx0, front), b: poiToWorld(fr, gx1, front + 5), out: poiToWorld(fr, (gx0 + gx1) / 2, front + 7), yaw: p.yaw };
  p.lights = []; for (const lx of [-10, 0, 10]) { const [x, z] = poiToWorld(fr, lx, (lz0 + front) / 2); p.lights.push(x, 6, z); }
  p.lobbyRect = (() => { const [a, b2] = poiToWorld(fr, L, lz0), [c, e] = poiToWorld(fr, R, front); return { x0: Math.min(a, c), x1: Math.max(a, c), z0: Math.min(b2, e), z1: Math.max(b2, e) }; })();
}

// the Flamingo Casino gaming floor: slots, roulette, blackjack, poker, horse racing, the Lucky Wheel, a bar
function buildGamingFloor(city, p, fr, b, d, L, R, back, lz0, y0) {
  const z0 = back + 0.6, z1 = lz0 - 0.5, H = 8;
  wtop(b, fr, L + 0.6, z0, R - 0.6, z1, y0 + 0.02, 0x5a0f1f);
  for (let lx = L + 2; lx < R - 2; lx += 3) for (let lz = z0 + 1.5; lz < z1 - 1; lz += 3) wtop(d, fr, lx - 0.25, lz - 0.25, lx + 0.25, lz + 0.25, y0 + 0.03, 0xc9a75a, F.METAL);
  wbox(b, fr, L + 0.3, z0 - 0.3, R - 0.3, z1, H + y0, H + 0.3 + y0, 0x2b1520, 255, { bottom: true, top: false });
  // the inside faces of the outer walls. The shell is one-sided quads facing the street, so from the gaming floor
  // you could see straight through the sides and the back of the building
  wbox(b, fr, L + 0.3, z0 - 0.3, L + 0.6, lz0, y0, H + 0.3 + y0, 0x3a1f2e);
  wbox(b, fr, R - 0.6, z0 - 0.3, R - 0.3, lz0, y0, H + 0.3 + y0, 0x3a1f2e);
  wbox(b, fr, L + 0.3, z0 - 0.3, R - 0.3, z0, y0, H + 0.3 + y0, 0x3a1f2e);
  const lights = [], games = [];
  for (const lx of [-16, -4, 8, 18]) for (const lz of [-12, -3]) { wbox(d, fr, lx - 1.6, lz - 1.6, lx + 1.6, lz + 1.6, H - 1.6, H - 0.6, 0xfff2cc, F.EMIT); const [x, z] = poiToWorld(fr, lx, lz); lights.push(x, H - 1.5, z); }
  for (const [lx, lz] of [[-9, -6], [9, -6], [-9, -14], [9, -14]]) { wbox(b, fr, lx - 0.6, lz - 0.6, lx + 0.6, lz + 0.6, y0, H, 0x3a1f2e); wbox(d, fr, lx - 0.7, lz - 0.7, lx + 0.7, lz + 0.7, y0, 0.5, 0xc9a75a, F.METAL); wbox(d, fr, lx - 0.7, lz - 0.7, lx + 0.7, lz + 0.7, H - 0.6, H, 0xc9a75a, F.METAL); wcol(city, fr, lx - 0.6, lz - 0.6, lx + 0.6, lz + 0.6, -1, H); }
  const G_ = (type, lx, lz, yawOff, extra) => { const [x, z] = poiToWorld(fr, lx, lz); games.push(Object.assign({ type, x, z, yaw: fr.yaw + (yawOff || 0) }, extra || {})); };
  // slot machine rows (left), facing the arch
  for (const lz of [-15, -9, -3]) {
    for (let i = 0; i < 6; i++) {
      const lx = L + 2.2 + i * 2.1, col = [0x6a1a8a, 0xb0101f, 0x1a4a8a][((lz + 15) / 6) % 3 | 0];
      wbox(b, fr, lx - 0.55, lz - 0.45, lx + 0.55, lz + 0.35, y0, 1.85, col);
      wbox(b, fr, lx - 0.42, lz + 0.35, lx + 0.42, lz + 0.37, 0.95, 1.55, 0x29f0ff, F.EMIT);
      wbox(b, fr, lx - 0.55, lz - 0.45, lx + 0.55, lz + 0.35, 1.85, 2.15, 0xffd23f, F.EMIT);
      wbox(d, fr, lx + 0.5, lz + 0.25, lx + 0.56, lz + 0.31, 1.1, 1.7, 0xc0c0c0, F.METAL);
      wbox(d, fr, lx - 0.25, lz + 0.8, lx + 0.25, lz + 1.2, y0, 0.6, 0x2a2a30);
      G_('slots', lx, lz + 1.1, Math.PI, { seat: poiToWorld(fr, lx, lz + 1.0) });
    }
    wcol(city, fr, L + 1.5, lz - 0.45, L + 2.2 + 5 * 2.1 + 0.6, lz + 0.35, -1, 2.2);
  }
  // roulette (2), blackjack (2): green felt, gold rails
  const table = (lx, lz, w, dpt, felt) => { wbox(b, fr, lx - w / 2, lz - dpt / 2, lx + w / 2, lz + dpt / 2, y0, 0.85, 0x3a1f12); wbox(b, fr, lx - w / 2 - 0.1, lz - dpt / 2 - 0.1, lx + w / 2 + 0.1, lz + dpt / 2 + 0.1, 0.85, 0.92, 0xc9a75a, F.METAL); wbox(b, fr, lx - w / 2 + 0.05, lz - dpt / 2 + 0.05, lx + w / 2 - 0.05, lz + dpt / 2 - 0.05, 0.92, 0.94, felt); wcol(city, fr, lx - w / 2 - 0.1, lz - dpt / 2 - 0.1, lx + w / 2 + 0.1, lz + dpt / 2 + 0.1, -1, 0.95); };
  for (const lx of [-3, 5]) {
    table(lx, -12, 4, 2.2, 0x0f6a3a);
    d.cyl(...(() => { const [x, z] = poiToWorld(fr, lx - 1.3, -12); return [x, 0.94, z]; })(), 0.55, 0.12, 16, 0x5a2a12);
    d.cyl(...(() => { const [x, z] = poiToWorld(fr, lx - 1.3, -12); return [x, 1.0, z]; })(), 0.4, 0.04, 16, 0xc9a75a, F.METAL);
    G_('roulette', lx + 0.6, -10.2, 0, { dealer: poiToWorld(fr, lx, -13.6) });
    table(lx, -2, 3.2, 1.6, 0x0f6a3a);
    G_('blackjack', lx, -0.6, 0, { dealer: poiToWorld(fr, lx, -3.4) });
  }
  // poker
  table(14, -6, 4, 2.2, 0x14529a);
  for (const [ox, oz] of [[-1.4, 1.6], [0, 1.7], [1.4, 1.6], [-2.4, 0], [2.4, 0]]) wbox(d, fr, 14 + ox - 0.25, -6 + oz - 0.25, 14 + ox + 0.25, -6 + oz + 0.25, y0, 0.6, 0x2a1a12);
  G_('poker', 14, -3.9, 0, { dealer: poiToWorld(fr, 14, -7.8), seats: [poiToWorld(fr, 12.6, -4.4), poiToWorld(fr, 15.4, -4.4)] });
  // horse racing: the big screen + betting kiosks
  wbox(b, fr, -7, back + 0.6, 9, back + 0.8, 2.4, 7.4, 0x111111);
  for (let i = 0; i < 4; i++) { const lx = -4 + i * 4; wbox(b, fr, lx - 0.4, -15.4, lx + 0.4, -15.0, y0, 1.3, 0x2a2a30); wbox(b, fr, lx - 0.35, -15.0, lx + 0.35, -14.98, 0.9, 1.25, 0x3dff8b, F.EMIT); wcol(city, fr, lx - 0.4, -15.4, lx + 0.4, -15.0, -1, 1.3); G_('horses', lx, -14.2, 0); }
  // the Lucky Wheel stage
  wbox(b, fr, 17, -16.5, 23, -12.5, y0, 0.45, 0x3a1f2e); wbox(d, fr, 16.9, -12.6, 23.1, -12.4, 0.45, 0.55, 0xffd23f, F.EMIT);
  wcol(city, fr, 17, -16.5, 23, -12.5, -1, 0.5);
  G_('wheel', 20, -11.4, 0);
  // the Flamingo Bar
  wbox(b, fr, 17, 0.4, 24, 1.4, y0, 1.15, 0x1c1c22); wbox(b, fr, 16.95, 0.35, 24.05, 1.45, 1.15, 1.22, 0xff2fa0, F.EMIT);
  wbox(b, fr, 17, -1.6, 24, -1.2, y0, 3.2, 0x2a1820); for (let i = 0; i < 10; i++) wbox(d, fr, 17.3 + i * 0.65, -1.2, 17.5 + i * 0.65, -1.1, 1.4 + (i % 3) * 0.5, 1.75 + (i % 3) * 0.5, [0x3dff8b, 0xffd23f, 0xff5fa2, 0x29f0ff][i % 4], F.EMIT);
  wcol(city, fr, 17, 0.4, 24, 1.4, -1, 1.2);
  G_('bar', 20.5, 2.4, 0, { dealer: poiToWorld(fr, 20.5, -0.4) });
  // STAFF ONLY: the back door to the staff & security floor (the Loud way into the vault)
  wbox(b, fr, -23, back + 0.6, -21, back + 0.66, y0, 2.4, 0x5a5f66, F.METAL);
  wbox(b, fr, -23.2, back + 0.66, -20.8, back + 0.7, 2.5, 3.0, 0xb0101f, F.EMIT);
  p.staffDoor = poiToWorld(fr, -22, back + 1.6);
  p.games = games;
  p.wheelAt = poiToWorld(fr, 20, -15.2); p.screenAt = poiToWorld(fr, 1, back + 0.82);
  p.lights = (p.lights || []).concat(lights);
  const [a1, a2] = poiToWorld(fr, L, back), [c1, c2] = poiToWorld(fr, R, p.D / 2);
  p.floorRect = { x0: Math.min(a1, c1), x1: Math.max(a1, c1), z0: Math.min(a2, c2), z1: Math.max(a2, c2) };
}

// ================================================================= RUNTIME
const SIZE_NAME = { S: 'Studio', M: '1 bedroom', L: '2 bedrooms', XL: 'Penthouse' };
const GLASS_MAT = () => new THREE.MeshBasicMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide });

export class Homes {
  constructor(scene) {
    this.scene = scene;
    this.homes = G.map.homes;
    this.casino = G.map.poi('casino');
    this.floors = {};          // key -> built floor {mesh, glass, colliders, spots, lights}
    this.at = null;            // { home, key, floor }  where we are above street level
    this.club = null;
    this.dj = null;            // youtube id playing in UNDR
    this.signs();
    const yb = document.getElementById('ytclose');
    if (yb) yb.addEventListener('click', () => this.stopDJ(true));
    bus.on('playerWasted', () => this.leaveAll());
    bus.on('playerBusted', () => this.leaveAll());
  }

  owned(unitId) { return G.save.data.homes.owned.includes(unitId); }
  ownsIn(H) { return H.office ? !!(G.save.data.office && G.save.data.office.id === H.id) : H.units.some((u) => this.owned(u.id)); }
  member(H) { return G.save.data.homes.gyms.includes(H.id); }

  // building name signs on the canopies (canvas textures)
  signs() {
    for (const H of this.homes) {
      if (H.tier !== 'high') continue;
      const c = document.createElement('canvas'); c.width = 512; c.height = 64;
      const x = c.getContext('2d');
      x.fillStyle = '#111'; x.fillRect(0, 0, 512, 64);
      x.fillStyle = '#ffd27a'; x.font = 'bold 34px Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(H.name.toUpperCase(), 256, 34);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 0.95), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c) }));
      const [wx, wz] = poiToWorld(frameOf(H), 0, H.D / 2 + 4.52);
      m.position.set(wx, 4.55, wz); m.rotation.y = H.yaw;
      this.scene.add(m);
    }
    if (this.casino) {
      const p = this.casino;
      const c = document.createElement('canvas'); c.width = 1024; c.height = 192;
      const x = c.getContext('2d');
      x.fillStyle = '#18080f'; x.fillRect(0, 0, 1024, 192);
      x.shadowColor = '#ff2fa0'; x.shadowBlur = 30; x.fillStyle = '#ff7ac8'; x.font = 'italic 900 96px Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText('FLAMINGO CASINO', 512, 86);
      x.shadowBlur = 0; x.fillStyle = '#ffd27a'; x.font = 'bold 30px Arial'; x.fillText('GRAND OPENING SOON  ·  UNDR CLUB OPEN BELOW', 512, 160);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(27.6, 5.0), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c) }));
      const [wx, wz] = poiToWorld({ cx: p.cx, cz: p.cz, yaw: p.yaw }, 0, p.D / 2 + 2.12);
      m.position.set(wx, 12.95, wz); m.rotation.y = p.yaw;
      this.scene.add(m);
    }
  }

  // ------------------------------------------------------------ per frame
  update(dt) {
    const P = G.player, pc = P.char;
    if (P.state !== 'alive' || P.trans || G.garage.interior) return;
    if (this.club && P.interior === this.club) return this.updateClub(dt);
    if (this.at) return this.updateUpstairs(dt);
    if (pc.vehicle) return;
    // street level: lobby desks + lobby elevators
    for (const H of this.homes) {
      if (H.office || H.eqx || H.tores) continue; // offices.js / equalix.js run those lobbies (Tores Tower has none)
      if (Math.abs(pc.x - H.cx) > H.W + 10 || Math.abs(pc.z - H.cz) > H.D + 10 || !H.lobby) continue;
      const fr = frameOf(H);
      const [dx, dz] = poiToWorld(fr, H.lobby.deskL, H.lobby.lz0 + 5.0);
      if (dist(dx, dz, pc.x, pc.z) < 2.6) G.places.setPrompt(`${H.name} — residences${H.gym ? ' & gym' : ''}`, () => this.openRealty(H));
      const [ex, ez] = poiToWorld(fr, 0, H.lobby.elevZ);
      if (dist(ex, ez, pc.x, pc.z) < 3) G.places.setPrompt('Elevator', () => this.openElevator(H, 'lobby'));
    }
    if (this.casino && this.casino.elev && dist(this.casino.elev[0], this.casino.elev[1], pc.x, pc.z) < 2.6) G.places.setPrompt('Elevator ↓ UNDR club', () => this.enterClub());
  }

  // ------------------------------------------------------------ buying
  openRealty(H) {
    const d = G.save.data;
    const units = H.units.map((u) => {
      const sz = UNIT_SIZE[u.size] || [H.W - 1.2, H.D - 1.2];
      const area = Math.round(sz[0] * sz[1] * (u.size === 'XL' ? 1 : 1));
      const own = this.owned(u.id);
      return `<div class="vcard"><div class="vhead"><b>${escapeHtml(u.name)}</b><span class="cls">${SIZE_NAME[u.size]}</span></div>
        <div class="stats">${area} m² · ${u.floor === 'top' ? 'top floor' : 'floor ' + this.floorNumber(H, u)}${u.size === 'XL' ? ' · wraparound views' : ''}</div>
        ${own ? '<button class="buy" disabled>Owned ✓</button>' : `<button class="buy" data-buy="${u.id}">${fmtMoney(u.price)}</button>`}</div>`;
    }).join('');
    const perks = [H.garage && '🅿️ private garage (10 cars) for owners', H.gym && '💪 resident gym', H.roof && `🌴 rooftop ${H.roof === 'pool' ? 'pool & bar' : 'bar'}`].filter(Boolean).join(' · ');
    const gym = H.gym ? `<div class="vcard"><div class="vhead"><b>Gym membership</b><span class="cls">💪 open to all</span></div><div class="stats">Treadmills, weights, bags. Training raises your strength and stamina.</div>
      ${this.member(H) ? '<button class="buy" disabled>Member ✓</button>' : `<button class="buy" data-gym="1">${fmtMoney(GYM_PRICE)}</button>`}</div>` : '';
    G.ui.dialog(`<h2>🏙️ ${escapeHtml(H.name)}</h2><p class="muted">${perks || 'A great place to live.'}</p><div class="dealer">${units}${gym}</div><p class="muted">You have ${fmtMoney(d.money)}.</p>`, (root) => {
      root.querySelectorAll('[data-buy]').forEach((b) => b.addEventListener('click', () => { if (this.buyUnit(H, b.dataset.buy)) G.ui.closeDialog(); }));
      const g = root.querySelector('[data-gym]');
      if (g) g.addEventListener('click', () => { if (this.buyGym(H)) G.ui.closeDialog(); });
    }, true);
  }

  // shared by the lobby desk and the Zamazama Estates app
  buyUnit(H, id) {
    const d = G.save.data, u = H.units.find((x) => x.id === id);
    if (!u || this.owned(u.id)) return false;
    if (!G.save.spend(u.price)) { G.ui.toast(`You need ${fmtMoney(u.price)}`); return false; }
    d.homes.owned.push(u.id); G.save.dirty();
    G.ui.bigText('NEW HOME', '#ffd27a', `${u.name}, ${H.name}`);
    G.ui.toast(`🔑 Take the elevator up to ${u.name}. ${H.garage ? 'Your private garage (P) is now open too.' : ''}`);
    bus.emit('sound', 'cash');
    return true;
  }
  buyGym(H) {
    const d = G.save.data;
    if (!H.gym || this.member(H)) return false;
    if (!G.save.spend(GYM_PRICE)) { G.ui.toast(`You need ${fmtMoney(GYM_PRICE)}`); return false; }
    d.homes.gyms.push(H.id); G.save.dirty(); G.ui.toast(`💪 Welcome to the ${H.name} gym. Elevator → Gym.`); bus.emit('sound', 'cash');
    return true;
  }

  floorNumber(H, u) { return Math.round((this.unitY(H, u) - 0.15 - LOBBY_H) / FLOOR_H) + 2; }
  // floor height of a unit: always above the lobby (+ the gym floor on towers that have one), always under the roof
  unitY(H, u) {
    const lo = LOBBY_H + 0.15, hi = Math.max(lo, H.h - 3.6);
    if (u.floor === 'top') return hi;
    const f = Math.max(H.gym ? 2 : 1, Math.round((H.h * u.floor - LOBBY_H) / FLOOR_H));
    return clamp(lo + f * FLOOR_H, lo, Math.max(lo, H.h - 7.5));
  }
  gymY() { return LOBBY_H + 0.15 + FLOOR_H; }

  // ------------------------------------------------------------ the elevator
  openElevator(H, from) {
    if (H.office && G.offices) return G.offices.openElevator(H, from);
    if (H.eqx && G.equalix) return G.equalix.openElevator(H, from);
    if (H.towah && G.tonyTower) return G.tonyTower.openElevator(H, from);
    const opts = [];
    if (from !== 'lobby') opts.push({ k: 'lobby', label: '🛎️ Lobby', ok: true });
    for (const u of H.units) opts.push({ k: 'unit', u, label: `🏠 ${u.name}`, sub: this.owned(u.id) ? 'your home' : 'residents only', ok: this.owned(u.id) });
    if (H.gym) opts.push({ k: 'gym', label: '💪 Gym', sub: this.member(H) ? 'member' : 'buy a membership at the desk', ok: this.member(H) });
    if (H.roof) opts.push({ k: 'roof', label: H.roof === 'pool' ? '🌴 Rooftop pool & bar' : '🍸 Rooftop bar', ok: true });
    if (H.garage && from !== 'garage') opts.push({ k: 'garage', label: '🅿️ Garage', sub: this.ownsIn(H) ? 'private parking' : 'owners only', ok: this.ownsIn(H) });
    // the in-world cabin (elevator.js): pick on the panel, ride, step out
    for (const o of opts) o.down = o.k === 'lobby' || o.k === 'garage';
    G.elevator.open({ title: H.name, opts, onPick: (o) => this.travel(H, o) });
  }

  travel(H, dest) {
    const P = G.player, pc = P.char;
    G.ui.fade();
    bus.emit('sound', 'elevator');
    this.deactivate();
    if (G.garage.interior) G.garage.close();
    const fr = frameOf(H);
    if (dest.k === 'lobby') {
      const [x, z] = poiToWorld(fr, 0, H.lobby.elevZ + 1.4);
      pc.floorRef = null; P.spawnAt(x, z, H.yaw); this.at = null;
      return;
    }
    if (dest.k === 'garage') { this.at = null; pc.floorRef = null; G.garage.enter(G.garage.bonusFor(H), null); return; }
    let fl;
    if (dest.k === 'unit') fl = this.floor(H, 'unit:' + dest.u.id, () => buildApartment(H, dest.u, this.unitY(H, dest.u)));
    else if (dest.k === 'gym') fl = this.floor(H, 'gym', () => buildGym(H, this.gymY()));
    else if (dest.k === 'office') fl = this.floor(H, 'office', () => G.offices.buildFloor(H, this.unitY(H, { floor: 'top' })));
    else if (dest.k === 'tsuite') fl = this.floor(H, 'tsuite', () => G.tonyTower.buildSuite(H, this.unitY(H, dest.u)));
    else if (dest.k === 'eqx') fl = this.floor(H, 'eqx', () => G.equalix.buildFloor(H, this.unitY(H, { floor: 'top' }) - 2.2)); // double height
    else fl = this.floor(H, 'roof', () => roofFloor(H));
    fl.colliders.forEach((c) => (c.on = true));
    if (fl.mesh) fl.mesh.visible = true; if (fl.glass) fl.glass.visible = true;
    this.at = { H, fl, dest };
    const [sx, sz] = fl.spawn;
    P.spawnAt(sx, sz, fl.spawnYaw);
    pc.y = fl.y; pc.floorRef = fl.floorRef;
    if (dest.k === 'unit') G.ui.toast(`🏠 ${dest.u.name} · ${H.name}`);
    if (dest.k === 'gym') G.ui.toast('💪 Gym — walk up to the equipment to train');
  }
  floor(H, key, make) {
    const k = H.id + ':' + key;
    if (!this.floors[k]) {
      const f = make();
      f.colliders = f.cols.map(([x0, z0, x1, z1, y0, y1]) => { const c = G.city.collider(x0, z0, x1, z1, y1, 'wall', y0); c.on = false; return c; });
      if (f.geo) { f.mesh = new THREE.Mesh(f.geo, MAT.city); f.mesh.receiveShadow = true; f.mesh.visible = false; this.scene.add(f.mesh); }
      if (f.glassGeo) { f.glass = new THREE.Mesh(f.glassGeo, GLASS_MAT()); f.glass.renderOrder = 4; f.glass.visible = false; this.scene.add(f.glass); }
      this.floors[k] = f;
    }
    return this.floors[k];
  }
  deactivate() {
    if (!this.at) return;
    const fl = this.at.fl;
    fl.colliders.forEach((c) => (c.on = false));
    if (fl.mesh) fl.mesh.visible = false; if (fl.glass) fl.glass.visible = false;
    G.player.activity = null;
  }
  leaveAll() { this.deactivate(); this.at = null; G.player.char.floorRef = null; if (this.club && G.player.interior === this.club) { this.club.npcs.forEach((c) => G.npc.remove(c)); this.club.npcs = []; clubVisible(this.club, false); G.player.interior = null; this.stopDJ(false); } }

  updateUpstairs(dt) {
    const P = G.player, pc = P.char, { H, fl, dest } = this.at;
    for (const s of fl.spots) {
      if (dist(s.x, s.z, pc.x, pc.z) > (s.r || 1.8)) continue;
      switch (s.k) {
        case 'elev': G.places.setPrompt('Elevator', () => this.openElevator(H, dest.k)); break;
        case 'wardrobe': G.places.setPrompt('Wardrobe — change your look', () => this.openWardrobe()); break;
        case 'bed': G.places.setPrompt('Sleep until morning', () => this.sleep(s)); break;
        case 'fridge': G.places.setPrompt('Grab a snack from the fridge', () => { pc.health = Math.min(P.maxHealth(), pc.health + 25); G.ui.toast('🥪 +25 HP'); bus.emit('sound', 'heal'); }); break;
        case 'tv': G.places.setPrompt(G.audio.homeRadio ? 'Turn the stereo off' : 'Turn on the stereo (Vice FM)', () => { G.audio.homeRadio = !G.audio.homeRadio; }); break;
        case 'bar': G.places.setPrompt('Order a drink', () => this.openBar()); break;
        case 'gym': G.places.setPrompt(`${s.label}`, () => this.workout(H, s)); break;
        default: if (H.towah && G.tonyTower) G.tonyTower.spot(H, s); else if (H.eqx && G.equalix) G.equalix.spot(H, s); else if (G.offices) G.offices.spot(H, s, dest);
      }
    }
    // pool on the roof: swim
    if (dest.k === 'roof' && H.pool) {
      const p = H.pool, inPool = pc.x > p.x0 && pc.x < p.x1 && pc.z > p.z0 && pc.z < p.z1;
      pc.floorRef = Object.assign({}, fl.floorRef, inPool ? { y: p.y, swim: true } : null);
    }
  }

  sleep(s) {
    const P = G.player, pc = P.char, fl = this.at.fl;
    G.ui.fade();
    P.spawnAt(s.lie.x, s.lie.z, s.yaw); pc.floorRef = fl.floorRef; pc.y = fl.y + 0.6;
    P.activity = { type: 'sleep', t: 0, dur: 3, lift: 0.6, from: [s.x, s.z], onDone: () => { G.R.hour = 8; pc.health = P.maxHealth(); G.ui.bigText('GOOD MORNING', '#ffd27a', '08:00 · fully rested'); G.save.dirty(); } };
  }

  workout(H, s) {
    const P = G.player, pc = P.char, d = G.save.data;
    if (!this.member(H)) { G.ui.toast('💪 Members only — buy a membership at the lobby desk'); return; }
    const at = s.lie || s, fl = this.at.fl;
    P.spawnAt(at.x, at.z, s.yaw); pc.floorRef = fl.floorRef; pc.y = fl.y + (s.lift || 0);
    P.activity = {
      type: s.type, t: 0, dur: 7, progress: true, label: s.label, lift: s.lift || 0, from: s.lie ? [s.x, s.z] : null,
      onDone: () => {
        const stat = s.stat, f = d.fitness;
        const before = f[stat];
        f[stat] = Math.min(100, f[stat] + 4);
        G.save.dirty();
        G.ui.toast(`💪 ${stat === 'str' ? 'Strength' : 'Stamina'} ${before} → ${f[stat]}`);
        if (stat === 'sta') pc.health = Math.min(P.maxHealth(), pc.health + 10);
      },
    };
  }

  openWardrobe() {
    const d = G.save.data, look = d.look;
    const unlocked = (l) => !l.rep || (G.save.data.gangStory || 0) >= l.rep;
    G.ui.dialog(`<h2>👔 Wardrobe</h2><p class="muted">Pick who you are. Changes show up for everyone online too.</p>
      <div class="chips">${LOOKS.map((l) => unlocked(l) ? `<button class="${look.model === l.model ? 'on' : ''}" data-m="${l.model}">${l.name}</button>` : `<button disabled title="Earn your place with San Fuerarara">🔒 ${l.name}</button>`).join('')}</div>
      <p class="muted">${LOOKS.some((l) => !unlocked(l)) ? 'Some outfits unlock as you earn respect in Fuera Streets.' : ''}</p>
      <div class="row" style="margin-top:12px"><button class="primary" data-close>Done</button></div>`, (root) => {
      root.querySelectorAll('[data-m]').forEach((b) => b.addEventListener('click', () => { look.model = b.dataset.m; this.applyLook(); this.openWardrobe(); }));
    });
  }
  applyLook() {
    G.player.applyLook(G.save.data.look);
    G.save.dirty();
    if (G.net && G.net.connected) G.net.send({ t: 'look', look: G.save.data.look });
    bus.emit('sound', 'ui');
  }

  openBar() {
    G.ui.dialog(`<h2>🍸 Bar</h2><div class="dealer">${DRINKS.map((dk) => `<div class="vcard"><div class="vhead"><b>${dk.icon} ${dk.name}</b></div><div class="stats">+${dk.hp} HP${dk.buzz ? ' · a little tipsy' : ''}${dk.rain ? ' · make it rain' : ''}</div><button class="buy" data-d="${dk.id}">${fmtMoney(dk.price)}</button></div>`).join('')}</div>`, (root) => {
      root.querySelectorAll('[data-d]').forEach((b) => b.addEventListener('click', () => {
        const dk = DRINKS.find((x) => x.id === b.dataset.d);
        if (!G.save.spend(dk.price)) { G.ui.toast("You can't afford that"); return; }
        const P = G.player, pc = P.char;
        pc.health = Math.min(P.maxHealth(), pc.health + dk.hp);
        if (dk.buzz) P.buzz = Math.min(90, (P.buzz || 0) + dk.buzz);
        if (dk.rain) for (let i = 0; i < 6; i++) setTimeout(() => G.weapons.cash(pc.x, pc.y + 2, pc.z), i * 180);
        P.activity = { type: 'drink', t: 0, dur: 1.6 };
        G.ui.toast(`${dk.icon} ${dk.name}`);
        G.ui.closeDialog();
      }));
    }, true);
  }

  // ------------------------------------------------------------ UNDR
  enterClub() {
    const P = G.player;
    if (!this.club) this.club = buildClub(this.scene);
    const cl = this.club;
    G.ui.fade(); bus.emit('sound', 'elevator');
    P.interior = cl;
    clubVisible(cl, true);
    P.spawnAt(cl.spawn[0], cl.spawn[1], Math.PI);
    // the crowd
    cl.npcs = [];
    for (let i = 0; i < 16; i++) {
      const look = randomPedLook();
      const c = new Character(look.model, cl.floor.x0 + rand(1, cl.floor.x1 - cl.floor.x0 - 1), cl.floor.z0 + rand(1, cl.floor.z1 - cl.floor.z0 - 1), rand(0, 6.28));
      Object.assign(c, { paint: look.paint, paint2: look.paint2, skin: look.skin, keep: true, noCash: true, invulnerable: true });
      c.brain = { update: (dt) => { c.pose.activity = 'dance'; c.pose.style = c.id % 4; c.vx = c.vz = 0; } };
      G.npc.add(c); cl.npcs.push(c);
    }
    for (const [x, z, yaw, w] of cl.staff) {
      const look = randomPedLook();
      const c = new Character(w === 'dj' ? 'cit03' : w === 'bouncer' ? 'cit04' : 'cit12', x, z, yaw);
      Object.assign(c, { paint: w === 'bouncer' ? [0.08, 0.08, 0.08] : look.paint, paint2: [0.08, 0.08, 0.1], skin: look.skin, keep: true, noCash: true, invulnerable: true });
      if (w === 'dj') c.y = 0.9;
      c.brain = { update: () => { c.vx = c.vz = 0; c.yaw = yaw; c.pose.activity = w === 'dj' ? 'dj' : null; } };
      G.npc.add(c); cl.npcs.push(c);
    }
    G.ui.bigText('UNDR', '#29f0ff', this.dj ? 'Now playing' : 'Tonight: Vice FM resident set');
    if (this.dj) this.playYT(this.dj, false);
  }
  leaveClub() {
    const P = G.player, cl = this.club, p = this.casino;
    G.ui.fade(); bus.emit('sound', 'elevator');
    cl.npcs.forEach((c) => G.npc.remove(c)); cl.npcs = [];
    clubVisible(cl, false);
    P.interior = null; P.activity = null;
    P.spawnAt(p.elev[0] + Math.sin(p.yaw) * 1.4, p.elev[1] + Math.cos(p.yaw) * 1.4, p.yaw);
    this.stopDJ(false);
  }
  updateClub(dt) {
    const cl = this.club, pc = G.player.char;
    animateClub(cl, dt, !!this.dj);
    if (dist(cl.spawn[0], cl.spawn[1], pc.x, pc.z) < 2.6) G.places.setPrompt('Elevator ↑ Casino lobby', () => this.leaveClub());
    if (dist(cl.booth[0], cl.booth[1], pc.x, pc.z) < 3) G.places.setPrompt('DJ booth — play a YouTube track', () => this.openDJ());
    if (dist(cl.bar[0], cl.bar[1], pc.x, pc.z) < 3) G.places.setPrompt('Order a drink', () => this.openBar());
    const f = cl.floor;
    if (pc.x > f.x0 && pc.x < f.x1 && pc.z > f.z0 && pc.z < f.z1 && !G.player.activity) G.places.setPrompt('Dance', () => { G.player.activity = { type: 'dance', t: 0, dur: 1e9, style: (Math.random() * 4) | 0 }; });
    // youtube volume follows how close you are to the speakers
    this.volT = (this.volT || 0) - dt;
    if (this.volT <= 0 && this.ytFrame) { this.volT = 0.5; const v = clamp(100 - dist(cl.booth[0], cl.booth[1], pc.x, pc.z) * 2.2, 25, 100); this.ytCmd('setVolume', [Math.round(v * (G.save.data.settings.music || 0.5) * 2)]); }
  }
  openDJ() {
    G.ui.dialog(`<h2>🎧 UNDR DJ booth</h2><p class="muted">Paste a YouTube link. Everyone in the club hears it${G.net && G.net.connected ? ' (online players too)' : ''}.</p>
      <input id="djurl" type="text" placeholder="https://youtube.com/watch?v=…" style="width:100%;padding:10px;border-radius:0;border:0">
      <div class="row" style="margin-top:10px"><button class="primary" id="djplay">▶ Play</button>${this.dj ? '<button id="djstop">■ Stop</button>' : ''}</div>`, (root) => {
      const inp = root.querySelector('#djurl');
      G.input.blockKeys = true;
      inp.focus();
      inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') root.querySelector('#djplay').click(); });
      root.querySelector('#djplay').addEventListener('click', () => {
        const id = ytId(inp.value.trim());
        if (!id) { G.ui.toast('That doesn\'t look like a YouTube link'); return; }
        G.ui.closeDialog();
        this.playerDJ = true;
        this.setDJ(id, true);
      });
      const st = root.querySelector('#djstop');
      if (st) st.addEventListener('click', () => { G.ui.closeDialog(); this.stopDJ(true); });
    });
  }
  setDJ(id, broadcast) {
    this.dj = id;
    if (broadcast && G.net && G.net.connected) G.net.send({ t: 'dj', vid: id });
    if (this.club && G.player.interior === this.club) this.playYT(id, true);
  }
  playYT(id, announce) {
    const box = document.getElementById('ytbox'), fr = document.getElementById('ytframe');
    fr.innerHTML = `<iframe id="ytif" src="https://www.youtube.com/embed/${id}?autoplay=1&loop=1&playlist=${id}&playsinline=1&enablejsapi=1&rel=0" allow="autoplay; encrypted-media" frameborder="0"></iframe>`;
    this.ytFrame = fr.querySelector('iframe');
    box.classList.add('on');
    document.getElementById('ytname').textContent = 'now playing';
    G.audio.clubYT = true;
    if (announce) G.ui.toast('🎧 Dropping the track… (tap ▶ on the player if it stays silent)');
  }
  ytCmd(func, args) { try { this.ytFrame.contentWindow.postMessage(JSON.stringify({ event: 'command', func, args: args || [] }), '*'); } catch (e) { } }
  stopDJ(broadcast) {
    const box = document.getElementById('ytbox');
    if (box) { box.classList.remove('on'); document.getElementById('ytframe').innerHTML = ''; }
    this.ytFrame = null; G.audio.clubYT = false;
    if (broadcast) { this.dj = null; this.playerDJ = false; if (G.net && G.net.connected) G.net.send({ t: 'dj', vid: null }); }
  }
}

function ytId(u) {
  const m = u.match(/(?:youtu\.be\/|v=|\/shorts\/|\/embed\/|\/live\/)([A-Za-z0-9_-]{11})/) || u.match(/^([A-Za-z0-9_-]{11})$/);
  return m ? m[1] : null;
}

// ================================================================= upper floors (built on demand)
export function walls(b, g, fr, cols, x0, z0, x1, z1, Y, H, sides, wallCol) {
  // sides: {front,back,left,right}: 'window' | 'solid' | 'none'
  const segs = [['front', x0, z1, x1, z1], ['back', x1, z0, x0, z0], ['left', x0, z0, x0, z1], ['right', x1, z1, x1, z0]];
  for (const [k, ax, az, bx, bz] of segs) {
    const kind = sides[k];
    if (kind === 'none') continue;
    const len = Math.hypot(bx - ax, bz - az);
    const ux = (bx - ax) / len, uz = (bz - az) / len;
    const t = 0.18;
    const seg = (s0, s1, y0, y1, col, flag) => {
      const p0x = ax + ux * s0, p0z = az + uz * s0, p1x = ax + ux * s1, p1z = az + uz * s1;
      wbox(b, fr, Math.min(p0x, p1x) - (uz ? t : 0), Math.min(p0z, p1z) - (ux ? t : 0), Math.max(p0x, p1x) + (uz ? t : 0), Math.max(p0z, p1z) + (ux ? t : 0), y0, y1, col, flag);
    };
    if (kind === 'window') {
      seg(0, len, Y, Y + 0.75, wallCol); seg(0, len, Y + 2.75, Y + H, wallCol);
      for (let s = 0; s <= len; s += 2.6) seg(Math.max(0, s - 0.12), Math.min(len, s + 0.12), Y + 0.75, Y + 2.75, 0x2b2f36, 160);
      // glass panes
      const [gax, gaz] = poiToWorld(fr, ax, az), [gbx, gbz] = poiToWorld(fr, bx, bz);
      g.quad([gax, Y + 0.75, gaz], [gbx, Y + 0.75, gbz], [gbx, Y + 2.75, gbz], [gax, Y + 2.75, gaz], 0xffffff);
    } else seg(0, len, Y, Y + H, wallCol);
    cols.push(box2(fr, Math.min(ax, bx) - 0.2, Math.min(az, bz) - 0.2, Math.max(ax, bx) + 0.2, Math.max(az, bz) + 0.2, Y - 0.6, Y + H + 0.3));
  }
}
function W2(fr, lx, lz) { return poiToWorld(fr, lx, lz); }

function buildApartment(H, u, Y) {
  const fr = frameOf(H), b = new GeoBuilder(), g = new GeoBuilder(), cols = [], spots = [];
  const R = H.W / 2 - 0.65, Fz = H.D / 2 - 0.65;
  let x0, x1, z0, z1;
  if (u.size === 'XL') { x0 = -R; x1 = R; z0 = -Fz; z1 = Fz; }
  else { const [w, d] = UNIT_SIZE[u.size]; x1 = R; x0 = Math.max(-R, R - w); z1 = Fz; z0 = Math.max(-Fz, Fz - d); }
  const w = x1 - x0, d = z1 - z0, CH = 3.1;
  const rr = new Rng(u.id.length * 131 + Y);
  const lux = H.tier === 'high' || u.size === 'XL';
  const wallCol = lux ? 0xf2efe9 : 0xe6dccb, wood = lux ? 0x6b4a33 : 0x9a7a55;
  // floor, rug, ceiling + lights
  wtop(b, fr, x0, z0, x1, z1, Y + 0.01, wood);
  wbox(b, fr, x0, z0, x1, z1, Y + CH, Y + CH + 0.15, 0xfafafa, 255, { bottom: true, top: false });
  const lights = [];
  for (let lx = x0 + 3; lx < x1 - 1; lx += 5) for (let lz = z0 + 3; lz < z1 - 1; lz += 5) { wbox(b, fr, lx - 0.4, lz - 0.4, lx + 0.4, lz + 0.4, Y + CH - 0.04, Y + CH, 0xfff6dd, F.EMIT, { bottom: true }); const [wx, wz] = W2(fr, lx, lz); lights.push(wx, Y + CH - 0.4, wz); }
  // walls: right + front are always outside glass; penthouses are glass all round
  walls(b, g, fr, cols, x0, z0, x1, z1, Y, CH, { front: 'window', right: 'window', back: u.size === 'XL' ? 'window' : 'solid', left: u.size === 'XL' ? 'window' : 'solid' }, wallCol);
  // private elevator in the back-left corner
  const ex = x0 + 1.6, ez = z0 + 0.2;
  wbox(b, fr, ex - 0.9, ez, ex + 0.9, ez + 0.1, Y, Y + 2.6, 0xb9c0c7, F.METAL);
  wbox(b, fr, ex - 0.05, ez + 0.1, ex + 0.05, ez + 0.12, Y, Y + 2.6, 0x6a6f74);
  spots.push({ k: 'elev', ...xz(fr, ex, ez + 1.3) });
  // kitchen along the back wall
  const kx0 = x0 + 3.2, kx1 = Math.min(x1 - 0.5, kx0 + Math.max(3.5, w * 0.35));
  wbox(b, fr, kx0, z0 + 0.2, kx1, z0 + 0.85, Y, Y + 0.9, lux ? 0x1c1c22 : 0xf2f2f2);
  wbox(b, fr, kx0, z0 + 0.15, kx1, z0 + 0.9, Y + 0.9, Y + 0.95, lux ? 0xe8e4dc : 0x5a5f66);
  wbox(b, fr, kx0, z0 + 0.2, kx1, z0 + 0.6, Y + 1.7, Y + 2.4, lux ? 0x1c1c22 : 0xf2f2f2);
  wbox(b, fr, kx0 + 0.6, z0 + 0.4, kx0 + 1.4, z0 + 0.8, Y + 0.95, Y + 0.97, 0x111111);
  wbox(b, fr, kx1 - 0.9, z0 + 0.2, kx1, z0 + 0.9, Y, Y + 2.1, 0xc8ced6, F.METAL);
  spots.push({ k: 'fridge', ...xz(fr, kx1 - 0.45, z0 + 1.6) });
  cols.push(box2(fr, kx0, z0, kx1, z0 + 0.95, Y - 0.5, Y + 1));
  if (w >= 14) { // island + stools
    const ix = (kx0 + kx1) / 2;
    wbox(b, fr, ix - 1.4, z0 + 2.3, ix + 1.4, z0 + 3.1, Y, Y + 0.95, lux ? 0xe8e4dc : 0x8a6a48);
    for (let i = -1; i <= 1; i++) wbox(b, fr, ix + i * 0.9 - 0.2, z0 + 3.4, ix + i * 0.9 + 0.2, z0 + 3.8, Y, Y + 0.7, 0x222222);
    cols.push(box2(fr, ix - 1.4, z0 + 2.3, ix + 1.4, z0 + 3.1, Y - 0.5, Y + 1));
  }
  // living room: sofa, coffee table, TV wall, rug, plants, art
  const lz = z0 + d * 0.62, lx = x0 + Math.min(4.5, w * 0.35);
  wtop(b, fr, x0 + 1, lz - 2.2, lx + 1.8, lz + 2.2, Y + 0.02, rr.pick([0x8a2b3a, 0x2b4a6a, 0xd9cbb0, 0x3a5a3a]));
  wbox(b, fr, x0 + 0.25, lz - 1.6, x0 + 0.45, lz + 1.6, Y + 0.5, Y + 0.65, 0x111111);
  wbox(b, fr, x0 + 0.3, lz - 1.3, x0 + 0.4, lz + 1.3, Y + 1.1, Y + 2.3, 0x101418);
  wbox(b, fr, x0 + 0.4, lz - 1.25, x0 + 0.42, lz + 1.25, Y + 1.15, Y + 2.25, 0x2a5aa0, F.EMIT);
  spots.push({ k: 'tv', ...xz(fr, x0 + 2, lz) });
  const sc = lux ? 0xe9e4da : rr.pick([0x5a5f66, 0x7a4a3a, 0x2b4a6a]);
  wbox(b, fr, lx, lz - 1.6, lx + 0.9, lz + 1.6, Y, Y + 0.45, sc); wbox(b, fr, lx + 0.6, lz - 1.6, lx + 0.9, lz + 1.6, Y + 0.45, Y + 0.95, sc);
  wbox(b, fr, lx - 1.6, lz + 1.6, lx + 0.9, lz + 2.3, Y, Y + 0.45, sc);
  wbox(b, fr, lx - 1.7, lz - 0.6, lx - 0.7, lz + 0.6, Y, Y + 0.4, lux ? 0xc9a75a : 0x6b4a33, lux ? F.METAL : 255);
  cols.push(box2(fr, lx, lz - 1.6, lx + 0.9, lz + 2.3, Y - 0.5, Y + 0.9));
  for (const [px, pz] of [[x0 + 0.8, z1 - 0.8], [x1 - 0.8, z1 - 0.8]]) { wbox(b, fr, px - 0.3, pz - 0.3, px + 0.3, pz + 0.3, Y, Y + 0.5, 0x3a3f46); wbox(b, fr, px - 0.45, pz - 0.45, px + 0.45, pz + 0.45, Y + 0.5, Y + 1.6, 0x2f7d36); }
  // dining table
  if (w >= 12) {
    const dx = x0 + w * 0.55, dz = z0 + Math.min(d * 0.35, 4.5);
    wbox(b, fr, dx - 1.1, dz - 0.6, dx + 1.1, dz + 0.6, Y + 0.72, Y + 0.78, lux ? 0x2b2b33 : 0x8a6a48);
    wbox(b, fr, dx - 0.1, dz - 0.1, dx + 0.1, dz + 0.1, Y, Y + 0.72, 0x222222);
    for (const [cx, cz] of [[-0.6, -0.9], [0.6, -0.9], [-0.6, 0.9], [0.6, 0.9]]) wbox(b, fr, dx + cx - 0.22, dz + cz - 0.22, dx + cx + 0.22, dz + cz + 0.22, Y, Y + 0.48, 0x333333);
    cols.push(box2(fr, dx - 1.1, dz - 0.6, dx + 1.1, dz + 0.6, Y - 0.5, Y + 0.8));
  }
  // bedroom corner (front-right) + wardrobe + bathroom box (back-right)
  const bx = x1 - 2.4, bz = z1 - 3.0;
  const bed = rr.pick([0x2b4a6a, 0x8a2b3a, 0xf2f2f2, 0x3a5a3a]);
  wbox(b, fr, bx - 1.1, bz - 1.2, bx + 1.1, bz + 1.0, Y, Y + 0.45, 0x2b2b33);
  wbox(b, fr, bx - 1.05, bz - 1.15, bx + 1.05, bz + 0.95, Y + 0.45, Y + 0.65, 0xf4f4f4);
  wbox(b, fr, bx - 1.06, bz - 0.4, bx + 1.06, bz + 0.96, Y + 0.6, Y + 0.7, bed);
  wbox(b, fr, bx - 1.1, bz - 1.35, bx + 1.1, bz - 1.2, Y, Y + 1.2, 0x2b2b33);
  wbox(b, fr, bx - 1.8, bz - 1.25, bx - 1.2, bz - 0.7, Y, Y + 0.55, 0x6b4a33); wbox(b, fr, bx - 1.62, bz - 1.1, bx - 1.38, bz - 0.9, Y + 0.55, Y + 0.85, 0xfff2cc, F.EMIT);
  spots.push({ k: 'bed', ...xz(fr, bx - 1.7, bz + 0.4), lie: xz(fr, bx, bz + 0.85), yaw: H.yaw, r: 2.2 });
  cols.push(box2(fr, bx - 1.1, bz - 1.35, bx + 1.1, bz + 1.0, Y - 0.5, Y + 0.7));
  const wx = x1 - 0.5;
  wbox(b, fr, wx - 0.45, z0 + 3.4, wx + 0.25, z0 + 5.6, Y, Y + 2.3, lux ? 0x1c1c22 : 0xd9cbb0);
  wbox(b, fr, wx - 0.47, z0 + 4.48, wx - 0.45, z0 + 4.52, Y + 0.4, Y + 2.1, 0xc9a75a, F.METAL);
  spots.push({ k: 'wardrobe', ...xz(fr, wx - 1.4, z0 + 4.5) });
  cols.push(box2(fr, wx - 0.45, z0 + 3.4, wx + 0.25, z0 + 5.6, Y - 0.5, Y + 2.3));
  // bathroom
  const bwx0 = x1 - 3.2, bwz1 = z0 + 3.0;
  wbox(b, fr, bwx0, z0, bwx0 + 0.15, bwz1, Y, Y + CH, wallCol); wbox(b, fr, bwx0, bwz1 - 0.15, x1 - 1.4, bwz1, Y, Y + CH, wallCol);
  wbox(b, fr, bwx0 + 0.3, z0 + 0.3, bwx0 + 1.1, z0 + 2.4, Y, Y + 0.55, 0xffffff);
  wbox(b, fr, x1 - 0.8, z0 + 0.3, x1 - 0.3, z0 + 0.9, Y, Y + 0.45, 0xffffff);
  wbox(b, fr, x1 - 0.35, z0 + 1.4, x1 - 0.25, z0 + 2.4, Y + 1.0, Y + 2.0, 0xd8dde3, F.METAL);
  cols.push(box2(fr, bwx0, z0, bwx0 + 0.15, bwz1, Y - 0.5, Y + CH)); cols.push(box2(fr, bwx0, bwz1 - 0.15, x1 - 1.4, bwz1, Y - 0.5, Y + CH));
  // penthouse extras: piano, bar cart, pool table, art
  if (u.size === 'XL') {
    const px = (x0 + x1) / 2, pz = (z0 + z1) / 2;
    wbox(b, fr, px - 3.4, pz - 1.3, px - 1.4, pz + 0.3, Y, Y + 1.0, 0x0a0a0c);
    wbox(b, fr, px + 1.2, pz - 1.1, px + 3.6, pz + 0.3, Y + 0.75, Y + 0.85, 0x1f6b3a);
    wbox(b, fr, px + 1.25, pz - 1.05, px + 3.55, pz + 0.25, Y, Y + 0.75, 0x4a2a1a);
    cols.push(box2(fr, px - 3.4, pz - 1.3, px + 3.6, pz + 0.3, Y - 0.5, Y + 1));
    for (let i = 0; i < 3; i++) wbox(b, fr, x0 + 4 + i * 3, z0 + 0.22, x0 + 6 + i * 3, z0 + 0.25, Y + 1.0, Y + 2.2, rr.pick([0xff5fa2, 0x29f0ff, 0xffd23f, 0xb05cff]), F.EMIT);
    spots.push({ k: 'bar', ...xz(fr, x0 + 3, z1 - 2.5) });
    wbox(b, fr, x0 + 2.4, z1 - 1.8, x0 + 3.6, z1 - 1.2, Y, Y + 0.9, 0xc9a75a, F.METAL);
  }
  const [cx0, cz0] = poiToWorld(fr, x0, z0), [cx1, cz1] = poiToWorld(fr, x1, z1);
  const spawn = poiToWorld(fr, ex, ez + 1.4);
  return { geo: b.build(), glassGeo: g.build(), cols, spots, lights, y: Y, spawn, spawnYaw: H.yaw, floorRef: { y: Y, x0: Math.min(cx0, cx1), x1: Math.max(cx0, cx1), z0: Math.min(cz0, cz1), z1: Math.max(cz0, cz1) } };
}
export const xz = (fr, lx, lz) => { const [x, z] = poiToWorld(fr, lx, lz); return { x, z }; };
export function box2(fr, lx0, lz0, lx1, lz1, y0, y1) { const [a, b] = poiToWorld(fr, lx0, lz0), [c, d] = poiToWorld(fr, lx1, lz1); return [Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d), y0, y1]; }

function buildGym(H, Y) {
  const fr = frameOf(H), b = new GeoBuilder(), g = new GeoBuilder(), cols = [], spots = [];
  const R = H.W / 2 - 0.65, Fz = H.D / 2 - 0.65, x0 = -R, x1 = R, z0 = -Fz, z1 = Fz, CH = 3.1;
  wtop(b, fr, x0, z0, x1, z1, Y + 0.01, 0x24262b);
  wbox(b, fr, x0, z0, x1, z1, Y + CH, Y + CH + 0.15, 0x3a3f46, 255, { bottom: true, top: false });
  const lights = [];
  for (let lx = x0 + 3; lx < x1; lx += 6) { wbox(b, fr, lx - 0.15, z0 + 1, lx + 0.15, z1 - 1, Y + CH - 0.05, Y + CH, 0xffffff, F.EMIT, { bottom: true }); const [wx, wz] = W2(fr, lx, (z0 + z1) / 2); lights.push(wx, Y + CH - 0.4, wz); }
  walls(b, g, fr, cols, x0, z0, x1, z1, Y, CH, { front: 'window', right: 'window', left: 'window', back: 'solid' }, 0xd9d4c7);
  wbox(b, fr, x0 + 2, z0 + 0.2, x1 - 2, z0 + 0.25, Y + 0.3, Y + 2.6, 0xd8dde3, F.METAL); // mirror wall
  wbox(b, fr, -3, z0 + 0.26, 3, z0 + 0.3, Y + 2.65, Y + 3.0, 0xff2fa0, F.EMIT);              // neon sign strip
  const ex = 0, ez = z0 + 0.6;
  wbox(b, fr, ex - 0.9, z0 + 0.25, ex + 0.9, z0 + 0.35, Y, Y + 2.6, 0xb9c0c7, F.METAL);
  spots.push({ k: 'elev', ...xz(fr, ex, ez + 1.2) });
  // treadmills facing the front windows
  for (let i = 0; i < 4; i++) {
    const tx = x0 + 3 + i * 2.6, tz = z1 - 3;
    if (tx > x1 - 2) break;
    wbox(b, fr, tx - 0.45, tz - 1, tx + 0.45, tz + 0.9, Y, Y + 0.2, 0x1a1a1a); wbox(b, fr, tx - 0.35, tz - 0.9, tx + 0.35, tz + 0.8, Y + 0.2, Y + 0.22, 0x333333);
    for (const s2 of [-1, 1]) wbox(b, fr, tx + s2 * 0.42 - 0.04, tz + 0.7, tx + s2 * 0.42 + 0.04, tz + 0.8, Y, Y + 1.3, 0x9aa0a6, F.METAL);
    wbox(b, fr, tx - 0.4, tz + 0.75, tx + 0.4, tz + 0.95, Y + 1.25, Y + 1.5, 0x111111); wbox(b, fr, tx - 0.3, tz + 0.74, tx + 0.3, tz + 0.75, Y + 1.3, Y + 1.45, 0x3dff8b, F.EMIT);
    spots.push({ k: 'gym', type: 'run', stat: 'sta', label: 'Run on the treadmill (stamina)', ...xz(fr, tx, tz - 0.2), yaw: H.yaw, r: 1, lift: 0.22 });
  }
  // benches, rack, bags, dumbbells
  for (let i = 0; i < 2; i++) {
    const bx = x1 - 3 - i * 3, bz = 0;
    wbox(b, fr, bx - 0.25, bz - 0.9, bx + 0.25, bz + 0.9, Y, Y + 0.45, 0x1a1a1a);
    for (const s2 of [-1, 1]) wbox(b, fr, bx + s2 * 0.6 - 0.04, bz - 0.95, bx + s2 * 0.6 + 0.04, bz - 0.85, Y, Y + 1.2, 0x9aa0a6, F.METAL);
    wbox(b, fr, bx - 0.9, bz - 0.92, bx + 0.9, bz - 0.88, Y + 1.15, Y + 1.19, 0xc8ced6, F.METAL);
    for (const s2 of [-1, 1]) wbox(b, fr, bx + s2 * 0.8 - 0.05, bz - 1.1, bx + s2 * 0.8 + 0.05, bz - 0.7, Y + 0.95, Y + 1.39, 0x111111);
    spots.push({ k: 'gym', type: 'bench', stat: 'str', label: 'Bench press (strength)', ...xz(fr, bx + 0.8, bz + 0.2), lie: xz(fr, bx, bz + 0.75), yaw: H.yaw, r: 1.1, lift: 0.5 });
  }
  for (let i = 0; i < 2; i++) {
    const px = x0 + 2.5 + i * 2.4, pz = 0;
    wbox(b, fr, px - 0.05, pz - 0.05, px + 0.05, pz + 0.05, Y + 2.3, Y + CH, 0x333333);
    { const [qx, qz] = W2(fr, px, pz); b.cyl(qx, Y + 0.8, qz, 0.3, 1.5, 10, 0x8a1a1a); }
    spots.push({ k: 'gym', type: 'punch', stat: 'str', label: 'Hit the bag (strength)', ...xz(fr, px, pz + 0.8), yaw: H.yaw + Math.PI, r: 1 });
  }
  wbox(b, fr, -3, z0 + 1.2, 3, z0 + 1.8, Y, Y + 0.9, 0x2b2b33);
  for (let i = 0; i < 10; i++) { const [cx, cz] = W2(fr, -2.7 + i * 0.6, z0 + 1.5); b.cyl(cx - 0.18, Y + 0.95, cz, 0.08, 0.36, 6, 0x111111, 255, 'x'); }
  spots.push({ k: 'gym', type: 'curl', stat: 'str', label: 'Dumbbell curls (strength)', ...xz(fr, 0, z0 + 2.6), yaw: H.yaw + Math.PI, r: 1.4 });
  spots.push({ k: 'gym', type: 'squat', stat: 'sta', label: 'Squats (stamina)', ...xz(fr, x0 + 3, z0 + 3), yaw: H.yaw + Math.PI, r: 1.4 });
  wbox(b, fr, x0 + 2.2, z0 + 2.2, x0 + 3.8, z0 + 2.3, Y, Y + 2.4, 0x9aa0a6, F.METAL);
  cols.push(box2(fr, -3, z0 + 1.2, 3, z0 + 1.8, Y - 0.5, Y + 1));
  const [cx0, cz0] = poiToWorld(fr, x0, z0), [cx1, cz1] = poiToWorld(fr, x1, z1);
  return { geo: b.build(), glassGeo: g.build(), cols, spots, lights, y: Y, spawn: poiToWorld(fr, ex, ez + 1.6), spawnYaw: H.yaw, floorRef: { y: Y, x0: Math.min(cx0, cx1), x1: Math.max(cx0, cx1), z0: Math.min(cz0, cz1), z1: Math.max(cz0, cz1) } };
}

function roofFloor(H) {
  const fr = frameOf(H), spots = [];
  const R = H.W / 2 - 0.4, Fz = H.D / 2 - 0.4;
  spots.push({ k: 'elev', x: H.roofElev[0], z: H.roofElev[1] });
  if (H.bar) spots.push({ k: 'bar', x: H.bar[0], z: H.bar[1], r: 2.4 });
  if (H.pad) spots.push({ k: 'pad', x: H.pad[0], z: H.pad[1], r: 7 });
  const [cx0, cz0] = poiToWorld(fr, -R, -Fz), [cx1, cz1] = poiToWorld(fr, R, Fz);
  const lights = [H.roofElev[0], H.h + 2.5, H.roofElev[1]];
  if (H.bar) lights.push(H.bar[0], H.h + 2.5, H.bar[1]);
  return { cols: [], spots, lights, y: H.h, spawn: H.roofElev, spawnYaw: H.yaw, floorRef: { y: H.h, x0: Math.min(cx0, cx1), x1: Math.max(cx0, cx1), z0: Math.min(cz0, cz1), z1: Math.max(cz0, cz1) } };
}

// ================================================================= UNDR (lives in the "interior dimension")
function buildClub(scene) {
  const ox = 7200, oz = 0, W = 44, D = 32, HH = 7;
  const fr = { cx: ox, cz: oz, yaw: 0 };
  const b = new GeoBuilder();
  const city = G.city;
  wtop(b, fr, -W / 2, -D / 2, W / 2, D / 2, 0.01, 0x0c0b10);
  wbox(b, fr, -W / 2, -D / 2, W / 2, D / 2, HH, HH + 0.3, 0x08070b, 255, { bottom: true, top: false });
  const wall = (x0, z0, x1, z1, col = 0x15121c) => { wbox(b, fr, x0, z0, x1, z1, 0, HH, col); city.collider(ox + x0, oz + z0, ox + x1, oz + z1, HH, 'wall', -1); };
  wall(-W / 2, -D / 2, W / 2, -D / 2 + 0.4); wall(-W / 2, D / 2 - 0.4, W / 2, D / 2); wall(-W / 2, -D / 2, -W / 2 + 0.4, D / 2); wall(W / 2 - 0.4, -D / 2, W / 2, D / 2);
  // neon bands on all walls
  for (const y of [1.0, 4.5]) for (const [x0, z0, x1, z1] of [[-W / 2 + 0.4, -D / 2 + 0.4, W / 2 - 0.4, -D / 2 + 0.45], [-W / 2 + 0.4, D / 2 - 0.45, W / 2 - 0.4, D / 2 - 0.4], [-W / 2 + 0.4, -D / 2, -W / 2 + 0.45, D / 2], [W / 2 - 0.45, -D / 2, W / 2 - 0.4, D / 2]]) wbox(b, fr, x0, z0, x1, z1, y, y + 0.12, y < 2 ? 0xff2fa0 : 0x29f0ff, F.EMIT);
  // stage + DJ booth
  wbox(b, fr, -9, -D / 2 + 0.4, 9, -D / 2 + 6, 0, 0.9, 0x1a1720);
  wbox(b, fr, -3, -D / 2 + 3.2, 3, -D / 2 + 4.2, 0.9, 2.0, 0x111111);
  wbox(b, fr, -2.6, -D / 2 + 3.3, 2.6, -D / 2 + 4.1, 2.0, 2.05, 0x29f0ff, F.EMIT);
  for (const s of [-1, 1]) { wbox(b, fr, s * 1.4 - 0.5, -D / 2 + 3.4, s * 1.4 + 0.5, -D / 2 + 4.0, 2.05, 2.12, 0x333333); wbox(b, fr, s * 7 - 1, -D / 2 + 1, s * 7 + 1, -D / 2 + 3, 0.9, 5.5, 0x0a0a0a); wbox(b, fr, s * 7 - 0.6, -D / 2 + 3.01, s * 7 + 0.6, -D / 2 + 3.05, 1.5, 5, 0x222233); }
  city.collider(ox - 9, oz - D / 2, ox + 9, oz - D / 2 + 6, 0.9, 'wall', -1);
  // bar on the left
  wbox(b, fr, -W / 2 + 1.5, -8, -W / 2 + 2.6, 8, 0, 1.15, 0x1c1c22);
  wbox(b, fr, -W / 2 + 1.45, -8.05, -W / 2 + 2.65, 8.05, 1.15, 1.22, 0x29f0ff, F.EMIT);
  wbox(b, fr, -W / 2 + 0.4, -8, -W / 2 + 0.9, 8, 0, 3.2, 0x111111);
  for (let i = 0; i < 24; i++) wbox(b, fr, -W / 2 + 0.9, -7.6 + i * 0.65, -W / 2 + 1.0, -7.4 + i * 0.65, 1.4 + (i % 3) * 0.55, 1.75 + (i % 3) * 0.55, [0x3dff8b, 0xffd23f, 0xff5fa2, 0x29f0ff, 0xb05cff][i % 5], F.EMIT);
  for (let i = 0; i < 8; i++) wbox(b, fr, -W / 2 + 3.0, -7 + i * 2, -W / 2 + 3.5, -6.5 + i * 2, 0, 0.8, 0xc9a75a, F.METAL);
  city.collider(ox - W / 2 + 1.5, oz - 8, ox - W / 2 + 2.6, oz + 8, 1.2, 'wall', -1);
  // VIP booths on the right
  for (let i = 0; i < 3; i++) {
    const z = -8 + i * 6;
    wbox(b, fr, W / 2 - 3.4, z - 2, W / 2 - 0.5, z - 1.4, 0, 1.2, 0x5a1030); wbox(b, fr, W / 2 - 1.2, z - 2, W / 2 - 0.5, z + 2, 0, 1.2, 0x5a1030); wbox(b, fr, W / 2 - 3.4, z + 1.4, W / 2 - 0.5, z + 2, 0, 1.2, 0x5a1030);
    wbox(b, fr, W / 2 - 2.8, z - 0.6, W / 2 - 1.8, z + 0.6, 0, 0.75, 0xc9a75a, F.METAL);
    wbox(b, fr, W / 2 - 2.5, z - 0.2, W / 2 - 2.3, z + 0.2, 0.75, 1.1, 0xfff2cc, F.EMIT);
  }
  // elevator (front wall) + rope + truss
  wbox(b, fr, -1, D / 2 - 0.45, 1, D / 2 - 0.4, 0, 2.8, 0xb9c0c7, F.METAL);
  wbox(b, fr, -1.3, D / 2 - 0.46, 1.3, D / 2 - 0.44, 3.0, 3.6, 0x29f0ff, F.EMIT);
  for (const x of [-12, -4, 4, 12]) wbox(b, fr, x - 0.15, -D / 2 + 1, x + 0.15, D / 2 - 1, HH - 0.6, HH - 0.3, 0x2a2a30, 160);
  const mesh = new THREE.Mesh(b.build(), MAT.city);
  mesh.matrixAutoUpdate = false; mesh.updateMatrix(); mesh.receiveShadow = true;
  scene.add(mesh);
  // dance floor tiles (instanced, recoloured to the beat)
  const tiles = new THREE.InstancedMesh(new THREE.BoxGeometry(1.9, 0.04, 1.9), new THREE.MeshBasicMaterial({ color: 0xffffff }), 8 * 6);
  const m4 = new THREE.Matrix4(), col = new THREE.Color();
  let k = 0;
  for (let i = 0; i < 8; i++) for (let j = 0; j < 6; j++) { m4.makeTranslation(ox - 7 + i * 2 + 1, 0.04, oz - 9 + j * 2 + 1); tiles.setMatrixAt(k, m4); tiles.setColorAt(k, col.setRGB(1, 0.2, 0.6)); k++; }
  tiles.frustumCulled = false; scene.add(tiles);
  // LED wall
  const led = new THREE.Mesh(new THREE.PlaneGeometry(16, 4.5), new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uBeat: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform float uT; uniform float uBeat; varying vec2 vUv;
      void main(){ vec2 p = vUv * vec2(16.0, 4.5); vec2 c = floor(p * 3.0) / 3.0;
        float w = sin(c.x * 0.6 + uT * 2.0) + sin(c.y * 1.3 - uT * 3.0) + sin((c.x + c.y) * 0.4 + uT);
        vec3 col = 0.5 + 0.5 * cos(vec3(0.0, 2.1, 4.2) + w + uT * 0.5);
        float dots = step(0.25, fract(p.x * 3.0)) * step(0.25, fract(p.y * 3.0));
        gl_FragColor = vec4(col * (0.55 + uBeat * 0.6) * dots, 1.0); }`,
  }));
  led.position.set(ox, 3.5, oz - D / 2 + 0.45);
  scene.add(led);
  // lasers
  const lasers = [];
  for (let i = 0; i < 6; i++) {
    const L = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 30), new THREE.MeshBasicMaterial({ color: [0x29f0ff, 0xff2fa0, 0x3dff8b][i % 3], transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }));
    L.position.set(ox + (i < 3 ? -7 : 7), 5.5, oz - D / 2 + 2);
    scene.add(L); lasers.push(L);
  }
  const cl = {
    name: 'UNDR', mesh, tiles, led, lasers, t: 0,
    spawn: [ox, oz + D / 2 - 2.2], booth: [ox, oz - D / 2 + 5.2], bar: [ox - W / 2 + 3.6, oz],
    floor: { x0: ox - 7, x1: ox + 9, z0: oz - 9, z1: oz + 3 },
    staff: [[ox, oz - D / 2 + 2.6, 0, 'dj'], [ox - W / 2 + 1.0, oz - 2, Math.PI / 2, 'bar'], [ox - 2.2, oz + D / 2 - 1.6, Math.PI, 'bouncer']],
    lights: [ox - 6, 6, oz - 4, ox + 6, 6, oz - 4, ox - 16, 5, oz, ox + 16, 5, oz, ox, 5, oz + 8, ox, 6, oz - 12],
    npcs: [],
  };
  return cl;
}
function clubVisible(cl, on) { cl.mesh.visible = cl.tiles.visible = cl.led.visible = on; for (const L of cl.lasers) L.visible = on; }
function animateClub(cl, dt, yt) {
  cl.t += dt;
  const bpm = 124, beat = (cl.t * bpm / 60) % 1, pulse = Math.pow(1 - beat, 3);
  const c = new THREE.Color();
  for (let k = 0; k < 48; k++) {
    const i = (k / 6) | 0, j = k % 6;
    const h = ((i + j) * 0.08 + Math.floor(cl.t * bpm / 60) * 0.13) % 1;
    c.setHSL(h, 1, 0.25 + 0.35 * (((i + j + Math.floor(cl.t * 2)) % 3 === 0) ? pulse : 0.2));
    cl.tiles.setColorAt(k, c);
  }
  cl.tiles.instanceColor.needsUpdate = true;
  cl.led.material.uniforms.uT.value = cl.t; cl.led.material.uniforms.uBeat.value = pulse;
  cl.lasers.forEach((L, i) => { L.rotation.y = Math.sin(cl.t * 0.7 + i) * 0.8 + (i < 3 ? 0.4 : -0.4); L.rotation.x = 0.25 + Math.sin(cl.t * 1.3 + i * 2) * 0.2; L.visible = (Math.floor(cl.t * 2) + i) % 4 !== 0; });
  if (Math.random() < dt * 3) G.weapons.emit(cl.floor.x0 + Math.random() * 16, 0.3, cl.floor.z0 + Math.random() * 12, 0, 0.3, 0, 3, 3, 0.6, 0.5, 0.8, 0.12, -0.05, 0.6);
  void yt;
}
