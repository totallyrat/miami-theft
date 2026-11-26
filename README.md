# 🌴 Miami Theft

A lightweight open-world crime game set in a stylised Miami, built to run on **old phones, laptops and iPads**.
Plain HTML + JavaScript + three.js. No build step, no installs: open `index.html` from any static web host.

## Run it locally

Browsers block modules opened from `file://`, so serve the folder:

```bash
python3 -m http.server 8080
```

Then open http://localhost:8080. With Node.js installed, `node server/server.js` also works (it serves the game *and* runs a multiplayer server).

## Publish it

- **itch.io:** zip the project (you can leave out `Models/` and `tools/`), upload it as an HTML game and tick "This file will be played in the browser". `index.html` must be at the root of the zip.
- **GitHub Pages:** push the folder to a repo and enable Pages for the branch. That's it.

## Multiplayer (up to 10 players, everyone gets their own garage)

1. **Host in the browser (works on an iPad):** Phone → *Online* → *Host*. You get a 4-letter room code. Friends type the code under *Join with code* in their Online app, or open `yourgame-url/?join=CODE`. This uses WebRTC through the free PeerJS matchmaking service, so the host's device *is* the server. Very strict networks (some schools and offices) can block WebRTC; use option 2 there.
2. **Dedicated server:** `node server/server.js 8080` (Node 16+, zero dependencies). It prints the address for friends on your Wi-Fi. They join with `ws://<ip>:8080` in the phone's Online app. A page served over https (itch.io, GitHub Pages) can only connect to `wss://`, so put the server behind an https proxy, or have everyone play from the server's own `http://` address.

Shared between players: positions, vehicles, wheelies, shooting/damage, chat, location sharing, gangs (no friendly fire, gang chat, coloured blips), wardrobe changes, and the track playing in UNDR. Normally traffic, pedestrians and police are simulated locally per player, which keeps the host's load tiny.

**Ultra world sync:** if the host plays on Ultra, the host simulates traffic, pedestrians and police for everybody and streams them to all players. You all see the same cars and cops, cops chase whichever player is wanted, and you can carjack or run over the shared NPCs. Cutscenes and the other Ultra gameplay need this (playing solo counts too). With a dedicated server, the first Ultra player to join runs the shared world.

## Controls

| | Keyboard + mouse | Touch | Gamepad |
|---|---|---|---|
| Move / drive | WASD | left thumb joystick | left stick |
| Look | mouse (click to lock) | drag the right side | right stick |
| Shoot / aim | left / right click | 🔥 / 🎯 (aim assist on) | RT / LT |
| Enter / exit vehicle | F | 🚗 | Y |
| Use, interact, drill (hold) | E | 👆 or tap the prompt | X |
| Jump / handbrake | Space | ⤒ / 🅿 | A |
| Wheelie / stoppie (bikes) | Shift / Space | WHEELIE / STOPPIE | LB / RB |
| Phone · map · pause | Tab · M · Esc | 📱 in the bar · tap minimap | Start · Back |

## First launch

There's no menu: the game drops you straight into Miami. The first time, your phone pops up and asks for your name (change it later in Settings). Your look is changed at home: buy an apartment and use the wardrobe.

## Graphics presets

Low / Medium / High run on almost anything (Auto picks one for you). **Ultra (Performance)** gives you the Ultra look (PBR lighting, shadows, bloom, the sky) with the budget of Medium: lower resolution, cheaper shadows updated every other frame, fewer lights and NPCs, no extra street clutter, and a thick sea haze that hides the short draw distance. It still needs WebGL2. **Ultra** is a different beast for strong devices (needs WebGL2):
physically based lighting with real-time sun shadows and sky reflections, bloom + filmic colour grading, windows with little rooms behind
them that light up at night, street-light pools, glossy clearcoat car paint, hi-res models (an extra 1.8 MB download), building and street
detail (facade fins, balconies, traffic lights, hydrants, bus shelters), lit and stocked shop interiors, a tyre-slip driving model with
drifts, skid marks and tyre smoke, cutscenes, and smarter traffic and police. Switching to or from Ultra reloads the game.

## What's in it

