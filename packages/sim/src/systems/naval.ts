import { BOAT_CAPACITY } from "../data/units";
import { nearestPassable, passable } from "../pathfinding";
import type { Unit, World } from "../types";
import { pathTo, stopUnit } from "./movement";

/** Capture-point ids start here; anything below is a boat unit id. */
export const POINT_ID_BASE = 1000000;
const cargoOf = (w: World, boat: Unit): Unit[] => w.units.filter((u) => !u.dead && u.inside === boat.id);

/** A land unit walks to the shore beside a boat and climbs aboard while there is room. */
export function boardStep(w: World, u: Unit): void {
  const o = u.order;
  if (o.t !== "board") return;
  const boat = w.unitById.get(o.bid);
  if (!boat || boat.dead || boat.kind !== "boat" || boat.owner !== u.owner) { u.order = { t: "idle" }; stopUnit(u); return; }
  if (Math.hypot(u.x - boat.x, u.y - boat.y) > 2.3) {
    if (u.repath <= 0 || u.pi * 2 >= u.path.length) {
      const g = nearestPassable(w.map, u.kind, Math.floor(boat.x), Math.floor(boat.y), 6);
      if (g) pathTo(w, u, g[0] + 0.5, g[1] + 0.5);
      u.repath = 8;
    } else u.repath--;
    return;
  }
  u.order = { t: "idle" };
  stopUnit(u);
  if (cargoOf(w, boat).length >= BOAT_CAPACITY) return;
  u.inside = boat.id;
  u.x = boat.x; u.y = boat.y;
}

/** Passengers ride along with their boat. */
export function followBoats(w: World): void {
  for (const u of w.units) {
    if (u.dead || !u.inside || u.inside >= POINT_ID_BASE) continue;
    const boat = w.unitById.get(u.inside);
    if (boat && !boat.dead) { u.x = boat.x; u.y = boat.y; }
  }
}

/** Everyone aboard steps ashore on the nearest land. Returns how many landed. */
export function unload(w: World, boat: Unit): number {
  let n = 0;
  for (const u of cargoOf(w, boat)) {
    const spot = nearestPassable(w.map, u.kind, Math.floor(boat.x), Math.floor(boat.y), 3);
    if (!spot || !passable(w.map, u.kind, spot[0], spot[1]) || Math.hypot(spot[0] + 0.5 - boat.x, spot[1] + 0.5 - boat.y) > 3.6) continue;
    u.inside = 0;
    u.x = spot[0] + 0.5; u.y = spot[1] + 0.5;
    n++;
  }
  return n;
}

export const cargoCount = (w: World, boat: Unit): number => cargoOf(w, boat).length;
