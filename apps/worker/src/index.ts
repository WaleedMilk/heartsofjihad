/// <reference types="@cloudflare/workers-types" />
import type { ClientMsg } from "@hoj/protocol";
import { Room, type Conn } from "./room";

export interface Env {
  ROOM: DurableObjectNamespace;
  ASSETS?: Fetcher;
}

/** One Durable Object per room code: owns the lobby and the authoritative simulation for that match. */
export class RoomDO {
  private room: Room;
  private timer: ReturnType<typeof setInterval> | undefined;

  constructor(state: DurableObjectState, _env: Env) {
    this.room = new Room(state.id.name ?? "room");
  }

  async fetch(req: Request): Promise<Response> {
    if (req.headers.get("Upgrade") !== "websocket") return new Response("Expected a WebSocket", { status: 426 });
    const pair = new WebSocketPair();
    const client = pair[0], server = pair[1];
    server.accept();
    const conn: Conn = { send: (m) => { try { server.send(m instanceof ArrayBuffer ? m : JSON.stringify(m)); } catch { /* socket already closed */ } } };
    server.addEventListener("message", (ev) => {
      if (typeof ev.data !== "string" || ev.data.length > 20000) return;
      let msg: ClientMsg;
      try { msg = JSON.parse(ev.data) as ClientMsg; } catch { return; }
      if (msg.t === "join") this.room.join(conn, msg);
      else this.room.message(conn, msg);
      this.ensureTimer();
    });
    const gone = (): void => { this.room.disconnect(conn); this.ensureTimer(); };
    server.addEventListener("close", gone);
    server.addEventListener("error", gone);
    return new Response(null, { status: 101, webSocket: client });
  }

  /** The 10 Hz loop runs only while a match is live; an empty room stops it so the object can be evicted. */
  private ensureTimer(): void {
    const live = this.room.playing && this.room.connected > 0;
    if (live && !this.timer) this.timer = setInterval(() => this.room.tick(), 100);
    else if (!live && this.timer) { clearInterval(this.timer); this.timer = undefined; }
  }
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    // Served at cordobatech.ca/jihad/*: the visitor-facing prefix is dropped so the rest of the Worker sees root paths.
    if (url.pathname === "/jihad") return Response.redirect(`${url.origin}/jihad/${url.search}`, 301);
    if (url.pathname.startsWith("/jihad/")) {
      url.pathname = url.pathname.slice("/jihad".length);
      req = new Request(url, req);
    }
    const m = url.pathname.match(/^\/ws\/([A-Za-z0-9]{4,8})$/);
    if (m && m[1]) return env.ROOM.get(env.ROOM.idFromName(m[1].toUpperCase())).fetch(req);
    if (env.ASSETS) {
      const res = await env.ASSETS.fetch(req);
      const out = new Response(res.body, res);
      out.headers.set("X-Robots-Tag", "noindex, nofollow");
      return out;
    }
    return new Response("Not found", { status: 404 });
  },
} satisfies ExportedHandler<Env>;