- **Main Story:** Tony "Flamingo" Moretti vs. Salazar and his Barracudas, 8 chapters (a stolen ledger, a night in UNDR, a burning dockyard, a crooked-cop betrayal, and the fight for the port). It's not in the Jobs app: look for the pink **T** on the map. When you get there, Tony either FaceTimes you or turns up in person with his bodyguards (a cutscene). Finishing it pays $50,000 and puts a pink Neon Diablo in your garage.
- **Apartments:** 9 buildings, from a $28k Calle Ocho studio to $900k penthouses. Buy at the lobby concierge desk, ride the elevator up and walk around: real floors at real height with windows onto the city, a kitchen, living room, bed (sleep until 08:00 and heal), fridge, stereo, and a **wardrobe** to change your character. The five high-end towers stand out (coloured facades, light fins, gold canopies, glass balconies), have rooftop bars (some with pools you can swim in), a resident gym, and a **private 10-car garage**, marked with a purple **P** on the map, that only opens for owners. The **Homes** app lists everything for sale.
- **Gyms:** 5, all in the high-end towers (Elevator → Gym). Buy a membership at the lobby desk ($2,500). Treadmills and squats train stamina (more max health, faster sprint), bench press, curls and the heavy bag train strength (harder punches).
- **The Flamingo Casino and UNDR:** the casino isn't open yet, but the lobby is. Take the elevator down to UNDR: LED wall, lasers, a dance floor that pulses to the beat, VIP booths, a bar (drinks heal you, a few make you tipsy, champagne makes it rain) and a **DJ booth**: paste a YouTube link and it plays in the club (for everyone in the club online too). You can dance.
- **Banks** got a proper banking hall: marble floors, columns, chandeliers, brass-barred teller windows, velvet rope queues, banker desks, and a vault lined with safe-deposit boxes, gold on pallets and cash carts. Shops are stocked on every quality setting.
- **Map:** Downtown, Brickell, Wynwood, Little Havana, Allapattah docks, Midtown, Coconut Grove, Biscayne Bay with 3 causeways, Star Island, the Venetian Islands, the Port of Miami, Miami Beach with Ocean Drive and the beach. Day/night cycle with neon at night.
- **Phone:** every app has its own look. Jobs, Messages (contacts text you instructions with location links that auto-route), Gangs, **Zamazama** (white store, Pharmacy / AmmoStation / Hammer Depot, drone delivery in 10 s with a live order tracker), **Zamazama Car** (your garage cars, $100, lands in 5 s), Maps, Wallet, Online, Settings.
- **FaceTime:** mission givers call you with the briefing. Their 3D face talks (moving jaw, blinking) with subtitles. Decline and they text you instead.
- **Animations:** walk to the door and slide into cars, swing a leg over bikes, draw and holster guns. Your Glock and SG553 models are in your hands, and cops and gangsters carry guns too.
- **Cutscenes (Ultra):** your contact drives up in person to pay you after a mission, cops cuff you and drive you off when you're busted, slow-mo when wasted, the vault door swinging open. All skippable.
- **Robberies:** aim a gun at a cashier and keep aiming. AmmoStation clerks shoot back. Banks have tellers, a guard, and a vault you crack with the **$500 drill** (reusable, it sits in your inventory bar).
- **Garages:** 10 on the map, one per player. Your roller door opens when you come near; drive in and the car parks itself. Each garage has 5 floors × 10 bays and a real elevator (call it, wait for the ding, ride up or down). Dealership cars go straight in. Drive any car in to keep it.
- **Wheelies & stoppies:** earn money every second on one wheel. Better bikes pay more (BMX $1/s up to the Hyperion R1 at $20/s). There's a balance gauge: hold it in the green and don't loop it. Cops who see you get mad.
- **Police:** patrol cars cruise the city. 1–6 stars: cruisers, bikes, SWAT vans, and at **6 stars tanks and helicopters**. Lose them by staying out of sight, or at a Spray-N-Pray. On Ultra they're smarter: a patrol that sees your wheelie follows you (stop for a $150 ticket, or run and they call backup), patrols only join a chase when they see you, units search where they last saw you, and there are roadblocks at 3+ stars. Traffic stops at traffic lights, pulls over for sirens and overtakes.
- **Vehicles:** your models (Brazuca Hatch, Bayside Stallion, Rotary RX, Police Cruiser, the Vigilante 392 muscle car, the Kyoto 130 classic, and your helicopter as the police chopper) plus 17 more cars (taxi, vans, pickups, a Neon Diablo supercar, limo, bus, dune buggy, golf cart, monster truck, ice cream truck that plays a jingle…), 8 bikes, a tank and a helicopter.
- **Jobs:** 11 side jobs from Rosa, Big Mike, DJ Neon and Captain Reyes, plus endless Zamazama Flex courier gigs.
- Synthesised sound and a procedural synthwave car radio. No audio files at all.

