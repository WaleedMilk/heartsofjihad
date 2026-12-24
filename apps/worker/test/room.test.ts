import { MAPGEN } from "@hoj/sim";
import { describe, expect, it } from "vitest";
import { decodeSnap, type ServerMsg } from "@hoj/protocol";
import { GRACE_MS, OWNER_GRACE_MS, Room, type Conn } from "../src/room";

class Fake implements Conn {
  msgs: ServerMsg[] = [];
  snaps: ReturnType<typeof decodeSnap>[] = [];
  send(m: ServerMsg | ArrayBuffer): void { if (m instanceof ArrayBuffer) this.snaps.push(decodeSnap(m)); else this.msgs.push(m); }
  last<T extends ServerMsg["t"]>(t: T): Extract<ServerMsg, { t: T }> | undefined { return [...this.msgs].reverse().find((m) => m.t === t) as never; }
}
const seq = (): (() => number) => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); };
const mk = (): { room: Room; a: Fake; b: Fake } => {
  const room = new Room("ABCD", seq());
  const a = new Fake(), b = new Fake();
  room.join(a, { t: "join", name: "Amina" });
  room.join(b, { t: "join", name: "Bilal" });
  return { room, a, b };
};

describe("room lobby", () => {
  it("seats players in order, the first is host, and everyone sees the lobby", () => {
    const { room, a, b } = mk();
    expect(a.last("welcome")!.seat).toBe(0);
    expect(b.last("welcome")!.seat).toBe(1);
    expect(room.lobby.hostSeat).toBe(0);
    expect(b.last("lobby")!.lobby.seats.map((s) => s.name)).toEqual(["Amina", "Bilal"]);
  });
  it("a full lobby grows a seat for newcomers, and only a lobby at the six-seat ceiling sends them to watch", () => {
    const { room, a } = mk();
    const extra = [2, 3, 4, 5].map((i) => { const f = new Fake(); room.join(f, { t: "join", name: `P${i}` }); return f; });
    expect(extra.every((f, k) => f.last("welcome")!.seat === k + 2 && !f.last("welcome")!.spectator)).toBe(true);
    expect(room.lobby.seats).toHaveLength(6);
    const c = new Fake();
    room.join(c, { t: "join", name: "Cara" });
    expect(c.last("error")).toBeUndefined();
    expect(c.last("welcome")).toMatchObject({ spectator: true, token: "" });
    room.message(c, { t: "start" });
    expect(room.playing).toBe(false);
    room.message(a, { t: "start" });
    expect(c.last("ready")).toBeDefined();
  });
  it("picking a smaller map never kicks anyone; the extra players watch when the game starts", () => {
    const { room, a, b } = mk();
    const c = new Fake(), d = new Fake();
    room.join(c, { t: "join", name: "Cara" });
    room.join(d, { t: "join", name: "Dina" });
    room.message(a, { t: "config", map: "alamut" }); // a 2-player map
    expect(room.lobby.seats.map((x) => x.name)).toEqual(["Amina", "Bilal", "Cara", "Dina"]);
    room.message(a, { t: "start" });
    expect(room.playing).toBe(true);
    expect(room.world!.players).toBe(2);
    expect(room.lobby.seats.map((x) => x.name)).toEqual(["Amina", "Bilal"]);
    expect(c.last("welcome")).toMatchObject({ spectator: true });
    expect(d.last("ready")).toBeDefined();
    room.tick();
    expect(c.snaps.length).toBe(1);
    expect(b.snaps.length).toBe(1);
    expect(room.spectators).toBe(2);
  });
  it("if the host sits past the map's limit they still play", () => {
    const { room, a, b } = mk();
    const c = new Fake();
    room.join(c, { t: "join", name: "Cara" });
    room.disconnect(a); // host passes on once the grace runs out; force it
    room.lobby.hostSeat = 2;
    room.message(c, { t: "config", map: "alamut" });
    room.message(c, { t: "start" });
    expect(room.playing).toBe(true);
    expect(room.lobby.seats.map((x) => x.name)).toContain("Cara");
    expect(room.lobby.seats[room.lobby.hostSeat]!.name).toBe("Cara");
    expect(c.last("ready")!.seat).toBe(room.lobby.hostSeat);
    void b;
  });
  it("spectators joining mid-match get the map and live snapshots, and cannot command", () => {
    const { room, a } = mk();
    room.message(a, { t: "start" });
    const c = new Fake();
    room.join(c, { t: "join", name: "Cara" });
    expect(c.last("ready")).toBeDefined();
    room.message(c, { t: "cmd", cmd: { t: "stop", owner: 0, ids: [1] } as never });
    room.message(c, { t: "watch", seat: 1 });
    room.tick();
    expect(c.snaps.length).toBe(1);
    expect(c.snaps[0]!.viewer).toBe(1);
    expect(room.connected).toBe(2); // watchers are not players
    room.disconnect(c);
    expect(room.spectators).toBe(0);
  });
  it("the host chooses whether the flood and the sandstorm happen, and the match honours it", () => {
    const { room, a, b } = mk();
    expect(room.lobby).toMatchObject({ flood: true, storm: true });
    room.message(b, { t: "config", flood: false });
    expect(room.lobby.flood).toBe(true);
    room.message(a, { t: "config", flood: false, storm: false });
    expect(room.lobby).toMatchObject({ flood: false, storm: false });
    room.message(a, { t: "start" });
    expect(room.world!.flood.phase).toBe(3);
    expect(room.world!.storm.phase).toBe(3);
  });
  it("a smaller map moves a player from a seat past its limit into an open seat instead of spectating", () => {
    const { room, a, b } = mk();
    room.message(a, { t: "config", map: "hattin", players: 4 });
    const c = new Fake();
    room.join(c, { t: "join", name: "Cara" }); // seat 2
    room.disconnect(b);
    room.message(a, { t: "seat", seat: 1, set: { kind: "open" } });
    room.message(a, { t: "config", map: "alamut" }); // 2 players: Cara in seat 2 must take the open seat 1
    expect(room.lobby.seats).toHaveLength(2);
    expect(room.lobby.seats[1]!.name).toBe("Cara");
    expect(c.last("welcome")!.seat).toBe(1);
    expect(c.last("welcome")!.spectator).toBeUndefined();
  });
  it("only the host configures the room; players edit their own seat", () => {
    const { room, a, b } = mk();
    room.message(b, { t: "config", map: "hattin", players: 4 });
    expect(room.lobby.map).toBe("steppe");
    room.message(a, { t: "config", map: "hattin", players: 4 });
    expect(room.lobby.map).toBe("hattin");
    expect(room.lobby.seats).toHaveLength(4);
    room.message(b, { t: "seat", seat: 1, set: { commander: "baybars", team: 0 } });
    room.message(b, { t: "seat", seat: 0, set: { commander: "baybars" } }); // not allowed: someone else's seat
    expect(room.lobby.seats[1]!.commander).toBe("baybars");
    expect(room.lobby.seats[0]!.commander).toBe("random");
    room.message(a, { t: "seat", seat: 2, set: { kind: "ai", level: "hard" } });
    expect(room.lobby.seats[2]).toMatchObject({ kind: "ai", level: "hard" });
    room.message(a, { t: "seat", seat: 1, set: { kind: "ai" } }); // cannot kick a human by making it an AI
    expect(room.lobby.seats[1]!.kind).toBe("human");
  });
  it("map limits clamp the player count", () => {
    const { room, a } = mk();
    room.message(a, { t: "config", map: "alamut", players: 6 });
    expect(room.lobby.seats).toHaveLength(2);
  });
  it("a guest who stays gone loses the seat after the grace window", () => {
    let t = 0;
    const room = new Room("ABCD", seq(), () => t);
    const a = new Fake(), b = new Fake();
    room.join(a, { t: "join", name: "Amina" });
    room.join(b, { t: "join", name: "Bilal" });
    room.disconnect(b);
    expect(room.lobby.seats[1]!.kind).toBe("human"); // held for a refresh
    t = GRACE_MS + 1;
    const c = new Fake();
    room.join(c, { t: "join", name: "Cara" });
    expect(c.last("welcome")!.seat).toBe(1);
    expect(room.lobby.hostSeat).toBe(0);
  });
  it("the room owner is waited for five minutes: seat and host role held, then both move on", () => {
    let t = 0;
    const room = new Room("ABCD", seq(), () => t);
    const a = new Fake(), b = new Fake();
    room.join(a, { t: "join", name: "Amina" });
    room.join(b, { t: "join", name: "Bilal" });
    const token = a.last("welcome")!.token;
    room.disconnect(a);
    t = OWNER_GRACE_MS - 1000;
    room.message(b, { t: "config", flood: false });
    expect(room.lobby.hostSeat).toBe(0); // past the 30 s a guest gets, still the host
    expect(room.lobby.seats[0]!.kind).toBe("human");
    const a2 = new Fake();
    room.join(a2, { t: "join", name: "Amina", token });
    expect(a2.last("welcome")!.seat).toBe(0);
    expect(room.lobby.hostSeat).toBe(0);
    room.disconnect(a2);
    t = OWNER_GRACE_MS * 3;
    room.message(b, { t: "config", flood: false });
    expect(room.lobby.hostSeat).toBe(1);
    expect(room.lobby.seats[0]!.kind).toBe("open"); // five minutes is up
  });
  it("a host who refreshes is still the host", () => {
    let t = 0;
    const room = new Room("ABCD", seq(), () => t);
    const a = new Fake(), b = new Fake();
    room.join(a, { t: "join", name: "Amina" });
    room.join(b, { t: "join", name: "Bilal" });
    const token = a.last("welcome")!.token;
    room.message(a, { t: "seat", seat: 0, set: { team: 3 } });
    room.disconnect(a);
    t = 4000;
    const a2 = new Fake();
    room.join(a2, { t: "join", name: "Amina", token });
    expect(a2.last("welcome")!.seat).toBe(0);
    expect(room.lobby.hostSeat).toBe(0);
    expect(room.lobby.seats[0]!.team).toBe(3);
    room.message(a2, { t: "start" });
    expect(room.playing).toBe(true);
  });
  it("a host who refreshes mid-match is still the host and nobody else took over", () => {
    let t = 0;
    const room = new Room("ABCD", seq(), () => t);
    const a = new Fake(), b = new Fake();
    room.join(a, { t: "join", name: "Amina" });
    room.join(b, { t: "join", name: "Bilal" });
    room.message(a, { t: "start" });
    const token = a.last("welcome")!.token;
    room.disconnect(a);
    t = 5000; room.tick();
    expect(room.lobby.hostSeat).toBe(0);
    const a2 = new Fake();
    room.join(a2, { t: "join", name: "Amina", token });
    expect(a2.last("welcome")!.seat).toBe(0);
    expect(room.lobby.hostSeat).toBe(0);
  });
});

