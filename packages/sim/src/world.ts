import { buildingMaxHp, powerStart } from "./data/leaders";
import { stepNomads, yurtBusy, yurtStep } from "./systems/nomad";
import { stepTraders, traderStep } from "./systems/trade";
import { chargesFor } from "./stats";
import { stepPowers } from "./systems/powers";
import { stepBatteries } from "./systems/battery";
import { BUILDING_KINDS, BUILDINGS, MAX_QUEUE, TRAIN_SEC } from "./data/buildings";
import { ALL_COMMANDER_IDS, type CommanderId } from "./data/commanders";
import { ECONOMY, FIRE, VEINS, VISION } from "./data/combat";
import { POINT_KINDS } from "./data/points";
import { isForest, T } from "./data/terrain";
import { UNIT_KINDS, type UnitKind } from "./data/units";
import { HANDICAP, SANDBOX_SPAWN } from "./data/world";
import { DEFAULT_MAP_ID, getMapDef } from "./maps";
import { seatTeams } from "./maps/teamstarts";
import { nearestPassable } from "./pathfinding";
import { Rng } from "./rng";
import { stepStance } from "./systems/stance";
import { acquire, attackStep, braceStep, disengage, stepBuildingArrows } from "./systems/combat";
import { DT, isMilitary, rankOf, tileAt } from "./systems/common";
import { stepTerritory } from "./systems/territory";
import { stepCrown } from "./systems/crown";
import { stepKoth } from "./systems/koth";
import { stepResearch } from "./systems/research";
import { caravanStep } from "./systems/tribute";
import { UPGRADE_IDS, UPGRADES } from "./data/upgrades";
import { addBuilding, buildStep, chopStep, mineStep, roadStep, spawnUnit, stepConstruction, stepIncome, stepProduction, veinAssigned } from "./systems/economy";
import { burnsLikeWood, stepTiles, stepUnitFire, stepWind, torchBridge, torchForest, torchPalisade } from "./systems/fire";
import { pathTo, separate, stepMovement, stopUnit } from "./systems/movement";
import { stepHeroes, spawnHero } from "./systems/commanders";
import { applyCommand } from "./systems/orders";
import { followStep, refreshShields } from "./systems/commanders";
import { boardStep, cargoCount, followBoats, POINT_ID_BASE } from "./systems/naval";
import { garrisonStep, stepPoints } from "./systems/points";
import { stepVictory } from "./systems/victory";
import { updateVision } from "./systems/vision";
import { planEvents, stepEvents } from "./systems/events";
import { buildReport, type MatchReport } from "./systems/report";

/** The final report never changes once someone has won, so build it once per world. */
const reports = new WeakMap<World, MatchReport>();
const reportOf = (w: World): MatchReport => { let r = reports.get(w); if (!r) reports.set(w, (r = buildReport(w))); return r; };
import type { GameMap } from "./mapgen/types";
import type { Command, Unit, World } from "./types";

export interface WorldOptions {
  /** per-player team ids (default: free-for-all) */
  teams?: number[];
  /** start with a big mixed army instead of the normal opening (formation / pathing testing) */
  sandbox?: boolean;
  /** per-player commander (null / missing = none) */
  commanders?: Array<CommanderId | null>;
  /** false = no river flood / no sandstorm this match (both default on) */
  flood?: boolean;
  storm?: boolean;
  /** false = nothing can be set alight this match (default on) */
  fire?: boolean;
  /** per-player speed handicap in percent (-30..+30) */
  handicaps?: number[];
  /** losing your commander eliminates you */
  regicide?: boolean;
  /** King of the Hill mutator */
  koth?: boolean;
}

export function createWorld(seed: number, players: number, mapId: string = DEFAULT_MAP_ID, opts: WorldOptions = {}): World {
  const def = getMapDef(mapId);
  if (players < def.minPlayers || players > def.maxPlayers) throw new Error(`${def.name} supports ${def.minPlayers}-${def.maxPlayers} players`);
  return worldFromMap(def.build(seed, players), seed, players, opts);
}

