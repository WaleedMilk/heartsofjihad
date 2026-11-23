# Age of Sultanate

Browser RTS for friends, hosted on Cloudflare. Light economy (gold/wood), 4 units, Muslim historical commanders as heroes, terrain + fire tactics, destroy the Citadel to win. Matches 15-25 min.

**Read first:** `docs/GDD.md` (design, source of truth), `docs/PLAN.md` (architecture + milestones), `docs/STYLE_GUIDE.md` (assets). Do not duplicate them here.

## Commands
- `pnpm check` — typecheck + all tests (run before declaring anything done)
- `pnpm test` — Vitest (sim + asset pipeline)
- `pnpm dev` — client dev server · `pnpm worker:dev` — Wrangler (M5+)
- `pnpm assets` — render all low-poly 3D models (`tools/assets/src/models/*.ts`) into animated 8-direction sprite sheets in `apps/client/public/assets`; one model: `pnpm --filter @hoj/assets check-model src/models/<file>.ts` then Read `tools/assets/out/<id>.preview.png`; viewer at `/models.html`
- `pnpm sim-run [seeds] [players] [map]` — headless bot-vs-bot batches (winner, length, kills, wood/gold)
- `pnpm deploy` — build + `wrangler deploy` (user runs `wrangler login` themselves). Production URL is https://cordobatech.ca/war (Worker route in `apps/worker/wrangler.toml`). The client builds with base `/war/` into `apps/client/dist/war/` so static files are served straight from the asset store without invoking the Worker (they don't count against the free request limit); the Worker only handles `/war/ws/<room>` WebSockets and fallbacks. Don't re-add `run_worker_first`. Dev stays at the root; never hard-code root-absolute asset URLs, use `import.meta.env.BASE_URL`.

- Live rooms survive deploys: `RoomDO` saves the room (lobby, tokens, world via `exportWorld`) to Durable Object storage every 5 s and on lobby changes, and restores it on restart. **Bump `SAVE_VERSION` in `apps/worker/src/room.ts` whenever the `World`, `BotMem` or `LobbyState` shape changes**; a save from another version is dropped (room restarts at the lobby) rather than loaded. A throwing tick returns the room to the lobby instead of crashing it.

## Layout
`packages/sim` pure sim (`src/systems/*` one system per file: movement, combat, economy, fire, vision, orders, victory; `src/maps/` selectable maps; `src/bots/`) · `packages/protocol` shared messages · `apps/client` Vite+PixiJS v8 (`game.ts` scene, `ui.ts` HUD+input, `art.ts` procedural trees/peaks, `terrainRender.ts` ground bake, `sim.worker.ts` local sim) · `apps/worker` Worker + RoomDO (M5) · `tools/assets` sprite pipeline (model kit in `src/model/`, auto-discovers `src/models/*.ts`; old flat 2D assets archived in `src/legacy/`).

## Running the client
- Start Vite from a shell: `cd apps/client && node ../../node_modules/vite/bin/vite.js --port 5173` (the preview launcher can't read `~/Desktop`), then open http://localhost:5173/.
- Query params: `players=2..6`, `seed=N`, `hero=<commander id>|none`, `map=steppe|hattin|alamut|granada|cairo|baghdad|constantinople`, `sandbox=1` (big mixed armies, no bots), `bots=0` (no bot opponents), `speed=1..16`, `fog=0` (debug: hide fog). `/lab.html` is the terrain style lab.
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
