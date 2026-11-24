import { COMMANDER_IDS, SECRETS, SECRET_COMMANDERS, unlockFor, type CommanderId } from "@hoj/sim";

const KEY = "hoj-unlocked";

/** Easter-egg commanders unlocked on this device (kept in localStorage). */
export function unlocked(): CommanderId[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "[]") as string[];
    return SECRET_COMMANDERS.filter((c) => raw.includes(c));
  } catch { return []; }
}
function save(list: CommanderId[]): void {
  try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* storage unavailable: unlock lasts until reload */ }
}
const MET = "hoj-met";
/** Commanders this player has played with or against (their codex entry unlocks). */
export function met(): string[] {
  try { return JSON.parse(localStorage.getItem(MET) ?? "[]") as string[]; } catch { return []; }
}
export function markMet(ids: string[]): void {
  const have = met();
  const next = [...new Set([...have, ...ids.filter(Boolean)])];
  if (next.length === have.length) return;
  try { localStorage.setItem(MET, JSON.stringify(next)); } catch { /* storage unavailable */ }
}
/** Everyone the player may pick: the public nine plus whatever they unlocked. */
export const pickable = (): CommanderId[] => [...COMMANDER_IDS, ...unlocked()];

/** Run one line typed into the settings terminal; returns the lines to print. */
export function runTerminal(line: string): string[] {
  const text = line.trim();
  if (!text) return [];
  const [cmd = "", ...rest] = text.split(/\s+/);
  switch (cmd.toLowerCase()) {
    case "help":
      return ["Commands:", "  unlock <code>   enter a cheat code (or just type the code)", "  list            show what you have unlocked", "  lock all        forget every unlock on this device", "  clear           clear the screen"];
    case "list": {
      const u = unlocked();
      return u.length ? [`Unlocked: ${u.join(", ")}`] : ["Nothing unlocked yet."];
    }
    case "lock":
      if (rest[0]?.toLowerCase() === "all") { save([]); return ["All easter eggs locked again."]; }
      return ["usage: lock all"];
    case "clear": return ["\u0000clear"];
    default: {
      const code = cmd.toLowerCase() === "unlock" ? rest.join(" ") : text;
      const s = unlockFor(code);
      if (!s) return [`${cmd}: unknown command or code. Type help.`];
      const have = unlocked();
      if (have.includes(s.commander)) return ["Already unlocked."];
      save([...have, s.commander]);
      return [s.message, `Commander unlocked: ${s.commander}. Find them in the commander lists.`];
    }
  }
}
void SECRETS;
