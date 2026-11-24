import { COMMANDERS, FOLLOW, HERO_FX, unitDef, type CommanderId } from "../data/commanders";
import { BUILDINGS } from "../data/buildings";
import { UNITS } from "../data/units";
import { GHOST } from "../data/world";
const BUILDING_W = (b: { kind: keyof typeof BUILDINGS }): number => BUILDINGS[b.kind].w;
const BUILDING_H = (b: { kind: keyof typeof BUILDINGS }): number => BUILDINGS[b.kind].h;
import { nearestPassable } from "../pathfinding";
import type { Command, Unit, World } from "../types";
import { addEvent, areEnemies, canAttack, damageBuilding, damageUnit, distToBuilding, DT, isCoward, teamOf } from "./common";
import { torchForest } from "./fire";
import { T } from "../data/terrain";
import { unitVisibleTo } from "./vision";
import { spawnUnit } from "./economy";
import { pathTo, stopUnit } from "./movement";

type AbilityCmd = Extract<Command, { t: "ability" }>;

/** The unit a player's commander currently is, if on the field. */
export function heroOf(w: World, owner: number): Unit | null {
  const id = w.ps[owner]!.commander;
  if (!id) return null;
  for (const u of w.units) if (u.owner === owner && u.hero === id && !u.dead) return u;
  return null;
}

/** Put the commander on the map beside the player's first Citadel. Returns null with no Citadel. */
export function spawnHero(w: World, owner: number): Unit | null {
  const id = w.ps[owner]!.commander;
  if (!id) return null;
  const def = COMMANDERS[id];
  let at: [number, number] | null = null;
  if (w.ps[owner]!.ghost) {
    // a defeated player's commander returns at the middle of the map
    const g = nearestPassable(w.map, def.body, Math.floor(w.map.w / 2), Math.floor(w.map.h / 2), GHOST.spawnSearch);
    if (g) at = [g[0] + 0.5, g[1] + 0.5];
  } else {
    const c = w.buildings.find((b) => !b.dead && b.built && b.owner === owner && b.kind === "citadel");
    if (c) at = [c.x + 1.5, c.y + 3.6];
  }
  if (!at) return null;
  const u = spawnUnit(w, owner, def.body, at[0], at[1]);
  u.hero = id;
  u.hp = def.hp;
  u.formation = "line";
  return u;
}

/** Force fields are refreshed at the start of each tick so they cover the very first volley. */
export function refreshShields(w: World): void {
  w.shields = [];
  for (const u of w.units) if (!u.dead && !u.inside && u.hero === "ahmadRaza") w.shields.push({ team: teamOf(w, u.owner), x: u.x, y: u.y });
}

/** An escort keeps up with its commander: when idle and too far away, it marches (fighting on the way) to a spot beside them. */
export function followStep(w: World, u: Unit): void {
  const leader = w.unitById.get(u.follow);
  if (!leader || leader.dead || leader.owner !== u.owner) { u.follow = 0; return; }
  const d = Math.hypot(u.x - leader.x, u.y - leader.y);
  if (d < FOLLOW.near) return;
  const a = leader.facing + Math.PI + ((u.id % 9) - 4) * 0.45;
  const r = FOLLOW.ring + (Math.floor(u.id / 9) % 3) * 1.2;
  const x = leader.x + Math.cos(a) * r, y = leader.y + Math.sin(a) * r;
  u.order = { t: "move" };
  u.amove = { x, y };
  pathTo(w, u, x, y);
}

