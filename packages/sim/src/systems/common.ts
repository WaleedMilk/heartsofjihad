import { BUILDINGS } from "../data/buildings";
import { isCivilian, UNITS } from "../data/units";
import { COMBAT, STANCE } from "../data/combat";
import { COMMANDER, GHOST, MOMENTS, SPOILS, VETERANCY } from "../data/world";
import { HERO_FX } from "../data/commanders";
import { FIGHT, MATCH, SIM_HZ, siegeMult } from "../data/world";
import { T } from "../data/terrain";
import type { Building, Moment, Unit, World, WorldEvent } from "../types";
import { damageTakenMult } from "../stats";

export const DT = 1 / SIM_HZ;

export const teamOf = (w: World, owner: number): number => w.ps[owner]!.team;
/**
 * Hostility between two players. Living players are enemies across teams. A defeated player's ghost commander is neutral to
 * everyone (allies included) until it attacks someone: that team may then fight it for GHOST.provokeSec.
 */
export function areEnemies(w: World, a: number, b: number): boolean {
  if (a === b) return false;
  const pa = w.ps[a]!, pb = w.ps[b]!;
  if (!pa.ghost && !pb.ghost) return pa.team !== pb.team;
  if (pa.ghost && pb.ghost) return false;
  return pa.ghost ? (pa.ghostHostile[pb.team] ?? 0) > w.tick : (pb.ghostHostile[pa.team] ?? 0) > w.tick;
}
/** May `a` order an attack on `b`? Ghosts may pick a fight with anyone (that provokes them); everyone else needs an enemy. */
export const canAttack = (w: World, a: number, b: number): boolean => a !== b && (w.ps[a]!.ghost || areEnemies(w, a, b));
/** A ghost that hurts someone makes that team its enemy for a while. */
function provoke(w: World, attackerOwner: number | null, victimOwner: number): void {
  if (attackerOwner === null || attackerOwner === victimOwner) return;
  const g = w.ps[attackerOwner]!;
  if (g.ghost) g.ghostHostile[w.ps[victimOwner]!.team] = w.tick + GHOST.provokeSec * SIM_HZ;
}
export const tileAt = (w: World, x: number, y: number): number => {
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  return tx < 0 || ty < 0 || tx >= w.map.w || ty >= w.map.h ? T.MOUNTAIN : w.map.tiles[ty * w.map.w + tx]!;
};
/** Centre of a capture point in tile coordinates (the pyramid is a 2x2-anchored 4x4 block). */
export const pointCenter = (p: { kind: string; x: number; y: number }): { x: number; y: number } =>
  p.kind === "pyramid" ? { x: p.x + 1, y: p.y + 1 } : { x: p.x + 0.5, y: p.y + 0.5 };
export const addEvent = (w: World, k: WorldEvent["k"], x: number, y: number, x2?: number, y2?: number): void => {
  if (k === "death") recordDeath(w, x, y);
  if (w.events.length < 200) w.events.push(x2 === undefined ? { k, x, y } : { k, x, y, x2, y2: y2! });
};

function recordDeath(w: World, x: number, y: number): void {
  const rd = w.recentDeaths;
  rd.push([w.tick, x, y]);
  while (rd.length && w.tick - rd[0]![0] > FIGHT.windowTicks) rd.shift();
  let n = 0;
  for (const d of rd) if ((d[1] - x) ** 2 + (d[2] - y) ** 2 <= FIGHT.radius ** 2) n++;
  if (!w.bestFight || n > w.bestFight.deaths) w.bestFight = { deaths: n, x, y, tick: w.tick };
}

export function setTile(w: World, tx: number, ty: number, code: number): void {
  const i = ty * w.map.w + tx;
  if (w.map.tiles[i] === code) return;
  w.map.tiles[i] = code;
  w.dirty.add(i);
}

