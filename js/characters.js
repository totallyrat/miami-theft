// Characters: pose + movement + instanced rendering.
// All characters of one model are drawn in ONE draw call. Each body part's matrix is written into a
// small float texture and the vertex shader picks it up ("rigid skinning"). No skeletons, no skinning cost.
import { deckStep } from './decks.js';
import { diveLegs } from './dive.js';
import * as THREE from './three.js';
import { hatGeo, hatOf, wearGeo, WEAR } from './hats.js';
import { G, clamp, lerp, angWrap, smooth, bus } from './game.js';
import { MODELS, GeoBuilder, F } from './models.js';
import { MAT } from './render.js';
import { cutOf, bodyOf, tuckOf, tuckFor } from './garments.js';
import { findJoints, rebone, poseWorlds, BONES, HEAD, HAND_L, HAND_R, FOOT_L, FOOT_R, CHEST, FIST_R } from './joints.js';
import { attachGeo, onOf, muzzleOut, hasShape } from './attachkit.js';
import { gait, gaitPose, airPose, legs, gunHands, phoneHand, cadence, onFeet, X, B, PHONE_IN_HAND } from './gait.js';

// ---------------------------------------------------------------- who exists
// Real textured people (assets/people.bin + assets/people/*.jpg, built from Models/NPCs by tools/convert_models.py)
export const CITIZENS = ['cit01', 'cit02', 'cit03', 'cit04', 'cit05', 'cit06', 'cit07', 'cit08', 'cit09', 'cit10', 'cit11', 'cit12', 'cit13', 'cit14', 'cit15']; // cit15: models_sf.bin
export const HOMIES = ['homie1', 'homie2', 'homie3'];          // San Fuerarara, the Fuera Streets gang
export const STORY_PEOPLE = ['tony', 'reba', 'boss', 'gangster', 'crew'];
// net.js sends models as an index into this list: newer people go at the end, so older builds still agree
export const ALL_PEOPLE = ['male', 'female', 'cop', 'swat', ...CITIZENS.slice(0, 14), ...HOMIES, ...STORY_PEOPLE, ...CITIZENS.slice(14)];
const CAP = { male: 12, female: 12, cop: 40, swat: 24, pedA: 24, pedB: 24, pedC: 24, pedD: 24, tony: 6, reba: 6, boss: 8, gangster: 24, crew: 10, homie1: 20, homie2: 20, homie3: 20 };
for (const c of CITIZENS) CAP[c] = 32;
// a model that failed to load falls back to the old procedural people
export function resolveModel(name) { return MODELS[name] ? name : MODELS.pedA ? 'pedA' : 'male'; }
const _m = new THREE.Matrix4(), _r = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1);
const _sph = new THREE.Sphere();
const _d = new THREE.Vector3();
// muzzle distance from the hand along the barrel
const WEAPON_LEN = { pistol: 0.16, smg: 0.3, shotgun: 0.75, rifle: 0.62, rpg: 0.7 };

// ---------------------------------------------------------------- guns, drills, phones in hands
export function weaponGeo(id) {
  if (id.startsWith('att:')) { const [, w, a] = id.split(':'); return attachGeo(w, a); }
  const b = new GeoBuilder();
  const M = (name, ox, oy, oz) => { const m = MODELS[name]; if (!m) return false; const g = m.parts[0].geo.clone(); g.translate(ox, oy, oz); return g; };
  switch (id) {
    case 'pistol': { const g = M('glock', 0, 0.035, 0.045); if (g) return g; b.box(0, 0, 0.04, 0.03, 0.04, 0.17, 0x1a1a1a, F.METAL); b.box(0, -0.06, 0, 0.028, 0.08, 0.035, 0x222222); break; }
    case 'rifle': { const g = M('sg553', 0, 0.06, 0.12); if (g) return g; b.box(0, 0, 0.2, 0.04, 0.06, 0.8, 0x222222, F.METAL); break; }
    case 'smg': { // compact, stubby, long magazine through the grip, folded stock
      const K = 0x1c1d21, G2 = 0x2c2e34; b.boxMM(-0.019, -0.022, -0.07, 0.019, 0.04, 0.2, K, F.METAL); b.boxMM(-0.015, 0.04, -0.06, 0.015, 0.052, 0.19, G2, F.METAL); b.boxMM(-0.005, 0.052, 0.165, 0.005, 0.07, 0.18, K); b.boxMM(-0.012, 0.052, -0.05, 0.012, 0.066, -0.035, K); b.boxMM(-0.021, 0.0, 0.03, -0.018, 0.026, 0.1, 0x4a4d54, F.METAL);
      b.cyl(0, 0.012, 0.2, 0.0115, 0.075, 14, 0x0c0d10, F.METAL, 'z'); b.cyl(0, 0.012, 0.2, 0.017, 0.022, 14, G2, F.METAL, 'z'); b.taper(0, -0.125, -0.012, 0.03, 0.046, 0.105, 0.032, 0.05, G2, 255, 0.008); b.boxMM(-0.0115, -0.215, -0.028, 0.0115, -0.12, 0.006, K, F.METAL); b.boxMM(-0.013, -0.22, -0.031, 0.013, -0.211, 0.009, G2);
      b.boxMM(-0.0035, -0.058, 0.022, 0.0035, -0.053, 0.075, K); b.boxMM(-0.0035, -0.058, 0.071, 0.0035, -0.02, 0.075, K); b.boxMM(-0.013, -0.075, 0.12, 0.013, -0.02, 0.15, G2); for (const s of [-1, 1]) b.boxMM(s * 0.021 - 0.002, -0.004, -0.2, s * 0.021 + 0.002, 0.006, 0.05, 0x5a5e66, F.METAL); b.boxMM(-0.023, -0.06, -0.21, 0.023, 0.02, -0.198, G2); break; }
    case 'shotgun': { const K = 0x1a1b1f, WD = 0x6b4226; b.boxMM(-0.021, -0.03, -0.04, 0.021, 0.045, 0.2, K, F.METAL); b.cyl(0, 0.026, 0.2, 0.0125, 0.42, 16, 0x15161a, F.METAL, 'z'); b.cyl(0, -0.004, 0.2, 0.0145, 0.36, 16, 0x1e2025, F.METAL, 'z'); b.boxMM(-0.012, -0.01, 0.55, 0.012, 0.036, 0.566, K, F.METAL); b.cyl(0, 0.038, 0.605, 0.004, 0.008, 8, 0xd8b35a, F.METAL); b.boxMM(-0.022, 0.004, 0.06, -0.0205, 0.03, 0.14, 0x9aa0a6, F.METAL);
      b.taper(0, -0.028, 0.38, 0.044, 0.17, 0.042, 0.036, 0.17, WD, F.WOOD); for (let i = 0; i < 6; i++) b.boxMM(-0.0235, -0.026, 0.312 + i * 0.024, 0.0235, 0.006, 0.318 + i * 0.024, 0x4a2c18); b.hexa([[-0.017, -0.115, -0.36], [0.017, -0.115, -0.36], [0.017, -0.04, -0.03], [-0.017, -0.04, -0.03], [-0.017, 0.0, -0.36], [0.017, 0.0, -0.36], [0.017, 0.032, -0.03], [-0.017, 0.032, -0.03]], WD, F.WOOD, { bottom: true }); b.boxMM(-0.018, -0.118, -0.378, 0.018, 0.003, -0.358, 0x15161a); b.boxMM(-0.0035, -0.066, 0.0, 0.0035, -0.061, 0.075, K); b.boxMM(-0.0035, -0.066, 0.071, 0.0035, -0.03, 0.075, K); break; }
    // carried at the handles: the hand is at 0, the bag hangs under it
    case 'bag': { const K = 0x7a4326; for (const s of [-1, 1]) { b.boxMM(s * 0.045 - 0.006, -0.17, -0.075, s * 0.045 + 0.006, -0.005, -0.06, K); b.boxMM(s * 0.045 - 0.006, -0.17, 0.06, s * 0.045 + 0.006, -0.005, 0.075, K); b.boxMM(s * 0.045 - 0.006, -0.012, -0.075, s * 0.045 + 0.006, 0.006, 0.075, K); } b.boxMM(-0.055, -0.4, -0.16, 0.055, -0.16, 0.16, K); b.boxMM(-0.058, -0.24, -0.163, 0.058, -0.155, 0.163, 0x8f5230); b.boxMM(-0.062, -0.235, -0.02, 0.062, -0.205, 0.02, 0xd8b45a, F.METAL); break; }
    case 'shopbag': { const K = pick2([0xf2efe6, 0xff6fa5, 0x2fb7b0]); for (const s of [-1, 1]) { b.boxMM(s * 0.05 - 0.003, -0.16, -0.05, s * 0.05 + 0.003, 0.004, -0.044, 0x444444); b.boxMM(s * 0.05 - 0.003, -0.16, 0.044, s * 0.05 + 0.003, 0.004, 0.05, 0x444444); } b.boxMM(-0.06, -0.5, -0.15, 0.06, -0.15, 0.15, K); b.boxMM(-0.0615, -0.38, -0.08, 0.0615, -0.28, 0.08, 0x3a2b52); break; }
    case 'duffel': { const K = 0x23262c; b.cyl(0, -0.27, -0.28, 0.14, 0.56, 12, K, 255, 'z'); for (const z of [-0.12, 0.12]) b.boxMM(-0.144, -0.3, z - 0.018, 0.144, -0.005, z + 0.018, 0x14161a); b.boxMM(-0.02, -0.02, -0.13, 0.02, 0.01, 0.13, 0x14161a); break; }
    case 'rpg':
      b.cyl(0, 0.04, -0.4, 0.05, 1.05, 8, 0x3c4728, 255, 'z'); b.cyl(0, 0.04, 0.65, 0.06, 0.08, 8, 0x5a5f3a, 255, 'z'); b.cyl(0, 0.04, 0.73, 0.06, 0.16, 8, 0x8a8f6a, 255, 'z', 0.01);
      b.box(0, -0.05, 0.0, 0.03, 0.1, 0.04, 0x222222); break;
    case 'drill':
      b.box(0, 0.02, 0.05, 0.06, 0.09, 0.2, 0xffb300); b.box(0, -0.06, 0.0, 0.04, 0.1, 0.05, 0x222222);
      b.cyl(0, 0.02, 0.15, 0.03, 0.04, 6, 0x333333, 255, 'z'); b.cyl(0, 0.02, 0.19, 0.008, 0.12, 6, 0xc0c0c0, F.METAL, 'z', 0.002); break;
    case 'phone':
      b.box(0, 0.02, 0.0, 0.075, 0.15, 0.01, 0x111111); b.box(0, 0.02, 0.0055, 0.065, 0.135, 0.002, 0x3aa0ff, F.EMIT); break;
  }
  return b.build();
}
const pick2 = (a) => a[(Math.random() * a.length) | 0], BAGS = new Set(['bag', 'shopbag', 'duffel']);
const _wm = new THREE.Matrix4(), _wr = new THREE.Matrix4().makeRotationX(Math.PI / 2), _wt = new THREE.Matrix4();
class WeaponRenderer { // (and what's fitted to them: 'att:rifle:sup', attachkit.js)
  constructor(scene, mat) { this.mat = mat; this.scene = scene; this.meshes = {}; }
  mesh(id) {
    let m = this.meshes[id];
    if (!m) {
      m = new THREE.InstancedMesh(weaponGeo(id), this.mat || MAT.inst, id === 'phone' ? 48 : 24); m.cap = id === 'phone' ? 48 : 24;
      m.frustumCulled = false; m.count = 0;
      m.castShadow = !!(G.R && G.R.ultra);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.scene.add(m); this.meshes[id] = m;
    }
    return m;
  }
  begin() { for (const k in this.meshes) this.meshes[k].count = 0; }
  push(id, hand, handY, right) {
    const m = this.mesh(id);
    if (m.count >= m.cap) return;
    if (BAGS.has(id)) { m.setMatrixAt(m.count++, _wm.multiplyMatrices(hand, _wt.makeTranslation(0, handY + 0.01, 0))); return; }
    if (id === 'phone') _wt.makeTranslation(right ? 0.036 : -0.036, handY + 0.02, 0); else _wt.makeTranslation(0, handY, 0.03);
    _wm.multiplyMatrices(hand, _wt).multiply(id === 'phone' ? PHONE_IN_HAND[right ? 1 : 0] : _wr);
    m.setMatrixAt(m.count++, _wm);
  }
  end() { for (const k in this.meshes) { const m = this.meshes[k]; m.visible = m.count > 0; if (m.count) m.instanceMatrix.needsUpdate = true; } }
}

// headwear: one instanced mesh per hat, sat on the head of whatever model is wearing it (hats.js)
const _hm = new THREE.Matrix4(), _hs = new THREE.Matrix4();
class HatRenderer {
  constructor(scene, mat) { this.mat = mat; this.scene = scene; this.meshes = {}; }
  begin() { for (const k in this.meshes) this.meshes[k].count = 0; }
  push(id, b) {
    let m = this.meshes[id];
    if (!m) { if (!hatOf(id)) return; m = this.meshes[id] = new THREE.InstancedMesh(hatGeo(id), this.mat || MAT.inst, 32); m.frustumCulled = false; m.count = 0; m.castShadow = !!(G.R && G.R.ultra); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.scene.add(m); }
    if (m.count >= 32) return;
    const h = b.head; _hs.makeScale(h.r, h.r, h.r * 1.08).setPosition(h.x, h.y, h.z);
    m.setMatrixAt(m.count++, _hm.multiplyMatrices(b.world[b.joints ? HEAD : 0], _hs));
  }
  end() { for (const k in this.meshes) { const m = this.meshes[k]; m.visible = m.count > 0; if (m.count) m.instanceMatrix.needsUpdate = true; } }
}

// uniforms over their own clothes: c.wear = 'ramp' | 'sec' | 'secp' (hats.js), one instanced shell per model and body part
class WearRenderer {
  constructor(scene, mat) { this.mat = mat; this.scene = scene; this.sets = {}; }
  begin() { for (const k in this.sets) for (const s of this.sets[k]) s.m.count = 0; }
  push(id, model, b) {
    const k = id + ':' + model; let S = this.sets[k];
    if (!S) S = this.sets[k] = wearGeo(id, b.model.parts, b.head.y).map(([i, g]) => { const m = new THREE.InstancedMesh(g, this.mat || MAT.inst, 20); m.frustumCulled = false; m.count = 0; m.castShadow = !!(G.R && G.R.ultra); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.scene.add(m); return { i, m }; });
    for (const s of S) if (s.m.count < 20) s.m.setMatrixAt(s.m.count++, b.world[b.joints && !s.i ? CHEST : s.i]);
  }
  end() { for (const k in this.sets) for (const { m } of this.sets[k]) { m.visible = m.count > 0; if (m.count) m.instanceMatrix.needsUpdate = true; } }
}

