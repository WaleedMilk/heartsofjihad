import { describe, expect, it } from "vitest";
import { POINTS } from "../src/data/points";
import { TERRITORY } from "../src/data/territory";
import { getMapDef } from "../src/maps";
import { reach } from "../src/maps/validate";
import { centreBonus, unitCapFor } from "../src/systems/territory";
import { worldFromMap } from "../src/world";
import { step } from "../src/world";
import { mapFrom, rows, spawnUnit, addBuilding } from "./helpers";

describe("centre prize (Diwan)", () => {
  it("holding it raises the unit limit by the bonus, and heals nearby units", () => {
    const w = worldFromMap(mapFrom(rows(40, 40)), 1, 2);
    w.noBorders = true;
    addBuilding(w, 0, "citadel", 0, 0, true);
    addBuilding(w, 1, "citadel", 37, 37, true);
    w.points.push({ id: 900, kind: "diwan", x: 20, y: 20, team: -1, prog: 0, claimant: -1, looted: false, swarm: [0, 0], garrison: 0, hadGarrison: false } as never);
    const base = unitCapFor(w, 0);
    const u = spawnUnit(w, 0, "infantry", 20.5, 20.5);
    u.hp = 50;
    for (let i = 0; i < POINTS.captureSec * 10 + 20; i++) step(w);
    expect(w.points[0]!.team).toBe(w.ps[0]!.team);
    expect(centreBonus(w, 0)).toBe(POINTS.diwan.capBonus);
    expect(unitCapFor(w, 0)).toBe(base + POINTS.diwan.capBonus);
    expect(centreBonus(w, 1)).toBe(0);
    expect(u.hp).toBeGreaterThan(50);
  });
  it("the cap bonus still respects the maximum", () => {
    expect(TERRITORY.maxCap).toBeGreaterThanOrEqual(TERRITORY.baseCap + POINTS.diwan.capBonus);
  });
  it("Baghdad and generated maps place it at the middle, on ground the first player can walk to", () => {
    const cases: Array<[string, number, number]> = [["baghdad", 1, 2], ["steppe", 1, 2], ["steppe", 2, 3], ["steppe", 3, 4], ["steppe", 4, 2], ["steppe", 5, 6]];
    for (const [id, seed, players] of cases) {
      const m = getMapDef(id).build(seed, players);
      const d = m.points.find((p) => p.kind === "diwan");
      expect(d, `${id} ${seed}`).toBeTruthy();
      expect(Math.abs(d!.x - m.w / 2)).toBeLessThanOrEqual(1);
      expect(reach(m, "infantry", m.starts[0]!)[d!.y * m.w + d!.x], `${id} ${seed} reachable`).toBe(1);
    }
  });
});
