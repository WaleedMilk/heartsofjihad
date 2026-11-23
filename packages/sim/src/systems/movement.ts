import { FORMATION_MODS } from "../data/combat";
import { isMounted } from "../data/units";
import { HERO_FX, unitDef } from "../data/commanders";
import { T } from "../data/terrain";
import { MOVEMENT } from "../data/world";
import { findPath, passable, tileMult } from "../pathfinding";
import type { Unit, World } from "../types";
import { DT } from "./common";

/** tiles: an intermediate waypoint counts as reached within this distance */
const WAYPOINT_REACH = 0.5;

/** Path from the unit's tile to the tile containing (gx,gy). */
export function pathTo(w: World, u: Unit, gx: number, gy: number): void {
  u.goal = { x: gx, y: gy };
  const p = findPath(w.map, u.kind, Math.floor(u.x), Math.floor(u.y), Math.floor(gx), Math.floor(gy));
  if (p.length >= 2 && Math.floor(p[p.length - 2]!) === Math.floor(gx) && Math.floor(p[p.length - 1]!) === Math.floor(gy)) {
    p[p.length - 2] = gx;
    p[p.length - 1] = gy;
  }
  u.path = p;
  u.pi = 0;
}

export function stopUnit(u: Unit): void {
  u.path = [];
  u.pi = 0;
  u.goal = null;
  u.speedCap = Infinity;
}

/** Advance one tick along the path. Returns true if the unit moved. */
export function stepMovement(w: World, u: Unit): boolean {
  if (u.stun > 0) return false;
  if (u.pi * 2 >= u.path.length) {
    u.speedCap = Infinity;
    return false;
  }
  const tx = u.path[u.pi * 2]!;
  const ty = u.path[u.pi * 2 + 1]!;
  if (!passable(w.map, u.kind, Math.floor(tx), Math.floor(ty)) && u.goal) {
    // something was built / burnt / collapsed on our route
    pathTo(w, u, u.goal.x, u.goal.y);
    if (u.pi * 2 >= u.path.length) return false;
  }
  const nx = u.path[u.pi * 2]!;
  const ny = u.path[u.pi * 2 + 1]!;
  const dx = nx - u.x;
  const dy = ny - u.y;
  const d = Math.hypot(dx, dy);
  const m = Math.max(tileMult(w.map, u.kind, Math.floor(u.x), Math.floor(u.y)), MOVEMENT.minMult);
  const sp = Math.min(unitDef(u).speed, u.speedCap) * MOVEMENT.tilesPerSpeedUnit * m * FORMATION_MODS[u.formation].speed * heroSpeed(w, u) * DT;
  if (d > 0.001) u.facing = Math.atan2(dy, dx);
  const step = Math.min(d, sp);
  // crowds jostling for the same corner never quite reach its exact centre: close enough counts for a waypoint that is not the last
  if (d <= WAYPOINT_REACH && u.pi * 2 + 2 < u.path.length) {
    u.pi++;
    return true;
  }
  if (d <= sp) {
    u.x = nx;
    u.y = ny;
    u.pi++;
  } else {
    u.x += (dx / d) * sp;
    u.y += (dy / d) * sp;
  }
  if (isMounted(u.kind)) u.runDist += step;
  return true;
}

/** Light separation: moving units are pushed out of overlaps; settled units relax only on heavy overlap. */
export function separate(w: World, moving: Set<number>): void {
  const cell = new Map<number, Unit[]>();
  const key = (cx: number, cy: number): number => cy * 4096 + cx;
  for (const u of w.units) {
    if (u.dead || u.inside) continue;
    const k = key(Math.floor(u.x), Math.floor(u.y));
    const a = cell.get(k);
    if (a) a.push(u);
    else cell.set(k, [u]);
  }
  const minD = MOVEMENT.radius * 2;
  for (const a of w.units) {
    if (a.dead || a.inside) continue;
    const cx = Math.floor(a.x);
    const cy = Math.floor(a.y);
    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        for (const b of cell.get(key(cx + ox, cy + oy)) ?? []) {
          if (b.id <= a.id) continue;
          let dx = b.x - a.x;
          let dy = b.y - a.y;
          let d = Math.hypot(dx, dy);
          if (d >= minD) continue;
          const am = moving.has(a.id);
          const bm = moving.has(b.id);
          if (!am && !bm && d > minD * 0.5) continue;
          if (d < 0.001) { dx = 1; dy = 0; d = 1; }
          const push = minD - d;
          const wa = am && !bm ? 0.7 : bm && !am ? 0.3 : 0.5;
          const wb = 1 - wa;
          const nx = dx / d;
          const ny = dy / d;
          tryShift(w, a, -nx * push * wa, -ny * push * wa);
          tryShift(w, b, nx * push * wb, ny * push * wb);
        }
      }
    }
  }
}

function tryShift(w: World, u: Unit, dx: number, dy: number): void {
  if (dx === 0 && dy === 0) return;
  const nx = u.x + dx;
  const ny = u.y + dy;
  if (passable(w.map, u.kind, Math.floor(nx), Math.floor(ny))) {
    u.x = nx;
    u.y = ny;
  }
}

/** Haste, slow and personal terrain passives. */
function heroSpeed(w: World, u: Unit): number {
  let k = 1;
  if (u.hasteT > 0) k *= HERO_FX.gallop.speedMult;
  if (u.slowT > 0) k *= HERO_FX.kayi.speedMult;
  if (u.hero === "baybars" && w.map.road[Math.floor(u.y) * w.map.w + Math.floor(u.x)]) k *= HERO_FX.baybarsRoadMult;
  if (u.hero === "umarMukhtar" && w.map.tiles[Math.floor(u.y) * w.map.w + Math.floor(u.x)] === T.DUNES) k *= HERO_FX.umarDunesMult;
  return k;
}
