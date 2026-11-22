import { PAL } from "../palette";
import { arch, circle, line, poly, rect, svgDoc, team } from "../kit";
import type { AssetSpec } from "../spec";

/** Barracks: long stone-and-timber training hall, flat roof, pointed-arch door, spear rack, round shield + banner (team). */
export const barracks: AssetSpec = {
  id: "building_barracks",
  size: 64,
  svg: () =>
    svgDoc(
      // flat roof slab (top surface, lit from top-left)
      rect(6, 16, 52, 10, PAL.stone, 1) +
        rect(6, 23, 52, 3, PAL.stoneShade, 1) +
        // main hall front wall
        rect(8, 26, 48, 22, PAL.stone, 1) +
        // timber beam band under the roof
        rect(8, 26, 48, 3, PAL.woodShade, 0) +
        // vertical timber posts on the wall
        line(19, 30, 19, 48, PAL.woodShade, 1.5) +
        line(45, 30, 45, 48, PAL.woodShade, 1.5) +
        // pointed-arch door in the centre
        arch(32, 48, 12, 16, PAL.woodShade) +
        // spear rack on the right of the wall
        rect(48, 34, 8, 2, PAL.wood, 0) +
        line(49, 34, 48, 22, PAL.wood, 1.5) +
        line(52, 34, 52, 20, PAL.wood, 1.5) +
        poly([[47.5, 22], [48, 18.5], [48.5, 22]], PAL.metal) +
        poly([[51.5, 20], [52, 16.5], [52.5, 20]], PAL.metal) +
        // flagpole and banner (team colour)
        line(12, 4, 12, 17, PAL.wood, 1.8) +
        team(poly([[12, 5], [21, 7.5], [12, 10.5]], PAL.TEAM_MASK)) +
        // round shield on the front wall, left of the door (team colour)
        team(circle(22, 40, 5, PAL.TEAM_MASK)),
      64,
    ),
};
