import type { SfxName } from "../sfxData";

export type RoleAction = "select" | "order";

/** Non-verbal acknowledgement sounds per unit class: [sfx, delay seconds, relative volume]. */
type Cue = readonly [SfxName, number, number];
const TOOL: Record<RoleAction, Cue[]> = { select: [["toolClink", 0, 1]], order: [["toolClink", 0, 1], ["chop", 0.09, 0.45]] };
const SPEAR: Record<RoleAction, Cue[]> = { select: [["spearTap", 0, 1]], order: [["spearTap", 0, 1], ["shieldTap", 0.07, 0.7]] };
const SHIELD: Record<RoleAction, Cue[]> = { select: [["shieldTap", 0, 1]], order: [["shieldTap", 0, 1], ["spearTap", 0.08, 0.7]] };
const BOW: Record<RoleAction, Cue[]> = { select: [["bowCreak", 0, 1]], order: [["bowCreak", 0, 1], ["click", 0.14, 0.6]] };
const HORSE: Record<RoleAction, Cue[]> = { select: [["hoofClop", 0, 0.9]], order: [["hoofClop", 0, 1], ["order", 0.2, 0.4]] };
const BOAT: Record<RoleAction, Cue[]> = { select: [["boatCreak", 0, 1]], order: [["boatCreak", 0, 1], ["splash", 0.15, 0.7]] };
const SIEGE: Record<RoleAction, Cue[]> = { select: [["timberGroan", 0, 0.9]], order: [["timberGroan", 0, 1], ["build", 0.2, 0.4]] };

export const ROLE_CUES: Record<string, Record<RoleAction, Cue[]>> = {
  settler: TOOL,
  infantry: SHIELD,
  spearman: SPEAR,
  archer: BOW,
  cavalry: HORSE,
  knight: HORSE,
  boat: BOAT,
  mangonel: SIEGE,
};

export function cuesFor(kind: string, action: RoleAction): readonly Cue[] {
  return (ROLE_CUES[kind] ?? SHIELD)[action];
}
