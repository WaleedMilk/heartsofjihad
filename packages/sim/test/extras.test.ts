import { describe, expect, it } from "vitest";
import { buildReport } from "../src/systems/report";
import { damageBuilding, damageUnit } from "../src/systems/common";
import { step, worldFromMap } from "../src/world";
import { addBuilding, mapFrom, rows, spawnUnit, testWorld } from "./helpers";

describe("handicap", () => {
  it("scales production speed per player", () => {
    const w = worldFromMap(mapFrom(rows(40, 20)), 1, 2, { handicaps: [30, -30] });
    w.noBorders = true;
    expect(w.ps[0]!.rate).toBeCloseTo(1.3);
    expect(w.ps[1]!.rate).toBeCloseTo(0.7);
    const a = addBuilding(w, 0, "citadel", 0, 0, true), b = addBuilding(w, 1, "citadel", 37, 17, true);
    for (const c of [a, b]) c.queue.push({ kind: "settler", left: 10, paid: 0 });
    for (let i = 0; i < 50; i++) step(w, []);
    expect(a.queue[0]!.left).toBeLessThan(b.queue[0]!.left);
  });
  it("is clamped to +-30%", () => {
    const w = worldFromMap(mapFrom(rows(20, 20)), 1, 2, { handicaps: [99, -99] });
    expect(w.ps[0]!.rate).toBeCloseTo(1.3);
    expect(w.ps[1]!.rate).toBeCloseTo(0.7);
  });
});

describe("Regicide", () => {
  it("losing the commander eliminates the player, with no ghost", () => {
    const w = worldFromMap(mapFrom(rows(40, 20)), 1, 2, { regicide: true, commanders: ["salahuddin", null] });
    w.noBorders = true;
    addBuilding(w, 0, "citadel", 0, 0, true); addBuilding(w, 1, "citadel", 37, 17, true);
    const h = spawnUnit(w, 0, "cavalry", 10, 10); h.hero = "salahuddin";
    damageUnit(w, h, 1e5, 1);
    for (let i = 0; i < 12; i++) step(w, []);
    expect(w.ps[0]!.alive).toBe(false);
    expect(w.ps[0]!.ghost).toBe(false);
    expect(w.winnerTeam).toBe(1);
  });
  it("is off by default: the commander just respawns", () => {
    const w = testWorld(rows(40, 20));
    w.ps[0]!.commander = "salahuddin";
    const h = spawnUnit(w, 0, "cavalry", 10, 10); h.hero = "salahuddin";
    damageUnit(w, h, 1e5, 1);
    for (let i = 0; i < 12; i++) step(w, []);
    expect(w.ps[0]!.alive).toBe(true);
  });
});

describe("key moments", () => {
  it("records first blood, commander kills and Citadel falls into the report in time order", () => {
    const w = testWorld(rows(40, 20));
    const h = spawnUnit(w, 1, "cavalry", 10, 10); h.hero = "salahuddin";
    w.ps[1]!.commander = "salahuddin";
    w.tick = 100;
    damageUnit(w, spawnUnit(w, 1, "settler", 12, 10), 1e5, 0);
    w.tick = 200;
    damageUnit(w, h, 1e5, 0);
    w.tick = 300;
    damageBuilding(w, w.buildings.find((b) => b.owner === 1 && b.kind === "citadel")!, 1e6, 0);
    const kinds = buildReport(w).moments.map((m) => m.k).filter((k) => k !== "bigFight");
    expect(kinds).toEqual(["firstBlood", "commanderKill", "citadelFall"]);
    expect(w.moments[1]!.by).toBe(0);
  });
  it("is bounded", () => {
    const w = testWorld(rows(40, 20));
    for (let i = 0; i < 100; i++) damageUnit(w, spawnUnit(w, 1, "settler", 12, 10), 1e5, 0);
    expect(w.moments.length).toBeLessThanOrEqual(40);
  });
});
