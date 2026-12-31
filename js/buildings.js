// Apartment towers, lobbies, elevators, apartments, gyms, rooftops, the Casino and the UNDR club.
// Exteriors + lobbies are merged into the city at load; upper floors and the club are built when you go there.
import * as THREE from './three.js';
import { openClothes } from './clothes.js';
import { openShop } from './shopui.js';
import { G, bus, clamp, dist, rand, pick, fmtMoney, escapeHtml, angDiff, Rng } from './game.js';
import { GeoBuilder, F } from './models.js';
import { MAT } from './render.js';
import { UNIT_SIZE, poiToWorld } from './map.js';
import { Character, randomPedLook } from './characters.js';
import { text, textPx, shade } from './archi.js';
import { homeLobby, local } from './venues.js';
import { dressHome, dressRoof, FACE } from './towers.js';
import * as FN from './furniture.js';
import * as K from './inkit.js';
import { gymRoom } from './gymkit.js';
import { dressFlat, flatStyle } from './flats.js';

const LOBBY_H = 5, FLOOR_H = 3.5, GOLDC = 0xc9a75a;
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
  { id: 'mojito', name: 'Mint lemonade', icon: '🍹', price: 16, hp: 12 },
  { id: 'cubalibre', name: 'Cola with lime', icon: '🥤', price: 18, hp: 10 },
  { id: 'shot', name: 'Two ginger shots', icon: '🫚', price: 12, hp: 14 },
  { id: 'champagne', name: 'Golden guava fizz', icon: '✨', price: 450, hp: 30, rain: true },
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
  const hk = H.id.length + H.id.charCodeAt(0) + H.id.charCodeAt(1), wf = FACE[H.id] ? FACE[H.id] : bd.kind === 'house' ? 255 : high ? [F.CURTAIN, F.CURTAIN + 2, F.WIN + 5, F.CURTAIN + 1][hk % 4] : F.WIN + [6, 1, 3, 5][hk % 4];
  // shell: outward quads only, so the inside is see-through from the apartments
  const front = D / 2, back = -D / 2, L = -W / 2, R = W / 2;
  wquad(b, fr, R, back, L, back, y0, h, facade, wf);      // back
  wquad(b, fr, L, back, L, front, y0, h, facade, wf);     // left
  wquad(b, fr, R, front, R, back, y0, h, facade, wf);     // right
  wquad(b, fr, L, front, R, front, LOBBY_H + y0, h, facade, wf); // front above the lobby
  wtop(b, fr, L, back, R, front, h, high ? 0x5d6168 : 0x6b6e73);
  // the front at street level and the lobby behind it
  const LD = H.LD = Math.min(14, D - 4);
  homeLobby(city, H, W, D, front - LD, LOBBY_H + y0); H.slide = { w: 4.2, h: 2.46 };
  dressHome(city, H); // its own architecture (towers.js)
  // roof parapet (+ glass rail on the fancy towers)
  wbox(b, fr, L, back, R, back + 0.3, h, h + 1.1, high ? 0xbfe6ff : 0x8d9096, high ? F.GLASS : 255);
  wbox(b, fr, L, front - 0.3, R, front, h, h + 1.1, high ? 0xbfe6ff : 0x8d9096, high ? F.GLASS : 255);
  wbox(b, fr, L, back, L + 0.3, front, h, h + 1.1, high ? 0xbfe6ff : 0x8d9096, high ? F.GLASS : 255);
  wbox(b, fr, R - 0.3, back, R, front, h, h + 1.1, high ? 0xbfe6ff : 0x8d9096, high ? F.GLASS : 255);
  // garage portal
  if (H.garage) {
    const gx = R - 5;
    wbox(b, fr, gx - 4.4, front - 0.4, gx + 4.4, front + 0.06, y0, 4.3, 0x0d0d10);
    for (let i = 0; i < 16; i++) wbox(b, fr, gx - 4.4 + i * 0.55, front + 0.02, gx - 3.85 + i * 0.55, front + 0.12, 4.05, 4.3, i % 2 ? 0x111111 : 0xffc107);
    local(d, fr, () => { d.boxMM(gx - 2.6, 4.4, front, gx + 2.6, 5.05, front + 0.1, 0x14101c); d.boxMM(gx - 2.5, 4.48, front + 0.1, gx - 1.95, 4.97, front + 0.13, 0x8f5cff, F.EMIT); text(d, 'P', gx - 2.22, 4.53, front + 0.14, 0.075, 0xffffff, F.EMIT); text(d, 'PARKING', gx + 0.35, 4.55, front + 0.12, 0.07, 0xffffff, F.EMIT); });
  }
  const lz0 = front - LD;
  if (H.office) { // one big elevator with a real opening: the doors slide (offices.js), the cab is behind
    wbox(b, fr, L + 0.3, lz0 - 0.4, -1.05, lz0, y0, LOBBY_H + y0, 0x2b2f36); wbox(b, fr, 1.05, lz0 - 0.4, R - 0.3, lz0, y0, LOBBY_H + y0, 0x2b2f36);
    wbox(b, fr, -1.05, lz0 - 0.4, 1.05, lz0, 2.95 + y0, LOBBY_H + y0, 0x2b2f36);
    officeCab(b, fr, 0, lz0 - 0.4, y0, H);
    wbox(b, fr, -1.25, lz0, 1.25, lz0 + 0.06, 2.95 + y0, 3.15 + y0, 0xc9a75a, F.METAL);              // gold frame
    for (const s of [-1, 1]) wbox(b, fr, s * 1.05 - 0.1, lz0, s * 1.05 + 0.1, lz0 + 0.06, y0, 3.15 + y0, 0xc9a75a, F.METAL);
    wbox(b, fr, 1.4, lz0, 1.62, lz0 + 0.07, 1.15, 1.6, 0x1c1c22); wbox(b, fr, 1.46, lz0 + 0.07, 1.56, lz0 + 0.09, 1.3, 1.42, 0xffd23f, F.EMIT); // call button
    wbox(b, fr, -0.45, lz0, 0.45, lz0 + 0.06, 3.3 + y0, 3.65 + y0, 0x050505); wbox(b, fr, -0.35, lz0 + 0.06, 0.35, lz0 + 0.07, 3.36 + y0, 3.58 + y0, 0xff5a2a, F.EMIT);
  }
  const dx = L + 4; // the desk (homeLobby)
  // ----- colliders: hollow shell (so you can walk into the lobby; at height they're the outer walls)
  const hh = h + 3;
  // (they reach above the rail so nothing flies into the roof; vt: the rail itself, which you can go over: moves.js)
  for (const [x0, z0, x1, z1, y] of [[L, back, R, back + 0.6, -5], [L, back, L + 0.6, front, -5], [R - 0.6, back, R, front, -5], [L, front - 0.6, -2.3, front, -5], [2.3, front - 0.6, R, front, -5], [-2.3, front - 0.6, 2.3, front, 4.2]]) wcol(city, fr, x0, z0, x1, z1, y, hh).vt = h + 1.1;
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
  dressRoof(city, H); // (towers.js)
  wcol(city, fr, -2.4, back + 0.5, 2.4, back + 4.2, y - 0.5, y + 3.3);
  if (H.roof === 'pool') {
    const [a, b2] = poiToWorld(fr, L + 3, back + 7), [c, e] = poiToWorld(fr, R - 3, Math.min(front - 7, back + 7 + 14));
    H.pool = { x0: Math.min(a, c), x1: Math.max(a, c), z0: Math.min(b2, e), z1: Math.max(b2, e), y: y - 1.1 };
  }
  const bz = front - 4;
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
  local(d, fr, () => FN.at(d, 0, y, 0, 0, () => {
    FN.rbox(d, -2.4, 0, back + 0.5, 2.4, 3.2, back + 4.2, 0.08, 0x2b2f36); for (let x = -2.3; x < 2.35; x += 0.2) if (Math.abs(x) > 1.35) d.boxMM(x - 0.05, 0.1, back + 4.2, x + 0.05, 3.0, back + 4.26, 0x9aa2aa, F.METAL); K.onWall(d, 0, back + 4.2, 0, () => K.elevator(d, { w: 1.84, h: 2.3, at: 'ROOF', col: 0xc3c9ce, frame: 0x24252b, lit: 0xff8a3a })); d.boxMM(-2.8, 3.2, back + 0.2, 2.8, 3.42, back + 4.9, 0xf4f1ea, 255, { bottom: true }); K.onWall(d, 0, back + 4.9, 0, () => { d.boxMM(-2.8, 3.17, -0.06, 2.8, 3.2, 0, 0xff8a3a, F.EMIT, { bottom: true }); });
    for (const s of [-1, 1]) { FN.rbox(d, s * 4.2 - 1.1, 0, back + 1.0, s * 4.2 + 1.1, 1.5, back + 2.8, 0.06, 0xb9c0c7, F.METAL); for (const q of [-0.5, 0.5]) d.cyl(s * 4.2 + q, 1.5, back + 1.9, 0.4, 0.06, 20, 0x24252b, F.METAL); } K.hazard(d, -2.4, back + 4.95, 2.4, back + 5.25, 0.05);
    for (const s of [-1, 1]) { d.cyl(s * (R - 1.2), 0, front - 1.2, 0.05, 1.3, 8, 0xdedad2, F.METAL); d.sphere(s * (R - 1.2), 1.4, front - 1.2, 0.14, 0.16, 0.14, 10, 8, 0xff3a2a, F.EMIT); } FN.rbox(d, L + 1, 0, front - 4, L + 1.9, 0.9, front - 2, 0.05, 0xd23a2a); K.word(d, 'FUEL', L + 1.45, 0.5, front - 1.99, 0.6, 0.2, 0xffffff, false);
  }));
  wcol(city, fr, -2.4, back + 0.5, 2.4, back + 4.2, y - 0.5, y + 3.3);
  // windsock on a pole in the corner
  wbox(d, fr, R - 1.6, front - 1.6, R - 1.45, front - 1.45, y, y + 4.2, 0xdedad2, F.METAL);
  wbox(d, fr, R - 3.2, front - 1.65, R - 1.5, front - 1.4, y + 3.6, y + 4.1, 0xff7b3a);
  H.pad = poiToWorld(fr, 0, pz); H.padYaw = H.yaw + Math.PI;
  H.roofElev = poiToWorld(fr, 0, back + 5.2);
}
// the office elevator cab behind the lobby opening (back wall at lz0b): a lit box, mirror, rail, buttons
export function officeCab(b, fr, cx, lz0b, y0, H) {
  const lit = { basic: 0x7fe0c8, mid: 0x7fd0ff, lux: 0xffd890 }[H.office] || 0xffd890, wood = H.office === 'lux' ? 0x5a3626 : H.office === 'mid' ? 0x3a4654 : 0x8a6a4c;
  local(b, fr, () => FN.at(b, cx, y0, lz0b - 2.3, 0, () => { // origin: the middle of its back wall
    b.boxMM(-1.3, -0.05, -0.15, 1.3, 3.1, 0, wood); for (const s of [-1, 1]) b.boxMM(Math.min(s * 1.15, s * 1.3), -0.05, 0, Math.max(s * 1.15, s * 1.3), 3.1, 2.3, wood);
    K.checker(b, -1.15, 0, 1.15, 2.3, 0.575, 0xf0e9dd, 0x2b2a30, F.STONE, 0.012); b.boxMM(-1.15, 2.9, 0, 1.15, 3.05, 2.3, 0x24252b, 255, { bottom: true }); for (const r of [0.42, 0.72]) for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2; b.boxMM(Math.cos(a) * r - 0.05, 2.87, 1.15 + Math.sin(a) * r - 0.05, Math.cos(a) * r + 0.05, 2.9, 1.15 + Math.sin(a) * r + 0.05, r < 0.5 ? 0xfff6e4 : lit, F.EMIT, { bottom: true }); }
    const pan = (w) => { const n = Math.round(w / 0.55); for (let i = 0; i < n; i++) FN.rbox(b, -w / 2 + i * w / n + 0.02, 0.2, 0, -w / 2 + (i + 1) * w / n - 0.02, 2.75, 0.04, 0.015, K.shade(wood, 1 + (i % 2) * 0.12), F.WOOD); b.boxMM(-w / 2, 0, 0, w / 2, 0.16, 0.05, GOLDC, F.METAL); b.boxMM(-w / 2, 2.78, 0, w / 2, 2.83, 0.05, lit, F.EMIT); b.boxMM(-w / 2 + 0.08, 0.95, 0.09, w / 2 - 0.08, 1.0, 0.13, GOLDC, F.METAL); };
    K.onWall(b, 0, 0, 0, () => { pan(2.3); FN.rbox(b, -0.62, 1.15, 0.03, 0.62, 2.5, 0.07, 0.02, GOLDC, F.METAL); b.boxMM(-0.57, 1.2, 0.07, 0.57, 2.45, 0.075, 0xc8d4dc, F.GLASS); }); K.onWall(b, -1.15, 1.15, Math.PI / 2, () => pan(2.3)); K.onWall(b, 1.15, 1.15, -Math.PI / 2, () => { pan(2.3); FN.rbox(b, -0.98, 0.95, 0.04, -0.5, 2.0, 0.09, 0.02, 0x15161b, F.METAL); for (let i = 0; i < 4; i++) { b.boxMM(-0.94, 1.02 + i * 0.23, 0.09, -0.54, 1.2 + i * 0.23, 0.097, [0xff7ab8, 0xffb35a, 0x35c6b4, 0x6a8cff][i], F.EMIT); } });
  }));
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
    const yb = document.getElementById('ytclose');
    if (yb) yb.addEventListener('click', () => this.stopDJ(true));
    bus.on('playerWasted', () => this.leaveAll());
    bus.on('playerBusted', () => this.leaveAll());
  }

  owned(unitId) { return G.save.data.homes.owned.includes(unitId); }
  ownsIn(H) { return H.office ? !!(G.save.data.office && G.save.data.office.id === H.id) : H.units.some((u) => this.owned(u.id)); }
  member(H) { return G.save.data.homes.gyms.includes(H.id); }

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
      if (dist(dx, dz, pc.x, pc.z) < 2.6) G.places.setPrompt(`${H.name} — residences${H.gym ? ' & gym' : ''}`, () => this.openRealty(H), [dx, dz]);
      const [ex, ez] = poiToWorld(fr, 0, H.lobby.elevZ), eg = dist(ex, ez, pc.x, pc.z); if (eg > 3 && eg < 13) G.tap.hint(ex, ez); // (seen from the door)
      if (dist(ex, ez, pc.x, pc.z) < 3) G.places.setPrompt('Elevator', () => this.openElevator(H, 'lobby'), [ex, ez]);
    }
    if (this.casino && this.casino.elev && dist(this.casino.elev[0], this.casino.elev[1], pc.x, pc.z) < 2.6) G.places.setPrompt('Elevator ↓ UNDR club', () => this.enterClub(), [this.casino.elev[0], this.casino.elev[1]]);
  }

  // ------------------------------------------------------------ buying
  openRealty(H) {
    const perks = [H.garage && 'a private garage for 10 cars', H.gym && 'a gym', H.roof && `a rooftop ${H.roof === 'pool' ? 'pool' : 'terrace'}`].filter(Boolean), floors = Math.max(4, Math.round(H.h / 3.5));
    openShop({ id: 'home:' + H.id, name: H.name, line: `${escapeHtml(G.map.districtAt(H.cx, H.cz) || 'Miami')}${perks.length ? `. The building has ${perks.length > 1 ? perks.slice(0, -1).join(', ') + ' and ' + perks[perks.length - 1] : perks[0]}` : ''}.`, sign: ['#2a2440', '#b0813a'], foot: 'You can sleep, change and keep a wardrobe in any home you own. Take the elevator up from the lobby.',
      items: () => H.units.map((u) => { const sz = UNIT_SIZE[u.size] || [Math.min(28, H.W - 1.2), Math.min(22, H.D - 1.2)], own = this.owned(u.id), n = u.floor === 'top' ? floors : this.floorNumber(H, u); return { id: u.id, name: u.name, price: u.price, own: own ? 'Yours' : null, sure: true, pic: `tower:${Math.round(clamp(n / floors, 0.08, 1) * 100)}:${u.size}`, tag: SIZE_NAME[u.size], desc: u.size === 'XL' ? 'The whole top of the building, with views all the way round.' : u.floor === 'top' ? 'Top floor. Nobody above you.' : `Up on floor ${n}.`, specs: [['Living space', `${Math.round(sz[0] * sz[1])} m²`, sz[0] * sz[1] / 620], ['Floor', u.floor === 'top' ? 'Top' : `${n}`, n / floors], ['Layout', SIZE_NAME[u.size]]] }; })
        .concat(H.gym ? [{ id: 'gym', name: 'Gym membership', price: GYM_PRICE, own: this.member(H) ? 'Member' : null, pic: 'gym', desc: 'Treadmills, weights and bags. Training raises your strength and stamina. You don\'t have to live here.' }] : []),
      buy: (it) => ((it.id === 'gym' ? this.buyGym(H) : this.buyUnit(H, it.id)) ? 'close' : null) });
  }

  // shared by the lobby desk and the Zamazama Estates app
  buyUnit(H, id) {
    const d = G.save.data, u = H.units.find((x) => x.id === id);
    if (!u || this.owned(u.id)) return false;
    if (!G.save.spend(u.price)) { G.ui.toast(`You need ${fmtMoney(u.price)}`); return false; }
    d.homes.owned.push(u.id); G.save.dirty();
    G.ui.bigText('NEW HOME', '#ffd27a', `${u.name}, ${H.name}`);
    G.ui.toast(`🔑 Take the elevator up to ${u.name}`);
    bus.emit('sound', 'cash'); G.guides.show('home', u.id);
    return true;
  }
  buyGym(H) {
    const d = G.save.data;
    if (!H.gym || this.member(H)) return false;
    if (!G.save.spend(GYM_PRICE)) { G.ui.toast(`You need ${fmtMoney(GYM_PRICE)}`); return false; }
    d.homes.gyms.push(H.id); G.save.dirty(); G.ui.toast(`💪 Welcome to the ${H.name} gym. Elevator → Gym.`); bus.emit('sound', 'cash'); G.guides.show('gym', H.id);
    return true;
  }

  makeUnit(H, u) { return buildApartment(H, u, this.unitY(H, u)); }
  makeGym(H) { return buildGym(H, this.gymY()); }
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
    if (H.roof) opts.push({ k: 'roof', label: H.roof === 'pool' ? '🌴 Rooftop pool' : '🌇 Rooftop terrace', ok: true });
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
    else if (dest.make) fl = this.floor(H, dest.k, dest.make); // (a floor that belongs to a job)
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
      if (f.b) { f.mesh = K.finish(this.scene, f.b); f.b = null; }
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
  // over the rail or off in a helicopter: you're not up there any more. And down onto a roof from the air: you are
  leaveRoof() { if (this.at && this.at.dest.k === 'roof') { this.deactivate(); this.at = null; G.player.char.floorRef = null; } }
  landRoof(c) {
    if (this.at || c.floorRef || c.y < 8 || G.player.interior) return;
    for (const H of this.homes) {
      if (!H.roof || c.y < H.h - 0.4 || c.y > H.h + 5 || Math.abs(c.x - H.cx) > 60 || Math.abs(c.z - H.cz) > 60) continue;
      const fl = this.floor(H, 'roof', () => roofFloor(H)), f = fl.floorRef; if (c.x < f.x0 || c.x > f.x1 || c.z < f.z0 || c.z > f.z1) continue;
      this.at = { H, fl, dest: { k: 'roof' } }; c.floorRef = f; return;
    }
  }
  leaveAll() { this.deactivate(); this.at = null; G.player.char.floorRef = null; if (this.club && G.player.interior === this.club) { this.club.npcs.forEach((c) => G.npc.remove(c)); this.club.npcs = []; clubVisible(this.club, false); G.player.interior = null; this.stopDJ(false); } }

  updateUpstairs(dt) {
    const P = G.player, pc = P.char, { H, fl, dest } = this.at;
    for (const s of fl.spots) {
      if (dist(s.x, s.z, pc.x, pc.z) > (s.r || 1.8)) continue; const was = G.places.prompt;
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
      if (G.places.prompt && G.places.prompt !== was && !G.places.prompt.at) G.places.prompt.at = [s.x, s.z];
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

  openWardrobe() { openClothes(null); }
  applyLook() {
    G.player.applyLook(G.save.data.look);
    G.save.dirty();
    if (G.net && G.net.connected) G.net.send({ t: 'look', look: G.save.data.look });
    bus.emit('sound', 'ui');
  }

  openBar() {
    openShop({ id: 'bar', name: 'The juice bar', line: 'What are you having?', sign: ['#2b1036', '#c0397a'],
      items: () => DRINKS.map((k) => ({ id: k.id, name: k.name, price: k.price, pic: { cafe: 'cafecito' }[k.id] || k.id, desc: k.rain ? 'Shake it, pop it, make it rain.' : 'Nice and easy.', specs: [['Health', `+${k.hp}`, k.hp / 30], k.buzz && ['Kick', '', k.buzz / 40]], cta: k.rain ? 'Pop it' : `Order for ${fmtMoney(k.price)}` })),
      buy: (it) => {
        const dk = DRINKS.find((x) => x.id === it.id); if (!G.save.spend(dk.price)) { G.ui.toast("You can't afford that"); return; }
        const P = G.player, pc = P.char; pc.health = Math.min(P.maxHealth(), pc.health + dk.hp);
        if (dk.rain) for (let i = 0; i < 6; i++) setTimeout(() => G.weapons.cash(pc.x, pc.y + 2, pc.z), i * 180);
        P.activity = { type: 'drink', t: 0, dur: 1.6 }; G.ui.toast(`${dk.icon} ${dk.name}`); return 'close';
      } });
  }

  // ------------------------------------------------------------ UNDR
  showClub(on) { if (on && !this.club) { this.club = buildClub(this.scene); this.club.npcs = this.club.npcs || []; } if (this.club) clubVisible(this.club, on); return this.club; } // (the Photo Studio)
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
    if (dist(cl.spawn[0], cl.spawn[1], pc.x, pc.z) < 2.6) G.places.setPrompt('Elevator ↑ Casino lobby', () => this.leaveClub(), [cl.spawn[0], cl.spawn[1]]);
    if (dist(cl.booth[0], cl.booth[1], pc.x, pc.z) < 3) G.cg.on ? G.places.setPrompt('DJ booth: next track', () => { G.audio.nextTrack(); G.ui.toast('🎧 New track'); }, [cl.booth[0], cl.booth[1]]) : G.places.setPrompt('DJ booth: play a YouTube track', () => this.openDJ(), [cl.booth[0], cl.booth[1]]);
    if (dist(cl.bar[0], cl.bar[1], pc.x, pc.z) < 3) G.places.setPrompt('Order a drink', () => this.openBar(), [cl.bar[0], cl.bar[1]]);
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
  const fr = frameOf(H), b = K.begin(new GeoBuilder()), g = new GeoBuilder(), cols = [], spots = [];
  const R = H.W / 2 - 0.65, Fz = H.D / 2 - 0.65;
  let x0, x1, z0, z1;
  if (u.size === 'XL') { x1 = R; z1 = Fz; x0 = Math.max(-R, R - 28); z0 = Math.max(-Fz, Fz - 22); }
  else { const [w, d] = UNIT_SIZE[u.size]; x1 = R; x0 = Math.max(-R, R - w); z1 = Fz; z0 = Math.max(-Fz, Fz - d); }
  const w = x1 - x0, d = z1 - z0, CH = 3.1;
  const rr = new Rng(u.id.length * 131 + Y);
  const lux = H.tier === 'high' || u.size === 'XL';
  const st = flatStyle(H), wallCol = st.wall, WD = st.wood, backWin = u.size === 'XL' && z0 === -Fz, leftWin = u.size === 'XL' && x0 === -R; // (flats.js)
  const PI = Math.PI, sofaC = st.sofa, acc = st.acc, trim = st.trim;
  // floor, ceiling + lights
  wtop(b, fr, x0, z0, x1, z1, Y + 0.006, st.floor, st.floorF || F.WOOD);
  wbox(b, fr, x0, z0, x1, z1, Y + CH, Y + CH + 0.15, 0xfafafa, 255, { bottom: true, top: false });
  const lights = [];
  for (let lx = x0 + 3; lx < x1 - 1; lx += 5) for (let lz = z0 + 3; lz < z1 - 1; lz += 5) { const [wx, wz] = W2(fr, lx, lz); for (const s of [-0.7, 0.7]) { const [qx, qz] = W2(fr, lx + s, lz); b.cyl(qx, Y + CH - 0.03, qz, 0.17, 0.03, 16, 0xffffff, F.METAL); b.cyl(qx, Y + CH - 0.035, qz, 0.13, 0.01, 14, 0xfff0d0, F.EMIT); } lights.push(wx, Y + CH - 0.4, wz); }
  // walls: right + front are always outside glass; penthouses are glass all round
  walls(b, g, fr, cols, x0, z0, x1, z1, Y, CH, { front: 'window', right: 'window', back: backWin ? 'window' : 'solid', left: leftWin ? 'window' : 'solid' }, wallCol);
  const ex = x0 + 1.6, ez = z0 + 0.2;
  const kx0 = x0 + 3.2, kx1 = Math.min(x1 - 0.5, kx0 + Math.max(3.5, w * 0.35)), kw = kx1 - kx0;
  const lz = z0 + d * 0.62, lx = x0 + Math.min(4.5, w * 0.35), bx = x1 - 2.4, bz = z1 - 3.0, wx = x1 - 0.5, bwx0 = x1 - 3.2, bwz1 = z0 + 3.0, XL = u.size === 'XL';
  const bedC = rr.pick([K.shade(acc, 0.7), K.shade(sofaC, 0.75), 0x3a4a5a]), kc = st.kit;
  let hit = [];
  local(b, fr, () => {
    // private elevator in the back-left corner
    FN.at(b, ex, Y, z0 + 0.2, 0, () => K.elevator(b, { w: 1.84, h: 2.4, at: 'HOME', col: lux ? 0xd9b45a : 0xc3c9ce, frame: lux ? 0x2f2a2c : 0x8a8d92, lit: st.glow }));
    FN.at(b, 0, Y, 0, 0, () => { hit = dressFlat(b, st, { x0, x1, z0, z1, CH, XL, lx, lz, kx0, kx1, bx, bz, bwx0, bwz1, solidBack: !backWin }); });
    // skirting + curtains in the window corners
    if (!XL) { b.boxMM(x0, Y, z0 + 0.12, x1, Y + 0.12, z0 + 0.22, 0xffffff); b.boxMM(x0 + 0.12, Y, z0, x0 + 0.22, Y + 0.12, z1, 0xffffff); }
    for (const [cx, cz, al] of [[x0 + 0.4, z1 - 0.32, 0], [x1 - 0.35, z1 - 0.32, 0], [x1 - 0.32, z1 - 0.5, 1]]) for (let i = 0; i < 7; i++) { const q = i * 0.1 * (cx > (x0 + x1) / 2 && !al ? -1 : 1) * (al ? -1 : 1); b.cyl(al ? cx + (i % 2) * 0.04 : cx + q, Y + 0.03, al ? cz + q : cz + (i % 2) * 0.04, 0.06, CH - 0.12, 7, i % 2 ? shade(st.curtain, 0.92) : st.curtain, F.CLOTH); }
    // kitchen along the back wall
    FN.kitchen(b, (kx0 + kx1) / 2, Y, z0 + 0.5, 0, kw, kc);
    if (w >= 14) { // island + stools
      const ix = (kx0 + kx1) / 2;
      FN.rbox(b, ix - 1.35, Y, z0 + 2.36, ix + 1.35, Y + 0.9, z0 + 3.04, 0.02, kc.col, 255); FN.rbox(b, ix - 1.45, Y + 0.89, z0 + 2.25, ix + 1.45, Y + 0.95, z0 + 3.3, 0.015, kc.top, F.STONE);
      for (let i = -1; i <= 1; i++) { FN.stool(b, ix + i * 0.85, Y, z0 + 3.6, 0.7, sofaC, trim); FN.pendant(b, ix + i * 0.85, Y + CH, z0 + 2.75, 1.0, trim, 0.17); }
      b.cyl(ix - 0.9, Y + 0.95, z0 + 2.7, 0.17, 0.07, 16, 0xf4f1ea, 255, 'y', 0.22); for (let i = 0; i < 5; i++) b.sphere(ix - 0.9 + Math.cos(i * 1.3) * 0.09, Y + 1.03, z0 + 2.7 + Math.sin(i * 1.3) * 0.09, 0.05, 0.05, 0.05, 8, 6, [0xff8a2a, 0xffd23f][i % 2]);
    }
    // living room
    FN.rug(b, (x0 + lx) / 2 + 0.6, Y + 0.012, lz + 0.2, 0, Math.max(3, lx - x0 - 0.4), 3.9, shade(acc, 0.55), shade(wallCol, 0.92));
    FN.tvUnit(b, x0 + 0.47, Y, lz, PI / 2, { col: WD, tv: 2.0 });
    FN.sofa(b, lx + 0.42, Y, lz + 0.05, -PI / 2, { w: 3.1, col: sofaC, pillow: acc, chaise: 1 });
    FN.table(b, lx - 1.25, Y, lz - 0.2, 0, { round: true, w: 0.95, h: 0.36, col: lux ? st.stone[0] : WD, flag: lux ? F.STONE : F.WOOD, leg: trim });
    b.boxMM(lx - 1.4, Y + 0.36, lz - 0.35, lx - 1.12, Y + 0.39, lz - 0.14, 0x3a5a8a); b.boxMM(lx - 1.38, Y + 0.39, lz - 0.33, lx - 1.14, Y + 0.41, lz - 0.16, acc); b.cyl(lx - 1.05, Y + 0.36, lz - 0.02, 0.05, 0.09, 10, 0xf4f1ea);
    FN.armchair(b, lx - 1.35, Y, lz - 1.75, 0.25, { col: shade(acc, 0.85) }); FN.floorLamp(b, lx + 0.6, Y, lz - 1.85, PI * 0.75, trim);
    if (!XL) { FN.shelf(b, x0 + 0.36, Y, z1 - 2.3, PI / 2, { w: 1.5, h: 2.1, col: WD, seed: rr.int(0, 9) }); FN.art(b, x0 + 0.21, Y + 1.25, z0 + d * 0.3, PI / 2, 1.3, 1.0, Math.floor(rr.range(0, 4))); }
    FN.plant(b, x0 + 0.8, Y, z1 - 0.95, { kind: 2, h: 2.1 }); FN.plant(b, x1 - 0.75, Y, z1 - 1.0, { kind: 1, h: 1.2, pot: acc }); FN.plant(b, lx + 0.8, Y, lz + 1.95, { kind: 0, h: 1.4, pot: lux ? 0x23252c : 0xc9774a });
    // dining table
    if (w >= 12) {
      const dx = x0 + w * 0.55, dz = z0 + Math.min(d * 0.35, 4.5) + (w >= 14 ? 1.1 : 0);
      FN.table(b, dx, Y, dz, 0, { w: 2.2, d: 1.05, col: WD });
      for (const [cx, a] of [[-0.6, 0], [0.6, 0]]) { FN.chair(b, dx + cx, Y, dz - 0.72, a, sofaC); FN.chair(b, dx + cx, Y, dz + 0.72, a + PI, sofaC); }
      FN.pendant(b, dx, Y + CH, dz, 1.15, acc, 0.32); b.cyl(dx, Y + 0.75, dz, 0.07, 0.2, 12, 0xf4f1ea, 255, 'y', 0.04); for (let i = 0; i < 5; i++) b.sphere(dx + Math.cos(i * 1.26) * 0.07, Y + 1.03 + (i % 2) * 0.05, dz + Math.sin(i * 1.26) * 0.07, 0.045, 0.045, 0.045, 7, 5, [0xff7ab8, 0xffffff][i % 2]);
    }
    // bedroom corner: a slatted screen behind the headboard
    FN.rug(b, bx, Y + 0.012, bz + 0.3, 0, 3.4, 2.4, shade(bedC, 0.8), 0xe9e2d6);
    FN.bed(b, bx, Y, bz - 0.1, 0, { col: bedC, throw: acc, frame: WD });
    for (const s of d > 10 ? [-1, 1] : [-1]) FN.nightstand(b, bx + s * 1.36, Y, bz - 0.95, 0, WD);
    for (let i = 0; i < 22; i++) { const q = bx - 1.75 + i * 0.185; if (q < x1 - 1.2) b.boxMM(q, Y, bz - 1.52, q + 0.06, Y + 2.3, bz - 1.44, WD, F.WOOD); } b.boxMM(bx - 1.75, Y + 2.3, bz - 1.54, x1 - 1.2, Y + 2.36, bz - 1.42, WD, F.WOOD);
    FN.wardrobe(b, wx, Y, z0 + 4.5, -PI / 2, 2.2, shade(st.kit.col, 1.05));
    // bathroom
    b.boxMM(bwx0, Y, z0, bwx0 + 0.15, Y + CH, bwz1, wallCol, F.STUCCO); b.boxMM(bwx0, Y, bwz1 - 0.15, x1 - 1.4, Y + CH, bwz1, wallCol, F.STUCCO); b.boxMM(x1 - 1.4, Y + 2.2, bwz1 - 0.15, x1, Y + CH, bwz1, wallCol, F.STUCCO);
    b.boxMM(x1 - 1.46, Y, bwz1 - 0.18, x1 - 1.38, Y + 2.24, bwz1 + 0.03, 0xffffff); b.boxMM(x1 - 1.4, Y + 2.16, bwz1 - 0.18, x1, Y + 2.24, bwz1 + 0.03, 0xffffff);
    b.boxMM(bwx0 + 0.15, Y + 0.012, z0, x1, Y + 0.02, bwz1 - 0.15, 0xdfe4e2, F.STONE); FN.bathroom(b, bwx0 + 1.62, Y, z0 + 1.62, 0);
    if (!XL && bwx0 - kx1 > 2.4) FN.art(b, (kx1 + bwx0) / 2, Y + 1.2, z0 + 0.21, 0, Math.min(1.6, bwx0 - kx1 - 0.8), 1.1, Math.floor(rr.range(0, 4)));
    // penthouse extras: piano, pool table, bar cart
    if (XL) {
      const px = (x0 + x1) / 2, pz = (z0 + z1) / 2;
      FN.piano(b, px - 2.4, Y, pz - 0.6, PI); FN.rug(b, px - 2.4, Y + 0.012, pz - 0.6, 0, 4.2, 4.2, 0x3a2a3a, 0xcdbfa8, true);
      FN.poolTable(b, px + 2.4, Y, pz - 0.4, 0); FN.pendant(b, px + 1.9, Y + CH, pz - 0.4, 1.1, trim, 0.24); FN.pendant(b, px + 2.9, Y + CH, pz - 0.4, 1.1, trim, 0.24);
      FN.barCart(b, x0 + 3, Y, z1 - 1.5, PI); FN.stool(b, x0 + 2.2, Y, z1 - 2.4, 0.72, sofaC, trim);
    }
  });
  spots.push({ k: 'elev', ...xz(fr, ex, ez + 1.3) });
  spots.push({ k: 'fridge', ...xz(fr, kx1 - 0.45, z0 + 1.6) });
  cols.push(box2(fr, kx0, z0, kx1, z0 + 0.95, Y - 0.5, Y + 1));
  if (w >= 14) { const ix = (kx0 + kx1) / 2; cols.push(box2(fr, ix - 1.4, z0 + 2.3, ix + 1.4, z0 + 3.1, Y - 0.5, Y + 1)); }
  spots.push({ k: 'tv', ...xz(fr, x0 + 2, lz) });
  cols.push(box2(fr, lx, lz - 1.5, lx + 0.9, lz + 1.6, Y - 0.5, Y + 0.9)); cols.push(box2(fr, lx - 0.85, lz + 0.65, lx, lz + 1.6, Y - 0.5, Y + 0.5));
  if (w >= 12) { const dx = x0 + w * 0.55, dz = z0 + Math.min(d * 0.35, 4.5) + (w >= 14 ? 1.1 : 0); cols.push(box2(fr, dx - 1.1, dz - 0.55, dx + 1.1, dz + 0.55, Y - 0.5, Y + 0.8)); }
  spots.push({ k: 'bed', ...xz(fr, bx - 1.7, bz + 0.4), lie: xz(fr, bx, bz + 0.85), yaw: H.yaw, r: 2.2 });
  cols.push(box2(fr, bx - 1.1, bz - 1.35, bx + 1.1, bz + 1.0, Y - 0.5, Y + 0.7)); cols.push(box2(fr, bx - 1.75, bz - 1.55, x1 - 1.2, bz - 1.4, Y - 0.5, Y + 2.3));
  spots.push({ k: 'wardrobe', ...xz(fr, wx - 1.4, z0 + 4.5) });
  cols.push(box2(fr, wx - 0.45, z0 + 3.4, wx + 0.25, z0 + 5.6, Y - 0.5, Y + 2.3));
  cols.push(box2(fr, bwx0, z0, bwx0 + 0.15, bwz1, Y - 0.5, Y + CH)); cols.push(box2(fr, bwx0, bwz1 - 0.15, x1 - 1.4, bwz1, Y - 0.5, Y + CH));
  if (XL) { const px = (x0 + x1) / 2, pz = (z0 + z1) / 2; cols.push(box2(fr, px - 3.2, pz - 1.5, px - 1.6, pz + 0.4, Y - 0.5, Y + 1)); cols.push(box2(fr, px + 1.1, pz - 1.15, px + 3.7, pz + 0.35, Y - 0.5, Y + 1)); spots.push({ k: 'bar', ...xz(fr, x0 + 3, z1 - 2.5) }); }
  for (const [a0, b0, a1, b1, h] of hit) cols.push(box2(fr, a0, b0, a1, b1, Y - 0.5, Y + h));
  const [cx0, cz0] = poiToWorld(fr, x0, z0), [cx1, cz1] = poiToWorld(fr, x1, z1);
  const spawn = poiToWorld(fr, ex, ez + 1.4);
  return { b, glassGeo: g.build(), cols, spots, lights, y: Y, spawn, spawnYaw: H.yaw, floorRef: { y: Y, x0: Math.min(cx0, cx1), x1: Math.max(cx0, cx1), z0: Math.min(cz0, cz1), z1: Math.max(cz0, cz1) } };
}
export const xz = (fr, lx, lz) => { const [x, z] = poiToWorld(fr, lx, lz); return { x, z }; };
export function box2(fr, lx0, lz0, lx1, lz1, y0, y1) { const [a, b] = poiToWorld(fr, lx0, lz0), [c, d] = poiToWorld(fr, lx1, lz1); return [Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d), y0, y1]; }

