import { COMMANDERS, type CommanderId } from "../data/commanders";
import { botStep, newBotMem } from "../bots/bot";
import { BOT_LEVELS, type BotLevel } from "../data/bots";
import { MATCH, SIM_HZ } from "../data/world";
import { createWorld, step } from "../world";
import type { Command } from "../types";

/** Leader matchup matrix: `pnpm matrix [games per pair] [map] [easy|normal|hard] [part/parts]`. Seats swap every game. */
const LEADERS = ["salahuddin", "baybars", "suleiman", "umarMukhtar", "alpArslan", "harun"] as const;
const games = Number(process.argv[2] ?? 6);
const map = process.argv[3] ?? "steppe";
const levelArg = process.argv[4] ?? "normal";
const level: BotLevel = (BOT_LEVELS as readonly string[]).includes(levelArg) ? (levelArg as BotLevel) : "normal";
const part = (process.argv[5] ?? "0/1").split("/").map(Number);
const maxTicks = MATCH.hardCapSec * SIM_HZ;

function play(seed: number, a: string, b: string): { winner: number; minutes: number } {
  const w = createWorld(seed, 2, map, { commanders: [a, b].map((c) => (c in COMMANDERS ? (c as CommanderId) : null)) });
  const mems = w.ps.map(() => newBotMem(level));
  while (w.winnerTeam === null && w.tick <= maxTicks) {
    const cmds: Command[] = [];
    w.ps.forEach((_, o) => cmds.push(...botStep(w, o, mems[o]!)));
    step(w, cmds);
  }
  return { winner: w.winnerTeam ?? -1, minutes: w.tick / SIM_HZ / 60 };
}

const pairs: Array<[string, string]> = [];
for (let i = 0; i < LEADERS.length; i++) for (let j = i + 1; j < LEADERS.length; j++) pairs.push([LEADERS[i]!, LEADERS[j]!]);
pairs.forEach(([a, b], idx) => {
  if (idx % part[1]! !== part[0]!) return;
  let aw = 0, draws = 0;
  const mins: number[] = [];
  for (let g = 0; g < games; g++) {
    const flip = g % 2 === 1;
    const r = play(g + 1, flip ? b : a, flip ? a : b);
    mins.push(r.minutes);
    if (r.winner < 0) draws++;
    else if ((r.winner === 0) !== flip) aw++;
  }
  mins.sort((x, y) => x - y);
  console.log(`PAIR ${a} ${b} ${aw} ${games - aw - draws} ${draws} ${mins[Math.floor(mins.length / 2)]!.toFixed(1)}`);
});
