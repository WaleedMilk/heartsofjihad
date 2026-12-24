import type { UnitKind } from "./units";

export type BuildingKind = "citadel" | "barracks" | "stable" | "archerTower" | "watchtower" | "palisade" | "bridge" | "dock" | "workshop" | "flag" | "armoury" | "well" | "battery" | "camp" | "market";
export const BUILDING_KINDS: readonly BuildingKind[] = ["citadel", "barracks", "stable", "archerTower", "watchtower", "palisade", "bridge", "dock", "workshop", "flag", "armoury", "well", "battery", "camp", "market"];

export type PlaceRule = "land" | "hill" | "water" | "shore";

export interface BuildingDef {
  w: number;
  h: number;
  hp: number;
  costGold: number;
  costWood: number;
  buildSec: number;
  trains: UnitKind[];
  /** vision radius in tiles */
  vision: number;
  arrow?: { range: number; dps: number };
  place: PlaceRule;
  /** burns when fire reaches it */
  flammable: boolean;
  /** blocks unit movement */
  blocks: boolean;
  /** gold per second once built */
  /** player can build it with settlers */
  buildable: boolean;
  /** most one player may have standing or under construction (omitted = no limit) */
  maxPerPlayer?: number;
}

export const BUILDINGS: Record<BuildingKind, BuildingDef> = {
  /** the first Citadel stands from the start; more can be built as expansions (an unfinished one does not keep its owner in the game) */
  citadel: { w: 3, h: 3, hp: 1500, costGold: 350, costWood: 300, buildSec: 60, trains: ["settler"], vision: 10, arrow: { range: 8, dps: 12 }, place: "land", flammable: false, blocks: true, buildable: true, maxPerPlayer: 4 },
  barracks: { w: 2, h: 2, hp: 600, costGold: 0, costWood: 150, buildSec: 25, trains: ["infantry", "archer", "spearman", "shieldman"], vision: 6, place: "land", flammable: false, blocks: true, buildable: true },
  stable: { w: 2, h: 2, hp: 600, costGold: 0, costWood: 220, buildSec: 30, trains: ["cavalry", "knight"], vision: 6, place: "land", flammable: false, blocks: true, buildable: true },
  archerTower: { w: 1, h: 1, hp: 450, costGold: 0, costWood: 130, buildSec: 28, trains: [], vision: 8, arrow: { range: 6.5, dps: 9 }, place: "land", flammable: false, blocks: true, buildable: true, maxPerPlayer: 10 },
  watchtower: { w: 1, h: 1, hp: 250, costGold: 0, costWood: 80, buildSec: 14, trains: [], vision: 14, place: "hill", flammable: true, blocks: true, buildable: true },
  palisade: { w: 1, h: 1, hp: 300, costGold: 0, costWood: 15, buildSec: 3, trains: [], vision: 1, place: "land", flammable: true, blocks: true, buildable: true },
  workshop: { w: 2, h: 2, hp: 550, costGold: 0, costWood: 260, buildSec: 30, trains: ["mangonel"], vision: 6, place: "land", flammable: true, blocks: true, buildable: true },
  dock: { w: 2, h: 2, hp: 500, costGold: 0, costWood: 150, buildSec: 20, trains: ["boat"], vision: 7, place: "shore", flammable: true, blocks: true, buildable: true },
  flag: { w: 1, h: 1, hp: 220, costGold: 0, costWood: 40, buildSec: 8, trains: [], vision: 5, place: "land", flammable: true, blocks: false, buildable: true, maxPerPlayer: 14 },
  armoury: { w: 2, h: 2, hp: 550, costGold: 0, costWood: 200, buildSec: 25, trains: [], vision: 6, place: "land", flammable: true, blocks: true, buildable: true, maxPerPlayer: 2 },
  /** Salahuddin's well (leader building): puts out fires nearby; a field hospital when the Fire option is off (data/combat.ts WELL) */
  well: { w: 1, h: 1, hp: 250, costGold: 0, costWood: 60, buildSec: 10, trains: [], vision: 4, place: "land", flammable: false, blocks: true, buildable: false, maxPerPlayer: 6 },
  /** Suleiman's gun battery (leader building): shells enemy buildings from afar, paying gold for every shell (data/combat.ts BATTERY) */
  battery: { w: 2, h: 2, hp: 700, costGold: 100, costWood: 200, buildSec: 30, trains: [], vision: 8, place: "land", flammable: false, blocks: true, buildable: false, maxPerPlayer: 3 },
  /** Umar Mukhtar's camp (leader building, in place of the flag): cheap, claims a little ground anywhere not held by another
   *  player, hidden from enemies who are not close, and burns fast (data/territory.ts CAMP) */
  camp: { w: 1, h: 1, hp: 150, costGold: 0, costWood: 30, buildSec: 5, trains: [], vision: 5, place: "land", flammable: true, blocks: false, buildable: false, maxPerPlayer: 14 },
  /** Harun al-Rashid's market (leader building): trains trade caravans, and is a stop on their routes (data/leaders.ts TRADE) */
  market: { w: 2, h: 2, hp: 500, costGold: 0, costWood: 180, buildSec: 25, trains: [], vision: 6, place: "land", flammable: true, blocks: true, buildable: false, maxPerPlayer: 3 },
  bridge: { w: 1, h: 1, hp: 400, costGold: 0, costWood: 60, buildSec: 6, trains: [], vision: 1, place: "water", flammable: true, blocks: false, buildable: true },
};

export const TRAIN_SEC: Record<UnitKind, number> = { settler: 8, infantry: 10, archer: 11, cavalry: 12, boat: 14, spearman: 9, knight: 18, mangonel: 20, shieldman: 13, horseArcher: 14, naphtha: 14, janissary: 13, bombard: 26, rifleman: 12, yurt: 0, trader: 10 };
export const MAX_QUEUE = 5;
