import { type CommanderId } from "@hoj/sim";
export declare const esc: (s: string) => string;
export { hexColor as teamHex } from "../config";
export declare const kitLine: (id: CommanderId) => string;
export declare const emblem: (id: CommanderId, size?: number) => string;
/** Segmented control; each option becomes a button carrying `attrs` plus data-v. */
export declare function seg(options: Array<[string, string]>, value: string, attrs: string, disabled?: boolean): string;
export declare function toggle(attrs: string, checked: boolean, label: string, hint?: string, disabled?: boolean): string;
/** The commander button used in every seat: roundel + name + one-line kit. */
export declare function commanderChip(value: string, attrs: string, can: boolean): string;
/** Handicap button text and the next value in the -30..+30 cycle (steps of 10). */
export declare const hcLabel: (h: number) => string;
export declare const hcNext: (h: number) => number;
export declare function closeCommanderPicker(): void;
/** Modal commander picker (mounted on <body>, so lobby re-renders do not close it). */
export declare function openCommanderPicker(o: {
    current: string;
    ids: CommanderId[];
    onPick: (v: string) => void;
}): void;