// bought clothes (garments.js): cut to the body, and drawn with the same bones as the body, so they bend with it. One
// draw call per garment and look; the colours come with each wearer
const FIT_CAP = 12;
class GarmentRenderer {
  constructor(scene, plain) { this.plain = plain; this.scene = scene; this.sets = {}; }
  begin() { for (const k in this.sets) if (this.sets[k]) this.sets[k].n = 0; }
  set(id, b) {
    const k = id + ':' + b.name; if (this.sets[k] !== undefined) return this.sets[k];
    const c = cutOf(id, b.name); if (!c) return (this.sets[k] = null);
    const g = new THREE.InstancedBufferGeometry(), at = (n, a, s, norm) => { const q = new THREE.BufferAttribute(a, s, !!norm); g.setAttribute(n, q); return q; }, ia = (n, s) => { const q = new THREE.InstancedBufferAttribute(new Float32Array(FIT_CAP * s), s); q.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, q); return q; };
    at('position', c.pos, 3); at('normal', c.nor, 3, true); at('col', c.col, 4, true); const own = b.joints ? c.part.slice() : c.part; at('aPart', own, 1);
    const J = jointBlend(b.model, c.base, c.part, c.n, b.model.parts), pv = b.model.parts.map((p) => p.pivot), p2 = new Float32Array(c.n * 3); for (let i = 0; i < c.n; i++) if (c.w[i] >= 0) { J.w[i] = c.w[i]; J.part2[i] = c.w[i] ? c.p2[i] : c.part[i]; } // (woven parts bring their own joints)
    for (let i = 0; i < c.n; i++) for (let j = 0; j < 3; j++) p2[i * 3 + j] = c.pos[i * 3 + j] + pv[c.part[i]][j] - pv[J.part2[i]][j];
    if (b.joints) rebone(b.joints, c.pos, own, J.part2, J.w, p2, c.n);
    at('aPart2', J.part2, 1); at('aW', J.w, 1); at('aPos2', p2, 3); at('aUv', new Uint16Array(c.n * 2), 2, true);
    const S = { n: 0, inst: ia('aInst', 1), paint: ia('aPaint', 3), paint2: ia('aPaint2', 3), skin: ia('aSkin', 3), geo: g };
    const mat = (this.plain ? MAT.basicChar : MAT.makeCharMat)(b.tex, b.W, b.cap); mat.side = THREE.DoubleSide; mat.shadowSide = THREE.BackSide;
    const m = S.m = new THREE.Mesh(g, mat); m.frustumCulled = false; g.instanceCount = 0; if (mat.userData.depth) { m.customDepthMaterial = mat.userData.depth; m.castShadow = m.receiveShadow = true; }
    this.scene.add(m); return (this.sets[k] = S);
  }
  push(fits, b, row, skin) {
    for (const f of fits) {
      const S = this.set(f.id, b); if (!S || S.n >= FIT_CAP) continue; const i = S.n++; if (b.skinTone === undefined) { const B = bodyOf(b.name); b.skinTone = (B && B.skin) || null; } const sk = b.skinTone || skin || WHITE3;
      S.inst.array[i] = row; for (let k = 0; k < 3; k++) { S.paint.array[i * 3 + k] = f.a[k]; S.paint2.array[i * 3 + k] = f.b[k]; S.skin.array[i * 3 + k] = Math.abs(sk[k]); }
    }
  }
  end() { for (const k in this.sets) { const S = this.sets[k]; if (!S) continue; S.m.visible = S.n > 0; S.geo.instanceCount = S.n; if (S.n) S.inst.needsUpdate = S.paint.needsUpdate = S.paint2.needsUpdate = S.skin.needsUpdate = true; } }
}
const WHITE3 = [1, 1, 1];

// hands that close: where every corner of the fingers goes when they roll up into the palm, and the thumb over them. The
// shader moves them there the same way it tucks skin in under clothes (aTuck), for whoever has the FIST bit
const FIST = 64;
function closeHands(parts, T, two) { // (two: a bit for each hand)
  let o = 0; parts.forEach((p, i) => {
    const a = p.geo.attributes.position.array, n = a.length / 3;
    if (i === 2 || i === 4) {
      const s = i === 2 ? 1 : -1; let y0 = 0; for (let k = 1; k < a.length; k += 3) y0 = Math.min(y0, a[k]); // (s: which way the back of the hand faces)
      const f = clamp(-y0 / 0.46, 0.8, 1.15), yk = y0 + 0.088 * f, r = 0.0185 * f, mid = (lo, hi, j) => { let q = 0, m = 0; for (let k = 0; k < a.length; k += 3) if (a[k + 1] > lo && a[k + 1] < hi) { q += a[k + j]; m++; } return m ? q / m : 0; };
      const x0 = mid(yk - 0.012, yk + 0.02, 0), z0 = mid(y0, y0 + 0.06 * f, 2), W = 0.043 * f;
      for (let k = 0; k < n; k++) {
        const x = a[k * 3], y = a[k * 3 + 1], z = a[k * 3 + 2]; let X = x, Y = y, Z = z; const thumb = z > z0 + W && y < yk + 0.05 * f;
        if (thumb) { const q = Math.min(1, (z - z0 - W) / (0.035 * f)); Z = z0 + W - q * 0.034 * f; X = x0 - s * (0.018 + 0.026 * q) * f; Y = yk - (0.004 + 0.02 * q) * f + (y - yk) * 0.25; }
        else if (y < yk) { const t = Math.min(4.3, (yk - y) / r), e = r + clamp((x - x0) * s, -0.011, 0.013) * 0.8; X = x0 - s * r + s * Math.cos(t) * e; Y = yk - Math.sin(t) * e; Z = z0 + clamp(z - z0, -W, W) * 0.94; }
        else continue;
        T[(o + k) * 4] = two && i === 4 ? FIST_R : FIST; T[(o + k) * 4 + 1] = X; T[(o + k) * 4 + 2] = Z; T[(o + k) * 4 + 3] = -Y - 10;
      }
    }
    o += n;
  });
}

// a person's colour picture: loaded once, whoever draws them (the city, the Photo Studio)
const skins = new Map();
function skinTex(url, cb) {
  let e = skins.get(url); if (e && e.t) { cb(e.t); return; } if (e) { e.cbs.push(cb); return; } skins.set(url, e = { t: null, cbs: [cb] });
  new THREE.TextureLoader().load(url, (t) => { t.anisotropy = 4; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; e.t = t; for (const f of e.cbs) f(t); e.cbs.length = 0; }, undefined, () => { skins.delete(url); /* keep vertex colours */ });
}

class Batch {
  constructor(name, scene, plain, more) { // more: { cap } for the Photo Studio. Everybody with nine parts also bends at the waist, the neck, the wrists and the ankles (joints.js)
    const model = MODELS[name];
    this.model = model; this.name = name;
    this.cap = plain ? 2 : more ? more.cap : Math.min(CAP[name] || 24, G.quality && G.quality.small ? 16 : 32); // (room for a full sidewalk of them)
    const parts = model.parts;
    // merge all parts into one geometry with a part index per vertex
    let n = 0;
    for (const p of parts) n += p.geo.attributes.position.count;
    const pos = new Float32Array(n * 3), nor = new Int8Array(n * 3), col = new Uint8Array(n * 4), part = new Uint8Array(n);
    const hasUv = parts.every((p) => p.geo.attributes.aUv);
    const uvs = hasUv ? new Uint16Array(n * 2) : null;
    let o = 0;
    parts.forEach((p, i) => {
      const g = p.geo, c = g.attributes.position.count;
      pos.set(g.attributes.position.array, o * 3);
      if (uvs) uvs.set(g.attributes.aUv.array, o * 2);
      const na = g.attributes.normal.array;
      if (na instanceof Int8Array) nor.set(na, o * 3); else for (let k = 0; k < c * 3; k++) nor[o * 3 + k] = Math.round(na[k] * 127);
      col.set(g.attributes.col.array, o * 4);
      part.fill(i, o, o + c);
      o += c;
    });
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3, true));
    geo.setAttribute('col', new THREE.BufferAttribute(col, 4, true));
    geo.setAttribute('aPart', new THREE.BufferAttribute(part, 1, false));
    if (uvs) geo.setAttribute('aUv', new THREE.BufferAttribute(uvs, 2, true));
    // skin stretching across joints: skin right at an elbow / knee / hip seam also follows the neighbouring part
    // (50/50 on the seam, fading out over a few cm), so seams stay closed instead of opening into gaps
    const { part2, w, pos2 } = jointBlend(model, pos, part, n);
    { // the head: the top of the first part, and how wide it is around the temples
      const p = parts[0].geo.attributes.position.array; let top = -9; for (let k = 1; k < p.length; k += 3) top = Math.max(top, p[k]);
      let x0 = 9, x1 = -9, z0 = 9, z1 = -9; for (let k = 0; k < p.length; k += 3) if (p[k + 1] > top - 0.13 && p[k + 1] < top - 0.05) { x0 = Math.min(x0, p[k]); x1 = Math.max(x1, p[k]); z0 = Math.min(z0, p[k + 2]); z1 = Math.max(z1, p[k + 2]); }
      this.head = { x: (x0 + x1) / 2 || 0, y: top + 0.004, z: (z0 + z1) / 2 || 0, r: Math.min(0.135, Math.max(0.085, Math.max(x1 - x0, (z1 - z0) * 0.86) / 2 + 0.004)) };
    }
    this.joints = parts.length === 9 ? findJoints(parts, this.head) : null; if (this.joints) rebone(this.joints, pos, part, part2, w, pos2, n);
    geo.setAttribute('aPart2', new THREE.BufferAttribute(part2, 1, false));
    geo.setAttribute('aW', new THREE.BufferAttribute(w, 1, false));
    geo.setAttribute('aPos2', new THREE.BufferAttribute(pos2, 3));
    const inst = new Float32Array(this.cap);
    for (let i = 0; i < this.cap; i++) inst[i] = i;
    geo.setAttribute('aInst', new THREE.InstancedBufferAttribute(inst, 1));
    this.paint = new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 3).fill(1), 3);
    this.paint2 = new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 3).fill(1), 3);
    this.skin = new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 3).fill(1), 3);
    this.paint.setUsage(THREE.DynamicDrawUsage); this.paint2.setUsage(THREE.DynamicDrawUsage); this.skin.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aPaint', this.paint); geo.setAttribute('aPaint2', this.paint2); geo.setAttribute('aSkin', this.skin);
    const tk = tuckOf(name), T = new Float32Array(n * 4); if (tk) { let o = 0; for (const t of tk) { T.set(t, o); o += t.length; } } if (parts.length === 9) closeHands(parts, T, !!this.joints); geo.setAttribute('aTuck', new THREE.BufferAttribute(T, 4)); this.hide = new THREE.InstancedBufferAttribute(new Float32Array(this.cap), 1); this.hide.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aHide', this.hide);
    geo.instanceCount = 0;
    this.W = (this.joints ? BONES : parts.length) * 3;
    this.data = new Float32Array(this.W * this.cap * 4);
    this.tex = new THREE.DataTexture(this.data, this.W, this.cap, THREE.RGBAFormat, THREE.FloatType);
    this.tex.magFilter = this.tex.minFilter = THREE.NearestFilter;
    this.tex.generateMipmaps = false;
    this.tex.needsUpdate = true;
    const mat = (plain ? MAT.basicChar : MAT.makeCharMat)(this.tex, this.W, this.cap); mat.side = THREE.DoubleSide; mat.shadowSide = THREE.BackSide; // the inside of the shirt shows where a raised arm leaves the body
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    // the colour texture streams in after boot (Low keeps the baked vertex colours: less memory, same speed)
    const q = G.R && G.R.q;
    if (uvs && model.tex && q && q.name !== 'Low' && this.mesh.material.userData.setMap) {
      const hd = !plain && model.hd && (q.ultra ? !q.perf : q.name === 'High');
      const mat = this.mesh.material;
      skinTex(`assets/people/${model.tex}${hd ? '_hd' : ''}.jpg`, (t) => mat.userData.setMap(t));
    }
    if (this.mesh.material.userData.depth) { // Ultra: characters cast real shadows
      this.mesh.customDepthMaterial = this.mesh.material.userData.depth;
      this.mesh.castShadow = this.mesh.receiveShadow = true;
    }
    this.geo = geo;
    this.count = 0;
    // part offsets relative to parent pivot
    this.offsets = parts.map((p) => {
      const par = p.parent >= 0 ? parts[p.parent].pivot : [0, 0, 0];
      return new THREE.Vector3(p.pivot[0] - par[0], p.pivot[1] - par[1], p.pivot[2] - par[2]);
    });
    this.parents = parts.map((p) => p.parent);
    { // where the hand grips: ~85% down the right forearm part
      const pa = parts[4].geo.attributes.position.array;
      let minY = 0; for (let k = 1; k < pa.length; k += 3) minY = Math.min(minY, pa[k]);
      this.handY = minY * 0.84;
      const sh = parts[6].geo.attributes.position.array; let fy = 0; for (let k = 1; k < sh.length; k += 3) fy = Math.min(fy, sh[k]);
      this.footY = fy || -0.45; // the sole
    }
    this.world = Array.from({ length: this.joints ? BONES : parts.length }, () => new THREE.Matrix4());
    scene.add(this.mesh); this.scene = scene; this.src = { pos, nor, part, n }; this.low = null; this.lows = 0;
  }
  // the same person with a quarter of the corners, for everybody further off: same places, same bones, fewer triangles.
  // They fill the table of bones from the other end
  lowSet() {
    if (this.low) return this.low;
    const { pos, nor, part, n } = this.src, geo = new THREE.InstancedBufferGeometry(), A = this.geo.attributes, cap = this.cap, rep = new Map(), cell = new Int32Array(n), at = new Uint32Array(n), ids = new Map(), ix = [];
    for (let i = 0; i < n; i++) {
      const x = nor[i * 3], y = nor[i * 3 + 1], z = nor[i * 3 + 2], ax = Math.abs(x), ay = Math.abs(y), az = Math.abs(z), side = ax > ay && ax > az ? (x > 0 ? 0 : 1) : ay > az ? (y > 0 ? 2 : 3) : z > 0 ? 4 : 5, s = part[i] ? 0.072 : 0.08;
      const k = part[i] + 16 * (Math.round(pos[i * 3] / s) + 64 + 128 * (Math.round(pos[i * 3 + 1] / s) + 64 + 128 * (Math.round(pos[i * 3 + 2] / s) + 64)));
      let c = ids.get(k); if (c === undefined) ids.set(k, c = ids.size); cell[i] = c; const kk = c * 6 + side; let r = rep.get(kk); if (r === undefined) rep.set(kk, r = i); at[i] = r;
    }
    const src = A.index || this.geo.index, N = src ? src.count : n, I = (i) => (src ? src.getX(i) : i);
    for (let i = 0; i < N; i += 3) { const a = I(i), b = I(i + 1), c = I(i + 2); if (cell[a] !== cell[b] && cell[b] !== cell[c] && cell[a] !== cell[c]) ix.push(at[a], at[b], at[c]); }
    for (const k in A) if (!A[k].isInstancedBufferAttribute) geo.setAttribute(k, A[k]); geo.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(ix) : new Uint16Array(ix), 1));
    const inst = (k, s) => { const q = new THREE.InstancedBufferAttribute(new Float32Array(cap * s), s); q.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(k, q); return q; }, row = new Float32Array(cap); for (let i = 0; i < cap; i++) row[i] = cap - 1 - i;
    geo.setAttribute('aInst', new THREE.InstancedBufferAttribute(row, 1)); const L = this.low = { geo, paint: inst('aPaint', 3), paint2: inst('aPaint2', 3), skin: inst('aSkin', 3), hide: inst('aHide', 1), tris: ix.length / 3, of: N / 3 }; geo.instanceCount = 0;
    const mat = MAT.makeCharMat(this.tex, this.W, cap); mat.side = THREE.DoubleSide; mat.shadowSide = THREE.BackSide; // (no picture on their clothes: the colours in the corners do)
    L.mesh = new THREE.Mesh(geo, mat); L.mesh.frustumCulled = false; if (mat.userData.depth) { L.mesh.customDepthMaterial = mat.userData.depth; L.mesh.castShadow = L.mesh.receiveShadow = true; } this.scene.add(L.mesh); this.src = null; return L;
  }
}

