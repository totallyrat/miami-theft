// The director: watches the game and tells the band (score.js) what to play. Asked four times a second: what's going on?
//   you hurt somebody who had nothing to do with it: deep tones at once, and they stay. The police get here: it breaks loose.
//   They lose you: it goes under cover with you. They give up: it breathes out.
//   A big job has a score of its own, and its versions follow what happens in there. Races, missions, the sea and the sky
//   have theirs. Nothing going on: now and then a quiet piece that fits the place and the hour. In a car it's your radio.
import { G, bus, dist } from './game.js';
import { SCORES, SONGS } from './scores.js';
import { U } from './render.js';

const FM = ['sunsetstrip', 'goldcoast', 'callecho', 'lastferry', 'overdrive'];
const JOBS = { casino: 'casino', gov: 'gov', mia: 'mia', island: 'island', bunker: 'bunker', ai: 'ai', eotr: 'road' };
const STRONG = { raid: 3, raid2: 3, floor: 3, floor2: 3, lift: 2, lift2: 3, fall: 4, chase: 3, sum: 2, loud: 3, fight: 3, chase1: 3, chase2: 3, chase3: 3, escape: 3, plane: 3, sus: 2, watch: 2, a: 0 };

export class Director {
  constructor(A) {
    this.A = A; this.t = 0; this.guilt = 0; this.met = false; this.rest = 14; this.song = Math.floor(Math.random() * FM.length); this.last = ''; this.job = null; this.wasStars = 0; this.demo = null; this.hold = 0; this.lastJob = null;
    const now = () => A.T;
    bus.on('npcKilled', (c, from) => { if (!from || !from.isPlayer || c.noCrime || c.isCop || c.mission || c.hostile || (c.brain && c.brain.alert !== undefined) || this.big()) return; const again = this.guilt > 0; this.guilt = 55; if (!again && !this.met) { this.go('heat', 'shock', { now: true }); this.hold = now() + 2.5; } });
    bus.on('playerBusted', () => this.cutoff()); bus.on('playerWasted', (rev) => { if (!rev) this.cutoff(); });
    const over = (win) => (def) => { const id = this.lastJob; if (!id || now() - this.lastJobT > 4 || (def && def.mode === 'zz')) return; this.lastJob = null; this.end = { id, vr: win ? 'win' : 'fail', t: now() + (id === 'bunker' ? 11 : 13) }; this.go(id, win ? 'win' : 'fail', { fast: true }); };
    bus.on('missionComplete', over(true)); bus.on('missionFailed', over(false)); bus.on('heistDone', over(true));
    this.prime();
  }
  // what could be needed at any moment is made first
  prime() { const B = this.A.bank; B.prime(['i:deep', 'i:heart', 'i:toll', 'i:sub'], 3); B.prime(['i:horn', 'i:strings', 'i:spic', 'i:tick', 'i:choir', 'i:impact'], 5); B.prime(['i:kick', 'i:snare', 'i:hat', 'i:synbass', 'i:stab', 'i:pad', 'i:rise', 'i:braam'], 8); }
  go(id, vr, o) { this.A.band.play(SCORES[id], vr, o); }
  cutoff() { this.guilt = 0; this.met = false; this.lastJob = null; this.end = null; this.rest = 25; if (!this.demo) this.A.band.stop(0.5); }
  nextTrack() { this.song = (this.song + 1) % FM.length; this.tune = null; }
  get on() { return G.save.data.settings.score !== false; }

