/** Borders and flags: every number here is tunable. */
export const TERRITORY = {
  /** the Citadel claims this many tiles around itself automatically */
  citadelRadius: 13,
  /** each finished flag claims this many tiles around itself */
  flagRadius: 7,
  /** each finished camp (Umar Mukhtar, in place of flags) claims this many tiles around itself */
  campRadius: 6,
  /** a new flag must stand at least this far from every Citadel and flag of its owner */
  flagSpacing: 4,
  /** a new Citadel must stand at least this far (centre to centre) from its owner's other Citadels */
  citadelSpacing: 18,
  /** buildings left outside their owner's borders (a flag or Citadel fell) crumble over this many seconds unless the ground is retaken */
  outsideDecaySec: 120,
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

/** Alp Arslan's moving Citadels: seconds to pack one into a yurt train, and to unpack it where it settles */
export const NOMAD = { packSec: 25, unpackSec: 25 };

/** Umar Mukhtar's camps: enemies only see one from this close (tiles from one of their units or buildings) */
export const CAMP = { revealDist: 4 };
