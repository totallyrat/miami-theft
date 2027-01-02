// Miami Theft — boot + main loop.
import * as THREE from './three.js';
import { G, bus, clamp, rand, fmtMoney, escapeHtml } from './game.js';
import { Renderer, autoQuality, QUALITY, U, qualityTier } from './render.js';
import { poiToWorld } from './map.js';
import { buildMap } from './map.js';
import { City } from './city.js';
import { loadModelPack, buildPedModels, MODELS } from './models.js';
import { Input } from './input.js';
import { CharRenderer, ALL_PEOPLE } from './characters.js';
import { Vehicles, VEH, SkidMarks } from './vehicles.js';
import { hasCar } from './cars.js';
import { settle } from './seating.js';
import { Weapons } from './weapons.js';
import { Player } from './player.js';
import { NPCs } from './npc.js';
import { StreetLife } from './streetlife.js';
import { Police } from './police.js';
import { Places } from './places.js';
import { Drones } from './drones.js';
import { Missions } from './missions.js';
import { Save } from './save.js';
import { Audio } from './audio.js';
import { UI, resumeStudio } from './ui.js';
import { Voice } from './voice.js';
import { Minimap } from './minimap.js';
import { Phone } from './phone.js';
import { Net } from './net.js';
import { Coop } from './coop.js';
import { Social } from './social.js';
import { Attach } from './attach.js';
import { Tutorial } from './tutorial.js';
import { NewInTown } from './newintown.js';
import { Cover } from './cover.js';
import { WorldTap } from './worldtap.js';
import { FaceTime } from './facetime.js';
import { Garages } from './garage.js';
import { Cutscenes } from './cutscene.js';
import { TrafficLights } from './npc.js';
import { Homes } from './buildings.js';
import { Offices } from './offices.js';
import { Story } from './story.js';
import { TonyStory } from './tonystory.js';
import { Fuera } from './fuera.js';
import { Scenes } from './scenes.js';
import { Crew } from './crew.js';
import { Casino } from './casino.js';
import { Ragdolls } from './ragdoll.js';
import { Metro } from './metro.js';
import { Airport } from './airport.js';
import { Airfields } from './airfields.js';
import { Takedown } from './takedown.js';
import { Traffic } from './mia.js';
import { Terminal } from './terminallive.js';
import { AutoShops } from './autoshop.js';
import { Races } from './races.js';
import { RaceShow } from './raceshow.js';
import { Groups } from './groups.js';
import { AirRaces } from './airrace.js';
import { Heists } from './heists.js';
import { keepCrews } from './crewkeep.js';
import { Admin } from './admin.js';
import { Bases } from './bases.js';
import { Doors } from './doors.js';
import { addCityDoors } from './citydoors.js';
import { MilOps } from './milops.js';
import { Ride } from './ride.js';
import { QuickBuck } from './quickbuck.js';
import { Billboards } from './billboards.js';
import { AITakedown } from './aitakedown.js';
import { Port } from './port.js';
import { IslandRaid } from './islandraid.js';
import { SecVan } from './secvan.js';
import { AutoLand } from './autoland.js';
import { Elevator } from './elevator.js';
import { Equalix } from './equalix.js';
import { Hollow } from './hollow.js';
import { Margin } from './margin.js';
import { Cold } from './cold.js';
import { Express } from './express.js';
import { Auction } from './auction.js';
import { Meeting } from './meeting.js';
import { EqShop } from './eqshop.js';
import { PartTwo } from './hollow2.js';
import { Moray } from './moray.js';
import { BunkerRaid } from './bunkerraid.js';
import { MiaPlan } from './miaplan.js';
import { MiaHeist } from './miaheist.js';
import { TonyTower } from './tonytower.js';
import { EndRoad } from './endroad.js';
import { buildLandMask, Wake } from './water.js';
import { SkyRide } from './skyride.js';
import { Ryder } from './ryder.js';
import { Sea } from './sea.js';
import { Estates } from './estateraid.js';
import { Moves } from './moves.js';
import { Hurt } from './hurt.js';
import { Fists } from './fists.js';
import { Decks } from './decks.js';
import { Emperor } from './emperor.js';
import { Nightclubs } from './nightclubs.js';
import { SkyHangar } from './skyhangar.js';
import { Ironveil } from './ironveil.js';
import { KeysLife } from './keyslife.js';
import { AureliaLife } from './aurelialife.js';
import { Ferry } from './ferry.js';
import { Sports } from './sport.js';
import { Mansions } from './mansions.js';
import { Mannequins } from './clothes.js';
import { WildLife } from './backcountry.js';
import { Marina } from './marina.js';
import './yachts.js';
import { Loot } from './loot.js';
import { Concierge } from './concierge.js';
import { Weather } from './weather.js';
import { Blobs } from './blob.js';
import { Glow } from './glow.js';
import { askLook, restartInto, takeResume } from './gfx.js';
import { cg } from './cg.js';
import { privacyNote } from './privacy.js';
import { Guides } from './guides.js';
import { HeistScreen } from './heistscreen.js';
import { Qubebe } from './qubebe.js';

