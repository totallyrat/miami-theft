// The music, as data: nothing here is a recording, and all of it is original. score.js plays it, director.js picks the moment.
//
// Want to change it, or put your own score in? One score is:
//   bpm, steps (16 = 4/4; 14 = 7/8), swing (0..0.35), g (how loud)
//   prog    the chords, one per bar (per: 2 = two bars each). A version can use another row: prog: 'b'
//   layers  the players. i: instrument (synth.js, INS) · g: volume · o: octaves up or down · pan · rev / del: how much hall / echo
//           d: 'X..x' drums, one letter per 16th, X loud, x normal, 1-9 softer
//           a: 'b.0.' notes of the chord: 0-9 from low to high, b its bass, B that an octave up, f the fifth, a walks to the next chord, - holds
//           c: 'x---' the whole chord · m: 'D5/4 -/4' a tune: note/length in 16ths, - is a rest
//   vars    the versions: which layers play, and how loud (name:0.5). All of them share the clock and the key, so any can follow any.
//           rise: a run-up into it · hit: a blow as it starts · bars + next: moves on by itself ('end' = the music stops)
// The big jobs all have the same versions: plan, drive, stealth, sus (they're getting suspicious), vault, loud, escape, win, fail.
const H = (n) => 'x' + '-'.repeat(n - 1), B = (n) => 'b' + '-'.repeat(n - 1), one = (c, n) => c + '.'.repeat(n - 1);

