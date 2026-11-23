import {
  ALL_COMMANDER_IDS, BOT_LEVELS, botStep, COMMANDER_IDS, createWorld, endSnapshots, EVENT_DEFAULTS, getMapDef, MAPS, newBotMem, snapshotFor, step,
  type BotLevel, type BotMem, type Command, type CommanderId, type World,
} from "@hoj/sim";
import { encodeSnap, toWireMap, type ClientMsg, type LobbyState, type SeatInfo, type ServerMsg } from "@hoj/protocol";

/** A connected player's socket, abstracted so the room logic runs (and is tested) without Cloudflare. */
export interface Conn { send(msg: ServerMsg | ArrayBuffer): void }

const MAX_SEATS = 6;
const MAX_CMDS_PER_TICK = 120;
const MAX_IDS = 400;

const openSeat = (): SeatInfo => ({ kind: "open", name: "", connected: false, team: 0, commander: "random", level: "normal" });

/**
 * One match room: lobby (seats, teams, commanders, AI difficulty), then the authoritative simulation.
 * The Durable Object feeds it sockets and a 10 Hz tick; nothing here touches Cloudflare APIs.
 */
export class Room {
  lobby: LobbyState;
  world: World | null = null;
  private tokens = new Map<string, number>();
  private conns = new Map<Conn, number>();
  private seatConn = new Map<number, Conn>();
  /** people watching: no seat, no commands; each follows one player's view */
  private specs = new Map<Conn, number>();
  private queue: Command[][] = [];
  private mems = new Map<number, BotMem>();
  private levels: BotLevel[] = [];
  private tokenSeq = 0;

  constructor(readonly id: string, private rand: () => number = Math.random) {
    this.lobby = { room: id, map: "steppe", ...EVENT_DEFAULTS, hostSeat: 0, seats: [openSeat(), openSeat()], phase: "lobby" };
    this.lobby.seats.forEach((s, i) => (s.team = i));
  }

  get playing(): boolean { return this.lobby.phase === "playing"; }
  get connected(): number { return this.conns.size; }
  get spectators(): number { return this.specs.size; }

  // ---------- connections ----------
  join(conn: Conn, msg: Extract<ClientMsg, { t: "join" }>): void {
    const name = (msg.name || "Player").slice(0, 16);
    let seat = msg.token ? this.tokens.get(msg.token) ?? -1 : -1;
    if (seat >= 0 && this.lobby.seats[seat]?.kind === "human") {
      const old = this.seatConn.get(seat);
      if (old && old !== conn) this.conns.delete(old); // a reconnect replaces the stale socket
    } else {
      seat = this.lobby.phase === "lobby" ? this.lobby.seats.findIndex((s) => s.kind === "open") : -1;
      if (seat < 0) { this.addSpectator(conn); return; }
      const s = this.lobby.seats[seat]!;
      s.kind = "human";
      s.name = name;
      const token = `${this.id}-${seat}-${(++this.tokenSeq).toString(36)}${Math.floor(this.rand() * 1e9).toString(36)}`;
      this.tokens.set(token, seat);
      this.tokenOf.set(seat, token);
    }
    const s = this.lobby.seats[seat]!;
    s.connected = true;
    if (msg.token === undefined || this.tokens.get(msg.token) !== seat) s.name = name;
    this.conns.set(conn, seat);
    this.seatConn.set(seat, conn);
    if (this.lobby.seats[this.lobby.hostSeat]?.kind !== "human" || !this.lobby.seats[this.lobby.hostSeat]!.connected) this.lobby.hostSeat = seat;
    conn.send({ t: "welcome", seat, token: this.tokenOf.get(seat)! });
    if (this.playing && this.world) conn.send({ t: "ready", map: this.mapData(), players: this.world.players, teams: this.world.ps.map((p) => p.team), seat });
    this.broadcastLobby();
  }
  private tokenOf = new Map<number, string>();

