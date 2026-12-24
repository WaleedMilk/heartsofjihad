import { POINTS } from "../data/points";
import { HERO_FX } from "../data/commanders";
import { statsFor } from "../stats";
import type { World } from "../types";
import type { CapturePoint, Unit } from "../types";
import { damageUnit, DT, pointCenter, teamOf } from "./common";
import { unitVisibleTo } from "./vision";
import { nearestPassable } from "../pathfinding";
import { pathTo, stopUnit } from "./movement";

/** Capture, heal, loot and swarm: runs every tick. */
export function stepPoints(w: World): void {
  for (const pt of w.points) {
    // who is standing here?
    let present = -1;
    let contested = false;
    let first: number | null = null;
    const c = pointCenter(pt);
    const capR = pt.kind === "pyramid" ? POINTS.pyramid.captureRadius : POINTS.captureRadius;
    let garrison = 0;
    for (const u of w.units) {
      if (!u.dead && u.inside === pt.id) garrison++;
      if (u.dead || u.inside || w.ps[u.owner]!.ghost || Math.hypot(u.x - c.x, u.y - c.y) > capR) continue;
      const t = teamOf(w, u.owner);
      if (present === -1) { present = t; first = u.owner; }
      else if (present !== t) { contested = true; break; }
    }
    pt.garrison = garrison;
    if (pt.kind === "pyramid") {
      if (garrison > 0) pt.hadGarrison = true;
      else if (pt.hadGarrison) { pt.hadGarrison = false; if (pt.team >= 0) { pt.team = -1; pt.prog = 0; pt.claimant = -1; } }
      pyramidStep(w, pt, garrison);
    }
    if (garrison > 0 && present !== pt.team) { /* a held fortress cannot be walked into */ }
    else if (present !== -1 && !contested && present !== pt.team) {
      if (pt.claimant !== present) { pt.claimant = present; pt.prog = 0; }
      pt.prog += (DT / POINTS.captureSec);
      if (pt.prog >= 1) {
        pt.team = present;
        pt.prog = 0;
        pt.claimant = -1;
        pt.holder = first ?? -1;
        if (pt.kind === "ruins" && !pt.looted && first !== null) {
          pt.looted = true;
          w.ps[first]!.gold += POINTS.ruins.firstGold;
        }
      }
    } else if (!contested && pt.prog > 0) {
      pt.prog = Math.max(0, pt.prog - POINTS.decayPerSec * DT);
    }

    if (pt.kind === "ruins" && pt.team >= 0) payRuins(w, pt);
    if (pt.kind === "diwan" && pt.team >= 0) healNear(w, pt.team, c, POINTS.diwan.healRadius, POINTS.diwan.healPerSec);
    if (pt.kind !== "mosque") continue;
    if (pt.team >= 0) healNear(w, pt.team, c, POINTS.mosque.healRadius, POINTS.mosque.healPerSec);
    for (let t = 0; t < pt.swarm.length; t++) {
      if (pt.swarm[t]! <= 0) continue;
      pt.swarm[t]! -= DT;
      for (const u of w.units) {
        if (u.dead || teamOf(w, u.owner) !== t) continue;
        if (Math.hypot(u.x - c.x, u.y - c.y) > POINTS.ababil.radius) continue;
        const was = u.hp;
        damageUnit(w, u, POINTS.ababil.dps * DT, null);
        if (was > 0 && u.dead) w.ps[u.owner]!.stats.ababilHits++;
      }
    }
  }
}

/** Held ruins pay their holder; if the holder is gone, a living teammate collects. */
function payRuins(w: World, pt: CapturePoint): void {
  let o = pt.holder;
  if (o < 0 || !w.ps[o]?.alive || w.ps[o]!.team !== pt.team) o = w.ps.findIndex((p) => p.alive && p.team === pt.team);
  if (o < 0) return;
  pt.holder = o;
  w.ps[o]!.gold += POINTS.ruins.goldPerSec * DT;
}

