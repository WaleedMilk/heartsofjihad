import { box, cone, cyl, plate, STD_MATS, v, wedge, type BuildingModel, type Face, type Mat, type V3 } from "../model/kit";

/**
 * Barracks (2x2 tiles, about 2.6 x 2.5 units). Long stone-and-timber training hall: the ridge runs
 * front to back, so the south (-y) gable faces the camera. Origin = centre of the footprint, +z up.
 */
const mats: Record<string, Mat> = { ...STD_MATS, stone: { color: "#c9b99a" }, stoneDark: { color: "#8c7f68" }, roof: { color: "#b0603e" } };

/** Pointed-arch outline in the front plane (y fixed), x symmetric about 0. */
const arch = (hw: number, z0: number, zs: number, zt: number, y: number): V3[] => [
  v(-hw, y, z0), v(hw, y, z0), v(hw, y, zs), v(0, y, zt), v(-hw, y, zs),
];

/** Three-spear rack leaning on the front wall; spears are upright shafts with metal heads. */
const spear = (x: number): Face[] => [
  ...cyl(0.025, 0.025, 1.3, v(x, -1.2, 0.12), "wood", 4),
  ...cone(0.05, 0.24, v(x, -1.2, 1.42), "metal", 4),
];

const faces = [
  // plinth, stone walls, timber band under a terracotta gable roof (ridge along y, gable to the south)
  ...box(v(2.6, 2.5, 0.12), v(0, 0, 0.06), "stoneDark"),
  ...box(v(2.3, 2.2, 0.9), v(0, 0, 0.57), "stone"),
  ...box(v(2.36, 2.26, 0.5), v(0, 0, 1.27), "wood"),
  ...wedge(2.6, 2.6, 1.05, v(0, 0, 1.52), "roof"),

  // pointed-arch door: stone surround with a dark timber leaf set just inside it
  ...plate(arch(0.36, 0.12, 0.8, 1.16, -1.16), "stone"),
  ...plate(arch(0.26, 0.12, 0.72, 1.02, -1.17), "woodDark"),

  // weapon rack with three spears, to the right of the door
  ...box(v(0.07, 0.07, 1.2), v(0.6, -1.2, 0.72), "woodDark"),
  ...box(v(0.07, 0.07, 1.2), v(1.0, -1.2, 0.72), "woodDark"),
  ...box(v(0.5, 0.05, 0.06), v(0.8, -1.2, 0.9), "woodDark"),
  ...spear(0.7),
  ...spear(0.8),
  ...spear(0.9),

  // round team-coloured shield on the stone wall, left of the door, with a metal boss
  ...cyl(0.22, 0.22, 0.05, v(-0.7, -1.15, 0.75), "team", 10, true, "y"),
  ...cyl(0.07, 0.05, 0.03, v(-0.7, -1.18, 0.75), "metal", 6, true, "y"),

  // banner pole at the front-left corner with a team pennant
  ...cyl(0.03, 0.03, 2.9, v(-1.1, -1.2, 0.12), "woodDark", 4),
  ...plate([v(-1.1, -1.2, 2.92), v(-0.5, -1.2, 2.8), v(-0.5, -1.2, 2.55), v(-1.1, -1.2, 2.67)], "team"),
];

export const barracks: BuildingModel = {
  kind: "building", id: "building_barracks",
  frame: [176, 200], scale: 44, feet: 0.75, heading: 270,
  root: { name: "root", faces },
  mats,
};
