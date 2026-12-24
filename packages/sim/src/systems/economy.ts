import { trainSpeedMult } from "./powers";
import { BUILDINGS, MAX_QUEUE, TRAIN_SEC, type BuildingKind } from "../data/buildings";
import { buildingMaxHp, mayUseBuilding, ruleOf, TRADE, trainsAt, unitCost } from "../data/leaders";
import { ECONOMY, VEINS } from "../data/combat";
import { T } from "../data/terrain";
import { HERO_FX } from "../data/commanders";
import { UNITS, type UnitKind } from "../data/units";

import { canPlace } from "../placement";
import { nearestPassable } from "../pathfinding";
import type { Building, Unit, World } from "../types";
import { bCenter, DT, distToBuilding, heroAlive, setOcc, setTile } from "./common";
import { oasisMult } from "./points";
import { activate } from "./fire";
import { pathTo, stopUnit } from "./movement";
import { ensureTerritory, mayBuild, ownsTileAt, unitCapFor } from "./territory";
import { citadelSpaced } from "../territory";
import { upgradeNeededFor } from "../data/upgrades";
import { carryCapOf } from "../stats";

export function spawnUnit(w: World, owner: number, kind: UnitKind, x: number, y: number): Unit {
  const snap = nearestPassable(w.map, kind, Math.floor(x), Math.floor(y));
  const [tx, ty] = snap ?? [Math.floor(x), Math.floor(y)];
  const inTile = snap && snap[0] === Math.floor(x) && snap[1] === Math.floor(y);
  const u: Unit = {
    id: w.nextId++, owner, kind, x: inTile ? x : tx + 0.5, y: inTile ? y : ty + 0.5,
    hp: UNITS[kind].hp, dead: false, path: [], pi: 0, speedCap: Infinity, run: 1, facing: Math.PI / 2,
    order: { t: "idle" }, carryK: "", carry: 0, hero: "", cd: 0, hasteT: 0, slowT: 0, markT: 0, markMult: 1, ghostT: 0, healT: 0, regenT: 0, chargeT: 0, truceT: 0, safeT: 0, inside: 0, formation: "line", stance: 0, stanceT: 0, kills: 0, stun: 0, burn: 0, charge: 0, runDist: 0, still: 0, repath: 0,
    aimX: 0, aimY: 0, atkT: 0, ambushT: 0, goal: null, follow: 0, guard: null, amove: null,
  };
  w.units.push(u);
  w.unitById.set(u.id, u);
  return u;
}

/** A gatherer re-plans when its path has run out (or its timer is up), unless its last plan could not get it to the goal: then it backs off. */
const UNREACHABLE_BACKOFF = 40;
function repathDue(u: Unit): boolean {
  return u.repath <= 0 || (u.pi * 2 >= u.path.length && u.repath <= 10);
}
/** Call right after `pathTo`: if the route ends further than `reach` from the goal (an unreachable tree or vein) wait before trying again, instead of re-running A* every tick. */
function repathed(u: Unit, gx: number, gy: number, reach: number, every: number): void {
  const n = u.path.length;
  const arrives = n >= 2 && Math.hypot(u.path[n - 2]! - gx, u.path[n - 1]! - gy) <= reach;
  u.repath = arrives ? every : UNREACHABLE_BACKOFF;
}

export function addBuilding(w: World, owner: number, kind: BuildingKind, x: number, y: number, built: boolean): Building {
  const d = BUILDINGS[kind];
  const maxHp = buildingMaxHp(w.ps[owner]?.commander, kind);
  const b: Building = {
    id: w.nextId++, owner, kind, x, y, hp: built ? maxHp : maxHp * 0.1, maxHp, dead: false, built,
    progress: built ? d.buildSec : 0, workers: 0, queue: [], research: null, rally: null, burning: 0, fortT: 0, aimX: 0, aimY: 0, atkT: 0,
  };
  w.buildings.push(b);
  w.buildingById.set(b.id, b);
  setOcc(w, b, true);
  if (built && kind === "bridge") setTile(w, x, y, T.BRIDGE);
  return b;
}

