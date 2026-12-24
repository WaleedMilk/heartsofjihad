# Age of Sultanate: Game Design Document (source of truth)

Starting values are tunable; real numbers live in `packages/sim/src/data/`.

### Win condition and structure
- **Destroy every enemy Citadel (Qal'a)** to eliminate that player. The first Citadel is free; more can be built (1.5) to claim new bases, and a player is out only when none of their finished Citadels stands. Citadels claim borders, and buildings go inside your borders (see 1.1).
- **Modes:** FFA (2–6), teams (2v2 or 3v3, shared vision, a team is out when every Citadel has fallen), and AI bots to fill slots or for practice.
- **Spectators:** anyone who joins a full or running room, players beyond a smaller map's limit, and players whose Citadel has fallen can watch (see "Online play since M5").
- **Pacing guards:** a surrender vote, and from 28 minutes "Sudden Siege" (Citadel damage taken ramps up to +50% by minute 36). Hard end at 40 minutes, decided by score.

### Economy (light)
- **Gold:** settlers dig gold veins directly (no mine building). Veins come in three kinds (1.5): a **main** vein inside each start (1,200 gold, 4 diggers), a **natural** just outside it (1,800, 4) and a contested **rich** vein at the third base (3,600, 6). Each digger makes 1 gold/s. A settler carries 10 gold, walks it back to the nearest Citadel to deposit, then returns. Builders of a mine start digging when it finishes. Gold buys units; the Citadel adds only a tiny passive trickle so nobody soft-locks.
- **Wood:** settlers chop trees, carry 10 wood at a time and walk it back to the Citadel to deposit (a Lumber Camp is a later idea). Wood pays for structures.
- **Trees:** a cut tree respawns after **75 s** (you asked for 60 s) and a burnt tree regrows after **4 min** (you asked for 5). Research said 60 s makes wood close to infinite and 5 min is a quarter of a match, so both were nudged. A forest also regrows to at most **70%** of its original trees while being chopped. All values are in `data/world.ts`; we'll log wood per minute in bot matches and adjust.

### Units (soft counter triangle; starting values, all in `data/units.ts`)
| Unit | HP | DPS | Range | Speed | Cost | Strong vs |
|---|---|---|---|---|---|---|
| Settler | 40 | 2 | melee | 4 | 50g | builds, chops, captures |
| Infantry | 100 | 10 | melee | 4 | 60g | cavalry ×1.3; can **torch trees** |
| Archer | 60 | 5 | 6 | 4.5 | 50g+20w | infantry ×1.4 |
| Cavalry | 120 | 10 | melee | 8 | 120g | archers ×1.5; **charge** +50% decaying over 8 s plus an impact hit; can't use cliffs (only ramps) |
- **Formations** (one hotkey each, about 1.5 s to switch):
  - **Line:** archers in line get a volley bonus.
  - **Square:** −30% damage from cavalry and the front, −40% speed.

### Buildings
- **Citadel:** the starting building, and buildable (1.5: 350 gold + 300 wood, up to 4, 18 tiles apart, inside your borders). It trains settlers, takes deposits, claims a border, is the commander's respawn point, and fires arrows.
- **Barracks** (wood): trains infantry and archers.
- **Stable** (more wood): trains cavalry.
- **Armoury** (1.5, 200 wood): researches one-time upgrades (Fletching, Forged Mail, Wheelbarrows, Knight's Stables).
- **Archer Tower:** shoots enemy units first, then enemy buildings, in range. At most **10 per player** (standing or under construction).
- **Settler improvements:**
  - **Watchtower:** built on hills only, a **lookout**: large vision (14), no weapon. It never shoots (that is the archer tower's job).
  - **Bridge:** crosses a river. It can be burned or demolished and repaired.
  - **Road:** +45% move speed, and a road cancels the ground's slowdown first (dunes, hills), so roads over rough ground are worth a detour.
  - **Palisade:** blocks cavalry and sight, and can burn.

### Terrain and map mechanics
- **Forests:**
  - **Line of sight:** they block it. Units inside are hidden unless an enemy is adjacent.
  - **Ambush:** the first volley from inside a forest gets +25%.
  - **Movement:** slows units, with cavalry slowed most.
- **Fire:**
  - **Starting fires:** infantry torch trees, including your own forest as scorched earth, with a smoke warning about 10 s before it catches. Fire spreads by a cellular automaton over tree tiles.
  - **Firebreaks and spread cap:** a gap of 2 or more tiles (roads, water, rock) stops it. There is also a cap on how far one fire can spread.
  - **Units caught in it:** they **catch fire and take damage over time** until they leave.
- **Elevation:**
  - **High ground:** raised plateaus give +15% range and +3 vision, and attacking uphill costs −20% damage.
  - **Ramps** are chokepoints, and **cliffs** block cavalry.
- **Rivers:**
  - **Crossings:** deep water is impassable, and fords slow every unit type.
  - **Bridges:** players can build them, and **burn them** as denial.
    - **While burning (5 s):** every unit on the bridge takes fire damage and catches fire.
    - **On collapse:** the bridge is destroyed, and any unit still on it **falls into the river and is swept downstream** (same sweep as the flood: about 60% of max HP lost, brief stun, fire put out). The river itself never delivers the killing blow, so only fire or enemies finish a unit off. Burn rate is 9 HP/s: settlers standing on it all 5 s die, infantry and cavalry survive badly hurt. Units that run off in time are safe, so a burning bridge is a deadly trap but also a visible, escapable one.
- **Biomes:** desert dunes, badlands, marsh, steppe, olive groves and plateaus, each with movement modifiers per unit type (a table in `data/terrain.ts`).
- **Neutral capturable points** (occupied uncontested to capture):
  - **Ruined mosques:** the only mosques; players can't build them.
    - **Healing:** they heal the holder's units nearby.
    - **Ababil swarm:** anyone who damages a mosque gets an abstract swarm of birds pelting their nearby troops.
  - **Ruined watchtowers** on key high ground.
  - **Oases or wells**, which boost nearby gold mines.
  - **Ancient ruins:** pay about 1 gold/s to whoever holds them (plus a small bonus on first capture); retakeable.
- **Events:**
  - **River flood:** once per match, after minute 8, with a 10 s audio and visual warning. Units in the riverbed or on fords are **swept downstream, lose about 60% HP and are stunned briefly**. Fords stay impassable for 90 s.
  - **Sandstorm:** once per match. It is a **moving storm front** that crosses the map and **never enters a fixed radius around any Citadel**. Inside it there is **total fog**: units see nothing and can't be seen. It is ideal cover for raids.
- **Fog of war:** you see only what your team sees; buildings you have seen stay on your map. Enemy bases are not marked anywhere: find them by scouting. The AI plays by the same rules (1.5). Watchtowers and high ground are the scouting tools.
- **Map generator:** seeded noise plus Poisson-disk resources and JSON feature stamps.
  - **Symmetry:** rotational for FFA, mirror for teams.
  - **Fairness checks:** BFS path checks, at least 2 routes between neighbours, and resources balanced within ±5% per player. Maps that fail are regenerated.

### Maps (selectable, hand-authored)
Players pick from a list of named maps on the setup screen and in the online lobby (`?map=<id>` skips it). Each map is a `MapDef` in `packages/sim/src/maps/`. **Landmark maps are fully hand-authored**, tile by tile (an ASCII/JSON grid with a legend plus a feature list: starts, gold, ruins, landmarks), so every game on a map has the same layout. The procedural generator remains as the **Open Steppe** map. Every map must pass automated fairness checks (equal start conditions, balanced gold and wood, connected routes for infantry, path lengths between starts within a few percent) as Vitest tests.

Launch list (decided with the user, 7 maps):
- **Open Steppe:** procedural; forests, rivers, plateaus with cliffs and ramps.
- **Constantinople:** 192x120, 2-4 players (two to a shore). Ruined Byzantine buildings and a **wide strait that splits the map**. Land units cannot cross it; players need **boats**. The monuments (ruins) stand on each shore.
  - **Dock** (settlers build it on the shore, wood cost) trains **Transport Boats**: carry about 8 land units, slow, weak against archers and towers, can be burnt or sunk. Land units board by moving to a boat at the shore and unload at another shore. There is no navy beyond transports.
- **Cairo:** the **Great Pyramid** is a neutral fortress anyone can capture by occupying it. The holder can **garrison about 10 units** inside (protected, slowly healing), gets **arrow fire from the top with the high-ground bonus**, and loses it if the garrison is wiped out. A fight for the middle of the map.
- **Merv and Raqqa (3 players only):** 150x150 maps with 3-fold fairness (every tile is folded into one 60-degree wedge). Merv: an open Silk Road plain with ridges, groves and a Diwan in the middle. Raqqa: three rivers meet at a central plaza (Diwan), each wedge has a stronghold hill with one ramp, one ford per river.
- **Baghdad (Round City):** 192x120, 2-4 players (two to a bank). A circular walled city on the Tigris with a single **ford at the very centre** as the only natural crossing; everything else is built bridges, made for burning. No centre prize.
- **Hattin:** dry hills and scrub; fire tactics and ambushes; water is the prize.
- **Alamut:** a mountain fortress with cliffs and one or two ramps; cavalry is weak here.
- **Granada / Alhambra:** hills, olive groves and terraced plateaus.

### Commanders (personal hero kits, not army-wide powers)
**Design rule:** a commander is a distinctive fighter with their own **mount or weapon**, a **signature attack**, one **small personal ability**, and a **modest passive**.
- **Who an ability can affect:** only the commander, a single target, or a tiny radius of 2 tiles or less. Cooldowns are 20–40 s.
- **What is ruled out:** no area buffs or debuffs on whole armies, and no summons of groups.
- **Passives:** an economy or building nudge of about 10–20%, or a small aura of 4 tiles or less for about 10%.
- **Strength:** a hero should beat about 3 basic units but lose to 5–6 or a good counter.
- **Death:** a dead commander respawns at the Citadel after 60 s, and the timer grows +20 s with each death. The killer gets a **150 gold bounty**.
- **Portraits:** each commander is shown only as an **Arabic calligraphy tughra emblem** with banner colours. The hero on the field has a banner bearer and no detailed face.

Ertugrul Gazi, Ibn Taymiyyah and Nizam al-Mulk retired in 1.5 (see Milestone B below).

| Commander | Mount / weapon | Signature attack | Personal ability | Passive (modest) |
|---|---|---|---|---|
| Salahuddin al-Ayyubi | On foot, sword | Swordsman with a green mantle and spiked helm | **Forced March:** +60% speed for 4 s | Units within 4 tiles +10% armour |
| Suleiman the Magnificent | On foot, heavy armour and mace | Slow, tanky, bonus damage vs buildings | **Fortify:** one friendly building +50% armour for 12 s | Buildings +15% HP |
| Harun al-Rashid | On foot, scimitar | Medium melee | **Purse of Baghdad:** pay gold to convert one damaged enemy basic unit (cost 1.5× unit price) | Gold mines +10% |
| Baybars | On foot, sword | Fast, hard-hitting swordsman | **Feigned Retreat:** dashes backwards; his next hit within 5 s deals double damage | Roads give him +40% speed (Barid) |
| Alp Arslan | On foot, bow and sword | Strong archer that switches to sword in melee | **Lion's Leap:** short leap that stuns the units it lands on (2 tiles radius) for 1.5 s | Commander +15% HP |
| Umar Mukhtar | On foot, long rifle | Long-range, slow single shots | **Desert Ghost:** invisible while standing still 3 s, first shot from stealth +50% | +20% speed in desert and badlands |

### Fun and retention features
- **Post-match screen:**
  - MVP awards.
  - Biggest fight.
  - "Burned the most forest."
  - Commander kills.
  - Ababil victims.
- **Rivalry and rematches:** persistent head-to-head records between friends, kept per room code and per name, and a one-click rematch.
- **Learnability:** depth comes from terrain, timing and formations, not APM. Hotkeys are minimal, and there's an optional tutorial sandbox against bots.


## M4 implementation notes (commanders and neutral points)
- **Commanders** are ordinary body kinds (cavalry / infantry / archer sprite) drawn 1.3x with a gold ring and pennon; stats, abilities and passives live in `packages/sim/src/data/commanders.ts`. The player picks one on a start screen (`?hero=<id>|none` skips it); bots get random distinct ones. `Q` casts the ability. Dead commanders respawn at a Citadel after 60 s (+20 s per earlier death); the killer earns 150 gold.
- **Deviations from the table above:** Desert Ghost is a timed 8 s vanish (breaks on attacking) instead of "invisible after standing still 3 s"; Ertugrul does not yet shoot while moving; Alp Arslan is an archer body with a bonus-HP passive and does not swap to a sword; Suleiman's Fortify and passive are damage reduction rather than raw HP. Bots do not cast abilities yet.
- **Neutral points** (`data/points.ts`, mapgen places one set per player sector): ruined mosque (heals the holder's units, and striking it calls the Ababil down on the attacker's own troops nearby while the mosque stays unharmed), ruined tower (holder sees 12 tiles around it), oasis (+50% on the holder's nearby gold mines), ancient ruins (one-time 150 gold + 100 wood). Standing alone within 2.5 tiles for 8 s captures; contested points pause.

## M4.5 implementation notes (maps, docks, boats, pyramid)
- **Map authoring:** maps are small scripts in `packages/sim/src/maps/` built with `MapBuilder` (shapes, plateaus with ramps, rings with gates, paths, scatter) with 2- or 4-fold rotational symmetry, so every player gets identical surroundings. `validateMap` checks fairness (clear starts, gold and wood near each start, walkable points, connectivity, symmetry; naval maps need a dock site per start and must really be split by water). Maps: Open Steppe (procedural), Hattin, Alamut, Granada, Cairo, Baghdad, Constantinople. The start screen has a map picker (`?map=<id>` skips it).
- **Docks and boats:** the Dock is built by settlers on a shoreline (150 wood) and trains the Transport Boat (40 gold + 120 wood). Boats sail water only, carry 8 land units (right-click a boat to board, `U` to unload on a shore) and are unarmed; a sunk boat drowns everyone aboard. Bridges block boats. Bots build a dock, make boats and ferry troops when the enemy Citadel cannot be reached on foot.
- **Great Pyramid (Cairo):** a neutral fortress at the map centre. Stand beside it to capture it; holders garrison up to 10 units (right-click it, `U` to leave) who are untargetable, slowly heal and shoot arrows (stronger with more inside, range 10). Attackers' blows fall on the garrison one defender at a time; once it is wiped out the fortress is lost. A garrisoned pyramid cannot be captured by walking up to it.
- **Orders:** settlers can take attack orders (2 dps, they never auto-engage). Mosques and the Pyramid can only be attacked with the deliberate attack order (`C`, then click), never by a stray right-click.

## Playtest round 3 changes
- **Combat feel:** idle soldiers (commanders included) scan well beyond weapon range (at least 9 tiles), always prefer enemy units (armed, then settlers) over buildings (towers before sheds; a soldier hitting a building switches to any enemy unit that comes into reach), hit back at attackers, chase only up to a leash (14 tiles) and walk back to their post. Dead target = next target at once. `C` then click the ground is attack-move; plain move ignores enemies. Settlers can be ordered to attack (2 dps) but never auto-engage.
- **Escorts:** right-click your commander with units selected to assign them as escorts; they move with the commander, fight on their own and rejoin. Any direct order frees them. Commanders are banner units: a tall standard in team colour plus a name tag.
- **Controls:** Shift+click = right-click (laptops); Ctrl/Cmd+click adds to the selection; double-click selects every unit of that kind on screen; `E` all soldiers, `V` all settlers, `I` idle settlers, Ctrl+A everything (also HUD buttons). Hovering shows a click box around the unit and a crosshair over enemies.
- **Economy:** gold comes from natural **gold veins** (no mines to build): right-click a vein with settlers. Max 4 diggers per vein (extra settlers go to another vein), and each vein holds 3500 gold, so it runs dry after roughly 14 minutes of full crew. Trees no longer regrow once chopped (stumps are permanent); only burnt forest regrows, after 5 minutes. Roads cost 2 wood per tile, give +45% speed, and only go on open ground. Builders scale almost linearly (workers^0.9). Unit cap **40** per player (settlers and the commander count; queued units count). Pathfinding follows roads instead of cutting corners across slower ground.
- **Units:** cavalry is much faster (14). New: Spearman (barracks, 2.2x vs cavalry), Knight (stable, heavy Mamluk cavalry), Mangonel (new Siege Workshop, range 9, 3.5x vs buildings).
- **AI:** three difficulty levels (easy / normal / hard) in `packages/sim/src/data/bots.ts`: reaction time, economy size, number of production buildings, first wave size, towers, advanced units and commander ability use. Chosen per seat on the setup screen.
- **Setup screen:** map, player count, AI difficulty and commander per seat. `?hero=<id>|none` skips it.

## M5 online play
- **Rooms:** each room code is one Durable Object (`apps/worker/src/index.ts`, logic in `room.ts`) holding a lobby and then the authoritative 10 Hz sim. The host sets map, seat count, per-seat team / commander / AI difficulty; empty seats become AI at start. Players join by room link (`?room=CODE`) or from the setup screen's online section.
- **Netcode:** clients send commands (the server checks the command's owner is the sender's seat and that the shape is sane); the server sends each player a fog-filtered binary snapshot every tick (~2 KB early game). Seat tokens live in localStorage, so a dropped player reconnects into the same seat; the match keeps running (their units idle) while they are away.
- **Local dev:** `pnpm --filter @hoj/client build`, `pnpm worker:dev` (wrangler, port 8787), then `pnpm dev` (the Vite dev server proxies `/ws` to wrangler); open two tabs on `http://localhost:5173/?room=TEST`. Deploy: `wrangler login` (you), then `pnpm deploy`.
- **Not done yet:** surrender vote, chat. (Spectators, rematch and surviving a deploy came later; see below.)

## Easter eggs
Two unlockable commanders, entered with cheat codes in the terminal in the ⚙ Settings menu (see `packages/sim/src/data/secrets.ts`; unlocks are per device). **The Agent** (modern suit and tie; set the real name in `AGENT_NAME`): about 12 HP, his whole army runs from any enemy it sees and will not fight, his settlers dig double gold, and his ability calls a missile in from off-screen onto a tile **within 18 tiles of him** (so he cannot nuke a distant base) that wipes out everything within 5 tiles and sets forests alight. **Ahmad Raza Khan** (a staff-wielding sage): a force field blocks every arrow fired at him and allies within 3 tiles, and his ability is an instant laser beam along a line.

## M6 (in progress): events, plateaus, feedback
- **Flood:** once per match, 8-13 min in (drawn from the seed, never from the shared sim RNG), only on maps with fords. 10 s warning (fords pulse red, banner, alarm), then every unit on a ford is swept ashore (about 60% HP lost, stunned, never killed by the water itself) and the fords are impassable for 90 s. Data: `EVENTS.flood` in `data/world.ts`; logic `systems/events.ts`.
- **Sandstorm:** once per match, 5-12 min in, 12 s warning naming the side it comes from. A 13-tile dust circle crosses the map; inside it nothing sees and nothing is seen (fog is cleared there for every team). Tiles within 14 of any Citadel start are never covered. `stormCovers` is pure and shared by sim and client.
- **Setup:** both events are checkboxes on the setup screen and in the online lobby (host only); `?flood=0` / `?storm=0` for quick starts.
- **Plateaus:** every plateau is ringed by a continuous cliff wall with one to four deliberate 3-wide ramps (one toward the map centre, a second on the far side of big plateaus). Tiny hills become rock outcrops; bases, veins and capture points are never walled in. Ramps are drawn as a grassy slope with a worn dirt trail, no markers. Units on high ground see 4 tiles farther and ranged units and towers get +30% range; the watchtower is a lookout (no arrows).
- **Post-match screen:** per-player table (kills, lost, gold, wood, forest burned, commanders felled), awards (only for a strictly best, positive stat), biggest fight with a "show me" jump, your local win/loss record, Play again and View battlefield. Also shown, with "Keep watching", when your own Citadel falls mid-match.
- **Alerts:** attacks on your units or buildings ping the minimap (pulsing red rings), show a toast and sound an alert; **Space** jumps the camera to the latest one.
- **Audio:** ZzFX effects (`sfxData.ts`, synthesised in `audio.ts`) for orders, selection, combat, fire, flood, storm and abilities, distance-attenuated, plus a procedural Hijaz-mode drone and plucked melody. Master / effects / music sliders in Settings.
- **Tutorial:** a guided first match (`?tutorial=1` or the button on the setup screen) against an easy bot with no events; each of seven steps waits for you to do the thing.
- **Not done yet:** per-name rivalry records (a local win/loss tally exists), a surrender vote, chat. See `docs/POLISH_REVIEW.md` for the design review.

## 1.0 polish pass
- **Name and address:** the game is called Age of Sultanate and lives at cordobatech.ca/war (version 1.1 in progress, see `CHANGELOG.md`).
- **Roster for 1.0:** infantry, archers, cavalry, settlers, plus mangonels (Siege Workshop, range 9, 3.5x damage to buildings) and transport boats. Spearmen and knights stay in the data files but are not trainable (barracks: infantry and archer; stable: cavalry) and the bots never build them.
- **HUD:** one themed icon set, selection cards with health, a 3-column command grid with hotkey badges and costs (unaffordable costs in red), a production queue with cancel-and-refund and rally flags, a left badge column (soldiers, settlers, idle settlers with a count, control groups), an alert feed (building finished, idle settlers, enemy near base, commander fallen, under attack), hover cards, pause, resign, collapsible help.
- **Controls:** Shift/Ctrl+1..9 set a control group, 1..9 recall (twice to look), Z cycles formation, P pauses (offline), `.` centres on the selection, Space jumps to the last alert, edge scrolling, middle-mouse pan, eased wheel zoom (a mouse wheel zooms; **Trackpad scrolling** in Settings > Graphics makes two-finger scroll pan and pinch zoom). Touch: tap selects or orders, one finger drags to pan, two fingers pan and pinch-zoom. Players show by name (lobby names, "AI n" or "You") rather than colour, with a players/watching count above the list.
- **Feel:** order ripples and faint path lines for selected units, hit sparks and flash, arrow arcs, melee swings, dust, layered wind-leaning flames, smoke, damage overlays at 66% and 33% health, rubble where buildings fall, per-commander sprites, hero name plates.
- **Look:** taller plateau cliffs with strata, per-map tree species and ground palettes, directional dunes, deeper water, boulders. Menus: title screen, one-screen match setup with map previews, themed controls and tabs in Settings, staged end screen.
- **Sound (music is currently switched off, `MUSIC_ENABLED` in `audio.ts`):** layered variations, per-unit-class acknowledgements (non-verbal), ambient wind, water and fire beds, music that moves between peace, tension and battle with the fighting on screen.
- **Not done:** cloud shadows and other ambient weather, water animation, diagonal sprite facings, higher-resolution sprites, role pips on health bars, chat and emotes (dropped on request).

## Online play since M5
- **Spectators:** a full lobby grows a seat for each newcomer up to 6; beyond that, or in a running match, newcomers watch. Picking a map for fewer players than are seated never kicks anyone: the lowest seats play (the host always does) and the rest spectate when the match starts (they are shown "Spectates" in the lobby). Spectators and defeated players follow one player's fogged view and switch with Tab; they cannot command. The top-left list shows "N players, M watching". The server keeps each team's explored map and sends it on (re)join and on a view switch, so a refresh does not black out forests you had already scouted.
- **Rematch and the lobby:** the end screen's Rematch sends everyone back to the same lobby (AI fill-ins reopen); a finished room nobody is in resets itself for the next visitor. Players can rename themselves; the host can kick (lobby only) or free a disconnected seat.
- **Reconnects:** a dropped player keeps the seat and the host role for 30 s, the match continues without them, and rejoining restores roads, terrain and the explored map. Quiet sockets are replaced on both sides (client after 9 s, server after 2 min).
- **Surviving deploys:** the room (lobby, tokens, world) is saved to Durable Object storage every 5 s and on lobby changes, and restored on restart; saves are versioned (`SAVE_VERSION`) and a mismatched save just resets that room to the lobby. A failing tick is skipped, a bad command dropped.
- **Mangonel:** sight 9 (it out-sees an archer tower, sight 8, as it out-ranges it, 9 vs 7).


## 1.1 (in progress)
Decided with the owner after playtest feedback ("collecting is too addictive, little reason to fight, turtling works"). Built in milestones; **Shipped** means in the code now.

**Shipped**
- **Unit damage cut:** everything that damages a unit (melee, arrows, charge impact) is multiplied by `COMBAT.unitDamageMult` = 0.85 (`data/combat.ts`). Damage to buildings is untouched. Mangonel HP is 117.
- **Speed classes:** a move order caps a group's speed per class (foot / mounted / siege, `speedClassOf` in `data/units.ts`), not at the slowest unit overall. Attack orders and chases clear the cap; the Square formation's speed penalty only applies to units under a move order.
- **Bottom bar:** building tiles are grouped Production (barracks, stable, siege workshop, dock), Defense (archer tower, watchtower, palisade) and Extra (bridge, road) with colour-coded tile edges; the HUD scale auto-fits screen height; the commander card is beside the minimap; role markers and team rings show when zoomed out.

**Built (sim + client: borders tinted with an edge line, flag tile in Extra, n/cap in the top bar, refusal toasts; not yet playtested)**
- **Borders and flags** (`data/territory.ts`, `territory.ts`, `systems/territory.ts`): Citadel border radius 13, wood flag (40 wood, 8 s, radius 7, spaced 4 apart, max 14). Nearest source owns a tile. Gathering wood/gold, roads and every building only inside your own borders (bridges are the one exception: they can go anywhere). New flags only where connected back to the Citadel; a cut-off flag keeps its border but cannot found more. A vein outside your border is no longer dug.
- **Unit cap** 20 + 1 per 20 owned walkable tiles beyond 350, max 80. Over the cap training pauses and units move 10% slower (`TERRITORY.overCapSpeed`).
- **Gold:** veins hold 1,800; each start has exactly one vein inside its border and at least one more within 26 tiles (all maps and the generator; `validateMap` enforces it). The Citadel trickle stays.
- **Bots** plant flags toward gold, wood, or the dock shore (profile `flags`: easy 2, normal 6, hard 9).
- **Archer towers** debuffed: dps 9 to 7, range 7 to 6.5, build 18 s to 28 s. **Allied buildings can no longer be torched.**
- Alliances already exist: the lobby team button, and no friendly fire for units, towers or orders.

**Built: stances, shieldman, forest cover, smart targeting** (data in `STANCE`, `COVER`, `COUNTER` in `data/combat.ts`; not yet playtested)

**Decided, not built yet** (see `CHANGELOG.md` when each ships; formation marching and no-stacking, centre prize, brigades strip, key remapping remain)
- **Client for borders:** draw borders, flag placement ghost, sprite, n/cap display in red when over, toasts for refused orders, tutorial step, `SAVE_VERSION` bump.
- **Battle mechanics (owner's picks):** spearman **brace** stance (extra damage to chargers, most vs cavalry; slow to enter/exit; auto-exits and attacks once charged); new **shield soldier** (costlier infantry) with a **shield stance** (defense bonus, immune to arrows, cannot move or attack, exit only by player, arrows visibly stick); **forest cover** (less arrow damage in trees; palisades give no cover but block arrows); **smart targeting** (counters first); groups **march in formation** and units never stack. Not chosen: flank damage, mangonel splash, retreat penalty, regen.
- **UI:** brigades strip (named control groups on hotkeys) and key remapping in Settings.
- **Centre prize:** a neutral point at each map centre that heals, gives vision and +5 unit cap to its holder.
- **Spoils and veterancy:** kills pay ~20% of the unit's cost; units earn up to two ranks from kills; the 30-minute cap score becomes a Renown score (kills, razed buildings, objectives) instead of Citadel HP.
- **Defeated players** keep their commander as a neutral ghost in the map centre after a 5 minute wait, moving at 60% speed (hostile only to whoever it attacks, for 30 s), with full-map vision; a crown marks the leader's name.
- **Retention:** per-seat handicap, Regicide and King of the Hill mutators (hold the centre prize or pyramid 3 minutes in total), rematch with changes, rivalry by name, post-match key moments, tutorial skip.
- **Look:** diagonal facings, ambient world life, combat juice, bundled fonts.
- **Parked:** doctrines and other ideas are in `docs/FUTURE.md`.


## 1.5 (in progress)
Decided with the owner on 2026-12-03 after a friend's review of 1.0 (AI ignores fog, not enough strategy, useless ruins, want StarCraft-style expanding, bigger and wider maps). Milestone A (foundation) is built; Milestone B (six leaders with their own doctrines) waits for the owner's playtest. Details in `CHANGELOG.md`.
- **Fair AI:** bots act only on what their team has seen and remember it for 90 s; they find enemies by sending a scout through unexplored ground (never by reading start positions); they defend in proportion to the threat, retreat beaten waves, raid settlers, take ruins and the centre, counter what they have seen, and expand.
- **Expanding:** buildable Citadels; you are out when all have fallen. Buildings left outside your borders crumble over 2 minutes.
- **Maps:** wide rectangles (2 players 176x104, 4 players 192x120), mirrored or turned so every player has the same ground. Each start has a main base (rock rim, one exit, one small vein), a natural just outside, and a rich third toward the middle with ruins. Opponents are 60-80 s apart on foot in two-player games.
- **Armoury upgrades** and **team tribute** by caravan (interceptable).
- **Pacing:** hard end at 40 minutes; Sudden Siege ramps Citadel damage from 1x at 28 minutes to 1.5x at 36.
- **Phones:** landscape layouts, one-finger box select, a rotate prompt in portrait.

### Milestone B: leaders (kits signed off 2026-12-03)
Six leaders replace the commander list (Ertugrul, Ibn Taymiyyah and Nizam al-Mulk retire; the easter-egg commanders stay). Each keeps his hero unit on the field and adds one signature rule, unique units or a building, something he gives up, and two map-wide powers on long cooldowns. Numbers are starting values, tuned in B4.

| Leader | Signature | Unique | Gives up | Powers |
|---|---|---|---|---|
| Salahuddin | His troops take half damage from fire | Naphtha thrower (trained at the workshop, 80g 60w: range 5, pots splash and set the man hit alight); well (60 wood, puts out fires within 4 tiles) | Mangonels | **Firestorm** (a radius-2.5 blaze for 6 s, even on open ground; burns everyone inside, his own men at half rate; men not under a direct order walk out of it, and swordsmen will not chase into it) · **Rally the Army** (his units heal 30% over 10 s) |
| Baybars | Riders trained at the Citadel; roads half cost and quick to lay | Mamluk knight, mounted archer | Shield soldiers; weaker towers | **Mamluk Charge** (riders +50% speed and charge damage, 8 s) · **Remount** (riders heal 40%) |
| Alp Arslan | Pack up: a built Citadel becomes a yurt train (slow unarmed unit, 1500 HP, keeps the Citadel's health share; queued units refunded) after 20 s standing still. Settle: it rolls to any ground no other player holds (18 tiles from his other Citadels) and unpacks for 20 s into a Citadel. While packed its borders, arrows, training and deposits are gone, but a living yurt train keeps him in the game; losing it with no Citadel standing loses | Horse archer at the stable; the yurt train | Palisades, archer towers | **Great Migration** (one Citadel packs and unpacks at once; the train takes no damage for 60 s) · **Steppe Riders** (4 free horse archers at a Citadel) |
| Suleiman | Gun battery (100g 200w, 2x2): shells the nearest seen enemy building within 13 tiles every 3 s, 6 gold a shell, never men | Janissary musketeer (barracks, 90g: range 5, slow, musket balls ignore shields and forest), bombard (workshop, 220g 120w: range 10, wrecks buildings) | Soldiers cost 15% more gold and march 10% slower; his riders build no charge | **Kanuni Order** (buildings repair 25%, train 30% faster, 20 s) · **Janissary Levy** (4 Janissaries at once at a barracks) |
| Umar Mukhtar | Camps (30w, 150 HP, build 5 s) replace flags: placed on any ground no other player holds, no link home needed, claim 6 tiles, seen by enemies only within 4 tiles, burn down in seconds. His units hide on dunes as everyone hides in forest (seen only from 2 tiles) and lie in ambush there | Rifleman (barracks, 70g 25w: range 7, fragile, bullets ignore shields and forest) | No workshop and no flags; Citadels have 75% health | **Vanish** (all his units invisible, 15 s) · **Supply Cache** (a finished camp anywhere explored) |
| Harun al-Rashid | **Market** (180w, 2x2, up to 3) trains **caravans** (camels, 100g, unarmed, at most 6, no orders): each shuttles by itself between his Citadels, Markets and the ruins or Diwan his team holds, going to the farthest stop and paid 0.28 gold per tile of straight-line distance on arrival, so long roads (a far second Citadel, a held ruin) pay and short ones do not. **Hire** (toggle on any training building): a soldier steps out at once for +60% gold, no queue | Caravan, market | Miners dig at half rate; normal training takes 25% longer | **Caravanserai** (caravans 2x speed and income, 30 s) · **Embassy** (enemies in an area stop attacking, 10 s) |

**Fire on/off** is a match option, on by default. Off removes all burning (torching, bridge burning, wildfire, flaming arrows), with one exception: Salahuddin's Firestorm still burns its area but never spreads to trees. With fire off, his wells become field hospitals that heal his units nearby, and the naphtha thrower lobs damaging pots that do not ignite.
