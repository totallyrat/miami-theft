// Which names (and public chat words) are fine. No imports and no DOM: the dedicated server uses it as well.
// The word lists are ROT13 so nobody has to read them by accident.
const rot = (s) => s.replace(/[a-z]/g, (c) => String.fromCharCode((c.charCodeAt(0) - 84) % 26 + 97)).split(' ');
// never fine, wherever they turn up in a word
const PART = rot('shpx avttre avttn snttbg ovgpu fyhg encvfg cbeauho cbeab qvyqb ergneqrq genaal chffl onfgneq jnaxre wvmm crqbcuvyr cnrqbcuvyr zbyrfg xvyylbhefrys uragnv oybjwbo unaqwbo ahgfnpx nffubyr nefrubyr qvpxurnq pbpxfhpxre zbgures fuvgurnq ohyyfuvg cravf intvan juber phag fuvg uvgyre trfgncb tbrooryf uvzzyre uherafbua sbgmr jvpufre fpuynzcr nefpuybpu fpurvffr craqrwb zvreqn znevpba pbaaneq fnybcr raphyr chgnva pnenyub pnmmb baylsnaf puvyqcbea puvyqfrk encrzr tnatonat phzfubg ohggcyht pyvgbevf znfgheong rwnphy vaprfg arpebcuvy orfgvnyvgl mbbcuvy');
// only as a word of their own ("Hancock" and "Analyst" are fine)
const WHOLE = rot('nff nefr phz pbpx qvpx gjng gvgf gvggl snt sntf qlxr xvxr fcvp puvax tbbx pbba jrgonpx cnxv encr encre encrq cbea frk frkl nany nahf obbo obbof anmv anmvf xxx urvy vfvf crqb cnrqb xlf shx spx shd cuhpx jgs fgsh ergneq juberf ubr ubrf pbpxf qvpxf avt avtf chgn chgb pnoeba iretn cbeen fvzc abapr zvys ahqr ahqrf wrexbss jnax gvg pyvg phzzvat betnfz uvgyref');
const FINE = rot('fphagubecr gurencvfg fuvvgnxr fuvgnxr zngfhfuvgn ubfuvgn zvfuvg qvpxraf qvpxvafba cravfgbar');

const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 6: 'g', 7: 't', 8: 'b', 9: 'g', '@': 'a', $: 's', '!': 'i', '|': 'i', '(': 'c', '+': 't', '\u20ac': 'e', '\u0430': 'a', '\u0435': 'e', '\u043e': 'o', '\u0440': 'p', '\u0441': 'c', '\u0443': 'y', '\u0445': 'x', '\u043a': 'k', '\u0456': 'i', '\u00f8': 'o', '\u00df': 's' };
const plain = (s) => [...s.normalize('NFKD').replace(/[\u0300-\u036f\u200b-\u200f\u2060\ufeff]/g, '').toLowerCase()].map((c) => LEET[c] || c).join('');
// "fuuuck" and "f.u.c.k" are the same word: every letter may repeat, a double letter needs at least two
const rx = (w) => w.replace(/(.)\1/g, '$1$1+').replace(/([a-z])(?!\1|\+)/g, (m, c, i, s) => (s[i - 1] === c ? c : c + '+'));
const anyRe = new RegExp(PART.map(rx).join('|')), wholeRe = new RegExp('^(?:' + WHOLE.map(rx).join('|') + ')$'), fineRe = new RegExp(FINE.join('|'), 'g');
const letters = (s) => s.replace(/[^a-z]/g, '');
const badWord = (w) => { const a = letters(plain(w)).replace(fineRe, ''); return !!a && (anyRe.test(a) || wholeRe.test(a)); };

export function isRude(text) {
  const s = String(text || '').slice(0, 300);
  const words = s.split(/\s+/).filter(Boolean);
  for (const w of words) {
    if (badWord(w)) return true;
    for (const p of w.replace(/([a-z])([A-Z])/g, '$1 $2').split(/[^\p{L}\p{N}@$!|(+]+/u)) if (p !== w && badWord(p)) return true;
    // "xXdickXx", "dick69": the digits and x's round the outside don't hide it
    const core = w.replace(/^[xX_\-.\d]+|[xX_\-.\d]+$/g, ''); if (core !== w && badWord(core)) return true;
  }
  // spelled out: "f u c k"
  let run = ''; for (const w of [...words, '....']) { if (letters(plain(w)).length === 1) run += w; else { if (run.length > 2 && badWord(run)) return true; run = ''; } }
  return false;
}

export const NAME_MAX = 20; // (what you can type is 16; CrazyGames names are longer)
// what somebody typed -> { ok, name, why }
export function checkName(raw) {
  const name = String(raw || '').normalize('NFC').replace(/[^\p{L}\p{N} _\-.]/gu, '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX).trim();
  if (name.replace(/[^\p{L}\p{N}]/gu, '').length < 2) return { ok: false, name, why: 'Pick a name with at least 2 letters or numbers.' };
  if (isRude(name)) return { ok: false, name, why: "That name isn't allowed here. Try another one." };
  return { ok: true, name, why: '' };
}
// a profile picture: only ever one from CrazyGames' own picture server (somebody else's game could send us any address)
export const safePic = (u) => (typeof u === 'string' && /^https:\/\/images\.crazygames\.com\/[\w\-./%]{1,180}$/.test(u) ? u : null);
// for names that arrive from other people's games
export const safeName = (raw, spare = 'Player') => { const r = checkName(raw); return r.ok ? r.name : spare; };
export const cleanChat = (text) => (isRude(text) ? String(text).split(/(\s+)/).map((w) => (w.trim() && isRude(w) ? '*'.repeat(Math.min(8, w.length)) : w)).join('') : String(text));
