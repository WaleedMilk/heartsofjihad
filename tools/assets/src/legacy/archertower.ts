import { PAL } from "../palette";
import { arch, ellipse, line, poly, rect, svgDoc, team } from "../kit";
import type { AssetSpec } from "../spec";

/** Archer Tower, slightly angled top-down. Round stone tower, crenellated top, arrow slits, arched door, archer peeking over; team pennant on top. */
export const archertower: AssetSpec = {
  id: "building_archertower",
  size: 40,
  svg: () =>
    svgDoc(
      // tower body: cylinder (side wall + shaded base rim)
      rect(9, 14, 22, 16, PAL.stone) +
        ellipse(20, 30, 11, 5, PAL.stoneShade) +
        // door at base
        arch(20, 30, 5, 9, PAL.woodShade) +
        // arrow slits
        rect(13.5, 19, 1.5, 4, PAL.stoneShade) +
        rect(25, 19, 1.5, 4, PAL.stoneShade) +
        // top face
        ellipse(20, 14, 11, 5, PAL.stone) +
        // crenellations along the rim
        rect(10, 8, 4, 5, PAL.stone) +
        rect(18, 8, 4, 5, PAL.stone) +
        rect(26, 8, 4, 5, PAL.stone) +
        // tiny archer peeking over the gap
        rect(16.5, 4, 3, 4, PAL.clothShade) +
        ellipse(18, 3.5, 2, 2.2, PAL.skin) +
        line(15, 6, 15, 10, PAL.leather, 1) +
        // pole + team-coloured pennant
        line(31, 14, 31, 2, PAL.wood, 1.2) +
        team(poly([[31, 2], [38, 4], [31, 6]], PAL.TEAM_MASK)),
    40),
};