/** Build a world around an existing map (used by createWorld and by tests with hand-made maps). */
export function worldFromMap(source: GameMap, seed: number, players: number, opts: WorldOptions = {}): World {
  const teams = opts.teams ?? Array.from({ length: players }, (_, i) => i);
  const map = seatTeams(source, teams); // teammates start side by side
  const n = map.w * map.h;
  const teamCount = Math.max(...teams) + 1;
  const rng = new Rng(seed ^ 0x9e3779b9);
  const world: World = {
    tick: 0, map, players,
    ps: teams.map((team, i) => ({
      team, alive: true, rate: 1 + Math.max(HANDICAP.min, Math.min(HANDICAP.max, opts.handicaps?.[i] ?? 0)) / 100, ghost: false, ghostHostile: {}, commander: null, heroRespawn: 0, heroDeaths: 0, gold: ECONOMY.startGold, wood: ECONOMY.startWood, upgrades: [], tributeAt: 0, powerCd: powerStart(opts.commanders?.[i] ?? null), kanuniT: 0, caravanT: 0,
      stats: { kills: 0, lost: 0, treesBurned: 0, bridgesBurned: 0, goldMined: 0, woodChopped: 0, commanderKills: 0, ababilHits: 0, razed: 0, spoils: 0 },
    })),
    units: [], buildings: [], unitById: new Map(), buildingById: new Map(),
    occ: new Int32Array(n), sightBlock: new Uint8Array(n), woodLeft: new Float32Array(n), tileTimer: new Float32Array(n),
    fireId: new Int32Array(n), fireCount: new Map(), nextFireId: 1, active: new Set(),
    wind: { x: 1, y: 0 }, windT: FIRE.windChangeSec, dirty: new Set(), roadDirty: new Set(), events: [],
    nextId: 1, rng,
    fog: Array.from({ length: teamCount }, () => new Uint8Array(n)),
    explored: Array.from({ length: teamCount }, () => new Uint8Array(n)),
    seenUnits: Array.from({ length: teamCount }, () => new Set<number>()),
    seenBuildings: Array.from({ length: teamCount }, () => new Set<number>()),
    winnerTeam: null,
    veinWorkers: new Int32Array(map.gold.length),
    veinLeft: Float32Array.from(map.gold, (g) => (g.kind ? VEINS[g.kind].gold : ECONOMY.veinGold)),
    points: map.points.map((pt, i) => ({ id: POINT_ID_BASE + i, kind: pt.kind, x: pt.x, y: pt.y, team: -1, prog: 0, claimant: -1, looted: false, holder: -1, garrison: 0, hadGarrison: false, swarm: new Array<number>(teamCount).fill(0) })),
    auras: [], shields: [], strikes: [],
    ...planEvents(map, seed), recentDeaths: [], bestFight: null,
    territory: new Int8Array(n).fill(-1), leader: -1, regicide: opts.regicide === true, fire: opts.fire !== false, blazes: [], koth: opts.koth === true, hold: new Array<number>(teamCount).fill(0), moments: [], terrKey: "", terrSrc: [], terrCount: new Array<number>(players).fill(0), overCap: new Array<boolean>(players).fill(false),
  };
  if (opts.flood === false) world.flood.phase = 3;
  if (opts.storm === false) world.storm.phase = 3;
  for (let i = 0; i < n; i++) if (map.tiles[i] === T.FOREST) world.woodLeft[i] = ECONOMY.woodPerForestTile;
  const a = Math.floor(rng.next() * 8) * (Math.PI / 4);
  world.wind = { x: Math.cos(a), y: Math.sin(a) };

  map.starts.forEach((s, owner) => {
    // measured from the start tile's centre, so seats mirrored by the map's symmetry spawn mirrored armies
    const dx = map.w / 2 - (s.x + 0.5);
    const dy = map.h / 2 - (s.y + 0.5);
    const len = Math.hypot(dx, dy) || 1;
    const fx = dx / len;
    const fy = dy / len;
    const px = -fy;
    const py = fx;
    addBuilding(world, owner, "citadel", s.x - 1, s.y - 1, true);
    const start: Array<[UnitKind, number]> = opts.sandbox
      ? (["cavalry", "infantry", "archer", "settler"] as const).map((k) => [k, SANDBOX_SPAWN[k]] as [UnitKind, number])
      : [["settler", 4], ["infantry", 2]];
    let row = 0;
    for (const [kind, count] of start) {
      for (let i = 0; i < count; i++) {
        spawnUnit(world, owner, kind, s.x + 0.5 + fx * (3.2 + row * 1.2) + px * (i - (count - 1) / 2) * 1.1, s.y + 0.5 + fy * (3.2 + row * 1.2) + py * (i - (count - 1) / 2) * 1.1);
      }
      row++;
    }
  });
  opts.commanders?.forEach((id, owner) => {
    if (!id || !world.ps[owner]) return;
    world.ps[owner]!.commander = id;
    // the starting Citadel was raised before the leader was known: give it his doctrine's health
    for (const b of world.buildings) if (b.owner === owner) { b.maxHp = buildingMaxHp(id, b.kind); b.hp = b.maxHp; }
    spawnHero(world, owner);
  });
  updateVision(world);
  return world;
}

