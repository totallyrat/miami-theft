// The heist board: pick a job, how you go in and who comes along. Opened from the planning wall in a warehouse, a base
// or an office (heists.js: openBoard).
import { G, escapeHtml as E } from './game.js';
import { ico } from './icons.js';

const LOOK = { // the colours each job wears on the board
  casino: ['#b81e6e', '#4a1a6a'], spree: ['#1f8f6a', '#1c3f5a'], gov: ['#2a66b8', '#2a2470'], mil: ['#7a8a2e', '#2c4030'], ai: ['#c2432e', '#4a1c3c'], island: ['#0f8fa8', '#1c2f6e'], van: ['#c27a1e', '#4c2a3c'],
};
// what every job says about itself: name, a line for the list, the take, how hot it gets (1-5) and the details
export function jobInfo(kind, H) {
  const M = G.milops, IR = G.islandRaid;
  return {
    casino: () => ({ n: 'The Flamingo Casino Heist', s: 'Two floors under the casino', take: 'Up to $1,000,000', hot: 4, p: 'The vault sits two floors under the delivery garage: cash, gold and diamonds. You need both consoles at the vault door to get in, and two minutes is all you get inside.' }),
    spree: () => ({ n: 'Store Spree', s: 'Four stores in one run', take: '$16,000 + the tills', hot: 2, p: 'Hit four stores in a row, then get back here with everything. Quick money, plenty of heat, no planning.' }),
    gov: () => ({ n: 'The Government Raid', s: 'The vault under Government Tower', take: 'Up to $3,000,000', hot: 5, p: 'Gold, bearer bonds and classified drives. Security is tighter than the casino, and your fake IDs only get you past the lobby.' }),
    mil: () => ({ n: 'Military Ops', s: M ? M.boardTitle() : '', take: 'Paid per chapter', hot: 3, p: M ? M.boardText() : '' }),
    ai: () => ({ n: 'The AI Takedown', s: 'One time only', take: 'The city, back', hot: 5, p: G.aitakedown ? G.aitakedown.boardText() : '' }),
    island: () => ({ n: 'The Island Raid', s: 'Cayo Negro, out in the bay', take: IR && IR.first() ? '$2,000,000 each' : '$600,000 to $1,500,000', hot: 4, p: IR ? IR.boardText() : '' }),
    van: () => ({ n: 'Security Van Takedown', s: 'An armored truck between two banks', take: '$300,000 to $600,000', hot: 3, p: G.secVan ? G.secVan.boardText() : '' }),
  }[kind]();
}

const HOW = {
  casino: [['stealth', 'mask', 'Stealthy', 'Staff uniforms and a QuickBuck van. Through three security checks: walk, keep your gun away, stand on the pads.'], ['loud', 'rifle', 'Loud', 'Rifles and shotguns. In through the front door and shoot your way down. Expect the whole Miami PD.']],
  gov: [['stealth', 'mask', 'Stealthy', 'Suits and fake IDs for the lobby. After that: vents, a locked fire door, lasers, and staying out of sight.'], ['loud', 'rifle', 'Loud', 'In the front door with everything you have. Three floors of guards, SWAT when the clock runs out.']],
  island: [['stealth', 'mask', 'Stealthy', 'Guards with vision cones and two searchlight towers. Take them down from behind, leave nobody lying in the open.'], ['loud', 'rifle', 'Loud', 'Fight up from the beach, burn through the vault door with a thermal charge, hold the corridor.']],
};

