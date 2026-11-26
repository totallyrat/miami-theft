// The two newer storylines. Same chapter system as Tony's, but told mostly through walk-and-talk scenes:
// San Fuerarara (Fuera Streets) and Reba McReba (the Gold Coast Federal Reserve job).
import { G, dist, rand } from './game.js';
import { poiToWorld, FUERA } from './map.js';
import { routePath } from './crew.js';

// ---------------------------------------------------------------- places
const pat = () => G.map.poi('patio');
const hq = () => pat().hq;
const hd = () => G.city.hideout;
const resP = () => G.map.poi('reserve');
const res = () => resP().reserve;
const hop = () => G.map.poi('hopcity');
const at = (x, z, label) => () => ({ x, z, label });
const road = (x, z, label) => () => { const r = G.map.nearestRoad(x, z); return { x: r.x, z: r.z, label }; };
const xz = (p, label) => () => { const v = typeof p === 'function' ? p() : p; return { x: v[0], z: v[1], label }; };
const gate = (label = 'El Patio') => () => ({ x: hq().gate[0], z: hq().gate[1], label });
const hideoutDoor = (label = 'Pier 9 (the hideout)') => () => ({ x: hd().door[0], z: hd().door[1], label });
const yawOf = (p) => p.yaw;
const M = () => G.missions.active;
// a spot just outside the nearest wall of an ordinary building (for tags)
function wallNear(x, z, label = 'Wall') {
  return () => {
    let best = null, bd = 1e18;
    for (const q of G.map.buildings) {
      if (q.home || q.mansion) continue;
      const cx = Math.max(q.x0, Math.min(x, q.x1)), cz = Math.max(q.z0, Math.min(z, q.z1));
      const d = (cx - x) ** 2 + (cz - z) ** 2;
      if (d < bd) { bd = d; best = q; }
    }
    const b = best, cl = (v, a0, a1) => Math.max(a0 + 1, Math.min(v, a1 - 1));
    // the face on the side of the target point (or the closest face if the point is inside)
    const dW = x - b.x0, dE = b.x1 - x, dN = z - b.z0, dS = b.z1 - z;
    let face = x < b.x0 ? 'W' : x > b.x1 ? 'E' : z < b.z0 ? 'N' : z > b.z1 ? 'S' : null;
    if (!face) { const m = Math.min(dW, dE, dN, dS); face = m === dW ? 'W' : m === dE ? 'E' : m === dN ? 'N' : 'S'; }
    if (face === 'W') return { x: b.x0 - 0.8, z: cl(z, b.z0, b.z1), label };
    if (face === 'E') return { x: b.x1 + 0.8, z: cl(z, b.z0, b.z1), label };
    if (face === 'N') return { x: cl(x, b.x0, b.x1), z: b.z0 - 0.8, label };
    return { x: cl(x, b.x0, b.x1), z: b.z1 + 0.8, label };
  };
}
// in front of the player (for actors who walk up to you)
const ahead = (d = 3, side = 0) => { const pc = G.player.char; return [pc.x + Math.sin(pc.yaw) * d + Math.cos(pc.yaw) * side, pc.z + Math.cos(pc.yaw) * d - Math.sin(pc.yaw) * side]; };
const BARRACUDA = 'gangster';

