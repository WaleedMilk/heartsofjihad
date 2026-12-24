import { BUILDINGS, type BuildingKind } from "./buildings";
import type { CommanderId } from "./commanders";
import { T, type Terrain } from "./terrain";
import { UNITS, type UnitKind } from "./units";

/**
 * Leader doctrines (1.5 Milestone B, kits signed off by the owner on 2026-12-03; see docs/GDD.md).
 * A leader is the commander a player picked: his hero unit fights on the field (data/commanders.ts) and his doctrine,
 * below, changes what the whole army may build and train and gives two map-wide powers. Players with no leader (the
 * tutorial, `hero=none`) and the easter-egg commanders use the full shared roster and have no powers.
 * Numbers are starting values, tuned in the B4 balance pass.
 */

export type PowerId =
  | "firestorm" | "rally"
  | "mamlukCharge" | "remount"
  | "greatMigration" | "steppeRiders"
  | "kanuniOrder" | "janissaryLevy"
  | "vanish" | "supplyCache"
  | "caravanserai" | "embassy";

/** what a power is aimed at: nothing (army-wide), a ground point, or one of your own buildings */
export type PowerTarget = "none" | "ground" | "building";

export interface PowerDef {
  id: PowerId;
  name: string;
  blurb: string;
  target: PowerTarget;
  cooldownSec: number;
  /** effect radius in tiles for ground powers (0 otherwise) */
  radius: number;
}

export const POWERS: Record<PowerId, PowerDef> = {
  firestorm: { id: "firestorm", name: "Firestorm", blurb: "Set an area ablaze, even open ground. With Fire off it still burns, but never spreads to trees.", target: "ground", cooldownSec: 180, radius: 2.5 },
  rally: { id: "rally", name: "Rally the Army", blurb: "Every one of your units heals 30% over 10 s.", target: "none", cooldownSec: 180, radius: 0 },
  mamlukCharge: { id: "mamlukCharge", name: "Mamluk Charge", blurb: "Your riders gain +50% speed and charge damage for 8 s.", target: "none", cooldownSec: 150, radius: 0 },
  remount: { id: "remount", name: "Remount", blurb: "Your riders heal 40% at once.", target: "none", cooldownSec: 180, radius: 0 },
  greatMigration: { id: "greatMigration", name: "Great Migration", blurb: "One Citadel packs and moves with no packing time and takes no damage on the move.", target: "building", cooldownSec: 240, radius: 0 },
  steppeRiders: { id: "steppeRiders", name: "Steppe Riders", blurb: "Four horse archers ride in at one of your Citadels.", target: "building", cooldownSec: 210, radius: 0 },
  kanuniOrder: { id: "kanuniOrder", name: "Kanuni Order", blurb: "Your buildings repair 25% and train 30% faster for 20 s.", target: "none", cooldownSec: 180, radius: 0 },
  janissaryLevy: { id: "janissaryLevy", name: "Janissary Levy", blurb: "Four Janissaries join at once at a barracks.", target: "building", cooldownSec: 210, radius: 0 },
  vanish: { id: "vanish", name: "Vanish", blurb: "All your units become invisible for 15 s.", target: "none", cooldownSec: 180, radius: 0 },
  supplyCache: { id: "supplyCache", name: "Supply Cache", blurb: "Place a finished camp anywhere you have explored.", target: "ground", cooldownSec: 150, radius: 0 },
  caravanserai: { id: "caravanserai", name: "Caravanserai", blurb: "Your caravans move twice as fast and earn double for 30 s.", target: "none", cooldownSec: 180, radius: 0 },
  embassy: { id: "embassy", name: "Embassy", blurb: "Enemy units in an area stop attacking for 10 s.", target: "ground", cooldownSec: 180, radius: 5 },
};

