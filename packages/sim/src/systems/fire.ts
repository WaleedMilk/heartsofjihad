import { BRIDGE, TREES } from "../data/world";
import { FIRE, FIRE_ESCAPE, WELL } from "../data/combat";
import { POWER_FX, POWERS, ruleOf } from "../data/leaders";
import { BUILDINGS } from "../data/buildings";
import { isFlammable, isLiquid, N8, T } from "../data/terrain";
import { statsFor } from "../stats";
import { passable, nearestPassable } from "../pathfinding";
import type { Blaze, Building, Unit, World } from "../types";
import { pathTo } from "./movement";
import { addEvent, collapseHook, damageBuilding, damageUnit, DT, setTile, teamOf } from "./common";

export function activate(w: World, i: number, seconds: number): void {
  w.tileTimer[i] = seconds;
  w.active.add(i);
}

function newFire(w: World): number {
  const id = w.nextFireId++;
  w.fireCount.set(id, 0);
  return id;
}

/** Set a forest tile smouldering (smoke warning), starting a new fire. */
export function torchForest(w: World, tx: number, ty: number): void {
  const i = ty * w.map.w + tx;
  if (w.map.tiles[i] !== T.FOREST) return;
  w.fireId[i] = newFire(w);
  setTile(w, tx, ty, T.SMOLDER);
  activate(w, i, FIRE.smolderSec);
  addEvent(w, "ignite", tx + 0.5, ty + 0.5);
}

export function bridgeAt(w: World, tx: number, ty: number): Building | null {
  const id = w.occ[ty * w.map.w + tx]!;
  const b = id ? w.buildingById.get(id) : undefined;
  return b && !b.dead && b.kind === "bridge" ? b : null;
}

/** Set a bridge tile on fire. */
export function torchBridge(w: World, tx: number, ty: number, owner: number): void {
  const i = ty * w.map.w + tx;
  if (w.map.tiles[i] !== T.BRIDGE) return;
  setTile(w, tx, ty, T.BURNING_BRIDGE);
  activate(w, i, BRIDGE.burnSec);
  w.ps[owner]!.stats.bridgesBurned++;
  addEvent(w, "ignite", tx + 0.5, ty + 0.5);
}

/** Palisades and Umar Mukhtar's camps catch from a torch, a fire pot or burning forest next to them. */
export const burnsLikeWood = (k: Building["kind"]): boolean => k === "palisade" || k === "camp";

export function torchPalisade(w: World, b: Building): void {
  if (burnsLikeWood(b.kind) && b.burning <= 0) b.burning = 15;
}

function ignite(w: World, tx: number, ty: number, fire: number): void {
  const i = ty * w.map.w + tx;
  const t = w.map.tiles[i];
  if (t === T.FOREST) {
    setTile(w, tx, ty, T.BURNING);
    activate(w, i, FIRE.burnSec + w.rng.next() * FIRE.burnJitterSec);
    w.fireId[i] = fire;
  } else if (t === T.BRIDGE) {
    setTile(w, tx, ty, T.BURNING_BRIDGE);
    activate(w, i, BRIDGE.burnSec);
    w.fireId[i] = fire;
  } else return;
  w.fireCount.set(fire, (w.fireCount.get(fire) ?? 0) + 1);
}

