/// <reference types="@cloudflare/workers-types" />
import type { ClientMsg } from "@hoj/protocol";
import { Room, type Conn, type RoomSave } from "./room";

export interface Env {
  ROOM: DurableObjectNamespace;
  ASSETS?: Fetcher;
}

/** One Durable Object per room code: owns the lobby and the authoritative simulation for that match. */
export class RoomDO {
  private room: Room;
  private timer: ReturnType<typeof setInterval> | undefined;

  private ticks = 0;
  /** last time each socket said anything (clients ping every 3 s); a silent one is a dead connection that never closed */
  private heard = new Map<Conn, number>();
  private sockets = new Map<Conn, WebSocket>();

  constructor(private state: DurableObjectState, _env: Env) {
    this.room = new Room(state.id.name ?? "room");
    // a deploy or eviction restarts this object; bring the lobby and any running match back from storage
    void state.blockConcurrencyWhile(async () => {
      try { this.room.restore(await state.storage.get<RoomSave>("room")); } catch (err) { console.error("loading saved room failed", err); }
    });
  }

  /** Write the room to storage. Commands are skipped (too frequent); the periodic save in the tick covers the match itself. */
  private persist(): void {
    this.state.storage.put("room", this.room.save()).catch((err) => console.error("saving room failed", err));
  }

  async fetch(req: Request): Promise<Response> {
    if (req.headers.get("Upgrade") !== "websocket") return new Response("Expected a WebSocket", { status: 426 });
    const pair = new WebSocketPair();
    const client = pair[0], server = pair[1];
    server.accept();
    const conn: Conn = { send: (m) => { try { server.send(m instanceof ArrayBuffer ? m : JSON.stringify(m)); } catch { /* socket already closed */ } } };
    this.sockets.set(conn, server);
    this.heard.set(conn, Date.now());
    server.addEventListener("message", (ev) => {
      this.heard.set(conn, Date.now());
      if (typeof ev.data !== "string" || ev.data.length > 20000) return;
      let msg: ClientMsg;
      try { msg = JSON.parse(ev.data) as ClientMsg; } catch { return; }
      try {
        if (msg.t === "join") this.room.join(conn, msg);
        else this.room.message(conn, msg);
        if (msg.t !== "cmd" && msg.t !== "ping") this.persist();
        this.ensureTimer();
      } catch (err) {
        console.error("message handler failed", msg?.t, err); // a bad message must never reset the whole room
      }
    });
    const gone = (): void => {
      this.heard.delete(conn); this.sockets.delete(conn);
      try { this.room.disconnect(conn); this.persist(); this.ensureTimer(); } catch (err) { console.error("disconnect handler failed", err); }
    };
    server.addEventListener("close", gone);
    server.addEventListener("error", gone);
    return new Response(null, { status: 101, webSocket: client });
  }

  /** Close sockets that have been silent for 2 min so their seat shows as reconnecting and the player can rejoin; the match goes on. */
  private dropSilent(): void {
    const now = Date.now();
    for (const [conn, t] of this.heard) if (now - t > 120000) { try { this.sockets.get(conn)?.close(1001, "idle"); } catch { /* already gone */ } }
  }

  /** The 10 Hz loop runs only while a match is live; an empty room stops it so the object can be evicted. */
  private ensureTimer(): void {
    const live = this.room.playing && this.room.connected > 0;
    if (live && !this.timer) this.timer = setInterval(() => {
      try { this.room.tick(); if (++this.ticks % 50 === 0 || !this.room.playing) this.persist(); if (this.ticks % 50 === 0) this.dropSilent(); } catch (err) { console.error("room loop failed", err); }
    }, 100);
    else if (!live && this.timer) { clearInterval(this.timer); this.timer = undefined; }
  }
}

export default {
  /**
   * Static files under /war/ never get here (the asset store answers them first). This handles room WebSockets at
   * /war/ws/<code>, plus the fallbacks: bare /war redirects, anything else is looked up as a file or 404s.
   */
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === "/war") return Response.redirect(`${url.origin}/war/${url.search}`, 301);
    const m = url.pathname.match(/^(?:\/war)?\/ws\/([A-Za-z0-9]{4,8})$/);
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