describe("room match", () => {
  const start = () => {
    const { room, a, b } = mk();
    room.message(a, { t: "config", map: "steppe", players: 3 });
    room.message(a, { t: "seat", seat: 2, set: { kind: "ai", level: "easy" } });
    room.message(b, { t: "start" }); // not the host: ignored
    expect(room.playing).toBe(false);
    room.message(a, { t: "start" });
    return { room, a, b };
  };
  it("starts with everyone told their seat and the map, then streams snapshots", () => {
    const { room, a, b } = start();
    expect(room.playing).toBe(true);
    expect(a.last("ready")).toMatchObject({ seat: 0, players: 3 });
    expect(b.last("ready")).toMatchObject({ seat: 1 });
    const map = a.last("ready")!.map;
    expect(map.tiles.length).toBe(map.w * map.h); // a three-player steppe: square, sized by MAPGEN.sizes
    expect(map.w).toBe(MAPGEN.sizes[3]![0]);
    room.tick();
    room.tick();
    expect(a.snaps.length).toBe(2);
    expect(b.snaps[0]!.viewer).toBe(1);
    expect(a.snaps[1]!.tick).toBe(2);
  });
  it("every viewer receives the same terrain changes (diffs are not stolen by the first snapshot)", () => {
    const { room, a, b } = start();
    const w = room.world!;
    w.dirty.add(5);
    room.tick();
    expect(a.snaps[0]!.tiles.length).toBeGreaterThan(0);
    expect(b.snaps[0]!.tiles.length).toBe(a.snaps[0]!.tiles.length);
    room.tick();
    expect(a.snaps[1]!.tiles.length).toBe(0);
  });
  it("accepts commands only for your own seat and rejects malformed ones", () => {
    const { room, a, b } = start();
    const w = room.world!;
    const mine = w.units.find((u) => u.owner === 0 && u.kind === "settler")!;
    const x0 = mine.x;
    // player 1 tries to move player 0's settler by claiming to be owner 0
    room.message(b, { t: "cmd", cmd: { t: "move", owner: 0, ids: [mine.id], x: 5, y: 5, formation: "line" } });
    room.tick();
    expect(mine.order.t).toBe("idle");
    room.message(a, { t: "cmd", cmd: { t: "move", owner: 0, ids: [mine.id, 1.5], x: 5, y: 5, formation: "line" } });
    room.message(a, { t: "cmd", cmd: { t: "move", owner: 0, ids: [mine.id], x: NaN, y: 5, formation: "line" } });
    room.tick();
    expect(mine.order.t).toBe("idle");
    room.message(a, { t: "cmd", cmd: { t: "move", owner: 0, ids: [mine.id], x: 40, y: 40, formation: "line" } });
    for (let i = 0; i < 10; i++) room.tick();
    expect(mine.x === x0 && mine.y === 0).toBe(false);
    expect(mine.order.t).toBe("move");
  });
  it("a dropped player can reconnect with their token and gets the match back", () => {
    const { room, b } = start();
    const token = b.last("welcome")!.token;
    room.disconnect(b);
    expect(room.lobby.seats[1]!.connected).toBe(false);
    expect(room.lobby.seats[1]!.kind).toBe("human"); // seat held during a match
    const b2 = new Fake();
    room.join(b2, { t: "join", name: "Bilal", token });
    expect(b2.last("welcome")!.seat).toBe(1);
    expect(b2.last("ready")).toBeDefined();
    room.tick();
    expect(b2.snaps.length).toBe(1);
    // a stranger can only watch a running match
    const c = new Fake();
    room.join(c, { t: "join", name: "Cara" });
    expect(c.last("welcome")).toMatchObject({ spectator: true });
  });
  it("AI seats play on their own and the match is deterministic for a seed", () => {
    const run = (): string => {
      const { room } = start();
      for (let i = 0; i < 600; i++) room.tick();
      return JSON.stringify(room.world!.units.map((u) => [u.id, Math.round(u.x), Math.round(u.y)]));
    };
    expect(run()).toBe(run());
  });
});

