import { BUILDINGS, type BuildingKind } from "./data/buildings";
import { isLandBuildable, T } from "./data/terrain";

export interface PlaceMap {
  w: number;
  h: number;
  tiles: Uint8Array;
  blocked: Uint8Array;
  gold: Array<{ x: number; y: number }>;
}
export interface PlacedRef {
  kind: BuildingKind;
  x: number;
  y: number;
}

const inFoot = (b: PlacedRef, x: number, y: number): boolean => {
  const d = BUILDINGS[b.kind];
  return x >= b.x && x < b.x + d.w && y >= b.y && y < b.y + d.h;
};

/** Pure placement validation, shared by the sim and the client's placement ghost. */
export function canPlace(map: PlaceMap, existing: ReadonlyArray<PlacedRef>, kind: BuildingKind, x: number, y: number): boolean {
  const d = BUILDINGS[kind];
  if (x < 0 || y < 0 || x + d.w > map.w || y + d.h > map.h) return false;
  for (let yy = y; yy < y + d.h; yy++) {
    for (let xx = x; xx < x + d.w; xx++) {
      if (map.blocked[yy * map.w + xx]) return false;
      for (const b of existing) if (inFoot(b, xx, yy)) return false;
    }
  }
  const tile = (xx: number, yy: number): number => map.tiles[yy * map.w + xx]!;
  switch (d.place) {
    case "land":
      for (let yy = y; yy < y + d.h; yy++) for (let xx = x; xx < x + d.w; xx++) if (!isLandBuildable(tile(xx, yy))) return false;
      return true;
    case "shore": {
      for (let yy = y; yy < y + d.h; yy++) for (let xx = x; xx < x + d.w; xx++) if (!isLandBuildable(tile(xx, yy))) return false;
      for (let yy = y - 1; yy <= y + d.h; yy++) {
        for (let xx = x - 1; xx <= x + d.w; xx++) {
          if (xx < 0 || yy < 0 || xx >= map.w || yy >= map.h) continue;
          const inside = xx >= x && xx < x + d.w && yy >= y && yy < y + d.h;
          if (!inside && tile(xx, yy) === T.WATER) return true;
        }
      }
      return false;
    }
    case "hill":
      for (let yy = y; yy < y + d.h; yy++) for (let xx = x; xx < x + d.w; xx++) if (tile(xx, yy) !== T.HILL) return false;
      return true;
    case "water": {
      if (tile(x, y) !== T.WATER) return false;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= map.w || ny >= map.h) continue;
        const t = tile(nx, ny);
        if (t === T.BRIDGE || (t !== T.WATER && t !== T.MOUNTAIN && t !== T.FORD && t !== T.FLOODED)) return true;
      }
      return false;
    }
  }
}

/** Top-left anchor for a building of `kind` centred on tile coords (cx,cy). */
export function anchorFor(kind: BuildingKind, cx: number, cy: number): { x: number; y: number } {
  const d = BUILDINGS[kind];
  return { x: Math.floor(cx - d.w / 2 + 0.5), y: Math.floor(cy - d.h / 2 + 0.5) };
}
