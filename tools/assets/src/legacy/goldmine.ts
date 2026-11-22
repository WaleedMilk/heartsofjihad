import { PAL } from "../palette";
import { circle, line, poly, rect, svgDoc, team } from "../kit";
import type { AssetSpec } from "../spec";

/** Gold colour is not in PAL, so it is defined locally for this building only. */
const GOLD = "#f2c230";
const GOLD_DARK = "#b8861a";

/** Gold mine, slightly angled top-down. Timber-framed dark entrance in a rocky outcrop,
 *  mine cart of gold nuggets, nugget pile, pickaxe, and a team-coloured flag on a post. */
export const goldmine: AssetSpec = {
  id: "building_goldmine",
  size: 64,
  svg: () =>
    svgDoc(
      // rocky outcrop (lit top-left, shaded right facet)
      poly(
        [
          [6, 50],
          [10, 30],
          [22, 18],
          [40, 14],
          [54, 24],
          [58, 44],
          [50, 56],
          [14, 56],
        ],
        PAL.stone,
      ) +
        poly(
          [
            [40, 14],
            [54, 24],
            [58, 44],
            [50, 56],
            [44, 36],
          ],
          PAL.stoneShade,
        ) +
        // timber frame around the mine entrance
        rect(19, 26, 26, 6, PAL.woodShade, 1) +
        rect(20, 30, 4, 24, PAL.wood, 1) +
        rect(38, 30, 4, 24, PAL.wood, 1) +
        // dark opening
        rect(24, 32, 14, 22, PAL.outline, 2) +
        // mine cart with gold nuggets
        rect(12, 47, 20, 9, PAL.metalShade, 1) +
        rect(12, 47, 20, 3, PAL.metal, 1) +
        circle(16, 45, 3, GOLD) +
        circle(22, 43, 3.5, GOLD) +
        circle(28, 45, 3, GOLD_DARK) +
        // nugget pile on the ground
        circle(46, 52, 3, GOLD) +
        circle(51, 54, 2.5, GOLD_DARK) +
        circle(42, 55, 2.5, GOLD) +
        // pickaxe leaning on the rock
        line(56, 28, 46, 52, PAL.wood, 2.5) +
        poly(
          [
            [49, 25],
            [58, 27],
            [57, 31],
            [48, 29],
          ],
          PAL.metal,
        ) +
        // flag post and team-coloured flag
        line(10, 4, 10, 32, PAL.woodShade, 1.5) +
        team(poly([[10, 4], [22, 8], [10, 12]], PAL.TEAM_MASK)),
      64,
    ),
};