const $ = (id) => document.getElementById(id);
// yield so the loading bar can paint; falls back to a timer if the tab is in the background
const nextFrame = () => new Promise((r) => { let done = false; const go = () => { if (!done) { done = true; setTimeout(r, 0); } }; requestAnimationFrame(go); setTimeout(go, 60); });
function setLoad(p, txt) { $('loadbar').style.width = Math.round(p * 100) + '%'; if (txt) $('loadtxt').textContent = txt; }

async function boot() {
  G.cg = cg; await cg.init();              // (only does something in the CrazyGames build)
  G.save = new Save(); if (cg.name) G.save.data.name = cg.name;
  const s = G.save.data.settings;
  G.autoQ = autoQuality();
  const resume = G.resume = takeResume();
  if (resume) $('loadtxt').textContent = resume.say || `Switching to ${resume.name}...`;
  // a new player picks the look before anything is built, so there is nothing to restart
  if (!cg.on && !G.save.data.named && s.quality === 'auto') {
    let gl2 = false; try { gl2 = !!document.createElement('canvas').getContext('webgl2'); } catch (e) { /* none */ }
    s.quality = await askLook(gl2); G.save.dirty();
  }
  const qKey = s.quality === 'auto' ? G.autoQ : s.quality;
  setLoad(0.05, 'Warming up the engine...');
  await nextFrame();
  const R = G.R = new Renderer($('game'), qKey);
  G.scene = R.scene; G.camera = R.camera; G.THREE = THREE;
  if (G.save.data.hour) R.hour = G.save.data.hour;
  setLoad(0.15, 'Paving the streets of Miami...');
  await nextFrame();
  G.map = buildMap();
  buildLandMask(G.map);                  // the water shader's shallows + foam along every shore
  setLoad(0.3, 'Building the skyline...');
  await nextFrame();
  G.city = new City(G.map, R.scene, R.q);
  G.glow = new Glow(R.scene, G.city);
  G.weather = new Weather(R);
  setLoad(0.6, 'Unpacking your (questionable) 3D models...');
  await nextFrame();
  await loadModelPack('assets/models.bin');
  if (R.ultra && !R.q.perf) { setLoad(0.7, 'Polishing Ultra models...'); await loadModelPack('assets/models_ultra.bin', null, true); }
  buildPedModels(); // old blocky people: only a fallback now
  setLoad(0.75, 'Casting real people...');
  // the imported cars, the Highway Hog, the Riptide and the suited man (tools/sketchfab_convert.py): downloads alongside people.bin
  const sfPack = loadModelPack('assets/models_sf.bin').catch((e) => console.warn('models_sf.bin failed, using stand-ins', e));
  try { await loadModelPack('assets/people.bin'); } catch (e) { console.warn('people.bin failed, using fallback people', e); }
  await sfPack;
  for (const k in VEH) {
    const d = VEH[k], M = MODELS[d.model];
    if (hasCar(d.model)) continue;             // built by cars.js
    if (M && M.seat) d.seat = M.seat;     // the pack's boat sits you at its own helm
  }
  setLoad(0.8, 'Hiring pedestrians...');
  await nextFrame();
  G.input = new Input($('game'));
  G.input.sens = s.sens;
  G.renderers = { chars: new CharRenderer(R.scene) };
  for (const m of ALL_PEOPLE) if (MODELS[m]) G.renderers.chars.batch(m);
  G.vehicles = new Vehicles(R.scene);
  G.wake = new Wake();                   // boat wakes on the water
  G.weapons = new Weapons(R.scene);
  if (!R.ultra) G.blobs = new Blobs(R.scene);
  if (R.q.name !== 'Low') G.skids = new SkidMarks(R.scene);
  G.player = new Player(G.save.data.look);
  G.npc = new NPCs(); G.street = new StreetLife();
  G.police = new Police();
  G.places = new Places(G.map, R.scene);
  G.garage = new Garages(R.scene);
  G.homes = new Homes(R.scene);
  G.offices = new Offices(R.scene);
  G.fuera = new Fuera(R.scene);
  G.casino = new Casino(R.scene);
  G.drones = new Drones();
  G.missions = new Missions(R.scene);
  G.audio = new Audio();
  G.ui = new UI();
  G.voice = new Voice();
  G.minimap = new Minimap();
  G.qb = new QuickBuck();
  G.phone = new Phone();
  G.net = new Net();
  G.coop = new Coop(R.scene);
  G.social = new Social(); G.attach = new Attach(R.scene);
  G.tutorial = new Tutorial(R.scene); G.nit = new NewInTown(R.scene); G.cover = new Cover(); G.tap = new WorldTap(R.scene);
  G.facetime = new FaceTime();
  G.cutscene = new Cutscenes();
  G.scenes = new Scenes();
  G.crew = new Crew();
  G.ragdolls = new Ragdolls(); G.hurt = new Hurt(); G.fists = new Fists();
  G.story = new Story(R.scene);
  G.hollow = new Hollow(R.scene);         // Equalix Part Two: the bunker in the Everglades
  G.margin = new Margin(R.scene);         // Part Two, chapter 11: out of the tower, down the outside
  G.cold = new Cold(R.scene);            // chapter 12: an ice cream truck, a freezer, six gold drives
  G.express = new Express(R.scene);      // chapter 13: Priya on the 6:40
  G.meeting = new Meeting(R.scene); G.eqshop = new EqShop(R.scene); // chapter 15: lunch for six, and the shop it ends in
  G.auction = new Auction(R.scene);      // chapter 14: paddle fourteen, a dinosaur, and seven letters on a rope
  G.p2 = new PartTwo();                  // what those chapters share: the big screen, Jeffery between jobs, Gustavo's taxi
  G.tonyStory = new TonyStory(R.scene); // Tony's backroom + the reworked chapters' scenes
  G.lights = new TrafficLights();
  G.metro = new Metro(R.scene);
  G.airport = new Airport(R.scene);
  G.choke = new Takedown();
  G.airfields = new Airfields(R.scene);
  G.skies = new Traffic(R.scene);
  G.terminal = new Terminal(R.scene);
  G.autoshops = new AutoShops();
  G.raceShow = new RaceShow(R.scene); G.races = new Races(R.scene);
  G.groups = new Groups();
  G.airRaces = new AirRaces(R.scene);
  G.doors = new Doors(R.scene);
  G.bases = new Bases(R.scene);
  G.autoland = new AutoLand();
  G.elevator = new Elevator(R.scene);
  G.ride = new Ride();
  G.heists = new Heists(R.scene); keepCrews();
  G.milops = new MilOps(R.scene);
  G.billboards = new Billboards(R.scene);
  G.aitakedown = new AITakedown(R.scene);
  G.port = new Port(R.scene);           // Cutler Point Port + the Moray
  G.islandRaid = new IslandRaid(R.scene); // office job: the Island Raid
  G.secVan = new SecVan();               // office job: the Security Van Takedown
  G.equalix = new Equalix(R.scene);      // the Equalix storyline: the tower, safe houses, the finale
  G.moray = new Moray(R.scene);          // inside the Moray: the bridge, the planning room, the moon bay
  G.bunker = new BunkerRaid(R.scene);    // the Billionaire Bunker Raid (Tores Tower + Ironveil)
  G.miaheist = new MiaHeist(R.scene);    // the MIA Infiltration
  G.miaplan = new MiaPlan(R.scene);      // Pixel's planning room under the airfield hangars
  G.tonyTower = new TonyTower(R.scene);  // Tony Towah: the tower, the Flamingo Suite, Tony's call after your first heist
  G.endRoad = new EndRoad(R.scene);      // End of the Road: Tony's hideout, the screen, his last heist
  G.skyride = new SkyRide();             // Captain Ruiz's helicopter: ride in the back
  G.ryder = new Ryder();                 // the Ryder app: a car to wherever you're going
  G.sea = new Sea(R.scene);              // the Keys: Reel Deal (fishing), Doubloon Dive (wrecks)
  G.wildLife = new WildLife(R.scene);     // the Everglades and South Dade: people, cows, gators, flamingos, sawgrass
  G.heistScreen = new HeistScreen(R.scene); G.qubebe = new Qubebe(); // the big plan screens; the friend with the warehouse
  G.guides = new Guides();                 // a flight round everything you buy
  G.dolls = new Mannequins();              // the mannequins in the clothing stores
  G.keysLife = new KeysLife(R.scene);     // the Keys: people, the lighthouse, deer and roosters
  G.aurelia = new AureliaLife(); G.ferry = new Ferry(R.scene); G.sports = new Sports(R.scene); // Isla Aurelia: its people and cars, and the way there
  G.marina = new Marina(R.scene);         // the piers: shops, moored boats, Solana Yachts, boat calling
  G.moves = new Moves();                  // vaulting, climbing, the parachute
  G.decks = new Decks();                  // walking about on boats
  G.emperor = new Emperor();              // the Sky Emperor: ramp, turrets, autopilot, the car in the back
  G.clubs = new Nightclubs(R.scene);      // the nightclubs: opening one, running it, playing in it
  G.hangar = new SkyHangar(R.scene);      // the hangar under them
  G.ironveil = new Ironveil(R.scene);     // the Master Terminal and its three jobs
  G.estates = new Estates(R.scene);       // the mansions on the bay islands: guards, alarms, safes
  G.loot = new Loot();                   // robbery money: yours once the cops have lost you
  G.concierge = new Concierge();         // the office's Concierge app
  G.admin = new Admin();
  G.timeScale = 1;
  G.mansions = new Mansions(R.scene);     // Casa Aurelia, the one you can live in
  G.indoors = buildIndoors().concat(G.estates.zones, G.airfields.zones, G.mansions.zones);
  addCityDoors();                        // sliding doors on shops, banks, lobbies
  window.MT = G; // console debugging (see the README): MT.save.addMoney(1e5), MT.police.set(6), MT.step(60)...
  // distance² to the closest player (an Ultra host keeps the world alive around everyone)
  G.nearestPlayerD2 = (x, z) => {
    const c = G.player.char;
    let d = (c.x - x) ** 2 + (c.z - z) ** 2;
    if (G.net && G.net.isAuthority) for (const r of G.net.remotes.values()) { if (r.char.hidden) continue; const e = (r.char.x - x) ** 2 + (r.char.z - z) ** 2; if (e < d) d = e; }
    const dr = G.bases && G.bases.drone;
    if (dr) { const e = (dr.x - x) ** 2 + (dr.z - z) ** 2; if (e < d) d = e; }
    return d;
  };
  const allChars = [];
  G.allChars = () => allChars;
  G._allChars = allChars;
  G.applyQuality = () => {
    const k = G.save.data.settings.quality === 'auto' ? G.autoQ : G.save.data.settings.quality;
    // Ultra swaps materials, models and the whole lighting pipeline: crossing into it (or out) needs a fresh start.
    // Everything else, inside the lower levels or inside the Ultra ones, changes while you play
    if ((qualityTier(k) === 'classic') !== (qualityTier(R.qKey) === 'classic')) { restartInto(k); return; }
    R.setQuality(k); G.city.setDistances(R.q); G.weather.rebuild();
  };
  // a phone takes the graphics away from a game that's in the background for long: without this you'd come back to a
  // black screen. Start again where you were, as soon as you're looking
  $('game').addEventListener('webglcontextlost', (e) => {
    e.preventDefault(); if (G.lost) return; G.lost = true; G.save.write();
    // (twice within a minute and a half: this phone can't take it, so lighter graphics; and at the lightest, wait for a tap)
    const set = G.save.data.settings, soon = resume && resume.say && performance.now() < 90000, k = soon ? { photo: 'ultra', extra: 'ultra', ultra: 'ultraperf', ultraperf: 'medium', high: 'medium', medium: 'low' }[R.qKey] : R.qKey;
    if (k && soon) set.quality = k;
    const go = () => {
      if (document.hidden) return; document.removeEventListener('visibilitychange', go);
      if (k) { restartInto(k, soon ? 'Picking up where you were, with lighter graphics...' : 'Picking up where you were...'); return; }
      $('loadtxt').textContent = 'Your device ran out of memory. Tap to start again'; $('loadbar').style.width = '0%'; $('loading').classList.remove('done');
      $('loading').addEventListener('click', () => restartInto(R.qKey, 'Picking up where you were...'), { once: true });
    };
    document.addEventListener('visibilitychange', go); go();
  });
  if (R.ultraUnsupported) setTimeout(() => G.ui.toast('Ultra needs WebGL2, which this browser lacks — using High'), 2000);
  wireEvents();
  // no menu: straight into Miami
  startGame();
  // compile the shaders while the loading screen is still up (this used to run after it closed, so the first
  // seconds in-game were a frozen frame, and Ultra compiled ~10 more the first time the street lamps came on)
  setLoad(0.9, R.ultra ? 'Compiling shaders...' : 'Almost there...');
  await nextFrame();
  G.city.update(G.player.char, true);    // the streets around you, before there's anything to see
  if (R.fx) { R.fx.update(0); R.fx.warmup(R.scene, R.camera); } // update first: the sky reflection map is part of every shader
  else R.r.compile(R.scene, R.camera);
  // the first real frame (shader links, geometry uploads) still runs behind the loading bar, not as a frozen picture
  frame(performance.now());
  setLoad(1, 'Ready');
  await nextFrame();
  $('loading').classList.add('done');
  requestAnimationFrame(loop);
  // join links: ?join=CODE
  const qp = new URLSearchParams(location.search);
  cg.ready();
  if (qp.get('join') && !cg.S) setTimeout(() => G.netStart({ mode: 'join', code: qp.get('join').toUpperCase() }), 800);
}