// ---------------------------------------------------------------- joint blending (fake skinning at the seams)
// The people are split into rigid parts. Where two parts were cut apart (elbows, knees, hips) both keep a copy of
// the cut's vertices: the seam. Bending the joint would tear the seam open, so skin near it follows both parts:
// half and half right on the seam, fading back to its own part within a few centimetres. Only the skin AT the
// seam blends, so nothing else gets dragged along (a raised arm used to pull the whole side of the chest with it).
// Joints with no seam (the shoulders: arms are separate pieces that tuck into the torso) stay rigid.
// ref: cloth has no seams of its own, so it uses those of the body it was cut from
export function jointBlend(model, pos, part, n, ref) {
  const part2 = new Uint8Array(n), w = new Float32Array(n), pos2 = new Float32Array(n * 3);
  part2.set(part); pos2.set(pos);
  const ps = model.parts;
  if (ps.length < 9) return { part2, w, pos2 };
  const piv = ps.map((p) => p.pivot);
  // [part a, part b, fade distance]
  const J = [[1, 2, 0.07], [3, 4, 0.07], [5, 6, 0.08], [7, 8, 0.08], [0, 5, 0.12], [0, 7, 0.12], [0, 1, 0.06], [0, 3, 0.06]];
  const ss = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
  const X = new Float32Array(n * 3);
  const at = new Map(), mark = (x, y, z, q) => { const k = Math.round(x * 500) + ',' + Math.round(y * 500) + ',' + Math.round(z * 500); let e = at.get(k); if (!e) at.set(k, e = { parts: new Set(), x, y, z }); e.parts.add(q); };
  for (let i = 0; i < n; i++) { const p = piv[part[i]], x = X[i * 3] = pos[i * 3] + p[0], y = X[i * 3 + 1] = pos[i * 3 + 1] + p[1], z = X[i * 3 + 2] = pos[i * 3 + 2] + p[2]; if (!ref) mark(x, y, z, part[i]); }
  if (ref) ref.forEach((q, j) => { const P = q.geo.attributes.position.array, p = q.pivot; for (let i = 0; i < P.length; i += 3) mark(P[i] + p[0], P[i + 1] + p[1], P[i + 2] + p[2], j); });
  const seams = J.map(([a, b]) => { const out = []; for (const e of at.values()) if (e.parts.has(a) && e.parts.has(b)) out.push(e.x, e.y, e.z); return out; });
  const hipY = (piv[5][1] + piv[7][1]) / 2, cx = (piv[5][0] + piv[7][0]) / 2, skirts = [];
  J.forEach(([a, b], j) => {
    const S = seams[j];
    if (a !== 0 || (b !== 5 && b !== 7) || S.length < 9) return;
    let ys = 0; for (let k = 1; k < S.length; k += 3) ys += S[k];
    const hemY = ys / (S.length / 3);
    if (hemY < hipY - 0.15) skirts.push({ leg: b, hemY, side: Math.sign(piv[b][0] - cx) });
  });
  for (let i = 0; i < n; i++) {
    const p = part[i], x = X[i * 3], y = X[i * 3 + 1], z = X[i * 3 + 2];
    let best = 0, other = p;
    for (let j = 0; j < J.length; j++) {
      const [a, b, L] = J[j], S = seams[j];
      if ((p !== a && p !== b) || S.length < 9) continue; // fewer than 3 seam points: not a real cut
      if (j < 4) { // elbows and knees: by how far along the limb it is. (The cuts are ragged: going by the cut itself left corners standing out)
        const K = piv[b], A = piv[a], dx = K[0] - A[0], dy = K[1] - A[1], dz = K[2] - A[2], l = Math.hypot(dx, dy, dz) || 1, q = ss(-L, L, ((x - K[0]) * dx + (y - K[1]) * dy + (z - K[2]) * dz) / l), wt = p === a ? q : 1 - q; if (wt > best) { best = wt; other = p === a ? b : a; } continue;
      }
      let d2 = Infinity;
      for (let k = 0; k < S.length; k += 3) { const dx = x - S[k], dy = y - S[k + 1], dz = z - S[k + 2], q = dx * dx + dy * dy + dz * dz; if (q < d2) d2 = q; }
      const sk = a === 0 && skirts.find((q) => q.leg === b);
      if (sk && p === b) continue;                                      // skirt hem: the leg stays rigid...
      const wt = (sk ? 1 : 0.5) * (1 - ss(0, L, Math.sqrt(d2)));        // ...and the hem follows it all the way
      if (wt > best) { best = wt; other = p === a ? b : a; }
    }
    // skirts, dresses, long coats: the hip seam is the hem, well below the hips. The skirt (part of the torso) then
    // follows its side's leg more and more on the way down, all the way at the hem, so sitting / walking doesn't
    // leave a rigid tube of fabric with the legs poking out of it
    if (p === 0 && y < hipY - 0.03) for (const sk of skirts) {
      if (Math.sign(x - cx) !== sk.side) continue;
      const wt = ss(hipY - 0.03, sk.hemY, y) * ss(0.01, 0.08, Math.abs(x - cx));
      if (wt > best) { best = wt; other = sk.leg; }
    }
    if (best > 0.002) {
      w[i] = best; part2[i] = other;
      pos2[i * 3] = x - piv[other][0]; pos2[i * 3 + 1] = y - piv[other][1]; pos2[i * 3 + 2] = z - piv[other][2];
    }
  }
  return { part2, w, pos2 };
}

export class CharRenderer {
  // plain: for a little scene of its own (livecall.js), with the simple materials whatever the quality
  // more: { cap } people you can pose bone by bone (studio.js)
  constructor(scene, plain, more) { this.plain = !!plain; this.more = more || null; this.scene = scene; this.batches = {}; this.frustum = new THREE.Frustum(); this.pm = new THREE.Matrix4(); }
  batch(name) { return this.batches[name] || (this.batches[name] = new Batch(name, this.scene, this.plain, this.more)); }
  dispose() {
    const drop = (m) => { if (!m) return; this.scene.remove(m); m.geometry.dispose(); };
    for (const k in this.batches) { const b = this.batches[k]; drop(b.mesh); if (b.low) { drop(b.low.mesh); b.low.mesh.material.dispose(); } b.tex.dispose(); const m = b.mesh.material; if (m.userData.depth) m.userData.depth.dispose(); m.dispose(); }
    for (const R of [this.weapons, this.hats]) if (R) for (const k in R.meshes) this.scene.remove(R.meshes[k]);
    if (this.wears) for (const k in this.wears.sets) for (const s of this.wears.sets[k]) drop(s.m);
    if (this.fits) for (const k in this.fits.sets) { const S = this.fits.sets[k]; if (S) { drop(S.m); if (S.m.material.userData.depth) S.m.material.userData.depth.dispose(); S.m.material.dispose(); } }
    this.batches = {}; this.weapons = this.hats = this.wears = this.fits = null;
  }
  begin(camera) {
    for (const k in this.batches) { this.batches[k].count = 0; this.batches[k].lows = 0; }
    const zoom = camera.projectionMatrix.elements[5] / 1.6; this.lowAt = this.plain || this.more || G.quality.photo ? 1e9 : (clamp(G.quality.lodDist * 0.32, 15, 60) * Math.max(1, zoom)) ** 2;
    const pm = this.plain ? this.pmat || (this.pmat = MAT.basicLite()) : null;
    if (!this.weapons) this.weapons = new WeaponRenderer(this.scene, pm);
    this.weapons.begin();
    if (!this.hats) this.hats = new HatRenderer(this.scene, pm);
    this.hats.begin();
    if (!this.wears) this.wears = new WearRenderer(this.scene, pm);
    this.wears.begin();
    if (!this.fits) this.fits = new GarmentRenderer(this.scene, this.plain);
    this.fits.begin();
    this.pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.pm);
    this.cam = camera.position;
  }
  push(c) {
    if (c.hidden) return; if (c.pz) { this.place(c); return; }
    const dx = c.x - this.cam.x, dz = c.z - this.cam.z;
    const md = G.quality.charDist;
    if (dx * dx + dz * dz > md * md) return;
    if (c.vehicle && !c.isPlayer && dx * dx + dz * dz > 80 * 80) return; // people inside cars: only close enough to see through the glass
    _sph.center.set(c.x, c.y + 0.9, c.z); _sph.radius = 1.4;
    if (!this.frustum.intersectsSphere(_sph)) return;
    if (!c.isPlayer && G.occ && G.occ.on && dx * dx + dz * dz > 100 && G.occ.ball(c.x, c.y + 1, c.z, G.quality.ultra ? 2.4 : 0.9, 1.2)) return; // (behind a building)
    const b = this.batch(c.model);
    if (b.count + b.lows >= b.cap) return;
    const d2 = dx * dx + dz * dz; if (d2 > this.lowAt && !c.isPlayer && !c.fits && !c.wear && !c._wShown && !c.bag && !c.rag) { // further off: the light version of them
      const L = b.lowSet(), i = b.lows++; writePose(b, c, b.cap - 1 - i); if (c.hat && d2 < this.lowAt * 6) this.hats.push(c.hat, b);
      for (const [q, a] of [[c.paint, L.paint], [c.paint2, L.paint2], [c.skin, L.skin]]) for (let j = 0; j < 3; j++) a.array[i * 3 + j] = q ? q[j] : 1;
      return;
    }
    const i = b.count++;
    writePose(b, c, i);
    // whatever is in their hands
    const wid = c._wShown || null;
    if (wid && this.weapons && (!c.vehicle || c.pose.aim)) { // (drive-bys: out of the window)
      const h = b.world[b.joints ? HAND_R : 4], at = c.isPlayer ? onOf(wid) : c.att; this.weapons.push(wid, h, b.handY);
      if (at) for (const a of at) if (hasShape(a)) this.weapons.push(`att:${wid}:${a}`, h, b.handY);
    }
    if (c.gait && c.gait.phone > 0.25 && c.gait.f === G.frame && this.weapons && !c.vehicle) this.weapons.push('phone', b.world[b.joints ? HAND_L : 2], b.handY);
    if (c.bag && !c.vehicle && c.pose.state === 'stand') this.weapons.push(c.bag, b.world[b.joints ? HAND_R : 4], b.handY);
    const own = c.isPlayer && G.player.firstPerson, wear = c.wear && WEAR[c.wear], hat = wear ? wear.hat : c.hat;
    if (hat && !own) this.hats.push(hat, b);
    if (wear && !own) this.wears.push(c.wear, c.model, b);
    const dressed = c.fits && !own && !(wear && wear.arms); b.hide.array[i] = (dressed ? tuckFor(c.fits, b.name) : 0) + (!c._wShown && ((c.pose.guard || 0) > 0.3 || c.pose.pun > 0 && c.pose.punK !== 6) ? FIST + (b.joints ? FIST_R : 0) : c._wShown && b.joints ? FIST_R : 0);
    if (dressed) this.fits.push(c.fits, b, i, c.skin); // (a whole uniform goes on instead of them)
    const p = c.paint, p2 = c.paint2, sk = c.skin;
    if (p) { b.paint.array[i * 3] = p[0]; b.paint.array[i * 3 + 1] = p[1]; b.paint.array[i * 3 + 2] = p[2]; }
    if (p2) { b.paint2.array[i * 3] = p2[0]; b.paint2.array[i * 3 + 1] = p2[1]; b.paint2.array[i * 3 + 2] = p2[2]; }
    if (sk) { b.skin.array[i * 3] = sk[0]; b.skin.array[i * 3 + 1] = sk[1]; b.skin.array[i * 3 + 2] = sk[2]; }
  }
  // somebody in a pose of their own
  place(c) {
    const b = this.batch(c.model); if (b.count >= b.cap) return; const i = b.count++, P = c.pz; poseWorlds(b, c); for (let k = 0; k < b.world.length; k++) writeRow(b, i, k);
    if (c.right) this.weapons.push(c.right, b.world[HAND_R], b.handY, true); if (c.left) this.weapons.push(c.left, b.world[HAND_L], b.handY);
    const wear = c.wear && WEAR[c.wear], hat = wear && wear.hat ? wear.hat : c.hat; if (hat) this.hats.push(hat, b); if (wear) this.wears.push(c.wear, c.model, b);
    const dressed = c.fits && !(wear && wear.arms); b.hide.array[i] = (dressed ? tuckFor(c.fits, b.name) : 0) + (P.fl ? FIST : 0) + (P.fr ? FIST_R : 0); if (dressed) this.fits.push(c.fits, b, i, c.skin);
    for (const [q, a] of [[c.paint, b.paint], [c.paint2, b.paint2], [c.skin, b.skin]]) for (let j = 0; j < 3; j++) a.array[i * 3 + j] = q ? q[j] : 1;
  }
  end() {
    if (this.weapons) this.weapons.end();
    if (this.hats) this.hats.end();
    if (this.wears) this.wears.end();
    if (this.fits) this.fits.end();
    for (const k in this.batches) {
      const b = this.batches[k];
      b.geo.instanceCount = b.count;
      b.mesh.visible = b.count > 0; const L = b.low;
      if (L) { L.geo.instanceCount = b.lows; L.mesh.visible = b.lows > 0; if (b.lows) { b.tex.needsUpdate = true; L.paint.needsUpdate = L.paint2.needsUpdate = L.skin.needsUpdate = true; } }
      if (b.count) {
        b.tex.needsUpdate = true;
        b.paint.needsUpdate = true; b.paint2.needsUpdate = true; b.skin.needsUpdate = b.hide.needsUpdate = true;
      }
    }
  }
  // where every body part of this character is right now (the ragdoll starts from it)
  worldOf(c) { const b = this.batch(c.model); writePose(b, c, -1); return b.world; }
  // world position of a hand (for muzzle flashes)
  handPos(c, out) {
    const b = this.batch(c.model);
    writePose(b, c, -1);
    const h = b.world[b.joints ? HAND_R : 4]; out.set(0, b.handY, 0.05).applyMatrix4(h);
    if (c._wShown && WEAPON_LEN[c._wShown]) { _d.set(0, -1, 0).transformDirection(h); out.addScaledVector(_d, WEAPON_LEN[c._wShown] + muzzleOut(c.isPlayer ? onOf(c._wShown) : c.att, c._wShown)); }
    return out;
  }
}

