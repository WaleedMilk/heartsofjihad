/**
 * Easter-egg content: unlockable commanders and the cheat codes that unlock them (typed into the
 * terminal in the Settings menu). Codes are stored lower-case with spaces removed.
 */
import type { CommanderId } from "./commanders";

/**
 * TODO(before ship): choose the Agent's real name. This one string is the only place it is set; the commander
 * card, name tag, tooltips and toasts all read it. (Project memory also has a reminder about this.)
 */
export const AGENT_NAME = "Benjamin Netanyahu";

export interface SecretDef {
  /** the commander this unlocks */
  commander: CommanderId;
  /** accepted cheat codes (case/space-insensitive) */
  codes: readonly string[];
  /** what the terminal prints on success */
  message: string;
}

export const SECRETS: readonly SecretDef[] = [
  { commander: "agent", codes: ["thematrix", "mrsmith", "agent"], message: "Access granted. A man in a suit has entered the building." },
  { commander: "ahmadRaza", codes: ["youshallnotpass", "fly,youfools", "ahmadrazakhan"], message: "A wizard is never late. Nor is he early." },
];

export const normalizeCode = (s: string): string => s.toLowerCase().replace(/\s+/g, "");

/** The commander a cheat code unlocks, or null. */
export function unlockFor(code: string): SecretDef | null {
  const c = normalizeCode(code);
  return SECRETS.find((s) => s.codes.includes(c)) ?? null;
}

export const SECRET_COMMANDERS: readonly CommanderId[] = SECRETS.map((s) => s.commander);