// ================================================================= SAN FUERARARA
export const GANG = [
  // -------------------------------------------------------------- 1
  { id: 'gang1', title: 'New Blood', meet: 'scene', contact: 'chato', pay: 2000,
    where: () => { const p = pat(); const r = G.map.nearestRoad(p.doorX + 48, p.doorZ - 10); return { x: r.x, z: r.z, label: 'Fuera Streets' }; },
    desc: 'Meet San Fuerarara. Take back Cuervo Street.',
    buddies: [{ id: 'chato', model: 'homie2', fromScene: 'chato' }],
    *scene(S) {
      const H = hq(), p = pat(), py = yawOf(p);
      // the family, already inside
      S.actor('santo', 'boss', H.chair[0], H.chair[1], py, { sit: [H.chair[0], H.chair[1], 0.15, py] });
      S.actor('flaco', 'homie3', H.pool[0], H.pool[1], py + 2, { act: 'think' });
      S.actor('homie', 'homie1', H.couch[0][0], H.couch[0][1], py, { sit: [H.couch[0][0], H.couch[0][1], 0.15, py], style: 1 });
      const [cx, cz] = ahead(3.2, 1.2);
      S.actor('chato', 'homie2', cx, cz, G.player.char.yaw + Math.PI, { act: 'lean', keepAfter: true });
      yield* S.talk([
        ['chato', "Ey! You're the one from across the tracks? The guy Tony keeps bragging about?"],
        ['you', "Tony brags about me?"],
        ['chato', "Nah, I'm messing with you. Nobody tells Tony nothing. Chato. San Fuerarara."],
        ['chato', "Walk with me. Hands where the homies can see them. They're friendly. Mostly."],
      ]);
      const there = S.lead('chato', [...routePath(cx, cz, H.gate[0], H.gate[1]), H.yard, H.door, H.inside], { waitFor: 11 });
      yield* S.talk([
        ['chato', "This is Fuera Streets. The city forgot about us, so we stopped asking it for stuff."],
        ['chato', "Rent's cheap, the tacos are the best in Florida, and the cops only come when somebody's already dead."],
        ['you', "And the Barracudas?"],
        ['chato', "Salazar's fish. They want the corners, the docks, everything. They tag over our walls like it's a joke."],
        ['chato', "Santo doesn't think it's a joke."],
      ]);
      yield there;
      yield S.walk('chato', H.santo[0] + 1.3, H.santo[1] + 1.2);
      S.face('chato', 'santo');
      yield S.near(H.santo[0], H.santo[1], 4);
      yield* S.talk([
        ['santo', "So. You're the one."],
        ['chato', "Found him wandering by the arch, jefe. Didn't even get robbed. That's talent."],
        ['flaco', "Or he's a cop."],
        ['santo', "Flaco. Play your game."],
        ['santo', "Here's how this works. In Fuera Streets we don't ask where you come from. We ask what you do."],
        ['santo', "The Barracudas painted over our wall on Cuervo Street last night. Their boys are still standing there, laughing."],
        ['you', "Not for long."],
        ['santo', "Go with Chato. Run them off. Put our name back on the wall. Then we talk."],
      ]);
    },
    steps: [
      { type: 'kill', loc: road(-1590, 130, 'Cuervo Street'), count: 4, model: BARRACUDA, text: 'Run the Barracudas off Cuervo Street (Chato has your back)' },
      { type: 'tag', spots: [wallNear(-1580, 110, 'Barracuda tag'), wallNear(-1600, 175, 'Barracuda tag')], text: 'Put San Fuerarara back on the walls', msg: "Now paint over their junk. Two walls. Make it pretty." },
      { type: 'goto', loc: gate(), text: 'Head back to El Patio', msg: 'Santo wants to see you. Let\'s go.' },
      { type: 'scene', loc: gate(), *scene(S) {
        const H = hq(), p = pat();
        S.actor('santo', 'boss', H.door[0], H.door[1], yawOf(p), { act: 'listen' });
        yield S.walk('santo', H.yard[0], H.yard[1]);
        yield* S.talk([
          ['santo', "I heard. Two walls, four fish, nobody of ours hurt."],
          ['chato', "He paints like a kindergarten, jefe. But he shoots good."],
          ['santo', "You're not family. Not yet. But you're welcome in Fuera Streets."],
          ['santo', "Chato will call you. Go."],
        ]);
      } },
    ],
    outro: "Welcome to Fuera Streets.", noPayout: true },

  // -------------------------------------------------------------- 2
  { id: 'gang2', title: 'Low and Slow', meet: 'call', contact: 'chato', pay: 2500,
    where: () => ({ x: hop().doorX, z: hop().doorZ, label: 'Hop City Customs' }),
    intro: ["My cousin Lupe runs Hop City Customs. Guess who dropped off a candy-red lowrider for new hydraulics?", "Hammerhead. The Barracudas' lieutenant. Meet me at Hop City, we're taking it."],
    desc: 'Steal Hammerhead\'s lowrider from Hop City and bring it to El Patio.',
    buddies: [{ id: 'chato', model: 'homie2' }],
    steps: [
      { type: 'scene', loc: () => ({ x: hop().doorX, z: hop().doorZ, label: 'Hop City Customs' }), *scene(S) {
        const h = hop(), [dx, dz] = h.desk;
        const lupe = S.actor('lupe', 'cit13', dx, dz + 1.2, yawOf(h), { act: 'listen', style: 1 });
        const ch = G.crew.get('chato');
        if (ch) S.actor('chato', null, 0, 0, 0, { adopt: ch });
        yield S.near(dx, dz, 6);
        yield* S.talk([
          ['lupe', "Chato. And you brought a friend. Is this the guy?"],
          ['chato', "This is the guy. Where's the fish's car?"],
          ['lupe', "Out front. Red, chrome wires, a Barracuda on the hood. Pink slip says Hammerhead. Ugly name, nice car."],
          ['lupe', "I already put in the switches. Hold the WHEELIE button and she dances. Don't scratch the paint, it's three coats of candy."],
          ['you', "And if Hammerhead comes looking?"],
          ['lupe', "Then I tell him a skinny thief stole it. Which is true."],
        ]);
        void lupe;
      } },
      { type: 'steal', vtype: 'lowrider', paint: 0xc0392b, loc: () => { const h = hop(); const [x, z] = poiToWorld(h, 8, h.D / 2 + 5); return { x, z, label: "Hammerhead's lowrider" }; }, text: "Take Hammerhead's lowrider" },
      { type: 'bring', loc: gate('El Patio'), text: 'Drive it to El Patio (hold WHEELIE to hop)', msg: "Ha! Low and slow, homie. El Patio. Make it bounce." },
      { type: 'scene', loc: gate(), *scene(S) {
        const H = hq(), p = pat();
        S.actor('santo', 'boss', H.yard[0] - 2, H.yard[1], yawOf(p), { act: 'listen' });
        const ch = G.crew.get('chato'); if (ch) S.actor('chato', null, 0, 0, 0, { adopt: ch });
        yield* S.talk([
          ['santo', "Hammerhead's car. In my yard."],
          ['chato', "Fresh switches too, jefe. Lupe says hi."],
          ['santo', "Keep it. Every San Fuerarara needs a ride. And Hammerhead needs to learn to walk."],
          ['santo', "It's in your garage. Zamazama Car brings it anywhere."],
        ]);
      } },
    ],
    reward: () => { G.save.garageAdd('lowrider', 0xc0392b); },
    outro: 'Keep the car.', noPayout: true },

  // -------------------------------------------------------------- 3
  { id: 'gang3', title: 'Follow the Money', meet: 'scene', contact: 'santo', pay: 3500,
    where: gate('El Patio'), desc: 'Follow Chato to a money pickup at the docks. Help him when it goes wrong.',
    buddies: [{ id: 'chato', model: 'homie2', fromScene: 'chato' }],
    *scene(S) {
      const H = hq(), p = pat(), py = yawOf(p);
      S.actor('santo', 'boss', H.yard[0] + 2, H.yard[1], py, { act: 'listen' });
      S.actor('chato', 'homie2', H.cars[0][0] + 1.5, H.cars[0][1], py + Math.PI / 2, { act: 'lean', keepAfter: true });
      yield S.near(H.yard[0], H.yard[1], 6);
      yield* S.talk([
        ['santo', "Every month a man named Ramón pays us for the Allapattah docks. This month he's late."],
        ['chato', "Ramón's never late. Ramón loves us."],
        ['santo', "That's why I'm nervous. Chato drives. You follow. Stay back unless it goes bad."],
        ['chato', "And if it goes bad?"],
        ['santo', "Then it goes bad for them."],
      ]);
    },
    steps: [
      { type: 'follow', who: 'chato', drive: true, vtype: 'lowrider', paint: 0x0f7a5a, mode: 'escort', to: road(-1040, -760, 'Allapattah docks'), text: 'Follow Chato to the docks (get a car)',
        lines: [[4, 'chato', "Keep up! I don't stop at red lights. Nobody in Fuera does."], [18, 'chato', "Ramón makes his money moving boxes nobody asks about. We make sure nobody asks."], [34, 'chato', "If you see a car full of fish, honk twice. Actually don't. That's a terrible plan."], [55, 'chato', "Almost there. Act natural. Natural for you, not for me."]] },
      { type: 'scene', loc: road(-1040, -760, 'Allapattah docks'), *scene(S) {
        const ch = G.crew.get('chato'); if (ch) S.actor('chato', null, 0, 0, 0, { adopt: ch });
        const [rx, rz] = ahead(6, -2);
        const ramon = S.actor('ramon', 'cit08', rx, rz, 0, { act: 'listen' });
        S.face('ramon', 'player');
        yield* S.talk([
          ['chato', "Ramón! My favorite accountant. Where's the money?"],
          ['ramon', "Chato... listen. They made me an offer. A Barracuda offer."],
          ['chato', "A what?"],
          ['ramon', "The kind you can't refuse. I'm sorry, chico. They say hello."],
        ]);
        S.walk('ramon', rx + 40, rz + 40, { speed: 5 });
        yield 1.2;
        void ramon;
      } },
      { type: 'defend', perWave: 4, waves: 2, model: BARRACUDA, loc: road(-1040, -760, 'Allapattah docks'), text: "It's an ambush. Fight them off with Chato", waveText: 'Barracudas!' },
      { type: 'pickup', loc: road(-1040, -755, 'The money bag'), text: 'Grab the money bag Ramón dropped' },
      { type: 'goto', loc: gate(), text: 'Bring the money to El Patio', msg: "Ramón, Ramón... Santo's gonna be so disappointed. Let's go home." },
    ],
    outro: "Ramón is going to have a very long year.", noPayout: true },

  // -------------------------------------------------------------- 4
  { id: 'gang4', title: 'Paint the Town', meet: 'call', contact: 'santo', pay: 3000,
    where: () => { const p = pat(); return { x: p.doorX, z: p.doorZ, label: 'El Patio' }; },
    intro: ["The Barracudas think Allapattah is theirs because their name is on every wall.", "Names can be painted over. Take Chato, take a can, and paint the town green. The cops will come. Lose them."],
    desc: 'Tag four walls in Barracuda territory, then lose the heat.',
    buddies: [{ id: 'chato', model: 'homie2' }],
    steps: [
      { type: 'tag', heat: true, spots: [wallNear(-880, -520, 'Allapattah wall'), wallNear(-1000, -680, 'Chop shop alley'), wallNear(-780, -640, 'Wynwood edge'), wallNear(-940, -300, 'Red Road warehouse')], text: 'Tag Barracuda walls in Allapattah', msg: 'Four walls. Green and gold. Make them cry.' },
      { type: 'lose', text: 'Lose the cops', msg: "Art is never appreciated in its own time. Lose the cops!" },
    ],
    outro: "I drove past. Very pretty. Very green.", noPayout: false },

  // -------------------------------------------------------------- 5
  { id: 'gang5', title: 'The Rat', meet: 'scene', contact: 'santo', pay: 4000,
    where: gate('El Patio'), desc: 'Somebody in the family talks to the cops. Tail Flaco.',
    *scene(S) {
      const H = hq(), p = pat(), py = yawOf(p);
      S.actor('santo', 'boss', H.chair[0], H.chair[1], py, { sit: [H.chair[0], H.chair[1], 0.15, py] });
      S.actor('chato', 'homie2', H.couch[1][0], H.couch[1][1], py, { sit: [H.couch[1][0], H.couch[1][1], 0.15, py], style: 1 });
      S.actor('lupe', 'cit13', H.bar[0], H.bar[1], py + Math.PI / 2, { act: 'listen', style: 1 });
      S.actor('flaco', 'homie3', H.pool[0], H.pool[1], py + 2, { act: 'think', keepAfter: true });
      yield S.near(H.inside[0], H.inside[1], 5);
      yield* S.talk([
        ['santo', "Sit down. Or stand. Just listen."],
        ['santo', "Ramón knew we were coming. The cops knew about Cuervo Street before it happened. Somebody talks."],
        ['lupe', "Not me. I don't even talk to my mother."],
        ['chato', "Not me, jefe! I can't keep a secret long enough to sell it."],
        ['flaco', "It's probably him. The new guy. We don't know anything about him."],
        ['santo', "Flaco. Go get us tacos."],
        ['flaco', "Now? Fine. Fine. Tacos."],
      ]);
      S.walk('flaco', H.door[0], H.door[1], { speed: 1.6 });
      yield 2.5;
      yield* S.talk([
        ['santo', "He's been nervous for a week. Follow him. Don't let him see you."],
        ['santo', "If he goes to the taco truck, buy me two al pastor. If he goes somewhere else... we'll know."],
      ]);
    },
    steps: [
      { type: 'follow', adopt: 'flaco', model: 'homie3', mode: 'tail', via: () => [hq().yard, hq().gate], to: at(FUERA.x1 - 8, 260, 'the old rail line'), text: 'Tail Flaco. Stay back, but don\'t lose him', spotted: 'Flaco spotted you and ran.', lost: 'You lost Flaco.' },
      { type: 'scene', *scene(S) {
        const f = M() && M().sceneActors && M().sceneActors.flaco;
        const fx = f ? f.x : FUERA.x1 - 8, fz = f ? f.z : 260;
        if (f) S.actor('flaco', null, 0, 0, 0, { adopt: f });
        S.actor('reyes', 'cop', fx + 14, fz + 6, -2, {});
        yield S.walk('reyes', fx + 1.5, fz + 0.5);
        S.face('reyes', 'flaco'); S.face('flaco', 'reyes');
        yield* S.talk([
          ['reyes', "You're late, Flaco. You have names for me?"],
          ['flaco', "Santo moves the dock money Thursdays. The new guy, he works for Tony too. That's all, I swear."],
          ['reyes', "That's not all. That's never all. Keep talking and you keep breathing."],
          ['flaco', "...wait. Somebody's there. ¡Ay no!"],
        ]);
        G.police.set(2);
      } },
      { type: 'kill', adopt: 'flaco', loc: at(FUERA.x1 - 8, 260, 'Flaco'), count: 1, boss: { name: 'Flaco', hp: 70, model: 'homie3' }, text: 'Flaco pulled a gun. Stop him' },
      { type: 'lose', text: 'Reyes called it in. Lose the cops', msg: 'Captain Reyes. Of course. Lose them and come home.' },
    ],
    outro: "Flaco. Twelve years. Ah, well.", noPayout: false },

  // -------------------------------------------------------------- 6
  { id: 'gang6', title: 'Block Party', meet: 'scene', contact: 'santo', pay: 5000,
    where: gate('El Patio'), desc: 'Party at El Patio. Then the Barracudas crash it.',
    buddies: [{ id: 'chato', model: 'homie2', fromScene: 'chato' }, { id: 'homieA', model: 'homie1', fromScene: 'homie' }, { id: 'homieB', model: 'homie3', fromScene: 'homie2' }],
    *scene(S) {
      const H = hq(), p = pat(), py = yawOf(p);
      S.actor('santo', 'boss', H.grill[0], H.grill[1] + 1, py, { act: 'smoke' });
      S.actor('lupe', 'cit13', H.table[0], H.table[1] + 1, py, { act: 'dance', style: 2 });
      S.actor('homie', 'homie1', H.yard[0] - 3, H.yard[1] + 2, py, { act: 'dance', style: 0, keepAfter: true });
      S.actor('homie2', 'homie3', H.yard[0] + 3, H.yard[1] + 2, py + 3, { act: 'dance', style: 3, keepAfter: true });
      S.actor('chato', 'homie2', H.yard[0], H.yard[1] - 2, py + Math.PI, { act: 'dance', style: 1, keepAfter: true });
      yield S.near(H.yard[0], H.yard[1], 7);
      yield* S.talk([
        ['chato', "There he is! The man who stole Hammerhead's car and found our rat in the same week!"],
        ['santo', "Tonight we eat. Tonight we dance. Tomorrow we worry."],
        ['lupe', "Come on, dance with us. Nobody's watching. Okay, everybody's watching."],
      ]);
      S.act('chato', 'dance', 1); S.act('santo', 'listen', 0);
    },
    steps: [
      { type: 'dance', seconds: 6, text: 'Dance in the yard' },
      { type: 'defend', perWave: 4, waves: 3, model: BARRACUDA, loc: gate('El Patio'), text: 'Drive-by! Defend El Patio with the family', waveText: 'Barracudas at the gate!', onStart: () => G.ui.bigText('DRIVE-BY', '#ff3b3b', 'Get down!') },
      { type: 'scene', *scene(S) {
        const H = hq(), p = pat(), py = yawOf(p);
        S.actor('santo', 'boss', H.table[0], H.table[1], py, { sit: [H.table[0], H.table[1], 0.15, py], style: 0 });
        S.actor('lupe', 'cit13', H.table[0] + 1.2, H.table[1] + 0.8, py + 3.4, { act: 'think' });
        const ch = G.crew.get('chato'); if (ch) S.actor('chato', null, 0, 0, 0, { adopt: ch });
        yield S.near(H.table[0], H.table[1], 6);
        yield* S.talk([
          ['lupe', "Hold still, jefe. It's a scratch. A big scratch."],
          ['santo', "Hammerhead. He's done talking. So are we."],
          ['chato', "Say the word."],
          ['santo', "Tomorrow. Everybody. We end this."],
        ]);
      } },
    ],
    outro: "They shot at our party. Our party.", noPayout: true },

  // -------------------------------------------------------------- 7
  { id: 'gang7', title: 'Fuera Forever', meet: 'scene', contact: 'santo', pay: 25000,
    where: gate('El Patio'), desc: 'Take the fight to Hammerhead at the docks. With the whole family.',
    buddies: [{ id: 'chato', model: 'homie2', fromScene: 'chato', gun: 'smg' }, { id: 'homieA', model: 'homie1', fromScene: 'homie' }, { id: 'lupe', model: 'cit13', fromScene: 'lupe' }],
    *scene(S) {
      const H = hq(), p = pat(), py = yawOf(p);
      S.actor('santo', 'boss', H.map[0] + 0.8, H.map[1] + 0.6, py + Math.PI, { act: 'point' });
      S.actor('chato', 'homie2', H.map[0] - 1.5, H.map[1] + 2.5, py + 2.6, { act: 'listen', style: 1, keepAfter: true });
      S.actor('lupe', 'cit13', H.map[0] + 1.6, H.map[1] + 2.6, py + 3.6, { act: 'listen', keepAfter: true });
      S.actor('homie', 'homie1', H.map[0], H.map[1] + 3.4, py + Math.PI, { act: 'listen', style: 1, keepAfter: true });
      yield S.near(H.map[0], H.map[1] + 2, 5);
      yield* S.talk([
        ['santo', "Hammerhead keeps the Barracudas' guns and money in a warehouse at the Allapattah docks. Here."],
        ['santo', "Three vans full. Eight men. Him."],
        ['lupe', "I'm coming. Don't argue."],
        ['chato', "Nobody argues with Lupe. That's how you lose fingers."],
        ['santo', "You lead this. I can't run with this leg, and they'd rather follow you anyway."],
        ['you', "We'll be back by dinner."],
        ['santo', "Bring everybody back. That's the job."],
      ]);
    },
    steps: [
      { type: 'goto', loc: road(-1100, -760, "Hammerhead's warehouse"), text: "Take the family to Hammerhead's warehouse" },
      { type: 'kill', loc: road(-1100, -760, 'Hammerhead'), count: 8, model: BARRACUDA, boss: { name: 'Hammerhead', hp: 280, model: 'gangster', weapon: 'rifle' }, text: 'Take out Hammerhead and his crew' },
      { type: 'destroy', vtype: 'van', paint: 0x1b3a5c, count: 3, loc: road(-1110, -790, 'Barracuda vans'), text: "Blow up the Barracudas' vans" },
      { type: 'lose', text: 'Lose the cops', msg: 'The whole dock is on fire! Go go go!' },
      { type: 'scene', loc: gate(), *scene(S) {
        const H = hq(), p = pat(), py = yawOf(p);
        S.actor('santo', 'boss', H.yard[0], H.yard[1] - 1, py, { act: 'listen' });
        for (let i = 0; i < 4; i++) S.actor('h' + i, ['homie1', 'homie2', 'homie3', 'cit13'][i], H.yard[0] - 4 + i * 2.6, H.yard[1] + 3, py + Math.PI, { act: 'celebrate', style: i });
        yield S.near(H.yard[0], H.yard[1], 7);
        yield* S.talk([
          ['santo', "Everybody came back."],
          ['santo', "The Barracudas are finished in Fuera Streets. Because of you."],
          ['santo', "So listen. From today you don't need to ask anybody anything here. You're San Fuerarara. Familia."],
          ['santo', "Wear the colors. Lupe left them in your wardrobe."],
        ]);
        S.act('santo', 'celebrate');
        yield 2;
      } },
    ],
    reward: () => { G.ui.toast('🟢 Fuera colors unlocked in your wardrobe. The homies have your back now.'); },
    outro: 'Familia.', noPayout: true },
];