export const SCORES = {
  // ================================================================ trouble: what you did, and what comes after it
  heat: {
    bpm: 132, g: 0.95,
    prog: { a: 'Dm Dm Bb C', b: 'Dm Dm Ebmaj7/D Dm', c: 'Bbmaj9 C6 Dsus2 D' },
    layers: {
      deep: { i: 'deep', a: one('b', 64), o: -1, g: 1 }, toll: { i: 'toll', m: 'D4/32 Ab3/32', g: 0.42, rev: 0.6 },
      drone: [{ i: 'sub', a: B(16), g: 0.75 }, { i: 'horn', m: 'D3/32 Eb3/32', g: 0.5 }], dread: [{ i: 'strings', m: 'D3/32 Eb3/32', g: 0.55 }, { i: 'choir', m: 'A3/32 Bb3/32', g: 0.4 }],
      heart: { i: 'heart', d: 'X..7............', g: 1 }, heart2: { i: 'heart', d: 'X..7....X..7....', g: 0.95 }, tick: { i: 'tick', d: '5...3...5...3...', g: 0.3, pan: 0.3 },
      pulse: { i: 'spic', a: 'b.b.b.b.b.b.b.b.', o: 1, v: '9.5.7.5.9.5.7.6.', g: 0.42 }, sub: { i: 'sub', a: B(16), g: 0.6 },
      kick: { i: 'kick', d: 'X.....x...X...x.', g: 0.85 }, kick2: { i: 'kick', d: 'X..x..x...X..x..X..x..x...X.x.x.', g: 0.9 }, snare: { i: 'snare', d: '....X.......X..5', g: 0.62 }, hat: { i: 'hat', d: '8353835383538353', g: 0.3, pan: -0.2 },
      bass: { i: 'synbass', a: 'b.bb.bb.b.bb.baB', g: 0.72 }, ost: { i: 'spic', a: '0121012101210121', o: 0, v: '9464746494647464', g: 0.5, pan: 0.15 },
      stab: { i: 'stab', c: 'X.....x.........X.....x...x.....', g: 0.62 }, theme: { i: 'horn', m: 'D4/12 F4/4 | E4/8 D4/8 | F4/12 G4/4 | E4/16', g: 0.75 }, braam: { i: 'braam', a: one('b', 64), o: -1, g: 0.8 },
      taiko: { i: 'taiko', d: 'X..x..x.X..x..xx', g: 0.7 }, high: { i: 'strings', m: 'A5/32 Bb5/32', g: 0.34 }, lead: { i: 'lead', m: 'D5/6 C5/2 A4/8 | D5/6 F5/2 E5/8 | D5/6 C5/2 Bb4/8 | C5/6 D5/2 E5/8', g: 0.42, del: 0.3 }, brass: { i: 'brass', m: 'D3/12 F3/4 | E3/8 D3/8 | Bb2/12 D3/4 | C3/16', g: 0.6 },
      rel: [{ i: 'pad', c: H(16), g: 0.6 }, { i: 'sub', a: B(16), g: 0.4 }], relp: { i: 'piano', m: 'D5/8 C5/8 | G4/8 A4/8 | E4/8 D4/8 | F#4/16', g: 0.42, rev: 0.6 },
    },
    vars: {
      shock: { on: 'deep toll drone:.7 heart', prog: 'b', bars: 2, next: 'guilt' },
      guilt: { on: 'deep:.8 toll:.6 drone dread heart2 tick:.6', prog: 'b' },
      watch: { on: 'drone:.8 heart2:.8 pulse tick dread:.35', prog: 'b' },
      chase1: { on: 'kick snare:.7 hat bass ost:.7 sub:.4', hit: 'impact' },
      chase2: { on: 'kick2 snare hat bass ost stab theme braam:.6', rise: 1 },
      chase3: { on: 'kick2 snare hat bass ost stab brass braam taiko high lead', rise: 1 },
      search: { on: 'heart2 pulse:.9 tick bass:.4 sub:.6 dread:.3', lp: 1500, prog: 'b' },
      lost: { on: 'rel relp', prog: 'c', bars: 4, next: 'end' },
    },
  },

  // ================================================================ the city when nothing's going on: short pieces with long rests
  coast: {
    bpm: 92, g: 0.7, swing: 0.12, once: true, prog: { a: 'Fmaj9 Am7 Bbmaj9 C6', b: 'Dm9 Bbmaj9 Fmaj9 C9' },
    layers: {
      pad: { i: 'pad', c: H(16), g: 0.5 }, gtr: { i: 'nylon', a: '0.2.3.2.1.2.3.2.', g: 0.42, pan: -0.2, rev: 0.4 }, bass: { i: 'ebass', a: 'b.....b...f...a.', g: 0.55 }, keys: { i: 'rhodes', c: 'x.....5...x.....', g: 0.45, pan: 0.15 },
      kit: [{ i: 'kick', d: 'x.....5...x.....', g: 0.42 }, { i: 'rim', d: '....x.......x...', g: 0.24 }, { i: 'shaker', d: '6.8.6.8.6.8.6.8.', g: 0.2 }], tune: { i: 'flute', m: 'C5/6 D5/2 E5/8 | G5/4 E5/4 C5/8 | D5/6 C5/2 A4/8 | G4/12 A4/4 | C5/6 D5/2 F5/8 | E5/4 D5/4 C5/8 | A4/6 C5/2 D5/8 | E5/16', g: 0.42, rev: 0.6 }, mar: { i: 'marimba', a: '..3...4...2...3.', g: 0.25, pan: 0.4 },
    },
    form: [['a', 4], ['b', 8], ['c', 8], ['b2', 8], ['c', 8], ['a', 4]],
    vars: { a: { on: 'pad gtr' }, b: { on: 'pad:.8 gtr bass kit keys' }, b2: { on: 'pad:.8 gtr:.7 bass kit keys mar', prog: 'b' }, c: { on: 'pad gtr:.8 bass kit keys:.7 tune' } },
  },
  neon: {
    bpm: 84, g: 0.75, once: true, prog: { a: 'Cm9 Abmaj9 Ebmaj9 Bb6', b: 'Fm9 Abmaj9 Cm9 Gm7' },
    layers: {
      pad: { i: 'pad', c: H(16), g: 0.6 }, glass: { i: 'glassy', c: H(32), o: 1, g: 0.25 }, arp: { i: 'arp', a: '0.1.2.3.4.3.2.1.', g: 0.26, del: 0.5, pan: 0.2 }, sub: { i: 'sub', a: 'b-----b-..b---a-', g: 0.55 },
      kit: [{ i: 'kick', d: 'X.........x.....', g: 0.6 }, { i: 'snapd', d: '........x.......', g: 0.4 }, { i: 'hat', d: '..5...5...5..35.', g: 0.2 }], tune: { i: 'mute', m: 'G4/6 Bb4/2 C5/8 | Eb5/6 D5/2 C5/8 | Bb4/6 G4/2 F4/8 | D4/16 | -/4 F4/4 Ab4/4 C5/4 | Eb5/12 C5/4 | D5/6 C5/2 G4/8 | -/16', g: 0.4, rev: 0.7, del: 0.25 }, keys: { i: 'rhodes', c: 'x.........5.....', g: 0.4 },
    },
    form: [['a', 4], ['b', 8], ['c', 8], ['b', 8], ['d', 8], ['a', 4]],
    vars: { a: { on: 'pad glass arp:.6' }, b: { on: 'pad arp sub kit' }, c: { on: 'pad:.8 arp:.5 sub kit keys tune' }, d: { on: 'pad glass sub kit:.7 keys tune:.8', prog: 'b' } },
  },
  keys: {
    bpm: 100, g: 0.7, swing: 0.16, once: true, prog: { a: 'G Cadd9 D G', b: 'Em C G D' },
    layers: {
      gtr: { i: 'nylon', c: 'x.....5.x...5...', g: 0.55, strum: 0.018, rev: 0.3 }, pick: { i: 'nylon', a: '0.2.1.2.0.2.1.2.', o: 1, g: 0.3, pan: 0.3 }, bass: { i: 'upright', a: 'b.....f.b.....f.', g: 0.6 }, kit: [{ i: 'conga', d: '....x.6.....x.67', g: 0.35 }, { i: 'shaker', d: '6.8.6.8.6.8.6.8.', g: 0.22 }, { i: 'kick', d: 'x.......x.......', g: 0.3 }],
      mar: { i: 'marimba', m: 'B4/3 D5/3 G5/2 E5/4 D5/4 | E5/3 D5/3 C5/2 G4/8 | F#4/3 A4/3 D5/2 C5/4 A4/4 | B4/8 -/8', g: 0.5, rev: 0.3 }, vib: { i: 'vibes', c: H(16), g: 0.3 },
    },
    form: [['a', 4], ['b', 8], ['c', 8], ['b2', 8], ['c', 8], ['a', 4]],
    vars: { a: { on: 'gtr pick' }, b: { on: 'gtr bass kit pick' }, b2: { on: 'gtr bass kit vib', prog: 'b' }, c: { on: 'gtr:.8 bass kit mar' } },
  },
  glades: {
    bpm: 66, g: 0.8, once: true, per: 2, prog: { a: 'Em9 Cmaj7 Am9 Em9' },
    layers: { drone: [{ i: 'sub', a: B(32), g: 0.4 }, { i: 'horn', a: B(32), o: 1, g: 0.25 }], str: { i: 'strings', c: H(32), g: 0.5 }, twang: { i: 'twang', m: 'E4/6 G4/2 F#4/8 | -/8 B3/8 | G4/6 E4/2 D4/8 | -/16 | A3/6 C4/2 B3/8 | -/8 E4/8 | F#4/6 E4/2 B3/8 | -/16', g: 0.6, rev: 0.6 }, flute: { i: 'flute', m: '-/16 B4/6 D5/2 E5/8 | -/16 G5/6 F#5/2 E5/8 | -/16 C5/6 B4/2 A4/8 | -/32', g: 0.35, rev: 0.9 }, drum: { i: 'taiko', d: 'x.........4.....................', g: 0.35, rev: 0.6 } },
    form: [['a', 8], ['b', 16], ['c', 16], ['a', 8]], vars: { a: { on: 'drone str:.7' }, b: { on: 'drone str twang drum' }, c: { on: 'drone str twang:.7 flute drum' } },
  },
  deepblue: {
    bpm: 60, g: 0.85, per: 2, prog: { a: 'Dbmaj9 Eb/Db Bbm9 Abmaj9' },
    layers: { glass: { i: 'glassy', c: H(32), o: 0, g: 0.5 }, choir: { i: 'choir', c: H(32), g: 0.3 }, sub: { i: 'sub', a: B(32), g: 0.4 }, bell: { i: 'bells', a: '4.......2.......3.......5.....1.', g: 0.22, del: 0.6, rev: 0.7 }, harp: { i: 'vibes', a: '0.2.4.6.........................', g: 0.3, rev: 0.6, del: 0.3 }, fear: [{ i: 'horn', m: 'Db3/16 D3/16', g: 0.5 }, { i: 'heart', d: 'X.6.....X.6.....', g: 0.9 }] },
    vars: { a: { on: 'glass choir sub bell harp' }, danger: { on: 'sub glass:.3 fear' } },
  },
  sky: {
    bpm: 104, g: 0.7, prog: { a: 'D Aadd9 Bm7 Gmaj9', b: 'Gmaj9 Aadd9 Bm7 D' },
    layers: { pad: { i: 'pad', c: H(16), g: 0.5 }, str: { i: 'strings', c: H(16), o: 1, g: 0.32 }, ost: { i: 'spic', a: '0.2.1.2.0.2.1.2.', o: 1, g: 0.32 }, horn: { i: 'horn', m: 'D4/8 F#4/8 | E4/16 | D4/8 B3/8 | A3/16 | D4/8 A4/8 | G4/4 F#4/12 | F#4/8 E4/8 | D4/16', g: 0.55, rev: 0.7 }, pia: { i: 'piano', a: '0...3...4...3...', o: 1, g: 0.34, rev: 0.5 }, bass: { i: 'sub', a: B(16), g: 0.5 }, drum: [{ i: 'taiko', d: 'X.....x.x.......', g: 0.4 }, { i: 'shaker', d: '5353535353535353', g: 0.14 }], fast: { i: 'spic', a: '0121012101210121', o: 1, v: '9464746494647464', g: 0.42 } },
    vars: { a: { on: 'pad pia bass horn:.7' }, b: { on: 'pad str ost pia:.7 bass horn drum' }, fall: { on: 'bass fast drum str:.7', lp: 9000 }, open: { on: 'pad str horn pia bass', prog: 'b' } },
  },

  // ================================================================ races
  race: {
    bpm: 140, g: 0.9, prog: { a: 'Em C G D', b: 'Em Cmaj7 G/B D' },
    layers: {
      kick: { i: 'kick', d: 'X...X...X...X...', g: 0.85 }, clap: { i: 'clapd', d: '....x.......x...', g: 0.5 }, hat: [{ i: 'hato', d: '..x...x...x...x.', g: 0.24 }, { i: 'hat', d: '6353635363536353', g: 0.2 }], bass: { i: 'synbass', a: 'b.bb..bb.b.bbbaB', g: 0.75 }, arp: { i: 'arp', a: '0123210143212321', o: 1, g: 0.3, del: 0.3, pan: -0.2 },
      chug: { i: 'muted', a: 'bb.bb.b.bb.bb.b.', o: 1, g: 0.5, pan: 0.25 }, lead: { i: 'lead', m: 'E5/6 D5/2 B4/8 | G5/6 F#5/2 E5/8 | D5/6 B4/2 G4/8 | A4/8 F#4/4 D5/4', g: 0.45, del: 0.35 }, stab: { i: 'stab', c: 'X..x..x.........', g: 0.45 }, pad: { i: 'pad', c: H(16), g: 0.45 }, reese: { i: 'reese', a: B(16), g: 0.45 }, tick: { i: 'tick', d: 'x...x...x...x...', g: 0.4 }, toms: { i: 'tom', d: 'x..x..x.x.x.xxxx', every: 4, on: 3, g: 0.55 }, high: { i: 'strings', m: 'B5/64', g: 0.28 },
    },
    vars: { grid: { on: 'reese tick pad:.5 high' }, a: { on: 'kick clap hat bass arp chug:.7 toms', hit: 'crash' }, b: { on: 'kick clap hat bass arp:.7 lead stab:.7 toms', rise: 1 }, last: { on: 'kick clap hat bass arp chug lead stab high toms', prog: 'b', rise: 1 }, win: { on: 'kick:.7 clap hat:.6 pad arp lead', bars: 8, next: 'end' }, lose: { on: 'pad reese:.6 arp:.4', bars: 4, next: 'end' } },
  },

  // ================================================================ missions and small jobs
  job: {
    bpm: 110, g: 0.9, prog: { a: 'Am Fmaj7 Dm7 E7', b: 'Am G F E', w: 'Fmaj9 G6 A A' },
    layers: {
      bass: { i: 'ebass', a: 'b..b..b...b.f.a.', g: 0.6 }, pad: { i: 'pad', c: H(16), g: 0.42 }, keys: { i: 'rhodes', c: 'x..5......x.....', g: 0.35 }, kit: [{ i: 'kick', d: 'X.....x...x.....', g: 0.6 }, { i: 'rim', d: '....x.......x..4', g: 0.35 }, { i: 'hat', d: '6.5.6.5.6.5.6.53', g: 0.2 }], tick: { i: 'tick', d: '6...3...5...3...', g: 0.28, pan: 0.3 },
      pizz: { i: 'pizz', a: '0..2..1.0..2..3.', g: 0.4, pan: -0.2 }, drone: { i: 'reese', a: B(16), g: 0.4 }, heart: { i: 'heart', d: 'X..7....X..7....', g: 0.75 }, high: { i: 'strings', m: 'E5/32 F5/32', g: 0.26 },
      kickF: { i: 'kick', d: 'X..x..x.X..x..x.', g: 0.85 }, sn: { i: 'snare', d: '....X..4....X.4.', g: 0.6 }, hatF: { i: 'hat', d: '8353835383538353', g: 0.26 }, bassF: { i: 'synbass', a: 'bb.bb.b.bb.bb.aB', g: 0.75 }, ost: { i: 'spic', a: '0121012101210121', v: '9464746494647464', g: 0.45 }, stab: { i: 'stab', c: 'X.....x.....x...', g: 0.55 }, theme: { i: 'brass', m: 'A3/12 C4/4 | B3/8 G3/8 | A3/12 C4/4 | B3/16', g: 0.55 }, tom: { i: 'taiko', d: 'X.....x.x..x..x.', g: 0.55 },
      winb: [{ i: 'pad', c: H(16), g: 0.5 }, { i: 'horn', m: 'A4/8 G4/8 | B4/8 D5/8 | C#5/16 | -/16', g: 0.6 }, { i: 'piano', a: '0.1.2.3.........', g: 0.4 }, { i: 'taiko', d: 'X...............', g: 0.6 }], failb: [{ i: 'deep', a: one('b', 64), o: -1, g: 0.8 }, { i: 'strings', m: 'E3/16 D3/8 C3/8 | A2/32', g: 0.5 }],
    },
    vars: { calm: { on: 'bass pad keys kit:.7' }, stealth: { on: 'pizz tick drone:.7 bass:.4' }, tense: { on: 'drone heart tick high pizz:.6' }, sus: { on: 'drone heart tick high pizz:.6' }, fight: { on: 'kickF sn hatF bassF ost stab:.7', hit: 'impact' }, loud: { on: 'kickF sn hatF bassF ost stab theme tom', prog: 'b', hit: 'impact' }, escape: { on: 'kickF sn hatF bassF ost theme:.8 tom', prog: 'b' }, win: { on: 'winb', prog: 'w', bars: 4, next: 'end' }, fail: { on: 'failb', bars: 3, next: 'end' } },
  },

  // ================================================================ the Casino Heist: a cool walk through a place you shouldn't be
  casino: {
    bpm: 112, swing: 0.22, g: 0.9, prog: { a: 'Cm9 F13 Abmaj9 G7#9', b: 'Cm Ab Bb G7', w: 'Fm9 Bb13 Ebmaj9 C6' },
    layers: {
      bass: { i: 'upright', a: 'b..b..f.B..b..a.', g: 0.75 }, walk: { i: 'upright', a: 'b...f...B...a...', g: 0.65 }, snaps: { i: 'snapd', d: '....x.......x...', g: 0.5 }, ride: [{ i: 'ride', d: 'x...x..5x...x..5', g: 0.22 }, { i: 'brush', d: '....x.......x...', g: 0.35 }],
      motif: { i: 'vibes', m: 'G4/3 Bb4/3 C5/2 -/2 Eb5/2 C5/4 | A4/3 C5/3 Eb5/2 -/8 | G4/3 Ab4/3 C5/2 -/2 Eb5/2 D5/4 | B4/6 Bb4/2 -/8', g: 0.6, rev: 0.5 }, keys: { i: 'rhodes', c: '......x.........x.....5.........', g: 0.42, pan: -0.15 },
      kit: [{ i: 'kick', d: 'X.....x..x......', g: 0.7 }, { i: 'snare', d: '....7.......7..2', g: 0.42 }, { i: 'hat', d: '7.5.7.5.7.5.7.53', g: 0.24 }], wah: { i: 'muted', a: '..0.1...2.1.0..1', o: 1, g: 0.42, pan: 0.3 },
      pizz: { i: 'pizz', a: '0...2...1..2....', g: 0.5, pan: -0.25 }, clock: [{ i: 'tick', d: 'x.......x.......', g: 0.3, pan: 0.35 }, { i: 'tock', d: '....x.......x...', g: 0.3, pan: 0.35 }], low: { i: 'reese', a: B(16), g: 0.35 }, heart: { i: 'heart', d: 'X..7....X..7....', g: 0.8 }, high: { i: 'strings', m: 'G5/32 Ab5/32', g: 0.28 },
      lock: [{ i: 'piano', m: 'C4/2 Eb4/2 G4/2 C5/2 -/8 | C4/2 F4/2 A4/2 C5/2 -/8 | C4/2 Eb4/2 Ab4/2 C5/2 -/8 | B3/2 F4/2 G4/2 B4/2 -/8', g: 0.5, rev: 0.6 }, { i: 'sub', a: B(16), g: 0.45 }], bell: { i: 'bells', m: 'G5/16 | -/16 | C6/16 | B5/16', g: 0.3, rev: 0.8 },
      kickL: { i: 'kick', d: 'X..x..x.X.x...x.', g: 0.9 }, sn: { i: 'snare', d: '....X..3....X.35', g: 0.62 }, hatL: { i: 'hat', d: '8353835383538353', g: 0.28 }, bassL: { i: 'synbass', a: 'b.bB.b.bb.bB.baB', g: 0.75 }, big: { i: 'brass', m: 'G3/3 Bb3/3 C4/2 -/2 Eb4/2 C4/4 | Ab3/3 C4/3 Eb4/2 -/8 | Bb3/3 D4/3 F4/2 -/2 Ab4/2 F4/4 | G4/6 F4/2 D4/8', g: 0.62 }, stab: { i: 'stab', c: '..........X..x..', g: 0.55 }, ost: { i: 'spic', a: '0121012101210121', v: '9464746494647464', g: 0.45 }, tom: { i: 'taiko', d: 'X.....x.x..x..xx', g: 0.6 },
      winb: [{ i: 'upright', a: 'b...f...B...f...', g: 0.7 }, { i: 'ride', d: 'x...x..5x...x..5', g: 0.25 }, { i: 'rhodes', c: 'x.....x.........', g: 0.5 }, { i: 'vibes', m: 'C5/3 Eb5/3 G5/2 -/8 | Bb4/3 D5/3 F5/2 -/8 | G5/3 F5/3 D5/2 Bb4/8 | A4/3 C5/3 E5/10', g: 0.6 }, { i: 'stab', c: 'x...............', g: 0.35 }], failb: [{ i: 'upright', m: 'C2/8 B1/8 | Bb1/8 Ab1/8 | G1/32', g: 0.9 }, { i: 'strings', m: 'Eb3/16 | D3/16 | B2/32', g: 0.5 }],
    },
    vars: {
      plan: { on: 'bass snaps ride motif keys' }, drive: { on: 'bass kit keys wah motif:.7' }, stealth: { on: 'walk:.8 snaps:.7 pizz clock motif:.45' }, sus: { on: 'low heart pizz clock high snaps:.4', rise: 1 }, vault: { on: 'lock bell clock heart:.5' },
      loud: { on: 'kickL sn hatL bassL big stab wah:.7', prog: 'b', hit: 'impact' }, escape: { on: 'kickL sn hatL bassL big ost tom stab', prog: 'b', rise: 1 }, win: { on: 'winb', prog: 'w', bars: 4, next: 'end' }, fail: { on: 'failb', bars: 4, next: 'end' },
    },
  },

  // ================================================================ the Government Raid: cold, exact, against the clock
  gov: {
    bpm: 100, g: 0.95, prog: { a: 'Dm9 Bbmaj7 Gm9 A7b9', b: 'Dm Bb Gm A', w: 'Bbmaj9 C6 D D' },
    layers: {
      clock: [{ i: 'tick', d: 'x...4...x...4...', g: 0.42, pan: 0.25 }, { i: 'tock', d: '..5...5...5...5.', g: 0.22, pan: -0.25 }], glass: { i: 'glassy', c: H(16), g: 0.42 }, sub: { i: 'sub', a: 'b-------b---b-a-', g: 0.6 }, pulse: { i: 'synbass', a: 'b.b.b.b.b.b.b.b.', v: '9.5.7.5.9.5.7.5.', g: 0.5 },
      motif: { i: 'piano', m: 'D4/2 E4/2 F4/4 A4/8 | -/8 G4/4 F4/4 | D4/2 E4/2 F4/4 Bb4/8 | A4/12 G4/4', g: 0.55, rev: 0.6 }, kit: [{ i: 'kick', d: 'X.......x.x.....', g: 0.65 }, { i: 'snapd', d: '....x.......x...', g: 0.38 }, { i: 'hat', d: '5353535353535353', g: 0.17 }], arp: { i: 'arp', a: '0.2.1.3.0.2.1.3.', g: 0.25, del: 0.4 }, data: { i: 'data', d: '............5...', every: 2, g: 0.2, pan: 0.5 },
      low: { i: 'reese', a: B(16), g: 0.45 }, spic: { i: 'spic', a: 'b.b.0.b.b.b.1.b.', o: 1, g: 0.42 }, heart: { i: 'heart', d: 'X..7....X..7....', g: 0.85 }, high: { i: 'strings', m: 'A5/32 Bb5/32', g: 0.28 }, radar: { i: 'radar', d: one('x', 32), g: 0.35, rev: 0.6 }, hold: { i: 'strings', c: H(16), g: 0.45 },
      kickL: { i: 'kick', d: 'X..x..X...x.X.x.', g: 0.9 }, march: { i: 'march', d: 'X..5x.55X.5.x555', g: 0.5 }, sn: { i: 'snare', d: '....X.......X...', g: 0.6 }, bassL: { i: 'synbass', a: 'bbb.bbb.bbb.bfaB', g: 0.75 }, ost: { i: 'spic', a: '0212021202120212', v: '9464746494647464', g: 0.5 }, big: { i: 'brass', m: 'D3/2 E3/2 F3/4 A3/8 | -/8 D3/4 F3/4 | D3/2 E3/2 G3/4 Bb3/8 | A3/12 C#4/4', g: 0.65 }, horns: { i: 'horn', m: 'D4/16 | F4/16 | G4/16 | E4/16', g: 0.55 }, braam: { i: 'braam', a: one('b', 64), o: -1, g: 0.75 }, taiko: { i: 'taiko', d: 'X..x..x.X..x.x.x', g: 0.65 },
      winb: [{ i: 'strings', c: H(16), g: 0.55 }, { i: 'piano', m: 'D4/2 E4/2 F4/4 A4/8 | G4/8 E4/8 | F#4/32', g: 0.55 }, { i: 'horn', m: 'F4/16 | G4/16 | A4/32', g: 0.55 }, { i: 'taiko', d: 'X...............', g: 0.6 }], failb: [{ i: 'deep', a: one('b', 64), o: -1, g: 0.9 }, { i: 'piano', m: 'A4/4 G4/4 F4/8 | E4/8 D4/8 | -/32', g: 0.5 }, { i: 'strings', m: 'A3/16 | G3/16 | D3/32', g: 0.45 }],
    },
    vars: {
      plan: { on: 'clock glass motif sub:.7' }, drive: { on: 'clock:.6 pulse kit arp motif:.7 data' }, stealth: { on: 'clock sub glass:.7 radar data:.7 spic:.5' }, sus: { on: 'clock low heart high spic', rise: 1 }, vault: { on: 'clock heart:.6 hold motif arp:.5 sub' },
      loud: { on: 'kickL sn march:.7 bassL ost big braam:.7', prog: 'b', hit: 'braam' }, escape: { on: 'kickL sn march bassL ost horns taiko big:.7', prog: 'b', rise: 1 }, win: { on: 'winb', prog: 'w', bars: 4, next: 'end' }, fail: { on: 'failb', bars: 4, next: 'end' },
    },
  },

  // ================================================================ MIA Infiltration: airport lounge on top, a machine underneath
  mia: {
    bpm: 120, g: 0.9, prog: { a: 'F#m9 F#m9 Dmaj9 E6', b: 'F#m D A E', w: 'Dmaj9 E6 A A' },
    layers: {
      chime: { i: 'chime', m: 'C#5/4 A4/4 F#4/8 | -/16 | D5/4 A4/4 F#4/8 | E5/4 B4/4 G#4/8', g: 0.5, rev: 0.7, del: 0.3 }, pad: { i: 'pad', c: H(16), g: 0.5 }, kick: { i: 'kick', d: 'X...X...X...X...', g: 0.7 }, hat: { i: 'hato', d: '..x...x...x...x.', g: 0.2 }, hat2: { i: 'hat', d: '5353535353535353', g: 0.16 }, roll: { i: 'synbass', a: '.bbb.bbb.bbb.bba', v: '.756.756.756.759', g: 0.6 }, sub: { i: 'sub', a: B(16), g: 0.5 }, arp: { i: 'arp', a: '0.3.1.4.2.3.1.4.', g: 0.26, del: 0.45, pan: -0.25 }, clap: { i: 'clapd', d: '....x.......x...', g: 0.4 }, glass: { i: 'glassy', c: H(32), o: 1, g: 0.25 },
      radar: { i: 'radar', d: one('x', 32), g: 0.35, rev: 0.6 }, low: { i: 'reese', a: B(16), g: 0.45 }, heart: { i: 'heart', d: 'X..7....X..7....', g: 0.8 }, high: { i: 'strings', m: 'C#6/32 D6/32', o: -1, g: 0.32 }, pizz: { i: 'pizz', a: '0..2..1..2..3...', g: 0.42 }, tick: { i: 'tick', d: '7..5..7..5..7.5.', g: 0.28, pan: 0.3 }, belt: { i: 'marimba', a: '0.0.2.0.1.0.2.0.', g: 0.34, pan: 0.2 },
      kickL: { i: 'kick', d: 'X...X...X...X.x.', g: 0.92 }, sn: { i: 'snare', d: '....X.......X..4', g: 0.6 }, bassL: { i: 'synbass', a: 'b.bbB.bbb.bbB.ba', g: 0.78 }, ost: { i: 'spic', a: '0123012301230123', v: '9464746494647464', g: 0.48 }, lead: { i: 'lead', m: 'C#5/4 A4/4 F#4/8 | D5/4 A4/4 F#4/8 | E5/4 C#5/4 A4/8 | E5/4 B4/4 G#4/8', g: 0.46, del: 0.35 }, stab: { i: 'stab', c: 'X..x......x.....', g: 0.5 }, horns: { i: 'horn', m: 'F#4/12 G#4/4 | A4/16 | C#5/12 B4/4 | G#4/16', o: 0, g: 0.65 }, tom: { i: 'taiko', d: 'X.....x.x.......', g: 0.6 }, str: { i: 'strings', c: H(16), g: 0.45 },
      winb: [{ i: 'pad', c: H(16), g: 0.55 }, { i: 'chime', m: 'F#4/4 A4/4 C#5/8 | B4/4 G#4/4 E5/8 | E5/4 C#5/4 A5/8', g: 0.5, rev: 0.7 }, { i: 'kick', d: 'X...X...X...X...', g: 0.55 }, { i: 'sub', a: B(16), g: 0.5 }], failb: [{ i: 'chime', m: 'C#5/8 C5/8 | A4/16 | -/32', g: 0.5 }, { i: 'deep', a: one('b', 64), o: -1, g: 0.8 }, { i: 'strings', m: 'F#3/16 | F3/16 | F#3/32', g: 0.4 }],
    },
    vars: {
      plan: { on: 'chime pad sub hat2:.7 arp' }, fly: { on: 'chime:.7 pad kick:.7 hat roll:.7 arp glass' }, drive: { on: 'chime:.7 pad kick:.8 hat roll clap arp' }, stealth: { on: 'sub belt tick radar chime:.35 glass' }, sus: { on: 'low heart tick high pizz', rise: 1 }, vault: { on: 'sub heart:.6 arp glass radar tick pizz:.6' },
      loud: { on: 'kickL sn hat hat2 bassL ost stab lead:.7', prog: 'b', hit: 'impact' }, escape: { on: 'kickL sn hat bassL ost lead stab tom', prog: 'b', rise: 1 }, plane: { on: 'kickL:.8 sn hat2 bassL:.8 ost horns str tom', prog: 'b', rise: 1 }, win: { on: 'winb', prog: 'w', bars: 4, next: 'end' }, fail: { on: 'failb', bars: 4, next: 'end' },
    },
  },

  // ================================================================ The Big One: an island at night, wood and skin and one guitar
  island: {
    bpm: 96, g: 0.95, prog: { a: 'Em F Em Dm', b: 'Em F G F', w: 'Am9 D9 Gmaj9 E' },
    layers: {
      gtr: { i: 'nylon', m: 'E4/2 F4/2 G4/2 A4/2 B4/4 A4/4 | C5/2 B4/2 A4/4 G4/2 F4/6 | E4/2 F4/2 G4/2 F4/2 E4/8 | D4/4 F4/4 E4/8', g: 0.62, rev: 0.5 }, strum: { i: 'nylon', c: 'x..5..x...5.x...', strum: 0.014, g: 0.42, pan: -0.2 }, bass: { i: 'upright', a: 'b.....b.f.....a.', g: 0.7 }, conga: [{ i: 'conga', d: 'x..5x.6.x..5x.66', g: 0.42, pan: 0.25 }, { i: 'slap', d: '....x.......x...', g: 0.3, pan: 0.3 }, { i: 'shaker', d: '6464646464646464', g: 0.16 }],
      surf: { i: 'pad', c: H(16), g: 0.42 }, drone: { i: 'sub', a: B(16), g: 0.5 }, mar: { i: 'marimba', a: '0..1..2...1..0..', g: 0.36, pan: -0.3 }, soft: { i: 'taiko', d: 'x.........5.....', g: 0.32, rev: 0.6 }, rat: { i: 'shaker', d: '....6.......64..', g: 0.25 }, low: { i: 'reese', a: B(16), g: 0.42 }, heart: { i: 'heart', d: 'X..7....X..7....', g: 0.85 }, high: { i: 'strings', m: 'B5/32 C6/32', o: -1, g: 0.34 }, choir: { i: 'choir', c: H(16), g: 0.36 }, pick: { i: 'nylon', a: '0.1.2.1.0.1.2.1.', o: 1, g: 0.36 },
      taiko: { i: 'taiko', d: 'X..x..X.x.X..xxx', g: 0.85 }, tak: [{ i: 'conga', d: 'x.xxx.x.x.xxx.xx', g: 0.48, pan: 0.3 }, { i: 'slap', d: '..x...x...x..x..', g: 0.42, pan: -0.3 }], kick: { i: 'kick', d: 'X.....X...X.....', g: 0.8 }, bassL: { i: 'ebass', a: 'b.bb..b.b.bb..aB', g: 0.75 }, ost: { i: 'spic', a: '0121012101210121', v: '9464746494647464', g: 0.5 }, big: { i: 'brass', m: 'E3/2 F3/2 G3/4 B3/8 | C4/4 A3/4 F3/8 | G3/2 A3/2 B3/4 D4/8 | C4/4 A3/4 F3/8', g: 0.62 }, fast: { i: 'nylon', m: 'E5/1 F5/1 G5/1 F5/1 E5/2 B4/2 E5/1 F5/1 G5/1 F5/1 E5/2 B4/2 | F5/1 E5/1 F5/1 A5/1 F5/2 C5/2 F5/1 E5/1 F5/1 A5/1 F5/2 C5/2 | G5/1 F5/1 G5/1 B5/1 G5/2 D5/2 G5/1 F5/1 G5/1 B5/1 G5/2 D5/2 | F5/1 E5/1 F5/1 A5/1 F5/2 C5/2 A4/2 C5/2 F5/4', g: 0.42, pan: 0.15 }, sn: { i: 'march', d: '....X.......X.55', g: 0.5 },
      winb: [{ i: 'nylon', c: 'x..5..x...5.x...', strum: 0.014, g: 0.5 }, { i: 'upright', a: 'b.....f.b.....f.', g: 0.65 }, { i: 'conga', d: 'x..5x.6.x..5x.66', g: 0.35 }, { i: 'nylon', m: 'E5/4 C5/4 B4/8 | F#5/4 E5/4 C5/8 | B4/4 D5/4 F#5/8 | E5/4 B4/4 G#4/8', g: 0.55 }], failb: [{ i: 'nylon', m: 'E4/4 D4/4 C4/8 | B3/16 | -/32', g: 0.6 }, { i: 'choir', m: 'E3/16 | F3/16 | E3/32', g: 0.5 }, { i: 'taiko', d: one('X', 32), g: 0.7 }],
    },
    vars: {
      plan: { on: 'gtr strum:.7 bass conga:.7' }, drive: { on: 'gtr strum bass conga surf' }, sea: { on: 'surf drone gtr:.7 soft pick:.6' }, stealth: { on: 'drone mar soft rat gtr:.35' }, sus: { on: 'low heart rat high mar:.6 soft', rise: 1 }, vault: { on: 'drone choir pick heart:.6 rat' },
      loud: { on: 'taiko tak kick bassL ost big sn', prog: 'b', hit: 'impact' }, escape: { on: 'taiko tak kick bassL ost:.8 fast big:.7 sn', prog: 'b', rise: 1 }, win: { on: 'winb', prog: 'w', bars: 4, next: 'end' }, fail: { on: 'failb', bars: 4, next: 'end' },
    },
  },

  // ================================================================ Voss's bunker: seven beats where you expect eight, and a lot of steel
  bunker: {
    bpm: 118, steps: 14, beat: 2, g: 0.92, prog: { a: 'Bm Gmaj7 Em F#7b9', b: 'Bm G A F#', w: 'Gmaj9 A6 B B' },
    layers: {
      anvil: { i: 'anvil', d: 'x.............|5.......4.....', g: 0.32, rev: 0.7 }, drone: [{ i: 'reese', a: B(14), g: 0.42 }, { i: 'sub', a: B(14), g: 0.4 }], steam: { i: 'brush', d: '....6.....6.4.', g: 0.3, pan: 0.4 }, pulse: { i: 'synbass', a: 'b.b.b.b.b.b.b.', v: '9.5.7.5.8.5.6.', g: 0.5 }, motif: { i: 'piano', m: 'B3/4 F#4/4 D4/6 | -/4 C#4/4 D4/6 | B3/4 G4/4 E4/6 | F#4/8 A#3/6', g: 0.55, rev: 0.6 }, kit: [{ i: 'kick', d: 'X.......x.....', g: 0.65 }, { i: 'rim', d: '....x.......x.', g: 0.35 }, { i: 'hat', d: '6.4.6.4.6.4.4.', g: 0.2 }], pad: { i: 'pad', c: H(14), g: 0.42 },
      drip: { i: 'blip', a: '3.......1.....|......4.......|..2...........|........3.....', g: 0.2, del: 0.6, rev: 0.7 }, heart: { i: 'heart', d: 'X..7....X..7..', g: 0.85 }, high: { i: 'strings', m: 'F#5/28 G5/28', g: 0.32 }, spic: { i: 'spic', a: 'b.b.0.b.b.1.0.', o: 1, g: 0.42 }, choir: { i: 'choir', c: H(14), g: 0.36 }, dataL: { i: 'data', d: '..........4...', every: 2, g: 0.18, pan: -0.4 },
      kickL: { i: 'kick', d: 'X..x....X...x.', g: 0.9 }, sn: { i: 'gated', d: '....X.....X..4', g: 0.55 }, anvL: { i: 'anvil', d: 'X.......x.....', g: 0.36 }, bassL: { i: 'synbass', a: 'bb.bb.b.bb.baB', g: 0.78 }, ost: { i: 'spic', a: '01210121012121', v: '94647464946474', g: 0.5 }, big: { i: 'brass', m: 'B2/4 F#3/4 D3/6 | G3/4 D3/4 B2/6 | A3/4 E3/4 C#3/6 | F#3/8 A#3/6', g: 0.65 }, stab: { i: 'stab', c: 'X.......x.....', g: 0.5 }, taiko: { i: 'taiko', d: 'X...x...X..x.x', g: 0.7 }, horns: { i: 'horn', m: 'D4/14 | D4/8 B3/6 | C#4/14 | C#4/8 E4/6', g: 0.55 },
      winb: [{ i: 'pad', c: H(14), g: 0.5 }, { i: 'horn', m: 'B3/8 D4/6 | C#4/8 E4/6 | D#4/28', g: 0.6 }, { i: 'piano', a: '0.1.2.3.......', g: 0.45 }, { i: 'taiko', d: 'X.............', g: 0.6 }], failb: [{ i: 'deep', a: one('b', 56), o: -1, g: 0.9 }, { i: 'anvil', d: one('x', 28), g: 0.4 }, { i: 'strings', m: 'D3/14 | C#3/14 | B2/28', g: 0.5 }],
    },
    vars: {
      plan: { on: 'motif pad pulse:.6 anvil:.7' }, drive: { on: 'motif:.8 kit pulse pad anvil' }, stealth: { on: 'drone anvil:.8 steam drip dataL' }, sus: { on: 'drone heart high spic steam', rise: 1 }, vault: { on: 'drone:.7 choir motif:.8 heart:.6 drip' },
      loud: { on: 'kickL sn anvL bassL ost big stab', prog: 'b', hit: 'braam' }, escape: { on: 'kickL sn anvL bassL ost taiko horns stab', prog: 'b', rise: 1 }, win: { on: 'winb', prog: 'w', bars: 4, next: 'end' }, fail: { on: 'failb', bars: 4, next: 'end' },
    },
  },

  // ================================================================ the AI Takedown: something that has read about music
  ai: {
    bpm: 128, g: 0.88, prog: { a: 'C#m9 Amaj7 E B6', b: 'C#m A F#m G#', w: 'Amaj9 B6 C# C#' },
    layers: {
      arp: { i: 'arp', a: '0.2.4.1.3.5.2.4.', g: 0.32, del: 0.4, pan: -0.2 }, arp2: { i: 'blip', a: '4..2..5..3..4.6.', g: 0.28, del: 0.45, pan: 0.35 }, data: { i: 'data', d: '......6.......5.', g: 0.2, pan: 0.45 }, choir: { i: 'choir', c: H(16), g: 0.45 }, sub: { i: 'sub', a: 'b---..b-..b-..b-', g: 0.6 }, kit: [{ i: 'kick', d: 'X...X...X...X...', g: 0.62 }, { i: 'clapd', d: '....x.......x...', g: 0.34 }, { i: 'hat', d: '..6...6...6..36.', g: 0.24 }], glass: { i: 'glassy', c: H(32), o: 1, g: 0.3 },
      voice: { i: 'lead', m: 'G#4/2 -/2 G#4/2 -/2 E5/2 -/2 D#5/4 | C#5/2 -/2 C#5/2 -/10 | B4/2 -/2 B4/2 -/2 G#4/2 -/2 E4/4 | F#4/2 -/2 D#5/12', g: 0.36, del: 0.4 }, low: { i: 'reese', a: B(16), g: 0.45 }, heart: { i: 'heart', d: 'X..7....X..7....', g: 0.8 }, high: { i: 'strings', m: 'G#5/32 A5/32', g: 0.3 }, tick: { i: 'tick', d: '7.5.7.557.5.7.55', g: 0.24, pan: 0.3 },
      kickL: { i: 'kick', d: 'X...X...X.x.X..x', g: 0.92 }, sn: { i: 'gated', d: '....X.......X...', g: 0.5 }, bassL: { i: 'synbass', a: 'bbBb.bbBb.bbBbab', g: 0.78 }, ost: { i: 'spic', a: '0213021302130213', v: '9464746494647464', g: 0.46 }, stab: { i: 'stab', c: 'X..X..X.........', g: 0.5 }, lead: { i: 'lead', m: 'C#5/2 G#4/2 C#5/2 E5/2 D#5/4 C#5/4 | C#5/2 A4/2 C#5/2 E5/2 A5/8 | F#5/2 C#5/2 F#5/2 A5/2 G#5/4 F#5/4 | D#5/4 C5/4 G#4/8', g: 0.44, del: 0.3 }, hatL: { i: 'hat', d: '8353835383538353', g: 0.24 }, glitch: { i: 'data', d: 'x..x....x...x.x.', every: 2, on: 1, g: 0.24 },
      winb: [{ i: 'glassy', c: H(16), g: 0.45 }, { i: 'piano', m: 'E4/4 G#4/4 C#5/8 | D#5/8 B4/8 | F4/4 G#4/4 C#5/8', g: 0.5 }, { i: 'sub', a: B(16), g: 0.45 }], failb: [{ i: 'data', d: 'x.x.x.x.........................................................', g: 0.4 }, { i: 'choir', m: 'C#4/16 | C4/16 | C#4/32', g: 0.5 }, { i: 'deep', a: one('b', 64), o: -1, g: 0.8 }],
    },
    vars: {
      plan: { on: 'arp:.8 choir:.7 sub:.7 data' }, drive: { on: 'arp arp2 sub kit choir:.5 data' }, talk: { on: 'choir glass voice data:.6' }, stealth: { on: 'arp:.5 arp2 low:.7 data tick:.7' }, sus: { on: 'low heart tick high arp2:.6 glitch', rise: 1 }, vault: { on: 'choir voice heart:.6 arp2 sub' },
      loud: { on: 'kickL sn hatL bassL ost stab arp:.7 glitch', prog: 'b', hit: 'impact' }, escape: { on: 'kickL sn hatL bassL ost lead stab glitch choir:.6', prog: 'b', rise: 1 }, win: { on: 'winb', prog: 'w', bars: 4, next: 'end' }, fail: { on: 'failb', bars: 4, next: 'end' },
    },
  },

  // ================================================================ End of the Road: an old gunslinger tune for somebody's last job
  road: {
    bpm: 90, g: 0.95, prog: { a: 'Gm Eb Cm D7', b: 'Gm F Eb D', w: 'Ebmaj9 F6 G G' },
    layers: {
      twang: { i: 'twang', m: 'G4/6 Bb4/2 A4/4 G4/4 | Eb4/12 F4/4 | G4/6 C5/2 Bb4/4 G4/4 | F#4/16', g: 0.72, rev: 0.6 }, strum: { i: 'nylon', c: 'x.....5.x...5...', strum: 0.02, g: 0.42, pan: -0.25 }, bass: { i: 'upright', a: 'b.......f...a...', g: 0.7 }, brush: [{ i: 'brush', d: '....x.......x..4', g: 0.35 }, { i: 'kick', d: 'x.......x.......', g: 0.45 }], toll: { i: 'toll', m: 'G3/64', g: 0.45, rev: 0.7 }, whis: { i: 'flute', m: 'D5/6 G5/2 F5/8 | G5/4 Eb5/4 Bb4/8 | C5/6 Eb5/2 D5/8 | A4/8 F#4/8', g: 0.36, rev: 0.9 }, str: { i: 'strings', c: H(16), g: 0.45 },
      drone: [{ i: 'sub', a: B(16), g: 0.5 }, { i: 'horn', a: B(16), o: 1, g: 0.25 }], rat: { i: 'shaker', d: '........6.44....', g: 0.3, rev: 0.5 }, pick: { i: 'muted', a: '0...1...2...1...', o: 0, g: 0.45, rev: 0.5 }, heart: { i: 'heart', d: 'X..7....X..7....', g: 0.85 }, high: { i: 'strings', m: 'D6/32 Eb6/32', o: -1, g: 0.32 }, low: { i: 'reese', a: B(16), g: 0.4 }, choir: { i: 'choir', c: H(16), g: 0.42 },
      gallop: { i: 'tom', d: 'x.xxx.xxx.xxx.xx', g: 0.45 }, kickL: { i: 'kick', d: 'X..x..X.X..x..X.', g: 0.85 }, sn: { i: 'march', d: '..x...x...x...xx', g: 0.5 }, crack: { i: 'snare', d: '....X.......X...', g: 0.5 }, bassL: { i: 'ebass', a: 'b.bbb.bbb.bbb.ba', g: 0.75 }, chug: { i: 'muted', a: 'b.bbb.bbb.bbb.bb', o: 1, g: 0.5, pan: 0.3 }, big: { i: 'horn', m: 'G4/6 Bb4/2 A4/4 G4/4 | F4/8 C4/8 | Eb4/6 G4/2 F4/4 Eb4/4 | D4/8 F#4/8', g: 0.8 }, brass: { i: 'brass', m: 'G2/16 | F2/16 | Eb2/16 | D2/16', o: 1, g: 0.5 }, ost: { i: 'spic', a: '0.12101.0.12101.', v: '9.64746.9.64746.', g: 0.46 }, twL: { i: 'twang', m: 'D5/4 -/12 | C5/4 -/12 | Bb4/4 -/12 | A4/4 -/12', g: 0.55 },
      winb: [{ i: 'nylon', c: 'x.....5.x...5...', strum: 0.02, g: 0.5 }, { i: 'twang', m: 'G4/6 Bb4/2 D5/8 | C5/6 A4/2 F4/8 | B4/32', g: 0.7 }, { i: 'strings', c: H(16), g: 0.5 }, { i: 'flute', m: '-/16 | -/16 | D5/6 G5/2 B5/8 | G5/16', g: 0.36 }], failb: [{ i: 'twang', m: 'G4/8 F#4/8 | Eb4/8 D4/8 | G3/32', g: 0.75 }, { i: 'toll', m: 'G3/64', g: 0.6 }, { i: 'strings', m: 'G3/16 | Eb3/16 | D3/32', g: 0.45 }],
    },
    vars: {
      plan: { on: 'twang strum bass brush' }, drive: { on: 'twang:.8 strum bass brush whis str:.6' }, stealth: { on: 'drone pick rat toll twang:.3' }, sus: { on: 'low heart pick high rat', rise: 1 }, vault: { on: 'choir drone heart:.6 pick whis:.7 toll:.6' }, sad: { on: 'str strum:.6 whis bass:.6' },
      loud: { on: 'gallop kickL sn crack bassL chug big ost', prog: 'b', hit: 'toll' }, escape: { on: 'gallop kickL sn crack bassL chug big brass ost twL', prog: 'b', rise: 1 }, win: { on: 'winb', prog: 'w', bars: 4, next: 'end' }, fail: { on: 'failb', bars: 4, next: 'end' },
    },
  },
};

