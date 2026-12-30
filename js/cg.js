// CrazyGames. The packaged build (tools/crazygames.py) sets window.CG_BUILD and loads their SDK; everywhere else this is a
// quiet stand-in and nothing is loaded. It keeps the save in their cloud, tells them when you're really playing, follows their
// mute and chat switches, borrows your CrazyGames name, and turns servers into rooms your friends can be invited to.
// The Full Launch build also sets window.CG_ADS. A video at a natural break (back from the hospital or the police station, a race's
// results closed), and two you can ask for (double a race's prize, a bonus in QuickBuck). Nothing in the game needs them.
import { G, bus, fmtMoney } from './game.js';
import { safeName, safePic } from './names.js';
import { MAX_PLAYERS } from './roomcore.js';

const late = (p, ms, or = null) => Promise.race([Promise.resolve(p).catch(() => or), new Promise((r) => setTimeout(r, ms, or))]);

const BONUS = 5000;
export const VIDEO = '<svg class="vid" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h18v14H3z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M10 8.800v6.400l5.600-3.200z" fill="currentColor"/></svg>';

class CrazyGames {
  constructor() { this.on = typeof window !== 'undefined' && !!window.CG_BUILD; this.S = null; this.noChat = false; this.mute = false; this.name = null; this.pic = null; this.device = null; this.playing = false; this.wait = 0; this.room = ''; this.joyT = 0;
    this.ads = this.on && !!window.CG_ADS; this.busy = false; this.adOn = false; this.blocked = false; this.t = 0; this.lastAd = -1e9; }
  // before anything else: the save comes out of here
  async init() {
    if (!this.on) return;
    const S = window.CrazyGames && window.CrazyGames.SDK; if (!S) return;
    const ok = await late(S.init().then(() => true), 6000, false); if (!ok || S.environment === 'disabled') return;
    this.S = S; this.call(() => S.game.loadingStart());
    this.call(() => { this.set(S.game.settings || {}); S.game.addSettingsChangeListener((s) => this.set(s)); });
    this.call(() => { const i = S.user.systemInfo; this.device = i && i.device && i.device.type || null; });
    const nameOf = (u) => { if (u && u.username) { this.name = safeName(u.username); this.pic = safePic(u.profilePictureUrl); } return !!(u && u.username); };
    nameOf(await late(this.call(() => S.user.getUser()), 2500));
    // a guest who logs in half-way: start again with the save of that account (nothing more is written over it from here)
    const guest = !this.name; this.call(() => S.user.addAuthListener((u) => { if (guest && G.started && nameOf(u)) { this.hold0 = true; location.reload(); } }));
    if (this.ads) Promise.resolve(this.call(() => S.ad.hasAdblock())).then((b) => { this.blocked = !!b; }).catch(() => {});
    bus.on('sound', (n) => { if (n === 'passed' && performance.now() > this.joyT) { this.joyT = performance.now() + 60000; this.call(() => S.game.happytime()); } });
  }
  call(f) { try { return f(); } catch (e) { console.warn('CrazyGames SDK', e); return undefined; } }
  set(s) { this.noChat = !!s.disableChat; this.mute = !!s.muteAudio; document.body.classList.toggle('nochat', this.noChat); if (this.mute && G.voice) G.voice.stop(); if (G.audio) G.audio.setVolume(); }
  // ---- the save: theirs when it's there (it follows you to other devices), this browser's when it isn't
  store() { const D = this.S && this.S.data; return D && D.getItem ? D : localStorage; }
  getItem(k) { let v = null; try { v = this.store().getItem(k); } catch (e) { /* off */ } if (v === null || v === undefined) try { v = localStorage.getItem(k); } catch (e) { v = null; } return v; }
  setItem(k, v) { if (this.hold0) return; try { this.store().setItem(k, v); } catch (e) { localStorage.setItem(k, v); } }
  removeItem(k) { try { this.store().removeItem(k); } catch (e) { /* off */ } localStorage.removeItem(k); }
  // ---- the world is up
  ready() {
    const S = this.S; if (!S) return; this.call(() => S.game.loadingStop());
    const code = (p) => { let c = p; if (typeof c === 'string') try { c = JSON.parse(c); } catch (e) { /* a plain code */ } if (c && typeof c === 'object') c = c.join || c.roomId; return typeof c === 'string' && /^[A-Z0-9]{4}$/i.test(c) ? c.toUpperCase() : null; };
    const join = async (c) => { if (!c || G.net.code === c) return; if (G.net.connected) G.net.leave(); await G.netStart({ mode: 'join', code: c }); };
    this.call(() => S.game.addJoinRoomListener((p) => join(code(p))));
    const c = this.call(() => code(S.game.inviteParams)) || this.call(() => (S.game.getInviteParam ? code(S.game.getInviteParam('join')) : null));
    if (c) setTimeout(join, 800, c); else if (this.call(() => S.game.isInstantMultiplayer)) setTimeout(() => this.quick(), 800);
  }
  // "play with others" pressed on their page: into a public server with room for your friends too, or open one. (Their rule: a room of
  // your own, or for games with 20 players a public one. Either way friends can join you from the first moment)
  async quick() {
    const N = G.net, wait = (ms) => new Promise((r) => setTimeout(r, ms)); if (N.connected) return; N.browse();
    for (let i = 0; i < 14 && !(N.browsing && N.browsing.ready); i++) await wait(200); await wait(700);
    const s = N.servers().filter((q) => q.max - q.n >= 4).sort((a, b) => b.n - a.n)[0];
    if (s && !N.connected) await G.netStart({ mode: 'join', code: s.code });
    if (!N.connected) await G.netStart({ mode: 'host', pub: true }); // (nobody there, or it filled up just now)
    if (!G.minimap.isOpen) N.stopBrowsing();
  }
  link(code) { const own = `${location.origin}${location.pathname}?join=${code}`; return (this.S && this.call(() => this.S.game.inviteLink({ join: code }))) || own; }
  // ---- videos
  get quiet() { return this.mute || this.adOn; }                                   // no sound: they muted us, or a video has sound of its own
  get hold() { return this.busy && !(G.net && G.net.connected); }                  // the game stands still (online the others play on)
  filter(I) { if (!this.busy) return; for (const k in I.pressed) I.pressed[k] = false; I.slot = -1; I.fireHeld = I.aimHeld = I.firePressed = I.wheelieHeld = I.stoppieHeld = false; I.move.x = I.move.y = I.look.x = I.look.y = 0; }
  veil(on) { let v = this.veilEl; if (!v) { v = this.veilEl = document.createElement('div'); v.id = 'advid'; v.innerHTML = '<i></i><p>Loading video</p>'; document.body.appendChild(v); } v.classList.toggle('on', on); v.classList.toggle('play', this.adOn); }
  // resolves true when it was watched to the end
  video(kind) {
    const S = this.S; if (!S || !this.ads || this.busy) return Promise.resolve(false);
    this.busy = true; this.veil(true); if (this.playing) { this.playing = false; this.call(() => S.game.gameplayStop()); }
    return new Promise((res) => {
      let wait = 0; const sound = () => { if (G.audio) G.audio.setVolume(); if (this.adOn && window.speechSynthesis) speechSynthesis.cancel(); };
      const end = (ok) => { clearTimeout(wait); this.busy = this.adOn = false; sound(); this.veil(false); this.lastAd = ok ? performance.now() : this.lastAd; res(ok); };
      wait = setTimeout(() => { if (!this.adOn) end(false); }, 20000); // (they always answer; this is for a lost connection)
      try { S.ad.requestAd(kind, { adStarted: () => { this.busy = this.adOn = true; sound(); this.veil(true); }, adFinished: () => end(true), adError: (e) => { const c = e && e.code; if (c === 'adsDisabled' || c === 'adsDisabledBasicLaunch') this.ads = false; if (c === 'adblock') this.blocked = true; end(false); } }); } catch (e) { console.warn('CrazyGames SDK', e); end(false); }
    });
  }
  // a break in the game. They decide whether there really is one (3 minutes apart at least); we leave the first minutes and the tutorial alone
  midgame() { if (this.ads && this.S && this.t > 180 && G.save.data.tut === undefined && G.save.data.nit === undefined && G.save.data.nitDue === undefined && !(G.net && G.net.connected) && performance.now() - this.lastAd > 170000) this.video('midgame'); }
  // the ones you ask for: is there one to offer?
  since() { return (Date.now() - (G.save.data.adT || 0)) / 60000; }
  canOffer() { return !!(this.ads && this.S && !this.blocked && !this.busy); }
  async reward(n, what) {
    const ok = await this.video('rewarded'); if (!ok) { G.ui.toast(this.blocked ? 'Videos don\'t play with an ad blocker on' : 'No video right now. Try again later'); return false; }
    G.save.data.adT = Date.now(); G.save.dirty(); if (G.qb) G.qb.receive(n, 'CrazyGames', what); else G.save.addMoney(n); return true;
  }
  async bonus() { if (this.canOffer() && this.since() >= 15) await this.reward(BONUS, 'Video bonus'); if (G.phone.open) G.phone.render(); }
  // the card in QuickBuck
  card(btn) {
    if (!this.ads || !this.S) return ''; const left = Math.ceil(15 - this.since());
    return `<div class="cd adc"><h2>${fmtMoney(BONUS)} bonus</h2><p>${this.blocked ? 'Videos don\'t play with an ad blocker on. Everything else works as always.' : left > 0 ? `Next one in ${left} min.` : 'For watching a video ad. Any job or race pays too.'}</p>${this.blocked || left > 0 ? '' : btn(`${VIDEO} Watch video`, 'adcash', null, 'wide')}</div>`;
  }
  // ---- every frame: are you playing, or looking at a menu? (and which room you're in)
  update(dt, paused) {
    const S = this.S; if (!S) return;
    if (this.playing) this.t += dt;
    const now = !this.busy && !paused && !document.hidden && !G.ui.dialogOpen && !G.minimap.isOpen && G.save.data.named; this.wait = now === this.playing ? 0 : this.wait + dt;
    if (this.wait > 0.35) { this.playing = now; this.wait = 0; this.call(() => (now ? S.game.gameplayStart() : S.game.gameplayStop())); }
    const N = G.net, room = N.connected && N.code ? `${N.code}:${N.remotes.size < MAX_PLAYERS - 1}` : ''; if (room === this.room) return; this.room = room;
    this.call(() => (room ? S.game.updateRoom({ roomId: N.code, isJoinable: N.remotes.size < MAX_PLAYERS - 1, inviteParams: { join: N.code } }) : S.game.leftRoom()));
  }
}
export const cg = new CrazyGames();
