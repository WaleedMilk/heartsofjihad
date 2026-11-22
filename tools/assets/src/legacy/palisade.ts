import { PAL } from "../palette";
import { line, poly, svgDoc, team } from "../kit";
import type { AssetSpec } from "../spec";

const N = 6;
const W = 4.6;
const STEP = (32 - W) / (N - 1);

/** Wall segment of sharpened wooden stakes tied with rope, spanning the full tile width. Team cloth strip tied across. */
export const palisade: AssetSpec = {
  id: "building_palisade",
  size: 32,
  svg: () => {
    const stakes: string[] = [];
    for (let i = 0; i < N; i++) {
      const x = i * STEP;
      const fill = i % 2 === 0 ? PAL.wood : PAL.woodShade;
      stakes.push(
        poly(
          [
            [x, 29],
            [x, 8],
            [x + W / 2, 2.5],
            [x + W, 8],
            [x + W, 29],
          ],
          fill,
        ),
      );
    }
    return svgDoc(
      stakes.join("") +
        line(0, 12, 32, 12, PAL.leather, 1.8) +
        line(0, 24, 32, 24, PAL.leather, 1.8) +
        team(
          poly(
            [
              [9, 15],
              [23, 15],
              [24.5, 17.5],
              [23, 20],
              [9, 20],
              [10.5, 17.5],
            ],
            PAL.TEAM_MASK,
          ),
        ) +
        line(9, 15, 9, 20, PAL.leather, 1.2) +
        line(23, 15, 23, 20, PAL.leather, 1.2),
      32,
    );
  },
};