export function bDef(b: Building) {
  return BUILDINGS[b.kind];
}
export function bCenter(b: Building): { x: number; y: number } {
  const d = bDef(b);
  return { x: b.x + d.w / 2, y: b.y + d.h / 2 };
}
/** distance from a point to the building's rectangle (0 if inside) */
export function distToBuilding(px: number, py: number, b: Building): number {
  const d = bDef(b);
  const dx = Math.max(b.x - px, 0, px - (b.x + d.w));
  const dy = Math.max(b.y - py, 0, py - (b.y + d.h));
  return Math.hypot(dx, dy);
}

export function setOcc(w: World, b: Building, on: boolean): void {
  const d = bDef(b);
  for (let y = b.y; y < b.y + d.h; y++) {
    for (let x = b.x; x < b.x + d.w; x++) {
      const i = y * w.map.w + x;
      w.occ[i] = on ? b.id : 0;
      if (d.blocks) w.map.blocked[i] = on ? 1 : 0;
      if (b.kind === "palisade") w.sightBlock[i] = on ? 1 : 0;
    }
  }
}

/** Record a story beat (bounded; later beats are dropped once full). */
export function addMoment(w: World, k: Moment["k"], by: number, to: number, x: number, y: number): void {
  if (w.moments.length < MOMENTS.max) w.moments.push({ tick: w.tick, k, by, to, x, y });
}

export function damageUnit(w: World, u: Unit, dmg: number, attackerOwner: number | null, attacker?: Unit, arrow = false): void {
  if (u.dead || dmg <= 0 || u.safeT > 0) return; // a yurt train on a Great Migration takes no damage
  provoke(w, attackerOwner, u.owner);
  const team = teamOf(w, u.owner);
  if (arrow) for (const s of w.shields) if (s.team === team && Math.hypot(s.x - u.x, s.y - u.y) <= HERO_FX.shield.radius) return; // force field
  for (const a of w.auras) {
    if (a.team === team && Math.hypot(a.x - u.x, a.y - u.y) <= HERO_FX.aura.radius) { dmg *= HERO_FX.aura.damageMult; break; }
  }
  if (u.stance === 2 && u.kind === "shieldman" && !arrow) dmg *= STANCE.shield.otherMult;
  dmg *= damageTakenMult(w, u);
  u.hp -= dmg;
  // soldiers that are standing around or marching hit back at whoever is hurting them
  if (attacker && !attacker.dead && u.hp > 0 && isMilitary(u) && !u.stance && !isCoward(w, u.owner) && (u.order.t === "idle" || (u.order.t === "move" && u.amove))) {
    u.order = { t: "attack", target: { k: "u", id: attacker.id }, auto: true };
    u.repath = 0;
    if (!u.guard && !u.amove) u.guard = { x: u.x, y: u.y };
  }
  if (u.hp <= 0) {
    u.dead = true;
    addEvent(w, "death", u.x, u.y);
    const p = w.ps[u.owner]!;
    p.stats.lost++;
    if (u.kind === "boat") sinkCargo(w, u, attackerOwner);
    const foe = attackerOwner !== null && attackerOwner !== u.owner && !w.ps[attackerOwner]!.ghost ? w.ps[attackerOwner]! : null; // ghosts earn nothing
    if (foe) {
      if (!w.moments.some((m) => m.k === "firstBlood")) addMoment(w, "firstBlood", attackerOwner ?? -1, u.owner, u.x, u.y);
      foe.stats.kills++;
      if (!u.hero) {
        const gain = Math.min(SPOILS.maxPerKill, UNITS[u.kind].costGold * SPOILS.killShare) + (u.carryK === "gold" ? u.carry : 0);
        foe.gold += gain;
        if (u.carryK === "wood") foe.wood += u.carry;
        foe.stats.spoils += gain;
      }
      if (attacker && !attacker.dead && attacker.owner === attackerOwner && !attacker.hero) promote(attacker);
    }
    if (u.hero) {
      p.heroDeaths++;
      p.heroRespawn = p.ghost ? GHOST.respawnSec : COMMANDER.respawnBaseSec + COMMANDER.respawnPerDeathSec * (p.heroDeaths - 1);
      if (foe) { foe.gold += COMMANDER.killBountyGold; foe.stats.commanderKills++; }
      addMoment(w, "commanderKill", foe ? attackerOwner! : -1, u.owner, u.x, u.y);
    }
  }
}

