import { type CommanderId } from "@hoj/sim";
/** Easter-egg commanders unlocked on this device (kept in localStorage). */
export declare function unlocked(): CommanderId[];
/** Commanders this player has played with or against (their codex entry unlocks). */
export declare function met(): string[];
export declare function markMet(ids: string[]): void;
/** Everyone the player may pick: the public nine plus whatever they unlocked. */
export declare const pickable: () => CommanderId[];
/** Run one line typed into the settings terminal; returns the lines to print. */
export declare function runTerminal(line: string): string[];
