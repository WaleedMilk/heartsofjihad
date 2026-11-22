import { PAL } from "../palette";
import { circle, ellipse, line, rect, svgDoc, team } from "../kit";
import type { AssetSpec } from "../spec";

/** Archer, facing down. Slim figure, light turban (team-coloured sash), bow held out to the left, quiver on the back. No shield. */
export const archer: AssetSpec = {
  id: "unit_archer_down",
  size: 32,
  svg: () =>
    svgDoc(
      // quiver peeking over the right shoulder (behind body)
      rect(20, 8, 3, 11, PAL.leather, 1) +
        // slim body and legs
        line(14, 24, 13, 28, PAL.clothShade, 2) +
        line(18, 24, 19, 28, PAL.clothShade, 2) +
        ellipse(16, 19, 4, 6.5, PAL.cloth) +
        // head and light turban
        circle(16, 11, 3.6, PAL.skin) +
        ellipse(16, 7.5, 4.8, 2.6, PAL.cloth) +
        team(rect(11.5, 6.5, 9, 2, PAL.TEAM_MASK, 1)) +
        // bow: curved stave on the left, string, grip hand and drawn arm
        line(9, 6, 5.5, 10, PAL.wood, 2) +
        line(5.5, 10, 3.5, 16, PAL.wood, 2) +
        line(3.5, 16, 5.5, 22, PAL.wood, 2) +
        line(5.5, 22, 9, 26, PAL.wood, 2) +
        line(9, 6, 9, 26, PAL.outline, 0.8) +
        line(11, 15, 4.5, 16, PAL.clothShade, 2) +
        circle(4, 16, 1.4, PAL.skin),
    ),
};
