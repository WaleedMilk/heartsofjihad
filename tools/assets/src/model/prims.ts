import { add, dot, sub, type V3 } from "./math";
import type { Face } from "./types";

/** Make a face wind so its normal points away from `center`. */
function orient(pts: V3[], center: V3): V3[] {
  // Newell normal
  let nx = 0, ny = 0, nz = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]!, b = pts[(i + 1) % pts.length]!;
    nx += (a[1] - b[1]) * (a[2] + b[2]);
    ny += (a[2] - b[2]) * (a[0] + b[0]);
    nz += (a[0] - b[0]) * (a[1] + b[1]);
  }
  const c: V3 = [0, 0, 0];
  for (const p of pts) { c[0] += p[0] / pts.length; c[1] += p[1] / pts.length; c[2] += p[2] / pts.length; }
  return dot([nx, ny, nz], sub(c, center)) >= 0 ? pts : [...pts].reverse();
}
const face = (pts: V3[], center: V3, mat: string, double = false): Face => ({ pts: orient(pts, center), mat, ...(double ? { double } : {}) });

/** Axis-aligned box. size = (x width, y depth, z height), centre at `c`. */
export function box(size: V3, c: V3, mat: string): Face[] {
  const [hx, hy, hz] = [size[0] / 2, size[1] / 2, size[2] / 2];
  const p = (sx: number, sy: number, sz: number): V3 => [c[0] + sx * hx, c[1] + sy * hy, c[2] + sz * hz];
  const q = [p(-1, -1, -1), p(1, -1, -1), p(1, 1, -1), p(-1, 1, -1), p(-1, -1, 1), p(1, -1, 1), p(1, 1, 1), p(-1, 1, 1)] as V3[];
  const idx = [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [2, 3, 7, 6], [1, 2, 6, 5], [0, 3, 7, 4]];
  return idx.map((f) => face(f.map((i) => q[i]!), c, mat));
}

/**
 * Frustum (cylinder if r2 == r1), n sides. Base centre `c`, extends `h` along `axis` (default z/up).
 * r2=0 gives a cone. Use axis "y" for forward-facing discs (shields) and "x" for sideways ones.
 */
export function cyl(r1: number, r2: number, h: number, c: V3, mat: string, n = 8, capBottom = true, axis: "x" | "y" | "z" = "z"): Face[] {
  const at = (u: number, v: number, w: number): V3 => (axis === "z" ? [c[0] + u, c[1] + v, c[2] + w] : axis === "y" ? [c[0] + u, c[1] + w, c[2] + v] : [c[0] + w, c[1] + u, c[2] + v]);
  const mid = at(0, 0, h / 2);
  const ring = (r: number, w: number): V3[] => Array.from({ length: n }, (_, i) => at(Math.cos((i / n) * Math.PI * 2) * r, Math.sin((i / n) * Math.PI * 2) * r, w));
  const a = ring(r1, 0), b = ring(r2, h);
  const out: Face[] = [];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    out.push(face(r2 === 0 ? [a[i]!, a[j]!, b[0]!] : [a[i]!, a[j]!, b[j]!, b[i]!], mid, mat));
  }
  if (r2 > 0) out.push(face(b, mid, mat));
  if (capBottom && r1 > 0) out.push(face(a, mid, mat));
  return out;
}
export const cone = (r: number, h: number, c: V3, mat: string, n = 8): Face[] => cyl(r, 0, h, c, mat, n);

/** Low-poly sphere (UV, `seg` columns, `rings` bands). `squash` scales z. */
export function sphere(r: number, c: V3, mat: string, seg = 6, rings = 4, squash = 1): Face[] {
  const pt = (i: number, j: number): V3 => {
    const th = (j / rings) * Math.PI; // 0 top .. PI bottom
    const ph = (i / seg) * Math.PI * 2;
    return [c[0] + r * Math.sin(th) * Math.cos(ph), c[1] + r * Math.sin(th) * Math.sin(ph), c[2] + r * Math.cos(th) * squash];
  };
  const out: Face[] = [];
  for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) {
    const quad = [pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1)];
    const uniq = quad.filter((p, k) => !quad.slice(0, k).some((o) => Math.hypot(o[0] - p[0], o[1] - p[1], o[2] - p[2]) < 1e-6));
    out.push(face(uniq, c, mat));
  }
  return out;
}
/** Upper half of a sphere (domes). */
export function dome(r: number, c: V3, mat: string, seg = 8, rings = 3): Face[] {
  const pt = (i: number, j: number): V3 => {
    const th = (j / rings) * (Math.PI / 2);
    const ph = (i / seg) * Math.PI * 2;
    return [c[0] + r * Math.sin(th) * Math.cos(ph), c[1] + r * Math.sin(th) * Math.sin(ph), c[2] + r * Math.cos(th)];
  };
  const out: Face[] = [];
  const inside: V3 = [c[0], c[1], c[2] - 0.001];
  for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) {
    const quad = [pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1)];
    const uniq = quad.filter((p, k) => !quad.slice(0, k).some((o) => Math.hypot(o[0] - p[0], o[1] - p[1], o[2] - p[2]) < 1e-6));
    out.push(face(uniq, inside, mat));
  }
  return out;
}
/** Gable roof: rectangle w (x) by d (y) at z, ridge along y at z+h. */
export function wedge(w: number, d: number, h: number, c: V3, mat: string): Face[] {
  const [hx, hy] = [w / 2, d / 2];
  const a: V3 = [c[0] - hx, c[1] - hy, c[2]], b: V3 = [c[0] + hx, c[1] - hy, c[2]], e: V3 = [c[0] + hx, c[1] + hy, c[2]], f: V3 = [c[0] - hx, c[1] + hy, c[2]];
  const r1: V3 = [c[0], c[1] - hy, c[2] + h], r2: V3 = [c[0], c[1] + hy, c[2] + h];
  const mid: V3 = [c[0], c[1], c[2] + h / 3];
  return [face([a, f, r2, r1], mid, mat), face([b, e, r2, r1], mid, mat), face([a, b, r1], mid, mat), face([f, e, r2], mid, mat), face([a, b, e, f], mid, mat)];
}
/** A single flat plate (cloth, blade, banner), double sided. Corners given in order. */
export function plate(corners: V3[], mat: string): Face[] {
  return [{ pts: corners, mat, double: true }];
}
/** Thin vertical blade/plank centred on c, width x (side), thickness y, height z. */
export const slab = (w: number, t: number, h: number, c: V3, mat: string): Face[] => box([w, t, h], c, mat);

export const shift = (faces: Face[], by: V3): Face[] => faces.map((f) => ({ ...f, pts: f.pts.map((p) => add(p, by)) }));
