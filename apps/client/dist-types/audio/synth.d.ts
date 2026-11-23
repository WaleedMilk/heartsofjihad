import { type SfxName } from "../sfxData";
/** Pure sample generation (no WebAudio, runs in node): ZzFX-style synthesis plus sequence mixing. */
export declare const SR = 44100;
/** hard cap on any generated effect, in seconds */
export declare const MAX_SFX_SECONDS = 2.95;
/** One ZzFX parameter array -> samples. */
export declare function build(p: number[]): Float32Array;
/** Number of selectable variations for an effect (sequences have exactly one). */
export declare function variantCount(name: SfxName): number;
/** Sample data for effect `name`, variation index `variant` (0 = the base SFX entry). */
export declare function buildSfx(name: SfxName, variant?: number): Float32Array;