describe("rematch", () => {
  const ended = (): { room: Room; a: Fake; b: Fake } => {
    const { room, a, b } = mk();
    room.message(a, { t: "start" });
    room.world!.winnerTeam = 0;
    room.tick();
    expect(room.lobby.phase).toBe("ended");
    return { room, a, b };
  };
  it("a player's rematch sends everyone back to a lobby with the same seats", () => {
    const { room, a, b } = ended();
    room.message(b, { t: "rematch" });
    expect(room.lobby.phase).toBe("lobby");
    expect(a.last("lobby")!.lobby.phase).toBe("lobby");
    expect(room.lobby.seats.map((s) => s.name)).toEqual(["Amina", "Bilal"]);
    room.message(a, { t: "start" });
    expect(room.playing).toBe(true);
  });
  it("AI fill-ins become open seats again", () => {
    const room = new Room("ABCD", seq());
    const a = new Fake();
    room.join(a, { t: "join", name: "Amina" });
    room.message(a, { t: "start" });
    expect(room.lobby.seats[1]!.kind).toBe("ai");
    room.world!.winnerTeam = 0;
    room.tick();
    room.message(a, { t: "rematch" });
    expect(room.lobby.seats[1]!.kind).toBe("open");
  });
  it("reloading players rejoin their seats after a rematch, and a late joiner is not stuck", () => {
    const { room, a, b } = ended();
    const tokenA = a.last("welcome")!.token;
    room.message(a, { t: "rematch" });
    room.disconnect(a); room.disconnect(b);
    const a2 = new Fake();
    room.join(a2, { t: "join", name: "Amina", token: tokenA });
    expect(a2.last("welcome")).toMatchObject({ seat: 0 });
    expect(room.lobby.seats[1]!.connected).toBe(false);
    room.message(a2, { t: "seat", seat: 1, set: { kind: "open" } });
    const c = new Fake();
    room.join(c, { t: "join", name: "Cara" });
    expect(c.last("welcome")).toMatchObject({ seat: 1 });
  });
  it("an ended room nobody is in resets itself for the next visitor", () => {
    const { room, a, b } = ended();
    room.disconnect(a); room.disconnect(b);
    const c = new Fake();
    room.join(c, { t: "join", name: "Cara" });
    expect(room.lobby.phase).toBe("lobby");
    expect(c.last("welcome")!.spectator).toBeUndefined();
  });
});

