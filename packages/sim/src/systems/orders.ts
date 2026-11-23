import { BUILDINGS } from "../data/buildings";
import { UNITS } from "../data/units";
import { ECONOMY } from "../data/combat";
import { isFlammable, T } from "../data/terrain";
import { unitDef } from "../data/commanders";
import { assignSlots, formationSlots } from "../formations";
import type { Command, Unit, World } from "../types";
import { areEnemies, destroyBuilding, isCoward } from "./common";
import { castAbility } from "./commanders";
import { ungarrison } from "./points";
import { freeVein, queueTrain, startBuilding, veinAssigned } from "./economy";
import { eliminate } from "./victory";
import { nearestPassable } from "../pathfinding";
import { pathTo, stopUnit } from "./movement";
import { unload } from "./naval";

const own = (w: World, owner: number, ids: number[]): Unit[] => {
  const out: Unit[] = [];
  for (const id of ids) {
    const u = w.unitById.get(id);
    if (u && !u.dead && u.owner === owner) out.push(u);
  }
  return out;
};

export function applyCommand(w: World, c: Command): void {
  const p = w.ps[c.owner];
  if (!p || !p.alive) return;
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
      const cap = Math.min(...group.map((u) => unitDef(u).speed));
      const slots = formationSlots(c.formation, group.length, c.x, c.y, fx, fy);
      for (const { unit, slot } of assignSlots(group, slots, fx, fy)) {
        unit.order = { t: "move" };
        unit.follow = 0;
        unit.guard = null;
        unit.amove = c.attackMove && unit.kind !== "settler" ? { x: slot.x, y: slot.y } : null;
        unit.formation = c.formation;
        unit.speedCap = cap;
        unit.runDist = 0;
        pathTo(w, unit, slot.x, slot.y);
      }
      return;
    }
    case "stop":
      for (const u of own(w, c.owner, c.ids)) { u.order = { t: "idle" }; u.guard = null; u.amove = null; u.follow = 0; stopUnit(u); }
      return;
    case "attack": {
      if (isCoward(w, c.owner)) return; // the Agent's army does not fight
      if (c.target.k === "n") {
        const pt = w.points.find((q) => q.id === (c.target as { id: number }).id);
        if (!pt || (pt.kind !== "mosque" && pt.kind !== "pyramid") || pt.team === w.ps[c.owner]!.team) return;
      } else {
        const exists = c.target.k === "u" ? w.unitById.get(c.target.id) : w.buildingById.get(c.target.id);
        if (!exists || exists.dead) return;
        if (!areEnemies(w, c.owner, exists.owner)) return;
      }
      // settlers may fight too (their 2 dps makes them a last resort), but only on explicit orders
      for (const u of own(w, c.owner, c.ids)) {
        if (u.kind === "boat") continue;
        u.guard = null; u.amove = null;
        u.order = { t: "attack", target: c.target, auto: false };
        u.repath = 0;
        u.path = [];
        u.pi = 0;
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
      if (w.map.tiles[c.ty * w.map.w + c.tx] !== T.FOREST) return;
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
      if (!w.map.gold[c.vein] || w.veinLeft[c.vein]! <= 0) return;
      // a hard slot limit per vein: the first settlers get the free slots, the rest go to the nearest vein with room
      let first = true;
      for (const u of own(w, c.owner, c.ids)) {
        if (u.kind !== "settler") continue;
        const mine = u.order.t === "mine" && u.order.vein === c.vein;
        let vein = c.vein;
        if (!mine && veinAssigned(w, vein) >= ECONOMY.minersPerVein) {
          vein = freeVein(w, w.map.gold[c.vein]!.x, w.map.gold[c.vein]!.y, c.vein);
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
      const i = c.ty * w.map.w + c.tx;
      const occ = w.occ[i] ? w.buildingById.get(w.occ[i]!) : undefined;
      const flammable = isFlammable(w.map.tiles[i]!) || (occ && !occ.dead && BUILDINGS[occ.kind].flammable);
      if (!flammable) return;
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
        if (u.kind === "boat" || u.inside) continue;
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
        if (u.id === leader.id || u.kind === "settler" || u.kind === "boat" || u.inside) continue;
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
    case "rally": {
      const b = w.buildingById.get(c.building);
      if (b && !b.dead && b.owner === c.owner) b.rally = { x: c.x, y: c.y };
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
