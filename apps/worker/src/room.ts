import {
  ALL_COMMANDER_IDS, BOT_LEVELS, botStep, COMMANDER_IDS, createWorld, endSnapshots, EVENT_DEFAULTS, exportWorld, getMapDef, HANDICAP, importWorld, MAPS, newBotMem, snapshotFor, step,
  type BotLevel, type BotMem, type Command, type CommanderId, type World, type WorldSave,
} from "@hoj/sim";
import { encodeSnap, packMask, toWireMap, type ClientMsg, type LobbyState, type SeatInfo, type ServerMsg } from "@hoj/protocol";

/** A connected player's socket, abstracted so the room logic runs (and is tested) without Cloudflare. */
export interface Conn { send(msg: ServerMsg | ArrayBuffer): void }

/**
 * Bump when the saved shape (lobby, world, bot memory) changes incompatibly. A save from another version is dropped
 * instead of loaded, so a deploy can never crash a room on state it no longer understands.
 */
export const SAVE_VERSION = 12;

/** Everything a Durable Object needs to bring a room back after a restart or deploy (sockets are not part of it). */
export interface RoomSave {
  v: number;
  lobby: LobbyState;
  tokens: Array<[string, number]>;
  tokenOf: Array<[number, string]>;
  tokenSeq: number;
  filled: number[];
  levels: BotLevel[];
  mems: Array<[number, BotMem]>;
  world: WorldSave | null;
  /** seat of the person who created the room (older saves lack it) */
  ownerSeat?: number | null;
}

const MAX_SEATS = 6;
/** consecutive failed ticks before a match is given up on */
const MAX_TICK_FAILURES = 100;
/** how long a dropped player keeps their seat (and the host role) before it is given up */
export const GRACE_MS = 30000;
/** the room creator is waited for longer: their seat and the host role are held this long after they drop */
export const OWNER_GRACE_MS = 5 * 60 * 1000;
const MAX_CMDS_PER_TICK = 120;
const MAX_IDS = 400;