export function openHeistBoard(H, w, kinds, { LINEUPS, OFFICE_JOBS, JOBS }) {
  const st = H.plan || (H.plan = { kind: 'casino', approach: 'stealth', crew: 'solo', lineup: 'pros' }), port = !!G.save.data.port;
  kinds = kinds.filter((k) => (k === 'mil' ? G.milops : k === 'ai' ? G.aitakedown : k === 'island' ? G.islandRaid : k === 'van' ? G.secVan : true));
  if (!kinds.includes(st.kind)) st.kind = kinds[0];
  if (!st.entry || (st.entry === 'sub' && !port)) st.entry = port ? 'sub' : 'boat';
  const net = G.net && G.net.connected, others = net ? G.net.remoteList().length : 0;
  const why = G.police.stars > 0 ? 'Lose the cops first' : G.missions && G.missions.active ? 'Finish your job first' : (G.races && G.races.active) || (G.airRaces && G.airRaces.active) ? 'You are in a race' : null;
  const card = (key, val, icon, label, sub, dis) => `<button class="pb-c${st[key] === val ? ' on' : ''}" data-k="${key}" data-v="${val}"${dis ? ' disabled' : ''}>${ico(icon)}<span><b>${label}</b><small>${sub}</small></span><i>${ico('check')}</i></button>`;
  const sect = (t, cards) => `<section><h3>${t}</h3><div class="pb-g">${cards.join('')}</div></section>`;
  const ofc = () => OFFICE_JOBS.includes(st.kind);
  const draw = () => {
    const k = st.kind, J = jobInfo(k, H), c = LOOK[k];
    if (ofc() && st.crew === 'bots') st.crew = 'solo'; if (k === 'mil' && st.crew === 'bots') st.crew = 'solo'; if (!net && st.crew === 'online') st.crew = 'solo';
    const parts = [];
    if (HOW[k]) parts.push(sect('How do you go in?', HOW[k].map((h) => card('approach', ...h))));
    if (k === 'island') parts.push(sect('Your way there', [
      card('entry', 'sub', 'map', 'The Moray', port ? 'Your submarine drops you in the sea grotto and waits there.' : 'Buy Cutler Point Port to use the submarine.', !port),
      card('entry', 'boat', 'people', 'The supply boat', 'Overalls on, in with the crates from the Port of Miami.'),
      card('entry', 'heli', 'bolt', 'Helicopter', 'Land on the south beach. Rotors near the house wake everybody.')]));
    if (k === 'ai') parts.push(sect('Who comes along?', [`<button class="pb-c on" disabled>${ico('hand')}<span><b>Just you</b><small>LUMEN listens to every phone in Miami, so this one is solo.</small></span><i>${ico('check')}</i></button>`]));
    else parts.push(sect('Who comes along?', [
      card('crew', 'solo', 'hand', 'Just you', k === 'casino' || k === 'gov' ? 'You carry one bag and work both consoles with a relay.' : 'Nobody to split with.'),
      ...(k === 'mil' || ofc() ? [] : [card('crew', 'bots', 'people', 'Hired crew', 'Pick them up around town first. They carry bags and take a cut.')]),
      card('crew', 'online', 'online', 'Online crew', net ? `Opens a lobby. ${others ? `${others} other player${others > 1 ? 's' : ''} on this server.` : 'Nobody else is on this server yet.'}` : 'Join or start a server first (Map, Online tab).', !net)]));
    if (st.crew === 'bots') parts.push(sect('Which crew?', LINEUPS.map((l) => card('lineup', l.id, 'star', l.name, `${l.members.map((m) => m.name).join(', ')}. ${Math.round(l.cut * 100)}% each. ${E(l.desc)}`))));
    const tag = [HOW[k] ? (st.approach === 'loud' ? 'Loud' : 'Stealthy') : null, k === 'ai' || st.crew === 'solo' ? 'Solo' : st.crew === 'bots' ? LINEUPS.find((l) => l.id === st.lineup).name : 'Online crew'].filter(Boolean).join(', ');
    return `<div class="pb" style="--a:${c[0]};--b:${c[1]}">
      <nav><header><small>${E(w.name)}</small><b>Heist board</b></header><div class="pb-jobs">${kinds.map((q) => { const j = jobInfo(q, H); return `<button class="pb-j${q === k ? ' on' : ''}" data-k="kind" data-v="${q}" style="--a:${LOOK[q][0]};--b:${LOOK[q][1]}"><b>${E(j.n)}</b><small>${E(j.s)}</small></button>`; }).join('')}</div></nav>
      <main><div class="pb-top"><h2>${E(J.n)}</h2><div class="pb-take"><span>The take<b>${E(J.take)}</b></span><span>Heat<b class="pb-heat">${[1, 2, 3, 4, 5].map((i) => `<u${i <= J.hot ? ' class="on"' : ''}>${ico('star')}</u>`).join('')}</b></span></div></div>
        <div class="pb-body"><p>${E(J.p)}</p>${parts.join('')}</div>
        <footer><span>${why ? `<b class="pb-why">${E(why)}</b>` : `<small>Your plan</small><b>${E(tag)}</b>`}</span><button class="pb-go" data-go${why ? ' disabled' : ''}>${st.crew === 'online' && k !== 'ai' ? 'Open the lobby' : 'Start the heist'}</button></footer></main></div>`;
  };
  const start = () => {
    G.ui.closeDialog();
    const plan = Object.assign({}, st), k = plan.kind;
    if ((k === 'mil' || OFFICE_JOBS.includes(k)) && plan.crew === 'bots') plan.crew = 'solo';
    if (k === 'mil' && G.milops) plan.ch = G.milops.chapter;
    if (k === 'ai') plan.crew = 'solo';
    if (k === 'island') { plan.port = port; if (plan.entry === 'sub' && !port) plan.entry = 'boat'; }
    if (k === 'van' && G.secVan) { plan.route = G.secVan.pickRoute(); plan.take = G.secVan.rollTake(); }
    if (plan.crew === 'online') H.hostLobby(w, plan); else H.start(w, plan);
  };
  void JOBS;
  G.ui.dialog(`<div class="pb-host">${draw()}</div>`, (root) => {
    const host = root.querySelector('.pb-host');
    host.addEventListener('click', (e) => {
      if (e.target.closest('[data-go]')) { start(); return; }
      const b = e.target.closest('[data-k]'); if (!b || b.disabled) return;
      const body = host.querySelector('.pb-body'), jobs = host.querySelector('.pb-jobs'), top = b.dataset.k === 'kind' ? 0 : body.scrollTop, jx = jobs.scrollLeft, jy = jobs.scrollTop;
      st[b.dataset.k] = b.dataset.v; host.innerHTML = draw();
      host.querySelector('.pb-body').scrollTop = top; const j2 = host.querySelector('.pb-jobs'); j2.scrollLeft = jx; j2.scrollTop = jy;
    });
  }, 'board');
}
