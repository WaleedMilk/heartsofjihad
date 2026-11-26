import type { GameMap } from "../mapgen/types";

/**
 * Seat the teams together: reorder a map's start positions so teammates begin close to each other (two to a bank on
 * Baghdad and Constantinople) instead of wherever the slot order happens to put them. With no teams (everyone on their
 * own) or when the slot order is already best, the map is returned unchanged. Deterministic: the first best order wins.
 */
export function seatTeams(map: GameMap, teams: readonly number[]): GameMap {
  const n = teams.length;
  if (n < 3 || n > 6 || map.starts.length < n || new Set(teams).size === n) return map;
  const cost = (order: number[]): number => {
    let c = 0;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      if (teams[i] !== teams[j]) continue;
      const a = map.starts[order[i]!]!, b = map.starts[order[j]!]!;
      c += Math.hypot(a.x - b.x, a.y - b.y);
    }
    return c;
  };
  let best = Array.from({ length: n }, (_, i) => i);
  let bestCost = cost(best);
  const used = new Array<boolean>(n).fill(false);
  const cur: number[] = [];
  const walk = (): void => {
    if (cur.length === n) { const c = cost(cur); if (c < bestCost - 1e-6) { bestCost = c; best = [...cur]; } return; }
    for (let s = 0; s < n; s++) if (!used[s]) { used[s] = true; cur.push(s); walk(); cur.pop(); used[s] = false; }
  };
  walk();
  return { ...map, starts: best.map((s) => map.starts[s]!).concat(map.starts.slice(n)) };
}
