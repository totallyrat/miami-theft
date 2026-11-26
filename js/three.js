// Single place that decides where three.js comes from.
// r160 is the last line that still falls back to WebGL1, which matters for old iPads.
// To play fully offline, download three.module.min.js next to this file and change the URL to './three.module.min.js'.
export * from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js';
