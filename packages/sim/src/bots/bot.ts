import { BUILDINGS, type BuildingKind } from "../data/buildings";
import { mayUseBuilding, ruleOf, trainsAt } from "../data/leaders";
import { UPGRADES } from "../data/upgrades";
import type { FormationKind } from "../formations";
import { canPlace } from "../placement";
import { areEnemies, pointCenter } from "../systems/common";
import { hillOf } from "../systems/koth";
import { ECONOMY } from "../data/combat";
import { BATTERY } from "../data/combat";
import { BOT_INTEL, BOT_POWERS, BOT_PROFILES, LEADER_BOT, type BotLevel, type BotProfile } from "../data/bots";
import { isCivilian, isMounted, UNITS } from "../data/units";
import { botHero } from "./hero";
import { botPowers, dodgeBlazes } from "./powers";
import { farLand, knownCitadels, knownNear, landCutOff, newIntel, searchSpot, seenMix, updateIntel, type Intel } from "./memory";
import { reach } from "../maps/validate";
import { nearestForest, veinAssigned, veinMiners } from "../systems/economy";
import { mayBuild, ownsTileAt } from "../systems/territory";
import { settleOk } from "../systems/nomad";
import { ferry, findDockSpot } from "./naval";
import { passable } from "../pathfinding";
import { TERRITORY } from "../data/territory";
import type { Building, Command, Unit, World } from "../types";

export interface BotMem {
  wave: number;
  /** null until first checked: must armies cross water to reach the enemy? */
  naval: boolean | null;
  level: BotLevel;
  /** what this bot has seen of its enemies (never more) */
  intel: Intel;
  /** the unit out scouting (0 = none), the tile it was sent to (-1 = none), and search tiles it could not reach */
  scout: number;
  scoutGoal: number;
  scoutSkip: number[];
  /** the attack wave in the field and how big it was when it left */
  waveIds: number[];
  waveSize: number;
  /** cavalry out raiding */
  raidIds: number[];
  /** soldiers sent to take a capture point, and which */
  captureIds: number[];
  capturePt: number;
}
export const newBotMem = (level: BotLevel = "normal"): BotMem => ({
  wave: 0, naval: null, level, intel: newIntel(), scout: 0, scoutGoal: -1, scoutSkip: [], waveIds: [], waveSize: 0, raidIds: [], captureIds: [], capturePt: 0,
});

const FORMATIONS: FormationKind[] = ["line", "square"];
type P = { x: number; y: number };
const dist = (a: P, b: P): number => Math.hypot(a.x - b.x, a.y - b.y);
const centroid = (us: ReadonlyArray<P>): P => ({ x: us.reduce((s, u) => s + u.x, 0) / us.length, y: us.reduce((s, u) => s + u.y, 0) / us.length });
/**
 * Nearest-first comparator for a seat whose home is `home`. Exact ties are common (the starting troops stand in mirrored pairs)
 * and would fall to list order, which differs between seats: break them by side, left of the line from home to the map
 * centre first, which is the same side for every seat on a symmetric map.
 */
const nearTo = (w: World, home: P, to: P) => (a: P, c: P): number => {
  const d = dist(a, to) - dist(c, to);
  if (Math.abs(d) > 1e-6) return d;
  const fx = w.map.w / 2 - home.x, fy = w.map.h / 2 - home.y;
  return (fx * (a.y - to.y) - fy * (a.x - to.x)) - (fx * (c.y - to.y) - fy * (c.x - to.x));
};

/** Angle from a point to the map centre. Placement searches start from it so seats mirrored by the map's symmetry lay out the same base. */
const towardCentre = (w: World, p: P): number => Math.atan2(w.map.h / 2 - p.y, w.map.w / 2 - p.x);

export function findSpot(w: World, owner: number, kind: BuildingKind, near: P): P | null {
  const existing = w.buildings.filter((b) => !b.dead);
  const d = BUILDINGS[kind];
  const face = towardCentre(w, near);
  for (let r = 5; r <= 11; r++) {
    for (let k = 0; k < 24; k++) {
      const a = face + ((k * 7) % 24) * (Math.PI / 12);
      const x = Math.round(near.x + Math.cos(a) * r) - Math.floor(d.w / 2);
      const y = Math.round(near.y + Math.sin(a) * r) - Math.floor(d.h / 2);
      if (canPlace(w.map, existing, kind, x, y) && mayBuild(w, owner, kind, x, y)) return { x, y };
    }
  }
  return null;
}

/** What claims ground for this player: a flag, or Umar Mukhtar's camp. */
const claimKind = (w: World, owner: number): "flag" | "camp" => (mayUseBuilding(w.ps[owner]?.commander, "flag") ? "flag" : "camp");

