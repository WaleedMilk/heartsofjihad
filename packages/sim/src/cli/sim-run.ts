import { COMMANDERS, type CommanderId } from "../data/commanders";
import { botStep, newBotMem } from "../bots/bot";
import { BOT_LEVELS, type BotLevel } from "../data/bots";
import { MATCH, SIM_HZ } from "../data/world";
import { createWorld, step } from "../world";
import type { Command } from "../types";

/** Headless bot-vs-bot batches: `pnpm sim-run [seeds] [players] [map] [easy|normal|hard] [leader | leader,leader,...]`. */
const seeds = Number(process.argv[2] ?? 5);
const players = Number(process.argv[3] ?? 2);
const map = process.argv[4] ?? "steppe";
const levelArg = process.argv[5] ?? "normal";
const level: BotLevel = (BOT_LEVELS as readonly string[]).includes(levelArg) ? (levelArg as BotLevel) : "normal";
// optional: one leader for every seat ("baybars") or one per seat ("baybars,suleiman"); "none" for no leader
const leaderArg = process.argv[6];
const leaders = leaderArg ? leaderArg.split(",") : [];
const commanderFor = (i: number): CommanderId | null => { const c = leaders[leaders.length === 1 ? 0 : i]; return c && c !== "none" && c in COMMANDERS ? (c as CommanderId) : null; };
// victory is only checked every 10th tick, so run one tick past the cap to let the time-up decision happen
const maxTicks = MATCH.hardCapSec * SIM_HZ;

const results: Array<{ seed: number; winner: number; minutes: number; kills: number; wood: number; gold: number; burned: number; citadelHp: number; extraCitadels: number; upgrades: number; ms: number }> = [];
for (let s = 1; s <= seeds; s++) {
  const t0 = Date.now();
  const w = createWorld(s, players, map, leaders.length ? { commanders: Array.from({ length: players }, (_, i) => commanderFor(i)) } : {});
  const mems = w.ps.map(() => newBotMem(level));
  // extra Citadels started (not the free first one), counted by id as they appear
  const extra = new Set<number>();
  const first = new Set(w.buildings.filter((b) => b.kind === "citadel").map((b) => b.id));
  while (w.winnerTeam === null && w.tick <= maxTicks) {
    if (w.tick % 50 === 0) for (const b of w.buildings) if (b.kind === "citadel" && !first.has(b.id)) extra.add(b.id);
    const cmds: Command[] = [];
    w.ps.forEach((_, o) => cmds.push(...botStep(w, o, mems[o]!)));
    step(w, cmds);
  }
  const sum = (f: (i: number) => number): number => w.ps.reduce((a, _, i) => a + f(i), 0);
  results.push({
    seed: s, winner: w.winnerTeam ?? -1, minutes: w.tick / SIM_HZ / 60,
    kills: sum((i) => w.ps[i]!.stats.kills), wood: Math.round(sum((i) => w.ps[i]!.stats.woodChopped)),
    gold: Math.round(sum((i) => w.ps[i]!.stats.goldMined)), burned: sum((i) => w.ps[i]!.stats.treesBurned),
    // lowest surviving Citadel HP: 1500 means nobody ever got through the walls
    citadelHp: Math.round(Math.min(...w.buildings.filter((b) => !b.dead && b.kind === "citadel").map((b) => b.hp), Infinity)),
    extraCitadels: extra.size, upgrades: sum((i) => w.ps[i]!.upgrades.length),
    ms: Date.now() - t0,
  });
  const r = results[results.length - 1]!;
  console.log(`seed ${r.seed}: winner team ${r.winner}, ${r.minutes.toFixed(1)} min, kills ${r.kills}, wood ${r.wood}, gold ${r.gold}, lowest citadel HP ${r.citadelHp}, extra Citadels ${r.extraCitadels}, upgrades ${r.upgrades}  (${r.ms} ms)`);
}
const mins = results.map((r) => r.minutes).sort((a, b) => a - b);
const wins = new Map<number, number>();
for (const r of results) wins.set(r.winner, (wins.get(r.winner) ?? 0) + 1);
console.log(`median ${mins[Math.floor(mins.length / 2)]!.toFixed(1)} min; wins by seat:`, Object.fromEntries(wins));
