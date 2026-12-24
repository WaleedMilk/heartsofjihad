// ALL balance numbers live in src/data. Starting values from design research; tune via sim-run.
export type UnitKind = "settler" | "infantry" | "archer" | "cavalry" | "boat" | "spearman" | "knight" | "mangonel" | "shieldman" | "horseArcher" | "naphtha" | "janissary" | "bombard" | "rifleman" | "yurt" | "trader";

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
  spearman: { hp: 80, dps: 7, range: 1, speed: 4, costGold: 50, costWood: 25, bonusVs: { cavalry: 2.2, knight: 1.8, horseArcher: 1.8 } },
  /** Knight (heavy Mamluk cavalry): tough, hard-hitting, a little slower than light cavalry */
  knight: { hp: 220, dps: 16, range: 1, speed: 11, costGold: 200, costWood: 0, bonusVs: { archer: 1.5, mangonel: 1.6, infantry: 1.1 } },
  /** Mangonel: slow siege engine that outranges everything but flattens buildings */
  mangonel: { hp: 117, dps: 14, range: 9, speed: 2.5, costGold: 150, costWood: 100, bonusVs: {} },
  /** Shieldman: slow, tough infantry with a tower shield; its shield stance shrugs off arrows but pins it in place */
  shieldman: { hp: 150, dps: 7, range: 1, speed: 4, costGold: 90, costWood: 40, bonusVs: {} },
  /** Transport Boat: carries land units across water; unarmed, sinks with its cargo */
  boat: { hp: 160, dps: 0, range: 1, speed: 5, costGold: 40, costWood: 120, bonusVs: {} },
  /** Mounted archer (leader unit: Baybars's Mamluks, later Alp Arslan's horse archers): shoots from the saddle, outruns foot, never charges */
  horseArcher: { hp: 90, dps: 6, range: 5, speed: 12, costGold: 100, costWood: 30, bonusVs: { infantry: 1.2, spearman: 1.3, mangonel: 1.3 } },
  /** Naphtha thrower (Salahuddin's siege, in place of the mangonel): lobs fire pots that splash a little and set men alight; with Fire off the pots only hurt */
  /** Janissary (Suleiman): musketeer; slow, pricey, hits hard at range, and a musket ball is no arrow (shields and forest do not stop it) */
  janissary: { hp: 95, dps: 9, range: 5, speed: 3.6, costGold: 90, costWood: 20, bonusVs: { knight: 1.4, cavalry: 1.3, shieldman: 1.3 } },
  /** Bombard (Suleiman): a great gun on a sled; slowest thing on the field, outranges towers, smashes walls */
  bombard: { hp: 160, dps: 16, range: 10, speed: 2, costGold: 220, costWood: 120, bonusVs: {} },
  /** Rifleman (Umar Mukhtar): a long-range shot from cover; fragile up close, and a bullet is no arrow (shields and forest do not stop it) */
  rifleman: { hp: 65, dps: 6.2, range: 7, speed: 4.2, costGold: 85, costWood: 25, bonusVs: { cavalry: 1.2, knight: 1.2, horseArcher: 1.2 } },
  /** Trade caravan (Harun al-Rashid): a laden camel that shuttles between his Citadels, Markets and held points for gold; unarmed */
  trader: { hp: 90, dps: 0, range: 1, speed: 4.5, costGold: 100, costWood: 0, bonusVs: {} },
  /** Yurt train (Alp Arslan): one of his Citadels packed up and on the move; unarmed, slow, and if it dies that Citadel is lost */
  yurt: { hp: 1500, dps: 0, range: 1, speed: 2.6, costGold: 0, costWood: 0, bonusVs: {} },
  naphtha: { hp: 70, dps: 6, range: 5, speed: 4, costGold: 80, costWood: 60, bonusVs: { infantry: 1.3, spearman: 1.3, shieldman: 1.4 } },
};

/** boats carry at most this many land units */
export const BOAT_CAPACITY = 8;

/** Index order used in snapshots. */
export const UNIT_KINDS: readonly UnitKind[] = ["settler", "infantry", "archer", "cavalry", "boat", "spearman", "knight", "mangonel", "shieldman", "horseArcher", "naphtha", "janissary", "bombard", "rifleman", "yurt", "trader"];

/** Units that never fight: settlers, boats, Alp Arslan's packed Citadels and Harun's trade caravans. */
export const isCivilian = (k: UnitKind): boolean => k === "settler" || k === "boat" || k === "yurt" || k === "trader";
/** Mounted units: cut down by spears, helped by rider powers. */
export const isMounted = (k: UnitKind): boolean => k === "cavalry" || k === "knight" || k === "horseArcher";
/** Mounted melee units build up a charge as they run; mounted archers do not. */
export const charges = (k: UnitKind): boolean => isMounted(k) && UNITS[k].range <= 1;

/** Siege that lobs (a mangonel's stone, a naphtha pot): not an arrow, so shields, forest cover and palisades do not stop it. */
export const lobs = (k: UnitKind): boolean => k === "mangonel" || k === "naphtha" || k === "bombard";
/** Gunpowder shots (Janissary muskets, rifles, the bombard): not arrows either. */
export const notArrow = (k: UnitKind): boolean => lobs(k) || k === "janissary" || k === "rifleman";

/**
 * A group ordered to move marches together only within its own speed class, so a mangonel (2.5) in the selection
 * no longer drags cavalry (14) down to its pace. Commanders belong to the class of their body kind.
 */
export type SpeedClass = "foot" | "mounted" | "siege";
export const speedClassOf = (k: UnitKind): SpeedClass => (isMounted(k) ? "mounted" : k === "mangonel" || k === "bombard" || k === "yurt" ? "siege" : "foot");

/** Units that can dig in: spearmen brace against charges, shieldmen raise their shields against arrows. */
export const stanceKindOf = (k: UnitKind): "brace" | "shield" | null => (k === "spearman" ? "brace" : k === "shieldman" ? "shield" : null);