// ---------------------------------------------------------------- pose -> matrices
const POSE = new Float32Array(9 * 3);
function writeRow(b, row, i) {
  const e = b.world[i].elements, d = b.data, base = (row * b.W + i * 3) * 4;
  d[base] = e[0]; d[base + 1] = e[4]; d[base + 2] = e[8]; d[base + 3] = e[12];
  d[base + 4] = e[1]; d[base + 5] = e[5]; d[base + 6] = e[9]; d[base + 7] = e[13];
  d[base + 8] = e[2]; d[base + 9] = e[6]; d[base + 10] = e[10]; d[base + 11] = e[14];
}
const EXTRA = [[HEAD, CHEST], [HAND_L, 2], [HAND_R, 4], [FOOT_L, 6], [FOOT_R, 8]], _hp = new THREE.Matrix4(), _v3 = new THREE.Vector3();
function writePose(b, c, row) {
  const W = b.world, J = b.joints, n = b.parents.length, pose = c.pose;
  if (c.rag && G.ragdolls) { // ragdoll: every body part sits where its joints are
    const R = G.ragdolls.partWorlds(c); for (let i = 0; i < n; i++) W[i].copy(R[i]);
    if (J) { W[CHEST].copy(R[0]); for (const [i, p] of EXTRA) W[i].copy(W[p]); } if (row >= 0) for (let i = 0; i < W.length; i++) writeRow(b, row, i);
    return;
  }
  // on their feet: where those are, and everything that follows from it (gait.js)
  const g = J && pose.state === 'stand' && !(pose.getup > 0) ? gait(c) : null; X.fill(0); B.fill(0);
  computeAngles(c, pose, g); if (pose.soft > 0) soften(pose); else pose.softA = null;
  const ik = pose.ik && pose.ik.f >= G.frame - 1 ? pose.ik : null; // hands and feet with somewhere to be (seating.js)
  if (ik) { POSE[0] = ik.stand ? POSE[0] + ik.lean : ik.lean; if (!ik.stand && !pose.aim) { POSE[1] = ik.twist; POSE[2] = ik.roll; } else if (ik.stand && ik.turn !== undefined) { POSE[1] += ik.turn; POSE[2] += ik.side; } }
  // root transform
  _e.set(pose.rootPitch, c.yaw, pose.rootRoll, 'YXZ'); _q.setFromEuler(_e); _p.set(c.x + pose.rootX, c.y + pose.rootY, c.z + pose.rootZ); if (g) { _p.x += Math.cos(c.yaw) * B[2]; _p.z -= Math.sin(c.yaw) * B[2]; }
  _m.compose(_p, _q, _s);
  const o0 = b.offsets[0]; if (!J) { _e.set(POSE[0], POSE[1], POSE[2], 'YXZ'); W[0].makeRotationFromEuler(_e).setPosition(o0).premultiply(_m); }
  else { // the back: the hips do less than half of it, the waist the rest, and the head stays level
    _e.set(POSE[0] * 0.42, POSE[1] * 0.42 + B[0], POSE[2] * 0.42 + B[1], 'YXZ'); W[0].makeRotationFromEuler(_e).setPosition(o0).premultiply(_m);
    bend(W[CHEST], W[0], J.piv[CHEST], POSE[0] * 0.58 + X[15], POSE[1] * 0.58 + X[16], POSE[2] * 0.58 + X[17]);
    const q = pose.state === 'dead' ? 0 : -0.42; bend(W[HEAD], W[CHEST], J.piv[HEAD], X[0] + clamp(POSE[0], -0.9, 0.9) * q, X[1], X[2] + POSE[2] * q);
    if (g) _hp.makeRotationFromEuler(_e.set(0, B[0], B[1], 'YXZ')).setPosition(o0).premultiply(_m).multiply(_r.makeTranslation(-o0.x, -o0.y, -o0.z)); // (the hips turn: so do the tops of the legs)
  }
  for (let i = 1; i < n; i++) {
    const par = b.parents[i], o = b.offsets[i]; _e.set(POSE[i * 3], POSE[i * 3 + 1], POSE[i * 3 + 2], 'YXZ'); _r.makeRotationFromEuler(_e).setPosition(o);
    W[i].multiplyMatrices(par < 0 ? (g ? _hp : _m) : J && par === 0 ? W[CHEST] : W[par], _r);
  }
  if (c.fromRag) { easeOut(b, c.fromRag); if (J) { W[CHEST].copy(W[0]); for (const [i, p] of EXTRA) W[i].copy(W[p]); } if (row >= 0) for (let i = 0; i < W.length; i++) writeRow(b, row, i); return; }
  const own = b.own || (b.own = []); own.length = 0; if (g && g.ik > 0.01) legs(b, c, g, g.ik);
  if (ik && n >= 9) {
    if (ik.fL.w > 0) solveLimb(b, 5, 6, ik.fL, 0, -b.footY, 1, 0.16);
    if (ik.fR.w > 0) solveLimb(b, 7, 8, ik.fR, 0, -b.footY, 1, -0.16);
    if (ik.fL.w > 0) own[FOOT_L] = false; if (ik.fR.w > 0) own[FOOT_R] = false;
  }
  if (g && !pose.handsUp && !pose.cuffed && !pose.drill) { // both hands on the gun, one on the phone
    const free = (pose.activity ? 0 : 1) * (1 - Math.max(pose.wall || 0, pose.slide || 0, pose.cower || 0)) * (pose.pun > 0 ? 1 - Math.min(1, pose.pun * 7, (1 - pose.pun) * 4) : 1) * (pose.drawT > 0 ? 1 - Math.sin(pose.drawT * Math.PI) : 1) * (pose.reach > 0 ? 1 - Math.sin(pose.reach * Math.PI) : 1);
    if (c._wShown && free > 0.01) gunHands(b, c, pose, g, (pose.holdT || 0) * free, (pose.aimT || 0) * free); if (g.phone > 0) phoneHand(b, c, pose, g);
  }
  if (ik && n >= 9) {
    if (ik.hL.w > 0) { solveLimb(b, 1, 2, ik.hL, 0, -b.handY, -1, 0.22); own[HAND_L] = false; }
    if (ik.hR.w > 0) { solveLimb(b, 3, 4, ik.hR, 0, -b.handY, -1, -0.22); own[HAND_R] = false; }
  }
  if (J) for (const [i, p] of EXTRA) if (i !== HEAD && !own[i]) W[i].copy(W[p]);
  if (row >= 0) for (let i = 0; i < W.length; i++) writeRow(b, row, i);
}
// a bone that shares its parent's space, turned around its joint
function bend(m, parent, piv, x, y, z) { _e.set(x, y, z, 'YXZ'); _r.makeRotationFromEuler(_e); _v3.set(-piv[0], -piv[1], -piv[2]).applyMatrix4(_r); _r.setPosition(_v3.x + piv[0], _v3.y + piv[1], _v3.z + piv[2]); m.multiplyMatrices(parent, _r); }

// out of the ragdoll and into the pose, part by part, without a jump
function easeOut(b, F) {
  const k = F.k * F.k * (3 - 2 * F.k);
  for (let i = 0; i < b.parents.length && F.W[i]; i++) {
    const e = b.world[i].elements, o = F.W[i].elements; for (let j = 0; j < 15; j++) e[j] += (o[j] - e[j]) * k;
    _hx.set(e[0], e[1], e[2]); _k.set(e[4], e[5], e[6]).normalize(); _hx.addScaledVector(_k, -_hx.dot(_k)).normalize(); _hz.crossVectors(_hx, _k);
    e[0] = _hx.x; e[1] = _hx.y; e[2] = _hx.z; e[4] = _k.x; e[5] = _k.y; e[6] = _k.z; e[8] = _hz.x; e[9] = _hz.y; e[10] = _hz.z;
  }
}

// two-bone reach: turn an upper and a lower limb so its end is at t (x, y, z in the world, w = how strongly).
// bend 1: a knee (points forward and up), -1: an elbow (points back and down). side = how far it leans outwards.
const _a = new THREE.Vector3(), _bV = new THREE.Vector3(), _t = new THREE.Vector3(), _D = new THREE.Vector3(), _P = new THREE.Vector3(), _hx = new THREE.Vector3(), _hz = new THREE.Vector3(), _dn = new THREE.Vector3(), _k = new THREE.Vector3(), _sq = new THREE.Quaternion();
function solveLimb(b, up, lo, t, _x, l2, bend, side) {
  const U = b.world[up], Lw = b.world[lo], re = _m.elements; _a.setFromMatrixPosition(U); _bV.setFromMatrixPosition(Lw);
  const l1 = Math.max(0.05, _a.distanceTo(_bV)); _k.set(0, -l2, 0).applyMatrix4(Lw); // where the animation has the end now
  _t.set(t.x, t.y, t.z); if (t.w < 1) _t.lerp(_k, 1 - t.w);
  _D.subVectors(_t, _a); let d = _D.length(); if (d < 1e-4) return; _D.multiplyScalar(1 / d); d = Math.min(l1 + l2 - 0.004, Math.max(Math.abs(l1 - l2) + 0.02, d));
  // the pole: turn the limb from hanging straight down to where it points by the shortest way, so it never twists in
  // its socket, and see where the knee's front (or the elbow's back) ends up; a touch outwards on top
  const re2 = bend > 0 ? re : b.world[b.joints ? CHEST : 0].elements, z = bend > 0 ? 1 : -1; _k.set(-re2[4], -re2[5], -re2[6]); _sq.setFromUnitVectors(_k, _D);
  _P.set(re2[8] * z + re2[0] * side, re2[9] * z + re2[1] * side, re2[10] * z + re2[2] * side).applyQuaternion(_sq);
  _P.addScaledVector(_D, -_P.dot(_D)); if (_P.lengthSq() < 1e-6) return; _P.normalize();
  const x = (l1 * l1 + d * d - l2 * l2) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  if (bend > 0) _hx.crossVectors(_P, _D); else _hx.crossVectors(_D, _P);
  _k.copy(_a).addScaledVector(_D, x).addScaledVector(_P, h);                     // the knee or elbow
  _t.copy(_a).addScaledVector(_D, d);
  _dn.subVectors(_a, _k).normalize(); _hz.crossVectors(_hx, _dn); U.makeBasis(_hx, _dn, _hz); U.setPosition(_a);
  const o = b.offsets[lo]; _k.set(o.x, o.y, o.z).applyMatrix4(U);
  _dn.subVectors(_k, _t).normalize(); _hz.crossVectors(_hx, _dn).normalize(); Lw.makeBasis(_hx, _dn, _hz); Lw.setPosition(_k);
}

// angles: [x, y, z] per part. Arms hang down in the rest pose. Negative x swings limbs forward.
const SITP = new Float32Array(9 * 3);
function setA(A, i, x, y, z) { A[i * 3] = x; A[i * 3 + 1] = y; A[i * 3 + 2] = z; }
function mixA(i, x, y, z, t) { POSE[i * 3] += (x - POSE[i * 3]) * t; POSE[i * 3 + 1] += (y - POSE[i * 3 + 1]) * t; POSE[i * 3 + 2] += (z - POSE[i * 3 + 2]) * t; }

// seated pose (car or bike) into SITP
function sitAngles(P) {
  SITP.fill(0);
  const set = (i, x, y, z) => setA(SITP, i, x, y, z);
  const bike = P.state === 'bike';
  const ph = P.phase;
  set(0, bike ? 0.35 + (P.tuck || 0) : 0.05, 0, 0);
  set(5, bike ? -1.25 : -1.45, 0, bike ? 0.25 : 0.12); set(7, bike ? -1.25 : -1.45, 0, bike ? -0.25 : -0.12);
  set(6, bike ? 1.55 : 1.4, 0, 0); set(8, bike ? 1.55 : 1.4, 0, 0);
  // in a car seat (set this frame by placeDriver / placePassenger): legs stretched out to the pedals, not
  // dangling through the floor now that you can see inside
  if (!bike && P.carSeat === G.frame) { set(5, -1.47, 0, 0.08); set(7, -1.47, 0, -0.08); set(6, 0.28, 0, 0); set(8, 0.28, 0, 0); }
  const arm = bike ? -1.05 - (P.tuck || 0) * 0.5 : -1.0;
  const steer = P.steer || 0;
  set(1, arm + steer * 0.25, 0, 0.18); set(3, arm - steer * 0.25, 0, -0.18);
  set(2, -0.45, 0, 0); set(4, -0.45, 0, 0);
  if (P.aim) { set(3, -1.5 - P.aimPitch, 0, -0.1); set(4, 0, 0, 0); set(0, 0.1, P.aimTwist || 0, 0); }
  if (P.pedal) { set(5, -1.1 + Math.sin(ph) * 0.35, 0, 0.1); set(7, -1.1 - Math.sin(ph) * 0.35, 0, -0.1); set(6, 1.3 + Math.cos(ph) * 0.3, 0, 0); set(8, 1.3 - Math.cos(ph) * 0.3, 0, 0); }
  if (P.slump) { set(0, 0.62, 0.15, 0.3); set(1, 0.05, 0, 0.2); set(3, 0.1, 0, -0.15); set(2, -0.1, 0, 0); set(4, -0.1, 0, 0); } // dead in the seat
  // swinging a leg over the bike while mounting
  if (bike && P.mount > 0 && P.mount < 1) { const k = Math.sin(P.mount * Math.PI); SITP[7 * 3] -= k * 0.6; SITP[7 * 3 + 2] -= k * 0.9; SITP[8 * 3] -= k * 0.8; }
}

// vaulting, climbing, falling: every pose flows into the next one (P.soft: how quickly)
function soften(P) {
  let A = P.softA; if (!A) { A = P.softA = new Float32Array(32); A.set(P.lastA || POSE); A[31] = -1; if (!P.lastA) { A[27] = P.rootPitch; A[28] = P.rootRoll; A[29] = P.rootY; } P.softX = P.rootX; P.softZ = P.rootZ; }
  if (A[31] !== G.frame % 65536) {
    A[31] = G.frame % 65536; const k = 1 - Math.exp(-P.soft * Math.min(0.05, G.dt || 0.016)); for (let i = 0; i < 27; i++) A[i] += (POSE[i] - A[i]) * k;
    A[27] += (P.rootPitch - A[27]) * k; A[28] += (P.rootRoll - A[28]) * k; A[29] += (P.rootY - A[29]) * k; P.softX += (P.rootX - P.softX) * k; P.softZ += (P.rootZ - P.softZ) * k;
  }
  for (let i = 0; i < 27; i++) POSE[i] = A[i]; P.rootPitch = A[27]; P.rootRoll = A[28]; P.rootY = A[29]; P.rootX = P.softX; P.rootZ = P.softZ;
}

