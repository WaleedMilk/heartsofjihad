import { BOAT_CAPACITY } from "../data/units";
import { reach } from "../maps/validate";
import { nearestPassable } from "../pathfinding";
import { canPlace } from "../placement";
import { bCenter } from "../systems/common";
import { mayBuild } from "../systems/territory";
import type { Building, Command, Unit, World } from "../types";

/** True when the enemy Citadel cannot be reached on foot (a strait splits the map), so the bot must ferry. */
export function needsFerry(w: World, home: { x: number; y: number }, c: { x: number; y: number }): boolean {
  const seen = reach(w.map, "infantry", { x: Math.floor(home.x), y: Math.floor(home.y) });
  return !seen[Math.floor(c.y) * w.map.w + Math.floor(c.x)];
}

/** Dock site: the legal shoreline spot closest to the enemy (shortest crossing). */
export function findDockSpot(w: World, home: { x: number; y: number }, toward: { x: number; y: number }, owner = -1): { x: number; y: number } | null {
  const existing = w.buildings.filter((b) => !b.dead);
  let best: { x: number; y: number } | null = null;
  let bd = Infinity;
  for (let y = Math.max(0, Math.floor(home.y) - 30); y < Math.min(w.map.h, home.y + 30); y++) {
    for (let x = Math.max(0, Math.floor(home.x) - 30); x < Math.min(w.map.w, home.x + 30); x++) {
      if (Math.hypot(x - home.x, y - home.y) > 30 || !canPlace(w.map, existing, "dock", x, y) || (owner >= 0 && !mayBuild(w, owner, "dock", x, y))) continue;
      const d = Math.hypot(x - toward.x, y - toward.y);
      if (d < bd) { bd = d; best = { x, y }; }
    }
  }
  return best;
}

/** Load idle troops at the dock, sail them across, unload, return. */
export function ferry(w: World, owner: number, dock: Building, tc: { x: number; y: number }, army: Unit[]): Command[] {
  const cmds: Command[] = [];
  const boats = w.units.filter((u) => u.owner === owner && !u.dead && u.kind === "boat");
  if (boats.length === 0) return cmds;
  const dc = bCenter(dock);
  const homeWater = nearestPassable(w.map, "boat", Math.floor(dc.x), Math.floor(dc.y), 12);
  const farWater = nearestPassable(w.map, "boat", Math.floor(tc.x), Math.floor(tc.y), 48);
  if (!homeWater || !farWater) return cmds;
  const loading = new Set(w.units.filter((u) => u.owner === owner && !u.dead && u.order.t === "board").map((u) => (u.order as { bid: number }).bid));
  const waiting = army.filter((u) => !u.inside && u.order.t === "idle" && Math.hypot(u.x - dc.x, u.y - dc.y) < 45);
  for (const boat of boats) {
    if (boat.order.t === "move" && boat.pi * 2 < boat.path.length) continue; // under way
    const cargo = w.units.filter((u) => !u.dead && u.inside === boat.id).length;
    const atHome = Math.hypot(boat.x - (homeWater[0] + 0.5), boat.y - (homeWater[1] + 0.5)) < 3;
    const atFar = Math.hypot(boat.x - (farWater[0] + 0.5), boat.y - (farWater[1] + 0.5)) < 3;
    // a loaded boat that has stopped away from home unloads there (the target may have moved while it sailed)
    if (cargo > 0 && (atFar || (!atHome && boat.order.t === "idle"))) { cmds.push({ t: "unload", owner, boat: boat.id }); continue; }
    if (cargo === 0 && atFar) { cmds.push({ t: "move", owner, ids: [boat.id], x: homeWater[0] + 0.5, y: homeWater[1] + 0.5, formation: "line" }); continue; }
    if (!atHome) { cmds.push({ t: "move", owner, ids: [boat.id], x: homeWater[0] + 0.5, y: homeWater[1] + 0.5, formation: "line" }); continue; }
    // at the dock: fill up, then go
    const room = BOAT_CAPACITY - cargo;
    const boarding = loading.has(boat.id);
    if (room > 0 && waiting.length > 0) {
      const ids = waiting.splice(0, room).map((u) => u.id);
      cmds.push({ t: "board", owner, ids, boat: boat.id });
    } else if (cargo >= Math.min(BOAT_CAPACITY, 6) || (cargo > 0 && !boarding && waiting.length === 0)) {
      cmds.push({ t: "move", owner, ids: [boat.id], x: farWater[0] + 0.5, y: farWater[1] + 0.5, formation: "line" });
    }
  }
  return cmds;
}