const GYM_COL = [0xff4f9a, 0x2fd0e8, 0xff8a3c, 0x9a7bff, 0x4fe08a, 0xffd23f];
function buildGym(H, Y) {
  const fr = frameOf(H), b = K.begin(new GeoBuilder()), g = new GeoBuilder(), cols = [], spots = [], lights = [], CH = 3.1, c = GYM_COL[(H.id.charCodeAt(0) + H.id.length) % GYM_COL.length];
  const R = Math.min(12, H.W / 2 - 0.65), Fz = H.D / 2 - 0.65, x0 = -R, x1 = R, z1 = Fz, z0 = Math.max(-Fz, Fz - 16), ex = 1.1;
  wtop(b, fr, x0, z0, x1, z1, Y + 0.01, 0x26272c, F.RUBBER); wbox(b, fr, x0, z0, x1, z1, Y + CH, Y + CH + 0.15, 0x2c2e36, 255, { bottom: true, top: false });
  for (let lx = x0 + 3; lx < x1; lx += 6) for (const lz of [z0 + 3, z1 - 3]) { const [wx, wz] = W2(fr, lx, lz); lights.push(wx, Y + CH - 0.4, wz); }
  walls(b, g, fr, cols, x0, z0, x1, z1, Y, CH, { front: 'window', right: 'solid', left: 'solid', back: 'solid' }, 0x363841);
  let room = null;
  local(b, fr, () => FN.at(b, 0, Y, 0, 0, () => {
    room = gymRoom(b, x0 + 0.2, z0 + 0.2, x1 - 0.2, z1 - 0.2, CH, { col: c, word: ['NO DAYS OFF', 'ONE MORE REP', 'STRONGER', 'KEEP MOVING'][H.id.length % 4] });
    K.onWall(b, 0, z0 + 0.19, 0, () => { FN.at(b, ex, 0, 0, 0, () => K.elevator(b, { w: 1.84, h: 2.4, at: 'GYM', col: 0xc3c9ce, frame: 0x24252b, lit: c })); b.boxMM(x0, 0, 0, ex - 1.45, 0.9, 0.03, K.shade(c, 0.45)); b.boxMM(ex + 1.45, 0, 0, x1, 0.9, 0.03, K.shade(c, 0.45)); K.clock(b, ex + 2.1, 2.3, 0.2); FN.rbox(b, ex + 2.7, 1.5, 0, ex + 4.6, 2.6, 0.06, 0.03, 0x15161b, F.METAL); K.monitor(b, ex + 3.65, 2.05, 0.06, 1.75, 0.98, 3); });
  }));
  for (const s of room.spots) { const q = Object.assign({}, s, xz(fr, s.x, s.z), { yaw: H.yaw + s.yaw }); if (s.lie) q.lie = xz(fr, s.lie[0], s.lie[1]); spots.push(q); }
  for (const [a0, b0, a1, b1, h] of room.solids) cols.push(box2(fr, a0, b0, a1, b1, Y - 0.5, Y + h));
  spots.push({ k: 'elev', ...xz(fr, ex, z0 + 1.8) });
  const [cx0, cz0] = poiToWorld(fr, x0, z0), [cx1, cz1] = poiToWorld(fr, x1, z1);
  return { b, glassGeo: g.build(), cols, spots, lights, y: Y, spawn: poiToWorld(fr, ex, z0 + 2.2), spawnYaw: H.yaw, floorRef: { y: Y, x0: Math.min(cx0, cx1), x1: Math.max(cx0, cx1), z0: Math.min(cz0, cz1), z1: Math.max(cz0, cz1) } };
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
  return { cols: [], spots, lights, y: H.h, spawn: H.roofElev, spawnYaw: H.yaw, floorRef: { roof: true, y: H.h, x0: Math.min(cx0, cx1), x1: Math.max(cx0, cx1), z0: Math.min(cz0, cz1), z1: Math.max(cz0, cz1) } };
}

