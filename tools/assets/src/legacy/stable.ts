import { PAL } from "../palette";
import { ellipse, line, poly, rect, svgDoc, team } from "../kit";
import type { AssetSpec } from "../spec";

/** Building: open wooden stable, slightly angled top-down, thatched roof, fenced yard, horse head over door, hay bale. */
export const stable: AssetSpec = {
  id: "building_stable",
  size: 64,
  svg: () =>
    svgDoc(
      // fenced yard (back and front rails + posts)
      rect(4, 40, 56, 18, PAL.sand, 2) +
        line(6, 50, 58, 50, PAL.wood, 2) +
        line(6, 56, 58, 56, PAL.wood, 2) +
        line(6, 50, 6, 58, PAL.woodShade, 2.5) +
        line(58, 50, 58, 58, PAL.woodShade, 2.5) +
        line(32, 50, 32, 58, PAL.woodShade, 2.5) +
        // stable body (wooden walls, front face)
        rect(14, 26, 36, 22, PAL.wood, 1) +
        rect(14, 26, 36, 4, PAL.woodShade, 1) +
        // open stall doorway with dark interior
        rect(26, 34, 12, 14, PAL.woodShade, 1) +
        line(32, 34, 32, 48, PAL.wood, 1.5) +
        // horse head silhouette over the door (muzzle, neck, ear)
        ellipse(32, 28, 4, 3, PAL.leather) +
        poly([[28, 30], [30, 22], [34, 22], [36, 30]], PAL.leather) +
        poly([[29, 23], [30, 19], [31, 23]], PAL.leather) +
        // thatched / hay-coloured roof (top-down angled)
        poly([[8, 28], [32, 10], [56, 28], [50, 32], [14, 32]], PAL.clothShade) +
        poly([[12, 28], [32, 14], [52, 28], [32, 22]], PAL.cloth) +
        line(20, 22, 44, 22, PAL.clothShade, 1) +
        // hay bale in the yard
        rect(44, 42, 10, 7, PAL.sand, 2) +
        line(46, 42, 46, 49, PAL.stoneShade, 1) +
        line(50, 42, 50, 49, PAL.stoneShade, 1) +
        // team-coloured region: pennant on a pole and a saddle cloth over the rail
        team(
          line(10, 36, 10, 52, PAL.woodShade, 1.5) +
            poly([[10, 36], [18, 38], [10, 41]], PAL.TEAM_MASK) +
            rect(20, 48, 8, 5, PAL.TEAM_MASK, 1),
        ),
      64,
    ),
};