// ================================================================ Ironveil: somebody is typing. The tick that runs through all of it is two letters of Morse code, I and K, long before you're told whose
SCORES.ironveil = {
  bpm: 116, g: 0.9, prog: { a: 'Bm G Em F#', b: 'Bm A G F#', t: 'Gmaj9 A Bm Bm', w: 'Gmaj9 A B B' },
  layers: {
    morse: { i: 'blip', m: 'F#5/1 -/1 F#5/1 -/3 F#5/3 -/1 F#5/1 -/1 F#5/3 -/1', g: 0.3, del: 0.35, pan: 0.3 }, keys: { i: 'tick', d: '7.6.66.7..5.66.6', g: 0.3, pan: -0.35 }, bell: { i: 'glassy', m: 'B4/6 F#5/2 D5/8 | -/16 | B4/6 G5/2 F#5/8 | -/16', g: 0.42, rev: 0.7 }, pad: { i: 'pad', c: H(16), g: 0.42 }, sub: { i: 'sub', a: 'b-----..b---..a-', g: 0.6 }, drone: [{ i: 'sub', a: B(16), g: 0.5 }, { i: 'reese', a: B(16), g: 0.22 }],
    wind: { i: 'choir', c: H(32), o: 1, g: 0.32, rev: 0.8 }, rotor: { i: 'tom', d: 'x.4.x.4.x.4.x.4.', g: 0.3 }, fly: { i: 'spic', a: '0.2.1.2.0.2.1.3.', v: '9.6.7.6.9.6.7.6.', g: 0.4 }, air: { i: 'horn', m: 'B3/12 D4/4 | D4/16 | E4/12 G4/4 | F#4/16', g: 0.6, rev: 0.5 }, str: { i: 'strings', c: H(16), g: 0.42 },
    heart: { i: 'heart', d: 'X..7....X..7....', g: 0.85 }, high: { i: 'strings', m: 'F#6/32 G6/32', o: -1, g: 0.3 }, low: { i: 'reese', a: B(16), g: 0.45 }, ping: { i: 'glassy', m: 'F#6/2 -/30', g: 0.4, del: 0.5 },
    kickL: { i: 'kick', d: 'X..x..X...x.X...', g: 0.92 }, sn: { i: 'snare', d: '....X.......X..3', g: 0.55 }, march: { i: 'march', d: '..5.x.5...5.x.55', g: 0.36 }, bassL: { i: 'synbass', a: 'b.bbB.bbb.bbB.ab', g: 0.76 }, ost: { i: 'spic', a: '0120312001203120', v: '9647964796479647', g: 0.48 }, brass: { i: 'brass', m: 'B2/6 -/2 B2/2 -/6 | A2/6 -/2 A2/2 -/6 | G2/6 -/2 G2/2 -/6 | F#2/6 -/2 A#2/8', o: 1, g: 0.55 }, theme: { i: 'horn', m: 'B4/6 F#4/2 D5/8 | C#5/6 A4/2 E4/8 | B4/6 G4/2 D5/8 | C#5/8 A#4/8', g: 0.8 }, hatL: { i: 'hat', d: '8353835383538353', g: 0.2 }, taiko: { i: 'taiko', d: 'X.....x.X...x...', g: 0.55 }, stab: { i: 'braam', c: 'X'.padEnd(64, '.'), g: 0.5 },
    piano: { i: 'piano', m: 'B4/6 F#5/2 D5/8 | C#5/12 E5/4 | D5/6 F#5/2 B4/8 | -/16', g: 0.5, rev: 0.6 }, veil: { i: 'choir', m: 'D5/16 | E5/16 | F#5/32', g: 0.4, rev: 0.8 },
    winb: [{ i: 'piano', m: 'B4/6 F#5/2 D5/8 | C#5/8 E5/8 | D#5/6 F#5/2 B5/8 | F#5/16', g: 0.55 }, { i: 'horn', m: 'B3/16 | C#4/16 | D#4/32', g: 0.6 }, { i: 'strings', c: H(16), g: 0.5 }, { i: 'blip', m: '-/16 | -/16 | -/16 | F#5/1 -/1 F#5/1 -/3 F#5/3 -/1 F#5/1 -/1 F#5/3 -/1', g: 0.3 }], failb: [{ i: 'toll', m: 'B2/64', g: 0.6 }, { i: 'horn', m: 'B3/16 | A3/16 | F#3/32', g: 0.55 }, { i: 'strings', m: 'B3/16 | G3/16 | F#3/32', g: 0.45 }],
  },
  vars: {
    plan: { on: 'morse keys bell pad:.8 sub:.7' }, fly: { on: 'fly air str rotor sub morse:.6' }, hunt: { on: 'drone ping fly:.5 morse wind:.7 keys:.6' }, sus: { on: 'low heart high ping keys', rise: 1 }, vault: { on: 'veil piano pad drone:.6 morse' },
    loud: { on: 'kickL sn hatL bassL ost brass morse:.6 march', prog: 'b', hit: 'impact' }, escape: { on: 'kickL sn hatL bassL ost brass theme taiko stab march:.7', prog: 'b', rise: 1 }, win: { on: 'winb', prog: 'w', bars: 4, next: 'end' }, fail: { on: 'failb', bars: 4, next: 'end' },
  },
};
SCORES.ironveil.vars.vault.prog = 't';

