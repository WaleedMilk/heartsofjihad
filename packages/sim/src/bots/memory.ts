import { BOT_INTEL } from "../data/bots";
import type { BuildingKind } from "../data/buildings";
import { SIM_HZ } from "../data/world";
import { isCivilian, type UnitKind } from "../data/units";
import { areEnemies, bCenter } from "../systems/common";
import type { World } from "../types";

/** Something a bot's team saw, and where and when it last saw it. */
export interface Sighting { id: number; owner: number; x: number; y: number; tick: number }
export interface UnitSighting extends Sighting { kind: UnitKind }
export interface BuildingSighting extends Sighting { kind: BuildingKind }

/**
 * What a bot knows about its enemies. Built only from its team's sight (`seenUnits`, `seenBuildings`, `fog`), never from the
 * whole world, so the bot plays under the same fog as a person. Plain data: it is saved with the room.
 */
export interface Intel {
  units: UnitSighting[];
  buildings: BuildingSighting[];
}
export const newIntel = (): Intel => ({ units: [], buildings: [] });

const visibleTile = (w: World, team: number, x: number, y: number): boolean => {
  const tx = Math.floor(x), ty = Math.floor(y);
  if (tx < 0 || ty < 0 || tx >= w.map.w || ty >= w.map.h) return false;
  return w.fog[team]![ty * w.map.w + tx] === 1;
};

/** Refresh what `owner`'s bot knows from its team's current sight. */
export function updateIntel(w: World, owner: number, intel: Intel): void {
  const team = w.ps[owner]!.team;
  const seenU = w.seenUnits[team]!;
  const seenB = w.seenBuildings[team]!;

  const units = new Map(intel.units.map((s) => [s.id, s]));
  for (const id of seenU) {
    const u = w.unitById.get(id);
    if (!u || u.dead || !areEnemies(w, owner, u.owner)) continue;
    units.set(id, { id, owner: u.owner, kind: u.kind, x: u.x, y: u.y, tick: w.tick });
  }
  const forget = w.tick - BOT_INTEL.memorySec * SIM_HZ;
  // a remembered unit is dropped once it is old, or once we look at where it stood and it is not there
  intel.units = [...units.values()].filter((s) => s.tick >= forget && (s.tick === w.tick || !visibleTile(w, team, s.x, s.y)));

  const blds = new Map(intel.buildings.map((s) => [s.id, s]));
  for (const id of seenB) {
    const b = w.buildingById.get(id);
    if (!b || b.dead || !areEnemies(w, owner, b.owner)) continue;
    const c = bCenter(b);
    blds.set(id, { id, owner: b.owner, kind: b.kind, x: c.x, y: c.y, tick: w.tick });
  }
  // buildings do not walk off: keep them until we can see their ground and they are gone
  intel.buildings = [...blds.values()].filter((s) => s.tick === w.tick || !visibleTile(w, team, s.x, s.y));
}

/** Known enemy Citadels, nearest to `from` first. */
export function knownCitadels(intel: Intel, from: { x: number; y: number }): BuildingSighting[] {
  return intel.buildings.filter((b) => b.kind === "citadel").sort((a, c) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(c.x - from.x, c.y - from.y));
}

/** Remembered enemy units within `r` tiles of a spot. */
export const knownNear = (intel: Intel, x: number, y: number, r: number): UnitSighting[] => intel.units.filter((s) => Math.hypot(s.x - x, s.y - y) <= r);

/**
 * Where to search next for the enemy: the unexplored grid point nearest to `from`, skipping ground near home and points in
 * `skip` (tried and unreachable). Start positions are deliberately not used: like a player, the bot has to find the enemy.
 * `landReach` limits the search to ground our army can walk to (or, inverted, to land across the water).
 */
