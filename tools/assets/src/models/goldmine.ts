import { box, cone, cyl, sphere, STD_MATS, v, type BuildingModel, type Mat, type Part } from "../model/kit";

/**
 * Gold mine (2x2 tiles, about 2.9 x 2.9 units). Scale: 44 px per model unit.
 * Origin = centre of the footprint on the ground; the mine entrance faces -y (the camera, south).
 */
const mats: Record<string, Mat> = {
  ...STD_MATS,
  gold: { color: "#f2c230", glow: 0.3 },
  rock: { color: "#7d7468" }, rockDark: { color: "#5a5249" }, rockLight: { color: "#9a8f7e" },
  dark: { color: "#1c1712" },
};

const rock = [
  // main outcrop: a faceted frustum mound, plus boulders for a broken silhouette
  ...cyl(1.15, 0.45, 1.1, v(0.2, 0.25, 0), "rock", 7),
  ...sphere(0.32, v(-0.2, 0.15, 1.0), "rockLight", 6, 3, 0.8),
  ...sphere(0.45, v(0.95, -0.3, 0.2), "rockDark", 6, 3, 0.7),
  ...sphere(0.38, v(1.0, 0.55, 0.15), "rockLight", 6, 3, 0.8),
  ...cone(0.45, 0.8, v(-0.95, 0.45, 0), "rockDark", 6),
];

const entrance = [
  ...box(v(0.5, 0.1, 0.7), v(0, -0.66, 0.35), "dark"), // dark opening
  ...box(v(0.12, 0.14, 0.8), v(-0.31, -0.74, 0.4), "wood"), // posts
  ...box(v(0.12, 0.14, 0.8), v(0.31, -0.74, 0.4), "wood"),
  ...box(v(0.8, 0.16, 0.14), v(0, -0.76, 0.8), "woodDark"), // lintel
];

// rails run out of the mouth toward the camera
const rails = [
  ...box(v(0.05, 0.8, 0.03), v(-0.2, -1.05, 0.015), "metalDark"),
  ...box(v(0.05, 0.8, 0.03), v(0.2, -1.05, 0.015), "metalDark"),
  ...[-0.85, -1.1, -1.35].flatMap((y) => box(v(0.6, 0.05, 0.03), v(0, y, 0.0), "woodDark")), // sleepers
];

const cart: Part = {
  name: "cart", pos: v(0, -1.1, 0.0),
  faces: [
    ...box(v(0.5, 0.4, 0.2), v(0, 0, 0.2), "wood"), // body
    ...box(v(0.56, 0.44, 0.04), v(0, 0, 0.3), "woodDark"), // rim
    ...cyl(0.07, 0.07, 0.04, v(-0.22, -0.12, 0.07), "metalDark", 6, true, "x"), // wheels
    ...cyl(0.07, 0.07, 0.04, v(0.18, -0.12, 0.07), "metalDark", 6, true, "x"),
    ...cyl(0.07, 0.07, 0.04, v(-0.22, 0.12, 0.07), "metalDark", 6, true, "x"),
    ...cyl(0.07, 0.07, 0.04, v(0.18, 0.12, 0.07), "metalDark", 6, true, "x"),
    ...sphere(0.07, v(-0.12, -0.05, 0.36), "gold", 5, 3, 0.8), // nuggets
    ...sphere(0.08, v(0.1, 0.02, 0.37), "gold", 5, 3, 0.8),
    ...sphere(0.06, v(0.0, 0.12, 0.34), "gold", 5, 3, 0.8),
  ],
};

// pickaxe leaning on the left post, pivot on the ground
const pickaxe: Part = {
  name: "pickaxe", pos: v(-0.55, -0.9, 0), rot: [-14, 0, 0],
  faces: [
    ...cyl(0.025, 0.025, 0.95, v(0, 0, 0), "woodDark", 4),
    ...box(v(0.5, 0.06, 0.07), v(0, 0, 0.95), "metal"), // head bar
    ...cone(0.05, 0.12, v(0.27, 0, 0.9), "metal", 4), // tips
    ...cone(0.05, 0.12, v(-0.27, 0, 0.9), "metal", 4),
  ],
};

const flag = [
  ...cyl(0.025, 0.025, 1.0, v(0.2, 0.25, 1.1), "woodDark", 4), // pole
  ...box(v(0.5, 0.03, 0.28), v(0.45, 0.25, 1.8), "team"), // team pennant
];

export const goldMine: BuildingModel = {
  kind: "building", id: "building_goldmine",
  frame: [176, 250], scale: 44, feet: 0.63, heading: 270,
  root: {
    name: "root",
    faces: [...rock, ...entrance, ...rails, ...flag],
    children: [cart, pickaxe],
  },
  mats,
};
