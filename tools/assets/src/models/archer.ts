import { attach, box, cyl, dome, humanoid, humanoidPoses, STD_MATS, v, type Face, type UnitModel } from "../model/kit";

/** Slim bowman: hood with a team-coloured wrap, leather jerkin, recurve bow in the left hand, quiver of arrows on the back. */
const root = humanoid({ tunic: "clothDark", legs: "pants" });

// hood (cloth dome over the skull) with a team-coloured wrap band below its edge
attach(root, "head", {
  faces: [...dome(0.2, v(0, 0, 0.14), "cloth", 8, 3), ...cyl(0.205, 0.205, 0.04, v(0, 0, 0.1), "team", 8, false)],
});

// leather jerkin over the tunic, with a team-coloured sash across the chest
attach(root, "torso", {
  faces: [...box(v(0.49, 0.29, 0.36), v(0, 0, 0.2), "leather"), ...box(v(0.5, 0.3, 0.06), v(0, 0, 0.3), "team")],
});

// recurve bow held in the left hand: the limbs run along the forearm's local y (vertical once the arm is raised),
// the arc bulges forward along -z, and the bowstring runs back toward the archer.
const R = 0.55, B = 0.08, STEPS = 10;
const bow: Face[] = [];
for (let k = 0; k <= STEPS; k++) {
  const phi = ((-70 + (140 * k) / STEPS) * Math.PI) / 180;
  bow.push(...box(v(0.04, 0.15, 0.05), v(0, R * Math.sin(phi), R - B - R * Math.cos(phi)), "wood"));
}
const tipZ = R - B - R * Math.cos((70 * Math.PI) / 180);
attach(root, "handL", {
  faces: [
    ...bow,
    ...box(v(0.05, 0.12, 0.1), v(0, 0, -0.06), "leather"), // grip wrap
    ...box(v(0.012, 1.04, 0.012), v(0, 0, tipZ), "cloth"), // bowstring
  ],
});

// quiver on the back (right side) with three arrows and feathered fletching
const quiverC = v(0.06, -0.04, -0.25);
const arrows: Array<[number, number]> = [[0.05, -0.035], [0.07, -0.05], [0.065, -0.03]];
attach(root, "back", {
  faces: [
    ...cyl(0.05, 0.05, 0.42, quiverC, "leather", 6, true),
    ...arrows.flatMap(([x, y]) => [
      ...box(v(0.012, 0.012, 0.4), v(x, y, 0), "wood"),
      ...box(v(0.04, 0.004, 0.06), v(x, y, 0.2), "cloth"),
    ]),
  ],
});

export const archer: UnitModel = {
  kind: "unit", id: "unit_archer", frame: 112, scale: 44, feet: 0.78, root,
  mats: STD_MATS,
  poses: humanoidPoses("shoot", { offhandForward: 30 }),
};
