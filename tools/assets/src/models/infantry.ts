import { attach, box, cone, cyl, humanoid, humanoidPoses, sphere, STD_MATS, v, type UnitModel } from "../model/kit";

/** Sword-and-shield infantry: iron cap, round team-coloured shield, arming sword. */
const root = humanoid({ tunic: "cloth", legs: "pants" });
// iron cap with a small nasal and a team-coloured plume
attach(root, "head", { faces: [...sphere(0.185, v(0, 0, 0.17), "metal", 6, 3, 0.8), ...cyl(0.19, 0.19, 0.05, v(0, 0, 0.1), "metalDark", 8), ...cone(0.04, 0.12, v(0, 0, 0.36), "team", 4)] });
// arming sword in the right hand: grip, guard, blade, pommel
attach(root, "handR", {
  rot: [-55, 0, 0], // blade points forward and up
  pos: v(0, 0.02, -0.03),
  faces: [
    ...box(v(0.04, 0.04, 0.16), v(0, 0.06, -0.02), "leather"), ...box(v(0.2, 0.05, 0.04), v(0, 0.06, 0.07), "metalDark"),
    ...box(v(0.06, 0.02, 0.62), v(0, 0.06, 0.4), "metal"), ...sphere(0.035, v(0, 0.06, -0.12), "gold", 4, 3),
  ],
});
// round shield on the left forearm, facing forward (team-coloured face with a metal rim)
attach(root, "elbowL", { pos: v(0.1, 0.1, -0.2), faces: [...cyl(0.31, 0.31, 0.04, v(0, -0.02, 0), "metalDark", 10, true, "y"), ...cyl(0.26, 0.26, 0.035, v(0, 0.02, 0), "team", 10, true, "y"), ...cyl(0.07, 0.04, 0.05, v(0, 0.05, 0), "gold", 6, true, "y")] });

export const infantry: UnitModel = {
  kind: "unit", id: "unit_infantry", frame: 112, scale: 44, feet: 0.78, root,
  mats: STD_MATS,
  poses: humanoidPoses("slash", { offhandForward: 22 }),
};
