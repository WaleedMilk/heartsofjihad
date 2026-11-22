import { PAL } from "../palette";
import { circle, ellipse, line, poly, rect, svgDoc, team } from "../kit";
import type { AssetSpec } from "../spec";

/** Settler (worker/villager), facing down. Short build, headscarf (team colour), pickaxe over shoulder, sack at hip. No shield, no spear. */
export const settler: AssetSpec = {
  id: "unit_settler_down",
  size: 32,
  svg: () =>
    svgDoc(
      // pickaxe handle over the right shoulder, head pointing up-right
      line(23, 27, 27, 9, PAL.wood, 2) +
        poly([[25, 7], [30, 6], [28, 11]], PAL.metal) +
        // body: short, wide tunic
        ellipse(16, 21, 6, 5.5, PAL.cloth) +
        ellipse(16, 22, 6, 1.6, PAL.clothShade) +
        // sack / basket at the left hip
        rect(5, 19, 6, 6, PAL.leather, 2) +
        line(5, 20.5, 11, 20.5, PAL.woodShade, 1) +
        // head
        circle(16, 12, 4, PAL.skin) +
        // headscarf (team colour): cap over the crown with a tail at the back
        team(
          ellipse(16, 9.5, 5, 3, PAL.TEAM_MASK) +
            poly([[11, 10], [9, 13], [12, 12]], PAL.TEAM_MASK),
        ),
    ),
};
