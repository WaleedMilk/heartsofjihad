import { PAL } from "../palette";
import { ellipse, line, poly, rect, svgDoc, team } from "../kit";
import type { AssetSpec } from "../spec";

/** Wooden lookout tower on four stilts, roofed platform, ladder, on a hill. Team flag on the roof. */
export const watchtower: AssetSpec = {
  id: "building_watchtower",
  size: 40,
  svg: () =>
    svgDoc(
      ellipse(20, 34, 17, 5, PAL.stone) +
        rect(11, 17, 2.5, 16, PAL.wood) +
        rect(17, 17, 2.5, 16, PAL.wood) +
        rect(23, 17, 2.5, 16, PAL.wood) +
        rect(28, 17, 2.5, 16, PAL.wood) +
        line(12, 28, 24, 22, PAL.woodShade, 1.2) +
        line(18, 28, 29, 22, PAL.woodShade, 1.2) +
        rect(8, 14, 24, 3, PAL.wood, 0.5) +
        rect(13, 10, 14, 4, PAL.woodShade, 0.5) +
        poly(
          [
            [9, 11],
            [20, 5],
            [31, 11],
          ],
          PAL.wood,
        ) +
        rect(32, 15, 3, 18, PAL.woodShade) +
        line(33.5, 19, 33.5, 19, PAL.outline, 1) +
        line(32, 21, 35, 21, PAL.woodShade, 1.2) +
        line(32, 25, 35, 25, PAL.woodShade, 1.2) +
        line(32, 29, 35, 29, PAL.woodShade, 1.2) +
        line(20, 5, 20, 0.5, PAL.woodShade, 1.2) +
        team(poly([[20, 0.8], [27, 2.8], [20, 5]], PAL.TEAM_MASK)),
    ),
};
