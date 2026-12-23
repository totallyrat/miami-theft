// Single place that decides where three.js comes from.
// r160 is the last line that still falls back to WebGL1, which matters for old iPads.
// To play fully offline, download three.module.min.js next to this file and change the URLs to './three.module.min.js'.
import { MeshBasicMaterial as BasicMat, SpriteMaterial as SpriteMat } from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js';
export * from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js';

// Every colour in the game is written in display space (what you see in a colour picker). The classic renderer shows
// it as is. Ultra lights the world in linear light and tone maps at the end, so unlit signs, screens and decals have to
// be converted first: without this every sign, poster and phone screen looked washed out on Ultra.
// (render.js switches it on; material.userData.glow > 1 makes a sign bright enough to bloom.)
export const PIPE = { linear: false };
const fix = (m) => {
  m.onBeforeCompile = (s) => {
    const g = m.userData.glow || 1;
    s.fragmentShader = s.fragmentShader.replace('#include <alphatest_fragment>', '#include <alphatest_fragment>\n diffuseColor.rgb = pow(max(diffuseColor.rgb, vec3(0.0)), vec3(2.2)) * ' + (1.25 * g).toFixed(3) + ';');
  };
  m.customProgramCacheKey = () => 'lin' + (m.userData.glow || 1);
};
export class MeshBasicMaterial extends BasicMat { constructor(o) { super(o); if (PIPE.linear) fix(this); } }
export class SpriteMaterial extends SpriteMat { constructor(o) { super(o); if (PIPE.linear) fix(this); } }
