import type { BuildingKind } from "./data/buildings";
import type { CommanderId } from "./data/commanders";
import type { PointKind } from "./data/points";
import type { UnitKind } from "./data/units";
import type { FormationKind } from "./formations";
import type { GameMap } from "./mapgen/types";
import type { Rng } from "./rng";

/** u = unit, b = building, n = neutral capture point (only mosques can be attacked: it calls the Ababil) */
export type Target = { k: "u" | "b" | "n"; id: number };

export type Order =
  | { t: "idle" }
  | { t: "move"; /** running from the enemy (the Agent's army) */ fleeing?: boolean }
  | { t: "attack"; target: Target; auto: boolean; /** ticks an ordered unit target has been out of sight, and where it was last seen */ lost?: number; lx?: number; ly?: number }
  | { t: "build"; bid: number }
  | { t: "chop"; tx: number; ty: number; back: boolean }
  | { t: "mine"; vein: number; back: boolean }
  | { t: "torch"; tx: number; ty: number; prog: number }
  | { t: "road"; tiles: number[]; i: number }
  | { t: "garrison"; pid: number }
  | { t: "board"; bid: number }
  /** a tribute caravan carrying gold to an ally */
  | { t: "tribute"; to: number }
  /** a trade caravan walking from fx,fy to the stop at tx,ty (pays by the distance when it gets there) */
  | { t: "trade"; fx: number; fy: number; tx: number; ty: number }
  /** Alp Arslan's yurt train: packing up where its Citadel stood (seconds left) */
  | { t: "pack"; left: number }
  /** a yurt train heading for x,y (the new Citadel's top-left tile) to unpack there; `left` is -1 on the road, then seconds of unpacking left */
  | { t: "settle"; x: number; y: number; left: number; quick: boolean };

export interface Blaze { x: number; y: number; r: number; t: number; owner: number }

export interface Unit {
  id: number;
  owner: number;
  kind: UnitKind;
  x: number;
  y: number;
  hp: number;
  dead: boolean;
  /** flat waypoints [x,y,...] in tile coordinates */
  path: number[];
  pi: number;
  speedCap: number;
  /** catch-up multiplier while marching (>1 = hurrying to rejoin the group; 1 otherwise) */
  run: number;
  facing: number;
  order: Order;
  /** settlers: what is carried and how much (deposited at a Citadel) */
  carryK: "" | "wood" | "gold";
  carry: number;
  /** commander id, or "" for an ordinary unit */
  hero: CommanderId | "";
  /** ability cooldown left (s), and timed effects (s): haste, slow, damage mark, invisibility */
  cd: number;
  hasteT: number;
  slowT: number;
  markT: number;
  markMult: number;
  ghostT: number;
  /** seconds the healing beam stays shown (Ibn Taymiyyah) */
  healT: number;
  /** leader power timers (seconds left): Rally the Army healing, Mamluk Charge, Embassy truce (cannot attack) */
  regenT: number;
  chargeT: number;
  truceT: number;
  /** Great Migration: seconds the yurt train takes no damage */
  safeT: number;
  /** what this unit is inside: a capture-point id (garrison) or a boat unit id (0 = in the open) */
  inside: number;
  formation: FormationKind;
  /** dug-in stance: 0 none, 1 entering, 2 active, 3 leaving; seconds left in the current change */
  stance: 0 | 1 | 2 | 3;
  /** kills scored (veterancy rank derives from it) */
  kills: number;
  stanceT: number;
  /** remaining seconds stunned / on fire / charge bonus */
  stun: number;
  burn: number;
  charge: number;
  /** tiles run since last stop (cavalry charge) */
  runDist: number;
  /** seconds standing still (forest ambush) */
  still: number;
  /** frames until next repath */
  repath: number;
  /** last attack target position + seconds left to show attacking */
  aimX: number;
  aimY: number;
  atkT: number;
  /** seconds of forest-ambush bonus left */
  ambushT: number;
  /** where an auto-engaged soldier stood before it chased someone (it walks back after), and an attack-move destination */
  /** id of the commander this unit escorts (moves with them, still fights on its own) */
  follow: number;
  guard: { x: number; y: number } | null;
  amove: { x: number; y: number } | null;
  /** where the unit is heading (for repathing around new obstacles) */
  goal: { x: number; y: number } | null;
}