describe("names and kicking", () => {
  it("a player renames themselves, nobody else", () => {
    const { room, a, b } = mk();
    room.message(b, { t: "seat", seat: 1, set: { name: "Bilal II" } });
    room.message(b, { t: "seat", seat: 0, set: { name: "Hacked" } });
    expect(room.lobby.seats.map((s) => s.name)).toEqual(["Amina", "Bilal II"]);
    room.message(a, { t: "seat", seat: 1, set: { name: "Host rename" } });
    expect(room.lobby.seats[1]!.name).toBe("Bilal II");
  });
  it("only the host can kick, the kicked player is told and the seat reopens", () => {
    const { room, a, b } = mk();
    room.message(b, { t: "kick", seat: 0 });
    expect(room.lobby.seats[0]!.kind).toBe("human");
    room.message(a, { t: "kick", seat: 0 }); // not yourself
    expect(room.lobby.seats[0]!.kind).toBe("human");
    room.message(a, { t: "kick", seat: 1 });
    expect(b.last("error")!.message).toMatch(/removed/i);
    expect(room.lobby.seats[1]!.kind).toBe("open");
    const c = new Fake();
    room.join(c, { t: "join", name: "Cara" });
    expect(c.last("welcome")).toMatchObject({ seat: 1 });
  });
});

