import { T } from "../data/terrain";
import type { GameMap } from "../mapgen/types";
import { MapBuilder, pickStarts } from "./builder";

const SIZE = 96;
const pi = Math.PI;

/** Hattin: dry scrub and dune hills around a precious central lake. Four starts, 2-4 players. */
export function hattin(seed: number, players: number): GameMap {
  const b = new MapBuilder(SIZE, T.STEPPE, seed, 4);
  b.scatter(T.DUNES, (c) => c === T.STEPPE, 0.46, 0.08, 1);
  b.scatter(T.FOREST, (c) => c === T.STEPPE || c === T.DUNES, 0.68, 0.22, 2);
  b.plateau(31, 11, 8, 4, [pi / 2, 0], 3); // the Horns: two long ridges either side of the lake...
  b.plateau(11, 33, 4, 8, [-pi / 2, 0], 4);
  b.plateau(22, 27, 3, 3, [pi], 6); // ...and a small knoll with a single ramp between the bases
  b.disc(48, 48, 6, T.WATER);
  b.disc(48, 48, 8, T.STEPPE); // shore
  b.disc(48, 48, 6, T.WATER);
  b.start(14, 14);
  b.clear(14, 14, 7);
  b.goldAt(7, 21);
  b.goldAt(21, 7);
  b.goldAt(36, 36);
  b.blob(23, 24, 4, 3, T.FOREST, 0.2, 5);
  b.blob(8, 8, 3, 3, T.FOREST, 0.2, 6);
  b.point("oasis", 40, 40);
  b.point("mosque", 30, 28);
  b.point("ruins", 27, 45);
  b.point("ruinTower", 31, 12, false);
  return pickStarts(b.build(), players);
}

/** Alamut: two cliff-ringed mountain fortresses each with a single ramp, a winding rocky valley between. 2 players. */
export function alamut(seed: number, players: number): GameMap {
  const b = new MapBuilder(SIZE, T.STEPPE, seed, 2);
  b.scatter(T.DUNES, (c) => c === T.STEPPE, 0.58, 0.09, 1);
  b.scatter(T.FOREST, (c) => c === T.STEPPE, 0.6, 0.2, 2);
  b.plateau(48, 14, 15, 9, [pi / 2], 3);
  b.start(48, 12);
  b.clear(48, 12, 3, T.HILL);
  b.goldAt(40, 8);
  b.goldAt(57, 9);
  b.blob(38, 26, 4, 3, T.FOREST, 0.2, 5);
  b.blob(60, 28, 4, 3, T.FOREST, 0.2, 6);
  // rock ridges funnel the valley into two lanes
  b.path([[8, 44], [30, 44]], 5, T.ROCK);
  b.path([[60, 36], [80, 40]], 5, T.ROCK);
  b.blob(48, 46, 7, 4, T.ROCK, 0.25, 7);
  b.goldAt(28, 32);
  b.point("mosque", 30, 36);
  b.point("oasis", 66, 30);
  b.point("ruins", 22, 24);
  b.point("ruinTower", 48, 14, false);
  return pickStarts(b.build(), players);
}

/** Granada / Alhambra: olive-grove terraces, plateau palaces and a central hill fort. Four starts, 2-4 players. */
export function granada(seed: number, players: number): GameMap {
  const b = new MapBuilder(SIZE, T.STEPPE, seed, 4);
  b.scatter(T.FOREST, (c) => c === T.STEPPE, 0.5, 0.17, 1);
  b.plateau(48, 48, 9, 9, [pi / 4], 2);
  b.plateau(30, 13, 7, 4, [pi / 2], 3); // the palace: two joined terraces form an L
  b.plateau(36, 19, 3, 5, [pi], 5);
  b.plateau(12, 32, 4, 7, [0, -pi / 2], 4);
  b.start(14, 14);
  b.clear(14, 14, 7);
  b.goldAt(8, 22);
  b.goldAt(22, 8);
  b.goldAt(36, 34);
  b.blob(24, 22, 5, 4, T.FOREST, 0.2, 5);
  b.point("mosque", 48, 48, false);
  b.point("ruinTower", 30, 14, false);
  b.point("oasis", 43, 29);
  b.point("ruins", 24, 40);
  return pickStarts(b.build(), players);
}

