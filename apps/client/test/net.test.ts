import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CONNECT_TIMEOUT_MS, OnlineNet, SILENT_MS } from "../src/net";

class FakeWS {
  static OPEN = 1; static CONNECTING = 0; static CLOSING = 2; static CLOSED = 3;
  static all: FakeWS[] = [];
  readyState = 0; binaryType = ""; sent: string[] = [];
  onopen: (() => void) | null = null; onmessage: ((e: { data: unknown }) => void) | null = null; onclose: (() => void) | null = null; onerror: (() => void) | null = null;
  constructor(readonly url: string) { FakeWS.all.push(this); }
  send(m: string): void { this.sent.push(m); }
  /** a dead connection: the closing handshake never completes, so onclose never fires */
  close(): void { this.readyState = 2; }
  open(): void { this.readyState = 1; this.onopen?.(); }
  say(data: string): void { this.onmessage?.({ data }); }
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "performance"] });
  FakeWS.all = [];
  Object.assign(globalThis, { window: globalThis, WebSocket: FakeWS, location: { protocol: "https:", host: "example.test" }, localStorage: { getItem: () => null, setItem: () => {} } });
});
afterEach(() => { vi.useRealTimers(); });

const make = () => {
  const states: string[] = [];
  const net = new OnlineNet("ABCD", "Amina", { onMsg: () => {}, onSnap: () => {}, onState: (s) => states.push(s) });
  net.connect();
  return { net, states };
};

describe("OnlineNet", () => {
  it("replaces a silent socket without waiting for its closing handshake", () => {
    const { states } = make();
    FakeWS.all[0]!.open();
    vi.advanceTimersByTime(SILENT_MS + 3000);
    expect(states).toContain("reconnecting");
    vi.advanceTimersByTime(1000);
    expect(FakeWS.all.length).toBe(2); // a fresh socket, though the old one never reported closing
  });
  it("abandons a connection attempt that never opens and tries again", () => {
    make();
    expect(FakeWS.all.length).toBe(1);
    vi.advanceTimersByTime(CONNECT_TIMEOUT_MS + 1000);
    expect(FakeWS.all.length).toBe(2);
  });
  it("a late close from a replaced socket does not start a second reconnect", () => {
    make();
    const first = FakeWS.all[0]!;
    first.open();
    const lateClose = first.onclose;
    vi.advanceTimersByTime(SILENT_MS + 4000);
    lateClose?.();
    vi.advanceTimersByTime(6000);
    expect(FakeWS.all.length).toBe(2);
  });
  it("one malformed frame does not drop the connection", () => {
    make();
    const ws = FakeWS.all[0]!;
    ws.open();
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => ws.say("{not json")).not.toThrow();
    err.mockRestore();
    vi.advanceTimersByTime(4000);
    expect(FakeWS.all.length).toBe(1);
  });
  it("check() replaces a socket that has gone quiet right away (a tab coming back to the foreground)", () => {
    const { net } = make();
    FakeWS.all[0]!.open();
    vi.advanceTimersByTime(SILENT_MS / 2 + 500);
    net.check();
    vi.advanceTimersByTime(1000);
    expect(FakeWS.all.length).toBe(2);
  });
});
