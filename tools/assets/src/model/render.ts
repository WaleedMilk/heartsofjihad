import { applyPoint, cross, dot, mul, norm, rotZ, sub, trs, type M4, type V3 } from "./math";
import type { Face, Mat, Part, Pose } from "./types";

/** Light comes from the west, a little north, high up (matches the terrain). */
const LIGHT: V3 = norm([-0.55, 0.15, 0.82]);
const AMBIENT = 0.5;
export const TILT = 40; // camera tilt in degrees
const CT = Math.cos((TILT * Math.PI) / 180);
const ST = Math.sin((TILT * Math.PI) / 180);
// camera looks north and down
const VIEW: V3 = [0, CT, -ST];

export interface RenderOpts {
  /** pixels per model unit */
  scale: number;
  /** model heading in tile space: 0 = east, 90 = south (toward the camera) */
  heading: number;
  /** image-space position of the model origin (feet) */
  cx: number;
  cy: number;
  layer: "all" | "base" | "team";
  shadow?: { rx: number; ry: number } | null;
}

interface Tri { pts: Array<[number, number]>; depth: number; fill: string; stroke: string }

const hexRgb = (h: string): [number, number, number] => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

function collect(part: Part, parent: M4, pose: Pose, out: Array<{ face: Face; m: M4 }>): void {
  const p = pose[part.name ?? ""];
  const pos: V3 = [(part.pos?.[0] ?? 0) + (p?.pos?.[0] ?? 0), (part.pos?.[1] ?? 0) + (p?.pos?.[1] ?? 0), (part.pos?.[2] ?? 0) + (p?.pos?.[2] ?? 0)];
  const rot: V3 = [(part.rot?.[0] ?? 0) + (p?.rot?.[0] ?? 0), (part.rot?.[1] ?? 0) + (p?.rot?.[1] ?? 0), (part.rot?.[2] ?? 0) + (p?.rot?.[2] ?? 0)];
  const m = mul(parent, trs(pos, rot));
  for (const f of part.faces ?? []) out.push({ face: f, m });
  for (const c of part.children ?? []) collect(c, m, pose, out);
}

/** Render one model pose as SVG polygons (a <g> to embed). */
export function renderGroup(root: Part, mats: Record<string, Mat>, pose: Pose, o: RenderOpts): string {
  const yaw = -o.heading - 90; // model forward is +y
  const world = mul(rotZ(yaw), [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  const list: Array<{ face: Face; m: M4 }> = [];
  collect(root, world, pose, list);
  const tris: Tri[] = [];
  for (const { face, m } of list) {
    const mat = mats[face.mat];
    if (!mat) throw new Error(`unknown material "${face.mat}"`);
    if (o.layer === "base" && mat.team) continue;
    if (o.layer === "team" && !mat.team) continue;
    const pts = face.pts.map((p) => applyPoint(m, p));
    let n = norm(cross(sub(pts[1]!, pts[0]!), sub(pts[2]!, pts[0]!)));
    if (dot(n, VIEW) > 0) { // facing away from the camera
      if (!face.double) continue;
      n = [-n[0], -n[1], -n[2]];
    }
    const lambert = Math.max(0, dot(n, LIGHT));
    const k = Math.min(1.15, AMBIENT + 0.62 * lambert);
    const shade = mat.glow ? k + (1 - k) * mat.glow : k;
    let r: number, g: number, b: number;
    if (mat.team) { r = g = b = Math.round(255 * Math.min(1, shade)); } else { const c = hexRgb(mat.color); [r, g, b] = [Math.min(255, Math.round(c[0] * shade)), Math.min(255, Math.round(c[1] * shade)), Math.min(255, Math.round(c[2] * shade))] as [number, number, number]; }
    const screen = pts.map((p) => [o.cx + p[0] * o.scale, o.cy - (p[2] * CT + p[1] * ST) * o.scale] as [number, number]);
    let depth = 0;
    for (const p of pts) depth += (p[1] * CT - p[2] * ST) / pts.length;
    tris.push({ pts: screen, depth, fill: `rgb(${r},${g},${b})`, stroke: `rgb(${Math.round(r * 0.82)},${Math.round(g * 0.82)},${Math.round(b * 0.82)})` });
  }
  tris.sort((a, b) => b.depth - a.depth); // far first
  let svg = "";
  if (o.shadow && o.layer !== "team") {
    svg += `<ellipse cx="${(o.cx + o.shadow.rx * o.scale * 0.35).toFixed(1)}" cy="${(o.cy + o.shadow.ry * o.scale * 0.3).toFixed(1)}" rx="${(o.shadow.rx * o.scale).toFixed(1)}" ry="${(o.shadow.ry * o.scale).toFixed(1)}" fill="rgba(59,47,74,0.32)"/>`;
  }
  for (const t of tris) svg += `<polygon points="${t.pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ")}" fill="${t.fill}" stroke="${t.stroke}" stroke-width="0.7" stroke-linejoin="round"/>`;
  return svg;
}
