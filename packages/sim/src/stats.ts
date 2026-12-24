import { ECONOMY } from "./data/combat";
import { unitDef } from "./data/commanders";
import { UPGRADES, type UnitMod } from "./data/upgrades";
import { charges, isCivilian, type UnitDef } from "./data/units";
import { POWER_FX, ruleOf } from "./data/leaders";
import type { Unit, World } from "./types";

/** Apply stat changes to a unit definition, in order. Pure, so the client can show upgraded stats too. */
export function applyMods(def: UnitDef, mods: ReadonlyArray<UnitMod>): UnitDef {
  if (mods.length === 0) return def;
  let { hp, dps, range, speed } = def;
  for (const m of mods) {
    hp *= m.hpMult ?? 1;
    dps *= m.dpsMult ?? 1;
    range += m.rangeAdd ?? 0;
    speed *= m.speedMult ?? 1;
  }
  return { ...def, hp, dps, range, speed };
}

/** The stat changes a player's purchases give one unit kind. Commanders (hero units) are never changed by upgrades. */
export function modsFor(upgrades: ReadonlyArray<string>, u: Pick<Unit, "kind" | "hero">): UnitMod[] {
  if (u.hero || upgrades.length === 0) return [];
  const out: UnitMod[] = [];
  for (const id of upgrades) {
    const m = UPGRADES[id]?.units[u.kind];
    if (m) out.push(m);
  }
  return out;
}

/** How much a settler carries per trip: the base load plus its owner's upgrades. */
export function carryCapOf(w: World, u: Pick<Unit, "kind" | "hero" | "owner">, k: "wood" | "gold"): number {
  const p = w.ps[u.owner];
  return ECONOMY.carryCapacity[k] + (p ? modsFor(p.upgrades, u).reduce((s, m) => s + (m.carryAdd ?? 0), 0) : 0);
}

/** Damage taken is multiplied by this (armour from upgrades). */
export function damageTakenMult(w: World, u: Pick<Unit, "kind" | "hero" | "owner">): number {
  const p = w.ps[u.owner];
  return p ? modsFor(p.upgrades, u).reduce((s, m) => s * (m.damageTakenMult ?? 1), 1) : 1;
}

/** A unit's effective stats: its kind (or commander) plus its owner's upgrades. Use this in systems instead of `unitDef`. */
export function statsFor(w: World, u: Pick<Unit, "kind" | "hero" | "owner">): UnitDef {
  const p = w.ps[u.owner];
  const def = applyMods(unitDef(u), p ? modsFor(p.upgrades, u) : []);
  // a doctrine's army pace (Suleiman's heavy gunpowder army); settlers, boats and the commander keep theirs
  const pace = !u.hero && !isCivilian(u.kind) ? ruleOf(p?.commander, "armySpeedMult", 1) : 1;
  const rush = u.kind === "trader" && (p?.caravanT ?? 0) > 0 ? POWER_FX.caravanserai.speedMult : 1; // Caravanserai
  const speed = def.speed * pace * rush;
  return speed === def.speed ? def : { ...def, speed };
}

/** Whether this unit builds up a melee charge: mounted melee, unless his leader's riders do not charge (Suleiman). */
export const chargesFor = (w: World, u: Pick<Unit, "kind" | "owner">): boolean => charges(u.kind) && !ruleOf(w.ps[u.owner]?.commander, "noCharge", false);
