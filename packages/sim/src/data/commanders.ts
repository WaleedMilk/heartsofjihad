import { AGENT_NAME } from "./secrets";
import { UNITS, type UnitDef, type UnitKind } from "./units";

export type CommanderId =
  | "salahuddin" | "baybars" | "alpArslan" | "suleiman" | "umarMukhtar" | "harun"
  /** easter eggs, unlocked with cheat codes (see data/secrets.ts) */
  | "agent" | "ahmadRaza";

export type AbilityId = "gallop" | "fortify" | "purse" | "feignedRetreat" | "lionsLeap" | "desertGhost" | "missileStrike" | "laserBeam";
/** what the ability needs: nothing, an enemy unit, a friendly unit, a friendly building, or a ground point */
export type AbilityTarget = "self" | "enemy" | "ally" | "building" | "ground";

export interface AbilityDef {
  id: AbilityId;
  name: string;
  blurb: string;
  target: AbilityTarget;
  cooldownSec: number;
  /** cast range in tiles (0 for self) */
  range: number;
}

export interface CommanderDef {
  id: CommanderId;
  /** the name in Arabic script: the only portrait a commander gets (a calligraphy emblem) */
  arabic: string;
  name: string;
  /** sprite / pathing class: commanders are always on foot (infantry or archer), so none outruns an army */
  body: UnitKind;
  title: string;
  /** stat overrides on top of the body kind */
  hp: number;
  dps: number;
  range: number;
  speed: number;
  /** damage multiplier vs buildings */
  vsBuildings?: number;
  ability: AbilityDef;
  passive: string;
}

export const COMMANDERS: Record<CommanderId, CommanderDef> = {
  salahuddin: {
    id: "salahuddin", arabic: "صلاح الدين", name: "Salahuddin al-Ayyubi", title: "Sultan of Egypt and Syria", body: "infantry",
    hp: 280, dps: 20, range: 1, speed: 5,
    ability: { id: "gallop", name: "Forced March", blurb: "Surge forward at +60% speed for 4 s.", target: "self", cooldownSec: 25, range: 0 },
    passive: "Allies within 4 tiles take 10% less damage.",
  },
  suleiman: {
    id: "suleiman", arabic: "سليمان", name: "Suleiman the Magnificent", title: "Padishah of the Ottomans", body: "infantry",
    hp: 420, dps: 18, range: 1, speed: 3, vsBuildings: 2,
    ability: { id: "fortify", name: "Fortify", blurb: "One friendly building takes 33% less damage for 12 s.", target: "building", cooldownSec: 30, range: 9 },
    passive: "Your buildings are 15% sturdier while he lives.",
  },
  harun: {
    id: "harun", arabic: "هارون الرشيد", name: "Harun al-Rashid", title: "Caliph of Baghdad", body: "infantry",
    hp: 320, dps: 20, range: 1, speed: 4.5,
    ability: { id: "purse", name: "Purse of Baghdad", blurb: "Pay 1.5x its price to buy a badly hurt enemy unit.", target: "enemy", cooldownSec: 35, range: 3 },
    passive: "Gold mines yield 10% more.",
  },
  baybars: {
    id: "baybars", arabic: "بيبرس", name: "Baybars", title: "Sultan of the Mamluks", body: "infantry",
    hp: 270, dps: 19, range: 1, speed: 5.5,
    ability: { id: "feignedRetreat", name: "Feigned Retreat", blurb: "Dash back 5 tiles, then deal double damage for 3 s.", target: "self", cooldownSec: 25, range: 0 },
    passive: "Moves 40% faster on roads.",
  },
  alpArslan: {
    id: "alpArslan", arabic: "ألب أرسلان", name: "Alp Arslan", title: "Sultan of the Great Seljuks", body: "archer",
    hp: 276, dps: 13, range: 6, speed: 5.5,
    ability: { id: "lionsLeap", name: "Lion's Leap", blurb: "Leap up to 6 tiles and stun enemies where you land for 1.5 s.", target: "ground", cooldownSec: 28, range: 6 },
    passive: "Sturdier than other commanders (+15% health).",
  },
  umarMukhtar: {
    id: "umarMukhtar", arabic: "عمر المختار", name: "Umar Mukhtar", title: "Lion of the Desert", body: "archer",
    hp: 160, dps: 16, range: 9, speed: 4.5,
    ability: { id: "desertGhost", name: "Desert Ghost", blurb: "Vanish for 8 s. Your first shot from hiding hits 50% harder.", target: "self", cooldownSec: 30, range: 0 },
    passive: "Moves 20% faster over dunes.",
  },
  agent: {
    id: "agent", arabic: "\u{1F576}", name: AGENT_NAME, title: "Classified", body: "infantry",
    hp: 12, dps: 3, range: 1, speed: 5,
    ability: { id: "missileStrike", name: "Missile Strike", blurb: "Call in a missile from off the map onto a tile within 18 tiles of him: everything within 5 tiles of it is annihilated and the trees burn. Too short a leash to reach a faraway base.", target: "ground", cooldownSec: 45, range: 18 },
    passive: "Your settlers dig double gold. Your units will not fight: they run from any enemy they see. Dies to one or two arrows.",
  },
  ahmadRaza: {
    id: "ahmadRaza", arabic: "\u0623\u062d\u0645\u062f \u0631\u0636\u0627 \u062e\u0627\u0646", name: "Ahmad Raza Khan", title: "The Grey", body: "infantry",
    hp: 280, dps: 9, range: 1, speed: 4.5,
    ability: { id: "laserBeam", name: "Laser Beam", blurb: "Fire a laser from the staff: everything in a long line takes heavy damage.", target: "ground", cooldownSec: 25, range: 22 },
    passive: "A force field blocks every arrow fired at him and the allies within 3 tiles.",
  },
};

