import type { SfxName } from "../sfxData";
export type RoleAction = "select" | "order";
/** Non-verbal acknowledgement sounds per unit class: [sfx, delay seconds, relative volume]. */
type Cue = readonly [SfxName, number, number];
export declare const ROLE_CUES: Record<string, Record<RoleAction, Cue[]>>;
export declare function cuesFor(kind: string, action: RoleAction): readonly Cue[];
export {};
