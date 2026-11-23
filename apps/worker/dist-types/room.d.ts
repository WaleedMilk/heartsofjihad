import { type World } from "@hoj/sim";
import { type ClientMsg, type LobbyState, type ServerMsg } from "@hoj/protocol";
/** A connected player's socket, abstracted so the room logic runs (and is tested) without Cloudflare. */
export interface Conn {
    send(msg: ServerMsg | ArrayBuffer): void;
}
/**
 * One match room: lobby (seats, teams, commanders, AI difficulty), then the authoritative simulation.
 * The Durable Object feeds it sockets and a 10 Hz tick; nothing here touches Cloudflare APIs.
 */
export declare class Room {
    readonly id: string;
    private rand;
    lobby: LobbyState;
    world: World | null;
    private tokens;
    private conns;
    private seatConn;
    /** people watching: no seat, no commands; each follows one player's view */
    private specs;
    private queue;
    private mems;
    private levels;
    private tokenSeq;
    /** seats AI filled at start, handed back as open seats on a rematch */
    private filled;
    /** after a rematch, clients reload and rejoin, so a dropped human keeps the seat (the host can free it) */
    private keepSeats;
    constructor(id: string, rand?: () => number);
    get playing(): boolean;
    get connected(): number;
    get spectators(): number;
    join(conn: Conn, msg: Extract<ClientMsg, {
        t: "join";
    }>): void;
    private tokenOf;
    /** A room that is full or already playing lets newcomers watch through a player's eyes. */
    private addSpectator;
    disconnect(conn: Conn): void;
    message(conn: Conn, msg: ClientMsg): void;
    private mapData;
    startGame(): void;
    /** Reset a finished match to the lobby: same people, same settings, AI fill-ins open again. */
    private backToLobby;
    /** One 10 Hz step: AI thinks, queued commands apply, everyone gets their own filtered snapshot. */
    tick(): void;
    private broadcastLobby;
}
