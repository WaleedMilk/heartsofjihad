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
  b.goldAt(27, 5);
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
  b.goldAt(52, 28);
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
  b.goldAt(27, 6);
  b.goldAt(36, 34);
  b.blob(24, 22, 5, 4, T.FOREST, 0.2, 5);
  b.point("mosque", 48, 48, false);
  b.point("ruinTower", 30, 14, false);
  b.point("oasis", 43, 29);
  b.point("ruins", 24, 40);
  return pickStarts(b.build(), players);
}

/** The bigger hand-made maps (Baghdad, Constantinople): room for four players, two on each bank. */
const BIG = 120;
/** With 180° symmetry `start()` adds a start and its opposite; reorder so slots 0 and 2 face each other across the water (2 players), and 1 and 3 do too. */
const faceOff = (m: GameMap): GameMap => ({ ...m, starts: [m.starts[0]!, m.starts[2]!, m.starts[1]!, m.starts[3]!] });

/** Baghdad: the Round City ringed by a wall with four gates, the Tigris cutting through it with a single ford at the centre; built for burning bridges. 2-4 players, two to a bank. */
export function baghdad(seed: number, players: number): GameMap {
  const b = new MapBuilder(BIG, T.STEPPE, seed, 2);
  b.scatter(T.DUNES, (c) => c === T.STEPPE, 0.56, 0.08, 1);
  b.scatter(T.FOREST, (c) => c === T.STEPPE, 0.62, 0.2, 2);
  b.ring(60, 60, 15, 18.5, T.ROCK, [0, pi / 2, pi, -pi / 2], 3);
  b.plateau(71, 71, 2.5, 2.5, [5 * pi / 4], 8); // four bastions on the wall's corners, each climbable from inside
  b.plateau(49, 71, 2.5, 2.5, [-pi / 4], 9);
  b.path([[0, 46], [22, 48], [40, 55], [60, 60]], 6, T.WATER); // the Tigris runs the whole width of the map...
  b.disc(60, 60, 3.2, T.FORD); // ...and there is only one way across on foot: the ford at the very centre, inside the Round City
  b.start(20, 16);
  b.clear(20, 16, 7);
  b.start(100, 30);
  b.clear(100, 30, 7);
  b.goldAt(12, 22); // two veins about ten tiles from every base, a third out toward the middle
  b.goldAt(36, 12);
  b.goldAt(44, 34);
  b.goldAt(108, 24);
  b.goldAt(84, 26);
  b.goldAt(80, 42);
  b.blob(27, 22, 4, 3, T.FOREST, 0.2, 5); // and a grove at the same distance, so wood is close too
  b.blob(12, 8, 3, 3, T.FOREST, 0.2, 7);
  b.blob(94, 38, 4, 3, T.FOREST, 0.2, 6);
  b.blob(110, 36, 3, 3, T.FOREST, 0.2, 8);
  b.point("mosque", 51, 51);
  b.point("ruins", 26, 40);
  b.point("ruinTower", 46, 24);
  b.point("oasis", 72, 26);
  // no centre prize here: the river is crossed only at the central ford, and a prize clearing could add a second land bridge
  return pickStarts(faceOff(b.build()), players);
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
  b.goldAt(27, 5);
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

/** Constantinople: ruined Byzantine quarters on both shores of a wide strait. Land units cannot cross; docks and boats can. 2-4 players, two to a shore. */
export function constantinople(seed: number, players: number): GameMap {
  const b = new MapBuilder(BIG, T.STEPPE, seed, 2);
  b.scatter(T.DUNES, (c) => c === T.STEPPE, 0.6, 0.08, 1);
  b.scatter(T.FOREST, (c) => c === T.STEPPE, 0.64, 0.2, 2);
  b.plateau(24, 12, 6, 5, [pi / 2], 3);
  b.path([[52, 0], [62, 22], [54, 42], [59, 58]], 9, T.WATER);
  b.disc(59.5, 59.5, 4.5, T.WATER);
  b.start(32, 46);
  b.clear(32, 46, 7);
  b.start(82, 18);
  b.clear(82, 18, 7);
  b.goldAt(24, 40); // two veins about ten tiles from every base, a third further out
  b.goldAt(28, 62);
  b.goldAt(74, 12);
  b.goldAt(96, 28);
  b.goldAt(36, 76);
  b.blob(24, 52, 4, 3, T.FOREST, 0.2, 5); // and a grove at the same distance, so wood is close too
  b.blob(38, 38, 3, 3, T.FOREST, 0.2, 7);
  b.blob(86, 28, 4, 3, T.FOREST, 0.2, 6);
  b.blob(72, 22, 3, 3, T.FOREST, 0.2, 9);
  b.point("ruins", 47, 16); // the monument now stands on the shore of each bank, not out in the strait
  b.point("ruins", 40, 30);
  b.point("ruins", 14, 84);
  b.point("mosque", 44, 46);
  b.point("ruinTower", 24, 12, false);
  b.point("oasis", 44, 8);
  return pickStarts(faceOff(b.build()), players);
}