/** Cooldowns, timed effects, respawns, auras, spies and Ibn Taymiyyah's healing. */
export function stepHeroes(w: World): void {
  w.auras = [];
  for (const u of w.units) {
    if (u.dead) continue;
    if (u.cd > 0) u.cd -= DT;
    if (u.hasteT > 0) u.hasteT -= DT;
    if (u.slowT > 0) u.slowT -= DT;
    if (u.healT > 0) u.healT -= DT;
    if (u.markT > 0) u.markT -= DT;
    if (u.ghostT > 0) { u.ghostT -= DT; if (u.atkT > 0) u.ghostT = 0; }
    if (u.hero === "salahuddin") w.auras.push({ team: teamOf(w, u.owner), x: u.x, y: u.y });
    if (u.hero === "ibnTaymiyyah") healBeam(w, u);
    if (!u.inside && u.stun <= 0 && isCoward(w, u.owner) && (w.tick + u.id) % 3 === 0) flee(w, u);
  }
  for (let o = 0; o < w.ps.length; o++) {
    const p = w.ps[o]!;
    if ((!p.alive && !p.ghost) || !p.commander || p.heroRespawn <= 0) continue;
    if (w.units.some((u) => u.owner === o && u.hero === p.commander && !u.dead)) { p.heroRespawn = 0; continue; }
    p.heroRespawn -= DT;
    if (p.heroRespawn <= 0 && spawnHero(w, o)) p.heroRespawn = 0;
    else if (p.heroRespawn <= 0) p.heroRespawn = DT; // no Citadel yet: keep trying
  }
  stepStrikes(w);
  for (const s of w.spies) s.t -= DT;
  if (w.spies.length && w.spies.some((s) => s.t <= 0)) w.spies = w.spies.filter((s) => s.t > 0);
}

function healBeam(w: World, h: Unit): void {
  const team = teamOf(w, h.owner);
  let best: Unit | null = null;
  let bestFrac = 1;
  for (const a of w.units) {
    if (a.dead || a === h || teamOf(w, a.owner) !== team) continue;
    const frac = a.hp / unitDef(a).hp;
    if (frac >= 1 || frac >= bestFrac) continue;
    if (Math.hypot(a.x - h.x, a.y - h.y) <= HERO_FX.healBeam.range) { best = a; bestFrac = frac; }
  }
  if (best) {
    best.hp = Math.min(unitDef(best).hp, best.hp + HERO_FX.healBeam.hps * DT);
    h.healT = 0.3; h.aimX = best.x; h.aimY = best.y;
  }
}

