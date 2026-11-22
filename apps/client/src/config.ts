export const TILE = 32; // world pixels per tile
export const TEAM_COLORS = [0xe24b3b, 0x3b7de2, 0xe2c23b, 0x3bb85a, 0xa64be2, 0xe2833b] as const;
export const TEAM_NAMES = ["Red", "Blue", "Gold", "Green", "Purple", "Orange"] as const;
export const SPRITE_SCALE = 0.5; // assets render at 2x
export const BUILDING_LABEL: Record<string, string> = {
  citadel: "Citadel", barracks: "Barracks", stable: "Stable", goldMine: "Gold Mine", archerTower: "Archer Tower",
  watchtower: "Watchtower", palisade: "Palisade", bridge: "Bridge", dock: "Dock",
};