/** Count a kill for the unit; crossing a rank threshold heals it a little. */
function promote(a: Unit): void {
  a.kills++;
  if (VETERANCY.ranks.includes(a.kills)) a.hp = Math.min(UNITS[a.kind].hp, a.hp + UNITS[a.kind].hp * VETERANCY.healShare);
}

/** Damage multiplier from the attacker's veteran rank. */
export const rankOf = (u: Unit): number => {
  let r = 0;
  for (const k of VETERANCY.ranks) if (u.kills >= k) r++;
  return r;
};
export const rankMult = (u: Unit): number => 1 + VETERANCY.damagePerRank * rankOf(u);

export function damageBuilding(w: World, b: Building, dmg: number, attackerOwner: number | null): void {
  if (b.dead || dmg <= 0) return;
  provoke(w, attackerOwner, b.owner);
  if (b.kind === "citadel") dmg *= siegeMult(w.tick);
  if (b.fortT > 0) dmg *= HERO_FX.fortify.damageMult;
  if (heroAlive(w, b.owner, "suleiman")) dmg *= HERO_FX.buildingDamageMult;
  b.hp -= dmg;
  if (b.hp <= 0) destroyBuilding(w, b, attackerOwner);
}

/** Mark dead and release tiles. Bridges collapse (handled by fire.ts via the hook below). */
export function destroyBuilding(w: World, b: Building, attackerOwner: number | null): void {
  if (b.dead) return;
  b.dead = true;
  b.hp = 0;
  setOcc(w, b, false);
  addEvent(w, "death", b.x + 0.5, b.y + 0.5);
  if (attackerOwner !== null && attackerOwner !== b.owner && !w.ps[attackerOwner]!.ghost) {
    const f = w.ps[attackerOwner]!;
    f.stats.kills++;
    f.stats.razed++;
    const refund = Math.min(SPOILS.razeMax, BUILDINGS[b.kind].costWood * SPOILS.razeWoodShare);
    f.wood += refund;
    f.stats.spoils += refund;
  }
  if (b.kind === "citadel") addMoment(w, "citadelFall", attackerOwner ?? -1, b.owner, b.x + 1.5, b.y + 1.5);
  if (b.kind === "bridge") collapseHook.fn?.(w, b);
}

/** fire.ts registers the bridge-collapse behaviour here to avoid a circular import. */
export const collapseHook: { fn: ((w: World, b: Building) => void) | null } = { fn: null };

export const isMilitary = (u: Unit): boolean => !isCivilian(u.kind);
/** Attack range from a point: high ground extends it. */
export const hillRange = (w: World, p: { x: number; y: number }, r: number): number => (r > 1 && tileAt(w, p.x, p.y) === T.HILL ? r * COMBAT.hillRangeMult : r);

/** Is this player's commander `id` alive on the field right now? */
export function heroAlive(w: World, owner: number, id: string): boolean {
  if (w.ps[owner]!.commander !== id) return false;
  for (const u of w.units) if (u.owner === owner && u.hero === id && !u.dead) return true;
  return false;
}

/** A sunk boat takes everyone aboard down with it. */
function sinkCargo(w: World, boat: Unit, attackerOwner: number | null): void {
  for (const c of w.units) {
    if (c.dead || c.inside !== boat.id) continue;
    damageUnit(w, c, c.hp + 1, attackerOwner);
  }
  addEvent(w, "sweep", boat.x, boat.y);
}

/** The Agent's army never fights: its units run from any enemy they see. */
export const isCoward = (w: World, owner: number): boolean => w.ps[owner]?.commander === "agent";
