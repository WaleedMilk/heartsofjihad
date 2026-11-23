export interface Env {
    ROOM: DurableObjectNamespace;
    ASSETS?: Fetcher;
}
/** One Durable Object per room code: owns the lobby and the authoritative simulation for that match. */
export declare class RoomDO {
    private state;
    private room;
    private timer;
    private ticks;
    /** last time each socket said anything (clients ping every 3 s); a silent one is a dead connection that never closed */
    private heard;
    private sockets;
    constructor(state: DurableObjectState, _env: Env);
    /** Write the room to storage. Commands are skipped (too frequent); the periodic save in the tick covers the match itself. */
    private persist;
    fetch(req: Request): Promise<Response>;
    /** Close sockets that have been silent for 2 min so their seat shows as reconnecting and the player can rejoin; the match goes on. */
    private dropSilent;
    /** The 10 Hz loop runs only while a match is live; an empty room stops it so the object can be evicted. */
    private ensureTimer;
}
declare const _default: {
    /**
     * Static files under /war/ never get here (the asset store answers them first). This handles room WebSockets at
     * /war/ws/<code>, plus the fallbacks: bare /war redirects, anything else is looked up as a file or 404s.
     */
    fetch(req: Request, env: Env): Promise<Response>;
};
export default _default;