/** Gold-mine multiplier: an Oasis held by the owner's team nearby. */
export function oasisMult(w: World, owner: number, x: number, y: number): number {
  const team = teamOf(w, owner);
  for (const pt of w.points) {
    if (pt.kind === "oasis" && pt.team === team && Math.hypot(pt.x - x, pt.y - y) <= POINTS.oasis.mineRadius) return POINTS.oasis.mineMult;
  }
  return 1;
}

/** Arrow fire from the top of the pyramid and slow healing inside. */
function pyramidStep(w: World, pt: CapturePoint, n: number): void {
  if (n === 0 || pt.team < 0) return;
  const c = pointCenter(pt);
  const A = POINTS.pyramid.arrow;
  let owner = -1;
  for (const u of w.units) {
    if (u.dead || u.inside !== pt.id) continue;
    owner = u.owner;
    u.hp = Math.min(statsFor(w, u).hp, u.hp + POINTS.pyramid.healPerSec * DT);
  }
  let best: Unit | null = null;
  let bd = Infinity;
  for (const e of w.units) {
    if (e.dead || e.inside || teamOf(w, e.owner) === pt.team || !unitVisibleTo(w, pt.team, e)) continue;
    const d = Math.hypot(e.x - c.x, e.y - c.y);
    if (d <= A.range && d < bd) { bd = d; best = e; }
  }
  if (best && owner >= 0) damageUnit(w, best, (A.baseDps + A.perUnitDps * n) * DT, owner, undefined, true);
}

/** A unit walks to the pyramid and slips inside while there is room. */
export function garrisonStep(w: World, u: Unit): void {
  const o = u.order;
  if (o.t !== "garrison") return;
  const pt = w.points.find((q) => q.id === o.pid);
  if (!pt || pt.kind !== "pyramid" || pt.team !== teamOf(w, u.owner)) { u.order = { t: "idle" }; stopUnit(u); return; }
  const c = pointCenter(pt);
  if (Math.hypot(u.x - c.x, u.y - c.y) > POINTS.pyramid.captureRadius - 0.2) {
    if (u.repath <= 0 || u.pi * 2 >= u.path.length) {
      const g = nearestPassable(w.map, u.kind, Math.floor(c.x), Math.floor(c.y), 6);
      if (g) pathTo(w, u, g[0] + 0.5, g[1] + 0.5);
      u.repath = 10;
    } else u.repath--;
    return;
  }
  const full = w.units.filter((q) => !q.dead && q.inside === pt.id).length >= POINTS.pyramid.capacity;
  u.order = { t: "idle" };
  stopUnit(u);
  if (full) return;
  u.inside = pt.id;
  u.x = c.x; u.y = c.y;
}

/** Everyone inside steps out around the pyramid. */
export function ungarrison(w: World, pt: CapturePoint, owner: number): void {
  const c = pointCenter(pt);
  let i = 0;
  for (const u of w.units) {
    if (u.dead || u.inside !== pt.id || u.owner !== owner) continue;
    const a = (i++ / POINTS.pyramid.capacity) * Math.PI * 2;
    const spot = nearestPassable(w.map, u.kind, Math.floor(c.x + Math.cos(a) * 3.2), Math.floor(c.y + Math.sin(a) * 3.2), 4);
    u.inside = 0;
    if (spot) { u.x = spot[0] + 0.5; u.y = spot[1] + 0.5; }
  }
}

/** The holding team's units within `radius` of a point recover `perSec` HP. */
function healNear(w: World, team: number, c: { x: number; y: number }, radius: number, perSec: number): void {
  for (const u of w.units) {
    if (u.dead || teamOf(w, u.owner) !== team) continue;
    if (Math.hypot(u.x - c.x, u.y - c.y) <= radius) u.hp = Math.min(statsFor(w, u).hp, u.hp + perSec * DT);
  }
}