export function searchSpot(w: World, owner: number, from: { x: number; y: number }, home: { x: number; y: number }, area: Uint8Array, skip: ReadonlyArray<number> = []): { x: number; y: number } | null {
  const ex = w.explored[w.ps[owner]!.team]!;
  const g = BOT_INTEL.searchGrid, mw = w.map.w, mh = w.map.h;
  // rings around home, angles measured from the direction to the map centre: every seat searches the same pattern
  // on a symmetric map (a grid fixed to the map's corner would favour some seats)
  const toCentre = Math.atan2(mh / 2 - home.y, mw / 2 - home.x);
  let best: { x: number; y: number } | null = null;
  let bd = Infinity;
  for (let r = BOT_INTEL.searchSkipHome; r < mw + mh; r += g) {
    const n = Math.max(6, Math.round((2 * Math.PI * r) / g));
    for (let k = 0; k < n; k++) {
      // alternate sides (0, +1, -1, +2, ...) so ties fall the same way for mirrored seats
      const step = k % 2 ? (k + 1) / 2 : -k / 2;
      const a = toCentre + (step * 2 * Math.PI) / n;
      const x = Math.floor(home.x + Math.cos(a) * r), y = Math.floor(home.y + Math.sin(a) * r);
      if (x < 0 || y < 0 || x >= mw || y >= mh) continue;
      const i = y * mw + x;
      if (ex[i] || skip.includes(i) || !area[i]) continue;
      // close to the scout, but leaning outward: a player looks away from home, not behind it
      const d = Math.hypot(x + 0.5 - from.x, y + 0.5 - from.y) - BOT_INTEL.searchOutward * r;
      if (d < bd - 0.5) { bd = d; best = { x: x + 0.5, y: y + 0.5 }; }
    }
  }
  return best;
}

/**
 * The far bank: the biggest stretch of walkable land our army cannot walk to from home (1 = in it). Small enclosed
 * pockets on our own side are ignored, so a naval bot sails toward where the enemy can actually be.
 */
export function farLand(w: World, landReach: Uint8Array, walkable: (x: number, y: number) => boolean): Uint8Array {
  const { w: mw, h: mh } = w.map;
  const comp = new Int32Array(mw * mh).fill(-1);
  let bestId = -1, bestSize = 0, id = 0;
  const stack: number[] = [];
  for (let s = 0; s < mw * mh; s++) {
    if (comp[s]! >= 0 || landReach[s] || !walkable(s % mw, (s / mw) | 0)) continue;
    let size = 0;
    comp[s] = id; stack.push(s);
    while (stack.length) {
      const i = stack.pop()!; size++;
      const x = i % mw, y = (i / mw) | 0;
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]] as const) {
        if (nx < 0 || ny < 0 || nx >= mw || ny >= mh) continue;
        const j = ny * mw + nx;
        if (comp[j]! >= 0 || landReach[j] || !walkable(nx, ny)) continue;
        comp[j] = id; stack.push(j);
      }
    }
    if (size > bestSize) { bestSize = size; bestId = id; }
    id++;
  }
  const out = new Uint8Array(mw * mh);
  if (bestId >= 0) for (let i = 0; i < out.length; i++) if (comp[i] === bestId) out[i] = 1;
  return out;
}

/** Share of the map's walkable land our army cannot walk to from home (a strait or sea splits the map). */
export function landCutOff(w: World, landReach: Uint8Array, walkable: (x: number, y: number) => boolean): number {
  let land = 0, cut = 0;
  const g = 4;
  for (let y = 1; y < w.map.h; y += g) for (let x = 1; x < w.map.w; x += g) {
    if (!walkable(x, y)) continue;
    land++;
    if (!landReach[y * w.map.w + x]) cut++;
  }
  return land ? cut / land : 0;
}

/** Count of each remembered enemy unit kind (soldiers only). */
export function seenMix(intel: Intel): Partial<Record<UnitKind, number>> {
  const mix: Partial<Record<UnitKind, number>> = {};
  for (const s of intel.units) if (!isCivilian(s.kind)) mix[s.kind] = (mix[s.kind] ?? 0) + 1;
  return mix;
}
