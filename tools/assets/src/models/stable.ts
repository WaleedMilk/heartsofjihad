import { box, cone, cyl, plate, STD_MATS, v, wedge, type BuildingModel, type Mat } from "../model/kit";

/**
 * Stable (2x2 tiles). Timber hall at the back with an open front, a hay-coloured gable roof
 * (ridge front to back, gable to the south), a fenced front yard with a hay bale and a trough.
 * Origin = centre of the footprint, +z up, front faces -y.
 */
const mats: Record<string, Mat> = {
  ...STD_MATS,
  hay: { color: "#d9b45c" }, hayDark: { color: "#b08a3c" }, stoneDark: { color: "#8c7f68" },
};

const faces = [
  // foundation, back wall and side walls (open front), two stall partitions inside
  ...box(v(2.5, 1.5, 0.08), v(0, 0.6, 0.04), "stoneDark"),
  ...box(v(2.5, 0.12, 1.0), v(0, 1.29, 0.58), "wood"),
  ...box(v(0.12, 1.5, 1.0), v(-1.19, 0.6, 0.58), "wood"),
  ...box(v(0.12, 1.5, 1.0), v(1.19, 0.6, 0.58), "wood"),
  ...box(v(0.06, 1.0, 0.8), v(-0.45, 0.7, 0.48), "woodDark"),
  ...box(v(0.06, 1.0, 0.8), v(0.45, 0.7, 0.48), "woodDark"),

  // open-front posts and lintel
  ...box(v(0.14, 0.14, 1.2), v(-1.19, -0.1, 0.68), "woodDark"),
  ...box(v(0.14, 0.14, 1.2), v(1.19, -0.1, 0.68), "woodDark"),
  ...box(v(2.5, 0.14, 0.14), v(0, -0.1, 1.1), "woodDark"),

  // hay-coloured gable roof; the front gable sits above the open front
  ...wedge(2.6, 1.7, 0.95, v(0, 0.6, 1.17), "hay"),

  // horse-head silhouette on the front gable, above the door (stacked dark blocks)
  ...box(v(0.2, 0.1, 0.36), v(-0.04, -0.3, 1.38), "woodDark"), // neck
  // head in profile facing right (convex outline, ears at the top-left)
  ...plate([v(-0.1, -0.3, 1.58), v(-0.16, -0.3, 1.8), v(-0.1, -0.3, 1.92), v(0.02, -0.3, 1.86), v(0.2, -0.3, 1.7), v(0.26, -0.3, 1.56), v(0.18, -0.3, 1.5), v(0.02, -0.3, 1.5)], "woodDark"),

  // front fence: posts at the corners and mid-front, two rails per run
  ...box(v(0.1, 0.1, 0.8), v(-1.38, -1.38, 0.4), "wood"),
  ...box(v(0.1, 0.1, 0.8), v(0, -1.38, 0.4), "wood"),
  ...box(v(0.1, 0.1, 0.8), v(1.38, -1.38, 0.4), "wood"),
  ...box(v(0.1, 0.1, 0.8), v(-1.38, -0.79, 0.4), "wood"),
  ...box(v(0.1, 0.1, 0.8), v(1.38, -0.79, 0.4), "wood"),
  ...box(v(0.1, 0.1, 0.8), v(-1.38, -0.2, 0.4), "wood"),
  ...box(v(0.1, 0.1, 0.8), v(1.38, -0.2, 0.4), "wood"),
  ...box(v(2.76, 0.06, 0.06), v(0, -1.38, 0.6), "wood"),
  ...box(v(2.76, 0.06, 0.06), v(0, -1.38, 0.3), "wood"),
  ...box(v(0.06, 1.18, 0.06), v(-1.38, -0.79, 0.6), "wood"),
  ...box(v(0.06, 1.18, 0.06), v(1.38, -0.79, 0.6), "wood"),
  ...box(v(0.06, 1.18, 0.06), v(-1.38, -0.79, 0.3), "wood"),
  ...box(v(0.06, 1.18, 0.06), v(1.38, -0.79, 0.3), "wood"),

  // team-coloured cloths hung over the front rail
  ...plate([v(-1.0, -1.42, 0.62), v(-0.45, -1.42, 0.62), v(-0.45, -1.42, 0.22), v(-1.0, -1.42, 0.3)], "team"),
  ...plate([v(0.45, -1.42, 0.62), v(1.0, -1.42, 0.62), v(1.0, -1.42, 0.3), v(0.45, -1.42, 0.22)], "team"),

  // hay bale on the yard floor (lying along x)
  ...cyl(0.2, 0.2, 0.46, v(-0.7, -0.75, 0.2), "hayDark", 8, true, "x"),

  // feed trough with a dark opening
  ...box(v(0.8, 0.3, 0.22), v(0.7, -0.6, 0.11), "stoneDark"),
  ...box(v(0.7, 0.22, 0.02), v(0.7, -0.6, 0.23), "woodDark"),
];

export const stable: BuildingModel = {
  kind: "building", id: "building_stable",
  frame: [176, 200], scale: 44, feet: 0.7, heading: 270,
  root: { name: "root", faces },
  mats,
};