/** The legal flag (or camp) tile closest to a target (a vein or forest outside our borders), or null. */
function flagSpot(w: World, owner: number, tx: number, ty: number, kind: "flag" | "camp" = "flag"): P | null {
  const existing = w.buildings.filter((b) => !b.dead);
  let best: P | null = null;
  let bd = Infinity, bc = Infinity;
  const camp = kind === "camp";
  const r = BOT_INTEL.campSearch;
  for (let y = camp ? Math.max(0, Math.floor(ty - r)) : 0; y < (camp ? Math.min(w.map.h, Math.ceil(ty + r)) : w.map.h); y++) {
    for (let x = camp ? Math.max(0, Math.floor(tx - r)) : 0; x < (camp ? Math.min(w.map.w, Math.ceil(tx + r)) : w.map.w); x++) {
      if (!camp && w.territory[y * w.map.w + x] !== owner) continue; // only our own ground can hold a flag (a camp goes anywhere)
      const d = Math.hypot(x + 0.5 - tx, y + 0.5 - ty);
      // ties go to the tile nearer the map centre, not the first one scanned (which would favour the top-left seat)
      const c = Math.hypot(x + 0.5 - w.map.w / 2, y + 0.5 - w.map.h / 2);
      if (d > bd + 1e-6 || (d > bd - 1e-6 && c >= bc)) continue;
      if (!canPlace(w.map, existing, kind, x, y) || !mayBuild(w, owner, kind, x, y)) continue;
      bd = d; bc = c; best = { x, y };
    }
  }
  return best;
}

/** Idle yurt trains (Alp Arslan's packed Citadels) head for the nearest vein with gold left that they can settle beside. */
function botYurts(w: World, owner: number): Command[] {
  const cmds: Command[] = [];
  for (const u of w.units) {
    if (u.dead || u.owner !== owner || u.kind !== "yurt" || u.order.t !== "idle") continue;
    const spot = settleSpot(w, owner, u);
    if (spot) cmds.push({ t: "settle", owner, ids: [u.id], x: spot.x, y: spot.y });
  }
  return cmds;
}

/** The nearest spot beside a vein with gold left (at least `migrateFreshGold`) where a yurt train may unpack. */
function settleSpot(w: World, owner: number, from: P): P | null {
  const veins = w.map.gold.map((g, i) => ({ g, i, d: Math.hypot(g.x + 0.5 - from.x, g.y + 0.5 - from.y) }))
    .filter((v) => w.veinLeft[v.i]! >= BOT_INTEL.migrateFreshGold && v.d <= BOT_INTEL.migrateRange)
    .sort((a, c) => a.d - c.d || a.i - c.i);
  for (const v of veins) {
    const face = Math.atan2(from.y - v.g.y, from.x - v.g.x);
    for (let r = 3; r <= BOT_INTEL.expandNear; r++) {
      for (let k = 0; k < 16; k++) {
        const a = face + (k / 16) * Math.PI * 2;
        const x = Math.round(v.g.x + Math.cos(a) * r) - 1, y = Math.round(v.g.y + Math.sin(a) * r) - 1;
        if (settleOk(w, owner, x, y)) return { x, y };
      }
    }
  }
  return null;
}

/** Alp Arslan: the Citadel whose own gold is nearly dug out, to move with Great Migration (null when none, or nowhere better to go). */
function migrateFrom(w: World, owner: number, citadels: Building[]): Building | null {
  for (const c of citadels) {
    const cx = c.x + 1.5, cy = c.y + 1.5;
    const left = w.map.gold.reduce((s, g, i) => s + (Math.hypot(g.x + 0.5 - cx, g.y + 0.5 - cy) < 14 ? w.veinLeft[i]! : 0), 0);
    if (left < BOT_INTEL.migrateBelowGold && settleSpot(w, owner, { x: cx, y: cy })) return c;
  }
  return null;
}

/** A legal spot for a new Citadel a few tiles from a vein, far enough from our other Citadels. */
function citadelSpot(w: World, owner: number, vein: P, bases: P[]): P | null {
  const existing = w.buildings.filter((b) => !b.dead);
  // start on the vein's home side (safer), measured from home so mirrored seats pick mirrored spots
  const home = bases[0];
  const face = home ? Math.atan2(home.y - vein.y, home.x - vein.x) : towardCentre(w, vein);
  for (let r = 3; r <= BOT_INTEL.expandNear; r++) {
    for (let k = 0; k < 16; k++) {
      const a = face + (k / 16) * Math.PI * 2;
      const x = Math.round(vein.x + Math.cos(a) * r) - 1, y = Math.round(vein.y + Math.sin(a) * r) - 1;
      if (bases.some((c) => Math.hypot(c.x - (x + 1.5), c.y - (y + 1.5)) < TERRITORY.citadelSpacing)) continue;
      if (canPlace(w.map, existing, "citadel", x, y) && mayBuild(w, owner, "citadel", x, y)) return { x, y };
    }
  }
  return null;
}

