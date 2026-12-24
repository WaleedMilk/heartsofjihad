/** Remappable keyboard bindings. Defaults here; the player's changes live in localStorage ("hoj-keys"). */
export interface KeyAction { id: string; label: string; def: string }

export const KEY_ACTIONS: readonly KeyAction[] = [
  { id: "attack", label: "Attack-move", def: "c" },
  { id: "stop", label: "Stop", def: "x" },
  { id: "formation", label: "Cycle formation", def: "z" },
  { id: "stance", label: "Brace / shield stance", def: "b" },
  { id: "torch", label: "Torch", def: "f" },
  { id: "ability", label: "Commander ability", def: "q" },
  { id: "power1", label: "Leader power 1", def: "r" },
  { id: "power2", label: "Leader power 2", def: "t" },
  { id: "soldiers", label: "Select soldiers", def: "e" },
  { id: "settlers", label: "Select settlers", def: "v" },
  { id: "idle", label: "Select idle settlers", def: "i" },
  { id: "unload", label: "Unload / leave pyramid", def: "u" },
  { id: "pause", label: "Pause (offline)", def: "p" },
  { id: "centre", label: "Centre on selection", def: "." },
  { id: "home", label: "Go home", def: "h" },
  { id: "camUp", label: "Camera up", def: "w" },
  { id: "camDown", label: "Camera down", def: "s" },
  { id: "camLeft", label: "Camera left", def: "a" },
  { id: "camRight", label: "Camera right", def: "d" },
];

const STORE = "hoj-keys";
const read = (): Record<string, string> => {
  try { return JSON.parse(localStorage.getItem(STORE) ?? "{}") as Record<string, string>; } catch { return {}; }
};
let cache: Record<string, string> | null = null;
const load = (): Record<string, string> => (cache ??= read());

export const keyFor = (id: string): string => load()[id] ?? KEY_ACTIONS.find((a) => a.id === id)?.def ?? "";
/** Which action a pressed key triggers (null if none). */
export function actionFor(key: string): string | null {
  for (const a of KEY_ACTIONS) if (keyFor(a.id) === key) return a.id;
  return null;
}
/** Display form of a key: single letters upper-case. */
export const keyLabel = (id: string): string => { const k = keyFor(id); return k.length === 1 ? k.toUpperCase() : k.replace(/^arrow/, "").replace(/^./, (c) => c.toUpperCase()); };

/** Rebind; returns the action that already owns the key (and changes nothing) or null on success. */
export function rebind(id: string, key: string): string | null {
  const clash = KEY_ACTIONS.find((a) => a.id !== id && keyFor(a.id) === key);
  if (clash) return clash.label;
  const m = { ...load(), [id]: key };
  cache = m;
  try { localStorage.setItem(STORE, JSON.stringify(m)); } catch { /* storage unavailable */ }
  return null;
}
export function resetKeys(): void {
  cache = {};
  try { localStorage.removeItem(STORE); } catch { /* storage unavailable */ }
}
/** Keys that always keep their meaning, so they can't be assigned: digits are control groups, plus Escape/Tab/Space/Delete. */
export const RESERVED = new Set(["escape", "tab", " ", "delete", "backspace", "1", "2", "3", "4", "5", "6", "7", "8", "9", "0"]);
