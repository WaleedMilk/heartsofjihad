import { BUILDINGS } from "../data/buildings";
import { POWER_FX, ruleOf } from "../data/leaders";
import { NOMAD } from "../data/territory";
import { UNITS } from "../data/units";
import { canPlace } from "../placement";
import { settleAllows } from "../territory";
import type { Building, Unit, World } from "../types";
import { addEvent, DT, setOcc } from "./common";
import { addBuilding, spawnUnit } from "./economy";
import { pathTo, stopUnit } from "./movement";
import { ensureTerritory } from "./territory";

/**
 * Alp Arslan's moving Citadels (data/leaders.ts `mobileCitadels`, data/territory.ts NOMAD). A Citadel packs into a yurt
 * train (a slow, unarmed unit that keeps the Citadel's share of health), rolls anywhere, and unpacks on any ground no
 * other player holds. Packing and unpacking each take a while, standing still. While the train is on the road the player
 * stays in the game, but its borders, arrows, training and deposits are gone with it.
 */

/** A yurt train that is packing or unpacking: it cannot be moved until it is done. */
export const yurtBusy = (u: Unit): boolean => u.kind === "yurt" && (u.order.t === "pack" || (u.order.t === "settle" && u.order.left >= 0));

/** Pack one of his built Citadels into a yurt train. `quick` (Great Migration) skips the packing wait and shields the train. */
export function packCitadel(w: World, owner: number, b: Building, quick = false): Unit | null {
  const p = w.ps[owner];
  if (!p || !p.alive || b.dead || !b.built || b.owner !== owner || b.kind !== "citadel" || !ruleOf(p.commander, "mobileCitadels", false)) return null;
  // whatever was queued is refunded, as a cancel would
  for (const q of b.queue) { p.gold += q.paid; p.wood += UNITS[q.kind].costWood; }
  b.queue = [];
  const share = b.hp / b.maxHp;
  // the Citadel leaves the map quietly: no death, no spoils, no fallen-Citadel moment
  b.dead = true;
  setOcc(w, b, false);
  const d = BUILDINGS.citadel;
  const u = spawnUnit(w, owner, "yurt", b.x + d.w / 2, b.y + d.h / 2);
  u.hp = UNITS.yurt.hp * share;
  u.order = { t: "pack", left: quick ? 0 : NOMAD.packSec };
  if (quick) u.safeT = POWER_FX.greatMigration.safeSec;
  addEvent(w, "power", u.x, u.y);
  return u;
}

/** Could a Citadel be unpacked at x,y (top-left) right now? */
export function settleOk(w: World, owner: number, x: number, y: number): boolean {
  if (!Number.isInteger(x) || !Number.isInteger(y)) return false;
  ensureTerritory(w);
  const existing = w.buildings.filter((b) => !b.dead);
  if (!canPlace(w.map, existing, "citadel", x, y)) return false;
  return w.noBorders || settleAllows(w.territory, w.map.w, w.map.h, w.terrSrc, owner, x, y);
}

/** Send yurt trains to unpack at x,y (top-left of the new Citadel). Busy trains ignore it. */
export function orderSettle(w: World, u: Unit, x: number, y: number): void {
  if (u.kind !== "yurt" || yurtBusy(u)) return;
  const quick = u.safeT > 0;
  u.order = { t: "settle", x, y, left: -1, quick };
  u.repath = 0;
  u.path = [];
  u.pi = 0;
}

export function yurtStep(w: World, u: Unit): void {
  const o = u.order;
  if (o.t === "pack") {
    o.left -= DT;
    if (o.left <= 0) u.order = { t: "idle" };
    return;
  }
  if (o.t !== "settle") return;
  const d = BUILDINGS.citadel;
  const cx = o.x + d.w / 2, cy = o.y + d.h / 2;
  if (o.left < 0) {
    if (Math.hypot(u.x - cx, u.y - cy) > 1.4) {
      if (u.repath <= 0 || u.pi * 2 >= u.path.length) { pathTo(w, u, cx, cy); u.repath = 20; } else u.repath--;
      return;
    }
    stopUnit(u);
    o.left = o.quick ? 0 : NOMAD.unpackSec;
  }
  o.left -= DT;
  if (o.left > 0) return;
  if (!settleOk(w, u.owner, o.x, o.y)) { u.order = { t: "idle" }; return; } // the spot was taken while it unpacked
  const share = u.hp / UNITS.yurt.hp;
  u.dead = true; // the train becomes the Citadel
  const b = addBuilding(w, u.owner, "citadel", o.x, o.y, true);
  b.hp = b.maxHp * share;
  addEvent(w, "power", cx, cy);
}

/** Great Migration's shield wears off with time (and once the train settles, it is gone with it). */
export function stepNomads(w: World): void {
  for (const u of w.units) if (!u.dead && u.safeT > 0) u.safeT = Math.max(0, u.safeT - DT);
}