// ================================================================ Margin Call: a tune that keeps losing value. Six notes, each a little cheaper than the last (F E D C# C B): the
// stock ticker. The office plays it on a marimba, the raid on strings, and when the lift lets go it simply falls. Jeffery's own tune (A F E D) is the one on the piano
SCORES.margin = {
  bpm: 126, g: 0.9, swing: 0, prog: { a: 'Dm9 Bbmaj7 Gm9 A7', b: 'Dm Bb Gm A', c: 'Dm Dm/C Bb A', d: 'Dm C#dim Cm B', n: 'Dm Ebmaj7 Dm Bdim', f: 'Dm9 Fmaj9 Bbmaj9 C6', w: 'Bbmaj9 C6 D D' },
  layers: {
    // the office: everything is fine
    mar: { i: 'marimba', a: '0.2.1.3.0.2.4.1.', g: 0.46, pan: -0.25 }, upr: { i: 'upright', a: 'b.....b.f...a...', g: 0.66 }, brush: [{ i: 'brush', d: '4.5.x.5.4.5.x.54', g: 0.32 }, { i: 'ride', d: '5...4.5.5...4.5.', g: 0.18 }], vib: { i: 'vibes', m: 'A4/6 F4/2 E4/8 | D4/12 F4/4 | G4/6 F4/2 D4/8 | E4/16', g: 0.42, rev: 0.4 }, rho: { i: 'rhodes', c: 'x-----..5---....', g: 0.36, pan: 0.2 },
    // the ticker, all the way through
    tick: { i: 'tick', d: '7.5.7.557.5.7.55', g: 0.26, pan: 0.35 }, fallM: { i: 'marimba', m: 'F5/2 E5/2 D5/2 C#5/2 C5/2 B4/6', o: 0, g: 0.36, every: 2, on: 1, del: 0.35 }, fallS: { i: 'pizz', m: 'F5/2 E5/2 D5/2 C#5/2 C5/2 B4/2 A#4/2 A4/2', g: 0.5, every: 2, on: 1 },
    drone: [{ i: 'sub', a: B(16), g: 0.52 }, { i: 'reese', a: B(16), g: 0.2 }], heart: { i: 'heart', d: 'X..7....X..7....', g: 0.85 }, high: { i: 'strings', m: 'A6/32 Bb6/32', o: -1, g: 0.3 }, low: { i: 'reese', a: B(16), g: 0.42 }, pad: { i: 'pad', c: H(16), g: 0.42 }, str: { i: 'strings', c: H(16), g: 0.44 }, choir: { i: 'choir', c: H(16), o: 1, g: 0.34, rev: 0.7 },
    // the raid, the floor, the lift, the road
    kickL: { i: 'kick', d: 'X..x..X...X..x..', g: 0.9 }, kick4: { i: 'kick', d: 'X...X...X...X..x', g: 0.92 }, sn: { i: 'snare', d: '....X..3....X.35', g: 0.55 }, clap: { i: 'clapd', d: '....X.......X...', g: 0.36 }, hatL: { i: 'hat', d: '8353835383538355', g: 0.22 }, ride: { i: 'ride', d: 'x...5.x.x...5.x.', g: 0.2 }, taiko: { i: 'taiko', d: 'X..x..X..x..X.x.', g: 0.55 }, march: { i: 'march', d: '..5.x.5...5.x.55', g: 0.34 }, tom: { i: 'tom', d: 'x..x..x.........', every: 2, on: 1, g: 0.42 },
    bassL: { i: 'synbass', a: 'b.bB.bb.b.bB.ba.', g: 0.78 }, bassR: { i: 'ebass', a: 'bbBbb.bBbbBbb.ab', g: 0.76 }, bassU: { i: 'upright', a: 'b..b..b.b..b..a.', g: 0.74 }, ost: { i: 'spic', a: '0120312043120321', v: '9647964796479647', g: 0.5 }, ostH: { i: 'spic', a: '4.3.2.3.4.3.2.1.', o: 1, v: '9.6.7.6.9.6.7.6.', g: 0.32, pan: 0.3 }, chop: { i: 'stab', c: 'X..X..X...X.....', g: 0.44 }, muted: { i: 'muted', a: '0.0.2.0.3.0.2.1.', o: 1, g: 0.4, pan: -0.35 },
    theme: { i: 'horn', m: 'A4/6 F4/2 E4/8 | D4/6 F4/2 A4/8 | Bb4/6 G4/2 F4/8 | E4/8 C#4/8', g: 0.8 }, brass: { i: 'brass', m: 'D3/3 D3/3 D3/2 -/8 | Bb2/3 Bb2/3 Bb2/2 -/8 | G2/3 G2/3 G2/2 -/8 | A2/3 A2/3 A2/2 C#3/8', o: 1, g: 0.56 }, fallB: { i: 'brass', m: '-/16 | -/16 | -/16 | F4/2 E4/2 D4/2 C#4/2 C4/2 B3/2 Bb3/2 A3/2', g: 0.6 }, stab: { i: 'braam', c: 'X'.padEnd(64, '.'), g: 0.48 }, lead: { i: 'lead', m: 'D5/3 F5/3 A5/2 G5/4 F5/4 | D5/3 F5/3 Bb5/2 A5/8 | G5/3 Bb5/3 D6/2 C6/4 Bb5/4 | A5/8 C#6/8', g: 0.36, del: 0.3 },
    // down the outside: wide, high up, wind
    wind: { i: 'choir', c: H(32), o: 1, g: 0.32, rev: 0.9 }, rotor: { i: 'tom', d: 'x.4.x.4.x.4.x.4.', g: 0.3 }, themeD: { i: 'horn', m: 'A4/6 F4/2 D4/8 | G4/6 E4/2 C#5/8 | G4/6 Eb4/2 C5/8 | F#4/8 D#4/8', g: 0.78 }, creak: { i: 'glassy', m: 'D6/2 -/14 | -/16 | C#6/2 -/14 | -/16', g: 0.3, del: 0.5, rev: 0.7 },
    // the fall: down the whole scale and out of the bottom of it
    dive: [{ i: 'strings', m: 'D6/2 C#6/2 C6/2 B5/2 Bb5/2 A5/2 G#5/2 G5/2 | F#5/2 F5/2 E5/2 Eb5/2 D5/2 C#5/2 C5/2 B4/2 | Bb4/2 A4/2 G#4/2 G4/2 F#4/2 F4/2 E4/2 Eb4/2 | Eb4/16', g: 0.62 }, { i: 'horn', m: 'D5/4 C5/4 Bb4/4 G#4/4 | F#4/4 E4/4 D4/4 C4/4 | Bb3/4 G#3/4 F#3/4 E3/4 | B2/16', g: 0.7 }], roll: { i: 'taiko', d: 'X.x.x.x.X.x.x.x.X.x.xxx.X.xxxxxxXxxxxxxxXxxxxxxxXXXXXXXXXXXXXXXX', g: 0.6 },
    // his tune, the way it is when nobody's chasing him; the beach; the swamp; the room
    piano: { i: 'piano', m: 'A4/6 F4/2 E4/8 | F4/4 G4/4 A4/8 | D5/6 C5/2 A4/8 | G4/12 E4/4', g: 0.54, rev: 0.6 }, cel: { i: 'nylon', a: 'b.1.2.3.2.1.2.1.', g: 0.36, rev: 0.5 }, air: { i: 'horn', m: 'D4/12 F4/4 | A4/16 | Bb4/12 A4/4 | G4/16', g: 0.52, rev: 0.6 }, fly: { i: 'spic', a: '0.2.1.2.0.2.1.3.', v: '9.6.7.6.9.6.7.6.', g: 0.36 }, low2: { i: 'toll', m: 'D3/64', g: 0.5, rev: 0.8 }, bell: { i: 'glassy', m: 'A5/6 F5/2 E5/8 | -/16 | D5/6 F5/2 A5/8 | -/16', g: 0.34, rev: 0.8 }, half: { i: 'strings', m: 'A4/32 | G#4/32', g: 0.34 },
    winb: [{ i: 'piano', m: 'A4/6 F4/2 D5/8 | E5/8 C5/8 | F#5/6 D5/2 A5/8 | F#5/16', g: 0.56 }, { i: 'horn', m: 'D4/16 | E4/16 | F#4/32', g: 0.6 }, { i: 'strings', c: H(16), g: 0.5 }, { i: 'marimba', m: '-/16 | -/16 | -/16 | D5/2 F#5/2 A5/2 D6/10', g: 0.4 }], failb: [{ i: 'marimba', m: 'F5/4 E5/4 D5/4 C#5/4 | C5/4 B4/4 Bb4/4 A4/4 | G#4/32', g: 0.5 }, { i: 'toll', m: 'D3/64', g: 0.6 }, { i: 'strings', m: 'D4/16 | Bb3/16 | A3/32', g: 0.45 }],
  },
  vars: {
    office: { on: 'mar upr brush vib rho:.8 tick:.5' }, empty: { on: 'drone tick heart:.5 half fallM', prog: 'n' },
    raid: { on: 'kickL sn hatL bassU ost brass tick fallS:.7', prog: 'b', hit: 'impact' }, raid2: { on: 'kickL sn hatL bassL ost brass ostH taiko:.7 fallS:.7', prog: 'b' },
    floor: { on: 'kick4 clap hatL bassL ost muted tick fallS chop:.7', prog: 'c', hit: 'impact' }, floor2: { on: 'kick4 sn hatL bassL ost theme chop tom ride fallB', prog: 'c', rise: 1 },
    lift: { on: 'rotor wind low ost:.7 creak tick heart:.6', prog: 'd', hit: 'braam' }, lift2: { on: 'rotor kickL taiko wind:.7 ost ostH bassL:.8 themeD:.9 creak:.6', prog: 'd', rise: 1 }, stuck: { on: 'low heart high tick creak', prog: 'n' }, fall: { on: 'dive roll wind stab', prog: 'd', bars: 4, next: 'stuck' },
    chase: { on: 'kickL sn hatL bassR ost muted theme:.85 brass:.7', prog: 'b', hit: 'impact' }, chase2: { on: 'kick4 sn hatL bassR ost theme brass lead taiko fallB march:.6', prog: 'b', rise: 1 },
    beach: { on: 'pad drone:.7 cel tick:.5 half:.6', prog: 'n' }, fly: { on: 'fly air str cel wind:.6 rotor:.5 upr:.5', prog: 'f' }, sign: { on: 'piano str:.8 choir:.6', prog: 'f' },
    dark: { on: 'drone tick:.8 creak:.8', prog: 'n' }, hollow: { on: 'cel pad piano bell:.7 upr:.5', prog: 'f' }, news: { on: 'low tick high fallM pad:.6', prog: 'n' }, sum: { on: 'low heart half tick low2', prog: 'n', hit: 'toll' }, end: { on: 'piano str cel choir:.7 bell:.6', prog: 'f' },
    win: { on: 'winb', prog: 'w', bars: 4, next: 'end' }, fail: { on: 'failb', bars: 4, next: 'end' },
  },
};

