/** Looping noise-based ambient beds (wind, water, fire). Each bed only exists in the graph while its level is above 0. */
export interface AmbientLevels {
    wind: number;
    water: number;
    fire: number;
}
export declare class Ambient {
    private beds;
    private target;
    constructor(ctx: AudioContext, dest: AudioNode);
    set(levels: Partial<AmbientLevels>): void;
}