function computeAngles(c, P, g) {
  POSE.fill(0);
  const set = (i, x, y, z) => { POSE[i * 3] = x; POSE[i * 3 + 1] = y; POSE[i * 3 + 2] = z; };
  const ph = P.phase, w = P.walk, run = P.run;
  const seated = P.state === 'sit' || P.state === 'bike';
  if (!seated) { // vehicles (and the enter/exit animation) place seated riders themselves
    P.rootX = 0; P.rootZ = 0;
    P.rootY = 0; P.rootPitch = 0; P.rootRoll = 0;
  }
  if (P.state === 'dead' || P.state === 'ragdoll') {
    const f = P.fall; // 0..1
    P.rootPitch = -1.5 * f * P.fallDir;
    P.rootY = 0.15 * f;
    P.rootRoll = P.spin || 0;
    set(1, -0.4 * f, 0, 1.2 * f); set(3, -0.2 * f, 0, -1.3 * f);
    set(2, -0.3 * f, 0, 0); set(4, -0.6 * f, 0, 0);
    set(5, -0.3 * f, 0, 0.2 * f); set(7, 0.1 * f, 0, -0.25 * f); set(6, 0.4 * f, 0, 0); set(8, 0.2 * f, 0, 0);
    return;
  }
  if (P.getup > 0 && P.state === 'stand') { // climbing back up after a knock-down
    const K = (P.fallDir || 1) < 0 ? UP_FRONT : UP_BACK, u = 1 - P.getup, h = c.model_hipY; let i = 1; while (i < K.length - 1 && K[i][0] < u) i++;
    const A = K[i - 1], B = K[i], q = clamp((u - A[0]) / (B[0] - A[0]), 0, 1), k = q * q * (3 - 2 * q), v = (n) => A[n] + (B[n] - A[n]) * k, p = v(2), H = v(1) * h;
    // the hips stay over the spot where they landed, the rest moves around them
    P.rootPitch = p; P.rootY = H - h * Math.cos(p); P.rootX = -h * Math.sin(p) * Math.sin(c.yaw); P.rootZ = -h * Math.sin(p) * Math.cos(c.yaw);
    set(0, v(3), 0, v(4)); set(1, v(5), 0, v(6)); set(2, v(7), 0, 0); set(3, v(8), 0, -v(9)); set(4, v(10), 0, 0); set(5, v(11), 0, 0.05); set(6, v(12), 0, 0); set(7, v(13), 0, -0.05); set(8, v(14), 0, 0);
    return;
  }
  if (P.state === 'swim') {
    if (P.diveP !== undefined && P.diveP !== null) { // under water (dive.js): laid out along the way you're going, legs fluttering, turning about the middle of the body
      const p = P.diveP, h = Math.cos(p) * 0.95, [L, R] = diveLegs(P), j = P.jab || 0, q = Math.sin(P.idleT * 1.3) * 0.08 * (1 - (P.kick || 0)); P.rootPitch = Math.PI / 2 - p; P.rootX = -Math.sin(c.yaw) * h; P.rootZ = -Math.cos(c.yaw) * h; P.rootY = -Math.sin(p) * 0.95;
      set(0, 0.04 + j * 0.1, 0, 0); set(1, 0.28 + q, 0, 0.3); set(2, -0.35, 0, 0); set(3, 0.28 - q - j * 2.5, 0, -0.3 + j * 0.25); set(4, -0.35 + j * 0.3, 0, 0); set(5, L[0], 0, 0.04); set(6, L[1], 0, 0); set(7, R[0], 0, -0.04); set(8, R[1], 0, 0);
      return;
    }
    P.rootPitch = 1.3; P.rootY = 0.55;
    set(1, -2.5 + Math.sin(ph) * 1.2, 0, 0.3); set(3, -2.5 - Math.sin(ph) * 1.2, 0, -0.3);
    set(5, Math.sin(ph * 2) * 0.35, 0, 0); set(7, -Math.sin(ph * 2) * 0.35, 0, 0);
    return;
  }
  const sb = seated ? (P.sitBlend === undefined ? 1 : P.sitBlend) : 0;
  if (sb < 1) {
    // standing / walking
    const s = Math.sin(ph), cph = Math.cos(ph);
    const amp = (0.45 + run * 0.45) * w;
    if (g) { gaitPose(c, P, g, set); if (!onFeet(P)) { const k = g.ik; for (let i = 0; i < 18; i++) X[i] *= k; B[0] *= k; B[1] *= k; B[2] *= k; P.rootPitch = P.rootRoll = P.rootY = 0; } }
    else {
    set(5, -s * amp - run * 0.15 * w, 0, 0.03);
    set(7, s * amp - run * 0.15 * w, 0, -0.03);
    set(6, (Math.max(0, cph) * (0.6 + run * 0.9)) * w + 0.05, 0, 0);
    set(8, (Math.max(0, -cph) * (0.6 + run * 0.9)) * w + 0.05, 0, 0);
    set(1, s * amp * 0.9, 0, 0.06); set(3, -s * amp * 0.9, 0, -0.06);
    set(2, -0.15 - run * 0.9 * w, 0, 0); set(4, -0.15 - run * 0.9 * w, 0, 0);
    set(0, run * 0.22 * w, 0, 0);
    if (!seated) P.rootY = -Math.abs(cph) * 0.05 * w + (P.jumpY || 0);
    if (w < 0.05) { const br = Math.sin(P.idleT * 2) * 0.02; set(1, br, 0, 0.08); set(3, -br, 0, -0.08); }
    }
    // holding a weapon at the side ("low ready")
    const hold = P.holdT || 0;
    if (hold > 0) {
      const two = !g || P.twoHand, q = two ? hold : hold * 0.3; mixA(3, -0.45 - s * amp * 0.25, 0, -0.08, q); mixA(4, -0.75, 0, 0, q);
      if (P.twoHand) { mixA(1, -0.6, 0, -0.35, hold); mixA(2, -0.9, 0, 0, hold); }
    }
    // drawing / holstering swing
    if (P.drawT > 0) { const k = Math.sin(P.drawT * Math.PI); mixA(3, 0.35, 0, -0.35, k); mixA(4, -0.9, 0, 0, k); }
    if (P.handsUp) { set(1, -2.9, 0, 0.35); set(3, -2.9, 0, -0.35); set(2, -0.4, 0, 0); set(4, -0.4, 0, 0); }
    if (P.cuffed) { set(1, 0.5, 0.3, 0.2); set(3, 0.5, -0.3, -0.2); set(2, -0.7, 0.6, 0); set(4, -0.7, -0.6, 0); }
    // aiming blends in over ~0.2s
    const at = P.aimT || 0;
    if (at > 0.001) {
      const ap = P.aimPitch || 0;
      POSE[1] += ((P.aimTwist || 0) - POSE[1]) * at;
      mixA(3, -1.57 - ap, 0, -0.05, at); mixA(4, 0, 0, 0, at);
      if (P.twoHand) { mixA(1, -1.35 - ap, 0, -0.55, at); mixA(2, -0.5, 0, 0, at); }
    }
    if (g && P.twoHand && at > 0 && !P.activity) { X[16] -= 0.3 * at; X[1] += 0.3 * at; } // (side on, the shoulder behind the gun)
    if (!g && P.phoneOut && !P.handsUp && !P.cuffed) { mixA(1, -0.55, 0.2, -0.15, 1); mixA(2, -1.85, 0, 0, 1); }
    if (P.punch > 0) { const k = Math.sin(P.punch * Math.PI); set(3, -1.5 * k, 0, -0.1); set(4, -0.2 * (1 - k), 0, 0); }
    if (P.drill) { set(3, -1.3, 0, -0.1); set(4, -0.3, 0, 0); set(1, -1.2, 0, 0.3); set(2, -0.6, 0, 0); }
    if (P.reach > 0) { const k = Math.sin(P.reach * Math.PI); mixA(1, -1.3, 0, 0.5, k); mixA(2, -0.3, 0, 0, k); } // opening a car door
    const sn = P.sneak || 0;
    if (sn > 0.01 && !P.activity) { // crouched: hips down, knees bent, leaning into it, arms in
      const st = s * 0.42 * w, aw = g ? Math.cos(g.ph * Math.PI * 2) * 0.3 * w : 0; mixA(5, -1.0 - st, 0, 0.1, sn); mixA(7, -1.0 + st, 0, -0.1, sn); mixA(6, 1.35 + Math.max(0, cph) * 0.45 * w, 0, 0, sn); mixA(8, 1.35 + Math.max(0, -cph) * 0.45 * w, 0, 0, sn);
      POSE[0] += (0.55 - POSE[0]) * sn; P.rootY = P.rootY * (g ? 1 : 1 - sn) - (g ? 0.2 : 0.29) * sn; const am = g ? -0.3 : -0.75; if (!(P.aimT > 0.1)) { mixA(1, am + (g ? aw : s * 0.12 * w), 0, 0.2, sn); mixA(2, -1.15, 0, 0, sn); if (!(P.holdT > 0.3)) { mixA(3, am - (g ? aw : s * 0.12 * w), 0, -0.2, sn); mixA(4, -1.15, 0, 0, sn); } }
    }
    // behind something low, back against it (cover.js): right down on your heels
    const cv = P.cov || 0, wl = P.wall || 0, sl = P.slide || 0, idle = !(P.aimT > 0.1);
    if (cv > 0.01 && !P.activity) { mixA(5, -1.74, 0, 0.16, cv); mixA(7, -1.62, 0, -0.2, cv); mixA(6, 2.1, 0, 0, cv); mixA(8, 2.0, 0, 0, cv); POSE[0] += (0.06 - POSE[0]) * cv; P.rootY += (-0.44 - P.rootY) * cv; }
    // too tall to look over: flat against it, gun up by your chest
    if (wl > 0.01 && !P.activity) { mixA(5, -0.24, 0, 0.07, wl); mixA(7, -0.1, 0, -0.09, wl); mixA(6, 0.3, 0, 0, wl); mixA(8, 0.16, 0, 0, wl); POSE[0] += (-0.07 - POSE[0]) * wl; P.rootY += (-0.03 - P.rootY) * wl; if (idle) { mixA(1, -0.1, 0, 0.16, wl); if (P.holdT > 0.3) { mixA(3, -0.62, 0, -0.06, wl); mixA(4, -1.75, 0, 0, wl); } else mixA(3, -0.1, 0, -0.16, wl); } }
    // the last bit at a run: down on your hip, one leg out in front, a hand behind you
    if (sl > 0.01 && !P.activity) { mixA(5, -1.5, 0, 0.1, sl); mixA(6, 0.14, 0, 0, sl); mixA(7, -1.75, 0, -0.42, sl); mixA(8, 2.4, 0, 0, sl); POSE[0] += (-0.4 - POSE[0]) * sl; P.rootY += (-0.58 - P.rootY) * sl; if (idle) { mixA(1, 0.75, 0, 0.42, sl); mixA(2, -0.3, 0, 0, sl); } }
    // off the ground: knees up, arms out. And coming down on it: knees soak it up
    const air = P.airT || 0, sq = P.squat || 0;
    if (g && air > 0.01 && !P.activity) airPose(c, P, g, air, mixA, !(P.aimT > 0.1) && !(hold > 0.3 && P.twoHand) && !(g.phone > 0.1));
    else if (air > 0.01 && !P.activity) { mixA(5, -0.95, 0, 0.1, air); mixA(6, 1.15, 0, 0, air); mixA(7, 0.1, 0, -0.1, air); mixA(8, 0.85, 0, 0, air); if (!(P.aimT > 0.1)) { mixA(1, -0.35, 0, 0.75, air); mixA(2, -0.55, 0, 0, air); if (!(hold > 0.3)) { mixA(3, 0.25, 0, -0.7, air); mixA(4, -0.6, 0, 0, air); } } POSE[0] += 0.12 * air; }
    if (sq > 0.01 && !P.activity) { POSE[15] -= 0.95 * sq; POSE[18] += 1.5 * sq; POSE[21] -= 0.75 * sq; POSE[24] += 1.4 * sq; POSE[0] += 0.4 * sq; P.rootY -= 0.3 * sq; }
    if (!P.activity) fightPose(P, s, w);
    else activityPose(P, set, c.yaw);
  }
  if (sb > 0) {
    sitAngles(P);
    for (let i = 0; i < 27; i++) POSE[i] += (SITP[i] - POSE[i]) * sb;
  }
}

// getting up again. How far along, how high the hips are (1: standing), how far the whole body is tipped over, then the
// joints: back (bend, lean), left arm (swing, out), elbow, right arm (swing, out), elbow, left leg, knee, right leg, knee
const ONE_KNEE = [0.72, 0.5, 0.02, 0.62, 0, -0.75, 0.1, -0.6, -0.35, 0.1, -0.35, -1.5, 1.6, 0.12, 1.55], HUNCHED = [0.88, 0.84, 0, 0.55, 0.05, -0.5, 0.02, -0.95, -0.25, 0.1, -0.5, -0.6, 0.92, -0.34, 0.82], UPRIGHT = [1, 1, 0, 0, 0, 0, 0.08, 0, 0, 0.08, 0, 0, 0.05, 0, 0.05];
const UP_BACK = [ // off your back: onto your elbows, sit up, one foot under you
  [0, 0.15, -1.5, 0, 0, -0.1, 0.5, -0.25, -0.05, 0.6, -0.3, 0.02, 0.05, 0, 0.1],
  [0.2, 0.16, -1.5, 0.5, 0.04, 0.75, 0.32, -0.9, 0.8, 0.36, -0.95, -0.5, 0.95, 0, 0.15],
  [0.46, 0.18, -1.45, 1.42, 0, 0.35, 0.42, -0.35, 0.55, 0.35, -0.2, -0.95, 1.62, -0.35, 0.75], ONE_KNEE, HUNCHED, UPRIGHT];
const UP_FRONT = [ // off your face: push up, hands and knees, one foot under you
  [0, 0.15, 1.5, 0, 0, -0.35, 1.15, -0.9, -0.3, 1.25, -0.8, 0, 0.05, 0, 0.05],
  [0.24, 0.17, 1.5, -0.42, 0, -0.95, 0.3, -0.75, -0.95, 0.3, -0.75, -0.05, 0.1, -0.1, 0.3],
  [0.5, 0.46, 1.32, -0.02, 0, -1.3, 0.08, -0.05, -1.3, 0.08, -0.05, -1.32, 1.5, -1.3, 1.5], ONE_KNEE, HUNCHED, UPRIGHT];

