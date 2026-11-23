export interface Env {
    ROOM: DurableObjectNamespace;
    ASSETS?: Fetcher;
}
/** One Durable Object per room code: owns the lobby and the authoritative simulation for that match. */
export declare class RoomDO {
    private room;
    private timer;
    constructor(state: DurableObjectState, _env: Env);
    fetch(req: Request): Promise<Response>;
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
