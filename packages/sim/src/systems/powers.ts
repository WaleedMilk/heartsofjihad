import { POWER_FX, POWERS, leaderOf, type PowerId } from "../data/leaders";
import { isMounted } from "../data/units";
import { statsFor } from "../stats";
import type { Command, World } from "../types";
import { addEvent, areEnemies, DT, teamOf } from "./common";
import { startBlaze } from "./fire";
import { pathTo, stopUnit } from "./movement";
import { addBuilding, exitPoint, spawnUnit } from "./economy";
import { packCitadel } from "./nomad";
import { ensureTerritory, mayBuild } from "./territory";
import { canPlace } from "../placement";
import { BUILDINGS } from "../data/buildings";

/**
 * Leader powers: two map-wide abilities per leader on long cooldowns (data/leaders.ts). A cast is refused (and the cooldown
 * kept) when the slot is empty, still cooling down, or the target is wrong. Powers whose units or buildings arrive with
 * their leader in Milestone B3 are refused until then.
 */
export function castPower(w: World, c: Extract<Command, { t: "power" }>): boolean {
  const p = w.ps[c.owner];
  if (!p || !p.alive) return false;
  const id = leaderOf(p.commander)?.powers[c.slot];
  if (!id || (p.powerCd[c.slot] ?? 0) > 0) return false;
  if (!apply(w, c, id)) return false;
  p.powerCd[c.slot] = POWERS[id].cooldownSec;
  addEvent(w, "power", c.x ?? 0, c.y ?? 0);
  return true;
}

