import type { V3 } from "./math";

export interface Face {
  pts: V3[];
  mat: string;
  /** render both sides (cloth, thin plates) */
  double?: boolean;
}
export interface Mat {
  color: string;
  /** tinted with the player colour at runtime (rendered as a white-shaded layer) */
  team?: boolean;
  /** 0..1: how much this ignores lighting (e.g. glowing gold) */
  glow?: number;
}
/** A joint in the skeleton. `pos`/`rot` are the rest transform relative to the parent; faces are in the part's own space. */
export interface Part {
  name?: string;
  pos?: V3;
  rot?: V3;
  faces?: Face[];
  children?: Part[];
}
/** Additive adjustments per named part. `root` moves/rotates the whole model. */
export type Pose = Record<string, { rot?: V3; pos?: V3 }>;

export interface UnitModel {
  kind: "unit";
  id: string;
  /** frame size in pixels at 2x (displayed at 0.5) */
  frame: number;
  /** pixels per model unit */
  scale: number;
  /** y position of the feet within the frame, 0..1 */
  feet?: number;
  root: Part;
  mats: Record<string, Mat>;
  poses: {
    idle: (t: number) => Pose;
    walk: (t: number) => Pose;
    attack: (t: number) => Pose;
    die: (t: number) => Pose;
  };
  /** shadow ellipse radii in model units (default 0.5 x 0.3) */
  shadow?: { rx: number; ry: number };
}
export interface BuildingModel {
  kind: "building";
  id: string;
  /** frame size (w,h) in pixels at 2x */
  frame: [number, number];
  scale: number;
  feet?: number;
  /** viewing heading, default 90 (south, front toward the camera) */
  heading?: number;
  root: Part;
  mats: Record<string, Mat>;
  shadow?: { rx: number; ry: number };
}
export type AnyModel = UnitModel | BuildingModel;

export const ANIMS = ["idle", "walk", "attack", "die"] as const;
export type AnimName = (typeof ANIMS)[number];
export const ANIM_FRAMES: Record<AnimName, number> = { idle: 1, walk: 8, attack: 6, die: 6 };
export const ANIM_FPS: Record<AnimName, number> = { idle: 4, walk: 10, attack: 12, die: 8 };
export const DIRS = 8;
