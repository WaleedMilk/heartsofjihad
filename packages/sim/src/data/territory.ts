/** Borders and flags: every number here is tunable. */
export const TERRITORY = {
  /** the Citadel claims this many tiles around itself automatically */
  citadelRadius: 13,
  /** each finished flag claims this many tiles around itself */
  flagRadius: 7,
  /** a new flag must stand at least this far from every Citadel and flag of its owner */
  flagSpacing: 4,
  /** most flags one player may have standing or under construction */
  maxFlags: 14,
  /** unit cap: starts here, grows with owned ground, never exceeds `maxCap` */
  baseCap: 20,
  maxCap: 80,
  /** walkable tiles a lone Citadel already owns before territory adds to the cap */
  baseTiles: 350,
  /** each this many extra owned walkable tiles adds one to the cap */
  tilesPerCap: 20,
  /** units move this much slower while their owner is over the cap */
  overCapSpeed: 0.9,
};
