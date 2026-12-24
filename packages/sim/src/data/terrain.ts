import type { UnitKind } from "./units";

export const T = {
  STEPPE: 0,
  DUNES: 1,
  FOREST: 2,
  WATER: 3,
  FORD: 4,
  ROCK: 5, // cliff wall ringing plateaus (impassable)
  MOUNTAIN: 6,
  HILL: 7, // raised plateau (high ground); a HILL tile touching low ground is a ramp
  // dynamic states (created at runtime)
  STUMP: 8, // cut forest, regrows after a timer
  SMOLDER: 9, // forest just torched: smoke warning before it catches
  BURNING: 10,
  ASH: 11, // burnt forest, regrows later
  BRIDGE: 12,
  BURNING_BRIDGE: 13,
  FLOODED: 14, // a ford under the flood: impassable until the waters drop
} as const;
export type Terrain = (typeof T)[keyof typeof T];

export const TERRAIN_NAMES: Record<Terrain, string> = {
  0: "steppe", 1: "dunes", 2: "forest", 3: "water", 4: "ford", 5: "badlands", 6: "mountain", 7: "plateau",
  8: "stump", 9: "smoldering forest", 10: "burning forest", 11: "ash", 12: "bridge", 13: "burning bridge", 14: "flooded ford",
};

/** Movement speed multiplier per terrain per unit kind. 0 = blocked. */
/** Pathfinding tie-break: cost per tile of straying from the straight start-goal line (a fraction of the cheapest step). Small enough never to choose a longer route. */
export const PATH_TIE_NUDGE = 1e-3;

export const MOVE_MULT: Record<Terrain, Record<UnitKind, number>> = {
  [T.STEPPE]: { settler: 1, infantry: 1, archer: 1, cavalry: 1.1, boat: 0, spearman: 1, knight: 1.1, shieldman: 1, mangonel: 1, horseArcher: 1.1, naphtha: 1, janissary: 1, bombard: 1, rifleman: 1, yurt: 1, trader: 1 },
  [T.DUNES]: { settler: 0.75, infantry: 0.75, archer: 0.75, cavalry: 0.6, boat: 0, spearman: 0.75, knight: 0.6, shieldman: 0.75, mangonel: 0.6, horseArcher: 0.6, naphtha: 0.75, janissary: 0.75, bombard: 0.6, rifleman: 0.75, yurt: 0.6, trader: 0.75 },
  [T.FOREST]: { settler: 0.8, infantry: 0.8, archer: 0.8, cavalry: 0.5, boat: 0, spearman: 0.8, knight: 0.5, shieldman: 0.8, mangonel: 0.4, horseArcher: 0.5, naphtha: 0.8, janissary: 0.8, bombard: 0.4, rifleman: 0.8, yurt: 0.4, trader: 0.8 },
  [T.WATER]: { settler: 0, infantry: 0, archer: 0, cavalry: 0, boat: 1, spearman: 0, knight: 0, shieldman: 0, mangonel: 0, horseArcher: 0, naphtha: 0, janissary: 0, bombard: 0, rifleman: 0, yurt: 0, trader: 0 },
  [T.FORD]: { settler: 0.6, infantry: 0.6, archer: 0.6, cavalry: 0.5, boat: 0, spearman: 0.6, knight: 0.5, shieldman: 0.6, mangonel: 0.4, horseArcher: 0.5, naphtha: 0.6, janissary: 0.6, bombard: 0.4, rifleman: 0.6, yurt: 0.4, trader: 0.6 },
  [T.ROCK]: { settler: 0, infantry: 0, archer: 0, cavalry: 0, boat: 0, spearman: 0, knight: 0, shieldman: 0, mangonel: 0, horseArcher: 0, naphtha: 0, janissary: 0, bombard: 0, rifleman: 0, yurt: 0, trader: 0 },
  [T.MOUNTAIN]: { settler: 0.5, infantry: 0.5, archer: 0.5, cavalry: 0, boat: 0, spearman: 0.5, knight: 0, shieldman: 0.5, mangonel: 0.5, horseArcher: 0, naphtha: 0.5, janissary: 0.5, bombard: 0.5, rifleman: 0.5, yurt: 0.5, trader: 0.5 },
  [T.HILL]: { settler: 0.95, infantry: 0.95, archer: 0.95, cavalry: 0.9, boat: 0, spearman: 0.95, knight: 0.9, shieldman: 0.95, mangonel: 0.95, horseArcher: 0.9, naphtha: 0.95, janissary: 0.95, bombard: 0.95, rifleman: 0.95, yurt: 0.95, trader: 0.95 },
  [T.STUMP]: { settler: 1, infantry: 1, archer: 1, cavalry: 1.1, boat: 0, spearman: 1, knight: 1.1, shieldman: 1, mangonel: 1, horseArcher: 1.1, naphtha: 1, janissary: 1, bombard: 1, rifleman: 1, yurt: 1, trader: 1 },
  [T.SMOLDER]: { settler: 0.8, infantry: 0.8, archer: 0.8, cavalry: 0.5, boat: 0, spearman: 0.8, knight: 0.5, shieldman: 0.8, mangonel: 0.4, horseArcher: 0.5, naphtha: 0.8, janissary: 0.8, bombard: 0.4, rifleman: 0.8, yurt: 0.4, trader: 0.8 },
  [T.BURNING]: { settler: 0.5, infantry: 0.5, archer: 0.5, cavalry: 0.3, boat: 0, spearman: 0.5, knight: 0.3, shieldman: 0.5, mangonel: 0.3, horseArcher: 0.3, naphtha: 0.5, janissary: 0.5, bombard: 0.3, rifleman: 0.5, yurt: 0.3, trader: 0.5 },
  [T.ASH]: { settler: 0.95, infantry: 0.95, archer: 0.95, cavalry: 1, boat: 0, spearman: 0.95, knight: 1, shieldman: 0.95, mangonel: 0.95, horseArcher: 1, naphtha: 0.95, janissary: 0.95, bombard: 0.95, rifleman: 0.95, yurt: 0.95, trader: 0.95 },
  [T.BRIDGE]: { settler: 1, infantry: 1, archer: 1, cavalry: 1, boat: 0, spearman: 1, knight: 1, shieldman: 1, mangonel: 1, horseArcher: 1, naphtha: 1, janissary: 1, bombard: 1, rifleman: 1, yurt: 1, trader: 1 },
  [T.FLOODED]: { settler: 0, infantry: 0, archer: 0, cavalry: 0, boat: 0, spearman: 0, knight: 0, shieldman: 0, mangonel: 0, horseArcher: 0, naphtha: 0, janissary: 0, bombard: 0, rifleman: 0, yurt: 0, trader: 0 },
  [T.BURNING_BRIDGE]: { settler: 0.6, infantry: 0.6, archer: 0.6, cavalry: 0.5, boat: 0, spearman: 0.6, knight: 0.5, shieldman: 0.6, mangonel: 0.6, horseArcher: 0.5, naphtha: 0.6, janissary: 0.6, bombard: 0.6, rifleman: 0.6, yurt: 0.6, trader: 0.6 },
};

