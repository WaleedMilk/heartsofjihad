import type { MapData } from "@hoj/protocol";
export type MapTheme = "steppe" | "hattin" | "alamut" | "granada" | "cairo" | "baghdad" | "constantinople" | "merv" | "raqqa";
/** Pixels per tile in the baked terrain texture (drawn at TILE px per tile with linear filtering). */
export declare const PX = 20;
export declare const ELEV_PX: number;
/** Smooth 0..1 raised-ness of the map (plateau = 1, ground = 0), shared by the baker and by entity placement. */
export declare function raisedGrid(map: MapData): Float32Array;
/** Elevation in world pixels at a tile-space position, 0 on the ground and ELEV_PX on a plateau; ramps blend smoothly. */
export declare function elevationAt(grid: Float32Array, w: number, h: number, x: number, y: number): number;
/** Fallback theme when the caller passes none: the `?map=` query param (so previews work before the caller is wired), else steppe. */
export declare function defaultTheme(): MapTheme;
export declare function bakeTerrain(map: MapData, theme?: MapTheme): {
    ground: HTMLCanvasElement;
    top: HTMLCanvasElement;
};