/** Which soldier the barracks trains next, leaning on counters to what the bot has seen. */
export function barracksPick(prof: BotProfile, army: Unit[], queued: (k: Unit["kind"]) => number, intel: Intel): Unit["kind"] {
  const n = (k: Unit["kind"]): number => army.filter((u) => u.kind === k).length + queued(k);
  const inf = n("infantry"), arch = n("archer"), spear = n("spearman");
  if (prof.counters) {
    const mix = seenMix(intel);
    const total = Object.values(mix).reduce((s, v) => s + (v ?? 0), 0);
    if (total >= 4) {
      const share = (...ks: Array<Unit["kind"]>): number => ks.reduce((s, k) => s + (mix[k] ?? 0), 0) / total;
      // mounted enemies: pikes; a wall of foot: arrows
      if (share("cavalry", "knight") >= BOT_INTEL.counterShare && spear * 2 < inf + arch) return "spearman";
      if (share("infantry", "spearman", "shieldman") >= 0.5 && arch <= inf) return "archer";
    }
  }
  // from a dozen soldiers on, about one spearman in six: cheap pikes that blunt a cavalry charge
  if (army.length >= 12 && spear * 5 < inf + arch) return "spearman";
  return inf <= arch * 2 ? "infantry" : "archer";
}

/**
 * A scripted opponent that plays under fog: it acts only on what its team has seen (and remembers for a while), scouts to
 * find the enemy, defends in proportion, retreats from lost fights, raids, takes capture points and counter-builds.
 * It issues the same commands a player would and never changes the world itself.
 */
