import { COVER, STANCE } from "../data/combat";
import { isForest } from "../data/terrain";
import { stanceKindOf } from "../data/units";
import type { Unit, World } from "../types";
import { DT, teamOf, tileAt } from "./common";
import { stopUnit } from "./movement";

/** Count down a stance change; entering becomes active, leaving becomes none. */
export function stepStance(u: Unit): void {
  if (u.stance !== 1 && u.stance !== 3) return;
  u.stanceT -= DT;
  if (u.stanceT > 0) return;
  u.stance = u.stance === 1 ? 2 : 0;
  u.stanceT = 0;
}

/** Dig in or stand down. Only spearmen and shieldmen have a stance; a unit mid-change keeps changing. */
export function setStance(u: Unit, on: boolean): void {
  if (!stanceKindOf(u.kind) || u.inside) return;
  if (on && (u.stance === 0 || u.stance === 3)) {
    u.stance = 1;
    u.stanceT = STANCE.enterSec;
    u.order = { t: "idle" };
    u.guard = null;
    u.amove = null;
    u.follow = 0;
    stopUnit(u);
  } else if (!on && (u.stance === 1 || u.stance === 2)) {
    u.stance = 3;
    u.stanceT = STANCE.exitSec;
  }
}

/** Dug-in units (entering or active) take no orders: the player must stand them down first. */
export const isDugIn = (u: Unit): boolean => u.stance === 1 || u.stance === 2;

/** Is a dug-in shieldman of the target's team standing in the arrow's path (between shooter and target)? Then the shield takes the arrow. */
function shieldIntercepts(w: World, sx: number, sy: number, target: Unit): boolean {
  const dx = target.x - sx, dy = target.y - sy;
  const len2 = dx * dx + dy * dy;
  if (len2 < 1) return false;
  const team = teamOf(w, target.owner);
  for (const s of w.units) {
    if (s.dead || s === target || s.stance !== 2 || s.kind !== "shieldman" || s.inside || teamOf(w, s.owner) !== team) continue;
    const t = ((s.x - sx) * dx + (s.y - sy) * dy) / len2;
    if (t <= 0 || t >= 1) continue;
    if (Math.hypot(sx + dx * t - s.x, sy + dy * t - s.y) <= STANCE.shield.coverRadius) return true;
  }
  return false;
}

/** Walk the tiles strictly between shooter and target: does an enemy palisade stand in the way? */
function palisadeBetween(w: World, team: number, sx: number, sy: number, tx: number, ty: number): boolean {
  const n = Math.ceil(Math.hypot(tx - sx, ty - sy) * 2);
  const stx = Math.floor(sx), sty = Math.floor(sy), ttx = Math.floor(tx), tty = Math.floor(ty);
  for (let i = 1; i < n; i++) {
    const x = Math.floor(sx + ((tx - sx) * i) / n), y = Math.floor(sy + ((ty - sy) * i) / n);
    if ((x === stx && y === sty) || (x === ttx && y === tty) || x < 0 || y < 0 || x >= w.map.w || y >= w.map.h) continue;
    const id = w.occ[y * w.map.w + x];
    if (!id) continue;
    const b = w.buildingById.get(id);
    if (b && !b.dead && b.kind === "palisade" && teamOf(w, b.owner) !== team) return true;
  }
  return false;
}

function palisadeNear(w: World, x: number, y: number): boolean {
  const cx = Math.floor(x), cy = Math.floor(y);
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const tx = cx + dx, ty = cy + dy;
      if (tx < 0 || ty < 0 || tx >= w.map.w || ty >= w.map.h) continue;
      const id = w.occ[ty * w.map.w + tx];
      const b = id ? w.buildingById.get(id) : undefined;
      if (b && !b.dead && b.kind === "palisade") return true;
    }
  }
  return false;
}

/**
 * Multiplier on arrow damage from a shooter at (sx,sy) of team `team` onto `target`: 0 when a palisade blocks the shot or the
 * target holds a shield wall, reduced when the target stands in forest cover (not beside a palisade, which cuts the trees' shelter).
 */
export function arrowMult(w: World, team: number, sx: number, sy: number, target: Unit): number {
  if (target.stance === 2 && stanceKindOf(target.kind) === "shield") return STANCE.shield.arrowMult;
  if (shieldIntercepts(w, sx, sy, target)) return STANCE.shield.arrowMult;
  if (palisadeBetween(w, team, sx, sy, target.x, target.y)) return 0;
  if (isForest(tileAt(w, target.x, target.y)) && !palisadeNear(w, target.x, target.y)) return COVER.forestMult;
  return 1;
}
