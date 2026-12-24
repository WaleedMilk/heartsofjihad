import { describe, expect, it } from "vitest";
import { unitDef } from "../src/data/commanders";
import { UNITS } from "../src/data/units";
import { applyMods, modsFor, statsFor } from "../src/stats";
import { createWorld } from "../src/world";
import { rows, spawnUnit, testWorld } from "./helpers";

describe("owner-aware unit stats", () => {
  it("a player with no upgrades gets plain unit stats", () => {
    const w = testWorld(rows(20, 20));
    const u = spawnUnit(w, 0, "archer", 5, 5);
    expect(statsFor(w, u)).toEqual(UNITS.archer);
  });

  it("commanders keep their own stats", () => {
    const w = testWorld(rows(20, 20));
    const u = spawnUnit(w, 0, "infantry", 5, 5);
    u.hero = "salahuddin";
    expect(statsFor(w, u)).toEqual(unitDef(u));
  });

  it("applies multipliers and additions in order", () => {
    const d = applyMods(UNITS.archer, [{ rangeAdd: 1, hpMult: 1.5 }, { dpsMult: 2, speedMult: 0.5 }]);
    expect(d.range).toBe(UNITS.archer.range + 1);
    expect(d.hp).toBe(UNITS.archer.hp * 1.5);
    expect(d.dps).toBe(UNITS.archer.dps * 2);
    expect(d.speed).toBe(UNITS.archer.speed * 0.5);
    expect(d.costGold).toBe(UNITS.archer.costGold);
  });

  it("unknown upgrade ids and heroes give no changes", () => {
    expect(modsFor(["noSuchUpgrade"], { kind: "archer", hero: "" })).toEqual([]);
    expect(modsFor(["noSuchUpgrade"], { kind: "infantry", hero: "baybars" })).toEqual([]);
  });

  it("new players start with no upgrades", () => {
    const w = createWorld(3, 2);
    for (const p of w.ps) expect(p.upgrades).toEqual([]);
  });
});
