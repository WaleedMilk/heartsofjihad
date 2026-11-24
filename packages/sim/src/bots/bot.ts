import { BUILDINGS, type BuildingKind } from "../data/buildings";
import type { FormationKind } from "../formations";
import { canPlace } from "../placement";
import { areEnemies, bCenter, pointCenter } from "../systems/common";
import { hillOf } from "../systems/koth";
import { ECONOMY } from "../data/combat";
import { BOT_PROFILES, type BotLevel } from "../data/bots";
import { botHero } from "./hero";
import { freeVein, nearestForest, veinAssigned } from "../systems/economy";
import { mayBuild, ownsTileAt } from "../systems/territory";
import { TERRITORY } from "../data/territory";
import { ferry, findDockSpot, needsFerry } from "./naval";
import type { Building, Command, Unit, World } from "../types";

const seenBy = (w: World, owner: number, e: Unit): boolean => w.seenUnits[w.ps[owner]!.team]!.has(e.id);

export interface BotMem {
  wave: number;
  /** null until first checked: must armies cross water to reach the enemy? */
  naval: boolean | null;
  level: BotLevel;
}
export const newBotMem = (level: BotLevel = "normal"): BotMem => ({ wave: 0, naval: null, level });

const FORMATIONS: FormationKind[] = ["line", "square"];


function findSpot(w: World, owner: number, kind: BuildingKind, near: { x: number; y: number }): { x: number; y: number } | null {
  const existing = w.buildings.filter((b) => !b.dead);
  const d = BUILDINGS[kind];
  for (let r = 5; r <= 11; r++) {
    for (let k = 0; k < 24; k++) {
      const a = ((k * 7 + owner * 3) % 24) * (Math.PI / 12);
      const x = Math.round(near.x + Math.cos(a) * r) - Math.floor(d.w / 2);
      const y = Math.round(near.y + Math.sin(a) * r) - Math.floor(d.h / 2);
      if (canPlace(w.map, existing, kind, x, y) && mayBuild(w, owner, kind, x, y)) return { x, y };
    }
  }
  return null;
}

/** The legal flag tile closest to a target (a vein or forest outside our borders), or null. */
function flagSpot(w: World, owner: number, tx: number, ty: number): { x: number; y: number } | null {
  const existing = w.buildings.filter((b) => !b.dead);
  let best: { x: number; y: number } | null = null;
  let bd = Infinity;
  for (let y = 0; y < w.map.h; y++) {
    for (let x = 0; x < w.map.w; x++) {
      if (w.territory[y * w.map.w + x] !== owner) continue; // only our own ground can hold a flag
      const d = Math.hypot(x + 0.5 - tx, y + 0.5 - ty);
      if (d >= bd || !canPlace(w.map, existing, "flag", x, y) || !mayBuild(w, owner, "flag", x, y)) continue;
      bd = d; best = { x, y };
    }
  }
  return best;
}

