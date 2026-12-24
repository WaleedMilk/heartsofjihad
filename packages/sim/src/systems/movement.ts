import { POWER_FX } from "../data/leaders";
import { TERRITORY } from "../data/territory";
import { FORMATION_MODS } from "../data/combat";
import { isCivilian, speedClassOf } from "../data/units";
import { HERO_FX } from "../data/commanders";
import { chargesFor, statsFor } from "../stats";
import { T } from "../data/terrain";
import { GHOST, MOVEMENT } from "../data/world";
import { findPath, passable, tileMult, walkClear } from "../pathfinding";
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
  // planned from tile centres, but the unit stands somewhere inside its tile: if the straight walk to the first waypoint would clip a
  // wall, go to the middle of this tile first (from where the plan is known to be clear)
  if (p.length >= 2 && passable(w.map, u.kind, Math.floor(u.x), Math.floor(u.y)) && !walkClear(w.map, u.kind, u.x, u.y, p[0]!, p[1]!)) p.unshift(Math.floor(u.x) + 0.5, Math.floor(u.y) + 0.5);
  u.path = p;
  u.pi = 0;
}

export function stopUnit(u: Unit): void {
  u.path = [];
  u.pi = 0;
  u.goal = null;
  u.speedCap = Infinity;
  u.run = 1;
}

/** Soldiers on foot and siege march faster than the raw speed table (settlers, cavalry and boats do not). */
const marchMult = (u: Unit): number => (!isCivilian(u.kind) && speedClassOf(u.kind) !== "mounted" ? MOVEMENT.armyFootMult : 1);

/** Advance one tick along the path. Returns true if the unit moved. */
export function stepMovement(w: World, u: Unit): boolean {
  if (u.stun > 0) return false;
  if (u.pi * 2 >= u.path.length) {
    u.speedCap = Infinity;
    u.run = 1;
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
  // a formation's speed penalty (Square) applies while marching under a move order, not while chasing or fighting
  const formSpeed = u.order.t === "move" ? FORMATION_MODS[u.formation].speed : 1;
  const sp = Math.min(statsFor(w, u).speed, u.speedCap) * u.run * MOVEMENT.tilesPerSpeedUnit * marchMult(u) * m * formSpeed * heroSpeed(w, u) * (w.overCap[u.owner] ? TERRITORY.overCapSpeed : 1) * DT;
  if (d > 0.001) u.facing = Math.atan2(dy, dx);
  const step = Math.min(d, sp);
  // crowds jostling for the same corner never quite reach its exact centre: close enough counts for a waypoint that is not the last, as long as the shortcut to the next one clips no wall
  if (d <= WAYPOINT_REACH && u.pi * 2 + 2 < u.path.length && walkClear(w.map, u.kind, u.x, u.y, u.path[u.pi * 2 + 2]!, u.path[u.pi * 2 + 3]!)) {
    u.pi++;
    return true;
  }
  const arrive = d <= sp;
  let px = arrive ? nx : u.x + (dx / d) * sp;
  let py = arrive ? ny : u.y + (dy / d) * sp;
  // a corner cut or a crowd shove must not carry a unit onto water or rock: slide along the wall instead
  let slid = false;
  if (passable(w.map, u.kind, Math.floor(u.x), Math.floor(u.y)) && !passable(w.map, u.kind, Math.floor(px), Math.floor(py))) {
    const ox = px, oy = py;
    if (passable(w.map, u.kind, Math.floor(px), Math.floor(u.y))) { py = u.y; slid = true; }
    else if (passable(w.map, u.kind, Math.floor(u.x), Math.floor(py))) { px = u.x; slid = true; }
    // a slide that barely moves would pin the unit against the wall: the plan was made from a different spot in the tile (a shove
    // moved the unit), so take the step anyway (never stall a crowd) and re-plan from here for the next ones
    if (Math.hypot(px - u.x, py - u.y) < sp * 0.35) {
      if (u.goal && (w.tick + u.id) % 4 === 0) pathTo(w, u, u.goal.x, u.goal.y);
      px = ox; py = oy; slid = false;
    }
  }
  u.x = px;
  u.y = py;
  if (arrive && !slid) u.pi++;
  if (chargesFor(w, u)) u.runDist += step;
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
          if (!am && !bm && d > minD * MOVEMENT.settleOverlap) continue;
          if (d < 0.001) { dx = 1; dy = 0; d = 1; }
          const push = (minD - d) * (am || bm ? 1 : MOVEMENT.settleRelax);
          // a dug-in unit is a solid wall: others flow around it
          const fixA = a.stance === 2, fixB = b.stance === 2;
          // a marching unit barely gives way; a settled one steps aside for it, so columns slip through standing groups
          let wa = am && !bm ? MOVEMENT.moverYield : bm && !am ? 1 - MOVEMENT.moverYield : 0.5;
          if (fixA && !fixB) wa = 0; else if (fixB && !fixA) wa = 1; else if (fixA && fixB) continue;
          const wb = 1 - wa;
          const nx = dx / d;
          const ny = dy / d;
          tryShift(w, a, -nx * push * wa, -ny * push * wa);
          tryShift(w, b, nx * push * wb, ny * push * wb);
          // two marching units slide past on their own right-hand side instead of shoving head-on
          if (am && bm && !fixA && !fixB) {
            const sa = push * MOVEMENT.slipSide, sb = push * MOVEMENT.slipSide;
            tryShift(w, a, -Math.sin(a.facing) * sa, Math.cos(a.facing) * sa);
            tryShift(w, b, -Math.sin(b.facing) * sb, Math.cos(b.facing) * sb);
          }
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
  let k = w.ps[u.owner]?.ghost && u.hero ? GHOST.speedMult : 1;
  if (u.hasteT > 0) k *= HERO_FX.gallop.speedMult;
  if (u.slowT > 0) k *= HERO_FX.slow.speedMult;
  if (u.chargeT > 0) k *= POWER_FX.mamlukCharge.speedMult; // Mamluk Charge (riders only)
  if (u.hero === "baybars" && w.map.road[Math.floor(u.y) * w.map.w + Math.floor(u.x)]) k *= HERO_FX.baybarsRoadMult;
  if (u.hero === "umarMukhtar" && w.map.tiles[Math.floor(u.y) * w.map.w + Math.floor(u.x)] === T.DUNES) k *= HERO_FX.umarDunesMult;
  return k;
}