export interface Building {
  id: number;
  owner: number;
  kind: BuildingKind;
  /** top-left tile */
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  dead: boolean;
  built: boolean;
  /** seconds of construction done */
  progress: number;
  /** settlers working on it this tick */
  workers: number;
  queue: Array<{ kind: UnitKind; left: number; /** gold actually paid (hero discounts), refunded on cancel */ paid: number }>;
  /** the upgrade an Armoury is researching (`data/upgrades.ts`) and seconds left; null when idle */
  research: { id: string; left: number } | null;
  rally: { x: number; y: number } | null;
  /** seconds of burning left (palisades) */
  burning: number;
  /** seconds of Fortify left (takes less damage) */
  fortT: number;
  aimX: number;
  aimY: number;
  atkT: number;
}

export interface Moment {
  tick: number;
  /** commanderKill | citadelFall | firstBlood | bigFight */
  k: "commanderKill" | "citadelFall" | "firstBlood" | "bigFight";
  /** who did it (-1 none) and who suffered it */
  by: number;
  to: number;
  x: number;
  y: number;
}

export interface PlayerState {
  team: number;
  alive: boolean;
  /** handicap multiplier on gather, build and train speed (1 = even) */
  rate: number;
  /** eliminated but their commander walks the map as a neutral ghost */
  ghost: boolean;
  /** ghost only: team id -> tick until which the ghost and that team are enemies */
  ghostHostile: Record<number, number>;
  /** chosen commander (null = none) and its respawn bookkeeping */
  commander: CommanderId | null;
  heroRespawn: number;
  heroDeaths: number;
  gold: number;
  wood: number;
  /** ids of finished upgrades (`data/upgrades.ts`), in purchase order */
  upgrades: string[];
  /** tick from which this player may send tribute again */
  tributeAt: number;
  /** seconds until each of the two leader powers is ready again (empty with no leader) */
  powerCd: number[];
  /** seconds of Kanuni Order left: faster training */
  kanuniT: number;
  /** Caravanserai (Harun): seconds his caravans move and earn double */
  caravanT: number;
  stats: { kills: number; lost: number; treesBurned: number; bridgesBurned: number; goldMined: number; woodChopped: number; commanderKills: number; ababilHits: number; razed: number; spoils: number };
}

export interface WorldEvent {
  k: "death" | "bridge" | "sweep" | "ignite" | "fall" | "win" | "missile" | "strike" | "laser" | "power" | "shell" | "floodWarn" | "flood" | "floodEnd" | "stormWarn" | "storm" | "stormEnd";
  x: number;
  y: number;
  /** end point (laser beams) */
  x2?: number;
  y2?: number;
}

export type Command =
  | { t: "move"; owner: number; ids: number[]; x: number; y: number; formation: FormationKind; facing?: { x: number; y: number }; /** fight whatever is met on the way */ attackMove?: boolean }
  | { t: "stop"; owner: number; ids: number[] }
  | { t: "attack"; owner: number; ids: number[]; target: Target }
  | { t: "build"; owner: number; ids: number[]; kind: BuildingKind; x: number; y: number }
  | { t: "assist"; owner: number; ids: number[]; building: number }
  | { t: "chop"; owner: number; ids: number[]; tx: number; ty: number }
  | { t: "mine"; owner: number; ids: number[]; vein: number }
  | { t: "torch"; owner: number; ids: number[]; tx: number; ty: number }
  | { t: "road"; owner: number; ids: number[]; tiles: number[] }
  | { t: "train"; owner: number; building: number; unit: UnitKind }
  | { t: "rally"; owner: number; building: number; x: number; y: number }
  | { t: "demolish"; owner: number; building: number }
  /** remove one queued unit from a production queue and refund it */
  | { t: "cancelTrain"; owner: number; building: number; index: number }
  | { t: "research"; owner: number; building: number; upgrade: string }
  | { t: "cancelResearch"; owner: number; building: number }
  | { t: "tribute"; owner: number; to: number; amount: number }
  /** Alp Arslan packs one of his Citadels into a yurt train, or sends yurt trains to unpack at x,y (the new Citadel's top-left tile) */
  | { t: "pack"; owner: number; building: number }
  /** Harun hires a soldier at once from one of his training buildings for a premium */
  | { t: "hire"; owner: number; building: number; unit: UnitKind }
  | { t: "settle"; owner: number; ids: number[]; x: number; y: number }
  /** cast one of your leader's two map-wide powers (slot 0 or 1); x/y for ground powers, target = your building for building powers */
  | { t: "power"; owner: number; slot: number; x?: number; y?: number; target?: number }
  /** resign: the player is eliminated at once */
  | { t: "surrender"; owner: number }
  /** a commander uses their ability; target is a unit/building id for targeted abilities, x/y for ground ones */
  | { t: "garrison"; owner: number; ids: number[]; point: number }
  | { t: "ungarrison"; owner: number; point: number }
  | { t: "board"; owner: number; ids: number[]; boat: number }
  | { t: "unload"; owner: number; boat: number }
  | { t: "follow"; owner: number; ids: number[]; leader: number }
  /** spearmen brace / shieldmen raise shields (on) or stand down (off) */
  | { t: "stance"; owner: number; ids: number[]; on: boolean }
  | { t: "ability"; owner: number; id: number; target?: number; x?: number; y?: number };

