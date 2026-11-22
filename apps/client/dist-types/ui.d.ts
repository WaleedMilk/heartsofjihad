import { type BuildingKind, type FormationKind } from "@hoj/sim";
import type { SimIn } from "@hoj/protocol";
import type { Application } from "pixi.js";
import type { Game } from "./game";
type Mode = {
    t: "none";
} | {
    t: "build";
    kind: BuildingKind;
} | {
    t: "road";
    tiles: Set<number>;
    painting: boolean;
} | {
    t: "torch";
} | {
    t: "ability";
} | {
    t: "attack";
};
export declare class UI {
    private game;
    private send;
    private app;
    private opts;
    mode: Mode;
    formation: FormationKind;
    private lastFacing;
    private drag;
    private shiftCmd;
    private lastClick;
    private rdrag;
    private held;
    private panelSig;
    private mmBase;
    private mmTick;
    private cursor;
    private lastRes;
    private hudAt;
    private resHtml;
    constructor(game: Game, send: (m: SimIn) => void, app: Application, opts: {
        sandbox: boolean;
        online?: boolean;
    });
    private cmd;
    private me;
    private issueMove;
    setFormation(f: FormationKind): void;
    private rightClick;
    private treeNear;
    private local;
    /** hover box + cursor: pointer on your own, crosshair on something you could attack */
    private updateHover;
    private cancelMode;
    private bindInput;
    private finishSelect;
    private placeBuilding;
    private paintRoad;
    private startTorch;
    private torchAt;
    /** the commander to command: the selected one, else mine */
    private heroUnit;
    private startAbility;
    private castAt;
    /** a deliberate attack order; the only way to strike a mosque, so a stray right-click can never call the Ababil */
    private attackAt;
    /** U: unload the selected boat, else leave the nearest Pyramid garrison */
    private leave;
    /** select-all shortcuts (also the buttons in the HUD) */
    selectGroup(which: "military" | "settlers" | "idle" | "all"): void;
    private demolish;
    private switchViewer;
    toast(msg: string): void;
    private panel;
    private bindMinimap;
    private drawMinimap;
    /** per-frame: camera keys, HUD refresh */
    frame(dtMs: number): void;
    attachScreenLayer(gr: import("pixi.js").Graphics): void;
    /** panel button clicks */
    onPanelClick(el: HTMLElement): void;
}
export {};
