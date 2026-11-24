# Age of Sultanate: parked ideas (future options)

Ideas that were designed or researched but deliberately **not** built for 1.1, so the game stays fast paced. Each has enough notes to be picked up later. Nothing here is committed. Numbers are starting values to tune with `pnpm sim-run` and playtests.

## Doctrines (per-building upgrade forks)
**Why parked:** it adds a decision layer and a gold sink, but the owner wants matches to stay quick and readable. Revisit if late-game gold still has nothing to buy after borders and flags (see GDD 1.1).

**Design:** one binary, permanent pick per production building, bought once (about 150 gold + 100 wood, 20 s research inside the building, not blocking training).
- **Barracks:** Shieldwall (infantry +15% HP) or Skirmishers (archers +1 range).
- **Workshop:** Heavy Engines (mangonel +1 range, slower) or Field Engines (faster, sturdier).
- **Citadel:** Granary (settlers carry 15 instead of 10) or Bastion (a rarer pick: Citadel arrow range and vision both up).
- **Stable:** left out on purpose (cavalry stays simple).

**Implementation notes (found while exploring the code):**
- `PlayerState` gets the chosen doctrines plus a research timer; a new `chooseDoctrine` command in `packages/sim/src/types.ts` and `packages/protocol`, handled in `systems/orders.ts` `applyCommand`.
- `room.ts` `validCmd` only checks numbers and id arrays, and `world.ts` `step()` swallows command errors, so doctrine ids need an explicit whitelist and unlock checks inside `applyCommand`.
- `unitDef()` (`data/commanders.ts`) has no owner, so stats need an owner-aware wrapper; other hook points are `damageUnit`/`damageBuilding` (`systems/common.ts`), `movement.ts` (speed) and `economy.ts` (carry).
- The snapshot computes build and train progress from base times (`world.ts`), and the HUD uses base costs, so research progress needs its own small snapshot array (`SnapMsg` and `codec.ts` `ARRAYS`).
- `cancelTrain` refunds stored gold but the base wood cost, so any cost change must store what was paid.
- Bots would pick doctrines at about minute 7 from a preference table in `data/bots.ts` (a `BotMem` change).
- Needs a `SAVE_VERSION` bump.

## Expansion-economy variants
Superseded by borders and flags in 1.1. If more is wanted later: diminishing yield for the 3rd and 4th digger on a vein, a few rich neutral veins mid-map (about 2x gold, 6 diggers), renewable income from held capture points.

## Neutral camps
Small neutral guard groups on caches (gold, wood or a rank-up), in the Warcraft 3 creep tradition. Gives fighting an economy-shaped reward and safe combat practice for newcomers. Costs new AI and balance work.

## Trade caravans
A neutral caravan walks between two map points every few minutes; killing its escort and taking it pays a large gold sum. Thematic for Baghdad and Cairo and creates timed mid-map fights.

## Tower supply radius
Towers only buildable within N tiles of the Citadel or a production building. Largely covered by "all buildings only inside your borders" in 1.1; revisit if towers still wall the map.

## Gradual siege pressure
Instead of the single Sudden Siege step at 25 minutes, Citadel and tower arrows weaken slowly from about minute 12. Plus "spoils on elimination": a destroyed Citadel releases the loser's gold to whoever finished them. Revisit if matches still stall at the cap.

## Commander valour
Heroes gain ranks from kills (shorter cooldown, a small stat bump), within the "modest hero" rule. Pairs with veterancy for ordinary units.

## More mutators and replay value
- King of the Hill (hold the Cairo pyramid or the centre prize).
- Nomad start (no starting buildings except the Citadel's settlers).
- Daily seed shared as a link.
- Map vote or rotation across rematches.

## Considered and rejected
- **Chat and emotes:** dropped earlier on request. A silent map ping is the only exception that could be reconsidered.
- **Announcing the flood and storm schedule:** the 10-12 s warnings already exist, and a surprising timing is part of the fun.
- **Random loot, near-miss rewards, hard rubber-banding handouts, a full tech tree, upkeep:** gambling-style or slow-paced mechanics that fight the game's identity.
- **3x sprite resolution:** the download would more than double (the asset set is already about 47 MB). Diagonal facings were chosen instead.

## Battle mechanics not chosen for 1.1 (from the tactical-battle research pass)
- **Flank/rear damage:** melee hits from the back arc deal ~25% more (`attackStep`, `COMBAT.flank`). Risk: units re-face constantly in blobs.
- **Mangonel splash:** ground-targeted, 0.8 s flight, 1.5-tile splash that hits friendlies, min range; needs a projectile list (save bump) and a client ring.
- **Fighting retreat:** fall-back order, +15% speed 3 s, +30% damage from behind.
- **Out-of-combat regen** inside own borders (turtle-and-heal risk), **frontage cap** (3 melee attackers per target), **archers pinned in melee** (-30% dealt), **hero banner aura**, **charge runway blocked by forest/ford**.