/** River axis sweep: carry a unit downstream, then wash it ashore. */
export function sweepUnit(w: World, u: Unit, tx: number, ty: number): void {
  const water = (x: number, y: number): boolean => {
    const t = w.map.tiles[y * w.map.w + x];
    return x >= 0 && y >= 0 && x < w.map.w && y < w.map.h && isLiquid(t!);
  };
  let nx = 0;
  let ny = 0;
  for (let k = 1; k <= 10 && water(tx + k, ty); k++) nx++;
  for (let k = 1; k <= 10 && water(tx - k, ty); k++) nx++;
  for (let k = 1; k <= 10 && water(tx, ty + k); k++) ny++;
  for (let k = 1; k <= 10 && water(tx, ty - k); k++) ny++;
  const alongX = nx >= ny;
  const sign = (tx * 31 + ty * 17) & 1 ? 1 : -1;
  let px = tx;
  let py = ty;
  for (let k = 0; k < 5; k++) {
    const qx = px + (alongX ? sign : 0);
    const qy = py + (alongX ? 0 : sign);
    if (!water(qx, qy)) break;
    px = qx;
    py = qy;
  }
  // wash ashore: nearest land tile to where the current left us
  const land = nearestPassable(w.map, u.kind, px + (alongX ? sign : 0) * 2, py + (alongX ? 0 : sign) * 2, 12) ?? [tx, ty];
  let lx = land[0];
  let ly = land[1];
  if (water(lx, ly)) {
    const alt = nearestPassable(w.map, u.kind, tx, ty, 16);
    if (alt) [lx, ly] = alt;
  }
  u.x = lx + 0.5;
  u.y = ly + 0.5;
  u.path = [];
  u.pi = 0;
  u.order = { t: "idle" };
  u.stun = BRIDGE.sweepStunSec;
  u.burn = 0; // the river puts the fire out
  addEvent(w, "sweep", u.x, u.y);
  // heavy damage, but the river never delivers the killing blow: fire or enemies do that
  damageUnit(w, u, Math.min(statsFor(w, u).hp * BRIDGE.sweepHpLossFraction, Math.max(0, u.hp - 1)), null);
}

/** Bridge entity destroyed or burnt out: tile reverts to water, anyone on it is swept away. */
function collapse(w: World, b: Building): void {
  const i = b.y * w.map.w + b.x;
  setTile(w, b.x, b.y, T.WATER);
  w.active.delete(i);
  addEvent(w, "bridge", b.x + 0.5, b.y + 0.5);
  for (const u of w.units) {
    if (!u.dead && Math.floor(u.x) === b.x && Math.floor(u.y) === b.y) sweepUnit(w, u, b.x, b.y);
  }
}
collapseHook.fn = collapse;

export function stepWind(w: World): void {
  w.windT -= DT;
  if (w.windT > 0) return;
  const a = Math.floor(w.rng.next() * 8) * (Math.PI / 4);
  w.wind = { x: Math.cos(a), y: Math.sin(a) };
  w.windT = FIRE.windChangeSec;
}

export function stepTiles(w: World): void {
  const { map } = w;
  for (const i of [...w.active]) {
    const t = map.tiles[i]!;
    const tx = i % map.w;
    const ty = (i / map.w) | 0;
    w.tileTimer[i] = w.tileTimer[i]! - DT;

    if (t === T.BURNING) {
      const fire = w.fireId[i]!;
      if ((w.fireCount.get(fire) ?? 0) < FIRE.maxTilesPerFire) {
        for (const [dx, dy] of N8) {
          // re-check inside the loop: one tile can ignite several neighbours in a tick, and the cap is hard
          if ((w.fireCount.get(fire) ?? 0) >= FIRE.maxTilesPerFire) break;
          const nx = tx + dx;
          const ny = ty + dy;
          if (nx < 0 || ny < 0 || nx >= map.w || ny >= map.h) continue;
          if (!isFlammable(map.tiles[ny * map.w + nx]!) || map.tiles[ny * map.w + nx] === T.SMOLDER) continue;
          const len = Math.hypot(dx, dy);
          const aligned = (dx * w.wind.x + dy * w.wind.y) / len > 0.5;
          const p = (FIRE.spreadPerSec + (aligned ? FIRE.windBonusPerSec : 0)) * DT;
          if (w.rng.next() < p) ignite(w, nx, ny, fire);
        }
      }
    } else if (t === T.BURNING_BRIDGE) {
      const fire = w.fireId[i]!;
      for (const [dx, dy] of N8) {
        const nx = tx + dx;
        const ny = ty + dy;
        if (nx < 0 || ny < 0 || nx >= map.w || ny >= map.h) continue;
        if (map.tiles[ny * map.w + nx] !== T.BRIDGE) continue;
        if (w.rng.next() < FIRE.spreadPerSec * DT) ignite(w, nx, ny, fire);
      }
    }

    if (w.tileTimer[i]! > 0) continue;
    w.active.delete(i);
    switch (t) {
      case T.SMOLDER:
        setTile(w, tx, ty, T.BURNING);
        activate(w, i, FIRE.burnSec + w.rng.next() * FIRE.burnJitterSec);
        w.fireCount.set(w.fireId[i]!, (w.fireCount.get(w.fireId[i]!) ?? 0) + 1);
        break;
      case T.BURNING:
        setTile(w, tx, ty, T.ASH);
        w.woodLeft[i] = 0;
        activate(w, i, TREES.burntRegrowSec);
        break;
      case T.ASH:
        setTile(w, tx, ty, T.FOREST);
        w.woodLeft[i] = 40;
        break;
      case T.BURNING_BRIDGE: {
        const b = bridgeAt(w, tx, ty);
        if (b) {
          b.dead = true;
          b.hp = 0;
          w.occ[i] = 0;
          collapse(w, b);
        } else setTile(w, tx, ty, T.WATER);
        break;
      }
    }
  }
}