/** Resolve an Ability command. Silently ignored when invalid (out of range, on cooldown, wrong target). */
export function castAbility(w: World, c: AbilityCmd): void {
  const u = w.unitById.get(c.id);
  if (!u || u.dead || u.owner !== c.owner || !u.hero || u.cd > 0 || u.stun > 0) return;
  const def = COMMANDERS[u.hero].ability;
  const p = w.ps[c.owner]!;
  const within = (x: number, y: number, r: number): boolean => Math.hypot(x - u.x, y - u.y) <= r;
  const foe = (): Unit | null => {
    const t = c.target === undefined ? undefined : w.unitById.get(c.target);
    return t && !t.dead && canAttack(w, c.owner, t.owner) && within(t.x, t.y, def.range) ? t : null;
  };
  const friend = (): Unit | null => {
    const t = c.target === undefined ? undefined : w.unitById.get(c.target);
    return t && !t.dead && !areEnemies(w, c.owner, t.owner) && within(t.x, t.y, def.range) ? t : null;
  };
  const ground = (): [number, number] | null => {
    if (c.x === undefined || c.y === undefined || !within(c.x, c.y, def.range)) return null;
    return [c.x, c.y];
  };

  switch (def.id) {
    case "gallop": u.hasteT = HERO_FX.gallop.sec; break;
    case "desertGhost": u.ghostT = HERO_FX.ghost.sec; break;
    case "feignedRetreat": {
      const dx = -Math.cos(u.facing);
      const dy = -Math.sin(u.facing);
      const to = nearestPassable(w.map, u.kind, Math.floor(u.x + dx * HERO_FX.feigned.dashTiles), Math.floor(u.y + dy * HERO_FX.feigned.dashTiles), 4);
      if (to) { u.x = to[0] + 0.5; u.y = to[1] + 0.5; }
      u.path = []; u.pi = 0;
      u.markT = HERO_FX.feigned.boostSec;
      u.markMult = HERO_FX.feigned.mult;
      break;
    }
    case "kayiArrow": {
      const t = foe();
      if (!t) return;
      t.slowT = HERO_FX.kayi.sec;
      u.aimX = t.x; u.aimY = t.y; u.atkT = 0.35;
      break;
    }
    case "fortify": {
      const b = c.target === undefined ? undefined : w.buildingById.get(c.target);
      if (!b || b.dead || areEnemies(w, c.owner, b.owner) || !within(b.x + 0.5, b.y + 0.5, def.range)) return;
      b.fortT = HERO_FX.fortify.sec;
      break;
    }
    case "purse": {
      const t = foe();
      if (!t || t.hero || t.hp > unitDef(t).hp * HERO_FX.purse.hpFraction) return;
      const price = UNITS[t.kind];
      const gold = price.costGold * HERO_FX.purse.priceMult;
      const wood = price.costWood * HERO_FX.purse.priceMult;
      if (p.gold < gold || p.wood < wood) return;
      p.gold -= gold; p.wood -= wood;
      t.owner = c.owner;
      t.order = { t: "idle" };
      stopUnit(t);
      break;
    }
    case "ruqya": {
      const t = friend();
      if (!t) return;
      t.burn = 0; t.stun = 0; t.slowT = 0;
      t.hp = Math.min(unitDef(t).hp, t.hp + unitDef(t).hp * HERO_FX.ruqya.healFraction);
      break;
    }
    case "informant": {
      const g = ground();
      if (!g) return;
      w.spies.push({ team: teamOf(w, c.owner), x: g[0], y: g[1], t: HERO_FX.informant.sec });
      break;
    }
    case "missileStrike": {
      const g = ground();
      if (!g || g[0] < 0 || g[1] < 0 || g[0] >= w.map.w || g[1] >= w.map.h) return;
      w.strikes.push({ x: g[0], y: g[1], t: HERO_FX.missile.delaySec, owner: c.owner });
      addEvent(w, "missile", g[0], g[1]);
      break;
    }
    case "laserBeam": {
      // a direction, not a destination: any point on the map just aims the beam
      if (c.x === undefined || c.y === undefined || !Number.isFinite(c.x) || !Number.isFinite(c.y)) return;
      fireLaser(w, u, c.x, c.y);
      break;
    }
    case "lionsLeap": {
      const g = ground();
      if (!g) return;
      const to = nearestPassable(w.map, u.kind, Math.floor(g[0]), Math.floor(g[1]), 3);
      if (!to) return;
      u.x = to[0] + 0.5; u.y = to[1] + 0.5;
      u.path = []; u.pi = 0;
      for (const e of w.units) {
        if (!e.dead && areEnemies(w, c.owner, e.owner) && Math.hypot(e.x - u.x, e.y - u.y) <= HERO_FX.leap.radius) e.stun = Math.max(e.stun, HERO_FX.leap.stunSec);
      }
      addEvent(w, "sweep", u.x, u.y);
      break;
    }
  }
  u.cd = def.cooldownSec;
}

export const heroIds = (w: World): Array<CommanderId | null> => w.ps.map((p) => p.commander);