export { spawnUnit };

function torchStep(w: World, u: Unit): void {
  const o = u.order;
  if (o.t !== "torch") return;
  const i = o.ty * w.map.w + o.tx;
  const t = w.map.tiles[i]!;
  const occ = w.occ[i] ? w.buildingById.get(w.occ[i]!) : undefined;
  const pal = occ && !occ.dead && burnsLikeWood(occ.kind) ? occ : null;
  if (t !== T.FOREST && t !== T.BRIDGE && !pal) { u.order = { t: "idle" }; stopUnit(u); return; }
  if (Math.hypot(u.x - (o.tx + 0.5), u.y - (o.ty + 0.5)) > 1.3) {
    if (u.repath <= 0 || u.pi * 2 >= u.path.length) { pathTo(w, u, o.tx + 0.5, o.ty + 0.5); u.repath = 8; } else u.repath--;
    return;
  }
  u.path = [];
  u.pi = 0;
  o.prog += DT;
  if (o.prog < FIRE.torchSec) return;
  if (pal) torchPalisade(w, pal);
  else if (t === T.BRIDGE) torchBridge(w, o.tx, o.ty, u.owner);
  else {
    torchForest(w, o.tx, o.ty);
    w.ps[u.owner]!.stats.treesBurned++;
  }
  // step back from the flames
  let dx = u.x - (o.tx + 0.5);
  let dy = u.y - (o.ty + 0.5);
  const len = Math.hypot(dx, dy) || 1;
  dx /= len;
  dy /= len;
  const away = nearestPassable(w.map, u.kind, Math.floor(u.x + dx * 4), Math.floor(u.y + dy * 4), 6);
  if (away) { u.order = { t: "move" }; pathTo(w, u, away[0] + 0.5, away[1] + 0.5); } else u.order = { t: "idle" };
}

export function step(w: World, cmds: readonly Command[] = []): void {
  stepTerritory(w);
  if (w.winnerTeam === null) {
    // attack orders are judged against what the attacker's team sees right now, not up to a refresh ago
    if (cmds.some((c) => c.t === "attack")) updateVision(w);
    // one bad command (a stale id, a malformed message) is dropped; it must never take the whole match down
    for (const c of cmds) { try { applyCommand(w, c); } catch { /* ignore this command */ } }
  }

  w.veinWorkers.fill(0);
  refreshShields(w);
  stepEvents(w);
  stepWind(w);
  stepTiles(w);
  const moving = new Set<number>();
  // alternate the order units act in, so no seat always strikes first (units are stored by seat, oldest first)
  const acting = w.tick % 2 ? w.units.slice().reverse() : w.units;
  for (const u of acting) {
    if (u.dead || u.inside) continue;
    if (u.charge > 0) u.charge -= DT;
    if (u.ambushT > 0) u.ambushT -= DT;
    if (u.atkT > 0) u.atkT -= DT;
    if (u.stance) stepStance(u);
    if (u.stance === 2 && u.kind === "spearman") braceStep(w, u);
    if (u.stun <= 0 && !u.stance) {
      switch (u.order.t) {
        case "idle":
          if (isMilitary(u) && u.truceT <= 0 && (w.tick + u.id) % 3 === 0) {
            const t = acquire(w, u);
            if (t) { if (!u.guard) u.guard = { x: u.x, y: u.y }; u.order = { t: "attack", target: t, auto: true }; u.repath = 0; }
            else if (u.guard) disengage(w, u);
            else if (u.follow) followStep(w, u);
          }
          break;
        case "move":
          if (u.amove && isMilitary(u) && u.truceT <= 0 && (w.tick + u.id) % 3 === 0) {
            const t = acquire(w, u);
            if (t) { u.order = { t: "attack", target: t, auto: true }; u.repath = 0; break; }
          }
          if (u.pi * 2 >= u.path.length) { u.order = { t: "idle" }; u.amove = null; }
          break;
        case "attack": attackStep(w, u); break;
        case "build": buildStep(w, u); break;
        case "chop": chopStep(w, u); break;
        case "mine": mineStep(w, u); break;
        case "garrison": garrisonStep(w, u); break;
        case "board": boardStep(w, u); break;
        case "torch": torchStep(w, u); break;
        case "road": roadStep(w, u); break;
        case "tribute": caravanStep(w, u); break;
        case "pack": case "settle": yurtStep(w, u); break;
        case "trade": traderStep(w, u); break;
      }
    }
    if (!u.stance && stepMovement(w, u)) { moving.add(u.id); u.still = 0; }
    else {
      u.still += DT;
      if (chargesFor(w, u) && u.order.t !== "attack") u.runDist = 0;
    }
  }
  followBoats(w);
  separate(w, moving);
  stepUnitFire(w);
  stepBuildingArrows(w);
  stepBatteries(w);
  stepNomads(w);
  stepTraders(w);
  stepHeroes(w);
  stepPowers(w);
  stepPoints(w);
  stepConstruction(w);
  stepProduction(w);
  stepResearch(w);
  stepIncome(w);

  // cull the dead
  if (w.units.some((u) => u.dead)) {
    w.units = w.units.filter((u) => {
      if (u.dead) w.unitById.delete(u.id);
      return !u.dead;
    });
  }
  if (w.buildings.some((b) => b.dead)) {
    w.buildings = w.buildings.filter((b) => {
      if (b.dead) w.buildingById.delete(b.id);
      return !b.dead;
    });
  }
  if (w.tick % VISION.everyTicks === 0) updateVision(w);
  if (w.tick % 10 === 0) stepVictory(w);
  stepCrown(w);
  stepKoth(w);
  w.tick++;
}