/** Validate, pay and place a construction site. */
export function startBuilding(w: World, owner: number, kind: BuildingKind, x: number, y: number): Building | null {
  const d = BUILDINGS[kind];
  const p = w.ps[owner]!;
  if (!mayUseBuilding(p.commander, kind) || !p.alive || p.gold < d.costGold || p.wood < d.costWood) return null; // his doctrine may forbid it
  const existing = w.buildings.filter((b) => !b.dead);
  if (d.maxPerPlayer !== undefined && existing.filter((b) => b.owner === owner && b.kind === kind).length >= d.maxPerPlayer) return null;
  ensureTerritory(w);
  if (!canPlace(w.map, existing, kind, x, y) || !mayBuild(w, owner, kind, x, y)) return null;
  if (kind === "citadel" && !citadelSpaced(existing.filter((b) => b.kind === "citadel").map((b) => ({ owner: b.owner, x: b.x + 1.5, y: b.y + 1.5 })), owner, x, y)) return null;
  p.gold -= d.costGold;
  p.wood -= d.costWood;
  return addBuilding(w, owner, kind, x, y, false);
}

/** Only the small passive trickle: real income comes from settlers carrying gold and wood to a Citadel. */
export function stepIncome(w: World): void {
  for (let o = 0; o < w.ps.length; o++) {
    const p = w.ps[o]!;
    if (!p.alive) continue;
    p.gold += ECONOMY.baseGoldPerSec * DT;
  }
}

/**
 * Where a trained unit steps out: just past the building's edge on the side facing its rally point, or the map centre.
 * (A fixed side would send one seat's troops out the front and a mirrored seat's out the back.)
 */
export function exitPoint(w: World, b: Building): { x: number; y: number } {
  const d = BUILDINGS[b.kind];
  const cx = b.x + d.w / 2, cy = b.y + d.h / 2;
  const to = b.rally ?? { x: w.map.w / 2, y: w.map.h / 2 };
  const len = Math.hypot(to.x - cx, to.y - cy);
  if (len < 1e-6) return { x: cx, y: b.y + d.h + 0.6 };
  const ux = (to.x - cx) / len, uy = (to.y - cy) / len;
  const t = Math.min(Math.abs(ux) > 1e-9 ? (d.w / 2 + 0.6) / Math.abs(ux) : Infinity, Math.abs(uy) > 1e-9 ? (d.h / 2 + 0.6) / Math.abs(uy) : Infinity);
  return { x: cx + ux * t, y: cy + uy * t };
}

export function stepProduction(w: World): void {
  for (const b of w.buildings) {
    if (b.dead || !b.built || b.queue.length === 0 || w.overCap[b.owner]) continue; // over the cap: training waits
    const head = b.queue[0]!;
    head.left -= DT * w.ps[b.owner]!.rate * trainSpeedMult(w, b.owner);
    if (head.left > 0) continue;
    b.queue.shift();
    const e = exitPoint(w, b);
    const u = spawnUnit(w, b.owner, head.kind, e.x, e.y);
    if (b.rally) {
      u.order = { t: "move" };
      pathTo(w, u, b.rally.x, b.rally.y);
    }
  }
}

export function queueTrain(w: World, owner: number, buildingId: number, kind: UnitKind): boolean {
  const b = w.buildingById.get(buildingId);
  const p = w.ps[owner]!;
  if (!b || b.dead || b.owner !== owner || !b.built || !p.alive) return false;
  if (!trainsAt(p.commander, b.kind).includes(kind) || b.queue.length >= MAX_QUEUE) return false;
  const needs = upgradeNeededFor(kind);
  if (needs && !p.upgrades.includes(needs) && !ruleOf(p.commander, "freeUnits", []).includes(kind)) return false; // e.g. knights need Knight's Stables (Baybars's Mamluks do not)
  if (unitCount(w, owner) >= unitCapFor(w, owner)) return false;
  if (kind === "trader" && w.units.filter((u) => u.owner === owner && !u.dead && u.kind === "trader").length + w.buildings.reduce((s, o) => s + (o.owner === owner && !o.dead ? o.queue.filter((q) => q.kind === "trader").length : 0), 0) >= TRADE.maxTraders) return false;
  const { gold, wood } = unitCost(p.commander, kind); // Suleiman pays more gold for soldiers
  if (p.gold < gold || p.wood < wood) return false;
  p.gold -= gold;
  p.wood -= wood;
  b.queue.push({ kind, left: TRAIN_SEC[kind] * ruleOf(p.commander, "trainTimeMult", 1), paid: gold });
  return true;
}