  // ---------------------------------------------------------------- the big jobs: which score, which version
  big() {
    const H = G.heists, J = H && H.job, st = G.police.stars > 0;
    if (G.miaheist && G.miaheist.run) { const r = G.miaheist.run; return ['mia', r.stage === 'brief' ? 'plan' : r.stage === 'fly' ? 'fly' : r.stage === 'plane' ? 'plane' : r.alarm ? (r.vault ? 'escape' : 'loud') : r.sus > 0.35 ? 'sus' : r.hackOn || (r.vault && r.loot && r.lvl === 'C') ? 'vault' : 'stealth']; }
    if (G.islandRaid && G.islandRaid.run) { const r = G.islandRaid.run; return ['island', r.escaped ? 'win' : r.alarm || (r.loud && r.arrived) ? (r.vault && !r.inside ? 'escape' : 'loud') : !r.arrived ? (G.missions.active ? 'sea' : 'plan') : r.sus > 0.35 ? 'sus' : r.inside && (r.vault || r.hold > 0) ? 'vault' : 'stealth']; }
    if (G.bunker && G.bunker.run) { const r = G.bunker.run; return ['bunker', r.stage === 'brief' ? 'plan' : r.stage === 'pen' && !r.alarm ? 'drive' : r.stage === 'escape' ? 'escape' : r.stage === 'vault' && !r.waveLeft ? 'vault' : r.alarm || (r.loud && r.stage !== 'pen') ? 'loud' : r.sus > 0.35 ? 'sus' : r.stage === 'hack' ? 'vault' : 'stealth']; }
    if (G.aitakedown && G.aitakedown.run) { const r = G.aitakedown.run, M = G.missions.active, s = M && M.def === r.def && M.def.steps ? M.def.steps[M.step] : null, tx = (s && s.text) || ''; return ['ai', /^Get out/.test(tx) ? 'escape' : /^Destroy/.test(tx) || r.chasers.length ? 'loud' : r.group.alert && /Ironveil/.test(tx) ? 'loud' : /^Find a way/.test(tx) ? 'talk' : /^Get to LUMEN/.test(tx) ? 'vault' : r.sus > 0.3 ? 'sus' : G.aitakedown.inside ? 'stealth' : /bunker/.test(tx) ? 'stealth' : 'drive']; }
    if (G.endRoad && G.endRoad.run) { const r = G.endRoad.run; return ['road', r.stage === 'brief' ? 'plan' : r.stage === 'chase' || (r.stage === 'casino' && st) ? 'escape' : r.stage === 'visit' ? 'sad' : st || r.alarm || r.loud === true && r.stage === 'casino' ? 'loud' : r.stage === 'wh' ? 'stealth' : 'vault']; }
    if (G.margin && G.margin.run && G.margin.run.stage !== 'call') return ['margin', G.margin.music()]; if (G.margin && G.margin.run && G.margin.run.mood) return ['margin', G.margin.run.mood];
    if (G.cold && G.cold.run) return ['cold', G.cold.music()]; if (G.express && G.express.run) return ['express', G.express.music()]; if (G.auction && G.auction.run) return ['auction', G.auction.music()]; if (G.meeting && G.meeting.run) return ['meeting', G.meeting.music()];
    const iv = G.ironveil, R = iv && iv.run; if (R) return ['ironveil', this.iron(iv, R)]; if (iv && iv.guest && G.emperor.on) return ['ironveil', iv.foes.some((f) => !f.dead) ? 'loud' : 'fly'];
    if (J) {
      const id = J.kind === 'gov' ? 'gov' : J.kind === 'casino' ? 'casino' : 'job', s = J.stage, hot = J.loud || J.exposed || J.vault === 'late', ok = id !== 'job';
      if (s === 'prep') return [id, ok ? 'plan' : 'calm']; if (s === 'van' || s === 'gear' || s === 'pickup' || s === 'drive') return [id, ok ? 'drive' : 'calm']; if (s === 'escape') return [id, hot || st ? 'escape' : 'sus']; if (s === 'home') return [id, st ? 'escape' : ok ? 'drive' : 'calm'];
      if (!ok) return [id, st ? 'loud' : 'tense']; return [id, hot || s === 'assault' ? 'loud' : J.sus > 0.35 ? 'sus' : J.vault === 'open' ? 'vault' : 'stealth'];
    }
    return null;
  }
  // (which of its versions: by the job and how far you are)
  iron(iv, r) {
    const M = G.missions.active, s = M && M.def === r.def ? M.step : 0, hot = iv.foes.some((f) => !f.dead && f.k !== 'gun'); if (r.brief) return 'plan'; if (r.fin) return 'vault'; if (r.goHome) return hot ? 'loud' : 'fly'; if (!s) return 'fly';
    if (r.n === 1) return s === 1 ? (hot ? 'loud' : 'hunt') : s === 2 ? 'loud' : 'vault'; if (r.n === 2) return s === 1 ? 'fly' : s < 4 ? 'hunt' : s === 4 ? 'loud' : 'escape'; return s === 1 ? (r.seen > 0.3 || hot ? 'sus' : 'hunt') : s < 6 ? 'loud' : s === 6 ? 'vault' : s === 7 ? 'escape' : 'vault';
  }
  // a plan on the wall, a briefing at the table
  planning() {
    if (G.miaplan && G.miaplan.on) return 'mia'; if (G.endRoad && G.endRoad.mode) return 'road'; if (G.player.interior && G.moray && G.player.interior === G.bunker.sea) return 'bunker';
    const S = G.heistScreen, k = S && S.mode ? (G.heists.plan && G.heists.plan.kind) || S.kind || 'casino' : G.heists.lobby && G.heists.lobby.open ? G.heists.lobby.kind || 'casino' : null; return k ? JOBS[k] || 'job' : null;
  }
  // somebody is shooting at you who isn't the police
  fight() { const c = G.player.char; for (const o of G.npc.chars) if (!o.dead && !o.isCop && o.brain && o.brain.alert === true && !o.friendly && dist(o.x, o.z, c.x, c.z) < 75) return true; return false; }
  small() {
    if (G.secVan && G.secVan.run) { const r = G.secVan.run; return G.police.stars ? 'loud' : this.fight() ? 'fight' : r.phase === 'driving' ? 'tense' : 'calm'; }
    if (G.estateRaid && G.estateRaid.run) { const r = G.estateRaid.run; return r.alarm ? 'loud' : r.sus > 0.35 ? 'sus' : 'stealth'; }
    return null;
  }
  // have they really got here? (a car within 110 m, or one that sees you)
  arrived() { const P = G.police, c = G.player.char; if (!P.searching) { for (const u of P.units) { const v = u.v; if (v && dist(v.x, v.z, c.x, c.z) < 110) return true; } if (P.copNear(c.x, c.z, 60)) return true; } return false; }