// ================================================================= UNDR (lives in the "interior dimension")
function buildClub(scene) {
  const ox = 7200, oz = 0, W = 44, D = 32, HH = 7;
  const b = K.begin(new GeoBuilder()), city = G.city, PI = Math.PI, hw = W / 2, hd = D / 2, PK = 0xff2fa0, CY = 0x29f0ff, VI = 0x8a4bff, BLK = 0x17151d, CON = 0x3a3842;
  const solidBox = (x0, z0, x1, z1, h) => city.collider(ox + x0, oz + z0, ox + x1, oz + z1, h, 'wall', -1);
  for (const r of [[-hw, -hd, hw, -hd + 0.4], [-hw, hd - 0.4, hw, hd], [-hw, -hd, -hw + 0.4, hd], [hw - 0.4, -hd, hw, hd]]) solidBox(...r, HH);
  b.push(new THREE.Matrix4().makeTranslation(ox, 0, oz));
  const wall = (x, z, a, fn) => K.onWall(b, x, z, a, fn);
  // ---- raw concrete, a black ceiling full of light, polished floor with glowing seams
  b.boxMM(-hw, -0.2, -hd, hw, 0, hd, 0x1c1a22); K.checker(b, -hw + 0.4, -hd + 0.4, hw - 0.4, hd - 0.4, 2, 0x26232d, 0x211f28, F.STONE, 0.008); b.boxMM(-hw, HH, -hd, hw, HH + 0.3, hd, 0x131118, 255, { bottom: true });
  for (const [x, z, a, w] of [[0, -hd + 0.4, 0, W], [0, hd - 0.4, PI, W], [-hw + 0.4, 0, PI / 2, D], [hw - 0.4, 0, -PI / 2, D]]) wall(x, z, a, () => { b.boxMM(-w / 2, 0, -0.4, w / 2, HH, 0, CON, F.STUCCO); for (let q = -w / 2 + 1; q < w / 2; q += 2) { FN.rbox(b, q - 0.94, 0.1, 0, q + 0.94, 2.9, 0.08, 0.03, 0x2b2832, F.CLOTH); FN.rbox(b, q - 0.94, 3.05, 0, q + 0.94, HH - 0.5, 0.08, 0.03, 0x24212b, F.CLOTH); } b.boxMM(-w / 2, 2.94, 0, w / 2, 3.0, 0.1, PK, F.EMIT); b.boxMM(-w / 2, 0, 0, w / 2, 0.06, 0.1, VI, F.EMIT); });
  // five arches of light over the dance floor, pink running into cyan
  [[-9.4, PK], [-6.2, 0xe03fc0], [-3, 0xb05cf0], [0.2, 0x5c9cff], [3.4, CY]].forEach(([z, c]) => { const X = 9.2, pts = [[-X, 0], [-X, 4.6], [-X + 1.8, 6.3], [X - 1.8, 6.3], [X, 4.6], [X, 0]]; for (let k = 1; k < pts.length; k++) { const [ax, ay] = pts[k - 1], [cx, cy] = pts[k], L = Math.hypot(cx - ax, cy - ay); b.push(new THREE.Matrix4().makeTranslation(ax + 1, ay, z).multiply(new THREE.Matrix4().makeRotationZ(-Math.atan2(cx - ax, cy - ay)))); b.boxMM(-0.16, 0, -0.16, 0.16, L, 0.16, BLK, F.METAL); for (const s of [-1, 1]) { b.boxMM(-0.05, 0, s > 0 ? 0.16 : -0.18, 0.05, L, s > 0 ? 0.18 : -0.16, c, F.EMIT); b.boxMM(s > 0 ? 0.16 : -0.18, 0, -0.05, s > 0 ? 0.18 : -0.16, L, 0.05, c, F.EMIT); } b.pop(); } for (const s of [-X, X]) { FN.rbox(b, s + 1 - 0.35, 0, z - 0.35, s + 1 + 0.35, 0.3, z + 0.35, 0.05, BLK, F.METAL); solidBox(s + 1 - 0.3, z - 0.3, s + 1 + 0.3, z + 0.3, 4); } });
  // the mirror ball, trusses with moving heads
  b.cyl(1, HH - 0.9, -3, 0.02, 0.9, 6, 0x8a8f96, F.METAL); for (let i = 0; i < 14; i++) for (let k = 0; k < 24; k++) { const th = (i + 0.5) / 14 * PI, a = k / 24 * PI * 2, y = HH - 1.55 + Math.cos(th) * 0.66, r = Math.sin(th) * 0.66; b.push(new THREE.Matrix4().makeTranslation(1 + Math.cos(a) * r, y, -3 + Math.sin(a) * r).multiply(new THREE.Matrix4().makeRotationY(-a)).multiply(new THREE.Matrix4().makeRotationZ(PI / 2 - th))); b.boxMM(-0.03, -0.07, -0.08 * Math.max(0.3, Math.sin(th)), 0.03, 0.07, 0.08 * Math.max(0.3, Math.sin(th)), [0xe9f2ff, 0xb9c8dc, 0xffffff, 0xcdb8f0][(i * 5 + k * 3) % 4], (i + k) % 5 ? F.GLASS : F.EMIT); b.pop() }
  for (const x of [-13.5, 14.5]) { for (const [dx, dy] of [[-0.2, 0], [0.2, 0], [0, 0.34]]) b.cyl(x + dx, HH - 0.8 + dy, -hd + 1, 0.04, D - 2, 8, 0x8a8f96, F.METAL, 'z'); for (let z = -hd + 1.5, k = 0; z < hd - 1.5; z += 0.8, k++) { b.push(new THREE.Matrix4().makeTranslation(x, HH - 0.8, z).multiply(new THREE.Matrix4().makeRotationX(k % 2 ? 0.8 : -0.8))); b.boxMM(-0.2, -0.02, -0.02, 0.2, 0.02, 0.02, 0x8a8f96, F.METAL); b.pop(); } for (const z of [-11, -6, -1, 4, 9]) { FN.rbox(b, x - 0.16, HH - 1.12, z - 0.12, x + 0.16, HH - 0.84, z + 0.12, 0.04, BLK); b.sphere(x, HH - 1.24, z, 0.17, 0.2, 0.17, 16, 10, BLK, F.METAL); b.cyl(x, HH - 1.46, z, 0.12, 0.03, 16, [PK, CY, VI][Math.abs(z) % 3], F.EMIT); } }
  // ---- the stage: black steps edged in light, an angular booth with a lit front, stacks of speakers either side of the wall
  FN.rbox(b, -9, 0, -hd + 0.4, 9, 0.9, -hd + 6, 0.05, BLK, 255); b.boxMM(-9.02, 0.78, -hd + 6, 9.02, 0.84, -hd + 6.03, PK, F.EMIT); b.boxMM(-9.02, 0.1, -hd + 6, 9.02, 0.13, -hd + 6.03, VI, F.EMIT); K.floor(b, -8.8, -hd + 0.6, 8.8, -hd + 5.8, 0.91, 0x2a2733, F.RUBBER); solidBox(-9, -hd, 9, -hd + 6, 0.9); for (let k = 0; k < 3; k++) FN.rbox(b, 9, 0, -hd + 3.4, 10.4 - k * 0.45, 0.3 + k * 0.3, -hd + 5.4, 0.02, 0x2b2832);
  b.hexa([[-3.2, 0.9, -hd + 3.3], [3.2, 0.9, -hd + 3.3], [2.6, 0.9, -hd + 4.5], [-2.6, 0.9, -hd + 4.5], [-3.2, 2.0, -hd + 3.3], [3.2, 2.0, -hd + 3.3], [2.8, 2.0, -hd + 4.7], [-2.8, 2.0, -hd + 4.7]], BLK); for (let k = 0; k < 9; k++) { const y = 1.0 + k * 0.105, w = 2.45 + k * 0.02; b.boxMM(-w, y, -hd + 4.55 + k * 0.022, w, y + 0.035, -hd + 4.58 + k * 0.022, [PK, 0xe03fc0, 0xb05cf0, 0x5c9cff, CY][Math.min(4, (k / 2) | 0)], F.EMIT); } K.onWall(b, 0, -hd + 4.74, 0, () => { FN.rbox(b, -1.05, 1.2, -0.05, 1.05, 1.8, 0.02, 0.03, BLK); K.word(b, 'UNDR', 0, 1.3, 0.03, 1.7, 0.4, 0xffffff, true); });
  for (const s of [-1, 1]) { FN.rbox(b, s * 1.35 - 0.5, 2.0, -hd + 3.6, s * 1.35 + 0.5, 2.1, -hd + 4.4, 0.02, 0x2a2c33, F.METAL); b.cyl(s * 1.35, 2.1, -hd + 4.0, 0.3, 0.03, 32, 0x15161b, F.METAL); b.cyl(s * 1.35, 2.13, -hd + 4.0, 0.1, 0.006, 20, s < 0 ? PK : CY, F.EMIT); b.boxMM(s * 1.35 + 0.36, 2.1, -hd + 3.7, s * 1.35 + 0.42, 2.12, -hd + 4.3, 0x3dff8b, F.EMIT); for (let k = 0; k < 3; k++) { FN.rbox(b, s * 8.4 - 0.85, 0.9 + k * 1.35, -hd + 0.9, s * 8.4 + 0.85, 2.2 + k * 1.35, -hd + 2.2, 0.05, 0x1b1a20); for (const q of [-0.4, 0.4]) { b.cyl(s * 8.4 + q, 1.55 + k * 1.35, -hd + 2.2, 0.34, 0.04, 28, 0x34333c, F.RUBBER, 'z'); b.cyl(s * 8.4 + q, 1.55 + k * 1.35, -hd + 2.23, 0.12, 0.05, 18, 0x55545e, F.METAL, 'z'); } } } FN.rbox(b, -0.55, 2.0, -hd + 3.55, 0.55, 2.14, -hd + 4.45, 0.02, 0x2a2c33, F.METAL); for (let k = 0; k < 12; k++) b.boxMM(-0.45 + (k % 6) * 0.16, 2.14, -hd + 3.7 + ((k / 6) | 0) * 0.35, -0.38 + (k % 6) * 0.16, 2.17, -hd + 3.78 + ((k / 6) | 0) * 0.35, [PK, CY, 0xffd23f][k % 3], F.EMIT);
  // ---- the bar: ribbed glowing front, marble top, shelves of bottles with light behind them, stools
  FN.rbox(b, -hw + 1.5, 0, -8, -hw + 2.55, 1.08, 8, 0.06, 0x2a2434); for (let k = 0; k < 53; k++) b.cyl(-hw + 2.56, 0.12, -7.85 + k * 0.302, 0.07, 0.86, 10, k % 2 ? 0x5a2f8a : 0x6a35a0); b.boxMM(-hw + 2.5, 0.04, -7.95, -hw + 2.62, 0.1, 7.95, CY, F.EMIT); FN.rbox(b, -hw + 1.4, 1.08, -8.1, -hw + 2.75, 1.18, 8.1, 0.03, 0xe9e2ee, F.STONE); b.boxMM(-hw + 2.66, 1.03, -8, -hw + 2.7, 1.07, 8, PK, F.EMIT, { bottom: true }); for (let i = 0; i < 9; i++) FN.stool(b, -hw + 3.35, 0, -7.2 + i * 1.8, 0.8, i % 2 ? 0x8a2a6a : 0x3a2a6a, 0xc9a75a); solidBox(-hw + 1.5, -8, -hw + 2.7, 8, 1.2);
  wall(-hw + 0.48, 0, PI / 2, () => { FN.rbox(b, -8.2, 0, 0, 8.2, 0.95, 0.42, 0.03, BLK); b.boxMM(-8.2, 1.0, 0, 8.2, 4.3, 0.05, 0x3a2050, 255); for (let c = 0; c < 6; c++) { const x0 = -8.0 + c * 2.7, col2 = [PK, 0xd048d0, VI, 0x5c7cff, 0x3fb8ff, CY][c]; b.boxMM(x0, 1.15, 0.05, x0 + 2.5, 4.15, 0.07, K.shade(col2, 0.55), F.EMIT); for (let r = 0; r < 4; r++) { b.boxMM(x0, 1.2 + r * 0.74, 0.06, x0 + 2.5, 1.24 + r * 0.74, 0.34, 0xe9e2ee, F.GLASS); for (let k = 0; k < 8; k++) { const h = 0.26 + ((k * 3 + r + c) % 4) * 0.05, x = x0 + 0.2 + k * 0.3; b.cyl(x, 1.24 + r * 0.74, 0.2, 0.052, h, 10, [0x1f5a3a, 0x8a3a14, 0xd9b45a, 0x2a3a6a, 0x9a1f3a, 0xe9e9f2][(k * 5 + r * 3 + c) % 6], F.GLASS); b.cyl(x, 1.24 + r * 0.74 + h, 0.2, 0.02, 0.09, 8, 0xc9a75a, F.METAL); } } } });
  for (let i = 0; i < 6; i++) { const z = -7 + i * 2.8; b.cyl(-hw + 2.1, 2.6, z, 0.012, HH - 2.6, 5, BLK); b.sphere(-hw + 2.1, 2.5, z, 0.18, 0.2, 0.18, 16, 10, i % 2 ? 0xffb0dc : 0xb8f2ff, F.EMIT); }
  // ---- VIP: three curved velvet booths on a step, gold tables, bottles in ice, a rope in front
  b.boxMM(hw - 6.6, 0, -11, hw - 0.4, 0.02, 7, 0x3a1838, F.CARPET); for (let i = 0; i < 3; i++) { const z = -8 + i * 6, cx = hw - 2.6, R = 2.0; for (let k = 0; k < 13; k++) { const a = -PI * 0.62 + k / 12 * PI * 1.24, x = cx + Math.cos(a) * R, zz = z + Math.sin(a) * R; FN.at(b, x, 0, zz, PI / 2 - a, () => { FN.rbox(b, -0.27, 0.1, -0.4, 0.27, 0.48, 0.28, 0.07, 0x7a1f58, F.CLOTH); FN.rbox(b, -0.27, 0.4, 0.16, 0.27, 1.25, 0.42, 0.09, k % 2 ? 0x8a2464 : 0x952a6e, F.CLOTH); }); } b.cyl(cx - 0.2, 0, z, 0.32, 0.05, 28, 0xc9a75a, F.METAL); b.cyl(cx - 0.2, 0.05, z, 0.06, 0.6, 14, 0xc9a75a, F.METAL); b.cyl(cx - 0.2, 0.65, z, 0.62, 0.05, 36, 0x1b1a22, F.STONE); b.cyl(cx - 0.2, 0.69, z, 0.64, 0.02, 36, 0xc9a75a, F.METAL); b.cyl(cx - 0.35, 0.71, z + 0.1, 0.12, 0.2, 20, 0xc3c8ce, F.METAL, 'y', 0.16); b.cyl(cx - 0.35, 0.78, z + 0.1, 0.045, 0.32, 10, 0x1f5a3a, F.GLASS); b.cyl(cx + 0.1, 0.71, z - 0.2, 0.05, 0.12, 12, 0xffd8a0, F.EMIT); solidBox(cx + 0.9, z - 1.4, hw - 0.4, z + 1.4, 1.2); solidBox(cx - 0.7, z - 2.4, hw - 0.4, z - 1.5, 1.2); solidBox(cx - 0.7, z + 1.5, hw - 0.4, z + 2.4, 1.2); solidBox(cx - 0.75, z - 0.5, cx + 0.35, z + 0.5, 0.8); wall(hw - 0.48, z, -PI / 2, () => { K.flamingo(b, 0, 3.5, 0.1, 1.5, [PK, CY, VI][i]); }); }
  K.rope(b, [[hw - 6.4, -10.8], [hw - 6.4, -7.4]], 0x8a2464); K.rope(b, [[hw - 6.4, -5], [hw - 6.4, -1.4]], 0x8a2464); K.rope(b, [[hw - 6.4, 1], [hw - 6.4, 4.6]], 0x8a2464);
  // ---- the way in: the elevator at the end of a short tunnel of light, high tables, the name in neon
  wall(0, hd - 0.4, PI, () => { K.elevator(b, { w: 2.0, h: 2.6, at: 'UP', col: 0x8a8f9a, frame: BLK, lit: CY }); K.word(b, 'UNDR', 0, 4.1, 0.12, 6.5, 1.5, PK, true); b.boxMM(-3.6, 3.86, 0.1, 3.6, 3.9, 0.14, CY, F.EMIT); }); for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { const x = s * (6 + k * 2.6), z = hd - 3.2 + (k % 2) * 1.2; b.cyl(x, 0, z, 0.28, 0.04, 24, 0xc9a75a, F.METAL); b.cyl(x, 0.04, z, 0.045, 1.02, 12, 0xc9a75a, F.METAL); b.cyl(x, 1.06, z, 0.4, 0.05, 30, 0x2a2434, F.STONE); b.cyl(x + 0.12, 1.11, z, 0.03, 0.13, 10, k % 2 ? 0xff9ad0 : 0x9af0ff, F.EMIT, 'y', 0.05); solidBox(x - 0.3, z - 0.3, x + 0.3, z + 0.3, 1.1); } for (const s of [-1, 1]) { FN.sofa(b, s * 15.5, 0, hd - 1.3, PI, { w: 4, d: 1.0, col: 0x3a2a6a, pillow: PK }); solidBox(s * 15.5 - 2.1, hd - 1.9, s * 15.5 + 2.1, hd - 0.4, 0.6); }
  b.pop();
  const mesh = K.finish(scene, b, { show: true });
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
  led.position.set(ox, 3.9, oz - D / 2 + 0.52);
  scene.add(led);
  // lasers
  const lasers = [];
  for (let i = 0; i < 6; i++) {
    const L = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 30), new THREE.MeshBasicMaterial({ color: [0x29f0ff, 0xff2fa0, 0x3dff8b][i % 3], transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }));
    L.position.set(ox + (i < 3 ? -7 : 7), 5.5, oz - D / 2 + 2);
    scene.add(L); lasers.push(L);
  }
  const cl = {
    name: 'UNDR', mesh, tiles, led, lasers, t: 0, mood: { sky: 0xb9a0ff, amb: 0.75, lamp: 0xff8ad8, pow: 1.2, tint: [0.98, 0.9, 1.1] },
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
