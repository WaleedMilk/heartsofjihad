import { T, type UnitKind } from "@hoj/sim";

export const TILE = 32; // world pixels per tile
export const TEAM_COLORS = [0xe24b3b, 0x3b7de2, 0xe2c23b, 0x3bb85a, 0xa64be2, 0xe2833b] as const;
export const TEAM_NAMES = ["Red", "Blue", "Gold", "Green", "Purple", "Orange"] as const;
export const SPRITE_SCALE = 0.5; // assets render at 2x
export const BUILDING_LABEL: Record<string, string> = {
  citadel: "Citadel", barracks: "Barracks", stable: "Stable", goldMine: "Gold Mine", archerTower: "Archer Tower",
  watchtower: "Watchtower", palisade: "Palisade", bridge: "Bridge", dock: "Dock", workshop: "Siege Workshop", flag: "Border Flag", armoury: "Armoury", well: "Well", battery: "Gun Battery", camp: "Camp", market: "Market",
};

/** "#rrggbb" for a 0xrrggbb number (team colours, canvas fills). */
export const hexColor = (n: number): string => "#" + n.toString(16).padStart(6, "0");
export const KIND_LABEL: Record<UnitKind, string> = { settler: "Settler", infantry: "Brute", archer: "Archer", cavalry: "Cavalry", boat: "Boat", spearman: "Spearman", knight: "Knight", horseArcher: "Mounted archer", mangonel: "Mangonel", shieldman: "Shield Soldier", naphtha: "Naphtha thrower", janissary: "Janissary", bombard: "Bombard", rifleman: "Rifleman", yurt: "Yurt train", trader: "Caravan" };
/** Minimap and map-preview tile colours. */
export const TILE_COLOR: Record<number, string> = {
  [T.STEPPE]: "#9fae62", [T.DUNES]: "#d8bf84", [T.FOREST]: "#4a6b34", [T.WATER]: "#3f78a8", [T.FORD]: "#7fb4c4", [T.ROCK]: "#8d8577",
  [T.MOUNTAIN]: "#6d655c", [T.HILL]: "#b9b86e", [T.STUMP]: "#9fae62", [T.SMOLDER]: "#4a6b34", [T.BURNING]: "#e8541a", [T.ASH]: "#3a3432",
  [T.BRIDGE]: "#9a7040", [T.BURNING_BRIDGE]: "#e8541a", [T.FLOODED]: "#3f78a8",
};
