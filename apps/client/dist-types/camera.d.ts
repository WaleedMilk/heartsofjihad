import type { Container } from "pixi.js";
export declare class Camera {
    private world;
    private worldW;
    private worldH;
    /** centre of view in world pixels */
    x: number;
    y: number;
    zoom: number;
    readonly minZoom = 0.3;
    readonly maxZoom = 2.5;
    constructor(world: Container, worldW: number, worldH: number);
    /** Screen px the map edge may be dragged inward, so the map's corners can clear the HUD (minimap, bottom bar, resource bar). */
    static readonly OVERSCROLL: {
        l: number;
        r: number;
        t: number;
        b: number;
    };
    apply(sw: number, sh: number): void;
    toWorld(sx: number, sy: number): {
        x: number;
        y: number;
    };
    toScreen(wx: number, wy: number): {
        x: number;
        y: number;
    };
    /** Zoom keeping the world point under (sx,sy) fixed. */
    zoomAt(sx: number, sy: number, factor: number, sw: number, sh: number): void;
    pan(dxScreen: number, dyScreen: number): void;
}
