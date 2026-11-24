/** Remappable keyboard bindings. Defaults here; the player's changes live in localStorage ("hoj-keys"). */
export interface KeyAction {
    id: string;
    label: string;
    def: string;
}
export declare const KEY_ACTIONS: readonly KeyAction[];
export declare const keyFor: (id: string) => string;
/** Which action a pressed key triggers (null if none). */
export declare function actionFor(key: string): string | null;
/** Display form of a key: single letters upper-case. */
export declare const keyLabel: (id: string) => string;
/** Rebind; returns the action that already owns the key (and changes nothing) or null on success. */
export declare function rebind(id: string, key: string): string | null;
export declare function resetKeys(): void;
/** Keys that always keep their meaning, so they can't be assigned: digits are control groups, plus Escape/Tab/Space/Delete. */
export declare const RESERVED: Set<string>;
