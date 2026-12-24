import { EVENTS } from "../data/world";
import { T } from "../data/terrain";
import type { GameMap } from "../mapgen/types";
import { Rng } from "../rng";
import type { FloodState, StormState, World } from "../types";
import { DT, addEvent, setTile } from "./common";
import { sweepUnit } from "./fire";

const TICKS = (sec: number): number => Math.round(sec / DT);

/** Draw both events' schedules from the match seed alone, so they never disturb the shared sim RNG stream. */
export function planEvents(map: GameMap, seed: number): { flood: FloodState; storm: StormState } {
  const rng = new Rng(seed ^ 0x51ed270b);
  const hasFord = map.tiles.some((t) => t === T.FORD);
  const F = EVENTS.flood;
  const flood: FloodState = {
    at: hasFord ? TICKS(F.earliestSec + rng.next() * (F.latestSec - F.earliestSec)) : -1,
    phase: hasFord ? 0 : 3,
    t: 0,
  };
  const S = EVENTS.storm;
  const at = TICKS(S.earliestSec + rng.next() * (S.latestSec - S.earliestSec));
  const a = Math.floor(rng.next() * 8) * (Math.PI / 4);
  const dx = Math.cos(a);
  const dy = Math.sin(a);
  // across the long diagonal of any rectangle, kept off-centre by a share of the short side so it stays on the map
  const side = (rng.next() * 2 - 1) * S.lateralFraction * Math.min(map.w, map.h);
  const reach = Math.hypot(map.w, map.h) / 2 + S.radius;
  const cx = map.w / 2 + -dy * side;
  const cy = map.h / 2 + dx * side;
  const storm: StormState = {
    at, phase: 0, r: S.radius, dx, dy,
    x: cx - dx * reach, y: cy - dy * reach,
    endX: cx + dx * reach, endY: cy + dy * reach,
  };
  return { flood, storm };
}

/** True when the tile point is under the dust and not inside a Citadel's protected circle. Pure: used by sim and client. */
export function stormCovers(storm: { x: number; y: number; r: number }, starts: ReadonlyArray<{ x: number; y: number }>, x: number, y: number): boolean {
  if (Math.hypot(x - storm.x, y - storm.y) > storm.r) return false;
  const safe = EVENTS.storm.citadelSafeRadius;
  for (const s of starts) if (Math.hypot(x - s.x, y - s.y) < safe) return false;
  return true;
}

/** Storm speed (tiles/s): faster on bigger maps, so it crosses any map in about the same time. */
export const stormSpeed = (map: { w: number; h: number }): number =>
  EVENTS.storm.speed * Math.max(1, Math.hypot(map.w, map.h) / EVENTS.storm.refDiagonal);

export const stormActive = (w: World): boolean => w.storm.phase === 2;
/** Centres of every standing Citadel: the storm never covers ground this close to one. */
export const citadelSpots = (w: World): Array<{ x: number; y: number }> => w.buildings.filter((b) => !b.dead && b.kind === "citadel").map((b) => ({ x: b.x + 1.5, y: b.y + 1.5 }));
export const inStorm = (w: World, x: number, y: number): boolean => w.storm.phase === 2 && stormCovers(w.storm, citadelSpots(w), x, y);

function stepFlood(w: World): void {
  const f = w.flood;
  const { map } = w;
  if (f.phase === 0) {
    if (w.tick >= f.at) { f.phase = 1; f.t = EVENTS.flood.warnSec; addEvent(w, "floodWarn", map.w / 2, map.h / 2); }
  } else if (f.phase === 1) {
    f.t -= DT;
    if (f.t > 0) return;
    f.phase = 2;
    f.t = EVENTS.flood.fordClosedSec;
    const caught: Array<[number, number, number]> = [];
    const onFord = new Set<number>();
    for (let i = 0; i < map.tiles.length; i++) if (map.tiles[i] === T.FORD) onFord.add(i);
    for (const u of w.units) {
      if (u.dead || u.inside) continue;
      const tx = Math.floor(u.x);
      const ty = Math.floor(u.y);
      if (onFord.has(ty * map.w + tx)) caught.push([u.id, tx, ty]);
    }
    for (const i of onFord) setTile(w, i % map.w, Math.floor(i / map.w), T.FLOODED);
    addEvent(w, "flood", map.w / 2, map.h / 2);
    for (const [id, tx, ty] of caught) {
      const u = w.unitById.get(id);
      if (u && !u.dead) sweepUnit(w, u, tx, ty);
    }
  } else if (f.phase === 2) {
    f.t -= DT;
    if (f.t > 0) return;
    f.phase = 3;
    for (let i = 0; i < map.tiles.length; i++) if (map.tiles[i] === T.FLOODED) setTile(w, i % map.w, Math.floor(i / map.w), T.FORD);
    addEvent(w, "floodEnd", map.w / 2, map.h / 2);
  }
}

function stepStorm(w: World): void {
  const s = w.storm;
  if (s.phase === 0) {
    if (w.tick >= s.at - TICKS(EVENTS.storm.warnSec)) { s.phase = 1; addEvent(w, "stormWarn", s.x, s.y); }
  } else if (s.phase === 1) {
    if (w.tick >= s.at) { s.phase = 2; addEvent(w, "storm", s.x, s.y); }
  } else if (s.phase === 2) {
    const v = stormSpeed(w.map);
    s.x += s.dx * v * DT;
    s.y += s.dy * v * DT;
    if ((s.x - s.endX) * s.dx + (s.y - s.endY) * s.dy >= 0) { s.phase = 3; addEvent(w, "stormEnd", s.x, s.y); }
  }
}

export function stepEvents(w: World): void {
  stepFlood(w);
  stepStorm(w);
}
