import { type BotLevel, type BotMem, type World, type WorldSave } from "@hoj/sim";
import { type ClientMsg, type LobbyState, type ServerMsg } from "@hoj/protocol";
/** A connected player's socket, abstracted so the room logic runs (and is tested) without Cloudflare. */
export interface Conn {
    send(msg: ServerMsg | ArrayBuffer): void;
}
/**
 * Bump when the saved shape (lobby, world, bot memory) changes incompatibly. A save from another version is dropped
 * instead of loaded, so a deploy can never crash a room on state it no longer understands.
 */
export declare const SAVE_VERSION = 12;
/** Everything a Durable Object needs to bring a room back after a restart or deploy (sockets are not part of it). */
export interface RoomSave {
    v: number;
    lobby: LobbyState;
    tokens: Array<[string, number]>;
    tokenOf: Array<[number, string]>;
    tokenSeq: number;
    filled: number[];
    levels: BotLevel[];
    mems: Array<[number, BotMem]>;
    world: WorldSave | null;
    /** seat of the person who created the room (older saves lack it) */
    ownerSeat?: number | null;
}
/** how long a dropped player keeps their seat (and the host role) before it is given up */
export declare const GRACE_MS = 30000;
/** the room creator is waited for longer: their seat and the host role are held this long after they drop */
export declare const OWNER_GRACE_MS: number;
/**
 * One match room: lobby (seats, teams, commanders, AI difficulty), then the authoritative simulation.
 * The Durable Object feeds it sockets and a 10 Hz tick; nothing here touches Cloudflare APIs.
 */
export declare class Room {
    readonly id: string;
    private rand;
    private now;
    lobby: LobbyState;
    world: World | null;
    private tokens;
    private conns;
    private seatConn;
    /** people watching: no seat, no commands; each follows one player's view */
    private specs;
    /** eliminated players can follow anyone's view: seat -> followed seat */
    private watching;
    private queue;
    private mems;
    private levels;
    private tokenSeq;
    private failures;
    /** seats AI filled at start, handed back as open seats on a rematch */
    private filled;
    /** when each dropped human's socket went away; a seat is held for GRACE_MS so a page refresh gets it (and the host role) back */
    private leftAt;
    /** The seat of whoever created the room: held (with the host role) for OWNER_GRACE_MS after they drop instead of GRACE_MS. */
    private ownerSeat;
    constructor(id: string, rand?: () => number, now?: () => number);
    get playing(): boolean;
    get connected(): number;
    get spectators(): number;
    save(): RoomSave;
    /** Load a save into an empty room. Returns false (and leaves the room fresh) when it is from another version or unusable. */
    restore(s: RoomSave | undefined): boolean;
    /** Hand a seat back: open it and forget its reconnect token. */
    private freeSeat;
    /** Give up seats whose player has been gone longer than the grace window, and pass the host role on if the host is one of them. */
    sweep(): void;
    join(conn: Conn, msg: Extract<ClientMsg, {
        t: "join";
    }>): void;
    private tokenOf;
    /** A room that is full or already playing lets newcomers watch through a player's eyes. */
    private addSpectator;
    disconnect(conn: Conn): void;
    message(conn: Conn, msg: ClientMsg): void;
    /** The one place a `ready` message is built: everything a (re)joining client needs to match the world. */
    private readyMsg;
    private exploredFor;
    /** Enemy Citadels and flags the viewer's team has explored the ground of: lets a rejoining client redraw their borders. */
    private sourcesFor;
    private roadTiles;
    private mapData;
    /** Swap two seats wholesale, with everything that points at them (sockets, tokens, host role). */
    private swapSeats;
    /** A smaller map: players and AIs in seats past its limit move into open seats inside it, so a stray open seat never leaves someone spectating. */
    private packSeats;
    /** The map holds fewer players than are in the lobby: the lowest seats play (the host always does), the rest watch. */
    private demoteOverflow;
    startGame(): void;
    /** Host-chosen tweaks for the next game: the next map that fits, teams shifted one place, fresh random commanders. */
    private applyRematchChanges;
    /** Reset a finished match to the lobby: same people, same settings, AI fill-ins open again. */
    private backToLobby;
    /** One 10 Hz step: AI thinks, queued commands apply, everyone gets their own filtered snapshot. */
    tick(): void;
    private stepMatch;
    private broadcastLobby;
}
