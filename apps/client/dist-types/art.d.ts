import type { MapData } from "@hoj/protocol";
import { Texture } from "pixi.js";
import { type MapTheme } from "./terrainRender";
export type { MapTheme } from "./terrainRender";
export declare const hash01: (i: number, k: number) => number;
export interface SpriteTex {
    tex: Texture;
    ax: number;
    ay: number;
}
export interface TreeArt {
    alive: SpriteTex[];
    burnt: SpriteTex[];
    stump: SpriteTex;
}
export declare function makeTreeArt(theme?: MapTheme): TreeArt;
export interface TreeSpot {
    tile: number;
    x: number;
    y: number;
    v: number;
    s: number;
}
/** Scatter 2-3 trees per forest tile with jitter, thinned by noise so groves have clearings and ragged edges (and by theme density for sparse palm/scrub maps). */
export declare function placeTrees(map: MapData, theme?: MapTheme): TreeSpot[];
export declare function makePeakArt(seed: number): SpriteTex[];
export interface PeakSpot {
    x: number;
    y: number;
    v: number;
    s: number;
}
/** Poisson-ish scatter of peaks over mountain tiles: bigger toward the interior, smaller on the foothills. */
export declare function placePeaks(map: MapData): PeakSpot[];
/** world-pixel y used for depth sorting */
export declare const sortY: (tileY: number) => number;