/** Harun's Hire: the soldier steps out at once, for a premium on its gold (wood as usual). Not a queue: it needs no free slot. */
export function hireUnit(w: World, owner: number, buildingId: number, kind: UnitKind): boolean {
  const b = w.buildingById.get(buildingId);
  const p = w.ps[owner]!;
  if (!b || b.dead || b.owner !== owner || !b.built || !p.alive || !trainsAt(p.commander, b.kind).includes(kind) || kind === "settler" || kind === "trader") return false;
  const premium = ruleOf(p.commander, "hireGoldMult", 0);
  if (premium <= 0) return false;
  const needs = upgradeNeededFor(kind);
  if (needs && !p.upgrades.includes(needs) && !ruleOf(p.commander, "freeUnits", []).includes(kind)) return false;
  if (unitCount(w, owner) >= unitCapFor(w, owner) || w.overCap[owner]) return false;
  const base = unitCost(p.commander, kind);
  const gold = Math.round(base.gold * premium);
  if (p.gold < gold || p.wood < base.wood) return false;
  p.gold -= gold;
  p.wood -= base.wood;
  const e = exitPoint(w, b);
  const u = spawnUnit(w, owner, kind, e.x, e.y);
  if (b.rally) { u.order = { t: "move" }; pathTo(w, u, b.rally.x, b.rally.y); }
  return true;
}

export function stepConstruction(w: World): void {
  for (const b of w.buildings) {
    if (b.dead || b.built) { b.workers = 0; continue; }
    const d = BUILDINGS[b.kind];
    if (b.workers > 0) {
      b.progress += DT * w.ps[b.owner]!.rate * Math.pow(b.workers, ECONOMY.buildScalePow);
      b.hp = b.maxHp * (0.1 + 0.9 * Math.min(1, b.progress / d.buildSec));
      if (b.progress >= d.buildSec) {
        b.built = true;
        b.hp = b.maxHp;
        if (b.kind === "bridge") setTile(w, b.x, b.y, T.BRIDGE);
      }
    }
    b.workers = 0;
  }
}

export function buildStep(w: World, u: Unit): void {
  const order = u.order;
  if (order.t !== "build") return;
  const b = w.buildingById.get(order.bid);
  if (!b || b.dead || b.built) { u.order = { t: "idle" }; stopUnit(u); return; }
  if (distToBuilding(u.x, u.y, b) > 1.25) {
    if (u.repath <= 0 || u.pi * 2 >= u.path.length) {
      const c = bCenter(b);
      pathTo(w, u, c.x, c.y);
      u.repath = 8;
    } else u.repath--;
    return;
  }
  u.path = [];
  u.pi = 0;
  b.workers += 1;
}

/** Nizam al-Mulk's ledger: settlers working near him build faster. */
export function nearestForest(w: World, x: number, y: number, r: number, owner = -1): [number, number] | null {
  let best: [number, number] | null = null;
  let bd = Infinity, bc = Infinity;
  const cx = Math.floor(x);
  const cy = Math.floor(y);
  for (let ty = Math.max(0, cy - r); ty <= Math.min(w.map.h - 1, cy + r); ty++) {
    for (let tx = Math.max(0, cx - r); tx <= Math.min(w.map.w - 1, cx + r); tx++) {
      if (w.map.tiles[ty * w.map.w + tx] !== T.FOREST) continue;
      if (owner >= 0 && !ownsTileAt(w, owner, tx, ty)) continue;
      const d = (tx + 0.5 - x) ** 2 + (ty + 0.5 - y) ** 2;
      // ties go to the tile nearer the map centre, not the first scanned, so mirrored seats pick mirrored trees
      const c = (tx + 0.5 - w.map.w / 2) ** 2 + (ty + 0.5 - w.map.h / 2) ** 2;
      if (d < bd - 1e-9 || (d < bd + 1e-9 && c < bc)) { bd = d; bc = c; best = [tx, ty]; }
    }
  }
  return best;
}

