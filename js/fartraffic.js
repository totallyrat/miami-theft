// Traffic where the real cars end. A road that's far off still has cars on it: simple little shapes that follow their
// lane all by themselves on the graphics card, in one draw call, and nothing in the game has to think about them. By
// night they are mostly two white lights and two red ones. Real traffic (npc.js) takes over long before you're close
// enough to tell.
import * as THREE from './three.js';
import { G } from './game.js';
import { U, GRADE } from './render.js';
import { clock, wetCars, zone } from './cityzones.js';
import { SKY_BASE } from './ultra.js';

const MOST = 1400, PAINT = [0xe9e9ea, 0xd8d9db, 0x1b1c1f, 0x2a2d33, 0x8c9096, 0x6a6e75, 0x9a1f26, 0x1f3f7a, 0xf4f4f2, 0x3b4a3a, 0xc9b896, 0xe0a81c];

// one car: a low body, a cabin, a lamp at each corner (a: 0 paint, 1 glass, 2 white light, 3 red light)
function shape() {
  const P = [], N = [], K = [];
  const quad = (a, b, c, d, n, k) => { for (const v of [a, b, c, a, c, d]) { P.push(...v); N.push(...n); K.push(k); } };
  const box = (x, y0, y1, z0, z1, k, top, in0 = 0, in1 = 0) => { const a = x - in0;
    quad([-x, y0, z1], [x, y0, z1], [a, y1, z1 - in1], [-a, y1, z1 - in1], [0, 0.2, 1], k); quad([x, y0, z0], [-x, y0, z0], [-a, y1, z0 + in1], [a, y1, z0 + in1], [0, 0.2, -1], k);
    quad([x, y0, z1], [x, y0, z0], [a, y1, z0 + in1], [a, y1, z1 - in1], [1, 0.2, 0], k); quad([-x, y0, z0], [-x, y0, z1], [-a, y1, z1 - in1], [-a, y1, z0 + in1], [-1, 0.2, 0], k);
    quad([-a, y1, z1 - in1], [a, y1, z1 - in1], [a, y1, z0 + in1], [-a, y1, z0 + in1], [0, 1, 0], top); };
  box(0.92, 0.3, 0.88, -2.25, 2.25, 0, 0); box(0.82, 0.88, 1.42, -1.5, 0.9, 1, 0, 0.12, 0.45);
  for (const s of [-1, 1]) { quad([s * 0.62 - 0.2, 0.55, 2.28], [s * 0.62 + 0.2, 0.55, 2.28], [s * 0.62 + 0.2, 0.78, 2.28], [s * 0.62 - 0.2, 0.78, 2.28], [0, 0, 1], 2); quad([s * 0.62 + 0.2, 0.6, -2.28], [s * 0.62 - 0.2, 0.6, -2.28], [s * 0.62 - 0.2, 0.8, -2.28], [s * 0.62 + 0.2, 0.8, -2.28], [0, 0, -1], 3); }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N), 3)); g.setAttribute('aK', new THREE.BufferAttribute(new Float32Array(K), 1)); return g;
}