// a fist fight (fists.js), and taking a hit (hurt.js). Everything goes on top of standing or walking
const ss01 = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
// one punch: cock it (below 0), out (1 at a, when it lands), hold it there a moment, and back
function swingK(k, a) { const w = a * 0.62; if (k < w) return -0.4 * ss01(k / w); if (k < a) { const q = (k - w) / (a - w); return -0.4 + 1.4 * q * (2 - q); } return k < a + 0.1 ? 1 : 1 - ss01((k - a - 0.1) / (0.9 - a)); }
function fightPose(P, s, w) {
  const g = P.guard || 0, pun = P.pun || 0, t = P.idleT, ga = Math.max(g, pun > 0 ? Math.min(1, pun * 7, (1 - pun) * 4) : 0);
  if (ga > 0.01) { // hands up, left foot in front, light on your feet
    const b = Math.sin(t * 6.4), still = 1 - Math.min(1, w) * 0.8;
    mixA(1, -1.0 + b * 0.04, 0.12, 0.12, ga); mixA(2, -1.92 - b * 0.05, 0, 0, ga); mixA(3, -0.8 - b * 0.04, 0.12, -0.14, ga); mixA(4, -2.1 + b * 0.05, 0, 0, ga);
    POSE[0] += 0.14 * g; POSE[1] -= 0.18 * g; POSE[15] -= 0.36 * still * g; POSE[18] += 0.4 * g; POSE[21] += 0.2 * still * g; POSE[24] += 0.42 * g; P.rootY -= (0.055 - b * 0.012) * g;
  }
  const cw = P.cower || 0;
  if (cw > 0.01) { const tr = Math.sin(t * 33) * 0.03; mixA(1, -1.4 + tr, -0.2, 0.08, cw); mixA(2, -1.85 - tr, 0, 0, cw); mixA(3, -1.25 - tr, 0.22, -0.08, cw); mixA(4, -2.0 + tr, 0, 0, cw); POSE[0] += (0.16 + tr * 0.4) * cw; POSE[15] -= 0.3 * cw; POSE[18] += 0.55 * cw; POSE[21] -= 0.16 * cw; POSE[24] += 0.5 * cw; P.rootY -= 0.07 * cw; }
  const so = P.sore || 0;
  if (so > 0.01) { POSE[0] += 0.3 * so; if (!(P.aimT > 0.2)) { mixA(1, -0.5, -0.65, 0.02, so); mixA(2, -1.5, 0, 0, so); } if (P.lame) { const d = Math.max(0, s) * w * so; P.rootY -= d * 0.08; POSE[2] += d * 0.2; POSE[24] *= 1 - 0.7 * so; } }
  if (P.dodge > 0) { // out of the way of one: to the side and down, or leaning back
    const A = Math.sin(Math.min(1, P.dodge) * Math.PI), S = P.dodgeS || 0; if (S) { POSE[2] -= 0.55 * S * A; POSE[1] += 0.25 * S * A; POSE[0] += 0.32 * A; } else POSE[0] -= 0.48 * A;
    POSE[15] -= 0.55 * A; POSE[18] += 0.95 * A; POSE[21] -= 0.45 * A; POSE[24] += 0.95 * A; P.rootY -= 0.15 * A;
  }
  if (pun > 0) {
    const a = P.punA || 0.35, k = swingK(pun, a), f = Math.max(0, k), c = Math.max(0, -k) * 2.5;
    switch (P.punK) {
      case 1: mixA(1, -0.6, 0.2, 0.16, c); mixA(2, -2.15, 0, 0, c); mixA(1, -1.52, 0.4, 0.02, f); mixA(2, -0.05, 0, 0, f); POSE[1] += 0.18 * c - 0.42 * f; POSE[0] += 0.08 * f; break; // jab
      case 2: mixA(3, -0.2, 0, -0.28, c); mixA(4, -2.2, 0, 0, c); mixA(3, -1.55, -0.36, -0.02, f); mixA(4, -0.04, 0, 0, f); POSE[1] += -0.32 * c + 0.76 * f; POSE[0] += 0.14 * f; POSE[21] += 0.18 * f; break; // straight right
      case 3: mixA(1, 0, -0.15, 1.15, c); mixA(2, -1.25, 0, 0, c); mixA(1, 0, -1.05, 1.42, f); mixA(2, -1.3, 0, 0, f); POSE[1] += 0.36 * c - 0.62 * f; break; // left hook
      case 5: mixA(3, 0, 0.15, -1.15, c); mixA(4, -1.25, 0, 0, c); mixA(3, 0, 1.05, -1.42, f); mixA(4, -1.3, 0, 0, f); POSE[1] += -0.36 * c + 0.72 * f; break; // right hook
      case 4: mixA(3, 0.35, 0, -0.2, c); mixA(4, -1.7, 0, 0, c); mixA(3, -1.5, -0.1, -0.05, f); mixA(4, -1.7, 0, 0, f); POSE[0] += 0.32 * c - 0.16 * f; POSE[1] += -0.2 * c + 0.42 * f; P.rootY += -0.11 * c + 0.05 * f; POSE[15] -= 0.25 * c; POSE[18] += 0.5 * c; POSE[21] -= 0.25 * c; POSE[24] += 0.5 * c; break; // uppercut
      case 6: { // the gun: both hands on it, turn, and away with it
        const o = 1 - ss01((pun - 0.8) / 0.2), r = ss01(pun / 0.2) * o, tw = ss01((pun - 0.26) / 0.22) * o, fl = ss01((pun - 0.52) / 0.14) * o;
        mixA(1, -1.35, 0.05, 0, r); mixA(2, -0.28, 0, 0, r); mixA(3, -1.3, 0.12, 0, r); mixA(4, -0.35, 0, 0, r); POSE[0] += 0.16 * r;
        mixA(1, -0.75, -0.1, 0.1, tw); mixA(2, -1.35, 0, 0, tw); mixA(3, -0.75, 0.15, 0, tw); mixA(4, -1.25, 0, 0, tw); POSE[1] += 0.75 * tw - 1.25 * fl; P.rootY -= 0.07 * tw;
        mixA(3, -0.85, 0, -1.5, fl); mixA(4, -0.12, 0, 0, fl); break;
      }
    }
  }
  if (P.hit > 0) { // it lands: quick in, slowly out again
    const q = 1 - P.hit, A = q < 0.14 ? q / 0.14 : 1 - ss01((q - 0.14) / 0.86), F = P.hitF || 0, S = P.hitS || 0;
    POSE[2] -= 0.32 * S * A; POSE[15] -= 0.22 * A; POSE[18] += 0.42 * A; POSE[21] -= 0.1 * A; POSE[24] += 0.38 * A; P.rootY -= 0.05 * A;
    if (P.hitZ === 1) { POSE[0] -= 0.52 * (F || 0.5) * A; POSE[1] -= 0.55 * S * A; mixA(1, -0.35, 0, 0.6, 0.75 * A); mixA(2, -0.85, 0, 0, 0.75 * A); mixA(3, -0.2, 0, -0.65, 0.75 * A); mixA(4, -0.7, 0, 0, 0.75 * A); }
    else if (P.hitZ === 2) { POSE[1] += (S > 0 ? 0.6 : -0.6) * A; POSE[0] += 0.18 * A; if (S > 0) { mixA(3, -0.5, 0.9, 0, 0.8 * A); mixA(4, -1.3, 0, 0, 0.8 * A); } else { mixA(1, -0.5, -0.9, 0, 0.8 * A); mixA(2, -1.3, 0, 0, 0.8 * A); } }
    else if (P.hitZ === 3) { POSE[0] += 0.35 * A; POSE[24] += 0.5 * A; P.rootY -= 0.08 * A; }
    else if (F > -0.3) { POSE[0] += 0.62 * A; mixA(1, -0.55, -0.55, 0.05, 0.85 * A); mixA(2, -1.55, 0, 0, 0.85 * A); mixA(3, -0.5, 0.55, -0.05, 0.85 * A); mixA(4, -1.6, 0, 0, 0.85 * A); } // in the stomach: they fold round it
    else { POSE[0] -= 0.42 * A; mixA(1, 0.5, 0, 0.6, 0.8 * A); mixA(2, -0.6, 0, 0, 0.8 * A); mixA(3, 0.5, 0, -0.6, 0.8 * A); mixA(4, -0.6, 0, 0, 0.8 * A); } // in the back
  }
}
// what others online need to know of all that (net.js), and back again
const n2 = (x) => Math.round((x || 0) * 100) / 100;
export function fightField(P) {
  const bits = (P.guardTo ? 1 : 0) | (P.cowerTo ? 2 : 0) | (P.soreTo ? 4 : 0) | (P.lame ? 8 : 0); if (!bits && !P.pun && !P.hit && !P.dodge) return 0;
  return [bits, P.punK || 0, n2(P.pun), n2(P.punD), n2(P.punA), n2(P.hit), P.hitZ || 0, n2(P.hitF), n2(P.hitS), n2(P.dodge), P.dodgeS || 0];
}
export function fightApply(P, f) {
  if (!Array.isArray(f) || f.length < 11 || !f.every(Number.isFinite)) { P.guardTo = P.cowerTo = P.soreTo = 0; P.lame = false; return; }
  P.guardTo = f[0] & 1; P.cowerTo = f[0] & 2 ? 1 : 0; P.soreTo = f[0] & 4 ? 1 : 0; P.lame = !!(f[0] & 8);
  if (f[2] > 0 && !(P.pun > 0) && f[2] < 0.8) { P.punK = f[1]; P.pun = f[2]; P.punD = clamp(f[3], 0.2, 2); P.punA = clamp(f[4], 0.1, 0.8); }
  if (f[5] > 0.3 && !(P.hit > 0)) { P.hit = f[5]; P.hitZ = f[6]; P.hitF = f[7]; P.hitS = f[8]; } if (f[9] > 0 && !(P.dodge > 0) && f[9] < 0.7) { P.dodge = f[9]; P.dodgeS = f[10]; }
}

