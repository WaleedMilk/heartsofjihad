/** Everything a model author needs. */
export * from "./math";
export * from "./prims";
export * from "./types";
export { renderGroup } from "./render";
import { box, cyl, sphere } from "./prims";
import type { V3 } from "./math";
import type { Mat, Part, Pose } from "./types";

export const v = (x: number, y: number, z: number): V3 => [x, y, z];

/** Find a named part in a tree. */
export function findPart(root: Part, name: string): Part {
  if (root.name === name) return root;
  for (const c of root.children ?? []) { const f = tryFind(c, name); if (f) return f; }
  throw new Error(`no part named ${name}`);
}
function tryFind(p: Part, name: string): Part | null {
  if (p.name === name) return p;
  for (const c of p.children ?? []) { const f = tryFind(c, name); if (f) return f; }
  return null;
}
/** Attach faces/parts to a named slot (handR, handL, head, torso, back...). */
export function attach(root: Part, slot: string, ...items: Part[]): void {
  const p = findPart(root, slot);
  p.children = [...(p.children ?? []), ...items];
}

export const STD_MATS = {
  skin: { color: "#c8956a" }, skinDark: { color: "#8d5e3c" },
  cloth: { color: "#d9c9a3" }, clothDark: { color: "#a08a5c" }, pants: { color: "#6f5a3e" }, boots: { color: "#4a3626" },
  leather: { color: "#7a5230" }, wood: { color: "#8a5a2b" }, woodDark: { color: "#5e3c1b" },
  metal: { color: "#b4bcc2" }, metalDark: { color: "#7a848a" }, gold: { color: "#f2c230", glow: 0.25 },
  team: { color: "#ffffff", team: true } as Mat,
} satisfies Record<string, Mat>;

export interface HumanoidOpts {
  /** body parts materials */
  skin?: string; tunic?: string; legs?: string; boots?: string;
  /** overall size multiplier */
  s?: number;
  /** keep hands bare */
}

/**
 * Standard low-poly humanoid (about 1.8 units tall, facing +y). Slots to attach gear:
 * handR, handL (forearm ends), head (top of skull), torso, back, hips.
 */
export function humanoid(o: HumanoidOpts = {}): Part {
  const skin = o.skin ?? "skin", tunic = o.tunic ?? "cloth", legs = o.legs ?? "pants", boots = o.boots ?? "boots";
  const arm = (side: 1 | -1): Part => ({
    name: side === 1 ? "shoulderR" : "shoulderL", pos: [0.3 * side, 0, 0.5],
    faces: [...sphere(0.1, [0, 0, 0], tunic, 5, 3)],
    children: [
      { faces: cyl(0.075, 0.065, 0.32, [0, 0, -0.32], tunic, 6, false) },
      {
        name: side === 1 ? "elbowR" : "elbowL", pos: [0, 0, -0.32],
        faces: cyl(0.065, 0.055, 0.3, [0, 0, -0.3], skin, 6, false),
        children: [{ name: side === 1 ? "handR" : "handL", pos: [0, 0, -0.32], faces: sphere(0.07, [0, 0, 0], skin, 5, 3) }],
      },
    ],
  });
  const leg = (side: 1 | -1): Part => ({
    name: side === 1 ? "hipR" : "hipL", pos: [0.12 * side, 0, 0],
    children: [
      { faces: cyl(0.095, 0.08, 0.46, [0, 0, -0.46], legs, 6, false) },
      {
        name: side === 1 ? "kneeR" : "kneeL", pos: [0, 0, -0.46],
        faces: cyl(0.08, 0.065, 0.46, [0, 0, -0.46], legs, 6, false),
        children: [{ name: side === 1 ? "footR" : "footL", pos: [0, 0, -0.46], faces: box([0.13, 0.28, 0.1], [0, 0.06, 0.02], boots) }],
      },
    ],
  });
  return {
    name: "root",
    children: [{
      name: "hips", pos: [0, 0, 0.95],
      faces: box([0.4, 0.24, 0.2], [0, 0, 0.02], legs),
      children: [
        leg(1), leg(-1),
        {
          name: "torso", pos: [0, 0, 0.1],
          faces: [...box([0.46, 0.26, 0.5], [0, 0, 0.27], tunic), ...box([0.48, 0.28, 0.12], [0, 0, 0.02], "leather")],
          children: [
            arm(1), arm(-1),
            { name: "back", pos: [0, -0.15, 0.3] },
            {
              name: "headPivot", pos: [0, 0, 0.56],
              faces: cyl(0.06, 0.06, 0.1, [0, 0, 0], skin, 5, false),
              children: [{ name: "head", pos: [0, 0, 0.1], faces: sphere(0.17, [0, 0, 0.14], skin, 6, 4) }],
            },
          ],
        },
      ],
    }],
  };
}

const rad = Math.PI * 2;
const ease = (t: number): number => t * t * (3 - 2 * t);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
/** piecewise-linear keyframes over t in [0,1] */
export function keys(t: number, pts: Array<[number, number]>): number {
  if (t <= pts[0]![0]) return pts[0]![1];
  for (let i = 1; i < pts.length; i++) {
    if (t <= pts[i]![0]) { const [t0, v0] = pts[i - 1]!, [t1, v1] = pts[i]!; return lerp(v0, v1, ease((t - t0) / (t1 - t0))); }
  }
  return pts[pts.length - 1]![1];
}

export type AttackStyle = "slash" | "shoot" | "chop" | "thrust";

