import { PAL } from "../palette";
import { circle, ellipse, line, rect, svgDoc, team } from "../kit";
import type { AssetSpec } from "../spec";

/** Infantry, facing down. Shield (team colour) + spear. */
export const infantry: AssetSpec = {
  id: "unit_infantry_down",
  size: 32,
  svg: () =>
    svgDoc(
      line(24, 6, 24, 26, PAL.wood, 2) +
        ellipse(16, 20, 6, 7, PAL.cloth) +
        circle(16, 11, 4.5, PAL.skin) +
        rect(11, 6, 10, 4, PAL.metal, 2) +
        team(circle(10, 19, 5, PAL.TEAM_MASK)),
    ),
};