// dancing, workouts, sleeping, drinking, DJing (P.actT = seconds into it)
function activityPose(P, set, yaw = 0) {
  const t = P.actT !== undefined ? P.actT : P.idleT, s = Math.sin, c = Math.cos;
  switch (P.activity) {
    case 'dance': {
      const b = t * 2 * Math.PI * (124 / 60) / 2; // 124 bpm, a move every 2 beats
      const st = P.style || 0;
      P.rootY = -Math.abs(s(b)) * 0.07;
      set(0, 0.08 + s(b) * 0.06, s(b * 0.5) * 0.35, 0);
      set(5, -0.15 - Math.max(0, s(b)) * 0.3, 0, 0.08); set(6, 0.2 + Math.max(0, s(b)) * 0.4, 0, 0);
      set(7, -0.15 - Math.max(0, -s(b)) * 0.3, 0, -0.08); set(8, 0.2 + Math.max(0, -s(b)) * 0.4, 0, 0);
      if (st === 0) { set(1, -2.6 + s(b) * 0.4, 0, 0.3); set(3, -2.6 - s(b) * 0.4, 0, -0.3); set(2, -0.3, 0, 0); set(4, -0.3, 0, 0); }            // hands up
      else if (st === 1) { set(1, -1.2 + s(b * 2) * 0.5, 0, 0.5); set(3, -1.2 - s(b * 2) * 0.5, 0, -0.5); set(2, -1.6, 0, 0); set(4, -1.6, 0, 0); } // pumping
      else if (st === 2) { set(1, -0.5, s(b) * 0.6, 0.9 + s(b) * 0.4); set(3, -0.5, -s(b) * 0.6, -0.9 + s(b) * 0.4); set(2, -1.2, 0, 0); set(4, -1.2, 0, 0); } // wavy
      else { set(1, s(b) * 0.4, 0, 0.15); set(3, -2.8 + Math.max(0, s(b * 2)) * 0.6, 0, -0.2); set(4, -0.2, 0, 0); P.rootY -= 0.04; } // fist pump
      break;
    }
    case 'run': break; // treadmill: the normal run cycle (animate() drives walk/run)
    // ---------------------------------------------------------------- conversation + scene acting
    case 'talk': { // gestures while speaking: 4 styles, beats every ~0.7 s
      const st = P.style || 0, k = 0.5 + 0.5 * s(t * 4.4), k2 = 0.5 + 0.5 * s(t * 3.1 + 1.3);
      set(0, 0.04 + k * 0.04, s(t * 1.7) * 0.12, 0);
      if (st === 0) { set(1, -0.35 - k * 0.45, 0, 0.2); set(2, -1.1 - k * 0.4, 0, 0); set(3, -0.2, 0, -0.1); set(4, -0.6, 0, 0); }
      else if (st === 1) { set(1, -0.25, 0, 0.12); set(2, -0.5, 0, 0); set(3, -0.45 - k2 * 0.5, 0.2, -0.25); set(4, -1.2 - k2 * 0.3, 0, 0); }
      else if (st === 2) { set(1, -0.5 - k * 0.3, 0, 0.45); set(2, -1.2, 0, 0); set(3, -0.5 - k2 * 0.3, 0, -0.45); set(4, -1.2, 0, 0); } // open palms
      else { set(1, 0.05, 0, 0.35); set(2, -1.6, 0, 0); set(3, -0.6 - k * 0.6, 0, -0.1); set(4, -0.5, 0, 0); } // hand on hip, point
      break;
    }
    case 'listen': {
      const st = P.style || 0, nod = s(t * 1.3) * 0.04;
      set(0, 0.02 + nod, 0, 0);
      if (st % 2) { set(1, -0.2, 0, 0.15); set(2, -1.6, 0, -0.8); set(3, -0.14, 0, -0.15); set(4, -1.72, 0, 0.8); } // arms crossed
      else { set(1, 0.15, 0, 0.45); set(2, -1.4, 0, 0); set(3, 0.15, 0, -0.45); set(4, -1.4, 0, 0); } // hands on hips
      set(5, -0.05, 0, 0.12); set(7, 0.05, 0, -0.12);
      break;
    }
    case 'lean': { // back against a wall / car, one foot up
      P.rootPitch = -0.12; P.rootY = -0.02;
      set(1, 0.2, 0, 0.3); set(2, -1.5, 0, 0); set(3, 0.2, 0, -0.3); set(4, -1.5, 0, 0);
      set(7, -0.6, 0, -0.1); set(8, 1.2, 0, 0); set(0, 0.1 + s(t * 0.8) * 0.02, s(t * 0.4) * 0.1, 0);
      break;
    }
    case 'point': set(3, -1.55, 0.15, -0.05); set(4, 0, 0, 0); set(1, 0.1, 0, 0.1); set(0, 0.05, -0.2, 0); break;
    case 'wave': { const k = s(t * 9); set(3, -2.6, 0, -0.35); set(4, -0.5 + k * 0.4, 0, 0); set(0, 0, 0.1, 0); break; }
    case 'sit': case 'sittalk': { // on a couch / chair: hips at seat height
      P.rootY = -0.5;
      set(5, -1.45, 0, 0.12); set(7, -1.45, 0, -0.12); set(6, 1.45, 0, 0); set(8, 1.45, 0, 0);
      set(0, -0.08, 0, 0);
      if (P.activity === 'sittalk') { const k = 0.5 + 0.5 * s(t * 4); set(1, -0.6 - k * 0.4, 0, 0.2); set(2, -1.0, 0, -0.35); set(3, -0.62, 0, -0.08); set(4, -0.8, 0, 0.55); set(0, 0.05 + k * 0.04, s(t * 1.5) * 0.1, 0); }
      else if ((P.style || 0) % 2) { set(1, -0.6, 0, 0.6); set(2, -0.2, 0, 0); set(3, -0.6, 0, -0.6); set(4, -0.2, 0, 0); } // arms along the backrest
      else { set(1, -0.6, 0, 0.08); set(2, -0.8, 0, -0.55); set(3, -0.6, 0, -0.08); set(4, -0.8, 0, 0.55); }
      break;
    }
    case 'celebrate': { const k = Math.abs(s(t * 6)); P.rootY = k * 0.08; set(1, -2.8 + k * 0.3, 0, 0.3); set(3, -2.8 + k * 0.3, 0, -0.3); set(2, -0.4, 0, 0); set(4, -0.4, 0, 0); break; }
    case 'shrug': { const k = Math.min(1, t * 4) * Math.max(0, Math.min(1, (1.6 - t) * 3)); set(1, -0.4 * k, 0, 0.5 * k); set(2, -1.5 * k, 0, 0); set(3, -0.4 * k, 0, -0.5 * k); set(4, -1.5 * k, 0, 0); P.rootY = 0.03 * k; break; }
    case 'smash': { // wind up over the shoulder, bring it down on the glass, scoop
      const k = (t % 0.9) / 0.9, up = k < 0.55 ? k / 0.55 : Math.max(0, 1 - (k - 0.55) / 0.12);
      set(3, -0.7 - up * 2.1, 0, -0.25); set(4, -0.2 - up * 0.9, 0, 0); set(1, -0.7, 0, 0.3); set(2, -1.3, 0, 0);
      set(0, 0.32 - up * 0.2, 0.15 - up * 0.2, 0); set(5, -0.25, 0, 0.1); set(6, 0.3, 0, 0); set(7, 0.1, 0, -0.1);
      break;
    }
    case 'grab': { const k = s(t * 9) * 0.15; set(0, 0.45, 0, 0); set(1, -1.3 + k, 0, 0.2); set(2, -0.4, 0, 0); set(3, -1.3 - k, 0, -0.2); set(4, -0.4, 0, 0); break; }
    case 'facepalm': set(3, -1.2, 0, -0.5); set(4, -2.5, 0, 0); set(0, 0.25, 0, 0); break;
    case 'handshake': { const k = s(t * 8) * 0.08; set(3, -1.0 + k, 0.1, -0.1); set(4, -0.4, 0, 0); break; }
    case 'smoke': { const up = 0; set(3, -0.5 - up * 0.3, 0, -0.3); set(4, -1.4 - up * 0.9, 0, 0); set(1, 0.1, 0, 0.12); break; }
    case 'count': { const k = s(t * 7) * 0.12; set(1, -0.7, 0, 0.2); set(2, -1.0 + k, 0, 0); set(3, -0.7, 0, -0.2); set(4, -1.0 - k, 0, 0); set(0, 0.2, 0, 0); break; }
    case 'type': { const k = s(t * 14) * 0.05, k2 = s(t * 12 + 1) * 0.05; set(1, -0.9, 0, 0.15); set(2, -0.7 + k, 0, 0); set(3, -0.9, 0, -0.15); set(4, -0.7 + k2, 0, 0); set(0, 0.15, 0, 0); break; }
    case 'climb': { // a ladder: hands over hands, knees up, alternating (P.climbDir -1 going down)
      const ph = t * 4.2 * (P.climbDir || 1), a = s(ph), b = s(ph + Math.PI);
      set(1, -2.5 + a * 0.45, 0, 0.18); set(2, -0.5 - Math.max(0, -a) * 0.9, 0, 0);
      set(3, -2.5 + b * 0.45, 0, -0.18); set(4, -0.5 - Math.max(0, -b) * 0.9, 0, 0);
      set(5, -0.9 - b * 0.5, 0, 0.08); set(6, 1.1 + b * 0.5, 0, 0); set(7, -0.9 - a * 0.5, 0, -0.08); set(8, 1.1 + a * 0.5, 0, 0);
      set(0, -0.08, 0, 0); P.rootPitch = 0.04;
      break;
    }
    case 'vault': { // hands on top, legs swinging over to the side
      const k = t; set(0, 0.5 - k * 0.3, 0, 0.12); set(1, -0.75 + k * 0.9, 0, 0.3); set(2, -0.2, 0, 0); set(3, -0.75 + k * 0.4, 0, -0.35); set(4, -0.3, 0, 0);
      set(5, -1.35 + k * 0.5, 0, 0.55 * (1 - k)); set(6, 1.1 - k * 0.5, 0, 0); set(7, -1.15 + k * 0.2, 0, 0.35 * (1 - k)); set(8, 1.35 - k * 0.7, 0, 0); P.rootRoll = -0.22 * Math.sin(k * Math.PI); P.rootY = -0.35 * (1 - k);
      break;
    }
    // ---- moves.js. t: how far into it, 0 to 1
    case 'over': { // a hand on the rail, legs swinging past on the other side of it
      const a = s(Math.min(1, t) * Math.PI), q = t < 0.5 ? 1 : 1 - (t - 0.5) * 2; set(0, 0.15 + a * 0.55, 0.15 * a, 0.3 * a); set(1, -0.5 * a, 0, 0.35); set(2, -0.15, 0, 0); set(3, 0.35 * a - 0.7 * (1 - q), 0, -0.6 - a * 0.9); set(4, -0.8 + 0.4 * a, 0, 0);
      set(5, -1.35 * a - 0.45 * (1 - q), 0, -0.45 * a); set(6, 1.5 * a * q + 0.25, 0, 0); set(7, -1.05 * a + 0.35 * (1 - q), 0, -0.95 * a); set(8, 0.55 * a + 0.2, 0, 0); P.rootRoll = -0.62 * a; P.rootPitch = 0.1 * a;
      const h = 0.55 * a; P.rootX = -c(yaw) * h; P.rootZ = s(yaw) * h; P.rootY = 0.1 * a; // (it leans over the hand: hips stay on the line, feet go wide)
      break;
    }
    case 'haul': { // hands on top, push up, a knee over, and on
      const r = clamp(t / 0.3, 0, 1), p = clamp((t - 0.28) / 0.4, 0, 1), o = clamp((t - 0.66) / 0.34, 0, 1), up = r * (1 - p); set(0, 0.1 + p * 0.65 * (1 - o * 0.8), 0, 0); set(1, -2.6 * up - 0.7 * p * (1 - o), 0, 0.18); set(2, -0.4, 0, 0); set(3, -2.6 * up - 0.7 * p * (1 - o), 0, -0.18); set(4, -0.4, 0, 0);
      const w = s(t * 15) * 0.35 * (1 - o); set(5, -0.75 * r + w - 0.9 * s(o * Math.PI), 0, 0.12); set(6, 1.05 * r - w + 0.8 * s(o * Math.PI) - 0.8 * o, 0, 0); set(7, -0.35 * r - w - 0.35 * s(o * Math.PI), 0, -0.12); set(8, 0.95 * r + w - 0.7 * o, 0, 0); P.rootPitch = 0.1 * p * (1 - o);
      break;
    }
    case 'scale': { // up the wire (hands and feet find it by themselves), then a leg over the top
      const o = clamp((t - 0.5) * 2, 0, 1), a = s(o * Math.PI); set(0, -0.05 + 0.75 * a, 0, 0.15 * a); set(1, -2.3 * (1 - o) - 0.6 * a, 0, 0.2); set(2, -0.7, 0, 0); set(3, -2.3 * (1 - o) - 0.6 * a, 0, -0.2); set(4, -0.7, 0, 0);
      set(5, -0.9 - 0.7 * a + 0.7 * o, 0, 0.12 + 0.75 * a); set(6, 1.2 - 0.6 * o, 0, 0); set(7, -0.8 + 0.4 * o - 0.4 * a, 0, -0.12 + 0.2 * a); set(8, 1.2 - 0.5 * o, 0, 0); P.rootRoll = -0.3 * a; P.rootPitch = 0.1 * a;
      break;
    }
    case 'sky': { // flat on the air, arms and legs out; going somewhere: arms back, head down
      const g = P.mB || 0, q = 1 - g, n = s(P.idleT * 9) * 0.03, n2 = s(P.idleT * 11 + 1) * 0.03, p = 1.32 + g * 0.18; set(0, -0.12 * q, 0, 0); set(1, 0.12 + g * 0.3, 0, 1.45 * q + 0.42 * g + n); set(2, -0.12, 0, 1.25 * q); set(3, 0.12 + g * 0.3, 0, -1.45 * q - 0.42 * g + n2); set(4, -0.12, 0, -1.25 * q);
      set(5, 0.18 * q + n2, 0, 0.38 * q + 0.1); set(6, 0.85 * q + 0.12, 0, 0); set(7, 0.18 * q + n, 0, -0.38 * q - 0.1); set(8, 0.85 * q + 0.12, 0, 0);
      const h = 0.95 * s(p); P.rootPitch = p; P.rootX = -s(yaw) * h; P.rootZ = -c(yaw) * h; P.rootY = 0.95 - 0.95 * c(p); P.rootRoll = -(P.mA || 0) * 0.45;
      break;
    }
    case 'canopy': { // hanging in the straps, a handle in each hand: pull one and it turns that way
      const e = P.mA || 0, g = P.mB || 0, l = clamp(-e, 0, 1) + clamp(-g, 0, 1) * 0.9, r = clamp(e, 0, 1) + clamp(-g, 0, 1) * 0.9, w = s(P.idleT * 1.7) * 0.06; set(0, 0.04, 0, 0); set(1, -2.55 + l * 1.5, 0, 0.42); set(2, -0.55 + l * 0.2, 0, 0); set(3, -2.55 + r * 1.5, 0, -0.42); set(4, -0.55 + r * 0.2, 0, 0);
      set(5, -0.32 + w - g * 0.15, 0, 0.07); set(6, 0.5, 0, 0); set(7, -0.22 - w - g * 0.15, 0, -0.07); set(8, 0.42, 0, 0); P.rootRoll = e * 0.3; P.rootPitch = 0.06 + clamp(g, 0, 1) * 0.16 - clamp(-g, 0, 1) * 0.2;
      break;
    }
    case 'roll': { // over the shoulder and back on your feet
      const k = clamp(t, 0, 1), a = k * Math.PI * 2, q = s(k * Math.PI), L = 0.95 + 0.17 * q; set(0, 1.0 * q, 0, 0); set(1, -1.3 * q, 0, 0.2); set(2, -1.3 * q, 0, 0); set(3, -1.3 * q, 0, -0.2); set(4, -1.3 * q, 0, 0); set(5, -1.75 * q, 0, 0.1); set(6, 2.05 * q, 0, 0); set(7, -1.6 * q, 0, -0.1); set(8, 1.95 * q, 0, 0);
      P.rootPitch = a; P.rootX = -s(yaw) * L * s(a); P.rootZ = -c(yaw) * L * s(a); const z1 = clamp((k - 0.5) / 0.25, 0, 1), z2 = clamp((k - 0.78) / 0.22, 0, 1), H = 0.95 - 0.52 * (k < 0.5 ? q : 1) - 0.2 * z1 * z1 * (3 - 2 * z1) + 0.72 * z2 * z2 * (3 - 2 * z2); P.rootY = H - L * c(a); // (H: how high the hips are, lowest on your back)
      break;
    }
    case 'fish': { // both hands on a rod, a little give in the knees
      const k = P.fishK || 0, w = s(t * (k ? 9 : 1.6)) * (k ? 0.05 : 0.02); set(0, 0.05 - k * 0.16, 0, 0); set(3, -0.95 - k * 0.25 + w, 0.15, 0.12); set(4, -0.75, 0, 0); set(1, -1.05 - k * 0.25 + w, -0.2, -0.22); set(2, -0.5, 0, 0); set(5, -0.12 - k * 0.2, 0, 0.12); set(6, 0.2 + k * 0.25, 0, 0); set(7, 0.08, 0, -0.12); set(8, 0.18 + k * 0.2, 0, 0); P.rootY = -0.03 - k * 0.05;
      break;
    }
    case 'leap': { // off the deck, head first: P.leap 0 crouch, 1 stretched out, arms ahead of you
      const k = clamp(P.leap || 0, 0, 1), q = 1 - k; set(0, 0.55 * q - 0.05 * k, 0, 0); set(1, 0.7 * q - 2.95 * k, 0, 0.12); set(2, -0.3 * q, 0, 0); set(3, 0.7 * q - 2.95 * k, 0, -0.12); set(4, -0.3 * q, 0, 0); set(5, -1.0 * q + 0.12 * k, 0, 0.05); set(6, 1.5 * q + 0.06 * k, 0, 0); set(7, -1.0 * q + 0.04 * k, 0, -0.05); set(8, 1.5 * q + 0.1 * k, 0, 0); P.rootY = -0.28 * q; if (P.leapIn < 1) { for (let i = 0; i < 27; i++) POSE[i] *= P.leapIn; P.rootY *= P.leapIn; } P.rootPitch = P.leapA || 0;
      break;
    }
    case 'kneel': set(5, -1.5, 0, 0.1); set(6, 1.55, 0, 0); set(7, -0.2, 0, -0.1); set(8, 1.45, 0, 0); P.rootY = -0.42; set(1, -0.9, 0, 0.15); set(2, -0.8, 0, 0); set(3, -0.9, 0, -0.15); set(4, -0.8 + s(t * 13) * 0.06, 0, 0); set(0, 0.35, 0, 0); break;
    case 'choke': { // an arm round somebody's neck from behind, the other hand locking it (P.snap: the twist, P.limp: letting them down)
      const w = s(t * 9) * 0.05 * (1 - (P.limp || 0)), q = P.snap ? s(Math.min(1, P.snap * 1.6) * Math.PI) : 0, l = P.limp || 0;
      set(0, -0.02 + l * 0.35 + w * 0.3, -q * 0.5 + w, 0); set(3, -1.42 + w + l * 0.42, 0, -0.12); set(4, -0.12, 0, 1.62 + q * 0.3); set(1, -1.2 - w + l * 0.42, 0, -0.05 - q * 0.4); set(2, -1.45 + l * 0.2, 0, -0.75);
      set(5, -0.42 - l * 0.55, 0, 0.14); set(6, 0.5 + l * 0.75, 0, 0); set(7, 0.22 - l * 0.8, 0, -0.14); set(8, 0.25 + l * 1.0, 0, 0); P.rootY = -0.06 - l * 0.3; P.rootPitch = -0.1 * (1 - l);
      break;
    }
    case 'choked': { // hands at the arm, heels digging, then nothing
      const l = P.limp || 0, f = 1 - l, w = s(t * 13) * f, w2 = s(t * 10.3 + 1) * f, q = P.snap ? s(Math.min(1, P.snap * 1.6) * Math.PI) : 0;
      set(0, -0.14 * f + l * 0.3 + w * 0.05, w2 * 0.12 + q * 0.7, q * 0.25); set(1, -0.72 * f - 0.05 * l + w * 0.14, 0, 0.12 * f + 0.05); set(2, -2.05 * f - 0.15 * l + w2 * 0.15, 0, -0.62 * f); set(3, -0.72 * f - 0.05 * l - w2 * 0.14, 0, -0.12 * f - 0.05); set(4, -2.05 * f - 0.15 * l - w * 0.15, 0, 0.62 * f);
      set(5, -0.35 * f - 1.0 * l + w * 0.28, 0, 0.1); set(6, 0.55 * f + 1.35 * l - w * 0.2, 0, 0); set(7, -0.1 * f - 0.9 * l - w * 0.28, 0, -0.1); set(8, 0.45 * f + 1.4 * l + w2 * 0.2, 0, 0); P.rootY = -0.05 - l * 0.4; P.rootPitch = -0.1 * f + l * 0.06;
      break;
    }
    case 'carry': set(1, -0.72, 0, 0.1); set(2, -0.9, 0, -0.4); set(3, -0.72, 0, -0.1); set(4, -0.9, 0, 0.4); set(0, -0.05, 0, 0); break;
    case 'dressup': { // a shirt or a jacket goes on: up over the head, then pulled down straight
      const k = clamp(t / 1.15, 0, 1), up = s(clamp(k / 0.62, 0, 1) * Math.PI), dn = clamp((k - 0.5) / 0.3, 0, 1) * (1 - clamp((k - 0.86) / 0.14, 0, 1)); set(0, 0.12 * up - 0.04 * dn, 0, 0); set(1, -2.75 * up - 0.45 * dn, 0.2 * up, 0.35 * up + 0.12); set(3, -2.75 * up - 0.45 * dn, -0.2 * up, -0.35 * up - 0.12); set(2, -1.5 * up - 0.75 * dn, 0, 0); set(4, -1.5 * up - 0.75 * dn, 0, 0);
      break;
    }
    case 'dressdown': { // trousers: down, one leg, the other, up
      const k = clamp(t / 1.15, 0, 1), q = s(k * Math.PI), L = clamp(1 - Math.abs(k - 0.3) / 0.22, 0, 1), R = clamp(1 - Math.abs(k - 0.62) / 0.22, 0, 1); set(0, 0.85 * q, 0, 0); set(1, -1.0 * q, 0, 0.1); set(3, -1.0 * q, 0, -0.1); set(2, -0.35 - 0.4 * (1 - q), 0, 0); set(4, -0.35 - 0.4 * (1 - q), 0, 0); set(5, -0.25 * q - 1.1 * L, 0, 0.06); set(6, 0.4 * q + 1.3 * L, 0, 0); set(7, -0.25 * q - 1.1 * R, 0, -0.06); set(8, 0.4 * q + 1.3 * R, 0, 0); P.rootY = -0.05 * q;
      break;
    }
    case 'admire': { const q = s(clamp(t / 0.9, 0, 1) * Math.PI); set(0, 0.03, 0.5 * s(t * 3.2) * q, 0); set(1, 0.12, 0, 0.42 * q + 0.08); set(2, -0.4 - 0.9 * q, 0, 0); set(3, 0.12, 0, -0.42 * q - 0.08); set(4, -0.4 - 0.9 * q, 0, 0); break; }
    case 'pose': { const q = (P.style || 0) % 3; if (q === 0) { set(1, 0.12, 0, 0.42); set(2, -1.3, 0, 0); set(3, 0.05, 0, -0.12); set(4, -0.12, 0, 0); set(5, -0.12, 0, 0.06); set(7, 0.1, 0, -0.08); } else if (q === 1) { set(1, 0.1, 0, 0.16); set(2, -0.2, 0, 0); set(3, -0.1, 0, -0.16); set(4, -0.35, 0, 0); set(7, 0.12, 0, -0.1); set(0, 0, 0.12, 0); } else { set(1, 0.12, 0, 0.42); set(2, -1.35, 0, 0); set(3, 0.12, 0, -0.42); set(4, -1.35, 0, 0); set(5, 0, 0, 0.1); set(7, 0, 0, -0.1); } break; } // a mannequin
    case 'think': set(3, -1.0, 0, -0.3); set(4, -2.2, 0, 0); set(1, -0.5, 0.5, 0.25); set(2, -1.6, 0, 0); set(0, 0.06, s(t * 0.7) * 0.15, 0); break;
    case 'guard': set(1, -0.32, 0, 0.12); set(2, -0.62, 0, -0.75); set(3, -0.3, 0, -0.12); set(4, -0.7, 0, 0.75); set(5, 0, 0, 0.15); set(7, 0, 0, -0.15); break;
    case 'bench': {
      const k = 0.5 + 0.5 * s(t * 2.4);
      P.rootPitch = -1.5; P.rootY = 0.12;
      set(1, -1.6 + (1 - k) * 0.5, 0, 0.55); set(3, -1.6 + (1 - k) * 0.5, 0, -0.55);
      set(2, -(1 - k) * 1.6, 0, 0); set(4, -(1 - k) * 1.6, 0, 0);
      set(5, -1.2, 0, 0.25); set(7, -1.2, 0, -0.25); set(6, 1.4, 0, 0); set(8, 1.4, 0, 0);
      break;
    }
    case 'curl': {
      const a = 0.5 + 0.5 * s(t * 3), b2 = 0.5 + 0.5 * s(t * 3 + Math.PI);
      set(1, -0.05, 0, 0.12); set(3, -0.05, 0, -0.12); set(2, -0.25 - a * 1.9, 0, 0); set(4, -0.25 - b2 * 1.9, 0, 0);
      set(0, 0.04, 0, 0);
      break;
    }
    case 'punch': {
      const ph = (t * 3.2) % 2, left = ph < 1, k = Math.sin((ph % 1) * Math.PI);
      set(0, 0.18, (left ? 0.25 : -0.25) * k, 0);
      set(1, -1.25 - (left ? k * 0.4 : 0), 0, 0.25); set(2, left ? -1.7 + k * 1.6 : -1.8, 0, 0);
      set(3, -1.25 - (!left ? k * 0.4 : 0), 0, -0.25); set(4, !left ? -1.7 + k * 1.6 : -1.8, 0, 0);
      set(5, -0.25, 0, 0.1); set(6, 0.3, 0, 0); set(7, 0.1, 0, -0.1); set(8, 0.2, 0, 0);
      P.rootY = -0.05 - Math.abs(s(t * 6)) * 0.02;
      break;
    }
    case 'squat': {
      const k = 0.5 - 0.5 * c(t * 2.2);
      P.rootY = -0.5 * k;
      set(0, 0.55 * k, 0, 0); set(5, -1.5 * k, 0, 0.12); set(7, -1.5 * k, 0, -0.12); set(6, 1.7 * k, 0, 0); set(8, 1.7 * k, 0, 0);
      set(1, -1.5, 0, 0.1); set(3, -1.5, 0, -0.1);
      break;
    }
    case 'sand': { // sitting on the ground, leaning back on both hands. sandK: 1 sitting, 0 back on your feet
      const k = P.sandK === undefined ? 1 : P.sandK, b = s(t * 1.1) * 0.015; P.rootY = -0.77 * k; P.rootPitch = -0.22 * k; set(5, -1.74 * k, 0, 0.16 * k); set(6, 1.06 * k, 0, 0); set(7, -1.52 * k, 0, -0.2 * k); set(8, 0.62 * k, 0, 0);
      set(1, 0.95 * k + b, 0, 0.3 * k); set(2, -0.05, 0, 0); set(3, 0.95 * k + b, 0, -0.3 * k); set(4, -0.05, 0, 0); set(0, 0.12 * k + b, 0, 0);
      break;
    }
    case 'sleep': {
      P.rootPitch = -1.52; P.rootY = 0.1;
      const br = s(t * 1.4) * 0.03;
      set(0, br, 0, 0); set(1, 0.05, 0, 0.15); set(3, 0.05, 0, -0.15); set(5, -0.05, 0, 0.05); set(7, -0.05, 0, -0.05);
      break;
    }
    case 'drink': {
      const k = Math.min(1, t * 3) * Math.min(1, Math.max(0, (1.6 - t) * 3));
      set(3, -0.55 * k, 0, -0.25 * k); set(4, -2.3 * k, 0, 0); set(0, -0.12 * k, 0, 0);
      break;
    }
    case 'dj': {
      const b = t * 2 * Math.PI * (124 / 60);
      set(0, 0.25 + Math.abs(s(b * 0.5)) * 0.12, 0, 0);
      set(1, -1.0, 0, 0.2); set(2, -0.8 + s(b) * 0.15, 0, 0);
      set(3, -1.0 + Math.max(0, s(b * 0.25)) * -1.6, 0, -0.2); set(4, -0.8, 0, 0);
      P.rootY = -Math.abs(s(b * 0.5)) * 0.04;
      break;
    }
  }
}