/** Shared walk / idle / death for the humanoid, plus a per-style attack. `carry` keeps the off-hand forward (shield, bow). */
export function humanoidPoses(style: AttackStyle, opt: { offhandForward?: number; twoHandedIdle?: boolean } = {}) {
  const off = opt.offhandForward ?? 0;
  const idle = (t: number): Pose => ({
    torso: { pos: [0, 0, Math.sin(t * rad) * 0.012] },
    shoulderL: { rot: [off, 0, 0] }, shoulderR: { rot: [opt.twoHandedIdle ? off : 0, 0, 0] },
    elbowL: { rot: [off ? 20 : 0, 0, 0] },
  });
  const walk = (t: number): Pose => {
    const p = t * rad, s = Math.sin(p), c = Math.cos(p);
    const knee = (ph: number): number => 6 + 38 * Math.max(0, Math.sin(ph + 1.2));
    return {
      root: { pos: [0, 0, Math.abs(Math.sin(p)) * 0.05] },
      hipR: { rot: [34 * s, 0, 0] }, hipL: { rot: [-34 * s, 0, 0] },
      kneeR: { rot: [knee(p + Math.PI), 0, 0] }, kneeL: { rot: [knee(p), 0, 0] },
      shoulderR: { rot: [-26 * s + (opt.twoHandedIdle ? off : 0), 0, 0] },
      shoulderL: { rot: [off ? off : 26 * s, 0, 0] },
      elbowL: { rot: [off ? 20 : 14, 0, 0] }, elbowR: { rot: [18, 0, 0] },
      torso: { rot: [4, 0, 5 * c] },
      hips: { rot: [0, 0, -4 * c] },
    };
  };
  const attack = (t: number): Pose => {
    switch (style) {
      case "slash": {
        const arm = keys(t, [[0, 10], [0.3, 165], [0.5, 40], [0.75, 55], [1, 10]]);
        const twist = keys(t, [[0, 0], [0.3, -18], [0.5, 22], [1, 0]]);
        const step = keys(t, [[0, 0], [0.4, 0], [0.55, 0.18], [1, 0]]);
        return {
          root: { pos: [0, step, 0] }, shoulderR: { rot: [arm, 0, 0] }, elbowR: { rot: [keys(t, [[0, 20], [0.3, 30], [0.5, 5], [1, 20]]), 0, 0] },
          shoulderL: { rot: [38 + off * 0.2, 0, 0] }, elbowL: { rot: [40, 0, 0] }, torso: { rot: [keys(t, [[0, 0], [0.3, -8], [0.5, 14], [1, 0]]), 0, twist] },
          hipR: { rot: [keys(t, [[0, 0], [0.5, 28], [1, 0]]), 0, 0] }, hipL: { rot: [keys(t, [[0, 0], [0.5, -18], [1, 0]]), 0, 0] },
          kneeL: { rot: [keys(t, [[0, 0], [0.5, 24], [1, 0]]), 0, 0] },
        };
      }
      case "chop": {
        const arm = keys(t, [[0, 10], [0.35, 160], [0.55, 45], [0.8, 50], [1, 10]]);
        return {
          shoulderR: { rot: [arm, 0, 0] }, shoulderL: { rot: [arm * 0.9, 0, 18] }, elbowR: { rot: [20, 0, 0] }, elbowL: { rot: [20, 0, 0] },
          torso: { rot: [keys(t, [[0, 0], [0.35, -10], [0.55, 24], [1, 0]]), 0, 0] },
          hipR: { rot: [keys(t, [[0, 0], [0.55, 20], [1, 0]]), 0, 0] }, hipL: { rot: [-12, 0, 0] }, root: { pos: [0, 0, keys(t, [[0, 0], [0.55, -0.1], [1, 0]])] },
        };
      }
      case "shoot": {
        const draw = keys(t, [[0, 0], [0.5, 1], [0.62, 1], [0.7, 0], [1, 0]]);
        return {
          shoulderL: { rot: [88, 0, 0] }, elbowL: { rot: [4, 0, 0] },
          shoulderR: { rot: [78 - 6 * draw, 0, 20 * draw] }, elbowR: { rot: [20 + 110 * draw, 0, 0] },
          torso: { rot: [0, 0, -12 * draw] }, head: { rot: [0, 0, 12 * draw] },
          hipR: { rot: [10, 0, 0] }, hipL: { rot: [-8, 0, 0] }, root: { pos: [0, -0.04 * draw, 0] },
        };
      }
      case "thrust": {
        const f = keys(t, [[0, 0], [0.3, -0.6], [0.55, 1], [0.8, 0.6], [1, 0]]);
        return {
          shoulderR: { rot: [60 + 30 * f, 0, 0] }, elbowR: { rot: [60 - 55 * Math.max(0, f), 0, 0] },
          shoulderL: { rot: [30, 0, 0] }, torso: { rot: [0, 0, 8 * f] }, root: { pos: [0, 0.1 * f, 0] },
        };
      }
    }
  };
  const die = (t: number): Pose => {
    const fall = keys(t, [[0, 0], [0.55, 1], [1, 1]]);
    return {
      root: { rot: [96 * fall - 6 * keys(t, [[0.55, 0], [0.7, 1], [1, 0]]), 0, 0], pos: [0, -0.1 * fall, 0.1 * fall] },
      shoulderR: { rot: [-40 * fall, 0, 35 * fall] }, shoulderL: { rot: [-30 * fall, 0, -35 * fall] },
      hipR: { rot: [-10 * fall, 0, 12 * fall] }, hipL: { rot: [14 * fall, 0, -12 * fall] },
      kneeR: { rot: [20 * fall, 0, 0] }, headPivot: { rot: [-20 * fall, 0, 0] },
    };
  };
  return { idle, walk, attack, die };
}