// ================================================================= REBA McREBA: THE BIG ONE
export const REBA = [
  // -------------------------------------------------------------- 1
  { id: 'reba1', title: 'A Girl Named Reba', meet: 'scene', contact: 'reba', pay: 1500,
    where: hideoutDoor('Pier 9'), desc: 'Meet Reba McReba at the docks. Case the Gold Coast Federal Reserve.',
    *scene(S) {
      const h = hd();
      S.actor('knuckles', 'crew', h.tbRight[0], h.tbRight[1], -Math.PI / 2, { act: 'listen', style: 1 });
      const [rx, rz] = [h.door[0] + 3, h.door[1] - 1];
      S.actor('reba', 'reba', rx, rz, Math.PI, { act: 'lean' });
      yield* S.talk([
        ['reba', "You're the new face. Good. Faces are what I need."],
        ['you', "Who's asking?"],
        ['reba', "Reba. Reba McReba. Yes, really. Walk with me."],
      ]);
      const there = S.lead('reba', [h.inside, [h.board[0] + 1.2, h.board[1] + 1.4]], { waitFor: 9 });
      yield* S.talk([
        ['reba', "Twenty-two jobs. Never caught, never photographed, never paid a lawyer."],
        ['reba', "That's Knuckles. He doesn't talk much. He doesn't need to."],
        ['knuckles', "Hey."],
      ]);
      yield there;
      S.face('reba', 'player');
      yield* S.talk([
        ['reba', "The Gold Coast Federal Reserve. Forty million in gold bars, one vault, the best security south of Atlanta."],
        ['reba', "Guards at the doors, bars on the back hall, a time-locked vault. Every camera in there knows my face."],
        ['reba', "Nobody knows yours. Walk in. Look around. Count the guards, find the gate, find the vault."],
        ['knuckles', "And don't touch your gun in there. They shoot first."],
      ]);
    },
    steps: [
      { type: 'scout', spots: [() => ({ x: res().front[0], z: res().front[1], label: 'The front steps' }), () => ({ x: res().hall[0], z: res().hall[1], label: 'The grand hall' }), () => { const [gx, gz] = res().gateAt, p = resP(); return { x: gx + Math.sin(p.yaw) * 2.5, z: gz + Math.cos(p.yaw) * 2.5, label: 'The security gate' }; }, () => ({ x: res().guardPosts[2][0], z: res().guardPosts[2][1], label: 'A guard post' })], text: 'Case the Reserve. Keep your gun holstered', msg: 'Front steps, the hall, the back gate, one guard post. Stay calm.' },
      { type: 'goto', loc: hideoutDoor(), text: 'Head back to Pier 9', msg: 'Nice and easy. Come back to the docks.' },
      { type: 'scene', loc: hideoutDoor(), *scene(S) {
        const h = hd();
        S.actor('reba', 'reba', h.board[0] - 1, h.board[1] + 0.8, 0, { act: 'point' });
        S.actor('knuckles', 'crew', h.board[0] + 2, h.board[1] + 1.4, -2.6, { act: 'listen', style: 1 });
        yield S.near(h.board[0], h.board[1] + 2, 6);
        yield* S.talk([
          ['you', "Six guards in the hall. Bars on the back door. The vault's behind those."],
          ['reba', "The bars run off the security office. One terminal. Someone who can talk to computers could lift them in a minute."],
          ['knuckles', "Pixel."],
          ['reba', "Pixel. The best hacker in Miami. Problem: the Barracudas want him too. I'll send you where he's hiding."],
        ]);
      } },
    ],
    outro: 'Good eyes.', noPayout: true },

  // -------------------------------------------------------------- 2
  { id: 'reba2', title: 'Pixel', meet: 'call', contact: 'reba', pay: 2500,
    where: hideoutDoor('Pier 9'),
    intro: ["Pixel is hiding in Wynwood with a laptop and a Barracuda price on his head.", "Get to him before they do. Bring him to Pier 9 in one piece. Fingers especially."],
    desc: 'Find Pixel in Wynwood and get him to the hideout alive.',
    steps: [
      { type: 'goto', loc: road(-330, -660, 'Wynwood'), text: 'Find Pixel in Wynwood' },
      { type: 'scene', loc: road(-330, -660, 'Pixel'), *scene(S) {
        const [px, pz] = ahead(4, 1.5);
        S.actor('pixel', 'cit03', px, pz, 0, { act: 'type', keepAfter: true });
        S.face('pixel', 'player');
        yield* S.talk([
          ['pixel', "Don't shoot! I'm a very small target! Wait. Reba sent you?"],
          ['you', "Reba sent me. Let's go."],
          ['pixel', "Great. Love that. One thing: I may have borrowed a Barracuda bank account. They may have noticed. They're very close."],
        ]);
      } },
      { type: 'kill', loc: road(-330, -660, 'Barracudas'), count: 5, model: BARRACUDA, text: 'Barracudas! Protect Pixel', addBuddy: { id: 'pixel', model: 'cit03', fromScene: 'pixel' } },
      { type: 'goto', loc: hideoutDoor(), text: 'Get Pixel to Pier 9', msg: "Okay, I'm alive. Docks? Docks. Drive smooth, I get carsick." },
      { type: 'scene', loc: hideoutDoor(), *scene(S) {
        const h = hd();
        const p = G.crew.get('pixel'); if (p) { G.crew.remove('pixel', true); S.actor('pixel', null, 0, 0, 0, { adopt: p }); S.walk('pixel', h.pc[0], h.pc[1]); }
        S.actor('reba', 'reba', h.tbFront[0], h.tbFront[1], 0, { act: 'listen' });
        yield S.near(h.inside[0], h.inside[1], 7);
        yield* S.talk([
          ['reba', "Pixel. You look terrible."],
          ['pixel', "Thank you. I've been shot at. Is that my station? Three monitors? Reba, you shouldn't have."],
          ['pixel', "Give me the Reserve's security terminal for forty seconds and those bars go up. Keep the guards off me."],
          ['reba', "That's the plan. Next we need wheels."],
        ]);
        S.act('pixel', 'type');
      } },
    ],
    outro: 'One down.', noPayout: true },

  // -------------------------------------------------------------- 3
  { id: 'reba3', title: 'Wheels', meet: 'scene', contact: 'reba', pay: 3000,
    where: hideoutDoor('Pier 9'), desc: 'Win the best getaway driver in Miami in a race.',
    *scene(S) {
      const h = hd();
      S.actor('reba', 'reba', h.tbFront[0], h.tbFront[1], 0, { act: 'listen', style: 1 });
      S.actor('knuckles', 'crew', h.tbRight[0], h.tbRight[1], -Math.PI / 2, { act: 'listen', style: 1 });
      S.actor('pixel', 'cit03', h.pc[0], h.pc[1], -Math.PI / 2, { act: 'type' });
      yield S.near(h.tbFront[0], h.tbFront[1], 6);
      yield* S.talk([
        ['reba', "Every job dies in the getaway. We need the best driver in Miami."],
        ['knuckles', "Wheels."],
        ['pixel', "Wheels only works for people who beat him. Nobody beats him. It's his whole personality."],
        ['reba', "So beat him. He's waiting on Brickell Avenue. Race him to the Port."],
      ]);
    },
    steps: [
      { type: 'goto', loc: road(-160, 560, 'Brickell Avenue'), text: 'Meet Wheels on Brickell Avenue' },
      { type: 'scene', loc: road(-160, 560, 'Wheels'), *scene(S) {
        const [wx, wz] = ahead(4, -1);
        S.actor('wheels', 'cit10', wx, wz, 0, { act: 'lean' });
        S.face('wheels', 'player');
        yield* S.talk([
          ['wheels', "So you're Reba's new face. Cute."],
          ['wheels', "Brickell to the Port. Every checkpoint. Beat my time and I drive for you. Lose and you buy me dinner."],
          ['you', "Hope you like losing."],
          ['wheels', "Clock's running, sweetheart. Get a car."],
        ]);
      } },
      { type: 'race', time: 105, text: "Beat Wheels' time to the Port", points: [[-160, 480], [-160, 160], [110, 150], [400, 150], [420, 300], [471, 362]] },
      { type: 'scene', *scene(S) {
        const [wx, wz] = ahead(6, 2);
        S.actor('wheels', 'cit10', wx, wz, 0, { act: 'listen', style: 1 });
        yield S.walk('wheels', ...ahead(2.4, 0.8));
        S.face('wheels', 'player');
        yield* S.talk([
          ['wheels', "Okay. Okay. That was... fine. That was good."],
          ['wheels', "I'm in. I want twenty percent and the radio."],
          ['you', "You get the radio."],
        ]);
      } },
    ],
    outro: 'The crew grows.', noPayout: true },

  // -------------------------------------------------------------- 4
  { id: 'reba4', title: 'The Inside Man', meet: 'call', contact: 'reba', pay: 3000,
    where: () => ({ x: res().front[0], z: res().front[1], label: 'The Reserve' }),
    intro: ["The vault is on a time lock. The manager, Mr. Whitmore, carries the override card.", "He drives home to Coconut Grove at six. Tail him. Don't let him see you. Then ask nicely for the card."],
    desc: "Tail the Reserve's manager home and take his override card.",
    steps: [
      { type: 'follow', drive: true, vtype: 'sedan', paint: 0xe0e0e8, model: 'cit05', mode: 'tail', from: () => ({ x: res().front[0], z: res().front[1] }), to: road(-60, 790, 'Coconut Grove'), text: 'Tail Mr. Whitmore (stay back, keep him in sight)', spotted: 'Whitmore spotted you and called security.', lost: 'You lost Whitmore.' },
      { type: 'scene', *scene(S) {
        const L = M() && M().lastLeader;
        const [mx, mz] = L ? [L.x, L.z] : ahead(3);
        S.actor('manager', 'cit05', mx, mz, 0, { act: 'shrug' });
        yield S.near(mx, mz, 4);
        S.face('manager', 'player');
        yield* S.talk([
          ['manager', "Can I help y... oh. Oh no. You're one of those."],
          ['you', "The override card, Mr. Whitmore."],
          ['manager', "Take it! Take it, it's company property anyway, I've never liked the company!"],
          ['manager', "I'm calling the police the second you leave. It's company policy. I'm sorry."],
        ]);
        G.police.set(2);
      } },
      { type: 'lose', text: 'Lose the cops' },
      { type: 'goto', loc: hideoutDoor(), text: 'Bring the card to Pier 9', msg: 'The card! You beautiful thief. Come home.' },
    ],
    outro: 'Card acquired.', noPayout: false },

  // -------------------------------------------------------------- 5
  { id: 'reba5', title: 'Heavy Metal', meet: 'scene', contact: 'reba', pay: 4000, req: 'drill',
    where: hideoutDoor('Pier 9'), desc: 'Take an armored truck from its guards. Knuckles comes along.',
    buddies: [{ id: 'knuckles', model: 'crew', fromScene: 'knuckles', gun: 'shotgun' }],
    *scene(S) {
      const h = hd();
      S.actor('knuckles', 'crew', h.rack[0], h.rack[1], -Math.PI / 2, { act: 'listen', style: 1, keepAfter: true });
      S.actor('reba', 'reba', h.tbRight[0], h.tbRight[1], -Math.PI / 2, { act: 'listen' });
      yield S.near(h.rack[0] - 2, h.rack[1], 6);
      yield* S.talk([
        ['knuckles', "We go in loud. Loud needs armor."],
        ['reba', "That's the most he's said all month. He means a Gruppe armored truck. One drives Brickell every afternoon."],
        ['knuckles', "Three guards. I take two."],
        ['reba', "You'll also need a drill for the vault. Hammer Depot on Zamazama sells them. Don't buy the cheap one."],
      ]);
    },
    steps: [
      { type: 'goto', loc: road(-200, 400, 'The armored truck'), text: 'Find the armored truck on Brickell' },
      { type: 'kill', loc: road(-200, 400, 'Truck guards'), count: 3, model: 'cop', text: 'Take out the truck guards' },
      { type: 'steal', vtype: 'van', paint: 0x2c3e50, loc: road(-200, 400, 'Armored truck'), text: 'Take the armored truck' },
      { type: 'bring', loc: hideoutDoor(), text: 'Drive it to Pier 9', msg: "Bring it home. Gently. It's heavy." },
      { type: 'scene', loc: hideoutDoor(), *scene(S) {
        const h = hd();
        S.actor('reba', 'reba', h.inside[0], h.inside[1] - 2, 0, { act: 'listen' });
        S.actor('pixel', 'cit03', h.pc[0], h.pc[1], -Math.PI / 2, { act: 'type' });
        S.actor('wheels', 'cit10', h.sofa[0], h.sofa[1], Math.PI, { sit: [h.sofa[0], h.sofa[1], 0.15, Math.PI], style: 1 });
        yield S.near(h.inside[0], h.inside[1], 7);
        yield* S.talk([
          ['reba', "Card. Hacker. Driver. Armor. Muscle. And a face."],
          ['wheels', "And a radio."],
          ['reba', "Tomorrow night we take the Big One. Get some sleep. Bring the drill."],
        ]);
      } },
    ],
    outro: 'Everything is ready.', noPayout: true },

  // -------------------------------------------------------------- 6
  { id: 'reba6', title: 'The Big One', meet: 'scene', contact: 'reba', pay: 250000, req: 'drill',
    where: hideoutDoor('Pier 9'), desc: 'Rob the Gold Coast Federal Reserve with the crew.',
    buddies: [{ id: 'reba', model: 'reba', fromScene: 'reba', gun: 'smg' }, { id: 'knuckles', model: 'crew', fromScene: 'knuckles', gun: 'shotgun' }, { id: 'pixel', model: 'cit03', fromScene: 'pixel' }],
    *scene(S) {
      const h = hd();
      S.actor('reba', 'reba', h.tbBack[0], h.tbBack[1], 0, { act: 'point', keepAfter: true });
      S.actor('knuckles', 'crew', h.tbRight[0], h.tbRight[1], -Math.PI / 2, { act: 'listen', style: 1, keepAfter: true });
      S.actor('pixel', 'cit03', h.tbLeft[0], h.tbLeft[1], Math.PI / 2, { act: 'think', keepAfter: true });
      S.actor('wheels', 'cit10', h.tbFront[0] + 1.4, h.tbFront[1] + 0.6, Math.PI, { act: 'listen' });
      yield S.near(h.tbFront[0], h.tbFront[1], 6);
      yield* S.talk([
        ['reba', "Last time, everybody listens. We walk in the front. Six guards. They go down fast."],
        ['pixel', "I take the security office. Forty seconds and the back bars lift. Forty. Don't let anybody shoot me during them."],
        ['knuckles', "Nobody shoots Pixel."],
        ['reba', "Then the vault. You drill, we bag. Wheels waits out front in the van."],
        ['wheels', "Engine running. Radio on. Tell the cops I said hi."],
        ['reba', "In and out. Forty million. Masks on."],
        ['you', "Let's go make history."],
      ]);
    },
    steps: [
      { type: 'goto', loc: () => ({ x: res().front[0], z: res().front[1], label: 'The Reserve' }), text: 'Go to the Gold Coast Federal Reserve with the crew' },
      { type: 'kill', loc: () => ({ x: res().hall[0], z: res().hall[1], label: 'The guards' }), count: 6, model: 'cop', text: 'Take down the guards in the hall', onStart: () => { G.police.set(2); G.ui.bigText('THE BIG ONE', '#29f0ff', 'Masks on'); } },
      { type: 'hack', loc: () => ({ x: res().terminal[0], z: res().terminal[1], label: 'Security terminal' }), who: 'pixel', yaw: () => resP().yaw - Math.PI / 2, seconds: 40, label: 'Pixel is hacking', enemies: 3, every: 10, model: 'swat', hp: 110, gun: 'rifle', indoor: null, text: 'Cover Pixel while he lifts the security gate', onStart: (a) => { const s = a.def.steps[a.step]; s.indoor = res().hall; }, onDone: () => { G.heist.openGate(); G.ui.toast('🔓 The bars are up! Get to the vault'); } },
      { type: 'vault', bank: 'reserve', unlock: true, loc: () => ({ x: res().vaultDoor[0], z: res().vaultDoor[1], label: 'The vault' }), text: 'Drill the vault (equip your drill and hold USE)' },
      { type: 'loot', count: 8, text: 'Grab the gold and the cash' },
      { type: 'steal', vtype: 'van', paint: 0x2c3e50, loc: () => ({ x: res().front[0], z: res().front[1], label: "Wheels' van" }), text: "Get to the van out front. Wheels moved over, you're driving", onStart: () => G.police.set(4) },
      { type: 'lose', text: 'Lose the cops', msg: 'GO GO GO!' },
      { type: 'goto', loc: hideoutDoor(), text: 'Back to Pier 9', vehicle: true },
      { type: 'scene', loc: hideoutDoor(), *scene(S) {
        const h = hd();
        const keep = ['reba', 'knuckles', 'pixel'].map((id) => { const c = G.crew.get(id); if (c) G.crew.remove(id, true); return [id, c]; });
        for (const [id, c] of keep) if (c) S.actor(id, null, 0, 0, 0, { adopt: c });
        S.actor('wheels', 'cit10', h.inside[0] + 2, h.inside[1] - 1, 0, { act: 'celebrate' });
        yield 0.5;
        S.walkPath('reba', [[h.tbRight[0] + 0.9, h.tbFront[1] + 0.6], [h.tbRight[0] + 0.9, h.tbBack[1]], h.tbBack]); S.walk('knuckles', h.tbRight[0], h.tbRight[1]); S.walk('pixel', h.tbFront[0] - 1.2, h.tbFront[1] + 0.3);
        yield S.near(h.tbFront[0], h.tbFront[1], 7);
        S.act('pixel', 'celebrate'); S.act('knuckles', 'count');
        yield* S.talk([
          ['pixel', "WE DID IT. We did it! I'm never doing that again. When's the next one?"],
          ['knuckles', "Forty million."],
          ['wheels', "Thirty-nine. I scratched the van."],
          ['reba', "Twenty-two jobs and this is the first one I'll remember. Your cut. Two hundred and fifty thousand, clean."],
          ['reba', "Lie low. Spend it slowly. And when I call again... answer."],
        ]);
        S.act('reba', 'wave');
        yield 2;
        for (const [id, c] of keep) if (c) G.npc.remove(c);
      } },
    ],
    outro: 'The Big One.', noPayout: true },
];
void rand; void dist;
