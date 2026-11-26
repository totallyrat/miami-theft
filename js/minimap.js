// Minimap (top-left, rotates with the camera) + fullscreen map with tap-to-route.
import { G, clamp, dist, bus, angDiff } from './game.js';
import { WORLD } from './map.js';

const S = 0.5; // pixels per metre on the pre-rendered map
const ICONS = { shop: '$', bank: '🏦', garage: 'P', dealer: '🚗', bikeshop: '🏍', hospital: '✚', police: '👮', spray: '🎨', landmark: '★', casino: '🎰', pgarage: 'P' };
const SUB_ICONS = { ammo: '🔫', pharm: '💊', jewel: '💎', gas: '⛽', club: '🎧', cafe: '☕', hotel: '🏨', chop: '🔧' };

export class Minimap {
  constructor() {
    this.cv = document.getElementById('minimap');
    this.ctx = this.cv.getContext('2d');
    this.full = document.getElementById('fullmap');
    this.fcv = this.full.querySelector('canvas');
    this.fctx = this.fcv.getContext('2d');
    this.turnEl = document.getElementById('turn');
    this.route = null; // { x, z, label, path:[{x,z}], user }
    this.t = 0;
    this.prerender();
    this.resize();
    addEventListener('resize', () => this.resize());
    const open = (e) => { e.preventDefault(); this.openFull(); };
    this.cv.addEventListener('click', open);
    this.cv.addEventListener('touchstart', open, { passive: false });
    this.bindFull();
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.cv.width = Math.max(1, Math.round(this.cv.clientWidth * dpr)); this.cv.height = Math.max(1, Math.round(this.cv.clientHeight * dpr));
    this.dpr = dpr;
    this.t = 0; // redraw right away (resizing clears the canvas)
    if (this.isOpen) this.drawFull();
  }

  prerender() {
    const m = G.map;
    const W = Math.ceil((WORLD.maxX - WORLD.minX) * S), H = Math.ceil((WORLD.maxZ - WORLD.minZ) * S);
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const x = c.getContext('2d');
    const X = (wx) => (wx - WORLD.minX) * S, Z = (wz) => (wz - WORLD.minZ) * S;
    const rect = (r, col) => { x.fillStyle = col; x.fillRect(X(r.x0), Z(r.z0), (r.x1 - r.x0) * S, (r.z1 - r.z0) * S); };
    x.fillStyle = '#0d5f7a'; x.fillRect(0, 0, W, H);
    for (const L of m.land) rect(L, '#2b2e35');
    rect(m.sand, '#c9b27a');
    rect({ x0: 1007, z0: -900, x1: 1030, z1: 900 }, '#2f6b3f');
    for (const b of m.blocks) rect({ x0: b.x0 - 3, z0: b.z0 - 3, x1: b.x1 + 3, z1: b.z1 + 3 }, b.park ? '#2f6b3f' : '#3a3e47');
    for (const b of m.buildings) rect(b, b.kind === 'tower' ? '#565d6b' : '#4a4f5a');
    for (const p of m.pois) rect(p.rect, '#5a5468');
    for (const r of m.roadRects) rect(r, r.road.w >= 18 ? '#c7ccd4' : '#8f96a1');
    for (const r of m.bridges) rect(r, '#d8dce2');
    this.img = c;
    this.W = W; this.H = H;
  }

