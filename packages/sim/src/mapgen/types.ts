import type { VeinKind } from "../data/combat";
import type { PointKind } from "../data/points";

export interface MapPoint {
  kind: PointKind;
  x: number;
  y: number;
}

export interface GameMap {
  w: number;
  h: number;
  /** Terrain id per tile, row-major. Mutated at runtime (fire, chopping, bridges). */
  tiles: Uint8Array;
  /** 1 = tile blocked by a building (runtime) */
  blocked: Uint8Array;
  /** 1 = road (runtime, +speed) */
  road: Uint8Array;
  starts: Array<{ x: number; y: number }>;
  /** gold veins; `kind` sets how much gold and how many diggers (unset = natural) */
  gold: Array<{ x: number; y: number; kind?: VeinKind }>;
  /** neutral capture points */
  points: MapPoint[];
  /** authored neutral features (e.g. the Cairo pyramid), optional on generated maps */
  features?: Array<{ kind: string; x: number; y: number }>;
  seed: number;
}
