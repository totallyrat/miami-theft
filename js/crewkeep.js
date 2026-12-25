// Online heists when somebody's gone for good, or the whole server is.
//  * A crew member leaves the server: the others carry on without them. If it was the leader, the next one in the crew leads.
//  * The server is gone and nobody could take over (net.js): the heist stops, for everybody the same way.
import { G, bus } from './game.js';

const RUNS = () => [G.endRoad, G.bunker, G.miaheist, G.islandRaid, G.secVan];
// who's calling the shots in this crew now
export const crewLead = (r) => r.leadNow || r.lead;
const next = (r) => [G.net.myId, ...r.mates].sort()[0];

export function keepCrews() {
  bus.on('playerLeft', (id, name) => {
    const me = G.net.myId, H = G.heists;
    // the lobby before a heist
    if (H.host && H.host.members.some((m) => m.id === id)) { H.host.members = H.host.members.filter((m) => m.id !== id); H.invitedOut.delete(id); H.showHostLobby(); H.hostBroadcast(); }
    if (H.member && H.member.leader === id) { H.member = null; H.lobby.close(); G.ui.toast(`${name} left, so the heist is off`); }
    if (H.invites.delete(id) && G.phone.updateBadge) G.phone.updateBadge();
    // a heist that's under way
    const J = H.job; if (J && J.crew === 'online' && (J.mates.delete(id) || J.leader === id)) { if ((J.boss || J.leader) === id) { J.boss = [me, ...J.mates.keys()].sort()[0]; lead(J.boss, me); } G.ui.toast(`${name} is out of the heist`); }
    for (const sys of RUNS()) {
      const r = sys && sys.run; if (!r || !r.mates || !(r.mates.includes(id) || r.lead === id)) continue;
      const was = crewLead(r); r.mates = r.mates.filter((x) => x !== id); G.ui.toast(`${name} is out of the heist`);
      if (was === id) { r.leadNow = next(r); lead(r.leadNow, me); if (r.leadNow === me && sys.takeWheel) sys.takeWheel(); }
    }
    const c = G.milops && G.milops.cur; if (c && c.mates.includes(id)) { c.mates = c.mates.filter((x) => x !== id); G.ui.toast(`${name} is out of the job`); }
  });
  bus.on('serverLost', () => { if (stopCrews('The server disconnected.')) G.net.stoppedHeist = true; });
}
function lead(id, me) { G.ui.toast(id === me ? 'You lead the heist now' : `${G.net.nameOf(id)} leads the heist now`); }

// true when there was one to stop
export function stopCrews(why) {
  const H = G.heists, M = G.missions; let any = false;
  if (H.host || H.member) { H.host = null; H.member = null; H.invitedOut.clear(); H.lobby.close(); any = true; }
  H.invites.clear();
  if (H.job && H.job.crew === 'online' && H.job.mates.size) { H.fail(why.replace(/\.$/, '')); any = true; }
  for (const sys of RUNS()) {
    const r = sys && sys.run; if (!r || !r.mates || !r.mates.length) continue; any = true; r.mates = [];
    if (M.active && M.active.def === r.def) M.fail(why); else { r.cancel = true; if (G.cutscene && G.cutscene.active) G.cutscene.skip(); if (sys.run === r) sys.end(false); }
  }
  const c = G.milops && G.milops.cur; if (c && c.mates.length) { any = true; c.mates = []; if (M.active && M.active.def === c.def) M.fail(why); else { c.cancel = true; G.milops.cur = null; } }
  return any;
}