  // ------------------------------------------------------------ routing
  setRoute(x, z, label, user = false) {
    this.route = { x, z, label: label || 'Waypoint', path: [], user, recalc: 0 };
    this.recompute();
    if (user) G.ui.toast(`📍 Route set${label ? ': ' + label : ''}`);
  }
  clearRoute() { this.route = null; this.turnEl.style.display = 'none'; }
  recompute() {
    const r = this.route;
    if (!r) return;
    const P = G.player.char;
    const from = G.map.nearestRoad(P.x, P.z), to = G.map.nearestRoad(r.x, r.z);
    if (!from || !to) return;
    // start from whichever end of my current road leads there faster
    const e0 = from.edge, ea = G.map.nodes[e0.a], eb = G.map.nodes[e0.b];
    const goal = G.map.nodes[dist(G.map.nodes[to.edge.a].x, G.map.nodes[to.edge.a].z, r.x, r.z) < dist(G.map.nodes[to.edge.b].x, G.map.nodes[to.edge.b].z, r.x, r.z) ? to.edge.a : to.edge.b];
    const pa = G.map.findPath(ea, goal) || [], pb = G.map.findPath(eb, goal) || [];
    const len = (p, start) => { let l = dist(start.x, start.z, P.x, P.z); for (let i = 1; i < p.length; i++) l += dist(G.map.nodes[p[i - 1]].x, G.map.nodes[p[i - 1]].z, G.map.nodes[p[i]].x, G.map.nodes[p[i]].z); return l; };
    let path = pa.length && (!pb.length || len(pa, ea) <= len(pb, eb)) ? pa : pb;
    // same edge: go straight there
    if (from.edge === to.edge) path = [];
    const pts = path.map((id) => ({ x: G.map.nodes[id].x, z: G.map.nodes[id].z }));
    // drop the last node if the destination is between it and the previous one
    if (pts.length >= 2) { const a = pts[pts.length - 2], b = pts[pts.length - 1]; if (dist(a.x, a.z, to.x, to.z) + dist(to.x, to.z, b.x, b.z) < dist(a.x, a.z, b.x, b.z) + 1) pts.pop(); }
    pts.push({ x: to.x, z: to.z });
    pts.push({ x: r.x, z: r.z });
    r.path = pts;
  }

