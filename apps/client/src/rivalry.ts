/**
 * Head-to-head record against people you have played online, kept in this browser only (localStorage `hoj-h2h`).
 * Names are not identities: anyone can type any name, so this is a friendly tally, not a ranking.
 */
type Tally = { w: number; l: number };

let cache: Record<string, Tally> | null = null;
const read = (): Record<string, Tally> => {
  if (!cache) { try { cache = JSON.parse(localStorage.getItem("hoj-h2h") ?? "{}") as Record<string, Tally>; } catch { cache = {}; } }
  return cache;
};
const keyOf = (name: string): string => name.trim().toLowerCase();
const isAi = (name: string): boolean => /^ai\b/i.test(name.trim()) || name.trim() === "";

/** Add a result against each named human opponent (win = you won, loss = they won). Draws are not counted. */
export function recordRivals(opponents: string[], won: boolean): void {
  const all = read();
  for (const n of new Set(opponents.filter((o) => !isAi(o)).map(keyOf))) {
    const t = (all[n] ??= { w: 0, l: 0 });
    if (won) t.w++; else t.l++;
  }
  try { localStorage.setItem("hoj-h2h", JSON.stringify(all)); } catch { /* storage unavailable */ }
}

/** One short line for the lobby, or "" when you have never met. */
export function rivalLine(name: string): string {
  if (isAi(name)) return "";
  const t = read()[keyOf(name)];
  if (!t || t.w + t.l === 0) return "";
  return t.w === t.l ? `tied ${t.w}-${t.l}` : t.w > t.l ? `you lead ${t.w}-${t.l}` : `they lead ${t.l}-${t.w}`;
}
