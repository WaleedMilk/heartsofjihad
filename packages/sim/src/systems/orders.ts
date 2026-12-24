import { castPower } from "./powers";
import { BUILDINGS } from "../data/buildings";
import { isCivilian, UNITS, speedClassOf, type SpeedClass } from "../data/units";
import { ECONOMY } from "../data/combat";
import { MOVEMENT } from "../data/world";
import { isFlammable, T } from "../data/terrain";
import { statsFor } from "../stats";
import { cancelResearch, startResearch } from "./research";
import { isCaravan, sendTribute } from "./tribute";
import { assignSlots, formationSlots } from "../formations";
import type { Building, Command, Unit, World } from "../types";
import { areEnemies, canAttack, destroyBuilding, isCoward } from "./common";
import { castAbility } from "./commanders";
import { ungarrison } from "./points";
import { ownsTileAt } from "./territory";
import { freeVein, hireUnit, queueTrain, startBuilding, veinAssigned, veinMiners } from "./economy";
import { eliminate } from "./victory";
import { nearestPassable } from "../pathfinding";
import { pathTo, stopUnit } from "./movement";
import { unload } from "./naval";
import { isDugIn, setStance } from "./stance";
import { isTrading } from "./trade";
import { orderSettle, packCitadel, settleOk, yurtBusy } from "./nomad";

const own = (w: World, owner: number, ids: number[]): Unit[] => {
  const out: Unit[] = [];
  for (const id of ids) {
    const u = w.unitById.get(id);
    if (u && !u.dead && u.owner === owner && !isDugIn(u) && !isCaravan(u) && !isTrading(u) && !yurtBusy(u)) out.push(u);
  }
  return out;
};

/** Path length in tiles of a unit's current route. */
function pathLen(u: Unit): number {
  let len = 0, px = u.x, py = u.y;
  for (let i = u.pi * 2; i < u.path.length; i += 2) { len += Math.hypot(u.path[i]! - px, u.path[i + 1]! - py); px = u.path[i]!; py = u.path[i + 1]!; }
  return len;
}

/**
 * Marching groups do not wait for their slowest members: units that are already near their place move at their normal pace
 * while stragglers (longer routes than the group's median) hurry, in proportion, up to MOVEMENT.catchUpMax, to rejoin the army.
 */
function catchUp(group: Unit[], caps: Map<SpeedClass, number>): void {
  for (const cls of caps.keys()) {
    const mates = group.filter((u) => speedClassOf(u.kind) === cls);
    if (mates.length < 2) continue;
    const lens = mates.map(pathLen);
    const sorted = [...lens].sort((x, y) => x - y);
    const median = sorted[Math.floor((sorted.length - 1) / 2)]!; // the lower median: the pack, not its tail
    if (median < 3) continue;
    mates.forEach((u, i) => { u.run = Math.max(1, Math.min(MOVEMENT.catchUpMax, lens[i]! / median)); });
  }
}

