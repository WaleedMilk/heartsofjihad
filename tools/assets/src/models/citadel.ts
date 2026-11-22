import { box, cone, cyl, dome, plate, STD_MATS, v, type BuildingModel, type Face, type Mat } from "../model/kit";

/**
 * Citadel (Qal'a), main base, 3x3 tiles (about 4.35 units). Scale: 44 px per model unit.
 * Origin = centre of the footprint on the ground; the gate sits in the south (-y) wall, facing the camera.
 */
const mats: Record<string, Mat> = {
  ...STD_MATS,
  stone: { color: "#cdbb96" },
  stoneDark: { color: "#9a8a6a" },
  dome: { color: "#4f8a8b" },
};

const W = 1.65; // curtain wall and tower centre line (x and y)
const WALL_T = 0.4; // wall thickness
const WALL_H = 1.0; // curtain wall height
const TOWER_R = 0.46;
const TOWER_H = 1.5;

/** Pointed-arch outline (pentagon, convex) with its base at z = z0 centred on x = cx, in the plane y = y. */
const archPts = (cx: number, y: number, z0: number, hw: number, hs: number, ap: number) => [
  v(cx - hw, y, z0), v(cx + hw, y, z0), v(cx + hw, y, z0 + hs), v(cx, y, z0 + ap), v(cx - hw, y, z0 + hs),
];

/** A corner tower: tapered shaft, corbel, parapet with merlons, conical roof and a gold finial. */
function tower(x: number, y: number, banner: boolean): Face[] {
  const faces: Face[] = [
    ...cyl(TOWER_R, TOWER_R - 0.04, TOWER_H, v(x, y, 0), "stone", 8),
    ...cyl(TOWER_R + 0.05, TOWER_R + 0.05, 0.14, v(x, y, TOWER_H), "stoneDark", 8),
    ...cyl(TOWER_R, TOWER_R, 0.25, v(x, y, TOWER_H + 0.14), "stone", 8),
    ...Array.from({ length: 6 }, (_, i) => {
      const a = (i / 6) * Math.PI * 2;
      return box(v(0.16, 0.16, 0.18), v(x + Math.cos(a) * 0.38, y + Math.sin(a) * 0.38, TOWER_H + 0.39 + 0.09), "stoneDark");
    }).flat(),
    ...cone(0.46, 0.7, v(x, y, TOWER_H + 0.39 + 0.18), "dome", 8),
    ...cone(0.05, 0.26, v(x, y, TOWER_H + 0.39 + 0.18 + 0.7), "gold", 6),
  ];
  if (banner) {
    // team banner hanging from the south face
    const by = y - TOWER_R - 0.02;
    faces.push(...plate([v(x - 0.16, by, 0.55), v(x + 0.16, by, 0.55), v(x + 0.16, by, 1.2), v(x, by, 1.3), v(x - 0.16, by, 1.2)], "team"));
  }
  return faces;
}

const faces: Face[] = [
  // four corner towers (the two southern ones carry banners)
  ...tower(-W, -W, true),
  ...tower(W, -W, true),
  ...tower(-W, W, false),
  ...tower(W, W, false),

  // curtain walls, north and east/west sides
  ...box(v(2 * W, WALL_T, WALL_H), v(0, W, WALL_H / 2), "stone"),
  ...box(v(WALL_T, 2 * W, WALL_H), v(-W, 0, WALL_H / 2), "stone"),
  ...box(v(WALL_T, 2 * W, WALL_H), v(W, 0, WALL_H / 2), "stone"),
  // south wall, split around the gate opening
  ...box(v(W - 0.3, WALL_T, WALL_H), v(-(W + 0.3) / 2 - 0.0, -W, WALL_H / 2), "stone"),
  ...box(v(W - 0.3, WALL_T, WALL_H), v((W + 0.3) / 2, -W, WALL_H / 2), "stone"),
  ...box(v(0.6, WALL_T, WALL_H - 0.25), v(0, -W, (WALL_H - 0.25) / 2 + 0.25), "stone"),

  // merlons along the walls (skipped over the gate)
  ...[-1.2, -0.8, 0.8, 1.2].flatMap((x) => box(v(0.2, WALL_T + 0.02, 0.2), v(x, -W, WALL_H + 0.1), "stoneDark")),
  ...[-1.2, -0.8, -0.4, 0, 0.4, 0.8, 1.2].flatMap((x) => box(v(0.2, WALL_T + 0.02, 0.2), v(x, W, WALL_H + 0.1), "stoneDark")),
  ...[-1.2, -0.8, -0.4, 0, 0.4, 0.8, 1.2].flatMap((y) => box(v(WALL_T + 0.02, 0.2, 0.2), v(-W, y, WALL_H + 0.1), "stoneDark")),
  ...[-1.2, -0.8, -0.4, 0, 0.4, 0.8, 1.2].flatMap((y) => box(v(WALL_T + 0.02, 0.2, 0.2), v(W, y, WALL_H + 0.1), "stoneDark")),

  // gate: stone pointed-arch surround proud of the wall, dark doors on top
  ...plate(archPts(0, -W - WALL_T / 2 - 0.02, 0, 0.44, 0.8, 1.28), "stoneDark"),
  ...plate(archPts(0, -W - WALL_T / 2 - 0.04, 0, 0.3, 0.7, 1.0), "woodDark"),

  // central keep: block, drum and domed roof, team banner on the front
  ...box(v(1.2, 1.2, 1.4), v(0, 0, 0.7), "stone"),
  ...cyl(0.5, 0.5, 0.2, v(0, 0, 1.4), "stoneDark", 8),
  ...dome(0.5, v(0, 0, 1.6), "dome", 8, 3),
  ...cone(0.05, 0.25, v(0, 0, 2.1), "gold", 6),
  ...box(v(0.12, 0.05, 0.3), v(0, -0.6, 1.0), "stoneDark"), // keep window slit
  ...plate([v(-0.18, -0.64, 0.45), v(0.18, -0.64, 0.45), v(0.18, -0.64, 1.1), v(0, -0.64, 1.22), v(-0.18, -0.64, 1.1)], "team"),
];

export const citadel: BuildingModel = {
  kind: "building", id: "building_citadel",
  frame: [256, 300], scale: 44, feet: 0.64, heading: 270,
  root: { name: "root", faces },
  mats,
};