  heat() {
    const P = G.police, s = P.stars;
    if (!s) { if (this.met || (this.wasStars && this.guilt > 0)) { this.met = false; this.guilt = 0; this.wasStars = 0; this.calmT = this.A.T + 7.4; this.rest = 45; return 'lost'; } this.wasStars = 0; if (this.calmT > this.A.T) return 'lost'; if (this.guilt > 0) return this.A.T < this.hold ? 'shock' : 'guilt'; return null; }
    this.wasStars = s; if (!this.met && this.arrived()) this.met = true; if (!this.met) return this.A.T < this.hold ? 'shock' : this.guilt > 0 ? 'guilt' : 'watch';
    return P.searching ? 'search' : s >= 5 ? 'chase3' : s >= 3 ? 'chase2' : 'chase1';
  }
  // quiet pieces between things: by place and hour
  world() {
    const P = G.player, c = P.char, v = P.vehicle; if (G.sea && G.sea.dive) return ['deepblue', G.sea.dive.mode === 'charge' || (c.health < 40) ? 'danger' : 'a'];
    if (G.moves && G.moves.sky) return ['sky', 'fall']; if (G.moves && G.moves.open) return ['sky', 'open']; if (v && (v.kind === 'plane' || v.kind === 'heli') && v.y > 25 && !this.A.radioOn) return ['sky', v.y > 90 ? 'b' : 'a'];
    return null;
  }
  piece() { const d = (this.A.amb && this.A.amb.d) || '', n = U.uNight.value; return d === 'glades' || d === 'southdade' ? 'glades' : (d[0] === 'k' || d === 'cayo') && n < 0.6 ? 'keys' : n > 0.45 ? 'neon' : 'coast'; }

