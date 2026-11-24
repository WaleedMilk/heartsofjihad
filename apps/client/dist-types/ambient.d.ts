import { Container } from "pixi.js";
/** Ambient effects default on, except on touch screens (battery); Settings > Graphics toggles them. */
export declare function ambientOn(): boolean;
/**
 * Cheap atmosphere: cloud shadows drifting with the wind, and sparkles on open water. No gameplay effect, capped work per frame.
 */
export declare class Ambient {
    private mapW;
    private mapH;
    private clouds;
    private glints;
    private water;
    private last;
    enabled: boolean;
    /** add this to the world, between the units and the fire effects */
    readonly layer: Container<import("pixi.js").ContainerChild>;
    constructor(mapW: number, mapH: number, tiles: Uint8Array);
    frame(now: number, wind: [number, number], view: {
        x0: number;
        y0: number;
        x1: number;
        y1: number;
    }): void;
}
