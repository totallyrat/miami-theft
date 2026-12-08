// Turns the map data into geometry. Everything static is merged per 200 m chunk:
// the whole city renders in ~10-20 draw calls. Also owns the static collision grid.
import * as THREE from './three.js';
import { GeoBuilder, F, palm, tree, lamp } from './models.js';
import { MAT } from './render.js';
import { Rng, G } from './game.js';
import { SIDEWALK, poiToWorld, WORLD, HIDEOUT, JEWEL } from './map.js';
import { buildFueraHouse, buildFueraBlock, buildFueraEdge, buildPatio, buildTaco, buildHopCity, buildHideout, buildReserve } from './fuera.js';
import { buildHomeExterior, buildCasinoExterior } from './buildings.js';
import { buildArch, buildPlaza, buildSpan, text, textPx } from './archi.js';
import { buildOutskirts } from './outskirts.js';
import { buildGovTowerExterior } from './govbh.js';
import { buildSpot } from './spots.js';
import { buildMetro } from './metro.js';
import { buildAirport } from './airport.js';

const CHUNK = 200;
const CELL = 20;
const ASPHALT = 0x3b3e44, WALK = 0xb9b5ad, CURB = 0x8d8a84, GRASS = 0x5f9e4c, SANDC = 0xf0dca6, CONCRETE = 0xa7a39b;
const ROOF = 0x6b6e73;

export class City {
  constructor(map, scene, quality) {
    this.map = map;
    this.scene = scene;
    this.q = quality;
    this.rng = new Rng(77);
    this.chunkB = new Map();
    this.colliders = [];
    this.grid = new Map();
    this.meshes = [];
    this.details = [];
    this.lampPos = []; // street-lamp heads (Ultra lights the nearest ones at night)
    this.ultra = !!(G.R && G.R.ultra);
    this.extra = this.ultra && !!(G.R && G.R.q.details); // Ultra (Performance) skips the extra clutter
    this.interiors = [];
    this.setDistances(quality);
    this.build();
  }
  // how far away the small props and the shop interiors are still drawn. Ultra's draw distance is huge, but
  // bike racks and café tables 450 m away are sub-pixel: they only cost triangles (and shadow-map time)
  setDistances(q) {
    this.detailDist = q.ultra && !q.perf ? q.draw * 0.3 + CHUNK * 0.7 : q.draw * 0.45 + CHUNK * 0.7;
    this.interiorDist = Math.min(this.detailDist, 200);
  }

  // ------------------------------------------------------------ helpers
  B(x, z) {
    const k = Math.floor(x / CHUNK) + ',' + Math.floor(z / CHUNK);
    let b = this.chunkB.get(k);
    if (!b) { b = new GeoBuilder(); this.chunkB.set(k, b); }
    return b;
  }
  // small props live in a separate "detail" mesh per chunk that is switched off in the distance
  D(x, z) {
    const k = 'd' + Math.floor(x / CHUNK) + ',' + Math.floor(z / CHUNK);
    let b = this.chunkB.get(k);
    if (!b) { b = new GeoBuilder(); this.chunkB.set(k, b); }
    return b;
  }
  // shop interiors seen through the windows (Ultra): their own mesh per chunk that is drawn only up close and
  // never goes into the sun's shadow map (they sit inside buildings, so they can't cast a visible shadow anyway)
  I(x, z) {
    const k = 'i' + Math.floor(x / CHUNK) + ',' + Math.floor(z / CHUNK);
    let b = this.chunkB.get(k);
    if (!b) { b = new GeoBuilder(); this.chunkB.set(k, b); }
    return b;
  }
  // see-through glass (storefronts, lobbies, balcony rails) - Ultra only, one transparent mesh per chunk
  Gl(x, z) {
    const k = 'g' + Math.floor(x / CHUNK) + ',' + Math.floor(z / CHUNK);
    let b = this.chunkB.get(k);
    if (!b) { b = new GeoBuilder(); this.chunkB.set(k, b); }
    return b;
  }
  update(cam) {
    const d2 = this.detailDist * this.detailDist;
    for (let i = 0; i < this.details.length; i++) {
      const m = this.details[i];
      const dx = m.userData.cx - cam.x, dz = m.userData.cz - cam.z;
      m.visible = dx * dx + dz * dz < d2;
    }
    const i2 = this.interiorDist * this.interiorDist;
    for (let i = 0; i < this.interiors.length; i++) {
      const m = this.interiors[i];
      const dx = m.userData.cx - cam.x, dz = m.userData.cz - cam.z;
      m.visible = dx * dx + dz * dz < i2;
    }
  }
  collider(x0, z0, x1, z1, h, kind = 'wall', y0 = -5) {
    const c = { x0: Math.min(x0, x1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), z1: Math.max(z0, z1), h, y0, kind, on: true, id: this.colliders.length };
    this.colliders.push(c);
    for (let i = Math.floor(c.x0 / CELL); i <= Math.floor(c.x1 / CELL); i++)
      for (let j = Math.floor(c.z0 / CELL); j <= Math.floor(c.z1 / CELL); j++) {
        const k = i * 100000 + j;
        let a = this.grid.get(k);
        if (!a) this.grid.set(k, (a = []));
        a.push(c);
      }
    return c;
  }
  removeCollider(c) {
    c.on = false;
    for (let i = Math.floor(c.x0 / CELL); i <= Math.floor(c.x1 / CELL); i++)
      for (let j = Math.floor(c.z0 / CELL); j <= Math.floor(c.z1 / CELL); j++) {
        const a = this.grid.get(i * 100000 + j);
        if (a) { const k = a.indexOf(c); if (k >= 0) a.splice(k, 1); }
      }
    const k = this.colliders.indexOf(c);
    if (k >= 0) this.colliders.splice(k, 1);
  }
  // quad on the ground (y), split into chunk tiles so culling still works
  groundRect(x0, z0, x1, z1, y, col, flag = 255) {
    for (let cx = Math.floor(x0 / CHUNK) * CHUNK; cx < x1; cx += CHUNK)
      for (let cz = Math.floor(z0 / CHUNK) * CHUNK; cz < z1; cz += CHUNK) {
        const a = Math.max(x0, cx), b = Math.min(x1, cx + CHUNK), c = Math.max(z0, cz), d = Math.min(z1, cz + CHUNK);
        if (b - a < 0.01 || d - c < 0.01) continue;
        this.B((a + b) / 2, (c + d) / 2).quad([a, y, d], [b, y, d], [b, y, c], [a, y, c], col, flag);
      }
  }
  // local->world box for POI interiors (yaw multiple of 90 deg keeps it axis aligned)
  poiBox(poi, lx0, lz0, lx1, lz1, y0, h, col, flag = 255, collide = true, o) {
    const [ax, az] = poiToWorld(poi, lx0, lz0), [bx, bz] = poiToWorld(poi, lx1, lz1);
    const x0 = Math.min(ax, bx), x1 = Math.max(ax, bx), z0 = Math.min(az, bz), z1 = Math.max(az, bz);
    this.B((x0 + x1) / 2, (z0 + z1) / 2).boxMM(x0, y0, z0, x1, y0 + h, z1, col, flag, o);
    if (collide) return this.collider(x0, z0, x1, z1, y0 + h, 'wall', y0);
    return null;
  }

