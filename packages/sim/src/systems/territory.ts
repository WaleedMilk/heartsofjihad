import { TERRITORY } from "../data/territory";
import { POINTS } from "../data/points";
import { computeTerritory, countOwned, hasClaim, sourcesOf, territoryAllows, unitCapFromTiles, type TSource } from "../territory";
import type { BuildingKind } from "../data/buildings";
import type { World } from "../types";
import { BUILDINGS as BDEF } from "../data/buildings";
import { damageBuilding, DT } from "./common";

/** Rebuild the border grid if a Citadel or flag was finished or lost since last time. Cheap when nothing changed. */
export function ensureTerritory(w: World): TSource[] {
  const src = sourcesOf(w.buildings);
  const key = src.map((s) => s.id).join(",");
  if (key !== w.terrKey || w.territory.length !== w.map.w * w.map.h) {
    w.territory = computeTerritory(w.map.w, w.map.h, src);
    w.terrCount = countOwned(w.territory, w.map.tiles, w.players);
    w.terrKey = key;
  }
  w.terrSrc = src;
  return src;
}

/** Number of units alive plus in training queues (kept here to avoid an import cycle with economy). */
function population(w: World, owner: number): number {
  let n = 0;
  for (const u of w.units) if (!u.dead && u.owner === owner && u.kind !== "yurt") n++; // a packed Citadel is no soldier
  for (const b of w.buildings) if (!b.dead && b.owner === owner) n += b.queue.length;
  return n;
}

/** The centre prize (Diwan, or the Cairo pyramid) held by the owner's team raises the unit limit. */
export function centreBonus(w: World, owner: number): number {
  const team = w.ps[owner]?.team ?? owner;
  let n = 0;
  for (const p of w.points) if (p.team === team && (p.kind === "diwan" || p.kind === "pyramid")) n += POINTS.diwan.capBonus;
  return n;
}

export function unitCapFor(w: World, owner: number): number {
  ensureTerritory(w);
  return unitCapFromTiles(w.terrCount[owner] ?? 0, centreBonus(w, owner));
}

/** Per tick: refresh borders and the over-cap flags (over-cap pauses training and slows units). */
export function stepTerritory(w: World): void {
  ensureTerritory(w);
  for (let o = 0; o < w.players; o++) w.overCap[o] = population(w, o) > unitCapFor(w, o);
  if (!w.noBorders) decayOutside(w);
}

/** Buildings stranded outside their owner's borders (a flag or Citadel fell) crumble until the ground is theirs again. */
function decayOutside(w: World): void {
  for (const b of w.buildings) {
    if (b.dead || b.kind === "bridge" || b.kind === "citadel" || b.kind === "flag" || b.kind === "camp") continue;
    if (!hasClaim(w.terrSrc, b.owner)) continue;
    const d = BDEF[b.kind];
    const cx = Math.min(w.map.w - 1, b.x + Math.floor(d.w / 2)), cy = Math.min(w.map.h - 1, b.y + Math.floor(d.h / 2));
    if (w.territory[cy * w.map.w + cx] === b.owner) continue;
    damageBuilding(w, b, (d.hp / TERRITORY.outsideDecaySec) * DT, null);
  }
}

/** May this player gather from, or build on, this tile? Players with no Citadel or flag are not restricted. */
export function ownsTileAt(w: World, owner: number, tx: number, ty: number): boolean {
  if (tx < 0 || ty < 0 || tx >= w.map.w || ty >= w.map.h) return false;
  if (w.noBorders) return true;
  if (w.territory[ty * w.map.w + tx] === owner) return true;
  return !hasClaim(w.terrSrc ?? [], owner);
}

export function mayBuild(w: World, owner: number, kind: BuildingKind, x: number, y: number): boolean {
  if (w.noBorders) return true;
  return territoryAllows(w.territory, w.map.w, w.map.h, w.terrSrc, owner, kind, x, y);
}

export { TERRITORY };
