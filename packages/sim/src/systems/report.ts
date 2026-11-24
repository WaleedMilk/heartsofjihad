import { MVP_WEIGHTS } from "../data/world";
import type { Moment, World } from "../types";

export interface Award { id: string; title: string; player: number; value: number }
export interface MatchReport {
  ticks: number;
  players: Array<{ team: number; alive: boolean; kills: number; lost: number; treesBurned: number; bridgesBurned: number; goldMined: number; woodChopped: number; commanderKills: number; ababilHits: number; razed: number; spoils: number }>;
  awards: Award[];
  /** the host ended the match early */
  endedByHost?: boolean;
  biggestFight: { deaths: number; x: number; y: number; tick: number } | null;
  /** the story: first blood, commander kills, Citadel falls, the biggest fight (in time order) */
  moments: Moment[];
}

const AWARDS: Array<{ id: string; title: string; pick: (s: MatchReport["players"][number]) => number }> = [
  { id: "mvp", title: "Most valuable commander", pick: (s) => s.kills * MVP_WEIGHTS.kill + s.commanderKills * MVP_WEIGHTS.commanderKill + s.lost * MVP_WEIGHTS.lost },
  { id: "slayer", title: "Commander slayer", pick: (s) => s.commanderKills },
  { id: "arsonist", title: "Burned the most forest", pick: (s) => s.treesBurned },
  { id: "bridge", title: "Bridge burner", pick: (s) => s.bridgesBurned },
  { id: "tycoon", title: "Richest vein", pick: (s) => s.goldMined },
  { id: "lumber", title: "Lumberjack", pick: (s) => s.woodChopped },
  { id: "ababil", title: "Ababil's victims", pick: (s) => s.ababilHits },
];

/** Plain-data summary of the match so far; awards go only to the player with the strictly highest positive value. */
export function buildReport(w: World): MatchReport {
  const players = w.ps.map((p) => ({ team: p.team, alive: p.alive, ...p.stats }));
  const awards: Award[] = [];
  for (const a of AWARDS) {
    let best = -1;
    let value = 0;
    let tie = false;
    players.forEach((p, i) => {
      const v = a.pick(p);
      if (v > value) { best = i; value = v; tie = false; } else if (v === value && v > 0) tie = true;
    });
    if (best >= 0 && !tie) awards.push({ id: a.id, title: a.title, player: best, value: Math.round(value) });
  }
  const moments = [...w.moments];
  if (w.bestFight) moments.push({ tick: w.bestFight.tick, k: "bigFight", by: -1, to: -1, x: w.bestFight.x, y: w.bestFight.y });
  moments.sort((a, b) => a.tick - b.tick);
  return { ticks: w.tick, players, awards, biggestFight: w.bestFight, moments, ...(w.endedByHost ? { endedByHost: true } : {}) };
}