function wireEvents() {
  bus.on('bikeCrash', (v, drv, dir) => {
    const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
    if (drv.isPlayer) {
      G.player.exitVehicle(false);
      drv.knock(v.vx * 0.6 + fx * dir * 2, v.vz * 0.6 + fz * dir * 2, 1.6);
      G.player.hurt(12, null);
      G.ui.toast(dir < 0 ? '💥 Looped it! Ease off the wheelie next time' : '💥 Over the bars!');
      G.player.endTrick();
    } else {
      v.driver = null; drv.vehicle = null; drv.hidden = false;
      drv.knock(v.vx * 0.6, v.vz * 0.6, 2);
    }
  });
  bus.on('crash', (v, impact) => { if (v === G.player.vehicle && impact > 7) { G.weapons.shake = Math.max(G.weapons.shake, Math.min(0.5, impact / 40)); } });
  bus.on('splash', (v) => bus.emit('sound', 'splash', v.x, v.z));
  bus.on('sunk', (v) => { if (v === G.player.vehicle) { G.player.exitVehicle(false); G.ui.toast('🌊 Your ride sank. Swim!'); } if (v.ownedRec) { v.ownedRec.out = false; G.save.dirty(); bus.emit('garageChanged'); } });
  bus.on('vehicleDestroyed', (v) => {
    if (v.ownedRec) { v.ownedRec.out = false; G.save.dirty(); G.ui.toast(`🧾 Insurance: your ${v.def.name} is back in the garage`, 0, 'zcar'); bus.emit('garageChanged'); }
    if (v.planeRec && G.bases) { G.bases.outPlanes.delete(v.planeRec); G.ui.toast(`🧾 Insurance: your ${v.def.name} is back in the hangar`, 0, 'zcar'); }
    if (v.driver && v.driver.isPlayer) G.player.hurt(70, null);
    else if (v.driver) { const d = v.driver; v.driver = null; d.vehicle = null; d.hidden = false; d.damage(999, null); }
    if (v.lastHitBy && v.lastHitBy.isPlayer && v.police) G.police.crime('explode');
  });
  bus.on('airtime', (v, t) => { if (v === G.player.vehicle && t > 1) G.ui.toast(`🛫 Airtime ${t.toFixed(1)}s`); });
  bus.on('pedScream', (c) => bus.emit('sound', 'scream', c.x, c.z));
  bus.on('wanted', () => {});
}

