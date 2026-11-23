import { BUILDINGS } from "../data/buildings";
import { COMBAT, FORMATION_MODS } from "../data/combat";
import { isForest, T } from "../data/terrain";
import { isMounted } from "../data/units";
import { COMMANDERS, HERO_FX, unitDef } from "../data/commanders";
import { POINTS } from "../data/points";
import type { Building, CapturePoint, Target, Unit, World } from "../types";
import { isCoward, pointCenter, bCenter, damageBuilding, damageUnit, DT, distToBuilding, hillRange, isMilitary, tileAt, teamOf } from "./common";
import { pathTo, stopUnit } from "./movement";
import { buildingVisibleTo, unitVisibleTo } from "./vision";

function targetOf(w: World, t: Target): { x: number; y: number; unit?: Unit; building?: Building; point?: CapturePoint } | null {
  if (t.k === "n") {
    const p = w.points.find((q) => q.id === t.id);
    if (!p || (p.kind !== "mosque" && p.kind !== "pyramid")) return null;
    const c = pointCenter(p);
    return { x: c.x, y: c.y, point: p };
  }
  if (t.k === "u") {
    const u = w.unitById.get(t.id);
    return u && !u.dead ? { x: u.x, y: u.y, unit: u } : null;
  }
  const b = w.buildingById.get(t.id);
  if (!b || b.dead) return null;
  const c = bCenter(b);
  return { x: c.x, y: c.y, building: b };
}

/** score offsets that keep target classes strictly ordered: armed units, then unarmed units, then buildings */
const TIER_UNARMED = 1000;
const TIER_BUILDING = 100000;

/**
 * Pick a target the way an RTS does: armed enemies first (nearest), then unarmed ones, then buildings. Units always
 * come before buildings, however close the building is; among buildings, towers (which shoot back) go first.
 * The look-around radius is generous (weapon range plus a margin, never below `minAcquire`).
 */
export function acquire(w: World, u: Unit, maxR?: number): Target | null {
  if (isCoward(w, u.owner)) return null;
  const def = unitDef(u);
  const r = maxR ?? Math.max(hillRange(w, u, def.range) + COMBAT.acquireExtra, COMBAT.minAcquire);
  const team = teamOf(w, u.owner);
  let best: Target | null = null;
  let bs = Infinity;
  for (const e of w.units) {
    if (e.dead || e.inside || teamOf(w, e.owner) === team || !unitVisibleTo(w, team, e)) continue;
    const d = Math.hypot(e.x - u.x, e.y - u.y);
    if (d > r) continue;
    const armed = e.kind !== "settler" && e.kind !== "boat";
    const score = d + (armed ? 0 : TIER_UNARMED);
    if (score < bs) { bs = score; best = { k: "u", id: e.id }; }
  }
  for (const b of w.buildings) {
    if (b.dead || b.kind === "bridge" || teamOf(w, b.owner) === team) continue;
    if (!buildingVisibleTo(w, team, b.id, teamOf(w, b.owner))) continue;
    const d = distToBuilding(u.x, u.y, b);
    if (d > r) continue;
    const score = d + TIER_BUILDING + (BUILDINGS[b.kind].arrow ? 0 : 9); // towers shoot back, so they come before walls and sheds
    if (score < bs) { bs = score; best = { k: "b", id: b.id }; }
  }
  return best;
}

/** Walk back to the spot an auto-engaged soldier left, or resume an attack-move. */
export function disengage(w: World, u: Unit): void {
  u.order = { t: "idle" };
  stopUnit(u);
  if (u.amove) {
    u.order = { t: "move" };
    pathTo(w, u, u.amove.x, u.amove.y);
  } else if (u.follow) {
    u.guard = null; // the idle step walks them back to the commander
  } else if (u.guard) {
    if (Math.hypot(u.x - u.guard.x, u.y - u.guard.y) > 1.5) { u.order = { t: "move" }; pathTo(w, u, u.guard.x, u.guard.y); }
    else u.guard = null;
  }
}

