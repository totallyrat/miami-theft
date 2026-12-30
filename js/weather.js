// Dynamic weather. The forecast is worked out from the day number and a seed, three game hours at a time, so the
// Weather app can show what's coming, and everyone in an online game (the host shares its clock) gets the same sky.
// All it does at runtime is move a handful of shared uniforms (render.js U), so it costs next to nothing; the rain
// is a single draw call of streaks that wrap around the camera.
import * as THREE from './three.js';
import { G, clamp, lerp, bus } from './game.js';
import { U } from './render.js';

export const WX = {
  clear: { name: 'Clear', cloud: 0.05, rain: 0, haze: 0.00016, wind: 0.5, dt: 1 },
  fair: { name: 'Partly cloudy', cloud: 0.3, rain: 0, haze: 0.0002, wind: 0.8, dt: 0 },
  cloudy: { name: 'Cloudy', cloud: 0.6, rain: 0, haze: 0.00035, wind: 1.1, dt: -1 },
  overcast: { name: 'Overcast', cloud: 0.88, rain: 0, haze: 0.0007, wind: 1.2, dt: -2 },
  drizzle: { name: 'Light rain', cloud: 0.86, rain: 0.28, haze: 0.0009, wind: 1.3, dt: -3 },
  rain: { name: 'Rain', cloud: 0.95, rain: 0.68, haze: 0.0015, wind: 2.0, dt: -4 },
  storm: { name: 'Thunderstorm', cloud: 1, rain: 1, haze: 0.0021, wind: 3.4, dt: -5 },
  fog: { name: 'Fog', cloud: 0.7, rain: 0, haze: 0.009, wind: 0.2, dt: -3 },
};
export const BLOCK = 3; // hours
const hash = (a, b, c = 0) => { let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

export class Weather {
  constructor(R) {
    this.R = R;
    this.cur = null; this.forced = null;
    this.flashT = 99; this.boltIn = 8; this.thunder = [];
    this.wind = new THREE.Vector2(0.8, 0.6);
    this.grip = 1;
    this.rainMesh = this.buildRain();
    R.scene.add(this.rainMesh);
    this.snap();
  }
  get seed() { return this.netSeed || (G.save && G.save.data.wxSeed) || 7; }
  get day() { return this.netDay !== undefined && this.netDay !== null ? this.netDay : (G.save && G.save.data.day) || 0; }
  // online: one player's clock counts for everyone (the lowest id: the host). `m` = [hour, day, seed]
  clock() { return [Math.round(this.R.hour * 1000) / 1000, this.day, this.seed]; }
  follow([h, d, s]) {
    if (G.cutscene && G.cutscene.active) return;
    this.netSeed = s; this.netDay = d; let e = h - this.R.hour; if (e > 12) e -= 24; if (e < -12) e += 24;
    this.R.hour = (this.R.hour + (Math.abs(e) > 1 ? e : e * 0.2) + 24) % 24; G._lastHour = this.R.hour;
    if (Math.abs(e) > 1) this.snap();
  }
  unfollow() { this.netSeed = null; this.netDay = null; }

  // the forecast for one block (abs = blocks since day 0)
  typeAt(abs) {
    const s = this.seed, block = ((abs % 8) + 8) % 8, day = Math.floor(abs / 8);
    if (abs < 6) return abs < 3 ? 'clear' : 'fair'; // a new player's first day is a postcard
    // two slow waves of "how unsettled is it", plus Miami's habit of raining in the afternoon
    const nz = (f, k) => { const x = abs * f, i = Math.floor(x), t = x - i, e = t * t * (3 - 2 * t); return lerp(hash(s, i, k), hash(s, i + 1, k), e); };
    let v = nz(0.21, 1) * 0.62 + nz(0.53, 2) * 0.38 + (block === 5 || block === 6 ? 0.1 : block === 3 ? -0.05 : 0);
    const r = hash(s, abs, 3);
    if (block <= 2 && block >= 1 && r > 0.86 && v < 0.6) return 'fog';
    if (v < 0.36) return 'clear';
    if (v < 0.53) return 'fair';
    if (v < 0.61) return 'cloudy';
    if (v < 0.665) return 'overcast';
    if (v < 0.72) return 'drizzle';
    if (v < 0.79) return r > 0.75 ? 'storm' : 'rain';
    return (day + s) % 9 === 3 || r > 0.35 ? 'storm' : 'rain';
  }
  now() { return this.day * 8 + Math.floor(this.R.hour / BLOCK); }
  tempAt(abs, hour, type) { // °C
    const h = hour === undefined ? (((abs % 8) + 8) % 8) * BLOCK + 1.5 : hour;
    return 27 + 3.6 * Math.cos(((h - 14.5) / 24) * Math.PI * 2) + (hash(this.seed, Math.floor(abs / 8), 9) - 0.5) * 3 + WX[type || this.typeAt(abs)].dt * 0.7;
  }
  forecast(n = 8) {
    const a = this.now(), out = [];
    for (let i = 0; i < n; i++) { const t = i === 0 ? this.type : this.typeAt(a + i); out.push({ abs: a + i, hour: ((a + i) % 8) * BLOCK, day: Math.floor((a + i) / 8), type: t, temp: this.tempAt(a + i, undefined, t) }); }
    return out;
  }
  // rain chance for a day (0..1) and its hottest/coolest block
  daySummary(day) {
    const T = []; let wet = 0, lo = 99, hi = -99;
    for (let b = 0; b < 8; b++) { const t = this.typeAt(day * 8 + b), c = this.tempAt(day * 8 + b, undefined, t); T.push(t); if (WX[t].rain) wet++; lo = Math.min(lo, c); hi = Math.max(hi, c); }
    const day8 = T.slice(2, 7), worst = ['storm', 'rain', 'drizzle', 'overcast', 'cloudy', 'fog', 'fair', 'clear'].find((k) => day8.filter((t) => t === k).length >= (k === 'storm' || k === 'rain' ? 1 : 2)) || day8[2];
    return { type: worst, wet: wet / 8, lo, hi };
  }
  get type() { return this.forced || this.typeAt(this.now()); }
  get label() { return WX[this.type].name; }
  get temp() { return this.tempAt(this.now(), this.R.hour, this.type); }
  force(t) { this.forced = WX[t] ? t : null; }
  snap() { const w = WX[this.type]; this.cur = { cloud: w.cloud, rain: w.rain, haze: w.haze, wind: w.wind }; this.wet = w.rain > 0 ? 1 : 0; this.apply(0); }

  update(dt) {
    const w = WX[this.type], c = this.cur, k = 1 - Math.exp(-dt / 9);
    if (this.type !== this.last) { if (this.last) bus.emit('weather', this.type); this.last = this.type; }
    c.cloud += (w.cloud - c.cloud) * k; c.haze += (w.haze - c.haze) * k; c.wind += (w.wind - c.wind) * k;
    // rain only starts once the clouds are in
    const rt = w.rain > 0 && c.cloud < 0.6 ? 0 : w.rain;
    c.rain += clamp(rt - c.rain, -dt / 14, dt / 14);
    this.wet = clamp(this.wet + (c.rain > 0.05 ? dt / 22 * (0.4 + c.rain) : -dt / 110), 0, 1);
    this.apply(dt);
    // lightning
    this.flashT += dt;
    if (c.rain > 0.8 && w === WX.storm) {
      this.boltIn -= dt;
      if (this.boltIn <= 0) {
        this.boltIn = 5 + Math.random() * 15; this.flashT = 0; this.flashK = 0.35 + Math.random() * 0.65;
        const d = 0.4 + (1 - this.flashK) * 4; this.thunder.push(d);
      }
    }
    const f = this.flashT, e = f < 0.07 ? f / 0.07 : f < 0.13 ? 0.35 : f < 0.18 ? 1 : Math.exp(-(f - 0.18) * 7);
    U.uFlash.value = f < 1.2 ? e * (this.flashK || 0) * (1 - U.uIndoor.value) : 0;
    for (let i = this.thunder.length - 1; i >= 0; i--) if ((this.thunder[i] -= dt) <= 0) { this.thunder.splice(i, 1); if (G.audio) G.audio.play('thunder'); }
    if (G.audio && G.audio.rain) G.audio.rain(c.rain * (this.under ? 0.4 : 1) * (1 - U.uIndoor.value * 0.82));
  }

  apply(dt) {
    const c = this.cur, own = this.R.fogOverride || (G.player && G.player.char && G.player.char.y < -8); // under the sea or in a bunker there is no weather
    U.uCloud.value = c.cloud; U.uHaze.value = own ? 0 : c.haze; U.uWet.value = this.wet; U.uRain.value = c.rain;
    this.grip = 1 - 0.16 * this.wet * (U.uIndoor.value > 0.5 ? 0 : 1);
    U.uWind.value.x += dt * 0.0042 * c.wind; U.uWind.value.y += dt * 0.0026 * c.wind;
    const m = this.rainMesh; m.visible = c.rain > 0.02 && U.uIndoor.value < 0.5 && !own && !(G.emperor && G.emperor.cabin);
    if (m.visible) { m.material.uniforms.uSlant.value.set(c.wind * 1.5, c.wind * 0.8); m.position.set(0, 0, 0); }
  }

  buildRain() {
    const q = this.R.q, N = q.extra ? 2600 : q.ultra && !q.perf ? 1500 : q.perf ? 650 : q.aa ? 800 : 380;
    const seed = new Float32Array(N * 16), cor = new Float32Array(N * 8), idx = new Uint16Array(N * 6), pos = new Float32Array(N * 12);
    for (let i = 0; i < N; i++) {
      const a = [Math.random(), Math.random(), Math.random(), i / N];
      for (let k = 0; k < 4; k++) { seed.set(a, (i * 4 + k) * 4); cor.set([k & 1 ? 1 : -1, k >> 1], (i * 4 + k) * 2); }
      idx.set([0, 1, 2, 2, 1, 3].map((v) => v + i * 4), i * 6);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4)); g.setAttribute('aCor', new THREE.BufferAttribute(cor, 2));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    const lin = this.R.ultra;
    const m = new THREE.ShaderMaterial({
      uniforms: { uTime: U.uTime, uRain: U.uRain, uFlash: U.uFlash, uNight: U.uNight, uC: lin ? U.uSkyH : U.uFogColor, uSlant: { value: new THREE.Vector2(1, 0.5) } },
      transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      vertexShader: `attribute vec4 aSeed; attribute vec2 aCor; uniform float uTime; uniform float uRain; uniform vec2 uSlant; varying float vA; varying float vS;
        void main() {
          vec3 B = vec3(34.0, 20.0, 34.0), vel = vec3(uSlant.x, -19.0 - aSeed.w * 5.0, uSlant.y);
          vec3 p = mod(aSeed.xyz * B + vel * uTime - cameraPosition, B) - B * 0.5; p.y += 3.0;
          vec3 w = p + cameraPosition;
          vec3 side = normalize(cross(vel, p)); float d = length(p);
          w += side * aCor.x * (0.006 + d * 0.0009) - vel * 0.032 * aCor.y;
          vA = step(aSeed.w, uRain) * smoothstep(0.8, 3.0, d) * (1.0 - smoothstep(11.0, 17.0, d)); vS = aCor.y;
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
          if (vA < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        }`,
      fragmentShader: `uniform vec3 uC; uniform float uFlash; uniform float uNight; varying float vA; varying float vS;
        void main() { gl_FragColor = vec4(uC * ${lin ? '1.5' : '1.1'} + vec3(0.03 + 0.05 * uNight) + vec3(uFlash), vA * 0.34 * sin(vS * 3.1416)); }`,
    });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 5; mesh.visible = false; mesh.name = 'rain';
    return mesh;
  }
  // graphics level changed without a restart
  rebuild() { this.R.scene.remove(this.rainMesh); this.rainMesh.geometry.dispose(); this.rainMesh.material.dispose(); this.rainMesh = this.buildRain(); this.R.scene.add(this.rainMesh); }
}