  /** A room that is full or already playing lets newcomers watch through a player's eyes. */
  private addSpectator(conn: Conn): void {
    const host = this.lobby.hostSeat;
    const follow = this.lobby.seats[host]?.kind === "human" ? host : 0;
    this.specs.set(conn, follow);
    conn.send({ t: "welcome", seat: follow, token: "", spectator: true });
    if (this.playing && this.world) conn.send({ t: "ready", map: this.mapData(), players: this.world.players, teams: this.world.ps.map((p) => p.team), seat: follow });
    conn.send({ t: "lobby", lobby: this.lobby });
  }

  disconnect(conn: Conn): void {
    if (this.specs.delete(conn)) return;
    const seat = this.conns.get(conn);
    if (seat === undefined) return;
    this.conns.delete(conn);
    if (this.seatConn.get(seat) === conn) {
      this.seatConn.delete(seat);
      this.lobby.seats[seat]!.connected = false;
      if (this.lobby.phase === "lobby") {
        // leaving the lobby frees the seat
        const s = this.lobby.seats[seat]!;
        s.kind = "open"; s.name = "";
        this.tokens.forEach((v, k) => { if (v === seat) this.tokens.delete(k); });
        this.tokenOf.delete(seat);
      }
      if (this.lobby.hostSeat === seat) {
        const next = this.lobby.seats.findIndex((s) => s.kind === "human" && s.connected);
        if (next >= 0) this.lobby.hostSeat = next;
      }
    }
    this.broadcastLobby();
  }

  // ---------- messages ----------
  message(conn: Conn, msg: ClientMsg): void {
    if (this.specs.has(conn)) {
      if (msg.t === "ping") conn.send({ t: "pong", ts: msg.ts });
      else if (msg.t === "watch" && Number.isInteger(msg.seat) && msg.seat >= 0 && msg.seat < this.lobby.seats.length) this.specs.set(conn, msg.seat);
      return; // watchers cannot command, configure or start
    }
    const seat = this.conns.get(conn);
    if (seat === undefined) return;
    const host = seat === this.lobby.hostSeat;
    switch (msg.t) {
      case "ping": conn.send({ t: "pong", ts: msg.ts }); return;
      case "cmd": {
        if (!this.playing || !msg.cmd || msg.cmd.owner !== seat) return; // you may only command your own army
        if (!validCmd(msg.cmd)) return;
        (this.queue[seat] ??= []).length < MAX_CMDS_PER_TICK && this.queue[seat]!.push(msg.cmd);
        return;
      }
      case "config": {
        if (!host || this.lobby.phase !== "lobby") return;
        if (msg.map !== undefined && MAPS.some((m) => m.id === msg.map)) this.lobby.map = msg.map;
        if (typeof msg.flood === "boolean") this.lobby.flood = msg.flood;
        if (typeof msg.storm === "boolean") this.lobby.storm = msg.storm;
        const def = getMapDef(this.lobby.map);
        const want = msg.players ?? this.lobby.seats.length;
        const humans = Math.max(...this.lobby.seats.map((s, i) => (s.kind === "human" ? i + 1 : 0)), 1);
        const n = Math.min(Math.min(def.maxPlayers, MAX_SEATS), Math.max(def.minPlayers, humans, want));
        while (this.lobby.seats.length < n) { const s = openSeat(); s.team = this.lobby.seats.length; this.lobby.seats.push(s); }
        this.lobby.seats.length = n;
        this.broadcastLobby();
        return;
      }
      case "seat": {
        if (this.lobby.phase !== "lobby") return;
        const s = this.lobby.seats[msg.seat];
        if (!s || !msg.set) return;
        const mine = msg.seat === seat;
        if (!host && !mine) return;
        const set = msg.set;
        if (set.team !== undefined && Number.isInteger(set.team) && set.team >= 0 && set.team < MAX_SEATS) s.team = set.team;
        if (set.commander !== undefined && (set.commander === "" || set.commander === "random" || (ALL_COMMANDER_IDS as readonly string[]).includes(set.commander))) s.commander = set.commander;
        if (set.level !== undefined && BOT_LEVELS.includes(set.level)) s.level = set.level;
        if (set.name !== undefined && s.kind === "human" && mine) s.name = String(set.name).slice(0, 16);
        if (host && set.kind !== undefined && s.kind !== "human" && (set.kind === "open" || set.kind === "ai")) {
          s.kind = set.kind;
          s.name = set.kind === "ai" ? "AI" : "";
        }
        this.broadcastLobby();
        return;
      }
      case "start": {
        if (!host || this.lobby.phase !== "lobby") return;
        this.startGame();
        return;
      }
      case "join": return;
    }
  }