export function botStep(w: World, owner: number, mem: BotMem): Command[] {
  const me = w.ps[owner]!;
  const prof = BOT_PROFILES[mem.level];
  // every bot thinks on the same ticks: a staggered schedule would give lower seats a small, compounding head start
  if (!me.alive || w.tick % prof.thinkEvery !== 0) return [];
  const mine = w.buildings.filter((b) => b.owner === owner && !b.dead);
  // home is our oldest standing Citadel
  const citadel = mine.filter((b) => b.kind === "citadel").sort((a, c) => a.id - c.id)[0];
  // Alp Arslan's yurt trains roll to fresh gold and unpack there, even while no Citadel stands
  const yurtCmds = botYurts(w, owner);
  if (!citadel) return yurtCmds;
  mem.intel ??= newIntel(); // rooms saved before bots had memory
  updateIntel(w, owner, mem.intel);
  const intel = mem.intel;
  const home = { x: citadel.x + BUILDINGS.citadel.w / 2, y: citadel.y + BUILDINGS.citadel.h / 2 };
  const units = w.units.filter((u) => u.owner === owner && !u.dead);
  const settlers = units.filter((u) => u.kind === "settler");
  const army = units.filter((u) => !isCivilian(u.kind));
  const cmds: Command[] = prof.abilities ? botHero(w, owner) : [];
  const count = (k: BuildingKind): number => mine.filter((b) => b.kind === k).length;
  const queued = (kind: Unit["kind"]): number => mine.reduce((s, b) => s + b.queue.filter((q) => q.kind === kind).length, 0);

  // finish unattended construction sites
  const working = new Set(units.filter((u) => u.order.t === "build").map((u) => (u.order as { bid: number }).bid));
  // builders: idle settlers first, otherwise pull choppers off wood duty
  const pool = [...settlers.filter((u) => u.order.t === "idle"), ...settlers.filter((u) => u.order.t === "chop")];
  const taken = new Set<number>();
  const takeBuilders = (kind: BuildingKind, bx: number, by: number, n: number): number[] => {
    // measured from the site's centre, not its top-left corner, so mirrored seats pick mirrored builders
    const x = bx + BUILDINGS[kind].w / 2, y = by + BUILDINGS[kind].h / 2;
    const avail = pool.filter((u) => !taken.has(u.id)).sort(nearTo(w, home, { x, y }));
    const ids = avail.slice(0, n).map((u) => u.id);
    ids.forEach((id) => taken.add(id));
    return ids;
  };
  for (const b of mine) {
    if (b.built || working.has(b.id)) continue;
    const ids = takeBuilders(b.kind, b.x, b.y, 2);
    if (ids.length) cmds.push({ t: "assist", owner, ids, building: b.id });
  }

  // where the enemy is: only a Citadel we have seen. Start slots are not used; the bot has to scout like a player.
  const knownFoe = knownCitadels(intel, home)[0];
  const landReach = reach(w.map, "infantry", { x: Math.floor(home.x), y: Math.floor(home.y) });
  // can our armies walk to the enemy? If much of the land is cut off by water, they must sail: look across it
  if (mem.naval === null) mem.naval = landCutOff(w, landReach, (x, y) => passable(w.map, "infantry", x, y)) >= BOT_INTEL.navalLandShare;
  const walkable = (x: number, y: number): boolean => passable(w.map, "infantry", x, y);
  const guessFoe: P | undefined = knownFoe ?? (mem.naval ? searchSpot(w, owner, home, home, farLand(w, landReach, walkable)) ?? undefined : undefined);

  // decide the next building: first affordable candidate that actually has a legal spot
  const unbuilt = mine.filter((b) => !b.built).length;
  const wood = me.wood;
  const claim = claimKind(w, owner);
  const candidates: BuildingKind[] = [];
  if (count("barracks") < 1 && wood >= BUILDINGS.barracks.costWood) candidates.push("barracks");
  if (count("stable") < 1 && count("barracks") >= 1 && wood >= BUILDINGS.stable.costWood) candidates.push("stable");
  if (count("barracks") < prof.barracks && count("barracks") >= 1 && wood >= BUILDINGS.barracks.costWood + 150) candidates.push("barracks");
  if (count("stable") < prof.stables && count("stable") >= 1 && wood >= BUILDINGS.stable.costWood + 150) candidates.push("stable");
  if (prof.upgrades > 0 && count("armoury") < 1 && count("barracks") >= 2 && wood >= BUILDINGS.armoury.costWood + 150) candidates.push("armoury");
  if (prof.advancedUnits && count("workshop") < 1 && count("barracks") >= 2 && wood >= BUILDINGS.workshop.costWood + 100) candidates.push("workshop");
  const lead = me.commander ? LEADER_BOT[me.commander] : undefined;
  if (count("market") < (lead?.markets ?? 0) && mayUseBuilding(me.commander, "market") && count("barracks") >= 1 && wood >= BUILDINGS.market.costWood + 80) candidates.push("market");
  if (count("well") < (lead?.wells ?? 0) && count("barracks") >= 1 && wood >= BUILDINGS.well.costWood + 80) candidates.push("well");
  // a gun battery only where it can reach: inside our borders, within range of an enemy building we have seen
  if (count("battery") < (lead?.batteries ?? 0) && mayUseBuilding(me.commander, "battery") && unbuilt < 2 && me.gold >= BUILDINGS.battery.costGold + 100 && wood >= BUILDINGS.battery.costWood + 50 && count("barracks") >= 1) {
    const ours = mine.filter((b) => b.built);
    let best: { at: P; d: number } | null = null;
    for (const s of intel.buildings) {
      for (const b of ours) {
        const d = Math.hypot(b.x - s.x, b.y - s.y);
        if (d <= BATTERY.range + BOT_INTEL.batteryReach && (!best || d < best.d)) best = { at: { x: b.x + (s.x - b.x) * 0.25 + 0.5, y: b.y + (s.y - b.y) * 0.25 + 0.5 }, d };
      }
    }
    const spot = best ? findSpot(w, owner, "battery", best.at) : null;
    const inReach = spot && intel.buildings.some((s) => Math.hypot(spot.x + 1 - s.x, spot.y + 1 - s.y) <= BATTERY.range - 1);
    const ids = spot && inReach ? takeBuilders("battery", spot.x, spot.y, 2) : [];
    if (spot && ids.length) cmds.push({ t: "build", owner, ids, kind: "battery", x: spot.x, y: spot.y });
  }
  if (count("archerTower") < prof.towers && count("barracks") >= 1 && wood >= BUILDINGS.archerTower.costWood + 200) candidates.push("archerTower");
  if (mem.naval && count("dock") < 1 && wood >= BUILDINGS.dock.costWood && unbuilt < 2 && guessFoe) {
    const spot = findDockSpot(w, home, guessFoe, owner);
    if (spot) {
      const ids = takeBuilders("dock", spot.x, spot.y, 3);
      if (ids.length) cmds.push({ t: "build", owner, ids, kind: "dock", x: spot.x, y: spot.y });
    } else {
      // the shore is outside our borders: plant a flag toward it first
      const far = findDockSpot(w, home, guessFoe);
      const fs = far ? flagSpot(w, owner, far.x, far.y, claim) : null;
      const ids = fs ? takeBuilders(claim, fs.x, fs.y, 2) : [];
      if (fs && ids.length) cmds.push({ t: "build", owner, ids, kind: claim, x: fs.x, y: fs.y });
    }
  }
  if (mem.naval && count("dock") < 1) candidates.length = 0; // save wood for the dock
  // gold is measured from whichever of our Citadels is nearest (settlers carry it to the nearest one)
  const bases = mine.filter((b) => b.kind === "citadel").map((b) => ({ x: b.x + 1.5, y: b.y + 1.5 }));
  const allVeins = w.map.gold.map((g, i) => ({ i, d: Math.min(...bases.map((c) => Math.hypot(g.x + 0.5 - c.x, g.y + 0.5 - c.y))) })).filter((v) => v.d < 34 && w.veinLeft[v.i]! > 0).sort((a, c) => a.d - c.d);
  const veins = allVeins.filter((v) => ownsTileAt(w, owner, w.map.gold[v.i]!.x, w.map.gold[v.i]!.y)).sort((a, c) => a.d - c.d).slice(0, prof.veins);
  // expand borders with a flag (Umar Mukhtar: a camp): toward gold we cannot yet dig, or wood we cannot yet reach, or toward the enemy for room
  const flags = count(claim);
  const wantVein = veins.filter((v) => veinAssigned(w, v.i) < veinMiners(w, v.i)).length < Math.min(2, prof.veins) ? allVeins.find((v) => !ownsTileAt(w, owner, w.map.gold[v.i]!.x, w.map.gold[v.i]!.y)) : undefined;
  // a Supply Cache drops a finished camp straight onto the gold we want
  const cacheAt = claim === "camp" && wantVein ? flagSpot(w, owner, w.map.gold[wantVein.i]!.x + 0.5, w.map.gold[wantVein.i]!.y + 0.5, "camp") : null;
  if (unbuilt < 2 && flags < prof.flags && wood >= BUILDINGS[claim].costWood + 60 && count("barracks") >= 1) {
    const wantWood = !nearestForest(w, home.x, home.y, 22, owner) ? nearestForest(w, home.x, home.y, 34) : null;
    const goal = wantVein ? { x: w.map.gold[wantVein.i]!.x + 0.5, y: w.map.gold[wantVein.i]!.y + 0.5 } : wantWood ? { x: wantWood[0] + 0.5, y: wantWood[1] + 0.5 } : me.wood > 400 && knownFoe ? knownFoe : null;
    const spot = goal ? flagSpot(w, owner, goal.x, goal.y, claim) : null;
    if (spot) {
      const ids = takeBuilders(claim, spot.x, spot.y, 2);
      if (ids.length) cmds.push({ t: "build", owner, ids, kind: claim, x: spot.x, y: spot.y });
    }
  }
  // expand: when the gold near our Citadels runs low, raise a new Citadel by the nearest fresh vein we own
  const nearGold = allVeins.filter((v) => v.d < 14).reduce((s, v) => s + w.veinLeft[v.i]!, 0);
  const cit = BUILDINGS.citadel;
  if (unbuilt < 2 && count("citadel") < prof.citadels && nearGold < BOT_INTEL.expandBelowGold && me.gold >= cit.costGold + 100 && wood >= cit.costWood + 50) {
    const fresh = allVeins.filter((v) => v.d >= TERRITORY.citadelSpacing - BOT_INTEL.expandNear && ownsTileAt(w, owner, w.map.gold[v.i]!.x, w.map.gold[v.i]!.y));
    for (const v of fresh) {
      const g = w.map.gold[v.i]!;
      const spot = citadelSpot(w, owner, g, bases);
      if (!spot) continue;
      const ids = takeBuilders("citadel", spot.x, spot.y, 3);
      if (ids.length) cmds.push({ t: "build", owner, ids, kind: "citadel", x: spot.x, y: spot.y });
      break;
    }
  }
  if (unbuilt < 2) {
    // only what his doctrine allows, and no training hall that would train nothing for him (a workshop without mangonels)
    const usable = candidates.filter((k) => mayUseBuilding(me.commander, k) && (BUILDINGS[k].trains.length === 0 || trainsAt(me.commander, k).length > 0));
    for (const want of usable) {
      const spot = findSpot(w, owner, want, home);
      if (!spot) continue;
      const ids = takeBuilders(want, spot.x, spot.y, 2);
      if (ids.length) cmds.push({ t: "build", owner, ids, kind: want, x: spot.x, y: spot.y });
      break;
    }
  }
  // work the gold veins nearest home: idle settlers first, then spare choppers
  for (const v of veins) {
    const g = w.map.gold[v.i]!;
    const need = veinMiners(w, v.i) - veinAssigned(w, v.i);
    if (need <= 0) continue;
    const idle = settlers.filter((u) => u.order.t === "idle" && !taken.has(u.id));
    const spare = settlers.filter((u) => u.order.t === "chop" && !taken.has(u.id));
    const picks = [...idle, ...spare.slice(0, Math.max(0, spare.length - prof.minChoppers))].sort(nearTo(w, home, { x: g.x + 0.5, y: g.y + 0.5 })).slice(0, need);
    if (picks.length) { cmds.push({ t: "mine", owner, ids: picks.map((u) => u.id), vein: v.i }); picks.forEach((u) => taken.add(u.id)); }
  }
  const free = settlers.filter((u) => u.order.t === "idle" && !taken.has(u.id));
  // everyone else chops
  for (const u of free) {
    const f = nearestForest(w, home.x, home.y, 22, owner);
    if (f) cmds.push({ t: "chop", owner, ids: [u.id], tx: f[0], ty: f[1] });
  }

  // production
  const trainable = (b: Building): boolean => b.built && b.queue.length < 2;
  const needSettlers = settlers.length + queued("settler") < prof.settlers;
  if (needSettlers && trainable(citadel)) cmds.push({ t: "train", owner, building: citadel.id, unit: "settler" });
  // the next rider: knights once allowed (Knight's Stables, or free for Baybars), mounted archers mixed in where trainable
  const riderPick = (at: BuildingKind): Unit["kind"] => {
    const can = trainsAt(me.commander, at);
    const n = (["cavalry", "knight", "horseArcher"] as const).reduce((s, k) => s + army.filter((u) => u.kind === k).length + queued(k), 0);
    if (can.includes("horseArcher") && n % BOT_INTEL.horseArcherEvery === 1) return "horseArcher";
    const knightsOk = can.includes("knight") && (me.upgrades.includes("stables") || ruleOf(me.commander, "freeUnits", []).includes("knight"));
    return knightsOk && n % BOT_INTEL.knightEvery === BOT_INTEL.knightEvery - 1 ? "knight" : "cavalry";
  };
  // a doctrine that trains riders at the Citadel (Baybars) uses every Citadel once the settlers are in
  if (!needSettlers && trainsAt(me.commander, "citadel").includes("cavalry")) for (const b of mine) if (b.kind === "citadel" && trainable(b) && b.queue.length === 0) cmds.push({ t: "train", owner, building: b.id, unit: riderPick("citadel") });
  // a trade doctrine (Harun) fills its caravan quota first: a built market is served before anything else, and the soldiers' halls wait
  // for the gold meanwhile, unless enemies already stand at home
  const wantTraders = lead?.traders ?? 0;
  const traderShort = wantTraders > 0 && units.filter((u) => u.kind === "trader").length + queued("trader") < wantTraders;
  const mkt = mine.find((b) => b.kind === "market" && b.built && b.queue.length < 1);
  if (traderShort && mkt && me.gold >= UNITS.trader.costGold) cmds.push({ t: "train", owner, building: mkt.id, unit: "trader" });
  const saving = traderShort && mine.some((b) => b.kind === "market" && b.built) && !(lead?.hireThreat !== undefined && w.units.some((e) => !e.dead && w.seenUnits[me.team]!.has(e.id) && areEnemies(w, owner, e.owner) && Math.hypot(e.x - home.x, e.y - home.y) <= BOT_POWERS.homeRadius));
  for (const b of mine) {
    if (!trainable(b)) continue;
    if (saving && (b.kind === "barracks" || b.kind === "stable")) continue;
    if (b.kind === "barracks") {
      // a rider doctrine (Baybars) keeps the barracks quiet until enough of the army is mounted
      const share = lead?.riderShare;
      const riders = army.filter((u) => isMounted(u.kind)).length + queued("cavalry") + queued("knight") + queued("horseArcher");
      if (share !== undefined && army.length >= 4 && riders < army.length * share) continue;
      // a doctrine's own foot soldier (Suleiman's Janissaries) takes every Nth place in the barracks line
      const own = lead?.ownFoot, every = lead?.ownFootEvery;
      const ownN = own ? army.filter((u) => u.kind === own).length + queued(own) : 0;
      const footN = army.filter((u) => !isMounted(u.kind) && u.kind !== "mangonel" && u.kind !== "bombard" && u.kind !== "naphtha").length;
      const pick = own && every && trainsAt(me.commander, "barracks").includes(own) && ownN * every <= footN ? own : barracksPick(prof, army, queued, intel);
      cmds.push({ t: "train", owner, building: b.id, unit: pick });
    } else if (b.kind === "stable") {
      cmds.push({ t: "train", owner, building: b.id, unit: riderPick("stable") });
    } else if (b.kind === "workshop") {
      // the workshop's siege: mangonels, or Salahuddin's naphtha throwers
      const can = trainsAt(me.commander, "workshop");
      const siege = lead?.siege && can.includes(lead.siege) ? lead.siege : can[0];
      if (siege && army.filter((u) => u.kind === siege).length + queued(siege) < (lead?.siegeMax ?? BOT_INTEL.siegeMax)) cmds.push({ t: "train", owner, building: b.id, unit: siege });
    } else if (b.kind === "armoury" && b.built && !b.research && me.upgrades.length < prof.upgrades) {
      // research when there is gold and wood to spare beyond the next soldiers
      const next = BOT_INTEL.upgradeOrder.find((id) => !me.upgrades.includes(id) && !mine.some((o) => o.research?.id === id));
      const u = next ? UPGRADES[next] : undefined;
      if (next && u && me.gold >= u.costGold + BOT_INTEL.upgradeReserveGold && me.wood >= u.costWood + BOT_INTEL.upgradeReserveWood) cmds.push({ t: "research", owner, building: b.id, upgrade: next });
    } else if (b.kind === "dock" && units.filter((u) => u.kind === "boat").length + queued("boat") < 2) cmds.push({ t: "train", owner, building: b.id, unit: "boat" });
  }

  // Harun hires soldiers on the spot when enemies stand at home and gold allows the premium
  const seenFoes = w.seenUnits[me.team]!;
  const hot = lead?.hireThreat !== undefined && w.units.filter((e) => !e.dead && seenFoes.has(e.id) && areEnemies(w, owner, e.owner) && Math.hypot(e.x - home.x, e.y - home.y) <= BOT_POWERS.homeRadius).length >= lead.hireThreat;
  if (hot && ruleOf(me.commander, "hireGoldMult", 0) > 0) {
    const bar = mine.find((b) => b.kind === "barracks" && b.built);
    const pick = bar ? barracksPick(prof, army, queued, intel) : null;
    if (bar && pick && me.gold >= Math.round(UNITS[pick].costGold * ruleOf(me.commander, "hireGoldMult", 1)) + 60) cmds.push({ t: "hire", owner, building: bar.id, unit: pick });
  }
  cmds.push(...military(w, owner, mem, prof, home, army, mine, knownFoe, guessFoe, landReach));
  const moveOut = ruleOf(me.commander, "mobileCitadels", false) ? migrateFrom(w, owner, mine.filter((b) => b.kind === "citadel" && b.built)) : null;
  if (prof.abilities) cmds.push(...botPowers(w, owner, home, { cacheAt, migrateFrom: moveOut?.id ?? null }));
  cmds.push(...yurtCmds);
  cmds.push(...dodgeBlazes(w, owner)); // last, so stepping out of the fire wins over this think's attack orders
  // never ask for a unit his doctrine has given up (the shared build order knows nothing of leaders)
  return cmds.filter((c) => {
    if (c.t !== "train") return true;
    const b = w.buildingById.get(c.building);
    return !b || trainsAt(me.commander, b.kind).includes(c.unit);
  });
}

