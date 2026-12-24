import { BATTERY } from "../data/combat";
import type { Building, World } from "../types";
import { addEvent, areEnemies, bCenter, damageBuilding, distToBuilding, DT, teamOf } from "./common";
import { buildingVisibleTo } from "./vision";

/**
 * Suleiman's gun batteries: each shells the nearest enemy building its team can see within range, once per reload,
 * and every shell costs its owner gold. With an empty treasury the guns fall silent. Units are never targeted.
 */
export function stepBatteries(w: World): void {
  for (const b of w.buildings) {
    if (b.dead || !b.built || b.kind !== "battery") continue;
    if (b.atkT > 0) { b.atkT -= DT; continue; }
    const p = w.ps[b.owner]!;
    if (p.gold < BATTERY.shellGold) continue;
    const c = bCenter(b);
    const team = teamOf(w, b.owner);
    let best: Building | null = null;
    let bd = Infinity;
    for (const t of w.buildings) {
      if (t.dead || t.kind === "bridge" || !areEnemies(w, b.owner, t.owner) || !buildingVisibleTo(w, team, t.id, teamOf(w, t.owner))) continue;
      const d = distToBuilding(c.x, c.y, t);
      if (d <= BATTERY.range && d < bd) { bd = d; best = t; }
    }
    if (!best) continue;
    p.gold -= BATTERY.shellGold;
    const tc = bCenter(best);
    b.aimX = tc.x; b.aimY = tc.y;
    b.atkT = BATTERY.reloadSec;
    damageBuilding(w, best, BATTERY.damage, b.owner);
    addEvent(w, "shell", tc.x, tc.y, c.x, c.y);
  }
}