/** Carrying a different resource than the one being gathered drops it. */
function carrying(u: Unit, k: "wood" | "gold"): void {
  if (u.carryK !== k) { u.carryK = k; u.carry = 0; }
}

/**
 * Walk to the nearest own Citadel and deposit the load. Returns true once the load is banked;
 * with no Citadel left the settler gives up and idles.
 */
function deliver(w: World, u: Unit): boolean {
  let best: Building | null = null;
  let bd = Infinity;
  for (const b of w.buildings) {
    if (b.dead || !b.built || b.owner !== u.owner || b.kind !== "citadel") continue;
    const d = distToBuilding(u.x, u.y, b);
    if (d < bd) { bd = d; best = b; }
  }
  if (!best) { u.order = { t: "idle" }; stopUnit(u); return false; }
  if (bd > ECONOMY.depositRange) {
    if (repathDue(u)) {
      const c = bCenter(best);
      pathTo(w, u, c.x, c.y);
      repathed(u, c.x, c.y, 3.2, 10);
    } else u.repath--;
    return false;
  }
  u.path = [];
  u.pi = 0;
  const p = w.ps[u.owner]!;
  if (u.carryK === "wood") { p.wood += u.carry; p.stats.woodChopped += u.carry; }
  else if (u.carryK === "gold") { p.gold += u.carry; p.stats.goldMined += u.carry; }
  u.carry = 0;
  return true;
}

export function chopStep(w: World, u: Unit): void {
  const order = u.order;
  if (order.t !== "chop") return;
  carrying(u, "wood");
  if (order.back) {
    if (deliver(w, u) && u.order === order) order.back = false;
    return;
  }
  const i = order.ty * w.map.w + order.tx;
  if (w.map.tiles[i] !== T.FOREST || !ownsTileAt(w, u.owner, order.tx, order.ty)) {
    const next = nearestForest(w, u.x, u.y, 7, u.owner);
    if (!next) {
      // nothing left to cut: bank what we hold, then rest
      if (u.carry > 0) { order.back = true; return; }
      u.order = { t: "idle" }; stopUnit(u); return;
    }
    u.order = { t: "chop", tx: next[0], ty: next[1], back: false };
    u.path = [];
    return;
  }
  if (Math.hypot(u.x - (order.tx + 0.5), u.y - (order.ty + 0.5)) > 1.1) {
    if (repathDue(u)) {
      pathTo(w, u, order.tx + 0.5, order.ty + 0.5);
      repathed(u, order.tx + 0.5, order.ty + 0.5, 1.1, 10);
    } else u.repath--;
    return;
  }
  u.path = [];
  u.pi = 0;
  const amount = Math.min(ECONOMY.chopWoodPerSec * w.ps[u.owner]!.rate * DT, w.woodLeft[i]!);
  u.carry += amount;
  w.woodLeft[i] = w.woodLeft[i]! - amount;
  if (w.woodLeft[i]! <= 1e-6) setTile(w, order.tx, order.ty, T.STUMP); // stumps never regrow
  if (u.carry >= carryCapOf(w, u, "wood") - 1e-6) order.back = true;
}

/** Settlers currently assigned to a vein (walking to it, digging, or carrying a load back). */
/** How many settlers may dig vein `i` at once (rich veins take a bigger crew). */
export const veinMiners = (w: World, i: number): number => {
  const k = w.map.gold[i]?.kind;
  return k ? VEINS[k].miners : ECONOMY.minersPerVein;
};

export function veinAssigned(w: World, vein: number): number {
  let n = 0;
  for (const u of w.units) if (!u.dead && u.order.t === "mine" && u.order.vein === vein) n++;
  return n;
}

/** Nearest vein to a point that still has a free slot, excluding `skip`. */
export function freeVein(w: World, x: number, y: number, skip = -1, maxDist = 30, owner = -1): number {
  let best = -1;
  let bd = maxDist;
  w.map.gold.forEach((g, i) => {
    if (i === skip || w.veinLeft[i]! <= 0 || veinAssigned(w, i) >= veinMiners(w, i)) return;
    if (owner >= 0 && !ownsTileAt(w, owner, g.x, g.y)) return;
    const d = Math.hypot(g.x + 0.5 - x, g.y + 0.5 - y);
    if (d < bd) { bd = d; best = i; }
  });
  return best;
}

