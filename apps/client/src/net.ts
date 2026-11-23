import { decodeSnap, type ClientMsg, type ServerMsg, type SnapMsg } from "@hoj/protocol";

export interface NetHandlers {
  onMsg(m: ServerMsg): void;
  onSnap(s: SnapMsg): void;
  /** connection state for the HUD: "open" | "reconnecting" | "closed" */
  onState(s: "open" | "reconnecting" | "closed"): void;
}

/** WebSocket link to a RoomDO. Reconnects with the saved seat token if the connection drops. */
export class OnlineNet {
  private ws: WebSocket | null = null;
  private closed = false;
  private tries = 0;
  private pingT = 0;
  /** last time anything arrived: a socket that goes quiet (phone changed network, wifi dropped) is replaced rather than waited on */
  private lastRx = 0;
  private watchT = 0;
  rtt = 0;

  constructor(readonly room: string, private name: string, private h: NetHandlers) {}

  private get tokenKey(): string { return `hoj-token-${this.room}`; }

  connect(): void {
    const proto = location.protocol === "https:" ? "wss" : "ws";
    const ws = new WebSocket(`${proto}://${location.host}${import.meta.env.BASE_URL}ws/${this.room}`);
    ws.binaryType = "arraybuffer";
    this.ws = ws;
    ws.onopen = () => {
      this.tries = 0;
      let token: string | undefined;
      try { token = localStorage.getItem(this.tokenKey) ?? undefined; } catch { /* storage unavailable */ }
      this.send({ t: "join", name: this.name, ...(token ? { token } : {}) });
      this.h.onState("open");
      window.clearInterval(this.pingT);
      this.pingT = window.setInterval(() => this.send({ t: "ping", ts: performance.now() }), 3000);
      this.lastRx = performance.now();
      window.clearInterval(this.watchT);
      this.watchT = window.setInterval(() => { if (performance.now() - this.lastRx > 9000) ws.close(); }, 2000); // onclose then reconnects
    };
    ws.onmessage = (ev) => {
      this.lastRx = performance.now();
      if (typeof ev.data !== "string") { this.h.onSnap(decodeSnap(ev.data as ArrayBuffer)); return; }
      const m = JSON.parse(ev.data) as ServerMsg;
      if (m.t === "welcome" && m.token) { try { localStorage.setItem(this.tokenKey, m.token); } catch { /* ignore */ } }
      else if (m.t === "pong") this.rtt = performance.now() - m.ts;
      this.h.onMsg(m);
    };
    ws.onclose = () => {
      window.clearInterval(this.pingT);
      window.clearInterval(this.watchT);
      if (this.closed) return;
      this.h.onState("reconnecting");
      window.setTimeout(() => this.connect(), Math.min(5000, 800 * ++this.tries));
    };
  }

  send(m: ClientMsg): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m));
  }

  close(): void { this.closed = true; this.ws?.close(); this.h.onState("closed"); }
}
