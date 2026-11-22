import { type CommanderId } from "@hoj/sim";
/** Easter-egg commanders unlocked on this device (kept in localStorage). */
export declare function unlocked(): CommanderId[];
/** Everyone the player may pick: the public nine plus whatever they unlocked. */
export declare const pickable: () => CommanderId[];
/** Run one line typed into the settings terminal; returns the lines to print. */
export declare function runTerminal(line: string): string[];
