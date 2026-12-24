import { MAPGEN, T } from "../data/terrain";
import type { GameMap } from "../mapgen/types";
import { MapBuilder, pickStarts } from "./builder";

/**
 * Hand-made maps. Each is drawn once in player 0's part (the top-left quarter on four-slot maps, the left half on two-slot
 * maps) and copied by the map's symmetry. Every player gets the StarCraft-style base slots from `MapBuilder.base()`:
 * a main pocket with one small vein and one exit, a natural just outside it, and a contested third with a rich vein.
 * Four-slot maps are mirrored left-right and top-bottom: slots 0 top-left, 1 top-right, 2 bottom-right, 3 bottom-left.
 */
const [W4, H4] = MAPGEN.sizes[4]!; // 192 x 120
const [W2, H2] = MAPGEN.sizes[2]!; // 176 x 104
const CX = W4 / 2, CY = H4 / 2;
const pi = Math.PI;

/** Turn every water tile in a box into a ford (a crossing cut straight through a river). */
function fordAcross(b: MapBuilder, x0: number, y0: number, x1: number, y1: number): void {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (b.at(x, y) === T.WATER) b.set(x, y, T.FORD);
}

/** Hattin: dry scrub and dune hills around a precious central lake. Four starts, 2-4 players. */
export function hattin(seed: number, players: number): GameMap {
  const b = new MapBuilder(W4, H4, T.STEPPE, seed, "mirrorXY");
  b.scatter(T.DUNES, (c) => c === T.STEPPE, 0.46, 0.08, 1);
  b.scatter(T.FOREST, (c) => c === T.STEPPE || c === T.DUNES, 0.68, 0.22, 2);
  b.plateau(78, 22, 9, 4, [pi / 2, pi], 3); // the Horns: two long ridges above and below the lake...
  b.plateau(54, 50, 3, 3, [pi], 6); // ...and a small knoll with a single ramp between the bases
  b.blob(CX, CY, 17, 10, T.STEPPE, 0.1, 4); // the shore
  b.blob(CX, CY, 13, 7, T.WATER, 0.15, 4); // the lake
  b.base({ main: [22, 24], natural: [40, 40], third: [62, 16] });
  b.point("oasis", 80, 48);
  b.point("mosque", 66, 36);
  b.point("ruinTower", 78, 21, false);
  return pickStarts(b.build(), players);
}

/** Alamut: two cliff-ringed mountain fortresses each with a single ramp, a rocky valley with two lanes between. 2 players. */
export function alamut(seed: number, players: number): GameMap {
  const b = new MapBuilder(W2, H2, T.STEPPE, seed, "rot180");
  b.scatter(T.DUNES, (c) => c === T.STEPPE, 0.58, 0.09, 1);
  b.scatter(T.FOREST, (c) => c === T.STEPPE, 0.6, 0.2, 2);
  // rock ridges and a central crag funnel the valley into a north and a south lane
  b.path([[58, 0], [70, 24]], 5, T.ROCK);
  b.path([[50, 104], [60, 84]], 5, T.ROCK);
  b.blob(W2 / 2, H2 / 2, 10, 7, T.ROCK, 0.25, 7);
  b.base({ main: [22, 52], natural: [44, 40], third: [52, 76], high: true });
  b.point("mosque", 66, 34);
  b.point("oasis", 74, 62);
  b.point("ruinTower", 84, 30);
  return pickStarts(b.build(), players);
}

/** Granada / Alhambra: olive-grove terraces, plateau palaces and a central hill fort. Four starts, 2-4 players. */
export function granada(seed: number, players: number): GameMap {
  const b = new MapBuilder(W4, H4, T.STEPPE, seed, "mirrorXY");
  b.scatter(T.FOREST, (c) => c === T.STEPPE, 0.5, 0.17, 1);
  b.plateau(CX, CY, 11, 8, [pi / 4], 2); // the hill fort; mirrored, its ramp becomes four diagonal stairways
  b.plateau(70, 34, 7, 4, [pi / 2], 3); // the palace: two joined terraces form an L
  b.plateau(78, 40, 3, 5, [pi], 5);
  b.base({ main: [22, 24], natural: [42, 38], third: [52, 12] });
  b.pointOnce("mosque", CX - 1, CY - 1); // one mosque on the fort, not one per copy
  b.point("ruinTower", 70, 34, false);
  b.point("oasis", 56, 52);
  return pickStarts(b.build(), players);
}

