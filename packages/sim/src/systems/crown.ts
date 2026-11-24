import { BUILDINGS } from "../data/buildings";
import { CROWN, SIM_HZ } from "../data/world";
import { UNITS } from "../data/units";
import type { World } from "../types";

/** Army plus building value per living player. */
export function powerOf(w: World): number[] {
  const p = w.ps.map(() => 0);
  for (const u of w.units) if (!u.dead) p[u.owner]! += UNITS[u.kind].costGold + UNITS[u.kind].costWood;
  for (const b of w.buildings) {
    if (b.dead || !b.built) continue;
    const d = BUILDINGS[b.kind];
    p[b.owner]! += b.kind === "citadel" ? CROWN.citadelValue : d.costGold + d.costWood;
  }
  return p;
}

/** Who wears the crown: the clear leader (CROWN.lead times the runner-up), kept until someone clearly passes them. -1 = nobody. */
export function stepCrown(w: World): void {
  if (w.tick % CROWN.checkEvery !== 0) return;
  if (w.players < CROWN.minPlayers || w.tick < CROWN.afterSec * SIM_HZ) { w.leader = -1; return; }
  if (w.leader >= 0 && !w.ps[w.leader]!.alive) w.leader = -1;
  const power = powerOf(w);
  const alive = w.ps.map((p, i) => (p.alive ? i : -1)).filter((i) => i >= 0).sort((a, b) => power[b]! - power[a]!);
  const top = alive[0];
  if (top === undefined) return;
  const second = alive[1] === undefined ? 0 : power[alive[1]]!;
  if (power[top]! >= second * CROWN.lead && power[top]! > 0) w.leader = top;
}