  update(dt) {
    this.guilt = Math.max(0, this.guilt - (G.police.stars ? 0 : dt)); if (!G.player || !G.save.data) return; this.t -= dt; if (this.t > 0) return; const step = 0.25 - this.t; this.t = 0.25;
    const A = this.A, B = A.band, P = G.player, v = P.vehicle, H = G.homes, nc = !!(G.clubs && G.clubs.at && P.interior === G.clubs.at && G.clubs.at.open), club = nc || !!(H && H.club && P.interior === H.club), home = !!(A.homeRadio && H && H.at && H.at.dest.k === 'unit') || !!(A.homeRadio && G.endRoad && G.endRoad.music) || !!(A.homeRadio && (P.interior || (G.mansions && G.mansions.at()))), radio = nc ? true : club ? !A.clubYT : home || !!(v && A.radioOn && (v.kind !== 'heli' || v.def.fly) && v.type !== 'bmx' && !v.destroyed);
    let want = null, quietly = false;
    if (this.demo) want = this.demo; // (somebody is trying them out in the admin cheats)
    else if (this.on && !A.paused) {
      const big = this.big(); if (big) { this.lastJob = big[0]; this.lastJobT = A.T; want = big; }
      else if (this.end && A.T < this.end.t) want = [this.end.id, this.end.vr];
      else {
        const races = G.races.active ? G.races : G.airRaces.active ? G.airRaces : null, plan = this.planning(), small = this.small(), M = G.missions.active;
        if (small) { this.lastJob = 'job'; this.lastJobT = A.T; want = ['job', small]; }
        else if (races && races.race) want = ['race', this.race(races)];
        else { const h = this.heat(); if (h) want = ['heat', h];
          else if (M && M.def.id !== 'zz' && M.step >= 0) { this.lastJob = 'job'; this.lastJobT = A.T; const f = this.fight(); if (f) this.fightT = A.T + 6; if (A.T < (this.fightT || 0)) want = ['job', 'fight']; else if (M.def.mil) want = ['job', 'tense']; else if (!radio) { want = ['job', 'calm']; quietly = true; } }
          else if (this.fight()) want = ['job', 'fight']; else if (plan) want = [plan, plan === 'job' ? 'calm' : 'plan'];
          else if (club || home || (v && radio)) want = null; else { want = this.world(); quietly = !!want; } }
      }
    } else if (A.paused && B.cur) return; // the menu is open: whatever was playing plays on
    if (!want && this.on && !this.demo && !radio && !G.cutscene.active && !A.paused) { // nothing going on
      if (B.playing && ['coast', 'neon', 'keys', 'glades'].includes(B.playing)) want = [B.playing, null]; else if (!B.cur && !B.next) { if (B.ended) { B.ended = null; this.rest = 70 + Math.random() * 90; } this.rest -= step; if (this.rest <= 0) { this.rest = 120; const p = this.piece(); want = [p, SCORES[p].form[0][0]]; } } else if (B.next) want = [B.next.S.id, B.next.vr];
    }
    if (G.cutscene.active && !want && B.cur) want = [B.playing, null];
    if (want) { const [id, vr] = want; if (vr && !(B.ended === id && (vr === 'win' || vr === 'fail' || vr === 'lost'))) { B.ended = null; const S = SCORES[id], up = (STRONG[vr] || 0) > (STRONG[B.part] || 0), known = S.vars[vr] ? vr : Object.keys(S.vars)[0]; if (this.last !== id + known || B.playing !== id && !B.next) this.go(id, known, { fast: up || vr === 'win' || vr === 'fail' }); this.last = id + known; } }
    else { if (B.cur || B.next) { B.stop(v && radio ? 1.4 : 3); } this.last = ''; }
    // the radio: under the score it goes, and comes back when that's over
    const loud = !!want && !quietly, play = radio && !loud && !(G.cutscene.active && !club), to = play ? (club ? 1.25 : home ? 0.7 : 0.62) : 0, g = A.radioOut.gain, c = A.ctx.currentTime;
    if (to !== this.rTo) { this.rTo = to; g.cancelScheduledValues(c); g.setTargetAtTime(to, c, play ? 0.5 : 0.35); if (!play) this.rOff = A.T + 2.5; }
    if (play) { const id = nc ? 'afterdark' : club ? 'undr' : FM[this.song], S = SONGS[id]; if (this.tune !== id || !A.radio.cur && !A.radio.next) { if (A.radio.cur && this.tune === id) return; if (this.tune === id && !club) { this.song = (this.song + 1) % FM.length; this.tune = null; return; } this.tune = id; this.tuneT = A.T; A.radio.play(S, S.form[0][0], { now: true }); } else if (!club && A.T - this.tuneT > 175) this.nextTrack(); }
    else if (A.radio.cur && A.T > (this.rOff || 0)) { A.radio.stop(0.3); this.tune = null; }
  }
  race(R) {
    const r = R.race, me = r.player || {}; if (R.state === 'grid' || R.state === 'idle') return 'grid'; if (R.state === 'done') return !me.dnf && R.standings().indexOf(me) < 3 ? 'win' : 'lose';
    const k = r.route ? me.s / r.route.len : me.k / r.course.rings.length; return (r.route && r.route.laps > 1 ? me.lap >= r.route.laps : k > 0.72) ? 'last' : r.t > 25 ? 'b' : 'a';
  }
}
