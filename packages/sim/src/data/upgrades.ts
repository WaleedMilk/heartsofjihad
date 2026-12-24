import type { UnitKind } from "./units";

/** A change to one unit kind's stats. Multipliers default to 1, additions to 0. */
export interface UnitMod {
  hpMult?: number;
  dpsMult?: number;
  rangeAdd?: number;
  speedMult?: number;
  /** damage this unit takes is multiplied by this (armour) */
  damageTakenMult?: number;
  /** extra gold or wood a settler carries per trip */
  carryAdd?: number;
}

/** A one-time purchase that changes stats for its owner from then on. */
export interface UpgradeDef {
  name: string;
  costGold: number;
  costWood: number;
  researchSec: number;
  /** per unit kind stat changes */
  units: Partial<Record<UnitKind, UnitMod>>;
  /** unit kinds that can only be trained once this is researched */
  unlocks?: UnitKind[];
  /** one line for the research button */
  blurb: string;
}

const FOOT: UnitKind[] = ["infantry", "archer", "spearman", "shieldman"];

/** Every upgrade in the game, by id, researched one at a time at an Armoury. Each is bought once per player. */
export const UPGRADES: Readonly<Record<string, UpgradeDef>> = {
  fletching: { name: "Fletching", costGold: 150, costWood: 100, researchSec: 25, units: { archer: { rangeAdd: 1 } }, blurb: "Archers shoot 1 tile further" },
  mail: { name: "Forged Mail", costGold: 150, costWood: 100, researchSec: 25, units: Object.fromEntries(FOOT.map((k) => [k, { damageTakenMult: 0.9 }])), blurb: "Foot soldiers take 10% less damage" },
  wheelbarrows: { name: "Wheelbarrows", costGold: 150, costWood: 100, researchSec: 25, units: { settler: { carryAdd: 5 } }, blurb: "Settlers carry 5 more gold or wood a trip" },
  stables: { name: "Knight's Stables", costGold: 150, costWood: 100, researchSec: 25, units: {}, unlocks: ["knight"], blurb: "The stable can train knights" },
};

/** Upgrade ids in a fixed order (snapshots send them as bits and indices). */
export const UPGRADE_IDS: readonly string[] = Object.keys(UPGRADES);

/** The upgrade a unit kind needs before it can be trained, if any. */
export const upgradeNeededFor = (kind: UnitKind): string | undefined => UPGRADE_IDS.find((id) => UPGRADES[id]!.unlocks?.includes(kind));
