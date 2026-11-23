import { type ClientMsg, type ServerMsg, type SnapMsg } from "@hoj/protocol";
export interface NetHandlers {
    onMsg(m: ServerMsg): void;
    onSnap(s: SnapMsg): void;
    /** connection state for the HUD: "open" | "reconnecting" | "closed" */
    onState(s: "open" | "reconnecting" | "closed"): void;
}
/** WebSocket link to a RoomDO. Reconnects with the saved seat token if the connection drops. */
export declare class OnlineNet {
    readonly room: string;
    private name;
    private h;
    private ws;
    private closed;
    private tries;
    private pingT;
    /** last time anything arrived: a socket that goes quiet (phone changed network, wifi dropped) is replaced rather than waited on */
    private lastRx;
    private watchT;
    rtt: number;
    constructor(room: string, name: string, h: NetHandlers);
    private get tokenKey();
    connect(): void;
    send(m: ClientMsg): void;
    close(): void;
}
