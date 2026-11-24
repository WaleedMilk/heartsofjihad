import { type ClientMsg, type ServerMsg, type SnapMsg } from "@hoj/protocol";
export interface NetHandlers {
    onMsg(m: ServerMsg): void;
    onSnap(s: SnapMsg): void;
    /** connection state for the HUD: "open" | "reconnecting" | "closed" */
    onState(s: "open" | "reconnecting" | "closed"): void;
}
/** A silent socket is replaced after this long (the server sends a snapshot every 100 ms during a match, a pong every 3 s otherwise) */
export declare const SILENT_MS = 9000;
/** A connection attempt that has not opened by now is abandoned and retried */
export declare const CONNECT_TIMEOUT_MS = 8000;
/** WebSocket link to a RoomDO. Reconnects with the saved seat token if the connection drops. */
export declare class OnlineNet {
    readonly room: string;
    private name;
    private h;
    private ws;
    private closed;
    private tries;
    private pingT;
    private retryT;
    private connectT;
    /** last time anything arrived: a socket that goes quiet (phone changed network, wifi dropped) is replaced rather than waited on */
    private lastRx;
    private watchT;
    private listening;
    rtt: number;
    constructor(room: string, name: string, h: NetHandlers);
    private get tokenKey();
    connect(): void;
    /**
     * Give up on a socket and reconnect, without waiting for its closing handshake: on a dead connection the browser can take a
     * long time to report the close, and waiting for it left players staring at a frozen game.
     */
    private drop;
    /** A returning tab or a network that just came back: check the link now rather than at the next watchdog tick. */
    check(): void;
    private listenForWake;
    send(m: ClientMsg): void;
    close(): void;
}
