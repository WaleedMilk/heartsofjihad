import { type PointKind } from "@hoj/sim";
import type { Graphics } from "pixi.js";
/** Static ruin art, drawn once around (0,0) at the point's ground centre; `flag` is the holder's colour. */
export declare function drawPointArt(g: Graphics, kind: PointKind, flag: number | null, looted: boolean, bare?: boolean): void;
/** Ground ring, capture progress and (for mosques) the Ababil flock. Cleared and redrawn every frame. */
export declare function drawPointGround(g: Graphics, x: number, y: number, kind: PointKind, holder: number | null, claim: number | null, prog: number, swarm: boolean, now: number, seed: number, garrison?: number): void;
