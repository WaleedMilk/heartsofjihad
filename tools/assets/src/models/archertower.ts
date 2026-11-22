import { box, cone, cyl, STD_MATS, v, type BuildingModel, type Mat } from "../model/kit";

/**
 * Archer tower (1x1 tile). Scale: 44 px per model unit, so one tile is about 1.45 units wide.
 * Origin = centre of the footprint on the ground; +y is "north" (away from the camera), +z up.
 */
const mats: Record<string, Mat> = { ...STD_MATS, stone: { color: "#c2b59c" }, stoneDark: { color: "#8c7f68" }, roof: { color: "#a4553a" } };

const faces = [
  ...cyl(0.62, 0.5, 1.5, v(0, 0, 0), "stone", 8), // tapered shaft
  ...cyl(0.68, 0.68, 0.18, v(0, 0, 1.5), "stoneDark", 8), // corbel ring
  ...cyl(0.7, 0.7, 0.5, v(0, 0, 1.68), "stone", 8), // upper chamber
  // battlements: 8 merlons around the top
  ...Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * Math.PI * 2;
    return box(v(0.22, 0.22, 0.26), v(Math.cos(a) * 0.62, Math.sin(a) * 0.62, 2.31), "stoneDark");
  }).flat(),
  ...box(v(0.26, 0.1, 0.42), v(0, -0.5, 0.4), "woodDark"), // door
  ...box(v(0.1, 0.1, 0.34), v(0, -0.55, 1.1), "stoneDark"), // arrow slit
  ...box(v(0.1, 0.1, 0.34), v(0.5, -0.3, 1.8), "stoneDark"),
  ...box(v(0.1, 0.1, 0.34), v(-0.5, -0.3, 1.8), "stoneDark"),
  // flag pole and team pennant
  ...cyl(0.025, 0.025, 0.9, v(0, 0, 2.2), "woodDark", 4),
  ...box(v(0.5, 0.03, 0.26), v(0.27, 0, 3.0), "team"),
];

export const archerTower: BuildingModel = {
  kind: "building", id: "building_archertower",
  frame: [128, 192], scale: 44, feet: 0.88, heading: 270,
  root: { name: "root", faces },
  mats,
};