export function mineStep(w: World, u: Unit): void {
  const order = u.order;
  if (order.t !== "mine") return;
  const v = w.map.gold[order.vein];
  if (!v) { u.order = { t: "idle" }; stopUnit(u); return; }
  carrying(u, "gold");
  if (order.back) {
    if (deliver(w, u) && u.order === order) { order.back = false; u.repath = 0; }
    return;
  }
  const vx = v.x + 0.5, vy = v.y + 0.5;
  if (w.veinLeft[order.vein]! <= 0 || !ownsTileAt(w, u.owner, v.x, v.y)) {
    // this vein is dry (or no longer inside our borders): bank what we carry, then move to the next vein with room (or rest)
    if (u.carry > 0) { order.back = true; return; }
    const next = freeVein(w, vx, vy, order.vein, 30, u.owner);
    if (next >= 0) { u.order = { t: "mine", vein: next, back: false }; u.repath = 0; } else { u.order = { t: "idle" }; stopUnit(u); }
    return;
  }
  if (Math.hypot(u.x - vx, u.y - vy) > 1.6) {
    if (repathDue(u)) { pathTo(w, u, vx, vy); repathed(u, vx, vy, 1.6, 8); } else u.repath--;
    return;
  }
  u.path = [];
  u.pi = 0;
  if (w.veinWorkers[order.vein]! >= veinMiners(w, order.vein)) return; // all slots busy this tick: wait a moment
  w.veinWorkers[order.vein]!++;
  const k = oasisMult(w, u.owner, vx, vy) * (heroAlive(w, u.owner, "harun") ? HERO_FX.mineMult : 1) * (w.ps[u.owner]!.commander === "agent" ? HERO_FX.agentMineMult : 1);
  const dug = Math.min(ECONOMY.mineGoldPerSec * k * ruleOf(w.ps[u.owner]!.commander, "mineMult", 1) * w.ps[u.owner]!.rate * DT, w.veinLeft[order.vein]!);
  w.veinLeft[order.vein]! -= dug;
  u.carry += dug;
  if (u.carry >= carryCapOf(w, u, "gold") - 1e-6) order.back = true;
}

export function roadStep(w: World, u: Unit): void {
  const order = u.order;
  if (order.t !== "road") return;
  while (order.i * 2 < order.tiles.length) {
    const tx = order.tiles[order.i * 2]!;
    const ty = order.tiles[order.i * 2 + 1]!;
    const idx = ty * w.map.w + tx;
    const t = w.map.tiles[idx];
    const ok = tx >= 0 && ty >= 0 && tx < w.map.w && ty < w.map.h && ownsTileAt(w, u.owner, tx, ty) && !w.map.road[idx] && !w.map.blocked[idx] &&
      (t === T.STEPPE || t === T.DUNES || t === T.STUMP || t === T.ASH || t === T.HILL);
    if (!ok) { order.i++; continue; }
    if (Math.hypot(u.x - (tx + 0.5), u.y - (ty + 0.5)) > ruleOf(w.ps[u.owner]!.commander, "roadReach", ECONOMY.roadReach)) {
      if (u.repath <= 0 || u.pi * 2 >= u.path.length) { pathTo(w, u, tx + 0.5, ty + 0.5); u.repath = 8; } else u.repath--;
      return;
    }
    const p = w.ps[u.owner]!;
    const cost = ECONOMY.roadCostWood * ruleOf(p.commander, "roadCostMult", 1);
    if (p.wood < cost) { u.order = { t: "idle" }; stopUnit(u); return; }
    p.wood -= cost;
    w.map.road[idx] = 1;
    w.roadDirty.add(idx);
    order.i++;
  }
  u.order = { t: "idle" };
  stopUnit(u);
}

/** Units alive plus units waiting in training queues. */
export function unitCount(w: World, owner: number): number {
  let n = 0;
  for (const u of w.units) if (!u.dead && u.owner === owner) n++;
  for (const b of w.buildings) if (!b.dead && b.owner === owner) n += b.queue.length;
  return n;
}