describe("surviving a restart", () => {
  const roundTrip = (room: Room): Room => {
    const fresh = new Room("ABCD", seq());
    expect(fresh.restore(structuredClone(room.save()))).toBe(true);
    return fresh;
  };
  it("a running match comes back after a restart, players reconnect by token and play on", () => {
    const { room, a, b } = mk();
    room.message(a, { t: "start" });
    for (let i = 0; i < 40; i++) room.tick();
    const tokenB = b.last("welcome")!.token;
    const back = roundTrip(room);
    expect(back.playing).toBe(true);
    expect(back.world!.tick).toBe(room.world!.tick);
    const b2 = new Fake();
    back.join(b2, { t: "join", name: "Bilal", token: tokenB });
    expect(b2.last("welcome")).toMatchObject({ seat: 1 });
    expect(b2.last("ready")).toBeDefined();
    back.tick();
    expect(b2.snaps.length).toBe(1);
    expect(back.world!.tick).toBe(room.world!.tick + 1);
  });
  it("a save from another version is dropped, not loaded", () => {
    const { room } = mk();
    const save = structuredClone(room.save());
    save.v = 999;
    expect(new Room("ABCD", seq()).restore(save)).toBe(false);
    expect(new Room("ABCD", seq()).restore(undefined)).toBe(false);
  });
  it("a tick that throws does not end the match; only a world that stays broken does", () => {
    const { room, a } = mk();
    room.message(a, { t: "start" });
    const w = room.world!;
    const units = w.units;
    (w as unknown as { units: unknown }).units = null;
    const err = console.error;
    console.error = () => {};
    room.tick();
    expect(room.lobby.phase).toBe("playing"); // one failure: carry on
    (w as unknown as { units: unknown }).units = units;
    room.tick();
    expect(room.lobby.phase).toBe("playing");
    (w as unknown as { units: unknown }).units = null;
    for (let i = 0; i < 100; i++) room.tick();
    console.error = err;
    expect(room.lobby.phase).toBe("lobby");
    expect(room.world).toBeNull();
  });
});