  // ------------------------------------------------------------ queries
  // push a circle out of static boxes. returns number of contacts; writes normal + depth of the deepest into out
  collideCircle(x, z, r, y, out) {
    out.x = x; out.z = z; out.nx = 0; out.nz = 0; out.hit = 0;
    for (let iter = 0; iter < 2; iter++) {
      const i0 = Math.floor((out.x - r) / CELL), i1 = Math.floor((out.x + r) / CELL);
      const j0 = Math.floor((out.z - r) / CELL), j1 = Math.floor((out.z + r) / CELL);
      let moved = false;
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
        const a = this.grid.get(i * 100000 + j);
        if (!a) continue;
        for (let k = 0; k < a.length; k++) {
          const c = a[k];
          if (!c.on || y > c.h - 0.25 || y + 1.6 < c.y0) continue;
          const px = out.x < c.x0 ? c.x0 : out.x > c.x1 ? c.x1 : out.x;
          const pz = out.z < c.z0 ? c.z0 : out.z > c.z1 ? c.z1 : out.z;
          let dx = out.x - px, dz = out.z - pz;
          let d2 = dx * dx + dz * dz;
          if (d2 >= r * r) continue;
          let d = Math.sqrt(d2), nx, nz, pen;
          if (d < 1e-5) { // centre inside box: push out along smallest axis
            const l = out.x - c.x0, rr = c.x1 - out.x, t = out.z - c.z0, bb = c.z1 - out.z;
            const m = Math.min(l, rr, t, bb);
            if (m === l) { nx = -1; nz = 0; pen = l + r; } else if (m === rr) { nx = 1; nz = 0; pen = rr + r; }
            else if (m === t) { nx = 0; nz = -1; pen = t + r; } else { nx = 0; nz = 1; pen = bb + r; }
          } else { nx = dx / d; nz = dz / d; pen = r - d; }
          out.x += nx * pen; out.z += nz * pen;
          out.nx += nx; out.nz += nz; out.hit++;
          moved = true;
        }
      }
      if (!moved) break;
    }
    if (out.hit) { const l = Math.hypot(out.nx, out.nz) || 1; out.nx /= l; out.nz /= l; }
    return out.hit;
  }

  // the highest box top under a circle (a roof you can set a helicopter down on), counting only tops at or below
  // maxY; -Infinity if there's none
  topAt(x, z, r, maxY = Infinity) {
    let top = -Infinity;
    const i0 = Math.floor((x - r) / CELL), i1 = Math.floor((x + r) / CELL);
    const j0 = Math.floor((z - r) / CELL), j1 = Math.floor((z + r) / CELL);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const a = this.grid.get(i * 100000 + j);
      if (!a) continue;
      for (let k = 0; k < a.length; k++) {
        const c = a[k];
        if (!c.on || c.h > maxY || c.h <= top) continue;
        if (x + r < c.x0 || x - r > c.x1 || z + r < c.z0 || z - r > c.z1) continue;
        top = c.h;
      }
    }
    return top;
  }

  // ray vs static boxes (3D, boxes extend from y0 to h). returns distance or Infinity
  raycast(ox, oy, oz, dx, dy, dz, maxD) {
    let best = maxD;
    const stamp = (this._stamp = (this._stamp || 0) + 1);
    const step = CELL * 0.5;
    const n = Math.ceil(maxD / step) + 1;
    for (let s = 0; s <= n; s++) {
      const t = Math.min(s * step, maxD);
      if (t > best + CELL) break;
      const px = ox + dx * t, pz = oz + dz * t;
      for (let ii = -1; ii <= 1; ii++) for (let jj = -1; jj <= 1; jj++) {
        const a = this.grid.get((Math.floor(px / CELL) + ii) * 100000 + Math.floor(pz / CELL) + jj);
        if (!a) continue;
        for (let k = 0; k < a.length; k++) {
          const c = a[k];
          if (!c.on || c._s === stamp) continue;
          c._s = stamp;
          const hit = rayBox(ox, oy, oz, dx, dy, dz, c.x0, c.y0, c.z0, c.x1, c.h, c.z1);
          if (hit < best) best = hit;
        }
      }
    }
    return best;
  }

  // ------------------------------------------------------------ build
  build() {
    const m = this.map;
    const q = this.q;
    // land + seawalls
    for (const L of m.land) {
      this.groundRect(L.x0, L.z0, L.x1, L.z1, 0, ASPHALT);
      this.seawall(L.x0, L.z0, L.x1, L.z0, 0, -1);
      this.seawall(L.x1, L.z0, L.x1, L.z1, 1, 0);
      this.seawall(L.x0, L.z1, L.x1, L.z1, 0, 1);
      this.seawall(L.x0, L.z0, L.x0, L.z1, -1, 0);
    }
    // the beach: sand, Lummus park, Ocean Drive palms
    const S = m.sand;
    this.groundRect(S.x0, S.z0, S.x1, S.z1, 0.04, SANDC);
    this.plate(1007, -900, 1030, 900, GRASS, false);
    for (let z = -880; z < 880; z += 16 / q.palms) {
      if (Math.abs(((z + 880) % 110) - 0) < 10) continue;
      this.palmAt(1012 + (z % 3), z, 7 + (Math.abs(z) % 4));
      if (this.rng.chance(0.5)) this.palmAt(1025, z + 7, 8 + (Math.abs(z) % 3));
    }
    for (let z = -860; z < 880; z += 150) this.lifeguard(1075, z + 40);
    for (let z = -880; z < 880; z += 23) if (this.rng.chance(0.55)) this.umbrella(1045 + this.rng.range(0, 55), z + this.rng.range(0, 10));
    // bayfront promenade on the mainland
    // bayfront promenade, cut open wherever a causeway or bridge leaves the mainland
    const cuts = m.roadRects.filter((r) => r.x0 < 140 && r.x1 > 120 && r.road.dir === 'EW').map((r) => [r.z0 - 1, r.z1 + 1]).sort((a, b) => a[0] - b[0]);
    let pz = -900;
    for (const [c0, c1] of [...cuts, [900, 900]]) { if (c0 - pz > 2) this.plate(120, pz, 140, c0, 0xc9c1b2, true); pz = Math.max(pz, c1); }
    for (let z = -880; z < 880; z += 20 / q.palms) if (Math.abs(((z + 880) % 110)) > 14 && !cuts.some(([c0, c1]) => z > c0 - 3 && z < c1 + 3)) this.palmAt(131, z, 8);
    // blocks
    for (const b of m.blocks) this.block(b);
    // buildings
    for (const bd of m.buildings) this.building(bd);
    for (const sp of m.spans || []) buildSpan(this, sp);
    // POIs
    for (const p of m.pois) this.poi(p);
    // roads: markings, bridges, furniture
    for (const e of m.edges) this.markings(e);
    for (const br of m.bridges) this.bridge(br);
    buildMetro(this);
    buildAirport(this);
    this.furniture();
    if (this.ultra) this.ultraStreets();
    this.port();
    buildHideout(this);
    buildFueraEdge(this);
    buildOutskirts(this);
    for (const r of m.ramps) this.ramp(r);
    // world bounds
    const W = { x0: WORLD.minX + 20, x1: WORLD.maxX, z0: WORLD.minZ, z1: WORLD.maxZ };
    this.collider(W.x0 - 10, W.z0, W.x0, W.z1, 99, 'bound');
    this.collider(W.x1, W.z0, W.x1 + 10, W.z1, 99, 'bound');
    this.collider(W.x0, W.z0 - 10, W.x1, W.z0, 99, 'bound');
    this.collider(W.x0, W.z1, W.x1, W.z1 + 10, 99, 'bound');
    // meshes
    let tris = 0;
    const glassMat = new THREE.MeshStandardMaterial({ color: 0xcfe6f5, roughness: 0.05, metalness: 0.5, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide });
    // Nothing reads city vertex data back on the CPU (collisions + raycasts use the collider grid), so each array is
    // dropped once it's on the GPU. On Ultra that's ~200 MB of JS memory: a big deal for Safari's tab limit on iPads.
    const freeOnUpload = function () { this.array = null; };
    for (const [k, b] of this.chunkB) {
      if (!b.count) continue;
      const geo = b.build();
      for (const n in geo.attributes) geo.attributes[n].onUpload(freeOnUpload);
      tris += b.count / 3;
      b.P = b.N = b.C = null; // free the build buffers as we go
      if (k[0] === 'g') {
        const gm = new THREE.Mesh(geo, glassMat);
        gm.matrixAutoUpdate = false; gm.updateMatrix(); gm.renderOrder = 3;
        const [cx, cz] = k.slice(1).split(',').map(Number);
        gm.userData.cx = (cx + 0.5) * CHUNK; gm.userData.cz = (cz + 0.5) * CHUNK;
        this.scene.add(gm); this.meshes.push(gm); this.details.push(gm);
        continue;
      }
      const mesh = new THREE.Mesh(geo, MAT.city);
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      mesh.receiveShadow = this.ultra;
      mesh.castShadow = this.ultra && k[0] !== 'i' && !(G.R.q.perf && k[0] === 'd'); // perf: props don't cast
      this.scene.add(mesh);
      this.meshes.push(mesh);
      if (k[0] === 'd' || k[0] === 'i') {
        const [cx, cz] = k.slice(1).split(',').map(Number);
        mesh.userData.cx = (cx + 0.5) * CHUNK; mesh.userData.cz = (cz + 0.5) * CHUNK;
        (k[0] === 'i' ? this.interiors : this.details).push(mesh);
      }
    }
    this.chunkB.clear();
    this.tris = tris;
    console.log('city: chunks', this.meshes.length, 'tris', tris | 0, 'colliders', this.colliders.length);
  }

  seawall(x0, z0, x1, z1, nx, nz) {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.ceil(len / CHUNK);
    for (let i = 0; i < n; i++) {
      const ax = x0 + (x1 - x0) * i / n, az = z0 + (z1 - z0) * i / n, bx = x0 + (x1 - x0) * (i + 1) / n, bz = z0 + (z1 - z0) * (i + 1) / n;
      const b = this.B((ax + bx) / 2 + nx, (az + bz) / 2 + nz);
      // quad(a,b,bTop,aTop) faces (-dz, dx); flip if that points inward
      if (-(bz - az) * nx + (bx - ax) * nz > 0) b.quad([ax, -3, az], [bx, -3, bz], [bx, 0, bz], [ax, 0, az], CONCRETE);
      else b.quad([bx, -3, bz], [ax, -3, az], [ax, 0, az], [bx, 0, bz], CONCRETE);
    }
  }

  // raised slab (sidewalk-like)
  plate(x0, z0, x1, z1, col, curb = true, y = 0.15) {
    this.groundRect(x0, z0, x1, z1, y, col);
    const b = this.B((x0 + x1) / 2, (z0 + z1) / 2);
    b.quad([x0, 0, z1], [x1, 0, z1], [x1, y, z1], [x0, y, z1], CURB);
    b.quad([x1, 0, z0], [x0, 0, z0], [x0, y, z0], [x1, y, z0], CURB);
    b.quad([x1, 0, z1], [x1, 0, z0], [x1, y, z0], [x1, y, z1], CURB);
    b.quad([x0, 0, z0], [x0, 0, z1], [x0, y, z1], [x0, y, z0], CURB);
  }

  block(bk) {
    const s = SIDEWALK;
    const o = { x0: bk.x0 - s, x1: bk.x1 + s, z0: bk.z0 - s, z1: bk.z1 + s };
    const y = 0.15;
    // sidewalk ring
    this.groundRect(o.x0, o.z0, o.x1, bk.z0, y, WALK);
    this.groundRect(o.x0, bk.z1, o.x1, o.z1, y, WALK);
    this.groundRect(o.x0, bk.z0, bk.x0, bk.z1, y, WALK);
    this.groundRect(bk.x1, bk.z0, o.x1, bk.z1, y, WALK);
    const b = this.B(bk.cx, bk.cz);
    b.quad([o.x0, 0, o.z1], [o.x1, 0, o.z1], [o.x1, y, o.z1], [o.x0, y, o.z1], CURB);
    b.quad([o.x1, 0, o.z0], [o.x0, 0, o.z0], [o.x0, y, o.z0], [o.x1, y, o.z0], CURB);
    b.quad([o.x1, 0, o.z1], [o.x1, 0, o.z0], [o.x1, y, o.z0], [o.x1, y, o.z1], CURB);
    b.quad([o.x0, 0, o.z0], [o.x0, 0, o.z1], [o.x0, y, o.z1], [o.x0, y, o.z0], CURB);
    const d = bk.district;
    const gcol = d === 'fuera' ? 0x8a8070 : bk.park ? GRASS : d === 'havana' || d === 'grove' ? 0x7aa35a : d === 'beach' ? 0xd8d0bf : d === 'wynwood' || d === 'industrial' ? 0x8f8b84 : 0xa9a59c;
    this.groundRect(bk.x0, bk.z0, bk.x1, bk.z1, y, gcol);
    if (bk.land === 'fuera') { buildFueraBlock(this, bk); return; } // courts, empty lots, burnt-out cars
    if (bk.park) this.park(bk);
    if (bk.plazas) for (const lot of bk.plazas) buildPlaza(this, bk, lot);
  }

  park(bk) {
    const r = this.rng, q = this.q;
    const b = this.B(bk.cx, bk.cz);
    // paths
    b.box(bk.cx, 0.15, bk.cz, bk.x1 - bk.x0, 0.04, 3, 0xd7cdb8);
    b.box(bk.cx, 0.15, bk.cz, 3, 0.04, bk.z1 - bk.z0, 0xd7cdb8);
    // fountain
    b.cyl(bk.cx, 0.15, bk.cz, 3.2, 0.6, 10, 0xd8d2c4);
    b.cyl(bk.cx, 0.2, bk.cz, 2.8, 0.58, 10, 0x2ea6c9, F.EMIT);
    b.cyl(bk.cx, 0.15, bk.cz, 0.4, 2.2, 6, 0xd8d2c4);
    this.collider(bk.cx - 3.2, bk.cz - 3.2, bk.cx + 3.2, bk.cz + 3.2, 0.75, 'fountain');
    const n = Math.floor(((bk.x1 - bk.x0) * (bk.z1 - bk.z0)) / 260 * q.palms);
    for (let i = 0; i < n; i++) {
      const x = r.range(bk.x0 + 3, bk.x1 - 3), z = r.range(bk.z0 + 3, bk.z1 - 3);
      if (Math.abs(x - bk.cx) < 4 || Math.abs(z - bk.cz) < 4) continue;
      if (r.chance(0.6)) this.palmAt(x, z, r.range(6, 10)); else this.treeAt(x, z, r.range(5, 8));
    }
    for (let i = 0; i < 4; i++) this.bench(bk.cx + (i < 2 ? -8 : 8), bk.cz + (i % 2 ? 2.5 : -2.5), 0);
  }

  lampAt(x, z, ang) {
    lamp(this.D(x, z), x, z, ang);
    this.lampPos.push(x + Math.cos(ang) * 1.2, 6.2, z + Math.sin(ang) * 1.2);
  }
  palmAt(x, z, h) {
    palm(this.D(x, z), x, z, h, 0.06 + (Math.abs(x * 13 + z * 7) % 10) / 60, (x * 0.37 + z * 0.11) % 6.28);
    this.collider(x - 0.3, z - 0.3, x + 0.3, z + 0.3, h, 'pole');
  }
  treeAt(x, z, h) {
    tree(this.D(x, z), x, z, h, [0x3f8f3a, 0x4c9a41, 0x2f7d36][Math.abs(Math.floor(x + z)) % 3]);
    this.collider(x - 0.3, z - 0.3, x + 0.3, z + 0.3, h, 'pole');
  }
  bench(x, z, rot) {
    const b = this.D(x, z);
    b.box(x, 0.15, z, rot ? 0.6 : 2.0, 0.45, rot ? 2.0 : 0.6, 0x8a5a33);
  }
  lifeguard(x, z) {
    const b = this.B(x, z);
    const c = [0xff5fa2, 0x3fd0ff, 0xffd23f, 0x7cf08a][Math.abs(Math.floor(z)) % 4];
    for (const [dx, dz] of [[-1.2, -1.2], [1.2, -1.2], [-1.2, 1.2], [1.2, 1.2]]) b.box(x + dx, 0, z + dz, 0.2, 2.2, 0.2, 0xeeeeee);
    b.box(x, 2.2, z, 3.2, 0.2, 3.2, 0xdddddd);
    b.box(x, 2.4, z, 2.8, 2.0, 2.8, c);
    b.box(x, 4.4, z, 3.4, 0.3, 3.4, 0xffffff);
    b.box(x, 2.0, z + 2.0, 1.6, 0.15, 1.6, 0xdddddd);
    this.collider(x - 1.6, z - 1.6, x + 1.6, z + 1.6, 4.6, 'wall');
  }
  umbrella(x, z) {
    const b = this.D(x, z);
    b.box(x, 0, z, 0.08, 2.2, 0.08, 0xffffff);
    b.cyl(x, 2.0, z, 1.5, 0.5, 8, [0xff5fa2, 0x3fd0ff, 0xffd23f, 0xff7b3a, 0x8f6bff][Math.abs(Math.floor(x * 3 + z)) % 5], 255, 'y', 0.05);
    b.box(x + 1.2, 0.05, z, 0.8, 0.02, 1.8, [0xffffff, 0x3fd0ff, 0xff5fa2][Math.abs(Math.floor(z)) % 3]);
  }

  // ------------------------------------------------------------ buildings
  building(bd) {
    if (bd.home) { buildHomeExterior(this, bd); return; } // apartment towers have lobbies, floors, garages
    if (bd.spot) { buildSpot(this, bd); return; }          // mission places (Salazar's warehouse, La Brisa, safe houses)
    if (bd.kind === 'fuera') { buildFueraHouse(this, bd); return; }
    if (bd.kind === 'mansion') { this.mansion(bd); return; }
    buildArch(this, bd); // everything else: see archi.js
  }

  mansion(bd) {
    const b = this.B((bd.x0 + bd.x1) / 2, (bd.z0 + bd.z1) / 2);
    const { x0, x1, z0, z1 } = bd;
    const cx = (x0 + x1) / 2;
    const y0 = 0.15, h = bd.h;
    b.boxMM(x0, y0, z0, x1, y0 + h * 0.6, z1, bd.col, 255);
    b.boxMM(x0 + 2, y0 + h * 0.6, z0 + 2, x1 - 4, y0 + h, z1 - 1, bd.col, 255);
    b.boxMM(x0, y0 + h * 0.6, z1 - 0.2, x1, y0 + h * 0.6 + 0.15, z1 + 1.5, 0xffffff);
    b.boxMM(x0 + 1, y0 + 0.5, z1 + 0.02, x1 - 1, y0 + h * 0.55, z1 + 0.04, 0x26415a, F.EMIT, { top: false });
    const pz = z0 < 0 ? z0 - 5 : z1 + 3;
    b.boxMM(cx - 4, 0.17, Math.min(pz, pz + 0), cx + 4, 0.2, pz + 3, 0x2ec8e8, F.EMIT, { bottom: false });
    this.palmAt(x0 - 1.5, (z0 + z1) / 2, 8);
    this.palmAt(x1 + 1.5, (z0 + z1) / 2, 7);
    this.collider(x0, z0, x1, z1, y0 + h + 3, 'building');
  }

  // ------------------------------------------------------------ roads
  markings(e) {
    const m = this.map;
    const A = m.nodes[e.a], B = m.nodes[e.b];
    const s0 = A.size + 1.5, s1 = e.len - B.size - 1.5;
    if (s1 - s0 < 4) return;
    const px = -e.dz, pz = e.dx; // perpendicular
    const y = 0.02;
    const line = (off, t0, t1, wdt, col) => {
      const ax = A.x + e.dx * t0 + px * off, az = A.z + e.dz * t0 + pz * off;
      const bx = A.x + e.dx * t1 + px * off, bz = A.z + e.dz * t1 + pz * off;
      const hw = wdt / 2;
      const b = this.D((ax + bx) / 2, (az + bz) / 2);
      const p = [[ax - px * hw, y, az - pz * hw], [ax + px * hw, y, az + pz * hw], [bx + px * hw, y, bz + pz * hw], [bx - px * hw, y, bz - pz * hw]];
      b.quad(p[0], p[1], p[2], p[3], col); // perp = left of travel, so this winding faces up
    };
    const len = s1 - s0;
    const bridge = !m.onLandRect(A.x + e.dx * (s0 + len / 2), A.z + e.dz * (s0 + len / 2));
    if (e.lanes === 2) {
      line(-0.18, s0, s1, 0.16, 0xe8c23a); line(0.18, s0, s1, 0.16, 0xe8c23a);
      for (let t = s0; t < s1 - 3; t += 9) { line(3.6, t, t + 3, 0.14, 0xe8e8e8); line(-3.6, t, t + 3, 0.14, 0xe8e8e8); }
    } else {
      for (let t = s0; t < s1 - 3; t += 8) line(0, t, t + 3, 0.15, bridge ? 0xe8c23a : 0xe8e8e8);
    }
    // crosswalks in the busy parts of town
    const busy = (x, z) => { const k = (x > 650) || (x > -270 && x < 140 && z < 660); return k; };
    for (const [N, t, dir] of [[A, A.size + 0.8, 1], [B, e.len - B.size - 0.8, -1]]) {
      if (N.edges.length < 3 || !busy(N.x, N.z) || bridge) continue;
      for (let k = -e.w / 2 + 1; k < e.w / 2 - 0.5; k += 1.6) line(k + 0.4, t - 1.4 * (dir > 0 ? 0 : 1), t + 1.4 * (dir > 0 ? 1 : 0), 0.6, 0xf0f0f0);
    }
  }

  bridge(br) {
    const m = this.map;
    const r = br.road;
    const ns = r.dir === 'NS';
    // deck
    const b = this.B((br.x0 + br.x1) / 2, (br.z0 + br.z1) / 2);
    const len = ns ? br.z1 - br.z0 : br.x1 - br.x0;
    const pieces = Math.ceil(len / CHUNK);
    for (let i = 0; i < pieces; i++) {
      const a = i / pieces, c = (i + 1) / pieces;
      const x0 = ns ? br.x0 : br.x0 + len * a, x1 = ns ? br.x1 : br.x0 + len * c;
      const z0 = ns ? br.z0 + len * a : br.z0, z1 = ns ? br.z0 + len * c : br.z1;
      this.B((x0 + x1) / 2, (z0 + z1) / 2).boxMM(x0, -0.9, z0, x1, 0, z1, CONCRETE, 255, { topCol: ASPHALT });
    }
    // pillars
    for (let t = 15; t < len - 5; t += 36) {
      if (ns) this.B(br.x0, br.z0 + t).boxMM(br.x0 + 1.5, -4, br.z0 + t - 0.8, br.x1 - 1.5, -0.9, br.z0 + t + 0.8, 0x8a867e);
      else this.B(br.x0 + t, br.z0).boxMM(br.x0 + t - 0.8, -4, br.z0 + 1.5, br.x0 + t + 0.8, -0.9, br.z1 - 1.5, 0x8a867e);
    }
    // rails with gaps where other roads join
    const gaps = { a: [], b: [] }; // a = min side, b = max side
    for (const n of m.nodes) {
      const along = ns ? n.z : n.x, across = ns ? n.x : n.z;
      if (Math.abs(across - r.at) > 0.5) continue;
      const lo = ns ? br.z0 : br.x0, hi = ns ? br.z1 : br.x1;
      if (along < lo - 1 || along > hi + 1) continue;
      for (const eid of n.edges) {
        const e = m.edges[eid];
        if (e.road === r) continue;
        const dir = e.a === n.id ? 1 : -1;
        const side = ns ? e.dx * dir : e.dz * dir;
        (side < 0 ? gaps.a : gaps.b).push([along - e.w / 2 - 1, along + e.w / 2 + 1]);
      }
    }
    for (const [side, at] of [['a', ns ? br.x0 : br.z0], ['b', ns ? br.x1 : br.z1]]) {
      let segs = [[ns ? br.z0 : br.x0, ns ? br.z1 : br.x1]];
      for (const [g0, g1] of gaps[side]) {
        const out = [];
        for (const [s0, s1] of segs) { if (g1 <= s0 || g0 >= s1) out.push([s0, s1]); else { if (g0 > s0) out.push([s0, g0]); if (g1 < s1) out.push([g1, s1]); } }
        segs = out;
      }
      for (const [s0, s1] of segs) {
        if (s1 - s0 < 1) continue;
        const pieces2 = Math.ceil((s1 - s0) / CHUNK);
        for (let i = 0; i < pieces2; i++) {
          const a = s0 + (s1 - s0) * i / pieces2, c = s0 + (s1 - s0) * (i + 1) / pieces2;
          const t = side === 'a' ? 0 : -0.5;
          if (ns) { this.B(at, (a + c) / 2).boxMM(at + t, 0, a, at + t + 0.5, 1.0, c, 0xe6e2da); this.collider(at + t, a, at + t + 0.5, c, 1.1, 'rail'); }
          else { this.B((a + c) / 2, at).boxMM(a, 0, at + t, c, 1.0, at + t + 0.5, 0xe6e2da); this.collider(a, at + t, c, at + t + 0.5, 1.1, 'rail'); }
        }
      }
    }
    // lamps on the causeways
    for (let t = 20; t < len - 10; t += 60) {
      if (ns) { this.lampAt(br.x0 + 0.3, br.z0 + t, 0); }
      else { this.lampAt(br.x0 + t, br.z0 + 0.3, Math.PI / 2); this.lampAt(br.x0 + t + 30, br.z1 - 0.3, -Math.PI / 2); }
    }
  }

  furniture() {
    const m = this.map, q = this.q;
    const palmRoads = new Set(['Biscayne Boulevard', 'Brickell Avenue', 'Collins Avenue', 'Ocean Drive', 'Calle Ocho', 'Alton Road']);
    const doors = m.pois.map((p) => [p.doorX, p.doorZ]);
    const nearDoor = (x, z) => doors.some(([dx, dz]) => (dx - x) ** 2 + (dz - z) ** 2 < 100);
    for (const e of m.edges) {
      const A = m.nodes[e.a], B = m.nodes[e.b];
      const mid = [(A.x + B.x) / 2, (A.z + B.z) / 2];
      if (!m.onLandRect(mid[0], mid[1])) continue;
      const px = -e.dz, pz = e.dx;
      const off = e.w / 2 + 1.2;
      const palms = palmRoads.has(e.road.name);
      const spacing = palms ? 18 / q.palms : 44;
      for (let t = A.size + 6; t < e.len - B.size - 4; t += spacing) {
        for (const s of [1, -1]) {
          if (!palms && s < 0 && e.w < 18) continue;
          const x = A.x + e.dx * t + px * off * s, z = A.z + e.dz * t + pz * off * s;
          if (!m.onLandRect(x, z) || nearDoor(x, z)) continue;
          if (palms) this.palmAt(x, z, 7 + ((t * 7) % 4));
          else {
            this.lampAt(x, z, Math.atan2(-pz * s, -px * s));
            this.collider(x - 0.15, z - 0.15, x + 0.15, z + 0.15, 6, 'pole');
          }
        }
      }
    }
  }

  // Ultra street detail: signal poles, hydrants, bins, newspaper boxes, bus shelters
  ultraStreets() {
    const m = this.map, r = new Rng(99);
    for (const n of m.nodes) {
      if (!n.signal) continue;
      for (const [sx, sz] of n.corners) {
        const x = n.x + sx * (n.wNS / 2 + 1.2), z = n.z + sz * (n.wEW / 2 + 1.2);
        const b = this.D(x, z);
        b.box(x, 0.15, z, 0.2, 6.4, 0.2, 0x2a2d33, 160);
        b.box(x + 0.3 * sx, 4.95, z, 0.5, 1.4, 0.32, 0x14161a);
        b.box(x, 4.95, z + 0.3 * sz, 0.32, 1.4, 0.5, 0x14161a);
        b.box(x, 2.6, z, 0.34, 0.5, 0.34, 0x2a2d33); // crossing button box
        this.collider(x - 0.15, z - 0.15, x + 0.15, z + 0.15, 6, 'pole');
      }
    }
    if (!this.extra) return; // Ultra (Performance): poles only
    // sidewalk clutter along every land road
    for (const e of m.edges) {
      const A = m.nodes[e.a], B = m.nodes[e.b];
      if (!m.onLandRect((A.x + B.x) / 2, (A.z + B.z) / 2)) continue;
      const px = -e.dz, pz = e.dx;
      for (let t = A.size + 10; t < e.len - B.size - 8; t += r.range(18, 34)) {
        const s = r.chance(0.5) ? 1 : -1, off = e.w / 2 + 0.7;
        const x = A.x + e.dx * t + px * off * s, z = A.z + e.dz * t + pz * off * s;
        if (!m.onLandRect(x, z)) continue;
        const b = this.D(x, z), k = r.next();
        if (k < 0.3) { b.cyl(x, 0.15, z, 0.14, 0.55, 6, 0xd62828, 160); b.box(x, 0.7, z, 0.12, 0.08, 0.12, 0xd62828); } // hydrant
        else if (k < 0.55) { b.cyl(x, 0.15, z, 0.28, 0.9, 8, 0x2f4a3a); b.cyl(x, 1.05, z, 0.3, 0.05, 8, 0x1c2a22); } // bin
        else if (k < 0.75) { b.box(x, 0.15, z, 0.5, 1.0, 0.45, r.pick([0x1e6bff, 0xd62828, 0xffd23f, 0x3dff8b])); b.box(x, 1.15, z, 0.52, 0.04, 0.47, 0x111111); } // news box
        else if (k < 0.85 && e.w >= 16) { // bus shelter
          const ang = Math.atan2(e.dx, e.dz);
          b.push(new THREE.Matrix4().makeTranslation(x + px * s * 0.6, 0.15, z + pz * s * 0.6).multiply(new THREE.Matrix4().makeRotationY(ang)));
          b.box(0, 2.3, 0, 1.6, 0.08, 3.2, 0xe6e6e6); b.box(s * -0.75, 0, 0, 0.05, 2.3, 3.2, 0x9fd8ff, 224);
          b.box(0, 0, 1.55, 1.5, 2.3, 0.05, 0x9fd8ff, 224); b.box(0, 0.45, 0, 0.5, 0.08, 2.6, 0x444444);
          b.box(s * -0.7, 0.8, -1.2, 0.04, 1.3, 0.8, 0xffffff, 128);
          b.pop();
        } else continue;
        this.collider(x - 0.3, z - 0.3, x + 0.3, z + 0.3, 1.2, 'pole');
      }
    }
  }

  port() {
    const r = this.rng;
    const cols = [0xd23a2a, 0x2a6bd2, 0x2aa04a, 0xe0a020, 0x8a8a8a, 0xe06a20, 0x1a8a8a];
    // container yards between dock roads
    for (const [x0, x1] of [[260, 292], [308, 412], [428, 512], [528, 552]]) {
      for (const [z0, z1] of [[272, 357], [373, 437], [453, 465]]) {
        for (let x = x0 + 2; x < x1 - 6; x += 7) for (let z = z0 + 2; z < z1 - 3; z += 3) {
          if (r.chance(0.3)) continue;
          const stack = r.int(1, 3);
          const cc = []; for (let k = 0; k < stack; k++) cc.push(r.pick(cols)); // same dice either way
          if (x + 6 > HIDEOUT.x0 - 3 && x < HIDEOUT.x1 + 3 && z + 2.4 > HIDEOUT.z0 - 3 && z < HIDEOUT.z1 + 6) continue; // Reba's warehouse
          const b = this.B(x, z);
          for (let k = 0; k < stack; k++) b.box(x + 3, k * 2.6, z + 1.2, 6, 2.55, 2.4, cc[k]);
          this.collider(x, z, x + 6, z + 2.4, stack * 2.6, 'container');
        }
      }
    }
    // cranes along the east edge
    for (const z of [290, 340, 400, 450]) {
      const b = this.B(548, z);
      for (const [dx, dz] of [[-4, -5], [4, -5], [-4, 5], [4, 5]]) b.box(548 + dx, 0, z + dz, 1, 28, 1, 0xe0a020);
      b.box(548, 28, z, 10, 2, 12, 0xe0a020);
      b.box(560, 30, z, 44, 1.6, 2, 0xe0a020);
      b.box(548, 30, z, 4, 4, 4, 0xcc3333);
      this.collider(543, z - 6, 553, z + 6, 3, 'pole');
    }
  }

  ramp(rp) {
    const b = this.B(rp.x, rp.z);
    b.push(new THREE.Matrix4().makeTranslation(rp.x, 0, rp.z).multiply(new THREE.Matrix4().makeRotationY(-rp.yaw)));
    const w = rp.w / 2, l = rp.len / 2;
    b.hexa([[-w, 0, -l], [w, 0, -l], [w, 0, l], [-w, 0, l], [-w, 0.01, -l], [w, 0.01, -l], [w, rp.h, l], [-w, rp.h, l]], 0xe0b030, 255, { topCol: 0x444444 });
    for (let i = 0; i < 3; i++) b.quad([-w, 0.02 + (i * 2 + 1) / 6 * rp.h, -l + (i * 2 + 1) / 6 * rp.len], [w, 0.02 + (i * 2 + 1) / 6 * rp.h, -l + (i * 2 + 1) / 6 * rp.len], [w, 0.02 + (i * 2 + 1.5) / 6 * rp.h, -l + (i * 2 + 1.5) / 6 * rp.len], [-w, 0.02 + (i * 2 + 1.5) / 6 * rp.h, -l + (i * 2 + 1.5) / 6 * rp.len], 0xffd23f, F.EMIT);
    b.pop();
  }

  // ------------------------------------------------------------ POIs
  poi(p) {
    const fn = {
      shop: this.shop, bank: (q) => (q.giant ? buildReserve(this, q) : q.small ? this.qbank(q) : this.bank(q)), warehouse: this.warehouse, govtower: (q) => buildGovTowerExterior(this, q), garage: this.garage, dealer: this.dealer, bikeshop: this.dealer, hospital: this.hospital,
      police: this.policeStation, spray: this.spray, landmark: this.landmark, autoshop: this.autoShop, casino: (q) => buildCasinoExterior(this, q),
    }[p.type];
    if (fn) fn.call(this, p);
  }

  // generic room: walls with a door gap at the front
  room(p, W, D, H, wallCol, doorW, floorCol, opts = {}) {
    const t = 0.4;
    p.interior = { W, D, H };
    this.poiBox(p, -W / 2, -D / 2, W / 2, D / 2, 0.15, 0.03, floorCol, 255, false);
    if (opts.back) { // a staff door in the back wall (the door itself is a moving part in places.js)
      const b = opts.back;
      this.poiBox(p, -W / 2, -D / 2, b.lx - b.w / 2, -D / 2 + t, 0.15, H, wallCol, opts.win ? F.WIN : 255);
      this.poiBox(p, b.lx + b.w / 2, -D / 2, W / 2, -D / 2 + t, 0.15, H, wallCol, opts.win ? F.WIN : 255);
      this.poiBox(p, b.lx - b.w / 2, -D / 2, b.lx + b.w / 2, -D / 2 + t, 2.35, H - 2.2, wallCol, 255, false);
    } else this.poiBox(p, -W / 2, -D / 2, W / 2, -D / 2 + t, 0.15, H, wallCol, opts.win ? F.WIN : 255);
    this.poiBox(p, -W / 2, -D / 2, -W / 2 + t, D / 2, 0.15, H, wallCol, opts.win ? F.WIN : 255);
    this.poiBox(p, W / 2 - t, -D / 2, W / 2, D / 2, 0.15, H, wallCol, opts.win ? F.WIN : 255);
    this.poiBox(p, -W / 2, D / 2 - t, -doorW / 2, D / 2, 0.15, H, wallCol);
    this.poiBox(p, doorW / 2, D / 2 - t, W / 2, D / 2, 0.15, H, wallCol);
    this.poiBox(p, -doorW / 2, D / 2 - t, doorW / 2, D / 2, 3.2, H - 3.05, wallCol, 255, false);
    // roof (collides so nobody drives over it) + ceiling lights
    this.poiBox(p, -W / 2, -D / 2, W / 2, D / 2, H + 0.15, 0.4, ROOF, 255, false, { bottom: true });
    p.lights = [];
    for (let x = -W / 2 + 3; x < W / 2 - 2; x += 5) {
      this.poiBox(p, x - 0.8, -1, x + 0.8, 1, H - 0.05, 0.12, 0xfffbe8, F.EMIT, false, { bottom: true });
      const [lx, lz] = poiToWorld(p, x, 0); p.lights.push(lx, H - 0.4, lz);
    }
    // glass storefront on both sides of the door
    this.poiBox(p, -W / 2 + 1, D / 2, -doorW / 2 - 0.6, D / 2 + 0.04, 0.9, 2.2, 0x203040, F.EMIT, false);
    this.poiBox(p, doorW / 2 + 0.6, D / 2, W / 2 - 1, D / 2 + 0.04, 0.9, 2.2, 0x203040, F.EMIT, false);
  }

  // interior clutter: goes into the distance-culled detail mesh, never collides
  poiD(p, lx0, lz0, lx1, lz1, y0, h, col, flag = 255, o) {
    const [ax, az] = poiToWorld(p, lx0, lz0), [bx, bz] = poiToWorld(p, lx1, lz1);
    const x0 = Math.min(ax, bx), x1 = Math.max(ax, bx), z0 = Math.min(az, bz), z1 = Math.max(az, bz);
    this.D((x0 + x1) / 2, (z0 + z1) / 2).boxMM(x0, y0, z0, x1, y0 + h, z1, col, flag, o);
  }

  sign(p, w, y, col, depthOff = 0.3) {
    const D = p.interior ? p.interior.D : p.D;
    this.poiBox(p, -w / 2, D / 2, w / 2, D / 2 + depthOff, y, 1.1, col, F.EMIT, false);
    // the name across it
    const [sx, sz] = poiToWorld(p, 0, D / 2 + depthOff + 0.02);
    const b = this.D(p.cx, p.cz), nm = (p.name || '').toUpperCase(), px = textPx(nm, w - 0.6, 0.8);
    b.push(new THREE.Matrix4().makeTranslation(sx, 0, sz).multiply(new THREE.Matrix4().makeRotationY(p.yaw)));
    text(b, nm, 0, y + (1.1 - px * 5) / 2, 0, px, p.signText || 0xffffff, F.EMIT);
    b.pop();
  }

  shop(p) {
    const SUB = {
      sunny: { wall: 0xfff1c9, sign: 0xffb300, floor: 0xe9e4d8 }, liquor: { wall: 0x7a4b3a, sign: 0xb0203a, floor: 0x9a7b5a },
      gas: { wall: 0xf2f2f2, sign: 0x16a34a, floor: 0xdedbd2 }, jewel: { wall: 0x1c1c28, sign: 0xffd700, floor: 0x2a2a38 },
      pharm: { wall: 0xffffff, sign: 0x14b8a6, floor: 0xeef4f3 }, ammo: { wall: 0x4a4f3a, sign: 0xff3b2f, floor: 0x6b6a5a },
      donut: { wall: 0xffe3ef, sign: 0xff5fa2, floor: 0xf4e6d6 }, cell: { wall: 0xe8eef6, sign: 0x1e6bff, floor: 0xd9dde3 },
      bodega: { wall: 0xffd166, sign: 0xd62828, floor: 0xd9c7a3 }, cigar: { wall: 0x6b4226, sign: 0xc9a75a, floor: 0x5a3a28 },
      pawn: { wall: 0x2b2b2b, sign: 0xffd700, floor: 0x4a4a4a }, tees: { wall: 0x7fdbda, sign: 0xff6b35, floor: 0xf2e8cf },
      surf: { wall: 0xf2e8cf, sign: 0x00a6a6, floor: 0xd9c7a3 }, vape: { wall: 0x1c1626, sign: 0xb05cff, floor: 0x2a2236 },
      pizza: { wall: 0xfff1e0, sign: 0x2a9d48, floor: 0xd9c0a3 }, cafe2: { wall: 0x8a5a3a, sign: 0xf2e8cf, floor: 0x6b4a33 },
    }[p.sub];
    if (p.sub === 'cafe2' || p.sub === 'surf') p.signText = 0x2a1a10;
    const W = 16, D = 12, H = 5;
    if (p.sub === 'gas') {
      // forecourt with pumps in front, the shop sits at the back of the reserved lot
      p.cz -= 0; // keep centre; shift interior back
      const save = { cx: p.cx, cz: p.cz };
      const [bx, bz] = poiToWorld(p, 0, -(p.D - D) / 2);
      p.cx = bx; p.cz = bz;
      this.room(p, W, D, H, SUB.wall, 3, SUB.floor);
      this.shopInterior(p, W, D, H, SUB);
      this.sign(p, W * 0.7, H - 1.4, SUB.sign);
      const [fx, fz] = poiToWorld(p, 0, D / 2 + 7);
      const cp = { cx: fx, cz: fz, yaw: p.yaw };
      this.poiBox(cp, -8, -4, 8, 4, 5.5, 0.6, 0xffffff, 255, false);
      this.poiBox(cp, -8, 3.6, 8, 4.05, 5.6, 0.4, SUB.sign, F.EMIT, false);
      for (const lx of [-6, 6]) for (const lz of [-3, 3]) this.poiBox(cp, lx - 0.25, lz - 0.25, lx + 0.25, lz + 0.25, 0.15, 5.4, 0xdddddd);
      for (const lx of [-3, 3]) { this.poiBox(cp, lx - 0.5, -0.4, lx + 0.5, 0.4, 0.15, 1.6, 0xd0d0d0); this.poiBox(cp, lx - 0.45, 0.4, lx + 0.45, 0.42, 0.9, 0.5, SUB.sign, F.EMIT, false); }
      p.shopCx = p.cx; p.shopCz = p.cz;
      p.cx = save.cx; p.cz = save.cz;
      return;
    }
    if (p.sub === 'jewel') {
      this.room(p, W, D, H, SUB.wall, 3, SUB.floor, { back: JEWEL.back });
      this.jewelInterior(p, W, D, H, SUB);
    } else {
      this.room(p, W, D, H, SUB.wall, 3, SUB.floor);
      this.shopInterior(p, W, D, H, SUB);
    }
    this.sign(p, W * 0.7, H - 1.4, SUB.sign);
    p.shopCx = p.cx; p.shopCz = p.cz;
  }

  // jewelers: velvet-lined glass cases (the glass + jewels are live meshes in places.js), a marble counter, and a
  // staff storeroom at the back: alarm panel, safe, a back door out to the alley. The storeroom door only opens
  // from the inside, so the quiet way in is round the back.
  jewelInterior(p, W, D, H, SUB) {
    const GOLD = 0xd4af37, J = JEWEL, R = J.room;
    this.poiBox(p, -6, -2.7, 0.5, -1.9, 0.15, 1.05, 0xe8e4dc);                   // marble counter
    this.poiD(p, -6, -1.92, 0.5, -1.88, 0.95, 0.06, GOLD, F.METAL);
    this.poiBox(p, -2.6, -2.6, -1.8, -2.0, 1.2, 0.3, 0x111111, 255, false);       // register
    for (const [x0, z0, x1, z1] of J.cases) {
      this.poiBox(p, x0, z0, x1, z1, 0.15, 0.85, 0x15151c);                       // case base
      this.poiD(p, x0 + 0.04, z0 + 0.04, x1 - 0.04, z1 - 0.04, 1.0, 0.03, 0x7a0f2a); // velvet
      this.poiD(p, x0 - 0.02, z0 - 0.02, x1 + 0.02, z1 + 0.02, 0.96, 0.04, GOLD, F.METAL);
    }
    // mirrors + spot strips on the side walls, a chandelier, carpet runner
    for (const sx of [-1, 1]) this.poiD(p, sx > 0 ? W / 2 - 0.45 : -W / 2 + 0.4, -1.5, sx > 0 ? W / 2 - 0.4 : -W / 2 + 0.45, 4.5, 1.4, 1.6, 0xcfe3f0, F.EMIT);
    this.poiD(p, -0.6, 0.4, 0.6, 1.6, H - 1.1, 0.5, 0xfff3c4, F.EMIT, { bottom: true });
    this.poiD(p, -1.2, -1.6, 1.2, D / 2 - 0.5, 0.16, 0.02, 0x5a0f22);
    this.poiD(p, -W / 2 + 0.45, -2.4, -W / 2 + 0.5, -0.8, 2.4, 1.0, SUB.sign, F.EMIT);
    // the storeroom: two partition walls, the inner door gap (door is live), lintel
    this.poiBox(p, R.x0, R.z0, R.x0 + 0.2, R.z1, 0.15, H, 0x2a2a34);
    const I = J.inner;
    this.poiBox(p, R.x0, R.z1 - 0.2, I.lx - I.w / 2, R.z1, 0.15, H, 0x2a2a34);
    this.poiBox(p, I.lx + I.w / 2, R.z1 - 0.2, R.x1, R.z1, 0.15, H, 0x2a2a34);
    this.poiBox(p, I.lx - I.w / 2, R.z1 - 0.2, I.lx + I.w / 2, R.z1, 2.35, H - 2.2, 0x2a2a34, 255, false);
    this.poiD(p, I.lx - 0.5, R.z1 + 0.01, I.lx + 0.5, R.z1 + 0.03, 2.45, 0.25, 0xd62828, F.EMIT); // STAFF ONLY
    this.poiBox(p, 6.4, R.z0 + 0.05, 7.5, R.z0 + 1.0, 0.15, 1.3, 0x55595f);       // safe
    this.poiD(p, 6.9, R.z0 + 1.0, 7.1, R.z0 + 1.03, 0.6, 0.3, 0x9aa0a6, F.METAL);
    this.poiBox(p, R.x0 + 0.25, R.z1 - 0.9, R.x0 + 1.3, R.z1 - 0.25, 0.15, 0.7, 0xa0784a); // boxes
    this.poiD(p, R.x0 + 0.35, R.z1 - 0.8, R.x0 + 1.1, R.z1 - 0.35, 0.85, 0.45, 0x8a6a40);
    this.poiD(p, R.x0 + 0.2, R.z0 + 0.4, R.x0 + 0.3, R.z0 + 1.2, 1.2, 0.9, 0x3a3f46);     // CCTV monitor
    this.poiD(p, R.x0 + 0.3, R.z0 + 0.45, R.x0 + 0.32, R.z0 + 1.15, 1.28, 0.74, 0x4ab3ff, F.EMIT);
    this.poiD(p, R.x0 + 0.3, R.z0 + 0.6, R.x1 - 1.3, R.z1 - 0.8, H - 0.1, 0.08, 0xfffbe8, F.EMIT, { bottom: true });
    // outside the back door: a caged lamp, a dumpster, a STAFF ENTRANCE plate
    const B = J.back;
    this.poiD(p, B.lx - 0.25, -D / 2 - 0.25, B.lx + 0.25, -D / 2 - 0.02, 2.7, 0.25, 0xfff1b0, F.EMIT);
    this.poiD(p, B.lx - 0.45, -D / 2 - 0.06, B.lx + 0.45, -D / 2 - 0.02, 2.0, 0.22, 0x2a2a34);
    this.poiBox(p, -4.5, -D / 2 - 1.9, -1.5, -D / 2 - 0.4, 0, 1.4, 0x2e6b3a);
    this.poiD(p, -4.55, -D / 2 - 1.95, -1.45, -D / 2 - 0.35, 1.4, 0.08, 0x1f4a28);
    this.poiD(p, W / 2 - 1.2, -D / 2 + 0.5, W / 2 - 0.8, -D / 2 + 0.9, H - 0.6, 0.3, 0x111111); // camera
    p.cashier = { lx: -2.5, lz: -3.6 };
  }

  shopInterior(p, W, D, H, SUB) {
    // counter + register, shelves, fridges
    this.poiBox(p, -6, -2.7, 0.5, -1.9, 0.15, 1.05, 0x8a5a3a);
    this.poiBox(p, -2.6, -2.6, -1.8, -2.0, 1.2, 0.35, 0x222222, 255, false);
    const PROD = { ammo: [0x333333, 0x555555, 0x6b4a2a], pharm: [0xffffff, 0x14b8a6, 0xff6b6b], jewel: [0xffd700, 0xc0c0ff, 0xffffff], donut: [0xff9ec7, 0xc68642, 0xffe066, 0x6b4226],
      cell: [0x111111, 0x3a8adf, 0xdddddd], pawn: [0xffd700, 0xc0c0c0, 0x8a5a3a, 0x222222], tees: [0x2ec4b6, 0xff6b35, 0xffffff, 0xe63946], surf: [0x2ec4b6, 0xffd23f, 0xff6b35, 0xffffff],
      vape: [0xb05cff, 0x29f0ff, 0x222222], pizza: [0xe63946, 0xffbf3c, 0x2a9d48], cafe2: [0x6b4226, 0xf2e8cf, 0xc9a75a], cigar: [0x6b4226, 0x8a5a3a, 0xc9a75a] };
    const prod = PROD[p.sub] || [0xff6b35, 0x2ec4b6, 0xffbf3c, 0xe63946];
    for (const s of [-1, 1]) {
      this.poiBox(p, s > 0 ? W / 2 - 1.3 : -W / 2 + 0.5, -1.2, s > 0 ? W / 2 - 0.5 : -W / 2 + 1.3, D / 2 - 1.5, 0.15, 1.9, 0x777777);
      for (let k = 0; k < 3; k++) this.poiBox(p, s > 0 ? W / 2 - 1.35 : -W / 2 + 1.28, -1 + k * 2.2, s > 0 ? W / 2 - 1.28 : -W / 2 + 1.35, 0.9 + k * 2.2, 0.5, 1.2, prod[k % prod.length], 255, false);
    }
    this.poiBox(p, 1.5, 0, 4.5, 3, 0.15, 1.4, p.sub === 'jewel' ? 0x9fd8ff : 0x777777, p.sub === 'jewel' ? F.EMIT : 255);
    {
      // stocked shelves: rows of little products, a lottery stand, a floor mat, ceiling signs, a camera
      const rr = new Rng(p.id.length * 97 + W);
      const step = this.q.peds < 12 ? 0.5 : 0.32; // potato presets get fewer, chunkier products
      for (const s2 of [-1, 1]) {
        const sx = s2 > 0 ? W / 2 - 1.36 : -W / 2 + 1.28;
        for (let lvl = 0; lvl < 3; lvl++) for (let lz = -0.9; lz < D / 2 - 1.8; lz += step) {
          const ph = 0.18 + rr.next() * 0.14;
          this.poiD(p, sx, lz, sx + 0.08 * -s2 + (s2 > 0 ? 0.08 : 0), lz + step - 0.06, 0.55 + lvl * 0.55, ph, rr.pick(prod));
        }
      }
      for (let lz = 0.2; lz < 2.8; lz += 0.35) for (const lvl of [0.4, 0.9]) this.poiD(p, 1.6, lz, 4.4, lz + 0.25, 0.15 + lvl + 0.05, 0.2, rr.pick(prod));
      this.poiD(p, 0.6, -2.6, 1.4, -2.1, 1.2, 0.6, 0xffd23f, F.EMIT);              // lottery stand
      this.poiD(p, -1.4, D / 2 - 1.6, 1.4, D / 2 - 0.6, 0.16, 0.03, 0x2a3a4a);      // mat
      this.poiD(p, -5.6, -2.55, -4.2, -2.0, 1.2, 0.5, 0x3a3f46);                     // cigarettes / phone cards behind the till
      for (let i = 0; i < 6; i++) this.poiD(p, -5.5 + i * 0.22, -2.5, -5.35 + i * 0.22, -2.45, 1.75, 0.12, rr.pick(prod));
      this.poiD(p, -1, -0.8, 1, -0.7, H - 1.2, 0.5, SUB.sign, F.EMIT);             // hanging aisle sign
      this.poiD(p, W / 2 - 1.1, -D / 2 + 0.5, W / 2 - 0.7, -D / 2 + 0.9, H - 0.6, 0.3, 0x111111); // security camera
      this.poiD(p, -W / 2 + 0.45, 0, -W / 2 + 0.5, 3, 2.6, 1.0, SUB.sign, F.EMIT);  // wall poster/promo
      if (p.sub === 'ammo') for (let i = 0; i < 5; i++) this.poiD(p, -5 + i * 1.1, -D / 2 + 0.45, -4.2 + i * 1.1, -D / 2 + 0.5, 2.0, 0.25, 0x2a2a2a, F.METAL); // rifles on the wall
    }
    this.poiBox(p, 2.5, -D / 2 + 0.4, 7.4, -D / 2 + 1.2, 0.15, 2.3, 0xbfe8ff, F.EMIT);
    p.cashier = { lx: -2.5, lz: -3.6 };
  }

  bank(p) {
    const W = p.W, D = p.D, H = 8;
    this.room(p, W, D, H, 0xece4d4, 4, 0xd9d2c0, { win: true });
    // columns + pediment
    for (let i = 0; i < 6; i++) {
      const lx = -W / 2 + 2 + i * (W - 4) / 5;
      if (Math.abs(lx) < 2.6) continue;
      this.poiBox(p, lx - 0.5, D / 2 + 0.2, lx + 0.5, D / 2 + 1.2, 0.15, H, 0xffffff);
    }
    this.poiBox(p, -W / 2, D / 2, W / 2, D / 2 + 1.6, H + 0.15, 1.2, 0xf4efe6, 255, false);
    this.sign(p, 12, H - 1.6, 0x2f6fde, 1.65);
    // teller counter with glass
    this.poiBox(p, -W / 2 + 0.4, -1.5, W / 2 - 5.5, -0.6, 0.15, 1.2, 0x5a3a28);
    this.poiBox(p, -W / 2 + 0.4, -1.1, W / 2 - 5.5, -1.0, 1.35, 1.3, 0x9fd8ff, F.EMIT, false);
    // vault wall with opening
    const vz = -D / 2 + 5.5;
    this.poiBox(p, -W / 2, vz - 0.8, -2, vz, 0.15, 6, 0x8a8a8a);
    this.poiBox(p, 2, vz - 0.8, W / 2, vz, 0.15, 6, 0x8a8a8a);
    this.poiBox(p, -2, vz - 0.8, 2, vz, 4.0, 2.15, 0x8a8a8a);
    this.poiBox(p, -W / 2 + 0.4, -D / 2 + 0.4, W / 2 - 0.4, vz - 0.8, 0.16, 0.02, 0x4a4a4a, 255, false);
    this.bankDetail(p, W, D, H, vz);
    p.tellers = [{ lx: -7, lz: -3.0 }, { lx: 1, lz: -3.0 }];
    p.vault = { lx: 0, lz: vz - 0.4, inner: { lz0: -D / 2 + 0.6, lz1: vz - 1.0 } };
    p.cashier = p.tellers[0];
  }

  // QuickBuck: the new bank on the block. A small glass-fronted branch squeezed in between the shops,
  // two tellers, ATMs outside and a little vault at the back you can drill like any other.
  qbank(p) {
    const W = p.W, D = p.D, H = 6, GREEN = 0x10b65a, YEL = 0xffd23f, d = (...a) => this.poiD(p, ...a);
    p.signText = 0xffffff;
    this.room(p, W, D, H, 0xf4f6f5, 3, 0xdfe5e2, { win: true });
    this.sign(p, 11, H - 1.4, GREEN);
    this.poiBox(p, -W / 2, D / 2, W / 2, D / 2 + 0.25, 0.15, 0.6, GREEN, 255, false);              // green kick plate
    this.poiBox(p, -W / 2 - 0.1, D / 2 - 0.1, -W / 2 + 0.3, D / 2 + 0.3, 0.15, H, YEL, F.EMIT, false); // corner light strips
    this.poiBox(p, W / 2 - 0.3, D / 2 - 0.1, W / 2 + 0.1, D / 2 + 0.3, 0.15, H, YEL, F.EMIT, false);
    // teller counter (glass on top), two stations
    this.poiBox(p, -W / 2 + 0.4, -1.2, 4, -0.4, 0.15, 1.15, 0x2a2f36);
    this.poiBox(p, -W / 2 + 0.4, -0.85, 4, -0.75, 1.3, 1.2, 0x9fd8ff, F.EMIT, false);
    d(-W / 2 + 0.4, -0.45, 4, -0.35, 1.0, 0.12, GREEN, F.EMIT);
    for (const lx of [-6, 0]) { d(lx - 0.3, -1.1, lx + 0.3, -1.0, 1.3, 0.4, 0x111111); d(lx - 0.27, -1.0, lx + 0.27, -0.99, 1.33, 0.34, 0x3ad08a, F.EMIT); }
    // the vault wall at the back + door opening
    const vz = -D / 2 + 5;
    this.poiBox(p, -W / 2, vz - 0.8, -2, vz, 0.15, 5, 0x8a8f96);
    this.poiBox(p, 2, vz - 0.8, W / 2, vz, 0.15, 5, 0x8a8f96);
    this.poiBox(p, -2, vz - 0.8, 2, vz, 4.0, 1.15, 0x8a8f96);
    { const [ex, ez] = poiToWorld(p, 0, vz + 0.02); const b = this.D(ex, ez); b.push(new THREE.Matrix4().makeTranslation(ex, 4.55, ez).multiply(new THREE.Matrix4().makeRotationY(p.yaw))); b.cyl(0, 0, 0, 0.5, 0.06, 16, GREEN, F.EMIT, 'z'); b.cyl(0, 0, 0.06, 0.32, 0.04, 16, YEL, F.EMIT, 'z'); b.pop(); }
    // public side: waiting chairs, a desk, a plant, cameras; ATMs outside
    for (let i = 0; i < 4; i++) { d(-W / 2 + 0.7, 2 + i * 1.1, -W / 2 + 1.3, 2.7 + i * 1.1, 0.15, 0.45, 0x1c1c22); d(-W / 2 + 0.6, 2 + i * 1.1, -W / 2 + 0.75, 2.7 + i * 1.1, 0.6, 0.5, 0x1c1c22); }
    this.poiBox(p, W / 2 - 4, 1.5, W / 2 - 1.5, 2.8, 0.15, 0.78, 0xf4f4f4); d(W / 2 - 3.2, 2.0, W / 2 - 3.1, 2.4, 0.93, 0.4, 0x111111); d(W / 2 - 3.25, 2.02, W / 2 - 3.24, 2.38, 0.96, 0.33, 0x3ad08a, F.EMIT);
    d(W / 2 - 1.3, D / 2 - 1.5, W / 2 - 0.7, D / 2 - 0.9, 0.15, 0.6, 0x3a3f46); d(W / 2 - 1.45, D / 2 - 1.65, W / 2 - 0.55, D / 2 - 0.75, 0.75, 1.2, 0x2f7d36);
    for (const [lx, lz] of [[-W / 2 + 0.8, D / 2 - 0.8], [W / 2 - 0.8, -0.2]]) d(lx - 0.18, lz - 0.18, lx + 0.18, lz + 0.18, H - 0.6, 0.3, 0x1a1a1a);
    for (const lx of [-6.5, 6.5]) { this.poiBox(p, lx - 0.6, D / 2, lx + 0.6, D / 2 + 0.45, 0.15, 2.1, 0x2a2f36); d(lx - 0.4, D / 2 + 0.45, lx + 0.4, D / 2 + 0.47, 1.2, 0.5, 0x3ad08a, F.EMIT); d(lx - 0.6, D / 2 + 0.45, lx + 0.6, D / 2 + 0.47, 1.9, 0.2, GREEN, F.EMIT); }
    // inside the vault: deposit boxes, cash on shelves, a gold cart
    const v0 = -D / 2 + 0.4, v1 = vz - 0.8;
    d(-W / 2 + 0.4, v0, W / 2 - 0.4, v1, 0.18, 0.01, 0x2a2c30);
    for (const [x0, x1] of [[-W / 2 + 0.5, -3], [3, W / 2 - 0.5]]) { d(x0, v0, x1, v0 + 0.12, 0.3, 3.2, 0xa8adb3, F.METAL); for (let y = 0.3; y <= 3.5; y += 0.4) d(x0, v0 + 0.12, x1, v0 + 0.15, y, 0.03, 0x5a5f66); }
    for (let i = 0; i < 4; i++) d(-2 + i, v0 + 1.2, -1.4 + i, v0 + 1.6, 0.18, 0.3 + (i % 2) * 0.15, i % 2 ? 0x2f9e44 : 0xd4a017, i % 2 ? 255 : F.METAL);
    p.tellers = [{ lx: -6, lz: -2.2 }, { lx: 0, lz: -2.2 }];
    p.vault = { lx: 0, lz: vz - 0.4, inner: { lz0: -D / 2 + 0.6, lz1: vz - 1.0 } };
    p.cashier = p.tellers[0];
  }

  // The Warehouse: your heist HQ. A roller door for the getaway vehicles, a walk-in door, and inside the
  // planning room: the big table with the casino blueprints, the heist board, the gun lockers, a couch.
  warehouse(p) {
    const W = p.W, D = p.D, H = 8, wall = 0x9a9488, dark = 0x2a2d33, d = (...a) => this.poiD(p, ...a);
    this.poiBox(p, -W / 2, -D / 2, W / 2, D / 2, 0.15, 0.04, 0x6a6c70, 255, false);               // concrete floor
    this.poiBox(p, -W / 2, -D / 2, W / 2, -D / 2 + 0.4, 0.15, H, wall);
    this.poiBox(p, -W / 2, -D / 2, -W / 2 + 0.4, D / 2, 0.15, H, wall);
    this.poiBox(p, W / 2 - 0.4, -D / 2, W / 2, D / 2, 0.15, H, wall);
    // front: roller door (closed) on the left, a walk-in door on the right
    const dx0 = 8, dx1 = 11;
    this.poiBox(p, -W / 2, D / 2 - 0.4, dx0, D / 2, 0.15, H, wall);
    this.poiBox(p, dx1, D / 2 - 0.4, W / 2, D / 2, 0.15, H, wall);
    this.poiBox(p, dx0, D / 2 - 0.4, dx1, D / 2, 3.3, H - 3.15, wall, 255, false);
    this.poiBox(p, -W / 2, -D / 2, W / 2, D / 2, H + 0.15, 0.4, 0x5a5d62, 255, true, { bottom: true }); // roof (+ ceiling)
    for (let y = 0.5; y < 5.2; y += 0.32) d(-10, D / 2, -2, D / 2 + 0.06, y, 0.05, 0x7a7f86, F.METAL);
    d(-10.3, D / 2, -1.7, D / 2 + 0.1, 5.3, 0.35, dark);
    d(dx0 - 0.15, D / 2, dx1 + 0.15, D / 2 + 0.1, 3.3, 0.15, dark);
    // sign band with the name, a lamp over each door
    p.signText = 0xffd23f;
    this.poiBox(p, -W / 2 + 1, D / 2, W / 2 - 1, D / 2 + 0.3, H - 1.8, 1.4, 0x18191c, 255, false);
    { const [sx, sz] = poiToWorld(p, 0, D / 2 + 0.32); const b = this.D(p.cx, p.cz), nm = p.name.toUpperCase(), px = textPx(nm, W - 4, 1.0); b.push(new THREE.Matrix4().makeTranslation(sx, 0, sz).multiply(new THREE.Matrix4().makeRotationY(p.yaw))); text(b, nm, 0, H - 1.8 + (1.4 - px * 5) / 2, 0, px, 0xffd23f, F.EMIT); b.pop(); }
    for (const lx of [-6, 9.5]) d(lx - 0.4, D / 2 + 0.1, lx + 0.4, D / 2 + 0.5, 5.6, 0.2, 0xfff2cc, F.EMIT);
    // vehicle bay (left): yellow lines, oil stains, tyres, a tool wall
    for (const lx of [-13, -1]) d(lx - 0.08, -3, lx + 0.08, D / 2 - 1, 0.17, 0.01, 0xffd23f);
    d(-7.5, 0, -5.5, 1.4, 0.17, 0.005, 0x3a3a3a);
    for (let k = 0; k < 3; k++) { const [tx, tz] = poiToWorld(p, -W / 2 + 1.2, -D / 2 + 2 + k * 0.8); this.D(tx, tz).cyl(tx, 0.15, tz, 0.36, 0.24, 10, 0x141414, 96, 'x'); }
    this.poiBox(p, -W / 2 + 0.4, -6, -W / 2 + 1.1, -1, 0.15, 0.95, 0x6a6a6a);
    d(-W / 2 + 0.41, -6, -W / 2 + 0.45, -1, 1.2, 1.6, 0x8a8f96, F.METAL);
    // crates + cash pallets at the back left
    for (let i = 0; i < 4; i++) this.poiBox(p, -W / 2 + 1 + i * 1.7, -D / 2 + 0.6, -W / 2 + 2.5 + i * 1.7, -D / 2 + 2.1, 0.15, 1.1 + (i % 2) * 0.9, 0x8a6a48);
    d(-4, -D / 2 + 0.8, -2.4, -D / 2 + 2, 0.15, 0.5, 0x2f9e44); d(-3.9, -D / 2 + 0.9, -2.5, -D / 2 + 1.9, 0.65, 0.3, 0x2f9e44);
    // the planning area (right): big table with the blueprints, chairs, the heist board on the back wall
    const tx = 6, tz = 0;
    this.poiBox(p, tx - 2.8, tz - 1.4, tx + 2.8, tz + 1.4, 0.15, 0.82, 0x3a2a20);
    d(tx - 2.6, tz - 1.2, tx + 2.6, tz + 1.2, 0.97, 0.01, 0x1d4f8a, F.EMIT);
    for (let k = 0; k < 6; k++) d(tx - 2.4 + k * 0.9, tz - 1.1, tx - 2.36 + k * 0.9, tz + 1.1, 0.98, 0.005, 0xbfe6ff, F.EMIT);
    for (let k = 0; k < 4; k++) d(tx - 2.5, tz - 1.05 + k * 0.7, tx + 2.5, tz - 1.01 + k * 0.7, 0.98, 0.005, 0xbfe6ff, F.EMIT);
    d(tx - 0.4, tz - 0.4, tx + 0.4, tz + 0.4, 0.99, 0.01, 0xff2fa0, F.EMIT);                  // the vault, circled
    for (const [cx, cz] of [[tx - 1.6, tz - 2], [tx, tz - 2], [tx + 1.6, tz - 2], [tx - 1.6, tz + 2], [tx, tz + 2], [tx + 1.6, tz + 2]]) { d(cx - 0.25, cz - 0.25, cx + 0.25, cz + 0.25, 0.15, 0.48, 0x222222); d(cx - 0.25, cz + (cz < tz ? -0.25 : 0.2), cx + 0.25, cz + (cz < tz ? -0.2 : 0.25), 0.6, 0.5, 0x222222); }
    const bx0 = 1, bx1 = 10.5, bz = -D / 2 + 0.45;
    d(bx0, bz, bx1, bz + 0.08, 1.2, 2.6, 0x30353c, F.METAL);
    d(bx0 + 0.1, bz + 0.08, bx1 - 0.1, bz + 0.1, 1.3, 2.4, 0xf4f4ef);
    d(bx0 + 0.4, bz + 0.1, bx0 + 2.4, bz + 0.12, 2.3, 1.2, 0xff2fa0, F.EMIT);                  // casino photo
    d(bx0 + 2.8, bz + 0.1, bx0 + 5.6, bz + 0.12, 1.6, 1.8, 0x1d4f8a);                         // floor plans
    for (let k = 0; k < 3; k++) d(bx0 + 3, bz + 0.12, bx0 + 5.4, bz + 0.13, 1.9 + k * 0.5, 0.03, 0xbfe6ff);
    d(bx0 + 6, bz + 0.1, bx1 - 0.4, bz + 0.12, 1.5, 2, 0x9cc77a);                              // the city map with store pins
    for (let k = 0; k < 7; k++) d(bx0 + 6.3 + (k * 0.47) % 2.8, bz + 0.12, bx0 + 6.42 + (k * 0.47) % 2.8, bz + 0.13, 1.8 + (k * 0.37) % 1.4, 0.12, 0xd62828, F.EMIT);
    for (let k = 0; k < 3; k++) d(bx0 + 2.4, bz + 0.12, bx0 + 6.2, bz + 0.13, 2.1 + k * 0.6, 0.02, 0xd62828);
    // gun lockers on the right wall, one open
    for (let i = 0; i < 5; i++) { const lz = -D / 2 + 2 + i * 1.1; this.poiBox(p, W / 2 - 1.1, lz, W / 2 - 0.4, lz + 1.0, 0.15, 2.2, 0x5a6068, F.METAL); d(W / 2 - 1.12, lz + 0.1, W / 2 - 1.1, lz + 0.9, 1.8, 0.2, 0x2a2d33); }
    for (let k = 0; k < 3; k++) d(W / 2 - 1.15, -D / 2 + 2.2 + k * 0.25, W / 2 - 1.1, -D / 2 + 2.3 + k * 0.25, 0.5, 1.3, 0x222222, F.METAL);
    // lounge: couch, TV, a fridge
    this.poiBox(p, W / 2 - 5.5, D / 2 - 3, W / 2 - 1.5, D / 2 - 2.1, 0.15, 0.5, 0x6b1a22); d(W / 2 - 5.5, D / 2 - 2.2, W / 2 - 1.5, D / 2 - 1.9, 0.65, 0.5, 0x6b1a22);
    d(W / 2 - 4.5, D / 2 - 6.2, W / 2 - 2.5, D / 2 - 6.1, 1.0, 1.1, 0x111111); d(W / 2 - 4.4, D / 2 - 6.1, W / 2 - 2.6, D / 2 - 6.09, 1.05, 1.0, 0x3a8adf, F.EMIT);
    this.poiBox(p, W / 2 - 1.2, 3, W / 2 - 0.4, 3.8, 0.15, 1.9, 0xe8e8e8);
    // lights
    p.lights = [];
    for (const [lx, lz] of [[-8, -3], [6, -3], [-8, 6], [6, 6]]) { d(lx - 1, lz - 0.2, lx + 1, lz + 0.2, H - 0.3, 0.15, 0xfff6e0, F.EMIT, { bottom: true }); const [x, z] = poiToWorld(p, lx, lz); p.lights.push(x, H - 0.8, z); }
    p.interior = { W, D, H };
    p.board = poiToWorld(p, (bx0 + bx1) / 2, bz + 1.6);
    p.table = poiToWorld(p, tx, tz);
    p.locker = poiToWorld(p, W / 2 - 2, -D / 2 + 3.5);
    p.walkDoor = poiToWorld(p, (dx0 + dx1) / 2, D / 2 + 1.2);
    p.vanSpot = poiToWorld(p, -6, D / 2 + 5);
  }

  // the banking hall: marble, columns, chandeliers, brass teller windows, velvet ropes, desks, and a vault worth drilling
  bankDetail(p, W, D, H, vz) {
    const d = (...a) => this.poiD(p, ...a), GOLD = 0xc9a75a, WOOD = 0x5a3a28, MARBLE = 0xf1ebdf, DARK = 0x2b2f36;
    // marble checkerboard + border in the public hall
    for (let lx = -W / 2 + 1.4, i = 0; lx < W / 2 - 1.4; lx += 2, i++) for (let lz = 0, j = 0; lz < D / 2 - 1.4; lz += 2, j++) if ((i + j) % 2) d(lx, lz, lx + 2, lz + 2, 0.17, 0.012, 0x3a3f46);
    d(-W / 2 + 0.4, -0.5, W / 2 - 0.4, -0.3, 0.17, 0.014, GOLD, F.METAL);
    // wood wainscoting + gold rail around the hall
    for (const s of [-1, 1]) { d(s * (W / 2 - 0.45) - 0.05, -0.5, s * (W / 2 - 0.45) + 0.05, D / 2 - 0.5, 0.15, 1.3, WOOD); d(s * (W / 2 - 0.45) - 0.07, -0.5, s * (W / 2 - 0.45) + 0.07, D / 2 - 0.5, 1.45, 0.06, GOLD, F.METAL); }
    // columns (these collide) with gold capitals
    for (const lx of [-6, 6]) for (const lz of [3, 8]) {
      this.poiBox(p, lx - 0.5, lz - 0.5, lx + 0.5, lz + 0.5, 0.15, H, MARBLE);
      d(lx - 0.65, lz - 0.65, lx + 0.65, lz + 0.65, 0.15, 0.4, 0xd9d2c4); d(lx - 0.65, lz - 0.65, lx + 0.65, lz + 0.65, H - 0.6, 0.45, GOLD, F.METAL);
    }
    // chandeliers
    for (const lx of [-8, 0, 8]) { d(lx - 0.08, 4.9, lx + 0.08, 5.1, H - 1.4, 1.4, GOLD, F.METAL); d(lx - 1.2, 3.8, lx + 1.2, 6.2, H - 2.2, 0.8, 0xfff2cc, F.EMIT); d(lx - 1.4, 3.6, lx + 1.4, 6.4, H - 2.3, 0.1, GOLD, F.METAL); }
    // teller windows: wood dividers, brass bars over the glass, green banker's lamps, name plates
    for (let lx = -W / 2 + 0.4; lx <= W / 2 - 5.5; lx += 3) d(lx - 0.08, -1.5, lx + 0.08, -0.6, 1.35, 1.3, WOOD);
    for (let lx = -W / 2 + 0.7; lx < W / 2 - 5.6; lx += 0.45) d(lx - 0.02, -1.08, lx + 0.02, -1.02, 1.35, 1.3, GOLD, F.METAL);
    d(-W / 2 + 0.4, -1.12, W / 2 - 5.5, -0.98, 2.65, 0.12, GOLD, F.METAL);
    for (let lx = -W / 2 + 1.9; lx < W / 2 - 5.5; lx += 3) { d(lx - 0.05, -1.4, lx + 0.05, -1.3, 1.35, 0.3, GOLD, F.METAL); d(lx - 0.25, -1.45, lx + 0.25, -1.25, 1.62, 0.12, 0x1f6b3a, F.EMIT); d(lx - 0.35, -0.62, lx + 0.35, -0.58, 1.15, 0.12, GOLD, F.METAL); }
    // behind the counter: desks, monitors, filing cabinets, cash drawers
    for (let lx = -W / 2 + 1.9; lx < W / 2 - 5.5; lx += 3) { d(lx - 0.9, -2.3, lx + 0.9, -1.6, 0.15, 0.75, 0x6b4a33); d(lx - 0.3, -2.2, lx + 0.3, -2.1, 0.9, 0.42, 0x111111); d(lx - 0.27, -2.1, lx + 0.27, -2.09, 0.93, 0.36, 0x3a8adf, F.EMIT); }
    for (let lx = -W / 2 + 1; lx < -3; lx += 1.1) d(lx, vz + 0.05, lx + 0.9, vz + 0.7, 0.15, 1.4, 0x8d9096, F.METAL);
    for (let lx = 3.5; lx < W / 2 - 1; lx += 1.1) d(lx, vz + 0.05, lx + 0.9, vz + 0.7, 0.15, 1.4, 0x8d9096, F.METAL);
    // velvet rope queue
    const posts = [[-3, 1.2], [-3, 3.2], [-3, 5.2], [3, 1.2], [3, 3.2], [3, 5.2], [0, 5.2]];
    for (const [lx, lz] of posts) { d(lx - 0.06, lz - 0.06, lx + 0.06, lz + 0.06, 0.15, 0.95, GOLD, F.METAL); d(lx - 0.18, lz - 0.18, lx + 0.18, lz + 0.18, 0.15, 0.05, GOLD, F.METAL); }
    for (const [a, b] of [[0, 1], [1, 2], [3, 4], [4, 5], [6, 2], [6, 5]]) { const [ax, az] = posts[a], [bx, bz] = posts[b]; d(Math.min(ax, bx) - 0.03, Math.min(az, bz) - 0.03, Math.max(ax, bx) + 0.03, Math.max(az, bz) + 0.03, 0.82, 0.05, 0x9a0f22); }
    // banker desks on the right with computers + chairs, waiting benches on the left
    for (const lz of [2, 7]) {
      this.poiBox(p, W / 2 - 5, lz - 0.7, W / 2 - 2.6, lz + 0.7, 0.15, 0.78, 0x3a2a20);
      d(W / 2 - 4.2, lz - 0.25, W / 2 - 4.1, lz + 0.25, 0.93, 0.4, 0x111111); d(W / 2 - 4.25, lz - 0.22, W / 2 - 4.24, lz + 0.22, 0.96, 0.33, 0x3a8adf, F.EMIT);
      d(W / 2 - 2.2, lz - 0.3, W / 2 - 1.6, lz + 0.3, 0.15, 0.5, 0x1c1c22); d(W / 2 - 1.7, lz - 0.3, W / 2 - 1.6, lz + 0.3, 0.65, 0.6, 0x1c1c22);
      d(W / 2 - 6.0, lz - 0.3, W / 2 - 5.4, lz + 0.3, 0.15, 0.5, 0x6b1a22); d(W / 2 - 6.0, lz - 0.3, W / 2 - 5.9, lz + 0.3, 0.65, 0.5, 0x6b1a22);
      d(W / 2 - 3.6, lz - 0.6, W / 2 - 3.0, lz - 0.4, 0.93, 0.05, 0xf4f4f4);
    }
    for (const lz of [3.5, 7.5]) { this.poiBox(p, -W / 2 + 0.6, lz - 1.2, -W / 2 + 1.3, lz + 1.2, 0.15, 0.48, 0x6b1a22); d(-W / 2 + 0.5, lz - 1.2, -W / 2 + 0.7, lz + 1.2, 0.63, 0.5, 0x6b1a22); }
    for (const [lx, lz] of [[-W / 2 + 1.2, D / 2 - 1.5], [W / 2 - 1.2, D / 2 - 1.5], [-W / 2 + 1.2, 0.4], [W / 2 - 1.2, 0.4]]) { d(lx - 0.4, lz - 0.4, lx + 0.4, lz + 0.4, 0.15, 0.6, 0x3a3f46); d(lx - 0.55, lz - 0.55, lx + 0.55, lz + 0.55, 0.75, 1.5, 0x2f7d36); }
    // emblem + clock over the vault, security cameras
    { const [ex, ez] = poiToWorld(p, 0, vz + 0.02); const yaw = p.yaw; const b = this.D(ex, ez); b.push(new THREE.Matrix4().makeTranslation(ex, 5.6, ez).multiply(new THREE.Matrix4().makeRotationY(yaw))); b.cyl(0, 0, 0, 1.1, 0.06, 16, GOLD, F.METAL, 'z'); b.cyl(0, 0, 0.06, 0.8, 0.04, 16, 0x2f6fde, F.EMIT, 'z'); b.pop(); }
    d(-W / 2 + 6, vz + 0.02, -W / 2 + 7.2, vz + 0.08, 4.4, 1.2, 0xffffff);
    for (const [lx, lz] of [[-W / 2 + 0.8, D / 2 - 0.8], [W / 2 - 0.8, D / 2 - 0.8], [-W / 2 + 0.8, -0.2], [W / 2 - 0.8, -0.2]]) d(lx - 0.18, lz - 0.18, lx + 0.18, lz + 0.18, H - 0.6, 0.3, 0x1a1a1a);
    // ATMs outside
    for (const lx of [-9, 9]) { this.poiBox(p, lx - 0.6, D / 2, lx + 0.6, D / 2 + 0.45, 0.15, 2.1, 0x3a3f46); d(lx - 0.4, D / 2 + 0.45, lx + 0.4, D / 2 + 0.47, 1.2, 0.5, 0x3aa0ff, F.EMIT); d(lx - 0.6, D / 2 + 0.45, lx + 0.6, D / 2 + 0.47, 1.9, 0.2, 0x2f6fde, F.EMIT); }
    // ---- the vault: safe-deposit walls, gold on pallets, cash carts
    const v0 = -D / 2 + 0.4, v1 = vz - 0.8;
    d(-W / 2 + 0.4, v0, W / 2 - 0.4, v1, 0.18, 0.01, 0x2a2c30);
    for (const [x0, x1] of [[-W / 2 + 0.5, -3], [3, W / 2 - 0.5]]) {
      d(x0, v0, x1, v0 + 0.12, 0.3, 3.4, 0xa8adb3, F.METAL);
      for (let y = 0.3; y <= 3.7; y += 0.42) d(x0, v0 + 0.12, x1, v0 + 0.15, y, 0.03, 0x5a5f66);
      for (let lx = x0; lx <= x1; lx += 0.5) d(lx, v0 + 0.12, lx + 0.03, v0 + 0.15, 0.3, 3.4, 0x5a5f66);
    }
    for (const lx of [-6, 6]) {
      d(lx - 1.2, -9.8 + (D / 2 - 12) * -1 * 0, lx + 1.2, -8.6, 0.15, 0.15, 0x8a6a48);
      for (let row = 0; row < 3; row++) for (let i = 0; i < 4 - row; i++) d(lx - 1.0 + i * 0.5 + row * 0.25, -9.6, lx - 0.6 + i * 0.5 + row * 0.25, -8.8, 0.3 + row * 0.12, 0.12, 0xffc83d, F.METAL);
    }
    for (const lx of [-11, 11]) { d(lx - 0.6, -10.6, lx + 0.6, -9.6, 0.45, 0.6, 0x9aa0a6, F.METAL); for (let i = 0; i < 6; i++) d(lx - 0.5 + (i % 3) * 0.34, -10.5 + ((i / 3) | 0) * 0.45, lx - 0.22 + (i % 3) * 0.34, -10.15 + ((i / 3) | 0) * 0.45, 1.05, 0.18, 0x5fbf62); }
  }

  garage(p) {
    const W = p.W, D = p.D;
    this.poiBox(p, -W / 2 + 0.3, -D / 2 + 0.3, W / 2 - 0.3, D / 2 - 0.3, 0.15, 13, 0x2a2c30, 255, true);
    for (let k = 0; k < 5; k++) this.poiBox(p, -W / 2, -D / 2, W / 2, D / 2, k * 3.2 + 0.15, 0.7, 0xb9b5ac, 255, false);
    this.poiBox(p, -4, D / 2 - 0.25, 4, D / 2 + 0.05, 0.15, 3.6, 0x101010, 255, false);
    this.poiBox(p, -4.2, D / 2, 4.2, D / 2 + 0.2, 3.6, 0.3, 0xffd23f, F.EMIT, false);
    this.poiBox(p, W / 2 - 5, D / 2, W / 2 - 1, D / 2 + 0.35, 6, 4, 0x1e6bff, F.EMIT, false);
    this.poiBox(p, W / 2 - 3.6, D / 2 + 0.36, W / 2 - 3.0, D / 2 + 0.4, 6.6, 2.8, 0xffffff, F.EMIT, false);
    this.poiBox(p, W / 2 - 3.6, D / 2 + 0.36, W / 2 - 2.0, D / 2 + 0.4, 8.6, 0.8, 0xffffff, F.EMIT, false);
    this.poiBox(p, W / 2 - 2.6, D / 2 + 0.36, W / 2 - 2.0, D / 2 + 0.4, 7.6, 1.2, 0xffffff, F.EMIT, false);
  }

  dealer(p) {
    const W = p.W, D = p.D;
    const bike = p.type === 'bikeshop';
    this.poiBox(p, -W / 2, -D / 2, W / 2, D / 2, 0.15, 0.04, 0xd7d3ca, 255, false);
    // office at the back
    const ow = 14, od = 9;
    this.poiBox(p, -ow / 2, -D / 2, ow / 2, -D / 2 + od, 0.15, 6, bike ? 0xff7b3a : 0xf2f2f2, F.WIN, true);
    this.poiBox(p, -ow / 2 - 0.1, -D / 2 + od, ow / 2 + 0.1, -D / 2 + od + 0.3, 4.2, 1.2, bike ? 0x29f0ff : 0xff7b3a, F.EMIT, false);
    // display podiums
    p.displays = [];
    const cols = bike ? 4 : 3, rows = 2;
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const lx = -W / 2 + (i + 0.5) * W / cols, lz = -D / 2 + od + 5 + j * ((D - od - 8) / rows);
      this.poiBox(p, lx - 3, lz - 1, lx + 3, lz + 1.5, 0.15, 0.12, 0x2a2a2a, 255, false);
      p.displays.push({ lx, lz: lz + 0.25 });
    }
    // bunting poles
    for (const lx of [-W / 2 + 0.5, W / 2 - 0.5]) {
      this.poiBox(p, lx - 0.15, D / 2 - 0.6, lx + 0.15, D / 2 - 0.3, 0.15, 7, 0xcccccc);
      this.poiBox(p, lx - 0.12, D / 2 - 0.55, lx + 0.12, D / 2 - 0.35, 7.1, 0.5, 0xff2fa0, F.EMIT, false);
    }
    p.desk = { lx: 0, lz: -D / 2 + od + 1.5 };
  }

  hospital(p) {
    const W = p.W, D = p.D;
    this.poiBox(p, -W / 2, -D / 2, W / 2, D / 2 - 6, 0.15, 22, 0xf4f6f8, F.WIN);
    this.poiBox(p, -10, D / 2 - 6, 10, D / 2, 0.15, 4, 0xe8ecef, F.WIN);
    this.poiBox(p, -10.5, D / 2 - 6, 10.5, D / 2 + 0.6, 4.15, 0.4, 0xffffff, 255, false);
    this.poiBox(p, -1, D / 2 - 6.4, 1, D / 2 - 5.9, 13, 6, 0xff2222, F.EMIT, false);
    this.poiBox(p, -3, D / 2 - 6.4, 3, D / 2 - 5.9, 15, 2, 0xff2222, F.EMIT, false);
  }

  policeStation(p) {
    const W = p.W, D = p.D;
    this.poiBox(p, -W / 2, -D / 2, W / 2, D / 2, 0.15, 12, 0xe9eef5, F.WIN);
    this.poiBox(p, -W / 2 - 0.05, -D / 2 - 0.05, W / 2 + 0.05, D / 2 + 0.05, 4, 0.8, 0x1c3fa8, 255, false, { top: false, bottom: false });
    this.poiBox(p, -6, D / 2, 6, D / 2 + 0.3, 8.5, 1.4, 0x2f6fde, F.EMIT, false);
    this.poiBox(p, -2, D / 2, 2, D / 2 + 0.05, 0.15, 3, 0x1a2a40, 255, false);
  }

  spray(p) {
    const W = p.W, D = p.D;
    this.poiBox(p, -W / 2, -D / 2, W / 2, D / 2, 0.15, 6.5, 0x3a3a46);
    this.poiBox(p, -4.5, D / 2, 4.5, D / 2 + 0.05, 0.15, 4.5, 0x1b1b1b, 255, false);
    const splat = [0xff2fa0, 0x29f0ff, 0xffe14d, 0x3dff8b, 0xb05cff];
    for (let i = 0; i < 5; i++) this.poiBox(p, -W / 2 + 0.5 + i * 3, D / 2, -W / 2 + 2.5 + i * 3, D / 2 + 0.06, 4.8 + (i % 2), 1.2, splat[i], F.EMIT, false);
  }

  // Auto Shop: two open drive-in bays with lifts, tool walls, tyre racks and a neon sign
  autoShop(p) {
    const W = p.W, D = p.D, H = 7.2, wall = 0xd8d2c4, dark = 0x2a2d33;
    this.poiBox(p, -W / 2, -D / 2, W / 2, D / 2, 0.15, 0.04, 0x55585d, 255, false);       // floor
    this.poiBox(p, -W / 2, -D / 2, W / 2, -D / 2 + 0.4, 0.15, H, wall);                  // back
    this.poiBox(p, -W / 2, -D / 2, -W / 2 + 0.4, D / 2, 0.15, H, wall);                  // sides
    this.poiBox(p, W / 2 - 0.4, -D / 2, W / 2, D / 2, 0.15, H, wall);
    const bays = [-7.5, 7.5], bw = 7;
    // front wall around the two open bays
    let x = -W / 2;
    for (const bx of bays) { this.poiBox(p, x, D / 2 - 0.4, bx - bw / 2, D / 2, 0.15, H, wall); x = bx + bw / 2; }
    this.poiBox(p, x, D / 2 - 0.4, W / 2, D / 2, 0.15, H, wall);
    for (const bx of bays) this.poiBox(p, bx - bw / 2, D / 2 - 0.4, bx + bw / 2, D / 2, 5.2, H - 5.2, wall, 255, false);
    this.poiBox(p, -W / 2, -D / 2, W / 2, D / 2, H + 0.15, 0.4, 0x6b6e73, 255, true);      // roof
    this.poiBox(p, -W / 2 - 0.2, D / 2, W / 2 + 0.2, D / 2 + 0.3, H - 1.6, 1.6, 0x111316, 255, false); // sign band
    this.poiBox(p, -W / 2 - 0.2, D / 2 + 0.3, W / 2 + 0.2, D / 2 + 0.35, H - 1.7, 0.1, 0xff4d4d, F.EMIT, false);
    for (const bx of bays) {
      this.poiBox(p, bx - bw / 2, D / 2 - 0.1, bx + bw / 2, D / 2 + 0.25, 5.1, 0.12, 0xffd23f, F.EMIT, false);
      // lift: two posts + arms, dyno rollers in the floor
      for (const s of [-1, 1]) { this.poiBox(p, bx + s * 2.6 - 0.2, -2, bx + s * 2.6 + 0.2, -1.4, 0.15, 3.4, 0xd62828); this.poiBox(p, bx + s * 2.6 - 0.15, -1.8, bx + s * 1.2, -1.6, 0.6, 0.12, 0x8a8f96, F.METAL, false); }
      this.poiBox(p, bx - 1.4, 2, bx + 1.4, 2.6, 0.16, 0.03, 0x111111, 255, false); this.poiBox(p, bx - 1.4, 3.4, bx + 1.4, 4, 0.16, 0.03, 0x111111, 255, false);
    }
    // tool chests, workbench, tyre racks along the back wall
    for (let i = 0; i < 4; i++) this.poiBox(p, -W / 2 + 1 + i * 1.3, -D / 2 + 0.4, -W / 2 + 2.1 + i * 1.3, -D / 2 + 1.1, 0.15, 1.1 + (i % 2) * 0.3, [0xd62828, 0x1d4fd8][i % 2]);
    this.poiBox(p, -3, -D / 2 + 0.4, 3, -D / 2 + 1.2, 0.15, 0.95, 0x6a6a6a);
    this.poiBox(p, -3, -D / 2 + 0.41, 3, -D / 2 + 0.45, 1.2, 1.6, 0x8a8f96, F.METAL, false);
    const d = this.D(p.cx, p.cz);
    for (let i = 0; i < 6; i++) for (let k = 0; k < 3; k++) {
      const [tx, tz] = poiToWorld(p, W / 2 - 1.2 - i * 0.75, -D / 2 + 0.9);
      d.cyl(tx, 0.4 + k * 0.75, tz, 0.36, 0.24, 10, 0x141414, 96, 'z');
    }
    // the name on the sign (in the POI's own frame)
    const [sx, sz] = poiToWorld(p, 0, D / 2 + 0.36);
    const M = new THREE.Matrix4().makeTranslation(sx, 0, sz).multiply(new THREE.Matrix4().makeRotationY(p.yaw));
    const b = this.B(p.cx, p.cz);
    b.push(M); const nm = p.name.toUpperCase(), px = textPx(nm, W - 4, 1.1);
    text(b, nm, 0, H - 1.55 + (1.4 - px * 5) / 2, 0, px, 0xffffff, F.EMIT); b.pop();
    d.push(M); text(d, 'TUNING', 0, 4.4, -0.2, 0.08, 0xff4d4d, F.EMIT); d.pop();
    p.lights = [];
    for (const bx of bays) { const [lx, lz] = poiToWorld(p, bx, 0); p.lights.push(lx, 6.4, lz); }
  }

  landmark(p) {
    const W = p.W, D = p.D;
    if (p.sub === 'club') {
      this.poiBox(p, -W / 2, -D / 2, W / 2, D / 2, 0.15, 10, 0x15121c);
      for (let k = 0; k < 4; k++) this.poiBox(p, -W / 2 - 0.05, -D / 2 - 0.05, W / 2 + 0.05, D / 2 + 0.05, 2 + k * 2.2, 0.3, [0xff2fa0, 0x29f0ff, 0xb05cff, 0xffe14d][k], F.EMIT, false, { top: false, bottom: false });
      this.poiBox(p, -2, D / 2, 2, D / 2 + 0.05, 0.15, 3, 0xff2fa0, F.EMIT, false);
    } else if (p.sub === 'cafe') {
      this.poiBox(p, -W / 2, -D / 2, W / 2, D / 2, 0.15, 5, 0xfff0c9);
      this.poiBox(p, -W / 2, D / 2, W / 2, D / 2 + 2.5, 3.0, 0.3, 0x1f9d55, 255, false);
      for (const lx of [-4, 0, 4]) this.poiBox(p, lx - 0.5, D / 2 + 3.5, lx + 0.5, D / 2 + 4.5, 0.15, 0.8, 0xffffff);
      this.sign(p, 8, 3.4, 0xff7b3a, 0.25);
    } else if (p.sub === 'hotel') {
      this.poiBox(p, -W / 2, -D / 2, W / 2, D / 2, 0.15, 46, 0xffa3c4, F.WIN);
      this.poiBox(p, -2, D / 2, 2, D / 2 + 2, 10, 36, 0xffffff);
      this.poiBox(p, -2.05, D / 2 + 0.3, 2.05, D / 2 + 1.7, 12, 32, 0xff2fa0, F.EMIT, false, { top: false, bottom: false, front: false, back: false });
      this.poiBox(p, -6, D / 2, 6, D / 2 + 3, 3.5, 0.4, 0xffffff, 255, false);
    } else if (p.sub === 'patio') { buildPatio(this, p);
    } else if (p.sub === 'taco') { buildTaco(this, p);
    } else if (p.sub === 'hopcity') { buildHopCity(this, p);
    } else if (p.sub === 'chop') {
      this.poiBox(p, -W / 2, -D / 2, W / 2, D / 2, 0.15, 7, 0x6a6f74);
      this.poiBox(p, -4, D / 2, 4, D / 2 + 0.05, 0.15, 4.5, 0x2a2a2a, 255, false);
      this.poiBox(p, -5, D / 2, 5, D / 2 + 0.2, 5.0, 1.0, 0xff3b2f, F.EMIT, false);
    }
  }
}

// slab test: ray vs AABB, returns t or Infinity
function rayBox(ox, oy, oz, dx, dy, dz, x0, y0, z0, x1, y1, z1) {
  let tmin = 0, tmax = Infinity;
  if (Math.abs(dx) < 1e-9) { if (ox < x0 || ox > x1) return Infinity; }
  else { let a = (x0 - ox) / dx, b = (x1 - ox) / dx; if (a > b) { const t = a; a = b; b = t; } tmin = Math.max(tmin, a); tmax = Math.min(tmax, b); }
  if (Math.abs(dy) < 1e-9) { if (oy < y0 || oy > y1) return Infinity; }
  else { let a = (y0 - oy) / dy, b = (y1 - oy) / dy; if (a > b) { const t = a; a = b; b = t; } tmin = Math.max(tmin, a); tmax = Math.min(tmax, b); }
  if (Math.abs(dz) < 1e-9) { if (oz < z0 || oz > z1) return Infinity; }
  else { let a = (z0 - oz) / dz, b = (z1 - oz) / dz; if (a > b) { const t = a; a = b; b = t; } tmin = Math.max(tmin, a); tmax = Math.min(tmax, b); }
  return tmax >= tmin ? tmin : Infinity;
}
export { rayBox };
