import { UPGRADES } from "../data/upgrades";
import type { World } from "../types";
import { DT } from "./common";

/** Has this player finished this upgrade? */
export const hasUpgrade = (w: World, owner: number, id: string): boolean => w.ps[owner]?.upgrades.includes(id) ?? false;

/** Is this upgrade being researched at any of the player's Armouries right now? */
const inProgress = (w: World, owner: number, id: string): boolean =>
  w.buildings.some((b) => !b.dead && b.owner === owner && b.research?.id === id);

/** Pay for an upgrade and start it at an idle, finished Armoury. Each upgrade is bought once per player. */
export function startResearch(w: World, owner: number, buildingId: number, id: string): boolean {
  const b = w.buildingById.get(buildingId);
  const p = w.ps[owner];
  const def = UPGRADES[id];
  if (!b || !p || !def || b.dead || b.owner !== owner || !b.built || b.kind !== "armoury" || b.research || !p.alive) return false;
  if (hasUpgrade(w, owner, id) || inProgress(w, owner, id)) return false;
  if (p.gold < def.costGold || p.wood < def.costWood) return false;
  p.gold -= def.costGold;
  p.wood -= def.costWood;
  b.research = { id, left: def.researchSec };
  return true;
}

/** Stop a research and get its cost back. */
export function cancelResearch(w: World, owner: number, buildingId: number): void {
  const b = w.buildingById.get(buildingId);
  const p = w.ps[owner];
  if (!b || !p || b.dead || b.owner !== owner || !b.research) return;
  const def = UPGRADES[b.research.id]!;
  p.gold += def.costGold;
  p.wood += def.costWood;
  b.research = null;
}

/** Research runs on its own clock (it never blocks training). An Armoury that falls loses what it was working on. */
export function stepResearch(w: World): void {
  for (const b of w.buildings) {
    if (!b.research) continue;
    if (b.dead) { b.research = null; continue; }
    b.research.left -= DT * w.ps[b.owner]!.rate;
    if (b.research.left > 0) continue;
    const p = w.ps[b.owner]!;
    if (!p.upgrades.includes(b.research.id)) p.upgrades.push(b.research.id);
    b.research = null;
  }
}