  // ---------- the match ----------
  private mapData() {
    const m = this.world!.map;
    return toWireMap({ w: m.w, h: m.h, tiles: m.tiles, starts: m.starts, gold: m.gold, seed: m.seed });
  }

  startGame(): void {
    const seats = this.lobby.seats;
    // empty seats are filled by AI so the match is always the size the host set up
    seats.forEach((s) => { if (s.kind === "open") { s.kind = "ai"; s.name = "AI"; } });
    const taken = new Set(seats.map((s) => s.commander).filter((c) => c && c !== "random"));
    const pool = COMMANDER_IDS.filter((c) => !taken.has(c)) as CommanderId[];
    const commanders = seats.map((s) => {
      if (s.commander === "random") return pool.length ? pool.splice(Math.floor(this.rand() * pool.length), 1)[0]! : null;
      return s.commander === "" ? null : (s.commander as CommanderId);
    });
    // team ids compacted so unused numbers do not create empty teams
    const ids = [...new Set(seats.map((s) => s.team))].sort((a, b) => a - b);
    const teams = seats.map((s) => ids.indexOf(s.team));
    const seed = Math.floor(this.rand() * 2 ** 31);
    this.world = createWorld(seed, seats.length, this.lobby.map, { teams, commanders, flood: this.lobby.flood, storm: this.lobby.storm });
    this.levels = seats.map((s) => s.level);
    this.mems.clear();
    this.queue = [];
    this.lobby.phase = "playing";
    for (const [conn, seat] of this.conns) conn.send({ t: "ready", map: this.mapData(), players: seats.length, teams, seat });
    for (const [conn, seat] of this.specs) conn.send({ t: "ready", map: this.mapData(), players: seats.length, teams, seat });
    this.broadcastLobby();
  }

  /** One 10 Hz step: AI thinks, queued commands apply, everyone gets their own filtered snapshot. */
  tick(): void {
    const w = this.world;
    if (!w || this.lobby.phase !== "playing") return;
    const cmds: Command[] = [];
    this.lobby.seats.forEach((s, i) => {
      if (s.kind === "ai") {
        let mem = this.mems.get(i);
        if (!mem) this.mems.set(i, (mem = newBotMem(this.levels[i] ?? "normal")));
        cmds.push(...botStep(w, i, mem));
      } else if (this.queue[i]) cmds.push(...this.queue[i]!);
    });
    this.queue = [];
    step(w, cmds);
    for (const [conn, seat] of this.conns) {
      if (this.seatConn.get(seat) !== conn) continue;
      conn.send(encodeSnap({ t: "snap", ...snapshotFor(w, seat, false) }));
    }
    for (const [conn, seat] of this.specs) conn.send(encodeSnap({ t: "snap", ...snapshotFor(w, seat, false) }));
    endSnapshots(w);
    if (w.winnerTeam !== null) {
      this.lobby.phase = "ended";
      this.broadcastLobby();
    }
  }

  private broadcastLobby(): void {
    const msg: ServerMsg = { t: "lobby", lobby: this.lobby };
    for (const c of this.conns.keys()) c.send(msg);
    for (const c of this.specs.keys()) c.send(msg);
  }
}

/** Cheap structural check so a hostile client cannot crash the sim with malformed commands. */
function validCmd(c: Command): boolean {
  if (typeof c !== "object" || typeof c.t !== "string" || !Number.isInteger(c.owner)) return false;
  const ids = (c as { ids?: unknown }).ids;
  if (ids !== undefined && (!Array.isArray(ids) || ids.length > MAX_IDS || ids.some((v) => !Number.isInteger(v)))) return false;
  for (const v of Object.values(c)) if (typeof v === "number" && !Number.isFinite(v)) return false;
  const tiles = (c as { tiles?: unknown }).tiles;
  if (tiles !== undefined && (!Array.isArray(tiles) || tiles.length > 2000 || tiles.some((v) => !Number.isInteger(v)))) return false;
  return true;
}