// ---------------- snapshots ----------------
export const UNIT_FLOATS = 12;
export const POINT_FLOATS = 9;
/** per building: id, owner, kind, x, y, hp, built/progress, queue length, head progress, flags, aimX, aimY, queued kinds packed base 10 (kind index + 1 per slot) */
export const BUILDING_FLOATS = 13;
/** Training queues travel as one number, a base-QUEUE_BASE digit per queued unit (kind index + 1). 24^5 stays exact in a Float32 and leaves room for 23 unit kinds. */
export const QUEUE_BASE = 24;
export const FLAG = { moving: 1, attacking: 2, burning: 4, stunned: 8, charging: 16, ambush: 32, working: 64, carryWood: 128, carryGold: 256, ghost: 512, slowed: 1024, hasted: 2048, inside: 4096, healing: 8192, dugIn: 16384, digging: 32768, rank: 65536, leaving: 524288 } as const;
export const BFLAG = { burning: 1, built: 2, attacking: 4 } as const;

export interface Snapshot {
  tick: number;
  viewer: number;
  units: Float32Array;
  buildings: Float32Array;
  /** pairs: tile index, terrain code */
  tiles: Int32Array;
  roads: Int32Array;
  /** gold, wood per player */
  res: Float32Array;
  /** per player: settlers, military units alive (public information, like a score screen) */
  pop: Int32Array;
  /** POINT_FLOATS per neutral capture point: id, kind, x, y, holder team (-1 none), progress, any swarm active (0/1), claimant team (-1 none), garrison count */
  points: Float32Array;
  /** per gold vein: gold left, settlers digging */
  veins: Float32Array;
  /** per player: commander index+1 (0 none), seconds until respawn, deaths */
  heroes: Float32Array;
  /** visibility bitmask for the viewer's team (row-major, LSB first) */
  vis: Uint8Array;
  winner: number;
  /** King of the Hill: seconds banked per team (empty when the mutator is off) */
  hold: number[];
  /** player wearing the crown, -1 = nobody */
  leader: number;
  /** players who have been eliminated (their last Citadel fell) */
  out: number[];
  /** per player: finished upgrades as bits, viewer's team only */
  upg: number[];
  /** the viewer's leader power cooldowns in seconds, one per slot (empty with no leader) */
  pw: number[];
  bz: number[];
  wind: [number, number];
  events: Array<{ k: string; x: number; y: number }>;
  /** flood [phase, seconds left in the phase]; storm [phase, x, y, radius, dirX, dirY] */
  env: { flood: [number, number]; storm: [number, number, number, number, number, number] };
  /** the post-match summary, present once the game has a winner */
  report?: MatchReport;
}

