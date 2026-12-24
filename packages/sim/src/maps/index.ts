import { generateMap } from "../mapgen/generate";
import type { GameMap } from "../mapgen/types";
import type { Sym } from "./frame";
import { merv, raqqa } from "./threeway";
import { alamut, baghdad, cairo, constantinople, granada, hattin } from "./landmarks";

/** A selectable map. Hand-authored maps (Constantinople, Cairo, ...) are added here as they are built. */
export interface MapDef {
  id: string;
  name: string;
  blurb: string;
  minPlayers: number;
  maxPlayers: number;
  build: (seed: number, players: number) => GameMap;
  /** crossing water needs boats, so land connectivity is not required */
  naval?: boolean;
  /** how the map is copied between players (checked by the tests); the generated steppe picks its own by player count */
  sym?: Sym;
}

export const MAPS: readonly MapDef[] = [
  {
    id: "steppe",
    name: "Open Steppe",
    blurb: "Procedurally generated: forests, rivers, plateaus and mountains. Different every seed.",
    minPlayers: 1,
    maxPlayers: 6,
    build: (seed, players) => generateMap(seed, players),
  },
  { id: "hattin", sym: "mirrorXY", name: "Hattin", blurb: "Dry hills and scrub around one precious lake. Fire and ambush country.", minPlayers: 2, maxPlayers: 4, build: hattin },
  { id: "alamut", sym: "rot180", name: "Alamut", blurb: "Two mountain fortresses with single ramps. Cavalry is cramped here.", minPlayers: 2, maxPlayers: 2, build: alamut },
  { id: "granada", sym: "mirrorXY", name: "Granada", blurb: "Olive groves, terraced plateaus and a hill fort in the middle.", minPlayers: 2, maxPlayers: 4, build: granada },
  { id: "cairo", sym: "mirrorXY", name: "Cairo", blurb: "Dunes and palm oases around the Great Pyramid: capture it, garrison it, hold the middle.", minPlayers: 2, maxPlayers: 4, build: cairo },
  { id: "constantinople", sym: "mirrorXY", name: "Constantinople", blurb: "A wide strait splits the city: land armies cannot cross, so build docks and ferry them. Room for two to a shore.", minPlayers: 2, maxPlayers: 4, naval: true, build: constantinople },
  { id: "baghdad", sym: "mirrorXY", name: "Baghdad", blurb: "The Round City on the Tigris: one central ford, four gates and bridges made for burning. Two to a bank.", minPlayers: 2, maxPlayers: 4, build: baghdad },
  { id: "merv", sym: "radial3", name: "Merv", blurb: "Three caravan camps on open Silk Road grass, ridges and groves between them, and a Diwan in the middle. Built for three.", minPlayers: 3, maxPlayers: 3, build: merv },
  { id: "raqqa", sym: "radial3", name: "Raqqa", blurb: "Three rivers meet in the middle and split the land into three green wedges; stronghold hills and narrow fords decide who crosses. Built for three.", minPlayers: 3, maxPlayers: 3, build: raqqa },
];

export const DEFAULT_MAP_ID = "steppe";

export function getMapDef(id: string): MapDef {
  const m = MAPS.find((x) => x.id === id);
  if (!m) throw new Error(`unknown map "${id}"`);
  return m;
}
