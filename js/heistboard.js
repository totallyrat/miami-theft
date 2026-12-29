// What every heist says about itself: the texts, the ways in, how it goes step by step, and what stops you from starting.
// The big screens in the warehouses and the bases draw it (heistscreen.js); the office's planning screen opens it as a
// window (openHeistBoard).
import { G, escapeHtml as E } from './game.js';
import { ico } from './icons.js';

export const LOOK = { // the colours each job wears on the board
  casino: ['#b81e6e', '#4a1a6a'], spree: ['#1f8f6a', '#1c3f5a'], gov: ['#2a66b8', '#2a2470'], mil: ['#7a8a2e', '#2c4030'], ai: ['#c2432e', '#4a1c3c'], island: ['#0f8fa8', '#1c2f6e'], van: ['#c27a1e', '#4c2a3c'],
};
// what every job says about itself: name, a line for the list, the take, how hot it gets (1-5) and the details
export function jobInfo(kind, H) {
  const M = G.milops, IR = G.islandRaid;
  return {
    casino: () => ({ n: 'The Flamingo Casino Heist', s: 'Two floors under the casino', take: 'Up to $1,000,000', hot: 4, p: 'The vault sits two floors under the delivery garage: cash, gold and diamonds. Two panels, held together, open the vault. Shut the door again within two minutes and nobody knows you were there.' }),
    spree: () => ({ n: 'Store Spree', s: 'Four stores in one run', take: '$16,000 + the tills', hot: 2, p: 'Hit four stores in a row, then get back here with everything. Quick money, plenty of heat, no planning.' }),
    gov: () => ({ n: 'The Government Raid', s: 'The vault under Government Tower', take: 'Up to $3,000,000', hot: 5, p: 'Gold, bearer bonds and classified drives. Security is tighter than the casino, and your fake IDs only get you past the lobby.' }),
    mil: () => ({ n: 'Military Ops', s: M ? M.boardTitle() : '', take: 'Paid per chapter', hot: 3, p: M ? M.boardText() : '' }),
    ai: () => ({ n: 'The AI Takedown', s: 'One time only', take: 'The city, back', hot: 5, p: G.aitakedown ? G.aitakedown.boardText() : '' }),
    island: () => ({ n: 'The Island Raid', s: 'Cayo Negro, out in the bay', take: IR && IR.first() ? '$2,000,000 each' : '$600,000 to $1,500,000', hot: 4, p: IR ? IR.boardText() : '' }),
    van: () => ({ n: 'Security Van Takedown', s: 'An armored truck between two banks', take: '$300,000 to $600,000', hot: 3, p: G.secVan ? G.secVan.boardText() : '' }),
  }[kind]();
}

export const HOW = {
  casino: [['stealth', 'mask', 'Stealthy', 'Staff uniforms and a QuickBuck van. Through three security checks: walk, keep your gun away, stand on the pads.'], ['loud', 'rifle', 'Loud', 'Rifles and shotguns. In through the front door and fight your way down. Expect the whole Miami PD.']],
  gov: [['stealth', 'mask', 'Stealthy', 'Suits and fake IDs for the lobby. After that: vents, a locked fire door, lasers, and staying out of sight.'], ['loud', 'rifle', 'Loud', 'In the front door with everything you have. Three floors of guards, SWAT when the clock runs out.']],
  island: [['stealth', 'mask', 'Stealthy', 'Guards with vision cones and two searchlight towers. Take them down from behind, leave nobody lying in the open.'], ['loud', 'rifle', 'Loud', 'Fight up from the beach, burn through the vault door with a thermal charge, hold the corridor.']],
};