/** tiles a boat floats on or a unit wades through: water, fords, flood and bridge decks */
export const isLiquid = (t: number): boolean => t === T.WATER || t === T.FORD || t === T.FLOODED || t === T.BRIDGE || t === T.BURNING_BRIDGE;
/** 8-neighbour and 4-neighbour (first four) offsets */
export const N8: ReadonlyArray<readonly [number, number]> = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
export const N4 = N8.slice(0, 4);

export const isForest = (t: number): boolean => t === T.FOREST || t === T.SMOLDER;
/** tiles that stop line of sight (units standing beyond them are hidden) */
export const blocksSight = (t: number): boolean => t === T.FOREST || t === T.SMOLDER || t === T.MOUNTAIN;
export const isFlammable = (t: number): boolean => t === T.FOREST || t === T.SMOLDER || t === T.BRIDGE;
export const isLandBuildable = (t: number): boolean =>
  t === T.STEPPE || t === T.DUNES || t === T.STUMP || t === T.ASH || t === T.HILL;

/**
 * The base-slot template every map uses (tiles). The main is a pocket behind a rock rim with one exit; the natural sits
 * just outside it; the third lies further out with a rich vein and ruins.
 */
export const BASE = {
  rimInner: 14,
  rimOuter: 16.5,
  /** half-width of the main's exit (a choke about 7 tiles wide) */
  exitHalf: 3.5,
  /** the forest belt inside the rim starts this far from the Citadel */
  beltInner: 10,
  mainClear: 8.5,
  homeVeinDist: 8,
  /** radians off straight-behind (away from the exit) where the home vein sits */
  homeVeinAngle: 0.9,
  naturalClear: 7,
  naturalVeinDist: 5,
  naturalVeinAngle: 1.2,
  thirdClear: 6,
  thirdRuins: 6,
  /** every start needs a vein outside its border within this many tiles (its natural) */
  naturalMaxDist: 30,
  /** on naval maps every start needs a dock site within this many tiles */
  dockMaxDist: 30,
};

/** Map generator tuning (all noise thresholds live here). */
export const MAPGEN = {
  /** map size (tiles) by player count: wide rectangles for 2 and 4 (half-turn / mirrored), squares for 3, 5 and 6 (turned) */
  sizes: { 1: [176, 104], 2: [176, 104], 3: [132, 132], 4: [192, 120], 5: [168, 168], 6: [168, 168] } as Record<number, readonly [number, number]>,
  /** on turned (square) maps, starts sit on a ring this fraction of the map size from the centre */
  radialStartFrac: 0.38,
  /** plateaus are kept this far from the lines where a map's copies meet, so folding never cuts one in two */
  seamClear: 7,
  elevFreq: 0.05,
  /** stretches fbm elevation (which clusters near 0.5) so cliffs/plateaus/mountains actually occur */
  elevContrast: 1.9,
  moistFreq: 0.05,
  riverFreq: 0.04,
  riverWidth: 0.016,
  fordFreq: 0.2,
  fordThreshold: 0.6,
  cliffLo: 0.80,
  hillLo: 0.86,
  /** a finer noise that must also be high for a plateau tile: breaks big highs into small mesas */
  hillBreakFreq: 0.13,
  hillBreak: 0.5,
  forestMoist: 0.58,
  dunesMoist: 0.4,
  maxAttempts: 30,
  /**
   * Fairness limits for generated maps. Each metric is measured per start; the spread (max - min) divided by the larger of the
   * mean and `floor` must stay under `limit`, or the layout is re-rolled. Radii are in tiles; `centre` and `enemy` are
   * walking-time costs to the middle of the map and to the nearest other start.
   */
  fairness: {
    wood: { radius: 16, floor: 40, limit: 0.25 },
    open: { radius: 16, floor: 200, limit: 0.08 },
    highGround: { radius: 12, floor: 40, limit: 0.5 },
    cliff: { radius: 8, floor: 30, limit: 0.6 },
    centre: { floor: 10, limit: 0.2 },
    enemy: { floor: 10, limit: 0.15 },
  },
};