/** Baghdad: the Round City ringed by a wall with four gates, the Tigris cutting through it with a single ford at the centre; built for burning bridges. 2-4 players, two to a bank. */
export function baghdad(seed: number, players: number): GameMap {
  const b = new MapBuilder(W4, H4, T.STEPPE, seed, "mirrorXY");
  b.scatter(T.DUNES, (c) => c === T.STEPPE, 0.56, 0.08, 1);
  b.scatter(T.FOREST, (c) => c === T.STEPPE, 0.62, 0.2, 2);
  // the Tigris runs the whole width of the map...
  b.path([[0, 58], [30, 61], [62, 58], [CX, 60]], 6, T.WATER);
  b.ring(CX, CY, 16, 20, T.ROCK, [0, pi / 2, pi, -pi / 2], 3);
  b.plateau(CX - 13, CY - 13, 2.5, 2.5, [pi / 4], 8); // four bastions on the wall's corners, each climbable from inside
  // ...and there is only one way across on foot: the ford at the very centre, inside the Round City
  fordAcross(b, CX - 3, CY - 8, CX + 2, CY + 7);
  // two to a bank: the mains sit close to the vertical midline so bank-mates are nearer each other than the far bank
  b.base({ main: [58, 18], natural: [36, 32], third: [22, 46], veinSide: -1 });
  b.point("mosque", CX - 7, CY - 9);
  b.point("ruinTower", 80, 30);
  b.point("oasis", 30, 8);
  // no centre prize here: the river is crossed only at the central ford, and a prize clearing could add a second land bridge
  return pickStarts(b.build(), players);
}

/** Cairo: dunes, palm oases and the Great Pyramid in the middle, a neutral fortress worth fighting over. 2-4 players. */
export function cairo(seed: number, players: number): GameMap {
  const b = new MapBuilder(W4, H4, T.DUNES, seed, "mirrorXY");
  b.scatter(T.STEPPE, (c) => c === T.DUNES, 0.6, 0.07, 1);
  b.scatter(T.FOREST, (c) => c === T.STEPPE, 0.7, 0.22, 2);
  b.plateau(72, 18, 5, 4, [pi / 2], 3);
  b.base({ main: [22, 24], natural: [40, 40], third: [54, 14] });
  b.point("oasis", 64, 46);
  b.point("mosque", 78, 34);
  b.point("ruinTower", 72, 18, false);
  // the Great Pyramid: a 4x4 block of cliff with a clear apron, one shared fortress at the centre
  b.disc(CX, CY, 12, T.STEPPE, 0.1);
  b.plateau(CX, CY, 6, 6, [0, pi / 2], 10); // the pyramid stands on a raised platform with four stairways
  b.rect(CX - 2, CY - 2, CX + 1, CY + 1, T.ROCK);
  b.pointOnce("pyramid", CX - 1, CY - 1);
  return pickStarts(b.build(), players);
}

/** Constantinople: ruined Byzantine quarters on both shores of a wide strait. Land units cannot cross; docks and boats can. 2-4 players, two to a shore. */
export function constantinople(seed: number, players: number): GameMap {
  const b = new MapBuilder(W4, H4, T.STEPPE, seed, "mirrorXY");
  b.scatter(T.DUNES, (c) => c === T.STEPPE, 0.6, 0.08, 1);
  b.scatter(T.FOREST, (c) => c === T.STEPPE, 0.64, 0.2, 2);
  b.plateau(30, 8, 6, 4, [pi / 2], 3);
  // the strait runs top to bottom (mirrored, it is one wide winding channel) and opens into a bay at the centre
  b.path([[88, 0], [92, 30], [88, CY]], 12, T.WATER);
  b.disc(CX, CY, 8, T.WATER);
  b.rect(CX - 4, 0, CX - 1, H4 - 1, T.WATER); // no sliver of land where the mirrored halves of the channel meet
  // the mains face the water: the natural sits on the shore, where the dock goes
  b.base({ main: [56, 26], natural: [70, 46], third: [28, 50], veinSide: -1 });
  b.point("ruins", 76, 14); // the monuments stand on the shore of each bank, not out in the strait
  b.point("mosque", 46, 54);
  b.point("ruinTower", 30, 8, false);
  b.point("oasis", 22, 22);
  return pickStarts(b.build(), players);
}