export interface CapturePoint {
  id: number;
  kind: PointKind;
  x: number;
  y: number;
  /** team holding it, -1 = nobody */
  team: number;
  /** capture progress by the claimant team (0..1) */
  prog: number;
  claimant: number;
  /** ruins: the one-off first-capture gold has been paid */
  looted: boolean;
  /** the player whose unit took it (ruins pay this player while their team holds it), -1 = nobody */
  holder: number;
  /** units garrisoned inside right now, and whether anyone ever was (a wiped-out garrison loses the point) */
  garrison: number;
  hadGarrison: boolean;
  /** per team: seconds of Ababil swarm left against them */
  swarm: number[];
}

/** phase: 0 waiting, 1 warning, 2 happening, 3 over (or never, `at` < 0) */
export interface FloodState { at: number; phase: 0 | 1 | 2 | 3; t: number }
export interface StormState {
  at: number;
  phase: 0 | 1 | 2 | 3;
  x: number;
  y: number;
  dx: number;
  dy: number;
  r: number;
  /** centre when the front has fully left the map */
  endX: number;
  endY: number;
}
export interface FightRecord { deaths: number; x: number; y: number; tick: number }

export interface World {
  tick: number;
  map: GameMap;
  players: number;
  ps: PlayerState[];
  units: Unit[];
  buildings: Building[];
  unitById: Map<number, Unit>;
  buildingById: Map<number, Building>;
  /** building id occupying each tile (0 = none) */
  occ: Int32Array;
  sightBlock: Uint8Array;
  woodLeft: Float32Array;
  tileTimer: Float32Array;
  fireId: Int32Array;
  fireCount: Map<number, number>;
  nextFireId: number;
  active: Set<number>;
  wind: { x: number; y: number };
  windT: number;
  dirty: Set<number>;
  roadDirty: Set<number>;
  events: WorldEvent[];
  nextId: number;
  rng: Rng;
  /** per team: visible-tile mask and sets of visible enemy ids */
  fog: Uint8Array[];
  /** per team: every tile that team has ever seen (the explored memory the client shades) */
  explored: Uint8Array[];
  seenUnits: Array<Set<number>>;
  seenBuildings: Array<Set<number>>;
  winnerTeam: number | null;
  /** settlers digging each gold vein (map.gold index) this tick */
  veinWorkers: Int32Array;
  /** gold left in each vein */
  veinLeft: Float32Array;
  points: CapturePoint[];
  /** live Salahuddin-style auras this tick */
  auras: Array<{ team: number; x: number; y: number }>;
  /** arrow-blocking force fields this tick */
  shields: Array<{ team: number; x: number; y: number }>;
  /** incoming missiles: seconds until impact */
  strikes: Array<{ x: number; y: number; t: number; owner: number }>;
  flood: FloodState;
  storm: StormState;
  /** recent deaths (tick, x, y) and the deadliest moment so far, for the post-match "biggest fight" */
  recentDeaths: Array<[number, number, number]>;
  bestFight: FightRecord | null;
  /** owner of every tile (-1 none), derived from built Citadels and flags; rebuilt when `terrKey` changes */
  territory: Int8Array;
  terrKey: string;
  /** cached border sources, refreshed with the grid */
  terrSrc: Array<{ id: number; owner: number; x: number; y: number; r: number; citadel: boolean }>;
  /** player wearing the crown (the clear leader), -1 = nobody */
  leader: number;
  /** King of the Hill: holding the centre long enough wins; seconds banked per team */
  koth: boolean;
  hold: number[];
  /** the host ended the match early (no winner) */
  endedByHost?: boolean;
  /** Regicide: losing your commander eliminates you */
  regicide: boolean;
  /** false = the Fire match option is off: torches are refused and nothing else starts a fire */
  fire: boolean;
  /** notable events for the post-match story (bounded) */
  moments: Moment[];
  /** Salahuddin's Firestorm: open-ground blazes burning down (centre, radius, seconds left, caster) */
  blazes: Blaze[];
  /** hand-made test worlds only: switch the gather/build border rules off */
  noBorders?: boolean;
  /** walkable tiles each player owns */
  terrCount: number[];
  /** per player: more units than the territory cap allows */
  overCap: boolean[];
}