  updateRoute(dt) {
    const r = this.route;
    if (!r) return;
    const P = G.player.char;
    if (dist(P.x, P.z, r.x, r.z) < (P.vehicle ? 14 : 8)) {
      if (r.user) { G.ui.toast('📍 You have arrived'); this.clearRoute(); }
      return;
    }
    // pop passed nodes
    while (r.path.length > 2 && dist(r.path[0].x, r.path[0].z, P.x, P.z) < 12) r.path.shift();
    r.recalc -= dt;
    if (r.recalc <= 0) {
      r.recalc = 0.6;
      // off route?
      const a = r.path[0];
      if (a && segDist(P.x, P.z, P.x, P.z, a.x, a.z) > 0 && this.offRoute(P)) this.recompute();
    }
    // next turn indicator
    let txt = '';
    const pts = [{ x: P.x, z: P.z }, ...r.path];
    let acc = 0;
    for (let i = 1; i < pts.length - 1; i++) {
      acc += dist(pts[i - 1].x, pts[i - 1].z, pts[i].x, pts[i].z);
      const a1 = Math.atan2(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
      const a2 = Math.atan2(pts[i + 1].x - pts[i].x, pts[i + 1].z - pts[i].z);
      const d = angDiff(a2, a1);
      if (Math.abs(d) > 0.5 && dist(pts[i].x, pts[i].z, pts[i + 1].x, pts[i + 1].z) > 6) {
        txt = `${d > 0 ? '↰' : '↱'} ${Math.round(acc / 10) * 10} m`;
        break;
      }
    }
    if (!txt) txt = `⬆ ${Math.round(this.routeLen() / 10) * 10} m`;
    if (txt !== this._turnTxt) { this._turnTxt = txt; this.turnEl.textContent = txt + ' · ' + r.label; }
    this.turnEl.style.display = 'block';
  }
  routeLen() {
    const P = G.player.char, r = this.route;
    let l = 0, px = P.x, pz = P.z;
    for (const p of r.path) { l += dist(px, pz, p.x, p.z); px = p.x; pz = p.z; }
    return l;
  }
  offRoute(P) {
    const pts = this.route.path;
    let best = dist(P.x, P.z, pts[0].x, pts[0].z);
    for (let i = 1; i < Math.min(pts.length, 4); i++) best = Math.min(best, segDist(P.x, P.z, pts[i - 1].x, pts[i - 1].z, pts[i].x, pts[i].z));
    return best > 30;
  }

  // ------------------------------------------------------------ drawing
  update(dt) {
    // (re)size lazily: the HUD is hidden while the menu is up, so the first measurement can be 0
    const r = this.cv.clientWidth;
    if (r && Math.abs(Math.round(r * this.dpr) - this.cv.width) > 1) this.resize();
    this.updateRoute(dt);
    this.t -= dt;
    if (this.t > 0) return;
    this.t = 1 / 24; // the minimap doesn't need 60 fps
    this.draw();
    if (this.isOpen) this.drawFull();
  }

  worldToMini(wx, wz, px, pz, rot, sc, cx, cy) {
    const dx = (wx - px) * sc, dz = (wz - pz) * sc;
    const c = Math.cos(rot), s = Math.sin(rot);
    return [cx + dx * c - dz * s, cy + dx * s + dz * c];
  }

  draw() {
    const ctx = this.ctx, w = this.cv.width, h = this.cv.height;
    const P = G.player, c = P.char;
    if (P.interior || (G.homes && G.homes.at)) {
      const label = P.interior ? (P.interior.name || '🅿️ Garage') : '🏙️ ' + G.homes.at.H.name;
      ctx.fillStyle = P.interior && G.homes && P.interior === G.homes.club ? '#12091f' : '#20242b'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#fff'; ctx.font = `${13 * this.dpr}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(label, w / 2, h / 2); return;
    }
    const sp = c.vehicle ? Math.abs(c.vehicle.speed) : 0;
    const range = 120 + sp * 4; // metres from centre to edge
    const sc = (h * 0.5) / range;  // px per metre
    const rot = P.camYaw - Math.PI;
    const cx = w / 2, cy = h * 0.58;
    ctx.save();
    ctx.fillStyle = '#0d5f7a'; ctx.fillRect(0, 0, w, h);
    ctx.translate(cx, cy); ctx.rotate(rot); ctx.scale(sc / S, sc / S);
    ctx.drawImage(this.img, -(c.x - WORLD.minX) * S, -(c.z - WORLD.minZ) * S);
    ctx.restore();
    // route
    const r = this.route;
    if (r) {
      ctx.lineWidth = 5 * this.dpr; ctx.strokeStyle = '#c34dff'; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      ctx.beginPath();
      let p = this.worldToMini(c.x, c.z, c.x, c.z, rot, sc, cx, cy);
      ctx.moveTo(p[0], p[1]);
      for (const q of r.path) { p = this.worldToMini(q.x, q.z, c.x, c.z, rot, sc, cx, cy); ctx.lineTo(p[0], p[1]); }
      ctx.stroke();
      this.drawTurnArrows(ctx, [{ x: c.x, z: c.z }, ...r.path], (x, z) => this.worldToMini(x, z, c.x, c.z, rot, sc, cx, cy), rot, 1);
    }
    // POIs
    ctx.font = `${11 * this.dpr}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const p of G.map.pois) {
      const d = dist(p.cx, p.cz, c.x, c.z);
      if (d > range * 1.5) continue;
      const [x, y] = this.worldToMini(p.cx, p.cz, c.x, c.z, rot, sc, cx, cy);
      if (x < 0 || y < 0 || x > w || y > h) continue;
      this.icon(ctx, x, y, p, 1);
    }
    for (const p of this.extras()) {
      if (dist(p.cx, p.cz, c.x, c.z) > range * 1.5) continue;
      const [x, y] = this.worldToMini(p.cx, p.cz, c.x, c.z, rot, sc, cx, cy);
      if (x < 0 || y < 0 || x > w || y > h) continue;
      this.icon(ctx, x, y, p, 0.9);
    }
    // Tony's main story: the pink T (stays on the edge so you can always find it)
    const tp = G.story && G.story.pin;
    if (tp) { const [x, y] = this.worldToMini(tp.x, tp.z, c.x, c.z, rot, sc, cx, cy); const e = clampEdge(x, y, w, h, 10 * this.dpr); this.tee(ctx, e[0], e[1], 1); }
    // vehicles with sirens, cops, remote players, mission blips
    for (const v of G.vehicles.list) {
      if (!v.police || v.destroyed) continue;
      const [x, y] = this.worldToMini(v.x, v.z, c.x, c.z, rot, sc, cx, cy);
      if (x < 0 || y < 0 || x > w || y > h) continue;
      ctx.fillStyle = (G.t * 4 | 0) % 2 ? '#ff3b3b' : '#3b7bff';
      dot(ctx, x, y, (v.kind === 'heli' || v.kind === 'tank' ? 5 : 3.5) * this.dpr);
    }
    for (const o of G.npc.chars) {
      if (o.dead || o.vehicle || !(o.isCop || o.hostile)) continue;
      const [x, y] = this.worldToMini(o.x, o.z, c.x, c.z, rot, sc, cx, cy);
      if (x < 0 || y < 0 || x > w || y > h) continue;
      ctx.fillStyle = o.hostile ? '#ff3b3b' : '#6fa8ff'; dot(ctx, x, y, 2.5 * this.dpr);
    }
    if (G.net) for (const rp of G.net.remoteList()) {
      const [x, y] = this.worldToMini(rp.char.x, rp.char.z, c.x, c.z, rot, sc, cx, cy);
      ctx.fillStyle = rp.gangColor || '#ffffff';
      edgeDot(ctx, x, y, w, h, 4 * this.dpr);
    }
    const m = G.missions.active;
    if (r) { const [x, y] = this.worldToMini(r.x, r.z, c.x, c.z, rot, sc, cx, cy); ctx.fillStyle = m ? '#ffd23f' : '#c34dff'; edgeDot(ctx, x, y, w, h, 5 * this.dpr, true); }
    // player arrow
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot - (c.vehicle ? c.vehicle.yaw : c.yaw));
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5 * this.dpr;
    const a = 7 * this.dpr;
    ctx.beginPath(); ctx.moveTo(0, a); ctx.lineTo(a * 0.7, -a * 0.7); ctx.lineTo(0, -a * 0.3); ctx.lineTo(-a * 0.7, -a * 0.7); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
    // north indicator
    const [nx, ny] = this.worldToMini(c.x, c.z - range * 0.8, c.x, c.z, rot, sc, cx, cy);
    ctx.fillStyle = '#fff'; ctx.font = `bold ${10 * this.dpr}px sans-serif`;
    const nn = clampEdge(nx, ny, w, h, 9 * this.dpr);
    ctx.fillText('N', nn[0], nn[1]);
  }

  drawTurnArrows(ctx, pts, proj, rot, scale) {
    for (let i = 1; i < pts.length - 1; i++) {
      const a1 = Math.atan2(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
      const a2 = Math.atan2(pts[i + 1].x - pts[i].x, pts[i + 1].z - pts[i].z);
      if (Math.abs(angDiff(a2, a1)) < 0.5) continue;
      const [x, y] = proj(pts[i].x, pts[i].z);
      ctx.save(); ctx.translate(x, y);
      // direction of the outgoing road in canvas space
      ctx.rotate(rot + Math.atan2(pts[i + 1].z - pts[i].z, pts[i + 1].x - pts[i].x));
      const s = 7 * this.dpr * scale;
      ctx.fillStyle = '#fff'; ctx.strokeStyle = '#7a1fb0'; ctx.lineWidth = 2 * this.dpr;
      ctx.beginPath(); ctx.moveTo(s, 0); ctx.lineTo(-s * 0.6, s * 0.75); ctx.lineTo(-s * 0.2, 0); ctx.lineTo(-s * 0.6, -s * 0.75); ctx.closePath(); ctx.stroke(); ctx.fill();
      ctx.restore();
    }
  }

  // apartment towers + their private garages (not POIs, so they're collected once)
  extras() {
    if (this._extras) return this._extras;
    const out = [];
    for (const H of G.map.homes || []) {
      out.push({ type: 'home', tier: H.tier, cx: H.cx, cz: H.cz, name: H.name, ic: H.tier === 'high' ? '🏙' : '🏠' });
      if (H.garage) out.push({ type: 'pgarage', home: H, cx: H.garageX, cz: H.garageZ, name: H.name + ' garage' });
    }
    return (this._extras = out);
  }
  tee(ctx, x, y, k) {
    const r = 9 * this.dpr * k;
    ctx.fillStyle = '#ff5fa2'; dot(ctx, x, y, r);
    ctx.lineWidth = 2 * this.dpr; ctx.strokeStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = `bold ${12 * this.dpr * k}px Georgia, serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('T', x, y + 0.5);
  }
  icon(ctx, x, y, p, k) {
    const ic = p.ic || (p.sub && SUB_ICONS[p.sub]) || ICONS[p.type] || '•';
    const mine = (p.type === 'garage' && G.places && p === G.places.myGarage()) || (p.type === 'pgarage' && G.homes && G.homes.ownsIn(p.home));
    const r = 7 * this.dpr * k;
    ctx.fillStyle = p.type === 'garage' ? (mine ? '#1e6bff' : '#3a4a66') : p.type === 'pgarage' ? (mine ? '#a36bff' : '#5a3f8a') : p.type === 'home' ? (p.tier === 'high' ? '#c9a75a' : '#8a6a48') : p.type === 'casino' ? '#ff2fa0' : p.type === 'bank' ? '#2f9e44' : p.type === 'police' ? '#1c3fa8' : p.type === 'hospital' ? '#e03131' : p.type === 'shop' ? '#e8a400' : '#6a3fb5';
    dot(ctx, x, y, r);
    ctx.fillStyle = '#fff';
    ctx.font = `bold ${(ic.length > 1 ? 9 : 10) * this.dpr * k}px sans-serif`;
    ctx.fillText(ic, x, y + 0.5);
  }

  // ------------------------------------------------------------ fullscreen map
  bindFull() {
    const f = this.full, cv = this.fcv;
    f.querySelector('.close').addEventListener('click', () => this.closeFull());
    f.querySelector('.clear').addEventListener('click', () => { this.clearRoute(); this.drawFull(); });
    f.querySelector('.zin').addEventListener('click', () => { this.zoom = clamp(this.zoom * 1.4, 0.6, 6); this.drawFull(); });
    f.querySelector('.zout').addEventListener('click', () => { this.zoom = clamp(this.zoom / 1.4, 0.6, 6); this.drawFull(); });
    let down = null, moved = false, pinch = null;
    const pos = (e) => (e.touches ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : { x: e.clientX, y: e.clientY });
    const start = (e) => {
      if (e.touches && e.touches.length === 2) { pinch = { d: Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY), z: this.zoom }; return; }
      down = pos(e); moved = false;
    };
    const move = (e) => {
      if (pinch && e.touches && e.touches.length === 2) { const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); this.zoom = clamp(pinch.z * d / pinch.d, 0.6, 6); this.drawFull(); e.preventDefault(); return; }
      if (!down) return;
      const p = pos(e);
      const dx = p.x - down.x, dy = p.y - down.y;
      if (Math.abs(dx) + Math.abs(dy) > 6) moved = true;
      if (moved) { this.panX -= dx / this.fs; this.panZ -= dy / this.fs; down = p; this.drawFull(); }
      e.preventDefault();
    };
    const end = (e) => {
      if (pinch) { if (!e.touches || e.touches.length < 2) pinch = null; down = null; return; }
      if (down && !moved) {
        const rect = cv.getBoundingClientRect();
        const wx = this.panX + (down.x - rect.left - rect.width / 2) / this.fs;
        const wz = this.panZ + (down.y - rect.top - rect.height / 2) / this.fs;
        const r = this.route;
        if (r && r.user && dist(r.x, r.z, wx, wz) < 25 / this.zoom) this.clearRoute();
        else { const rd = G.map.nearestRoad(wx, wz); this.setRoute(wx, wz, G.map.districtAt(wx, wz), true); }
        this.drawFull();
      }
      down = null;
    };
    cv.addEventListener('mousedown', start); addEventListener('mousemove', move); addEventListener('mouseup', end);
    cv.addEventListener('touchstart', start, { passive: false }); cv.addEventListener('touchmove', move, { passive: false }); cv.addEventListener('touchend', end);
    cv.addEventListener('wheel', (e) => { this.zoom = clamp(this.zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15), 0.6, 6); this.drawFull(); e.preventDefault(); }, { passive: false });
  }
  openFull() {
    if (this.isOpen) return;
    this.isOpen = true; G.uiOpen = true; G.input.unlock();
    this.full.classList.add('open');
    const c = G.player.char;
    this.zoom = 1.6; this.panX = c.x; this.panZ = c.z;
    if (G.player.interior) { const g = G.places.myGarage(); this.panX = g.cx; this.panZ = g.cz; }
    this.resizeFull();
    this.drawFull();
  }
  closeFull() { this.isOpen = false; G.uiOpen = !!(G.phone && G.phone.open); this.full.classList.remove('open'); }
  toggleFull() { if (this.isOpen) this.closeFull(); else this.openFull(); }
  resizeFull() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.fcv.width = innerWidth * dpr; this.fcv.height = innerHeight * dpr; this.fdpr = dpr;
  }
  drawFull() {
    if (!this.isOpen) return;
    if (this.fcv.width !== Math.round(innerWidth * this.fdpr)) this.resizeFull();
    const ctx = this.fctx, w = this.fcv.width, h = this.fcv.height, dpr = this.fdpr;
    const base = Math.min(innerWidth / (WORLD.maxX - WORLD.minX), innerHeight / (WORLD.maxZ - WORLD.minZ));
    this.fs = base * this.zoom; // css px per metre
    const k = this.fs * dpr;
    ctx.fillStyle = '#0d5f7a'; ctx.fillRect(0, 0, w, h);
    const ox = w / 2 - (this.panX - WORLD.minX) * k, oy = h / 2 - (this.panZ - WORLD.minZ) * k;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.img, ox, oy, this.W / S * k, this.H / S * k);
    const P = (x, z) => [ox + (x - WORLD.minX) * k, oy + (z - WORLD.minZ) * k];
    this.dpr0 = this.dpr; this.dpr = dpr;
    const r = this.route;
    if (r) {
      const c = G.player.char;
      ctx.lineWidth = 5 * dpr; ctx.strokeStyle = '#c34dff'; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      ctx.beginPath(); let p = P(c.x, c.z); ctx.moveTo(p[0], p[1]);
      for (const q of r.path) { p = P(q.x, q.z); ctx.lineTo(p[0], p[1]); }
      ctx.stroke();
      this.drawTurnArrows(ctx, [{ x: c.x, z: c.z }, ...r.path], P, 0, 1.2);
      p = P(r.x, r.z); ctx.fillStyle = '#ffd23f'; dot(ctx, p[0], p[1], 8 * dpr); ctx.fillStyle = '#000'; ctx.font = `bold ${11 * dpr}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('★', p[0], p[1]);
    }
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const p of G.map.pois) { const [x, y] = P(p.cx, p.cz); this.icon(ctx, x, y, p, 1); }
    for (const p of this.extras()) { const [x, y] = P(p.cx, p.cz); this.icon(ctx, x, y, p, 1); }
    const tp = G.story && G.story.pin;
    if (tp) { const [x, y] = P(tp.x, tp.z); this.tee(ctx, x, y, 1.3); ctx.fillStyle = '#fff'; ctx.font = `bold ${11 * dpr}px sans-serif`; ctx.fillText('Tony: ' + tp.label, x, y - 20 * dpr); }
    // labels for districts
    ctx.font = `bold ${13 * dpr}px sans-serif`; ctx.fillStyle = 'rgba(255,255,255,0.55)';
    for (const [n, x, z] of [['WYNWOOD', -350, -620], ['DOWNTOWN', -80, -60], ['BRICKELL', -100, 480], ['LITTLE HAVANA', -750, 400], ['ALLAPATTAH', -950, -450], ['MIDTOWN', -490, -170], ['COCONUT GROVE', -100, 780], ['MIAMI BEACH', 850, -500], ['SOUTH BEACH', 850, 450], ['PORT', 400, 480], ['BISCAYNE BAY', 400, -480]]) { const [a, b] = P(x, z); ctx.fillText(n, a, b); }
    if (G.net) for (const rp of G.net.remoteList()) { const [x, y] = P(rp.char.x, rp.char.z); ctx.fillStyle = rp.gangColor || '#fff'; dot(ctx, x, y, 5 * dpr); ctx.fillStyle = '#fff'; ctx.font = `${10 * dpr}px sans-serif`; ctx.fillText(rp.name, x, y - 12 * dpr); }
    const c = G.player.char;
    const [px, py] = P(c.x, c.z);
    ctx.save(); ctx.translate(px, py); ctx.rotate(-(c.vehicle ? c.vehicle.yaw : c.yaw));
    const a = 9 * dpr;
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 2 * dpr;
    ctx.beginPath(); ctx.moveTo(0, a); ctx.lineTo(a * 0.7, -a * 0.7); ctx.lineTo(0, -a * 0.3); ctx.lineTo(-a * 0.7, -a * 0.7); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
    this.dpr = this.dpr0;
  }
}

function dot(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
function clampEdge(x, y, w, h, m) { return [clamp(x, m, w - m), clamp(y, m, h - m)]; }
function edgeDot(ctx, x, y, w, h, r, ring) {
  const [cx, cy] = clampEdge(x, y, w, h, r + 2);
  dot(ctx, cx, cy, r);
  if (ring) { ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke(); }
}
function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
  const t = l2 ? clamp(((px - ax) * dx + (pz - az) * dz) / l2, 0, 1) : 0;
  return Math.hypot(ax + dx * t - px, az + dz * t - pz);
}
