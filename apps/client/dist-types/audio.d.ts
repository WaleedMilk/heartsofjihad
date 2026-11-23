/**
 * Sound engine: ZzFX-style synthesised effects (sfxData.ts, audio/synth.ts), looping ambient beds
 * (audio/ambient.ts) and layered procedural Hijaz music (audio/music.ts). No audio files.
 *
 * API (all safe to call before unlock(); they are no-ops or are applied once the context exists):
 *   audio.unlock()                          call from the first click/key (unchanged)
 *   audio.prefs / audio.save() / audio.apply()   unchanged ({master, sfx, music, musicOn})
 *   audio.play(name, vol = 1, pan = 0)      NEW pan -1..1 (left..right; ignored where StereoPannerNode is missing).
 *                                           Picks randomly among SFX_VARIANTS, +/-8% pitch, per-effect rate limit,
 *                                           voice cap (28), master limiter. Win/lose/floodWarn/etc. are multi-note sequences.
 *   audio.playRole(kind, action, vol = 1, pan = 0)   NEW non-verbal ack stingers. kind: "settler" | "infantry" | "archer" |
 *                                           "cavalry" | "boat" | "spearman" | "knight" | "mangonel" (unknown kinds act as
 *                                           infantry; commanders pass their body kind). action: "select" | "order".
 *   audio.setAmbient({ wind, water, fire }) NEW levels 0..1 (partial ok); fades ~1 s, graph is stopped at 0.
 *   audio.setIntensity(0..1)                NEW music crossfade: 0 peace, ~0.5 tension, 1 battle (eased ~4 s). Call about
 *                                           once a second from fighting-on-screen. Music respects prefs.musicOn / music.
 * New SfxName values: spearTap, shieldTap, toolClink, bowCreak, hoofClop, boatCreak, splash, timberGroan (used by playRole,
 * also playable directly). Changed sounds: win, lose (stings), floodWarn (horn blast), stormWarn (rumble), flood, blast (heavier).
 */
import { type SfxName } from "./sfxData";
import { build } from "./audio/synth";
import { type RoleAction } from "./audio/roles";
import { type AmbientLevels } from "./audio/ambient";
export { build };
export type { SfxName, RoleAction, AmbientLevels };
interface Prefs {
    master: number;
    sfx: number;
    music: number;
    musicOn: boolean;
}
declare class AudioEngine {
    prefs: Prefs;
    private ctx;
    private out;
    private sfxBus;
    private musicBus;
    private cache;
    private last;
    private voices;
    private ambient;
    private music;
    private pendingAmbient;
    private pendingIntensity;
    constructor();
    /** Browsers only allow audio after a gesture: call this from the first click or key press. */
    unlock(): void;
    save(): void;
    /** Music is switched off for now; flip to true to bring it back. */
    private static readonly MUSIC_ENABLED;
    private musicAudible;
    apply(immediate?: boolean): void;
    private buffer;
    /** Play an effect; `vol` (0..1) lets distant events be quieter, `pan` (-1..1) places it in the stereo field. */
    play(name: SfxName, vol?: number, pan?: number, delay?: number): void;
    /** Non-verbal acknowledgement for a unit class (tool clink, spear tap, bow creak, hoof clop, boat creak, timber groan). */
    playRole(kind: string, action: RoleAction, vol?: number, pan?: number): void;
    /** Ambient bed levels 0..1 (partial ok); fades smoothly and costs nothing at 0. */
    setAmbient(levels: Partial<AmbientLevels>): void;
    /** Music intensity 0 (peace) .. 1 (battle), crossfaded smoothly. */
    setIntensity(v: number): void;
}
export declare const audio: AudioEngine;