const openSeat = (): SeatInfo => ({ kind: "open", name: "", connected: false, team: 0, commander: "random", level: "normal", handicap: 0 });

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
  /** eliminated players can follow anyone's view: seat -> followed seat */
  private watching = new Map<number, number>();
  private queue: Command[][] = [];
  private mems = new Map<number, BotMem>();
  private levels: BotLevel[] = [];
  private tokenSeq = 0;
  private failures = 0;
  /** seats AI filled at start, handed back as open seats on a rematch */
  private filled = new Set<number>();
  /** when each dropped human's socket went away; a seat is held for GRACE_MS so a page refresh gets it (and the host role) back */
  private leftAt = new Map<number, number>();
  /** The seat of whoever created the room: held (with the host role) for OWNER_GRACE_MS after they drop instead of GRACE_MS. */
  private ownerSeat: number | null = null;

  constructor(readonly id: string, private rand: () => number = Math.random, private now: () => number = Date.now) {
    this.lobby = { room: id, map: "steppe", ...EVENT_DEFAULTS, regicide: false, koth: false, hostSeat: 0, seats: [openSeat(), openSeat()], phase: "lobby" };
    this.lobby.seats.forEach((s, i) => (s.team = i));
  }

  get playing(): boolean { return this.lobby.phase === "playing"; }
  get connected(): number { return this.conns.size; }
  get spectators(): number { return this.specs.size; }

  // ---------- persistence ----------
  save(): RoomSave {
    return {
      v: SAVE_VERSION, lobby: this.lobby, tokens: [...this.tokens], tokenOf: [...this.tokenOf], tokenSeq: this.tokenSeq, filled: [...this.filled],
      levels: this.levels, mems: [...this.mems], world: this.world ? exportWorld(this.world) : null, ownerSeat: this.ownerSeat,
    };
  }

  /** Load a save into an empty room. Returns false (and leaves the room fresh) when it is from another version or unusable. */
  restore(s: RoomSave | undefined): boolean {
    try {
      if (!s || s.v !== SAVE_VERSION || s.lobby.room !== this.id) return false;
      const world = s.world ? importWorld(s.world) : null;
      if (s.lobby.phase !== "lobby" && !world) return false;
      this.lobby = s.lobby;
      this.lobby.seats.forEach((st) => { st.connected = false; }); // the sockets died with the old process; players reconnect by token
      this.tokens = new Map(s.tokens);
      this.tokenOf = new Map(s.tokenOf);
      this.tokenSeq = s.tokenSeq;
      this.ownerSeat = s.ownerSeat ?? (s.lobby.seats[s.lobby.hostSeat]?.kind === "human" ? s.lobby.hostSeat : null);
      this.filled = new Set(s.filled);
      this.lobby.seats.forEach((st, i) => { if (st.kind === "human") this.leftAt.set(i, this.now()); }); // everyone gets the grace window to reconnect
      this.levels = s.levels;
      this.mems = new Map(s.mems);
      this.world = world;
      return true;
    } catch (err) {
      console.error("room restore failed, starting fresh", err);
      return false;
    }
  }

  /** Hand a seat back: open it and forget its reconnect token. */
  private freeSeat(i: number): void {
    const st = this.lobby.seats[i];
    if (!st) return;
    st.kind = "open"; st.name = ""; st.connected = false;
    this.tokens.forEach((v, k) => { if (v === i) this.tokens.delete(k); });
    this.tokenOf.delete(i);
    this.leftAt.delete(i);
    if (this.ownerSeat === i) this.ownerSeat = null; // given up: nobody is waiting to reclaim it
  }

  /** Give up seats whose player has been gone longer than the grace window, and pass the host role on if the host is one of them. */
  sweep(): void {
    const now = this.now();
    let changed = false;
    for (const [i, t] of [...this.leftAt]) {
      const st = this.lobby.seats[i];
      if (!st || st.kind !== "human" || st.connected) { this.leftAt.delete(i); continue; }
      if (now - t < (i === this.ownerSeat ? OWNER_GRACE_MS : GRACE_MS)) continue;
      this.leftAt.delete(i);
      if (this.lobby.phase === "lobby") this.freeSeat(i); // in a match the seat stays theirs; only the host role moves
      changed = true;
    }
    const h = this.lobby.seats[this.lobby.hostSeat];
    if (!h || h.kind !== "human" || (!h.connected && !this.leftAt.has(this.lobby.hostSeat))) {
      const next = this.lobby.seats.findIndex((st) => st.kind === "human" && st.connected);
      if (next >= 0 && next !== this.lobby.hostSeat) { this.lobby.hostSeat = next; changed = true; }
    }
    if (changed) this.broadcastLobby();
  }

  // ---------- connections ----------
  join(conn: Conn, msg: Extract<ClientMsg, { t: "join" }>): void {
    this.sweep();
    const name = (msg.name || "Player").slice(0, 16);
    // a finished match nobody is looking at any more becomes a fresh lobby, so the room can be reused
    if (this.lobby.phase === "ended" && this.conns.size === 0) {
      this.backToLobby();
      // nobody is left to claim the other seats, so only the returning player (by token) keeps theirs
      const mine = msg.token ? this.tokens.get(msg.token) ?? -1 : -1;
      this.lobby.seats.forEach((st, i) => {
        if (st.kind !== "human" || st.connected || i === mine) return;
        this.freeSeat(i);
      });
    }
    let seat = msg.token ? this.tokens.get(msg.token) ?? -1 : -1;
    if (seat >= 0 && this.lobby.seats[seat]?.kind === "human") {
      const old = this.seatConn.get(seat);
      if (old && old !== conn) this.conns.delete(old); // a reconnect replaces the stale socket
    } else {
      seat = this.lobby.phase === "lobby" ? this.lobby.seats.findIndex((s) => s.kind === "open") : -1;
      if (seat < 0 && this.lobby.phase === "lobby" && this.lobby.seats.length < MAX_SEATS) {
        // everyone can join the lobby whatever map is chosen; seats past the map's player limit become spectators at the start
        const extra = openSeat();
        extra.team = this.lobby.seats.length;
        seat = this.lobby.seats.push(extra) - 1;
      }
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
    this.leftAt.delete(seat);
    // a returning host keeps the role; it only passes to a newcomer when there is no host seat left to wait for
    if (this.lobby.seats[this.lobby.hostSeat]?.kind !== "human") this.lobby.hostSeat = seat;

    if (this.ownerSeat === null && this.lobby.hostSeat === seat) this.ownerSeat = seat; // the first host is the room's owner
    conn.send({ t: "welcome", seat, token: this.tokenOf.get(seat)! });
    if (this.playing && this.world) conn.send(this.readyMsg(this.watching.get(seat) ?? seat));
    this.broadcastLobby();
  }
  private tokenOf = new Map<number, string>();

  /** A room that is full or already playing lets newcomers watch through a player's eyes. */
  private addSpectator(conn: Conn): void {
    const host = this.lobby.hostSeat;
    const follow = this.lobby.seats[host]?.kind === "human" ? host : 0;
    this.specs.set(conn, follow);
    conn.send({ t: "welcome", seat: follow, token: "", spectator: true });
    if (this.playing && this.world) conn.send(this.readyMsg(follow));
    this.broadcastLobby(); // everyone, so the watcher count updates
  }

  disconnect(conn: Conn): void {
    if (this.specs.delete(conn)) { this.broadcastLobby(); return; }
    const seat = this.conns.get(conn);
    if (seat === undefined) return;
    this.conns.delete(conn);
    if (this.seatConn.get(seat) === conn) {
      this.seatConn.delete(seat);
      this.lobby.seats[seat]!.connected = false;
      this.leftAt.set(seat, this.now());
    }
    this.broadcastLobby();
  }

  // ---------- messages ----------
  message(conn: Conn, msg: ClientMsg): void {
    this.sweep();
    if (this.specs.has(conn)) {
      if (msg.t === "ping") conn.send({ t: "pong", ts: msg.ts });
      else if (msg.t === "watch" && Number.isInteger(msg.seat) && msg.seat >= 0 && msg.seat < this.lobby.seats.length) { this.specs.set(conn, msg.seat); if (this.world) conn.send({ t: "explored", seat: msg.seat, bits: this.exploredFor(msg.seat) }); }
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
        if (typeof msg.fire === "boolean") this.lobby.fire = msg.fire;
        if (typeof msg.storm === "boolean") this.lobby.storm = msg.storm;
        if (typeof msg.regicide === "boolean") this.lobby.regicide = msg.regicide;
        if (typeof msg.koth === "boolean") this.lobby.koth = msg.koth;
        const def = getMapDef(this.lobby.map);
        this.packSeats(Math.min(def.maxPlayers, MAX_SEATS));
        const want = msg.players ?? this.lobby.seats.length;
        const humans = Math.max(...this.lobby.seats.map((s, i) => (s.kind === "human" ? i + 1 : 0)), 1);
        // seats with people in them are never removed by a map change: extra people simply spectate once the match starts
        const n = Math.min(MAX_SEATS, Math.max(def.minPlayers, humans, Math.min(want, Math.min(def.maxPlayers, MAX_SEATS))));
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
        if (host && set.handicap !== undefined && Number.isInteger(set.handicap) && set.handicap >= HANDICAP.min && set.handicap <= HANDICAP.max && set.handicap % HANDICAP.step === 0) s.handicap = set.handicap;
        if (set.level !== undefined && BOT_LEVELS.includes(set.level)) s.level = set.level;
        if (set.name !== undefined && s.kind === "human" && mine) s.name = String(set.name).slice(0, 16);
        if (host && set.kind !== undefined && (s.kind !== "human" || !s.connected) && (set.kind === "open" || set.kind === "ai")) {
          this.freeSeat(msg.seat);
          s.kind = set.kind;
          s.name = set.kind === "ai" ? "AI" : "";
        }
        this.broadcastLobby();
        return;
      }
      case "kick": {
        const target = this.lobby.seats[msg.seat];
        if (!host || this.lobby.phase !== "lobby" || !target || target.kind !== "human" || msg.seat === seat) return;
        const gone = this.seatConn.get(msg.seat);
        this.freeSeat(msg.seat);
        this.seatConn.delete(msg.seat);
        if (gone) { this.conns.delete(gone); gone.send({ t: "error", message: "The host removed you from the room." }); }
        this.broadcastLobby();
        return;
      }
      case "watch": {
        // a player whose Citadel has fallen becomes a spectator: they may follow any player's view
        const w = this.world;
        if (!this.playing || !w || w.ps[seat]?.alive !== false || !Number.isInteger(msg.seat) || !w.ps[msg.seat]) return;
        this.watching.set(seat, msg.seat);
        conn.send({ t: "explored", seat: msg.seat, bits: this.exploredFor(msg.seat) });
        return;
      }
      case "rematch": {
        if (this.lobby.phase !== "ended") return;
        this.backToLobby();
        if (host) this.applyRematchChanges(msg);
        this.broadcastLobby();
        return;
      }
      case "start": {
        if (!host || this.lobby.phase !== "lobby") return;
        this.startGame();
        return;
      }
      case "end": {
        const w = this.world;
        if (!host || !this.playing || !w || w.winnerTeam !== null) return;
        w.endedByHost = true;
        w.winnerTeam = -1; // the normal end-of-match flow does the rest: report, end screen, rematch
        return;
      }
      case "join": return;
    }
  }

  // ---------- the match ----------
  /** The one place a `ready` message is built: everything a (re)joining client needs to match the world. */
  private readyMsg(seat: number): ServerMsg {
    const w = this.world!;
    return { t: "ready", map: this.mapData(), players: w.players, teams: w.ps.map((p) => p.team), seat, ...(w.fire ? {} : { fire: false }), roads: this.roadTiles(), explored: this.exploredFor(seat), sources: this.sourcesFor(seat) };
  }
  private exploredFor(seat: number): string {
    const w = this.world!;
    if (w.ps[seat]?.ghost) return packMask(new Uint8Array(w.map.w * w.map.h).fill(1)); // a ghost sees everything
    return packMask(w.explored[w.ps[seat]?.team ?? 0]!);
  }
  /** Enemy Citadels and flags the viewer's team has explored the ground of: lets a rejoining client redraw their borders. */
  private sourcesFor(seat: number): number[] {
    const w = this.world!;
    const team = w.ps[seat]?.team ?? 0;
    const ex = w.explored[team]!;
    const out: number[] = [];
    for (const b of w.buildings) {
      if (b.dead || !b.built || (b.kind !== "citadel" && b.kind !== "flag") || (w.ps[b.owner]?.team ?? -1) === team) continue;
      if (ex[(b.y + (b.kind === "citadel" ? 1 : 0)) * w.map.w + b.x + (b.kind === "citadel" ? 1 : 0)]) out.push(b.id, b.owner, b.kind === "citadel" ? 0 : 1, b.x, b.y);
    }
    return out;
  }

  private roadTiles(): number[] {
    const out: number[] = [];
    this.world!.map.road.forEach((v, i) => { if (v) out.push(i); });
    return out;
  }
  private mapData() {
    const m = this.world!.map;
    return toWireMap({ w: m.w, h: m.h, tiles: m.tiles, starts: m.starts, gold: m.gold, seed: m.seed });
  }

  /** Swap two seats wholesale, with everything that points at them (sockets, tokens, host role). */
  private swapSeats(i: number, j: number): void {
    const seats = this.lobby.seats;
    [seats[i], seats[j]] = [seats[j]!, seats[i]!];
    const flip = (k: number): number => (k === i ? j : k === j ? i : k);
    for (const [t, k] of this.tokens) this.tokens.set(t, flip(k));
    for (const [conn, k] of this.conns) this.conns.set(conn, flip(k));
    const ci = this.seatConn.get(i), cj = this.seatConn.get(j);
    this.seatConn.delete(i); this.seatConn.delete(j);
    if (cj) this.seatConn.set(i, cj);
    if (ci) this.seatConn.set(j, ci);
    const ti = this.tokenOf.get(i), tj = this.tokenOf.get(j);
    this.tokenOf.delete(i); this.tokenOf.delete(j);
    if (tj) this.tokenOf.set(i, tj);
    if (ti) this.tokenOf.set(j, ti);
    const li = this.leftAt.get(i), lj = this.leftAt.get(j);
    this.leftAt.delete(i); this.leftAt.delete(j);
    if (lj !== undefined) this.leftAt.set(i, lj);
    if (li !== undefined) this.leftAt.set(j, li);
    this.lobby.hostSeat = flip(this.lobby.hostSeat);
    if (this.ownerSeat !== null) this.ownerSeat = flip(this.ownerSeat);
  }

  /** A smaller map: players and AIs in seats past its limit move into open seats inside it, so a stray open seat never leaves someone spectating. */
  private packSeats(limit: number): void {
    const seats = this.lobby.seats;
    for (let i = limit; i < seats.length; i++) {
      if (seats[i]!.kind === "open") continue;
      const j = seats.findIndex((s, k) => k < limit && s.kind === "open");
      if (j < 0) break;
      const conn = this.seatConn.get(i);
      this.swapSeats(i, j);
      if (conn) conn.send({ t: "welcome", seat: j, token: this.tokenOf.get(j) ?? "" }); // tell the player which seat is theirs now
    }
  }

  /** The map holds fewer players than are in the lobby: the lowest seats play (the host always does), the rest watch. */
  private demoteOverflow(limit: number): void {
    if (this.lobby.hostSeat >= limit) this.swapSeats(this.lobby.hostSeat, limit - 1);
    const seats = this.lobby.seats;
    for (let i = limit; i < seats.length; i++) {
      if (seats[i]!.kind !== "human") continue;
      const conn = this.seatConn.get(i);
      this.freeSeat(i);
      this.seatConn.delete(i);
      if (!conn) continue;
      this.conns.delete(conn);
      this.specs.set(conn, 0);
      conn.send({ t: "welcome", seat: 0, token: "", spectator: true });
    }
    seats.length = limit;
  }

  startGame(): void {
    const limit = Math.min(getMapDef(this.lobby.map).maxPlayers, MAX_SEATS);
    if (this.lobby.seats.length > limit) this.demoteOverflow(limit);
    const seats = this.lobby.seats;
    // empty seats are filled by AI so the match is always the size the host set up
    this.filled.clear();
    seats.forEach((s, i) => { if (s.kind === "open") { s.kind = "ai"; s.name = "AI"; this.filled.add(i); } });
    const taken = new Set(seats.map((s) => s.commander).filter((c) => c && c !== "random"));
    const pool = COMMANDER_IDS.filter((c) => !taken.has(c)) as CommanderId[];
    const commanders = seats.map((s) => {
      // Regicide needs everyone to have a commander
      if (s.commander === "random" || (this.lobby.regicide && s.commander === "")) return pool.length ? pool.splice(Math.floor(this.rand() * pool.length), 1)[0]! : null;
      return s.commander === "" ? null : (s.commander as CommanderId);
    });
    // team ids compacted so unused numbers do not create empty teams
    const ids = [...new Set(seats.map((s) => s.team))].sort((a, b) => a - b);
    const teams = seats.map((s) => ids.indexOf(s.team));
    const seed = Math.floor(this.rand() * 2 ** 31);
    this.watching.clear();
    this.world = createWorld(seed, seats.length, this.lobby.map, { teams, commanders, flood: this.lobby.flood, storm: this.lobby.storm, fire: this.lobby.fire, regicide: this.lobby.regicide, koth: this.lobby.koth, handicaps: seats.map((s) => s.handicap) });
    this.levels = seats.map((s) => s.level);
    this.mems.clear();
    this.queue = [];
    this.lobby.phase = "playing";
    for (const [conn, seat] of this.conns) conn.send(this.readyMsg(seat));
    for (const [conn, seat] of this.specs) conn.send(this.readyMsg(seat));
    this.broadcastLobby();
  }

  /** Host-chosen tweaks for the next game: the next map that fits, teams shifted one place, fresh random commanders. */
  private applyRematchChanges(o: { rotateMap?: boolean; swapTeams?: boolean; reroll?: boolean }): void {
    const seats = this.lobby.seats;
    if (o.rotateMap === true) {
      const i = MAPS.findIndex((m) => m.id === this.lobby.map);
      for (let k = 1; k <= MAPS.length; k++) {
        const m = MAPS[(i + k) % MAPS.length]!;
        if (seats.length >= m.minPlayers && seats.length <= m.maxPlayers) { this.lobby.map = m.id; break; }
      }
    }
    if (o.swapTeams === true) {
      const ids = [...new Set(seats.map((s) => s.team))].sort((a, b) => a - b);
      for (const s of seats) s.team = ids[(ids.indexOf(s.team) + 1) % ids.length]!;
    }
    if (o.reroll === true) for (const s of seats) s.commander = "random";
  }

  /** Reset a finished match to the lobby: same people, same settings, AI fill-ins open again. */
  private backToLobby(): void {
    for (const i of this.filled) { const s = this.lobby.seats[i]; if (s && s.kind === "ai") { s.kind = "open"; s.name = ""; } }
    this.filled.clear();
    this.world = null;
    this.watching.clear();
    this.queue = [];
    this.mems.clear();
    this.lobby.phase = "lobby";
    this.broadcastLobby();
  }

  /** One 10 Hz step: AI thinks, queued commands apply, everyone gets their own filtered snapshot. */
  tick(): void {
    this.sweep();
    const w = this.world;
    if (!w || this.lobby.phase !== "playing") return;
    try { this.stepMatch(w); this.failures = 0; } catch (err) {
      // a bug must not end the match: log it and carry on with the next tick. Only a tick that fails again and again
      // (the world is broken for good) sends everyone back to the lobby.
      console.error(`tick ${w.tick} failed (${this.failures + 1} in a row)`, err);
      if (++this.failures >= MAX_TICK_FAILURES) { this.failures = 0; this.backToLobby(); }
    }
  }

  private stepMatch(w: World): void {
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
      conn.send(encodeSnap({ t: "snap", ...snapshotFor(w, this.watching.get(seat) ?? seat, false) }));
    }
    for (const [conn, seat] of this.specs) conn.send(encodeSnap({ t: "snap", ...snapshotFor(w, seat, false) }));
    endSnapshots(w);
    if (w.winnerTeam !== null) {
      this.lobby.phase = "ended";
      this.broadcastLobby();
    }
  }

  private broadcastLobby(): void {
    this.lobby.spectators = this.specs.size;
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
