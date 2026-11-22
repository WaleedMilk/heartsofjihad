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
    private queue;
    private mems;
    private levels;
    private tokenSeq;
    constructor(id: string, rand?: () => number);
    get playing(): boolean;
    get connected(): number;
    join(conn: Conn, msg: Extract<ClientMsg, {
        t: "join";
    }>): void;
    private tokenOf;
    disconnect(conn: Conn): void;
    message(conn: Conn, msg: ClientMsg): void;
    private mapData;
    startGame(): void;
    /** One 10 Hz step: AI thinks, queued commands apply, everyone gets their own filtered snapshot. */
    tick(): void;
    private broadcastLobby;
}