export function attackStep(w: World, u: Unit): void {
  const order = u.order;
  if (order.t !== "attack") return;
  const tgt = targetOf(w, order.target);
  const team = teamOf(w, u.owner);
  if (!tgt || (tgt.unit && teamOf(w, tgt.unit.owner) === team) || (tgt.building && teamOf(w, tgt.building.owner) === team) || (tgt.point && tgt.point.team === team)) {
    // target gone: look for the next one straight away (no idle gap), else go home / carry on
    const next = isMilitary(u) ? acquire(w, u) : null;
    if (next) { u.order = { t: "attack", target: next, auto: true }; u.repath = 0; if (!u.guard && !u.amove) u.guard = { x: u.x, y: u.y }; return; }
    disengage(w, u);
    return;
  }
  // soldiers auto-hitting a building turn on any enemy unit that comes within reach: units before buildings
  if (order.auto && tgt.building && isMilitary(u) && (w.tick + u.id) % 3 === 0) {
    const next = acquire(w, u);
    if (next && next.k === "u") { u.order = { t: "attack", target: next, auto: true }; u.repath = 0; return; }
  }
  // auto-targets that slip out of sight (fled into forest) or drag us too far from our post are dropped
  if (order.auto && ((tgt.unit && !unitVisibleTo(w, team, tgt.unit)) || (u.guard && Math.hypot(u.x - u.guard.x, u.y - u.guard.y) > COMBAT.leash))) {
    disengage(w, u);
    return;
  }
  const def = unitDef(u);
  const dist = tgt.building ? distToBuilding(u.x, u.y, tgt.building) : Math.hypot(tgt.x - u.x, tgt.y - u.y) - (tgt.point ? 1 : 0);
  const reach = def.range > 1 ? hillRange(w, u, def.range) : COMBAT.meleeReach;
  if (dist > reach) {
    if (u.repath <= 0 || u.pi * 2 >= u.path.length) {
      pathTo(w, u, tgt.x, tgt.y);
      u.repath = 5;
    } else u.repath--;
    return;
  }
  // in range: stand and fight
  u.path = [];
  u.pi = 0;
  u.facing = Math.atan2(tgt.y - u.y, tgt.x - u.x);
  u.aimX = tgt.x;
  u.aimY = tgt.y;
  u.atkT = 0.35;

  if (tgt.point) {
    // striking a mosque calls the Ababil down on the attacker's own troops nearby; the mosque itself is unharmed
    if (tgt.point.kind === "mosque") {
      tgt.point.swarm[team] = POINTS.ababil.sec;
      return;
    }
    // the pyramid: blows fall on the garrison, one defender at a time
    const inside = w.units.find((q) => !q.dead && q.inside === tgt.point!.id);
    if (inside) {
      const m2 = (def.bonusVs[inside.kind] ?? 1) * POINTS.pyramid.soak;
      damageUnit(w, inside, def.dps * m2 * DT, u.owner);
    }
    return;
  }
  const fm = FORMATION_MODS[u.formation];
  if (u.ghostT > 0) { u.ghostT = 0; u.markT = HERO_FX.ghost.firstShotSec; u.markMult = HERO_FX.ghost.firstShotMult; }
  let m = fm.dealt * (u.kind === "archer" ? fm.archerDealt : 1);
  if (tgt.unit) {
    m *= def.bonusVs[tgt.unit.kind] ?? 1;
    const tm = FORMATION_MODS[tgt.unit.formation];
    m *= def.range > 1 ? tm.takenRanged : isMounted(u.kind) && u.charge > 0 ? tm.takenCharge : tm.takenMelee;
    if (tileAt(w, tgt.unit.x, tgt.unit.y) === T.HILL && tileAt(w, u.x, u.y) !== T.HILL) m *= COMBAT.uphillDamageMult;
  } else {
    m *= COMBAT.vsBuildings[u.kind] * (u.hero ? COMMANDERS[u.hero].vsBuildings ?? 1 : 1);
  }
  if (u.markT > 0) m *= u.markMult;
  // forest ambush: first fight after standing still in forest
  if (isForest(tileAt(w, u.x, u.y)) && u.still >= COMBAT.ambushStillSec && u.ambushT <= 0) {
    u.ambushT = 3;
    u.still = 0;
  }
  if (u.ambushT > 0) m *= COMBAT.ambushMult;
  if (u.charge > 0) m *= 1 + COMBAT.charge.bonus * (u.charge / COMBAT.charge.decaySec);

  if (tgt.unit) {
    if (isMounted(u.kind) && u.runDist >= COMBAT.charge.minRunTiles) {
      damageUnit(w, tgt.unit, COMBAT.charge.impactDmg * fm.chargeImpact, u.owner, u);
      u.charge = COMBAT.charge.decaySec;
    }
    u.runDist = 0;
    damageUnit(w, tgt.unit, def.dps * m * DT, u.owner, u, def.range > 1 && u.kind !== "mangonel");
    // being hit breaks the target's own ambush hiding
    tgt.unit.still = 0;
  } else {
    damageBuilding(w, tgt.building!, def.dps * m * DT, u.owner);
  }
}

/** Citadels and towers shoot the nearest visible enemy in range. */
export function stepBuildingArrows(w: World): void {
  for (const b of w.buildings) {
    if (b.dead || !b.built) continue;
    const a = BUILDINGS[b.kind].arrow;
    if (!a) continue;
    if (b.atkT > 0) b.atkT -= DT;
    const team = teamOf(w, b.owner);
    const c = bCenter(b);
    const range = hillRange(w, c, a.range);
    let best: Unit | null = null;
    let bd = Infinity;
    for (const e of w.units) {
      if (e.dead || e.inside || teamOf(w, e.owner) === team || !unitVisibleTo(w, team, e)) continue;
      const d = Math.hypot(e.x - c.x, e.y - c.y);
      if (d <= range && d < bd) { bd = d; best = e; }
    }
    if (!best) {
      // no enemy unit in reach: towers and citadels shoot enemy buildings too (units always come first)
      let eb: Building | null = null;
      let ed = Infinity;
      for (const t of w.buildings) {
        if (t.dead || t.kind === "bridge" || teamOf(w, t.owner) === team || !buildingVisibleTo(w, team, t.id, teamOf(w, t.owner))) continue;
        const d = distToBuilding(c.x, c.y, t);
        if (d <= range && d < ed) { ed = d; eb = t; }
      }
      if (!eb) continue;
      const tc = bCenter(eb);
      b.aimX = tc.x; b.aimY = tc.y; b.atkT = 0.35;
      damageBuilding(w, eb, a.dps * DT, b.owner);
      continue;
    }
    b.aimX = best.x;
    b.aimY = best.y;
    b.atkT = 0.35;
    const tm = FORMATION_MODS[best.formation];
    damageUnit(w, best, a.dps * tm.takenRanged * DT, b.owner, undefined, true);
  }
}

export { isMilitary };
