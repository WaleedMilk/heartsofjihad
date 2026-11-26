import { type Game } from "./game";
import type { UI } from "./ui";
interface Alert {
    id: number;
    kind: string;
    text: string;
    tone: "bad" | "good" | "info";
    x?: number;
    y?: number;
    at: number;
}
/** Everything in the in-game HUD except the minimap, event banner and toast: resource bar, controls, scoreboard, selection and command card, queue, groups, alerts, hover card, pause, help. */
export declare class Hud {
    private game;
    private ui;
    private online;
    private sig;
    private slowAt;
    private resSig;
    private lastRes;
    private alerts;
    private alertSig;
    private nextAlert;
    private lastKind;
    private building;
    private idleSince;
    private heroWas;
    private fellShown;
    private groups;
    private lastGroup;
    paused: boolean;
    private helpOpen;
    private t0;
    private helpAuto;
    constructor(game: Game, ui: UI, online: boolean);
    togglePause(): void;
    toggleHelp(): void;
    private resign;
    setGroup(n: number): void;
    recallGroup(n: number): void;
    centreOn(ids: number[]): void;
    push(kind: string, text: string, tone?: Alert["tone"], x?: number, y?: number, gapMs?: number): void;
    private scan;
    frame(now: number): void;
    private slow;
    private tiles;
    /** True while a pointer is held down on the command card (the panel is not rebuilt meanwhile). */
    pressing: boolean;
    private panel;
    onClick(el: HTMLElement, e: MouseEvent): void;
    private hover;
}
export {};