/**
 * Build a snapshot filtered to what `viewer` (and their team) can see. Clears the world's pending diffs unless
 * `clear` is false (with several viewers, build them all with false, then call `endSnapshots`).
 */
export function snapshotFor(w: World, viewer: number, clear = true): Snapshot {
  const team = w.ps[viewer]?.team ?? 0;
  const ghostView = w.ps[viewer]?.ghost === true; // a defeated player's commander sees the whole map
  const units = w.units.filter((u) => ghostView || w.ps[u.owner]!.team === team || w.seenUnits[team]!.has(u.id));
  const ua = new Float32Array(units.length * UNIT_FLOATS);
  units.forEach((u, i) => {
    const o = i * UNIT_FLOATS;
    let f = 0;
    if (u.pi * 2 < u.path.length && u.stun <= 0) f |= FLAG.moving;
    if (u.atkT > 0) f |= FLAG.attacking;
    if (u.burn > 0) f |= FLAG.burning;
    if (u.stun > 0) f |= FLAG.stunned;
    if (u.charge > 0) f |= FLAG.charging;
    if (isForest(tileAt(w, u.x, u.y)) && u.still >= 2) f |= FLAG.ambush;
    if (u.carry >= 1) f |= u.carryK === "gold" ? FLAG.carryGold : FLAG.carryWood;
    if (u.order.t === "build" || u.order.t === "chop" || u.order.t === "mine" || u.order.t === "torch" || u.order.t === "road" || yurtBusy(u)) f |= FLAG.working;
    if (u.inside) f |= FLAG.inside;
    if (u.healT > 0) f |= FLAG.healing;
    if (u.stance === 2) f |= FLAG.dugIn; else if (u.stance === 1) f |= FLAG.digging; else if (u.stance === 3) f |= FLAG.leaving; // digging = bracing up, leaving = standing down
    f |= rankOf(u) * FLAG.rank; // rank 0..4 in bits 16-18
    if (u.ghostT > 0) f |= FLAG.ghost;
    if (u.slowT > 0) f |= FLAG.slowed;
    if (u.hasteT > 0) f |= FLAG.hasted;
    ua[o + 10] = u.hero ? ALL_COMMANDER_IDS.indexOf(u.hero) + 1 : 0;
    ua[o + 11] = u.kind === "boat" ? cargoCount(w, u) : Math.max(0, u.cd);
    ua[o] = u.id; ua[o + 1] = u.owner; ua[o + 2] = UNIT_KINDS.indexOf(u.kind); ua[o + 3] = u.x; ua[o + 4] = u.y;
    ua[o + 5] = u.hp; ua[o + 6] = u.facing; ua[o + 7] = f; ua[o + 8] = u.aimX; ua[o + 9] = u.aimY;
  });
  const blds = w.buildings.filter((b) => ghostView || w.ps[b.owner]!.team === team || w.seenBuildings[team]!.has(b.id));
  const ba = new Float32Array(blds.length * BUILDING_FLOATS);
  blds.forEach((b, i) => {
    const o = i * BUILDING_FLOATS;
    const head = b.queue[0];
    ba[o] = b.id; ba[o + 1] = b.owner; ba[o + 2] = BUILDING_KINDS.indexOf(b.kind); ba[o + 3] = b.x; ba[o + 4] = b.y;
    ba[o + 5] = b.hp; ba[o + 6] = b.built ? 1 : Math.min(1, b.progress / Math.max(1, buildSecOf(b.kind)));
    ba[o + 7] = b.queue.length;
    ba[o + 8] = head ? 1 - head.left / trainSecOf(head.kind) : 0;
    ba[o + 9] = (b.burning > 0 ? BFLAG.burning : 0) | (b.built ? BFLAG.built : 0) | (b.atkT > 0 ? BFLAG.attacking : 0);
    ba[o + 10] = b.aimX; ba[o + 11] = b.aimY;
    let packed = 0;
    for (let q = Math.min(b.queue.length, MAX_QUEUE) - 1; q >= 0; q--) packed = packed * QUEUE_BASE + UNIT_KINDS.indexOf(b.queue[q]!.kind) + 1;
    ba[o + 12] = packed;
    if (b.research) {
      // an Armoury never trains: its queue fields carry the research (one item, its progress, the upgrade index + 1)
      const def = UPGRADES[b.research.id]!;
      ba[o + 7] = 1;
      ba[o + 8] = 1 - b.research.left / def.researchSec;
      ba[o + 12] = UPGRADE_IDS.indexOf(b.research.id) + 1;
    }
  });
  const tiles = new Int32Array(w.dirty.size * 2);
  let k = 0;
  for (const i of w.dirty) { tiles[k++] = i; tiles[k++] = w.map.tiles[i]!; }
  if (clear) w.dirty.clear();
  const roads = Int32Array.from(w.roadDirty);
  if (clear) w.roadDirty.clear();
  const res = new Float32Array(w.ps.length * 2);
  w.ps.forEach((p, i) => { res[i * 2] = p.gold; res[i * 2 + 1] = p.wood; });
  const pop = new Int32Array(w.ps.length * 2);
  for (const u of w.units) if (!u.dead) pop[u.owner * 2 + (u.kind === "settler" ? 0 : 1)]!++;
  const pa = new Float32Array(w.points.length * POINT_FLOATS);
  w.points.forEach((pt, i) => {
    const o = i * POINT_FLOATS;
    pa[o] = pt.id; pa[o + 1] = POINT_KINDS.indexOf(pt.kind); pa[o + 2] = pt.x; pa[o + 3] = pt.y; pa[o + 4] = pt.team;
    pa[o + 5] = pt.claimant >= 0 ? pt.prog : 0; pa[o + 6] = pt.swarm.some((s) => s > 0) ? 1 : 0;
    pa[o + 7] = pt.claimant; pa[o + 8] = pt.garrison;
  });
  const veins = new Float32Array(w.veinLeft.length * 2);
  w.veinLeft.forEach((left, i) => { veins[i * 2] = left; veins[i * 2 + 1] = veinAssigned(w, i); });
  const heroes = new Float32Array(w.ps.length * 3);
  w.ps.forEach((p, i) => { heroes[i * 3] = p.commander ? ALL_COMMANDER_IDS.indexOf(p.commander) + 1 : 0; heroes[i * 3 + 1] = Math.max(0, p.heroRespawn); heroes[i * 3 + 2] = p.heroDeaths; });
  // finished upgrades as bits, for the viewer's own team only (rivals' armouries stay a secret)
  const upg = w.ps.map((p) => (p.team === team ? p.upgrades.reduce((m, id) => m | (1 << UPGRADE_IDS.indexOf(id)), 0) : 0));
  const fog = w.fog[team]!;
  const vis = new Uint8Array(Math.ceil(fog.length / 8));
  for (let i = 0; i < fog.length; i++) if (ghostView || fog[i]) vis[i >> 3] = vis[i >> 3]! | (1 << (i & 7));
  const events = w.events;
  if (clear) w.events = [];
  return { tick: w.tick, viewer, units: ua, buildings: ba, tiles, roads, res, pop, points: pa, veins, heroes, vis, winner: w.winnerTeam ?? -2, leader: w.leader, out: w.ps.flatMap((p, i) => (p.alive ? [] : [i])), upg, pw: (w.ps[viewer]?.powerCd ?? []).map((v) => Math.ceil(v * 10) / 10),
    bz: w.blazes.filter((z) => ghostView || fog[Math.floor(z.y) * w.map.w + Math.floor(z.x)]).flatMap((z) => [Math.round(z.x * 10) / 10, Math.round(z.y * 10) / 10, z.r, Math.ceil(z.t * 10) / 10]), hold: w.koth ? w.hold.slice() : [], wind: [w.wind.x, w.wind.y], events,
    env: { flood: [w.flood.phase, Math.max(0, w.flood.t)], storm: [w.storm.phase, w.storm.x, w.storm.y, w.storm.r, w.storm.dx, w.storm.dy] },
    ...(w.winnerTeam !== null ? { report: reportOf(w) } : {}) };
}

/** After building every viewer's snapshot with `clear = false`, drop the diffs they all shared. */
export function endSnapshots(w: World): void {
  w.dirty.clear();
  w.roadDirty.clear();
  w.events = [];
}

const buildSecOf = (k: (typeof BUILDING_KINDS)[number]): number => BUILDINGS[k].buildSec;
const trainSecOf = (k: UnitKind): number => TRAIN_SEC[k];

/** Back-compat flat unit snapshot used by older tests/tools. */
export function snapshot(w: World): Float32Array {
  return snapshotFor(w, 0).units;
}