/** A simple scripted opponent: economy first, then waves at the nearest enemy Citadel. Issues the same commands a player would. */
export function botStep(w: World, owner: number, mem: BotMem): Command[] {
  const me = w.ps[owner]!;
  const prof = BOT_PROFILES[mem.level];
  if (!me.alive || (w.tick + owner * 3) % prof.thinkEvery !== 0) return [];
  const mine = w.buildings.filter((b) => b.owner === owner && !b.dead);
  const citadel = mine.find((b) => b.kind === "citadel");
  if (!citadel) return [];
  const home = bCenter(citadel);
  const units = w.units.filter((u) => u.owner === owner && !u.dead);
  const settlers = units.filter((u) => u.kind === "settler");
  const army = units.filter((u) => u.kind !== "settler" && u.kind !== "boat");
  const cmds: Command[] = prof.abilities ? botHero(w, owner) : [];
  const count = (k: BuildingKind): number => mine.filter((b) => b.kind === k).length;
  const queued = (kind: Unit["kind"]): number => mine.reduce((s, b) => s + b.queue.filter((q) => q.kind === kind).length, 0);

  // finish unattended construction sites
  const working = new Set(units.filter((u) => u.order.t === "build").map((u) => (u.order as { bid: number }).bid));
  // builders: idle settlers first, otherwise pull choppers off wood duty
  const pool = [...settlers.filter((u) => u.order.t === "idle"), ...settlers.filter((u) => u.order.t === "chop")];
  const taken = new Set<number>();
  const takeBuilders = (x: number, y: number, n: number): number[] => {
    const avail = pool.filter((u) => !taken.has(u.id)).sort((a, c) => Math.hypot(a.x - x, a.y - y) - Math.hypot(c.x - x, c.y - y));
    const ids = avail.slice(0, n).map((u) => u.id);
    ids.forEach((id) => taken.add(id));
    return ids;
  };
  for (const b of mine) {
    if (b.built || working.has(b.id)) continue;
    const ids = takeBuilders(b.x, b.y, 2);
    if (ids.length) cmds.push({ t: "assist", owner, ids, building: b.id });
  }

  // decide the next building: first affordable candidate that actually has a legal spot
  const unbuilt = mine.filter((b) => !b.built).length;
  const wood = me.wood;
  const candidates: BuildingKind[] = [];
  if (count("barracks") < 1 && wood >= BUILDINGS.barracks.costWood) candidates.push("barracks");
  if (count("stable") < 1 && count("barracks") >= 1 && wood >= BUILDINGS.stable.costWood) candidates.push("stable");
  if (count("barracks") < prof.barracks && count("barracks") >= 1 && wood >= BUILDINGS.barracks.costWood + 150) candidates.push("barracks");
  if (count("stable") < prof.stables && count("stable") >= 1 && wood >= BUILDINGS.stable.costWood + 150) candidates.push("stable");
  if (prof.advancedUnits && count("workshop") < 1 && count("barracks") >= 2 && wood >= BUILDINGS.workshop.costWood + 100) candidates.push("workshop");
  if (count("archerTower") < prof.towers && count("barracks") >= 1 && wood >= BUILDINGS.archerTower.costWood + 200) candidates.push("archerTower");
  const foe = w.buildings.filter((b) => b.kind === "citadel" && !b.dead && areEnemies(w, owner, b.owner)).sort((a, c) => Math.hypot(bCenter(a).x - home.x, bCenter(a).y - home.y) - Math.hypot(bCenter(c).x - home.x, bCenter(c).y - home.y))[0];
  if (mem.naval === null && foe) mem.naval = needsFerry(w, home, foe);
  if (mem.naval && count("dock") < 1 && wood >= BUILDINGS.dock.costWood && unbuilt < 2 && foe) {
    const spot = findDockSpot(w, home, bCenter(foe), owner);
    if (spot) {
      const ids = takeBuilders(spot.x, spot.y, 3);
      if (ids.length) cmds.push({ t: "build", owner, ids, kind: "dock", x: spot.x, y: spot.y });
    } else {
      // the shore is outside our borders: plant a flag toward it first
      const far = findDockSpot(w, home, bCenter(foe));
      const fs = far ? flagSpot(w, owner, far.x, far.y) : null;
      const ids = fs ? takeBuilders(fs.x, fs.y, 2) : [];
      if (fs && ids.length) cmds.push({ t: "build", owner, ids, kind: "flag", x: fs.x, y: fs.y });
    }
  }
  if (mem.naval && count("dock") < 1) candidates.length = 0; // save wood for the dock
  const allVeins = w.map.gold.map((g, i) => ({ i, d: Math.hypot(g.x + 0.5 - home.x, g.y + 0.5 - home.y) })).filter((v) => v.d < 34 && w.veinLeft[v.i]! > 0).sort((a, c) => a.d - c.d);
  const veins = allVeins.filter((v) => ownsTileAt(w, owner, w.map.gold[v.i]!.x, w.map.gold[v.i]!.y)).sort((a, c) => a.d - c.d).slice(0, prof.veins);
  // expand borders with a flag: toward gold we cannot yet dig, or wood we cannot yet reach, or just more room for units
  const flags = count("flag");
  if (unbuilt < 2 && flags < prof.flags && wood >= BUILDINGS.flag.costWood + 60 && count("barracks") >= 1) {
    const wantVein = veins.filter((v) => veinAssigned(w, v.i) < ECONOMY.minersPerVein).length < Math.min(2, prof.veins) ? allVeins.find((v) => !ownsTileAt(w, owner, w.map.gold[v.i]!.x, w.map.gold[v.i]!.y)) : undefined;
    const wantWood = !nearestForest(w, home.x, home.y, 22, owner) ? nearestForest(w, home.x, home.y, 34) : null;
    const goal = wantVein ? { x: w.map.gold[wantVein.i]!.x + 0.5, y: w.map.gold[wantVein.i]!.y + 0.5 } : wantWood ? { x: wantWood[0] + 0.5, y: wantWood[1] + 0.5 } : flags < prof.flags && me.wood > 400 && foe ? { x: bCenter(foe).x, y: bCenter(foe).y } : null;
    const spot = goal ? flagSpot(w, owner, goal.x, goal.y) : null;
    if (spot) {
      const ids = takeBuilders(spot.x, spot.y, 2);
      if (ids.length) cmds.push({ t: "build", owner, ids, kind: "flag", x: spot.x, y: spot.y });
    }
  }
  void TERRITORY;
  if (unbuilt < 2) {
    for (const want of candidates) {
      const spot = findSpot(w, owner, want, home);
      if (!spot) continue;
      const ids = takeBuilders(spot.x, spot.y, 2);
      if (ids.length) cmds.push({ t: "build", owner, ids, kind: want, x: spot.x, y: spot.y });
      break;
    }
  }
  // work the gold veins nearest home: idle settlers first, then spare choppers
  for (const v of veins) {
    const g = w.map.gold[v.i]!;
    const need = ECONOMY.minersPerVein - veinAssigned(w, v.i);
    if (need <= 0) continue;
    const idle = settlers.filter((u) => u.order.t === "idle" && !taken.has(u.id));
    const spare = settlers.filter((u) => u.order.t === "chop" && !taken.has(u.id));
    const picks = [...idle, ...spare.slice(0, Math.max(0, spare.length - prof.minChoppers))].sort((a, c) => Math.hypot(a.x - g.x, a.y - g.y) - Math.hypot(c.x - g.x, c.y - g.y)).slice(0, need);
    if (picks.length) { cmds.push({ t: "mine", owner, ids: picks.map((u) => u.id), vein: v.i }); picks.forEach((u) => taken.add(u.id)); }
  }
  void freeVein;
  const free = settlers.filter((u) => u.order.t === "idle" && !taken.has(u.id));
  // everyone else chops
  for (const u of free) {
    const f = nearestForest(w, home.x, home.y, 22, owner);
    if (f) cmds.push({ t: "chop", owner, ids: [u.id], tx: f[0], ty: f[1] });
  }

  // production
  const trainable = (b: Building): boolean => b.built && b.queue.length < 2;
  if (settlers.length + queued("settler") < prof.settlers && trainable(citadel)) cmds.push({ t: "train", owner, building: citadel.id, unit: "settler" });
  for (const b of mine) {
    if (!trainable(b)) continue;
    if (b.kind === "barracks") {
      const inf = army.filter((u) => u.kind === "infantry").length + queued("infantry");
      const arch = army.filter((u) => u.kind === "archer").length + queued("archer");
      const spear = army.filter((u) => u.kind === "spearman").length + queued("spearman");
      // from a dozen soldiers on, about one spearman in six: cheap pikes that blunt a cavalry charge
      const kind: Unit["kind"] = army.length >= 12 && spear * 5 < inf + arch ? "spearman" : inf <= arch * 2 ? "infantry" : "archer";
      cmds.push({ t: "train", owner, building: b.id, unit: kind });
    } else if (b.kind === "stable") {
      cmds.push({ t: "train", owner, building: b.id, unit: "cavalry" });
    } else if (b.kind === "workshop") {
      if (army.filter((u) => u.kind === "mangonel").length + queued("mangonel") < 3) cmds.push({ t: "train", owner, building: b.id, unit: "mangonel" });
    } else if (b.kind === "dock" && units.filter((u) => u.kind === "boat").length + queued("boat") < 2) cmds.push({ t: "train", owner, building: b.id, unit: "boat" });
  }

  // military
  const enemies = w.buildings.filter((b) => b.kind === "citadel" && !b.dead && areEnemies(w, owner, b.owner));
  const target = enemies.sort((a, c) => Math.hypot(bCenter(a).x - home.x, bCenter(a).y - home.y) - Math.hypot(bCenter(c).x - home.x, bCenter(c).y - home.y))[0];
  const threat = w.units.find((e) => !e.dead && areEnemies(w, owner, e.owner) && Math.hypot(e.x - home.x, e.y - home.y) < 14);
  const idleArmy = army.filter((u) => u.order.t === "idle");
  if (threat && army.length > 0) {
    cmds.push({ t: "attack", owner, ids: army.filter((u) => u.order.t !== "attack").map((u) => u.id), target: { k: "u", id: threat.id } });
  } else if (target && mem.naval) {
    const dock = mine.find((b) => b.kind === "dock" && b.built);
    if (dock) cmds.push(...ferry(w, owner, dock, target, army));
    // troops that landed on the far shore walk the rest of the way
    const landed = idleArmy.filter((u) => !u.inside && Math.hypot(u.x - home.x, u.y - home.y) >= 30);
    if (landed.length) { const c = bCenter(target); cmds.push({ t: "move", owner, ids: landed.map((u) => u.id), x: c.x, y: c.y, formation: "line" }); }
  } else if (target) {
    // King of the Hill: waves go to the centre until our team holds it
    const hill = w.koth ? hillOf(w) : undefined;
    const c = hill && hill.team !== w.ps[owner]!.team ? pointCenter(hill) : bCenter(target);
    const atHome = idleArmy.filter((u) => Math.hypot(u.x - home.x, u.y - home.y) < 14);
    const stragglers = idleArmy.filter((u) => Math.hypot(u.x - home.x, u.y - home.y) >= 14);
    if (atHome.length >= prof.waveBase + mem.wave * prof.waveGrow) {
      cmds.push({ t: "move", owner, ids: atHome.map((u) => u.id), x: c.x, y: c.y, formation: FORMATIONS[mem.wave % FORMATIONS.length]! });
      mem.wave++;
    }
    if (stragglers.length > 0) cmds.push({ t: "move", owner, ids: stragglers.map((u) => u.id), x: c.x, y: c.y, formation: "line" });
  }
  return cmds;
}