function apply(w: World, c: Extract<Command, { t: "power" }>, id: PowerId): boolean {
  const mine = w.units.filter((u) => u.owner === c.owner && !u.dead);
  switch (id) {
    case "rally":
      for (const u of mine) u.regenT = POWER_FX.rally.sec;
      return true;
    case "mamlukCharge":
      for (const u of mine) if (isMounted(u.kind) && !u.hero) u.chargeT = POWER_FX.mamlukCharge.sec;
      return true;
    case "remount":
      for (const u of mine) if (isMounted(u.kind) && !u.hero) { const max = statsFor(w, u).hp; u.hp = Math.min(max, u.hp + max * POWER_FX.remount.healFraction); u.healT = 0.6; }
      return true;
    case "kanuniOrder":
      for (const b of w.buildings) if (b.owner === c.owner && !b.dead && b.built) b.hp = Math.min(b.maxHp, b.hp + b.maxHp * POWER_FX.kanuniOrder.repairFraction);
      w.ps[c.owner]!.kanuniT = POWER_FX.kanuniOrder.sec;
      return true;
    case "janissaryLevy": {
      // four Janissaries march out of one of his finished barracks at once (they still count toward the unit limit)
      const b = c.target !== undefined ? w.buildingById.get(c.target) : undefined;
      if (!b || b.dead || !b.built || b.owner !== c.owner || b.kind !== "barracks") return false;
      const at = exitPoint(w, b);
      for (let i = 0; i < POWER_FX.janissaryLevy.count; i++) {
        const u = spawnUnit(w, c.owner, "janissary", at.x + (i % 2) * 0.8, at.y + Math.floor(i / 2) * 0.8);
        if (b.rally) { u.order = { t: "move" }; pathTo(w, u, b.rally.x, b.rally.y); }
      }
      return true;
    }
    case "vanish":
      // the same stealth as Desert Ghost: an enemy cannot see the unit until it attacks
      for (const u of mine) if (!u.inside) u.ghostT = POWER_FX.vanish.sec;
      return true;
    case "firestorm": {
      // any ground the caster's team has explored; with Fire off it still burns (the one exception), but no tree catches
      if (c.x === undefined || c.y === undefined) return false;
      const tx = Math.floor(c.x), ty = Math.floor(c.y);
      if (tx < 0 || ty < 0 || tx >= w.map.w || ty >= w.map.h || !w.explored[teamOf(w, c.owner)]![ty * w.map.w + tx]) return false;
      startBlaze(w, c.x, c.y, c.owner);
      return true;
    }
    case "embassy": {
      if (c.x === undefined || c.y === undefined) return false;
      const r = POWERS.embassy.radius;
      for (const u of w.units) {
        if (u.dead || !areEnemies(w, c.owner, u.owner) || Math.hypot(u.x - c.x, u.y - c.y) > r) continue;
        u.truceT = POWER_FX.embassy.sec;
        if (u.order.t === "attack") { u.order = { t: "idle" }; stopUnit(u); }
      }
      return true;
    }
    case "supplyCache": {
      // a finished camp on any explored tile his camps could legally stand on (no other player's ground, spaced from his own)
      if (c.x === undefined || c.y === undefined) return false;
      const tx = Math.floor(c.x), ty = Math.floor(c.y);
      if (tx < 0 || ty < 0 || tx >= w.map.w || ty >= w.map.h || !w.explored[teamOf(w, c.owner)]![ty * w.map.w + tx]) return false;
      const existing = w.buildings.filter((b) => !b.dead);
      const cap = BUILDINGS.camp.maxPerPlayer ?? Infinity;
      if (existing.filter((b) => b.owner === c.owner && b.kind === "camp").length >= cap) return false;
      ensureTerritory(w);
      if (!canPlace(w.map, existing, "camp", tx, ty) || !mayBuild(w, c.owner, "camp", tx, ty)) return false;
      addBuilding(w, c.owner, "camp", tx, ty, true);
      return true;
    }
    case "greatMigration": {
      // one of his Citadels packs at once, and the train takes no damage on the road
      const b = c.target !== undefined ? w.buildingById.get(c.target) : undefined;
      if (!b || b.owner !== c.owner) return false;
      return packCitadel(w, c.owner, b, true) !== null;
    }
    case "steppeRiders": {
      // four horse archers ride out of one of his Citadels, free
      const b = c.target !== undefined ? w.buildingById.get(c.target) : undefined;
      if (!b || b.dead || !b.built || b.owner !== c.owner || b.kind !== "citadel") return false;
      const at = exitPoint(w, b);
      for (let i = 0; i < POWER_FX.steppeRiders.count; i++) {
        const u = spawnUnit(w, c.owner, "horseArcher", at.x + (i % 2) * 0.9, at.y + Math.floor(i / 2) * 0.9);
        if (b.rally) { u.order = { t: "move" }; pathTo(w, u, b.rally.x, b.rally.y); }
      }
      return true;
    }
    case "caravanserai":
      // his caravans move and earn double for a while
      w.ps[c.owner]!.caravanT = POWER_FX.caravanserai.sec;
      return true;
    default:
      return false;
  }
}

/** Cooldowns and timed power effects. */
export function stepPowers(w: World): void {
  for (const p of w.ps) {
    for (let i = 0; i < p.powerCd.length; i++) if (p.powerCd[i]! > 0) p.powerCd[i] = Math.max(0, p.powerCd[i]! - DT);
    if (p.kanuniT > 0) p.kanuniT = Math.max(0, p.kanuniT - DT);
  }
  for (const u of w.units) {
    if (u.dead) continue;
    if (u.regenT > 0) {
      u.regenT -= DT;
      const max = statsFor(w, u).hp;
      if (u.hp < max) { u.hp = Math.min(max, u.hp + (max * POWER_FX.rally.healFraction * DT) / POWER_FX.rally.sec); u.healT = 0.3; }
    }
    if (u.chargeT > 0) u.chargeT -= DT;
    if (u.truceT > 0) u.truceT -= DT;
  }
}

/** Training speed multiplier from Kanuni Order. */
export const trainSpeedMult = (w: World, owner: number): number => ((w.ps[owner]?.kanuniT ?? 0) > 0 ? POWER_FX.kanuniOrder.trainMult : 1);
