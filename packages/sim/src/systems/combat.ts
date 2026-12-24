import { ruleOf } from "../data/leaders";
import { POWER_FX } from "../data/leaders";
import { BUILDINGS } from "../data/buildings";
import { SIM_HZ } from "../data/world";
import { COMBAT, COUNTER, FIRE, FORMATION_MODS, NAPHTHA, STANCE } from "../data/combat";
import { T } from "../data/terrain";
import { isCivilian, notArrow } from "../data/units";
import { COMMANDERS, HERO_FX } from "../data/commanders";
import { chargesFor, statsFor } from "../stats";
import { POINTS } from "../data/points";
import type { Building, CapturePoint, Target, Unit, World } from "../types";
import { areEnemies, canAttack, rankMult, isCoward, pointCenter, bCenter, damageBuilding, damageUnit, DT, distToBuilding, hillRange, isMilitary, tileAt, teamOf } from "./common";
import { pathTo, stopUnit } from "./movement";
import { arrowMult } from "./stance";
import { inBlaze, torchPalisade } from "./fire";
import { buildingVisibleTo, hiddenOn, unitVisibleTo } from "./vision";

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
  if (isCoward(w, u.owner) || w.ps[u.owner]!.ghost) return null; // a ghost never picks fights
  const def = statsFor(w, u);
  const r = maxR ?? Math.max(hillRange(w, u, def.range) + COMBAT.acquireExtra, COMBAT.minAcquire);
  const team = teamOf(w, u.owner);
  let best: Target | null = null;
  let bs = Infinity;
  for (const e of w.units) {
    if (e.dead || e.inside || !areEnemies(w, u.owner, e.owner) || !unitVisibleTo(w, team, e)) continue;
    const d = Math.hypot(e.x - u.x, e.y - u.y);
    if (d > r) continue;
    if (def.range <= 1 && inBlaze(w, e.x, e.y)) continue; // a swordsman will not walk into a Firestorm on his own; archers still shoot into it
    const armed = !isCivilian(e.kind);
    let score = d + (armed ? 0 : TIER_UNARMED);
    if (armed) {
      // counters first: a unit we hit hard is worth walking past a closer one for; arrows are wasted on a shield wall
      if ((def.bonusVs[e.kind] ?? 1) >= COUNTER.minBonus) score -= COUNTER.preferTiles;
      if (def.range > 1 && !notArrow(u.kind) && e.stance === 2 && e.kind === "shieldman") score += TIER_UNARMED;
    }
    if (score < bs) { bs = score; best = { k: "u", id: e.id }; }
  }
  for (const b of w.buildings) {
    if (b.dead || b.kind === "bridge" || !areEnemies(w, u.owner, b.owner)) continue;
    if (!buildingVisibleTo(w, team, b.id, teamOf(w, b.owner))) continue;
    const d = distToBuilding(u.x, u.y, b);
    if (d > r) continue;
    const score = d + TIER_BUILDING + (BUILDINGS[b.kind].arrow ? 0 : 9); // towers shoot back, so they come before walls and sheds
    if (score < bs) { bs = score; best = { k: "b", id: b.id }; }
  }
  return best;
}

