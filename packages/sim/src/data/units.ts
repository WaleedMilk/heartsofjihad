// ALL balance numbers live in src/data. Starting values from design research; tune via sim-run.
export type UnitKind = "settler" | "infantry" | "archer" | "cavalry" | "boat" | "spearman" | "knight" | "mangonel";

export interface UnitDef {
  hp: number;
  dps: number;
  /** tiles; 1 = melee */
  range: number;
  /** tiles per second */
  speed: number;
  costGold: number;
  costWood: number;
  /** damage multiplier vs target kinds */
  bonusVs: Partial<Record<UnitKind, number>>;
}

export const UNITS: Record<UnitKind, UnitDef> = {
  settler: { hp: 40, dps: 2, range: 1, speed: 4, costGold: 50, costWood: 0, bonusVs: {} },
  infantry: { hp: 100, dps: 10, range: 1, speed: 4, costGold: 60, costWood: 0, bonusVs: { cavalry: 1.3 } },
  archer: { hp: 60, dps: 5, range: 6, speed: 4.5, costGold: 50, costWood: 20, bonusVs: { infantry: 1.4 } },
  cavalry: { hp: 120, dps: 10, range: 1, speed: 14, costGold: 120, costWood: 0, bonusVs: { archer: 1.5 } },
  /** Spearman: cheap pike line that shreds cavalry */
  spearman: { hp: 80, dps: 7, range: 1, speed: 4, costGold: 50, costWood: 25, bonusVs: { cavalry: 2.2, knight: 1.8 } },
  /** Knight (heavy Mamluk cavalry): tough, hard-hitting, a little slower than light cavalry */
  knight: { hp: 220, dps: 16, range: 1, speed: 11, costGold: 200, costWood: 0, bonusVs: { archer: 1.5, mangonel: 1.6, infantry: 1.1 } },
  /** Mangonel: slow siege engine that outranges everything but flattens buildings */
  mangonel: { hp: 130, dps: 14, range: 9, speed: 2.5, costGold: 150, costWood: 100, bonusVs: {} },
  /** Transport Boat: carries land units across water; unarmed, sinks with its cargo */
  boat: { hp: 160, dps: 0, range: 1, speed: 5, costGold: 40, costWood: 120, bonusVs: {} },
};

/** boats carry at most this many land units */
export const BOAT_CAPACITY = 8;

/** Index order used in snapshots. */
export const UNIT_KINDS: readonly UnitKind[] = ["settler", "infantry", "archer", "cavalry", "boat", "spearman", "knight", "mangonel"];

/** Mounted units: they charge and are cut down by spears. */
export const isMounted = (k: UnitKind): boolean => k === "cavalry" || k === "knight";