function startGame() {
  if (G.started) return;
  G.started = true;
  document.body.classList.add('ingame');
  const d = G.save.data;
  const P = G.player;
  P.applyLook(d.look);
  const g = G.places.myGarage();
  if (d.pos && G.map.onLand(d.pos.x, d.pos.z) && d.pos.x < 4500) P.spawnAt(d.pos.x, d.pos.z, d.pos.yaw || 0);
  else P.spawnAt(g.doorX + Math.sin(g.yaw) * 4, g.doorZ + Math.cos(g.yaw) * 4, g.yaw);
  G.ui.buildInv();
  // back from switching graphics: the car you were in, and the server you were on
  const rs = G.resume; G.resume = null;
  if (rs && rs.veh && VEH[rs.veh.type]) {
    const V = rs.veh, v = G.vehicles.spawn(V.type, V.x, V.z, V.yaw, V.paint);
    const rec = V.id && d.garage.find((g2) => g2.id === V.id);
    v.keep = !!rec; if (rec) { v.ownedRec = rec; v.owned = true; rec.out = true; }
    P.spawnAt(V.x, V.z, V.yaw); P.enterVehicle(v);
  }
  resumeStudio(); // (the Photo Studio restarted the game for its own graphics level)
  if (rs && rs.host) setTimeout(() => G.netStart({ mode: 'host', pub: rs.host.pub, code: rs.host.code }), 1500);
  if (rs && rs.join) setTimeout(() => G.netStart({ mode: 'join', code: rs.join }), 1500);
  // first time: the phone pops up and asks who you are
  if (!d.named && cg.on) setTimeout(G.finishWelcome, 900); // (CrazyGames: straight into the game, with the name you have there)
  else if (!d.named) setTimeout(() => { G.phone.app = 'welcome'; G.phone.toggle(true); }, 700);
  else if (d.tut !== undefined) G.tutorial.begin(d.tut); // left in the middle of it last time
  else if (d.nit !== undefined) G.nit.begin(d.nit);
}