/** Burning ground hurts, burning units keep burning, palisades burn and spread. */
export function stepUnitFire(w: World): void {
  const { map } = w;
  for (const u of w.units) {
    if (u.dead) continue;
    if (u.stun > 0) u.stun -= DT;
    const t = map.tiles[Math.floor(u.y) * map.w + Math.floor(u.x)];
    const fm = fireTakenMult(w, u);
    if (t === T.BURNING_BRIDGE) {
      // standing on a burning bridge: its own (gentler) burn rate, no double dipping with the on-fire tick
      u.burn = FIRE.onFireSec;
      damageUnit(w, u, BRIDGE.burnDps * fm * DT, null);
      continue;
    }
    if (t === T.BURNING) {
      u.burn = FIRE.onFireSec;
      damageUnit(w, u, FIRE.tileDps * fm * DT, null);
    }
    if (u.burn > 0 && !u.dead) {
      u.burn -= DT;
      damageUnit(w, u, FIRE.onFireDps * fm * DT, null);
    }
  }
  stepBlazes(w);
  stepWells(w);
  for (const b of w.buildings) {
    if (b.dead || !burnsLikeWood(b.kind)) continue;
    if (b.burning <= 0) {
      for (const [dx, dy] of N8) {
        const nx = b.x + dx;
        const ny = b.y + dy;
        if (nx < 0 || ny < 0 || nx >= map.w || ny >= map.h) continue;
        if (map.tiles[ny * map.w + nx] === T.BURNING && w.rng.next() < FIRE.spreadPerSec * DT * 2) b.burning = 15;
      }
      continue;
    }
    b.burning -= DT;
    damageBuilding(w, b, FIRE.buildingBurnDps * DT, null);
    for (const o of w.buildings) {
      if (o.dead || o === b || !burnsLikeWood(o.kind) || o.burning > 0) continue;
      if (Math.abs(o.x - b.x) <= 1 && Math.abs(o.y - b.y) <= 1 && w.rng.next() < FIRE.spreadPerSec * 2 * DT) o.burning = 15;
    }
  }
}

/** Salahuddin's troops take less fire damage (data/leaders.ts `fireTakenMult`). */
export const fireTakenMult = (w: World, u: Unit): number => ruleOf(w.ps[u.owner]?.commander, "fireTakenMult", 1);

/**
 * Firestorm: set an area ablaze, open ground included. Everyone inside takes its damage while it lasts (they do not
 * carry the fire out with them). With the Fire option on the
 * forest and palisades inside catch too (and may spread as usual); with it off the blaze never touches a tree.
 */
export function startBlaze(w: World, x: number, y: number, owner: number): void {
  const r = POWERS.firestorm.radius;
  w.blazes.push({ x, y, r, t: POWER_FX.firestorm.sec, owner });
  addEvent(w, "ignite", x, y);
  if (!w.fire) return;
  const fire = newFire(w);
  for (let ty = Math.floor(y - r); ty <= Math.floor(y + r); ty++) {
    for (let tx = Math.floor(x - r); tx <= Math.floor(x + r); tx++) {
      if (tx < 0 || ty < 0 || tx >= w.map.w || ty >= w.map.h || Math.hypot(tx + 0.5 - x, ty + 0.5 - y) > r) continue;
      if (w.map.tiles[ty * w.map.w + tx] === T.FOREST) ignite(w, tx, ty, fire);
    }
  }
  for (const b of w.buildings) if (!b.dead && burnsLikeWood(b.kind) && Math.hypot(b.x + 0.5 - x, b.y + 0.5 - y) <= r) torchPalisade(w, b);
}

