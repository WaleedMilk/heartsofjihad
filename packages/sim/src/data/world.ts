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
  /** Sudden Siege ramps up: Citadel damage taken rises from 1x at the start to the full multiplier at the end */
  suddenSiegeAtSec: 28 * 60,
  suddenSiegeFullSec: 36 * 60,
  suddenSiegeCitadelDamageMult: 1.5,
  hardCapSec: 40 * 60,
};

/** How much extra damage Citadels take at a tick: 1 before Sudden Siege, rising evenly to the full multiplier. */
export function siegeMult(tick: number): number {
  const t = tick / SIM_HZ;
  if (t <= MATCH.suddenSiegeAtSec) return 1;
  const f = Math.min(1, (t - MATCH.suddenSiegeAtSec) / (MATCH.suddenSiegeFullSec - MATCH.suddenSiegeAtSec));
  return 1 + (MATCH.suddenSiegeCitadelDamageMult - 1) * f;
}

/** Once-per-match map events. Start times are drawn per match from the seed (never from the shared sim RNG). */
/** "Biggest fight" stat: deaths within this many ticks and tiles of each other. */
export const FIGHT = { windowTicks: 150, radius: 12 } as const;

/** Map events are on unless a match is set up without them. */
/** Match options that default on. `fire` off removes all burning (torches, burning bridges, wildfire); see `World.fire`. */
export const EVENT_DEFAULTS: { flood: boolean; storm: boolean; fire: boolean } = { flood: true, storm: true, fire: true };
/** "Most valuable commander" score weights. */
export const MVP_WEIGHTS = { kill: 2, commanderKill: 10, lost: -0.5 } as const;

/** Spoils of war: a kill pays the killer a share of the victim's gold cost; razing a building refunds a share of its wood. */
export const SPOILS = { killShare: 0.2, maxPerKill: 25, razeWoodShare: 0.25, razeMax: 60 } as const;
/** Veterancy: kills needed for each rank (capped at 4 ranks); each rank adds damage and heals a slice of base HP on promotion. */
export const VETERANCY = { ranks: [3, 8, 15, 25] as readonly number[], damagePerRank: 0.06, healShare: 0.15 } as const;
/** Time-cap score: kills, razed buildings, commander kills, held points; Citadel HP only breaks ties. */
export const RENOWN = { kill: 1, commanderKill: 10, razed: 3, point: 8 } as const;

/** King of the Hill: seconds a team must hold the centre (Diwan or Great Pyramid) in total to win. */
export const KOTH = { holdSec: 180 } as const;
/** Lobby handicap: speed percent per seat, in steps. */
export const HANDICAP = { min: -30, max: 30, step: 10 } as const;
/** The defeated player's commander: neutral until it attacks; the attacked team may then fight it for this long. */
export const GHOST = { provokeSec: 30, spawnSearch: 30, respawnSec: 300, speedMult: 0.6 } as const;
/** Story beats kept for the post-match summary. */
export const MOMENTS = { max: 40 } as const;
/** The crown: worn by the clear leader (army and buildings value) in games of 3+ players after a few minutes. */
export const CROWN = { minPlayers: 3, afterSec: 300, lead: 1.2, citadelValue: 400, checkEvery: 20 } as const;

export const EVENTS = {
  flood: {
    earliestSec: 8 * 60,
    latestSec: 13 * 60,
    warnSec: 10,
    /** fords stay closed this long after the water arrives */
    fordClosedSec: 90,
  },
  storm: {
    earliestSec: 5 * 60,
    latestSec: 12 * 60,
    /** dust on the horizon before the front reaches the map */
    warnSec: 12,
    radius: 13,
    /** tiles per second on a map of `refDiagonal`; bigger maps scale it up so the crossing takes the same time */
    speed: 1.5,
    refDiagonal: 136,
    /** the storm never covers tiles this close to a Citadel start */
    citadelSafeRadius: 14,
    /** inside the storm nothing is seen beyond this many tiles */
    sightInStorm: 2,
    /** how far off the map centre line the front travels, as a fraction of map size */
    lateralFraction: 0.22,
  },
};

/** Team tribute: gold sent to an ally travels by caravan and can be intercepted. */
export const TRIBUTE = {
  minGold: 50,
  maxGold: 500,
  /** seconds between tributes from one player */
  cooldownSec: 20,
  /** caravan re-plans its road this often (ticks) */
  repathTicks: 30,
  /** amounts offered on the HUD */
  amounts: [100, 250] as readonly number[],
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
  /** tiles per second per unit "speed" point (infantry speed 4 -> 1.8 tiles/s before armyFootMult) */
  tilesPerSpeedUnit: 0.45,
  /** extra march speed for soldiers on foot and siege (cavalry, settlers and boats keep their base speed): armies felt slow to cross a map */
  armyFootMult: 1.3,
  /** min terrain multiplier so a unit pushed onto bad ground never freezes */
  minMult: 0.3,
  /** unit body radius in tiles, used by separation */
  radius: 0.35,
  /** settled units overlapping closer than this fraction of body width are eased apart (no stacking) */
  /** share of an overlap a marching unit resolves itself when it meets a settled one (the settled unit steps aside for the rest) */
  moverYield: 0.15,
  /** sideways slip (share of the overlap) two marching units take to pass each other */
  slipSide: 0.6,
  settleOverlap: 0.7,
  /** share of the overlap removed per tick between settled units */
  settleRelax: 0.25,
  /** a unit marching in formation never slows below this share of its class pace to arrive together with the rest */
  /** most a straggler hurries to rejoin the army (its path is longer than the group's median by this ratio at most) */
  catchUpMax: 1.4,
};

export const SANDBOX_SPAWN = { settler: 3, infantry: 8, archer: 6, cavalry: 3 } as const;
