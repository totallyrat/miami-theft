// Police precincts. Miami's police is split into six departments and each one only looks for you on its own ground:
// get out of the precinct while nobody can see you and the chase is over (police.js).
import { G } from './game.js';
import { WORLD, district } from './map.js';

export const PRECINCTS = {
  beach: { name: 'Miami Beach', col: [255, 88, 150] },
  central: { name: 'Downtown', col: [90, 160, 255] },
  north: { name: 'North Miami', col: [255, 170, 60] },
  west: { name: 'Little Havana', col: [80, 220, 150] },
  south: { name: 'South Dade', col: [190, 130, 255] },
  keys: { name: 'The Keys', col: [70, 220, 230] },
};
const OF = { beach: 'beach', downtown: 'central', brickell: 'central', port: 'central', star: 'central', island: 'central', wynwood: 'north', midtown: 'north', industrial: 'north', airport: 'north', havana: 'west', fuera: 'west', grove: 'south', southdade: 'south', glades: 'south', cutler: 'south', keys: 'keys', cayo: 'keys', aurelia: 'beach' };
export function precinctAt(x, z) { const d = district(x, z); return d.startsWith('k_') ? 'keys' : OF[d] || 'central'; }

// a see-through picture of one precinct with a bright border, drawn over the maps while it's looking for you
const CELL = 10, masks = {};
export function precinctMask(id) {
  if (masks[id]) return masks[id];
  const W = Math.ceil((WORLD.maxX - WORLD.minX) / CELL), H = Math.ceil((WORLD.maxZ - WORLD.minZ) / CELL), c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'), im = x.createImageData(W, H), a = new Uint8Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) a[j * W + i] = precinctAt(WORLD.minX + (i + 0.5) * CELL, WORLD.minZ + (j + 0.5) * CELL) === id ? 1 : 0;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const k = j * W + i; if (!a[k]) continue;
    const edge = (i > 0 && !a[k - 1]) || (i < W - 1 && !a[k + 1]) || (j > 0 && !a[k - W]) || (j < H - 1 && !a[k + W]);
    im.data[k * 4] = 255; im.data[k * 4 + 1] = edge ? 90 : 40; im.data[k * 4 + 2] = edge ? 110 : 80; im.data[k * 4 + 3] = edge ? 235 : 46;
  }
  x.putImageData(im, 0, 0);
  return (masks[id] = c);
}
export const MASK_S = 1 / CELL;
export function precinctLabels() { return [['beach', 850, -120], ['central', -60, 160], ['north', -640, -480], ['west', -820, 330], ['south', -640, 1500], ['keys', -1500, 3300]].map(([id, x, z]) => ({ id, x, z, name: PRECINCTS[id].name })); }
void G;