## How it stays fast on a potato 🥔

- **Tiny downloads:** every model is decimated, textures are baked into vertex colours, and everything is quantised (int16 positions, int8 normals) into one ~0.9 MB file (`assets/models.bin`). There are no textures or sounds to download.
- **Few draw calls:** the static city is merged into one mesh per 200 m chunk. All cars of a type are one instanced draw. **All characters of a model are one draw call**: body-part matrices go into a small float texture and the vertex shader reads them ("rigid skinning"), so there are no skeletons or skinning costs.
- **Cheap shading:** one custom shader with per-vertex lighting. Building windows are generated in the fragment shader (no textures, no extra triangles) and light up at night.
- **LODs:** low-poly versions of the imported cars in the distance, props (palms, lamps, road markings) switched off per chunk when far away, fog plus a short draw distance.
- **AI level of detail:** far-away traffic glides along lanes without physics, and pedestrians far away skip collision. Cashiers and guards only exist near you.
- **Dynamic resolution:** the render scale drops when frames get slow and recovers when there's headroom. Quality presets (Low/Medium/High, auto-detected) change resolution, draw distance and NPC counts. There's also a 30 FPS battery-saver cap.
- Spatial hashing for collisions, pooled particles drawn as GPU points, a minimap pre-rendered once and redrawn at 24 Hz.

## Project layout

```
index.html, css/style.css     page + UI
js/main.js                    boot + game loop
js/render.js                  renderer, shaders, sky, day/night, quality, dynamic resolution
js/map.js, js/city.js         Miami layout (seeded) and the chunked geometry + collision
js/models.js                  binary model loader + procedural vehicles/people/props
js/characters.js              poses, movement, instanced character rendering
js/vehicles.js                vehicle data, car + bike (wheelie) physics, rendering
js/player.js, js/input.js     player controller, camera, keyboard/touch/gamepad
js/npc.js, js/police.js       traffic, pedestrians, wanted system
js/places.js                  shops, banks, vaults, garages, dealerships, spray shops
js/drones.js, js/missions.js  Zamazama deliveries, missions
js/phone.js, js/facetime.js           phone apps + FaceTime faces
js/ui.js, js/minimap.js       HUD, maps + routing
js/ultra.js                   Ultra renderer (PBR, shadows, bloom, sky, water)
js/garage.js, js/cutscene.js  garages + elevator, cutscenes
js/buildings.js               apartment towers, lobbies, floors, gyms, rooftops, the casino + UNDR
js/story.js                   Tony's main story (the pink T)
js/net.js, js/roomcore.js     multiplayer client + shared room logic
server/server.js              optional dedicated server (Node, no dependencies)
tools/convert_models.py       rebuilds assets/models.bin from Models/ (Blender 3.x)
```

To change or add models, edit `tools/convert_models.py` and run it (old FBX 6 files like the "130" car go through `tools/fbx6_to_obj.py` automatically):

```bash
/Applications/Blender.app/Contents/MacOS/Blender -b -P tools/convert_models.py
```

three.js loads from a CDN (`js/three.js`). For fully offline play, download `three.module.min.js` (r160) next to it and change the URL in that file.

Debugging: open the console and use `MT` (the game state), e.g. `MT.save.addMoney(100000)`, `MT.police.set(6)` or `MT.save.data.story = 5` (jump the main story). Phone → Settings → *Start over* erases the save.