/** A braced spearman stands its ground and jabs the nearest enemy within its long reach; it never chases. */
export function braceStep(w: World, u: Unit): void {
  if (u.stun > 0) return;
  const team = teamOf(w, u.owner);
  let best: Unit | null = null;
  let bd = STANCE.brace.reach;
  for (const e of w.units) {
    if (e.dead || e.inside || !areEnemies(w, u.owner, e.owner) || !unitVisibleTo(w, team, e)) continue;
    const d = Math.hypot(e.x - u.x, e.y - u.y);
    if (d <= bd) { bd = d; best = e; }
  }
  if (!best) { if (u.order.t === "attack") u.order = { t: "idle" }; return; }
  u.order = { t: "attack", target: { k: "u", id: best.id }, auto: true };
  attackStep(w, u);
  u.path = [];
  u.pi = 0;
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
  if (u.truceT > 0) { u.order = { t: "idle" }; stopUnit(u); return; } // Embassy: this unit has agreed not to fight for now
  const tgt = targetOf(w, order.target);
  const team = teamOf(w, u.owner);
  if (!tgt || (tgt.unit && !canAttack(w, u.owner, tgt.unit.owner)) || (tgt.building && !canAttack(w, u.owner, tgt.building.owner)) || (tgt.point && tgt.point.team === team)) {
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
  // an ordered target that slips out of sight is chased to where it was last seen; after a while the chase becomes an attack-move there
  let tx = tgt.x, ty = tgt.y, blind = false;
  if (!order.auto && tgt.unit) {
    if (unitVisibleTo(w, team, tgt.unit)) { order.lost = 0; order.lx = tgt.x; order.ly = tgt.y; }
    else {
      order.lost = (order.lost ?? 0) + 1;
      // sight is refreshed every few ticks: a target is only lost after it stays unseen past that
      blind = order.lost > COMBAT.lostSightGraceTicks;
      if (blind) { tx = order.lx ?? tgt.x; ty = order.ly ?? tgt.y; }
      if (blind && (order.lost > COMBAT.lostSightSec * SIM_HZ || Math.hypot(tx - u.x, ty - u.y) < 1)) {
        u.order = { t: "move" };
        u.amove = isMilitary(u) ? { x: tx, y: ty } : null;
        pathTo(w, u, tx, ty);
        return;
      }
    }
  }
  // chasing and fighting happen at the unit's own pace: the group's march cap (set by a move order) ends once it engages
  u.speedCap = Infinity;
  u.run = 1;
  const def = statsFor(w, u);
  const dist = tgt.building ? distToBuilding(u.x, u.y, tgt.building) : Math.hypot(tgt.x - u.x, tgt.y - u.y) - (tgt.point ? 1 : 0);
  const reach = def.range > 1 ? hillRange(w, u, def.range) : u.stance === 2 && u.kind === "spearman" ? STANCE.brace.reach : COMBAT.meleeReach;
  if (dist > reach || blind) {
    if (u.repath <= 0 || u.pi * 2 >= u.path.length) {
      pathTo(w, u, tx, ty);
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
  // attacking breaks stealth; only Umar Mukhtar's Desert Ghost adds a first-shot bonus (Vanish hides a whole army without one)
  if (u.ghostT > 0) { u.ghostT = 0; if (u.hero === "umarMukhtar") { u.markT = HERO_FX.ghost.firstShotSec; u.markMult = HERO_FX.ghost.firstShotMult; } }
  let m = fm.dealt * (u.kind === "archer" ? fm.archerDealt : 1);
  if (tgt.unit) {
    m *= COMBAT.unitDamageMult * (def.bonusVs[tgt.unit.kind] ?? 1);
    const tm = FORMATION_MODS[tgt.unit.formation];
    m *= def.range > 1 ? tm.takenRanged : chargesFor(w, u) && u.charge > 0 ? tm.takenCharge : tm.takenMelee;
    if (tileAt(w, tgt.unit.x, tgt.unit.y) === T.HILL && tileAt(w, u.x, u.y) !== T.HILL) m *= COMBAT.uphillDamageMult;
  } else {
    m *= COMBAT.vsBuildings[u.kind] * (u.hero ? COMMANDERS[u.hero].vsBuildings ?? 1 : 1);
  }
  if (u.markT > 0) m *= u.markMult;
  m *= rankMult(u);
  // ambush: first fight after standing still in forest (or on ground the doctrine hides in: Umar Mukhtar's dunes)
  if (hiddenOn(w, u, tileAt(w, u.x, u.y)) && u.still >= COMBAT.ambushStillSec && u.ambushT <= 0) {
    u.ambushT = 3;
    u.still = 0;
  }
  if (u.ambushT > 0) m *= COMBAT.ambushMult;
  if (u.charge > 0) m *= 1 + COMBAT.charge.bonus * (u.charge / COMBAT.charge.decaySec) * (u.chargeT > 0 ? POWER_FX.mamlukCharge.chargeMult : 1);

  if (tgt.unit) {
    if (chargesFor(w, u) && u.runDist >= COMBAT.charge.minRunTiles) {
      const braced = tgt.unit.stance === 2 && tgt.unit.kind === "spearman";
      damageUnit(w, tgt.unit, COMBAT.charge.impactDmg * (u.chargeT > 0 ? POWER_FX.mamlukCharge.chargeMult : 1) * fm.chargeImpact * COMBAT.unitDamageMult * (braced ? STANCE.brace.chargeTakenMult : 1), u.owner, u);
      u.charge = COMBAT.charge.decaySec;
      if (braced) {
        // the spears take the charge: the charger is hurt and the spearman breaks the brace to fight back
        damageUnit(w, u, STANCE.brace.counterDmg, tgt.unit.owner, tgt.unit);
        tgt.unit.stance = 0;
        tgt.unit.stanceT = 0;
        if (!tgt.unit.dead && !u.dead) { tgt.unit.order = { t: "attack", target: { k: "u", id: u.id }, auto: true }; tgt.unit.repath = 0; }
      }
    }
    u.runDist = 0;
    const shot = def.range > 1 && !notArrow(u.kind);
    damageUnit(w, tgt.unit, def.dps * m * DT * (shot ? arrowMult(w, team, u.x, u.y, tgt.unit) : 1), u.owner, u, shot);
    // being hit breaks the target's own ambush hiding
    tgt.unit.still = 0;
    if (u.kind === "naphtha") naphthaSplash(w, u, tgt.unit, def.dps * m * DT);
  } else {
    damageBuilding(w, tgt.building!, def.dps * m * DT, u.owner);
    if (u.kind === "naphtha" && w.fire) torchPalisade(w, tgt.building!);
  }
}

/** A naphtha pot splashes nearby enemies and, with the Fire option on, sets the man it hits alight. */
function naphthaSplash(w: World, u: Unit, hit: Unit, dmg: number): void {
  if (w.fire) hit.burn = Math.max(hit.burn, FIRE.onFireSec);
  for (const e of w.units) {
    if (e === hit || e.dead || e.inside || !areEnemies(w, u.owner, e.owner) || Math.hypot(e.x - hit.x, e.y - hit.y) > NAPHTHA.splashRadius) continue;
    damageUnit(w, e, dmg * NAPHTHA.splashShare, u.owner);
  }
}

/** Citadels and towers shoot the nearest visible enemy in range. */
export function stepBuildingArrows(w: World): void {
  for (const b of w.buildings) {
    if (b.dead || !b.built) continue;
    const base = BUILDINGS[b.kind].arrow;
    if (!base) continue;
    // Baybars's archer towers shoot softer
    const a = b.kind === "archerTower" ? { range: base.range, dps: base.dps * ruleOf(w.ps[b.owner]?.commander, "towerMult", 1) } : base;
    if (b.atkT > 0) b.atkT -= DT;
    const team = teamOf(w, b.owner);
    const c = bCenter(b);
    const range = hillRange(w, c, a.range);
    let best: Unit | null = null;
    let bd = Infinity;
    for (const e of w.units) {
      if (e.dead || e.inside || !areEnemies(w, b.owner, e.owner) || !unitVisibleTo(w, team, e)) continue;
      const d = Math.hypot(e.x - c.x, e.y - c.y);
      if (d <= range && d < bd) { bd = d; best = e; }
    }
    if (!best) {
      // no enemy unit in reach: towers and citadels shoot enemy buildings too (units always come first)
      let eb: Building | null = null;
      let ed = Infinity;
      for (const t of w.buildings) {
        if (t.dead || t.kind === "bridge" || !areEnemies(w, b.owner, t.owner) || !buildingVisibleTo(w, team, t.id, teamOf(w, t.owner))) continue;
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
    damageUnit(w, best, a.dps * COMBAT.unitDamageMult * tm.takenRanged * arrowMult(w, team, c.x, c.y, best) * DT, b.owner, undefined, true);
  }
}

export { isMilitary };
