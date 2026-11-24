export type SfxName = "click" | "select" | "order" | "build" | "trainDone" | "coin" | "chop" | "sword" | "arrow" | "death" | "bridgeBurn" | "ignite" | "collapse" | "sweep" | "ababil" | "ability" | "missileLaunch" | "blast" | "laser" | "floodWarn" | "flood" | "stormWarn" | "alert" | "error" | "win" | "lose" | "spearTap" | "shieldTap" | "toolClink" | "bowCreak" | "hoofClop" | "boatCreak" | "splash" | "timberGroan" | "citadelHit";
export declare const SFX: Record<SfxName, number[]>;
/** Extra variations per frequent event; the engine picks randomly among SFX[name] and these. */
export declare const SFX_VARIANTS: Partial<Record<SfxName, number[][]>>;
export interface SfxSeqNote {
    at: number;
    p: number[];
    gain?: number;
}
/**
 * Multi-layer / multi-note sounds. When a name is listed here the sequence is mixed into one buffer
 * (note onsets in seconds) instead of using SFX[name] / SFX_VARIANTS.
 */
export declare const SFX_SEQUENCES: Partial<Record<SfxName, SfxSeqNote[]>>;