// ================================================================ Cold Storage: an ice cream truck, a freezer. The tune on the truck is in all of it, somewhere
SCORES.cold = {
  bpm: 138, g: 0.9, swing: 0, prog: { a: 'Am F C G', b: 'Am Am F E7', h: 'C Am F G', f: 'Am Bbmaj7 Am E7', s: 'Fmaj9 G6 Am9 Cmaj7', d: 'Am Fmaj7 Dm E7', w: 'F G C C' },
  layers: {
    // the truck
    box: { i: 'bells', m: 'G5/2 E5/2 G5/2 C6/2 A5/4 G5/4 | E5/2 D5/2 E5/2 G5/2 A5/8 | A5/2 F5/2 A5/2 C6/2 A5/4 F5/4 | D5/2 E5/2 D5/2 B4/2 G4/8', g: 0.42, rev: 0.35 }, boxA: { i: 'bells', m: 'E5/2 C5/2 E5/2 A5/2 G5/4 E5/4 | F5/2 C5/2 F5/2 A5/2 G5/4 F5/4 | G5/2 E5/2 G5/2 C6/2 A5/4 G5/4 | D5/2 B4/2 D5/2 G5/2 F5/4 D5/4', g: 0.36, pan: 0.25, rev: 0.3 }, boxS: { i: 'bells', m: 'E5/4 C5/4 E5/4 A5/4 | G5/8 E5/8 | C5/4 A4/4 C5/4 F5/4 | E5/16', g: 0.34, rev: 0.7, del: 0.3 },
    oom: { i: 'upright', a: 'b...f...b...f.a.', g: 0.66 }, pah: { i: 'nylon', c: '..x...x...x...x.', g: 0.36, pan: -0.25 }, brush: [{ i: 'brush', d: '5.4.7.4.5.4.7.44', g: 0.32 }, { i: 'rim', d: '......5.......5.', g: 0.24 }], glo: { i: 'marimba', a: '4.3.2.3.4.3.2.1.', g: 0.32, pan: 0.3 },
    // the hall
    kick: { i: 'kick', d: 'X..x..X...X..x..', g: 0.9 }, kick4: { i: 'kick', d: 'X...X...X...X.x.', g: 0.92 }, sn: { i: 'snare', d: '....X..4....X..5', g: 0.55 }, clap: { i: 'clapd', d: '....X.......X...', g: 0.36 }, hat: { i: 'hat', d: '8.5.8.538.5.8.55', g: 0.24 }, hatF: { i: 'hat', d: '8353835383538355', g: 0.22 }, march: { i: 'march', d: 'x.55x.5.x.55x555', g: 0.34 }, taiko: { i: 'taiko', d: 'X..x..X...x.X...', g: 0.55 }, anv: { i: 'anvil', d: '....5.......x...', g: 0.2, rev: 0.5 },
    bass: { i: 'ebass', a: 'b.bB.b.bb.bB.ba.', g: 0.78 }, bassS: { i: 'synbass', a: 'bbBbbbBbbbBbbbBa', g: 0.7 }, ost: { i: 'spic', a: '0.1.2.1.0.1.2.4.', v: '9.6.7.6.9.6.7.8.', g: 0.5 }, ostF: { i: 'spic', a: '0121012101210243', v: '9647964796479678', g: 0.5, pan: 0.15 }, piz: { i: 'pizz', a: '0..2..1.0..3..2.', o: 1, g: 0.42, pan: -0.3 }, stab: { i: 'stab', c: 'X.....X.......x.', g: 0.42 }, chop: { i: 'muted', c: '..x..x....x..x..', g: 0.36, pan: 0.3 },
    theme: { i: 'brass', m: 'A4/2 C5/2 E5/4 D5/2 C5/2 A4/4 | A4/2 C5/2 F5/4 E5/2 C5/2 A4/4 | G4/2 C5/2 E5/4 G5/4 E5/4 | D5/6 B4/2 G4/8', g: 0.6 }, horn: { i: 'horn', m: 'A4/8 E4/8 | C5/12 A4/4 | G4/8 E4/8 | B4/8 D5/8', g: 0.66 }, hornB: { i: 'horn', m: 'A3/6 C4/2 E4/8 | D4/6 C4/2 A3/8 | A3/6 C4/2 F4/8 | E4/8 G#4/8', g: 0.72 }, lead: { i: 'lead', m: 'E5/6 D5/2 C5/8 | F5/6 E5/2 C5/8 | G5/6 E5/2 C5/8 | D5/12 B4/4', g: 0.36, del: 0.3 },
    hornH: { i: 'horn', m: 'G4/8 E4/8 | A4/8 E4/8 | A4/8 C5/8 | B4/8 D5/8', g: 0.66 },
    // minus forty
    ice: { i: 'glassy', m: 'E6/2 -/6 C6/2 -/6 | D6/2 -/14 | E6/2 -/6 A5/2 -/6 | B5/2 -/14', g: 0.36, rev: 0.8, del: 0.5 }, cold: { i: 'strings', m: 'E6/16 | F6/16 | E6/16 | D6/16', g: 0.26 }, low: { i: 'reese', a: B(16), g: 0.42 }, sub: { i: 'sub', a: B(16), g: 0.5 }, heart: { i: 'heart', d: 'X..7....X..7....', g: 0.85 }, tick: { i: 'tick', d: '7...5...7...5...', g: 0.3, pan: 0.3 }, shiv: { i: 'spic', a: '0000000000000000', o: 1, v: '4343434343434343', g: 0.32, pan: -0.2 },
    // Holt, who has all day
    walk: { i: 'upright', a: 'b...1...2...a...', g: 0.72 }, vib: { i: 'vibes', m: 'A4/8 C5/8 | E5/16 | F4/8 A4/8 | G#4/16', g: 0.4, rev: 0.6 }, rho: { i: 'rhodes', c: 'x-------........', g: 0.32 }, toll: { i: 'toll', m: 'A3/64', g: 0.5, rev: 0.8 },
    // off the road, and home
    rotor: { i: 'tom', d: 'x.4.x.4.x.4.x.4.', g: 0.3 }, str: { i: 'strings', c: H(16), g: 0.44 }, pad: { i: 'pad', c: H(16), g: 0.42 }, choir: { i: 'choir', c: H(16), o: 1, g: 0.3, rev: 0.8 }, air: { i: 'horn', m: 'A4/12 C5/4 | A4/16 | C5/12 E5/4 | D5/16', g: 0.56, rev: 0.5 }, run: { i: 'arp', a: '0123432101234321', g: 0.3, del: 0.3 }, cel: { i: 'nylon', a: 'b.1.2.3.2.1.2.1.', g: 0.36, rev: 0.5 }, piano: { i: 'piano', m: 'A4/6 C5/2 G4/8 | B4/6 D5/2 G4/8 | C5/6 B4/2 E4/8 | G4/16', g: 0.54, rev: 0.6 },
    winb: [{ i: 'bells', m: 'A5/2 F5/2 A5/2 C6/2 A5/4 F5/4 | B5/2 G5/2 B5/2 D6/2 B5/8 | C6/4 G5/4 E5/4 G5/4 | C6/16', g: 0.42 }, { i: 'horn', m: 'C4/16 | D4/16 | E4/32', g: 0.6 }, { i: 'strings', c: H(16), g: 0.5 }], failb: [{ i: 'bells', m: 'G5/4 E5/4 G5/4 C6/4 | A5/6 G#5/6 G5/4 | F5/8 E5/8 | A4/16', g: 0.42 }, { i: 'toll', m: 'A3/64', g: 0.6 }],
  },
  vars: {
    plan: { on: 'oom pah brush glo:.7 boxS:.5', prog: 'h' }, van: { on: 'oom pah brush box kick:.7 bass:.6', prog: 'h', hit: 'impact' }, crash: { on: 'kick sn hatF bass ostF theme taiko', prog: 'a', hit: 'impact' },
    hall: { on: 'kick sn hat bass ost piz anv hornB:.8', prog: 'b' }, hall2: { on: 'kick4 sn hatF bassS ostF hornB stab march:.7 taiko:.7', prog: 'b', rise: 1 }, frost: { on: 'low sub heart ice cold shiv tick', prog: 'f' },
    holt: { on: 'walk vib rho tick:.6', prog: 'd' }, count: { on: 'low heart tick toll', prog: 'f' }, run: { on: 'kick4 sn hatF bassS ostF theme chop taiko:.6', prog: 'a', hit: 'impact' },
    serve: { on: 'kick sn hatF bass ost chop box:.8 hornH:.8', prog: 'h', hit: 'impact' }, serve2: { on: 'kick4 sn clap hatF bassS ostF theme boxA lead:.8 taiko:.7', prog: 'a', rise: 1 }, lift: { on: 'rotor kick taiko low ostF horn', prog: 'a', rise: 1 }, air: { on: 'rotor:.7 str pad air run:.7 boxA:.6', prog: 'a' },
    drives: { on: 'cel pad tick:.6 oom:.5 glo:.5', prog: 's' }, open: { on: 'run cel str pad air', prog: 'a', rise: 1 }, name: { on: 'sub piano choir:.7 str:.5', prog: 's' }, end: { on: 'piano str cel boxS:.7 oom:.4', prog: 's' },
    win: { on: 'winb', prog: 'w', bars: 4, next: 'end' }, fail: { on: 'failb', prog: 'd', bars: 4, next: 'end' },
  },
};
// ================================================================ Insider Trading: a train that doesn't stop, and somebody who has thought of everything
// Going Once: a tango. Two steps forward, one step back, and somebody always has a rose in their teeth
SCORES.auction = {
  bpm: 126, g: 0.9, swing: 0, prog: { a: 'Gm Cm D7 Gm', b: 'Gm Eb F D7', c: 'Gm Eb Bb F', p: 'Gm9 Cm9 D7 Gm9', t: 'Gm Gm Cm D7', e: 'Ebmaj9 F6 Gm9 Bbmaj9', w: 'Eb F G G' },
  layers: {
    // the floor: bass, brush, a guitar that's seen some things
    ha: { i: 'upright', a: 'b..b..f.b..b..f.', g: 0.78 }, ny: { i: 'nylon', c: 'x..x..x.x..x..x.', g: 0.4, pan: 0.25 }, cl: { i: 'rim', d: 'x..5..x.x..5..x.', g: 0.28, pan: -0.2 }, br: { i: 'brush', d: '5.4.6.4.5.4.6.43', g: 0.26 },
    mel: { i: 'mute', m: 'D5/3 C5/1 Bb4/4 A4/4 G4/4 | -/2 G4/2 A4/2 Bb4/2 C5/6 Bb4/2 | A4/3 Bb4/1 C5/4 F#4/8 | G4/12 -/4', g: 0.44, rev: 0.35 }, mel2: { i: 'strings', m: 'G5/6 F5/2 D5/8 | Eb5/6 D5/2 C5/8 | F#5/6 Eb5/2 C5/4 A4/4 | G4/16', g: 0.34 }, pn: { i: 'piano', m: '-/12 D4/2 F#4/2 | G4/8 -/8 | -/12 A4/2 C5/2 | Bb4/8 -/8', g: 0.4, rev: 0.4 },
    // going twice
    heart: { i: 'heart', d: 'X..7....X..7....', g: 0.85 }, tick: { i: 'tick', d: '7.5.7.5.7.5.7.5.', g: 0.3, pan: 0.35 }, high: { i: 'strings', m: 'D6/32 Eb6/32', g: 0.28 }, low: { i: 'reese', a: B(16), g: 0.4 },
    // seven letters, and what they cost
    pad: { i: 'pad', c: H(16), g: 0.42 }, str: { i: 'strings', c: H(16), g: 0.44 }, choir: { i: 'choir', c: H(16), o: 1, g: 0.34, rev: 0.8 }, horn: { i: 'horn', m: 'G4/8 D5/8 | Eb5/12 D5/4 | C5/8 F5/8 | D5/16', g: 0.62, rev: 0.4 }, cel: { i: 'glassy', a: '3.....2.....1...', g: 0.2, rev: 0.7 },
    // no refunds
    kick: { i: 'kick', d: 'X..x..X.X..x..X.', g: 0.9 }, kick4: { i: 'kick', d: 'X...X...X...X..x', g: 0.92 }, sn: { i: 'snare', d: '....X..4....X.44', g: 0.52 }, snT: { i: 'snare', d: '5.55x.555.55X.5x', g: 0.4 }, hat: { i: 'hat', d: '8353835383538353', g: 0.2 }, clap: { i: 'clapd', d: '....X.......X...', g: 0.34 }, taiko: { i: 'taiko', d: 'X..x..x.X..x..xx', g: 0.5 }, tam: { i: 'shaker', d: '8.538.538.538.53', g: 0.28, pan: -0.3 },
    bs: { i: 'ebass', a: 'b..b..b.b..b..f.', g: 0.8 }, bsS: { i: 'synbass', a: 'bBbbbBbbbBbbbBba', g: 0.66 }, spic: { i: 'spic', a: '0.12.1200.12.120', v: '9.67.6769.67.676', g: 0.5 }, spicH: { i: 'spic', a: '4.3.2.4.3.2.4.3.', o: 1, v: '9.6.7.6.9.6.7.6.', g: 0.3, pan: 0.3 }, stab: { i: 'stab', c: 'X..X..X.........', g: 0.42 }, brass: { i: 'brass', m: 'G3/3 G3/3 D4/2 -/8 | Eb3/3 Eb3/3 Bb3/2 -/8 | F3/3 F3/3 C4/2 -/8 | D3/3 D3/3 F#3/2 A3/8', o: 1, g: 0.5 }, brassA: { i: 'brass', m: 'G3/3 G3/3 D4/2 -/8 | C3/3 C3/3 G3/2 -/8 | D3/3 D3/3 A3/2 -/8 | G3/3 G3/3 D4/2 -/8', o: 1, g: 0.5 },
    lead: { i: 'lead', m: 'D5/3 C5/1 Bb4/4 A4/4 G4/4 | Eb5/3 D5/1 C5/4 Bb4/4 G4/4 | F5/3 Eb5/1 D5/4 C5/4 A4/4 | D5/6 C5/2 A4/4 F#4/4', g: 0.36, del: 0.2 },
    // air freight
    fly: { i: 'horn', m: 'G4/4 Bb4/4 D5/8 | G5/6 F5/2 Eb5/8 | F5/4 D5/4 Bb4/8 | C5/8 A4/8', g: 0.78 }, flyS: { i: 'strings', m: 'D5/8 G5/8 | Bb5/8 G5/8 | F5/8 D5/8 | A5/12 C6/4', g: 0.42 }, rotor: { i: 'taiko', d: '6.4.6.4.6.4.6.4.', g: 0.2 }, braam: { i: 'braam', m: 'G2/32 F2/32', g: 0.5 },
    pno: { i: 'piano', m: 'Bb4/6 G4/2 D5/8 | A4/6 F4/2 C5/8 | G4/6 Bb4/2 D5/8 | F5/8 D5/8', g: 0.54, rev: 0.6 }, toll: { i: 'toll', m: 'G3/64', g: 0.45, rev: 0.8 }, sub: { i: 'sub', a: B(16), g: 0.5 },
    winb: [{ i: 'nylon', m: 'Bb4/3 Eb5/3 G5/2 Bb5/8 | A4/3 C5/3 F5/2 A5/8 | B4/4 D5/4 G5/4 B5/4 | G5/16', g: 0.5 }, { i: 'horn', m: 'Eb4/16 | F4/16 | G4/32', g: 0.62 }, { i: 'strings', c: H(16), g: 0.5 }], failb: [{ i: 'mute', m: 'D5/4 Db5/4 C5/4 B4/4 | Bb4/16 | A4/8 Ab4/8 | G4/16', g: 0.5 }, { i: 'toll', m: 'G3/64', g: 0.6 }],
  },
  vars: {
    plan: { on: 'ha ny cl:.8 mel', prog: 'p' }, floor: { on: 'ha ny cl br mel pn:.8', prog: 'a' }, tense: { on: 'ha:.8 heart tick high cl', prog: 't' }, sign: { on: 'pad str cel choir:.8 horn:.8', prog: 'c', hit: 'toll' }, stand: { on: 'heart tick high str low braam:.6', prog: 't', rise: 1 }, hush: { on: 'tick:.7 sub:.5', prog: 't' },
    fight: { on: 'kick sn bs ny spic mel2 tam clap brassA:.7', prog: 'a', hit: 'impact' }, fight2: { on: 'kick4 snT hat bsS spic spicH lead taiko:.7 stab:.8 brass:.7', prog: 'b', rise: 1 }, roof: { on: 'ha ny tick spic:.7 mel:.7 str:.6', prog: 'a' },
    sling: { on: 'kick sn hat bs spic fly flyS:.8 rotor tam', prog: 'c', hit: 'impact' }, sling2: { on: 'kick4 snT hat bsS spic spicH fly brass:.7 taiko:.7 clap flyS', prog: 'c', rise: 1 },
    equal: { on: 'pno pad str:.7 cel', prog: 'e' }, table: { on: 'pno:.8 sub tick:.6 cel toll:.7', prog: 'e' }, end: { on: 'pno str cel choir:.7', prog: 'e', hit: 'toll' },
    win: { on: 'winb', prog: 'w', bars: 4, next: 'end' }, fail: { on: 'failb', prog: 'p', bars: 4, next: 'end' },
  },
};
SCORES.express = {
  bpm: 144, g: 0.9, swing: 0, prog: { a: 'Em C D Em', b: 'Em G Am B7', c: 'Em C G D', g: 'Em Fmaj7 Em B7', p: 'Em9 Cmaj7 Am9 B7', t: 'Cmaj9 D6 Em9 Bm7', m: 'Em F#dim G Fmaj7', w: 'C D E E' },
  layers: {
    // wheels
    wheel: [{ i: 'shaker', d: '8.558.558.558.55', g: 0.3, pan: -0.2 }, { i: 'brush', d: 'x..5x..5x..5x..5', g: 0.3 }], rail: { i: 'anvil', d: '5.5.........4.4.', g: 0.13, pan: 0.4, rev: 0.4 }, chug: { i: 'muted', a: '0.000.000.000.00', g: 0.4, pan: 0.25 }, chugB: { i: 'ebass', a: 'b.bbb.bbb.bbb.ba', g: 0.78 }, chugS: { i: 'synbass', a: 'bBbbbBbbbBbbbBba', g: 0.7 },
    kick: { i: 'kick', d: 'X.....X.X.....x.', g: 0.9 }, kick4: { i: 'kick', d: 'X...X...X...X..x', g: 0.92 }, sn: { i: 'snare', d: '....X.......X..4', g: 0.56 }, snT: { i: 'snare', d: '5.55x.555.55X.5x', g: 0.42 }, clap: { i: 'clapd', d: '....X.......X...', g: 0.34 }, hat: { i: 'hat', d: '8353835383538353', g: 0.2 }, taiko: { i: 'taiko', d: 'X..x..x.X..x..xx', g: 0.52 }, tom: { i: 'tom', d: '............x.xX', g: 0.4 },
    ost: { i: 'spic', a: '0102010301020104', v: '9576957695769578', g: 0.5 }, ostH: { i: 'spic', a: '4.3.2.4.3.2.4.3.', o: 1, v: '9.6.7.6.9.6.7.6.', g: 0.3, pan: 0.3 }, stab: { i: 'stab', c: 'X..X..X.........', g: 0.44 }, chop: { i: 'brass', c: 'X.......X..X....', g: 0.36 },
    theme: { i: 'horn', m: 'B4/6 E5/2 G5/8 | E5/6 C5/2 G4/8 | A4/6 D5/2 F#5/8 | E5/12 B4/4', g: 0.78 }, themeC: { i: 'horn', m: 'B4/6 E5/2 G5/8 | E5/6 C5/2 G4/8 | B4/6 D5/2 G5/8 | F#5/12 D5/4', g: 0.76 }, brass: { i: 'brass', m: 'E3/3 E3/3 E3/2 -/8 | C3/3 C3/3 C3/2 -/8 | D3/3 D3/3 D3/2 -/8 | E3/3 E3/3 E3/2 B2/8', o: 1, g: 0.54 }, lead: { i: 'lead', m: 'E5/3 G5/3 B5/2 A5/4 G5/4 | E5/3 G5/3 C6/2 B5/4 G5/4 | D5/3 G5/3 B5/2 A5/4 G5/4 | F#5/8 A5/8', g: 0.34, del: 0.3 },
    // Priya: she already knows
    up: { i: 'upright', a: 'b..f..b.f..b..a.', g: 0.72 }, vib: { i: 'vibes', m: 'B4/3 G4/3 F#4/2 E4/8 | -/4 E4/2 G4/2 B4/8 | C5/3 B4/3 A4/2 E4/8 | D#4/8 F#4/8', g: 0.46, rev: 0.4 }, mute: { i: 'mute', m: '-/16 | -/8 B4/2 A4/2 G4/4 | -/16 | -/8 A4/2 B4/6', g: 0.42, pan: 0.2 }, rim: [{ i: 'rim', d: '....x..5....x.5.', g: 0.28 }, { i: 'ride', d: '6..46.4.6..46.4.', g: 0.18 }], rho: { i: 'rhodes', c: '..x-....x-......', g: 0.34, pan: -0.2 },
    // the gap, the brakes, the thing at the window
    low: { i: 'reese', a: B(16), g: 0.42 }, sub: { i: 'sub', a: B(16), g: 0.5 }, heart: { i: 'heart', d: 'X..7....X..7....', g: 0.85 }, tick: { i: 'tick', d: '7.5.7.5.7.5.7.5.', g: 0.28, pan: 0.35 }, high: { i: 'strings', m: 'B5/32 C6/32', g: 0.3 }, climb: { i: 'strings', m: 'E4/2 F#4/2 G4/2 A4/2 B4/2 C5/2 D5/2 E5/2 | F5/4 E5/4 C5/4 A4/4 | E5/2 F#5/2 G5/2 A5/2 B5/2 C6/2 D6/2 E6/2 | D#6/8 B5/8', g: 0.5 }, rotor: { i: 'tom', d: 'x.4.x.4.x.4.x.4.', g: 0.3 }, siren: { i: 'brass', m: 'E4/8 F4/8 | E4/8 F4/8 | E4/8 F4/8 | D#4/16', g: 0.4 }, braam: { i: 'braam', c: 'X'.padEnd(64, '.'), g: 0.46 }, fall: { i: 'taiko', d: 'X.x.x.x.X.x.x.x.X.xxX.xxXxxxXXXX', g: 0.58 },
    // the table
    pad: { i: 'pad', c: H(16), g: 0.42 }, str: { i: 'strings', c: H(16), g: 0.42 }, choir: { i: 'choir', c: H(16), o: 1, g: 0.32, rev: 0.8 }, cel: { i: 'nylon', a: 'b.1.2.3.2.1.2.1.', g: 0.36, rev: 0.5 }, piano: { i: 'piano', m: 'B4/6 G4/2 E4/8 | A4/6 F#4/2 D4/8 | G4/6 B4/2 D5/8 | F#4/16', g: 0.54, rev: 0.6 }, toll: { i: 'toll', m: 'E3/64', g: 0.5, rev: 0.8 }, bell: { i: 'glassy', m: 'B5/4 -/12 | -/16 | D6/4 -/12 | -/8 F#5/8', g: 0.32, rev: 0.8, del: 0.4 }, air: { i: 'horn', m: 'G4/12 B4/4 | C5/16 | D5/12 B4/4 | A4/16', g: 0.56, rev: 0.5 },
    winb: [{ i: 'vibes', m: 'G4/3 B4/3 E5/2 G5/8 | A4/3 D5/3 F#5/2 A5/8 | B4/4 E5/4 G#5/4 B5/4 | E6/16', g: 0.44 }, { i: 'horn', m: 'E4/16 | F#4/16 | G#4/32', g: 0.62 }, { i: 'strings', c: H(16), g: 0.5 }], failb: [{ i: 'mute', m: 'B4/4 Bb4/4 A4/4 G#4/4 | G4/16 | F#4/8 F4/8 | E4/16', g: 0.5 }, { i: 'toll', m: 'E3/64', g: 0.6 }],
  },
  vars: {
    plan: { on: 'up vib rim rho tick:.5', prog: 'p' }, air: { on: 'rotor wheel str air ost:.7 kick:.6', prog: 'c', rise: 1 },
    roof: { on: 'wheel kick sn chugB ost theme brass:.8 hat rail', prog: 'a', hit: 'impact' }, aisle: { on: 'wheel kick sn chugB chug ost:.8 vib:.7 stab:.7 rail', prog: 'b', hit: 'impact' }, aisle2: { on: 'wheel kick4 snT chugS ost ostH chop lead:.7 taiko:.6', prog: 'c', rise: 1 },
    split: { on: 'low tick heart high rail', prog: 'g' }, gap: { on: 'kick4 snT chugS climb fall:.8 tick', prog: 'g', hit: 'braam' }, priya: { on: 'up vib mute rim rho', prog: 'p' }, heli: { on: 'rotor low heart high siren:.6', prog: 'g', hit: 'braam' },
    first: { on: 'kick4 sn clap hat chugS ost themeC brass:.5 taiko lead:.7 rotor:.6', prog: 'c', hit: 'impact' }, cab: { on: 'up:.8 rim vib:.7 tick wheel:.6', prog: 'p' }, brakes: { on: 'kick4 snT hat chugS climb fall siren ost', prog: 'g', rise: 1 }, chute: { on: 'str air rotor:.5 braam taiko', prog: 'c', hit: 'impact' }, brake: { on: 'fall climb low braam tom', prog: 'g' }, phew: { on: 'up:.8 rim:.7 vib' , prog: 'p' },
    table: { on: 'piano pad cel:.8', prog: 't' }, chairs: { on: 'sub tick cel:.6 bell low:.5', prog: 'm' }, six: { on: 'low toll bell choir', prog: 'm', hit: 'toll' }, end: { on: 'piano str cel choir:.7 bell:.5', prog: 't' },
    win: { on: 'winb', prog: 'w', bars: 4, next: 'end' }, fail: { on: 'failb', prog: 'p', bars: 4, next: 'end' },
  },
};

