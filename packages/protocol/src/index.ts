/** All messages between client, local sim worker, and (M5) the Cloudflare room. Change the protocol ONLY here. */
import type { Command, MatchReport } from "@hoj/sim";

export type { Command };

/** Map data sent once at match start. */
export interface MapData {
  w: number;
  h: number;
  tiles: Uint8Array;
  starts: Array<{ x: number; y: number }>;
  /** gold veins; kind main | natural | rich (unset = natural) */
  gold: Array<{ x: number; y: number; kind?: "main" | "natural" | "rich" }>;
  seed: number;
}

/** MapData as it crosses JSON (a typed array would serialise as an object). */
export type WireMap = Omit<MapData, "tiles"> & { tiles: number[] };
export const toWireMap = (m: MapData): WireMap => ({ ...m, tiles: Array.from(m.tiles) });
export const fromWireMap = (m: WireMap): MapData => ({ ...m, tiles: Uint8Array.from(m.tiles) });

/** Pack a 0/1 byte-per-tile mask into base64 bits (and back), for sending the explored map. */
export function packMask(m: Uint8Array): string {
  const out = new Uint8Array(Math.ceil(m.length / 8));
  for (let i = 0; i < m.length; i++) if (m[i]) out[i >> 3]! |= 1 << (i & 7);
  let s = "";
  for (let i = 0; i < out.length; i += 0x8000) s += String.fromCharCode(...out.subarray(i, i + 0x8000));
  return btoa(s);
}
export function unpackMask(b64: string, n: number): Uint8Array {
  const raw = atob(b64);
  const m = new Uint8Array(n);
  for (let i = 0; i < n; i++) m[i] = (raw.charCodeAt(i >> 3) >> (i & 7)) & 1;
  return m;
}

/** One state update, filtered to what the viewer's team can see. */
export interface SnapMsg {
  t: "snap";
  tick: number;
  viewer: number;
  /** UNIT_FLOATS per unit (see @hoj/sim world.ts) */
  units: Float32Array;
  /** BUILDING_FLOATS per building */
  buildings: Float32Array;
  /** pairs: tile index, new terrain code */
  tiles: Int32Array;
  /** newly built road tile indices */
  roads: Int32Array;
  /** gold, wood per player */
  res: Float32Array;
  /** settlers, military units alive per player (public) */
  pop: Int32Array;
  /** POINT_FLOATS per neutral capture point */
  points: Float32Array;
  /** per gold vein: gold left, settlers assigned */
  veins: Float32Array;
  /** per player: commander index+1, respawn seconds left, deaths */
  heroes: Float32Array;
  /** packed visibility bitmask for the viewer's team */
  vis: Uint8Array;
  /** winning team, -1 draw, -2 none yet */
  winner: number;
  /** player wearing the crown (clear leader), -1 = nobody */
  leader: number;
  /** per player: finished upgrades as bits (index in UPGRADE_IDS); only the viewer's team is filled in */
  upg: number[];
  /** the viewer's leader power cooldowns in seconds, one per slot (empty with no leader) */
  pw: number[];
  /** Firestorm blazes the viewer can see: x, y, radius, seconds left, four numbers each */
  bz: number[];
  /** players who have been eliminated (their last Citadel fell) */
  out: number[];
  /** King of the Hill: seconds banked per team, empty when off */
  hold: number[];
  wind: [number, number];
  events: Array<{ k: string; x: number; y: number; x2?: number; y2?: number }>;
  /** flood [phase 0 waiting|1 warning|2 flooding|3 over, seconds left]; storm [phase, x, y, radius, dirX, dirY] */
  env: { flood: [number, number]; storm: [number, number, number, number, number, number] };
  /** post-match summary, once someone has won */
  report?: MatchReport;
}