// called by the phone's welcome screen
G.finishWelcome = () => {
  const d = G.save.data; setTimeout(privacyNote, 1500);
  d.named = true; d.tutorial = false; G.save.dirty();
  G.phone.toggle(false);
  setTimeout(() => G.tutorial.begin(0), 600); // (its end, or skipping it, sets off Qubebe's call, and his story ends with Tony's)
};

G.netStart = async (opts) => {
  if (G.net.connected) { G.ui.toast('Leave the server you are on first'); return; }
  privacyNote(); // (whoever hasn't seen it yet)
  const say = (t) => G.ui.toast(t);
  try {
    if (opts.mode === 'host') {
      say('Creating a game...');
      const code = await G.net.host({ pub: opts.pub, code: opts.code });
      startGame();
      const url = cg.link(code);
      G.phone.ensureThread('all', 'Everyone (server)', '🌐', '#1e6bff');
      G.phone.message('all', `Your server is up. Code: ${code}. Friends join with it from the map menu's Online tab, or with this link: ${url}`, null, 'Server');
      if (!G.minimap.isOpen) G.ui.bigText('Server started', '#ff3f9e', 'Code: ' + code);
    } else if (opts.mode === 'join') {
      say('Joining ' + opts.code + '...');
      await G.net.join(opts.code);
      startGame();
    } else {
      say('Connecting to ' + opts.url + '...');
      await G.net.joinServer(opts.url);
      startGame();
    }
  } catch (e) {
    console.warn(e);
    say((e && e.message ? e.message : 'Connection failed'));
  }
};

