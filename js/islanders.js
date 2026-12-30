// Who lives on Isla Aurelia: nobody here has ever bought anything in a pack of three. Clothes from garments.js on top of the
// two people that can wear them, and the well-dressed ones that already look the part.
import { MODELS } from './models.js';
import { fitsOf } from './garments.js';

const P = (a) => a[(Math.random() * a.length) | 0], SKIN = [[1, 0.86, 0.72], [0.93, 0.74, 0.58], [0.78, 0.56, 0.4], [0.55, 0.37, 0.25], [0.4, 0.27, 0.18]];
const n = (id, k) => id + ':' + ((Math.random() * k) | 0);
const CUTS = [
  () => ({ top: n('polo', 6), bottom: n('chinos', 4), shoes: n('loafers', 5) }), () => ({ top: n('linen', 7), bottom: 'chinos:5', shoes: n('loafers', 5) }), () => ({ top: n('linen', 7), bottom: n('shorts', 3), shoes: n('loafers', 5) }),
  () => ({ top: n('suit', 5), bottom: n('slacks', 5), shoes: n('loafers', 3) }), () => ({ top: n('shirt', 4), bottom: n('slacks', 5), shoes: n('loafers', 3) }), () => ({ top: n('polo', 6), bottom: n('shorts', 3), shoes: 'sneaks:1' }),
];
const WORK = {
  staff: { top: 'suit:1', bottom: 'slacks:1', shoes: 'loafers:0' }, porter: { top: 'shirt:0', bottom: 'slacks:2', shoes: 'loafers:0' }, pro: { top: 'polo:3', bottom: 'chinos:5', shoes: 'sneaks:1', hat: 'cap' }, crew: { top: 'polo:1', bottom: 'chinos:1', shoes: 'sneaks:1', hat: 'capb' }, white: { top: 'polo:0', bottom: 'shorts:2', shoes: 'sneaks:1', hat: null },
};
export function islanderLook(s) {
  const w = s && WORK[s.look], skin = P(SKIN), model = Math.random() < 0.5 ? 'female' : 'male', base = { skin, paint: [0.95, 0.95, 0.95], paint2: [0.85, 0.8, 0.7], hat: null };
  if (w) return Object.assign(base, { model, fits: fitsOf(w), hat: w.hat || null });
  const suits = ['cit01', 'cit04', 'cit05', 'cit08', 'cit02', 'cit07'].filter((m) => MODELS[m]);
  if (suits.length && Math.random() < 0.5) return Object.assign(base, { model: P(suits), hat: Math.random() < 0.2 ? 'panama' : null });
  return Object.assign(base, { model, fits: fitsOf(P(CUTS)()), hat: Math.random() < 0.3 ? P(['panama', 'sun', 'panama', 'capb']) : null });
}
