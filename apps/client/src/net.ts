import { decodeSnap, type ClientMsg, type ServerMsg, type SnapMsg } from "@hoj/protocol";

export interface NetHandlers {
  onMsg(m: ServerMsg): void;
  onSnap(s: SnapMsg): void;
  /** connection state for the HUD: "open" | "reconnecting" | "closed" */
  onState(s: "open" | "reconnecting" | "closed"): void;
}

/** A silent socket is replaced after this long (the server sends a snapshot every 100 ms during a match, a pong every 3 s otherwise) */
export const SILENT_MS = 9000;
/** A connection attempt that has not opened by now is abandoned and retried */
export const CONNECT_TIMEOUT_MS = 8000;

/** WebSocket link to a RoomDO. Reconnects with the saved seat token if the connection drops. */
export class OnlineNet {
  private ws: WebSocket | null = null;
  private closed = false;
  private tries = 0;
  private pingT = 0;
  private retryT = 0;
  private connectT = 0;
  /** last time anything arrived: a socket that goes quiet (phone changed network, wifi dropped) is replaced rather than waited on */
  private lastRx = 0;
  private watchT = 0;
  private listening = false;
  rtt = 0;

  constructor(readonly room: string, private name: string, private h: NetHandlers) {}

  private get tokenKey(): string { return `hoj-token-${this.room}`; }

  connect(): void {
    if (this.closed) return;
    window.clearTimeout(this.retryT);
    window.clearTimeout(this.connectT);
    this.listenForWake();
    const proto = location.protocol === "https:" ? "wss" : "ws";
    const ws = new WebSocket(`${proto}://${location.host}${import.meta.env.BASE_URL}ws/${this.room}`);
    ws.binaryType = "arraybuffer";
    this.ws = ws;
    // a socket that never opens (a dead network) would otherwise sit in "connecting" for minutes
    this.connectT = window.setTimeout(() => { if (this.ws === ws && ws.readyState !== WebSocket.OPEN) this.drop(ws); }, CONNECT_TIMEOUT_MS);
    ws.onopen = () => {
      window.clearTimeout(this.connectT);
      this.tries = 0;
      let token: string | undefined;
      try { token = localStorage.getItem(this.tokenKey) ?? undefined; } catch { /* storage unavailable */ }
      this.send({ t: "join", name: this.name, ...(token ? { token } : {}) });
      this.h.onState("open");
      window.clearInterval(this.pingT);
      this.pingT = window.setInterval(() => this.send({ t: "ping", ts: performance.now() }), 3000);
      this.lastRx = performance.now();
      window.clearInterval(this.watchT);
      this.watchT = window.setInterval(() => { if (this.ws === ws && performance.now() - this.lastRx > SILENT_MS) this.drop(ws); }, 2000);
    };
    ws.onmessage = (ev) => {
      this.lastRx = performance.now();
      try {
        if (typeof ev.data !== "string") { this.h.onSnap(decodeSnap(ev.data as ArrayBuffer)); return; }
        const m = JSON.parse(ev.data) as ServerMsg;
        if (m.t === "welcome" && m.token) { try { localStorage.setItem(this.tokenKey, m.token); } catch { /* ignore */ } }
        else if (m.t === "pong") this.rtt = performance.now() - m.ts;
        this.h.onMsg(m);
      } catch (err) {
        console.error("bad message from the server", err); // one bad frame must not take the connection down
      }
    };
    ws.onclose = () => { if (this.ws === ws) this.drop(ws); };
    ws.onerror = () => { /* a close follows; drop() handles it */ };
  }

  /**
   * Give up on a socket and reconnect, without waiting for its closing handshake: on a dead connection the browser can take a
   * long time to report the close, and waiting for it left players staring at a frozen game.
   */
  private drop(ws: WebSocket): void {
    if (this.ws !== ws) return;
    this.ws = null;
    ws.onopen = ws.onmessage = ws.onclose = ws.onerror = null;
    try { ws.close(); } catch { /* already closed */ }
    window.clearInterval(this.pingT);
    window.clearInterval(this.watchT);
    window.clearTimeout(this.connectT);
    if (this.closed) return;
    this.h.onState("reconnecting");
    window.clearTimeout(this.retryT);
    this.retryT = window.setTimeout(() => this.connect(), Math.min(5000, 800 * ++this.tries));
  }

  /** A returning tab or a network that just came back: check the link now rather than at the next watchdog tick. */
  check(): void {
    if (this.closed) return;
    const ws = this.ws;
    if (!ws) { this.tries = 0; this.connect(); return; }
    if (ws.readyState !== WebSocket.OPEN && ws.readyState !== WebSocket.CONNECTING) { this.tries = 0; this.drop(ws); return; }
    if (ws.readyState === WebSocket.OPEN && performance.now() - this.lastRx > SILENT_MS / 2) { this.tries = 0; this.drop(ws); }
  }

  private listenForWake(): void {
    if (this.listening || typeof document === "undefined") return;
    this.listening = true;
    window.addEventListener("online", () => this.check());
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") this.check(); });
  }

  send(m: ClientMsg): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m));
  }

  close(): void {
    this.closed = true;
    window.clearTimeout(this.retryT);
    window.clearTimeout(this.connectT);
    window.clearInterval(this.pingT);
    window.clearInterval(this.watchT);
    this.ws?.close();
    this.h.onState("closed");
  }
}