// ---------------------------------------------------------------- loop
let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  frame(now);
}
// every room you can walk into, as world rects (+ the ceiling lights Ultra uses there)
function buildIndoors() {
  const z = [];
  const add = (r, lights, h = 8) => { if (r) z.push({ x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z1, lights: lights || [], h }); };
  for (const p of G.map.pois) {
    if (p.type === 'shop' || p.type === 'bank') add(p.rect, p.lights, p.interior ? p.interior.H + 1 : 9);
    if (p.type === 'casino') add(p.floorRect, p.lights, 8.2);
    if (p.sub === 'patio' && p.hq) add(p.hq.rect, p.lights, 4.4);
    if (p.sub === 'hopcity') add(p.rect, p.lights, 6.2);
    if (p.type === 'autoshop') add(p.rect, p.lights, 7);
    if (p.type === 'warehouse') add(p.rect, p.lights, 8.5);
  }
  if (G.city.hideout) add(G.city.hideout.rect, G.city.hideout.lights, 6.8);
  if (G.city.airportIndoor) z.push(...G.city.airportIndoor);
  for (const H of G.map.homes) {
    if (!H.lobby) continue;
    const fr = { cx: H.cx, cz: H.cz, yaw: H.yaw };
    const [a, b] = poiToWorld(fr, -H.W / 2, H.lobby.lz0), [c, d] = poiToWorld(fr, H.W / 2, H.lobby.front);
    const [lx, lz] = poiToWorld(fr, 0, (H.lobby.lz0 + H.lobby.front) / 2);
    add({ x0: Math.min(a, c), x1: Math.max(a, c), z0: Math.min(b, d), z1: Math.max(b, d) }, [lx, 4.2, lz], 5.2);
  }
  return z;
}
function indoorZone() {
  const P = G.player, pc = P.char;
  if (G.guides.zoneOn) return G.guides.zone;                           // the camera is touring something you bought
  if (G.bases && G.bases.drone) return null;                           // flying a drone over the city
  if (P.interior) return P.interior;                                   // garages, UNDR
  if (G.emperor.cabin) return G.emperor.zone;                          // in the Sky Emperor
  const at = G.homes && G.homes.at;
  if (at) return at.dest.k === 'roof' ? null : at.fl;                    // flats + gyms (the roof is outside)
  for (const r of G.indoors) if (pc.x > r.x0 && pc.x < r.x1 && pc.z > r.z0 && pc.z < r.z1 && pc.y < r.h && (!r.test || r.test(pc.x, pc.z))) return r;
  return null;
}

