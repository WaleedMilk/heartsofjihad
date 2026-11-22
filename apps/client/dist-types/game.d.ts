import { POINT_KINDS, type BuildingKind, type UnitKind } from "@hoj/sim";
import type { MapData, SnapMsg } from "@hoj/protocol";
import { Application, Container, Graphics, Sprite, Text } from "pixi.js";
import { Camera } from "./camera";
export interface UView {
    id: number;
    owner: number;
    kind: UnitKind;
    px: number;
    py: number;
    cx: number;
    cy: number;
    hp: number;
    flags: number;
    aimX: number;
    aimY: number;
    node: Container;
    body: Sprite;
    facing: number;
    animT0: number;
    /** performance.now() until which an out-of-sight enemy is shown as a ghost (0 = live) */
    ghostUntil: number;
    /** commander index+1 (0 = ordinary unit) and ability cooldown seconds left */
    hero: number;
    cd: number;
    /** commander name tag */
    label: Text | null;
}
export interface BView {
    id: number;
    owner: number;
    kind: BuildingKind;
    x: number;
    y: number;
    w: number;
    h: number;
    hp: number;
    maxHp: number;
    progress: number;
    qLen: number;
    qProg: number;
    flags: number;
    aimX: number;
    aimY: number;
    node: Container;
    stale: boolean;
    /** reveals the sprite from the ground up while under construction */
    mask: Graphics | null;
    lastDust: number;
}
export declare class Game {
    private app;
    readonly world: Container<import("pixi.js").ContainerChild>;
    readonly units: Map<number, UView>;
    readonly buildings: Map<number, BView>;
    camera: Camera;
    map: MapData;
    players: number;
    teams: number[];
    tiles: Uint8Array;
    blocked: Uint8Array;
    road: Uint8Array;
    vis: Uint8Array;
    explored: Uint8Array[];
    viewer: number;
    res: Float32Array;
    /** neutral capture points (POINT_FLOATS each) and per-player commander info */
    points: Float32Array;
    heroes: Float32Array;
    /** per gold vein: gold left, settlers assigned */
    veins: Float32Array;
    /** what the cursor is over (for the hover box) */
    hover: {
        k: "u" | "b" | "v";
        id: number;
    } | null;
    /** settlers, military per player (public) */
    pop: Int32Array;
    /** players whose Citadel we have seen fall (their start marker leaves the minimap) */
    fallen: Set<number>;
    tick: number;
    winner: number;
    wind: [number, number];
    selected: Set<number>;
    selectedBuilding: number | null;
    ghost: {
        kind: BuildingKind;
        tx: number;
        ty: number;
        ok: boolean;
    } | null;
    roadPreview: number[];
    lastSnapAt: number;
    private ground;
    private decals;
    private entities;
    private fire;
    private overlay;
    private pointGround;
    private pointNodes;
    private veinNodes;
    private fogSprite;
    private elevG;
    private raised;
    private fogCanvas;
    private fogTex;
    private treeArt;
    private treeSprites;
    private fireTiles;
    private decalTiles;
    private fx;
    /** big one-off effects: incoming missiles, blasts, laser beams */
    private bigFx;
    private shakeUntil;
    private toon;
    private fallingTrees;
    private corpses;
    private regrow;
    constructor(app: Application);
    loadAssets(teams: number): Promise<void>;
    init(map: MapData, players: number, teams: number[]): void;
    /** Elevation in world px at a tile-space point (plateaus are drawn raised). */
    elev(x: number, y: number): number;
    /** Screen point -> ground world point, undoing the raise of plateau surfaces. */
    toGround(sx: number, sy: number): {
        x: number;
        y: number;
    };
    goHome(): void;
    /** After a reconnect the server sends the current map: apply any terrain changes we missed. */
    resync(tiles: Uint8Array): void;
    setViewer(p: number): void;
    teamOf(owner: number): number;
    isMine(owner: number): boolean;
    isVisible(tx: number, ty: number): boolean;
    applySnap(m: SnapMsg): void;
    private removeBuilding;
    private recomputeBlocked;
    private setTile;
    private drawDecals;
    /** the sprite set for a unit; some commanders (the easter eggs) have their own look */
    private unitArt;
    private makeUnit;
    private spawnCorpse;
    private makeBuilding;
    tileCode(tx: number, ty: number): number;
    worldToTile(sx: number, sy: number): {
        tx: number;
        ty: number;
    };
    maxHp(v: UView): number;
    /** my commander, if on the field */
    myHero(): UView | null;
    /** nearest neutral capture point within `r` tiles of (x, y) */
    pointNear(x: number, y: number, r: number): {
        id: number;
        kind: (typeof POINT_KINDS)[number];
        x: number;
        y: number;
        team: number;
    } | null;
    /** vein stock bars, digger pips, dimming as they run dry, hover ring */
    private frameVeins;
    private framePoints;
    /** colour of the team that player `team`'s first member plays as */
    private teamColor;
    /** a commander is a banner unit: gold ring underfoot and a small, light standard floating well above the head */
    private heroMark;
    unitPos(v: UView, t?: number): {
        x: number;
        y: number;
    };
    mineUnits(): UView[];
    selectedUnits(): UView[];
    /** click-box of a unit in screen space: an ellipse around its body (bigger for mounts, siege and commanders) */
    hitBox(v: UView): {
        cx: number;
        cy: number;
        rx: number;
        ry: number;
    };
    pickUnit(sx: number, sy: number, mineOnly: boolean): UView | null;
    /** index of the gold vein under a world point (tiles), or -1 */
    veinAt(x: number, y: number): number;
    buildingAtTile(tx: number, ty: number): BView | null;
    placeOk(kind: BuildingKind, tx: number, ty: number): boolean;
    frame(): void;
    private drawBigFx;
    private hpBar;
    private flame;
    private attackFx;
    isForestTile(tx: number, ty: number): boolean;
}
