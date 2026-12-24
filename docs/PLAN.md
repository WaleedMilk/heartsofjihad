# Age of Sultanate: game plan

## Context
This is a browser RTS for the user and their friends, hosted on Cloudflare, with matches of 15–25 minutes (hard cap 30). It is in the spirit of Age of Empires, but with a light economy: gold from mines on deposits buys units, and wood from trees pays for structures. Battles are decided by terrain, formations, fire and historical Muslim commanders who fight as hero units. Claude builds everything, including the assets, so the project is designed for AI authorship. The simulation is pure and testable, all balance values live in data files, assets are drawn in code by cheap Haiku subagents, and the user signs off at a playable checkpoint after every milestone.

The folder `/Users/waleedoo/Desktop/Projects/heartsofjihad` is empty apart from an unrelated PDF and is not a git repo, so this is a greenfield project. The design below comes from five Haiku research passes (mechanics and balance, tech stack, asset pipeline, engagement and commanders, map mechanics) and three rounds of user choices.

---

## 1. Game design (becomes `docs/GDD.md`, the source of truth)

### Win condition and structure
- **Destroy the enemy Citadel (Qal'a)** to eliminate that player. The Citadel is the base; there is no territory system, and buildings can go anywhere.
- **Modes:** FFA (2–6), teams (2v2 or 3v3, shared vision, a team is out when every Citadel has fallen), and AI bots to fill slots or for practice.
- **Pacing guards:** a surrender vote, and at 25 minutes "Sudden Siege" (Citadels take +50% damage). Hard end at 30 minutes, decided by score.

### Economy (light)
- **Gold:** settlers build a **Gold Mine** (wood cost) on a gold deposit, and settlers dig it (up to 4 per mine, 1 gold/s each). A settler carries 10 gold, walks it back to the nearest Citadel to deposit, then returns. Builders of a mine start digging when it finishes. Gold buys units; the Citadel adds only a tiny passive trickle so nobody soft-locks.
- **Wood:** settlers chop trees, carry 10 wood at a time and walk it back to the Citadel to deposit (a Lumber Camp is a later idea). Wood pays for structures.
- **Trees:** a cut tree respawns after **75 s** (you asked for 60 s) and a burnt tree regrows after **4 min** (you asked for 5). Research said 60 s makes wood close to infinite and 5 min is a quarter of a match, so both were nudged. A forest also regrows to at most **70%** of its original trees while being chopped. All values are in `data/world.ts`; we'll log wood per minute in bot matches and adjust.

### Units (soft counter triangle; starting values, all in `data/units.ts`)
| Unit | HP | DPS | Range | Speed | Cost | Strong vs |
|---|---|---|---|---|---|---|
| Settler | 40 | 2 | melee | 4 | 50g | builds, chops, captures |
| Infantry | 100 | 10 | melee | 4 | 60g | cavalry ×1.3; can **torch trees** |
| Archer | 60 | 5 | 6 | 4.5 | 50g+20w | infantry ×1.4 |
| Cavalry | 120 | 10 | melee | 8 | 120g | archers ×1.5; **charge** +50% decaying over 8 s plus an impact hit; can't cross cliffs, mountains or badlands |
- **Formations** (one hotkey each, about 1.5 s to switch):
  - **Line:** archers in line get a volley bonus.
  - **Square:** −30% damage from cavalry and the front, −40% speed.

### Buildings
- **Citadel:** the starting building. It trains settlers, is the commander's respawn point, and fires arrows.
- **Barracks** (wood): trains infantry and archers.
- **Stable** (more wood): trains cavalry.
- **Gold Mine:** built on a deposit.
- **Lumber Camp.**
- **Archer Tower.**
- **Settler improvements:**
  - **Watchtower:** built on hills only, with large vision and alerts for passing enemies.
  - **Bridge:** crosses a river. It can be burned or demolished and repaired.
  - **Road:** +20% move speed.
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
- **Biomes:** desert dunes, badlands, marsh, steppe, olive groves and mountains, each with movement modifiers per unit type (a table in `data/terrain.ts`).
- **Neutral capturable points** (occupied uncontested to capture):
  - **Ruined mosques:** the only mosques; players can't build them.
    - **Healing:** they heal the holder's units nearby.
    - **Ababil swarm:** anyone who damages a mosque gets an abstract swarm of birds pelting their nearby troops.
  - **Ruined watchtowers** on key high ground.
  - **Oases or wells**, which boost nearby gold mines.
  - **Ancient ruins**, with a one-time loot cache for the first to arrive.
- **Events:**
  - **River flood:** once per match, after minute 8, with a 10 s audio and visual warning. Units in the riverbed or on fords are **swept downstream, lose about 60% HP and are stunned briefly**. Fords stay impassable for 90 s.
  - **Sandstorm:** once per match. It is a **moving storm front** that crosses the map and **never enters a fixed radius around any Citadel**. Inside it there is **total fog**: units see nothing and can't be seen. It is ideal cover for raids.
- **Fog of war:** enemy positions show as ghosts for about 20 s after they were last seen. Watchtowers and high ground are the scouting tools.
- **Map generator:** seeded noise plus Poisson-disk resources and JSON feature stamps.
  - **Symmetry:** rotational for FFA, mirror for teams.
  - **Fairness checks:** BFS path checks, at least 2 routes between neighbours, and resources balanced within ±5% per player. Maps that fail are regenerated.

### Maps (selectable, hand-authored)
Players pick from a list of named maps in the lobby (map picker arrives with the multiplayer milestone; for now `?map=<id>`). Each map is a `MapDef` in `packages/sim/src/maps/`. **Landmark maps are fully hand-authored**, tile by tile (an ASCII/JSON grid with a legend plus a feature list: starts, gold, ruins, landmarks), so every game on a map has the same layout. The procedural generator remains as the **Open Steppe** map. Every map must pass automated fairness checks (equal start conditions, balanced gold and wood, connected routes for infantry, path lengths between starts within a few percent) as Vitest tests.

Launch list (decided with the user, 7 maps):
- **Open Steppe:** procedural; forests, rivers, plateaus, mountains.
- **Constantinople:** ruined Byzantine buildings across the city and a **wide strait that splits the map**. Land units cannot cross it; players need **boats**.
  - **Dock** (settlers build it on the shore, wood cost) trains **Transport Boats**: carry about 8 land units, slow, weak against archers and towers, can be burnt or sunk. Land units board by moving to a boat at the shore and unload at another shore. There is no navy beyond transports.
- **Cairo:** the **Great Pyramid** is a neutral fortress anyone can capture by occupying it. The holder can **garrison about 10 units** inside (protected, slowly healing), gets **arrow fire from the top with the high-ground bonus**, and loses it if the garrison is wiped out. A fight for the middle of the map.
- **Baghdad (Round City):** a circular walled city on the Tigris; bridges and fords (made for bridge burning).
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

| Commander | Mount / weapon | Signature attack | Personal ability | Passive (modest) |
|---|---|---|---|---|
| Salahuddin al-Ayyubi | Horse, sword | Mounted sword strikes; fastest commander | **Gallop:** +60% speed for 4 s and passes through units | Units within 4 tiles +10% armour |
| Ertugrul Gazi | Horse, bow | Horse archer, **shoots while moving** | **Kayi Arrow:** one target slowed 50% for 4 s | Cavalry −10% gold cost |
| Suleiman the Magnificent | On foot, heavy armour and mace | Slow, tanky, bonus damage vs buildings | **Fortify:** one friendly building +50% armour for 12 s | Buildings +15% HP |
| Harun al-Rashid | Camel, scimitar | Medium melee | **Purse of Baghdad:** pay gold to convert one damaged enemy basic unit (cost 1.5× unit price) | Gold mines +10% |
| Ibn Taymiyyah | On foot, scholar's staff | **Healing beam** heals one friendly unit at a time (ranged), weak melee staff | **Ruqya:** one unit fully cleansed (fire, slow, stun) and healed 50% | Captures mosques 30% faster |
| Nizam al-Mulk | On foot, ink and ledger | Weak ranged (thrown ink) | **Informant:** places a hidden spy marker that reveals a small area for 60 s | Settlers within 4 tiles build 20% faster |
| Baybars | Horse, lance | Charge with impact hit | **Feigned Retreat:** dashes backwards; his next hit within 5 s deals double damage | Roads give him +40% speed (Barid) |
| Alp Arslan | Horse, bow and sword | Strong archer that switches to sword in melee | **Lion's Leap:** short leap that stuns the units it lands on (2 tiles radius) for 1.5 s | Commander +15% HP |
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

---

## 2. Tech architecture
pnpm monorepo, strict TypeScript.
```
packages/sim/        pure deterministic sim: no DOM, no Math.random/Date; seeded RNG; typed Command union
  src/data/          ALL balance numbers (units, buildings, terrain, commanders, fire, events)
  src/systems/       movement, pathing, combat, formations, fire, economy, capture, events, fog, victory
  src/mapgen/        seeded generator + fairness validator
  src/bots/          bot = command producer reading sim state
  test/              Vitest + headless match runner (bot vs bot, N seeds)
packages/protocol/   client↔server message types + snapshot delta encoding
apps/worker/         Cloudflare Worker: static client assets + RoomDO (Durable Object per room code)
apps/client/         Vite + PixiJS v8: renderer, input, HUD, lobby, interpolation, fog texture, particles
tools/assets/        asset modules (one per sprite) → SVG → resvg-js PNG → atlas (free-tex-packer-core) → contact sheet
docs/GDD.md, docs/STYLE_GUIDE.md
```
- **Netcode:** the server is authoritative. The RoomDO runs `sim.step()` at 10 Hz, and clients send commands and receive delta snapshots, which they interpolate.
  - **Rooms and reconnects:** a room code is the DO name, and a reconnect token is kept in localStorage.
  - **Sockets:** use the WebSocket Hibernation API, with state persisted to DO storage.
- **Local mode:** the sim runs in a Web Worker behind the same protocol, so single-player against bots and early milestones need no server. Multiplayer then just swaps the transport.
- **Pathing:** grid A* for each group, plus formation slot offsets and separation steering. Flow fields only if profiling says so.
- **Rendering:**
  - **Team colour:** each unit or building is a base sprite plus a team overlay sprite with a runtime `tint`.
  - **Facing:** 3 drawn facings (up, down, side), with the side view mirrored for the 4th direction.
  - **Animation:** part-based, with frames built at asset-build time.
- **Audio:** ZzFX sound effects generated in code, and procedural maqam-style music (Hijaz or Rast drone plus plucked synth), swappable for a CC0 track later.
- **Hosting:** one Worker deploy (static assets plus the DO) with `wrangler`. The free tier fits a group of friends; Workers Paid at $5/month if the daily DO limits are hit.

---

## 3. Claude build process

### Files created right after the plan is approved (Milestone 0)
- **`CLAUDE.md`** (lean, under about 120 lines):
  - Commands: dev, test, build, assets, deploy, sim-run.
  - Architecture map.
  - **Hard rules:**
    - Sim purity: no DOM, no random or time sources outside the seeded RNG.
    - Every balance number lives in `src/data`.
    - Every sim change needs a Vitest test.
    - The client never mutates the game state.
    - The protocol is changed in one place.
  - The asset workflow.
  - When to delegate to subagents.
  - A pointer to the GDD and style guide instead of duplicating them.
- **`AGENTS.md`:** describes each specialised subagent, when to use it, and a briefing template for each. The actual definitions go in `.claude/agents/*.md` so Claude Code can invoke them.

| Agent | Model | Job |
|---|---|---|
| `asset-artist` | haiku | Writes one asset module (parts, palette, frames) from a spec and the style guide, runs the render, checks the silhouette test |
| `sfx-designer` | haiku | Produces ZzFX parameter sets for a list of sound events |
| `lore-writer` | haiku | Commander bios, tooltips, loading-screen tips, following the representation rules (no prophets, no invented quotes) |
| `balance-runner` | haiku | Runs headless bot-vs-bot batches and summarises win rates, match lengths and resource curves |
| `sim-test-writer` | haiku | Writes Vitest cases for one sim system from its GDD section |
| `reviewer` | sonnet | Reviews diffs for sim purity, protocol consistency and missing tests |

- **`docs/STYLE_GUIDE.md`:**
  - Palette hex values, outline weight and light direction.
  - Unit scale (about 32 px base, rendered at 2×).
  - Silhouette rules.
  - Team-colour regions.
  - Islamic motif kit: arches, domes, muqarnas, tile patterns.
- **`tools/assets/kit.ts`:** shared drawing primitives, so every Haiku-made asset stays consistent.

### Asset loop
1. The main agent writes a spec list.
2. Several `asset-artist` agents run in parallel, one per asset.
3. `pnpm assets` renders and packs everything into a contact-sheet HTML.
4. The main agent and the user review the contact sheet.
5. Only the failing assets are regenerated.

### Milestones (the user plays and approves at each ✅)
- **M0 Scaffold:** monorepo, CLAUDE.md, AGENTS.md, agents, GDD, style guide, asset kit, CI-style `pnpm check`.
- **M1 Sandbox:** map generator with terrain rendering, camera, selection, movement, pathing, formations. Local Web Worker sim. ✅
- **M2 Core RTS:** units, combat triangle, charge, buildings and production, gold and wood economy, Citadel victory, first bot. ✅
- **M3 Terrain mechanics:**
  - Forest line of sight and ambush.
  - Fire spread, with units catching fire.
  - Elevation and ramps.
  - Rivers, fords and bridges, including burning them.
  - Roads, palisades and watchtowers.
  - Biomes, plus fog with ghosts.
  - ✅
- **M3.5 (done) Core RTS + terrain mechanics** were built as M2 and M3.
- **M4 Commanders and neutrals:** 9 commanders, mosques with healing and the Ababil swarm, ruined watchtowers, oases, ruins loot, calligraphy emblems. ✅
- **M4.5 Maps:** hand-authored map format + validator tests; Dock and Transport Boat (naval pathing, boarding, sinking); pyramid garrison fortress; then the six landmark maps one at a time (Constantinople and Cairo first, since they add systems), each playtested. ✅
- **M5 Multiplayer on Cloudflare:** RoomDO, lobby with room codes, team setup, reconnect, deploy to workers.dev. ✅ First friends playtest.
- **M6 Events and polish:** flood, sandstorm, sound effects and music, post-match stats and rivalry, tutorial. ✅
- **Status:** M1-M6 shipped (1.0 is live); this plan is the original design record. `docs/GDD.md` has the current design and later changes, `CHANGELOG.md` the release notes.
- **M7 Balance:** headless batches, tuning `data/`, and a second friends playtest.
- **1.5 Milestone A (foundation):** fair AI (fog, scouting by search, memory, raids, counters, expansion), buildable Citadels, vein kinds and passive ruins, wide maps with base slots (generator and all hand maps), Armoury upgrades, team tribute, 40-minute matches with a Sudden Siege ramp, phone layouts. ✅ awaiting the owner's playtest.
- **1.5 Milestone B (leaders):** six leaders (Salahuddin, Baybars, Alp Arslan, Suleiman, Umar Mukhtar, Harun al-Rashid), each with a signature rule, unique units or building, two map-wide powers, and things they give up; a leader-vs-leader balance matrix. Starts after the playtest; kits to be confirmed with the owner first.

---

## 4. Verification
- **Tests:** `pnpm test` runs Vitest on every sim system. Each system has fixed-seed unit tests plus property tests, for example that fire never crosses a firebreak and that the map generator passes the fairness checks.
- **Headless match runner:** `pnpm sim-run --seeds 50`. Bot-vs-bot matches must finish without crashing, with a median length of 15–25 minutes, and win rates by commander within 40–60%.
- **Browser playtest:** Claude drives the built-in browser pane to play through each milestone and checks the console for errors.
- **Multiplayer:** `wrangler dev` with 2–4 browser tabs in one room, including a reconnect after a tab reloads and checking that snapshot bandwidth per client stays under about 20 KB/s.
- **Deploy:** `wrangler deploy`, then the user runs a real session with friends. The user logs in to Cloudflare themselves (`wrangler login`).
