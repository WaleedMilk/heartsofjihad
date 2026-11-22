import { PAL } from "../palette";
import { circle, ellipse, line, poly, rect, svgDoc, team } from "../kit";
import type { AssetSpec } from "../spec";

/** Cavalry (horseman), facing down. Wide footprint; team-coloured saddle cloth + lance pennant. */
export const cavalry: AssetSpec = {
  id: "unit_cavalry_down",
  size: 40,
  svg: () =>
    svgDoc(
      // legs
      rect(9, 28, 3, 8, PAL.woodShade, 1) +
        rect(14, 28, 3, 8, PAL.woodShade, 1) +
        rect(23, 28, 3, 8, PAL.woodShade, 1) +
        rect(28, 28, 3, 8, PAL.woodShade, 1) +
        // neck and head
        poly(
          [
            [12, 20],
            [16, 17],
            [11, 9],
            [6, 10],
          ],
          PAL.leather,
        ) +
        ellipse(7, 12, 4, 3.5, PAL.leather) +
        // horse body
        ellipse(20, 24, 13, 8, PAL.leather) +
        // mane
        line(12, 10, 16, 18, PAL.woodShade, 2) +
        // saddle cloth (team colour)
        team(rect(13, 20, 14, 9, PAL.TEAM_MASK, 1)) +
        // rider
        ellipse(20, 20, 4.5, 5, PAL.cloth) +
        circle(20, 12, 3.8, PAL.skin) +
        // lance with team pennant
        line(31, 3, 31, 30, PAL.wood, 2) +
        team(poly(
          [
            [31, 4],
            [38, 6],
            [31, 9],
          ],
          PAL.TEAM_MASK,
        )),
    ),
};
