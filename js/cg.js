// CrazyGames. The packaged build (tools/crazygames.py) sets window.CG_BUILD and loads their SDK; everywhere else this is a
// quiet stand-in and nothing is loaded. It keeps the save in their cloud, tells them when you're really playing, follows their
// mute and chat switches, borrows your CrazyGames name, and turns servers into rooms your friends can be invited to.
import { G, bus } from './game.js';
import { safeName } from './names.js';

const late = (p, ms, or = null) => Promise.race([Promise.resolve(p).catch(() => or), new Promise((r) => setTimeout(r, ms, or))]);

class CrazyGames {
  constructor() { this.on = typeof window !== 'undefined' && !!window.CG_BUILD; this.S = null; this.noChat = false; this.mute = false; this.name = null; this.device = null; this.playing = false; this.wait = 0; this.room = ''; this.joyT = 0; }
  // before anything else: the save comes out of here
  async init() {
    if (!this.on) return;
    const S = window.CrazyGames && window.CrazyGames.SDK; if (!S) return;
    const ok = await late(S.init().then(() => true), 6000, false); if (!ok || S.environment === 'disabled') return;
    this.S = S; this.call(() => S.game.loadingStart());
    this.call(() => { this.set(S.game.settings || {}); S.game.addSettingsChangeListener((s) => this.set(s)); });
    this.call(() => { const i = S.user.systemInfo; this.device = i && i.device && i.device.type || null; });
    const u = await late(this.call(() => S.user.getUser()), 2500); if (u && u.username) this.name = safeName(String(u.username).slice(0, 16));
    bus.on('sound', (n) => { if (n === 'passed' && performance.now() > this.joyT) { this.joyT = performance.now() + 60000; this.call(() => S.game.happytime()); } });
  }
  call(f) { try { return f(); } catch (e) { console.warn('CrazyGames SDK', e); return undefined; } }
  set(s) { this.noChat = !!s.disableChat; this.mute = !!s.muteAudio; document.body.classList.toggle('nochat', this.noChat); if (G.audio) G.audio.setVolume(); }
  // ---- the save: theirs when it's there (it follows you to other devices), this browser's when it isn't
  store() { const D = this.S && this.S.data; return D && D.getItem ? D : localStorage; }
  getItem(k) { let v = null; try { v = this.store().getItem(k); } catch (e) { /* off */ } if (v === null || v === undefined) try { v = localStorage.getItem(k); } catch (e) { v = null; } return v; }
  setItem(k, v) { try { this.store().setItem(k, v); } catch (e) { localStorage.setItem(k, v); } }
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
  // "play with others" pressed on their page: into a public server with room, or open one
  async quick() {
    const N = G.net; if (N.connected) return; N.browse(); await new Promise((r) => setTimeout(r, 3500));
    const s = N.servers().filter((q) => q.n < q.max).sort((a, b) => b.n - a.n)[0]; await G.netStart(s ? { mode: 'join', code: s.code } : { mode: 'host', pub: true });
  }
  link(code) { const own = `${location.origin}${location.pathname}?join=${code}`; return (this.S && this.call(() => this.S.game.inviteLink({ join: code }))) || own; }
  // ---- every frame: are you playing, or looking at a menu? (and which room you're in)
  update(dt, paused) {
    const S = this.S; if (!S) return;
    const now = !paused && !document.hidden && !G.ui.dialogOpen && !G.minimap.isOpen && G.save.data.named; this.wait = now === this.playing ? 0 : this.wait + dt;
    if (this.wait > 0.35) { this.playing = now; this.wait = 0; this.call(() => (now ? S.game.gameplayStart() : S.game.gameplayStop())); }
    const N = G.net, room = N.connected && N.code ? `${N.code}:${N.remotes.size < 9}` : ''; if (room === this.room) return; this.room = room;
    this.call(() => (room ? S.game.updateRoom({ roomId: N.code, isJoinable: N.remotes.size < 9, inviteParams: { join: N.code } }) : S.game.leftRoom()));
  }
}
export const cg = new CrazyGames();
