import { BUILDINGS } from "../data/buildings";
import { POWER_FX, TRADE } from "../data/leaders";
import type { Unit, World } from "../types";
import { DT, teamOf } from "./common";
import { pathTo, stopUnit } from "./movement";

/**
 * Harun al-Rashid's trade caravans (data/leaders.ts TRADE). A caravan walks between stops (his Citadels, Markets and the
 * ruins or Diwan his team holds). On arriving it is paid for the straight-line distance since the last stop, then picks
 * the stop farthest from where it stands and sets off again, so longer roads pay more and cost more risk.
 */
type Stop = { x: number; y: number };

/** Every place a caravan of this owner may call at. */
export function tradeStops(w: World, owner: number): Stop[] {
  const out: Stop[] = [];
  const team = teamOf(w, owner);
  for (const b of w.buildings) {
    if (b.dead || !b.built || b.owner !== owner || (b.kind !== "citadel" && b.kind !== "market")) continue;
    const d = BUILDINGS[b.kind];
    out.push({ x: b.x + d.w / 2, y: b.y + d.h / 2 });
  }
  for (const pt of w.points) if (pt.team === team && (pt.kind === "ruins" || pt.kind === "diwan")) out.push({ x: pt.x + 0.5, y: pt.y + 0.5 });
  return out;
}

/** The stop farthest from (x,y) other than where it stands, or null when there is none. */
function farthest(stops: Stop[], x: number, y: number): Stop | null {
  let best: Stop | null = null, bd = TRADE.arriveRange * 2;
  for (const s of stops) {
    const d = Math.hypot(s.x - x, s.y - y);
    if (d > bd + 1e-6) { bd = d; best = s; }
  }
  return best;
}

/** Start a caravan on its first leg from where it stands. */
export function startTrade(w: World, u: Unit): void {
  const to = farthest(tradeStops(w, u.owner), u.x, u.y);
  if (!to) { u.order = { t: "idle" }; return; }
  u.order = { t: "trade", fx: u.x, fy: u.y, tx: to.x, ty: to.y };
  u.repath = 0;
  u.path = [];
  u.pi = 0;
}

export function traderStep(w: World, u: Unit): void {
  const o = u.order;
  if (o.t !== "trade") return;
  if (Math.hypot(u.x - o.tx, u.y - o.ty) > TRADE.arriveRange) {
    if (u.path.length === 0 || u.repath <= 0) { pathTo(w, u, o.tx, o.ty); u.repath = TRADE.repathTicks; } else u.repath--;
    return;
  }
  const p = w.ps[u.owner]!;
  const mult = p.caravanT > 0 ? POWER_FX.caravanserai.incomeMult : 1;
  p.gold += Math.hypot(o.tx - o.fx, o.ty - o.fy) * TRADE.goldPerTile * mult * p.rate;
  stopUnit(u);
  const stops = tradeStops(w, u.owner);
  const next = farthest(stops, u.x, u.y);
  if (!next) { u.order = { t: "idle" }; return; }
  u.order = { t: "trade", fx: u.x, fy: u.y, tx: next.x, ty: next.y };
  u.repath = 0;
}

/** Caravans run themselves and take no orders. */
export const isTrading = (u: Unit): boolean => u.kind === "trader";

/** Caravanserai ticks down; a caravan with no route (just trained, or its stops changed) looks for one every couple of seconds. */
export function stepTraders(w: World): void {
  for (const pl of w.ps) if (pl.caravanT > 0) pl.caravanT = Math.max(0, pl.caravanT - DT);
  for (const u of w.units) {
    if (u.dead || u.kind !== "trader" || u.order.t !== "idle" || (w.tick + u.id) % 20 !== 0 || !w.ps[u.owner]?.alive) continue;
    startTrade(w, u);
  }
}