/** Numbers and switches a doctrine changes. Absent = the shared rule. */
export interface LeaderRules {
  /** units this leader trains without the Armoury upgrade everyone else needs (Baybars's Mamluk knights) */
  freeUnits?: readonly UnitKind[];
  /** road wood cost per tile, as a share of the normal cost */
  roadCostMult?: number;
  /** settlers lay a road tile from this many tiles away (the shared rule is 1.2) */
  roadReach?: number;
  /** his archer towers' health and arrow damage, as a share of normal */
  towerMult?: number;
  /** fire damage his units take (burning ground, catching fire, burning bridges, Firestorm), as a share of normal */
  fireTakenMult?: number;
  /** gold price of his soldiers (not settlers), as a share of normal */
  goldCostMult?: number;
  /** speed of his soldiers (not settlers or his commander), as a share of normal */
  armySpeedMult?: number;
  /** his riders build up no charge */
  noCharge?: boolean;
  /** ground that hides his units as forest hides everyone's (seen only from close), and where they lie in ambush */
  hiddenIn?: readonly Terrain[];
  /** health of his Citadels, as a share of normal */
  citadelHpMult?: number;
  /** his Citadels pack into yurt trains and settle again on any free ground (Alp Arslan, data/territory.ts NOMAD) */
  mobileCitadels?: boolean;
  /** his miners dig at this share of the normal rate */
  mineMult?: number;
  /** his barracks, stables and Citadels train this much slower (a multiplier on training time) */
  trainTimeMult?: number;
  /** Hire: a soldier appears at once for this share of its usual gold (Harun) */
  hireGoldMult?: number;
}

export interface LeaderDef {
  /** one line for the lobby and the codex: the doctrine in plain words */
  doctrine: string;
  /** what the doctrine costs: shared units and buildings this leader's army cannot use */
  noUnits: readonly UnitKind[];
  noBuildings: readonly BuildingKind[];
  /** leader-only buildings, and extra units a building trains for this leader (on top of the shared list) */
  buildings: readonly BuildingKind[];
  trains: Partial<Record<BuildingKind, readonly UnitKind[]>>;
  powers: readonly [PowerId, PowerId];
  rules?: LeaderRules;
}

export const LEADERS: Partial<Record<CommanderId, LeaderDef>> = {
  salahuddin: {
    doctrine: "Fire as a weapon: naphtha throwers in place of mangonels, troops that shrug off flames, wells that put fires out (field hospitals when Fire is off).",
    noUnits: ["mangonel"], noBuildings: [], buildings: ["well"], trains: { workshop: ["naphtha"] },
    powers: ["firestorm", "rally"],
    rules: { fireTakenMult: 0.9 },
  },
  baybars: {
    doctrine: "Mamluk cavalry: riders and mounted archers from the Citadel, knights without the Armoury, cheap fast roads; no shield soldiers and weaker towers.",
    noUnits: ["shieldman"], noBuildings: [], buildings: [],
    trains: { citadel: ["cavalry", "knight", "horseArcher"], stable: ["horseArcher"] },
    powers: ["mamlukCharge", "remount"],
    rules: { freeUnits: ["knight"], roadCostMult: 0.5, roadReach: 2.5, towerMult: 0.75, goldCostMult: 0.8 },
  },
  alpArslan: {
    doctrine: "Steppe horde: Citadels pack into yurt trains and settle on any free ground, horse archers from the stable; no palisades or archer towers.",
    noUnits: [], noBuildings: ["palisade", "archerTower"], buildings: [], trains: { stable: ["horseArcher"] },
    powers: ["greatMigration", "steppeRiders"],
    rules: { mobileCitadels: true },
  },
  suleiman: {
    doctrine: "Gunpowder empire: gun batteries shell buildings for gold, Janissary musketeers and bombards; a slower, pricier army whose riders do not charge.",
    noUnits: [], noBuildings: [], buildings: ["battery"], trains: { barracks: ["janissary"], workshop: ["bombard"] },
    powers: ["kanuniOrder", "janissaryLevy"],
    rules: { goldCostMult: 1.15, armySpeedMult: 0.9, noCharge: true },
  },
  umarMukhtar: {
    doctrine: "Desert guerrilla: cheap hidden camps in place of flags, placed anywhere; riflemen; units hidden in forest and dunes; no workshop and weaker Citadels.",
    noUnits: [], noBuildings: ["workshop", "flag"], buildings: ["camp"], trains: { barracks: ["rifleman"] },
    powers: ["vanish", "supplyCache"],
    rules: { hiddenIn: [T.DUNES], citadelHpMult: 0.7 },
  },
  harun: {
    doctrine: "Trade empire: markets send caravans between his Citadels and held ruins for gold, soldiers can be hired at once for a premium; miners dig at half rate and normal training is slower.",
    noUnits: [], noBuildings: [], buildings: ["market"], trains: { market: ["trader"] },
    powers: ["caravanserai", "embassy"],
    rules: { mineMult: 1, trainTimeMult: 1, hireGoldMult: 1.0 },
  },
};

