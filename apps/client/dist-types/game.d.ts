import { POINT_KINDS, type BuildingKind, type CommanderId, type UnitKind } from "@hoj/sim";
import { type MapData, type SnapMsg } from "@hoj/protocol";
import { Application, Container, Graphics, Sprite, Text } from "pixi.js";
import { Camera } from "./camera";
import { Effects } from "./fx";
import { type MapTheme } from "./terrainRender";
/** Bracing up or braced (a spearman or shieldman that is digging in or dug in): the state the Brace button toggles. */
export declare const isBraced: (u: {
    flags: number;
}) => boolean;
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
    /** hero name plate behind the label, and the end of the white hit flash */
    plate: Graphics | null;
    flashUntil: number;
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
    /** an Armoury's upgrade in progress (`UPGRADE_IDS`), else null; its progress is `qProg` */
    research: string | null;
    /** queued unit kinds, head first */
    queue: UnitKind[];
    /** damage overlay sprite (swapped by health) and the footprint class used to pick it */
    dmg: Sprite | null;
    dmgStage: number;
    /** wooden scaffold shown while under construction */
    scaf: Sprite | null;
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
        k: "u" | "b" | "v" | "p";
        id: number;
    } | null;
    /** settlers, military per player (public) */
    pop: Int32Array;
    /** players whose Citadel we have seen fall (their start marker leaves the minimap) */
    fallen: Set<number>;
    /** the viewer's finished upgrades, as bits by index in UPGRADE_IDS */
    upgrades: number;
    hasUpgrade(id: string): boolean;
    /** player names by seat (set by the lobby online, "You"/"AI n" offline); falls back to the colour name */
    names: string[];
    /** false when the Fire match option is off: no torching (set from the ready message) */
    fireOn: boolean;
    /** the viewer's leader power cooldowns in seconds (from the snapshot; empty with no leader) */
    powerCd: number[];
    /** Firestorm blazes in sight: x, y, radius, seconds left (four numbers each) */
    blazes: number[];
    /** people watching the match without a seat (online only) */
    spectators: number;
    /** HTML-safe display name of a player seat */
    nameOf(p: number): string;
    /** the leader a player picked (from the snapshot), or null for none */
    commanderOf(p: number): CommanderId | null;
    tick: number;
    winner: number;
    /** player wearing the crown (clear leader), -1 = nobody */
    leader: number;
    /** King of the Hill: seconds banked per team (empty when off) */
    hold: number[];
    /** post-match summary (arrives with the winning snapshot) and the flood / sandstorm state */
    report: SnapMsg["report"] | undefined;
    env: SnapMsg["env"];
    /** recent attacks on our units/buildings, for the minimap ping and the "jump to the fight" key */
    pings: Array<{
        x: number;
        y: number;
        at: number;
    }>;
    lastPing: {
        x: number;
        y: number;
    } | null;
    onAlert: ((x: number, y: number) => void) | null;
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
    /** additive glow for flames and embers */
    private fireAdd;
    readonly effects: Effects;
    /** where each unit we ordered was sent, drawn as a faint line while it travels */
    orderTargets: Map<number, {
        x: number;
        y: number;
        kind: "move" | "attack" | "gather";
    }>;
    private overlay;
    /** borders: faint team tint plus an edge line, redrawn only when a Citadel or flag appears or falls */
    private borderG;
    private ambient;
    private citadelHitAt;
    private terr;
    private pointGround;
    private pointNodes;
    private veinNodes;
    private fogSprite;
    private elevG;
    private raised;
    /** flood warning pulses and the sandstorm, redrawn every frame */
    private eventG;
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
    private fogImg;
    private fordTiles;
    private stormKey;
    private stormCells;
    private toon;
    private fallingTrees;
    private corpses;
    private regrow;
    constructor(app: Application);
    /** Load only what this match needs: the first `teams` colours, and the sprite sets of the commanders in play ("all" for online, where seats pick on the server). */
    loadAssets(teams: number, commanders: ReadonlyArray<string | null> | "all"): Promise<void>;
    init(map: MapData, players: number, teams: number[], theme?: MapTheme): void;
    /** Elevation in world px at a tile-space point (plateaus are drawn raised). */
    elev(x: number, y: number): number;
    /** Screen point -> ground world point, undoing the raise of plateau surfaces. */
    toGround(sx: number, sy: number): {
        x: number;
        y: number;
    };
    goHome(): void;
    /** After a reconnect the server sends the current map: apply any terrain changes we missed. */
    /** Fold the server's explored map for a viewer into ours: a rejoining player keeps the terrain they had already scouted. */
    mergeExplored(seat: number, bits: string): void;
    /** Catch up after a reconnect or a late join: terrain and roads changed while we were not listening. */
    resync(tiles: Uint8Array, roads?: number[]): void;
    setViewer(p: number): void;
    /** 0..1 loudness of something happening at a tile, by distance from where the camera is looking. */
    private near;
    private eventSound;
    /** An attack on our stuff: merge into a recent nearby ping, otherwise raise a new one (and the alert). */
    private ping;
    queueOf(buildingId: number): UnitKind[];
    /** rally points we set this session (the snapshot does not carry them), drawn as flags */
    rallies: Map<number, {
        x: number;
        y: number;
    }>;
    teamOf(owner: number): number;
    isMine(owner: number): boolean;
    isVisible(tx: number, ty: number): boolean;
    applySnap(m: SnapMsg): void;
    /** Cracks and soot overlays at under 66% and under 33% health. */
    private updateDamage;
    /** Rubble where a building stood, fading away after a while. */
    private leaveRubble;
    private rubble;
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
    /** Paper-coloured gradient strips just inside the map border, over fog and terrain, so the edge fades into the paper background. */
    private addPaperEdge;
    pointById(id: number): ReturnType<Game["pointNear"]>;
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
    /** Enemy Citadels and flags the server says we have explored (restored after a reconnect); dropped once we see the spot is empty. */
    private remembered;
    rememberSources(list: number[]): void;
    /** Border grid from the Citadels and flags we know of (our own are exact; enemy ones where we have seen them). */
    private refreshTerritory;
    /** Is this tile inside the viewed player's borders? (Always true before any claim is known.) */
    ownsGround(tx: number, ty: number): boolean;
    /** Unit limit for the viewed player: grows with the walkable ground inside their borders. */
    unitCap(): number;
    private drawBorders;
    /** Why a building can't go here, for the toast: "" when it can. */
    placeWhy(kind: BuildingKind, tx: number, ty: number): string;
    /** Alp Arslan's yurt train: may a Citadel unpack at tx,ty (top-left)? */
    settleWhy(tx: number, ty: number): string;
    settleOk(tx: number, ty: number): boolean;
    placeOk(kind: BuildingKind, tx: number, ty: number): boolean;
    /** Ford warning pulses before the flood, and the sandstorm dust (soft-edged, never over a Citadel). */
    private frameEvents;
    /** shieldmen: arrows that hit the raised shield stick and pile up; spearmen: a planted-spear brace mark */
    private arrowsStuck;
    private stuckAt;
    private drawDugIn;
    frame(): void;
    private drawBigFx;
    /** A tiny role marker next to the health bar so soldiers can be told apart in a crowd: square infantry, triangle archer, diamond cavalry, hexagon siege, dot settler. */
    private rolePip;
    /** veteran rank: one or two gold chevrons beside the health bar */
    private rankChevrons;
    private hpBar;
    private flame;
    private attackFx;
    /** burning tiles within r of a tile (for the fire sound bed) */
    fireNear(tx: number, ty: number, r: number): number;
    /** water tiles within r of a tile (for the water sound bed) */
    waterNear(tx: number, ty: number, r: number): number;
    isForestTile(tx: number, ty: number): boolean;
}