/** Scouting, defence, waves, retreats, raids and capture points: all from what the bot has seen. */
function military(w: World, owner: number, mem: BotMem, prof: BotProfile, home: P, army: Unit[], mine: Building[], knownFoe: P | undefined, guessFoe: P | undefined, landReach: Uint8Array): Command[] {
  const cmds: Command[] = [];
  const intel = mem.intel;
  const alive = new Set(army.map((u) => u.id));
  mem.waveIds = mem.waveIds.filter((id) => alive.has(id));
  mem.raidIds = mem.raidIds.filter((id) => alive.has(id));
  mem.captureIds = mem.captureIds.filter((id) => alive.has(id));
  if (!alive.has(mem.scout)) mem.scout = 0;
  const busy = new Set([...mem.waveIds, ...mem.raidIds, ...mem.captureIds, mem.scout]);
  const byId = new Map(army.map((u) => [u.id, u]));
  const citadels = mine.filter((b) => b.kind === "citadel" && b.built).map((b) => ({ x: b.x + 1.5, y: b.y + 1.5 }));
  const nearHome = (u: P): boolean => citadels.some((c) => dist(u, c) < 14);
  const move = (ids: number[], to: P, formation: FormationKind = "line", attackMove = true): void => {
    if (ids.length) cmds.push({ t: "move", owner, ids, x: to.x, y: to.y, formation, attackMove });
  };

  // 1. defence: seen enemies near any of our Citadels get an answer sized to them, not the whole army
  const fresh = intel.units.filter((s) => s.tick >= w.tick - prof.thinkEvery * 2);
  const threats = fresh.filter((s) => citadels.some((c) => dist(s, c) <= BOT_INTEL.defendRadius));
  if (threats.length > 0) {
    const at = centroid(threats);
    const want = Math.ceil(threats.length * BOT_INTEL.defendPerThreat) + BOT_INTEL.defendExtra;
    const pick = army.filter((u) => u.order.t !== "attack" && u.id !== mem.scout && dist(u, at) < 40).sort(nearTo(w, home, at)).slice(0, want);
    move(pick.map((u) => u.id), at);
    pick.forEach((u) => busy.add(u.id));
  }

  // 2. a wave that is losing falls back
  if (mem.waveIds.length > 0) {
    const wave = mem.waveIds.map((id) => byId.get(id)!);
    const c = centroid(wave);
    const foes = knownNear(intel, c.x, c.y, BOT_INTEL.fightRadius).filter((s) => s.kind !== "settler" && s.tick >= w.tick - prof.thinkEvery * 2);
    if (wave.length < mem.waveSize * (1 - BOT_INTEL.retreatLoss) && foes.length > wave.length) {
      move(mem.waveIds, home, "line", false);
      mem.waveIds = [];
    } else if (wave.every((u) => u.order.t === "idle")) {
      mem.waveIds = []; // it got where it was going: its men are free for the next plan
    }
  }

  // 3. scouting: until we know where an enemy Citadel stands, one fast soldier goes looking
  if (!knownFoe && !mem.naval) {
    const scout = mem.scout ? byId.get(mem.scout) : undefined;
    if (!scout || scout.order.t === "idle") {
      // the last search spot is still unseen though the scout stopped: it cannot get there, so stop trying it
      const ex = w.explored[w.ps[owner]!.team]!;
      if (scout && mem.scoutGoal >= 0 && !ex[mem.scoutGoal]) mem.scoutSkip.push(mem.scoutGoal);
      const pick = scout ?? army.filter((u) => u.order.t === "idle" && !busy.has(u.id)).sort((a, c) => (a.kind === "cavalry" ? 0 : 1) - (c.kind === "cavalry" ? 0 : 1) || nearTo(w, home, home)(a, c))[0];
      const goal = pick ? searchSpot(w, owner, pick, home, landReach, mem.scoutSkip) : null;
      if (pick && goal) {
        mem.scout = pick.id; busy.add(pick.id);
        mem.scoutGoal = Math.floor(goal.y) * w.map.w + Math.floor(goal.x);
        move([pick.id], goal, "line", false);
      }
    }
  } else if (mem.scout) {
    const s = byId.get(mem.scout);
    if (s && s.order.t === "idle") { move([s.id], home); mem.scout = 0; mem.scoutGoal = -1; }
  }

  // 4. raids: a few riders at settlers we have seen, turning back if the defence is too strong
  if (prof.raids) {
    if (mem.raidIds.length > 0) {
      const raid = mem.raidIds.map((id) => byId.get(id)!);
      const c = centroid(raid);
      const guards = knownNear(intel, c.x, c.y, BOT_INTEL.fightRadius).filter((s) => s.kind !== "settler" && s.tick >= w.tick - prof.thinkEvery * 2);
      if (guards.length >= raid.length * BOT_INTEL.raidFlee || raid.every((u) => u.order.t === "idle")) {
        move(mem.raidIds, home, "line", false);
        mem.raidIds = [];
      }
    } else {
      const prey = intel.units.filter((s) => s.kind === "settler").sort((a, c) => dist(a, home) - dist(c, home))[0];
      const riders = army.filter((u) => u.kind === "cavalry" && u.order.t === "idle" && !busy.has(u.id) && nearHome(u));
      if (prey && riders.length >= BOT_INTEL.raidSize + 2) {
        const ids = riders.slice(0, BOT_INTEL.raidSize).map((u) => u.id);
        mem.raidIds = ids;
        ids.forEach((id) => busy.add(id));
        move(ids, prey);
      }
    }
  }

  // 5. capture points: a small squad takes an unheld point near home that nobody is guarding
  const team = w.ps[owner]!.team;
  const ex = w.explored[team]!;
  if (mem.captureIds.length > 0) {
    const pt = w.points.find((p) => p.id === mem.capturePt);
    if (!pt || pt.team === team) { move(mem.captureIds, home, "line", false); mem.captureIds = []; }
  } else {
    const idleHome = army.filter((u) => u.order.t === "idle" && !busy.has(u.id) && nearHome(u));
    const pt = w.points
      .filter((p) => p.kind !== "mosque" && p.kind !== "pyramid" && p.team !== team && ex[p.y * w.map.w + p.x])
      .map((p) => ({ p, c: pointCenter(p) }))
      .filter(({ c }) => dist(c, home) <= BOT_INTEL.captureRange && knownNear(intel, c.x, c.y, 8).length === 0)
      .sort((a, c) => dist(a.c, home) - dist(c.c, home))[0];
    if (pt && idleHome.length > BOT_INTEL.captureSquad + 2) {
      const ids = idleHome.sort(nearTo(w, home, pt.c)).slice(0, BOT_INTEL.captureSquad).map((u) => u.id);
      mem.captureIds = ids;
      mem.capturePt = pt.p.id;
      ids.forEach((id) => busy.add(id));
      move(ids, pt.c);
    }
  }

  // 6. attack waves: at the centre prize, or a Citadel we know of; across the water, toward the land we have not seen.
  // With no enemy found yet the army waits at home for the scout
  if (threats.length > 0) return cmds;
  const hill = w.koth ? hillOf(w) : undefined;
  const goal: P | undefined = hill && hill.team !== team ? pointCenter(hill) : guessFoe;
  if (!goal) return cmds;
  const idleArmy = army.filter((u) => u.order.t === "idle" && !busy.has(u.id));
  if (mem.naval) {
    // across the water: ferry idle troops toward the enemy we know of, or the start we have not seen
    const dock = mine.find((b) => b.kind === "dock" && b.built);
    if (dock) cmds.push(...ferry(w, owner, dock, goal, idleArmy));
    // troops that landed on the far shore walk the rest of the way
    const landed = idleArmy.filter((u) => !u.inside && !nearHome(u) && dist(u, home) >= 30);
    move(landed.map((u) => u.id), goal);
    return cmds;
  }
  const atHome = idleArmy.filter((u) => nearHome(u));
  if (mem.waveIds.length === 0 && atHome.length >= prof.waveBase + mem.wave * prof.waveGrow) {
    mem.waveIds = atHome.map((u) => u.id);
    mem.waveSize = atHome.length;
    move(mem.waveIds, goal, FORMATIONS[mem.wave % FORMATIONS.length]!);
    mem.wave++;
  }
  // soldiers left idle away from home (a wave that arrived, a squad that finished) rejoin the push
  const stragglers = idleArmy.filter((u) => !nearHome(u) && !mem.waveIds.includes(u.id));
  move(stragglers.map((u) => u.id), goal);
  return cmds;
}
