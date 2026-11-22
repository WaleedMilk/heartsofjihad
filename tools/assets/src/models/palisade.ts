import { box, cone, cyl, plate, STD_MATS, v, type BuildingModel, type Mat } from "../model/kit";

/**
 * Palisade wall segment (1x1 tile, about 1.45 units wide along x). Scale: 44 px per model unit.
 * Origin = centre of the footprint on the ground; the wall's front faces -y (the camera, south).
 */
const mats: Record<string, Mat> = { ...STD_MATS };

const STAKES = 8;
const SPAN = 1.3; // stakes run from -0.65 to 0.65, inside the 1.45 tile
const stakes = Array.from({ length: STAKES }, (_, i) => {
  const x = -SPAN / 2 + (i / (STAKES - 1)) * SPAN;
  const h = 0.85 + ((i * 37) % 5) * 0.09; // deterministic height variation
  return [
    ...cyl(0.075, 0.065, h, v(x, 0, 0), "wood", 6), // tapered stake
    ...cone(0.065, 0.3, v(x, 0, h), "woodDark", 6), // sharpened tip
  ];
}).flat();

const faces = [
  ...stakes,
  // horizontal rope bar tying the stakes together, on the front face
  ...cyl(0.045, 0.045, 1.45, v(-0.725, -0.1, 0.6), "leather", 5, true, "x"),
  // team-coloured cloth strip hanging from the rope
  ...plate([[0.1, -0.13, 0.62], [0.26, -0.13, 0.62], [0.26, -0.13, 0.3], [0.1, -0.13, 0.3]], "team"),
  ...box(v(0.2, 0.02, 0.1), v(-0.3, -0.1, 0.6), "leather"), // knot
];

export const palisade: BuildingModel = {
  kind: "building", id: "building_palisade",
  frame: [80, 112], scale: 44, feet: 0.84,
  root: { name: "root", faces },
  mats,
};