// every part of the game has its turn on its own: if one of them trips over a mistake, the rest of the city carries on
// (it used to stop the whole picture). Each mistake is written to the console once
const tripped = new Set();
function up(o, fn, ...a) { try { return o[fn](...a); } catch (e) { const k = fn + String(e && e.stack || e).slice(0, 160); if (!tripped.has(k)) { tripped.add(k); console.error(e); } } }

// debug: advance the game manually (works even when the tab is in the background)
G.step = (n = 1, ms = 1000 / 60) => { for (let i = 0; i < n; i++) frame(last + ms); last = performance.now(); }; // re-sync so the next real frame isn't "in the past"

function frame(now) {
  const cap = G.save.data.settings.fpsCap || 60;
  const elapsed = now - last;
  if (!(elapsed > 0)) return; // a frame stamped before a manual G.step: skip it (never run a zero or negative dt)
  if (cap < 60 && elapsed < 1000 / cap - 2) return;
  const frameMs = Math.min(elapsed, 250);
  last = now;
  const dt = Math.min(0.05, frameMs / 1000) * (G.timeScale || 1);
  if (G.studio && G.studio.on && !G.lost) { cg.update(dt, true); G.studio.frame(Math.min(0.05, frameMs / 1000), frameMs, G.input); return; } // the city holds still for a photo
  G.dt = dt; G.t += dt;
  const R = G.R;
  if (!G.started || G.lost) return;
  const input = G.input;
  input.update(dt); G.raceShow.filter(input); cg.filter(input);
  // global hotkeys
  if (input.pressed.menu) {
    if (G.ui.dialogOpen) G.ui.closeDialog();
    else if (G.minimap.isOpen) G.minimap.closeFull();
    else if (G.phone.open) G.phone.toggle();
    else if (G.social.open) G.social.close();
    else if (G.attach.open) G.attach.close();
    else G.ui.openPause();
  }
  if (input.pressed.phone && !G.ui.dialogOpen && !G.player.limited) G.phone.toggle();
  if (input.pressed.map && !G.ui.dialogOpen) { if (G.sports.on && G.sports.on === G.sports.golf) G.sports.golf.map.toggle(); else G.minimap.toggleFull(); } // (on the golf course the map is the course itself)
  if (input.pressed.use) up(G.places, 'interact');
  const paused = cg.hold || G.ui.dialogOpen && !G.net.connected || (G.minimap.isOpen && !G.net.connected);
  G.paused = paused;
  if (!paused) G.frame++;
  cg.update(dt, paused);
  // assemble the list of everyone (used by bullets, aim assist...)
  const all = G._allChars;
  all.length = 0;
  all.push(G.player.char);
  for (const c of G.npc.chars) all.push(c);
  if (G.net.connected) for (const c of G.net.chars()) all.push(c);
  if (!paused) {
    up(G.player, 'update', dt, input);
    up(G.vehicles, 'update', dt);
    up(G.emperor, 'move', dt); up(G.margin, 'move', dt); up(G.express, 'move', dt); up(G.decks, 'carry', dt); up(G.moves, 'update', dt);
    up(G.metro, 'update', dt);
    up(G.airport, 'update', dt); up(G.skies, 'update', dt);
    up(G.races, 'update', dt);
    up(G.raceShow, 'update', dt);
    up(G.groups, 'update', dt);
    up(G.airRaces, 'update', dt);
    up(G.bases, 'update', dt);
    up(G.doors, 'update', dt);
    up(G.autoland, 'update');
    up(G.elevator, 'update', dt);
    up(G.heists, 'update', dt);
    up(G.milops, 'update', dt);
    up(G.npc, 'update', dt); up(G.street, 'update', dt);
    up(G.ragdolls, 'update', dt); up(G.fists, 'update', dt);
    up(G.police, 'update', dt);
    up(G.places, 'update', dt);
    up(G.airfields, 'update', dt); up(G.terminal, 'update', dt); // (after places: it starts every frame by clearing the prompt, and these two offer some)
    up(G.homes, 'update', dt); up(G.clubs, 'update', dt); up(G.hangar, 'update', dt); up(G.ironveil, 'update', dt);
    up(G.offices, 'update', dt);
    up(G.fuera, 'update', dt);
    up(G.casino, 'update', dt);
    up(G.drones, 'update', dt);
    up(G.missions, 'update', dt);
    up(G.billboards, 'update', dt);
    up(G.aitakedown, 'update', dt);
    up(G.port, 'update', dt);
    up(G.marina, 'update', dt);
    up(G.keysLife, 'update', dt); up(G.wildLife, 'update', dt); up(G.aurelia, 'update', dt); up(G.mansions, 'update', dt); up(G.ferry, 'update', dt); up(G.sports, 'update', dt); up(G.dolls, 'update', dt);
    up(G.sea, 'update', dt);
    up(G.estates, 'update', dt);
    up(G.loot, 'update', dt);
    up(G.islandRaid, 'update', dt);
    up(G.secVan, 'update', dt);
    up(G.equalix, 'update', dt);
    up(G.moray, 'update', dt);
    up(G.skyride, 'update', dt);
    up(G.ryder, 'update', dt);
    up(G.wake, 'update', dt);
    up(G.bunker, 'update', dt); up(G.miaplan, 'update', dt); up(G.miaheist, 'update', dt);
    up(G.tonyTower, 'update', dt);
    up(G.tonyStory, 'update', dt);
    up(G.hollow, 'update', dt);
    up(G.margin, 'update', dt);
    up(G.cold, 'update', dt); up(G.express, 'update', dt); up(G.auction, 'update', dt); up(G.meeting, 'update', dt); up(G.eqshop, 'update', dt); up(G.p2, 'update', dt);
    up(G.endRoad, 'update', dt);
    up(G.story, 'update', dt);
    up(G.guides, 'update', dt); up(G.heistScreen, 'update', dt); up(G.qubebe, 'update', dt); up(G.cutscene, 'update', dt);
    up(G.scenes, 'update', dt);
    up(G.weapons, 'update', dt);
    up(G.net, 'update', dt);
    up(G.coop, 'update', dt); up(G.social, 'update', dt); up(G.attach, 'update', dt);
    up(G.tutorial, 'update', dt); up(G.nit, 'update', dt); up(G.cover, 'update', dt);
    up(G.weather, 'update', dt);
    R.updateTime(dt);
    if (G._lastHour !== undefined && R.hour < G._lastHour) { G.save.data.day = (G.save.data.day || 0) + 1; G.save.dirty(); } // a new day
    G._lastHour = R.hour;
    up(G.choke, 'world');
  } else input.consumeLook();
  G.player.lateUpdate(paused ? 0 : dt, input);
  if (G.raceShow.on) G.raceShow.camera(paused ? 0 : dt);
  else if (G.sports.on) up(G.sports.on, 'camera', paused ? 0 : dt);
  else if (G.emperor.gun >= 0 && !G.player.cinematic) G.emperor.camera(paused ? 0 : dt);
  else if (G.sea.dive) G.sea.dive.camera();
  else if (G.heistScreen.mode) G.heistScreen.camera(paused ? 0 : dt);
  else if (G.endRoad && G.endRoad.mode) G.endRoad.camera(dt);
  else if (G.heists && G.heists.lobby.open) G.heists.lobby.camera(dt);
  else if (G.bases) G.bases.camera(dt);
  // interior lighting: fade to steady warm indoor light when you're inside anything
  const zone = indoorZone();
  R.indoorZone = zone;
  if (zone) { const m = zone.mood && zone.mood.tint; U.uInTint.value.set(m ? m[0] : 1, m ? m[1] : 1, m ? m[2] : 1); }
  const inK = zone && zone.k !== undefined ? zone.k * U.uNight.value : zone ? (zone.day ? zone.day + (1 - zone.day) * U.uNight.value : 1) : 0; // (a hall made of glass lets the day in)
  U.uIndoor.value += (inK - U.uIndoor.value) * Math.min(1, dt * 3 + (paused ? 0.1 : 0));
  // render lists
  G.city.update(G.camera.position);
  const cr = G.renderers.chars; if (!paused) up(G.attach, 'late');
  settle(all); // passengers sit where their car is now, not where it was when they were placed
  cr.begin(G.camera);
  for (const c of all) cr.push(c);
  for (const c of G.dolls.chars) cr.push(c);
  cr.end();
  G.vehicles.render(G.camera, dt);
  if (G.blobs) G.blobs.update(all);
  if (G.skids) G.skids.update();
  if (G.lights) G.lights.render(R.scene);
  G.minimap.update(dt);
  G.tap.update(dt); G.ui.update(dt);
  G.phone.update(dt);
  G.facetime.update(dt);
  G.audio.update(dt); G.pad.update(dt, paused);
  G.glow.flush();
  R.adapt(frameMs); // dynamic resolution runs on every preset (before drawing: changing the size clears the canvas)
  if (!G.minimap.covers) R.render(dt); // (the open map hides the world, so there's no need to draw it)
  input.endFrame();
}

boot().catch((e) => {
  console.error(e);
  $('loadtxt').textContent = '⚠️ ' + (e && e.message ? e.message : e) + ' — try reloading.';
});