/** The doctrine of a commander, or undefined for no leader (full shared roster, no powers). */
export const leaderOf = (c: CommanderId | null | undefined): LeaderDef | undefined => (c ? LEADERS[c] : undefined);

/** Units a building trains for this leader: the shared list minus what he gave up, plus his own. */
export function trainsAt(c: CommanderId | null | undefined, kind: BuildingKind): UnitKind[] {
  const l = leaderOf(c);
  const shared = BUILDINGS[kind].trains.filter((u) => !l?.noUnits.includes(u));
  return [...shared, ...(l?.trains[kind] ?? []).filter((u) => !shared.includes(u))];
}

/** Whether this leader's army may raise this kind of building at all. */
export function mayUseBuilding(c: CommanderId | null | undefined, kind: BuildingKind): boolean {
  const l = leaderOf(c);
  if (!l) return BUILDINGS[kind].buildable;
  if (l.noBuildings.includes(kind)) return false;
  return BUILDINGS[kind].buildable || l.buildings.includes(kind);
}

/** Effect numbers for the leader powers (starting values). */
export const POWER_FX = {
  /** the blaze burns this long; everyone inside takes `dps` and catches fire (his own troops at his fire rate) */
  firestorm: { sec: 6, dps: 6 },
  rally: { sec: 10, healFraction: 0.3 },
  mamlukCharge: { sec: 8, speedMult: 1.5, chargeMult: 1.5 },
  remount: { healFraction: 0.4 },
  kanuniOrder: { sec: 20, repairFraction: 0.25, trainMult: 1.3 },
  janissaryLevy: { count: 4 },
  vanish: { sec: 15 },
  /** the yurt train packs and unpacks at once and takes no damage for this long (or until it settles) */
  greatMigration: { safeSec: 60 },
  caravanserai: { sec: 30, speedMult: 2, incomeMult: 2 },
  steppeRiders: { count: 4 },
  embassy: { sec: 10 },
  /** both powers start this share of their cooldown away, so neither is up in the opening minute */
  firstReadyShare: 0.5,
};

/** Opening cooldowns for a leader's two powers (empty with no leader). */
export function powerStart(c: CommanderId | null | undefined): number[] {
  const l = leaderOf(c);
  return l ? l.powers.map((p) => POWERS[p].cooldownSec * POWER_FX.firstReadyShare) : [];
}

/** A doctrine number, or the shared default when the leader does not change it. */
export function ruleOf<K extends keyof LeaderRules>(c: CommanderId | null | undefined, key: K, fallback: NonNullable<LeaderRules[K]>): NonNullable<LeaderRules[K]> {
  return (leaderOf(c)?.rules?.[key] ?? fallback) as NonNullable<LeaderRules[K]>;
}

/** What a unit costs this leader's army (Suleiman pays more gold for soldiers). */
export function unitCost(c: CommanderId | null | undefined, kind: UnitKind): { gold: number; wood: number } {
  const d = UNITS[kind];
  const mult = kind === "settler" ? 1 : ruleOf(c, "goldCostMult", 1);
  return { gold: Math.round(d.costGold * mult), wood: d.costWood };
}

/** Full health of a building in this leader's army (Baybars's weaker towers, Umar Mukhtar's weaker Citadels). */
export function buildingMaxHp(c: CommanderId | null | undefined, kind: BuildingKind): number {
  const hp = BUILDINGS[kind].hp;
  if (kind === "archerTower") return hp * ruleOf(c, "towerMult", 1);
  if (kind === "citadel") return hp * ruleOf(c, "citadelHpMult", 1);
  return hp;
}

/** Harun's caravans: a stop pays `goldPerTile` for the straight-line distance walked since the last stop; routes run between his Citadels, Markets and held points. */
export const TRADE = { goldPerTile: 1, maxTraders: 6, arriveRange: 2.6, repathTicks: 30 };
