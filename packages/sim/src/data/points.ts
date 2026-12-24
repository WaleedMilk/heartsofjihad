/** Neutral capture points scattered between the players. */
export type PointKind = "mosque" | "ruinTower" | "oasis" | "ruins" | "pyramid" | "diwan";
export const POINT_KINDS: readonly PointKind[] = ["mosque", "ruinTower", "oasis", "ruins", "pyramid", "diwan"];

export const POINTS = {
  /** a team must stand within this many tiles, alone, to capture */
  captureRadius: 2.5,
  captureSec: 8,
  /** progress lost per second when nobody is capturing */
  decayPerSec: 0.05,
  mosque: { healRadius: 5, healPerSec: 4 },
  /** the Ababil: birds pelt the attackers' units near a mosque that is being struck */
  ababil: { sec: 6, radius: 6, dps: 8 },
  ruinTower: { vision: 12 },
  /** the Sultan's Diwan: one contested prize at the map centre. Holders heal nearby, see far, and raise their unit limit. The Cairo pyramid gives the same cap bonus. */
  diwan: { healRadius: 6, healPerSec: 3, vision: 12, capBonus: 5 },
  oasis: { mineRadius: 9, mineMult: 1.5 },
  /** ruins pay their holder a steady trickle while held, and a little extra the first time anyone takes them */
  ruins: { goldPerSec: 1, firstGold: 50 },
  /** the Great Pyramid: a 4x4 neutral fortress. Holders garrison units inside; the garrison shoots from the top */
  pyramid: {
    captureRadius: 4.5, capacity: 10, healPerSec: 1,
    arrow: { range: 10, baseDps: 6, perUnitDps: 2.5 },
    vision: 10,
    /** damage dealt to the pyramid is soaked by the garrison at this rate */
    soak: 0.6,
  },
  /** map placement, as fractions of map size from the centre (angles are fractions of a player sector) */
  place: {
    mosque: { angle: 0.5, radius: 0.28 },
    oasis: { angle: 0.62, radius: 0.17 },
    ruins: { angle: 0.22, radius: 0.22 },
    ruinTower: { angle: 0.5, radius: 0.40 },
    clearRadius: 2.5,
  },
} as const;
