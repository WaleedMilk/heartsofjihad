export const SIM_HZ = 10;

export const TREES = {
  /** chopped trees leave a permanent stump; only burnt forest regrows (burntRegrowSec) */
  /** seconds until a burnt tree regrows (originally 300; nudged to 240 so one fire isn't a quarter of the match) */
  burntRegrowSec: 300,
  /** a forest regrows to at most this fraction of its original trees while chopped, so chopping can't be endless */
  maxRegrowFraction: 0.7,
  woodPerTree: 10,
};

export const MATCH = {
  suddenSiegeAtSec: 25 * 60,
  suddenSiegeCitadelDamageMult: 1.5,
  hardCapSec: 30 * 60,
};

export const COMMANDER = {
  respawnBaseSec: 60,
  respawnPerDeathSec: 20,
  killBountyGold: 150,
};

/** Bridge burning (implemented in M3). Collapse reuses the flood sweep. */
export const BRIDGE = {
  burnSec: 5,
  /** fire damage per second to every unit standing on a burning bridge */
  burnDps: 9,
  /** fraction of max HP lost when swept into the river on collapse */
  sweepHpLossFraction: 0.6,
  sweepStunSec: 1.5,
  repairCostFraction: 0.5,
};

export const MOVEMENT = {
  /** tiles per second per unit "speed" point (infantry speed 4 -> 1.8 tiles/s) */
  tilesPerSpeedUnit: 0.45,
  /** min terrain multiplier so a unit pushed onto bad ground never freezes */
  minMult: 0.3,
  /** unit body radius in tiles, used by separation */
  radius: 0.35,
};

export const SANDBOX_SPAWN = { settler: 3, infantry: 8, archer: 6, cavalry: 3 } as const;
