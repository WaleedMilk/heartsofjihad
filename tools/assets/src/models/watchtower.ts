import { box, plate, wedge, STD_MATS, v, type BuildingModel, type Face, type Mat, type V3 } from "../model/kit";

/**
 * Watchtower (1x1 tile, built on hills). Scale: 44 px per model unit.
 * Origin = centre of the footprint on the ground; +y is "north" (away from the camera), -y is the
 * front (ladder side), +z up. Tall and thin, all timber: splayed posts, bracing, platform, thatch roof.
 */
const mats: Record<string, Mat> = { ...STD_MATS, thatch: { color: "#c2a062" } };

const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V3): V3 => scale(a, 1 / Math.hypot(a[0], a[1], a[2]));

/** Square-section stick from a to b (half-width h), built from double-sided plates. */
function beam(a: V3, b: V3, h: number, mat: string): Face[] {
  const ud = norm(sub(b, a));
  let s = cross(ud, [0, 0, 1]);
  if (Math.hypot(s[0], s[1], s[2]) < 1e-6) s = [1, 0, 0];
  const su = norm(s);
  const tu = norm(cross(ud, su));
  const ring = (p: V3): V3[] => [
    add(p, add(scale(su, h), scale(tu, h))),
    add(p, add(scale(su, -h), scale(tu, h))),
    add(p, add(scale(su, -h), scale(tu, -h))),
    add(p, add(scale(su, h), scale(tu, -h))),
  ];
  const ra = ring(a), rb = ring(b);
  const out: Face[] = [];
  for (let k = 0; k < 4; k++) {
    const j = (k + 1) % 4;
    out.push(...plate([ra[k]!, ra[j]!, rb[j]!, rb[k]!], mat));
  }
  return out;
}

/** Post position at height z: the four legs splay inwards from the footprint (0.45) to the platform (0.3). */
const post = (sx: number, sy: number, z: number): V3 => {
  const k = 0.45 - 0.15 * (z / 2.6);
  return [sx * k, sy * k, z];
};
/** Corners in order: SW, SE, NE, NW. Side i joins corner i and i+1. */
const CORNERS: Array<[number, number]> = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
const PLAT_Z = 2.6;

const faces: Face[] = [];
// four splayed posts, continued above the platform as roof supports
for (const [sx, sy] of CORNERS) {
  const top = post(sx, sy, PLAT_Z);
  faces.push(...beam(post(sx, sy, 0), top, 0.05, "wood"));
  faces.push(...beam(top, add(top, v(0, 0, 0.4)), 0.04, "woodDark"));
}
// diagonal X bracing on the back and side faces (the front is kept open for the ladder)
for (let i = 1; i < 4; i++) {
  const [ax, ay] = CORNERS[i]!, [bx, by] = CORNERS[(i + 1) % 4]!;
  faces.push(...beam(post(ax, ay, 0.05), post(bx, by, PLAT_Z - 0.05), 0.03, "wood"));
  faces.push(...beam(post(bx, by, 0.05), post(ax, ay, PLAT_Z - 0.05), 0.03, "wood"));
}
// horizontal rings on all four faces
for (const z of [0.9, 1.8]) {
  for (let i = 0; i < 4; i++) {
    const [ax, ay] = CORNERS[i]!, [bx, by] = CORNERS[(i + 1) % 4]!;
    faces.push(...beam(post(ax, ay, z), post(bx, by, z), 0.03, "woodDark"));
  }
}
// ladder on the south (-y) side, rails touching the platform edge
const LY = -0.525;
faces.push(...box(v(0.05, 0.05, 2.64), v(-0.14, LY, 1.32), "wood"));
faces.push(...box(v(0.05, 0.05, 2.64), v(0.14, LY, 1.32), "wood"));
for (let i = 0; i < 8; i++) faces.push(...box(v(0.3, 0.05, 0.04), v(0, LY, 0.3 + i * 0.3), "woodDark"));
// platform and low railing (gap in the front rail for the ladder)
faces.push(...box(v(1.0, 1.0, 0.08), v(0, 0, PLAT_Z), "wood"));
faces.push(...box(v(1.0, 0.05, 0.06), v(0, 0.48, 2.86), "wood")); // back rail
faces.push(...box(v(0.05, 1.0, 0.06), v(-0.48, 0, 2.86), "wood")); // west rail
faces.push(...box(v(0.05, 1.0, 0.06), v(0.48, 0, 2.86), "wood")); // east rail
faces.push(...box(v(0.28, 0.05, 0.06), v(-0.34, -0.48, 2.86), "wood")); // front rail, west half
faces.push(...box(v(0.28, 0.05, 0.06), v(0.34, -0.48, 2.86), "wood")); // front rail, east half
for (const [sx, sy] of CORNERS) faces.push(...box(v(0.05, 0.05, 0.26), v(sx * 0.48, sy * 0.48, 2.77), "woodDark"));
// small peaked thatch roof (ridge along y) and team flag on a pole at the apex
faces.push(...wedge(1.1, 1.0, 0.45, v(0, 0, 3.0), "thatch"));
faces.push(...box(v(0.05, 0.05, 0.7), v(0, 0, 3.8), "wood"));
faces.push(...box(v(0.48, 0.03, 0.26), v(0.26, 0, 3.9), "team"));

export const watchtower: BuildingModel = {
  kind: "building", id: "building_watchtower",
  frame: [112, 220], scale: 44, feet: 0.88,
  root: { name: "root", faces },
  mats,
};