export function applyCommand(w: World, c: Command): void {
  const p = w.ps[c.owner];
  if (!p || (!p.alive && !p.ghost)) return;
  if (p.ghost && c.t !== "move" && c.t !== "attack" && c.t !== "ability" && c.t !== "stop") return; // a ghost only walks, fights and casts
  switch (c.t) {
    case "move": {
      const all = own(w, c.owner, c.ids);
      // boats sail straight to the nearest open water to the target; the rest keep formation
      for (const boat of all) {
        if (boat.kind !== "boat") continue;
        boat.order = { t: "move" };
        const g = nearestPassable(w.map, "boat", Math.floor(c.x), Math.floor(c.y), 12);
        if (g) pathTo(w, boat, g[0] + 0.5, g[1] + 0.5);
      }
      const group = all.filter((u) => u.kind !== "boat" && !u.inside);
      if (group.length === 0) return;
      const gx = group.reduce((s, u) => s + u.x, 0) / group.length;
      const gy = group.reduce((s, u) => s + u.y, 0) / group.length;
      let fx = c.facing?.x ?? c.x - gx;
      let fy = c.facing?.y ?? c.y - gy;
      let len = Math.hypot(fx, fy);
      if (len < 0.01) { fx = 0; fy = 1; len = 1; }
      fx /= len;
      fy /= len;
      // each speed class (foot / mounted / siege) marches at its own slowest member, so cavalry is not held to a mangonel's pace
      const caps = new Map<SpeedClass, number>();
      for (const u of group) {
        const k = speedClassOf(u.kind);
        caps.set(k, Math.min(caps.get(k) ?? Infinity, statsFor(w, u).speed));
      }
      const slots = formationSlots(c.formation, group.length, c.x, c.y, fx, fy);
      for (const { unit, slot } of assignSlots(group, slots, fx, fy)) {
        unit.order = { t: "move" };
        unit.follow = 0;
        unit.guard = null;
        unit.amove = c.attackMove && unit.kind !== "settler" ? { x: slot.x, y: slot.y } : null;
        unit.formation = c.formation;
        unit.speedCap = caps.get(speedClassOf(unit.kind)) ?? Infinity;
        unit.run = 1;
        unit.runDist = 0;
        pathTo(w, unit, slot.x, slot.y);
      }
      catchUp(group, caps);
      return;
    }
    case "stance":
      for (const id of c.ids) {
        const u = w.unitById.get(id);
        if (u && !u.dead && u.owner === c.owner) setStance(u, c.on);
      }
      return;
    case "stop":
      for (const u of own(w, c.owner, c.ids)) { u.order = { t: "idle" }; u.guard = null; u.amove = null; u.follow = 0; stopUnit(u); }
      return;
    case "attack": {
      if (isCoward(w, c.owner)) return; // the Agent's army does not fight
      if (c.target.k === "n") {
        const pt = w.points.find((q) => q.id === (c.target as { id: number }).id);
        if (p.ghost || !pt || (pt.kind !== "mosque" && pt.kind !== "pyramid") || pt.team === w.ps[c.owner]!.team) return;
      } else {
        const exists = c.target.k === "u" ? w.unitById.get(c.target.id) : w.buildingById.get(c.target.id);
        if (!exists || exists.dead) return;
        if (!canAttack(w, c.owner, exists.owner)) return;
        // no attacking what you cannot see: a unit must be in sight, a building in sight or on ground you have explored
        const team = w.ps[c.owner]!.team;
        if (c.target.k === "u" && !w.seenUnits[team]!.has(exists.id) && w.ps[exists.owner]!.team !== team) return;
        if (c.target.k === "b" && !w.seenBuildings[team]!.has(exists.id) && !exploredAt(w, team, exists as Building)) return;
      }
      // settlers may fight too (their 2 dps makes them a last resort), but only on explicit orders
      for (const u of own(w, c.owner, c.ids)) {
        if (u.kind === "boat" || u.kind === "yurt") continue;
        u.guard = null; u.amove = null;
        u.order = { t: "attack", target: c.target, auto: false };
        u.repath = 0;
        u.path = [];
        u.pi = 0;
        u.speedCap = Infinity; // a march's group pace never carries into a fight
        u.run = 1;
      }
      return;
    }
    case "build": {
      const settlers = own(w, c.owner, c.ids).filter((u) => u.kind === "settler");
      if (settlers.length === 0) return;
      const b = startBuilding(w, c.owner, c.kind, c.x, c.y);
      if (!b) return;
      for (const u of settlers) { u.order = { t: "build", bid: b.id }; u.repath = 0; u.path = []; u.pi = 0; }
      return;
    }
    case "assist": {
      const b = w.buildingById.get(c.building);
      if (!b || b.dead || b.built || b.owner !== c.owner) return;
      for (const u of own(w, c.owner, c.ids)) {
        if (u.kind !== "settler") continue;
        u.order = { t: "build", bid: b.id };
        u.repath = 0;
        u.path = [];
        u.pi = 0;
      }
      return;
    }
    case "chop": {
      if (w.map.tiles[c.ty * w.map.w + c.tx] !== T.FOREST || !ownsTileAt(w, c.owner, c.tx, c.ty)) return;
      for (const u of own(w, c.owner, c.ids)) {
        if (u.kind !== "settler") continue;
        u.order = { t: "chop", tx: c.tx, ty: c.ty, back: false };
        u.repath = 0;
        u.path = [];
        u.pi = 0;
      }
      return;
    }
    case "mine": {
      if (!w.map.gold[c.vein] || w.veinLeft[c.vein]! <= 0 || !ownsTileAt(w, c.owner, w.map.gold[c.vein]!.x, w.map.gold[c.vein]!.y)) return;
      // a hard slot limit per vein: the first settlers get the free slots, the rest go to the nearest vein with room
      let first = true;
      for (const u of own(w, c.owner, c.ids)) {
        if (u.kind !== "settler") continue;
        const mine = u.order.t === "mine" && u.order.vein === c.vein;
        let vein = c.vein;
        if (!mine && veinAssigned(w, vein) >= veinMiners(w, vein)) {
          vein = freeVein(w, w.map.gold[c.vein]!.x, w.map.gold[c.vein]!.y, c.vein, 30, c.owner);
          if (vein < 0) continue;
        }
        first = false;
        u.order = { t: "mine", vein, back: false };
        u.repath = 0; u.path = []; u.pi = 0;
      }
      void first;
      return;
    }
    case "torch": {
      if (!w.fire) return; // the Fire match option is off
      const i = c.ty * w.map.w + c.tx;
      const occ = w.occ[i] ? w.buildingById.get(w.occ[i]!) : undefined;
      const flammable = isFlammable(w.map.tiles[i]!) || (occ && !occ.dead && BUILDINGS[occ.kind].flammable);
      if (!flammable) return;
      if (occ && !occ.dead && occ.owner !== c.owner && !areEnemies(w, c.owner, occ.owner)) return; // never torch an ally's building
      for (const u of own(w, c.owner, c.ids)) {
        if (u.kind !== "infantry") continue;
        u.order = { t: "torch", tx: c.tx, ty: c.ty, prog: 0 };
        u.repath = 0;
        u.path = [];
        u.pi = 0;
      }
      return;
    }
    case "road": {
      for (const u of own(w, c.owner, c.ids)) {
        if (u.kind !== "settler") continue;
        u.order = { t: "road", tiles: c.tiles, i: 0 };
        u.repath = 0;
        u.path = [];
        u.pi = 0;
      }
      return;
    }
    case "garrison": {
      const pt = w.points.find((q) => q.id === c.point);
      if (!pt || pt.kind !== "pyramid" || pt.team !== p.team) return;
      for (const u of own(w, c.owner, c.ids)) {
        if (u.hero) continue;
        u.order = { t: "garrison", pid: pt.id };
        u.repath = 0; u.path = []; u.pi = 0;
      }
      return;
    }
    case "board": {
      const boat = w.unitById.get(c.boat);
      if (!boat || boat.dead || boat.kind !== "boat" || boat.owner !== c.owner) return;
      for (const u of own(w, c.owner, c.ids)) {
        if (u.kind === "boat" || u.kind === "yurt" || u.inside) continue;
        u.order = { t: "board", bid: boat.id };
        u.repath = 0; u.path = []; u.pi = 0;
      }
      return;
    }
    case "unload": {
      const boat = w.unitById.get(c.boat);
      if (boat && !boat.dead && boat.owner === c.owner && boat.kind === "boat") unload(w, boat);
      return;
    }
    case "ungarrison": {
      const pt = w.points.find((q) => q.id === c.point);
      if (pt) ungarrison(w, pt, c.owner);
      return;
    }
    case "follow": {
      const leader = w.unitById.get(c.leader);
      if (!leader || leader.dead || leader.owner !== c.owner || !leader.hero) return;
      for (const u of own(w, c.owner, c.ids)) {
        if (u.id === leader.id || isCivilian(u.kind) || u.inside) continue;
        u.follow = leader.id;
        u.guard = null; u.amove = null;
        if (u.order.t !== "attack") { u.order = { t: "idle" }; stopUnit(u); }
      }
      return;
    }
    case "ability":
      castAbility(w, c);
      return;
    case "train":
      queueTrain(w, c.owner, c.building, c.unit);
      return;
    case "hire":
      hireUnit(w, c.owner, c.building, c.unit);
      return;
    case "rally": {
      const b = w.buildingById.get(c.building);
      if (b && !b.dead && b.owner === c.owner) b.rally = { x: c.x, y: c.y };
      return;
    }
    case "tribute":
      sendTribute(w, c.owner, c.to, c.amount);
      return;
    case "power":
      if (c.slot === 0 || c.slot === 1) castPower(w, c);
      return;
    case "research":
      if (typeof c.upgrade === "string") startResearch(w, c.owner, c.building, c.upgrade);
      return;
    case "cancelResearch":
      cancelResearch(w, c.owner, c.building);
      return;
    case "pack": {
      const b = w.buildingById.get(c.building);
      if (b) packCitadel(w, c.owner, b);
      return;
    }
    case "settle": {
      if (!Number.isInteger(c.x) || !Number.isInteger(c.y) || !settleOk(w, c.owner, c.x, c.y)) return;
      for (const u of own(w, c.owner, c.ids)) orderSettle(w, u, c.x, c.y);
      return;
    }
    case "cancelTrain": {
      const b = w.buildingById.get(c.building);
      if (!b || b.dead || b.owner !== c.owner || !Number.isInteger(c.index)) return;
      const q = b.queue[c.index];
      if (!q) return;
      b.queue.splice(c.index, 1);
      const def = UNITS[q.kind];
      p.gold += q.paid;
      p.wood += def.costWood;
      return;
    }
    case "surrender":
      eliminate(w, c.owner);
      return;
    case "demolish": {
      const b = w.buildingById.get(c.building);
      if (!b || b.dead || b.owner !== c.owner || b.kind === "citadel") return;
      const d = BUILDINGS[b.kind];
      p.gold += d.costGold * ECONOMY.demolishRefund;
      p.wood += d.costWood * ECONOMY.demolishRefund;
      destroyBuilding(w, b, null);
      return;
    }
  }
}

/** Has `team` ever seen any tile under this building? */
function exploredAt(w: World, team: number, b: Building): boolean {
  const d = BUILDINGS[b.kind];
  const ex = w.explored[team]!;
  for (let y = b.y; y < b.y + d.h; y++) for (let x = b.x; x < b.x + d.w; x++) if (ex[y * w.map.w + x]) return true;
  return false;
}