// ---- local mode: client <-> sim Web Worker ----
export type SimIn =
  | { t: "init"; seed: number; players: number; map?: string; sandbox?: boolean; teams?: number[]; commanders?: Array<string | null>; /** false = no river flood / no sandstorm */ flood?: boolean; storm?: boolean; /** false = nothing can be set alight */ fire?: boolean; /** Regicide mutator */ regicide?: boolean; /** King of the Hill mutator */ koth?: boolean; /** per-player speed handicap, percent */ handicaps?: number[]; /** AI difficulty per player index (easy | normal | hard) */ levels?: string[]; /** players run by scripted bots */ bots?: number[]; speed?: number }
  | { t: "cmd"; cmd: Command }
  | { t: "viewer"; player: number }
  | { t: "speed"; speed: number }
  /** offline only: freeze / resume the simulation */
  | { t: "pause"; paused: boolean };

export type SimOut = { t: "ready"; map: MapData; players: number; teams: number[]; /** false = the Fire match option is off (absent = on) */ fire?: boolean } | SnapMsg;

// ---- online mode (M5) ----
export * from "./codec";

export type SeatKind = "human" | "ai" | "open";
export interface SeatInfo {
  kind: SeatKind;
  name: string;
  connected: boolean;
  team: number;
  /** commander id, "random", or "" for none */
  commander: string;
  /** AI difficulty */
  level: "easy" | "normal" | "hard";
  /** speed handicap in percent for gathering, building and training (-30..+30, steps of 10) */
  handicap: number;
}
export interface LobbyState {
  room: string;
  map: string;
  /** map events switched on for this match */
  flood: boolean;
  storm: boolean;
  /** false = nothing can be set alight this match */
  fire: boolean;
  /** Regicide: losing your commander eliminates you */
  regicide: boolean;
  /** King of the Hill: hold the centre for 3 minutes to win */
  koth: boolean;
  hostSeat: number;
  seats: SeatInfo[];
  /** people watching without a seat */
  spectators?: number;
  phase: "lobby" | "playing" | "ended";
}

export type ClientMsg =
  | { t: "join"; name: string; token?: string }
  | { t: "config"; map?: string; players?: number; flood?: boolean; storm?: boolean; fire?: boolean; regicide?: boolean; koth?: boolean }
  | { t: "seat"; seat: number; set: Partial<Pick<SeatInfo, "kind" | "team" | "commander" | "level" | "name" | "handicap">> }
  | { t: "start" }
  /** host only, mid-match: end the game for everyone (no winner) */
  | { t: "end" }
  /** host only, in the lobby: remove another player from their seat */
  | { t: "kick"; seat: number }
  /** after the match: everyone back to the lobby for another game */
  | { t: "rematch"; /** host only: next map that fits */ rotateMap?: boolean; /** host only: shift everyone to the next team */ swapTeams?: boolean; /** host only: everyone picks a random commander */ reroll?: boolean }
  | { t: "cmd"; cmd: Command }
  /** spectators only: whose view to follow (a seat index) */
  | { t: "watch"; seat: number }
  | { t: "ping"; ts: number };

export type ServerMsg =
  /** `spectator`: no seat (seat is the player whose view you follow); you can watch but not command */
  | { t: "welcome"; seat: number; token: string; spectator?: boolean }
  | { t: "lobby"; lobby: LobbyState }
  | { t: "ready"; map: WireMap; players: number; teams: number[]; seat: number; /** false = the Fire match option is off (absent = on) */ fire?: boolean; /** built road tile indices, so a reconnecting or late client matches the world */ roads?: number[]; /** tiles the team has already explored (packMask), so a rejoin keeps its map memory */ explored?: string; /** enemy Citadels and flags on tiles the team has explored, flat [id, owner, kind (0 citadel, 1 flag), x, y], so a rejoin remembers their borders */ sources?: number[] }
  /** the explored map of the team that `seat` belongs to, sent when a watcher switches to that view */
  | { t: "explored"; seat: number; bits: string }
  | { t: "pong"; ts: number }
  | { t: "error"; message: string };
// snapshots travel as binary frames (encodeSnap / decodeSnap), not as ServerMsg