// ================================================================ Vice FM, and the house set down in UNDR
const FORM = [['in', 4], ['v', 8], ['c', 8], ['v', 8], ['c', 8], ['br', 4], ['c', 8], ['in', 4]];
export const SONGS = {
  sunsetstrip: { name: 'Sunset Strip', bpm: 104, prog: { a: 'Am F C G', b: 'F Am C G' }, form: FORM,
    layers: { bass: { i: 'synbass', a: 'b.b.b.b.b.b.bbBb', g: 0.65 }, pad: { i: 'pad', c: H(16), g: 0.5 }, arp: { i: 'arp', a: '0121343201213432', g: 0.24, del: 0.3 }, kit: [{ i: 'kick', d: 'X...X...X...X...', g: 0.75 }, { i: 'gated', d: '....x.......x...', g: 0.5 }, { i: 'hat', d: '6.8.6.8.6.8.6.86', g: 0.22 }], lead: { i: 'lead', m: 'E5/6 D5/2 C5/4 A4/4 | C5/6 D5/2 C5/8 | G5/6 E5/2 D5/4 C5/4 | D5/12 B4/4', g: 0.42, del: 0.3 }, keys: { i: 'rhodes', c: 'x.....x.........', g: 0.35 }, fill: { i: 'tom', d: '........x.xxx.xx', every: 4, on: 3, g: 0.5 } },
    vars: { in: { on: 'pad arp bass:.6' }, v: { on: 'bass pad:.7 kit keys arp:.6 fill' }, c: { on: 'bass pad kit arp lead fill' }, br: { on: 'pad keys lead:.6', prog: 'b' } } },
  goldcoast: { name: 'Gold Coast Groove', bpm: 110, swing: 0.18, prog: { a: 'Dm9 G13 Cmaj9 A7#9', b: 'Fmaj9 Em7 Dm9 G13' }, form: FORM,
    layers: { bass: { i: 'ebass', a: 'b..b.B..b.fb..aB', g: 0.75 }, gtr: { i: 'muted', a: '..1.2..1..2.1.32', o: 1, g: 0.42, pan: 0.3 }, keys: { i: 'rhodes', c: '..x....x..x.....', g: 0.45, pan: -0.2 }, kit: [{ i: 'kick', d: 'X..x..x...x.....', g: 0.7 }, { i: 'snare', d: '....x..3....x..3', g: 0.5 }, { i: 'hat', d: '8.6.8.638.6.8.63', g: 0.24 }], horns: { i: 'stab', c: 'x.....x.......x.................', g: 0.45 }, tune: { i: 'mute', m: 'F5/3 E5/3 D5/2 A4/8 | B4/3 D5/3 F5/2 E5/8 | G5/3 E5/3 D5/2 B4/8 | C#5/6 C5/2 A4/8', g: 0.42 }, str: { i: 'strings', c: H(16), o: 1, g: 0.25 } },
    vars: { in: { on: 'gtr keys kit:.6' }, v: { on: 'bass gtr keys kit horns:.5' }, c: { on: 'bass gtr keys kit horns tune str' }, br: { on: 'bass keys str', prog: 'b' } } },
  callecho: { name: 'Calle Ocho Nights', bpm: 96, prog: { a: 'Em C G D', b: 'Am Em C B' }, form: FORM,
    layers: { bass: { i: 'sub', a: 'b-....b-..b-..b-', g: 0.8 }, kit: [{ i: 'kick', d: 'X...X...X...X...', g: 0.7 }, { i: 'snare', d: '...x..x....x..x.', g: 0.4 }, { i: 'hat', d: '..6...6...6...6.', g: 0.2 }], gtr: { i: 'nylon', a: '0.2.1.3.2.1.2.0.', o: 1, g: 0.42, rev: 0.2 }, mar: { i: 'marimba', m: 'B4/3 G4/3 E4/2 -/2 G4/2 B4/4 | C5/3 G4/3 E4/2 -/8 | D5/3 B4/3 G4/2 -/2 B4/2 D5/4 | C5/3 A4/3 F#4/2 -/8', g: 0.5 }, conga: { i: 'conga', d: '..5.x.6...5.x.66', g: 0.32, pan: 0.3 }, pad: { i: 'pad', c: H(16), g: 0.4 }, br: { i: 'brass', m: 'E4/3 G4/3 B4/2 -/8 | C5/3 B4/3 G4/2 -/8 | B4/3 D5/3 G4/2 -/8 | F#4/3 A4/3 D5/2 -/8', g: 0.36 } },
    vars: { in: { on: 'gtr pad conga' }, v: { on: 'bass kit gtr conga pad:.6' }, c: { on: 'bass kit mar conga br pad:.7' }, br: { on: 'gtr pad mar:.7', prog: 'b' } } },
  lastferry: { name: 'Last Ferry Home', bpm: 82, swing: 0.1, prog: { a: 'Fmaj9 Em7 Dm9 G13', b: 'Am9 Dm9 Fmaj9 G6' }, form: FORM,
    layers: { bass: { i: 'ebass', a: 'b.......b..f..a.', g: 0.65 }, keys: { i: 'rhodes', c: 'x.......5.......', g: 0.5 }, kit: [{ i: 'kick', d: 'x......5x.......', g: 0.6 }, { i: 'snapd', d: '....x.......x...', g: 0.45 }, { i: 'shaker', d: '5.7.5.7.5.7.5.7.', g: 0.2 }], tune: { i: 'mute', m: 'C5/4 A4/4 G4/8 | B4/4 G4/4 D4/8 | F4/4 A4/4 C5/8 | B4/6 A4/2 G4/8', g: 0.45, del: 0.25 }, pad: { i: 'pad', c: H(16), g: 0.45 }, vib: { i: 'vibes', a: '....3.......4...', g: 0.3, del: 0.3 } },
    vars: { in: { on: 'keys pad vib' }, v: { on: 'bass keys kit pad:.6 vib' }, c: { on: 'bass keys kit pad tune' }, br: { on: 'pad keys tune:.6', prog: 'b' } } },
  overdrive: { name: 'Overdrive', bpm: 118, prog: { a: 'Fm Db Ab Eb', b: 'Bbm Db Fm Eb' }, form: FORM,
    layers: { bass: { i: 'synbass', a: 'bbBb.bBbbbBb.bBa', g: 0.7 }, kit: [{ i: 'kick', d: 'X...X...X...X..x', g: 0.8 }, { i: 'clapd', d: '....x.......x...', g: 0.5 }, { i: 'hato', d: '..x...x...x...x.', g: 0.22 }, { i: 'hat', d: '5353535353535353', g: 0.16 }], arp: { i: 'arp', a: '0.3.2.1.4.3.2.3.', o: 1, g: 0.26, del: 0.35 }, lead: { i: 'lead', m: 'C5/2 -/2 C5/2 Ab4/2 F4/8 | Db5/2 -/2 Db5/2 C5/2 Ab4/8 | Eb5/2 -/2 Eb5/2 C5/2 Ab4/8 | G4/2 -/2 Bb4/2 Eb5/10', g: 0.44, del: 0.3 }, pad: { i: 'pad', c: H(16), g: 0.42 }, stab: { i: 'stab', c: 'x.....x.........', g: 0.4 } },
    vars: { in: { on: 'arp pad kit:.5' }, v: { on: 'bass kit arp pad:.5' }, c: { on: 'bass kit lead stab pad arp:.7' }, br: { on: 'pad arp lead:.5', prog: 'b' } } },
  afterdark: { name: 'After Dark', bpm: 124, club: true, prog: { a: 'Em9 Cmaj9 Am9 Bm7', b: 'Am9 Bm7 Cmaj9 D' }, form: [['in', 8], ['v', 16], ['c', 16], ['br', 8], ['v2', 8], ['c', 16]],
    layers: { kick: { i: 'kick', d: 'X...X...X...X...', g: 0.95 }, clap: { i: 'clapd', d: '....x.......x..3', g: 0.45 }, hat: [{ i: 'hato', d: '..x...x...x...x.', g: 0.26 }, { i: 'rim', d: '...5..5....5..5.', g: 0.2, pan: 0.3 }], bass: { i: 'ebass', a: 'b..B..b.B..b.fbB', g: 0.75 }, keys: { i: 'rhodes', c: 'x..x..x...x.....', g: 0.46 }, pad: { i: 'pad', c: H(16), g: 0.42 }, lead: { i: 'mute', m: 'B4/3 E5/3 G5/2 F#5/8 | E5/3 D5/3 B4/2 G4/8 | C5/3 E5/3 A5/2 G5/8 | F#5/6 D5/2 B4/8', g: 0.44, del: 0.3 }, arp: { i: 'arp', a: '0.3.1.4.2.3.1.4.', g: 0.24, del: 0.45 }, conga: { i: 'conga', d: '..5.6..5..5.6.66', g: 0.3, pan: -0.3 }, str: { i: 'strings', c: H(16), o: 1, g: 0.26 } },
    vars: { in: { on: 'kick hat pad' }, v: { on: 'kick clap hat bass keys conga' }, v2: { on: 'kick clap hat bass arp pad conga', prog: 'b' }, c: { on: 'kick clap hat bass keys lead str arp:.6', rise: 1 }, br: { on: 'pad lead:.7 arp conga:.6' } } },
  undr: { name: 'UNDR', bpm: 124, club: true, prog: { a: 'Cm9 Cm9 Abmaj9 Bb6', b: 'Fm9 Fm9 Gm7 Gm7' }, form: [['in', 8], ['v', 16], ['c', 16], ['br', 8], ['v2', 16], ['c', 16]],
    layers: { kick: { i: 'kick', d: 'X...X...X...X...', g: 0.95 }, clap: { i: 'clapd', d: '....x.......x...', g: 0.45 }, hat: [{ i: 'hato', d: '..x...x...x...x.', g: 0.26 }, { i: 'shaker', d: '5353535353535353', g: 0.16 }], bass: { i: 'synbass', a: '..b..bB...b..b.B', g: 0.75 }, keys: { i: 'stab', c: '...x..x....x..x.', g: 0.4, del: 0.25 }, org: { i: 'rhodes', c: '...x..x....x..x.', g: 0.5 }, pad: { i: 'pad', c: H(16), g: 0.45 }, vox: { i: 'choir', m: 'G4/16 | Bb4/16 | C5/16 | D5/16', g: 0.35 }, arp: { i: 'arp', a: '0..2..3.0..2..4.', g: 0.24, del: 0.5 } },
    vars: { in: { on: 'kick hat pad' }, v: { on: 'kick clap hat bass org' }, v2: { on: 'kick clap hat bass org arp', prog: 'b' }, c: { on: 'kick clap hat bass keys pad vox arp:.7', rise: 1 }, br: { on: 'pad vox arp hat:.5' } } },
};
// how loud each version comes out, measured the way ears weigh it: quiet ones under, chases over (a new version without a number plays as written)
// The Annual Meeting: a tune for carrying plates to, a lift that goes up in the world, and at the end the five letters again
SCORES.meeting = {
  bpm: 122, g: 0.9, swing: 0, prog: { p: 'Bbmaj9 Gm9 Cm9 F7', a: 'Gm Eb Bb F', b: 'Gm Cm Eb D7', h: 'Gm Gm Eb D7', d: 'Gm Gm Cm Cm', l: 'Ebmaj9 F6 Gm9 Bbmaj9', c: 'Eb F Gm Bb', s: 'Bbmaj9 Ebmaj9 Cm9 F6', w: 'Eb F Bb Bb' },
  layers: {
    // lunch
    ny: { i: 'nylon', c: 'x..x..x...x..x..', g: 0.42, pan: 0.25 }, up: { i: 'upright', a: 'b.....f.b.....f.', g: 0.74 }, sh: { i: 'shaker', d: '5.3.6.3.5.3.6.34', g: 0.22, pan: -0.3 }, rim: { i: 'rim', d: 'x..x..x...x..x..', g: 0.24, pan: -0.15 }, br: { i: 'brush', d: '5.4.6.4.5.4.6.43', g: 0.24 },
    vib: { i: 'vibes', m: 'D5/3 F5/1 D5/4 C5/4 A4/4 | Bb4/3 D5/1 Bb4/4 A4/8 | G4/3 C5/1 Eb5/4 D5/4 C5/4 | A4/4 C5/4 Eb5/8', g: 0.4, rev: 0.4 }, mar: { i: 'marimba', a: '0..2..1...2..1..', o: 1, g: 0.24, pan: 0.35 }, cel: { i: 'glassy', a: '3.....2.....1...', g: 0.2, rev: 0.7 },
    // the letter, and what it's about: the tune the five letters had
    pno: { i: 'piano', m: 'Bb4/6 G4/2 D5/8 | A4/6 F4/2 C5/8 | G4/6 Bb4/2 D5/8 | F5/8 D5/8', g: 0.54, rev: 0.6 }, pad: { i: 'pad', c: H(16), g: 0.42 }, str: { i: 'strings', c: H(16), g: 0.42 }, choir: { i: 'choir', c: H(16), o: 1, g: 0.34, rev: 0.8 }, cho: { i: 'horn', m: 'G4/16 | A4/8 F4/8 | Bb4/16 | D5/8 Bb4/8', g: 0.5, rev: 0.5 }, sub: { i: 'sub', a: B(16), g: 0.5 }, toll: { i: 'toll', m: 'G3/64', g: 0.45, rev: 0.8 },
    // going up
    heart: { i: 'heart', d: 'X..7....X..7....', g: 0.8 }, tick: { i: 'tick', d: '7.5.7.5.7.5.7.5.', g: 0.3, pan: 0.35 }, high: { i: 'strings', m: 'G5/32 G5/32', g: 0.3 }, braam: { i: 'braam', m: 'G2/32 C2/32', g: 0.5 },
    kick: { i: 'kick', d: 'X..x..X.X..x..X.', g: 0.9 }, kick4: { i: 'kick', d: 'X...X...X...X..x', g: 0.92 }, kickH: { i: 'kick', d: 'X.......X..x....', g: 1 }, sn: { i: 'snare', d: '....X..4....X.44', g: 0.5 }, snT: { i: 'snare', d: '5.55x.555.55X.5x', g: 0.4 }, hat: { i: 'hat', d: '8353835383538353', g: 0.2 }, clap: { i: 'clapd', d: '....X.......X...', g: 0.34 }, taiko: { i: 'taiko', d: 'X..x..x.X..x..xx', g: 0.5 }, anv: { i: 'anvil', d: '....X.......X..5', g: 0.3, rev: 0.4 }, march: { i: 'march', d: 'X.5.X.55X.5.X555', g: 0.34 },
    eb: { i: 'ebass', a: 'b..b..b.b..b..f.', g: 0.78 }, bsS: { i: 'synbass', a: 'bBbbbBbbbBbbbBba', g: 0.64 }, spic: { i: 'spic', a: '0.12.1200.12.120', v: '9.67.6769.67.676', g: 0.5 }, spicH: { i: 'spic', a: '4.3.2.4.3.2.4.3.', o: 1, v: '9.6.7.6.9.6.7.6.', g: 0.3, pan: 0.3 }, stab: { i: 'stab', c: 'X..X..X.........', g: 0.42 },
    brass: { i: 'brass', m: 'G3/3 G3/3 D4/2 -/8 | Eb3/3 Eb3/3 Bb3/2 -/8 | Bb3/3 Bb3/3 F4/2 -/8 | F3/3 F3/3 C4/2 -/8', o: 1, g: 0.5 }, brassB: { i: 'brass', m: 'G3/3 G3/3 D4/2 -/8 | C3/3 C3/3 G3/2 -/8 | Eb3/3 Eb3/3 Bb3/2 -/8 | D3/3 D3/3 A3/2 -/8', o: 1, g: 0.5 }, low: { i: 'brass', m: 'G2/6 -/2 G2/2 -/2 D3/4 | G2/6 -/2 G2/2 -/2 D3/4 | Eb3/6 -/2 Eb3/2 -/2 Bb2/4 | D3/6 -/2 D3/2 -/2 A2/4', o: 1, g: 0.62 },
    lead: { i: 'lead', m: 'D5/3 C5/1 Bb4/4 G4/8 | G5/3 F5/1 Eb5/4 Bb4/8 | F5/3 D5/1 Bb4/4 D5/8 | C5/3 A4/1 F4/4 A4/8', g: 0.36, del: 0.2 },
    // eleven sandwiches
    arp: { i: 'arp', a: '0213021302130213', o: 1, g: 0.26, del: 0.3, pan: -0.25 }, sea: { i: 'horn', m: 'G4/4 Bb4/4 Eb5/8 | F5/6 Eb5/2 C5/8 | D5/4 G5/4 Bb5/8 | F5/4 D5/4 Bb4/8', g: 0.76 }, seaS: { i: 'strings', m: 'Eb5/8 G5/8 | A5/8 F5/8 | Bb5/8 G5/8 | F5/12 D5/4', g: 0.42 }, con: { i: 'conga', d: 'x..5x.5.x..5x.55', g: 0.34, pan: 0.3 },
    // a shop
    fl: { i: 'flute', m: 'F5/6 D5/2 Bb4/8 | G5/6 F5/2 D5/8 | Eb5/6 D5/2 C5/4 G4/4 | A4/8 C5/8', g: 0.42, rev: 0.4 }, uk: { i: 'nylon', c: 'x...x.x.x...x.xx', o: 1, g: 0.26, pan: -0.3 },
    winb: [{ i: 'nylon', m: 'Bb4/3 Eb5/3 G5/2 Bb5/8 | A4/3 C5/3 F5/2 A5/8 | Bb4/4 D5/4 F5/4 Bb5/4 | D5/16', g: 0.5 }, { i: 'horn', m: 'Eb4/16 | F4/16 | Bb4/32', g: 0.62 }, { i: 'strings', c: H(16), g: 0.5 }], failb: [{ i: 'mute', m: 'D5/4 Db5/4 C5/4 B4/4 | Bb4/16 | A4/8 Ab4/8 | G4/16', g: 0.5 }, { i: 'toll', m: 'G3/64', g: 0.6 }],
  },
  vars: {
    plan: { on: 'ny up rim:.8 vib:.7', prog: 'p' }, bench: { on: 'ny:.8 fl:.7 pad:.7', prog: 's' }, down: { on: 'up:.8 tick heart:.8 high:.6', prog: 'd', hit: 'toll' }, lunch: { on: 'ny up sh rim br vib mar', prog: 'p' },
    chair: { on: 'up:.7 tick cel pad:.6', prog: 'd' }, letter: { on: 'pno pad str:.7 cho:.7 choir:.6', prog: 'l' }, vote: { on: 'tick up:.8 pad:.7 cel', prog: 'd' },
    rise: { on: 'kick sn hat:.7 eb spic brassB:.8 taiko:.7', prog: 'b', hit: 'impact' }, rise2: { on: 'kick4 snT hat bsS spic spicH brass:.8 lead taiko:.7 stab:.7', prog: 'a', hit: 'impact' }, shaft: { on: 'kick:.8 eb spic:.8 tick hat heart:.7', prog: 'b' }, drop: { on: 'snT:.8 heart high taiko braam:.8', prog: 'd', rise: 1 }, heavy: { on: 'kickH anv march low spic:.7 str:.7 taiko:.5', prog: 'h', hit: 'braam' },
    roof: { on: 'pad str:.7 ny fl:.6', prog: 's' }, jump: { on: 'taiko:.8 snT:.7 high spic heart', prog: 'd', rise: 1 }, bay: { on: 'kick4 sn hat bsS arp sea con clap', prog: 'c', hit: 'impact' }, bay2: { on: 'kick4 snT hat bsS arp sea seaS spic:.8 con clap taiko:.7', prog: 'c', rise: 1 },
    beach: { on: 'snT:.7 taiko high spic', prog: 'd', rise: 1 }, count: { on: 'up:.8 rim:.7 tick', prog: 'd' }, dog: { on: 'ny uk sh fl up:.8', prog: 's' }, end: { on: 'pno:.8 pad str:.6', prog: 'l' }, shop: { on: 'ny uk up sh br fl', prog: 's' }, window: { on: 'ny up:.7 cel pad:.7', prog: 's' }, last: { on: 'pno:.8 pad:.8 cel:.8', prog: 'l' }, equal: { on: 'pno str cho choir cel sub:.7 toll:.6', prog: 'l' },
    win: { on: 'winb', prog: 'w', bars: 4, next: 'end' }, fail: { on: 'failb', prog: 'd', bars: 4, next: 'end' },
  },
};
const TRIM = {
  heat: { shock: 0.94, guilt: 0.53, watch: 0.65, chase1: 0.57, chase2: 0.49, chase3: 0.42, search: 0.6, lost: 0.64 },
  coast: { a: 0.67, b: 0.49, b2: 0.49, c: 0.51 },
  neon: { a: 0.48, b: 0.48, c: 0.44, d: 0.43 },
  keys: { a: 1.11, b: 0.74, b2: 0.66, c: 0.66 },
  glades: { a: 0.66, b: 0.63, c: 0.58 },
  deepblue: { a: 0.44, danger: 0.91 },
  sky: { a: 0.6, b: 0.58, fall: 1.14, open: 0.7 },
  race: { grid: 0.94, a: 0.54, b: 0.55, last: 0.56, win: 0.63, lose: 0.86 },
  job: { calm: 0.42, stealth: 1.03, tense: 0.81, sus: 0.89, fight: 0.54, loud: 0.51, escape: 0.59, win: 0.64, fail: 1.04 },
  casino: { plan: 0.43, drive: 0.45, stealth: 0.6, sus: 0.86, vault: 0.47, loud: 0.55, escape: 0.5, win: 0.62, fail: 0.93 },
  gov: { plan: 0.55, drive: 0.6, stealth: 0.72, sus: 0.74, vault: 0.44, loud: 0.55, escape: 0.49, win: 0.63, fail: 0.71 },
  mia: { plan: 0.54, fly: 0.54, drive: 0.5, stealth: 0.51, sus: 0.75, vault: 0.72, loud: 0.49, escape: 0.5, plane: 0.54, win: 0.63, fail: 1.1 },
  island: { plan: 0.67, drive: 0.64, sea: 0.54, stealth: 0.58, sus: 0.69, vault: 0.66, loud: 0.42, escape: 0.46, win: 1.11, fail: 0.87 },
  bunker: { plan: 0.47, drive: 0.5, stealth: 0.88, sus: 0.64, vault: 0.49, loud: 0.53, escape: 0.42, win: 0.57, fail: 0.86 },
  ai: { plan: 1.2, drive: 0.55, talk: 0.8, stealth: 1.27, sus: 0.77, vault: 0.72, loud: 0.48, escape: 0.51, win: 0.85, fail: 1.2 },
  road: { plan: 0.66, drive: 0.74, stealth: 0.66, sus: 0.8, vault: 0.64, sad: 0.77, loud: 0.48, escape: 0.5, win: 1.19, fail: 0.93 },
  margin: { office: 0.62, empty: 0.8, raid: 0.52, raid2: 0.48, floor: 0.5, floor2: 0.47, lift: 0.7, lift2: 0.5, stuck: 0.8, fall: 0.6, chase: 0.5, chase2: 0.44, beach: 0.75, fly: 0.6, sign: 0.7, dark: 0.9, hollow: 0.68, news: 0.8, sum: 0.8, end: 0.66, win: 0.66, fail: 0.92 },
  cold: { plan: 0.62, van: 0.56, crash: 0.48, hall: 0.52, hall2: 0.46, frost: 0.7, holt: 0.72, count: 0.8, run: 0.46, serve: 0.5, serve2: 0.43, lift: 0.52, air: 0.6, drives: 0.68, open: 0.6, name: 0.74, end: 0.68, win: 0.66, fail: 0.92 },
  express: { plan: 0.66, air: 0.56, roof: 0.5, aisle: 0.5, aisle2: 0.44, split: 0.78, gap: 0.48, priya: 0.66, heli: 0.62, first: 0.44, cab: 0.68, brakes: 0.44, chute: 0.56, brake: 0.52, phew: 0.72, table: 0.72, chairs: 0.74, six: 0.72, end: 0.68, win: 0.66, fail: 0.92 },
  auction: { plan: 0.66, floor: 0.6, tense: 0.66, sign: 0.66, stand: 0.6, hush: 0.9, fight: 0.5, fight2: 0.45, roof: 0.62, sling: 0.5, sling2: 0.45, equal: 0.74, table: 0.74, end: 0.68, win: 0.66, fail: 0.92 },
  meeting: { plan: 0.66, bench: 0.74, down: 0.8, lunch: 0.56, chair: 0.8, letter: 0.72, vote: 0.8, rise: 0.5, rise2: 0.44, shaft: 0.56, drop: 0.56, heavy: 0.5, roof: 0.7, jump: 0.56, bay: 0.48, bay2: 0.43, beach: 0.56, count: 0.8, dog: 0.64, end: 0.74, shop: 0.6, window: 0.72, last: 0.76, equal: 0.66, win: 0.66, fail: 0.92 },
  ironveil: { plan: 0.72, fly: 0.56, hunt: 0.74, sus: 0.76, vault: 0.62, loud: 0.49, escape: 0.45, win: 0.66, fail: 0.92 },
  afterdark: { in: 0.36, v: 0.5, v2: 0.52, c: 0.52, br: 0.8 },
  sunsetstrip: { in: 0.87, v: 0.64, c: 0.72, br: 0.76 },
  goldcoast: { in: 0.57, v: 0.61, c: 0.65, br: 0.49 },
  callecho: { in: 0.95, v: 0.73, c: 0.81, br: 0.84 },
  lastferry: { in: 0.73, v: 0.92, c: 0.96, br: 0.76 },
  overdrive: { in: 0.65, v: 0.56, c: 0.61, br: 1.07 },
  undr: { in: 0.35, v: 0.46, v2: 0.53, c: 0.56, br: 0.91 },
};
for (const k in SCORES) { SCORES[k].id = k; SCORES[k].trim = TRIM[k]; }
for (const k in SONGS) { SONGS[k].id = 'fm:' + k; SONGS[k].trim = TRIM[k]; SONGS[k].g = SONGS[k].g || 0.8; }