/** Baghdad: the Round City ringed by a wall with four gates, the Tigris cutting through it; built for burning bridges. 2 players. */
export function baghdad(seed: number, players: number): GameMap {
  const b = new MapBuilder(SIZE, T.STEPPE, seed, 2);
  b.scatter(T.DUNES, (c) => c === T.STEPPE, 0.56, 0.08, 1);
  b.scatter(T.FOREST, (c) => c === T.STEPPE, 0.62, 0.2, 2);
  b.ring(48, 48, 12.5, 15.5, T.ROCK, [0, pi / 2, pi, -pi / 2], 2.8);
  b.plateau(57, 57, 2.5, 2.5, [5 * pi / 4], 8); // four bastions on the wall's corners, each climbable from inside
  b.plateau(39, 57, 2.5, 2.5, [-pi / 4], 9);
  b.path([[0, 36], [18, 38], [32, 44], [48, 48]], 5, T.WATER);
  b.disc(12, 37, 3, T.FORD);
  b.disc(30, 43, 3, T.FORD);
  b.start(16, 14);
  b.clear(16, 14, 7);
  b.goldAt(8, 24);
  b.goldAt(24, 7);
  b.goldAt(40, 30);
  b.blob(27, 22, 5, 4, T.FOREST, 0.2, 5);
  b.blob(8, 8, 3, 3, T.FOREST, 0.2, 6);
  b.point("mosque", 42, 42);
  b.point("ruins", 20, 32);
  b.point("ruinTower", 38, 22);
  b.point("oasis", 60, 24);
  return pickStarts(b.build(), players);
}

/** Cairo: dunes, palm oases and the Great Pyramid in the middle, a neutral fortress worth fighting over. 2-4 players. */
export function cairo(seed: number, players: number): GameMap {
  const b = new MapBuilder(SIZE, T.DUNES, seed, 4);
  b.scatter(T.STEPPE, (c) => c === T.DUNES, 0.6, 0.07, 1);
  b.scatter(T.FOREST, (c) => c === T.STEPPE, 0.7, 0.22, 2);
  b.plateau(30, 14, 5, 4, [pi / 2], 3);
  b.start(14, 14);
  b.clear(14, 14, 7);
  b.goldAt(7, 21);
  b.goldAt(21, 7);
  b.goldAt(38, 38);
  b.blob(22, 24, 4, 3, T.FOREST, 0.2, 5);
  b.blob(8, 8, 3, 3, T.FOREST, 0.2, 6);
  b.point("oasis", 28, 36);
  b.point("mosque", 36, 26);
  b.point("ruins", 24, 44);
  b.point("ruinTower", 30, 14, false);
  // the Great Pyramid: a 4x4 block of cliff with a clear apron, one shared fortress at the centre
  b.disc(48, 48, 9, T.STEPPE, 0.1);
  b.plateau(48, 48, 6, 6, [0, pi / 2, pi, -pi / 2], 10); // the pyramid stands on a raised platform with four stairways
  b.rect(46, 46, 49, 49, T.ROCK);
  b.pointOnce("pyramid", 47, 47);
  return pickStarts(b.build(), players);
}

/** Constantinople: ruined Byzantine quarters on both shores of a wide strait. Land units cannot cross; docks and boats can. 2 players. */
export function constantinople(seed: number, players: number): GameMap {
  const b = new MapBuilder(SIZE, T.STEPPE, seed, 2);
  b.scatter(T.DUNES, (c) => c === T.STEPPE, 0.6, 0.08, 1);
  b.scatter(T.FOREST, (c) => c === T.STEPPE, 0.64, 0.2, 2);
  b.plateau(24, 12, 6, 5, [pi / 2], 3);
  b.path([[42, 0], [50, 18], [44, 34], [48, 47]], 8, T.WATER);
  b.start(18, 42);
  b.clear(18, 42, 7);
  b.goldAt(10, 30);
  b.goldAt(28, 34);
  b.goldAt(30, 58);
  b.blob(28, 48, 5, 4, T.FOREST, 0.2, 5);
  b.blob(8, 52, 3, 4, T.FOREST, 0.2, 6);
  b.blob(47, 26, 1.8, 1.8, T.STEPPE, 0.1, 7); // an islet mid-strait with open water on both sides: only boats reach its loot
  b.point("ruins", 47, 26, false);
  b.point("ruins", 34, 24);
  b.point("ruins", 12, 70);
  b.point("mosque", 30, 40);
  b.point("ruinTower", 24, 12, false);
  b.point("oasis", 36, 8);
  return pickStarts(b.build(), players);
}
