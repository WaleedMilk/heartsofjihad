import type { FormationKind } from "../formations";
import type { UnitKind } from "./units";

export const ECONOMY = {
  startGold: 300,
  startWood: 200,
  /** small passive gold per second from the Citadel so nobody soft-locks */
  baseGoldPerSec: 0.5,
  chopWoodPerSec: 0.6,
  /** gold a settler digs per second while working a mine */
  mineGoldPerSec: 1,
  /** settlers that can dig one gold vein at once (hard limit: extra settlers are sent elsewhere) */
  minersPerVein: 4,
  /** gold in a vein of unspecified kind (same as a natural vein) */
  veinGold: 1800,
  /** builders scale almost linearly: progress per second = workers ^ this */
  buildScalePow: 0.9,
  /** speed bonus on road tiles */
  roadSpeedMult: 1.45,
  /** what a settler carries before it must walk back to a Citadel to deposit */
  carryCapacity: { wood: 10, gold: 10 },
  /** how close (tiles, to the Citadel's edge) a settler must be to deposit */
  depositRange: 1.3,
  woodPerForestTile: 40,
  roadCostWood: 2,
  /** settlers lay a road tile once within this many tiles of it */
  roadReach: 1.2,
  demolishRefund: 0.5,
};

/**
 * Gold veins come in three kinds. The one inside a starting border is small, so players must expand;
 * natural expansions hold more; rich veins out in contested ground hold the most and take a bigger crew.
 */
export type VeinKind = "main" | "natural" | "rich";
export const VEINS: Record<VeinKind, { gold: number; miners: number }> = {
  main: { gold: 1200, miners: 4 },
  natural: { gold: 1800, miners: 4 },
  rich: { gold: 3600, miners: 6 },
};

export const COMBAT = {
  /** auto-acquire radius beyond weapon range, tiles */
  acquireExtra: 6,
  /** idle soldiers never look for fights closer than this, however short their weapon (tiles) */
  minAcquire: 9,
  /** how far an auto-engaged soldier will chase before giving up and walking back (tiles from where it stood) */
  leash: 14,
  /** an ordered unit target out of sight this long is given up: the attackers sweep the spot where it was last seen */
  lostSightSec: 3,
  /** ticks a target may flicker out of sight (vision refreshes every few ticks) before it counts as lost */
  lostSightGraceTicks: 4,
  meleeReach: 1.1,
  /** damage multipliers vs buildings */
  vsBuildings: { settler: 0.3, infantry: 1, archer: 0.5, cavalry: 0.5, boat: 0, spearman: 0.8, knight: 0.7, mangonel: 3.5, shieldman: 0.8, horseArcher: 0.4, naphtha: 1.2, janissary: 0.6, bombard: 4.5, rifleman: 0.5, yurt: 0, trader: 0 } satisfies Record<UnitKind, number>,
  /** all damage dealt to UNITS (melee, arrows, charge impact) is scaled by this so fights breathe; damage to buildings is untouched */
  unitDamageMult: 0.85,
  hillRangeMult: 1.3,
  /** attacker below, target on plateau */
  uphillDamageMult: 0.8,
  /** first volley from a unit that stood still in forest */
  ambushMult: 1.25,
  ambushStillSec: 2,
  charge: { minRunTiles: 4, bonus: 0.5, decaySec: 8, impactDmg: 25 },
};

/** Stances: a unit digs in (cannot move or fight), takes a few seconds to enter and leave, and gets a defensive edge. */
export const STANCE = {
  enterSec: 2.5,
  exitSec: 2,
  /** spearman brace: a mounted charge into it hurts the charger and ends the brace at once (the spearman fights back) */
  brace: { chargeTakenMult: 0.4, counterDmg: 45, /** a braced spearman jabs anything this close (tiles) without moving: the spear is held out long */ reach: 1.9 },
  /** shieldman shield wall: arrows do nothing, melee and siege hits are reduced */
  shield: { arrowMult: 0, otherMult: 0.6, /** a shield wall also catches arrows aimed at friends standing behind it, within this many tiles of the line of fire */ coverRadius: 0.9 },
};

/** Smart targeting: a soldier picks an enemy it counters (bonus at least this) over a closer one, by this many tiles. */
export const COUNTER = { minBonus: 1.3, preferTiles: 4 };

/** Ranged-fire cover: units in forest take less arrow damage (unless a palisade stands next to them); enemy palisades in the line of fire stop arrows. */
export const COVER = { forestMult: 0.7 };

export interface FormationMods {
  /** movement speed multiplier */
  speed: number;
  /** multiplier on damage this unit deals */
  dealt: number;
  /** damage taken multipliers by attacker type */
  takenMelee: number;
  takenRanged: number;
  takenCharge: number;
  /** multiplier on cavalry impact damage */
  chargeImpact: number;
  /** extra damage dealt by archers in this formation */
  archerDealt: number;
}
export const FORMATION_MODS: Record<FormationKind, FormationMods> = {
  line: { speed: 1, dealt: 1, takenMelee: 1, takenRanged: 1, takenCharge: 1, chargeImpact: 1, archerDealt: 1.1 },
  square: { speed: 0.6, dealt: 1, takenMelee: 0.75, takenRanged: 0.75, takenCharge: 0.7, chargeImpact: 1, archerDealt: 1 },
};

export const FIRE = {
  /** smoke warning between torching a forest tile and it catching */
  smolderSec: 4,
  burnSec: 25,
  burnJitterSec: 8,
  /** chance per second a burning tile ignites each flammable neighbour */
  spreadPerSec: 0.15,
  windBonusPerSec: 0.1,
  windChangeSec: 180,
  /** hard cap on tiles one fire may ignite */
  maxTilesPerFire: 60,
  /** damage per second to units standing in flames, and to units that caught fire */
  tileDps: 6,
  onFireDps: 5,
  onFireSec: 4,
  torchSec: 2,
  /** damage per second to a burning palisade */
  buildingBurnDps: 30,
};

/** Suleiman's gun battery: shells the nearest seen enemy building in range every `reloadSec`, if he can pay `shellGold` */
export const BATTERY = { range: 13, reloadSec: 3, damage: 60, shellGold: 6 };

/** men walking out of a Firestorm blaze head this many tiles past its edge */
export const FIRE_ESCAPE = 1.5;

/** Salahuddin's naphtha thrower: each pot also hurts other enemies this close to the target, by this share of its damage */
export const NAPHTHA = { splashRadius: 1.2, splashShare: 0.3 };

/** Salahuddin's well: puts out burning forest and burning men within `radius`; with the Fire option off it heals his units there instead */
export const WELL = { radius: 4, healPerSec: 2.5 };

export const VISION = {
  unit: { settler: 6, infantry: 7, archer: 8, cavalry: 9, boat: 8, spearman: 7, knight: 9, mangonel: 9, shieldman: 7, horseArcher: 9, naphtha: 7, janissary: 7, bombard: 9, rifleman: 8, yurt: 8, trader: 7 } satisfies Record<UnitKind, number>,
  hillBonus: 4,
  /** a viewer standing inside forest sees only this far */
  forestViewer: 2,
  /** enemies standing in forest are only seen from this close */
  forestRevealDist: 2,
  /** recompute fog every N ticks */
  everyTicks: 2,
};