/** The six leaders everyone can pick (and that AI seats draw from). */
export const COMMANDER_IDS: readonly CommanderId[] = ["salahuddin", "baybars", "alpArslan", "suleiman", "umarMukhtar", "harun"];
/** Index order used in snapshots: the public six, then the unlockable easter eggs. */
export const ALL_COMMANDER_IDS: readonly CommanderId[] = [...COMMANDER_IDS, "agent", "ahmadRaza"];
/** Commander for a 1-based snapshot index (0 = none). */
export const commanderIdOf = (idx: number): CommanderId | undefined => ALL_COMMANDER_IDS[idx - 1];

/** Escort behaviour: units assigned to a commander stay within `near` tiles of them, forming up `ring` tiles behind */
export const FOLLOW = { near: 3.2, ring: 2.4 };

/** Effect numbers for abilities and passives. */
export const HERO_FX = {
  gallop: { sec: 4, speedMult: 1.6 },
  /** a slowed unit (slowT > 0) moves at this share of its speed */
  slow: { speedMult: 0.5 },
  fortify: { sec: 12, damageMult: 1 / 1.5 },
  purse: { hpFraction: 0.6, priceMult: 1.5 },
  feigned: { dashTiles: 5, boostSec: 3, mult: 2 },
  leap: { stunSec: 1.5, radius: 2 },
  ghost: { sec: 8, firstShotMult: 1.5, firstShotSec: 2 },
  aura: { radius: 4, damageMult: 0.95 },
  buildingDamageMult: 1 / 1.15,
  mineMult: 1.1,
  baybarsRoadMult: 1.4,
  umarDunesMult: 1.2,
  missile: { delaySec: 1.6, radius: 5, unitDamage: 600, buildingDamage: 800 },
  agentMineMult: 2,
  /** units within this many tiles of an enemy they can see run away (the Agent's army) */
  coward: { seeRadius: 11, fleeTiles: 9 },
  laser: { length: 16, halfWidth: 1, unitDamage: 170, buildingDamage: 300 },
  shield: { radius: 3 },
};

/** The stat block a unit fights with: its kind, or its commander's overrides. */
export function unitDef(u: { kind: UnitKind; hero: CommanderId | "" }): UnitDef {
  const base = UNITS[u.kind];
  if (!u.hero) return base;
  const c = COMMANDERS[u.hero];
  return { ...base, hp: c.hp, dps: c.dps, range: c.range, speed: c.speed };
}
