import type { UnitKind } from "./units";
/** AI difficulty levels. Everything a bot's skill depends on lives here. */
export type BotLevel = "easy" | "normal" | "hard";
export const BOT_LEVELS: readonly BotLevel[] = ["easy", "normal", "hard"];

export interface BotProfile {
  /** it only thinks every N ticks (reaction time) */
  thinkEvery: number;
  settlers: number;
  minChoppers: number;
  /** gold veins worked at once */
  veins: number;
  barracks: number;
  stables: number;
  /** army needed at home before the first attack wave, and extra per wave */
  waveBase: number;
  waveGrow: number;
  /** uses its commander's abilities in fights */
  abilities: boolean;
  /** builds towers near home */
  towers: number;
  /** flags it will plant to widen its borders */
  flags: number;
  /** mixes in the late-game units */
  advancedUnits: boolean;
  /** sends cavalry raids at seen settlers */
  raids: boolean;
  /** reads the seen enemy army and trains its counters */
  counters: boolean;
  /** most Citadels it will stand (1 = never expands) */
  citadels: number;
  /** how many Armoury upgrades it researches (0 = never builds an Armoury) */
  upgrades: number;
}

/** How bots see, remember and react. Bots only ever act on what their team has seen. */
export const BOT_INTEL = {
  /** enemy units seen this long ago are forgotten (buildings are kept until seen gone) */
  memorySec: 90,
  /** seen enemies this close to one of our Citadels count as an attack on our base */
  defendRadius: 16,
  /** soldiers sent per seen attacker, plus `defendExtra` */
  defendPerThreat: 1.5,
  defendExtra: 2,
  /** a wave that has lost this share of its men, and is outnumbered where it stands, falls back */
  retreatLoss: 0.5,
  /** how far around a wave's centre seen enemies are counted when it weighs a fight */
  fightRadius: 10,
  /** cavalry raid: size, and it turns back when seen defenders are this many times its number */
  raidSize: 4,
  raidFlee: 2,
  /** spare soldiers sent to take an unheld capture point no further than this from home */
  captureSquad: 3,
  captureRange: 45,
  /** counter-building: share of a seen enemy kind that makes the bot lean on its counter */
  counterShare: 0.3,
  /** expands (builds another Citadel by fresh gold) once the gold left near its Citadels drops under this */
  expandBelowGold: 1500,
  /** how far from a vein the new Citadel may stand */
  expandNear: 6,
  /** scouting search grid (tiles): the scout visits the nearest unexplored grid point; start slots are never used */
  searchGrid: 10,
  /** the search skips ground this close to its own Citadel (already known) */
  searchSkipHome: 18,
  /** how strongly the scout prefers spots far from home over spots near itself (0 = nearest first) */
  searchOutward: 0.7,
  /** armies must cross water when at least this share of the map's land cannot be walked to from home */
  navalLandShare: 0.25,
  /** upgrades in the order bots research them, and the gold and wood they keep back for soldiers */
  upgradeOrder: ["mail", "fletching", "wheelbarrows", "stables"] as readonly string[],
  upgradeReserveGold: 150,
  upgradeReserveWood: 100,
  /** with Knight's Stables, one stable rider in this many is a knight */
  knightEvery: 3,
  /** with mounted archers to hand (Baybars), this share of riders shoot: one in every N */
  horseArcherEvery: 3,
  /** siege engines kept at once (a doctrine may change it) */
  siegeMax: 3,
  /** a gun battery is only raised when one of our buildings stands within the battery's range plus this of a seen enemy building */
  batteryReach: 6,
  /** a camp (Umar Mukhtar) is planted within this many tiles of the spot it is meant for */
  campSearch: 6,
  /** Alp Arslan moves a Citadel (Great Migration) once the gold within 14 tiles of it drops under this, to a vein with at least
   *  `migrateFreshGold` left no further than `migrateRange` tiles */
  migrateBelowGold: 400,
  migrateFreshGold: 900,
  migrateRange: 70,
} as const;

export const BOT_PROFILES: Record<BotLevel, BotProfile> = {
  easy: { thinkEvery: 25, settlers: 9, minChoppers: 4, veins: 1, barracks: 1, stables: 1, waveBase: 16, waveGrow: 3, abilities: false, towers: 0, flags: 2, advancedUnits: false, raids: false, counters: false, citadels: 1, upgrades: 0 },
  normal: { thinkEvery: 10, settlers: 14, minChoppers: 5, veins: 3, barracks: 3, stables: 2, waveBase: 8, waveGrow: 3, abilities: true, towers: 1, flags: 6, advancedUnits: true, raids: true, counters: true, citadels: 2, upgrades: 2 },
  hard: { thinkEvery: 5, settlers: 20, minChoppers: 7, veins: 4, barracks: 4, stables: 3, waveBase: 6, waveGrow: 2, abilities: true, towers: 3, flags: 9, advancedUnits: true, raids: true, counters: true, citadels: 3, upgrades: 4 },
};

/** When bots cast leader powers (bots/powers.ts). */
export const BOT_POWERS = {
  /** a unit or building below this share of its health counts as hurt */
  hurtShare: 0.6,
  /** Rally the Army once this many soldiers are hurt */
  rallyHurt: 6,
  /** rider powers need at least this many riders */
  ridersMin: 3,
  /** an enemy this close to a unit means a fight is on */
  engageRange: 9,
  /** Vanish when at least this many seen enemies are on one of our units and they outnumber ours there */
  outnumbered: 6,
  /** Embassy: seen enemies this close to home, at least this many of them inside the power's radius */
  homeRadius: 14,
  embassyMin: 5,
  /** Janissary Levy: cast once this many seen enemies are near home or near our army */
  levyThreat: 3,
  /** Firestorm: at least this many seen enemies inside the blaze, and no more than this share of ours */
  firestormMin: 4,
  firestormOwnShare: 0.34,
};

/** How a bot plays each leader's doctrine (B3: added leader by leader). */
export const LEADER_BOT: Partial<Record<string, {
  /** the barracks waits while riders are under this share of the army, so gold goes to the stable and Citadel */
  riderShare?: number;
  /** wells raised near home (Salahuddin) */
  wells?: number;
  /** siege engines kept at once, instead of BOT_INTEL.siegeMax */
  siegeMax?: number;
  /** the siege engine its workshops train (default: the first the doctrine allows) */
  siege?: UnitKind;
  /** one barracks soldier in this many is the doctrine's own (Suleiman's Janissaries) */
  ownFootEvery?: number;
  ownFoot?: UnitKind;
  /** gun batteries raised at the front, toward the enemy it knows of */
  batteries?: number;
  /** markets raised near home, and caravans kept (Harun) */
  markets?: number;
  traders?: number;
  /** hires soldiers at once (premium gold) when this many seen enemies stand near home */
  hireThreat?: number;
}>> = {
  baybars: { riderShare: 0.6 },
  salahuddin: { wells: 2, siegeMax: 5 },
  suleiman: { siege: "bombard", siegeMax: 2, ownFootEvery: 2, ownFoot: "janissary", batteries: 1 },
  umarMukhtar: { ownFootEvery: 2, ownFoot: "rifleman" },
  alpArslan: { riderShare: 0.5 },
  harun: { markets: 1, traders: 2, hireThreat: 2 },
};
