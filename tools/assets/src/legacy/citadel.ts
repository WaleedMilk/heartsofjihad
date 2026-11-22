import { PAL } from "../palette";
import { arch, dome, line, poly, rect, svgDoc, team } from "../kit";
import type { AssetSpec } from "../spec";

/**
 * Citadel (Qal'a), the player's main base. Slightly angled top-down sandstone fortress:
 * central keep with a small dome, four corner towers with battlements, thick walls,
 * pointed-arch gate at bottom centre. Team colour: tower/keep pennants and an inlaid band above the gate.
 */

/** Crenellated merlons along a tower's top edge (drawn above its top face). */
const merlons = (x: number, y: number): string =>
  rect(x + 1, y - 3, 4, 4, PAL.stone, 0) + rect(x + 11, y - 3, 4, 4, PAL.stone, 0);

/** Corner tower: sandstone top face, shaded front strip, battlements. */
const tower = (x: number, y: number): string =>
  rect(x, y, 16, 16, PAL.sand, 2) +
  rect(x, y + 12, 16, 4, PAL.stoneShade, 1) +
  merlons(x, y);

/** Pole + pennant rising from a tower's top centre (pennant itself is team-coloured, added separately). */
const pole = (cx: number, topY: number): string => line(cx, topY + 16, cx, topY - 8, PAL.wood, 1.5);

/** Pennant polygon, hung from the top of a pole at (cx, topY - 8). */
const pennant = (cx: number, topY: number): Array<[number, number]> => [
  [cx, topY - 8],
  [cx + 8, topY - 6],
  [cx, topY - 3],
];

const towers: Array<[number, number]> = [
  [6, 12],
  [74, 12],
  [6, 62],
  [74, 62],
];

export const citadel: AssetSpec = {
  id: "building_citadel",
  size: 96,
  svg: () => {
    // Pennant anchor points: tower centres (x+8) and keep dome apex.
    const towerPoles = towers.map(([x, y]) => pole(x + 8, y));
    const towerPennants = towers.map(([x, y]) => poly(pennant(x + 8, y), PAL.TEAM_MASK));

    const keepPole = line(48, 21, 48, 9, PAL.wood, 1.5);
    const keepPennant = poly(
      [
        [48, 9],
        [57, 11],
        [48, 14],
      ],
      PAL.TEAM_MASK,
    );

    const body =
      // Thick wall: top plane, then shaded front face with a band above the gate.
      rect(10, 14, 76, 58, PAL.stone, 2) +
      line(12, 40, 84, 40, PAL.stoneShade, 1) +
      line(12, 56, 84, 56, PAL.stoneShade, 1) +
      rect(8, 68, 80, 20, PAL.stoneShade, 1) +
      // Battlements along the north wall.
      [14, 23, 32, 41, 50, 59, 68, 77].map((x) => rect(x, 8, 5, 5, PAL.stone, 0)).join("") +
      // Central keep and small dome.
      rect(34, 30, 28, 28, PAL.stone, 1) +
      rect(34, 58, 28, 8, PAL.stoneShade, 1) +
      dome(48, 32, 11, PAL.sand) +
      keepPole +
      // Corner towers.
      towers.map(([x, y]) => tower(x, y)).join("") +
      towerPoles.join("") +
      // Pointed-arch gate at bottom centre.
      arch(48, 88, 14, 14, PAL.woodShade) +
      // Team-coloured region: pennants and inlaid band above the gate.
      team(
        keepPennant +
          towerPennants.join("") +
          rect(33, 70, 30, 3, PAL.TEAM_MASK, 0),
      );

    return svgDoc(body, 96);
  },
};