// ---------------------------------------------------------------- Character entity
let CID = 0;
export class Character {
  constructor(model, x, z, yaw = 0) { this.init(model, x, z, yaw); }
  // one body, used again for somebody else (npc.js keeps a pool of them): nothing of the last person is left on it
  again(model, x, z, yaw) { const P = this.pose; for (const k in this) this[k] = undefined; for (const k in P) P[k] = undefined; this.pose = P; this.init(model, x, z, yaw); return this; }
  init(model, x, z, yaw = 0) {
    this.id = ++CID;
    model = resolveModel(model);
    this.model = model;
    const m = MODELS[model];
    this.model_hipY = m ? (m.hipY || 0.95) : 0.95;
    this.x = x; this.y = 0; this.z = z; this.yaw = yaw;
    this.vx = 0; this.vz = 0; this.vy = 0;
    this.health = 100; this.armor = 0; this.dead = false;
    this.radius = 0.35;
    this.grounded = true;
    this.vehicle = null;
    this.hidden = false;
    this.paint = null; this.paint2 = null; this.skin = null;
    this.pose = Object.assign(this.pose || {}, { state: 'stand', phase: 0, walk: 0, run: 0, aim: false, aimPitch: 0, aimTwist: 0, handsUp: false, punch: 0, fall: 0, fallDir: 1, seatY: 0.5, idleT: 0, drawT: 0, holdT: 0, aimT: 0, rootX: 0, rootY: 0, rootZ: 0, rootPitch: 0, rootRoll: 0 });
    this.deadT = 0;
  }
  setModel(model) { model = resolveModel(model); this.model = model; const m = MODELS[model]; this.model_hipY = m ? (m.hipY || 0.95) : 0.95; }

  // move with desired horizontal velocity, collide with the world
  physics(dt, wantVx, wantVz, accel = 12) {
    if (this.rag) return; // the ragdoll moves this body
    if (this.slow < 1) { wantVx *= this.slow; wantVz *= this.slow; } // hurt (hurt.js)
    if (this.deck) { deckStep(this, dt, wantVx, wantVz, accel); return; } // aboard a boat (decks.js)
    const k = 1 - Math.exp(-accel * dt);
    if (this.grounded) { this.vx += (wantVx - this.vx) * k; this.vz += (wantVz - this.vz) * k; }
    else { this.vx += (wantVx - this.vx) * k * 0.15; this.vz += (wantVz - this.vz) * k * 0.15; }
    let nx = this.x + this.vx * dt, nz = this.z + this.vz * dt;
    const map = G.map;
    // gravity / ground
    this.vy -= 24 * dt;
    let ny = this.y + this.vy * dt;
    let gy = map.groundY(nx, nz, this.y);
    let water = gy < -1, swimY = -1.3;
    if (water && map.pools.length) { const pl = map.poolAt(nx, nz); if (pl) swimY = pl.y - 0.12; } // a garden pool
    // upper floors of apartment towers, gyms, rooftops (+ the rooftop pools)
    const fr = this.floorRef;
    if (fr) { if (fr.swim) { water = true; swimY = fr.y; } else { gy = fr.y; water = false; if (fr.roof && this.y > gy + 0.4) gy = Math.max(gy, G.city.topAt(nx, nz, 0.15, this.y + 0.3)); } } // (on a roof you can stand on the lift house, the bar...)
    else if (this.y > gy + 0.5) { const roof = G.city.topAt(nx, nz, 0.15, this.y + 0.3); if (roof > gy) { gy = roof; water = false; } } // up on a roof (out of a helicopter)
    if (water && ny > swimY + 0.3 && !(fr && fr.swim)) { this.swimming = false; this.grounded = false; } // still in the air over it
    else if (water) { if (!this.swimming && this.vy < -5 && this.isPlayer) bus.emit('sound', 'splash', nx, nz); this.swimming = true; if (ny < swimY) { ny = swimY; this.vy = 0; } this.grounded = true; }
    else {
      this.swimming = false;
      if (ny <= gy) { ny = gy; this.vy = 0; this.grounded = true; }
      else if (ny - gy < 0.35 && this.vy <= 0) { ny = gy; this.vy = 0; this.grounded = true; }
      else this.grounded = false;
    }
    // static collision
    const out = _col;
    if (G.city.collideCircle(nx, nz, this.radius, ny, out)) {
      nx = out.x; nz = out.z;
      const vn = this.vx * out.nx + this.vz * out.nz;
      if (vn < 0) { this.vx -= vn * out.nx; this.vz -= vn * out.nz; }
    }
    if (this.isPlayer && G.decks && !fr && (!this.swimming || this.vy < -3) && G.decks.land(this, nx, ny, nz)) return; // stepped or dropped onto a deck
    if (this.isPlayer && G.emperor && G.emperor.near) [nx, nz] = G.emperor.wall(nx, ny, nz); // the hull of the Sky Emperor
    this.x = nx; this.y = ny; this.z = nz;
  }

  // what goes by itself: getting up, taking a hit, throwing one. Other players online only need this part and hands()
  blend(dt) {
    const P = this.pose;
    if (this.freeze > 0) { this.freeze -= dt; dt = 0; } // (a punch that lands stops both of you for a blink)
    P.idleT += dt;
    if (P.getup > 0) P.getup = Math.max(0, P.getup - dt * (P.getRate || 1.1));
    if (this.fromRag && (this.fromRag.k -= dt * 2.6) <= 0) this.fromRag = null;
    if (P.pun > 0 && (P.pun += dt / (P.punD || 0.4)) >= 1) P.pun = 0;
    if (P.hit > 0) P.hit = Math.max(0, P.hit - dt * 2);
    if (P.dodge > 0 && (P.dodge += dt / 0.4) >= 1) P.dodge = 0;
    if (P.guard || P.guardTo) P.guard = smooth(P.guard || 0, P.guardTo || 0, 9, dt); if (P.cower || P.cowerTo) P.cower = smooth(P.cower || 0, P.cowerTo || 0, 8, dt); if (P.sore || P.soreTo) P.sore = smooth(P.sore || 0, P.soreTo || 0, 5, dt);
    return dt;
  }
  animate(dt) {
    const P = this.pose; this.animF = G.frame;
    const sp = Math.hypot(this.vx, this.vz); dt = this.blend(dt);
    if (this.dead || P.state === 'ragdoll') { P.fall = Math.min(1, P.fall + dt * 3); return; }
    if (this.swimming && !this.vehicle) { P.state = 'swim'; P.phase += dt * (2 + sp); return; }
    if (P.state === 'swim') P.state = 'stand';
    this.hands(dt);
    if (P.activity) P.actT = (P.actT || 0) + dt; else P.actT = 0;
    if (P.state === 'stand' && P.activity === 'run') { P.walk = 1; P.run = 0.75; P.phase += dt * 10.5; return; }
    if (P.state === 'stand') {
      P.walk = smooth(P.walk, clamp(sp / 1.6, 0, 1), 10, dt);
      P.run = smooth(P.run, clamp((sp - 2.2) / 3, 0, 1), 8, dt);
      P.phase += dt * (sp > 0.1 ? Math.PI * 2 * cadence(Math.max(sp, this.gait ? Math.min(4, this.gait.v) * 0.9 : 0), P) : 0); // (stopping: the last steps come quickly)
      if (P.punch > 0) P.punch = Math.max(0, P.punch - dt * 3.5);
    }
  }
  // the gun: up, down, out of the holster and back
  hands(dt) {
    const P = this.pose;
    P.aimT = smooth(P.aimT || 0, P.aim ? 1 : 0, 14, dt);
    P.holdT = smooth(P.holdT || 0, this.weapon && this.weapon !== 'drill' && !P.aim ? 1 : 0, 8, dt);
    if (P.drawT > 0) P.drawT = Math.max(0, P.drawT - dt * 3);
    if (P.reach > 0 && !this.isPlayer) P.reach = Math.max(0, P.reach - dt * 0.8);
    P.phoneOut = !!this.phoneOut;
    // swap what's in the hand halfway through the draw / holster swing (drawT starts undefined on new characters,
    // so test with !(> 0): "undefined <= 0" is false and used to leave the old gun stuck in the hand forever)
    const wantW = this.weapon || null;
    if (wantW !== (this._wShown || null)) {
      if (!(P.drawT > 0)) P.drawT = 1;
      if (P.drawT < 0.5 || !this._wShown) this._wShown = wantW;
    }
  }

  damage(amount, from, kind) {
    if (this.dead) return 0;
    if (kind) this.lastKind = kind;
    if (this.armor > 0) { const a = Math.min(this.armor, amount * 0.7); this.armor -= a; amount -= a; }
    this.health -= amount;
    this.lastHitBy = from;
    if (this.health <= 0) { this.health = 0; this.die(from, kind); }
    return amount;
  }

  die(from, kind) {
    this.dead = true;
    const wasDown = this.pose.state === 'ragdoll';
    this.pose.state = 'dead';
    this.pose.fall = 0;
    this.pose.fallDir = Math.random() < 0.5 ? 1 : -1;
    this.pose.aim = false; this.pose.handsUp = false; this.pose.activity = null;
    this.deadT = 0;
    // ragdoll: thrown the way the hit came from
    if (!G.ragdolls || this.hidden || this.vehicle) return; // (shot in a car seat: they slump right there, see npc.js)
    kind = kind || this.lastKind;
    let [dx, dz] = this.lastDir || [0, 0];
    if (!dx && !dz && from && from.x !== undefined) { const l = Math.hypot(this.x - from.x, this.z - from.z) || 1; dx = (this.x - from.x) / l; dz = (this.z - from.z) / l; }
    if (!dx && !dz) { const a = Math.random() * 6.28; dx = Math.cos(a) * 0.3; dz = Math.sin(a) * 0.3; }
    const k = kind === 'explosion' ? 9 : kind === 'car' ? 8 : kind === 'shotgun' || kind === 'rifle' ? 4.5 : kind === 'fist' ? 2.6 : kind === 'rpg' ? 9 : 3.2;
    const up = kind === 'explosion' || kind === 'rpg' ? 6.5 : kind === 'car' ? 4 : kind === 'fist' && this.lift ? this.lift : 0.9; this.lift = 0;
    if (wasDown && this.rag) G.ragdolls.kick(this, [dx * k * 0.5, up * 0.5, dz * k * 0.5], 'upper');
    else G.ragdolls.start(this, [dx * k, up, dz * k], kind === 'car' ? 'lower' : 'upper');
  }

  // knocked over (hit by a car, fell off a bike). recovers after t seconds unless dead
  knock(vx, vz, t = 1.6) {
    if (this.rag) { G.ragdolls.kick(this, [vx, 3.2, vz], 'lower'); if (!this.dead) this.knockT = Math.max(this.knockT || 0, t); return; }
    if (!this.dead) this.pose.state = 'ragdoll';
    this.pose.fall = 0; this.pose.getup = 0; this.pose.pun = this.pose.dodge = this.pose.hit = 0; this.pose.getRate = 0; this.pose.fallDir = Math.random() < 0.5 ? 1 : -1; this.pose.activity = null;
    this.vx = vx; this.vz = vz; this.vy = 4; this.grounded = false;
    this.knockT = t;
    if (G.ragdolls) G.ragdolls.start(this, [0, 3 + Math.hypot(vx, vz) * 0.12, 0], 'lower');
  }
}
const _col = { x: 0, z: 0, nx: 0, nz: 0, hit: 0 };

export function randomPedLook() {
  const shirts = [[1, 0.3, 0.55], [0.2, 0.75, 0.9], [1, 0.85, 0.2], [0.95, 0.95, 0.95], [0.2, 0.2, 0.25], [0.55, 0.35, 0.9], [1, 0.5, 0.2], [0.3, 0.8, 0.45], [0.95, 0.6, 0.75]];
  const pants = [[0.2, 0.3, 0.55], [0.15, 0.15, 0.17], [0.75, 0.68, 0.5], [0.9, 0.9, 0.88], [0.4, 0.25, 0.15], [0.95, 0.45, 0.6]];
  const skins = [[1, 0.86, 0.72], [0.93, 0.74, 0.58], [0.78, 0.56, 0.4], [0.55, 0.37, 0.25], [0.4, 0.27, 0.18]];
  const P = (a) => a[(Math.random() * a.length) | 0];
  return { paint: P(shirts), paint2: P(pants), skin: P(skins), model: P(MODELS.cit01 ? CITIZENS : ['pedA', 'pedB', 'pedC', 'pedD']), hat: Math.random() < 0.13 ? P(['cap', 'capb', 'trucker', 'bucket', 'panama', 'sun', 'beanie']) : null };
}
// a Fuera Streets local: mostly San Fuerarara, some regular people
export function fueraLook() {
  const l = randomPedLook();
  if (MODELS.homie1 && Math.random() < 0.6) { l.model = HOMIES[(Math.random() * 3) | 0]; l.gang = true; }
  return l;
}
