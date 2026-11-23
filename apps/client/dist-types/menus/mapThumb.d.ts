export interface Thumb {
    src: HTMLCanvasElement;
    starts: Array<{
        x: number;
        y: number;
    }>;
    w: number;
    h: number;
    badges: string[];
}
/** Cached thumbnail data, or null while it is still being built. */
export declare function thumbFor(id: string, players: number): Thumb | null;
/** Paint every `canvas[data-thumb]` under root; builds missing thumbnails one per tick, selected map first. */
export declare function paintThumbs(root: HTMLElement, players: number, firstId?: string): void;
export declare const MAP_LIST: readonly import("@hoj/sim").MapDef[];
