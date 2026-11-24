import { BUILDINGS, type BuildingKind } from "./data/buildings";
import { TERRITORY } from "./data/territory";
import { MOVE_MULT, type Terrain } from "./data/terrain";

/** Anything that claims ground: a built Citadel or flag. */
export interface TSource { id: number; owner: number; x: number; y: number; r: number; citadel: boolean }
export interface TBuilding { id: number; owner: number; kind: BuildingKind; x: number; y: number; built: boolean; dead: boolean }

export function sourcesOf(buildings: ReadonlyArray<TBuilding>): TSource[] {
  const out: TSource[] = [];
  for (const b of buildings) {
    if (b.dead || !b.built || (b.kind !== "citadel" && b.kind !== "flag")) continue;
    const d = BUILDINGS[b.kind];
    out.push({ id: b.id, owner: b.owner, x: b.x + d.w / 2, y: b.y + d.h / 2, r: b.kind === "citadel" ? TERRITORY.citadelRadius : TERRITORY.flagRadius, citadel: b.kind === "citadel" });
  }
  return out;
}

/** Owner of every tile (-1 = nobody): the nearest source whose radius covers the tile; ties go to the older source. */
export function computeTerritory(w: number, h: number, sources: ReadonlyArray<TSource>): Int8Array {
  const grid = new Int8Array(w * h).fill(-1);
  const best = new Float32Array(w * h).fill(Infinity);
  const bestId = new Int32Array(w * h);
  for (const s of sources) {
    const r2 = s.r * s.r;
    for (let y = Math.max(0, Math.floor(s.y - s.r)); y <= Math.min(h - 1, Math.ceil(s.y + s.r)); y++) {
      for (let x = Math.max(0, Math.floor(s.x - s.r)); x <= Math.min(w - 1, Math.ceil(s.x + s.r)); x++) {
        const d2 = (x + 0.5 - s.x) ** 2 + (y + 0.5 - s.y) ** 2;
        if (d2 > r2) continue;
        const i = y * w + x;
        if (d2 < best[i]! || (d2 === best[i]! && s.id < bestId[i]!)) { best[i] = d2; bestId[i] = s.id; grid[i] = s.owner; }
      }
    }
  }
  return grid;
}

/** Walkable owned tiles per owner (what the unit cap grows with). */
export function countOwned(grid: Int8Array, tiles: Uint8Array, players: number): number[] {
  const n = new Array<number>(players).fill(0);
  for (let i = 0; i < grid.length; i++) {
    const o = grid[i]!;
    if (o >= 0 && o < players && MOVE_MULT[tiles[i]! as Terrain].infantry > 0) n[o]!++;
  }
  return n;
}

export function unitCapFromTiles(owned: number, bonus = 0): number {
  const extra = Math.max(0, owned - TERRITORY.baseTiles);
  return Math.min(TERRITORY.maxCap, TERRITORY.baseCap + Math.floor(extra / TERRITORY.tilesPerCap) + bonus);
}

/** Sources of `owner` that trace back to a Citadel: a flag is connected when it stands inside a connected source's radius. */
export function connectedSources(sources: ReadonlyArray<TSource>, owner: number): TSource[] {
  const mine = sources.filter((s) => s.owner === owner);
  const conn = mine.filter((s) => s.citadel);
  const rest = mine.filter((s) => !s.citadel);
  for (let i = 0; i < conn.length; i++) {
    for (let j = rest.length - 1; j >= 0; j--) {
      const f = rest[j]!;
      if (Math.hypot(f.x - conn[i]!.x, f.y - conn[i]!.y) <= conn[i]!.r) { conn.push(f); rest.splice(j, 1); }
    }
  }
  return conn;
}

/** Does `owner` have any claim at all? Without one (hand-made test worlds, a fallen player) the border rules are off. */
export const hasClaim = (sources: ReadonlyArray<TSource>, owner: number): boolean => sources.some((s) => s.owner === owner);

export const ownsTile = (grid: Int8Array, w: number, owner: number, x: number, y: number): boolean => grid[y * w + x] === owner;

/**
 * Pure rule used by the sim and the client's placement ghost: may `owner` put `kind` at x,y given the current borders?
 * Buildings need all their tiles inside own borders; a bridge may go anywhere; a flag also needs to stand
 * in ground connected back to the Citadel and clear of the owner's other flags.
 */
export function territoryAllows(grid: Int8Array, w: number, h: number, sources: ReadonlyArray<TSource>, owner: number, kind: BuildingKind, x: number, y: number): boolean {
  if (!hasClaim(sources, owner)) return true;
  const d = BUILDINGS[kind];
  const own = (tx: number, ty: number): boolean => tx >= 0 && ty >= 0 && tx < w && ty < h && grid[ty * w + tx] === owner;
  if (kind === "bridge") return true; // the one building allowed anywhere, so rivers can be crossed into unclaimed ground
  for (let yy = y; yy < y + d.h; yy++) for (let xx = x; xx < x + d.w; xx++) if (!own(xx, yy)) return false;
  if (kind !== "flag") return true;
  const cx = x + 0.5, cy = y + 0.5;
  for (const s of sources) if (s.owner === owner && Math.hypot(s.x - cx, s.y - cy) < TERRITORY.flagSpacing) return false;
  return connectedSources(sources, owner).some((s) => Math.hypot(s.x - cx, s.y - cy) <= s.r);
}