describe("reconnecting mid-match", () => {
  it("a dropped player's match carries on for the others, and on return they get the roads they missed", () => {
    const { room, a, b } = mk();
    room.message(a, { t: "start" });
    const tokenB = b.last("welcome")!.token;
    room.world!.map.road[100] = 1;
    room.disconnect(b);
    for (let i = 0; i < 20; i++) room.tick();
    expect(room.world!.tick).toBe(20);
    expect(a.snaps.length).toBe(20);
    expect(room.lobby.phase).toBe("playing");
    const b2 = new Fake();
    room.join(b2, { t: "join", name: "Bilal", token: tokenB });
    expect(b2.last("ready")!.roads).toContain(100);
  });
});

describe("eliminated players", () => {
  it("a player whose Citadel fell can follow other views, one still alive cannot", () => {
    const { room, a, b } = mk();
    room.message(a, { t: "start" });
    room.message(b, { t: "watch", seat: 0 }); // alive: ignored
    room.tick();
    expect(b.snaps.at(-1)!.viewer).toBe(1);
    room.world!.ps[1]!.alive = false;
    room.message(b, { t: "watch", seat: 0 });
    room.tick();
    expect(b.snaps.at(-1)!.viewer).toBe(0);
    expect(a.snaps.at(-1)!.viewer).toBe(0);
  });
});

describe("rejoining keeps the map you had explored", () => {
  it("the ready message carries the team's explored tiles, and watchers get the new team's when they switch", async () => {
    const { unpackMask } = await import("@hoj/protocol");
    const { room, a, b } = mk();
    room.message(a, { t: "start" });
    for (let i = 0; i < 30; i++) room.tick();
    const token = a.last("welcome")!.token;
    room.disconnect(a);
    const a2 = new Fake();
    room.join(a2, { t: "join", name: "Amina", token });
    const ready = a2.last("ready")!;
    const n = room.world!.map.w * room.world!.map.h;
    const mask = unpackMask(ready.explored!, n);
    expect(mask.reduce((s, v) => s + v, 0)).toBeGreaterThan(50);
    expect(Array.from(mask)).toEqual(Array.from(room.world!.explored[0]!));
    room.world!.ps[1]!.alive = false;
    room.message(b, { t: "watch", seat: 0 });
    expect(b.last("explored")).toMatchObject({ seat: 0 });
  });
});