/** The Agent's cowards: any unit that sees an enemy unit drops what it is doing and runs the other way. */
function flee(w: World, u: Unit): void {
  const team = teamOf(w, u.owner);
  let foe: Unit | null = null;
  let fd = HERO_FX.coward.seeRadius;
  for (const e of w.units) {
    if (e.dead || e.inside || teamOf(w, e.owner) === team || !unitVisibleTo(w, team, e)) continue;
    const d = Math.hypot(e.x - u.x, e.y - u.y);
    if (d < fd) { fd = d; foe = e; }
  }
  if (!foe) return;
  if (u.order.t === "move" && u.order.fleeing && (w.tick + u.id) % 9 !== 0) return;
  let dx = u.x - foe.x, dy = u.y - foe.y;
  const len = Math.hypot(dx, dy) || 1;
  dx /= len; dy /= len;
  const spot = nearestPassable(w.map, u.kind, Math.floor(u.x + dx * HERO_FX.coward.fleeTiles), Math.floor(u.y + dy * HERO_FX.coward.fleeTiles), 6);
  u.order = { t: "move", fleeing: true };
  u.guard = null; u.amove = null; u.follow = 0;
  if (spot) pathTo(w, u, spot[0] + 0.5, spot[1] + 0.5);
}

/** Missiles in flight: on impact everything within the blast radius is destroyed and forests catch fire. */
function stepStrikes(w: World): void {
  if (w.strikes.length === 0) return;
  const R = HERO_FX.missile.radius;
  for (const s of w.strikes) s.t -= DT;
  for (const s of w.strikes.filter((q) => q.t <= 0)) {
    addEvent(w, "strike", s.x, s.y);
    const myTeam = teamOf(w, s.owner);
    for (const u of w.units) {
      if (u.dead || Math.hypot(u.x - s.x, u.y - s.y) > R) continue;
      damageUnit(w, u, HERO_FX.missile.unitDamage, teamOf(w, u.owner) === myTeam ? null : s.owner);
    }
    for (const b of w.buildings) {
      if (b.dead || distToBuilding(s.x, s.y, b) > R) continue;
      damageBuilding(w, b, HERO_FX.missile.buildingDamage, teamOf(w, b.owner) === myTeam ? null : s.owner);
    }
    for (let ty = Math.floor(s.y - R); ty <= s.y + R; ty++) {
      for (let tx = Math.floor(s.x - R); tx <= s.x + R; tx++) {
        if (tx < 0 || ty < 0 || tx >= w.map.w || ty >= w.map.h || Math.hypot(tx + 0.5 - s.x, ty + 0.5 - s.y) > R) continue;
        if (w.map.tiles[ty * w.map.w + tx] === T.FOREST) { torchForest(w, tx, ty); w.ps[s.owner]!.stats.treesBurned++; }
      }
    }
  }
  w.strikes = w.strikes.filter((q) => q.t > 0);
}

/** Distance from a point to a segment. */
function segDist(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const vx = bx - ax, vy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy || 1)));
  return Math.hypot(px - (ax + vx * t), py - (ay + vy * t));
}

/** Ahmad Raza Khan's laser: an instant beam from the staff along the line to the target. */
function fireLaser(w: World, h: Unit, tx: number, ty: number): void {
  const L = HERO_FX.laser;
  let dx = tx - h.x, dy = ty - h.y;
  const len = Math.hypot(dx, dy) || 1;
  dx /= len; dy /= len;
  const ex = h.x + dx * L.length, ey = h.y + dy * L.length;
  h.facing = Math.atan2(dy, dx);
  h.aimX = ex; h.aimY = ey; h.atkT = 0.5;
  addEvent(w, "laser", h.x, h.y, ex, ey);
  for (const e of w.units) {
    if (e.dead || e.inside || !areEnemies(w, h.owner, e.owner)) continue;
    if (segDist(e.x, e.y, h.x, h.y, ex, ey) <= L.halfWidth) damageUnit(w, e, L.unitDamage, h.owner);
  }
  for (const b of w.buildings) {
    if (b.dead || !areEnemies(w, h.owner, b.owner)) continue;
    const c = { x: b.x + 0.5 * (BUILDING_W(b)), y: b.y + 0.5 * (BUILDING_H(b)) };
    if (segDist(c.x, c.y, h.x, h.y, ex, ey) <= L.halfWidth + Math.max(BUILDING_W(b), BUILDING_H(b)) / 2) damageBuilding(w, b, L.buildingDamage, h.owner);
  }
}
