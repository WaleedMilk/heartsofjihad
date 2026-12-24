import { TRIBUTE } from "../data/world";
import type { Building, Unit, World } from "../types";
import { bCenter, distToBuilding } from "./common";
import { SIM_HZ } from "../data/world";
import { spawnUnit } from "./economy";
import { pathTo, stopUnit } from "./movement";
import { ECONOMY } from "../data/combat";
import { BUILDINGS } from "../data/buildings";

/** A player's finished Citadel nearest to a point. */
function nearestCitadel(w: World, owner: number, x: number, y: number): Building | null {
  let best: Building | null = null;
  let bd = Infinity;
  for (const b of w.buildings) {
    if (b.dead || !b.built || b.owner !== owner || b.kind !== "citadel") continue;
    const d = distToBuilding(x, y, b);
    if (d < bd) { bd = d; best = b; }
  }
  return best;
}

/**
 * Send gold to an ally. The gold leaves at once, loaded on a caravan (a settler) that walks from the sender's Citadel
 * nearest the ally to the ally's nearest Citadel. Enemies who kill it take the gold (the usual spoils of a carried load).
 */
export function sendTribute(w: World, owner: number, to: number, amount: number): Unit | null {
  const p = w.ps[owner], q = w.ps[to];
  if (!p || !q || to === owner || !p.alive || !q.alive || p.team !== q.team) return null;
  if (!Number.isInteger(amount) || amount < TRIBUTE.minGold || amount > TRIBUTE.maxGold || p.gold < amount) return null;
  if (w.tick < p.tributeAt) return null;
  const dest = nearestCitadel(w, to, w.map.w / 2, w.map.h / 2);
  if (!dest) return null;
  const dc = bCenter(dest);
  const from = nearestCitadel(w, owner, dc.x, dc.y);
  if (!from) return null;
  p.gold -= amount;
  p.tributeAt = w.tick + Math.round(TRIBUTE.cooldownSec * SIM_HZ);
  const d = BUILDINGS.citadel;
  const u = spawnUnit(w, owner, "settler", from.x + d.w / 2, from.y + d.h + 0.6);
  u.carryK = "gold";
  u.carry = amount;
  u.order = { t: "tribute", to };
  return u;
}

/** A caravan walks to the ally's nearest Citadel and pays on arrival; if the ally has fallen, it brings the gold home. */
export function caravanStep(w: World, u: Unit): void {
  if (u.order.t !== "tribute") return;
  let to = u.order.to;
  if (!w.ps[to]?.alive) to = u.owner;
  const b = nearestCitadel(w, to, u.x, u.y) ?? nearestCitadel(w, u.owner, u.x, u.y);
  if (!b) { u.order = { t: "idle" }; stopUnit(u); return; }
  if (distToBuilding(u.x, u.y, b) > ECONOMY.depositRange) {
    if (u.path.length === 0 || u.repath <= 0) {
      const c = bCenter(b);
      pathTo(w, u, c.x, c.y);
      u.repath = TRIBUTE.repathTicks;
    } else u.repath--;
    return;
  }
  // delivered: the gold goes to the Citadel's owner and the caravan unpacks (it leaves the field, not killed)
  w.ps[b.owner]!.gold += u.carry;
  u.carry = 0;
  u.dead = true;
}

/** Caravans take no orders: they are on the road until they arrive. */
export const isCaravan = (u: Unit): boolean => u.order.t === "tribute";
