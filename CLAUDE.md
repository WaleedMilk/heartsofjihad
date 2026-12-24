# Age of Sultanate

Browser RTS for friends, hosted on Cloudflare. Light economy (gold/wood), expanding to new bases with extra Citadels, eight soldier types plus settlers and boats, Muslim historical commanders as heroes, terrain + fire tactics, destroy every enemy Citadel to win. Matches 20-40 min.

**Read first:** `docs/GDD.md` (design, source of truth), `docs/PLAN.md` (architecture + milestones), `docs/STYLE_GUIDE.md` (assets), `docs/FUTURE.md` (parked ideas, not to be built unprompted). Do not duplicate them here.

## Commands
- `pnpm check` — typecheck + all tests (run before declaring anything done)
- `pnpm test` — Vitest (sim + asset pipeline)
- `pnpm dev` — client dev server · `pnpm worker:dev` — Wrangler (Worker + room Durable Object on port 8787)
- `pnpm assets` — render the shipped cartoon sprites (`tools/assets/src/toon/gen.mjs`) into `apps/client/public/assets/toon`. The older low-poly 3D kit (`tools/assets/src/models/*.ts`, 8-direction sheets, not used by the game) builds with `pnpm --filter @hoj/assets models`; one model: `pnpm --filter @hoj/assets check-model src/models/<file>.ts` then Read `tools/assets/out/<id>.preview.png`; viewer at `/models.html`
- `pnpm --filter @hoj/sim matrix [games] [map] [level] [part/parts]` — leader-vs-leader matrix (15 pairs, seats swap); `pnpm sim-run [seeds] [players] [map] [easy|normal|hard]` — headless bot-vs-bot batches (winner, length, kills, wood/gold, lowest Citadel HP; resolves the 30-minute cap)
- `pnpm deploy` — build + `wrangler deploy` (user runs `wrangler login` themselves). Production URL is https://cordobatech.ca/war (Worker route in `apps/worker/wrangler.toml`). The client builds with base `/war/` into `apps/client/dist/war/` so static files are served straight from the asset store without invoking the Worker (they don't count against the free request limit); the Worker only handles `/war/ws/<room>` WebSockets and fallbacks. Don't re-add `run_worker_first`. Dev stays at the root; never hard-code root-absolute asset URLs, use `import.meta.env.BASE_URL`.

## Layout
`packages/sim` pure sim (`src/systems/*` one system per file: movement, combat, economy, fire, vision, orders, victory; `src/maps/` selectable maps (`frame.ts` symmetry, `builder.ts` base slots); `src/bots/`) · `packages/protocol` shared messages · `apps/client` Vite+PixiJS v8 (`game.ts` scene, `ui.ts` HUD+input, `art.ts` procedural trees/peaks, `terrainRender.ts` ground bake, `sim.worker.ts` local sim) · `apps/worker` Worker + RoomDO (`room.ts` is the whole lobby/match room as a plain class, unit-tested without Cloudflare in `test/room.test.ts`) · `tools/assets` sprite pipeline (model kit in `src/model/`, auto-discovers `src/models/*.ts`; old flat 2D assets archived in `src/legacy/`).

## Online rooms (`apps/worker`)
- One Durable Object per room code. Lobby (host sets map, seats, teams, commanders, AI; players can rename, the host can kick) then the authoritative 10 Hz sim. Extra people spectate: anyone joining a full or running room, players beyond a smaller map's limit, and players whose Citadel fell. Spectators follow one player's (fogged) view; Tab switches it (`watch` message). Rematch (`rematch` message) returns everyone to the same lobby.
- A dropped player keeps their seat (and host role) for 30 s (`GRACE_MS`) and rejoins by the token in localStorage; the match carries on without them. The room creator (`ownerSeat`) is waited for 5 minutes (`OWNER_GRACE_MS`) instead. Sockets silent for 2 min are closed server-side; the client reconnects itself if nothing arrives for 9 s.
- Rooms survive deploys: `RoomDO` saves the room (lobby, tokens, world via `exportWorld`) to storage every 5 s and on lobby changes, and restores it on restart. **Bump `SAVE_VERSION` in `apps/worker/src/room.ts` whenever the `World`, `BotMem` or `LobbyState` shape changes**; a save from another version is dropped (the room restarts at the lobby) rather than loaded. A failing tick is logged and skipped (100 in a row resets to the lobby); a bad command is dropped.
- **Gotcha:** anything the client builds up from per-tick diffs (roads, the explored map) must also be in the `ready` message, or a reconnecting or late-joining client desyncs. The server keeps `world.explored` per team for this.

## Running the client
- Start Vite from a shell: `cd apps/client && node ../../node_modules/vite/bin/vite.js --port 5173` (the preview launcher can't read `~/Desktop`), then open http://localhost:5173/.
- Query params: `room=CODE` (join an online room), `tutorial=1`, `players=2..6`, `seed=N`, `hero=<commander id>|none`, `map=steppe|hattin|alamut|granada|cairo|baghdad|constantinople`, `sandbox=1` (big mixed armies, no bots), `bots=0` (no bot opponents), `ai=easy|normal|hard`, `flood=0` / `storm=0` (no map events), `speed=1..16`, `fog=0` (debug: hide fog). `/lab.html` is the terrain style lab.
- `window.__hoj` exposes `game`, `ui`, `send` for automated browser checks.
- Art direction is fixed in `docs/STYLE_GUIDE.md` (low-poly faceted peaks and conifers over smooth ground).

## Hard rules
1. **Sim purity:** `packages/sim` has no DOM, no `Math.random`, no `Date.now`. Randomness only via `Rng` (`src/rng.ts`).
2. **All balance numbers live in `packages/sim/src/data/`.** Never hard-code stats in systems or client.
3. **Every sim change ships with a Vitest test** in `packages/sim/test`.
4. **Server authoritative:** client sends commands, renders snapshots, never mutates game state.
5. **Protocol changes only in `packages/protocol`.**
6. Strict TS; no `any`. Keep files small and one system per file.
7. Representation rules in `docs/STYLE_GUIDE.md` are non-negotiable (no prophets, no invented quotes).

## Workflow
- Work milestone by milestone (`docs/PLAN.md` §3). At each ✅ milestone, stop and let the user playtest before continuing.
- Check in with the user on design questions instead of guessing; they want to be involved.
- Delegate cheap, parallel, well-specified work to the subagents in `AGENTS.md` (Haiku). Keep design and integration in the main agent.
- Commit only when asked.
- Player-facing release notes live in `apps/client/src/changelog.ts` (Settings > What's new): add a short line there whenever a change players would notice ships, alongside `CHANGELOG.md`.
