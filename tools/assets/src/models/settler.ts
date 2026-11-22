import { attach, box, cyl, dome, humanoid, humanoidPoses, sphere, STD_MATS, v, type UnitModel } from "../model/kit";

/** Unarmed labourer: darker tunic, team-coloured headscarf and sash, pickaxe in hand, sack on the back. */
const root = humanoid({ tunic: "clothDark", legs: "pants" });
// headscarf: a team-coloured cap over the skull with a tail falling down the back of the neck
attach(root, "head", {
  faces: [...dome(0.19, v(0, 0, 0.14), "team", 8, 3), ...box(v(0.2, 0.1, 0.2), v(0, -0.15, 0.08), "team")],
});
// team-coloured sash wrapped round the chest, just proud of the tunic
attach(root, "torso", { faces: box(v(0.48, 0.28, 0.08), v(0, 0, 0.34), "team") });
// pickaxe in the right hand: wooden shaft, iron head bar with one pointed tip (angled like the sword)
attach(root, "handR", {
  rot: [-55, 0, 0],
  pos: v(0, 0.02, -0.03),
  faces: [
    ...box(v(0.04, 0.04, 0.16), v(0, 0.06, -0.02), "leather"),
    ...box(v(0.04, 0.04, 0.6), v(0, 0.06, 0.28), "wood"),
    ...box(v(0.1, 0.05, 0.06), v(0, 0.06, 0.58), "metalDark"),
    ...box(v(0.36, 0.05, 0.07), v(0, 0.06, 0.58), "metal"),
    ...cyl(0.035, 0, 0.12, v(0.18, 0.06, 0.58), "metal", 4, true, "x"),
  ],
});
// rolled sack slung on the back, tied with a leather cord
attach(root, "back", {
  faces: [
    ...sphere(0.18, v(0, -0.03, 0), "cloth", 6, 4, 1.15),
    ...box(v(0.22, 0.07, 0.06), v(0, -0.03, 0.14), "leather"),
  ],
});

export const settler: UnitModel = {
  kind: "unit", id: "unit_settler", frame: 112, scale: 44, feet: 0.78, root,
  mats: STD_MATS,
  poses: humanoidPoses("chop"),
};