describe("spectator count", () => {
  it("everyone in the room is told how many people are watching, as watchers come and go", () => {
    const { room, a } = mk();
    room.message(a, { t: "start" });
    const w1 = new Fake(), w2 = new Fake();
    room.join(w1, { t: "join", name: "W1" });
    expect(a.last("lobby")!.lobby.spectators).toBe(1);
    room.join(w2, { t: "join", name: "W2" });
    expect(a.last("lobby")!.lobby.spectators).toBe(2);
    expect(w1.last("lobby")!.lobby.spectators).toBe(2);
    room.disconnect(w1);
    expect(a.last("lobby")!.lobby.spectators).toBe(1);
  });
});

describe("lobby extras", () => {
  it("only the host sets handicap (steps of 10, within 30) and the Regicide toggle", () => {
    const { room, a, b } = mk();
    room.message(b, { t: "seat", seat: 1, set: { handicap: 20 } });
    expect(room.lobby.seats[1]!.handicap).toBe(0);
    room.message(a, { t: "seat", seat: 1, set: { handicap: 20 } });
    expect(room.lobby.seats[1]!.handicap).toBe(20);
    room.message(a, { t: "seat", seat: 1, set: { handicap: 25 } });
    room.message(a, { t: "seat", seat: 1, set: { handicap: 90 } });
    expect(room.lobby.seats[1]!.handicap).toBe(20);
    room.message(b, { t: "config", regicide: true });
    expect(room.lobby.regicide).toBe(false);
    room.message(a, { t: "config", regicide: true });
    expect(room.lobby.regicide).toBe(true);
  });
  it("the match carries handicap and Regicide, and Regicide gives everyone a commander", () => {
    const { room, a } = mk();
    room.message(a, { t: "seat", seat: 0, set: { commander: "" } });
    room.message(a, { t: "seat", seat: 1, set: { handicap: -30 } });
    room.message(a, { t: "config", regicide: true });
    room.message(a, { t: "start" });
    const w = room.world!;
    expect(w.regicide).toBe(true);
    expect(w.ps[1]!.rate).toBeCloseTo(0.7);
    expect(w.ps.every((p) => p.commander)).toBe(true);
  });
  it("a host rematch can rotate the map, shift teams and reroll commanders; others cannot", () => {
    const { room, a, b } = mk();
    room.message(a, { t: "seat", seat: 0, set: { commander: "salahuddin" } });
    room.message(a, { t: "start" });
    room.world!.winnerTeam = 0;
    room.tick();
    const map = room.lobby.map, teams = room.lobby.seats.map((x) => x.team);
    room.message(b, { t: "rematch", rotateMap: true, reroll: true, swapTeams: true });
    expect(room.lobby.map).toBe(map);
    expect(room.lobby.seats[0]!.commander).toBe("salahuddin");
    room.message(a, { t: "start" });
    room.world!.winnerTeam = 0;
    room.tick();
    room.message(a, { t: "rematch", rotateMap: true, reroll: true, swapTeams: true });
    expect(room.lobby.map).not.toBe(map);
    expect(room.lobby.seats[0]!.commander).toBe("random");
    expect(room.lobby.seats.map((x) => x.team)).toEqual([teams[1], teams[0]]);
  });
});

describe("host ends a running game", () => {
  it("only the host can, the match ends with no winner, and a rematch still works", () => {
    const { room, a, b } = mk();
    room.message(a, { t: "start" });
    room.message(b, { t: "end" });
    expect(room.world!.winnerTeam).toBeNull();
    room.message(a, { t: "end" });
    room.tick();
    expect(room.lobby.phase).toBe("ended");
    expect(room.world!.winnerTeam).toBe(-1);
    expect(room.world!.endedByHost).toBe(true);
    expect(b.snaps.at(-1)!.report?.endedByHost).toBe(true);
    room.message(a, { t: "rematch" });
    expect(room.lobby.phase).toBe("lobby");
  });
  it("does nothing in the lobby", () => {
    const { room, a } = mk();
    room.message(a, { t: "end" });
    expect(room.lobby.phase).toBe("lobby");
  });
});
