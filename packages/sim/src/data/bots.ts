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
}

export const BOT_PROFILES: Record<BotLevel, BotProfile> = {
  easy: { thinkEvery: 25, settlers: 9, minChoppers: 4, veins: 1, barracks: 1, stables: 1, waveBase: 16, waveGrow: 3, abilities: false, towers: 0, flags: 2, advancedUnits: false },
  normal: { thinkEvery: 10, settlers: 14, minChoppers: 5, veins: 3, barracks: 3, stables: 2, waveBase: 8, waveGrow: 3, abilities: true, towers: 1, flags: 6, advancedUnits: true },
  hard: { thinkEvery: 5, settlers: 20, minChoppers: 7, veins: 4, barracks: 4, stables: 3, waveBase: 6, waveGrow: 2, abilities: true, towers: 3, flags: 9, advancedUnits: true },
};