// how it goes, step by step: [icon, title, text]
export function stepsOf(kind, loud) {
  const S = {
    casino: () => (loud ? [
      ['rifle', 'Gear up', 'Rifle, shotgun and vests from the lockers in the warehouse.'], ['door', 'Front doors', 'Straight into the Flamingo, all the way to STAFF ONLY at the back.'],
      ['use', 'Two floors down', 'B1, then B2. Every guard down there is armed.'], ['lock', 'Two panels', 'Held together they open the vault. Alone, a relay holds one for you. SWAT comes after two minutes.'], ['car', 'Get away', 'Lose the cops, then back to the warehouse.']] : [
      ['car', 'QuickBuck van', 'Get in outside. Drive it into the casino parking and down to P2.'], ['eye', 'Three ID checks', 'Stand on the yellow pad. Your staff ID is good for all three.'],
      ['bolt', 'The lasers', 'In front of the vault. Wait until they go dark, then cross.'], ['lock', 'Two panels', 'Held together they open the vault. Alone, clip your relay on one, then hold the other.'], ['door', 'Shut the door', 'Within two minutes, or the alarm goes off. Then walk back to the van.']]),
    gov: () => (loud ? [
      ['rifle', 'Gear up', 'Rifle, shotgun and vests from the lockers in the planning room.'], ['car', 'Government Tower', 'The black SUV takes you there. In through the front doors.'],
      ['use', 'Three floors', 'Lobby, security floor, vault. They fight on every one.'], ['lock', 'Two panels', 'Held together they open the vault. Alone, a relay holds one for you. SWAT comes after 2:30.'], ['door', 'Get away', 'Back up, out the front, lose the cops, home to the base.']] : [
      ['car', 'The black SUV', 'It waits by the lift. Drive to Government Tower and walk in.'], ['eye', 'One ID check', 'Your ID opens the lobby check and no other door in the building.'],
      ['use', 'Around the rest', 'The restroom vent or the fire door, then a vent or the lasers.'], ['lock', 'Two panels', 'Held together they open the vault. Alone, clip your relay on one, then hold the other.'], ['door', 'Shut the door', 'Within 2:30, or the alarm goes off. Then back the way you came.']]),
    spree: () => [['car', 'Any car', 'Take whatever is fast and has room for the money.'], ['cash', 'Four stores', 'Aim at the cashier, take the money, on to the next marker.'], ['clock', 'Eight minutes', 'Finish all four inside that and there is a bonus.'], ['home', 'Home', 'Lose the cops first, then back here.']],
    mil: () => [['map', 'Follow the marker', 'Every chapter starts at the yellow marker on your map.'], ['eye', 'Read the goal', 'It stands at the top of your screen, one step at a time.'], ['home', 'Come back', 'The next chapter waits on this screen.']],
    ai: () => [['chat', 'Pixel calls the shots', 'Listen to the calls. Every step comes from there.'], ['eye', 'LUMEN is watching', 'Cameras and drones count as eyes.'], ['bolt', 'Pull the plug', 'Get to the core and shut it down.']],
    island: () => (loud ? [['map', 'Get to Cayo Negro', 'By sub, by supply boat or by helicopter.'], ['rifle', 'Up from the beach', 'Cover to cover. The towers have searchlights.'], ['lock', 'The vault door', 'Set the thermal charge and hold the corridor.'], ['cash', 'Fill the bags', 'Take the main target first.'], ['door', 'Off the island', 'Boat or helicopter, then home.']] : [['map', 'Get to Cayo Negro', 'By sub, by supply boat or by helicopter.'], ['eye', 'Stay out of sight', 'Mind the cones and the searchlights. Take guards from behind.'], ['lock', 'The vault', 'Find the code, open it quietly.'], ['cash', 'Fill the bags', 'Take the main target first.'], ['door', 'Off the island', 'The way you came, or any boat at the pier.']]),
    van: () => [['map', 'Find the truck', 'It drives between two banks. The marker follows it.'], ['car', 'Stop it', 'Ram it, block it or shoot the tyres.'], ['cash', 'Open the back', 'Deal with the crew, blow the doors, take the bags.'], ['home', 'Get away', 'Lose the cops, then back to the office.']],
  };
  return S[kind] ? S[kind]() : [];
}
// what stops you from starting right now (or null)
export const blocker = () => (G.police.stars > 0 ? 'Lose the cops first' : G.missions && G.missions.active ? 'Finish your job first' : (G.races && G.races.active) || (G.airRaces && G.airRaces.active) ? 'You are in a race' : null);
export const planOf = (H) => H.plan || (H.plan = { kind: 'casino', approach: 'stealth', crew: 'solo', lineup: 'pros' });
// put the plan right for the job it is for
export function tidyPlan(H, kinds, OFFICE_JOBS) {
  const st = planOf(H), port = !!G.save.data.port, net = G.net && G.net.connected;
  if (!kinds.includes(st.kind)) st.kind = kinds[0];
  if (!st.entry || (st.entry === 'sub' && !port)) st.entry = port ? 'sub' : 'boat';
  if (st.crew === 'bots' && (st.kind === 'mil' || OFFICE_JOBS.includes(st.kind))) st.crew = 'solo';
  if (st.crew === 'online' && !net) st.crew = 'solo';
  return st;
}
// what the job gets told when it starts
export function finalPlan(st) {
  const plan = Object.assign({}, st), k = plan.kind, port = !!G.save.data.port;
  if (k === 'mil' && G.milops) plan.ch = G.milops.chapter;
  if (k === 'ai') plan.crew = 'solo';
  if (k === 'island') { plan.port = port; if (plan.entry === 'sub' && !port) plan.entry = 'boat'; }
  if (k === 'van' && G.secVan) { plan.route = G.secVan.pickRoute(); plan.take = G.secVan.rollTake(); }
  return plan;
}

