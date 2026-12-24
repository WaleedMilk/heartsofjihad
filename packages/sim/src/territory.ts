import { BUILDINGS, type BuildingKind } from "./data/buildings";
import { TERRITORY } from "./data/territory";
import { MOVE_MULT, type Terrain } from "./data/terrain";

/** Anything that claims ground: a built Citadel, flag or camp (Umar Mukhtar's flag). */
export interface TSource { id: number; owner: number; x: number; y: number; r: number; citadel: boolean }
export interface TBuilding { id: number; owner: number; kind: BuildingKind; x: number; y: number; built: boolean; dead: boolean }

export const claimsGround = (k: BuildingKind): boolean => k === "citadel" || k === "flag" || k === "camp";

export function sourcesOf(buildings: ReadonlyArray<TBuilding>): TSource[] {
  const out: TSource[] = [];
  for (const b of buildings) {
    if (b.dead || !b.built || !claimsGround(b.kind)) continue;
    const d = BUILDINGS[b.kind];
    const r = b.kind === "citadel" ? TERRITORY.citadelRadius : b.kind === "camp" ? TERRITORY.campRadius : TERRITORY.flagRadius;
    out.push({ id: b.id, owner: b.owner, x: b.x + d.w / 2, y: b.y + d.h / 2, r, citadel: b.kind === "citadel" });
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

/** A new Citadel at x,y (top-left) keeps its distance from the owner's other Citadels (`spots` are their centres). */
export function citadelSpaced(spots: ReadonlyArray<{ owner: number; x: number; y: number; citadel?: boolean }>, owner: number, x: number, y: number): boolean {
  const d = BUILDINGS.citadel;
  const cx = x + d.w / 2, cy = y + d.h / 2;
  return !spots.some((s) => s.owner === owner && s.citadel !== false && Math.hypot(s.x - cx, s.y - cy) < TERRITORY.citadelSpacing);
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
  if (kind === "camp") {
    // Umar Mukhtar's camp goes anywhere no other player holds, clear of his other flags and camps; it needs no link home
    return freeGround(grid, w, h, owner, x, y, d.w, d.h) && spacedFromOwn(sources, owner, x + 0.5, y + 0.5);
  }
  for (let yy = y; yy < y + d.h; yy++) for (let xx = x; xx < x + d.w; xx++) if (!own(xx, yy)) return false;
  if (kind === "citadel") return citadelSpaced(sources, owner, x, y);
  if (kind !== "flag") return true;
  const cx = x + 0.5, cy = y + 0.5;
  if (!spacedFromOwn(sources, owner, cx, cy)) return false;
  return connectedSources(sources, owner).some((s) => Math.hypot(s.x - cx, s.y - cy) <= s.r);
}

/** A new flag or camp keeps `flagSpacing` from every Citadel, flag and camp of its owner. */
const spacedFromOwn = (sources: ReadonlyArray<TSource>, owner: number, cx: number, cy: number): boolean =>
  !sources.some((s) => s.owner === owner && Math.hypot(s.x - cx, s.y - cy) < TERRITORY.flagSpacing);

/** Every tile of a w*h footprint is on the map and held by nobody, or by `owner`. */
function freeGround(grid: Int8Array, w: number, h: number, owner: number, x: number, y: number, fw: number, fh: number): boolean {
  for (let yy = y; yy < y + fh; yy++) for (let xx = x; xx < x + fw; xx++) {
    if (xx < 0 || yy < 0 || xx >= w || yy >= h) return false;
    const o = grid[yy * w + xx]!;
    if (o !== -1 && o !== owner) return false;
  }
  return true;
}

/** Where Alp Arslan's yurt train may unpack a Citadel (x,y top-left): any ground no other player holds, spaced from his other Citadels. */
export function settleAllows(grid: Int8Array, w: number, h: number, sources: ReadonlyArray<TSource>, owner: number, x: number, y: number): boolean {
  const d = BUILDINGS.citadel;
  return freeGround(grid, w, h, owner, x, y, d.w, d.h) && citadelSpaced(sources, owner, x, y);
}