export class FarTraffic {
  constructor(city, scene) {
    const m = city.map, lin = !!G.R.ultra, L = [], E = [];
    const lanes = (e) => (e.lanes === 2 ? 2 : 1); let all = 0;
    for (const e of m.edges) { const r = e.road; if (r.ferry || r.landing || r.aur || e.len < 24) continue; const w = e.len * lanes(e) * zone(e).car; if (!(w > 0)) continue; all += w; E.push([e, w]); }
    const per = MOST / all, c = new THREE.Color(); let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (const [e, w] of E) {
      const A = m.nodes[e.a], B = m.nodes[e.b], Y = (x, z) => Math.max(0, m.groundY(x, z)), yA = Y(A.x, A.z), yB = Y(B.x, B.z), yM = Y((A.x + B.x) / 2, (A.z + B.z) / 2);
      let n = w * per * 2; n = Math.floor(n) + (rnd() < n % 1 ? 1 : 0);
      for (let i = 0; i < n && L.length < MOST; i++) {
        const fwd = rnd() < 0.5, S = fwd ? A : B, dx = fwd ? e.dx : -e.dx, dz = fwd ? e.dz : -e.dz, lane = lanes(e) === 2 ? 3.3 * ((rnd() < 0.5 ? 0 : 1) + 0.5) + (e.med ? 2.2 : 0.4) : 3; c.set(PAINT[(rnd() * PAINT.length) | 0]); if (!lin) c.convertLinearToSRGB();
        L.push([S.x - dz * lane, S.z + dx * lane, dx, dz, e.len, rnd() * e.len, (e.w >= 18 ? 15 : 11.5) * (0.85 + rnd() * 0.3), rnd(), fwd ? yA : yB, yM, fwd ? yB : yA, c.r, c.g, c.b]);
      }
    }
    L.sort((a, b) => a[7] - b[7]); // (fewer of them: every road loses some)
    const g = shape(), at = (k, s, f) => { const a = new Float32Array(L.length * s); L.forEach((l, i) => a.set(f(l), i * s)); g.setAttribute(k, new THREE.InstancedBufferAttribute(a, s)); };
    at('aS', 4, (l) => l.slice(0, 4)); at('aM', 4, (l) => [l[4], l[5], l[6], 0]); at('aY', 3, (l) => l.slice(8, 11)); at('aC', 3, (l) => l.slice(11, 14)); this.n = L.length; g.instanceCount = 0;
    const uni = Object.fromEntries(['uSunDir', 'uSunCol', 'uAmb', 'uNight', 'uTime', 'uFogNear', 'uFogFar', 'uFogColor', 'uWb', 'uLk', 'uSkyZ', 'uSkyH', 'uSkyS', 'uSunV', 'uSunL', 'uCloud', 'uHaze', 'uFogOwn'].map((k) => [k, U[k]])); this.near = uni.uNear = { value: 240 }; this.end = uni.uEnd = { value: 1200 }; this.mid = uni.uMid = { value: new THREE.Vector2() };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: uni, vertexShader: `attribute vec4 aS; attribute vec4 aM; attribute vec3 aY; attribute vec3 aC; attribute float aK; uniform float uTime; uniform float uNear; uniform float uEnd; uniform vec2 uMid; uniform float uNight;
      varying vec3 vN; varying vec3 vC; varying float vK; varying float vD; varying vec3 vP;
      void main() {
        float t = mod(aM.y + uTime * aM.z, aM.x), u = t / aM.x; vec2 p = aS.xy + aS.zw * t; float y = mix(mix(aY.x, aY.y, u), mix(aY.y, aY.z, u), u) * 1.0 + (aY.y - (aY.x + aY.z) * 0.5) * 2.0 * u * (1.0 - u);
        float d = distance(p, cameraPosition.xz), on = step(uNear, distance(p, uMid)) * step(d, uEnd); vec2 r = vec2(-aS.w, aS.z);
        // far away a lamp is smaller than a dot: it grows with the distance so the lights never flicker out
        vec3 q = position; if (aK > 1.5) { float g = 1.0 + uNight * clamp(d / 260.0, 0.0, 5.0); vec2 c = vec2(sign(q.x) * 0.62, 0.68); q.xy = c + (q.xy - c) * g; }
        vec3 w = vec3(p.x - r.x * q.x + aS.z * q.z, y + q.y, p.y - r.y * q.x + aS.w * q.z); vP = w; vN = normalize(vec3(-r.x * normal.x + aS.z * normal.z, normal.y, -r.y * normal.x + aS.w * normal.z)); vC = aC; vK = aK;
        vec4 v = viewMatrix * vec4(w, 1.0); vD = -v.z; gl_Position = on > 0.5 ? projectionMatrix * v : vec4(2.0, 2.0, 2.0, 1.0);
      }`, fragmentShader: `varying vec3 vN; varying vec3 vC; varying float vK; varying float vD; varying vec3 vP; uniform vec3 uSunDir; uniform vec3 uSunCol; uniform vec3 uAmb; uniform float uNight; uniform float uFogNear; uniform float uFogFar; uniform vec3 uFogColor; uniform vec3 uSunL;
      ${lin ? SKY_BASE + 'uniform float uHaze; uniform float uFogOwn;' : GRADE}
      void main() {
        vec3 n = normalize(vN); float s = max(dot(n, uSunDir), 0.0); vec3 b = vK > 0.5 ? vec3(0.03, 0.035, 0.045) : vC; float ff = smoothstep(uFogNear, uFogFar, vD);
        ${lin ? `vec3 c = b * ((uSkyZ + uSkyH) * (0.42 + 0.2 * n.y) + uSunL * s * 0.8); if (vK > 0.5 && vK < 1.5) c += uSkyH * 0.25;
        if (vK > 1.5) c = mix(b, vK > 2.5 ? vec3(5.0, 0.22, 0.12) : vec3(7.0, 6.2, 4.8), 0.12 + 0.88 * uNight);
        vec3 fd = vP - cameraPosition; float fl = max(length(fd), 1e-3); fd /= fl; float lamp = vK > 1.5 ? 0.35 : 1.0;
        gl_FragColor = vec4(mix(c, uFogOwn > 0.5 ? uFogColor : skyBase(vec3(fd.x, max(fd.y, 0.015), fd.z)), max(ff, 1.0 - exp(-fl * uHaze)) * lamp), 1.0);`
      : `vec3 c = b * (uAmb * (0.66 + 0.16 * n.y) + uSunCol * s * 0.62); if (vK > 0.5 && vK < 1.5) c += uFogColor * 0.18;
        if (vK > 1.5) c = mix(b, vK > 2.5 ? vec3(1.0, 0.16, 0.1) : vec3(1.0, 0.95, 0.8), 0.15 + 0.85 * uNight);
        gl_FragColor = vec4(look(mix(c, uFogColor, ff * (vK > 1.5 ? 0.5 : 1.0))), 1.0);`}
      }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 0.4; scene.add(this.mesh);
  }
  update(p, view) {
    const q = G.quality, a = q.traffic / 26, P = G.player, c = P && P.char, late = Math.min(1, 0.1 + clock('road') * 0.5 + clock('work') * 0.45) * wetCars(); // (the same hours and weather as the real ones, npc.js)
    this.near.value = Math.min(260, q.draw * 1.05); this.end.value = Math.min(view * 0.62, 2200); this.mid.value.set(c ? c.x : p.x, c ? c.z : p.z);
    const n = q.photo || G.studio && G.studio.on ? 0 : Math.round(this.n * Math.min(1, a * 0.9 + (a > 0 ? 0.12 : 0)) * late); this.mesh.geometry.instanceCount = n; this.mesh.visible = n > 0 && U.uIndoor.value < 0.5;
  }
}
