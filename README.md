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

1. **Host in the browser (works on an iPad):** Phone → *Online* → *Host*. You get a 4-letter room code. Friends type the code under *Join with code* in their Online app, or open `yourgame-url/?join=CODE`. The host's device *is* the server; messages travel through a free public MQTT relay over secure WebSockets (HiveMQ, with Mosquitto and EMQX as fallbacks), so it works between any two networks, phone data included, with nothing to install. The relay is public: room traffic (names, positions, chat) isn't private, so don't share anything sensitive in chat.
2. **Dedicated server:** `node server/server.js 8080` (Node 16+, zero dependencies). It prints the address for friends on your Wi-Fi. They join with `ws://<ip>:8080` in the phone's Online app. A page served over https (itch.io, GitHub Pages) can only connect to `wss://`, so put the server behind an https proxy, or have everyone play from the server's own `http://` address.

Shared between players: positions, vehicles, wheelies, shooting/damage, chat, location sharing, gangs (no friendly fire, gang chat, coloured blips), group chats, Race groups and their races, wardrobe changes, and the track playing in UNDR.

**Group chats:** Messages → *✎ New group* (while online): name it, tick the players you want, done. Everyone in it keeps the chat on their own phone (it's saved with your game, under a player id that stays the same between sessions). There's no chat server: when two members are online together their phones swap whatever the other one missed, so messages sent while a friend was offline reach them the next time you play together (from you or any other member who was there). Tap ⓘ in a group for its members: the person who made it can add players who are online and remove members; anyone else can leave. Deleting a group (its maker) removes it for everybody. Normally traffic, pedestrians and police are simulated locally per player, which keeps the host's load tiny.

**Ultra world sync:** if the host plays on Ultra, the host simulates traffic, pedestrians and police for everybody and streams them to all players. You all see the same cars and cops, cops chase whichever player is wanted, and you can carjack or run over the shared NPCs. Cutscenes and the other Ultra gameplay need this (playing solo counts too). With a dedicated server, the first Ultra player to join runs the shared world.

## Controls

| | Keyboard + mouse | Touch | Gamepad |
|---|---|---|---|
| Move / drive | WASD | left thumb joystick | left stick |
| Look | mouse (click to lock) | drag the right side | right stick |
| Shoot / aim | left / right click | 🔥 / 🎯 (aim assist on) | RT / LT |
| Drive-by (in a car / on a bike / riding along) | same as shooting | 🔥 / 🎯 appear in the car | RT / LT |
| Switch weapon (also mid-drive) | Q / X · mouse wheel · 1–9 | tap a slot in the bar | LB / RB · D-pad ← → (on a bike: D-pad) |
| Enter / exit vehicle | F | 🚗 | Y |
| Use, interact, drill (hold) | E | 👆 or tap the prompt | X |
| Jump / handbrake | Space | ⤒ / 🅿 | A |
| Wheelie / stoppie (bikes) | Shift / Space | WHEELIE / STOPPIE | LB / RB |
| Join a race / Bike Race | stop inside the 🏁 / 🏍️ circle for 5 s | same | same |
| Fly a plane | W/S throttle · A/D bank (and nose wheel) · Shift pull up · Space push down / brake · G landing gear | joystick + PULL UP / DIVE + ⚙ | stick + LB / RB, L3 gear |
| Fly a helicopter | W/S forward / back · A/D turn · Shift up · Space down | joystick + ▲ UP / ▼ DOWN | stick + LB / RB |
| Plane Races | walk up to the planning board in your hangar, E | 👆 | X |
| Heists | the heist board in your Warehouse, E; hold E at checkpoints pads, vault consoles and loot | 👆 (hold) | X (hold) |
| Phone · map · pause | Tab · M · Esc | 📱 in the bar · tap minimap | Start · Back |

## First launch

There's no menu: the game drops you straight into Miami. The first time, your phone pops up and asks for your name (change it later in Settings). Your look is changed at home: buy an apartment and use the wardrobe.

## Graphics presets

Low / Medium / High run on almost anything (Auto picks one for you). **Ultra (Performance)** gives you the Ultra look (PBR lighting, shadows, bloom, the sky) with the budget of Medium: lower resolution, cheaper shadows updated every other frame, fewer lights and NPCs, no extra street clutter, and a thick sea haze that hides the short draw distance. It still needs WebGL2. **Ultra** is a different beast for strong devices (needs WebGL2):
physically based lighting with real-time sun shadows and sky reflections, bloom + filmic colour grading, windows with little rooms behind
them that light up at night, street-light pools, glossy clearcoat car paint, hi-res models (an extra 1.8 MB download), building and street
detail (facade fins, balconies, traffic lights, hydrants, bus shelters), lit and stocked shop interiors, a tyre-slip driving model with
drifts, skid marks and tyre smoke, cutscenes, and smarter traffic and police. Switching to or from Ultra reloads the game.
**Ultra is the default now** (Auto picks it on everything except very low-end phones, which get Ultra (Performance)). Got a strong
device? **Ultra (Extra)** adds on top: sharper and wider sun shadows (4K shadow map), 8 street lights at once, always-on MSAA, a deeper
4-level bloom, god rays from the sun, up to 3× resolution on high-DPI screens, longer draw distance and more traffic and people.

## What's in it

**The Ultra update:**
- **In-world elevators:** every floor picker (apartment towers, hotels, gyms, rooftop bars, offices, garages) is a cabin now. The camera sits behind your back looking at the control panel, and the panel is a touchscreen: tap a floor, the doors shut, the cabin rides, a ding, and you step out. Locked floors flash red; **Stay here** takes you back out.
- **Heists have 3 team lives** (Casino, Government Raid, Military Ops, Island Raid, Security Van): die with a life left and you're back up outside the van; lose them all and the job's over for everyone. Guards (and their takedowns) are synced across the whole crew online.
- **Garages keep their own cars:** cars stored in an office, apartment or base garage stay there, and a car you order (Zamazama Car) is driven over from the garage it's in (the ETA depends on how far that is). The app lists your cars by garage.
- **The bunker lift** rides all the way down a lit shaft with no cut, and the blast doors close over your head as you reach the bottom (and open as you come up).
- **Planes:** fly any plane down your bunker's plane lift and it's **kept in the hangar** (two bays of your own next to the three house planes; full? pick one to let go). Wrecked? Insurance puts it back. **Flight assist** (Settings, on by default): let go of the stick and the plane levels off, turns hold their height, the bank stops at 60° (the Corkscrew still rolls), and it won't let you stall. Flaps come out with the gear at low speed, so every plane (the jet too) gets off the bunker strips. Near your bunker airstrip in the air, **🛬 Auto-land** flies the circuit, lands, turns round and taxis onto the plane lift; tap again to take back the controls.
- **Casino:** the gaming floor's inside walls are solid now. **Reba's The Big One** pays **$700,000**.


- **Offices (Zamazama Estates → 🏢 Offices):** lease one of three towers and make it your office. One office at a time; moving trades your old one in at half price. The office upstairs is the same in all three: what changes is where it is and the garage. **Midtown Works** ($950,000, ★, a bare concrete 5-car garage, by I-95), **Brickell Exchange** ($1,650,000, ★★, a polished 10-car garage) and **Biscayne Crown** ($2,850,000, ★★★, 20 cars over two floors of gold and marble with a turntable, Downtown on the bay). Lease at the leasing desk in the tower lobby, or right in the app.
- **The elevator ride:** walk up to the elevator in the lobby and press **E** (or tap the button). You stop steering: your character presses the call button, the doors open, they step in and press again, the doors close and the screen goes black, then it fades back in as they walk out into your office. The same elevator goes down to your garage and up to the roof helipad.
- **Your office floor:** glass walls over the city, your company name on the wall behind reception, a boss desk, a safe, a meeting table, a lounge with a TV, a bar, a wardrobe and the planning screen, where you plan the two office jobs below (solo, or with up to 4 friends through the heist lobby: everyone gets their own take).
- **The Island Raid:** Andresk sells guns to people who start wars and keeps all of it in a vault under his house on **Cayo Negro**, his private island out in the bay. **$2,000,000** the first time, then somewhere between **$600k and $1.5M** every time after (he restocks), times how much of the vault you carry out (four piles: cash, gold, bearer bonds, diamonds).
  - **Stealthy:** guards with vision cones and a suspicion meter, two towers with sweeping searchlights, takedowns from behind. Get seen, fire a gun, or leave a body where someone finds it, and the whole island goes loud (Andresk on his balcony, reinforcements off the boats). Inside, hack his laptop in the study for the vault code, or crack the keypad slowly. Once you're out with the money, he checks his vault in 90 seconds.
  - **Loud:** Marisol sends up a rifle, ammo and a vest. Fight up from the beach, burn through the vault door with a thermal charge and hold the corridor while it cuts.
  - **Ways in:** the **Moray** (a submarine: needs Cutler Point Port) drops you in the sea grotto on the west side that nobody guards; or put on the overalls and ride in on Andresk's **supply boat** from the Port of Miami (outside, the guards barely look at the help); or Marisol sends a **helicopter** and you land on the south beach (rotors near the house wake everybody up).
  - **Ways out:** back to the Moray, Andresk's speedboat at the dock, his helicopter on the pad, or anything else that gets you 700 m away. Cutscenes for the briefing, the sub and the boat rides in and out, arriving, the alarm and the vault.
- **Cutler Point Port (Estates → 🏢 Offices, or the port office):** $1,200,000. A private port on the South Dade coast at the end of Cutler Point Road, off the Dixie Highway, separate from the Port of Miami. Two piers and a covered pen with the **Moray** in it. You can't drive her, but she's the quiet way onto Cayo Negro and back.
- **The Security Van Takedown:** a Sentinel armored truck loads cash at one bank and drives it to another (**$300k–$600k**). Get there before it leaves, then take it down: **shoot the driver** through the windscreen (nobody's steering, and it may or may not blow up when it hits something), **ram it** until it goes off the road, or put a **rocket** in it (the back doors blow open, but if it burns, some of the cash burns too). Follow too close for too long, shoot near it or hit it and they know: the driver floors it and the guard riding shotgun shoots back. Let it reach the other bank and it's over. Once it stops, the two guards in the back come out shooting. Get the cases, lose the cops.
- **Marisol, your receptionist:** talk to her at the front desk, text her in **Messages** or **FaceTime** her (pick what to say from the options on the call). She's not an AI chatbot: you choose from **Helicopter Dropoff**, **Car Service**, what's on the board, or how business is going.
- **Helicopter Dropoff:** the first helicopter you can fly yourself (police helicopters were AI only). It comes in over the rooftops and lands right next to you (or on your roof pad), and the pilot jumps out and runs off. Get in and fly away; friends can ride along with **F**.
- **Car Service:** a limo with a chauffeur pulls up next to you. Sit in the back and pick where to go: your waypoint, your office, your garage, your apartments, the casino, the club, the airport and more. It drives off, fades out, and you arrive.
- **Car interiors:** you can see who's sitting in a car now: the driver and passengers, in simple seats behind the glass. **Shoot the driver** through the window and the car loses control and crashes (it doesn't always blow up).
- **Street racing.** Watch the **Miami Race** group chat in Messages: when a race is about to be held they drop a 🏁 pin on the map and you have **5 minutes** to get there in a **Race Eligible** car (the real 3D-modelled ones: Brazuca Hatch, Kyoto 130, Bayside Stallion, Rotary RX, Vigilante 392). Stop inside the glowing circle at the pin for 5 seconds to line up on the grid against five AI drivers in cars matched to yours. Side streets are barricaded, chevron boards and a floating arrow show every turn, and the minimap shows the next checkpoint as a yellow dot (no GPS during a race). Six races (sprints and 2-lap circuits) around Brickell, Downtown, Little Havana, Wynwood, the MacArthur Causeway and Ocean Drive. Top 3 win cash.
- **Bike Races:** their own thing, never mixed with cars. The **Miami Bike Race** chat drops a 🏍️ pin on its own schedule; **any bike** can enter (BMX to Hyperion R1, even a stolen police bike). Same rules: 5 minutes to get there, stop in the circle for 5 s, then five AI riders on bikes matched to your bike's performance index. Six bike routes (the race streets run the other way, circuits are 3 laps). Come off and you have 15 s to pick yourself up and get back on; the AI riders get back on too (race leathers: a spill doesn't kill them).
- **Race app:** both crews, **Miami Race** 🏁 and **Miami Bike Race** 🏍️. Tap one for a live countdown to its next race (which route it is stays secret until the crew posts it in their group chat; once the pin is up you see the route, the time left to line up and a button to route there), the next four start times on the phone clock, and your own stats: races, wins, podiums, DNFs, win rate, winnings and your best time on every route. The crews' group chats are still in Messages.
- **Race groups ($50,000, in the Race app):** your own racing crew with its own group chat. There's no schedule: the owner hosts a race whenever they like on **any** of the 12 routes (car or bike; tap a route twice to host). Every member who's online gets a 🏆 pin on the map and a message in the group chat sent in the owner's name; they stop in the circle for 5 s to line up (and wait there, frozen on the line). The owner taps **Start** in the Race app when everyone's there (or it starts by itself after 5 minutes; if nobody lined up it's called off). Friends on the line race each other on separate grid slots, with live positions between you and no AI; on your own you race the street crew. When everyone has finished (or dropped out), the results are posted in the chat in the owner's name. No prize money (bragging rights only); your Race group results get their own stats in the app. Add members from the group page while they're online.
- **Vehicle Info app:** walk up to any car or bike (or sit on it) to see whether it's Race Eligible (every bike is Bike Race eligible), its performance index and class (D/C/B/A/S), top speed, 0-100 km/h, power, weight, grip, braking distance, drivetrain and installed parts.
- **Auto Shops** (Allapattah, Calle Ocho, South Beach): drive an owned Race Eligible car, or ride **any bike you own**, into a bay and fit engine builds, a turbo or twin turbo, a sequential gearbox, tyres up to race slicks, brakes, coilovers and weight reduction. Going back to stock is free (for lower-class races). Bike parts cost 60% of the car price; engine power goes mostly into a bike's top speed (the launch is grip and wheelie limited), tyres and suspension add lean grip, and a BMX only takes tyres, brakes, suspension and weight. Bikes get their own PI and class for Bike Races.
- **New driving feel:** every car drives from real-ish stats (power, weight, grip, brakes) with an automatic gearbox that actually shifts, weight transfer, understeer at the limit and steering that turns at a human speed. Wheels spin with the road speed (and spin up in a burnout, lock on the handbrake) and the front ones steer. The engine sound follows the revs and gear, with a character per engine (inline-4, inline-6, V8 burble, V12, rotary, diesel), turbo whistle and blow-off, overrun pops and tyre squeal. The speedometer shows the gear and revs.
- **A rebuilt city.** Every building is new. Blocks are cut into lots of different widths, so you get narrow shops next to buildings that take a whole block, and towers next to two-storey walk-ups. 15 building types: glass curtain-wall towers (some chamfered, some with a slanted top or a spire), wedding-cake stone towers, round towers, a twisting tower, podium towers (some twins on one podium with a pool deck), balcony slabs, open parking garages with cars on every level, brick lofts with water tanks and fire escapes, sawtooth warehouses with loading docks, Little Havana shop rows with Spanish parapets, houses with porches and hedges, churches with bell towers, Ocean Drive art deco (rounded corners, neon, sign fins) and big beach hotels with rooftop signs. Some towers on facing blocks are joined by a **sky bridge over the street**.
- **Street level:** recessed shop fronts with signs (CAFECITO, BODEGA, FARMACIA...), awnings, café tables, **bike racks** (often with bikes), planters, bins, and little plazas, pocket parks, parking lots and basketball courts between buildings. **Murals** all over Wynwood (and some elsewhere): stripes, sunsets, faces, palms, Mondrian blocks, big lettering.
- **Ultra detail:** see-through shop windows with **real interiors** (cafés, bars, galleries, boutiques, grocery aisles, salons, tower lobbies with reception desks and elevators), floor ledges, pilasters, glass balconies, fire escapes, AC units, rooftop plant, helipads and solar panels. Glass towers have their own curtain-wall glass with offices that light up at night.
- **Metrorail:** an elevated line on concrete piers over the middle of the road, from MIA down Le Jeune Road, along 36th Street and down Brickell Avenue, with five stations. Silver trains run both ways and stop at every station.
- **Miami International Airport:** north of the city. The Central Terminal is walk-in: check-in islands, departure boards, security lanes, gate lounges looking out at airliners on jet bridges, duty free and cafés. The airfield behind the fence has two runways, a taxiway, aprons, a control tower and five hangars. Going through the fence without a hangar is trespassing (two stars). **Buy a hangar** in Zamazama Estates ($150k–$1.5M): the gates open for you, the hangar doors slide open, and there's a plane inside: Skyhawk 172, Corkscrew 300 stunt plane, Vice Jet 650 or a Sunjet 737. A few planes on the ramp can be stolen too.
- **Flying (realistic flight model):** real forces instead of "go where the nose points": thrust (props lose thrust with speed, jets don't), lift from the wing's angle of attack, drag that grows with lift and with the gear down, gravity. The plane weathervanes into the airflow, the controls get heavier and sharper with airspeed, and past the critical angle the wing **stalls**: lift collapses and a wing drops. Take off by building speed on the runway and rotating at Vr, **raise the landing gear (G)** for less drag, lower it again to land. Every plane flies differently (Skyhawk 172, Corkscrew 300, Vice Jet 650, Sunjet 737). The speedometer shows km/h, altitude, throttle, gear and STALL / ENGINE OUT warnings. Hard landings hurt, very hard ones break the gear, a gear-up landing is a belly slide in sparks, a dragged wingtip snaps off.
- **Plane Races:** walk up to the **planning board** in any hangar you own and pick a course: **MIA Circuit** (a lap of the airfield), **Biscayne Bay Run** (Wynwood, the bay, Miami Beach) or **Skyline Slalom** (low along the bayfront past the Downtown and Brickell towers, South Beach, back up the bay). You and 4 AI pilots line up on runway 09/27 in identical Corkscrew 300s: take off and fly through the rings in order. The next ring glows yellow (the finish is green), a marker on screen points at it, the minimap shows it as a dot, and the HUD shows how far and how much higher or lower it is. Miss a ring and you have to come round again. Top 3 win cash, and your best time per course is saved.
- **Free hangar from Tony:** no money for a hangar? Open Tony's chat in Messages and ask him for one. You get three ways to ask; only the nicest one works, and he gives you **Hangar 4** (with the Vice Jet inside). Be rude and he ignores you for a bit.
- **Warehouses & heists:** buy a **Warehouse** in **Dark Estates** (Wynwood, Allapattah or Overtown) and plan jobs at the heist board inside. Pick the job, the approach and the crew:
  - **The Flamingo Casino Heist.** The vault is two floors under the casino's delivery garage. **Stealthy:** you change into casino staff uniforms and take a **QuickBuck van** (the new bank in town) into the casino's new parking entrance (right of the front doors), down to **P2 Deliveries**, park in the yellow bay and walk: stand on the yellow pad at each of the **three security checks** (P2, the B1 ID check, the B2 vault desk), don't run, keep your gun away. Guards and cameras fill a suspicion meter; fill it and you're **EXPOSED** (it goes loud). **Loud:** grab rifles, shotguns and vests from the warehouse lockers, walk in the front doors and shoot your way through the casino floor, the **STAFF ONLY** door, the security floor and the vault level. At the vault, **two people hold the consoles either side of the door at the same time** (solo: clip a sync relay on one, then hold the other within 6 s). Then you have **2 minutes**: bag cash, gold and diamonds (one bag each, up to $350k). Get everyone out and **close the door** before time's up and no alarm ever goes off (+10% ghost bonus); otherwise the alarm trips (stealth) or SWAT comes down the stairs (loud). Get back to the warehouse (lose the cops first) for payday.
  - **Store Spree:** four stores in a row, then back to the warehouse inside 8 minutes for a bonus on top of what you robbed.
  - **Crews:** **Solo** (no setup), a **bot crew** (The Professionals, Street Crew or Reba's People: you drive round and pick everyone up first; they ride along, fight, take the other vault console, carry their own bags and take a cut) or an **online crew** (opens the heist lobby: invite anyone in your session; no roles, everyone does everything, you each keep what you carry).
- **Heist lobby (online crews):** planning a heist with an online crew opens a lobby like a pre-heist screen: the job, approach and take on the left, everyone standing in a line on the right (people walk in and take their place as they join). Invite anyone in your session from there; they get the invite in their **Jobs** app and don't need to own anything. Accepting moves you (character and camera) into the host's warehouse or base, so when the host starts the heist from the lobby, everyone starts there together. The QuickBuck van and the black SUV seat four: friends hop in with **F** (ride along). Friends in the same building or heist level see each other. On a touch screen (iPad), prompts you have to hold (the two-console vault doors, vents, locks, loot) turn the Use button into a big **HOLD** button.
- **Outside the city:** two highways now lead out of Miami: the **Tamiami Trail** west into the **Everglades** (cypress, hammocks, swamp ponds) and the **Dixie Highway** south into **South Dade**. Guardrails, lights, big green signs, and they end at ROAD CLOSED barriers (ready for future expansions).
- **Dark Estates:** a new app for the illegal side of property: **Warehouses** and **Underground Bases**, the places you can plan heists from, and the **base upgrades**.
- **Underground Bases:** two bunkers out there (Dark Estates → Bases). Drive or walk onto the round lift and ride it down: the camera comes in close as you sink, stays inside the shaft and follows you all the way down, and the lift brings you back up when you leave. **Friends can ride the lift with you** (on foot or in your car). Everyone owns their own copy of a base, so halfway down a friend who owns the same base picks whose they're going to: yours or theirs. Down there: the lift bay, a garage for **5 cars** that opens straight into the rest of the base, a workshop, and the **conference room** with the planning board (Government Raid, Military Ops) and gear lockers.
- **Base upgrades** (Dark Estates → Bases, listed under each base you own): **Living Area** (TV, fridge, wardrobe, a bed to sleep in), **Gym** (treadmill, bench, punching bag, curls, squats), **Drone Room** (sit at the console and fly a recon drone anywhere in Miami: stick/WASD to fly, PULL UP / Shift to climb, DIVE / Space to sink, 3 minutes of battery, F or the car button to come back), **Underground Hangar** (three planes underground, a plane lift up to the base's own private **airstrip**: land on it and ride the lift down) and the **Underground Tunnels** (a rail cart that fast-travels you to one of eight stops around the city: one way only, you get back on your own).
- **The Government Raid:** the biggest heist yet, on the new **Government Tower** by Government Center. A bigger vault (gold, bearer bonds, classified drives, ~$3M) and bigger bags ($600k each), but harder security, and your fake IDs only get you past the lobby. After that it's your way: unscrew the restroom vent and crawl into the server room, pick the fire-escape door and sneak down the back corridor, take the vent from the stair landing or time your run through the laser corridor. Guards notice anyone without clearance in the secure areas. Then the double vault door (two consoles together), 2:30 on the clock, and back to the base. Loud works too: three floors of armed security and SWAT.
- **Military Ops (base owners):** a 5-chapter storyline for a corrupt corner of the military, which needs jobs done that it can't do with its own people. Start each chapter from the planning board in your base, solo or with friends through the same heist lobby (online, the whole crew stays in step: whoever finishes a step moves everyone on). Chapter 1 starts with a cutscene: a military van comes down your lift, parks, and men in suits put a briefcase on your planning table. Colonel Hayes talks, you're not sure about any of it, then he opens the case: **$50,000** in cash. After that he FaceTimes you with each job and pays by **QuickBuck**: getting Blackline's stolen rifles back from the Port, burning an audit's files in Brickell, guarding a handoff in Fuera, recovering a crashed drone's black box in the Everglades, and stealing a tank from the airport cargo yard and holding your base with it ($50k, $75k, $100k, $125k, $200k).
- **Billboards:** about 40 of them, on rooftops all over the city and on poles along both highways, flipping between fake ads (tri-vision louvres): Sunny Mart, Slice Slice Baby, QuickBuck, The Flamingo, zamazama, Club Neon, Donut Daze, Wave Riders, Reyes for Sheriff and Voss Dynamics. Lit at night. Every now and then one near you glitches and, for a second, something looks back.
- **The AI Takedown (warehouse owners, solo, once):** LUMEN, the city AI Voss Dynamics sold to Miami, has hijacked every billboard in the city. Pixel (Reba's hacker) calls once you own a warehouse, and the job goes on your heist board (solo only, and you only get to do it once). A hijacked billboard talks to you by name, then you drive to **Voss Dynamics Site 9** in South Dade (off the Dixie Highway) with **Ironveil**, Voss's private army, chasing you in black SUVs, and clear the compound. Down in the bunker, **Adrian Voss** is waiting: he congratulates you, tells you this is the end of the road, you bolt past him for the corridor, and LUMEN takes over the TV and slams the blast door. Hit it until it comes off its rails, then **shoot out LUMEN's cameras** before they find you (each one that sees you fills a meter; full, and Ironveil comes running). At the core terminal the camera turns around: Voss is behind you. You push him off and draw on him. **Shoot him or let him go.** Let him go: he shuts LUMEN down himself, smashes the terminal and pays you **$1,500,000**. Shoot him: no password, so work out the coolant breakers from LUMEN's self-test screen, destroy the core and get out before Site 9 seals itself (Pixel pays **$750,000**). Afterwards the billboards are just billboards again.
- **QuickBuck** replaces the Wallet app: your balance, an activity feed of every payout (jobs, heists, Military Ops), and **QuickBuck a friend**: send money to anyone in your online session. Your career stats are in there too.
- **Ride along:** online, walk up to a friend's car (or bike) and press **F** to ride in the free seat nearest to you. Each seat has its own door animation: the front passenger door, rear doors that swing on cars and slide on vans. Your bot crew uses them too.
- **Drive-bys:** shoot from a car or a bike: aim and fire like on foot, you turn in the seat and lean out of the window (the chase cam stops swinging back while you aim). Any gun but the rocket launcher, driving or riding along. Switch guns mid-drive with Q / X, the mouse wheel, the number keys, the D-pad or by tapping the bar. If you aim with nothing in your hand, a gun comes out by itself and your hands are empty again when you get out; a gun you pick yourself stays in your hand.
- **Riding along into heist levels:** when the driver goes somewhere (the casino's P1, down the ramp to P2, back out to the street), the level loads for you too. If they park in their own garage you hop out where the car was. Dying as a passenger ends the ride: you wake up in hospital, out of the heist floors, with the minimap and car deliveries back.
- **Bike wheels spin** with the road, on your bike and on your friends' bikes and cars online.
- **Bikes steer better:** sharp at town speeds (quick turns at junctions, tight U-turns: the bars snap over faster and grip a lot), calm flat out (steering eases in, less lock and only ~1.6 g of grip from about 100 km/h, so no more 180s in a second). At speed the stick has a softer curve near the centre for small corrections on touch.
- **New look:** the whole UI is flat and sharp now: no gradients, no rounded corners, condensed type, black panels with coloured header bars.
- **Many more stores and banks:** 32 new corner stores squeezed in between the buildings (Donut Daze, CellFix, Bodega La Esquina, Calle Ocho Cigars, Pawn Kings, Beach Bum Tees, Wave Riders Surf, Cloud 9 Vapes, Slice Slice Baby, Cafecito Express and more Sunny Marts, Liquor Barns, MediQuick pharmacies) and 10 small **QuickBuck** bank branches with their own little vaults. Every shop sign now shows its name.
- **Flamingo Casino parking:** drive (or walk) into the new ramp next to the casino doors to park on P1; the elevator there goes up to the lobby (and one in the lobby comes down).
- **Crashes break things:** everything you hit gets a **dent** right where it was hit, and the car or plane jolts. Hit something hard near a wheel and the **wheel comes off** (the car sags, pulls and grinds on sparks). In a plane, clip something with a wing (another plane, a building, a lamp post, the ground) and **that wing flies off**: you'll roll towards the missing side and have to fight to stay in the air. A head-on hit is a hard bump.
- **Breakdowns instead of instant explosions:** a wrecked car (or plane) no longer just blows up: it breaks down, smokes and **blinks red with a big WARNING!** and a 10-second countdown before it explodes. Get out and get away.
- **Zamazama Estates** replaces the Homes app: buy apartments, gym memberships and hangars right in the app (big buys need a second tap). Warehouses and bases moved to Dark Estates.
- **Easier missions:** more health, enemies come in waves instead of all at once and shoot a bit worse. Police below 4 stars stop trying to run you over, and getting hit by a car knocks you down to half health instead of killing you.
- **Three storylines on the same chapter system.** None are in the Jobs app: each chapter waits at a lettered marker on the map.
  - **San Fuerarara (green S):** 7 chapters in Fuera Streets with El Santo, Chato, Lupe and Flaco. Told mostly through **walk-and-talk scenes**: people gesture as they speak, turn to whoever is talking, walk you through the neighbourhood, and argue around El Santo's chair inside El Patio. You keep control, at walking pace, without phone or weapons. Chato and the family **ride along and fight with you**; sometimes you **follow** Chato's lowrider to a job, sometimes you **tail** a suspected rat without getting spotted. Defend El Patio from a drive-by, tag rival walls, and take the fight to Hammerhead at the docks. Finishing it makes you familia (the Fuera colours outfit, friendly homies) and pays $25,000.
  - **Reba McReba: The Big One (cyan R):** 6 chapters. Case the Gold Coast Federal Reserve, rescue the hacker Pixel from the Barracudas, race Wheels for his loyalty, tail the bank manager home for his override card, steal an armoured truck with Knuckles, then the heist: the crew comes in with you, Pixel hacks the security gate while you hold off SWAT, you drill the giant vault, grab the gold and escape. The hideout is Pier 9, a warehouse on the Port of Miami docks. $700,000.
  - **Tony (pink T):** unchanged.
- **Real people:** every pedestrian, shopkeeper, dealer, gangster and story character is now a proper textured 3D model (14 different citizens, Fuera Streets gangsters, Tony, Reba and the crews), drawn with the same one-draw-call-per-model trick. The skin stretches smoothly across elbows, knees, shoulders and hips (blend zones fitted to each model's seams), so no gaps open up when limbs bend. FaceTime shows the real person too.
- **Fuera Streets:** a new, sketchier district west of Red Road, across the old rail line under the "Bienvenidos" arch. Small run-down houses behind chain-link fences, graffiti, burnt-out cars in empty lots, basketball courts, San Fuerarara crews hanging out on corners, and lowriders everywhere. Tacos El Santo (+HP), Hop City Customs (buy a lowrider, then hold WHEELIE to hop and STOPPIE to rock it side to side), Fuera Liquors, and El Patio, the gang's clubhouse. Homies get angry if you start trouble, until you're familia.
- **The Flamingo Casino is open:** slots, blackjack, European roulette, horse racing on Flamingo Downs (with a live race on the big screen), five-card draw poker against the dealer, the Flamingo Bar, and the **Lucky Wheel**: one free spin per in-game day for cash, guns, medkits, or the top prizes: a Neon Diablo, a Hyperion R1 or a lowrider.
- **Better indoor lighting** everywhere you can walk in (shops, banks, garages, lobbies, flats, the casino, UNDR, El Patio, Pier 9): steady warm ceiling light that doesn't go dark at night, and on Ultra the room's own lights.
- **Ragdolls:** people who die, get shot, blown up or run over go limp and tumble with real physics (thrown the way the hit came from, sliding to a stop, floating in water), and bodies get tossed again if you drive over them. Knocked-down people get back up. Same for you when you're wasted.
- **Car doors** swing open when you get in or out.
- **Smarter routing:** the GPS notices quickly when you leave the route (or drive the wrong way along it) and reroutes from where you are, preferring to keep going rather than U-turn.
- **Main Story (Tony):** Tony "Flamingo" Moretti vs. Salazar and his Barracudas, 8 chapters (a stolen ledger, a night in UNDR, a burning dockyard, a crooked-cop betrayal, and the fight for the port). It's not in the Jobs app: look for the pink **T** on the map. When you get there, Tony either FaceTimes you or turns up in person with his bodyguards (a cutscene). Finishing it pays $50,000 and puts a pink Neon Diablo in your garage.
- **Apartments:** 9 buildings, from a $28k Calle Ocho studio to $900k penthouses. Buy at the lobby concierge desk, ride the elevator up and walk around: real floors at real height with windows onto the city, a kitchen, living room, bed (sleep until 08:00 and heal), fridge, stereo, and a **wardrobe** to change your character. The five high-end towers stand out (coloured facades, light fins, gold canopies, glass balconies), have rooftop bars (some with pools you can swim in), a resident gym, and a **private 10-car garage**, marked with a purple **P** on the map, that only opens for owners. **Zamazama Estates** lists everything for sale, and you can buy right there.
- **Gyms:** 5, all in the high-end towers (Elevator → Gym). Buy a membership at the lobby desk ($2,500). Treadmills and squats train stamina (more max health, faster sprint), bench press, curls and the heavy bag train strength (harder punches).
- **UNDR:** from the casino lobby, take the elevator down to UNDR: LED wall, lasers, a dance floor that pulses to the beat, VIP booths, a bar (drinks heal you, a few make you tipsy, champagne makes it rain) and a **DJ booth**: paste a YouTube link and it plays in the club (for everyone in the club online too). You can dance.
- **Banks** got a proper banking hall: marble floors, columns, chandeliers, brass-barred teller windows, velvet rope queues, banker desks, and a vault lined with safe-deposit boxes, gold on pallets and cash carts. Shops are stocked on every quality setting.
- **Map:** Miami International Airport, Fuera Streets, Downtown, Brickell, Wynwood, Little Havana, Allapattah docks, Midtown, Coconut Grove, Biscayne Bay with 3 causeways, Star Island, the Venetian Islands, the Port of Miami, Miami Beach with Ocean Drive and the beach. Day/night cycle with neon at night.
- **Phone:** every app has its own look. Jobs, Messages (contacts text you instructions with location links that auto-route), Gangs, **Zamazama** (white store, Pharmacy / AmmoStation / Hammer Depot, drone delivery in 10 s with a live order tracker), **Zamazama Car** (your garage cars, $100, lands in 5 s), Maps, **QuickBuck**, **Dark Estates**, Online, Settings.
- **FaceTime:** mission givers call you with the briefing, with subtitles. Characters with a real model appear as themselves (head and shoulders, nodding along); the rest keep their animated cartoon faces. Decline and they text you instead.
- **Animations:** walk to the door and slide into cars, swing a leg over bikes, draw and holster guns. Your Glock and SG553 models are in your hands, and cops and gangsters carry guns too.
- **Cutscenes (Ultra):** your contact drives up in person to pay you after a mission, cops cuff you and drive you off when you're busted, slow-mo when wasted, the vault door swinging open. All skippable.
- **Robberies:** aim a gun at a cashier and keep aiming. AmmoStation clerks shoot back. Banks have tellers, a guard, and a vault you crack with the **$500 drill** (reusable, it sits in your inventory bar).
- **Garages:** 10 on the map, one per player. Your roller door opens when you come near; drive in and the car parks itself. Each garage has 5 floors × 10 bays and a real elevator (call it, wait for the ding, ride up or down). Dealership cars go straight in. Drive any car in to keep it.
- **Wheelies & stoppies:** earn money every second on one wheel. Better bikes pay more (BMX $1/s up to the Hyperion R1 at $20/s). There's a balance gauge: hold it in the green and don't loop it. Cops who see you get mad.
- **Police:** patrol cars cruise the city. 1–6 stars: cruisers, bikes, SWAT vans, and at **6 stars tanks and helicopters**. Lose them by staying out of sight, or at a Spray-N-Pray. On Ultra they're smarter: a patrol that sees your wheelie follows you (stop for a $150 ticket, or run and they call backup), patrols only join a chase when they see you, units search where they last saw you, and there are roadblocks at 3+ stars. Traffic stops at traffic lights, pulls over for sirens and overtakes.
- **Vehicles:** your models (Brazuca Hatch, Bayside Stallion, Rotary RX, Police Cruiser, the Vigilante 392 muscle car, the Kyoto 130 classic, and your helicopter as the police chopper) plus 17 more cars (taxi, vans, pickups, a Neon Diablo supercar, limo, bus, dune buggy, golf cart, monster truck, ice cream truck that plays a jingle…), 8 bikes, a tank, a helicopter and four planes.
- **Jobs:** 11 side jobs from Rosa, Big Mike, DJ Neon and Captain Reyes, plus endless Zamazama Flex courier gigs.
- Synthesised sound and a procedural synthwave car radio. No audio files at all.

## Admin cheats

Open the phone and tap the **dynamic island** (the black pill at the top of the screen) **10 times** quickly. Nothing shows until the 10th tap. The Admin cheats window has:
- **God mode** (no damage, no knock-downs, never wasted; a 🛡️ GOD tag shows at the top while it's on), heal, clear your wanted level
- **Stories:** pass the next chapter (or the whole storyline) of the Main Story, San Fuerarara, The Big One and Military Ops, with the pay and rewards
- **Estates:** unlock every apartment, gym membership, hangar, warehouse, base and base upgrade
- **Vehicles:** any vehicle free into your garage (cars, bikes, the tank) or dropped right next to you (helicopters and planes too)
- **Money:** +$10k / $100k / $1M / $10M or any amount
- **The AI Takedown:** reset it (in Stories) to play it again and see the other ending

Cheats only change your own save.

## How it stays fast on a potato 🥔

- **Small downloads:** every model is decimated and quantised (int16 positions, int8 normals) into `assets/models.bin` (~1.4 MB) and `assets/people.bin` (~2.3 MB, the characters). Cars and the city have no textures at all. The people get one small JPEG atlas each (`assets/people/`, ~1.2 MB total) that streams in after the game starts; on Low they keep baked vertex colours instead. No sound files at all.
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
js/archi.js                   building types, shop fronts + interiors, murals, plazas, sky bridges
js/metro.js                   Metrorail guideway, stations and trains
js/airport.js                 Miami International Airport, gates, hangars + planning boards, trespassing
js/flight.js                  flight model (forces, stall, flaps, gear, wing loss, landings), flight assist, AI autopilot
js/autoland.js                Auto-land onto your bunker airstrip (circuit, glide path, flare, rollout, taxi to the lift)
js/elevator.js                The in-world elevator cabin with the touchscreen floor panel (all floor pickers use it)
js/airrace.js                 Plane Races (courses, rings, AI pilots) + Tony's hangar chat
js/heists.js                  Warehouses + heists: planning board, crews, pickups, checkpoints, guards, vault, loot, payouts, online sync
js/casinobh.js                the Flamingo Casino back of house: parking P1, deliveries P2, security B1, the vault B2
js/govbh.js                   the Government Tower: exterior + lobby, security floor (vents, fire door) and vault level (lasers)
js/lobby.js                   the pre-heist lobby: line-up scene, info + invites panel
js/bases.js                   Underground Bases: the lift ride (shared, per-owner copies), garage, upgrades, hangar + airstrip, tunnels
js/basedrone.js               the Drone Room's recon drone
js/milops.js                  Military Ops: chapters, the briefcase cutscene, crew sync, QuickBuck payouts
js/quickbuck.js               QuickBuck: balance, activity feed, sending money to friends
js/billboards.js              billboards: placement, the fake-ad atlas, tri-vision flips, LUMEN's live screen + hijack
js/aitakedown.js              The AI Takedown: steps, Ironveil (chase + on foot), cutscenes, the choice, breakers, core, payouts
js/offices.js                 Offices: leasing, the lobby elevator scene, the office floor, Marisol, Helicopter Dropoff, Car Service
js/island.js                  Cutler Point Port + Cayo Negro (outside), Casa Negra inside, the Moray, the boats, the loot
js/port.js                    Cutler Point Port: buying it, the Moray at her berth
js/islandraid.js              The Island Raid: guards + stealth, searchlights, the house, the vault, cutscenes, crew sync, payouts
js/secvan.js                  The Security Van Takedown: the truck and its crew, takedowns, the back doors, crew sync, payouts
js/vossbunker.js              Voss Dynamics Site 9: the compound outside + the bunker (blast door, cameras, server room)
js/outskirts.js               the Everglades + South Dade: ground, trees, ponds, highways, ROAD CLOSED, base compounds
js/ride.js                    riding along in friends' cars online (seats + door animations)
js/admin.js                   the hidden admin cheats window (tap the phone's dynamic island 10 times)
js/models.js                  binary model loader + procedural vehicles/people/props
js/characters.js              poses, movement, instanced character rendering
js/vehicles.js                vehicle data, car (gearbox, weight, grip) + bike physics, dents, parts breaking off, breakdowns, rendering
js/tuning.js                  Race Eligible cars, car + bike stats, performance index, Auto Shop parts
js/races.js                   street races + Bike Races: schedule, pins, routes, barricades, arrows, AI racers/riders, stats
js/groups.js                  group chats + Race groups: saved per player, synced peer to peer, hosted races between friends
js/autoshop.js                Auto Shop tuning menu (cars and bikes)
js/player.js, js/input.js     player controller, camera, keyboard/touch/gamepad
js/npc.js, js/police.js       traffic, pedestrians, wanted system
js/places.js                  shops, banks, vaults, garages, dealerships, spray shops
js/drones.js, js/missions.js  Zamazama deliveries, missions
js/phone.js, js/facetime.js           phone apps + FaceTime faces
js/ui.js, js/minimap.js       HUD, maps + routing
js/ultra.js                   Ultra renderer (PBR, shadows, bloom, sky, water)
js/garage.js, js/cutscene.js  garages + elevator, cutscenes
js/scenes.js, js/crew.js      walk-and-talk scenes, buddies / followers / tails
js/stories.js                 San Fuerarara + Reba McReba chapters
js/fuera.js                   Fuera Streets, El Patio, Pier 9, the Federal Reserve
js/casino.js                  casino games + the Lucky Wheel
js/buildings.js               apartment towers, lobbies, floors, gyms, rooftops, the casino + UNDR
js/story.js                   the storyline engine + Tony's chapters
js/net.js, js/roomcore.js     multiplayer client + shared room logic
js/relay.js                   tiny MQTT-over-WebSocket client (the browser multiplayer relay)
server/server.js              optional dedicated server (Node, no dependencies)
tools/convert_models.py       rebuilds assets/models.bin from Models/ (Blender 3.x)
```

The characters come from `Models/NPCs` (zips, incl. RAR inside): the converter finds their joints (or uses Tony's skeleton), swings T-pose arms down, splits them into the 9 rigid body parts and packs each one's textures into an atlas. Rebuild only the people with `... -P tools/convert_models.py -- people`, or only the cars/props with `-- cars`. Car wheels are found automatically (the biggest well-covered circle touching the ground at each corner) and exported as separate parts so they can spin; wheels too dense to decimate (wire wheels) are rebuilt as clean low-poly rims.

To change or add models, edit `tools/convert_models.py` and run it (old FBX 6 files like the "130" car go through `tools/fbx6_to_obj.py` automatically):

```bash
/Applications/Blender.app/Contents/MacOS/Blender -b -P tools/convert_models.py
```

three.js loads from a CDN (`js/three.js`). For fully offline play, download `three.module.min.js` (r160) next to it and change the URL in that file.

Debugging: open the console and use `MT` (the game state), e.g. `MT.save.addMoney(100000)`, `MT.police.set(6)` or `MT.save.data.story = 5` (jump the main story). Phone → Settings → *Start over* erases the save.
