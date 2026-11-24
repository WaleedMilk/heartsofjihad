import { describe, expect, it } from "vitest";
import { UNITS } from "../src/data/units";
import { step } from "../src/world";
import type { Command, World } from "../src/types";
import { addBuilding, rows, spawnUnit, testWorld } from "./helpers";

const run = (w: World, cmds: Command[] = []): void => step(w, cmds);

describe("cancelling production", () => {
  it("removes the chosen queued unit and refunds exactly what was paid", () => {
    const w = testWorld(rows(40, 40));
    const b = addBuilding(w, 0, "barracks", 10, 10, true);
    w.ps[0]!.gold = 500; w.ps[0]!.wood = 500;
    run(w, [{ t: "train", owner: 0, building: b.id, unit: "infantry" }, { t: "train", owner: 0, building: b.id, unit: "archer" }]);
    expect(b.queue.map((q) => q.kind)).toEqual(["infantry", "archer"]);
    const afterGold = w.ps[0]!.gold, afterWood = w.ps[0]!.wood;
    run(w, [{ t: "cancelTrain", owner: 0, building: b.id, index: 1 }]);
    expect(b.queue.map((q) => q.kind)).toEqual(["infantry"]);
    expect(w.ps[0]!.gold).toBeCloseTo(afterGold + UNITS.archer.costGold, 0); // (a little passive income lands each tick)
    expect(w.ps[0]!.wood).toBeCloseTo(afterWood + UNITS.archer.costWood, 0);
  });
  it("ignores bad indexes and other players' buildings", () => {
    const w = testWorld(rows(40, 40));
    const b = addBuilding(w, 0, "barracks", 10, 10, true);
    w.ps[0]!.gold = 500;
    run(w, [{ t: "train", owner: 0, building: b.id, unit: "infantry" }]);
    const g = w.ps[0]!.gold, g1 = w.ps[1]!.gold;
    run(w, [{ t: "cancelTrain", owner: 0, building: b.id, index: 5 }, { t: "cancelTrain", owner: 0, building: b.id, index: -1 }, { t: "cancelTrain", owner: 1, building: b.id, index: 0 }]);
    expect(b.queue).toHaveLength(1);
    expect(w.ps[0]!.gold).toBeCloseTo(g, 0);
    expect(w.ps[1]!.gold).toBeCloseTo(g1, 0);
  });
});

describe("resigning", () => {
  it("eliminates the player at once and can end the match", () => {
    const w = testWorld(rows(40, 40));
    spawnUnit(w, 0, "infantry", 5.5, 5.5);
    spawnUnit(w, 1, "infantry", 30.5, 30.5);
    run(w, [{ t: "surrender", owner: 0 }]);
    expect(w.ps[0]!.alive).toBe(false);
    expect(w.units.filter((u) => u.owner === 0 && !u.dead)).toHaveLength(0);
    for (let i = 0; i < 12; i++) step(w);
    expect(w.winnerTeam).toBe(1);
  });
});

describe("roster", () => {
  it("spearmen and shieldmen join infantry and archers at the barracks; knights are still held back", async () => {
    const { BUILDINGS } = await import("../src/data/buildings");
    const trainable = new Set(Object.values(BUILDINGS).flatMap((b) => b.trains));
    expect(BUILDINGS.barracks.trains).toEqual(["infantry", "archer", "spearman", "shieldman"]);
    expect(trainable.has("knight")).toBe(false);
    expect(BUILDINGS.workshop.trains).toEqual(["mangonel"]);
  });
});
