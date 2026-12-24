import { type BuildingKind, type Command, type FormationKind } from "@hoj/sim";
import type { SimIn } from "@hoj/protocol";
import type { Application, Graphics } from "pixi.js";
import { Hud } from "./hud";
import { type Game } from "./game";
type Mode = {
    t: "none";
} | {
    t: "build";
    kind: BuildingKind; /** Alp Arslan's yurt trains unpacking a Citadel, not settlers building */
    settle?: boolean;
} | {
    t: "road";
    tiles: Set<number>;
    painting: boolean;
} | {
    t: "torch";
} | {
    t: "ability";
} | {
    t: "power";
    slot: number;
} | {
    t: "attack";
};
export declare class UI {
    private game;
    readonly send: (m: SimIn) => void;
    private app;
    readonly opts: {
        sandbox: boolean;
        online?: boolean;
    };
    private uiG;
    private pingsDrawn;
    mode: Mode;
    formation: FormationKind;
    private lastFacing;
    private drag;
    private shiftCmd;
    /** touch: active fingers by pointer id, and the single-finger tap/pan in progress */
    private fingers;
    private tap;
    private lastClick;
    private rdrag;
    private held;
    panelSig: string;
    private mmBase;
    private mmTick;
    private cursor;
    lastMoveAt: number;
    hud: Hud;
    private zoomGoal;
    private lastAlertAt;
    private end;
    /** watching an online match: Tab cycles whose view the server sends */
    spectator: boolean;
    /** my own seat online (the viewer changes when I follow someone else) */
    ownSeat: number;
    /** spectating, or knocked out online: Tab follows other players */
    watching(): boolean;
    constructor(game: Game, send: (m: SimIn) => void, app: Application, opts: {
        sandbox: boolean;
        online?: boolean;
    });
    get cursorPos(): {
        x: number;
        y: number;
    };
    cmd(c: Command): void;
    me(): number;
    private issueMove;
    setFormation(f: FormationKind): void;
    private rightClick;
    private treeNear;
    private local;
    /** hover box + cursor: pointer on your own, crosshair on something you could attack */
    private updateHover;
    /** B: dig the selected spearmen / shieldmen in, or stand them down if any are dug in. */
    toggleStance(): void;
    /** Harun's Hire switch: train tiles hire at once for a premium instead of queueing */
    hire: boolean;
    private ghostOk;
    cancelMode(): void;
    private bindInput;
    private commitRoad;
    private touchDown;
    private touchMove;
    private touchUp;
    private finishSelect;
    private placeBuilding;
    private paintRoad;
    startTorch(): void;
    private torchAt;
    /** the commander to command: the selected one, else mine */
    heroUnit(): ReturnType<Game["myHero"]>;
    startAbility(): void;
    /** a leader power: army-wide ones go at once, ground and building ones wait for a click */
    startPower(slot: number): void;
    private castPowerAt;
    private castAt;
    /** a deliberate attack order; the only way to strike a mosque, so a stray right-click can never call the Ababil */
    private attackAt;
    /** U: unload the selected boat, else leave the nearest Pyramid garrison */
    private leave;
    /** select-all shortcuts (also the buttons in the HUD) */
    selectGroup(which: "military" | "settlers" | "idle" | "all"): void;
    demolish(): void;
    private switchViewer;
    toast(msg: string): void;
    private bindMinimap;
    private drawMinimap;
    /** per-frame: camera keys, HUD refresh */
    frame(dtMs: number): void;
    private selSig;
    /** a soft knock whenever the selection changes to something */
    private selectionSound;
    /** Flood / sandstorm notice across the top of the screen. */
    private eventBar;
    private audioAt;
    private intensity;
    /** once a second: how loud the fire, water and wind beds are here, and how hot the fighting is */
    private audioTick;
    toggleAttack(): void;
    private edgeVec;
    /** pan when the pointer rests against the window edge (switch off in Settings > Graphics) */
    private edgeScroll;
    private zoomAnchor;
    /** wheel zoom is eased: the wheel adds to a goal that the camera glides toward */
    private zoomEase;
    /** "Under attack" alert, throttled by the HUD; the ping itself is drawn by drawPings. */
    private alert;
    /** Pulsing red rings on a transparent canvas over the minimap, redrawn every frame so the pulse is smooth. */
    private drawPings;
    attachScreenLayer(gr: Graphics): void;
    /** panel button clicks */
    onPanelClick(el: HTMLElement): void;
}
export {};