export function openHeistBoard(H, w, kinds, { LINEUPS, OFFICE_JOBS, JOBS }) {
  const port = !!G.save.data.port;
  kinds = kinds.filter((k) => (k === 'mil' ? G.milops : k === 'ai' ? G.aitakedown : k === 'island' ? G.islandRaid : k === 'van' ? G.secVan : true));
  const st = tidyPlan(H, kinds, OFFICE_JOBS);
  const net = G.net && G.net.connected, others = net ? G.net.remoteList().length : 0, why = blocker();
  const card = (key, val, icon, label, sub, dis) => `<button class="pb-c${st[key] === val ? ' on' : ''}" data-k="${key}" data-v="${val}"${dis ? ' disabled' : ''}>${ico(icon)}<span><b>${label}</b><small>${sub}</small></span><i>${ico('check')}</i></button>`;
  const sect = (t, cards) => `<section><h3>${t}</h3><div class="pb-g">${cards.join('')}</div></section>`;
  const ofc = () => OFFICE_JOBS.includes(st.kind);
  const draw = () => {
    const k = st.kind, J = jobInfo(k, H), c = LOOK[k];
    tidyPlan(H, kinds, OFFICE_JOBS);
    const parts = [sect('How it goes', stepsOf(k, st.approach === 'loud').map(([ic, n, t], i) => `<div class="pb-c pb-step">${ico(ic)}<span><b>${i + 1}. ${n}</b><small>${t}</small></span></div>`))];
    if (HOW[k]) parts.push(sect('How do you go in?', HOW[k].map((h) => card('approach', ...h))));
    if (k === 'island') parts.push(sect('Your way there', [
      card('entry', 'sub', 'map', 'The Moray', port ? 'Your submarine drops you in the sea grotto and waits there.' : 'Buy Cutler Point Port to use the submarine.', !port),
      card('entry', 'boat', 'people', 'The supply boat', 'Overalls on, in with the crates from the Port of Miami.'),
      card('entry', 'heli', 'bolt', 'Helicopter', 'Land on the south beach. Rotors near the house wake everybody.')]));
    if (k === 'ai') parts.push(sect('Who comes along?', [`<button class="pb-c on" disabled>${ico('hand')}<span><b>Just you</b><small>LUMEN listens to every phone in Miami, so this one is solo.</small></span><i>${ico('check')}</i></button>`]));
    else parts.push(sect('Who comes along?', [
      card('crew', 'solo', 'hand', 'Just you', k === 'casino' || k === 'gov' ? 'You carry one bag. A relay holds one vault panel while you hold the other.' : 'Nobody to split with.'),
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
    const plan = finalPlan(st);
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