/** Whether a point is inside a burning Firestorm. */
export const inBlaze = (w: World, x: number, y: number): boolean => w.blazes.some((z) => Math.hypot(x - z.x, y - z.y) <= z.r);

function stepBlazes(w: World): void {
  if (w.blazes.length === 0) return;
  for (const z of w.blazes) {
    z.t -= DT;
    for (const u of w.units) {
      if (u.dead || u.inside || Math.hypot(u.x - z.x, u.y - z.y) > z.r) continue;
      stepOutOfBlaze(w, u, z);
      damageUnit(w, u, POWER_FX.firestorm.dps * fireTakenMult(w, u) * DT, u.owner === z.owner ? null : z.owner);
    }
  }
  w.blazes = w.blazes.filter((z) => z.t > 0);
}

/**
 * Men left to themselves (idle, fighting on their own, or attack-moving) walk out of a blaze rather than stand and burn.
 * A unit the player ordered to move or attack keeps that order: walking through the fire was their choice.
 */
function stepOutOfBlaze(w: World, u: Unit, z: Blaze): void {
  if (u.stun > 0 || u.kind === "boat" || (w.tick + u.id) % 5 !== 0) return;
  const o = u.order;
  const free = o.t === "idle" || (o.t === "attack" && o.auto) || (o.t === "move" && (u.amove || o.fleeing));
  if (!free || (o.t === "move" && o.fleeing)) return; // already on its way out
  let dx = u.x - z.x, dy = u.y - z.y;
  const d = Math.hypot(dx, dy);
  if (d < 0.05) { dx = 1; dy = 0; } else { dx /= d; dy /= d; }
  const out = nearestPassable(w.map, u.kind, Math.floor(z.x + dx * (z.r + FIRE_ESCAPE)), Math.floor(z.y + dy * (z.r + FIRE_ESCAPE)), 4);
  if (!out) return;
  u.order = { t: "move", fleeing: true };
  u.amove = null;
  if (u.guard) u.guard = { x: out[0] + 0.5, y: out[1] + 0.5 }; // hold outside the fire, not walk back into it
  pathTo(w, u, out[0] + 0.5, out[1] + 0.5);
}

/** Salahuddin's wells: put out burning forest and burning men nearby; with the Fire option off, heal his units nearby instead. */
function stepWells(w: World): void {
  const { map } = w;
  for (const b of w.buildings) {
    if (b.dead || !b.built || b.kind !== "well") continue;
    const cx = b.x + 0.5, cy = b.y + 0.5, r = WELL.radius;
    if (w.fire) {
      for (let ty = Math.floor(cy - r); ty <= Math.floor(cy + r); ty++) {
        for (let tx = Math.floor(cx - r); tx <= Math.floor(cx + r); tx++) {
          if (tx < 0 || ty < 0 || tx >= map.w || ty >= map.h || Math.hypot(tx + 0.5 - cx, ty + 0.5 - cy) > r) continue;
          const i = ty * map.w + tx;
          const t = map.tiles[i];
          if (t !== T.BURNING && t !== T.SMOLDER) continue;
          setTile(w, tx, ty, T.FOREST);
          w.active.delete(i);
        }
      }
    }
    for (const u of w.units) {
      if (u.dead || u.inside || teamOf(w, u.owner) !== teamOf(w, b.owner) || Math.hypot(u.x - cx, u.y - cy) > r) continue;
      if (w.fire) { u.burn = 0; continue; }
      if (u.owner !== b.owner) continue;
      const max = statsFor(w, u).hp;
      if (u.hp < max) { u.hp = Math.min(max, u.hp + WELL.healPerSec * DT); u.healT = 0.3; }
    }
  }
}

export const unitPassable = (w: World, u: Unit, tx: number, ty: number): boolean => passable(w.map, u.kind, tx, ty);
export const flammableDef = (kind: keyof typeof BUILDINGS): boolean => BUILDINGS[kind].flammable;
